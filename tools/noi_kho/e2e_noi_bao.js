// Chuông, việc được giao, cần cân lại, trách nhiệm, dùng bù của vỏ trên Firebase giả lập.
// Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../noi_kho/e2e_noi_bao.js"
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

const gioTruoc = h => new Date(Date.now() - h * 3600000).toISOString();
const ngayTruoc = n => khoa(VN(Date.now() - n * 86400000));
const DU_LIEU = () => {
  const prepTx = {};
  // 14 ngày bán trân châu đều (rải cả ngày) để máy tính được «nên nấu».
  for (let n = 1; n <= 16; n++) for (let h = 0; h < 24; h += 2)
    prepTx['h' + n + '_' + h] = { businessDate: ngayTruoc(n), prepId: 'pearl', prepName: 'Trân châu', type: 'CONSUMPTION', qty: -200, createdAt: new Date(Date.parse(ngayTruoc(n) + 'T' + p2(h) + ':00:00+07:00')).toISOString() };
  return {
    employees_gieogieo: { e1: { fullName: 'Lan Thử', pin: '1111', active: true, payType: 'hourly', hourlyRate: 25000 }, e2: { fullName: 'Minh Thử', pin: '2222', active: true, payType: 'hourly', hourlyRate: 22000 } },
    employee_shifts_gieogieo: { s1: { employeeId: 'e1', employeeName: 'Lan Thử', businessDate: HOM_NAY, checkedInAt: gioTruoc(3) }, s2: { employeeId: 'e2', employeeName: 'Minh Thử', businessDate: HOM_NAY, checkedInAt: gioTruoc(2) } },
    inventory_items_gieogieo: { tea: { name: 'Trà', unit: 'g', vesselIds: ['v1'], trackingMode: 'unit', stockManaged: true, active: true, currentStock: 300, countUnitName: 'gói', packagingUnits: [{ name: 'gói', baseQty: 1000 }] } },
    prep_items_gieogieo: {
      pearl: { name: 'Trân châu', unit: 'g', batchYield: 1000, batchInputs: [], currentStock: 1500, active: true, untrackedPendingDelta: -120, substitutes: [{ kind: 'prep', id: 'flan', ratio: 1 }] },
      flan: { name: 'Bánh flan', unit: 'cái', batchYield: 10, batchInputs: [], currentStock: 5, active: true }
    },
    prep_batches_gieogieo: {
      lo1: { prepId: 'pearl', prepName: 'Trân châu', status: 'active', qtyInitial: 1500, qtyRemaining: 1500, batchCode: 'LO1', shelfLifeType: 'hours', finishedAt: gioTruoc(1), expiresAt: new Date(Date.now() + 1200000).toISOString(), businessDate: HOM_NAY }
    },
    prep_transactions_gieogieo: Object.assign(prepTx, { nay: { businessDate: HOM_NAY, prepId: 'pearl', prepName: 'Trân châu', type: 'CONSUMPTION', qty: -120, referenceId: 'bill_x', createdAt: gioTruoc(0.5) } }),
    stock_containers_gieogieo: { A: { itemId: 'tea', itemName: 'Trà', code: 'STA', status: 'open', baseQty: 1000, unitBase: 0, unit: 'g', labelPrinted: true, openedAt: '2026-12-21T01:00:00Z', openShelfLifeHours: 24000 } },
    prep_vessels_gieogieo: { v1: { name: 'Khay thử', variants: [{ id: 'a', label: 'Mặc định', tareG: 200 }] } },
    duty_cases_gieogieo: {
      v1: { prepId: 'flan', prepName: 'Bánh flan', unit: 'cái', businessDate: ngayTruoc(2), status: 'auto', createdAt: gioTruoc(48), revision: 1, allocations: [{ employeeId: 'e1', qty: -3, value: 15000, basis: ['chia_theo_so_ban'] }] },
      cx: { prepId: 'pearl', prepName: 'Trân châu', unit: 'g', businessDate: ngayTruoc(1), status: 'pending_verify', createdAt: gioTruoc(20), allocations: [], variance: -100, value: -1000, book: 1500, revision: 0, interval: { from: gioTruoc(30), to: gioTruoc(20) } }
    },
    duty_tasks_gieogieo: { verify_pearl: { status: 'open', prepId: 'pearl', prepName: 'Trân châu', unit: 'g', caseId: 'cx', firstById: 'e2', firstBy: 'Minh Thử', countedQty: 1400, bookBeforeCount: 1500, usageBase: 0, firstAt: gioTruoc(20), createdAt: gioTruoc(20), expireAt: new Date(Date.now() + 86400000).toISOString() } }
  };
};

(async () => {
  await new Promise(r => web.listen(0, '127.0.0.1', r));
  const WEB = 'http://127.0.0.1:' + web.address().port + '/Posgieo%202.0/chay_thu/thu_posgieo_moi_' + (process.env.VO || 'v35') + '.html';
  await rest('PUT', '.settings/rules', fs.readFileSync(path.join(ROOT, 'tools/loi_ghi/rules_thu.json'), 'utf8'));
  for (const n of ['orders_gieogieo', 'active_units_gieogieo', 'rev_marks_gieogieo', 'duty_verify_fence_gieogieo', 'toppings_gieogieo', 'togoSettings_gieogieo', 'menu_gieogieo']) await rest('DELETE', n);
  await fetch(`http://127.0.0.1:${FS}/emulator/v1/projects/demo-gieo/databases/(default)/documents`, { method: 'DELETE' });
  await rest('PUT', 'menu_togo_gieogieo', { ts: { name: 'Trà sữa Gieo', priceM: 30000, priceL: 35000, type: 'Trà sữa' } });
  await rest('PUT', 'active_units_gieogieo', {
    tea: { A: { code: 'STA', itemName: 'Trà', unitBase: 0, openedAt: Date.parse('2026-12-21T01:00:00Z'), capacity: 1000, unit: 'g' } },
    pearl: { lo1: { code: 'LO1', unitBase: 100, openedAt: Date.now() - 3600000, capacity: 1500, unit: 'g', chgBase: 100, rev: 1 } }
  });

  // Hôm nay bán đúng nhịp mọi ngày (mỗi 2 giờ 200 g) → có gợi ý bất kể chạy bài lúc mấy giờ.
  const nayBan = {}; for (let h = 0; h <= VN().getUTCHours(); h += 2) { const luc = Date.parse(HOM_NAY + 'T' + p2(h) + ':00:00+07:00'); if (luc <= Date.now()) nayBan['bill_' + luc + '_n'] = { gui: 'n' + h, ngay: HOM_NAY, luc, tong: 0, trangThai: 'xong', truKho: { btp: { pearl: { lo0: 200 } } } }; }
  await rest('PUT', 'orders_gieogieo/' + HOM_NAY.replace(/-/g, '/'), nayBan);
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
  p.on('console', m => { if (/^TOAST/.test(m.text()) || m.type() === 'error' || m.type() === 'warning') console.log(m.text().slice(0, 300)); });
  const URL_ = WEB + '?kho=emu&rt=' + RT + '&fs=' + FS;
  await p.goto(URL_);
  await p.waitForFunction(() => window.NoiKho);
  await p.evaluate(() => NoiKho.sanSang.then(() => true));
  await p.evaluate(async du => { for (const [c, docs] of Object.entries(du)) for (const [id, d] of Object.entries(docs)) await NoiKho.st.collection(c).doc(id).set(d); }, DU_LIEU());
  await p.evaluate(async () => NoiKho.st.collection('duty_digests_gieogieo').doc('_automation').set({ enabled: true, ready: true, mode: 'active', heartbeatAt: new Date().toISOString(), countsVerifiedVersion: 3 }));
  await p.evaluate(async () => NoiKho.st.collection('duty_digests_gieogieo').doc('_automation').collection('cases').doc('g1').set({ group: 'working', visible: true, updatedAt: new Date().toISOString(), title: 'Xác minh mẻ trân châu', reason: 'Cân lại mẻ lệch', kind: 'prep_batches' }));
  // Lần mở đầu (chưa có dữ liệu) đã lưu bản tổng hợp ngày rỗng — xoá để máy tính lại từ sổ vừa gieo.
  await p.evaluate(async () => { localStorage.removeItem('duBao_v1'); const s = await NoiKho.st.collection('ledger_day_summaries_gieogieo').get(); for (const d of s.docs) await d.ref.delete(); });
  await p.goto(URL_);
  await p.waitForFunction(() => window.NoiKho && NoiKho.baoSanSang, null, { timeout: 30000 });
  await p.evaluate(() => { const g = window.toast; window.toast = m => { console.log('TOAST ' + m); g(m); }; typeof dongChao === 'function' && dongChao(); const d = $('m-dn'); d && d.classList.add('an'); });

  const doc = (c, id) => p.evaluate(async ([c, id]) => (await NoiKho.st.collection(c).doc(id).get()).data() || null, [c, id]);
  const cho = async (f, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await ngu(150); } return false; };
  const chu = () => p.evaluate(() => $('ca-cuon').innerText);
  const pin = async v => { await p.waitForFunction(() => !$('o-pin').classList.contains('an'), null, { timeout: 8000 }); await p.evaluate(v => { $('pin-nhap').value = v; xacPin(); }, v); await ngu(300); };
  const anh = async ten => { if (process.env.ANH_DIR) { await p.evaluate(() => $('toast').classList.add('an')); await ngu(500); await p.screenshot({ path: path.join(process.env.ANH_DIR, ten + '.png') }); } };

  // ── Chuông ──
  await ngu(4000);
  await cho(() => p.evaluate(() => CB.het.length && CB.nau.length && HAN.length), 15000);
  const cb = await p.evaluate(() => ({ het: CB.het, nau: CB.nau, han: HAN, so: document.querySelector('.bnp .tr em').textContent }));
  kiem('chuông: mã đã dùng hết theo sổ', cb.het.length === 1 && cb.het[0][1] === 'STA', cb.het);
  const toiMuon = VN().getUTCHours() >= 21;            // cuối ngày máy thôi gợi ý nấu — theo phần lượng bán còn lại, không theo giờ cố định, nên sau 21:00 có hay không đều đúng
  kiem('chuông: không nói còn bao nhiêu trên sổ', cb.nau.every(x => !/còn ~/.test(x.join(' ')) && !/^[,· ]/.test(x[1])), cb.nau);
  kiem('chuông: nên nấu theo nhịp bán 14 ngày', (toiMuon && !cb.nau.length) || (cb.nau.length === 1 && /Trân châu — nấu/.test(cb.nau[0][0])), cb.nau);
  kiem('chuông: lô sắp hết hạn', cb.han.length === 1 && /LO1/.test(cb.han[0][1]), cb.han);
  kiem('chuông: số trên biểu tượng = tổng việc thật', cb.so === String(cb.het.length + cb.nau.length + cb.han.length), cb.so);
  await p.evaluate(() => moCb()); await anh('chuong');
  await p.evaluate(() => chuaHet(0));
  kiem('chưa hết: món cân được thì chỉ có nút cân, không có ô gõ', await p.evaluate(() => !$('can-o').offsetParent && !!document.querySelector('#o-canlai .oc-nut')), '');
  await p.click('#o-canlai .oc-nut'); await cho(() => p.evaluate(() => !$('o-can').classList.contains('an')));
  await p.evaluate(() => { '250'.split('').forEach(canPhim); canXong(); }); await p.evaluate(() => luuCanLai());      // 250 − 200 g bì
  kiem('chưa hết: bắt buộc ghi lý do', await p.evaluate(() => !$('o-canlai').classList.contains('an')), '');
  await p.fill('#can-gc', 'rót ít hơn công thức'); await p.evaluate(() => luuCanLai()); await pin('1111');
  await cho(async () => (await rest('GET', 'active_units_gieogieo/tea/A/unitBase')) === 50);
  kiem('chưa hết: tồn của mã sửa lại thành số cân', (await rest('GET', 'active_units_gieogieo/tea/A/unitBase')) === 50, await rest('GET', 'active_units_gieogieo/tea/A'));
  await cho(() => p.evaluate(() => !CB.het.length));
  kiem('chưa hết: hết cảnh báo', await p.evaluate(() => !CB.het.length), await p.evaluate(() => CB.het));
  await p.evaluate(() => document.querySelectorAll('.pp:not(.an)').forEach(x => x.classList.add('an')));

  // ── Công việc được giao ──
  await p.evaluate(() => { moCa(); xemGiao(); });
  await cho(() => p.evaluate(() => giaoXem === 2));
  const gv = await p.evaluate(() => theGiao());
  kiem('việc được giao: đọc từ Tự động của Quản lý', /Xác minh mẻ trân châu/.test(gv), gv.slice(0, 300));

  // ── Trách nhiệm của tôi ──
  await p.evaluate(() => caTrachNhiem()); await pin('1111');
  await cho(async () => /Bánh flan/.test(await chu()));
  const tn = await chu();
  kiem('trách nhiệm: thấy phần của mình kèm số tiền', /Phần của bạn: 3/.test(tn) && /15\.000/.test(tn), tn);
  await anh('trach_nhiem');
  await p.fill('[data-ly="0"]', 'hôm đó em không đứng quầy'); await p.click('[data-gui="0"]');
  await cho(async () => ((await doc('duty_cases_gieogieo', 'v1')) || {}).status === 'contested');
  kiem('trách nhiệm: gửi đề nghị xem lại', ((await doc('duty_cases_gieogieo', 'v1')) || {}).contest?.byId === 'e1', await doc('duty_cases_gieogieo', 'v1'));

  // ── Cần cân lại ──
  await p.evaluate(() => { moCa(); });
  await ngu(400);
  kiem('cần cân lại: hiện ở màn Ca', /Cần cân lại\s*\n?\s*1 bán thành phẩm/.test(await chu()), await chu());
  await p.evaluate(() => caCanLai()); await cho(() => p.locator('[data-cl]').count());
  await p.click('[data-cl="0"]'); await cho(() => p.locator('[data-can]').count());
  await p.click('[data-can="lo1"]');
  await ngu(500);
  await p.evaluate(() => { const o = [...document.querySelectorAll('.pp:not(.an)')].pop(); window.__can = o && o.id; });
  await anh('can_lai_can');
  await p.evaluate(() => document.querySelectorAll('.pp:not(.an)').forEach(x => x.classList.add('an')));
  await p.click('[data-het="lo1"]'); await cho(() => p.evaluate(() => !$('cl-ok').disabled));
  await p.click('#cl-ok'); await pin('2222');
  kiem('cần cân lại: người cân lần đầu không được cân lại', ((await doc('duty_tasks_gieogieo', 'verify_pearl')) || {}).status === 'open', await doc('duty_tasks_gieogieo', 'verify_pearl'));
  await p.evaluate(() => document.querySelectorAll('.pp:not(.an)').forEach(x => x.classList.add('an')));
  await p.click('#cl-ok'); await pin('1111');
  await cho(async () => ((await doc('duty_tasks_gieogieo', 'verify_pearl')) || {}).status !== 'open', 15000);
  await cho(async () => !['open', 'processing'].includes(((await doc('duty_tasks_gieogieo', 'verify_pearl')) || {}).status), 15000);
  const vt = await doc('duty_tasks_gieogieo', 'verify_pearl');
  kiem('cần cân lại: người khác cân, engine chốt việc', vt && !['open', 'processing'].includes(vt.status), vt);

  // ── Dùng bù lúc check-out ──
  await p.evaluate(() => { document.querySelectorAll('.pp:not(.an)').forEach(x => x.classList.add('an')); moCa(); });
  await cho(() => p.locator('#cin-pin').count());
  await p.evaluate(() => { $('cin-pin').value = '2222'; [...document.querySelectorAll('#m-ca button')].find(b => b.textContent.trim().startsWith('Check-out')).click(); });
  await cho(() => p.evaluate(() => !$('o-bu').classList.contains('an')), 8000);
  const hoi = await p.evaluate(() => $('o-bu').innerText);
  kiem('check-out: hỏi đã dùng gì lúc hết lô', /Trân châu/.test(hoi) && /Dùng Bánh flan thay/.test(hoi), hoi);
  await anh('dung_bu');
  kiem('check-out: chưa trả lời thì chưa check-out', !(await doc('employee_shifts_gieogieo', 's2')).checkedOutAt, '');
  await p.click('#o-bu input[value="sub:prep:flan"]'); await p.click('#bu-ok');
  await cho(async () => (await doc('employee_shifts_gieogieo', 's2')).checkedOutAt);
  const rec = await doc('prep_shortage_recons_gieogieo', HOM_NAY + '_pearl');
  kiem('check-out: ghi câu trả lời rồi mới check-out', rec && rec.checkoutAnswers.s2.choice === 'sub:prep:flan' && !!(await doc('employee_shifts_gieogieo', 's2')).checkedOutAt, rec);

  // ── Dùng bù lúc kết ca ──
  await p.evaluate(async d => NoiKho.st.collection('daily_closings_gieogieo').doc(d).set({ businessDate: d, prepShortage: { pearl: 120 }, prepShortageAnswered: false, prepCountLines: [{ prepId: 'flan', countedQty: 2, systemQty: 200 }] }, { merge: true }), HOM_NAY);
  const dang = await p.evaluate(() => NoiKho.hoiBuKet());
  const hk = await chu();
  kiem('kết ca: hỏi đối chiếu, điền sẵn câu lúc check-out', dang === true ? /Đã dùng Bánh flan để bù/.test(hk) && await p.evaluate(() => $('ca-cuon').querySelector('input[value="prep:flan"]').checked) : !!((await doc('daily_closings_gieogieo', HOM_NAY)) || {}).prepShortageAnswered, { dang, hk });
  if (dang) { await anh('dung_bu_ket'); await p.click('#bu-ket'); await pin('1111'); }
  await cho(async () => ((await doc('daily_closings_gieogieo', HOM_NAY)) || {}).prepShortageAnswered);
  const rec2 = await doc('prep_shortage_recons_gieogieo', HOM_NAY + '_pearl');
  kiem('kết ca: ghi phiếu dùng bù chờ Quản lý', rec2 && rec2.status === 'substitution_pending' && rec2.substitutions[0].prepId === 'flan', rec2);

  console.log(dat + ' đạt, ' + loi + ' hỏng');
  await br.close(); web.close(); process.exit(loi ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
