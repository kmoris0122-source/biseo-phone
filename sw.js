// 비서 서비스 워커: 화면 파일 저장(오프라인), 푸시 받기, 알림 누르면 그 화면으로
const V = 'bp-v15';
const SHELL = ['./', './index.html', './skin.js?v=1', './util.js?v=2', './views.js?v=4', './app.css?v=4', './motion.js?v=3', './touch.js?v=1', './icons.js?v=1', './manifest.webmanifest', './icon-192.png?v=1', './icon-180.png?v=1'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // 서버 호출은 그대로
  // 화면 파일: 네트워크 먼저, 안 되면 저장본
  e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); caches.open(V).then((x) => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: false }).then((r) => r || caches.match('./index.html'))));
});
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch { d = { title: '비서', body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || '비서', { body: d.body || '', icon: 'icon-192.png?v=1', badge: 'icon-192.png?v=1', tag: d.kind === '브리핑' ? 'brief' : 'a' + (d.id || Date.now()), data: { view: d.view || '', link: d.link || '' } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const { view, link } = e.notification.data || {};
  e.waitUntil((async () => {
    if (link) return self.clients.openWindow(link);
    const url = new URL('./' + (view ? '?v=' + view : ''), self.registration.scope).href;
    const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of cs) { if ('focus' in c) { c.postMessage({ view }); return c.focus(); } }
    return self.clients.openWindow(url);
  })());
});
