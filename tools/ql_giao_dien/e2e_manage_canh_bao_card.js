// manage.html — cảnh báo trên card quán ở Tổng quan: việc chưa có người nhận, cân nhóm quá hạn (review lần 6 · 05, 07).
// Chromium thật + Firebase trong bộ nhớ, chặn mạng ngoài. Không chạm dữ liệu thật. ANH=<thư mục> để chụp màn.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const ROOT=path.resolve(__dirname,'../..');let mock=fs.readFileSync(ROOT+'/tools/tet/e2e/mockfb.js','utf8');
mock=mock.replace('Object.assign({},FS[key][id]||{},d)', '(function merge(a,b){for(const k of Object.keys(b)){const v=b[k];a[k]=v&&typeof v===\'object\'&&!Array.isArray(v)?merge(a[k]&&typeof a[k]===\'object\'?a[k]:{},v):v}return a})(FS[key][id]||{},d)');
// Truy vấn khoảng mã tài liệu (FieldPath.documentId) cho «ngày chưa đóng sổ».
mock=mock.replace('const x = d[f] === undefined ? undefined : d[f];',"const x = f==='__name__' ? id : (d[f] === undefined ? undefined : d[f]);");
mock+=`
firebase.database.ServerValue={TIMESTAMP:0};firebase.firestore.FieldValue={delete(){return null},serverTimestamp(){return null},increment(n){return n},arrayUnion(){return []}};firebase.storage=()=>({ref:()=>({put:()=>Promise.resolve()})});
(function(){const F=firebase.firestore;const nf=function(){const f=F();f.batch=()=>{const w=[];return {set(r,d,o){w.push(()=>r.set(d,o));return this},update(r,d){w.push(()=>r.update(d));return this},delete(r){w.push(()=>r.delete());return this},commit:()=>Promise.all(w.map(fn=>fn()))}};f.collectionGroup=c=>f.collection(c);return f};Object.assign(nf,F);firebase.firestore=nf})();
firebase.firestore.FieldPath={documentId(){return '__name__'}};
(function(){const F=firebase.firestore;const nf=function(){const f=F();f.runTransaction=async fn=>{const w=[];const r=await fn({get:ref=>ref.get(),update:(ref,d)=>{w.push(()=>ref.update(d))},set:(ref,d,o)=>{w.push(()=>ref.set(d,o))},delete:ref=>{w.push(()=>ref.delete())}});for(const x of w)await x();return r};return f};Object.assign(nf,F);firebase.firestore=nf})();
(function(){const k=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
 const t=new Date(),dau=new Date(t.getFullYear(),t.getMonth()-1,1),M=k(dau).slice(0,7),D=i=>M+'-'+String(i).padStart(2,'0');window.__M=M;window.__D5=D(5);
 const at=(d,h,m)=>new Date(d+'T'+h+':'+m+':00+07:00').toISOString();
 __FS.stores_gieogieo={gg01:{name:'Gieo Nguyễn Trãi',active:true,code:'K7M<2X'},gg02:{name:'Gieo Quận 3',active:true}};
 const nay=k(t),qua=k(new Date(t.getTime()-86400000));window.__NAY=nay;
 __FS['duty_digests_gieogieo/_automation/cases']={c1:{assigneeMissing:true,visible:true,title:'Lô <L1> hết hạn',reason:'Chưa có người nhận: Minh và Chi không trong ca.'},an:{assigneeMissing:true,visible:false,title:'ẩn'},co:{assigneeMissing:false,visible:true,title:'đã có người'}};
 __FS['duty_digests_gieogieo/_engine2/tasks']={
  tre:{kind:'mixup_group_weigh',pending:true,status:'queued',itemName:'Nhóm «Cốt»',assigneeName:'Chi',shiftId:'s1',businessDate:nay},
  qua:{kind:'mixup_reweigh',pending:true,status:'queued',itemName:'Cốt sữa · Cốt trà',businessDate:qua},
  cho:{kind:'mixup_group_weigh',pending:true,status:'queued',itemName:'Nhóm «Topping»',assigneeName:'Minh',shiftId:'s2',businessDate:nay},
  khac:{kind:'weigh_open_units',pending:true,status:'queued',itemName:'Trà',businessDate:qua}};
 __FS.employee_shifts_gieogieo={s1:{employeeId:'chi',businessDate:nay,checkedOutAt:nay+'T08:00:00Z'},s2:{employeeId:'minh',businessDate:nay,checkedOutAt:null}};
 window.__ORD={};
})();`;
mock=mock.replace('delete(){ delete FS[key][id];','onSnapshot(cb){ const fire=()=>setTimeout(()=>{const d=(FS[key]||{})[id];cb({exists:!!d,id,data:()=>d?JSON.parse(JSON.stringify(d)):undefined})},5); const l={coll:key,fire}; listeners.push(l); fire(); return ()=>{const i=listeners.indexOf(l);if(i>=0)listeners.splice(i,1)} }, delete(){ delete FS[key][id];');
// Đường đọc bill có thể «đứt mạng»
mock+=`;(function(){const g=firebase.database;const moi=function(){const d=g(),ref=d.ref;d.ref=p=>{const r=ref(p);if(String(p).startsWith('orders_gieogieo')){const o=r.once;r.once=(...a)=>window.__loiBill?Promise.reject(new Error('mất mạng')):o(...a)}return r};return d};Object.assign(moi,g);firebase.database=moi})();`;
const server=require('http').createServer((req,res)=>{const f=path.resolve(ROOT,'.'+new URL(req.url,'http://localhost').pathname);if(!f.startsWith(ROOT+path.sep)||!fs.existsSync(f)){res.writeHead(404);return res.end()}res.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':'text/html; charset=utf-8');res.end(fs.readFileSync(f))});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({executablePath:['/usr/bin/chromium','/opt/pw-browsers/chromium'].find(p=>fs.existsSync(p)),args:['--no-sandbox']});
 let n=0;const check=(v,m)=>{assert.ok(v,m);n++;console.log('ok '+m)};
 try{for(const width of [1366,390]){
  const p=await b.newPage({viewport:{width,height:900},deviceScaleFactor:width<500?2:1,timezoneId:'Asia/Ho_Chi_Minh'}),errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log('PAGEERR '+e.message)});
  await p.route('**/*',r=>{const u=r.request().url();if(u.includes('firebase-app-compat'))return r.fulfill({contentType:'application/javascript',body:mock});if(u.includes('firebasejs'))return r.fulfill({contentType:'application/javascript',body:''});if(u.startsWith(base))return r.continue();return r.abort()});
  await p.goto(base+'/manage.html');await p.waitForFunction(()=>typeof live!=='undefined'&&live.rev&&!live.loadingKey);
  const card=id=>p.locator('.outlet-widget[data-store="'+id+'"]'),bell=card('gg01').locator('.widget-bell'),menu=p.locator('#gieoCbMenu.is-open');
  await bell.waitFor();
  const so=await bell.innerText();check(so.trim()==='3',width+': chuông trên đúng card gg01, đếm 3 — '+so);
  check(await p.locator('.widget-bell').count()===1,width+': card khác không có chuông');
  // Mã cửa hàng nhỏ trên card: quán đã có mã thì hiện (đã escape), quán chưa có mã / TC33 / XOFA thì không.
  check((await card('gg01').locator('.widget-ma').innerText()).replace(/\s+/g,' ').trim()==='Mã K7M<2X'&&await p.locator('.widget-ma').count()===1,width+': card gg01 có mã cửa hàng');
  if(process.env.ANH){await p.waitForTimeout(900);await card('gg01').screenshot({path:process.env.ANH+'/cb-card-'+width+'.png'})}
  check(await p.evaluate(()=>{const c=document.querySelector('.outlet-widget[data-store="gg01"]');return c.scrollHeight<=c.clientHeight+1&&c.scrollWidth<=c.clientWidth+1}),width+': card không bị tràn');
  await bell.click();await menu.waitFor();
  const d=await menu.innerText();
  check(d.includes('Lô <L1> hết hạn')&&d.includes('Minh và Chi không trong ca')&&d.includes('Nhóm «Cốt»')&&d.includes('Cốt sữa · Cốt trà')&&!d.includes('Topping')&&!d.includes('đã có người'),width+': bấm chuông ra đúng danh sách — '+d.replace(/\s+/g,' '));
  await p.waitForTimeout(400);
  const vt=await p.evaluate(()=>{const m=document.querySelector('#gieoCbMenu').getBoundingClientRect(),c=document.querySelector('.widget-bell').getBoundingClientRect();return{duoi:m.top>=c.bottom-1,trong:m.left>=0&&m.right<=innerWidth,cham:m.right>=c.left}});
  check(vt.duoi&&vt.trong&&vt.cham,width+': khung mở ngay dưới chuông, không tràn màn — '+JSON.stringify(vt));
  if(process.env.ANH)await p.screenshot({path:process.env.ANH+'/cb-menu-'+width+'.png'});
  await bell.click();check(await menu.count()===0,width+': bấm chuông lần nữa thì đóng');
  await bell.click();await p.keyboard.press('Escape');check(await menu.count()===0,width+': Esc đóng');
  await bell.click();await p.mouse.click(5,5);check(await menu.count()===0,width+': bấm ra ngoài đóng');
  check(await p.locator('#dialog[open]').count()===0,width+': không mở nhầm chi tiết quán');
  await bell.click();
  await p.evaluate(()=>render());check(await card('gg01').locator('.widget-bell').count()===1,width+': vẽ lại không mất, không nhân đôi');
  await p.evaluate(()=>bfStatsPaint('gg01'));check(await card('gg01').locator('.widget-bell').count()===1,width+': bill mới vẽ lại card vẫn giữ chuông');
  await p.evaluate(async()=>{const f=firebase.firestore(),g=f.collection('duty_digests_gieogieo');
   await g.doc('_automation').collection('cases').doc('c1').set({assigneeMissing:false,visible:true});
   for(const id of ['tre','qua'])await g.doc('_engine2').collection('tasks').doc(id).set({kind:'mixup_reweigh',pending:false,status:'done'})});
  await p.waitForFunction(()=>!document.querySelector('.widget-bell')&&!document.querySelector('#gieoCbMenu.is-open'));
  check(true,width+': xử lý xong thì chuông và khung tự mất');
  check(errors.length===0,width+': không lỗi JS '+errors.join(' | '));await p.close();
 }console.log('ALL PASS ('+n+' kiểm)')}finally{await b.close();server.close()}
})().catch(e=>{console.error(e.stack.slice(0,900));process.exit(1)});
