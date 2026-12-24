// manage.html — Tổng kết tháng Gieo: số tạm, việc chặn chốt, đối chiếu, chốt và mở lại.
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
 __FS.employees_gieogieo={lan:{fullName:'Lan',pin:'1',payType:'hourly_part',hourlyRate:20000,active:true,workStores:['gieo']},minh:{fullName:'Minh',pin:'2',payType:'hourly_part',hourlyRate:25000,active:true,workStores:['gieo']}};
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
const server=require('http').createServer((req,res)=>{const f=path.resolve(ROOT,'.'+new URL(req.url,'http://localhost').pathname);if(!f.startsWith(ROOT+path.sep)||!fs.existsSync(f)){res.writeHead(404);return res.end()}res.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':'text/html; charset=utf-8');res.end(fs.readFileSync(f))});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({executablePath:['/usr/bin/chromium','/opt/pw-browsers/chromium'].find(p=>fs.existsSync(p)),args:['--no-sandbox']});
 let n=0;const check=(v,m)=>{assert.ok(v,m);n++;console.log('ok '+m)};
 try{for(const width of [1366,390]){
  const p=await b.newPage({viewport:{width,height:900},deviceScaleFactor:width<500?2:1,timezoneId:'Asia/Ho_Chi_Minh'}),errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log('PAGEERR '+e.message)});p.on('console',m=>{if(/Tổng kết|lãi|lai/i.test(m.text()))console.log('CONSOLE '+m.text().slice(0,300))});p.on('dialog',d=>d.accept());
  await p.route('**/*',r=>{const u=r.request().url();if(u.includes('firebase-app-compat'))return r.fulfill({contentType:'application/javascript',body:mock});if(u.includes('firebasejs'))return r.fulfill({contentType:'application/javascript',body:''});if(u.startsWith(base))return r.continue();return r.abort()});
  const xong=()=>p.waitForFunction(()=>!live.loadingKey&&live.ready[state.view]===loadKey());
  const tinh=async()=>{await p.waitForFunction(()=>{const s=tgCache.get(tgKey(state.store));return s&&!s.loading});await p.waitForFunction(()=>document.querySelector('.tk-stats'))};
  const chu=async()=>(await p.locator('#view').innerText()).replace(/\s+/g,' ');
  const anh=async ten=>{if(process.env.ANH&&width<500){await p.waitForTimeout(800);await p.screenshot({path:process.env.ANH+'/'+ten+'.png',fullPage:true})}};
  await p.goto(base+'/manage.html');await p.waitForFunction(()=>typeof live!=='undefined'&&live.rev&&!live.loadingKey);
  await p.evaluate(()=>{navigate('lich')});await xong();
  await p.evaluate(()=>{navigate('thangket');state.closeMonth=__M;render()});await xong().catch(async e=>{console.log(await p.evaluate(()=>JSON.stringify({k:loadKey(),r:live.ready.thangket,l:live.loadingKey,e:String(live.error?.message||live.error),s:state.store,v:state.view})));throw e});
  check((await chu()).includes('Bấm «Kết tháng» để tính số')&&!(await chu()).includes('quanlygieo chốt sổ'),width+': thẻ Gieo trong lưới, chưa tính thì không đọc');
  check(await p.locator('.tk-card').count()===3,width+': từ màn Lịch (đang ở TC33) sang vẫn thấy đủ quán');
  await p.getByRole('button',{name:'Kết tháng',exact:true}).click();await tinh();
  let d=await p.evaluate(()=>tgData());
  check(!d.plError&&d.hasPl,width+': tính được số — '+d.plError);
  check(d.sum.doanhThu===85000,width+': doanh thu đọc đường đơn có năm, bỏ đơn huỷ ('+d.sum.doanhThu+')');
  check(d.viec.thieuLich.length===1&&d.viec.thieuRa.length===1&&d.viec.cho.length===1&&d.viec.duDoan.length===1,width+': đủ 4 loại việc chặn chốt '+JSON.stringify(d.viec));
  let t=await chu();
  check(/4 việc cần xử lý/.test(t)&&/Tạm tính · thiếu 4/.test(t)&&/Lãi sau khấu hao chưa đủ/i.test(t),width+': thiếu số thì ghi «chưa đủ»');
  check(await p.getByRole('button',{name:'Chốt tháng'}).isDisabled(),width+': còn việc thì không chốt được');
  check(t.includes('Thiếu 45.000đ <b>x</b>'),width+': lệch két ở mục cần biết, chữ người ngoài được thoát');
  await anh('thang_viec');
  // Sửa lịch → màn Lịch có đường quay về
  await p.getByRole('button',{name:'Sửa lịch'}).click();await xong();
  check((await chu()).includes('Đang sửa ca cho Tổng kết tháng')&&await p.evaluate(()=>weekDates().includes(__D5)),width+': mở đúng tuần của ca thiếu lịch');
  if(width<500)await p.evaluate(()=>{state.scheduleDate=__D5;render()});
  await p.locator('.lg-dung').filter({visible:true}).first().click();await p.waitForFunction(()=>__FS.work_schedules_gieogieo['minh_'+__D5]);
  await p.getByRole('button',{name:'Quay lại Tổng kết tháng'}).click();await xong();await tinh();
  check((await p.evaluate(()=>tgData().viec.thieuLich.length))===0&&await p.evaluate(()=>state.closeMonth===__M),width+': quay về đúng tháng, hết ca thiếu lịch');
  // Điền giờ ra
  await p.getByRole('button',{name:'Điền giờ ra'}).click();await p.locator('#dialog input[name=ra]').fill('12:04');await p.locator('#dialog input[name=lydo]').fill('quên check-out');
  await p.getByRole('button',{name:'Lưu giờ ra'}).click();await p.waitForFunction(()=>__FS.employee_shifts_gieogieo.b.checkedOutAt);await tinh();
  check(await p.evaluate(()=>__FS.employee_shifts_gieogieo.b.manualEditReason==='quên check-out'&&__FS.employee_shifts_gieogieo.b.manualEditBy==='manage'),width+': giờ ra kèm lý do');
  await p.getByRole('button',{name:'Xem khoản'}).click();await p.getByRole('button',{name:'Duyệt',exact:true}).click();await p.waitForFunction(()=>__FS.expenses_gieogieo.p1.status==='approved');await tinh();
  await p.getByRole('button',{name:'Nhập số thật'}).click();await p.locator('#dialog input[name=so]').fill('2245000');await p.getByRole('button',{name:'Lưu số thật'}).click();
  await p.waitForFunction(()=>__FS.expenses_gieogieo.e1.amountKind==='actual');await tinh();
  d=await p.evaluate(()=>tgData());t=await chu();
  check(await p.evaluate(()=>__FS.expenses_gieogieo.e1.amount===2245000&&__FS.expenses_gieogieo.e1.estimatedAmount===2100000),width+': số thật giữ số dự đoán cũ');
  check(/Đã đủ số để chốt/.test(t)&&/Đủ số · chưa chốt/.test(t),width+': xử lý xong thì đủ số');
  check(Math.abs(d.sum.lai-(d.sum.doanhThu-d.sum.giaVon-d.sum.haoHut-d.sum.bienPhiKhac-d.sum.luong-d.sum.chiPhiCoDinh-d.sum.khauHao))<=3&&d.sum.khauHao>0,width+': lãi khớp các dòng '+JSON.stringify(d.sum));
  const lan=d.staff.find(x=>x.id==='lan'),minh=d.staff.find(x=>x.id==='minh');
  check(lan.hours===9.98&&minh.hours===8,width+': giờ công theo trần lịch '+lan.hours+' / '+minh.hours);
  check(d.cash.tienMat===500000&&d.cash.chuyenKhoan===85000&&d.cash.chiKhac===2370000,width+': dòng tiền '+JSON.stringify(d.cash));
  check(d.von.tong===36000000&&typeof d.von.thuHoi==='number',width+': thu hồi vốn');
  await anh('thang_du');
  // Nhân sự / kho / bán hàng
  await p.getByRole('button',{name:'Nhân sự',exact:true}).click();
  const o=p.locator('.lg-luong[aria-label="Lương duyệt Lan"]').filter({visible:true});await o.fill('210000');await o.blur();
  await p.waitForFunction(()=>__FS.payroll_month_adjustments_gieogieo&&__FS.payroll_month_adjustments_gieogieo['lan_'+__M]?.finalPay===210000);
  check(true,width+': lương duyệt ghi cùng sổ với quanlygieo');
  // Hao hụt trừ vào lương như quanlygieo
  const nguoi=id=>p.evaluate(id=>{const x=tgData().staff.find(x=>x.id===id);return{cost:x.cost,suggest:x.suggest,tru:x.haoHut.tongTru,cho:x.haoHut.cho.length,quan:x.haoHut.quan.length,n:x.haoHut.tru.length}},id);
  let l=await nguoi('lan'),m=await nguoi('minh');
  check(l.tru===5000&&l.cho===1&&l.n===1&&l.suggest===l.cost-5000&&m.tru===7000&&m.suggest===m.cost-7000,width+': trừ khoản đã duyệt, chưa trừ khoản chờ, bỏ khoản đã thành vụ lệch '+JSON.stringify([l,m]));
  await p.locator('button.record-edit',{hasText:'−5.000'}).filter({visible:true}).click();
  check((await p.locator('#dialog').innerText()).includes('đổ <i>ly</i>'),width+': lý do người ngoài nhập được thoát');
  await p.getByRole('button',{name:'Khấu hao vào quán'}).click();await p.waitForFunction(()=>__FS.payroll_month_adjustments_gieogieo['lan_'+__M].quanChiu?.[0]==='w2');
  await p.getByRole('button',{name:'Trừ lại vào lương'}).waitFor();l=await nguoi('lan');
  check(l.tru===0&&l.quan===1&&l.suggest===l.cost&&await p.evaluate(()=>__FS.payroll_month_adjustments_gieogieo['lan_'+__M].finalPay===210000),width+': quán chịu thì không trừ, lương đã duyệt giữ nguyên');
  await p.getByRole('button',{name:'Trừ lại vào lương'}).click();await p.waitForFunction(()=>__FS.payroll_month_adjustments_gieogieo['lan_'+__M].quanChiu.length===0);
  await p.getByRole('button',{name:'Khấu hao vào quán'}).waitFor();
  await p.locator('#dialog').getByRole('button',{name:'Duyệt',exact:true}).click();await p.waitForFunction(()=>__FS.stock_transactions_gieogieo.w3.needsReview===false);
  await p.waitForFunction(()=>tgData()?.staff.find(x=>x.id==='lan').haoHut.tongTru===15000);
  check(await p.evaluate(()=>__FS.stock_transactions_gieogieo.w3.reviewedBy==='management'&&__FS.stock_transactions_gieogieo.w3.qty===-200),width+': duyệt qua engine, không đổi số');
  await anh('thang_haohut');await p.evaluate(()=>closeDialog());
  await anh('thang_nhansu');
  const [tai]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:'Phiếu',exact:true}).filter({visible:true}).first().click()]);
  check(tai.suggestedFilename().endsWith('.png'),width+': xuất phiếu lương');
  const ph=await p.evaluate(()=>{const d=tgData(),f=id=>d.staff.find(x=>x.id===id).phieu;return{lan:f('lan'),minh:f('minh')}});
  check(ph.lan.ngay===2&&ph.lan.tienGio-ph.lan.tienOT+ph.lan.tienCung>0&&ph.minh.ngay===2&&Math.round(ph.minh.gioThuong+ph.minh.gioOT)===8,width+': phiếu có ngày công và giờ '+JSON.stringify(ph));
  check(ph.lan.tre.length===0&&ph.minh.tre.length===0,width+': lệch giờ trong ngưỡng không tính trễ');
  check(await p.evaluate(()=>{const e={payType:'hourly_part',hourlyRate:20000},lich=[{date:'2026-11-02',startTime:'07:00',endTime:'12:00'},{date:'2026-11-03',isOff:true},{date:'2026-11-04',startTime:'07:00',endTime:'12:00'}],
    ca=[{businessDate:'2026-11-02',checkedInAt:'2026-11-02T07:25:00+07:00',checkedOutAt:'2026-11-02T12:00:00+07:00'}],r=backend.gieoPhieuCong(e,[],ca,lich,10,'2026-11-30');
    return r.tre.length===1&&r.tre[0].phut===25&&r.nghi.length===2&&r.nghi[0].vang===false&&r.nghi[1].vang===true}),width+': phiếu nêu nghỉ theo lịch, vắng và đi trễ');
  await p.getByRole('button',{name:'Kho',exact:true}).filter({visible:true}).last().click();check((await chu()).includes('Trân châu đen 700 g'),width+': hao hụt theo nguyên liệu');
  await p.getByRole('button',{name:'Bán hàng',exact:true}).click();check((await chu()).includes('Trà sữa Gieo 2 ly'),width+': bán chạy');
  const [bc]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:'Xuất báo cáo'}).click()]);check(bc.suggestedFilename().endsWith('.csv'),width+': xuất báo cáo');
  await p.getByRole('button',{name:'Kế toán',exact:true}).click();
  // Chốt
  await p.getByRole('button',{name:'Chốt tháng'}).click();await p.locator('#dialog').getByRole('button',{name:'Chốt tháng'}).click();
  await p.waitForFunction(()=>__FS.book_closings_gieogieo?.[__M]);
  const c=await p.evaluate(()=>__FS.book_closings_gieogieo[__M]);
  check(c.closedBy==='manage'&&c.ver===1&&['lai','laiTruocKhauHao','doanhThu','giaVon','haoHut','bienPhiKhac','luong','chiPhiCoDinh','khauHao','tongChiPhi','soNgay','soNgayLo'].every(k=>Number.isFinite(c[k])),width+': ảnh chụp đủ trường như quanlygieo');
  await p.waitForFunction(()=>/Đã chốt · bản 1/.test(document.querySelector('#view').innerText));
  check(true,width+': màn hiện bản đã chốt');
  // Sửa sau chốt
  await p.evaluate(()=>{__FS.expenses_gieogieo.ok.amount=190000;tgReload(state.store)});await tinh();
  check((await chu()).includes('Có thay đổi sau khi chốt')&&await p.evaluate(()=>__FS.book_closings_gieogieo[__M].lai)===c.lai,width+': báo chênh, bản chốt giữ nguyên');
  await anh('thang_chot');
  await p.getByRole('button',{name:'Mở lại'}).click();await p.locator('#dialog input[name=lydo]').fill('bill bổ sung');await p.locator('#dialog').getByRole('button',{name:'Mở lại'}).click();
  await p.waitForFunction(()=>!__FS.book_closings_gieogieo[__M]);await tinh();
  check(await p.evaluate(()=>{const h=__FS.book_closings_gieogieo[__M+'_ls'].list;return h.length===1&&h[0].lyDo==='bill bổ sung'}),width+': mở lại giữ bản cũ kèm lý do');
  await p.waitForFunction(()=>/Các bản đã chốt/.test(document.querySelector('#view').innerText));
  await p.evaluate(()=>setStore('all'));await xong();check((await chu()).includes('The cafe 33')&&(await chu()).includes('Xem tạm tính'),width+': TC33 / XOFA giữ cách cũ');
  check(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+': không cuộn ngang');
  check(errors.length===0,width+': không lỗi JS '+errors.join(' | '));await p.close();
 }console.log('ALL PASS ('+n+' kiểm)')}finally{await b.close();server.close()}
})().catch(e=>{console.error(e.stack.slice(0,900));process.exit(1)});
