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

/*
 * 鼠牛虎兔龍蛇歡樂營報課系統 — 核心邏輯（唯一一份）
 * 純函式：沒有瀏覽器、也沒有 Apps Script 相依。gas/Core.gs 是這個檔案的逐字複本。
 *
 * CoopCore.handle(req, env) 的 env 見 SPEC.md。另外有四個「可有可無」的掛勾：
 *   env.log(msg)              記錄寄信、行事曆或程式錯誤
 *   env.unlocked(fn)          暫時放開鎖執行 fn（寄信很慢，不該讓其他人排隊）
 *   env.calendar.addGuests()  一次加多位來賓
 *   env.code()                指定驗證碼；env.demo 放寬圖片網址。這兩個只給示範模式用
 *   env.push                  手機推播 { publicKey(), send(endpoint), sendMany(endpoints)（可省略） }；沒有就全部略過
 * env.hash 必須回傳十六進位字串。
 */
var CoopCore = (function () {
  'use strict';

  var HOUR = 3600000, DAY = 24 * HOUR, TZ = 8 * HOUR;
  var CODE_TTL = 10 * 60000, CODE_GAP = 60000, CODE_TRIES = 5, CODE_PER_DAY = 20, FIND_PER_DAY = 5;
  var SESSION_TTL = 30 * DAY;
  var WEEK = '日一二三四五六';

  var COURSE_FIELDS = ['id', 'title', 'summary', 'description', 'imageUrl', 'startAt', 'endAt', 'place',
    'adultFee', 'childFee', 'capacity', 'cancelBy', 'payBy', 'status', 'publishAt', 'closed', 'eventId', 'createdAt', 'updatedAt'];
  var REG_FIELDS = ['id', 'token', 'courseId', 'name', 'phone', 'email', 'adults', 'children', 'note',
    'adultFee', 'childFee', 'total', 'status', 'paid', 'notifiedAt', 'remindedAt', 'cancelAskedAt', 'cancelReason', 'createdAt', 'updatedAt'];
  var PUSH_FIELDS = ['id', 'regId', 'endpoint', 'adminEmail', 'noticeTitle', 'noticeBody', 'noticeAt', 'createdAt'];
  var PUSH_DEVICES = 5, PUSH_KEEP = 7 * DAY;
  // 試算表讀回來都是文字，靠這裡還原型別
  var TYPES = {
    adultFee: 'int', childFee: 'int', capacity: 'int', adults: 'int', children: 'int', total: 'int',
    closed: 'bool', paid: 'bool'
  };
  var PUBLIC_COURSE = ['id', 'title', 'summary', 'description', 'imageUrl', 'startAt', 'endAt', 'place',
    'adultFee', 'childFee', 'capacity', 'cancelBy', 'payBy', 'closed'];
  var SETTING_LIMITS = {
    groupName: 40, organizerName: 40, contact: 300, bankName: 40, bankCode: 10, bankAccount: 40,
    bankHolder: 40, linePayUrl: 500, linePayQr: 500, paymentNote: 500, adminEmails: 500
  };

  // ---------- 小工具 ----------
  function fail(code, message) {
    var e = new Error(message);
    e.coop = true;
    e.code = code;
    throw e;
  }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function pick(o, keys) {
    var r = {};
    keys.forEach(function (k) { r[k] = o[k]; });
    return r;
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function oneLine(s) { return String(s || '').replace(/[\r\n\t]+/g, ' '); }
  function text(v, label, max, required) {
    if (v === null || v === undefined) v = '';
    if (typeof v !== 'string' && typeof v !== 'number') fail('invalid', label + '的格式不正確');
    // eslint-disable-next-line no-control-regex
    v = String(v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim();
    if (required && !v) fail('invalid', '請填寫' + label);
    if (v.length > max) fail('invalid', label + '太長了，最多 ' + max + ' 個字');
    return v;
  }
  function int(v, label, min, max) {
    var n = typeof v === 'string' && /^\s*\d+\s*$/.test(v) ? Number(v) : v;
    if (typeof n !== 'number' || !isFinite(n) || Math.floor(n) !== n || n < min || n > max) {
      fail('invalid', label + '要填 ' + min + ' 到 ' + max + ' 的整數');
    }
    return n;
  }
  function isEmail(s) { return /^[^\s@,;:<>()"'\\[\]]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(s) && s.length <= 120; }
  function normEmail(v) { return typeof v === 'string' ? v.trim().toLowerCase() : ''; }
  function isHttps(s) { return /^https:\/\/[^\s"'<>\\]+$/i.test(s); }

  // ---------- 時間（固定台北） ----------
  function tp(ms) { return new Date(ms + TZ); }
  function dateOf(ms) {
    var d = tp(ms);
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  }
  function iso(ms) {
    var d = tp(ms);
    return dateOf(ms) + 'T' + pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()) + ':' + pad(d.getUTCSeconds()) + '+08:00';
  }
  function validDate(s) {
    var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s);
    if (!m) return false;
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
  }
  // 沒寫時區的時間（例如 datetime-local 的值）一律當台北時間
  function parseTime(v, label) {
    var s = typeof v === 'string' ? v.trim() : '';
    if (!s) fail('invalid', '請填寫' + label);
    if (/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d(:\d\d(\.\d+)?)?$/.test(s)) s = s.replace(' ', 'T') + '+08:00';
    var ms = /^\d{4}-\d\d-\d\dT/.test(s) && validDate(s.slice(0, 10)) ? Date.parse(s) : NaN;
    if (isNaN(ms)) fail('invalid', label + '的格式不正確');
    return ms;
  }
  function t(s) { return Date.parse(s); }
  function fmtDate(s) { // 接受 YYYY-MM-DD 或 ISO
    var ms = s.length === 10 ? t(s + 'T00:00:00+08:00') : t(s);
    if (isNaN(ms)) return '';
    var d = tp(ms);
    return (d.getUTCMonth() + 1) + '月' + d.getUTCDate() + '日（週' + WEEK.charAt(d.getUTCDay()) + '）';
  }
  function fmtTime(s) {
    var d = tp(t(s));
    return pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes());
  }
  function fmtRange(c) {
    var same = dateOf(t(c.startAt)) === dateOf(t(c.endAt));
    return fmtDate(c.startAt) + ' ' + fmtTime(c.startAt) + '–' + (same ? '' : fmtDate(c.endAt) + ' ') + fmtTime(c.endAt);
  }
  function money(n) { return 'NT$ ' + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function people(r) {
    var a = [];
    if (r.adults) a.push(r.adults + ' 大');
    if (r.children) a.push(r.children + ' 小');
    return a.join(' ');
  }
  function cancelDeadline(c) { // 還沒錄取的人，這個時間點「之前」都可以自行取消
    return Math.min(t(c.cancelBy + 'T00:00:00+08:00') + DAY, t(c.startAt));
  }
  function googleCalendarUrl(c) {
    function z(s) { return new Date(t(s)).toISOString().replace(/[-:]|\.\d{3}/g, ''); }
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE' +
      '&text=' + encodeURIComponent(c.title) +
      '&dates=' + z(c.startAt) + '/' + z(c.endAt) +
      '&location=' + encodeURIComponent(c.place || '') +
      '&details=' + encodeURIComponent(c.summary || '') +
      '&ctz=Asia/Taipei';
  }

  // ---------- 讀資料 ----------
  function find(env, table, id) {
    if (typeof id !== 'string' || !id) return null;
    return env.store.all(table).filter(function (x) { return x.id === id; })[0] || null;
  }
  function getSettings(env) {
    var s = env.store.getKV('settings') || {}, r = {};
    Object.keys(SETTING_LIMITS).forEach(function (k) { r[k] = typeof s[k] === 'string' ? s[k] : ''; });
    if (!r.groupName) r.groupName = '鼠牛虎兔龍蛇歡樂營';
    return r;
  }
  function heads(r) { return r.adults + r.children; }
  function counts(regs, courseId) {
    var c = { taken: 0, pendingCount: 0 };
    regs.forEach(function (r) {
      if (r.courseId !== courseId) return;
      if (r.status === 'accepted') c.taken += heads(r);
      if (r.status === 'pending') c.pendingCount += heads(r);
    });
    return c;
  }
  function isPublic(c, now) {
    return c.status === 'published' && (!c.publishAt || t(c.publishAt) <= now);
  }
  function publicCourse(c, regs, now) {
    var r = pick(c, PUBLIC_COURSE);
    r.taken = counts(regs, c.id).taken;
    r.left = c.capacity > 0 ? Math.max(0, c.capacity - r.taken) : null;
    // 一律由團長確認錄取，所以 left === 0 仍是 open，畫面提示「名額已滿，可以先排候補」
    r.state = t(c.endAt) <= now ? 'ended'
      : (c.closed || t(c.startAt) <= now) ? 'closed' : 'open';
    return r;
  }
  function adminCourse(c, regs) {
    var n = counts(regs, c.id), r = pick(c, COURSE_FIELDS);
    r.taken = n.taken;
    r.pendingCount = n.pendingCount;
    return r;
  }
  function adminReg(r) { // 後台用不到家長的私人連結 token
    return pick(r, REG_FIELDS.filter(function (k) { return k !== 'token'; }));
  }
  function payInfo(r, s, c) { // 付款通知信用這個：寄出的當下 notifiedAt 還沒寫入
    if (r.status !== 'accepted' || !(r.total > 0)) return null;
    return {
      total: r.total, payBy: c.payBy, bankName: s.bankName, bankCode: s.bankCode, bankAccount: s.bankAccount,
      bankHolder: s.bankHolder, linePayUrl: s.linePayUrl, linePayQr: s.linePayQr, note: s.paymentNote
    };
  }
  function paymentOf(r, s, c) { // 家長畫面用這個：團長寄過付款通知才看得到
    return r.notifiedAt ? payInfo(r, s, c) : null;
  }
  function regView(env, r, c, s) {
    var now = env.now();
    return {
      registration: pick(r, REG_FIELDS),
      course: publicCourse(c, env.store.all('registrations'), now),
      payment: paymentOf(r, s, c),
      contact: s.contact,
      canCancel: r.status === 'pending' && now < cancelDeadline(c),
      canRequestCancel: r.status === 'accepted' && now < t(c.startAt) && !r.cancelAskedAt
    };
  }

  // ---------- 副作用：失敗只記錄，不往外丟 ----------
  function log(env, what, e) {
    try { if (env.log) env.log(what + '：' + (e && e.message ? e.message : e)); } catch (x) { /* 記錄失敗就算了 */ }
  }
  function outside(env, fn) { return env.unlocked ? env.unlocked(fn) : fn(); }
  function trySend(env, mail) { // 回傳空字串＝成功，否則是給人看的原因
    try {
      if (env.mail.remaining() <= 0) {
        log(env, '寄信', '今日額度用完');
        return '今天的寄信額度用完了，請明天再寄';
      }
      env.mail.send(mail);
      return '';
    } catch (e) {
      log(env, '寄信失敗', e);
      return '信沒有寄成功，請稍後再寄一次';
    }
  }
  function acceptedEmails(env, courseId) {
    return env.store.all('registrations').filter(function (r) {
      return r.courseId === courseId && r.status === 'accepted';
    }).map(function (r) { return r.email; });
  }
  function addGuests(env, c, emails) {
    if (env.calendar.addGuests) return env.calendar.addGuests(c, emails);
    emails.forEach(function (e) { env.calendar.addGuest(c, e); });
  }
  // 建立或更新活動；若換了新活動，把所有錄取的人加回去
  function syncEvent(env, c) {
    var id = env.calendar.upsert(c);
    if (id && id !== c.eventId) {
      c.eventId = id;
      env.store.put('courses', c);
      addGuests(env, c, acceptedEmails(env, c.id));
      return true;
    }
    return false;
  }
  function tryAddGuests(env, c, emails) {
    try {
      if (!c.eventId) { syncEvent(env, c); return ''; }
      try {
        addGuests(env, c, emails);
      } catch (e) { // 活動可能被手動刪掉了，重建一次
        if (!syncEvent(env, c)) throw e;
      }
      return '';
    } catch (e) {
      log(env, '行事曆失敗', e);
      return '行事曆邀請沒有成功送出';
    }
  }
  function tryRemoveGuest(env, c, email) {
    if (!c || !c.eventId) return '';
    try { env.calendar.removeGuest(c, email); return ''; } catch (e) {
      log(env, '行事曆失敗', e);
      return '行事曆的邀請沒有成功移除';
    }
  }
  function warn(data, list) {
    var seen = list.filter(function (x, i) { return x && list.indexOf(x) === i; });
    if (seen.length) data.warning = seen.join('；');
    return data;
  }

  // ---------- 手機推播 ----------
  // 推播本身不帶內容：先把文字寫進資料表，手機收到後再用 notice 來拿
  function okEndpoint(u) { // 只准打到瀏覽器廠商的推播主機；不接受帳密、任何埠號、大寫或特殊字元
    if (typeof u !== 'string' || u.length > 1000) return false;
    var m = /^https:\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)+)\/[A-Za-z0-9\-._~:\/?&=%+,;!$*()@]+$/.exec(u);
    return !!m && (m[1] === 'fcm.googleapis.com' ||
      /\.(push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/.test(m[1]));
  }
  function pushKey(env) {
    try { return (env.push && env.push.publicKey()) || ''; } catch (e) { log(env, '讀取推播金鑰失敗', e); return ''; }
  }
  function removePushes(env, test) {
    env.store.all('pushes').filter(test).forEach(function (p) { env.store.remove('pushes', p.id); });
  }
  // pickNotice(列) 回傳 {title, body} 或 null。also：要一起在放開鎖時做的事（寄信），一定會執行一次，
  // 回傳值就是 also 的回傳值。推播本身的任何失敗都只記錄
  function pushTo(env, pickNotice, also) {
    var list = [], res = [], out = '';
    try {
      if (env.push) {
        var at = iso(env.now());
        env.store.all('pushes').forEach(function (p) {
          var n = pickNotice(p);
          if (!n || !okEndpoint(p.endpoint)) return;
          if (list.indexOf(p.endpoint) < 0) list.push(p.endpoint);
          p.noticeTitle = n.title;
          p.noticeBody = n.body;
          p.noticeAt = at;
          try { env.store.put('pushes', p); } catch (e) { log(env, '推播文字沒有寫入', e); }
        });
      }
    } catch (e) { log(env, '推播失敗', e); }
    if (!list.length && !also) return out;
    outside(env, function () {
      try {
        if (list.length) {
          res = env.push.sendMany ? env.push.sendMany(list) : list.map(function (u) {
            try { return env.push.send(u); } catch (e) { log(env, '推播失敗', e); return 'fail'; }
          });
        }
      } catch (e) { log(env, '推播失敗', e); }
      if (also) out = also();
    });
    try {
      var gone = list.filter(function (u, i) { return res[i] === 'gone'; });
      if (gone.length) removePushes(env, function (p) { return gone.indexOf(p.endpoint) >= 0; });
      var bad = res.filter(function (x) { return x !== 'ok' && x !== 'gone'; }).length;
      if (bad) log(env, '推播失敗', bad + ' 個裝置');
    } catch (e) { log(env, '推播失敗', e); }
    return out;
  }
  function pushNotices(env, items, also) { // 推給家長。items：[{regId, title, body}]
    var byReg = {};
    items.forEach(function (x) { byReg[x.regId] = x; });
    return pushTo(env, function (p) { return !p.adminEmail && has(byReg, p.regId) ? byReg[p.regId] : null; }, also);
  }
  function pushAdmins(env, what, r, c, also) { // 推給目前所有管理員；不放電話與 Email
    var n = {
      title: what + '：' + oneLine(c.title),
      body: oneLine(r.name) + '，' + people(r) + (r.paid ? '，已付款' : '')
    };
    return pushTo(env, function (p) { return p.adminEmail && isAdmin(env, p.adminEmail) ? n : null; }, also);
  }
  // 通知文字會顯示在鎖定畫面：不放帳號、姓名、電話
  function noticeFor(env, kind, r, c, mailed) {
    var title = oneLine(c.title), body;
    if (kind === 'reminder') {
      return { regId: r.id, title: '明天上課：' + title, body: fmtRange(c) + (c.place ? '，' + oneLine(c.place) : '') };
    }
    if (!(r.total > 0)) body = '這堂課不用付費，點開看上課資訊';
    else {
      body = '費用 ' + money(r.total).slice(4) + ' 元，' + (
        !mailed ? '付款方式會再寄給你' // 信沒寄成功時，報名頁還看不到帳號
          : !c.payBy ? '點開看付款方式'
            : dateOf(env.now()) <= c.payBy ? '請在' + fmtDate(c.payBy) + '前付款'
              : '付款期限是' + fmtDate(c.payBy));
    }
    return { regId: r.id, title: (kind === 'payment' ? '錄取了：' : '付款提醒：') + title, body: body };
  }
  function needEndpoint(req) {
    if (!okEndpoint(req.endpoint)) fail('invalid', '這支手機的通知沒有設定成功，請重新整理再試一次');
  }
  // 同一筆報名或同一位管理員，同一支手機只登記一次，最多 5 支
  function addDevice(env, row) {
    var rows = env.store.all('pushes').filter(function (p) {
      return p.regId === row.regId && (p.adminEmail || '') === row.adminEmail;
    });
    if (rows.some(function (p) { return p.endpoint === row.endpoint; })) return;
    // 換手機或重裝後網址會變：滿了就換掉最舊的，新手機才收得到
    rows.sort(function (a, b) { return t(a.createdAt) - t(b.createdAt); })
      .slice(0, Math.max(0, rows.length - PUSH_DEVICES + 1))
      .forEach(function (p) { env.store.remove('pushes', p.id); });
    env.store.put('pushes', {
      id: 'p' + env.hash((row.regId || 'admin:' + row.adminEmail) + '|' + row.endpoint).slice(0, 20),
      regId: row.regId, endpoint: row.endpoint, adminEmail: row.adminEmail,
      noticeTitle: '', noticeBody: '', noticeAt: '', createdAt: iso(env.now())
    });
  }
  function adminSubscribe(req, env, who) {
    if (!env.push) return { ok: false };
    needEndpoint(req);
    addDevice(env, { regId: '', adminEmail: who.email, endpoint: req.endpoint });
    return { ok: true };
  }
  // 團長自己也可能是報名的家長：同一支手機的兩種登記分開，取消其中一種不影響另一種
  function adminUnsubscribe(req, env, who) {
    if (env.push && typeof req.endpoint === 'string' && req.endpoint) {
      removePushes(env, function (p) { return p.adminEmail === who.email && p.endpoint === req.endpoint; });
    }
    return { ok: true };
  }
  function subscribe(req, env) {
    if (!env.push) return { count: 0 };
    needEndpoint(req);
    var seen = {}, count = 0, now = env.now();
    (Array.isArray(req.items) ? req.items.slice(0, 100) : []).forEach(function (it) {
      var r = verifyItem(env, it), c = r && find(env, 'courses', r.courseId);
      if (!c || seen[r.id] || (r.status !== 'pending' && r.status !== 'accepted') || t(c.endAt) <= now) return;
      seen[r.id] = true;
      count += 1;
      addDevice(env, { regId: r.id, adminEmail: '', endpoint: req.endpoint });
    });
    return { count: count };
  }
  function unsubscribe(req, env) {
    if (env.push && typeof req.endpoint === 'string' && req.endpoint) {
      removePushes(env, function (p) { return !p.adminEmail && p.endpoint === req.endpoint; });
    }
    return {};
  }
  function notice(req, env) {
    var best = null, now = env.now();
    if (env.push && okEndpoint(req.endpoint)) {
      env.store.all('pushes').forEach(function (p) {
        if (p.endpoint !== req.endpoint || !p.noticeAt || now - t(p.noticeAt) >= DAY) return;
        if (p.adminEmail && !isAdmin(env, p.adminEmail)) return; // 已經不是管理員
        if (!best || t(p.noticeAt) >= t(best.noticeAt)) best = p;
      });
    }
    return {
      title: best ? best.noticeTitle : '歡樂營有新消息', body: best ? best.noticeBody : '點開看看',
      url: best && best.adminEmail ? 'admin.html' : 'index.html#/mine'
    };
  }
  function cleanPushes(env) {
    if (!env.push) return;
    try {
      var keep = {}, now = env.now(), ends = {};
      env.store.all('courses').forEach(function (c) { ends[c.id] = t(c.endAt); });
      env.store.all('registrations').forEach(function (r) {
        if (has(ends, r.courseId) && now < ends[r.courseId] + PUSH_KEEP) keep[r.id] = true;
      });
      removePushes(env, function (p) { return p.adminEmail ? !isAdmin(env, p.adminEmail) : !has(keep, p.regId); });
    } catch (e) { log(env, '清理手機通知失敗', e); }
  }

  // ---------- 信件 ----------
  function adminLink(env) { // 後台和首頁在同一個資料夾
    var base = regLink(env, { id: '', token: '' }).replace(/#.*$/, '').replace(/[^\/]*$/, '');
    return base ? base + 'admin.html' : '';
  }
  function regLink(env, r) {
    var base = String(env.siteUrl || '').trim().replace(/#.*$/, '');
    if (!base) return '';
    if (!/\/$|\.html?$/i.test(base)) base += '/';
    return base + '#/r/' + r.id + '.' + r.token;
  }
  // blocks：字串＝一段文字；陣列＝[標籤, 內容] 的清單；{url,label}＝連結
  function compose(s, to, subject, blocks) {
    var txt = [], html = [];
    blocks.forEach(function (b) {
      if (!b || (Array.isArray(b) && !b.length)) return;
      if (typeof b === 'string') {
        txt.push(b);
        html.push('<p style="margin:0 0 20px">' + esc(b).replace(/\n/g, '<br>') + '</p>');
      } else if (Array.isArray(b)) {
        txt.push(b.map(function (x) { return x[0] + '：' + x[1]; }).join('\n'));
        html.push('<table style="border-collapse:collapse;margin:0 0 20px">' + b.map(function (x) {
          return '<tr><td style="padding:6px 20px 6px 0;color:#777;vertical-align:top;white-space:nowrap">' + esc(x[0]) +
            '</td><td style="padding:6px 0">' + esc(x[1]).replace(/\n/g, '<br>') + '</td></tr>';
        }).join('') + '</table>');
      } else {
        txt.push(b.label + '：\n' + b.url);
        html.push('<p style="margin:0 0 20px"><a href="' + esc(b.url) + '" style="color:#456b57">' + esc(b.label) + '</a></p>');
      }
    });
    var sign = s.organizerName ? s.groupName + ' ' + s.organizerName : s.groupName;
    txt.push(sign);
    html.push('<p style="margin:0;color:#777">' + esc(sign) + '</p>');
    return {
      to: to, name: oneLine(s.groupName), subject: oneLine(subject), text: txt.join('\n\n'),
      html: '<div style="max-width:560px;padding:24px;font-size:16px;line-height:1.8;color:#333;font-family:sans-serif">' +
        html.join('') + '</div>'
    };
  }
  function courseRows(r, c) {
    var rows = [['課程', c.title], ['時間', fmtRange(c)]];
    if (c.place) rows.push(['地點', c.place]);
    rows.push(['人數', people(r)]);
    return rows;
  }
  function feeRow(r) {
    var p = [];
    if (r.adults) p.push('大人 ' + money(r.adultFee) + ' × ' + r.adults);
    if (r.children) p.push('小孩 ' + money(r.childFee) + ' × ' + r.children);
    return ['費用', r.total > 0 ? p.join('，') + '，合計 ' + money(r.total) : '免費'];
  }
  function payBlocks(env, r, c, s) {
    var p = payInfo(r, s, c), out = [], rows = [];
    if (!p) return out;
    if (p.payBy) {
      out.push(dateOf(env.now()) <= p.payBy ? '請在' + fmtDate(p.payBy) + '前付款。'
        : '付款期限是' + fmtDate(p.payBy) + '，方便的話請盡快付款。');
    }
    if (p.bankAccount) {
      if (p.bankName || p.bankCode) rows.push(['銀行', (p.bankName + (p.bankCode ? '（' + p.bankCode + '）' : ''))]);
      rows.push(['帳號', p.bankAccount]);
      if (p.bankHolder) rows.push(['戶名', p.bankHolder]);
      out.push('可以匯款到這個帳號：', rows);
    }
    if (p.linePayUrl) out.push({ url: p.linePayUrl, label: '用 LINE Pay 付款' });
    if (p.linePayQr) out.push({ url: p.linePayQr, label: '看 LINE Pay 收款碼' });
    if (!out.length) out.push('付款方式團長會再跟你說。');
    if (p.note) out.push(p.note);
    return out;
  }
  var ASK_LINE = '錄取後要取消，請通知團長。';
  function cancelLine(c) { return fmtDate(c.cancelBy) + '前，還沒錄取都可以自行取消。' + ASK_LINE; }
  function buildMail(env, kind, r, c, s) {
    var hi = r.name + '你好，', url = regLink(env, r), b, subject;
    var contact = s.contact ? '有問題可以找我：' + s.contact : '';
    if (kind === 'received') {
      subject = '收到你的報名：' + c.title;
      b = [hi + '收到你的報名了。確認錄取後，會再寄付款方式給你，現在還不用付款。',
        courseRows(r, c).concat([feeRow(r)]), cancelLine(c)];
    } else if (kind === 'payment') {
      subject = (r.total > 0 ? '錄取與付款方式：' : '錄取通知：') + c.title;
      b = [hi + (r.total > 0 ? '你們錄取了，付款方式在下面。' : '你們錄取了，這堂課不用付費。'),
        courseRows(r, c).concat([feeRow(r)])].concat(payBlocks(env, r, c, s), [ASK_LINE]);
    } else if (kind === 'payReminder') {
      subject = '付款提醒：' + c.title;
      b = [hi + '提醒一下，這堂課的費用還沒收到。如果已經付了，跟團長說一聲就好。',
        [['課程', c.title], ['上課時間', fmtRange(c)], feeRow(r)]].concat(payBlocks(env, r, c, s));
    } else if (kind === 'cancelled') {
      subject = '已取消報名：' + c.title;
      b = [hi + '這堂課的報名已經幫你取消了，下次再一起玩。', courseRows(r, c)];
      if (r.paid) b.push('已經付的費用，請和團長確認怎麼處理。');
    } else if (kind === 'kept') {
      subject = '報名還在：' + c.title;
      b = [hi + '團長幫你保留了這堂課的報名，位子還在。', courseRows(r, c), '如果還是不能來，請直接跟團長說。'];
    } else {
      subject = '明天見：' + c.title;
      b = [hi + '提醒一下，明天就要上課了。', courseRows(r, c), '路上小心，明天見。'];
    }
    b.push(contact);
    if (url) b.push({ url: url, label: '查看我的報名' });
    return compose(s, r.email, subject, b);
  }

  function leaderMail(env, to, r, c, s) { // 家長想取消，寄給團長
    var url = adminLink(env);
    return compose(s, to, '想取消報名：' + r.name + '，' + c.title, [
      r.name + '想取消這堂課的報名，請到後台決定同意或保留。',
      courseRows(r, c).concat([feeRow(r), ['付款', r.total > 0 ? (r.paid ? '已付款' : '還沒付款') : '不用付費'],
        ['電話', r.phone], ['原因', r.cancelReason || '沒有填']]),
      url ? { url: url, label: '打開後台' } : null
    ]);
  }

  // ---------- 公開動作 ----------
  function list(req, env) {
    var now = env.now(), regs = env.store.all('registrations');
    return {
      groupName: getSettings(env).groupName,
      pushKey: pushKey(env),
      courses: env.store.all('courses').filter(function (c) {
        return isPublic(c, now) && t(c.endAt) > now;
      }).sort(function (a, b) { return t(a.startAt) - t(b.startAt); })
        .map(function (c) { return publicCourse(c, regs, now); })
    };
  }

  function register(req, env) {
    var now = env.now(), s = getSettings(env);
    var name = text(req.name, '姓名', 40, true).replace(/\n/g, ' ');
    var phone = text(req.phone, '電話', 30, true);
    var digits = phone.replace(/\D/g, '').length;
    if (!/^[0-9+\-()#\s]+$/.test(phone) || digits < 8 || digits > 16) fail('invalid', '電話看起來不太對，請再檢查一次');
    var email = normEmail(req.email);
    if (!isEmail(email)) fail('invalid', 'Email 看起來不太對，請再檢查一次');
    var adults = int(req.adults, '大人人數', 0, 20), children = int(req.children, '小孩人數', 0, 20);
    if (adults + children < 1) fail('invalid', '至少要有一位參加');
    var note = text(req.note, '備註', 500);

    var c = find(env, 'courses', req.courseId);
    if (!c || !isPublic(c, now)) fail('not_found', '找不到這堂課，可能已經下架了');

    // 同一次送出的 id 固定：連點或斷線重送時會找到同一筆
    var rid = typeof req.requestId === 'string' ? req.requestId : '';
    var id = rid.length >= 8 && rid.length <= 200
      ? 'r' + env.hash('reg|' + rid + '|' + c.id + '|' + email).slice(0, 16) : '';
    var same = id ? find(env, 'registrations', id) : null;
    if (same && same.status !== 'cancelled') {
      var again = regView(env, same, c, s);
      again.payment = null; // 報名的回應一律不帶付款資訊
      return again;
    }

    var regs = env.store.all('registrations'), pub = publicCourse(c, regs, now);
    if (regs.some(function (r) { return r.courseId === c.id && r.email === email && r.status !== 'cancelled'; })) {
      fail('duplicate', '這個 Email 已經報名過這堂課了，可以到「我的報名」或信箱裡的連結查看');
    }
    if (pub.state === 'ended') fail('closed', '這堂課已經結束了');
    if (pub.state === 'closed') fail('closed', '這堂課已經停止報名了');
    var stamp = iso(now);
    var r = {
      id: same || !id ? 'r' + env.id().slice(0, 16) : id, token: env.id(), courseId: c.id,
      name: name, phone: phone, email: email, adults: adults, children: children, note: note,
      adultFee: c.adultFee, childFee: c.childFee, total: adults * c.adultFee + children * c.childFee,
      status: 'pending', paid: false, notifiedAt: '', remindedAt: '', cancelAskedAt: '', cancelReason: '', createdAt: stamp, updatedAt: stamp
    };
    env.store.put('registrations', r);

    // 到這裡報名已成立，後面任何失敗都只是 warning
    var warnings = [], data = regView(env, r, c, s);
    try {
      var mail = buildMail(env, 'received', r, c, s);
      if (pushAdmins(env, '新報名', r, c, function () { return trySend(env, mail); })) warnings.push('確認信沒有寄成功，請先把這個畫面存起來');
    } catch (e) { log(env, '報名後續處理失敗', e); }
    return warn(data, warnings);
  }

  function verifyItem(env, it) {
    if (!it || typeof it !== 'object' || typeof it.token !== 'string' || !it.token) return null;
    var r = find(env, 'registrations', it.id);
    return r && r.token === it.token ? r : null;
  }
  function mine(req, env) {
    var s = getSettings(env), seen = {}, items = [];
    (Array.isArray(req.items) ? req.items.slice(0, 100) : []).forEach(function (it) {
      var r = verifyItem(env, it);
      if (!r || seen[r.id]) return;
      seen[r.id] = true;
      var c = find(env, 'courses', r.courseId);
      if (c) items.push(regView(env, r, c, s));
    });
    return { items: items };
  }
  function cancel(req, env) {
    var r = verifyItem(env, req), s = getSettings(env);
    var c = r && find(env, 'courses', r.courseId);
    if (!c) fail('not_found', '找不到這筆報名');
    if (r.status === 'cancelled') return regView(env, r, c, s);
    if (r.status === 'declined') fail('declined', '這筆報名沒有錄取，不用取消');
    if (r.status === 'accepted') fail('need_leader', '已經錄取了，要取消請通知團長');
    if (env.now() >= cancelDeadline(c)) {
      fail('too_late', '已經過了可以自行取消的時間（' + fmtDate(c.cancelBy) + '），請直接聯絡團長' + (s.contact ? '：' + s.contact : ''));
    }
    var warnings = [];
    r.status = 'cancelled';
    r.updatedAt = iso(env.now());
    env.store.put('registrations', r);
    var data = regView(env, r, c, s);
    try {
      var mail = buildMail(env, 'cancelled', r, c, s);
      if (pushAdmins(env, '已取消', r, c, function () { return trySend(env, mail); })) warnings.push('已經取消了，但確認信沒有寄成功');
    } catch (e) { log(env, '取消後續處理失敗', e); }
    return warn(data, warnings);
  }
  // 錄取後想取消：只是提出，狀態仍是 accepted，由團長決定
  function requestCancel(req, env) {
    var r = verifyItem(env, req), s = getSettings(env);
    var c = r && find(env, 'courses', r.courseId);
    if (!c) fail('not_found', '找不到這筆報名');
    if (r.status === 'cancelled' || (r.status === 'accepted' && r.cancelAskedAt)) return regView(env, r, c, s);
    if (r.status === 'declined') fail('declined', '這筆報名沒有錄取，不用取消');
    if (r.status === 'pending') fail('not_accepted', '還沒錄取，不用通知團長，請直接按取消報名');
    if (env.now() >= t(c.startAt)) fail('too_late', '課程已經開始了，請直接聯絡團長' + (s.contact ? '：' + s.contact : ''));
    r.cancelReason = text(req.reason, '原因', 200);
    r.cancelAskedAt = iso(env.now());
    r.updatedAt = r.cancelAskedAt;
    env.store.put('registrations', r);
    var data = regView(env, r, c, s), sent = 0;
    try {
      var mails = adminEmails(env, s).map(function (to) { return leaderMail(env, to, r, c, s); });
      pushAdmins(env, '想取消', r, c, function () {
        mails.forEach(function (m) { if (!trySend(env, m)) sent += 1; });
      });
    } catch (e) { log(env, '想取消的後續處理失敗', e); }
    return warn(data, [sent ? '' : '已經幫你記下來了，但信沒有寄到團長那裡，請再直接跟團長說一聲']);
  }

  // ---------- 管理員登入 ----------
  function splitEmails(v) {
    return String(v || '').split(/[,，、;；\s]+/).map(normEmail).filter(Boolean);
  }
  function adminEmails(env, s) { // 團長加上其他管理員，不重複
    return [normEmail(env.ownerEmail())].concat(splitEmails(s.adminEmails)).filter(function (x, i, a) {
      return x && a.indexOf(x) === i;
    });
  }
  function isAdmin(env, email) {
    if (!email) return false;
    return adminEmails(env, getSettings(env)).indexOf(email) >= 0;
  }
  // 後台登入（code:）與找回報名（find:）共用同一套規則，但 key 與雜湊都帶前綴，驗證碼不能互用
  function codeKey(env, kind, email) { return kind + ':' + env.hash(email).slice(0, 24); }
  function issueCode(env, kind, email, perDay, words) {
    var now = env.now(), key = codeKey(env, kind, email), old = env.store.getKV(key) || {}, today = dateOf(now);
    if (old.sentAt && now - old.sentAt < CODE_GAP) return;
    var n = old.day === today ? old.n + 1 : 1; // 每日上限：防止有人狂按，耗光寄信額度或慢慢猜碼
    if (n > perDay) { log(env, '驗證碼', '今日索取次數已達上限'); return; }
    var code = env.code ? String(env.code())
      : ('000000' + (parseInt(env.hash(env.id()).slice(0, 12), 16) % 1000000)).slice(-6);
    var salt = env.id();
    env.store.setKV(key, { h: env.hash(kind + '|' + salt + '|' + code), salt: salt, exp: now + CODE_TTL, tries: 0, sentAt: now, day: today, n: n });
    var mail = compose(getSettings(env), email, words[0] + ' ' + code, [words[1] + code + '，10 分鐘內有效。', words[2]]);
    if (outside(env, function () { return trySend(env, mail); })) {
      env.store.setKV(key, { day: today, n: n }); // 沒寄出去就讓人可以馬上再試
    }
  }
  function useCode(env, kind, email, input, allowed) { // 正確就作廢並繼續，否則丟 bad_code
    var code = String(input === undefined || input === null ? '' : input).trim();
    var key = codeKey(env, kind, email), k = env.store.getKV(key);
    function bad() { fail('bad_code', '驗證碼不正確或已經過期，請再檢查一次，或重新取得驗證碼'); }
    if (!k || !k.h || env.now() >= k.exp || k.tries >= CODE_TRIES || !allowed) bad();
    if (!/^\d{6}$/.test(code) || env.hash(kind + '|' + k.salt + '|' + code) !== k.h) {
      k.tries += 1;
      if (k.tries >= CODE_TRIES) { k.h = ''; k.salt = ''; }
      env.store.setKV(key, k);
      bad();
    }
    env.store.setKV(key, { day: k.day, n: k.n });
  }
  function adminCode(req, env) {
    var email = normEmail(req.email);
    if (!isEmail(email)) fail('invalid', 'Email 看起來不太對，請再檢查一次');
    if (isAdmin(env, email)) {
      issueCode(env, 'code', email, CODE_PER_DAY, ['登入驗證碼', '你的後台登入驗證碼是 ', '如果不是你要登入，不用理會這封信。']);
    }
    return { sent: true, message: '如果這是管理員的 Email，驗證碼會在一分鐘內寄到' };
  }
  // 找回我的報名：換手機，或 iPhone 桌面版看不到 Safari 存的資料時用
  function findable(env, email) {
    var ends = {}, now = env.now();
    env.store.all('courses').forEach(function (c) { ends[c.id] = t(c.endAt); });
    return env.store.all('registrations').filter(function (r) {
      return r.email === email && r.status !== 'cancelled' && has(ends, r.courseId) && now < ends[r.courseId] + 30 * DAY;
    });
  }
  function mineCode(req, env) {
    var email = normEmail(req.email);
    if (!isEmail(email)) fail('invalid', 'Email 看起來不太對，請再檢查一次');
    if (findable(env, email).length) {
      issueCode(env, 'find', email, FIND_PER_DAY, ['找回報名的驗證碼', '你要找回報名的驗證碼是 ', '如果不是你要找回報名，不用理會這封信，也不要把驗證碼給別人。']);
    }
    return { sent: true, message: '如果這個 Email 有報名，驗證碼會在一分鐘內寄到' };
  }
  function mineLogin(req, env) {
    var email = normEmail(req.email);
    useCode(env, 'find', email, req.code, true);
    return { items: findable(env, email).slice(-100).map(function (r) { return { id: r.id, token: r.token }; }) };
  }
  function adminLogin(req, env) {
    var email = normEmail(req.email), now = env.now();
    useCode(env, 'code', email, req.code, isAdmin(env, email));
    var session = env.id();
    var all = (env.store.getKV('sessions') || []).filter(function (x) { return x.exp > now; }).slice(-29);
    all.push({ h: env.hash(session), email: email, exp: now + SESSION_TTL });
    env.store.setKV('sessions', all);
    return { session: session };
  }
  function auth(req, env) {
    var ok = null;
    if (typeof req.session === 'string' && req.session) {
      var h = env.hash(req.session), now = env.now();
      ok = (env.store.getKV('sessions') || []).filter(function (x) { return x.h === h && x.exp > now; })[0];
    }
    if (!ok || !isAdmin(env, ok.email)) fail('auth', '請重新登入');
    return ok;
  }
  function adminLogout(req, env) {
    var h = env.hash(req.session);
    env.store.setKV('sessions', (env.store.getKV('sessions') || []).filter(function (x) { return x.h !== h; }));
    return {};
  }

  // ---------- 後台 ----------
  function adminData(req, env) {
    var regs = env.store.all('registrations'), left = null;
    try { left = env.mail.remaining(); } catch (e) { log(env, '讀取寄信額度失敗', e); }
    return {
      courses: env.store.all('courses').map(function (c) { return adminCourse(c, regs); })
        .sort(function (a, b) { return t(a.startAt) - t(b.startAt); }),
      registrations: regs.map(adminReg),
      settings: getSettings(env),
      pushKey: pushKey(env),
      mailRemaining: left
    };
  }

  function imageOk(env, u) { return !u || isHttps(u) || !!env.demo; }
  function saveCourse(req, env) {
    var input = req.course;
    if (!input || typeof input !== 'object') fail('invalid', '沒有收到課程資料');
    var old = input.id ? find(env, 'courses', input.id) : null;
    if (input.id && !old) fail('not_found', '找不到這堂課，請重新整理');
    var v = {};
    COURSE_FIELDS.forEach(function (k) { v[k] = has(input, k) ? input[k] : old ? old[k] : undefined; });
    var start = parseTime(v.startAt, '開始時間'), end = parseTime(v.endAt, '結束時間');
    if (end <= start) fail('invalid', '結束時間要在開始時間之後');
    if (typeof v.cancelBy !== 'string' || !validDate(v.cancelBy)) fail('invalid', '請填寫可以自行取消到哪一天');
    if (v.cancelBy > dateOf(start)) fail('invalid', '自行取消的日期不能晚於上課那天');
    var payBy = v.payBy === undefined || v.payBy === null ? '' : v.payBy;
    if (payBy !== '' && (typeof payBy !== 'string' || !validDate(payBy))) fail('invalid', '付款期限的格式不正確');
    if (payBy > dateOf(start)) fail('invalid', '付款期限不能晚於上課那天');
    var now = env.now(), c = {
      id: old ? old.id : 'c' + env.id().slice(0, 12),
      title: text(v.title, '課程名稱', 80, true).replace(/\n/g, ' '),
      summary: text(v.summary, '一句話介紹', 120).replace(/\n/g, ' '),
      description: text(v.description, '課程說明', 5000),
      imageUrl: env.demo ? String(v.imageUrl || '') : text(v.imageUrl, '圖片網址', 1000),
      startAt: iso(start), endAt: iso(end),
      place: text(v.place, '地點', 200).replace(/\n/g, ' '),
      adultFee: int(v.adultFee, '大人費用', 0, 1000000),
      childFee: int(v.childFee, '小孩費用', 0, 1000000),
      capacity: int(v.capacity === undefined ? 0 : v.capacity, '名額', 0, 10000),
      cancelBy: v.cancelBy, payBy: payBy,
      status: v.status === undefined ? 'draft' : v.status,
      publishAt: v.publishAt ? iso(parseTime(v.publishAt, '發布時間')) : '',
      closed: v.closed === true,
      eventId: old ? old.eventId || '' : '',
      createdAt: old ? old.createdAt : iso(now), updatedAt: iso(now)
    };
    if (!c.adultFee && !c.childFee) c.payBy = ''; // 免費課沒有付款期限
    if (!imageOk(env, c.imageUrl)) fail('invalid', '圖片網址要以 https:// 開頭');
    if (c.status !== 'draft' && c.status !== 'published') fail('invalid', '請選擇發布方式');
    var regs = env.store.all('registrations'), taken = counts(regs, c.id).taken;
    if (old && c.capacity > 0 && c.capacity < taken && c.capacity !== old.capacity) {
      fail('invalid', '已經錄取 ' + taken + ' 人，名額不能比這個少');
    }
    env.store.put('courses', c);
    var warning = '';
    var changed = !old || ['title', 'summary', 'startAt', 'endAt', 'place'].some(function (k) { return old[k] !== c[k]; });
    if (taken > 0 && (changed || !c.eventId)) {
      try { syncEvent(env, c); } catch (e) {
        log(env, '行事曆失敗', e);
        warning = '課程已儲存，但行事曆沒有更新成功，請再儲存一次';
      }
    }
    return warn(adminCourse(c, regs), [warning]);
  }

  function deleteCourse(req, env) {
    var c = find(env, 'courses', req.id);
    if (!c) fail('not_found', '找不到這堂課，請重新整理');
    var regs = env.store.all('registrations').filter(function (r) { return r.courseId === c.id; });
    if (regs.some(function (r) { return r.status !== 'cancelled'; })) {
      fail('has_registrations', '這堂課還有人報名，不能刪除，請改成下架');
    }
    regs.forEach(function (r) { env.store.remove('registrations', r.id); });
    env.store.remove('courses', c.id);
    cleanPushes(env);
    var warning = '';
    if (c.eventId) {
      try { env.calendar.remove(c); } catch (e) {
        log(env, '行事曆失敗', e);
        warning = '課程已刪除，但行事曆上的活動要請你手動刪除';
      }
    }
    return warn({ id: c.id }, [warning]);
  }

  function uploadImage(req, env) {
    var m = typeof req.dataUrl === 'string' ? /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(req.dataUrl) : null;
    var magic = { jpeg: '/9j/', png: 'iVBORw0KGgo', webp: 'UklGR' };
    if (!m || m[2].indexOf(magic[m[1]]) !== 0) fail('invalid', '圖片只能用 JPG、PNG 或 WebP');
    if (Math.floor(m[2].length * 3 / 4) - (/=*$/.exec(m[2])[0].length) > 2 * 1024 * 1024) fail('too_big', '圖片太大了，請選 2MB 以內的');
    var base = text(typeof req.name === 'string' ? req.name.slice(0, 200) : '', '檔名', 200)
      .replace(/\.[^.]*$/, '').replace(/[\\/:*?"<>|\n]/g, '_').slice(0, 60) || '圖片';
    var url;
    try { url = env.saveImage(req.dataUrl, base + '.' + (m[1] === 'jpeg' ? 'jpg' : m[1])); } catch (e) {
      log(env, '圖片儲存失敗', e);
      fail('upload', '圖片沒有上傳成功，請再試一次');
    }
    return { url: url };
  }

  function idList(v) {
    if (!Array.isArray(v) || !v.length) fail('invalid', '請先勾選名單');
    if (v.length > 500) fail('invalid', '一次最多處理 500 筆');
    return v.map(String).filter(function (x, i, a) { return a.indexOf(x) === i; });
  }
  function leaveAccepted(r) { // 之後若重新錄取，要再寄一次付款通知
    r.notifiedAt = '';
    r.remindedAt = '';
    r.cancelAskedAt = '';
    r.cancelReason = '';
  }
  // 團長回覆「想取消」：agree 為 true 就取消，false 就保留
  function resolveCancel(req, env) {
    var r = find(env, 'registrations', req.id), s = getSettings(env), c = r && find(env, 'courses', r.courseId);
    if (!c) fail('not_found', '找不到這筆報名，請重新整理');
    if (typeof req.agree !== 'boolean') fail('invalid', '請選擇同意或保留');
    if (r.status === 'cancelled' && req.agree) return { registration: adminReg(r) }; // 連點兩下
    if (r.status !== 'accepted' || !r.cancelAskedAt) fail('not_asked', '這筆沒有要處理的取消申請，請重新整理');
    var warnings = [], title = oneLine(c.title), n;
    if (req.agree) {
      r.status = 'cancelled';
      leaveAccepted(r);
      n = { regId: r.id, title: '取消完成：' + title, body: '這堂課的報名已經取消了' };
    } else {
      r.cancelAskedAt = '';
      r.cancelReason = '';
      n = { regId: r.id, title: '團長幫你保留了：' + title, body: '報名還在，點開看上課資訊' };
    }
    r.updatedAt = iso(env.now());
    env.store.put('registrations', r);
    if (req.agree) warnings.push(tryRemoveGuest(env, c, r.email));
    try {
      var mail = buildMail(env, req.agree ? 'cancelled' : 'kept', r, c, s);
      if (pushNotices(env, [n], function () { return trySend(env, mail); })) warnings.push('已經處理好了，但通知信沒有寄成功，請直接跟對方說一聲');
    } catch (e) { log(env, '處理取消申請的後續失敗', e); }
    return warn({ registration: adminReg(r) }, warnings);
  }
  function setStatus(req, env) {
    var ids = idList(req.ids), st = req.status, failed = [], warnings = [], guests = {}, taken = {};
    if (['pending', 'accepted', 'declined', 'cancelled'].indexOf(st) < 0) fail('invalid', '沒有這個報名狀態');
    ids.forEach(function (id) {
      var r = find(env, 'registrations', id), c = r && find(env, 'courses', r.courseId);
      if (!c) { failed.push({ id: id, reason: '找不到這筆報名' }); return; }
      if (r.status === 'cancelled' && st !== 'cancelled') { failed.push({ id: id, reason: r.name + '已經取消報名了' }); return; }
      if (st === 'accepted') {
        if (r.status !== 'accepted') {
          if (!has(taken, c.id)) taken[c.id] = counts(env.store.all('registrations'), c.id).taken;
          if (c.capacity > 0 && taken[c.id] + heads(r) > c.capacity) {
            failed.push({ id: id, reason: '名額不夠，只剩 ' + Math.max(0, c.capacity - taken[c.id]) + ' 位' });
            return;
          }
          taken[c.id] += heads(r);
        }
        (guests[c.id] = guests[c.id] || []).push(r.email); // 已錄取的再按一次，可補寄沒成功的邀請
      }
      if (r.status === st) return;
      var was = r.status;
      r.status = st;
      if (st !== 'accepted') leaveAccepted(r);
      r.updatedAt = iso(env.now());
      env.store.put('registrations', r);
      if (was === 'accepted') {
        warnings.push(tryRemoveGuest(env, c, r.email));
        if (has(taken, c.id)) taken[c.id] -= heads(r);
      }
    });
    Object.keys(guests).forEach(function (cid) {
      warnings.push(tryAddGuests(env, find(env, 'courses', cid), guests[cid]));
    });
    return warn({ registrations: env.store.all('registrations').map(adminReg), failed: failed }, warnings);
  }

  function sendPayment(req, env) {
    var ids = idList(req.ids), s = getSettings(env), sent = [], failed = [], jobs = [];
    ids.forEach(function (id) {
      var r = find(env, 'registrations', id), c = r && find(env, 'courses', r.courseId), why = '';
      if (!c) why = '找不到這筆報名';
      else if (r.status !== 'accepted') why = '還沒錄取，不能寄付款通知';
      else if (r.total > 0 && !s.bankAccount && !s.linePayUrl && !s.linePayQr) why = '請先到設定填寫匯款帳號或 LINE Pay';
      if (why) failed.push({ id: id, reason: why });
      else jobs.push({ id: id, mail: buildMail(env, 'payment', r, c, s) });
    });
    outside(env, function () {
      jobs.forEach(function (j) {
        var why = trySend(env, j.mail);
        if (why) failed.push({ id: j.id, reason: why });
        else { sent.push(j.id); j.at = iso(env.now()); }
      });
    });
    var warning = '';
    try {
      jobs.forEach(function (j) {
        var r = j.at && find(env, 'registrations', j.id);
        if (!r || r.status !== 'accepted') return; // 寄信期間對方剛好取消了
        r.notifiedAt = j.at;
        r.remindedAt = ''; // 重新通知，提醒重新算
        env.store.put('registrations', r);
      });
    } catch (e) { // 信已經寄了，不能回報成失敗讓人重寄
      log(env, '寫入通知時間失敗', e);
      warning = '信已經寄出，但沒有記錄到，家長的報名頁還看不到付款方式，請再寄一次';
    }
    // 付款時間寫好後才推，點開就看得到付款方式
    pushJobs(env, 'payment', jobs);
    return warn({ sent: sent, failed: failed }, [warning]);
  }
  function pushJobs(env, kind, jobs) { // 信寄失敗的也照推
    if (!env.push) return;
    try {
      pushNotices(env, jobs.map(function (j) {
        var r = find(env, 'registrations', j.id), c = r && r.status === 'accepted' && find(env, 'courses', r.courseId);
        return c && noticeFor(env, kind, r, c, !!r.notifiedAt);
      }).filter(Boolean));
    } catch (e) { log(env, '推播失敗', e); }
  }

  // 回傳空字串＝可以寄付款提醒，否則是原因。手動與自動共用，同一人一天最多一封
  function remindBlocked(env, r, c, s) {
    var now = env.now();
    if (r.status !== 'accepted') return '還沒錄取，不用提醒付款';
    if (!(r.total > 0)) return '這筆不用付費';
    if (r.paid) return '已經付款了';
    if (r.cancelAskedAt) return '對方想取消，請先處理取消申請';
    if (!r.notifiedAt) return '還沒寄過付款通知，請先寄付款通知';
    if (t(c.endAt) <= now) return '這堂課已經結束了';
    if (r.remindedAt && dateOf(t(r.remindedAt)) === dateOf(now)) return '今天已經提醒過了，明天再提醒';
    if (!s.bankAccount && !s.linePayUrl && !s.linePayQr) return '請先到設定填寫匯款帳號或 LINE Pay';
    return '';
  }
  function markReminded(env, id, at) {
    var r = find(env, 'registrations', id);
    if (!r || r.status !== 'accepted' || !r.notifiedAt) return; // 寄信期間對方剛好取消了
    r.remindedAt = at;
    env.store.put('registrations', r);
  }
  function remindPayment(req, env) {
    var ids = idList(req.ids), s = getSettings(env), sent = [], failed = [], jobs = [];
    ids.forEach(function (id) {
      var r = find(env, 'registrations', id), c = r && find(env, 'courses', r.courseId);
      var why = c ? remindBlocked(env, r, c, s) : '找不到這筆報名';
      if (why) failed.push({ id: id, reason: why });
      else jobs.push({ id: id, mail: buildMail(env, 'payReminder', r, c, s) });
    });
    outside(env, function () {
      jobs.forEach(function (j) {
        var why = trySend(env, j.mail);
        if (why) failed.push({ id: j.id, reason: why });
        else { sent.push(j.id); j.at = iso(env.now()); }
      });
    });
    var warning = '';
    try {
      jobs.forEach(function (j) { if (j.at) markReminded(env, j.id, j.at); });
    } catch (e) {
      log(env, '寫入提醒時間失敗', e);
      warning = '提醒信已經寄出，但寄送時間沒有記錄到';
    }
    pushJobs(env, 'payReminder', jobs);
    return warn({ sent: sent, failed: failed }, [warning]);
  }

  function setPaid(req, env) {
    var r = find(env, 'registrations', req.id);
    if (!r) fail('not_found', '找不到這筆報名，請重新整理');
    if (typeof req.paid !== 'boolean') fail('invalid', '付款狀態的格式不正確');
    if (r.paid !== req.paid) {
      r.paid = req.paid;
      r.updatedAt = iso(env.now());
      env.store.put('registrations', r);
    }
    return { registration: adminReg(r) };
  }

  function saveSettings(req, env) {
    var input = req.settings, s = getSettings(env);
    if (!input || typeof input !== 'object') fail('invalid', '沒有收到設定資料');
    var labels = {
      groupName: '團名', organizerName: '團長稱呼', contact: '聯絡方式', bankName: '銀行名稱', bankCode: '銀行代碼',
      bankAccount: '匯款帳號', bankHolder: '戶名', linePayUrl: 'LINE Pay 連結', linePayQr: 'LINE Pay 收款碼',
      paymentNote: '付款備註', adminEmails: '管理員 Email'
    };
    Object.keys(SETTING_LIMITS).forEach(function (k) {
      if (!has(input, k)) return;
      var long = env.demo && k === 'linePayQr';
      s[k] = text(input[k], labels[k], long ? 4000000 : SETTING_LIMITS[k]);
    });
    if (s.linePayUrl && !isHttps(s.linePayUrl)) fail('invalid', 'LINE Pay 連結要以 https:// 開頭');
    if (!imageOk(env, s.linePayQr)) fail('invalid', 'LINE Pay 收款碼要以 https:// 開頭');
    var emails = splitEmails(s.adminEmails);
    emails.forEach(function (e) { if (!isEmail(e)) fail('invalid', '管理員 Email「' + e + '」看起來不太對'); });
    s.adminEmails = emails.filter(function (x, i) { return emails.indexOf(x) === i; }).join(',');
    env.store.setKV('settings', s);
    return getSettings(env);
  }

  // ---------- 每日提醒（只由排程呼叫，不在 handle 的動作清單裡） ----------
  function dailyReminder(env) {
    var tomorrow = dateOf(env.now() + DAY), s = getSettings(env), sent = [], failed = [], pushes = [];
    var k = env.store.getKV('reminded');
    if (!k || k.date !== tomorrow) k = { date: tomorrow, ids: [] };
    if (!k.pushed) k.pushed = []; // 信沒寄成、但已經推播過的，重跑時不再推
    env.store.all('courses').forEach(function (c) {
      if (c.status !== 'published' || dateOf(t(c.startAt)) !== tomorrow) return;
      env.store.all('registrations').forEach(function (r) {
        if (r.courseId !== c.id || r.status !== 'accepted' || k.ids.indexOf(r.id) >= 0) return;
        var mail = buildMail(env, 'reminder', r, c, s);
        var why = outside(env, function () { return trySend(env, mail); });
        if (k.pushed.indexOf('c' + r.id) < 0) pushes.push(noticeFor(env, 'reminder', r, c));
        if (why) {
          failed.push({ id: r.id, reason: why });
          if (env.push && k.pushed.indexOf('c' + r.id) < 0) k.pushed.push('c' + r.id);
          return;
        }
        sent.push(r.id);
        k.ids.push(r.id);
        env.store.setKV('reminded', k); // 每寄一封就記，中途中斷也不會重寄
      });
    });
    env.store.setKV('reminded', k);
    pushNotices(env, pushes);
    var payment = paymentReminders(env, s, k);
    cleanPushes(env);
    return { sent: sent, failed: failed, payment: payment };
  }
  // 付款提醒的時點：通知後滿 2 個日曆日、付款期限前一天、付款期限當天
  function remindDue(env, r, c) {
    var today = dateOf(env.now()), told = r.notifiedAt ? dateOf(t(r.notifiedAt)) : '';
    if (c.status !== 'published' || !told || told === today) return false; // 今天才通知過就不催
    if (today > dateOf(t(c.startAt)) || (c.payBy && today > c.payBy)) return false;
    return today === dateOf(t(r.notifiedAt) + 2 * DAY) ||
      (!!c.payBy && (today === c.payBy || dateOf(env.now() + DAY) === c.payBy));
  }
  function paymentReminders(env, s, k) {
    var sent = [], failed = [], pushes = [];
    env.store.all('registrations').map(function (r) { return r.id; }).forEach(function (id) {
      try {
        // 每一筆都重讀：前一封寄送期間，對方可能剛付款或取消
        var r = find(env, 'registrations', id), c = r && find(env, 'courses', r.courseId);
        if (!c || !remindDue(env, r, c) || remindBlocked(env, r, c, s)) return;
        var mail = buildMail(env, 'payReminder', r, c, s);
        var why = outside(env, function () { return trySend(env, mail); });
        if (k.pushed.indexOf('p' + id) < 0) pushes.push(noticeFor(env, 'payReminder', r, c, true));
        if (why) {
          failed.push({ id: id, reason: why });
          if (env.push && k.pushed.indexOf('p' + id) < 0) k.pushed.push('p' + id);
          return;
        }
        sent.push(id);
        markReminded(env, id, iso(env.now()));
      } catch (e) { log(env, '付款提醒處理失敗', e); } // 一筆出錯不影響其他人
    });
    env.store.setKV('reminded', k);
    pushNotices(env, pushes);
    return { sent: sent, failed: failed };
  }

  // ---------- 入口 ----------
  var PUBLIC = { list: list, register: register, mine: mine, cancel: cancel, requestCancel: requestCancel, adminCode: adminCode, adminLogin: adminLogin,
    mineCode: mineCode, mineLogin: mineLogin, subscribe: subscribe, unsubscribe: unsubscribe, notice: notice };
  var ADMIN = {
    adminLogout: adminLogout, adminData: adminData, saveCourse: saveCourse, deleteCourse: deleteCourse,
    uploadImage: uploadImage, setStatus: setStatus, sendPayment: sendPayment, remindPayment: remindPayment, setPaid: setPaid, saveSettings: saveSettings,
    resolveCancel: resolveCancel, adminSubscribe: adminSubscribe, adminUnsubscribe: adminUnsubscribe
  };
  function handle(req, env) {
    try {
      if (!req || typeof req !== 'object' || typeof req.action !== 'string') fail('invalid', '送出的資料格式不正確');
      if (has(PUBLIC, req.action)) return { ok: true, data: PUBLIC[req.action](req, env) };
      if (!has(ADMIN, req.action)) fail('unknown_action', '沒有這個功能');
      var who = auth(req, env);
      return { ok: true, data: ADMIN[req.action](req, env, who) };
    } catch (e) {
      if (e && e.coop) return { ok: false, error: e.message, code: e.code };
      log(env, '系統錯誤 ' + (e && e.stack ? e.stack : ''), e);
      return { ok: false, error: '系統忙不過來，請稍後再試一次', code: 'server' };
    }
  }

  return {
    handle: handle, dailyReminder: dailyReminder,
    FIELDS: { courses: COURSE_FIELDS, registrations: REG_FIELDS, pushes: PUSH_FIELDS }, TYPES: TYPES,
    PUBLIC_ACTIONS: Object.keys(PUBLIC), ADMIN_ACTIONS: Object.keys(ADMIN),
    util: {
      esc: esc, iso: iso, dateOf: dateOf, fmtDate: fmtDate, fmtTime: fmtTime, fmtRange: fmtRange, money: money,
      cancelDeadline: cancelDeadline, googleCalendarUrl: googleCalendarUrl
    }
  };
})();
if (typeof module !== 'undefined') module.exports = CoopCore;

/*
 * 手機推播用的簽章（Web Push VAPID，RFC 8292）：純 JavaScript 的 P-256／ES256。
 * 不依賴瀏覽器、Node 或 Apps Script。gas/PushSign.gs 是這個檔案的逐字複本。
 *
 * sha256Bytes(字串) 由外面提供，回傳 32 個位元組（-128～127 或 0～255 都可以）。
 * 沒有做防時間差攻擊的處理：只在後端簽自己產生的內容，不要拿去簽別人送來的資料。
 */
var PushSign = (function () {
  'use strict';
  var ZERO = BigInt(0), ONE = BigInt(1), TWO = BigInt(2), THREE = BigInt(3), FOUR = BigInt(4), EIGHT = BigInt(8);
  var P = BigInt('0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff');
  var N = BigInt('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');
  var GX = BigInt('0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296');
  var GY = BigInt('0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5');
  var HOURS_12 = 12 * 3600;

  // ---------- 數學 ----------
  function mod(a, m) { var r = a % m; return r < ZERO ? r + m : r; }
  function inv(a, m) { // 擴展歐幾里得
    var r0 = m, r1 = mod(a, m), t0 = ZERO, t1 = ONE, q, x;
    while (r1 > ZERO) {
      q = r0 / r1;
      x = r0 - q * r1; r0 = r1; r1 = x;
      x = t0 - q * t1; t0 = t1; t1 = x;
    }
    return mod(t0, m);
  }
  // 點用 Jacobian 座標 [X, Y, Z]，Z = 0 是無窮遠點
  function dbl(p) {
    var X = p[0], Y = p[1], Z = p[2];
    if (Z === ZERO) return p;
    var d = mod(Z * Z, P), g = mod(Y * Y, P), b = mod(X * g, P);
    var a = mod(THREE * (X - d) * (X + d), P);
    var x3 = mod(a * a - EIGHT * b, P);
    return [x3, mod(a * (FOUR * b - x3) - EIGHT * g * g, P), mod(TWO * Y * Z, P)];
  }
  function add(p, q) {
    if (p[2] === ZERO) return q;
    if (q[2] === ZERO) return p;
    var z1 = mod(p[2] * p[2], P), z2 = mod(q[2] * q[2], P);
    var u1 = mod(p[0] * z2, P), u2 = mod(q[0] * z1, P);
    var s1 = mod(p[1] * q[2] * z2, P), s2 = mod(q[1] * p[2] * z1, P);
    var h = mod(u2 - u1, P), r = mod(s2 - s1, P);
    if (h === ZERO) return r === ZERO ? dbl(p) : [ONE, ONE, ZERO];
    var hh = mod(h * h, P), hhh = mod(h * hh, P), v = mod(u1 * hh, P);
    var x3 = mod(r * r - hhh - TWO * v, P);
    return [x3, mod(r * (v - x3) - s1 * hhh, P), mod(h * p[2] * q[2], P)];
  }
  function mulG(k) { // 回傳一般座標 [x, y]
    var r = [ONE, ONE, ZERO], g = [GX, GY, ONE], bits = k.toString(2);
    for (var i = 0; i < bits.length; i++) {
      r = dbl(r);
      if (bits.charAt(i) === '1') r = add(r, g);
    }
    var z = inv(r[2], P), zz = mod(z * z, P);
    return [mod(r[0] * zz, P), mod(r[1] * zz * z, P)];
  }

  // ---------- 編碼 ----------
  var ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  function b64(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i += 3) {
      var left = bytes.length - i, n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
      s += ABC.charAt(n >> 18) + ABC.charAt((n >> 12) & 63);
      if (left > 1) s += ABC.charAt((n >> 6) & 63);
      if (left > 2) s += ABC.charAt(n & 63);
    }
    return s;
  }
  function unb64(s) {
    var out = [], buf = 0, bits = 0;
    for (var i = 0; i < s.length; i++) {
      var v = ABC.indexOf(s.charAt(i));
      if (v < 0) throw new Error('金鑰格式不正確');
      buf = ((buf << 6) | v) & 0xffff; bits += 6;
      if (bits >= 8) { bits -= 8; out.push((buf >> bits) & 255); }
    }
    return out;
  }
  function utf8(s) {
    var e = unescape(encodeURIComponent(s)), out = [];
    for (var i = 0; i < e.length; i++) out.push(e.charCodeAt(i));
    return out;
  }
  function hexOf(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += ('0' + (bytes[i] & 255).toString(16)).slice(-2);
    return s;
  }
  function num(bytes) { return BigInt('0x' + hexOf(bytes)); }
  function bytes32(n) {
    var h = n.toString(16), out = [];
    while (h.length < 64) h = '0' + h;
    for (var i = 0; i < 64; i += 2) out.push(parseInt(h.substr(i, 2), 16));
    return out;
  }

  // ---------- 對外 ----------
  function keypair(randomHex) { // 至少 48 位元組的亂數，取餘數後才夠平均
    if (!/^[0-9a-f]{96,}$/i.test(randomHex)) throw new Error('亂數不夠長');
    var d = mod(BigInt('0x' + randomHex), N - ONE) + ONE, q = mulG(d);
    return { pub: b64([4].concat(bytes32(q[0]), bytes32(q[1]))), priv: b64(bytes32(d)) };
  }
  function sign(message, priv, sha256Bytes, randomHex) {
    var d = num(unb64(priv)), z = num(sha256Bytes(message));
    if (d <= ZERO || d >= N) throw new Error('金鑰格式不正確');
    for (var i = 0; ; i++) {
      // k 同時混入私鑰、訊息與亂數：就算亂數重複，不同訊息也不會用到同一個 k
      var seed = [d.toString(16), z.toString(16), randomHex || '', i].join('|');
      var k = mod(BigInt('0x' + hexOf(sha256Bytes('a|' + seed)) + hexOf(sha256Bytes('b|' + seed))), N - ONE) + ONE;
      var r = mod(mulG(k)[0], N), s = mod(inv(k, N) * (z + r * d), N);
      if (r !== ZERO && s !== ZERO) return b64(bytes32(r).concat(bytes32(s)));
    }
  }
  function origin(endpoint) {
    var m = /^https:\/\/[a-z0-9.-]+(?=\/)/.exec(endpoint);
    if (!m) throw new Error('推播網址不正確');
    return m[0];
  }
  // 同一個 origin 的裝置可以共用同一個回傳值，直到過期
  function vapid(endpoint, keys, subject, nowMs, sha256Bytes, randomHex) {
    var body = { aud: origin(endpoint), exp: Math.floor(nowMs / 1000) + HOURS_12, sub: subject };
    var head = b64(utf8('{"typ":"JWT","alg":"ES256"}')) + '.' + b64(utf8(JSON.stringify(body)));
    return 'vapid t=' + head + '.' + sign(head, keys.priv, sha256Bytes, randomHex) + ', k=' + keys.pub;
  }
  return { keypair: keypair, vapid: vapid, origin: origin };
})();
if (typeof module !== 'undefined') module.exports = PushSign;

