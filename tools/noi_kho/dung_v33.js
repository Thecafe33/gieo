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
// Khuyến mãi thật (noi_menu.v1.js): điều kiện tặng thay được, tổng cuối trừ giảm giá, tính riêng chia đúng tổng.
doi("const conQuaKm=()=>soLyMua()>=5&&!gio.some(l=>l.tang==='km');", "function conQuaKm(){return soLyMua()>=5&&!gio.some(l=>l.tang==='km')}");
doi('const tongCuoi=()=>tamTinh()-giamApp();', 'function giamKm(){return 0}\nconst tongCuoi=()=>tamTinh()-giamApp()-giamKm();');
doi("$('tt-goc').textContent=giamApp()?fmt(tamTinh())+' · Bán qua App −10%':'';",
  "$('tt-goc').textContent=giamApp()||giamKm()?[fmt(tamTinh()),giamApp()?'Bán qua App −10%':'',giamKm()?'Giảm giá −'+fmt(giamKm()):''].filter(Boolean).join(' · '):'';");
doi('tachDs.push({id:l.k+\'_\'+n,l,gia:giaLy(l)*(app?0.9:1)})});', 'tachDs.push({id:l.k+\'_\'+n,l,gia:Math.round(giaLy(l)*(tamTinh()?tongCuoi()/tamTinh():1))})});if(tachDs.length)tachDs[tachDs.length-1].gia+=tongCuoi()-tachDs.reduce((a,c)=>a+c.gia,0);');
chen('&lt;/body&gt;&lt;/html&gt;</textarea>', '&lt;script src="../noi/noi_kho_man.v1.js"&gt;&lt;/script&gt;\n');
chen('</body>', '<script src="../noi/noi_kho.v1.js"></script>\n<script src="../noi/noi_vo.v1.js"></script>\n<script src="../noi/noi_quan.v1.js"></script>\n<script src="../noi/pos_qr.v1.js"></script>\n<script src="../noi/noi_in.v1.js"></script>\n<script src="../noi/noi_menu.v1.js"></script>\n<script src="../noi/pos_goiy_goc.v1.js"></script>\n<script src="../noi/noi_goiy.v1.js"></script>\n<script src="../noi/noi_don.v1.js"></script>\n<script src="../noi/noi_han.v1.js"></script>\n<script src="../noi/noi_ca.v1.js"></script>\n<script src="../noi/noi_bao.v1.js"></script>\n<script src="../noi/noi_can.v1.js"></script>\n<script src="../noi/noi_them.v1.js"></script>\n');
fs.writeFileSync(path.join(D, 'thu_posgieo_moi_v33.html'), s);
console.log('thu_posgieo_moi_v33.html');
