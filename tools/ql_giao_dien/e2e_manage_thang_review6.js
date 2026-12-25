// manage.html — ca 03 của REVIEW_NOI_ENGINE3_V34_LAN_6: trừ hao hụt theo hồ sơ phân bổ; chưa phân bổ xong thì chưa trừ ai.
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
 __FS.stores_gieogieo={gg01:{name:'Gieo Nguyễn Trãi',active:true},gg02:{name:'Điểm 2',active:true}};
 __FS.employees_gieogieo={minh:{fullName:'Minh',pin:'1',payType:'hourly_part',hourlyRate:20000,active:true,workStores:['gieo']},chi:{fullName:'Chi',pin:'2',payType:'hourly_part',hourlyRate:20000,active:true,workStores:['gieo']}};
 __FS.employee_shifts_gieogieo={a:{employeeId:'minh',employeeName:'Minh',businessDate:D(3),checkedInAt:at(D(3),'07','00'),checkedOutAt:at(D(3),'15','00')},
  c:{employeeId:'chi',employeeName:'Chi',businessDate:D(3),checkedInAt:at(D(3),'14','55'),checkedOutAt:at(D(3),'21','00')}};
 const ca=(e,vao,ra)=>({employeeId:e,date:D(3),startTime:vao,endTime:ra,isOff:false});
 __FS.work_schedules_gieogieo={['minh_'+D(3)]:ca('minh','07:00','15:00'),['chi_'+D(3)]:ca('chi','14:55','21:00')};
 __FS.inventory_items_gieogieo={tra:{name:'Trà',unit:'g',costPerUnit:100}};
 const can=(them)=>({type:'WASTE',wasteKind:'shift_weigh',engine2Owner:true,businessDate:D(3),createdAt:at(D(3),'21','00'),itemId:'tra',staffEmployeeId:'chi',...them});
 __FS.stock_transactions_gieogieo={w1:can({qty:-2,shiftWeighOp:'e2sw_1'}),w2:can({qty:-3,shiftWeighOp:'e2sw_2'})};
 const chia=[{employeeId:'minh',employeeName:'Minh',qty:1,value:100},{employeeId:'chi',employeeName:'Chi',qty:1,value:100}];
 __FS['duty_digests_gieogieo/_engine2/cases']={k1:{sourceId:'w1',status:'decided',mode:'active',revision:1,quantity:2,amount:200,allocations:chia}};
 window.__ORD={};
})();`;
mock=mock.replace('delete(){ delete FS[key][id];','onSnapshot(cb){ const fire=()=>setTimeout(()=>{const d=(FS[key]||{})[id];cb({exists:!!d,id,data:()=>d?JSON.parse(JSON.stringify(d)):undefined})},5); const l={coll:key,fire}; listeners.push(l); fire(); return ()=>{const i=listeners.indexOf(l);if(i>=0)listeners.splice(i,1)} }, delete(){ delete FS[key][id];');
// Đường đọc bill có thể «đứt mạng»
mock+=`;(function(){const g=firebase.database;const moi=function(){const d=g(),ref=d.ref;d.ref=p=>{const r=ref(p);if(String(p).startsWith('orders_gieogieo')){const o=r.once;r.once=(...a)=>window.__loiBill?Promise.reject(new Error('mất mạng')):o(...a)}return r};return d};Object.assign(moi,g);firebase.database=moi})();`;
const server=require('http').createServer((req,res)=>{const f=path.resolve(ROOT,'.'+new URL(req.url,'http://localhost').pathname);if(!f.startsWith(ROOT+path.sep)||!fs.existsSync(f)){res.writeHead(404);return res.end()}res.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':'text/html; charset=utf-8');res.end(fs.readFileSync(f))});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({executablePath:['/usr/bin/chromium','/opt/pw-browsers/chromium'].find(p=>fs.existsSync(p)),args:['--no-sandbox']});
 let n=0;const check=(v,m)=>{assert.ok(v,m);n++;console.log('ok '+m)};
 try{
  const p=await b.newPage({viewport:{width:1366,height:900},timezoneId:'Asia/Ho_Chi_Minh'}),errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log('PAGEERR '+e.message)});
  await p.route('**/*',r=>{const u=r.request().url();if(u.includes('firebase-app-compat'))return r.fulfill({contentType:'application/javascript',body:mock});if(u.includes('firebasejs'))return r.fulfill({contentType:'application/javascript',body:''});if(u.startsWith(base))return r.continue();return r.abort()});
  const xong=()=>p.waitForFunction(()=>!live.loadingKey&&live.ready[state.view]===loadKey());
  const tinh=async()=>{await p.waitForFunction(()=>{const s=tgCache.get(tgKey(state.store));return s&&!s.loading});await p.waitForFunction(()=>document.querySelector('.tk-stats'))};
  await p.goto(base+'/manage.html');await p.waitForFunction(()=>typeof live!=='undefined'&&live.rev&&!live.loadingKey);
  await p.evaluate(()=>{navigate('thangket');setStore('gg01');state.closeMonth=__M;render()});await xong();await tinh();
  const so=()=>p.evaluate(()=>{const d=tgData();return{tru:Object.fromEntries(d.staff.map(x=>[x.id,x.haoHut.tongTru])),cho:d.choPhanBo.map(e=>[e.id,e.value])}});
  let r=await so();
  check(r.tru.minh===100&&r.tru.chi===100,'03: lần thiếu đã phân bổ trừ đúng 100đ mỗi người, không dồn 200đ cho người cân '+JSON.stringify(r));
  check(JSON.stringify(r.cho)==='[["w2",300]]','03: lần chưa phân bổ: chưa trừ ai, ghi đang xử lý '+JSON.stringify(r));
  // Review 7 · H: còn khoản chờ chia thì không cho chốt tháng.
  const chot=()=>p.evaluate(async()=>{const d=tgData(),nut=[...document.querySelectorAll('#view button')].find(x=>x.textContent.includes('Chốt tháng'));let loi='';try{await backend.closeGieoMonth('gg01',__M)}catch(e){loi=e.message}return{n:tgBlocks(d),khoa:!!nut?.disabled,loi,chu:document.querySelector('#view').innerText,daChot:!!(__FS.book_closings_gieogieo||{})[__M]}});
  let c=await chot();
  check(c.khoa&&/việc chặn chốt/.test(c.loi)&&!c.daChot,'H: còn chờ chia thì nút Chốt khoá và hàm chốt từ chối '+JSON.stringify([c.n,c.khoa,c.loi]));
  check(/Hao hụt chờ chia · Trà/.test(c.chu)&&/Gán người chịu/.test(c.chu)&&!/Quản lý Gieo/.test(await p.locator('#view .cost-pending').innerText()),'H: nêu đúng khoản đang chờ, gỡ ngay tại đây');
  // Gán tay ngay trong manage.
  const nhan=async()=>{await p.waitForFunction(()=>!document.querySelector('#dialog').open);await tinh();return so()};
  await p.getByRole('button',{name:'Gán người chịu'}).click();
  const ds=await p.locator('#dialog select[name=ai] option').allInnerTexts();
  check(ds.length===3&&ds.slice(1).every(x=>/có ca hôm đó/.test(x))&&(await p.locator('#dialog').innerText()).includes('300đ'),'H: hộp gán có người, giá trị, đánh dấu người có ca '+JSON.stringify(ds));
  await p.selectOption('#dialog select[name=ai]','chi');await p.fill('#dialog input[name=lydo]','để quên ngoài tủ');
  await p.locator('#dialog button[type=submit]').click();r=await nhan();
  check(!r.cho.length&&r.tru.chi===400&&r.tru.minh===100&&(await p.evaluate(()=>tgBlocks(tgData())))===0,'H: gán xong thì tính vào người đó và hết chặn '+JSON.stringify(r));
  check(await p.evaluate(()=>{const x=__FS.stock_transactions_gieogieo.w2;return x.qty===-3&&x.responsibility.status==='assigned_by_manager'&&x.responsibility.employeeId==='chi'&&x.responsibility.note==='để quên ngoài tủ'&&x.staffEmployeeId==='chi'}),'H: chỉ ghi trách nhiệm lên dòng sổ, không đổi số lượng');
  // [Review 8 · 4] hai ca cùng người chồng giờ → chưa cho chốt, sửa xong thì hết chặn.
  await p.evaluate(()=>{const d=__M+'-03';__FS.employee_shifts_gieogieo.trung={employeeId:'minh',employeeName:'Minh',businessDate:d,checkedInAt:new Date(d+'T08:00:00+07:00').toISOString(),checkedOutAt:new Date(d+'T12:00:00+07:00').toISOString()};tgReload('gg01')});await p.waitForTimeout(200);await tinh();
  c=await chot();
  check(c.n===1&&c.khoa&&/việc chặn chốt/.test(c.loi)&&!c.daChot&&/Ca trùng giờ · Minh/.test(c.chu),'8-4: ca trùng giờ chặn chốt tháng '+JSON.stringify([c.n,c.khoa,c.loi]));
  await p.evaluate(()=>{delete __FS.employee_shifts_gieogieo.trung;tgReload('gg01')});await p.waitForTimeout(200);await tinh();
  check(await p.evaluate(()=>tgBlocks(tgData()))===0,'8-4: sửa xong ca trùng thì hết chặn');
  await p.evaluate(()=>{const d=__M+'-03';__FS.employee_shifts_gieogieo__gg02={x:{employeeId:'minh',employeeName:'Minh',businessDate:d,checkedInAt:new Date(d+'T13:00:00+07:00').toISOString(),checkedOutAt:new Date(d+'T14:00:00+07:00').toISOString()}};tgReload('gg01')});await p.waitForTimeout(200);await tinh();
  c=await chot();
  check(c.n===1&&!c.daChot&&/một ca ở Gieo GG02/.test(c.chu),'8-4: trùng giờ với ca ở quán Gieo khác cũng chặn '+JSON.stringify([c.n,c.loi]));
  await p.evaluate(()=>{delete __FS.employee_shifts_gieogieo__gg02;tgReload('gg01')});await p.waitForTimeout(200);await tinh();
  // Gán nhầm thì đổi người.
  await p.evaluate(()=>tgHaoHut('chi'));await p.getByRole('button',{name:'Đổi người'}).last().click();
  check(/chịu toàn bộ khoản này/.test(await p.locator('#dialog').innerText()),'H: đổi người nói rõ người được chọn chịu cả khoản');
  const nhanKhoan=await p.locator('#dialog').innerText();
  await p.selectOption('#dialog select[name=ai]','minh');await p.fill('#dialog input[name=lydo]','nhầm người');
  await p.locator('#dialog button[type=submit]').click();r=await nhan();
  check(r.tru.minh+r.tru.chi===500&&!r.cho.length,'H: đổi người không cộng đôi '+nhanKhoan.slice(0,80).replace(/\n/g,' ')+' '+JSON.stringify(r));
  await p.evaluate(()=>{const w=__FS.stock_transactions_gieogieo;for(const k of ['w1','w2']){delete w[k].responsibility;delete w[k].responsibilityHistory}tgReload('gg01')});await p.waitForTimeout(200);await tinh();
  await p.evaluate(()=>{state.tgTab='nhansu';render()});
  await p.evaluate(()=>{const n=[...document.querySelectorAll('#view button,#view [role=tab]')].find(x=>x.textContent.trim()==='Nhân sự');n&&n.click()});
  check(/đang xử lý phân bổ/.test(await p.locator('#view').innerText()),'03: màn Nhân sự báo khoản đang xử lý');
  await p.evaluate(()=>{__FS['duty_digests_gieogieo/_engine2/cases'].k2={sourceId:'w2',status:'decided',mode:'active',revision:1,quantity:3,amount:300,allocations:[{employeeId:'minh',qty:3,value:300}]};tgReload('gg01')});
  await p.waitForTimeout(200);await tinh();r=await so();
  check(r.tru.minh===400&&r.tru.chi===100&&!r.cho.length,'03: có kết quả thì đề xuất lương tính lại '+JSON.stringify(r));
  c=await chot();
  check(!/Hao hụt chờ chia/.test(c.chu)&&c.n===0&&!c.loi&&c.daChot,'H: chia xong thì chốt được '+JSON.stringify([c.n,c.loi,c.daChot]));
  await p.evaluate(()=>tgReload('gg01'));await p.waitForTimeout(200);await tinh();r=await so();
  check(r.tru.minh===400&&r.tru.chi===100,'03: tính lại lần nữa không cộng đôi '+JSON.stringify(r));
  check(errors.length===0,'không lỗi JS '+errors.join(' | '));await p.close();
  console.log('ALL PASS ('+n+' kiểm)')}finally{await b.close();server.close()}
})().catch(e=>{console.error(e.stack.slice(0,900));process.exit(1)});
