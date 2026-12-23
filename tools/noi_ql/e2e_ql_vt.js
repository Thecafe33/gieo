// Vỏ Quản lý v7 ▸ Kho ▸ Danh mục: bì cân, vị trí, đếm — trên Firebase giả lập, đọc lại máy chủ sau mỗi thao tác.
// Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../noi_ql/e2e_ql_vt.js"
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
    await ghi('inventory_items_gieogieo', 'milk', { name: 'Sữa', unit: 'ml', trackingMode: 'none', stockManaged: true, active: true, currentStock: 2000, costPerUnit: 30, countUnitName: 'hộp', packagingUnits: [{ name: 'hộp', baseQty: 1000 }] });
    await ghi('inventory_items_gieogieo', 'tea', { name: 'Trà', unit: 'g', trackingMode: 'none', stockManaged: true, active: true, currentStock: 500, costPerUnit: 200, packagingUnits: [], vesselIds: ['v1'] });
    await ghi('storage_locations_gieogieo', 'kho', { name: 'Kho sau', type: 'Kho tổng', active: true });
    await ghi('prep_vessels_gieogieo', 'v1', { code: 'DC01', name: 'Hộp <2 lít>', active: true, variants: [{ id: 'a', label: 'Có nắp', tareG: 180, imageUrl: 'anh', imagePath: '' }] });
  });
  await mo();

  const doc = async (ten, id) => p.evaluate(async ([ten, id]) => { const s = await NoiQL.st.collection(ten).doc(id).get(); return s.exists ? s.data() : null; }, [ten, id]);
  const moi = async ten => p.evaluate(async ten => (await NoiQL.st.collection(ten).get()).docs.map(d => ({ id: d.id, ...d.data() })), ten);
  const cho = async f => { for (let i = 0; i < 60; i++) { if (await f()) return true; await ngu(200); } return false; };
  const chon = (sel, v) => p.evaluate(([sel, v]) => { const e = document.querySelector(sel); e.value = v; if (e.value !== v) throw new Error('không có lựa chọn ' + v + ' ở ' + sel); e.dispatchEvent(new Event('change', { bubbles: true })); }, [sel, v]);
  const chu = () => p.evaluate(() => $('noi').innerText);
  const bamThe = (ten, nhan) => p.evaluate(([ten, nhan]) => { const t = [...document.querySelectorAll('#noi .oc')].find(x => x.querySelector('.oc-ten').textContent.includes(ten)); [...t.querySelectorAll('button')].find(b => b.textContent.trim() === nhan || b.getAttribute('aria-label') === nhan).click(); }, [ten, nhan]);
  const sang = async (dm, con) => { await p.evaluate(([dm, con]) => { dong(); khoTab = 'dm'; dmTab = dm; if (dm === 'bi') biTab = con; if (dm === 'vt') vtTab = con; ve(); }, [dm, con]); await ngu(400); };
  const bamHoi = async nhan => { await p.evaluate(nhan => [...$('pp-noi').querySelectorAll('button')].find(b => b.textContent.trim() === nhan).click(), nhan); };

  await p.evaluate(() => moTrang('kho'));

  // ── bì cân ──
  await sang('bi', 'dc');
  let t = await chu();
  kiem('dụng cụ thật, không còn số ví dụ', t.includes('Hộp <2 lít>') && t.includes('180 g') && !t.includes('Khay inox'), t.slice(0, 300));
  await bamThe('Hộp <2 lít>', 'Sửa'); await ngu(300);
  await p.fill('#bi-g0', '190'); await p.click('#bi-luu');
  kiem('sửa bì, giữ ảnh và mã', await cho(async () => { const v = await doc('prep_vessels_gieogieo', 'v1'); return v.variants[0].tareG === 190 && v.variants[0].imageUrl === 'anh' && v.code === 'DC01'; }), await doc('prep_vessels_gieogieo', 'v1'));
  await ngu(300);
  await p.evaluate(() => moBi('DC')); await ngu(300);
  await p.fill('#bi-ten', 'Bình 5 lít'); await p.fill('#bi-g0', '620'); await p.click('#bi-luu');
  kiem('thêm dụng cụ, mã kế tiếp', await cho(async () => (await moi('prep_vessels_gieogieo')).some(x => x.name === 'Bình 5 lít' && x.code === 'DC02' && x.active === true && x.variants[0].tareG === 620)), await moi('prep_vessels_gieogieo'));
  await ngu(400);
  await bamThe('Hộp <2 lít>', 'Xoá dụng cụ'); await ngu(300); await bamHoi('Xoá');
  kiem('xoá dụng cụ, gỡ khỏi nguyên liệu trước', await cho(async () => !(await doc('prep_vessels_gieogieo', 'v1')) && (await doc('inventory_items_gieogieo', 'tea')).vesselIds.length === 0), await doc('inventory_items_gieogieo', 'tea'));
  await sang('bi', 'bao');
  await p.evaluate(() => moBi('BAO')); await ngu(300);
  await p.fill('#bi-ten', 'Hộp sữa 1 lít'); await p.fill('#bi-g0', '38'); await p.click('#bi-luu');
  kiem('thêm mẫu bì bao gói', await cho(async () => (await moi('ingredient_original_packs_gieogieo')).some(x => x.name === 'Hộp sữa 1 lít' && x.variants[0].tareG === 38)), await moi('ingredient_original_packs_gieogieo'));

  // ── cả quán một kho ──
  await sang('kk');
  kiem('Danh mục không còn mục Vị trí', await p.evaluate(() => !/Vị trí|refill/i.test(document.querySelector('.seg').parentElement.innerText)), (await chu()).slice(0, 200));

  // ── đếm ──
  await sang('kk');
  await p.evaluate(() => datDem('tea', 'open'));
  kiem('bật đếm đầu ca', await cho(async () => (await doc('inventory_items_gieogieo', 'tea')).shiftCountTiming === 'open'), await doc('inventory_items_gieogieo', 'tea'));
  await ngu(500);
  await p.evaluate(() => datDem('tea', 'close'));
  kiem('bật thêm cuối ca → cả hai', await cho(async () => (await doc('inventory_items_gieogieo', 'tea')).shiftCountTiming === 'both'), await doc('inventory_items_gieogieo', 'tea'));
  await ngu(500);
  await p.screenshot({ path: process.env.ANH || '/tmp/ql_vt.png' });

  console.log(`\n${dat} đạt, ${loi} hỏng`);
  await br.close(); web.close();
  process.exit(loi ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
