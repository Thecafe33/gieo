// Các lỗi nêu trong «Posgieo 2.0/REVIEW_NOI_ENGINE3_V34.md» (tiền, mất đơn, quà tặng, bổ sung bill, doanh thu, đăng xuất).
// Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../noi_kho/e2e_noi_review.js"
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
  const kho = async k => (await rest('GET', 'active_units_gieogieo/' + k)) || {};
  const bills = async () => { const y = (await rest('GET', 'orders_gieogieo')) || {}; return Object.values(y).flatMap(Object.values).flatMap(Object.values).flatMap(Object.values); };
  const cho = async (f, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await ngu(150); } return false; };

  await p.evaluate(() => { const g = window.toast; window.TB = []; window.toast = m => { TB.push(String(m)); g(m); }; typeof dongChao === 'function' && dongChao(); const d = $('m-dn'); d && d.classList.add('an'); duocBan = () => true; });
  const soBill = async () => (await bills()).filter(b => !b.boSungCua && b.trangThai !== 'huy').length;
  const tbCo = re => p.evaluate(r => TB.some(t => new RegExp(r).test(t)), re);
  const them = (id, n = 1) => p.evaluate(([id, n]) => { monDangChon = monOf(id); for (let i = 0; i < n; i++) themMon('M'); }, [id, n]);

  // ── Chuyển khoản ──
  await them('ts');
  await p.evaluate(() => moCK(tongCuoi(), ck => xongDon('Chuyển khoản', 0, ck)));
  const ma = await p.evaluate(() => { ckTuDong(); return CK && CK.ma; });
  await ngu(600);
  kiem('chuyển khoản: chạm dòng «đang chờ» không làm xong đơn', !!ma && await soBill() === 0 && await p.evaluate(() => gio.length === 1), [ma, await soBill()]);
  const ma2 = await p.evaluate(() => { const G = GieoData, a = G.laQuanCu, b = G.ckCode, c = G.daDangNhap; G.laQuanCu = () => false; G.ckCode = () => '02'; G.daDangNhap = () => true;
    const m = maCK(); G.laQuanCu = a; G.ckCode = b; G.daDangNhap = c; return [maCK(), m]; });
  kiem('mã chuyển khoản: GG01 giữ dạng cũ, quán khác chèn số quán', /^GG\d{10}$/.test(ma2[0]) && /^GG02\d{10}$/.test(ma2[1]), ma2);
  await rest('PUT', 'bank_confirmations/' + ma, { amount: 30000 });
  kiem('chuyển khoản: ngân hàng báo thì xong đơn', await cho(async () => await soBill() === 1 && await p.evaluate(() => gio.length === 0)), await soBill());

  // ── Lưu bill lỗi ──
  await ngu(1200);
  await p.evaluate(() => { window.sellGoc = UnitEngine.sale.sell; UnitEngine.sale.sell = async () => { throw new Error('máy không ghi được'); }; });
  await them('ts');
  await p.evaluate(() => { window.donTruoc = DON.length; window.ketQua = xongDon('Tiền mặt', 0); });
  kiem('lưu lỗi: hiện hộp báo, chưa báo thành công', await cho(() => p.evaluate(() => !$('o-xn').classList.contains('an') && $('o-xong').classList.contains('an'))));
  await p.evaluate(() => $('xn-khong').click());
  kiem('lưu lỗi rồi bỏ qua: giỏ còn nguyên, lịch sử không thêm đơn', await p.evaluate(async () => (await ketQua) === false && gio.length === 1 && DON.length === donTruoc) && await soBill() === 1);
  await p.evaluate(() => { window.ketQua = xongDon('Tiền mặt', 0); });
  await cho(() => p.evaluate(() => !$('o-xn').classList.contains('an')));
  await p.evaluate(() => { UnitEngine.sale.sell = sellGoc; $('xn-co').click(); });
  kiem('lưu lỗi rồi thử lại: đúng một bill, giỏ xoá', await p.evaluate(async () => (await ketQua) === true && gio.length === 0 && DON.length === donTruoc + 1) && await cho(async () => await soBill() === 2), await soBill());

  // ── Quà mua 5 tặng 1 ──
  await ngu(1200);
  await them('ts', 5);
  await p.evaluate(() => { moQua('km'); document.querySelector('#qua-ds .qua:not([disabled])').click(); xacQua(); });
  await ngu(500);
  const truoc = await p.evaluate(() => gio.filter(l => l.tang === 'km').length);
  await p.evaluate(() => { dongLop('o-qua'); doiSl(gio.find(l => !l.tang).k, -1); });
  const sau = await p.evaluate(() => ({ tang: gio.filter(l => l.tang === 'km').length, sl: soLy() }));
  kiem('quà: giảm còn 4 ly thì bỏ ly tặng', truoc === 1 && sau.tang === 0 && sau.sl === 4, [truoc, sau]);
  await p.evaluate(() => donMoi());

  // ── Bổ sung topping sau bill ──
  const lo = async () => (await kho('pearl')).lo1.unitBase;
  const truocBan = await lo();
  await them('ts', 2);
  await p.evaluate(async () => { await xongDon('Tiền mặt', 0); });
  kiem('bán 2 ly: trừ trân châu', await cho(async () => await lo() === truocBan - 40), [truocBan, await lo()]);
  const idDon = await p.evaluate(() => DON[0].id);
  await ngu(800);
  await p.evaluate(async id => { deId = id; veDe(); AD = { buoc: 3, ly: 1, tops: { tcd: 1 }, ht: 'TIỀN MẶT', dua: 10000 }; await xongAddon();}, idDon);
  const b = () => bills().then(x => x.find(o => (o.addons || []).length));
  kiem('bổ sung: ghi lên đơn (tổng, lần bổ sung, ly được thêm)', await cho(async () => { const o = await b(); return !!o && o.total === 65000 && o.addons.length === 1 && o.addons[0].amount === 5000 && o.addons[0].cashGiven === 10000 && o.itemsArray.length === 2 && o.itemsArray[1].toppings[0].addon === true; }), await b());
  kiem('bổ sung: trừ kho phần thêm', await cho(async () => await lo() === truocBan - 70), [truocBan - 70, await lo()]);
  await ngu(800);
  const d1 = await p.evaluate(id => { const d = donOf(id); return { tong: d.total, thu: tongDaThu(d), so: d.addons.length, dong: d.items.length, top: d.items.map(i => i.tops.length) }; }, idDon);
  kiem('bổ sung: lịch sử hiện đúng một lần, tổng đã thu 65.000đ', d1.tong === 60000 && d1.thu === 65000 && d1.so === 1 && d1.top.every(n => n === 0), d1);
  kiem('lượt trừ kho bổ sung không hiện thành bill', await p.evaluate(() => DON.length === new Set(DON.map(d => d.bill)).size));
  await p.reload();
  await p.waitForFunction(() => window.NoiKho && NoiKho.caSanSang && NoiKho.menuSanSang && NoiKho.donSanSang, null, { timeout: 30000 });
  await p.evaluate(() => { CA.tt = 'mo'; CA.buoc = 5; VIEC.dau = []; if (!CIN.length) CIN.push({ ten: 'Lan Thử', vao: Date.now() }); });   // bán cần ca đang mở, có người check-in
  await p.evaluate(() => { const g = window.toast; window.TB = []; window.toast = m => { TB.push(String(m)); g(m); }; typeof dongChao === 'function' && dongChao(); const d = $('m-dn'); d && d.classList.add('an'); duocBan = () => true; });
  await p.waitForFunction(id => DON.some(d => d.id === id), idDon);
  kiem('bổ sung: tải lại trang vẫn còn tiền bổ sung', await p.evaluate(id => tongDaThu(donOf(id)) === 65000, idDon));

  // ── Doanh thu theo món khớp tổng ngày (đơn có giảm qua App) ──
  await them('ts', 1); await them('txn', 1);
  await p.evaluate(async () => { app = true; await xongDon('Tiền mặt', 0); app = false; });
  await ngu(1000);
  await p.evaluate(() => { rvTab = 'today'; rvLoc = null; veRv(); });
  await ngu(1200);
  await p.evaluate(() => { veRv(); rvmTab = 'today'; veRvm(); });
  await ngu(1500);
  const dt = await p.evaluate(() => { veRvm(); const mon = [...document.querySelectorAll('#rvm-ds .hang')].map(h => Number(((h.lastElementChild.innerText.match(/([\d.]+)đ/) || [])[1] || '0').replace(/\./g, '')));
    return { tong: soNgay(khoaNgay(Date.now())).tong, mon: mon.reduce((a, x) => a + x, 0) }; });
  kiem('doanh thu theo món cộng lại đúng bằng tổng ngày', dt.tong > 0 && dt.tong === dt.mon, dt);

  // ── Huỷ đơn có bổ sung: hoàn cả hai lượt kho ──
  const truocHuy = await lo();
  await p.evaluate(async id => { await NoiKho.huyBill(donOf(id), 'thử'); }, idDon);
  kiem('huỷ bill: hoàn cả phần bổ sung', await cho(async () => await lo() === truocHuy + 70), [truocHuy, await lo()]);

  // ── Review lần 2 ──
  const moDon = async n => { await p.evaluate(() => donMoi()); await them('ts', n); await p.evaluate(async () => { await xongDon('Tiền mặt', 0); }); await ngu(900); return p.evaluate(() => DON[0].id); };
  const them1 = (id, ly) => p.evaluate(async ([id, ly]) => { deId = id; veDe(); AD = { buoc: 3, ly, tops: { tcd: 1 }, ht: 'TIỀN MẶT', dua: 5000 }; await xongAddon(); }, [id, ly]);
  const donTren = bill => bills().then(x => x.find(o => o.billCode === bill && !o.boSungCua));
  const billCua = id => p.evaluate(id => donOf(id).bill, id);
  const xoaDon = id => p.evaluate(async id => { deId = id; hoiXoaDon(); $('pin-nhap').value = MA_QL; $('xoa-ly').value = 'thử xoá'; xacPin(); }, id);

  // 02 · huỷ bị từ chối (đang cân mẻ) thì không hoàn topping
  let t0 = await lo(), id = await moDon(1);
  await them1(id, 0);
  await cho(async () => await lo() === t0 - 50);
  await rest('PUT', 'active_units_gieogieo/tea/__prepLock', { batchId: 'x', at: new Date().toISOString() });
  await ngu(800);
  let bill = await billCua(id);
  await xoaDon(id);
  await ngu(2500);
  kiem('huỷ bị từ chối: giữ nguyên đơn và cả phần bổ sung', await tbCo('Chưa xoá được bill') && await lo() === t0 - 50 && (await donTren(bill)).trangThai !== 'huy' && await p.evaluate(id => !!donOf(id), id), [await lo(), t0 - 50, (await donTren(bill)).trangThai]);
  await rest('DELETE', 'active_units_gieogieo/tea/__prepLock');
  await ngu(1200);
  await xoaDon(id);
  kiem('hết cân mẻ thì huỷ được, hoàn đủ cả hai lượt', await cho(async () => await lo() === t0), [t0, await lo()]);

  // 03 · hai lượt bổ sung cùng lúc: một được nhận, một bị từ chối rõ ràng
  t0 = await lo(); id = await moDon(2);
  const hai = await p.evaluate(async id => {
    const bs = k => ({ seq: k + 1, toppings: [{ id: 'tcd', name: 'Trân châu đen', qty: 1, price: 5000 }], amount: 5000, method: 'TIỀN MẶT', at: new Date(Date.now() + k).toISOString(), staff: '' });
    const r = await Promise.allSettled([0, 1].map(k => NoiKho.boSungBill(donOf(id), k, bs(k))));
    return r.map(x => x.status === 'fulfilled' ? 'được' : x.reason.message);
  }, id);
  bill = await billCua(id);
  await ngu(1500);
  let o = await donTren(bill);
  kiem('hai lượt cùng lúc: đúng một lượt ghi tiền, trừ kho một lần, lượt kia báo lỗi', hai.filter(x => x === 'được').length === 1 && hai.some(x => /thêm topping ở máy khác|vào đơn này/.test(x)) && o.total === 65000 && o.addons.length === 1 && await lo() === t0 - 70 && !o.bsKhoa, [hai, o.total, o.addons.length, await lo(), t0 - 70]);

  // 04 · đóng app sau khi ghi tiền, chưa kịp trừ kho: mở lại thì trừ đúng một lần, huỷ hoàn đủ
  t0 = await lo(); id = await moDon(1); bill = await billCua(id);
  await p.evaluate(() => { UnitEngine.sale.sell = async () => { throw new Error('giả lập đóng app'); }; });
  await them1(id, 0);
  o = await donTren(bill);
  kiem('gián đoạn: tiền đã ghi kèm mã lượt trừ kho, kho chưa trừ phần thêm', o.total === 35000 && !!o.addons[0].kho && await lo() === t0 - 20, [o.total, o.addons && o.addons[0], await lo()]);
  const moLai = async () => { await p.reload(); await p.waitForFunction(() => window.NoiKho && NoiKho.caSanSang && NoiKho.menuSanSang && NoiKho.donSanSang, null, { timeout: 30000 });
    await p.evaluate(() => { CA.tt = 'mo'; CA.buoc = 5; VIEC.dau = []; if (!CIN.length) CIN.push({ ten: 'Lan Thử', vao: Date.now() }); });
    await p.evaluate(() => { const g = window.toast; window.TB = []; window.toast = m => { TB.push(String(m)); g(m); }; typeof dongChao === 'function' && dongChao(); const d = $('m-dn'); d && d.classList.add('an'); duocBan = () => true; }); };
  await moLai();
  kiem('mở lại: trừ bù phần bổ sung', await cho(async () => await lo() === t0 - 50), [t0 - 50, await lo()]);
  await moLai(); await ngu(1500);
  kiem('mở lại lần nữa: không trừ hai lần', await lo() === t0 - 50, [t0 - 50, await lo()]);
  await p.evaluate(async id => { await NoiKho.huyBill(donOf(id), 'thử'); }, id);
  kiem('huỷ đơn sau gián đoạn: kho về đúng như trước khi bán', await cho(async () => await lo() === t0), [t0, await lo()]);

  // 05 · ghi bản lô lỗi thì chốt tồn phải báo lỗi, hết lỗi thì chạy lại xong
  await p.evaluate(() => donMoi());
  await moDon(1);
  const kq = await p.evaluate(async () => {
    const F = NoiKho.st, goc = F.runTransaction.bind(F);
    F.runTransaction = f => goc(t => f({ get: r => t.get(r), set: (...a) => t.set(...a), delete: r => t.delete(r), update: (r, d) => { if (/prep_batches/.test(r.path)) throw new Error('giả lập lỗi ghi lô'); return t.update(r, d); } }));
    const loi = await NoiKho.ketCa().then(() => '', e => e.message);
    F.runTransaction = goc;
    const sau = await NoiKho.ketCa().then(() => '', e => e.message);
    return { loi, sau };
  });
  kiem('lỗi ghi lô: chốt tồn báo lỗi, chạy lại khi hết lỗi thì xong', /chưa ghi được .*lô lo1/.test(kq.loi) && kq.sau === '' && (await doc('prep_batches_gieogieo', 'lo1')).qtyRemaining === await lo(), [kq, await lo(), (await doc('prep_batches_gieogieo', 'lo1')).qtyRemaining]);
  await p.evaluate(() => donMoi());

  // ── Đăng xuất khi còn đơn chưa gửi ──
  await p.evaluate(() => { donMoi(); window.pendGoc = UnitEngine.sale.pending; UnitEngine.sale.pending = async () => 1; hoiDangXuat(); });
  await p.evaluate(() => { $('pin-nhap').value = MA_QL; xacPin(); });
  await ngu(1500);
  kiem('đăng xuất: còn đơn chưa gửi thì không gỡ cửa hàng', await p.evaluate(() => !!localStorage.getItem('gieo_store_v1') && TB.some(t => /Chưa đăng xuất được/.test(t))), await p.evaluate(() => TB.slice(-3)));
  await p.evaluate(() => { UnitEngine.sale.pending = pendGoc; });

  // ── Cửa hàng ngừng hoạt động ──
  await p.evaluate(async () => { await NoiKho.st.collection('stores_gieogieo').doc('gg01').set({ name: 'Gieo Gieo 01', active: false }); window.dispatchEvent(new Event('online')); });
  await cho(() => p.evaluate(() => NoiKho.quanNgung === true));
  const n0 = await soBill();
  await them('ts');
  kiem('cửa hàng ngừng hoạt động: không bán được', await p.evaluate(async () => (await xongDon('Tiền mặt', 0)) === false && gio.length === 1) && await soBill() === n0);
  await p.evaluate(async () => { await NoiKho.st.collection('stores_gieogieo').doc('gg01').delete(); });

  console.log('\n' + dat + ' đạt, ' + loi + ' hỏng');
  await br.close(); web.close();
  process.exit(loi ? 1 : 0);
})().catch(e => { console.log('Error', e.stack || e.message); process.exit(1); });
