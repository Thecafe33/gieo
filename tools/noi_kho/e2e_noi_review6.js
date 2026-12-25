// REVIEW_NOI_ENGINE3_V34_LAN_6 — ca 01 (giao két dở dang) và 02 (ca trước hụt làm đóng ngày bắt đếm lại) trên vỏ + lớp nối, Firebase giả lập.
// Chạy: cd tools/loi_ghi && VO=v34 npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../noi_kho/e2e_noi_review6.js"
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
const VN = d => new Date((d || Date.now()) + 7 * 3600000);
const khoa = d => d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate());
const HOM_NAY = khoa(VN());

const DU_LIEU = () => ({
  employees_gieogieo: {
    e1: { fullName: 'An Thử', pin: '1111', active: true, payType: 'hourly', hourlyRate: 25000 },
    e2: { fullName: 'Chi Thử', pin: '2222', active: true, payType: 'hourly', hourlyRate: 22000 }
  },
  finance_gieogieo: { current: { cashToleranceAmount: 1000 } }
});

(async () => {
  await new Promise(r => web.listen(0, '127.0.0.1', r));
  const WEB = 'http://127.0.0.1:' + web.address().port + '/Posgieo%202.0/chay_thu/thu_posgieo_moi_' + (process.env.VO || 'v35') + '.html';
  await rest('PUT', '.settings/rules', fs.readFileSync(path.join(ROOT, 'tools/loi_ghi/rules_thu.json'), 'utf8'));
  await rest('DELETE', 'orders_gieogieo'); await rest('DELETE', 'active_units_gieogieo'); await rest('DELETE', 'rev_marks_gieogieo');
  await fetch(`http://127.0.0.1:${FS}/emulator/v1/projects/demo-gieo/databases/(default)/documents`, { method: 'DELETE' });
  await rest('PUT', 'menu_togo_gieogieo', { ts: { name: 'Trà sữa Gieo', priceM: 30000, priceL: 35000, type: 'Trà sữa' } });
  await rest('DELETE', 'toppings_gieogieo'); await rest('DELETE', 'togoSettings_gieogieo'); await rest('DELETE', 'menu_gieogieo');

  const br = await chromium.launch();
  const c = await br.newContext({ viewport: { width: 420, height: 860 } });
  await c.route('**/*', route => {
    const u = route.request().url();
    if (u.startsWith('https://www.gstatic.com/firebasejs/')) return route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(SDK, u.split('/').pop())) });
    if (u.startsWith('http://127.0.0.1') || u.startsWith('ws://127.0.0.1') || u.startsWith('data:') || u.startsWith('about:')) return route.continue();
    return route.abort();
  });
  await c.addInitScript(() => { if (!localStorage.getItem('gieo_store_v1')) localStorage.setItem('gieo_store_v1', JSON.stringify({ storeId: 'gg01', code: 'GG0001', name: 'Gieo Gieo thử' })); });
  const p = await c.newPage();
  p.on('pageerror', e => { console.log('pageerror', e.message); loi++; });
  p.on('console', m => { if (/^TOAST/.test(m.text()) || m.type() === 'error') console.log(m.text().slice(0, 300)); });
  const URL_ = WEB + '?kho=emu&rt=' + RT + '&fs=' + FS;
  await p.goto(URL_);
  await p.waitForFunction(() => window.NoiKho);
  await p.evaluate(() => NoiKho.sanSang.then(() => true));
  await p.evaluate(async du => { for (const [c, docs] of Object.entries(du)) for (const [id, d] of Object.entries(docs)) await NoiKho.st.collection(c).doc(id).set(d); }, DU_LIEU());
  await p.goto(URL_);
  await p.waitForFunction(() => window.NoiKho && NoiKho.caSanSang && NoiKho.menuSanSang, null, { timeout: 30000 });
  await p.evaluate(() => { const g = window.toast; window.TB = []; window.toast = m => { window.TB.push(m); g(m); }; typeof dongChao === 'function' && dongChao(); const d = $('m-dn'); d && d.classList.add('an'); });

  const doc = (c, id) => p.evaluate(async ([c, id]) => (await NoiKho.st.collection(c).doc(id).get()).data() || null, [c, id]);
  const tat = c => p.evaluate(async c => (await NoiKho.st.collection(c).get()).docs.map(d => ({ id: d.id, ...d.data() })), c);
  const cho = async (f, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await ngu(150); } return false; };
  const chu = () => p.evaluate(() => $('ca-cuon').innerText);
  const toiMan = async (re, ms) => cho(async () => re.test(await chu()), ms);
  const moPin = () => p.evaluate(() => !$('o-pin').classList.contains('an'));
  const pin = async v => { await p.waitForFunction(() => !$('o-pin').classList.contains('an'), null, { timeout: 8000 }); await p.evaluate(v => { $('pin-nhap').value = v; xacPin(); }, v); await ngu(300); };
  const nutChu = t => p.evaluate(t => { const n = [...document.querySelectorAll('#m-ca button')].find(b => b.textContent.trim().startsWith(t)); if (!n) throw new Error('không thấy nút ' + t); n.click(); }, t);
  const go = (sel, v) => p.evaluate(([s, v]) => { const i = document.querySelector(s); if (!i) throw new Error('không thấy ô ' + s); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, [sel, v]);
  const demTien = obj => p.evaluate(o => { for (const [d, n] of Object.entries(o)) { $('ms-' + d).value = n; $('ms-' + d).dispatchEvent(new Event('input', { bubbles: true })); } }, obj);
  const ban = () => p.evaluate(async () => { monDangChon = monOf('ts'); themMon('M'); await xongDon('Tiền mặt', 0); });
  const toastCuoi = () => p.evaluate(() => TB.slice(-3).join(' | '));

  // ── Mở ca: An giữ két, quỹ 500.000 ──
  await p.evaluate(() => moCa()); await toiMan(/Chấm công/);
  await go('#cin-pin', '1111'); await nutChu('Check-in'); await cho(async () => (await tat('employee_shifts_gieogieo')).length === 1);
  await ngu(400);
  await go('#cin-pin', '2222'); await nutChu('Check-in'); await cho(async () => (await tat('employee_shifts_gieogieo')).length === 2);
  await ngu(400);
  await nutChu('Bắt đầu ca'); await nutChu('An'); await pin('1111'); await demTien({ 500000: 1 }); await p.evaluate(() => moCaXong());
  await cho(async () => !!(await doc('shift_segments_gieogieo', HOM_NAY + '_1')));
  await cho(async () => p.evaluate(() => duocBan() === true));
  await ban();                                                            // 30.000 tiền mặt → phải có 530.000
  await cho(async () => Object.keys((await rest('GET', 'orders_gieogieo')) || {}).length > 0);

  // ── 01: ghi đoạn mới hỏng → An vẫn giữ két ──
  await p.evaluate(() => {
    const st = NoiKho.st; window.txGoc = st.runTransaction.bind(st);
    st.runTransaction = fn => txGoc(tx => { let n = 0; const set = tx.set.bind(tx); tx.set = (...a) => { if (++n === 2) throw new Error('rớt mạng giả'); return set(...a); }; return fn(tx); });
  });
  await p.evaluate(() => { dongLop('o-chan'); moCa(); }); await toiMan(/Giao két/);
  await p.evaluate(() => caGiao()); await nutChu('Bắt đầu đếm');
  const dem = async () => {                                               // An đếm thiếu 20.000
    await demTien({ 500000: 1, 10000: 1 }); await p.evaluate(() => caKy()); await pin('1111');
    await demTien({ 500000: 1, 10000: 1 }); await p.evaluate(() => caKy()); await pin('2222');
  };
  await dem();
  await toiMan(/Kiểm tra lại chênh lệch/);
  await dem();
  await cho(async () => /Chưa giao được két/.test(await toastCuoi()), 15000);
  let s1 = await doc('shift_segments_gieogieo', HOM_NAY + '_1'), s2 = await doc('shift_segments_gieogieo', HOM_NAY + '_2');
  kiem('01: hỏng giữa chừng thì KHÔNG đóng đoạn cũ, không mở đoạn mới', s1.status === 'open' && !s2, [s1, s2]);
  kiem('01: người cũ vẫn giữ két, có báo lý do', await p.evaluate(() => CA.giuKet === 'An Thử') && /Chưa giao được két/.test(await toastCuoi()), [await toastCuoi()]);
  kiem('01: không tạo cảnh báo lệch khi chưa giao', !(await tat('alerts_gieogieo')).some(a => a.type === 'handover_cash_variance'));

  // ── 01: ghi xong nhưng mất phản hồi → nhận ra, không giao hai lần ──
  await p.evaluate(() => { NoiKho.st.runTransaction = async fn => { await txGoc(fn); throw new Error('mất phản hồi giả'); }; });
  await p.evaluate(() => caChuyen());
  kiem('01: mất phản hồi mà đã ghi thì vẫn hiện «Đã giao két»', await toiMan(/Đã giao két/, 15000), [await chu(), await toastCuoi()]);
  await p.evaluate(() => { NoiKho.st.runTransaction = txGoc; return caChuyen(); });
  await ngu(800);
  let doan = (await tat('shift_segments_gieogieo')).sort((a, b) => a.seq - b.seq);
  kiem('01: bấm lại không sinh đoạn thứ ba', doan.length === 2 && doan[0].status === 'closed' && doan[0].variance === -20000 && doan[1].status === 'open' && doan[1].custodianId === 'e2' && doan[1].startCash === 510000, doan);
  kiem('01: đúng một cảnh báo lệch giao ca', (await tat('alerts_gieogieo')).filter(a => a.type === 'handover_cash_variance').length === 1);

  // ── 02: Chi kết ca đúng số của đoạn mình (510.000) ──
  await p.evaluate(() => veCa()); await ngu(500);
  await go('#cin-pin', '1111'); await nutChu('Check-out');
  await cho(async () => (await tat('employee_shifts_gieogieo')).filter(s => s.checkedOutAt).length === 1);
  await ngu(500);
  await nutChu('Kết ca'); await nutChu('Đối soát tiền mặt');
  await p.waitForFunction(() => !!$('ms-500000'), null, { timeout: 10000 });
  await demTien({ 500000: 1, 10000: 1 }); await p.evaluate(() => document.querySelector('#ca-ok').click());
  await cho(async () => !!(await doc('daily_closings_gieogieo', HOM_NAY))?.cashPassedAt);
  let dg = await doc('daily_closings_gieogieo', HOM_NAY); s2 = await doc('shift_segments_gieogieo', HOM_NAY + '_2');
  kiem('02: đối soát đạt theo đoạn của Chi, ghi cùng lúc đoạn ca + mốc bill/chi', dg.finalExpectedCash === 510000 && dg.finalVariance === 0 && dg.finalCashSales === 30000 && dg.finalCashExpenses === 0 && s2.status === 'closed', [dg, s2]);

  // Bỏ qua các bước kho: đặt trạng thái đã bàn giao rồi bấm «Đóng ngày».
  const thuDong = async () => {
    await ngu(3000);                                                      // chờ màn trước xử lý xong
    await p.evaluate(async d => { await NoiKho.st.collection('daily_closings_gieogieo').doc(d).set({ status: 'handed_over' }, { merge: true }); }, HOM_NAY);
    await p.evaluate(() => { TB.length = 0; dongLop('o-pin'); return dongNgay(); }); await ngu(1500); return { pin: await moPin(), tb: await toastCuoi() };
  };
  let r = await thuDong();
  kiem('02: không có bill mới thì đóng ngày hỏi PIN luôn, không bắt đếm lại', r.pin && !/đếm lại tiền/.test(r.tb), r);
  await p.evaluate(() => dongLop('o-pin'));

  // ── 02: bill mới + khoản chi mới bằng nhau vẫn phải đếm lại ──
  // Bill mới từ máy khác: chép bill đầu thành bill thứ hai.
  const [y, m, d] = HOM_NAY.split('-'), nhanh = 'orders_gieogieo/' + y + '/' + m + '/' + d;
  const [b1] = Object.values(await rest('GET', nhanh));
  await rest('PUT', nhanh + '/bill_moi', { ...b1, id: 'bill_moi', createdAt: new Date().toISOString() });
  await p.evaluate(async d => { await NoiKho.st.collection('expenses_gieogieo').doc('x1').set({ date: d, amount: 30000, baseType: 'cash', category: 'Ống hút', status: 'pending_review', createdAt: new Date().toISOString() }); }, HOM_NAY);
  r = await thuDong();
  kiem('02: có bill và khoản chi mới (bằng tiền) sau đối soát → bắt đếm lại', !r.pin && /đếm lại tiền/.test(r.tb), r);
  await ngu(800);
  const bao = Object.values((await p.evaluate(async () => (await NoiKho.st.collection('alerts_gieogieo').where('type', '==', 'cash_recount_forced').get()).docs.map(d => d.data()))));
  kiem('02: Quản lý được báo là đã bắt đếm lại (một dòng)', bao.length === 1 && bao[0].status === 'new' && bao[0].businessDate === HOM_NAY, bao);
  await p.waitForFunction(() => !!$('ms-500000'), null, { timeout: 10000 });
  await demTien({ 500000: 1, 10000: 1 }); await p.evaluate(() => document.querySelector('#ca-ok').click());
  await cho(async () => (await doc('daily_closings_gieogieo', HOM_NAY)).finalCashExpenses === 30000);
  dg = await doc('daily_closings_gieogieo', HOM_NAY);
  kiem('02: đếm lại vẫn theo đoạn của Chi (phải có 510.000, không gộp khoản hụt của An)', dg.finalExpectedCash === 510000 && dg.finalVariance === 0 && dg.finalCashSales === 60000, dg);

  console.log(dat + ' đạt, ' + loi + ' hỏng');
  await br.close(); web.close();
  process.exit(loi ? 1 : 0);
})().catch(e => { console.log('Error', e.message.slice(0, 400)); console.log(dat + ' đạt, ' + (loi + 1) + ' hỏng'); process.exit(1); });
