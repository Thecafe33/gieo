// Dựng bản vỏ thử có nối kho từ bản đã duyệt (v32) — chỉ chèn thẻ nạp, không sửa mã vỏ.
// Chạy: node tools/noi_kho/dung_v33.js
const fs = require('fs'), path = require('path');
const D = path.join(__dirname, '../../Posgieo 2.0/chay_thu');
let s = fs.readFileSync(path.join(D, 'thu_posgieo_moi_v32.html'), 'utf8');
const chen = (tim, them) => {
  const i = s.lastIndexOf(tim);
  if (i < 0) throw new Error('Không thấy ' + tim);
  s = s.slice(0, i) + them + s.slice(i);
};
chen('&lt;/body&gt;&lt;/html&gt;</textarea>', '&lt;script src="../noi/noi_kho_man.v1.js"&gt;&lt;/script&gt;\n');
chen('</body>', '<script src="../noi/noi_kho.v1.js"></script>\n<script src="../noi/noi_vo.v1.js"></script>\n');
fs.writeFileSync(path.join(D, 'thu_posgieo_moi_v33.html'), s);
console.log('thu_posgieo_moi_v33.html');
