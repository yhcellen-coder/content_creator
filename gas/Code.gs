/*
 * 鼠牛虎兔龍蛇歡樂營報課系統 — Google Apps Script 接口
 * 規則都在 Core.gs，這裡只負責試算表、雲端硬碟、寄信、行事曆。
 * 第一次使用：在上方選 setup 後按「執行」。步驟見 README.md。
 */
var APP_NAME = '鼠牛虎兔龍蛇歡樂營報課系統';
var SHEETS = { courses: '課程', registrations: '報名', pushes: '手機通知' };
var DEFAULT_SITE = 'https://tcplaygroup.netlify.app/'; // 網址不同時，改「專案設定 → 指令碼屬性」的 SITE_URL
var TZ_NAME = 'Asia/Taipei';
var LIST_CACHE_KEY = 'list';
var LIST_CACHE_SECONDS = 45; // 預約發布最慢 60 秒內要出現
var MARK = '\u200B'; // 看不見的記號，讓 = + - @ ' 開頭的文字不會被當成公式
var READ_ACTIONS = ['mine', 'notice', 'adminData', 'uploadImage']; // 不寫試算表，不用排隊

// ---------- 安裝（可重複執行） ----------
function setup() {
  var props = PropertiesService.getScriptProperties();
  var owner = Session.getEffectiveUser().getEmail();
  if (owner) props.setProperty('OWNER_EMAIL', owner);

  var ss;
  if (props.getProperty('SPREADSHEET_ID')) {
    ss = SpreadsheetApp.openById(props.getProperty('SPREADSHEET_ID'));
  } else {
    ss = SpreadsheetApp.create(APP_NAME + '（資料，請勿刪除）');
    props.setProperty('SPREADSHEET_ID', ss.getId());
  }
  ss.setSpreadsheetTimeZone(TZ_NAME);
  Object.keys(SHEETS).forEach(function (t) { ensureSheet_(ss, t); });
  var blank = ss.getSheets().filter(function (s) {
    return s.getLastRow() === 0 && !Object.keys(SHEETS).some(function (t) { return SHEETS[t] === s.getName(); });
  });
  if (ss.getSheets().length > blank.length) blank.forEach(function (s) { ss.deleteSheet(s); });

  if (!props.getProperty('FOLDER_ID')) {
    var folder = Drive.Files.create({ name: APP_NAME + '（圖片）', mimeType: 'application/vnd.google-apps.folder' }, null, { fields: 'id' });
    props.setProperty('FOLDER_ID', folder.id);
  }
  if (props.getProperty('SITE_URL') === null) props.setProperty('SITE_URL', DEFAULT_SITE);

  // 推播金鑰只產生一次。換掉的話，所有人的手機通知都會失效
  if (!props.getProperty('PUSH_PUB') || !props.getProperty('PUSH_PRIV')) {
    var keys = PushSign.keypair(randomHex_() + randomHex_());
    props.setProperty('PUSH_PRIV', keys.priv);
    props.setProperty('PUSH_PUB', keys.pub);
  }

  ScriptApp.getProjectTriggers().forEach(function (x) {
    if (x.getHandlerFunction() === 'dailyReminder') ScriptApp.deleteTrigger(x);
  });
  ScriptApp.newTrigger('dailyReminder').timeBased().atHour(9).nearMinute(0).everyDays(1).inTimezone(TZ_NAME).create();

  CacheService.getScriptCache().remove(LIST_CACHE_KEY);
  console.log('安裝完成。管理員：' + owner + '\n資料試算表：' + ss.getUrl() +
    (props.getProperty('SITE_URL') ? '' : '\n還沒填 SITE_URL，請到「專案設定 → 指令碼屬性」填上網站網址。'));
}

// 每天早上 9 點左右由觸發器執行
function dailyReminder() {
  var lock = LockService.getScriptLock(), state = { lock: lock, held: lock.tryLock(30000) }, r;
  try {
    r = CoopCore.dailyReminder(makeEnv_(state)); // 每封信寄出時會先放開鎖，不擋其他人報名
    cleanCodes_();
  } finally {
    release_(state);
  }
  console.log('行前提醒：寄出 ' + r.sent.length + ' 封，失敗 ' + r.failed.length + ' 封\n' +
    '付款提醒：寄出 ' + r.payment.sent.length + ' 封，失敗 ' + r.payment.failed.length + ' 封');
}

// 清掉昨天以前「找回報名」的驗證碼紀錄，指令碼屬性才不會越積越多
function cleanCodes_() {
  var props = PropertiesService.getScriptProperties(), today = Utilities.formatDate(new Date(Date.now()), TZ_NAME, 'yyyy-MM-dd');
  props.getKeys().forEach(function (k) {
    if (k.indexOf('kv_find:') !== 0) return;
    var v = JSON.parse(props.getProperty(k) || '{}');
    if (v.day !== today) props.deleteProperty(k);
  });
}

// ---------- 網路入口 ----------
function doGet() {
  return json_({ ok: true, data: { service: APP_NAME } });
}

function doPost(e) {
  var out;
  try {
    var body = e && e.postData && e.postData.contents;
    if (!body || body.length > 4000000) out = { ok: false, error: '送出的資料格式不正確', code: 'invalid' };
    else {
      var req = null;
      try { req = JSON.parse(body); } catch (x) { /* 下面會回 invalid */ }
      out = route_(req);
    }
  } catch (err) {
    console.error(err && err.stack ? err.stack : String(err));
    out = { ok: false, error: '系統忙不過來，請稍後再試一次', code: 'server' };
  }
  return json_(out);
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function route_(req) {
  var action = req && req.action;
  if (action === 'list') return cachedList_(req);
  var known = CoopCore.PUBLIC_ACTIONS.concat(CoopCore.ADMIN_ACTIONS).indexOf(action) >= 0;
  if (!known || READ_ACTIONS.indexOf(action) >= 0) return CoopCore.handle(req, makeEnv_({ held: false }));

  var lock = LockService.getScriptLock(), state = { lock: lock, held: lock.tryLock(20000) };
  if (!state.held) return { ok: false, error: '現在很多人在使用，請過幾秒再試一次', code: 'busy' };
  try {
    return CoopCore.handle(req, makeEnv_(state));
  } finally {
    release_(state);
  }
}

// 先確定資料寫進試算表、清掉快取，才讓下一個人進來
function release_(state) {
  if (!state.held) return;
  try {
    SpreadsheetApp.flush();
    CacheService.getScriptCache().remove(LIST_CACHE_KEY);
  } finally {
    state.held = false;
    state.lock.releaseLock();
  }
}

function cachedList_(req) {
  var cache = CacheService.getScriptCache(), hit = null;
  try { hit = cache.get(LIST_CACHE_KEY); } catch (e) { /* 快取壞了就直接讀 */ }
  if (hit) return JSON.parse(hit);
  var out = CoopCore.handle({ action: 'list' }, makeEnv_({ held: false }));
  if (out.ok) {
    try { cache.put(LIST_CACHE_KEY, JSON.stringify(out), LIST_CACHE_SECONDS); } catch (e) { /* 太大就不快取 */ }
  }
  return out;
}

// ---------- 給核心用的環境 ----------
function makeEnv_(state) {
  var props = PropertiesService.getScriptProperties();
  var store = makeStore_(state, props);
  return {
    now: function () { return Date.now(); },
    id: function () { return randomHex_().slice(0, 48); },
    hash: sha256_,
    store: store,
    mail: {
      send: function (m) {
        MailApp.sendEmail({ to: m.to, subject: m.subject, body: m.text, htmlBody: m.html, name: m.name || APP_NAME });
      },
      remaining: function () { return MailApp.getRemainingDailyQuota(); }
    },
    calendar: makeCalendar_(),
    saveImage: saveImage_,
    push: makePush_(props),
    ownerEmail: function () { return props.getProperty('OWNER_EMAIL') || Session.getEffectiveUser().getEmail(); },
    siteUrl: props.getProperty('SITE_URL') || '',
    log: function (m) { console.error(m); },
    unlocked: function (fn) {
      if (!state.lock) return fn();
      release_(state);
      try { return fn(); } finally {
        store.reset(); // 放開期間別人可能改過資料，要重讀
        state.held = state.lock.tryLock(20000);
      }
    }
  };
}

function randomHex_() { return sha256_(Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid()); }
function shaBytes_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s), Utilities.Charset.UTF_8);
}
function sha256_(s) {
  return shaBytes_(s).map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

// ---------- 試算表 ----------
function ensureSheet_(ss, table) {
  var sh = ss.getSheetByName(SHEETS[table]) || ss.insertSheet(SHEETS[table]);
  var fields = CoopCore.FIELDS[table], width = sh.getLastColumn();
  var head = width ? sh.getRange(1, 1, 1, width).getValues()[0].map(String) : [];
  var missing = fields.filter(function (f) { return head.indexOf(f) < 0; });
  if (missing.length) {
    var need = head.length + missing.length;
    if (sh.getMaxColumns() < need) sh.insertColumnsAfter(sh.getMaxColumns(), need - sh.getMaxColumns());
    sh.getRange(1, head.length + 1, 1, missing.length).setNumberFormat('@').setValues([missing]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function encodeCell_(v) {
  var s = v === null || v === undefined ? '' : String(v);
  return /^[=+\-@'\u200B]/.test(s) ? MARK + s : s;
}
function decodeCell_(v, type) {
  var s;
  if (Object.prototype.toString.call(v) === '[object Date]') s = Utilities.formatDate(v, TZ_NAME, "yyyy-MM-dd'T'HH:mm:ssXXX");
  else s = String(v === null || v === undefined ? '' : v);
  if (s.charAt(0) === MARK) s = s.slice(1);
  if (type === 'int') return Number(s) || 0;
  if (type === 'bool') return s.toLowerCase() === 'true';
  return s;
}

function makeStore_(state, props) {
  var ss = null, mem = {};
  function load(table) {
    if (mem[table]) return mem[table];
    if (!ss) {
      var id = props.getProperty('SPREADSHEET_ID');
      if (!id) throw new Error('還沒執行 setup');
      ss = SpreadsheetApp.openById(id);
    }
    var sh = ss.getSheetByName(SHEETS[table]);
    if (!sh && table === 'pushes') { // 更新程式後還沒重跑 setup
      if (!state.held) return { rows: [], col: {} };
      sh = ensureSheet_(ss, table);
    }
    if (!sh) throw new Error('找不到工作表：' + SHEETS[table]);
    // 更新程式後多了新欄位：寫入時自動補上；只是讀取就先當空白。setup 也會補
    if (state.held) ensureSheet_(ss, table);
    var values = sh.getDataRange().getValues(), head = values[0].map(String), col = {};
    CoopCore.FIELDS[table].forEach(function (f) { col[f] = head.indexOf(f); });
    if (col.id < 0) throw new Error('工作表「' + SHEETS[table] + '」缺少 id 欄位');
    mem[table] = { sh: sh, head: head, col: col, rows: values.slice(1) };
    return mem[table];
  }
  function writable() { if (!state.held) throw new Error('沒有取得鎖，不寫入資料'); }
  function indexOf(m, id) {
    for (var i = 0; i < m.rows.length; i++) if (decodeCell_(m.rows[i][m.col.id]) === id) return i;
    return -1;
  }
  return {
    reset: function () { mem = {}; },
    all: function (table) {
      var m = load(table), fields = CoopCore.FIELDS[table], out = [];
      m.rows.forEach(function (row) {
        if (decodeCell_(row[m.col.id]) === '') return;
        var o = {};
        fields.forEach(function (f) { o[f] = decodeCell_(row[m.col[f]], CoopCore.TYPES[f]); });
        out.push(o);
      });
      return out;
    },
    put: function (table, obj) {
      writable();
      var m = load(table), i = indexOf(m, obj.id), isNew = i < 0;
      // 保留團長自己在右邊加的欄位
      var row = isNew ? m.head.map(function () { return ''; }) : m.rows[i].slice();
      CoopCore.FIELDS[table].forEach(function (f) { row[m.col[f]] = encodeCell_(obj[f]); });
      if (isNew) i = m.rows.length;
      var n = i + 2, max = m.sh.getMaxRows();
      if (n > max) m.sh.insertRowsAfter(max, Math.max(1, n - max));
      // 先設成純文字再寫，電話的 0 與日期才不會被改掉。只寫系統的欄位，相鄰的一次寫，跳過自訂欄
      var cols = CoopCore.FIELDS[table].map(function (f) { return m.col[f]; }).sort(function (a, b) { return a - b; });
      for (var a = 0, z; a < cols.length; a = z) {
        z = a + 1;
        while (z < cols.length && cols[z] === cols[z - 1] + 1) z++;
        m.sh.getRange(n, cols[a] + 1, 1, z - a).setNumberFormat('@').setValues([row.slice(cols[a], cols[a] + z - a)]);
      }
      m.rows[i] = row;
    },
    remove: function (table, id) {
      writable();
      var m = load(table), i = indexOf(m, id);
      if (i < 0) return;
      if (m.sh.getMaxRows() <= 2) m.sh.insertRowsAfter(m.sh.getMaxRows(), 10); // 試算表不允許刪掉最後一列
      m.sh.deleteRow(i + 2);
      m.rows.splice(i, 1);
    },
    // 設定與登入資料放在指令碼屬性，不會因為分享試算表而外流
    getKV: function (k) {
      var s = props.getProperty('kv_' + k);
      return s ? JSON.parse(s) : null;
    },
    setKV: function (k, v) { props.setProperty('kv_' + k, JSON.stringify(v)); }
  };
}

// ---------- 圖片 ----------
function saveImage_(dataUrl, name) {
  var m = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
  var blob = Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], name);
  var folder = PropertiesService.getScriptProperties().getProperty('FOLDER_ID');
  var file = Drive.Files.create({ name: name, mimeType: m[1], parents: folder ? [folder] : [] }, blob, { fields: 'id' });
  Drive.Permissions.create({ role: 'reader', type: 'anyone' }, file.id);
  return 'https://lh3.googleusercontent.com/d/' + file.id + '=w1600';
}

// ---------- 手機推播 ----------
function makePush_(props) {
  var pub = props.getProperty('PUSH_PUB') || '', priv = props.getProperty('PUSH_PRIV') || '', auths = {};
  function request(endpoint) {
    var o = PushSign.origin(endpoint);
    if (!auths[o]) { // 同一家推播主機共用一個簽章，人多也不會變慢
      var site = String(props.getProperty('SITE_URL') || '').trim();
      var sub = /^https:\/\//.test(site) ? site : 'mailto:' + props.getProperty('OWNER_EMAIL');
      auths[o] = PushSign.vapid(endpoint, { pub: pub, priv: priv }, sub, Date.now(), shaBytes_, randomHex_());
    }
    return {
      url: endpoint, method: 'post', payload: '', muteHttpExceptions: true, followRedirects: false,
      headers: { Authorization: auths[o], TTL: '86400', Urgency: 'high' }
    };
  }
  function result(res, endpoint) {
    var code = res.getResponseCode();
    if (code === 200 || code === 201 || code === 202) return 'ok';
    if (code === 404 || code === 410) return 'gone';
    console.error('推播被拒絕：' + PushSign.origin(endpoint) + ' ' + code);
    return 'fail';
  }
  function send(endpoint) {
    try {
      var q = request(endpoint);
      delete q.url;
      return result(UrlFetchApp.fetch(endpoint, q), endpoint);
    } catch (e) {
      console.error('推播連線失敗：' + PushSign.origin(endpoint)); // 不記完整網址，那等於這支手機的通行證
      return 'fail';
    }
  }
  return {
    publicKey: function () { return priv ? pub : ''; },
    send: send,
    sendMany: function (list) {
      if (!pub || !priv) return list.map(function () { return 'fail'; });
      var out = [];
      for (var i = 0; i < list.length; i += 50) {
        var part = list.slice(i, i + 50), res = null;
        try { res = UrlFetchApp.fetchAll(part.map(request)); } catch (e) { /* 其中一個連不上會整批失敗，改成一個一個送 */ }
        out = out.concat(res ? res.map(function (r, j) { return result(r, part[j]); }) : part.map(send));
      }
      return out;
    }
  };
}

// ---------- 行事曆 ----------
// 用 Calendar 進階服務而不是 CalendarApp：只有這裡能用 sendUpdates 指定要寄邀請給來賓。
function makeCalendar_() {
  var CAL = 'primary', NOTIFY = { sendUpdates: 'all' };
  function get(id) {
    if (!id) return null;
    try {
      var ev = Calendar.Events.get(CAL, id);
      return ev && ev.status !== 'cancelled' ? ev : null;
    } catch (e) {
      if (/not found|deleted|404|410/i.test(String(e && e.message))) return null;
      throw e;
    }
  }
  function need(c) {
    var ev = get(c.eventId);
    if (!ev) throw new Error('行事曆上找不到這堂課的活動');
    return ev;
  }
  function same(a, email) { return String(a.email || '').toLowerCase() === email; }
  return {
    upsert: function (c) {
      var res = {
        summary: c.title, location: c.place || '', description: c.summary || '',
        start: { dateTime: c.startAt, timeZone: TZ_NAME }, end: { dateTime: c.endAt, timeZone: TZ_NAME },
        guestsCanSeeOtherGuests: false, guestsCanInviteOthers: false, guestsCanModify: false,
        reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 1440 }, { method: 'popup', minutes: 120 }] }
      };
      if (get(c.eventId)) return Calendar.Events.patch(res, CAL, c.eventId, NOTIFY).id;
      return Calendar.Events.insert(res, CAL, NOTIFY).id;
    },
    addGuest: function (c, email) { this.addGuests(c, [email]); },
    addGuests: function (c, emails) {
      var list = need(c).attendees || [], before = list.length;
      emails.forEach(function (x) {
        if (!list.some(function (a) { return same(a, x); })) list.push({ email: x });
      });
      if (list.length > before) Calendar.Events.patch({ attendees: list }, CAL, c.eventId, NOTIFY);
    },
    removeGuest: function (c, email) {
      var ev = get(c.eventId);
      if (!ev) return;
      var list = ev.attendees || [], left = list.filter(function (a) { return !same(a, email); });
      if (left.length < list.length) Calendar.Events.patch({ attendees: left }, CAL, c.eventId, NOTIFY);
    },
    remove: function (c) {
      if (get(c.eventId)) Calendar.Events.remove(CAL, c.eventId, NOTIFY);
    }
  };
}
