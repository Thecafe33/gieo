// Kiểm logic thuần của music33.html (trang khách chọn nhạc TC33): tách link YouTube, từ cấm ĐÚNG DẤU, đếm lượt 3 bài / 60 phút,
// hàng chờ, SĐT. music33.html KHÔNG có ghi chú (chủ dự án 16/12: khách xem được mã nguồn) → nạp khối «var M33 = (function () {» … «})();».
//   node tests/music33.test.js
'use strict';
const fs = require('fs'), path = require('path');
const acorn = require('acorn');
const src = fs.readFileSync(path.join(__dirname, '..', 'music33.html'), 'utf8');
const a = src.indexOf('var M33 = (function () {'), b = a < 0 ? -1 : src.indexOf('\n})();', a);
if (a < 0 || b < 0) { console.log('FAIL thiếu khối var M33'); process.exit(1); }
const M33 = new Function(src.slice(a, b + 6) + '\nreturn M33;')();
let hong = 0;
function chk(dk, ten) { console.log((dk ? 'ok   ' : 'FAIL ') + ten); if (!dk) hong++; }

// ---- trang khách không có ghi chú (không lộ thông tin hệ thống) ----
{
  let soGhiChu = 0;
  src.replace(/<script>([\s\S]*?)<\/script>/g, (m, js) => { acorn.parse(js, { ecmaVersion: 2022, onComment: () => soGhiChu++ }); return m; });
  src.replace(/<style>([\s\S]*?)<\/style>/g, (m, css) => { soGhiChu += (css.match(/\/\*/g) || []).length; return m; });
  soGhiChu += (src.match(/<!--/g) || []).length;
  chk(soGhiChu === 0, 'music33.html không có ghi chú nào (HTML / CSS / JS) — hiện có ' + soGhiChu);
  chk(!/manage|index\.html|posgieo|quanlygieo|docs\/|tests\/|tools\//i.test(src), 'music33.html không nhắc file / thư mục khác của hệ thống');
}

// ---- tách link ----
const ID = 'AWkpVTf_iS8';
[ID, 'https://youtu.be/' + ID, 'youtu.be/' + ID + '?si=abc', 'https://www.youtube.com/watch?v=' + ID + '&list=x', 'https://m.youtube.com/watch?v=' + ID,
 'https://music.youtube.com/watch?v=' + ID, 'https://www.youtube.com/shorts/' + ID, 'https://www.youtube.com/embed/' + ID, 'https://youtube.com/live/' + ID,
 'www.youtube.com/watch?v=' + ID, '  https://youtu.be/' + ID + '  '].forEach(l => chk(M33.ytId(l) === ID, 'nhận link: ' + l.trim()));
['', 'xin chào', 'https://vimeo.com/123', 'https://youtube.com/watch?v=ngắn', 'https://evil.com/watch?v=' + ID, 'javascript:alert(1)']
  .forEach(l => chk(M33.ytId(l) === '', 'từ chối: «' + l + '»'));

// ---- từ cấm đúng dấu ----
const bo = M33.dungBoLoc([]);
const cam = (t, kenh) => M33.timTuCam([t, kenh || ''], bo);
chk(cam('Rap Việt Mùa 3 - Tập 1'), 'cấm «rap»');
chk(cam('RAP VIỆT') && cam('rap'), 'không phân biệt hoa thường');
chk(!cam('Trap Queen') || cam('Trap Queen').tu === 'trap', '«trap» không khớp nhầm «rap»');
chk(!cam('Therapy'), '«therapy» không khớp «rap»');
chk(cam('Lạc Trôi (Remix)') && cam('Lạc Trôi (Remix)').tu === 'remix', 'cấm «remix» trong ngoặc');
chk(cam('UK DRILL TYPE BEAT'), 'cấm «drill»');
chk(cam('Nhạc đám cưới 2026'), 'cấm cụm «đám cưới»');
chk(cam('nhạc  đám   cưới'), 'cụm nhiều khoảng trắng vẫn khớp');
chk(!cam('Đám cười vui vẻ'), '«đám cười» (khác dấu) KHÔNG cấm');
chk(!cam('Cuối tuần đám đông'), 'không khớp lẻ chữ «đám»');
chk(cam('Mày là ai') && cam('Mày là ai').loai === 'tuc', 'cấm «mày» (thô tục)');
['Máy bay giấy', 'Mây trắng', 'Một ngày may mắn', 'Em gái mưa'].forEach(t => chk(!cam(t), 'không cấm: ' + t));
chk(cam('Tao và em'), 'cấm «tao»');
['Tạo ra kỷ niệm', 'Táo xanh', 'Tào Tháo', 'Taobao review'].forEach(t => chk(!cam(t), 'không cấm: ' + t));
chk(cam('Bài hát', 'DJ Hoàng Mix'), 'xét cả tên kênh («dj»)');
chk(cam('Nhạc sàn cực căng'), 'cấm «nhạc sàn»');
// chuỗi tổ hợp (NFD) như nhiều tiêu đề copy trên mạng
chk(cam('Đám cưới nhé'.normalize('NFD')), 'tiêu đề dạng NFD vẫn khớp');
chk(!cam('Nàng Thơ - Hoàng Dũng') && !cam('See Tình - Hoàng Thuỳ Linh') && !cam('Lofi chill buổi sáng'), 'bài bình thường đi qua');
const bo2 = M33.dungBoLoc(['Sơn Tùng', 'bolero']);
chk(M33.timTuCam(['Chúng Ta Của Hiện Tại', 'Sơn Tùng M-TP Official'], bo2), 'từ thêm từ manage (tên nghệ sĩ) có hiệu lực');
chk(!M33.timTuCam(['Sơn tung hoành'], bo2) || false, 'từ thêm cũng so đúng dấu («Sơn tung» ≠ «Sơn Tùng»)');
chk(M33.timTuCam(['Fuck it'], bo).loai === 'tuc' && M33.timTuCam(['đm cuộc đời'], bo).loai === 'tuc', 'thô tục báo loại tuc');

// ---- đếm lượt ----
const T = 1e12, P = 60e3;
let l = M33.demLuot([T - 10 * P, T - 20 * P], T);
chk(l.daDung === 2 && l.conLai === 1 && !l.het, '2 bài trong giờ → còn 1 lượt');
l = M33.demLuot([T - 10 * P, T - 20 * P, T - 30 * P], T);
chk(l.het && l.guiLuc === T - 30 * P + 60 * P, '3 bài → hết lượt, gửi lại sau bài cũ nhất + 60 phút');
l = M33.demLuot([T - 61 * P, T - 70 * P, T - 5 * P], T);
chk(!l.het && l.daDung === 1, 'bài quá 60 phút không tính');
l = M33.demLuot([T - 1 * P, T - 2 * P, T - 3 * P, T - 4 * P], T);
chk(l.het && l.guiLuc === T - 3 * P + 60 * P, '4 bài → lượt mở khi bài thứ 3 gần nhất hết hạn');

// ---- hàng chờ ----
const yc = { a: { vid: ID, tt: 'cho', luc: 3, dai: 200 }, b: { vid: ID, tt: 'cho', luc: 1, dai: 100 }, c: { vid: ID, tt: 'chan', luc: 2, dai: 50 },
  d: { vid: ID, tt: 'xong', luc: 0, dai: 50 }, e: { vid: 'xấu', tt: 'cho', luc: 4, dai: 10 } };
let hc = M33.hangCho(yc, { nguon: 'khach' }, 90);
chk(hc.map(v => v.id).join() === 'b,a', 'chỉ bài chờ, theo thời điểm gửi, bỏ mã video xấu');
chk(hc[0].choGiay === 90 && hc[1].choGiay === 190, 'đang phát bài khách → chờ hết bài rồi cộng dồn');
hc = M33.hangCho(yc, { nguon: 'quan' }, 90);
chk(hc[0].choGiay === 0, 'đang phát list quán → bài khách đầu tiên không phải chờ bài quán');

// ---- SĐT, hiển thị ----
chk(M33.chuanSdt('0912 345 678') === '0912345678' && M33.chuanSdt('+84 912 345 678') === '0912345678' && M33.chuanSdt('84912345678') === '0912345678', 'chuẩn hoá SĐT');
chk(M33.sdtHopLe('0912345678') && !M33.sdtHopLe('912345678') && !M33.sdtHopLe('09123'), 'SĐT hợp lệ / không hợp lệ');
chk(M33.sdtAn('0912345678') === '0912•••678', 'che SĐT');
chk(M33.phut(65) === '1:05' && M33.phut(3730) === '1:02:10', 'định dạng thời lượng');
chk(M33.esc('<img onerror=x>"\'&') === '&lt;img onerror=x&gt;&quot;&#39;&amp;', 'escape');

console.log(hong ? 'SOME FAIL' : 'ALL PASS');
process.exit(hong ? 1 : 0);
