/* one person, one phone: the whole app from the questionnaire to the export. Needs playwright. */
const { chromium } = require('playwright');
const serve = require('./static.js');
const out = process.env.SHOTS || '/tmp';
const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) process.exitCode = 1; };
(async () => {
  const srv = serve((q, r, f) => { if (f === '/config.js') { r.writeHead(200, { 'content-type': 'text/javascript' }); r.end('window.BLOOMIE_CONFIG={supabaseUrl:"",anonKey:""};'); return true; } });
  await new Promise(r => srv.listen(0, r));
  const base = 'http://localhost:' + srv.address().port + '/';
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'de-DE', serviceWorkers: 'block', acceptDownloads: true });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push('PE ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/fonts|Failed to load/.test(m.text())) errs.push(m.text()); });
  const shot = n => p.screenshot({ path: `${out}/${n}.png` });
  await p.goto(base); await p.waitForTimeout(400); await shot('f00-intro'); await p.click('[data-act=introGo]'); await shot('f01-welcome');
  await p.fill('#fName', 'Anna'); await p.click('#onbForm button[type=submit]');
  ok(await p.evaluate(() => S.step) === 'goals', 'welcome leads to the questionnaire');
  await p.click('[data-act=qMulti][data-v=period]'); await p.click('[data-act=qMulti][data-v=ttc]'); await shot('f02-goals'); await p.click('[data-act=qNext]');
  await p.click('[data-act=qOne][data-v=irregular]'); await p.click('[data-act=qNext]');
  await p.click('[data-act=qSkip]');                                       // contraception skipped
  ok(await p.evaluate(() => S.step) === 'track', 'a skipped question moves on');
  await shot('f03-track'); await p.click('[data-act=qNext]'); await p.click('[data-act=qNext]');   // detail skipped with next
  await p.click('[data-act=qOne][data-v=select]'); await p.click('[data-act=qNext]');
  ok(await p.evaluate(() => S.step) === 'overview', 'overview reached');
  const prop = await p.evaluate(() => JSON.stringify({ f: S.prop.modules.fertile, l: S.prop.modules.lh, share: S.prop.share, max: S.prop.outlier.max }));
  console.log('   proposal', prop);
  ok(JSON.parse(prop).f === true && JSON.parse(prop).max === 90, 'ttc + irregular produce fertile module and wide outlier limits');
  await shot('f04-overview');
  await p.click('[data-act=pMod][data-v=lh]');                              // she changes the proposal
  const before = await p.evaluate(() => P.modules.lh); ok(before === false, 'nothing applied before she confirms');
  await p.click('[data-act=qConfirm]'); ok(await p.evaluate(() => P.modules.lh === true || P.modules.lh === false) && await p.evaluate(() => S.step) === 'backup', 'confirm applies');
  await shot('f05-backup'); await p.click('[data-act=qFinish]'); await p.waitForTimeout(600);
  ok(/Hi Anna/.test(await p.locator('body').innerText()), 'home greets her by name'); await shot('f06-home');
  /* log a rich day */
  await p.click('.fab'); await p.waitForTimeout(300);
  await p.click('[data-g=flow][data-v=heavy]'); ok(await p.locator('[data-g=pain]').count() === 0, 'pain chips are not offered while the pain module is off'); await p.click('[data-g=mood][data-v=tired]'); await p.click('[data-g=sym][data-v=cramps]');
  const mods = await p.evaluate(() => P.modules); console.log('   modules on:', Object.keys(mods).filter(k => mods[k]).join(','));
  await p.fill('#shNote', 'Wärmflasche'); await p.fill('#shTagNew', 'ruhig'); await p.click('[data-act=addTag]');
  await shot('f07-sheet'); await p.click('[data-act=saveSheet]'); await p.waitForTimeout(400);
  const day = await p.evaluate(() => P.logs[TODAY]); console.log('   today:', JSON.stringify(day));
  ok(day.flow === 'heavy' && day.mood === 'tired' && day.sym[0] === 'cramps' && day.note === 'Wärmflasche' && day.tags[0] === 'ruhig', 'day saved with the visible modules');
  ok(!('pain' in day) || mods.pain, 'pain only stored when its module is on');
  /* multi day */
  await p.click('.fab'); await p.click('[data-act=rangeToggle]');
  const from = await p.evaluate(() => fromNum(T - 25)), to = await p.evaluate(() => fromNum(T - 21));
  await p.fill('#rgFrom', from); await p.fill('#rgTo', to); await p.click('[data-g=flow][data-v=medium]'); await p.click('[data-act=saveSheet]'); await p.waitForTimeout(400);
  const st = await p.evaluate(() => ({ starts: P.starts, n: Object.keys(P.logs).filter(d => P.logs[d].flow === 'medium').length }));
  console.log('   starts', JSON.stringify(st.starts)); ok(st.n === 5 && st.starts.includes(from), 'five days logged at once, cycle start detected');
  /* calendar, patterns, more */
  await p.click('[data-v=cal]'); await shot('f08-cal');
  await p.click('[data-v=ins]'); await shot('f09-patterns');
  await p.fill('#q', 'wärm'); ok(/Wärmflasche|Anna|2026/.test(await p.locator('#qres').innerText()) && await p.locator('#qres .hrow').count() === 1, 'search finds the note');
  await p.click('[data-v=us]'); await shot('f10-more');
  for (const pg of ['partner', 'modules', 'cycle', 'privacy', 'backup', 'about']) { await p.click(`[data-act=goPage][data-v=${pg}]`); await p.waitForTimeout(150); await shot('f11-' + pg); await p.click('[data-act=goPage][data-v=""]'); }
  /* simple mode and back */
  await p.click('[data-act=goPage][data-v=modules]'); const beforeMods = await p.evaluate(() => JSON.stringify(P.modules));
  await p.click('[data-act=setDetail][data-v=simple]'); ok(await p.evaluate(() => Object.values(P.modules).every(v => !v)), 'simple switches every module off');
  await p.click('[data-v=home]'); await shot('f12-simple'); const simpleTxt = await p.locator('body').innerText();
  ok(!/Wie geht/.test(simpleTxt) && /Periode/.test(simpleTxt), 'simple home hides the mood row');
  await p.click('.fab'); ok(await p.locator('#shT').count() === 1 && await p.locator('[data-g=mood]').count() === 0 && await p.locator('[data-g=flow][data-v=medium]').count() === 1, 'simple sheet only offers the period day'); await p.click('[data-act=closeSheet]');
  ok(await p.evaluate(() => P.logs[TODAY].mood) === 'tired', 'hidden data is kept');
  await p.click('[data-v=us]'); await p.click('[data-act=goPage][data-v=modules]'); await p.click('[data-act=setDetail][data-v=standard]');
  ok(await p.evaluate(() => JSON.stringify(P.modules)) === beforeMods, 'back to standard restores her own choices');
  /* dark mode + lock */
  await p.click('[data-v=us]'); await p.click('[data-act=goPage][data-v=privacy]'); await p.click('[data-act=setTheme][data-v=dark]'); await shot('f13-dark-privacy');
  await p.click('[data-v=home]'); await shot('f14-dark-home'); await p.click('[data-v=us]'); await p.click('[data-act=goPage][data-v=privacy]'); await p.click('[data-act=setTheme][data-v=light]');
  await p.click('[data-act=pinNew]'); for (const d of '1234') await p.click(`[data-act=pin][data-v="${d}"]`); await p.waitForTimeout(200); for (const d of '1234') await p.click(`[data-act=pin][data-v="${d}"]`); await p.waitForTimeout(500);
  ok(await p.evaluate(() => !!P.lock && P.lock.hash.length === 64), 'PIN set (hashed, not stored in clear)');
  ok(!JSON.stringify(await p.evaluate(() => P.lock)).includes('1234'), 'PIN never stored');
  await p.evaluate(() => { S.locked = true; S.pin = ''; render(); }); ok(await p.locator('.lockscreen').count() === 1 && !/Anna/.test(await p.locator('body').innerText()), 'locked screen shows no data'); await shot('f15-lock');
  for (const d of '0000') await p.click(`[data-act=pin][data-v="${d}"]`); await p.waitForTimeout(500); ok(await p.evaluate(() => S.locked), 'wrong PIN stays locked');
  for (const d of '1234') await p.click(`[data-act=pin][data-v="${d}"]`); await p.waitForTimeout(500); ok(!(await p.evaluate(() => S.locked)), 'right PIN unlocks');
  /* demo data never mixes */
  const real = await p.evaluate(() => JSON.stringify({ l: P.logs, s: P.starts, m: P.modules }));
  await p.click('[data-v=us]'); await p.click('[data-act=goPage][data-v=backup]');
  for (const kind of ['regular', 'irregular', 'pill']) {
    await p.click(`[data-act=demoOn][data-v=${kind}]`); await p.waitForTimeout(200);
    for (const tab of ['home', 'cal', 'ins']) { await p.click(`[data-v=${tab}]`); await p.waitForTimeout(150); if (tab === 'home' || tab === 'ins') await shot(`f16-${kind}-${tab}`); }
    await p.click('[data-v=us]'); await p.click('[data-act=goPage][data-v=backup]');
    await p.click('[data-act=demoOff]'); await p.waitForTimeout(150);
    ok(await p.evaluate(() => JSON.stringify({ l: P.logs, s: P.starts, m: P.modules })) === real, 'sample data "' + kind + '" removed, real entries untouched');
  }
  /* exports */
  const pdf = await p.evaluate(() => { const b = Report.build(reportData(), reportLabels()); return b.length; }); ok(pdf > 800, 'doctor PDF builds (' + pdf + ' bytes)');
  const bk = await p.evaluate(async () => { const t = exportData(); const e = await Backup.encrypt(t, 'pw'); return [t.length, Backup.isEncrypted(e), (await Backup.decrypt(e, 'pw')) === t]; }); ok(bk[1] && bk[2], 'encrypted backup round trip');
  const imp = await p.evaluate(() => { const snap = JSON.stringify(P.logs); const o = JSON.parse(exportData()); const n = importObject(o); return [n, JSON.stringify(P.logs) !== undefined]; }); ok(imp[0] >= 6, 'own backup imports (' + imp[0] + ' days)');
  console.log('page errors:', errs); ok(errs.length === 0, 'no page errors');
  await b.close(); srv.close();
})().catch(e => { console.log('ERR', e); process.exit(1); });
