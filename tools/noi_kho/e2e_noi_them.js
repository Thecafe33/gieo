// Mở két tay, phí bán qua App, chỉ tiêu ngày và lịch sử cả tuần của quầy mới trên Firebase giả lập.
// Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../noi_kho/e2e_noi_them.js"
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

const ymd = k => { const [y, m, d] = k.split('-'); return { y, m, d, hien: d + '/' + m + '/' + y }; };
const bill = (k, ma, tong, them = {}) => ({ billCode: ma, date: ymd(k).hien, time: '09:00', createdAt: k + 'T02:00:00.000Z', total: tong, method: 'TIỀN MẶT', itemsArray: [{ name: 'Trà sữa Gieo', size: 'M', qty: 1, price: tong }], ...them });
const duong = k => k.replace(/-/g, '/');

(async () => {
  await new Promise(r => web.listen(0, '127.0.0.1', r));
  const WEB = 'http://127.0.0.1:' + web.address().port + '/Posgieo%202.0/chay_thu/thu_posgieo_moi_v35.html';
  await rest('PUT', '.settings/rules', fs.readFileSync(path.join(ROOT, 'tools/loi_ghi/rules_thu.json'), 'utf8'));
  await rest('DELETE', 'orders_gieogieo'); await rest('DELETE', 'active_units_gieogieo');
  await fetch(`http://127.0.0.1:${FS}/emulator/v1/projects/demo-gieo/databases/(default)/documents`, { method: 'DELETE' });
  const thu = (VN().getUTCDay() + 6) % 7, dauTuan = khoa(VN(Date.now() - thu * 86400000));
  await rest('PUT', 'orders_gieogieo/' + duong(HOM_NAY) + '/a', bill(HOM_NAY, '#01-HN', 68000));
  if (HOM_QUA.slice(0, 7) === HOM_NAY.slice(0, 7)) await rest('PUT', 'orders_gieogieo/' + duong(HOM_QUA) + '/b', bill(HOM_QUA, '#02-HQ', 50000));
  if (thu >= 2) await rest('PUT', 'orders_gieogieo/' + duong(dauTuan) + '/c', bill(dauTuan, '#03-TUANNAY', 42000, { phone: '0901234567', isAppSale: true, appFeePct: 15 }));

  const br = await chromium.launch();
  const c = await br.newContext({ viewport: { width: 420, height: 860 } });
  await c.route('**/*', route => {
    const u = route.request().url();
    if (u.startsWith('https://www.gstatic.com/firebasejs/')) return route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(SDK, u.split('/').pop())) });
    if (u.startsWith('http://127.0.0.1') || u.startsWith('ws://127.0.0.1') || u.startsWith('data:') || u.startsWith('about:')) return route.continue();
    return route.abort();
  });
  await c.addInitScript(() => { if (!localStorage.getItem('gieo_store_v1')) localStorage.setItem('gieo_store_v1', JSON.stringify({ storeId: 'gg01', code: 'GG0001', name: 'Gieo Gieo' })); });
  const p = await c.newPage();
  p.on('pageerror', e => { console.log('pageerror', e.message); loi++; });
  const URL_ = WEB + '?kho=emu&rt=' + RT + '&fs=' + FS;
  await p.goto(URL_);
  await p.waitForFunction(() => window.NoiKho);
  await p.evaluate(() => NoiKho.sanSang.then(() => true));
  await p.evaluate(async d => { for (const [t, ds] of Object.entries(d)) for (const [id, v] of Object.entries(ds)) await NoiKho.st.collection(t).doc(id).set(v); }, {
    employees_gieogieo: { e1: { fullName: 'Lan Thử', pin: '1111', active: true }, e2: { fullName: 'Minh Thử', pin: '2222', active: true } },
    staff_target_config_gieogieo: { [HOM_NAY.slice(0, 7)]: { mode: 'weekday', weekday: { 0: 100000, 1: 100000, 2: 100000, 3: 100000, 4: 100000, 5: 100000, 6: 100000 } } }
  });
  await p.goto(URL_);
  await p.waitForFunction(() => window.NoiKho && NoiKho.caSanSang && NoiKho.in && NoiKho.napChiTieu, null, { timeout: 30000 });
  await p.evaluate(() => { window.TB = []; const g = window.toast; window.toast = m => { TB.push(m); g(m); }; typeof dongChao === 'function' && dongChao(); const d = $('m-dn'); d && d.classList.add('an'); });
  const tb = () => p.evaluate(() => TB.join(' | '));
  const nhatKy = () => p.evaluate(async () => (await NoiKho.st.collection('cash_drawer_logs_gieogieo').get()).docs.map(d => d.data()));
  const an = id => p.evaluate(id => $(id).classList.contains('an'), id);

  const cho = async f => { for (let i = 0; i < 60; i++) { if (await f()) return true; await ngu(200); } return false; };
  // ── chỉ tiêu ──
  kiem('viên trên đầu màn hiện đúng % hôm nay (68 000 / 100 000)', await cho(() => p.evaluate(() => document.querySelector('.bnp .chu').textContent === '68%')), await p.evaluate(() => document.querySelector('.bnp .chu').textContent));
  await p.evaluate(() => moCb()); await ngu(800);
  const hop = await p.evaluate(() => $('cb-than').innerText);
  kiem('hộp chuông có chỉ tiêu ngày và tháng, không lộ tiền', /Chỉ tiêu/.test(hop) && /Hôm nay\s*68%/.test(hop) && /Tháng \d+\s*\d+%/.test(hop) && !/68\.000|100\.000/.test(hop), hop);
  await p.screenshot({ path: process.env.ANH || '/tmp/them_ct.png' });
  await p.evaluate(() => dongLop('o-cb')); await ngu(400);
  kiem('chụp doanh thu ngày đã qua để tính tháng', await cho(async () => Number(HOM_NAY.slice(8)) === 1 || !!(await p.evaluate(async ym => (await NoiKho.st.collection('staff_target_days_gieogieo').doc(ym).get()).data(), HOM_NAY.slice(0, 7)))), null);

  // [Review 7 · G] ghi bù bill ngày cũ → đọc lại đúng ngày đó.
  if (HOM_QUA.slice(0, 7) === HOM_NAY.slice(0, 7)) {
    const doanhThu = () => p.evaluate(async ([ym, k]) => (((await NoiKho.st.collection('staff_target_days_gieogieo').doc(ym).get()).data() || {}).days || {})[k]?.revenue, [HOM_NAY.slice(0, 7), HOM_QUA]);
    const truoc = await doanhThu();
    await rest('PUT', 'orders_gieogieo/' + duong(HOM_QUA) + '/bu', bill(HOM_QUA, '#09-BU', 30000));
    await p.evaluate(d => NoiKho.noDau('orders_gieogieo/' + d + '/bu'), duong(HOM_QUA));
    kiem('bill ghi bù ngày cũ: chỉ tiêu tháng đọc lại ngày đó', await cho(async () => (await doanhThu()) === truoc + 30000), [truoc, await doanhThu()]);

    // Bill bù tới đúng lúc chỉ tiêu đang tải: lượt đang tải đã đọc dấu cũ nên phải tải lại thêm một lượt.
    await p.evaluate(() => { const st = NoiKho.st, goc = st.collection.bind(st); window.traLai = () => { st.collection = goc; };
      st.collection = n => { const c = goc(n); if (n !== 'staff_target_config_gieogieo') return c; const d = c.doc.bind(c);
        c.doc = id => { const r = d(id), g = r.get.bind(r); r.get = () => new Promise(ok => setTimeout(ok, 3000)).then(g); return r; }; return c; };
      NoiKho.napChiTieu(true); });
    await ngu(500);
    await rest('PUT', 'orders_gieogieo/' + duong(HOM_QUA) + '/bu2', bill(HOM_QUA, '#10-BU', 20000));
    await p.evaluate(d => NoiKho.noDau('orders_gieogieo/' + d + '/bu2'), duong(HOM_QUA));
    kiem('bill bù tới lúc chỉ tiêu đang tải: vẫn đọc lại ngày đó', await cho(async () => (await doanhThu()) === truoc + 50000), [truoc, await doanhThu()]);
    await p.evaluate(() => traLai());
  }

  // tháng này chưa đặt chỉ tiêu → dùng cấu hình tháng gần nhất trước đó
  await p.evaluate(async ([cu, nay]) => { const col = NoiKho.st.collection('staff_target_config_gieogieo'), x = (await col.doc(nay).get()).data(); await col.doc(cu).set({ ...x, weekday: { 0: 200000, 1: 200000, 2: 200000, 3: 200000, 4: 200000, 5: 200000, 6: 200000 } }); await col.doc(nay).delete(); }, ['2026-01', HOM_NAY.slice(0, 7)]);
  await p.goto(URL_);
  await p.waitForFunction(() => window.NoiKho && NoiKho.caSanSang && NoiKho.in && NoiKho.napChiTieu, null, { timeout: 30000 });
  await p.evaluate(() => { window.TB = []; const g = window.toast; window.toast = m => { TB.push(m); g(m); }; typeof dongChao === 'function' && dongChao(); const d = $('m-dn'); d && d.classList.add('an'); });
  kiem('tháng chưa đặt chỉ tiêu: lấy theo tháng gần nhất', await cho(() => p.evaluate(() => document.querySelector('.bnp .chu').textContent === '34%')), await p.evaluate(() => document.querySelector('.bnp .chu').textContent));

  // ── mở két ──
  await p.evaluate(() => moKet()); await ngu(200);
  kiem('chưa nối máy in bill thì không mở két, không ghi gì', (await an('o-ket')) && /chưa kết nối/.test(await tb()) && !(await nhatKy()).length, await tb());
  await p.evaluate(() => { window.KET_MO = 0; const P = NoiKho.in.POSPrinter; P.connected = true; P.engine = { openDrawer: async () => { KET_MO++; } }; });
  await p.evaluate(() => moKet()); await ngu(400);
  await p.evaluate(() => $('ket-mo').click()); await ngu(200);
  kiem('chưa chọn lý do thì chưa mở', (await p.evaluate(() => KET_MO)) === 0 && /chọn lý do/.test(await tb()), await tb());
  const chon = l => p.evaluate(l => [...$('ket-lydo').querySelectorAll('button')].find(b => b.textContent === l).click(), l);
  await chon('Khác'); await p.evaluate(() => $('ket-mo').click()); await ngu(200);
  kiem('lý do «Khác» bắt ghi chú', (await p.evaluate(() => KET_MO)) === 0 && /ghi chú/.test(await tb()), await tb());
  await chon('Đổi tiền lẻ');
  await p.screenshot({ path: (process.env.ANH || '/tmp/them_ct.png').replace('.png', '_ket.png') });
  await p.evaluate(() => $('ket-mo').click());
  kiem('không ai trong ca: hỏi PIN người mở', await cho(async () => !(await an('o-pin'))), await tb());
  await p.evaluate(() => { $('pin-nhap').value = '9999'; xacPin(); }); await ngu(300);
  kiem('sai PIN thì không mở', (await p.evaluate(() => KET_MO)) === 0 && !(await an('o-pin')), await tb());
  await p.evaluate(() => { $('pin-nhap').value = '2222'; xacPin(); });
  kiem('đúng PIN: mở két và ghi nhật ký', await cho(async () => { const l = await nhatKy(); return l.length === 1 && l[0].employeeName === 'Minh Thử' && l[0].reason === 'Đổi tiền lẻ' && l[0].businessDate === HOM_NAY && l[0].storeId === 'gg01'; }) && (await p.evaluate(() => KET_MO)) === 1, await nhatKy());
  await p.evaluate(async d => NoiKho.st.collection('employee_shifts_gieogieo').doc('s1').set({ businessDate: d, employeeId: 'e1', employeeName: 'Lan Thử', checkedInAt: new Date().toISOString() }), HOM_NAY);
  await ngu(400); await p.evaluate(() => moKet()); await ngu(400);
  await chon('Kiểm đếm két'); await p.evaluate(() => $('ket-mo').click());
  kiem('một người trong ca: không hỏi PIN, ghi tên người đó', await cho(async () => (await nhatKy()).some(x => x.employeeName === 'Lan Thử' && x.reason === 'Kiểm đếm két')) && (await an('o-pin')), await nhatKy());

  // ── bán qua App: chỉ Quản lý bật và đặt phí ──
  const san = () => p.evaluate(() => ({ an: $('muc-app').classList.contains('an'), chu: $('phi-chu').textContent, chinh: typeof window.moPhiApp, menu: (() => { veSdb(); return document.body.textContent.includes('Phí bán qua App'); })(), giam: (() => { const cu = app; app = true; const g = [giamApp(), tamTinh()]; app = cu; return g; })() }));
  let sn = await san(); kiem('chưa bật sàn: quầy không hiện nút, không có chỗ chỉnh phí', sn.an && sn.chinh === 'undefined' && !sn.menu, sn);
  await rest('PUT', 'appFeeSettings_gieogieo', { feePct: 25 }); await ngu(500);
  kiem('chỉ có % mà chưa bật: vẫn ẩn', (await san()).an);
  await rest('PUT', 'appFeeSettings_gieogieo', { enabled: true, feePct: 25 });
  kiem('Quản lý bật 25%: quầy hiện nút, trừ đúng 25%', await cho(async () => { const x = await san(); return !x.an && /25%/.test(x.chu) && x.giam[0] === Math.round(x.giam[1] / 4); }), await san());
  await p.evaluate(() => batApp()); await rest('PUT', 'appFeeSettings_gieogieo', { enabled: false, feePct: 30 }); await ngu(600);
  kiem('đang bán dở qua App: giữ phí cũ', await p.evaluate(() => app && phiApp() === 25 && !$('muc-app').classList.contains('an')));
  await p.evaluate(() => donMoi()); kiem('xong đơn: nút ẩn theo Quản lý', (await san()).an);

  // ── lịch sử cả tuần ──
  await p.evaluate(() => moHi()); await ngu(1200);
  if (thu >= 2) {
    await p.evaluate(() => { $('hi-tim').value = '0901234567'; veHi(true); });
    kiem('tìm được đơn đầu tuần bằng đủ số điện thoại', await cho(() => p.evaluate(() => $('hi-ds').innerText.includes('#03-TUANNAY'))), await p.evaluate(() => $('hi-ds').innerText));
    await p.evaluate(() => { $('hi-tim').value = '0901'; veHi(true); });
    kiem('gõ một phần số thì không ra đơn cũ', !(await p.evaluate(() => $('hi-ds').innerText.includes('#03-TUANNAY'))), await p.evaluate(() => $('hi-ds').innerText));
    kiem('đơn cũ nhớ đúng phí app lúc bán', await p.evaluate(() => (DON.find(d => d.bill === '#03-TUANNAY') || {}).phiApp === 15), await p.evaluate(() => DON.map(d => [d.bill, d.phiApp])));
  } else console.log('(thứ Hai / thứ Ba: không có ngày cũ hơn hôm qua trong tuần để thử lịch sử)');

  console.log(dat + ' đạt, ' + loi + ' hỏng');
  await br.close(); web.close(); process.exit(loi ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
