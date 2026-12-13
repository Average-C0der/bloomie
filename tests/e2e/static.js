/* tiny static server for the browser tests (no dependencies) */
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
module.exports = function serve(extra) {
  return http.createServer((q, r) => {
    let f = q.url.split('?')[0]; if (f === '/') f = '/index.html';
    if (extra && extra(q, r, f)) return;
    const fp = path.join(ROOT, decodeURIComponent(f));
    if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': TYPES[path.extname(fp)] || 'text/plain' }); r.end(fs.readFileSync(fp));
  });
};
