/* Bloomie views, part 1: shell, home, calendar, log sheet. */

const ICON = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20.5S4 15.6 4 9.8A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 8 2.2c0 5.8-8 10.7-8 10.7z"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="15" rx="4"/><path d="M8 3v4M16 3v4M3.5 10h17"/></svg>',
  ins: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 20v-7M12 20V5M19 20v-10"/></svg>',
  more: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18" cy="12" r="1.6"/><path d="M4 6h16M4 18h16" opacity=".5"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  chevL: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  chevR: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>'
};
const fawn = cls => `<svg class="${cls}" viewBox="0 0 140 140" aria-hidden="true"><use href="#fawn"/></svg>`;
const langBtn = () => `<button class="lang" data-act="lang" aria-label="Language"><span class="${P.lang === 'de' ? 'on' : ''}">DE</span><span class="${P.lang === 'en' ? 'on' : ''}">EN</span></button>`;
const chip = (g, v, lab, on, emo, cls) => `<button type="button" class="chip${cls ? ' ' + cls : ''}" data-act="chip" data-g="${g}" data-v="${esc(v)}" aria-pressed="${!!on}">${emo ? `<span aria-hidden="true">${emo}</span>` : ''}${lab}</button>`;

function header() { return `<header class="hdr"><div class="logo"><svg viewBox="0 0 64 44" aria-hidden="true"><use href="#bow"/></svg>Bloomie</div>${langBtn()}</header>`; }
function nav() {
  const it = (k, ic, lab) => `<button class="tab" data-act="tab" data-v="${k}" ${S.tab === k ? 'aria-current="page"' : ''}>${ICON[ic]}<span>${lab}</span></button>`;
  return `<nav class="tabs" aria-label="Bloomie">${it('home', 'home', t('tab_home'))}${it('cal', 'cal', t('tab_cal'))}
  <button class="fab" data-act="openSheet" data-date="${TODAY}" aria-label="${t('log')}">${ICON.plus}</button>
  ${it('ins', 'ins', t('tab_ins'))}${it('us', 'more', t('tab_more'))}</nav>`;
}

/* small notices: update, backup reminder, sample data. Inline cards, never pop-ups. */
function banners() {
  let h = '';
  if (S.update) h += `<section class="card banner"><div>${t('updReady')}</div><button class="btn primary" data-act="reload">${t('updGo')}</button></section>`;
  if (P.onboarded && P.role === 'owner' && !P.demo && !(P.profile && (P.profile.done || P.profile.skipped))) h += `<section class="card banner"><div>${t('bnQ')}</div><div class="row"><button class="btn soft" data-act="redoQuestions">${t('bnGo')}</button><button class="btn soft" data-act="bnSkip">${t('bnNo')}</button></div></section>`;
  if (P.demo) h += `<section class="card banner"><div><span class="note">${t('demo')}</span> ${t('demoWarn')}</div><button class="btn soft" data-act="demoOff">${t('demoOff')}</button></section>`;
  const days = 864e5 * 14;
  if (!P.demo && P.onboarded && Object.keys(P.logs).length >= 7 && Date.now() - (P.lastBackup || 0) > days && Date.now() > (P.backupSnooze || 0) && !Sync.isOn())
    h += `<section class="card banner"><div>${t('bkReminder')}</div><div class="row"><button class="btn soft" data-act="goBackup">${t('bkNow')}</button><button class="btn soft" data-act="bkLater">${t('later')}</button></div></section>`;
  return h;
}

/* ring: one function for the cycle and the pill pack */
function ringSVG(spec) {
  const R = 84, W = 20, C = 2 * Math.PI * R, total = Math.max(1, spec.total);
  const segs = spec.segs.filter(s => s[1] > s[0]);
  let out = `<circle cx="110" cy="110" r="${R}" fill="none" stroke="var(--pink-100)" stroke-width="${W}"/>`;
  segs.forEach((s, i) => {
    const vis = Math.max(.1, (s[1] - s[0]) / total * C - W - 2), off = -((s[0] / total) * C + W / 2 + 1);
    out += `<circle class="seg" cx="110" cy="110" r="${R}" fill="none" stroke="${s[2]}" stroke-width="${W}" stroke-linecap="round" stroke-dasharray="${vis} ${C}" stroke-dashoffset="${off}" transform="rotate(-90 110 110)" style="--vis:${vis};--c:${C};animation-delay:${i * .16}s"/>`;
  });
  const fr = (Math.min(spec.day, total) - .5) / total, ang = fr * 2 * Math.PI - Math.PI / 2, x = 110 + R * Math.cos(ang), y = 110 + R * Math.sin(ang);
  out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="15" fill="var(--card)" stroke="var(--berry)" stroke-width="4"/><g transform="translate(${(x - 8).toFixed(1)} ${(y - 8).toFixed(1)})" style="color:var(--berry)"><svg width="16" height="16" viewBox="0 0 24 24"><use href="#heart"/></svg></g>`;
  return `<svg viewBox="0 0 220 220" aria-hidden="true">${out}</svg>`;
}
function ringSpec(m) {
  const e = m.est, p = m.pill;
  if (p && p.L) return { total: p.L, day: p.packDay, segs: [[0, p.act, 'var(--lilac)'], [p.act, p.L, 'var(--berry)']] };
  const total = Math.max(e.avg, e.pEnd - e.last + 2), pl = e.pEnd - e.last + 1;
  const ovOff = e.ov - e.last + 1;
  if (m.fertileOn && e.fertile) {
    const f0 = Math.max(pl, e.fertile.from - e.last), f1 = Math.max(f0, e.fertile.to - e.last + 1);
    return { total, day: e.cd, segs: [[0, pl, 'var(--berry)'], [pl, f0, 'var(--pink-200)'], [f0, f1, 'var(--sky)'], [f1, total, 'var(--lilac)']] };
  }
  const o = Math.max(pl, Math.min(total, ovOff));
  return { total, day: e.cd, segs: [[0, pl, 'var(--berry)'], [pl, o, 'var(--pink-200)'], [o, total, 'var(--lilac)']] };
}
/* "fertile" is only a phase name when the fertile module is on */
function phaseName(m) {
  const e = m.est;
  if (m.pill && m.pill.L) return m.pill.inBreak ? 'break' : 'pill';
  if (e.phase === 'fertile' && !m.fertileOn) return e.T <= e.ov ? 'follicular' : 'luteal';
  return e.phase;
}

function homeView() {
  const m = getModel(), e = m.est, pl = m.pill, lg = P.logs[TODAY] || {}, ph = phaseName(m);
  const moodRow = mod('mood') ? `<h3>${t('moodQ')}</h3><div class="moods">${MOODS.map(([k, em]) => `<button class="mood" data-act="quickMood" data-v="${k}" aria-pressed="${lg.mood === k}"><i aria-hidden="true">${em}</i>${t('m_' + k)}</button>`).join('')}</div>` : `<h3>${t('todayQ')}</h3>`;
  const main = e.inPeriod && !(pl && pl.L) ? `<button class="btn soft" data-act="lastDay">${t('lastDay')}</button>` : `<button class="btn primary" data-act="startToday">${t('startToday')}</button>`;
  let nextLine, sub = '', trio;
  if (pl && pl.L) {
    nextLine = t('bleedLine', { when: `<em>${whenText(pl.daysTo)}</em>` });
    sub = `${t('range')}: ${rangeText(pl.bleed.early, pl.bleed.late)}`;
    trio = [[t('nextBleed'), fmtShort(fromNum(pl.bleed.likely)), rangeText(pl.bleed.early, pl.bleed.late)], [t('packDay'), pl.packDay, t('ofN', { n: pl.L })], [t('scheme'), pl.scheme, '']];
  } else if (pl && pl.scheme === 'cont') {
    nextLine = t('contLine'); trio = [[t('scheme'), pl.scheme, '']];
  } else {
    const n = e.next, days = n.n - T, irregular = e.hint === 'irregular' || (P.profile && P.profile.regularity === 'irregular');
    if (e.overdue && !hormonal()) nextLine = (e.lateDays === 1 ? t('lateOne') : t('lateBy', { n: e.lateDays })) + (irregular ? ` · ${t('lateOk')}` : '');
    else nextLine = t('nextLine', { when: `<em>${whenText(days)}</em>` });
    sub = `${t('likelyRange')}: ${rangeText(n.early, n.late)}`;
    trio = [[t('nextPeriod'), fmtShort(fromNum(n.n)), rangeText(n.early, n.late)]];
    if (m.fertileOn && e.fertile) trio.push([t('fertileWin'), fmtShort(fromNum(e.fertile.from)), '– ' + fmtShort(fromNum(e.fertile.to)) + (e.ovConfirmed ? '' : e.fertile.approx ? ' · ' + t('approx') : '')]);
    else trio.push([t('avgPeriod'), e.perL, t('daysWord')]);
    trio.push([t('avgCycle'), e.avg, e.n > 1 ? `± ${Math.max(1, Math.round(e.sd))} ${t('daysWord')}` : t('daysWord')]);
  }
  const hint = !(pl && pl.L) && e.hint === 'few' ? t('hintFew') : !(pl && pl.L) && e.hint === 'irregular' ? t('hintIrregular') + (mod('lh') || mod('bbt') ? '' : ' ' + t('hintMarkers')) : '';
  const srcNote = !(pl && pl.L) && m.fertileOn && e.ovSrc !== 'calendar' ? `<div class="fine" style="margin:0">${t('ovFrom_' + e.ovSrc)}</div>` : '';
  const pillCard = mod('pill') ? pillCardHtml(m, lg) : '';
  const phaseCard = mod('phases') ? `<section class="card tip">${fawn('mascot')}<div><h3>${t('ph_' + ph)}</h3><p>${t('exp_' + ph)}</p><p class="sub" style="margin-top:6px">${t('tip_' + ph)}</p></div></section>` : '';
  const mn = mod('moon') ? moon(TODAY) : null;
  return `${banners()}
  <div class="greet">${fawn('mascot')}<div><h1>${t('hi', { name: esc(dispName()) })}</h1><div class="sub">${fmtLong(TODAY)}${mn ? ` · <span title="${t('moon_' + mn.key)}">${mn.emoji}</span>` : ''}</div></div></div>
  <section class="card ring-card" aria-label="${t(pl && pl.L ? 'packDay' : 'cycleDay')} ${pl && pl.L ? pl.packDay : e.cd}">
    <svg class="sticker a" viewBox="0 0 24 24" aria-hidden="true"><use href="#apple"/></svg>
    <svg class="sticker b" viewBox="0 0 24 24" aria-hidden="true"><use href="#star"/></svg>
    <svg class="sticker c" viewBox="0 0 24 24" aria-hidden="true"><use href="#heart"/></svg>
    <svg class="sticker d" viewBox="0 0 64 44" aria-hidden="true"><use href="#bow"/></svg>
    <div class="ring-wrap">${ringSVG(ringSpec(m))}
      <div class="ring-mid"><small>${t(pl && pl.L ? 'packDay' : 'cycleDay')}</small><b>${pl && pl.L ? pl.packDay : e.cd}</b><span class="pill"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#heart"/></svg>${t('ph_' + ph)}</span></div></div>
    <div class="next-line">${nextLine}</div>${sub ? `<div class="sub" style="margin-top:-4px;text-align:center">${sub}</div>` : ''}
    ${hint ? `<p class="fine" style="margin:0">${hint}</p>` : ''}${srcNote}
  </section>
  <div class="trio">${trio.map(r => `<div class="stat"><small>${r[0]}</small><b>${r[1]}</b><span>${r[2]}</span></div>`).join('')}</div>
  <section class="card">${moodRow}<div class="row">${main}<button class="btn soft" data-act="openSheet" data-date="${TODAY}">${t('more')}</button></div></section>
  ${pillCard}${phaseCard}`;
}
function pillCardHtml(m, lg) {
  const taken = lg.pill === 'taken', pl = m.pill;
  if (!P.pillPlan) return `<section class="card"><h3>${t('pillT')}</h3><p class="sub" style="margin:0 0 10px">${t('pillSetup')}</p><div class="row"><button class="btn soft" data-act="goPage" data-v="cycle">${t('pillSetupBtn')}</button><button class="btn soft" data-act="pillTake">${taken ? t('pillDone') : t('pillTake')}</button></div></section>`;
  return `<section class="card"><h3>${t('pillT')}</h3>${pl && pl.L ? `<p class="sub" style="margin:0 0 10px">${t('pillInfo', { d: pl.packDay, n: pl.L })}${pl.inBreak ? ' · ' + t('pillBreak') : ''}</p>` : ''}
    <div class="row"><button class="btn ${taken ? 'soft' : 'primary'}" data-act="pillTake">${taken ? t('pillDone') : t('pillTake')}</button><button class="btn soft" data-act="pillNew">${t('pillNew')}</button></div></section>`;
}

/* ---------- calendar ---------- */
function calView() {
  const m = getModel(), y = S.calY, mo = S.calM, first = (new Date(y, mo, 1).getDay() + 6) % 7, dim = new Date(y, mo + 1, 0).getDate();
  const title = new Date(y, mo, 1).toLocaleDateString(loc(), { month: 'long', year: 'numeric' });
  let cells = '';
  for (let i = 0; i < 7; i++) cells += `<div class="wd" aria-hidden="true">${new Date(2024, 0, 1 + i).toLocaleDateString(loc(), { weekday: 'narrow' })}</div>`;
  for (let i = 0; i < first; i++) cells += '<div class="day empty"></div>';
  for (let d = 1; d <= dim; d++) {
    const id = `${y}-${pad(mo + 1)}-${pad(d)}`, n = num(id), inf = Predict.dayInfo(m, n), lg = P.logs[id];
    let cls = 'day';
    if (inf.type === 'period') cls += inf.pred && !flowOn(id) ? ' pred' : ' period';
    else if (inf.type === 'ovulation') cls += ' ovulation';
    else if (inf.type === 'fertile') cls += ' fertile';
    else if (inf.type === 'brk') cls += ' brk';
    else if (inf.win) cls += ' win';
    if (id === TODAY) cls += ' today'; if (id === S.sel) cls += ' sel';
    const has = lg && n <= T && Model.hasVisibleData(lg, P.modules);
    cells += `<button class="${cls}" data-act="selDay" data-date="${id}" aria-label="${fmtLong(id)}${statusOf(inf, id) ? ', ' + statusOf(inf, id) : ''}">${d}${has ? '<svg class="dot" viewBox="0 0 24 24" aria-hidden="true"><use href="#heart"/></svg>' : ''}${inf.type === 'ovulation' ? '<svg class="dot" style="color:var(--berry)" viewBox="0 0 24 24" aria-hidden="true"><use href="#star"/></svg>' : ''}</button>`;
  }
  const legend = `<span><i class="lg-p"></i>${t('lg_p')}</span><span><i class="lg-pr"></i>${t('lg_pr')}</span>` +
    (m.pill && m.pill.L ? `<span><i class="lg-b"></i>${t('lg_b')}</span>` : `<span><i class="lg-w"></i>${t('lg_w')}</span>`) +
    (m.fertileOn ? `<span><i class="lg-f"></i>${t('lg_f')}</span><span><i class="lg-o"></i>${t('lg_o')}</span>` : '');
  return `${banners()}
  <section class="card">
    <div class="cal-head"><button class="nav-btn" data-act="calPrev" aria-label="${t('prev')}">${ICON.chevL}</button><h2>${title}</h2><button class="nav-btn" data-act="calNext" aria-label="${t('next')}">${ICON.chevR}</button></div>
    <div class="grid">${cells}</div><div class="legend">${legend}</div>
  </section>
  ${dayInfoCard(m)}
  <p class="fine">${t('disclaimer')}</p>`;
}
function statusOf(inf, id) {
  if (inf.type === 'period') return inf.pred && !flowOn(id) ? t('d_pred') : t('d_period');
  if (inf.type === 'ovulation') return t('d_ov'); if (inf.type === 'fertile') return t('d_fertile'); if (inf.type === 'brk') return t('d_break');
  return '';
}
/* the entries of one day, only for modules that are on */
function dayChips(id) {
  const lg = P.logs[id]; if (!lg) return [];
  const o = [], cs = c => `<span class="chip static">${c}</span>`;
  if (flowOn(id)) o.push(cs(t('fl_' + lg.flow)));
  if (mod('pain') && lg.pain != null) o.push(cs(`${t('pain')} ${lg.pain}/10`));
  if (mod('mood') && lg.mood) o.push(cs(`${MOODS.find(x => x[0] === lg.mood)[1]} ${t('m_' + lg.mood)}`));
  if (mod('symptoms')) (lg.sym || []).forEach(s => o.push(cs(t('s_' + s))));
  if (mod('sleep') && lg.sleep != null) o.push(cs(`${t('sleep')} ${lg.sleep} h${lg.sleepq ? ' · ' + lg.sleepq + '/5' : ''}`));
  if (mod('sex') && lg.sex) o.push(cs(t('sex_' + lg.sex)));
  if (mod('weight') && lg.weight != null) o.push(cs(`${lg.weight} kg`));
  if (mod('bbt') && lg.bbt != null) o.push(cs(`${lg.bbt.toFixed(2)} °C${lg.bbtx ? ' *' : ''}`));
  if (mod('lh') && lg.lh) o.push(cs(`LH ${t('lh_' + lg.lh)}`));
  if (mod('cm') && lg.cm) o.push(cs(`${t('cm')} ${t('cm_' + lg.cm)}`));
  if (mod('pill') && lg.pill) o.push(cs(`${t('pillT')}: ${t('pill_' + lg.pill)}`));
  if (mod('meds')) (lg.meds || []).forEach(x => o.push(cs(esc(x))));
  if (mod('notes')) (lg.tags || []).forEach(x => o.push(cs('#' + esc(x))));
  if (mod('custom')) P.customTrackers.forEach(c => { const v = lg.cv && lg.cv[c.id]; if (v != null && v !== '' && v !== 0 || (c.type === 'scale' && v === 0)) o.push(cs(`${esc(c.name)}${c.type === 'bool' ? '' : ': ' + v}`)); });
  return o;
}
function dayInfoCard(m) {
  const id = S.sel, n = num(id), inf = Predict.dayInfo(m, n), lg = P.logs[id];
  let status = t('d_calm');
  if (inf.type === 'period') status = inf.pred && !flowOn(id) ? t('d_pred') : t('d_period');
  else if (inf.type === 'ovulation') status = (n === m.est.ov && m.est.ovSrc !== 'calendar') ? t('d_ov_' + m.est.ovSrc) : t('d_ov');
  else if (inf.type === 'fertile') status = t('d_fertile');
  else if (inf.type === 'brk') status = t('d_break');
  else if (inf.win) status = t('d_window');
  const bits = dayChips(id), note = mod('notes') && lg && lg.note ? `<p class="noteText">${esc(lg.note)}</p>` : '';
  const empty = !bits.length && !note;
  return `<section class="card dayinfo"><h3>${fmtLong(id)}</h3><div class="sub">${inf.d > 0 ? t('cycleDayN', { n: inf.d }) + ' · ' : ''}${status}</div>
    ${bits.length ? `<div class="chips">${bits.join('')}</div>` : ''}${note}
    ${empty ? `<p class="sub" style="margin:10px 0 14px">${n <= T ? t('nothingLogged') : ''}</p>` : ''}
    ${n <= T ? `<button class="btn soft" data-act="openSheet" data-date="${id}">${empty ? t('log') : t('edit')}</button>` : ''}</section>`;
}

/* ---------- log sheet ---------- */
function newDraft(id) {
  const g = P.logs[id] || {};
  return { flow: g.flow || '', pain: g.pain == null ? null : g.pain, mood: g.mood || '', sym: (g.sym || []).slice(), sleep: g.sleep == null ? null : g.sleep, sleepq: g.sleepq || null,
    sex: g.sex || '', weight: g.weight == null ? null : g.weight, bbt: g.bbt == null ? null : g.bbt, bbtx: !!g.bbtx, lh: g.lh || '', cm: g.cm || null, pill: g.pill || '',
    meds: (g.meds || []).slice(), tags: (g.tags || []).slice(), cv: JSON.parse(JSON.stringify(g.cv || {})), note: g.note || '' };
}
function readSheet() {
  const dr = S.draft; if (!dr) return;
  const v = id => { const el = $(id); return el ? el.value : null; }, nn = x => (x === null || x === '' || isNaN(+x)) ? null : +x;
  const note = v('#shNote'); if (note !== null) dr.note = note;
  const sl = v('#shSleep'); if (sl !== null) dr.sleep = nn(sl);
  const wg = v('#shWeight'); if (wg !== null) dr.weight = nn(wg);
  const bb = v('#shBbt'); if (bb !== null) dr.bbt = nn(String(bb).replace(',', '.'));
  document.querySelectorAll('[data-cvnum]').forEach(el => { const x = nn(el.value); if (x === null) delete dr.cv[el.dataset.cvnum]; else dr.cv[el.dataset.cvnum] = x; });
  const f = v('#rgFrom'), tt = v('#rgTo'); if (S.range && f) { S.range.from = f; S.range.to = tt || f; }
}
function sheetView() {
  const dr = S.draft, has = !!P.logs[S.sheet], rg = S.range;
  const G = (lab, body) => `<h3>${lab}</h3>${body}`;
  let h = '';
  if (mod('flow')) h += G(t('flow'), `<div class="chips">${FLOWS.map(f => chip('flow', f, t('fl_' + f), dr.flow === f)).join('')}</div>`);
  else h += G(t('flow'), `<div class="chips">${chip('flow', 'medium', t('periodDay'), !!dr.flow && dr.flow !== 'none')}</div>`);
  if (mod('pain')) h += G(t('pain') + ' (0–10)', `<div class="chips tight">${Array.from({ length: 11 }, (_, i) => chip('pain', String(i), String(i), dr.pain === i, '', 'sm')).join('')}</div>`);
  if (mod('mood')) h += G(t('mood'), `<div class="chips">${MOODS.map(([k, e]) => chip('mood', k, t('m_' + k), dr.mood === k, e)).join('')}</div>`);
  if (mod('symptoms')) h += G(t('symptoms'), `<div class="chips">${SYMS.map(s => chip('sym', s, t('s_' + s), dr.sym.includes(s))).join('')}</div>`);
  if (mod('sleep')) h += G(t('sleep'), `<div class="inline"><input id="shSleep" type="number" inputmode="decimal" min="0" max="16" step="0.5" placeholder="${t('hours')}" value="${dr.sleep == null ? '' : dr.sleep}" data-f="sleep" aria-label="${t('sleep')}"><div class="chips tight">${[1, 2, 3, 4, 5].map(i => chip('sleepq', String(i), String(i), dr.sleepq === i, '', 'sm')).join('')}</div></div>`);
  if (mod('sex')) h += G(t('sexT'), `<div class="chips">${SEX.map(s => chip('sex', s, t('sex_' + s), dr.sex === s)).join('')}</div>`);
  if (mod('weight')) h += G(t('weight'), `<input id="shWeight" type="number" inputmode="decimal" step="0.1" min="20" max="300" placeholder="kg" value="${dr.weight == null ? '' : dr.weight}" data-f="weight" aria-label="${t('weight')}">`);
  if (mod('bbt')) h += G(t('bbtT'), `<div class="inline"><input id="shBbt" type="number" inputmode="decimal" step="0.01" min="34" max="40" placeholder="36.45 °C" value="${dr.bbt == null ? '' : dr.bbt}" data-f="bbt" aria-label="${t('bbtT')}">${chip('bbtx', '1', t('bbtX'), dr.bbtx)}</div>`);
  if (mod('lh')) h += G(t('lhT'), `<div class="chips">${LH.map(s => chip('lh', s, t('lh_' + s), dr.lh === s)).join('')}</div>`);
  if (mod('cm')) h += G(t('cm'), `<div class="chips">${CM.map(s => chip('cm', String(s), t('cm_' + s), dr.cm === s)).join('')}</div>`);
  if (mod('pill')) h += G(t('pillT'), `<div class="chips">${['taken', 'skipped'].map(s => chip('pill', s, t('pill_' + s), dr.pill === s)).join('')}</div>`);
  if (mod('meds')) h += G(t('meds'), `<div class="chips">${P.medList.concat(dr.meds.filter(x => !P.medList.includes(x))).map(x => chip('meds', x, esc(x), dr.meds.includes(x))).join('')}</div><div class="inline add"><input id="shMedNew" type="text" maxlength="24" placeholder="${t('addMed')}" aria-label="${t('addMed')}"><button type="button" class="btn soft" data-act="addMed">+</button></div>`);
  if (mod('notes')) {
    h += G(t('tags'), `<div class="chips">${P.tagList.concat(dr.tags.filter(x => !P.tagList.includes(x))).map(x => chip('tags', x, '#' + esc(x), dr.tags.includes(x))).join('')}</div><div class="inline add"><input id="shTagNew" type="text" maxlength="24" placeholder="${t('addTag')}" aria-label="${t('addTag')}"><button type="button" class="btn soft" data-act="addTag">+</button></div>`);
    h += `<h3><label for="shNote">${t('note')}</label></h3><textarea id="shNote" maxlength="400" placeholder="${t('notePH')}" data-f="note">${esc(dr.note)}</textarea>`;
  }
  if (mod('custom') && P.customTrackers.length) h += G(t('custom'), P.customTrackers.map(c => {
    const val = dr.cv[c.id];
    const body = c.type === 'bool' ? `<div class="chips">${chip('cv:' + c.id, '1', t('yes'), val === 1)}</div>`
      : c.type === 'scale' ? `<div class="chips tight">${[0, 1, 2, 3, 4, 5].map(i => chip('cv:' + c.id, String(i), String(i), val === i, '', 'sm')).join('')}</div>`
        : `<input type="number" inputmode="decimal" step="any" data-cvnum="${esc(c.id)}" data-f="cv" value="${val == null ? '' : val}" aria-label="${esc(c.name)}">`;
    return `<div class="cust"><div class="lbl">${esc(c.name)}</div>${body}</div>`;
  }).join(''));
  const range = `<div class="rangebox"><button type="button" class="chip sm" data-act="rangeToggle" aria-pressed="${!!rg}">${t('multi')}</button>${rg ? `<div class="inline"><input id="rgFrom" type="date" max="${TODAY}" value="${rg.from}" aria-label="${t('from')}"><span>–</span><input id="rgTo" type="date" max="${TODAY}" value="${rg.to}" aria-label="${t('to')}"></div><p class="sub" style="margin:6px 0 0">${t('multiHint')}</p>` : ''}</div>`;
  return `<div class="backdrop${S.sheetShown ? ' still' : ''}" data-act="closeSheet"></div>
  <section class="sheet${S.sheetShown ? ' still' : ''}" role="dialog" aria-modal="true" aria-labelledby="shT">
    <div class="grab"></div><div class="shhead"><h2 id="shT" tabindex="-1">${rg ? t('multi') : fmtLong(S.sheet)}</h2><button type="button" class="x-close" data-act="closeSheet" aria-label="${t('close')}">×</button></div>${range}${h}
    <button class="btn primary full" data-act="saveSheet">${t('save')}</button>
    ${has && !rg ? `<button class="btn danger full" data-act="delDay">${t('del')}</button>` : ''}
  </section>`;
}
