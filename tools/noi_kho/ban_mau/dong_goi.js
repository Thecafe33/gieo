// Gói quầy mới thành MỘT file HTML bấm thử được, không mạng, không Firebase thật:
//   node tools/noi_kho/ban_mau/dong_goi.js   →  Posgieo 2.0/chay_thu/quay_moi_dung_thu.html
// Mã nối và engine3 giữ nguyên; chỉ thay ba chỗ phụ thuộc nơi chạy (địa chỉ trang, địa chỉ mã, hộp chờ).
'use strict';
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '../../..'), NOI = path.join(R, 'Posgieo 2.0/noi'), doc = (...p) => fs.readFileSync(path.join(...p), 'utf8');
const RA = path.join(R, 'Posgieo 2.0/chay_thu/quay_moi_dung_thu.html');
const thay = (s, a, b, it) => { const n = s.split(a).length - 1; if (n < it) throw new Error('Không thấy chỗ cần thay: ' + a); return s.split(a).join(b); };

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
const khoi = '<script type="application/json" id="mau-sua">' + JSON.stringify(SUA).replace(/</g, '\\u003c') + '</script>\n' + '<script type="application/json" id="mau-ma">' + JSON.stringify(ma).replace(/</g, '\\u003c') + '</script>\n' +
  dau('window.MAU_BAN=' + JSON.stringify(require('crypto').createHash('sha1').update(doc(__dirname, 'du_lieu.js') + doc(__dirname, 'fb_mau.js')).digest('hex').slice(0, 10)) + ';window.MAU_LUAT=' + doc(R, 'tools/loi_ghi/rules_thu.json').replace(/</g, '\\u003c')) +
  dau(doc(__dirname, 'kho_trong_trang.js')) + dau(doc(__dirname, 'fb_mau.js')) + dau(doc(__dirname, 'du_lieu.js')) + dau(doc(__dirname, 'khung.js'));
h = h.replace(/<script src="\.\.\/noi\/([\w.]+)"><\/script>/g, (_, f) => { if (!ma[f]) throw new Error('thiếu ' + f); return `<script>MAU_NAP('${f}')</script>`; });
if (!/<head[^>]*>\s*<meta charset[^>]*>/i.test(h)) throw new Error('Trang thiếu <meta charset> đầu head');
h = h.replace(/<head[^>]*>\s*<meta charset[^>]*>/i, m => m + '\n' + khoi);   // sau charset: trình duyệt chỉ dò bảng mã trong 1.024 byte đầu
if (/src="\.\.\//.test(h)) throw new Error('Còn mã nạp ngoài');
fs.writeFileSync(RA, h);
console.log('Đã gói', path.relative(R, RA), Math.round(h.length / 1024) + ' KB');
