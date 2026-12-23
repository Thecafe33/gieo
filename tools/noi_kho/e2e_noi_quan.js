// Đăng nhập cửa hàng bằng mã, bán ở quán thứ hai (dữ liệu tách riêng), đăng xuất — trên Firebase giả lập.
// Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../noi_kho/e2e_noi_quan.js"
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

const p2 = n => String(n).padStart(2, '0');
const VN = d => new Date((d || Date.now()) + 7 * 3600000);        // ngày theo giờ VN
const khoa = d => d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate());
const HOM_NAY = khoa(VN()), HOM_QUA = khoa(VN(Date.now() - 86400000));

(async () => {
  await new Promise(r => web.listen(0, '127.0.0.1', r));
  const WEB = 'http://127.0.0.1:' + web.address().port + '/Posgieo%202.0/chay_thu/thu_posgieo_moi_' + (process.env.VO || 'v35') + '.html';
  await rest('PUT', '.settings/rules', fs.readFileSync(path.join(ROOT, 'tools/loi_ghi/rules_thu.json'), 'utf8'));
  for (const n of ['orders_gieogieo', 'orders_gieogieo__gg02', 'active_units_gieogieo', 'active_units_gieogieo__gg02', 'billCounters_gieogieo', 'billCounters_gieogieo__gg02', 'rev_marks_gieogieo', 'rev_marks_gieogieo__gg02', 'menu_togo_gieogieo', 'menu_gieogieo']) await rest('DELETE', n);
  await fetch(`http://127.0.0.1:${FS}/emulator/v1/projects/demo-gieo/databases/(default)/documents`, { method: 'DELETE' });
  await rest('PUT', 'menu_togo_gieogieo', { a: { name: 'Món quán một', priceM: 30000, type: 'Trà' } });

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
  p.on('console', m => { if (/^TOAST/.test(m.text()) || m.type() === 'error') console.log(m.text().slice(0, 300)); });
  const URL_ = WEB + '?kho=emu&rt=' + RT + '&fs=' + FS;
  const cho = async (f, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await ngu(150); } return false; };
  const hienDn = () => p.evaluate(() => typeof $ === 'function' && !$('m-dn').classList.contains('an'));
  const anh = async ten => { if (process.env.ANH_DIR) { await p.evaluate(() => $('toast').classList.add('an')); await ngu(500); await p.screenshot({ path: path.join(process.env.ANH_DIR, ten + '.png') }); } };

  await p.goto(URL_);
  await p.waitForFunction(() => window.NoiKho && NoiKho.canGan, null, { timeout: 30000 });
  await cho(hienDn);
  kiem('máy chưa gắn: hiện màn đăng nhập, không chạy bán hàng', await hienDn() && await p.evaluate(() => !NoiKho.bat), '');
  await p.evaluate(async () => {
    const dat = (id, d) => NoiKho.st.collection('stores_gieogieo').doc(id).set(d);
    await dat('gg01', { name: 'Gieo Gieo 01', code: 'AAAAAA', address: '1 Đường Một', active: true, catalogReady: true });
    await dat('gg02', { name: 'Gieo Gieo 02', code: 'BBBBBB', address: '2 Đường Hai', active: true, catalogReady: true });
    await dat('gg03', { name: 'Đang dựng', code: 'CCCCCC', active: true, catalogReady: false });
    await dat('gg04', { name: 'Đã ngừng', code: 'DDDDDD', active: false, catalogReady: true });
  });
  const nhap = async ma => { await p.fill('#dn-ma', ma); await p.evaluate(() => dnTim()); await ngu(700); return p.evaluate(() => ({ loi: $('dn-loi').textContent, xn: !$('dn-xn').classList.contains('an'), the: $('dn-xn').innerText })); };
  let k = await nhap('zzzzzz');
  kiem('mã sai bị từ chối', !k.xn && /Mã không đúng/.test(k.loi), k);
  k = await nhap('dddddd');
  kiem('quán đã ngừng không vào được', !k.xn && /không đúng/.test(k.loi), k);
  k = await nhap('cccccc');
  kiem('quán chưa dựng xong danh mục không vào được', !k.xn && /đang được thiết lập/.test(k.loi), k);
  k = await nhap('bbbbbb');
  kiem('mã đúng: hiện tên, mã, địa chỉ để xác nhận', k.xn && /Gieo Gieo 02 · GG02/.test(k.the) && /2 Đường Hai/.test(k.the), k);
  await anh('dang_nhap');
  await p.evaluate(() => dnVao());
  await p.waitForFunction(() => window.NoiKho && NoiKho.bat && NoiKho.menuSanSang && NoiKho.donSanSang, null, { timeout: 30000 });
  await cho(() => p.evaluate(() => document.querySelector('.p-logo small').textContent === 'GG02'), 3000);   // nhãn đổi sau kho vài chục ms
  const vao = await p.evaluate(() => ({ gan: JSON.parse(localStorage.getItem('gieo_store_v1')), mon: MENU.map(m => m.ten), dau: document.querySelector('.p-logo small').textContent }));
  kiem('vào đúng quán GG02, nhớ trên máy', vao.gan.storeId === 'gg02' && vao.dau === 'GG02' && !(await hienDn()), vao);
  kiem('menu là menu chung mọi quán (đúng lớp đường dẫn)', vao.mon.join() === 'Món quán một', vao.mon);
  await p.evaluate(() => { typeof dongChao === 'function' && dongChao(); CA.tt = 'mo'; CA.buoc = 5; VIEC.dau = []; if (!CIN.length) CIN.push({ ten: 'Lan Thử', vao: Date.now() }); });
  await p.evaluate(async () => { monDangChon = MENU[0]; themMon('M'); await xongDon('Tiền mặt', 0); });
  await cho(async () => !!(await rest('GET', 'orders_gieogieo__gg02')));
  await ngu(800);
  kiem('đơn ghi vào nhánh của GG02, không lẫn sang GG01', !!(await rest('GET', 'orders_gieogieo__gg02')) && !(await rest('GET', 'orders_gieogieo')), { gg01: await rest('GET', 'orders_gieogieo') });
  kiem('số bill đếm riêng cho GG02', !!(await rest('GET', 'billCounters_gieogieo__gg02')) && !(await rest('GET', 'billCounters_gieogieo')), await rest('GET', 'billCounters_gieogieo__gg02'));
  // Kho chạy khung riêng — cũng phải đúng quán.
  await p.evaluate(() => kho.home());
  await cho(() => p.evaluate(() => { const w = $('warehouse').contentWindow; return !!(w.GieoData && w.UnitEngine && w.UnitEngine.storeId === 'gg02'); }), 20000);
  kiem('khung Kho cũng làm việc trên GG02', await p.evaluate(() => $('warehouse').contentWindow.UnitEngine.storeId === 'gg02'), '');

  // ── Đăng xuất ──
  await p.evaluate(() => { veBan(); monDangChon = MENU[0]; themMon('M'); hoiDangXuat(); });
  kiem('giỏ còn món: không cho đăng xuất', await p.evaluate(() => $('o-pin').classList.contains('an') && !!localStorage.getItem('gieo_store_v1')), '');
  await p.evaluate(() => { gio.length = 0; veGio(); hoiDangXuat(); });
  await ngu(400);
  await p.evaluate(() => { $('pin-nhap').value = '1234'; xacPin(); });
  kiem('sai mã quản lý: vẫn gắn quán', await p.evaluate(() => !!localStorage.getItem('gieo_store_v1') && !$('o-pin').classList.contains('an')), '');
  await p.evaluate(() => { localStorage.setItem('thu_chua_gan', '1'); $('pin-nhap').value = '3337'; xacPin(); });
  await p.waitForFunction(() => window.NoiKho && NoiKho.canGan, null, { timeout: 30000 });
  await cho(hienDn);
  kiem('đúng mã quản lý: gỡ quán, quay về màn đăng nhập', await hienDn() && await p.evaluate(() => !localStorage.getItem('gieo_store_v1')), '');

  console.log(dat + ' đạt, ' + loi + ' hỏng');
  await br.close(); web.close(); process.exit(loi ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
