/* nhac_quan.v8.js — Nhạc quán The cafe 33 trong manage.html (16/12/2026, chủ dự án yêu cầu đích danh).
 * v8 (18/12): nhật ký chạy thật (máy tính bảng Android, Cốc Cốc cho phát nền) — hết bài ở nền → bài kế nạp xong báo
 *   «chưa chạy» (-1) mãi, gọi phát lại không ăn, mở tab là chạy. Trang iPod của chủ dự án nạp bài kế NGAY trong sự kiện
 *   ENDED nên trình phát không lúc nào nằm yên ở nền → chuyển bài nền mượt. Làm theo:
 *   - hết bài → tính bài kế + loadVideoById NGAY trong sự kiện ENDED (bỏ chờ 250 ms / chờ nhịp của v2);
 *   - tab nền: KHÔNG tự nạp lại bài (bỏ «chưa kêu 25 s → nạp lại» và «giây đứng yên → nạp lại» của v7) — chỉ gọi phát lại
 *     trên bài đang có; tab mở vẫn như cũ (dựng lại player khi kẹt);
 *   - nhật ký ghi «Hết bài → nạp bài kế sau N ms» để đối chiếu.
 * v7 (17/12): nhật ký chạy thật (Chrome 156 máy tính) cho thấy KHÔNG phải phát câm mà: tab nền → YouTube phát ~30 giây
 *   (phần đã tải sẵn) rồi «đang tải» mãi; nhịp của trang cũng lặng 12 phút → Chrome làm chậm / đóng băng tab nền IM LẶNG
 *   (đang tải = im lặng → càng bị đóng băng → càng không tải tiếp). Bài MỚI nạp ở nền vẫn phát được (12:46:21).
 *   - Giữ tab «đang có tiếng»: Web Audio phát nền một âm 40 Hz cực nhỏ (không nghe được) từ lần chạm đầu → Chrome không
 *     xếp tab vào loại im lặng để đóng băng / hãm nhịp, YouTube trong tab tải tiếp bình thường.
 *   - Nhịp 1 giây chạy bằng Web Worker (nhịp của worker không bị hãm như setInterval của tab nền).
 *   - Giây đứng yên > 4 giây ở nền (> 10 giây khi tab mở): NẠP LẠI bài tại đúng giây đó (loadVideoById — cách đã chạy được ở nền; tua lại thì không ăn).
 * v6 (17/12): chạy thật — tab manage ở NỀN, khách gọi bài → đồng hồ vẫn chạy mà KHÔNG có tiếng / xoay tải.
 *   - YouTube nhúng bị trình duyệt chặn tự phát CÓ TIẾNG thì tự chuyển sang phát CÂM (vẫn báo PLAYING, giây vẫn tăng).
 *     Mỗi nhịp + lúc kêu: isMuted() / getVolume() → unMute() + setVolume(100); vẫn câm 3 nhịp khi tab mở → «Chạm để bật nhạc»
 *     (chạm bất kỳ chỗ nào → unMute + playVideo).
 *   - Đã kêu mà giây đứng yên > 10 giây (xoay tải giữa bài): tab nền → seekTo(giây đó) + playVideo; tab mở → dựng lại player tại giây đó.
 *   - Nhật ký phát của máy (80 dòng, localStorage nhac_quan_nk — còn sau F5): ⚙ → «Nhật ký phát» → Chép, gửi lại khi còn lỗi.
 * v5 (17/12): hộp cấu hình làm lại theo mẫu duyệt docs/mau/mau_manage_nhac_cau_hinh_v1.html — cột trái tối (đĩa xoay,
 *   bài đang phát, 3 mục có số đếm), List quán có ảnh + kéo ⠿ đổi thứ tự (chuột lẫn cảm ứng) + nút ⋯ (lên / xuống / xoá),
 *   Quảng cáo dạng thẻ xem trước, Từ cấm tách «của quán» / «có sẵn». Thông báo khi hộp đang mở hiện TRONG hộp
 *   (#toast của manage nằm dưới lớp top-layer của <dialog> showModal → bị lớp mờ che, không đọc được). Vòng phát không đổi.
 * v4 (17/12): ảnh quảng cáo không tải lên được (Firebase Storage chặn thư mục nhac_tc33/qc/ — dự án đã gặp ở quanlygieo).
 *   Thử Storage (15 giây); hỏng → nén ảnh ≤ 640px rồi lưu THẲNG vào RTDB dạng data:image/jpeg (như tầng 3 ảnh dụng cụ
 *   quanlygieo). Lời báo ghi rõ mã lỗi Storage. urlAnh nhận thêm data:image/…;base64 (music33.html cũng nhận).
 * v3 (17/12): tab manage ở NỀN (chủ quán mở tab / app khác) thì nhạc đứng sau 5–10 giây khi sang bài mới.
 *   - Không bao giờ phá / dựng lại player khi tab đang ẩn (Chrome không cho player MỚI tự phát ở tab nền → đứng tới khi mở tab);
 *     đang ẩn mà chưa kêu → chỉ gọi playVideo() lại trên player cũ (3 giây / lần). Mở lại tab → cho 3 giây rồi mới canh kẹt.
 *   - YouTube tự dừng (PAUSED) mà chủ quán không bấm Tạm dừng → tự phát lại (0,8 giây, rồi mỗi nhịp khi còn dừng).
 *   - Mở lại tab: nhạc đang dừng ngoài ý muốn → phát lại ngay.
 * v2 (16/12, sau khi chạy thật v1): chuyển bài bị kẹt «đang tải» mãi + đồng hồ / trang khách chạy trước khi nhạc kêu.
 *   - dang_phat + tt 'dang' chỉ ghi khi YouTube báo ĐANG PHÁT thật (giờ bắt đầu lấy từ giây thật của player);
 *   - canh kẹt: 8 giây sau lệnh phát mà chưa phát (không phải bị chặn tự phát) → dựng lại player cho bài đó
 *     (giống F5), tối đa 2 lần; vẫn kẹt → coi như lỗi bài, sang bài kế;
 *   - hết bài → sang bài kế sau 1 nhịp (không gọi loadVideoById ngay trong sự kiện ENDED);
 *   - chỗ bài quán bị cắt lưu cả lên cau_hinh/cat → hết bài khách phát tiếp đúng giây kể cả khi đã F5 / đổi máy.
 * Kế hoạch: docs/KE_HOACH_NHAC_TC33_16-12.md (mục 5). Trang khách: music33.html.
 *
 * Khung #nhacQuan nằm trong #sidebar, NGOÀI #nav / #view → render() của manage không đụng tới → chuyển mục không ngắt nhạc.
 * CSS: <style id="manage-nhac-quan"> trong manage.html (class nq-*). Dữ liệu RTDB nhac_tc33/ (+ nhac_tc33_sdt/ — SĐT đầy đủ).
 *
 * Vòng phát (CHỈ máy đang giữ «máy phát nhạc» — nhac_tc33/may_phat; bật ở máy nào thì máy đó phát, máy khác tự thôi):
 *   - đang phát list quán + có bài khách 'cho' cũ nhất đã gửi ≥ 5 giây → cắt list quán, phát bài khách (tt 'dang');
 *   - bài khách KHÔNG bao giờ cắt bài khách khác; hết bài → tt 'xong' → bài khách kế, không còn → list quán
 *     (bài quán bị cắt ngang thì phát tiếp từ chỗ bị cắt);
 *   - Chặn: bài đang phát → bỏ qua ngay; bài đang chờ → không phát (tt 'chan'). Chỉ chặn bài, không chặn SĐT;
 *   - lỗi phát → bài khách tt 'loi', sang bài kế.
 * Giới hạn 8 phút / 3 bài / từ cấm: chỉ kiểm ở trang khách (chủ dự án chốt) — ở đây không kiểm lại.
 */
(function () {
  'use strict';

  // [NQ-THUAN-BAT-DAU] — logic thuần, không đụng DOM / Firebase (tests/nhac_quan.test.js nạp đoạn này)
  var NQT = (function () {
    var YT_ID = /^[A-Za-z0-9_-]{11}$/, CHO_MS = 5000;
    function ytId(raw) {
      var t = String(raw || '').trim(); if (YT_ID.test(t)) return t;
      if (t && !/^[a-z]+:\/\//i.test(t) && /^(www\.|m\.|music\.)?(youtube\.com|youtu\.be|youtube-nocookie\.com)\//i.test(t)) t = 'https://' + t;
      try {
        var u = new URL(t), h = u.hostname.replace(/^(www|m|music)\./, '');
        if (h === 'youtu.be') { var a = u.pathname.slice(1, 12); return YT_ID.test(a) ? a : ''; }
        if (/(^|\.)youtube(-nocookie)?\.com$/.test(h)) {
          var id = u.searchParams.get('v') || '';
          if (!id) { var m = u.pathname.match(/\/(?:embed|shorts|live|v)\/([A-Za-z0-9_-]{11})/); id = m ? m[1] : ''; }
          return YT_ID.test(id) ? id : '';
        }
      } catch (e) {}
      return '';
    }
    /** Bài khách đang chờ, cũ nhất trước. */
    function choKhach(yeuCau) {
      return Object.keys(yeuCau || {}).map(function (k) { return Object.assign({ id: k }, yeuCau[k]); })
        .filter(function (v) { return v && v.tt === 'cho' && YT_ID.test(v.vid || ''); })
        .sort(function (a, b) { return (a.luc || 0) - (b.luc || 0) || (a.id < b.id ? -1 : 1); });
    }
    /** Việc cần làm ở nhịp này. o = { dang: bài đang phát {nguon} | null, yeuCau, bayGio }
     *  → { loai: 'giu' } | { loai: 'khach', id } | { loai: 'quan' } */
    function quyetDinh(o) {
      var dang = o.dang;
      if (dang && dang.nguon === 'khach') return { loai: 'giu' };
      var dau = choKhach(o.yeuCau)[0];
      if (dau && (dau.luc || 0) + CHO_MS <= o.bayGio) return { loai: 'khach', id: dau.id };
      return dang ? { loai: 'giu' } : { loai: 'quan' };
    }
    /** Chỉ số bài quán kế tiếp. kieu 'ngau_nhien' → khác bài vừa phát (khi list ≥ 2 bài). */
    function quanKeTiep(n, kieu, viTri, rand) {
      if (!(n > 0)) return -1;
      var vt = typeof viTri === 'number' && viTri >= 0 && viTri < n ? viTri : -1;
      if (kieu === 'ngau_nhien') {
        if (n === 1) return 0;
        var r = rand == null ? Math.random() : rand;
        if (vt < 0) return Math.min(n - 1, Math.floor(r * n));
        var k = Math.min(n - 2, Math.floor(r * (n - 1)));
        return k >= vt ? k + 1 : k;
      }
      return (vt + 1) % n;
    }
    /** List quán {id: {vid, ten, thuTu}} → mảng theo thứ tự. */
    function listQuan(obj) {
      return Object.keys(obj || {}).map(function (k) { return Object.assign({ id: k }, obj[k]); })
        .filter(function (v) { return v && YT_ID.test(v.vid || ''); })
        .sort(function (a, b) { return (a.thuTu || 0) - (b.thuTu || 0) || (a.id < b.id ? -1 : 1); });
    }
    function phut(giay) { giay = Math.max(0, Math.round(Number(giay) || 0)); var h = Math.floor(giay / 3600), m = Math.floor(giay % 3600 / 60), s = giay % 60;
      return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (s < 10 ? '0' : '') + s; }
    function sdtDep(s) { s = String(s || '').replace(/\D/g, ''); return s.length === 10 ? s.slice(0, 4) + ' ' + s.slice(4, 7) + ' ' + s.slice(7) : s; }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function urlAnh(u) { return typeof u === 'string' && (/^https:\/\/[^\s"'<>()\\]+$/.test(u) || /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/]+=*$/.test(u)) ? u : ''; }
    return { ytId: ytId, choKhach: choKhach, quyetDinh: quyetDinh, quanKeTiep: quanKeTiep, listQuan: listQuan,
      phut: phut, sdtDep: sdtDep, esc: esc, urlAnh: urlAnh, CHO_MS: CHO_MS, YT_ID: YT_ID };
  })();
  // [NQ-THUAN-KET-THUC]
  window.NhacQuanThuan = NQT;

  var khung = document.getElementById('nhacQuan'), sb = document.getElementById('sidebar');
  if (!khung || !sb) return;

  var R = 'nhac_tc33', R_SDT = 'nhac_tc33_sdt', LS_KHUNG = 'nhac_quan_khung', LS_MAY = 'nhac_quan_may_id', LS_BAT = 'nhac_quan_bat';
  var esc = NQT.esc, phut = NQT.phut;
  var maMay = (function () {
    var m = ''; try { m = localStorage.getItem(LS_MAY) || ''; } catch (e) {}
    if (!/^m[a-z0-9]{8,}$/.test(m)) { m = 'm' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); try { localStorage.setItem(LS_MAY, m); } catch (e) {} }
    return m;
  })();
  var S = {
    db: null, lech: 0, yeuCau: {}, list: [], cauHinh: {}, dangPhat: null, mayPhat: null, qc: {}, tuCam: {}, sdt: {},
    laMay: false,       // máy này đang giữ quyền phát
    hien: null,         // bài máy này đang phát {nguon, id, vid, ten, tacGia, tenKhach, dai, quanI}
    dung: false,        // chủ quán bấm Tạm dừng
    quanCat: null,      // bài quán bị bài khách cắt ngang {id, giay, luc} — bản trên RTDB: cau_hinh/cat
    loiLien: 0, choCham: false, choChamHen: 0, xacNhan: {}, tab: 'list',
    chuaKeu: false,     // đã ra lệnh phát bài hien nhưng YouTube chưa báo PLAYING
    lenhLuc: 0,         // lúc ra lệnh phát (đồng hồ máy) — canh kẹt
    lenhGiay: 0         // giây bắt đầu của lệnh phát
  };
  var KET_MS = 8000, TAO_LAI_TOI_DA = 2, DUNG_GIAY_MS = 10000, DUNG_NEN_MS = 4000;
  /** Nhịp 1 giây: Web Worker (tab nền không bị hãm như setInterval); không tạo được → setInterval. */
  function chayNhip() {
    try {
      var u = URL.createObjectURL(new Blob(['setInterval(function(){postMessage(0)},1000)'], { type: 'text/javascript' }));
      var w = new Worker(u); w.onmessage = function () { nhip(); }; S.nhipWorker = true; return;
    } catch (e) {}
    setInterval(nhip, 1000);
  }
  /** Giữ tab «đang có tiếng»: âm 40 Hz biên độ 0,001 (≈ −60 dB, loa không phát ra được) — Chrome không đóng băng tab đang có tiếng.
   *  AudioContext chỉ chạy sau thao tác người dùng → gọi lại ở mỗi lần chạm. */
  var giuAc = null;
  function giuThuc() {
    if (!S.laMay) return;
    try {
      if (!giuAc) {
        var C = window.AudioContext || window.webkitAudioContext; if (!C) return;
        giuAc = new C();
        var o = giuAc.createOscillator(), g = giuAc.createGain();
        o.frequency.value = 40; g.gain.value = 0.001; o.connect(g); g.connect(giuAc.destination); o.start();
        giuAc.onstatechange = function () { ghiNk('Giữ tab thức: ' + (giuAc.state === 'running' ? 'đang chạy' : giuAc.state)); };
      }
      if (giuAc.state !== 'running') giuAc.resume().catch(function () {});
    } catch (e) {}
  }
  document.addEventListener('pointerdown', giuThuc, true);
  document.addEventListener('keydown', giuThuc, true);
  // ---- Nhật ký phát (máy này) — để chẩn đoán lỗi chạy thật; còn sau F5
  var LS_NK = 'nhac_quan_nk', NK = [];
  try { NK = JSON.parse(localStorage.getItem(LS_NK) || '[]') || []; if (!Array.isArray(NK)) NK = []; } catch (e) { NK = []; }
  function ghiNk(t) {
    var d = new Date(), h = function (n) { return (n < 10 ? '0' : '') + n; };
    NK.push(h(d.getDate()) + '/' + h(d.getMonth() + 1) + ' ' + h(d.getHours()) + ':' + h(d.getMinutes()) + ':' + h(d.getSeconds()) + (document.hidden ? ' [nền] ' : ' ') + t);
    if (NK.length > 80) NK.splice(0, NK.length - 80);
    try { localStorage.setItem(LS_NK, JSON.stringify(NK)); } catch (e) {}
    if (S.tab === 'nk' && document.getElementById('nqhNk')) document.getElementById('nqhNk').textContent = NK.slice().reverse().join('\n');
  }
  function bayGio() { return Date.now() + S.lech; }
  function ref(p) { return S.db.ref(p); }
  function baoLoi(e) { try { console.warn('[nhac_quan]', e); } catch (x) {} bao('Nhạc quán: không lưu được, kiểm tra mạng rồi thử lại.', true); }
  /** Hộp nhạc đang mở → thông báo nổi trong hộp (toast của manage bị lớp mờ của <dialog> che); không thì toast thường.
   *  «Tiêu đề (chi tiết).» → dòng đậm + dòng phụ. vang = cảnh báo (giữ lâu hơn). */
  var tbHen = 0;
  function bao(t, vang) {
    var o = document.getElementById('nqhTb'), d = document.getElementById('dialog');
    if (!o || !d || !d.open) { if (typeof window.toast === 'function') window.toast(t); return; }
    var m = /^(.*?)\s*\((.*)\)\.?$/.exec(t) || [];
    o.className = 'nqh-tb hien' + (vang ? ' vang' : '');
    o.innerHTML = '<span class="nqh-tbi">' + ico(vang ? 'chu_y' : 'tick') + '</span><div><b>' + esc(m[1] || t) + '</b>' + (m[2] ? '<span>' + esc(m[2]) + '</span>' : '') + '</div>';
    clearTimeout(tbHen); tbHen = setTimeout(function () { o.classList.remove('hien'); }, vang ? 7000 : 3200);
  }

  // ---------------- Biểu tượng (cùng nét với icon() của manage) ----------------
  var P = {
    play: '<path d="M7 4.8v14.4a1 1 0 0 0 1.5.86l11.6-7.2a1 1 0 0 0 0-1.72L8.5 3.94A1 1 0 0 0 7 4.8z" fill="currentColor" stroke="none"/>',
    pause: '<rect x="6" y="4.5" width="4" height="15" rx="1.2" fill="currentColor" stroke="none"/><rect x="14" y="4.5" width="4" height="15" rx="1.2" fill="currentColor" stroke="none"/>',
    next: '<path d="M5 5.6v12.8a1 1 0 0 0 1.55.83L15.5 13.3V18a1 1 0 0 0 2 0V6a1 1 0 0 0-2 0v4.7L6.55 4.77A1 1 0 0 0 5 5.6z" fill="currentColor" stroke="none"/>',
    ban: '<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>',
    expand: '<path d="M14 4h6v6M10 20H4v-6M20 4l-6.5 6.5M4 20l6.5-6.5"/>',
    shrink: '<path d="M4 14h6v6M20 10h-6V4M10 14l-6.5 6.5M14 10l6.5-6.5"/>',
    down: '<path d="M6 9l6 6 6-6"/>',
    up: '<path d="M6 15l6-6 6 6"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01" stroke-width="2.6"/>',
    shuffle: '<path d="M16 4h4v4M4 19.5L20 4M20 16v4h-4M14.5 14.5L20 20M4 4.5l5 5"/>',
    music: '<path d="M9 18V5.5l11-2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
    sliders: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
    close: '<path d="M18 6L6 18M6 6l12 12"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/>',
    image: '<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="M20.5 16l-5-5-9 8.5"/>',
    speaker: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/>',
    tick: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    chu_y: '<path d="M12 7v6M12 17h.01"/>',
    them: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
    cam: '<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>',
    yt: '<rect x="2" y="5" width="20" height="14" rx="4.5" fill="#ff1f1f" stroke="none"/><path d="M10 9l5 3-5 3z" fill="#fff" stroke="none"/>'
  };
  function ico(k, cls) { return '<svg class="icon nq-i ' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (P[k] || '') + '</svg>'; }
  function anh(vid, co) { return NQT.YT_ID.test(vid || '') ? 'https://i.ytimg.com/vi/' + vid + '/' + (co || 'mqdefault') + '.jpg' : ''; }
  var MAU = ['#3a7052', '#2b57a8', '#a47b31', '#ae5a4f', '#0f766e', '#7c3aed', '#c2410c', '#475569'];
  function mauTen(t) { var h = 0; t = String(t || ''); for (var i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0; return MAU[h % MAU.length]; }
  function chuDau(t) { var c = String(t || '?').trim().split(/\s+/).pop() || '?'; return c.charAt(0).toLocaleUpperCase('vi'); }

  // ---------------- Khung (dựng MỘT lần — #nqVideo không bao giờ bị dựng lại, nhạc không đứt) ----------------
  khung.innerHTML =
    '<div class="nq-dau"><span class="nq-t"><span class="nq-song" id="nqSong"><i></i><i></i><i></i></span>Nhạc quán</span>' +
    '<button class="nq-ib" id="nqMoNhac" type="button" title="Mở rộng nhạc" aria-label="Mở rộng nhạc">' + ico('expand') + '</button>' +
    '<button class="nq-ib" id="nqThu" type="button" title="Thu nhạc" aria-label="Thu nhạc thành thanh nhỏ">' + ico('down') + '</button></div>' +
    '<div class="nq-vd" id="nqVd"><div class="nq-anh" id="nqAnh"></div><div class="nq-vd-o"><div id="nqVideo"></div></div>' +
    '<span class="nq-chip" id="nqChip" hidden></span><button class="nq-cham" id="nqCham" type="button" hidden>' + ico('speaker') + 'Chạm để bật nhạc</button></div>' +
    '<div class="nq-tt"><b id="nqTen">Đang tải…</b><span id="nqAi"></span></div>' +
    '<div class="nq-tien" id="nqTien"><div class="nq-vach"><i id="nqVach"></i></div><div class="nq-so"><span id="nqDa">0:00</span><span id="nqTong">0:00</span></div></div>' +
    '<div class="nq-dk" id="nqDk">' +
    '<button class="nq-phu nq-do" id="nqChan" type="button" title="Chặn bài khách này" aria-label="Chặn bài khách này">' + ico('ban') + '</button>' +
    '<button class="nq-phat" id="nqPhat" type="button" aria-label="Tạm dừng">' + ico('pause') + '</button>' +
    '<button class="nq-phu" id="nqBo" type="button" title="Bỏ qua" aria-label="Bỏ qua bài này">' + ico('next') + '</button></div>' +
    '<div class="nq-may" id="nqMay" hidden><span id="nqMayChu"></span><button type="button" id="nqBatMay">Phát trên máy này</button></div>' +
    '<div class="nq-hc"><b>Tiếp theo</b><span id="nqHcSo"></span></div>' +
    '<div class="nq-ds" id="nqDs"></div>' +
    '<div class="nq-cuoi"><span id="nqKieu"></span><b id="nqCuoi">List quán</b>' +
    '<button class="nq-ib" id="nqCaiDat" type="button" title="List quán · Quảng cáo · Từ cấm" aria-label="Cài đặt nhạc quán">' + ico('sliders') + '</button></div>' +
    '<div class="nq-mini" id="nqMini"><button class="nq-mini-th" id="nqMiniTh" type="button" aria-label="Mở khung nhạc"><span id="nqMiniAnh"></span></button>' +
    '<div class="nq-mini-nd"><b id="nqMiniTen"></b><span id="nqMiniAi"></span></div>' +
    '<button class="nq-phat nq-nho" id="nqMiniPhat" type="button" aria-label="Tạm dừng">' + ico('pause') + '</button>' +
    '<button class="nq-ib" id="nqMiniMo" type="button" title="Mở rộng nhạc" aria-label="Mở khung nhạc">' + ico('expand') + '</button></div>';
  function $(id) { return document.getElementById(id); }

  // ---- Bố cục: chia đôi (mặc định) | mở rộng nhạc | thu nhạc. Sidebar hẹp (761–1050px) → nút tròn, bấm mở khung nổi.
  var hep = window.matchMedia ? window.matchMedia('(max-width:1050px) and (min-width:761px)') : { matches: false };
  var kieuKhung = 'chia'; try { kieuKhung = localStorage.getItem(LS_KHUNG) || 'chia'; } catch (e) {}
  function datKhung(k) {
    if (['chia', 'nhac', 'menu'].indexOf(k) < 0) k = 'chia';
    kieuKhung = k; try { localStorage.setItem(LS_KHUNG, k); } catch (e) {}
    apKhung();
  }
  function apKhung() {
    var laHep = hep.matches, noi = khung.classList.contains('noi');
    sb.classList.toggle('nq-co', !laHep);
    sb.classList.toggle('nq-nhac', !laHep && kieuKhung === 'nhac');
    sb.classList.toggle('nq-menu', !laHep && kieuKhung === 'menu');
    khung.classList.toggle('gon', laHep ? !noi : kieuKhung === 'menu');
    if (!laHep) khung.classList.remove('noi');
    var moNhac = $('nqMoNhac');
    moNhac.innerHTML = ico(laHep || kieuKhung === 'nhac' ? 'shrink' : 'expand');
    moNhac.title = moNhac.ariaLabel = laHep ? 'Đóng khung nhạc' : kieuKhung === 'nhac' ? 'Chia đôi menu và nhạc' : 'Mở rộng nhạc';
    $('nqThu').hidden = laHep || kieuKhung === 'menu';
  }
  $('nqMoNhac').onclick = function () { if (hep.matches) { khung.classList.remove('noi'); apKhung(); } else datKhung(kieuKhung === 'nhac' ? 'chia' : 'nhac'); };
  $('nqThu').onclick = function () { datKhung('menu'); };
  function moTuMini() { if (hep.matches) { khung.classList.add('noi'); apKhung(); } else datKhung('chia'); }
  $('nqMiniMo').onclick = moTuMini; $('nqMiniTh').onclick = moTuMini;
  if (hep.addEventListener) hep.addEventListener('change', apKhung); else if (hep.addListener) hep.addListener(apKhung);
  document.addEventListener('pointerdown', function (e) {   // khung nổi (sidebar hẹp): bấm ra ngoài thì đóng
    if (khung.classList.contains('noi') && !khung.contains(e.target) && !(e.target.closest && e.target.closest('dialog'))) { khung.classList.remove('noi'); apKhung(); }
  }, true);
  apKhung();

  // ---------------- Kết nối: đợi manage đăng nhập xong (manage tự khởi tạo Firebase + đăng nhập) ----------------
  (function doiFirebase() {
    if (window.firebase && firebase.apps && firebase.apps.length && firebase.auth) {
      firebase.auth().onAuthStateChanged(function (u) { if (u && !S.db) batDau(); });
    } else setTimeout(doiFirebase, 400);
  })();

  var huyYeuCau = null;
  function ngheYeuCau() {   // chỉ lấy 3 giờ gần nhất (như trang khách); gắn lại mỗi 30 phút để mốc không cũ dần
    if (huyYeuCau) huyYeuCau();
    var q = ref(R + '/yeu_cau').orderByChild('luc').startAt(bayGio() - 3 * 3600 * 1000);
    var fn = q.on('value', function (s) { S.yeuCau = s.val() || {}; khiYeuCauDoi(); }, baoLoi);
    huyYeuCau = function () { q.off('value', fn); };
  }
  function batDau() {
    S.db = firebase.database();
    ref('.info/serverTimeOffset').on('value', function (s) { S.lech = Number(s.val()) || 0; });
    ngheYeuCau(); setInterval(ngheYeuCau, 30 * 60 * 1000);
    ref(R + '/dang_phat').on('value', function (s) { S.dangPhat = s.val(); ve(); docSdt(); });
    ref(R + '/list_quan').on('value', function (s) { S.list = NQT.listQuan(s.val()); ve(); veHop(); });
    ref(R + '/cau_hinh').on('value', function (s) { S.cauHinh = s.val() || {}; ve(); veHop(); });
    ref(R + '/quang_cao').on('value', function (s) { S.qc = s.val() || {}; veHop(); });
    ref(R + '/tu_cam').on('value', function (s) { S.tuCam = s.val() || {}; veHop(); });
    ref(R + '/may_phat').on('value', function (s) { S.mayPhat = s.val(); khiMayPhatDoi(); });
    chayNhip();
  }

  // ---------------- Máy phát nhạc (một máy duy nhất) ----------------
  function khiMayPhatDoi() {
    var cuaMinh = !!(S.mayPhat && S.mayPhat.id === maMay), muonBat = false;
    try { muonBat = localStorage.getItem(LS_BAT) === '1'; } catch (e) {}
    if (cuaMinh && !S.laMay) { S.laMay = true; khoiPlayer(); }
    else if (!cuaMinh && S.laMay) {
      S.laMay = false; dungPlayer(); try { localStorage.removeItem(LS_BAT); } catch (e) {}
      bao('Máy khác đã nhận phát nhạc — máy này thôi phát.');
    } else if (!cuaMinh && muonBat && !S.mayPhat) nhanMay();   // máy này từng phát, chưa máy nào giữ → nhận lại
    ve();
  }
  function tenMay() { var ua = navigator.userAgent || ''; return /Android/i.test(ua) ? (/Mobile/i.test(ua) ? 'Điện thoại Android' : 'Máy tính bảng Android') : /iPhone|iPad/i.test(ua) ? 'iPhone / iPad' : 'Máy tính'; }
  function nhanMay() {
    try { localStorage.setItem(LS_BAT, '1'); } catch (e) {}
    ref(R + '/may_phat').set({ id: maMay, ten: tenMay(), luc: firebase.database.ServerValue.TIMESTAMP }).catch(baoLoi);
  }
  $('nqBatMay').onclick = function () {
    if (S.mayPhat && S.mayPhat.id !== maMay && !xacNhan('may', this, 'Nhận phát?')) return;
    nhanMay();
  };

  // ---------------- YouTube ----------------
  var ytApi = null, pl = null, plSan = false;
  function napYt() {
    if (ytApi) return ytApi;
    ytApi = new Promise(function (ok, hong) {
      if (window.YT && window.YT.Player) return ok();
      var truoc = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = function () { if (truoc) try { truoc(); } catch (e) {} ok(); };
      var sc = document.createElement('script'); sc.src = 'https://www.youtube.com/iframe_api';
      sc.onerror = function () { ytApi = null; hong(new Error('mang')); };
      document.head.appendChild(sc);
    });
    return ytApi;
  }
  /** Tạo player. vao = {vid, giay} → player mở thẳng bài đó (dựng lại khi kẹt); không có → chờ khoiPhuc(). */
  function taoPlayer(vao) {
    var pv = { autoplay: 1, playsinline: 1, controls: 0, rel: 0, iv_load_policy: 3, disablekb: 1, fs: 0 };
    if (vao) pv.start = Math.max(0, Math.floor(vao.giay || 0));
    var cfg = { width: '100%', height: '100%', playerVars: pv,
      events: {
        onReady: function (e) {
          if (e && e.target && e.target !== pl) return;
          plSan = true;
          if (vao) { try { pl.playVideo(); } catch (x) {} } else khoiPhuc();
        },
        onStateChange: function (e) {
          if (e && e.target && e.target !== pl) return;
          ghiNk('YouTube: ' + ({ '-1': 'chưa chạy', 0: 'hết bài', 1: 'đang phát', 2: 'tạm dừng', 3: 'đang tải', 5: 'sẵn sàng' }[e.data] || e.data) + (S.hien ? ' · ' + (S.hien.ten || S.hien.vid) : ''));
          if (e.data === YT.PlayerState.PLAYING) khiDangKeu();
          else if (e.data === YT.PlayerState.ENDED) hetBai();
          else if (e.data === YT.PlayerState.PAUSED) khiTuDung();
        },
        onError: function (e) { if (e && e.target && e.target !== pl) return; ghiNk('YouTube lỗi ' + e.data); loiBai(e.data); }
      } };
    if (vao) cfg.videoId = vao.vid;
    pl = new YT.Player('nqVideo', cfg);
  }
  function khoiPlayer() {
    if (pl) { plSan && khoiPhuc(); return; }
    napYt().then(function () {
      if (pl || !S.laMay) return;
      taoPlayer(null);
    }, function () { bao('Nhạc quán: không tải được YouTube, kiểm tra mạng.'); });
  }
  /** YouTube kẹt tải: bỏ iframe cũ, dựng player mới mở thẳng bài đang cần (như F5 nhưng không tải lại trang). */
  function dungLaiPlayer() {
    var b = S.hien; if (!b) return;
    b.lanTao = (b.lanTao || 0) + 1;
    ghiNk('Dựng lại player (lần ' + b.lanTao + ') tại giây ' + S.lenhGiay);
    try { pl && pl.destroy(); } catch (e) {}
    pl = null; plSan = false;
    var o = khung.querySelector('.nq-vd-o'); if (o) o.innerHTML = '<div id="nqVideo"></div>';
    S.lenhLuc = Date.now(); datCham(false);
    taoPlayer({ vid: b.vid, giay: S.lenhGiay });
    henCham(b); ve();
  }
  /** YouTube báo PLAYING. Lần đầu của bài → lúc này mới ghi dang_phat (giờ bắt đầu theo giây thật) + tt 'dang'. */
  function khiDangKeu() {
    S.loiLien = 0; datCham(false); clearTimeout(S.choChamHen);
    S.tCu = giayPlayer(0); S.tLuc = Date.now(); giuTieng();
    var b = S.hien;
    if (b && S.chuaKeu) {
      S.chuaKeu = false;
      if (S.dung) { S.dung = false; }
      ghiDangPhat(b);
      if (b.nguon === 'khach') datTt(b.id, 'dang');
    } else if (S.dung) { S.dung = false; ghiTiepTuc(); }
    ve();
  }
  function giayPlayer(du) { var t = du || 0; try { t = pl.getCurrentTime() || t; } catch (e) {} return t; }
  function ghiDangPhat(b) {
    var giay = giayPlayer(S.lenhGiay);
    var dp = { vid: b.vid, ten: b.ten || 'Bài hát', tacGia: b.tacGia || '', nguon: b.nguon, id: b.id || '', dai: Number(b.dai) || 0,
      batDau: Math.round(bayGio() - giay * 1000) };
    if (b.nguon === 'khach') dp.tenKhach = b.tenKhach || '';
    ref(R + '/dang_phat').set(dp).catch(baoLoi);
  }
  function dungPlayer() {
    try { pl && pl.stopVideo(); } catch (e) {}
    S.chuaKeu = false; S.hien = null; S.quanCat = null; S.dung = false; datCham(false);
  }
  /** Mở lại manage giữa bài: phát tiếp đúng bài trong dang_phat từ chỗ đang tới (bài còn > 3 giây). */
  function khoiPhuc() {
    var d = S.dangPhat;
    if (d && NQT.YT_ID.test(d.vid || '') && !S.hien) {
      var giay = typeof d.dungTai === 'number' ? d.dungTai : (bayGio() - (d.batDau || 0)) / 1000;
      var conBai = d.nguon !== 'khach' || (S.yeuCau[d.id] && S.yeuCau[d.id].tt === 'dang');
      if (conBai && giay >= 0 && (!d.dai || giay < d.dai - 3)) {
        var qi = d.nguon === 'quan' ? S.list.findIndex(function (x) { return x.id === d.id; }) : -1;
        if (d.nguon === 'khach' || qi >= 0) { phat(Object.assign({}, d, { quanI: qi }), giay); return; }
      }
      if (d.nguon === 'khach' && S.yeuCau[d.id] && S.yeuCau[d.id].tt === 'dang') datTt(d.id, 'xong');
    }
    nhip();
  }
  /** Ra lệnh phát. dang_phat / tt 'dang' CHƯA ghi ở đây — đợi YouTube báo PLAYING (khiDangKeu). */
  function phat(bai, giay) {
    giay = Math.max(0, Math.floor(giay || 0));
    S.hien = bai; S.dung = false; S.chuaKeu = true; S.lenhLuc = Date.now(); S.lenhGiay = giay; S.tatTieng = 0;
    ghiNk('Phát ' + (bai.nguon === 'khach' ? 'bài khách' : 'bài quán') + ' «' + (bai.ten || bai.vid) + '»' + (giay ? ' từ giây ' + giay : ''));
    try { pl.loadVideoById({ videoId: bai.vid, startSeconds: giay }); } catch (e) { dungLaiPlayer(); return; }
    henCham(bai);
    ve();
  }
  function henCham(bai) {
    clearTimeout(S.choChamHen);   // trình duyệt chặn tự phát có tiếng → hiện «Chạm để bật nhạc»
    S.choChamHen = setTimeout(function () {
      var st = -9; try { st = pl.getPlayerState(); } catch (e) {}
      if (S.hien === bai && S.chuaKeu && !S.dung && st !== YT.PlayerState.PLAYING && st !== YT.PlayerState.BUFFERING) datCham(true);
    }, 3500);
  }
  function datCham(co) { if (S.choCham === co) return; S.choCham = co; $('nqCham').hidden = !co; khung.classList.toggle('cho-cham', co); ve(); }
  function chamBat() { if (!S.choCham || !pl) return; ghiNk('Chạm → bật tiếng + phát'); try { pl.unMute(); pl.setVolume(100); pl.playVideo(); } catch (e) {} S.tatTieng = 0; setTimeout(giuTieng, 600); }
  $('nqCham').onclick = chamBat;
  document.addEventListener('pointerdown', function () { if (S.choCham) chamBat(); }, true);

  function datTt(id, tt) { if (id) ref(R + '/yeu_cau/' + id + '/tt').set(tt).catch(baoLoi); }
  function ghiTiepTuc() {
    if (S.chuaKeu) return;
    var t = 0; try { t = pl.getCurrentTime() || 0; } catch (e) {}
    ref(R + '/dang_phat').update({ dungTai: null, batDau: Math.round(bayGio() - t * 1000) }).catch(baoLoi);
  }

  // ---------------- Vòng phát ----------------
  function nhip() {
    veTien(); veHangChoDem();
    if (!S.laMay || S.dung) return;
    if (canhKet()) return;
    if (!giuAc || giuAc.state !== 'running') giuThuc();
    giuNhacChay(); giuTieng(); canhDungGiay();
    if (!plSan) return;
    var d = NQT.quyetDinh({ dang: S.hien, yeuCau: S.yeuCau, bayGio: bayGio() });
    if (d.loai === 'khach') phatKhach(d.id);
    else if (d.loai === 'quan') phatQuan();
  }
  /** Canh kẹt «đang tải» mãi: quá KET_MS chưa PLAYING (và không phải đang chờ chạm vì bị chặn tự phát). true = đã xử lý. */
  function canhKet() {
    if (!S.hien || !S.chuaKeu || Date.now() - S.lenhLuc < KET_MS) return false;
    var st = -9; try { st = pl.getPlayerState(); } catch (e) {}
    if (plSan && st === YT.PlayerState.PLAYING) { khiDangKeu(); return false; }
    if (document.hidden) { if (Date.now() - thuLuc >= 3000) ghiNk('Chưa kêu sau ' + Math.round((Date.now() - S.lenhLuc) / 1000) + ' s (trạng thái ' + st + ') → gọi phát lại'); thuPhatLai(); return false; }   // tab nền: KHÔNG dựng lại player (player mới không được tự phát ở nền)
    var ket = st === YT.PlayerState.BUFFERING || !plSan;   // xoay «đang tải» mãi
    if (S.choCham && !ket) return false;                   // đang chờ chạm (bị chặn tự phát) → đợi người chạm
    if ((S.hien.lanTao || 0) < TAO_LAI_TOI_DA) { dungLaiPlayer(); return true; }
    if (ket) { loiBai(-2); return true; }
    datCham(true); return false;
  }
  /** Gọi playVideo() lại trên player đang có — tối đa 3 giây / lần. */
  var thuLuc = 0;
  function thuPhatLai() {
    if (!pl || !plSan || S.dung || !S.hien || Date.now() - thuLuc < 3000) return;
    thuLuc = Date.now();
    try { pl.playVideo(); } catch (e) {}
  }
  /** YouTube tự dừng giữa bài (tab nền, mạng chập chờn…) mà chủ quán không bấm Tạm dừng → phát lại. */
  function khiTuDung() {
    if (S.dung || !S.hien) return;
    setTimeout(function () {
      var st = -9; try { st = pl.getPlayerState(); } catch (e) {}
      if (!S.dung && S.hien && st === YT.PlayerState.PAUSED) { thuLuc = 0; thuPhatLai(); }
    }, 800);
  }
  function giuNhacChay() {   // mỗi nhịp: bài đã kêu mà đang PAUSED ngoài ý muốn → phát lại
    if (!plSan || !S.hien || S.dung || S.chuaKeu) return;
    var st = -9; try { st = pl.getPlayerState(); } catch (e) {}
    if (st === YT.PlayerState.PAUSED) thuPhatLai();
  }
  /** YouTube phát CÂM (trình duyệt chặn tự phát có tiếng → YouTube tự tắt tiếng, vẫn báo PLAYING) → bật tiếng lại. */
  function giuTieng() {
    if (!pl || !plSan || !S.hien || S.dung || S.chuaKeu) return;
    var cam = false, am = 100;
    try { cam = !!pl.isMuted(); am = Number(pl.getVolume()); } catch (e) { return; }
    if (!cam && !(am < 5)) { S.tatTieng = 0; if (S.choCham) datCham(false); return; }
    S.tatTieng = (S.tatTieng || 0) + 1;
    if (S.tatTieng === 1 || S.tatTieng % 10 === 0) ghiNk('YouTube đang phát CÂM (tắt tiếng=' + cam + ', âm lượng=' + am + ') → bật tiếng lại');
    try { pl.unMute(); if (am < 5) pl.setVolume(100); } catch (e) {}
    if (S.tatTieng >= 3 && !document.hidden) datCham(true);   // trình duyệt không cho bật bằng mã → chờ chạm
  }
  /** Đã kêu mà giây đứng yên (xoay tải giữa bài) → nền (> 4 s): gọi phát lại; mở tab (> 10 s): dựng lại player tại đó. */
  function canhDungGiay() {
    if (!pl || !plSan || !S.hien || S.dung || S.chuaKeu) return;
    var t = giayPlayer(-1); if (t < 0) return;
    if (t > (S.tCu || 0) + 0.25 || t < (S.tCu || 0) - 1) { S.tCu = t; S.tLuc = Date.now(); return; }
    var nguong = document.hidden ? DUNG_NEN_MS : DUNG_GIAY_MS;
    if (Date.now() - (S.tLuc || Date.now()) < nguong) return;
    var st = -9; try { st = pl.getPlayerState(); } catch (e) {}
    S.tLuc = Date.now();
    var cach = document.hidden ? 'goi' : (S.hien.lanTao || 0) < TAO_LAI_TOI_DA + 2 ? 'dung' : 'nap';   // v8: tab nền không nạp lại (thêm một lần trình phát nằm yên)
    ghiNk('Giây đứng yên ở ' + Math.floor(t) + ' quá ' + nguong / 1000 + ' s (trạng thái ' + st + ') → ' + (cach === 'goi' ? 'gọi phát lại' : cach === 'dung' ? 'dựng lại player' : 'nạp lại bài tại giây này'));
    if (cach === 'goi') { thuLuc = 0; thuPhatLai(); }
    else if (cach === 'nap') phat(S.hien, t);
    else { S.lenhGiay = Math.floor(t); dungLaiPlayer(); }
  }
  document.addEventListener('visibilitychange', function () {
    if (S.laMay && S.hien) ghiNk(document.hidden ? 'Tab chuyển xuống nền' : 'Tab mở lại');
    if (document.hidden || !S.laMay || !S.hien || S.dung) return;
    giuTieng();
    if (S.chuaKeu) S.lenhLuc = Math.max(S.lenhLuc, Date.now() - KET_MS + 3000);   // vừa mở lại tab → 3 giây rồi mới canh kẹt
    var st = -9; try { st = pl.getPlayerState(); } catch (e) {}
    if (st !== YT.PlayerState.PLAYING && st !== YT.PlayerState.BUFFERING) { thuLuc = 0; thuPhatLai(); }
  });
  function phatKhach(id) {
    var v = S.yeuCau[id]; if (!v) return;
    if (S.hien && S.hien.nguon === 'quan') {
      var t = S.chuaKeu ? S.lenhGiay : giayPlayer(0);
      datQuanCat({ id: S.hien.id, giay: Math.floor(t), luc: firebase.database.ServerValue.TIMESTAMP });
    }
    phat({ nguon: 'khach', id: id, vid: v.vid, ten: v.ten, tacGia: v.tacGia, tenKhach: v.tenKhach, dai: v.dai }, 0);
  }
  /** Chỗ bài quán bị bài khách cắt ngang — giữ cả trên RTDB (cau_hinh/cat) để F5 / đổi máy giữa lúc phát bài khách
   *  vẫn phát tiếp bài quán đúng giây (bài quán dài 1–2 giờ, không phát lại từ đầu). */
  function datQuanCat(v) {
    S.quanCat = v;
    if (!v) { delete S.cauHinh.cat; ref(R + '/cau_hinh/cat').remove().catch(baoLoi); }
    else ref(R + '/cau_hinh/cat').set(v).catch(baoLoi);
  }
  function phatQuan() {
    var n = S.list.length;
    if (!n) { if (S.hien !== null || (S.dangPhat && S.dangPhat.nguon)) { S.hien = null; try { pl.stopVideo(); } catch (e) {} ref(R + '/dang_phat').set(null).catch(baoLoi); } ve(); return; }
    var c = S.quanCat || S.cauHinh.cat;
    if (c && c.luc && bayGio() - c.luc > 12 * 3600 * 1000) c = null;   // chỗ cắt quá cũ (qua đêm) → bỏ
    if (S.quanCat || S.cauHinh.cat) datQuanCat(null);
    if (c && typeof c.id === 'string') {   // phát tiếp bài quán bị cắt ngang (nếu còn trong list)
      var ci = S.list.findIndex(function (x) { return x.id === c.id; });
      if (ci >= 0) { var b0 = S.list[ci]; phat({ nguon: 'quan', id: b0.id, vid: b0.vid, ten: b0.ten, tacGia: b0.tacGia, dai: b0.dai, quanI: ci }, c.giay); return; }
    }
    var kieu = S.cauHinh.kieu === 'ngau_nhien' ? 'ngau_nhien' : 'thu_tu';
    var cu = typeof S.cauHinh.viTri === 'string' ? S.list.findIndex(function (x) { return x.id === S.cauHinh.viTri; }) : -1;
    var i = NQT.quanKeTiep(n, kieu, cu), b = S.list[i];
    ref(R + '/cau_hinh/viTri').set(b.id).catch(baoLoi);
    phat({ nguon: 'quan', id: b.id, vid: b.vid, ten: b.ten, tacGia: b.tacGia, dai: b.dai, quanI: i }, 0);
  }
  function sangBaiKe() { S.hien = null; S.dung = false; S.chuaKeu = false; nhip(); }
  function hetBai() {   // v8: nạp bài kế NGAY trong sự kiện ENDED (như trang iPod) — trình phát không lúc nào nằm yên ở nền
    var h = S.hien; if (!h || S.chuaKeu) return;
    var t0 = Date.now();
    if (h.nguon === 'khach') {
      datTt(h.id, 'xong');
      if (S.yeuCau[h.id] && S.yeuCau[h.id].tt === 'dang') S.yeuCau[h.id] = Object.assign({}, S.yeuCau[h.id], { tt: 'xong' });
    }
    sangBaiKe();
    if (S.hien && S.hien !== h) ghiNk('Hết bài → nạp bài kế sau ' + (Date.now() - t0) + ' ms');
  }
  function loiBai(ma) {
    var h = S.hien; if (!h) return;
    if (h.nguon === 'khach') { datTt(h.id, 'loi'); bao('Bài «' + (h.ten || '') + '» không phát được — đã bỏ qua.'); sangBaiKe(); return; }
    S.loiLien++;
    if (S.loiLien >= Math.max(1, S.list.length)) {   // cả list quán đều lỗi → dừng, khỏi lặp vô hạn
      S.hien = null; S.dung = true; ref(R + '/dang_phat').set(null).catch(baoLoi); ve();
      bao('List quán không phát được bài nào — kiểm tra lại các link.'); return;
    }
    sangBaiKe();
  }
  function khiYeuCauDoi() {
    var h = S.hien, v = h && h.nguon === 'khach' ? S.yeuCau[h.id] : null;
    if (S.laMay && v && v.tt === 'chan') sangBaiKe();   // bị chặn (từ máy này hoặc máy khác) → bỏ qua ngay
    ve(); docSdt();
  }

  // ---------------- Nút điều khiển ----------------
  function bamPhat() {
    if (!S.laMay || !pl) return;
    if (S.choCham) { chamBat(); return; }
    if (!S.hien) { S.dung = false; S.loiLien = 0; nhip(); return; }
    if (S.dung) { S.dung = false; try { pl.playVideo(); } catch (e) {} ghiTiepTuc(); }
    else {
      S.dung = true; try { pl.pauseVideo(); } catch (e) {}
      var t = 0; try { t = pl.getCurrentTime() || 0; } catch (e) {}
      if (!S.chuaKeu) ref(R + '/dang_phat/dungTai').set(Math.round(t)).catch(baoLoi);
    }
    ve();
  }
  $('nqPhat').onclick = bamPhat; $('nqMiniPhat').onclick = bamPhat;
  $('nqBo').onclick = function () {
    if (!S.laMay || !S.hien) return;
    if (S.hien.nguon === 'khach') datTt(S.hien.id, 'xong'); else if (S.quanCat || S.cauHinh.cat) datQuanCat(null);
    sangBaiKe();
  };
  /** Chặn cần bấm 2 lần (lần đầu nút đổi chữ «Chặn?» trong 3 giây) — tránh chạm nhầm. */
  function xacNhan(khoa, nut, chu) {
    if (S.xacNhan[khoa] && Date.now() - S.xacNhan[khoa] < 3000) { delete S.xacNhan[khoa]; return true; }
    S.xacNhan[khoa] = Date.now();
    nut.classList.add('hoi'); nut.setAttribute('data-hoi', chu || 'Chặn?');
    setTimeout(function () { nut.classList.remove('hoi'); }, 3000);
    return false;
  }
  function dangHoi(khoa) { return S.xacNhan[khoa] && Date.now() - S.xacNhan[khoa] < 3000; }
  function chanBai(id, nut) {
    var v = S.yeuCau[id]; if (!v || !xacNhan('c' + id, nut)) return;
    datTt(id, 'chan'); bao('Đã chặn «' + (v.ten || 'bài hát') + '».');
  }
  $('nqChan').onclick = function () {
    var id = S.laMay ? (S.hien && S.hien.nguon === 'khach' && S.hien.id) : (S.dangPhat && S.dangPhat.nguon === 'khach' && S.dangPhat.id);
    if (id) chanBai(id, this);
  };
  $('nqDs').addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-chan]'); if (b) chanBai(b.getAttribute('data-chan'), b);
  });
  $('nqCaiDat').onclick = function () { moHop('list'); };

  // ---------------- SĐT đầy đủ (chỉ máy đã đăng nhập đọc được) ----------------
  function docSdt() {
    NQT.choKhach(S.yeuCau).concat(S.dangPhat && S.dangPhat.nguon === 'khach' ? [{ id: S.dangPhat.id }] : []).forEach(function (v) {
      if (!v.id || S.sdt[v.id] !== undefined) return;
      S.sdt[v.id] = '';
      ref(R_SDT + '/' + v.id).once('value').then(function (s) { S.sdt[v.id] = String(s.val() || ''); ve(); }, function () {});
    });
  }
  function aiChon(id, ten) { var s = S.sdt[id]; return esc(ten || 'Khách') + (s ? ' · ' + esc(NQT.sdtDep(s)) : ''); }

  // ---------------- Vẽ ----------------
  function baiDangHien() {   // máy phát: bài máy đang phát; máy khác: theo dang_phat
    if (S.laMay) return S.hien;
    var d = S.dangPhat; return d && NQT.YT_ID.test(d.vid || '') ? d : null;
  }
  function ve() {
    var b = baiDangHien(), khach = !!(b && b.nguon === 'khach'), dung = S.laMay ? S.dung : !!(b && typeof b.dungTai === 'number');
    khung.classList.toggle('la-may', S.laMay);
    khung.classList.toggle('dang-dung', !b || dung);
    $('nqAnh').style.backgroundImage = b ? 'url("' + anh(b.vid, 'hqdefault') + '")' : '';
    $('nqAnh').classList.toggle('trong', !b); $('nqAnh').innerHTML = b ? '' : ico('music');
    $('nqMiniAnh').style.backgroundImage = b ? 'url("' + anh(b.vid) + '")' : '';
    var chip = $('nqChip'); chip.hidden = !b;
    chip.innerHTML = khach ? '<b style="background:' + mauTen(b.tenKhach) + '">' + esc(chuDau(b.tenKhach)) + '</b>Khách chọn' : 'List quán';
    $('nqTen').textContent = b ? (b.ten || 'Bài hát') + (b.tacGia ? ' — ' + b.tacGia : '') : (S.laMay ? (S.list.length ? 'Đã dừng' : 'List quán trống') : 'Chưa phát');
    $('nqAi').innerHTML = b && S.laMay && S.chuaKeu && !S.choCham ? 'Đang tải bài…' : b ? (khach ? aiChon(b.id, b.tenKhach) : 'Nhạc của quán') :
      S.laMay ? (S.list.length ? 'Bấm phát để tiếp tục' : 'Thêm bài ở nút cài đặt bên dưới') : '';
    $('nqMiniTen').textContent = $('nqTen').textContent;
    $('nqMiniAi').innerHTML = S.choCham ? 'Chạm để bật nhạc' : b ? (khach ? esc(b.tenKhach || 'Khách') + ' chọn' : 'List quán') : '';
    var nutPhat = ico(dung ? 'play' : 'pause'), nhanPhat = dung ? 'Phát' : 'Tạm dừng';
    [$('nqPhat'), $('nqMiniPhat')].forEach(function (n) { n.innerHTML = nutPhat; n.setAttribute('aria-label', nhanPhat); n.title = nhanPhat; n.hidden = !S.laMay; });
    $('nqBo').hidden = !S.laMay;
    $('nqChan').hidden = !khach;
    $('nqTien').hidden = !b;
    // máy phát
    var may = $('nqMay'), mp = S.mayPhat;
    may.hidden = S.laMay || !S.db;
    $('nqMayChu').textContent = mp && mp.id !== maMay ? 'Đang phát trên ' + (mp.ten || 'máy khác') : 'Chưa có máy nào phát nhạc';
    $('nqBatMay').textContent = mp && mp.id !== maMay ? 'Chuyển sang máy này' : 'Phát trên máy này';
    // hàng chờ
    var ds = NQT.choKhach(S.yeuCau).filter(function (v) { return !(khach && v.id === b.id); }), bg = bayGio();   // bài đang tải không hiện lại ở «Tiếp theo»
    $('nqHcSo').textContent = ds.length ? ds.length + ' bài khách' : '';
    $('nqDs').innerHTML = !ds.length ? '<div class="nq-rong">Chưa có bài khách chọn — đang phát list quán.</div>' : ds.map(function (v) {
      var con = Math.ceil(((v.luc || 0) + NQT.CHO_MS - bg) / 1000), moi = con > 0 && !(b && b.nguon === 'khach');
      return '<div class="nq-mu' + (moi ? ' moi' : '') + '" data-id="' + esc(v.id) + '"><span class="nq-av" style="background:' + mauTen(v.tenKhach) + '">' + esc(chuDau(v.tenKhach)) +
        (moi ? '<i class="nq-vong" style="--p:' + Math.max(0, Math.min(100, 100 - con * 20)) + '%"></i>' : '') + '</span>' +
        '<div class="nq-nd"><b>' + esc(v.ten || 'Bài hát') + '</b><span>' + aiChon(v.id, v.tenKhach) + ' · ' + phut(v.dai) + '</span></div>' +
        (moi ? '<span class="nq-sau">' + con + 's</span>' : '') +
        '<button class="nq-x' + (dangHoi('c' + v.id) ? ' hoi' : '') + '" type="button" data-chan="' + esc(v.id) + '" data-hoi="Chặn?" title="Chặn bài này" aria-label="Chặn bài ' + esc(v.ten || '') + '">' + ico('ban') + '</button></div>';
    }).join('');
    // dòng cuối
    var ngau = S.cauHinh.kieu === 'ngau_nhien';
    $('nqKieu').innerHTML = ico(ngau ? 'shuffle' : 'list');
    $('nqCuoi').textContent = 'List quán · ' + S.list.length + ' bài' + (ngau ? ' · ngẫu nhiên' : '');
    veTien(); veRay();
  }
  function veTien() {
    var b = baiDangHien(); if (!b) return;
    var da = 0, tong = Number(b.dai) || 0;
    if (S.laMay && pl && plSan) { try { da = pl.getCurrentTime() || 0; tong = pl.getDuration() || tong; } catch (e) {} }
    else da = typeof b.dungTai === 'number' ? b.dungTai : (bayGio() - (b.batDau || 0)) / 1000;
    da = Math.max(0, tong ? Math.min(tong, da) : da);
    $('nqDa').textContent = phut(da); $('nqTong').textContent = tong ? phut(tong) : '—';
    $('nqVach').style.width = tong ? (100 * da / tong).toFixed(2) + '%' : '0';
  }
  function veHangChoDem() {   // vẽ lại hàng chờ khi còn bài đang đếm 5 giây
    var bg = bayGio();
    if (NQT.choKhach(S.yeuCau).some(function (v) { return (v.luc || 0) + NQT.CHO_MS + 1000 > bg; })) ve();
  }

  // ---------------- Hộp «Nhạc quán» (v5 — mẫu docs/mau/mau_manage_nhac_cau_hinh_v1.html) ----------------
  // Khung: #nqHop = cột trái #nqhRay (đĩa, bài đang phát, 3 mục) + cột phải #nqhThan + thông báo #nqhTb (không bị vẽ lại).
  var CAM_SAN = ['rap', 'drill', 'remix', 'đám cưới', 'mày', 'tao'];
  function moHop(tab) {
    if (typeof window.openDialog !== 'function') return;
    S.tab = tab || S.tab; S.qcSua = null; S.loiThem = ''; S.moMenu = '';
    window.openDialog('Nhạc quán', '<div class="nqh" id="nqHop"><aside class="nqh-ray" id="nqhRay"></aside>' +
      '<section class="nqh-than" id="nqhThan"></section><div class="nqh-tb" id="nqhTb" role="status" aria-live="polite"></div></div>', false, '', 'nqh-dlg');
    veHop();
  }
  function veHop() {
    var h = $('nqHop'); if (!h || S.keo) return;
    var giu = {}, focus = document.activeElement && h.contains(document.activeElement) ? document.activeElement.id : '';
    [].forEach.call(h.querySelectorAll('input[id]:not([type=file])'), function (o) { giu[o.id] = o.value; });   // dữ liệu đổi giữa lúc gõ → không mất chữ
    veRay();
    var dau = S.tab === 'qc' ? (S.qcSua ? null : ['Quảng cáo', 'Hiện ở thẻ trượt và màn 5 giây sau khi khách gửi bài. Không bật chương trình nào → khách gửi bài thẳng.'])
      : S.tab === 'nk' ? ['Nhật ký phát', 'Máy này · 80 dòng mới nhất. Nhạc lỗi → bấm Chép rồi gửi lại để dò nguyên nhân.']
      : S.tab === 'cam' ? ['Từ cấm', 'So đúng dấu, nguyên từ trên tên bài + tên kênh: «mày» không chặn «máy».']
      : ['List quán', 'Phát khi không có bài khách — bài dài bao nhiêu cũng được.'];
    if (!dau) { var vs = S.qcSua.id && S.qc[S.qcSua.id] || {}; dau = [vs.tieuDe || (S.qcSua.id ? 'Sửa chương trình' : 'Chương trình mới'), 'Ảnh dọc đẹp nhất · không bắt buộc.', true]; }
    $('nqhThan').innerHTML = '<div class="nqh-dau">' + (dau[2] ? '<button type="button" class="nqh-lui" id="nqhQcLui" aria-label="Quay lại">' + ico('down') + '</button>' : '') +
      '<div class="nqh-dau-c"><h2 id="dialogTitle">' + esc(dau[0]) + '</h2><p>' + esc(dau[1]) + '</p></div>' +
      '<button type="button" class="nqh-dong" onclick="closeDialog()" aria-label="Đóng">' + ico('close') + '</button></div>' +
      '<div class="nqh-cuon">' + (S.tab === 'qc' ? hopQc() : S.tab === 'cam' ? hopCam() : S.tab === 'nk' ? hopNk() : hopList()) + '</div>';
    Object.keys(giu).forEach(function (k) { if ($(k)) $(k).value = giu[k]; });
    var img = $('nqhAnhO'); if (img && S.qcSua && /^data:image\/jpeg/.test(S.qcSua.anh || '')) img.innerHTML = '<img alt="" src="' + S.qcSua.anh + '"><span class="nqh-doi">Đổi ảnh</span><input type="file" accept="image/*" id="nqhAnh" hidden>';
    if (focus && $(focus)) $(focus).focus();
  }
  function veRay() {
    var o = $('nqhRay'); if (!o) return;
    var b = baiDangHien(), dung = !b || (S.laMay ? S.dung : typeof b.dungTai === 'number');
    var dem = { list: S.list.length, qc: dsQc().length, cam: Object.keys(S.tuCam || {}).length };
    var ht = '<div class="nqh-dia' + (dung ? '' : ' quay') + '"' + (b ? ' style="--a:url(&quot;' + esc(anh(b.vid)) + '&quot;)"' : '') + '></div>' +
      '<h3>Nhạc quán</h3><div class="nqh-dp">' + (b ? '<span class="nqh-eq' + (dung ? ' dung' : '') + '"><i></i><i></i><i></i></span><span>' + esc(b.ten || b.vid) + '</span>' : '<span>Chưa phát bài nào</span>') + '</div>' +
      '<div class="nqh-tab" role="tablist">' + [['list', 'List quán', 'music'], ['qc', 'Quảng cáo', 'image'], ['cam', 'Từ cấm', 'cam']].map(function (t) {
        return '<button type="button" role="tab" aria-selected="' + (S.tab === t[0]) + '" class="' + (S.tab === t[0] ? 'on' : '') + '" data-tab="' + t[0] + '">' + ico(t[2]) + '<span>' + t[1] + '</span><b>' + dem[t[0]] + '</b></button>';
      }).join('') + '</div><button type="button" class="nqh-nkb' + (S.tab === 'nk' ? ' on' : '') + '" data-tab="nk">Nhật ký phát</button><p class="nqh-chan">Bài khách chen vào sau 5 giây · hết bài khách, list quán phát tiếp đúng chỗ bị cắt.</p>';
    if (o._nqK !== ht) { o.innerHTML = ht; o._nqK = ht; }   // không đổi → không vẽ lại (đĩa khỏi giật)
  }
  function nutMenu(k) { return '<button type="button" class="nq-x" data-menu="' + esc(k) + '" aria-label="Thao tác" aria-expanded="false">' + ico('them') + '</button>'; }
  function hopList() {
    var ngau = S.cauHinh.kieu === 'ngau_nhien', dangId = S.laMay ? S.hien && S.hien.nguon === 'quan' && S.hien.id : S.dangPhat && S.dangPhat.nguon === 'quan' && S.dangPhat.id;
    var tong = S.list.reduce(function (t, v) { return t + (Number(v.dai) || 0); }, 0);
    return '<form class="nqh-them" id="nqhThem"><span class="nqh-yt">' + ico('yt') + '</span><input id="nqhLink" type="text" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Dán link YouTube…" aria-label="Link YouTube">' +
      '<button type="submit" class="nqh-nut" id="nqhNutThem"' + (S.dangDoc ? ' disabled' : '') + '>' + (S.dangDoc ? 'Đang đọc…' : 'Thêm') + '</button></form>' +
      (S.loiThem ? '<p class="nqh-loi">' + esc(S.loiThem) + '</p>' : '') +
      '<div class="nqh-che"><span>' + S.list.length + ' bài' + (tong ? ' · ' + phut(tong) : '') + '</span><div class="nqh-seg">' +
      '<button type="button" data-kieu="ngau_nhien" class="' + (ngau ? 'on' : '') + '">' + ico('shuffle') + 'Ngẫu nhiên</button>' +
      '<button type="button" data-kieu="thu_tu" class="' + (ngau ? '' : 'on') + '">' + ico('list') + 'Thứ tự</button></div></div>' +
      (!S.list.length ? '<div class="nqh-ds"><div class="nqh-rong">Chưa có bài nào. Dán link YouTube vào ô trên — bài dài bao nhiêu cũng được.</div></div>' :
        '<div class="nqh-ds" id="nqhDs">' + S.list.map(function (v, i) {
          var dang = v.id === dangId, mo = S.moMenu === 'l' + v.id;
          return '<div class="nqh-r' + (dang ? ' dang' : '') + (mo ? ' mo' : '') + '">' +
            '<span class="nqh-keo" data-keo="' + i + '" title="Kéo để đổi thứ tự" aria-hidden="true">⠿</span>' +
            '<span class="nqh-hinh"><img alt="" loading="lazy" src="' + esc(anh(v.vid)) + '" onerror="this.style.visibility=\'hidden\'"></span>' +
            '<div class="nqh-nd"><b>' + esc(v.ten || v.vid) + '</b><span>' + esc((dang ? 'Đang phát' + (v.tacGia ? ' · ' : '') : '') + (v.tacGia || '')) + '</span></div>' +
            (mo ? '<button type="button" class="nq-x" data-len="' + i + '"' + (i ? '' : ' disabled') + ' aria-label="Lên">' + ico('up') + '</button>' +
              '<button type="button" class="nq-x" data-xuong="' + i + '"' + (i < S.list.length - 1 ? '' : ' disabled') + ' aria-label="Xuống">' + ico('down') + '</button>' +
              '<button type="button" class="nq-x nq-xoa" data-xoa="' + esc(v.id) + '" data-hoi="Xoá?" aria-label="Xoá bài">' + ico('close') + '</button>' +
              '<button type="button" class="nq-x nqh-gon" data-menu="" aria-label="Xong">' + ico('tick') + '</button>'
              : '<span class="nqh-tg">' + esc(v.dai ? phut(v.dai) : '') + '</span>' + nutMenu('l' + v.id)) + '</div>';
        }).join('') + '</div>' + (S.list.length > 1 ? '<p class="nqh-goi">Kéo <b>⠿</b> để đổi thứ tự · <b>⋯</b> để lên / xuống / bỏ bài.</p>' : ''));
  }
  function dsQc() {
    return Object.keys(S.qc || {}).map(function (k) { return Object.assign({ id: k }, S.qc[k]); })
      .sort(function (a, b) { return (a.thuTu || 0) - (b.thuTu || 0) || (a.id < b.id ? -1 : 1); });
  }
  function hopQc() {
    var ds = dsQc(), sua = S.qcSua;
    if (sua) {
      var v = sua.id && S.qc[sua.id] || {}, co = sua.anh || v.anh;
      return '<form class="nqh-qcf" id="nqhQcForm">' +
        '<label class="nqh-anh" id="nqhAnhO">' + (co ? '<img alt="" src="' + esc(NQT.urlAnh(co)) + '"><span class="nqh-doi">Đổi ảnh</span>' : ico('image') + '<span>Chọn ảnh dọc<br>(không bắt buộc)</span>') +
        '<input type="file" accept="image/*" id="nqhAnh" hidden></label>' +
        '<div class="nqh-o"><label>Tiêu đề<input id="nqhTieuDe" maxlength="60" value="' + esc(v.tieuDe || '') + '" placeholder="Combo Cafe in Bed"></label>' +
        '<label>Mô tả<input id="nqhMoTa" maxlength="120" value="' + esc(v.moTa || '') + '" placeholder="Sáng T2–T7 · 08:30–12:30"></label>' +
        '<div class="nqh-2"><label>Giá<input id="nqhGia" maxlength="20" value="' + esc(v.gia || '') + '" placeholder="45K"></label>' +
        '<label>Nhãn<input id="nqhNhan" maxlength="24" value="' + esc(v.nhan || '') + '" placeholder="Chỉ buổi sáng"></label></div>' +
        (S.loiQc ? '<p class="nqh-loi">' + esc(S.loiQc) + '</p>' : '') + '</div>' +
        '<div class="nqh-hang"><button type="button" class="nqh-nut phu" id="nqhQcHuy">Huỷ</button><button type="submit" class="nqh-nut" id="nqhQcLuu"' + (S.dangLuuQc ? ' disabled' : '') + '>' + (S.dangLuuQc ? 'Đang lưu…' : 'Lưu') + '</button></div></form>';
    }
    return '<div class="nqh-qcs"><div class="nqh-md"><span class="nqh-co">Mặc định · luôn hiện</span><div class="nqh-kinh"><b>Cafe in bed</b><small>Đặt trước · 15K/1h</small></div></div>' +
      ds.map(function (v, i) {
        var a = NQT.urlAnh(v.anh), tat = v.bat === false, mo = S.moMenu === 'q' + v.id;
        return '<div class="nqh-qc' + (tat ? ' tat' : '') + '"><button type="button" class="nqh-qa" data-qsua="' + esc(v.id) + '" aria-label="Sửa ' + esc(v.tieuDe || 'chương trình') + '"' + (a ? ' style="background-image:url(&quot;' + esc(a) + '&quot;)"' : '') + '>' +
          (v.nhan ? '<small>' + esc(v.nhan) + '</small>' : '') + '<b>' + esc(v.tieuDe || '(không tiêu đề)') + '</b></button>' +
          '<div class="nqh-duoi">' + (mo
            ? '<button type="button" class="nq-x" data-qlen="' + i + '"' + (i ? '' : ' disabled') + ' aria-label="Lên">' + ico('up') + '</button>' +
              '<button type="button" class="nq-x" data-qsua="' + esc(v.id) + '" aria-label="Sửa">' + ico('edit') + '</button>' +
              '<button type="button" class="nq-x nq-xoa" data-qxoa="' + esc(v.id) + '" data-hoi="Xoá?" aria-label="Xoá">' + ico('close') + '</button>' +
              '<button type="button" class="nq-x nqh-gon" data-menu="" aria-label="Xong">' + ico('tick') + '</button>'
            : '<span class="nqh-ct">' + esc([v.moTa, v.gia].filter(Boolean).join(' · ')) + '</span>' +
              '<button type="button" class="nqh-bat' + (tat ? '' : ' on') + '" data-bat="' + esc(v.id) + '" role="switch" aria-checked="' + !tat + '" aria-label="Bật / tắt"></button>' + nutMenu('q' + v.id)) +
          '</div></div>';
      }).join('') + '<button type="button" class="nqh-moi" id="nqhQcMoi">' + ico('plus') + 'Thêm chương trình</button></div>';
  }
  function hopNk() {
    var tt = ['Máy phát: ' + (S.laMay ? 'máy này' : 'máy khác / chưa bật'), 'Giữ tab thức: ' + (giuAc ? giuAc.state : 'chưa (chạm vào trang 1 lần)'), 'Nhịp: ' + (S.nhipWorker ? 'worker' : 'thường'), 'Trình duyệt: ' + String(navigator.userAgent || '').slice(0, 160)];
    return '<div class="nqh-hang-nk"><span>' + esc(tt.join(' · ')) + '</span><button type="button" class="nqh-nut" id="nqhNkChep">Chép</button></div>' +
      '<pre class="nqh-nk" id="nqhNk">' + esc(NK.slice().reverse().join('\n') || 'Chưa có dòng nào.') + '</pre>';
  }
  function hopCam() {
    var ds = Object.keys(S.tuCam || {}).map(function (k) { return { id: k, tu: String(S.tuCam[k] || '') }; }).filter(function (x) { return x.tu; })
      .sort(function (a, b) { return a.tu.localeCompare(b.tu, 'vi'); });
    return '<form class="nqh-them" id="nqhCamForm"><input id="nqhTu" maxlength="40" autocomplete="off" placeholder="Từ hoặc cụm từ… (ví dụ tên nghệ sĩ khó bản quyền)" aria-label="Từ cấm"><button type="submit" class="nqh-nut">Thêm</button></form>' +
      '<div class="nqh-nho">Của quán</div><div class="nqh-chips">' + (ds.length ? ds.map(function (x) {
        return '<span class="nqh-chip">' + esc(x.tu) + '<button type="button" data-cxoa="' + esc(x.id) + '" aria-label="Bỏ từ ' + esc(x.tu) + '">' + ico('close') + '</button></span>';
      }).join('') : '<span class="nqh-rong">Chưa thêm từ nào.</span>') + '</div>' +
      '<div class="nqh-nho">Có sẵn ở trang khách</div><div class="nqh-chips">' + CAM_SAN.map(function (t) { return '<span class="nqh-san">' + esc(t) + '</span>'; }).join('') +
      '<span class="nqh-san">+ từ thô tục</span></div>';
  }

  // ---- Kéo ⠿ đổi thứ tự list quán (Pointer Events: chuột + cảm ứng Mi Pad)
  function batKeo(e, k) {
    var ds = $('nqhDs'); if (!ds) return;
    var rows = [].slice.call(ds.querySelectorAll('.nqh-r')), row = k.closest('.nqh-r'), i = rows.indexOf(row);
    if (i < 0 || rows.length < 2 || rows.length !== S.list.length) return;
    e.preventDefault();
    var r = rows.map(function (x) { return x.getBoundingClientRect(); }), h = r[i].height, y0 = e.clientY, moi = i, cuoi = rows.length - 1;
    var tren = r[0].top - r[i].top - h / 2, duoi = r[cuoi].bottom - r[i].bottom + h / 2;   // kéo quá mép nửa hàng → chắc chắn qua bài đầu / cuối
    S.keo = true; S.moMenu = ''; row.classList.add('keo'); ds.classList.add('dang-keo');
    try { k.setPointerCapture(e.pointerId); } catch (x) {}
    function di(ev) {
      var dy = Math.max(tren, Math.min(duoi, ev.clientY - y0)), giua = r[i].top + h / 2 + dy;
      row.style.transform = 'translateY(' + dy + 'px)'; moi = i;
      rows.forEach(function (x, j) {
        if (j === i) return;
        var m = r[j].top + r[j].height / 2, d = 0;
        if (j > i && giua > m) { d = -h; moi++; } else if (j < i && giua < m) { d = h; moi--; }
        x.style.transform = d ? 'translateY(' + d + 'px)' : '';
      });
    }
    function het() {
      k.removeEventListener('pointermove', di); k.removeEventListener('pointerup', het); k.removeEventListener('pointercancel', het);
      S.keo = false; ds.classList.remove('dang-keo'); row.classList.remove('keo');
      rows.forEach(function (x) { x.style.transform = ''; });
      if (moi !== i) {
        var l = S.list.slice(), x = l.splice(i, 1)[0]; l.splice(moi, 0, x);
        var up = {}; l.forEach(function (v, j) { up[v.id + '/thuTu'] = j + 1; });
        S.list = l; ref(R + '/list_quan').update(up).catch(baoLoi);
      }
      veHop();
    }
    k.addEventListener('pointermove', di); k.addEventListener('pointerup', het); k.addEventListener('pointercancel', het);
  }

  // ---- Thao tác trong hộp (bắt sự kiện một lần trên #dialog — hộp vẽ lại không mất sự kiện)
  var dlg = document.getElementById('dialog');
  if (dlg) {
    dlg.addEventListener('close', function () { if (!dlg.open || !$('nqHop')) dlg.classList.remove('nqh-dlg'); });   // openDialog chỉ gỡ các lớp nó biết
    dlg.addEventListener('pointerdown', function (e) {
      var k = e.target.closest && e.target.closest('[data-keo]');
      if (k && $('nqHop') && $('nqHop').contains(k)) batKeo(e, k);
    });
    dlg.addEventListener('click', function (e) {
      if (!$('nqHop') || !e.target.closest) return;
      var t = e.target.closest('button,[data-tab]'); if (!t || !$('nqHop').contains(t)) return;
      var a;
      if ((a = t.getAttribute('data-tab'))) { S.tab = a; S.qcSua = null; S.moMenu = ''; veHop(); }
      else if ((a = t.getAttribute('data-menu')) != null) { S.moMenu = a && S.moMenu !== a ? a : ''; veHop(); }
      else if ((a = t.getAttribute('data-kieu'))) ref(R + '/cau_hinh/kieu').set(a).catch(baoLoi);
      else if ((a = t.getAttribute('data-len')) != null) doiCho(S.list, +a, +a - 1, 'list_quan');
      else if ((a = t.getAttribute('data-xuong')) != null) doiCho(S.list, +a, +a + 1, 'list_quan');
      else if ((a = t.getAttribute('data-xoa'))) { if (xacNhan('x' + a, t, 'Xoá?')) { S.moMenu = ''; ref(R + '/list_quan/' + a).remove().catch(baoLoi); } }
      else if ((a = t.getAttribute('data-bat'))) ref(R + '/quang_cao/' + a + '/bat').set(!(S.qc[a] && S.qc[a].bat !== false)).catch(baoLoi);
      else if ((a = t.getAttribute('data-qlen')) != null) doiCho(dsQc(), +a, +a - 1, 'quang_cao');
      else if ((a = t.getAttribute('data-qsua'))) { S.qcSua = { id: a }; S.loiQc = ''; S.moMenu = ''; veHop(); }
      else if ((a = t.getAttribute('data-qxoa'))) { if (xacNhan('q' + a, t, 'Xoá?')) { S.moMenu = ''; ref(R + '/quang_cao/' + a).remove().catch(baoLoi); } }
      else if ((a = t.getAttribute('data-cxoa'))) ref(R + '/tu_cam/' + a).remove().catch(baoLoi);
      else if (t.id === 'nqhNkChep') {
        var chu = ['Nhạc quán — nhật ký phát', 'Máy phát: ' + (S.laMay ? 'máy này' : 'không') + ' · giữ tab thức: ' + (giuAc ? giuAc.state : 'chưa') + ' · nhịp: ' + (S.nhipWorker ? 'worker' : 'thường'), navigator.userAgent || ''].concat(NK.slice().reverse()).join('\n');
        var xong = function () { bao('Đã chép nhật ký — dán gửi lại nhé.'); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(chu).then(xong, function () { chonNk(); });
        else chonNk();
      }
      else if (t.id === 'nqhQcMoi') { S.qcSua = { id: '' }; S.loiQc = ''; veHop(); }
      else if (t.id === 'nqhQcHuy' || t.id === 'nqhQcLui') { S.qcSua = null; veHop(); }
    });
    dlg.addEventListener('submit', function (e) {
      if (!$('nqHop') || !$('nqHop').contains(e.target)) return;
      e.preventDefault();
      if (e.target.id === 'nqhThem') themBai();
      else if (e.target.id === 'nqhCamForm') themTuCam();
      else if (e.target.id === 'nqhQcForm') luuQc();
    });
    dlg.addEventListener('change', function (e) { if (e.target && e.target.id === 'nqhAnh') chonAnh(e.target.files && e.target.files[0]); });
  }
  function chonNk() {   // không chép được tự động → bôi đen sẵn để chép tay
    var o = $('nqhNk'); if (!o) return;
    try { var r = document.createRange(); r.selectNodeContents(o); var sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); } catch (e) {}
    bao('Đã bôi đen nhật ký — giữ tay để chép.', true);
  }
  /** Đổi chỗ 2 mục kề nhau: đánh lại thuTu cả danh sách theo thứ tự mới (một lần update). */
  function doiCho(ds, i, j, nhanh) {
    if (i < 0 || j < 0 || i >= ds.length || j >= ds.length) return;
    var moi = ds.slice(); var x = moi[i]; moi[i] = moi[j]; moi[j] = x;
    var up = {}; moi.forEach(function (v, k) { up[v.id + '/thuTu'] = k + 1; });
    ref(R + '/' + nhanh).update(up).catch(baoLoi);
  }
  function themTuCam() {
    var o = $('nqhTu'), tu = String(o && o.value || '').normalize('NFC').trim().replace(/\s+/g, ' ');
    if (!tu) return;
    var co = Object.keys(S.tuCam || {}).some(function (k) { return String(S.tuCam[k]).toLocaleLowerCase('vi') === tu.toLocaleLowerCase('vi'); });
    if (co) { bao('«' + tu + '» đã có trong danh sách.', true); return; }
    o.value = '';
    ref(R + '/tu_cam').push(tu).then(function () { bao('Đã thêm «' + tu + '» vào từ cấm.'); }, baoLoi);
  }

  // ---- Đọc tên bài + thời lượng (player ẩn riêng, tắt tiếng) để thêm vào list quán
  var dp = null, dpSan = null, dpViec = null;
  function layDp() {
    if (dpSan) return dpSan;
    var o = document.createElement('div'); o.className = 'nq-doc'; o.innerHTML = '<div id="nqDocPlayer"></div>'; document.body.appendChild(o);
    dpSan = new Promise(function (ok) {
      dp = new YT.Player('nqDocPlayer', { width: 200, height: 113, playerVars: { autoplay: 1, mute: 1, playsinline: 1, controls: 0, rel: 0 },
        events: { onReady: function () { ok(); }, onError: function (e) { if (dpViec) dpViec.loi(e.data); } } });
    });
    return dpSan;
  }
  function docBai(vid) {
    return napYt().then(layDp).then(function () {
      return new Promise(function (ok, hong) {
        var xong = false, poll = 0, hen = setTimeout(function () { ket(null, 'Chưa đọc được bài này — thử lại.'); }, 15000);
        function ket(v, loi) { if (xong) return; xong = true; clearTimeout(hen); clearInterval(poll); dpViec = null; try { dp.stopVideo(); } catch (x) {} loi ? hong(loi) : ok(v); }
        dpViec = { loi: function (ma) { ket(null, ma === 101 || ma === 150 ? 'Video này không cho phát trên trang khác.' : ma === 100 ? 'Video không còn hoặc để riêng tư.' : 'YouTube báo lỗi với video này.'); } };
        poll = setInterval(function () {
          try { var d = dp.getVideoData() || {}, dai = dp.getDuration() || 0;
            if (d.video_id === vid && dai > 0 && d.title) ket({ ten: d.title, tacGia: d.author || '', dai: Math.round(dai) }); } catch (x) {}
        }, 300);
        try { dp.mute(); dp.loadVideoById(vid); } catch (x) { ket(null, 'YouTube báo lỗi với video này.'); }
      });
    }, function () { throw 'Không tải được YouTube — kiểm tra mạng.'; });
  }
  function themBai() {
    if (S.dangDoc) return;
    var raw = $('nqhLink') ? $('nqhLink').value : '', vid = NQT.ytId(raw);
    if (!vid) { S.loiThem = 'Link chưa đúng — dán link YouTube của một bài.'; veHop(); return; }
    if (S.list.some(function (v) { return v.vid === vid; })) { S.loiThem = 'Bài này đã có trong list quán.'; veHop(); return; }
    S.dangDoc = true; S.loiThem = ''; veHop();
    docBai(vid).then(function (b) {
      var max = S.list.reduce(function (m, v) { return Math.max(m, v.thuTu || 0); }, 0);
      return ref(R + '/list_quan').push({ vid: vid, ten: b.ten.slice(0, 200), tacGia: b.tacGia.slice(0, 120), dai: b.dai, thuTu: max + 1 }).then(function () {
        if ($('nqhLink')) $('nqhLink').value = '';
        bao('Đã thêm «' + b.ten + '» vào list quán.');
      });
    }).catch(function (e) { S.loiThem = typeof e === 'string' ? e : 'Không lưu được, kiểm tra mạng rồi thử lại.'; })
      .then(function () { S.dangDoc = false; veHop(); if ($('nqhLink')) $('nqhLink').focus(); });
  }

  // ---- Quảng cáo: ảnh thu nhỏ (≤ 900px, JPEG) rồi lên Storage nhac_tc33/qc/
  function chonAnh(f) {
    if (!f || !S.qcSua) return;
    if (!/^image\//.test(f.type)) { S.loiQc = 'Chọn một file ảnh.'; veHop(); return; }
    var r = new FileReader();
    r.onload = function () {
      var im = new Image();
      im.onload = function () {
        var k = Math.min(1, 900 / Math.max(im.width, im.height)), c = document.createElement('canvas');
        c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        c.toBlob(function (blob) { S.qcSua.blob = blob; S.qcSua.anh = c.toDataURL('image/jpeg', 0.6); veHop(); }, 'image/jpeg', 0.85);
      };
      im.src = r.result;
    };
    r.readAsDataURL(f);
  }
  function giaTri(id) { return $(id) ? String($(id).value || '').trim() : ''; }
  var storageNap = null;
  function napStorage() {
    if (firebase.storage) return Promise.resolve();
    if (storageNap) return storageNap;
    storageNap = new Promise(function (ok, hong) {
      var sc = document.createElement('script'); sc.src = 'https://www.gstatic.com/firebasejs/10.13.2/firebase-storage-compat.js';
      sc.onload = function () { ok(); }; sc.onerror = function () { storageNap = null; hong(new Error('mang')); };
      document.head.appendChild(sc);
    });
    return storageNap;
  }
  function luuQc() {
    if (!S.qcSua || S.dangLuuQc) return;
    var v = { tieuDe: giaTri('nqhTieuDe'), moTa: giaTri('nqhMoTa'), gia: giaTri('nqhGia'), nhan: giaTri('nqhNhan') };
    var cu = S.qcSua.id && S.qc[S.qcSua.id] || {};
    if (!v.tieuDe && !S.qcSua.blob && !cu.anh) { S.loiQc = 'Cần tiêu đề hoặc ảnh.'; veHop(); return; }
    var id = S.qcSua.id || ref(R + '/quang_cao').push().key, blob = S.qcSua.blob;
    S.dangLuuQc = true; S.loiQc = ''; veHop();
    var loiKho = '';
    var buoc = blob ? taiStorage(id, blob).catch(function (e) {
      loiKho = maLoiKho(e); try { console.warn('[nhac_quan] Storage hỏng → lưu ảnh thẳng vào dữ liệu', e); } catch (x) {}
      return anhNhung(blob);
    }) : Promise.resolve(cu.anh || '');
    buoc.then(function (url) {
      var up = { tieuDe: v.tieuDe, moTa: v.moTa, gia: v.gia, nhan: v.nhan, anh: NQT.urlAnh(url) || null };
      if (!S.qcSua.id) { up.bat = true; up.thuTu = dsQc().reduce(function (m, x) { return Math.max(m, x.thuTu || 0); }, 0) + 1; }
      return ref(R + '/quang_cao/' + id).update(up);
    }).then(function () {
      S.dangLuuQc = false; S.qcSua = null; veHop();
      bao(loiKho ? 'Đã lưu chương trình (ảnh lưu thẳng vào dữ liệu — Firebase Storage báo: ' + loiKho + ').' : 'Đã lưu chương trình.', !!loiKho);
    }, function (e) {
      try { console.warn('[nhac_quan]', e); } catch (x) {}
      S.dangLuuQc = false; S.loiQc = 'Không lưu được: ' + (loiKho ? 'Storage ' + loiKho + ', ' : '') + 'dữ liệu ' + maLoiKho(e) + ' — thử lại.'; veHop();
    });
  }
  /** Tải ảnh lên Storage, hạn 15 giây (SDK mặc định tự thử lại tới 2 phút khi bị chặn). */
  function taiStorage(id, blob) {
    return new Promise(function (ok, hong) {
      var xong = false, hen = setTimeout(function () { if (!xong) { xong = true; try { tac && tac.cancel(); } catch (e) {} hong({ code: 'het-gio' }); } }, 15000), tac = null;
      napStorage().then(function () {
        if (xong) return;
        var r = firebase.storage().ref('nhac_tc33/qc/' + id + '_' + Date.now() + '.jpg');
        tac = r.put(blob, { contentType: 'image/jpeg', cacheControl: 'public,max-age=31536000' });
        return tac.then(function () { return r.getDownloadURL(); });
      }).then(function (u) { if (!xong) { xong = true; clearTimeout(hen); ok(u); } },
        function (e) { if (!xong) { xong = true; clearTimeout(hen); hong(e); } });
    });
  }
  function maLoiKho(e) {
    var c = e && (e.code || e.message) || 'không rõ';
    return c === 'storage/unauthorized' ? 'bị rules chặn (storage/unauthorized)' : c === 'het-gio' ? 'không trả lời sau 15 giây'
      : c === 'mang' ? 'không tải được thư viện Storage' : String(c).slice(0, 80);
  }
  /** Ảnh nhúng: ≤ 640px, JPEG 0,72 (~40–90 KB) → data:image/jpeg;base64 lưu thẳng vào quang_cao/{id}/anh. */
  function anhNhung(blob) {
    return new Promise(function (ok, hong) {
      var u = URL.createObjectURL(blob), im = new Image();
      im.onload = function () {
        var k = Math.min(1, 640 / Math.max(im.width, im.height)), c = document.createElement('canvas');
        c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
        var d = c.toDataURL('image/jpeg', 0.72);
        if (d.length > 300000) d = c.toDataURL('image/jpeg', 0.5);
        ok(d);
      };
      im.onerror = function () { URL.revokeObjectURL(u); hong({ code: 'anh-hong' }); };
      im.src = u;
    });
  }

  window.NhacQuan = { thuan: NQT, trangThai: function () { return { laMay: S.laMay, hien: S.hien, dung: S.dung, maMay: maMay, choCham: S.choCham, giuThuc: giuAc ? giuAc.state : '', nhipWorker: !!S.nhipWorker }; }, nhatKy: function () { return NK.slice(); }, moHop: moHop };
})();
