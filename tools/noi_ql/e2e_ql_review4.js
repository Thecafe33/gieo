// Ca 04, 06–12 của REVIEW_NOI_ENGINE3_V34_LAN_4: vỏ Quản lý v7 trên Firebase giả lập.
// Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../noi_ql/e2e_ql_review4.js"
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

const vn = n => new Date(Date.now() + 7 * 3600000 - n * 86400000).toISOString().slice(0, 10);

(async () => {
  await new Promise(r => web.listen(0, '127.0.0.1', r));
  const URL_ = 'http://127.0.0.1:' + web.address().port + '/Posgieo%202.0/chay_thu/thu_quanlygieo_moi_v8.html?kho=emu&rt=' + RT + '&fs=' + FS;
  await rest('PUT', '.settings/rules', fs.readFileSync(path.join(ROOT, 'tools/loi_ghi/rules_thu.json'), 'utf8'));
  for (const n of ['orders_gieogieo', 'active_units_gieogieo', 'menu_togo_gieogieo', 'menu_gieogieo', 'toppings_gieogieo']) await rest('DELETE', n);
  await fetch(`http://127.0.0.1:${FS}/emulator/v1/projects/demo-gieo/databases/(default)/documents`, { method: 'DELETE' });

  const br = await chromium.launch();
  const c = await br.newContext({ viewport: { width: 420, height: 860 } });
  await c.route('**/*', route => {
    const u = route.request().url();
    if (u.startsWith('https://www.gstatic.com/firebasejs/')) return route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(SDK, u.split('/').pop())) });
    if (u.startsWith('http://127.0.0.1') || u.startsWith('ws://127.0.0.1') || u.startsWith('data:') || u.startsWith('about:')) return route.continue();
    return route.abort();
  });
  const p = await c.newPage();
  p.on('pageerror', e => { console.log('pageerror', e.message); loi++; });
  const mo = async () => { await p.goto(URL_); await p.waitForFunction(() => window.NoiQL); await p.evaluate(() => NoiQL.sanSang.then(() => true)); await ngu(500); };
  await mo();
  const HOM = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10), gio = h => new Date(Date.now() + h * 3600e3).toISOString();
  await p.evaluate(async ([HOM, truoc]) => {
    const st = NoiQL.st, ghi = (t, id, d) => st.collection(t).doc(id).set(d), at = new Date().toISOString();
    await ghi('stores_gieogieo', 'gg01', { name: 'Gieo Nguyễn Trãi', active: true, catalogReady: true, code: 'GG0001' });
    const nl = (name, unit, ton, them) => ({ name, unit, stockManaged: true, active: true, currentStock: ton, costPerUnit: 1, packagingUnits: [], ...them });
    await ghi('inventory_items_gieogieo', 'sugar', nl('Đường', 'g', 100, { trackingMode: 'none' }));
    await ghi('inventory_items_gieogieo', 'tea', nl('Trà', 'g', 3000, { trackingMode: 'unit', countUnitName: 'gói', packagingUnits: [{ name: 'gói', baseQty: 1000 }] }));
    for (const id of ['T1', 'T2', 'T3']) await ghi('stock_containers_gieogieo', id, { itemId: 'tea', itemName: 'Trà', code: id, status: 'sealed', trackingMode: 'unit', baseQty: 1000, unitBase: 1000, unit: 'g', receiveRefId: 'RECT', receivedAt: at });
    const phieu = (id, itemId, name, so, them) => ghi('receiving_records_gieogieo', id, { createdAt: at, receivedBy: 'Lan', poId: 'PO_' + id, lines: [{ itemId, name, unit: 'g', qtyGoodBase: so, receiveUnitName: 'g', receiveUnitFactor: 1, ...them }] });
    await phieu('RECS', 'sugar', 'Đường', 100); await phieu('RECT', 'tea', 'Trà', 3000, { receiveUnitName: 'gói', receiveUnitFactor: 1000 });
    for (const [id, itemId, so] of [['RECS', 'sugar', 100], ['RECT', 'tea', 3000]]) {
      await ghi('stock_transactions_gieogieo', 'tx_' + id, { itemId, type: 'RECEIVING', qty: so, referenceId: id, createdAt: at, businessDate: HOM });
      await ghi('purchase_orders_gieogieo', 'PO_' + id, { supplier: 'NCC', status: 'received', createdAt: at, lines: [{ itemId, unit: 'g', qtyExpectedBase: so, receivedGoodBase: so }] });
    }
  }, [HOM, gio(-3)]);
  await mo();
  const doc = (ten, id) => p.evaluate(async ([ten, id]) => { const s = await NoiQL.st.collection(ten).doc(id).get(); return s.exists ? s.data() : null; }, [ten, id]);
  const moi = ten => p.evaluate(async ten => (await NoiQL.st.collection(ten).get()).docs.map(d => ({ id: d.id, ...d.data() })), ten);
  const cho = async f => { for (let i = 0; i < 60; i++) { if (await f()) return true; await ngu(200); } return false; };
  const tom = async id => { const it = await doc('inventory_items_gieogieo', id === 'RECS' ? 'sugar' : 'tea'), t = await doc('stock_transactions_gieogieo', 'tx_' + id), r = await doc('receiving_records_gieogieo', id), po = await doc('purchase_orders_gieogieo', 'PO_' + id);
    return { ton: it.currentStock, so: t.qty, goc: t.correctedFromQty, phieu: r.lines[0].qtyGoodBase, lan: (r.corrections || []).length, po: po.lines[0].receivedGoodBase, lanPo: (po.corrections || []).length }; };

  await p.evaluate(() => moTrang('po'));
  await p.waitForFunction(() => window.suaPhieu && NoiQL.du.phieu && NoiQL.du.phieu.length === 2 && INVENTORY_ITEMS.length === 2);
  const moSua = id => p.evaluate(id => suaPhieu(id), id);
  const nhap = so => p.evaluate(so => { FIXREC_WIZ.soDung = so; FIXREC_WIZ.lyDo = 'gõ nhầm'; }, so);
  const apDung = () => p.evaluate(() => fixRecWizApply());
  const thuLai = async () => { await p.click('#sp-lai'); await p.click('#fixrecGo'); await ngu(900); };
  const dutSauKhiGhi = () => p.evaluate(() => { const l = UnitEngine.lifecycle, g = l.fixReceipt; l.fixReceipt = async (...a) => { l.fixReceipt = g; await g(...a); throw new Error('đứt mạng sau khi ghi'); }; });

  // ── 04 · thử lại không trừ lần hai ──
  await moSua('RECS'); await nhap('80'); await dutSauKhiGhi(); await apDung();
  let x = await tom('RECS');
  kiem('04 · lần đầu đứt sau khi ghi: kho, sổ, phiếu đã cùng là 80', x.ton === 80 && x.so === 80 && x.phieu === 80 && x.lan === 1, x);
  await thuLai(); x = await tom('RECS');
  kiem('04 · bấm «Thử lại»: vẫn 80, không trừ lần hai, đơn đặt cũng hạ đúng một lần', x.ton === 80 && x.so === 80 && x.lan === 1 && x.po === 80 && x.lanPo === 1, x);

  // ── 06 · sửa lần hai vẫn sửa được sổ ──
  await cho(() => p.evaluate(() => NoiQL.du.phieu.find(r => r.id === 'RECS').lines[0].qtyGoodBase === 80 && INVENTORY_ITEMS.find(i => i.id === 'sugar').currentStock === 80));
  await moSua('RECS'); await nhap('70'); await apDung(); x = await tom('RECS');
  kiem('06 · sửa lần hai 80 → 70: sổ 70, giữ số gốc 100', x.ton === 70 && x.so === 70 && x.goc === 100 && x.phieu === 70 && x.lan === 2 && x.po === 70, x);

  // ── 04 · có tem: 3 gói → 2 gói, đứt rồi bấm lại ──
  await moSua('RECT'); await nhap('2'); await dutSauKhiGhi(); await apDung(); await thuLai(); x = await tom('RECT');
  const tem = (await moi('stock_containers_gieogieo')).filter(t => t.status === 'voided').length;
  kiem('04 · dòng có tem: trừ đúng một gói, huỷ đúng một tem', x.ton === 2000 && x.so === 2000 && tem === 1 && x.po === 2000, [x, tem]);

  // ── 04 · màn sửa mở từ trước khi máy khác sửa → từ chối ──
  await moSua('RECS');
  await p.evaluate(async () => { const r = NoiQL.st.collection('receiving_records_gieogieo').doc('RECS'), d = (await r.get()).data();
    await r.update({ corrections: d.corrections.concat([{ op: 'may-khac' }]) }); });
  await nhap('60'); await apDung(); x = await tom('RECS');
  kiem('04 · phiếu đã đổi ở máy khác: không ghi gì', x.ton === 70 && x.so === 70 && x.phieu === 70, x);
  await p.evaluate(() => closeFixRecWizard());

  // ── 04 · nguyên liệu theo lô, lô đang mở (số đang dùng nằm ở RT) ──
  await rest('PUT', 'active_units_gieogieo/cacao/K1', { code: 'K1', unitBase: 800, capacity: 1000, unit: 'g', openedAt: new Date().toISOString() });
  await p.evaluate(async () => {
    const st = NoiQL.st, at = new Date().toISOString(), ghi = (t, id, d) => st.collection(t).doc(id).set(d);
    await ghi('inventory_items_gieogieo', 'cacao', { name: 'Cacao', unit: 'g', trackingMode: 'batch', stockManaged: true, active: true, currentStock: 800, costPerUnit: 1, packagingUnits: [] });
    await ghi('stock_containers_gieogieo', 'K1', { itemId: 'cacao', itemName: 'Cacao', code: 'K1', status: 'open', openedAt: at, trackingMode: 'batch', baseQty: 1000, unitBase: 800, unit: 'g', receiveRefId: 'RECL', receivedAt: at });
    await ghi('receiving_records_gieogieo', 'RECL', { createdAt: at, receivedBy: 'Lan', lines: [{ itemId: 'cacao', name: 'Cacao', unit: 'g', qtyGoodBase: 1000, receiveUnitName: 'g', receiveUnitFactor: 1 }] });
    await ghi('stock_transactions_gieogieo', 'tx_RECL', { itemId: 'cacao', type: 'RECEIVING', qty: 1000, referenceId: 'RECL', createdAt: at });
  });
  await cho(() => p.evaluate(() => NoiQL.du.phieu.some(r => r.id === 'RECL') && INVENTORY_ITEMS.some(i => i.id === 'cacao')));
  await moSua('RECL'); await nhap('900'); await dutSauKhiGhi(); await apDung(); await thuLai();
  const lo = [(await rest('GET', 'active_units_gieogieo/cacao/K1')).unitBase, (await doc('stock_containers_gieogieo', 'K1')).unitBase, (await doc('inventory_items_gieogieo', 'cacao')).currentStock];
  kiem('04 · lô đang mở: trừ đúng 100 một lần ở cả ba nơi', lo.every(v => v === 700), lo);

  // ── 07 · hai máy duyệt / từ chối cùng một phiếu kiểm ──
  const phieuKiem = (id, items) => p.evaluate(async ([id, items]) => NoiQL.st.collection('stock_counts_gieogieo').doc(id).set({ createdAt: new Date().toISOString(), countedBy: 'Lan', status: 'pending_review', items }), [id, items]);
  const dong = (itemId, lech) => ({ itemId, itemName: itemId, unit: 'g', countMode: 'qty', expectedBase: 70, countedBase: 70 + lech, varianceBase: lech });
  await phieuKiem('K1', [dong('sugar', -10)]);
  const kq = await p.evaluate(async () => (await Promise.allSettled([approveStockCount('K1'), rejectStockCount('K1')])).map(r => r.status === 'fulfilled' ? 'ok' : r.reason.message));
  const k1 = await doc('stock_counts_gieogieo', 'K1'), ton1 = (await doc('inventory_items_gieogieo', 'sugar')).currentStock;
  kiem('07 · duyệt và từ chối cùng lúc: chỉ một bên được, tồn khớp trạng thái', kq.filter(v => v === 'ok').length === 1 && ton1 === (k1.status === 'approved' ? 60 : 70), [kq, k1.status, ton1]);

  await phieuKiem('K2', [dong('sugar', -5), dong('chua_co', -1)]);
  const l1 = await p.evaluate(() => approveStockCount('K2').then(() => 'ok', e => e.message));
  const l2 = await p.evaluate(() => rejectStockCount('K2').then(() => 'ok', e => e.message));
  kiem('07 · duyệt dở dang thì không từ chối được nữa', /chưa điều chỉnh được/.test(l1) && /duyệt dở/.test(l2) && (await doc('stock_counts_gieogieo', 'K2')).status === 'pending_review', [l1, l2]);
  const truoc = (await doc('inventory_items_gieogieo', 'sugar')).currentStock;
  await p.evaluate(async () => NoiQL.st.collection('inventory_items_gieogieo').doc('chua_co').set({ name: 'x', unit: 'g', trackingMode: 'none', stockManaged: true, active: true, currentStock: 10, packagingUnits: [] }));
  await p.evaluate(() => approveStockCount('K2'));
  kiem('07 · duyệt lại: làm nốt dòng còn thiếu, dòng đã ghi không trừ lần hai', (await doc('inventory_items_gieogieo', 'sugar')).currentStock === truoc && (await doc('inventory_items_gieogieo', 'chua_co')).currentStock === 9 && (await doc('stock_counts_gieogieo', 'K2')).status === 'approved', [truoc, await doc('inventory_items_gieogieo', 'sugar')]);

  // ── 08 · lưu món / topping lỗi giữa chừng rồi bấm lại ──
  const loiMotLan = ten => p.evaluate(ten => { const g = window[ten]; window[ten] = async () => { window[ten] = g; throw new Error('mất mạng'); }; }, ten);
  const them = async nhom => { await p.evaluate(n => monThem(n), nhom); await p.evaluate(n => { monDoi(n, 0, 'ma', 'item:sugar'); }, nhom); await p.locator(`#tp-${nhom} .tp-dong input`).fill('10'); };
  await p.evaluate(() => { moTrang('mon'); monTab = 'mon'; ve(); }); await ngu(600);
  const nhapMon = async () => { await p.evaluate(() => { dong(); moMon(); }); await ngu(300);
    await p.fill('#mn-ten', 'Trà đường'); await p.fill('#mn-gM', '20000'); await them('M'); };
  await nhapMon();
  await loiMotLan('saveRecipe'); await p.click('#mon-luu'); await ngu(600);
  const menu = async () => Object.entries((await rest('GET', 'menu_togo_gieogieo')) || {});
  kiem('08 · công thức lỗi: quầy chưa thấy món', (await menu()).length === 0, await menu());
  await nhapMon(); await p.click('#mon-luu');
  kiem('08 · làm lại: đúng một món, có công thức', await cho(async () => (await menu()).length === 1) && !!(await doc('recipes_gieogieo', 'togo:' + (await menu())[0][0])), await menu());
  const nhapTop = async () => { await p.evaluate(() => { dong(); monTab = 'top'; ve(); moTop(); }); await ngu(300);
    await p.fill('#tp-ten', 'Sương sáo'); await p.fill('#tp-gia', '5000'); await p.fill('#tp-ra', '10'); await them('p'); };
  await nhapTop(); await loiMotLan('saveToppingRecipe'); await p.click('#mon-luu'); await ngu(600); await nhapTop(); await p.click('#mon-luu');
  const top = async () => Object.entries((await rest('GET', 'toppings_gieogieo')) || {});
  kiem('08 · topping lỗi rồi làm lại: chỉ một', await cho(async () => (await top()).length === 1), await top());

  // ── 09 · hai máy tạo cửa hàng cùng lúc ──
  const p2 = await c.newPage();
  p2.on('pageerror', e => { console.log('pageerror', e.message); loi++; });
  await p2.goto(URL_); await p2.waitForFunction(() => window.NoiQL); await p2.evaluate(() => NoiQL.sanSang.then(() => true));
  for (const [q, ten] of [[p, 'Gieo A'], [p2, 'Gieo B']]) { await q.evaluate(() => { dong(); moTrang('cai'); }); await ngu(600); await q.evaluate(() => caiThemQuan()); await q.fill('#cq-ten', ten); await q.fill('#cq-dc', 'đường ' + ten); }
  await Promise.all([p.click('#cai-luu'), p2.click('#cai-luu')]);
  await cho(async () => (await moi('stores_gieogieo')).filter(s => s.catalogReady).length === 3);
  const quan = await moi('stores_gieogieo');
  kiem('09 · hai máy cùng tạo: hai mã khác nhau, không ghi đè nhau', quan.length === 3 && ['Gieo A', 'Gieo B'].every(n => quan.some(s => s.name === n)) && new Set(quan.map(s => s.code)).size === 3, quan.map(s => [s.id, s.name, s.code]));
  await p2.close();

  // ── 10, 11, 12 · tra cứu ──
  const d = HOM.split('-');
  await rest('PUT', `orders_gieogieo/${d[0]}/${d[1]}/${d[2]}/b1`, { gui: 'g1', luc: Date.now(), ngay: HOM, trangThai: 'xong', tong: 30000, truKho: { btp: { pearl: { lo1: 30 } } } });
  await rest('PUT', 'active_units_gieogieo/pearl/lo1', { code: 'LO1', unitBase: 70, capacity: 100, unit: 'g' });
  await rest('PUT', 'active_units_gieogieo/pearl/lo2', { code: 'LO2', unitBase: 0, capacity: 100, unit: 'g' });
  await p.evaluate(async () => {
    const st = NoiQL.st, at = new Date().toISOString(), han = new Date(Date.now() + 86400e3).toISOString();
    await st.collection('prep_items_gieogieo').doc('pearl').set({ name: 'Trân châu', unit: 'g', currentStock: 100, active: true });
    for (const id of ['lo1', 'lo2']) await st.collection('prep_batches_gieogieo').doc(id).set({ prepId: 'pearl', prepName: 'Trân châu', batchCode: id.toUpperCase(), status: 'active', qtyInitial: 100, qtyRemaining: 100, unit: 'g', startedAt: at, expiresAt: han });
    await st.collection('receiving_records_gieogieo').doc('POS1').set({ createdAt: at, receivedBy: 'Minh', lines: [{ itemId: 'sugar', name: 'Đường', unit: 'cái', qtyGoodBase: 80 }] });
  });
  await mo();
  await p.evaluate(() => { moTrang('kho'); khoTab = 'tra'; traTab = 'lo'; loLoc = 'dang'; ve(); });
  const chu = () => p.evaluate(() => $('noi').innerText);
  await cho(async () => (await chu()).includes('LO2'));
  await ngu(600);
  let t = await chu();
  kiem('12 · lô hiện số đang chạy, kể cả 0', /70 g/.test(t) && /\b0 g/.test(t) && !/100 g\n/.test(t), t);
  await p.evaluate(() => { traTab = 'so'; soLoai = 'btp'; ve(); });
  kiem('10 · sổ bán thành phẩm có lượng bán theo bill', await cho(async () => (await chu()).includes('-30 g')), await chu());
  await p.evaluate(() => { soLoai = 'pn'; ve(); }); await ngu(300);
  t = await chu();
  kiem('11 · phiếu nhận từ POS hiện đúng 80', /80 g|80 cái/.test(t), t);

  console.log(dat + ' đạt, ' + loi + ' hỏng');
  await br.close(); web.close();
  process.exit(loi ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
