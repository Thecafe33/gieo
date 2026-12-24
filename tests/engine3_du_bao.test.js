'use strict';
// [E3-DỰ BÁO] phần tính thuần của engine3.v1.js: đọc bill thành giờ, học theo thứ, tự chấm, số mẻ, lô khó bán kịp hạn.
const F=require('../engine3.v1.js').forecast,M=require('../tools/automation/engine3_du_bao.js');
let dat=0,hong=0;const kiem=(t,d,x)=>{d?dat++:hong++;console.log((d?'ĐẠT ':'FAIL ')+t+(d?'':' — '+JSON.stringify(x)));};
const gan=(a,b,e)=>Math.abs(a-b)<=e,ngay=(n,q)=>({date:F.shift('2026-03-02',n),q});
(async()=>{
 // ── Bill → lượng theo giờ ──
 const r=(id,h,q,x)=>({id,prepId:'tc',type:'CONSUMPTION',qty:-q,createdAt:'2026-03-02T'+String(h-7).padStart(2,'0')+':10:00Z',...x});
 const huy=id=>({id:'reversal_'+id,prepId:'tc',type:'ADJUSTMENT',reversal:true,qty:40,createdAt:'2026-03-02T14:00:00Z'});
 kiem('giờ Việt Nam, cộng theo giờ',JSON.stringify(F.summarize([r('a',9,40),r('b',9,40),r('c',15,80)],'x').q)==='{"tc":{"9":80,"15":80}}',F.summarize([r('a',9,40)],'x'));
 kiem('bill huỷ trừ đúng giờ đã bán, không trừ giờ huỷ',JSON.stringify(F.summarize([r('a',9,40),r('b',9,40),huy('b')],'x').q)==='{"tc":{"9":40}}');
 kiem('huỷ hết thì ngày đó không có số',!F.summarize([r('b',9,40),huy('b')],'x').q.tc);
 kiem('một dòng đọc hai lần (bill + sổ) chỉ tính một',F.summarize([r('a',9,40),r('a',9,40)],'x').q.tc[9]===40);
 kiem('dòng nấu, đổ bỏ không tính là bán',!Object.keys(F.summarize([{...r('a',9,40),type:'WASTE'},{...r('n',9,-900),type:'PRODUCTION'}],'x').q).length);
 // ── Ít dữ liệu thì không tỏ ra biết ──
 const deu=n=>Array.from({length:n},(_,i)=>ngay(i,{tc:{9:300,14:400,18:300}}));
 let K=await F.learn(deu(5),F.shift('2026-03-02',5));kiem('5 ngày: chưa học, giữ cách cũ',K.use==='cu'&&!K.M&&K.state==='dang_hoc',K.why);
 K=await F.learn(deu(10),F.shift('2026-03-02',10));kiem('10 ngày: đang học, giữ cách cũ',K.use==='cu'&&K.state==='dang_hoc'&&K.M,K.why);
 K=await F.learn(deu(20),F.shift('2026-03-02',20));kiem('bán y hệt mỗi ngày: hai cách ngang nhau → giữ cách cũ',K.use==='cu'&&K.state==='da_cham'&&K.err<0.01,[K.err,K.errOld]);
 K=await F.learn([...deu(20),ngay(20,{}),ngay(21,{tc:{}})],F.shift('2026-03-02',22));kiem('ngày đóng cửa bị bỏ, không kéo mức bán xuống',K.days===20&&gan(K.M.items.tc.level,1000,1),K.days);
 // ── Học theo thứ ──
 const kb=M.KICH_BAN.find(k=>k.ten==='cuoi_tuan'),days=M.quan(kb,7,42),nay=F.shift('2026-03-02',42);K=await F.learn(days,nay);
 const f=K.M.store,tb=(f[1]+f[2]+f[3]+f[4])/4;
 kiem('nhận ra cuối tuần đông hơn (thật ×1,67)',f[6]/tb>1.35&&f[6]/tb<1.95,f);
 kiem('hơn cách cũ trên ngày để dành → dùng cách mới',K.use==='moi'&&K.err<K.errOld,[K.err,K.errOld,K.why]);
 // Không nhìn trộm tương lai: đổi ngày sau ngày bị chấm thì mô hình của ngày đó không đổi.
 const a=F.fit(F.prepare(days),days[30].date),b=F.fit(F.prepare([...days.slice(0,31),...days.slice(31).map(d=>({...d,q:{tc:{9:1e6}}}))]),days[30].date);
 kiem('chấm ngày nào chỉ học từ trước ngày đó',JSON.stringify(a)===JSON.stringify(b));
 // ── Trong ngày ──
 const t2=F.shift('2026-03-02',42),full=Object.fromEntries(Object.keys(K.M.items).map(id=>[id,F.demand(K,id,t2,0,{},1440,.5)]));
 const giua=k=>Object.fromEntries(Object.entries(full).map(([id,v])=>[id,v*k*(F.today(K.M,id,t2,840,{}).done)]));
 const thuong=F.today(K.M,'tran_chau',t2,840,giua(1)),dong=F.today(K.M,'tran_chau',t2,840,giua(1.6)),vang=F.today(K.M,'tran_chau',t2,840,giua(.5));
 kiem('bán đúng nhịp thì giữ dự báo; đông thì tăng, vắng thì giảm',gan(thuong.rest/(full.tran_chau*(1-thuong.done)),1,.02)&&dong.rest>thuong.rest*1.2&&vang.rest<thuong.rest*.8,[thuong.rest,dong.rest,vang.rest]);
 const lo=F.demand(K,'tran_chau',t2,840,giua(1),1440,.1),hi=F.demand(K,'tran_chau',t2,840,giua(1),1440,.9);
 kiem('khoảng: thấp < trung bình < cao',lo<thuong.rest&&thuong.rest<hi,[lo,thuong.rest,hi]);
 const ro=F.runout(K,'tran_chau',t2,840,giua(1),thuong.rest/2);kiem('giờ hết hàng: sớm nhất không muộn hơn trung bình',ro.early&&ro.mean&&ro.early<=ro.mean&&ro.early>=840,ro);
 // ── Số mẻ ──
 const prep={id:'tran_chau',batchYield:1000,shelfLifeType:'endOfDay'},o={prep,date:t2,nowMin:480,leadMin:45,used:{},stock:0,pending:0,cookedToday:false,pickRatio:M.chon};
 const c=F.cook(K,o);kiem('đầu ngày chưa có hàng → nên nấu, tròn 1/4 mẻ',c&&c.kind==='morning'&&c.ratio*4===Math.round(c.ratio*4)&&c.dayLow<c.dayEst&&c.dayEst<c.dayHigh,c);
 kiem('đủ hàng / đang nấu đủ → không nhắc',F.cook(K,{...o,stock:99999})===null&&F.cook(K,{...o,pending:99999})===null);
 kiem('gần đóng cửa → thôi nhắc',F.cook(K,{...o,nowMin:1290})===null);
 const t7=F.shift(t2,(6-F.dow(t2)+7)%7),nhieu=F.cook(K,{...o,date:t7}),it=F.cook(K,{...o,date:F.shift(t7,3)});
 kiem('thứ Bảy nấu nhiều hơn thứ Ba, có nói lý do',nhieu.qty>it.qty&&/thứ Bảy thường bán hơn/.test(nhieu.reasons.join()),[nhieu,it]);
 const ngan=F.cook(K,{...o,prep:{id:'suong_sao',batchYield:600,shelfLifeType:'hours',shelfLifeHours:12}}),ban=F.demand(K,'suong_sao',t2,525,{},525+720,.5);
 kiem('hàng hạn ngắn: không nấu quá lượng bán kịp (trừ khi 1/4 mẻ đã là ít nhất)',ngan&&(ngan.qty<=ban*1.35||ngan.ratio===.25),[ngan,ban]);
 // Hạn 2–12 giờ (soát 24/12): dùng đúng số giờ khai cho món; mẻ nhỏ nhất vẫn quá sức bán thì gợi ý mẻ nhỏ nhất, không nấu cả mẻ to.
 const theoHan=[2,4,8,12].map(h=>{const p={id:'tran_chau',batchYield:600,shelfLifeType:'hours',shelfLifeHours:h};return {h,sl:F.cook(K,{...o,prep:p}).qty,ban:F.demand(K,'tran_chau',t2,525,{},525+h*60,.5)};});
 kiem('hạn 2 / 4 / 8 / 12 giờ: không nấu quá lượng bán kịp, hạn dài hơn không nấu ít hơn',theoHan.every((x,i)=>x.sl<=x.ban&&x.sl>0&&(!i||x.sl>=theoHan[i-1].sl))&&theoHan[0].sl<theoHan[3].sl,theoHan);
 const to=F.cook(K,{...o,prep:{id:'tran_chau',batchYield:4000,shelfLifeType:'hours',shelfLifeHours:2}});kiem('hạn 2 giờ, mẻ to: chỉ gợi ý mẻ nhỏ nhất',to.ratio===.25&&to.capped,to);
 // Mẻ nhỏ, cần hơn 10 mẻ (review ed9cfd4): trước đây trả null nên hết hàng mà không nhắc.
 const nho=(Y,ty,h)=>F.cook(K,{...o,prep:{id:'tran_chau',batchYield:Y,shelfLifeType:ty,shelfLifeHours:h}}),ban2=F.demand(K,'tran_chau',t2,525,{},645,.5);
 kiem('mẻ nhỏ, hạn 2 giờ: vẫn nhắc, sát lượng bán kịp',[100,150].every(Y=>{const r=nho(Y,'hours',2);return r&&r.qty<=ban2&&r.qty>ban2-Y;}),[nho(100,'hours',2),nho(150,'hours',2),ban2]);
 kiem('mẻ nhỏ, hạn dài / cuối ngày: nhắc mức cao nhất 10 mẻ',nho(100,'days',0)?.ratio===10&&nho(100,'endOfDay',0)?.ratio===10,[nho(100,'days',0),nho(100,'endOfDay',0)]);
 const nguyen=M.chonSoMe((p,raw,dir,...r)=>M.CU.prepSugPickRatio(p,raw,dir,...r),10),Pn={batchInputs:[{itemId:'goi',qty:1}]},kho=[{id:'goi',unit:'cái'}];
 kiem('nguyên liệu phải dùng nguyên gói: 14,3 mẻ → 10 mẻ, 2,3 mẻ → 3 mẻ; chọn xuống giữ nguyên',nguyen(Pn,14.3,'up',kho,()=>true)===10&&nguyen(Pn,2.3,'up',kho,()=>true)===3&&nguyen(Pn,2.3,'down',kho,()=>true)===2&&nguyen(Pn,.3,'down',kho,()=>true)===null,[nguyen(Pn,14.3,'up',kho,()=>true),nguyen(Pn,2.3,'up',kho,()=>true)]);
 // Công thức cũ (dùng khi bộ dự báo chưa chứng minh được là hơn) cũng bị chặn theo đúng số giờ: tools/noi_kho/nau_du_bao.js.
 const nd=require('node:fs').readFileSync(require('node:path').join(__dirname,'../tools/noi_kho/nau_du_bao.js'),'utf8'),hanNganCu=new Function('prepSugPickRatio',nd.match(/function hanNganCu[\s\S]*?\n}\n/)[0]+'return hanNganCu;')(M.CU.prepSugPickRatio);
 const rem=Array.from({length:1441},(_,m)=>Math.max(0,Math.min(1,(1320-m)/840))),oCu=h=>({prep:{id:'x',batchYield:600,shelfLifeType:'hours',shelfLifeHours:h},rem,dest:1960,nDays:14,nowMin:480,used:0,stock:0,pending:0,leadMin:45,khoItems:[],isAtomic:()=>false});
 const cu=h=>{const x=oCu(h);return hanNganCu(M.CU.prepSugEvaluate(x),x);};
 kiem('công thức cũ: hạn 2 / 4 giờ bị chặn theo lượng bán kịp, hạn 24 giờ giữ nguyên',cu(2).qty<=280&&cu(4).qty<=560&&cu(4).qty>cu(2).qty&&cu(2).capped&&cu(24).qty===M.CU.prepSugEvaluate(oCu(24)).qty,[cu(2),cu(4),cu(24)]);
 kiem('món lạ, công thức thiếu sản lượng → không đoán',F.cook(K,{...o,prep:{id:'la',batchYield:1000}})===null&&F.cook(K,{...o,prep:{...prep,batchYield:0}})===null);
 // ── Lô khó bán kịp ──
 const x={id:'tran_chau',date:t2,nowMin:1200,used:giua(1),toMin:1440};
 kiem('tồn gấp nhiều lần lượng bán được → báo dư; vừa đủ → không báo',F.leftover(K,{...x,stock:9000}).atLeast>5000&&F.leftover(K,{...x,stock:50})===null);
 // ── Làm theo gợi ý thì hụt / đổ thế nào (bản ngắn; bản đủ: node tools/automation/engine3_du_bao.js) ──
 const mp=await M.moPhong({seeds:[83],chay:7,chi:['cuoi_tuan_vang']}),k=mp[0],chi=z=>3*z.hut/z.ban+z.do/z.ban;
 const ng=(await M.moPhong({seeds:[11],chay:7,chi:['cuoi_tuan'],han:Object.fromEntries(['kem_cheese','flan','thach','suong_sao','sot_cacao'].map(k=>[k,4]))}))[0];
 kiem('món hạn 4 giờ: hụt ít hơn cách cũ mà không đổ nhiều hơn',ng.moi.hut<ng.cu.hut&&ng.moi.do<=ng.cu.do*1.05,ng);
 kiem('quán giả lập cuối tuần vắng: sai ít hơn, hụt + đổ thấp hơn cách cũ',k.saiMoi<k.saiCu&&chi(k.moi)<chi(k.cu),k);
 console.log(`\n${dat} đạt, ${hong} hỏng`);process.exit(hong?1:0);
})();
