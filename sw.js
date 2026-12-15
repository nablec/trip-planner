// 离线缓存：联网时一律取最新文件（绕过浏览器缓存），断网时用上次缓存的版本。
// 天气数据由页面自己缓存在 localStorage。
const V = 'trip-v4';
const SHELL = ['./', 'index.html', 'js/app.js', 'js/rules.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'trips/index.json'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== 'trip-media').map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); } return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
