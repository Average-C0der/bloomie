const test = require('node:test'), assert = require('node:assert/strict');
const M = require('../js/model.js');

/* what a phone running the live version before this release has in localStorage */
const liveV2 = () => ({ lang: 'de', name: 'Anna', onboarded: true, demo: false, backup: '', cycleLen: 28, periodLen: 5, base: '2026-12-02',
  starts: ['2026-11-04', '2026-12-02'], ends: { '2026-11-04': '2026-11-08' },
  logs: { '2026-12-02': { flow: 'heavy', mood: 'tired', sym: ['cramps'], note: 'Tee', ts: 5 }, '2026-12-03': { flow: 'medium', ts: 6 } },
  tomb: { '2026-12-01': 7 }, metaTs: 9, share: { period: true, mood: true, sym: false }, role: 'owner', space: '',
  sync: { on: true, master: 'ABC', last: 1, dirty: { days: {}, meta: false, shared: false } } });

test('migration keeps every entry and setting of the live version', () => {
  const before = JSON.parse(JSON.stringify(liveV2()));
  const P = M.migrate(liveV2());
  assert.deepEqual(P.logs, before.logs); assert.deepEqual(P.starts, before.starts); assert.deepEqual(P.ends, before.ends);
  assert.deepEqual(P.tomb, before.tomb); assert.equal(P.name, 'Anna'); assert.equal(P.base, '2026-12-02'); assert.equal(P.metaTs, 9);
  assert.equal(P.sync.master, 'ABC'); assert.equal(P.schema, 2);
  assert.equal(P.share.period, true); assert.equal(P.share.mood, true); assert.equal(P.share.sym, false); assert.equal(P.share.pain, false);
  ['flow', 'symptoms', 'mood', 'notes', 'fertile'].forEach(k => assert.equal(P.modules[k], true, k + ' stays on for existing users'));
  ['bbt', 'lh', 'pill', 'sex', 'weight'].forEach(k => assert.equal(P.modules[k], false, k));
  assert.equal(P.outlier.min, 18); assert.equal(P.outlier.max, 60);
});

test('migration is idempotent and does not overwrite later choices', () => {
  const P = M.migrate(liveV2());
  P.modules.bbt = true; P.modules.fertile = false; P.outlier = { on: false, min: 10, max: 90 }; P.name = 'Anna2';
  const snap = JSON.stringify(P);
  M.migrate(P); M.migrate(P);
  assert.equal(JSON.stringify(P), snap);
});

test('a brand new state gets sensible defaults', () => {
  const P = M.migrate({ onboarded: false, logs: {}, starts: [] });
  assert.equal(P.modules.flow, true); assert.equal(P.modules.fertile, false); assert.equal(M.detailOf(P.modules), 'standard');
});

test('presets only switch toggles; simple is empty, all is everything', () => {
  assert.equal(M.IDS.filter(i => M.preset('simple')[i]).length, 0);
  assert.equal(M.IDS.filter(i => M.preset('all')[i]).length, M.IDS.length);
  assert.equal(M.detailOf(M.preset('simple')), 'simple'); assert.equal(M.detailOf(M.preset('all')), 'all');
  assert.equal(M.preset('pill').pill, true); assert.equal(M.preset('pill').fertile, false);
  assert.equal(M.preset('ttc').lh, true); assert.equal(M.preset('ttc').bbt, true);
  assert.equal(M.preset('standard').fertile, false);
});

test('questionnaire proposal: goals, contraception, detail, regularity and sharing', () => {
  const ttc = M.suggest({ goals: ['ttc'], regularity: 'regular', contra: 'none', detail: 'standard', shareMode: 'none' });
  assert.equal(ttc.modules.fertile, true); assert.equal(ttc.modules.lh, true); assert.equal(ttc.hormonal, false);
  assert.deepEqual(Object.values(ttc.share).filter(Boolean), []);
  const pill = M.suggest({ goals: ['pill', 'period'], contra: 'pill', pillScheme: '24/4', pillStart: '2026-12-01', shareMode: 'period' });
  assert.equal(pill.modules.pill, true); assert.equal(pill.modules.fertile, false); assert.equal(pill.hormonal, true);
  assert.deepEqual(pill.pillPlan, { scheme: '24/4', packStart: '2026-12-01' }); assert.equal(pill.share.period, true); assert.equal(pill.share.mood, false);
  const simple = M.suggest({ goals: ['symptoms'], detail: 'simple' });
  assert.equal(M.IDS.filter(i => simple.modules[i]).length, 0); assert.equal(simple.detail, 'simple');
  const all = M.suggest({ goals: [], detail: 'all' });
  assert.equal(all.modules.bbt, true);
  const irr = M.suggest({ regularity: 'irregular' });
  assert.equal(irr.outlier.max, 90); assert.equal(irr.outlier.on, true);
  const sel = M.suggest({ shareMode: 'select' });
  assert.equal(sel.share.period && sel.share.mood, true); assert.equal(sel.share.sym, false);
  const custom = M.suggest({ goals: ['period'], track: ['flow', 'weight'] });
  assert.equal(custom.modules.weight, true); assert.equal(custom.modules.mood, false);
  assert.equal(M.suggest({}).modules.flow, true);
});

const snapBase = { name: 'Anna', today: '2026-12-13', phase: 'luteal', next: '2027-01-02', nextEarly: '2026-12-31', nextLate: '2027-01-04', lateDays: 0,
  fertile: { from: '2026-12-01', to: '2026-12-07' }, hormonal: false,
  log: { mood: 'happy', sym: ['cramps'], pain: 4, sleep: 7, lh: 'pos', pill: 'taken', note: 'GEHEIM', weight: 60, bbt: 36.5, sex: 'prot', meds: ['x'], tags: ['t'], cm: 3 } };

test('partner snapshot: nothing unless she shares; only active modules; never private fields', () => {
  const none = M.snapshot(Object.assign({}, snapBase, { share: M.emptyShare(), modules: M.preset('all') }));
  assert.equal(none, null);
  const onlyPeriod = M.snapshot(Object.assign({}, snapBase, { share: Object.assign(M.emptyShare(), { period: true }), modules: M.preset('all') }));
  assert.equal(onlyPeriod.phase, 'luteal'); assert.equal(onlyPeriod.next, '2027-01-02'); assert.deepEqual(onlyPeriod.range, ['2026-12-31', '2027-01-04']);
  ['mood', 'sym', 'pain', 'sleep', 'lh', 'pill', 'fertile'].forEach(k => assert.equal(k in onlyPeriod, false, k + ' not shared'));
  const allOn = Object.fromEntries(M.SHARE_KEYS.map(k => [k, true]));
  const full = M.snapshot(Object.assign({}, snapBase, { share: allOn, modules: M.preset('all') }));
  assert.equal(full.mood, 'happy'); assert.equal(full.pain, 4); assert.equal(full.lh, 'pos'); assert.equal(full.pill, 'taken'); assert.equal(full.fertile.to, '2026-12-07');
  const json = JSON.stringify(full);
  ['GEHEIM', 'weight', 'bbt', 'sex', 'meds', 'tags', 'cm', 'note'].forEach(k => assert.equal(json.includes(k), false, 'never in snapshot: ' + k));
  /* modules switched off never show up, even when the category is switched on */
  const off = M.snapshot(Object.assign({}, snapBase, { share: allOn, modules: Object.assign(M.preset('all'), { pain: false, lh: false, pill: false, fertile: false }) }));
  ['pain', 'lh', 'pill', 'fertile'].forEach(k => assert.equal(k in off, false, k + ' hidden when module is off'));
  assert.equal(off.mood, 'happy');
  /* hormonal contraception: no late message, no fertile window */
  const hor = M.snapshot(Object.assign({}, snapBase, { share: allOn, modules: M.preset('all'), hormonal: true, lateDays: 6 }));
  assert.equal(hor.late, 0); assert.equal('fertile' in hor, false);
});

test('which fields are shown follows the modules; data stays', () => {
  const mods = M.preset('standard');
  assert.equal(M.visible(mods, 'flow'), true); assert.equal(M.visible(mods, 'pain'), false); assert.equal(M.visible(mods, 'mood'), true);
  assert.equal(M.hasVisibleData({ pain: 5 }, mods), false); assert.equal(M.hasVisibleData({ pain: 5 }, Object.assign({}, mods, { pain: true })), true);
  assert.equal(M.hasVisibleData({ flow: 'none' }, mods), false); assert.equal(M.hasVisibleData({ flow: 'light' }, M.preset('simple')), true);
});

test('CSV export and import round trip', () => {
  const logs = { '2026-12-02': { flow: 'heavy', pain: 6, mood: 'tired', sym: ['cramps', 'headache'], note: 'Tee, "heiß"\nund Ruhe', bbt: 36.45, lh: 'neg', tags: ['arbeit'] } };
  const csv = M.toCSV(logs);
  assert.ok(csv.startsWith('date,flow,pain'));
  assert.ok(csv.includes('"Tee, ""heiß""\nund Ruhe"'));
  assert.equal(M.toCSV(logs, { notes: false }).includes('Tee'), false);
  const back = M.importCSV(csv);
  assert.equal(back.count, 1); assert.equal(back.days['2026-12-02'].flow, 'heavy'); assert.equal(back.days['2026-12-02'].pain, 6);
  assert.deepEqual(back.days['2026-12-02'].sym, ['cramps', 'headache']); assert.ok(back.days['2026-12-02'].note.includes('Ruhe'));
});

test('CSV import from other apps: German dates, semicolons, plain lists of period starts', () => {
  const de = M.importCSV('Datum;Periode;Schmerzen;Notiz\n03.12.2026;stark;7;Bauch\n04.12.2026;leicht;2;\n05.12.2026;0;1;\nkaputt;1;1;x\n');
  assert.equal(de.days['2026-12-03'].flow, 'heavy'); assert.equal(de.days['2026-12-04'].flow, 'light'); assert.equal('flow' in de.days['2026-12-05'], false);
  assert.equal(de.skipped, 1); assert.equal(de.days['2026-12-03'].pain, 7);
  const us = M.importCSV('date,bleeding\n12/25/2026,1\n12/26/2026,medium\n');
  assert.equal(Object.keys(us.days).length, 2); assert.ok(us.days['2026-12-25']);
  const list = M.importCSV('2026-10-02\n2026-10-30\n2026-11-27\n', { periodLen: 4 });
  assert.equal(list.kind, 'starts'); assert.equal(list.count, 12); assert.equal(list.days['2026-10-02'].flow, 'medium'); assert.equal(list.days['2026-10-05'].flow, 'light');
  assert.equal(M.importCSV('').count, 0);
  assert.equal(M.parseDate('2026-02-31x'), null);
});

test('light is the default theme; dark and automatic only when she chose them', () => {
  assert.equal(M.migrate({ logs: {}, starts: [] }).theme, 'light');
  assert.equal(M.migrate({ logs: {}, starts: [], theme: 'auto' }).theme, 'light', 'an "auto" nobody picked becomes light');
  assert.equal(M.migrate({ logs: {}, starts: [], theme: 'auto', themeSet: true }).theme, 'auto');
  assert.equal(M.migrate({ logs: {}, starts: [], theme: 'dark', themeSet: true }).theme, 'dark');
});
