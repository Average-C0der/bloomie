/* Bloomie core: helpers, state, persistence, model access, data changes, demo data, backup, lock. No views here. */

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const pad = n => String(n).padStart(2, '0');
const isoOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const num = Predict.num;
const fromNum = Predict.iso;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const parts = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
let TODAY = isoOf(new Date()), T = num(TODAY);
function refreshToday() { const t0 = isoOf(new Date()); if (t0 !== TODAY) { TODAY = t0; T = num(TODAY); bump(); return true; } return false; }
const BUILD = (window.BLOOMIE_BUILD || 'dev');

/* ---------- state ---------- */
const KEY = 'bloomie-v2'; /* same key as the first versions: existing entries are migrated, never dropped */
const defaults = {
  lang: (navigator.language || 'de').toLowerCase().startsWith('de') ? 'de' : 'en', name: '', onboarded: false, demo: '', backup: '',
  cycleLen: 28, periodLen: 5, luteal: 14, base: '', starts: [], ends: {}, logs: {}, tomb: {}, metaTs: 0,
  share: Model.emptyShare(), role: 'owner', space: '',
  sync: { on: false, master: '', last: 0, dirty: { days: {}, meta: false, shared: false } }
};
function load() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
const plain = () => JSON.parse(JSON.stringify(defaults));
const fresh = () => Model.migrate(plain());
/* saved state is merged over the plain defaults and migrated once, so older saves are recognised as older */
let P = Model.migrate(Object.assign(plain(), load() || {}));
if (P.demo === true) P.demo = 'regular'; else if (P.demo === false) P.demo = '';
function persist() { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) { } }
const S = {
  tab: 'home', page: '', calY: new Date().getFullYear(), calM: new Date().getMonth(), sel: TODAY, sheet: null, draft: null, touched: {}, range: null,
  onb: !P.onboarded, step: (!P.onboarded && !P.name) ? 'intro' : 'welcome', q: null, replay: false, mode: 'onb', usTab: 'mine', armed: null, impText: '', inviteCode: '', partnerN: null,
  showRec: false, syncOk: null, pv: null, locked: !!P.lock, update: false, search: '', filt: [], od: { name: '', last: fromNum(T - 11), cycleLen: 28, periodLen: 5 }, pin: '', pinNew: null, pinMsg: ''
};
let REV = 0;
const bump = () => { REV++; };
const t = (k, v = {}) => { let s = (L[P.lang] && L[P.lang][k]) ?? L.de[k] ?? k; for (const x in v) s = s.replaceAll('{' + x + '}', v[x]); return s; };
const loc = () => P.lang === 'de' ? 'de-DE' : 'en-US';
const fmtLong = i => parts(i).toLocaleDateString(loc(), { weekday: 'long', day: 'numeric', month: 'long' });
const fmtShort = i => parts(i).toLocaleDateString(loc(), { day: 'numeric', month: 'short' });
const fmtFull = i => parts(i).toLocaleDateString(loc(), { day: 'numeric', month: 'long', year: 'numeric' });
const fmtTime = ts => new Date(ts).toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' });
const dispName = () => P.name || t('fallbackName');
const mod = id => !!P.modules[id];
const hormonal = () => !!(P.profile && P.profile.hormonal);

/* ---------- constants ---------- */
const MOODS = [['happy', '😊'], ['calm', '😌'], ['energy', '⚡'], ['tired', '😴'], ['sad', '🌧️'], ['irritated', '🔥']];
const SYMS = ['cramps', 'headache', 'bloating', 'cravings', 'tender', 'acne', 'backache', 'nausea', 'spotting', 'dizzy', 'diarrhea', 'constipation'];
const FLOWS = ['none', 'light', 'medium', 'heavy'];
const LH = ['neg', 'pos', 'peak'];
const CM = [1, 2, 3, 4, 5];
const SEX = ['prot', 'unprot'];
const PHASES = ['menstrual', 'follicular', 'fertile', 'luteal'];

/* ---------- the forecast ---------- */
function getModel() {
  if (getModel.c && getModel.rev === REV && getModel.day === TODAY) return getModel.c;
  if (!P.starts.length) P.starts = [P.base || TODAY];
  const hz = hormonal();
  const m = Predict.build({
    starts: P.starts, ends: P.ends, logs: P.logs, today: TODAY, hormonal: hz, pillPlan: P.pillPlan, fertileOn: mod('fertile') && !hz,
    settings: { cycleLen: P.cycleLen, periodLen: P.periodLen, luteal: P.luteal, outlier: P.outlier, decisions: P.decisions }
  });
  getModel.c = m; getModel.rev = REV; getModel.day = TODAY;
  return m;
}
const flowOn = id => { const g = P.logs[id]; return !!(g && g.flow && g.flow !== 'none'); };
const whenText = n => n <= 0 ? t('today') : n === 1 ? t('tomorrow') : t('inDays', { n });
function rangeText(a, b) { return a === b ? fmtShort(fromNum(a)) : `${fmtShort(fromNum(a))} – ${fmtShort(fromNum(b))}`; }

/* every cycle starts on a flow day whose previous day has no flow; starts less than 8 days apart merge */
function recomputeStarts() {
  const days = Object.keys(P.logs).filter(flowOn).sort();
  let st = days.filter(d => !flowOn(fromNum(num(d) - 1)));
  if (P.base) st.push(P.base);
  st = [...new Set(st)].sort();
  const out = []; st.forEach(s => { if (!out.length || num(s) - num(out[out.length - 1]) >= 8) out.push(s); });
  if (out.length) P.starts = out; else if (!P.starts.length) P.starts = [P.base || TODAY];
  Object.keys(P.ends).forEach(k => { if (!P.starts.includes(k)) delete P.ends[k]; });
  Object.keys(P.decisions).forEach(k => { if (!P.starts.includes(k)) delete P.decisions[k]; });
  bump();
}

/* ---------- logging data ---------- */
function isEmptyVal(v) { return v == null || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length); }
function cleanLog(id) {
  const g = P.logs[id]; if (!g) return;
  Object.keys(g).forEach(k => { if (k === 'ts') return; if (isEmptyVal(g[k]) || (k === 'flow' && g[k] === 'none')) delete g[k]; });
  if (!Object.keys(g).filter(k => k !== 'ts').length) delete P.logs[id];
}
function setFlow(id, flow) {
  const lg = P.logs[id] || (P.logs[id] = {});
  if (flow && flow !== 'none') {
    lg.flow = flow;
    if (P.base && P.base !== id && !flowOn(P.base) && Math.abs(num(id) - num(P.base)) < 8) P.base = '';
  } else delete lg.flow;
  recomputeStarts();
}
/* tell the sync which days and settings changed */
function changed(o = {}) {
  const now = Date.now();
  bump();
  (o.days || []).forEach(id => { if (P.logs[id]) { P.logs[id].ts = now; delete P.tomb[id]; } else P.tomb[id] = now; if (!P.demo) Sync.markDay(id); });
  if (o.meta) { P.metaTs = now; if (!P.demo) Sync.markMeta(); } else if (o.shared && !P.demo) Sync.markShared();
  persist();
}
/* write the sheet draft into one day */
const DRAFT_FIELDS = ['flow', 'pain', 'mood', 'sym', 'sleep', 'sleepq', 'sex', 'weight', 'bbt', 'bbtx', 'lh', 'cm', 'pill', 'meds', 'tags', 'cv', 'note'];
const FIELD_MODULE = {};
Object.keys(Model.FIELDS).forEach(id => Model.FIELDS[id].forEach(f => { FIELD_MODULE[f] = id; }));
function writeDay(id, dr, only) {
  const lg = P.logs[id] || (P.logs[id] = {});
  DRAFT_FIELDS.forEach(f => {
    if (only && !only[f]) return;
    const m = FIELD_MODULE[f];
    if (m && m !== 'flow' && !mod(m)) return; /* hidden modules keep their data untouched */
    if (f === 'flow') return;
    const v = dr[f];
    if (isEmptyVal(v) || (f === 'bbtx' && !v)) delete lg[f]; else lg[f] = Array.isArray(v) ? v.slice() : (typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v);
  });
  if (!only || only.flow) setFlow(id, dr.flow); /* with the flow module off the sheet offers a plain period-day switch */
  cleanLog(id);
}

/* ---------- onboarding ---------- */
function finishWelcome() {
  readOnb(); const d = S.od;
  P.name = d.name.trim(); P.cycleLen = d.cycleLen; P.periodLen = d.periodLen;
  if (!S.replay) {
    const L0 = d.last > TODAY ? TODAY : d.last;
    P.base = L0; P.starts = [L0]; P.logs = {}; P.ends = {}; P.tomb = {}; P.demo = ''; P.backup = '';
    recomputeStarts();
  }
}
function readOnb() { const n = $('#fName'), d = $('#fDate'); if (n) S.od.name = n.value; if (d && d.value) S.od.last = d.value; }
function applyProposal(p) {
  P.modules = Object.assign({}, p.modules); P.detail = Model.detailOf(P.modules); P.share = Object.assign(Model.emptyShare(), p.share);
  P.outlier = Object.assign({}, p.outlier); P.profile = Object.assign({}, P.profile, { hormonal: !!p.hormonal, done: true });
  if (p.pillPlan) P.pillPlan = p.pillPlan;
  if (p.hormonal) P.modules.fertile = false;
  P.profile.goals = (S.q && S.q.goals) || P.profile.goals; P.profile.regularity = (S.q && S.q.regularity) || ''; P.profile.contra = (S.q && S.q.contra) || ''; P.profile.shareMode = (S.q && S.q.shareMode) || '';
  P.onboarded = true; bump();
}

/* ---------- modes ---------- */
function setDetail(mode) {
  if (mode === 'simple') { if (P.detail !== 'simple') P.modulesSaved = Object.assign({}, P.modules); P.modules = Model.preset('simple'); }
  else if (mode === 'all') { if (P.detail === 'simple' && P.modulesSaved) delete P.modulesSaved; P.modules = Model.preset('all'); }
  else { P.modules = P.modulesSaved ? Object.assign({}, P.modulesSaved) : Model.preset('standard'); if (P.modulesSaved && Model.detailOf(P.modules) === 'simple') P.modules = Model.preset('standard'); delete P.modulesSaved; }
  if (hormonal()) { P.modules.fertile = false; }
  P.detail = Model.detailOf(P.modules); changed({ meta: true });
}
function setPreset(name) { P.modules = Model.preset(name); if (hormonal()) P.modules.fertile = false; P.detail = Model.detailOf(P.modules); delete P.modulesSaved; changed({ meta: true }); }
function setModule(id, on) { P.modules[id] = on; P.detail = Model.detailOf(P.modules); if (id === 'fertile' && on && hormonal()) P.modules.fertile = false; changed({ meta: true }); }

/* ---------- partner snapshot ---------- */
function snapshot() {
  const m = getModel(), e = m.est, p = m.pill;
  const next = p ? p.bleed : e.next;
  return Model.snapshot({
    share: P.share, modules: P.modules, name: P.name || t('fallbackName'), today: TODAY, hormonal: hormonal(),
    phase: p ? (p.inBreak ? 'break' : 'pill') : e.phase, next: fromNum(p ? p.bleed.likely : next.n), nextEarly: fromNum(p ? p.bleed.early : next.early), nextLate: fromNum(p ? p.bleed.late : next.late),
    lateDays: e.lateDays, fertile: e.fertile ? { from: fromNum(e.fertile.from), to: fromNum(e.fertile.to) } : null, log: P.logs[TODAY] || {}
  });
}

/* ---------- demo data (never mixed with real entries) ---------- */
const DEMO_KEYS = ['base', 'ends', 'logs', 'tomb', 'starts', 'modules', 'detail', 'outlier', 'decisions', 'pillPlan', 'profile', 'metaTs'];
function loadDemo(kind) {
  const keep = {}; DEMO_KEYS.forEach(k => { keep[k] = JSON.parse(JSON.stringify(P[k] === undefined ? null : P[k])); });
  P.backup = JSON.stringify(keep);
  const gaps = { regular: [28, 29, 27, 28, 29, 28], irregular: [24, 41, 31, 52, 27, 90, 33], pill: [28, 28, 28, 28, 28] }[kind] || [28, 28, 28];
  const last = fromNum(T - 9); let n = num(last); const starts = [last];
  gaps.forEach(g => { n -= g; starts.unshift(fromNum(n)); });
  const logs = {}, add = (d, o) => { logs[d] = Object.assign(logs[d] || {}, o); };
  const fl = ['medium', 'heavy', 'medium', 'light', 'light'];
  starts.forEach((s, i) => {
    const sn = num(s), nextN = i < starts.length - 1 ? num(starts[i + 1]) : sn + 28, len = nextN - sn;
    for (let k = 0; k < 5; k++) add(fromNum(sn + k), { flow: fl[k] });
    add(s, { sym: ['cramps'], pain: 6, mood: 'tired' }); add(fromNum(sn + 1), { sym: ['cramps', 'backache'], pain: 4 });
    for (let k = 1; k <= 4; k++) { const d = nextN - k; if (d <= T && i < starts.length - 1) add(fromNum(d), { mood: 'irritated', sym: ['cravings', 'bloating'], sleep: 6 + (k % 2) }); }
    if (kind !== 'pill' && i >= starts.length - 3) {
      const ovOff = len - 15, cur = i === starts.length - 1;
      for (let d = 0; d < (cur ? T - sn + 1 : len); d++) {
        if (sn + d > T) break;
        const jitter = ((d * 37) % 11) / 100 - 0.05;
        add(fromNum(sn + d), { bbt: Math.round((d <= ovOff ? 36.25 + jitter : 36.62 + jitter) * 100) / 100 });
        if (d >= ovOff - 4 && d <= ovOff + 1) add(fromNum(sn + d), { cm: [3, 4, 5, 5, 4, 2][d - (ovOff - 4)] });
        if (d === ovOff - 1) add(fromNum(sn + d), { lh: 'pos' }); else if (d === ovOff - 3 || d === ovOff - 2) add(fromNum(sn + d), { lh: 'neg' });
      }
    }
  });
  if (kind === 'pill') {
    starts.forEach(s => { const ps = num(s) - 22; for (let k = 0; k < 21; k++) { const d = ps + k; if (d <= T) add(fromNum(d), { pill: 'taken' }); } });
    for (let k = 0; k < 21; k++) { const d = num(last) + 6 + k; if (d <= T) add(fromNum(d), { pill: 'taken' }); }
  }
  add(fromNum(num(last) + 2), { note: P.lang === 'de' ? 'Heißer Tee und früh ins Bett.' : 'Hot tea and an early night.', tags: [P.lang === 'de' ? 'Ruhetag' : 'rest day'] });
  P.logs = logs; P.tomb = {}; P.ends = {}; P.base = ''; P.starts = []; P.decisions = {};
  P.modules = Model.preset('all'); P.detail = 'all'; if (kind !== 'pill') P.modules.pill = false;
  P.profile = Object.assign({}, P.profile, { hormonal: kind === 'pill' });
  P.pillPlan = kind === 'pill' ? { scheme: '21/7', packStart: fromNum(num(last) - 22) } : null;
  if (kind === 'pill') P.modules.fertile = false;
  P.demo = kind; recomputeStarts(); persist();
}
function demoOff() {
  let b = null; try { b = JSON.parse(P.backup || 'null'); } catch (e) { }
  if (b) DEMO_KEYS.forEach(k => { if (b[k] !== null) P[k] = b[k]; });
  else { P.logs = {}; P.ends = {}; P.starts = [P.base || TODAY]; }
  P.demo = ''; P.backup = ''; P.sync.dirty = { days: {}, meta: false, shared: true };
  recomputeStarts(); persist();
}

/* ---------- export / import ---------- */
function exportObject() {
  const data = {}; Model.META_KEYS.forEach(k => { data[k] = P[k]; });
  data.logs = P.logs; data.tomb = P.tomb;
  return { app: 'bloomie', v: 3, exported: new Date().toISOString(), data };
}
const exportData = () => JSON.stringify(exportObject());
/* returns the number of days imported */
function importObject(o) {
  if (!o || o.app !== 'bloomie' || !o.data || typeof o.data.logs !== 'object' || o.data.logs === null) throw new Error('bad backup');
  const d = o.data, set = (k, v) => { if (v !== undefined && v !== null) P[k] = v; };
  P.name = String(d.name || '').slice(0, 24);
  P.cycleLen = Math.min(40, Math.max(21, +d.cycleLen || 28)); P.periodLen = Math.min(10, Math.max(2, +d.periodLen || 5));
  P.base = /^\d{4}-\d{2}-\d{2}$/.test(d.base || '') ? d.base : '';
  P.ends = (d.ends && typeof d.ends === 'object') ? d.ends : {};
  P.logs = d.logs; P.tomb = (d.tomb && typeof d.tomb === 'object') ? d.tomb : {};
  ['luteal', 'share', 'modules', 'detail', 'profile', 'outlier', 'decisions', 'pillPlan', 'customTrackers', 'tagList', 'medList'].forEach(k => set(k, d[k]));
  Model.migrate(P);
  const now = Date.now(); Object.values(P.logs).forEach(g => { g.ts = now; }); P.metaTs = now;
  P.starts = []; P.demo = ''; P.backup = ''; recomputeStarts();
  if (hormonal()) P.modules.fertile = false;
  persist(); if (Sync.isOn()) Sync.markEverything();
  return Object.keys(P.logs).length;
}
function importDays(days) { /* from CSV: adds to what is there, newer text never overwrites existing fields */
  const now = Date.now(); let n = 0;
  Object.keys(days).forEach(d => { const cur = P.logs[d] || (P.logs[d] = {}); Object.keys(days[d]).forEach(k => { if (isEmptyVal(cur[k])) { cur[k] = days[d][k]; } }); cur.ts = now; n++; });
  recomputeStarts(); persist(); if (Sync.isOn()) Sync.markEverything();
  return n;
}
async function shareOrDownload(name, mime, content, isText) {
  const blob = new Blob([content], { type: mime });
  try {
    const file = new File([blob], name, { type: mime });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return 'shared'; }
  } catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; }
  try {
    const u = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
    return 'downloaded';
  } catch (e) { return 'failed'; }
}
async function copyText(s) { try { await navigator.clipboard.writeText(s); return true; } catch (e) { return false; } }

/* ---------- lock ---------- */
const te = new TextEncoder();
const hex = u8 => Array.from(u8, b => b.toString(16).padStart(2, '0')).join('');
async function pinHash(pin, salt) {
  const base = await crypto.subtle.importKey('raw', te.encode(pin), 'PBKDF2', false, ['deriveBits']);
  return hex(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: te.encode(salt), iterations: 100000 }, base, 256)));
}
async function setPin(pin) { const salt = hex(crypto.getRandomValues(new Uint8Array(8))); P.lock = { salt, hash: await pinHash(pin, salt), len: pin.length }; persist(); }
async function checkPin(pin) { return !!P.lock && (await pinHash(pin, P.lock.salt)) === P.lock.hash; }

/* ---------- theme ---------- */
function applyTheme() {
  const r = document.documentElement; r.dataset.theme = P.theme || 'auto'; r.lang = P.lang;
  const dark = P.theme === 'dark' || (P.theme !== 'light' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = dark ? '#2B1322' : '#FFD3E5';
}

/* ---------- moon (cosmetic) ---------- */
function moon(iso) {
  const d = parts(iso), days = (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 12) - Date.UTC(2000, 0, 6, 18, 14)) / 864e5;
  const ph = ((days % 29.530588) + 29.530588) % 29.530588 / 29.530588;
  const i = Math.floor(ph * 8 + 0.5) % 8;
  return { emoji: ['🌑', '🌒', '🌓', '🌔', '🌕', '🌖', '🌗', '🌘'][i], key: ['new', 'waxc', 'fq', 'waxg', 'full', 'wang', 'lq', 'wanc'][i] };
}

/* ---------- cycle history helpers ---------- */
function periodLenOf(start) {
  const ce = Predict.closedEnd({ ends: P.ends, logs: P.logs, T }, start);
  return ce === null ? null : ce - num(start) + 1;
}
function searchDays() {
  const q = S.search.trim().toLowerCase(), f = S.filt, out = [];
  Object.keys(P.logs).sort().reverse().forEach(d => {
    const g = P.logs[d]; if (!Model.hasVisibleData(g, P.modules)) return;
    const hay = [g.note || '', (g.tags || []).join(' '), (g.sym || []).map(s => t('s_' + s)).join(' '), (g.meds || []).join(' '), g.mood ? t('m_' + g.mood) : ''].join(' ').toLowerCase();
    if (q && !hay.includes(q)) return;
    if (f.length && !f.every(k => { const [a, b] = [k.slice(0, k.indexOf(':')), k.slice(k.indexOf(':') + 1)]; return a === 'sym' ? (g.sym || []).includes(b) : a === 'tag' ? (g.tags || []).includes(b) : a === 'mood' ? g.mood === b : false; })) return;
    out.push(d);
  });
  return out;
}
