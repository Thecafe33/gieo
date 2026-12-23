// manage.html — Chỉ tiêu chủ và chỉ tiêu nhân viên của Gieo trong tab Mục tiêu
// (Posgieo 2.0/KE_HOACH_LAM_TIEP.md C5). Chromium thật + Firebase trong bộ nhớ, chặn mạng ngoài. Không chạm dữ liệu thật.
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
(function(){const vn=ms=>new Date(ms).toLocaleDateString('en-CA',{timeZone:'Asia/Ho_Chi_Minh'}),T=vn(Date.now()),Q=vn(Date.now()-86400000*90),M=T.slice(0,7);
 __FS.stores_gieogieo={gg01:{name:'Kênh 9',active:true},gg02:{name:'Điểm 2',active:true}};
 __FS.config_history_gieogieo={v1:{effectiveFrom:Q,targets:{aov:40000,billsPerDay:50,ipt:1.5,cogsPct:30,stockoutTargetPct:4},labor:{fulltimeCost:7000000,parttimeHourly:20000,parttimeCount:1,parttimeHoursPerPerson:100}}};
 __FS.staff_target_config_gieogieo={'2026-01':{mode:'weekday',weekday:{'1':1000000,'2':1000000,'3':1000000,'4':1000000,'5':1000000,'6':2000000,'0':2000000},monthTotal:0,offDays:['2026-01-01']}};
 window.__T=T;window.__Q=Q;window.__M=M;})();`;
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
  await p.evaluate(()=>navigate('target'));await cho('target');
  check(!(await p.locator('.target-explainer').innerText()).includes('chỉ đọc'),width+': mục Gieo không còn chỉ đọc');
  if(process.env.SCREENSHOT_DIR)await p.screenshot({path:path.join(process.env.SCREENSHOT_DIR,'muc_tieu_'+width+'.png'),fullPage:true});
  // Chỉ tiêu chủ.
  await p.getByRole('button',{name:'Đặt chỉ tiêu chủ'}).click();await p.locator('#kpiFrom').waitFor();
  check(await p.evaluate(()=>goalNumber($('#kpi-aov').value)===40000&&$('#kpi-billsPerDay').value==='50'&&$('#kpiTong').textContent.replace(/\D/g,'')==='2000000'&&$('#kpi-ipt').value==='1.5'),width+': điền sẵn phiên bản đang hiệu lực');
  if(process.env.SCREENSHOT_DIR)await p.screenshot({path:path.join(process.env.SCREENSHOT_DIR,'kpi_'+width+'.png')});
  await p.fill('#kpi-aov','45000');await p.fill('#kpi-billsPerDay','70');
  await p.getByRole('button',{name:'Lưu'}).last().click();await cho('target');
  let h=await p.evaluate(()=>Object.values(__FS.config_history_gieogieo).filter(x=>x.effectiveFrom===__T));
  check(h.length===1&&h[0].targets.aov===45000&&h[0].targets.billsPerDay===70&&h[0].targets.cogsPct===30&&h[0].targets.stockoutTargetPct===4&&h[0].labor.fulltimeCost===7000000,width+': thêm phiên bản mới, giữ các chỉ số khác '+JSON.stringify(h));
  check(await p.evaluate(()=>__FS.config_history_gieogieo.v1.targets.aov===40000&&!__FS.pl_dirty_gieogieo?._all),width+': bản cũ giữ nguyên; từ hôm nay thì không đánh dấu ngày cũ');
  check(await p.evaluate(()=>backend.gieoTargetForRange(live.cfg,__T,__T)===3150000),width+': mục tiêu ngày đổi ngay (45k × 70)');
  // Lưu lại cùng ngày → ghi đè, không sinh bản trùng.
  await p.evaluate(()=>ggKpiOpen());await p.locator('#kpiFrom').waitFor();await p.fill('#kpi-billsPerDay','80');await p.getByRole('button',{name:'Lưu'}).last().click();await cho('target');
  check(await p.evaluate(()=>{const l=Object.values(__FS.config_history_gieogieo).filter(x=>x.effectiveFrom===__T);return l.length===1&&l[0].targets.billsPerDay===80}),width+': cùng ngày thì ghi đè');
  // Ngày đã qua → hỏi, đánh dấu tính lại cho mọi quán.
  await p.evaluate(()=>ggKpiOpen());await p.locator('#kpiFrom').waitFor();await p.fill('#kpiFrom',await p.evaluate(()=>__Q));await p.locator('.kpi-more summary').click();await p.fill('#kpi-cogsPct','35');
  await p.getByRole('button',{name:'Lưu'}).last().click();await cho('target');
  check(await p.evaluate(()=>__FS.config_history_gieogieo.v1.targets.cogsPct===35&&!!__FS.pl_dirty_gieogieo?._all?.m?.[__Q+'_']),width+': sửa ngày đã qua thì tính lại lãi / lỗ từ ngày đó');
  // Chỉ tiêu nhân viên.
  await p.locator('.target-explainer .be-von button',{hasText:'GG01'}).click();await p.locator('#stThang').waitFor();
  check(await p.evaluate(()=>GG_ST.fromMonth==='2026-01'&&goalNumber($('#st-6').value)===2000000&&$('#dialog').innerText.includes('01/2026')&&GG_ST.off.size===0),width+': tháng chưa lưu dùng mức gần nhất, không mang theo ngày nghỉ');
  const soNgay=await p.evaluate(()=>document.querySelectorAll('#stCal button').length),ngay=await p.evaluate(()=>new Date(Date.UTC(+__M.slice(0,4),+__M.slice(5),0)).getUTCDate());
  check(soNgay===ngay,width+': lịch đủ '+ngay+' ngày');
  await p.locator('#stCal button').nth(4).click();
  check(await p.evaluate(()=>GG_ST.off.has(__M+'-05')&&$('#stCal button.off small').textContent==='Nghỉ'),width+': tắt ngày nghỉ');
  check(await p.evaluate(()=>document.querySelector('#dialog').scrollWidth<=document.querySelector('#dialog').clientWidth+1),width+': hộp không tràn ngang');
  if(process.env.SCREENSHOT_DIR)await p.screenshot({path:path.join(process.env.SCREENSHOT_DIR,'ct_nhan_vien_'+width+'.png')});
  await p.getByRole('button',{name:/^Lưu tháng/}).click();await cho('target');
  check(await p.evaluate(()=>{const d=__FS.staff_target_config_gieogieo[__M];return d&&d.mode==='weekday'&&d.weekday['6']===2000000&&d.monthTotal===0&&d.offDays.join()===__M+'-05'&&__FS.staff_target_config_gieogieo['2026-01'].offDays.length===1}),width+': lưu đúng dạng, không đụng tháng cũ');
  // Theo tháng, quán 2 riêng.
  await p.locator('.target-explainer .be-von button',{hasText:'GG02'}).click();await p.locator('#stThang').waitFor();
  await p.getByRole('button',{name:/^Lưu tháng/}).click();await p.waitForTimeout(250);
  check(await p.evaluate(()=>!__FS.staff_target_config_gieogieo__gg02?.[__M]&&document.querySelector('#dialog').open),width+': chưa nhập thì không lưu');
  await p.locator('.seg-pick label',{hasText:'Theo tháng'}).click();await p.fill('#stTong','93000000');
  check(await p.evaluate(n=>$('#stSum b').textContent.replace(/\D/g,'')==='93000000'&&$('#stSum').textContent.includes(n+' / 0'),ngay),width+': theo tháng chia đều');
  await p.getByRole('button',{name:/^Lưu tháng/}).click();await cho('target');
  check(await p.evaluate(()=>__FS.staff_target_config_gieogieo__gg02[__M].monthTotal===93000000&&!__FS.staff_target_config_gieogieo[__M].monthTotal),width+': mỗi quán riêng');
  check(errors.length===0,width+': không lỗi JS '+errors.join(' | '));
  await p.close();
 }}finally{await b.close();server.close()}
 console.log(n+' đạt');
})().catch(e=>{console.error(e.message);process.exit(1)});
