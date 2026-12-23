// Dựng bản vỏ Quản lý v8 từ v7 — cả quán là MỘT kho (chủ dự án 23/12): bỏ mục Vị trí / quy tắc refill và việc «Kiểm tra refill».
// Chạy: node tools/noi_ql/dung_ql_v8.js
const fs = require('fs'), path = require('path');
const D = path.join(__dirname, '../../Posgieo 2.0/chay_thu');
let s = fs.readFileSync(path.join(D, 'thu_quanlygieo_moi_v7.html'), 'utf8');
const doi = (cu, moi) => {
  if (s.split(cu).length !== 2) throw new Error('Cần đúng một chỗ: ' + cu);
  s = s.replace(cu, () => moi);
};
doi("['vt','Vị trí'],", '');
doi("['Kiểm tra refill','Bắt buộc',1],", '');
doi('phát hiện khi giao ca', 'phát hiện khi kiểm kê');
fs.writeFileSync(path.join(D, 'thu_quanlygieo_moi_v8.html'), s);
console.log('thu_quanlygieo_moi_v8.html');
