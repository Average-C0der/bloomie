/* Bloomie model: modules, presets, migration, questionnaire suggestion, partner snapshot, CSV.
   Pure code, no DOM. Runs in the browser (global Model) and in Node (tests). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Model = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const SCHEMA = 2;

  /* Every feature is a module with its own switch. `ui` marks the ones that have a screen. */
  const MODULES = [
    { id: 'flow', group: 'track' }, { id: 'symptoms', group: 'track' }, { id: 'pain', group: 'track' },
    { id: 'mood', group: 'track' }, { id: 'sleep', group: 'track' }, { id: 'sex', group: 'track' },
    { id: 'weight', group: 'track' }, { id: 'meds', group: 'track' }, { id: 'notes', group: 'track' }, { id: 'custom', group: 'track' },
    { id: 'bbt', group: 'cycle' }, { id: 'lh', group: 'cycle' }, { id: 'cm', group: 'cycle' }, { id: 'pill', group: 'cycle' },
    { id: 'fertile', group: 'view' }, { id: 'insights', group: 'view' }, { id: 'phases', group: 'view' }, { id: 'moon', group: 'view' }
  ];
  const IDS = MODULES.map(m => m.id);
  const PRESETS = {
    simple: [],
    standard: ['flow', 'symptoms', 'mood', 'notes', 'phases', 'insights'],
    all: IDS.slice(),
    pill: ['flow', 'symptoms', 'mood', 'notes', 'pill', 'phases'],
    ttc: ['flow', 'symptoms', 'mood', 'notes', 'fertile', 'bbt', 'lh', 'cm', 'sex', 'phases', 'insights'],
    symptoms: ['flow', 'symptoms', 'pain', 'mood', 'sleep', 'notes', 'phases', 'insights']
  };
  /* fields of a day entry that belong to a module (a switched-off module hides them but keeps the data) */
  const FIELDS = {
    flow: ['flow'], symptoms: ['sym'], pain: ['pain'], mood: ['mood'], sleep: ['sleep', 'sleepq'], sex: ['sex'],
    weight: ['weight'], meds: ['meds'], notes: ['note', 'tags'], custom: ['cv'], bbt: ['bbt', 'bbtx'], lh: ['lh'], cm: ['cm'], pill: ['pill']
  };
  /* what a partner may be shown at all. Everything else (notes, sex, weight, meds, bbt, cm, custom) is never shareable. */
  const SHARE_KEYS = ['period', 'fertile', 'mood', 'sym', 'pain', 'sleep', 'lh', 'pill'];
  const SHARE_MODULE = { period: null, fertile: 'fertile', mood: 'mood', sym: 'symptoms', pain: 'pain', sleep: 'sleep', lh: 'lh', pill: 'pill' };
  /* settings that travel through the encrypted sync (everything else stays on the device) */
  const META_KEYS = ['name', 'cycleLen', 'periodLen', 'luteal', 'base', 'ends', 'share', 'modules', 'detail', 'profile', 'outlier', 'decisions', 'pillPlan', 'customTrackers', 'tagList', 'medList'];

  const modulesFrom = list => { const o = {}; IDS.forEach(id => { o[id] = list.indexOf(id) >= 0; }); return o; };
  const preset = name => modulesFrom(PRESETS[name] || PRESETS.standard);
  const emptyShare = () => ({ period: false, fertile: false, mood: false, sym: false, pain: false, sleep: false, lh: false, pill: false });
  function detailOf(mods) {
    const on = IDS.filter(id => mods[id]).length;
    return on === 0 ? 'simple' : on === IDS.length ? 'all' : 'standard';
  }

  /* bring any older state to the current schema; never removes entries. Safe to run twice. */
  function migrate(P) {
    if (!P || typeof P !== 'object') return P;
    const old = !P.schema || P.schema < SCHEMA;
    if (!P.modules || typeof P.modules !== 'object') {
      /* existing users keep everything they already saw: standard plus the fertile window */
      P.modules = modulesFrom(PRESETS.standard.concat(old && P.onboarded ? ['fertile'] : []));
    }
    IDS.forEach(id => { if (typeof P.modules[id] !== 'boolean') P.modules[id] = false; });
    if (!P.detail) P.detail = detailOf(P.modules);
    if (!P.profile || typeof P.profile !== 'object') P.profile = { goals: [], regularity: '', contra: '', hormonal: false, shareMode: '', done: false };
    if (!P.outlier || typeof P.outlier !== 'object') P.outlier = { on: true, min: 18, max: 60 };
    if (!P.decisions || typeof P.decisions !== 'object') P.decisions = {};
    if (!P.luteal) P.luteal = 14;
    if (!('pillPlan' in P)) P.pillPlan = null;
    ['customTrackers', 'tagList', 'medList'].forEach(k => { if (!Array.isArray(P[k])) P[k] = []; });
    /* light is the default; dark or automatic only when she picked it herself */
    if (!P.theme || (P.theme === 'auto' && !P.themeSet)) P.theme = 'light';
    if (!('lastBackup' in P)) P.lastBackup = 0;
    if (!('backupSnooze' in P)) P.backupSnooze = 0;
    if (!('lock' in P)) P.lock = null;
    if (!P.metaExtra || typeof P.metaExtra !== 'object') P.metaExtra = {};
    if (!P.share || typeof P.share !== 'object') P.share = emptyShare();
    SHARE_KEYS.forEach(k => { if (typeof P.share[k] !== 'boolean') P.share[k] = false; });
    if (!P.logs) P.logs = {};
    if (!P.tomb) P.tomb = {};
    if (!P.ends) P.ends = {};
    if (!Array.isArray(P.starts)) P.starts = [];
    P.schema = SCHEMA;
    return P;
  }

  /* questionnaire answers -> proposal the user can change freely */
  function suggest(a) {
    a = a || {};
    const goals = a.goals || [], g = new Set(goals);
    const mod = new Set(['flow']);
    if (g.has('symptoms')) ['symptoms', 'pain', 'mood', 'sleep', 'notes', 'insights', 'phases'].forEach(x => mod.add(x));
    if (g.has('cycle')) ['fertile', 'phases', 'insights', 'notes'].forEach(x => mod.add(x));
    if (g.has('ttc')) ['fertile', 'bbt', 'lh', 'cm', 'sex', 'symptoms', 'mood', 'notes', 'phases', 'insights'].forEach(x => mod.add(x));
    if (g.has('pill')) ['pill', 'symptoms', 'mood', 'notes'].forEach(x => mod.add(x));
    if (!goals.length || (goals.length === 1 && g.has('period'))) ['symptoms', 'mood', 'notes', 'phases'].forEach(x => mod.add(x));
    const contra = a.contra || '';
    const hormonal = contra === 'pill' || contra === 'hormonal';
    if (contra === 'pill') mod.add('pill');
    if (hormonal) { mod.delete('fertile'); mod.delete('bbt'); mod.delete('lh'); mod.delete('cm'); }
    let modules = Array.isArray(a.track) ? modulesFrom(a.track) : modulesFrom([...mod]);
    const detail = a.detail || 'standard';
    if (detail === 'simple') modules = modulesFrom([]);
    else if (detail === 'all') modules = modulesFrom(IDS);
    const share = emptyShare();
    if (a.shareMode === 'period') share.period = true;
    else if (a.shareMode === 'select') { share.period = true; share.mood = true; }
    const outlier = a.regularity === 'irregular' ? { on: true, min: 15, max: 90 } : { on: true, min: 18, max: 60 };
    const pillPlan = contra === 'pill' ? { scheme: a.pillScheme || '21/7', packStart: a.pillStart || '' } : null;
    return { modules, detail: detailOf(modules) === 'standard' ? 'standard' : detail === 'simple' ? 'simple' : detail === 'all' ? 'all' : 'standard', share, outlier, hormonal, pillPlan, regularity: a.regularity || '' };
  }

  /* what the partner receives. Only active modules, only categories she switched on. */
  function snapshot(c) {
    const sh = c.share || {}, m = c.modules || {}, lg = c.log || {};
    const active = k => !!sh[k] && (k === 'period' || !!m[SHARE_MODULE[k]]);
    if (!SHARE_KEYS.some(active)) return null;
    const o = { v: 2, name: c.name || '', day: c.today };
    if (active('period')) { o.phase = c.phase; o.next = c.next; o.late = c.hormonal ? 0 : (c.lateDays || 0); if (c.nextEarly) { o.range = [c.nextEarly, c.nextLate]; } }
    if (active('fertile') && c.fertile && !c.hormonal) o.fertile = { from: c.fertile.from, to: c.fertile.to };
    if (active('mood')) o.mood = lg.mood || '';
    if (active('sym')) o.sym = lg.sym || [];
    if (active('pain')) o.pain = lg.pain == null ? '' : lg.pain;
    if (active('sleep')) o.sleep = lg.sleep == null ? '' : lg.sleep;
    if (active('lh')) o.lh = lg.lh || '';
    if (active('pill')) o.pill = lg.pill || '';
    return o;
  }

  /* ---------- CSV ---------- */
  const csvCell = v => { const s = v == null ? '' : String(v); return /[",;\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const CSV_HEAD = ['date', 'flow', 'pain', 'mood', 'symptoms', 'sleep_hours', 'sleep_quality', 'sex', 'bbt', 'bbt_disturbed', 'lh_test', 'cervical_mucus', 'pill', 'meds', 'weight', 'tags', 'note'];
  function toCSV(logs, opts) {
    opts = opts || {};
    const rows = [CSV_HEAD.join(',')];
    Object.keys(logs).sort().forEach(d => {
      const g = logs[d];
      rows.push([d, g.flow || '', g.pain == null ? '' : g.pain, g.mood || '', (g.sym || []).join('|'), g.sleep == null ? '' : g.sleep, g.sleepq || '', g.sex || '',
        g.bbt == null ? '' : g.bbt, g.bbtx ? 1 : '', g.lh || '', g.cm || '', g.pill || '', (g.meds || []).join('|'), g.weight == null ? '' : g.weight,
        (g.tags || []).join('|'), opts.notes === false ? '' : (g.note || '')].map(csvCell).join(','));
    });
    return rows.join('\n') + '\n';
  }
  function parseCSV(text) {
    text = String(text || ''); if (text.charCodeAt(0) === 65279) text = text.slice(1);
    const first = text.split(/\r?\n/)[0] || '';
    const cand = [',', ';', '\t'].map(d => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0];
    const delim = cand[1] > 1 ? cand[0] : ',';
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true;
      else if (ch === delim) { row.push(cur); cur = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some(c => c.trim() !== '')) rows.push(row); row = []; }
      else cur += ch;
    }
    row.push(cur); if (row.some(c => c.trim() !== '')) rows.push(row);
    return rows;
  }
  const pad2 = n => String(n).padStart(2, '0');
  function parseDate(s) {
    s = String(s || '').trim().replace(/T.*$/, '').replace(/\s.*$/, '');
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/); if (m) return ok(+m[1], +m[2], +m[3]);
    m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/); if (m) return ok(+m[3], +m[2], +m[1]);
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); if (m) { const a = +m[1], b = +m[2]; return a > 12 ? ok(+m[3], b, a) : ok(+m[3], a, b); }
    return null;
    function ok(y, mo, d) { return mo >= 1 && mo <= 12 && d >= 1 && d <= 31 && y > 1990 ? y + '-' + pad2(mo) + '-' + pad2(d) : null; }
  }
  const SYM_MAP = {
    cramps: /cramp|krämpf|kraempf/i, headache: /head|kopf/i, bloating: /bloat|blähb|blaehb/i, cravings: /crav|heißhunger|heisshunger/i,
    tender: /tender|brust/i, acne: /acne|akne|haut|breakout/i, backache: /back|rücken|ruecken/i, nausea: /nause|übel|uebel/i
  };
  function importCSV(text, o) {
    o = o || {};
    const rows = parseCSV(text), out = { days: {}, count: 0, skipped: 0, kind: 'days' };
    if (!rows.length) return out;
    const head = rows[0].map(h => h.trim().toLowerCase());
    const hasHead = head.some(h => /[a-zäöü]/.test(h)) && !parseDate(rows[0][0]);
    const body = hasHead ? rows.slice(1) : rows;
    const col = re => hasHead ? head.findIndex(h => re.test(h)) : -1;
    let ci = col(/date|datum|^day$|^tag$|zeit/);
    if (ci < 0) { ci = 0; for (let c = 0; c < (rows[0].length || 1); c++) { const hits = body.filter(r => parseDate(r[c])).length; if (hits > body.length / 2) { ci = c; break; } } }
    const cFlow = col(/flow|bleed|period|menstr|blutung|periode/), cPain = col(/pain|schmerz/), cNote = col(/note|notiz|comment|kommentar/), cSym = col(/symptom/), cMood = col(/mood|stimmung/);
    const none = /^(0|no|none|false|nein|keine?|-|)$/i;
    body.forEach(r => {
      const d = parseDate(r[ci]); if (!d) { out.skipped++; return; }
      const g = out.days[d] || (out.days[d] = {});
      if (cFlow >= 0) {
        const v = String(r[cFlow] || '').trim();
        if (!none.test(v)) g.flow = /heavy|stark|^3|^4/i.test(v) ? 'heavy' : /light|leicht|spot|^1$/i.test(v) ? 'light' : 'medium';
      } else if (!hasHead || (head.length === 1)) { g.flow = 'medium'; out.kind = 'starts'; }
      if (cPain >= 0 && r[cPain] !== '' && !isNaN(+r[cPain])) g.pain = Math.max(0, Math.min(10, Math.round(+r[cPain])));
      if (cNote >= 0 && r[cNote] && r[cNote].trim()) g.note = r[cNote].trim().slice(0, 400);
      if (cMood >= 0 && r[cMood] && r[cMood].trim()) g.note = ((g.note ? g.note + '\n' : '') + 'Mood: ' + r[cMood].trim()).slice(0, 400);
      if (cSym >= 0 && r[cSym]) {
        const sym = [], tags = [];
        r[cSym].split(/[|;,]/).map(x => x.trim()).filter(Boolean).forEach(x => { const k = Object.keys(SYM_MAP).find(key => SYM_MAP[key].test(x)); if (k) { if (sym.indexOf(k) < 0) sym.push(k); } else tags.push(x.slice(0, 24)); });
        if (sym.length) g.sym = sym; if (tags.length) g.tags = tags;
      }
      if (!Object.keys(g).length) delete out.days[d];
    });
    /* a plain list of period start dates: give each start a few flow days */
    if (out.kind === 'starts') {
      const len = o.periodLen || 5, starts = Object.keys(out.days).sort(), days = {};
      starts.forEach(s => { const [y, m, d] = s.split('-').map(Number); for (let k = 0; k < len; k++) { const dt = new Date(Date.UTC(y, m - 1, d + k)); days[dt.getUTCFullYear() + '-' + pad2(dt.getUTCMonth() + 1) + '-' + pad2(dt.getUTCDate())] = { flow: k < 2 ? 'medium' : 'light' }; } });
      out.days = days;
    }
    out.count = Object.keys(out.days).length;
    return out;
  }

  /* is this field of an entry shown with the current modules? (the period itself is always shown) */
  function visible(mods, field) {
    for (const id of Object.keys(FIELDS)) if (FIELDS[id].indexOf(field) >= 0) return id === 'flow' ? true : !!mods[id];
    return true;
  }
  function hasVisibleData(log, mods) {
    if (!log) return false;
    return Object.keys(FIELDS).some(id => (mods[id] || id === 'flow') && FIELDS[id].some(f => { const v = log[f]; return v != null && v !== '' && !(Array.isArray(v) && !v.length) && !(f === 'flow' && v === 'none') && !(typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length); }));
  }

  return { SCHEMA, MODULES, IDS, PRESETS, FIELDS, SHARE_KEYS, SHARE_MODULE, META_KEYS, preset, modulesFrom, emptyShare, detailOf, migrate, suggest, snapshot, toCSV, parseCSV, importCSV, parseDate, visible, hasVisibleData };
});
