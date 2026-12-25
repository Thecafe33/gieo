// Một ngày 5 người trên Firebase giả lập: chấm công → mở ca → bán → giao két 3 lượt → xoá bill, chi phí → kết ca → đóng ngày,
// rồi đối chiếu tiền từng đoạn két, chuyển khoản, tồn theo mã và chấm công với những gì đã bấm.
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

const TEN = ['Lan Thử', 'Minh Thử', 'Hoa Thử', 'Nam Thử', 'Vy Thử'], PIN = ['1111', '2222', '3333', '4444', '5555'];
const DU_LIEU = () => ({
  employees_gieogieo: Object.fromEntries(TEN.map((t, i) => ['e' + (i + 1), { fullName: t, pin: PIN[i], active: true, payType: 'hourly', hourlyRate: 22000 + i * 1000, roles: ['barista'] }])),
  inventory_items_gieogieo: {
    tea: { name: 'Trà', unit: 'g', trackingMode: 'unit', stockManaged: true, active: true, currentStock: 1000, costPerUnit: 1, countUnitName: 'gói', packagingUnits: [{ name: 'gói', baseQty: 1000 }] },
    cups: { name: 'Ly', unit: 'cái', trackingMode: 'none', stockManaged: true, active: true, currentStock: 200, packagingUnits: [] }
  },
  recipes_gieogieo: { 'togo:ts': { sizes: { M: [{ itemId: 'tea', qty: 10 }, { itemId: 'cups', qty: 1 }] } } },
  stock_containers_gieogieo: { A: { itemId: 'tea', itemName: 'Trà', code: 'STA', status: 'open', baseQty: 1000, unitBase: 1000, unit: 'g', labelPrinted: true, receivedAt: '2026-12-20T00:00:00Z', openedAt: '2026-12-21T01:00:00Z', openShelfLifeHours: 0 } },
  finance_gieogieo: { current: { cashToleranceAmount: 1000 } },
  daily_closings_gieogieo: { [HOM_QUA]: { businessDate: HOM_QUA, status: 'closed', retainedAmount: 900000 } }
});

(async () => {
  await new Promise(r => web.listen(0, '127.0.0.1', r));
  const WEB = 'http://127.0.0.1:' + web.address().port + '/Posgieo%202.0/chay_thu/thu_posgieo_moi_' + (process.env.VO || 'v35') + '.html';
  await rest('PUT', '.settings/rules', fs.readFileSync(path.join(ROOT, 'tools/loi_ghi/rules_thu.json'), 'utf8'));
  await rest('DELETE', 'orders_gieogieo'); await rest('DELETE', 'active_units_gieogieo'); await rest('DELETE', 'rev_marks_gieogieo');
  await fetch(`http://127.0.0.1:${FS}/emulator/v1/projects/demo-gieo/databases/(default)/documents`, { method: 'DELETE' });
  await rest('PUT', 'menu_togo_gieogieo', { ts: { name: 'Trà sữa Gieo', priceM: 30000, priceL: 35000, type: 'Trà sữa' } });
  await rest('DELETE', 'toppings_gieogieo'); await rest('DELETE', 'togoSettings_gieogieo'); await rest('DELETE', 'menu_gieogieo');
  await rest('PUT', 'active_units_gieogieo', { tea: { A: { code: 'STA', unitBase: 1000, openedAt: '2026-12-21T01:00:00Z', capacity: 1000, unit: 'g' } } });

  const br = await chromium.launch();
  const c = await br.newContext({ viewport: { width: 420, height: 860 } });
  await c.route('**/*', route => {
    const u = route.request().url();
    if (u.startsWith('https://www.gstatic.com/firebasejs/')) return route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(SDK, u.split('/').pop())) });
    if (u.startsWith('http://127.0.0.1') || u.startsWith('ws://127.0.0.1') || u.startsWith('data:') || u.startsWith('about:')) return route.continue();
    return route.abort();
  });
  await c.addInitScript(() => { if (!localStorage.getItem('gieo_store_v1') && !localStorage.getItem('thu_chua_gan')) localStorage.setItem('gieo_store_v1', JSON.stringify({ storeId: 'gg01', code: 'GG0001', name: 'Gieo Gieo 01' })); });
  const p = await c.newPage();
  p.on('pageerror', e => { console.log('pageerror', e.message); loi++; });
  p.on('console', m => { if (/^TOAST/.test(m.text()) || m.type() === 'error') console.log(m.text().slice(0, 300)); });
  const URL_ = WEB + '?kho=emu&rt=' + RT + '&fs=' + FS;
  await p.goto(URL_);
  await p.waitForFunction(() => window.NoiKho);
  await p.evaluate(() => NoiKho.sanSang.then(() => true));
  await p.evaluate(async du => { for (const [c, docs] of Object.entries(du)) for (const [id, d] of Object.entries(docs)) await NoiKho.st.collection(c).doc(id).set(d); }, DU_LIEU());
  await p.goto(URL_);                                   // nạp lại để đọc dữ liệu vừa gieo
  await p.waitForFunction(() => window.NoiKho && NoiKho.caSanSang && NoiKho.menuSanSang, null, { timeout: 30000 });
  await p.evaluate(() => { const g = window.toast; window.toast = m => { console.log('TOAST ' + m); g(m); }; typeof dongChao === 'function' && dongChao(); const d = $('m-dn'); d && d.classList.add('an'); });

  // Đọc thẳng máy chủ: máy chủ giả lập thỉnh thoảng đẩy xuống trình duyệt bản «chưa có» ngay sau khi ghi.
  const giai = v => 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, giai(x)]))
    : 'arrayValue' in v ? (v.arrayValue.values || []).map(giai) : 'integerValue' in v ? Number(v.integerValue) : 'nullValue' in v ? null : Object.values(v)[0];
  const doc = async (c, id) => {
    const r = await fetch(`http://127.0.0.1:${FS}/v1/projects/demo-gieo/databases/(default)/documents/${c}/${id}`, { headers: { Authorization: 'Bearer owner' } });
    return r.ok ? giai({ mapValue: await r.json() }) : null;
  };
  const tat = c => p.evaluate(async c => (await NoiKho.st.collection(c).get()).docs.map(d => ({ id: d.id, ...d.data() })), c);
  const cho = async (f, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await ngu(150); } return false; };
  const chu = () => p.evaluate(() => $('ca-cuon').innerText);
  const toiMan = async (re, ms) => cho(async () => re.test(await chu()), ms);
  const pin = async v => { await p.waitForFunction(() => !$('o-pin').classList.contains('an'), null, { timeout: 8000 }); await p.evaluate(v => { $('pin-nhap').value = v; xacPin(); }, v); await ngu(250); };
  // App báo «đợi giây lát» (lần lưu trước chưa xong, máy chậm) thì bấm lại như nhân viên.
  const bam = async sel => {
    for (let lan = 0; ; lan++) {
      const doi = await p.evaluate(s => {
        const n = document.querySelector(s); if (!n) throw new Error('không thấy ' + s); if (n.disabled) throw new Error('nút đang tắt ' + s);
        const g = window.toast; let doi = false; window.toast = m => { if (/^Đang xử lý/.test(m)) doi = true; else g(m); };
        try { n.click(); } finally { window.toast = g; } return doi; }, sel);
      if (!doi || lan > 40) return; await ngu(250);
    }
  };
  const nutChu = t => p.evaluate(t => { const n = [...document.querySelectorAll('#m-ca button')].find(b => b.textContent.trim().startsWith(t)); if (!n) throw new Error('không thấy nút ' + t); if (n.disabled) throw new Error('nút đang tắt ' + t); n.click(); }, t);
  const go = (sel, v) => p.evaluate(([s, v]) => { const i = document.querySelector(s); if (!i) throw new Error('không thấy ô ' + s); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, [sel, v]);
  const demTien = obj => p.evaluate(o => { for (const [d, n] of Object.entries(o)) { $('ms-' + d).value = n; $('ms-' + d).dispatchEvent(new Event('input', { bubbles: true })); } }, obj);

  const chup = async ten => { if (!process.env.ANH_DIR) return; await p.evaluate(() => { $('toast').classList.add('an'); dongLop('o-chan'); }); await ngu(700); await p.screenshot({ path: process.env.ANH_DIR + '/' + ten + '.png' }); };
  // ── Chấm công 5 người, mở ca ──
  await p.evaluate(() => { dongLop('o-chan'); moCa(); });
  await toiMan(/Chấm công/);
  const checkIn = async i => { await go('#cin-pin', PIN[i]); await nutChu('Check-in'); await cho(async () => (await tat('employee_shifts_gieogieo')).filter(x => x.employeeId === 'e' + (i + 1)).length === 1); await ngu(500); };
  for (let i = 0; i < 5; i++) await checkIn(i);
  kiem('5 người check-in: đúng 5 ca', (await tat('employee_shifts_gieogieo')).length === 5);
  await nutChu('Bắt đầu ca'); await toiMan(/Ai mở ca/); await nutChu('Lan'); await pin('1111');
  await p.waitForFunction(() => !!$('ms-500000'), null, { timeout: 10000 });
  // Đếm đúng một số tiền bằng các tờ đang có trên màn.
  const dem = tien => p.evaluate(tien => {
    const o = [...document.querySelectorAll('input[id^="ms-"]')].map(e => [Number(e.id.slice(3)), e]).sort((a, b) => b[0] - a[0]);
    let con = tien;
    for (const [m, e] of o) { const n = Math.floor(con / m); con -= n * m; e.value = n || ''; e.dispatchEvent(new Event('input', { bubbles: true })); }
    return con;
  }, tien);
  kiem('đếm được đúng quỹ đầu ca', await dem(900000) === 0);
  await p.evaluate(() => moCaXong());
  kiem('mở ca xong thì bán được', await cho(() => p.evaluate(() => duocBan() === true), 15000), await chu());

  // ── Sổ tay của bài thử: mọi thứ đã bấm ──
  const so = { tm: 0, ck: 0, chi: 0, ly: 0 };
  let ket = 900000;                                   // tiền phải có trong két
  const ban = async (n, ht) => {
    const d = await p.evaluate(async ([n, ht]) => { monDangChon = monOf('ts'); for (let i = 0; i < n; i++) themMon('M'); const t = tongCuoi(); await xongDon(ht, 0, ht === 'Chuyển khoản' ? { ma: 'GG' + Math.random().toString(36).slice(2, 8) } : undefined); return { id: DON[0].id, bill: DON[0].bill, t }; }, [n, ht]);
    so.ly += n; if (ht === 'Tiền mặt') { so.tm += d.t; ket += d.t; } else so.ck += d.t;
    await ngu(700); return d;
  };
  const chiPhi = async (nghin, dm, maNv) => {
    const truoc = (await tat('expenses_gieogieo')).length;
    await p.evaluate(([v, dm, pn]) => { moCp(); cpDm = dm; veCp(); $('cp-tien').value = v; $('cp-pin').value = pn; ghiChiPhi(); }, [String(nghin), dm, maNv]);
    await cho(async () => (await tat('expenses_gieogieo')).length === truoc + 1);
    so.chi += nghin * 1000; ket -= nghin * 1000; await ngu(600);
    await p.evaluate(() => { moMan('m-ban'); });
  };
  const soDoan = async () => (await tat('shift_segments_gieogieo')).length;
  const giaoKet = async (tu, den) => {
    const truoc = await soDoan();
    await p.evaluate(() => moCa()); await toiMan(/Giao két|Ca làm việc|Đang/);
    await p.evaluate(() => caGiao()); await toiMan(/giao cho/);
    await p.evaluate(t => { const s = $('ca-nhan'); s.value = [...s.options].find(o => o.textContent === t).value; }, TEN[den]);
    await nutChu('Bắt đầu đếm');
    await p.waitForFunction(() => !!$('ms-500000'), null, { timeout: 10000 });
    await dem(ket); await p.evaluate(() => caKy()); await pin(PIN[tu]);
    await p.waitForFunction(() => /Nhận két/.test($('ca-cuon').innerText), null, { timeout: 10000 });
    await dem(ket); await p.evaluate(() => caKy()); await pin(PIN[den]);
    const xong = await cho(async () => (await soDoan()) === truoc + 1, 15000);
    kiem('giao két ' + TEN[tu] + ' → ' + TEN[den] + ' (' + ket.toLocaleString('vi-VN') + ')', xong, await chu());
    await toiMan(/Đã giao két/); await nutChu('Về ca làm việc'); await ngu(500);
  };
  const checkOut = async i => {
    await p.evaluate(() => moCa()); await ngu(500);
    await go('#cin-pin', PIN[i]); await nutChu('Check-out');
    const xong = await cho(async () => (await tat('employee_shifts_gieogieo')).find(x => x.employeeId === 'e' + (i + 1)).checkedOutAt, 10000);
    kiem('check-out ' + TEN[i], xong, await chu());
    await ngu(600); await p.evaluate(() => moMan('m-ban'));
  };

  // ── Đoạn 1: Lan giữ két ──
  await ban(1, 'Tiền mặt'); await ban(2, 'Chuyển khoản'); await ban(3, 'Tiền mặt'); await chiPhi(20, 'Ống hút', '2222');
  await giaoKet(0, 1);
  // ── Đoạn 2: Minh giữ két; có một bill bấm nhầm, xoá ──
  await ban(2, 'Tiền mặt');
  const nham = await ban(1, 'Tiền mặt');
  await p.evaluate(id => { deId = id; hoiXoaDon(); $('pin-nhap').value = '3337'; $('xoa-ly').value = 'bấm nhầm'; xacPin(); }, nham.id);
  const xoaXong = await cho(async () => Object.values((await rest('GET', 'orders_gieogieo')) || {}).flatMap(Object.values).flatMap(Object.values).flatMap(Object.values).some(b => b.billCode === nham.bill && b.trangThai === 'huy'), 10000);
  kiem('xoá bill bấm nhầm', xoaXong);
  so.tm -= nham.t; ket -= nham.t; so.ly -= 1;
  await ngu(800); await p.evaluate(() => moMan('m-ban'));
  await ban(1, 'Chuyển khoản');
  await checkOut(0);
  await giaoKet(1, 2);
  // ── Đoạn 3: Hoa giữ két ──
  await ban(4, 'Tiền mặt'); await ban(2, 'Chuyển khoản'); await chiPhi(35, 'Nước đá', '3333');
  await checkOut(1);
  await giaoKet(2, 3);
  // ── Đoạn 4: Nam giữ két tới cuối ngày ──
  await ban(2, 'Tiền mặt'); await ban(1, 'Tiền mặt'); await ban(3, 'Chuyển khoản');
  await checkOut(2); await checkOut(4);

  // ── Kết ca, bàn giao, đóng ngày ──
  await p.evaluate(() => moCa()); await ngu(500);
  await nutChu('Kết ca'); await nutChu('Đối soát tiền mặt');
  await p.waitForFunction(() => !!$('ms-500000'), null, { timeout: 10000 });
  await dem(ket); await bam('#ca-ok');
  await cho(async () => !!(await doc('daily_closings_gieogieo', HOM_NAY))?.cashPassedAt, 15000);
  let dg = await doc('daily_closings_gieogieo', HOM_NAY);
  kiem('đối soát cuối ngày: số phải có khớp sổ tay, không lệch', !!dg && dg.finalExpectedCash === ket && dg.finalVariance === 0 && dg.closingStaff === 'Nam Thử', [ket, dg]);
  kiem('tới bước bàn giao tiền', await toiMan(/Bàn giao tiền/, 20000), await chu());
  await p.evaluate(() => { $('ca-giu').value = '900000'; caCon(); }); await nutChu('Xác nhận đã bàn giao'); await pin('1111');
  await cho(async () => !!(await doc('handover_records_gieogieo', HOM_NAY)));
  const bg = await doc('handover_records_gieogieo', HOM_NAY);
  kiem('bàn giao: nộp đúng phần dư', !!bg && bg.actualCash === ket && bg.handedOverAmount === ket - 900000 && bg.recipientEmployeeId === 'e1', [ket, bg]);
  await toiMan(/Đóng ngày/);
  await p.evaluate(() => $('dc-bill').click()); await bam('#dc-ok'); await pin('4444');
  await cho(async () => (await doc('daily_closings_gieogieo', HOM_NAY)).status === 'closed', 40000);
  dg = await doc('daily_closings_gieogieo', HOM_NAY);
  kiem('đóng ngày được', dg.status === 'closed' && dg.closedByEmployeeId === 'e4', [dg, await chu()]);

  // ── Đối chiếu ──
  const bills = Object.values((await rest('GET', 'orders_gieogieo')) || {}).flatMap(Object.values).flatMap(Object.values).flatMap(Object.values);
  const cong = ht => bills.filter(b => b.trangThai !== 'huy' && b.method === ht).reduce((t, b) => t + b.total, 0);
  kiem('bill trên máy chủ khớp sổ tay (tiền mặt, chuyển khoản)', cong('TIỀN MẶT') === so.tm && cong('CHUYỂN KHOẢN') === so.ck, { may: [cong('TIỀN MẶT'), cong('CHUYỂN KHOẢN')], so });
  kiem('chuyển khoản lúc đóng ngày đủ', dg.finalExpectedBank === so.ck, [dg.finalExpectedBank, so.ck]);
  const doan = (await tat('shift_segments_gieogieo')).sort((a, b) => a.seq - b.seq);
  kiem('4 đoạn két nối nhau, không lệch', doan.length === 4 && doan.every((d, i) => (!i || d.startCash === doan[i - 1].endCash) && (d.variance || 0) === 0)
    && doan.slice(0, 3).every(d => d.expectedEndCash === d.startCash + d.cashSales - d.cashExpenses), doan.map(d => [d.seq, d.custodianName, d.startCash, d.cashSales, d.cashExpenses, d.expectedEndCash, d.endCash, d.variance, d.status]));
  kiem('tổng tiền mặt và chi của các đoạn khớp sổ tay', 900000 + so.tm - so.chi === ket && doan.reduce((t, d) => t + d.cashSales, 0) === so.tm && doan.reduce((t, d) => t + d.cashExpenses, 0) === so.chi, [so, ket]);
  const ma = await rest('GET', 'active_units_gieogieo/tea/A'), a = await doc('stock_containers_gieogieo', 'A'), tra = await doc('inventory_items_gieogieo', 'tea'), ly = await doc('inventory_items_gieogieo', 'cups');
  const conTra = 1000 - so.ly * 10;
  kiem('trà: mã đang mở, hồ sơ và tồn hiển thị đều còn ' + conTra, ma.unitBase === conTra && a.unitBase === conTra && tra.currentStock === conTra, [ma.unitBase, a.unitBase, tra.currentStock, so.ly]);
  kiem('ly: còn ' + (200 - so.ly), ly.currentStock === 200 - so.ly, [ly.currentStock, so.ly]);
  const cc = await tat('employee_shifts_gieogieo');
  kiem('chấm công: 5 ca, ai cũng đã ra, đúng lương giờ', cc.length === 5 && cc.every(x => x.checkedOutAt && x.payTerms.hourlyRate === 21000 + Number(x.employeeId.slice(1)) * 1000), cc.map(x => [x.employeeId, !!x.checkedOutAt, x.payTerms.hourlyRate]));
  kiem('chi phí: hai khoản đúng số', (await tat('expenses_gieogieo')).reduce((t, x) => t + x.amount, 0) === so.chi);

  console.log('\n' + dat + ' đạt, ' + loi + ' hỏng');
  await br.close(); web.close();
  process.exit(loi ? 1 : 0);
})().catch(e => { console.log('Error', e.message.slice(0, 400)); console.log(dat + ' đạt, ' + (loi + 1) + ' hỏng'); process.exit(1); });
