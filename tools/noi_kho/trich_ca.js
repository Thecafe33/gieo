// Trích NGUYÊN VĂN các hàm TÍNH của màn Ca (POS đang chạy) vào «Posgieo 2.0/noi/pos_ca_goc.v1.js»,
// gói thành window.PosCa(ctx) để không đụng tên của vỏ. Phần GHI nằm ở noi_ca.v1.js (đúng cấu trúc cũ).
// Chạy: node tools/noi_kho/trich_ca.js. Không sửa tay file sinh ra.
const fs = require('fs'), path = require('path'), acorn = require('acorn');
const R = path.join(__dirname, '../..');
const DE = [
  'posDateKey', 'posDateKeyToDisplay', 'posWeekdayKey', 'isExpenseIncludedInCash', 'orderCashAmountPOS', 'orderBankAmountPOS',
  'computeExpectedCashPOS', 'computeExpectedBankPOS', 'loadSegmentsPOS', 'ensureOpeningSegmentPOS', 'currentSegmentPOS', 'segDocId',
  'computeSegmentExpectedPOS', 'cashSalesWindowPOS', 'cashExpensesWindowPOS', 'handoverTolerancePOS', 'loadPrevRetainedInfo', 'getCashTolerancePOS',
  'computeHandoverOpenLinesPOS', 'computeHandoverCloseLinesPOS', 'handoverIsOverThreshold',
  'computeShiftInventoryCountLinesPOS', 'shiftWeighSavedLinePOS', 'shiftWeighIsTemItemPOS', 'shiftInventoryCountIntegerPOS',
  'shiftWeighTemLinePOS', 'posItemWeighFactor',
  // cân theo mã: xác nhận đang cầm đúng mã (quét, hoặc chọn tay kèm lý do) rồi mới cân
  'STOCK_MANUAL_REASONS', '_shiftInventoryCountStatePOS', 'shiftWeighUnitPOS', 'shiftWeighConfirmPOS', 'shiftWeighScanPOS', 'chanMaTrung',
  'shiftWeighPickManualPOS', 'shiftWeighManualConfirmPOS', 'shiftWeighMissingPOS', 'shiftWeighReloadLinePOS',
  'computeOpeningChecklistPOS', 'computeClosingChecklistPOS', 'computeRefillChecklistPOS', 'computeBlockingRefillItemsPOS',
  'computePrepCountLinesPOS', 'closeStaleEmployeeShifts', 'autoCheckOutAllOnClose', 'refillRulesSnapPOS',
  'loadPrevHandoverCloseInfo', 'hasRefillOverrideTodayPOS',
  // chuông: nên nấu / sắp hết hạn
  '_prepSug', '_prepSugRefreshImpl', 'prepSugRefresh', 'prepSugLineText', 'prepSugOnUsage', 'EXP_SOON_MIN',
  // bán thành phẩm bán lúc hết lô → hỏi «dùng bù»
  'prepShortageCollect', 'prepShortageBuild', 'prepShortageAskIfNeeded', 'prepShortageSubmitAnswers', '_prepShortAsk',
  'prepUntrackedAskOnCheckOut', 'prepUntrackedSubmit', '_prepUntrackedAsk',
  // hạn dùng
  'loadExpiryCheckLinesPOS', 'prepExtendLotPOS', 'prepDiscardExpiredLotPOS', 'nlExtendOpenUnitPOS'];
// Lớp nối cấp: dữ liệu, thông báo, và những việc dính giao diện.
const CAP = ['fstore', 'db', 'UnitEngine', 'vnDate', 'toast', 'toastAutoReport', 'orders', 'shiftState', 'firebase',
  'warmHandoverWeighPOS', 'loadEmployeeShiftsTodayCache', 'ensureKhoItemsPOS', 'KHO_ITEMS_CACHE', 'ensurePrepVesselsPOS',
  'POSPrinter', 'POSTemPrinter', 'temEnsureConnected', 'renderFifoAlertBar',
  'shiftWeighRerenderLinePOS', 'posScan',
  'renderPrepShortageAsk', 'renderPrepUntrackedAsk', 'resolveStaffPinWorkedToday', '_continueAfterShiftInventoryClosePOS', 'doCheckOut', 'renderPinInput'];

const html = fs.readFileSync(path.join(R, 'posgieo.html'), 'utf8');
const nguon = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => ['posgieo.html', m[1]]);
for (const f of new Set([...html.matchAll(/<script[^>]*src="(js\/posgieo\/[^"?]+)/g)].map(m => m[1]))) nguon.push([f, fs.readFileSync(path.join(R, f), 'utf8')]);
const khai = new Map();
for (const [file, src] of nguon) {
  for (const n of acorn.parse(src, { ecmaVersion: 'latest' }).body) {
    if (n.type === 'FunctionDeclaration') khai.set(n.id.name, { file, node: n, text: src.slice(n.start, n.end) });
    else if (n.type === 'VariableDeclaration') for (const d of n.declarations) if (d.id.name)
      khai.set(d.id.name, { file, node: d, text: 'var ' + src.slice(d.start, d.end) + ';' });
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
const lay = new Set(), hang = [...DE];
while (hang.length) {
  const t = hang.shift(), k = khai.get(t);
  if (!k) { if (DE.includes(t)) throw new Error('Không thấy ' + t); continue; }
  if (lay.has(t) || CAP.includes(t)) continue;
  lay.add(t);
  for (const u of dung(k.node)) if (khai.has(u) && u !== t) hang.push(u);
}
const ds = [...lay].map(t => khai.get(t)).filter((k, i, a) => a.findIndex(x => x.node === k.node) === i)
  .sort((a, b) => a.file.localeCompare(b.file) || a.node.start - b.node.start);
// Quầy mới: gia hạn xong KHÔNG tự in — trả bản ghi mới cho hộp «Dán tem gia hạn» (noi_han), đánh dấu chưa dán (`dan:false`).
for (const [ten, o] of [['nlExtendOpenUnitPOS', 'nc'], ['prepExtendLotPOS', 'nb']]) {
  const k = khai.get(ten), t = k.text.replace("source: source || 'pos' }", "source: source || 'pos', dan: false }").replace(/\n  try \{ if \(await POSTemPrinter\.[\s\S]*\}$/, '\n  return ' + o + ';\n}');
  if (!t.includes('dan: false }') || !t.endsWith('return ' + o + ';\n}')) throw new Error('Hàm gia hạn đã đổi: ' + ten);
  k.text = t;
}
// Bỏ lô hết hạn: báo cho engine đây là bỏ CẢ lô (`con`) và hiện đúng số đã ghi (số bán còn nằm trên máy bán, sổ đi sau).
{
  const k = khai.get('prepDiscardExpiredLotPOS'), truoc = k.text;
  k.text = truoc.replace("batchCode: b.batchCode || '', qty }]", "batchCode: b.batchCode || '', qty, con: qty }]")
    .replace('await UnitEngine.prep.discardByLots(p, {', 'const kq = await UnitEngine.prep.discardByLots(p, {')
    .replace("toast('✅ Đã ghi huỷ lô ' + (b.batchCode || '') + ' — ' + fmtPrepQty(qty) + ' ' + (b.unit || ''));",
      "toast(kq && !kq.qty ? 'Lô ' + (b.batchCode || '') + ' vừa bán hết — không còn gì để huỷ' : '✅ Đã ghi huỷ lô ' + (b.batchCode || '') + ' — ' + fmtPrepQty(kq ? kq.qty : qty) + ' ' + (b.unit || ''));");
  if (!k.text.includes('con: qty }]') || !k.text.includes('const kq = await') || !k.text.includes('kq ? kq.qty : qty')) throw new Error('Hàm bỏ lô hết hạn đã đổi');
}
// Gia hạn ghi qua transaction của engine: hai máy đang mở cùng một màn không gia hạn chồng nhau được.
for (const [ten, nhom, bien] of [['prepExtendLotPOS', 'batches', 'b'], ['nlExtendOpenUnitPOS', 'containers', 'c']]) {
  const k = khai.get(ten), n = 'n' + bien;
  const cu = k.text;
  k.text = cu.replace(`await UnitEngine.${nhom}.annotate(${bien}.id, { expiresAt: to, expiryExtensions: firebase.firestore.FieldValue.arrayUnion(ext) });`,
      `const moi = await UnitEngine.${nhom}.extend(${bien}.id, ext, ${bien});`)
    .replace(`const ${n} = { ...${bien}, expiresAt: to, expiryExtensions: [...(${bien}.expiryExtensions || []), ext] };`, `const ${n} = { ...${bien}, ...moi };`);
  if (!k.text.includes('.extend(') || !k.text.includes('...moi }')) throw new Error('Hàm gia hạn đã đổi: ' + ten);
}
const out = '// FILE SINH TỰ ĐỘNG bởi tools/noi_kho/trich_ca.js — KHÔNG sửa tay. Nguyên văn từ posgieo.html và js/posgieo/.\n'
  + 'window.PosCa = function (ctx) {\nvar fstore = ctx.fstore, db = ctx.db, UnitEngine = ctx.UnitEngine, vnDate = ctx.vnDate, toast = ctx.toast,\n'
  + '  toastAutoReport = ctx.tuBao || ctx.toast, shiftWeighRerenderLinePOS = ctx.veMa || function () {}, posScan = ctx.quet, firebase = ctx.firebase, orders = [], shiftState = { businessDate: null, opening: null, closing: null },\n'
  + '  KHO_ITEMS_CACHE = [], warmHandoverWeighPOS = async function () {}, loadEmployeeShiftsTodayCache = async function () {},\n'
  + '  ensureKhoItemsPOS = async function () { KHO_ITEMS_CACHE = ctx.getItems(); }, ensurePrepVesselsPOS = async function () {},\n'
  + '  POSTemPrinter = { printPrepBatchLabel: async function (b, n) { var p = ctx.inTem && ctx.inTem(); return p ? p.printPrepBatchLabel(b, n) : false; },\n'
  + '    printOpenLabel: async function (c, n) { var p = ctx.inTem && ctx.inTem(); return p ? p.printOpenLabel(c, n) : false; } };\n'
  + 'var khong = function () {}, renderFifoAlertBar = ctx.veChuong || khong, renderPrepShortageAsk = ctx.veBuKet || khong,\n'
  + '  renderPrepUntrackedAsk = ctx.veBuRa || khong, resolveStaffPinWorkedToday = ctx.nguoiKy || (async function () { return null; }),\n'
  + '  _continueAfterShiftInventoryClosePOS = ctx.tiepKetCa || (async function () {}), doCheckOut = ctx.checkOut || (async function () {}),\n'
  + '  renderPinInput = khong;\n'
  + ds.map(k => '// ── ' + k.file + '\n' + k.text).join('\n')
  + '\n' + fs.readFileSync(path.join(__dirname, 'chi_ket.js'), 'utf8')
  + '\n' + fs.readFileSync(path.join(__dirname, 'nau_du_bao.js'), 'utf8')
  + '\nreturn { duBanText: duBanText, duBaoNap: duBaoNap, raKetPOS: raKetPOS, docChiNgayPOS: docChiNgayPOS, ' + DE.filter(t => !/^_prep(Sug|ShortAsk|UntrackedAsk)$/.test(t)).join(', ') + ',\n  shiftState: shiftState, datDon: function (d) { orders = d; }, doan: function () { return _segments; },\n  goiY: function () { return _prepSug; }, hoiKet: function () { return _prepShortAsk; }, hoiRa: function () { return _prepUntrackedAsk; },\n  boHoiRa: function () { _prepUntrackedAsk = null; } };\n};\n';
new Function('window', out);
fs.writeFileSync(path.join(R, 'Posgieo 2.0/noi/pos_ca_goc.v1.js'), out);
console.log(lay.size + ' tên, ' + out.split('\n').length + ' dòng');
console.log('Phụ thuộc thêm:', [...lay].filter(t => !DE.includes(t)).join(' '));
const canCap = new Set();
for (const t of lay) for (const u of dung(khai.get(t).node)) if (khai.has(u) && !lay.has(u) && !CAP.includes(u)) canCap.add(u);
console.log('Còn thiếu:', [...canCap].join(' '));
