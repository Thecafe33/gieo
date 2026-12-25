// Phân công kiểm kê (cầu nối Engine 2) ở màn Ca của POS mới.
// Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../noi_kho/e2e_noi_e2.js"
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
let dat_ = 0, loi = 0;
const kiem = (ten, dung, ct) => { dung ? dat_++ : loi++; console.log((dung ? 'ĐẠT ' : 'HỎNG') + ' ' + ten + (dung ? '' : ' — ' + JSON.stringify(ct))); };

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

const E2 = 'duty_digests_gieogieo/_engine2';
const caLam = (id, ten, ngay, ra) => ({ employeeId: id, employeeName: ten, businessDate: ngay, roles: ['barista'], checkedInAt: new Date(Date.now() - (ra ? 86400000 : 3600000)).toISOString(), checkedOutAt: ra ? new Date(Date.now() - 50000000).toISOString() : null });
const DU_LIEU = () => {
  const nl = (name, unit, them) => ({ name, unit, trackingMode: 'unit', stockManaged: true, active: true, currentStock: 1000, costPerUnit: 1, packagingUnits: [{ name: 'gói', baseQty: 1000 }], countUnitName: 'gói', ...them });
  const tem = (itemId, code, unit, base) => ({ itemId, itemName: itemId, code, status: 'open', baseQty: 1000, unitBase: base, unit, labelPrinted: true, receivedAt: '2026-12-20T00:00:00Z', openedAt: '2026-12-21T01:00:00Z', openShelfLifeHours: 2400 });
  return {
    inventory_items_gieogieo: { tea: nl('Trà', 'g', { vesselIds: ['v1'] }), milk: nl('Sữa', 'ml', { densityGPerMl: 1.03, vesselIds: ['v1'], shiftCountTiming: 'close' }), syrup: nl('Sirô', 'ml', { vesselIds: ['v1'], shiftCountTiming: 'close' }),
      sugar: nl('Đường viên', 'cái', { trackingMode: 'none', shiftCountTiming: 'both', currentStock: 50, packagingUnits: [] }) },
    stock_containers_gieogieo: { A: tem('tea', 'STA', 'g', 300), M: tem('milk', 'STM', 'ml', 120), S: tem('syrup', 'STS', 'ml', 400) },
    employees_gieogieo: { e1: { fullName: 'Lan Thử', pin: '1111', active: true }, e2: { fullName: 'Minh Thử', pin: '2222', active: true } },
    employee_shifts_gieogieo: { cu: caLam('e2', 'Minh Thử', HOM_QUA, true), nay: caLam('e2', 'Minh Thử', HOM_NAY) },
    prep_vessels_gieogieo: { v1: { name: 'Khay thử', variants: [{ id: 'a', label: 'Mặc định', tareG: 200 }] } },
    refill_rules_gieogieo: { r1: { itemId: 'sugar', itemName: 'Đường viên', unit: 'cái', active: true, mustCount: true, countTiming: 'open', destLocationId: 'bar', destLocationName: 'Quầy' } },
    daily_openings_gieogieo: { [HOM_NAY]: { businessDate: HOM_NAY, openingCash: 0, staff: 'Minh Thử', staffEmployeeId: 'e2', createdAt: new Date().toISOString(), expiryCheckedAt: new Date().toISOString() } },
    duty_digests_gieogieo: { _engine2: { enabled: true, mode: 'active', protocolVersion: 1, fleetConfirmed: true, workerHeartbeatAt: new Date().toISOString(), controlledItemIds: ['tea'], revision: 1, settingsRevision: 1 } },
    [E2 + '/controls']: { tea: { level: 1, itemName: 'Trà', reasonCaseIds: [] } }
  };
};

(async () => {
  await new Promise(r => web.listen(0, '127.0.0.1', r));
  const WEB = 'http://127.0.0.1:' + web.address().port + '/Posgieo%202.0/chay_thu/thu_posgieo_moi_' + (process.env.VO || 'v35') + '.html';
  await rest('PUT', '.settings/rules', fs.readFileSync(path.join(ROOT, 'tools/loi_ghi/rules_thu.json'), 'utf8'));
  await rest('DELETE', 'orders_gieogieo'); await rest('DELETE', 'active_units_gieogieo'); await rest('DELETE', 'rev_marks_gieogieo');
  await fetch(`http://127.0.0.1:${FS}/emulator/v1/projects/demo-gieo/databases/(default)/documents`, { method: 'DELETE' });
  await rest('DELETE', 'menu_togo_gieogieo'); await rest('DELETE', 'menu_gieogieo');
  const nut = (code, so, unit) => ({ code, unitBase: so, openedAt: Date.parse('2026-12-21T01:00:00Z'), capacity: 1000, unit });
  await rest('PUT', 'active_units_gieogieo', { tea: { A: nut('STA', 300, 'g') }, milk: { M: nut('STM', 120, 'ml') }, syrup: { S: nut('STS', 400, 'ml') } });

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
  const moApp = async () => {
    await p.goto(URL_);
    await p.waitForFunction(() => window.NoiKho && NoiKho.caSanSang && window.GieoEngine2POS && GieoEngine2POS.status() !== 'off', null, { timeout: 30000 });
    await p.evaluate(() => { const g = window.toast; window.toast = m => { console.log('TOAST ' + m); g(m); }; typeof dongChao === 'function' && dongChao(); const d = $('m-dn'); d && d.classList.add('an'); });
  };
  await moApp();

  const doc = (c, id) => p.evaluate(async ([c, id]) => (await NoiKho.st.collection(c).doc(id).get()).data() || null, [c, id]);
  const tat = c => p.evaluate(async c => (await NoiKho.st.collection(c).get()).docs.map(d => ({ id: d.id, ...d.data() })), c);
  const cho = async (f, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await ngu(150); } return false; };
  const chu = () => p.evaluate(() => $('ca-cuon').innerText);
  const toiMan = async (re, ms) => cho(async () => re.test(await chu()), ms);
  const pin = async v => { await p.waitForFunction(() => !$('o-pin').classList.contains('an'), null, { timeout: 8000 }); await p.evaluate(v => { $('pin-nhap').value = v; xacPin(); }, v); await ngu(250); };
  const bam = sel => p.evaluate(s => { const n = document.querySelector(s); if (!n) throw new Error('không thấy ' + s); if (n.disabled) throw new Error('nút đang tắt ' + s); n.click(); }, sel);
  const nutChu = t => p.evaluate(t => { const n = [...document.querySelectorAll('#m-ca button')].find(b => b.textContent.trim().startsWith(t)); if (!n) throw new Error('không thấy nút ' + t); if (n.disabled) throw new Error('nút đang tắt ' + t); n.click(); }, t);
  const go = (sel, v) => p.evaluate(([s, v]) => { const i = document.querySelector(s); if (!i) throw new Error('không thấy ô ' + s); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, [sel, v]);
  const demTien = obj => p.evaluate(o => { for (const [d, n] of Object.entries(o)) { $('ms-' + d).value = n; $('ms-' + d).dispatchEvent(new Event('input', { bubbles: true })); } }, obj);

  const dat = (c, id, d, them) => p.evaluate(async ([c, id, d, them]) => { const r = NoiKho.st.collection(c).doc(id); d === null ? await r.delete() : await r.set(d, them ? { merge: true } : {}); }, [c, id, d, !!them]);
  const dong = pha => p.evaluate(async pha => (await computeShiftInventoryCountLinesPOS(pha)).map(l => l.itemId + (l.mode === 'tem' ? ':tem' : '')), pha);
  const giao = () => p.evaluate(async () => (await computeHandoverOpenLinesPOS()).map(l => l.itemId));
  const canMa = async (ma, gam) => {
    await p.evaluate(ma => { const hang = [...document.querySelectorAll('#ca-cuon .dem-l')].find(x => x.innerText.includes('Mã ' + ma)); if (!hang) throw new Error('không thấy mã ' + ma); hang.querySelector('[data-bi]').click(); }, ma);
    await ngu(400); await p.evaluate(g => { g.split('').forEach(canPhim); canXong(); }, gam); await ngu(500);
  };
  const rtSo = async (i, u) => (await rest('GET', 'active_units_gieogieo/' + i + '/' + u)).unitBase;

  kiem('cầu nối gắn được, Engine 2 sẵn sàng', await p.evaluate(() => GieoEngine2POS.status()) === 'ready');

  // ── Đầu ca ──
  kiem('người mở ca chính là người kết ca hôm trước: không hỏi đếm đầu ca', (await dong('open')).length === 0 && (await giao()).length === 0, [await dong('open'), await giao()]);
  await dat('employee_shifts_gieogieo', 'nay', caLam('e1', 'Lan Thử', HOM_NAY));
  kiem('người khác mở ca: kiểm kê đầu ca như thường, không đếm giao ca', (await dong('open')).join() === 'sugar' && (await giao()).length === 0, [await dong('open'), await giao()]);

  // Engine 2 giao cân độc lập (M3) → màn đầu ca có dòng cân theo mã.
  await dat(E2 + '/tasks', 'm3t', { id: 'm3t', storeId: 'gg01', itemId: 'tea', itemName: 'Trà', kind: 'weigh_open_units', status: 'queued', pending: true, blind: true, sampling: 'm3', excludeStaffId: 'e2', businessDate: HOM_NAY, createdAt: new Date().toISOString() });
  await dat('duty_digests_gieogieo', '_engine2', { workerStoreVersion: 5, e2Plan: { m0: {}, m3: { tea: { taskId: 'm3t', excludeStaffId: 'e2' } } }, revision: 2 }, true);
  await ngu(800);
  await moApp();
  await p.evaluate(() => { moMan('m-ca'); return dauCa(3); });
  await toiMan(/Mã STA/);
  kiem('đầu ca: có dòng cân theo mã kèm ô đếm số', await p.evaluate(() => /Mã STA/.test($('ca-cuon').innerText) && !!document.querySelector('#ca-cuon input[data-k]')), await chu());
  for (let n = 0; n < 20; n++) if (!await p.evaluate(() => { const b = document.querySelector('#ca-cuon [data-tay]'); if (!b) return false; b.click(); document.querySelector('#ca-cuon [data-cam]').click(); return true; })) break;   // xác nhận đang cầm mã (chọn tay)
  await canMa('STA', '470');
  await go('#ca-cuon input[data-k]', '48');
  await bam('#kk-ok');                                                 // một người trong ca: không hỏi PIN
  await cho(async () => !!(await doc('shift_inventory_counts_gieogieo', HOM_NAY + '_open')));
  const mo = (await doc('daily_openings_gieogieo', HOM_NAY)).shiftInventoryOpenLines || [];
  const moTea = mo.find(l => l.itemId === 'tea');
  kiem('đầu ca: số cân ghi vào phiếu kèm dụng cụ và bì', !!moTea && moTea.status === 'reconciled' && moTea.countedQty === 270 && moTea.weighings[0].vesselId === 'v1' && moTea.weighings[0].variantId === 'a' && moTea.weighings[0].tareG === 200, mo);
  let luot = await tat(E2 + '/measurements');
  kiem('đầu ca: Engine 2 nhận lượt cân', luot.length === 1 && luot[0].status === 'queued' && luot[0].taskId === 'm3t' && luot[0].staff.id === 'e1', luot);
  kiem('đầu ca: kho chỉnh đúng một lần', await rtSo('tea', 'A') === 270, await rtSo('tea', 'A'));

  // ── Engine 2 tắt: không thêm việc ──
  await dat('duty_digests_gieogieo', '_engine2', { enabled: false, revision: 3 }, true);
  await ngu(800);
  kiem('Engine 2 tắt: cuối ca không thêm món', !(await dong('close')).includes('tea:tem'), await dong('close'));
  await dat('duty_digests_gieogieo', '_engine2', { enabled: true, revision: 4, workerHeartbeatAt: new Date().toISOString() }, true);
  await ngu(800);

  // ── Cuối ca ──
  await dat(E2 + '/measurement_locks', 'tea', null);    // bộ xử lý nền (không chạy ở đây) xong lượt đầu ca thì nhả khoá món
  await dat('employee_shifts_gieogieo', 'nay2', caLam('e2', 'Minh Thử', HOM_NAY));   // người kết ca có làm hôm nay
  await moApp();
  await p.evaluate(() => { moMan('m-ca'); return kc(6); });
  await toiMan(/Kiểm kê cuối ca/);
  kiem('cuối ca: có thêm món Engine 2 điều phối, không giải thích lý do', await p.evaluate(() => /Trà[\s\S]*Mã STA/.test($('ca-cuon').innerText) && !/Engine|cần cân hôm nay/i.test($('ca-cuon').innerText)), await chu());
  for (let n = 0; n < 20; n++) if (!await p.evaluate(() => { const b = document.querySelector('#ca-cuon [data-tay]'); if (!b) return false; b.click(); document.querySelector('#ca-cuon [data-cam]').click(); return true; })) break;   // xác nhận đang cầm mã (chọn tay)
  const coCan = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('#ca-cuon .dem-l')].filter(x => x.querySelector('[data-u]')).map(x => [(x.innerText.match(/Mã (\S+)/) || [])[1], !!x.querySelector('[data-bi]')])));
  kiem('món ml không có tỷ trọng thì không có nút cân', coCan.STA === true && coCan.STM === true && coCan.STS === false, coCan);
  await canMa('STA', '450');                                     // 450 − 200 bì = 250 g
  await canMa('STM', '303');                                     // (303 − 200) / 1,03 = 100 ml
  await go('#ca-cuon [data-u="' + await p.evaluate(() => [...document.querySelectorAll('#ca-cuon .dem-l')].find(x => x.innerText.includes('STS')).querySelector('[data-u]').dataset.u) + '"]', '380');
  await go('#ca-cuon input[data-k]', '40');
  if (process.env.ANH_DIR) { await p.evaluate(() => $('toast').classList.add('an')); await ngu(600); await p.screenshot({ path: process.env.ANH_DIR + '/kiem_ke_cuoi_e2.png' }); }
  await bam('#kk-ok');
  if (!await cho(async () => !!(await doc('shift_inventory_counts_gieogieo', HOM_NAY + '_close')), 5000) && await p.evaluate(() => !!$('kk-ok'))) await bam('#kk-ok');
  await cho(async () => !!(await doc('shift_inventory_counts_gieogieo', HOM_NAY + '_close')));
  const dongPhieu = (await doc('daily_closings_gieogieo', HOM_NAY)).shiftInventoryCloseLines || [], l = id => dongPhieu.find(x => x.itemId === id) || {};
  kiem('cuối ca: ml quy theo tỷ trọng, mã đúng số', l('milk').countedQty === 100 && await rtSo('milk', 'M') === 100 && l('syrup').countedQty === 380 && l('tea').countedQty === 250 && await rtSo('tea', 'A') === 250, [dongPhieu.map(x => [x.itemId, x.countedQty, x.status]), await rtSo('milk', 'M'), await rtSo('tea', 'A')]);
  luot = await tat(E2 + '/measurements');
  const viec = (await tat(E2 + '/tasks')).find(t => t.itemId === 'tea' && t.id !== 'm3t');
  const cuoi = luot.find(x => viec && x.taskId === viec.id);
  kiem('cuối ca: tạo việc cân và Engine 2 nhận lượt', !!viec && !!cuoi && cuoi.status === 'queued' && cuoi.staff.id === 'e2' && cuoi.line.units[0].weighed === 250, [viec, luot.map(x => [x.taskId, x.status, x.lastError])]);

  // ── Bộ xử lý nền THẬT (functions/automation) chạy trên đúng dữ liệu quầy mới vừa ghi ──
  const ADMIN = process.env.ADMIN_SDK_DIR || path.join(ROOT, 'functions/automation/node_modules');
  if (!fs.existsSync(path.join(ADMIN, 'firebase-admin'))) console.log('(bỏ qua phần máy chủ: chưa cài firebase-admin — đặt ADMIN_SDK_DIR)');
  else {
    // Báo hết tem sữa còn 100 ml trên sổ → phần dư thành hao hụt «finish_M_WASTE».
    await p.evaluate(() => NoiKho.baoHet('M', { id: 'e2', fullName: 'Minh Thử' }, 'hết hộp', false));
    await cho(async () => !!(await doc('stock_transactions_gieogieo', 'finish_M_WASTE')), 15000);
    const hut = await doc('stock_transactions_gieogieo', 'finish_M_WASTE');
    kiem('quầy mới báo hết: ghi hao hụt đúng dạng máy chủ đọc', !!hut && hut.type === 'WASTE' && hut.qty === -100 && hut.referenceId === 'M', hut);

    process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:' + FS; process.env.FIREBASE_DATABASE_EMULATOR_HOST = '127.0.0.1:' + RT;
    const adm = m => require(path.join(ADMIN, 'firebase-admin/lib', m));
    const app = adm('app').initializeApp({ projectId: 'demo-gieo', databaseURL: 'http://127.0.0.1:' + RT + '?ns=' + NS });
    const F = adm('firestore'), D = adm('database'), db = F.getFirestore(app), rtdb = D.getDatabase(app);
    // Mặc định thử máy chủ chạy engine3; MAY_CU=1 thử đường engine cũ (engine3.json để trống).
    const cauHinh = require(path.join(ROOT, 'functions/automation/engine3.json')), may3 = process.env.MAY_CU !== '1';
    cauHinh.stores = may3 ? ['gg01'] : [];
    console.log('(bộ xử lý nền: ' + (may3 ? 'engine3' : 'engine cũ') + ')');
    const { createEngine2Worker } = require(path.join(ROOT, 'functions/automation/engine2.js'));
    const loiNen = [], ce = console.error; console.error = (...x) => { const m = x.map(String).join(' '); if (!m.includes('MetadataLookupWarning')) loiNen.push(m.slice(0, 300)); };
    const w = createEngine2Worker({ db, rt: { ref: x => rtdb.ref(x) }, FieldValue: F.FieldValue, documentId: F.FieldPath.documentId(), onDue: async () => {} });
    const goc = db.doc('duty_digests_gieogieo/_engine2');
    // Đúng các trigger của index.js: tài liệu mới / đổi → source(); lượt cân → xếp hàng; rồi chạy hàng đợi tới khi rỗng.
    for (const kind of ['employee_shifts', 'stock_containers', 'stock_transactions']) for (const d of (await db.collection(kind + '_gieogieo').get()).docs) await w.source('gg01', kind, d.id, null, d.data());
    for (const d of (await goc.collection('measurements').get()).docs) await w.service('gg01').enqueue('measurement', d.id, false, true);
    for (let vong = 0; vong < 8; vong++) {
      const cho_ = (await goc.collection('requests').where('dirty', '==', true).get()).docs;
      if (!cho_.length) break;
      for (const d of cho_) await w.drain('gg01', d.id).catch(e => loiNen.push(d.id + ' ' + e.message));
      for (const kind of ['duty_cases', 'alerts']) for (const d of (await db.collection(kind + '_gieogieo').get()).docs) await w.source('gg01', kind, d.id, vong ? d.data() : null, d.data());
    }
    console.error = ce;
    const ds = async n => (await goc.collection(n).get()).docs.map(d => ({ id: d.id, ...d.data() }));
    const luotSau = await ds('measurements'), vuAn = await ds('cases'), hang = await ds('requests');
    kiem('máy chủ: xử lý xong mọi lượt cân quầy gửi', luotSau.length >= 2 && luotSau.every(x => x.status !== 'queued' && !x.lastError), luotSau.map(x => [x.id, x.status, x.lastError]));
    const vu = vuAn.find(x => x.sourceId === 'finish_M_WASTE');
    kiem('máy chủ: báo hết được chia cho người có ca, chạy thật', !!vu && vu.mode === 'active' && vu.status === 'decided' && (vu.allocations || []).length > 0
      && Math.abs(vu.allocations.reduce((n, a) => n + a.qty, 0) - 100) < 0.01, vu || vuAn.map(x => [x.sourceId, x.status, x.mode]));
    kiem('máy chủ: hàng đợi không kẹt, không lỗi nền', hang.filter(x => x.dirty).length === 0 && loiNen.length === 0, [hang.filter(x => x.dirty).map(x => [x.id, x.lastError]), loiNen.slice(0, 5)]);
    // «Công việc tự động»: vụ bị phản đối quá 7 ngày được máy chủ đóng qua giao dịch của engine.
    const { createWorker } = require(path.join(ROOT, 'functions/automation/worker.js')), { createEngine } = require(path.join(ROOT, 'functions/automation/engine.js'));
    let may = null;
    const worker = createWorker(db, { documentId: F.FieldPath.documentId(), getEngine: () => may || (may = createEngine({ storeId: 'gg01', fstore: db, db: { ref: x => rtdb.ref(x) }, FieldValue: F.FieldValue })) });
    const cu = new Date(Date.now() - 10 * 86400000).toISOString(), vuCu = db.doc('duty_cases_gieogieo/cu1');
    await db.doc('duty_digests_gieogieo/_automation_config').set({ enabled: true, mode: 'active', fleet20Confirmed: true, disputeDays: 7, startDate: HOM_QUA, updatedAt: cu, owners: {}, backups: {} });
    await vuCu.set({ status: 'contested', contest: { at: cu, byId: 'e1' }, createdAt: cu, businessDate: HOM_QUA, prepId: 'tea', variance: -5, value: -5, revision: 1, allocations: [{ employeeId: 'e1', qty: -5, value: -5 }], pool: [] });
    let loiTuDong = '';
    await worker.processSource('gg01', 'duty_cases', 'cu1').catch(e => { loiTuDong = e.message; });
    const sauDong = (await vuCu.get()).data();
    kiem('máy chủ: vụ phản đối quá 7 ngày tự đóng, không ai bị trừ', sauDong.status === 'closed_pool' && sauDong.allocations.length === 0, [loiTuDong, sauDong.status]);
    // Vụ đến hạn phải xét: máy chủ giao việc / đóng việc qua engine đang chọn, không đụng nhật ký lô của quầy.
    const hetHan = db.doc('duty_tasks_gieogieo/cu_t');
    await hetHan.set({ status: 'open', type: 'verify_weigh', prepId: 'tea', expireAt: cu, createdAt: cu, businessDate: HOM_QUA, revision: 1 });
    let loiHan = '';
    await worker.processSource('gg01', 'duty_tasks', 'cu_t').catch(e => { loiHan = e.message; });
    kiem('máy chủ: việc cân quá hạn được đóng', (await hetHan.get()).data().status !== 'open' && !loiHan, [loiHan, (await hetHan.get()).data()]);
    // Đơn bán thật từ quầy → máy chủ engine3 đọc đúng lượng đã trừ.
    if (may3) {
      await p.evaluate(async () => { const r = await UnitEngine.sale.sell({ id: 'sMayChu', total: 20000, need: { tea: 7 }, needPrep: {}, staff: 'Lan Thử', data: { billCode: '#01', method: 'TIỀN MẶT', itemsArray: [], createdAt: new Date().toISOString() } }); await r.done; });
      const { createEngine } = require(path.join(ROOT, 'functions/automation/engine.js'));
      const e3 = createEngine({ storeId: 'gg01', fstore: db, db: { ref: x => rtdb.ref(x) }, FieldValue: F.FieldValue });
      const dong_ = await e3.sale.rows({ itemId: 'tea', day: HOM_NAY });
      kiem('máy chủ engine3: đọc đúng lượng bán trên bill thật của quầy', dong_.length === 1 && dong_[0].qty === -7, dong_);
    }
    await app.delete();
  }

  console.log(dat_ + ' đạt, ' + loi + ' hỏng');
  await br.close(); web.close();
  process.exit(loi ? 1 : 0);
})().catch(e => { console.log('Error', e.stack || e.message); process.exit(1); });
