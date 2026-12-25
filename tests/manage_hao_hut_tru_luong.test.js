// Khoản hao hụt trừ lương: manage (lai_lo.v8 haoHutTruLuong) phải ra cùng khoản, cùng số tiền, cùng khoá «khấu hao vào quán»
// với quanlygieo (thangKetTrachNhiemNL + thangKetHaoHut) trên cùng một dữ liệu — hai app dùng chung trường quanChiu.
const assert=require('assert/strict'),vm=require('vm'),{extract}=require('./lib/extract');
const items=[{id:'tc',name:'Trân châu đen',unit:'g',costPerUnit:50},{id:'sua',name:'Sữa',unit:'ml',costPerUnit:30}];
const gia=(id)=>(items.find(x=>x.id===id)||{}).costPerUnit||0;
const ky={employeeId:'lan',employeeName:'Lan'},d='2026-11-03';
const stock=[
 {id:'w1',type:'WASTE',businessDate:d,createdAt:d+'T02:00',itemId:'tc',qty:-100,responsibility:ky},
 {id:'w2',type:'WASTE',businessDate:d,createdAt:d+'T02:10',itemId:'tc',qty:-40,prepReconVariance:true,needsReview:true,responsibility:ky},
 {id:'w3',type:'WASTE',businessDate:d,itemId:'sua',qty:-10,wasteKind:'shift_weigh',staffEmployeeId:'minh'},
 {id:'w4',type:'WASTE',businessDate:d,itemId:'sua',qty:-10,wasteKind:'shift_weigh',shiftWeighOp:'op1',responsibility:ky},
 {id:'w5',type:'WASTE',businessDate:d,itemId:'sua',qty:-7},
 {id:'a1',type:'ADJUSTMENT',businessDate:d,itemId:'tc',qty:-20,prepReconStage:'x',responsibility:ky},
 {id:'a2',type:'ADJUSTMENT',businessDate:d,itemId:'tc',qty:30,prepReconSurplus:true,responsibility:ky},
 {id:'a3',type:'ADJUSTMENT',businessDate:d,itemId:'tc',qty:-5,responsibility:ky},
 {id:'a4',type:'ADJUSTMENT',businessDate:d,itemId:'sua',qty:-8,wasteKind:'shift_weigh',responsibility:ky}];
const prep=[{id:'p1',type:'WASTE',businessDate:d,createdAt:d+'T13:00',prepId:'cot',prepName:'Cốt trà',unit:'ml',qty:-500,totalCost:7000,staffEmployeeId:'minh'},
 {id:'p2',type:'WASTE',businessDate:d,prepId:'cot',qty:-1,totalCost:0,responsibility:ky}];
const cases=[{id:'v1',shiftWeighOp:'op1',businessDate:d,allocations:[{employeeId:'lan',qty:-10,value:300}]}];
(async()=>{
 const ql={console,PREP_ITEMS:[],thangKetAdjust:{},thangKetData:null};vm.createContext(ql);
 vm.runInContext("const TK_HAOHUT_TRU=['prepWaste','reportedWaste','shortage'];"+extract('quanlygieo.html',['thangKetTrachNhiemNL','thangKetHaoHut','thangKetEventKey']),ql);
 const resp=ql.thangKetTrachNhiemNL(stock,items,gia,prep,cases);
 const hoSo=[],daHoi=[];
 const mg={console,INVENTORY_ITEMS:items,ensurePriceHistory:async()=>{},itemCostOn:gia,
  _ledgerWasteRows:async(coll,a,b,type)=>(coll.startsWith('prep')?prep:stock).filter(t=>t.type===(type||'WASTE')),
  fstore:{collection:name=>name==='duty_digests_gieogieo'
    ?{doc:()=>({collection:()=>({where:(f,op,ids)=>({get:async()=>{daHoi.push(...ids);return hoSo.filter(h=>ids.includes(h.sourceId)).map(h=>({data:()=>h}))}})})})}
    :{where(){return this},get:async()=>({docs:cases.map(c=>({data:()=>c}))})}}};
 const src=require('fs').readFileSync(require('path').join(__dirname,'..','lai_lo.v8.js'),'utf8'),i=src.indexOf('async function _hoSoPhanBo'),j=src.indexOf('async function computeWasteByDateRange');
 assert.ok(i>0&&j>i);vm.createContext(mg);vm.runInContext(src.slice(i,j),mg);
 const ds=(await mg.haoHutTruLuong(d,d)).khoan;
 let n=0;const check=(v,m)=>{assert.ok(v,m);n++;console.log('ok '+m)};
 const gon=l=>JSON.stringify(l.map(e=>[e.key,e.value]).sort());
 for(const emp of ['lan','minh']){
  ql.thangKetData={khoExtra:{responsibility:resp}};ql.thangKetAdjust={};
  const h=ql.thangKetHaoHut(emp),mine=ds.filter(e=>e.employeeId===emp);
  check(h.tru.length>0&&gon(h.tru.map(e=>({key:ql.thangKetEventKey(e),value:e.value})))===gon(mine.filter(e=>!e.needsReview)),emp+': cùng khoản trừ, số tiền và khoá ('+h.tongTru+'đ)');
  check(gon(h.cho.map(e=>({key:ql.thangKetEventKey(e),value:e.value})))===gon(mine.filter(e=>e.needsReview)),emp+': cùng khoản chờ duyệt');
 }
 check(!ds.some(e=>['w4','w5','a2','a3'].includes(e.id)),'bỏ vụ lệch đã có hồ sơ, khoản không người ký, thừa và điều chỉnh tay');
 // Dòng do Engine 2 chia: chưa có quyết định thì chưa trừ ai; có rồi thì trừ đúng theo phần được chia.
 stock.push({id:'e1',type:'WASTE',businessDate:d,itemId:'tc',qty:-10,engine2Owner:'e2',staffEmployeeId:'minh'});
 let kq=await mg.haoHutTruLuong(d,d);
 check(daHoi.includes('e1')&&!kq.khoan.some(e=>e.id==='e1')&&kq.choPhanBo.some(e=>e.id==='e1'),'lệch chờ Engine 2 chia: chưa trừ lương ai');
 hoSo.push({sourceId:'e1',mode:'active',status:'decided',revision:1,quantity:10,allocations:[{employeeId:'lan',qty:6},{employeeId:'minh',qty:4}]});
 kq=await mg.haoHutTruLuong(d,d);
 const phan=kq.khoan.filter(e=>e.id==='e1').map(e=>[e.employeeId,e.qty,e.value]).sort();
 check(JSON.stringify(phan)==='[["lan",6,300],["minh",4,200]]'&&!kq.choPhanBo.length,'đã chia: trừ đúng theo phần ('+JSON.stringify(phan)+')');
 console.log('ALL PASS ('+n+')');
})().catch(e=>{console.error(e.stack.slice(0,700));process.exit(1)});
