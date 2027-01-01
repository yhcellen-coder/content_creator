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
