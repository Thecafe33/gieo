// Vỏ POS (v33; VO=v34 để thử bản mới) + lớp nối + engine3 trên Firebase giả lập. Đọc lại máy chủ sau mỗi thao tác.
// Sáu ca của REVIEW_NOI_ENGINE3_V34_LAN_3. Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../noi_kho/e2e_noi_review3.js"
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
  await chuan();

  // ── 06 · đơn chính huỷ được, kho topping đang bị khoá ──
  const d6 = await ban();
  // Đợi đơn lên tới máy chủ rồi mới thêm topping (thêm trước đó thì luật kho từ chối).
  await cho(async () => { const b = await p.evaluate(id => NoiKho.billCua(id), d6.id); return !!b && !!(await rest('GET', b.path)); });
  await p.evaluate(id => NoiKho.boSungBill(donOf(id), 0, { at: new Date().toISOString(), staff: 'Lan', itemName: 'Trà sữa Gieo', itemSize: 'M', seq: 1, totalCups: 1, amount: 5000, method: 'TIỀN MẶT', cashGiven: 5000, cashChange: 0, toppings: [{ id: 'thach', name: 'Thạch', qty: 1, price: 5000 }] }), d6.id);
  kiem('06 · chuẩn bị: topping đã trừ 30 ml', await cho(async () => (await kho('milk')).D.unitBase === 970), await kho('milk'));
  await rest('PUT', 'active_units_gieogieo/milk/__prepLock', { batchId: 'me-khac', at: Date.now() });
  await ngu(600);
  await huy(d6.id);
  await cho(async () => (await tb('đang chờ hoàn kho')).length > 0, 15000);
  const st6 = await p.evaluate(id => ({ con: DON.some(d => d.id === id), xoa: DA_XOA.length, loi: TB.filter(m => m.includes('Chưa xoá được')) }), d6.id);
  kiem('06 · báo đã huỷ, đang chờ hoàn kho topping; đơn không quay lại lịch sử', (await tb('đang chờ hoàn kho topping')).length === 1 && !st6.con && !st6.loi.length, [st6, await tb('hoàn kho')]);
  await rest('DELETE', 'active_units_gieogieo/milk/__prepLock');
  kiem('06 · mở khoá: tự hoàn đủ và báo', await cho(async () => (await kho('milk')).D.unitBase === 1000 && (await tb('Đã hoàn kho đủ')).length === 1, 40000), [await kho('milk'), await tb('hoàn kho')]);

  // ── 02 · ghi tiền bổ sung lỗi, tắt app, mở lại ──
  await p.evaluate(() => { const st = NoiKho.st, goc = st.collection.bind(st);
    st.collection = ten => { const c = goc(ten); if (ten !== 'daily_closings_gieogieo') return c; const d = c.doc.bind(c);
      c.doc = id => { const r = d(id); r.set = () => Promise.reject(new Error('mất mạng')); return r; }; return c; }; });
  await p.evaluate(async q => { Object.assign(BS, { on: true, ngay: new Date(q + 'T12:00:00').getTime(), tru: 'after', tien: 'after_close' }); }, HOM_QUA);
  await ban(); await p.evaluate(() => { BS.on = false; });
  await ngu(1500);
  const cl1 = await doc('daily_closings_gieogieo', HOM_QUA);
  kiem('02 · chuẩn bị: tiền chưa ghi được, việc còn lưu trên máy', !(cl1 && cl1.postCloseBills) && await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('gg_bo_sung_gg01') || '{}')).length === 1), cl1);
  await p.goto(WEB + '?kho=emu&rt=' + RT + '&fs=' + FS); await chuan();
  await cho(async () => !!((await doc('daily_closings_gieogieo', HOM_QUA)) || {}).postCloseBills);
  const cl2 = (await doc('daily_closings_gieogieo', HOM_QUA)) || {}, ds2 = Object.values(cl2.postCloseBills || {});
  kiem('02 · mở lại app: ngày cũ có đúng một khoản 30.000đ, còn tiền phải nộp', ds2.length === 1 && ds2[0].cash === 30000 && cl2.postCloseCashPending === true, cl2);
  await p.evaluate(q => NoiKho.st.collection('daily_closings_gieogieo').doc(q).set({ postCloseCashPending: false }, { merge: true }), HOM_QUA);
  await p.evaluate(() => NoiKho.lamViecCon && NoiKho.lamViecCon()); await ngu(500);
  kiem('02 · xong rồi thì không ghi lại (không bật lại «còn tiền phải nộp»)', (await doc('daily_closings_gieogieo', HOM_QUA)).postCloseCashPending === false
    && await p.evaluate(() => localStorage.getItem('gg_bo_sung_gg01') === '{}'), await doc('daily_closings_gieogieo', HOM_QUA));

  // ── 04 · chốt tồn lần đầu lỗi ghi mã, lần sau phải ghi lại ──
  await p.evaluate(() => NoiKho.ketCa());
  await p.evaluate(q => { Object.assign(BS, { on: true, ngay: new Date(q + 'T12:00:00').getTime(), tru: 'after', tien: 'in_close_count' }); }, HOM_QUA);
  await p.evaluate(async () => { monDangChon = monOf('txn'); themMon('M'); await xongDon('Tiền mặt', 0); BS.on = false; });
  await cho(async () => (await kho('bot')).C.unitBase === 990);
  await p.evaluate(() => { const st = NoiKho.st, goc = st.collection.bind(st); window.boLoi = () => { st.collection = goc; };
    st.collection = ten => { const c = goc(ten); if (ten !== 'stock_containers_gieogieo') return c; const d = c.doc.bind(c);
      c.doc = id => { const r = d(id); r.update = () => Promise.reject(new Error('mất mạng')); return r; }; return c; }; });
  const l1 = await p.evaluate(() => NoiKho.ketCa().then(() => '', e => e.message));
  await p.evaluate(() => boLoi());
  await p.evaluate(() => NoiKho.ketCa());
  const banSao = (await doc('stock_containers_gieogieo', 'C')).unitBase;
  kiem('04 · lần chốt sau ghi lại đúng bản sao tem', /chưa ghi được/.test(l1) && banSao === 990, { l1, banSao });

  // Một đơn bán bình thường trước khi đóng ngày — dùng cho ca huỷ đơn ở cuối.
  const idCu = await p.evaluate(async () => {
    monDangChon = monOf('ts'); themMon('M'); await xongDon('Chuyển khoản', 0, { ma: 'GGTHU00' });
    return (DON.find(x => x.ck === 'GGTHU00') || DON[0] || {}).id;
  });
  await cho(async () => (await bills()).some(x => x.bankOrderId === 'GGTHU00'));

  // ── 01 · màn thanh toán đang mở, máy khác đóng ngày ──
  const soBill = (await bills()).length;
  await p.evaluate(() => { monDangChon = monOf('ts'); themMon('M'); chonPT('cash'); });
  await fetch(`http://127.0.0.1:${FS}/v1/projects/demo-gieo/databases/(default)/documents/daily_closings_gieogieo/${HOM_NAY}?updateMask.fieldPaths=status`,
    { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { status: { stringValue: 'closed' } } }) });
  await p.waitForFunction(() => NoiKho.daDong === true || CA.tt === 'dong', null, { timeout: 8000 });
  const tm = await p.evaluate(async () => ({ x: await xongDon('Tiền mặt', 0), gio: gio.length, chan: $('chan-tieu').textContent }));
  await ngu(600);
  kiem('01 · đã đóng ngày: không ghi đơn tiền mặt, giỏ còn nguyên, hiện «Đã đóng ngày»', tm.x === false && tm.gio === 1 && tm.chan === 'Đã đóng ngày' && (await bills()).length === soBill, [tm, (await bills()).length, soBill]);
  await p.evaluate(() => { dongLop('o-chan'); chonPT('ck'); });
  kiem('01 · không mở được mã chuyển khoản sau khi đóng ngày', await p.evaluate(() => !CK && $('o-ck').classList.contains('an')), await p.evaluate(() => !!CK));
  const ck = await p.evaluate(async () => ({ x: await xongDon('Chuyển khoản', 0, { ma: 'GGTHU01' }), gio: gio.length }));
  await cho(async () => Object.keys((await doc('daily_closings_gieogieo', HOM_NAY)).postCloseBills || {}).length === 1);
  await cho(async () => (await bills()).some(x => x.bankOrderId === 'GGTHU01'));
  const clH = await doc('daily_closings_gieogieo', HOM_NAY), bCk = (await bills()).find(x => x.bankOrderId === 'GGTHU01');
  kiem('01 · tiền đã về: vẫn lưu bill dạng bổ sung để đối soát', ck.x === true && !!bCk && bCk.backfilled === true && Object.values(clH.postCloseBills)[0].bank === 30000, [ck, bCk, clH.postCloseBills]);

  // ── Đơn bán trước khi đóng ngày, thêm topping bằng chuyển khoản sau đó, rồi huỷ cả đơn ──
  const truoc = Object.keys((await doc('daily_closings_gieogieo', HOM_NAY)).postCloseBills).length;
  await p.evaluate(async id => { deId = id; veDe(); AD = { buoc: 3, ly: 0, tops: { tcd: 1 }, ht: 'CHUYỂN KHOẢN', dua: 5000 }; await xongAddon(); }, idCu);
  const co = await cho(async () => Object.keys((await doc('daily_closings_gieogieo', HOM_NAY)).postCloseBills).length === truoc + 1);
  kiem('topping CK sau đóng ngày: có khoản đối soát riêng', !!idCu && co, [idCu, (await doc('daily_closings_gieogieo', HOM_NAY)).postCloseBills]);
  await p.evaluate(async id => { await NoiKho.huyBill(donOf(id), 'quản lý'); }, idCu);
  const het = await cho(async () => Object.keys((await doc('daily_closings_gieogieo', HOM_NAY)).postCloseBills).length === truoc);
  kiem('huỷ cả đơn: khoản đối soát của topping cũng được gỡ, khoản khác giữ nguyên', het, (await doc('daily_closings_gieogieo', HOM_NAY)).postCloseBills);

  console.log(dat + ' đạt, ' + loi + ' hỏng');
  await br.close(); web.close();
  process.exit(loi ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
