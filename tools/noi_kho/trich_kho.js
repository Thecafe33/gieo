// Trích NGUYÊN VĂN các hàm ghi kho của POS đang chạy vào «Posgieo 2.0/noi/pos_kho_goc.v1.js» —
// đè lên các hàm giả trong khung Kho của vỏ. Hàm vỏ đã có (vẽ màn) thì giữ của vỏ. Không sửa tay file sinh ra.
// Chạy: node tools/noi_kho/trich_kho.js
const fs = require('fs'), path = require('path'), acorn = require('acorn');
const R = path.join(__dirname, '../..');
const DE = [                                      // hàm vỏ đang làm giả / còn dính dữ liệu giả → lấy bản thật
  // nhận hàng
  '_submitPoReceiveImpl',
  // chế biến (nấu mẻ)
  'openPrepBatchScreen', 'loadPrepBatchesPOS', 'renderPrepBatchForm', 'startPrepBatchGate', 'prepStartGateScan', 'cancelPrepStartGate',
  'confirmPrepStartAfterScan', 'openPrepFinishForm', 'submitPrepFinish', 'openPrepCancelForm', 'submitPrepCancel', 'openPrepReconForm',
  'prepReconWeigh', 'prepReconPostSave', 'prepCancelReconState', 'prepFinishBlocked', 'openPrepRecipeView', 'submitPrepWaste',
  'submitPrepYieldEdit',
  // hao hụt không tem, châm quầy, kiểm kê
  'openWasteScreen', '_submitNoTemWasteImpl', 'renderScannedWasteForm', 'openRefillScreen', 'refillRulesSnapPOS',
  'getPrimaryRefillRulePOS', '_submitRefillLineImpl', '_doSubmitStockCount', 'ensurePrepVesselsPOS', 'posDateKey',
  // hàm engine3 gọi ngược về app (appFns)
  'prepReconClassifyUsage', 'prepReconExtraNeedsReview',
  // mở mã / báo hết / quét tem — vỏ đang làm giả: thiếu chặn mã trùng, chặn mở mã của nguyên liệu đang chờ cân cho mẻ,
  // và «mở mã tiếp theo» giữa mẻ (báo hết mã cũ, ghi mã mới vào mẻ) chỉ có trong bản thật
  'submitOpenContainer', 'submitFinishContainer', 'chanMaTrung', 'posScanErrorText', 'prepReconStockBatch'];
// Vỏ lo (giao diện, người ký, hộp thoại) hoặc lớp nối gán riêng — không kéo bản thật vào.
const BO = ['toast', 'showScreen', 'showLoading', 'db', 'fstore', 'firebase', 'UnitEngine', 'vnDate', 'escHtmlPos', 'signer',
  'resolveStaffPinAndCheckin', 'currentSignerPOS', 'openWeighPad', 'posConfirm', 'byId', 'getActiveMenu', 'TOPPINGS',
  // CHƯA NỐI trong bản thử (lớp nối cấp hàm rỗng): máy in, gợi ý nấu, thanh cảnh báo FIFO, thực đơn / giỏ của POS thật
  'POSPrinter', 'POSTemPrinter', 'prepSugRefresh', 'prepSugRefreshThrottled', '_prepSugLearnLead', 'refreshFifoAlert', 'renderFifoAlertBar',
  '_fifoRtListen', 'MENU', 'MENU_TOGO', 'FOOD_MENU', 'cart', 'orders', 'curPay', 'curOid', 'curFilter', 'toastAutoReport',
  'temEnsureConnected'];

const html = fs.readFileSync(path.join(R, 'posgieo.html'), 'utf8');
const nguon = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => ['posgieo.html', m[1]]);
for (const f of new Set([...html.matchAll(/<script[^>]*src="(js\/posgieo\/[^"?]+)/g)].map(m => m[1]))) nguon.push([f, fs.readFileSync(path.join(R, f), 'utf8')]);
const khai = new Map();
for (const [file, src] of nguon) {
  for (const n of acorn.parse(src, { ecmaVersion: 'latest' }).body) {
    if (n.type === 'FunctionDeclaration') khai.set(n.id.name, { file, node: n, text: src.slice(n.start, n.end), loai: 'function' });
    // Tách từng tên: một dòng khai nhiều biến có thể lẫn biến vỏ đã có.
    else if (n.type === 'VariableDeclaration') for (const d of n.declarations) if (d.id.name)
      khai.set(d.id.name, { file, node: d, vt: n.start, text: 'var ' + src.slice(d.start, d.end) + ';', loai: 'var' });
  }
}
// Tên đã khai báo ở khung Kho của vỏ.
const vo = fs.readFileSync(path.join(R, 'Posgieo 2.0/chay_thu/thu_posgieo_moi_v32.html'), 'utf8');
const khung = vo.match(/<textarea[^>]*id="warehouse-source"[^>]*>([\s\S]*?)<\/textarea>/)[1]
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const coSan = new Set();
for (const m of khung.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
  if (/src=/.test(m[1])) continue;
  for (const n of acorn.parse(m[2], { ecmaVersion: 'latest' }).body) {
    if (n.type === 'FunctionDeclaration') coSan.add(n.id.name);
    else if (n.type === 'VariableDeclaration') for (const d of n.declarations) {
      if (d.id.name) coSan.add(d.id.name);
      else for (const p of d.id.properties || []) coSan.add(p.value.name);
    }
    else if (n.type === 'ExpressionStatement' && n.expression.type === 'AssignmentExpression' && n.expression.left.name) coSan.add(n.expression.left.name);
  }
}
function dung(node, ra = new Set()) {
  if (!node || typeof node.type !== 'string') return ra;
  if (node.type === 'Identifier') ra.add(node.name);
  for (const [k, v] of Object.entries(node)) {
    if (k === 'property' && node.type === 'MemberExpression' && !node.computed) continue;
    if (k === 'key' && node.type === 'Property' && !node.computed) continue;
    if (Array.isArray(v)) v.forEach(x => dung(x, ra)); else if (v && typeof v.type === 'string') dung(v, ra);
  }
  return ra;
}
// Hàm gọi từ chuỗi onclick="…" không hiện ra khi đọc cây cú pháp → quét thêm theo chữ «tên(».
const goi = text => [...text.matchAll(/(?<![.\w$])([A-Za-z_$][\w$]*)\(/g)].map(m => m[1]).filter(t => khai.has(t) && khai.get(t).loai === 'function');
const lay = new Set(), hang = [...DE, ...goi(khung).filter(t => !coSan.has(t))], thieu = [];
while (hang.length) {
  const t = hang.shift(), k = khai.get(t);
  if (!k) { if (DE.includes(t)) thieu.push(t); continue; }
  if (lay.has(t) || BO.includes(t)) continue;
  if (!DE.includes(t) && coSan.has(t)) continue;
  lay.add(t);
  for (const u of [...dung(k.node), ...goi(k.text)]) if (khai.has(u) && u !== t) hang.push(u);
}
const ds = [...lay].map(t => khai.get(t)).filter((k, i, a) => a.findIndex(x => x.node === k.node) === i)
  .sort((a, b) => a.file.localeCompare(b.file) || a.node.start - b.node.start);
// Huỷ theo lô: hiện đúng số engine đã ghi (lô đang bán dở thì số trên form đi sau số thật).
{
  const k = ds.find(x => x.text.includes('await UnitEngine.prep.discardByLots(p, { qty, lines,'));
  if (!k) throw new Error('Không thấy chỗ ghi huỷ theo lô');
  k.text = k.text.replace('await UnitEngine.prep.discardByLots(p, { qty, lines,', 'const kq = await UnitEngine.prep.discardByLots(p, { qty, lines,')
    .replace('toast(`✅ Đã ghi huỷ ${fmtPrepQty(qty)}', "const ghi = kq ? kq.qty : qty;\n    toast(!ghi ? 'Lô vừa bán hết — không còn gì để huỷ' : `✅ Đã ghi huỷ ${fmtPrepQty(ghi)}")
    .replace('thiệt hại ${Math.round(totalCost)', 'thiệt hại ${Math.round(totalCost * (qty ? ghi / qty : 0))');
  if (!k.text.includes('const kq = await') || !k.text.includes('const ghi = kq') || !k.text.includes('totalCost * (qty')) throw new Error('Đoạn báo huỷ theo lô đã đổi');
}
// Cổng nguyên liệu nguyên: lớp quét nối tiếp đã tra mã để chọn đúng dòng — nhận lại kết quả đó, không tra lần hai.
{
  const k = ds.find(x => x.text.startsWith('async function prepStartGateScan('));
  if (!k) throw new Error('Không thấy cổng quét trước khi nấu');
  k.text = k.text.replace('async function prepStartGateScan(itemId) {', 'async function prepStartGateScan(itemId, daTra) {')
    .replace('const c = await UnitEngine.codes.find(r.code);', 'const c = daTra ? daTra.c : await UnitEngine.codes.find(r.code);');
  if (!k.text.includes('(itemId, daTra)') || !k.text.includes('daTra ? daTra.c')) throw new Error('Cổng quét trước khi nấu đã đổi');
}
// Biến trùng tên vỏ (bản thật khai báo nhiều tên một dòng) sẽ làm lỗi nạp — đổi thành var.
const out = '// FILE SINH TỰ ĐỘNG bởi tools/noi_kho/trich_kho.js — KHÔNG sửa tay. Nguyên văn từ posgieo.html và js/posgieo/, trừ màu / cỡ chữ và phần giấu số sổ (tools/noi_kho/che_so_kho.js).\n'
  + ds.map(k => '// ── ' + k.file + '\n' + k.text).join('\n') + '\n';
// Đổi MÀU và CỠ CHỮ trong chuỗi giao diện cho khớp vỏ (navy, chữ phụ đậm, tối thiểu 13px như v34), rồi giấu số sổ (che_so_kho.js) — còn lại nguyên văn.
const CO = { '9': '11', '9.5': '11', '10': '12', '10.5': '12', '11': '12.5', '11.5': '13', '12': '13', '12.5': '13' };
const ao = require('./che_so_kho.js').khoGoc(out
  .replace(/#0062AD/gi, '#0c3f79')
  .replace(/(?<![-\w])color:\s*(#999999|#999|#888888|#888|#aaaaaa|#aaa|#8e8e93|#9ca3af)(?![0-9a-fA-F])/g, 'color:#5f6875')
  .replace(/(?<![-\w])color:\s*(#bbbbbb|#bbb)(?![0-9a-fA-F])/g, 'color:#747c88')
  .replace(/font-size:\s*(9|9\.5|10|10\.5|11|11\.5|12|12\.5)px/g, (m, n) => `font-size:${CO[n]}px`));
new Function(ao);
fs.writeFileSync(path.join(R, 'Posgieo 2.0/noi/pos_kho_goc.v1.js'), ao);
if (thieu.length) console.log('KHÔNG THẤY:', thieu.join(' '));
console.log(lay.size + ' tên, ' + out.split('\n').length + ' dòng');
console.log('Phụ thuộc thêm:', [...lay].filter(t => !DE.includes(t)).join(' '));
// Tên bản thật nhắc tới nhưng không nạp và vỏ cũng không có → lớp nối phải cấp.
const canCap = new Set();
for (const t of lay) for (const u of dung(khai.get(t).node)) if (khai.has(u) && !lay.has(u) && !coSan.has(u)) canCap.add(u);
console.log('Lớp nối phải cấp:', [...canCap].join(' '));
console.log('Tên vỏ đã có bị đè:', [...lay].filter(t => coSan.has(t)).join(' '));
