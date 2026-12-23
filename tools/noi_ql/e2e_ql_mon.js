// Vỏ Quản lý v7 ▸ Món & ưu đãi: món, công thức, topping — trên Firebase giả lập, đọc lại máy chủ sau mỗi thao tác.
// Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../noi_ql/e2e_ql_mon.js"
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
  await rest('PUT', 'menu_togo_gieogieo', { m1: { name: 'Sữa <tươi> đường đen', type: 'Latte', color: '#1a5276', priceM: 30000, priceL: 38000, giuLai: 'x' } });
  await rest('PUT', 'toppings_gieogieo', { t1: { name: 'Trân châu', price: 5000, priceTogo: 6000 } });
  await mo();
  await p.evaluate(async () => {
    const st = NoiQL.st, ghi = (t, id, d) => st.collection(t).doc(id).set(d);
    await ghi('stores_gieogieo', 'gg01', { name: 'Gieo Nguyễn Trãi', active: true, catalogReady: true });
    await ghi('inventory_items_gieogieo', 'milk', { name: 'Sữa tươi', unit: 'ml', active: true, costPerUnit: 30, currentStock: 0 });
    await ghi('inventory_items_gieogieo', 'sugar', { name: 'Đường', unit: 'g', active: true, costPerUnit: 20, currentStock: 0 });
    await ghi('recipes_gieogieo', 'togo:m1', { sizes: { M: [{ refType: 'item', itemId: 'milk', qty: 100 }], L: [{ itemId: 'milk', qty: 150 }] } });
  });
  await mo();

  const doc = async (ten, id) => p.evaluate(async ([ten, id]) => { const s = await NoiQL.st.collection(ten).doc(id).get(); return s.exists ? s.data() : null; }, [ten, id]);
  const dem = async ten => p.evaluate(async ten => (await NoiQL.st.collection(ten).get()).size, ten);
  const cho = async f => { for (let i = 0; i < 60; i++) { if (await f()) return true; await ngu(200); } return false; };
  const chu = () => p.evaluate(() => $('noi').innerText);
  const pp = () => p.evaluate(() => $('pp-noi').innerText);
  const bam = (khung, nhan) => p.evaluate(([khung, nhan]) => [...$(khung).querySelectorAll('button')].find(b => b.textContent.trim().includes(nhan)).click(), [khung, nhan]);
  const chon = (sel, v) => p.evaluate(([sel, v]) => { const s = document.querySelector(sel); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); }, [sel, v]);

  await p.evaluate(() => { moTrang('mon'); monTab = 'mon'; ve(); });
  await cho(async () => (await chu()).includes('đường đen'));
  // chọn một điểm: «Tất cả» chỉ để xem
  let t = await chu();
  kiem('thẻ món lấy từ menu thật', t.includes('Sữa <tươi> đường đen') && t.includes('30.000') && t.includes('38.000') && !t.includes('Trà sữa Gieo'), t);
  kiem('giá vốn tính từ công thức', t.includes('3.000đ') && t.includes('10%'), t);
  await p.screenshot({ path: process.env.ANH || '/tmp/ql_mon.png' });

  // ── sửa giá không đụng công thức ──
  await bam('noi', 'Sửa'); await ngu(300);
  await p.fill('#mn-gM', '32000'); await p.click('#mon-luu');
  kiem('sửa giá: giữ trường khác, công thức không ghi lại', await cho(async () => (await rest('GET', 'menu_togo_gieogieo/m1')).priceM === 32000) && (await rest('GET', 'menu_togo_gieogieo/m1')).giuLai === 'x' && await dem('recipe_history_gieogieo') === 0, await rest('GET', 'menu_togo_gieogieo/m1'));

  // ── đổi công thức: có mốc lịch sử ──
  await ngu(500); await bam('noi', 'Sửa'); await ngu(300);
  await p.locator('#tp-M input').first().fill('120');
  await p.evaluate(() => monThem('M'));
  await chon('#tp-M .tp-dong:nth-child(2) select', 'item:sugar');
  await p.locator('#tp-M .tp-dong:nth-child(2) input').fill('10');
  t = await pp();
  kiem('giá vốn nhảy theo khi sửa', t.includes('3.800đ'), t);
  await p.screenshot({ path: process.env.ANH2 || '/tmp/ql_mon2.png' });
  await p.click('#mon-luu');
  kiem('lưu công thức đúng khuôn', await cho(async () => { const r = await doc('recipes_gieogieo', 'togo:m1'); return r.sizes.M.length === 2 && r.sizes.M[0].qty === 120 && r.sizes.M[1].itemId === 'sugar' && r.sizes.L[0].qty === 150; }), await doc('recipes_gieogieo', 'togo:m1'));
  kiem('có mốc lịch sử', await cho(async () => await dem('recipe_history_gieogieo') === 1), await dem('recipe_history_gieogieo'));
  await p.evaluate(() => monLichSu('m1'));
  kiem('xem lịch sử công thức', await cho(async () => (await pp()).includes('Đường 10 g')), await pp());
  await p.evaluate(() => dong());

  // ── món mới ──
  await p.evaluate(() => moMon()); await ngu(300);
  await p.click('#mon-luu'); await ngu(300);
  kiem('thiếu tên thì không lưu', Object.keys(await rest('GET', 'menu_togo_gieogieo')).length === 1);
  await p.fill('#mn-ten', 'Trà vải'); await p.fill('#mn-nhom', 'Trà'); await p.fill('#mn-gL', '35000');
  await bam('pp-noi', 'Thêm thành phần'); await chon('#tp-M select', 'item:sugar'); await p.locator('#tp-M input').fill('20');
  await p.evaluate(() => monBatChon(document.querySelector('#pp-noi .gat')));
  await p.click('#mon-luu'); await ngu(300);
  kiem('bật tự chọn mà chưa chọn topping thì chặn', Object.keys(await rest('GET', 'menu_togo_gieogieo')).length === 1);
  await bam('pp-noi', 'Trân châu'); await p.click('#mon-luu');
  let moi;
  kiem('tạo món mới + công thức + tự chọn', await cho(async () => { const all = await rest('GET', 'menu_togo_gieogieo'); moi = Object.entries(all).find(([, v]) => v.name === 'Trà vải'); return moi && moi[1].priceL === 35000 && moi[1].pickTopping.toppingIds[0] === 't1' && (await doc('recipes_gieogieo', 'togo:' + moi[0]))?.sizes.M[0].qty === 20; }), moi);

  // ── xoá món ──
  await ngu(500); await p.evaluate(id => monXoa(id), moi[0]); await ngu(200); await bam('pp-noi', 'Xoá món');
  kiem('xoá món', await cho(async () => Object.keys(await rest('GET', 'menu_togo_gieogieo')).length === 1));

  // ── topping ──
  await p.evaluate(() => { monTab = 'top'; ve(); }); await ngu(400);
  t = await chu();
  kiem('thẻ topping', t.includes('Trân châu') && t.includes('6.000') && t.includes('Chưa khai giá vốn'), t);
  await bam('noi', 'Sửa'); await ngu(300);
  await p.fill('#tp-gia', '7000');
  await bam('pp-noi', 'Thêm thành phần'); await chon('#tp-p select', 'item:sugar'); await p.locator('#tp-p input').fill('100');
  await bam('pp-noi', 'Cân theo'); await p.fill('#tp-ra', '1000');
  await p.click('#mon-luu'); await ngu(300);
  kiem('cân theo g mà thiếu số mỗi phần thì chặn', !(await doc('topping_recipes_gieogieo', 't1')));
  await p.fill('#tp-moi', '40');
  kiem('giá vốn mỗi phần', (await pp()).includes('80đ/phần'), await pp());
  await p.click('#mon-luu');
  kiem('lưu công thức mẻ topping', await cho(async () => { const r = await doc('topping_recipes_gieogieo', 't1'); return r && r.yieldMode === 'weight' && r.batchYield === 1000 && r.qtyPerServing === 40 && r.costPerServing === 80 && r.batchInputs[0].itemId === 'sugar'; }), await doc('topping_recipes_gieogieo', 't1'));
  const tp = await rest('GET', 'toppings_gieogieo/t1');
  kiem('topping: giá quầy đổi, giá cũ giữ', tp.priceTogo === 7000 && tp.price === 5000, tp);
  await ngu(400);
  kiem('thẻ hiện giá vốn', (await chu()).includes('80đ'), await chu());

  console.log(`\n${dat} đạt, ${loi} hỏng`);
  await br.close(); web.close();
  process.exit(loi ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
