/* Bloomie app: render, events and start-up. */

function render() {
  applyTheme();
  const el = $('#app');
  if (S.locked) { el.innerHTML = lockView(); return; }
  if (S.onb) { el.innerHTML = S.mode === 'join' ? codeView('join') : S.mode === 'restore' ? codeView('restore') : onbView(); return; }
  if (P.role === 'partner') { el.innerHTML = header() + `<main class="main" style="padding-bottom:40px">${banners()}${partnerView()}</main>`; return; }
  const body = S.tab === 'home' ? homeView() : S.tab === 'cal' ? calView() : S.tab === 'ins' ? insView() : moreView();
  el.innerHTML = header() + `<main class="main">${body}</main>` + nav() + (S.sheet ? sheetView() : '');
  const fresh0 = !S.sheetShown; S.sheetShown = !!S.sheet;
  if (S.sheet && fresh0) { const h = $('#shT'); if (h) h.focus({ preventScroll: true }); }
}
let toastT;
function toast(msg) { const e = $('#toast'); e.textContent = msg; e.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('show'), 1900); }
function burst() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (let i = 0; i < 14; i++) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.classList.add('conf');
    s.innerHTML = `<use href="#${i % 4 === 0 ? 'star' : i % 4 === 2 ? 'apple' : 'heart'}"/>`;
    const a = Math.random() * Math.PI * 2, r = 90 + Math.random() * 120;
    s.style.left = '50%'; s.style.top = '55%'; s.style.setProperty('--dx', Math.cos(a) * r + 'px'); s.style.setProperty('--dy', Math.sin(a) * r - 60 + 'px'); s.style.setProperty('--rot', (Math.random() * 160 - 80) + 'deg');
    s.style.color = ['#FF7DAF', '#D81B6F', '#FFD95A', '#CDEBFF', '#E7D6FF'][i % 5];
    document.body.appendChild(s); setTimeout(() => s.remove(), 1200);
  }
}
/* two taps for risky things */
function arm(key) {
  if (S.armed === key) { S.armed = null; return true; }
  S.armed = key; render();
  setTimeout(() => { if (S.armed === key) { S.armed = null; render(); } }, 4000);
  return false;
}
const typing = () => { const a = document.activeElement; return !!(a && /INPUT|TEXTAREA/.test(a.tagName)); };

/* ---------- sync wiring ---------- */
Sync.bind({
  P: () => P, persist, metaKeys: Model.META_KEYS,
  recompute: () => { Model.migrate(P); recomputeStarts(); },
  rerender: () => { if (S.sheet || S.onb || S.locked || typing()) return; render(); },
  snapshot, status: (ok, e) => { S.syncOk = ok; if (!ok && e) console.warn('sync', e); }
});
async function loadPartner(manual) {
  if (P.role !== 'partner' || !P.space) return;
  try { const r = await Sync.fetchShared(P.space); S.pv = { data: r ? r.payload : null, at: r ? r.updated_at : null, err: false }; if (manual) toast(t('syncOk')); }
  catch (e) { S.pv = Object.assign({}, S.pv, { err: true }); if (manual) toast(t('offline')); }
  if (!S.onb && !S.locked && !typing()) render();
}
async function refreshPartners() {
  if (!Sync.isOn()) return;
  try { S.partnerN = await Sync.partnerCount(); } catch (e) { return; }
  if (S.tab === 'us' && S.page === 'partner' && S.usTab === 'mine' && !S.sheet && !typing()) render();
}

/* ---------- pin pad ---------- */
async function pinDone() {
  const pin = S.pin; S.pin = '';
  const fail = msg => { S.pinMsg = msg; render(); };
  if (S.locked) {
    if (Date.now() < (S.lockUntil || 0)) return fail(t('pinWait'));
    if (await checkPin(pin)) { S.locked = false; S.pinMsg = ''; S.fails = 0; render(); return; }
    S.fails = (S.fails || 0) + 1; if (S.fails >= 5) { S.lockUntil = Date.now() + 30000; S.fails = 0; return fail(t('pinWait')); }
    return fail(t('pinWrong'));
  }
  if (S.pinMode === 'set1') { S.pinNew = pin; S.pinMode = 'set2'; return fail(t('pinAgain')); }
  if (S.pinMode === 'set2') {
    if (pin === S.pinNew) { await setPin(pin); S.pinMode = ''; S.pinMsg = ''; render(); toast(t('saved')); return; }
    S.pinMode = 'set1'; return fail(t('pinMismatch'));
  }
  if (S.pinMode === 'verifyOff') { if (await checkPin(pin)) { P.lock = null; persist(); S.pinMode = ''; S.pinMsg = ''; render(); toast(t('saved')); return; } return fail(t('pinWrong')); }
  if (S.pinMode === 'verifyChange') { if (await checkPin(pin)) { S.pinMode = 'set1'; return fail(t('pinNewMsg')); } return fail(t('pinWrong')); }
}

/* ---------- questionnaire helpers ---------- */
function nextStep(step) { return STEPS[Math.min(STEPS.length - 1, STEPS.indexOf(step) + 1)]; }
function readQ() { const pk = $('#qPack'); if (pk && S.q) S.q.pillStart = pk.value; }
function goStep(step) {
  S.step = step;
  if (step === 'overview') { readQ(); const q = Object.assign({}, S.q); if (!q.pillStart) q.pillStart = P.starts[P.starts.length - 1] || TODAY; S.prop = Model.suggest(q); }
  render(); window.scrollTo(0, 0);
}
function newQ() { const pr = P.profile || {}; return { goals: (pr.goals || []).slice(), regularity: pr.regularity || '', contra: pr.contra || '', pillScheme: (P.pillPlan && P.pillPlan.scheme) || '21/7', pillStart: (P.pillPlan && P.pillPlan.packStart) || '', track: null, detail: '', shareMode: pr.shareMode || '' }; }

/* ---------- events ---------- */
const touch = g => { S.touched[g.startsWith('cv:') ? 'cv' : g] = true; };
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
  const a = b.dataset.act, v = b.dataset.v;
  const box = $('#impBox'); if (box) S.impText = box.value;
  switch (a) {
    case 'lang': if (S.onb) { readOnb(); readQ(); } P.lang = P.lang === 'de' ? 'en' : 'de'; persist(); render(); break;
    case 'tab': S.tab = v; S.page = ''; S.armed = null; render(); window.scrollTo(0, 0); break;
    case 'goPage': S.page = v; S.armed = null; S.pinMode = ''; S.pin = ''; render(); window.scrollTo(0, 0); if (v === 'partner') refreshPartners(); break;
    case 'goBackup': S.tab = 'us'; S.page = 'backup'; render(); window.scrollTo(0, 0); break;
    case 'bkLater': P.backupSnooze = Date.now() + 7 * 864e5; persist(); render(); break;
    case 'reload': location.reload(); break;
    case 'introGo': S.step = 'welcome'; render(); break;
    case 'bnSkip': P.profile.skipped = true; persist(); render(); break;
    case 'step': { readOnb(); const k = b.dataset.k, d = +b.dataset.d, r = k === 'cycleLen' ? [21, 40] : [2, 10]; S.od[k] = Math.min(r[1], Math.max(r[0], S.od[k] + d)); render(); break; }
    case 'setStep': { const k = b.dataset.k, d = +b.dataset.d, r = k === 'cycleLen' ? [21, 40] : k === 'luteal' ? [10, 16] : [2, 10]; P[k] = Math.min(r[1], Math.max(r[0], P[k] + d)); changed({ meta: true }); render(); break; }
    case 'setOl': { const k = b.dataset.k === 'olMin' ? 'min' : 'max', d = +b.dataset.d; P.outlier[k] = Math.max(k === 'min' ? 10 : 40, Math.min(k === 'min' ? 30 : 180, P.outlier[k] + d * (k === 'min' ? 1 : 5))); changed({ meta: true }); render(); break; }
    case 'toggleOutlier': P.outlier.on = !P.outlier.on; changed({ meta: true }); render(); break;
    case 'decide': { const f = b.dataset.from; if (v === 'auto') delete P.decisions[f]; else P.decisions[f] = v === 'yes'; changed({ meta: true }); render(); break; }
    case 'setReg': P.profile.regularity = v; changed({ meta: true }); render(); break;
    case 'toggleHormonal': P.profile.hormonal = !P.profile.hormonal; if (P.profile.hormonal) { P.modules.fertile = false; if (!P.pillPlan) P.pillPlan = { scheme: '21/7', packStart: P.starts[P.starts.length - 1] || TODAY }; } changed({ meta: true }); render(); break;
    case 'setScheme': P.pillPlan = Object.assign({ packStart: P.starts[P.starts.length - 1] || TODAY }, P.pillPlan, { scheme: v }); changed({ meta: true }); render(); break;
    case 'calPrev': S.calM--; if (S.calM < 0) { S.calM = 11; S.calY--; } render(); break;
    case 'calNext': S.calM++; if (S.calM > 11) { S.calM = 0; S.calY++; } render(); break;
    case 'selDay': S.sel = b.dataset.date; render(); break;
    case 'openSheet': S.sheet = b.dataset.date; S.draft = newDraft(S.sheet); S.touched = {}; S.range = null; render(); break;
    case 'closeSheet': S.sheet = null; S.range = null; render(); break;
    case 'rangeToggle': readSheet(); S.range = S.range ? null : { from: S.sheet, to: S.sheet }; render(); break;
    case 'chip': {
      const g = b.dataset.g, val = b.dataset.v, on = b.getAttribute('aria-pressed') === 'true', dr = S.draft; touch(g);
      if (['sym', 'meds', 'tags'].includes(g)) { dr[g] = on ? dr[g].filter(x => x !== val) : dr[g].concat(val); b.setAttribute('aria-pressed', String(!on)); }
      else if (g === 'bbtx') { dr.bbtx = !on; b.setAttribute('aria-pressed', String(!on)); }
      else if (g.startsWith('cv:')) {
        const id = g.slice(3), tr = P.customTrackers.find(c => c.id === id);
        if (tr && tr.type === 'bool') { if (on) delete dr.cv[id]; else dr.cv[id] = 1; b.setAttribute('aria-pressed', String(!on)); }
        else { b.parentElement.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', 'false')); if (on) delete dr.cv[id]; else { dr.cv[id] = Number(val); b.setAttribute('aria-pressed', 'true'); } }
      } else {
        b.parentElement.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', 'false'));
        const numeric = ['pain', 'sleepq', 'cm'].includes(g);
        dr[g] = on ? (numeric ? null : '') : (numeric ? Number(val) : val);
        if (!on) b.setAttribute('aria-pressed', 'true');
      }
      break;
    }
    case 'addMed': case 'addTag': {
      readSheet();
      const inp = $(a === 'addMed' ? '#shMedNew' : '#shTagNew'), val = inp ? inp.value.trim().slice(0, 24) : '';
      if (!val) break;
      const list = a === 'addMed' ? 'medList' : 'tagList', field = a === 'addMed' ? 'meds' : 'tags';
      if (!P[list].includes(val)) P[list].push(val);
      if (!S.draft[field].includes(val)) S.draft[field].push(val);
      touch(field); changed({ meta: true }); render(); break;
    }
    case 'saveSheet': {
      readSheet();
      const dr = S.draft;
      if (S.range) {
        let a0 = num(S.range.from), b0 = num(S.range.to); if (a0 > b0) [a0, b0] = [b0, a0]; b0 = Math.min(b0, T); a0 = Math.max(a0, b0 - 89);
        const ids = []; for (let n = a0; n <= b0; n++) ids.push(fromNum(n));
        ids.forEach(id => writeDay(id, dr, S.touched));
        recomputeStarts(); changed({ days: ids, meta: true });
        S.sheet = null; S.range = null; render(); burst(); toast(t('savedDays', { n: ids.length })); break;
      }
      const id = S.sheet; writeDay(id, dr); changed({ days: [id], meta: true });
      S.sheet = null; S.sel = id; render(); burst(); toast(t('saved')); break;
    }
    case 'delDay': { const id = S.sheet; delete P.logs[id]; recomputeStarts(); changed({ days: [id], meta: true }); S.sheet = null; render(); toast(t('deleted')); break; }
    case 'quickMood': { const lg = P.logs[TODAY] || (P.logs[TODAY] = {}); lg.mood = lg.mood === v ? '' : v; cleanLog(TODAY); changed({ days: [TODAY], shared: true }); render(); if (P.logs[TODAY] && P.logs[TODAY].mood) toast(t('saved')); break; }
    case 'startToday': setFlow(TODAY, 'medium'); changed({ days: [TODAY], meta: true }); render(); burst(); toast(t('saved')); break;
    case 'lastDay': { const c = getModel().est; P.ends[c.lastIso] = TODAY; changed({ meta: true }); render(); toast(t('saved')); break; }
    case 'pillTake': { const lg = P.logs[TODAY] || (P.logs[TODAY] = {}); if (lg.pill === 'taken') delete lg.pill; else lg.pill = 'taken'; cleanLog(TODAY); changed({ days: [TODAY], shared: true }); render(); if (P.logs[TODAY] && P.logs[TODAY].pill) { burst(); toast(t('saved')); } break; }
    case 'pillNew': P.pillPlan = Object.assign({ scheme: '21/7' }, P.pillPlan, { packStart: TODAY }); changed({ meta: true }); render(); toast(t('saved')); break;
    case 'usTab': S.usTab = v; S.armed = null; render(); if (v === 'mine') refreshPartners(); break;
    case 'toggleShare': P.share[v] = !P.share[v]; changed({ meta: true }); render(); break;
    case 'toggleModule': setModule(v, !mod(v)); render(); break;
    case 'setDetail': setDetail(v); render(); break;
    case 'setPreset': setPreset(v); render(); toast(t('presetOk', { n: t('pre_' + v) })); break;
    case 'setTheme': P.theme = v; P.themeSet = true; persist(); render(); break;
    case 'redoQuestions': S.q = newQ(); S.prop = null; S.onb = true; S.replay = true; S.mode = 'onb'; S.step = 'goals'; render(); window.scrollTo(0, 0); break;
    case 'replayOnb': S.od = { name: P.name, last: P.starts[P.starts.length - 1] || fromNum(T - 11), cycleLen: P.cycleLen, periodLen: P.periodLen }; S.q = newQ(); S.prop = null; S.onb = true; S.replay = true; S.mode = 'onb'; S.step = 'intro'; render(); window.scrollTo(0, 0); break;
    case 'ctType': S.ctType = v; { const n = $('#ctName'); S.ctNameKeep = n ? n.value : ''; } render(); { const n = $('#ctName'); if (n) n.value = S.ctNameKeep; } break;
    case 'addTracker': { const n = $('#ctName'), name = n ? n.value.trim().slice(0, 24) : ''; if (!name) break; P.customTrackers.push({ id: 'c' + Date.now().toString(36), name, type: S.ctType || 'bool' }); changed({ meta: true }); render(); break; }
    case 'delTracker': P.customTrackers = P.customTrackers.filter(c => c.id !== v); changed({ meta: true }); render(); break;
    case 'filt': S.filt = S.filt.includes(v) ? S.filt.filter(x => x !== v) : S.filt.concat(v); render(); break;
    case 'pdfNotes': S.pdfNotes = !S.pdfNotes; render(); break;
    case 'exportPdf': { const bytes = Report.build(reportData(), reportLabels()); shareOrDownload('bloomie-zyklus.pdf', 'application/pdf', bytes).then(r => { if (r !== 'cancelled') toast(r === 'failed' ? t('exportFail') : t('exportOk')); }); break; }
    case 'exportCsv': { shareOrDownload('bloomie-tage.csv', 'text/csv', Model.toCSV(P.logs, { notes: true })).then(r => { if (r !== 'cancelled') toast(r === 'failed' ? t('exportFail') : t('exportOk')); }); break; }
    case 'exportFile': case 'exportCopy': {
      (async () => {
        const pw = ($('#bkPass') || {}).value || '';
        let text = exportData(); if (pw) text = await Backup.encrypt(text, pw);
        P.lastBackup = Date.now(); persist();
        if (a === 'exportCopy') { toast((await copyText(text)) ? t('exported') : t('exportFail')); render(); return; }
        const r = await shareOrDownload(pw ? 'bloomie-backup.bloomie' : 'bloomie-backup.json', 'application/json', text);
        if (r === 'cancelled') return;
        if (r === 'failed') { toast((await copyText(text)) ? t('exported') : t('exportFail')); } else toast(t('exportOk'));
        render();
      })();
      break;
    }
    case 'import': {
      if (!arm('import')) break;
      (async () => {
        try {
          let text = S.impText.trim();
          if (Backup.isEncrypted(text)) { const pw = ($('#impPass') || {}).value || ''; text = await Backup.decrypt(text, pw); }
          if (text.startsWith('{')) { const n = importObject(JSON.parse(text)); S.impText = ''; render(); toast(t('importedN', { n })); }
          else { const r = Model.importCSV(text, { periodLen: P.periodLen }); if (!r.count) throw new Error('empty'); const n = importDays(r.days); S.impText = ''; render(); toast(t('importedN', { n })); }
        } catch (err) { render(); toast(t(err && err.name === 'OperationError' ? 'badPass' : 'badBackup')); }
      })();
      break;
    }
    case 'demoOn': if (Sync.isOn()) { toast(t('syncDemo')); break; } loadDemo(v); render(); toast(t('saved')); break;
    case 'demoOff': demoOff(); render(); toast(t('saved')); break;
    case 'wipe': {
      if (($('#delConf') || {}).value && $('#delConf').value.trim().toUpperCase() !== t('delWord').toUpperCase()) break;
      if (!arm('wipe')) break;
      const lang = P.lang, theme = P.theme, wasOn = Sync.isOn();
      const done = () => { P = Model.migrate(Object.assign(fresh(), { lang, theme })); recomputeStarts(); try { localStorage.removeItem(KEY); } catch (e) { } S.onb = true; S.mode = 'onb'; S.step = 'intro'; S.q = null; S.prop = null; S.replay = false; S.inviteCode = ''; S.partnerN = null; S.showRec = false; S.page = ''; S.delText = ''; S.od = { name: '', last: fromNum(T - 11), cycleLen: 28, periodLen: 5 }; persist(); render(); window.scrollTo(0, 0); toast(t('wiped')); };
      if (wasOn) Sync.wipeRemote().catch(() => { }).then(done); else done();
      break;
    }
    case 'syncEnable': {
      if (P.demo) { toast(t('syncDemo')); break; }
      toast('…');
      Sync.enable().then(() => { S.showRec = true; S.syncOk = true; render(); toast(t('connected')); refreshPartners(); }).catch(() => { toast(t('offline')); });
      break;
    }
    case 'syncNow': Sync.syncNow().then(() => { S.syncOk = true; render(); toast(t('syncOk')); }).catch(() => { S.syncOk = false; render(); toast(t('syncErr')); }); break;
    case 'recToggle': S.showRec = !S.showRec; render(); break;
    case 'recCopy': copyText(Sync.recoveryCode()).then(ok => ok && toast(t('recCopied'))); break;
    case 'inviteGen': Sync.createInvite().then(c => { S.inviteCode = c; render(); }).catch(() => toast(t('offline'))); break;
    case 'revoke': {
      if (!arm('revoke')) break;
      Sync.revokePartners().then(() => { S.partnerN = 0; S.inviteCode = ''; Sync.schedule(); render(); toast(t('revoked')); }).catch(() => toast(t('offline')));
      break;
    }
    case 'pRefresh': loadPartner(true); break;
    case 'pLeave': {
      if (!arm('pleave')) break;
      const sp = P.space, lang = P.lang;
      Sync.leave(sp).catch(() => { }).then(() => { P = Model.migrate(Object.assign(fresh(), { lang })); S.onb = true; S.mode = 'onb'; S.step = 'welcome'; S.pv = null; persist(); render(); });
      break;
    }
    case 'joinLink': S.mode = 'join'; render(); break;
    case 'restoreLink': S.mode = 'restore'; render(); break;
    case 'backLink': S.mode = 'onb'; render(); break;
    /* pin */
    case 'pin': if (S.pin.length < 4) { S.pin += v; if (S.pin.length === 4) { render(); pinDone(); } else render(); } break;
    case 'pinDel': S.pin = S.pin.slice(0, -1); render(); break;
    case 'pinCancel': S.pinMode = ''; S.pin = ''; S.pinMsg = ''; render(); break;
    case 'pinNew': S.pinMode = 'set1'; S.pin = ''; S.pinMsg = t('pinNewMsg'); render(); break;
    case 'pinChange': S.pinMode = 'verifyChange'; S.pin = ''; S.pinMsg = t('pinOld'); render(); break;
    case 'pinOff': S.pinMode = 'verifyOff'; S.pin = ''; S.pinMsg = t('pinOld'); render(); break;
    /* questionnaire */
    case 'qMulti': { const q = S.q, k = b.dataset.q; q[k] = q[k].includes(v) ? q[k].filter(x => x !== v) : q[k].concat(v); render(); break; }
    case 'qOne': { readQ(); const k = b.dataset.q; S.q[k] = S.q[k] === v && k !== 'pillScheme' ? '' : v; render(); break; }
    case 'qTrack': S.q.track = S.q.track.includes(v) ? S.q.track.filter(x => x !== v) : S.q.track.concat(v); render(); break;
    case 'qNext': readQ(); goStep(nextStep(S.step)); break;
    case 'qSkip': { const clr = { goals: () => { S.q.goals = []; }, reg: () => { S.q.regularity = ''; }, contra: () => { S.q.contra = ''; }, track: () => { S.q.track = null; }, detail: () => { S.q.detail = ''; }, share: () => { S.q.shareMode = ''; } }[S.step]; if (clr) clr(); goStep(nextStep(S.step)); break; }
    case 'qAllSkip': S.q = newQ(); S.q.goals = []; S.q.regularity = ''; S.q.contra = ''; goStep('overview'); break;
    case 'qBack': { readQ(); const i = STEPS.indexOf(S.step); goStep(STEPS[Math.max(S.replay && P.onboarded && i <= 1 ? 1 : 0, i - 1)]); break; }
    case 'pMod': S.prop.modules[v] = !S.prop.modules[v]; render(); break;
    case 'pShare': S.prop.share[v] = !S.prop.share[v]; render(); break;
    case 'pDetail': S.prop.modules = v === 'simple' ? Model.preset('simple') : v === 'all' ? Model.preset('all') : Model.suggest(Object.assign({}, S.q, { detail: 'standard', track: null })).modules; if (S.prop.hormonal) S.prop.modules.fertile = false; render(); break;
    case 'qConfirm': {
      readQ(); if (S.prop.pillPlan && !S.prop.pillPlan.packStart) S.prop.pillPlan.packStart = S.q.pillStart || P.starts[P.starts.length - 1] || TODAY;
      applyProposal(S.prop); changed({ meta: true }); S.step = 'backup'; render(); window.scrollTo(0, 0); break;
    }
    case 'qFinish': P.onboarded = true; S.onb = false; S.replay = false; S.tab = 'home'; S.page = ''; S.q = null; S.prop = null; changed({ meta: true }); render(); burst(); window.scrollTo(0, 0); break;
  }
});
document.addEventListener('change', e => {
  const id = e.target.id;
  if (id === 'setName') { P.name = e.target.value.trim(); changed({ meta: true }); toast(t('saved')); }
  else if (id === 'setLast' && e.target.value && e.target.value <= TODAY) { P.base = e.target.value; recomputeStarts(); changed({ meta: true }); render(); toast(t('saved')); }
  else if (id === 'packStart' && e.target.value) { P.pillPlan = Object.assign({ scheme: '21/7' }, P.pillPlan, { packStart: e.target.value }); changed({ meta: true }); render(); toast(t('saved')); }
  else if (id === 'impFile' && e.target.files && e.target.files[0]) { e.target.files[0].text().then(tx => { S.impText = tx; render(); }); }
});
document.addEventListener('input', e => {
  const id = e.target.id;
  if (id === 'impBox') S.impText = e.target.value;
  else if (id === 'q') { S.search = e.target.value; const r = $('#qres'); if (r) r.innerHTML = searchResultsHtml(); }
  else if (id === 'delConf') { S.delText = e.target.value; const bt = $('[data-act=wipe]'); if (bt) bt.disabled = e.target.value.trim().toUpperCase() !== t('delWord').toUpperCase(); }
  else if (e.target.dataset && e.target.dataset.f && S.sheet) S.touched[e.target.dataset.f] = true;
});
document.addEventListener('submit', e => {
  const id = e.target.id;
  if (id === 'onbForm') { e.preventDefault(); finishWelcome(); if (!S.q) S.q = newQ(); persist(); goStep('goals'); }
  else if (id === 'joinForm') {
    e.preventDefault(); const code = $('#fCode').value; toast('…');
    Sync.redeem(code).then(space => { P.role = 'partner'; P.space = space; P.onboarded = true; S.onb = false; persist(); loadPartner(); render(); toast(t('connected')); })
      .catch(err => toast(/invalid|expired|too many/i.test((err && err.message) || '') ? t('badInvite') : t('offline')));
  } else if (id === 'restoreForm') {
    e.preventDefault(); const code = $('#fCode').value;
    if (!Sync.validRecovery(code)) { toast(t('badRec')); return; }
    toast('…');
    Sync.restore(code).then(() => { Model.migrate(P); P.onboarded = true; P.role = 'owner'; S.onb = false; S.tab = 'home'; recomputeStarts(); persist(); render(); toast(t('restored')); })
      .catch(err => toast(/unknown|bad code|wrong/i.test((err && err.message) || '') ? t('badRec') : t('offline')));
  }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && S.sheet) { S.sheet = null; S.range = null; render(); } });

/* ---------- life cycle ---------- */
function resume() {
  if (refreshToday()) render();
  if (P.role === 'partner') { loadPartner(); return; }
  if (Sync.isOn()) Sync.syncNow().then(() => { S.syncOk = true; }).catch(() => { S.syncOk = false; });
  if (S.tab === 'us' && S.page === 'partner') refreshPartners();
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { S.hiddenAt = Date.now(); return; }
  if (P.lock && !S.locked && S.hiddenAt && Date.now() - S.hiddenAt > 60000) { S.locked = true; S.pin = ''; S.pinMsg = ''; render(); }
  resume();
});
window.addEventListener('online', resume);
setInterval(() => { if (document.visibilityState === 'visible' && !S.locked) resume(); }, 90000);

if (!P.onboarded && P.name) { S.od.name = P.name; S.od.last = P.base || S.od.last; S.od.cycleLen = P.cycleLen; S.od.periodLen = P.periodLen; }
if (P.onboarded && P.role === 'owner') recomputeStarts();
applyTheme(); render();
if (P.role === 'partner') loadPartner(); else if (Sync.isOn()) { Sync.markShared(); resume(); }
/* offline cache and update hint */
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(() => { });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) { S.update = true; if (!S.sheet && !typing()) render(); } });
}
