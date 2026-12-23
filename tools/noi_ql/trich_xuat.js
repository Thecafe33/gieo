// Trích NGUYÊN VĂN phần «Trích xuất dữ liệu» của quanlygieo.html vào «Posgieo 2.0/noi/ql_xuat_goc.v1.js».
// Tên đã có trong ql_goc.v1.js thì dùng ở đó, không chép lại. ql_goc.v1.js có chỗ đã sửa thẳng khi review —
// KHÔNG sinh lại nó chỉ để thêm hàm, nên phần xuất nằm file riêng. Chạy: node tools/noi_ql/trich_xuat.js
const fs = require('fs'), path = require('path'), acorn = require('acorn'), walk = require('acorn-walk');
const R = path.join(__dirname, '../..');
const GOC = ['buildExportPayload', '_expFileName', '_expSizeLabel', 'downloadJsonFile'];
const BO = ['toast', 'showError', 'ensureAuth', 'QL_ALL', 'QL_VIEW', 'QL_STORES', 'db', 'fstore', 'firebase', 'UnitEngine', 'GieoData', 'INVENTORY_ITEMS', 'PREP_ITEMS'];
const khaiTrong = src => acorn.parse(src, { ecmaVersion: 'latest' }).body.flatMap(n =>
  n.type === 'FunctionDeclaration' ? [n.id.name] : n.type === 'VariableDeclaration' ? n.declarations.map(d => d.id.name) : []);
const coSan = new Set(khaiTrong(fs.readFileSync(path.join(R, 'Posgieo 2.0/noi/ql_goc.v1.js'), 'utf8')));

const html = fs.readFileSync(path.join(R, 'quanlygieo.html'), 'utf8');
const nguon = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
for (const m of html.matchAll(/<script[^>]*src="([^"?:]+\.js)/g))
  if (!/unit_engine|data_access|lai_lo/.test(m[1]) && fs.existsSync(path.join(R, m[1]))) nguon.push(fs.readFileSync(path.join(R, m[1]), 'utf8'));
const khai = new Map();
let thuTu = 0;
for (const src of nguon) for (const n of acorn.parse(src, { ecmaVersion: 'latest' }).body) {
  if (n.type === 'FunctionDeclaration') khai.set(n.id.name, { node: n, text: src.slice(n.start, n.end), so: thuTu++, loai: 'function' });
  else if (n.type === 'VariableDeclaration') for (const d of n.declarations) if (d.id.name)
    khai.set(d.id.name, { node: d, text: 'var ' + src.slice(d.start, d.end) + ';', so: thuTu++, loai: 'var' });
}
const thieu = GOC.filter(t => !khai.has(t));
if (thieu.length) throw new Error('Không thấy trong quanlygieo.html: ' + thieu.join(', '));
const lay = new Set(), hang = [...GOC];
while (hang.length) {
  const t = hang.pop();
  if (lay.has(t) || BO.includes(t) || coSan.has(t) || !khai.has(t)) continue;
  lay.add(t);
  walk.full(khai.get(t).node, x => { if (x.type === 'Identifier' && x.name !== t && khai.has(x.name)) hang.push(x.name); });
}
const ds = [...lay].map(t => khai.get(t)).sort((a, b) => a.so - b.so);
const ra = '// FILE SINH TỰ ĐỘNG bởi tools/noi_ql/trich_xuat.js — nguyên văn từ quanlygieo.html, không sửa tay.\n' +
  ds.filter(k => k.loai === 'var').map(k => k.text).join('\n') + '\n\n' + ds.filter(k => k.loai === 'function').map(k => k.text).join('\n\n') + '\n';
new Function(ra);
fs.writeFileSync(path.join(R, 'Posgieo 2.0/noi/ql_xuat_goc.v1.js'), ra);
console.log(`ql_xuat_goc.v1.js: ${lay.size} khai báo, ${Math.round(ra.length / 1024)} KB`);
