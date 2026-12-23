// Gợi ý bán thêm theo `sales_assist_config_gieogieo`: chiến dịch, nâng size, topping, thói quen khách, nhật ký, hồ sơ.
// Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../noi_kho/e2e_noi_goiy.js"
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
  await rest('PUT', 'sales_assist_config_gieogieo', { maxSuggestions: 3, topping: { pairs: { txn: ['tcd'] } },
    campaigns: [{ id: 'c1', name: 'Ngày hội', conditions: [{ type: 'qty_size', size: 'L', min: 2 }], nearGap: 1, sayNear: 'Thêm {thieu} ly L <img src=x onerror=window.BI=1> nữa', sayMet: 'Đủ rồi' }] });
  await rest('DELETE', 'sales_assist_stats_gieogieo');
  await rest('PUT', 'menu_togo_gieogieo', MENU_THU);
  await rest('PUT', 'toppings_gieogieo', { tcd: { name: 'Trân châu đen', price: 5000, priceTogo: 5000 }, thach: { name: 'Thạch', price: 5000, priceTogo: 5000 } });
  await rest('PUT', 'togoSettings_gieogieo', KM_THU);
  await rest('PUT', 'active_units_gieogieo', {
    tea: { A: { code: 'STA', unitBase: 300, openedAt: '2026-12-21T01:00:00Z', capacity: 1000, unit: 'g' } },
    pearl: { lo1: { code: 'LO1', unitBase: 2000, openedAt: '2026-12-22T01:00:00Z', capacity: 2000, unit: 'g', chgBase: 2000, rev: 1 } }
  });

  const br = await chromium.launch();
  const trang = async () => {
    const c = await br.newContext({ viewport: { width: 420, height: 860 }, timezoneId: 'Asia/Ho_Chi_Minh' });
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
  const kho = async k => (await rest('GET', 'active_units_gieogieo/' + k)) || {};
  const bills = async () => { const y = (await rest('GET', 'orders_gieogieo')) || {}; return Object.values(y).flatMap(Object.values).flatMap(Object.values).flatMap(Object.values); };
  const cho = async (f, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await ngu(150); } return false; };

  await p.evaluate(() => { const g = window.toast; window.TB = []; window.toast = m => { TB.push(String(m)); g(m); }; typeof dongChao === 'function' && dongChao(); const d = $('m-dn'); d && d.classList.add('an'); duocBan = () => true; });
  const soBill = async () => (await bills()).filter(b => !b.boSungCua && b.trangThai !== 'huy').length;
  const tbCo = re => p.evaluate(r => TB.some(t => new RegExp(r).test(t)), re);
  const them = (id, n = 1) => p.evaluate(([id, n]) => { monDangChon = monOf(id); for (let i = 0; i < n; i++) themMon('M'); }, [id, n]);

  // ── Chuyển khoản ──


  const gy = () => p.evaluate(() => gyDs().map(x => ({ dai: x.dai, ngan: x.ngan, nut: x.nut, chips: (x.chips || []).map(c => c.label), an: x.an })));
  const bam = (khung, chu) => p.evaluate(([k, chu]) => { const b = [...document.querySelectorAll('#' + k + ' .gy-nut')].find(x => x.textContent.includes(chu)); if (b) b.click(); return !!b; }, [khung, chu]);
  const gioGon = () => p.evaluate(() => gio.map(l => ({ id: l.id, size: l.size, sl: l.sl, gia: l.gia, tp: (l.tops || []).map(t => t.id + 'x' + t.sl).join() })));
  await cho(async () => { await p.evaluate(() => { if (!gio.length) { monDangChon = monOf('ts'); themMon('M'); } }); return (await gy()).some(x => /nâng/i.test(x.dai)); });
  let ds = await gy();
  kiem('gợi ý nâng size theo cấu hình mặc định', ds.some(x => x.nut === 'Đổi size L' && /\+5\.000/.test(x.ngan)), ds);
  kiem('dải ở màn bán hiện một gợi ý, có nút', await p.evaluate(() => !!document.querySelector('#gy-ban .gy-nut')));
  await p.evaluate(() => moGio());
  await bam('gy-gio', 'Đổi size L');
  kiem('bấm đổi size: ly thành L, đúng giá', JSON.stringify(await gioGon()) === JSON.stringify([{ id: 'ts', size: 'L', sl: 1, gia: 35000, tp: '' }]), await gioGon());
  await them('txn');
  ds = await gy();
  kiem('topping theo cặp khai sẵn (món tặng topping thì không mời mua)', ds.some(x => x.chips.includes('Trân châu đen') && /Trà xanh nhài/.test(x.dai)) && !ds.some(x => x.chips.length && /Trà sữa/.test(x.dai)), ds);
  kiem('đã bỏ chiến dịch bán hàng: cấu hình cũ còn trên máy chủ cũng không gợi ý', !ds.some(x => /Thêm 1 ly L|Đủ rồi|Ngày hội/.test(x.dai)), ds);
  await p.evaluate(() => moGio());
  await ngu(500);
  const cao = () => p.evaluate(() => [$('gy-gio').querySelectorAll('.gy').length, Math.round($('gy-gio').getBoundingClientRect().height)]);
  const gon = await cao();
  if (process.env.ANH_DIR) await p.screenshot({ path: process.env.ANH_DIR + '/goiy_gio_gon.png' });
  kiem('giỏ: gợi ý gọn một dòng, có nút đếm số còn lại', gon[0] === 1 && gon[1] <= 56 && await p.evaluate(() => $('gy-gio').querySelector('.gy-x').textContent === '+1'), [gon, await p.evaluate(() => $('gy-gio').textContent)]);
  await p.evaluate(() => $('gy-gio').querySelector('.gy-x').click());
  kiem('bấm «+1»: bung đủ, có «Thu gọn»', (await cao())[0] === 2 && await p.evaluate(() => !!$('gy-gio').querySelector('.gy-gon')), await cao());
  await bam('gy-gio', 'Trân châu đen');
  kiem('bấm topping: thêm đúng ly', (await gioGon()).some(l => l.id === 'txn' && l.tp === 'tcdx1'), await gioGon());

  // ── Khách quen ──
  await p.evaluate(async () => { await NoiKho.st.collection('customers').doc('0911111111').set({ assist_profile: { orders: 4, ice: { rieng: 4 }, toppings: {}, sizes: {}, items: {} } }, { merge: true }); });
  await p.evaluate(() => { $('sdt').value = '0911111111'; timKhach(); });
  await cho(() => p.evaluate(() => !!khach));
  ds = await gy();
  kiem('khách quen: nhắc hỏi lại đá, không nổi ở màn bán', ds.some(x => x.an && /đá riêng/i.test(x.dai) && x.nut === 'Chỉnh đá') && !await p.evaluate(() => $('gy-ban').textContent.includes('chọn đá')), ds);
  const soTruoc = (await gy()).length;
  await p.evaluate(() => { moGio(); NoiKho.gyKhung(true); document.querySelector('#gy-gio .gy-x').click(); });
  kiem('bỏ qua: gợi ý đó không hiện lại trong đơn', !(await gy()).some(x => x.nut === 'Chỉnh đá'), [soTruoc, await gy()]);

  // ── Chốt đơn ──
  await p.evaluate(() => { dongLop('o-gio'); document.querySelectorAll('.lop.mo, .lop:not(.an)').forEach(e => e.id && e.id.startsWith('o-') && dongLop(e.id)); });
  await p.evaluate(() => xongDon('Tiền mặt', 0));
  await cho(async () => (await bills()).length === 1);
  const id = Object.keys((await rest('GET', 'orders_gieogieo'))).length && (await bills())[0];
  let log = null;
  await cho(async () => { log = await p.evaluate(async () => (await NoiKho.st.collection('sales_assist_logs_gieogieo').get()).docs.map(d => d.data())[0] || null); return !!log; });
  const c = log && log.suggestions;
  kiem('nhật ký gợi ý: nhận, bỏ qua, có tác dụng', !!log && log.billCode === id.billCode && log.accepted >= 2 && c.some(x => x.action === 'skipped') && c.some(x => x.kind === 'topping' && x.applied && x.chosen === 'Trân châu đen'), log);
  let kh = null;
  await cho(async () => { kh = await doc('customers', '0911111111'); return kh.assist_profile.orders === 5; });
  kiem('hồ sơ thói quen khách được cộng, giữ nguyên trường khác', kh.assist_profile.orders === 5 && kh.assist_profile.toppings.tcd === 1 && kh.name === 'Khách Thử' && kh.total_points !== undefined, kh);
  await p.evaluate(() => { khach = null; });
  await them('ts');
  kiem('đơn mới: gợi ý làm lại từ đầu', (await gy()).some(x => x.nut === 'Đổi size L'), await gy());

  // ── Quản lý tắt ──
  await rest('PATCH', 'sales_assist_config_gieogieo', { enabled: false });
  kiem('Quản lý tắt gợi ý: dải biến mất', await cho(async () => (await gy()).length === 0 && await p.evaluate(() => !$('gy-ban').textContent.trim())), await gy());

  console.log('\n' + dat + ' đạt, ' + loi + ' hỏng');
  await br.close(); web.close();
  process.exit(loi ? 1 : 0);
})().catch(e => { console.log('Error', e.stack || e.message); process.exit(1); });
