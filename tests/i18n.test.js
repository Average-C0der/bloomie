const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..');
const L = new Function(fs.readFileSync(path.join(root, 'js/i18n.js'), 'utf8') + '; return L;')();
const Model = require('../js/model.js');
const src = fs.readdirSync(path.join(root, 'js')).filter(f => f.endsWith('.js') && f !== 'i18n.js').map(f => fs.readFileSync(path.join(root, 'js', f), 'utf8')).join('\n');

test('German and English have the same keys', () => {
  const a = Object.keys(L.de).sort(), b = Object.keys(L.en).sort();
  assert.deepEqual(a.filter(k => !b.includes(k)), [], 'missing in en');
  assert.deepEqual(b.filter(k => !a.includes(k)), [], 'missing in de');
});
test('every literal t("key") used in the code exists', () => {
  const used = new Set([...src.matchAll(/\bt\(\s*'([A-Za-z0-9_\/]+)'/g)].map(m => m[1]));
  const missing = [...used].filter(k => !k.endsWith('_') && !(k in L.de));
  assert.deepEqual(missing, []);
});
test('every dynamic key family is complete', () => {
  const need = {
    s_: ['cramps', 'headache', 'bloating', 'cravings', 'tender', 'acne', 'backache', 'nausea', 'spotting', 'dizzy', 'diarrhea', 'constipation'],
    m_: ['happy', 'calm', 'energy', 'tired', 'sad', 'irritated'], fl_: ['none', 'light', 'medium', 'heavy'], ph_: ['menstrual', 'follicular', 'fertile', 'luteal', 'pill', 'break'],
    tip_: ['menstrual', 'follicular', 'fertile', 'luteal', 'pill', 'break'], exp_: ['menstrual', 'follicular', 'fertile', 'luteal', 'pill', 'break'], pt_: ['menstrual', 'follicular', 'fertile', 'luteal', 'pill', 'break'],
    phs_: ['menstrual', 'follicular', 'fertile', 'luteal'], mod_: Model.IDS, moddesc_: Model.IDS, dt_: ['simple', 'standard', 'all'], dtd_: ['simple', 'standard', 'all'], pre_: ['pill', 'ttc', 'symptoms'],
    ct_: ['bool', 'scale', 'number'], reg_: ['regular', 'irregular', 'unknown'], regd_: ['regular', 'irregular', 'unknown'], g_: ['period', 'symptoms', 'cycle', 'ttc', 'pill'], gd_: ['period', 'symptoms', 'cycle', 'ttc', 'pill'],
    c_: ['none', 'pill', 'hormonal', 'barrier'], cd_: ['none', 'pill', 'hormonal', 'barrier'], sm_: ['none', 'period', 'select'], smd_: ['none', 'period', 'select'], sch_: ['21/7', '24/4', 'cont'],
    th_: ['auto', 'light', 'dark'], lh_: ['neg', 'pos', 'peak'], cm_: [1, 2, 3, 4, 5], sex_: ['prot', 'unprot'], pill_: ['taken', 'skipped'], moon_: ['new', 'waxc', 'fq', 'waxg', 'full', 'wang', 'lq', 'wanc'],
    ovFrom_: ['bbt', 'lh', 'cm'], d_ov_: ['bbt', 'lh', 'cm'], sh_: Model.SHARE_KEYS, pg_: ['partner', 'modules', 'cycle', 'privacy', 'backup', 'about'], pgd_: ['partner', 'modules', 'cycle', 'privacy', 'backup', 'about'],
    q_: ['goals', 'reg', 'contra', 'track', 'detail', 'share'], 
  };
  const miss = [];
  Object.entries(need).forEach(([p, ks]) => ks.forEach(k => ['de', 'en'].forEach(l => { if (!((p + k) in L[l])) miss.push(l + ':' + p + k); })));
  ['q_goals_s', 'q_reg_s', 'q_contra_s', 'q_track_s', 'q_detail_s', 'q_share_s'].forEach(k => ['de', 'en'].forEach(l => { if (!(k in L[l])) miss.push(l + ':' + k); }));
  ['join', 'rest'].forEach(k => ['T', 'S', 'PH'].forEach(x => ['de', 'en'].forEach(l => { if (!((k + x) in L[l])) miss.push(l + ':' + k + x); })));
  assert.deepEqual(miss, []);
});
test('every data-act the views emit is handled in app.js', () => {
  const views = fs.readdirSync(path.join(root, 'js')).filter(f => f.startsWith('views')).map(f => fs.readFileSync(path.join(root, 'js', f), 'utf8')).join('\n');
  const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8');
  const acts = new Set([...views.matchAll(/data-act="([A-Za-z]+)"/g)].map(m => m[1]));
  [...views.matchAll(/(?:switchRow|opt)\(\s*'([A-Za-z]+)'/g)].forEach(m => acts.add(m[1]));
  [...views.matchAll(/act\s*[=:]\s*'([A-Za-z]+)'/g)].forEach(m => acts.add(m[1]));
  const handled = new Set([...app.matchAll(/case '([A-Za-z]+)'/g)].map(m => m[1]));
  const missing = [...acts].filter(a => !handled.has(a));
  assert.deepEqual(missing, []);
});
