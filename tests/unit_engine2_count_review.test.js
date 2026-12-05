'use strict';
// Engine 2 v6 — xét «lệch tồn khi nhân viên đếm thực tế» (món không tem, số đếm = tồn tổng; chủ quán 05/12).
// baseline / sai số nhỏ / đã giải thích → chỉ hồ sơ; đã giải thích nhưng > 25% sổ, chưa giải thích → THÔNG BÁO ĐỂ BIẾT.
// Không đổi tồn kho, không tạo vụ lệch; chế độ thử chỉ ghi hồ sơ; trước ngày áp dụng không đụng; chạy lại không nhân đôi.
const assert=require('node:assert');
const E=require('../unit_engine2_v1');
const {create,countVarClass,VERSION}=require('../unit_engine2_store_v6');
const {makeFake}=require('./lib/fakefb');
const ROOT=E.rootPath('gg01'),D='2026-12-05',NOW=Date.parse('2026-12-05T15:00:00.000Z');
const tx=(id,o={})=>({['stock_transactions_gieogieo/'+id]:{type:'ADJUSTMENT',countVariance:true,itemId:'flan',businessDate:D,staff:'An',qty:2,
 varianceCause:'khach_khong_lay',varianceCauseLabel:'Khách không lấy hàng',varianceExplained:true,varianceBook:30,varianceCounted:32,varianceNote:'',...o}});
const item={'inventory_items_gieogieo/flan':{name:'Bánh Flan',unit:'cái',trackingMode:'none'}};
function fx(rows,cfg={}){const f=makeFake({fs:{[ROOT]:{enabled:true,mode:'active',protocolVersion:1,fleetConfirmed:true,fromDate:'2026-12-01',settingsRevision:1,...cfg},...item,...rows}});
 return {...f,s:create({storeId:'gg01',fstore:f.fstore,now:()=>NOW})};}
const rev=(f,id)=>f.FS[ROOT+'/count_reviews/'+E.key(id)];
const alertOf=(f,id)=>f.FS['alerts_gieogieo/'+E.key('e2_count_var',id)];

(async()=>{
 assert.equal(VERSION,6);
 // Phân loại thuần
 assert.equal(countVarClass({qty:36,varianceCause:'khoi_tao',varianceExplained:true,varianceBook:-4,varianceCounted:32}).verdict,'baseline');
 assert.equal(countVarClass({qty:3,varianceCause:'sai_so_nho',varianceBook:1000,varianceCounted:1003}).fyi,false);
 assert.equal(countVarClass({qty:2,varianceExplained:true,varianceBook:30,varianceCounted:32}).verdict,'explained');
 assert.equal(countVarClass({qty:-12,varianceExplained:true,varianceBook:30,varianceCounted:18}).verdict,'explained_large','12/30 = 40% > 25%');
 assert.equal(countVarClass({qty:2,varianceCause:'khac',varianceExplained:false,varianceBook:30,varianceCounted:32}).verdict,'unexplained');
 console.log('ok phân loại: gốc / sai số nhỏ / đã giải thích / giải thích nhưng lớn / chưa giải thích');

 // 2 khách không lấy bánh flan → dư 2: đã giải thích → hồ sơ, KHÔNG thông báo
 {const f=fx(tx('t1'));const r=await f.s.countReview('t1');assert.equal(r.verdict,'explained');
  const a=rev(f,'t1');assert.equal(a.cause,'khach_khong_lay');assert.equal(a.delta,2);assert.equal(a.book,30);assert.equal(a.counted,32);assert.equal(a.itemName,'Bánh Flan');assert.equal(a.mode,'active');
  assert.equal(alertOf(f,'t1'),undefined);
  assert.equal(f.FS['stock_transactions_gieogieo/t1'].qty,2,'không đổi dòng sổ');assert.equal(f.FS['inventory_items_gieogieo/flan'].currentStock,undefined,'không đụng tồn kho');
  console.log('ok «2 khách không lấy bánh flan → dư 2»: ghi hồ sơ, không làm phiền chủ quán');}
 // Chưa giải thích («Khác») → thông báo để biết, vẫn không đổi tồn
 {const f=fx(tx('t2',{varianceCause:'khac',varianceCauseLabel:'Khác (phải ghi chú)',varianceExplained:false,varianceNote:'Nhập thêm từ quán bạn',qty:3,varianceCounted:33}));
  const r=await f.s.countReview('t2');assert.equal(r.fyi,true);const al=alertOf(f,'t2');
  assert.equal(al.type,'count_variance');assert.equal(al.fyi,true);assert.equal(al.status,'new');assert.equal(al.severity,'warning');assert.equal(al.source,'engine2');
  assert.ok(/Bánh Flan/.test(al.title)&&/30/.test(al.title)&&/33/.test(al.title)&&/\+3/.test(al.title),al.title);assert.ok(/Nhập thêm từ quán bạn/.test(al.note));
  console.log('ok «Khác» → thông báo để biết kèm ghi chú nhân viên');}
 // Đã giải thích nhưng lớn → thông báo mức info
 {const f=fx(tx('t3',{qty:-12,varianceCause:'hong_het_han',varianceCauseLabel:'Hỏng / hết hạn / rơi vỡ',varianceCounted:18}));await f.s.countReview('t3');
  assert.equal(alertOf(f,'t3').severity,'info');assert.ok(/40%/.test(alertOf(f,'t3').note));console.log('ok giải thích nhưng lệch > 25% → thông báo mức info');}
 // Lần đếm đầu → hồ sơ gốc, không thông báo
 {const f=fx(tx('t4',{qty:36,varianceCause:'khoi_tao',varianceCauseLabel:'Lần đếm đầu',varianceBook:-4,varianceCounted:32}));const r=await f.s.countReview('t4');
  assert.equal(r.verdict,'baseline');assert.equal(alertOf(f,'t4'),undefined);console.log('ok lần đếm đầu (sổ -4 → 32) chỉ là số gốc, không báo');}
 // Chạy lại không nhân đôi; chế độ thử chỉ hồ sơ; trước ngày áp dụng / bị tắt thì không làm gì
 {const f=fx(tx('t5',{varianceCause:'khac',varianceExplained:false}));await f.s.countReview('t5');const at=rev(f,'t5').at;assert.equal(await f.s.countReview('t5'),false);assert.equal(rev(f,'t5').at,at);console.log('ok chạy lại: không ghi lần hai');}
 {const f=fx(tx('t6',{varianceCause:'khac',varianceExplained:false}),{mode:'shadow'});const r=await f.s.countReview('t6');assert.equal(r.mode,'shadow');assert.ok(rev(f,'t6'));assert.equal(alertOf(f,'t6'),undefined);console.log('ok chế độ thử: chỉ hồ sơ');}
 {const f=fx(tx('t7',{varianceCause:'khac',varianceExplained:false}),{fromDate:'2026-12-06'});assert.equal(await f.s.countReview('t7'),false);assert.equal(rev(f,'t7'),undefined);
  const g=fx(tx('t7',{varianceCause:'khac',varianceExplained:false}),{enabled:false});assert.equal(await g.s.countReview('t7'),false);assert.equal(rev(g,'t7'),undefined);console.log('ok trước ngày áp dụng / Engine 2 tắt: không đụng');}
 // Dòng sổ không phải lệch đếm → bỏ qua
 {const f=fx(tx('t8',{countVariance:false}));assert.equal(await f.s.countReview('t8'),false);const g=fx(tx('t9',{type:'CONSUMPTION'}));assert.equal(await g.s.countReview('t9'),false);console.log('ok dòng sổ khác không bị xét');}
 // Qua hàng đợi: enqueue → drain
 {const f=fx(tx('t10',{varianceCause:'khac',varianceExplained:false}));assert.ok(await f.s.enqueue('count_review','t10'));assert.equal(await f.s.drain(E.key('count_review','t10')),true);
  assert.ok(rev(f,'t10'));assert.ok(alertOf(f,'t10'));console.log('ok qua hàng đợi (enqueue → drain) như các việc Engine 2 khác');}
 console.log('ALL PASS');
})().catch(e=>{console.error('FAIL',e);process.exit(1);});
