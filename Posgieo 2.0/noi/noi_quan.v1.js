// Đăng nhập / đăng xuất cửa hàng bằng mã 6 ký tự (stores_gieogieo, khoá gắn máy gieo_store_v1 như POS đang chạy).
// Nạp SAU noi_vo. Không có ?kho=emu thì file này không làm gì.
(function () {
  'use strict';
  const q = new URLSearchParams(location.search), N = window.NoiKho;
  if (!N || q.get('kho') !== 'emu') return;
  const sach = s => String(s == null ? '' : s).replace(/[<>"'`&\\]/g, '');
  const dn = $('m-dn');
  const goiY = dn.querySelector('#dn-nhap p:last-child'); if (goiY) goiY.remove();   // câu «Bản chạy thử»

  // ── Nhãn cửa hàng đang bán ──
  function veQuan() {
    const g = N.quan; if (!g) return;
    const ma = g.storeId.toUpperCase();
    document.querySelectorAll('.p-logo small').forEach(e => { e.textContent = ma; });
    const s = document.querySelector('.mc2-tren span:last-child'); if (s && s.textContent !== ma) s.textContent = ma;
    const c = $('c-loi'); if (c) c.textContent = c.textContent.replace(/GG\d\d/, ma);
  }
  const moChaoGoc = window.moChao;
  window.moChao = function (...a) { const r = moChaoGoc.apply(this, a); veQuan(); return r; };
  const veSdbGoc = window.veSdb;
  window.veSdb = function (...a) {
    const r = veSdbGoc.apply(this, a);
    veQuan();
    const k = document.querySelector('.mc2-kinh');
    const ai = CIN.length ? CIN.map(c => c.ten).join(', ') : sach(N.quan && N.quan.name) || 'Chưa ai check-in';
    if (k && k.lastChild.textContent !== ai) k.lastChild.textContent = ai;
    return r;
  };

  // ── Đăng nhập ──
  let sai = 0, khoaDen = 0, chon = null, dang = false;
  const hienDn = () => {
    chon = null; $('dn-ma').value = ''; $('dn-loi').textContent = '';
    $('dn-xn').classList.add('an'); $('dn-nhap').classList.remove('an');
    dn.classList.remove('an'); $('chao27').classList.add('an');
  };
  window.moDangNhap = hienDn;
  const loi = t => { $('dn-loi').textContent = t; rungO($('dn-o')); };
  window.dnTim = async function () {
    if (dang) return;
    const ma = $('dn-ma').value.trim().toUpperCase();
    if (Date.now() < khoaDen) return loi('Nhập sai nhiều lần — thử lại sau ' + Math.ceil((khoaDen - Date.now()) / 1000) + ' giây');
    if (!/^[A-Z0-9]{6}$/.test(ma)) return loi('Mã gồm đúng 6 chữ / số');
    if (!N.st) return loi('Chưa kết nối được — thử lại sau giây lát');
    dang = true; $('dn-loi').textContent = 'Đang kiểm tra…';
    try {
      const s = await N.st.collection('stores_gieogieo').where('code', '==', ma).limit(2).get();
      const ds = s.docs.map(d => ({ id: d.id, ...d.data() })).filter(x => /^gg\d{2}$/.test(x.id) && x.active !== false);
      if (ds.length !== 1) {
        if (++sai >= 5) { khoaDen = Date.now() + 30000; sai = 0; }
        return loi('Mã không đúng, hoặc cửa hàng đã ngừng hoạt động');
      }
      // Quán mới chưa chép xong danh mục → không cho vào bán.
      if (ds[0].catalogReady === false) return loi('Cửa hàng ' + ds[0].id.toUpperCase() + ' đang được thiết lập ở Quản lý — chờ xong rồi nhập lại');
      chon = { ...ds[0], code: ma };
      $('dn-loi').textContent = '';
      dn.querySelector('#dn-xn .the').innerHTML = `<b>${esc(sach(chon.name) || chon.id.toUpperCase())} · ${chon.id.toUpperCase()}</b><div class="ca-phu" style="margin-bottom:0">${esc(sach(chon.address) || '(chưa có địa chỉ)')}</div>`;
      $('dn-nhap').classList.add('an'); $('dn-xn').classList.remove('an');
    } catch (e) {
      console.error('[đăng nhập quán]', e);
      loi('Không kiểm tra được (mạng?) — thử lại');
    } finally { dang = false; }
  };
  window.dnVao = function () {
    if (!chon) return hienDn();
    try {
      window.GieoData.binding.save({ storeId: chon.id, code: chon.code, name: chon.name || '', address: chon.address || '', at: vnDate(Date.now() + 7 * 3600000).toISOString() });
      for (const k of ['gg_so_bill', 'prepSugHist_v1', 'duBao_v1', 'pos_printer_layout_cache']) localStorage.removeItem(k);   // số giữ riêng của quán cũ
    } catch (e) { return loi('Máy không lưu được (bộ nhớ trình duyệt bị chặn)'); }
    location.reload();
  };

  // ── Đăng xuất: chặn khi còn đơn dở, cần mã quản lý ──
  window.hoiDangXuat = function () {
    if (gio.length) return toast('Giỏ đang có món — thanh toán hoặc xoá giỏ trước khi đăng xuất cửa hàng');
    if (CK) return toast('Đang chờ khách chuyển khoản — xong đơn rồi mới đăng xuất');
    hoiPin('Đăng xuất khỏi cửa hàng', 'Nhập mã quản lý. Máy sẽ phải nhập lại mã cửa hàng mới bán được.' + (CA.tt === 'mo' ? ' Ca hôm nay đang mở — đơn đã bán vẫn giữ nguyên.' : ''), MA_QL, async () => {
      // Đơn chưa gửi nằm trong hộp chờ của quán này — gỡ quán lúc còn đơn là bỏ rơi đơn.
      try { await N.guiHet(); } catch (e) { return toast('Chưa đăng xuất được — ' + e.message); }
      window.GieoData.binding.clear();
      location.reload();
    });
  };

  // ── Khởi động ──
  (function cho() {
    if (N.canGan) return hienDn();
    if (!N.bat) return void setTimeout(cho, 100);
    dn.classList.add('an'); veQuan();
    // Tên / địa chỉ mới nhất (Quản lý có thể sửa). Không kiểm lại mã: đổi mã không bắt máy đã gắn nhập lại.
    // Quán bị Quản lý ngừng hoạt động thì máy đã gắn cũng không bán được (xét lại mỗi lần có mạng).
    const xetQuan = () => N.st.collection('stores_gieogieo').doc(N.quan.storeId).get().then(d => {
      if (!d.exists) return;
      const s = d.data();
      N.quanNgung = s.active === false;
      if (N.quanNgung) toast('Cửa hàng này đã ngừng hoạt động — không bán được');
      N.quan = { ...N.quan, name: s.name || N.quan.name, address: s.address || '' };
      window.GieoData.binding.save(N.quan); veQuan(); veSdb();
    }).catch(e => console.warn('[đăng nhập quán] không tải được thông tin', e));
    xetQuan();
    window.addEventListener('online', xetQuan);
  })();
})();
