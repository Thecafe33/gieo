// Vỏ Quản lý v7 ▸ Cài đặt: cửa hàng, quy trình ca, tự động, nhật ký — trên Firebase giả lập, đọc lại máy chủ sau mỗi thao tác.
// Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../noi_ql/e2e_ql_cai.js"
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

(async () => {
  await new Promise(r => web.listen(0, '127.0.0.1', r));
  const URL_ = 'http://127.0.0.1:' + web.address().port + '/Posgieo%202.0/chay_thu/thu_quanlygieo_moi_v8.html?kho=emu&rt=' + RT + '&fs=' + FS;
  await rest('PUT', '.settings/rules', fs.readFileSync(path.join(ROOT, 'tools/loi_ghi/rules_thu.json'), 'utf8'));
  await rest('DELETE', 'orders_gieogieo'); await rest('DELETE', 'active_units_gieogieo');
  await fetch(`http://127.0.0.1:${FS}/emulator/v1/projects/demo-gieo/databases/(default)/documents`, { method: 'DELETE' });

  const br = await chromium.launch();
  const c = await br.newContext({ viewport: { width: 420, height: 860 } });
  await c.route('**/*', route => {
    const u = route.request().url();
    if (u.startsWith('https://www.gstatic.com/firebasejs/')) return route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(SDK, u.split('/').pop())) });
    if (u.startsWith('http://127.0.0.1') || u.startsWith('ws://127.0.0.1') || u.startsWith('data:') || u.startsWith('about:')) return route.continue();
    return route.abort();
  });
  const p = await c.newPage();
  p.on('pageerror', e => { console.log('pageerror', e.message); loi++; });
  const mo = async () => { await p.goto(URL_); await p.waitForFunction(() => window.NoiQL); await p.evaluate(() => NoiQL.sanSang.then(() => true)); await ngu(500); };
  await mo();
  await p.evaluate(async () => {
    const st = NoiQL.st, ghi = (t, id, d) => st.collection(t).doc(id).set(d);
    await ghi('stores_gieogieo', 'gg01', { name: 'Gieo <Nguyễn Trãi>', address: '1 Nguyễn Trãi', code: 'ABC234', active: true, catalogReady: true });
    await ghi('inventory_items_gieogieo', 'milk', { name: 'Sữa tươi', unit: 'ml', active: true, costPerUnit: 30, currentStock: 900 });
    await ghi('employees_gieogieo', 'e1', { fullName: 'Lan', active: true });
    await ghi('employees_gieogieo', 'e2', { fullName: 'Hà', active: true });
    await ghi('finance_gieogieo', 'current', { cashToleranceAmount: 10000, openingCashNextDayDefault: 500000, initialInvestment: 9 });
    await ghi('audit_logs_gieogieo', 'a1', { action: 'update', entity: 'bill', entityId: '71', details: {}, storeId: 'gg01', createdAt: new Date().toISOString() });
  });
  await mo();
  const doc = async (ten, id) => p.evaluate(async ([ten, id]) => { const s = await NoiQL.st.collection(ten).doc(id).get(); return s.exists ? s.data() : null; }, [ten, id]);
  const dem = async ten => p.evaluate(async ten => (await NoiQL.st.collection(ten).get()).size, ten);
  const cho = async f => { for (let i = 0; i < 60; i++) { if (await f()) return true; await ngu(200); } return false; };
  const chu = () => p.evaluate(() => $('noi').innerText);
  const pp = () => p.evaluate(() => $('pp-noi').innerText);
  const bam = (khung, nhan) => p.evaluate(([khung, nhan]) => [...$(khung).querySelectorAll('button')].find(b => b.textContent.trim().includes(nhan)).click(), [khung, nhan]);
  const chon = (sel, v) => p.evaluate(([sel, v]) => { const s = document.querySelector(sel); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); }, [sel, v]);


  const soDoc = async ten => p.evaluate(async ten => (await NoiQL.st.collection(ten).get()).docs.map(d => ({ id: d.id, ...d.data() })), ten);
  await p.evaluate(() => { moTrang('cai'); caiTab = 'ch'; ve(); });
  await cho(async () => (await chu()).includes('ABC234'));
  let t = await chu();
  kiem('cửa hàng thật', t.includes('Gieo <Nguyễn Trãi>') && t.includes('ABC234') && !t.includes('7KD2QF'), t);
  await p.screenshot({ path: process.env.ANH || '/tmp/ql_cai.png' });

  // ── cửa hàng ──
  await p.evaluate(() => caiDoiMa('gg01')); await ngu(200); await bam('pp-noi', 'Đổi mã');
  kiem('đổi mã 6 ký tự', await cho(async () => { const s = await doc('stores_gieogieo', 'gg01'); return s.code !== 'ABC234' && /^[A-HJ-NP-Z2-9]{6}$/.test(s.code); }), await doc('stores_gieogieo', 'gg01'));
  await p.evaluate(() => caiSuaQuan('gg01')); await ngu(200); await p.fill('#cq-dc', '2 Lê Lợi'); await p.click('#cai-luu');
  kiem('sửa địa chỉ', await cho(async () => (await doc('stores_gieogieo', 'gg01')).address === '2 Lê Lợi'));
  await p.evaluate(() => caiThemQuan()); await ngu(200); await p.fill('#cq-ten', 'Gieo 2'); await p.fill('#cq-dc', '3 Hai Bà Trưng'); await p.click('#cai-luu');
  kiem('thêm cửa hàng: sẵn danh mục, có mã', await cho(async () => { const s = await doc('stores_gieogieo', 'gg02'); return s && s.catalogReady && s.code; }), await doc('stores_gieogieo', 'gg02'));
  const nl2 = await doc('inventory_items_gieogieo__gg02', 'milk'), tien2 = await doc('finance_gieogieo__gg02', 'current');
  kiem('quán mới: danh mục chép, tồn 0', nl2 && nl2.name === 'Sữa tươi' && nl2.currentStock === 0, nl2);
  kiem('quán mới: chép ngưỡng, không chép vốn', tien2 && tien2.cashToleranceAmount === 10000 && tien2.initialInvestment === undefined, tien2);

  // ── quy trình ca ──
  await p.evaluate(() => { dong(); caiTab = 'ca'; caiPha = 'open'; ve(); }); await ngu(400);
  await p.evaluate(() => caiSuaBuoc('')); await ngu(200);
  await p.fill('#cl-ten', 'Lau quầy'); await p.fill('#cl-giay', '60'); await bam('cl-ngay', 'CN');
  await p.evaluate(() => document.querySelector('#pp-noi .gat').click());
  await p.click('#cai-luu');
  let cl;
  kiem('thêm bước đúng khuôn', await cho(async () => { cl = await soDoc('shift_checklists_gieogieo'); return cl.length === 1 && cl[0].phase === 'open' && cl[0].blocking === true && cl[0].minDurationSec === 60 && cl[0].activeDays.join() === '2,3,4,5,6,7' && cl[0].type === 'manual'; }), cl);
  await ngu(500); await p.click('.gat[aria-label="Lau quầy"]');
  kiem('tắt bước', await cho(async () => (await soDoc('shift_checklists_gieogieo'))[0].active === false));
  await p.evaluate(() => caiThemLy()); await ngu(200); await p.fill('#ly-ten', 'Đổ ly'); await p.click('#cai-luu');
  kiem('thêm lý do hao hụt', await cho(async () => (await soDoc('waste_reasons_gieogieo'))[0]?.label === 'Đổ ly'));
  await ngu(500);
  await p.fill('#ct-gc', '5000'); await p.click('#cai-tien');
  kiem('lưu tiền giao ca, giữ trường khác', await cho(async () => { const f = await doc('finance_gieogieo', 'current'); return f.handoverToleranceAmount === 5000 && f.cashToleranceAmount === 10000 && f.initialInvestment === 9; }), await doc('finance_gieogieo', 'current'));
  await ngu(500); await p.fill('#ct-gc', ''); await p.click('#cai-tien');
  kiem('để trống = chưa khai, không phải 0', await cho(async () => (await doc('finance_gieogieo', 'current')).handoverToleranceAmount === null));

  // ── tự động ──
  // Review lần 6 · 07: quản lý thấy việc cân nhóm còn chờ, việc quá hạn đứng đầu.
  await p.evaluate(async () => {
    const t = NoiQL.st.collection('duty_digests_gieogieo').doc('_engine2').collection('tasks'), nay = dkey(vnDate()), qua = dkey(new Date(vnDate().getTime() - 2 * 86400000));
    await t.doc('n1').set({ kind: 'mixup_group_weigh', pending: true, status: 'queued', itemName: 'Nhóm «Cốt»', assigneeName: 'Chi', businessDate: nay, createdAt: new Date().toISOString() });
    await t.doc('n2').set({ kind: 'mixup_group_weigh', pending: true, status: 'queued', itemName: 'Nhóm «Sữa» <b>x</b>', assigneeName: 'Minh', businessDate: qua, createdAt: new Date().toISOString() });
  });
  await p.evaluate(() => { caiTab = 'td'; ve(); }); await ngu(500);
  const theCN = await p.evaluate(() => (document.querySelector('#cai-can-nhom') || {}).innerText || '');
  kiem('tự động: quản lý thấy việc cân nhóm chờ, quá hạn đứng đầu, chữ được escape', /1 việc quá hạn[\s\S]*«Sữa» <b>x<\/b>[\s\S]*Quá hạn[\s\S]*«Cốt»[\s\S]*Đang chờ/.test(theCN), theCN);

  await chon('#td-bat', 'on'); await chon('#td-che', 'active'); await p.click('#cai-td'); await ngu(400);
  kiem('chạy thật mà chưa xác nhận máy thì chặn', !(await doc('duty_digests_gieogieo', '_automation_config')));
  await p.evaluate(() => document.querySelector('.gat[aria-label="Máy quầy đã cập nhật cho công việc tự động"]').click());
  await p.click('#cai-td'); await ngu(400);
  kiem('chưa chọn người phụ trách thì chặn', !(await doc('duty_digests_gieogieo', '_automation_config')));
  await chon('#td-vh', 'e1'); await chon('#td-kho', 'e2'); await p.click('#cai-td');
  kiem('lưu cấu hình tự động', await cho(async () => { const c = await doc('duty_digests_gieogieo', '_automation_config'), g = await doc('duty_digests_gieogieo', '_automation'); return c && c.enabled && c.mode === 'active' && c.owners.stock.name === 'Hà' && g.ready === false && g.enabled; }), await doc('duty_digests_gieogieo', '_automation_config'));
  await ngu(500); await chon('#e2-bat', 'on'); await p.click('#cai-e2');
  kiem('bật cân lệch ở chế độ thử', await cho(async () => { const c = await doc('duty_digests_gieogieo', '_engine2'); return c && c.enabled && c.mode === 'shadow' && c.protocolVersion === 1 && c.settingsRevision === 1; }), await doc('duty_digests_gieogieo', '_engine2'));

  // ── nhật ký ──
  await p.evaluate(() => { caiTab = 'nk'; ve(); });
  await cho(async () => (await chu()).includes('bill'));
  t = await chu();
  kiem('nhật ký đọc thật', t.includes('Sửa · bill') && t.includes('store') && !t.includes('PN-0003'), t.slice(0, 400));
  await p.fill('#nk-tim', '71'); await ngu(200);
  t = await p.evaluate(() => $('nk-ds').innerText);
  kiem('lọc theo mã', t.includes('71') && !t.includes('shift_checklist'), t);

  // ── sổ quầy: mở két, in lại ──
  await p.evaluate(async () => {
    const st = NoiQL.st, nay = dkey(vnDate()), ghi = (t, d) => st.collection(t).add(d);
    await ghi('cash_drawer_logs_gieogieo', { businessDate: nay, createdAt: nay + 'T01:15:00.000Z', employeeName: 'Lan <i>Thử</i>', reason: 'Đổi tiền lẻ', note: '' });
    await ghi('cash_drawer_logs_gieogieo', { businessDate: nay, createdAt: nay + 'T02:40:00.000Z', employeeName: 'Hà', reason: 'Khác', note: 'trả tiền đá' });
    await ghi('cash_drawer_logs_gieogieo', { businessDate: '2026-01-02', createdAt: '2026-01-02T02:40:00.000Z', employeeName: 'Ngày cũ', reason: 'Kiểm đếm két' });
    for (const s of [2, 5, 9]) await ghi('label_reprints_gieogieo', { businessDate: nay, billCode: '#07-X', kind: 'tem', scope: 'unit', detail: 'Trà sữa 1/2', minutesSinceBill: s, staffOnShift: ['Lan'], at: nay + 'T03:0' + s + ':00.000Z' });
  });
  await p.evaluate(() => { caiTab = 'ch'; ve(); caiTab = 'nk'; ve(); });
  await cho(async () => !!(await p.evaluate(() => $('sq-ds') && $('sq-ds').innerText.includes('Hà'))));
  t = await p.evaluate(() => $('so-quay').innerText);
  kiem('mở két: người, lý do, ghi chú, giờ Việt Nam, mới nhất trước', /2 lượt/.test(t) && /Hà[\s\S]*Khác · trả tiền đá[\s\S]*09:40[\s\S]*Lan <i>Thử<\/i>[\s\S]*08:15/.test(t) && !t.includes('Ngày cũ'), t);
  await p.fill('#sq-tim', 'tiền đá'); await ngu(200);
  kiem('lọc theo lý do', await p.evaluate(() => { const x = $('sq-ds').innerText; return x.includes('Hà') && !x.includes('Lan'); }), null);
  await p.evaluate(() => caiSqLoai('in'));
  await cho(async () => !!(await p.evaluate(() => $('sq-ds') && $('sq-ds').innerText.includes('#07-X'))));
  t = await p.evaluate(() => $('so-quay').innerText);
  kiem('in lại: từng lượt kèm sau bao lâu, ai trong ca; bill in 3 lần được nêu', /3 lượt/.test(t) && /#07-X \(3\)/.test(t) && /Tem một ly · #07-X/.test(t) && /sau 9 phút · Lan/.test(t), t);
  await p.screenshot({ path: process.env.ANH2 || '/tmp/ql_cai2.png' });
  await p.evaluate(() => $('so-quay').scrollIntoView()); await ngu(300);
  await p.screenshot({ path: (process.env.ANH2 || '/tmp/ql_cai2.png').replace('.png', '_sq.png') });
  await p.evaluate(() => caiSqNgay('2026-01-02'));
  kiem('đổi ngày: đọc đúng ngày đã chọn', await cho(async () => !!(await p.evaluate(() => $('so-quay') && /Không có lượt in lại nào/.test($('so-quay').innerText)))), await p.evaluate(() => $('so-quay').innerText));

  // ── xuất dữ liệu: file dựng bằng mã app đang chạy, có đủ dòng bán của lõi mới ──
  const nayK = await p.evaluate(() => dkey(vnDate())), [yy, mm, dd] = nayK.split('-');
  await p.evaluate(async ([yy, mm, dd, nayK]) => {
    // Một bản ghi = đơn + phần trừ kho của lõi bán mới (cùng nút orders_gieogieo).
    await db.ref(NoiQL.U.sale.pathOf(nayK, 'b71')).set({ gui: true, luc: Date.now(), tong: 30000, ngay: nayK, truKho: { nl: { milk: { u1: 120 } } },
      billCode: '71', total: 30000, method: 'cash', createdAt: new Date().toISOString(), time: '09:00', date: `${dd}/${mm}/${yy}`, itemsArray: [{ name: 'Trà sữa', size: 'M', qty: 2, price: 15000, toppings: [] }] });
  }, [yy, mm, dd, nayK]);
  const xuat = async mode => {
    await p.click(`[data-xuat="${mode}"]`);
    await p.waitForSelector('#xuat-tom', { timeout: 30000 });
    const [dl] = await Promise.all([p.waitForEvent('download'), p.evaluate(() => caiXuatTai())]);
    return { ten: dl.suggestedFilename(), f: JSON.parse(fs.readFileSync(await dl.path(), 'utf8')), tom: await p.evaluate(() => $('xuat-tom').innerText) };
  };
  await ngu(15500); // engine3 nhớ sổ bán của một ngày 15 giây
  const g = await xuat('gon');
  kiem('bản gọn: đúng tên file, đúng khoảng ngày', /^gieo-.*gon-.*\.json$/.test(g.ten) && g.f._khoang.denNgay === nayK && g.f._khoang.soNgay === 14, [g.ten, g.f._khoang]);
  kiem('bản gọn: có bill và ly bán ra', g.tom.startsWith('1 bill · 2 ly'), g.tom);
  kiem('bản gọn: trừ kho của lõi bán mới có trong tổng theo ngày', JSON.stringify(g.f.tomTat.khoTheoNgay[nayK] || {}).includes('120'), g.f.tomTat.khoTheoNgay);
  kiem('bản gọn: không phần nào đọc lỗi', g.f._loiKhiDoc.length === 0, g.f._loiKhiDoc);
  const d = await xuat('full');
  kiem('bản đầy đủ: có từng bill và dòng trừ kho', d.f.duLieuTheoNgay.orders[nayK].length === 1 && d.f.duLieuTheoNgay.stock_transactions_gieogieo.some(r => r.itemId === 'milk' && r.qty === -120), Object.keys(d.f.duLieuTheoNgay));
  const k = await xuat('kho');
  kiem('bằng chứng kho: đúng điểm, kèm dòng bán', k.f.manifest.store === 'gg01' && k.f.dong_ban.nl.some(r => r.qty === -120) && k.f.manifest.errors.length === 0, [k.f.manifest.errors, k.tom]);
  if (process.env.ANH3) await p.screenshot({ path: process.env.ANH3 });
  await p.fill('#xuat-tu', '2025-01-01');
  await p.click('[data-xuat="gon"]'); await ngu(300);
  kiem('khoảng quá dài thì không xuất', await p.evaluate(() => !document.getElementById('xuat-tom')));

  console.log(`\n${dat} đạt, ${loi} hỏng`);
  await br.close(); web.close();
  process.exit(loi ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
