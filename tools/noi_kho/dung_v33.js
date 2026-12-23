// Dựng bản vỏ thử có nối kho từ bản đã duyệt (v32) — chèn thẻ nạp; trong khung Kho chỉ đổi vài `const`
// thành `var` để lớp nối thay được dữ liệu giả bằng thật. Giao diện và cách chạy bản demo không đổi.
// Chạy: node tools/noi_kho/dung_v33.js
const fs = require('fs'), path = require('path');
const D = path.join(__dirname, '../../Posgieo 2.0/chay_thu');
let s = fs.readFileSync(path.join(D, 'thu_posgieo_moi_v32.html'), 'utf8');
const chen = (tim, them) => {
  const i = s.lastIndexOf(tim);
  if (i < 0) throw new Error('Không thấy ' + tim);
  s = s.slice(0, i) + them + s.slice(i);
};
const doi = (cu, moi) => {
  if (s.split(cu).length !== 2) throw new Error('Cần đúng một chỗ: ' + cu);
  s = s.replace(cu, () => moi);
};
for (const t of ['fstore={', 'UnitEngine={', 'refillRulesSnapPOS=', 'getPrimaryRefillRulePOS=', 'ensurePrepVesselsPOS=', 'posDateKey='])
  doi('\nconst ' + t, '\nvar ' + t);
doi("Object.defineProperty(_prepSug,'list',{get:", "Object.defineProperty(_prepSug,'list',{configurable:true,get:");
chen('&lt;/body&gt;&lt;/html&gt;</textarea>', '&lt;script src="../noi/noi_kho_man.v1.js"&gt;&lt;/script&gt;\n');
chen('</body>', '<script src="../noi/noi_kho.v1.js"></script>\n<script src="../noi/noi_vo.v1.js"></script>\n<script src="../noi/noi_ca.v1.js"></script>\n');
fs.writeFileSync(path.join(D, 'thu_posgieo_moi_v33.html'), s);
console.log('thu_posgieo_moi_v33.html');
