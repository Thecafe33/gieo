// Đếm / cân mù và số lần nhập PIN trên Firebase giả lập: không màn nào hiện số trên sổ, chép số sổ không dễ hơn cân thật,
// hết 2 lần đếm tiền thì khoá, một người trong ca chỉ nhập PIN ở bước tiền.
// Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../noi_kho/e2e_noi_mu.js"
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
  prep_items_gieogieo: { pearl: { name: 'Trân châu', unit: 'g', batchYield: 1000, batchInputs: [], currentStock: 1500, active: true } },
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
  prep_vessels_gieogieo: { v1: { name: 'Khay thử', itemIds: ['tea'], itemId: 'tea', ingredientIds: ['tea'], variants: [{ id: 'a', label: 'Mặc định', tareG: 200 }] } },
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
  const bam = sel => p.evaluate(s => { const n = document.querySelector(s); if (!n) throw new Error('không thấy ' + s); if (n.disabled) throw new Error('nút đang tắt ' + s); n.click(); }, sel);
  const nutChu = t => p.evaluate(t => { const n = [...document.querySelectorAll('#m-ca button')].find(b => b.textContent.trim().startsWith(t)); if (!n) throw new Error('không thấy nút ' + t); if (n.disabled) throw new Error('nút đang tắt ' + t); n.click(); }, t);
  const go = (sel, v) => p.evaluate(([s, v]) => { const i = document.querySelector(s); if (!i) throw new Error('không thấy ô ' + s); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, [sel, v]);
  const demTien = obj => p.evaluate(o => { for (const [d, n] of Object.entries(o)) { $('ms-' + d).value = n; $('ms-' + d).dispatchEvent(new Event('input', { bubbles: true })); } }, obj);

  const chup = async ten => { if (!process.env.ANH_DIR) return; await p.evaluate(() => { $('toast').classList.add('an'); dongLop('o-chan'); }); await ngu(500); await p.screenshot({ path: process.env.ANH_DIR + '/' + ten + '.png' }); };
  const st = (c, id, d) => p.evaluate(async ([c, id, d]) => NoiKho.st.collection(c).doc(id).set(d), [c, id, d]);
  const han = g => new Date(Date.now() + g * 3600000).toISOString();
  await st('prep_batches_gieogieo', 'cu', { prepId: 'pearl', status: 'finished', qtyRemaining: 0 }); await rest('DELETE', 'active_units_gieogieo/pearl/cu');
  await st('prep_items_gieogieo', 'z', { name: 'Thạch', unit: 'g', currentStock: 0, active: true, batchYield: 1000, batchInputs: [{ itemId: 'tea', qty: 500 }], prepTimeMinutes: 1, shelfLifeHours: 24, code: 'CB9' });
  await p.reload(); await p.waitForFunction(() => window.NoiKho && NoiKho.caSanSang && NoiKho.menuSanSang, null, { timeout: 30000 });
  await p.evaluate(() => { window.__toast = []; const g = window.toast; window.toast = m => { __toast.push(String(m)); g(m); };
    window.__pin = []; const h = window.hoiPin; window.hoiPin = (...a) => { __pin.push(a[0]); return h(...a); }; const d = $('m-dn'); d && d.classList.add('an'); typeof dongChao === 'function' && dongChao(); dongLop('o-chan'); });
  const pinAn = () => p.evaluate(() => $('o-pin').classList.contains('an'));
  const soPin = () => p.evaluate(() => __pin.slice());

  // ── Một người trong ca: chỉ mở ca (bước tiền) mới hỏi PIN ──
  await p.evaluate(() => moCa()); await toiMan(/Chấm công/);
  await go('#cin-pin', '1111'); await nutChu('Check-in'); await cho(async () => (await tat('employee_shifts_gieogieo')).length === 1); await ngu(400);
  await nutChu('Bắt đầu ca'); await demTien({ 500000: 1, 200000: 2 }); await p.evaluate(() => moCaXong()); await pin('1111');
  await toiMan(/Kiểm kê đầu ca/);
  await go('#ca-cuon input[data-k="0"]', '20'); await bam('#dem-ok');
  kiem('kiểm kê đầu ca: một mình thì ghi luôn, vẫn ghi đúng tên', await toiMan(/Việc đầu ca/) && (await doc('shift_inventory_counts_gieogieo', HOM_NAY + '_open')).staffEmployeeId === 'e1', await chu());
  await ngu(400);
  await p.evaluate(() => { viecXong('c1'); viecXong('c4'); });
  await chup('viec_danh_dau');
  kiem('nút chính đổi thành ký 2 việc', /Ký 2 việc/.test(await p.evaluate(() => $('ca-bar').innerText)), await p.evaluate(() => $('ca-bar').innerText));
  await p.evaluate(() => { boDauViec('c4'); viecXong('c4'); });
  await bam('#ky-viec');
  await cho(async () => ((await doc('daily_openings_gieogieo', HOM_NAY)).checklistDone || []).length === 2);
  const dd = (await doc('daily_openings_gieogieo', HOM_NAY)).checklistDone || [];
  kiem('hai việc ghi trong một lần ký, đúng người', dd.length === 2 && dd.every(x => x.staffEmployeeId === 'e1' && x.checkedAt), dd);
  await cho(async () => p.evaluate(() => duocBan() === true));
  kiem('từ check-in tới lúc bán: chỉ mở ca hỏi PIN', JSON.stringify(await soPin()) === JSON.stringify(['Mở ca · 900.000đ']) || (await soPin()).length === 1, await soPin());

  // ── Nấu: cân trước khi lấy, không lộ số sổ (sổ 300 g, mẻ cần 500 g) ──
  await p.evaluate(() => moKhoMan('openPrepBatchScreen', 'ban')); await ngu(2500);
  const kho = p.frames().find(f => f !== p.mainFrame());
  const manNau = () => kho.evaluate(() => document.getElementById('prepBatchBody').innerText);
  await kho.evaluate(() => { window.__xn = []; window.posConfirm = async m => { __xn.push(m); return true; }; prepBatchSelect('z'); });
  let nau = await manNau();
  kiem('màn Nấu: thiếu nguyên liệu thì báo không đủ, không nói còn bao nhiêu', /Kho không đủ/.test(nau) && !/300/.test(nau) && !/còn ~|sổ còn/.test(nau), nau.slice(0, 900));
  kiem('màn Kho: một mình thì hiện tên người ký thay ô PIN', /Người thực hiện\s*Lan Thử/.test(nau) && await kho.evaluate(() => document.getElementById('prepBatchStaffPin').type === 'hidden'), nau.slice(-400));
  await kho.evaluate(() => { document.getElementById('prepBatchStaffBox').scrollIntoView({ block: 'center' }); }); await chup('nau_nguoi_ky');
  await kho.evaluate(() => switchSignerPOS('prepBatchStaff'));
  kiem('«Đổi người»: ra ô PIN đã che số', await kho.evaluate(() => { const i = document.getElementById('prepBatchStaffPin'); return i.type === 'password' && i.inputMode === 'numeric'; }));
  await kho.evaluate(async () => { document.getElementById('prepBatchStaffPin').value = '1111'; await startPrepBatchGate(); });
  await cho(async () => /STA/.test(await manNau()));
  nau = await manNau();
  kiem('cân trước khi nấu: không hiện số sổ', /STA/.test(nau) && !/300/.test(nau) && !/· sổ/.test(nau), nau);
  await chup('nau_can_truoc');
  const sauCan = so => kho.evaluate(so => { prepReconGate.values[0] = { qty: so, lines: [] }; renderPrepReconPreflight(); return [document.getElementById('prepBatchBody').innerText.replace(String(so), 'N'), document.getElementById('prepReconPreContinue').disabled]; }, so);
  const chep = await sauCan(300), that = await sauCan(260);
  kiem('chép số sổ và cân thật ra màn giống hệt nhau', JSON.stringify(chep) === JSON.stringify(that) && !that[1], [chep, that]);
  await chup('nau_sau_can');
  await sauCan(20); await kho.evaluate(() => prepReconPreflightDone()); await ngu(400);
  const hoi = await kho.evaluate(() => __xn.slice(-1)[0] || '');
  kiem('cân quá lệch: hỏi lại mà không nói sổ bao nhiêu, thừa hay thiếu', /khác nhiều/.test(hoi) && !/300|280|nhiều hơn|thiếu|sổ/i.test(hoi), hoi);
  kiem('cân quá lệch: phải ghi lý do mới đi tiếp', await kho.evaluate(() => !!prepReconGate && document.getElementById('prepReconPreContinue').disabled) && /bắt buộc/.test(await kho.evaluate(() => document.getElementById('prepBatchBody').innerHTML)));
  await sauCan(260); await kho.evaluate(() => prepReconPreflightDone()); await ngu(500);
  await cho(async () => (await tat('prep_batches_gieogieo')).some(b => b.prepId === 'z'), 12000);
  const so = (await tat('stock_transactions_gieogieo')).find(t => t.itemId === 'tea' && t.type === 'ADJUSTMENT');
  kiem('lệch nhỏ không cần lý do nhưng vẫn vào sổ cho Quản lý xem', !!so && so.qty === -40 && so.needsReview === true && so.weighedBefore === 260 && so.responsibleEmployeeId === 'e1', so);

  // ── «Trà» đang chờ cân cho mẻ: tab Kho không báo hết được (luật POS đang chạy) ──
  await p.evaluate(() => { __toast.length = 0; });
  await kho.evaluate(() => openConfirmFinishSheet(carton('A'), true)); await ngu(700);
  const chan = await p.evaluate(() => __toast.join(' | '));
  kiem('nguyên liệu đang chờ cân: báo hết ở tab Kho bị chặn', /đang chờ cân cho mẻ/.test(chan) && await kho.evaluate(() => !document.getElementById('finishPositiveWasteAck')), chan);

  // ── Báo hết: mã còn trên sổ thì hỏi, không nói còn bao nhiêu ──
  await st('inventory_items_gieogieo', 'coco', { name: 'Cốt dừa', unit: 'g', trackingMode: 'unit', stockManaged: true, active: true, currentStock: 777, packagingUnits: [{ name: 'hộp', baseQty: 1000 }], countUnitName: 'hộp' });
  await st('stock_containers_gieogieo', 'B', { itemId: 'coco', itemName: 'Cốt dừa', code: 'STB', status: 'open', baseQty: 777, unitBase: 777, unit: 'g', labelPrinted: true, receivedAt: '2026-12-20T00:00:00Z', openedAt: '2026-12-22T01:00:00Z', openShelfLifeHours: 24000 });
  await rest('PUT', 'active_units_gieogieo/coco/B', { code: 'STB', unitBase: 777, openedAt: Date.now(), capacity: 777, unit: 'g', chgBase: 777, rev: 1 });
  await cho(() => kho.evaluate(() => !!carton('B')));
  await kho.evaluate(() => openConfirmFinishSheet(carton('B'), true)); await ngu(700);
  const bh = await kho.evaluate(() => document.getElementById('finishPositiveWasteAck').closest('.wal-section').innerText);
  kiem('báo hết: có cảnh báo và ô xác nhận, không có số', /vẫn còn hàng/.test(bh) && !/777/.test(bh), bh);
  await kho.evaluate(() => closeStockScanSheet());

  await p.evaluate(() => { dongLop('o-chan'); veBan(); });

  // ── Người thứ hai vào ca: hỏi PIN lại như cũ ──
  await p.evaluate(() => moCa()); await toiMan(/Chấm công/);
  await go('#cin-pin', '2222'); await nutChu('Check-in'); await cho(async () => (await tat('employee_shifts_gieogieo')).length === 2); await ngu(500);
  await kho.evaluate(() => openPrepBatchScreen()); await kho.evaluate(() => { delete _pinFieldForceAsk.prepBatchStaff; prepBatchSelect('z'); });
  kiem('hai người trong ca: màn Kho hỏi PIN', await kho.evaluate(() => document.getElementById('prepBatchStaffPin').type === 'password'));
  kiem('máy khác vừa check-in: chữ ký một người không dùng được nữa', await p.evaluate(() => NoiKho.kyNhanVien('__signer__', 'e1')) === null);
  await p.evaluate(() => NoiKho.xinKy('Thử', 'Thử', false, () => { window.__lot = 1; }));
  kiem('hai người trong ca: chuông cũng hỏi PIN', !(await pinAn()) && !(await p.evaluate(() => window.__lot)));
  await p.evaluate(() => dongLop('o-pin'));
  await go('#cin-pin', '2222'); await nutChu('Check-out'); await cho(async () => (await tat('employee_shifts_gieogieo')).filter(s => s.checkedOutAt).length === 1); await ngu(500);

  // ── Đếm tiền: hết 2 lần thì khoá ──
  const vaoDem = async () => {                                            // máy còn đang ghi việc trước thì bấm lại, như người dùng
    await cho(() => p.evaluate(() => CIN.length <= 1));
    for (let i = 0; i < 4 && !(await p.evaluate(() => !!$('ms-500000'))); i++) {
      await p.evaluate(() => veCa()); await nutChu('Kết ca'); await nutChu('Đối soát tiền mặt');
      await cho(() => p.evaluate(() => !!$('ms-500000')), 5000);
    }
  };
  await p.evaluate(async () => { dongLop('o-chan'); veBan(); monDangChon = monOf('ts'); themMon('M'); themMon('M'); await xongDon('Tiền mặt', 0); });
  await cho(async () => Object.keys((await rest('GET', 'orders_gieogieo')) || {}).length > 0);
  await p.evaluate(() => moCa()); await toiMan(/Chấm công/);
  await vaoDem();
  const thieu = { 500000: 1, 200000: 2, 10000: 1, 5000: 1 };               // phải có 960.000, két 915.000
  const lan = async () => ((await doc('daily_closings_gieogieo', HOM_NAY))?.attempts || []).length;
  await demTien(thieu); await bam('#ca-ok'); await cho(async () => await lan() === 1); await ngu(500);
  // Thoát ra vào lại: vẫn là lần đếm cuối, không được đếm lại từ đầu.
  await p.evaluate(() => veCa()); await vaoDem();
  kiem('thoát ra vào lại vẫn báo là lần đếm cuối', await cho(async () => /lần đếm cuối/.test(await p.evaluate(() => $('ca-lech').innerText)), 4000), await p.evaluate(() => $('ca-lech').innerText));
  await demTien(thieu); await bam('#ca-ok'); await toiMan(/Đếm bán thành phẩm/);
  const cham1 = () => p.evaluate(() => document.querySelector('#m-ca .cham button').click());
  await cham1(); await cho(async () => !(await pinAn()));
  kiem('bấm lại bước 1: hỏi mã quản lý, màn đếm chưa mở', /Đếm lại tiền/.test((await soPin()).slice(-1)[0]) && /Đếm bán thành phẩm/.test(await chu()), await soPin());
  await chup('khoa_dem_tien');
  await p.evaluate(() => { $('pin-nhap').value = '1111'; xacPin(); }); await ngu(300);
  kiem('PIN nhân viên không mở được', !(await pinAn()) && /Đếm bán thành phẩm/.test(await chu()));
  await p.evaluate(() => dongLop('o-pin'));

  // ── Cân bán thành phẩm ──
  kiem('cân bán thành phẩm: không hiện số sổ', !/sổ|1\.000/.test(await chu()), await chu()); await chup('btp');
  const canLo = async (lot, so) => { await bam('#ca-cuon [data-can="' + lot + '"]'); await ngu(300); await p.evaluate(so => { so.split('').forEach(canPhim); canXong(); }, so); await ngu(300); };
  await canLo('lo1', '1200'); await bam('#btp-ok');
  await toiMan(/Kiểm kê cuối ca/, 15000);
  await p.evaluate(() => document.querySelectorAll('#ca-cuon input').forEach(i => { i.value = i.dataset.k !== undefined || !i.dataset.u ? '20' : '0'; i.dispatchEvent(new Event('input', { bubbles: true })); }));
  await p.evaluate(() => soDem()); await ngu(500);
  // Kiểm kê cuối ca đã có kiểm thử riêng (e2e_noi_ca): ghi sẵn rồi sang Bàn giao.
  await p.evaluate(() => kc(7)); await toiMan(/Bàn giao tiền/, 12000);
  await p.evaluate(() => document.querySelector('#ca-cuon .dau-x .x').click()); await ngu(1200);
  kiem('nút lui ở Bàn giao cũng bị khoá', !(await pinAn()) && /Bàn giao tiền/.test(await chu()), await chu());
  await p.evaluate(() => dongLop('o-pin'));
  await p.evaluate(() => xongBanGiao()); await ngu(300);
  kiem('bàn giao: bước tiền vẫn hỏi PIN', !(await pinAn())); await pin('1111'); await ngu(200);
  kiem('người đóng ngày không tự nhận bàn giao', !(await pinAn()) && /phải là người khác nhận/.test(await p.evaluate(() => $('pin-loi').textContent)), await chu()); await pin('2222');
  await toiMan(/Đóng ngày/, 12000); await ngu(500);
  const dn = await chu(); await chup('dong_ngay');
  kiem('đóng ngày: chỉ ghi «Đã ghi nhận lệch», không có số tiền', /Tiền mặt đã đối soát\s*Đã ghi nhận lệch/.test(dn) && !/45\.000|−|cả ngày/.test(dn), dn);

  // ── Quản lý mở khoá: đếm lại được, có dấu vết ──
  await cham1(); await pin('3337'); await p.waitForFunction(() => !!$('ms-500000'), null, { timeout: 10000 });
  await demTien({ 500000: 1, 200000: 2, 50000: 1, 10000: 1 }); await bam('#ca-ok'); await toiMan(/Đếm bán thành phẩm|Kiểm kê cuối ca/, 15000);
  const dc = await doc('daily_closings_gieogieo', HOM_NAY);
  kiem('mở bằng mã quản lý: ghi lần đếm thứ 3 có dấu mở khoá, hai lần trước còn nguyên', dc.finalVariance === 0 && dc.attempts.length === 3 && dc.attempts[2].managerUnlocked === true && dc.attempts.slice(0, 2).every(a => a.variance === -45000 && !a.managerUnlocked), dc.attempts);

  // ── Có chi tiền mặt mới sau khi chốt: đếm lại không cần mã ──
  await st('expenses_gieogieo', 'x1', { periodType: 'onetime', date: HOM_NAY, category: 'Khác', amount: 10000, note: 'đá', staff: 'Lan Thử', staffEmployeeId: 'e1', paymentMethodLabel: 'Tiền mặt', baseType: 'cash', status: 'pending_review', source: 'pos', createdAt: new Date().toISOString() });
  await cham1(); await p.waitForFunction(() => !!$('ms-500000'), null, { timeout: 10000 }).catch(() => {});
  kiem('có chi mới sau khi chốt: đếm lại bình thường, không hỏi mã', await p.evaluate(() => !!$('ms-500000')) && await pinAn(), await chu());
  console.log('Các lần hỏi PIN: ' + (await soPin()).join(' | '));

  console.log(dat + ' đạt, ' + loi + ' hỏng'); await br.close(); web.close(); process.exit(loi ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
