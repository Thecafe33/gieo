// Chẩn đoán review tại 453c3f3 (không phải bộ test acceptance; FAIL = tái hiện hành vi lỗi đã thấy).
// Không kết nối mạng hoặc dùng dữ liệu thật. Sau khi sửa, chuyển các assert tái hiện lỗi thành điều kiện mong muốn trong E2E.
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),path=require('path');
const ROOT=path.resolve(__dirname,'../..'),N=path.join(ROOT,'Posgieo 2.0/noi'),read=f=>fs.readFileSync(path.join(N,f),'utf8');
const html=fs.readFileSync(path.join(ROOT,'Posgieo 2.0/chay_thu/thu_posgieo_moi_v35.html'),'utf8');
const {makeFake,FieldValue}=require(path.join(ROOT,'tests/lib/fakefb.js'));
const E=require(path.join(ROOT,'engine3.v1.js'));
const DAY='2026-12-26', at=n=>Date.parse(DAY+'T'+n+':00+07:00'), iso=n=>new Date(at(n)).toISOString();
const cut=(s,a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)));
function ctx(x={}){let c=vm.createContext({console,Date,...x});c.window=c;return c;}
function run(c,s){return vm.runInContext(s,c)}
const out=(name,v)=>console.log(name,JSON.stringify(v));
(async()=>{
 const fake=makeFake(),p=ctx();run(p,read('pos_ca_goc.v1.js'));const P=p.PosCa({fstore:fake.fstore,db:fake.db,vnDate:(...a)=>new Date(...a),getItems:()=>[],toast:()=>{}});
 const seg={businessDate:DAY,seq:2,startAt:iso('12:00'),startCash:530000};
 const normal={date:'26/12/2026',createdAt:iso('12:05'),method:'TIỀN MẶT',total:30000,addons:[]};
 P.datDon([normal]);let x=await P.computeSegmentExpectedPOS(seg,at('14:00'));assert.equal(x.expected,560000);out('PASS normal cash after handover',x);
 const original={date:'26/12/2026',createdAt:iso('11:55'),method:'TIỀN MẶT',total:40000,addons:[{amount:10000,method:'TIỀN MẶT',at:iso('12:05')}]};
 P.datDon([original]);x=await P.computeSegmentExpectedPOS(seg,at('14:00'));assert.equal(x.expected,530000);assert.equal(P.orderCashAmountPOS(original),40000);out('FAIL addon cash after handover',{actualCash:540000,expected:x.expected,variance:540000-x.expected,fullDayCash:P.orderCashAmountPOS(original)});
 // cash refund routine, use the actual closure with mocked UI and segment store.
 let now=at('12:10'),writeResolve,writeReject;const logs=[],writes=[];
 const R=ctx({N:{},P:{doan:()=>[seg],segDocId:(d,s)=>d+'_'+s},F:{collection:()=>({where:()=>({get:async()=>({docs:[{id:'seg',data:()=>({...seg,status:'open'})}]})})})},ngay:()=>DAY,cungNgay:()=>true,nowIso:()=>new Date(now).toISOString(),fmt:String,$:id=>R[id]||(R[id]={}),moLop:()=>{},dongLop:()=>{},toast:s=>logs.push(s),setTimeout:(fn)=>0,doc:(c,id)=>({set:(d)=>{writes.push({id,d});return new Promise((ok,no)=>{writeResolve=ok;writeReject=no;});}})});
 run(R,cut(read('noi_ca.v1.js'),'  const doanGiu =','  const tinhDoan ='));
 const d={id:'s1',bill:'#01',created:at('11:55'),method:'TIỀN MẶT',total:30000,addons:[{amount:10000,method:'TIỀN MẶT',at:at('12:05')}]};
 let promise=R.N.traKet(d);await new Promise(r=>setImmediate(r));R['tk-tra'].onclick();let write=await promise;await write();assert.equal(writes[0].d.hoanBill.s1.tien,40000);assert.match(logs[0],/Đã trừ/);out('FAIL refund ack before actual write',{logs:[...logs],writeStillPending:true});writeReject(Error('permission-denied'));await new Promise(r=>setImmediate(r));out('FAIL refund write error',{logs:[...logs],retryStored:false});
 // After refund, bill vanished from orders; current segment never includes addon, but refund deducts both.
 P.datDon([]);x=await P.computeSegmentExpectedPOS(seg,at('14:00'));out('FAIL refund mixed segments',{actualCash:500000,expected:x.expected-40000,variance:500000-(x.expected-40000)});
 // Zero-only transaction
 const Z=ctx({khachDua:0,tongCuoi:()=>0,$:id=>Z[id]||(Z[id]={}),_so:{},fmt:String,chaySo:()=>{}});
 run(Z,cut(html,'function veThua(){','function xongTien'));run(Z,'veThua()');assert.equal(Z['tm-ok'].disabled,true);out('FAIL free-only bill',{total:0,given:0,disabled:Z['tm-ok'].disabled});
 // One split payment then X -> reopen; actual shell functions, DOM rendering stub.
 let flushed=0;const S=ctx({gio:[{k:'a',sl:1,gia:30000},{k:'b',sl:1,gia:30000}],lyTra:()=>2,chanTangTp:()=>false,giaLy:l=>l.gia,tamTinh:()=>60000,tongCuoi:()=>60000,tachDa:{},tachChon:{},veTach:()=>{},moMan:()=>{},toast:()=>{},setTimeout:fn=>fn(),xongDon:()=>flushed++});
 run(S,'let tachDs=[],tachLan=[],tachTang=[];'+cut(html,'function moTach(){','function veTach(){')+cut(html,'function thuTach(ids','// ===================== XONG'));
 run(S,"moTach();thuTach(['a_0'],'TIỀN MẶT');");let before=run(S,'tachLan.length');assert.equal(before,1);assert.equal(flushed,0);run(S,'moTach()');assert.equal(run(S,'tachLan.length'),0);out('FAIL split partial lost on reopen',{received:30000,before,after:run(S,'tachLan.length'),durableSales:flushed,amountAskedAgain:60000});
 // Confirm bank reception and immediately remove bank receipt, before save promise resolves.
 const B=ctx({N:{bat:true,db:{ref:()=>({on:(ev,f)=>B.handler=f,off:()=>{},remove:()=>{B.removed=true;return Promise.resolve()}})}},CK:null,maCK:()=>'',moCK:()=>{B.CK={ma:'GG_TEST'}},ckHoanTat:()=>{B.started=true;return new Promise(()=>{})},dongCK:()=>{},donMoi:()=>{},toast:()=>{},fmt:String});
 run(B,cut(read('noi_vo.v1.js'),'  let ngheCK = null;','  // Chạy thêm việc'));
 B.moCK();B.handler({exists:()=>true,val:()=>({amount:30000})});assert(B.started&&B.removed);out('FAIL bank receipt removed before durable write',{started:B.started,removed:B.removed,settled:false});
 // Reward concurrent/stale eligibility; actual function uses transaction and writes marker even if zero.
 const f=makeFake({fs:{'customers/0900000000':{stamp_count:0,free_drink_available:1,free_drink_caps:[35000]}}});
 const L=ctx({localStorage:{getItem:()=>null,setItem:()=>{}},setTimeout:()=>{}});run(L,read('pos_tem_goc.v1.js'));
 const tem=L.PosTem(f.fstore,()=>new Date(at('12:01')),{util:{retry:fn=>fn()}},()=>{});
 await tem.doiLyTang('0900000000','bill1',[{_vKey:'v1'}],'v1');await tem.doiLyTang('0900000000','bill2',[{_vKey:'v2'}],'v2');
 assert.equal(f.FS['customers/0900000000'].free_drink_available,0);assert(f.FS['stamp_free_redemptions_gieogieo/bill1']&&f.FS['stamp_free_redemptions_gieogieo/bill2']);
 out('FAIL reward stale eligibility',{initialRewards:1,rewardBills:2,remaining:f.FS['customers/0900000000'].free_drink_available,marker1:f.FS['stamp_free_redemptions_gieogieo/bill1'],marker2:f.FS['stamp_free_redemptions_gieogieo/bill2']});
 // 4 digits + ice: current shell functions
 const Q=ctx({KHACH:{'0900000123':{},'0911110123':{},'0123456789':{},'0987654321':{}},daDs:[],xongDa:()=>{Q.done=true}});
 run(Q,cut(html,'const laSoCuoi=','function canhSdt'));
 assert.deepEqual(Array.from(run(Q,"locKhach('0123')")),['0900000123','0911110123']);
 assert.deepEqual(Array.from(run(Q,"locKhach('01234')")),['0123456789']);
 out('PASS latest 4-digit suffix leading zero',{suffix:Array.from(run(Q,"locKhach('0123')")),prefix:Array.from(run(Q,"locKhach('01234')"))});
 const line={ice:['r',undefined,'k',undefined]};Q.daDs=[0,1,2,3].map(n=>({l:line,n}));run(Q,cut(html,'function daConLai(){','function daCaDon'));run(Q,'daConLai()');assert.deepEqual(line.ice,['r','c','k','c']);assert(Q.done);out('PASS ice remainder preserves selections',line.ice);
 // split totals (actual collector)
 P.datDon([{...normal,method:'TÍNH RIÊNG',total:60000,splitGroups:[{method:'TIỀN MẶT',total:30000},{method:'CHUYỂN KHOẢN',total:30000}]}]);
 assert.equal((await P.computeSegmentExpectedPOS(seg,at('14:00'))).expected,560000);assert.equal(P.computeExpectedBankPOS(DAY),30000);out('PASS completed split cash/bank totals',{cash:30000,bank:30000});
 // engine staffing predicates, not full worker assignment
 const team=[{employeeId:'minh',roles:['barista']},{employeeId:'an',roles:['cashier']},{employeeId:'chi',roles:['barista']},{employeeId:'binh',roles:['cashier'],checkedOutAt:iso('11:00')}];
 const open=E.staffing.openBaristas(team);assert.deepEqual(open,['minh','chi']);assert(E.staffing.independentPossible(open,'minh'));assert(!E.staffing.independentPossible(['chi'],'chi'));out('PASS staffing independence condition',{open,alone:false});
 // Engine FIFO actual (fake RT adapted to resolve increment sentinel during update, no rules).
 const G=makeFake({rt:{active_units_gieogieo:{tea:{A:{openedAt:iso('07:00'),unitBase:15,capacity:100,han:0},B:{openedAt:iso('08:00'),unitBase:85,capacity:100,han:0}},pearl:{U:{openedAt:iso('07:00'),unitBase:35,capacity:200,han:0},V:{openedAt:iso('08:00'),unitBase:165,capacity:200,han:0}}}}});
 const box=new Map(),outbox={all:async()=>[...box.values()].map(v=>structuredClone(v)),put:async e=>box.set(e.id,structuredClone(e)),del:async id=>box.delete(id)};
 const rootRef=()=>{let r=G.db.ref();return {...r,update:up=>r.update(Object.fromEntries(Object.entries(up).map(([k,v])=>[k,v&&v.__inc!==undefined?(Number(G.rtGet(k))||0)+v.__inc:v]))) }};
 const U=E.createEngine({storeId:'gg01',fstore:G.fstore,db:G.db,FieldValue,now:()=>at('09:00'),businessDate:()=>DAY,saleCore:true,saleOutbox:outbox,rootRef,increment:n=>({__inc:n})});
 const sell=async id=>{let r=await U.sale.sell({id,total:30000,need:{tea:10},needPrep:{pearl:20},data:{date:'26/12/2026',method:'TIỀN MẶT',total:30000}});await r.done;return r};
 const r1=await sell('b1'),r2=await sell('b2');const rt=p=>G.rtGet('active_units_gieogieo/'+p+'/unitBase');
 const rest=()=>[rt('tea/A'),rt('tea/B'),rt('pearl/U'),rt('pearl/V')];assert.deepEqual(rest(),[0,80,0,160]);out('PASS FIFO two bills across lots',{rest:rest(),allocation2:G.rtGet(r2.path).truKho});
 await (await U.sale.cancel({path:r2.path,gui:r2.gui,staff:'manager'})).done;assert.deepEqual(rest(),[5,85,15,165]);out('PASS cancel restores exact lots',{rest:rest(),state:G.rtGet(r2.path).trangThai});
 const r3=await sell('b3');assert.deepEqual(rest(),[0,80,0,160]);out('PASS resume sale',{rest:rest(),pending:await U.sale.pending()});
 // Put stock into expired first lots; next order must use later lots rather than the expired stock.
 await G.db.ref('active_units_gieogieo/tea/A').update({unitBase:15,han:at('08:00')});
 await G.db.ref('active_units_gieogieo/pearl/U').update({unitBase:35,han:at('08:00')});
 const r4=await sell('b4');assert.deepEqual(rest(),[15,70,35,140]);out('PASS expired lots skipped',{rest:rest(),allocation:G.rtGet(r4.path).truKho});
 
})().catch(e=>{console.error(e);process.exitCode=1});
