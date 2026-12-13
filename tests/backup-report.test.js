const test = require('node:test'), assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const Backup = require('../js/backup.js'), Report = require('../js/report.js');

test('password-protected backup: round trip, wrong password fails, plain JSON is detected', async () => {
  const json = JSON.stringify({ app: 'bloomie', data: { name: 'Anna', logs: { '2026-12-02': { note: 'Geheim äöü' } } } });
  const enc = await Backup.encrypt(json, 'sesam öffne dich');
  assert.equal(Backup.isEncrypted(enc), true); assert.equal(Backup.isEncrypted(json), false);
  assert.equal(enc.includes('Geheim'), false); assert.equal(enc.includes('Anna'), false);
  assert.equal(await Backup.decrypt(enc, 'sesam öffne dich'), json);
  await assert.rejects(() => Backup.decrypt(enc, 'falsch'));
  const enc2 = await Backup.encrypt(json, 'sesam öffne dich');
  assert.notEqual(enc, enc2, 'fresh salt and iv every time');
});

test('doctor report is a valid PDF with umlauts, brackets and several pages', () => {
  const L = { title: 'Zyklusübersicht', summary: 'Zusammenfassung', cycles: 'Zyklen', colStart: 'Beginn', colLen: 'Länge', colPer: 'Periode', colNote: 'Hinweis', symptoms: 'Symptome', days: '{n} Tage', notes: 'Notizen', disclaimer: 'Selbst erfasste Daten (keine Diagnose).' };
  const rows = Array.from({ length: 70 }, (_, i) => ({ start: '2026-01-' + String(1 + (i % 28)).padStart(2, '0'), len: 28 + (i % 3), per: 5, note: i % 9 === 0 ? 'ungewöhnlich lang (Ausreißer)' : '' }));
  const bytes = Report.build({ name: 'Anna Müller', range: '01.01.2026 – 13.12.2026', rows, stats: [['Ø Zykluslänge', '28 Tage ± 2'], ['Periodendauer', '5 Tage']],
    symptoms: [['Krämpfe', 12], ['Kopfschmerzen', 4]], notes: [['02.12.2026', 'Tee und Wärmflasche (hilft) \\ ' + 'lang '.repeat(60)]] }, L);
  const head = Buffer.from(bytes.slice(0, 8)).toString('latin1');
  assert.ok(head.startsWith('%PDF-1.4'));
  const f = path.join(os.tmpdir(), 'bloomie-report-test.pdf'); fs.writeFileSync(f, bytes);
  let txt = null; try { txt = execFileSync('pdftotext', ['-layout', f, '-'], { encoding: 'utf8' }); } catch (e) { /* pdftotext not installed */ }
  if (txt) {
    assert.ok(txt.includes('Zyklusübersicht')); assert.ok(txt.includes('Anna Müller')); assert.ok(txt.includes('Krämpfe')); assert.ok(txt.includes('ungewöhnlich lang (Ausreißer)'));
    assert.ok(txt.includes('Wärmflasche (hilft)')); assert.ok(txt.includes('28 Tage ± 2')); assert.ok((txt.match(/\f/g) || []).length >= 1, 'more than one page');
  }
  const pages = (Buffer.from(bytes).toString('latin1').match(/\/Type \/Page /g) || []).length;
  assert.ok(pages >= 2, 'pages ' + pages);
});
