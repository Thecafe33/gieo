// Dựng bộ dữ liệu chạy thử từ tệp do trich_du_lieu.html xuất: menu, công thức, nguyên liệu, vật đựng, bao bì THẬT của quán.
// File này không chứa dữ liệu nào — dữ liệu đến từ tệp người dùng chọn (hoặc đóng gói riêng bằng dong_goi.js --tep).
// Người, ca, khách, doanh thu, TỒN KHO vẫn là số giả.
window.MAU_TU_TEP = function (tep) {
  'use strict';
  if (!tep || tep.loai !== 'gieo-du-lieu-dung-lai' || !tep.menu || !tep.congThuc || !Array.isArray(tep.nguyenLieu))
    throw new Error('Đây không phải tệp dữ liệu quán (tệp xuất từ trang trích dữ liệu).');
  const goc = window.MAU_DU_LIEU();
  const H = 3600000, now = Date.now(), tron = n => Math.round(n * 100) / 100;
  const iso = h => new Date(now + h * H).toISOString();
  const khoa = lui => new Date(now + 7 * H - lui * 24 * H).toISOString().slice(0, 10);
  const fs = {}, rt = { active_units_gieogieo: {}, printer_layout_gieogieo: goc.rt.printer_layout_gieogieo };
  const ghi = (bang, id, d) => { (fs[bang] = fs[bang] || {})[id] = d; };
  // Phần không dính danh mục: giữ nguyên bộ mẫu (nhân viên + PIN, khách, việc đầu / cuối ca, chốt hôm qua…).
  for (const k of ['employees_gieogieo', 'customers', 'shift_checklists_gieogieo', 'waste_reasons_gieogieo', 'stores_gieogieo',
    'finance_gieogieo', 'daily_closings_gieogieo', 'staff_target_days_gieogieo', 'staff_target_config_gieogieo'])
    if (goc.fs[k]) fs[k] = goc.fs[k];

  // ── Menu, công thức ──
  const M = tep.menu, mon = M.mon || {};
  rt[M.nguon === 'menu_gieogieo' ? 'menu_gieogieo' : 'menu_togo_gieogieo'] = mon;
  rt.toppings_gieogieo = M.topping || {};
  rt.togoSettings_gieogieo = M.khuyenMai || {};
  for (const [k, v] of Object.entries(tep.congThuc.mon || {})) ghi('recipes_gieogieo', k, v);
  for (const [k, v] of Object.entries(tep.congThuc.topping || {})) ghi('topping_recipes_gieogieo', k, v);

  // ── Vật đựng, bao bì gốc (ảnh trong tệp → imageUrl như trên máy chủ) ──
  const vat = ({ id, anh, anhUrl, variants = [], ...x }) => ({ ...x, imageUrl: anh || anhUrl || '',
    variants: variants.map(({ anh: a, anhUrl: u, ...v }) => ({ ...v, ...(a || u ? { imageUrl: a || u } : {}) })) });
  for (const v of tep.dungCu || []) ghi('prep_vessels_gieogieo', v.id, vat(v));
  for (const v of tep.baoBiGoc || []) ghi('ingredient_original_packs_gieogieo', v.id, vat(v));

  // ── Nguyên liệu + tồn giả ──
  let so = 100;
  const nut = (id, ma, d) => { (rt.active_units_gieogieo[id] = rt.active_units_gieogieo[id] || {})[ma] = d; };
  // Lượng một gói dán mã: theo đơn vị đếm, không có thì quy cách nhỏ nhất.
  const goiCua = it => {
    const ds = (it.packagingUnits || []).filter(p => p && Number(p.baseQty) > 0).sort((a, b) => a.baseQty - b.baseQty);
    return Number((ds.find(p => p.name === it.countUnitName) || ds[0] || {}).baseQty) || 1;
  };
  for (const { id, ...it } of tep.nguyenLieu) {
    const goi = goiCua(it), ly = !!it.isPackagingMaterial && /^ly\b/i.test(String(it.name || '').trim());
    // demLy: ô «đếm ly» của hệ mới — quán bật ở Quản lý; bản thử bật sẵn cho các loại ly để xem màn đếm.
    const x = { ...it, active: it.active !== false, ...(ly ? { demLy: true } : {}) };
    if (it.trackingMode === 'unit') {
      const han = Number(it.openShelfLifeHours) || 0, mo = goi > 1 ? tron(goi * .6) : 0;
      let ton = 0;
      const tem = con => {
        const ma = 'NL' + (++so), dangMo = con != null;
        const d = { itemId: id, itemName: it.name, trackingMode: 'unit', code: ma, status: dangMo ? 'open' : 'sealed', baseQty: goi, unitBase: dangMo ? con : goi, unit: it.unit, labelPrinted: true,
          receivedAt: iso(-24 * 6), storeId: 'gg01', ...(dangMo ? { openedAt: iso(-20) } : {}), ...(han ? { openShelfLifeHours: han, ...(dangMo ? { expiresAt: iso(Math.max(1, han - 20)) } : {}) } : {}) };
        ghi('stock_containers_gieogieo', ma, d);
        if (dangMo) nut(id, ma, { code: ma, unitBase: con, openedAt: now - 20 * H, capacity: goi, unit: it.unit, han: d.expiresAt ? Date.parse(d.expiresAt) : 0 });
        ton += d.unitBase;
      };
      if (mo) tem(mo);
      for (let i = 0; i < 3; i++) tem(null);
      x.currentStock = tron(ton);
    } else x.currentStock = it.stockManaged === false ? 0 : ly ? 300 : it.isPackagingMaterial ? 600 : goi > 1 ? goi * 3 : 100;
    ghi('inventory_items_gieogieo', id, x);
  }

  // ── Bán thành phẩm: mỗi loại một lô còn 70% ──
  let lo = 200;
  const dsBtp = tep.congThuc.banThanhPham || [];
  for (const { id, ...p } of dsBtp) {
    const me = Number(p.batchYield) || 1000, con = tron(me * .7), ma = 'LO' + (++lo), kieu = p.shelfLifeType || 'none';
    const gio = kieu === 'hours' ? Math.max(2, (Number(p.shelfLifeHours) || 24) - 2) : 0;
    ghi('prep_items_gieogieo', id, { ...p, active: p.active !== false, currentStock: con });
    ghi('prep_batches_gieogieo', ma, { prepId: id, prepName: p.name, status: 'active', qtyInitial: me, qtyRemaining: con, unitBase: con, batchCode: ma, unit: p.unit,
      startedAt: iso(-2.5), finishedAt: iso(-2), staff: 'Lan', storeId: 'gg01', shelfLifeType: kieu, businessDate: khoa(0), ...(gio ? { expiresAt: iso(gio) } : {}) });
    nut(id, ma, { code: ma, unitBase: con, openedAt: now - 2 * H, capacity: me, unit: p.unit, chgBase: con, rev: 1, han: kieu === 'endOfDay' ? khoa(0) : gio ? now + gio * H : 0 });
  }

  // ── Bao bì theo ly ──
  const bb = tep.baoBiTheoLy || {}, cu = bb.kieuCu || {};
  const nhieu = (bang, ds, ma) => (ds || []).forEach(({ id, ...x }, i) => ghi(bang, id || ma(x, i), x));
  nhieu('packaging_rules_gieogieo', bb.quyTac, (x, i) => 'q' + i);
  nhieu('packaging_presets_gieogieo', cu.boTheoSize, x => x.label);
  nhieu('packaging_item_overrides_gieogieo', cu.theoMon, (x, i) => 'o' + i);
  if (bb.cauHinh) ghi('packaging_rules_config_gieogieo', 'current', bb.cauHinh);
  if (bb.bangTui) ghi('packaging_bagging_table_gieogieo', 'current', bb.bangTui);
  if (cu.quyTacTui) ghi('packaging_bagging_rules_gieogieo', 'current', cu.quyTacTui);

  // ── Một đơn mua đang chờ và 28 ngày bán để «Nên nấu» có số ──
  const haiMon = (tep.nguyenLieu || []).filter(x => x.trackingMode === 'unit').slice(0, 2);
  if (haiMon.length) ghi('purchase_orders_gieogieo', 'DH01', { storeId: 'gg01', supplier: 'Nhà cung cấp mẫu', status: 'pending', createdAt: iso(-20),
    lines: haiMon.map(x => ({ itemId: x.id, name: x.name, unit: x.unit, qtyExpectedBase: goiCua(x) * 4, receivedGoodBase: 0 })) });
  const NHIP = { 8: .5, 9: .9, 10: 1.1, 11: 1.2, 12: 1, 13: .8, 14: 1.3, 15: 1.5, 16: 1.3, 17: 1, 18: .9, 19: 1.2, 20: 1, 21: .5 };
  for (let n = 1; n <= 28; n++) {
    const d = khoa(n), thu = new Date(d + 'T12:00:00Z').getUTCDay(), he = (thu === 0 || thu === 6 ? 1.35 : 1) * (1 + ((n * 7) % 5 - 2) * .04);
    ghi('ledger_day_summaries_gieogieo', 'ban_' + d, { v: 1, kind: 'ban', date: d, nl: {}, approx: false,
      btp: Object.fromEntries(dsBtp.map(p => [p.id, Object.fromEntries(Object.entries(NHIP).map(([h, k]) => [h, Math.round((Number(p.batchYield) || 0) / 10 * k * he)]))])) });
  }

  // ── 7 ngày bill để Quản lý có số xem, trừ đúng công thức vào gói / lô đang có ──
  const ids = Object.keys(mon).filter(k => mon[k] && (mon[k].priceM > 0 || mon[k].priceL > 0));
  const dh = rt.orders_gieogieo = {};
  const maDau = id => Object.keys(rt.active_units_gieogieo[id] || {})[0];
  for (let n = 7; n >= 1 && ids.length; n--) for (let i = 0; i < 10; i++) {
    const k = khoa(n), [y, m, dd] = k.split('-'), t = Date.parse(k + 'T' + String(8 + i).padStart(2, '0') + ':15:00+07:00');
    const id = ids[(n * 7 + i * 3) % ids.length], v = mon[id], size = v.priceM > 0 && ((n + i) % 3 || !(v.priceL > 0)) ? 'M' : 'L';
    const gia = v['price' + size], ma = 'mau' + String(i + 1).padStart(2, '0'), tru = { nl: {}, btp: {} };
    ((((tep.congThuc.mon || {})['togo:' + id] || {}).sizes || {})[size] || []).forEach(r => {
      const nhom = r.prepId ? 'btp' : 'nl', ma2 = r.prepId || r.itemId, tem = ma2 && maDau(ma2);
      if (tem) (tru[nhom][ma2] = tru[nhom][ma2] || {})[tem] = r.qty;
    });
    (((dh[y] = dh[y] || {})[m] = dh[y][m] || {})[dd] = dh[y][m][dd] || {})[ma] = { gui: ma, luc: t, ngay: k, trangThai: 'xong', tong: gia, truKho: tru, staff: ['Lan', 'Minh', 'Hà'][i % 3],
      time: String(8 + i).padStart(2, '0') + ':15', date: dd + '/' + m + '/' + y, items: v.name + '(' + size + ')x1', itemsArray: [{ itemId: id, name: v.name, size, qty: 1, ice: 'chung', toppings: [], price: gia }],
      total: gia, method: i % 2 ? 'CHUYỂN KHOẢN' : 'TIỀN MẶT', ...(i % 2 ? {} : { cashGiven: gia, cashChange: 0 }), phone: '', customerName: '', billCode: '#' + String(i + 1).padStart(2, '0') + '-' + dd + '.' + m + '.' + y.slice(2), isToGo: true, isAppSale: false, createdAt: new Date(t).toISOString() };
  }
  return { rt, fs };
};
