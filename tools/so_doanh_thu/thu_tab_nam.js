'use strict';
// Chạy thử functions/sodoanhthu/index.js với Firebase + Google Sheets GIẢ: ghi khoảng 30/12/2026 → 02/01/2027
// → tab 2027 tự tạo từ tab 2026 (xoá số liệu, Kỳ kê khai 2027), tab chung 2027 có công thức cộng tab 2027.
const Module = require('module');
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };

// ---- Sheets giả: mỗi tab = mảng hàng [B, C, D] (cột A bỏ) ----
const mk = (ky) => [[], [], [], [], [], ['SỔ'], ['Địa điểm'], [ky], [], ['Ngày tháng', 'Diễn giải', 'Số tiền']];
const files = {
  F1: { locale: 'vi_VN', tabs: [
    { id: 1, title: 'The cafe 33 2026', rows: mk('Kỳ kê khai: 2026').concat([[46385, 'x', 1], ['', 'Tổng cộng', '=SUM']]) },
    { id: 2, title: 'Gieo Gieo 2026', rows: mk('Kỳ kê khai: 2026').concat([[46385, 'x', 2], ['', 'Tổng cộng', '=SUM']]) },
    { id: 3, title: 'S1a-HKD 2026', rows: mk('Kỳ kê khai: 2026').concat([[46385, 'x', '=F'], ['', 'Tổng cộng', '=SUM']]) }] },
  F2: { locale: 'vi_VN', tabs: [{ id: 1, title: 'S1a-HKD 2026', rows: mk('Kỳ kê khai: 2026').concat([['', 'Tổng cộng', '=SUM']]) }] }
};
let nextId = 100;
function apply(f, r) {
  const tab = id => f.tabs.find(t => t.id === id);
  if (r.duplicateSheet) { const s = tab(r.duplicateSheet.sourceSheetId), n = { id: nextId++, title: r.duplicateSheet.newSheetName, rows: JSON.parse(JSON.stringify(s.rows)) }; f.tabs.splice(r.duplicateSheet.insertSheetIndex, 0, n); return { duplicateSheet: { properties: { sheetId: n.id } } }; }
  if (r.deleteDimension) { const g = r.deleteDimension.range; tab(g.sheetId).rows.splice(g.startIndex, g.endIndex - g.startIndex); return {}; }
  if (r.insertDimension) { const g = r.insertDimension.range; tab(g.sheetId).rows.splice(g.startIndex, 0, []); return {}; }
  if (r.findReplace) { const t = tab(r.findReplace.sheetId), re = new RegExp(r.findReplace.find); t.rows.forEach(row => row.forEach((v, i) => { if (typeof v === 'string' && re.test(v)) row[i] = v.replace(re, r.findReplace.replacement); })); return {}; }
  if (r.updateCells) { const st = r.updateCells.start, t = tab(st.sheetId); const row = t.rows[st.rowIndex] = t.rows[st.rowIndex] || [];
    r.updateCells.rows[0].values.forEach((v, j) => { const u = v.userEnteredValue; row[st.columnIndex - 1 + j] = u.numberValue != null ? u.numberValue : u.stringValue != null ? u.stringValue : u.formulaValue; }); return {}; }
  throw new Error('lệnh lạ ' + JSON.stringify(r));
}
const client = { request: async ({ url, method, data }) => {
  url = url.replace('https://sheets.googleapis.com/v4/spreadsheets/', '');
  const fid = url.split(/[?/:]/)[0], f = files[fid];
  if (url.includes(':batchUpdate')) return { data: { replies: data.requests.map(r => apply(f, r)) } };
  if (url.includes('/values/')) { const ten = decodeURIComponent(url.split('/values/')[1].split('?')[0]).replace(/^'(.*)'!B1:C$/, '$1').replace(/''/g, "'"); const t = f.tabs.find(x => x.title === ten); return { data: { values: t.rows.map(r => r.slice(0, 2)) } }; }
  return { data: { properties: { locale: f.locale }, sheets: f.tabs.map((t, i) => ({ properties: { sheetId: t.id, title: t.title, index: i } })) } };
} };
const stat = {};
const fakes = {
  'firebase-functions/v2/https': { onRequest: (o, h) => h },
  'firebase-admin/app': { initializeApp() {} },
  'firebase-admin/firestore': { getFirestore: () => { const col = c => ({ doc: d => ({ get: async () => ({ exists: false }), collection: x => col(c + '/' + d + '/' + x), _p: c + '/' + d }) }); return { collection: col, batch: () => ({ set(ref, v) { stat[ref._p] = v; }, commit: async () => {} }) }; } },
  'firebase-admin/database': { getDatabase: () => ({ ref: p => ({ once: async () => ({ val: () => (/orders_gieogieo\/(jan|dec)\/\d\d/.test(p) ? { a: { total: 10000, date: '' } } : null) }) }) }) },
  'firebase-admin/auth': { getAuth: () => ({ verifyIdToken: async () => ({ email: 'cafe33@xolifa.com' }) }) },
  'google-auth-library': { GoogleAuth: class { getClient() { return client; } getCredentials() { return { client_email: 'x' }; } } }
};
const goc = Module._load; Module._load = function (r, ...a) { return fakes[r] || goc.call(this, r, ...a); };
const cfg = require('../../functions/sodoanhthu/cau_hinh.json');
cfg.so.gg01.file = cfg.chung.file = cfg.so.tc33.file = 'F1'; cfg.so.xofa.file = 'F2';
const RealDate = Date; global.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [RealDate.UTC(2027, 0, 5)])); } static now() { return RealDate.UTC(2027, 0, 5); } };
const h = require('../../functions/sodoanhthu/index.js').gieoSoDoanhThu;
const goi = body => new Promise(res => { const out = { status(c) { this.c = c; return this; }, json(j) { res(Object.assign({ http: this.c || 200 }, j)); } };
  h({ method: 'POST', get: () => 'Bearer t', body }, out); });

(async () => {
  const kq = await goi({ viec: 'ghi', quan: 'gg01', tu: '2026-12-30', den: '2027-01-02' });
  ok(kq.ok && kq.ngay.length === 4, 'ghi 30/12/2026 → 02/01/2027 thành công: ' + JSON.stringify(kq).slice(0, 160));
  const F1 = files.F1, t = n => F1.tabs.find(x => x.title === n);
  ok(F1.tabs.map(x => x.title).join('|') === 'The cafe 33 2026|Gieo Gieo 2026|Gieo Gieo 2027|S1a-HKD 2026|S1a-HKD 2027', 'tự tạo «Gieo Gieo 2027» và «S1a-HKD 2027» cạnh tab 2026; không tạo tab TC33 2027 khi chưa cần: ' + F1.tabs.map(x => x.title).join('|'));
  const g26 = t('Gieo Gieo 2026').rows, g27 = t('Gieo Gieo 2027').rows;
  ok(g26.filter(r => typeof r[0] === 'number').length === 3 && g27.filter(r => typeof r[0] === 'number').length === 2, 'tab 2026 thêm 30–31/12 (giữ dòng cũ), tab 2027 chỉ có 01–02/01');
  ok(g27[7][0] === 'Kỳ kê khai: 2027' && g26[7][0] === 'Kỳ kê khai: 2026', 'tab 2027 ghi «Kỳ kê khai: 2027», tab 2026 không đổi');
  ok(g27[10][0] === 46388 && g27[12][1] === 'Tổng cộng' && String(g27[12][2]).startsWith('=IF(ROW()>11'), 'tab 2027: 01/01 ở dòng 11, Tổng cộng công thức cộng phần thân');
  const c27 = t('S1a-HKD 2027').rows;
  ok(String(c27[10][2]).includes("'The cafe 33 2027'!") && String(c27[10][2]).includes("'Gieo Gieo 2027'!"), 'tab chung 2027: công thức cộng 2 tab 2027');
  const c26 = t('S1a-HKD 2026').rows;
  ok(c26.filter(r => typeof r[0] === 'number').length === 3 && String(c26[11][2]).includes("'Gieo Gieo 2026'!"), 'tab chung 2026: thêm 30–31/12 với công thức tab 2026');
  ok(stat['so_doanh_thu_ghi/gg01_2027-01-01'].tab === 'Gieo Gieo 2027' && stat['so_doanh_thu_ghi/gg01_2026-12-31'].tab === 'Gieo Gieo 2026', 'trạng thái ghi đúng tên tab theo năm');
  // Ghi tiếp TC33 01/01/2027 → tạo «The cafe 33 2027», không tạo trùng tab chung
  const k2 = await goi({ viec: 'ghi', quan: 'tc33', tu: '2027-01-01', den: '2027-01-01' });
  ok(k2.ok && F1.tabs.filter(x => x.title === 'S1a-HKD 2027').length === 1 && t('The cafe 33 2027'), 'TC33: tự tạo «The cafe 33 2027», tab chung 2027 dùng lại');
  ok(t('S1a-HKD 2027').rows.filter(r => typeof r[0] === 'number').length === 2, 'tab chung 2027: 01/01 không lặp dòng');
  // XOFA file riêng
  const k3 = await goi({ viec: 'ghi', quan: 'xofa', tu: '2027-01-01', den: '2027-01-01' });
  ok(k3.ok && files.F2.tabs.map(x => x.title).join('|') === 'S1a-HKD 2026|S1a-HKD 2027', 'XOFA: tự tạo «S1a-HKD 2027» ở Sổ XOLIFA');
  // Không có tab năm trước → báo thiếu tab
  files.F2.tabs = [{ id: 9, title: 'S1a-HKD', rows: [] }];
  const k4 = await goi({ viec: 'ghi', quan: 'xofa', tu: '2027-01-02', den: '2027-01-02' });
  ok(!k4.ok && k4.loi === 'sheet_thieu_tab' && k4.tab === 'S1a-HKD 2027', 'không có tab năm nào để chép → báo «thiếu tab S1a-HKD 2027»');
  console.log(fail ? 'SOME FAIL' : 'ALL PASS'); process.exit(fail ? 1 : 0);
})();
