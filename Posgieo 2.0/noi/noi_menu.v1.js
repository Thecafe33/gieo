// Menu, giá, topping, khuyến mãi của vỏ ↔ đúng các nhánh POS đang chạy:
// menu_togo_gieogieo (trống thì menu_gieogieo), toppings_gieogieo (giá To Go), togoSettings_gieogieo.
// Luật tặng / giảm theo pos_thanh_toan.v2.js. Không có ?kho=emu thì file này không làm gì.
(function () {
  'use strict';
  const q = new URLSearchParams(location.search), N = window.NoiKho;
  if (!N || q.get('kho') !== 'emu') return;
  const sach = s => String(s == null ? '' : s).replace(/[<>"'`&\\]/g, '');   // vỏ vẽ tên món bằng chuỗi HTML
  const mauOk = c => /^#[0-9a-f]{3,8}$/i.test(c || '') ? c : '#E23A5D';
  const idOk = k => /^[A-Za-z0-9_-]+$/.test(k);
  const tho = { menu: null, togo: null, tp: null, km: null, san: null };
  let cfg = {}, cho = false, coKm = false;

  // Dữ liệu ví dụ không được hiện khi đã nối: xoá trước, vẽ lại khi có menu thật.
  MENU.length = 0; TOP.length = 0; TANG_TP.mon = []; TANG_TP.tp = [];
  const veLai = () => {
    if (loc !== 'Tất cả' && !MENU.some(m => m.loai === loc)) loc = 'Tất cả';
    veChips(); veMenu();
    if (!MENU.length) $('luoi-mon').innerHTML = `<div class="gio-rong" style="grid-column:1/-1">${tho.togo === null ? 'Đang tải menu…' : 'Chưa có món — thêm món ở Quản lý'}</div>`;
  };
  veLai();

  const gia = v => Number(v) > 0 ? Number(v) : 0;
  // Bán qua App: Quản lý bật và đặt % (appFeeSettings_gieogieo). Đơn đang bán qua App giữ số cũ tới khi xong.
  function apSan() {
    if (app) return;
    APP_SAN = tho.san || {};
    $('muc-app').classList.toggle('an', APP_SAN.enabled !== true);
    $('phi-chu').textContent = 'Khấu trừ phí sàn ' + phiApp() + '%';
  }
  // Khuyến mãi cũng vậy: đơn đang bán giữ luật cũ tới khi xong, để số trên QR / màn tiền mặt đúng bằng số trên bill.
  function apKm() {
    if (tho.km === null || (coKm && gio.length)) return;
    cfg = tho.km; coKm = true;
  }
  // Mở lại đơn đã thu tiền: dùng đúng luật lúc thu, bán xong mới về luật hiện hành.
  N.giuKm = (km, san) => { if (km) { cfg = km; coKm = cho = true; } if (san) APP_SAN = san; };
  N.sanCfg = () => APP_SAN;
  function apDung() {
    apSan(); apKm(); if (app || gio.length) cho = true;
    if (tho.menu === null || tho.togo === null || tho.tp === null) return;
    // Giỏ đang có món thì đợi bán xong mới đổi menu — dòng trong giỏ còn tra giá theo menu.
    if (gio.length) return;
    cho = app;
    const tp = Object.entries(tho.tp).filter(([id, v]) => v && idOk(id)).map(([id, v]) => ({ id, ten: sach(v.name), gia: gia(v.priceTogo) }));
    TOP.length = 0; TOP.push(...tp);
    const coTp = new Set(tp.map(t => t.id));
    const nguon = Object.keys(tho.togo).length ? tho.togo : tho.menu;
    const ds = Object.entries(nguon).filter(([id, v]) => v && v.name && idOk(id) && (gia(v.priceM) || gia(v.priceL))).map(([id, v]) => {
      const p = v.pickTopping || {}, n = Math.floor(Number(p.n)) || 0;
      const ids = (Array.isArray(p.toppingIds) ? p.toppingIds : []).filter(x => coTp.has(x));
      return { id, ten: sach(v.name), loai: sach(v.type) || 'Khác', mau: mauOk(v.color), M: gia(v.priceM), L: gia(v.priceL), ...(n >= 1 && ids.length ? { tuChon: { n, ids } } : {}) };
    });
    MENU.length = 0; MENU.push(...ds);
    const f = cfg.freeTopping || {};
    TANG_TP.mon = f.enabled ? Object.values(f.itemIds || {}) : [];
    TANG_TP.tp = f.enabled ? Object.values(f.toppingIds || {}).filter(x => coTp.has(x)) : [];
    if (!TANG_TP.tp.length) TANG_TP.mon = [];
    veLai();
    N.menuSanSang = true;
  }

  // Topping tặng làm từ bán thành phẩm mà không còn lô nào dùng được: ghi «hết lô», đẩy xuống cuối, vẫn chọn được (chủ dự án chốt 25/12).
  const hetLo = id => {
    const r = N.bat && (N.du.topping || {})[id]; if (!r) return false;
    const bay = Date.now(), nay = window.PosGoc.vnDate().toISOString().slice(0, 10);
    return (r.batchInputs || []).some(x => x.refType === 'prep' && x.prepId && !Object.entries(N.du.dangMo[x.prepId] || {}).some(([k, n]) =>
      k !== '__prepLock' && n && !n.discardPending && Number(n.unitBase) > 0 && !(n.han && (typeof n.han === 'string' ? n.han < nay : n.han <= bay))));
  };
  window.veFree2 = function () {
    const ds = TANG_TP.tp.map(id => [id, hetLo(id)]);
    $('free2-ds').innerHTML = [...ds.filter(d => !d[1]), ...ds.filter(d => d[1])].map(([id, het]) => `<div class="tp-chon ${freeTam === id ? 'co' : ''}" onclick="freeTam='${id}';veFree2()"><span class="radio"></span><span class="chu"><b>${topOf(id).ten}${het ? ' <span class="nhan tc">hết lô</span>' : ''}</b><small>${fmt(topOf(id).gia)} → 0đ</small></span></div>`).join('');
    $('free2-ok').disabled = !freeTam;
  };

  // Món chỉ có một size: nút size kia tắt. «Từ …K» lấy size rẻ nhất đang bán.
  const re = m => Math.min(...[m.M, m.L].filter(Boolean));
  const veMenuGoc = window.veMenu;
  window.veMenu = function (...a) {
    veMenuGoc.apply(this, a);
    document.querySelectorAll('#luoi-mon .mon').forEach(e => {
      const id = (e.getAttribute('onclick') || '').split("'")[1], m = monOf(id);
      if (m) e.querySelector('.gia b').textContent = re(m) / 1000 + 'K';
    });
  };
  const moSizeGoc = window.moSize;
  window.moSize = function (id) {
    moSizeGoc(id);
    const m = monOf(id); if (!m) return;
    for (const c of ['M', 'L']) {
      const nut = document.querySelector(`#o-size button[onclick="themMon('${c}')"]`);
      nut.disabled = !m[c]; nut.style.opacity = m[c] ? '' : '.35';
      if (!m[c]) $('size-' + c.toLowerCase()).textContent = 'Không bán';
    }
  };

  // ── Mua X tặng Y / ly đổi tem ───────────────────────────────────────────
  const g = () => cfg.gift || {}, gm = () => cfg.giftMenu || {};
  N.kmCfg = () => cfg;
  const soDuDk = () => { const s = Object.values(g().sizes || {}); return gio.reduce((a, l) => a + (!l.tang && (!s.length || s.includes(l.size)) ? l.sl : 0), 0); };
  const duocTang = () => g().enabled && Number(g().buyQty) > 0 ? Math.floor(soDuDk() / g().buyQty) * (Number(g().freeQty) || 1) : 0;
  const daTang = () => gio.filter(l => l.tang === 'km').reduce((a, l) => a + l.sl, 0);
  window.conQuaKm = () => daTang() < duocTang();
  // Giỏ đổi làm không còn đủ ly thì rút bớt ly tặng (chọn quà rồi giảm còn 4 ly không được giữ ly miễn phí).
  N.sietQua = () => {
    if (!cfg.gift) return 0;
    let du = daTang() - duocTang(), bo = 0;
    for (let i = gio.length - 1; i >= 0 && du > 0; i--) {
      if (gio[i].tang !== 'km') continue;
      const k = Math.min(du, gio[i].sl); gio[i].sl -= k; du -= k; bo += k;
      if (!gio[i].sl) gio.splice(i, 1);
    }
    if (bo) toast('Giỏ không còn đủ ly — đã bỏ ' + bo + ' ly tặng');
    return bo;
  };
  const veGioGoc = window.veGio;
  window.veGio = function (...a) { if (cho && !gio.length && !app) apDung(); N.sietQua(); return veGioGoc.apply(this, a); };   // bớt hết món cũng là xong đơn
  const sizeTang = m => m.M ? ['M', m.M] : ['L', m.L];
  function lyDoChanQua(m, tran) {
    const p = sizeTang(m)[1];
    if (tran > 0 && p > tran) return 'Vượt trần ly tem ' + fmt(tran);
    if (gia(gm().maxPrice) && p > gm().maxPrice) return 'Vượt trần ' + fmt(gm().maxPrice);
    if (gm().capByCheapest !== false) {
      const tra = gio.filter(l => !l.tang && l.gia > 0).map(l => l.gia);
      if (tra.length && p > Math.min(...tra)) return 'Đắt hơn ly rẻ nhất đã mua (' + fmt(Math.min(...tra)) + ')';
    }
    return '';
  }
  function dsQua() {
    const ids = Object.values(gm().itemIds || {}), loai = Object.values(g().categories || {}).map(sach);
    return MENU.filter(m => ids.length ? ids.includes(m.id) : !loai.length || loai.includes(m.loai));
  }
  window.moQua = function (kieu) {
    quaKieu = kieu; quaChon = '';
    const tran = kieu === 'tem' && khach ? Number(khach.tran) || 0 : 0;
    $('qua-phu').textContent = 'Bạn được tặng ' + (kieu === 'tem' ? 1 : duocTang() - daTang()) + ' ly miễn phí!' + (tran ? ' (tối đa ' + fmt(tran) + ')' : '');
    $('qua-ds').innerHTML = dsQua().filter(m => !lyDoChanQua(m, tran)).map(m => {          // chỉ hiện món khách chọn được
      const [size, p] = sizeTang(m);
      return `<button class="qua" onclick="chonQua(this,'${m.id}')"><i style="background:${m.mau}"></i><span class="chu"><b>${m.ten}</b><small>Size ${size} · ${fmt(p)} → 0đ</small></span></button>`;
    }).join('') || '<div class="gio-rong">Chưa có món nào tặng được trong đơn này</div>';
    $('qua-sau').classList.remove('an'); $('qua-ok').disabled = true; moLop('o-qua');
  };
  window.xacQua = function () {
    const m = monOf(quaChon); if (!m) return;
    const size = sizeTang(m)[0];
    gio.push({ k: 'q' + (++seq), id: m.id, ten: m.ten, size, gia: 0, sl: 1, tops: [], ice: [], daChon: true, freeXong: true, tang: quaKieu });
    dongLop('o-qua'); toast((quaKieu === 'tem' ? 'Đã đổi ly miễn phí: ' : 'Đã thêm ly tặng: ') + m.ten + ' ' + size);
    veMenu(); veTT();
    const km = quaKieu === 'km';                             // hỏi đá ly vừa tặng → còn lượt thì hỏi tiếp, hết mới hỏi topping
    setTimeout(() => hoiDaQua(km ? () => setTimeout(() => conQuaKm() ? moQua('km') : kiemTangTp(), 260) : null), 260);
  };

  // ── Giảm giá theo số ly (không cộng cùng ly tặng — như POS) ─────────────
  window.giamKm = () => {
    const d = cfg.discount || {}, so = gio.reduce((a, l) => a + l.sl, 0);
    if (!d.enabled || !(d.minQty > 0) || !(d.pct > 0) || so < d.minQty || daTang() || conQuaKm()) return 0;
    const v = Math.round(tamTinh() * d.pct / 100);
    return d.maxAmt > 0 ? Math.min(v, Number(d.maxAmt)) : v;
  };
  const veTTGoc = window.veTT;
  window.veTT = function (...a) {
    N.sietQua();
    veTTGoc.apply(this, a);
    const n = duocTang() - daTang(), chu = [...document.querySelectorAll('#tt-nhac .nhac span:not(.tron)')].find(e => e.textContent.includes('ly tặng chưa lấy'));
    if (chu) chu.textContent = 'Còn ' + n + ' ly tặng chưa lấy';
  };

  // Gợi ý: chỉ theo luật tặng thật (các gợi ý ví dụ của vỏ — đá, trân châu — chưa có dữ liệu nên bỏ).
  window.gyDs = () => {
    if (!gio.length || !g().enabled || !(Number(g().buyQty) > 0)) return [];
    const moc = Number(g().buyQty), tang = Number(g().freeQty) || 1, n = soDuDk(), thieu = moc - n % moc, con = duocTang() - daTang();
    const ds = [];
    if (con > 0) ds.push({ id: 'du', mau: 'xanh', ngan: `Đủ ${moc} ly — khách được tặng <b>${con} ly</b>.`, dai: `Báo khách được tặng <b>${con} ly</b>, mời khách chọn món tặng.`, nut: 'Đã báo khách' });
    else if (thieu <= 2 && n % moc) ds.push({ id: 'gan', mau: 'lam', ngan: `Thêm <b>${thieu} ly</b> nữa → khách được tặng ${tang} ly.`, dai: `Đơn hiện có ${n} ly — mời khách mua thêm <b>${thieu} ly</b> để được tặng ${tang} ly.`, nut: 'Thêm món', ham: "dongLop('o-gio');veBan()" });
    return ds.filter(x => !gyBo.has(x.id));
  };

  for (const ten of ['donMoi', 'xoaHet']) {
    const goc = window[ten];
    window[ten] = function (...a) { const r = goc.apply(this, a); if (cho) apDung(); return r; };
  }

  N.sanSang.then(() => {
    const nghe = (nhanh, khoa) => N.db.ref(nhanh).on('value', s => {
      tho[khoa] = s.val() || {};
      apDung();
    }, e => toast('Không tải được menu: ' + esc(e.message)));
    nghe('appFeeSettings_gieogieo', 'san');
    nghe('togoSettings_gieogieo', 'km');
    nghe('menu_gieogieo', 'menu');
    nghe('menu_togo_gieogieo', 'togo');
    nghe('toppings_gieogieo', 'tp');
  }).catch(() => {});
})();
