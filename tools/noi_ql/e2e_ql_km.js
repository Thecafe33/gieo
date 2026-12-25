// Vỏ Quản lý v7 ▸ Món & ưu đãi: bao bì, khuyến mãi, gợi ý bán — trên Firebase giả lập, đọc lại máy chủ sau mỗi thao tác.
// Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../noi_ql/e2e_ql_km.js"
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
  await rest('PUT', 'menu_togo_gieogieo', { m1: { name: 'Sữa đường đen', type: 'Latte', priceM: 30000, priceL: 38000 }, m2: { name: 'Trà vải', type: 'Trà', priceM: 30000 } });
  await rest('PUT', 'toppings_gieogieo', { t1: { name: 'Trân châu', price: 5000, priceTogo: 6000 } });
  await rest('PUT', 'togoSettings_gieogieo', { gift: { enabled: false, buyQty: 5, freeQty: 1 }, discount: { enabled: false, minQty: 3, pct: 10, maxAmt: 50000 } });
  await rest('PUT', 'sales_assist_config_gieogieo', { enabled: true, maxSuggestions: 3, campaigns: [{ id: 'giuLai', name: 'Chiến dịch cũ' }] });
  await mo();
  await p.evaluate(async () => {
    const st = NoiQL.st, ghi = (t, id, d) => st.collection(t).doc(id).set(d);
    await ghi('stores_gieogieo', 'gg01', { name: 'Gieo Nguyễn Trãi', active: true, catalogReady: true });
    await ghi('inventory_items_gieogieo', 'cup', { isPackagingMaterial: true, name: 'Ly nhựa M', unit: 'cái', active: true, costPerUnit: 850, currentStock: 0 });
    await ghi('inventory_items_gieogieo', 'lid', { isPackagingMaterial: true, name: 'Nắp', unit: 'cái', active: true, costPerUnit: 150, currentStock: 0 });
    await ghi('inventory_items_gieogieo', 'bot', { name: 'Bột sữa', unit: 'g', active: true, costPerUnit: 80, currentStock: 0 });   // không bật «Vật tư bao bì»
  });
  await mo();
  const doc = async (ten, id) => p.evaluate(async ([ten, id]) => { const s = await NoiQL.st.collection(ten).doc(id).get(); return s.exists ? s.data() : null; }, [ten, id]);
  const dem = async ten => p.evaluate(async ten => (await NoiQL.st.collection(ten).get()).size, ten);
  const cho = async f => { for (let i = 0; i < 60; i++) { if (await f()) return true; await ngu(200); } return false; };
  const chu = () => p.evaluate(() => $('noi').innerText);
  const pp = () => p.evaluate(() => $('pp-noi').innerText);
  const bam = (khung, nhan) => p.evaluate(([khung, nhan]) => [...$(khung).querySelectorAll('button')].find(b => b.textContent.trim().includes(nhan)).click(), [khung, nhan]);
  const chon = (sel, v) => p.evaluate(([sel, v]) => { const s = document.querySelector(sel); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); }, [sel, v]);


  await p.evaluate(() => { moTrang('mon'); monTab = 'bb'; bbTab = 'size'; ve(); });
  await cho(async () => (await chu()).includes('Size L'));
  let t = await chu();
  kiem('bộ theo size chưa khai', t.includes('Size M') && t.includes('Chưa khai') && !t.includes('1.150'), t);

  // ── bộ theo size ──
  await bam('noi', 'Sửa'); await ngu(300);
  await bam('pp-noi', 'Thêm vật tư');
  const coChon = sel => p.evaluate(sel => [...document.querySelector(sel).options].map(o => o.value).filter(Boolean), sel);
  kiem('ô chọn vật tư: chỉ món đã bật «Vật tư bao bì»', JSON.stringify((await coChon('#bb-s select')).sort()) === '["cup","lid"]', await coChon('#bb-s select'));
  await chon('#bb-s select', 'cup');
  await bam('pp-noi', 'Thêm vật tư'); await chon('#bb-s .tp-dong:nth-child(2) select', 'lid');
  t = await pp();
  kiem('cộng giá bao bì', t.includes('1.000đ'), t);
  await p.click('#km-luu');
  kiem('lưu bộ bao bì', await cho(async () => { const d = await doc('packaging_presets_gieogieo', 'M'); return d && d.items.length === 2 && d.costPerUnit === 1000; }), await doc('packaging_presets_gieogieo', 'M'));
  // Khai từ trước mà công tắc chưa bật: vẫn giữ ở dòng của nó và có dòng nhắc; bật lên thì hết nhắc
  await p.evaluate(() => NoiQL.st.collection('packaging_presets_gieogieo').doc('XL').set({ label: 'XL', items: [{ itemId: 'bot', qty: 1 }], costPerUnit: 80 }));
  kiem('món cũ chưa bật: có nhắc ở tab Bao bì', await cho(async () => /chưa bật «Vật tư bao bì»:\s*Bột sữa/.test(await chu())), await chu());
  await p.evaluate(() => bbSua('XL')); await ngu(200);
  kiem('món cũ chưa bật: dòng khai vẫn còn nguyên', await p.evaluate(() => document.querySelector('#bb-s select').value) === 'bot'); await p.evaluate(() => { dong(); bbSua('M'); }); await ngu(200);
  kiem('dòng khác không chọn được món đó', !(await coChon('#bb-s select')).includes('bot')); await p.evaluate(() => { dong(); luatSua(); }); await ngu(200);
  kiem('quy tắc theo vật tư: cũng chỉ món đã bật', !(await coChon('#lu-nl')).includes('bot')); await p.evaluate(() => dong());
  await p.evaluate(() => NoiQL.st.collection('inventory_items_gieogieo').doc('bot').update({ isPackagingMaterial: true }));
  kiem('bật công tắc: hết nhắc', await cho(async () => !/chưa bật «Vật tư bao bì»/.test(await chu())));
  await p.evaluate(() => NoiQL.st.collection('packaging_presets_gieogieo').doc('XL').delete()); await ngu(300);
  await ngu(500);
  kiem('thẻ hiện thành phần', (await chu()).includes('Ly nhựa M') && (await chu()).includes('1.000đ'), await chu());
  await p.screenshot({ path: process.env.ANH || '/tmp/ql_km.png' });

  // ── ngoại lệ theo món ──
  await p.evaluate(() => { bbTab = 'ngoai'; ve(); }); await ngu(300);
  await p.evaluate(() => bbNgoai()); await ngu(300);
  await chon('#bb-mon', 'm1'); await chon('#bb-size', 'L');
  await p.evaluate(() => bbThem('co')); await chon('#bb-co select', 'cup');
  await p.click('#km-luu');
  kiem('lưu ngoại lệ đúng khuôn', await cho(async () => { const d = await doc('packaging_item_overrides_gieogieo', 'togo:m1'); return d && d.sizes.L.withTopping.items[0].itemId === 'cup' && d.sizes.L.noTopping.items.length === 0 && d.itemName === 'Sữa đường đen'; }), await doc('packaging_item_overrides_gieogieo', 'togo:m1'));
  await ngu(500);
  await p.evaluate(() => bbBoNgoai('togo:m1', 'L')); await ngu(200); await bam('pp-noi', 'Xoá');
  kiem('xoá ngoại lệ', await cho(async () => !(await doc('packaging_item_overrides_gieogieo', 'togo:m1'))));

  // ── khuyến mãi ──
  await p.evaluate(() => { monTab = 'km'; ve(); }); await ngu(500);
  t = await chu();
  kiem('khuyến mãi lấy từ cài đặt thật', t.includes('Mua 5 tặng 1') && t.includes('Từ 3 ly giảm 10%') && !t.includes('Trà sữa Gieo'), t);
  await p.screenshot({ path: process.env.ANH2 || '/tmp/ql_km2.png', fullPage: true });
  await p.click('.gat[aria-label="Mua 5 tặng 1"]');
  kiem('bật mua X tặng Y', await cho(async () => (await rest('GET', 'togoSettings_gieogieo/gift')).enabled === true));
  kiem('mục khác giữ nguyên', (await rest('GET', 'togoSettings_gieogieo/discount')).maxAmt === 50000);
  await ngu(300); await p.evaluate(() => kmQua()); await ngu(300);
  await p.fill('#km-mua', '4'); await bam('km-size', 'Size L'); await bam('km-mon', 'Trà vải');
  await p.click('#km-luu');
  kiem('lưu điều kiện tặng', await cho(async () => { const c = await rest('GET', 'togoSettings_gieogieo'); return c.gift.buyQty === 4 && c.gift.enabled === true && c.gift.sizes[0] === 'L' && c.giftMenu.itemIds[0] === 'm2'; }), await rest('GET', 'togoSettings_gieogieo'));
  await ngu(400);
  kiem('dòng tóm tắt đổi theo', (await chu()).includes('Mua 4 tặng 1') && (await chu()).includes('tặng Trà vải'), await chu());
  // ── danh mục, chọn tất cả ──
  await p.evaluate(() => kmQua()); await ngu(300);
  await bam('pp-noi', 'Chọn tất cả');
  kiem('chọn tất cả món', await p.evaluate(() => document.querySelectorAll('#km-mon .on').length) === 2);
  await bam('pp-noi', 'Bỏ chọn tất cả'); await bam('km-nhom', 'Trà'); await p.click('#km-luu');
  kiem('bỏ chọn món, lưu theo danh mục', await cho(async () => { const c = await rest('GET', 'togoSettings_gieogieo'); return c.gift.categories && c.gift.categories.join() === 'Trà' && !c.giftMenu.itemIds && c.gift.sizes[0] === 'L'; }), await rest('GET', 'togoSettings_gieogieo'));
  await ngu(400);
  kiem('dòng tóm tắt theo danh mục', (await chu()).includes('tặng nhóm Trà'), await chu());
  await p.evaluate(() => kmTopping()); await ngu(300);
  await bam('km-mon', 'Sữa đường đen'); await bam('km-top', 'Trân châu'); await p.click('#km-luu');
  kiem('lưu tặng topping', await cho(async () => { const c = await rest('GET', 'togoSettings_gieogieo/freeTopping'); return c && c.itemIds[0] === 'm1' && c.toppingIds[0] === 't1'; }));

  // ── bán qua App: mặc định tắt, bật lần đầu phải đặt % ──
  const san = () => rest('GET', 'appFeeSettings_gieogieo'), gatSan = '.gat[aria-label="Nhận đơn qua App"]';
  await ngu(400); kiem('bán qua App mặc định tắt', (await san()) === null && !(await p.evaluate(s => document.querySelector(s).classList.contains('on'), gatSan)) && (await chu()).includes('Chưa đặt phí sàn'), await san());
  await p.click(gatSan); await ngu(300); await p.click('#km-luu'); await ngu(300);
  kiem('thiếu %: không lưu', (await san()) === null);
  await p.fill('#san-pt', '25'); await p.screenshot({ path: process.env.ANH3 || '/tmp/ql_san.png' }); await p.click('#km-luu');
  kiem('đặt 25% và bật', await cho(async () => { const c = await san(); return c && c.enabled === true && c.feePct === 25; }), await san());
  await ngu(500); await p.click(gatSan); kiem('tắt lại, giữ %', await cho(async () => { const c = await san(); return c.enabled === false && c.feePct === 25; }), await san());

  // ── gợi ý bán ──
  await ngu(400); await p.click('.gat[aria-label="Gợi ý bán trên quầy"]');
  kiem('tắt gợi ý, giữ chiến dịch cũ', await cho(async () => { const c = await rest('GET', 'sales_assist_config_gieogieo'); return c.enabled === false && c.campaigns[0].id === 'giuLai'; }), await rest('GET', 'sales_assist_config_gieogieo'));
  await ngu(400); await p.evaluate(() => troDoi('loyalty', -1));
  kiem('đổi thứ tự gợi ý', await cho(async () => { const c = await rest('GET', 'sales_assist_config_gieogieo'); return c.kinds.loyalty.rank === 2 && c.kinds.promo_near.rank === 3; }), await rest('GET', 'sales_assist_config_gieogieo/kinds'));

  console.log(`\n${dat} đạt, ${loi} hỏng`);
  await br.close(); web.close();
  process.exit(loi ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
