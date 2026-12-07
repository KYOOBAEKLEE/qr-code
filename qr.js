// QR 내용 만들기(와이파이·연락처·문자) + 모듈 행렬·SVG·대비 검사. 인코딩은 qrcode.js(Kazuhiko Arase, MIT).
// 자체검사: JSQR=<jsqr 경로> node qr.js  (만든 QR을 jsQR로 다시 읽어 원문과 같은지 확인)
var esc = function (s) { return String(s).replace(/([\\;,:"])/g, '\\$1'); }; // ZXing MECARD/WIFI 규칙
function wifi(ssid, pass, type, hidden) {
  if (!ssid) throw new Error('와이파이 이름(SSID)을 입력해 주세요');
  if (type !== 'nopass' && !pass) throw new Error('비밀번호를 입력하거나 보안 방식을 \'없음\'으로 바꿔 주세요');
  return 'WIFI:T:' + type + ';S:' + esc(ssid) + ';' + (type === 'nopass' ? '' : 'P:' + esc(pass) + ';') + (hidden ? 'H:true;' : '') + ';';
}
var vesc = function (s) { return String(s).replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n'); }; // RFC 6350 3.4
function vcard(c) {
  if (!c.name && !c.tel) throw new Error('이름이나 전화번호 중 하나는 입력해 주세요');
  var L = ['BEGIN:VCARD', 'VERSION:3.0', 'N:' + vesc(c.name || ''), 'FN:' + vesc(c.name || c.tel)];
  if (c.org) L.push('ORG:' + vesc(c.org));
  if (c.title) L.push('TITLE:' + vesc(c.title));
  if (c.tel) L.push('TEL;TYPE=CELL:' + c.tel.replace(/[^\d+]/g, ''));
  if (c.email) L.push('EMAIL:' + c.email.trim());
  if (c.url) L.push('URL:' + c.url.trim());
  L.push('END:VCARD');
  return L.join('\r\n');
}
function sms(tel, body) {
  tel = String(tel || '').replace(/[^\d+]/g, '');
  if (!tel) throw new Error('받는 번호를 입력해 주세요');
  return 'SMSTO:' + tel + ':' + (body || '');
}
function url(s) {
  s = String(s).trim();
  if (!s) throw new Error('주소를 입력해 주세요');
  return /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : 'https://' + s;
}
function encode(text, ecc) {
  if (!text) throw new Error('담을 내용을 입력해 주세요');
  var q = qrcode(0, ecc || 'M');
  q.addData(text, 'Byte');
  try { q.make(); } catch (e) { throw new Error('내용이 너무 깁니다(M 수준에서 한글 약 770자·영문 2,331자 이하). 오류 복원 수준을 낮추거나 줄여 주세요'); }
  return q;
}
function svg(q, margin, fg, bg) {
  var n = q.getModuleCount(), w = n + margin * 2, d = '';
  for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) d += 'M' + (c + margin) + ' ' + (r + margin) + 'h1v1h-1z';
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + w + '" shape-rendering="crispEdges"><rect width="' + w + '" height="' + w + '" fill="' + bg + '"/><path d="' + d + '" fill="' + fg + '"/></svg>';
}
function lum(hex) {
  var v = [1, 3, 5].map(function (i) { var c = parseInt(hex.substr(i, 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}
function contrast(fg, bg) { var a = lum(fg), b = lum(bg); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); } // WCAG 2 대비비

if (typeof module !== 'undefined') {
  global.qrcode = require('./qrcode.js');
  qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
  module.exports = { wifi: wifi, vcard: vcard, sms: sms, url: url, encode: encode, svg: svg, contrast: contrast };
  if (require.main === module) {
    var assert = require('assert');
    assert.strictEqual(wifi('집 와이파이', 'a;b:c', 'WPA', false), 'WIFI:T:WPA;S:집 와이파이;P:a\\;b\\:c;;');
    assert.strictEqual(wifi('Cafe', '', 'nopass', true), 'WIFI:T:nopass;S:Cafe;H:true;;');
    assert.throws(function () { wifi('x', '', 'WPA'); });
    assert.strictEqual(sms('010-1234-5678', '도착'), 'SMSTO:01012345678:도착');
    assert.strictEqual(url('naver.com'), 'https://naver.com');
    assert.strictEqual(url('tel:010'), 'tel:010');
    assert.ok(vcard({ name: '홍길동', tel: '010-1234-5678', org: 'A,B' }).indexOf('ORG:A\\,B\r\nTEL;TYPE=CELL:01012345678') > 0);
    assert.ok(Math.abs(contrast('#000000', '#ffffff') - 21) < 1e-9 && contrast('#777777', '#777777') === 1);
    // 공식 용량표(ISO/IEC 18004 표7): 40-L 바이트 2,953, 40-H 1,273
    encode('a'.repeat(2953), 'L'); assert.throws(function () { encode('a'.repeat(2954), 'L'); });
    encode('a'.repeat(1273), 'H'); assert.throws(function () { encode('a'.repeat(1274), 'H'); });
    assert.strictEqual(encode('a'.repeat(17), 'L').getModuleCount(), 21); // 1-L 바이트 17자 → 21×21
    assert.strictEqual(encode('a'.repeat(18), 'L').getModuleCount(), 25);
    var jsQR = require(process.env.JSQR || 'jsqr'), n = 0;
    var cases = ['https://kyoobaeklee.github.io/qr-code/', '안녕하세요 QR 코드 테스트 😀', wifi('집 와이파이', 'p@ss;word', 'WPA', false),
      vcard({ name: '홍길동', tel: '010-1234-5678', email: 'a@b.kr', org: '마노' }), sms('01012345678', '지금 출발'), '가'.repeat(600)];
    cases.forEach(function (t) {
      ['L', 'M', 'Q', 'H'].forEach(function (ecc) {
        var q; try { q = encode(t, ecc); } catch (e) { if (t.length > 500 && ecc !== 'L') return; throw e; }
        var m = q.getModuleCount(), s = 4, w = (m + 8) * s, px = new Uint8ClampedArray(w * w * 4).fill(255);
        for (var r = 0; r < m; r++) for (var c = 0; c < m; c++) if (q.isDark(r, c))
          for (var y = 0; y < s; y++) for (var x = 0; x < s; x++) { var i = (((r + 4) * s + y) * w + (c + 4) * s + x) * 4; px[i] = px[i + 1] = px[i + 2] = 0; }
        var got = jsQR(px, w, w);
        assert.ok(got, 'decode 실패 ' + ecc); assert.strictEqual(got.data, t); n++;
      });
    });
    console.log('qr.js 자체검사 통과: 내용 형식·용량표·대비, jsQR 왕복 ' + n + '건');
  }
}
