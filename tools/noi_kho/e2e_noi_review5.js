// Vỏ POS (v33; VO=v34 để thử bản mới) + lớp nối + engine3 trên Firebase giả lập.
// Ca 01 và tình huống hai bill của REVIEW_NOI_ENGINE3_V34_LAN_5. Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../noi_kho/e2e_noi_review5.js"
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
      bot: nl('Bột', 'g', { currentStock: 1000, countUnitName: 'gói', packagingUnits: [{ name: 'gói', baseQty: 1000 }] }),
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
    'recipes_gieogieo': { 'togo:txn': { sizes: { M: [{ itemId: 'bot', qty: 10 }] } }, 'togo:ts': { sizes: {
      M: [{ itemId: 'tea', qty: 10 }, { refType: 'prep', prepId: 'pearl', qty: 20 }, { itemId: 'cups', qty: 1 }],
      L: [{ itemId: 'tea', qty: 15 }, { itemId: 'cups', qty: 1 }] } } },
    'topping_recipes_gieogieo': { tcd: { batchInputs: [{ refType: 'prep', prepId: 'pearl', qty: 300 }], batchYield: 10, yieldMode: 'servings' }, thach: { batchInputs: [{ itemId: 'milk', qty: 300 }], batchYield: 10, yieldMode: 'servings' } },
    'stock_containers_gieogieo': { C: { ...tem('bot', 'STC', 'open', 1000), openedAt: '2026-12-21T01:00:00Z' }, A: { ...tem('tea', 'STA', 'open', 1000), unitBase: 300, openedAt: '2026-12-21T01:00:00Z' }, B: tem('tea', 'STB', 'sealed', 1000),
      D: { ...tem('milk', 'STD', 'open', 1000), unit: 'ml', openedAt: '2026-12-21T01:00:00Z' }, E: { ...tem('milk', 'STE', 'sealed', 1000), unit: 'ml' } }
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
    milk: { D: { code: 'STD', unitBase: 1000, openedAt: '2026-12-21T01:00:00Z', capacity: 1000, unit: 'ml' } },
    bot: { C: { code: 'STC', unitBase: 1000, openedAt: '2026-12-21T01:00:00Z', capacity: 1000, unit: 'g' } },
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
  await p.waitForFunction(() => NoiKho.du.cartons.length === 5 && NoiKho.du.recipes['togo:ts']);
  kiem('nối được kho giả lập, đọc được định mức và mã', true);

  const doc = (c, id) => p.evaluate(async ([c, id]) => (await NoiKho.st.collection(c).doc(id).get()).data(), [c, id]);
  const kho = async k => (await rest('GET', 'active_units_gieogieo/' + k)) || {};
  const bills = async () => { const y = (await rest('GET', 'orders_gieogieo')) || {}; return Object.values(y).flatMap(Object.values).flatMap(Object.values).flatMap(Object.values); };
  const cho = async (f, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await ngu(150); } return false; };
  const vn = d => new Date(d + 7 * 3600000).toISOString().slice(0, 10), HOM_NAY = vn(Date.now()), HOM_QUA = vn(Date.now() - 86400000);
  const chuan = async () => {
    await p.waitForFunction(() => window.NoiKho && NoiKho.caSanSang && NoiKho.menuSanSang && NoiKho.donSanSang, null, { timeout: 30000 });
    await p.waitForFunction(() => MENU.length > 0 && CIN.length > 0);
    await p.evaluate(() => { typeof dongChao === 'function' && dongChao(); CA.tt = 'mo'; CA.buoc = 5; VIEC.dau = [];
      window.TB = []; const g = window.toast; window.toast = m => { TB.push(String(m)); g(m); }; });
  };
  const tb = chu => p.evaluate(c => TB.filter(m => m.includes(c)), chu);
  const ban = (cach = 'Tiền mặt', ck) => p.evaluate(async ([cach, ck]) => { monDangChon = monOf('ts'); themMon('M'); const x = await xongDon(cach, 0, ck); return { x, id: DON[0] && DON[0].id, gio: gio.length }; }, [cach, ck]);
  const huy = id => p.evaluate(id => { deId = id; hoiXoaDon(); $('pin-nhap').value = '3337'; $('xoa-ly').value = 'thử'; xacPin(); }, id);
  const quay = async id => { const d = await doc('inventory_items_gieogieo', id); return String([(d.locationStock || {}).bar, (d.unrefilledConsumption || {}).bar || 0]); };
  await chuan();

  const bs = () => p.evaluate(q => { Object.assign(BS, { on: true, ngay: new Date(q + 'T12:00:00').getTime(), tru: 'after', tien: 'after_close' }); }, HOM_QUA);
  const banBs = () => p.evaluate(async () => { monDangChon = monOf('ts'); themMon('M'); const x = await xongDon('Tiền mặt', 0); BS.on = false; return { x, gio: gio.length }; });
  const soBill = async () => (await bills()).length;
  const tonTra = async () => (await kho('tea')).A.unitBase;
  const datDem = () => p.evaluate(q => NoiKho.st.collection('daily_sales_cache_gieogieo').doc(q).set({ revenue: 50000, bills: 1, luuLuc: new Date().toISOString() }), HOM_QUA);
  const conDem = async () => !!(await doc('daily_sales_cache_gieogieo', HOM_QUA));
  const dau = async () => (((await doc('pl_dirty_gieogieo', 'gg01')) || {}).m || {})[HOM_QUA + '_' + HOM_QUA] || '';

  // ── 01 · bill bổ sung chưa tới máy chủ: chưa được ghi dấu; tới rồi mới ghi dấu + bỏ số đệm ──
  let b0 = await soBill(), t0 = await tonTra();
  await p.evaluate(() => NoiKho.db.goOffline());
  await bs(); const r1 = await banBs();
  await ngu(1500);
  await datDem();                                  // có người mở báo cáo giữa chừng: số cũ được đệm lại
  const moc = new Date().toISOString(); await ngu(300);
  kiem('01 · đang chờ gửi: bill chưa lên máy chủ, số đệm chưa bị coi là mới', r1.x === true && await soBill() === b0 && await dau() === '', [r1, await soBill() - b0, await dau()]);
  await p.evaluate(() => NoiKho.db.goOnline());
  kiem('01 · gửi được: tự bỏ số đệm và ghi dấu mới hơn', await cho(async () => await soBill() === b0 + 1 && !(await conDem()) && await dau() > moc, 15000), [await soBill() - b0, await conDem(), await dau(), moc]);

  // ── 01 · tắt app khi bill còn trong máy, mở lại mới gửi ──
  await p.evaluate(q => NoiKho.st.collection('pl_dirty_gieogieo').doc('gg01').delete(), HOM_QUA);
  b0 = await soBill();
  await p.evaluate(() => NoiKho.db.goOffline());
  await bs(); await banBs(); await ngu(1000);
  await datDem();
  const moc2 = new Date().toISOString(); await ngu(300);
  await p.goto(WEB + '?kho=emu&rt=' + RT + '&fs=' + FS); await chuan();
  kiem('01 · mở lại app: gửi bill, bỏ số đệm, ghi dấu', await cho(async () => await soBill() === b0 + 1 && !(await conDem()) && await dau() > moc2, 20000), [await soBill() - b0, await conDem(), await dau()]);
  await cho(async () => Object.keys(((await doc('daily_closings_gieogieo', HOM_QUA)) || {}).postCloseBills || {}).length === 2);
  kiem('01 · hai bill bổ sung có đủ hai khoản tiền', Object.keys(((await doc('daily_closings_gieogieo', HOM_QUA)) || {}).postCloseBills || {}).length === 2, await doc('daily_closings_gieogieo', HOM_QUA));

  // ── Lõi đã nhận bill rồi mới báo lỗi, người bán bấm bỏ hộp thoại ──
  await p.evaluate(() => { window.HOI = 0; NoiKho.hoiLai = () => { HOI++; return Promise.resolve(false); };
    const s = UnitEngine.sale, g = s.sell; s.sell = async a => { s.sell = g; await g(a); throw new Error('đứt giữa chừng'); }; });
  b0 = await soBill(); t0 = await tonTra();
  await bs(); const r2 = await banBs();
  await cho(async () => await soBill() === b0 + 1); await ngu(800);
  kiem('hai bill · đã nhận thì tính là thu xong: giỏ sạch, một bill, kho trừ một lần, đủ tiền',
    r2.x === true && r2.gio === 0 && await p.evaluate(() => HOI) === 0 && await soBill() === b0 + 1 && t0 - await tonTra() === 10
      && await cho(async () => Object.keys(((await doc('daily_closings_gieogieo', HOM_QUA)) || {}).postCloseBills || {}).length === 3), [r2, await p.evaluate(() => HOI), await soBill() - b0, t0 - await tonTra()]);

  // ── Lõi chưa nhận (lỗi trước khi ghi) → giỏ còn, không có bill; thu lại ra đúng một bill ──
  await p.evaluate(() => { const s = UnitEngine.sale, g = s.sell; s.sell = async () => { s.sell = g; throw new Error('không ghi được'); }; });
  b0 = await soBill();
  const r3 = await banBs(); await ngu(800);
  kiem('hai bill · chưa nhận thì giữ giỏ, không bill, không khoản bổ sung treo', r3.x === false && r3.gio === 1 && await soBill() === b0 && await p.evaluate(() => localStorage.getItem('gg_bo_sung_gg01') === '{}'), [r3, await soBill() - b0]);
  await bs(); const r4 = await p.evaluate(async () => { const x = await xongDon('Tiền mặt', 0); BS.on = false; return { x, gio: gio.length }; });
  kiem('hai bill · thu lại: đúng một bill', r4.x === true && await cho(async () => await soBill() === b0 + 1), [r4, await soBill() - b0]);

  console.log(dat + ' đạt, ' + loi + ' hỏng');
  await br.close(); web.close();
  process.exit(loi ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
