/* Service Worker — シワケ本体をキャッシュして、オフラインでも開けるようにする。
   通勤の地下鉄など電波のない場所で解くことが多いので、ここが効かないと困る。
   解いた記録は localStorage に入っているので、ここでは扱わない。

   スコープは /boki/ 。このフォルダに置いているので、隣のアプリには口を出さない。 */

var CACHE = 'shiwake-v1';

var ASSETS = [
  './',
  './index.html',
  './css/style.css',
  './js/ui.js',
  './js/bank.js',
  './js/store.js',
  './js/model.js',
  './js/drill.js',
  './js/today.js',
  './js/range.js',
  './js/record.js',
  './js/app.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        return k === CACHE ? null : caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

/* network-first: 更新を取りに行き、オフラインならキャッシュを返す。
   { cache: 'no-store' } を明示しないと、ブラウザの通常のHTTPキャッシュから返り、
   「ネットワーク優先」のつもりでも古い内容を掴み続けてしまう。
   2xx 以外は保存しない（cache.put は 404 も保存してしまい、正常なキャッシュを上書きするため）。 */
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request, { cache: 'no-store' }).then(function (res) {
      if (res.ok) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
      }
      return res;
    }).catch(function () {
      return caches.match(e.request).then(function (hit) {
        return hit || caches.match('./index.html');
      });
    })
  );
});
