# -*- coding: utf-8 -*-
"""Sinh 2 clip hướng dẫn dạng tĩnh (ít chuyển động): doi_gio.html (Đổi giờ bed) và huy_bed.html (Huỷ lịch bed).

Chạy:  python3 tools/tao_clip_doi_huy.py      (trong thư mục video/huong_dan_dat_bed)
Xuất:  npx hyperframes@0.10.30 render -c doi_gio.html -o doi_gio.mp4 -q delivery
       npx hyperframes@0.10.30 render -c huy_bed.html -o huy_bed.mp4 -q delivery

Giao diện trong điện thoại chép theo index.html (TC33): thẻ «Lịch sắp tới» (#bk-upcoming / .bk-up) đầu tab Đặt Bed,
form «Đổi lịch đặt» (#reschedule-modal), hộp confirm «Bạn chắc chắn muốn hủy lịch này?», modal thông báo (showAppModal).
Quy tắc trong phần «Cần nhớ» lấy từ openRescheduleModal / submitReschedule / cancelBooking / showLateCancelModal.
"""
import os, wave

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)


def wav_len(name):
    p = os.path.join(ROOT, 'assets/sfx', name)
    with wave.open(p) as w:
        return round(w.getnframes() / w.getframerate(), 3)


CSS = r"""
@font-face{font-family:'Cal Sans';src:url(assets/fonts/CalSans-Regular.ttf);font-weight:400 900}
@font-face{font-family:'Be Vietnam Pro';src:url(assets/fonts/BeVietnamPro-300.ttf);font-weight:300}
@font-face{font-family:'Be Vietnam Pro';src:url(assets/fonts/BeVietnamPro-400.ttf);font-weight:400}
@font-face{font-family:'Be Vietnam Pro';src:url(assets/fonts/BeVietnamPro-500.ttf);font-weight:500}
@font-face{font-family:'Be Vietnam Pro';src:url(assets/fonts/BeVietnamPro-600.ttf);font-weight:600}
@font-face{font-family:'Inter';src:url(assets/fonts/Inter-500.ttf);font-weight:500}
@font-face{font-family:'Inter';src:url(assets/fonts/Inter-600.ttf);font-weight:600}
@font-face{font-family:'Inter';src:url(assets/fonts/Inter-700.ttf);font-weight:700}
@font-face{font-family:'Inter';src:url(assets/fonts/Inter-800.ttf);font-weight:800}
@font-face{font-family:'Inter';src:url(assets/fonts/Inter-900.ttf);font-weight:900}
@font-face{font-family:'League Spartan';src:url(assets/fonts/LeagueSpartan-800.ttf);font-weight:700 900}
:root{--g:#006241;--g2:#00a36c;--gd:#1e3932;--ink:#0c1410;--mute:#66706b;--disp:'Cal Sans',sans-serif;--thin:'Be Vietnam Pro',sans-serif}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:1080px;height:1920px;overflow:hidden;background:#f4f6f5}
#root{position:relative;width:1080px;height:1920px;overflow:hidden;font-family:var(--thin);color:var(--ink);
  background:radial-gradient(ellipse 80% 50% at 50% 62%,#ffffff 0%,#f5f8f6 55%,#e8efeb 100%)}

/* đầu trang */
#brand{position:absolute;left:0;right:0;top:118px;display:flex;align-items:center;justify-content:center;gap:16px}
#brand img{width:64px;height:64px;border-radius:50%;box-shadow:0 10px 24px -10px rgba(120,20,20,.45)}
#brand b{font:600 38px/1 var(--disp);letter-spacing:-.01em}
#brand span{margin-left:6px;padding:8px 18px;border-radius:999px;background:rgba(0,98,65,.09);color:var(--g);font:500 28px var(--thin)}
#title{position:absolute;left:0;right:0;top:214px;text-align:center;font:600 108px/1.05 var(--disp);letter-spacing:-.025em}
#title em{font-style:normal;color:var(--g)}
#prog{position:absolute;left:50%;top:366px;display:flex;gap:12px;transform:translateX(-50%)}
#prog i{display:block;width:96px;height:8px;border-radius:4px;background:rgba(0,98,65,.13);overflow:hidden}
#prog i b{display:block;width:100%;height:100%;background:var(--g);transform-origin:0 50%;transform:scaleX(0)}
.step{position:absolute;left:60px;right:60px;top:420px;height:200px;text-align:center;opacity:0}
.step .k{display:inline-block;font:600 24px var(--thin);letter-spacing:.14em;text-transform:uppercase;color:var(--g);background:rgba(0,98,65,.08);padding:8px 20px;font-size:28px;border-radius:999px}
.step .t{margin-top:18px;font:400 46px/1.3 var(--thin);color:var(--ink)}
.step .t b{font-weight:600;color:var(--g)}
.step .s{margin-top:8px;font:300 30px/1.4 var(--thin);color:var(--mute)}

/* điện thoại (đứng yên) */
#dev{position:absolute;left:254px;top:640px;width:621px;height:1302px;transform-origin:0 0;transform:scale(.92)}
#phone{position:absolute;left:0;top:0;width:621px;height:1302px;border-radius:96px;background:#0d0f0e;padding:18px;
  box-shadow:0 0 0 3px #2a2e2c inset,0 80px 140px -50px rgba(0,60,40,.45),0 40px 70px -40px rgba(0,0,0,.35)}
#phone:before{content:'';position:absolute;inset:6px;border-radius:90px;border:1.5px solid #3b403d}
.scr{position:relative;width:585px;height:1266px;border-radius:78px;overflow:hidden;background:#fff}
.vp{position:absolute;left:0;top:0;width:390px;height:844px;transform:scale(1.5);transform-origin:0 0;overflow:hidden;font-family:'Inter',sans-serif}
.island{position:absolute;left:50%;top:11px;width:118px;height:34px;margin-left:-59px;border-radius:20px;background:#000;z-index:95}
.sbar{position:absolute;left:0;right:0;top:0;height:50px;z-index:94;display:flex;justify-content:space-between;align-items:center;padding:6px 34px 0 40px;font:600 15px 'Inter';color:#111}
.sbar .ic{display:flex;gap:6px;align-items:center}
.sbar .bat{width:24px;height:11px;border:1.5px solid currentColor;border-radius:4px;position:relative}
.sbar .bat:after{content:'';position:absolute;left:1.5px;top:1.5px;bottom:1.5px;width:15px;background:currentColor;border-radius:1.5px}
.screen{position:absolute;left:0;top:0;width:390px;height:844px;overflow:hidden;background:#f6f7f6}

/* chạm */
.rip{position:absolute;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:rgba(20,30,25,.22);box-shadow:0 0 0 2px rgba(255,255,255,.85);pointer-events:none;opacity:0;z-index:99}
.ring{position:absolute;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;border:2.5px solid rgba(0,163,108,.7);pointer-events:none;opacity:0;z-index:99}
.hl{position:absolute;inset:-5px;border-radius:28px;border:2.5px solid #00a36c;box-shadow:0 0 0 6px rgba(0,163,108,.15);opacity:0;pointer-events:none}

/* trang chủ */
#s-home .hd{position:absolute;left:24px;right:24px;top:72px}
#s-home .hi{font:500 13px 'Inter';color:#8b9892;letter-spacing:.12em;text-transform:uppercase}
#s-home .nm{font:800 28px 'League Spartan';color:var(--gd);margin-top:4px}
#s-home .card{position:absolute;left:24px;right:24px;top:150px;height:210px;border-radius:30px;background:linear-gradient(140deg,#1e3932 0%,#006241 60%,#00a36c 100%);color:#fff;padding:24px;box-shadow:0 20px 40px -18px rgba(0,98,65,.6)}
#s-home .card .k{font:700 10px 'Inter';letter-spacing:.2em;opacity:.7}
#s-home .card .b{font:800 26px 'League Spartan';margin-top:6px}
#s-home .card .pt{position:absolute;right:24px;bottom:22px;font:900 44px 'League Spartan'}
#s-home .card .pt small{font-size:16px;opacity:.7;margin-left:4px}
#s-home .row{position:absolute;left:24px;right:24px;height:84px;border-radius:40px;background:#fff;border:1px solid #f0f1f0;display:flex;align-items:center;gap:14px;padding:0 20px}
#s-home .row i{width:44px;height:44px;border-radius:50%;background:#e9f6ef;flex-shrink:0}
#s-home .row b{display:block;font:800 13px 'Inter';color:var(--gd);letter-spacing:.06em;text-transform:uppercase}
#s-home .row span{display:block;font:700 9.5px 'Inter';color:#9ca3af;margin-top:3px}

/* thanh điều hướng */
.nav{position:absolute;left:24px;right:24px;bottom:24px;height:80px;border-radius:40px;background:rgba(255,255,255,.97);box-shadow:0 10px 40px rgba(0,0,0,.1);display:flex;padding:8px;z-index:40}
.nav .it{flex:1;border-radius:32px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;color:#9ca3af;position:relative;z-index:1}
.nav .it svg{width:24px;height:24px}
.nav .it span{font:700 10px 'Inter';letter-spacing:.1em;text-transform:uppercase}
.nav .it.on{color:var(--g)}
.nav .act{position:absolute;top:8px;bottom:8px;left:8px;width:calc((100% - 16px)/3);border-radius:32px;background:#fff;box-shadow:0 4px 15px rgba(0,0,0,.08),0 1px 3px rgba(0,0,0,.05);border:1px solid rgba(243,244,246,.8)}

/* tab Đặt Bed */
#s-bed .sc{position:absolute;left:0;right:0;top:0;padding:72px 24px 160px}
.note{border-radius:20px;padding:14px 18px;display:flex;gap:14px;align-items:center;background:linear-gradient(135deg,#1e3932 0%,#006241 60%,#00a36c 100%);box-shadow:0 6px 24px rgba(0,98,65,.28);margin-bottom:20px}
.note .i{width:40px;height:40px;border-radius:14px;background:rgba(255,255,255,.15);border:1px solid rgba(255,255,255,.2);flex-shrink:0;display:flex;align-items:center;justify-content:center}
.note .k{font:800 9px 'Inter';color:rgba(255,255,255,.6);letter-spacing:.18em;text-transform:uppercase}
.note .v{font:800 14px/1.35 'League Spartan';color:#fff}
.note .v span{color:#86efac}
.bkw{position:relative;margin:-6px 0 18px}
.bk-up{display:flex;gap:14px;align-items:stretch;background:#fff;border-radius:24px;padding:14px;text-align:left;border:1px solid rgba(0,98,65,.08);box-shadow:0 1px 2px rgba(0,0,0,.04),0 16px 34px -20px rgba(0,60,40,.35);position:relative}
.bk-up .d{width:62px;flex-shrink:0;border-radius:18px;background:linear-gradient(160deg,#00a36c,#006241);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:8px 0}
.bk-up .d small{font-size:10px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;opacity:.8}
.bk-up .d b{font-size:24px;font-weight:900;line-height:1.1}
.bk-up .m{flex:1;min-width:0;display:flex;flex-direction:column}
.bk-up .k{display:flex;justify-content:space-between;align-items:center;gap:8px}
.bk-up .k span:first-child{font-size:10px;font-weight:800;letter-spacing:.12em;color:#00a36c;text-transform:uppercase}
.bk-up .chip{font-size:10.5px;font-weight:800;color:#92400e;background:#fff4e0;padding:3px 9px;border-radius:999px;white-space:nowrap}
.bk-up .tm{font-size:21px;font-weight:900;color:#1e3932;letter-spacing:-.01em;margin:4px 0 1px;font-variant-numeric:tabular-nums;position:relative;height:26px}
.bk-up .tm span{position:absolute;left:0;top:0;white-space:nowrap}
.bk-up .s{font-size:12px;font-weight:600;color:#8b9892}
.bk-up .a{display:flex;gap:8px;margin-top:10px}
.bk-up .a div{flex:1;height:36px;border-radius:999px;font-size:12.5px;font-weight:800;background:#f3f5f4;color:#1e3932;display:flex;align-items:center;justify-content:center;position:relative}
.bk-up .a div.x{color:#dc2626}
.h3{font:800 24px 'League Spartan';color:var(--g);margin:6px 0 16px}
.form{background:#fff;border-radius:40px;padding:26px 22px;border:1px solid #f3f4f6;box-shadow:0 1px 2px rgba(0,0,0,.05)}
.lb{font:700 10px 'Inter';color:#9ca3af;letter-spacing:.14em;text-transform:uppercase;margin-left:6px}
.chips2{display:flex;gap:8px;margin-top:10px}
.bd{min-width:56px;padding:9px 8px;border-radius:16px;background:#fff;border:1.5px solid #e8ece9;text-align:center}
.bd .t{font:800 10px 'Inter';color:#8b9892}
.bd .n{font:900 18px/1.15 'Inter';color:#1e3932}
.tmr{display:flex;gap:14px;margin-top:20px}
.tmr>div{flex:1;text-align:center}
.box{margin-top:4px;height:54px;border-radius:16px;background:#f9fafb;box-shadow:inset 0 2px 4px rgba(0,0,0,.06);display:flex;align-items:center;justify-content:center;font:700 18px 'Inter';color:#1e3932;position:relative}
.box .ph{color:#c4c9c6;font-weight:500}

/* lớp tối + modal trong app */
.dim{position:absolute;inset:0;background:rgba(0,0,0,.5);z-index:60;opacity:0}
.mdl{position:absolute;left:24px;right:24px;z-index:70;background:#fff;border-radius:40px;box-shadow:0 30px 60px -20px rgba(0,0,0,.45);opacity:0}
#m-re{top:190px;padding:28px}
#m-re .x{position:absolute;top:16px;right:16px;width:40px;height:40px;border-radius:50%;background:#f3f4f6;color:#6b7280;display:flex;align-items:center;justify-content:center;font:600 16px 'Inter'}
#m-re h4{font:800 25px 'League Spartan';color:var(--g)}
#m-re .sub{font:700 10px 'Inter';color:#9ca3af;letter-spacing:.12em;text-transform:uppercase;margin-top:4px}
#m-re .hint{font:700 12px 'Inter';color:var(--g);margin:4px 0 18px}
#m-re .lb{margin-left:8px}
#m-re .box{height:56px;margin-top:6px;font:700 17px 'Inter'}
#m-re .box span{position:absolute}
#m-re .row2{display:flex;gap:14px;margin-top:16px}
#m-re .row2>div{flex:1}
#m-re .ok{margin-top:28px;height:56px;border-radius:18px;background:var(--g);color:#fff;font:700 13px 'Inter';letter-spacing:.14em;display:flex;align-items:center;justify-content:center;box-shadow:0 10px 20px -8px rgba(0,98,65,.5);position:relative}
.spin{width:18px;height:18px;border-radius:50%;border:2.5px solid rgba(255,255,255,.35);border-top-color:#fff}
.ap{top:250px;padding:32px 28px 28px;text-align:center}
.ap .ic{width:64px;height:64px;margin:0 auto 14px;border-radius:50%;display:flex;align-items:center;justify-content:center}
.ap h4{font:800 25px 'League Spartan';color:var(--g);margin-bottom:10px}
.ap p{font:800 17px/1.5 'League Spartan';color:#1e3932;margin-bottom:26px}
.ap p span{display:block;font:700 12px 'Inter';margin-top:2px}
.ap .ok{height:52px;border-radius:16px;background:var(--g);color:#fff;font:700 11px 'Inter';letter-spacing:.16em;display:flex;align-items:center;justify-content:center;position:relative}
/* hộp xác nhận của trình duyệt (confirm) */
#m-cf{left:34px;right:34px;top:300px;border-radius:28px;padding:24px 24px 14px;background:#f2f4f3}
#m-cf .o{font:600 15px 'Inter';color:#1f2421}
#m-cf p{font:500 15px/1.5 'Inter';color:#3c4440;margin-top:12px}
#m-cf .b{display:flex;justify-content:flex-end;gap:6px;margin-top:18px}
#m-cf .b div{padding:10px 18px;border-radius:999px;font:600 14px 'Inter';color:#0b6b4a;position:relative}
.load{position:absolute;left:50%;top:400px;width:56px;height:56px;margin-left:-28px;border-radius:50%;border:4px solid rgba(255,255,255,.3);border-top-color:#fff;z-index:75;opacity:0}

/* Cần nhớ */
#notes{position:absolute;left:90px;right:90px;top:740px;opacity:0}
.nt{display:flex;gap:28px;align-items:flex-start;padding:34px 36px;border-radius:40px;background:#fff;margin-bottom:24px;box-shadow:0 30px 60px -36px rgba(0,50,30,.4),0 0 0 1.5px rgba(0,98,65,.06);opacity:0}
.nt .i{width:72px;height:72px;border-radius:24px;flex-shrink:0;display:flex;align-items:center;justify-content:center;background:rgba(0,98,65,.1)}
.nt .i.w{background:rgba(217,119,6,.12)}
.nt div b{display:block;font:600 38px/1.25 var(--thin);color:var(--ink)}
.nt div span{display:block;font:300 29px/1.4 var(--thin);color:var(--mute);margin-top:6px}

/* kết */
#outro{position:absolute;left:0;right:0;top:640px;text-align:center;opacity:0}
#outro img{width:132px;height:132px;border-radius:50%;box-shadow:0 24px 60px -18px rgba(120,20,20,.45)}
#outro h2{margin-top:44px;font:600 112px/1.05 var(--disp);letter-spacing:-.025em}
#outro h2 em{font-style:normal;color:var(--g)}
#outro .url{display:inline-block;margin-top:50px;padding:22px 46px;border-radius:999px;background:var(--g);color:#fff;font:500 38px var(--thin);box-shadow:0 20px 50px -20px rgba(0,98,65,.7)}
#outro p{margin-top:26px;font:300 32px/1.45 var(--thin);color:var(--mute)}
"""

SBAR = '''<div class="sbar"><span>9:41</span><span class="ic"><svg width="18" height="12" viewBox="0 0 18 12" fill="currentColor"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg><svg width="16" height="12" viewBox="0 0 16 12" fill="currentColor"><path d="M8 2.5c2.2 0 4.2.8 5.7 2.2l1.2-1.3C13 1.6 10.6.6 8 .6S3 1.6 1.1 3.4l1.2 1.3C3.8 3.3 5.8 2.5 8 2.5zm0 3.6c1.2 0 2.3.4 3.2 1.2l1.2-1.3C11.2 4.9 9.7 4.3 8 4.3s-3.2.6-4.4 1.7l1.2 1.3C5.7 6.5 6.8 6.1 8 6.1zm0 3.6l2-2.1C9.4 7.2 8.7 7 8 7s-1.4.2-2 .6z"/></svg><span class="bat"></span></span></div>'''

BED_ICON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9.5V20M3 20H21M21 20V9.5M3 9.5C3 8.4 3.9 7.5 5 7.5H9C10.1 7.5 11 8.4 11 9.5V11H3V9.5ZM21 9.5C21 8.4 20.1 7.5 19 7.5H15C13.9 7.5 13 8.4 13 9.5V11H21V9.5Z"/><path d="M3 11H21V16H3V11Z"/></svg>'

NAV = '''<div class="nav" id="nav">
 <div class="act" id="nav-act"></div>
 <div class="it on" id="n1"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21c0-1.4 0-2.1-.2-2.7a4 4 0 00-2.6-2.6c-.6-.2-1.3-.2-2.7-.2h-5c-1.4 0-2.1 0-2.7.2a4 4 0 00-2.6 2.6C4 18.9 4 19.6 4 21"/><circle cx="12" cy="7" r="4"/></svg><span>Tích điểm</span></div>
 <div class="it" id="t-nbed"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9.5V20M3 20H21M21 20V9.5M3 9.5C3 8.4 3.9 7.5 5 7.5H9C10.1 7.5 11 8.4 11 9.5V11H3V9.5ZM21 9.5C21 8.4 20.1 7.5 19 7.5H15C13.9 7.5 13 8.4 13 9.5V11H21V9.5Z"/><path d="M3 11H21V16H3V11Z"/></svg><span>Đặt Bed</span></div>
 <div class="it"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12v10H4V12"/><path d="M22 7H2v5h20V7z"/><path d="M12 22V7"/><path d="M12 7H7.5a2.5 2.5 0 010-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 000-5C13 2 12 7 12 7z"/></svg><span>Đổi quà</span></div>
</div>'''

HOME = '''<div class="screen" id="s-home">
 <div class="hd"><div class="hi">Xin chào</div><div class="nm">Lan Anh</div></div>
 <div class="card"><div class="k">MEMBER CARD</div><div class="b">The cafe 33</div><div class="pt">333<small>điểm</small></div></div>
 <div class="row" style="top:388px"><i></i><div><b>Lịch sử đặt Bed</b><span>Xem lịch đặt, thay đổi giờ hoặc hủy lịch tại đây</span></div></div>
 <div class="row" style="top:488px"><i style="background:#fdf3e2"></i><div><b>Kho quà của tôi</b><span>Quà đã đổi bằng điểm</span></div></div>
</div>'''

BED = '''<div class="screen" id="s-bed"><div class="sc">
 <div class="note"><div class="i">''' + BED_ICON + '''</div><div><div class="k">Lưu ý quan trọng</div><div class="v">Cafe in Bed chỉ có tại <span>The cafe 33</span> — không có Bed ở XOFA!</div></div></div>
 <div class="bkw" id="bkw"><div class="hl" id="hl"></div>
  <div class="bk-up" id="bk">
   <div class="d"><small>T7</small><b>12</b><small>Th12</small></div>
   <div class="m"><div class="k"><span>Lịch sắp tới</span><span class="chip">Ngày kia</span></div>
    <div class="tm"><span id="tm-a">14:00 – 16:00</span><span id="tm-b" style="opacity:0">15:00 – 17:00</span></div>
    <div class="s">Bed 03 (đã chọn) · 2 người</div>
    <div class="a"><div id="t-re">Đổi giờ</div><div class="x" id="t-cx">Huỷ lịch</div></div>
   </div>
  </div>
 </div>
 <div id="below">
 <div class="h3">Đặt chỗ Cafe in Bed</div>
 <div class="form">
  <div class="lb">Ngày bạn đến</div>
  <div class="chips2"><div class="bd"><div class="t">Nay</div><div class="n">10</div></div><div class="bd"><div class="t">T6</div><div class="n">11</div></div><div class="bd"><div class="t">T7</div><div class="n">12</div></div><div class="bd"><div class="t">CN</div><div class="n">13</div></div><div class="bd"><div class="t">T2</div><div class="n">14</div></div></div>
  <div class="tmr"><div><div class="lb">Bắt đầu</div><div class="box"><span class="ph">--:--</span></div></div><div><div class="lb">Kết thúc</div><div class="box"><span class="ph">--:--</span></div></div></div>
 </div>
 </div>
</div></div>'''

CHECK_ICON = '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'


def ic_svg(kind):
    g = '#006241'; w = '#d97706'
    if kind == 'ok':
        return '<div class="i"><svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="%s" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>' % g
    if kind == 'clock':
        return '<div class="i"><svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="%s" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg></div>' % g
    if kind == 'lock':
        return '<div class="i w"><svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="%s" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/></svg></div>' % w
    if kind == 'bed':
        return '<div class="i"><svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="%s" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9.5V20M3 20H21M21 20V9.5M3 11H21V16H3V11Z"/><path d="M5 11V9.5C5 8.4 5.9 7.5 7 7.5h3c1.1 0 2 .9 2 2V11"/></svg></div>' % g
    if kind == 'fee':
        return '<div class="i w"><svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="%s" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v10M15 9.5c0-1.1-1.3-2-3-2s-3 .9-3 2 1.3 1.7 3 2 3 .9 3 2-1.3 2-3 2-3-.9-3-2"/></svg></div>' % w
    if kind == 'cup':
        return '<div class="i w"><svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="%s" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8h12l-1.5 12h-9z"/><path d="M5 8h14M9 4h6l1 4H8z"/></svg></div>' % w
    if kind == 'swap':
        return '<div class="i"><svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="%s" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h13l-3-3M20 16H7l3 3"/></svg></div>' % g
    return ''


JS_HELPERS = r"""
  var tl = gsap.timeline({ paused: true });
  var Q = function(s){ return document.querySelector(s); };
  function tap(sel, at, opt){
    opt = opt || {};
    var host = Q(sel); if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    var r = document.createElement('i'); r.className = 'rip';
    var g = document.createElement('i'); g.className = 'ring';
    [r, g].forEach(function(e){ e.style.left = (opt.x == null ? 50 : opt.x) + '%'; e.style.top = (opt.y == null ? 50 : opt.y) + '%'; host.appendChild(e); });
    tl.fromTo(r, { scale:1.5, opacity:0 }, { scale:1, opacity:1, duration:.2, ease:'power2.out', immediateRender:false }, at - .2);
    tl.to(r, { scale:.82, duration:.09, ease:'power2.in' }, at);
    tl.to(r, { opacity:0, scale:1.05, duration:.35, ease:'power2.out' }, at + .2);
    tl.fromTo(g, { scale:.6, opacity:.9 }, { scale:2.4, opacity:0, duration:.6, ease:'power2.out', immediateRender:false }, at + .03);
    if (opt.press !== false) { tl.to(host, { scale:.96, duration:.09, ease:'power2.in' }, at); tl.to(host, { scale:1, duration:.3, ease:'power2.out' }, at + .09); }
  }
  var stepOn = null;
  function step(id, at, n){
    if (stepOn) tl.to(stepOn, { opacity:0, y:-12, duration:.3, ease:'power2.in' }, at - .3);
    stepOn = id;
    tl.fromTo(id, { opacity:0, y:16 }, { opacity:1, y:0, duration:.5, ease:'power2.out', immediateRender:false }, at);
    if (n) tl.to('#pg' + n, { scaleX:1, duration:.6, ease:'power2.inOut' }, at);
  }
  function stepOff(at){ if (stepOn) tl.to(stepOn, { opacity:0, y:-12, duration:.3, ease:'power2.in' }, at); stepOn = null; }
  function pop(id, at){ tl.fromTo(id, { opacity:0, scale:.94, y:10 }, { opacity:1, scale:1, y:0, duration:.35, ease:'back.out(1.6)', immediateRender:false }, at); }
  function hide(id, at){ tl.to(id, { opacity:0, scale:.96, duration:.22, ease:'power2.in' }, at); }
  function swap(a, b, at){ tl.to(a, { opacity:0, y:-6, duration:.2 }, at); tl.fromTo(b, { opacity:0, y:6 }, { opacity:1, y:0, duration:.25, immediateRender:false }, at + .12); }
  function toBedTab(at){
    tap('#t-nbed', at, { press:false });
    tl.to('#nav-act', { x:(390 - 48 - 16) / 3, duration:.45, ease:'power2.inOut' }, at + .1);
    tl.set('#n1', { className:'it' }, at + .2); tl.set('#t-nbed', { className:'it on' }, at + .2);
    tl.to('#s-home', { opacity:0, duration:.3 }, at + .2);
    tl.fromTo('#s-bed', { opacity:0, x:24 }, { opacity:1, x:0, duration:.4, ease:'power2.out', immediateRender:false }, at + .25);
  }
  function glow(at){ tl.fromTo('#hl', { opacity:0 }, { opacity:1, duration:.35, yoyo:true, repeat:3, ease:'sine.inOut', immediateRender:false }, at); }
  function notes(at, n){
    tl.to('#dev', { opacity:0, y:60, duration:.5, ease:'power2.in' }, at);
    tl.to('#prog', { opacity:0, duration:.3 }, at);
    tl.set('#notes', { opacity:1 }, at + .3);
    for (var i = 1; i <= n; i++) tl.fromTo('#nt' + i, { opacity:0, y:24 }, { opacity:1, y:0, duration:.45, ease:'power2.out', immediateRender:false }, at + .45 + (i - 1) * .55);
  }
  function outro(at, dur){
    stepOff(at);
    tl.to('#notes', { opacity:0, duration:.4 }, at);
    tl.to(['#title', '#brand'], { opacity:0, duration:.4 }, at);
    tl.fromTo('#outro', { opacity:0, y:20 }, { opacity:1, y:0, duration:.6, ease:'power2.out', immediateRender:false }, at + .35);
    tl.to('#root', { opacity:0, duration:.6, ease:'power1.in' }, dur - .6);
  }
  gsap.set(['.screen', '#dev', '#brand', '#title', '#prog'], { opacity:0 });
"""


def build(cfg):
    sfx = []

    def S(name, t, vol=0.4):
        sfx.append((name, t, vol))

    steps_html = ''.join('<div class="step" id="st%d"><div class="k">%s</div><div class="t">%s</div><div class="s">%s</div></div>' % (i + 1, k, t, s)
                         for i, (k, t, s) in enumerate(cfg['steps']))
    prog = ''.join('<i><b id="pg%d"></b></i>' % (i + 1) for i in range(cfg['nprog']))
    notes = ''.join('<div class="nt" id="nt%d">%s<div><b>%s</b><span>%s</span></div></div>' % (i + 1, ic_svg(ic), b, s)
                    for i, (ic, b, s) in enumerate(cfg['notes']))
    D = cfg['dur']
    js = JS_HELPERS + "  gsap.set('%s', { opacity:1 });\n" % cfg.get('first', '#s-home')
    js += """
  tl.fromTo('#brand', { opacity:0, y:-10 }, { opacity:1, y:0, duration:.5, ease:'power2.out', immediateRender:false }, .1);
  tl.fromTo('#title', { opacity:0, y:16 }, { opacity:1, y:0, duration:.6, ease:'power2.out', immediateRender:false }, .25);
  tl.to('#prog', { opacity:1, duration:.4 }, .6);
  tl.fromTo('#dev', { opacity:0, y:50 }, { opacity:1, y:0, duration:.8, ease:'power3.out', immediateRender:false }, .5);
"""
    S('chuyen.wav', .5, .35)
    js += cfg['js']
    js += "\n  outro(%s, %s);\n" % (cfg['outro'], D)
    S('chuyen.wav', cfg['outro'], .35)
    js += "  window.__timelines = window.__timelines || {};\n  window.__timelines['main'] = tl;\n"
    for (n, t, v) in cfg['sfx']:
        S(n, t, v)
    sfx.sort(key=lambda x: x[1])
    audio = '  <audio id="a-music" class="clip" data-start="0" data-duration="%s" src="assets/sfx/nhac_nen.mp3" data-volume="0.4" data-fade-out="2"></audio>\n' % D
    for i, (n, t, v) in enumerate(sfx):
        audio += '  <audio id="sfx%02d" class="clip" data-start="%s" data-duration="%s" src="assets/sfx/%s" data-volume="%s"></audio>\n' % (i + 1, round(t, 3), wav_len(n), n, v)

    html = """<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=1080, height=1920">
<title>%(name)s</title>
<script src="assets/js/gsap.min.js"></script>
<style>%(css)s%(extra_css)s</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="%(dur)s" data-width="1080" data-height="1920">
  <div id="brand"><img src="assets/img/logo_tc33.png" alt=""><b>The cafe 33</b><span>Hướng dẫn</span></div>
  <div id="title">%(title)s</div>
  <div id="prog">%(prog)s</div>
%(steps)s
  <div id="dev" data-layout-ignore><div id="phone"><div class="scr"><div class="vp" id="vp">
   <div class="island"></div>
   %(sbar)s
%(screens)s
   %(nav)s
   <div class="dim" id="dim"></div>
%(modals)s
   <div class="load" id="load"></div>
  </div></div></div></div>
  <div id="notes">%(notes)s</div>
  <div id="outro"><img src="assets/img/logo_tc33.png" alt=""><h2>%(otitle)s</h2><div class="url">the-cafe-33.web.app</div><p>%(osub)s</p></div>
%(audio)s</div>
<script>
(function(){%(js)s})();
</script>
</body>
</html>
""" % dict(name=cfg['name'], css=CSS, dur=D, title=cfg['title'], prog=prog, steps=steps_html, sbar=SBAR, screens=cfg.get('screens', HOME + '\n' + BED),
           extra_css=cfg.get('extra_css', ''),
           nav=NAV, modals=cfg['modals'], notes=notes, otitle=cfg['otitle'], osub=cfg['osub'], audio=audio, js=js)
    with open(os.path.join(ROOT, cfg['file']), 'w', encoding='utf-8') as f:
        f.write(html)
    print('viết', cfg['file'], D, 's,', len(sfx), 'âm thanh')


# ───────────────────────── ĐỔI GIỜ ─────────────────────────
M_RE = '''   <div class="mdl" id="m-re"><div class="x">✕</div>
    <h4>Đổi lịch đặt</h4><div class="sub">Chọn thời gian mới của bạn</div><div class="hint">Còn 2 lần đổi giờ cho lịch này</div>
    <div class="lb">Ngày</div><div class="box"><span>12/12/2026</span></div>
    <div class="row2"><div><div class="lb">Bắt đầu</div><div class="box" id="t-rs"><span id="rs-a">14:00</span><span id="rs-b" style="opacity:0">15:00</span></div></div>
     <div><div class="lb">Kết thúc</div><div class="box" id="t-re2"><span id="re-a">16:00</span><span id="re-b" style="opacity:0">17:00</span></div></div></div>
    <div class="ok" id="t-reok"><span id="reok-t">XÁC NHẬN ĐỔI</span><span class="spin" id="reok-s" style="position:absolute;opacity:0"></span></div>
   </div>
   <div class="mdl ap" id="m-ok"><div class="ic" style="background:#00a36c">''' + CHECK_ICON + '''</div><h4>Đổi lịch thành công</h4><p>Hẹn gặp đúng giờ nhé!<span style="color:#f59e0b">Còn 1 lần đổi giờ.</span></p><div class="ok" id="t-okk">ĐỒNG Ý</div></div>'''

DOI = dict(
    name='Hướng dẫn đổi giờ bed — The cafe 33', file='doi_gio.html', dur=27.0,
    title='Đổi giờ <em>bed</em>', nprog=4,
    steps=[
        ('Bước 1', 'Mở app, chọn tab <b>Đặt Bed</b>', 'the-cafe-33.web.app'),
        ('Bước 2', 'Ở thẻ <b>Lịch sắp tới</b>, bấm <b>Đổi giờ</b>', 'Lịch đã đặt luôn nằm đầu tab Đặt Bed'),
        ('Bước 3', 'Chọn <b>ngày và giờ mới</b>', 'Bấm vào ô giờ để đổi'),
        ('Bước 4', 'Bấm <b>Xác nhận đổi</b> — xong!', 'Lịch sắp tới cập nhật giờ mới ngay'),
        ('Cần nhớ', 'Vài quy tắc nhỏ khi đổi giờ', ''),
    ],
    notes=[
        ('swap', 'Mỗi lịch đổi tối đa 2 lần', 'App ghi rõ còn mấy lần đổi'),
        ('lock', 'Còn 10 phút tới giờ thì không đổi được', 'Đổi sớm để quán kịp sắp xếp'),
        ('bed', 'Khung giờ kín cả 4 bed', 'App báo đầy → chọn khung giờ khác'),
        ('clock', 'Cũng đổi được ở Tích điểm', 'Mục «Lịch sử đặt Bed» → Đổi giờ'),
    ],
    otitle='Hẹn bạn <em>đúng giờ.</em>', osub='Cần hỗ trợ? Nhắn fanpage <b>The cafe 33</b>',
    modals=M_RE, outro=23.6,
    js=r"""
  step('#st1', 1.4, 1);
  toBedTab(3.1);
  step('#st2', 4.4, 2);
  glow(4.9);
  tap('#t-re', 6.7);
  tl.to('#dim', { opacity:1, duration:.3 }, 6.95);
  pop('#m-re', 7.0);
  step('#st3', 7.8, 3);
  tap('#t-rs', 9.2); swap('#rs-a', '#rs-b', 9.35);
  tap('#t-re2', 10.5); swap('#re-a', '#re-b', 10.65);
  step('#st4', 11.8, 4);
  tap('#t-reok', 13.0);
  tl.to('#reok-t', { opacity:0, duration:.15 }, 13.1); tl.to('#reok-s', { opacity:1, duration:.15 }, 13.1);
  tl.to('#reok-s', { rotation:720, duration:.8, ease:'none' }, 13.1);
  hide('#m-re', 13.9);
  pop('#m-ok', 14.05);
  tl.to('#tm-a', { opacity:0, duration:.01 }, 14.1); tl.to('#tm-b', { opacity:1, duration:.01 }, 14.1);
  tap('#t-okk', 16.4);
  hide('#m-ok', 16.6);
  tl.to('#dim', { opacity:0, duration:.3 }, 16.6);
  glow(17.0);
  step('#st5', 18.6);
  notes(18.6, 4);
""",
    sfx=[('cham.wav', 3.1, .5), ('chuyen.wav', 3.3, .25), ('cham.wav', 6.7, .5), ('pop.wav', 7.0, .45),
         ('cham.wav', 9.2, .5), ('tick.wav', 9.4, .45), ('cham.wav', 10.5, .5), ('tick.wav', 10.7, .45),
         ('cham.wav', 13.0, .5), ('thanh_cong.wav', 14.05, .5), ('cham.wav', 16.4, .5),
         ('chuyen.wav', 18.6, .3), ('pop.wav', 19.05, .3), ('pop.wav', 19.6, .3), ('pop.wav', 20.15, .3), ('pop.wav', 20.7, .3)],
)

# ───────────────────────── HUỶ LỊCH ─────────────────────────
M_CX = '''   <div class="mdl" id="m-cf"><div class="o">the-cafe-33.web.app cho biết</div><p>Bạn chắc chắn muốn hủy lịch này?</p><div class="b"><div>Huỷ</div><div id="t-cfok" style="background:rgba(11,107,74,.1)">OK</div></div></div>
   <div class="mdl ap" id="m-ok"><div class="ic" style="background:#00a36c">''' + CHECK_ICON + '''</div><h4>Đã hủy</h4><p>Hủy lịch thành công!</p><div class="ok" id="t-okk">ĐỒNG Ý</div></div>'''

HUY = dict(
    name='Hướng dẫn huỷ lịch bed — The cafe 33', file='huy_bed.html', dur=25.0,
    title='Huỷ lịch <em>bed</em>', nprog=3,
    steps=[
        ('Bước 1', 'Mở app, chọn tab <b>Đặt Bed</b>', 'the-cafe-33.web.app'),
        ('Bước 2', 'Ở thẻ <b>Lịch sắp tới</b>, bấm <b>Huỷ lịch</b>', 'Lịch đã đặt luôn nằm đầu tab Đặt Bed'),
        ('Bước 3', 'Bấm <b>OK</b> để xác nhận huỷ', 'Lịch được huỷ ngay, quán nhận được liền'),
        ('Xong', 'Lịch đã được <b>huỷ</b>', 'Thẻ Lịch sắp tới biến mất khỏi tab'),
        ('Cần nhớ', 'Huỷ sớm để không mất phí', ''),
    ],
    notes=[
        ('ok', 'Huỷ trước giờ hơn 5 phút', 'Miễn phí'),
        ('fee', 'Huỷ sát giờ (≤ 5 phút) hoặc đã tới giờ', 'Lần đặt sau tính thêm 10.000đ phí huỷ muộn'),
        ('cup', 'Đã gọi nước trước mà huỷ sát giờ', 'Quán sẽ liên hệ để thu tiền nước'),
        ('swap', 'Chỉ muốn lùi giờ?', 'Dùng «Đổi giờ» thay vì huỷ'),
    ],
    otitle='Hẹn bạn <em>lần sau.</em>', osub='Cần hỗ trợ? Nhắn fanpage <b>The cafe 33</b>',
    modals=M_CX, outro=21.6,
    js=r"""
  step('#st1', 1.4, 1);
  toBedTab(3.1);
  step('#st2', 4.4, 2);
  glow(4.9);
  tap('#t-cx', 6.7);
  tl.to('#dim', { opacity:1, duration:.3 }, 6.95);
  pop('#m-cf', 7.0);
  step('#st3', 7.8, 3);
  tap('#t-cfok', 9.6);
  hide('#m-cf', 9.75);
  tl.to('#load', { opacity:1, duration:.15 }, 9.85); tl.to('#load', { rotation:540, duration:.75, ease:'none' }, 9.85); tl.to('#load', { opacity:0, duration:.15 }, 10.5);
  pop('#m-ok', 10.65);
  step('#st4', 11.1);
  tap('#t-okk', 12.9);
  hide('#m-ok', 13.1);
  tl.to('#dim', { opacity:0, duration:.3 }, 13.1);
  tl.to('#bkw', { opacity:0, scale:.96, duration:.35, ease:'power2.in' }, 13.5);
  tl.to('#below', { y:-(Q('#bkw').offsetHeight + 12), duration:.5, ease:'power2.inOut' }, 13.8);
  step('#st5', 16.2);
  notes(16.2, 4);
""",
    sfx=[('cham.wav', 3.1, .5), ('chuyen.wav', 3.3, .25), ('cham.wav', 6.7, .5), ('pop.wav', 7.0, .45),
         ('cham.wav', 9.6, .5), ('thanh_cong.wav', 10.65, .45), ('cham.wav', 12.9, .5), ('chuyen.wav', 13.5, .25),
         ('chuyen.wav', 16.2, .3), ('pop.wav', 16.65, .3), ('pop.wav', 17.2, .3), ('pop.wav', 17.75, .3), ('pop.wav', 18.3, .3)],
)

if __name__ == '__main__':
    build(DOI)
    build(HUY)
