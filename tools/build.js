/* Stamps every script and style URL with a hash of the code, so a new index.html never meets old scripts.
   Run before committing: node tools/build.js */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '..');
const files = ['style.css', 'config.js', 'sync.js', ...fs.readdirSync(path.join(root, 'js')).filter(f => f.endsWith('.js')).sort().map(f => 'js/' + f)];
const h = crypto.createHash('sha1');
files.forEach(f => h.update(fs.readFileSync(path.join(root, f))));
const stamp = h.digest('hex').slice(0, 8);
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
html = html.replace(/\?v=[A-Za-z0-9_]+/g, '?v=' + stamp).replace(/window\.BLOOMIE_BUILD='[^']*'/, `window.BLOOMIE_BUILD='${stamp}'`);
fs.writeFileSync(path.join(root, 'index.html'), html);
let sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
sw = sw.replace(/const CACHE = '[^']*';/, `const CACHE = 'bloomie-${stamp}';`);
fs.writeFileSync(path.join(root, 'sw.js'), sw);
console.log('build', stamp);
