// Vỏ POS (v33; VO=v34 để thử bản mới) + lớp nối + engine3 trên Firebase giả lập. Đọc lại máy chủ sau mỗi thao tác.
// Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../noi_kho/e2e_noi_kho.js"
process.env.TZ = 'Asia/Ho_Chi_Minh';   // quán ở giờ Việt Nam; trình duyệt chạy giờ UTC làm lệch ngày sau nửa đêm
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../..');
const SDK = process.env.FIREBASE_SDK || path.join(ROOT, 'node_modules/firebase');
const RT = 9123, FS = 8188, NS = 'demo-gieo-default-rtdb';
const ngu = ms => new Promise(r => setTimeout(r, ms));
const rest = async (method, p, body) => {
  const r = await fetch(`http://127.0.0.1:${RT}/${p}.json?ns=${NS}`, { method, headers: { Authorization: 'Bearer owner' }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
  if (!r.ok) throw new Error(method + ' ' + p + ' ' + r.status + ' ' + await r.text());
  return r.json();
};
let dat = 0, loi = 0;
const kiem = (ten, dung, ct) => { dung ? dat++ : loi++; console.log((dung ? 'ĐẠT ' : 'HỎNG') + ' ' + ten + (dung ? '' : ' — ' + JSON.stringify(ct))); };

const web = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', f.endsWith('.html') ? 'text/html; charset=utf-8' : 'text/javascript; charset=utf-8');
  r.end(fs.readFileSync(f));
});

const MENU_THU = {
  ts: { name: 'Trà sữa Gieo', priceM: 30000, priceL: 35000, type: 'Trà sữa', color: '#E23A5D' },
  mt: { name: 'Matcha latte', priceM: 35000, priceL: 40000, type: 'Trà sữa', color: '#5c9a3a', pickTopping: { n: 1, toppingIds: ['tcd', 'thach'] } },
  txn: { name: 'Trà xanh nhài', priceM: 25000, priceL: 30000, type: 'Trà trái cây', color: '#0f766e' },
  chai: { name: 'Trà chai', priceL: 45000, type: 'Chai', color: '#1f8ea8' }
};
const KM_THU = { gift: { enabled: true, buyQty: 5, freeQty: 1 }, giftMenu: { capByCheapest: true, maxPrice: 0 }, freeTopping: { enabled: true, itemIds: ['ts'], toppingIds: ['thach'] } };
const DU_LIEU = () => {
  const nl = (name, unit, them) => ({ name, unit, trackingMode: 'unit', stockManaged: true, active: true, currentStock: 0, costPerUnit: 1, packagingUnits: [], ...them });
  const tem = (itemId, code, status, base) => ({ itemId, itemName: itemId, code, status, baseQty: base, unitBase: base, unit: 'g', labelPrinted: true, receivedAt: '2026-12-20T00:00:00Z', openShelfLifeHours: 24 });
  return {
    'waste_reasons_gieogieo': { r1: { label: 'Rơi vỡ', active: true }, r2: { label: 'Lý do cũ', active: false } },
    'inventory_items_gieogieo': {
      tea: nl('Trà', 'g', { currentStock: 1300, countUnitName: 'gói', packagingUnits: [{ name: 'gói', baseQty: 1000 }] }),
      milk: nl('Sữa', 'ml', { currentStock: 2000, countUnitName: 'hộp', packagingUnits: [{ name: 'hộp', baseQty: 1000 }] }),
      sugar: nl('Đường viên', 'cái', { trackingMode: 'none', currentStock: 5000 }),
      cups: nl('Ly', 'cái', { trackingMode: 'none', currentStock: 100 })
    },
    'prep_items_gieogieo': { pearl: { name: 'Trân châu', unit: 'g', currentStock: 2000, active: true },
      cot: { code: 'CB01', name: 'Cốt trà', unit: 'ml', batchYield: 1000, batchInputs: [{ itemId: 'sugar', qty: 100 }], prepTimeMinutes: 1, shelfLifeHours: 24, currentStock: 0, active: true } },
    'refill_rules_gieogieo': { r1: { itemId: 'sugar', itemName: 'Đường viên', unit: 'cái', active: true, minBase: 100, targetBase: 500, sourceLocationId: 'store', destLocationId: 'bar', sourceLocationName: 'Kho tổng', destLocationName: 'Quầy pha' } },
    'purchase_orders_gieogieo': { NH1: { supplier: 'Nhà cung cấp thử', status: 'pending', createdAt: '2026-12-22T00:00:00Z',
      lines: [{ itemId: 'milk', name: 'Sữa', unit: 'ml', qtyExpectedBase: 2000, receivedGoodBase: 0 }] } },
    'employees_gieogieo': { e1: { fullName: 'Lan Thử', pin: '1111', active: true } },
    'employee_shifts_gieogieo': { s1: { employeeId: 'e1', employeeName: 'Lan Thử', businessDate: new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10), checkedInAt: new Date().toISOString(), checkedOutAt: null } },
    'customers': { '0911111111': { phone: '0911111111', name: 'Khách Thử', nickname: 'Khách Thử', total_points: 7, stamp_count: 5, stamps_today: 0, last_stamp_date: '', free_drink_available: 0 } },
    'prep_batches_gieogieo': { lo1: { prepId: 'pearl', status: 'active', qtyInitial: 2000, qtyRemaining: 2000, unitBase: 2000, batchCode: 'LO1', finishedAt: '2026-12-22T01:00:00Z', expiresAt: '2027-01-01T00:00:00Z', unit: 'g' } },
    'recipes_gieogieo': { 'togo:ts': { sizes: {
      M: [{ itemId: 'tea', qty: 10 }, { refType: 'prep', prepId: 'pearl', qty: 20 }, { itemId: 'cups', qty: 1 }],
      L: [{ itemId: 'tea', qty: 15 }, { itemId: 'cups', qty: 1 }] } } },
    'topping_recipes_gieogieo': { tcd: { batchInputs: [{ refType: 'prep', prepId: 'pearl', qty: 300 }], batchYield: 10, yieldMode: 'servings' } },
    'stock_containers_gieogieo': { A: { ...tem('tea', 'STA', 'open', 1000), unitBase: 300, openedAt: '2026-12-21T01:00:00Z' }, B: tem('tea', 'STB', 'sealed', 1000),
      D: { ...tem('milk', 'STD', 'sealed', 1000), unit: 'ml' }, E: { ...tem('milk', 'STE', 'sealed', 1000), unit: 'ml' } }
  };
};

(async () => {
  await new Promise(r => web.listen(0, '127.0.0.1', r));
  const WEB = 'http://127.0.0.1:' + web.address().port + '/Posgieo%202.0/chay_thu/thu_posgieo_moi_' + (process.env.VO || 'v35') + '.html';
  await rest('PUT', '.settings/rules', fs.readFileSync(path.join(ROOT, 'tools/loi_ghi/rules_thu.json'), 'utf8'));
  await rest('DELETE', 'orders_gieogieo'); await rest('DELETE', 'active_units_gieogieo'); await rest('DELETE', 'rev_marks_gieogieo');
  await fetch(`http://127.0.0.1:${FS}/emulator/v1/projects/demo-gieo/databases/(default)/documents`, { method: 'DELETE' });
  await rest('PUT', 'menu_togo_gieogieo', MENU_THU);
  await rest('PUT', 'toppings_gieogieo', { tcd: { name: 'Trân châu đen', price: 5000, priceTogo: 5000 }, thach: { name: 'Thạch', price: 5000, priceTogo: 5000 } });
  await rest('PUT', 'togoSettings_gieogieo', KM_THU);
  await rest('PUT', 'active_units_gieogieo', {
    tea: { A: { code: 'STA', unitBase: 300, openedAt: '2026-12-21T01:00:00Z', capacity: 1000, unit: 'g' } },
    pearl: { lo1: { code: 'LO1', unitBase: 2000, openedAt: '2026-12-22T01:00:00Z', capacity: 2000, unit: 'g', chgBase: 2000, rev: 1 } }
  });

  const br = await chromium.launch();
  const trang = async () => {
    const c = await br.newContext({ viewport: { width: 420, height: 860 } });
    await c.route('**/*', route => {
      const u = route.request().url();
      if (u.startsWith('https://www.gstatic.com/firebasejs/')) return route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(SDK, u.split('/').pop())) });
      if (u.startsWith('http://127.0.0.1') || u.startsWith('ws://127.0.0.1') || u.startsWith('data:') || u.startsWith('about:')) return route.continue();
      return route.abort();
    });
    await c.addInitScript(() => { if (!localStorage.getItem('gieo_store_v1') && !localStorage.getItem('thu_chua_gan')) localStorage.setItem('gieo_store_v1', JSON.stringify({ storeId: 'gg01', code: 'GG0001', name: 'Gieo Gieo 01' })); });
  const p = await c.newPage();
    p.on('pageerror', e => { console.log('pageerror', String(e.stack || e.message).split('\n').slice(0, 4).join(' | ')); loi++; });
    return p;
  };

  // Nạp dữ liệu Firestore bằng chính SDK trong trang.
  const p = await trang();
  await p.goto(WEB + '?kho=emu&rt=' + RT + '&fs=' + FS);
  await p.waitForFunction(() => window.NoiKho);
  await p.evaluate(() => NoiKho.sanSang.then(() => true));
  await p.evaluate(async du => { for (const [c, docs] of Object.entries(du)) for (const [id, d] of Object.entries(docs)) await NoiKho.st.collection(c).doc(id).set(d); }, DU_LIEU());
  await p.goto(WEB + '?kho=emu&rt=' + RT + '&fs=' + FS);     // nạp lại để màn Ca đọc nhân viên vừa gieo
  await p.waitForFunction(() => window.NoiKho && NoiKho.caSanSang && NoiKho.menuSanSang, null, { timeout: 30000 });
  await p.evaluate(() => { CA.tt = 'mo'; CA.buoc = 5; VIEC.dau = []; if (!CIN.length) CIN.push({ ten: 'Lan Thử', vao: Date.now() }); });   // bán cần ca đang mở, có người check-in
  await p.waitForFunction(() => NoiKho.du.recipes['togo:ts']);
  kiem('nối được kho giả lập, đọc được định mức và mã', true);

  const doc = (c, id) => p.evaluate(async ([c, id]) => (await NoiKho.st.collection(c).doc(id).get()).data(), [c, id]);
  const kho = async k => (await rest('GET', 'active_units_gieogieo/' + k)) || {};
  const bills = async () => { const y = (await rest('GET', 'orders_gieogieo')) || {}; return Object.values(y).flatMap(Object.values).flatMap(Object.values).flatMap(Object.values); };
  const cho = async (f, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await ngu(150); } return false; };

  // ── Bán ──
  const ban = () => p.evaluate(async () => {
    monDangChon = monOf('ts'); themMon('M'); themMon('M');
    gio[0].tops = [{ id: 'tcd', ten: 'Trân châu đen', gia: 5000, sl: 1 }]; gio[0].ice = ['r', 'c'];
    await xongDon('Tiền mặt', 0); return { id: DON[0].id, bill: DON[0].bill, total: DON[0].total };
  });
  const d1 = await ban();
  await cho(async () => (await bills()).length === 1 && (await kho('tea')).A.unitBase === 280);
  let b = (await bills())[0];
  kiem('bán: bill lên RT đúng tổng và mã bill', b && b.total === d1.total && b.billCode === d1.bill, b);
  kiem('bán: tách dòng theo loại đá; giá ly và topping ghi riêng như POS', b.itemsArray.length === 2 && b.itemsArray.map(x => x.ice).sort().join() === 'chung,rieng' && b.itemsArray[0].toppings[0].id === 'tcd'
    && b.itemsArray.reduce((a, c) => a + (c.price + c.toppings.reduce((x, t) => x + t.price * t.qty, 0)) * c.qty, 0) === b.total, b.itemsArray);
  kiem('bán: trừ trà 20 g ở mã đang mở', (await kho('tea')).A.unitBase === 280, await kho('tea'));
  kiem('bán: trừ trân châu 100 g (định mức + topping)', (await kho('pearl')).lo1.unitBase === 1900, await kho('pearl'));
  const lyOk = await cho(async () => (await doc('inventory_items_gieogieo', 'cups')).currentStock === 98);
  kiem('bán: ly (không theo tem) trừ 2', lyOk, await doc('inventory_items_gieogieo', 'cups'));

  // ── Lịch sử chỉ vẽ khi đang xem ──
  {
    const hi = () => p.evaluate(() => $('hi-ds').innerText);
    const ngay = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10), khoaB = 'orders_gieogieo/' + ngay.replace(/-/g, '/') + '/may_khac';
    const veHiDem = () => p.evaluate(() => { const g = window.veHi; window.demVe = 0; window.veHi = function (...a) { demVe++; return g.apply(this, a); }; });
    await veHiDem();
    const khac = luc => ({ gui: 'mk', ngay, luc, tong: 77000, total: 77000, method: 'TIỀN MẶT', billCode: 'GGKHAC', createdAt: new Date(luc).toISOString(), trangThai: 'xong', itemsArray: [{ itemId: 'ts', name: 'Trà sữa Gieo', size: 'M', price: 77000, qty: 1, ice: 'chung', toppings: [] }] });
    await rest('PUT', khoaB, khac(Date.now()));
    await p.waitForFunction(() => DON.some(d => d.bill === 'GGKHAC'));
    kiem('lịch sử đang ẩn: có bill máy khác vẫn vào dữ liệu, không vẽ màn', (await p.evaluate(() => demVe)) === 0 && !/GGKHAC/.test(await hi()));
    await p.evaluate(() => moHi()); await ngu(500);
    kiem('mở lịch sử: thấy ngay bill vừa bán ở máy này và máy khác', new RegExp(d1.bill).test(await hi()) && /GGKHAC/.test(await hi()), await hi());
    await rest('PATCH', khoaB, { trangThai: 'huy' });
    await cho(async () => !/GGKHAC/.test(await hi()));
    kiem('đang xem lịch sử: máy khác huỷ bill thì tự mất', !/GGKHAC/.test(await hi()), await hi());
    await rest('PATCH', khoaB, { trangThai: 'xong' }); await cho(async () => /GGKHAC/.test(await hi()));
    await p.evaluate(() => { moDe(DON.find(d => d.bill === 'GGKHAC').id); }); await ngu(500);
    await rest('PATCH', khoaB, { addons: { a1: { at: new Date().toISOString(), itemName: 'Trà sữa Gieo', itemSize: 'M', seq: 1, totalCups: 1, amount: 5000, method: 'TIỀN MẶT', toppings: [{ id: 'tcd', name: 'Trân châu đen', qty: 1, price: 5000 }] } } });
    await cho(async () => /\+ Trân châu đen/.test(await p.evaluate(() => $('m-de').innerText)));
    kiem('đang xem chi tiết: máy khác thêm topping thì cập nhật', /\+ Trân châu đen/.test(await p.evaluate(() => $('m-de').innerText)), await p.evaluate(() => $('m-de').innerText));
    await p.evaluate(() => { moMan('m-ban'); }); await ngu(500);
    await rest('DELETE', khoaB); await p.waitForFunction(() => !DON.some(d => d.bill === 'GGKHAC'));
  }

  // ── Huỷ bill ──
  await p.evaluate(id => { deId = id; hoiXoaDon(); $('pin-nhap').value = '3337'; $('xoa-ly').value = 'thử'; xacPin(); }, d1.id);
  await cho(async () => (await kho('tea')).A.unitBase === 300);
  b = (await bills())[0];
  kiem('huỷ bill: đánh dấu huỷ, trả trà và trân châu', b.trangThai === 'huy' && (await kho('tea')).A.unitBase === 300 && (await kho('pearl')).lo1.unitBase === 2000, { b: b.trangThai, t: await kho('tea'), p: await kho('pearl') });

  // ── Bổ sung bill «trừ trước kết ca» (không đụng tồn) ──
  const truocBs = (await kho('tea')).A.unitBase, soBill = (await bills()).length;
  await p.evaluate(async () => { Object.assign(BS, { on: true, ngay: Date.now() - 86400000, tru: 'before', tien: 'before' });
    monDangChon = monOf('ts'); themMon('M'); await xongDon('Tiền mặt', 0); BS.on = false; });
  await cho(async () => (await bills()).length === soBill + 1);
  await ngu(600);
  const bs = (await bills()).find(x => x.backfilled);
  kiem('bổ sung bill «không trừ tồn»: ghi bill, kho giữ nguyên', !!bs && bs.backfillMode === 'before_close' && (await kho('tea')).A.unitBase === truocBs && !Object.keys(bs.truKho || {}).length,
    { mode: bs && bs.backfillMode, truoc: truocBs, sau: (await kho('tea')).A.unitBase, truKho: bs && bs.truKho });

  // ── Kết ca ──
  await ban();
  await cho(async () => (await kho('tea')).A.unitBase === 280);
  await p.evaluate(() => NoiKho.ketCa());
  kiem('kết ca: chốt lại số mã và tồn hiển thị', (await doc('stock_containers_gieogieo', 'A')).unitBase === 280 && (await doc('inventory_items_gieogieo', 'tea')).currentStock === 1280,
    [await doc('stock_containers_gieogieo', 'A'), await doc('inventory_items_gieogieo', 'tea')]);

  // ── Màn Kho ──
  p.on('console', m => { if (/^TOAST/.test(m.text())) console.log(m.text()); });
  await p.evaluate(() => { const g = window.toast; window.toast = m => { console.log('TOAST ' + m); g(m); }; });
  // Tem cũ đã hết và tem báo mất: màn Kho chỉ tải tem còn dùng, trang bán không tải tem nào.
  await p.evaluate(async () => { const c = NoiKho.st.collection('stock_containers_gieogieo'), a = (await c.doc('D').get()).data();
    await c.doc('CU').set({ ...a, code: 'STCU', status: 'finished', unitBase: 0, finishedAt: '2026-10-01T00:00:00Z' }); await c.doc('MAT').set({ ...a, code: 'STMAT', status: 'lost', lostFromStatus: 'sealed' }); });
  await p.evaluate(() => moKhoMan('openStockUseScreen'));
  await p.waitForFunction(() => { const w = document.getElementById('warehouse').contentWindow; try { return w.eval('cartons.length === 5 && cartons[0].id === "A"'); } catch (e) { return false; } }, null, { timeout: 15000 });
  const f = p.frames().find(x => x.url() === 'about:srcdoc');
  const kho1 = (js, a) => f.evaluate(js, a);
  const pin = id => kho1(id => { const el = document.getElementById(id + 'Pin'); if (el) el.value = '1111'; }, id);

  kiem('màn Kho: có tem còn dùng và tem báo mất, không tải tem đã hết', (await kho1(() => cartons.map(c => c.id).sort().join())) === 'A,B,D,E,MAT' && (await p.evaluate(() => NoiKho.du.cartons)) === undefined, await kho1(() => cartons.map(c => c.id)));
  const quet = async ma => { await kho1(ma => { window.__posScan = window.__posScan || posScan; window.__ts = window.__ts || toast; window.__nghe = []; toast = m => { __nghe.push(String(m)); return __ts(m); }; posScan = async () => ({ ok: true, code: ma }); return scanToFinishContainer(); }, ma); await ngu(300);
    const r = await kho1(() => { posScan = __posScan; toast = __ts; return __nghe.join(' | ') + ' || ' + document.body.innerText.slice(0, 4000); }); await kho1(() => closeStockScanSheet()); return r; };
  const qCu = await quet('STCU');
  kiem('quét lại mã đã hết từ lâu: báo đã hết, không phải «không có mã»', /STCU[^|]*(hết|dùng)/.test(qCu) && !/Không có mã STCU/.test(qCu), qCu.slice(0, 400));
  kiem('quét mã báo mất: vẫn nhận ra', /STMAT[^|]*báo mất/.test(await quet('STMAT')));

  await kho1(() => openConfirmOpenSheet(carton('D'))); await ngu(200); await pin('openCtStaff');
  await kho1(() => submitOpenContainer('D', false));
  await cho(async () => (await doc('stock_containers_gieogieo', 'D')).status === 'open');
  kiem('mở tem: mã đang mở, có số trên RT', (await doc('stock_containers_gieogieo', 'D')).status === 'open' && (await kho('milk')).D?.unitBase === 1000, [await doc('stock_containers_gieogieo', 'D'), await kho('milk')]);

  await kho1(async () => { closeStockScanSheet(); await openConfirmFinishSheet(carton('D'), false); });
  await ngu(300); await pin('finishCtStaff');
  // Lỗi thô từ máy chủ hiện ra cho nhân viên phải là tiếng Việt — cả khi phát từ khung Kho.
  await kho1(() => toast('❌ Lỗi: unavailable'));
  kiem('lỗi thô ở khung Kho được dịch', /mất mạng hoặc mạng yếu/i.test(await p.evaluate(() => document.getElementById('toast').textContent)), await p.evaluate(() => document.getElementById('toast').textContent));
  // Mất mạng lúc bấm «Báo hết»: phải báo ngay và không để nút kho bận mãi; có mạng thì bấm lại là xong.
  const dut = await kho1(async () => {
    const nghe = [], g = toast; toast = m => { nghe.push(String(m)); return g(m); };
    const a = document.getElementById('finishPositiveWasteAck'); if (a) a.checked = true;
    db.goOffline();
    const kq = await Promise.race([Promise.resolve(submitFinishContainer('D', false)).then(() => 'về'), new Promise(r => setTimeout(() => r('treo'), 9000))]);
    toast = g; db.goOnline(); return { kq, nghe: nghe.join(' | '), ban: _posSubmitBusy };
  });
  await ngu(1500);
  kiem('mất mạng lúc báo hết: báo ngay, chưa ghi gì, không kẹt nút', dut.kq === 'về' && /mất mạng/i.test(dut.nghe) && !dut.ban && (await doc('stock_containers_gieogieo', 'D')).status === 'open' && (await kho('milk')).D?.unitBase === 1000, [dut, await doc('stock_containers_gieogieo', 'D')]);
  await ngu(300); await pin('finishCtStaff');
  // Mất mạng, bấm đi bấm lại một nút trong lúc máy đang chờ nối: có mạng thì chỉ chạy MỘT lần (nút không tự chặn thì sẽ ghi đôi).
  const bamDon = await kho1(async () => {
    const nghe = [], g = toast; toast = m => { nghe.push(String(m)); return g(m); };
    const cu = prepBatchState.prepId; prepBatchState.prepId = null;                 // chưa chọn món: chạy là chỉ báo, không ghi gì
    db.goOffline(); await new Promise(r => setTimeout(r, 300));
    const ds = [startPrepBatchGate(), startPrepBatchGate(), startPrepBatchGate()];
    setTimeout(() => db.goOnline(), 800); await Promise.all(ds);
    toast = g; prepBatchState.prepId = cu; return nghe.filter(m => /Chưa chọn thành phẩm/.test(m)).length;
  });
  kiem('mất mạng, chạm ba lần: có mạng thì chỉ chạy một lần', bamDon === 1, bamDon);
  // Đường «bỏ đi / báo hết» của màn ca (NoiKho.baoHet) cũng không được treo.
  const dutCa = await p.evaluate(async () => { NoiKho.db.goOffline();
    const kq = await Promise.race([NoiKho.baoHet('D', { id: 'e1', fullName: 'Lan Thử' }, 'Hết hạn', false).then(() => 'ghi', e => e.message), new Promise(r => setTimeout(() => r('treo'), 9000))]);
    NoiKho.db.goOnline(); return kq; });
  await ngu(1500);
  kiem('mất mạng lúc bỏ đi ở màn ca: báo ngay, chưa ghi gì', /mất mạng/i.test(dutCa) && (await doc('stock_containers_gieogieo', 'D')).status === 'open', dutCa);
  await kho1(() => { const a = document.getElementById('finishPositiveWasteAck'); if (a) a.checked = true; return submitFinishContainer('D', false); });
  await cho(async () => (await doc('stock_containers_gieogieo', 'D')).status === 'finished');
  kiem('báo hết: mã chốt, số RT được dọn', (await doc('stock_containers_gieogieo', 'D')).status === 'finished' && !(await kho('milk')).D, [await doc('stock_containers_gieogieo', 'D'), await kho('milk')]);

  await kho1(() => { openWasteScreen(); khoTxState = { type: 'WASTE', target: 'item', scannedContainer: carton('E') }; renderKhoTxForm(); });
  await ngu(300); await pin('ktxStaff');
  await kho1(() => { const s = document.getElementById('ktxReasonSelect'); s.selectedIndex = [...s.options].findIndex(o => o.value && o.value !== '__other__'); document.getElementById('ktxDiscardAck').checked = true; return submitKhoTx(); });
  await cho(async () => (await doc('stock_containers_gieogieo', 'E')).status === 'finished');
  const e = await doc('stock_containers_gieogieo', 'E');
  kiem('huỷ mã: ghi hao hụt đúng lượng', e.finishReason === 'discarded' && e.wasteBase === 1000, e);

  await kho1(() => { openWasteScreen(); khoTxState.drinkId = 'ts'; khoTxState.drinkSize = 'M'; renderKhoTxForm(); });
  await ngu(300); await pin('dwStaff');
  await kho1(() => { document.getElementById('dwQty').value = '1'; const s = document.getElementById('dwReasonSelect'); s.selectedIndex = [...s.options].findIndex(o => o.value && o.value !== '__other__'); return submitDrinkWaste(); });
  await cho(async () => (await kho('tea')).A.unitBase === 270);
  kiem('đổ ly: trừ trà và trân châu như một ly bán', (await kho('tea')).A.unitBase === 270 && (await kho('pearl')).lo1.unitBase === 1880, [await kho('tea'), await kho('pearl')]);
  const dongDo = (await p.evaluate(async () => (await NoiKho.st.collection('stock_transactions_gieogieo').get()).docs.map(d => d.data()))).filter(x => x.wasteKind === 'drink' || (x.meta || {}).wasteKind === 'drink');
  kiem('đổ ly: dòng sổ ghi kèm món, size, số ly và danh sách topping', dongDo.length > 0 && dongDo.every(x => { const m = x.meta || x; return m.drinkItemId === 'ts' && m.drinkSize === 'M' && m.drinkQty === 1 && Array.isArray(m.drinkToppings); }), dongDo.slice(0, 2));

  // ── Nhận hàng theo đơn đặt ──
  await f.evaluate(() => { window.posConfirm = async () => true; });
  await kho1(async () => { await openPoReceiveScreen(); poSelectPO('NH1'); poReceiveLineChangeField(0, 'goodQty', 2); });   // ô số mở sẵn đơn vị kiểm kê (hộp)
  const soTem = () => p.evaluate(async () => (await NoiKho.st.collection('stock_containers_gieogieo').where('itemId', '==', 'milk').get()).docs.filter(d => d.data().status === 'sealed').length);
  const temTruoc = await soTem();
  await kho1(() => { document.querySelectorAll('input[id$="Pin"]').forEach(e => e.value = '1111'); return submitPoReceive(); });
  await cho(async () => (await doc('purchase_orders_gieogieo', 'NH1')).status !== 'pending', 12000);
  const po = await doc('purchase_orders_gieogieo', 'NH1');
  kiem('nhận hàng: đơn đặt ghi đã nhận đủ', po.lines[0].receivedGoodBase === 2000 && po.status !== 'pending', po);
  kiem('nhận hàng: sinh 2 mã hộp nguyên', await cho(async () => await soTem() === temTruoc + 2), { truoc: temTruoc, sau: await soTem() });
  kiem('nhận hàng: có phiếu nhận', (await p.evaluate(async () => (await NoiKho.st.collection('receiving_records_gieogieo').get()).size)) === 1);

  // ── Nấu mẻ: bắt đầu rồi hoàn thành ──
  const me = () => p.evaluate(async () => (await NoiKho.st.collection('prep_batches_gieogieo').get()).docs.map(d => ({ id: d.id, ...d.data() })).find(x => x.prepId === 'cot'));
  await kho1(async () => { await openPrepBatchScreen(); prepBatchSelect('cot'); document.querySelectorAll('input[id$="Pin"]').forEach(e => e.value = '1111'); await startPrepBatchGate(); });
  await cho(async () => (await me())?.status === 'cooking', 12000);
  let m = await me();
  kiem('nấu mẻ: bắt đầu, mẻ ở trạng thái đang nấu', m && m.status === 'cooking', m);
  if (m) {
    // Cân/đếm phần còn lại của nguyên liệu đã lấy (chốt NL) rồi mới được hoàn thành — đúng như POS.
    await kho1(async id => { await openPrepReconForm(id, 'sugar'); }, m.id);
    await ngu(600);
    const coO = await f.evaluate(async () => {
      const o = document.querySelector('#prepBatchBody input[id^="prepReconCnt"]');
      if (!o) return document.getElementById('prepBatchBody').innerText.slice(0, 300);
      o.value = '4900'; o.dispatchEvent(new Event('change')); return true;
    });
    kiem('nấu mẻ: màn chốt nguyên liệu có ô đếm', coO === true, coO);
    await ngu(900);
    await kho1(async () => { document.querySelectorAll('input[id$="Pin"]').forEach(e => e.value = '1111'); await prepReconPostSave(); });
    kiem('nấu mẻ: chốt xong, trừ đường 100 cái', await cho(async () => (await doc('inventory_items_gieogieo', 'sugar')).currentStock === 4900, 12000), [await doc('inventory_items_gieogieo', 'sugar'), (await me()).reconcileInputs]);
    await kho1(async id => { await loadPrepBatchesPOS(); openPrepFinishForm(id); document.getElementById('prepFinishQty').value = '950';
      document.querySelectorAll('input[id$="Pin"]').forEach(e => e.value = '1111'); await submitPrepFinish(); }, m.id);
    await cho(async () => (await me()).status === 'active', 12000);
    m = await me();
    kiem('nấu mẻ: hoàn thành 950 ml, mẻ vào dùng', m.status === 'active' && m.qtyRemaining === 950, m);
    kiem('nấu mẻ: mã mẻ có số trên RT', await cho(async () => (await kho('cot'))[m.id]?.unitBase === 950), await kho('cot'));
  }

  const pinKho = () => kho1(() => document.querySelectorAll('input[id$="Pin"]').forEach(e => e.value = '1111'));
  const tonDuong = async () => (await doc('inventory_items_gieogieo', 'sugar'));
  const dem = async c => p.evaluate(async c => (await NoiKho.st.collection(c).get()).size, c);
  const chonLyDo = id => kho1(id => { const s = document.getElementById(id); s.selectedIndex = [...s.options].findIndex(o => o.value && o.value !== '__other__'); }, id);

  // ── Cả quán một kho ──
  const oKho = await f.evaluate(() => ({ man: !!document.getElementById('refillScreen'), o: [...document.querySelectorAll('.kho-tile-label')].map(e => e.textContent.trim()) }));
  kiem('không còn ô Refill trong màn Kho', !oKho.man && oKho.o.length > 0 && !oKho.o.includes('Refill'), oKho);

  // ── Hao hụt nguyên liệu không tem ──
  await kho1(async () => { await openWasteScreen(); wasteSetTarget('item'); khoTxState.itemMode = 'notem'; wasteNoTemPick('sugar'); });
  await ngu(300); await pinKho(); await chonLyDo('ntwReasonSelect').catch(() => {});
  await kho1(async () => { document.getElementById('ntwQty').value = '50'; document.getElementById('ntwAck').checked = true; await submitNoTemWaste(); });
  kiem('hao hụt không tem: trừ 50 cái', await cho(async () => (await tonDuong()).currentStock === 4850), await tonDuong());

  // ── Huỷ bán thành phẩm ──
  const tranChau = async () => (await kho('pearl')).lo1.unitBase;
  const truocBtp = await tranChau();
  await kho1(async () => { await openWasteScreen(); khoTxState = { type: 'WASTE', target: 'prep', prepId: 'pearl' }; renderKhoTxForm(); });
  await ngu(700); await pinKho(); await chonLyDo('pwReasonSelect').catch(() => {});
  const coPw = await f.evaluate(async () => { pwChoose('lo1', 'manual', 2000); const o = document.getElementById('pwB_lo1'); if (!o) return 'không có ô nhập lô';
    o.value = '100'; o.dispatchEvent(new Event('input')); await submitPrepWaste(); return true; });
  kiem('huỷ bán thành phẩm: trừ 100 g trân châu', coPw === true && await cho(async () => await tranChau() === truocBtp - 100), [coPw, truocBtp, await tranChau()]);

  // ── Kiểm kê ──
  await kho1(async () => { await openStockCountScreen(); });
  await ngu(500);
  const soPhieu = await dem('stock_counts_gieogieo');
  await pinKho();
  await kho1(async () => { const i = stockCountState.items.findIndex(x => x.itemId === 'sugar'); stockCountLineChange(i, '4000'); await submitStockCount(); });
  kiem('kiểm kê: gửi phiếu cho Quản lý, không tự đổi tồn', await cho(async () => await dem('stock_counts_gieogieo') === soPhieu + 1) && (await tonDuong()).currentStock === 4850, [soPhieu, await dem('stock_counts_gieogieo')]);

  // ── Huỷ mẻ đang nấu ──
  await kho1(async () => { await openPrepBatchScreen(); prepBatchSelect('cot'); document.querySelectorAll('input[id$="Pin"]').forEach(e => e.value = '1111'); await startPrepBatchGate(); });
  const me2 = () => p.evaluate(async () => (await NoiKho.st.collection('prep_batches_gieogieo').get()).docs.map(d => ({ id: d.id, ...d.data() })).filter(x => x.prepId === 'cot' && x.status !== 'active'));
  await cho(async () => (await me2()).some(x => x.status === 'cooking'), 12000);
  const lo2 = (await me2()).find(x => x.status === 'cooking');
  if (lo2) {
    // POS bắt chốt lượng nguyên liệu đã lấy trước khi cho huỷ mẻ.
    await kho1(async id => { await openPrepReconForm(id, 'sugar'); }, lo2.id);
    await ngu(600);
    await f.evaluate(() => { const o = document.querySelector('#prepBatchBody input[id^="prepReconCnt"]'); o.value = String(4850 - 100); o.dispatchEvent(new Event('change')); });
    await ngu(900); await pinKho();
    await kho1(() => prepReconPostSave());
    await cho(async () => (await tonDuong()).currentStock === 4750, 10000);
    await ngu(1500);                              // màn chế biến tự vẽ lại sau khi chốt
    await kho1(async id => { await loadPrepBatchesPOS(); await openPrepCancelForm(id); }, lo2.id);
    await ngu(700);
    await ngu(400); await pinKho();
    await kho1(async () => { document.getElementById('prepCancelReason').value = 'thử'; await submitPrepCancel(); });
    await cho(async () => (await me2()).some(x => x.id === lo2.id && x.status === 'cancelled'), 10000);
  }
  const huy = (await me2()).find(x => lo2 && x.id === lo2.id);
  // Nguyên liệu không tem đã cân lấy rồi mà huỷ mẻ: POS ghi hao hụt, không tự cộng lại kho.
  kiem('huỷ mẻ: mẻ ghi đã huỷ, lượng đã lấy tính hao hụt như POS', huy && huy.status === 'cancelled' && (await tonDuong()).currentStock === 4750, [huy && huy.status, (await tonDuong()).currentStock]);

  if (process.env.ANH_DIR) {                    // ảnh các màn Kho sau khi nối, để xem bằng mắt
    const nut = p.getByRole('button', { name: 'Tiếp tục' });
    if (await nut.isVisible()) { await p.locator('input:visible').first().fill('ABC123'); await nut.click(); await ngu(900);
      await p.getByRole('button', { name: /vào bán hàng/ }).click(); await ngu(4000); await p.evaluate(() => { typeof dongChao === 'function' && dongChao(); dongLop('o-qua'); veBan(); $('toast').classList.add('an'); }); await ngu(1200); }
    for (const [ten, ham] of [['nhan', 'openPoReceiveScreen'], ['nau', 'openPrepBatchScreen'], ['cham', 'openRefillScreen'], ['haohut', 'openWasteScreen']]) {
      await p.evaluate(h => moKhoMan(h), ham); await ngu(1600);
      await p.screenshot({ path: process.env.ANH_DIR + '/' + ten + '.png' });
    }
  }

  // ── Chuyển khoản: ngân hàng báo → tự xong, xoá đúng nút đã dùng ──
  const moCk = () => p.evaluate(() => { monDangChon = monOf('cf'); themMon('M'); chonPT('bank'); return CK.ma; });
  const billCk = async ma => (await bills()).find(x => x.bankOrderId === ma);
  await p.evaluate(() => { monDangChon = null; });
  const monKhong = 'txn';
  const moCk2 = () => p.evaluate(id => { monDangChon = monOf(id); themMon('M'); chonPT('bank'); return CK.ma; }, monKhong);
  const ma1 = await moCk2();
  await rest('PUT', 'bank_confirmations/' + ma1, { amount: 30000 });
  await cho(async () => !!(await billCk(ma1)));
  let c = await billCk(ma1);
  kiem('chuyển khoản: ngân hàng báo → bill tự xong, ghi mã và «auto»', c && c.method === 'CHUYỂN KHOẢN' && c.bankConfirmMethod === 'auto', c);
  kiem('chuyển khoản: xoá đúng nút bank_confirmations đã dùng', await cho(async () => (await rest('GET', 'bank_confirmations/' + ma1)) === null));
  await ngu(1100);                                   // mã CK theo giây
  const ma2 = await moCk2();
  await p.evaluate(() => { ckTay(); const o = document.getElementById('ck-pin'); if (o) o.value = '1111'; ckXacNhan(); });
  await cho(async () => !!(await billCk(ma2)));
  c = await billCk(ma2);
  kiem('chuyển khoản: xác nhận tay ghi tên người xác nhận', c && c.bankConfirmMethod === 'manual_staff' && !!c.bankConfirmedBy, c);

  // ── Tính riêng ──
  await ngu(1100);
  const truocSplit = (await bills()).length;
  await p.evaluate(async id => { monDangChon = monOf(id); themMon('M'); themMon('M'); moTach(); tachChon[tachDs[0].id] = true; traTach('cash');
    tachChon[tachDs[1].id] = true; traTach('bank'); ckTay(); const o = document.getElementById('ck-pin'); if (o) o.value = '1111'; ckXacNhan(); }, monKhong);
  await cho(async () => (await bills()).length === truocSplit + 1);
  const tr = (await bills()).find(x => x.method === 'TÍNH RIÊNG');
  kiem('tính riêng: hai lần thu đúng dạng splitGroups', tr && tr.splitGroups.length === 2 && tr.splitGroups[0].method === 'TIỀN MẶT' && tr.splitGroups[0].items[0].name && tr.splitGroups[0].cashGiven > 0
    && tr.splitGroups[1].bankOrderId && tr.splitGroups[1].bankConfirmMethod === 'manual_staff' && tr.splitGroups.reduce((a, g) => a + g.total, 0) === tr.total, tr && tr.splitGroups);

  // ── Thành viên · tem ──
  const khachDoc = so => doc('customers', so);
  const tra = async so => { await p.evaluate(so => { $('sdt').value = so; timKhach(); }, so); await ngu(700); };
  await tra('0911111111');
  const thay = await p.evaluate(() => khach && { ten: khach.ten, tem: khach.tem });
  kiem('thành viên: tra số thật ra đúng tên và số tem', thay && thay.ten === 'Khách Thử' && thay.tem === 5, thay);
  await p.evaluate(async id => { monDangChon = monOf(id); themMon('M'); themMon('M'); themMon('M'); await xongDon('Tiền mặt', 0); }, monKhong);
  await cho(async () => (await khachDoc('0911111111')).stamps_today === 2);
  let k = await khachDoc('0911111111');
  kiem('tem: 3 ly chỉ tích 2 (trần ngày); đủ 6 → thêm 1 ly miễn phí', k.stamp_count === 1 && k.free_drink_available === 1 && k.stamps_today === 2 && k.stamp_prices.length === 1 && k.free_drink_caps.length === 1, k);
  kiem('tem: không đụng trường khác của hồ sơ dùng chung', k.total_points === 7 && k.name === 'Khách Thử', k);
  const danhDau = () => p.evaluate(async () => (await NoiKho.st.collection('loyalty_bill_effects_gieogieo').get()).size);
  kiem('tem: có dấu theo mã bill để không tích hai lần', await danhDau() === 1);

  // Trần ly tem là trung bình giá 6 tem + 3K; thực đơn giả của vỏ giá cao hơn nên nâng trần để thử đổi.
  k = await khachDoc('0911111111');
  const tranThat = k.free_drink_caps[0];
  await tra('0911111111');
  const chanHet = await p.evaluate(t => { moQua('tem'); const ds = [...document.querySelectorAll('#qua-ds .qua')]; const duoc = MENU.filter(m => (m.M || m.L) <= t); return duoc.length < MENU.length && !ds.some(b => b.disabled) && ds.map(b => b.querySelector('b').textContent).join() === duoc.map(m => m.ten).join(); }, tranThat);
  kiem('ly đổi tem: chỉ hiện món trong trần trong hồ sơ, không còn số 35.000 viết cứng', chanHet && tranThat > 0 && tranThat < 35000, tranThat);
  await p.evaluate(() => dongLop('o-qua'));
  await p.evaluate(() => NoiKho.st.collection('customers').doc('0911111111').update({ free_drink_caps: [60000] }));
  await tra('0911111111');
  await p.evaluate(async () => { moQua('tem'); document.querySelector('#qua-ds .qua:not([disabled])').click(); xacQua(); await xongDon('Tiền mặt', 0); });
  await cho(async () => (await khachDoc('0911111111')).free_drink_available === 0);
  k = await khachDoc('0911111111');
  const billTang = (await bills()).find(x => x.voucherUsed);
  kiem('ly đổi tem: trừ 1 ly miễn phí và trần của nó; bill ghi voucherUsed', k.free_drink_available === 0 && k.free_drink_caps.length === 0 && billTang && billTang.itemsArray[0].price === 0 && !!billTang.itemsArray[0]._vKey, { k, billTang });

  await tra('0922222222');
  await p.evaluate(() => { moTaoKhach(); $('moi-ten').value = 'Người Mới'; taoKhach(); });
  kiem('thành viên mới: ghi đúng bộ trường của POS', await cho(async () => (await khachDoc('0922222222'))?.source === 'pos_gieogieo'), await khachDoc('0922222222'));

  if (process.env.ANH) {                       // ảnh để người xem: qua màn đăng nhập thử, mở lại «Đang dùng»
    const nut = p.getByRole('button', { name: 'Tiếp tục' });
    if (await nut.isVisible()) { await p.locator('input:visible').first().fill('ABC123'); await nut.click(); await ngu(900);
      await p.getByRole('button', { name: /vào bán hàng/ }).click(); await ngu(4000); await p.evaluate(() => { typeof dongChao === 'function' && dongChao(); dongLop('o-qua'); veBan(); $('toast').classList.add('an'); }); await ngu(1200); }
    await p.evaluate(() => moKhoMan('openStockUseScreen')); await ngu(1800);
    await p.screenshot({ path: process.env.ANH });
  }

  // ── Số bill, lịch sử, doanh thu từ đơn thật ──
  await ngu(600);
  const tatCa = await bills();
  const ma = tatCa.map(x => x.billCode);
  kiem('số bill lấy từ bộ đếm chung, không trùng nhau', new Set(ma).size === ma.length && ma.every(x => /^#\d{2,}-\d\d\.\d\d\.\d\d$/.test(x)), ma);
  const truocTai = tatCa.filter(x => x.trangThai !== 'huy');
  await p.goto(WEB + '?kho=emu&rt=' + RT + '&fs=' + FS);
  await p.waitForFunction(() => window.NoiKho && NoiKho.caSanSang && NoiKho.menuSanSang && NoiKho.donSanSang, null, { timeout: 30000 });
  await p.evaluate(() => { CA.tt = 'mo'; CA.buoc = 5; VIEC.dau = []; if (!CIN.length) CIN.push({ ten: 'Lan Thử', vao: Date.now() }); });   // bán cần ca đang mở, có người check-in
  await p.waitForFunction(n => DON.length === n, truocTai.length, { timeout: 10000 }).catch(() => {});
  const ls = await p.evaluate(() => ({ n: DON.length, tong: DON.reduce((a, d) => a + d.total, 0), coVidu: DON.some(d => /^d\d+$/.test(d.id)) }));
  const homNay = truocTai;   // đơn bổ sung nằm ở ngày hôm qua, lịch sử vẫn hiện (nhãn BILL LÙI)
  kiem('tải lại app: lịch sử là đơn thật, không còn đơn ví dụ', ls.n === homNay.length && ls.tong === homNay.reduce((a, x) => a + x.total, 0) && !ls.coVidu, { ls, can: homNay.length });
  await p.evaluate(() => { CA.tt = 'mo'; CA.buoc = 5; VIEC.dau = []; });
  await p.waitForFunction(() => MENU.length > 0);
  await p.evaluate(async () => { monDangChon = monOf('ts'); themMon('M'); await xongDon('Tiền mặt', 0); });
  await cho(async () => (await bills()).length === tatCa.length + 1);
  const maSau = (await bills()).map(x => x.billCode);
  kiem('sau khi tải lại, số bill đếm tiếp, không quay về', new Set(maSau).size === maSau.length, maSau);
  await p.evaluate(() => { rvTab = 'today'; rvLoc = null; veRv(); moMan('m-rv'); });
  await ngu(900);
  const dt = await p.evaluate(() => ({ nay: soNgay(khoaNgay(Date.now())), chu: $('rv-tong').textContent }));
  const canDt = (await bills()).filter(x => x.trangThai !== 'huy' && !x.backfilled).reduce((a, x) => a + x.total, 0);
  kiem('doanh thu hôm nay cộng từ đơn thật', dt.nay.tong === canDt && dt.nay.tm + dt.nay.ck === canDt, { dt, canDt });
  await p.evaluate(() => { rvmTab = 'month'; veRvm(); });
  await ngu(600);
  kiem('doanh thu theo món từ đơn thật', /Trà sữa Gieo/.test(await p.evaluate(() => $('rvm-ds').innerText)));
  if (process.env.ANH_LS) { await p.evaluate(() => { document.querySelectorAll('.lop:not(.an)').forEach(x => x.classList.add('an')); });
    const nut = p.getByRole('button', { name: 'Tiếp tục' });
    if (await nut.isVisible()) { await p.locator('input:visible').first().fill('ABC123'); await nut.click(); await ngu(900); await p.getByRole('button', { name: /vào bán hàng/ }).click(); await ngu(4000); }
    await p.evaluate(() => { typeof dongChao === 'function' && dongChao(); moHi(); $('toast').classList.add('an'); }); await ngu(1500); await p.screenshot({ path: process.env.ANH_LS }); }
  await p.waitForFunction(() => Object.keys(window.NoiKho.du.items).length > 0);

  // ── Menu và khuyến mãi thật ──
  await p.evaluate(() => { donMoi(); document.querySelectorAll('.lop:not(.an)').forEach(x => x.classList.add('an')); veBan(); });
  const tt = await p.evaluate(() => ({ ten: MENU.map(x => x.ten), top: TOP.map(x => x.ten), tang: [TANG_TP.mon.join(), TANG_TP.tp.join()], tc: monOf('mt').tuChon,
    gia: [...document.querySelectorAll('#luoi-mon .mon .gia b')].map(e => e.textContent) }));
  kiem('menu, topping, món tự chọn, chương trình tặng topping đọc từ POS', tt.ten.length === 4 && tt.ten.includes('Trà chai') && !tt.ten.includes('Cà phê muối') && tt.top.length === 2
    && tt.tang.join('|') === 'ts|thach' && tt.tc.n === 1 && tt.gia.includes('45K'), tt);
  const chiL = await p.evaluate(() => { CA.tt = 'mo'; CA.buoc = 5; VIEC.dau = []; moSize('chai'); const n = document.querySelector('#o-size button[onclick="themMon(\'M\')"]'); const r = n.disabled; dongLop('o-size'); return r; });
  kiem('món chỉ có size L thì nút M tắt', chiL === true);
  const km = await p.evaluate(() => {
    for (let i = 0; i < 5; i++) { monDangChon = monOf('ts'); themMon('M'); }
    const duoc = conQuaKm(); moQua('km');
    const ds = [...document.querySelectorAll('#qua-ds .qua')].map(b => b.querySelector('b').textContent);
    dongLop('o-qua'); return { duoc, ds };
  });
  kiem('mua 5 tặng 1: không hiện món đắt hơn ly rẻ nhất đã mua', km.duoc && km.ds.includes('Trà xanh nhài') && km.ds.includes('Trà sữa Gieo') && !km.ds.includes('Matcha latte') && !km.ds.includes('Trà chai'), km);
  const km10 = await p.evaluate(() => { for (let i = 0; i < 5; i++) { monDangChon = monOf('ts'); themMon('M'); }
    moQua('km'); const t = $('qua-phu').textContent; chonQua(document.querySelector('#qua-ds .qua:not([disabled])'), 'ts'); xacQua(); return { t, con: conQuaKm() }; });
  kiem('mua 10 được 2 ly (luật POS đang chạy)', /tặng 2 ly/.test(km10.t) && km10.con === true, km10);
  await ngu(400);
  await p.evaluate(() => { donMoi(); document.querySelectorAll('.lop:not(.an)').forEach(x => x.classList.add('an')); veBan(); });
  await rest('PUT', 'togoSettings_gieogieo', { gift: { enabled: false }, discount: { enabled: true, minQty: 3, pct: 10, maxAmt: 8000 }, freeTopping: { enabled: false } });
  await ngu(700);
  const truocGiam = (await bills()).length;
  const giam = await p.evaluate(async () => { for (let i = 0; i < 3; i++) { monDangChon = monOf('ts'); themMon('M'); }
    const r = { tam: tamTinh(), giam: giamKm(), tong: tongCuoi() }; moTach(); r.chia = tachDs.reduce((a, c) => a + c.gia, 0); moMan('m-tt'); await xongDon('Tiền mặt', 0); return r; });
  await cho(async () => (await bills()).length === truocGiam + 1);
  const bGiam = (await bills()).find(x => x.discountAmt);
  kiem('giảm theo số ly: trừ có trần, bill ghi discountAmt, tính riêng chia đúng tổng', giam.giam === 8000 && giam.tong === 82000 && giam.chia === 82000 && bGiam && bGiam.total === 82000 && bGiam.discountAmt === 8000, { giam, bGiam: bGiam && [bGiam.total, bGiam.discountAmt] });
  if (process.env.ANH_MENU) { await p.evaluate(() => { donMoi(); document.querySelectorAll('.lop:not(.an)').forEach(x => x.classList.add('an')); $('toast').classList.add('an'); veBan(); }); await ngu(900);
    const nut = p.getByRole('button', { name: 'Tiếp tục' });
    if (await nut.isVisible()) { await p.locator('input:visible').first().fill('ABC123'); await nut.click(); await ngu(900); await p.getByRole('button', { name: /vào bán hàng/ }).click(); await ngu(4000); await p.evaluate(() => { typeof dongChao === 'function' && dongChao(); dongLop('o-qua'); veBan(); $('toast').classList.add('an'); }); await ngu(1200); }
    await p.screenshot({ path: process.env.ANH_MENU }); }

  // ── Máy vừa mở (chưa bán đơn nào, chưa tải hạn dùng), mất mạng lâu rồi bán: vẫn phải trừ đúng tem đang mở ──
  {
    const q = await trang();                       // máy sạch: không việc treo, không bản lưu
    await q.goto(WEB + '?kho=emu&rt=' + RT + '&fs=' + FS);
    await q.waitForFunction(() => window.NoiKho && NoiKho.bat && NoiKho.caSanSang && NoiKho.menuSanSang, null, { timeout: 30000 });
    await q.evaluate(() => { CA.tt = 'mo'; CA.buoc = 5; VIEC.dau = []; if (!CIN.length) CIN.push({ ten: 'Lan Thử', vao: Date.now() }); });
    await q.waitForFunction(() => NoiKho.du.recipes['togo:ts']); await ngu(6000);
    const soTra = async () => Object.values(await kho('tea')).reduce((t, u) => t + (u.unitBase || 0), 0);
    const truoc = await soTra(), so = (await bills()).length;
    await q.evaluate(async () => { NoiKho.db.goOffline(); await NoiKho.st.disableNetwork(); });
    await q.evaluate(async () => { monDangChon = monOf('ts'); themMon('M'); await xongDon('Tiền mặt', 0); });
    // Chốt ca lúc này phải bị chặn; lời chặn tới sau 20 giây — lâu hơn mức máy chờ hạn dùng (15 giây).
    kiem('mất mạng: chốt ca bị chặn', /^chặn/.test(await q.evaluate(() => NoiKho.ketCa().then(() => 'đi tiếp', e => 'chặn: ' + e.message))));
    await q.evaluate(async () => { NoiKho.db.goOnline(); await NoiKho.st.enableNetwork(); });
    await cho(async () => (await bills()).length === so + 1 && (await soTra()) !== truoc, 20000);
    const moi = (await bills()).sort((a, b) => b.luc - a.luc)[0];
    kiem('máy vừa mở, mất mạng rồi bán: trừ tem như thường, không ghi «thiếu»', (await soTra()) === truoc - 10 && !((moi.thieu || {}).nl || {}).tea, { truoc, sau: await soTra(), thieu: moi.thieu });
    await q.context().close();
  }

  // ── Không có ?kho=emu: vỏ như cũ ──
  const p2 = await trang();
  await p2.goto(WEB);
  const cu = await p2.evaluate(() => { const n = DON.length; monDangChon = monOf('ts'); themMon('M'); xongDon('Tiền mặt', 0); return { them: DON.length - n, bat: NoiKho.bat, sdk: !!window.firebase }; });
  kiem('mở thường: chạy dữ liệu giả, không tải Firebase', cu.them === 1 && !cu.bat && !cu.sdk, cu);

  console.log(dat + ' đạt, ' + loi + ' hỏng');
  await br.close(); web.close();
  process.exit(loi ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
