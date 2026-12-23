// Vỏ Quản lý v7 ▸ Đặt hàng: đơn đặt, phiếu nhận, sửa phiếu, gợi ý — trên Firebase giả lập, đọc lại máy chủ sau mỗi thao tác.
// Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../noi_ql/e2e_ql_po.js"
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
  await rest('DELETE', 'orders_gieogieo'); await rest('DELETE', 'active_units_gieogieo');
  await fetch(`http://127.0.0.1:${FS}/emulator/v1/projects/demo-gieo/databases/(default)/documents`, { method: 'DELETE' });
  // Bill engine3 10 ngày trước: mỗi ngày dùng 1.500 ml sữa (chỉ nằm ở bill, không có sổ kho).
  for (let n = 1; n <= 10; n++) {
    const d = vn(n), [y, m, dd] = d.split('-');
    await rest('PUT', `orders_gieogieo/${y}/${m}/${dd}/b${n}`, { gui: 'g' + n, luc: Date.now() - n * 86400000, ngay: d, trangThai: 'xong', tong: 30000, truKho: { nl: { milk: { M1: 1500 } } } });
  }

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
  await p.evaluate(async ([hom]) => {
    const st = NoiQL.st, at = new Date().toISOString();
    const ghiCho = async (quan, ten, id, d) => GieoData.collFor(ten, quan).doc(id).set(d);
    await st.collection('stores_gieogieo').doc('gg01').set({ name: 'Gieo Nguyễn Trãi', active: true, catalogReady: true });
    await st.collection('stores_gieogieo').doc('gg02').set({ name: 'Gieo <Lê Lợi>', active: true, catalogReady: true });
    const nl = (name, unit, dv, gia, ton, min, them) => ({ name, unit, trackingMode: 'unit', stockManaged: true, active: true, currentStock: ton, minStock: min, costPerUnit: gia, countUnitName: dv, packagingUnits: [{ name: dv, baseQty: 1000 }], ...them });
    await ghiCho('gg01', 'inventory_items_gieogieo', 'milk', nl('Sữa', 'ml', 'hộp', 30, 2000, 3000));
    await ghiCho('gg01', 'inventory_items_gieogieo', 'tea', nl('Trà', 'g', 'gói', 180, 5000, 0));
    const tem = (id, item, them) => ghiCho('gg01', 'stock_containers_gieogieo', id, { itemId: item, itemName: item, code: id, status: 'sealed', trackingMode: 'unit', baseQty: 1000, unitBase: 1000, ...them });
    for (const id of ['M1', 'M2']) await tem(id, 'milk');
    for (const id of ['T1', 'T2', 'T3']) await tem(id, 'tea', { receiveRefId: 'REC1' });
    for (const id of ['T4', 'T5']) await tem(id, 'tea');
    await ghiCho('gg01', 'receiving_records_gieogieo', 'REC1', { poId: 'PO2', supplier: 'Trà Phương Nam', staff: 'Lan', createdAt: at,
      lines: [{ itemId: 'tea', name: 'Trà', unit: 'g', qtyGoodBase: 3000, orderUnitName: 'gói', orderUnitFactor: 1000 }] });
    await ghiCho('gg01', 'stock_transactions_gieogieo', 'RX1', { type: 'RECEIVING', itemId: 'tea', qty: 3000, referenceId: 'REC1', businessDate: hom, createdAt: at });
    const dong = (itemId, name, unit, dv, dat, nhan) => ({ itemId, name, unit, orderUnitName: dv, orderUnitFactor: 1000, qtyExpectedOrder: dat / 1000, qtyExpectedBase: dat, receivedGoodBase: nhan, receivedDamagedBase: 0 });
    await ghiCho('gg01', 'purchase_orders_gieogieo', 'PO1', { supplier: 'Đại lý <sữa>', status: 'pending', createdAt: at, lines: [dong('milk', 'Sữa', 'ml', 'hộp', 2000, 0)] });
    await ghiCho('gg01', 'purchase_orders_gieogieo', 'PO2', { supplier: 'Trà Phương Nam', status: 'partial', createdAt: '2026-12-20T00:00:00Z', lines: [dong('tea', 'Trà', 'g', 'gói', 4000, 3000)] });
    await ghiCho('gg01', 'expenses_gieogieo', 'po_pay_1', { source: 'po_payment', purchaseOrderId: 'PO2', amount: 500000, status: 'approved' });
    await ghiCho('gg02', 'purchase_orders_gieogieo', 'PO9', { supplier: 'Chỉ của quán hai', status: 'pending', createdAt: at, lines: [] });
  }, [vn(0)]);
  await mo();

  const doc = async (ten, id, quan) => p.evaluate(async ([ten, id, quan]) => { const s = await GieoData.collFor(ten, quan || 'gg01').doc(id).get(); return s.exists ? s.data() : null; }, [ten, id, quan]);
  const moi = async (ten, quan) => p.evaluate(async ([ten, quan]) => (await GieoData.collFor(ten, quan || 'gg01').get()).docs.map(d => ({ id: d.id, ...d.data() })), [ten, quan]);
  const chu = () => p.evaluate(() => $('noi').innerText);
  const cho = async f => { for (let i = 0; i < 60; i++) { if (await f()) return true; await ngu(200); } return false; };
  const bamHoi = nhan => p.evaluate(nhan => [...document.querySelectorAll('#pp-noi .nut')].find(b => b.textContent.trim() === nhan).click(), nhan);
  const theDon = (id, nhan) => p.evaluate(([id, nhan]) => [...document.querySelectorAll(`.the[data-don="${id}"] button`)].find(b => b.textContent.includes(nhan) || b.getAttribute('aria-label') === nhan).click(), [id, nhan]);

  let t = await chu();
  kiem('không còn số ví dụ của vỏ', !/Cty Sữa Đà Lạt|Bao bì Minh Phát/.test(t), t.slice(0, 300));
  kiem('đơn thật hiện đúng: thiếu, đã trả', t.includes('Đại lý <sữa>') && t.includes('Thiếu 1 gói') && t.includes('Đã trả 500.000đ'), t.slice(0, 600));
  kiem('chỉ thấy đơn của quán đang chọn', !t.includes('Chỉ của quán hai'), t.slice(0, 200));

  // ── gợi ý ──
  kiem('gợi ý: thấy lượng bán trong bill engine3', await cho(async () => /Cần mua · \d/.test(await p.evaluate(() => $('gy-the')?.innerText || ''))), await p.evaluate(() => $('gy-the')?.innerText));
  const gyc = await p.evaluate(() => $('gy-the').innerText);
  kiem('gợi ý: sữa cần mua nhiều hộp', /Sữa[\s\S]*?\d+ hộp/.test(gyc.split('Đủ, không')[0]), gyc);
  const truoc = (await moi('purchase_orders_gieogieo')).length;
  await p.evaluate(() => [...document.querySelectorAll('#gy-the button')].find(b => b.textContent.includes('Tạo đơn')).click());
  await ngu(300); await p.click('#d-tao');
  kiem('tạo đơn từ gợi ý', await cho(async () => (await moi('purchase_orders_gieogieo')).length === truoc + 1), await moi('purchase_orders_gieogieo'));
  const po = (await moi('purchase_orders_gieogieo')).find(x => !['PO1', 'PO2'].includes(x.id));
  kiem('đơn từ gợi ý đúng quy cách, đang chờ', po && po.status === 'pending' && po.lines[0].itemId === 'milk' && po.lines[0].orderUnitFactor === 1000 && po.lines[0].qtyExpectedBase === po.lines[0].qtyExpectedOrder * 1000, po);

  // ── tạo tay, đổi giá ──
  await p.evaluate(() => moDon()); await ngu(300);
  await p.evaluate(() => { suaDong(0, 'itemId', 'milk'); });
  await p.fill('#d-ncc', 'Đại lý mới'); await p.fill('#d-sl0', '3'); await p.fill('#d-gia0', '33000');
  kiem('nhắc giá đổi', (await p.evaluate(() => $('bg0').textContent)).includes('Tăng 3.000đ/hộp'), await p.evaluate(() => $('bg0').textContent));
  await p.click('#d-tao');
  kiem('đơn đổi giá: giá mới vào nguyên liệu và lịch sử giá', await cho(async () => (await doc('inventory_items_gieogieo', 'milk')).costPerUnit === 33) && (await moi('price_history_gieogieo')).some(x => x.itemId === 'milk' && Number(x.newPrice ?? x.price) === 33), [await doc('inventory_items_gieogieo', 'milk'), await moi('price_history_gieogieo')]);
  const po2 = (await moi('purchase_orders_gieogieo')).find(x => x.supplier === 'Đại lý mới');
  kiem('đơn đổi giá ghi giá trên dòng', po2 && po2.lines[0].priceChanged === true && po2.lines[0].unitPriceBase === 33 && po2.lines[0].qtyExpectedBase === 3000, po2);

  // ── huỷ ──
  await theDon('PO1', 'Huỷ đơn'); await ngu(200); await bamHoi('Huỷ đơn');
  kiem('huỷ đơn', await cho(async () => (await doc('purchase_orders_gieogieo', 'PO1')).status === 'cancelled'), await doc('purchase_orders_gieogieo', 'PO1'));

  // ── sửa phiếu nhận: 3 gói → 2 gói ──
  await theDon('PO2', 'Sửa số đã nhận'); await ngu(400);
  t = await chu();
  kiem('phiếu của đơn: 3 gói, 3 tem', t.includes('Nhận 3 gói') && t.includes('3 tem'), t.slice(0, 400));
  await p.evaluate(() => document.querySelector('.the[data-phieu="REC1"] button').click());
  await p.waitForSelector('#sp-so');
  await p.fill('#sp-so', '2'); await p.fill('#sp-ly', 'gõ nhầm 3 thay vì 2');
  kiem('xem trước: huỷ 1 tem', (await p.evaluate(() => $('sp-hq').textContent)).includes('huỷ 1 tem'), await p.evaluate(() => $('sp-hq').textContent));
  await p.click('#sp-tiep'); await p.click('#fixrecGo');
  kiem('sửa phiếu: tồn trà 5.000 → 4.000', await cho(async () => (await doc('inventory_items_gieogieo', 'tea')).currentStock === 4000), await doc('inventory_items_gieogieo', 'tea'));
  const temSau = await moi('stock_containers_gieogieo');
  kiem('sửa phiếu: một tem nguyên seal bị huỷ', temSau.filter(x => x.receiveRefId === 'REC1' && x.status === 'voided').length === 1, temSau);
  kiem('sửa phiếu: phiếu, sổ, đơn cùng đổi', await cho(async () => (await doc('receiving_records_gieogieo', 'REC1')).lines[0].qtyGoodBase === 2000
    && (await doc('stock_transactions_gieogieo', 'RX1')).qty === 2000 && (await doc('purchase_orders_gieogieo', 'PO2')).lines[0].receivedGoodBase === 2000), [await doc('receiving_records_gieogieo', 'REC1'), await doc('purchase_orders_gieogieo', 'PO2')]);

  // ── đóng đơn thiếu ──
  await p.evaluate(() => { poTab = 'don'; ve(); }); await ngu(300);
  await theDon('PO2', 'Đóng đơn'); await ngu(200); await bamHoi('Đóng đơn');
  kiem('đóng đơn thiếu', await cho(async () => (await doc('purchase_orders_gieogieo', 'PO2')).status === 'closed'), await doc('purchase_orders_gieogieo', 'PO2'));

  // ── màn đã nối ở file khác ──
  await p.evaluate(() => moTrang('cai'));
  kiem('Cài đặt không còn số ví dụ của vỏ', !(await chu()).includes('7KD2QF') && !(await chu()).includes('M4P9XA'), (await chu()).slice(0, 200));
  await p.evaluate(() => moTrang('po'));

  // ── đổi điểm bán ──
  await Promise.all([p.waitForNavigation(), p.evaluate(() => { quan = 1; ve(true); })]);
  await p.evaluate(() => NoiQL.sanSang.then(() => true)); await ngu(800);
  t = await chu();
  kiem('chọn GG02: chỉ đơn quán hai', t.includes('Chỉ của quán hai') && !t.includes('Đại lý mới'), t.slice(0, 300));
  await Promise.all([p.waitForNavigation(), p.evaluate(() => { quan = -1; ve(true); })]);
  await p.evaluate(() => NoiQL.sanSang.then(() => true)); await ngu(800);
  t = await chu();
  kiem('xem tất cả: đơn cả hai quán, không có gợi ý', t.includes('Chỉ của quán hai') && t.includes('Đại lý mới') && !t.includes('Gợi ý đặt'), t.slice(0, 300));
  await p.evaluate(() => [...document.querySelectorAll('#noi button')].find(b => b.textContent.includes('Đơn đặt hàng mới')).click()); await ngu(300);
  kiem('xem tất cả: bấm tạo đơn thì bắt chọn điểm', (await p.evaluate(() => $('pp-tieu').textContent)) === 'Chọn điểm bán' && (await p.evaluate(() => $('pp-noi').textContent)).includes('Gieo <Lê Lợi>'), await p.evaluate(() => $('pp-tieu').textContent));
  await p.screenshot({ path: process.env.ANH || '/tmp/ql_po.png' });

  console.log(`\n${dat} đạt, ${loi} hỏng`);
  await br.close(); web.close();
  process.exit(loi ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
