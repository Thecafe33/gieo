# -*- coding: utf-8 -*-
"""Clip hướng dẫn ĐẶT BED dạng tĩnh (cùng khung với doi_gio.html / huy_bed.html) → dat_bed.html

Chạy:  python3 tools/tao_clip_dat_bed_don_gian.py     (trong thư mục video/huong_dan_dat_bed)
Xuất:  npx hyperframes@0.10.30 render -c dat_bed.html -o dat_bed.mp4 -q delivery

Màn Messenger, đăng nhập và form tab Đặt Bed lấy nguyên từ index.html của video (bản v2) — CSS từ «/* Messenger */»
tới «LỚP NỔI NGOÀI», markup từ «<!-- Messenger -->» tới «<!-- Trang chủ app -->» và «<!-- Tab Đặt bed -->» tới
«<!-- thanh điều hướng -->», vé lấy trong #tkt. Bảng Pre-order và thẻ Đặt thành công dựng theo index.html (TC33):
#po-sheet («Gọi món trước» · Chọn món / Chăn / Xác nhận) và #booking-success-overlay.
"""
import os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import tao_clip_doi_huy as T  # noqa: E402

V2 = open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()


def cut(a, b):
    i = V2.index(a); j = V2.index(b, i)
    return V2[i:j]


V2_CSS = cut('/* Messenger */', '/* ── LỚP NỔI NGOÀI')
CHAT_LOGIN = cut('<!-- Messenger -->', '<!-- Trang chủ app -->')
BED_FORM = cut('<!-- Tab Đặt bed -->', '<!-- thanh điều hướng -->')
TICKET = re.search(r'<div id="tkt"[^>]*>(<svg.*?</svg>)</div>', V2, re.S).group(1)

EXTRA_CSS = V2_CSS + r"""
@font-face{font-family:'Source Serif 4';src:url(assets/fonts/SourceSerif4-500.ttf);font-weight:400 500}
@font-face{font-family:'Source Serif 4';src:url(assets/fonts/SourceSerif4-600.ttf);font-weight:600 700}
#prog{gap:10px}#prog i{width:74px}
#s-chat{background:#fff}
#s-chat .typing i{display:block}
.topbar{position:absolute;left:0;right:0;top:0;height:58px;z-index:30;background:linear-gradient(180deg,#f6f7f6 0%,#f6f7f6 72%,rgba(246,247,246,0) 100%)}
/* bảng Gọi món trước */
#po-sh{position:absolute;left:0;right:0;bottom:0;height:640px;z-index:70;background:#fff;border-radius:30px 30px 0 0;overflow:hidden}
#po-sh .top{padding:22px 22px 18px;background:linear-gradient(140deg,#1e3932 0%,#006241 60%,#00a36c 100%);color:#fff}
#po-sh h2{font:800 26px 'League Spartan'}
#po-sh .sub{font:600 11.5px 'Inter';opacity:.8;margin-top:4px}
#po-sh .pg{display:flex;gap:6px;margin-top:14px}
#po-sh .pg span{flex:1;height:28px;border-radius:999px;background:rgba(255,255,255,.14);font:700 10.5px/28px 'Inter';text-align:center;color:rgba(255,255,255,.7)}
#po-sh .pg span.on{background:#fff;color:#006241}
#po-sh .need{margin:14px 18px 4px;font:700 11px 'Inter';color:#92400e;background:#fff4e0;border-radius:12px;padding:9px 12px}
#po-sh .li{display:flex;align-items:center;gap:12px;padding:11px 18px}
#po-sh .li .pic{width:56px;height:56px;border-radius:16px;flex-shrink:0}
#po-sh .li b{display:block;font:800 14px 'Inter';color:#1e3932}
#po-sh .li span{display:block;font:500 11px 'Inter';color:#8b9892;margin-top:2px}
#po-sh .add{margin-left:auto;width:36px;height:36px;border-radius:50%;background:#006241;color:#fff;font:600 22px/36px 'Inter';text-align:center;position:relative;flex-shrink:0}
#po-sh .add .q{position:absolute;inset:0;border-radius:50%;background:#1b1a17;font:800 15px/36px 'Inter';opacity:0}
#po-sh .go{position:absolute;left:18px;right:18px;bottom:26px;height:54px;border-radius:18px;background:#006241;color:#fff;font:800 13px/54px 'Inter';letter-spacing:.14em;text-align:center}
/* thẻ Đặt thành công */
#m-bs{left:14px;right:14px;top:96px;border-radius:34px;overflow:hidden}
#m-bs .tk{padding:16px 14px 4px}
#m-bs .tk svg{display:block;width:100%;height:auto}
#m-bs .bt{padding:12px 18px 18px}
#m-bs .wn{display:flex;gap:10px;align-items:center;background:#fffbeb;border:1px solid #fde68a;border-radius:16px;padding:11px 14px;font:700 11.5px/1.45 'Inter';color:#b45309}
#m-bs .wn i{width:22px;height:22px;border-radius:50%;border:2px solid #d97706;flex-shrink:0;position:relative}
#m-bs .wn i:after{content:'';position:absolute;left:8px;top:3px;width:2px;height:7px;background:#d97706;box-shadow:3px 5px 0 -0px transparent}
#m-bs .pk{margin-top:10px;border-radius:16px;border:1px solid #f0f1f0;overflow:hidden}
#m-bs .pk p{background:#f9fafb;padding:8px 12px;font:900 10px 'Inter';color:#1e3932;letter-spacing:.08em;text-transform:uppercase}
#m-bs .pk div{height:74px;background:linear-gradient(135deg,#e9efe9,#dfe8e2)}
#m-bs .ok{margin-top:12px;height:52px;border-radius:16px;background:#006241;color:#fff;font:900 12.5px/52px 'Inter';letter-spacing:.14em;text-align:center;position:relative}
"""

PO_SHEET = '''   <div id="po-sh"><div class="top"><h2>Gọi món trước</h2><div class="sub">Quán làm sẵn khi bạn tới · trả tiền tại quán</div>
    <div class="pg"><span class="on">Chọn món</span><span>Chăn</span><span>Xác nhận</span></div></div>
    <div class="need">Đi 2 người · cần ít nhất 2 nước</div>
    <div class="li"><div class="pic" style="background:linear-gradient(160deg,#ecdcc4,#b98a5a)"></div><div><b>Bạc xỉu</b><span>Cà phê · sữa</span></div><div class="add" id="t-a1">+<div class="q" id="q1">1</div></div></div>
    <div class="li"><div class="pic" style="background:linear-gradient(160deg,#ffe0bd,#f08a4b)"></div><div><b>Trà đào cam sả</b><span>Mát lạnh</span></div><div class="add" id="t-a2">+<div class="q" id="q2">1</div></div></div>
    <div class="li"><div class="pic" style="background:linear-gradient(160deg,#dcefc9,#6aa84f)"></div><div><b>Matcha latte</b><span>Sữa tươi</span></div><div class="add">+</div></div>
    <div class="li"><div class="pic" style="background:linear-gradient(160deg,#e4d6cc,#5b3a2a)"></div><div><b>Cacao</b><span>Nóng · đá</span></div><div class="add">+</div></div>
    <div class="go" id="t-pogo">TIẾP TỤC</div>
   </div>'''

M_BS = '''   <div class="mdl" id="m-bs"><div class="tk">''' + TICKET.replace('bsTkPat1', 'bsTkPatS').replace('bsTkMask1', 'bsTkMaskS') + '''</div>
    <div class="bt"><div class="wn"><i></i><span>Nhớ đi đúng giờ nhé! Sau <b>30 phút</b> không có mặt, lịch sẽ tự động hủy.</span></div>
     <div class="pk"><p>Vị trí đậu xe Cafe in Bed</p><div></div></div>
     <div class="ok" id="t-bsok">XONG · HẸN GẶP BẠN!</div></div>
   </div>'''

JS = r"""
  /* cuộn form tab Đặt Bed: đưa phần tử lên cách mép trên `top` px (đo khi đã mở các khối theo st) */
  function topIn(sel, st){
    st = st || {}; var c = Q('#b-comp'), p = Q('#b-panel'), d = Q('#po-done');
    c.style.height = st.comp ? '162px' : '0px'; p.style.height = st.panel ? '346px' : '0px'; d.style.display = st.po ? 'block' : 'none';
    var el = Q(sel), y = 0; while (el && el.id !== 'b-sc') { y += el.offsetTop; el = el.offsetParent; }
    c.style.height = '0px'; p.style.height = '0px'; d.style.display = 'none';
    return y;
  }
  function scr(sel, at, st, top){ tl.to('#b-sc', { y:Math.min(0, -(topIn(sel, st) - (top == null ? 190 : top))), duration:.7, ease:'power2.inOut' }, at); }
  function typeIn(sel, text, at, dur){ var el = Q(sel), o = { n:0 }; tl.fromTo(o, { n:0 }, { n:text.length, duration:dur, ease:'none', immediateRender:false, onUpdate:function(){ el.textContent = text.slice(0, Math.round(o.n)); } }, at); }
  function blink(sel, a, b){ tl.set(sel, { opacity:1 }, a); for (var t = a + .45; t < b; t += .9) { tl.set(sel, { opacity:0 }, t); tl.set(sel, { opacity:1 }, t + .45); } tl.set(sel, { opacity:0 }, b); }

  gsap.set('#nav', { opacity:0 }); gsap.set('#po-sh', { yPercent:101 });
  gsap.set(['#c-me', '#c-typing', '#c-rep', '#c-mini'], { opacity:0 });

  /* 1. Nhắn «Bed» */
  step('#st1', 1.4, 1);
  tap('#t-in', 2.5, { press:false });
  tl.set('#c-ph', { opacity:0 }, 2.6);
  blink('#c-cur', 2.6, 3.9);
  typeIn('#c-tx', 'Bed', 2.8, .5);
  tl.to('#c-like', { opacity:0, duration:.15 }, 3.0); tl.to('#c-plane', { opacity:1, duration:.15 }, 3.0);
  tap('#t-send', 3.9);
  typeIn('#c-tx', '', 4.0, .01); tl.set('#c-ph', { opacity:1 }, 4.0);
  tl.to('#c-plane', { opacity:0, duration:.15 }, 4.0); tl.to('#c-like', { opacity:1, duration:.15 }, 4.0);
  pop('#c-me', 4.0);
  tl.to(['#c-typing', '#c-mini'], { opacity:1, duration:.25 }, 4.6);
  tl.fromTo('#c-typing i', { y:0 }, { y:-4, duration:.25, stagger:.12, yoyo:true, repeat:3, ease:'sine.inOut', immediateRender:false }, 4.7);
  tl.to('#c-typing', { opacity:0, duration:.15 }, 5.8);
  pop('#c-rep', 5.85);

  /* 2. Bấm Đặt bed */
  step('#st2', 6.8, 2);
  tap('#t-db', 8.2);
  tl.to('#s-chat', { opacity:0, duration:.35 }, 8.45);
  tl.fromTo('#s-login', { opacity:0 }, { opacity:1, duration:.45, immediateRender:false }, 8.5);
  tl.to('.sbar', { color:'#fff', duration:.3 }, 8.5);

  /* 3. Số điện thoại */
  step('#st3', 9.2, 3);
  tap('#t-sdt', 10.3, { press:false });
  tl.set('#l-ph', { display:'none' }, 10.4);
  blink('#l-cur', 10.4, 12.2);
  typeIn('#l-tx', '0901 234 567', 10.6, 1.3);
  tap('#t-go', 12.7);
  tl.to('#l-go', { opacity:0, duration:.12 }, 12.8); tl.to('#l-spin', { opacity:1, duration:.12 }, 12.8);
  tl.to('#l-spin', { rotation:720, duration:.8, ease:'none' }, 12.8);
  tl.to('#s-login', { opacity:0, duration:.4 }, 13.6);
  tl.to('#s-home', { opacity:1, duration:.4 }, 13.65);
  tl.to('#nav', { opacity:1, duration:.4 }, 13.65);
  tl.to('.sbar', { color:'#111', duration:.3 }, 13.6);

  /* 4. Tab Đặt Bed */
  step('#st4', 14.3, 4);
  toBedTab(15.6);

  /* 5. Ngày, giờ, số người */
  step('#st5', 16.8, 5);
  tap('#t-d12', 18.0); tl.to('#d12on', { opacity:1, duration:.2 }, 18.1);
  tap('#t-st', 18.9); swap('#st-ph', '#st-v', 19.0);
  tap('#t-en', 19.7); swap('#en-ph', '#en-v', 19.8);
  scr('#guests', 20.2);
  tap('#t-g2', 21.2); tl.to('#g2on', { opacity:1, duration:.2 }, 21.3); tl.to('#g1on', { opacity:0, duration:.2 }, 21.3);
  tl.to('#b-comp', { height:162, duration:.45, ease:'power2.out' }, 21.5);
  tap('#t-cn', 22.4, { press:false });
  tl.set('#cn-ph', { opacity:0 }, 22.5);
  blink('#cn-cur', 22.5, 23.9);
  typeIn('#cn-tx', 'Minh Khoa', 22.6, 1.0);

  /* 6. Chọn ô bed (tuỳ chọn) */
  step('#st6', 24.3, 6);
  scr('#t-pick', 24.4, { comp:1 }, 150);
  tap('#t-pick', 25.6);
  tl.to('#b-panel', { height:346, duration:.5, ease:'power2.out' }, 25.8);
  tl.to('#pk-chev', { rotation:180, duration:.3 }, 25.8);
  scr('#grid', 26.4, { comp:1, panel:1 }, 210);
  tap('#grid .cell:nth-child(2)', 27.6); tl.to('#b3on', { opacity:1, duration:.25 }, 27.7);

  /* 7. Pre-order */
  step('#st7', 28.8, 7);
  scr('#t-po', 29.0, { comp:1, panel:1 }, 330);
  tap('#t-po', 30.1);
  tl.to('#dim', { opacity:1, duration:.3 }, 30.3);
  tl.to('#po-sh', { yPercent:0, duration:.5, ease:'power3.out' }, 30.3);
  tap('#t-a1', 31.5); tl.to('#q1', { opacity:1, duration:.15 }, 31.6);
  tap('#t-a2', 32.2); tl.to('#q2', { opacity:1, duration:.15 }, 32.3);
  tap('#t-pogo', 33.2);
  tl.to('#po-sh', { yPercent:101, duration:.45, ease:'power2.in' }, 33.4);
  tl.to('#dim', { opacity:0, duration:.3 }, 33.6);
  tl.set('#po-done', { display:'block' }, 33.8);

  /* 8. Nội quy */
  step('#st8', 34.6, 8);
  scr('.agree', 34.7, { comp:1, panel:1, po:1 }, 380);
  tap('#t-cb', 35.9);
  tl.to('#cb-on', { opacity:1, duration:.15 }, 36.0); tl.to('#cb-path', { strokeDashoffset:0, duration:.3 }, 36.05);

  /* 9. Xác nhận */
  step('#st9', 37.0, 9);
  scr('#t-cta', 37.1, { comp:1, panel:1, po:1 }, 470);
  tap('#t-cta', 38.3);
  tl.to('#cta-tx', { opacity:0, duration:.12 }, 38.4); tl.to('#cta-spin', { opacity:1, duration:.12 }, 38.4);
  tl.to('#cta-spin', { rotation:720, duration:.8, ease:'none' }, 38.4);
  tl.to('#dim', { opacity:1, duration:.3 }, 39.2);
  pop('#m-bs', 39.3);
  step('#st10', 39.9);
  tap('#t-bsok', 42.6);
  hide('#m-bs', 42.8); tl.to('#dim', { opacity:0, duration:.3 }, 42.8);

  step('#st11', 43.4);
  notes(43.4, 4);
"""

DAT = dict(
    name='Hướng dẫn đặt bed — The cafe 33', file='dat_bed.html', dur=52.0,
    title='Đặt <em>bed</em>', nprog=9, first='#s-chat',
    cover=('Hướng dẫn · 9 bước', 'Cách <b>đặt Cafe in Bed</b> qua app', 'Từ tin nhắn “Bed” tới vé đặt chỗ'),
    screens=CHAT_LOGIN + T.HOME + '\n' + BED_FORM, extra_css=EXTRA_CSS,
    modals=PO_SHEET + '\n' + M_BS,
    steps=[
        ('Bước 1', 'Nhắn <b>“Bed”</b> cho fanpage The cafe 33', 'Trên Facebook Messenger'),
        ('Bước 2', 'Bấm nút <b>Đặt bed</b> trong tin trả lời', 'Hoặc vào thẳng the-cafe-33.web.app'),
        ('Bước 3', 'Nhập <b>số điện thoại</b>, bấm Đăng nhập', 'Chưa có tài khoản? Bấm Đăng ký bên dưới'),
        ('Bước 4', 'Chọn tab <b>Đặt Bed</b>', 'Ở thanh dưới cùng của app'),
        ('Bước 5', 'Chọn <b>ngày, giờ</b> và <b>số người</b>', 'Đi 2–3 người thì nhập tên người đi cùng'),
        ('Bước 6 · Tuỳ chọn', 'Chọn <b>ô bed yêu thích</b>', '+25.000đ · bỏ qua thì quán tự xếp bed'),
        ('Bước 7', 'Gọi nước trước · <b>Pre-order</b>', 'Bắt buộc: mỗi khách ít nhất 1 nước'),
        ('Bước 8', 'Tick <b>đồng ý nội quy</b> của quán', 'Nên xem Nội quy &amp; Miễn trừ trước nhé'),
        ('Bước 9', 'Bấm <b>Xác nhận đặt chỗ</b>', 'Vé đặt bed hiện ra ngay'),
        ('Xong', 'Bạn đã có <b>vé đặt bed</b>!', 'Bấm Xong · Hẹn gặp bạn để đóng'),
        ('Cần nhớ', 'Vài điều nhỏ cho buổi bed trọn vẹn', ''),
    ],
    notes=[
        ('clock', 'Đến đúng giờ', 'Sau 30 phút không có mặt, lịch tự huỷ'),
        ('bed', 'Mỗi bed tối đa 3 người', 'Đi cùng ai thì nhập tên người đó'),
        ('cup', 'Mỗi khách ít nhất 1 nước', 'Gọi trước ở mục Pre-order, trả tại quán'),
        ('swap', 'Cần đổi giờ hay huỷ?', 'Ngay trên thẻ «Lịch sắp tới» ở tab Đặt Bed'),
    ],
    otitle='Hẹn bạn <em>trên bed.</em>', osub='Cần hỗ trợ? Nhắn fanpage <b>The cafe 33</b>',
    outro=48.6, js=JS,
    sfx=[('cham.wav', 2.5, .4), ('go_3.wav', 2.8, .4), ('gui.wav', 3.9, .45), ('ting.wav', 5.85, .5),
         ('cham.wav', 8.2, .5), ('chuyen.wav', 8.45, .25), ('cham.wav', 10.3, .4), ('go_10.wav', 10.6, .35),
         ('cham.wav', 12.7, .5), ('chuyen.wav', 13.6, .25), ('cham.wav', 15.6, .5), ('chuyen.wav', 15.8, .25),
         ('cham.wav', 18.0, .45), ('cham.wav', 18.9, .45), ('cham.wav', 19.7, .45), ('cham.wav', 21.2, .45),
         ('cham.wav', 22.4, .4), ('go_8.wav', 22.6, .35), ('cham.wav', 25.6, .45), ('cham.wav', 27.6, .45),
         ('tick.wav', 27.7, .4), ('cham.wav', 30.1, .45), ('pop.wav', 30.3, .4), ('cham.wav', 31.5, .45),
         ('tick.wav', 31.6, .35), ('cham.wav', 32.2, .45), ('tick.wav', 32.3, .35), ('cham.wav', 33.2, .45),
         ('cham.wav', 35.9, .45), ('tick.wav', 36.0, .4), ('cham.wav', 38.3, .5), ('thanh_cong.wav', 39.3, .55),
         ('cham.wav', 42.6, .45), ('chuyen.wav', 43.4, .3), ('pop.wav', 43.85, .3), ('pop.wav', 44.4, .3),
         ('pop.wav', 44.95, .3), ('pop.wav', 45.5, .3)],
)

if __name__ == '__main__':
    T.build(DAT)
