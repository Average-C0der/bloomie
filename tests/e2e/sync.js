/* Two phones, a partner and a new phone against the stand-in server. Needs playwright. */
const { chromium } = require('playwright');
const { srv, db } = require('./mock.js');
const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) process.exitCode = 1; };
(async () => {
  await new Promise(r => srv.listen(0, r));
  const base = 'http://localhost:' + srv.address().port + '/';
  const b = await chromium.launch();
  const mk = async name => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'de-DE', serviceWorkers: 'block' }); const p = await ctx.newPage();
    p.on('pageerror', e => console.log('[' + name + '] PAGEERROR', e.message));
    p.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/fonts|Failed to load resource/.test(m.text())) console.log('[' + name + '] console.' + m.type(), m.text().slice(0, 200)); });
    await p.goto(base); await p.waitForTimeout(400); return p;
  };
  const text = (p, sel = 'body') => p.locator(sel).innerText();
  /* --- her phone: welcome, skip the questions, switch sync on while setting up --- */
  const her = await mk('her');
  await her.click('[data-act=introGo]');
  await her.fill('#fName', 'Anna'); await her.click('#onbForm button[type=submit]'); await her.click('[data-act=qAllSkip]'); await her.click('[data-act=qConfirm]');
  await her.click('[data-act=syncEnable]'); await her.waitForTimeout(1800);
  const rec = await her.evaluate(() => Sync.recoveryCode());
  ok(/^([A-Z2-7]{4}-){12}[A-Z2-7]{4}$/.test(rec), 'recovery code created while setting up');
  ok(await her.locator('.code').first().isVisible(), 'recovery code is shown with its explanation');
  await her.click('[data-act=qFinish]'); await her.waitForTimeout(300);
  ok(Object.keys(db.shared).length === 0, 'nothing is shared by default (no snapshot on the server)');
  /* log a day */
  await her.click('.fab'); await her.waitForTimeout(300);
  await her.click('[data-g=flow][data-v=heavy]'); await her.click('[data-g=mood][data-v=tired]'); await her.click('[data-g=sym][data-v=cramps]');
  await her.fill('#shNote', 'GEHEIME-NOTIZ-xyz'); await her.click('[data-act=saveSheet]'); await her.waitForTimeout(2500);
  const dump = JSON.stringify(db.entries);
  ok(Object.keys(db.entries).length >= 2, 'day and settings pushed (' + Object.keys(db.entries).length + ' rows)');
  ok(!/GEHEIME|Anna|cramps|heavy|fertile|modules/.test(dump), 'server holds ciphertext only');
  /* partner page: share only the period */
  await her.click('[data-v=us]'); await her.click('[data-act=goPage][data-v=partner]'); await her.waitForTimeout(300);
  ok(await her.locator('[data-act=toggleShare][aria-checked=true]').count() === 0, 'every sharing switch starts off');
  await her.click('[data-act=toggleShare][data-v=period]'); await her.waitForTimeout(2200);
  const snap1 = Object.values(db.shared)[0].payload; console.log('   snapshot:', JSON.stringify(snap1));
  ok(snap1.phase === 'menstrual' && !('mood' in snap1) && !('sym' in snap1) && !JSON.stringify(snap1).includes('GEHEIM'), 'snapshot has the phase and nothing else');
  await her.click('[data-act=inviteGen]'); await her.waitForTimeout(600);
  const code = (await her.locator('.card:has(h3:text("Partner")) .code').first().innerText()).trim();
  ok(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(code), 'invite code ' + code);
  /* partner */
  const him = await mk('him');
  await him.click('[data-act=joinLink]'); await him.fill('#fCode', 'falsch-1234'); await him.click('button[type=submit]'); await him.waitForTimeout(700);
  ok(await him.locator('#fCode').count() === 1, 'wrong invite rejected');
  await him.fill('#fCode', code.toLowerCase()); await him.click('button[type=submit]'); await him.waitForTimeout(1500);
  let pt = await text(him, '.main'); console.log('   partner sees:', pt.replace(/\n+/g, ' | ').slice(0, 200));
  ok(/Anna/.test(pt) && /Periode/.test(pt), 'partner sees her name and phase');
  ok(!/Stimmung|Müde|Symptome|Krämpfe|Schmerz/.test(pt), 'partner sees no mood, symptoms or pain that were not shared');
  const him2 = await mk('him2'); await him2.click('[data-act=joinLink]'); await him2.fill('#fCode', code); await him2.click('button[type=submit]'); await him2.waitForTimeout(700);
  ok(await him2.locator('#fCode').count() === 1, 'invite is single use');
  /* she shares mood, then pain (module on), then switches the pain module off */
  await her.click('[data-act=toggleShare][data-v=mood]'); await her.waitForTimeout(2200);
  await him.click('[data-act=pRefresh]'); await him.waitForTimeout(700);
  ok(/Müde/.test(await text(him, '.main')), 'partner sees the mood after she shares it');
  await her.click('[data-act=goPage][data-v=""]'); await her.click('[data-act=goPage][data-v=modules]'); await her.click('[data-act=toggleModule][data-v=pain]');
  await her.click('[data-v=home]'); await her.click('.fab'); await her.click('[data-g=pain][data-v="7"]'); await her.click('[data-act=saveSheet]'); await her.waitForTimeout(500);
  await her.click('[data-v=us]'); await her.click('[data-act=goPage][data-v=partner]');
  ok(await her.locator('[data-act=toggleShare][data-v=pain]').count() === 1 && await her.locator('[data-act=toggleShare][data-v=pain][aria-checked=true]').count() === 0, 'pain can be shared but is off by default');
  await her.click('[data-act=toggleShare][data-v=pain]'); await her.waitForTimeout(2200);
  await him.click('[data-act=pRefresh]'); await him.waitForTimeout(700);
  ok(/7\/10/.test(await text(him, '.main')), 'partner sees pain once she shares it');
  await her.click('[data-act=goPage][data-v=""]'); await her.click('[data-act=goPage][data-v=modules]'); await her.click('[data-act=toggleModule][data-v=pain]'); await her.waitForTimeout(2200);
  await him.click('[data-act=pRefresh]'); await him.waitForTimeout(700);
  ok(!/Schmerz|7\/10/.test(await text(him, '.main')), 'a module she switches off disappears from the partner view');
  /* revoke */
  await her.click('[data-act=goPage][data-v=""]'); await her.click('[data-act=goPage][data-v=partner]'); await her.waitForTimeout(800);
  ok(/1 Partner verbunden/.test(await text(her)), 'she sees 1 partner');
  await her.click('[data-act=revoke]'); await her.click('[data-act=revoke]'); await her.waitForTimeout(1000);
  await him.click('[data-act=pRefresh]'); await him.waitForTimeout(700);
  ok(/Noch keine Daten/.test(await text(him, '.main')), 'partner sees nothing after she disconnects him');
  /* new phone */
  const her2 = await mk('her2');
  await her2.click('[data-act=restoreLink]'); await her2.fill('#fCode', 'AAAA-BBBB'); await her2.click('button[type=submit]'); await her2.waitForTimeout(500);
  ok(await her2.locator('#fCode').count() === 1, 'bad recovery code rejected');
  await her2.fill('#fCode', 'A'.repeat(52)); await her2.click('button[type=submit]'); await her2.waitForTimeout(800);
  ok(await her2.locator('#fCode').count() === 1, 'unknown recovery code rejected');
  await her2.fill('#fCode', rec); await her2.click('button[type=submit]'); await her2.waitForTimeout(1800);
  const st = await her2.evaluate(() => ({ name: P.name, logs: Object.keys(P.logs).length, note: (P.logs[TODAY] || {}).note, mods: P.modules, share: P.share, schema: P.schema }));
  const st1 = await her.evaluate(() => ({ mods: P.modules, share: P.share }));
  console.log('   restored:', JSON.stringify({ name: st.name, logs: st.logs, note: st.note }));
  ok(st.name === 'Anna' && st.note === 'GEHEIME-NOTIZ-xyz', 'restore on a new phone brings back name and note');
  ok(JSON.stringify(st.mods) === JSON.stringify(st1.mods) && JSON.stringify(st.share) === JSON.stringify(st1.share), 'modules and sharing choices come back too');
  ok(/Hi Anna/.test(await text(her2)), 'the restored phone opens at home');
  /* old and new versions side by side: unknown row types and unknown settings must survive */
  const space = await her2.evaluate(() => Sync._test.space());
  await her2.evaluate(async () => { const s = await Sync._test.seal({ t: 'future-thing', x: 1 }, 'ffffffffffffffffffffffffffffffff'); window.__fut = s; });
  const fut = await her2.evaluate(() => window.__fut);
  db.entries[space + '|ffffffffffffffffffffffffffffffff'] = { k: 'ffffffffffffffffffffffffffffffff', ct: fut.ct, iv: fut.iv, deleted: false, ts: Date.now(), space_id: space };
  /* a newer app writes a setting this version does not know about */
  const meta = db.entries[space + '|meta']; const cur = await her2.evaluate(async r => await Sync._test.open(r), meta);
  const mm = await her2.evaluate(async o => await Sync._test.seal(o, 'meta'), Object.assign({}, cur, { futureSetting: { a: 1 } }));
  db.entries[space + '|meta'] = Object.assign({}, meta, { ct: mm.ct, iv: mm.iv, ts: Date.now() + 5000 });
  await her2.evaluate(() => Sync.syncNow()); await her2.waitForTimeout(600);
  ok(!Object.keys(await her2.evaluate(() => P.logs)).includes('undefined') && await her2.evaluate(() => Object.keys(P.logs).every(k => /^\d{4}-/.test(k))), 'a row type from the future is ignored, not turned into a day');
  ok((await her2.evaluate(() => P.metaExtra)).futureSetting.a === 1, 'unknown settings are kept');
  await her2.click('[data-act=quickMood][data-v=happy]'); await her2.waitForTimeout(2500);
  const after = await her2.evaluate(async r => await Sync._test.open(r), db.entries[space + '|meta']);
  ok(after.futureSetting && after.futureSetting.a === 1 && after.modules, 'the next save writes the unknown setting back (nothing lost)');
  /* edits and deletes travel */
  await her.evaluate(() => Sync.syncNow()); await her.waitForTimeout(800);
  ok((await her.evaluate(() => P.logs[TODAY].mood)) === 'happy', 'a change from the second phone arrives on the first');
  await her.evaluate(() => { delete P.logs[TODAY]; recomputeStarts(); changed({ days: [TODAY], meta: true }); }); await her.waitForTimeout(2500);
  await her2.evaluate(() => Sync.syncNow()); await her2.waitForTimeout(800);
  ok(await her2.evaluate(() => !P.logs[TODAY]), 'a deletion travels to the other phone');
  /* delete everything: cloud too */
  await her.click('[data-v=us]'); await her.click('[data-act=goPage][data-v=""]').catch(() => { }); await her.click('[data-act=goPage][data-v=privacy]');
  await her.fill('#delConf', 'löschen'); await her.click('[data-act=wipe]'); await her.click('[data-act=wipe]'); await her.waitForTimeout(1500);
  ok(Object.keys(db.entries).length === 0 && Object.keys(db.shared).length === 0, 'delete all also empties the cloud');
  ok(await her.locator('[data-act=introGo]').count() === 1, 'and starts over at the intro screen');
  await b.close(); srv.close();
})().catch(e => { console.log('ERR', e); process.exit(1); });
