// Góp ý của chủ dự án sau khi bấm thử (24/12) — dung_v35.js gọi trên vỏ quầy mới.
//   1 check-in hiện rõ ngay ô PIN · 2 hộp dán tem gia hạn · 3 các bước của giỏ nằm sát đáy · 4 chỉ hỏi đá ly chưa có đá
//   5 tên khách nổi bật · 6 một ly thì không tách bill · 7 một ly thì khỏi chọn ly khi thêm topping · 8 topping bổ sung nằm dưới món
//   13 thông báo không che nút sidebar · 14 sidebar vẽ sẵn, chạm là trượt
//   9 đơn tính riêng thêm topping được · 10 một kiểu ô chọn · 11 ly 0đ không thành một lần thu · 12 chỉ hiện món tặng chọn được
'use strict';
exports.vo = s => {
  const doi = (cu, moi, lan = 1) => {
    const n = s.split(cu).length - 1;
    if (n !== lan) throw new Error(`Góp ý 24/12: cần ${lan} chỗ, thấy ${n}: ${cu.slice(0, 90)}`);
    s = s.split(cu).join(moi);
  };

  // ── 1. Check-in ──
  doi('function veCa(){\n', `// Vừa check-in / check-out: ô PIN đổi thành thẻ xác nhận, chạm vào thì nhập tiếp cho người khác.
let cinXong=null;
function cinBao(ten,ra){cinXong={ten,ra:!!ra,luc:Date.now()}}
const cinHien=()=>cinXong&&Date.now()-cinXong.luc<120000;
function cinMo(){cinXong=null;const o=$('cin-o');if(!o)return;o.classList.remove('xong','ra');const b=o.querySelector('.cin-bao');if(b)b.remove();$('cin-pin').focus()}
function veCa(){
`);
  doi(`<div class="o-nhap pin-o" id="cin-o" style="margin-top:12px"><input id="cin-pin"`, `<div class="o-nhap pin-o \${cinHien()?'xong'+(cinXong.ra?' ra':''):''}" id="cin-o" style="margin-top:12px"><input id="cin-pin" oninput="if(cinXong){cinXong=null;$('cin-o').classList.remove('xong','ra')}"`);
  doi(`style="letter-spacing:.2em;font-size:18px"></div><div class="loi-chu" id="cin-loi">`, `style="letter-spacing:.2em;font-size:18px">\${cinHien()?\`<button type="button" class="cin-bao" onclick="cinMo()"><i>\${TICK}</i><span><b>\${esc(cinXong.ten)} đã check-\${cinXong.ra?'out':'in'}</b><small>\${hm(cinXong.luc)} · người khác chạm vào đây để nhập PIN</small></span></button>\`:''}</div><div class="loi-chu" id="cin-loi">`);
  doi("function pinNv(){const v=$('cin-pin').value;", "function pinNv(){const v=$('cin-pin').value;if(!v&&cinHien()){cinMo();return null}");
  doi("toast('Đã check-in · '+t);veCa()}", 'cinBao(t);veCa()}');
  doi('function moCa(){veCa();', 'function moCa(){cinXong=null;veCa();');

  // ── 4. Đá: giữ đá đã chọn, chỉ hỏi ly chưa có ──
  doi('if(co){co.sl++;co.ice=[]}else', 'if(co)co.sl++;else');
  doi("l.sl+=d;if(l.sl<=0)gio=gio.filter(x=>x.k!==k);l.ice=[];veGio()}", `l.sl+=d;if(l.sl<=0)gio=gio.filter(x=>x.k!==k);else if(d<0)botDa(l);veGio()}
// Bớt ly: bỏ ly chưa chọn đá trước. Dòng có nhiều loại đá thì không biết khách bỏ ly nào → hỏi lại riêng dòng đó.
function botDa(l){const co=l.ice.filter(Boolean);if(co.length<=l.sl)l.ice=co;else l.ice=co.every(m=>m===co[0])?co.slice(0,l.sl):[]}`);
  doi('if(!can.length)return moDa(false);', 'if(!can.length)return hoiDa();');
  doi("function xongTuTp(){dongLop('o-tutp1');moDa(false)}", "function xongTuTp(){dongLop('o-tutp1');hoiDa()}");
  doi("function moDa(tuMH){daNext=tuMH?'sua':'tt';daTungLy=false;", `const thieuDa=()=>cups().filter(c=>!c.l.ice[c.n]);
let daDs=[];                                              // những ly đang hỏi: «Sửa đá» = cả đơn, còn lại chỉ ly chưa có đá
function hoiDa(){thieuDa().length?moDa(false):xongDa()}
function hoiDaQua(sau){if(!thieuDa().length)return sau&&sau();daNext='qua';daSau=sau;daTungLy=false;daDs=thieuDa();veDa();moLop('o-da')}   // ly tặng thêm ở màn Thanh toán
let daSau=null;
const tenDa=ds=>{const g={};ds.forEach(c=>{const t=c.l.ten+' '+c.l.size;g[t]=(g[t]||0)+1});return Object.entries(g).map(([t,n])=>(n>1?n+'× ':'')+t).join(', ')};
function moDa(tuMH){daNext=tuMH?'sua':'tt';daTungLy=false;daDs=tuMH?cups():thieuDa();`);
  doi('function veDa(){const ds=cups();', "function veDa(){const ds=daDs,moi=daNext!=='sua'&&ds.length<soLy();");
  doi('<div class="pp-tieu">Khách muốn đá thế nào?</div><div class="pp-phu">${ds.length} ly nước · hỏi khách rồi chọn</div>',
    "<div class=\"pp-tieu\">${moi?'Ly mới thêm: đá thế nào?':'Khách muốn đá thế nào?'}</div><div class=\"pp-phu\">${moi?esc(tenDa(ds))+' · các ly trước giữ nguyên':ds.length+' ly nước · hỏi khách rồi chọn'}</div>");
  doi('<button class="lien" onclick="daTungLy=true;veDa()">Mỗi ly khác nhau? Chọn từng ly ›</button>`;return}', '${ds.length>1?\'<button class="lien" onclick="daTungLy=true;veDa()">Mỗi ly khác nhau? Chọn từng ly ›</button>\':\'\'}`;return}');
  doi("function daCaDon(m){gio.forEach(l=>{l.ice=Array(l.sl).fill(m)});xongDa()}", 'function daCaDon(m){daDs.forEach(c=>{c.l.ice[c.n]=m});xongDa()}');
  doi("function xongDa(){dongLop('o-da');", "function xongDa(){dongLop('o-da');if(daNext==='qua'){daNext=null;veTT();const f=daSau;daSau=null;return f&&f()}");
  doi("veMenu();veTT();if(quaKieu==='km')setTimeout(kiemTangTp,260)}   //", "veMenu();veTT();const km=quaKieu==='km';setTimeout(()=>hoiDaQua(km?()=>setTimeout(kiemTangTp,260):null),260)}   //");

  // ── 5. Tên khách ──
  doi('<b>${esc(khach.ten)}${khach.moi?\' · thành viên mới\':\'\'}</b><small>${khach.so} · ${khach.tem}/6 tem</small></span>', '<b class="ten-kh">${esc(khach.ten)}</b><small>${khach.so}${khach.moi?\' · thành viên mới\':\'\'} · ${khach.tem}/6 tem</small></span>');
  doi('<b>${k.slice(0,i)}<em>${so}</em>${k.slice(i+so.length)}</b><small>${esc(KHACH[k].ten)}</small>', '<b class="ten-kh">${esc(KHACH[k].ten)}</b><small>${k.slice(0,i)}<em>${so}</em>${k.slice(i+so.length)}</small>');
  doi("<b>${k?k+'<br>':''}${esc(d.phone||'Khách vãng lai')}</b>", "${k?`<b class=\"ten-kh\">${k}</b><span class=\"so-kh\">${esc(d.phone)}</span>`:`<b>${esc(d.phone||'Khách vãng lai')}</b>`}");

  // ── 6. Một ly thì không có gì để tách ──
  doi('<div class="muc" onclick="moTach()">', '<div class="muc" id="muc-tach" onclick="moTach()">');
  doi('<b>Tách bill</b><small>Chia bill cho từng khách</small>', '<b>Tách bill</b><small id="tach-chu">Chia bill cho từng khách</small>');
  doi('function moTach(){if(chanTangTp())return;', "function moTach(){if(lyTra()<2)return;if(chanTangTp())return;");
  doi("$('gat-app').classList.toggle('on',app);veGy()\n}", "$('gat-app').classList.toggle('on',app);veGy();\n  const mot=lyTra()<2;$('muc-tach').classList.toggle('khoa',mot);$('muc-tach').setAttribute('aria-disabled',mot);$('tach-chu').textContent=mot?(soLy()<2?'Cần từ 2 ly trở lên':'Cần từ 2 ly phải trả tiền'):'Chia bill cho từng khách'\n}");

  // ── 7. Bill một ly: vào thẳng chọn topping ──
  doi("AD={buoc:1,ly:null,tops:{},ht:'TIỀN MẶT',dua:0};", "const mot=lyCuaDon(donOf(deId)).length===1;AD={buoc:mot?2:1,ly:mot?0:null,tops:{},ht:'TIỀN MẶT',dua:0};");
  doi('<div class="pp-tieu"><span class="lui" onclick="AD.buoc=1;veAddon()">‹ Chọn topping</span></div><div class="pp-phu">Ly ${AD.ly+1}/${ds.length} · ${esc(c.it.ten)}',
    '<div class="pp-tieu">${ds.length>1?\'<span class="lui" onclick="AD.buoc=1;veAddon()">‹ Chọn topping</span>\':\'Thêm topping\'}</div><div class="pp-phu">${ds.length>1?`Ly ${AD.ly+1}/${ds.length} · `:\'\'}${esc(c.it.ten)}');
  doi('<small>Chọn một ly để bổ sung. Giữ nguyên bill gốc.</small>', "<small>${ly.length>1?'Chọn một ly để bổ sung':'Thêm vào ly này'}. Giữ nguyên bill gốc.</small>");

  // ── 8. Topping bổ sung là nhánh con của đúng ly đã thêm ──
  doi('function monBill(its){return its.map((it,i)=>`<div class="mon-b">', `// Topping thêm sau khi bấm bill: thụt vào dưới món, màu riêng. \`ds\` = các lần bổ sung, seq = số thứ tự ly trong đơn (như trên tem).
function bsDong(a,nhieu){return a.tops.map((t,i)=>\`<div class="bs-t"><span>+ \${esc(t.ten)}\${t.sl>1?' ×'+t.sl:''}</span>\${i?'':\`<b>+\${fmt(a.amount)}</b>\`}</div>\`).join('')
  +\`<small>\${nhieu?\`Ly \${a.seq}/\${a.tongLy} · \`:''}Thêm lúc \${hm(a.at)} · \${PT_TEN[a.method]||esc(a.method)}\${a.method==='TIỀN MẶT'&&a.change>0?\` (đưa \${fmt(a.cashGiven)}, thối \${fmt(a.change)})\`:''}</small>\`}
function monBill(its,bs=[]){let dau=0;return its.map((it,i)=>{const tu=dau;dau+=it.sl;const con=bs.filter(a=>(a.seq>tu||!i)&&(a.seq<=dau||i===its.length-1));
  return \`<div class="mon-b\${con.length?' co-bs':''}">`);
  doi("*it.sl)}</span></div>`).join('')}\nfunction conPhutAddon", "*it.sl)}</span></div>${con.length?`<div class=\"bs-nhom\">${con.map(a=>`<div class=\"bs-l\">${bsDong(a,it.sl>1)}</div>`).join('')}</div>`:''}`}).join('')}\nfunction conPhutAddon");
  doi(".join(''):monBill(d.items)}</div>", ".join(''):monBill(d.items,d.addons)}</div>");
  { const a = s.indexOf('  ${d.addons.length?`<div class="the"><div class="the-t"><b style="color:#1d4ed8">Đã bổ sung sau khi bấm bill</b>'), b = s.indexOf('  <div class="meta3">', a);
    if (a < 0 || b < 0) throw new Error('Góp ý 24/12: không thấy thẻ «Đã bổ sung»');
    s = s.slice(0, a) + s.slice(b); }

  // ── 9. Đơn tính riêng cũng thêm topping sau bill được ──
  // Mỗi ly của một lần thu nhớ `seq` = số thứ tự ly trong đơn (đúng số trên tem) để biết topping thêm thuộc nhóm nào.
  doi("{ten:c.l.ten,size:c.l.size,gia:c.gia,sl:1,da:'c',tops:[]}));\n      return {method:l.method", "{seq:soLyTach(c),ten:c.l.ten,size:c.l.size,gia:c.gia,sl:1,da:'c',tops:[]}));\n      return {method:l.method");
  doi('function taoDon(cach,thua,ck){', `// Dòng món lẫn đá thì tem xếp ly theo loại đá (như N.dongBill) → đếm theo đúng thứ tự đó.
function soLyTach(c){let truoc=0;for(const l of gio){if(l===c.l)break;truoc+=l.sl}
  const da=Array.from({length:c.l.sl},(_,i)=>c.l.ice[i]||'c'),loai=[...new Set(da)],thu=da.map((m,i)=>i).sort((a,b)=>loai.indexOf(da[a])-loai.indexOf(da[b])||a-b);
  return truoc+thu.indexOf(+c.id.slice(c.l.k.length+1))+1}
function taoDon(cach,thua,ck){`);
  doi('function conPhutAddon(d){if(d.groups||d.bs)return 0;', `// Ly của từng nhóm thu, kèm đá và topping gốc lấy từ dòng món. Đơn cũ chưa có seq: ghép theo tên món + size.
function lyNhom(d){const ds=lyCuaDon({...d,addons:[]}),con=new Set(ds.map((_,i)=>i+1));
  d.groups.forEach(g=>g.items.forEach(x=>con.delete(x.seq)));
  return d.groups.map(g=>g.items.map(x=>{let seq=x.seq;if(!seq){seq=[...con].find(n=>ds[n-1].it.ten===x.ten&&ds[n-1].it.size===x.size)||0;con.delete(seq)}
    const c=ds[seq-1];return {...x,seq,...(c?{da:c.it.da,tops:c.it.tops.map(t=>({...t,gia:0}))}:{})}}))}   // giá ly của nhóm đã gồm topping gốc
function billNhom(its,adds){return monBill(its,adds.flatMap(a=>{const i=its.findIndex(x=>x.seq===a.seq);return i<0?[]:[{...a,seq:i+1}]}))}
function conPhutAddon(d){if(d.bs)return 0;`);
  doi('${d.groups?d.groups.map(g=>`<div class="nhom-b', '${d.groups?d.groups.map((g,gi)=>`<div class="nhom-b');
  doi('</span></div>${monBill(g.items)}${g.cashGiven?', '</span></div>${billNhom(lyNhom(d)[gi],d.addons)}${g.cashGiven?');
  doi("function veAddon(){const d=donOf(deId),ds=lyCuaDon(d),h=$('addon-hop');", "function veAddon(){const d=donOf(deId),ds=lyCuaDon(d),h=$('addon-hop'),nhom=d.groups?lyNhom(d):[];\n  const cuaNhom=n=>{const g=nhom.findIndex(its=>its.some(x=>x.seq===n));return g<0?(d.groups?'Ly tặng · ':''):`Nhóm ${g+1} · ${PT_TEN[d.groups[g].method]} · `};");
  doi("${c.it.size}</b><small>${c.it.tops.length?c.it.tops.map(t=>esc(t.ten)).join(', '):'Chưa có topping'}</small></span><svg class=\"ico mui\"", "${c.it.size}</b><small>${cuaNhom(i+1)}${c.it.tops.length?c.it.tops.map(t=>esc(t.ten)).join(', '):'Chưa có topping'}</small></span><svg class=\"ico mui\"");

  // ── 11. Ly 0đ không phải một khoản thu: không đưa vào tách bill, trên bill nằm riêng ở «Ly tặng» ──
  doi('let tachDs=[],tachLan=[];', 'let tachDs=[],tachLan=[],tachTang=[];\nconst lyTra=()=>gio.reduce((a,l)=>a+(giaLy(l)>0?l.sl:0),0);');
  doi('if(tachDs.length)tachDs[tachDs.length-1].gia+=', "tachTang=tachDs.filter(c=>!(c.gia>0));tachDs=tachDs.filter(c=>c.gia>0);if(!tachDs.length)return toast('Đơn 0đ, không có gì để tách');tachDs[tachDs.length-1].gia+=");
  doi("<span>${fmt(c.gia)}</span></div>`}).join('');\n  const chon=tachDs", "<span>${fmt(c.gia)}</span></div>`}).join('')+tachTang.map(c=>`<div class=\"tach tang\"><span class=\"tick\"></span><span class=\"chu\"><b>${esc(c.l.ten)}</b><small>${c.l.size} · ly tặng, không phải thu tiền</small></span><span>0đ</span></div>`).join('');\n  const chon=tachDs");
  doi("`:''}</div>`).join(''):monBill(d.items,d.addons)}</div>", "`:''}</div>`).join('')+billTang(d):monBill(d.items,d.addons)}</div>");
  doi('function conPhutAddon(d){', `function lyTang(d){const da=new Set(lyNhom(d).flat().map(x=>x.seq));return lyCuaDon({...d,addons:[]}).flatMap((c,i)=>da.has(i+1)?[]:[{...c.it,sl:1,seq:i+1}])}
function billTang(d){const ds=lyTang(d);return ds.length?\`<div class="nhom-b tang"><div class="dau"><span>Ly tặng · \${ds.length} món</span><span>0đ</span></div>\${billNhom(ds,d.addons)}</div>\`:''}
function conPhutAddon(d){`);
  doi("else{moCK(tongCuoi(),ck=>xongDon('Chuyển khoản',0,ck))}}", "else if(!(tongCuoi()>0)){pt=null;veTT();toast('Đơn 0đ, không có gì để chuyển khoản · chọn Tiền mặt để xong bill')}else{moCK(tongCuoi(),ck=>xongDon('Chuyển khoản',0,ck))}}");

  // ── 13. Thông báo ở màn bán bắt đầu sau nút sidebar ──
  doi("const r=pill.getBoundingClientRect(),d=$('dt').getBoundingClientRect();cl=Math.max(0,r.left-d.left-20)+'px';", "const r=pill.getBoundingClientRect(),d=$('dt').getBoundingClientRect();cl=Math.max(0,r.left-d.left-(trai||20))+'px';");
  doi("  if(t.classList.contains('an')){   // mọc từ viên header", `  let trai=0;
  if(manHienTai==='m-ban'){const m=document.querySelector('.p-menu').getBoundingClientRect(),d=$('dt').getBoundingClientRect();if(m.width&&m.bottom>d.top+16)trai=m.right-d.left+8}
  t.style.left=trai?trai+'px':'';
  if(t.classList.contains('an')){   // mọc từ viên header`);

  // ── 14. Sidebar: tấm đã vẽ nằm chờ ngoài mép trái, chạm là trượt (trước đây mỗi lần mở dựng lại danh sách và vẽ cả tấm) ──
  doi('<div class="an" id="o-sdb">', '<div class="an" id="o-sdb" inert>');
  doi("clearTimeout(_dong[id]);e.classList.remove('dang-dong');if(!e.classList.contains('an'))return;", "clearTimeout(_dong[id]);e.classList.remove('dang-dong');if(id==='o-sdb')e.inert=false;if(!e.classList.contains('an'))return;");
  doi("e.classList.add('dang-dong');_dong[id]=", "e.classList.add('dang-dong');if(id==='o-sdb')e.inert=true;_dong[id]=");
  doi("  $('sdb-ds').innerHTML=SD.map(", "  const ds=SD.map(");
  doi(`</svg>'}</div>\`}).join('')}
veSdb();`, `</svg>'}</div>\`}).join('');if(ds!==_sdbCu)$('sdb-ds').innerHTML=_sdbCu=ds}
veSdb();`);
  doi('function veSdb(){', "let _sdbCu='';\nfunction veSdb(){");

  // Mở ngay lúc ngón tay chạm xuống, không đợi nhấc lên; cú «click» theo sau của chính lần chạm đó không được đóng lại tấm vừa mở.
  doi(`<div class="p-trang p-menu" onclick="veSdb();moLop('o-sdb')">`, `<div class="p-trang p-menu" role="button" aria-label="Mở menu" onpointerdown="if(event.pointerType!=='mouse')moSdb()" onclick="moSdb()">`);
  doi(`<div class="nen-sdb" onclick="dongLop('o-sdb')">`, `<div class="nen-sdb" onclick="if(performance.now()-_sdbLuc>350)dongLop('o-sdb')">`);
  doi("let _sdbCu='';", "let _sdbCu='',_sdbLuc=-1e9;\nfunction moSdb(){if($('o-sdb').classList.contains('an')||$('o-sdb').classList.contains('dang-dong'))_sdbLuc=performance.now();veSdb();moLop('o-sdb')}");
  doi('function moMan(id){', 'function moMan(id){setTimeout(()=>veSdb(),420);');       // đổi màn xong thì vẽ sẵn mục đang chọn

  // ── 12. Chọn ly tặng: chỉ hiện món được chọn (bản nối kho làm ở noi_menu.v1.js) ──
  doi("$('qua-ds').innerHTML=MENU.slice(0,7).map(m=>{const chan=kieu==='tem'&&m.M>35000;", "$('qua-ds').innerHTML=MENU.slice(0,7).filter(m=>!(kieu==='tem'&&m.M>35000)).map(m=>{const chan=false;");

  // ── 10. Một kiểu ô chọn duy nhất: không chép kiểu riêng của từng <select>, khung bọc ngoài nhường viền và mũi tên ──
  doi("b.className=(s.className+' chon-nut').trim();b.style.cssText=s.style.cssText;", "b.className='chon-nut';['flex','minWidth','margin','marginTop','marginBottom'].forEach(k=>b.style[k]=s.style[k]);");
  doi('border:1px solid #dfe5ec;border-radius:18px;background:#fff;color:#111;font-family:inherit;font-size:16px;text-align:left;cursor:pointer}\n', 'border:1px solid #dfe5ec;border-radius:18px;background:#fff;color:#111;font-family:inherit;font-size:17px;line-height:1.25;text-align:left;cursor:pointer}\n.chon-nut{min-height:56px}\n:is(.hh-sel,.wal-input-group):has(>.chon-nut){display:block!important;min-height:0!important;padding:0!important;border:0!important;background:none!important;box-shadow:none!important}\n:is(.hh-sel,.wal-input-group):has(>.chon-nut)::after{display:none!important}\n');

  // ── 2. Hộp dán tem gia hạn (phần chạy ở noi_han.v1.js) ──
  doi('<div class="pp an" id="o-chan"', `<div class="pp an" id="o-dan"><div class="pp-hop pp-giua">
  <div class="pp-tieu">Dán tem gia hạn</div><div class="pp-phu" id="dan-phu"></div>
  <div class="dan-tem" id="dan-tem"></div>
  <div class="dan-bao" id="dan-bao" role="status"></div>
  <button class="nut" id="dan-in">In tem gia hạn</button>
  <button class="nut trang" id="dan-xong" style="margin-top:10px" disabled>Đã dán tem</button>
  <button class="lien" id="dan-sau">Đang bận · để dán sau</button>
</div></div>
<div class="pp an" id="o-chan"`);

  // ── Kiểu ──
  const CSS = `<style id="gop-y-24-12">
/* Dòng «Lan phụ trách mở ca» ở đầu các màn đầu ca (noi_ca) */
.mo-ai{display:flex;align-items:center;gap:10px;margin:2px 0 14px;padding:8px 10px 8px 8px;border-radius:999px;background:#fff;font-size:15px}
.mo-ai i{width:34px;height:34px;border-radius:50%;background:var(--c);color:#fff;display:grid;place-items:center;font-style:normal;font-size:14px;flex:none}
.mo-ai span{flex:1;min-width:0}
/* 3. Giỏ và các bước sau giỏ (mấy ly, topping, đá, topping tặng, ly tặng, thêm topping sau bill) là quy trình: nằm sát đáy.
      Hộp hỏi / báo vẫn ở giữa màn. */
#o-gio,#o-tp,#o-soly,#o-da,#o-tutp1,#o-tutp2,#o-free1,#o-free2,#o-qua,#o-addon{align-items:flex-end;padding:0}
:is(#o-gio,#o-tp,#o-soly,#o-da,#o-tutp1,#o-tutp2,#o-free1,#o-free2,#o-qua,#o-addon)>.pp-hop{border-radius:44px 44px 0 0;padding-bottom:calc(26px + env(safe-area-inset-bottom));animation:hop-truot .28s cubic-bezier(.2,.9,.25,1)}
.dang-dong:is(#o-gio,#o-tp,#o-soly,#o-da,#o-tutp1,#o-tutp2,#o-free1,#o-free2,#o-qua,#o-addon)>.pp-hop{animation:hop-xuong .2s ease-in forwards}
/* 1. Check-in xong */
#cin-o{position:relative}
#cin-o.xong{background:#e7f6ec;box-shadow:inset 0 0 0 2px #15803d;min-height:64px}
#cin-o.xong input{opacity:0}
#cin-o.xong.ra{background:#eef1f5;box-shadow:inset 0 0 0 2px #475569}
.cin-bao{position:absolute;inset:0;display:flex;align-items:center;gap:12px;padding:0 16px;text-align:left;background:none;border:0;color:#14532d;border-radius:inherit;animation:cin-hien .3s cubic-bezier(.2,.9,.3,1.2)}
.cin-bao i{flex:none;width:36px;height:36px;border-radius:50%;background:#15803d;color:#fff;display:grid;place-items:center}
.cin-bao i .ico,.cin-bao i svg{width:20px;height:20px;stroke-width:3}
.cin-bao b{display:block;font-size:17px;line-height:1.25}.cin-bao small{display:block;font-size:13px;line-height:1.3;color:#166534}
#cin-o.ra .cin-bao,#cin-o.ra .cin-bao small{color:#1f2937}#cin-o.ra .cin-bao i{background:#475569}
@keyframes cin-hien{from{opacity:0;transform:scale(.94)}}
/* 5. Tên khách */
.kh-co .chu b.ten-kh{font-size:25px;line-height:1.2;letter-spacing:-.01em;overflow-wrap:anywhere}
.kh-co .chu small{display:block;font-size:14px;margin-top:3px}
.kh-goi .g b.ten-kh{font-size:18px;letter-spacing:0}
.kh-goi .g small{font-size:14.5px;letter-spacing:.02em}
.kh-goi .g small em{font-style:normal;color:var(--c);background:var(--c-nhat);border-radius:6px;padding:0 2px}
.meta3 b.ten-kh{display:block;font-size:17px;line-height:1.25;overflow-wrap:anywhere}.meta3 .so-kh{font-size:13px;color:var(--mo)}
/* 6 */
.muc.khoa{opacity:.5;cursor:default}.muc.khoa .mui{display:none}
/* 8. Màu hồng tím chỉ dùng cho phần bổ sung */
.nhan.bs,.manh.them{background:#fce7f3;color:#9d174d}
.bill .mon-b.co-bs{border-bottom:0;padding-bottom:6px}
.bs-nhom{margin:0 0 10px 9px;padding:0 0 4px 23px;border-bottom:1px solid #f1f2f1}
.bs-nhom:last-child{border-bottom:0}
.bs-l{position:relative;background:#fdf2f8;border-radius:16px;padding:9px 14px;margin-top:6px;color:#9d174d}
.bs-l::before{content:"";position:absolute;left:-22px;top:-12px;width:16px;height:32px;border-left:2px solid #f0abcf;border-bottom:2px solid #f0abcf;border-bottom-left-radius:12px}
.bs-l+.bs-l::before{top:-34px;height:54px}
.bs-t{display:flex;justify-content:space-between;gap:10px;font-size:16px;line-height:1.35}.bs-t b{white-space:nowrap}
.bs-l small{display:block;font-size:13px;color:#6b4257;margin-top:2px}
/* 11. Ly tặng */
.tach.tang{opacity:.6;cursor:default}.tach.tang .tick{visibility:hidden}
.bill .nhom-b.tang,.nhom-b.tang{border-color:#cfd6df!important}.nhom-b.tang .dau{color:#475569!important}
/* 2. Dán tem gia hạn */
/* Góc bo: nút, ô một hàng = viên thuốc; khối chứa = 26px */
.can-che button,.luoi-dm button,#m-ca .ca-chon,#m-cp .luoi-dm button,#m-cp #cp-dm button{border-radius:999px}
#m-ca .ca-chon{padding:0 20px}#m-ca .lech,.ca-go{border-radius:26px}.ca-go .tron{border-radius:50%}
#o-sdb.an{display:block!important}
#o-sdb .nen-sdb{animation:none;opacity:0;pointer-events:none;transition:opacity .18s linear;will-change:opacity}
#o-sdb .sdb{animation:none;transform:translate3d(-108%,0,0);transition:transform .2s cubic-bezier(.4,0,.8,.6);will-change:transform;contain:layout paint style}
#o-sdb:not(.an):not(.dang-dong) .nen-sdb{opacity:1;pointer-events:auto}
#o-sdb:not(.an):not(.dang-dong) .sdb{transform:none;transition:transform .24s cubic-bezier(.2,.9,.25,1)}
#o-dan{z-index:67}
.dan-tem{margin:14px auto 0;padding:14px;background:#e9edf2;border-radius:26px}
.dan-tem canvas{display:block;width:100%;max-width:270px;margin:0 auto;border-radius:8px;background:#fff;border:1px solid #d6dbe3}
.dan-chu{background:#fff;border-radius:8px;padding:14px;text-align:left;font-size:15px;line-height:1.5}.dan-chu b{display:block;font-size:19px}
.dan-bao{min-height:44px;display:grid;place-items:center;padding:8px 6px;font-size:14.5px;line-height:1.4;color:#374151}
.dan-bao.tot{color:#166534;font-weight:700}.dan-bao.hong{color:#b91c1c;font-weight:700}
#dan-sau{display:block;margin:6px auto 0}
</style>
`;
  const i = s.lastIndexOf('</body>');
  return s.slice(0, i) + CSS + s.slice(i);
};
