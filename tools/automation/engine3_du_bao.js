#!/usr/bin/env node
'use strict';
// CHẤM BỘ DỰ BÁO CỦA ENGINE 3 với cách «Nên nấu» của POS đang chạy (lấy nguyên hàm trong js/posgieo/pos_prep.v2.js).
//   node tools/automation/engine3_du_bao.js                       quán giả lập biết trước nhu cầu thật: sai số + thiếu / đổ khi làm theo gợi ý
//   node tools/automation/engine3_du_bao.js --kich-ban=deu,tang_dan   chỉ vài kịch bản (chia ra chạy song song cho nhanh)
//   node tools/automation/engine3_du_bao.js <bản kiểm toán kho>   chấm trên dữ liệu thật (file tải từ kiem_toan_kho.html) — chỉ đọc file
const fs=require('node:fs'),path=require('node:path'),acorn=require('acorn');
const F=require('../../engine3.v1.js').forecast;

// ── Cách cũ: đúng hàm POS đang chạy ──
const src=fs.readFileSync(path.join(__dirname,'../../js/posgieo/pos_prep.v2.js'),'utf8');
const lay=new Set(['PREP_SUG','prepSugProfile','prepSugDemand','prepSugRatioOk','prepSugPickRatio','prepSugEvaluate','prepDaySumFromRows','PREP_DAY_SUM_V','PREP_SPOIL_RE']);
const doan=acorn.parse(src,{ecmaVersion:'latest'}).body.filter(n=>n.type==='FunctionDeclaration'?lay.has(n.id.name):n.type==='VariableDeclaration'&&n.declarations.some(d=>lay.has(d.id.name))).map(n=>src.slice(n.start,n.end)).join('\n');
const CU=new Function('vnDate',doan+'\nreturn {PREP_SUG,prepSugProfile,prepSugDemand,prepSugPickRatio,prepSugEvaluate,prepDaySumFromRows};')(t=>new Date(t));
const chonSoMe=new Function(fs.readFileSync(path.join(__dirname,'../noi_kho/nau_du_bao.js'),'utf8').match(/function chonSoMe[\s\S]*?\n}\n/)[0]+'return chonSoMe;')();
const chonMoi=chonSoMe(CU.prepSugPickRatio,CU.PREP_SUG.maxRatio),chon=(prep,raw,dir)=>chonMoi(prep,raw,dir,[],()=>false);

function rng(seed){let a=seed>>>0;const u=()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};
 const n=()=>Math.sqrt(-2*Math.log(Math.max(1e-12,u())))*Math.cos(2*Math.PI*u());
 const pois=l=>{if(l>30)return Math.max(0,Math.round(l+Math.sqrt(l)*n()));let k=0,p=1;const e=Math.exp(-l);do{k++;p*=u();}while(p>e);return k-1;};return {u,n,pois};}
const START='2026-03-02',GIO=[0,0,0,0,0,0,0,2,5,7,7,8,9,8,8,10,11,10,8,7,6,4,1,0];
const MON=[ // phần / ngày, g / phần, 1 mẻ, hạn
 {id:'tran_chau',ban:60,g:40,me:1000,han:'day'},{id:'tra_den',ban:85,g:200,me:5000,han:'day'},{id:'tra_o_long',ban:35,g:200,me:3000,han:'day'},
 {id:'kem_cheese',ban:28,g:30,me:500,han:48},{id:'flan',ban:14,g:1,me:10,han:48,cuoiTuan:1.5},{id:'thach',ban:22,g:35,me:800,han:72},
 {id:'suong_sao',ban:9,g:50,me:600,han:48},{id:'sot_cacao',ban:12,g:25,me:500,han:120,chieu:1.6}
];
const KICH_BAN=[
 {ten:'deu',ghi:'Bán đều, không khác nhau giữa các thứ',thu:[1,1,1,1,1,1,1]},
 {ten:'cuoi_tuan',ghi:'Thứ Bảy, Chủ nhật đông gấp rưỡi',thu:[1.5,.9,.85,.9,.95,1.05,1.5]},
 {ten:'cuoi_tuan_vang',ghi:'Quán văn phòng: cuối tuần vắng một nửa',thu:[.5,1.1,1.1,1.15,1.1,1.1,.55]},
 {ten:'tang_dan',ghi:'Cuối tuần đông vừa, khách tăng dần 1,5% mỗi ngày',thu:[1.25,.95,.9,.95,1,1.05,1.25],tang:.015},
 {ten:'that_thuong',ghi:'Ngày đông ngày vắng thất thường (mưa, sự kiện)',thu:[1.2,1,.9,1,1,1,1.2],nhieu:.35}
];
function quan(kb,seed,soNgay){
 const R=rng(seed),days=[],gio=GIO.map(x=>x/GIO.reduce((a,b)=>a+b,0));
 for(let d=0;d<soNgay;d++){
  const date=F.shift(START,d),w=F.dow(date),chung=kb.thu[w]*Math.pow(1+(kb.tang||0),d)*Math.exp((kb.nhieu||.1)*R.n()),q={};
  for(const m of MON){
   const cs=(w===0||w===6)&&m.cuoiTuan?m.cuoiTuan:1,s=gio.map((x,h)=>x*(m.chieu&&h>=14?m.chieu:1)),T=s.reduce((a,b)=>a+b,0),rieng=Math.exp(.08*R.n());
   const a=s.map(x=>R.pois(m.ban*chung*cs*rieng*x/T)*m.g);q[m.id]=Object.fromEntries(a.map((v,h)=>[h,v]).filter(([,v])=>v>0));
  }
  days.push({date,q});
 }
 return days;
}
const tongCu=d=>{const h=new Array(24).fill(0),prep=[];for(const [p,o] of Object.entries(d.q)){let c=0;for(const [i,v] of Object.entries(o)){h[i]+=v;c+=v;}prep.push({p,c});}return {date:d.date,h,prep};};

// Một ngày bán: cứ 30 phút xem gợi ý, nhân viên làm đúng gợi ý, mẻ xong sau 45 phút. Hụt = khách gọi mà không còn; đổ = quá hạn.
function chayNgay(goiY,d,lo,kq,ngayMs){
 const LEAD=45,cho=[],used={},nau={};
 const hanCua=m=>HAN[m.id]??m.han;
 for(let t=7*60;t<23*60;t+=10){
  for(const c of cho.filter(c=>c.t<=t)){lo[c.id].push({q:c.q,het:c.het});cho.splice(cho.indexOf(c),1);}
  const now=ngayMs+t*60000;
  for(const m of MON){const L=lo[m.id];for(const x of L.filter(x=>x.het<=now)){kq.do+=x.q/m.g;L.splice(L.indexOf(x),1);}}
  if(t%30===0)for(const m of MON){
   const stock=lo[m.id].reduce((s,x)=>s+x.q,0),pending=cho.filter(c=>c.id===m.id).reduce((s,c)=>s+c.q,0);
   const han=hanCua(m),prep={id:m.id,batchYield:m.me,shelfLifeType:han==='day'?'endOfDay':'hours',shelfLifeHours:han==='day'?0:han};
   const r=goiY({prep,date:d.date,nowMin:t,leadMin:LEAD,used,stock,pending,cookedToday:!!nau[m.id],pickRatio:chon});
   if(r){nau[m.id]=true;kq.me++;cho.push({id:m.id,t:t+LEAD,q:r.qty,het:han==='day'?ngayMs+1440*60000:now+(LEAD+han*60)*60000});}
  }
  const h=Math.floor(t/60);
  for(const m of MON){
   let can=(d.q[m.id]?.[h]||0)/6;kq.ban+=can/m.g;const L=lo[m.id].sort((a,b)=>a.het-b.het);
   let lay=can;while(lay>1e-9&&L.length){const x=Math.min(lay,L[0].q);L[0].q-=x;lay-=x;if(L[0].q<1e-9)L.shift();}
   kq.hut+=lay/m.g;used[m.id]=(used[m.id]||0)+can;
  }
 }
 for(const m of MON)if(hanCua(m)==='day'){kq.do+=lo[m.id].reduce((s,x)=>s+x.q,0)/m.g;lo[m.id]=[];}
}
let HAN={};   // {món: số giờ} — thử hạn dùng khác bảng MON
const trong=()=>({ban:0,hut:0,do:0,me:0});
async function moPhong({seeds=[11,23,37],hoc=35,chay=21,chi=null,han={}}={}){
 HAN=han;
 const ra=[];
 for(const kb of KICH_BAN.filter(k=>!chi||chi.includes(k.ten))){
  const cu=trong(),moi=trong();let e=0,eo=0,dem=0,hon=0,phu=0,ms=0;
  for(const seed of seeds){
   const days=quan(kb,seed*101,hoc+chay),loCu=Object.fromEntries(MON.map(m=>[m.id,[]])),loMoi=Object.fromEntries(MON.map(m=>[m.id,[]]));
   for(let i=hoc;i<hoc+chay;i++){
    const d=days[i],T=Date.now(),K=await F.learn(days.slice(0,i),d.date);ms=Math.max(ms,Date.now()-T);
    e+=K.err;eo+=K.errOld;phu+=K.cover80;dem++;if(K.use==='moi')hon++;
    const sums=days.slice(Math.max(0,i-17),i-3).map(tongCu),hist=CU.prepSugProfile(sums);   // POS cũ bỏ 3 ngày gần nhất
    const gCu=o=>{const dm=CU.prepSugDemand(sums,o.prep.id);return CU.prepSugEvaluate({...o,rem:hist.rem,dest:dm.d,nDays:dm.n,used:o.used[o.prep.id]||0,khoItems:[],isAtomic:()=>false});};
    const nMs=Date.parse(d.date+'T00:00:00Z');chayNgay(gCu,d,loCu,cu,nMs);chayNgay(o=>K.use==='moi'?F.cook(K,o):gCu(o),d,loMoi,moi,nMs);
   }
  }
  ra.push({ten:kb.ten,ghi:kb.ghi,saiCu:eo/dem,saiMoi:e/dem,phu80:phu/dem,ngayDungMoi:hon/dem,cu,moi,ms});
 }
 return ra;
}
const pc=x=>(x*100).toFixed(1).replace('.',',')+'%';
function inMoPhong(ra){
 console.log('Quán giả lập — «hụt» và «đổ» tính trên số phần khách gọi, nhân viên làm đúng gợi ý.\n');
 for(const r of ra)console.log(`${r.ghi}\n   sai số dự báo: cũ ${pc(r.saiCu)} → mới ${pc(r.saiMoi)} · khoảng 80% trúng ${pc(r.phu80)} · dùng cách mới ${pc(r.ngayDungMoi)} số ngày · học lâu nhất ${r.ms} ms\n   hụt: cũ ${pc(r.cu.hut/r.cu.ban)} → mới ${pc(r.moi.hut/r.moi.ban)} · đổ: cũ ${pc(r.cu.do/r.cu.ban)} → mới ${pc(r.moi.do/r.moi.ban)} · số mẻ: ${r.cu.me} → ${r.moi.me}`);
}
async function duLieuThat(file){
 const raw=JSON.parse(fs.readFileSync(file,'utf8')),docs=raw.docs||raw,theo={},ten={};
 for(const [k,v] of Object.entries(docs)){
  if(/^prep_transactions_gieogieo/.test(k)&&v.businessDate)(theo[v.businessDate]=theo[v.businessDate]||[]).push({id:k.split('/').pop(),...v});
  if(/^prep_items_gieogieo/.test(k))ten[k.split('/').pop()]=v.name;
 }
 const days=Object.keys(theo).sort().map(d=>F.summarize(theo[d],d)).filter(d=>Object.keys(d.q).length);
 if(!days.length)throw Error('File không có sổ bán thành phẩm');
 const mai=F.shift(days.at(-1).date,1);console.log(days.length+' ngày bán, '+days[0].date+' → '+days.at(-1).date);
 let e=0,eo=0,n=0,m=0;for(let i=14;i<=days.length;i++){const K=await F.learn(days.slice(0,i),i<days.length?days[i].date:mai);if(K.err===null)continue;e+=K.err;eo+=K.errOld;n++;if(K.use==='moi')m++;}
 if(!n)return console.log('Chưa đủ '+F.LIMITS.minProof+' ngày để chấm.');
 console.log(`Sai số trung bình: cách cũ ${pc(eo/n)} → cách mới ${pc(e/n)}; cách mới được chọn ${m}/${n} ngày.`);
 const K=await F.learn(days,mai);console.log(`Hiện tại: ${K.use==='moi'?'dùng cách mới':'dùng cách cũ'} (${K.why}). Dự báo ${mai}:`);
 for(const id of Object.keys(K.M.items))console.log('  '+(ten[id]||id)+': '+Math.round(F.demand(K,id,mai,0,{},1440,.5))+' ('+Math.round(F.demand(K,id,mai,0,{},1440,.1))+'–'+Math.round(F.demand(K,id,mai,0,{},1440,.9))+')');
}
module.exports={moPhong,quan,KICH_BAN,MON,CU,chon,chonSoMe,F};
const co=(process.argv.find(a=>a.startsWith('--kich-ban='))||'').split('=')[1];
if(require.main===module)(process.argv[2]&&!process.argv[2].startsWith('--')?duLieuThat(process.argv[2]):moPhong({chi:co?co.split(','):null}).then(inMoPhong)).catch(e=>{console.error(e.message);process.exit(1);});
