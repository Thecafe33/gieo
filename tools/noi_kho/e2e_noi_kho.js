// Vỏ POS (v33; VO=v34 để thử bản mới) + lớp nối + engine3 trên Firebase giả lập. Đọc lại máy chủ sau mỗi thao tác.
// Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../noi_kho/e2e_noi_kho.js"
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

const DU_LIEU = () => {
  const nl = (name, unit, them) => ({ name, unit, trackingMode: 'unit', stockManaged: true, active: true, currentStock: 0, costPerUnit: 1, packagingUnits: [], ...them });
  const tem = (itemId, code, status, base) => ({ itemId, itemName: itemId, code, status, baseQty: base, unitBase: base, unit: 'g', labelPrinted: true, receivedAt: '2026-12-20T00:00:00Z', openShelfLifeHours: 24 });
  return {
    'inventory_items_gieogieo': {
      tea: nl('Trà', 'g', { currentStock: 1300, countUnitName: 'gói', packagingUnits: [{ name: 'gói', baseQty: 1000 }] }),
      milk: nl('Sữa', 'ml', { currentStock: 2000, countUnitName: 'hộp', packagingUnits: [{ name: 'hộp', baseQty: 1000 }] }),
      cups: nl('Ly', 'cái', { trackingMode: 'none', currentStock: 100 })
    },
    'prep_items_gieogieo': { pearl: { name: 'Trân châu', unit: 'g', currentStock: 2000, active: true } },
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
  const WEB = 'http://127.0.0.1:' + web.address().port + '/Posgieo%202.0/chay_thu/thu_posgieo_moi_' + (process.env.VO || 'v33') + '.html';
  await rest('PUT', '.settings/rules', fs.readFileSync(path.join(ROOT, 'tools/loi_ghi/rules_thu.json'), 'utf8'));
  await rest('DELETE', 'orders_gieogieo'); await rest('DELETE', 'active_units_gieogieo'); await rest('DELETE', 'rev_marks_gieogieo');
  await fetch(`http://127.0.0.1:${FS}/emulator/v1/projects/demo-gieo/databases/(default)/documents`, { method: 'DELETE' });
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
    const p = await c.newPage();
    p.on('pageerror', e => { console.log('pageerror', e.message); loi++; });
    return p;
  };

  // Nạp dữ liệu Firestore bằng chính SDK trong trang.
  const p = await trang();
  await p.goto(WEB + '?kho=emu&rt=' + RT + '&fs=' + FS);
  await p.waitForFunction(() => window.NoiKho);
  await p.evaluate(() => NoiKho.sanSang.then(() => true));
  await p.evaluate(async du => { for (const [c, docs] of Object.entries(du)) for (const [id, d] of Object.entries(docs)) await NoiKho.st.collection(c).doc(id).set(d); }, DU_LIEU());
  await p.waitForFunction(() => NoiKho.du.cartons.length === 4 && NoiKho.du.recipes['togo:ts']);
  kiem('nối được kho giả lập, đọc được định mức và mã', true);

  const doc = (c, id) => p.evaluate(async ([c, id]) => (await NoiKho.st.collection(c).doc(id).get()).data(), [c, id]);
  const kho = async k => (await rest('GET', 'active_units_gieogieo/' + k)) || {};
  const bills = async () => { const y = (await rest('GET', 'orders_gieogieo')) || {}; return Object.values(y).flatMap(Object.values).flatMap(Object.values).flatMap(Object.values); };
  const cho = async (f, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await ngu(150); } return false; };

  // ── Bán ──
  const ban = () => p.evaluate(() => {
    monDangChon = monOf('ts'); themMon('M'); themMon('M');
    gio[0].tops = [{ id: 'tcd', ten: 'Trân châu đen', gia: 5000, sl: 1 }]; gio[0].ice = ['r', 'c'];
    xongDon('Tiền mặt', 0); return { id: DON[0].id, bill: DON[0].bill, total: DON[0].total };
  });
  const d1 = await ban();
  await cho(async () => (await bills()).length === 1 && (await kho('tea')).A.unitBase === 280);
  let b = (await bills())[0];
  kiem('bán: bill lên RT đúng tổng và mã bill', b && b.total === d1.total && b.billCode === d1.bill, b);
  kiem('bán: tách dòng theo loại đá, giữ topping', b.itemsArray.length === 2 && b.itemsArray.map(x => x.ice).sort().join() === 'chung,rieng' && b.itemsArray[0].toppings[0].id === 'tcd' && b.itemsArray[0].price === 35000, b.itemsArray);
  kiem('bán: trừ trà 20 g ở mã đang mở', (await kho('tea')).A.unitBase === 280, await kho('tea'));
  kiem('bán: trừ trân châu 100 g (định mức + topping)', (await kho('pearl')).lo1.unitBase === 1900, await kho('pearl'));
  const lyOk = await cho(async () => (await doc('inventory_items_gieogieo', 'cups')).currentStock === 98);
  kiem('bán: ly (không theo tem) trừ 2', lyOk, await doc('inventory_items_gieogieo', 'cups'));

  // ── Huỷ bill ──
  await p.evaluate(id => { deId = id; hoiXoaDon(); $('pin-nhap').value = '3337'; $('xoa-ly').value = 'thử'; xacPin(); }, d1.id);
  await cho(async () => (await kho('tea')).A.unitBase === 300);
  b = (await bills())[0];
  kiem('huỷ bill: đánh dấu huỷ, trả trà và trân châu', b.trangThai === 'huy' && (await kho('tea')).A.unitBase === 300 && (await kho('pearl')).lo1.unitBase === 2000, { b: b.trangThai, t: await kho('tea'), p: await kho('pearl') });

  // ── Bổ sung bill «trừ trước kết ca» (không đụng tồn) ──
  const truocBs = (await kho('tea')).A.unitBase, soBill = (await bills()).length;
  await p.evaluate(() => { Object.assign(BS, { on: true, ngay: Date.now() - 86400000, tru: 'before', tien: 'before' });
    monDangChon = monOf('ts'); themMon('M'); xongDon('Tiền mặt', 0); BS.on = false; });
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
  await p.evaluate(() => moKhoMan('openStockUseScreen'));
  await p.waitForFunction(() => { const w = document.getElementById('warehouse').contentWindow; try { return w.eval('cartons.length === 4 && cartons[0].id === "A"'); } catch (e) { return false; } }, null, { timeout: 15000 });
  const f = p.frames().find(x => x.url() === 'about:srcdoc');
  const kho1 = (js, a) => f.evaluate(js, a);
  const pin = id => kho1(id => { const el = document.getElementById(id + 'Pin'); if (el) el.value = '1111'; }, id);

  await kho1(() => openConfirmOpenSheet(carton('D'))); await ngu(200); await pin('openCtStaff');
  await kho1(() => submitOpenContainer('D', false));
  await cho(async () => (await doc('stock_containers_gieogieo', 'D')).status === 'open');
  kiem('mở tem: mã đang mở, có số trên RT', (await doc('stock_containers_gieogieo', 'D')).status === 'open' && (await kho('milk')).D?.unitBase === 1000, [await doc('stock_containers_gieogieo', 'D'), await kho('milk')]);

  await kho1(async () => { closeStockScanSheet(); await openConfirmFinishSheet(carton('D'), false); });
  await ngu(300); await pin('finishCtStaff');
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

  const truoc = await p.evaluate(async () => (await NoiKho.st.collection('stock_transactions_gieogieo').get()).size);
  await kho1(() => { submitPoReceive(); submitStockCount(); });
  const chu = await p.evaluate(() => document.getElementById('toast').textContent);
  kiem('điểm chưa nối: báo rõ, không ghi gì', /Chưa nối/.test(chu) && truoc === await p.evaluate(async () => (await NoiKho.st.collection('stock_transactions_gieogieo').get()).size), chu);
  if (process.env.ANH) {                       // ảnh để người xem: qua màn đăng nhập thử, mở lại «Đang dùng»
    const nut = p.getByRole('button', { name: 'Tiếp tục' });
    if (await nut.isVisible()) { await p.locator('input:visible').first().fill('ABC123'); await nut.click(); await ngu(900);
      await p.getByRole('button', { name: /vào bán hàng/ }).click(); await ngu(900); }
    await p.evaluate(() => moKhoMan('openStockUseScreen')); await ngu(1800);
    await p.screenshot({ path: process.env.ANH });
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
