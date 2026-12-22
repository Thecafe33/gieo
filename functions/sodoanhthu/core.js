'use strict';
// Sổ doanh thu (S1a-HKD) — phần lõi, không phụ thuộc Firebase / Google (để test bằng đồ giả).
// Kế hoạch: docs/KE_HOACH_SO_DOANH_THU_21-12.md
//
// 1) Tính doanh thu một ngày của từng quán — GIỮ NGUYÊN cách tính đang dùng:
//    - The cafe 33: y như checkAndSyncDailyRevenue cũ của pos.html (chỉ đồ uống: bỏ món ăn vặt / đồ ăn / snack
//      và dòng «Khác» / «Phí» / «1h bed» / «nợ cũ»); đơn tổng ≤ 0 bỏ qua.
//    - XOFA: y như trang «Ghi doanh thu cũ» (XOLIFA): bỏ món isFood; đơn không có itemsArray → total − foodTotal.
//    - Gieo Gieo: doanh thu thực = Σ total mọi bill của ngày (y như aggregateOrders của quanlygieo — lai_lo).
// 2) Lập lệnh ghi Sheet: tìm dòng theo GIÁ TRỊ NGÀY (số serial của Sheets), cả cột B — không giới hạn 200 dòng
//    như hàm cũ (lỗi chèn sai chỗ + lặp dòng từ khi sổ dài quá 200 dòng). Ngày đã có → ghi đè; chưa có → chèn
//    đúng chỗ theo thứ tự ngày, trước dòng «Tổng cộng».

const MONTH_KEYS = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
const pad = n => String(n).padStart(2, '0');

class LoiSo extends Error {
  constructor(ma, http, chiTiet) { super(ma); this.ma = ma; this.http = http || 400; if (chiTiet) this.chiTiet = chiTiet; }
}

function kiemNgay(k) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(k || ''))) throw new LoiSo('ngay_khong_hop_le');
  const [y, m, d] = k.split('-').map(Number), t = new Date(Date.UTC(y, m - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) throw new LoiSo('ngay_khong_hop_le');
  return k;
}
function phanNgay(k) {
  const [y, m, d] = k.split('-').map(Number);
  return { y, m, d, yyyy: String(y), mon: MONTH_KEYS[m - 1], dd: pad(d), mm: pad(m), chu: `${pad(d)}/${pad(m)}/${y}` };
}
// Số serial ngày của Google Sheets (mốc 30/12/1899).
function serialNgay(k) { const { y, m, d } = phanNgay(k); return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000); }
function ngayCuaSerial(s) { const t = new Date(Date.UTC(1899, 11, 30) + Math.round(Number(s)) * 86400000); return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`; }
function congNgay(k, n) { const { y, m, d } = phanNgay(k), t = new Date(Date.UTC(y, m - 1, d + n)); return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`; }
// Ngày theo giờ Việt Nam của một mốc thời gian (ms hoặc chuỗi ISO).
function ngayVN(v) {
  const t = typeof v === 'number' ? v : Date.parse(v);
  if (!Number.isFinite(t)) return null;
  const x = new Date(t + 7 * 3600000);
  return `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}`;
}

// ---- The cafe 33 ----
function laDongKhac(name, size) {   // = _isKhacLine của pos.html
  const n = String(name || '').trim().toLowerCase();
  return String(size || '').trim().toLowerCase() === 'phí' || n.indexOf('nợ cũ') === 0 || n.indexOf('phí ') === 0 || n.indexOf('1h bed') === 0;
}
function tinhTC33(orders, menu) {
  const ds = (menu || []).filter(Boolean);
  let tong = 0;
  (orders || []).forEach(o => {
    if (!o) return;
    const amount = Number(o.total) || 0;
    if (amount <= 0) return;
    if (Array.isArray(o.itemsArray)) {
      o.itemsArray.forEach(item => {
        if (!item) return;
        const ten = String(item.name || '').toLowerCase();
        const m = ds.find(x => String(x.name || '').toLowerCase() === ten);
        const type = m ? String(m.type || '').toLowerCase() : '';
        const anVat = type.includes('ăn vặt') || type.includes('đồ ăn') || type.includes('snack');
        const khac = type.includes('khác') || type === 'khac' || laDongKhac(item.name, item.size);
        if (anVat || khac) return;
        const gia = item.price > 0 ? item.price : (m ? (m.priceM || m.priceL) : 0);
        tong += (Number(gia) || 0) * (item.qty || 1);
      });
    } else if (o.items) {
      tong += amount;
    }
  });
  return Math.round(tong);
}

// ---- XOFA (hộ kinh doanh XOLIFA) ----
function tinhXofa(orders) {
  let tong = 0;
  (orders || []).forEach(o => {
    if (!o) return;
    if (Array.isArray(o.itemsArray)) {
      o.itemsArray.forEach(item => {
        if (!item || item.isFood === true) return;
        tong += (Number(item.price) || 0) * (Number(item.qty) || 1);
      });
    } else {
      tong += (Number(o.total) || 0) - (Number(o.foodTotal) || 0);
    }
  });
  return Math.round(tong);
}

// ---- Gieo Gieo ----
function tinhGieo(orders) { return Math.round((orders || []).reduce((s, o) => s + ((o && Number(o.total)) || 0), 0)); }

// Gộp đơn RT + archive theo mã bill (RT thắng). Đường dẫn RT của XOFA / Gieo không có năm → chỉ nhận bill đúng năm.
function gopDon(archive, rt, nam) {
  const byKey = Object.assign({}, archive || {});
  Object.entries(rt || {}).forEach(([k, o]) => { if (o && (!o.date || String(String(o.date).split('/')[2]) === String(nam))) byKey[k] = o; });
  return Object.values(byKey).filter(Boolean);
}

// Số ngày 0đ ở ĐẦU danh sách (quán chưa mở) — trang ghi bù bỏ các ngày này; ngày nghỉ giữa chừng vẫn ghi 0.
function soNgayDauKhong(muc) { const i = (muc || []).findIndex(m => Number(m.soTien) !== 0); return i < 0 ? (muc || []).length : i; }

// ---- Ghi Sheet ----
const MO_TA = k => { const p = phanNgay(k); return `Doanh thu bán hàng hoá ngày ${p.dd}/${p.mm}`; };
// Định dạng y như dòng dữ liệu sẵn có của Sổ (viền mảnh, Times New Roman, căn giữa) — ghi đủ để dòng chèn ngay dưới dòng
// tiêu đề (tab mới chưa có dòng nào) không mượn định dạng của tiêu đề / Tổng cộng.
const VIEN = { style: 'SOLID', width: 1 };
const KHUNG = (co, them) => Object.assign({ borders: { top: VIEN, bottom: VIEN, left: VIEN, right: VIEN }, horizontalAlignment: 'CENTER',
  verticalAlignment: 'MIDDLE', wrapStrategy: 'WRAP', textFormat: { fontFamily: 'Times New Roman', fontSize: co } }, them || {});
const DINH_DANG_NGAY = KHUNG(11, { numberFormat: { type: 'DATE', pattern: 'dd"/"mm"/"yyyy' } });
const DINH_DANG_CHU = KHUNG(12);
const DINH_DANG_TIEN = KHUNG(12, { numberFormat: { type: 'CURRENCY', pattern: '#,##0\\ [$đ-42A]' } });
const thuong = v => String(v == null ? '' : v).normalize('NFC').trim().toLowerCase();

// rows: giá trị KHÔNG định dạng của cột B:C từ dòng 1 (values.get … valueRenderOption=UNFORMATTED_VALUE).
// Trả { batDau, tongCong, dong: [{ serial, dong }] } — số dòng tính từ 1.
function docBang(rows) {
  let tieuDe = -1, tongCong = -1;
  (rows || []).forEach((r, i) => {
    const b = thuong(r && r[0]), c = thuong(r && r[1]);
    if (tieuDe < 0 && (b === 'ngày tháng' || c === 'diễn giải')) tieuDe = i + 1;
    if (tieuDe > 0 && tongCong < 0 && i + 1 > tieuDe && (b.includes('tổng cộng') || c.includes('tổng cộng'))) tongCong = i + 1;
  });
  if (tieuDe < 0) throw new LoiSo('sheet_thieu_tieu_de', 500);
  if (tongCong < 0) throw new LoiSo('sheet_thieu_tong_cong', 500);
  const dong = [];
  for (let i = tieuDe; i < tongCong - 1; i++) {
    const v = rows[i] && rows[i][0];
    if (typeof v === 'number' && Number.isFinite(v)) dong.push({ serial: Math.round(v), dong: i + 1 });
  }
  return { tieuDe, tongCong, dong };
}

// Lập danh sách request batchUpdate cho một tab.
// muc: [{ ngay:'YYYY-MM-DD', soTien:number }] hoặc [{ ngay, congThuc:(dong)=>'=…' }] (tab chung).
// chiThem: true → ngày đã có thì KHÔNG đụng (dùng cho tab chung: chỉ cần có dòng + công thức).
function lapLenh(sheetId, rows, muc, chiThem) {
  const bang = docBang(rows), req = [], ketQua = [];
  const dong = bang.dong.map(x => ({ ...x }));   // mô hình trong bộ nhớ, dịch theo từng lần chèn
  let tongCong = bang.tongCong;
  const giaTri = (m, so) => m.congThuc ? { formulaValue: m.congThuc(so) } : { numberValue: Math.round(Number(m.soTien) || 0) };
  [...muc].sort((a, b) => a.ngay.localeCompare(b.ngay)).forEach(m => {
    const s = serialNgay(m.ngay), trung = dong.filter(x => x.serial === s);
    if (trung.length) {
      const so = trung[0].dong;
      if (!chiThem || m.congThuc) {
        req.push({ updateCells: { start: { sheetId, rowIndex: so - 1, columnIndex: 3 }, rows: [{ values: [{ userEnteredValue: giaTri(m, so) }] }], fields: 'userEnteredValue' } });
      }
      ketQua.push({ ngay: m.ngay, dong: so, cach: 'ghi_de', trung: trung.length > 1 ? trung.map(x => x.dong) : undefined });
      return;
    }
    const sau = dong.find(x => x.serial > s), so = sau ? sau.dong : tongCong;   // dòng mới chiếm chỗ của dòng «sau»
    const truocLaDuLieu = dong.some(x => x.dong === so - 1);
    req.push({ insertDimension: { range: { sheetId, dimension: 'ROWS', startIndex: so - 1, endIndex: so }, inheritFromBefore: truocLaDuLieu } });
    req.push({ updateCells: { start: { sheetId, rowIndex: so - 1, columnIndex: 1 }, rows: [{ values: [
      { userEnteredValue: { numberValue: s }, userEnteredFormat: DINH_DANG_NGAY },
      { userEnteredValue: { stringValue: MO_TA(m.ngay) }, userEnteredFormat: DINH_DANG_CHU },
      { userEnteredValue: giaTri(m, so), userEnteredFormat: DINH_DANG_TIEN }
    ] }], fields: 'userEnteredValue,userEnteredFormat' } });
    dong.forEach(x => { if (x.dong >= so) x.dong++; });
    tongCong++;
    dong.push({ serial: s, dong: so });
    dong.sort((a, b) => a.dong - b.dong);
    ketQua.push({ ngay: m.ngay, dong: so, cach: 'chen' });
  });
  return { req, ketQua };
}

// [CHẶN GHI ĐÈ 0Đ 22/12] Ngày tính ra 0đ trong khi sổ đang có số khác 0 → trả [{ ngay, soCu }] để hỏi lại, không ghi đè.
// Thường là đơn của ngày đó không còn trên máy chủ (đã dọn / đọc thiếu), không phải quán không bán.
// rows: cột B:D từ dòng 1. Ô tiền không phải số (chữ, công thức lỗi) nhưng có nội dung → cũng hỏi lại.
function ngayVe0(rows, muc) {
  const cu = {};
  docBang(rows).dong.forEach(x => {
    const v = rows[x.dong - 1][2];
    if (v == null || v === '' || v === 0) return;
    if (!(x.serial in cu)) cu[x.serial] = v;
  });
  return (muc || []).filter(m => !m.congThuc && Math.round(Number(m.soTien) || 0) === 0 && serialNgay(m.ngay) in cu)
    .map(m => ({ ngay: m.ngay, soCu: cu[serialNgay(m.ngay)] }));
}

// Công thức tab chung (HKD The cafe 33) = tổng các tab thành phần theo đúng ngày ở cột B của dòng đó.
// Dấu ngăn đối số theo vùng (locale) của file: Sổ dùng vi_VN → «;» (thử 21/12: dấu «,» ra #ERROR!).
function dauNgan(locale) { return /^(en|ja|zh|ko|th|he|iw|hi|ms|fil|tl)(_|$)/i.test(String(locale || '')) ? ',' : ';'; }
function congThucChung(tabs, locale) {
  const q = t => `'${String(t).replace(/'/g, "''")}'`, n = dauNgan(locale);
  return dong => '=' + tabs.map(t => `SUMIFS(${q(t)}!$D:$D${n}${q(t)}!$B:$B${n}$B${dong})`).join('+');
}


// ---- Mỗi năm một bộ tab (21/12): tên tab = «<tên gốc> <năm>», ví dụ «The cafe 33 2026», «S1a-HKD 2027». ----
const tenTab = (goc, nam) => `${goc} ${nam}`;
// Chia danh sách ngày / mục theo năm: { '2026': [...], '2027': [...] } (giữ thứ tự).
function chiaNam(list, layNgay) {
  const out = {};
  (list || []).forEach(x => { const y = String(layNgay ? layNgay(x) : x).slice(0, 4); (out[y] = out[y] || []).push(x); });
  return out;
}
// Tab nguồn để tạo tab năm mới: tab «<gốc> <năm>» gần nhất TRƯỚC năm cần tạo (chép khung đầu trang).
function tabNguon(tieuDeCac, goc, nam) {
  let tot = null;
  (tieuDeCac || []).forEach(t => {
    const m = new RegExp('^' + goc.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' (\\d{4})$').exec(t);
    if (m && Number(m[1]) < Number(nam) && (!tot || Number(m[1]) > tot.nam)) tot = { ten: t, nam: Number(m[1]) };
  });
  return tot;
}
// Lệnh dọn tab vừa nhân bản thành tab năm mới: xoá các dòng số liệu, Tổng cộng = công thức cộng phần thân
// (không phụ thuộc số dòng), «Kỳ kê khai: <năm>».
function lenhDonTabNam(sheetId, rows, nam, locale) {
  const bang = docBang(rows), req = [], n = dauNgan(locale), dau = bang.tieuDe + 1;
  if (bang.tongCong - 1 > bang.tieuDe) req.push({ deleteDimension: { range: { sheetId, dimension: 'ROWS', startIndex: bang.tieuDe, endIndex: bang.tongCong - 1 } } });
  const tc = bang.tieuDe + 1;   // dòng Tổng cộng sau khi xoá (ngay dưới tiêu đề)
  req.push({ updateCells: { start: { sheetId, rowIndex: tc - 1, columnIndex: 3 }, rows: [{ values: [{
    userEnteredValue: { formulaValue: `=IF(ROW()>${dau}${n}SUM(INDIRECT("D${dau}:D"&(ROW()-1)))${n}0)` }, userEnteredFormat: { numberFormat: DINH_DANG_TIEN.numberFormat } }] }],
    fields: 'userEnteredValue,userEnteredFormat.numberFormat' } });   // giữ viền / chữ của dòng Tổng cộng tab nguồn, chỉ đặt định dạng tiền
  req.push({ findReplace: { find: 'Kỳ kê khai:\\s*\\d{4}', replacement: `Kỳ kê khai: ${nam}`, searchByRegex: true, sheetId } });
  return req;
}

module.exports = {
  MONTH_KEYS, LoiSo, kiemNgay, phanNgay, serialNgay, ngayCuaSerial, congNgay, ngayVN,
  laDongKhac, tinhTC33, tinhXofa, tinhGieo, gopDon, soNgayDauKhong, docBang, lapLenh, ngayVe0, dauNgan, congThucChung, MO_TA,
  tenTab, chiaNam, tabNguon, lenhDonTabNam
};
