// Màn Ca + Chi phí của vỏ trên Firebase giả lập: chạy trọn một ngày (chấm công → mở ca → bán → giao két → kết ca → đóng ngày).
// Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../noi_kho/e2e_noi_ca.js"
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

const DU_LIEU = () => ({
  employees_gieogieo: {
    e1: { fullName: 'Lan Thử', pin: '1111', active: true, payType: 'hourly', hourlyRate: 25000, roles: ['barista'] },
    e2: { fullName: 'Minh Thử', pin: '2222', active: true, payType: 'hourly', hourlyRate: 22000 }
  },
  inventory_items_gieogieo: {
    tea: { name: 'Trà', unit: 'g', vesselIds: ['v1'], shiftCountTiming: 'close', countUnitName: 'gói', trackingMode: 'unit', stockManaged: true, active: true, currentStock: 300, costPerUnit: 1, packagingUnits: [{ name: 'gói', baseQty: 1000 }] },
    sugar: { name: 'Đường viên', unit: 'cái', trackingMode: 'none', stockManaged: true, active: true, currentStock: 500, costPerUnit: 1, packagingUnits: [], shiftCountTiming: 'both', locationStock: { bar: 20 } },
    cups: { name: 'Ly', unit: 'cái', trackingMode: 'none', stockManaged: true, active: true, currentStock: 100, packagingUnits: [], locationStock: { bar: 30 } }
  },
  refill_rules_gieogieo: { r1: { itemId: 'cups', itemName: 'Ly', unit: 'cái', active: true, mustCount: true, countTiming: 'both', refillTiming: 'close', blockingClose: true, minBase: 50, targetBase: 100, sourceLocationId: 'store', destLocationId: 'bar', sourceLocationName: 'Kho tổng', destLocationName: 'Quầy pha' } },
  prep_items_gieogieo: { pearl: { name: 'Trân châu', unit: 'g', vesselIds: ['v1'], batchYield: 1000, batchInputs: [], currentStock: 1500, active: true } },
  prep_batches_gieogieo: {
    lo1: { prepId: 'pearl', prepName: 'Trân châu', status: 'active', qtyInitial: 1000, qtyRemaining: 1000, unitBase: 1000, batchCode: 'LO1', shelfLifeType: 'hours', finishedAt: new Date(Date.now() - 3600000).toISOString(), expiresAt: new Date(Date.now() + 90 * 86400000).toISOString(), unit: 'g' },
    cu: { prepId: 'pearl', prepName: 'Trân châu', status: 'active', qtyInitial: 500, qtyRemaining: 500, unitBase: 500, batchCode: 'LOCU', shelfLifeType: 'hours', finishedAt: new Date(Date.now() - 90000000).toISOString(), expiresAt: new Date(Date.now() - 3600000).toISOString(), unit: 'g' }
  },
  recipes_gieogieo: { 'togo:ts': { sizes: { M: [{ itemId: 'tea', qty: 10 }, { itemId: 'cups', qty: 1 }] } } },
  stock_containers_gieogieo: { A: { itemId: 'tea', itemName: 'Trà', code: 'STA', status: 'open', baseQty: 1000, unitBase: 300, unit: 'g', labelPrinted: true, receivedAt: '2026-12-20T00:00:00Z', openedAt: '2026-12-21T01:00:00Z', openShelfLifeHours: 24000 } },
  shift_checklists_gieogieo: {
    c1: { phase: 'open', label: 'Lau quầy', blocking: true, order: 1, active: true },
    c2: { phase: 'open', label: 'Châm quầy', blocking: true, order: 2, active: true, autoCheck: 'refill_below_min' },
    c3: { phase: 'close', label: 'Đổ rác', blocking: true, order: 1, active: true },
    c4: { phase: 'open', label: 'Châm đá', blocking: true, order: 3, active: true }
  },
  prep_vessels_gieogieo: { v1: { name: 'Khay thử', variants: [{ id: 'a', label: 'Mặc định', tareG: 200 }] } },
  finance_gieogieo: { current: { cashToleranceAmount: 1000 } },
  daily_closings_gieogieo: { [HOM_QUA]: { businessDate: HOM_QUA, status: 'closed', retainedAmount: 900000 } },
  handover_counts_gieogieo: { [HOM_QUA + '_close']: { businessDate: HOM_QUA, phase: 'close', staff: 'Lan Thử', staffEmployeeId: 'e1', lines: [{ itemId: 'cups', locationId: 'bar', countedQty: 40 }] } }
});

(async () => {
  await new Promise(r => web.listen(0, '127.0.0.1', r));
  const WEB = 'http://127.0.0.1:' + web.address().port + '/Posgieo%202.0/chay_thu/thu_posgieo_moi_' + (process.env.VO || 'v35') + '.html';
  await rest('PUT', '.settings/rules', fs.readFileSync(path.join(ROOT, 'tools/loi_ghi/rules_thu.json'), 'utf8'));
  await rest('DELETE', 'orders_gieogieo'); await rest('DELETE', 'active_units_gieogieo'); await rest('DELETE', 'rev_marks_gieogieo');
  await fetch(`http://127.0.0.1:${FS}/emulator/v1/projects/demo-gieo/databases/(default)/documents`, { method: 'DELETE' });
  await rest('PUT', 'menu_togo_gieogieo', { ts: { name: 'Trà sữa Gieo', priceM: 30000, priceL: 35000, type: 'Trà sữa' } });
  await rest('DELETE', 'toppings_gieogieo'); await rest('DELETE', 'togoSettings_gieogieo'); await rest('DELETE', 'menu_gieogieo');
  await rest('PUT', 'active_units_gieogieo', {
    tea: { A: { code: 'STA', unitBase: 300, openedAt: '2026-12-21T01:00:00Z', capacity: 1000, unit: 'g' } },
    pearl: { lo1: { code: 'LO1', unitBase: 1000, openedAt: new Date(Date.now() - 3600000).toISOString(), capacity: 1000, unit: 'g', chgBase: 1000, rev: 1 },
      cu: { code: 'LOCU', unitBase: 500, openedAt: new Date(Date.now() - 90000000).toISOString(), capacity: 500, unit: 'g', chgBase: 500, rev: 1 } }
  });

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
  // ── Chưa mở ca: không bán được ──
  kiem('chưa mở ca thì chặn bán', await p.evaluate(() => duocBan() === false));
  await p.evaluate(() => dongLop('o-chan'));

  // ── Chấm công ──
  await p.evaluate(() => moCa());
  await toiMan(/Chấm công/);
  await go('#cin-pin', '1111'); await nutChu('Check-in');
  let ca = [];
  await cho(async () => (ca = await tat('employee_shifts_gieogieo')).length === 1);
  kiem('check-in: ghi ca kèm điều khoản lương và vai', ca[0]?.employeeId === 'e1' && ca[0].payTerms.hourlyRate === 25000 && ca[0].roles[0] === 'barista' && ca[0].checkedOutAt === null, ca);
  await ngu(400);
  await go('#cin-pin', '2222'); await nutChu('Check-in');
  await cho(async () => (await tat('employee_shifts_gieogieo')).length === 2);

  // ── Mở ca: lệch quỹ so với hôm qua → bắt ghi lý do ──
  await ngu(400);
  await nutChu('Bắt đầu ca');
  kiem('hai người trong ca: hỏi ai mở ca trước khi đếm quỹ', await toiMan(/Ai mở ca\?[\s\S]*Lan Thử[\s\S]*Minh Thử/) && await p.evaluate(() => !$('ms-500000')), await chu());
  await chup('ai_mo_ca');
  await nutChu('Lan'); await pin('2222');
  kiem('chọn Lan mà nhập PIN của Minh: không nhận', await p.evaluate(() => !$('o-pin').classList.contains('an') && !$('ms-500000')));
  await pin('1111');
  kiem('nhập một lần rồi vào đếm quỹ, có tên người phụ trách', await toiMan(/Lan Thử phụ trách mở ca[\s\S]*Đổi người/) && await p.evaluate(() => !!$('ms-500000')), await chu());
  await chup('quy_dau_ca');
  // Từ đây tới lúc bán được: không hỏi PIN lần nào nữa.
  await p.evaluate(() => { window.__pin = []; const h = window.hoiPin; window.hoiPin = (...a) => { __pin.push(a[0]); return h(...a); }; });
  // Máy chủ thiếu luật kho: dừng TRƯỚC khi mở ca. Mất mạng (chưa biết) thì vẫn cho mở.
  await demTien({ 500000: 2 });
  await rest('PUT', '.settings/rules', '{"rules":{".read":"auth != null",".write":"auth != null"}}');
  await p.evaluate(() => moCaXong());
  kiem('thiếu luật máy chủ: báo rõ, chưa mở ca', await toiMan(/Chưa mở ca được[\s\S]*chưa cài luật kho/) && !(await doc('daily_openings_gieogieo', HOM_NAY)), await chu());
  await rest('PUT', '.settings/rules', fs.readFileSync(path.join(ROOT, 'tools/loi_ghi/rules_thu.json'), 'utf8'));
  await nutChu('Thử lại');
  await demTien({ 500000: 2 });
  await p.evaluate(() => moCaXong());
  kiem('quỹ lệch tiền giữ lại hôm qua: hiện màn lệch', await toiMan(/Quỹ đầu ca không khớp/), await chu());
  await chup('lech_quy');
  await bam('#lq-ok');
  kiem('chưa ghi lý do thì chưa mở ca', !(await doc('daily_openings_gieogieo', HOM_NAY)));
  await go('#lq-ly', 'quên ghi phiếu chi'); await bam('#lq-ok');
  await cho(async () => !!(await doc('daily_openings_gieogieo', HOM_NAY)) && !!(await doc('shift_segments_gieogieo', HOM_NAY + '_1')));
  const mo = await doc('daily_openings_gieogieo', HOM_NAY), doan1 = await doc('shift_segments_gieogieo', HOM_NAY + '_1');
  kiem('mở ca: ghi quỹ, mệnh giá, chênh lệch và đoạn ca số 1', mo.openingCash === 1000000 && mo.denominations['500000'] === 2 && mo.prevVariance === 100000 && mo.openingVarianceNote && doan1?.custodianId === 'e1' && doan1.status === 'open', { mo, doan1 });

  // ── Cả quán một kho: mở ca xong vào thẳng kiểm kê ──
  const cham = () => p.evaluate(() => document.querySelectorAll('#m-ca .cham button').length);
  kiem('không đếm giao ca: mở ca xong là kiểm kê, còn 3 bước đầu ca', await toiMan(/Kiểm kê đầu ca/) && await cham() === 3, [await chu(), await cham()]);

  // ── Kiểm kê đầu ca ──
  await toiMan(/Kiểm kê đầu ca/);
  await go('#ca-cuon input[data-k="0"]', '20');
  await bam('#dem-ok');
  await cho(async () => !!(await doc('shift_inventory_counts_gieogieo', HOM_NAY + '_open')));
  kiem('kiểm kê đầu ca: lưu số đếm', (await doc('daily_openings_gieogieo', HOM_NAY)).shiftInventoryOpenLines[0].countedQty === 20);

  // ── Hạn dùng ──
  kiem('hạn dùng: hiện lô quá hạn', await toiMan(/Kiểm hạn dùng[\s\S]*LOCU/), await chu());
  await chup('han_dung');
  await bam('#ca-cuon [data-han="0"]:not([data-giu])');
  kiem('không có bước PIN thì «Bỏ đi» hỏi lại một lần', await cho(() => p.evaluate(() => !$('o-xn').classList.contains('an'))) && (await doc('prep_batches_gieogieo', 'cu')).status === 'active');
  const boDi = () => p.evaluate(() => { const o = $('o-xn'); if (!o.classList.contains('an')) [...o.querySelectorAll('button')].find(b => b.textContent.trim() === 'Bỏ đi').click(); });
  await p.evaluate(() => { $('toast').textContent = ''; }); await boDi(); await ngu(600);
  // Lần lưu kiểm kê chưa xong thì app báo đợi và chưa ghi gì → bấm lại như nhân viên.
  for (let i = 0; i < 20 && await p.evaluate(() => /^Đang xử lý/.test($('toast').textContent)); i++) {
    await p.evaluate(() => { $('toast').textContent = ''; }); await bam('#ca-cuon [data-han="0"]:not([data-giu])'); await ngu(300); await boDi(); await ngu(600);
  }
  await cho(async () => (await doc('prep_batches_gieogieo', 'cu')).status !== 'active');
  kiem('huỷ lô quá hạn bằng engine', (await doc('prep_batches_gieogieo', 'cu')).qtyRemaining === 0, await doc('prep_batches_gieogieo', 'cu'));

  // ── Việc đầu ca ──
  kiem('việc đầu ca: đúng danh sách Quản lý cấu hình', await toiMan(/Việc đầu ca[\s\S]*Lau quầy[\s\S]*Châm đá/), await chu());
  kiem('việc tự kiểm quầy trong cấu hình cũ không hiện', !/Châm quầy/.test(await chu()), await chu());
  await chup('viec_dau_ca');
  kiem('còn việc bắt buộc thì vẫn chặn bán', await p.evaluate(() => duocBan() === false));
  await p.evaluate(() => { dongLop('o-chan'); viecXong('c1'); });
  await p.evaluate(() => moBoViec('c4')); await p.evaluate(() => { $('bo-ly').value = 'hết ly ở kho'; boViec(); });
  kiem('đánh dấu chưa phải là xong: chưa ký thì chưa ghi, vẫn chặn bán', !((await doc('daily_openings_gieogieo', HOM_NAY)).checklistDone || []).length && await p.evaluate(() => duocBan() === false && $('o-pin').classList.contains('an')));
  // Người mở ca ký luôn, không hỏi PIN. Máy còn bận việc trước thì app báo đợi → bấm lại như nhân viên.
  await cho(async () => { if (((await doc('daily_openings_gieogieo', HOM_NAY)).checklistDone || []).length) return true; await p.evaluate(() => { const n = $('ky-viec'); if (n && !n.disabled) n.click(); }); await ngu(900); return false; });
  await cho(async () => ((await doc('daily_openings_gieogieo', HOM_NAY)).checklistDone || []).length === 1);
  await cho(async () => ((await doc('daily_openings_gieogieo', HOM_NAY)).checklistOverrides || []).length === 1);
  await ngu(500);
  const d0 = await doc('daily_openings_gieogieo', HOM_NAY);
  kiem('tick và bỏ qua có người ký, có lý do', d0.checklistDone[0].staffEmployeeId === 'e1' && d0.checklistOverrides[0].reason === 'hết ly ở kho', d0);
  kiem('xong việc đầu ca thì bán được', await p.evaluate(() => duocBan() === true), await p.evaluate(() => [CA.tt, CA.buoc]));

  kiem('cả chuỗi mở ca chỉ nhập PIN đúng một lần, mọi phiếu ghi tên người mở ca', !(await p.evaluate(() => __pin)).length && d0.staffEmployeeId === 'e1'
    && (await doc('shift_inventory_counts_gieogieo', HOM_NAY + '_open')).staffEmployeeId === 'e1', [await p.evaluate(() => __pin), d0]);
  kiem('màn Kho đi từ việc đầu ca: ký sẵn người mở ca; vào Kho lúc khác vẫn phải nhập PIN', await p.evaluate(() => { veDau = 'dau'; const a = NoiKho.nguoiKho(); veDau = null; return a && a.id === 'e1' && !NoiKho.nguoiKho(); }));

  // ── Bán + chi phí ──
  await p.evaluate(async () => { monDangChon = monOf('ts'); themMon('M'); themMon('M'); await xongDon('Tiền mặt', 0); });
  await cho(async () => Object.keys((await rest('GET', 'orders_gieogieo')) || {}).length > 0);
  const TIEN = 60000;
  await p.evaluate(() => { moCp(); cpDm = 'Ống hút'; veCp(); $('cp-tien').value = '20'; $('cp-pin').value = '2222'; ghiChiPhi(); });
  await cho(async () => (await tat('expenses_gieogieo')).length === 1);
  const chi = (await tat('expenses_gieogieo'))[0];
  kiem('chi phí: tiền mặt, chờ duyệt, đúng trường', chi.amount === 20000 && chi.category === 'Ống hút' && chi.baseType === 'cash' && chi.status === 'pending_review' && chi.staffEmployeeId === 'e2' && chi.date === HOM_NAY, chi);

  // ── Người ký ở màn Kho: mã nhân viên thật, phải đang trong ca ──
  kiem('màn Kho: người ký trả đúng mã nhân viên', (await p.evaluate(() => NoiKho.kyNhanVien('2222')))?.id === 'e2');
  kiem('màn Kho: sai PIN thì từ chối', (await p.evaluate(() => NoiKho.kyNhanVien('9999'))) === null);

  // ── Giao két Lan → Minh ──
  await p.evaluate(() => moCa()); await toiMan(/Giao két/);
  await p.evaluate(() => { caGiao(); }); await nutChu('Bắt đầu đếm');
  const tienKet = 1000000 + TIEN - 20000;                              // 1.040.000
  const to1 = { 500000: 2, 20000: 2 };
  await demTien(to1); await p.evaluate(() => caKy()); await pin('1111');
  await demTien(to1); await p.evaluate(() => caKy()); await pin('2222');
  await cho(async () => !!(await doc('shift_segments_gieogieo', HOM_NAY + '_2')));
  const s1 = await doc('shift_segments_gieogieo', HOM_NAY + '_1'), s2 = await doc('shift_segments_gieogieo', HOM_NAY + '_2');
  kiem('giao két: chốt đoạn 1 đúng số phải có, mở đoạn 2 cho người nhận', s1.status === 'closed' && s1.expectedEndCash === tienKet && s1.variance === 0 && s2?.custodianId === 'e2' && s2.startCash === tienKet, { s1, s2 });

  // ── Lan check-out, Minh kết ca ──
  await toiMan(/Đã giao két/); await nutChu('Về ca làm việc'); await ngu(300);
  // [Review 7 · D] lượt giao còn giữ «người trước» trong khi két đã sang người khác.
  await p.evaluate(([ten]) => { giao = { ra: false, tu: ten, den: ten, k: 'giao', sai: 0, kiem: true, doan: 1 }; MENH.giao = { 500000: 2 }; MENH.nhan = { 500000: 2 }; caChuyen(); }, [s1.custodianName]);
  await ngu(2500);
  kiem('giao két bằng màn cũ bị từ chối, không mở đoạn mới', !(await doc('shift_segments_gieogieo', HOM_NAY + '_3')) && (await doc('shift_segments_gieogieo', HOM_NAY + '_2')).status === 'open');
  await go('#cin-pin', '1111'); await nutChu('Check-out');
  await cho(async () => (await tat('employee_shifts_gieogieo')).filter(s => s.checkedOutAt).length === 1);
  await ngu(500);
  await nutChu('Kết ca'); await nutChu('Đối soát tiền mặt');
  await p.waitForFunction(() => !!$('ms-500000'), null, { timeout: 10000 });
  kiem('người kết ca được check-out TRƯỚC khi đối soát (luật POS đang chạy)', (await tat('employee_shifts_gieogieo')).every(s => s.checkedOutAt));
  await demTien({ 500000: 2, 20000: 1 }); await bam('#ca-ok');
  await cho(async () => ((await doc('daily_closings_gieogieo', HOM_NAY))?.attempts || []).length === 1);
  kiem('đếm lệch lần 1: chưa chốt, được đếm lại', (await doc('daily_closings_gieogieo', HOM_NAY)).status === 'pending');
  await ngu(500);
  await p.waitForFunction(() => $('ca-cuon').innerText.includes('Kiểm tra lại số tờ'), null, { timeout: 10000 });
  await demTien(to1); await bam('#ca-ok');
  await cho(async () => !!(await doc('daily_closings_gieogieo', HOM_NAY))?.cashPassedAt);
  let dg = await doc('daily_closings_gieogieo', HOM_NAY);
  kiem('đối soát đạt: số phải có theo đoạn ca đang giữ', dg.finalExpectedCash === tienKet && dg.finalVariance === 0 && dg.closingStaff === 'Minh Thử' && dg.attemptCount === 2, dg);

  // ── Đối soát xong vào thẳng bán thành phẩm ──
  kiem('không hỏi refill, không đếm quầy: còn 5 bước kết ca', await toiMan(/Đếm bán thành phẩm/) && await cham() === 5 && !/[Rr]efill|giao ca/.test(await chu()), [await chu(), await cham()]);

  // ── Bán thành phẩm, kiểm kê ──
  const banPrep = q => p.evaluate(async q => { const r = await UnitEngine.sale.sell({ id: 'thu_' + Date.now(), total: 0, need: {}, needPrep: { pearl: q }, data: { boSungCua: 'thu', itemsArray: [], total: 0 }, staff: '' }); await r.done; }, q);
  await banPrep(100);                                  // sổ còn 900 g (bản lô Firestore chưa biết)
  await p.evaluate(async () => {
    const han = gio => new Date(Date.now() + gio * 3600000).toISOString(), st = NoiKho.st;
    // Hai loại, mỗi loại một lô quá hạn + một lô còn hạn, mỗi lô 200 g (qua ngưỡng cân lại 150 g).
    for (const [prep, ten, ds] of [['z', 'Z thạch', [['zcu', 'ZCU', -1], ['zmoi', 'ZMOI', 24]]], ['y', 'Zz sương sáo', [['ycu', 'YCU', -1], ['ymoi', 'YMOI', 24]]]]) {
      await st.collection('prep_items_gieogieo').doc(prep).set({ name: ten, unit: 'g', vesselIds: ['v1'], currentStock: 400, active: true });
      for (const [id, code, gio] of ds) {
        await st.collection('prep_batches_gieogieo').doc(id).set({ prepId: prep, prepName: ten, unit: 'g', status: 'active', qtyInitial: 200, qtyRemaining: 200, unitBase: 200, batchCode: code, shelfLifeType: 'hours', finishedAt: han(-2), expiresAt: han(gio) });
        await NoiKho.db.ref('active_units_gieogieo/' + prep + '/' + id).set({ code, unitBase: 200, openedAt: Date.now(), capacity: 200, unit: 'g', chgBase: 200, rev: 1 });
      }
    }
  });
  await p.evaluate(() => kc(5));                        // đọc lại lô sau khi gieo thêm
  kiem('không còn bản ghi đếm giao ca hôm nay', !(await doc('handover_counts_gieogieo', HOM_NAY + '_open')) && !(await doc('handover_counts_gieogieo', HOM_NAY + '_close')));
  kiem('bán thành phẩm: liệt kê lô còn lại', await toiMan(/Đếm bán thành phẩm[\s\S]*LO1/), await chu());
  await chup('btp');
  await bam('#ca-cuon [data-can="lo1"]'); await ngu(400);
  await p.evaluate(() => { '1100'.split('').forEach(canPhim); canXong(); });      // 1100 g cả khay − 200 g bì
  await ngu(400);
  await banPrep(50);                                   // bán thêm SAU khi cân, trước khi xác nhận
  await bam('#btp-ok');
  await toiMan(/Đếm bán thành phẩm[\s\S]*ZMOI/);
  kiem('lô quá hạn bỏ riêng, lô còn hạn vẫn có nút cân', await p.evaluate(() => !!document.querySelector('#ca-cuon [data-can="zmoi"]') && !document.querySelector('#ca-cuon [data-can="zcu"]')), await chu());
  await bam('#ca-cuon [data-can="zmoi"]'); await ngu(400);
  await p.evaluate(() => { '400'.split('').forEach(canPhim); canXong(); });           // 400 g cả khay − 200 g bì = đúng sổ
  await ngu(400); await bam('#btp-ok');
  // Loại thứ hai cân sai lần đầu → cân lại; lô quá hạn giữ nguyên, chỉ cân lại lô còn hạn.
  const canLo = async (lot, so) => { await bam('#ca-cuon [data-can="' + lot + '"]'); await ngu(400); await p.evaluate(so => { so.split('').forEach(canPhim); canXong(); }, so); await ngu(400); };
  kiem('cân đúng ở mức 200 g: không bị bắt cân lại', await toiMan(/Đếm bán thành phẩm[\s\S]*YMOI/), await chu());
  await canLo('ymoi', '210');
  await bam('#btp-ok'); await ngu(1200);
  kiem('cân lệch: bắt cân lại lô còn hạn, lô quá hạn vẫn là «bỏ»', await p.evaluate(() => /YMOI/.test($('ca-cuon').innerText) && /Quá hạn — bỏ/.test($('ca-cuon').innerText) && !!document.querySelector('#ca-cuon [data-can="ymoi"]:not(.chon)') && $('btp-ok').disabled), await chu());
  await ngu(2000);
  kiem('lời nhắc cân lại đứng yên trên màn, không nói số hay thừa thiếu', await p.evaluate(() => { const t = ($('ca-cuon').querySelector('.ly-bao') || {}).innerText || ''; return /Cân lại .* một lần nữa/.test(t) && !/\d|thừa|thiếu|nhiều|ít/.test(t); }), await chu());
  await canLo('ymoi', '400');
  kiem('cân lại xong: nút xác nhận mở', await p.evaluate(() => !$('btp-ok').disabled), await chu());
  // Máy khác nấu thêm một lô giữa lúc đang đếm.
  await p.evaluate(async () => {
    await NoiKho.st.collection('prep_batches_gieogieo').doc('ymoi2').set({ prepId: 'y', prepName: 'Zz sương sáo', unit: 'g', status: 'active', qtyInitial: 100, qtyRemaining: 100, unitBase: 100, batchCode: 'YMOI2', shelfLifeType: 'hours', finishedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 86400000).toISOString() });
    await NoiKho.db.ref('active_units_gieogieo/y/ymoi2').set({ code: 'YMOI2', unitBase: 100, openedAt: Date.now(), capacity: 100, unit: 'g', chgBase: 100, rev: 1 });
  });
  await bam('#btp-ok');
  await toiMan(/YMOI2/);
  kiem('lô mới xuất hiện: chỉ cân thêm lô đó, số đã cân giữ nguyên', await p.evaluate(() => /Đã cân 200/.test($('ca-cuon').innerText) && $('btp-ok').disabled), await chu());
  await canLo('ymoi2', '300');
  await p.evaluate(() => NoiKho.st.collection('prep_batches_gieogieo').doc('ymoi2').update({ expiresAt: new Date(Date.now() - 1000).toISOString() }));   // quá hạn sau khi cân
  await bam('#btp-ok');
  await cho(async () => !!(await doc('daily_closings_gieogieo', HOM_NAY)).prepCountAt, 20000);
  const dong = (await doc('daily_closings_gieogieo', HOM_NAY)).prepCountLines;
  const tc = dong.find(l => l.prepId === 'pearl'), th = dong.find(l => l.prepId === 'z');
  kiem('bán thành phẩm: đã bán 100 g, cân đúng thì không lệch; bán sau khi cân vẫn được trừ', (await doc('prep_batches_gieogieo', 'lo1')).qtyRemaining === 850 && tc.varianceQty === 0, [await doc('prep_batches_gieogieo', 'lo1'), tc]);
  const sy = dong.find(l => l.prepId === 'y');
  kiem('hai lô, một lô quá hạn: chỉ huỷ 200 g, giữ 200 g, không lệch', th.discardedQty === 200 && th.closingQty === 200 && th.varianceQty === 0 && (await doc('prep_batches_gieogieo', 'zmoi')).status === 'active', [th, await doc('prep_batches_gieogieo', 'zmoi')]);
  kiem('loại phải cân lại ghi đúng sau lần cân thứ hai; lô quá hạn giữa lúc cân thì đổ bỏ, không tính lệch', !!sy && sy.discardedQty === 300 && sy.closingQty === 200 && sy.varianceQty === 0 && (await doc('prep_batches_gieogieo', 'ymoi2')).status === 'expired', sy);
  kiem('kiểm kê cuối ca: món đếm số và món cân theo mã', await toiMan(/Kiểm kê cuối ca/), await chu());
  await chup('kiem_ke_cuoi');
  await p.evaluate(() => { const s = $('ca-cuon').querySelector('input[data-k]'); s.value = '18'; s.dispatchEvent(new Event('input', { bubbles: true })); soDem(); });
  for (let n = 0; n < 20; n++) if (!await p.evaluate(() => { const b = document.querySelector('#ca-cuon [data-tay]'); if (!b) return false; b.click(); document.querySelector('#ca-cuon [data-cam]').click(); return true; })) break;   // xác nhận đang cầm mã (chọn tay)
  kiem('món cân được: chỉ có nút cân, không có ô gõ; món đếm cái vẫn gõ', await p.evaluate(() => !!document.querySelector('#ca-cuon .oc-nut[data-bi]') && [...document.querySelectorAll('#ca-cuon input[data-u]')].every(o => o.type === 'hidden') && document.querySelector('#ca-cuon input[data-k]').type !== 'hidden'), await chu());
  await bam('#ca-cuon [data-bi]'); await ngu(400);
  await p.evaluate(() => { '470'.split('').forEach(canPhim); canXong(); });          // 470 g cả khay − 200 g bì
  await ngu(600);
  if (await p.evaluate(() => !!$('kk-ok'))) await bam('#kk-ok');
  const coKk = await cho(async () => !!(await doc('shift_inventory_counts_gieogieo', HOM_NAY + '_close')), 6000);
  if (!coKk && await p.evaluate(() => !!$('kk-ok'))) await bam('#kk-ok');       // lệch lớn: engine hỏi lại một lần
  await cho(async () => !!(await doc('shift_inventory_counts_gieogieo', HOM_NAY + '_close')));
  const kk = await doc('shift_inventory_counts_gieogieo', HOM_NAY + '_close');
  kiem('kiểm kê cuối ca: lưu đủ dòng', kk && kk.lines.length === 2 && kk.lines.some(l => l.itemId === 'sugar' && l.countedQty === 18), kk);
  const maA = (await rest('GET', 'active_units_gieogieo/tea/A'));
  kiem('kiểm kê cuối ca: mã đang mở được chỉnh đúng số cân', maA && maA.unitBase === 270 && kk.lines.some(l => l.itemId === 'tea' && l.mode === 'tem'), [maA, kk && kk.lines]);

  // ── Bàn giao: người nhận ký ──
  kiem('bàn giao tiền', await toiMan(/Bàn giao tiền/), await chu());
  await p.evaluate(() => { $('ca-giu').value = '900000'; caCon(); }); await nutChu('Xác nhận đã bàn giao'); await pin('1111');
  await cho(async () => !!(await doc('handover_records_gieogieo', HOM_NAY)));
  const bg = await doc('handover_records_gieogieo', HOM_NAY);
  kiem('bàn giao: giữ lại / nộp đúng, có người nhận', bg.actualCash === tienKet && bg.retainedAmount === 900000 && bg.handedOverAmount === tienKet - 900000 && bg.recipientEmployeeId === 'e1', bg);

  // ── Đóng ngày ──
  kiem('màn đóng ngày có việc cuối ca', await toiMan(/Đóng ngày[\s\S]*Đổ rác/), await chu());
  await chup('dong_ngay');
  await p.evaluate(() => viecXong('c3')); await bam('#ky-viec');
  await cho(async () => ((await doc('daily_closings_gieogieo', HOM_NAY)).closeChecklistDone || []).length === 1);
  await ngu(800);
  await p.evaluate(() => { window.pendGoc = UnitEngine.sale.pending; UnitEngine.sale.pending = async () => 1; });
  await p.evaluate(() => $('dc-bill').click()); await bam('#dc-ok'); await pin('2222');
  await ngu(1500);
  kiem('còn đơn chưa gửi thì chưa đóng ngày', (await doc('daily_closings_gieogieo', HOM_NAY)).status !== 'closed' && await p.evaluate(() => CA.tt !== 'dong'), await doc('daily_closings_gieogieo', HOM_NAY));
  await p.evaluate(() => { UnitEngine.sale.pending = pendGoc; });
  await rest('PUT', 'active_units_gieogieo/tea/MAT_HS', { code: 'MAT_HS', unitBase: 60, openedAt: 1, capacity: 100, unit: 'g', chgBase: 60, rev: 1 });   // tem mất hồ sơ
  await p.evaluate(async () => { const g = UnitEngine.anomaly.log; window.logGoc = g; UnitEngine.anomaly.log = async () => false; });
  await bam('#dc-ok'); await pin('2222'); await ngu(2500);
  kiem('chưa ghi được dòng cho quản lý thì chưa đóng ngày', (await doc('daily_closings_gieogieo', HOM_NAY)).status !== 'closed' && await p.evaluate(() => CA.tt !== 'dong'));
  await p.evaluate(() => { UnitEngine.anomaly.log = logGoc; });
  // Khách chuyển khoản sau khi đã đối soát: không phải đếm lại tiền, nhưng sổ kết ca phải gồm cả khoản đó.
  const ckTruoc = (await doc('daily_closings_gieogieo', HOM_NAY)).finalExpectedBank;
  const ckThem = await p.evaluate(async () => { monDangChon = monOf('ts'); themMon('M'); const t = tongCuoi(); await xongDon('Chuyển khoản', 0, { ma: 'GGSAUDS' }); return t; });
  await ngu(1500);
  await bam('#dc-ok'); await pin('2222');
  await cho(async () => (await doc('daily_closings_gieogieo', HOM_NAY)).status === 'closed');
  dg = await doc('daily_closings_gieogieo', HOM_NAY);
  kiem('bill chuyển khoản sau đối soát vẫn vào số chuyển khoản lúc đóng ngày', ckThem > 0 && dg.finalExpectedBank === ckTruoc + ckThem && dg.finalActualBank === dg.finalExpectedBank && dg.finalBankVariance === 0, [ckTruoc, ckThem, dg.finalExpectedBank, dg.finalActualBank]);
  const mh = (await tat('stock_anomalies_gieogieo')).filter(x => x.kind === 'mat_ho_so');
  kiem('tem mất hồ sơ: không chặn đóng ngày, để một dòng cho quản lý ở «Lệch tem»', mh.length === 1 && mh[0].status === 'open' && mh[0].itemId === 'tea' && mh[0].itemName && /MAT_HS còn mở \(60\)/.test(mh[0].note), mh);
  kiem('đóng ngày: chốt sổ có chữ ký', dg.status === 'closed' && dg.closedByEmployeeId === 'e2', dg);
  await ngu(800);
  kiem('đã đóng ngày thì chặn bán', await p.evaluate(() => duocBan() === false && CA.tt === 'dong'));

  kiem('màn Kho: đã check-out thì không ký được', (await p.evaluate(() => NoiKho.kyNhanVien('2222'))) === null);

  // ── Mở lại app: trạng thái đọc từ máy chủ ──
  await p.goto(URL_);
  await p.waitForFunction(() => window.NoiKho && NoiKho.caSanSang, null, { timeout: 30000 });
  kiem('mở lại app vẫn biết ngày đã đóng', await p.evaluate(() => CA.tt === 'dong'));

  console.log(dat + ' đạt, ' + loi + ' hỏng');
  await br.close(); web.close();
  process.exit(loi ? 1 : 0);
})().catch(e => { console.log('Error', e.message.slice(0, 400)); console.log(dat + ' đạt, ' + (loi + 1) + ' hỏng'); process.exit(1); });
