'use strict';
// RÀ LỖI LIÊN ĐỚI sau đợt «số đếm = tồn tổng» + Engine 2 v6 (chủ dự án yêu cầu 05/12). Đối chiếu bằng SỐ, không bằng mắt:
//  A. Sổ Bánh Flan THẬT (xuất 01–05/12, tests/lib/flan_ledger_05-12.json): chuỗi resultingStock khớp, -4 đúng như chủ dự án thấy.
//  B. Mã THẬT của quanlygieo (trích nguyên văn): biến động ròng từng ngày = đúng chênh tồn cuối ngày (LOC_SET không lọt vào).
//  C. Mô phỏng 600 chuỗi bán / đếm ngẫu nhiên qua mã POS thật: sau mỗi lần đếm tồn == số đếm; gọi lại cùng lượt không cộng đúp.
//  D. Ma trận nguyên nhân × chiều × cỡ lệch: POS ghi → Engine 2 v6 phân loại đúng (hai bên không lệch luật).
//  E. Dây nối trigger Functions → hàng đợi count_review (chỉ dòng đếm MỚI, không dính dòng ADJUSTMENT khác).
const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = p => path.join(__dirname, '..', p);
const posSrc = fs.readFileSync(root('js/posgieo/pos_shift_closing.v3.js'), 'utf8');
const qlSrc = fs.readFileSync(root('quanlygieo.html'), 'utf8');
const E = require('../unit_engine2_v1'), { create, countVarClass } = require('../unit_engine2_store_v6'), { makeFake } = require('./lib/fakefb');

function extractFn(src, name) {
  const i = src.indexOf('function ' + name + '('); assert(i >= 0, 'không thấy hàm ' + name);
  let d = 0, j = src.indexOf('{', i);
  for (let k = j; k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}' && --d === 0) return src.slice(i, k + 1); }
  throw Error('hàm không đóng: ' + name);
}
const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// Kho giả có KẾ TOÁN thật: apply cộng qty vào tồn, txId chống đúp như UnitEngine.
function makePOS({ stock0, prior = false }) {
  const st = { flan: stock0 }, seen = new Set(), rows = [], toasts = [];
  const items = { flan: { id: 'flan', name: 'Bánh Flan', unit: 'cái', trackingMode: 'none' } };
  const fstore = { collection() { return {
    doc(id) { return { async get() { return { exists: !!items[id], data: () => ({ currentStock: st[id] }) }; } }; },
    where() { const q = { where() { return q; }, limit() { return q; }, async get() { return { empty: !prior }; } }; return q; } }; } };
  const ctx = { console, fstore, shiftState: { businessDate: '2026-12-05' }, KHO_ITEMS_CACHE: Object.values(items), toast: m => toasts.push(m), round2: x => Math.round(x * 100) / 100,
    escHtmlPos: s => String(s), document: { getElementById: () => null }, vnDate: () => new Date(), _handoverCloseState: [], _handoverOpenState: [], _shiftInventoryCountStatePOS: { lines: [] }, _kcStep: {},
    UnitEngine: { classify: { isTemTracked: it => it.trackingMode === 'unit' }, ledger: { apply: async a => { if (a.txId && seen.has(a.txId)) return { alreadyApplied: true };
      if (a.txId) seen.add(a.txId); st[a.itemId] += a.qty; rows.push(a); } } } };
  ctx.window = ctx; vm.createContext(ctx); vm.runInContext(posSrc, ctx); vm.runInContext("shiftState.businessDate = '2026-12-05'", ctx);
  return { ctx, st, rows, toasts, run: c => vm.runInContext(c, ctx), setLines(ls) { ctx.__l = ls; vm.runInContext('_handoverCloseState = __l', ctx); } };
}

(async () => {
  // ── A. Sổ thật ────────────────────────────────────────────────────────────────────────────────────────────
  const real = JSON.parse(fs.readFileSync(path.join(__dirname, 'lib/flan_ledger_05-12.json'), 'utf8')), tx = real.tx;
  let bal = tx[0].resultingStock - tx[0].qty;
  for (const t of tx) { if (t.type !== 'LOC_SET') bal += t.qty; assert.strictEqual(bal, t.resultingStock, 'chuỗi tồn đứt ở ' + t.createdAt); }
  assert.strictEqual(bal, -4); assert.strictEqual(real.item.currentStock, -4);
  console.log('ok A. sổ Bánh Flan thật: 33 dòng, chuỗi resultingStock liền mạch, tồn cuối = -4 (đúng điều chủ dự án thấy)');

  // ── B. Mã thật quanlygieo: biến động ròng / ngày ───────────────────────────────────────────────────────────
  const qctx = { Math, Number, String, Object, Array }; vm.createContext(qctx);
  vm.runInContext(['txConsumedQty', 'thChuanType', 'thGomLedger', '_expSummarizeStockTx'].map(n => extractFn(qlSrc, n)).join('\n') + "\nvar TH_TYPES=['CONSUMPTION','WASTE','RECEIVING','ADJUSTMENT','TRANSFER','LOC_SET'];", qctx);
  const sum = vm.runInContext('_expSummarizeStockTx', qctx)(tx), byDay = {};
  for (const t of tx) { byDay[t.businessDate] = byDay[t.businessDate] || { first: null, last: null }; const d = byDay[t.businessDate]; if (d.first === null) d.first = t.resultingStock - (t.type === 'LOC_SET' ? 0 : t.qty); d.last = t.resultingStock; }
  for (const [day, d] of Object.entries(byDay)) assert.strictEqual(sum[day].YwwwtPNTmd0OedqUazID.net, d.last - d.first, 'net ngày ' + day + ' ≠ chênh tồn cuối ngày');
  const gom = vm.runInContext('thGomLedger', qctx)(tx)['YwwwtPNTmd0OedqUazID'];
  assert(Object.values(gom).every(o => o.ADJUSTMENT === 0 && o.RECEIVING >= 0), 'LOC_SET không rơi vào ADJUSTMENT');
  assert.strictEqual(Object.values(gom).reduce((s, o) => s + o.CONSUMPTION, 0), tx.filter(t => t.type === 'CONSUMPTION').reduce((s, t) => s - t.qty, 0), 'tổng tiêu hao theo ngày = tổng dòng bán');
  console.log('ok B. quanlygieo (mã thật): biến động ròng từng ngày = chênh tồn cuối ngày; LOC_SET không lọt vào net / ADJUSTMENT');

  // ── C. Mô phỏng ngẫu nhiên qua mã POS thật ─────────────────────────────────────────────────────────────────
  const rnd = mulberry(5122026); let counts = 0, retries = 0, skipped = 0, chan = 0;
  const causes6 = ['khach_khong_lay', 'tang_nhan_vien', 'hong_het_han', 'hang_ve_chua_ghi', 'ban_nham_mon', 'khac'];
  for (let n = 0; n < 600; n++) {
    const p = makePOS({ stock0: Math.round(rnd() * 80 - 10), prior: rnd() < 0.8 });
    for (let day = 0; day < 6; day++) {
      p.st.flan += -Math.floor(rnd() * 10);                        // bán trong ngày
      if (rnd() < 0.3) p.st.flan += Math.floor(rnd() * 24);        // nhập hàng
      const counted = Math.max(0, p.st.flan + Math.round(rnd() * 8 - 4)), book = p.st.flan;
      const l = { itemId: 'flan', itemName: 'Bánh Flan', unit: 'cái' };
      p.setLines([l]);
      if (day === 0 || rnd() < 0.5) { await p.run('kcLoadTotalBooksPOS')([l]); }   // có khi quên nạp sổ: hàm phải tự tra
      l.bookQty = book;
      const seed = 's' + n + '_' + day, emp = { fullName: 'A', id: 'e1' }, pick = () => { l.cause = causes6[Math.floor(rnd() * 6)]; l.causeNote = 'ghi chú đủ dài'; };
      if (p.run('kcNeedCausePOS')(l, counted)) pick();
      let ok = await p.run('kcApplyTotalCountsPOS')('hc', [{ l, counted }], emp, seed);
      if (!ok) { assert(p.toasts.some(m => /nguyên nhân/.test(m)), 'bị chặn mà không báo nhân viên'); assert.strictEqual(p.st.flan, book, 'chặn mà vẫn đổi tồn'); chan++;
        pick(); ok = await p.run('kcApplyTotalCountsPOS')('hc', [{ l, counted }], emp, seed); }      // nhân viên chọn nguyên nhân rồi bấm lại
      assert.strictEqual(ok, true, 'đã chọn nguyên nhân mà vẫn bị chặn'); assert.strictEqual(p.st.flan, counted, `tồn sau đếm ≠ số đếm (n=${n} ngày ${day})`); counts++;
      const before = p.rows.length; await p.run('kcApplyTotalCountsPOS')('hc', [{ l, counted }], emp, seed);      // bấm lần hai / mạng chập chờn
      assert.strictEqual(p.st.flan, counted, 'gọi lại cùng lượt làm đổi tồn'); retries++; if (p.rows.length === before) skipped++;
    }
  }
  console.log(`ok C. ${counts} lần đếm ngẫu nhiên: tồn sau đếm = số đếm 100%; ${retries} lần gọi lại cùng lượt → không cộng đúp (${skipped} không ghi thêm dòng); ${chan} lần bị chặn vì chưa chọn nguyên nhân → báo nhân viên, KHÔNG đổi tồn, chọn xong ghi được`);

  // ── D. Ma trận POS → Engine 2 ─────────────────────────────────────────────────────────────────────────────
  const causes = ['khach_khong_lay', 'tang_nhan_vien', 'hong_het_han', 'hang_ve_chua_ghi', 'ban_nham_mon', 'khac'], dir = { khach_khong_lay: '+', tang_nhan_vien: '-', hong_het_han: '-', hang_ve_chua_ghi: '+', ban_nham_mon: '±', khac: '±' };
  let cells = 0;
  for (const c of causes) for (const sign of [1, -1]) for (const size of [2, 12]) {
    const p = makePOS({ stock0: 30, prior: true }), l = { itemId: 'flan', itemName: 'Bánh Flan', unit: 'cái', firstBase: false, bookQty: 30, cause: c, causeNote: 'ghi chú đủ dài' };
    p.setLines([l]); const counted = 30 + sign * size;
    assert.strictEqual(await p.run('kcApplyTotalCountsPOS')('hc', [{ l, counted }], { fullName: 'A', id: 'e1' }, 'm'), true);
    const row = { ...p.rows[0].meta, qty: p.rows[0].qty, type: 'ADJUSTMENT' }, v = countVarClass(row);
    const huongDung = dir[c] === '±' || (dir[c] === '+' && sign > 0) || (dir[c] === '-' && sign < 0), explained = huongDung && c !== 'khac';
    assert.strictEqual(row.varianceExplained, explained, `POS: ${c} ${sign * size}`);
    const expect = !explained ? 'unexplained' : size / 30 > 0.25 ? 'explained_large' : 'explained';
    assert.strictEqual(v.verdict, expect, `Engine 2: ${c} ${sign * size} → ${v.verdict}`); cells++;
  }
  console.log(`ok D. ${cells} ô ma trận (6 nguyên nhân × ± × nhỏ/lớn): POS ghi và Engine 2 v6 phân loại khớp nhau`);

  // ── E. Dây nối trigger Functions ───────────────────────────────────────────────────────────────────────────
  {
    const ROOT = E.rootPath('gg01'), f = makeFake({ fs: { [ROOT]: { enabled: true, mode: 'active', protocolVersion: 1, fleetConfirmed: true, fromDate: '2026-12-01', settingsRevision: 1 } } });
    const { createEngine2Worker } = require('../functions/automation/engine2.js');
    const w = createEngine2Worker({ db: f.fstore, rt: {}, FieldValue: {}, documentId: '__name__', now: () => Date.parse('2026-12-05T15:00:00Z') });
    const cnt = { type: 'ADJUSTMENT', countVariance: true, itemId: 'flan', businessDate: '2026-12-05', qty: 2 };
    const has = id => !!f.FS[ROOT + '/requests/' + E.key('count_review', id)];
    await w.source('gg01', 'stock_transactions', 'c1', null, cnt); assert(has('c1'), 'dòng đếm mới phải xếp việc');
    await w.source('gg01', 'stock_transactions', 'c2', cnt, { ...cnt, note: 'sửa' }); assert(!has('c2'), 'dòng đã có trước (sửa) không xếp lại');
    await w.source('gg01', 'stock_transactions', 'c3', null, { ...cnt, countVariance: false }); assert(!has('c3'), 'ADJUSTMENT thường không xếp');
    await w.source('gg01', 'stock_transactions', 'c4', null, { ...cnt, type: 'WASTE' }); assert(!has('c4'), 'loại khác không xếp');
    console.log('ok E. trigger stock_transactions → chỉ dòng đếm MỚI mới xếp việc count_review');
  }
  console.log('ALL PASS');
})().catch(e => { console.error('FAIL', e); process.exit(1); });
