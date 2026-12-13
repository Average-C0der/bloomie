/* Bloomie views, part 3: partner view, welcome and questionnaire, lock screen. */

/* ---------- partner ---------- */
/* d: the snapshot she shares. Only categories that are in the snapshot are drawn. */
function partnerBody(d, preview) {
  const nm = esc((d && d.name) || t('fallbackName'));
  if (!d) return `<section class="card"><div class="pv-head">${fawn('mascot')}<div class="bubble">${t(preview ? 'ptNothingShared' : 'ptNothing')}</div></div></section>`;
  const isToday = d.day === TODAY, rows = [], kv = (a, b) => rows.push(`<div class="kv"><span>${a}</span><b>${b}</b></div>`);
  const none = `<span class="off">${t('none')}</span>`, hasP = !!d.phase;
  if (hasP) {
    const days = d.next ? num(d.next) - T : 0;
    const nextTxt = days < 0 ? (days === -1 ? t('lateOne') : t('lateBy', { n: -days })) : whenText(days);
    kv(t('pvNext'), nextTxt + (d.range ? `<div class="sub" style="font-family:var(--body);font-weight:600">${rangeText(num(d.range[0]), num(d.range[1]))}</div>` : ''));
  }
  if (d.fertile) kv(t('fertileWin'), `${fmtShort(d.fertile.from)} – ${fmtShort(d.fertile.to)}`);
  if ('mood' in d) kv(t('pvMood'), (isToday && d.mood) ? `${MOODS.find(m => m[0] === d.mood)[1]} ${t('m_' + d.mood)}` : none);
  if ('sym' in d) kv(t('pvSym'), (isToday && d.sym && d.sym.length) ? `<span style="font-size:15px">${d.sym.map(s => t('s_' + s)).join(', ')}</span>` : none);
  if ('pain' in d) kv(t('pain'), (isToday && d.pain !== '') ? `${d.pain}/10` : none);
  if ('sleep' in d) kv(t('sleep'), (isToday && d.sleep !== '') ? `${d.sleep} h` : none);
  if ('lh' in d) kv('LH', (isToday && d.lh) ? t('lh_' + d.lh) : none);
  if ('pill' in d) kv(t('pillT'), (isToday && d.pill) ? t('pill_' + d.pill) : none);
  const bubble = hasP ? t('pvPhase', { name: nm, phase: t('ph_' + d.phase) }) : t('ptPrivate', { name: nm });
  const tip = hasP ? `<section class="card tip"><svg viewBox="0 0 24 24" style="color:var(--berry);width:46px;height:46px;flex:none" aria-hidden="true"><use href="#heart"/></svg><div><h3>${t('pvTip')}</h3><p>${t('pt_' + d.phase, { name: nm })}</p></div></section>` : '';
  return `<section class="card"><div class="pv-head">${fawn('mascot')}<div class="bubble">${bubble}</div></div>${rows.length ? `<div style="margin-top:8px">${rows.join('')}</div>` : ''}</section>${tip}`;
}
function partnerView() {
  const pv = S.pv || {}, d = pv.data;
  const stand = pv.at ? t('stand', { time: fmtTime(pv.at) }) : '';
  const body = !d && pv.err ? `<section class="card"><div class="pv-head">${fawn('mascot')}<div class="bubble">${t('offline')}</div></div></section>` : partnerBody(d, false);
  return `<div class="greet"><div><h1>${t('ptT')}</h1></div></div>${body}
    <p class="fine">${stand}</p>
    <div class="stack" style="margin-top:0"><button class="btn primary full" data-act="pRefresh">${t('refresh')}</button>
    <button class="btn danger full" data-act="pLeave">${armLbl('pleave', t('leave'))}</button></div>`;
}

/* ---------- welcome and questionnaire ---------- */
const STEPS = ['welcome', 'goals', 'reg', 'contra', 'track', 'detail', 'share', 'overview', 'backup'];
function dots(step) {
  const i = STEPS.indexOf(step);
  return `<div class="dotsbar" role="img" aria-label="${i + 1}/${STEPS.length}">${STEPS.map((s, k) => `<i class="${k <= i ? 'on' : ''}"></i>`).join('')}</div>`;
}
function onbFrame(step, inner, opts) {
  opts = opts || {};
  return `<div class="onb q"><div class="onb-top">${step === 'welcome' ? '' : `<button class="lang" data-act="qBack" aria-label="${t('back')}" style="padding:6px 14px">‹ ${t('back')}</button>`}${langBtn()}</div>
    ${dots(step)}${opts.noMascot ? '' : fawn('mascot ' + (step === 'welcome' ? 'big' : 'mid'))}${inner}</div>`;
}
const opt = (act, q, v, label, desc, on) => `<button type="button" class="opt" data-act="${act}" data-q="${q}" data-v="${esc(v)}" aria-pressed="${!!on}"><b>${label}</b>${desc ? `<small>${desc}</small>` : ''}</button>`;
function navRow(next, skip) {
  return `<div class="stack" style="width:100%"><button class="btn primary full" data-act="qNext">${next || t('next2')}</button>${skip === false ? '' : `<button class="btn soft full" data-act="qSkip">${t('skip')}</button>`}</div>`;
}

function onbView() {
  const step = S.step, d = S.od, q = S.q || (S.q = { goals: [], regularity: '', contra: '', pillScheme: '21/7', pillStart: '', track: null, detail: '', shareMode: '' });
  if (step === 'intro') return `<div class="onb"><div class="deco" aria-hidden="true">${onbDeco()}</div><div class="onb-top"><span></span>${langBtn()}</div>${fawn('mascot big')}<h1>${t('introT')}</h1><p class="lead">${t('introS')}</p><div class="stack" style="width:100%;position:relative;z-index:1"><button class="btn primary full" data-act="introGo">${t('introGo')}</button></div>${Sync.available() ? `<div class="row" style="position:relative;z-index:1;width:100%"><button class="btn soft" type="button" data-act="joinLink">${t('joinLink')}</button><button class="btn soft" type="button" data-act="restoreLink">${t('restoreLink')}</button></div>` : ''}</div>`;
  if (step === 'welcome') {
    const standalone = window.navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    return `<div class="onb"><div class="deco" aria-hidden="true">${onbDeco()}</div>
    <div class="onb-top"><span></span>${langBtn()}</div>${fawn('mascot big')}
    <h1>${t('onbTitle')}</h1><p class="lead">${t('onbSub')}</p>
    ${ios && !standalone ? `<section class="card" style="width:100%;text-align:left;position:relative;z-index:1"><b>${t('iosTitle')}</b><p class="sub" style="margin:6px 0 0">${t('iosHint')}</p></section>` : ''}
    <form id="onbForm" class="card form" autocomplete="off" novalidate>
      <label for="fName">${t('nameLabel')}</label>
      <input id="fName" type="text" maxlength="24" placeholder="${t('namePH')}" value="${esc(d.name)}" enterkeyhint="done">
      <label for="fDate">${t('lastLabel')}</label>
      <input id="fDate" type="date" max="${TODAY}" value="${d.last}">
      ${stepper('cycleLen', t('cycleLabel'), d.cycleLen, 'step')}${stepper('periodLen', t('periodLabel'), d.periodLen, 'step')}
      <button class="btn primary full" type="submit">${t('next2')}</button>
    </form>
    <p class="fine" style="position:relative;z-index:1">${t('privacy')}</p>
    ${Sync.available() ? `<div class="row" style="position:relative;z-index:1;width:100%"><button class="btn soft" type="button" data-act="joinLink">${t('joinLink')}</button><button class="btn soft" type="button" data-act="restoreLink">${t('restoreLink')}</button></div>` : ''}</div>`;
  }
  const h = (k) => `<h2 class="qt">${t('q_' + k)}</h2><p class="lead sm">${t('q_' + k + '_s')}</p>`;
  if (step === 'goals') return onbFrame(step, `${h('goals')}<div class="opts">${['period', 'symptoms', 'cycle', 'ttc', 'pill'].map(k => opt('qMulti', 'goals', k, t('g_' + k), t('gd_' + k), q.goals.includes(k))).join('')}</div>${navRow()}<button class="btn soft full" data-act="qAllSkip" style="margin-top:8px">${t('skipAll')}</button>`);
  if (step === 'reg') return onbFrame(step, `${h('reg')}<div class="opts">${['regular', 'irregular', 'unknown'].map(k => opt('qOne', 'regularity', k, t('reg_' + k), t('regd_' + k), q.regularity === k)).join('')}</div>${navRow()}`);
  if (step === 'contra') return onbFrame(step, `${h('contra')}<div class="opts">${['none', 'pill', 'hormonal', 'barrier'].map(k => opt('qOne', 'contra', k, t('c_' + k), t('cd_' + k), q.contra === k)).join('')}</div>
    ${q.contra === 'pill' ? `<section class="card" style="width:100%;text-align:left"><div class="lbl">${t('scheme')}</div><div class="chips" style="margin-top:6px">${['21/7', '24/4', 'cont'].map(k => `<button type="button" class="chip sm" data-act="qOne" data-q="pillScheme" data-v="${k}" aria-pressed="${q.pillScheme === k}">${t('sch_' + k)}</button>`).join('')}</div>
      <div class="field"><label for="qPack">${t('packStart')}</label><input id="qPack" type="date" max="${TODAY}" value="${q.pillStart || P.starts[P.starts.length - 1] || ''}"></div></section>` : ''}${navRow()}`);
  if (step === 'track') {
    if (!q.track) q.track = Model.IDS.filter(id => Model.suggest(Object.assign({}, q, { track: null, detail: 'standard' })).modules[id]);
    const grp = g => Model.MODULES.filter(x => x.group === g).map(x => switchRow('qTrack', x.id, q.track.includes(x.id), t('mod_' + x.id), t('moddesc_' + x.id))).join('');
    return onbFrame(step, `${h('track')}<section class="card" style="width:100%;text-align:left"><h3>${t('mg_track')}</h3>${grp('track')}<h3 style="margin-top:12px">${t('mg_cycle')}</h3>${grp('cycle')}<h3 style="margin-top:12px">${t('mg_view')}</h3>${grp('view')}</section>${navRow()}`);
  }
  if (step === 'detail') return onbFrame(step, `${h('detail')}<div class="opts">${['simple', 'standard', 'all'].map(k => opt('qOne', 'detail', k, t('dt_' + k), t('dtd_' + k), q.detail === k)).join('')}</div>${navRow()}`);
  if (step === 'share') return onbFrame(step, `${h('share')}<div class="opts">${['none', 'period', 'select'].map(k => opt('qOne', 'shareMode', k, t('sm_' + k), t('smd_' + k), q.shareMode === k)).join('')}</div>${navRow()}`);
  if (step === 'overview') {
    const pr = S.prop || (S.prop = Model.suggest(q)), det = Model.detailOf(pr.modules);
    const grp = g => Model.MODULES.filter(x => x.group === g).map(x => switchRow('pMod', x.id, pr.modules[x.id], t('mod_' + x.id), '')).join('');
    const sh = Model.SHARE_KEYS.filter(k => k === 'period' || pr.modules[Model.SHARE_MODULE[k]]).map(k => switchRow('pShare', k, pr.share[k], t('sh_' + k), '')).join('');
    return onbFrame(step, `<h2 class="qt">${t('ov_t')}</h2><p class="lead sm">${t('ov_s')}</p>
      <section class="card" style="width:100%;text-align:left"><h3>${t('modeT')}</h3><div class="seg-ctl three">${['simple', 'standard', 'all'].map(k => `<button data-act="pDetail" data-v="${k}" aria-pressed="${det === k}">${t('dt_' + k)}</button>`).join('')}</div>
      <h3 style="margin-top:14px">${t('mg_track')}</h3>${grp('track')}<h3 style="margin-top:12px">${t('mg_cycle')}</h3>${grp('cycle')}<h3 style="margin-top:12px">${t('mg_view')}</h3>${grp('view')}</section>
      <section class="card" style="width:100%;text-align:left"><h3>${t('shareT')}</h3>${sh}<p class="sub" style="margin:8px 0 0">${t('neverShared')}</p></section>
      ${pr.hormonal ? `<p class="fine">${t('ov_horm')}</p>` : ''}${pr.outlier.max > 60 ? `<p class="fine">${t('ov_irreg')}</p>` : ''}
      <div class="stack" style="width:100%"><button class="btn primary full" data-act="qConfirm">${t('ov_ok')}</button></div>`);
  }
  /* backup step */
  const on = Sync.isOn();
  return onbFrame('backup', `<h2 class="qt">${t('bk_t')}</h2><p class="lead sm">${t('bk_s')}</p>
    <section class="card" style="width:100%;text-align:left"><h3>${t('recT')}</h3><p class="sub" style="margin:0">${t('bk_rec')}</p>
      ${on && S.showRec ? `<div class="code" style="font-size:19px;letter-spacing:.04em;line-height:1.7">${Sync.recoveryCode().split('-').map(g => `<span style="white-space:nowrap">${g}</span>`).join(' ')}</div><p class="sub" style="margin:0">${t('bk_write')}</p>` : ''}</section>
    <section class="card" style="width:100%;text-align:left"><h3>${t('bk_store')}</h3><p class="sub" style="margin:0">${t('abStorage')}</p></section>
    <div class="stack" style="width:100%">${Sync.available() && !on ? `<button class="btn soft full" data-act="syncEnable">${t('syncOn')}</button>` : ''}<button class="btn primary full" data-act="qFinish">${on ? t('bk_done') : t('bk_later')}</button></div>`, { noMascot: false });
}
function onbDeco() {
  const deco = [['apple', 8, 16, 30, '-12deg', '', '0s'], ['star', 84, 10, 22, '10deg', 'var(--sun)', '1s'], ['bow', 3, 44, 52, '-8deg', '', '.4s'], ['heart', 88, 38, 22, '14deg', 'var(--pink-400)', '2s'], ['star', 10, 70, 18, '0deg', 'var(--lilac)', '1.5s'], ['apple', 82, 62, 28, '-10deg', '', '.6s']];
  return deco.map(([n, l, tp, w, r, c, dl]) => `<svg style="left:${l}%;top:${tp}%;width:${w}px;height:${n === 'bow' ? Math.round(w * .7) : w}px;color:${c};--r:${r};animation-delay:${dl}" viewBox="${n === 'bow' ? '0 0 64 44' : '0 0 24 24'}"><use href="#${n}"/></svg>`).join('');
}
function codeView(kind) {
  const j = kind === 'join', k = j ? 'join' : 'rest';
  return `<div class="onb"><div class="onb-top"><span></span>${langBtn()}</div>${fawn('mascot big')}
    <h1>${t(k + 'T')}</h1><p class="lead">${t(k + 'S')}</p>
    <form id="${j ? 'joinForm' : 'restoreForm'}" class="card form" autocomplete="off" novalidate>
      <label for="fCode">${t(k + 'PH')}</label>
      <input id="fCode" type="text" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="${t(k + 'PH')}">
      <button class="btn primary full" type="submit">${t(j ? 'joinGo' : 'restGo')}</button>
      <button class="btn soft full" type="button" data-act="backLink">${t('back')}</button>
    </form></div>`;
}

/* ---------- lock screen ---------- */
function lockView() {
  return `<div class="onb lockscreen">${fawn('mascot big')}<h1>${t('lockedT')}</h1><p class="lead">${t('lockedS')}</p>${pinPad(S.pinMsg)}</div>`;
}
