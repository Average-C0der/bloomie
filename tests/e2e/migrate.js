/* The phone that still holds what the first live version saved: everything must be there after the update. Needs playwright. */
const { chromium } = require('playwright');
const serve = require('./static.js');
const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) process.exitCode = 1; };
const iso = (off) => { const d = new Date(Date.now() + off * 864e5); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
(async () => {
  const srv = serve((q, r, f) => { if (f === '/config.js') { r.writeHead(200, { 'content-type': 'text/javascript' }); r.end('window.BLOOMIE_CONFIG={supabaseUrl:"",anonKey:""};'); return true; } });
  await new Promise(r => srv.listen(0, r)); const base = 'http://localhost:' + srv.address().port + '/';
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'de-DE', serviceWorkers: 'block' }); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/fonts|Failed to load/.test(m.text())) errs.push(m.text()); });
  /* what the live version stored (schema 1: no modules, no profile, share with three keys) */
  const s1 = iso(-40), s2 = iso(-12);
  const old = { lang: 'de', name: 'Anna', onboarded: true, demo: false, backup: '', cycleLen: 28, periodLen: 5, base: s1, starts: [s1, s2], ends: { [s1]: iso(-36) },
    logs: { [s2]: { flow: 'heavy', mood: 'tired', sym: ['cramps'], note: 'Tee', ts: 5 }, [iso(-11)]: { flow: 'medium', ts: 6 }, [iso(-5)]: { mood: 'happy', ts: 7 } }, tomb: { [iso(-30)]: 9 }, metaTs: 11,
    share: { period: true, mood: true, sym: false }, role: 'owner', space: '', sync: { on: false, master: '', last: 0, dirty: { days: {}, meta: false, shared: false } } };
  await p.addInitScript(o => { if (!localStorage.getItem('bloomie-v2')) localStorage.setItem('bloomie-v2', JSON.stringify(o)); }, old);
  await p.goto(base); await p.waitForTimeout(600);
  const txt = await p.locator('body').innerText();
  ok(/Hi Anna/.test(txt) && !(await p.locator('#fName').count()), 'she lands on home, not in the welcome flow');
  ok(/Möchtest du Bloomie an dich anpassen/.test(txt), 'a quiet inline card offers the questions (no pop-up)');
  const st = await p.evaluate(() => ({ logs: P.logs, starts: P.starts, ends: P.ends, tomb: P.tomb, metaTs: P.metaTs, mods: P.modules, share: P.share, schema: P.schema, name: P.name }));
  ok(JSON.stringify(st.logs) === JSON.stringify(old.logs), 'all entries are exactly as before');
  ok(JSON.stringify(st.starts) === JSON.stringify(old.starts) && JSON.stringify(st.ends) === JSON.stringify(old.ends) && JSON.stringify(st.tomb) === JSON.stringify(old.tomb) && st.metaTs === 11, 'cycles, period ends and deletions are kept');
  ok(st.mods.flow && st.mods.symptoms && st.mods.mood && st.mods.notes && st.mods.fertile && !st.mods.bbt, 'she keeps every feature she had, new ones are off');
  ok(st.share.period && st.share.mood && !st.share.sym && st.share.pain === false, 'sharing choices carried over, new categories off');
  ok(st.schema === 2, 'schema stamped');
  await p.click('[data-v=cal]'); await p.click(`[data-act=selDay][data-date="${s2}"]`);
  ok(/Stark/.test(await p.locator('.dayinfo').innerText()) && /Tee/.test(await p.locator('.dayinfo').innerText()), 'an old entry still shows its flow and note');
  await p.reload(); await p.waitForTimeout(500);
  const again = await p.evaluate(() => JSON.stringify(P.logs)); ok(again === JSON.stringify(old.logs), 'second start changes nothing');
  await p.click('[data-act=bnSkip]').catch(() => { }); await p.reload(); await p.waitForTimeout(400);
  ok(!/Möchtest du Bloomie an dich anpassen/.test(await p.locator('body').innerText()), '"not now" is remembered');
  console.log('page errors:', errs); ok(errs.length === 0, 'no page errors');
  await b.close(); srv.close();
})().catch(e => { console.log('ERR', e); process.exit(1); });
