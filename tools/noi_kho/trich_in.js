// Trích NGUYÊN VĂN phần IN của POS đang chạy (máy in bill, máy in tem, máy quét, két) vào «Posgieo 2.0/noi/pos_in_goc.v1.js»,
// gói thành window.PosIn(ctx) để không đụng tên của vỏ. Màn Máy in nối ở noi_in.v1.js.
// Chạy: node tools/noi_kho/trich_in.js. Không sửa tay file sinh ra.
const fs = require('fs'), path = require('path'), acorn = require('acorn');
const R = path.join(__dirname, '../..');
const DE = ['POSPrinter', 'POSTemPrinter', 'posScanAvailable', 'posScan', 'posScanErrorText', 'startTemConnectionWatchdog', 'temEnsureConnected',
  'syncPrinterLayoutFromCloud', 'orderCashAmountPOS', 'temReprintInfo', 'logReprint', 'printAddonReceipt', 'printAddonLabel',
  '_scanPending', '_temPrinterReady', '_temSaveIp', '_temSyncKeepAlive', '_waitForTemReady', '_temStatus', 'renderTemCanvas'];
// Lớp nối cấp: thông báo, dữ liệu, và những việc dính giao diện.
const CAP = ['fstore', 'db', 'vnDate', 'toast', 'toastAutoReport', 'orders', 'firebase', 'UnitEngine', 'POS_STORE',
  '_updatePrinterStatusUI', '_updateTemStatusUI', '_updatePrinterQuickStatusUI', '_updateTemAppConnectUI', '_renderTemBridgeDiag',
  '_refreshTemAppConnectStatus', '_fillPrinterLayoutInputs', 'posDateKey', '_guardStaffOnShift'];
const html = fs.readFileSync(path.join(R, 'posgieo.html'), 'utf8');
const nguon = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => ['posgieo.html', m[1]]);
for (const f of new Set([...html.matchAll(/<script[^>]*src="(js\/posgieo\/[^"?]+)/g)].map(m => m[1]))) nguon.push([f, fs.readFileSync(path.join(R, f), 'utf8')]);
const khai = new Map();
for (const [file, src] of nguon) {
  for (const n of acorn.parse(src, { ecmaVersion: 'latest' }).body) {
    if (n.type === 'FunctionDeclaration' || n.type === 'ClassDeclaration') khai.set(n.id.name, { file, node: n, text: src.slice(n.start, n.end) });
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
// Quầy mới: tem lô bán thành phẩm có thêm mã QR (chủ dự án chốt 25/12) — QR và chữ «Lô …» là CÙNG MỘT chuỗi, như tem kho.
// POS đang chạy không đổi.
{
  const k = khai.get('POSTemPrinter'), moc = 'return [\n      // Số lô + khối lượng';
  if (k.text.split(moc).length !== 2) throw new Error('Tem lô đã đổi, không chèn được mã QR');
  k.text = k.text.replace(moc, "return [\n      b.batchCode ? { type: 'qr', text: b.batchCode, size: 84, align: 'center' } : null,\n      // Số lô + khối lượng");
}
const out = '// FILE SINH TỰ ĐỘNG bởi tools/noi_kho/trich_in.js — KHÔNG sửa tay. Nguyên văn từ posgieo.html và js/posgieo/.\n'
  + 'window.PosIn = function (ctx) {\nvar fstore = ctx.fstore, db = ctx.db, vnDate = ctx.vnDate, toast = ctx.toast, toastAutoReport = ctx.toast,\n'
  + '  firebase = ctx.firebase, UnitEngine = ctx.UnitEngine, POS_STORE = ctx.quan, orders = [];\n'
  + 'var doi = ctx.doi || function () {}, _updatePrinterStatusUI = doi, _updateTemStatusUI = doi, _updatePrinterQuickStatusUI = doi, _updateTemAppConnectUI = doi,\n'
  + '  _renderTemBridgeDiag = doi, _refreshTemAppConnectStatus = doi, _fillPrinterLayoutInputs = doi;\n'
  + 'var posDateKey = ctx.posDateKey, _guardStaffOnShift = ctx.nguoiTrongCa;\n'
  + ds.map(k => '// ── ' + k.file + '\n' + k.text).join('\n')
  + '\nreturn { ' + DE.join(', ') + ' };\n};\n';
new Function('window', out);
fs.writeFileSync(path.join(R, 'Posgieo 2.0/noi/pos_in_goc.v1.js'), out);
console.log(lay.size + ' tên, ' + out.split('\n').length + ' dòng');
console.log('Phụ thuộc thêm:', [...lay].filter(t => !DE.includes(t)).join(' '));
const canCap = new Set();
for (const t of lay) for (const u of dung(khai.get(t).node)) if (khai.has(u) && !lay.has(u) && !CAP.includes(u)) canCap.add(u);
console.log('Còn thiếu:', [...canCap].join(' '));
