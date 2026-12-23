'use strict';
// Review lần 6 · 06: lượng bán chỉ còn trên bill của quầy mới → bộ xét pha nhầm (store v6) vẫn phải thấy.
const assert=require('node:assert'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const E=require('../unit_engine2_v1');
const {create}=require('../unit_engine2_store_v6');
const {makeFake}=require('./lib/fakefb');
const AUD=require('../unit_engine2_audit_v1');
const round2=n=>Math.round(n*100)/100;
const ROOT=E.rootPath('gg01'),D='2026-10-24',D2='2026-10-25';
const T0=Date.parse('2026-10-24T15:00:00.000Z');
const ev=(prepId,i,qty,day=D)=>['prep_transactions_gieogieo/s_'+prepId+'_'+day+'_'+i,{prepId,type:'CONSUMPTION',qty:-qty,referenceId:'bill_'+day+'_'+prepId+'_'+i,businessDate:day,createdAt:day+'T0'+(3+i%6)+':00:00.000Z'}];
const dcase=(id,prepId,variance,day=D,extra={})=>['duty_cases_gieogieo/'+id,{prepId,variance,businessDate:day,status:'auto',costPerUnit:10,interval:{from:'2026-10-'+(Number(day.slice(8))-1)+'T15:00:00.000Z',to:day+'T14:30:00.000Z'},
 allocations:variance<0?[{employeeId:'a',qty:variance,value:Math.abs(variance)*10}]:[],pool:variance>0?[{kind:'surplus',qty:variance,value:variance*10}]:[],revision:1,...extra}];
function fixture(extra={},cfg={},t=T0,opts={},bo=null){
 const seed={[ROOT]:{enabled:true,mode:'active',protocolVersion:1,fleetConfirmed:true,fromDate:D,settingsRevision:1,...cfg},
  'prep_items_gieogieo/sg':{name:'Cốt sữa gạo',unit:'ml',nhomDeNham:'Cốt sữa',currentStock:500},
  'prep_items_gieogieo/ts':{name:'Cốt trà sữa',unit:'ml',nhomDeNham:'cốt  sữa',currentStock:400},
  'prep_items_gieogieo/tc':{name:'Thạch Cafe',unit:'g',nhomDeNham:'Topping',currentStock:300},
  'inventory_items_gieogieo/tct':{name:'Trân châu trắng',unit:'g',nhomDeNham:'Topping',currentStock:900},
  'prep_items_gieogieo/lai':{name:'Cốt trà lài',unit:'ml',nhomDeNham:'Cốt trà'},'prep_items_gieogieo/ol':{name:'Cốt trà ô long',unit:'ml',nhomDeNham:'Cốt trà'},'prep_items_gieogieo/den':{name:'Cốt trà đen',unit:'ml',nhomDeNham:'Cốt trà'},
  'employee_shifts_gieogieo/sa':{employeeId:'a',employeeName:'A',businessDate:D,checkedInAt:D+'T01:00:00.000Z',checkedOutAt:D+'T14:40:00.000Z'},
  'employee_shifts_gieogieo/sb':{employeeId:'b',employeeName:'B',businessDate:D,checkedInAt:D+'T01:00:00.000Z',checkedOutAt:D+'T14:40:00.000Z',roles:['barista']},
  'employee_shifts_gieogieo/so':{employeeId:'o',employeeName:'O',businessDate:D,checkedInAt:D+'T01:00:00.000Z',roles:['order']},
  ...Object.fromEntries([...Array(18)].map((_,i)=>ev('sg',i,i%4===0?300:150))),...Object.fromEntries([...Array(10)].map((_,i)=>ev('ts',i,150))),
  ...extra};
 if(bo)for(const k of Object.keys(seed))if(bo(k))delete seed[k];
 const fake=makeFake({fs:seed}),ctx={console,crypto:require('node:crypto').webcrypto,setTimeout,clearTimeout};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../unit_engine.v22.js'),'utf8'),ctx);
 const UE=ctx.UnitEngine;let now=t;UE.init({fstore:fake.fstore,db:fake.db,FieldValue:fake.FieldValue,now:()=>now,storeId:'gg01',app:'quanly'});
 const s=create({storeId:'gg01',fstore:fake.fstore,now:()=>now,inventory:UE,...opts});
 return {...fake,UE,s,at:ms=>{now=ms;}};
}
const inc=f=>Object.entries(f.FS).filter(([k])=>k.startsWith(ROOT+'/mixups/')).map(([,v])=>v);
const alerts=f=>Object.entries(f.FS).filter(([k])=>k.startsWith('alerts_gieogieo/')).map(([,v])=>v);
const tasks=f=>Object.entries(f.FS).filter(([k])=>k.startsWith(ROOT+'/tasks/')).map(([,v])=>v);
const base=()=>Object.fromEntries([dcase('c_sg','sg',320),dcase('c_ts','ts',-310)]);

(async()=>{
 // Đúng bộ số của tests/unit_engine2_mixup.test.js, lượng bán chuyển từ dòng sổ sang bill quầy mới (truKho.btp).
 const bills={},them=(id,prepId,i,qty,o={})=>{const luc=Date.parse(D+'T0'+(3+i%6)+':00:00.000Z');bills[id]={gui:'may1',luc,ngay:D,truKho:{btp:{[prepId]:{lo1:qty}}},...o};};
 for(let i=0;i<18;i++)them('bill_'+D+'_sg_'+i,'sg',i,i%4===0?300:150);
 for(let i=0;i<10;i++)them('bill_'+D+'_ts_'+i,'ts',i,150);
 them('bill_huy','sg',1,450,{huy:{luc:Date.parse(D+'T05:00:00.000Z')}});   // bill huỷ: không tính vào lượng bán
 let doc=0;const dayBills=async day=>{doc++;return day===D?bills:{};};
 const soBan=k=>k.startsWith('prep_transactions_gieogieo/s_');
 const chay=async(o,bo)=>{const f=fixture(base(),{},T0,o,bo),r=await f.s.mixupDay(D);return {r,x:inc(f)[0],ts:f.FS['duty_cases_gieogieo/c_ts'],tk:tasks(f).filter(t=>t.kind==='mixup_reweigh').length};};
 const cu=await chay({}),moi=await chay({dayBills},soBan),ca2=await chay({dayBills}),mu=await chay({},soBan);
 assert.equal(mu.r.pairs,0,'đối chứng: không đọc bill thì mất dấu hiệu');
 for(const [ten,a] of [['bill quầy mới',moi],['cả hai nguồn',ca2]]){
  assert.equal(a.r.pairs,1,ten);assert.equal(a.x.qty,cu.x.qty,ten);assert.equal(a.x.k,cu.x.k,ten);assert.equal(a.x.candidateCount,cu.x.candidateCount,ten+': không tính trùng / không tính bill huỷ');
  assert.equal(a.ts.allocations[0].qty,0,ten+': phần pha nhầm rút khỏi phân bổ cá nhân');assert.equal(a.tk,1,ten+': giao cân lại');}
 assert.equal(doc,2,'mỗi lượt xét chỉ đọc bill của ngày một lần');
 console.log('ok Pha nhầm: chỉ còn bill quầy mới vẫn ra đúng một cặp như sổ cũ; có cả hai nguồn không tính trùng; bill huỷ không tính');
 assert.match(fs.readFileSync(path.join(__dirname,'../functions/automation/engine2.js'),'utf8'),/dayBills:async day=>/,'worker nối đường đọc bill');
 assert.equal(fs.readFileSync(path.join(__dirname,'../functions/automation/shared/unit_engine2_store_v6.js'),'utf8'),fs.readFileSync(path.join(__dirname,'../unit_engine2_store_v6.js'),'utf8'));
 console.log('ALL PASS');
})().catch(e=>{console.error(e.stack);process.exit(1)});
