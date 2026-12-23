// Bổ sung bill thiếu cho ngày đã kết ca: chọn ngày, tiền vào hồ sơ đóng ngày, giá vốn, xoá bill.
// Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../noi_kho/e2e_noi_bs.js"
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

  const ngayLui = n => new Date(Date.now() + 7 * 3600000 - n * 86400000).toISOString().slice(0, 10);
  const K2 = ngayLui(2), K1 = ngayLui(1), vn = k => k.split('-').reverse().join('/');
  const dong = k => doc('daily_closings_gieogieo', k);
  const dat_ = (c, id, d) => p.evaluate(async ([c, id, d]) => { await NoiKho.st.collection(c).doc(id).set(d); }, [c, id, d]);
  const soDong = (c, ref) => p.evaluate(async ([c, ref]) => (await NoiKho.st.collection(c).where('referenceId', '==', ref).get()).docs.map(d => d.data()), [c, ref]);
  const moBoSung = () => p.evaluate(() => { TB.length = 0; BS.on = false; moBs(); $('pin-nhap').value = MA_QL; xacPin(); });
  const billNgay = async k => { const [y, m, d] = k.split('-'); return Object.entries((await rest('GET', `orders_gieogieo/${y}/${m}/${d}`)) || {}).filter(([, o]) => !o.boSungCua && o.trangThai !== 'huy'); };
  const thu = async () => { await them('ts'); return p.evaluate(() => xongDon('Tiền mặt', 0)); };
  const xoaDon = id => p.evaluate(id => { deId = id; hoiXoaDon(); $('pin-nhap').value = MA_QL; $('xoa-ly').value = 'thử xoá'; xacPin(); }, id);
  const lo = async () => (await kho('tea')).A.unitBase;

  await moBoSung();
  kiem('chưa ngày nào kết ca: không vào chế độ bổ sung', await cho(() => tbCo('Chưa có ngày nào kết ca')) && !await p.evaluate(() => BS.on));

  await dat_('daily_closings_gieogieo', K2, { businessDate: K2, status: 'closed' });
  await dat_('daily_closings_gieogieo', K1, { businessDate: K1, status: 'open' });
  await moBoSung();
  kiem('ngày bổ sung = ngày gần nhất đã kết ca', await cho(() => p.evaluate(v => $('bs1-tieu').textContent.includes(v), vn(K2))), await p.evaluate(() => $('bs1-tieu').textContent));

  // ── Trước kết ca, bán sau kết ca ──
  await p.evaluate(() => { bsChonTru('before'); bsChonTien('after_close'); });
  const t0 = await lo();
  await thu();
  await cho(async () => (await billNgay(K2)).length === 1);
  const [id1, o1] = (await billNgay(K2))[0] || [];
  kiem('bill nằm ở ngày đã chọn, mang cờ bổ sung', !!o1 && o1.backfilled === true && o1.backfillMode === 'before_close' && o1.backfillCashTiming === 'after_close' && o1.date === vn(K2), o1);
  // manage chỉ tính lại lãi ngày cũ khi có dấu này (pl_dirty).
  const dauLai = async day => !!((((await doc('pl_dirty_gieogieo', 'gg01')) || {}).m || {})[day + '_' + day]);
  kiem('bán bù ghi dấu tính lại lãi ngày đó', await cho(() => dauLai(K2)), K2);
  // Đường manage đọc (bill_live.v2) phải thấy đúng bill quầy vừa ghi.
  await p.addScriptTag({ url: '/bill_live.v2.js' });
  const duongDoc = await p.evaluate(day => BillLive.gieo('orders_gieogieo', day).paths[0], K2);
  kiem('manage đọc đúng đường quầy ghi', Object.keys((await rest('GET', duongDoc)) || {}).length > 0, duongDoc);
  const e1 = await cho(async () => ((await dong(K2)).postCloseBills || {})[id1]);
  const h1 = await dong(K2);
  kiem('khoản nộp bổ sung vào hồ sơ đóng ngày', e1 && h1.postCloseBills[id1].cash === 30000 && h1.postCloseBills[id1].timing === 'after_close' && h1.postCloseCashPending === true && h1.status === 'closed', h1);
  kiem('nhắc nộp tiền chung với tiền bàn giao', await cho(() => tbCo('CHUNG với tiền bàn giao')));
  await cho(async () => (await soDong('stock_transactions_gieogieo', id1)).length >= 2);
  const nl1 = await soDong('stock_transactions_gieogieo', id1), tp1 = await soDong('prep_transactions_gieogieo', id1);
  kiem('trước kết ca: có dòng giá vốn, không đụng tồn', nl1.length >= 2 && tp1.length === 1 && nl1.concat(tp1).every(x => x.backfillNoStockEffect && x.businessDate === K2) && await lo() === t0, [nl1.length, tp1.length, await lo(), t0]);

  await xoaDon(id1 && await p.evaluate(() => DON.find(d => d.bs).id));
  await cho(async () => !((await dong(K2)).postCloseBills || {})[id1]);
  await cho(async () => (await soDong('stock_transactions_gieogieo', id1)).every(x => x.voided));
  kiem('xoá bill bổ sung: gỡ khoản tiền, huỷ dòng giá vốn, tồn giữ nguyên', !((await dong(K2)).postCloseBills || {})[id1]
    && (await soDong('stock_transactions_gieogieo', id1)).every(x => x.voided) && (await soDong('prep_transactions_gieogieo', id1)).every(x => x.voided) && await lo() === t0, await dong(K2));

  // ── Sau kết ca, tiền đã trong két ──
  await p.evaluate(() => { bsChonTru('after'); bsChonTien('in_close_count'); });
  await thu();
  await cho(async () => (await billNgay(K2)).length === 1);
  const [id2, o2] = (await billNgay(K2))[0] || [];
  await cho(async () => ((await dong(K2)).postCloseBills || {})[id2]);
  kiem('tiền đã trong két: trừ tồn, ghi loại giải thích lệch', !!o2 && o2.backfillMode === 'after_close' && ((await dong(K2)).postCloseBills || {})[id2]?.timing === 'in_close_count'
    && await cho(async () => await lo() === t0 - 10) && !(await soDong('stock_transactions_gieogieo', id2)).some(x => x.backfillNoStockEffect), [o2 && o2.backfillMode, await lo(), t0]);

  // ── Đọc lại từ máy chủ (ngày hôm qua) rồi xoá ──
  await dat_('daily_closings_gieogieo', K1, { businessDate: K1, status: 'closed' });
  await moBoSung();
  await cho(() => p.evaluate(v => $('bs1-tieu').textContent.includes(v), vn(K1)));
  await p.evaluate(() => { bsChonTru('before'); bsChonTien('after_close'); });
  await thu();
  await cho(async () => (await billNgay(K1)).length === 1);
  const [id3] = (await billNgay(K1))[0] || [];
  await cho(async () => ((await dong(K1)).postCloseBills || {})[id3] && (await soDong('stock_transactions_gieogieo', id3)).length >= 2);
  await ngu(800);
  await p.goto(WEB + '?kho=emu&rt=' + RT + '&fs=' + FS);
  await p.waitForFunction(() => window.NoiKho && NoiKho.donSanSang && NoiKho.menuSanSang, null, { timeout: 30000 });
  await p.evaluate(() => { const g = window.toast; window.TB = []; window.toast = m => { TB.push(String(m)); g(m); }; typeof dongChao === 'function' && dongChao(); const d = $('m-dn'); d && d.classList.add('an'); });
  await p.waitForFunction(() => DON.some(d => d.bs), null, { timeout: 15000 });
  const d3 = await p.evaluate(() => DON.find(d => d.bs));
  kiem('tải lại: đơn bổ sung giữ đúng «trước kết ca»', d3.bs.tru === 'before' && d3.bs.tien === 'after_close', d3.bs);
  await xoaDon(d3.id);
  await cho(async () => !((await dong(K1)).postCloseBills || {})[id3]);
  await cho(async () => (await soDong('stock_transactions_gieogieo', id3)).every(x => x.voided));
  kiem('tải lại rồi xoá: khoản tiền và giá vốn gỡ đủ', !((await dong(K1)).postCloseBills || {})[id3] && (await soDong('stock_transactions_gieogieo', id3)).every(x => x.voided) && (await billNgay(K1)).length === 0, await dong(K1));

  console.log('\n' + dat + ' đạt, ' + loi + ' hỏng');
  await br.close(); web.close();
  process.exit(loi ? 1 : 0);
})().catch(e => { console.log('Error', e.stack || e.message); process.exit(1); });
