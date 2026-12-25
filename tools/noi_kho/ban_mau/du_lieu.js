// Dữ liệu mẫu của bản bấm thử: một quán giả «Gieo Gieo 01», tính theo giờ lúc mở lần đầu. Không lấy số nào từ quán thật.
window.MAU_DU_LIEU = function () {
  'use strict';
  const H = 3600000, NGAY = 24 * H, now = Date.now(), p2 = n => String(n).padStart(2, '0');
  const iso = h => new Date(now + h * H).toISOString();
  const khoa = lui => new Date(now + 7 * H - lui * NGAY).toISOString().slice(0, 10);
  const QUA = khoa(1), NAY = khoa(0);
  const fs = {}, rt = { active_units_gieogieo: {} };
  const ghi = (bang, id, d) => { (fs[bang] = fs[bang] || {})[id] = d; };

  // ── Nguyên liệu: [tên, đơn vị, quy cách, lượng một gói, giá một gói, còn trong gói đang mở, số gói nguyên, thêm] ──
  const NL = {
    hongtra: ['Hồng trà lá', 'g', 'gói', 500, 95000, 320, 2], olong: ['Trà ô long lá', 'g', 'gói', 500, 140000, 260, 2], nhai: ['Trà xanh nhài lá', 'g', 'gói', 500, 110000, 410, 1],
    matcha: ['Bột matcha', 'g', 'gói', 100, 180000, 64, 2], caphe: ['Cà phê bột', 'g', 'gói', 500, 125000, 380, 2, { shiftCountTiming: 'close' }], cacao: ['Bột cacao', 'g', 'gói', 500, 105000, 290, 1],
    suatuoi: ['Sữa tươi', 'ml', 'hộp', 1000, 34000, 450, 6, { densityGPerMl: 1.03, shiftCountTiming: 'close', openShelfLifeHours: 48 }],
    suadac: ['Sữa đặc', 'g', 'lon', 1000, 48000, 700, 3], botsua: ['Bột sữa', 'g', 'gói', 1000, 82000, 540, 2, { shiftCountTiming: 'close' }],
    whip: ['Kem tươi whipping', 'ml', 'hộp', 1000, 128000, 600, 2, { densityGPerMl: 1.0, openShelfLifeHours: 72 }],
    duong: ['Đường cát', 'g', 'gói', 1000, 24000, 800, 4], tckho: ['Trân châu đen khô', 'g', 'gói', 1000, 45000, 700, 3], tctkho: ['Trân châu trắng khô', 'g', 'gói', 1000, 62000, 400, 1],
    botthach: ['Bột rau câu', 'g', 'gói', 100, 28000, 60, 3], botkhoai: ['Bột khoai môn', 'g', 'gói', 1000, 98000, 520, 1],
    siro_dao: ['Siro đào', 'ml', 'chai', 700, 115000, 380, 2, { densityGPerMl: 1.3, originalPackId: 'chai_siro' }], siro_vai: ['Siro vải', 'ml', 'chai', 700, 115000, 520, 1, { densityGPerMl: 1.3, originalPackId: 'chai_siro' }],
    siro_viet: ['Siro việt quất', 'ml', 'chai', 700, 125000, 610, 1, { densityGPerMl: 1.3, originalPackId: 'chai_siro' }], chanhday: ['Cốt chanh dây', 'ml', 'chai', 700, 98000, 330, 1, { densityGPerMl: 1.2, originalPackId: 'chai_siro' }],
    suachua: ['Sữa chua', 'g', 'hộp', 1000, 52000, 550, 2]
  };
  let so = 100;
  const nut = (id, ma, d) => { (rt.active_units_gieogieo[id] = rt.active_units_gieogieo[id] || {})[ma] = d; };
  const tem = (id, con, them) => {
    const [ten, dv, , goi] = NL[id], ma = 'NL' + (++so), mo = con != null, luc = now - 20 * H;
    const d = { itemId: id, itemName: ten, code: ma, status: mo ? 'open' : 'sealed', baseQty: goi, unitBase: mo ? con : goi, unit: dv, labelPrinted: true, receivedAt: iso(-24 * 6), storeId: 'gg01', ...(mo ? { openedAt: iso(-20) } : {}), ...them };
    ghi('stock_containers_gieogieo', ma, d);
    if (mo) nut(id, ma, { code: ma, unitBase: con, openedAt: d.openedAt ? Date.parse(d.openedAt) : luc, capacity: goi, unit: dv, han: d.expiresAt ? Date.parse(d.expiresAt) : 0 });
    return ma;
  };
  for (const [id, [ten, dv, quyCach, goi, gia, con, nguyen, them]] of Object.entries(NL)) {
    const han = them && them.openShelfLifeHours;
    ghi('inventory_items_gieogieo', id, { name: ten, unit: dv, trackingMode: 'unit', stockManaged: true, active: true, currentStock: con + goi * nguyen, costPerUnit: Math.round(gia / goi * 1000) / 1000,
      countUnitName: quyCach, packagingUnits: [{ name: quyCach, baseQty: goi }], ...(dv === 'ml' && !(them && them.densityGPerMl) ? { densityGPerMl: 1 } : {}), vesselIds: ['ca'], originalPackId: 'bao_bi', ...them });
    tem(id, con, han ? { openShelfLifeHours: han, expiresAt: iso(han - 20) } : {});
    for (let i = 0; i < nguyen; i++) tem(id, null, han ? { openShelfLifeHours: han } : {});
  }
  // Một hộp sữa mở từ hôm kia đã quá 48 giờ: mở ca phải hỏi «còn dùng được không».
  tem('suatuoi', 220, { openedAt: iso(-52), openShelfLifeHours: 48, expiresAt: iso(-4) });
  fs.inventory_items_gieogieo.suatuoi.currentStock += 220;
  for (const [id, ten, ton, gia] of [['ly_m', 'Ly nhựa size M', 850, 650], ['ly_l', 'Ly nhựa size L', 620, 780], ['ong_hut', 'Ống hút', 1500, 120]])
    ghi('inventory_items_gieogieo', id, { name: ten, unit: 'cái', isPackagingMaterial: true, trackingMode: 'none', stockManaged: true, active: true, currentStock: ton, costPerUnit: gia, packagingUnits: [], locationStock: { bar: 120 }, ...(id === 'ong_hut' ? {} : { shiftCountTiming: 'both' }) });
  for (const [id, ten] of [['ly_m', 'Ly nhựa size M'], ['ly_l', 'Ly nhựa size L']])
    ghi('refill_rules_gieogieo', 'dem_' + id, { itemId: id, itemName: ten, unit: 'cái', active: true, mustCount: true, countTiming: 'both', refillTiming: 'close', minBase: 50, targetBase: 150, sourceLocationId: 'store', destLocationId: 'bar', sourceLocationName: 'Kho tổng', destLocationName: 'Quầy pha' });

  // ── Bán thành phẩm: [mã, tên, đơn vị, một mẻ, phút, hạn, công thức, vật dụng, các bước] ──
  const ngay = { shelfLifeType: 'endOfDay' }, gio = h => ({ shelfLifeType: 'hours', shelfLifeHours: h });
  const CB = {
    cot_hong: ['CB01', 'Cốt hồng trà', 'ml', 2000, 15, ngay, { hongtra: 60, duong: 80 }, ['noi', 'ca'], 'Ủ 60 g trà với 2,1 lít nước sôi trong 12 phút.\nLọc bỏ bã.\nHoà tan đường rồi đong lượng cốt thu được.'],
    cot_olong: ['CB02', 'Cốt trà ô long', 'ml', 2000, 18, ngay, { olong: 60, duong: 60 }, ['noi', 'ca'], 'Ủ 60 g trà với 2,1 lít nước 90 độ trong 15 phút.\nLọc bỏ bã, hoà đường.'],
    cot_nhai: ['CB03', 'Cốt trà nhài', 'ml', 2000, 12, ngay, { nhai: 50, duong: 60 }, ['noi', 'ca'], 'Ủ 50 g trà với 2,1 lít nước 80 độ trong 8 phút.\nLọc bỏ bã, hoà đường.'],
    tcden: ['CB04', 'Trân châu đen', 'g', 1400, 40, ngay, { tckho: 700, duong: 150 }, ['khay', 'noi'], 'Đun sôi 4 lít nước, thả trân châu vào.\nNấu 25 phút, ủ 15 phút.\nVớt ra, trộn đường rồi cân trừ bì.'],
    tctrang: ['CB05', 'Trân châu trắng', 'g', 900, 15, gio(24), { tctkho: 600, duong: 60 }, ['khay'], 'Ngâm nước ấm 10 phút.\nVớt ráo, trộn đường.'],
    kemche: ['CB06', 'Kem cheese', 'g', 800, 10, gio(48), { whip: 500, suatuoi: 200, duong: 60 }, ['ca'], 'Đánh whipping với sữa tươi và đường tới khi sánh.\nCất tủ mát.'],
    thach: ['CB07', 'Thạch trái cây', 'g', 1500, 30, gio(72), { botthach: 20, duong: 150, siro_dao: 60 }, ['khay'], 'Hoà bột với 1,4 lít nước, đun sôi.\nThêm đường và siro, đổ khay, để nguội.'],
    pudding: ['CB08', 'Pudding trứng', 'g', 1000, 35, gio(48), { suatuoi: 600, whip: 200, duong: 90 }, ['khay'], 'Đun ấm sữa với đường.\nTrộn whipping, đổ khay và hấp 25 phút.']
  };
  // Lô đang có: [mã BTP, còn, kết thúc cách đây (giờ), hạn còn (giờ) | ngày cho loại cuối ngày]
  const LO = [['cot_hong', 1250, 3, NAY], ['cot_olong', 900, 3, NAY], ['cot_nhai', 1100, 3, NAY], ['tcden', 620, 3, NAY], ['tcden', 240, 22, QUA], ['tctrang', 450, 10, 14], ['kemche', 380, 20, 28], ['thach', 700, 30, 42], ['pudding', 260, 50, -2]];
  const tonCb = {};
  LO.forEach(([id, con, xong, han], i) => {
    const [, ten, dv, me] = CB[id], ma = 'LO' + (201 + i), theoNgay = typeof han === 'string', luc = now - xong * H;
    ghi('prep_batches_gieogieo', ma, { prepId: id, prepName: ten, status: 'active', qtyInitial: me, qtyRemaining: con, unitBase: con, batchCode: ma, unit: dv, finishedAt: new Date(luc).toISOString(), startedAt: new Date(luc - 30 * 60000).toISOString(), staff: 'Lan', storeId: 'gg01',
      ...(theoNgay ? { shelfLifeType: 'endOfDay', businessDate: han } : { shelfLifeType: 'hours', businessDate: khoa(xong > 10 ? 1 : 0), expiresAt: iso(han) }) });
    nut(id, ma, { code: ma, unitBase: con, openedAt: luc, capacity: me, unit: dv, chgBase: con, rev: 1, han: theoNgay ? han : now + han * H });
    tonCb[id] = (tonCb[id] || 0) + con;
  });
  for (const [id, [ma, ten, dv, me, phut, han, vao, bi, buoc]] of Object.entries(CB))
    ghi('prep_items_gieogieo', id, { code: ma, name: ten, unit: dv, batchYield: me, batchInputs: Object.entries(vao).map(([itemId, qty]) => ({ itemId, qty })), prepTimeMinutes: phut, ...han, vesselIds: bi,
      instructions: buoc.split('\n').map((b, i) => (i + 1) + '. ' + b).join('\n'), currentStock: tonCb[id] || 0, active: true,
      ...(id === 'tctrang' ? { untrackedPendingDelta: -50, substitutes: [{ kind: 'prep', id: 'tcden', ratio: 1 }] } : {}) });
  ghi('prep_vessels_gieogieo', 'khay', { name: 'Khay inox', variants: [{ id: 'nho', label: 'Nhỏ', tareG: 200 }, { id: 'lon', label: 'Lớn', tareG: 350 }] });
  ghi('prep_vessels_gieogieo', 'noi', { name: 'Nồi inox', variants: [{ id: 'nap', label: 'Có nắp', tareG: 780 }, { id: 'khong', label: 'Không nắp', tareG: 540 }] });
  ghi('prep_vessels_gieogieo', 'ca', { name: 'Ca đong', variants: [{ id: 'a', label: 'Mặc định', tareG: 310 }] });
  ghi('ingredient_original_packs_gieogieo', 'bao_bi', { name: 'Bao bì gốc', variants: [{ id: 'a', label: 'Gói / hộp / lon', tareG: 25 }] });
  ghi('ingredient_original_packs_gieogieo', 'chai_siro', { name: 'Chai siro', variants: [{ id: 'co', label: 'Có nắp', tareG: 420 }, { id: 'khong', label: 'Không nắp', tareG: 408 }] });

  // ── Món bán và công thức: c = bán thành phẩm, n = nguyên liệu; lượng size M, size L nhân 1,3 ──
  const MON = {
    ts: ['Trà sữa Gieo', 'Trà sữa', '#E23A5D', 30, 35, { c: { cot_hong: 120, tcden: 40 }, n: { botsua: 30, duong: 10 } }],
    cpm: ['Cà phê muối', 'Cà phê', '#8b5a3c', 29, 34, { c: { kemche: 35 }, n: { caphe: 22, suadac: 25 } }],
    tdc: ['Trà đào cam sả', 'Trà trái cây', '#f08a24', 32, 37, { c: { cot_hong: 130 }, n: { siro_dao: 30 } }],
    mt: ['Matcha latte', 'Trà sữa', '#5c9a3a', 35, 40, { n: { matcha: 4, suatuoi: 150, duong: 12 } }],
    km: ['Trà sữa khoai môn', 'Trà sữa', '#7554AF', 33, 38, { c: { cot_olong: 80 }, n: { botkhoai: 30, botsua: 20 } }],
    bx: ['Bạc xỉu', 'Cà phê', '#c2410c', 29, 34, { n: { caphe: 15, suadac: 30, suatuoi: 100 } }],
    scd: ['Sữa chua trái cây', 'Đá xay', '#be185d', 35, 40, { n: { suachua: 120, siro_viet: 20 } }, { n: 2, ids: ['tp_tcden', 'tp_thach', 'tp_tctrang'] }],
    txn: ['Trà xanh nhài', 'Trà trái cây', '#0f766e', 25, 30, { c: { cot_nhai: 180 }, n: { duong: 10 } }],
    cps: ['Cà phê sữa', 'Cà phê', '#a16207', 25, 30, { n: { caphe: 22, suadac: 30 } }],
    tsol: ['Trà sữa ô long', 'Trà sữa', '#9333ea', 32, 37, { c: { cot_olong: 130 }, n: { botsua: 30, duong: 8 } }, { n: 1, ids: ['tp_tcden', 'tp_tctrang', 'tp_pudding'] }],
    tvh: ['Trà vải hoa hồng', 'Trà trái cây', '#dc2626', 32, 37, { c: { cot_nhai: 130 }, n: { siro_vai: 30 } }],
    sdv: ['Soda việt quất', 'Đá xay', '#0891b2', 29, 34, { n: { siro_viet: 35 } }],
    tcd: ['Trà chanh dây', 'Trà trái cây', '#65a30d', 25, 30, { c: { cot_nhai: 120 }, n: { chanhday: 30, duong: 15 } }],
    cc: ['Cacao sữa', 'Cà phê', '#78350f', 29, 34, { n: { cacao: 18, suatuoi: 120, suadac: 20 } }]
  };
  rt.menu_togo_gieogieo = {}; rt.toppings_gieogieo = {};
  for (const [id, [name, type, color, m, l, ct, pick]] of Object.entries(MON)) {
    rt.menu_togo_gieogieo[id] = { name, type, color, priceM: m * 1000, priceL: l * 1000, ...(pick ? { pickTopping: { n: pick.n, toppingIds: pick.ids } } : {}) };
    const dong = (k, ly) => [...Object.entries(ct.c || {}).map(([prepId, q]) => ({ refType: 'prep', prepId, qty: Math.round(q * k) })), ...Object.entries(ct.n || {}).map(([itemId, q]) => ({ itemId, qty: Math.round(q * k * 10) / 10 })), { itemId: ly, qty: 1 }, { itemId: 'ong_hut', qty: 1 }];
    ghi('recipes_gieogieo', 'togo:' + id, { sizes: { M: dong(1, 'ly_m'), L: dong(1.3, 'ly_l') } });
  }
  for (const [id, ten, gia, cb, q] of [['tp_tcden', 'Trân châu đen', 5000, 'tcden', 40], ['tp_tctrang', 'Trân châu trắng', 5000, 'tctrang', 40], ['tp_kem', 'Kem cheese', 8000, 'kemche', 35], ['tp_thach', 'Thạch trái cây', 5000, 'thach', 50], ['tp_pudding', 'Pudding trứng', 7000, 'pudding', 50]]) {
    rt.toppings_gieogieo[id] = { name: ten, price: gia, priceTogo: gia };
    ghi('topping_recipes_gieogieo', id, { batchInputs: [{ refType: 'prep', prepId: cb, qty: q * 10 }], batchYield: 10, yieldMode: 'servings' });
  }
  rt.togoSettings_gieogieo = { gift: { enabled: true, buyQty: 5, freeQty: 1 }, giftMenu: { capByCheapest: true, maxPrice: 0 }, freeTopping: { enabled: true, itemIds: ['ts', 'km', 'mt'], toppingIds: ['tp_thach', 'tp_tcden', 'tp_tctrang'] } };

  rt.printer_layout_gieogieo = { billPrinterMac: 'AA:BB:CC:00:00:01', temPrinterMac: 'AA:BB:CC:00:00:02', temEnabled: true };

  // ── Người, khách, việc phải làm ──
  for (const [id, ten, pin, luong] of [['nv1', 'Lan', '1111', 25000], ['nv2', 'Minh', '2222', 25000], ['nv3', 'Hà', '3333', 23000]])
    ghi('employees_gieogieo', id, { fullName: ten, pin, active: true, payType: 'hourly', hourlyRate: luong, roles: ['barista'] });
  for (const [phone, name, tem_, free] of [['0911111111', 'Minh Anh', 5, 0], ['0922222222', 'Bảo Ngọc', 2, 0], ['0933333333', 'Thu Trang', 1, 1]])
    ghi('customers', phone, { phone, name, nickname: name, total_points: 300, stamp_count: tem_, stamps_today: 0, last_stamp_date: '', free_drink_available: free });
  [['open', 'Lau quầy và bàn pha'], ['open', 'Bật máy, kiểm nước đá'], ['open', 'Rửa tay, đeo tạp dề'], ['close', 'Đổ rác, lau sàn'], ['close', 'Rửa dụng cụ, úp khô'], ['close', 'Tắt điện, khoá tủ']]
    .forEach(([phase, label], i) => ghi('shift_checklists_gieogieo', 'v' + i, { phase, label, blocking: i % 3 !== 2, order: i, active: true }));
  [['Hết hạn'], ['Rơi vỡ'], ['Pha sai'], ['Hỏng, đổi mùi']].forEach(([label], i) => ghi('waste_reasons_gieogieo', 'l' + i, { label, active: true }));
  ghi('purchase_orders_gieogieo', 'DH01', { supplier: 'Nhà cung cấp mẫu', status: 'pending', createdAt: iso(-20), lines: [
    { itemId: 'suatuoi', name: 'Sữa tươi', unit: 'ml', qtyExpectedBase: 6000, receivedGoodBase: 0 }, { itemId: 'botsua', name: 'Bột sữa', unit: 'g', qtyExpectedBase: 2000, receivedGoodBase: 0 }] });
  ghi('stores_gieogieo', 'gg01', { code: 'GIEO01', name: 'Quán mẫu', address: 'Dữ liệu mẫu', active: true });

  // ── Hôm qua đã đóng ngày; 28 ngày bán để «Nên nấu» và chỉ tiêu có số ──
  ghi('finance_gieogieo', 'current', { cashToleranceAmount: 5000 });
  ghi('daily_closings_gieogieo', QUA, { businessDate: QUA, status: 'closed', retainedAmount: 500000, staff: 'Minh' });
  ghi('handover_counts_gieogieo', QUA + '_close', { businessDate: QUA, phase: 'close', staff: 'Minh', staffEmployeeId: 'nv2', lines: [{ itemId: 'ly_m', locationId: 'bar', countedQty: 120 }, { itemId: 'ly_l', locationId: 'bar', countedQty: 120 }] });
  const NHIP = { 8: .5, 9: .9, 10: 1.1, 11: 1.2, 12: 1, 13: .8, 14: 1.3, 15: 1.5, 16: 1.3, 17: 1, 18: .9, 19: 1.2, 20: 1, 21: .5 };
  const TB = { cot_hong: 420, cot_olong: 230, cot_nhai: 260, tcden: 170, tctrang: 40, kemche: 60, thach: 70, pudding: 35 };
  const doanhThu = {};
  for (let n = 1; n <= 28; n++) {
    const d = khoa(n), thu = new Date(d + 'T12:00:00Z').getUTCDay(), he = (thu === 0 || thu === 6 ? 1.35 : 1) * (1 + ((n * 7) % 5 - 2) * .04);
    ghi('ledger_day_summaries_gieogieo', 'ban_' + d, { v: 1, kind: 'ban', date: d, nl: {}, approx: false, btp: Object.fromEntries(Object.entries(TB).map(([id, q]) => [id, Object.fromEntries(Object.entries(NHIP).map(([h, k]) => [h, Math.round(q * k * he)]))])) });
    const bills = Math.round(70 * he); (doanhThu[d.slice(0, 7)] = doanhThu[d.slice(0, 7)] || {})[d] = { revenue: bills * 48000, bills, at: iso(0) };
  }
  for (const [ym, days] of Object.entries(doanhThu)) ghi('staff_target_days_gieogieo', ym, { days });
  ghi('staff_target_config_gieogieo', khoa(40).slice(0, 7), { mode: 'weekday', weekday: { 0: 4500000, 1: 3300000, 2: 3300000, 3: 3300000, 4: 3300000, 5: 3600000, 6: 4500000 } });
  return { rt, fs };
};
