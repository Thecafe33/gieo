// manage.html — Tài sản và «Vốn & thu hồi» của các quán Gieo
// (Posgieo 2.0/KE_HOACH_LAM_TIEP.md C4, C6). Chromium thật + Firebase trong bộ nhớ, chặn mạng ngoài. Không chạm dữ liệu thật.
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
(function(){const vn=ms=>new Date(ms).toLocaleDateString('en-CA',{timeZone:'Asia/Ho_Chi_Minh'}),T=vn(Date.now()),Q=vn(Date.now()-86400000*90);
 __FS.stores_gieogieo={gg01:{name:'Kênh 9',active:true},gg02:{name:'Điểm 2',active:true}};
 __FS.assets_gieogieo={m1:{name:'Máy <dập> nắp',purchaseDate:Q,purchaseCost:13000000,usefulLifeMonths:12,residualValue:1000000,active:true,createdAt:Q}};
 __FS.assets_gieogieo__gg02={m2:{name:'Tủ mát',purchaseDate:Q,purchaseCost:6000000,usefulLifeMonths:24,active:true,createdAt:Q}};
 __FS.expense_config_tc33xofa={assets:{items:[{id:'as_tc',store:'tc33',name:'Máy pha',purchaseCost:24000000,purchaseDate:Q,usefulLifeMonths:24,active:true}]}};
 __FS.finance_gieogieo={current:{cashReserve:2000000,handoverToleranceAmount:5000,recoveryReachedDate:null}};
 window.__T=T;window.__Q=Q;})();`;
const server=require('http').createServer((req,res)=>{const f=path.resolve(ROOT,'.'+new URL(req.url,'http://localhost').pathname);if(!f.startsWith(ROOT+path.sep)||!fs.existsSync(f)){res.writeHead(404);return res.end()}res.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':'text/html; charset=utf-8');res.end(fs.readFileSync(f))});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({executablePath:['/usr/bin/chromium','/opt/pw-browsers/chromium'].find(p=>fs.existsSync(p)),args:['--no-sandbox']});
 let n=0;const check=(v,m)=>{assert.ok(v,m);n++;console.log('ok '+m)};
 try{for(const width of [1366,390]){
  const p=await b.newPage({viewport:{width,height:900},timezoneId:'Asia/Ho_Chi_Minh'}),errors=[];p.on('pageerror',e=>errors.push(e.message));
  p.on('dialog',d=>d.type()==='prompt'?d.accept('Trùng hoá đơn'):d.accept());
  await p.route('**/*',r=>{const u=r.request().url();if(u.includes('firebase-app-compat'))return r.fulfill({contentType:'application/javascript',body:mock});if(u.includes('firebasejs'))return r.fulfill({contentType:'application/javascript',body:''});if(u.startsWith(base+'/'))return r.continue();return r.abort()});
  await p.goto(base+'/manage.html');await p.waitForFunction(()=>typeof live!=='undefined'&&live.rev&&!live.loadingKey);
  const cho=v=>p.waitForFunction(v=>state.view===v&&!live.loadingKey&&live.ready[v]===loadKey()&&!document.querySelector('#dialog').open,v);
  await p.evaluate(()=>navigate('taisan'));await cho('taisan');
  let t=await p.locator('.cost-page').innerText();
  check(t.includes('Gieo GG01')&&t.includes('Gieo GG02')&&t.includes('Máy <dập> nắp')&&t.includes('Tủ mát')&&t.includes('Máy pha')&&!t.includes('Ở Quản lý Gieo'),width+': tài sản của TC33 và hai quán Gieo, chữ được escape');
  check(/1[.,]000[.,]000/.test(t)&&await p.evaluate(()=>backend.assetMonthly(live.assets,'gg01',currentDate())===1000000&&backend.assetMonthly(live.assets,'tc33',currentDate())===1000000),width+': khấu hao Gieo trừ giá trị thu hồi (12tr/12 tháng)');
  check(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+': không cuộn ngang');
  if(process.env.SCREENSHOT_DIR)await p.screenshot({path:path.join(process.env.SCREENSHOT_DIR,'tai_san_'+width+'.png'),fullPage:true});
  // Thêm tài sản cho quán 2.
  await p.getByRole('button',{name:'Thêm tài sản'}).click();
  check(await p.evaluate(()=>[...$('#asStore').options].map(o=>o.value).join()==='tc33,xofa,gg01,gg02'&&$('#asResidualBox').hidden),width+': form có các quán; TC33 không có ô giá trị thu hồi');
  await p.selectOption('#asStore','gg02');
  check(await p.evaluate(()=>!$('#asResidualBox').hidden),width+': chọn Gieo thì có ô giá trị thu hồi');
  await p.fill('#asName','Máy xay');await p.fill('#asCost','3600000');await p.fill('#asDate',await p.evaluate(()=>__Q));await p.fill('#asLife','36');
  await p.fill('#asResidual','4000000');await p.getByRole('button',{name:'Lưu'}).click();await p.waitForTimeout(300);
  check(await p.evaluate(()=>Object.keys(__FS.assets_gieogieo__gg02).length===1),width+': giá trị thu hồi lớn hơn giá mua thì không lưu');
  await p.fill('#asResidual','0');await p.getByRole('button',{name:'Lưu'}).click();await cho('taisan');
  const moi=await p.evaluate(()=>Object.values(__FS.assets_gieogieo__gg02).find(a=>a.name==='Máy xay'));
  check(moi&&moi.purchaseCost===3600000&&moi.usefulLifeMonths===36&&moi.residualValue===0&&moi.active===true&&moi.createdAt&&!('store' in moi),width+': ghi đúng dạng quanlygieo '+JSON.stringify(moi));
  check(await p.evaluate(()=>!!__FS.pl_dirty_gieogieo?.gg02?.m?.[__Q+'_']&&!__FS.pl_dirty_gieogieo?.gg01),width+': đánh dấu tính lại từ ngày mua, đúng quán');
  // Sửa: ngừng khấu hao; không chuyển quán.
  await p.evaluate(()=>editAsset('m1','gg01'));
  check(await p.evaluate(()=>$('#asStore').disabled&&$('#asStore').value==='gg01'&&goalNumber($('#asResidual').value)===1000000),width+': mở sửa giữ quán và giá trị thu hồi');
  await p.locator('#dialog .big-check input').uncheck();await p.getByRole('button',{name:'Lưu'}).click();await cho('taisan');
  check(await p.evaluate(()=>__FS.assets_gieogieo.m1.active===false&&backend.assetMonthly(live.assets,'gg01',currentDate())===0&&__FS.assets_gieogieo.m1.createdAt===__Q),width+': ngừng khấu hao');
  // TC33 sửa như cũ.
  await p.evaluate(()=>editAsset('as_tc','tc33'));
  check(await p.evaluate(()=>[...$('#asStore').options].map(o=>o.value).join()==='tc33,xofa'),width+': tài sản TC33 không chuyển sang Gieo');
  await p.fill('#asName','Máy pha mới');await p.getByRole('button',{name:'Lưu'}).click();await cho('taisan');
  check(await p.evaluate(()=>__FS.expense_config_tc33xofa.assets.items[0].name==='Máy pha mới'&&!('residualValue' in __FS.expense_config_tc33xofa.assets.items[0])),width+': TC33 lưu như cũ');
  // Xoá.
  await p.evaluate(()=>editAsset('m2','gg02'));await p.getByRole('button',{name:'Xoá'}).click();await p.waitForFunction(()=>!__FS.assets_gieogieo__gg02.m2);await cho('taisan');
  check(await p.evaluate(()=>!live.assets.some(a=>a.id==='m2')),width+': xoá tài sản Gieo');
  // Vốn & thu hồi.
  await p.evaluate(()=>navigate('hoavon'));await cho('hoavon');
  await p.locator('.be-von button',{hasText:'GG01'}).click();await p.locator('#ggVonMoc').waitFor();
  check(await p.evaluate(()=>goalNumber($('#ggVonDu').value)===2000000&&$('#ggVonDau').value===''),width+': đọc số vốn đang có');
  await p.fill('#ggVonDau','50000000');await p.fill('#ggVonDu','3000000');await p.fill('#ggVonMoc',await p.evaluate(()=>__Q));await p.getByRole('button',{name:'Lưu'}).last().click();await cho('hoavon');
  check(await p.evaluate(()=>{const f=__FS.finance_gieogieo.current;return f.initialInvestment===50000000&&f.cashReserve===3000000&&f.recoveryStartDate===__Q&&f.handoverToleranceAmount===5000}),width+': ghi gộp, giữ ngưỡng vận hành khác');
  await p.locator('.be-von button',{hasText:'GG02'}).click();await p.locator('#ggVonMoc').waitFor();await p.getByRole('button',{name:'Lưu'}).last().click();await cho('hoavon');
  check(await p.evaluate(()=>__FS.finance_gieogieo__gg02.current.recoveryStartDate===null&&__FS.finance_gieogieo__gg02.current.initialInvestment===0&&__FS.finance_gieogieo.current.initialInvestment===50000000),width+': mỗi quán một bộ số; để trống ngày = tự tính');
  check(errors.length===0,width+': không lỗi JS '+errors.join(' | '));
  await p.close();
 }}finally{await b.close();server.close()}
 console.log(n+' đạt');
})().catch(e=>{console.error(e.message);process.exit(1)});
