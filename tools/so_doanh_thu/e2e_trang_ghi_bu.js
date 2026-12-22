// ghi_so_doanh_thu.html — trang độc lập ghi bù Sổ doanh thu: chia theo tháng, bỏ ngày 0đ trước ngày bán đầu tiên,
// dừng khi lỗi cấu hình. Máy chủ gieoSoDoanhThu GIẢ (không chạm Sheet thật); Firebase giả (tools/tet/e2e/mockfb.js).
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const ROOT=path.resolve(__dirname,'../..');let mock=fs.readFileSync(ROOT+'/tools/tet/e2e/mockfb.js','utf8');
mock+=`;(function(){const A=firebase.auth;firebase.auth=function(){const a=A();if(a.currentUser)a.currentUser.getIdToken=async()=>'token-gia';return a}})();`;
const server=require('http').createServer((req,res)=>{const f=path.resolve(ROOT,'.'+new URL(req.url,'http://localhost').pathname);if(!f.startsWith(ROOT+path.sep)||!fs.existsSync(f)){res.writeHead(404);return res.end()}res.setHeader('Content-Type','text/html; charset=utf-8');res.end(fs.readFileSync(f))});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({executablePath:['/usr/bin/chromium','/opt/pw-browsers/chromium'].find(p=>fs.existsSync(p)),args:['--no-sandbox']});
 let n=0;const check=(v,m)=>{assert.ok(v,m);n++;console.log('ok '+m)};
 try{
  const p=await b.newPage({viewport:{width:390,height:900},timezoneId:'Asia/Ho_Chi_Minh'}),errors=[];p.on('pageerror',e=>errors.push(e.message));
  const goi=[];let loiTu=null,ve0=false;
  await p.route('**/*',r=>{const u=r.request().url();if(u.includes('firebase-app-compat'))return r.fulfill({contentType:'application/javascript',body:mock});if(u.includes('firebasejs'))return r.fulfill({contentType:'application/javascript',body:''});if(u.startsWith(base+'/'))return r.continue();return r.abort()});
  // Máy chủ giả: Gieo bán từ 15/07; trước đó 0đ. boDauKhong → bỏ ngày 0đ đầu khoảng (như core.soNgayDauKhong).
  await p.route('https://asia-southeast1-the-cafe-33.cloudfunctions.net/gieoSoDoanhThu',r=>{const j=JSON.parse(r.request().postData());goi.push(j);
   if(ve0&&!j.choPhepVe0)return r.fulfill({status:409,contentType:"application/json",body:JSON.stringify({ok:false,loi:"so_se_ve_0",ngay:[{ngay:j.tu,soCu:500000}]})});
   if(loiTu&&j.tu>=loiTu)return r.fulfill({status:403,contentType:'application/json',body:JSON.stringify({ok:false,loi:'sheet_chua_chia_se',email:'sa@x.iam.gserviceaccount.com'})});
   let ds=[];for(let d=j.tu;d<=j.den;){ds.push({ngay:d,soTien:d>='2026-07-15'?(d.endsWith('-20')?0:100000):0,cach:'chen'});const t=new Date(d+'T12:00:00Z');t.setUTCDate(t.getUTCDate()+1);d=t.toISOString().slice(0,10)}
   let boQua=0;if(j.boDauKhong){const i=ds.findIndex(x=>x.soTien!==0);boQua=i<0?ds.length:i;ds=ds.slice(boQua)}
   return r.fulfill({contentType:'application/json',body:JSON.stringify({ok:true,quan:j.quan,ngay:ds,boQua})})});
  await p.goto(base+'/ghi_so_doanh_thu.html');
  check(await p.inputValue('#quan')==='gg01'&&/-06-01$/.test(await p.inputValue('#tu')),'mặc định Gieo Gieo từ 01/06');
  check(await p.locator('#dang-nhap').isHidden(),'đã có phiên đăng nhập → ẩn ô đăng nhập');
  check(!/PRIVATE KEY|xolifaangiang/.test(fs.readFileSync(ROOT+'/ghi_so_doanh_thu.html','utf8')),'trang không chứa khoá riêng / mật khẩu');
  await p.fill('#tu','2026-06-01');await p.fill('#den','2026-08-31');
  await p.click('#btn-run');await p.waitForFunction(()=>!document.getElementById('btn-run').disabled&&document.getElementById('summary').textContent,null,{timeout:10000});
  check(goi.length===3&&goi.map(x=>x.tu+'>'+x.den).join()==='2026-06-01>2026-06-30,2026-07-01>2026-07-31,2026-08-01>2026-08-31','chia 3 lượt theo tháng ('+goi.map(x=>x.tu+'>'+x.den).join()+')');
  check(goi[0].boDauKhong===true&&goi[1].boDauKhong===true&&goi[2].boDauKhong===false,'bỏ ngày đầu 0đ chỉ tới khi gặp ngày bán đầu tiên');
  check(goi.every(x=>x.quan==='gg01'&&x.viec==='ghi'&&!('soTien' in x)),'gửi đúng quán, không gửi số tiền');
  const s=await p.locator('#summary').innerText();
  check(/48 ngày đã ghi/.test(s)&&/4\.600\.000/.test(s),'tổng: 17 ngày tháng 7 + 31 ngày tháng 8, ngày 20/07, 20/08 nghỉ ghi 0 → 46 × 100K ('+s+')');
  check(/bỏ qua 30 ngày/.test(await p.locator('#log').innerText())&&/bỏ qua 14 ngày/.test(await p.locator('#log').innerText()),'nhật ký báo số ngày bỏ qua trước ngày bán đầu tiên');
  // [CHẶN GHI ĐÈ 0Đ 22/12] hỏi lại; Huỷ → lượt đó lỗi, không gọi lại
  goi.length=0;ve0=true;let hoi='';p.once('dialog',d=>{hoi=d.message();d.dismiss()});await p.fill('#tu','2026-08-01');
  await p.click('#btn-run');await p.waitForFunction(()=>!document.getElementById('btn-run').disabled,null,{timeout:10000});
  check(goi.length===1&&/500\.000/.test(hoi)&&/Không ghi/.test(await p.locator('#log').innerText()),'sổ sắp về 0đ → hỏi lại, Huỷ thì giữ nguyên sổ');
  p.once('dialog',d=>d.accept());await p.click('#btn-run');await p.waitForFunction(()=>!document.getElementById('btn-run').disabled&&/✅/.test(document.getElementById('summary').textContent),null,{timeout:10000});
  check(goi.length===3&&goi[2].choPhepVe0===true,'đồng ý → gọi lại kèm choPhepVe0');ve0=false;
  // Lỗi cấu hình (chưa chia sẻ sổ) → dừng, báo email
  goi.length=0;loiTu='2026-07-01';await p.fill('#tu','2026-07-01');
  await p.click('#btn-run');await p.waitForFunction(()=>!document.getElementById('btn-run').disabled,null,{timeout:10000});
  const lg=await p.locator('#log').innerText();
  check(goi.length===1&&/chưa chia sẻ/.test(lg)&&/sa@x\.iam\.gserviceaccount\.com/.test(lg),'lỗi chưa chia sẻ → dừng ngay, báo email cần chia sẻ');
  check(await p.locator('#summary.err-bar').count()===1,'tóm tắt màu lỗi');
  if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'/trang_ghi_bu.png',fullPage:true});
  check(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'không cuộn ngang');
  check(errors.length===0,'không lỗi JS '+errors.join(' | '));
 }finally{await b.close();server.close()}
 console.log('ALL PASS ('+n+' kiểm)');
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
