// Đếm ly trên Firebase giả lập: đầu ca → bán → nhập / báo hỏng → giao két (đếm lại khi lệch) → đóng ngày, rồi xem ở Quản lý.
// Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../noi_kho/e2e_noi_ly.js"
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

const VN = d => new Date((d || Date.now()) + 7 * 3600000);
const HOM_NAY = VN().toISOString().slice(0, 10), HOM_QUA = VN(Date.now() - 86400000).toISOString().slice(0, 10);
const ly = (name, ton) => ({ name, unit: 'cái', trackingMode: 'none', demLy: true, stockManaged: true, active: true, currentStock: ton, costPerUnit: 500, shiftCountTiming: 'both',
  countUnitName: 'cây', packagingUnits: [{ name: 'cây', baseQty: 50 }] });

const DU_LIEU = () => ({
  employees_gieogieo: {
    e1: { fullName: 'Lan Thử', pin: '1111', active: true, payType: 'hourly', hourlyRate: 25000 },
    e2: { fullName: 'Minh Thử', pin: '2222', active: true, payType: 'hourly', hourlyRate: 22000 }
  },
  inventory_items_gieogieo: {
    lym: ly('Ly M', 237), lyl: ly('Ly L', 112),
    ong: { name: 'Ống hút', unit: 'cái', trackingMode: 'none', stockManaged: true, active: true, currentStock: 800, costPerUnit: 1, packagingUnits: [], shiftCountTiming: 'both' }
  },
  recipes_gieogieo: { 'togo:ts': { sizes: { M: [{ itemId: 'lym', qty: 1 }], L: [{ itemId: 'lyl', qty: 1 }] } } },
  finance_gieogieo: { current: { cashToleranceAmount: 1000 } },
  shift_checklists_gieogieo: { c1: { phase: 'open', label: 'Lau quầy', blocking: false, order: 1, active: true } },
  daily_closings_gieogieo: { [HOM_QUA]: { businessDate: HOM_QUA, status: 'closed', retainedAmount: 1000000 } },
  shift_inventory_counts_gieogieo: { ['ly_' + HOM_QUA + '_dong']: { businessDate: HOM_QUA, phase: 'ly', luot: 'dong', daChinh: true, staff: 'Lan Thử', staffEmployeeId: 'e1',
    countedAt: new Date(Date.now() - 40000000).toISOString(), lines: [{ itemId: 'lym', itemName: 'Ly M', countedQty: 237 }, { itemId: 'lyl', itemName: 'Ly L', countedQty: 112 }] } }
});

(async () => {
  await new Promise(r => web.listen(0, '127.0.0.1', r));
  const GOC = 'http://127.0.0.1:' + web.address().port + '/Posgieo%202.0/chay_thu/';
  const CO = '?kho=emu&rt=' + RT + '&fs=' + FS;
  await rest('PUT', '.settings/rules', fs.readFileSync(path.join(ROOT, 'tools/loi_ghi/rules_thu.json'), 'utf8'));
  await rest('DELETE', 'orders_gieogieo'); await rest('DELETE', 'active_units_gieogieo'); await rest('DELETE', 'rev_marks_gieogieo');
  await fetch(`http://127.0.0.1:${FS}/emulator/v1/projects/demo-gieo/databases/(default)/documents`, { method: 'DELETE' });
  await rest('PUT', 'menu_togo_gieogieo', { ts: { name: 'Trà sữa Gieo', priceM: 30000, priceL: 35000, type: 'Trà sữa' } });
  await rest('DELETE', 'toppings_gieogieo'); await rest('DELETE', 'togoSettings_gieogieo'); await rest('DELETE', 'menu_gieogieo');

  const br = await chromium.launch();
  const mang = async () => {
    const c = await br.newContext({ viewport: { width: 420, height: 860 }, deviceScaleFactor: process.env.ANH_DIR ? 2 : 1 });
    await c.route('**/*', route => {
      const u = route.request().url();
      if (u.startsWith('https://www.gstatic.com/firebasejs/')) return route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(SDK, u.split('/').pop())) });
      if (u.startsWith('http://127.0.0.1') || u.startsWith('ws://127.0.0.1') || u.startsWith('data:') || u.startsWith('about:')) return route.continue();
      return route.abort();
    });
    return c;
  };
  const c = await mang();
  await c.addInitScript(() => { if (!localStorage.getItem('gieo_store_v1')) localStorage.setItem('gieo_store_v1', JSON.stringify({ storeId: 'gg01', code: 'GG0001', name: 'Gieo Gieo 01' })); });
  const p = await c.newPage();
  p.on('pageerror', e => { console.log('pageerror', e.message); loi++; });
  p.on('console', m => { if (/^TOAST/.test(m.text()) || m.type() === 'error') console.log(m.text().slice(0, 300)); });
  const URL_ = GOC + 'thu_posgieo_moi_' + (process.env.VO || 'v35') + '.html' + CO;
  await p.goto(URL_);
  await p.waitForFunction(() => window.NoiKho);
  await p.evaluate(() => NoiKho.sanSang.then(() => true));
  await p.evaluate(async du => { for (const [c, docs] of Object.entries(du)) for (const [id, d] of Object.entries(docs)) await NoiKho.st.collection(c).doc(id).set(d); }, DU_LIEU());
  await p.goto(URL_);
  await p.waitForFunction(() => window.NoiKho && NoiKho.caSanSang && NoiKho.menuSanSang, null, { timeout: 30000 });
  await p.evaluate(() => { const g = window.toast; window.toast = m => { console.log('TOAST ' + m); g(m); }; typeof dongChao === 'function' && dongChao(); const d = $('m-dn'); d && d.classList.add('an'); });

  const doc = (c, id) => p.evaluate(async ([c, id]) => (await NoiKho.st.collection(c).doc(id).get()).data() || null, [c, id]);
  const tat = c => p.evaluate(async c => (await NoiKho.st.collection(c).get()).docs.map(d => ({ id: d.id, ...d.data() })), c);
  const ton = async id => (await doc('inventory_items_gieogieo', id)).currentStock;
  const cho = async (f, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await ngu(150); } return false; };
  const chu = () => p.evaluate(() => $('ca-cuon').innerText);
  const toiMan = async (re, ms) => cho(async () => re.test(await chu()), ms);
  const pin = async v => { await p.waitForFunction(() => !$('o-pin').classList.contains('an'), null, { timeout: 8000 }); await p.evaluate(v => { $('pin-nhap').value = v; xacPin(); }, v); await ngu(250); };
  const bam = sel => p.evaluate(s => { const n = document.querySelector(s); if (!n) throw new Error('không thấy ' + s); n.click(); }, sel);
  const nutChu = t => p.evaluate(t => { const n = [...document.querySelectorAll('#m-ca button')].find(b => b.textContent.trim().startsWith(t)); if (!n) throw new Error('không thấy nút ' + t); n.click(); }, t);
  const go = (sel, v) => p.evaluate(([s, v]) => { const i = document.querySelector(s); if (!i) throw new Error('không thấy ô ' + s); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, [sel, v]);
  const demTien = obj => p.evaluate(o => { for (const [d, n] of Object.entries(o)) { $('ms-' + d).value = n; $('ms-' + d).dispatchEvent(new Event('input', { bubbles: true })); } }, obj);
  const chup = async (trang, ten) => { if (!process.env.ANH_DIR) return; await trang.evaluate(() => { const t = $('toast'); t && t.classList.add('an'); }); await ngu(600); await trang.screenshot({ path: process.env.ANH_DIR + '/' + ten + '.png' }); };
  // Ô đếm theo tên món đang hiện: [cây, lẻ].
  const demLy = so => p.evaluate(so => { for (const the of document.querySelectorAll('#ca-cuon .ly-the')) {
    const ten = the.querySelector('.ly-ten').firstChild.textContent.trim(); if (!so[ten]) continue;
    [...the.querySelectorAll('input')].forEach((o, i) => { o.value = so[ten][i]; o.dispatchEvent(new Event('input', { bubbles: true })); }); } }, so);
  const soThe = () => p.evaluate(() => document.querySelectorAll('#ca-cuon .ly-the').length);

  // ── Mở ca → đếm ly đầu ca ──
  await p.evaluate(() => moCa()); await toiMan(/Chấm công/);
  await go('#cin-pin', '1111'); await nutChu('Check-in'); await cho(async () => (await tat('employee_shifts_gieogieo')).length === 1);
  await ngu(400); await go('#cin-pin', '2222'); await nutChu('Check-in'); await cho(async () => (await tat('employee_shifts_gieogieo')).length === 2);
  await ngu(400); await nutChu('Bắt đầu ca');
  await demTien({ 500000: 2 }); await p.evaluate(() => moCaXong()); await pin('1111');
  kiem('mở ca xong: vào màn đếm ly trước kiểm kê', await toiMan(/Đếm ly · Đầu ca/), await chu());
  const t0 = await chu();
  kiem('đếm mù: không lộ số sổ, ô để trống', !/237|112/.test(t0) && await p.evaluate(() => [...document.querySelectorAll('#ca-cuon input')].every(o => o.value === '')), t0);
  await chup(p, 'ly_dau_ca');
  await bam('#ly-ok'); await ngu(300);
  kiem('còn ô trống thì chưa nhận', !(await doc('shift_inventory_counts_gieogieo', 'ly_' + HOM_NAY + '_mo')) && await p.evaluate(() => $('o-pin').classList.contains('an')));
  await demLy({ 'Ly M': [4, 37], 'Ly L': [2, 12] });
  await bam('#ly-ok'); await pin('1111');
  await cho(async () => (await doc('shift_inventory_counts_gieogieo', 'ly_' + HOM_NAY + '_mo'))?.daChinh === true);
  const mo = await doc('shift_inventory_counts_gieogieo', 'ly_' + HOM_NAY + '_mo');
  kiem('đếm đầu ca khớp: lưu phiếu, tồn giữ nguyên', mo.lines.length === 2 && mo.lines.every(l => l.lech === 0 && l.lanDem === 1) && mo.staffEmployeeId === 'e1' && await ton('lym') === 237 && await ton('lyl') === 112, mo);
  kiem('kiểm kê đầu ca chỉ còn món khác, không đếm ly lần hai', await toiMan(/Kiểm kê đầu ca[\s\S]*Ống hút/) && !/Ly [ML]/.test(await chu()), await chu());
  await go('#ca-cuon input[data-k="0"]', '800'); await bam('#dem-ok'); await pin('1111');
  await toiMan(/Việc đầu ca/); await cho(() => p.evaluate(() => duocBan() === true)); await p.evaluate(() => dongLop('o-chan'));

  // ── Bán 2 M + 1 L, nhập 10 cây M, hỏng 1 ly M ──
  await p.evaluate(async () => { dongLop('o-chan'); monDangChon = monOf('ts'); themMon('M'); themMon('M'); themMon('L'); await xongDon('Tiền mặt', 0); });
  kiem('bán thì ly tự trừ', await cho(async () => await ton('lym') === 235 && await ton('lyl') === 111), [await ton('lym'), await ton('lyl')]);
  await p.evaluate(async () => {
    await NoiKho.soKho({ itemId: 'lym', type: 'RECEIVING', qty: 500, note: 'thử nhập', staff: 'Lan Thử', });
    await NoiKho.soKho({ itemId: 'lym', type: 'WASTE', qty: -1, note: 'thử vỡ', staff: 'Lan Thử' });
  });
  await cho(async () => await ton('lym') === 734);

  // ── Giao két Lan → Minh: người nhận đếm ly rồi két mới chuyển ──
  await p.evaluate(() => moCa()); await toiMan(/Giao két/);
  await p.evaluate(() => { caGiao(); }); await nutChu('Bắt đầu đếm');
  const ket = { 500000: 2, 50000: 1, 20000: 2, 5000: 1 };                       // 1.000.000 + 95.000
  await demTien(ket); await p.evaluate(() => caKy()); await pin('1111');
  await demTien(ket); await p.evaluate(() => caKy()); await pin('2222');
  kiem('giao két: hiện màn đếm ly cho người nhận, két chưa chuyển', await toiMan(/Đếm ly · Giao két[\s\S]*Minh Thử/) && !(await doc('shift_segments_gieogieo', HOM_NAY + '_2')), await chu());
  await demLy({ 'Ly M': [14, 34], 'Ly L': [2, 7] });                             // L thiếu 4
  await bam('#ly-ok');
  kiem('lệch quá 2: đếm lại riêng size lệch, ô trống lại', await toiMan(/Đếm lại/) && await soThe() === 1 && /Ly L/.test(await chu()) && !/111/.test(await chu()), await chu());
  await chup(p, 'ly_dem_lai');
  // [Review 7 · F] đếm ly lưu được nhưng ghi giao két hỏng.
  await p.evaluate(() => { const goc = NoiKho.st.runTransaction.bind(NoiKho.st); window.__hong = true;
    NoiKho.st.runTransaction = fn => goc(tx => fn({ get: r => tx.get(r), update: (...a) => tx.update(...a), delete: (...a) => tx.delete(...a),
      set: (ref, ...a) => { if (window.__hong && ref.path.startsWith('shift_segments')) throw new Error('thử mất mạng'); return tx.set(ref, ...a); } })); });
  await demLy({ 'Ly L': [2, 7] }); await bam('#ly-ok'); await ngu(4000);
  const lyGiao = async () => (await tat('shift_inventory_counts_gieogieo')).filter(x => x.phase === 'ly' && x.luot === 'giao');
  kiem('ghi giao két hỏng: phiếu ly ở «chờ giao», két chưa chuyển', !(await doc('shift_segments_gieogieo', HOM_NAY + '_2')) && (await lyGiao())[0]?.trangThai === 'cho_giao', await lyGiao());
  await p.evaluate(() => { window.__hong = false; delete giao.ma; caChuyen(); });            // làm lại lượt giao
  await cho(async () => !!(await doc('shift_segments_gieogieo', HOM_NAY + '_2')), 15000);
  kiem('làm lại: tiếp đúng phiếu đã đếm, đổi thành «đã giao», không đếm lại', (await lyGiao()).length === 1 && (await lyGiao())[0].trangThai === 'da_giao' && !!(await lyGiao())[0].giaoLuc, await lyGiao());
  const ds = (await tat('shift_inventory_counts_gieogieo')).filter(x => x.phase === 'ly' && x.luot === 'giao');
  const g = ds[0], M = g?.lines.find(l => l.itemId === 'lym'), L = g?.lines.find(l => l.itemId === 'lyl');
  kiem('phiếu giao két: đầu, nhập, bán, hỏng, đếm, lệch đúng', ds.length === 1 && M.dau === 237 && M.nhap === 500 && M.ban === 2 && M.hong === 1 && M.countedQty === 734 && M.lech === 0 && L.dau === 112 && L.ban === 1 && L.countedQty === 107 && L.lech === -4 && L.lanDem === 2, g);
  kiem('thiếu tính cho người vừa giao, người nhận đếm', g.chiuTrach === 'Lan Thử' && g.staff === 'Minh Thử' && g.nguoiCa.includes('Lan Thử'), g);
  kiem('tồn = số đếm, lệch ghi sổ điều chỉnh', await ton('lyl') === 107 && await ton('lym') === 734
    && (await tat('stock_transactions_gieogieo')).filter(t => t.type === 'ADJUSTMENT' && t.itemId === 'lyl' && t.qty === -4).length === 1, [await ton('lyl'), await ton('lym')]);
  const al = (await tat('alerts_gieogieo')).filter(a => a.type === 'cup_count_variance');
  kiem('lệch sau khi đếm lại: báo Quản lý', al.length === 1 && al[0].variance === -4 && al[0].itemId === 'lyl' && al[0].status === 'new', al);
  kiem('đếm xong két chuyển cho Minh', (await doc('shift_segments_gieogieo', HOM_NAY + '_2')).custodianId === 'e2');

  // Chỉnh tồn chạy lại (tắt máy giữa chừng) không trừ hai lần.
  await p.evaluate(async ([id, luot]) => { await NoiKho.st.collection('shift_inventory_counts_gieogieo').doc(id).set({ daChinh: false }, { merge: true }); await NoiLy.daDem(luot); }, [g.id, g.id.split('_').slice(2).join('_')]);
  kiem('chạy lại phần chỉnh tồn không trừ đúp', await ton('lyl') === 107 && (await doc('shift_inventory_counts_gieogieo', g.id)).daChinh === true, await ton('lyl'));

  // ── Đóng ngày: đếm ly ở bước kiểm kê cuối ca ──
  await p.evaluate(() => { moMan('m-ca'); kc(6); });
  kiem('bước kiểm kê cuối ca hỏi đếm ly trước', await toiMan(/Đếm ly · Đóng ngày/), await chu());
  await demLy({ 'Ly M': [14, 33], 'Ly L': [2, 7] });                             // M thiếu 1: trong ngưỡng, không đếm lại
  await bam('#ly-ok'); await pin('2222');
  await cho(async () => (await doc('shift_inventory_counts_gieogieo', 'ly_' + HOM_NAY + '_dong'))?.daChinh === true);
  const d = await doc('shift_inventory_counts_gieogieo', 'ly_' + HOM_NAY + '_dong');
  kiem('phiếu đóng ngày: lệch 1 không đếm lại, tính cho người giữ két', d.lines.find(l => l.itemId === 'lym').lech === -1 && d.lines.find(l => l.itemId === 'lym').lanDem === 1 && d.chiuTrach === 'Minh Thử' && await ton('lym') === 733, d);
  kiem('đếm xong đi tiếp kiểm kê cuối ca, không có ly', await toiMan(/Ống hút/) && !/Ly [ML]/.test(await chu()), await chu());

  // ── Quản lý ──
  const cq = await mang(), q = await cq.newPage();
  q.on('pageerror', e => { console.log('pageerror QL', e.message); loi++; });
  await q.goto(GOC + 'thu_quanlygieo_moi_v8.html' + CO);
  await q.waitForFunction(() => window.NoiQL);
  await q.evaluate(() => NoiQL.sanSang.then(() => true)); await ngu(500);
  await q.evaluate(async () => { await NoiQL.st.collection('stores_gieogieo').doc('gg01').set({ name: 'Gieo 01', active: true, catalogReady: true }); });
  await q.goto(GOC + 'thu_quanlygieo_moi_v8.html' + CO);
  await q.waitForFunction(() => window.NoiQL); await q.evaluate(() => NoiQL.sanSang.then(() => true)); await ngu(800);
  const nd = () => q.evaluate(() => $('noi').innerText);
  await q.evaluate(() => { moTrang('kho'); khoTab = 'ly'; ve(); }); await ngu(500);
  let t = await nd();
  kiem('Quản lý: thẻ Ly có lệch hôm nay và từng lượt', /Ly L · lệch hôm nay\s*−4/.test(t) && /Ly M · lệch hôm nay\s*−1/.test(t) && /Giao két · Lan Thử → Minh Thử/.test(t) && /Đóng ngày · Minh Thử/.test(t) && /Đầu ca · Lan Thử/.test(t), t);
  await chup(q, 'ly_quanly');
  await q.evaluate(() => { khoTab = 'xl'; ve(); }); await ngu(400);
  await q.evaluate(() => document.querySelectorAll('#noi .the-gap, #noi details').forEach(n => { n.open = true; }));
  const xl = await q.evaluate(() => $('noi').textContent);
  kiem('Quản lý: Cần xử lý có dòng lệch ly', /Lệch Ly L: -4/.test(xl), xl.slice(0, 500));
  await q.evaluate(async () => { const a = (await NoiQL.st.collection('alerts_gieogieo').where('type', '==', 'cup_count_variance').get()).docs[0]; await xlLyXem(a.id); });
  await ngu(500);
  kiem('bấm «Đã xem» thì hết dòng', !/Lệch Ly L: -4/.test(await q.evaluate(() => $('noi').textContent)));
  // Bật / tắt món đếm.
  await q.evaluate(() => { khoTab = 'ly'; ve(); }); await ngu(300);
  await q.evaluate(() => [...document.querySelectorAll('#noi .gat')].find(b => b.getAttribute('aria-label') === 'Đếm Ly L').click());
  kiem('tắt công tắc: món thôi được đếm', await cho(async () => (await doc('inventory_items_gieogieo', 'lyl')).demLy === false) && await cho(() => p.evaluate(() => NoiLy.ds().map(m => m.id).join() === 'lym')), await doc('inventory_items_gieogieo', 'lyl'));
  await q.evaluate(() => lyDoi('ong'));
  kiem('bật món khác: POS đếm thêm', await cho(() => p.evaluate(() => NoiLy.ds().some(m => m.id === 'ong'))));

  console.log(dat + ' đạt, ' + loi + ' hỏng');
  await br.close(); web.close();
  process.exit(loi ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
