/* 前後台共用的連線層。需先載入 config.js 與 core.js。 */
var API = (function () {
  'use strict';
  var cfg = window.COOP_CONFIG || {};
  // 免費方案的標誌固定在右下角，底部按鈕要讓出位置
  if (/\.netlify\.app$/.test(location.hostname)) document.documentElement.style.setProperty('--tag', '58px');
  var url = String(cfg.API_URL || '').trim();
  var api = { demo: !url, demoMails: [], call: call };

  function makeError(message, code) {
    var e = new Error(message);
    e.code = code;
    return e;
  }

  // ---------- 正式模式 ----------
  function post(action, payload) {
    var ctl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer, timeout = new Promise(function (_, reject) {
      timer = setTimeout(function () {
        reject(makeError('等太久沒有回應，請確認網路後重新整理看看結果', 'timeout'));
        if (ctl) ctl.abort();
      }, 30000);
    });
    var work = fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({}, payload, { action: action })),
      credentials: 'omit',
      signal: ctl ? ctl.signal : undefined
    }).then(function (res) {
      if (!res.ok) throw makeError('系統暫時連不上，請稍後再試', 'network');
      return res.text();
    }, function () {
      throw makeError('連不上網路，請檢查連線後再試一次', 'network');
    }).then(function (body) {
      var r;
      try { r = JSON.parse(body); } catch (e) { throw makeError('系統暫時沒有回應，請稍後再試', 'network'); }
      if (!r || !r.ok) throw makeError((r && r.error) || '系統忙不過來，請稍後再試一次', (r && r.code) || 'server');
      return r.data;
    });
    return Promise.race([work, timeout]).then(
      function (d) { clearTimeout(timer); return d; },
      function (e) { clearTimeout(timer); throw e; });
  }

  // 人數多時寄信或寄行事曆邀請很慢，分批送才不會超過 30 秒；畫面端不用知道
  var CHUNK = 10;
  function batched(action, payload) {
    var ids = payload.ids, out = { failed: [] }, warnings = [], done = 0;
    if (action !== 'setStatus') out.sent = [];
    function next() {
      var part = ids.slice(done, done + CHUNK);
      if (!part.length) {
        if (warnings.length) out.warning = warnings.join('；');
        return Promise.resolve(out);
      }
      return post(action, Object.assign({}, payload, { ids: part })).then(function (d) {
        out.failed = out.failed.concat(d.failed);
        if (d.sent) out.sent = out.sent.concat(d.sent);
        if (d.registrations) out.registrations = d.registrations;
        if (d.warning && warnings.indexOf(d.warning) < 0) warnings.push(d.warning);
        done += part.length;
        return next();
      }, function (e) {
        if (!done || e.code === 'auth') throw e;
        // 前面幾批已經完成：照實回報，只把沒確認的列為失敗
        var unsure = e.code === 'timeout' || e.code === 'network';
        ids.slice(done).forEach(function (id, i) {
          out.failed.push({
            id: id,
            reason: i < part.length && unsure ? '連線中斷，不確定有沒有完成，請重新整理確認' : '還沒處理到，請再試一次'
          });
        });
        if (warnings.length) out.warning = warnings.join('；');
        return out;
      });
    }
    return next();
  }

  function call(action, payload) {
    payload = payload || {};
    if (api.demo) return demoCall(action, payload);
    if (['sendPayment', 'remindPayment', 'setStatus'].indexOf(action) >= 0 && Array.isArray(payload.ids) && payload.ids.length > CHUNK) {
      return batched(action, payload);
    }
    return post(action, payload);
  }

  // ---------- 示範模式：資料暫存在這支瀏覽器一天，前台與後台看到同一份；存不了就只放記憶體 ----------
  var DEMO_KEY = 'coop-demo-v3'; // 示範資料的欄位有變就加一號
  try { ['coop-demo-v1', 'coop-demo-v2'].forEach(function (k) { localStorage.removeItem(k); }); } catch (e) { /* 沒有就算了 */ }
  function demoLoad() {
    try {
      var d = JSON.parse(localStorage.getItem(DEMO_KEY));
      return d && Date.now() - d.at < 86400000 ? d : null;
    } catch (e) { return null; }
  }
  function demoSave(tables, kv, at) {
    try { localStorage.setItem(DEMO_KEY, JSON.stringify({ at: at, tables: tables, kv: kv, mails: api.demoMails, owner: demoOwner })); } catch (e) { /* 空間不夠或被封鎖 */ }
  }
  api.resetDemo = function () {
    try { localStorage.removeItem(DEMO_KEY); } catch (e) { /* 沒有就算了 */ }
    env = null; api.demoMails.length = 0;
  };
  var env = null, demoOwner = 'demo@example.com'; // 示範模式填任何 Email 都能登入
  function demoCall(action, payload) {
    return new Promise(function (resolve, reject) {
      setTimeout(function () {
        try {
          env = demoEnv(env); // 每次重讀，前後台兩個分頁才會同步
          if (action === 'adminCode' && payload.email) demoOwner = String(payload.email);
          var req = JSON.parse(JSON.stringify(Object.assign({}, payload, { action: action })));
          var r = JSON.parse(JSON.stringify(CoopCore.handle(req, env)));
          env.save();
          if (r.ok) resolve(r.data); else reject(makeError(r.error, r.code));
        } catch (e) { reject(makeError('示範模式出了點問題，請重新整理', 'server')); }
      }, 250);
    });
  }

  function demoEnv(last) {
    var saved = demoLoad();
    if (!saved && last) return last;
    var tables = saved ? saved.tables : { courses: [], registrations: [] }, kv = saved ? saved.kv : {};
    var at = saved ? saved.at : Date.now();
    if (saved) { if (saved.owner) demoOwner = saved.owner; api.demoMails.length = 0; saved.mails.forEach(function (m) { api.demoMails.push(m); }); }
    function copy(x) { return x === undefined ? null : JSON.parse(JSON.stringify(x)); }
    function hex(n) {
      var a = new Uint8Array(n);
      if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(a);
      else for (var i = 0; i < n; i++) a[i] = Math.floor(Math.random() * 256);
      return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    }
    function demoHash(s) { // 只給示範模式用，不是安全雜湊；正式模式是 SHA-256
      var out = '';
      for (var k = 0; k < 4; k++) {
        var h = (2166136261 ^ (k * 16777619)) >>> 0;
        for (var i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
        out += ('0000000' + h.toString(16)).slice(-8);
      }
      return out;
    }
    var site = String(cfg.SITE_URL || '') || String(location.href).split(/[?#]/)[0].replace(/admin(\.html)?$/, '');
    var e = {
      demo: true,
      now: function () { return Date.now(); },
      id: function () { return hex(20); },
      hash: demoHash,
      code: function () { return '123456'; },
      store: {
        all: function (t) { return tables[t].map(copy); },
        put: function (t, row) {
          var i = tables[t].findIndex(function (x) { return x.id === row.id; });
          if (i < 0) tables[t].push(copy(row)); else tables[t][i] = copy(row);
        },
        remove: function (t, id) { tables[t] = tables[t].filter(function (x) { return x.id !== id; }); },
        getKV: function (k) { return copy(kv[k]); },
        setKV: function (k, v) { kv[k] = copy(v); }
      },
      mail: {
        send: function (m) { api.demoMails.push(Object.assign({ at: new Date().toISOString() }, m)); },
        remaining: function () { return Math.max(0, 100 - api.demoMails.length); }
      },
      calendar: {
        upsert: function (c) { return c.eventId || 'demo-event-' + c.id; },
        addGuest: function () {}, removeGuest: function () {}, remove: function () {}
      },
      saveImage: function (dataUrl) { return dataUrl; },
      ownerEmail: function () { return demoOwner; },
      siteUrl: site
    };
    e.save = function () { demoSave(tables, kv, at); };
    if (!saved) seed(tables, kv);
    return e;
  }

  // 示範照片為 CC0（Wikimedia Commons）；沒放照片的課，前台會用大字日期當主視覺
  function seed(tables, kv) {
    var U = CoopCore.util, DAY = 86400000, now = Date.now(), stamp = U.iso(now - 3 * DAY);
    function day(n) { return U.dateOf(now + n * DAY); }
    function course(id, title, summary, description, image, d, from, to, place, adultFee, childFee, capacity, cancel, more) {
      tables.courses.push(Object.assign({
        id: id, title: title, summary: summary, description: description, imageUrl: image,
        startAt: day(d) + 'T' + from + ':00+08:00', endAt: day(d) + 'T' + to + ':00+08:00', place: place,
        adultFee: adultFee, childFee: childFee, capacity: capacity, cancelBy: day(cancel), payBy: adultFee || childFee ? day(cancel) : '',
        status: 'published', publishAt: '', closed: false, eventId: '', createdAt: stamp, updatedAt: stamp
      }, more || {}));
    }
    function reg(id, courseId, name, adults, children, status, more) {
      var c = tables.courses.filter(function (x) { return x.id === courseId; })[0];
      tables.registrations.push(Object.assign({
        id: id, token: 'demo-token-' + id, courseId: courseId, name: name, phone: '090000000' + id.slice(-1),
        email: id + '@example.com', adults: adults, children: children, note: '',
        adultFee: c.adultFee, childFee: c.childFee, total: adults * c.adultFee + children * c.childFee,
        status: status, paid: false, notifiedAt: '', remindedAt: '', cancelAskedAt: '', cancelReason: '', createdAt: stamp, updatedAt: stamp
      }, more || {}));
    }
    course('demo1', '山坡上的一天', '沿著小路慢慢走，看苔蘚和石頭',
      '這是示範課程。\n\n早上在步道口集合，沿著小路走到平台。孩子們看苔蘚、摸石頭，中午一起野餐。\n\n請帶水壺、帽子、野餐墊，穿好走的鞋。',
      'demo/walk.jpg', 9, '09:30', '12:30', '示範步道口', 200, 350, 16, 5);
    course('demo2', '一起捏陶', '手心搓一搓，做一個自己的小碗',
      '這是示範課程。\n\n從揉土開始，做一個可以裝點心的小碗。作品燒好後，下次共學時帶回家。\n\n衣服可能會沾到陶土，請穿舊一點的。',
      '', 16, '14:00', '16:00', '示範陶藝教室', 100, 480, 12, 11);
    course('demo3', '窗邊讀繪本', '帶一本喜歡的書，輪流說故事',
      '這是示範課程。\n\n每家帶一本最近喜歡的繪本，輪流念給大家聽。點心一家一份，份量不用多。',
      'demo/books.jpg', 23, '10:00', '11:30', '示範共學教室', 0, 0, 0, 22);
    course('demo4', '揉麵團做麵包', '等麵團長大，也等麵包出爐',
      '這是示範課程。\n\n每個孩子揉一份自己的麵團，等發酵時一起玩遊戲，最後把熱熱的麵包帶回家。\n\n含麩質與奶蛋，對食物過敏請寫在備註。',
      '', 30, '09:30', '12:00', '示範烘焙教室', 150, 420, 4, 25);
    course('demo5', '溪邊觀察課', '看石頭底下住了誰',
      '這是示範課程，預約三天後才會出現在前台。',
      '', 44, '09:00', '12:00', '示範溪邊', 250, 400, 10, 38, { publishAt: day(3) + 'T20:00:00+08:00' });
    // demo1 剛好涵蓋：已付款、已通知未付款（可寄付款提醒）、已錄取未通知、待確認、不錄取、已付款想取消
    reg('demo-r1', 'demo1', '示範媽媽一', 1, 2, 'accepted', { notifiedAt: stamp, paid: true });
    reg('demo-r2', 'demo1', '示範媽媽二', 2, 1, 'accepted', { notifiedAt: stamp });
    reg('demo-r3', 'demo1', '示範媽媽三', 1, 1, 'pending', { note: '小孩對花生過敏（示範備註）' });
    reg('demo-r4', 'demo1', '示範爸爸四', 2, 2, 'accepted');
    reg('demo-r5', 'demo1', '示範媽媽五', 1, 1, 'declined');
    reg('demo-r6', 'demo2', '示範媽媽六', 1, 1, 'pending');
    reg('demo-r7', 'demo4', '示範媽媽七', 1, 3, 'accepted', { notifiedAt: stamp, paid: true });
    reg('demo-r9', 'demo1', '示範媽媽九', 1, 1, 'accepted', { notifiedAt: stamp, paid: true, cancelAskedAt: U.iso(now - 3600000), cancelReason: '那天臨時要回阿嬤家（示範原因）' });
    reg('demo-r8', 'demo2', '示範媽媽八', 1, 2, 'cancelled');
    kv.settings = {
      groupName: '鼠牛虎兔龍蛇歡樂營', organizerName: '示範團長', contact: 'LINE ID：demo-000（示範）',
      bankName: '示範銀行', bankCode: '000', bankAccount: '000-示範-000000', bankHolder: '示範戶名',
      linePayUrl: 'https://example.com/line-pay-demo', linePayQr: '', paymentNote: '這是示範資料，請不要真的付款。',
      adminEmails: 'demo@example.com'
    };
  }

  return api;
})();
