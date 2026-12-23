// Dựng bản vỏ Quản lý v7 = v6 + lớp nối dữ liệu (chỉ chạy khi ?kho=emu). Không sửa bản cũ, không đổi giao diện.
// Chạy: node tools/noi_ql/dung_ql_v7.js
const fs = require('fs'), path = require('path');
const D = path.join(__dirname, '../../Posgieo 2.0/chay_thu');
const NAP = ['ql_noi.v1.js', 'ql_po.v1.js', 'ql_kho.v1.js', 'ql_nl.v1.js', 'ql_vt.v1.js', 'ql_tra.v1.js', 'ql_xl.v1.js', 'ql_mon.v1.js', 'ql_km.v1.js', 'ql_cai.v1.js'];
const s = fs.readFileSync(path.join(D, 'thu_quanlygieo_moi_v6.html'), 'utf8');
const i = s.lastIndexOf('</body>');
if (i < 0) throw new Error('Không thấy </body>');
fs.writeFileSync(path.join(D, 'thu_quanlygieo_moi_v7.html'), s.slice(0, i) + NAP.map(f => `<script src="../noi/${f}"></script>\n`).join('') + s.slice(i));
console.log('thu_quanlygieo_moi_v7.html');
