// Gói quầy mới thành MỘT file HTML bấm thử được, không mạng, không Firebase thật:
//   node tools/noi_kho/ban_mau/dong_goi.js   →  Posgieo 2.0/chay_thu/quay_moi_dung_thu.html (chỉ quầy, dùng cho e2e)
//                                               Posgieo 2.0/chay_thu/gieo_moi_dung_thu.html (quầy + Quản lý, chung một bộ dữ liệu mẫu)
//   node tools/noi_kho/ban_mau/dong_goi.js --tep=<tệp trích dữ liệu quán> --ra=<thư mục NGOÀI kho mã>
//     → <thư mục>/gieo_quan_dung_thu.html: bản bấm thử mở ra đã có menu, công thức, vật đựng của quán.
//     Tệp đó chứa công thức và giá vốn: không để trong kho mã (kho công khai), không đưa lên Hosting.
// Mã nối và engine3 giữ nguyên; chỉ thay ba chỗ phụ thuộc nơi chạy (địa chỉ trang, địa chỉ mã, hộp chờ).
'use strict';
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '../../..'), NOI = path.join(R, 'Posgieo 2.0/noi'), doc = (...p) => fs.readFileSync(path.join(...p), 'utf8');
const thay = (s, a, b, it) => { const n = s.split(a).length - 1; if (n < it) throw new Error('Không thấy chỗ cần thay: ' + a); return s.split(a).join(b); };
const thamSo = k => (process.argv.find(a => a.startsWith('--' + k + '=')) || '').slice(k.length + 3);
const TEP = thamSo('tep'), RA = thamSo('ra');
let TEP_CHU = '';
if (TEP) {
  if (!RA) throw new Error('Có --tep thì phải có --ra=<thư mục ngoài kho mã>');
  fs.mkdirSync(RA, { recursive: true });
  const trongKho = !path.relative(fs.realpathSync(R), fs.realpathSync(RA)).startsWith('..');
  if (trongKho) throw new Error('Bản có dữ liệu quán phải ghi ra NGOÀI kho mã: ' + RA);
  const o = JSON.parse(doc(TEP));
  if (o.loai !== 'gieo-du-lieu-dung-lai') throw new Error('Không phải tệp trích dữ liệu: ' + TEP);
  TEP_CHU = JSON.stringify(o).replace(/</g, '\\u003c');
}

const ma = {};
for (const f of ['engine3.v1.js', 'data_access.v9.js']) ma[f] = doc(R, f);
for (const f of fs.readdirSync(NOI).filter(f => /^(noi|pos)_.*\.js$|^gio_vn/.test(f))) {
  let s = doc(NOI, f);
  s = s.split('document.currentScript.src').join("'https://mau/a/b/" + f + "'").split('window.parent.location.search').join("'?kho=emu'").split('location.search').join("'?kho=emu'");
  if (/saleCore: true/.test(s)) s = s.split('saleCore: true').join('saleCore: true, saleOutbox: (window.FB_MAU || parent.FB_MAU).hopCho');
  ma[f] = s;
}
ma['noi_vo.v1.js'] = thay(thay(ma['noi_vo.v1.js'], 'Đã nối kho giả lập', 'Dữ liệu mẫu đã sẵn sàng', 1), 'Không nối được kho giả lập', 'Không nạp được dữ liệu mẫu', 1);

let h = doc(R, 'Posgieo 2.0/chay_thu/thu_posgieo_moi_v35.html');
const dau = s => '<script>' + s.replace(/<\/script/gi, '<\\/script') + '</script>\n';
// Khung Kho (srcdoc đã mã hoá thực thể): cài Firebase mẫu trước mọi mã của khung.
h = thay(h, '&lt;script src="../noi/gio_vn.v1.js"&gt;&lt;/script&gt;', '&lt;script&gt;parent.MAU_KHUNG(window);MAU_NAP(\'gio_vn.v1.js\')&lt;/script&gt;', 1);
h = h.replace(/&lt;script src="\.\.\/noi\/([\w.]+)"&gt;&lt;\/script&gt;/g, (_, f) => `&lt;script&gt;MAU_NAP('${f}')&lt;/script&gt;`);
// Kho chạy ngay trong trang khi khung xem trước cấm iframe: tính sẵn chỗ sửa khai báo cho mọi mã Kho.
const tach = require('./tach_khai_bao.js'), kho = h.slice(h.indexOf('>', h.indexOf('id="warehouse-source"')) + 1, h.indexOf('</textarea>', h.indexOf('id="warehouse-source"')))
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&');
const SUA = { tep: Object.fromEntries(Object.entries(ma).filter(([f]) => /^(engine3|data_access|gio_vn|pos_goc|pos_kho_goc|noi_kho_man)\./.test(f)).map(([f, m]) => [f, tach(m)])),
  trong: [...kho.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => ({ dai: m[1].length, ...tach(m[1]) })) };
const chuoi = v => JSON.stringify(v).replace(/</g, '\\u003c');
const BAN = require('crypto').createHash('sha1').update(doc(__dirname, 'du_lieu.js') + doc(__dirname, 'du_lieu_ql.js') + doc(__dirname, 'fb_mau.js') + doc(__dirname, 'du_lieu_quan.js') + TEP_CHU).digest('hex').slice(0, 10);
const nen = (ma, app) => '<script type="application/json" id="mau-ma">' + chuoi(ma) + '</script>\n' +
  dau('window.MAU_APP=' + JSON.stringify(app) + ';window.MAU_BAN=' + JSON.stringify(BAN) + ';window.MAU_LUAT=' + doc(R, 'tools/loi_ghi/rules_thu.json').replace(/</g, '\\u003c')) +
  (app === 'ql' ? '' : dau(doc(__dirname, 'kho_trong_trang.js'))) + dau(doc(__dirname, 'fb_mau.js')) + dau(doc(__dirname, 'du_lieu.js')) + dau(doc(__dirname, 'du_lieu_ql.js')) + dau(doc(__dirname, 'du_lieu_quan.js')) + dau(doc(__dirname, 'khung.js'));
// Đặt sau <meta charset>: trình duyệt chỉ dò bảng mã trong 1.024 byte đầu.
const lap = (h, ma, khoi) => {
  h = h.replace(/<script src="\.\.\/noi\/([\w.]+)"><\/script>/g, (_, f) => { if (!ma[f]) throw new Error('thiếu ' + f); return `<script>MAU_NAP('${f}')</script>`; });
  if (!/<head[^>]*>\s*<meta charset[^>]*>/i.test(h)) throw new Error('Trang thiếu <meta charset> đầu head');
  h = h.replace(/<head[^>]*>\s*<meta charset[^>]*>/i, m => m + '\n' + khoi);
  if (/src="\.\.\//.test(h)) throw new Error('Còn mã nạp ngoài');
  return h;
};
const ghi = (ten, h, thuMuc = path.join(R, 'Posgieo 2.0/chay_thu')) => { if (TEP && thuMuc !== RA) return; fs.writeFileSync(path.join(thuMuc, ten), h); console.log('Đã gói', ten, Math.round(h.length / 1024) + ' KB'); };
h = lap(h, ma, '<script type="application/json" id="mau-sua">' + chuoi(SUA) + '</script>\n' + nen(ma, 'quay'));
ghi('quay_moi_dung_thu.html', h);

// ── Quản lý (vỏ v8) ──
const maQl = { 'engine3.v1.js': ma['engine3.v1.js'], 'data_access.v9.js': ma['data_access.v9.js'], 'unit_engine2_export_v2.js': doc(R, 'unit_engine2_export_v2.js') };
for (const f of fs.readdirSync(NOI).filter(f => /^ql_.*\.js$/.test(f))) maQl[f] = doc(NOI, f);
maQl['noi_loi.v1.js'] = ma['noi_loi.v1.js'];
maQl['ql_noi.v1.js'] = thay(thay(maQl['ql_noi.v1.js'], 'document.currentScript.src', "'https://mau/a/b/ql_noi.v1.js'", 1), 'location.search', "'?kho=emu'", 1);
const ql = lap(doc(R, 'Posgieo 2.0/chay_thu/thu_quanlygieo_moi_v8.html'), maQl, nen(maQl, 'ql'));

// ── Một tệp cả hai: chọn app nào thì ghi trang đó ra; đổi app = nhớ lựa chọn rồi nạp lại, dữ liệu mẫu dùng chung ──
const caHai = doc(__dirname, 'chon_app.html').replace('<!--APP-->', () => [['quay', h], ['ql', ql]].map(([id, t]) => `<script type="application/json" id="app-${id}">${chuoi(t)}</script>`).join('\n'));
if (!TEP) ghi('gieo_moi_dung_thu.html', caHai);
// Tệp quán đặt một lần ở trang ngoài: hai app cùng một cửa sổ nên cùng thấy.
else ghi('gieo_quan_dung_thu.html', thay(thay(caHai, 'Dữ liệu mẫu, không nối Firebase.', 'Menu, công thức, vật đựng của quán; người, tồn kho, bill là số giả. Không nối Firebase.', 1),
  '</style>\n</head>', '</style>\n<script>window.MAU_TEP=' + TEP_CHU + '</script>\n</head>', 1), RA);
