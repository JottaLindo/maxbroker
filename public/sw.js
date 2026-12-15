// MAX BROKER service worker: makes the app installable, shows push notifications,
// and keeps a copy of the app pages for when the connection drops. Prices and balances always come live.
const CACHE = 'mb-shell-v1';
const SHELL = ['/traderoom.html', '/index.html', '/assets/icon-192.png', '/assets/logo-icon.svg'];

self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// Pages: network first (so every deploy shows at once), cached copy only when offline.
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || r.mode !== 'navigate') return;
  e.respondWith(fetch(r).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(new URL(r.url).pathname, copy)); }
    return res;
  }).catch(() => caches.match(new URL(r.url).pathname).then(m => m || caches.match('/traderoom.html'))));
});

self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (_) { d = { title: 'MAX BROKER', body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'MAX BROKER', {
    body: d.body || '', icon: '/assets/icon-192.png', badge: '/assets/icon-badge-96.png',
    tag: d.tag, renotify: !!d.tag, data: { url: d.url || '/traderoom.html' }
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || '/traderoom.html', self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if (c.url.startsWith(self.location.origin)) { c.focus(); return c.navigate ? c.navigate(url) : null; }
    return self.clients.openWindow(url);
  }));
});
