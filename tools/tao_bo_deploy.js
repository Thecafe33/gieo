// Sinh 3 BỘ FILE DEPLOY theo mùa vào ban_deploy/ (đặt sẵn đúng tên — tải thư mục về, chép đè vào thư mục deploy):
//   ban_deploy/thuong/     — bản BÌNH THƯỜNG (không Gấu Noel, không lì xì)
//   ban_deploy/giangsinh/  — bản GIÁNG SINH 2026 (Gấu Noel ở pos / PosX / posgieo / kiosk + index Giáng sinh)
//   ban_deploy/tet/        — bản TẾT 2027 (lì xì ở pos / PosX / index Tết; không Gấu Noel)
// Mỗi bộ gồm các app trong repo + đúng các file .js mà app trong bộ đó nạp (tự dò thẻ <script src>).
// File gốc vẫn ở gốc repo (tool sinh bản / test / predeploy đọc ở đó) — KHÔNG sửa tay trong ban_deploy/.
//
//   node tools/tao_bo_deploy.js        (chạy sau tools/tao_ban_tet.js, tao_ban_giangsinh.js, tao_ban_thu.js)
// Sửa file gốc → chạy lại; tests/bo_deploy.test.js báo nếu quên.
'use strict';
const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '..'), OUT = path.join(ROOT, 'ban_deploy');
const { boGauNoel } = require('./gau_noel/bo_gau.js');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const giu = f => () => rd(f), go = f => () => boGauNoel(rd(f));

// tên trong bộ → cách lấy nội dung
// [GỘP 16/11 — docs/KE_HOACH_THAY_QUANLYGIEO_VA_GON_SIDEBAR_16-11.md] quanlygieo2 đã nhập vào quanlygieo.html (một nguồn).
// quanlygieo2.html chỉ còn là trang chuyển hướng về quanlygieo.html (lối tắt cũ vẫn chạy).
const CHUNG = { 'quanlygieo2.html': giu('quanlygieo2.html'), 'kiem_toan_kho.html': giu('kiem_toan_kho.html'), 'quanlygieo.html': giu('quanlygieo.html'), 'quanlygieo_thu.html': giu('quanlygieo_thu.html'),
  // [MUSIC33 16/12] trang khách chọn nhạc TC33 — không theo mùa (docs/KE_HOACH_NHAC_TC33_16-12.md)
  'music33.html': giu('music33.html'),
  // [SỔ DOANH THU 21/12] trang ghi bù Sổ doanh thu — không theo mùa (docs/KE_HOACH_SO_DOANH_THU_21-12.md)
  'ghi_so_doanh_thu.html': giu('ghi_so_doanh_thu.html') };
const BO = {
  thuong: Object.assign({}, CHUNG, {
    'pos.html': go('pos.html'), 'PosX.html': go('PosX.html'), 'posgieo.html': go('posgieo.html'), 'posgieo_thu.html': go('posgieo_thu.html'),
    'kiosk.html': go('kiosk.html'), 'index.html': giu('index.html'), 'manage.html': go('manage.html')
  }),
  giangsinh: Object.assign({}, CHUNG, {
    'pos.html': giu('pos.html'), 'PosX.html': giu('PosX.html'), 'posgieo.html': giu('posgieo.html'), 'posgieo_thu.html': giu('posgieo_thu.html'),
    'kiosk.html': giu('kiosk.html'), 'index.html': giu('index_giangsinh.html'), 'manage.html': giu('manage.html')
  }),
  tet: Object.assign({}, CHUNG, {
    'pos.html': giu('pos_tet.html'), 'PosX.html': giu('PosX_tet.html'), 'posgieo.html': go('posgieo.html'), 'posgieo_thu.html': go('posgieo_thu.html'),
    'kiosk.html': go('kiosk.html'), 'index.html': giu('index_tet.html'), 'manage.html': go('manage.html')
  })
};
const MO_TA = {
  thuong: 'BẢN BÌNH THƯỜNG — không Gấu Noel, không lì xì',
  giangsinh: 'BẢN GIÁNG SINH 2026 — Gấu Noel (pos / PosX / posgieo / kiosk / manage) + index Giáng sinh',
  tet: 'BẢN TẾT 2027 — lì xì (pos / PosX / index Tết), không Gấu Noel'
};

// .js cục bộ app nạp: <script src="x.js?…">, <script src="js/posgieo/x.v1.js"> và document.write('<scr'+'ipt src="x.js?…">').
// Trước 25/10 regex không nhận dấu '/' → file trong thư mục con bị BỎ QUA IM LẶNG (kế hoạch tách posgieo T1).
// Nay: mọi src không có giao thức đều được xét; đường hợp lệ (tương đối, không '..', không bắt đầu bằng '/') được gom
// theo ĐƯỜNG ĐẦY ĐỦ; đường cục bộ không hợp lệ → báo lỗi (không bỏ qua).
const { jsCucBoCua, laJsCucBo } = require('./tach_posgieo/nguon');
function jsCuaApp(h) {
  const out = [];
  for (const f of jsCucBoCua(h)) {
    if (!laJsCucBo(f)) throw new Error('đường JS không hợp lệ cho bộ deploy (phải tương đối, không "..", không bắt đầu bằng "/"): ' + f);
    out.push(f);
  }
  return out;
}
// Giữ MỌI bản của một họ file có số bản (ten.vN.js) trong js/posgieo/ (HTML cũ còn cache vẫn xin bản cũ) — một quy tắc
// chung thay vì thêm regex cho từng họ (kế hoạch tách posgieo T3).
function banCuCungHo(root, f) {
  const m = /^(js\/posgieo\/.+)\.v\d+\.js$/.exec(f); if (!m) return [];
  const dir = path.join(root, path.dirname(f)); if (!fs.existsSync(dir)) return [];
  const goc = path.basename(m[1]);
  return fs.readdirSync(dir).filter(x => new RegExp('^' + goc.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\.v\\d+\\.js$').test(x)).map(x => path.dirname(f) + '/' + x);
}
/** Ghi một bộ ra thư mục: tạo thư mục cha cho đường lồng nhau (kế hoạch tách posgieo T2). */
function ghiBo(dir, files) {
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  for (const [f, c] of Object.entries(files)) { const dst = path.join(dir, f); fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.writeFileSync(dst, c); }
}
/** Nội dung từng bộ: { bo: { tên: Buffer|string } } */
function dung() {
  const kq = {};
  for (const ten of Object.keys(BO)) {
    const files = {}, js = new Set();
    for (const [dst, lay] of Object.entries(BO[ten])) { files[dst] = lay(); jsCuaApp(files[dst]).forEach(f => js.add(f)); }
    // HTML cũ còn trong cache vẫn xin các bộ tính immutable đã phát hành.
    if([...js].some(f=>/^lai_lo\.v\d+\.js$/.test(f)))
      fs.readdirSync(ROOT).filter(f=>/^lai_lo\.v\d+\.js$/.test(f)).forEach(f=>js.add(f));
    if([...js].some(f=>/^cham_cong\.v\d+\.js$/.test(f)))
      fs.readdirSync(ROOT).filter(f=>/^cham_cong\.v\d+\.js$/.test(f)).forEach(f=>js.add(f));
    if([...js].some(f=>/^gieo_automation(?:_pos)?\.v\d+\.js$/.test(f)))
      fs.readdirSync(ROOT).filter(f=>/^gieo_automation(?:_pos)?\.v\d+\.js$/.test(f)).forEach(f=>js.add(f));
    // Giữ các bản Engine immutable đã phát hành: Hosting thay release có thể phục vụ HTML còn cache.
    if([...js].some(f=>/^unit_engine\.v\d+\.js$/.test(f)))
      fs.readdirSync(ROOT).filter(f=>/^unit_engine\.v\d+\.js$/.test(f)).forEach(f=>js.add(f));
    if([...js].some(f=>/^(?:unit_engine2(?:_store)?|gieo_engine2_pos)_v\d+\.js$/.test(f)))
      fs.readdirSync(ROOT).filter(f=>/^(?:unit_engine2(?:_store)?|gieo_engine2_pos)_v\d+\.js$/.test(f)).forEach(f=>js.add(f));
    // Bản xuất kiểm toán kho: v1 ĐÃ deploy (kiem_toan_kho.html cũ còn cache trỏ tới) → giữ mọi bản.
    if([...js].some(f=>/^unit_engine2_export_v\d+\.js$/.test(f)))
      fs.readdirSync(ROOT).filter(f=>/^unit_engine2_export_v\d+\.js$/.test(f)).forEach(f=>js.add(f));
    [...js].forEach(f => banCuCungHo(ROOT, f).forEach(x => js.add(x)));
    for (const f of [...js].sort()) {
      if (!fs.existsSync(path.join(ROOT, f))) throw new Error(ten + ': app nạp ' + f + ' nhưng repo không có file này');
      files[f] = fs.readFileSync(path.join(ROOT, f));
    }
    files['DANH_SACH.txt'] = MO_TA[ten] + '\n\nChép TẤT CẢ file dưới đây vào thư mục deploy (public/ — ghi đè), GIỮ NGUYÊN thư mục con (vd js/posgieo/…\n' +
      '→ public/js/posgieo/…, không chép phẳng ra public/), rồi firebase deploy --only hosting.\n' +
      'Không xoá các file .js bản cũ đang có trong thư mục deploy (máy còn bản HTML cũ trong bộ nhớ đệm vẫn xin chúng).\n\n' +
      Object.keys(files).filter(f => f !== 'DANH_SACH.txt').sort().map(f => '  ' + f).join('\n') + '\n';
    kq[ten] = files;
  }
  return kq;
}
module.exports = { BO, dung, jsCuaApp, banCuCungHo, ghiBo, OUT };

if (require.main === module) {
  const kq = dung();
  for (const ten of Object.keys(kq)) {
    const dir = path.join(OUT, ten);
    ghiBo(dir, kq[ten]);
    console.log('✅ ban_deploy/' + ten + ' — ' + Object.keys(kq[ten]).length + ' file');
  }
}
