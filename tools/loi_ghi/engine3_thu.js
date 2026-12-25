// Lõi bán của engine3.v1.js trên Firebase emulator (RT + Firestore), chạy trong Chromium với SDK compat thật.
// Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node engine3_thu.js"
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
const { spawn } = require('child_process');
const proxy = require('./proxy');
const SDK = process.env.FIREBASE_SDK || path.join(__dirname, '../../node_modules/firebase');
const EMU = 9123, FSP = 8188, NS = 'demo-gieo-default-rtdb', DAY = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10), NGAY = DAY.replace(/-/g, '/');   // hôm nay, giờ VN
const RULES = fs.readFileSync(path.join(__dirname, 'rules_thu.json'), 'utf8');
const ngu = ms => new Promise(r => setTimeout(r, ms));
const rest = async (method, p, body) => {
  const res = await fetch(`http://127.0.0.1:${EMU}/${p}.json?ns=${NS}`, { method, headers: { Authorization: 'Bearer owner' }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
  if (!res.ok) throw new Error(method + ' ' + p + ' ' + res.status + ' ' + await res.text());
  return res.json();
};
const tem = (unitBase, openedAt, them) => ({ code: 'M' + openedAt, unitBase, openedAt, capacity: unitBase, unit: 'g', ...them });
const kho = async mon => (await rest('GET', 'active_units_gieogieo' + (mon ? '/' + mon : ''))) || {};
const bills = async () => (await rest('GET', 'orders_gieogieo/' + NGAY)) || {};
const so = x => Math.round(x * 1000) / 1000;

let loi = 0, dat = 0;
const kiem = (ten, dung, chiTiet) => { if (dung) dat++; else loi++; console.log((dung ? 'ĐẠT ' : 'HỎNG') + ' ' + ten + (dung ? '' : ' — ' + JSON.stringify(chiTiet))); };

const web = http.createServer((q, r) => {
  const u = q.url.split('?')[0];
  if (u === '/') { r.setHeader('content-type', 'text/html; charset=utf-8'); return r.end('<!doctype html><meta charset="utf-8"><script src="/app.js"></script><script src="/db.js"></script><script src="/fs.js"></script><script src="/e3.js"></script>'); }
  const f = { '/app.js': SDK + '/firebase-app-compat.js', '/db.js': SDK + '/firebase-database-compat.js', '/fs.js': SDK + '/firebase-firestore-compat.js', '/e3.js': path.join(__dirname, '../../engine3.v1.js') }[u];
  if (!f) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', 'text/javascript; charset=utf-8'); r.end(fs.readFileSync(f));
});
let WEB;
async function khoiTao(page, port) {
  page.on('pageerror', e => { console.log('pageerror', e.message); loi++; });
  await page.goto(WEB);
  await page.evaluate(([port, fsp, ns, day]) => {
    firebase.initializeApp({ projectId: 'demo-gieo', apiKey: 'demo', databaseURL: `https://${ns}.firebaseio.com` });
    const db = firebase.database(), st = firebase.firestore();
    db.useEmulator('127.0.0.1', port, { mockUserToken: { sub: 'pos' } });
    st.useEmulator('127.0.0.1', fsp, { mockUserToken: { sub: 'pos' } });
    window.db = db; window.st = st; window.DAY = day;
    UnitEngine.init({ app: 'pos', storeId: 'gg01', fstore: st, db, saleCore: true, businessDate: () => day });
    window.ban = async b => { const r = await UnitEngine.sale.sell(b); return { path: r.path, gui: r.gui, ...(await r.done) }; };
    window.huy = async o => { const r = await UnitEngine.sale.cancel(o); return r.done; };
    window.doc = async p => { const s = await st.doc(p).get(); return s.exists ? s.data() : null; };
    window.coll = async p => (await st.collection(p).get()).docs.map(d => ({ id: d.id, ...d.data() }));
  }, [port, FSP, NS, DAY]);
}

(async () => {
  await new Promise(r => web.listen(0, '127.0.0.1', r)); WEB = 'http://127.0.0.1:' + web.address().port + '/';
  await rest('PUT', '.settings/rules', RULES);
  const br = await chromium.launch();
  const may = async port => { const c = await br.newContext(); const p = await c.newPage(); await khoiTao(p, port || EMU); return p; };
  const xoaFs = () => fetch(`http://127.0.0.1:${FSP}/emulator/v1/projects/demo-gieo/databases/(default)/documents`, { method: 'DELETE' });
  const nap = async units => {
    await rest('DELETE', 'orders_gieogieo'); await rest('DELETE', 'active_units_gieogieo'); await rest('DELETE', 'rev_marks_gieogieo');
    await xoaFs(); if (units) await rest('PUT', 'active_units_gieogieo', units);
    const p = await may();
    await p.evaluate(async units => {
      const nl = (name, them) => ({ name, unit: 'g', trackingMode: 'unit', stockManaged: true, currentStock: 0, costPerUnit: 1, packagingUnits: [], ...them });
      for (const [id, name] of [['tra', 'Trà'], ['sua', 'Sữa'], ['bot', 'Bột']]) await st.doc('inventory_items_gieogieo/' + id).set(nl(name));
      await st.doc('prep_items_gieogieo/tc').set({ name: 'Trân châu', unit: 'g', currentStock: 0 });
      for (const [mon, m] of Object.entries(units || {})) for (const [k, u] of Object.entries(m)) {
        const prep = mon === 'tc';
        await st.doc((prep ? 'prep_batches_gieogieo/' : 'stock_containers_gieogieo/') + k).set({ [prep ? 'prepId' : 'itemId']: mon, status: prep ? 'active' : 'open', baseQty: u.capacity, unitBase: u.unitBase, code: u.code, openedAt: new Date(u.openedAt).toISOString() });
      }
    }, units || null);
    return p;
  };
  const tong = (k, mon) => so(Object.entries(k[mon] || {}).filter(([i]) => i !== '__prepLock').reduce((s, [, t]) => s + (t.unitBase || 0), 0));

  // ── 1. Bán thường: trừ đúng mã cũ trước, không ghi Firestore ──
  {
    const p = await nap({ tra: { A: tem(100, 1), B: tem(1000, 2) }, sua: { S: tem(1000, 3) }, tc: { L: tem(500, 4) } });
    const r = await p.evaluate(() => ban({ id: 'bill_1000_a', total: 30000, need: { tra: 30, sua: 100 }, needPrep: { tc: 50 }, data: { billCode: 'GG1' } }));
    const k = await kho(), b = (await bills())['bill_1000_a'];
    kiem('bán: trừ tem cũ trước, lô BTP trừ đúng', k.tra.A.unitBase === 70 && k.tra.B.unitBase === 1000 && k.sua.S.unitBase === 900 && k.tc.L.unitBase === 450, k);
    kiem('bán: bill giữ phần đã trừ, hộp chờ rỗng', b && b.truKho.nl.tra.A === 30 && b.truKho.btp.tc.L === 50 && b.billCode === 'GG1' && b.ngay === DAY && await p.evaluate(() => UnitEngine.sale.pending()) === 0, b);
    const ghi = await p.evaluate(async () => (await coll('stock_transactions_gieogieo')).length + (await coll('prep_transactions_gieogieo')).length + (await coll('stock_anomalies_gieogieo')).length + (await coll('checkout_side_effects_gieogieo')).length);
    kiem('bán: không ghi dòng Firestore nào', ghi === 0, ghi);
    kiem('lô BTP: chgBase + nhật ký = số dư', k.tc.L.chgBase === 500 && Object.values(k.tc.L.chg).reduce((s, e) => s + e.d, 0) === -50, k.tc.L);
    // 2. Thiếu hàng: nợ dồn mã mở gần nhất (B4)
    await p.evaluate(() => ban({ id: 'bill_1001_b', total: 1, need: { tra: 1200 } }));
    const k2 = await kho('tra');
    kiem('thiếu hàng: mã cũ về 0, nợ nằm ở mã mới nhất', k2.A.unitBase === 0 && k2.B.unitBase === -130 && !!k2.B.noOk, k2);
    const c = await p.evaluate(() => huy({ businessDate: DAY, id: 'bill_1001_b', staff: 'Lan' }));
    const k3 = await kho('tra');
    kiem('huỷ: hoàn đúng từng mã', k3.A.unitBase === 70 && k3.B.unitBase === 1000, k3);
    await p.evaluate(() => huy({ businessDate: DAY, id: 'bill_1001_b' }));
    const q = await may(); await q.evaluate(() => huy({ businessDate: DAY, id: 'bill_1001_b' }));
    const k4 = await kho('tra'), b4 = (await bills())['bill_1001_b'];
    kiem('huỷ lại (cùng máy, máy khác): chỉ hoàn một lần, bill còn đó', k4.A.unitBase === 70 && k4.B.unitBase === 1000 && b4.trangThai === 'huy' && b4.huy.boi === 'Lan' && !!c, { k4, b4 });
    // phân công hao hụt đọc được lượng bán từ bill
    const dung = await p.evaluate(async () => UnitEngine.duty.usageSince('tc', Date.now() - 3600000, Date.now() + 1000));
    kiem('phân công hao hụt: thấy lượng BTP bán từ bill', Math.abs(dung.reduce((s, e) => s + e.qty, 0) - 50) < 1e-9, dung);
    const rows = await p.evaluate(() => UnitEngine.sale.rows({ itemId: 'tra', day: DAY }));
    kiem('đọc bill thành dòng sổ: bill huỷ có dòng hoàn', so(rows.reduce((s, r) => s + r.qty, 0)) === -30 && rows.some(r => r.reversal), rows);
    const tt = await p.evaluate(async () => { await UnitEngine.sale.syncStock(); return [(await doc('inventory_items_gieogieo/tra')).currentStock, (await doc('inventory_items_gieogieo/sua')).currentStock, (await doc('prep_items_gieogieo/tc')).currentStock, (await doc('stock_containers_gieogieo/A')).unitBase, (await doc('prep_batches_gieogieo/L')).unitBase]; });
    kiem('đồng bộ tồn cuối ca: tồn và bản sao khớp mã', JSON.stringify(tt) === JSON.stringify([1070, 900, 450, 70, 450]), tt);
  }

  // ── 3. Trùng mã bill, bấm hai lần ──
  {
    const p = await nap({ tra: { A: tem(1000, 1) } }), q = await may();
    await p.evaluate(() => ban({ id: 'GG5', total: 1, need: { tra: 10 } }));
    const r = await q.evaluate(() => ban({ id: 'GG5', total: 2, need: { tra: 20 } }));
    const b = await bills();
    kiem('hai máy trùng mã: bill sau lưu sang mã~2, trừ đủ', r.path.endsWith('GG5~2') && b['GG5~2'].tong === 2 && (await kho('tra')).A.unitBase === 970, { r, b });
    await q.evaluate(() => huy({ path: 'orders_gieogieo/' + DAY.replace(/-/g, '/') + '/GG5', gui: null }));
    await nap({ tra: { A: tem(1000, 1) } });
    const s = await may();
    await s.evaluate(async () => { await Promise.all([ban({ id: 'bill_2_x', total: 1, need: { tra: 10 } }), ban({ id: 'bill_2_x', total: 1, need: { tra: 10 } })]); await ban({ id: 'bill_2_x', total: 1, need: { tra: 10 } }); });
    kiem('bấm xác nhận nhiều lần: một bill, trừ một lần', Object.keys(await bills()).length === 1 && (await kho('tra')).A.unitBase === 990, await bills());
  }

  // ── 4. Hai máy bán dồn dập cùng lúc ──
  {
    const p = await nap({ tra: { A: tem(300, 1), B: tem(1000, 2) } }), q = await may();
    const loat = pre => Array.from({ length: 30 }, (_, i) => ({ id: pre + i, total: 1, need: { tra: 7 } }));
    const chay = (pg, l) => pg.evaluate(async l => { const r = []; for (const b of l) r.push((await UnitEngine.sale.sell(b)).done); const xs = await Promise.all(r); return xs.filter(x => x.chuaTru).length; }, l);
    const [a, b] = await Promise.all([chay(p, loat('bill_3_p')), chay(q, loat('bill_3_q'))]);
    const k = await kho('tra'), bs = await bills();
    const daTru = so(Object.values(bs).reduce((s, x) => s + Object.values((x.truKho && x.truKho.nl.tra) || {}).reduce((m, v) => m + v, 0), 0));
    kiem('60 bill hai máy: tổng tồn đúng, mã cũ không âm', tong({ tra: k }, 'tra') === 1300 - daTru && k.A.unitBase === 0 && daTru + (a + b) * 7 === 420, { k, daTru, a, b });
    if (a + b) { await p.evaluate(() => UnitEngine.sale.flush()); await q.evaluate(() => UnitEngine.sale.flush()); }
    kiem('bill «chưa trừ» được trừ bù khi gửi lại', tong({ tra: await kho('tra') }, 'tra') === 880, { a, b, k: await kho('tra') });
  }

  // ── 5. Mã gốc đã đóng trước khi huỷ (B7) ──
  {
    const p = await nap({ tra: { A: tem(50, 1), B: tem(1000, 2) } });
    await p.evaluate(() => ban({ id: 'bill_4_a', total: 1, need: { tra: 30 } }));
    await rest('DELETE', 'active_units_gieogieo/tra/A');
    await ngu(200);
    await p.evaluate(() => huy({ businessDate: DAY, id: 'bill_4_a' }));
    const k = await kho('tra');
    kiem('huỷ khi mã gốc đã đóng: hoàn về mã mở cũ nhất, không dựng mã ma', !k.A && k.B.unitBase === 1030, k);
  }

  // ── 6. Khoá cân mẻ (B12), máy đang giữ số cũ ──
  {
    const p = await nap({ tra: { A: tem(500, 1) } });
    await p.evaluate(() => ban({ id: 'bill_5_a', total: 1, need: { tra: 10 } }));
    await rest('PUT', 'active_units_gieogieo/tra/__prepLock', { batchId: 'me1', at: 1 });
    await p.evaluate(() => ban({ id: 'bill_5_b', total: 1, need: { tra: 25 } }));
    const k = await kho('tra'), b = (await bills())['bill_5_b'];
    kiem('bán lúc khoá cân: vẫn bán, ghi saleHeld và mẻ', k.A.unitBase === 465 && k.A.saleHeld === 25 && b.canMe.tra === 'me1', { k, b });
    const ws = await p.evaluate(() => UnitEngine.prep.reconWindowSales('me1', 'tra'));
    kiem('cân mẻ thấy lượng bán trong lúc khoá', ws.length === 1 && ws[0].qty === 25, ws);
    const e = await p.evaluate(() => huy({ businessDate: DAY, id: 'bill_5_b' }).then(() => 'huỷ được', x => x.message));
    kiem('huỷ lúc đang khoá cân: từ chối, không hoàn', e !== 'huỷ được' && (await kho('tra')).A.unitBase === 465, e);
  }

  // ── 7. Chưa mở mã → Sổ lệch; mở mã sau thì gánh (B16); huỷ thì trả lại ──
  {
    const p = await nap({ sua: { S: tem(100, 1) } });
    await p.evaluate(() => ban({ id: 'bill_6_a', total: 1, need: { bot: 40 } }));
    await p.evaluate(() => UnitEngine.sale.flush());
    let an = await p.evaluate(() => coll('stock_anomalies_gieogieo'));
    kiem('chưa mở mã: đúng một dòng Sổ lệch', an.length === 1 && an[0].kind === 'no_open_tem' && an[0].qty === -40 && an[0].ue === 22, an);
    await p.evaluate(async () => { await st.doc('stock_containers_gieogieo/T1').set({ itemId: 'bot', status: 'open', baseQty: 500, unitBase: 500, code: 'T1' }); await UnitEngine.lifecycle.open('T1', { itemId: 'bot', code: 'T1', itemName: 'Bột', unit: 'g', baseQty: 500 }); });
    const k = await kho('bot'); an = await p.evaluate(() => coll('stock_anomalies_gieogieo'));
    kiem('mở mã mới gánh khoản đã bán', k.T1.unitBase === 460 && an[0].status === 'absorbed', { k, an });
    const rr = await p.evaluate(() => huy({ businessDate: DAY, id: 'bill_6_a' }));
    kiem('huỷ bill đã được gánh: trả về mã đã gánh', (await kho('bot')).T1.unitBase === 500, { rr, k: await kho('bot') });
  }

  // ── 8. BTP chưa có lô ──
  {
    const p = await nap({ sua: { S: tem(100, 1) } });
    await p.evaluate(async () => { await ban({ id: 'bill_7_a', total: 1, needPrep: { tc: 60 } }); await UnitEngine.sale.flush(); });
    const a = await p.evaluate(() => doc('prep_items_gieogieo/tc'));
    await p.evaluate(() => huy({ businessDate: DAY, id: 'bill_7_a' }));
    const b = await p.evaluate(() => doc('prep_items_gieogieo/tc'));
    kiem('BTP chưa có lô: ghi «âm chờ đối chiếu» một lần, huỷ thì trả', a.untrackedPendingDelta === -60 && b.untrackedPendingDelta === 0, { a, b });
  }

  // ── 8b. Lô quá hạn còn mở: không trừ vào đó (review lần 6, ca 04) ──
  {
    const p = await nap({ tra: { CU: tem(35, 1), MOI: tem(160, 2) }, sua: { S: tem(100, 3) }, tc: { L1: tem(50, 4), L2: tem(500, 5) } });
    await p.evaluate(async () => {
      const qua = new Date(Date.now() - 60000).toISOString(), con = new Date(Date.now() + 3600000).toISOString();
      await st.doc('stock_containers_gieogieo/CU').update({ expiresAt: qua });
      await st.doc('stock_containers_gieogieo/MOI').update({ expiresAt: con });
      await st.doc('stock_containers_gieogieo/S').update({ expiresAt: qua });
      await st.doc('prep_batches_gieogieo/L1').update({ shelfLifeType: 'endOfDay', businessDate: new Date(Date.parse(DAY) - 86400000).toISOString().slice(0, 10) });
      await st.doc('prep_batches_gieogieo/L2').update({ shelfLifeType: 'endOfDay', businessDate: DAY });
    });
    await p.evaluate(() => ban({ id: 'bill_han_1', total: 1, need: { tra: 20, sua: 10 }, needPrep: { tc: 30 } }));
    const k = await kho(), b = (await bills())['bill_han_1'];
    kiem('quá hạn: tem cũ quá hạn giữ nguyên, trừ vào tem còn hạn', k.tra.CU.unitBase === 35 && k.tra.MOI.unitBase === 140, k.tra);
    kiem('quá hạn: lô BTP «hết hạn khi đóng ngày» của hôm trước bị bỏ qua, lô hôm nay vẫn dùng', k.tc.L1.unitBase === 50 && k.tc.L2.unitBase === 470, k.tc);
    kiem('quá hạn: không còn mã hợp lệ → vẫn lưu bill, ghi thiếu', k.sua.S.unitBase === 100 && b && b.trangThai === 'xong' && b.thieu.nl.sua === 10 && b.truKho.nl.tra.MOI === 20, b);
    const lech = await p.evaluate(async () => coll('stock_anomalies_gieogieo'));
    kiem('quá hạn: Sổ lệch ghi rõ cần xác nhận đã dùng mã nào', lech.length === 1 && lech[0].itemId === 'sua' && /quá hạn/.test(lech[0].note), lech);
    await p.evaluate(() => huy({ businessDate: DAY, id: 'bill_han_1' }));
    const k2 = await kho();
    kiem('quá hạn: huỷ bill hoàn đúng mã đã trừ', k2.tra.MOI.unitBase === 160 && k2.tra.CU.unitBase === 35 && k2.sua.S.unitBase === 100 && k2.tc.L2.unitBase === 500, k2);
    await p.evaluate(() => st.doc('stock_containers_gieogieo/CU').update({ expiresAt: new Date(Date.now() + 3600000).toISOString() }));   // gia hạn
    await ngu(500);
    await p.evaluate(() => ban({ id: 'bill_han_2', total: 1, need: { tra: 5 } }));
    kiem('gia hạn xong: trừ lại theo thứ tự mở', (await kho('tra')).CU.unitBase === 30);
  }

  // ── 8b2. Máy chỉ có bản lưu tạm rỗng về hạn dùng (review lần 7, E) ──
  {
    const p = await nap({ tra: { CU: tem(35, 1), MOI: tem(165, 2) } });
    await p.evaluate(async () => {
      await st.doc('stock_containers_gieogieo/CU').update({ expiresAt: new Date(Date.now() - 60000).toISOString() });
      firebase.firestore.Query.prototype.onSnapshot = function (...a) { a.filter(x => typeof x === 'function')[0]({ docs: [], metadata: { fromCache: true } }); return () => {}; };
    });
    await p.evaluate(() => ban({ id: 'bill_tam_1', total: 1, need: { tra: 40 } }));
    const k = await kho(), b = (await bills())['bill_tam_1'], lech = await p.evaluate(async () => coll('stock_anomalies_gieogieo'));
    kiem('chưa biết hạn: bill vẫn lưu, không trừ vào lô nào', b && b.trangThai === 'xong' && b.thieu.nl.tra === 40 && k.tra.CU.unitBase === 35 && k.tra.MOI.unitBase === 165, { b, k: k.tra });
    kiem('chưa biết hạn: Sổ lệch ghi chờ xác nhận mã', lech.some(x => x.itemId === 'tra' && /chưa tải được hạn dùng/.test(x.note)), lech);
  }

  // ── 8c. Tóm tắt ngày đọc cả hồ sơ phân bổ Engine 2 (review lần 6, ca 03) ──
  {
    const p = await nap({});
    await p.evaluate(async day => {
      await st.doc('inventory_items_gieogieo/tra').set({ name: 'Trà', unit: 'g', costPerUnit: 100 });
      await st.doc('stock_transactions_gieogieo/w1').set({ type: 'WASTE', wasteKind: 'shift_weigh', engine2Owner: true, businessDate: day, itemId: 'tra', qty: -2, staffEmployeeId: 'chi' });
    }, DAY);
    const a = await p.evaluate(async day => (await UnitEngine.duty.writeDigest(day)).lines, DAY);
    kiem('tóm tắt: chưa phân bổ xong thì ghi «đang xử lý», không ghi «không lệch»', /1 NL\/BTP có lệch, tổng 200đ/.test(a[0]) && a.some(l => /đang xử lý phân bổ/.test(l)), a);
    await p.evaluate(async () => {
      await st.doc('duty_digests_gieogieo/_engine2/cases/k1').set({ sourceId: 'w1', status: 'decided', mode: 'active', revision: 1, quantity: 2, amount: 200,
        allocations: [{ employeeId: 'minh', employeeName: 'Minh', qty: 1, value: 100 }, { employeeId: 'chi', employeeName: 'Chi', qty: 1, value: 100 }] });
    });
    const r = await p.evaluate(async day => [await UnitEngine.duty.refreshDigest(day), (await doc('duty_digests_gieogieo/' + day)).lines, await UnitEngine.duty.refreshDigest(day)], DAY);
    kiem('tóm tắt: có kết quả thì lập lại — Minh 100đ, Chi 100đ; gọi lần nữa không ghi', r[0] === true && r[2] === false && /đã quy cho người 200đ/.test(r[1][0]) && r[1].some(l => /Minh 100đ, Chi 100đ/.test(l)), r);
  }

  // ── 9. Các đường ghi cũ (v22) vẫn chạy được dưới luật mới ──
  {
    const p = await nap({ tra: { A: tem(20, 1) } });
    const al = await p.evaluate(async () => UnitEngine.consume.allocate('tra', 50, undefined, { type: 'drink_waste', id: 'w1' }));
    const k = await kho('tra');
    kiem('đổ bỏ kiểu v22 làm âm tem: luật cho qua', al.length === 1 && k.A.unitBase === -30 && !!k.A.noOk, { al, k });
    await p.evaluate(async () => { await st.doc('stock_containers_gieogieo/N').set({ itemId: 'tra', status: 'open', baseQty: 500, unitBase: 500, code: 'N' }); await UnitEngine.lifecycle.open('N', { itemId: 'tra', code: 'N', itemName: 'Trà', unit: 'g', baseQty: 500 }); });
    const k2 = await kho('tra');
    kiem('mở mã mới hấp thụ nợ (B5) dưới luật mới', k2.N && k2.N.unitBase === 470 && (!k2.A || k2.A.unitBase === 0), k2);
    await p.evaluate(async () => { await new Promise(r => db.ref('active_units_gieogieo/tra').on('value', r)); const ref = st.doc('stock_containers_gieogieo/N'); await UnitEngine.lifecycle.finish('N', { itemId: 'tra', code: 'N', itemName: 'Trà', unit: 'g', baseQty: 500 }, { id: 'nv', fullName: 'Lan' }, 'hết', true, ref); });
    const k3 = await kho('tra');
    kiem('báo hết kiểu v22 dưới luật mới', !k3.N, k3);
  }

  {
    const p = await nap({ tra: { A: tem(300, 1), B: tem(1000, 2) } });
    await p.evaluate(async () => { await new Promise(r => db.ref('active_units_gieogieo/tra').on('value', r));
      await UnitEngine.lifecycle.requestDiscard({ id: 'A', code: 'M1', itemId: 'tra' }, { reason: 'hỏng', staffEmp: { id: 'nv', fullName: 'Lan' } }); });
    await p.evaluate(() => ban({ id: 'bill_9_a', total: 1, need: { tra: 10 } }));
    const k = await kho('tra');
    kiem('duyệt huỷ mã (đưa về 0 lúc đang chờ huỷ) chạy được dưới luật mới', !k.A && k.B.unitBase === 990, k);
    await rest('PUT', 'active_units_gieogieo/tra/C', { ...tem(100, 3), discardPending: true });
    const r = await p.evaluate(async () => db.ref('active_units_gieogieo/tra/C/unitBase').set(firebase.database.ServerValue.increment(-5)).then(() => 'ghi được', () => 'bị chặn'));
    kiem('mã đang chờ huỷ không bị trừ thêm', r === 'bị chặn', r);
  }

  // ── Soát 23/12: các ca tái hiện lỗi ──
  const themLy = p => p.evaluate(() => st.doc('inventory_items_gieogieo/ly').set({ name: 'Ly', unit: 'cái', trackingMode: 'none', stockManaged: true, currentStock: 100, costPerUnit: 1, packagingUnits: [] }));
  {
    const p = await nap({ tra: { A: tem(1000, 1) } }); await themLy(p);
    await p.evaluate(async () => { await ban({ id: 'bill_s1', total: 1, need: { tra: 10, ly: 2 } }); });
    const truoc = await p.evaluate(() => doc('inventory_items_gieogieo/ly'));
    await p.evaluate(() => UnitEngine.sale.syncStock());
    const sau = await p.evaluate(() => doc('inventory_items_gieogieo/ly'));
    kiem('chốt tồn không đụng món không theo mã', truoc.currentStock === 98 && sau.currentStock === 98, { truoc: truoc.currentStock, sau: sau.currentStock });
  }
  {
    const p = await nap({ tra: { A: tem(1000, 1) } }); await themLy(p);
    // Luật cha đã cho ghi thì luật con không thu lại được → chặn bằng .validate trên số tem.
    const chan = JSON.parse(RULES); chan.rules.active_units_gieogieo.$mon.$tem.unitBase = { '.validate': 'false' };
    await rest('PUT', '.settings/rules', JSON.stringify(chan));
    const x = await p.evaluate(() => ban({ id: 'bill_s2', total: 1, need: { tra: 10, ly: 2 } }));
    await rest('PUT', '.settings/rules', RULES);
    await p.evaluate(async () => { const g = st.runTransaction.bind(st); st.runTransaction = () => { st.runTransaction = g; return Promise.reject(new Error('mất mạng')); }; await UnitEngine.sale.flush(); });
    await p.evaluate(() => UnitEngine.sale.flush());
    const ly = await p.evaluate(() => doc('inventory_items_gieogieo/ly'));
    kiem('trừ bù đứt giữa chừng: khoản ngoài mã không mất', x.chuaTru === true && (await kho('tra')).A.unitBase === 990 && ly.currentStock === 98 && await p.evaluate(() => UnitEngine.sale.pending()) === 0,
      { chuaTru: x.chuaTru, ton: ly.currentStock, k: await kho('tra') });
  }
  {
    const p = await nap({ sua: { S: tem(100, 1) } });
    await p.evaluate(async () => { await ban({ id: 'bill_s3', total: 1, need: { bot: 40 } });
      await st.doc('stock_containers_gieogieo/T1').set({ itemId: 'bot', status: 'open', baseQty: 500, unitBase: 500, code: 'T1' });
      await UnitEngine.lifecycle.open('T1', { itemId: 'bot', code: 'T1', itemName: 'Bột', unit: 'g', baseQty: 500 }); });
    const chan = JSON.parse(RULES); chan.rules.rev_marks_gieogieo = { '.read': false, '.write': 'auth != null' };
    delete chan.rules['.read'];
    for (const k of Object.keys(chan.rules)) if (k !== 'rev_marks_gieogieo' && !k.startsWith('.')) chan.rules[k]['.read'] = 'auth != null';
    await rest('PUT', '.settings/rules', JSON.stringify(chan));
    await p.evaluate(() => huy({ businessDate: DAY, id: 'bill_s3' }).catch(() => {}));
    const giua = (await kho('bot')).T1.unitBase, con = await p.evaluate(() => UnitEngine.sale.pending());
    await rest('PUT', '.settings/rules', RULES);
    await p.evaluate(() => UnitEngine.sale.flush());
    kiem('huỷ khi chưa hoàn được mã đã gánh: giữ việc, gửi lại thì hoàn', con === 1 && (await kho('bot')).T1.unitBase === 500, { giua, con, sau: (await kho('bot')).T1.unitBase });
  }
  {
    const p = await nap({ tra: { A: tem(1000, 1) } });
    await p.evaluate(async () => { await ban({ id: 'bill_s4', total: 1, businessDate: new Date(Date.parse(DAY) - 2 * 86400000).toISOString().slice(0, 10), need: { tra: 25 } }); });
    await p.evaluate(() => UnitEngine.sale.syncStock());
    const c = await p.evaluate(() => doc('stock_containers_gieogieo/A'));
    kiem('chốt tồn gồm cả bill bổ sung ngày cũ', c.unitBase === 975, c.unitBase);
  }
  {
    const p = await nap({ tc: { L: tem(5000, 1) } });
    await p.evaluate(async () => { for (let i = 0; i < 45; i++) await ban({ id: 'bill_s5_' + i, total: 1, needPrep: { tc: 10 } }); });
    await p.evaluate(() => UnitEngine.sale.syncStock());
    const n = (await kho('tc')).L, soDong = Object.values(n.chg || {}).length;
    kiem('nhật ký lô được cắt khi chốt tồn, vẫn cân với số dư', soDong <= 30 && so(n.chgBase + Object.values(n.chg).reduce((t, e) => t + e.d, 0)) === n.unitBase && n.unitBase === 4550, { soDong, ub: n.unitBase, base: n.chgBase });
  }

  // ── 10. Mất mạng rồi tắt ngang app: mở lại gửi đúng một lần ──
  {
    await nap({ tra: { A: tem(1000, 1) } });
    const px = proxy(EMU); await px.nghe();
    const dir = fs.mkdtempSync(os.tmpdir() + '/e3-');
    const moMay = async () => {
      try { fs.unlinkSync(dir + '/DevToolsActivePort'); } catch (e) {}
      const con = spawn(chromium.executablePath(), ['--headless=new', '--no-sandbox', '--remote-debugging-port=0', '--user-data-dir=' + dir, 'about:blank'], { detached: true, stdio: 'ignore' });
      let port; for (let i = 0; i < 200 && !port; i++) { await ngu(50); try { port = fs.readFileSync(dir + '/DevToolsActivePort', 'utf8').split('\n')[0]; } catch (e) {} }
      const b = await chromium.connectOverCDP('http://127.0.0.1:' + port);
      const page = b.contexts()[0].pages()[0]; await khoiTao(page, px.port);
      return { page, tat: async () => { const het = new Promise(r => con.on('exit', r)); process.kill(-con.pid, 'SIGKILL'); await het; await b.close().catch(() => {}); await ngu(300); } };
    };
    let m = await moMay();
    await m.page.evaluate(() => ban({ id: 'bill_8_0', total: 1, need: { tra: 10 } }));
    px.ngat();
    await m.page.evaluate(async () => { for (let i = 1; i <= 5; i++) await UnitEngine.sale.sell({ id: 'bill_8_' + i, total: 1, need: { tra: 10 } }); });
    const cho = await m.page.evaluate(() => UnitEngine.sale.pending());
    await m.tat(); px.noi();
    m = await moMay();
    await m.page.evaluate(() => UnitEngine.sale.flush());
    await m.page.evaluate(() => UnitEngine.sale.flush());
    const n = Object.keys(await bills()).length, k = await kho('tra');
    kiem('tắt ngang lúc mất mạng: không mất bill, không trừ đôi', cho === 5 && n === 6 && k.A.unitBase === 940, { cho, n, k });
    await m.tat(); px.dong();
  }

  // Mốc tự động: dấu định mức đổi khi lượng dùng bán thành phẩm đổi, không đổi vì chuyện khác.
  {
    const p = await may();
    const r = await p.evaluate(async () => {
      const ghi = (c, id, d) => st.collection(c).doc(id).set(d), dau = () => UnitEngine.duty.recipeSig('tc_moc');
      await ghi('recipes_gieogieo', 'moc:1', { sizes: { M: [{ itemId: 'sua', qty: 100 }, { refType: 'prep', prepId: 'tc_moc', qty: 30 }] } });
      await ghi('topping_recipes_gieogieo', 'moc_top', { batchInputs: [{ prepId: 'tc_moc', qty: 500 }], batchYield: 500, qtyPerServing: 30, yieldMode: 'weight' });
      await ghi('recipes_gieogieo', 'moc:2', { sizes: { M: [{ refType: 'topping', toppingId: 'moc_top', qty: 1 }] } });
      const a = await dau();
      await ghi('recipes_gieogieo', 'moc:1', { sizes: { M: [{ refType: 'prep', prepId: 'tc_moc', qty: 30 }, { itemId: 'sua', qty: 120 }] } });
      const doiThu = await dau();
      await ghi('recipes_gieogieo', 'moc:2', { sizes: { M: [{ refType: 'topping', toppingId: 'moc_top', qty: 2 }] } });
      const doiSoPhan = await dau();
      await ghi('recipes_gieogieo', 'moc:1', { sizes: { M: [{ refType: 'prep', prepId: 'tc_moc', qty: 35 }] } });
      return { a, doiThu, doiSoPhan, doiLuong: await dau() };
    });
    kiem('mốc tự động: đổi món khác nguyên liệu / đổi thứ tự dòng thì giữ mốc', r.a === r.doiThu, r);
    kiem('mốc tự động: đổi số phần topping hoặc lượng dùng thì đặt mốc mới', r.doiSoPhan !== r.a && r.doiLuong !== r.doiSoPhan, r);
  }

  // ── Rà soát 24/12 (REVIEW_ENGINE3_DE_XUAT_3_1.md mục 0): 01–05, L1–L4 ──
  {
    const a = await nap(null), b = await may();
    await a.evaluate(() => st.doc('inventory_items_gieogieo/cup').set({ name: 'Ly', unit: 'cái', stockManaged: true, currentStock: 100 }));
    // Máy A khựng ngay trước lượt ghi Firestore đầu tiên, máy B huỷ xong rồi A mới chạy tiếp.
    await a.evaluate(() => { const P = firebase.firestore.Firestore.prototype, g = P.runTransaction, cho = new Promise(r => { window.tha = r; }); P.runTransaction = async function (f) { await cho; return g.call(this, f); }; });
    await a.evaluate(async () => { window.xong = (await UnitEngine.sale.sell({ id: 'ra01', total: 1, need: { cup: 1, tra: 10 }, needPrep: { tc: 20 } })).done; });
    for (let i = 0; i < 400 && !(await bills()).ra01; i++) await ngu(10);
    await b.evaluate(() => huy({ businessDate: DAY, id: 'ra01' }));
    await a.evaluate(() => { tha(); return xong; });
    const r = await b.evaluate(async () => [(await doc('inventory_items_gieogieo/cup')).currentStock, (await doc('prep_items_gieogieo/tc')).untrackedPendingDelta || 0, (await coll('stock_anomalies_gieogieo')).filter(x => x.status === 'open').length]);
    kiem('01 huỷ chen giữa lúc bán: ly, trân châu, Sổ lệch đều về như cũ', JSON.stringify(r) === '[100,0,0]', r);
  }
  {
    const p = await nap({ tra: { A: tem(100, 1) } });
    await rest('PUT', 'active_units_gieogieo/sua/MA', tem(500, 1));                  // tem có ở RT, không có hồ sơ Firestore
    await p.evaluate(() => ban({ id: 'ra02', total: 1, need: { sua: 10 } }));
    kiem('02 tem thiếu hồ sơ: không tự trừ, chờ xác nhận', (await kho('sua')).MA.unitBase === 500, await kho('sua'));
    const kq = await p.evaluate(() => UnitEngine.sale.syncStock());
    kiem('03 chốt tồn báo rõ tem thiếu hồ sơ', kq.thieuHoSo.length === 1 && kq.thieuHoSo[0].unitId === 'MA' && kq.thieuHoSo[0].unitBase === 500, kq);
    await p.evaluate(() => ban({ id: 'ra04', total: 1, need: { khong_co: 5 }, needPrep: { btp_mat: 7 } }));
    const l = () => p.evaluate(async () => (await coll('stock_anomalies_gieogieo')).filter(x => x.kind === 'mat_ho_so').map(x => [x.itemId, x.qty, x.status]).sort());
    const l1 = await l(); await p.evaluate(() => huy({ businessDate: DAY, id: 'ra04' })); const l2 = await l();
    kiem('04 món mất hồ sơ: có dòng Sổ lệch, huỷ bill thì đóng dòng', JSON.stringify(l1) === '[["btp_mat",-7,"open"],["khong_co",-5,"open"]]' && l2.every(x => x[2] === 'resolved'), { l1, l2 });
    const m = await may(); await m.evaluate(() => { const P = firebase.firestore.Query.prototype, g = P.onSnapshot; P.onSnapshot = function (...a) { return g.apply(this, a.map(x => typeof x === 'function' ? v => setTimeout(() => x(v), 4000) : x)); }; });
    await m.evaluate(() => ban({ id: 'raL3', total: 1, need: { tra: 30 } }));
    kiem('L3 hạn dùng về chậm 4 giây: vẫn trừ đúng tem', (await kho('tra')).A.unitBase === 70, await kho('tra'));
  }
  {
    const p = await nap({ tra: { A: { ...tem(1000, 1), han: 0 } } });
    for (let i = 0; i < 7; i++) { const q = await may(); const r = await q.evaluate(i => ban({ id: 'trung', total: i, need: { tra: 10 } }), i);
      if (i < 6) await q.context().close(); else await q.evaluate(g => huy({ path: UnitEngine.sale.pathOf(DAY, 'trung'), gui: g }), r.gui); }   // quầy còn giữ đường dẫn lúc bấm thu
    const b = await bills(), h = Object.keys(b).filter(k => b[k].trangThai === 'huy');
    kiem('05 bill trùng mã lần thứ 7: huỷ đúng bill của máy mình', Object.keys(b).length === 7 && h.join() === 'trung~7' && (await kho('tra')).A.unitBase === 940, { h, n: Object.keys(b).length, k: await kho('tra') });
    await p.evaluate(() => ban({ id: 'i1', total: 1, need: { tra: 1 } }));
    const cdp = await p.context().newCDPSession(p); await cdp.send('Storage.clearDataForOrigin', { origin: new URL(WEB).origin, storageTypes: 'indexeddb' }); await ngu(300);
    kiem('L4 trình duyệt đóng kho trên máy: mở lại và bán tiếp', await p.evaluate(() => ban({ id: 'i2', total: 1, need: { tra: 1 } }).then(() => true, e => e.message)) === true);
  }
  {
    const HO = '{"rules":{".read":"auth != null",".write":"auth != null"}}', o = {};
    for (const [ten, luat] of [['co', RULES], ['thieu', HO]]) {
      await rest('PUT', '.settings/rules', luat);
      for (const q of ['gg01', 'gg02']) { const p = await may(); o[q + ten] = await p.evaluate(q => { UnitEngine.init({ app: 'pos', storeId: q, fstore: st, db, rootRef: () => db.ref(), saleCore: true }); return UnitEngine.sale.checkRules(); }, q); await p.context().close(); }
    }
    await rest('PUT', '.settings/rules', RULES);
    kiem('L1, L2 tự biết máy chủ thiếu luật (gg01, gg02), không để lại rác', o.gg01co === true && o.gg02co === true && o.gg01thieu === false && o.gg02thieu === false && !(await rest('GET', 'gieo_luat')), o);
  }

  // ── Báo cáo độc lập 24/12 (DANH_GIA_ENGINE3_843851c.md): A thiếu hạn, B huỷ khi hồ sơ món đã mất, C lô mất hồ sơ / Sổ lệch ghi lỗi ──
  {
    const p = await nap({ tc: { L: tem(500, 1), KHAN: { ...tem(300, 2), han: 0 } } });
    await rest('PUT', 'active_units_gieogieo/tc/MATHS', { ...tem(200, 3), han: 0 });          // lô có ở RT, không có hồ sơ
    // Món hôm nay không bán: lô còn hàng thiếu hạn phải được nhắc; lô đã hết, lô có hạn, lô cuối ngày thì không.
    await p.evaluate(async () => { const g = (k, d) => st.doc('prep_batches_gieogieo/' + k).set({ prepId: 'kem', status: 'active', shelfLifeType: 'hours', unitBase: 90, batchCode: 'KEM1', ...d });
      await g('KB'); await g('KHET', { unitBase: 0 }); await g('KCO', { expiresAt: '2030-01-01T00:00:00Z' }); await g('KNGAY', { shelfLifeType: 'endOfDay' }); await g('KXONG', { status: 'used_up' }); });
    await p.evaluate(() => st.doc('prep_batches_gieogieo/KHAN').update({ shelfLifeType: 'hours', shelfLifeHours: 4 }));
    await p.evaluate(() => ban({ id: 'bc1', total: 1, need: {}, needPrep: { tc: 600 } }));
    const k = await kho('tc'), kq = await p.evaluate(() => UnitEngine.sale.syncStock());
    kiem('A lô hạn theo giờ thiếu hạn: không tự trừ (review lần 8), chốt tồn báo ra', k.L.unitBase === 0 && k.KHAN.unitBase === 300 && k.MATHS.unitBase === 100 && kq.thieuHan.length === 2 && kq.thieuHan.find(x => x.unitId === 'KB').code === 'KEM1' && kq.thieuHan.find(x => x.unitId === 'KHAN').btp, { k, kq });
    kiem('C lô BTP mất hồ sơ: chốt tồn báo ra như tem nguyên liệu', kq.thieuHoSo.length === 1 && kq.thieuHoSo[0].unitId === 'MATHS' && kq.thieuHoSo[0].itemId === 'tc' && kq.thieuHoSo[0].btp, kq);
  }
  {
    const p = await nap({ tra: { A: tem(100, 1) } });
    await p.evaluate(() => st.doc('inventory_items_gieogieo/cup').set({ name: 'Ly', unit: 'cái', trackingMode: 'none', stockManaged: true, currentStock: 100 }));
    await p.evaluate(() => ban({ id: 'bc2', total: 1, need: { cup: 10 }, needPrep: { tc: 20 } }));
    await p.evaluate(async () => { await st.doc('inventory_items_gieogieo/cup').delete(); await st.doc('prep_items_gieogieo/tc').delete(); });
    const sl = () => p.evaluate(async () => (await coll('stock_anomalies_gieogieo')).map(x => [x.itemId, x.qty, x.kind, x.status, /^sale_/.test(x.id) && x.businessDate === DAY]).sort());
    await p.evaluate(() => huy({ businessDate: DAY, id: 'bc2' })); const s1 = await sl();
    kiem('B huỷ bill khi hồ sơ món đã mất: có dòng Sổ lệch để đối chiếu', JSON.stringify(s1) === '[["cup",10,"mat_ho_so","open",true],["tc",20,"mat_ho_so","open",true]]', s1);
    await p.evaluate(async () => { await st.doc('inventory_items_gieogieo/cup').set({ name: 'Ly', currentStock: 90, stockManaged: true }); await huy({ businessDate: DAY, id: 'bc2' }); });
    kiem('B hồ sơ trở lại: huỷ lần nữa không tự cộng, không thêm dòng', (await sl()).length === 2 && await p.evaluate(async () => (await doc('inventory_items_gieogieo/cup')).currentStock) === 90, await sl());
  }
  {
    const p = await nap({ tra: { A: tem(100, 1) } });
    const r = await p.evaluate(async () => {
      const P = firebase.firestore.Firestore.prototype, D = firebase.firestore.DocumentReference.prototype, g = P.runTransaction, s = D.set, U = UnitEngine, o = {};
      const hong = b => { P.runTransaction = b ? () => Promise.reject(new Error('mất mạng thử')) : g; D.set = b ? () => Promise.reject(new Error('mất mạng thử')) : s; };
      const dong = id => ({ itemId: 'tra', qty: 0, kind: 'mat_ho_so', note: id });
      hong(true); o.ghi1 = await U.anomaly.log('thu_1', dong('a')); o.cho = Object.keys(JSON.parse(localStorage.getItem('gieo_cho_lech_gg01')));
      o.chot = await U.sale.syncStock().then(() => 'xong', e => e.message); hong(false);
      o.chot2 = await U.sale.syncStock().then(() => 'xong', e => e.message); o.con = localStorage.getItem('gieo_cho_lech_gg01'); o.d1 = (await doc('stock_anomalies_gieogieo/thu_1')).status;
      await st.doc('stock_anomalies_gieogieo/thu_1').update({ status: 'resolved' });
      o.ghi2 = await U.anomaly.log('thu_1', dong('b'), { moi: true }); o.d2 = await doc('stock_anomalies_gieogieo/thu_1').then(x => [x.status, x.note]);
      return o;
    });
    kiem('C Sổ lệch ghi lỗi: giữ trên máy, chưa cho chốt ngày; có mạng thì tự ghi lại', r.ghi1 === false && r.cho.join() === 'thu_1' && /Sổ lệch/.test(r.chot) && r.chot2 === 'xong' && r.con === '{}' && r.d1 === 'open', r);
    kiem('C dòng Quản lý đã xử lý không bị mở lại', r.ghi2 === true && r.d2.join() === 'resolved,a', r);
  }

  // ── Dự báo: gom lượng bán theo giờ từ bill mới + sổ cũ ──
  {
    const p = await nap({ tc: { L: { ...tem(5000, 1), han: 0 } }, tra: { A: { ...tem(5000, 1), han: 0 } } });
    const lui = n => new Date(Date.parse(DAY + 'T12:00:00Z') - n * 86400000).toISOString().slice(0, 10);
    const bill = (day, gio, q, huy) => ({ gui: 'g' + day + gio, ngay: day, luc: Date.parse(day + 'T' + gio + ':20:00+07:00'), tong: 1, trangThai: huy ? 'huy' : 'xong', truKho: { btp: { tc: { L: q } }, nl: { tra: { A: 5 } } }, ...(huy ? { huy: { luc: Date.parse(day + 'T21:00:00+07:00') } } : {}) });
    const dat = (day, ds) => rest('PUT', 'orders_gieogieo/' + day.replace(/-/g, '/'), Object.fromEntries(ds.map((b, i) => ['b' + i, b])));
    await dat(lui(1), [bill(lui(1), '09', 100), bill(lui(1), '15', 60), bill(lui(1), '16', 40, true)]);
    await dat(lui(6), [bill(lui(6), '10', 80)]);
    await p.evaluate(async ([d8, d7]) => {
      await st.doc('prep_transactions_gieogieo/cu1').set({ prepId: 'tc', type: 'CONSUMPTION', qty: -50, businessDate: d8, createdAt: d8 + 'T03:00:00Z' });      // app cũ, 10 giờ
      await st.doc('ledger_day_summaries_gieogieo/prep_' + d7).set({ v: 1, kind: 'prep', date: d7, h: Array.from({ length: 24 }, (_, i) => i === 9 || i === 18 ? 50 : 0), prep: [{ p: 'tc', c: 90 }] });
    }, [lui(8), lui(7)]);
    const doc = () => p.evaluate(async ds => { const r = await UnitEngine.sale.daySums(ds); return { btp: r.btp.map(x => [x.q.tc || null, x.approx]), nl: r.nl.map(x => x.q.tra || null) }; }, [lui(8), lui(7), lui(6), lui(1)]);
    const r = await doc();
    kiem('dự báo: gom đúng bill mới, bỏ bill huỷ, đọc được ngày của app cũ', JSON.stringify(r.btp) === '[[{"10":50},false],[{"9":45,"18":45},true],[{"10":80},false],[{"9":100,"15":60},false]]' && JSON.stringify(r.nl) === '[null,null,{"10":5},{"9":5,"15":5}]', r);
    await ngu(500);
    const luu = await p.evaluate(async () => (await coll('ledger_day_summaries_gieogieo')).map(d => d.id).filter(i => /^ban_/.test(i)).sort());
    kiem('dự báo: chỉ lưu ngày đã chốt (quá 3 ngày), không lưu bản ước', luu.join() === ['ban_' + lui(8), 'ban_' + lui(6)].join(), luu);
    await rest('DELETE', 'orders_gieogieo');
    const r2 = await (await may()).evaluate(async d => (await UnitEngine.sale.daySums([d])).btp[0].q, lui(6));
    kiem('dự báo: máy sau dùng lại bản đã lưu', JSON.stringify(r2) === '{"tc":{"10":80}}', r2);
  }

  // ── Huỷ lô BTP lúc mất hồi đáp: ghi đúng một lần, không báo nhầm «máy khác vừa dùng bớt» ──
  {
    const lan = { fullName: 'Lan', id: 'l' };
    const huyLo = (p, qty, con) => p.evaluate(async ([qty, con, staffEmp]) => { try { await UnitEngine.prep.discardByLots({ id: 'tc', name: 'Trân châu', unit: 'g' }, { qty, lines: [{ batchId: 'L', batchCode: 'M4', qty, con }], reason: 'đổ', totalCost: 0, ingredientBreakdown: [], weighings: {}, staffEmp }); return 'xong'; } catch (e) { return 'lỗi: ' + e.message; } }, [qty, con, lan]);
    const xem = async p => ({ rt: (await kho('tc')).L?.unitBase ?? null, ...await p.evaluate(async () => ({ lo: (await doc('prep_batches_gieogieo/L')).qtyRemaining, ton: (await doc('prep_items_gieogieo/tc')).currentStock, dong: (await coll('prep_transactions_gieogieo')).filter(x => x.type === 'WASTE').length })) });
    const bay = async port => { await nap({ tc: { L: tem(500, 4) } }); const p = await may(port); await p.evaluate(async () => { await st.doc('prep_items_gieogieo/tc').update({ currentStock: 500 }); await st.doc('prep_batches_gieogieo/L').update({ qtyRemaining: 500 }); }); return p; };
    const DS = /documents:(commit|batchGet|runQuery)|\/Listen\//;
    // Máy chủ đã ghi nhưng hồi đáp không về; `matHan`: sau đó mất mạng luôn cho tới khi gọi noi()
    const matHoiDap = async (p, matHan) => { let da = false, mat = false;
      await p.route(DS, async r => { if (mat) return r.abort(); if (!da && /:commit/.test(r.request().url())) { da = true; if (matHan) mat = true; await r.fetch(); return r.abort(); } return r.continue(); });
      return async () => { await p.unroute(DS); }; };
    const dung = (x, con) => x.rt === (con || null) && x.lo === con && x.ton === con && x.dong === 1;
    {
      const p = await bay(); await matHoiDap(p); const kq = await huyLo(p, 200, 500), x = await xem(p);
      kiem('huỷ lô, mất hồi đáp: báo xong, trừ một lần, máy bán khớp sổ', kq === 'xong' && dung(x, 300), { kq, x });
    }
    {
      const p = await bay(); await matHoiDap(p); const kq = await huyLo(p, 500, 500), x = await xem(p);
      kiem('bỏ hết lô, mất hồi đáp: báo xong, lô rời khỏi máy bán', kq === 'xong' && dung(x, 0), { kq, x });
    }
    {
      const p = await bay(), noi = await matHoiDap(p, true); const l1 = await huyLo(p, 200, 500); await noi(); const l2 = await huyLo(p, 200, 500), x = await xem(p);
      kiem('mất mạng ngay sau khi ghi, bấm lại: báo xong, vẫn chỉ trừ một lần', /^lỗi/.test(l1) && l2 === 'xong' && dung(x, 300), { l1, l2, x });
      const l3 = await huyLo(p, 200, 300), y = await xem(p);
      kiem('huỷ thêm lượt mới cùng số: là lượt riêng, trừ tiếp', l3 === 'xong' && y.lo === 100 && y.rt === 100 && y.dong === 2, { l3, y });
    }
    {
      const px = proxy(EMU); await px.nghe(); const p = await bay(px.port); await p.evaluate(() => { db.ref('active_units_gieogieo/tc').on('value', () => {}); }); await ngu(500);
      px.chanVe = true; const cho = huyLo(p, 200, 500);
      for (let i = 0; i < 60 && (await kho('tc')).L.unitBase !== 300; i++) await ngu(100);
      px.ngat(); await ngu(200); px.noi(); const kq = await Promise.race([cho, ngu(20000).then(() => 'treo')]), x = await xem(p);
      kiem('mất hồi đáp ở kho bán: thử lại không trừ lần hai, tồn khớp', kq === 'xong' && dung(x, 300), { kq, x }); px.dong();
    }
    {
      const p = await bay(); await p.evaluate(() => st.doc('prep_batches_gieogieo/L').update({ qtyRemaining: 100, unitBase: 100 })); const kq = await huyLo(p, 200, 500), x = await xem(p);
      kiem('máy khác dùng bớt thật: vẫn chặn, không ghi gì', /máy khác vừa dùng bớt/.test(kq) && x.dong === 0 && x.rt === 500 && x.lo === 100, { kq, x });
    }
  }

  // ── 12. Review lần 8: huỷ lô đang bán, hạn chưa biết ──
  {
    const hai = async (them) => {
      const p = await nap({ tc: { U: tem(35, 1), P: tem(165, 2) } });
      await p.evaluate(async them => {
        await st.doc('prep_items_gieogieo/tc').update({ currentStock: 200 });
        for (const [k, q] of [['U', 35], ['P', 165]]) await st.doc('prep_batches_gieogieo/' + k).update(Object.assign({ qtyRemaining: q }, (them || {})[k] || {}));
      }, them || null);
      return p;
    };
    const ban20 = (p, id, q) => p.evaluate(([id, q]) => ban({ id, total: 1, needPrep: { tc: q } }), [id, q || 20]);
    const huyU = (p, qty, con) => p.evaluate(async ([qty, con]) => {
      try { const r = await UnitEngine.prep.discardByLots({ id: 'tc', name: 'Trân châu', unit: 'g' }, { qty, lines: [{ batchId: 'U', batchCode: 'M1', qty, con }], reason: 'đổ', totalCost: qty * 10, ingredientBreakdown: [], weighings: {}, staffEmp: { id: 'e1', fullName: 'Lan' } }); return { qty: r && r.qty }; }
      catch (e) { return { loi: e.message }; }
    }, [qty, con]);
    const xem = async p => {
      const rt = (await kho('tc')) || {}, fsx = await p.evaluate(async () => ({ U: await doc('prep_batches_gieogieo/U'), P: await doc('prep_batches_gieogieo/P'), ton: (await doc('prep_items_gieogieo/tc')).currentStock, huy: (await coll('prep_transactions_gieogieo')).filter(x => x.type === 'WASTE') }));
      return { U: rt.U ? rt.U.unitBase : null, khoaU: !!(rt.U && rt.U.discardPending), P: rt.P ? rt.P.unitBase : null, soU: fsx.U.qtyRemaining, ttU: fsx.U.status, ton: fsx.ton, huy: fsx.huy.map(x => -x.qty), tien: fsx.huy.map(x => x.totalCost) };
    };
    const dongBo = p => p.evaluate(async () => { await UnitEngine.sale.syncStock({ preps: ['tc'] }); });

    { const p = await hai(); await ban20(p, 'bill_81_a'); const kq = await huyU(p, 35, 35); await dongBo(p); const x = await xem(p);
      kiem('8-1 bán xong bỏ lô ngay: chỉ ghi 15g còn thật, lô về 0, không mất phần bán', kq.qty === 15 && x.U === null && x.P === 165 && x.soU === 0 && x.ttU === 'discarded' && x.ton === 165 && JSON.stringify(x.huy) === '[15]' && x.tien[0] === 150, { kq, x }); }
    { const p = await hai(); await ban20(p, 'bill_81_b', 35); const kq = await huyU(p, 35, 35); await dongBo(p); const x = await xem(p);
      kiem('8-1 lô vừa bán hết mà còn bấm bỏ: ghi 0, không âm', kq.qty === 0 && !x.huy.length && !(x.U < 0) && x.P === 165 && x.soU === 0 && x.ton === 165, { kq, x }); }
    { const p = await hai(), q = await may(); await ban20(p, 'bill_81_c'); const kq = await Promise.all([huyU(p, 35, 35), huyU(q, 35, 35)]); await dongBo(p); const x = await xem(p);
      kiem('8-1 hai máy cùng bấm bỏ: một dòng hủy 15g', x.huy.length === 1 && x.huy[0] === 15 && x.U === null && x.P === 165 && x.ton === 165, { kq, x }); }
    { const p = await hai(); await ban20(p, 'bill_81_d'); const kq = await huyU(p, 10, 35); const y = await xem(p); await ban20(p, 'bill_81_e', 5); await dongBo(p); const x = await xem(p);
      kiem('8-1 bỏ một phần: trừ đúng 10g, lô mở khoá và còn bán tiếp được', kq.qty === 10 && y.U === 5 && !y.khoaU && x.U === 0 && x.P === 165 && x.ton === 165, { kq, y, x }); }
    { const p = await hai(); await ban20(p, 'bill_81_f'); const kq = await huyU(p, 30, 35); const x = await xem(p);
      kiem('8-1 bỏ một phần nhiều hơn số còn thật: chặn, không ghi, lô không bị khoá', /chỉ còn 15/.test(kq.loi || '') && !x.huy.length && x.U === 15 && !x.khoaU, { kq, x }); }
    {
      // 8-2: ghi sổ được nhưng máy bán chưa trừ (các lượt cập nhật tồn nhanh sau khi khoá đều lỗi)
      const p = await hai();
      await p.evaluate(() => {
        window.soTx = 0; window.gocRef = db.ref.bind(db);
        const boc = r => new Proxy(r, { get(t, k) { if (k === 'child') return id => boc(t.child(id)); if (k === 'transaction') return (...a) => (++window.soTx > 1 ? Promise.reject(new Error('mất mạng')) : t.transaction(...a)); const v = t[k]; return typeof v === 'function' ? v.bind(t) : v; } });
        db.ref = path => (path === 'active_units_gieogieo/tc' ? boc(window.gocRef(path)) : window.gocRef(path));
      });
      const kq = await huyU(p, 35, 35); const a = await xem(p);
      kiem('8-2 máy bán chưa trừ được: sổ đã ghi, lô đứng ngoài FIFO', a.huy[0] === 35 && a.U === 35 && a.khoaU, { kq, a });
      const q = await may(); await ban20(q, 'bill_82_a'); const b = await xem(q);
      kiem('8-2 bán trong lúc chờ: lấy lô khác, không lấy lô đã ghi huỷ', b.U === 35 && b.P === 145, b);
      await dongBo(q); await dongBo(q); const c = await xem(q);
      kiem('8-2 mở lại app, đồng bộ hai lần: một dòng hủy, U 0, P 145, sổ khớp', c.U === null && c.P === 145 && c.soU === 0 && c.huy.length === 1 && c.ton === 145, c);
    }
    { const p = await hai(); await ban20(p, 'bill_81_g', 35);
      const kq = await p.evaluate(async () => (await UnitEngine.prep.discardByLots({ id: 'tc', name: 'Trân châu', unit: 'g' }, { qty: 200, lines: [{ batchId: 'U', batchCode: 'M1', qty: 35, con: 35 }, { batchId: 'P', batchCode: 'M2', qty: 165, con: 165 }], reason: 'đổ', totalCost: 2000, ingredientBreakdown: [], weighings: {}, staffEmp: { fullName: 'Lan', id: 'l' } })));
      await dongBo(p); const x = await xem(p), lo = await p.evaluate(async () => (await doc('prep_batches_gieogieo/U')));
      kiem('8-1 huỷ hai lô, một lô vừa bán hết: sổ lô đó cũng về 0 / hết', kq.qty === 165 && x.U === null && x.P === null && lo.qtyRemaining === 0 && lo.status === 'used_up' && x.huy.join() === '165' && x.ton === 0, { kq, x, lo }); }
    {
      // 8-2: bấm huỷ lúc mất mạng tới máy bán → báo ngay, không treo màn, không khoá lô
      const px = proxy(EMU); await px.nghe(); await hai(); const p = await may(px.port);
      await p.evaluate(async () => { await new Promise(r => db.ref('active_units_gieogieo/tc').on('value', r)); await new Promise(r => db.ref('.info/connected').on('value', s => s.val() && r())); });
      px.ngat(); await ngu(600);
      const kq = await Promise.race([huyU(p, 35, 35), ngu(9000).then(() => 'treo')]);
      px.noi(); await ngu(3000); const x = await xem(p);
      kiem('8-2 bấm huỷ lúc mất mạng: báo lỗi ngay, không ghi, không khoá lô', kq !== 'treo' && /mất mạng/i.test(kq.loi || '') && !x.huy.length && x.U === 35 && !x.khoaU, { kq, x }); px.dong();
    }
    {
      // 8-2: mạng còn nối nhưng không thông (không có hồi đáp) → hết hạn chờ thì báo, nối lại không để lô bị khoá
      const px = proxy(EMU); await px.nghe(); await hai(); const p = await may(px.port);
      await p.evaluate(async () => { await new Promise(r => db.ref('active_units_gieogieo/tc').on('value', r)); });
      await ngu(500); px.chanVe = true;
      const kq = await Promise.race([huyU(p, 35, 35), ngu(25000).then(() => 'treo')]);
      px.ngat(); await ngu(300); px.noi(); await ngu(4000); const x = await xem(p);
      kiem('8-2 mạng không thông: hết hạn chờ thì báo, không ghi, nối lại lô được mở', kq !== 'treo' && /mất mạng/i.test(kq.loi || '') && !x.huy.length && x.U === 35 && !x.khoaU, { kq, x }); px.dong();
    }
    {
      // 8-3: lô hạn theo giờ thiếu giờ hết hạn
      const mai = new Date(Date.now() + 3600000).toISOString();
      const p = await hai({ U: { shelfLifeType: 'hours', shelfLifeHours: 2, expiresAt: null }, P: { shelfLifeType: 'hours', shelfLifeHours: 2, expiresAt: mai } });
      await ban20(p, 'bill_83_a'); const x = await kho('tc');
      kiem('8-3 lô thiếu giờ hết hạn không được tự trừ, lấy lô đã rõ hạn', x.U.unitBase === 35 && x.P.unitBase === 145, x);
      const q = await hai({ U: { shelfLifeType: 'hours', shelfLifeHours: 2, expiresAt: null }, P: { shelfLifeType: 'hours', shelfLifeHours: 2, expiresAt: mai } });
      await rest('PUT', 'active_units_gieogieo/tc/U/han', 0); await ngu(300); await ban20(q, 'bill_83_b');
      kiem('8-3 máy bán còn mang dữ liệu cũ «không hạn»: vẫn theo hồ sơ (chưa biết)', (await kho('tc')).U.unitBase === 35, await kho('tc'));
      const r = await q.evaluate(async () => UnitEngine.sale.syncStock());
      kiem('8-3 đồng bộ vẫn báo lô thiếu hạn để kiểm', r.thieuHan.some(t => t.unitId === 'U'), r.thieuHan);
      const s = await hai({ U: { shelfLifeType: 'hours', shelfLifeHours: 0, expiresAt: null } });
      await ban20(s, 'bill_83_c');
      kiem('8-3 loại «theo giờ» chưa đặt số giờ: coi như không áp dụng hạn, vẫn bán', (await kho('tc')).U.unitBase === 15, await kho('tc'));
    }
  }

  await br.close(); web.close();
  console.log('\n' + dat + ' đạt, ' + loi + ' hỏng');
  process.exit(loi ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
