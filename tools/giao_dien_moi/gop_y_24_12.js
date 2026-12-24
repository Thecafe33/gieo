// Góp ý của chủ dự án sau khi bấm thử (24/12) — dung_v35.js gọi trên vỏ quầy mới.
//   1 check-in hiện rõ ngay ô PIN · 2 hộp dán tem gia hạn · 3 các bước của giỏ nằm sát đáy · 4 chỉ hỏi đá ly chưa có đá
//   5 tên khách nổi bật · 6 một ly thì không tách bill · 7 một ly thì khỏi chọn ly khi thêm topping · 8 topping bổ sung nằm dưới món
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
  doi('function moTach(){if(chanTangTp())return;', "function moTach(){if(soLy()<2)return;if(chanTangTp())return;");
  doi("$('gat-app').classList.toggle('on',app);veGy()\n}", "$('gat-app').classList.toggle('on',app);veGy();\n  const mot=soLy()<2;$('muc-tach').classList.toggle('khoa',mot);$('muc-tach').setAttribute('aria-disabled',mot);$('tach-chu').textContent=mot?'Cần từ 2 ly trở lên':'Chia bill cho từng khách'\n}");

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
/* 2. Dán tem gia hạn */
#o-dan{z-index:67}
.dan-tem{margin:14px auto 0;padding:14px;background:#e9edf2;border-radius:26px}
.dan-tem canvas{display:block;width:100%;max-width:270px;margin:0 auto;border-radius:8px;background:#fff;box-shadow:0 3px 12px #0f172a26}
.dan-chu{background:#fff;border-radius:8px;padding:14px;text-align:left;font-size:15px;line-height:1.5}.dan-chu b{display:block;font-size:19px}
.dan-bao{min-height:44px;display:grid;place-items:center;padding:8px 6px;font-size:14.5px;line-height:1.4;color:#374151}
.dan-bao.tot{color:#166534;font-weight:700}.dan-bao.hong{color:#b91c1c;font-weight:700}
#dan-sau{display:block;margin:6px auto 0}
</style>
`;
  const i = s.lastIndexOf('</body>');
  return s.slice(0, i) + CSS + s.slice(i);
};
