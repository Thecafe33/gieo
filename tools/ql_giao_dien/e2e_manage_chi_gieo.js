// manage.html — tab Chi phí: nhập / sửa / xoá khoản chi quán Gieo và ghi tiền trả nhà cung cấp theo đơn đặt hàng
// (Posgieo 2.0/QUYET_DINH_QUANLY.md mục 10, 14b). Chromium thật + Firebase trong bộ nhớ, chặn mạng ngoài. Không chạm dữ liệu thật.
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
(function(){const t=new Date(),k=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
 const y=new Date(t.getFullYear(),t.getMonth(),Math.max(1,t.getDate()-1),12);
 __FS.expense_categories_gieogieo={c1:{label:'Gas',active:true},c2:{label:'Đá cây',active:true},c3:{label:'Danh mục tắt',active:false}};
 __FS.payment_methods_gieogieo={tm:{label:'Tiền mặt',baseType:'cash',active:true},ck:{label:'Chuyển khoản',baseType:'bank',active:true}};
 __FS.expenses_gieogieo={cu:{periodType:'onetime',date:k(y),category:'Gas',amount:90000},
  posr:{periodType:'onetime',date:k(y),category:'Danh mục tắt',amount:35000,note:'2 bao <b>đá</b>',staff:'Minh',baseType:'cash',paymentMethodLabel:'Tiền mặt',status:'approved',source:'pos',createdAt:y.toISOString()}};
 __FS.purchase_orders_gieogieo={po1:{storeId:'gg01',supplier:'Đại lý <i>Sữa</i>',status:'received',createdAt:y.toISOString(),lines:[{itemId:'milk',name:'Sữa tươi',orderUnitName:'thùng',qtyExpectedOrder:3}]},
  huy:{storeId:'gg01',supplier:'Đơn đã huỷ',status:'cancelled',createdAt:y.toISOString(),lines:[]}};
 window.__Y=k(y);window.__T=k(t);})();`;
const server=require('http').createServer((req,res)=>{const f=path.resolve(ROOT,'.'+new URL(req.url,'http://localhost').pathname);if(!f.startsWith(ROOT+path.sep)||!fs.existsSync(f)){res.writeHead(404);return res.end()}res.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':'text/html; charset=utf-8');res.end(fs.readFileSync(f))});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({executablePath:['/usr/bin/chromium','/opt/pw-browsers/chromium'].find(p=>fs.existsSync(p)),args:['--no-sandbox']});
 let n=0;const check=(v,m)=>{assert.ok(v,m);n++;console.log('ok '+m)};
 try{for(const width of [1366,390]){
  const p=await b.newPage({viewport:{width,height:900},timezoneId:'Asia/Ho_Chi_Minh'}),errors=[];p.on('pageerror',e=>errors.push(e.message));
  p.on('dialog',d=>d.type()==='prompt'?d.accept('Trùng hoá đơn'):d.accept());
  await p.route('**/*',r=>{const u=r.request().url();if(u.includes('firebase-app-compat'))return r.fulfill({contentType:'application/javascript',body:mock});if(u.includes('firebasejs'))return r.fulfill({contentType:'application/javascript',body:''});if(u.startsWith(base+'/'))return r.continue();return r.abort()});
  await p.goto(base+'/manage.html');await p.waitForFunction(()=>typeof live!=='undefined'&&live.rev&&!live.loadingKey);
  const cho=()=>p.waitForFunction(()=>!live.loadingKey&&live.ready.chiphi===loadKey()&&!document.querySelector('#dialog').open);
  await p.evaluate(()=>navigate('chiphi'));await cho();
  const panel=p.locator('.cost-store',{hasText:'Gieo GG01'}),chi=panel.locator('.gg-chi');await chi.waitFor();
  const rows=()=>width>700?chi.locator('tbody tr'):chi.locator('.cost-card');
  let t=await chi.innerText();
  check(await rows().count()===2&&t.includes('Gas')&&t.includes('POS')&&t.includes('2 bao <b>đá</b>')&&t.includes('Đã trả')&&!t.includes('Chưa trả'),width+': liệt kê khoản chi Gieo, chữ được escape, bản ghi cũ coi là đã trả');
  check(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+': không cuộn ngang');
  // Không còn app quản lý cũ: tab Chi phí tự tính ngày Gieo chưa có số, không bảo mở app khác.
  // GG02 đủ dữ liệu → có số; GG01 có người thiếu lịch → nói rõ lý do.
  await p.waitForFunction(()=>!live.plBusy&&Object.keys(__FS.pl_days_gieogieo__gg02||{}).length>0,null,{timeout:20000});await p.waitForTimeout(100);
  check(await p.evaluate(()=>/Thiếu lịch làm/.test($('#view').innerText)&&/Cần bổ sung lịch/.test($('#view').innerText)),width+': quán thiếu lịch ghi rõ lý do');
  check(await p.evaluate(()=>!$('#view').innerText.includes('mở Quản lý Gieo để cập nhật')&&!$('#view').innerText.includes('Mở Quản lý Gieo để cập nhật')),width+': tự tính số Gieo trong tab Chi phí');
  if(process.env.SCREENSHOT_DIR)await p.screenshot({path:path.join(process.env.SCREENSHOT_DIR,'chi_gieo_'+width+'.png'),fullPage:true});
  // Thêm khoản ngày cũ, trả bằng tiền mặt.
  await chi.getByRole('button',{name:'Thêm chi'}).click();
  check(await p.evaluate(()=>$('#expStore').value==='gg01'&&!$('#expMethodBox').hidden&&[...$('#expCat').options].map(o=>o.value).join('|')==='|Đá cây|Gas'),width+': form Gieo dùng danh mục đang bật của Gieo, có hình thức trả');
  await p.selectOption('#expStore','tc33');
  check(await p.evaluate(()=>$('#expMethodBox').hidden&&!!$('#expCat').querySelector('optgroup')),width+': đổi sang TC33 thì về danh mục TC33, ẩn hình thức trả');
  await p.selectOption('#expStore','gg01');await p.selectOption('#expCat','Đá cây');await p.fill('#expAmt','42000');await p.fill('#expDate',await p.evaluate(()=>__Y));
  await p.selectOption('#expMethod','tm');await p.fill('#expNote','mua thêm');await p.getByRole('button',{name:'Lưu'}).click();await cho();
  const moi=await p.evaluate(()=>Object.entries(__FS.expenses_gieogieo).find(([,x])=>x.note==='mua thêm'));
  check(moi&&moi[1].category==='Đá cây'&&moi[1].amount===42000&&moi[1].periodType==='onetime'&&moi[1].date===await p.evaluate(()=>__Y)&&moi[1].status==='approved'&&moi[1].source==='management'&&moi[1].amountKind==='actual'&&moi[1].baseType==='cash'&&moi[1].paymentMethodId==='tm'&&moi[1].paidDate&&!('costType' in moi[1])&&!('startDate' in moi[1]),width+': ghi đúng dạng quanlygieo '+JSON.stringify(moi));
  check(await p.evaluate(()=>__Y===__T||!!__FS.pl_dirty_gieogieo?.gg01?.m?.[__Y+'_'+__Y]),width+': khoản ngày cũ đánh dấu tính lại lãi/lỗ');
  // [Review 7 · A] khoản ngày cũ trả hôm nay: ghi giờ tiền rời két để quầy chia đúng ca; chọn giờ khác thì theo giờ đó.
  const chiMoi=()=>p.evaluate(()=>Object.values(__FS.expenses_gieogieo).find(x=>x.note==='mua thêm'));
  check(await p.evaluate(()=>{const x=Object.values(__FS.expenses_gieogieo).find(x=>x.note==='mua thêm');return x.paidDate===__T&&Math.abs(Date.now()-Date.parse(x.paidAt))<60000}),width+': trả hôm nay ghi giờ lấy tiền = lúc lưu');
  await p.evaluate(()=>editExpense('gg01',Object.entries(__FS.expenses_gieogieo).find(([,x])=>x.note==='mua thêm')[0]));
  check(await p.evaluate(()=>!$('#expTimeBox').hidden&&/^\d\d:\d\d$/.test($('#expPaidTime').value)),width+': form hiện giờ lấy tiền đã ghi');
  await p.fill('#expPaidTime','09:15');await p.getByRole('button',{name:'Lưu',exact:true}).click();await cho();
  check((await chiMoi()).paidAt===new Date((await chiMoi()).paidDate+'T09:15:00+07:00').toISOString(),width+': sửa giờ lấy tiền');
  check(await rows().count()===3,width+': danh sách cập nhật');
  // Sửa khoản POS có danh mục đã tắt: giữ danh mục và hình thức trả.
  await rows().filter({hasText:'Danh mục tắt'}).getByRole('button',{name:'Sửa'}).click();
  check(await p.evaluate(()=>$('#expCat').value==='Danh mục tắt'&&$('#expMethod').value==='keep'&&$('#expStore').disabled),width+': mở sửa giữ danh mục cũ, giữ hình thức trả');
  await p.fill('#expAmt','36000');await p.getByRole('button',{name:'Lưu'}).click();await cho();
  check(await p.evaluate(()=>{const x=__FS.expenses_gieogieo.posr;return x.amount===36000&&x.baseType==='cash'&&x.source==='pos'&&x.staff==='Minh'&&!!x.editedAt}),width+': sửa chỉ đổi số tiền, không mất trường cũ');
  // Trả nhà cung cấp.
  await chi.getByRole('button',{name:'Trả nhà cung cấp'}).click();await p.locator('#dialog .cost-pend-row').first().waitFor();
  t=await p.locator('#dialog').innerText();
  check(t.includes('Đại lý <i>Sữa</i>')&&t.includes('Sữa tươi × 3 thùng')&&t.includes('chưa ghi trả')&&!t.includes('Đơn đã huỷ'),width+': đơn đặt hàng, bỏ đơn huỷ, chữ escape');
  await p.getByRole('button',{name:'Ghi tiền trả'}).click();await p.fill('#ggPoAmt','500000');await p.selectOption('#ggPoBase','cash');await p.fill('#ggPoNote','đợt 1');
  await p.evaluate(()=>{const f=document.querySelector('#dialog form');f.requestSubmit();f.requestSubmit()});await cho();
  const pay=()=>p.evaluate(()=>Object.entries(__FS.expenses_gieogieo).filter(([,x])=>x.purchaseOrderId==='po1'));
  let tra=await pay();
  check(tra.length===1&&/^po_pay_/.test(tra[0][0])&&tra[0][1].amount===500000&&tra[0][1].accountingTreatment==='inventory_purchase'&&tra[0][1].source==='po_payment'&&tra[0][1].baseType==='cash'&&tra[0][1].category==='Thanh toán nguyên liệu',width+': bấm hai lần chỉ ghi một khoản, đúng dạng '+JSON.stringify(tra));
  check(await rows().filter({hasText:'Trả NCC'}).count()===1&&await rows().filter({hasText:'Trả NCC'}).getByRole('button',{name:'Sửa'}).count()===0,width+': khoản trả NCC chỉ xoá, không sửa');
  // Ghi lại cùng số, cùng ngày → phải hỏi.
  let hoi=0;p.removeAllListeners('dialog');p.on('dialog',d=>{hoi++;d.dismiss()});
  await chi.getByRole('button',{name:'Trả nhà cung cấp'}).click();await p.locator('#dialog .cost-pend-row').first().waitFor();
  check((await p.locator('#dialog').innerText()).includes('đã trả 500,000 ₫ (1 lần)')||(await p.locator('#dialog').innerText()).includes('(1 lần)'),width+': thấy số đã trả');
  await p.getByRole('button',{name:'Ghi tiền trả'}).click();await p.fill('#ggPoAmt','500000');await p.getByRole('button',{name:'Ghi nhận đã trả'}).click();await p.waitForTimeout(300);
  check(hoi===1&&(await pay()).length===1,width+': ghi trùng số + ngày thì hỏi lại; không đồng ý thì không ghi');
  await p.evaluate(()=>closeDialog());
  // Xoá.
  p.removeAllListeners('dialog');p.on('dialog',d=>d.accept());
  await rows().filter({hasText:'Gas'}).getByRole('button',{name:'Xoá'}).click();
  await p.waitForFunction(()=>!__FS.expenses_gieogieo.cu);await cho();
  check(await rows().filter({hasText:'Gas'}).count()===0,width+': xoá khoản chi');
  // [Két] Sửa khoản đã trả mà không đổi ngày / giờ trả → giờ tiền rời két giữ nguyên, quầy không trừ lại vào ca đang giữ két.
  const sua=await p.evaluate(async()=>{
   const truoc=new Date(Date.now()-3*3600000).toISOString(),ngay=__T,gio=new Date(Date.parse(ngay+'T00:00:40+07:00')).toISOString(),hhmm='00:00';
   __FS.expenses_gieogieo.posnay={periodType:'onetime',date:ngay,category:'Gas',amount:20000,staff:'Minh',baseType:'cash',paymentMethodLabel:'Tiền mặt',status:'approved',source:'pos',createdAt:truoc};
   __FS.expenses_gieogieo.qlnay={periodType:'onetime',date:ngay,paidDate:ngay,paidAt:gio,category:'Gas',amount:30000,amountKind:'actual',baseType:'cash',paymentMethodLabel:'Tiền mặt',status:'approved',source:'management',createdAt:gio};
   const v={category:'Gas',amount:20000,periodType:'onetime',date:ngay,paidDate:ngay,estimate:false,unpaid:false,note:'thêm ghi chú',method:'keep',paidTime:''};
   await backend.writeExpense('gg01','posnay',v);
   await backend.writeExpense('gg01','qlnay',{...v,amount:30000,paidTime:hhmm});
   const x=__FS.expenses_gieogieo;return{pos:x.posnay.paidAt,ql:x.qlnay.paidAt,gio,note:x.posnay.note}});
  check(sua.note==='thêm ghi chú'&&sua.pos===undefined,width+': sửa ghi chú khoản quầy ghi hôm nay không dời giờ rời két ('+sua.pos+')');
  check(sua.ql===sua.gio,width+': lưu lại giờ đang hiện không cắt mất giây ('+sua.ql+')');
  check(errors.length===0,width+': không lỗi JS '+errors.join(' | '));
  await p.close();
 }}finally{await b.close();server.close()}
 console.log(n+' đạt');
})().catch(e=>{console.error(e.message);process.exit(1)});
