// Phần dữ liệu mẫu thêm cho màn Quản lý: 14 ngày đã qua (bill, mẻ nấu, sổ kho, phiếu nhận) và vài việc cần xử lý.
// Nối vào MAU_DU_LIEU của du_lieu.js — quầy và Quản lý cùng một bộ. Mọi số đều bịa.
(function () {
  'use strict';
  const goc = window.MAU_DU_LIEU;
  window.MAU_DU_LIEU = function () {
    const d = goc(), { fs, rt } = d, H = 3600000, now = Date.now(), p2 = n => String(n).padStart(2, '0'), tron = n => Math.round(n * 100) / 100;
    const ghi = (bang, id, x) => { (fs[bang] = fs[bang] || {})[id] = x; };
    const khoa = lui => new Date(now + 7 * H - lui * 24 * H).toISOString().slice(0, 10);
    const luc = (lui, h, m) => new Date(khoa(lui) + 'T' + p2(h) + ':' + p2(m || 0) + ':00+07:00').getTime(), iso = t => new Date(t).toISOString();
    const NL = fs.inventory_items_gieogieo, BTP = fs.prep_items_gieogieo, MENU = rt.menu_togo_gieogieo, NV = ['Lan', 'Minh', 'Hà'], NGAY = 14;

    // ── Danh mục: ngưỡng tồn, giá vốn mẻ, bao bì ──
    fs.stores_gieogieo.gg01.catalogReady = true;
    for (const [id, min] of Object.entries({ suatuoi: 8000, botsua: 3000, caphe: 1000, suadac: 2500, matcha: 200, duong: 3000, tckho: 2000, whip: 2000, ly_m: 500, ly_l: 400, ong_hut: 1000 })) NL[id].minStock = min;
    for (const [id, ten, ton, gia] of [['nap_ly', 'Nắp ly', 1400, 180], ['tui_don', 'Túi 1 ly', 620, 350], ['tui_doi', 'Túi 2 ly', 380, 520], ['khay_bon', 'Khay 4 ly', 90, 1300]])
      ghi('inventory_items_gieogieo', id, { name: ten, unit: 'cái', isPackagingMaterial: true, trackingMode: 'none', stockManaged: true, active: true, currentStock: ton, costPerUnit: gia, minStock: id === 'khay_bon' ? 100 : 200, packagingUnits: [] });
    for (const p of Object.values(BTP)) p.costPerUnit = tron(p.batchInputs.reduce((t, x) => t + x.qty * (NL[x.itemId] || {}).costPerUnit, 0) / p.batchYield);
    for (const s of ['M', 'L']) ghi('packaging_presets_gieogieo', s, { label: s, items: [{ itemId: 'nap_ly', qty: 1 }], costPerUnit: 180 });
    const tui = (id, qty = 1) => ({ chung: [{ itemId: id, qty }], rieng: [{ itemId: id, qty }] });
    ghi('packaging_bagging_table_gieogieo', 'current', { maxCups: 4, rows: { 1: tui('tui_don'), 2: tui('tui_doi'), 3: { chung: [{ itemId: 'tui_doi', qty: 1 }, { itemId: 'tui_don', qty: 1 }], rieng: [{ itemId: 'tui_doi', qty: 1 }, { itemId: 'tui_don', qty: 1 }] }, 4: tui('khay_bon') } });

    // ── Mẻ nấu và sổ kho từng ngày ──
    const me = {};                                       // «ngày|món» → mã lô
    let so = 100, soDong = 0;
    const dongSo = (bang, lui, t, x) => ghi(bang, 'M' + p2(++soDong), { businessDate: khoa(lui), createdAt: iso(t), storeId: 'gg01', ...x });
    for (let n = NGAY; n >= 1; n--) Object.entries(BTP).forEach(([id, p], i) => {
      if (i > 3 && n % 3 !== i % 3) return;              // cốt trà và trân châu nấu mỗi ngày; món để lâu ba ngày một mẻ
      const ma = 'LO' + (++so), t0 = luc(n, 7, 10 + i * 6), t1 = t0 + p.prepTimeMinutes * 60000, lech = ((n * 5 + i * 3) % 7 - 3), ra = Math.round(p.batchYield * (1 + lech / 100)), ai = NV[(n + i) % 3];
      const bo = n > 1 && (n + i) % 4 === 0 ? Math.round(ra * .04 / 10) * 10 : 0, von = p.batchInputs.reduce((t, x) => t + x.qty * NL[x.itemId].costPerUnit, 0);
      me[n + '|' + id] = ma;
      ghi('prep_batches_gieogieo', ma, { prepId: id, prepName: p.name, status: 'used_up', qtyInitial: ra, qtyRemaining: 0, unitBase: 0, batchCode: ma, unit: p.unit, declaredYieldTotal: p.batchYield, yieldVariancePct: lech, totalInputCost: Math.round(von),
        startedAt: iso(t0), finishedAt: iso(t1), startedBy: ai, finishedBy: ai, staff: ai, usedUpAt: iso(luc(n, 21, 20)), businessDate: khoa(n), shelfLifeType: p.shelfLifeType, storeId: 'gg01' });
      p.batchInputs.forEach(x => dongSo('stock_transactions_gieogieo', n, t0, { type: 'CONSUMPTION', itemId: x.itemId, itemName: NL[x.itemId].name, unit: NL[x.itemId].unit, qty: -x.qty, staff: ai, note: 'Nấu ' + p.name + ' ' + ma, referenceId: ma }));
      dongSo('prep_transactions_gieogieo', n, t1, { type: 'PRODUCTION', prepId: id, prepName: p.name, unit: p.unit, qty: ra, staff: ai, batchId: ma });
      if (bo) dongSo('prep_transactions_gieogieo', n, luc(n, 21, 15), { type: 'WASTE', prepId: id, prepName: p.name, unit: p.unit, qty: -bo, staff: ai, note: 'Hết ngày, bỏ phần dư', batchId: ma });
    });
    // Mẻ hôm nay ra hụt: hiện ở Cần xử lý ▸ Lệch theo lô.
    Object.assign(fs.prep_batches_gieogieo.LO204, { declaredYieldTotal: 1400, qtyInitial: 1290, yieldVariancePct: -7.9, totalInputCost: Math.round(BTP.tcden.costPerUnit * 1400), startedBy: 'Lan', finishedBy: 'Lan' });
    for (const [n, id, sl, ly] of [[2, 'suatuoi', 180, 'Rơi vỡ'], [4, 'botsua', 40, 'Pha sai'], [6, 'siro_dao', 60, 'Hỏng, đổi mùi'], [9, 'suatuoi', 220, 'Hết hạn']])
      dongSo('stock_transactions_gieogieo', n, luc(n, 16, 30), { type: 'WASTE', itemId: id, itemName: NL[id].name, unit: NL[id].unit, qty: -sl, totalCost: Math.round(sl * NL[id].costPerUnit), staff: NV[n % 3], note: ly });

    // ── Bill 14 ngày: 12 bill một ngày, trừ đúng công thức vào gói / lô của ngày đó ──
    const temNgay = {};
    const tem = (n, id) => {                             // gói đang mở cho hai ngày gần nhất, trước đó là gói đã hết
      if (n <= 2) return Object.keys(rt.active_units_gieogieo[id])[0];
      const k = id + (n > 8 ? 'a' : 'b');
      if (!temNgay[k]) { const ma = temNgay[k] = 'NL' + (++so), i = NL[id], c = n > 8 ? 9 : 3;
        ghi('stock_containers_gieogieo', ma, { itemId: id, itemName: i.name, code: ma, status: 'finished', baseQty: i.packagingUnits[0].baseQty, unitBase: 0, unit: i.unit, labelPrinted: true, receivedAt: iso(luc(c + 9, 10)), openedAt: iso(luc(c + 5, 8)), openedBy: 'Lan', finishedAt: iso(luc(c, 15, so % 60)), finishedBy: 'Minh', storeId: 'gg01' }); }
      return temNgay[k];
    };
    const lo = (n, id) => { for (let k = n; k <= n + 3; k++) if (me[k + '|' + id]) return me[k + '|' + id]; return Object.keys(rt.active_units_gieogieo[id])[0]; };
    const mon = Object.keys(MENU), dh = rt.orders_gieogieo = {};
    for (let n = NGAY; n >= 1; n--) for (let i = 0; i < 12; i++) {
      const t = luc(n, 8 + i, (i * 17 + n * 7) % 60), k = khoa(n), [y, m, dd] = k.split('-'), hat = n * 31 + i * 7, tru = { nl: {}, btp: {} }, thieu = {};
      const chon = [mon[hat % mon.length], ...(i % 3 === 0 ? [mon[(hat * 3 + 1) % mon.length]] : [])];
      const items = chon.map((id, j) => ({ itemId: id, name: MENU[id].name, size: (hat + j) % 3 ? 'M' : 'L', qty: i === 7 && !j ? 2 : 1, ice: 'chung', toppings: [] })).map(c => ({ ...c, price: MENU[c.itemId]['price' + c.size] }));
      const cong = (g, id, ma, q) => { const o = tru[g][id] = tru[g][id] || {}; o[ma] = tron((o[ma] || 0) + q); };
      const le = (id, q) => { thieu[id] = (thieu[id] || 0) + q; };       // món không dán tem: lõi bán ghi ở «thieu»
      items.forEach(c => { fs.recipes_gieogieo['togo:' + c.itemId].sizes[c.size].forEach(r => r.prepId ? cong('btp', r.prepId, lo(n, r.prepId), r.qty * c.qty) : NL[r.itemId].trackingMode === 'unit' ? cong('nl', r.itemId, tem(n, r.itemId), r.qty * c.qty) : le(r.itemId, r.qty * c.qty)); le('nap_ly', c.qty); });
      const tong = items.reduce((s, c) => s + c.price * c.qty, 0), ma = 'mau' + p2(i + 1), huy = n === 3 && i === 5;
      (((dh[y] = dh[y] || {})[m] = dh[y][m] || {})[dd] = dh[y][m][dd] || {})[ma] = { gui: ma, luc: t, ngay: k, trangThai: huy ? 'huy' : 'xong', tong, truKho: tru, thieu: { nl: thieu }, staff: NV[(n + (i > 6)) % 3],
        time: p2(8 + i) + ':' + p2((i * 17 + n * 7) % 60), date: dd + '/' + m + '/' + y, items: items.map(c => c.name + '(' + c.size + ')x' + c.qty).join(', '), itemsArray: items, total: tong, method: i % 2 ? 'CHUYỂN KHOẢN' : 'TIỀN MẶT',
        phone: '', customerName: '', billCode: '#' + p2(i + 1) + '-' + dd + '.' + m + '.' + y.slice(2), isToGo: true, isAppSale: false, createdAt: iso(t), ...(i % 2 ? { bankOrderId: 'MAU' + n + i, bankConfirmMethod: 'auto' } : { cashGiven: tong, cashChange: 0 }) };
    }

    // ── Mua hàng: một đơn đang chờ (du_lieu.js), một đơn về thiếu, hai đơn xong ──
    const dong = (id, dat, nhan) => { const i = NL[id], q = i.packagingUnits[0], f = q.baseQty, gia = Math.round(i.costPerUnit * f); return { itemId: id, name: i.name, unit: i.unit, orderUnitName: q.name, orderUnitFactor: f, qtyExpectedOrder: dat, qtyExpectedBase: dat * f, unitPriceOrder: gia, unitPriceBase: i.costPerUnit, receivedGoodBase: nhan * f, receivedDamagedBase: 0 }; };
    fs.purchase_orders_gieogieo.DH01 = { ...fs.purchase_orders_gieogieo.DH01, storeId: 'gg01', lines: [dong('suatuoi', 6, 0), dong('botsua', 2, 0)] };
    for (const [id, n, ncc, tt, ds, tra] of [['DH02', 3, 'Trà và siro mẫu', 'partial', [['hongtra', 4, 2], ['siro_dao', 3, 3]], 535000], ['DH03', 7, 'Nhà cung cấp mẫu', 'received', [['suatuoi', 12, 12], ['suadac', 4, 4], ['whip', 3, 3]], 984000], ['DH04', 12, 'Trà và siro mẫu', 'received', [['olong', 3, 3], ['matcha', 4, 4]], 0]]) {
      const lines = ds.map(x => dong(...x)), t = luc(n, 10, 20);
      ghi('purchase_orders_gieogieo', id, { storeId: 'gg01', supplier: ncc, status: tt, createdAt: iso(luc(n + 1, 15)), lines });
      ghi('receiving_records_gieogieo', 'PN' + id.slice(2), { poId: id, supplier: ncc, staff: 'Lan', receivedBy: 'Lan', createdAt: iso(t), businessDate: khoa(n), storeId: 'gg01', lines: lines.map(l => ({ itemId: l.itemId, name: l.name, unit: l.unit, qtyGoodBase: l.receivedGoodBase, receivedGoodBase: l.receivedGoodBase, orderUnitName: l.orderUnitName, orderUnitFactor: l.orderUnitFactor })) });
      lines.forEach(l => dongSo('stock_transactions_gieogieo', n, t, { type: 'RECEIVING', itemId: l.itemId, itemName: l.name, unit: l.unit, qty: l.receivedGoodBase, staff: 'Lan', referenceId: 'PN' + id.slice(2) }));
      if (tra) ghi('expenses_gieogieo', 'po_pay_' + id, { source: 'po_payment', accountingTreatment: 'inventory_purchase', purchaseOrderId: id, amount: tra, status: 'approved', date: khoa(n), businessDate: khoa(n), createdAt: iso(t) });
    }

    // ── Cần xử lý: phiếu kiểm chờ duyệt, báo mất tem, lệch tem, vụ lệch, việc chưa ai nhận, đề xuất định mức ──
    const kin = Object.entries(fs.stock_containers_gieogieo).filter(([, c]) => c.itemId === 'suadac' && c.status === 'sealed')[0][0], hom = khoa(0), truoc = h => iso(now - h * H);
    const kiem = (id, tt, t, ai, ds) => ghi('stock_counts_gieogieo', id, { createdAt: t, businessDate: new Date(Date.parse(t) + 7 * H).toISOString().slice(0, 10), countedBy: ai, status: tt, storeId: 'gg01', items: ds.map(([x, dem]) => ({ itemId: x, itemName: NL[x].name, unit: NL[x].unit, countMode: 'qty', expectedBase: NL[x].currentStock, countedBase: dem, varianceBase: dem - NL[x].currentStock })) });
    kiem('KK2', 'pending_review', truoc(5), 'Hà', [['ong_hut', 1460], ['nap_ly', 1400], ['tui_don', 611]]);
    kiem('KK1', 'approved', iso(luc(6, 21, 10)), 'Minh', [['ong_hut', 1500], ['tui_doi', 380]]);
    ghi('stock_lost_reports_gieogieo', 'MAT1', { itemId: 'suadac', itemName: 'Sữa đặc', code: kin, containerId: kin, status: 'pending_review', reportedBy: 'Minh', createdAt: truoc(4) });
    ghi('stock_anomalies_gieogieo', 'LT1', { itemId: 'duong', itemName: 'Đường cát', unit: 'g', qty: -120, kind: 'no_open_tem', note: 'Bán lúc chưa mở gói mới', status: 'open', absorbedQty: 0, businessDate: khoa(1), createdAt: truoc(20) });
    ghi('duty_cases_gieogieo', 'VU1', { type: 'btp', prepId: 'tcden', prepName: 'Trân châu đen', unit: 'g', variance: -210, value: 17000, status: 'contested', businessDate: khoa(1), createdAt: truoc(14), usageEvents: 46, usageTotal: 2100, countedBy: { name: 'Hà' },
      contest: { by: 'Lan', reason: 'Lúc đó đang giao hàng, không đứng quầy', previousStatus: 'auto' }, allocations: [{ employeeId: 'nv1', employeeName: 'Lan', share: 1, qty: -210, value: 17000, basis: ['chia_theo_so_ban'], confidence: 'medium' }], pool: [], history: [], revision: 0 });
    ghi('duty_digests_gieogieo/_automation/cases', 'VC1', { group: 'working', visible: true, assigneeMissing: true, title: 'Pudding trứng quá hạn', reason: 'Lô LO209 hết hạn, chưa ai trong ca nhận kiểm.' });
    ghi('recipe_suggestions_gieogieo', 'DM1', { scope: 'recipe', targetKey: 'togo:cpm', size: 'M', idx: fs.recipes_gieogieo['togo:cpm'].sizes.M.findIndex(r => r.itemId === 'suadac'), nhan: 'Cà phê muối M', itemId: 'suadac', tenNguyenLieu: 'Sữa đặc', donVi: 'g', giaTriGoc: 25, giaTriDeXuat: 27.5, soKy: 3, trangThai: 'de_xuat', taoLuc: truoc(9) });

    // ── Nhật ký, sổ quầy ──
    [['update', 'purchase_order', 'DH02', 70], ['update', 'recipe', 'togo:cpm', 52], ['approve', 'stock_count', 'KK1', 130], ['update', 'inventory_item', 'suatuoi', 8]].forEach(([action, entity, entityId, h], i) => ghi('audit_logs_gieogieo', 'NK' + i, { action, entity, entityId, details: {}, storeId: 'gg01', createdAt: truoc(h) }));
    [['Lan', 'Đổi tiền lẻ', '', 1], ['Hà', 'Khác', 'Trả tiền đá viên', 2]].forEach(([employeeName, reason, note, h], i) => ghi('cash_drawer_logs_gieogieo', 'KE' + i, { businessDate: hom, createdAt: iso(Math.max(luc(0, 0, 5 + i), now - h * H)), employeeName, reason, note }));
    [3, 6].forEach((ph, i) => ghi('label_reprints_gieogieo', 'IN' + i, { businessDate: hom, billCode: '#04-' + hom.slice(8), kind: 'tem', scope: 'unit', detail: 'Trà sữa Gieo 1/2', minutesSinceBill: ph, staffOnShift: ['Lan'], at: iso(Math.max(luc(0, 0, 10 + i), now - (60 - ph) * 60000)) }));
    return d;
  };
})();
