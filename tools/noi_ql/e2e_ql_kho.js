// Vỏ Quản lý v7 ▸ Kho ▸ Danh mục: nguyên liệu, bán thành phẩm — trên Firebase giả lập, đọc lại máy chủ sau mỗi thao tác.
// Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../noi_ql/e2e_ql_kho.js"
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
  await p.fill('#cap-ten-0', 'gói'); await p.fill('#cap-n-0', '500'); await p.fill('#nl-gia', '10000'); await p.fill('#nl-min', '0.2');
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

  // ── KIT «1 Gói = 1 cái»: mở ra lưu lại không được mất quy cách ──
  await p.evaluate(async () => { await NoiQL.st.collection('inventory_items_gieogieo').doc('kit').set({ name: 'KIT thử', unit: 'cái', trackingMode: 'unit', stockManaged: true, active: true, currentStock: 5, minStock: 0, costPerUnit: 2640, countUnitName: '', packagingUnits: [{ name: 'Gói', baseQty: 1 }] }); });
  await cho(async () => (await chu()).includes('KIT thử'));
  await the('KIT thử', 'Sửa'); await ngu(300); await p.click('#nl-luu');
  await cho(async () => (await doc('inventory_items_gieogieo', 'kit')).staffCounts === true);
  const k = await doc('inventory_items_gieogieo', 'kit');
  kiem('quy cách «1 Gói = 1 cái» còn nguyên sau khi lưu', JSON.stringify(k.packagingUnits) === JSON.stringify([{ name: 'Gói', baseQty: 1 }]) && k.countUnitName === '' && k.costPerUnit === 2640, k);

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
  await p.evaluate(() => { dong(); suaTon('milk'); });
  await ngu(300);
  kiem('món có tem: không sửa được con số tổng, chỉ đường sang sửa theo mã', /quản lý bằng tem/.test(await pp()) && !(await p.evaluate(() => !!$('ton-moi'))) && (await doc('inventory_items_gieogieo', 'milk')).currentStock === 2000, await pp());
  await p.evaluate(() => { dong(); temCua('milk'); });
  kiem('xem tem của nguyên liệu', await cho(async () => (await pp()).includes('ST001')), await pp());
  await p.evaluate(() => dong());
  await the('Ly', 'Thêm thao tác'); await ngu(200); await p.click('#pp-noi .chon');
  kiem('ngừng sử dụng', await cho(async () => (await doc('inventory_items_gieogieo', 'cup')).active === false), await doc('inventory_items_gieogieo', 'cup'));
  // ── các ô thêm: quy cách khác, đơn vị đếm, tỉ trọng, bì gói, nhiều dụng cụ, bao bì ──
  await p.evaluate(async () => {
    const st = NoiQL.st;
    await st.collection('ingredient_original_packs_gieogieo').doc('bi2').set({ name: 'Chai 1 lít', variants: [{ id: 'm', label: 'Có nắp', tareG: 40 }] });
    for (let i = 2; i <= 6; i++) await st.collection('prep_vessels_gieogieo').doc('v' + i).set({ name: 'Ca ' + i, active: true, variants: [{ id: 'm', label: 'Mặc định', tareG: 100 }] });
  });
  await ngu(500);
  const bamChu = async nhan => { await p.evaluate(nhan => [...document.querySelectorAll('#pp-noi button')].find(b => b.textContent.trim().includes(nhan)).click(), nhan); await ngu(200); };
  const bat = async nhan => { await p.evaluate(nhan => document.querySelector(`#pp-noi .gat[aria-label="${nhan}"]`).click(), nhan); await ngu(200); };
  const chon = async (id, v) => { await p.evaluate(([id, v]) => { const x = $(id); x.value = v; x.dispatchEvent(new Event('change', { bubbles: true })); }, [id, v]); await ngu(200); };
  const theoTen = async ten => (await moi('inventory_items_gieogieo')).find(x => x.name === ten);

  await p.evaluate(() => moNl()); await ngu(300);
  const dv = async v => { await p.click(`#pp-noi button[data-dv="${v}"]`); await ngu(200); };
  const theoTem = () => p.evaluate(() => (document.querySelector('#pp-noi button[data-theo].on') || {}).dataset?.theo);
  await p.fill('#nl-name', 'Siro đào'); await dv('ml');
  kiem('ml chưa có tỉ trọng thì chưa cân được', await p.evaluate(() => !$('nl-bi') && !$('nl-dc')), await pp());
  await p.fill('#nl-tiTrong', '1.3'); await ngu(200);
  await p.fill('#cap-ten-0', 'chai'); await p.fill('#cap-n-0', '750'); await p.fill('#nl-gia', '75000');
  await bamChu('vào quy cách to hơn'); await p.fill('#cap-ten-1', 'thùng'); await p.fill('#cap-n-1', '12');
  kiem('quy cách to bọc quy cách nhỏ, có chuỗi quy đổi', await p.evaluate(() => !!document.querySelector('#pp-noi .boc .boc #cap-ten-0') && !document.querySelector('#pp-noi .boc .boc #cap-ten-1') && $('nl-chuoi').innerText === '1 thùng = 12 chai\n1 chai = 750 ml'), await p.evaluate(() => $('nl-chuoi').innerText));
  await p.fill('#cap-ten-0', 'chai nhựa');
  kiem('gõ tên quy cách thì mọi chỗ đổi theo ngay', await p.evaluate(() => $('nl-chuoi').innerText.includes('1 thùng = 12 chai nhựa') && $('pp-noi').innerText.includes('Mỗi chai nhựa một tem')) , await p.evaluate(() => $('nl-chuoi').innerText));
  await p.fill('#cap-ten-0', 'chai');
  await p.evaluate(() => nlDem(1)); await ngu(200);
  await p.evaluate(() => datNl('bi', 'bi2')); await ngu(200);
  kiem('vỏ gốc nằm trong hộp nhỏ nhất, có ví dụ cân', await p.evaluate(() => !!document.querySelector('#pp-noi .boc .boc .vo') && $('nl-vidu').innerText.includes('750 ml')), await pp());
  for (const t of ['Ca 3', 'Ca 2', 'Ca 4', 'Ca 5', 'Ca 6', 'Hộp 2 lít']) await p.evaluate(t => [...document.querySelectorAll('#nl-dc .the-anh button')].find(b => b.querySelector('b').textContent === t).click(), t);
  const cuon = await p.evaluate(async () => { const h = $('o-pp').firstElementChild; h.scrollTop = 200; const truoc = h.scrollTop; nlBoc(); nlBo(2); return [truoc, h.scrollTop]; });
  kiem('vẽ lại form không nhảy về đầu', cuon[0] > 0 && cuon[0] === cuon[1], cuon);
  await p.evaluate(() => { const h = $('o-pp').firstElementChild; h.scrollTop = 0; }); await ngu(2500);
  await p.setViewportSize({ width: 420, height: 2300 }); await ngu(200);   // chụp trọn form
  await p.screenshot({ path: (process.env.ANH2 || '/tmp/ql_kho_form.png').replace('.png', '_moi.png') });
  await p.setViewportSize({ width: 420, height: 860 });
  await p.click('#nl-luu');
  kiem('tạo nguyên liệu với các ô mới', await cho(async () => !!(await theoTen('Siro đào'))), await moi('inventory_items_gieogieo'));
  const sr = await theoTen('Siro đào');
  kiem('quy cách, đơn vị đếm, giá, tỉ trọng, bì gói', sr.packagingUnits.map(x => x.name + x.baseQty).join() === 'chai750,thùng9000' && sr.countUnitName === 'thùng' && sr.costPerUnit === 100 && sr.densityGPerMl === 1.3 && sr.originalPackId === 'bi2', sr);
  kiem('tối đa 5 dụng cụ, giữ thứ tự chọn', sr.vesselIds.join() === 'v3,v2,v4,v5,v6', sr.vesselIds);
  await ngu(500);
  await p.evaluate(id => moNl(id), sr.id); await ngu(300);
  kiem('mở lại: đúng lớp bọc, đơn vị đếm, chỗ nhập giá', await p.evaluate(() => $('cap-ten-0').value === 'chai' && $('cap-n-1').value === '12' && $('cap-ten-1').value === 'thùng' && $('nl-gia').value === '75000' && document.querySelectorAll('#pp-noi .vai button.on').length === 2), await p.evaluate(() => [$('cap-ten-0').value, $('cap-n-1').value, $('nl-gia').value]));
  await p.evaluate(() => nlMua(1)); await ngu(200);
  kiem('chuyển nhập giá lên thùng: giá quy đổi theo, không đổi giá vốn', await p.evaluate(() => $('nl-gia').value === '900000'), await p.evaluate(() => $('nl-gia').value));
  await p.evaluate(() => nlDem(-1)); await ngu(200); await p.click('#nl-luu');
  kiem('đếm theo đơn vị pha chế, giá vốn giữ nguyên', await cho(async () => { const x = await doc('inventory_items_gieogieo', sr.id); return x.countUnitName === '' && x.costPerUnit === 100 && x.packagingUnits[0].name === 'thùng'; }), await doc('inventory_items_gieogieo', sr.id));
  await ngu(500); await p.evaluate(id => moNl(id), sr.id); await ngu(300);
  await p.evaluate(() => nlBo(0)); await ngu(200);
  kiem('bỏ lớp trong: thùng chứa thẳng đơn vị pha chế, tổng không đổi', await p.evaluate(() => $('cap-ten-0').value === 'thùng' && $('cap-n-0').value === '9000' && $('nl-gia').value === '900000'), await p.evaluate(() => $('nl-chuoi').innerText));
  await p.evaluate(() => dong());

  await ngu(500); await p.evaluate(() => moNl()); await ngu(300);
  await p.fill('#nl-name', 'Túi đôi'); await dv('cái'); await p.fill('#cap-ten-0', 'xấp'); await p.fill('#cap-n-0', '100');
  await bat('Vật tư bao bì');
  kiem('bao bì không chọn được tem từng gói', (await theoTem()) === 'batch' && await p.evaluate(() => document.querySelector('#pp-noi button[data-theo="unit"]').disabled), await pp());
  await p.click('#nl-luu');
  kiem('tạo vật tư bao bì', await cho(async () => { const x = await theoTen('Túi đôi'); return x && x.isPackagingMaterial === true && x.trackingMode === 'batch' && x.stockManaged === true; }), await theoTen('Túi đôi'));
  await ngu(500); await p.evaluate(() => moNl()); await ngu(300);
  await p.fill('#nl-name', 'Đá viên'); await bat('Quản lý tồn kho'); await p.click('#nl-luu');
  kiem('không quản lý tồn: không tem, không đơn vị đếm', await cho(async () => { const x = await theoTen('Đá viên'); return x && x.stockManaged === false && x.trackingMode === 'none' && x.countUnitName === '' && !x.vesselIds.length; }), await theoTen('Đá viên'));

  // ── xoá hẳn ──
  const xoa = async id => { await ngu(400); await p.evaluate(id => { them3(id); }, id); await ngu(200); await bamChu('Xoá hẳn'); };
  await xoa('milk');
  kiem('còn tồn / đã có tem: không xoá', await cho(async () => (await pp()).includes('còn tồn')) && !!(await doc('inventory_items_gieogieo', 'milk')), await pp());
  await p.evaluate(() => dong());
  const da = await theoTen('Đá viên');
  await p.evaluate(async id => { await NoiQL.st.collection('recipes_gieogieo').doc('togo:x').set({ sizes: { M: [{ refType: 'item', itemId: id, qty: 1 }] } }); }, da.id);
  await xoa(da.id);
  kiem('đang nằm trong công thức: không xoá', await cho(async () => (await pp()).includes('công thức món')) && !!(await doc('inventory_items_gieogieo', da.id)), await pp());
  await p.evaluate(() => dong());
  const tui = await theoTen('Túi đôi');
  await xoa(tui.id);
  kiem('chưa dùng lần nào: hỏi lại trước khi xoá', await cho(async () => (await pp()).includes('chưa dùng lần nào')), await pp());
  await bamChu('Xoá hẳn');
  kiem('xoá được món tạo nhầm', await cho(async () => !(await doc('inventory_items_gieogieo', tui.id))), await doc('inventory_items_gieogieo', tui.id));

  // ── ảnh dụng cụ / bì ──
  await ngu(400); await p.evaluate(() => { dong(); dmTab = 'bi'; biTab = 'dc'; ve(); }); await ngu(300);
  const png = Buffer.from(await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 900; c.height = 700; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 900, 700); g.fillStyle = '#0c3f79'; g.fillRect(250, 150, 400, 450); return c.toDataURL('image/png').split(',')[1]; }), 'base64');
  await p.evaluate(() => moBi('DC', 'v2')); await ngu(300);
  await p.setInputFiles('#pp-noi .anh-o.to input', { name: 'a.png', mimeType: 'image/png', buffer: png }); await ngu(600);
  await p.setInputFiles('#pp-noi .bi-dong .anh-o input', { name: 'b.png', mimeType: 'image/png', buffer: png }); await ngu(600);
  await p.click('#bi-luu');
  kiem('lưu ảnh dụng cụ và ảnh phân loại (thu nhỏ, ≤ 140 KB)', await cho(async () => { const v = await doc('prep_vessels_gieogieo', 'v2'); return String(v.imageUrl).startsWith('data:image/jpeg') && v.imageUrl.length < 140 * 1024 && String(v.variants[0].imageUrl).startsWith('data:image/jpeg'); }), await doc('prep_vessels_gieogieo', 'v2'));
  await ngu(500);
  kiem('thẻ dụng cụ hiện ảnh', await p.evaluate(() => !!document.querySelector('#noi .oc.bi .oc-anh img') && !!document.querySelector('#noi .anh-nho')), await chu());
  await p.screenshot({ path: (process.env.ANH || '/tmp/ql_kho.png').replace('.png', '_bi.png') });
  await p.evaluate(() => { dmTab = 'nl'; ve(); });
  await ngu(500);
  await p.screenshot({ path: process.env.ANH || '/tmp/ql_kho.png' });
  await p.evaluate(() => { moNl('milk'); }); await ngu(400);
  await p.screenshot({ path: process.env.ANH2 || '/tmp/ql_kho_form.png' });

  console.log(`\n${dat} đạt, ${loi} hỏng`);
  await br.close(); web.close();
  process.exit(loi ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
