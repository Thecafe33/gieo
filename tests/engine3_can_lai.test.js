'use strict';
// Cân LẠI một món trong cùng ngày (kết ca hai lần / app tắt giữa chừng): Engine 2 không nhận lượt thứ hai thì POS phải TỰ GHI,
// không được chặn kết ca. Lượt cân cũ tới muộn ở máy chủ không được đè số mới.
require('./lib/engine3_tu_test_v5')(`
(async()=>{
 for(const worker of ['đã xử lý','chưa xử lý']){
  const f=world();globalThis.__rt=(i,u)=>f.rtGet('active_units_gieogieo/'+i+'/'+u);
  const {inv,store}=await load(f,{lines:[{itemId:'j',itemName:'Thạch',unit:'g',mode:'tem',layer:'config',reasons:[],units:[{id:'n',code:'NEXT0001'}]}]});
  const staff={id:'b',fullName:'Bình'};
  const luot=()=>Object.keys(f.FS).filter(k=>k.startsWith(ROOT+'/measurements/')).map(k=>f.FS[k]);
  const e2=(await computeShiftInventoryCountLinesPOS('close')).find(l=>l.itemId==='j').e2;
  const l1=weighed(inv,{base:280,net:250});l1.e2=e2;
  await UnitEngine.shift.applyLine(l1,DAY,staff,'s1');
  if(worker==='đã xử lý')for(const m of luot())await store.drain(E.key('measurement',m.id));
  await tick();await tick();
  const l2=weighed(inv,{base:__rt('j','n').unitBase,net:230});l2.e2=e2;
  await UnitEngine.shift.applyLine(l2,DAY,staff,'s2');
  assert.equal(__rt('j','n').unitBase,230,worker+': lần cân thứ hai phải được ghi');
  assert(!l2.engine2Owner,worker+': POS tự ghi');
  if(worker==='chưa xử lý'){for(const m of luot())if(m.status!=='done')await store.drain(E.key('measurement',m.id));await tick();await tick();
   assert.equal(__rt('j','n').unitBase,230,'lượt cân cũ tới muộn không được đè số mới');}
  const so=Object.keys(f.FS).filter(k=>k.startsWith('stock_transactions_gieogieo/')).map(k=>f.FS[k].qty).sort((a,b)=>a-b);
  assert.deepEqual(so,[-30,-20],worker+': sổ đúng hai dòng, không đôi');
  console.log('ok cân lại khi máy chủ '+worker+' lượt đầu');
 }
 process.exit(0);
})().catch(e=>{console.error('FAIL',e);process.exit(1);});
`);
