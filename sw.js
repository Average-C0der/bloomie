/* Bloomie service worker: the app opens offline. index.html is fetched fresh when online; every script carries a ?v= stamp, so old and new files never mix. */
const CACHE = 'bloomie-b9ec071b';
const SHELL = ['./', 'index.html', 'style.css', 'config.js', 'sync.js', 'vendor/supabase.js', 'manifest.json', 'icon-180.png', 'icon-192.png', 'icon-512.png',
  'js/model.js', 'js/predict.js', 'js/backup.js', 'js/report.js', 'js/i18n.js', 'js/core.js', 'js/views-a.js', 'js/views-b.js', 'js/views-c.js', 'js/app.js'];

self.addEventListener('install', e => {
  /* cache the exact URLs index.html asks for (with their stamps) */
  e.waitUntil(
    fetch('index.html', { cache: 'no-store' }).then(r => r.text()).then(html => {
      const urls = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css)\?v=[^"]+)"/g)].map(m => m[1]);
      return caches.open(CACHE).then(c => c.addAll(SHELL.concat(urls)));
    }).catch(() => caches.open(CACHE).then(c => c.addAll(SHELL))).then(() => self.skipWaiting())
  );
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const fonts = url.host === 'fonts.googleapis.com' || url.host === 'fonts.gstatic.com';
  if (url.origin !== location.origin && !fonts) return;
  if (url.pathname.startsWith('/rest/') || url.pathname.startsWith('/auth/')) return; /* never cache API calls */
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put('index.html', copy)); return res; })
        .catch(() => caches.match('index.html'))
    );
    return;
  }
  /* stamped files never change, so the cache answers first; fonts and icons refresh in the background */
  e.respondWith(
    caches.match(req).then(hit => {
      const net = fetch(req).then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; }).catch(() => hit);
      return hit || net;
    })
  );
});
