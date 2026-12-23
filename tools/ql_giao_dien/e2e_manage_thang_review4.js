// manage.html — ca 01, 02, 05 của REVIEW_NOI_ENGINE3_V34_LAN_4: lương cố định đủ tháng, đọc bill lỗi, bill muộn của ngày cũ.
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
 __FS.stores_gieogieo={gg01:{name:'Gieo Nguyễn Trãi',active:true}};
 __FS.employees_gieogieo={hoa:{fullName:'Hoa',pin:'3',payType:'fixed_monthly',fixedMonthlySalary:6000000,homeStore:'gg01',active:true,workStores:['gieo']},lan:{fullName:'Lan',pin:'1',payType:'hourly_part',hourlyRate:20000,active:true,workStores:['gieo']},minh:{fullName:'Minh',pin:'2',payType:'hourly_part',hourlyRate:25000,active:true,workStores:['gieo']}};
 const ca=(id,d,a,b)=>({employeeId:id,employeeName:id==='lan'?'Lan':'Minh',date:d,startTime:a,endTime:b,isOff:false});
 __FS.work_schedules_gieogieo={['lan_'+D(3)]:ca('lan',D(3),'07:00','12:00'),['lan_'+D(4)]:ca('lan',D(4),'07:00','12:00'),['minh_'+D(3)]:ca('minh',D(3),'18:00','22:00')};
 __FS.employee_shifts_gieogieo={a:{employeeId:'lan',employeeName:'Lan',businessDate:D(3),checkedInAt:at(D(3),'07','00'),checkedOutAt:at(D(3),'12','00')},
  b:{employeeId:'lan',employeeName:'Lan',businessDate:D(4),checkedInAt:at(D(4),'07','01'),checkedOutAt:null},
  c:{employeeId:'minh',employeeName:'Minh',businessDate:D(3),checkedInAt:at(D(3),'17','58'),checkedOutAt:at(D(3),'22','00')},
  d:{employeeId:'minh',employeeName:'Minh',businessDate:D(5),checkedInAt:at(D(5),'17','58'),checkedOutAt:at(D(5),'22','05')}};
 __FS.expenses_gieogieo={p1:{periodType:'onetime',date:D(6),category:'Đá viên',amount:35000,staff:'Lan',status:'pending_review',createdAt:at(D(6),'09','00'),paymentMethodLabel:'Tiền mặt'},
  e1:{periodType:'onetime',date:D(7),category:'Tiền điện',amount:2100000,amountKind:'estimate',status:'approved'},ok:{periodType:'onetime',date:D(8),paidDate:D(8),category:'Gas',amount:90000,status:'approved'}};
 __FS.assets_gieogieo={x:{name:'Máy',purchaseCost:36000000,usefulLifeMonths:36,purchaseDate:D(1),active:true}};
 __FS.alerts_gieogieo={k1:{type:'handover_cash_variance',title:'Lệch tiền giao ca',message:'Thiếu 45.000đ <b>x</b>',status:'new',createdAt:at(D(9),'17','02')}};
 __FS.daily_closings_gieogieo={[D(3)]:{status:'closed',handedOverAmount:500000,ownerReceipt:{received:500000,expected:500000,at:at(D(3),'23','00')}}};
 const lanKy={employeeId:'lan',employeeName:'Lan'};
 __FS.stock_transactions_gieogieo={w1:{type:'WASTE',businessDate:D(3),itemId:'tc',qty:-600},
  w2:{type:'WASTE',businessDate:D(3),createdAt:at(D(3),'09','00'),itemId:'tc',qty:-100,responsibility:{...lanKy,reason:'đổ <i>ly</i>'}},
  w3:{type:'ADJUSTMENT',wasteKind:'shift_weigh',needsReview:true,businessDate:D(4),createdAt:at(D(4),'11','00'),itemId:'tc',qty:-200,responsibility:lanKy},
  w4:{type:'ADJUSTMENT',wasteKind:'shift_weigh',shiftWeighOp:'op1',businessDate:D(4),itemId:'tc',qty:-900,responsibility:lanKy}};
 __FS.duty_cases_gieogieo={v1:{businessDate:D(4),shiftWeighOp:'op1',allocations:[]}};
 __FS.prep_transactions_gieogieo={t1:{type:'WASTE',businessDate:D(3),createdAt:at(D(3),'20','00'),prepId:'p1',prepName:'Cốt trà',unit:'ml',qty:-500,totalCost:7000,staffEmployeeId:'minh'}};
 __FS.inventory_items_gieogieo={tc:{name:'Trân châu đen',unit:'g',costPerUnit:50}};
 const bill=(n,gia)=>({items:n,total:gia,method:'CHUYỂN KHOẢN',date:'',itemsArray:[{name:n,size:'M',qty:1,price:gia}]});
 window.__ORD={[D(3)]:{o1:bill('Trà sữa Gieo',30000),o2:bill('Trà sữa Gieo',30000),o3:bill('Bạc xỉu',25000),o4:{...bill('Huỷ',99000),trangThai:'huy'}}};
 // đơn của quầy mới: orders_gieogieo/{năm}/{tháng số}/{ngày}
 const [y,m]=M.split('-');__RT['orders_gieogieo/'+y+'/'+m+'/03']=__ORD[D(3)];
})();`;
mock=mock.replace('delete(){ delete FS[key][id];','onSnapshot(cb){ const fire=()=>setTimeout(()=>{const d=(FS[key]||{})[id];cb({exists:!!d,id,data:()=>d?JSON.parse(JSON.stringify(d)):undefined})},5); const l={coll:key,fire}; listeners.push(l); fire(); return ()=>{const i=listeners.indexOf(l);if(i>=0)listeners.splice(i,1)} }, delete(){ delete FS[key][id];');
// Đường đọc bill có thể «đứt mạng»
mock+=`;(function(){const g=firebase.database;const moi=function(){const d=g(),ref=d.ref;d.ref=p=>{const r=ref(p);if(String(p).startsWith('orders_gieogieo')){const o=r.once;r.once=(...a)=>window.__loiBill?Promise.reject(new Error('mất mạng')):o(...a)}return r};return d};Object.assign(moi,g);firebase.database=moi})();`;
const server=require('http').createServer((req,res)=>{const f=path.resolve(ROOT,'.'+new URL(req.url,'http://localhost').pathname);if(!f.startsWith(ROOT+path.sep)||!fs.existsSync(f)){res.writeHead(404);return res.end()}res.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':'text/html; charset=utf-8');res.end(fs.readFileSync(f))});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({executablePath:['/usr/bin/chromium','/opt/pw-browsers/chromium'].find(p=>fs.existsSync(p)),args:['--no-sandbox']});
 let n=0;const check=(v,m)=>{assert.ok(v,m);n++;console.log('ok '+m)};
 try{for(const width of [1366]){
  const p=await b.newPage({viewport:{width,height:900},deviceScaleFactor:width<500?2:1,timezoneId:'Asia/Ho_Chi_Minh'}),errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log('PAGEERR '+e.message)});p.on('console',m=>{if(/Tổng kết|lãi|lai/i.test(m.text()))console.log('CONSOLE '+m.text().slice(0,300))});p.on('dialog',d=>d.accept());
  await p.route('**/*',r=>{const u=r.request().url();if(u.includes('firebase-app-compat'))return r.fulfill({contentType:'application/javascript',body:mock});if(u.includes('firebasejs'))return r.fulfill({contentType:'application/javascript',body:''});if(u.startsWith(base))return r.continue();return r.abort()});
  const xong=()=>p.waitForFunction(()=>!live.loadingKey&&live.ready[state.view]===loadKey());
  const tinh=async()=>{await p.waitForFunction(()=>{const s=tgCache.get(tgKey(state.store));return s&&!s.loading});await p.waitForFunction(()=>document.querySelector('.tk-stats'))};
  const chu=async()=>(await p.locator('#view').innerText()).replace(/\s+/g,' ');
  const anh=async ten=>{if(process.env.ANH&&width<500){await p.waitForTimeout(800);await p.screenshot({path:process.env.ANH+'/'+ten+'.png',fullPage:true})}};
  await p.goto(base+'/manage.html');await p.waitForFunction(()=>typeof live!=='undefined'&&live.rev&&!live.loadingKey);
  await p.evaluate(()=>{window.__loiBill=true;

    Object.keys(__FS.daily_sales_cache_gieogieo||{}).forEach(k=>delete __FS.daily_sales_cache_gieogieo[k]);localStorage.removeItem('mg_rev_cache_v4')});
  await p.evaluate(()=>{navigate('thangket');setStore('gg01');state.closeMonth=__M;render()});await xong();
  await tinh();
  let d=await p.evaluate(()=>tgData()),t=await chu();
  check(!d.hasPl&&/Không đọc được bill ngày/.test(d.plError),'02: đọc bill lỗi thì không ra số, báo đúng ngày — '+d.plError);
  check(await p.getByRole('button',{name:'Chốt tháng'}).isDisabled()&&/Chưa tính được lãi lỗ/.test(t),'02: không cho chốt');
  check(await p.evaluate(()=>!Object.keys(__FS.daily_sales_cache_gieogieo||{}).length),'02: không lưu đệm doanh thu 0');
  // REVIEW lần 5 · 07: thiếu số thì tệp CSV và màn hình ghi «chưa đủ», không ghi 0
  const xuat=()=>p.evaluate(()=>{let u='';const g=window.tgTai;window.tgTai=(t,x)=>{u=x};tgXuat();window.tgTai=g;return Object.fromEntries(decodeURIComponent(u.split(',').slice(1).join(',')).split('\n').map(r=>{const c=r.split(',').map(x=>x.replace(/^"|"$/g,''));return[c[0],c[1]]}))});
  let csv=await xuat();
  check(['Doanh thu','Giá vốn','Hao hụt & huỷ','Chi phí biến đổi','Khấu hao','Chuyển khoản'].every(k=>csv[k]==='chưa đủ'),'07: CSV ghi «chưa đủ» '+JSON.stringify(csv));
  check(!/Doanh thu 0|Chuyển khoản 0/.test(t)&&/Doanh thu chưa đủ/.test(t),'07: màn hình không ghi doanh thu 0 — '+t.slice(0,300));
  await p.evaluate(()=>{window.__loiBill=false;tgReload('gg01')});await tinh();
  d=await p.evaluate(()=>tgData());
  check(d.hasPl&&!d.plError&&d.sum.doanhThu===85000&&d.cash.chuyenKhoan===85000,'02: có mạng lại thì đủ số '+JSON.stringify([d.sum.doanhThu,d.cash.chuyenKhoan,d.plError]));
  csv=await xuat();
  check(csv['Doanh thu']==='85000'&&csv['Chuyển khoản']==='85000','07: đọc đủ thì CSV ra số '+JSON.stringify(csv));
  const hoa=d.staff.find(x=>x.id==='hoa');
  check(hoa&&hoa.cost===6000000&&hoa.hours===null,'01: lương cố định đủ cả tháng = 6.000.000 ('+(hoa&&hoa.cost)+')');
  // 05: bill muộn của ngày đã đệm, POS chỉ ghi dấu thay đổi
  // (đệm doanh thu trên máy: tests/manage_dem_doanh_thu.test.js)
  await p.waitForTimeout(30);
  await p.evaluate(()=>{const ngay=__D5.slice(0,8)+'03',[y,m]=__M.split('-'),k='orders_gieogieo/'+y+'/'+m+'/03';
    __RT[k]={...__RT[k],muon:{items:'Bạc xỉu',total:30000,method:'CHUYỂN KHOẢN',itemsArray:[{name:'Bạc xỉu',size:'M',qty:1,price:30000}]}};
    __FS.pl_dirty_gieogieo={gg01:{m:{[ngay+'_'+ngay]:new Date().toISOString()}}};tgReload('gg01')});
  await tinh();d=await p.evaluate(()=>tgData());
  check(d.sum.doanhThu===115000&&d.cash.chuyenKhoan===115000,'05: tổng kết tính lại ngày có bill muộn '+JSON.stringify([d.sum.doanhThu,d.cash.chuyenKhoan]));
  check(errors.length===0,'không lỗi JS '+errors.join(' | '));await p.close();
 }console.log('ALL PASS ('+n+' kiểm)')}finally{await b.close();server.close()}
})().catch(e=>{console.error(e.stack.slice(0,900));process.exit(1)});
