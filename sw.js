const C = 'avino-v9';
const SB = { url: 'https://yrcfbswlwjgupshfnetk.supabase.co', key: 'sb_publishable_Vzm4nkM0lu_Gft23D1CnAw_LSqW9cPR' };
const ASSETS = ['./', 'index.html', 'assets/css/app.css', 'assets/js/data.js', 'assets/js/cloud.js', 'assets/js/push.js', 'assets/js/welcome.js', 'assets/js/app.js', 'assets/js/admin.js', 'manifest.webmanifest'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(res => {
    if (res.ok) { const cp = res.clone(); caches.open(C).then(c => c.put(e.request, cp)); }
    return res;
  }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
});

/* ---- push notifications ---- */
function parsePush(e) {
  try { return e.data ? e.data.json() : {}; }
  catch (err) { try { return { title: 'أفينو', body: e.data.text() }; } catch (e2) { return {}; } }
}
function logReceipt(d) {
  return fetch(SB.url + '/rest/v1/push_receipts', {
    method: 'POST',
    headers: { apikey: SB.key, Authorization: 'Bearer ' + SB.key, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify([{ title: (d.title || '').slice(0, 120), body: (d.body || '').slice(0, 300), tag: d.tag || '', kind: d.kind || '', order_id: d.order_id || '', sub_id: (d.sub_id || '').slice(0, 80) }])
  }).catch(() => { });
}
function tellClients(d) {
  return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => cs.forEach(c => {
    try { c.postMessage({ type: 'avino-push', title: d.title, body: d.body, tag: d.tag, url: d.url }); } catch (e) { }
  })).catch(() => { });
}
self.addEventListener('push', e => {
  const d = parsePush(e);
  const title = d.title || 'أفينو';
  const opts = {
    body: d.body || '', dir: 'rtl', lang: 'ar', icon: 'assets/icons/icon-192.png', badge: 'assets/icons/icon-192.png',
    tag: d.tag || undefined, renotify: !!d.tag, data: { url: d.url || './' }, vibrate: [90, 50, 90]
  };
  e.waitUntil((async () => {
    const side = [logReceipt(d), tellClients(d)];            // delivery record first: it must run even if the OS refuses to draw the notification
    try { await self.registration.showNotification(title, opts); } catch (err) { }
    await Promise.all(side);
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const target = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    for (const c of cs) { if ('focus' in c) { try { c.navigate(target); } catch (err) { } return c.focus(); } }
    return self.clients.openWindow(target);
  }));
});
