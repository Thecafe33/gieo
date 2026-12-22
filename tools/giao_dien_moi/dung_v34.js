// Dựng bản vỏ v34 (tối ưu giao diện) từ v33 — không sửa bản cũ, không đổi luồng.
// Chạy: node tools/giao_dien_moi/dung_v34.js
const fs = require('fs'), path = require('path');
const D = path.join(__dirname, '../../Posgieo 2.0/chay_thu');
let s = fs.readFileSync(path.join(D, 'thu_posgieo_moi_v33.html'), 'utf8');
const dem = {};

// 1. Chữ xám nhạt → đậm hơn. 2. Chữ dưới 13px → nâng lên (chỉ đổi khai báo CSS, không đụng phông nhúng).
const doi = (re, moi, ten) => { s = s.replace(re, (...a) => { dem[ten] = (dem[ten] || 0) + 1; return moi(...a); }); };
doi(/(?<![-\w])color:\s*(#999999|#999|#888888|#888|#aaaaaa|#aaa|#8e8e93|#9ca3af)(?![0-9a-fA-F])/g, () => 'color:#5f6875', 'màu xám');
doi(/(?<![-\w])color:\s*(#bbbbbb|#bbb)(?![0-9a-fA-F])/g, () => 'color:#747c88', 'màu xám rất nhạt');
doi(/--mo:#8a8a8a(?![0-9a-fA-F])/g, () => '--mo:#5f6875', 'màu chữ phụ');
const CO = { '9': '11', '9.5': '11', '10': '12', '10.5': '12', '11': '12.5', '11.5': '13', '12': '13', '12.5': '13' };
doi(/font-size:\s*(9|9\.5|10|10\.5|11|11\.5|12|12\.5)px/g, (m, n) => `font-size:${CO[n]}px`, 'cỡ chữ');

// Màu khai trong chuỗi JavaScript / biến của khung Kho.
doi(/(['"])#(999|888)\1/g, (m, q) => `${q}#5f6875${q}`, 'màu xám (JS)');
doi(/--gt:#999(?![0-9a-fA-F])/g, () => '--gt:#5f6875', 'màu xám (JS)');
doi(/#a67c1f/gi, () => '#7f5e10', 'vàng chữ');
doi(/#a89a7e/gi, () => '#7d6f54', 'nâu chữ');

// 3. Lớp tối ưu cho vỏ chính.
const CSS = `<style id="toi-uu-v34">
/* Cảm ứng: bỏ trễ chạm đúp, không kéo-để-tải-lại, không bôi đen chữ khi chạm giữ */
html,body{overscroll-behavior:none}
button,a,input,label,select,textarea,[onclick]{touch-action:manipulation}
body{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
input,textarea{-webkit-user-select:text;user-select:text}
.pp-hop,.chong .pp-hop,#o-sdb{overscroll-behavior:contain}
/* Phản hồi khi nhấn (thuộc tính scale không đè transform sẵn có) */
button:not(:disabled):active,.chip:active,.mon:active{scale:.97}
/* Vùng bấm tối thiểu 44px, giữ nguyên hình dạng */
.chip{height:44px}
.x{width:44px;height:44px}
.nut-nho{height:44px}
.lien{min-height:44px}
#hi-loc+.chon-nut{min-height:44px}
.sl-nut button,.seg button,.sua,.gy-nut,.gy-x{position:relative}
.sl-nut button::after{content:"";position:absolute;inset:-7px}
.seg button::after{content:"";position:absolute;inset:-4px 0}
.sua::after,.gy-nut::after{content:"";position:absolute;inset:-9px -4px}
button.x{min-width:44px;min-height:44px}
div.chu.cham{position:relative}
div.chu.cham::after{content:"";position:absolute;inset:-6px 0}
.seg button{color:#4b5563}
.seg button.on{color:#111}
.gy-x::after{content:"";position:absolute;inset:-8px}
/* Mọi hộp nằm giữa màn hình */
.pp.day-duoi,.pp.thap,.chong{align-items:center;justify-content:center;padding:18px 12px}
.pp.day-duoi .pp-hop,.pp.thap .pp-hop,.chong .pp-hop{border-radius:44px;max-height:92%;animation:hop-noi .24s cubic-bezier(.2,.9,.3,1.08)}
.dang-dong.pp.day-duoi .pp-hop,.dang-dong.pp.thap .pp-hop,.dang-dong.chong .pp-hop{animation:hop-chim .16s ease forwards}
/* Bớt việc cho máy yếu: nền mây giữ dáng nhưng bỏ lớp làm nhoè và lớp hạt */
.bn-mo i{filter:none!important}
.bn-mo .n1{background:radial-gradient(closest-side,#c6d0d9 0%,#c6d0d9b0 55%,#c6d0d900 100%)}
.bn-mo .n2{background:radial-gradient(closest-side,#a1aebc 0%,#a1aebcb0 55%,#a1aebc00 100%)}
.bn-mo .g{background:radial-gradient(closest-side,#fff 0%,#e4e8edd0 60%,#c1cbd400 100%)}
.bn-mo:after{display:none}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
</style>
<script id="toi-uu-v34-js">
// Chạm vào khung bao của ô nhập (ô chỉ cao 26–38px) cũng đưa con trỏ vào ô.
document.addEventListener('click',e=>{
  if(e.target.closest('input,button,a,select,textarea,[onclick]'))return;
  let n=e.target;
  for(let i=0;i<2&&n&&n!==document.body;i++,n=n.parentElement){
    const ds=n.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=hidden])');
    if(ds.length===1&&n.offsetHeight<=96){ds[0].focus();return;}
  }
});
</script>
`;

// 4. Lớp tối ưu cho khung Kho (nằm trong textarea nên phải thoát ký tự).
const KHO = `<style id="toi-uu-v34-kho">
button,input,label,select,[onclick]{touch-action:manipulation}
body{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;overscroll-behavior:none}
input,textarea{-webkit-user-select:text;user-select:text}
button:not(:disabled):active{scale:.97}
.btn-close-screen{min-width:44px;min-height:44px}
button[style*="height:40px"],button[style*="height:36px"],button[onclick*="Label"]{min-height:44px;min-width:44px}
input:not([type=checkbox]):not([type=radio]){min-height:44px}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
</style>
`;
const chen = (tim, them) => {
  const i = s.lastIndexOf(tim);
  if (i < 0) throw new Error('Không thấy ' + tim);
  s = s.slice(0, i) + them + s.slice(i);
};
const thoat = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
chen('&lt;/body&gt;&lt;/html&gt;</textarea>', thoat(KHO));
chen('</body>', CSS);
fs.writeFileSync(path.join(D, 'thu_posgieo_moi_v34.html'), s);
console.log('thu_posgieo_moi_v34.html', JSON.stringify(dem));
