/* 1. 讓網頁能裝到手機桌面：永遠先拿最新版，沒網路時才用上次存的畫面。報名資料（POST、其他網域）一律不快取。
   2. 手機通知：收到推播後，向後端要這支手機的最新一則文字再顯示。 */
self.window = self;
try { importScripts('config.js'); } catch (e) { /* 沒有設定檔就用預設文字 */ }
var CACHE = 'coop-shell-v2';
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(function (r) {
    if (r.ok && r.type === 'basic') { var copy = r.clone(); e.waitUntil(caches.open(CACHE).then(function (c) { return c.put(e.request, copy); })); }
    return r;
  }).catch(function () {
    return caches.match(e.request, { ignoreSearch: true }).then(function (hit) { return hit || Response.error(); });
  }));
});

var PLAIN = { title: '歡樂營有新消息', body: '點開看看' };
function notice() {
  var api = (self.COOP_CONFIG || {}).API_URL;
  if (!api) return Promise.resolve(PLAIN);
  var ask = self.registration.pushManager.getSubscription().then(function (s) {
    if (!s) return PLAIN;
    return fetch(api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'notice', endpoint: s.endpoint }) })
      .then(function (r) { return r.json(); }).then(function (j) { return j.ok && j.data && j.data.title ? j.data : PLAIN; });
  });
  /* 一定要在時限內顯示，問不到就用預設文字 */
  return Promise.race([ask, new Promise(function (ok) { setTimeout(function () { ok(PLAIN); }, 12000); })]).catch(function () { return PLAIN; });
}
self.addEventListener('push', function (e) {
  e.waitUntil(notice().then(function (n) {
    return self.registration.showNotification(n.title, { body: n.body, icon: 'icons/app-192.png', lang: 'zh-Hant-TW', tag: n.title + n.body, data: { url: /^admin\.html/.test(n.url || '') ? 'admin.html' : 'index.html#/mine' } });
  }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var path = (e.notification.data || {}).url || 'index.html#/mine', admin = /^admin/.test(path), to = new URL(path, self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    var c = list.filter(function (x) { return /admin(\.html)?([?#]|$)/.test(x.url) === admin; })[0];
    if (!c) return self.clients.openWindow(to);
    c.postMessage({ type: admin ? 'open-todo' : 'open-mine' });
    return c.focus();
  }));
});
