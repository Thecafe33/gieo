// Gợi ý bán thêm trên vỏ POS: luật NGUYÊN VĂN của POS đang chạy (pos_goiy_goc.v1.js) — cấu hình
// `sales_assist_config_gieogieo`, chiến dịch, tem, nâng size, topping, thói quen khách; ghi nhật ký gợi ý
// và hồ sơ thói quen sau khi bán. Dải gợi ý giữ nguyên chỗ và kiểu của vỏ. Không có ?kho=emu thì không làm gì.
(function () {
  'use strict';
  const q = new URLSearchParams(location.search), N = window.NoiKho;
  if (!N || q.get('kho') !== 'emu' || !window.PosGoiY) return;
  const hoSo = {};                                          // sđt → doc customers (noi_vo đưa sang khi tra)
  N.nhoKhach = (so, d) => { hoSo[so] = { ...d, id: so }; };
  const p2 = n => String(n).padStart(2, '0');

  // Giỏ của vỏ → `cart` dạng POS (đúng các dòng sẽ ghi lên bill). Khoá = mã dòng của vỏ + thứ tự mức đá.
  const gioPOS = () => Object.fromEntries(gio.flatMap(l => N.dongBill([l]).map((c, i) =>
    [l.k + '_' + i, { ...c, freeTpApplied: !!l.freeXong || (l.tops || []).some(t => t.mien) }])));
  const dongCua = key => gio.find(l => l.k === String(key).split('_')[0]);
  const veLai = () => { veMenu(); veGio(); if (!$('m-tt').classList.contains('an')) veTT(); };
  const khuyenMai = () => {
    const c = (N.kmCfg && N.kmCfg()) || {}, f = c.freeTopping || {};
    return { ...c, gift: { ...(c.gift || {}), sizes: Object.values((c.gift || {}).sizes || {}) }, freeTopping: { ...f, itemIds: Object.values(f.itemIds || {}) } };
  };
  const coTen = (ds, ten) => (ds.find(x => x.ten === ten) || {}).id;

  const g = {
    get db() { return N.db; }, get fstore() { return N.st; },
    get cart() { return gioPOS(); },
    get curCustomer() { return khach ? { name: khach.ten, phone: khach.so } : null; },
    get loyaltyCustomer() { return khach ? hoSo[khach.so] || null : null; },
    get togoSettings() { return khuyenMai(); },
    get TOPPINGS() { return TOP.map(t => ({ id: t.id, name: t.ten, price: t.gia, priceTogo: t.gia })); },
    // Đơn đang có trong bộ nhớ — chỉ để lấp chỗ trống khi chưa có bảng số liệu của Quản lý.
    get orders() { return DON.map(d => ({ itemsArray: (d.items || []).map(x => ({ itemId: coTen(MENU, x.ten), qty: x.sl, toppings: (x.tops || []).map(t => ({ id: coTen(TOP, t.ten), name: t.ten, qty: t.sl })) })) })); },
    getActiveMenu: () => MENU.map(m => ({ id: m.id, name: m.ten, type: m.loai, sizes: ['M', 'L'].filter(s => m[s]).map(s => ({ label: s, price: m[s] })) })),
    getCartTotal: () => tamTinh(), getCartTotalQty: () => soLy(),
    giftEligibleQtyPOS: () => { const s = khuyenMai().gift.sizes; return s.length ? Object.values(gioPOS()).reduce((a, c) => a + (!c.isFree && s.includes(c.size) ? c.qty : 0), 0) : soLy(); },
    giftSizeNotePOS: () => { const s = khuyenMai().gift.sizes; return s.length ? ' size ' + s.join('/') : ''; },
    isFreeTpEligibleItem: id => { const f = khuyenMai().freeTopping; return !!(f.enabled && f.itemIds.includes(id)); },
    ICE_LABELS: { chung: 'Đá chung', rieng: 'Đá riêng', khong: 'Không đá' }, iceMode: c => (c && c.ice) || 'chung',
    tpQty: t => Math.max(1, Number(t && t.qty) || 1), fmt: n => fmt(n),
    vnDate: (d) => d != null ? new Date(d) : new Date(),
    loyaltyTodayStr: () => { const d = new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); },
    posDateKey: () => g.loyaltyTodayStr(),
    get _employeeShiftsTodayCache() { return window._employeeShiftsTodayCache || []; },
    // Hành động gợi ý → thao tác sẵn có của vỏ.
    toast: m => toast(String(m).replace(/^✅ /, '')),
    closeCartDrawer: () => dongLop('o-gio'), showScreen: () => veBan(), openIceBatchPicker: () => moDa(true),
    apTopping: (key, id) => {
      const l = dongCua(key), t = TOP.find(x => x.id === id);
      if (!l || !t) return toast('Món đã thay đổi — mở giỏ hàng chọn lại');
      if (l.sl > 1) { if ($('o-gio').classList.contains('an')) moGio(); moTp(l.k); return toast('Chọn số ly cần thêm ' + t.ten); }
      const co = (l.tops || []).find(x => x.id === id && !x.mien && !x.tuChon);
      if (co) co.sl++; else l.tops.push({ id, ten: t.ten, gia: t.gia, sl: 1 });
      veLai(); toast('Đã thêm ' + t.ten);
    },
    apUpsize: (key, size) => {
      const l = dongCua(key), m = l && monOf(l.id);
      if (!m || !m[size]) return toast('Món đã thay đổi — mở giỏ hàng chọn lại');
      if (l.sl === 1) { l.size = size; l.gia = m[size]; }
      else { l.sl--; const da = (l.ice || []).slice(l.sl, l.sl + 1); l.ice = (l.ice || []).slice(0, l.sl);
        gio.push({ ...l, k: 'l' + (++seq), sl: 1, size, gia: m[size], ice: da, tops: (l.tops || []).map(t => ({ ...t })) }); }
      veLai(); toast('Đã đổi sang size ' + size);
    }
  };
  const A = window.PosGoiY(g);
  A.assistLoadLocalCache();

  // ── Dải gợi ý của vỏ ─────────────────────────────────────────────────────
  const MAU = { warn: 'vang', gift: 'xanh', info: 'lam' };
  window.gyDs = () => {
    if (!N.bat || !gio.length) return [];
    A.assistRefresh();                                      // ghi mốc «đã hiện» cho nhật ký gợi ý
    return A.hienTai().map((s, i) => ({ id: i, an: s.kind === 'customer_check', qua: s.tone === 'gift', mau: MAU[s.tone] || 'lam',
      ngan: s.short || s.text, dai: s.text, nut: s.actLabel, chips: s.chips || null }));
  };
  const lam = f => { f(); gyMo = false; veGy(); };
  N.gyNhan = i => lam(() => A.assistAccept(i));
  N.gyChon = (i, c) => lam(() => A.assistChip(i, c));
  N.gyBoQua = i => lam(() => A.assistSkip(i));
  // Giỏ và thanh toán: gợi ý gọn một dòng để không chiếm chỗ của món; bấm «+N» (hoặc vào chữ) mới bung đủ.
  const css = document.createElement('style');
  css.textContent = `#gy-gio .gy.gon,#gy-tt .gy.gon{padding:5px 6px 5px 12px;gap:8px;font-size:12.5px;border-radius:999px}
#gy-gio .gy.gon .chu,#gy-tt .gy.gon .chu{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;line-height:1.3}
#gy-gio .gy.gon .ico,#gy-tt .gy.gon .ico{width:17px;height:17px}`;
  document.head.append(css);
  let moKhung = false;
  N.gyKhung = v => { moKhung = v; veGy(); };
  window.gyThe = (x, gon, them, khung) => {
    const nut = x.chips
      ? (gon ? x.chips.slice(0, 1) : x.chips).map((c, ci) => `<button class="gy-nut" onclick="event.stopPropagation();NoiKho.gyChon(${x.id},${ci})">+ ${esc(c.label)}</button>`).join('')
      : x.nut ? `<button class="gy-nut" onclick="event.stopPropagation();NoiKho.gyNhan(${x.id})">${esc(x.nut)}</button>` : '';
    const nhieu = x.chips && !gon, bung = khung ? 'NoiKho.gyKhung(true)' : 'gyMo=true;veGy()';
    return `<div class="gy ${x.mau} ${gon ? 'gon' : ''}"${nhieu ? ' style="flex-wrap:wrap"' : ''}><svg class="ico" viewBox="0 0 24 24">${x.qua ? icoQua : '<path d="M9 18h6M10 22h4M12 2a7 7 0 00-4 12.7V17h8v-2.3A7 7 0 0012 2z"/>'}</svg>
    <span class="chu"${gon ? ` onclick="event.stopPropagation();${bung}"` : ''}>${gon ? x.ngan : x.dai}</span>${nhieu ? `<div style="order:3;flex-basis:100%;display:flex;flex-wrap:wrap;gap:14px 8px">${nut}</div>` : nut}
    ${gon && them ? `<button class="gy-x" aria-label="Xem thêm gợi ý" onclick="event.stopPropagation();${bung}">+${them}</button>` : `<button class="gy-x" aria-label="Bỏ qua gợi ý" onclick="event.stopPropagation();NoiKho.gyBoQua(${x.id})">✕</button>`}</div>`;
  };
  // Như vỏ, chỉ khác: gợi ý xác nhận thói quen khách không nổi ở màn bán (POS đang chạy cũng vậy).
  window.veGy = () => {
    const ds = gyDs(), du = ds.map(x => gyThe(x)).join('');
    if (!ds.length) moKhung = false;
    const khung = !ds.length ? '' : moKhung ? du + '<button class="gy-gon" onclick="NoiKho.gyKhung(false)">Thu gọn</button>' : gyThe(ds[0], true, ds.length - 1, true);
    $('gy-gio').innerHTML = khung; $('gy-tt').innerHTML = khung;
    const ban = ds.filter(x => !x.an); if (!ban.length) gyMo = false;
    $('gy-ban').innerHTML = !ban.length ? '' : gyMo ? ban.map(x => gyThe(x)).join('') + '<button class="gy-gon" onclick="gyMo=false;veGy()">Thu gọn</button>' : gyThe(ban[0], true, ban.length - 1);
    $('luoi-mon').style.paddingBottom = ban.length ? '200px' : '';
  };
  for (const ten of ['moGio', 'donMoi', 'xoaHet']) {                        // mở lại giỏ / đơn mới: về dạng gọn
    const goc = window[ten];
    window[ten] = function (...a) { moKhung = false; return goc.apply(this, a); };
  }

  // Bill đã nằm trên máy → ghi nhật ký gợi ý + cộng thói quen khách (như POS), rồi làm lại từ đầu.
  N.goiYXong = (don, billId) => { try { A.assistFinalizeOrder(don, billId); } catch (e) { console.warn('[gợi ý]', e); } };
  for (const ten of ['donMoi', 'xoaHet']) {
    const goc = window[ten];
    window[ten] = function (...a) { A.assistResetSession(); return goc.apply(this, a); };
  }
  N.sanSang.then(() => {
    A.assistInit();
    N.db.ref('sales_assist_config_gieogieo').on('value', () => setTimeout(veGy), () => {});
    N.db.ref('sales_assist_stats_gieogieo').on('value', () => setTimeout(veGy), () => {});
  }).catch(() => {});
})();
