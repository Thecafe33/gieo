// Kiểm logic thuần của nhac_quan.v6.js (khung nhạc quán TC33 trong manage.html — docs/KE_HOACH_NHAC_TC33_16-12.md):
// bài khách chen list quán sau 5 giây, bài khách không cắt nhau, list quán thứ tự / ngẫu nhiên.   node tests/nhac_quan.test.js
'use strict';
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'nhac_quan.v6.js'), 'utf8');
const a = src.indexOf('// [NQ-THUAN-BAT-DAU]'), b = src.indexOf('// [NQ-THUAN-KET-THUC]');
if (a < 0 || b < 0) { console.log('FAIL thiếu mốc NQ-THUAN'); process.exit(1); }
const NQT = new Function(src.slice(a, b) + '\nreturn NQT;')();
let hong = 0;
function chk(dk, ten) { console.log((dk ? 'ok   ' : 'FAIL ') + ten); if (!dk) hong++; }

const T = 1e12, yc = {
  a: { vid: 'aaaaaaaaaa1', luc: T - 60000, tt: 'xong' },
  b: { vid: 'bbbbbbbbbb1', luc: T - 3000, tt: 'cho' },     // mới gửi 3 giây
  c: { vid: 'cccccccccc1', luc: T - 20000, tt: 'cho' },    // gửi 20 giây trước
  d: { vid: 'dddddddddd1', luc: T - 30000, tt: 'chan' },
  e: { vid: 'sai', luc: T - 40000, tt: 'cho' }             // mã video hỏng → bỏ
};
chk(NQT.choKhach(yc).map(v => v.id).join() === 'c,b', 'hàng chờ: chỉ bài «cho» hợp lệ, cũ nhất trước');

// quyết định
const quan = { nguon: 'quan' }, khach = { nguon: 'khach' };
chk(NQT.quyetDinh({ dang: quan, yeuCau: yc, bayGio: T }).id === 'c', 'đang phát list quán + bài khách đã chờ ≥ 5 giây → phát bài khách');
chk(NQT.quyetDinh({ dang: quan, yeuCau: { b: yc.b }, bayGio: T }).loai === 'giu', 'bài khách mới gửi < 5 giây → chưa cắt list quán');
chk(NQT.quyetDinh({ dang: quan, yeuCau: { b: yc.b }, bayGio: T + 2000 }).id === 'b', 'đủ 5 giây → cắt list quán');
chk(NQT.quyetDinh({ dang: khach, yeuCau: yc, bayGio: T }).loai === 'giu', 'bài khách KHÔNG cắt bài khách khác');
chk(NQT.quyetDinh({ dang: null, yeuCau: yc, bayGio: T }).id === 'c', 'hết bài → bài khách kế tiếp');
chk(NQT.quyetDinh({ dang: null, yeuCau: { b: yc.b }, bayGio: T }).loai === 'quan', 'hết bài, bài khách chưa đủ 5 giây → phát list quán (sẽ bị cắt sau)');
chk(NQT.quyetDinh({ dang: null, yeuCau: {}, bayGio: T }).loai === 'quan', 'không có yêu cầu → list quán');

// list quán
chk(NQT.quanKeTiep(0, 'thu_tu', -1) === -1, 'list trống → -1');
chk([-1, 0, 1, 2].map(v => NQT.quanKeTiep(3, 'thu_tu', v)).join() === '0,1,2,0', 'thứ tự: xoay vòng');
chk(NQT.quanKeTiep(3, 'thu_tu', 7) === 0, 'vị trí cũ quá list (đã xoá bài) → về đầu');
let khacCu = true, du = new Set();
for (let vt = 0; vt < 4; vt++) for (let r = 0; r < 1; r += 0.01) { const k = NQT.quanKeTiep(4, 'ngau_nhien', vt, r); if (k === vt || k < 0 || k > 3) khacCu = false; du.add(k); }
chk(khacCu && du.size === 4, 'ngẫu nhiên: luôn khác bài vừa phát, trong khoảng, phủ đủ list');
chk(NQT.quanKeTiep(1, 'ngau_nhien', 0, 0.5) === 0, 'ngẫu nhiên list 1 bài → bài đó');
chk(NQT.quanKeTiep(5, 'ngau_nhien', -1, 0.999) === 4, 'ngẫu nhiên chưa phát bài nào → trong khoảng');
chk(NQT.listQuan({ x: { vid: 'xxxxxxxxxx1', thuTu: 2 }, y: { vid: 'yyyyyyyyyy1', thuTu: 1 }, z: { vid: 'hong' } }).map(v => v.id).join() === 'y,x', 'list quán theo thuTu, bỏ link hỏng');

// tiện ích
chk(NQT.ytId('https://youtu.be/dQw4w9WgXcQ?si=1') === 'dQw4w9WgXcQ' && NQT.ytId('youtube.com/watch?v=dQw4w9WgXcQ') === 'dQw4w9WgXcQ' && NQT.ytId('abc') === '', 'tách link YouTube');
chk(NQT.phut(65) === '1:05' && NQT.phut(3730) === '1:02:10', 'định dạng phút');
chk(NQT.sdtDep('0912345678') === '0912 345 678', 'SĐT dễ đọc');
chk(NQT.esc('<b a="1">') === '&lt;b a=&quot;1&quot;&gt;', 'escape');
chk(NQT.urlAnh('https://firebasestorage.googleapis.com/v0/b/x/o/a.jpg?alt=media') && !NQT.urlAnh('javascript:1') && !NQT.urlAnh('https://x/a")') && !NQT.urlAnh('data:image/svg+xml;base64,PHN2Zz4=') && !NQT.urlAnh('data:image/jpeg;base64,AB")x') && !NQT.urlAnh('data:text/html;base64,AAAA'), 'ảnh quảng cáo: chỉ https, không ký tự phá CSS');
chk(NQT.urlAnh('data:image/jpeg;base64,/9j/4AAQSkZJRg==') === 'data:image/jpeg;base64,/9j/4AAQSkZJRg==', 'ảnh nhúng data:image/jpeg;base64 (khi Storage chặn) được nhận');

console.log(hong ? hong + ' FAIL' : 'ALL PASS');
process.exit(hong ? 1 : 0);
