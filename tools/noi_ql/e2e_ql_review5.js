// Các ca phía Quản lý của REVIEW_NOI_ENGINE3_V34_LAN_5 (02–06): vỏ Quản lý v7 trên Firebase giả lập.
// Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../noi_ql/e2e_ql_review5.js"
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

const vn = n => new Date(Date.now() + 7 * 3600000 - n * 86400000).toISOString().slice(0, 10);

(async () => {
  await new Promise(r => web.listen(0, '127.0.0.1', r));
  const URL_ = 'http://127.0.0.1:' + web.address().port + '/Posgieo%202.0/chay_thu/thu_quanlygieo_moi_v8.html?kho=emu&rt=' + RT + '&fs=' + FS;
  await rest('PUT', '.settings/rules', fs.readFileSync(path.join(ROOT, 'tools/loi_ghi/rules_thu.json'), 'utf8'));
  for (const n of ['orders_gieogieo', 'active_units_gieogieo']) await rest('DELETE', n);
  await fetch(`http://127.0.0.1:${FS}/emulator/v1/projects/demo-gieo/databases/(default)/documents`, { method: 'DELETE' });

  const br = await chromium.launch();
  const c = await br.newContext({ viewport: { width: 420, height: 860 } });
  await c.route('**/*', route => {
    const u = route.request().url();
    if (u.startsWith('https://www.gstatic.com/firebasejs/')) return route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(SDK, u.split('/').pop())) });
    if (u.startsWith('http://127.0.0.1') || u.startsWith('ws://127.0.0.1') || u.startsWith('data:') || u.startsWith('about:')) return route.continue();
    return route.abort();
  });
  const trang = async () => { const q = await c.newPage(); q.on('pageerror', e => { console.log('pageerror', e.message); loi++; }); return q; };
  const moTrangQl = async q => { await q.goto(URL_); await q.waitForFunction(() => window.NoiQL); await q.evaluate(() => NoiQL.sanSang.then(() => true)); await ngu(700); };
  const p = await trang(), p2 = await trang();
  await moTrangQl(p);
  const HOM = vn(0);
  await p.evaluate(async HOM => {
    const st = NoiQL.st, ghi = (t, id, d) => st.collection(t).doc(id).set(d), at = new Date().toISOString();
    await ghi('stores_gieogieo', 'gg01', { name: 'Gieo Nguyễn Trãi', active: true, catalogReady: true, code: 'GG0001' });
    const nl = (name, ton, them) => ({ name, unit: 'g', stockManaged: true, active: true, currentStock: ton, costPerUnit: 1, packagingUnits: [], trackingMode: 'unit', ...them });
    const tem = (id, itemId, base, them) => ghi('stock_containers_gieogieo', id, { itemId, itemName: itemId, code: id, status: 'sealed', trackingMode: 'unit', baseQty: base, unitBase: base, unit: 'g', receivedAt: at, ...them });
    await ghi('inventory_items_gieogieo', 'tea', nl('Trà', 3000, { countUnitName: 'gói', packagingUnits: [{ name: 'gói', baseQty: 1000 }] }));
    for (const id of ['T1', 'T2', 'T3']) await tem(id, 'tea', 1000, { receiveRefId: 'RECT' });
    await ghi('inventory_items_gieogieo', 'cacao', nl('Cacao', 1000, { trackingMode: 'batch' }));
    await tem('K1', 'cacao', 1000, { trackingMode: 'batch', receiveRefId: 'RECL' });
    await ghi('inventory_items_gieogieo', 'sugar', nl('Đường', 100, { trackingMode: 'none' }));
    const phieu = (id, itemId, name, so, them) => ghi('receiving_records_gieogieo', id, { createdAt: at, receivedBy: 'Lan', poId: 'PO_' + id, lines: [{ itemId, name, unit: 'g', qtyGoodBase: so, receiveUnitName: 'g', receiveUnitFactor: 1, ...them }] });
    await phieu('RECT', 'tea', 'Trà', 3000, { receiveUnitName: 'gói', receiveUnitFactor: 1000 }); await phieu('RECL', 'cacao', 'Cacao', 1000); await phieu('RECS', 'sugar', 'Đường', 100);
    for (const [id, itemId, so] of [['RECT', 'tea', 3000], ['RECL', 'cacao', 1000], ['RECS', 'sugar', 100]]) {
      await ghi('stock_transactions_gieogieo', 'tx_' + id, { itemId, type: 'RECEIVING', qty: so, referenceId: id, createdAt: at, businessDate: HOM });
      await ghi('purchase_orders_gieogieo', 'PO_' + id, { supplier: 'NCC', status: 'received', createdAt: at, lines: [{ itemId, unit: 'g', qtyExpectedBase: so, receivedGoodBase: so }] });
    }
    // Báo mất: mỗi món một kịch bản
    for (const [mon, tems] of [['mat', ['A', 'B']], ['don', ['C']], ['don2', ['E']]]) {
      await ghi('inventory_items_gieogieo', mon, nl(mon, tems.length * 50));
      for (const id of tems) { await tem(id, mon, 50, id === 'A' ? {} : { status: 'open', openedAt: at }); await ghi('stock_lost_reports_gieogieo', 'r' + id, { itemId: mon, containerId: id, code: id, status: 'pending_review', reportedBy: 'Lan', createdAt: at }); }
    }
    await ghi('stock_counts_gieogieo', 'KK', { createdAt: at, countedBy: 'Lan', status: 'pending_review', lostReportCodes: ['A', 'B'], items: [{ itemId: 'mat', itemName: 'mat', unit: 'g', countMode: 'unit' }] });
    await ghi('prep_ingredient_locks_gieogieo', 'mat', { batchId: 'me1' });
  }, HOM);
  for (const [mon, id] of [['mat', 'B'], ['don', 'C'], ['don2', 'E']]) await rest('PUT', `active_units_gieogieo/${mon}/${id}`, { code: id, unitBase: 50, capacity: 50, unit: 'g', openedAt: new Date().toISOString() });
  await rest('PUT', 'active_units_gieogieo/mat/__prepLock', { batchId: 'me1' });
  await moTrangQl(p); await moTrangQl(p2);

  const doc = (ten, id) => p.evaluate(async ([ten, id]) => { const s = await NoiQL.st.collection(ten).doc(id).get(); return s.exists ? s.data() : null; }, [ten, id]);
  const cho = async f => { for (let i = 0; i < 60; i++) { if (await f()) return true; await ngu(200); } return false; };
  const soLost = async id => { const s = await doc('stock_transactions_gieogieo', 'lost_' + id); return s ? s.qty : null; };
  const ton = async id => (await doc('inventory_items_gieogieo', id)).currentStock;
  const chay = (q, f, a) => q.evaluate(f, a);

  // ── 03 · duyệt kiểm kho đã đổi một phần thì không từ chối được ──
  await cho(() => p.evaluate(() => INVENTORY_ITEMS.length === 6));
  const l1 = await chay(p, () => approveStockCount('KK').then(() => 'ok', e => e.message));
  const sau1 = [(await doc('stock_containers_gieogieo', 'A')).status, (await doc('stock_containers_gieogieo', 'B')).status, await soLost('rA'), await ton('mat')];
  kiem('03 · tem A mất, tem B bị chặn vì đang cân mẻ', /chưa điều chỉnh/.test(l1) && String(sau1) === 'lost,open,-50,50', [l1, sau1]);
  const l2 = await chay(p, () => rejectStockCount('KK').then(() => 'ok', e => e.message));
  kiem('03 · đã trừ một phần thì không cho «Từ chối»', /duyệt dở/.test(l2) && (await doc('stock_counts_gieogieo', 'KK')).status === 'pending_review', l2);
  await chay(p, () => NoiQL.st.collection('prep_ingredient_locks_gieogieo').doc('mat').delete()); await rest('DELETE', 'active_units_gieogieo/mat/__prepLock');
  const l3 = await chay(p, () => approveStockCount('KK').then(() => 'ok', e => e.message));
  kiem('03 · chốt mẻ xong duyệt lại: chỉ xử lý thêm B, không trừ A lần nữa', l3 === 'ok' && await ton('mat') === 0 && await soLost('rA') === -50 && await soLost('rB') === -50 && (await doc('stock_counts_gieogieo', 'KK')).status === 'approved', [l3, await ton('mat')]);

  // ── 04 · duyệt và từ chối cùng một phiếu báo mất ──
  const tuChoi = q => q.evaluate(async () => { window.TB = []; const g = window.toast; window.toast = m => { TB.push(String(m)); g(m); }; });
  await tuChoi(p); await tuChoi(p2);
  const bam = async (q, id, duyet) => { await q.evaluate(([id, duyet]) => xlMat(id, duyet), [id, duyet]); await q.click('.nutr .nut:not(.trang)'); };
  for (const q of [p, p2]) await q.waitForFunction(() => window.xlMat && window.canXuLyThat);
  await ngu(900);
  // a) A duyệt, dừng ngay sau khi gỡ tem khỏi quầy; B từ chối đúng lúc đó
  await p.evaluate(() => { const P = Object.getPrototypeOf(NoiQL.db.ref('x')), g = P.remove; window.tha = null; window.daGo = false;
    P.remove = function (...a) { P.remove = g; return g.apply(this, a).then(async v => { window.daGo = true; await new Promise(r => { window.tha = r; }); return v; }); }; });
  await bam(p, 'rC', true);
  await p.waitForFunction(() => window.daGo);
  await bam(p2, 'rC', false); await ngu(1500);
  await p.evaluate(() => window.tha());
  const tbB = await p2.evaluate(() => TB.join(' | ')), chuB = await p2.evaluate(() => document.body.innerText);
  await cho(async () => (await doc('stock_containers_gieogieo', 'C')).status === 'lost'); await ngu(500);
  const rC = await doc('stock_lost_reports_gieogieo', 'rC');
  kiem('04 · đang duyệt dở: máy kia không từ chối được, phiếu và tem khớp nhau', rC.status === 'approved' && !/Đã từ chối/.test(tbB) && /đang được duyệt|xử lý ở máy khác/.test(chuB) && await ton('don') === 0, [rC.status, tbB, chuB.slice(-200)]);
  // b) từ chối trước, duyệt sau
  await p2.evaluate(() => { TB.length = 0; dong(); }); await p.evaluate(() => { TB.length = 0; dong(); });
  await p.evaluate(() => xlMat('rE', true));            // A mở hộp xác nhận trước
  await bam(p2, 'rE', false);
  await cho(async () => (await doc('stock_lost_reports_gieogieo', 'rE')).status === 'rejected');
  await p.click('.nutr .nut:not(.trang)'); await ngu(1500);
  const chuA = await p.evaluate(() => document.body.innerText), tbA = await p.evaluate(() => TB.join(' | '));
  kiem('04 · từ chối xong rồi máy kia bấm Duyệt: tem giữ nguyên 50, chỉ máy từ chối báo thành công',
    (await doc('stock_containers_gieogieo', 'E')).status === 'open' && (await rest('GET', 'active_units_gieogieo/don2/E')).unitBase === 50 && !/Đã duyệt/.test(tbA) && /xử lý ở máy khác/.test(chuA), [tbA, chuA.slice(-200)]);
  await p2.close(); await p.evaluate(() => dong());

  // ── 02 · quầy mở tem sau khi màn sửa phiếu đã mở ──
  const moPo = async () => { await p.evaluate(() => moTrang('po')); await p.waitForFunction(() => window.suaPhieu && NoiQL.du.phieu && NoiQL.du.phieu.length === 3 && INVENTORY_ITEMS.length === 6); };
  const moSua = id => p.evaluate(id => suaPhieu(id), id);
  const nhap = so => p.evaluate(so => { FIXREC_WIZ.soDung = so; FIXREC_WIZ.lyDo = 'gõ nhầm'; }, so);
  const apDung = () => p.evaluate(() => fixRecWizApply());
  const moTem = id => p.evaluate(async id => NoiQL.st.collection('stock_containers_gieogieo').doc(id).update({ status: 'open', openedAt: new Date().toISOString() }), id);
  const tom = async (rec, mon) => { const r = await doc('receiving_records_gieogieo', rec), t = await doc('stock_transactions_gieogieo', 'tx_' + rec), po = await doc('purchase_orders_gieogieo', 'PO_' + rec);
    return { ton: await ton(mon), so: t.qty, phieu: r.lines[0].qtyGoodBase, po: po.lines[0].receivedGoodBase, choRT: !!r.choRT }; };
  await moPo();
  await moSua('RECT'); await nhap('0'); await moTem('T3'); await moTem('T1'); await moTem('T2'); await apDung(); await ngu(600);
  let x = await tom('RECT', 'tea');
  const t3 = []; for (const id of ['T1', 'T2', 'T3']) t3.push((await doc('stock_containers_gieogieo', id)).status);
  let chu = await p.evaluate(() => document.body.innerText);
  kiem('02 · tem vừa mở ở quầy: không ghi gì, báo mở lại', x.ton === 3000 && x.so === 3000 && x.phieu === 3000 && x.po === 3000 && t3.every(s => s === 'open') && /Mở lại phiếu/.test(chu), [x, t3, chu.slice(-200)]);
  await p.click('#sp-lai'); await ngu(600);
  kiem('02 · «Mở lại phiếu»: đọc lại tem mới', await p.evaluate(() => FIXREC_WIZ && FIXREC_WIZ.tem.every(t => t.status === 'open')), null);
  await p.evaluate(() => closeFixRecWizard());
  await moSua('RECL'); await nhap('800'); await moTem('K1');
  await rest('PUT', 'active_units_gieogieo/cacao/K1', { code: 'K1', unitBase: 1000, capacity: 1000, unit: 'g', openedAt: new Date().toISOString() });
  await apDung(); await ngu(600); x = await tom('RECL', 'cacao');
  kiem('02 · lô vừa mở ở quầy: không ghi gì', x.ton === 1000 && x.so === 1000 && x.phieu === 1000 && x.po === 1000 && (await rest('GET', 'active_units_gieogieo/cacao/K1')).unitBase === 1000, x);
  await p.evaluate(() => closeFixRecWizard());

  // ── 05 · đóng hẳn app ngay chỗ hỏng rồi mở lại ──
  await moSua('RECS'); await nhap('80');
  await p.evaluate(() => { const l = UnitEngine.lifecycle, g = l.fixReceipt; l.fixReceipt = async (...a) => { await g(...a); await new Promise(() => {}); }; });
  apDung().catch(() => {}); await cho(async () => (await doc('receiving_records_gieogieo', 'RECS')).lines[0].qtyGoodBase === 80);
  await moTrangQl(p); await moPo();
  x = await tom('RECS', 'sugar');
  kiem('05 · tắt app ngay sau lệnh sửa: đơn đặt đã cùng là 80', x.ton === 80 && x.so === 80 && x.phieu === 80 && x.po === 80, x);
  await moSua('RECS'); await nhap('75'); await apDung(); await ngu(600); x = await tom('RECS', 'sugar');
  kiem('05 · mở lại sửa tiếp 75: cả bốn nơi 75', x.ton === 75 && x.so === 75 && x.phieu === 75 && x.po === 75, x);
  // lô đang mở: hỏng đúng bước trừ ở quầy rồi tắt app
  await p.evaluate(() => closeFixRecWizard());
  await cho(() => p.evaluate(() => INVENTORY_ITEMS.find(i => i.id === 'cacao') && NoiQL.du.phieu.length === 3));
  await moSua('RECL'); await nhap('800');
  await p.evaluate(() => { const P = Object.getPrototypeOf(NoiQL.db.ref('x')), g = P.transaction; P.transaction = function (...a) { if (String(this).includes('cacao/K1')) return new Promise(() => {}); return g.apply(this, a); }; });
  apDung().catch(() => {}); await cho(async () => (await doc('receiving_records_gieogieo', 'RECL')).lines[0].qtyGoodBase === 800);
  const giua = [(await rest('GET', 'active_units_gieogieo/cacao/K1')).unitBase, !!(await doc('receiving_records_gieogieo', 'RECL')).choRT];
  await moTrangQl(p); await moPo();
  await cho(async () => !(await doc('receiving_records_gieogieo', 'RECL')).choRT); await ngu(500);
  const lo = [(await rest('GET', 'active_units_gieogieo/cacao/K1')).unitBase, (await doc('stock_containers_gieogieo', 'K1')).unitBase, await ton('cacao'), (await doc('purchase_orders_gieogieo', 'PO_RECL')).lines[0].receivedGoodBase];
  kiem('05 · lô đang mở, tắt app giữa chừng: mở lại tự trừ nốt một lần', String(giua) === '1000,true' && lo.every(v => v === 800), [giua, lo]);

  // ── 06 · đọc bill lỗi không thành vòng đọc ──
  await moTrangQl(p);
  await p.evaluate(() => { const s = UnitEngine.sale; window.goc = s.rows; window.dem = 0; s.rows = () => { dem++; return Promise.reject(new Error('mất mạng')); }; });
  await p.evaluate(() => { moTrang('kho'); khoTab = 'tra'; traTab = 'so'; soLoai = 'nl'; ve(); });
  await ngu(1500);
  const d1 = await p.evaluate(() => dem);
  for (let i = 0; i < 12; i++) { await p.evaluate(() => ve(true)); await ngu(120); }
  const d2 = await p.evaluate(() => dem); chu = await p.evaluate(() => document.body.innerText);
  kiem('06 · 12 lượt vẽ lại không đọc thêm bill, có báo và nút «Tải lại»', d1 > 0 && d1 <= 28 && d2 === d1 && /Chưa đọc được lượng bán/.test(chu) && /Tải lại/.test(chu), [d1, d2]);
  await p.evaluate(() => { UnitEngine.sale.rows = async o => { dem++; return o.day === new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10) && o.kind !== 'prep' ? [{ businessDate: o.day, itemId: 'sugar', qty: 7 }] : []; }; });
  await p.click('text=Tải lại'); await ngu(1200); chu = await p.evaluate(() => document.body.innerText);
  kiem('06 · «Tải lại» đọc được thì hiện số bán', /-7 g/.test(chu) && !/Chưa đọc được lượng bán/.test(chu), chu.slice(0, 500));
  await p.evaluate(() => { UnitEngine.sale.rows = () => Promise.reject(new Error('mất mạng')); taiLaiBan(); }); await ngu(1200);
  chu = await p.evaluate(() => document.body.innerText);
  kiem('06 · đọc lại lỗi vẫn giữ số cũ', /-7 g/.test(chu) && /Chưa đọc được lượng bán/.test(chu), chu.slice(0, 500));

  console.log(dat + ' đạt, ' + loi + ' hỏng');
  await br.close(); web.close();
  process.exit(loi ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
