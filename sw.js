// 离线缓存：应用外壳先用缓存、后台更新，行程数据 network-first。天气由页面自己缓存。
const V = 'trip-v1';
const SHELL = ['./', 'index.html', 'js/app.js', 'js/rules.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'trips/index.json'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || e.request.method !== 'GET') return;
  const netFirst = u.pathname.includes('/trips/');
  e.respondWith(netFirst
    ? fetch(e.request).then(r => { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request))
    : caches.match(e.request).then(m => {
        const net = fetch(e.request).then(r => { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); return r; });
        return m || net; // 先用缓存秒开，后台更新，下次打开就是新版
      }));
});
