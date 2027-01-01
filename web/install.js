/* 放到手機桌面。
   <div data-install-box hidden>      放 iPhone、Android 兩顆按鈕
   <button data-install hidden>       單顆按鈕，自動看是哪種手機（也可寫 data-install="ios" / "android"）
   Android：瀏覽器給安裝權限時，按一下就跳出安裝視窗；iPhone 不開放網頁代按，播教學。
   LINE：先一鍵換到手機的瀏覽器，換過去後自動接著教。 */
var Install = (function () {
  'use strict';
  var KEY = 'coop.install.seen', memory = false, ready = null, ua = navigator.userAgent;
  var standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  var framed = true; try { framed = self !== top; } catch (e) { /* 在別人的框裡 */ }
  var ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), android = /Android/i.test(ua);
  var line = /\bLine\//i.test(ua) && !framed, otherApp = /FBAN|FBAV|Instagram|Threads|Barcelona/i.test(ua) || (/\bLine\//i.test(ua) && framed);
  var params = new URLSearchParams(location.search), asked = params.get('install') === '1';
  if (!framed && /^https?:$/.test(location.protocol) && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {});
  if (asked && !line) { // 從 LINE 換過來的，記下來後把網址清乾淨
    params.delete('install'); params.delete('openExternalBrowser');
    var q = params.toString(); history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash);
  }
  function seen() { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return memory; } }
  function remember() { memory = true; try { localStorage.setItem(KEY, '1'); } catch (e) { /* 存不了就這次有效 */ } }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; }
  function dialog(title, text, main) {
    var d = el('dialog', 'install'), h = el('h2', '', title), later = el('button', 'btn quiet', '略過');
    h.id = 'installTitle'; d.setAttribute('aria-labelledby', h.id); later.type = 'button';
    later.onclick = function () { d.close(); };
    if (window.Zoo) d.appendChild(Zoo.troupe());
    [h, el('p', '', text), main, later].forEach(function (n) { d.appendChild(n); });
    d.addEventListener('close', function () { remember(); d.remove(); });
    document.body.appendChild(d); d.showModal(); return d;
  }
  function leaveLine() { // LINE 看到 openExternalBrowser=1 會改用手機的瀏覽器打開
    var u = new URL(location.href); u.searchParams.set('install', '1'); u.searchParams.set('openExternalBrowser', '1');
    var a = el('a', 'btn', '用瀏覽器打開'); a.href = u.href;
    dialog('先用瀏覽器打開', 'LINE 裡面不能直接放到桌面。換過去後，會接著教你下一步。', a);
  }
  function fire() { var p = ready; ready = null; p.prompt(); remember(); }
  function teach(device) { if (window.Tutorial) Tutorial.open('install', { device: device, onDone: remember }); }
  function start(device) {
    if (line) return leaveLine();
    if (otherApp) return teach('inapp');
    if (device !== 'ios' && ready) return fire();
    teach(device || (ios ? 'ios' : android ? 'android' : 'desktop'));
  }
  function paint() {
    var hide = standalone || !window.Tutorial;
    [].forEach.call(document.querySelectorAll('[data-install]'), function (b) { b.hidden = hide; });
    [].forEach.call(document.querySelectorAll('[data-install-box]'), function (box) {
      box.hidden = hide; if (hide || box.firstChild) return;
      box.appendChild(el('h2', '', '放到手機桌面'));
      box.appendChild(el('p', '', '像 App 一樣點開，還能收手機通知。'));
      (android ? ['android', 'ios'] : ['ios', 'android']).forEach(function (k, i) {
        var mine = i === 0 && (ios || android), b = el('button', mine || !(ios || android) ? 'btn' : 'btn quiet', k === 'ios' ? '加到 iPhone 桌面' : '加到 Android 桌面');
        b.type = 'button'; b.setAttribute('data-install', k); box.appendChild(b);
      });
    });
  }
  addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); ready = e; });
  addEventListener('appinstalled', function () { standalone = true; remember(); paint(); });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-install]');
    if (b) start(/^(ios|android)$/.test(b.getAttribute('data-install')) ? b.getAttribute('data-install') : '');
  });
  paint();
  return {
    /* 第一次進來自動跳；從通知信的連結進來要先看到付款，不擋 */
    welcome: function () {
      if (standalone || !(ios || android) || (seen() && !asked) || /^#\/(r\/|mine)/.test(location.hash)) return;
      setTimeout(function () {
        if (document.querySelector('dialog[open]') || (seen() && !asked)) return;
        if (!line && ready) { // Android 可以一鍵安裝
          var go = el('button', 'btn', '加到 Android 桌面'), d; go.type = 'button'; go.onclick = function () { fire(); d.close(); };
          d = dialog('放到手機桌面', '按一下就好，之後像 App 一樣點開。', go);
        } else start('');
      }, android ? 2000 : 900);
    }
  };
})();
