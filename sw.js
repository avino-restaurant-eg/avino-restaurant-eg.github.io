const C = 'avino-v3';
const ASSETS = ['./', 'index.html', 'assets/css/app.css', 'assets/js/data.js', 'assets/js/app.js', 'assets/js/admin.js', 'manifest.webmanifest'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => {
    if (res.ok && (u.pathname.endsWith('.js') || u.pathname.endsWith('.css') || u.pathname.endsWith('.jpg') || u.pathname.endsWith('.png'))) {
      const cp = res.clone(); caches.open(C).then(c => c.put(e.request, cp));
    }
    return res;
  }).catch(() => caches.match('index.html'))));
});
