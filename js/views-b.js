/* Bloomie views, part 2: patterns (insights, history, search, doctor export) and the "More" pages. */

const PHASE_COL = { menstrual: 'var(--berry)', follicular: 'var(--pink-200)', fertile: 'var(--sky)', luteal: 'var(--lilac)' };

/* ---------- patterns ---------- */
function insView() {
  const m = getModel();
  let h = banners() + `<div class="greet"><div><h1>${t('patterns')}</h1>${P.demo ? `<div style="margin-top:6px"><span class="note">${t('demo')}</span></div>` : ''}</div></div>`;
  if (mod('insights')) h += trendCard(m) + phaseInsights(m) + (mod('bbt') ? bbtChart(m) : '');
  return h + historyCard(m) + searchCard() + exportCard();
}
function trendCard(m) {
  const e = m.est, v = e.cycles.filter(c => c.counted), lens = v.map(c => c.len);
  const sp = lens.length > 1 ? Math.round((Math.max(...lens) - Math.min(...lens)) / 2) : null;
  const rows = e.cycles.slice(-8);
  const bars = rows.length ? rows.map(c => `<div class="bar${c.counted ? '' : ' ol'}"><span>${fmtShort(c.from)}</span><div class="track"><div class="fill" style="width:${Math.min(100, Math.round(c.len / 60 * 100))}%">${c.len}</div></div></div>`).join('') : `<p class="sub">${t('insEmpty')}</p>`;
  return `<div class="trio">
    <div class="stat"><small>${t('avgCycle')}</small><b>${e.avg}</b><span>${t('daysWord')}</span></div>
    <div class="stat"><small>${t('avgPeriod')}</small><b>${e.perL}</b><span>${t('daysWord')}</span></div>
    <div class="stat"><small>${t('regular')}</small><b>${sp === null ? '–' : t('pm', { n: sp })}</b></div></div>
  <section class="card"><h3>${t('lens')}</h3><div class="bars">${bars}</div>${rows.some(c => !c.counted) ? `<p class="fine" style="text-align:left;margin:10px 0 0">${t('olNote')}</p>` : ''}</section>`;
}
/* symptoms and mood by cycle phase: only with enough data, otherwise honest */
function phaseInsights(m) {
  const e = m.est, first = e.starts[0], days = [];
  Object.keys(P.logs).forEach(d => { const n = num(d); if (n >= first && n < T && Model.hasVisibleData(P.logs[d], P.modules)) { const ph = Predict.phaseAt(m, n); if (ph) days.push({ g: P.logs[d], ph }); } });
  const enough = e.cycles.length >= 2 && days.length >= 14;
  if (!enough) return `<section class="card"><h3>${t('byPhase')}</h3><p class="sub" style="margin:0">${t('insTooFew')}</p></section>`;
  const logged = {}; PHASES.forEach(p => { logged[p] = days.filter(x => x.ph === p).length; });
  const short = p => t('phs_' + p);
  let out = '';
  if (mod('symptoms')) {
    const tot = {}; days.forEach(x => (x.g.sym || []).forEach(s => { tot[s] = (tot[s] || 0) + 1; }));
    const top = Object.entries(tot).filter(a => a[1] >= 3).sort((a, b) => b[1] - a[1]).slice(0, 3);
    if (top.length) out += `<h3 class="sm">${t('symptoms')}</h3>` + top.map(([s]) => {
      const cols = PHASES.map(p => { const c = days.filter(x => x.ph === p && (x.g.sym || []).includes(s)).length, pct = logged[p] ? Math.round(c / logged[p] * 100) : 0; return `<div class="pcol"><div class="pbar"><i style="height:${Math.max(3, pct)}%;background:${PHASE_COL[p]}"></i></div><small>${short(p)}</small><b>${logged[p] ? pct + '%' : '–'}</b></div>`; }).join('');
      return `<div class="pgroup"><div class="plabel">${t('s_' + s)}</div><div class="pcols">${cols}</div></div>`;
    }).join('');
  }
  if (mod('mood')) {
    const cells = PHASES.map(p => { const c = {}; days.filter(x => x.ph === p && x.g.mood).forEach(x => { c[x.g.mood] = (c[x.g.mood] || 0) + 1; }); const n = Object.values(c).reduce((a, b) => a + b, 0), top = Object.entries(c).sort((a, b) => b[1] - a[1])[0]; return `<div class="pcol"><div class="pemo">${n >= 3 ? MOODS.find(x => x[0] === top[0])[1] : '–'}</div><small>${short(p)}</small></div>`; }).join('');
    out += `<h3 class="sm">${t('mood')}</h3><div class="pgroup"><div class="pcols">${cells}</div></div>`;
  }
  const avgBy = (field, label, unit) => {
    const cols = PHASES.map(p => { const v = days.filter(x => x.ph === p && typeof x.g[field] === 'number').map(x => x.g[field]); return `<div class="pcol"><div class="pemo sm">${v.length >= 3 ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1) : '–'}</div><small>${short(p)}</small></div>`; }).join('');
    return days.filter(x => typeof x.g[field] === 'number').length >= 5 ? `<h3 class="sm">${label} ${unit}</h3><div class="pgroup"><div class="pcols">${cols}</div></div>` : '';
  };
  if (mod('pain')) out += avgBy('pain', t('pain'), '(Ø)');
  if (mod('sleep')) out += avgBy('sleep', t('sleep'), '(Ø h)');
  return `<section class="card"><h3>${t('byPhase')}</h3>${out || `<p class="sub" style="margin:0">${t('insTooFew')}</p>`}<p class="fine" style="text-align:left;margin:10px 0 0">${t('insNote')}</p></section>`;
}
function bbtChart(m) {
  const e = m.est, last = e.last, pts = [];
  for (let n = last; n <= T; n++) { const g = P.logs[fromNum(n)]; if (g && typeof g.bbt === 'number') pts.push({ x: n - last, t: g.bbt, bad: !!g.bbtx }); }
  if (pts.length < 3) return `<section class="card"><h3>${t('bbtT')}</h3><p class="sub" style="margin:0">${t('bbtFew')}</p></section>`;
  const W = 320, H = 150, pl = 34, pr = 8, pt = 10, pb = 22, maxX = Math.max(14, pts[pts.length - 1].x + 3);
  const lo = Math.min(...pts.map(p => p.t)) - 0.1, hi = Math.max(...pts.map(p => p.t)) + 0.1;
  const X = x => pl + x / maxX * (W - pl - pr), Y = v => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
  const good = pts.filter(p => !p.bad);
  let svg = `<line x1="${pl}" y1="${H - pb}" x2="${W - pr}" y2="${H - pb}" stroke="var(--pink-200)"/>`;
  svg += `<text x="2" y="${Y(hi) + 4}" font-size="10" fill="var(--muted)">${hi.toFixed(1)}</text><text x="2" y="${Y(lo) + 4}" font-size="10" fill="var(--muted)">${lo.toFixed(1)}</text>`;
  if (e.ovSrc === 'bbt' && e.ovCover) svg += `<line x1="${pl}" y1="${Y(e.ovCover)}" x2="${W - pr}" y2="${Y(e.ovCover)}" stroke="var(--berry)" stroke-dasharray="4 3" stroke-width="1.5"/><line x1="${X(e.ov - last)}" y1="${pt}" x2="${X(e.ov - last)}" y2="${H - pb}" stroke="var(--sun)" stroke-width="2"/>`;
  svg += `<polyline fill="none" stroke="var(--berry)" stroke-width="2.2" stroke-linejoin="round" points="${good.map(p => X(p.x).toFixed(1) + ',' + Y(p.t).toFixed(1)).join(' ')}"/>`;
  pts.forEach(p => { svg += `<circle cx="${X(p.x).toFixed(1)}" cy="${Y(p.t).toFixed(1)}" r="3.4" fill="${p.bad ? 'none' : 'var(--berry)'}" stroke="var(--berry)" stroke-width="1.6"/>`; });
  for (let d = 0; d <= maxX; d += 7) svg += `<text x="${X(d)}" y="${H - 6}" font-size="10" text-anchor="middle" fill="var(--muted)">${d + 1}</text>`;
  const note = e.ovSrc === 'bbt' ? t('bbtShift', { d: fmtShort(fromNum(e.ov)) }) : t('bbtNoShift');
  return `<section class="card"><h3>${t('bbtT')}</h3><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${t('bbtT')}" class="chart">${svg}</svg><p class="fine" style="text-align:left;margin:6px 0 0">${note}</p></section>`;
}
function historyCard(m) {
  const e = m.est, rows = [];
  rows.push({ from: e.lastIso, len: null, cur: true });
  e.cycles.slice().reverse().forEach(c => rows.push(c));
  const body = rows.slice(0, 14).map(c => {
    const pl = periodLenOf(c.from);
    const meta = c.cur ? t('running') : `${c.len} ${t('daysWord')}`;
    const flag = c.cur ? '' : c.outlier ? `<div class="olflag">${c.counted ? t('olCounted') : t('olSkipped')}</div>` : c.decided ? `<div class="olflag">${c.counted ? t('olCounted') : t('olSkipped')}</div>` : '';
    const btns = !c.cur && (c.outlier || c.decided) ? `<div class="row"><button class="btn soft sm" data-act="decide" data-from="${c.from}" data-v="${c.counted ? 'no' : 'yes'}">${c.counted ? t('olNo') : t('olYes')}</button>${c.decided ? `<button class="btn soft sm" data-act="decide" data-from="${c.from}" data-v="auto">${t('olAuto')}</button>` : ''}</div>` : '';
    return `<div class="hrow"><div><b>${fmtFull(c.from)}</b><div class="sub">${meta}${pl ? ` · ${t('periodN', { n: pl })}` : ''}</div>${flag}${btns}</div></div>`;
  }).join('');
  return `<section class="card"><h3>${t('history')}</h3>${body}</section>`;
}
function searchResultsHtml() {
  const res = searchDays().slice(0, 40);
  if (!S.search.trim() && !S.filt.length) return `<p class="sub" style="margin:8px 0 0">${t('searchHint')}</p>`;
  if (!res.length) return `<p class="sub" style="margin:8px 0 0">${t('noHits')}</p>`;
  return res.map(d => `<button class="hrow link" data-act="openSheet" data-date="${d}"><div><b>${fmtFull(d)}</b><div class="chips" style="margin-top:6px">${dayChips(d).slice(0, 6).join('')}</div></div></button>`).join('');
}
function searchCard() {
  const sym = {}, tags = {};
  Object.values(P.logs).forEach(g => { if (mod('symptoms')) (g.sym || []).forEach(s => { sym[s] = (sym[s] || 0) + 1; }); if (mod('notes')) (g.tags || []).forEach(x => { tags[x] = (tags[x] || 0) + 1; }); });
  const f = Object.entries(sym).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k]) => ['sym:' + k, t('s_' + k)]).concat(Object.entries(tags).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k]) => ['tag:' + k, '#' + esc(k)]));
  return `<section class="card"><h3>${t('search')}</h3><input id="q" type="search" placeholder="${t('searchPH')}" value="${esc(S.search)}" aria-label="${t('search')}">
    ${f.length ? `<div class="chips" style="margin-top:10px">${f.map(([k, l]) => `<button type="button" class="chip sm" data-act="filt" data-v="${esc(k)}" aria-pressed="${S.filt.includes(k)}">${l}</button>`).join('')}</div>` : ''}
    <div id="qres" class="results">${searchResultsHtml()}</div></section>`;
}
function exportCard() {
  return `<section class="card"><h3>${t('docT')}</h3><p class="sub" style="margin:0 0 10px">${t('docS')}</p>
    <div class="chips" style="margin-bottom:12px"><button type="button" class="chip sm" data-act="pdfNotes" aria-pressed="${!!S.pdfNotes}">${t('docNotes')}</button></div>
    <div class="row"><button class="btn primary" data-act="exportPdf">${t('docPdf')}</button><button class="btn soft" data-act="exportCsv">${t('docCsv')}</button></div></section>`;
}
/* data for the PDF */
function reportData() {
  const m = getModel(), e = m.est, rows = [];
  e.starts.forEach((sn, i) => {
    const s = fromNum(sn), c = e.cycles[i]; const pl = periodLenOf(s);
    rows.push({ start: fmtFull(s), len: c ? c.len : null, per: pl, note: c ? (c.outlier ? (c.counted ? t('olCounted') : t('olSkipped')) : '') : t('running') });
  });
  const sym = {}; Object.values(P.logs).forEach(g => (g.sym || []).forEach(s => { sym[s] = (sym[s] || 0) + 1; }));
  const lens = e.cycles.filter(c => c.counted).map(c => c.len);
  const stats = [[t('docCycles'), String(e.cycles.length)], [t('avgCycle'), lens.length ? `${e.avg} ${t('daysWord')}${lens.length > 1 ? ` (${Math.min(...lens)}–${Math.max(...lens)})` : ''}` : '–'], [t('avgPeriod'), `${e.perL} ${t('daysWord')}`], [t('docLast'), fmtFull(e.lastIso)]];
  if (e.lutealMeasured.length) stats.push([t('lutealT'), `${e.luteal} ${t('daysWord')}`]);
  const days = Object.keys(P.logs).sort(), pain = days.filter(d => typeof P.logs[d].pain === 'number').map(d => P.logs[d].pain);
  const extra = []; if (mod('pain') && pain.length) extra.push([t('pain'), `Ø ${(pain.reduce((a, b) => a + b, 0) / pain.length).toFixed(1)} / max ${Math.max(...pain)}`]);
  const notes = S.pdfNotes ? days.filter(d => P.logs[d].note).slice(-20).reverse().map(d => [fmtShort(d), P.logs[d].note]) : [];
  return { name: P.name, range: days.length ? `${fmtShort(days[0])} – ${fmtShort(days[days.length - 1])}` : '', rows: rows.slice(-24).reverse(), stats, symptoms: Object.entries(sym).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => [t('s_' + k), v]), extra, notes };
}
const reportLabels = () => ({ title: t('docTitle'), summary: t('docSummary'), cycles: t('docCyclesT'), colStart: t('colStart'), colLen: t('colLen'), colPer: t('colPer'), colNote: t('colNote'), symptoms: t('symptoms'), days: t('daysN'), notes: t('note'), disclaimer: t('docDisclaimer') });

/* ---------- more ---------- */
const PAGES = ['partner', 'modules', 'cycle', 'privacy', 'backup', 'about'];
function moreView() {
  if (S.page === 'partner') return backRow() + pagePartner();
  if (S.page === 'modules') return backRow() + pageModules();
  if (S.page === 'cycle') return backRow() + pageCycle();
  if (S.page === 'privacy') return backRow() + pagePrivacy();
  if (S.page === 'backup') return backRow() + pageBackup();
  if (S.page === 'about') return backRow() + pageAbout();
  const row = k => `<button class="menu-row" data-act="goPage" data-v="${k}"><span><b>${t('pg_' + k)}</b><small>${t('pgd_' + k)}</small></span>${ICON.chevR}</button>`;
  return `${banners()}<div class="greet"><div><h1>${t('tab_more')}</h1></div></div><div class="menu">${PAGES.map(row).join('')}</div>`;
}
const backRow = () => `<button class="back" data-act="goPage" data-v="">${ICON.chevL}<span>${t('tab_more')}</span></button>`;
const armLbl = (k, lbl) => S.armed === k ? t('sure') : lbl;
const switchRow = (act, v, on, label, desc) => `<button class="sw" role="switch" aria-checked="${on}" data-act="${act}" data-v="${v}"><span>${label}${desc ? `<small>${desc}</small>` : ''}</span><span class="knob"></span></button>`;
function stepper(k, label, val, act, unit) {
  return `<div class="lbl">${label}</div><div class="stepper"><button type="button" data-act="${act}" data-k="${k}" data-d="-1" aria-label="−">−</button><span class="val" aria-live="polite">${unit === 'n' ? val : t('days', { n: val })}</span><button type="button" data-act="${act}" data-k="${k}" data-d="1" aria-label="+">+</button></div>`;
}

function syncCard() {
  const head = `<h3>${t('syncT')}</h3>`;
  if (!Sync.available()) return `<section class="card">${head}<p class="sub" style="margin:0">${t('syncNoCfg')}</p></section>`;
  if (!Sync.isOn()) return `<section class="card">${head}<div class="sub">${t('syncInfo')}</div>${P.demo ? `<p class="sub">${t('syncDemo')}</p>` : ''}<div class="stack"><button class="btn primary full" data-act="syncEnable">${t('syncOn')}</button></div></section>`;
  const last = P.sync.last ? fmtTime(P.sync.last) : t('syncNever');
  return `<section class="card">${head}<div class="sub">${t('syncState', { time: last })}${S.syncOk === false ? ` · ${t('offline')}` : ''}</div>
    <div class="stack"><button class="btn soft full" data-act="syncNow">${t('syncNow')}</button>
    <button class="btn soft full" data-act="recToggle">${S.showRec ? t('recHide') : t('recShow')}</button>
    ${S.showRec ? `<div class="code" style="font-size:19px;letter-spacing:.04em;line-height:1.7" aria-label="${t('recT')}">${Sync.recoveryCode().split('-').map(g => `<span style="white-space:nowrap">${g}</span>`).join(' ')}</div><p class="sub" style="margin:0">${t('recS')}</p><button class="btn soft full" data-act="recCopy">${t('recCopy')}</button>` : ''}</div></section>`;
}
function inviteCard() {
  let body;
  if (!Sync.available()) body = `<div class="sub">${t('syncNoCfg')}</div>`;
  else if (!Sync.isOn()) body = `<div class="sub">${t('inviteNeedSync')}</div>`;
  else {
    const ic = S.inviteCode;
    body = `<div class="sub">${t('inviteS')}</div>
      ${ic ? `<div class="code" aria-label="Code">${ic.slice(0, 4)}-${ic.slice(4)}</div><p class="sub" style="margin:0">${t('inviteHint')}</p>` : ''}
      <div class="stack"><button class="btn primary full" data-act="inviteGen">${t('inviteGen')}</button>
      ${S.partnerN === null ? '' : `<div class="sub" style="text-align:center">${S.partnerN ? t('partnersN', { n: S.partnerN }) : t('partners0')}</div>`}
      ${S.partnerN > 0 ? `<button class="btn danger full" data-act="revoke">${armLbl('revoke', t('revoke'))}</button>` : ''}</div>`;
  }
  return `<section class="card"><h3>${t('inviteT')}</h3>${body}</section>`;
}
function shareCard() {
  const rows = [['period', null], ['fertile', 'fertile'], ['mood', 'mood'], ['sym', 'symptoms'], ['pain', 'pain'], ['sleep', 'sleep'], ['lh', 'lh'], ['pill', 'pill']].filter(([k, mid]) => !mid || mod(mid));
  return `<section class="card"><h3>${t('shareT')}</h3><p class="sub" style="margin:0 0 6px">${t('shareS')}</p>${rows.map(([k]) => switchRow('toggleShare', k, P.share[k], t('sh_' + k))).join('')}
    <p class="sub" style="margin:10px 0 0">${t('neverShared')}</p><p class="sub" style="margin:6px 0 0">${t('discon')}</p></section>`;
}
function pagePartner() {
  const seg = `<div class="seg-ctl"><button data-act="usTab" data-v="mine" aria-pressed="${S.usTab === 'mine'}">${t('myCode')}</button><button data-act="usTab" data-v="pv" aria-pressed="${S.usTab === 'pv'}">${t('pview')}</button></div>`;
  if (S.usTab === 'mine') return `<div class="greet"><div><h1>${t('pg_partner')}</h1></div></div>${seg}${syncCard()}${inviteCard()}${shareCard()}`;
  const snap = snapshot();
  return `<div class="greet"><div><h1>${t('pg_partner')}</h1></div></div>${seg}<section class="card"><span class="note">${t('pvLabel')}</span><p class="sub" style="margin:8px 0 0">${t('pvIntro')}</p></section>${partnerBody(snap, true)}`;
}

function pageModules() {
  const grp = g => Model.MODULES.filter(x => x.group === g).map(x => switchRow('toggleModule', x.id, mod(x.id), t('mod_' + x.id), t('moddesc_' + x.id))).join('');
  const detail = Model.detailOf(P.modules);
  const modeBtn = k => `<button data-act="setDetail" data-v="${k}" aria-pressed="${detail === k}">${t('dt_' + k)}</button>`;
  const presets = ['pill', 'ttc', 'symptoms'].map(k => `<button type="button" class="chip" data-act="setPreset" data-v="${k}">${t('pre_' + k)}</button>`).join('');
  const ct = P.customTrackers.map(c => `<div class="hrow"><div><b>${esc(c.name)}</b><div class="sub">${t('ct_' + c.type)}</div></div><button class="btn soft sm" data-act="delTracker" data-v="${esc(c.id)}">${t('del')}</button></div>`).join('');
  return `<div class="greet"><div><h1>${t('pg_modules')}</h1></div></div>
  <section class="card"><h3>${t('modeT')}</h3><div class="seg-ctl three">${modeBtn('simple')}${modeBtn('standard')}${modeBtn('all')}</div><p class="sub" style="margin:10px 0 0">${t('dtd_' + detail)}</p>
    <div class="chips" style="margin-top:12px">${presets}</div><p class="sub" style="margin:8px 0 0">${t('presetNote')}</p></section>
  <section class="card"><h3>${t('mg_track')}</h3>${grp('track')}</section>
  <section class="card"><h3>${t('mg_cycle')}</h3>${grp('cycle')}</section>
  <section class="card"><h3>${t('mg_view')}</h3>${grp('view')}<p class="sub" style="margin:10px 0 0">${t('offNote')}</p></section>
  ${mod('custom') ? `<section class="card"><h3>${t('custom')}</h3>${ct}<div class="field"><label for="ctName">${t('ctName')}</label><input id="ctName" type="text" maxlength="24"></div>
    <div class="chips" style="margin-top:10px">${['bool', 'scale', 'number'].map(k => `<button type="button" class="chip sm" data-act="ctType" data-v="${k}" aria-pressed="${(S.ctType || 'bool') === k}">${t('ct_' + k)}</button>`).join('')}</div>
    <button class="btn soft full" style="margin-top:12px" data-act="addTracker">${t('ctAdd')}</button></section>` : ''}
  <button class="btn soft full" data-act="redoQuestions">${t('redoQ')}</button>`;
}

function pageCycle() {
  const olRows = getModel().est.cycles.filter(c => c.outlier || c.decided).slice(-6).reverse().map(c => `<div class="hrow"><div><b>${fmtFull(c.from)}</b><div class="sub">${c.len} ${t('daysWord')} · ${c.counted ? t('olCounted') : t('olSkipped')}</div></div><button class="btn soft sm" data-act="decide" data-from="${c.from}" data-v="${c.counted ? 'no' : 'yes'}">${c.counted ? t('olNo') : t('olYes')}</button></div>`).join('');
  const reg = ['regular', 'irregular', 'unknown'].map(k => `<button type="button" class="chip sm" data-act="setReg" data-v="${k}" aria-pressed="${P.profile.regularity === k}">${t('reg_' + k)}</button>`).join('');
  const pp = P.pillPlan || { scheme: '21/7', packStart: '' };
  return `<div class="greet"><div><h1>${t('pg_cycle')}</h1></div></div>
  <section class="card"><h3>${t('setT')}</h3>
    <div class="field"><label for="setName">${t('setName')}</label><input id="setName" type="text" maxlength="24" value="${esc(P.name)}" placeholder="${t('namePH')}"></div>
    <div class="field"><label for="setLast">${t('setLast')}</label><input id="setLast" type="date" max="${TODAY}" value="${P.starts[P.starts.length - 1]}"></div>
    ${stepper('cycleLen', t('setCycle'), P.cycleLen, 'setStep')}${stepper('periodLen', t('setPeriod'), P.periodLen, 'setStep')}${stepper('luteal', t('setLuteal'), P.luteal, 'setStep')}
    <div class="lbl" style="margin-top:12px">${t('regT')}</div><div class="chips" style="margin-top:6px">${reg}</div></section>
  <section class="card"><h3>${t('contraT')}</h3>${switchRow('toggleHormonal', 'x', hormonal(), t('hormonal'), t('hormonalD'))}
    ${hormonal() ? `<div class="lbl" style="margin-top:12px">${t('scheme')}</div><div class="chips" style="margin-top:6px">${['21/7', '24/4', 'cont'].map(k => `<button type="button" class="chip sm" data-act="setScheme" data-v="${k}" aria-pressed="${pp.scheme === k}">${t('sch_' + k)}</button>`).join('')}</div>
    <div class="field"><label for="packStart">${t('packStart')}</label><input id="packStart" type="date" max="${TODAY}" value="${pp.packStart || ''}"></div>` : ''}</section>
  <section class="card"><h3>${t('olT')}</h3><p class="sub" style="margin:0 0 6px">${t('olS')}</p>${switchRow('toggleOutlier', 'x', P.outlier.on, t('olOn'))}
    ${P.outlier.on ? stepper('olMin', t('olMin'), P.outlier.min, 'setOl', 'n') + stepper('olMax', t('olMax'), P.outlier.max, 'setOl', 'n') : ''}
    ${olRows ? `<div style="margin-top:12px">${olRows}</div>` : ''}</section>
  <p class="fine">${t('disclaimer')}</p>`;
}

function pinPad(msg) {
  const dots = Array.from({ length: 4 }, (_, i) => `<i class="${i < S.pin.length ? 'on' : ''}"></i>`).join('');
  return `<div class="pinbox"><div class="pindots" aria-label="PIN">${dots}</div><div class="pinmsg" role="status">${msg || ''}</div>
    <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button type="button" data-act="pin" data-v="${n}">${n}</button>`).join('')}<button type="button" data-act="pinDel" aria-label="${t('del')}">⌫</button><button type="button" data-act="pin" data-v="0">0</button>${S.locked ? '<span></span>' : `<button type="button" data-act="pinCancel" class="x">${t('cancel')}</button>`}</div></div>`;
}
function pagePrivacy() {
  let lockBody;
  if (S.pinMode) lockBody = pinPad(S.pinMsg);
  else lockBody = P.lock ? `<p class="sub" style="margin:0 0 10px">${t('lockOn')}</p><div class="row"><button class="btn soft" data-act="pinChange">${t('lockChange')}</button><button class="btn soft" data-act="pinOff">${t('lockOff')}</button></div>` : `<p class="sub" style="margin:0 0 10px">${t('lockInfo')}</p><button class="btn soft full" data-act="pinNew">${t('lockSet')}</button>`;
  const th = ['light', 'dark', 'auto'].map(k => `<button data-act="setTheme" data-v="${k}" aria-pressed="${P.theme === k}">${t('th_' + k)}</button>`).join('');
  const word = t('delWord'), ok = (S.delText || '').trim().toUpperCase() === word.toUpperCase();
  return `<div class="greet"><div><h1>${t('pg_privacy')}</h1></div></div>
  <section class="card"><h3>${t('lockT')}</h3>${lockBody}<p class="fine" style="text-align:left;margin:10px 0 0">${t('lockNote')}</p></section>
  <section class="card"><h3>${t('themeT')}</h3><div class="seg-ctl three">${th}</div></section>
  <section class="card"><h3>${t('noTrack')}</h3><p class="sub" style="margin:0">${t('noTrackS')}</p></section>
  <section class="card"><h3>${t('delT')}</h3><p class="sub" style="margin:0 0 10px">${t(Sync.isOn() ? 'delSBoth' : 'delS')}</p>
    <div class="field"><label for="delConf">${t('delType', { w: word })}</label><input id="delConf" type="text" autocomplete="off" autocapitalize="characters" value="${esc(S.delText || '')}"></div>
    <button class="btn danger full" style="margin-top:12px" data-act="wipe" ${ok ? '' : 'disabled'}>${armLbl('wipe', t('wipe'))}</button></section>`;
}

function pageBackup() {
  const enc = Backup.isEncrypted(S.impText);
  return `<div class="greet"><div><h1>${t('pg_backup')}</h1></div></div>
  <section class="card"><h3>${t('exportT')}</h3><div class="sub">${t('backupS')}</div>
    <div class="field"><label for="bkPass">${t('bkPass')}</label><input id="bkPass" type="password" autocomplete="new-password" placeholder="${t('bkPassPH')}"></div>
    <div class="stack"><button class="btn primary full" data-act="exportFile">${t('exportFile')}</button><button class="btn soft full" data-act="exportCopy">${t('export')}</button><button class="btn soft full" data-act="exportCsv">${t('docCsv')}</button></div>
    <p class="fine" style="text-align:left;margin:10px 0 0">${P.lastBackup ? t('lastBackup', { d: fmtFull(isoOf(new Date(P.lastBackup))) }) : t('noBackup')}</p></section>
  <section class="card"><h3>${t('importT')}</h3><div class="sub">${t('importS')}</div>
    <div class="stack"><input id="impFile" type="file" accept=".json,.bloomie,.csv,.txt,text/*,application/json" aria-label="${t('importFile')}">
    <textarea id="impBox" placeholder="${t('importPH')}" aria-label="${t('importPH')}">${esc(S.impText)}</textarea>
    ${enc ? `<input id="impPass" type="password" autocomplete="off" placeholder="${t('bkPassAsk')}" aria-label="${t('bkPassAsk')}">` : ''}
    <button class="btn soft full" data-act="import">${armLbl('import', t('import'))}</button></div><p class="fine" style="text-align:left;margin:10px 0 0">${t('csvHelp')}</p></section>
  <section class="card"><h3>${t('demoT')}</h3><p class="sub" style="margin:0 0 10px">${t('demoS')}</p>
    ${Sync.isOn() ? `<p class="sub">${t('syncDemo2')}</p>` : P.demo ? `<button class="btn soft full" data-act="demoOff">${t('demoOff')}</button>` : `<div class="stack" style="margin-top:0"><button class="btn soft full" data-act="demoOn" data-v="regular">${t('demoRegular')}</button><button class="btn soft full" data-act="demoOn" data-v="irregular">${t('demoIrregular')}</button><button class="btn soft full" data-act="demoOn" data-v="pill">${t('demoPill')}</button></div>`}</section>`;
}
function pageAbout() {
  const standalone = window.navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  return `<div class="greet">${fawn('mascot')}<div><h1>Bloomie</h1><div class="sub">${t('version')} ${esc(BUILD)}</div></div></div>
  <section class="card"><h3>${t('abTitle1')}</h3><p class="sub" style="margin:0">${t('disclaimer')}</p></section>
  <section class="card"><h3>${t('abTitle2')}</h3><p class="sub" style="margin:0">${t('abStorage')}${standalone ? '' : ' ' + t('abNotInstalled')}</p></section>
  <section class="card"><h3>${t('abTitle3')}</h3><p class="sub" style="margin:0">${t('abPause')}</p></section>
  <section class="card"><h3>${t('noTrack')}</h3><p class="sub" style="margin:0">${t('noTrackS')}</p></section>
  <button class="btn soft full" data-act="replayOnb">${t('replay')}</button>`;
}
