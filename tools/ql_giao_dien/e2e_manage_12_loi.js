// manage.html — 12 lỗi phần Gieo sửa 26/12: duyệt lương, lương cố định theo ngày, ngừng khấu hao, lịch bù, thưởng phạt, bảng lương,
// khoản chi cũ, vốn ban đầu, số gõ dở, kỳ cuối tháng, chờ xử lý, phân loại bill sau kết ca. Firebase trong bộ nhớ, không chạm dữ liệu thật.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const ROOT=path.resolve(__dirname,'../..'),goc=fs.readFileSync(__dirname+'/e2e_manage_thang_gieo.js','utf8').split('\n');
// Dùng chung phần dựng Firebase giả của bài «Tổng kết tháng Gieo».
const dau=goc.slice(goc.findIndex(l=>l.startsWith('mock=')),goc.findIndex(l=>l.startsWith('const server='))).join('\n');
const mock=new Function('mock','ROOT',dau+'\nreturn mock')(fs.readFileSync(ROOT+'/tools/tet/e2e/mockfb.js','utf8'),ROOT);
const server=require('http').createServer((req,res)=>{const f=path.resolve(ROOT,'.'+new URL(req.url,'http://localhost').pathname);if(!f.startsWith(ROOT+path.sep)||!fs.existsSync(f)){res.writeHead(404);return res.end()}res.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':'text/html; charset=utf-8');res.end(fs.readFileSync(f))});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({executablePath:['/usr/bin/chromium','/opt/pw-browsers/chromium'].find(p=>fs.existsSync(p)),args:['--no-sandbox']});
 let n=0;const check=(v,m)=>{assert.ok(v,m);n++;console.log('ok '+m)};
 const trang=async(width,ham)=>{
  const p=await b.newPage({viewport:{width,height:900},deviceScaleFactor:width<500?2:1,timezoneId:'Asia/Ho_Chi_Minh'}),errors=[];p.setDefaultTimeout(8000);p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
  await p.route('**/*',r=>{const u=r.request().url();if(u.includes('firebase-app-compat'))return r.fulfill({contentType:'application/javascript',body:mock});if(u.includes('firebasejs'))return r.fulfill({contentType:'application/javascript',body:''});if(u.startsWith(base))return r.continue();return r.abort()});
  const x={p,w:width};
  x.xong=()=>p.waitForFunction(()=>!live.loadingKey&&live.ready[state.view]===loadKey());
  x.mo=async(v,st)=>{await p.evaluate(([v,st])=>{navigate(v);if(st)setStore(st)},[v,st]);await x.xong()};
  x.thang=async()=>{await x.mo('thangket');await p.evaluate(()=>{state.closeMonth=__M;setStore('gg01');tgCache.clear();render()});await x.xong();await p.waitForFunction(()=>{const s=tgCache.get(tgKey(state.store));return s&&!s.loading});await p.waitForFunction(()=>document.querySelector('.tk-stats'))};
  x.so=()=>p.evaluate(()=>{const d=tgData();return{luong:d.sum.luong,kh:d.sum.khauHao,von:d.von,staff:Object.fromEntries(d.staff.map(s=>[s.name,s]))}});
  x.toast=t=>p.waitForFunction(t=>document.querySelector('#toast').textContent.includes(t),t);
  x.dong=()=>p.waitForFunction(()=>!document.querySelector('#dialog').open);
  x.luong=ten=>p.locator(`[aria-label="Lương duyệt ${ten}"]`).filter({visible:true});
  x.anh=async ten=>{if(process.env.ANH){await p.waitForTimeout(500);await p.screenshot({path:process.env.ANH+'/'+ten+'_'+width+'.png'})}};
  await p.goto(base+'/manage.html');await p.waitForFunction(()=>typeof live!=='undefined'&&live.rev&&!live.loadingKey);
  await p.evaluate(()=>{delete __FS.employee_shifts_gieogieo.b;delete __FS.expenses_gieogieo.p1;__FS.stores_gieogieo.gg02={name:'Hai',active:true};
   __FS.employees_gieogieo.cung={fullName:'Cứng',pin:'9999',payType:'fixed',fixedMonthlySalary:6000000,active:true,workStores:['gieo'],homeStore:'gg01'};backend.invalidateRevenue();backend.invalidateEmployees()});
  await ham(x);check(!errors.length,width+': không lỗi trang '+errors.join('|'));await p.close();
 };
 const viec=[];
 for(const w of [1366,390])viec.push(trang(w,async({p,thang,so,toast,luong,dong,anh})=>{
  // 1 + 2: ô Duyệt
  await thang();await p.evaluate(()=>{state.thangTab='nhansu';render()});
  let o=luong('Lan');await o.fill('90000');await o.blur();await toast('Đã lưu lương duyệt');
  await o.fill('');await o.blur();await toast('Đã bỏ duyệt');
  check(await o.inputValue()==='95.000'&&await p.evaluate(()=>__FS.payroll_month_adjustments_gieogieo['lan_'+__M].finalPay===null&&tgData().staff.find(x=>x.id==='lan').final===null),w+': xoá trống ô Duyệt → về số đề xuất, không ghi 0đ');
  await p.evaluate(()=>{backend._g=backend.writeGieoFinalPay;backend.writeGieoFinalPay=()=>Promise.reject(Object.assign(new Error('x'),{code:'permission-denied'}))});
  await o.fill('123456');await o.blur();await toast('Không có quyền');check(await o.inputValue()==='95.000',w+': lưu hỏng → ô trở lại số cũ');
  await p.evaluate(()=>{backend.writeGieoFinalPay=backend._g;tgData().staff.find(x=>x.id==='lan').suggest=-45000;render()});
  o=luong('Lan');check(await o.inputValue()==='−45.000',w+': đề xuất âm hiện dấu trừ');
  await o.press('End');await o.pressSequentially('0');await o.blur();await toast('không được âm');
  check(await o.inputValue()==='−45.000'&&await p.evaluate(()=>__FS.payroll_month_adjustments_gieogieo['lan_'+__M].finalPay===null),w+': không duyệt được số âm, không đổi thành số dương');
  // 6: thưởng phạt
  await thang();const tp=p.locator('button[onclick*="tgThuongPhat"]').filter({visible:true});
  await p.locator('button[onclick="tgThuongPhat(\'lan\')"]').filter({visible:true}).click();
  await p.fill('#dialog [name=so]','50000');await p.fill('#dialog [name=lydo]','Lễ <20/11>');await p.locator('#dialog [type=submit]').click();await toast('Đã thêm thưởng');
  await p.waitForFunction(()=>document.querySelector('#dialog').innerText.includes('Lễ <20/11>'));await anh('thuong_phat');
  await p.locator('#dialog label',{hasText:'Phạt'}).click();await p.fill('#dialog [name=so]','20000');await p.fill('#dialog [name=lydo]','Trễ');await p.locator('#dialog [type=submit]').click();await toast('Đã thêm phạt');
  let l=(await so()).staff.Lan;check(l.bonus===50000&&l.penalty===20000&&l.suggest===125000&&l.phieu.thuong[0].reason==='Lễ <20/11>'&&l.phieu.phat[0].amount===20000,w+': thêm thưởng + phạt → đề xuất và phiếu lương đổi theo');
  check(await p.evaluate(()=>JSON.stringify(__FS.payroll_month_adjustments_gieogieo['lan_'+__M].thuong)==='[{"amount":50000,"reason":"Lễ <20/11>"}]'),w+': lưu đúng dạng sổ cũ');
  await p.locator('#dialog button',{hasText:'Xoá'}).nth(1).click();await toast('Đã xoá');l=(await so()).staff.Lan;check(l.penalty===0&&l.suggest===145000,w+': xoá phạt');
  await p.evaluate(()=>closeDialog());await thang();check((await so()).staff.Lan.suggest===145000&&(await tp.first().innerText()).length>0,w+': tính lại cả tháng ra cùng số');await anh('nhan_su');
  await p.evaluate(()=>{__FS.book_closings_gieogieo={[__M]:{monthKey:__M}}});
  check(await p.evaluate(()=>backend.writeGieoThuongPhat('gg01',__M,'lan','thuong',{them:{amount:1,reason:'x'}}).then(()=>false,e=>/đã chốt/.test(e.message))),w+': tháng đã chốt thì không thêm được');
  await p.evaluate(()=>{__FS.book_closings_gieogieo={}});
 }));
 viec.push(trang(1366,async({p,thang,so,toast,dong,mo,xong,anh})=>{
  // 3: lương cố định theo ngày
  await thang();check((await so()).staff['Cứng'].cost===6000000,'lương cố định cả tháng khi còn làm');
  await mo('nv');await p.evaluate(()=>employeeStatus(employees.find(e=>e.rawId==='cung').id));await p.locator('#dialog [value=resigned]').check();await p.locator('#dialog [type=submit]').click();await dong();await thang();
  let d=await so();check(d.staff['Cứng']?.cost===6000000&&d.luong===6200000,'nghỉ hôm nay → tháng trước vẫn đủ lương, cả lãi lỗ');
  check(await p.evaluate(()=>{const e=__FS.employees_gieogieo.cung;return e.active===false&&e.resignedAt===currentDate()&&e.offHistory[0].from===currentDate()&&e.offHistory[0].to===null}),'ghi ngày bắt đầu nghỉ');
  await mo('luong');await p.evaluate(()=>{state.payrollMonth=__M;setStore('gg01');render()});await xong();check(await p.evaluate(()=>payrollRows.find(r=>r.e.name==='Cứng')?.fixed===6000000),'Bảng lương tháng trước vẫn có người đã nghỉ');
  await p.evaluate(()=>backend.writeEmployeeStatus('cung','resigned',__M+'-16'));await thang();d=await so();check(d.staff['Cứng'].cost===3000000&&d.luong===3200000,'nghỉ từ ngày 16 → tính 15 ngày');
  check(await p.evaluate(()=>!!__FS.pl_dirty_gieogieo._all.m[__M+'-16_']),'đổi ngày nghỉ về trước → đánh dấu tính lại lãi lỗ');
  await p.evaluate(()=>backend.writeEmployeeStatus('cung','active'));await thang();check((await so()).staff['Cứng'].cost===3000000,'đi làm lại → kỳ nghỉ cũ không bị tính lương');
  await p.evaluate(()=>{const e=__FS.employees_gieogieo.cung;e.offHistory=[];e.active=true});
  await mo('nv');await p.evaluate(()=>editEmployee());await p.selectOption('#empType','fixed');check(await p.inputValue('#empStart')===await p.evaluate(()=>currentDate()),'thêm người lương cố định: ngày bắt đầu mặc định hôm nay');
  await p.fill('#empName','Mới');await p.fill('#empPin','8888');await p.fill('#empSalary','7000000');if(!await p.locator('#dialog [value=gieo]').isChecked())await p.locator('#dialog [value=gieo]').check();for(const c of ['tc33','xofa'])await p.locator(`#dialog [name=stores][value=${c}]`).uncheck();await p.locator('#dialog [value=order]').check();await anh('nhan_vien_moi');await p.locator('#dialog [type=submit]').click();await dong();
  await thang();d=await so();check(!d.staff['Mới']&&d.luong===6200000,'người thêm hôm nay không bị tính lương tháng trước');
  await p.evaluate(()=>backend.writeEmployee('cung',{name:'Cứng',pin:'9999',stores:['gieo'],roles:['order'],type:'fixed',salary:6000000,homeStore:'gg02',startDate:'',effectiveFrom:currentDate()}));
  await thang();check((await so()).staff['Cứng'].cost===6000000&&await p.evaluate(()=>__FS.employees_gieogieo.cung.homeStore==='gg02'),'đổi quán chính hôm nay → tháng trước vẫn ở quán cũ');
  check(await p.evaluate(async()=>{const x=await backend.readGieoMonth('gg02',__M),t=currentDate().slice(0,7),y=await backend.readGieoMonth('gg02',t),z=await backend.readGieoMonth('gg01',t);return !x.staff.some(s=>s.name==='Cứng')&&x.sum.luong===0&&y.staff.find(s=>s.name==='Cứng').cost===Math.round(6000000/y.soNgayThang)&&(currentDate().slice(8)==='01'||z.staff.find(s=>s.name==='Cứng').cost>0)}),'quán mới chỉ tính từ ngày đổi');
  // 5: ca thiếu lịch của người đã nghỉ
  await p.evaluate(()=>{for(const k in __FS.work_schedules_gieogieo)if(k.startsWith('minh_'))delete __FS.work_schedules_gieogieo[k];return backend.writeEmployeeStatus('minh','resigned',currentDate())});await thang();
  const thieu=await p.evaluate(()=>tgData().viec.thieuLich.filter(x=>x.id==='minh').length);check(thieu>0,'người đã nghỉ còn ca thiếu lịch');
  for(let i=0;i<thieu;i++){await p.getByRole('button',{name:'Xếp lịch bù'}).first().click();await anh('lich_bu');await p.locator('#dialog [type=submit]').click();await dong();await p.waitForFunction(k=>tgData()?.viec.thieuLich.filter(x=>x.id==='minh').length===k,thieu-i-1)}
  check(await p.evaluate(()=>tgData().staff.find(x=>x.id==='minh').cost>0),'xếp lịch bù tại chỗ → tính được lương');
  check(await p.evaluate(()=>backend.writeGieoScheduleBu('gg01','minh',__M+'-20',{start:'08:00',end:'12:00'}).then(()=>false,e=>/không có chấm công/.test(e.message))),'ngày không có chấm công thì không xếp bù');
  // 4: ngừng khấu hao từ hôm nay
  check((await so()).kh===1000000,'khấu hao tháng trước khi còn dùng');
  await mo('taisan');await p.evaluate(()=>editAsset('x','gg01'));await p.locator('#dialog [name=active]').uncheck();check(await p.locator('#asStop').isVisible()&&await p.inputValue('#asStop')===await p.evaluate(()=>currentDate()),'bỏ tích → hỏi ngày ngừng, mặc định hôm nay');await anh('tai_san');
  await p.locator('#dialog [type=submit]').click();await dong();check((await p.locator('#view').innerText()).includes('Đã ngừng từ'),'danh sách ghi ngày ngừng');await thang();d=await so();check(d.kh===1000000&&d.von.tong===36000000,'ngừng hôm nay → khấu hao và vốn tháng trước giữ nguyên');
  await p.evaluate(()=>backend.writeAsset('x',{store:'gg01',name:'Máy',purchaseCost:36000000,usefulLifeMonths:36,purchaseDate:__M+'-01',active:false,stoppedAt:__M+'-16'}));await thang();check((await so()).kh===500000,'ngừng từ ngày 16 → khấu hao nửa tháng');
  check(await p.evaluate(()=>{const a={purchaseDate:'2026-10-01',purchaseCost:3000000,usefulLifeMonths:3,active:false,store:'tc33'};return !backend.assetLive(a,'tc33','2026-10-05')&&backend.assetMonthly([a],'tc33','2026-10-05')===0}),'tài sản ngừng không ghi ngày (TC33 / XOFA, bản cũ) → như trước');
  // 9: vốn ban đầu
  await p.evaluate(()=>backend.writeGieoCapital('gg01',{initialInvestment:200000000,cashReserve:0,recoveryStartDate:__M+'-01'}));await thang();check((await so()).von.tong===200000000&&(await p.evaluate(()=>{state.thangTab='ketoan';render();return document.querySelector('#view').innerText})).includes('200.000.000'),'vốn đầu tư ban đầu đã nhập được dùng');
  await mo('hoavon');await p.evaluate(()=>ggVonOpen('gg01'));await p.waitForFunction(()=>/đang đo trên vốn đầu tư ban đầu/.test(document.querySelector('#dialog').innerText));check(true,'hộp vốn nói rõ đang đo trên số nào');
  // 11
  check(await p.evaluate(()=>[expEndOf('2026-01-31',1),expEndOf('2026-11-30',3),expEndOf('2026-08-31',6),expEndOf('2026-11-01',3),expEndOf('2026-03-31',1),expEndOf('2026-01-15',12)].join())==='2026-02-28,2027-02-28,2027-02-28,2027-01-31,2026-04-30,2027-01-14','kỳ bắt đầu cuối tháng không lố sang tháng sau');
 }));
 for(const w of [1366,390])viec.push(trang(w,async({p,toast,dong,mo,xong,anh})=>{
  // 8: khoản cũ chưa ghi ngày trả
  await p.evaluate(()=>{const n=currentDate();__FS.expenses_gieogieo={cu:{periodType:'onetime',date:n.slice(0,8)+'01',category:'Đá cây',amount:90000,paymentMethodLabel:'Tiền mặt',baseType:'cash'}}});
  await mo('chiphi','gieo');await p.evaluate(()=>editExpense('gg01','cu'));check(!await p.locator('[name=unpaid]').isChecked()&&await p.inputValue('#expPaid')==='',w+': khoản cũ không bị tích sẵn «Chưa trả»');await anh('khoan_cu');
  await p.fill('#expNote','sửa ghi chú');await p.locator('#dialog [type=submit]').click();await dong();await xong();
  check(await p.evaluate(()=>{const e=__FS.expenses_gieogieo.cu;return e.note==='sửa ghi chú'&&!('paidDate'in e)&&!('amountKind'in e)&&!('paidAt'in e)})&&!(await p.locator('#view').innerText()).includes('Chưa trả'),w+': sửa ghi chú → vẫn «Đã trả»');
  await p.evaluate(()=>editExpense('gg01','cu'));await p.locator('#dialog label',{hasText:'Chưa trả tiền'}).click();await p.locator('#dialog [type=submit]').click();await dong();await xong();check(await p.evaluate(()=>__FS.expenses_gieogieo.cu.paidDate===null),w+': tự tích «Chưa trả» thì vẫn ghi được');
  // 7: TC33 thiếu lịch
  await p.evaluate(()=>{const n=currentDate().slice(0,8)+'01';__FS.employee_shifts_tc33={q:{employeeId:'minh',employeeName:'Minh',businessDate:n,checkedInAt:n+'T01:00:00.000Z',checkedOutAt:n+'T05:00:00.000Z'}};__FS.work_schedules_tc33={}});
  await mo('luong','gg01');check(!(await p.locator('#view').innerText()).includes('Chưa tải được')&&await p.locator('.payroll-table,.payroll-cards').count()>0&&!(await p.locator('#view').innerText()).includes('chưa có lịch'),w+': TC33 thiếu lịch → bảng lương Gieo vẫn mở');
  await p.evaluate(()=>setStore('all'));check(/1 ca chưa có lịch nên chưa tính lương: The cafe 33 · Minh/.test((await p.locator('#view').innerText()).replace(/\s+/g,' ')),w+': «Tất cả» vẫn mở và báo đúng quán thiếu');
  await p.evaluate(()=>setStore('tc33'));check(/Chưa đủ cơ sở chốt lương The cafe 33/.test(await p.locator('#view').innerText())&&await p.locator('.payroll-table').count()===0,w+': xem TC33 → vẫn chặn, không hiện số thiếu');await anh('luong_tc33');
  // 10: số gõ dở
  await p.evaluate(()=>{const Y=addDays(currentDate(),-1);window.__Y=Y;for(const c of ['daily_closings_gieogieo','daily_closings_gieogieo__gg02'])__FS[c]={[Y]:{status:'closed',closedAt:Y+'T15:00:00Z',handedOverAmount:300000}};state.cashDate=Y;CASH_AUTO_DONE=true;state.store='all'});
  await mo('tienmat');await p.fill('#cash-gg02','290000');await p.fill('#cash-gg01','300000');await p.locator('.cash-form',{has:p.locator('#cash-gg01')}).locator('[type=submit]').click();await toast('Đã ghi thực nhận');await xong();
  check(await p.inputValue('#cash-gg02')==='290,000'&&/Thiếu 10.000/.test(await p.locator('#cashv-gg02').innerText())&&await p.locator('#cash-gg01').count()===0,w+': xác nhận quán này không xoá số đang gõ ở quán kia');
  await mo('target');await mo('tienmat');check(await p.inputValue('#cash-gg02')==='',w+': sang màn khác rồi quay lại thì ô sạch');
  await mo('target');await p.fill('#goal-tc33','90000000');await p.evaluate(()=>ggKpiOpen());await p.waitForSelector('#kpi-aov');await p.locator('#dialog [type=submit]').click();await dong();await xong();check(await p.inputValue('#goal-tc33')==='90,000,000',w+': lưu chỉ tiêu Gieo không xoá mục tiêu TC33 đang gõ');
  await p.locator('.form-panel [type=submit]').click();await toast('Đã lưu mục tiêu');await xong();check(await p.evaluate(()=>goDo.so.size===0),w+': lưu xong thì thôi giữ');
  // 12: bill chưa rõ loại + chờ xử lý
  await p.evaluate(()=>{__FS.daily_closings_gieogieo__gg02[__Y].postCloseBills={b1:{cash:50000,bank:0,billCode:'HD01'},b2:{cash:20000,billCode:'HD02'}}});await mo('tienmat');await p.evaluate(()=>loadCurrent(true));await xong();
  const wd=p.locator('.cash-widget',{has:p.locator('#cash-gg02')});check(/HD01/.test(await wd.innerText())&&await wd.locator('[type=submit]').isDisabled(),w+': bill chưa rõ loại hiện ngay ở Tiền mặt');await wd.scrollIntoViewIfNeeded();await anh('bill_chua_loai');
  await wd.locator('.cost-pend-row',{hasText:'HD01'}).getByRole('button',{name:'Thu sau kết ca'}).click();await toast('Đã cộng');await xong();await wd.getByRole('button',{name:'Đã đếm trong két'}).click();await toast('nằm trong số đếm');await xong();
  check(/350.000/.test(await wd.innerText())&&!await wd.locator('[type=submit]').isDisabled(),w+': chọn loại xong → tiền phải nhận đúng, xác nhận được');
  await p.evaluate(()=>{const o={};for(let i=0;i<120;i++)o['a'+i]={type:'x',title:'Cảnh báo '+i,status:'new',createdAt:new Date(Date.now()-(120-i)*3600e3).toISOString()};__FS.alerts_gieogieo=o});await mo('duyet');
  check((await p.locator('.cost-pend-row b',{hasText:'Cảnh báo'}).first().innerText()).startsWith('Cảnh báo 119')&&/Còn cảnh báo cũ hơn/.test(await p.locator('#view').innerText()),w+': cảnh báo mới nhất đứng đầu, nói rõ khi chưa hiện hết');
  const cu=[];for(const v of ['rev','target','hoavon','chiphi','duyet','tienmat','thangket'])for(const st of ['all','gg01']){await p.evaluate(([v,st])=>{navigate(v);setStore(st)},[v,st]);await p.waitForFunction(()=>!live.loadingKey);if(/(mở|ở|của) Quản lý Gieo/.test((await p.locator('#view').innerText()).replace(/Nhập ở Quản lý Gieo/g,'')))cu.push(v+' '+st)}
  check(!cu.length,w+': không còn chỉ sang app cũ '+cu.join());
 }));
 try{await Promise.all(viec);console.log('ALL PASS ('+n+' kiểm)')}finally{await b.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)});
