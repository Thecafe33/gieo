// Gợi ý SĐT khách: không đọc cả bảng khách mỗi lần mở quầy (bảng dùng chung TC33 / XOFA) — một bản danh sách chung mỗi ngày.
// Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../noi_kho/e2e_noi_khach.js"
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

const VN = d => new Date((d || Date.now()) + 7 * 3600000);
const HOM_NAY = VN().toISOString().slice(0, 10), HOM_QUA = VN(Date.now() - 86400000).toISOString().slice(0, 10);
const ly = (name, ton) => ({ name, unit: 'cái', trackingMode: 'none', demLy: true, stockManaged: true, active: true, currentStock: ton, costPerUnit: 500, shiftCountTiming: 'both',
  countUnitName: 'cây', packagingUnits: [{ name: 'cây', baseQty: 50 }] });

(async () => {
  await new Promise(r => web.listen(0, '127.0.0.1', r));
  const GOC = 'http://127.0.0.1:' + web.address().port + '/Posgieo%202.0/chay_thu/';
  const CO = '?kho=emu&rt=' + RT + '&fs=' + FS;
  await rest('PUT', '.settings/rules', fs.readFileSync(path.join(ROOT, 'tools/loi_ghi/rules_thu.json'), 'utf8'));
  await rest('DELETE', 'orders_gieogieo'); await rest('DELETE', 'active_units_gieogieo'); await rest('DELETE', 'rev_marks_gieogieo');
  await fetch(`http://127.0.0.1:${FS}/emulator/v1/projects/demo-gieo/databases/(default)/documents`, { method: 'DELETE' });
  await rest('PUT', 'menu_togo_gieogieo', { ts: { name: 'Trà sữa Gieo', priceM: 30000, priceL: 35000, type: 'Trà sữa' } });
  await rest('DELETE', 'toppings_gieogieo'); await rest('DELETE', 'togoSettings_gieogieo'); await rest('DELETE', 'menu_gieogieo');

  const br = await chromium.launch();
  const mang = async () => {
    const c = await br.newContext({ viewport: { width: 420, height: 860 }, deviceScaleFactor: process.env.ANH_DIR ? 2 : 1 });
    await c.route('**/*', route => {
      const u = route.request().url();
      if (u.startsWith('https://www.gstatic.com/firebasejs/')) return route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(SDK, u.split('/').pop())) });
      if (u.startsWith('http://127.0.0.1') || u.startsWith('ws://127.0.0.1') || u.startsWith('data:') || u.startsWith('about:')) return route.continue();
      return route.abort();
    });
    return c;
  };
  const c = await mang();
  await c.addInitScript(() => { if (!localStorage.getItem('gieo_store_v1')) localStorage.setItem('gieo_store_v1', JSON.stringify({ storeId: 'gg01', code: 'GG0001', name: 'Gieo Gieo 01' })); });
  // Đếm số tài liệu đọc từ bảng khách dùng chung.
  await c.route(/firebase-firestore-compat/, route => route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(SDK, 'firebase-firestore-compat.js'), 'utf8') + ';(' + (() => {
    const F = firebase.firestore;
    for (const C of [F.Query.prototype, F.DocumentReference.prototype]) {
      const g = C.get;
      C.get = function (...a) { return g.apply(this, a).then(s => { const p = this.path || (s.docs && s.docs[0] && s.docs[0].ref.path) || ''; if (p.split('/')[0] === 'customers') window.__khach = (window.__khach || 0) + (s.docs ? s.docs.length : 1); return s; }); };
    }
  }) + ')()' }));
  const p = await c.newPage();
  p.on('pageerror', e => { console.log('pageerror', e.message); loi++; });
  const URL_ = GOC + 'thu_posgieo_moi_' + (process.env.VO || 'v35') + '.html' + CO;
  const mo = async () => { await p.goto(URL_); await p.waitForFunction(() => window.NoiKho && NoiKho.caSanSang && NoiKho.menuSanSang, null, { timeout: 30000 }); await ngu(4000); };
  const soDoc = () => p.evaluate(() => window.__khach || 0);
  const doc = async (col, id) => {
    const r = await fetch(`http://127.0.0.1:${FS}/v1/projects/demo-gieo/databases/(default)/documents/${col}/${id}`, { headers: { Authorization: 'Bearer owner' } });
    return r.ok ? r.json() : null;
  };
  const ghi = (col, id, f) => fetch(`http://127.0.0.1:${FS}/v1/projects/demo-gieo/databases/(default)/documents/${col}/${id}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner' },
    body: JSON.stringify({ fields: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, typeof v === 'number' ? { integerValue: v } : { stringValue: v }])) }) });
  await ghi('stores_gieogieo', 'gg01', { name: 'Gieo 01' });
  for (let i = 0; i < 120; i++) await ghi('customers', '09000' + String(10000 + i), { nickname: 'Khách ' + i, total_points: i, stamp_count: i % 6 });
  const go = so => p.evaluate(so => { const d = $('sdt'); d.value = so; goSdt(d); }, so);
  const goiY = () => p.evaluate(() => [...document.querySelectorAll('#kh-goi .g')].map(n => n.innerText.replace(/\s+/g, ' ')));

  await mo();
  const lan1 = await soDoc();
  kiem('máy đầu tiên trong ngày: đọc cả bảng khách một lần và ghi bản dùng chung', lan1 === 120 && !!(await doc('customer_ac_cache_gieogieo', 'current')), lan1);
  await mo();
  kiem('mở lại cùng máy: không đọc khách nào', (await soDoc()) === 0, await soDoc());
  await p.evaluate(() => localStorage.removeItem('custAc_gieogieo_v1'));
  await mo();
  kiem('máy khác trong ngày: đọc bản dùng chung, không đọc bảng khách', (await soDoc()) === 0, await soDoc());

  await go('09000101'); await ngu(1500);
  let g = await goiY();
  kiem('gõ 8 số: 5 gợi ý, khách nhiều điểm đứng trước, tem đúng hồ sơ', g.length === 5 && /Khách 119/.test(g[0]) && /5\/6 tem/.test(g[0]), g);
  kiem('chỉ đọc đúng 5 hồ sơ đang hiện', (await soDoc()) === 5, await soDoc());
  await go('090001011'); await ngu(800);
  kiem('gõ thêm số đã đọc rồi: không đọc lại', (await soDoc()) === 5, await soDoc());
  await go('0900010007'); await ngu(1200);
  kiem('đủ 10 số: ra đúng thành viên', (await p.evaluate(() => khach && khach.ten + ' ' + khach.tem)) === 'Khách 7 1', await p.evaluate(() => khach));

  await p.evaluate(() => { boKhach(true); $('sdt').value = '0977000111'; timKhach(); }); await ngu(1200);
  await p.evaluate(() => { moTaoKhach(); $('moi-ten').value = 'Khách Mới'; $('moi-ten').dispatchEvent(new Event('input')); taoKhach(); }); await ngu(1500);
  await mo();
  await go('0977000'); await ngu(1000);
  g = await goiY();
  kiem('khách vừa tạo: mở lại máy vẫn được gợi ý', g.length === 1 && /Khách Mới/.test(g[0]) && /0\/6 tem/.test(g[0]), g);

  // Khách đăng ký ở máy khác SAU khi dựng danh sách, rồi máy này mất mạng: không được mời «Tạo mới» (tạo đè sẽ về 0 tem).
  await ghi('customers', '0966000222', { nickname: 'Khách quán khác', total_points: 9, stamp_count: 4 });
  await p.evaluate(async () => { boKhach(true); await NoiKho.st.disableNetwork(); });
  await go('0966000222'); await ngu(3000);
  const moiTao = () => p.evaluate(() => /Tạo mới/.test($('kh-goi').innerText));
  kiem('mất mạng, số máy chưa biết: báo chưa tra được, không mời tạo mới', !(await moiTao()) && (await p.evaluate(() => !khach)) && /Chưa tra được/i.test(await p.evaluate(() => $('toast').textContent)), await p.evaluate(() => [$('kh-goi').innerText, $('toast').textContent]));
  await go('09000101'); await ngu(300); await go('0900010007'); await ngu(3000);
  kiem('mất mạng, số có trong danh sách: vẫn chọn được, không mời đổi ly', await p.evaluate(() => !!khach && khach.ten === 'Khách 7' && khach.tem <= 1), await p.evaluate(() => khach));
  await p.evaluate(async () => { boKhach(true); await NoiKho.st.enableNetwork(); }); await ngu(1500);
  await go('09660002'); await go('0966000222'); await ngu(2000);
  kiem('có mạng lại: ra đúng khách, tem còn nguyên', (await p.evaluate(() => khach && khach.ten + ' ' + khach.tem)) === 'Khách quán khác 4' && (await doc('customers', '0966000222')).fields.stamp_count.integerValue === '4', await p.evaluate(() => khach));
  await p.evaluate(() => { boKhach(true); $('sdt').value = '0955000333'; timKhach(); }); await ngu(1200);
  kiem('có mạng, số chưa từng có: vẫn mời tạo mới như cũ', await moiTao(), await p.evaluate(() => $('kh-goi').innerText));

  console.log('\n' + dat + ' đạt, ' + loi + ' hỏng');
  await br.close(); web.close();
  process.exit(loi ? 1 : 0);
})().catch(e => { console.log('Error', e.message.slice(0, 400)); console.log(dat + ' đạt, ' + (loi + 1) + ' hỏng'); process.exit(1); });
