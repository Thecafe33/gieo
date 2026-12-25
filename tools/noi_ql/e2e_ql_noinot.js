// Vỏ Quản lý ▸ các phần nối sau cùng: BTP âm, lệch lô, đề xuất định mức, Engine 2, bao bì theo đơn / vật tư, gợi ý bán, Bill ↔ Tem — trên Firebase giả lập.
// Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../noi_ql/e2e_ql_noinot.js"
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
    const gio = h => new Date(Date.now() + h * 3600e3).toISOString(), hom = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
    await ghi('stores_gieogieo', 'gg01', { name: 'Gieo Nguyễn Trãi', active: true, catalogReady: true });
    const nl = (ten, unit, them) => ({ name: ten, unit, trackingMode: 'none', stockManaged: true, active: true, currentStock: 500, costPerUnit: 20, ...them });
    await ghi('inventory_items_gieogieo', 'tra', nl('Trà <ô long>', 'g', { costPerUnit: 400 }));
    await ghi('inventory_items_gieogieo', 'ly', nl('Ly M', 'cái', { isPackagingMaterial: true, costPerUnit: 500 }));
    await ghi('inventory_items_gieogieo', 'ong', nl('Ống hút', 'cái', { isPackagingMaterial: true, costPerUnit: 100 }));
    await ghi('inventory_items_gieogieo', 'tui1', nl('Túi đơn', 'cái', { isPackagingMaterial: true, costPerUnit: 350 }));
    await ghi('inventory_items_gieogieo', 'khay', nl('Khay 4', 'cái', { isPackagingMaterial: true, costPerUnit: 1200 }));
    await ghi('prep_items_gieogieo', 'cot', { name: 'Cốt trà', unit: 'ml', active: true, batchYield: 1000, batchInputs: [{ itemId: 'tra', qty: 100 }], costPerUnit: 40, currentStock: 0 });
    await ghi('prep_items_gieogieo', 'duong', { name: 'Đường nước', unit: 'ml', active: true, batchYield: 1000, batchInputs: [], costPerUnit: 10, currentStock: 500 });
    await ghi('prep_shortage_recons_gieogieo', 'S1', { businessDate: hom, prepId: 'cot', prepName: 'Cốt trà', unit: 'ml', sourceKind: 'prep', shortageQty: 450, newLotShortfall: 100, remainder: 350, costPerUnit: 40, status: 'substitution_pending',
      substitutions: [{ kind: 'item', id: 'tra', prepId: 'tra', prepName: 'Trà <ô long>', unit: 'g', expectedQty: 45, coversQty: 350, costPerUnit: 400 }] });
    await ghi('prep_shortage_recons_gieogieo', 'S2', { businessDate: hom, prepId: 'cot', prepName: 'Cốt trà', unit: 'ml', sourceKind: 'prep', shortageQty: 200, newLotShortfall: 0, remainder: 200, costPerUnit: 40, status: 'unexplained' });
    await ghi('prep_transactions_gieogieo', 'T1', { prepId: 'duong', businessDate: hom, type: 'ADJUSTMENT', qty: -500, fromPrepCount: true, createdAt: gio(-1) });
    await ghi('prep_batches_gieogieo', 'L9', { prepId: 'cot', prepName: 'Cốt trà', batchCode: 'CT-09', unit: 'ml', status: 'active', declaredYieldTotal: 1000, qtyInitial: 910, qtyRemaining: 500, yieldVariancePct: -9, totalInputCost: 40000,
      startedAt: gio(-3), finishedAt: gio(-2), expiresAt: gio(40) });
    await ghi('recipes_gieogieo', 'togo:ts', { sizes: { M: [{ itemId: 'tra', qty: 10 }], L: [{ itemId: 'tra', qty: 15 }] } });
    await ghi('recipe_suggestions_gieogieo', 'G1', { scope: 'recipe', targetKey: 'togo:ts', size: 'L', idx: 0, nhan: 'Trà sữa L', itemId: 'tra', tenNguyenLieu: 'Trà', donVi: 'g', giaTriGoc: 15, giaTriDeXuat: 16.5, soKy: 2, trangThai: 'de_xuat', taoLuc: gio(-5) });
    await ghi('duty_digests_gieogieo/_engine2/cases', 'E1', { itemName: 'Sữa đặc', unit: 'g', quantity: 40, amount: 2000, status: 'decided', explanation: 'Chênh giữa hai lần cân <liền nhau>', updatedAt: gio(-2), interval: { from: gio(-9), to: gio(-2) },
      allocations: [{ employeeName: 'Lan', qty: 40, value: 2000 }] });
  });
  await mo();

  const doc = async (ten, id) => p.evaluate(async ([ten, id]) => { const s = await NoiQL.st.collection(ten).doc(id).get({ source: 'server' }); return s.exists ? s.data() : null; }, [ten, id]);
  const tat = ten => p.evaluate(async ten => (await NoiQL.st.collection(ten).get({ source: 'server' })).docs.map(d => ({ id: d.id, ...d.data() })), ten);
  const cho = async f => { for (let i = 0; i < 60; i++) { if (await f()) return true; await ngu(200); } return false; };
  const chu = () => p.evaluate(() => $('noi').innerText);
  const pp = () => p.evaluate(() => $('pp-noi').innerText);
  const chon = (id, v) => p.evaluate(([id, v]) => { const s = $(id); if (![...s.options].some(o => o.value === v)) throw new Error('không có lựa chọn ' + v); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); }, [id, v]);
  const bamViec = (chua, nhan) => p.evaluate(([chua, nhan]) => { const d = [...document.querySelectorAll('#noi .dong')].find(x => x.textContent.includes(chua)); [...d.querySelectorAll('button')].find(b => b.textContent.trim() === nhan).click(); }, [chua, nhan]);
  const bam = nhan => p.evaluate(nhan => [...$('pp-noi').querySelectorAll('button')].find(b => b.textContent.trim() === nhan).click(), nhan);
  const moHet = () => p.evaluate(() => { ['het', 'am', 'lo', 'dm', 'e2'].forEach(n => moSan['v_' + n] = true); ve(); });
  const chup = async ten => { if (process.env.ANH_DIR) await ngu(600); if (process.env.ANH_DIR) await p.screenshot({ path: process.env.ANH_DIR + '/' + ten + '.png', fullPage: true }); };
  const veXl = async () => { await p.evaluate(() => { dong(); moTrang('kho'); khoTab = 'xl'; ve(); }); await ngu(300); await moHet(); };

  // ══ Cần xử lý ══
  await veXl();
  await cho(async () => (await chu()).includes('Engine 2'));
  await moHet();
  let t = await chu();
  kiem('bốn nhóm mới lấy từ dữ liệu thật', t.includes('Cốt trà âm 450 ml') && t.includes('báo bù bằng Trà <ô long> 45 g') && t.includes('Lô CT-09 Cốt trà lệch -9%') && t.includes('Trà sữa L: Trà 15 → 16,5 g') && t.includes('Engine 2: Sữa đặc 40 g'), t);
  await chup('can_xu_ly');

  await bamViec('âm 450 ml', 'Xác nhận bù'); await ngu(200); await bam('Xác nhận');
  kiem('xác nhận bù: ghi trạng thái và chênh giá vốn', await cho(async () => { const r = await doc('prep_shortage_recons_gieogieo', 'S1'); return r.status === 'substitution_confirmed' && r.cogsDelta === 45 * 400 - 350 * 40; }), await doc('prep_shortage_recons_gieogieo', 'S1'));

  await veXl();
  await bamViec('âm 200 ml', 'Xử lý tay'); await ngu(200);
  await chon('bu-loai', 'prep:duong'); await p.fill('#bu-so', '150'); await bam('Ghi nhận');
  kiem('bù tay bằng bán thành phẩm: phần hụt lúc đếm không còn là hao hụt', await cho(async () => (await doc('prep_shortage_recons_gieogieo', 'S2')).status === 'substitution_confirmed' && (await doc('prep_transactions_gieogieo', 'T1')).substitutionQty === 150), [await doc('prep_shortage_recons_gieogieo', 'S2'), await doc('prep_transactions_gieogieo', 'T1')]);

  await veXl();
  await p.evaluate(() => [...document.querySelectorAll('#noi button')].find(b => b.textContent.trim() === 'Loại được bù khi hết').click()); await ngu(200);
  await p.evaluate(() => [...$('pp-noi').querySelectorAll('.hang')].find(x => x.textContent.includes('Cốt trà')).querySelector('button').click()); await ngu(200);
  await chon('bu-them', 'item:tra'); await p.fill('#bu-he', '0.1'); await bam('Thêm');
  kiem('khai loại được bù', await cho(async () => { const d = await doc('prep_items_gieogieo', 'cot'); return d.substitutes && d.substitutes[0].id === 'tra' && d.substitutes[0].ratio === 0.1; }), await doc('prep_items_gieogieo', 'cot'));

  await veXl();
  await bamViec('Engine 2: Sữa đặc', 'Xem căn cứ'); await ngu(200);
  kiem('căn cứ Engine 2, chữ được escape', (await pp()).includes('hai lần cân <liền nhau>') && (await pp()).includes('Lan'), await pp());
  await veXl();
  await bamViec('Trà sữa L', 'Áp dụng'); await ngu(200); await bam('Áp dụng');
  kiem('áp dụng đề xuất: công thức đổi, nhớ giá trị cũ', await cho(async () => (await doc('recipes_gieogieo', 'togo:ts')).sizes.L[0].qty === 16.5 && (await doc('recipe_suggestions_gieogieo', 'G1')).giaTriTruocKhiApDung === 15), await doc('recipe_suggestions_gieogieo', 'G1'));
  await veXl();
  await bamViec('Lô CT-09', 'Mở lô');
  kiem('mở lô lệch từ việc', await cho(async () => (await pp()).includes('CT-09')), await pp());
  await p.evaluate(() => dong());

  // ══ Bao bì ══
  const veBb = async t => { await p.evaluate(t => { dong(); moTrang('mon'); monTab = 'bb'; bbTab = t; ve(); }, t); await ngu(300); };
  const nut = (trong, nhan) => p.evaluate(([trong, nhan]) => { const the = [...document.querySelectorAll('#noi .o, #noi .the, #noi .ds > *')].find(x => x.textContent.trim().startsWith(trong)); [...the.querySelectorAll('button')].find(b => b.textContent.trim() === nhan).click(); }, [trong, nhan]);
  const bamMan = nhan => p.evaluate(nhan => [...document.querySelectorAll('#noi button')].find(b => b.textContent.trim().replace(/^\+ /, '') === nhan).click(), nhan);
  const themDong = async (khoi, ma, sl) => {
    await p.evaluate(khoi => $('bb-' + khoi).querySelector('.tp-them').click(), khoi);
    await p.evaluate(([khoi, ma, sl]) => { const h = [...$('bb-' + khoi).querySelectorAll('.tp-dong')].pop(); const s = h.querySelector('select'); s.value = ma; s.dispatchEvent(new Event('change', { bubbles: true }));
      const i = [...$('bb-' + khoi).querySelectorAll('.tp-dong')].pop().querySelector('input'); i.value = sl; i.dispatchEvent(new Event('input', { bubbles: true })); }, [khoi, ma, String(sl)]);
  };
  await veBb('don');
  await p.evaluate(() => tuiSua(1)); await ngu(200);
  await themDong('chung', 'tui1', 1); await p.evaluate(() => tuiChep()); await bam('Lưu');
  kiem('khai túi đơn 1 ly, đá riêng chép từ đá chung', await cho(async () => { const d = await doc('packaging_bagging_table_gieogieo', 'current'); return d && d.rows['1'].chung[0].itemId === 'tui1' && d.rows['1'].rieng[0].qty === 1 && d.maxCups === 6; }), await doc('packaging_bagging_table_gieogieo', 'current'));
  await ngu(300);
  await p.evaluate(() => tuiSua(4)); await ngu(200);
  await themDong('chung', 'khay', 1); await bam('Lưu');
  await cho(async () => (await doc('packaging_bagging_table_gieogieo', 'current')).rows['4']);
  await veBb('don'); await chup('tui_theo_don');
  await p.evaluate(() => tuiThem());
  kiem('thêm dòng 7 ly', await cho(async () => (await doc('packaging_bagging_table_gieogieo', 'current')).maxCups === 7), await doc('packaging_bagging_table_gieogieo', 'current'));
  await ngu(400); await veBb('don'); await p.evaluate(() => tuiBot()); await ngu(200); await bam('Bỏ');
  kiem('bỏ dòng 7 ly, dòng khác giữ nguyên', await cho(async () => { const d = await doc('packaging_bagging_table_gieogieo', 'current'); return d.maxCups === 6 && !d.rows['7'] && !!d.rows['4']; }), await doc('packaging_bagging_table_gieogieo', 'current'));
  await ngu(300); await veBb('thu');
  t = await chu();
  kiem('bảng thử: 7 ly cắt thành 6 + 1, ra một túi đơn', /7 ly[\s\S]*cắt 6 \+ 1[\s\S]*Túi đơn ×1/.test(t), t);
  await chup('bang_so_ly');

  await veBb('vt'); await bamMan('Thêm quy tắc'); await ngu(200);
  await p.evaluate(() => luatNhom('onghut')); await chon('lu-nl', 'ong'); await chon('lu-dk', 'has_tp'); await bam('Lưu');
  kiem('thêm quy tắc theo vật tư đúng khuôn', await cho(async () => { const d = await tat('packaging_rules_gieogieo'); return d.length === 1 && d[0].group === 'onghut' && d[0].itemId === 'ong' && d[0].qty === 1 && d[0].condition === 'has_tp' && d[0].menuItemId === null && d[0].qtyMode === 'fixed' && d[0].size === 'ANY'; }), await tat('packaging_rules_gieogieo'));
  await ngu(400); await veBb('vt'); await p.evaluate(() => [...document.querySelectorAll('#noi button')].find(b => b.textContent.includes('Topping kích hoạt')).click()); await ngu(200);
  await p.evaluate(() => $('kh-btp').querySelector('[data-id="cot"]').click()); await bam('Lưu');
  kiem('lưu danh sách kích hoạt', await cho(async () => ((await doc('packaging_rules_config_gieogieo', 'current')) || {}).triggerPrepIds?.[0] === 'cot'), await doc('packaging_rules_config_gieogieo', 'current'));
  await ngu(400); await veBb('vt'); await chup('theo_vat_tu');
  t = await chu();
  kiem('danh sách quy tắc hiện đúng', t.includes('Ống hút') && t.includes('Có topping') && t.includes('1 mục tính là có topping'), t);
  const maLuat = (await tat('packaging_rules_gieogieo'))[0].id;
  await p.evaluate(id => luatSua(id), maLuat); await ngu(200); await bam('Xoá dòng'); await ngu(200); await bam('Xoá');
  kiem('xoá quy tắc', await cho(async () => (await tat('packaging_rules_gieogieo')).length === 0), await tat('packaging_rules_gieogieo'));
  await p.evaluate(() => dong());

  // ══ Gợi ý bán ══
  const NoiQL_ghi = (ten, id, d) => p.evaluate(async ([ten, id, d]) => { await NoiQL.st.collection(ten).doc(id).set(d); }, [ten, id, d]);
  const cfg = () => p.evaluate(async () => (await NoiQL.db.ref('sales_assist_config_gieogieo').get()).val() || {});
  const km = async () => { await p.evaluate(() => { dong(); moTrang('mon'); monTab = 'km'; ve(); }); await ngu(300); };
  await p.evaluate(async () => {
    const db = NoiQL.db, hom = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
    await db.ref('menu_togo_gieogieo/ts').set({ name: 'Trà <sữa>', type: 'Trà sữa', sizes: { M: { price: 25000 }, L: { price: 30000 } } });
    await db.ref('toppings_gieogieo/tc').set({ name: 'Trân châu', price: 5000 });
    await NoiQL.st.collection('sales_assist_logs_gieogieo').doc('o1').set({ businessDate: hom, totalBefore: 25000, totalFinal: 30000, staffOnShift: [{ name: 'Lan' }],
      suggestions: [{ kind: 'topping', action: 'accepted', applied: true, meta: { toppingNames: ['Trân châu'] } }] });
  });
  // Bill ghi bằng quyền chủ máy giả lập: luật quầy đòi đủ khuôn bill, ở đây chỉ cần dòng món.
  const ngayVn = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10).replace(/-/g, '/');
  await rest('PUT', 'orders_gieogieo/' + ngayVn + '/b1', { itemsArray: [{ itemId: 'ts', name: 'Trà sữa', qty: 2, toppings: [{ id: 'tc', name: 'Trân châu' }] }] });
  await rest('PUT', 'orders_gieogieo/' + ngayVn + '/b2', { trangThai: 'huy', itemsArray: [{ itemId: 'ts', qty: 9 }] });
  await ngu(500); await km();
  t = await chu();
  kiem('không còn dòng «Chưa nối»', !t.includes('Chưa nối') && t.includes('Luật mời thêm') && t.includes('Cặp món – topping'), t);

  await p.evaluate(() => troLuatSua('')); await ngu(200);
  await p.fill('#lm-ten', 'Mang về'); await p.fill('#lm-cau', 'Đơn đang có {qty} ly, mời khách mang về <thêm>'); await p.fill('#lm-ly', '2'); await bam('Lưu');
  kiem('thêm luật mời đúng khuôn', await cho(async () => { const r = (await cfg()).upsell?.rules?.[0]; return r && r.kind === 'custom' && r.enabled === true && r.when.minQty === 2 && /^ups_/.test(r.id); }), await cfg());
  await ngu(300);
  kiem('danh sách luật escape chữ', (await pp()).includes('mang về <thêm>'), await pp());
  await chup('luat_moi_them');

  await p.evaluate(() => troCapSua('ts')); await ngu(200);
  await p.evaluate(() => $('cap-tp').querySelector('[data-id="tc"]').click()); await bam('Lưu');
  kiem('khai cặp món – topping', await cho(async () => (await cfg()).topping?.pairs?.ts?.[0] === 'tc'), await cfg());
  await ngu(500); await p.evaluate(() => troTop()); await ngu(200);
  await p.evaluate(() => $('tt-day').querySelector('[data-id="tc"]').click()); await p.fill('#tt-pt', '20'); await bam('Lưu');
  kiem('topping đẩy bán và ngưỡng', await cho(async () => { const c = (await cfg()).topping; return c.pushToppingIds?.[0] === 'tc' && c.minRate === 0.2; }), await cfg());

  await p.evaluate(() => troHieuQua(7));
  kiem('hiệu quả: tỉ lệ và người trong ca', await cho(async () => { const x = await pp(); return x.includes('Nhân viên có mời') && x.includes('100%') && x.includes('Lan') && x.includes('30.000đ'); }), await pp());
  await chup('hieu_qua');
  await bam('Dựng lại bảng topping hay chọn (60 ngày)');
  const bangTp = () => p.evaluate(async () => (await NoiQL.db.ref('sales_assist_stats_gieogieo').get()).val());
  kiem('dựng bảng từ đơn đã bán, bỏ đơn huỷ', await cho(async () => { const v = await bangTp(); return v && v.orders === 1 && v.items.ts.cups === 2 && v.items.ts.toppings.tc.cups === 2; }), await bangTp());
  await p.evaluate(() => dong()); await km(); await chup('khuyen_mai');

  // ══ Bill ↔ Tem ══
  await rest('PUT', 'orders_gieogieo/' + ngayVn + '/b3', { gui: 'b3', luc: Date.now(), tong: 60000, total: 60000, billCode: 'GG-0007',
    itemsArray: [{ itemId: 'ts', name: 'Trà <sữa>', size: 'L', qty: 2, toppings: [{ name: 'Trân châu' }] }],
    truKho: { nl: { tra: { C9: 20 } }, btp: { cot: { L9: 300 } } }, thieu: { nl: { duongcat: 5 } }, can: { nl: { ly: 2 } } });
  await NoiQL_ghi('stock_containers_gieogieo', 'C9', { itemId: 'tra', itemName: 'Trà', code: 'ST900', status: 'finished', unit: 'g', baseQty: 500, finishedAt: new Date().toISOString() });
  await p.evaluate(() => { dong(); moTrang('kho'); khoTab = 'tra'; traTab = 'bill'; ve(); });
  await cho(async () => (await chu()).includes('GG-0007'));
  kiem('bill trong ngày hiện theo mã', (await chu()).includes('GG-0007') && (await chu()).includes('2 ly'), await chu());
  await p.fill('#bill-tim', '0007'); await ngu(200);
  await p.evaluate(() => [...document.querySelectorAll('#bill-ds button')][0].click());
  kiem('bill ra tem, lô và phần không gắn được', await cho(async () => { const x = await pp(); return x.includes('ST900 · 20') && x.includes('CT-09 · 300') && x.includes('không gắn được tem') && x.includes('tính khi cân cuối ca') && x.includes('Trà <sữa>'); }), await pp());
  await chup('bill_tem');
  await p.evaluate(() => [...$('pp-noi').querySelectorAll('.chip button')].find(b => b.textContent.startsWith('ST900')).click());
  kiem('bấm mã mở chi tiết tem', await cho(async () => (await pp()).includes('Lịch sử')), await pp());
  await p.evaluate(() => dong());

  // ══ Tính đề xuất định mức từ hai lần đếm + lượng bán trên bill ══
  const ng = n => new Date(Date.now() + 7 * 3600e3 - n * 86400e3).toISOString().slice(0, 10);
  const dem = (id, n, sl) => NoiQL_ghi('stock_counts_gieogieo', id, { status: 'approved', businessDate: ng(n), createdAt: new Date(Date.now() - n * 86400e3).toISOString(), countedBy: 'Lan', items: [{ itemId: 'tra', countedBase: sl, expectedBase: sl, varianceBase: 0 }] });
  await dem('D1', 3, 1000); await dem('D2', 0, 800);
  await ngu(16000);          // engine giữ đệm bill trong ngày 15 giây; b3 vừa ghi ở trên
  await veXl();
  await p.evaluate(() => [...document.querySelectorAll('#noi button')].find(b => b.textContent.includes('Tính đề xuất định mức')).click());
  kiem('đối chiếu hai lần đếm, lượng bán lấy từ bill', await cho(async () => (await pp()).includes('10 lần định mức')), await pp());
  await chup('tinh_dinh_muc');
  await p.evaluate(() => [...$('pp-noi').querySelectorAll('.hang')].find(x => x.textContent.includes('Trà')).click()); await ngu(400);
  await chup('chon_cong_thuc');
  await bam('Ghi đề xuất');
  kiem('ghi đề xuất đúng khuôn cho món và mẻ', await cho(async () => { const d = (await tat('recipe_suggestions_gieogieo')).filter(x => x.trangThai === 'de_xuat'); return d.length === 3 && d.some(x => x.scope === 'prep' && x.targetKey === 'cot' && x.giaTriGoc === 100 && x.giaTriDeXuat === 1000) && d.some(x => x.scope === 'recipe' && x.size === 'M'); }), await tat('recipe_suggestions_gieogieo'));
  await p.evaluate(() => dong());

  console.log(`\n${dat} đạt, ${loi} hỏng`);
  await br.close(); web.close();
  process.exit(loi ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
