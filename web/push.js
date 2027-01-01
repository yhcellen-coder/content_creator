/* 開啟手機通知。Push.state() 決定畫面要放什麼；Push.enable(items 或 fn) 要在點按當下呼叫；fn(endpoint) 負責把這支手機登記到後端。 */
var Push = (function () {
  'use strict';
  var key = '', on = false, ua = navigator.userAgent;
  var ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  var inApp = /Line\/|FBAN|FBAV|Instagram/i.test(ua);
  var standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  var can = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  function bytes(s) {
    var b = atob((s + '==='.slice((s.length + 3) % 4)).replace(/-/g, '+').replace(/_/g, '/')), a = new Uint8Array(b.length);
    for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
    return a;
  }
  function sub() { return navigator.serviceWorker.ready.then(function (r) { return r.pushManager.getSubscription(); }); }
  function save(to, ep) { return typeof to === 'function' ? to(ep) : API.call('subscribe', { items: to, endpoint: ep }); }
  return {
    setKey: function (k) {
      key = k || '';
      if (!key || !can || Notification.permission !== 'granted') return Promise.resolve(false);
      return sub().then(function (s) { on = !!s; return on; }, function () { return false; });
    },
    state: function () {
      if (!key) return 'none';
      if (!can) return inApp ? 'browser' : ios && !standalone ? 'install' : 'none';
      if (Notification.permission === 'denied') return 'denied';
      return on ? 'on' : 'off';
    },
    enable: function (items) {
      return Notification.requestPermission().then(function (p) {
        if (p !== 'granted') throw new Error(p === 'denied' ? '手機擋住了通知。請到手機「設定」裡打開這個網站的通知。' : '還沒有開啟，需要時再按一次就好。');
        return navigator.serviceWorker.ready;
      }).then(function (r) {
        return r.pushManager.getSubscription().then(function (s) {
          return s || r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
        });
      }).then(function (s) { return save(items, s.endpoint); }).then(function (d) { on = true; return d; });
    },
    /* 已經開過通知的手機，新報名的課要一起登記 */
    sync: function (items) {
      if (!on || (typeof items !== 'function' && !items.length)) return Promise.resolve();
      return sub().then(function (s) { return s && save(items, s.endpoint); }).catch(function () {});
    }
  };
})();
