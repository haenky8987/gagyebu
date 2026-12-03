/* 오프라인에서도 앱 화면이 열리도록 앱 파일을 캐시합니다 (데이터는 앱이 따로 저장) */
var CACHE = 'woorijip-v7';
var FILES = ['./', 'index.html', 'style.css?v=7', 'app.js?v=7', 'life.js?v=7', 'parser.js?v=7', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/apple-touch-icon.png'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // 서버·환율 요청은 건드리지 않음
  // 네트워크 우선(브라우저 캐시도 매번 확인) → 실패 시 캐시. 새 버전을 올리면 다음에 열 때 바로 반영
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(function (res) {
    var copy = res.clone();
    caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
    return res;
  }).catch(function () { return caches.match(e.request).then(function (r) { return r || caches.match('index.html'); }); }));
});
