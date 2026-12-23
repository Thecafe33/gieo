// Vỏ Quản lý v7 ▸ Kho ▸ Danh mục: nguyên liệu, bán thành phẩm — trên Firebase giả lập, đọc lại máy chủ sau mỗi thao tác.
// Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../noi_ql/e2e_ql_kho.js"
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
    await ghi('stores_gieogieo', 'gg01', { name: 'Gieo Nguyễn Trãi', active: true, catalogReady: true });
    await ghi('inventory_items_gieogieo', 'milk', { name: 'Sữa <tươi>', unit: 'ml', trackingMode: 'unit', stockManaged: true, active: true, currentStock: 2000, minStock: 3000, costPerUnit: 30,
      countUnitName: 'hộp', packagingUnits: [{ name: 'hộp', baseQty: 1000 }, { name: 'thùng', baseQty: 12000 }], openShelfLifeHours: 48, originalPackId: 'bi1', densityGPerMl: 1.03 });
    await ghi('inventory_items_gieogieo', 'cup', { name: 'Ly', unit: 'cái', trackingMode: 'none', stockManaged: true, active: true, currentStock: -5, minStock: 10, costPerUnit: 500, packagingUnits: [] });
    await ghi('stock_containers_gieogieo', 'M1', { itemId: 'milk', code: 'ST001', status: 'sealed', trackingMode: 'unit', baseQty: 1000, unitBase: 1000 });
    await ghi('prep_vessels_gieogieo', 'v1', { name: 'Hộp 2 lít', tareWeight: 180 });
  });
  await mo();

  const doc = async (ten, id) => p.evaluate(async ([ten, id]) => { const s = await NoiQL.st.collection(ten).doc(id).get(); return s.exists ? s.data() : null; }, [ten, id]);
  const moi = async ten => p.evaluate(async ten => (await NoiQL.st.collection(ten).get()).docs.map(d => ({ id: d.id, ...d.data() })), ten);
  const cho = async f => { for (let i = 0; i < 60; i++) { if (await f()) return true; await ngu(200); } return false; };
  const chu = () => p.evaluate(() => $('noi').innerText);
  const pp = () => p.evaluate(() => $('pp-noi').innerText);
  const the = (ten, nhan) => p.evaluate(([ten, nhan]) => { const t = [...document.querySelectorAll('#noi .oc')].find(x => x.querySelector('.oc-ten').textContent.includes(ten)); [...t.querySelectorAll('button')].find(b => b.textContent.trim() === nhan || b.getAttribute('aria-label') === nhan).click(); }, [ten, nhan]);

  await p.evaluate(() => moTrang('kho')); await ngu(300);
  let t = await chu();
  kiem('nguyên liệu thật, không còn số ví dụ', t.includes('Sữa <tươi>') && t.includes('2 hộp') && !t.includes('Trân châu khô'), t.slice(0, 400));
  kiem('đếm dưới ngưỡng và âm', /1\s*Dưới ngưỡng/.test(t) && /1\s*Âm/.test(t), t.slice(0, 200));

  // ── tạo nguyên liệu ──
  await p.evaluate(() => moNl()); await ngu(300);
  await p.fill('#nl-name', 'Đường cát');
  await p.evaluate(() => datNl('trackingMode', 'none'));
  await p.fill('#nl-qcTen', 'gói'); await p.fill('#nl-qcHe', '500'); await p.fill('#nl-gia', '10000'); await p.fill('#nl-min', '100');
  await p.click('#nl-luu');
  kiem('tạo nguyên liệu', await cho(async () => (await moi('inventory_items_gieogieo')).some(x => x.name === 'Đường cát')), await moi('inventory_items_gieogieo'));
  const d = (await moi('inventory_items_gieogieo')).find(x => x.name === 'Đường cát');
  kiem('giá quy về đơn vị pha chế, có quy cách, tồn 0', d && d.costPerUnit === 20 && d.countUnitName === 'gói' && d.packagingUnits[0].baseQty === 500 && d.currentStock === 0 && d.minStock === 100 && d.unit === 'g', d);
  kiem('có mốc giá gốc', await cho(async () => (await moi('price_history_gieogieo')).some(x => x.itemId === d.id && x.price === 20)), await moi('price_history_gieogieo'));

  // ── sửa: đổi giá, giữ các trường form không có ──
  await the('Sữa <tươi>', 'Sửa'); await ngu(300);
  kiem('tiêu đề popup hiện đúng tên', await p.evaluate(() => $('pp-tieu').textContent) === 'Sữa <tươi>', await p.evaluate(() => $('pp-tieu').textContent));
  await p.fill('#nl-gia', '33000'); await p.click('#nl-luu');
  kiem('sửa giá', await cho(async () => (await doc('inventory_items_gieogieo', 'milk')).costPerUnit === 33), await doc('inventory_items_gieogieo', 'milk'));
  const m = await doc('inventory_items_gieogieo', 'milk');
  kiem('giữ quy cách khác, tỉ trọng, mẫu bì, hạn sau mở', m.packagingUnits.some(x => x.name === 'thùng') && m.densityGPerMl === 1.03 && m.originalPackId === 'bi1' && m.openShelfLifeHours === 48 && m.currentStock === 2000, m);
  kiem('mốc giá đổi ghi 30 → 33', (await moi('price_history_gieogieo')).some(x => x.itemId === 'milk' && x.price === 33 && x.oldPrice === 30), await moi('price_history_gieogieo'));

  // ── bán thành phẩm ──
  await p.evaluate(() => { dmTab = 'btp'; ve(); moBtp(); }); await ngu(300);
  await p.fill('#btp-name', 'Kem sữa');
  await p.evaluate(() => dongBtp(0, 'itemId', 'milk'));
  await p.fill('#btp-sl0', '1000'); await p.fill('#btp-yield', '900');
  kiem('tính giá mẻ ngay trên form', (await pp()).includes('33.000đ'), await pp());
  await p.click('#btp-luu');
  kiem('tạo bán thành phẩm', await cho(async () => (await moi('prep_items_gieogieo')).length === 1), await moi('prep_items_gieogieo'));
  const bt = (await moi('prep_items_gieogieo'))[0];
  kiem('đúng mã, công thức, giá/đơn vị', bt.code === 'CB01' && bt.batchInputs[0].itemId === 'milk' && bt.batchInputs[0].qty === 1000 && Math.abs(bt.costPerUnit - 33000 / 900) < 1e-6 && bt.currentStock === 0, bt);
  await ngu(500);
  await the('Kem sữa', 'Sửa'); await ngu(300);
  await p.fill('#btp-yield', '1000'); await p.click('#btp-luu');
  kiem('đổi sản lượng: ghi lịch sử công thức', await cho(async () => (await moi('prep_recipe_history_gieogieo')).some(x => x.prepId === bt.id && x.oldBatchYield === 900 && x.newBatchYield === 1000)), await moi('prep_recipe_history_gieogieo'));

  // ── đổi giá nguyên liệu lan sang BTP ──
  await p.evaluate(() => { dmTab = 'nl'; ve(); }); await ngu(300);
  await the('Sữa <tươi>', 'Sửa'); await ngu(300); await p.fill('#nl-gia', '40000'); await p.click('#nl-luu');
  kiem('giá BTP tính lại theo giá mới', await cho(async () => Math.abs((await doc('prep_items_gieogieo', bt.id)).costPerUnit - 40) < 1e-6), await doc('prep_items_gieogieo', bt.id));

  // ── sửa tồn, tem, lịch sử, ngừng dùng ──
  await ngu(500);
  await the('Ly', 'Sửa tồn'); await ngu(300);
  await p.fill('#ton-moi', '80'); await p.fill('#ton-ly', 'đếm lại'); await p.click('#ton-luu');
  kiem('sửa tồn món không tem', await cho(async () => (await doc('inventory_items_gieogieo', 'cup')).currentStock === 80), await doc('inventory_items_gieogieo', 'cup'));
  kiem('có dòng điều chỉnh trong sổ kho', (await moi('stock_transactions_gieogieo')).some(x => x.itemId === 'cup' && x.type === 'ADJUSTMENT' && x.qty === 85), await moi('stock_transactions_gieogieo'));
  await ngu(500);
  await the('Ly', 'Lịch sử');
  kiem('lịch sử hiện dòng vừa chỉnh', await cho(async () => (await pp()).includes('+85')), await pp());
  await p.evaluate(() => { dong(); temCua('milk'); });
  kiem('xem tem của nguyên liệu', await cho(async () => (await pp()).includes('ST001')), await pp());
  await p.evaluate(() => dong());
  await the('Ly', 'Thêm thao tác'); await ngu(200); await p.click('#pp-noi .chon');
  kiem('ngừng sử dụng', await cho(async () => (await doc('inventory_items_gieogieo', 'cup')).active === false), await doc('inventory_items_gieogieo', 'cup'));
  await ngu(500);
  await p.screenshot({ path: process.env.ANH || '/tmp/ql_kho.png' });
  await p.evaluate(() => { moNl('milk'); }); await ngu(400);
  await p.screenshot({ path: process.env.ANH2 || '/tmp/ql_kho_form.png' });

  console.log(`\n${dat} đạt, ${loi} hỏng`);
  await br.close(); web.close();
  process.exit(loi ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
