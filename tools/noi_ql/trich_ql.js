// Trích NGUYÊN VĂN các hàm ghi / tính của quanlygieo.html đang chạy vào «Posgieo 2.0/noi/ql_goc.v1.js»
// để vỏ Quản lý mới gọi đúng đường ghi cũ. Không sửa tay file sinh ra.
// Chạy: node tools/noi_ql/trich_ql.js
const fs = require('fs'), path = require('path'), acorn = require('acorn'), walk = require('acorn-walk');
const R = path.join(__dirname, '../..');

const GOC = [                               // gốc cần lấy — phần phụ thuộc tự kéo theo
  // đặt hàng
  'addPurchaseOrder', 'cancelPurchaseOrder', 'loadPurchaseOrders', 'loadReceivingRecords', 'PO_STATUS_LABEL', 'poUnitLabelFor',
  // giá theo đơn đặt
  'recordItemPriceChange', 'recalcPrepCostsUsingItem', 'invalidateSalesCache', 'updateInventoryItemMeta', 'loadInventoryItems', 'itemCostOn',
  // sửa phiếu nhận
  'fixRecWizTinh', 'fixRecWizApply',
  // gợi ý đặt
  'gydTinh', 'gydNap',
  // danh mục nguyên liệu / bán thành phẩm
  'addInventoryItem', 'applyStockTransaction', 'addPrepItem', 'computePrepCost', 'ensurePriceHistory', 'priceHistoryFor', 'prepEffectiveYield',
  'ensurePrepRecipeHistory', 'PREP_RECIPE_HIST_COLL', 'nhomDeNhamNorm', 'isTemTrackedItem', 'vesselUnitSupported', 'STOCK_UNITS', 'PREP_MAX_VESSELS',
  // vị trí kho, quy tắc refill, thời điểm đếm, bì cân
  'addStorageLocation', 'updateStorageLocation', 'toggleStorageLocation', 'LOCATION_TYPE_SUGGESTIONS', 'addRefillRule', 'updateRefillRuleConfig', 'deleteRefillRule',
  'setItemShiftCountTiming', 'VESSEL_COLL', 'ORIGINAL_PACK_COLL',
  // duyệt phiếu kiểm kho
  'approveStockCount', 'rejectStockCount',
  // món, topping, công thức
  'saveRecipe', 'saveToppingRecipe', 'computeToppingCost', 'invalidateSalesCache', 'MN_COLORS', 'RECIPE_HIST_COLL',
  // bao bì, gợi ý bán
  'savePackagingPreset', 'savePackagingItemOverride', 'computePackagingItemsCost', 'pkgSizeKey', '_assistMergeCfg', 'ASSIST_KIND_LABEL', 'ASSIST_MAX_HARD',
  // cài đặt
  'storeNewCode', 'STORE_CODE_CHARS', 'FINANCE_COPY_FIELDS',
  // ghi đơn (bản cũ đọc trạng thái poDraftLines / poDraftMeta), nhật ký, hàm app engine gọi ngược
  'submitPurchaseOrder', 'logAudit', 'fmtNum', 'dkey', 'memoDropItems', 'memoDropPreps', 'loadPrepBatches', 'loadPrepItems'];
// Lớp nối cấp riêng (giao diện, thông báo, đăng nhập) — không kéo bản thật.
const BO = ['toast', 'showError', 'showLoading', 'closeEditSheet', 'openEditSheet', 'renderKhoPO', 'renderKhoContainers',
  'ensureAuth', 'ic', 'QL_ALL', 'poTab', 'confirmClosePONoMore', 'fixRecWizRender', 'fixRecWizGo', 'closeFixRecWizard',
  'db', 'fstore', 'firebase', 'UnitEngine', 'GieoData', 'INVENTORY_ITEMS', 'PREP_ITEMS', 'QL_STORES', 'QL_VIEW', 'FIXREC_WIZ', 'FIXREC_CTN', 'FIXREC_CACHE'];

const html = fs.readFileSync(path.join(R, 'quanlygieo.html'), 'utf8');
const nguon = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => ['quanlygieo.html', m[1]]);
for (const m of html.matchAll(/<script[^>]*src="([^"?:]+\.js)/g)) {
  const f = m[1];
  if (!/unit_engine|data_access|lai_lo/.test(f) && fs.existsSync(path.join(R, f))) nguon.push([f, fs.readFileSync(path.join(R, f), 'utf8')]);
}
const khai = new Map();
let thuTu = 0;
for (const [file, src] of nguon) {
  for (const n of acorn.parse(src, { ecmaVersion: 'latest' }).body) {
    if (n.type === 'FunctionDeclaration') khai.set(n.id.name, { file, node: n, text: src.slice(n.start, n.end), so: thuTu++, loai: 'function' });
    else if (n.type === 'VariableDeclaration') for (const d of n.declarations) if (d.id.name)
      khai.set(d.id.name, { file, node: d, text: 'var ' + src.slice(d.start, d.end) + ';', so: thuTu++, loai: 'var' });
  }
}
const thieu = GOC.filter(t => !khai.has(t));
if (thieu.length) throw new Error('Không thấy trong quanlygieo.html: ' + thieu.join(', '));
const lay = new Set(), hang = [...GOC];
while (hang.length) {
  const t = hang.pop();
  if (lay.has(t) || BO.includes(t) || !khai.has(t)) continue;
  lay.add(t);
  walk.full(khai.get(t).node, x => { if (x.type === 'Identifier' && x.name !== t && khai.has(x.name)) hang.push(x.name); });
}
const ds = [...lay].map(t => khai.get(t)).sort((a, b) => a.so - b.so);
const ra = '// FILE SINH TỰ ĐỘNG bởi tools/noi_ql/trich_ql.js — nguyên văn từ quanlygieo.html, không sửa tay.\n' +
  ds.filter(k => k.loai === 'var').map(k => k.text).join('\n') + '\n\n' + ds.filter(k => k.loai === 'function').map(k => k.text).join('\n\n') + '\n';
new Function(ra);                            // lỗi cú pháp thì dừng ngay
// Trùng tên với biến `let/const/class` của vỏ thì cả file không nạp được — dừng ngay từ đây.
const vo = fs.readFileSync(path.join(R, 'Posgieo 2.0/chay_thu/thu_quanlygieo_moi_v6.html'), 'utf8');
const tenVo = new Map();
for (const m of vo.matchAll(/<script>([\s\S]*?)<\/script>/g)) for (const n of acorn.parse(m[1], { ecmaVersion: 'latest' }).body) {
  if (n.type === 'FunctionDeclaration') tenVo.set(n.id.name, 'function');
  else if (n.type === 'VariableDeclaration') for (const d of n.declarations) if (d.id.name) tenVo.set(d.id.name, n.kind);
}
const dungTen = [...lay].filter(t => tenVo.has(t));
if (dungTen.length) console.log('Trùng tên với vỏ:', dungTen.map(t => t + ' (' + tenVo.get(t) + ')').join(', '));
if (dungTen.some(t => tenVo.get(t) !== 'function' && tenVo.get(t) !== 'var')) throw new Error('Trùng tên const/let với vỏ');
fs.writeFileSync(path.join(R, 'Posgieo 2.0/noi/ql_goc.v1.js'), ra);
console.log(`ql_goc.v1.js: ${lay.size} khai báo, ${Math.round(ra.length / 1024)} KB`);
// Tên còn thiếu (lớp nối phải cấp): dùng trong mã nhưng không khai trong file sinh.
const khaiTrong = new Set([...lay]);
const dung = new Set();
walk.full(acorn.parse(ra, { ecmaVersion: 'latest' }), x => { if (x.type === 'Identifier') dung.add(x.name); });
console.log('Lớp nối cấp:', BO.filter(t => dung.has(t) && !khaiTrong.has(t)).join(', '));
