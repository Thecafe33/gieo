// Máy in bill, máy in tem, máy quét của vỏ với cầu nối Android GIẢ (ghi lại byte gửi đi) — trên Firebase giả lập.
// Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../noi_kho/e2e_noi_in.js"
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

const CAU_NOI = `
  window.__bill = []; window.__tem = [];
  const giai = b64 => Array.from(atob(b64), c => c.charCodeAt(0));
  let billOk = false, temOk = false;
  window.AndroidPrinter = {
    listBluetoothPrinters: () => JSON.stringify([{ name: 'XP-58 <b>', mac: 'AA:BB:CC:00:11:22' }]),
    connectBillPrinterBluetooth: () => { billOk = true; }, isBillPrinterAvailable: () => billOk, disconnectBillPrinter: () => { billOk = false; },
    printBillRawBytes: b => { window.__bill.push(giai(b)); },
    startLanDiscovery: () => {}, getLanDiscoveryResults: () => JSON.stringify([{ ip: '192.168.1.50', mac: '11:22:33:44:55:66' }]),
    connectPrinter: () => { temOk = true; }, isAvailable: () => temOk, printRawBytes: b => { window.__tem.push(giai(b)); return true; }
  };
  window.AndroidScanner = { getScannerVersion: () => 1, scan: id => setTimeout(() => window.__androidScanResult({ id, ok: true, code: 'GG-TEM-1', format: 'QR_CODE' }), 100) };
`;

(async () => {
  await new Promise(r => web.listen(0, '127.0.0.1', r));
  const WEB = 'http://127.0.0.1:' + web.address().port + '/Posgieo%202.0/chay_thu/thu_posgieo_moi_' + (process.env.VO || 'v35') + '.html';
  await rest('PUT', '.settings/rules', fs.readFileSync(path.join(ROOT, 'tools/loi_ghi/rules_thu.json'), 'utf8'));
  for (const n of ['orders_gieogieo', 'active_units_gieogieo', 'billCounters_gieogieo', 'rev_marks_gieogieo', 'menu_togo_gieogieo', 'printer_layout_gieogieo']) await rest('DELETE', n);
  await fetch(`http://127.0.0.1:${FS}/emulator/v1/projects/demo-gieo/databases/(default)/documents`, { method: 'DELETE' });
  await rest('PUT', 'menu_togo_gieogieo', { a: { name: 'Trà sữa', priceM: 30000, type: 'Trà' } });

  const br = await chromium.launch();
  const c = await br.newContext({ viewport: { width: 420, height: 860 } });
  await c.route('**/*', route => {
    const u = route.request().url();
    if (u.startsWith('https://www.gstatic.com/firebasejs/')) return route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(SDK, u.split('/').pop())) });
    if (u.startsWith('http://127.0.0.1') || u.startsWith('ws://127.0.0.1') || u.startsWith('data:') || u.startsWith('about:')) return route.continue();
    return route.abort();
  });
  await c.addInitScript(CAU_NOI);
  await c.addInitScript(() => { if (window === top) localStorage.setItem('gieo_store_v1', JSON.stringify({ storeId: 'gg01', code: 'GG0001', name: 'Gieo Gieo 01' })); });
  const p = await c.newPage();
  p.on('pageerror', e => { console.log('pageerror', e.message); loi++; });
  p.on('console', m => { if (m.type() === 'error') console.log(m.text().slice(0, 300)); });
  const cho = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await ngu(150); } return false; };
  const anh = async ten => { if (process.env.ANH_DIR) { await p.evaluate(() => $('toast').classList.add('an')); await ngu(500); await p.screenshot({ path: path.join(process.env.ANH_DIR, ten + '.png') }); } };
  const so = () => p.evaluate(() => ({ bill: __bill.length, tem: __tem.length, ket: __bill.filter(b => b[0] === 0x1b && b[1] === 0x70).length, anhBill: __bill.filter(b => b.length === 2 && b[0] === 0x1b && b[1] === 0x40).length }));
  const toastChu = () => p.evaluate(() => $('toast').textContent);

  await p.goto(WEB + '?kho=emu&rt=' + RT + '&fs=' + FS);
  await p.waitForFunction(() => window.NoiKho && NoiKho.bat && NoiKho.in && NoiKho.caSanSang && NoiKho.menuSanSang && NoiKho.donSanSang, null, { timeout: 30000 });
  await ngu(600);
  await p.evaluate(() => { typeof dongChao === 'function' && dongChao(); CA.tt = 'mo'; CA.buoc = 5; VIEC.dau = []; if (!CIN.length) CIN.push({ ten: 'Lan Thử', vao: Date.now() }); });

  // ── Màn Máy in ──
  await p.evaluate(() => moIn());
  kiem('chưa nối máy nào: màn Máy in báo đúng', await p.evaluate(() => /Chưa kết nối/.test($('in-than').innerText) && !IN.bill.ket), '');
  await p.click('#in-than button:has-text("Kết nối máy in")');
  kiem('hiện danh sách máy Bluetooth thật (tên được escape)', await p.evaluate(() => document.querySelectorAll('#in-than .tim-may div').length === 1 && !document.querySelector('#in-than .tim-may b') && /XP-58 <b>/.test($('in-than').innerText)), await p.evaluate(() => $('in-than').innerText));
  await p.click('#in-than .tim-may div');
  await cho(() => p.evaluate(() => IN.bill.ket));
  await ngu(500);
  kiem('chọn máy → đã kết nối, nhớ MAC', await p.evaluate(() => IN.bill.ket) && ((await rest('GET', 'printer_layout_gieogieo')) || {}).billPrinterMac === 'AA:BB:CC:00:11:22', await rest('GET', 'printer_layout_gieogieo'));
  await p.evaluate(() => buocSo('bill', 'ban', 1, 1, 3));
  await p.click('#in-than .dong-c:has-text("In đậm")');
  await p.fill('#in-cuoi', 'Cảm ơn <3');
  await p.click('#in-than button:has-text("Lưu cấu hình")');
  await ngu(600);
  const cf = await rest('GET', 'printer_layout_gieogieo');
  kiem('cấu hình bill lưu lên đúng nhánh dùng chung các máy', cf.copies === 2 && cf.footerBold === true && cf.footerText === 'Cảm ơn <3', cf);
  await p.evaluate(() => buocSo('bill', 'ban', -1, 1, 3));
  await anh('may_in_bill');
  await p.click('#in-than button:has-text("In thử")');
  await ngu(500);
  kiem('in thử gửi ảnh bill', (await so()).anhBill >= 1, await so());

  await p.evaluate(() => { IN.tab = 'tem'; veIn(); });
  await cho(() => p.evaluate(() => IN.tem.ket));
  kiem('in tem mặc định bật (như POS đang chạy), app tự dò và nối', await p.evaluate(() => IN.tem.ket && IN.tem.bat), await p.evaluate(() => IN.tem));
  await p.click('#in-than .dong-c:has-text("Bật in tem")');
  await ngu(500);
  const tat = (await rest('GET', 'printer_layout_gieogieo')).temEnabled;
  await p.click('#in-than .dong-c:has-text("Bật in tem")');
  await ngu(700);
  kiem('gạt công tắc in tem lưu lên nhánh dùng chung', tat === false && (await rest('GET', 'printer_layout_gieogieo')).temEnabled === true && await p.evaluate(() => IN.tem.bat), await rest('GET', 'printer_layout_gieogieo'));
  kiem('không có nút ngắt máy tem giả', await p.evaluate(() => !/Ngắt kết nối/.test($('in-than').innerText)), '');
  await anh('may_in_tem');
  await p.click('#in-than button:has-text("Quét thử mã")');
  await cho(() => p.evaluate(() => /Quét được/.test($('quet-kq').innerText)));
  kiem('máy quét trả mã thật', await p.evaluate(() => /GG-TEM-1/.test($('quet-kq').innerText)), await p.evaluate(() => $('quet-kq').innerText));

  // ── Bán → in ──
  await p.evaluate(async () => { veBan(); __bill.length = 0; __tem.length = 0; monDangChon = MENU[0]; themMon('M'); themMon('M'); gio[0].ice = ['c', 'k']; await xongDon('Tiền mặt', 0); });
  await cho(async () => (await so()).tem >= 2 && (await so()).ket >= 1);
  await ngu(800);
  let k = await so();
  kiem('bill tiền mặt: in 1 bill, 2 tem (mỗi ly một tem), mở két', k.anhBill === 1 && k.tem === 2 && k.ket === 1, k);
  await p.evaluate(async () => { donMoi(); __bill.length = 0; __tem.length = 0; monDangChon = MENU[0]; themMon('M'); await xongDon('Chuyển khoản', 0, { ma: 'TTHD1' }); });
  await cho(async () => (await so()).tem >= 1 && (await so()).anhBill >= 1);
  await ngu(800);
  k = await so();
  kiem('bill chuyển khoản: in bill + tem, KHÔNG mở két', k.anhBill === 1 && k.tem === 1 && k.ket === 0, k);

  // ── In lại từ lịch sử ──
  await p.evaluate(() => { donMoi(); __bill.length = 0; __tem.length = 0; deId = DON.find(d => d.items.reduce((a, i) => a + i.sl, 0) === 2).id; return inLaiBill(); });
  await cho(async () => (await so()).anhBill >= 1);
  const soGhi = () => p.evaluate(async () => (await NoiKho.st.collection('label_reprints_gieogieo').get()).docs.map(d => d.data()));
  await ngu(600);
  let g = await soGhi();
  kiem('in lại bill: gửi máy in và ghi sổ', (await so()).anhBill === 1 && g.length === 1 && g[0].kind === 'bill', g);
  await p.evaluate(() => { moInTem(); const ds = lyCuaDon(donOf(deId)); temChon[ds[0].k] = false; veTem(); return inTemDaChon(); });
  await cho(async () => (await so()).tem >= 1);
  await ngu(900);
  g = await soGhi();
  kiem('in lại đúng 1 tem đã chọn, ghi sổ', (await so()).tem === 1 && g.some(x => x.kind === 'tem' && /2\/2/.test(x.detail)), { s: await so(), g });
  await p.evaluate(() => { __tem.length = 0; const d = donOf(deId); d.created = d.ts = Date.now() - 25 * 60000; moInTem(); });
  await ngu(300);
  kiem('quá 20 phút: không in lại được tem', /Quá 20 phút/.test(await toastChu()) && await p.evaluate(() => $('o-tem').classList.contains('an')), await toastChu());

  // ── Tem kho trong khung Kho ──
  await p.evaluate(async () => {
    await NoiKho.st.collection('inventory_items_gieogieo').doc('sua').set({ name: 'Sữa', unit: 'ml', active: true });
    await NoiKho.st.collection('stock_containers_gieogieo').doc('t1').set({ itemId: 'sua', itemName: 'Sữa', code: 'SUA-001', baseQty: 1000, unitBase: 1000, unit: 'ml', status: 'sealed', location: 'store', labelPrinted: false, createdAt: new Date().toISOString() });
    veBan(); kho.home(); __tem.length = 0;
  });
  const kh = () => p.evaluate(() => { const w = $('warehouse').contentWindow; return !!(w.UnitEngine && w.UnitEngine.containers && w.carton && w.carton('t1') && w.posScanAvailable && String(w.printOneStockLabel).includes('inMot')); });
  await cho(kh, 30000);
  await ngu(800);
  await p.evaluate(async () => { const w = $('warehouse').contentWindow; await w.openStockLabelScreen(); await w.printOneStockLabel('t1'); });
  await ngu(600);
  kiem('in tem kho từ màn Kho gửi tới máy in tem', (await so()).tem === 1, await so());
  await p.evaluate(() => $('warehouse').contentWindow.markStockLabelsPrinted(null, 't1'));
  await cho(async () => (await p.evaluate(async () => (await NoiKho.st.collection('stock_containers_gieogieo').doc('t1').get()).data().labelPrinted)) === true);
  kiem('bấm «Đã dán» ghi thật vào tem', await p.evaluate(async () => (await NoiKho.st.collection('stock_containers_gieogieo').doc('t1').get()).data().labelPrinted === true), '');

  console.log(dat + ' đạt, ' + loi + ' hỏng');
  await br.close(); web.close(); process.exit(loi ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
