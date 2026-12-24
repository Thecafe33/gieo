'use strict';
const E=require('./shared/unit_engine2_v1');
const {create}=require('./shared/unit_engine2_store_v6');   // v6 (23/12): v5 + pha nhầm đọc cả bill quầy mới
const {createEngine,dungEngine3}=require('./engine');
// Quán trong engine3.json dùng trọn bộ xử lý nền của engine3 (cùng cách điều phối, đọc bill quầy mới qua engine.sale).
function createEngine2Worker(o){
 const cu=workerCu(o);let moi=null;
 const chon=store=>dungEngine3(store)?(moi||(moi=require('./shared/engine3.v1.js').createWorker({...o,saleCore:true}))):cu;
 return {service:s=>chon(s).service(s),source:(s,...a)=>chon(s).source(s,...a),learn:s=>chon(s).learn(s),drain:(s,id)=>chon(s).drain(s,id),
  nextDue:s=>chon(s).nextDue(s),beat:s=>chon(s).beat(s),tick:(s,opt)=>chon(s).tick(s,opt)};
}
function workerCu({db,rt,FieldValue,now=Date.now,documentId,onDue}){
 const services=new Map();
 function service(store){
  let shared=null;
  if(!services.has(store))services.set(store,create({storeId:store,fstore:db,now,documentId,onDue,log:e=>console.error('Engine2',store,e.message),
   getEngine:async()=>shared||(shared=createEngine({storeId:store,fstore:db,db:rt,FieldValue,now,items:[],rules:[]})),
   // Bill của một ngày ở quầy mới: orders_gieogieo(__ggXX)/năm/tháng/ngày.
   dayBills:async day=>(await rt.ref(E.collection('orders',store)+'/'+day.split('-').join('/')).once('value')).val()||{},
   getInventory:async itemId=>{
    const [item,rules]=await Promise.all([db.doc(E.collection('inventory_items',store)+'/'+itemId).get(),db.collection(E.collection('refill_rules',store)).where('itemId','==',itemId).limit(2).get()]);
    if(!item.exists)throw Error('Không đọc được nguyên liệu');
    return createEngine({storeId:store,fstore:db,db:rt,FieldValue,now,items:[{...item.data(),id:itemId}],rules:rules.docs.map(d=>({...d.data(),id:d.id}))});
   }
  }));return services.get(store);
 }
 async function source(store,kind,id,before,after){
  if(kind==='stock_transactions'){
   const owned=after?.engine2Owner?after:before?.engine2Owner?before:null;
   if(owned&&before&&E.stable(before)!==E.stable(after)){const op=await service(store).sub('operations').doc(owned.shiftWeighOp).get();if(op.exists)await service(store).enqueue('measurement',op.data().measurementId);return;}
   // Lệch NL khi nấu mẻ BTP vừa được POS gắn «Chờ quản lý duyệt» → Engine 2 tự xử lý (store tự chặn ngày trước ngày áp dụng).
   if(E.PREP_ROW.test(id)&&after?.needsReview===true&&before?.needsReview!==true){await service(store).enqueue('prep_review',id);return;}
   // [05/11 nhập sai] Dòng lệch vừa được đánh dấu «đã xác minh nhập sai» (POS / engine / Engine 2) → xét lại hồ sơ
   // (store chỉ xét dòng đã duyệt khi Engine 2 đã có hồ sơ của dòng đó).
   if(E.PREP_ROW.test(id)&&after&&after.entryErrorConfirmed===true&&before?.entryErrorConfirmed!==true){await service(store).enqueue('prep_review',id);return;}
   if(!/^finish_.+_WASTE$/.test(id)||![before,after].some(d=>d?.type==='WASTE'))return;
   await service(store).enqueue('finish',id);
  }else if(kind==='duty_cases'){
   // Vụ lệch đếm BTP / cân NL cuối ngày vừa tạo → xét «pha nhầm trong nhóm dễ nhầm» cho ngày đó (store tự lọc nhóm + ngày áp dụng).
   if(!before&&after?.businessDate)await service(store).enqueue('mixup_day',after.businessDate);
   // Vụ lệch chốt / đổi trạng thái → xếp lại thông báo «Lệch đếm BTP» / «Lệch lớn» của chính vụ đó.
   if(after&&before?.status!==after.status)await service(store).alertsForCase({...after,id});
  }else if(kind==='alerts'){
   if(!before&&['prep_count_variance','duty_case','handover_variance','shift_weigh_large_deviation'].includes(after?.type))await service(store).enqueue('alert_review',id);
   // BTP âm: phiếu «chờ xác nhận bù» / «chưa giải thích» vừa ghi (thông báo prep_shortage_recon) → Engine 2 tự đối chiếu.
   if(after?.type==='prep_shortage_recon'&&after.reconId&&(!before||before.status!==after.status))await service(store).enqueue('sub_review',after.reconId);
  }else if(kind==='stock_containers'){
   if(after?.status==='finished'&&Number(after.wasteBase)>0&&after.wasteBasis==='unit_engine'&&(before?.status!==after.status||before?.wasteBase!==after.wasteBase))await service(store).enqueue('finish','finish_'+id+'_WASTE');
   if(after?.status==='open'&&(before?.status!=='open'||before?.openedAt!==after.openedAt))await service(store).enqueue('opened',id);
  }else if(kind==='employee_shifts'&&[before,after].some(d=>E.isBarista(d))&&E.stable(before)!==E.stable(after))await service(store).enqueue('handover',id);
  else if(kind==='price_history'&&E.stable(before)!==E.stable(after)){for(const item of new Set([before?.itemId,after?.itemId].filter(Boolean)))await service(store).enqueue('reprice',item);}
 }
 // Lượt học mỗi ngày (store tự chặn chạy lại trong ngày); lỗi học không chặn hàng đợi nghiệp vụ.
 let params=null;try{params=require('./shared/unit_engine2_params_v1.js');}catch(e){}
 // [v5-A1] Bốn lượt quét đi CÙNG lượt học và chỉ chạy khi hôm nay chưa học: kiểm mốc bền (models/current.day, 1 lượt đọc) TRƯỚC khi
 // quét — instance khởi động lạnh không quét lại; một lần đọc cấu hình dùng chung cho cả bốn lượt quét.
 const learned=new Map(),learn=async store=>{const day=new Date(now()+7*3600000).toISOString().slice(0,10);if(learned.get(store)===day)return {skipped:'memo'};try{
   const sv=service(store),[cur,cfg]=await Promise.all([sv.sub('models').doc('current').get(),sv.config()]);
   if(cur.exists&&cur.data().day===day){learned.set(store,day);return {skipped:'done_today'};}
   if(!cfg.enabled){learned.set(store,day);return {skipped:'disabled'};}
   await sv.sweepPrepReview(cfg).catch(e=>console.error('Engine2 prep sweep',store,e.message));await sv.mixupSweep(cfg).catch(e=>console.error('Engine2 mixup sweep',store,e.message));await sv.sweepAlerts(cfg).catch(e=>console.error('Engine2 alert sweep',store,e.message));await sv.sweepSubReviews(cfg).catch(e=>console.error('Engine2 sub sweep',store,e.message));
   const r=await sv.learnDay({params:params||undefined});if(r)learned.set(store,day);return r;}catch(e){console.error('Engine2 learn',store,e.message);return null;}};
 // tick(store,{learn}): learn=false → không thử lượt học (nhịp đồng hồ chỉ bật khi sang ngày mới). Trả {n, learned}.
 return {service,source,learn,drain:(store,id)=>service(store).drain(id),nextDue:store=>service(store).nextDue(),
  // Dấu «còn sống» ghi mù (0 lượt đọc) — nhịp không có tín hiệu vẫn giữ dấu cho POS / quanlygieo2.
  beat:store=>service(store).heartbeat(),
  tick:async(store,o={})=>{const n=await service(store).retryDue();
  // [v3-C] Dấu «bộ xử lý nền còn chạy» — chỉ sau khi chạy lại hàng đợi thành công; POS chỉ giao lượt cân khi dấu còn mới (45 phút).
  await service(store).heartbeat().catch(e=>console.error('Engine2 heartbeat',store,e.message));
  const r=o.learn===false?null:await learn(store);return {n,learned:!!r};}};
}
module.exports={createEngine2Worker};
