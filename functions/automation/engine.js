'use strict';
// A separate Engine instance per store: no mutable GieoData.withStore context.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
// Quán ghi trong engine3.json chạy bằng engine3 (đọc được bill và nhật ký lô của quầy mới). CHỈ thêm quán khi đã ngừng posgieo và
// quanlygieo cũ của quán đó: chúng không đọc được nhật ký lô kiểu mới. Để trống = chạy như cũ.
const engine3=require('./engine3.json');
const dungEngine3=store=>engine3.stores.includes(store);
function createEngine({storeId,fstore,db,FieldValue,now=Date.now,items=[],rules=[]}){
 if(dungEngine3(storeId))return require('./shared/engine3.v1.js').createEngine({storeId,fstore,db,FieldValue,now,items,rules,saleCore:true});
 const suffix=storeId==='gg01'?'':'__'+storeId;
 const map=p=>String(p).split('/').map(x=>/_gieogieo$/.test(x)?x+suffix:x).join('/');
 // Engine chạy trong vm: Promise của nó không phải Promise của máy chủ, Firestore admin từ chối («You must return a Promise») → bọc thêm một lớp async của máy chủ.
 const scopedFs={collection:p=>fstore.collection(map(p)),runTransaction:f=>fstore.runTransaction(async t=>f(t)),batch:()=>fstore.batch()};
 const ctx={console,crypto:crypto.webcrypto,setTimeout,clearTimeout};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'shared/unit_engine.v22.js'),'utf8'),ctx,{filename:'unit_engine.v22.js'});
 const engine=ctx.UnitEngine;
 engine.init({storeId,app:'quanly',fstore:scopedFs,db:{ref:p=>db.ref(map(p))},FieldValue,now,businessDate:()=>new Date(now()+7*3600000).toISOString().slice(0,10),
  state:{_shiftInventoryCountStatePOS:()=>({lines:[]})},getItems:()=>items,getRefillRule:id=>rules.find(r=>r.itemId===id)||null,getBiggestPackagingUnit:it=>(it.packagingUnits||[]).map(p=>({label:p.name,baseQty:Number(p.baseQty)})).filter(p=>p.baseQty>0).sort((a,b)=>Number(b.baseQty)-Number(a.baseQty))[0]||null});
 return engine;
}
module.exports={createEngine,dungEngine3};
