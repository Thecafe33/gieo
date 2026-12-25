// Vỏ Quản lý v7 ▸ Kho ▸ Cần xử lý: phiếu chờ, báo mất, lệch tem, vụ lệch — trên Firebase giả lập, đọc lại máy chủ sau mỗi thao tác.
// Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../noi_ql/e2e_ql_xl.js"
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

(async () => {
  await new Promise(r => web.listen(0, '127.0.0.1', r));
  const URL_ = 'http://127.0.0.1:' + web.address().port + '/Posgieo%202.0/chay_thu/thu_quanlygieo_moi_v8.html?kho=emu&rt=' + RT + '&fs=' + FS;
  await rest('PUT', '.settings/rules', fs.readFileSync(path.join(ROOT, 'tools/loi_ghi/rules_thu.json'), 'utf8'));
  await rest('DELETE', 'orders_gieogieo'); await rest('DELETE', 'active_units_gieogieo');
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
  await p.evaluate(async () => {
    const st = NoiQL.st, ghi = (t, id, d) => st.collection(t).doc(id).set(d);
    const gio = h => new Date(Date.now() + h * 3600e3).toISOString(), hom = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
    await ghi('stores_gieogieo', 'gg01', { name: 'Gieo Nguyễn Trãi', active: true, catalogReady: true });
    await ghi('inventory_items_gieogieo', 'milk', { name: 'Sữa <tươi>', unit: 'ml', trackingMode: 'unit', stockManaged: true, active: true, currentStock: 2000, minStock: 3000, costPerUnit: 30 });
    await ghi('inventory_items_gieogieo', 'sugar', { name: 'Đường', unit: 'g', trackingMode: 'none', stockManaged: true, active: true, currentStock: 500, minStock: 100, costPerUnit: 20 });
    await ghi('employees_gieogieo', 'e1', { fullName: 'Lan', active: true });
    await ghi('employees_gieogieo', 'e2', { fullName: 'Hà', active: true });
    const tem = (id, x) => ghi('stock_containers_gieogieo', id, { itemId: 'milk', itemName: 'Sữa <tươi>', unit: 'ml', baseQty: 1000, unitBase: 1000, trackingMode: 'unit', receivedAt: gio(-100), ...x });
    await tem('C1', { code: 'ST001', status: 'sealed' });
    await tem('C2', { code: 'ST002', status: 'sealed' });
    await ghi('stock_counts_gieogieo', 'K1', { createdAt: gio(-3), countedBy: 'Lan', status: 'pending_review', items: [{ itemId: 'sugar', itemName: 'Đường', unit: 'g', countMode: 'qty', expectedBase: 500, countedBase: 450, varianceBase: -50 }] });
    await ghi('stock_lost_reports_gieogieo', 'R1', { itemId: 'milk', itemName: 'Sữa <tươi>', code: 'ST002', containerId: 'C2', status: 'pending_review', reportedBy: 'Minh', createdAt: gio(-2) });
    await ghi('stock_anomalies_gieogieo', 'A1', { itemId: 'milk', itemName: 'Sữa <tươi>', unit: 'ml', qty: -2000, kind: 'stock_count', note: 'thiếu khi kiểm', businessDate: hom, createdAt: gio(-20) });
    await ghi('stock_anomalies_gieogieo', 'thieu_han_L9', { itemId: 'tc', itemName: 'Trân châu', unit: 'g', qty: 0, kind: 'thieu_han', note: 'Lô L9 chưa ghi hạn dùng', status: 'open', businessDate: hom, createdAt: gio(-1) });
    await ghi('stock_anomalies_gieogieo', 'thieu_han_L8', { itemId: 'tc', itemName: 'Trân châu', unit: 'g', qty: 0, kind: 'thieu_han', note: 'Lô L8 chưa ghi hạn dùng', status: 'open', businessDate: hom, createdAt: gio(-2) });
    // Đường: một dòng mở đã bù 30/100, một dòng đã bù hết, một dòng đã giải quyết → chỉ còn −70. Trà: toàn dòng đã xong → không phải việc.
    for (const [id, itemId, qty, status, bu] of [['B1', 'sugar', -100, 'open', 30], ['B2', 'sugar', -40, 'absorbed', 40], ['B3', 'sugar', -25, 'resolved', 0], ['B4', 'tra_x', -9, 'resolved', 0], ['B5', 'tra_x', -8, 'absorbed', 8]])
      await ghi('stock_anomalies_gieogieo', id, { itemId, itemName: itemId === 'sugar' ? 'Đường' : 'Trà X', unit: 'g', qty, kind: 'no_open_tem', note: 'dòng ' + id, status, absorbedQty: bu, businessDate: hom, createdAt: gio(-3) });
    await ghi('prep_batches_gieogieo', 'L1', { prepId: 'tc', prepName: 'Trân châu', batchCode: 'TC-01', unit: 'g', status: 'active', qtyInitial: 2000, qtyRemaining: 600, expiresAt: gio(-1), startedAt: gio(-6) });
    await ghi('duty_digests_gieogieo/_automation/cases', 'g1', { group: 'working', visible: true, assigneeMissing: true, title: 'Lô <L1> hết hạn', reason: 'Chưa có người nhận: Minh và Chi không trong ca.' });
    await ghi('alerts_gieogieo', 'handover_self_x', { type: 'handover_self_received', title: 'Một người vừa đóng ngày vừa nhận bàn giao', message: 'Lan tự nhận 200.000đ vì hôm đó chỉ có một người làm.', businessDate: hom, status: 'new', createdAt: gio(-1) });
    await ghi('duty_cases_gieogieo', 'D1', { type: 'btp', prepId: 'tc', prepName: 'Ly nhựa', unit: 'cái', variance: -34, value: 17000, status: 'contested', businessDate: hom, createdAt: gio(-12), usageEvents: 86, usageTotal: 96, countedBy: { name: 'Hà' }, contest: { by: 'Lan', reason: 'không đứng quầy', previousStatus: 'auto' }, allocations: [{ employeeId: 'e1', employeeName: 'Lan', share: 1, value: 17000 }], pool: [], history: [], revision: 0 });
  });
  await mo();

  const doc = async (ten, id) => p.evaluate(async ([ten, id]) => { const s = await NoiQL.st.collection(ten).doc(id).get(); return s.exists ? s.data() : null; }, [ten, id]);
  const cho = async f => { for (let i = 0; i < 60; i++) { if (await f()) return true; await ngu(200); } return false; };
  const chu = () => p.evaluate(() => $('noi').innerText);
  const pp = () => p.evaluate(() => $('pp-noi').innerText);
  const moHet = () => p.evaluate(() => { ['het', 'kk', 'tem', 'vu'].forEach(n => moSan['v_' + n] = true); ve(); });
  const bamViec = (chua, nhan) => p.evaluate(([chua, nhan]) => { const d = [...document.querySelectorAll('#noi .dong')].find(x => x.textContent.includes(chua)); [...d.querySelectorAll('button')].find(b => b.textContent.trim() === nhan).click(); }, [chua, nhan]);
  const bam = nhan => p.evaluate(nhan => [...$('pp-noi').querySelectorAll('button')].find(b => b.textContent.trim() === nhan).click(), nhan);

  await p.evaluate(() => { moTrang('kho'); khoTab = 'xl'; ve(); });
  await cho(async () => (await chu()).includes('Vụ lệch'));
  await moHet();
  let t = await chu();
  kiem('lệch tem: dòng chỉ nhờ kiểm lại không ghi «0 g không gắn được tem»', /cần kiểm lại tem \/ lô/.test(t) && !/(^|\D)0 g không gắn được tem/.test(t.replace(/-\d+/g, 'âm')), t.slice(0, 600));
  kiem('việc lấy từ dữ liệu thật', t.includes('Sữa <tươi> dưới ngưỡng') && t.includes('TC-01') && t.includes('Kiểm kho') && t.includes('Báo mất tem ST002') && t.includes('không gắn được tem') && t.includes('Vụ lệch: Ly nhựa') && !t.includes('SD015'), t);
  const giao = await p.evaluate(() => { moSan.v_giao = true; ve(); return document.querySelector('[data-gap="v_giao"]').innerText; });
  kiem('việc không ai trực: quản lý thấy «chưa có người nhận», tên lô được escape', /Chưa có người nhận: Lô <L1> hết hạn[\s\S]*Minh và Chi không trong ca/.test(giao), giao);
  kiem('một người tự nhận bàn giao: quản lý thấy', /Một người vừa đóng ngày vừa nhận bàn giao[\s\S]*Lan tự nhận 200\.000đ/.test(t), t);
  kiem('đường đủ hàng không bị kêu', !t.includes('Đường dưới ngưỡng'), t);
  kiem('số trên tab khớp số việc', await p.evaluate(() => VIEC.length) === 10, await p.evaluate(() => VIEC.length));
  kiem('lệch tem: chỉ cộng dòng còn mở, trừ phần đã bù; món đã xử lý hết không hiện', /Đường: -70 g không gắn được tem\s*Sổ lệch · 1 khoản/.test(t) && !t.includes('Trà X'), t.match(/Đường:[^\n]*\n[^\n]*/));

  // ── duyệt phiếu kiểm kho ──
  await bamViec('Kiểm kho', 'Xem & duyệt'); await ngu(200);
  kiem('xem trước khi duyệt', (await pp()).includes('450 g') && (await pp()).includes('Sổ 500'), await pp());
  await bam('Duyệt phiếu');
  kiem('duyệt: tồn đổi theo số đếm', await cho(async () => (await doc('inventory_items_gieogieo', 'sugar')).currentStock === 450 && (await doc('stock_counts_gieogieo', 'K1')).status === 'approved'), await doc('inventory_items_gieogieo', 'sugar'));

  // ── báo mất ──
  await ngu(600); await moHet();
  await bamViec('Báo mất tem ST002', 'Duyệt'); await ngu(200); await bam('Duyệt');
  kiem('duyệt báo mất: mã mất, tồn = tổng mã còn lại', await cho(async () => (await doc('stock_containers_gieogieo', 'C2')).status === 'lost' && (await doc('inventory_items_gieogieo', 'milk')).currentStock === 1000), [await doc('stock_containers_gieogieo', 'C2'), await doc('inventory_items_gieogieo', 'milk')]);

  // ── lệch tem ──
  await ngu(300); await moHet();
  await bamViec('Đường:', 'Mở sổ'); await ngu(200);
  kiem('sổ lệch: dòng đã xong tách riêng, dòng có số lệch không cho đóng tay', /dòng B1[\s\S]*đã bù 30[\s\S]*-70 g[\s\S]*Đã xử lý[\s\S]*dòng B2/.test(await pp()) && !(await pp()).includes('Đã kiểm'), await pp());
  await p.evaluate(() => dong());
  const soViec = () => p.evaluate(() => VIEC.length), truoc = await soViec();
  await bamViec('Trân châu: cần kiểm lại', 'Mở sổ'); await ngu(200);
  await bam('Đã kiểm');
  await cho(async () => (await doc('stock_anomalies_gieogieo', 'thieu_han_L9')).status === 'resolved'); await ngu(300);
  kiem('«Đã kiểm» từng dòng: dòng kia còn thì việc vẫn còn', (await doc('stock_anomalies_gieogieo', 'thieu_han_L8')).status === 'open' && await soViec() === truoc && /Đã xử lý[\s\S]*L9/.test(await pp()), [truoc, await soViec(), await pp()]);
  await bam('Đã kiểm');
  kiem('đóng dòng cuối: số việc giảm ngay', await cho(async () => await soViec() === truoc - 1 && !(await chu()).includes('Trân châu: cần kiểm lại')), [truoc, await soViec()]);
  await ngu(600); await moHet();
  await bamViec('không gắn được tem', 'Mở sổ'); await ngu(200);
  kiem('mở sổ lệch', (await pp()).includes('thiếu khi kiểm'), await pp());
  await p.evaluate(() => dong());

  // ── vụ lệch ──
  await bamViec('Vụ lệch: Ly nhựa', 'Xem bằng chứng'); await ngu(200);
  kiem('bằng chứng của vụ', (await pp()).includes('86 lượt') && (await pp()).includes('không đứng quầy'), await pp());
  await p.evaluate(() => dong());
  await bamViec('Vụ lệch: Ly nhựa', 'Phân lại'); await ngu(200);
  await p.fill('#pl-e1', '50'); await p.fill('#pl-e2', '50'); await p.fill('#pl-ly', 'cả hai cùng ca'); await p.click('#pl-luu');
  kiem('phân lại vụ lệch', await cho(async () => { const c = await doc('duty_cases_gieogieo', 'D1'); return c.status === 'manual' && c.allocations.length === 2; }), await doc('duty_cases_gieogieo', 'D1'));
  await ngu(500);
  kiem('xử lý xong thì biến khỏi danh sách', !(await chu()).includes('Vụ lệch: Ly nhựa'), await chu());

  // ── nút chuyển trang ──
  await moHet(); await bamViec('TC-01', 'Mở lô');
  kiem('mở lô từ việc', await cho(async () => (await pp()).includes('TC-01')), await pp());
  await p.evaluate(() => { dong(); khoTab = 'xl'; ve(); }); await moHet();
  await p.screenshot({ path: process.env.ANH || '/tmp/ql_xl.png' });
  await bamViec('Sữa <tươi> dưới ngưỡng', 'Đặt hàng'); await ngu(300);
  kiem('sang màn đặt hàng', (await chu()).includes('Đơn đặt hàng'), (await chu()).slice(0, 200));

  console.log(`\n${dat} đạt, ${loi} hỏng`);
  await br.close(); web.close();
  process.exit(loi ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
