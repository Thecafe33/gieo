// Vỏ POS (v33; VO=v34 để thử bản mới) + lớp nối + engine3 trên Firebase giả lập. Đọc lại máy chủ sau mỗi thao tác.
// Cả quán một kho: bán / huỷ không đụng tồn quầy, quy tắc refill cũ còn trên máy chủ cũng bỏ qua. Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../noi_kho/e2e_noi_quay.js"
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
    'inventory_items_gieogieo': {
      tea: nl('Trà', 'g', { locationStock: { bar: 25 }, currentStock: 1300, countUnitName: 'gói', packagingUnits: [{ name: 'gói', baseQty: 1000 }] }),
      milk: nl('Sữa', 'ml', { currentStock: 2000, countUnitName: 'hộp', packagingUnits: [{ name: 'hộp', baseQty: 1000 }] }),
      sugar: nl('Đường viên', 'cái', { trackingMode: 'none', currentStock: 5000 }),
      cups: nl('Ly', 'cái', { trackingMode: 'none', currentStock: 100, packagingUnits: [{ name: 'ống', baseQty: 4 }], locationStock: { bar: 3, store: 200 } })
    },
    'prep_items_gieogieo': { pearl: { name: 'Trân châu', unit: 'g', currentStock: 2000, active: true },
      cot: { code: 'CB01', name: 'Cốt trà', unit: 'ml', batchYield: 1000, batchInputs: [{ itemId: 'sugar', qty: 100 }], prepTimeMinutes: 1, shelfLifeHours: 24, currentStock: 0, active: true } },
    'refill_rules_gieogieo': { r1: { itemId: 'sugar', itemName: 'Đường viên', unit: 'cái', active: true, minBase: 100, targetBase: 500, sourceLocationId: 'store', destLocationId: 'bar', sourceLocationName: 'Kho tổng', destLocationName: 'Quầy pha' },
      r2: { itemId: 'cups', itemName: 'Ly', active: true, sourceLocationId: 'store', destLocationId: 'bar', sourceLocationName: 'Kho tổng', destLocationName: 'Quầy pha' },
      r3: { itemId: 'tea', itemName: 'Trà', active: true, sourceLocationId: 'store', destLocationId: 'bar', sourceLocationName: 'Kho tổng', destLocationName: 'Quầy pha' } },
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
    p.on('pageerror', e => { console.log('pageerror', e.message); loi++; });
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
  await p.waitForFunction(() => NoiKho.du.cartons.length === 4 && NoiKho.du.recipes['togo:ts']);
  kiem('nối được kho giả lập, đọc được định mức và mã', true);

  const doc = (c, id) => p.evaluate(async ([c, id]) => (await NoiKho.st.collection(c).doc(id).get()).data(), [c, id]);
  const item = id => doc('inventory_items_gieogieo', id);
  const quay = async id => { const d = await item(id); return [(d.locationStock || {}).bar, (d.unrefilledConsumption || {}).bar || 0]; };
  const cho = async (f, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await ngu(150); } return false; };
  const la = async (id, a, b) => cho(async () => String(await quay(id)) === String([a, b]));
  await p.evaluate(() => { window.TB = []; const g = window.toast; window.toast = m => { TB.push(String(m)); g(m); }; });
  const ban = () => p.evaluate(async () => { monDangChon = monOf('ts'); themMon('M'); themMon('M'); await xongDon('Tiền mặt', 0); return DON[0].id; });
  const huy = id => p.evaluate(id => { deId = id; hoiXoaDon(); $('pin-nhap').value = '3337'; $('xoa-ly').value = 'thử'; xacPin(); }, id);
  const yen = async () => String(await quay('cups')) === '3,0' && String(await quay('tea')) === '25,0';
  const daGui = () => cho(async () => await p.evaluate(() => NoiKho.choGui()) === 0);

  await ban(); await daGui(); await ngu(800);
  kiem('bán 2 ly: tồn quầy không đổi, không đếm chờ refill', await yen(), [await quay('cups'), await quay('tea')]);
  const d2 = await ban(); await daGui();
  await huy(d2); await daGui(); await ngu(800);
  kiem('huỷ bill: tồn quầy vẫn không đổi', await yen(), [await quay('cups'), await quay('tea')]);
  kiem('không nhắc refill', await p.evaluate(() => !TB.some(m => /refill/i.test(m))), await p.evaluate(() => TB));

  // Mở màn Kho: tồn hiển thị tính cả số đã bán trong ngày.
  const truoc = (await item('tea')).currentStock;
  await p.evaluate(() => moMan('m-kho'));
  const moi = await cho(async () => (await item('tea')).currentStock === 1280);
  kiem('mở màn Kho: tồn trà cập nhật theo số đã bán', truoc === 1300 && moi, [truoc, (await item('tea')).currentStock]);

  // Mạng chậm: bấm thêm topping khi đơn vừa thanh toán còn chưa tới máy chủ (giữ lượt gửi đơn 2,5 giây).
  await p.evaluate(() => {
    const goc = Object.getPrototypeOf(NoiKho.db.ref()), u = goc.update;       // lượt ghi đơn là `update` ở gốc
    goc.update = function (o) { return this.key ? u.call(this, o) : new Promise((ok, no) => setTimeout(() => u.call(this, o).then(ok, no), 2500)); };
    window.TB.length = 0;
  });
  const bs = await p.evaluate(async () => {
    monDangChon = monOf('ts'); themMon('M'); await xongDon('Tiền mặt', 0); const d = DON[0];
    const chuaCo = !(await NoiKho.db.ref(NoiKho.billCua(d.id).path).once('value')).val();
    try {
      await NoiKho.boSungBill(d, 0, { at: new Date().toISOString(), staff: 'Lan', itemName: 'Trà sữa Gieo', itemSize: 'M', seq: 1, totalCups: 1, amount: 5000, method: 'TIỀN MẶT', cashGiven: 5000, cashChange: 0,
        toppings: [{ id: 'tcd', name: 'Trân châu đen', qty: 1, price: 5000 }] });
    } catch (e) { return { chuaCo, loi: e.message }; }
    const b = (await NoiKho.db.ref(NoiKho.billCua(d.id).path).once('value')).val();
    return { chuaCo, them: Object.values(b.addons || {}).length, tong: b.total, bao: TB.some(m => /Đang đợi đơn/.test(m)) };
  });
  kiem('thêm topping khi đơn chưa tới máy chủ: đợi đơn tới rồi ghi, có báo đang đợi', bs.chuaCo && !bs.loi && bs.them === 1 && bs.tong === 35000 && bs.bao, bs);
  await daGui();

  // Tồn món dán tem tự chốt nền sau khi bán, không cần mở màn Kho.
  await p.goto(WEB + '?kho=emu&rt=' + RT + '&fs=' + FS);
  await p.waitForFunction(() => window.NoiKho && NoiKho.caSanSang && NoiKho.menuSanSang, null, { timeout: 30000 });
  await p.evaluate(() => { NoiKho.nhipTon = { dau: 600, cach: 900 }; CA.tt = 'mo'; CA.buoc = 5; VIEC.dau = []; if (!CIN.length) CIN.push({ ten: 'Lan Thử', vao: Date.now() }); window.TB = []; });
  await p.waitForFunction(() => NoiKho.du.cartons.length === 4 && NoiKho.du.recipes['togo:ts']);
  const t0 = (await item('tea')).currentStock;
  const d3 = await ban();
  const tu = await cho(async () => (await item('tea')).currentStock === 1250);
  kiem('bán xong để yên: tồn trà tự chốt, không mở màn Kho', tu, [t0, (await item('tea')).currentStock]);
  await huy(d3); await daGui();
  const hoan = await cho(async () => (await item('tea')).currentStock === 1270);
  kiem('huỷ đơn: tồn trà tự chốt lại', hoan, (await item('tea')).currentStock);

  console.log(dat + ' đạt, ' + loi + ' hỏng');
  await br.close(); web.close();
  process.exit(loi ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
