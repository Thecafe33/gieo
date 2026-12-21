// Sổ doanh thu (functions/sodoanhthu/core.js) — cách tính 3 quán + lệnh ghi Sheet (chạy lệnh trên bảng giả).
const C = require('../functions/sodoanhthu/core');
const cfg = require('../functions/sodoanhthu/cau_hinh.json');
let fail = 0;
const ok = (c, m) => { if (c) console.log('ok   ' + m); else { fail++; console.log('FAIL ' + m); } };

// ---- Ngày ----
ok(C.serialNgay('2026-07-09') === 46212 && C.serialNgay('2026-12-20') === 46376, 'serial ngày khớp số trong Sổ TC33 (09/07 = 46212, 20/12 = 46376)');
ok(C.ngayCuaSerial(46376) === '2026-12-20', 'serial → ngày');
ok(C.congNgay('2026-12-31', 1) === '2027-01-01', 'cộng ngày qua năm');
ok(C.ngayVN('2026-12-20T17:30:00Z') === '2026-12-21' && C.ngayVN(Date.UTC(2026, 11, 20, 16, 59)) === '2026-12-20', 'ngày theo giờ VN');
let nem = false; try { C.kiemNgay('2026-02-30'); } catch (e) { nem = e.ma === 'ngay_khong_hop_le'; } ok(nem, 'ngày không tồn tại bị từ chối');

// ---- The cafe 33: y như checkAndSyncDailyRevenue cũ ----
const menu = [{ name: 'Bạc xỉu', type: 'Cà phê', priceM: 25000 }, { name: 'Bánh tráng', type: 'Ăn vặt', priceM: 20000 }, { name: 'Phụ thu', type: 'Khác', priceM: 5000 }, { name: 'Không tên' }];
const tc = C.tinhTC33([
  { total: 90000, itemsArray: [{ name: 'Bạc xỉu', price: 25000, qty: 2 }, { name: 'Bánh tráng', price: 20000, qty: 1 }, { name: 'Phụ thu', price: 5000 }, { name: '1h bed giờ 3', price: 25000, size: 'Phí' }] },
  { total: 25000, itemsArray: [{ name: 'BẠC XỈU', price: 0, qty: 1 }] },          // giá 0 → lấy priceM của menu
  { total: 0, itemsArray: [{ name: 'Bạc xỉu', price: 25000 }] },                 // đơn tổng 0 → bỏ
  { total: 30000, items: 'x' },                                                  // đơn cũ không có itemsArray → cộng total
  { total: 15000, itemsArray: [{ name: 'Phí không đặt trước', price: 10000 }, { name: 'Nợ cũ', price: 5000 }] }
], menu);
ok(tc === 50000 + 25000 + 30000, 'TC33 chỉ tính đồ uống (bỏ ăn vặt / Khác / bed / phí / nợ cũ) = ' + tc);

// ---- XOFA: y như trang Ghi doanh thu XOLIFA ----
const xo = C.tinhXofa([
  { itemsArray: [{ price: 30000, qty: 2 }, { price: 40000, qty: 1, isFood: true }, { price: 20000 }] },
  { total: 100000, foodTotal: 35000 }
]);
ok(xo === 80000 + 65000, 'XOFA bỏ isFood, đơn cũ = total − foodTotal = ' + xo);

// ---- Gieo: Σ total ----
ok(C.tinhGieo([{ total: 45000 }, { total: '30000' }, null, {}]) === 75000, 'Gieo = Σ total mọi bill');
const gop = C.gopDon({ a: { total: 1, date: '20/12/2026' }, b: { total: 2 } }, { b: { total: 5, date: '20/12/2026' }, c: { total: 7, date: '20/12/2025' } }, '2026');
ok(gop.length === 2 && C.tinhGieo(gop) === 6, 'gộp archive + RT: RT thắng, bỏ bill khác năm');

ok(C.soNgayDauKhong([{ soTien: 0 }, { soTien: 0 }, { soTien: 5 }, { soTien: 0 }]) === 2 && C.soNgayDauKhong([{ soTien: 0 }]) === 1 && C.soNgayDauKhong([{ soTien: 3 }]) === 0, 'bỏ ngày 0đ đầu khoảng (quán chưa mở), giữ ngày nghỉ giữa chừng');

// ---- Bảng giả: áp lệnh batchUpdate lên mảng [B, C, D] ----
function bang(ngay, them) {
  const r = [['HỘ KINH DOANH'], [], [], [], [], ['', 'SỔ CHI TIẾT'], [], [], [], ['Ngày tháng', 'Diễn giải', 'Số tiền']];
  ngay.forEach(k => r.push([C.serialNgay(k), C.MO_TA(k), 1000]));
  (them || []).forEach(x => r.push(x));
  r.push(['', 'Tổng cộng', '=SUM']); r.push([]); r.push(['', '', 'Ngày ... tháng ... năm ...']);
  return r;
}
function ap(rows, req) {
  req.forEach(q => {
    if (q.insertDimension) rows.splice(q.insertDimension.range.startIndex, 0, ['', '', '']);
    else if (q.updateCells) {
      const { rowIndex, columnIndex } = q.updateCells.start, row = rows[rowIndex] = rows[rowIndex] || [];
      q.updateCells.rows[0].values.forEach((v, i) => { const u = v.userEnteredValue; row[columnIndex - 1 + i] = u.numberValue != null ? u.numberValue : u.stringValue != null ? u.stringValue : u.formulaValue; });
    }
  });
  return rows;
}
const ngayCua = rows => rows.filter(r => typeof r[0] === 'number').map(r => C.ngayCuaSerial(r[0]));
const tuDen = (a, b) => { const o = []; for (let k = a; k <= b; k = C.congNgay(k, 1)) o.push(k); return o; };

// Sổ dài hơn 200 dòng (lỗi cũ: chỉ đọc B1:C200 → chèn ở dòng 201 + lặp dòng)
let rows = bang(tuDen('2026-01-01', '2026-12-18'));
ok(rows.length > 360, 'bảng giả dài ' + rows.length + ' dòng (> 200)');
let { req, ketQua } = C.lapLenh(7, rows, [{ ngay: '2026-12-19', soTien: 1046000 }, { ngay: '2026-12-20', soTien: 530000 }]);
ap(rows, req);
let ds = ngayCua(rows);
ok(ds[ds.length - 1] === '2026-12-20' && ds[ds.length - 2] === '2026-12-19' && ketQua.every(k => k.cach === 'chen'), 'ngày mới chèn ĐÚNG cuối sổ, trước «Tổng cộng»');
ok(rows[rows.findIndex(r => r[1] === 'Tổng cộng') - 1][2] === 530000, 'số tiền 20/12 nằm ngay trên Tổng cộng');
// Ghi lại cùng ngày → ghi đè, không thêm dòng
const dai = rows.length;
({ req, ketQua } = C.lapLenh(7, rows, [{ ngay: '2026-12-20', soTien: 999 }]));
ap(rows, req);
ok(rows.length === dai && ketQua[0].cach === 'ghi_de' && rows.find(r => r[0] === C.serialNgay('2026-12-20'))[2] === 999, 'ghi lại cùng ngày = ghi đè, không lặp dòng');

// Chèn ngày bị thiếu giữa sổ + nhiều ngày một lượt, không theo thứ tự
rows = bang(['2026-06-01', '2026-06-03', '2026-06-06']);
({ req } = C.lapLenh(7, rows, [{ ngay: '2026-06-05', soTien: 5 }, { ngay: '2026-06-02', soTien: 2 }, { ngay: '2026-06-07', soTien: 7 }, { ngay: '2026-05-31', soTien: 31 }, { ngay: '2026-06-03', soTien: 33 }]));
ap(rows, req);
ds = ngayCua(rows);
ok(JSON.stringify(ds) === JSON.stringify(['2026-05-31', '2026-06-01', '2026-06-02', '2026-06-03', '2026-06-05', '2026-06-06', '2026-06-07']), 'chèn đúng thứ tự ngày (trước dòng đầu, giữa, cuối)');
ok(rows.find(r => r[0] === C.serialNgay('2026-06-03'))[2] === 33, 'ngày đã có được ghi đè số mới');

// Tab rỗng (Gieo Gieo mới tạo: chỉ tiêu đề + Tổng cộng)
rows = bang([]);
({ req } = C.lapLenh(7, rows, tuDen('2026-06-01', '2026-06-05').map((k, i) => ({ ngay: k, soTien: i }))));
ap(rows, req);
ok(ngayCua(rows).length === 5 && rows[10][1] === C.MO_TA('2026-06-01') && rows[15][1] === 'Tổng cộng', 'tab rỗng: chèn 5 ngày liền sau tiêu đề');
ok(req[0].insertDimension.inheritFromBefore === false && req[2].insertDimension.inheritFromBefore === true, 'dòng đầu không lấy định dạng của dòng tiêu đề');
ok(req[1].updateCells.fields === 'userEnteredValue,userEnteredFormat' && req[1].updateCells.rows[0].values.every(v => v.userEnteredFormat && v.userEnteredFormat.borders && v.userEnteredFormat.textFormat.fontFamily === 'Times New Roman'), 'dòng mới ghi đủ định dạng (viền, Times New Roman) như dòng cũ');

// Tab chung: công thức theo dòng của chính nó
rows = bang(['2026-12-18']);
const ct = C.congThucChung(cfg.chung.thanhPhan, 'vi_VN');
({ req } = C.lapLenh(7, rows, [{ ngay: '2026-12-18', congThuc: ct }, { ngay: '2026-12-19', congThuc: ct }]));
ap(rows, req);
ok(rows[10][2] === "=SUMIFS('The cafe 33'!$D:$D;'The cafe 33'!$B:$B;$B11)+SUMIFS('Gieo Gieo'!$D:$D;'Gieo Gieo'!$B:$B;$B11)", 'tab chung: dòng đã có đổi sang công thức của đúng dòng 11 (y hệt công thức đang có trong Sổ)');
ok(C.dauNgan('vi_VN') === ';' && C.dauNgan('en_US') === ',' && C.dauNgan('') === ';', 'dấu ngăn đối số theo vùng của file');
ok(String(rows[11][2]).endsWith('$B12)') && rows[12][1] === 'Tổng cộng', 'tab chung: dòng mới chèn có công thức dòng 12');

// Thiếu tiêu đề / Tổng cộng → báo lỗi, không ghi bừa
nem = false; try { C.lapLenh(7, [['a'], ['Ngày tháng', 'Diễn giải']], [{ ngay: '2026-01-01', soTien: 1 }]); } catch (e) { nem = e.ma === 'sheet_thieu_tong_cong'; }
ok(nem, 'sổ không có dòng Tổng cộng → báo lỗi');

// Cấu hình: TC33 + Gieo cùng file, có tab chung; XOFA file riêng, không chung
ok(cfg.so.tc33.file === cfg.chung.file && cfg.so.gg01.file === cfg.chung.file && cfg.so.xofa.file !== cfg.chung.file && !cfg.so.xofa.chung, 'cấu hình: HKD The cafe 33 = TC33 + Gieo; XOLIFA độc lập');
ok(cfg.chung.thanhPhan.includes(cfg.so.tc33.tab) && cfg.chung.thanhPhan.includes(cfg.so.gg01.tab), 'tab chung cộng đúng 2 tab thành phần');

console.log(fail ? 'SOME FAIL' : 'ALL PASS');
process.exit(fail ? 1 : 0);
