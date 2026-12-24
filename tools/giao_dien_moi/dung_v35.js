// Dựng bản vỏ v35 từ v34 — cả quán là MỘT kho (chủ dự án 23/12): bỏ Refill / quầy và đếm giao ca.
// Đầu ca: quỹ → kiểm kê → hạn dùng → việc đầu ca. Kết ca: đối soát → bán thành phẩm → kiểm kê → bàn giao → đóng ngày.
// Chạy: node tools/giao_dien_moi/dung_v35.js
const fs = require('fs'), path = require('path');
const D = path.join(__dirname, '../../Posgieo 2.0/chay_thu');
let s = fs.readFileSync(path.join(D, 'thu_posgieo_moi_v34.html'), 'utf8');
const doi = (cu, moi, lan = 1) => {
  const n = s.split(cu).length - 1;
  if (n !== lan) throw new Error(`Cần ${lan} chỗ, thấy ${n}: ${cu.slice(0, 80)}`);
  s = s.split(cu).join(moi);
};
// Bỏ cả đoạn từ `tu` tới ngay trước `den`.
const bo = (tu, den, thay = '') => {
  const i = s.indexOf(tu), j = s.indexOf(den, i + tu.length);
  if (i < 0 || j < 0 || s.indexOf(tu, i + 1) >= 0) throw new Error('Không cắt được đoạn: ' + tu.slice(0, 80));
  s = s.slice(0, i) + thay + s.slice(j);
};

// ── Khung Kho (nằm trong textarea, đã escape) ──
bo('&lt;button type="button" class="kho-tile" onclick="openRefillScreen()"&gt;', '&lt;button type="button" class="kho-tile"');
bo('&lt;div id="refillScreen" class="screen"&gt;', '&lt;div id="', '');
bo('var refillRulesSnapPOS=', 'var getPrimaryRefillRulePOS=', 'var refillRulesSnapPOS=()=&gt;snapshot([]);\n');
// Còn 7 ô: ô lẻ cuối trải hết hàng, không để trống nửa màn.
const LUOI = '.kho-tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:repeat(4,minmax(0,1fr));height:100%;gap:8px;}';
doi(LUOI, LUOI + '\n#khoScreen .kho-tile:last-child:nth-child(odd){grid-column:1/-1}');

// ── Đầu ca ──
doi("chamBuoc(1,4,'dauCa')", "chamBuoc(1,3,'dauCa')", 2);
doi("chamBuoc(4,4,'dauCa')", "chamBuoc(3,3,'dauCa')");
bo("const HANG_QUAY=", "const HANG_KK=");
doi('// ---------- đếm hàng (đếm giao ca đầu/cuối ca, kiểm kê đầu/cuối ca) ----------', '// ---------- đếm hàng (kiểm kê đầu / cuối ca) ----------');
doi('// ---------- ĐẦU CA: tiền quỹ → đếm giao ca → kiểm kê → hạn dùng → việc đầu ca ----------\nlet demLai=false;\n',
  '// ---------- ĐẦU CA: tiền quỹ → kiểm kê → hạn dùng → việc đầu ca ----------\n');
bo('  if(n===2){demLai=false;', '  manHan(\'open\')',
  "  if(n<4)return manDem('Kiểm kê đầu ca','Đếm các nguyên liệu Quản lý chọn kiểm mỗi ca.',HANG_KK,'Xác nhận kiểm kê','dauCa(4)',chamBuoc(2,3,'dauCa'));\n");
bo('function demGiaoLai(){', '// ---------- KIỂM HẠN DÙNG');

// ── Kết ca ──
doi('// ---------- KẾT CA 8 BƯỚC: 1 đối soát · 2 thiếu đồ · 3 refill · 4 đếm quầy · 5 bán thành phẩm · 6 kiểm kê · 7 bàn giao · 8 đóng ngày ----------',
  '// ---------- KẾT CA 5 BƯỚC (số trong mã giữ như POS đang chạy): 1 đối soát · 5 bán thành phẩm · 6 kiểm kê · 7 bàn giao · 8 đóng ngày ----------');
doi('let btpI=0,refillOk=false,giuLaiCho=0;', 'let btpI=0,giuLaiCho=0;');
doi("const chanKc=n=>chamBuoc(n,8,'kc');",
  "const KC_BUOC=[1,5,6,7,8];\nconst chanKc=n=>chamBuoc(KC_BUOC.indexOf(n)+1,5,'kcBuoc');\nfunction kcBuoc(i){kc(KC_BUOC[i-1])}");
bo('  if(n===2)return caTrang(\'Thiếu đồ bắt buộc\'', '  if(n===5){btpI=0;return veBtp()}', '  if(n<5)n=5;\n');
doi("['Refill','4 quy tắc đang bật, 1 đang dưới mức tối thiểu',0],", '');
doi(",\n  kc2:['Kết ca',()=>{moMan('m-ca');kc(2)}],kc3:['Kết ca',()=>{moMan('m-ca');kc(3)}]};", '};');
doi('  kc(2)\n', '  kc(5)\n');
bo('<div class="pp thap an" id="o-lydo">', '<div class="pp ');
bo('function moLyDo(){', 'function ', '');

// ── Phí bán qua App chỉnh được trên máy (trước: cứng 10%) ──
doi("const giamApp=()=>app?Math.round(tamTinh()*0.1):0;", "const phiApp=()=>{try{const x=JSON.parse(localStorage.getItem('appFeeSettings_gieogieo'));const p=x?Number(x.feePct):10;return p>=0&&p<=100?p:10}catch(e){return 10}};const giamApp=()=>app?Math.round(tamTinh()*phiApp()/100):0;");
doi("giamApp()?'Bán qua App −10%':''", "giamApp()?'Bán qua App −'+phiApp()+'%':''");
doi("toast(app?'Bán qua App: khấu trừ phí sàn 10%':'Đã tắt Bán qua App')", "toast(app?'Bán qua App: khấu trừ phí sàn '+phiApp()+'%':'Đã tắt Bán qua App')");
doi("d.app?' · Bán qua App (−10%)':''", "d.app?' · Bán qua App (−'+(d.phiApp??phiApp())+'%)':''");
doi("   ['Máy in',`Bill", "   ['Phí bán qua App',`Đang trừ ${phiApp()}%`,'M19 5L5 19M6.5 9a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM17.5 20a2.5 2.5 0 100-5 2.5 2.5 0 000 5z','moPhiApp()',[]],\n   ['Máy in',`Bill");

doi("<small>Khấu trừ phí sàn 10%</small>", "<small id=\"phi-chu\">Khấu trừ phí sàn</small>");

// ── Giờ Việt Nam (A7): nạp vnDate trước mọi mã ở vỏ và khung Kho, bỏ vnDate giả theo giờ máy, đọc ngày giờ qua vnDate. ──
doi('const vnDate=(x=Date.now())=&gt;new Date(x);', '');
const chenTruoc = (moc, them, tu = 0) => { const i = s.indexOf(moc, tu); if (i < 0) throw new Error('Không thấy chỗ chèn: ' + moc); s = s.slice(0, i) + them + s.slice(i); };
chenTruoc('\n<script>\n', '\n<script src="../noi/gio_vn.v1.js"></script>');
chenTruoc('&lt;script&gt;', '&lt;script src="../noi/gio_vn.v1.js"&gt;&lt;/script&gt;', s.indexOf('id="warehouse-source"'));
s = s.split('new Date(').join('vnDate(');
// ── Đếm / cân mù + ô PIN ở khung Kho (24/12): giấu số sổ, che PIN, cho lớp nối gán người ký khi chỉ một người trong ca. ──
s = require('../noi_kho/che_so_kho.js').khung(s);
s = require('./gop_y_24_12.js').vo(s);
fs.writeFileSync(path.join(D, 'thu_posgieo_moi_v35.html'), s);
console.log('thu_posgieo_moi_v35.html');
