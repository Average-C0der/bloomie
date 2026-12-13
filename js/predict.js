/* Bloomie prediction engine. Pure code, no DOM: runs in the browser (global Predict) and in Node (tests).
   Principles
   - A forecast is a window with a most likely day, not a single day. The window comes from the spread of recent cycles.
   - Nothing is silently thrown away: unusual cycles are flagged and she decides whether they count.
   - Ovulation is only an estimate until a marker (BBT, LH test, cervical mucus) says otherwise. Markers win over the calendar.
   - Estimates only. Not a contraceptive, not a medical device. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Predict = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const num = s => { const [y, m, d] = s.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
  const iso = n => { const d = new Date(n * 864e5); return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0'); };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  const flowOn = (logs, id) => { const g = logs[id]; return !!(g && g.flow && g.flow !== 'none'); };

  function settings(s) {
    s = s || {};
    return {
      cycleLen: s.cycleLen || 28, periodLen: s.periodLen || 5, luteal: clamp(s.luteal || 14, 10, 16),
      outlier: Object.assign({ on: true, min: 18, max: 60 }, s.outlier || {}), decisions: s.decisions || {}
    };
  }

  /* ---------- period length ---------- */
  function runEnd(logs, s) { const n = num(s); let last = n; for (let k = 1; k <= 12; k++) { if (flowOn(logs, iso(n + k))) last = n + k; else if (!flowOn(logs, iso(n + k + 1))) break; } return last; }
  /* inclusive last day of a period that is over, else null */
  function closedEnd(c, s) {
    if (c.ends && c.ends[s]) return num(c.ends[s]);
    const re = runEnd(c.logs, s);
    return (re > num(s) && re < c.T - 1) ? re : null;
  }
  function periodLen(starts, c, def) {
    const v = starts.map(s => { const e = closedEnd(c, s); if (e === null) return null; const l = e - num(s) + 1; return l >= 2 && l <= 10 ? l : null; }).filter(Boolean).slice(-3);
    return v.length ? Math.round(mean(v)) : def;
  }

  /* ---------- cycles and spread ---------- */
  function cycles(starts, S) {
    S = settings(S);
    const out = [];
    for (let i = 1; i < starts.length; i++) {
      const len = num(starts[i]) - num(starts[i - 1]), from = starts[i - 1];
      const unusual = S.outlier.on && (len < S.outlier.min || len > S.outlier.max);
      const d = S.decisions[from];
      const counted = d === true ? true : d === false ? false : !unusual;
      out.push({ from, to: starts[i], len, outlier: unusual, counted, decided: d === true || d === false });
    }
    return out;
  }
  /* recent cycles weigh more (x0.9 per step back); with very little data the spread is pulled towards a cautious prior */
  function stats(cyc, prior) {
    const c = cyc.filter(x => x.counted).slice(-12), n = c.length;
    if (!n) return { n: 0, mean: prior, sd: 4, rawSd: null };
    let W = 0, M = 0;
    c.forEach((x, i) => { const w = Math.pow(0.9, n - 1 - i); W += w; M += w * x.len; });
    M /= W;
    let V = 0;
    c.forEach((x, i) => { const w = Math.pow(0.9, n - 1 - i); V += w * (x.len - M) * (x.len - M); });
    V /= W;
    const k = Math.max(0, 4 - n), s0 = 4;
    return { n, mean: M, sd: Math.sqrt((n * V + k * s0 * s0) / (n + k)), rawSd: Math.sqrt(V) };
  }

  /* ---------- markers ---------- */
  /* BBT: three readings in a row above the previous six, the third at least 0.2 C over the cover line. Only looks back. */
  function bbtShift(logs, fromN, toN) {
    const r = [];
    for (let n = fromN; n <= toN; n++) { const g = logs[iso(n)]; if (g && typeof g.bbt === 'number' && !g.bbtx) r.push({ n, t: g.bbt }); }
    for (let i = 6; i + 2 < r.length; i++) {
      if (r[i].n - fromN + 1 < 9) continue;
      const base = Math.max(...r.slice(i - 6, i).map(x => x.t));
      if (r[i].t > base && r[i + 1].t > base && r[i + 2].t > base && r[i + 2].t >= base + 0.2 - 1e-9) return { ov: r[i].n - 1, high: r[i].n, cover: base };
    }
    return null;
  }
  function lhSurge(logs, fromN, toN) {
    for (let n = fromN; n <= toN; n++) { const g = logs[iso(n)]; if (g && (g.lh === 'pos' || g.lh === 'peak')) return n; }
    return null;
  }
  function cmPeak(logs, fromN, toN) {
    let a = null, b = null;
    for (let n = fromN; n <= toN; n++) { const g = logs[iso(n)]; if (g && g.cm === 5) a = n; else if (g && g.cm === 4) b = n; }
    return a !== null ? a : b;
  }
  /* priority: temperature shift (confirmed) > LH test (+1 day) > cervical mucus */
  function markerOv(logs, fromN, toN) {
    const bb = bbtShift(logs, fromN, toN); if (bb) return { n: bb.ov, src: 'bbt', confirmed: true, cover: bb.cover, high: bb.high };
    const lh = lhSurge(logs, fromN, toN); if (lh !== null) return { n: lh + 1, src: 'lh', confirmed: false };
    const cm = cmPeak(logs, fromN, toN); if (cm !== null) return { n: cm, src: 'cm', confirmed: false };
    return null;
  }
  /* measured luteal phase: days between ovulation and the day before the next period */
  function lutealMeasured(starts, logs) {
    const out = [];
    for (let i = 1; i < starts.length; i++) {
      const a = num(starts[i - 1]), b = num(starts[i]), ov = markerOv(logs, a, b - 1);
      if (ov && (ov.src === 'bbt' || ov.src === 'lh')) { const l = b - ov.n - 1; if (l >= 8 && l <= 20) out.push({ from: starts[i - 1], l, src: ov.src }); }
    }
    return out;
  }
  function lutealEff(lm, def) {
    const ls = lm.map(x => x.l).slice(-3);
    if (!ls.length) return def;
    if (ls.length === 1) return Math.round((ls[0] + def) / 2);
    return Math.round(mean(ls));
  }

  /* ---------- pill ---------- */
  function pillState(plan, today) {
    if (!plan || !plan.packStart) return null;
    const act = plan.scheme === '24/4' ? 24 : plan.scheme === 'cont' ? 0 : 21, brk = plan.scheme === '24/4' ? 4 : plan.scheme === 'cont' ? 0 : 7, L = act + brk;
    if (!L) return { scheme: 'cont', L: 0, act: 0, brk: 0 };
    const T = num(today), s0 = num(plan.packStart);
    let k = Math.floor((T - s0) / L), ps = s0 + k * L;
    let bleed = { early: ps + act, likely: ps + act + 1, late: ps + act + 3 };
    if (T > bleed.late) { bleed = { early: bleed.early + L, likely: bleed.likely + L, late: bleed.late + L }; }
    const day = T - ps + 1;
    return { scheme: plan.scheme, L, act, brk, ps, packDay: day, inBreak: day > act, bleed, daysTo: bleed.likely - T };
  }

  /* ---------- the forecast ---------- */
  function estimate(ctx) {
    const S = settings(ctx.settings), T = num(ctx.today);
    const starts = (ctx.starts || []).slice().sort();
    const logs = ctx.logs || {}, ends = ctx.ends || {}, pc = { ends, logs, T };
    const cyc = cycles(starts, S), st = stats(cyc, S.cycleLen);
    const lastIso = starts[starts.length - 1], last = num(lastIso);
    const avg = Math.max(15, Math.round(st.mean)), half = clamp(Math.round(1.28 * Math.max(st.sd, 1)), 1, 14);
    const lm = lutealMeasured(starts, logs), luteal = lutealEff(lm, S.luteal);
    const perL = periodLen(starts, pc, S.periodLen), ce = closedEnd(pc, lastIso), pEnd = ce !== null ? ce : last + perL - 1;
    const cur = ctx.hormonal ? null : markerOv(logs, last, Math.min(T, last + 120));

    let likely = last + avg, h0 = half, basis = 'calendar';
    if (cur && (cur.src === 'bbt' || cur.src === 'lh') && cur.n + 1 + luteal >= T - 3) { likely = cur.n + 1 + luteal; h0 = lm.length >= 2 ? 1 : 2; basis = cur.src; }
    const nexts = [];
    for (let k = 0; k < 12; k++) { const h = k === 0 ? h0 : clamp(Math.round(half * Math.sqrt(k + 1)), 1, 21); const n = likely + k * avg; nexts.push({ n, early: n - h, late: n + h }); }

    const ovCal = likely - 1 - luteal;
    const ov = cur ? cur.n : ovCal;
    const fertile = ctx.hormonal ? null : { from: ov - 5, to: ov + 1, approx: !cur || cur.src === 'cm' };
    const overdue = !ctx.hormonal && T > nexts[0].late;
    let phase;
    if (T <= pEnd) phase = 'menstrual';
    else if (!ctx.hormonal && T >= ov - 5 && T <= ov + 1) phase = 'fertile';
    else if (T < ov - 5) phase = 'follicular';
    else phase = 'luteal';
    const conf = st.n >= 4 && st.sd <= 2 ? 'high' : st.n >= 3 && st.sd <= 4 ? 'mid' : 'low';
    const hint = st.n < 3 ? 'few' : (st.rawSd !== null && st.rawSd > 5) ? 'irregular' : null;

    return {
      T, starts: starts.map(num), lastIso, last, cd: T - last + 1, cycles: cyc, n: st.n, avg, avgRaw: st.mean, sd: st.sd, conf, hint,
      perL, pEnd, pClosed: ce !== null, inPeriod: T <= pEnd && !ends[lastIso],
      nexts, next: nexts[0], basis, overdue, lateDays: overdue ? T - nexts[0].n : 0, luteal, lutealMeasured: lm,
      ov, ovSrc: cur ? cur.src : 'calendar', ovConfirmed: !!(cur && cur.confirmed), ovCover: cur && cur.cover, ovRange: cur ? null : [nexts[0].early - 1 - luteal, nexts[0].late - 1 - luteal],
      fertile, phase
    };
  }

  /* everything the views need in one object */
  function build(ctx) {
    const est = estimate(ctx), pill = ctx.pillPlan && ctx.hormonal ? pillState(ctx.pillPlan, ctx.today) : null;
    return { est, T: est.T, logs: ctx.logs || {}, ends: ctx.ends || {}, hormonal: !!ctx.hormonal, fertileOn: !!ctx.fertileOn, pill, _ov: {} };
  }

  /* what is going on at day n: used by calendar, insights and the partner snapshot */
  function dayInfo(m, n) {
    const e = m.est, T = e.T, id = iso(n), flow = flowOn(m.logs, id);
    const out = { type: null, pred: false, win: false, d: 0, ov: null };
    if (m.pill && m.pill.L) {
      const p = m.pill, k = Math.floor((n - p.ps) / p.L), day = n - (p.ps + k * p.L) + 1;
      if (day > p.act) out.type = 'brk';
      if (n >= T && day >= p.act + 2 && day <= p.act + 1 + e.perL) { out.type = 'period'; out.pred = true; }
      if (flow) { out.type = 'period'; out.pred = false; }
      out.d = day; return out;
    }
    const marks = e.starts.concat(e.nexts.map(x => x.n)), nA = e.starts.length;
    let idx = -1;
    for (let i = 0; i < marks.length; i++) { if (marks[i] <= n) idx = i; else break; }
    for (let k = 0; k < e.nexts.length && !flow; k++) { const x = e.nexts[k]; if (n >= x.early && n < x.n && !m.hormonal) out.win = true; }
    if (idx < 0) { if (flow) out.type = 'period'; return out; }
    const sN = marks[idx], actual = idx < nA, nextN = marks[idx + 1];
    out.d = n - sN + 1; out.pred = !actual || n > T;
    let endN = sN + e.perL - 1;
    if (actual) { const ce = closedEnd({ ends: m.ends, logs: m.logs, T }, iso(sN)); if (ce !== null) endN = ce; }
    if (n <= endN) out.type = 'period';
    let ovN = null;
    if (!m.hormonal) {
      if (actual && idx === nA - 1) ovN = e.ov;
      else if (actual) {
        if (!(idx in m._ov)) { const mk = markerOv(m.logs, sN, nextN - 1); m._ov[idx] = mk ? mk.n : nextN - 1 - e.luteal; }
        ovN = m._ov[idx];
      } else ovN = (nextN || sN + e.avg) - 1 - e.luteal;
    }
    out.ov = ovN;
    if (m.fertileOn && ovN !== null && out.type !== 'period') {
      if (n === ovN) out.type = 'ovulation';
      else if (n >= ovN - 5 && n <= ovN + 1) out.type = 'fertile';
    }
    if (flow) { out.type = 'period'; out.pred = false; }
    return out;
  }
  /* cycle phase of a day, or null when unknown */
  function phaseAt(m, n) {
    if (m.pill && m.pill.L) return null;
    const i = dayInfo(m, n);
    if (flowOn(m.logs, iso(n)) || (i.type === 'period' && !i.pred)) return 'menstrual';
    if (i.ov === null) return null;
    if (i.d > 0 && n <= m.est.T) { /* past: count only inside a known cycle */ }
    if (n < i.ov - 5) return 'follicular';
    if (n <= i.ov + 1) return 'fertile';
    return 'luteal';
  }

  return { num, iso, settings, cycles, stats, bbtShift, lhSurge, cmPeak, markerOv, lutealMeasured, lutealEff, pillState, estimate, build, dayInfo, phaseAt, closedEnd, periodLen, runEnd };
});
