'use strict';
// Review lần 6 · 05: việc kho không đứng tên người đã về; đổi ca xét lại, không tạo bản thứ hai.
const assert=require('assert'),fs=require('fs'),path=require('path');
const A=require('../gieo_automation.v3.js');
const {createWorker,rootPath,configPath}=require('../functions/automation/worker');
const {makeFake}=require('./lib/fakefb');
const now=Date.parse('2026-10-21T18:15:00+07:00'),DAY='2026-10-21';
const cfg={enabled:true,startDate:'2026-10-14',owners:{stock:{id:'minh',name:'Minh'}},backups:{stock:{id:'chi',name:'Chi'}}};
const ca=(employeeId,out)=>({employeeId,businessDate:DAY,checkedInAt:DAY+'T01:00:00Z',checkedOutAt:out?DAY+'T08:00:00Z':null});
const lot={status:'open',code:'L1',expiresAt:DAY+'T11:00:00Z',receivedAt:DAY+'T01:00:00Z',businessDate:DAY};
(async()=>{
 const chay=async shifts=>{
  const f=makeFake({fs:{[configPath('gg01')]:cfg,[A.collection('stock_containers','gg01')+'/a']:lot,...Object.fromEntries(Object.entries(shifts).map(([k,v])=>['employee_shifts_gieogieo/'+k,v]))}});
  f.fstore.doc=p=>{const a=p.split('/'),id=a.pop();return f.fstore.collection(a.join('/')).doc(id);};
  const worker=createWorker(f.fstore,{now:()=>now});await worker.processSource('gg01','stock_containers','a');
  const cases=()=>Object.entries(f.FS).filter(([k])=>new RegExp('^'+rootPath('gg01')+'/cases/[^/]+$').test(k)).map(([,v])=>v);
  return {f,worker,cases};
 };
 let t=await chay({minh:ca('minh',true),chi:ca('chi')});let c=t.cases()[0];
 assert.equal(c.rule,'LOT_EXPIRED');assert.equal(c.assigneeId,'chi');assert.equal(c.assigneeMissing,false);assert.match(c.reason,/Chuyển cho Chi \(dự phòng\) vì Minh không trong ca/);
 console.log('ok Minh đã về, Chi đang trực: giao Chi, lưu lý do');
 assert.equal(await t.worker.reassign('gg01'),0,'không đổi ca thì không ghi lại');
 t.f.FS['employee_shifts_gieogieo/chi'].checkedOutAt=DAY+'T11:00:00Z';
 assert.equal(await t.worker.reassign('gg01'),1);c=t.cases()[0];
 assert.equal(c.assigneeId,'');assert.equal(c.assigneeMissing,true);assert.match(c.reason,/Chưa có người nhận: Minh và Chi không trong ca/);assert.equal(t.cases().length,1);
 console.log('ok Cả hai đã về: báo chưa có người nhận, vẫn một hồ sơ');
 t.f.FS['employee_shifts_gieogieo/minh2']=ca('minh');await t.worker.reassign('gg01');c=t.cases()[0];
 assert.equal(c.assigneeId,'minh');assert.equal(c.assigneeMissing,false);assert.doesNotMatch(c.reason,/Chuyển cho|Chưa có người nhận/);assert.equal(t.cases().length,1);
 console.log('ok Minh vào ca lại: nhận lại việc, không tạo bản thứ hai');
 t=await chay({});assert.equal(t.cases()[0].assigneeId,'minh');
 console.log('ok Chưa ai check-in hôm nay: giữ người phụ trách');
 assert.match(fs.readFileSync(path.join(__dirname,'../functions/automation/index.js'),'utf8'),/worker\.reassign\(store\)/,'trigger đổi ca gọi xét lại');
 console.log('ALL PASS');
})().catch(e=>{console.error(e.stack);process.exit(1)});
