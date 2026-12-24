// Danh sách sửa để một đoạn mã trang chạy được trong «cửa sổ riêng» (kho_trong_trang.js): khai báo tầng ngoài cùng → gán.
// Trả { t: [tên], e: [[từ, đến, chữ thay, hàm?]] }; hàm = [tên, đầu tên, cuối tên] → đưa lên đầu như trình duyệt vẫn làm.
'use strict';
const acorn = require('acorn');
const ten = p => p.type === 'Identifier' ? [p.name] : p.type === 'ObjectPattern' ? p.properties.flatMap(x => ten(x.value || x.argument))
  : p.type === 'ArrayPattern' ? p.elements.filter(Boolean).flatMap(ten) : p.type === 'AssignmentPattern' ? ten(p.left) : ten(p.argument);
module.exports = ma => {
  const t = [], e = [];
  for (const n of acorn.parse(ma, { ecmaVersion: 'latest', sourceType: 'script' }).body) {
    if (n.type === 'FunctionDeclaration') { t.push(n.id.name); e.push([n.start, n.end, '', [n.id.name, n.id.start, n.id.end]]); }
    else if (n.type === 'ClassDeclaration') { t.push(n.id.name); e.push([n.start, n.start, ';' + n.id.name + '=']); e.push([n.end, n.end, ';']); }
    else if (n.type === 'VariableDeclaration') {
      const a = n.declarations[0], z = n.declarations.at(-1);
      n.declarations.forEach(d => t.push(...ten(d.id)));
      e.push([n.start, a.start, ';(']); e.push([z.end, z.end, ')']);
    }
  }
  return { t: [...new Set(t)], e };
};
