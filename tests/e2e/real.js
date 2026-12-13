/* The same story against the real Supabase project named in config.js. Creates test users, cleans its entries up at the end.
   Run on purpose only: node tests/e2e/real.js */
const { chromium } = require('playwright');
const serve = require('./static.js');
const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) process.exitCode = 1; };
(async () => {
  const srv = serve(); await new Promise(r => srv.listen(0, r)); const base = 'http://localhost:' + srv.address().port + '/';
  const b = await chromium.launch();
  const mk = async n => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'de-DE', serviceWorkers: 'block' }); const p = await c.newPage(); p.on('pageerror', e => console.log('[' + n + '] PAGEERROR', e.message)); await p.goto(base); await p.waitForTimeout(500); return p; };
  const rows = (p, t) => p.evaluate(async t0 => { const c = window.supabase.createClient(BLOOMIE_CONFIG.supabaseUrl, BLOOMIE_CONFIG.anonKey, { auth: { persistSession: true, storageKey: 'bloomie-auth' } }); const r = await c.from(t0).select('*'); return { n: (r.data || []).length, err: r.error && r.error.message, data: r.data }; }, t);
  const txt = (p, s = 'body') => p.locator(s).innerText();
  const her = await mk('her');
  await her.click('[data-act=introGo]');
  await her.fill('#fName', 'TestAnna'); await her.click('#onbForm button[type=submit]'); await her.click('[data-act=qAllSkip]'); await her.click('[data-act=qConfirm]');
  await her.click('[data-act=syncEnable]'); await her.waitForTimeout(4500);
  const rec = await her.evaluate(() => Sync.recoveryCode()); ok(/^([A-Z2-7]{4}-){12}[A-Z2-7]{4}$/.test(rec) && await her.evaluate(() => S.syncOk) === true, 'sync switched on against the real project');
  await her.click('[data-act=qFinish]');
  await her.click('.fab'); await her.click('[data-g=flow][data-v=heavy]'); await her.click('[data-g=mood][data-v=tired]'); await her.click('[data-g=sym][data-v=cramps]'); await her.fill('#shNote', 'GEHEIME-NOTIZ-real'); await her.click('[data-act=saveSheet]'); await her.waitForTimeout(4500);
  const e1 = await rows(her, 'entries'); ok(e1.n >= 2 && !e1.err && !/GEHEIME|TestAnna|cramps|heavy|modules/.test(JSON.stringify(e1.data)), 'her rows are there and are ciphertext (' + e1.n + ')');
  await her.click('[data-v=us]'); await her.click('[data-act=goPage][data-v=partner]'); await her.click('[data-act=toggleShare][data-v=period]'); await her.click('[data-act=toggleShare][data-v=mood]'); await her.waitForTimeout(4500);
  const s1 = await rows(her, 'shared'); ok(s1.n === 1 && !/GEHEIM/.test(JSON.stringify(s1.data)), 'snapshot without notes: ' + JSON.stringify(s1.data && s1.data[0] && s1.data[0].payload));
  await her.click('[data-act=inviteGen]'); await her.waitForTimeout(1800);
  const code = (await her.locator('.card:has(h3:text("Partner")) .code').first().innerText()).trim(); ok(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(code), 'invite ' + code);
  const him = await mk('him'); await him.click('[data-act=joinLink]'); await him.fill('#fCode', 'ZZZZ-ZZZZ'); await him.click('button[type=submit]'); await him.waitForTimeout(2200);
  ok(await him.locator('#fCode').count() === 1, 'wrong invite rejected');
  await him.fill('#fCode', code); await him.click('button[type=submit]'); await him.waitForTimeout(4000);
  const pt = await txt(him, '.main'); ok(/TestAnna/.test(pt) && /Müde/.test(pt) && !/Krämpfe|GEHEIM/.test(pt), 'partner sees name, phase and the shared mood only');
  ok((await rows(him, 'entries')).n === 0 && (await rows(him, 'shared')).n === 1, 'partner cannot read entries, can read the snapshot');
  await her.click('[data-act=goPage][data-v=""]'); await her.click('[data-act=goPage][data-v=partner]'); await her.waitForTimeout(3000);
  await her.click('[data-act=revoke]'); await her.click('[data-act=revoke]'); await her.waitForTimeout(2500);
  await him.click('[data-act=pRefresh]'); await him.waitForTimeout(2500); ok(/Noch keine Daten/.test(await txt(him, '.main')), 'partner sees nothing after revoke');
  const her2 = await mk('her2'); await her2.click('[data-act=restoreLink]'); await her2.fill('#fCode', rec); await her2.click('button[type=submit]'); await her2.waitForTimeout(5000);
  const st = await her2.evaluate(() => ({ n: P.name, note: (P.logs[TODAY] || {}).note })); ok(st.n === 'TestAnna' && st.note === 'GEHEIME-NOTIZ-real', 'restore on a new phone');
  await her.click('[data-v=us]'); await her.click('[data-act=goPage][data-v=privacy]'); await her.fill('#delConf', 'LÖSCHEN'); await her.click('[data-act=wipe]'); await her.click('[data-act=wipe]'); await her.waitForTimeout(4000);
  ok((await rows(her2, 'entries')).n === 0, 'cleanup: test entries wiped');
  await b.close(); srv.close();
})().catch(e => { console.log('ERR', e); process.exit(1); });
