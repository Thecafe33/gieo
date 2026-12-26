// Lớp nối vỏ Quản lý Gieo mới ↔ dữ liệu: khởi động, chọn điểm bán, nghe dữ liệu dùng chung.
// CHỈ chạy khi mở với ?kho=emu (Firebase giả lập demo-gieo, 127.0.0.1) — không chứa cấu hình thật nào.
// Đường ghi lấy nguyên văn từ quanlygieo.html (ql_goc.v1.js, sinh bởi tools/noi_ql/trich_ql.js).
// Phần nào chưa nối thì hiện rõ «chưa nối», KHÔNG để số ví dụ của vỏ lọt ra.
(function (root) {
  'use strict';
  const q = new URLSearchParams(location.search);
  if (q.get('kho') !== 'emu') return;
  const SDK = 'https://www.gstatic.com/firebasejs/10.13.2/';
  const GOC = document.currentScript.src;
  const tai = src => new Promise((ok, loi) => {
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = () => loi(new Error('Không tải được ' + src));
    document.head.append(s);
  });
  const KHOA_XEM = 'gg_ql_view';
  let view = 'gg01';
  try { const v = localStorage.getItem(KHOA_XEM); if (/^(all|gg\d{2})$/.test(v || '')) view = v; } catch (e) {}
  // Tên mà mã trích từ app cũ đọc thẳng.
  root.QL_VIEW = view; root.QL_ALL = view === 'all';
  root.QL_STORES = []; root.INVENTORY_ITEMS = [];

  const N = root.NoiQL = { bat: false, view, du: {}, nhatKy: [] };
  const bao = m => { N.nhatKy.push(m); console.warn('[NoiQL]', m); };

  // ── Bỏ số ví dụ của vỏ ngay, trước khi kịp nhìn thấy ────────────────────
  for (const a of [NL, DON, PHIEU, VIEC]) a.splice(0);
  const chuaNoi = ten => () => `<div class="the"><div class="trong">${ten} chưa nối dữ liệu thật trong bản thử này.</div></div>`;
  root.manPo = () => '<div class="the"><div class="trong">Đang đọc dữ liệu…</div></div>';
  root.manKho = chuaNoi('Kho'); root.manMon = chuaNoi('Món & ưu đãi'); root.manCai = chuaNoi('Cài đặt');

  // ── Vẽ lại: gộp nhiều lượt nghe thành một ───────────────────────────────
  // Đang gõ trong màn thì đợi ngừng tay 1,2 giây mới vẽ, để bàn phím không bị ngắt giữa chữ.
  let henVe = 0, lucGo = 0;
  $('noi').addEventListener('input', () => { lucGo = Date.now(); });
  const dangGo = () => $('noi').contains(document.activeElement) && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName) && Date.now() - lucGo < 1200;
  const veHen = () => { if (dangGo()) { henVe = setTimeout(veHen, 300); return; } ve(true); };
  N.veLai = () => { clearTimeout(henVe); henVe = setTimeout(veHen, 60); };

  // ── Vẽ lại không được làm mất chữ đang nhập dở và con trỏ ───────────────
  // Chỉ giữ ô không tự báo giá trị ra ngoài (không oninput / onchange) và đã khác số lúc vẽ; ô chưa đụng vẫn nhận số mới.
  const macDinh = o => o.tagName === 'SELECT' ? ([...o.options].find(x => x.defaultSelected) || o.options[0] || {}).value : o.defaultValue;
  function chepNhap(bo) {
    const o = document.activeElement, trong = o && o.id && $('noi').contains(o);
    let tu = null, den = null;
    if (trong) try { tu = o.selectionStart; den = o.selectionEnd; } catch (e) {}
    return { id: trong ? o.id : '', tu, den,
      go: [...$('noi').querySelectorAll('input[id],textarea[id],select[id]')].filter(x => !x.hasAttribute('oninput') && !x.hasAttribute('onchange') && x.value !== macDinh(x) && !(bo && x.id.startsWith(bo))).map(x => [x.id, x.value]) };
  }
  function traNhap(n) {
    n.go.forEach(([id, v]) => { const o = $(id); if (o && (o.tagName !== 'SELECT' || [...o.options].some(x => x.value === v))) o.value = v; });
    const o = n.id && $(n.id);
    if (!o || o === document.activeElement) return;
    o.focus({ preventScroll: true });
    if (n.tu !== null) try { o.setSelectionRange(n.tu, n.den); } catch (e) {}
  }
  // Lưu xong một nhóm ô thì bỏ phần nhập dở của nhóm đó, hiện đúng số đã lưu.
  N.daLuu = bo => ve(true, bo);

  // ── Chọn điểm bán: đổi điểm thì nạp lại trang để mọi đường đọc / ghi theo đúng quán ──
  N.doiQuan = id => {
    if (N.dangDoi) return;                          // đang nạp lại rồi — lượt vẽ sau không nạp chồng
    N.dangDoi = true;
    try { localStorage.setItem(KHOA_XEM, id); } catch (e) { toast('Máy không nhớ được điểm đang chọn'); return; }
    location.reload();
    // Nơi mở trang không cho nạp lại thì trả về điểm cũ, đừng để mọi nút chết theo cờ dangDoi.
    setTimeout(() => {
      N.dangDoi = false; quan = N.view === 'all' ? -1 : (N.quanDs || []).findIndex(s => s.id === N.view);
      try { localStorage.setItem(KHOA_XEM, N.view); } catch (e) {}
      ve(true); toast('Không đổi được điểm bán: nơi đang mở không cho nạp lại trang');
    }, 3000);
  };
  const idDang = () => quan < 0 ? 'all' : (QUAN[quan] ? QUAN[quan][0].toLowerCase() : null);
  const veGoc = root.ve;
  root.ve = function (giuCho, bo) {
    const id = idDang();
    if (N.bat && id && id !== N.view) return N.doiQuan(id);
    const n = giuCho ? chepNhap(bo) : null;
    veGoc(giuCho);
    if (n) traNhap(n);
  };
  root.moQuan = () => mo('Chọn điểm bán', [...QUAN.map((x, i) => [i, x[1], x[0] + ' · Đang bán']), [-1, 'Tất cả điểm bán', 'Chỉ để xem']]
    .map(([i, t, p]) => `<button class="chon ${i === quan ? 'on' : ''}" onclick="quan=${i};dong();ve()"><span>${esc(t)}<small>${esc(p)}</small></span>${i === quan ? ico('check') : ''}</button>`).join(''));
  ve();

  root.showError = m => mo('Không làm được', `<p class="goi" style="font-size:15px">${esc(m)}</p><div class="nutr"><button class="nut" onclick="dong()">Đã hiểu</button></div>`);
  root.ensureAuth = async () => {};

  N.batPhan = [];                                   // mỗi phần đăng ký việc nghe dữ liệu của mình
  N.sanSang = (async () => {
    if (!root.firebase) await tai(SDK + 'firebase-app-compat.js');
    if (!root.firebase.database) await tai(SDK + 'firebase-database-compat.js');
    if (!root.firebase.firestore) await tai(SDK + 'firebase-firestore-compat.js');
    for (const f of ['../../engine3.v1.js', '../../data_access.v9.js', '../../unit_engine2_export_v2.js', 'ql_goc.v1.js', 'ql_xuat_goc.v1.js']) await tai(new URL(f, GOC).href);
    const app = root.firebase.initializeApp({ projectId: 'demo-gieo', apiKey: 'demo', databaseURL: 'https://demo-gieo-default-rtdb.firebaseio.com' }, 'noi-ql');
    const db = app.database(), st = app.firestore();
    db.useEmulator('127.0.0.1', +q.get('rt') || 9000, { mockUserToken: { sub: 'ql' } });
    st.useEmulator('127.0.0.1', +q.get('fs') || 8080, { mockUserToken: { sub: 'ql' } });
    const goc = db.ref.bind(db);
    root.GieoData.install({ fstore: st, db, storeId: root.QL_ALL ? null : view, catalogMirror: true, plDirtyLookup: true });
    root.fstore = st; root.db = db; N.st = st; N.db = db;

    root.QL_STORES = (await root.GieoData.stores()).slice().sort((a, b) => a.id.localeCompare(b.id));
    const ds = root.QL_STORES.filter(s => s.active !== false);
    if (!ds.length) ds.push({ id: 'gg01', name: 'Gieo Gieo' });
    N.quanDs = ds;
    QUAN.splice(0, QUAN.length, ...ds.map(s => [s.id.toUpperCase(), s.name || s.id.toUpperCase()]));
    if (view !== 'all' && !ds.some(s => s.id === view)) return N.doiQuan(ds[0].id);
    quan = view === 'all' ? -1 : ds.findIndex(s => s.id === view);

    const U = N.U = root.UnitEngine;
    U.init({
      app: 'quanly', fstore: st, db, rootRef: () => goc(), FieldValue: root.firebase.firestore.FieldValue,
      storeId: root.QL_ALL ? 'gg01' : view, serverClock: true, saleCore: true,
      businessDate: () => dkey(vnDate()), getItems: () => root.INVENTORY_ITEMS, getPreps: () => N.du.preps || [], getRefillRule: () => null,
      ui: {}, state: {},
      appFns: { dkey: (...a) => dkey(...a), fmtNum: (...a) => fmtNum(...a), loadPrepBatches: () => Promise.resolve([]), memoDropItems: () => memoDropItems() },
      hooks: { notify: m => toast(m), report: m => root.showError(m), stockChanged: (id, kind) => (kind === 'prep' ? memoDropPreps() : memoDropItems()) }
    });

    // Danh mục nguyên liệu dùng chung mọi quán; tồn là của quán đang xem.
    await new Promise((ok, loi) => root.GieoData.collFor('inventory_items_gieogieo', view === 'all' ? ds[0].id : view).onSnapshot(s => {
      root.INVENTORY_ITEMS = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'vi'));
      memoDropItems();
      ok(); N.veLai();
    }, loi));
    N.bat = true;
    for (const f of N.batPhan) await f();
    ve();
    return N;
  })();
  N.sanSang.catch(e => { bao(e.message); root.showError('Không nối được dữ liệu: ' + e.message); });

  // Các điểm đang đọc: một quán, hoặc mọi quán khi xem «Tất cả».
  N.cacDiem = () => root.QL_ALL ? N.quanDs.map(s => s.id) : [N.view];
  N.tenDiem = id => (N.quanDs.find(s => s.id === id) || {}).name || id.toUpperCase();
  // Nghe một truy vấn ở từng điểm đang xem, gộp kết quả (mỗi dòng gắn mã điểm).
  N.ngheDiem = (ten, loc, nhan) => {
    const theo = {};
    return Promise.all(N.cacDiem().map(id => new Promise((ok, loi) => loc(root.GieoData.collFor(ten, id)).onSnapshot(s => {
      theo[id] = s.docs.map(d => ({ id: d.id, diem: id, ...d.data() }));
      nhan(Object.values(theo).flat()); ok(); N.veLai();
    }, loi))));
  };
})(window);
