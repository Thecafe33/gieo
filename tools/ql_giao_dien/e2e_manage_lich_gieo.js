// manage.html — Lịch làm việc quán Gieo: chọn điểm, chép tuần trước, ca trùng, ca đã chấm chưa xếp lịch.
// Chromium thật + Firebase trong bộ nhớ, chặn mạng ngoài. Không chạm dữ liệu thật. ANH=<thư mục> để chụp màn.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const ROOT=path.resolve(__dirname,'../..');let mock=fs.readFileSync(ROOT+'/tools/tet/e2e/mockfb.js','utf8');
mock=mock.replace('Object.assign({},FS[key][id]||{},d)', '(function merge(a,b){for(const k of Object.keys(b)){const v=b[k];a[k]=v&&typeof v===\'object\'&&!Array.isArray(v)?merge(a[k]&&typeof a[k]===\'object\'?a[k]:{},v):v}return a})(FS[key][id]||{},d)');
// Truy vấn khoảng mã tài liệu (FieldPath.documentId) cho «ngày chưa đóng sổ».
mock=mock.replace('const x = d[f] === undefined ? undefined : d[f];',"const x = f==='__name__' ? id : (d[f] === undefined ? undefined : d[f]);");
mock+=`
firebase.database.ServerValue={TIMESTAMP:0};firebase.firestore.FieldValue={delete(){return null},serverTimestamp(){return null},increment(n){return n},arrayUnion(){return []}};firebase.storage=()=>({ref:()=>({put:()=>Promise.resolve()})});
(function(){const F=firebase.firestore;const nf=function(){const f=F();f.batch=()=>{const w=[];return {set(r,d,o){w.push(()=>r.set(d,o));return this},update(r,d){w.push(()=>r.update(d));return this},delete(r){w.push(()=>r.delete());return this},commit:()=>Promise.all(w.map(fn=>fn()))}};f.collectionGroup=c=>f.collection(c);return f};Object.assign(nf,F);firebase.firestore=nf})();
(function(){const k=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
 const t=new Date(),mon=new Date(t);mon.setDate(t.getDate()-((t.getDay()||7)-1)-7);                 // thứ Hai TUẦN TRƯỚC
 const D=i=>{const x=new Date(mon);x.setDate(mon.getDate()+i);return k(x)};window.__D=Array.from({length:7},(_,i)=>D(i));window.__P=Array.from({length:7},(_,i)=>D(i-7));
 const nv=(ten,pin,ws)=>({fullName:ten,pin,payType:'hourly_part',hourlyRate:22000,active:true,workStores:ws});
 __FS.employees_gieogieo={lan:nv('Lan','1111',['gieo']),minh:nv('Minh','2222',['gieo','xofa']),huy:nv('Huy','3333',['gieo']),xo:nv('Chỉ XOFA','4444',['xofa'])};
 __FS.stores_gieogieo={gg01:{name:'Gieo Nguyễn Trãi',active:true},gg02:{name:'Gieo Lê Lợi',active:true}};
 const ca=(id,ten,d,a,b)=>({employeeId:id,employeeName:ten,date:d,startTime:a,endTime:b,isOff:!a,updatedAt:'x'});
 const W={};const P=__P,C=__D;
 // Tuần nguồn: Lan 3 ca + 1 ngày nghỉ, Minh 2 ca (một ca sẽ trùng XOFA ở tuần đích).
 [[0,'07:00','12:00'],[1,'07:00','12:00'],[2,'07:00','12:00'],[3,null,null]].forEach(([i,a,b])=>W['lan_'+P[i]]=ca('lan','Lan',P[i],a,b));
 [[0,'17:00','22:00'],[1,'17:00','22:00']].forEach(([i,a,b])=>W['minh_'+P[i]]=ca('minh','Minh',P[i],a,b));
 // Tuần đang xem: Lan đã có ca thứ Hai (không được ghi đè); Minh thứ Năm trùng XOFA.
 W['lan_'+C[0]]=ca('lan','Lan',C[0],'09:00','11:00');W['minh_'+C[3]]=ca('minh','Minh',C[3],'17:00','22:00');
 __FS.work_schedules_gieogieo=W;__FS.work_schedules_gieogieo__gg02={};
 __FS.work_schedules_xofa={['minh_'+C[3]]:{...ca('minh','Minh',C[3],'16:00','22:00'),store:'xofa'},['minh_'+C[1]]:{...ca('minh','Minh',C[1],'18:00','23:00'),store:'xofa'}};
 __FS.work_schedules_tc33={};
 const at=(d,h,m)=>new Date(d+'T'+h+':'+m+':00+07:00').toISOString();
 __FS.employee_shifts_gieogieo={s1:{employeeId:'huy',employeeName:'Huy',businessDate:C[4],checkedInAt:at(C[4],'17','58'),checkedOutAt:at(C[4],'22','05')},s2:{employeeId:'huy',employeeName:'Huy',businessDate:C[5],checkedInAt:at(C[5],'07','01'),checkedOutAt:null}};
})();`;
const server=require('http').createServer((req,res)=>{const f=path.resolve(ROOT,'.'+new URL(req.url,'http://localhost').pathname);if(!f.startsWith(ROOT+path.sep)||!fs.existsSync(f)){res.writeHead(404);return res.end()}res.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':'text/html; charset=utf-8');res.end(fs.readFileSync(f))});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({executablePath:['/usr/bin/chromium','/opt/pw-browsers/chromium'].find(p=>fs.existsSync(p)),args:['--no-sandbox']});
 let n=0;const check=(v,m)=>{assert.ok(v,m);n++;console.log('ok '+m)};
 try{for(const width of [1366,390]){
  const p=await b.newPage({viewport:{width,height:900},deviceScaleFactor:width<500?2:1,timezoneId:'Asia/Ho_Chi_Minh'}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
  await p.route('**/*',r=>{const u=r.request().url();if(u.includes('firebase-app-compat'))return r.fulfill({contentType:'application/javascript',body:mock});if(u.includes('firebasejs'))return r.fulfill({contentType:'application/javascript',body:''});if(u.startsWith(base))return r.continue();return r.abort()});
  const xong=()=>p.waitForFunction(()=>!live.loadingKey&&live.ready[state.view]===loadKey());
  const chu=()=>p.locator('#view').innerText();
  await p.goto(base+'/manage.html');await p.waitForFunction(()=>typeof live!=='undefined'&&live.rev&&!live.loadingKey);
  await p.evaluate(()=>navigate('lich'));await xong();
  check(!(await chu()).includes('Chép tuần trước')&&await p.locator('#storeSwitcher .brand-tab',{hasText:'Gieo'}).count()===1,width+': TC33 giữ nguyên, có thêm thẻ Gieo');
  await p.locator('#storeSwitcher .brand-tab',{hasText:'Gieo'}).click();await xong();
  check(await p.evaluate(()=>state.store==='gg01')&&(await chu()).includes('Gieo Nguyễn Trãi'),width+': bấm Gieo → điểm GG01');
  await p.evaluate(()=>changeWeek(-1));await xong();
  let t=await chu();
  check(t.includes('Lan')&&t.includes('Minh')&&t.includes('Huy')&&!t.includes('Chỉ XOFA'),width+': chỉ nhân viên làm Gieo');
  check(/1\s*ca trùng/.test(t)&&/2\s*ca thiếu lịch/.test(t),width+': đếm 1 ca trùng, 2 ca thiếu lịch');
  const thay=s=>p.locator(s).filter({visible:true});
  if(width<500)await p.evaluate(()=>{state.scheduleDate=__D[3];render()});
  check((await thay('.lg-canh').allInnerTexts()).some(x=>x.includes('Trùng XOFA 16:00–22:00')),width+': ca trùng ghi rõ quán và giờ');
  if(width<500){await p.evaluate(()=>{state.scheduleDate=__D[5];render()});check((await thay('.lg-canh').allInnerTexts()).join().includes('chưa có giờ ra')&&await thay('.lg-dung').count()===0,width+': thiếu giờ ra thì không cho lấy giờ chấm');await p.evaluate(()=>{state.scheduleDate=__D[4];render()})}
  check((await thay('.lg-canh').allInnerTexts()).some(x=>x.includes('17:58–22:05')),width+': hiện giờ đã chấm');
  check(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('.week-nav,.count-pill')].every(e=>e.getBoundingClientRect().right<=innerWidth)),width+': màn Gieo không tràn ngang');
  if(process.env.ANH&&width<500){await p.waitForTimeout(900);await p.screenshot({path:process.env.ANH+'/lich_gieo.png'});}
  await thay('.lg-dung').first().click();await p.waitForFunction(()=>__FS.work_schedules_gieogieo['huy_'+__D[4]]);
  const moi=await p.evaluate(()=>__FS.work_schedules_gieogieo['huy_'+__D[4]]);
  check(moi.startTime==='18:00'&&moi.endTime==='22:00'&&moi.isOff===false&&!('store' in moi),width+': dùng giờ chấm → 18:00–22:00, cùng dạng quanlygieo');
  check(await p.evaluate(()=>!!__FS.pl_dirty_gieogieo.gg01.m[__D[4]+'_'+__D[4]]),width+': ghi dấu tính lại công, lãi ngày đó');
  await p.waitForFunction(()=>/1\s*ca thiếu lịch/.test(document.querySelector('#view').innerText));
  // Chép tuần trước.
  await p.getByRole('button',{name:'Chép tuần trước'}).click();await p.locator('#dialog[open]').waitFor();
  const d=(await p.locator('#dialog').innerText()).replace(/\s+/g,' ');
  check(/Ca sẽ chép 3 /.test(d)&&/Ngày nghỉ giữ nguyên 1 /.test(d)&&/bỏ qua 1 /.test(d),width+': xem trước 3 ca, 1 nghỉ, 1 trùng bỏ qua — '+d);
  if(process.env.ANH&&width<500){await p.waitForTimeout(700);await p.screenshot({path:process.env.ANH+'/lich_chep.png'});}
  await p.getByRole('button',{name:'Chép lịch'}).click();await p.waitForFunction(()=>__FS.work_schedules_gieogieo['lan_'+__D[1]]);
  const s=await p.evaluate(()=>{const w=__FS.work_schedules_gieogieo,C=__D;return{giu:w['lan_'+C[0]].startTime,chep:[w['lan_'+C[1]].startTime,w['lan_'+C[2]].startTime,w['lan_'+C[3]].isOff,w['minh_'+C[0]].startTime],trung:!!w['minh_'+C[1]],dau:Object.keys(__FS.pl_dirty_gieogieo.gg01.m).length}});
  check(s.giu==='09:00'&&s.chep.join()==='07:00,07:00,true,17:00'&&!s.trung,width+': chỉ điền ô trống, giữ ca đã xếp, bỏ ca trùng');
  await xong();
  // Ngày tương lai không ghi dấu.
  await p.evaluate(()=>changeWeek(2));await xong();
  const truoc=await p.evaluate(()=>Object.keys(__FS.pl_dirty_gieogieo.gg01.m).length);
  await p.evaluate(()=>updateScheduleOff(safeId('lan'),weekDates()[0],'gg01',true));await p.waitForFunction(()=>Object.values(__FS.work_schedules_gieogieo).some(x=>x.date===weekDates()[0]&&x.isOff));
  check(await p.evaluate(()=>Object.keys(__FS.pl_dirty_gieogieo.gg01.m).length)===truoc,width+': sửa lịch tương lai không ghi dấu');
  // Đổi điểm → ghi vào bảng riêng của quán.
  await p.evaluate(()=>setStore('gg02'));await xong();
  await p.evaluate(()=>updateScheduleOff(safeId('lan'),weekDates()[0],'gg02',true));await p.waitForFunction(()=>Object.keys(__FS.work_schedules_gieogieo__gg02).length===1);
  check((await chu()).includes('Gieo Lê Lợi'),width+': GG02 ghi vào work_schedules_gieogieo__gg02');
  await p.evaluate(()=>setStore('xofa'));await xong();
  check(!(await chu()).includes('Chép tuần trước')&&await p.locator('.lg-canh').count()===0,width+': XOFA không đổi');
  check(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+': không cuộn ngang');
  check(errors.length===0,width+': không lỗi JS '+errors.join(' | '));await p.close();
 }console.log('ALL PASS ('+n+' kiểm)')}finally{await b.close();server.close()}
})().catch(e=>{console.error(e.message);process.exit(1)});
