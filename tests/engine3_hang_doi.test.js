'use strict';
// Hàng việc Engine 2 trong engine3.v1.js: việc đang có người xử lý mà được xếp lại thì không chiếm chỗ của việc làm được ngay.
const assert=require('node:assert/strict'),{makeFake}=require('./lib/fakefb'),E3=require('../engine3.v1.js');
const ROOT='duty_digests_gieogieo/_engine2',T0=Date.parse('2026-10-24T15:00:00.000Z');
(async()=>{
 let t=T0;const f=makeFake({fs:{[ROOT]:{enabled:true,mode:'shadow',protocolVersion:1,fromDate:'2026-10-24',settingsRevision:1}}});
 const s=E3.createWorker({db:f.fstore,rt:f.db,FieldValue:f.FieldValue,now:()=>t}).service('gg01');
 const viec=id=>f.fstore.collection('duty_digests_gieogieo').doc('_engine2').collection('requests').doc(id),doc=async id=>(await viec(id).get()).data();
 const ids=[];for(let i=0;i<30;i++)ids.push(await s.enqueue('finish','khong_co_'+i));
 for(const id of ids)await viec(id).set({leaseUntil:T0+120000,leaseToken:'may_khac'},{merge:true});   // 30 việc đang có máy xử lý
 for(let i=0;i<30;i++)await s.enqueue('finish','khong_co_'+i);                                          // rồi được xếp lại
 const giu=await doc(ids[0]);assert.equal(giu.nextTryAt,T0+120000,'hẹn lại đúng lúc hết hạn giữ');assert.equal(giu.leaseToken,'may_khac');
 t+=1000;const moi=await s.enqueue('finish','khong_co_31');
 assert.equal(await s.retryDue(),1,'chỉ quét việc làm được');assert.equal((await doc(moi)).dirty,false,'việc thứ 31 chạy ngay');
 console.log('ok 30 việc đang giữ không chặn việc thứ 31');
 t=T0+121000;assert.equal(await s.retryDue(),30);assert.equal((await doc(ids[0])).dirty,false,'máy giữ việc bỏ dở: hết hạn giữ thì chạy lại');
 console.log('ok máy giữ việc bỏ dở vẫn được làm lại');console.log('ALL PASS');
})().catch(e=>{console.log('FAIL '+(e.stack||e));process.exit(1);});
