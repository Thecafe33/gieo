// Mẫu duyệt «Đếm ly» (chưa nối dữ liệu, số ví dụ): chèn màn mẫu vào vỏ POS v35 và vỏ Quản lý v8 để dùng đúng khung, phông, nút.
// Chạy: node tools/giao_dien_moi/mau_dem_ly.js   → Posgieo 2.0/mau/mau_dem_ly_pos_v1.html, mau_dem_ly_quanly_v1.html
const fs = require('fs'), path = require('path');
const D = path.join(__dirname, '../../Posgieo 2.0');
const dung = (goc, ra, than) => {
  const s = fs.readFileSync(path.join(D, 'chay_thu', goc), 'utf8'), i = s.lastIndexOf('</body>');
  if (i < 0) throw new Error('Không thấy </body> ở ' + goc);
  // Vỏ nằm ở chay_thu/, mẫu nằm ở mau/ — bỏ thẻ nạp lớp nối để mẫu chỉ chạy dữ liệu ví dụ.
  const sach = s.slice(0, i).replace(/<script src="\.\.\/noi\/[^"]*"><\/script>\n?/g, '');
  fs.writeFileSync(path.join(D, 'mau', ra), sach + than + s.slice(i));
  console.log(ra);
};

dung('thu_posgieo_moi_v35.html', 'mau_dem_ly_pos_v1.html', `<style id="mau-dem-ly">
.ly-the{background:#fff;border-radius:34px;box-shadow:var(--vien);padding:16px 16px 18px;margin-bottom:12px}
.ly-dau{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
.ly-ten{font-size:24px}.ly-ten small{display:block;font-size:13px;color:var(--mo)}
.ly-tong{font-size:40px;line-height:1;color:var(--c);letter-spacing:-.02em}.ly-tong small{font-size:15px;color:var(--mo);margin-left:4px}
.ly-hang{display:flex;align-items:center;justify-content:space-between;gap:10px;background:#f5f5f7;border-radius:999px;padding:6px 6px 6px 18px;margin-top:8px}
.ly-hang span{font-size:15px}.ly-hang span small{display:block;font-size:12.5px;color:var(--mo)}
.ly-nut{display:flex;align-items:center;gap:4px}
.ly-nut button{width:52px;height:52px;border-radius:50%;background:#fff;color:var(--c);font-size:28px;line-height:1}
.ly-nut input{width:76px;height:52px;border:0;border-radius:20px;background:#fff;text-align:center;font:inherit;font-size:28px;color:#111}
.ly-bao{background:#fff6e0;color:#7f5e10;border-radius:26px;padding:12px 16px;font-size:14.5px;margin-bottom:12px}
</style>
<script>
(function(){
  const CAY=50, LY={m:{ten:'Ly M',cay:11,le:3},l:{ten:'Ly L',cay:1,le:12}};
  let chi=['m','l'];
  const tong=k=>LY[k].cay*CAY+LY[k].le;
  const the=k=>'<div class="ly-the"><div class="ly-dau"><div class="ly-ten">'+LY[k].ten+'<small>1 cây = '+CAY+' ly</small></div><div class="ly-tong" id="t-'+k+'">'+tong(k)+'<small>ly</small></div></div>'
    +[['cay','Cây nguyên','chưa bóc'],['le','Ly lẻ','ở cây đang dùng']].map(([o,t,p])=>'<div class="ly-hang"><span>'+t+'<small>'+p+'</small></span><div class="ly-nut"><button onclick="lyDoi(\\''+k+'\\',\\''+o+'\\',-1)" aria-label="Bớt">−</button><input inputmode="numeric" aria-label="'+t+' '+LY[k].ten+'" id="'+o+'-'+k+'" value="'+LY[k][o]+'" oninput="lyGo(\\''+k+'\\',\\''+o+'\\',this.value)"><button onclick="lyDoi(\\''+k+'\\',\\''+o+'\\',1)" aria-label="Thêm">+</button></div></div>').join('')+'</div>';
  window.lyGo=(k,o,v)=>{LY[k][o]=Math.max(0,parseInt(v,10)||0);$('t-'+k).innerHTML=tong(k)+'<small>ly</small>'};
  window.lyDoi=(k,o,d)=>{lyGo(k,o,LY[k][o]+d);$(o+'-'+k).value=LY[k][o]};
  window.lyMan=()=>{chi=['m','l'];LY.l.cay=1;LY.l.le=12;caTrang('Đếm ly · Giao két','<div class="ca-phu">Người nhận két đếm số ly đang có. Máy không hiện số phải còn.</div>'+chi.map(the).join(''),
    '<button class="nut" onclick="lyLai()">Xác nhận đếm</button>','lyMan()')};
  window.lyLai=()=>{LY.l.cay=0;LY.l.le=0;caTrang(   // đếm lại thì nhập lại từ đầu
    'Đếm lại Ly L','<div class="ly-bao">Số vừa đếm chưa khớp. Đếm lại Ly L một lần.</div>'+the('l'),
    '<button class="nut" onclick="lyXong()">Xác nhận đếm lại</button>','lyMan()')};
  window.lyXong=()=>{toast('Đã ghi số ly — chênh lệch đã báo Quản lý');lyMan()};
  const mo=()=>{$('m-dn').classList.add('an');$('chao27').classList.add('an');moMan('m-ca');lyMan()};
  addEventListener('load',()=>setTimeout(mo,300));
})();
</script>
`);

dung('thu_quanlygieo_moi_v8.html', 'mau_dem_ly_quanly_v1.html', `<style id="mau-dem-ly">
.ly-bang{width:100%;border-collapse:collapse;font-size:14px}
.ly-bang th{font-size:12px;color:var(--mo);font-weight:400;text-align:right;padding:0 0 6px}
.ly-bang td{text-align:right;padding:10px 0;border-top:1px solid #f1f2f4;white-space:nowrap}
.ly-bang th:first-child,.ly-bang td:first-child{text-align:left}
.ly-bang td.lech{font-size:17px}.ly-bang td.do-n{color:#b91c1c}.ly-bang td.ok{color:#15803d}
.ly-tq{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px}
.ly-tq>div{background:#fff;border-radius:30px;box-shadow:var(--vien);padding:16px}
.ly-tq b{display:block;font-size:30px;line-height:1.15}.ly-tq span{display:block;font-size:12.5px;color:var(--mo)}
.ly-tq .xau{box-shadow:inset 0 0 0 1.5px #f1a9a9}.ly-tq .xau b{color:#b91c1c}
</style>
<script>
(function(){
  const lech=n=>n===0?'<td class="lech ok">khớp</td>':'<td class="lech '+(n<-2||n>2?'do-n':'')+'">'+(n>0?'+':'−')+Math.abs(n)+'</td>';
  const ca=(tua,phu,ds)=>'<div class="the"><div class="the-t"><b>'+tua+'</b><small>'+phu+'</small></div><table class="ly-bang"><tr><th>Ly</th><th>Đầu</th><th>Nhập</th><th>Bán</th><th>Hỏng</th><th>Đếm</th><th>Lệch</th></tr>'
    +ds.map(([t,d,n,b,h,c])=>'<tr><td>'+t+'</td><td>'+d+'</td><td>'+n+'</td><td>'+b+'</td><td>'+h+'</td><td>'+c+'</td>'+lech(c-(d+n-b-h))+'</tr>').join('')+'</table></div>';
  const mau=()=>{
    di('kho');
    $('tua').textContent='Ly';$('mo-ta').textContent='Đếm lúc mở ca, mỗi lần giao két và đóng ngày · số ví dụ';
    $('noi').innerHTML='<div class="ly-tq"><div><span>Ly M · lệch hôm nay</span><b>−1</b><span>còn 455 ly</span></div><div class="xau"><span>Ly L · lệch hôm nay</span><b>−4</b><span>còn 531 ly</span></div></div>'
      +ca('Ca 1 · Lan','07:00 → 13:00 · Minh đếm khi nhận',[['M',237,500,182,2,553],['L',112,0,46,0,62]])
      +ca('Ca 2 · Minh','13:00 → 21:30 · đếm lúc đóng ngày',[['M',553,0,96,1,455],['L',62,500,31,0,531]])
      +'<div class="the"><div class="the-t"><b>Món được đếm là ly</b><small>thêm size tuỳ ý</small></div>'
      +[['Ly nhựa M','1 cây = 50 ly',1],['Ly nhựa L','1 cây = 50 ly',1],['Ly giấy nóng','chưa đếm',0]].map(([t,p,on])=>'<div class="hang"><div class="chu">'+t+'<small>'+p+'</small></div><button class="gat '+(on?'on':'')+'" role="switch" aria-checked="'+!!on+'" aria-label="Đếm '+t+'" onclick="this.classList.toggle(\\'on\\')"></button></div>').join('')+'</div>';
  };
  addEventListener('load',()=>setTimeout(mau,300));
})();
</script>
`);
