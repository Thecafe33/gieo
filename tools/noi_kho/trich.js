// Trích NGUYÊN VĂN hàm của POS đang chạy vào «Posgieo 2.0/noi/pos_goc.v1.js». Không sửa tay file sinh ra.
// Chạy: node tools/noi_kho/trich.js
const fs = require('fs'), path = require('path'), acorn = require('acorn');
const R = path.join(__dirname, '../..');
const GOC = ['computeConsumptionForOrder', 'computeOpenExpiry', 'posMgrError', 'getBiggestPackagingUnitPOS',
  'PACKAGING_BAGGING_DEFAULTS_POS', 'PKG_BAG_TABLE_DEFAULTS_POS', 'PKG_RULES_CONFIG_DEFAULTS_POS', 'vnDate', 'handoverIsOverThreshold'];
const html = fs.readFileSync(path.join(R, 'posgieo.html'), 'utf8');
const nguon = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => ['posgieo.html', m[1]]);
for (const m of html.matchAll(/<script src="(js\/posgieo\/[^"?]+)/g)) nguon.push([m[1], fs.readFileSync(path.join(R, m[1]), 'utf8')]);
const khai = new Map();
for (const [file, src] of nguon) {
  for (const n of acorn.parse(src, { ecmaVersion: 'latest' }).body) {
    const ten = n.type === 'FunctionDeclaration' ? [n.id.name]
      : n.type === 'VariableDeclaration' ? n.declarations.map(d => d.id.name).filter(Boolean) : [];
    for (const t of ten) khai.set(t, { file, node: n, text: src.slice(n.start, n.end) });
  }
}
// Mọi tên được nhắc tới bên trong (bỏ tên thuộc tính).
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
const lay = new Set(), hang = [...GOC];
while (hang.length) {
  const t = hang.shift(), k = khai.get(t);
  if (!k) { if (GOC.includes(t)) throw new Error('Không thấy ' + t); continue; }
  if (lay.has(t)) continue;
  lay.add(t);
  for (const u of dung(k.node)) if (khai.has(u) && u !== t) hang.push(u);
}
const ds = [...lay].map(t => khai.get(t)).filter((k, i, a) => a.indexOf(k) === i)
  .sort((a, b) => a.file.localeCompare(b.file) || a.node.start - b.node.start);
const out = '// FILE SINH TỰ ĐỘNG bởi tools/noi_kho/trich.js — KHÔNG sửa tay. Nguyên văn từ posgieo.html và js/posgieo/.\n'
  + 'window.PosGoc = (function () {\n' + ds.map(k => '// ── ' + k.file + '\n' + k.text).join('\n')
  + '\nreturn { ' + GOC.join(', ') + ' };\n})();\n';
new Function('window', out);
fs.writeFileSync(path.join(R, 'Posgieo 2.0/noi/pos_goc.v1.js'), out);
console.log([...lay].join(' '), '\n', out.split('\n').length, 'dòng');

// ── Tem khách / ly đổi tem: cùng nguồn, gói thành hàm nhận fstore / vnDate / UnitEngine / toast ──
const TEM = ['loyaltyProcessAfterPay', 'loyaltyAddStamps', 'loyaltyFlushPending', 'stampCupPricesOf', '_finalizeStampFreeAfterPay',
  '_freeCapsSynced', '_stampPricesSynced', '_capOfSixStamps', 'loyaltyTodayStr',
  // Gợi ý SĐT: cả chuỗi dùng chung một bản danh sách mỗi ngày, không đọc cả bảng khách mỗi lần mở máy.
  'fetchAllCustomersCache', '_custAcSave'];
const BO = ['fstore', 'vnDate', 'UnitEngine', 'toast', 'loyaltyAddPoints', 'loyaltyCustomer', 'cart'];
const layT = new Set(), hangT = [...TEM];
while (hangT.length) {
  const t = hangT.shift(), k = khai.get(t);
  if (!k) { if (TEM.includes(t)) throw new Error('Không thấy ' + t); continue; }
  if (layT.has(t) || BO.includes(t)) continue;
  layT.add(t);
  for (const u of dung(k.node)) if (khai.has(u) && u !== t) hangT.push(u);
}
const dsT = [...layT].map(t => khai.get(t)).filter((k, i, a) => a.findIndex(x => x.node === k.node) === i)
  .sort((a, b) => a.file.localeCompare(b.file) || a.node.start - b.node.start);
const outT = '// FILE SINH TỰ ĐỘNG bởi tools/noi_kho/trich.js — KHÔNG sửa tay. Nguyên văn từ js/posgieo/pos_customers.v1.js.\n'
  + 'window.PosTem = function (fstore, vnDate, UnitEngine, toast) {\nlet loyaltyCustomer = null, cart = {};\n'
  + 'async function loyaltyAddPoints() { return 0; }   // POS mới không tích điểm\n'
  + dsT.map(k => '// ── ' + k.file + '\n' + k.text).join('\n')
  + '\n// Lớp nối: đặt ý định đổi ly rồi chạy đúng hàm trừ của POS.\n'
  + 'function doiLyTang(phone, billId, items, vkey) { _stampFreePhone = phone; _stampFreeVKey = vkey; return _finalizeStampFreeAfterPay(billId, items); }\n'
  + 'function napGoiY() { fetchAllCustomersCache(); return Promise.resolve(_custAcLoading).then(() => allCustomersCache); }\n'
  + 'function themGoiY(c) { allCustomersCache = [c, ...allCustomersCache.filter(x => x.id !== c.id)]; _custAcSave(); }\n'
  + 'return { ' + TEM.join(', ') + ', doiLyTang, napGoiY, themGoiY };\n};\n';
new Function('window', outT);
fs.writeFileSync(path.join(R, 'Posgieo 2.0/noi/pos_tem_goc.v1.js'), outT);
console.log([...layT].join(' '), '\n', outT.split('\n').length, 'dòng');
