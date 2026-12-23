// Vỏ Quản lý v7 ▸ Kho ▸ Tra cứu & sổ: tem, lô, sổ, tìm mã — trên Firebase giả lập, đọc lại máy chủ sau mỗi thao tác.
// Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../noi_ql/e2e_ql_tra.js"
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
    const gio = h => new Date(Date.now() + h * 3600e3).toISOString();
    await ghi('stores_gieogieo', 'gg01', { name: 'Gieo Nguyễn Trãi', active: true, catalogReady: true });
    await ghi('inventory_items_gieogieo', 'milk', { name: 'Sữa', unit: 'ml', trackingMode: 'unit', stockManaged: true, active: true, currentStock: 2700, costPerUnit: 30 });
    await ghi('prep_items_gieogieo', 'tc', { code: 'CB01', name: 'Trân châu', unit: 'g', batchYield: 2000, batchInputs: [], currentStock: 600, costPerUnit: 10 });
    const tem = (id, x) => ghi('stock_containers_gieogieo', id, { itemId: 'milk', itemName: 'Sữa', unit: 'ml', baseQty: 1000, unitBase: 1000, trackingMode: 'unit', receivedAt: gio(-100), labelPrinted: true, ...x });
    await tem('C1', { code: 'ST001', status: 'open', openedAt: gio(-2), openedBy: 'Lan <x>', unitBase: 1000, expiresAt: gio(40) });
    await tem('C2', { code: 'ST002', status: 'sealed', labelPrinted: false });
    await tem('C3', { code: 'ST003', status: 'finished', finishedAt: gio(-5), finishedBy: 'Hà', needsReview: true, needsReviewReasons: ['Báo hết khi còn 42%'], unitBase: 0 });
    await tem('C4', { code: 'ST004', status: 'open', openedAt: gio(-60), openedBy: 'Lan', expiresAt: gio(-10) });
    await tem('C5', { code: 'ST005', status: 'finished', finishedAt: gio(-3), wasteBasis: 'don_vi_nguyen', unitBase: 0 });
    const lo = (id, x) => ghi('prep_batches_gieogieo', id, { prepId: 'tc', prepName: 'Trân châu', unit: 'g', qtyInitial: 2000, qtyRemaining: 600, unitBase: 600, startedAt: gio(-3), startedBy: 'Minh', ...x });
    await lo('L1', { batchCode: 'TC-01', status: 'active', expiresAt: gio(1) });
    await lo('L2', { batchCode: 'TC-02', status: 'used_up', usedUpAt: gio(-1), qtyRemaining: 0, unitBase: 0, expiresAt: gio(5) });
    await ghi('stock_transactions_gieogieo', 'S1', { type: 'RECEIVING', itemId: 'milk', qty: 4000, createdAt: gio(-100), staff: 'Lan' });
    await ghi('stock_transactions_gieogieo', 'S2', { type: 'WASTE', itemId: 'milk', qty: -300, createdAt: gio(-20), note: 'đổ ly' });
    await ghi('prep_transactions_gieogieo', 'P1', { type: 'PRODUCTION', prepId: 'tc', qty: 4000, createdAt: gio(-3) });
    await ghi('prep_transactions_gieogieo', 'P2', { type: 'WASTE', prepId: 'tc', qty: -200, createdAt: gio(-1) });
    await ghi('receiving_records_gieogieo', 'R1', { createdAt: gio(-100), receivedBy: 'Lan', lines: [{ itemId: 'milk', receivedGoodBase: 4000 }] });
    await ghi('stock_counts_gieogieo', 'K1', { createdAt: gio(-30), countedBy: 'Lan', status: 'approved', items: [{ itemId: 'milk', varianceBase: -50 }] });
  });
  await rest('PUT', 'active_units_gieogieo/milk', { C1: { unitBase: 700, openedAt: new Date(Date.now() - 7200000).toISOString(), code: 'ST001', capacity: 1000, baseQty: 1000 }, C4: { unitBase: 1000, openedAt: new Date(Date.now() - 216000000).toISOString(), code: 'ST004', capacity: 1000, baseQty: 1000 } });
  const ngay = (() => { const d = new Date(Date.now() + 7 * 3600e3 - 86400000); return d.toISOString().slice(0, 10); })(), [y, mm, dd] = ngay.split('-');
  await rest('PUT', `orders_gieogieo/${y}/${mm}/${dd}/b1`, { gui: 'g1', luc: Date.now() - 86400000, ngay, trangThai: 'xong', tong: 30000, truKho: { nl: { milk: { ml: 450 } } } });
  await mo();

  const doc = async (ten, id) => p.evaluate(async ([ten, id]) => { const s = await NoiQL.st.collection(ten).doc(id).get(); return s.exists ? s.data() : null; }, [ten, id]);
  const cho = async f => { for (let i = 0; i < 60; i++) { if (await f()) return true; await ngu(200); } return false; };
  const chu = () => p.evaluate(() => $('noi').innerText);
  const pp = () => p.evaluate(() => $('pp-noi').innerText);
  const loc = async (bien, v) => { await p.evaluate(([bien, v]) => { dong(); if (bien === 'temLoc') temLoc = v; if (bien === 'loLoc') loLoc = v; if (bien === 'traTab') traTab = v; if (bien === 'soLoai') soLoai = v; if (bien === 'soLoc') soLoc = v; ve(); }, [bien, v]); await ngu(150); };
  const bam = nhan => p.evaluate(nhan => [...$('pp-noi').querySelectorAll('button')].find(b => b.textContent.trim() === nhan).click(), nhan);

  await p.evaluate(() => { moTrang('kho'); khoTab = 'tra'; ve(); });
  kiem('đọc xong sổ', await cho(async () => (await chu()).includes('Cần xem lại 1')), (await chu()).slice(0, 200));
  let t = await chu();
  kiem('đếm theo nhóm, không còn mã ví dụ', t.includes('Quá hạn 1') && t.includes('Chưa dán 1') && t.includes('Đang mở 2') && t.includes('Đã báo hết 2') && !t.includes('SD015'), t.slice(0, 300));
  await loc('temLoc', 'dang'); t = await chu();
  kiem('tem đang mở lấy phần còn thật (RT)', t.includes('700 ml') && t.includes('Lan <x>'), t.slice(0, 500));

  // ── sửa lượng còn ──
  await p.evaluate(() => moMa('C1')); await ngu(200); await bam('Sửa lượng còn'); await ngu(200);
  await p.fill('#tem-so', '650'); await p.fill('#tem-ly', 'cân lại'); await p.click('#tem-luu');
  kiem('sửa phần còn qua engine', await cho(async () => (await rest('GET', 'active_units_gieogieo/milk/C1/unitBase')) === 650), await pp());
  await ngu(600);
  await loc('temLoc', 'xem');
  await p.evaluate(() => [...document.querySelectorAll('#noi .oc button')].find(b => b.textContent.trim() === 'Đã xem').click());
  kiem('đánh dấu đã xem', await cho(async () => (await doc('stock_containers_gieogieo', 'C3')).needsReview === false), await doc('stock_containers_gieogieo', 'C3'));
  await p.evaluate(() => moMa('C5')); await ngu(300); await bam('Khôi phục'); await ngu(200); await bam('Khôi phục');
  kiem('khôi phục gói báo hết oan', await cho(async () => (await doc('stock_containers_gieogieo', 'C5')).status === 'sealed'), await doc('stock_containers_gieogieo', 'C5'));

  // ── lô ──
  await loc('traTab', 'lo'); t = await chu();
  kiem('lô đang dùng, sắp hết hạn', t.includes('TC-01') && t.includes('Sắp hết hạn') && t.includes('600 g'), t.slice(0, 500));
  await p.evaluate(() => moLo('L1')); await ngu(200); await bam('Sửa hạn'); await ngu(200);
  const mai = (() => new Date(Date.now() + 7 * 3600e3 + 86400000).toISOString().slice(0, 16))();
  await p.fill('#lo-han', mai); await p.click('#lo-luu');
  kiem('sửa hạn lô', await cho(async () => Date.parse((await doc('prep_batches_gieogieo', 'L1')).expiresAt) > Date.now() + 20 * 3600e3), await doc('prep_batches_gieogieo', 'L1'));
  await ngu(400);
  await p.evaluate(() => moLo('L1')); await ngu(200); await bam('Sửa sản lượng'); await ngu(200);
  await p.fill('#lo-so', '2100'); await p.fill('#lo-ly', 'cân sai'); await p.click('#lo-luu');
  kiem('sửa sản lượng mẻ: còn = còn + phần chênh', await cho(async () => { const b = await doc('prep_batches_gieogieo', 'L1'); return b.qtyInitial === 2100 && b.qtyRemaining === 700; }), await doc('prep_batches_gieogieo', 'L1'));
  await ngu(600);
  await p.evaluate(() => moLo('L2')); await ngu(200); await bam('Khôi phục lô'); await ngu(200);
  await p.fill('#lo-con', '150'); await p.click('#lo-luu');
  kiem('khôi phục lô báo hết nhầm', await cho(async () => { const b = await doc('prep_batches_gieogieo', 'L2'); return b.status === 'active' && b.qtyRemaining === 150; }), await doc('prep_batches_gieogieo', 'L2'));
  await ngu(600);
  await loc('loLoc', 'bo'); t = await chu();
  kiem('tỷ lệ bỏ tính từ sổ', t.includes('%') && t.includes('30 ngày') && !t.includes('6,2%'), t.slice(0, 400));

  // ── sổ ──
  await loc('traTab', 'so'); t = await chu();
  kiem('sổ NL có nhận, hao và lượng bán từ bill', t.includes('+4.000 ml') && t.includes('-300 ml') && t.includes('-450 ml') && t.includes('theo bill'), t.slice(0, 900));
  await loc('soLoc', 'hao'); t = await chu();
  kiem('lọc hao hụt', t.includes('-300 ml') && !t.includes('+4.000 ml'), t.slice(0, 500));
  await loc('soLoc', 'all'); await loc('soLoai', 'pn'); t = await chu();
  kiem('phiếu nhận', t.includes('4.000 ml') && t.includes('Phiếu nhận'), t.slice(0, 400));
  await loc('soLoai', 'kk'); t = await chu();
  kiem('kiểm kho', t.includes('Đã duyệt') && t.includes('lệch 1 món'), t.slice(0, 400));
  await loc('soLoai', 'btp'); t = await chu();
  kiem('sổ bán thành phẩm', t.includes('+4.000 g'), t.slice(0, 500));

  // ── tìm ──
  await p.evaluate(() => timKho('st00')); await ngu(400);
  kiem('tìm mã tem', (await p.evaluate(() => $('kq-tim').innerText)).includes('ST001'), await p.evaluate(() => $('kq-tim').innerText));
  await p.evaluate(() => timKho('')); await loc('traTab', 'tem'); await loc('temLoc', 'dang');
  await p.screenshot({ path: process.env.ANH || '/tmp/ql_tra.png' });
  await loc('traTab', 'so'); await loc('soLoai', 'nl');
  await p.screenshot({ path: process.env.ANH2 || '/tmp/ql_so.png' });

  console.log(`\n${dat} đạt, ${loi} hỏng`);
  await br.close(); web.close();
  process.exit(loi ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
