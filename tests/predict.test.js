const test = require('node:test'), assert = require('node:assert/strict');
const P = require('../js/predict.js');
const { num, iso } = P;
const D = (base, off) => iso(num(base) + off);
const startsFrom = (first, gaps) => { const s = [first]; let n = num(first); gaps.forEach(g => { n += g; s.push(iso(n)); }); return s; };
const base = { cycleLen: 28, periodLen: 5, luteal: 14 };

test('regular cycles: narrow window, high confidence, ovulation about 14 days before the next period', () => {
  const starts = startsFrom('2026-01-01', [28, 28, 28, 28, 28, 28]); // last start 2026-06-18
  const e = P.estimate({ starts, today: '2026-06-25', settings: base });
  assert.equal(e.avg, 28);
  assert.equal(e.next.n - e.last, 28);
  assert.equal(e.next.late - e.next.early, 2);          // +-1 day
  assert.equal(e.conf, 'high');
  assert.equal(e.hint, null);
  assert.equal(e.ov, e.next.n - 1 - 14);
  assert.equal(e.fertile.to - e.fertile.from, 6);
  assert.equal(e.ovSrc, 'calendar');
});

test('very irregular cycles (24 to 50 days): wide window, low confidence, honest hint', () => {
  const starts = startsFrom('2025-06-01', [24, 50, 31, 45, 27, 48, 33]);
  const e = P.estimate({ starts, today: '2026-02-20', settings: base });
  assert.equal(e.hint, 'irregular');
  assert.equal(e.conf, 'low');
  assert.ok(e.next.late - e.next.early >= 10, 'window ' + (e.next.late - e.next.early));
  assert.ok(e.avg > 30 && e.avg < 45);
  assert.equal(e.n, 7);                                   // nothing thrown away: 24..50 are all inside 18..60
});

test('too little data: cautious window and the "few" hint', () => {
  const e0 = P.estimate({ starts: ['2026-03-01'], today: '2026-03-10', settings: base });
  assert.equal(e0.n, 0); assert.equal(e0.avg, 28); assert.equal(e0.hint, 'few'); assert.equal(e0.conf, 'low');
  assert.ok(e0.next.late - e0.next.early >= 8);
  const e2 = P.estimate({ starts: startsFrom('2026-01-01', [30, 30]), today: '2026-03-05', settings: base });
  assert.equal(e2.hint, 'few');
});

test('gap in the logs: the long cycle is flagged, not silently dropped, and she can decide', () => {
  const starts = startsFrom('2026-01-01', [28, 28, 90, 28, 28]);
  const on = P.estimate({ starts, today: '2026-08-01', settings: base });
  const gap = on.cycles.find(c => c.len === 90);
  assert.equal(gap.outlier, true); assert.equal(gap.counted, false); assert.equal(on.avg, 28);
  const off = P.estimate({ starts, today: '2026-08-01', settings: Object.assign({}, base, { outlier: { on: false } }) });
  assert.equal(off.cycles.find(c => c.len === 90).counted, true); assert.ok(off.avg > 35);
  const yes = P.estimate({ starts, today: '2026-08-01', settings: Object.assign({}, base, { decisions: { [gap.from]: true } }) });
  assert.equal(yes.cycles.find(c => c.len === 90).counted, true); assert.ok(yes.avg > 35);
  const widened = P.estimate({ starts, today: '2026-08-01', settings: Object.assign({}, base, { outlier: { on: true, min: 18, max: 100 } }) });
  assert.equal(widened.cycles.find(c => c.len === 90).outlier, false);
  const no = P.estimate({ starts, today: '2026-08-01', settings: Object.assign({}, base, { decisions: { [starts[0]]: false } }) });
  assert.equal(no.cycles[0].counted, false);              // she can also exclude a normal cycle
});

test('recent cycles count more than old ones', () => {
  const starts = startsFrom('2025-01-01', [34, 34, 34, 34, 26, 26, 26, 26]);
  const e = P.estimate({ starts, today: '2026-01-05', settings: base });
  assert.ok(e.avgRaw < 30, 'weighted mean ' + e.avgRaw);
});

test('late period: neutral count after the window, never with hormonal contraception', () => {
  const starts = startsFrom('2026-01-01', [28, 28, 28, 28]);
  const last = starts[starts.length - 1];
  const inside = P.estimate({ starts, today: D(last, 28), settings: base });
  assert.equal(inside.overdue, false); assert.equal(inside.lateDays, 0);
  const late = P.estimate({ starts, today: D(last, 33), settings: base });
  assert.equal(late.overdue, true); assert.equal(late.lateDays, 5);
  const pill = P.estimate({ starts, today: D(last, 33), settings: base, hormonal: true });
  assert.equal(pill.overdue, false); assert.equal(pill.lateDays, 0); assert.equal(pill.fertile, null);
});

test('BBT: 3-over-6 rule with cover line, only backwards, disturbed days ignored', () => {
  const start = '2026-03-01', logs = {};
  const lows = [36.30, 36.35, 36.28, 36.40, 36.33, 36.31, 36.36, 36.29, 36.34, 36.38, 36.32, 36.37, 36.30, 36.35];
  lows.forEach((t, i) => { logs[D(start, i)] = { bbt: t }; });
  logs[D(start, 10)] = { bbt: 37.2, bbtx: true };         // fever day, must not matter
  [36.62, 36.68, 36.71, 36.69].forEach((t, i) => { logs[D(start, 14 + i)] = { bbt: t }; });
  const r = P.bbtShift(logs, num(start), num(start) + 20);
  assert.ok(r, 'shift found');
  assert.equal(r.high, num(start) + 14);
  assert.equal(r.ov, num(start) + 13);
  assert.ok(Math.abs(r.cover - 36.38) < 1e-9, 'cover line is the highest of the six days before the shift');
  assert.equal(P.bbtShift(logs, num(start), num(start) + 15), null, 'not enough high days yet');
  const flat = {}; for (let i = 0; i < 20; i++) flat[D(start, i)] = { bbt: 36.4 + (i % 3) * 0.02 };
  assert.equal(P.bbtShift(flat, num(start), num(start) + 19), null, 'no shift in flat data');
});

test('BBT shift moves the forecast: ovulation confirmed, next period = ovulation + luteal + 1', () => {
  const starts = startsFrom('2026-01-01', [28, 28, 28, 28]); const last = starts[starts.length - 1], logs = {};
  [36.3, 36.35, 36.28, 36.4, 36.33, 36.31, 36.36, 36.29, 36.34, 36.38, 36.32, 36.37, 36.3, 36.35, 36.3, 36.3].forEach((t, i) => { logs[D(last, i)] = { bbt: t }; });
  [36.62, 36.68, 36.71].forEach((t, i) => { logs[D(last, 16 + i)] = { bbt: t }; }); // ovulation on day 15 (offset 15)
  const e = P.estimate({ starts, today: D(last, 19), logs, settings: base });
  assert.equal(e.ovSrc, 'bbt'); assert.equal(e.ovConfirmed, true);
  assert.equal(e.ov, num(last) + 15);
  assert.equal(e.next.n, e.ov + 1 + 14);
  assert.equal(e.basis, 'bbt');
  assert.equal(e.next.late - e.next.early, 4);            // +-2 with an assumed luteal phase
});

test('positive LH test: ovulation about one day later, beats the calendar', () => {
  const starts = startsFrom('2026-01-01', [30, 30, 30]); const last = starts[starts.length - 1];
  const logs = { [D(last, 12)]: { lh: 'neg' }, [D(last, 13)]: { lh: 'pos' }, [D(last, 14)]: { lh: 'peak' } };
  const e = P.estimate({ starts, today: D(last, 15), logs, settings: base });
  assert.equal(e.ovSrc, 'lh'); assert.equal(e.ov, num(last) + 14);
  assert.equal(e.next.n, num(last) + 14 + 1 + 14);
  assert.equal(e.fertile.approx, false);
  const neg = P.estimate({ starts, today: D(last, 15), logs: { [D(last, 12)]: { lh: 'neg' } }, settings: base });
  assert.equal(neg.ovSrc, 'calendar');
});

test('cervical mucus peak is used when nothing better exists', () => {
  const starts = startsFrom('2026-01-01', [28, 28, 28]); const last = starts[starts.length - 1];
  const logs = { [D(last, 11)]: { cm: 4 }, [D(last, 12)]: { cm: 5 }, [D(last, 13)]: { cm: 5 }, [D(last, 14)]: { cm: 3 } };
  const e = P.estimate({ starts, today: D(last, 15), logs, settings: base });
  assert.equal(e.ovSrc, 'cm'); assert.equal(e.ov, num(last) + 13); assert.equal(e.fertile.approx, true);
});

test('measured luteal phase feeds the next forecast', () => {
  const starts = startsFrom('2026-01-01', [30, 30, 30, 30]), logs = {};
  for (let i = 0; i < 3; i++) { const s = starts[i]; logs[D(s, 15)] = { lh: 'pos' }; } // ovulation day 17 of 30 => luteal = 30-16-1 = 13
  const e = P.estimate({ starts, today: D(starts[4], 3), logs, settings: base });
  assert.equal(e.lutealMeasured.length, 3);
  assert.equal(e.luteal, 13);
  assert.equal(e.ov, e.next.n - 1 - 13);
});

test('pill mode: pack day, break week and the expected withdrawal bleed', () => {
  const plan = { scheme: '21/7', packStart: '2026-05-01' };
  const a = P.pillState(plan, '2026-05-10'); assert.equal(a.packDay, 10); assert.equal(a.inBreak, false);
  assert.equal(a.bleed.likely, num('2026-05-23')); assert.equal(a.daysTo, 13); // two days after the last active pill
  const b = P.pillState(plan, '2026-05-23'); assert.equal(b.inBreak, true); assert.equal(b.packDay, 23);
  const c = P.pillState(plan, '2026-06-02'); assert.equal(c.packDay, 5);        // a new pack started on day 29
  assert.equal(P.pillState({ scheme: '24/4', packStart: '2026-05-01' }, '2026-05-26').inBreak, true);
  assert.equal(P.pillState({ scheme: 'cont', packStart: '2026-05-01' }, '2026-05-26').L, 0);
  const starts = ['2026-03-04', '2026-04-01'];
  const m = P.build({ starts, today: '2026-05-10', settings: base, hormonal: true, pillPlan: plan, fertileOn: true });
  assert.equal(m.est.overdue, false);
  assert.equal(P.dayInfo(m, num('2026-05-22')).type, 'brk');          // first break day
  assert.equal(P.dayInfo(m, num('2026-05-10')).type, null);
  assert.equal(P.dayInfo(m, num('2026-05-24')).d, 24);
  assert.equal(P.dayInfo(m, num('2026-05-23')).type, 'period');       // expected withdrawal bleed starts here
  assert.equal(P.dayInfo(m, num('2026-05-23')).pred, true);
  assert.equal(P.dayInfo(m, num('2026-05-30')).type, null);          // active pills again
});

test('calendar day info: period, predicted window, fertile days and ovulation', () => {
  const starts = startsFrom('2026-01-01', [28, 28, 28, 28]); const last = starts[starts.length - 1];
  const m = P.build({ starts, today: D(last, 3), settings: base, fertileOn: true, logs: { [last]: { flow: 'medium' } } });
  assert.equal(P.dayInfo(m, num(last)).type, 'period'); assert.equal(P.dayInfo(m, num(last)).pred, false);
  assert.equal(P.dayInfo(m, num(last) + 4).type, 'period');           // predicted remainder (5 days)
  assert.equal(P.dayInfo(m, num(last) + 4).pred, true);
  assert.equal(P.dayInfo(m, num(last) + 13).type, 'ovulation');
  assert.equal(P.dayInfo(m, num(last) + 10).type, 'fertile');
  assert.equal(P.dayInfo(m, num(last) + 20).type, null);
  assert.equal(P.dayInfo(m, num(last) + 27).win, true);               // early edge of the window
  assert.equal(P.dayInfo(m, num(last) + 28).type, 'period');          // next predicted start
  const off = P.build({ starts, today: D(last, 3), settings: base, fertileOn: false });
  assert.equal(P.dayInfo(off, num(last) + 13).type, null);            // module switched off: no fertile days drawn
  assert.equal(P.phaseAt(off, num(last) + 13), 'fertile');            // but phases are still known for insights
  assert.equal(P.phaseAt(off, num(last) + 3), 'menstrual');
  assert.equal(P.phaseAt(off, num(last) + 22), 'luteal');
  assert.equal(P.phaseAt(off, num(last) + 7), 'follicular');
});

test('period length is learned from closed periods; an explicit end wins', () => {
  const starts = startsFrom('2026-01-01', [28, 28]), logs = {};
  starts.forEach(s => { for (let k = 0; k < 4; k++) logs[D(s, k)] = { flow: 'medium' }; });
  const e = P.estimate({ starts, today: '2026-04-20', logs, settings: base });
  assert.equal(e.perL, 4);
  const last = starts[2];
  const ended = P.estimate({ starts, today: D(last, 3), logs: { [last]: { flow: 'medium' }, [D(last, 1)]: { flow: 'medium' } }, ends: { [last]: D(last, 1) }, settings: base });
  assert.equal(ended.pEnd, num(last) + 1); assert.equal(ended.inPeriod, false);
});
