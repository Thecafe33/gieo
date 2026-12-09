// Chromium thật + Firebase trong bộ nhớ, chặn mạng ngoài. Không chạm dữ liệu thật.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const ROOT=path.resolve(__dirname,'../..');let mock=fs.readFileSync(ROOT+'/tools/tet/e2e/mockfb.js','utf8');
// Firestore set({merge:true}) gộp từng trường của map; giữ đúng hành vi thật của pl_book.
mock=mock.replace('Object.assign({},FS[key][id]||{},d)', '(function merge(a,b){for(const k of Object.keys(b)){const v=b[k];a[k]=v&&typeof v===\'object\'&&!Array.isArray(v)?merge(a[k]&&typeof a[k]===\'object\'?a[k]:{},v):v}return a})(FS[key][id]||{},d)');
mock+=`
firebase.database.ServerValue={TIMESTAMP:0};firebase.firestore.FieldValue={delete(){return null},serverTimestamp(){return null},increment(n){return n},arrayUnion(){return []}};firebase.storage=()=>({ref:()=>({put:()=>Promise.resolve()})});
(function(){const F=firebase.firestore;const nf=function(){const f=F();window.__FSREADS=window.__FSREADS||{};const coll=f.collection;const wrap=(q,c)=>{for(const method of ['where','orderBy','limit','doc'])if(q[method]){const fn=q[method];q[method]=(...a)=>wrap(fn.apply(q,a),c)}if(q.get){const get=q.get;q.get=(...a)=>{__FSREADS[c]=(__FSREADS[c]||0)+1;return get.apply(q,a)}}return q};f.collection=c=>wrap(coll(c),c);f.batch=()=>{const writes=[];return {set(ref,d,o){writes.push(()=>ref.set(d,o));return this},commit:()=>Promise.all(writes.map(fn=>fn()))}};f.collectionGroup=c=>f.collection(c);f.doc=p=>{const a=p.split('/');return f.collection(a[0]).doc(a[1]||'x')};f.runTransaction=()=>Promise.resolve();return f};Object.assign(nf,F);firebase.firestore=nf;
const D=firebase.database, listeners=new Map();window.__READS={};window.__emit=(p,type,key,o)=>{__RT[p]=__RT[p]||{};if(type==='child_removed')delete __RT[p][key];else __RT[p][key]=o;for(const fn of listeners.get(p+'|'+type)||[])fn({key,val:()=>o})};
firebase.database=function(){const db=D();const old=db.ref;db.ref=function(p){const r=old(p),once=r.once; r.once=function(...a){__READS[p]=(__READS[p]||0)+1;return once.apply(r,a)};const on=r.on;r.on=function(ev,fn,err){if(!ev.startsWith('child_'))return on.call(r,ev,fn,err);const k=p+'|'+ev;if(!listeners.has(k))listeners.set(k,new Set());listeners.get(k).add(fn);if(ev==='child_added')Object.entries(__RT[p]||{}).forEach(([key,o])=>fn({key,val:()=>o}));return fn};r.off=function(ev,fn){if(ev)listeners.get(p+'|'+ev)?.delete(fn);else for(const [k,v] of listeners)if(k.startsWith(p+'|'))v.clear()};return r};return db};firebase.database.ServerValue={TIMESTAMP:0};
})();`;
// Chỉ dữ liệu giả; mọi mạng ngoài loopback bị chặn.
mock+=`
(function(){const t=new Date(),y=new Date(t);y.setDate(y.getDate()-1);const key=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'),today=key(t),yesterday=key(y);const at=(d,h,m)=>{const v=new Date(d);v.setHours(h,m,0,0);return v.toISOString()};
__FS.inventory_items_gieogieo={milk:{name:'Sữa',unit:'g',costPerUnit:100,currentStock:100000,stockManaged:true,active:true}};
__FS.employees_gieogieo={e1:{fullName:'Người đã nghỉ',active:false,payType:'hourly_part',hourlyRate:20000},e2:{fullName:'Nhân viên hiện tại',active:true,payType:'hourly_full',hourlyRate:20000,otEnabled:true,otThresholdHours:8,otRate:25000}};
__FS.employee_shifts_gieogieo={a:{employeeId:'e1',businessDate:yesterday,checkedInAt:at(y,8,0),checkedOutAt:at(y,12,0)},b:{employeeId:'e2',businessDate:yesterday,checkedInAt:at(y,9,30),checkedOutAt:at(y,20,0)}};
__FS.hr_settings_gieogieo={current:{useActualLaborCost:true}};
__FS.work_schedules_gieogieo={today:{employeeId:'e2',date:today,startTime:'09:30',endTime:'20:00',isOff:false}};
__FS.assets_gieogieo={a:{purchaseDate:yesterday,purchaseCost:1200000,usefulLifeMonths:12,active:true}};
__FS.expense_categories_gieogieo={ice:{label:'Nước đá',active:true,costType:'variable'}};
__FS.expenses_gieogieo={ice:{date:today,amount:20000,category:'Nước đá',status:'approved',source:'pos',baseType:'cash'}};
__FS.purchase_orders_gieogieo={p1:{storeId:'gg01',supplier:'Nhà cung cấp <b>ABC</b>',createdAt:t.toISOString(),status:'received',lines:[{itemId:'milk',name:'Sữa',unit:'g',qtyExpectedBase:50000,receivedGoodBase:50000,unitPriceBase:100}]}};
})();`;
const server=require('http').createServer((req,res)=>{const f=path.resolve(ROOT,'.'+new URL(req.url,'http://localhost').pathname);if(!f.startsWith(ROOT+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);return res.end()}res.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':'text/html; charset=utf-8');res.end(fs.readFileSync(f))});
(async()=>{
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const base='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(fs.existsSync('/opt/pw-browsers/chromium')?'/opt/pw-browsers/chromium':'/usr/bin/chromium')});
 try{
 const p=await b.newPage({viewport:{width:1366,height:1000},timezoneId:'Asia/Ho_Chi_Minh'}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
 await p.route('**/*',r=>{const url=r.request().url();if(url.includes('firebase-app-compat'))return r.fulfill({contentType:'application/javascript',body:mock});if(url.includes('firebasejs'))return r.fulfill({contentType:'application/javascript',body:''});if(url.startsWith(base+'/'))return r.continue();return r.abort()});
 
 
 await p.goto(base+'/quanlygieo.html');await p.waitForTimeout(4000);
 await p.evaluate(()=>switchScreen('thangket'));await p.waitForSelector('.month-owner-summary');
 const ok=(v,m)=>{assert.ok(v,m);console.log('ok '+m)};
 // Tháng đang chạy có ca thiếu lịch: lưu LƯƠNG THỰC NHẬN bị chặn — nhưng thưởng / trừ lương vẫn lưu, và phải hiện danh sách ca cần xếp lịch.
 await p.evaluate(()=>{thangKetAddRow('e2','thuong');thangKetRowAmount('e2','thuong',0,50000);thangKetRowReason('e2','thuong',0,'chuyên cần');thangKetAddRow('e2','phat');thangKetRowAmount('e2','phat',0,20000);thangKetFinalPayChange('e2',1234567);});
 await p.evaluate(()=>thangKetSaveAdjust('e2'));await p.waitForSelector('#editSheetWrap');
 const doc=await p.evaluate(()=>Object.values(__FS.payroll_month_adjustments_gieogieo)[0]);
 ok(doc.thuong[0].amount===50000&&doc.phat[0].amount===20000&&!('finalPay' in doc),'chặn lương thực nhận nhưng thưởng / trừ lương VẪN được lưu (không mất khi tải lại)');
 ok((await p.locator('#editSheetWrap').innerText()).includes('Chưa lưu được lương thực nhận')&&(await p.locator('#editSheetWrap button:has-text("Xếp lịch")').count())>=1,'hiện danh sách ca thiếu lịch có nút Xếp lịch, nói rõ lương thực nhận chưa lưu');
 await p.evaluate(()=>{thangKetAdjust=null;closeEditSheet(true)});await p.evaluate(()=>renderThangKet(true));await p.waitForFunction(()=>thangKetAdjust&&thangKetAdjust.e2);
 ok(await p.evaluate(()=>thangKetAdjust.e2.thuong.length===1&&thangKetAdjust.e2.phat[0].amount===20000&&thangKetAdjust.e2.finalPay===null),'tải lại: thưởng / trừ lương còn nguyên, lương thực nhận trống');
 await p.evaluate(()=>{thangKetFinalPayChange('e2','');thangKetSaveAdjust('e2')});await p.waitForFunction(()=>Object.values(__FS.payroll_month_adjustments_gieogieo)[0].finalPay===null);
 ok(!(await p.evaluate(()=>document.getElementById('editSheetWrap')?.innerText||'')).includes('Cần bổ sung lịch'),'để trống lương thực nhận: lưu bình thường, không hiện danh sách');
 // Tháng đã hết: nút Chốt sổ nằm ngay phần «Việc cần quyết định», không phải chui vào khối thu gọn.
 await p.evaluate(()=>{thangKetMonth='2026-11';});await p.evaluate(()=>renderThangKet(true));await p.waitForSelector('.month-close-book');
 ok(await p.locator('.month-owner-actions button:has-text("Chốt sổ")').count()===1,'tháng đã hết: nút «Chốt sổ» hiện ở Việc cần quyết định');
 await p.evaluate(()=>{thangKetMonth='2026-12';});await p.evaluate(()=>renderThangKet(true));await p.waitForSelector('.month-owner-summary');await p.waitForTimeout(500);
 ok(await p.locator('.month-close-book').count()===0,'tháng đang chạy: không hiện nút chốt sổ');
 ok(errors.length===0,'không có lỗi script: '+errors.join('|'));
 }finally{await b.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1)});
