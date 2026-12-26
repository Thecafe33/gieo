// Review lần 9 + 10: tính riêng thu dở, biên nhận CK, hoàn tiền ghi không được, topping sau giao két, chỉ có ly tặng thì không thu, lý do xoá.
// Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../noi_kho/e2e_noi_l9.js"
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
  await rest('PUT', 'toppings_gieogieo', { tcd: { name: 'Trân châu', price: 10000, priceTogo: 10000 } }); await rest('DELETE', 'bank_confirmations'); await rest('DELETE', 'togoSettings_gieogieo'); await rest('DELETE', 'menu_gieogieo');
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
  for (let i = 0; i < 2; i++) await checkIn(i);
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

  const xoa = id => p.evaluate(id => { moDe(id); hoiXoaDon(); $('pin-nhap').value = '3337'; $('xoa-ly').value = 'thử'; xacPin(); }, id);
  const daHuy = async d => cho(async () => Object.values((await rest('GET', 'orders_gieogieo')) || {}).flatMap(Object.values).flatMap(Object.values).flatMap(Object.values).some(b => b.billCode === d.bill && b.trangThai === 'huy'), 10000);
  const hoi = () => p.evaluate(() => !!$('o-traket') && !$('o-traket').classList.contains('an'));
  const traLoi = async tra => { await p.waitForFunction(() => $('o-traket') && !$('o-traket').classList.contains('an'), null, { timeout: 8000 }); await p.evaluate(t => $(t ? 'tk-tra' : 'tk-khong').click(), tra); await ngu(900); };
  const doanSo = async n => (await tat('shift_segments_gieogieo')).find(x => x.seq === n);
  const tongHoan = d => Object.values((d && d.hoanBill) || {}).reduce((a, x) => a + x.tien, 0);


  const bill = async () => Object.values((await rest('GET', 'orders_gieogieo')) || {}).flatMap(Object.values).flatMap(Object.values).flatMap(Object.values).filter(b => b.billCode);
  const soBill = async () => (await bill()).filter(b => b.trangThai !== 'huy').length;
  const hienMo = id => p.evaluate(id => !!$(id) && !$(id).classList.contains('an'), id);
  const gio = n => p.evaluate(n => { monDangChon = monOf('ts'); for (let i = 0; i < n; i++) themMon('M'); }, n);
  const napLai = async () => {
    await p.goto(URL_);
    await p.waitForFunction(() => window.NoiKho && NoiKho.caSanSang && NoiKho.menuSanSang, null, { timeout: 30000 });
    await p.evaluate(() => { const g = window.toast; window.toast = m => { console.log('TOAST ' + m); g(m); }; typeof dongChao === 'function' && dongChao(); const d = $('m-dn'); d && d.classList.add('an'); });
  };
  const mot = async ten => { await ngu(1200); const ds = await p.evaluate(() => DON.map(d => [d.id, d.bill])); kiem(ten + ': lịch sử không hiện đơn nào hai lần', ds.length === new Set(ds.map(d => d[1])).size, ds); };
  const dongMoi = () => p.evaluate(() => { dongLop('o-pin'); dongLop('o-chan'); dongXong(); });

  // ── 1. Tính riêng thu dở ──
  await gio(2);
  await p.evaluate(() => { moMan('m-tt'); moTach(); tachChon[tachDs[0].id] = true; veTach(); traTach('cash'); });
  await ngu(500);
  await p.evaluate(() => document.querySelector('#m-tach .x').click()); await ngu(600);
  kiem('1. bấm X khi đã thu một phần: hỏi mã quản lý, chưa rời màn', await hienMo('o-pin') && await hienMo('m-tach'), await p.evaluate(() => manHienTai));
  await dongMoi();
  await p.evaluate(() => moMan('m-ban')); await ngu(600);
  kiem('1. giỏ bị khoá: không sang được màn bán', await hienMo('m-tach'), await p.evaluate(() => manHienTai));
  const bill0 = await soBill();
  await napLai(); await ngu(2500);
  const con = await p.evaluate(() => ({ man: manHienTai, da: tachLan.length, con: $('tach-con').textContent, ly: gio.reduce((a, l) => a + l.sl, 0) }));
  kiem('1. tắt app mở lại: vẫn còn phần đã thu, chỉ thu nốt 30.000', con.man === 'm-tach' && con.da === 1 && con.con.includes('30.000') && con.ly === 2, con);
  await p.evaluate(() => { const c = tachDs.find(x => !tachDa[x.id]); tachChon[c.id] = true; veTach(); traTach('cash'); });
  await cho(async () => await soBill() === bill0 + 1, 15000); await ngu(2500);
  let ds = (await bill()).filter(b => b.method === 'TÍNH RIÊNG');
  kiem('1. đúng một bill 60.000, hai lần thu', ds.length === 1 && ds[0].total === 60000 && Object.values(ds[0].splitGroups).length === 2 && await soBill() === bill0 + 1, ds);
  await mot('1. tính riêng thu nốt sau khi mở lại');
  await napLai(); await ngu(2500);
  kiem('1. mở lại lần nữa: không còn gì treo, không tạo bill thứ hai', await soBill() === bill0 + 1 && await p.evaluate(() => tachLan.length === 0 && !gio.length));
  // Huỷ có mã quản lý thì mở khoá.
  await gio(2);
  await p.evaluate(() => { moMan('m-tt'); moTach(); tachChon[tachDs[0].id] = true; veTach(); traTach('cash'); }); await ngu(400);
  await p.evaluate(() => document.querySelector('#m-tach .x').click()); await pin('3337'); await ngu(600);
  await napLai(); await ngu(2000);
  kiem('1. quản lý huỷ tách bill: hết khoá, mở lại không còn phần đã thu', await p.evaluate(() => tachLan.length === 0 && manHienTai !== 'm-tach'));
  await p.evaluate(() => { gio = []; veBan(); });

  // ── 2. Biên nhận chuyển khoản ──
  const bill1 = await soBill();
  await gio(1);
  const ma = await p.evaluate(() => { window.__that = NoiKho.banHang; NoiKho.banHang = async () => { throw new Error('thử: chưa lưu được'); }; moMan('m-tt'); chonPT('ck'); return CK.ma; });
  await rest('PUT', 'bank_confirmations/' + ma, { amount: 30000 }); await ngu(2000);
  kiem('2. chưa lưu được bill thì biên nhận vẫn còn trên máy chủ', !!(await rest('GET', 'bank_confirmations/' + ma)), await rest('GET', 'bank_confirmations/' + ma));
  await napLai();
  const tuLuu = await cho(async () => await soBill() === bill1 + 1, 15000);
  ds = (await bill()).filter(b => b.bankOrderId === ma);
  kiem('2. tắt app mở lại: bill tự lưu đúng một lần, không phải chuyển khoản lại', tuLuu && ds.length === 1 && ds[0].total === 30000, ds);
  kiem('2. lưu xong mới xoá biên nhận', await cho(async () => !(await rest('GET', 'bank_confirmations/' + ma))));
  await mot('2. chuyển khoản tự lưu sau khi mở lại');
  await ngu(1500); await dongMoi();
  const ma2 = await p.evaluate(() => { monDangChon = monOf('ts'); themMon('M'); moMan('m-tt'); chonPT('ck'); return CK.ma; });
  await rest('PUT', 'bank_confirmations/' + ma2, { amount: 30000 });
  kiem('2. chuyển khoản bình thường: có bill, biên nhận được dọn', await cho(async () => await soBill() === bill1 + 2 && !(await rest('GET', 'bank_confirmations/' + ma2)), 15000), await rest('GET', 'bank_confirmations/' + ma2));
  await ngu(1500); await dongMoi();

  // ── 5. Chỉ có ly tặng: không thanh toán được, phải mua thêm 1 ly khác ──
  const bill2 = await soBill();
  const thuTang = (pt, top, ly) => p.evaluate(([pt, top, ly]) => {
    gio = []; for (let i = 0; i < ly; i++) { monDangChon = monOf('ts'); themMon('M'); const l = gio[gio.length - 1]; l.gia = 0; l.k += '_' + i; if (top) l.tops = [{ id: 'tcd', ten: 'Trân châu', gia: 10000, sl: 1 }]; }
    veBan(); moMan('m-tt'); if (pt === 'tach') moTach(); else chonPT(pt); return { man: manHienTai, ck: !!CK, tong: tongCuoi() };
  }, [pt, top, ly]);
  for (const [ten, pt, top, ly] of [['0đ · tiền mặt', 'cash', false, 1], ['0đ · chuyển khoản', 'ck', false, 1], ['ly tặng thêm topping · tiền mặt', 'cash', true, 1], ['ly tặng thêm topping · chuyển khoản', 'ck', true, 1], ['hai ly tặng thêm topping · tách bill', 'tach', true, 2]]) {
    const r = await thuTang(pt, top, ly);
    kiem('5. chỉ có ly tặng (' + ten + '): không qua bước thu tiền', r.man === 'm-tt' && !r.ck, r);
  }
  kiem('5. không bill nào được lưu', await soBill() === bill2);
  const kem = await p.evaluate(() => { monDangChon = monOf('ts'); themMon('L'); veBan(); moMan('m-tt'); chonPT('cash'); return { man: manHienTai, khoa: $('tm-ok').disabled }; });
  kiem('5. mua thêm 1 ly khác thì thanh toán được', kem.man === 'm-tm' && !kem.khoa, kem);
  await p.evaluate(() => { gio = []; veBan(); });

  // ── 4. Topping thu sau giao két ──
  const a = await ban(1, 'Tiền mặt');
  so.tm = 0;
  ket = 900000 + (await bill()).filter(b => b.trangThai !== 'huy').reduce((s, b) => s + (b.method === 'TIỀN MẶT' ? b.total : b.method === 'TÍNH RIÊNG' ? Object.values(b.splitGroups).filter(g => g.method === 'TIỀN MẶT').reduce((x, g) => x + g.total, 0) : 0), 0);
  await giaoKet(0, 1);
  const them = id => p.evaluate(async id => { deId = id; veDe(); AD = { buoc: 3, ly: 0, tops: { tcd: 1 }, ht: 'TIỀN MẶT', dua: 10000 }; await xongAddon(); }, id);
  await them(a.id); await ngu(1500); ket += 10000;
  await giaoKet(1, 0);
  let d2 = (await tat('shift_segments_gieogieo')).find(x => x.seq === 2);
  kiem('4. topping thu sau giao két tính vào đoạn đang giữ két, không báo dư', d2.expectedEndCash === ket && d2.variance === 0, [ket, d2]);

  // ── 3 + 4 + 7. Xoá bill có topping, đã qua giao két, lúc chưa ghi được sổ két ──
  const b = await ban(1, 'Tiền mặt');
  await giaoKet(0, 1);                               // đoạn 4: tiền của bill b đã đếm ở đoạn trước
  await them(b.id); await ngu(1500); ket += 10000;   // topping thu ở đoạn đang giữ két
  await p.evaluate(() => NoiKho.st.disableNetwork());
  await p.evaluate(id => { moDe(id); hoiXoaDon(); $('pin-nhap').value = '3337'; $('xoa-ly').value = 'Khách đổi ý'; xacPin(); }, b.id);
  await p.waitForFunction(() => $('o-traket') && !$('o-traket').classList.contains('an'), null, { timeout: 12000 });
  const tienHoi = await p.evaluate(() => $('tk-phu').textContent);
  kiem('4. hỏi trả đúng tổng tiền mặt khách đã đưa (gồm topping)', tienHoi.includes('40.000'), tienHoi);
  await p.evaluate(() => $('tk-tra').click()); ket -= 40000;
  await cho(async () => (await bill()).some(x => x.billCode === b.bill && x.trangThai === 'huy'), 10000); await ngu(1500);
  const huy = (await bill()).find(x => x.billCode === b.bill);
  kiem('7. lý do xoá bill lên máy chủ', huy.huy && huy.huy.lyDo === 'Khách đổi ý', huy.huy);
  await napLai();                                    // tắt app khi sổ két chưa ghi được; mở lại có mạng
  let d4;
  const gui = await cho(async () => { d4 = (await tat('shift_segments_gieogieo')).find(x => x.seq === 4); return tongHoan(d4) === 30000; }, 20000);
  kiem('3. tiền trả khách tự gửi lại sau khi mở app; chỉ trừ phần thu ở đoạn trước', gui, d4);
  await giaoKet(1, 0);
  d4 = (await tat('shift_segments_gieogieo')).find(x => x.seq === 4);
  kiem('3+4. giao két sau khi trả khách: không lệch', d4.expectedEndCash === ket && d4.variance === 0, [ket, d4]);

  // ── Review 10 · R1: bill đã lên máy chủ, mở lại mà hỏi máy chủ bị lỗi ──
  await napLai(); await ngu(1500);
  const tra = async () => (await rest('GET', 'active_units_gieogieo/tea/A/unitBase'));
  const bill3 = await soBill(), ton = await tra();
  await gio(1);
  await p.evaluate(() => { const g = NoiKho.banHang; NoiKho.banHang = async (...a) => { await g.apply(NoiKho, a); await new Promise(() => {}); };   // tắt app ngay sau khi gửi
    moMan('m-tt'); chonPT('ck'); ckHoanTat({ nv: 'Lan' }); });
  kiem('R1. bill đã lên máy chủ, bản dở còn trên máy', await cho(async () => await soBill() === bill3 + 1) && await p.evaluate(() => !!localStorage.getItem('gg_thu_dang_do')));
  await p.goto(URL_);
  await p.waitForFunction(() => window.NoiKho && NoiKho.daLuu, null, { polling: 5 });
  await p.evaluate(() => { NoiKho.daLuu = async () => { window.__hoiLoi = 1; throw new Error('thử: máy chủ chậm'); }; });
  await p.waitForFunction(() => window.__hoiLoi, null, { timeout: 30000 }); await ngu(3500);
  kiem('R1. gửi lại đúng mã lần trước: vẫn một bill, tồn trừ một lần', await soBill() === bill3 + 1 && await tra() === ton - 10, [await soBill(), bill3, await tra(), ton]);
  kiem('R1. xong thì hết bản dở', await p.evaluate(() => !localStorage.getItem('gg_thu_dang_do') && !gio.length));
  await napLai(); await ngu(1500);
  await mot('R1');

  // ── R2: hết chỗ ở localStorage lúc thu nhóm giữa ──
  const bill4 = await soBill();
  await gio(3);
  await p.evaluate(() => { moMan('m-tt'); moTach(); thuTach([tachDs[0].id], 'TIỀN MẶT'); });
  await rest('PUT', 'bank_confirmations/GGR2TEST', { amount: 30000 });
  await p.evaluate(() => { const g = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'gg_thu_dang_do') throw new Error('QuotaExceededError'); return g.call(this, k, v); };
    thuTach([tachDs[1].id], 'CHUYỂN KHOẢN', { ma: 'GGR2TEST' }); });
  kiem('R2. kho thứ hai nhận được thì mới dọn biên nhận', await cho(async () => !(await rest('GET', 'bank_confirmations/GGR2TEST'))));
  await napLai(); await ngu(2500);
  const r2 = await p.evaluate(() => ({ man: manHienTai, da: tachLan.length, ma: tachLan.map(x => x.ck).filter(Boolean) }));
  kiem('R2. mở lại: còn đủ hai nhóm đã thu, không thu lại', r2.man === 'm-tach' && r2.da === 2 && r2.ma[0] === 'GGR2TEST', r2);
  await p.evaluate(() => { thuTach([tachDs.find(c => !tachDa[c.id]).id], 'TIỀN MẶT'); });
  kiem('R2. thu nốt: một bill ba lần thu', await cho(async () => await soBill() === bill4 + 1, 15000));
  await ngu(2000); await dongMoi();

  // ── R3: đã trả khách rồi tắt app khi việc xoá chưa xong · xoá bị từ chối ──
  const doanCuoi = async () => (await tat('shift_segments_gieogieo')).sort((a, b) => b.seq - a.seq)[0];
  await p.evaluate(() => { gio = []; veBan(); });
  ket += 60000;                                      // hai ly tiền mặt của ca R2
  const e1 = await ban(1, 'Tiền mặt'), e2 = await ban(1, 'Tiền mặt');
  const seqTruoc = (await doanCuoi()).seq;
  await giaoKet(0, 1);
  kiem('R3. đang ở đoạn két mới', (await doanCuoi()).seq === seqTruoc + 1, await doanCuoi());
  const xoaTra = id => p.evaluate(id => { moDe(id); hoiXoaDon(); $('pin-nhap').value = '3337'; $('xoa-ly').value = 'thử'; xacPin(); }, id);
  await p.evaluate(() => { const g = NoiKho.huyBill; NoiKho.huyBill = async (...a) => { await g.apply(NoiKho, a); await new Promise(() => {}); }; });
  await xoaTra(e1.id); await traLoi(true);
  kiem('R3. vừa bấm «Đã trả khách» là đã nhớ trên máy', await p.evaluate(() => (JSON.parse(localStorage.getItem('gg_hoan_treo')) || []).length === 1));
  await napLai();
  kiem('R3. mở lại: tự ghi vào két đúng một lần', await cho(async () => tongHoan(await doanCuoi()) === e1.t, 20000), await doanCuoi());
  await p.evaluate(() => { NoiKho.huyBill = async () => { throw new Error('thử: máy chủ không nhận'); }; });
  await xoaTra(e2.id); await traLoi(true);
  kiem('R3. xoá bị từ chối mà đã trả: vẫn trừ két', await cho(async () => tongHoan(await doanCuoi()) === e1.t + e2.t, 15000), await doanCuoi());
  kiem('R3. và báo Quản lý đối chiếu', await cho(async () => (await tat('alerts_gieogieo')).some(a => a.type === 'quay_doi_chieu' && a.id === 'hoan_' + e2.id), 10000), await tat('alerts_gieogieo'));

  console.log('\n' + dat + ' đạt, ' + loi + ' hỏng');
  await br.close(); web.close();
  process.exit(loi ? 1 : 0);
})().catch(e => { console.log('Error', e.message.slice(0, 400)); console.log(dat + ' đạt, ' + (loi + 1) + ' hỏng'); process.exit(1); });
