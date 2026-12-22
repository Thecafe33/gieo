// manage.html — tab Tiền mặt ghi Sổ doanh thu qua hàm gieoSoDoanhThu (máy chủ GIẢ, không chạm Sheet thật).
// Chromium thật + Firebase trong bộ nhớ (tools/tet/e2e/mockfb.js); backend.readCash / writeCashReceipt giả như e2e_manage_tien_mat_nhieu_ngay.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const ROOT=path.resolve(__dirname,'../..');let mock=fs.readFileSync(ROOT+'/tools/tet/e2e/mockfb.js','utf8');
mock=mock.replace('Object.assign({},FS[key][id]||{},d)', '(function merge(a,b){for(const k of Object.keys(b)){const v=b[k];a[k]=v&&typeof v===\'object\'&&!Array.isArray(v)?merge(a[k]&&typeof a[k]===\'object\'?a[k]:{},v):v}return a})(FS[key][id]||{},d)');
// Truy vấn khoảng mã tài liệu (FieldPath.documentId) cho «ngày chưa đóng sổ».
mock=mock.replace('const x = d[f] === undefined ? undefined : d[f];',"const x = f==='__name__' ? id : (d[f] === undefined ? undefined : d[f]);");
mock+=`
firebase.firestore.FieldPath={documentId(){return '__name__'}};
firebase.database.ServerValue={TIMESTAMP:0};firebase.firestore.FieldValue={delete(){return null},serverTimestamp(){return null},increment(n){return n},arrayUnion(){return []}};firebase.storage=()=>({ref:()=>({put:()=>Promise.resolve()})});
(function(){const F=firebase.firestore;const nf=function(){const f=F();f.batch=()=>{const w=[];return {set(r,d,o){w.push(()=>r.set(d,o));return this},update(r,d){w.push(()=>r.update(d));return this},commit:()=>Promise.all(w.map(fn=>fn()))}};
 f.runTransaction=async fn=>{const w=[];const r=await fn({get:ref=>ref.get(),update:(ref,d)=>{w.push(()=>ref.update(d))},set:(ref,d,o)=>{w.push(()=>ref.set(d,o))}});for(const x of w)await x();return r};
 f.collectionGroup=c=>f.collection(c);return f};Object.assign(nf,F);firebase.firestore=nf})();
(function(){window.__FS=window.__FS||{}})();`;
const server=require('http').createServer((req,res)=>{const f=path.resolve(ROOT,'.'+new URL(req.url,'http://localhost').pathname);if(!f.startsWith(ROOT+path.sep)||!fs.existsSync(f)){res.writeHead(404);return res.end()}res.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':'text/html; charset=utf-8');res.end(fs.readFileSync(f))});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({executablePath:['/usr/bin/chromium','/opt/pw-browsers/chromium'].find(p=>fs.existsSync(p)),args:['--no-sandbox']});
 let n=0;const check=(v,m)=>{assert.ok(v,m);n++;console.log('ok '+m)};
 try{for(const width of [1366,390]){
  const p=await b.newPage({viewport:{width,height:900},timezoneId:'Asia/Ho_Chi_Minh'}),errors=[];p.on('pageerror',e=>errors.push(e.message));
  const goi=[];let traLoi=null;
  await p.route('**/*',r=>{const u=r.request().url();if(u.includes('firebase-app-compat'))return r.fulfill({contentType:'application/javascript',body:mock});if(u.includes('firebasejs'))return r.fulfill({contentType:'application/javascript',body:''});if(u.startsWith(base+'/'))return r.continue();return r.abort()});
  // Máy chủ ghi sổ giả (route đăng ký sau thắng): ghi lại thân yêu cầu + header, trả theo traLoi.
  await p.route('https://asia-southeast1-the-cafe-33.cloudfunctions.net/gieoSoDoanhThu',async r=>{const q=r.request(),j=JSON.parse(q.postData()||'{}');goi.push({...j,auth:q.headers()['authorization']||''});await new Promise(x=>setTimeout(x,150));
   if(traLoi)return r.fulfill({status:traLoi.status,contentType:'application/json',body:JSON.stringify(traLoi.body)});
   const ds=[];for(let d=j.tu;d<=j.den;){ds.push({ngay:d,soTien:777000,cach:'chen'});const t=new Date(d+'T12:00:00Z');t.setUTCDate(t.getUTCDate()+1);d=t.toISOString().slice(0,10)}
   return r.fulfill({contentType:'application/json',body:JSON.stringify({ok:true,quan:j.quan,ngay:ds})})});
  await p.goto(base+'/manage.html');await p.waitForFunction(()=>typeof live!=='undefined'&&live.rev&&!live.loadingKey);
  await p.evaluate(()=>{
   const k=n=>{const d=new Date();d.setDate(d.getDate()-n);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
   window.__k=[k(0),k(1),k(2)];window.__calls=[];
   const mk=()=>({cfg:{startDate:k(2)},start:k(2),today:k(0),date:state.cashDate,records:[],gg:{},daySummary:{tc33:null,xofa:null},gieoDayPending:false,
    tcx:{tc33:{[k(2)]:{expected:300000,sales:300000,spent:0},[k(1)]:{expected:0,sales:0,spent:0},[k(0)]:{expected:50000,sales:50000,spent:0}},xofa:{}}});
   backend.readCash=async()=>{const c=mk();for(const [d,r] of Object.entries(c.tcx.tc33)){const x=__calls.filter(y=>y.date===d).pop();if(x)r.received=x.n}return c};
   backend.writeCashReceipt=async(store,date,n,info)=>{await new Promise(r=>setTimeout(r,120));__calls.push({store,date,n})};
   backend.soDoanhThuTrangThai=async()=>null;
   const u=firebase.auth().currentUser;if(u)u.getIdToken=async()=>'token-gia';
   CASH_AUTO_DONE=true;state.cashDate=k(2);navigate('tienmat');
  });
  const K=await p.evaluate(()=>__k);
  await p.waitForSelector('#cash-tc33');
  check(await p.locator('.sdt').count()===0,width+': ngày chưa nhận tiền → chưa có dòng Sổ doanh thu');
  // 1) Xác nhận lần đầu ngày đã qua → tự gọi ghi sổ đúng quán + ngày, có token
  await p.fill('#cash-tc33','300000');await p.locator('.cash-widget form.cash-form [type="submit"]').first().click();
  await p.waitForFunction(()=>document.querySelector('.sdt.ok'),null,{timeout:6000});
  check(goi.length===1&&goi[0].viec==='ghi'&&goi[0].quan==='tc33'&&goi[0].tu===K[2]&&goi[0].den===K[2],width+': Xác nhận lần đầu → gọi ghi sổ tc33 đúng ngày ('+JSON.stringify(goi[0])+')');
  check(/^Bearer /.test(goi[0].auth),width+': gọi kèm token đăng nhập');
  check(!('soTien' in goi[0]),width+': manage không gửi số tiền (máy chủ tự tính)');
  const t1=await p.locator('.sdt').innerText();
  check(/Đã ghi Sổ doanh thu · 777\.000/.test(t1),width+': hiện ✓ Đã ghi Sổ doanh thu + số tiền ('+t1.replace(/\n/g,' ')+')');
  if(process.env.SHOT)await p.locator('.cash-widget').first().screenshot({path:process.env.SHOT+'/sdt_'+width+'_ok.png'});
  // 2) Sửa thực nhận → KHÔNG ghi lại sổ
  await p.locator('.cash-rec button',{hasText:'Sửa'}).first().click();
  await p.fill('#cash-tc33','280000');await p.locator('.cash-widget form.cash-form [type="submit"]').first().click();
  await p.waitForFunction(()=>__calls.length===2);await p.waitForTimeout(600);
  check(goi.length===1,width+': sửa thực nhận → không ghi lại Sổ doanh thu');
  // 3) Máy chủ báo chưa chia sẻ sổ → dòng lỗi + email + nút Ghi lại
  traLoi={status:403,body:{ok:false,loi:'sheet_chua_chia_se',email:'123-compute@developer.gserviceaccount.com'}};
  await p.locator('.sdt button',{hasText:'Ghi lại'}).click();
  await p.waitForFunction(()=>document.querySelector('.sdt.err'),null,{timeout:6000});
  const t3=await p.locator('.sdt').innerText();
  check(goi.length===2&&/chưa chia sẻ/.test(t3)&&/123-compute@developer\.gserviceaccount\.com/.test(t3)&&/Ghi sổ/.test(t3),width+': lỗi chưa chia sẻ → báo email cần chia sẻ + nút Ghi sổ ('+t3.replace(/\n/g,' ')+')');
  if(process.env.SHOT)await p.locator('.cash-widget').first().screenshot({path:process.env.SHOT+'/sdt_'+width+'_loi.png'});
  traLoi=null;
  await p.locator('.sdt button',{hasText:'Ghi sổ'}).click();
  await p.waitForFunction(()=>document.querySelector('.sdt.ok'),null,{timeout:6000});
  check(goi.length===3,width+': bấm Ghi sổ lại → ghi được');
  // 4) Hôm nay chưa hết ngày → không tự ghi
  await p.evaluate(d=>{state.cashDate=d;state.cashEdit=null;render();loadCurrent(true)},K[0]);
  await p.waitForSelector('#cash-tc33');
  await p.fill('#cash-tc33','50000');await p.locator('.cash-widget form.cash-form [type="submit"]').first().click();
  await p.waitForFunction(()=>__calls.length===3);await p.waitForTimeout(700);
  check(goi.length===3,width+': xác nhận ngày hôm nay → không tự ghi sổ');
  const t4=await p.locator('.sdt').innerText().catch(()=>'');
  check(/ngày chưa hết/.test(t4),width+': hôm nay hiện «ngày chưa hết — bấm khi đã đóng cửa» ('+t4.replace(/\n/g,' ')+')');
  // 5) Hộp Ghi Sổ doanh thu: ghi bù Gieo một khoảng ngày
  await p.locator('button',{hasText:'Ghi Sổ doanh thu'}).first().click();
  await p.waitForSelector('#dialog[open] #sdtQuan');
  check(await p.locator('#sdtQuan option').count()===3,width+': hộp ghi bù có 3 quán (The cafe 33, XOFA, Gieo Gieo)');
  await p.selectOption('#sdtQuan','gg01');await p.fill('#sdtTu',K[2]);await p.fill('#sdtDen',K[1]);
  await p.locator('#dialog [type="submit"]').click();
  await p.waitForFunction(()=>document.querySelectorAll('#sdtKq .detail-row').length===3,null,{timeout:6000});
  check(goi.length===4&&goi[3].quan==='gg01'&&goi[3].tu===K[2]&&goi[3].den===K[1],width+': ghi bù gọi đúng quán + khoảng ngày');
  check(/1\.554\.000/.test(await p.locator('#sdtKq').innerText()),width+': hiện tổng 2 ngày + từng ngày');
  if(process.env.SHOT)await p.locator('#dialog').screenshot({path:process.env.SHOT+'/sdt_'+width+'_ghibu.png'});
  // [CHẶN GHI ĐÈ 0Đ 22/12] máy chủ báo sổ sẽ về 0 → hỏi lại: Huỷ = không gọi thêm; Đồng ý = gọi lại kèm choPhepVe0
  traLoi={status:409,body:{ok:false,loi:'so_se_ve_0',ngay:[{ngay:K[2],soCu:500000}]}};let hoi='';
  p.once('dialog',d=>{hoi=d.message();d.dismiss()});await p.locator('#dialog [type="submit"]').click();
  await p.waitForFunction(()=>/Không ghi/.test(document.querySelector('#sdtKq').innerText),null,{timeout:6000});
  check(goi.length===5&&!('choPhepVe0' in goi[4])&&/500\.000/.test(hoi),width+': sổ sắp về 0đ → hỏi lại kèm số đang ghi; Huỷ thì không ghi');
  p.once('dialog',d=>{traLoi=null;d.accept()});await p.locator('#dialog [type="submit"]').click();
  await p.waitForFunction(()=>document.querySelectorAll('#sdtKq .detail-row').length===3,null,{timeout:6000});
  check(goi.length===7&&goi[6].choPhepVe0===true,width+': đồng ý → gọi lại kèm choPhepVe0');goi.splice(4);
  await p.fill('#sdtTu',K[1]);await p.fill('#sdtDen',K[2]);await p.locator('#dialog [type="submit"]').click();await p.waitForTimeout(200);
  check(goi.length===4&&/trước hoặc bằng/.test(await p.locator('#sdtKq').innerText()),width+': khoảng ngày ngược → báo, không gọi máy chủ');
  check(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+': không cuộn ngang');
  check(errors.length===0,width+': không lỗi JS '+errors.join(' | '));
  await p.close();
 }}finally{await b.close();server.close()}
 console.log('ALL PASS ('+n+' kiểm)');
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
