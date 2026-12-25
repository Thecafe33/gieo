// Hai máy bấm cùng lúc ở màn Ca: một người check-in hai máy chỉ thành một ca; hai máy cùng mở ca thì máy sau không đè quỹ đầu ca.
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
  const taoMay = async () => {
  const c = await br.newContext({ viewport: { width: 420, height: 860 } });
  await c.route('**/*', route => {
    const u = route.request().url();
    if (u.startsWith('https://www.gstatic.com/firebasejs/')) return route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(SDK, u.split('/').pop())) });
    if (u.startsWith('http://127.0.0.1') || u.startsWith('ws://127.0.0.1') || u.startsWith('data:') || u.startsWith('about:')) return route.continue();
    return route.abort();
  });
  await c.addInitScript(() => { if (!localStorage.getItem('gieo_store_v1') && !localStorage.getItem('thu_chua_gan')) localStorage.setItem('gieo_store_v1', JSON.stringify({ storeId: 'gg01', code: 'GG0001', name: 'Gieo Gieo 01' })); });
    return c;
  };
  const c = await taoMay();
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
  const p2 = await (await taoMay()).newPage();
  p2.on('pageerror', e => { console.log('pageerror', e.message); loi++; });
  await p2.goto(URL_);
  await p2.waitForFunction(() => window.NoiKho && NoiKho.caSanSang && NoiKho.menuSanSang, null, { timeout: 30000 });
  const may = [p, p2], nghe = [[], []];
  for (const [i, q] of may.entries()) {
    q.on('console', m => { if (/^LOI-NHAC/.test(m.text())) nghe[i].push(m.text().slice(9)); });
    await q.evaluate(() => { typeof dongChao === 'function' && dongChao(); const d = $('m-dn'); d && d.classList.add('an'); const g = window.toast; window.toast = m => { console.log('LOI-NHAC ' + m); g(m); }; dongLop('o-chan'); moCa(); });
  }
  await ngu(1000);
  const bamNut = (q, t) => q.evaluate(t => { const n = [...document.querySelectorAll('#m-ca button')].find(b => b.textContent.trim().startsWith(t)); if (n) n.click(); return !!n; }, t);
  const goPin = async q => { if (await q.evaluate(() => !$('o-pin').classList.contains('an'))) { await q.evaluate(() => { $('pin-nhap').value = '1111'; xacPin(); }); await ngu(800); } };

  // ── Check-in ──
  for (const q of may) await q.evaluate(() => { const i = document.querySelector('#cin-pin'); i.value = '1111'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await Promise.all(may.map(q => bamNut(q, 'Check-in')));
  await ngu(3000);
  const ca = await tat('employee_shifts_gieogieo');
  kiem('hai máy cùng check-in một người: chỉ một ca', ca.length === 1, ca.map(x => x.id));

  // ── Mở ca ── (hai máy cùng đứng ở bước đếm quỹ rồi cùng xác nhận)
  for (const q of may) {
    await q.evaluate(() => { moMan('m-ban'); moCa(); }); await ngu(1200);
    await bamNut(q, 'Bắt đầu ca'); await ngu(800);
    await bamNut(q, 'Lan'); await ngu(800); await goPin(q);
    await q.evaluate(() => { for (const [d, n] of [['500000', 1], ['200000', 2]]) { $('ms-' + d).value = n; $('ms-' + d).dispatchEvent(new Event('input', { bubbles: true })); } });
  }
  nghe.forEach(x => x.length = 0);
  await Promise.all(may.map(q => q.evaluate(() => { moCaXong(); })));
  await ngu(1500);
  // Máy hỏi PIN người mở ca thì cả hai cùng nhập rồi cùng xác nhận.
  await Promise.all(may.map(q => q.evaluate(() => { if (!$('o-pin').classList.contains('an')) { $('pin-nhap').value = '1111'; xacPin(); } })));
  await cho(async () => nghe.every(x => /mở ca/i.test(x.join())), 30000);
  await ngu(2000);
  const het = nghe.map(x => x.join(' | '));
  kiem('hai máy cùng mở ca: một máy mở được, máy kia được báo đã mở rồi', het.filter(x => /đã mở ca rồi/i.test(x)).length === 1 && het.filter(x => /Đã mở ca(?! rồi)/.test(x)).length === 1, het);
  kiem('chỉ một hồ sơ mở ca và một đoạn giữ két', !!(await doc('daily_openings_gieogieo', HOM_NAY)) && (await tat('shift_segments_gieogieo')).length === 1);

  console.log('\n' + dat + ' đạt, ' + loi + ' hỏng');
  await br.close(); web.close();
  process.exit(loi ? 1 : 0);
})().catch(e => { console.log('Error', e.message.slice(0, 400)); console.log(dat + ' đạt, ' + (loi + 1) + ' hỏng'); process.exit(1); });
