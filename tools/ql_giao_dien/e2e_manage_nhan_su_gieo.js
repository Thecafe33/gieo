// manage.html — Chấm công, lương cố định và Bảng lương của các quán Gieo
// (Posgieo 2.0/KE_HOACH_LAM_TIEP.md C3, C7, C10). Chromium thật + Firebase trong bộ nhớ, chặn mạng ngoài. Không chạm dữ liệu thật.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const ROOT=path.resolve(__dirname,'../..');let mock=fs.readFileSync(ROOT+'/tools/tet/e2e/mockfb.js','utf8');
mock=mock.replace('Object.assign({},FS[key][id]||{},d)', '(function merge(a,b){for(const k of Object.keys(b)){const v=b[k];a[k]=v&&typeof v===\'object\'&&!Array.isArray(v)?merge(a[k]&&typeof a[k]===\'object\'?a[k]:{},v):v}return a})(FS[key][id]||{},d)');
// Truy vấn khoảng mã tài liệu (FieldPath.documentId) cho «ngày chưa đóng sổ».
mock=mock.replace('const x = d[f] === undefined ? undefined : d[f];',"const x = f==='__name__' ? id : (d[f] === undefined ? undefined : d[f]);");
mock+=`
firebase.firestore.FieldPath={documentId(){return '__name__'}};
firebase.database.ServerValue={TIMESTAMP:0};firebase.firestore.FieldValue={delete(){return null},serverTimestamp(){return null},increment(n){return n},arrayUnion(){return []}};firebase.storage=()=>({ref:()=>({put:()=>Promise.resolve()})});
(function(){const F=firebase.firestore;const nf=function(){const f=F();f.batch=()=>{const w=[];return {set(r,d,o){w.push(()=>r.set(d,o));return this},update(r,d){w.push(()=>r.update(d));return this},commit:()=>Promise.all(w.map(fn=>fn()))}};
 f.runTransaction=fn=>{const lam=async()=>{const w=[];const r=await fn({get:ref=>ref.get(),update:(ref,d)=>{w.push(()=>ref.update(d))},set:(ref,d,o)=>{w.push(()=>ref.set(d,o))}});for(const x of w)await x();return r};const r=(window.__hang||Promise.resolve()).then(lam);window.__hang=r.catch(()=>{});return r};
 f.collectionGroup=c=>f.collection(c);return f};Object.assign(nf,F);firebase.firestore=nf})();
(function(){const vn=ms=>new Date(ms).toLocaleDateString('en-CA',{timeZone:'Asia/Ho_Chi_Minh'}),now=Date.now(),T=vn(now),M=T.slice(0,7),Y=T.slice(8)==='01'?T:vn(now-86400000);
 const at=(d,h)=>new Date(d+'T'+String(h).padStart(2,'0')+':00:00+07:00').toISOString();
 __FS.stores_gieogieo={gg01:{name:'Kênh 9',active:true},gg02:{name:'Điểm 2',active:true}};
 __FS.employees_gieogieo={h1:{fullName:'Lan <Giờ>',pin:'1111',payType:'hourly_part',hourlyRate:20000,otEnabled:false,active:true,workStores:['gieo']},
  f1:{fullName:'Hà Cứng',pin:'2222',payType:'fixed',fixedMonthlySalary:6000000,active:true,workStores:['gieo'],homeStore:'gg01'},
  t1:{fullName:'Tí TC33',pin:'3333',payType:'hourly_full',hourlyRate:30000,active:true,workStores:['tc33']}};
 __FS.employee_shifts_gieogieo={a:{employeeId:'h1',employeeName:'Lan <Giờ>',businessDate:Y,checkedInAt:at(Y,8),checkedOutAt:at(Y,12)}};
 __FS.employee_shifts_gieogieo__gg02={b:{employeeId:'h1',employeeName:'Lan <Giờ>',businessDate:Y,checkedInAt:at(Y,13),checkedOutAt:at(Y,15)}};
 __FS.work_schedules_gieogieo={['h1_'+Y]:{employeeId:'h1',employeeName:'Lan <Giờ>',date:Y,startTime:'08:00',endTime:'12:00',isOff:false}};
 __FS.work_schedules_gieogieo__gg02={};
 __FS.payroll_month_adjustments_gieogieo={['h1_'+M]:{employeeId:'h1',monthKey:M,thuong:[{amount:50000}],phat:[{amount:10000}]}};
 __FS.employee_shifts_tc33={};__FS.employee_shifts_xofa={};__FS.work_schedules_tc33={};__FS.work_schedules_xofa={};
 window.__T=T;window.__Y=Y;window.__M=M;})();`;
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
  const chu=sel=>p.locator(sel).innerText();
  await p.evaluate(()=>{state.store='all';navigate('cc')});await cho('cc');
  await p.evaluate(()=>{state.attendanceDate=__Y;render()});await cho('cc');
  let t=await chu('.attendance-page');
  check(t.includes('Lan <Giờ>')&&t.includes('Kênh 9')&&t.includes('Điểm 2')&&await p.evaluate(()=>shifts.filter(s=>s.date===__Y).length===2),width+': «Tất cả» thấy ca của hai quán Gieo, chữ được escape');
  check(await p.locator('#storeSwitcher .brand-tab',{hasText:'Gieo'}).count()===1,width+': có thẻ Gieo Gieo trên thanh chọn quán');
  await p.evaluate(()=>setStore('gieo'));await cho('cc');
  check(await p.evaluate(()=>state.store==='gg01'&&shifts.length>=1&&shifts.every(s=>s.store==='gg01')),width+': chọn Gieo → một quán Gieo');
  t=await chu('.attendance-page');
  check(t.includes('Áp dụng chung các quán Gieo'),width+': ngưỡng trễ riêng của Gieo');
  await p.fill('#lateGrace','5');await p.locator('#lateGrace').dispatchEvent('change');await p.waitForFunction(()=>__FS.hr_settings_gieogieo?.current?.lateGraceMinutes===5);
  check(await p.evaluate(()=>!__FS.hr_settings_tc33xofa?.current?.lateGraceMinutes),width+': không đụng ngưỡng TC33 / XOFA');
  // Bổ sung, sửa, xoá ca.
  await p.getByRole('button',{name:'Bổ sung ca'}).click();
  check(await p.evaluate(()=>$('#shiftStore').value==='gg01'&&[...$('#shiftStore').options].map(o=>o.value).join()==='tc33,xofa,gg01,gg02'&&[...$('#shiftEmployee').options].map(o=>o.textContent).join('|')==='Hà Cứng|Lan <Giờ>'),width+': form ca bù có các quán Gieo và nhân viên Gieo');
  await p.selectOption('#shiftEmployee',{label:'Lan <Giờ>'});
  const dien=(a,b,vai)=>p.evaluate(([a,b,vai])=>{const f=document.querySelector('#dialog form');f.elements.start.value=a;f.elements.end.value=b;f.querySelectorAll('[name=roles]').forEach(i=>i.checked=vai.includes(i.value));f.requestSubmit()},[a,b,vai]);
  const soCa=()=>p.evaluate(()=>Object.keys(__FS.employee_shifts_gieogieo).length);
  // [Review 7 · B, C] không chọn vai trò → không ghi; trùng giờ (cùng quán hoặc quán khác) → không ghi.
  await dien('18:00','20:00',[]);await p.waitForTimeout(300);
  check(await soCa()===1&&(await chu('#toast')).includes('Chọn vai trò'),width+': ca bù Gieo phải chọn vai trò');
  await dien('09:00','11:00',['order']);await p.waitForTimeout(400);
  check(await soCa()===1&&(await chu('#toast')).includes('Trùng giờ với ca 08:00–12:00'),width+': chặn ca trùng giờ');
  await dien('14:00','16:00',['order']);await p.waitForTimeout(400);
  check(await soCa()===1&&(await chu('#toast')).includes('GG02'),width+': chặn ca trùng giờ ở quán Gieo khác');
  await dien('18:00','20:00',['order']);await cho('cc');
  const moi=await p.evaluate(()=>Object.entries(__FS.employee_shifts_gieogieo).find(([,x])=>x.manualEntry));
  check(moi&&JSON.stringify(moi[1].roles)==='["order"]'&&moi[1].payTerms?.payType==='hourly_part'&&moi[1].payTerms.hourlyRate===20000,width+': ca bù lưu vai trò và điều kiện lương');
  // Hai ca nối tiếp 08–12 rồi 12–13 vẫn ghi được.
  await p.getByRole('button',{name:'Bổ sung ca'}).click();await p.selectOption('#shiftEmployee',{label:'Lan <Giờ>'});await dien('12:00','13:00',['barista']);await cho('cc');
  check(await soCa()===3,width+': ca nối tiếp được ghi');
  await p.evaluate(()=>deleteAttendance(shifts.find(s=>s.start==='12:00').id));await p.waitForFunction(()=>Object.keys(__FS.employee_shifts_gieogieo).length===2);await cho('cc');
  // [Review 8 · 4] hai máy lưu cùng lúc hai ca chồng nhau → chỉ một ca được ghi.
  const dua=await p.evaluate(async()=>{const v=(a,b)=>backend.writeShift('gg01',null,{employeeId:'h1',date:__Y,start:a,end:b,roles:['order']});return (await Promise.allSettled([v('21:00','23:00'),v('21:30','23:30')])).map(r=>r.status==='fulfilled'?'ghi':r.reason.message)});
  check(await soCa()===3&&dua.filter(x=>x==='ghi').length===1&&dua.some(x=>x.includes('Trùng giờ')),width+': hai máy lưu cùng lúc chỉ ghi một ca '+JSON.stringify(dua));
  await p.evaluate(()=>{const k=Object.entries(__FS.employee_shifts_gieogieo).find(([,x])=>x.checkedInAt>=new Date(__Y+'T21:00:00+07:00').toISOString())[0];delete __FS.employee_shifts_gieogieo[k]});
  check(moi&&moi[1].employeeId==='h1'&&moi[1].businessDate===await p.evaluate(()=>__Y)&&!('store' in moi[1])&&moi[1].checkedOutAt,width+': ca bù ghi đúng bảng quán Gieo '+JSON.stringify(moi));
  check(await p.evaluate(()=>__Y===__T||!!__FS.pl_dirty_gieogieo?.gg01?.m?.[__Y+'_'+__Y]),width+': ngày cũ đánh dấu tính lại lãi/lỗ');
  await p.evaluate(()=>editShift(shifts.find(s=>s.raw.manualEntry).id));
  await p.evaluate(()=>{const f=document.querySelector('#dialog form');f.elements.end.value='21:00';f.requestSubmit()});await cho('cc');
  check(await p.evaluate(()=>{const x=Object.values(__FS.employee_shifts_gieogieo).find(x=>x.manualEntry);return x.manualEdit&&x.manualEditBy==='manage'&&new Date(x.checkedOutAt)-new Date(x.checkedInAt)===3*3600000}),width+': sửa giờ ra');
  await p.evaluate(()=>deleteAttendance(shifts.find(s=>s.raw.manualEntry).id));await p.waitForFunction(()=>!Object.values(__FS.employee_shifts_gieogieo).some(x=>x.manualEntry));await cho('cc');
  check(true,width+': xoá ca');
  // Bảng lương: gg02 thiếu lịch → báo, không làm hỏng cả trang.
  await p.evaluate(()=>{state.store='all';navigate('luong')});await cho('luong');
  const dong=()=>p.evaluate(()=>window.payrollRows.map(r=>({n:r.e.name,h:r.h,sum:r.sum,fixed:r.fixed,bonus:r.bonus,penalty:r.penalty,total:r.total})));
  let rows=await dong(),lan=rows.find(r=>r.n.startsWith('Lan')),ha=rows.find(r=>r.n==='Hà Cứng');
  const du=await p.evaluate(()=>{const d=Number(live.payroll.to.slice(8)),n=Number(live.payroll.today.slice(8));return Math.round(Array.from({length:n}).reduce(a=>a+6000000/d,0))});
  check(lan&&lan.h===4&&lan.sum===80000&&lan.bonus===50000&&lan.penalty===10000&&lan.total===120000,width+': lương giờ + thưởng phạt Gieo '+JSON.stringify(lan));
  check(ha&&ha.fixed===du&&ha.total===du,width+': lương cố định tính tới hôm nay cho quán chính '+JSON.stringify(ha)+' / '+du);
  t=await chu('.payroll-page');
  check(t.includes('1 ca Gieo chưa có lịch')&&t.includes('Tổng kết tháng')&&t.includes('Lương cố định'),width+': báo ca thiếu lịch, chỉ sang Tổng kết tháng');
  check(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+': không cuộn ngang');
  if(process.env.SCREENSHOT_DIR)await p.screenshot({path:path.join(process.env.SCREENSHOT_DIR,'luong_gieo_'+width+'.png'),fullPage:true});
  await p.evaluate(()=>{__FS.employee_shifts_gieogieo.cu={employeeId:'h1',employeeName:'Lan <Giờ>',businessDate:__Y,checkedInAt:new Date(__Y+'T09:00:00+07:00').toISOString(),checkedOutAt:new Date(__Y+'T11:00:00+07:00').toISOString()};invalidateViews('luong');navigate('cc')});await cho('cc');
  await p.evaluate(()=>navigate('luong'));await cho('luong');
  check(/1 chỗ ca Gieo trùng giờ/.test(await chu('.payroll-page')),width+': đánh dấu ca trùng đã có trước khi duyệt lương');
  await p.evaluate(()=>{delete __FS.employee_shifts_gieogieo.cu;invalidateViews('luong');navigate('cc')});await cho('cc');await p.evaluate(()=>navigate('luong'));await cho('luong');
  await p.evaluate(()=>setStore('gg02'));await cho('luong');
  rows=await dong();check(!rows.some(r=>r.n==='Hà Cứng')&&!rows.some(r=>r.n==='Tí TC33'),width+': quán 2 không gánh lương cố định quán 1');
  await p.evaluate(()=>setStore('tc33'));await cho('luong');
  rows=await dong();check(rows.length===1&&rows[0].n==='Tí TC33'&&!(await chu('.payroll-page')).includes('chưa có lịch'),width+': TC33 như cũ '+JSON.stringify(rows));
  // Hồ sơ lương cố định.
  await p.evaluate(()=>{state.store='all';navigate('nv')});await cho('nv');
  check(/6[.,]000[.,]000đ/.test(await chu('.staff-page')),width+': danh sách hiện lương cố định');
  await p.evaluate(()=>editEmployee(employees.find(e=>e.name==='Hà Cứng').id));
  check(await p.evaluate(()=>$('#empType').value==='fixed'&&!$('#empFixed').hidden&&$('#empHourly').hidden&&$('#empHome').value==='gg01'&&goalNumber($('#empSalary').value)===6000000),width+': mở hồ sơ lương cố định sửa được');
  await p.fill('#empSalary','6500000');await p.selectOption('#empHome','gg02');await p.getByRole('button',{name:'Lưu hồ sơ'}).click();await cho('nv');
  check(await p.evaluate(()=>{const e=__FS.employees_gieogieo.f1,h=e.payHistory||[];return e.fixedMonthlySalary===6500000&&e.homeStore==='gg02'&&e.payType==='fixed'&&h.length===2&&h[0].fixedMonthlySalary===6000000&&h[1].effectiveFrom===__T}),width+': đổi lương giữ lịch sử, đổi quán chính');
  // Vai trò ở Gieo: chọn, lưu, hiện trong danh sách; bỏ trống thì hỏi lại.
  check((await chu('.staff-page')).match(/chưa chọn vai trò/),width+': danh sách chỉ ra người chưa có vai trò');
  await p.evaluate(()=>editEmployee(employees.find(e=>e.name.startsWith('Lan')).id));
  check(await p.evaluate(()=>!$('#empRoles').hidden&&![...document.querySelectorAll('#empRoles input')].some(i=>i.checked)),width+': hồ sơ có ô vai trò');
  if(process.env.SCREENSHOT_DIR){await p.locator('#empRoles input[value=order]').check();await p.screenshot({path:path.join(process.env.SCREENSHOT_DIR,'ho_so_vai_tro_'+width+'.png')})}
  await p.locator('#empRoles input[value=order]').check();await p.getByRole('button',{name:'Lưu hồ sơ'}).click();await cho('nv');
  check(await p.evaluate(()=>JSON.stringify(__FS.employees_gieogieo.h1.roles)==='["order"]'&&!__FS.employees_gieogieo.h1.payHistory)&&(await chu('.staff-page')).match(/(Gieo · |Vai trò ở Gieo\s+)Order/),width+': lưu vai trò, không đụng lịch sử lương');
  await p.evaluate(()=>editEmployee(employees.find(e=>e.name==='Tí TC33').id));
  check(await p.evaluate(()=>$('#empRoles').hidden),width+': người chỉ làm TC33 không hiện ô vai trò');
  await p.evaluate(()=>closeDialog());
  p.removeAllListeners('dialog');const hoi=[];p.once('dialog',d=>{hoi.push(d.message());d.dismiss()});
  await p.evaluate(()=>editEmployee(employees.find(e=>e.name==='Hà Cứng').id));await p.getByRole('button',{name:'Lưu hồ sơ'}).click();await p.waitForTimeout(300);
  check(hoi.length===1&&hoi[0].includes('Pha chế')&&await p.evaluate(()=>$('#dialog').open),width+': chưa chọn vai trò thì hỏi lại, không đồng ý thì không lưu');
  await p.evaluate(()=>closeDialog());p.on('dialog',d=>d.type()==='prompt'?d.accept('Trùng hoá đơn'):d.accept());
  await p.evaluate(()=>editEmployee());await p.fill('#empName','Mới Cứng');await p.fill('#empPin','4444');await p.selectOption('#empType','fixed');await p.fill('#empSalary','5000000');
  await p.evaluate(()=>{document.querySelectorAll('input[name=stores]').forEach(c=>c.checked=c.value==='tc33');document.querySelector('#dialog form').requestSubmit()});await p.waitForTimeout(300);
  check(await p.evaluate(()=>!Object.values(__FS.employees_gieogieo).some(e=>e.fullName==='Mới Cứng')),width+': lương cố định không làm ở Gieo thì không lưu');
  await p.evaluate(()=>{document.querySelectorAll('input[name=stores]').forEach(c=>c.checked=c.value==='gieo');document.querySelector('#empRoles input[value=barista]').checked=true});await p.getByRole('button',{name:'Lưu hồ sơ'}).click();await cho('nv');
  check(await p.evaluate(()=>JSON.stringify(Object.values(__FS.employees_gieogieo).find(e=>e.fullName==='Mới Cứng')?.roles)==='["barista"]'),width+': người mới được lưu kèm vai trò');
  check(await p.evaluate(()=>{const e=Object.values(__FS.employees_gieogieo).find(e=>e.fullName==='Mới Cứng');return e&&e.payType==='fixed'&&e.fixedMonthlySalary===5000000&&e.homeStore==='gg01'&&e.hourlyRate===0}),width+': thêm người lương cố định');
  check(errors.length===0,width+': không lỗi JS '+errors.join(' | '));
  await p.close();
 }}finally{await b.close();server.close()}
 console.log(n+' đạt');
})().catch(e=>{console.error(e.message);process.exit(1)});
