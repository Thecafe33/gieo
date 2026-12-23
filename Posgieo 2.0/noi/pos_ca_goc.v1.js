// FILE SINH TỰ ĐỘNG bởi tools/noi_kho/trich_ca.js — KHÔNG sửa tay. Nguyên văn từ posgieo.html và js/posgieo/.
window.PosCa = function (ctx) {
var fstore = ctx.fstore, db = ctx.db, UnitEngine = ctx.UnitEngine, vnDate = ctx.vnDate, toast = ctx.toast,
  toastAutoReport = ctx.toast, firebase = ctx.firebase, orders = [], shiftState = { businessDate: null, opening: null, closing: null },
  KHO_ITEMS_CACHE = [], warmHandoverWeighPOS = async function () {}, loadEmployeeShiftsTodayCache = async function () {},
  ensureKhoItemsPOS = async function () { KHO_ITEMS_CACHE = ctx.getItems(); }, ensurePrepVesselsPOS = async function () {},
  POSTemPrinter = { printPrepBatchLabel: async function () { return false; }, printOpenLabel: async function () { return false; } };
// ── js/posgieo/pos_expiry.v1.js
var PREP_EXTEND_HOURS = 24;
// ── js/posgieo/pos_expiry.v1.js
function prepLotExpired(b, nowMs, today) {
  if (!b || b.shelfLifeType === 'none') return false;
  if (b.shelfLifeType === 'endOfDay') return !!b.businessDate && b.businessDate < today;   // hết hạn khi đóng ngày
  const t = b.expiresAt ? Date.parse(b.expiresAt) : NaN;
  return Number.isFinite(t) && t <= nowMs;
}
// ── js/posgieo/pos_expiry.v1.js
function expiryCheckLines(batches, containers, nowMs, today, opts) {
  const o = opts || {};
  const until = o.expiredOnly ? nowMs : (Number.isFinite(o.untilMs) ? o.untilMs : Date.parse(today + 'T23:59:59.999+07:00'));
  const out = [];
  (batches || []).forEach(b => {
    if (!b || b.status !== 'active' || !b.shelfLifeType || b.shelfLifeType === 'none') return;
    const left = Number(b.qtyRemaining);
    if (!(left > 0.005)) return;
    if (b.shelfLifeType === 'endOfDay') { if (!prepLotExpired(b, nowMs, today)) return; }
    else { const t = Date.parse(b.expiresAt || ''); if (!Number.isFinite(t) || t > until) return; }
    out.push({ kind: 'prep', id: b.id, name: b.prepName || '', code: b.batchCode || '', unit: b.unit || '', left: round2(left),
      expiresAt: b.expiresAt || null, endOfDay: b.shelfLifeType === 'endOfDay', expired: prepLotExpired(b, nowMs, today),
      extendable: b.shelfLifeType !== 'endOfDay', ref: b });
  });
  (containers || []).forEach(c => {
    if (!c || c.status !== 'open') return;
    const t = Date.parse(c.expiresAt || '');
    if (!Number.isFinite(t) || t > until) return;
    const left = Number(c.unitBase);
    out.push({ kind: 'item', id: c.id, name: c.itemName || '', code: c.code || '', unit: c.unit || '', left: Number.isFinite(left) ? round2(left) : null,
      expiresAt: c.expiresAt, endOfDay: false, expired: t <= nowMs, extendable: true, ref: c });
  });
  const at = x => x.endOfDay ? 0 : (Date.parse(x.expiresAt || '') || 0);
  return out.sort((a, b) => at(a) - at(b));
}
// ── js/posgieo/pos_expiry.v1.js
function expiryExtendTo(expiresAt, nowMs) {
  const t = Date.parse(expiresAt || '');
  return new Date(Math.max(nowMs, Number.isFinite(t) ? t : 0) + PREP_EXTEND_HOURS * 3600000).toISOString();
}
// ── js/posgieo/pos_expiry.v1.js
var _expWatchPrep = [];
// ── js/posgieo/pos_expiry.v1.js
async function loadExpiryCheckLinesPOS(opts) {
  const [bs] = await Promise.all([fstore.collection('prep_batches_gieogieo').where('status', '==', 'active').get(), loadOpenContainers()]);
  _expWatchPrep = bs.docs.map(d => ({ id: d.id, ...d.data() }));
  return expiryCheckLines(_expWatchPrep, STOCK_OPEN_LIST, Date.now(), posDateKey(), opts);
}
// ── js/posgieo/pos_expiry.v1.js
function fmtPrepTime(iso) { const d = iso ? vnDate(iso) : null; if (!d || isNaN(d)) return '—'; const p = n => String(n).padStart(2, '0'); return p(d.getHours()) + ':' + p(d.getMinutes()) + ' ' + p(d.getDate()) + '/' + p(d.getMonth() + 1); }
// ── js/posgieo/pos_expiry.v1.js
function _expSyncCaches(kind, id, patch) {
  const lists = kind === 'prep' ? [PREP_BATCHES_CACHE_POS, _expWatchPrep] : [STOCK_OPEN_LIST];
  lists.forEach(l => (l || []).forEach((x, j) => { if (x.id === id) l[j] = { ...x, ...patch }; }));
}
// ── js/posgieo/pos_expiry.v1.js
async function prepExtendLotPOS(b, who, source) {
  if (b.shelfLifeType === 'endOfDay') throw new Error('Loại hết hạn cuối ngày không được gia hạn');
  const to = expiryExtendTo(b.expiresAt, Date.now());
  const ext = { at: vnDate().toISOString(), by: who.fullName || '', byId: who.id || '', from: b.expiresAt || null, to, source: source || 'pos' };
  await UnitEngine.batches.annotate(b.id, { expiresAt: to, expiryExtensions: firebase.firestore.FieldValue.arrayUnion(ext) });
  const nb = { ...b, expiresAt: to, expiryExtensions: [...(b.expiryExtensions || []), ext] };
  _expSyncCaches('prep', b.id, { expiresAt: to, expiryExtensions: nb.expiryExtensions });
  try { if (await POSTemPrinter.printPrepBatchLabel(nb, 1) === false) toast('⚠️ Đã gia hạn — chưa in được tem gia hạn, in lại ở màn Chế biến'); else toast('✅ Đã gia hạn tới ' + fmtPrepTime(to) + ' — dán tem gia hạn lên khay'); }
  catch (e) { toast('⚠️ Đã gia hạn — chưa in được tem gia hạn'); }
}
// ── js/posgieo/pos_expiry.v1.js
async function nlExtendOpenUnitPOS(c, who, source) {
  const to = expiryExtendTo(c.expiresAt, Date.now());
  const ext = { at: vnDate().toISOString(), by: who.fullName || '', byId: who.id || '', from: c.expiresAt || null, to, source: source || 'pos' };
  await UnitEngine.containers.annotate(c.id, { expiresAt: to, expiryExtensions: firebase.firestore.FieldValue.arrayUnion(ext) });
  const nc = { ...c, expiresAt: to, expiryExtensions: [...(c.expiryExtensions || []), ext] };
  _expSyncCaches('item', c.id, { expiresAt: to, expiryExtensions: nc.expiryExtensions });
  try { if (await POSTemPrinter.printOpenLabel(nc, 1) === false) toast('⚠️ Đã gia hạn — chưa in được tem gia hạn'); else toast('✅ Đã gia hạn tới ' + fmtPrepTime(to) + ' — dán tem gia hạn lên chai / gói'); }
  catch (e) { toast('⚠️ Đã gia hạn — chưa in được tem gia hạn'); }
}
// ── js/posgieo/pos_expiry.v1.js
async function prepDiscardExpiredLotPOS(b, left, who, reason) {
  const qty = round2(Number(b.qtyRemaining) > 0 ? Number(b.qtyRemaining) : 0);
  if (!(qty > 0.005)) { toast('Lô này đã hết trên sổ — bỏ qua'); return; }
  let p = (PREP_ITEMS_CACHE_POS || []).find(i => i.id === b.prepId);
  if (!p) { const d = await fstore.collection('prep_items_gieogieo').doc(b.prepId).get(); p = d.exists ? { id: d.id, ...d.data() } : { id: b.prepId, name: b.prepName || '', unit: b.unit || '' }; }
  await UnitEngine.prep.discardByLots(p, { qty, lines: [{ batchId: b.id, batchCode: b.batchCode || '', qty }],
    reason: reason || 'Hết hạn — nhân viên xác nhận không dùng được', totalCost: round2(qty * (Number(p.costPerUnit) || 0)),
    ingredientBreakdown: [], weighings: {}, staffEmp: who });
  _expSyncCaches('prep', b.id, { qtyRemaining: 0, status: 'used_up' });
  toast('✅ Đã ghi huỷ lô ' + (b.batchCode || '') + ' — ' + fmtPrepQty(qty) + ' ' + (b.unit || ''));
}
// ── js/posgieo/pos_handover.v1.js
var SEG_COLL = 'shift_segments_gieogieo';
// ── js/posgieo/pos_handover.v1.js
function segDocId(businessDate, seq) { return `${businessDate}_${seq}`; }
// ── js/posgieo/pos_handover.v1.js
var _segments = [];
// ── js/posgieo/pos_handover.v1.js
async function loadSegmentsPOS(businessDate) {
  try {
    const snap = await fstore.collection(SEG_COLL).where('businessDate', '==', businessDate).get();
    _segments = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.seq || 0) - (b.seq || 0));
  } catch (err) {
    console.warn('loadSegmentsPOS lỗi (bỏ qua, không chặn màn Ca làm việc):', err);
    _segments = [];
  }
  return _segments;
}
// ── js/posgieo/pos_handover.v1.js
function currentSegmentPOS() {
  for (let i = _segments.length - 1; i >= 0; i--) if (_segments[i].status === 'open') return _segments[i];
  return null;
}
// ── js/posgieo/pos_handover.v1.js
async function ensureOpeningSegmentPOS() {
  const cur = currentSegmentPOS();
  if (cur) return cur;
  if (_segments.length) return null;            // có đoạn nhưng đều đã đóng → ngày đã kết ca
  if (!shiftState.opening) return null;         // chưa mở ca → chưa có két nào để giao
  const businessDate = shiftState.businessDate;
  const seg = {
    businessDate, seq: 1,
    custodianId: shiftState.opening.staffEmployeeId || '',
    custodianName: shiftState.opening.staff || '',
    startAt: shiftState.opening.createdAt || vnDate().toISOString(),
    startType: 'open',
    startCash: Number(shiftState.opening.openingCash) || 0,
    status: 'open',
    createdAt: vnDate().toISOString()
  };
  try {
    await fstore.collection(SEG_COLL).doc(segDocId(businessDate, 1)).set(seg, { merge: true });
    _segments = [{ id: segDocId(businessDate, 1), ...seg }];
  } catch (err) {
    console.warn('ensureOpeningSegmentPOS lỗi:', err);
    return null;
  }
  return currentSegmentPOS();
}
// ── js/posgieo/pos_handover.v1.js
function _orderCreatedMsPOS(o) {
  if (o && o.createdAt) { const t = Date.parse(o.createdAt); if (!isNaN(t)) return t; }
  return null;   // bill cũ thiếu dấu thời gian → quy về đoạn đầu tiên
}
// ── js/posgieo/pos_handover.v1.js
function cashSalesWindowPOS(businessDate, fromMs, toMs) {
  const displayDate = posDateKeyToDisplay(businessDate);
  let total = 0, unattributed = 0;
  orders.filter(o => o.date === displayDate).forEach(o => {
    const amt = orderCashAmountPOS(o);
    if (!amt) return;
    const ms = _orderCreatedMsPOS(o);
    // Bill thiếu dấu thời gian chỉ được tính (và chỉ được báo) ở đoạn đầu tiên —
    // báo lại ở đoạn sau sẽ khiến Quản lý tưởng cùng số tiền đó lặp ở nhiều đoạn.
    if (ms === null) { if (fromMs === null) { unattributed += amt; total += amt; } return; }
    if ((fromMs === null || ms >= fromMs) && ms < toMs) total += amt;
  });
  return { total, unattributed };
}
// ── js/posgieo/pos_handover.v1.js
async function cashExpensesWindowPOS(businessDate, fromMs, toMs) {
  let total = 0;
  {
    const snap = await fstore.collection('expenses_gieogieo').where('date', '==', businessDate).get()
      .catch(err => { throw new Error('Không đọc được chi phí trong ngày — chưa đối soát được, thử lại: ' + (err.message || err)); });
    snap.docs.map(d => d.data())
      .filter(isExpenseIncludedInCash)   // [BUG#36 FIX] loại cả 'voided', xem hàm đó
      .forEach(e => {
        const amt = Number(e.amount) || 0;
        if (!amt) return;
        const t = e.createdAt ? Date.parse(e.createdAt) : NaN;
        if (isNaN(t)) { if (fromMs === null) total += amt; return; }
        if ((fromMs === null || t >= fromMs) && t < toMs) total += amt;
      });
  }
  return total;
}
// ── js/posgieo/pos_handover.v1.js
async function computeSegmentExpectedPOS(seg, cutMs) {
  const fromMs = (Number(seg.seq) || 1) <= 1 ? null : Date.parse(seg.startAt);
  const sales = cashSalesWindowPOS(seg.businessDate, fromMs, cutMs);
  const cashExpenses = await cashExpensesWindowPOS(seg.businessDate, fromMs, cutMs);
  return {
    expected: (Number(seg.startCash) || 0) + sales.total - cashExpenses,
    cashSales: sales.total, cashExpenses, unattributedSales: sales.unattributed
  };
}
// ── js/posgieo/pos_handover.v1.js
async function handoverTolerancePOS() {
  try {
    const doc = await fstore.collection('finance_gieogieo').doc('current').get();
    if (!doc.exists) return 0;
    const d = doc.data();
    if (d.handoverToleranceAmount != null) return Number(d.handoverToleranceAmount) || 0;
    return Math.round((Number(d.cashToleranceAmount) || 0) / 2);   // mặc định: nửa dung sai ngày
  } catch (err) { return 0; }
}
// ── js/posgieo/pos_handover.v1.js
async function computeClosingChecklistPOS() {
  const today = posWeekdayKey();
  let defs = [];
  try {
    const snap = await fstore.collection('shift_checklists_gieogieo').where('phase', '==', 'close').get();
    defs = snap.docs.map(d => ({ id: d.id, ...d.data() }))
      .filter(c => c.active !== false)
      .filter(c => !Array.isArray(c.activeDays) || !c.activeDays.length || c.activeDays.includes(today))
      .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
  } catch (err) {
    console.warn('computeClosingChecklistPOS: không đọc được cấu hình (bỏ qua):', err);
    return [];
  }
  if (!defs.length) return [];

  const kinds = new Set(defs.map(d => d.autoCheck).filter(Boolean));
  const ctx = {};
  if (kinds.has('prep_ready')) ctx.prep = await computePrepPlanPOS();
  if (kinds.has('stockcount_due')) ctx.stockCountDone = await hasStockCountTodayPOS();
  if (kinds.has('refill_below_min')) ctx.refillLow = await countRefillBelowMinPOS();

  return defs.map(d => {
    const item = { id: d.id, label: d.label || '', blocking: !!d.blocking, autoCheck: d.autoCheck || null, done: false, detail: '', plan: null,
      minDurationSec: Math.max(0, Number(d.minDurationSec) || 0) };
    if (!d.autoCheck) return item;
    if (d.autoCheck === 'prep_ready') {
      const plan = ctx.prep || [];
      const pending = plan.filter(x => !x.ok);
      item.plan = plan;   // để hiện danh sách món cần nấu + nút "Nấu" (như đầu ca)
      item.done = pending.length === 0;
      // Cuối ca, "chuẩn bị đủ bán thành phẩm" nghĩa là chuẩn bị cho NGÀY MAI.
      item.detail = pending.length ? `Còn ${pending.length} loại cần chuẩn bị cho ngày mai` : 'Đã đủ bán thành phẩm';
    } else if (d.autoCheck === 'stockcount_due') {
      item.done = !!ctx.stockCountDone;
      item.detail = item.done ? 'Đã kiểm kho hôm nay' : 'Hôm nay có lịch kiểm kho — chưa làm';
    } else if (d.autoCheck === 'refill_below_min') {
      item.done = (ctx.refillLow || 0) === 0;
      item.detail = item.done ? 'Không có nguyên liệu dưới mức tối thiểu' : `${ctx.refillLow} nguyên liệu dưới mức tối thiểu ở quầy`;
    } else if (d.autoCheck === 'count_handover') {
      // Cuối ca dùng bản ghi đếm giao ca CUỐI CA (đã làm ở bước trước đó).
      item.done = !!(shiftState.closing && shiftState.closing.handoverCloseLines);
      item.detail = item.done ? 'Đã đếm giao ca cuối ca' : 'Chưa đếm giao ca';
    }
    return item;
  });
}
// ── js/posgieo/pos_handover.v1.js
async function closeStaleEmployeeShifts() {
  const today = posDateKey();
  try {
    const snap = await fstore.collection('employee_shifts_gieogieo')
      .where('checkedOutAt', '==', null).get();
    const stale = snap.docs.map(d => ({ id: d.id, ...d.data() }))
      .filter(s => s.businessDate && s.businessDate < today);
    if (!stale.length) return 0;
    // Gom theo ngày để mỗi ngày chỉ đọc daily_closings 1 lần.
    const byDate = {};
    stale.forEach(s => { (byDate[s.businessDate] = byDate[s.businessDate] || []).push(s); });
    let done = 0;
    for (const dateKey of Object.keys(byDate)) {
      let mark = null;
      try {
        const doc = await fstore.collection('daily_closings_gieogieo').doc(dateKey).get();
        if (doc.exists && doc.data().closedAt) mark = doc.data().closedAt;
      } catch (err) { console.warn('closeStaleEmployeeShifts: không đọc được đóng ngày', dateKey, err); }
      if (!mark) mark = vnDate(dateKey + 'T23:59:00').toISOString();
      await Promise.all(byDate[dateKey].map(s =>
        fstore.collection('employee_shifts_gieogieo').doc(s.id).update({
          checkedOutAt: mark, autoCheckOut: true,
          autoCheckOutReason: 'Tự chốt ca bỏ quên từ ngày ' + dateKey
        })
      ));
      done += byDate[dateKey].length;
    }
    if (done) toast(`🕒 Đã chốt hộ ${done} ca bỏ quên từ ngày trước`);
    return done;
  } catch (err) {
    console.warn('closeStaleEmployeeShifts lỗi (bỏ qua, không chặn bán hàng):', err);
    return 0;
  }
}
// ── js/posgieo/pos_handover.v1.js
async function autoCheckOutAllOnClose(checkedOutAt, businessDate) {
  const ngay = businessDate || shiftState.businessDate || posDateKey();
  try {
    const snap = await fstore.collection('employee_shifts_gieogieo')
      .where('businessDate', '==', ngay).get();
    const dangMo = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(s => !s.checkedOutAt);
    if (!dangMo.length) return;
    await Promise.all(dangMo.map(s =>
      fstore.collection('employee_shifts_gieogieo').doc(s.id).update({
        checkedOutAt, autoCheckOut: true, autoCheckOutReason: 'Tự chốt khi đóng ngày ' + ngay
      })
    ));
    // Cache chỉ giữ ngày hôm nay — nạp lại khi ngày vừa đóng đúng là hôm nay.
    if (ngay === posDateKey()) await loadEmployeeShiftsTodayCache();
    toast(`🕒 Đã tự check-out ${dangMo.length} nhân viên còn mở ca ngày ${ngay}`);
  } catch (err) {
    console.warn('autoCheckOutAllOnClose lỗi (ngày ĐÃ đóng xong):', err);
    toastAutoReport('⚠️ Đã đóng ngày, nhưng chưa tự check-out được', 'Đóng ngày: chưa tự check-out được nhân viên', { ref: shiftState.businessDate || '' });
  }
}
// ── js/posgieo/pos_prep.v2.js
var PREP_ITEMS_CACHE_POS = [];
// ── js/posgieo/pos_prep.v2.js
var PREP_BATCHES_CACHE_POS = [];
// ── js/posgieo/pos_prep.v2.js
function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
// ── js/posgieo/pos_prep.v2.js
function fmtPrepQty(n) {
  const v = Number(n) || 0;
  const r2 = Math.round(v * 100) / 100;
  return Number.isInteger(r2) ? r2.toLocaleString('vi-VN') : r2.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
}
// ── js/posgieo/pos_shift_closing.v2.js
function posDateKeyToDisplay(dateKey) {
  const [y, m, d] = dateKey.split('-');
  return `${d}/${m}/${y}`;
}
// ── js/posgieo/pos_shift_closing.v2.js
function orderCashAmountPOS(o) {
  const adds = o.addons || [];
  const addonTotal = adds.reduce((s,a)=>s+(Number(a.amount)||0),0);
  const addonPaid = adds.filter(a=>(a.method||'').includes('TIỀN MẶT')).reduce((s,a)=>s+(Number(a.amount)||0),0);
  // splitGroups chỉ chứa tiền gốc; total đã gồm các lần mua bổ sung.
  if(o.method === 'TÍNH RIÊNG') return (o.splitGroups||[]).filter(g=>g.method==='TIỀN MẶT').reduce((s,g)=>s+(Number(g.total)||0),0)+addonPaid;
  return ((o.method||'').includes('TIỀN MẶT') ? Math.max(0,(Number(o.total)||0)-addonTotal) : 0)+addonPaid;
}
// ── js/posgieo/pos_shift_closing.v2.js
function isExpenseIncludedInCash(e) {
  if (!e || e.baseType !== 'cash') return false;
  const st = String(e.status || '');
  return st !== 'rejected' && st !== 'voided' && st !== 'cancelled';
}
// ── js/posgieo/pos_shift_closing.v2.js
async function computeExpectedCashPOS(businessDate, openingCash) {
  const displayDate = posDateKeyToDisplay(businessDate);
  const cashSales = orders.filter(o => o.date === displayDate).reduce((s, o) => s + orderCashAmountPOS(o), 0);
  let cashExpenseTotal = 0;
  // [BUG#34 FIX] FAIL-CLOSED. Trước đây lỗi đọc chi phí chỉ console.warn rồi để
  // cashExpenseTotal = 0 — nghĩa là Expected bị tính CAO HƠN thực tế đúng bằng tổng chi tiền mặt
  // trong ngày, và vì đây là đối soát MÙ (nhân viên không thấy Expected), hệ quả là app kết luận
  // "đếm thiếu tiền" đúng số tiền đã chi, bắt đếm lại tới hết lượt rồi ghi vào sổ một khoản
  // 'cash_variance_recorded' mà nhân viên không hề gây ra. Thà dừng đối soát và bảo thử lại còn
  // hơn quy kết thiếu hụt cho người đang đếm.
  const expSnap = await fstore.collection('expenses_gieogieo').where('date', '==', businessDate).get()
    .catch(err => { throw new Error('Không đọc được chi phí trong ngày — chưa đối soát được, thử lại: ' + (err.message || err)); });
  cashExpenseTotal = expSnap.docs.map(d => d.data())
    .filter(isExpenseIncludedInCash)   // [BUG#36 FIX] loại cả 'voided', xem hàm đó
    .reduce((s, e) => s + (Number(e.amount) || 0), 0);
  // Cash Refunds = 0 (chưa có luồng hoàn tiền), Cash Adjustments = 0 (chưa có Correction
  // Request flow — mục 12.4, ngoài phạm vi bản đầu).
  return (Number(openingCash) || 0) + cashSales - cashExpenseTotal;
}
// ── js/posgieo/pos_shift_closing.v2.js
function orderBankAmountPOS(o) {
  const adds = o.addons || [];
  const addonTotal = adds.reduce((s,a)=>s+(Number(a.amount)||0),0);
  const addonPaid = adds.filter(a=>(a.method||'').includes('CHUYỂN KHOẢN')).reduce((s,a)=>s+(Number(a.amount)||0),0);
  // splitGroups chỉ chứa tiền gốc; total đã gồm các lần mua bổ sung.
  if(o.method === 'TÍNH RIÊNG') return (o.splitGroups||[]).filter(g=>g.method==='CHUYỂN KHOẢN').reduce((s,g)=>s+(Number(g.total)||0),0)+addonPaid;
  return ((o.method||'').includes('CHUYỂN KHOẢN') ? Math.max(0,(Number(o.total)||0)-addonTotal) : 0)+addonPaid;
}
// ── js/posgieo/pos_shift_closing.v2.js
function computeExpectedBankPOS(businessDate) {
  const displayDate = posDateKeyToDisplay(businessDate);
  return orders.filter(o => o.date === displayDate).reduce((s, o) => s + orderBankAmountPOS(o), 0);
}
// ── js/posgieo/pos_shift_closing.v2.js
var HANDOVER_TOLERANCE_PCT = 0.05;
// ── js/posgieo/pos_shift_closing.v2.js
var HANDOVER_TOLERANCE_FLOOR = 1;
// ── js/posgieo/pos_shift_closing.v2.js
function handoverIsOverThreshold(diff, base) {
  const nguong = Math.max(HANDOVER_TOLERANCE_FLOOR, Math.abs(base) * HANDOVER_TOLERANCE_PCT);
  return Math.abs(diff) > nguong;
}
// ── js/posgieo/pos_shift_closing.v2.js
async function computeHandoverCloseLinesPOS() {
  const ruleSnap = await refillRulesSnapPOS();
  const rules = ruleSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  const seen = new Set(); // 1 rule/item, giống giới hạn ở computeRefillChecklistPOS
  const lines = [];
  for (const r of rules) {
    if (!r.mustCount || !(r.countTiming === 'close' || r.countTiming === 'both')) continue;
    if (seen.has(r.itemId)) continue;
    seen.add(r.itemId);
    lines.push({ ruleId: r.id, itemId: r.itemId, itemName: r.itemName, unit: r.unit, locationId: r.destLocationId, locationName: r.destLocationName });
  }
  if (lines.length) await warmHandoverWeighPOS(lines);
  return lines;
}
// ── js/posgieo/pos_shift_closing.v2.js
var _prevHandoverCloseCache = null;
// ── js/posgieo/pos_shift_closing.v2.js
async function loadPrevHandoverCloseInfo() {
  if (_prevHandoverCloseCache !== null) return _prevHandoverCloseCache;
  for (let i = 1; i <= 7; i++) {
    const d = vnDate(); d.setDate(d.getDate() - i);
    const key = posDateKey(d);
    try {
      const snap = await fstore.collection('handover_counts_gieogieo').doc(`${key}_close`).get();
      if (!snap.exists) continue;
      const data = snap.data();
      _prevHandoverCloseCache = { dateKey: key, lines: data.lines || [], staff: data.staff || '', staffEmployeeId: data.staffEmployeeId || '' };
      return _prevHandoverCloseCache;
    } catch (err) {
      console.warn('loadPrevHandoverCloseInfo lỗi (bỏ qua đối chiếu):', err);
      break;
    }
  }
  _prevHandoverCloseCache = false;
  return null;
}
// ── js/posgieo/pos_shift_closing.v2.js
async function computeHandoverOpenLinesPOS() {
  try {
    const already = await fstore.collection('handover_counts_gieogieo').doc(`${shiftState.businessDate}_open`).get();
    if (already.exists) return [];
  } catch (err) { console.warn('computeHandoverOpenLinesPOS: kiểm tra đã đếm lỗi (vẫn thử tính tiếp):', err); }
  const ruleSnap = await refillRulesSnapPOS();
  const rules = ruleSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  const seen = new Set();
  const lines = [];
  for (const r of rules) {
    if (!r.mustCount || !(r.countTiming === 'open' || r.countTiming === 'both')) continue;
    if (seen.has(r.itemId)) continue;
    seen.add(r.itemId);
    lines.push({ ruleId: r.id, itemId: r.itemId, itemName: r.itemName, unit: r.unit, locationId: r.destLocationId, locationName: r.destLocationName });
  }
  if (lines.length) await warmHandoverWeighPOS(lines);
  return lines;
}
// ── js/posgieo/pos_shift_closing.v2.js
async function computeBlockingRefillItemsPOS() {
  const [ruleSnap, itemSnap] = await Promise.all([
    refillRulesSnapPOS(),
    fstore.collection('inventory_items_gieogieo').get()
  ]);
  const rules = ruleSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  const items = itemSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  const seen = new Set();
  const blocking = [];
  for (const r of rules) {
    if (r.refillTiming !== 'close' || !r.blockingClose) continue; // chỉ 'close', KHÔNG áp dụng cho 'both' (xem ghi chú trên)
    const key = r.itemId + ':' + r.destLocationId;
    if (seen.has(key)) continue;
    const item = items.find(x => x.id === r.itemId);
    const cur = (item && item.locationStock && item.locationStock[r.destLocationId]) || 0;
    const min = Number(r.minBase) || 0;
    if (cur >= min) continue;
    seen.add(key);
    blocking.push({ ruleId: r.id, itemId: r.itemId, itemName: r.itemName, unit: r.unit, destLocationName: r.destLocationName, curAtDest: cur, min });
  }
  return blocking;
}
// ── js/posgieo/pos_shift_closing.v2.js
async function hasRefillOverrideTodayPOS() {
  try {
    const doc = await fstore.collection('daily_closings_gieogieo').doc(shiftState.businessDate).get();
    const overrides = (doc.exists && doc.data().refillOverrides) || [];
    return overrides.length > 0;
  } catch (err) { console.warn('hasRefillOverrideTodayPOS lỗi (không chặn vì lỗi mạng):', err); return true; }
}
// ── js/posgieo/pos_shift_closing.v2.js
async function computeRefillChecklistPOS() {
  const [ruleSnap, itemSnap] = await Promise.all([
    refillRulesSnapPOS(),
    fstore.collection('inventory_items_gieogieo').get()
  ]);
  const rules = ruleSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  const items = itemSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  const seenItemIds = new Set(); // giới hạn: chỉ xét rule ĐẦU TIÊN tìm thấy cho mỗi nguyên liệu (xem ghi chú applyStockTransactionPOS)
  const list = [];
  for (const rule of rules) {
    if (seenItemIds.has(rule.itemId)) continue;
    const item = items.find(x => x.id === rule.itemId);
    if (!item) continue;
    const packUnit = getBiggestPackagingUnitPOS(item);
    if (!packUnit) continue; // chưa khai quy cách đóng gói → không có gì để so sánh, bỏ qua nguyên liệu này
    seenItemIds.add(rule.itemId);
    const unrefilled = Number((item.unrefilledConsumption || {})[rule.destLocationId]) || 0;
    // [NEW — theo phản hồi người dùng] "Nghi ngờ" (vừa có hao hụt ghi nhận, chưa refill lại)
    // LUÔN vào checklist BẤT KỂ số liệu unrefilled đã vượt ngưỡng hay chưa — vì chính số liệu
    // đó đã mất căn cứ kể từ lần hao hụt, không thể dùng ngưỡng để quyết định có hỏi hay không.
    const isUncertain = !!(item.refillUncertain || {})[rule.destLocationId];
    const overThreshold = unrefilled >= packUnit.baseQty;
    if (isUncertain || overThreshold) {
      list.push({
        itemId: item.id, itemName: item.name, destLocationName: rule.destLocationName,
        unrefilled, packLabel: packUnit.label, timesOver: Math.floor(unrefilled / packUnit.baseQty),
        isUncertain, minDurationSec: Math.max(0, Number(rule.minDurationSec) || 0)
      });
    }
  }
  return list;
}
// ── js/posgieo/pos_shift_closing.v2.js
async function computePrepCountLinesPOS() {
  // [MỚI] Luồng kết ca KHÔNG đi qua màn Chế biến nên PREP_ITEMS_CACHE_POS có thể
  // còn rỗng — mà vesselsForPrepPOS() đọc vesselIds/unit từ đó. Không nạp thì nút
  // cân im lặng không hiện, đúng kiểu lỗi "lúc có lúc không" khó lần nhất.
  // Bọc riêng: hỏng phần này thì chỉ mất nút cân, KHÔNG được chặn kết ca.
  try {
    if (!PREP_ITEMS_CACHE_POS.length) {
      const psnap = await fstore.collection('prep_items_gieogieo').get();
      PREP_ITEMS_CACHE_POS = psnap.docs.map(d => ({ id: d.id, ...d.data() }));
    }
    await ensurePrepVesselsPOS();
  } catch (err) { console.warn('[Đếm BTP] không nạp được dụng cụ (vẫn gõ tay được):', err); }

  const snap = await fstore.collection('prep_batches_gieogieo')
    .where('status', 'in', ['active', 'cooking']).get();
  const batches = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  const byPrep = {};
  const now = vnDate();
  batches.forEach(b => {
    const k = b.prepId;
    if (!byPrep[k]) byPrep[k] = { prepId: k, prepName: b.prepName, unit: b.unit, batches: [], sysQty: 0, hasExpired: false, hasCooking: false };
    byPrep[k].batches.push(b);
    if (b.status === 'cooking') { byPrep[k].hasCooking = true; return; }
    byPrep[k].sysQty += Number(b.qtyRemaining) || 0;
    // Hết hạn = quá mốc giờ, HOẶC loại 'endOfDay' (đóng ngày là hết hạn)
    if (b.shelfLifeType === 'endOfDay' || (b.expiresAt && vnDate(b.expiresAt) <= now)) byPrep[k].hasExpired = true;
  });
  const lines = Object.values(byPrep);
  lines.forEach(l => {
    // [FIX] activeBatches: CHỈ lô 'active' (không lấy 'cooking'), sort tăng dần
    // theo finishedAt — lô nấu xong sớm nhất đứng đầu. Đây là nguồn duy nhất
    // quyết định thứ tự hiển thị các lô, và ≥2 lô là điều kiện bắt buộc cân
    // riêng từng lô ở màn đếm cuối ca.
    l.activeBatches = l.batches.filter(b => b.status === 'active')
      .sort((a, b) => String(a.finishedAt || '').localeCompare(String(b.finishedAt || '')));
  });
  return lines.sort((a, b) => String(a.prepName || '').localeCompare(String(b.prepName || ''), 'vi'));
}
// ── js/posgieo/pos_shift_closing.v2.js
function shiftInventoryCountIntegerPOS(unit){
  return /^(cái|chiếc|ly|phần|quả|trái|hộp|gói|chai|lon|túi|bịch|cây|pcs)$/i.test(String(unit||'').trim());
}
// ── js/posgieo/pos_shift_closing.v2.js
async function computeShiftInventoryCountLinesPOS(phase){
  const day=shiftState.businessDate || posDateKey();
  const [snap, savedSnap] = await Promise.all([
    // [GIẢM-ĐỌC] Chỉ lấy món cần kiểm kê ở ca này thay vì cả kho — bộ lọc bên dưới vốn
    // cũng chỉ giữ đúng các món này, nên kết quả không đổi.
    fstore.collection('inventory_items_gieogieo').where('shiftCountTiming','in',[phase,'both']).get(),
    fstore.collection(phase==='open'?'daily_openings_gieogieo':'daily_closings_gieogieo').doc(day).get()
  ]);
  const saved=savedSnap.exists ? savedSnap.data() : {};
  const done=new Set(((phase==='open'?saved.shiftInventoryOpenLines:saved.shiftInventoryCloseLines)||[]).map(l=>l.itemId));
  const pending=new Set(phase==='close'?(saved.shiftInventoryCloseRecountIds||[]):[]);
  const need=it=>!done.has(it.id) || pending.has(it.id);
  const aggLine=it=>({itemId:it.id,itemName:it.name,unit:it.unit||'',expectedQty:Number(it.currentStock)||0});
  const byName=(a,b)=>(a.itemName||'').localeCompare(b.itemName||'','vi');
  const configured=snap.docs.map(d=>({id:d.id,...d.data()}))
    .filter(it=>it.stockManaged!==false &&
      (it.shiftCountTiming===phase || it.shiftCountTiming==='both') && need(it));
  // Lượt cân trước đã ghi RT nhưng app tắt trước khi ghi sổ → hoàn tất nốt trước khi cân lại.
  await shiftWeighHealRecentPOS(day, phase==='close'?saved:null, phase==='close')
    .catch(err=>console.warn('[Cân cuối ca] tự bù lượt dở dang lỗi', err));
  if(phase!=='close') return configured.map(aggLine).sort(byName);
  // [CÂN CÒN LẠI THEO MÃ] Cuối ca, NL có tem không đếm một con số tổng nữa mà cân TỪNG MÃ đang
  // mở (xem shiftWeighApplyLinePOS). Danh sách gồm 2 lớp:
  //   1. Món Quản lý bật kiểm kê cuối ca VÀ đang có ít nhất 1 mã mở (không mở mã nào = không
  //      có gì để cân, hàng chưa mở không cần quét).
  //   2. Món KHÔNG bật nhưng hôm nay có dấu hiệu bất thường — đúng những món cân tổng không bắt
  //      được: mã đang âm/nợ FIFO, mở 2+ mã cùng lúc, bán khi không có tem mở, lỗi đồng bộ RT,
  //      có dòng Sổ lệch mở trong ngày.
  // NL "cái rời" (atomic) và NL không có tem giữ nguyên cách đếm tổng như cũ.
  await ensureKhoItemsPOS();
  const [rtSnap, anomalies] = await Promise.all([
    db.ref('active_units_gieogieo').once('value'),
    shiftWeighAnomalyItemsPOS(day)
  ]);
  const rt=rtSnap.val()||{};
  const lines=[];
  const configuredIds=new Set(configured.map(it=>it.id));
  configured.forEach(it=>{
    if(!shiftWeighIsTemItemPOS(it)){ lines.push(aggLine(it)); return; }
    const tl=shiftWeighTemLinePOS(it, rt[it.id], []);
    if(tl) lines.push(tl);
  });
  (KHO_ITEMS_CACHE||[]).forEach(it=>{
    if(configuredIds.has(it.id) || !shiftWeighIsTemItemPOS(it) || !need(it)) return;
    const {open,debt}=shiftWeighSplitRtPOS(rt[it.id]);
    if(!open.length) return;
    const reasons=[...(anomalies.get(it.id)||[])];
    if(debt.length || open.some(u=>u.unitBase<0)) reasons.push('Có mã đang âm (nợ FIFO)');
    if(open.length>=2) reasons.push('Đang mở '+open.length+' mã cùng lúc');
    if(!reasons.length) return;
    lines.push(shiftWeighTemLinePOS(it, rt[it.id], reasons));
  });
  return lines.sort(byName);
}
// ── js/posgieo/pos_shift_closing.v2.js
function shiftWeighIsTemItemPOS(it){ return UnitEngine.classify.isTemTracked(it) && !UnitEngine.classify.isAtomic(it); }
// ── js/posgieo/pos_shift_closing.v2.js
function shiftWeighSplitRtPOS(node){
  const open=[], debt=[];
  Object.keys(node||{}).forEach(id=>{
    const v=node[id];
    if(id==='__prepLock' || !v || typeof v!=='object' || v.discardPending) return;
    const u={id, code:v.code||id, unitBase:Number(v.unitBase)||0, capacity:Number(v.capacity)||0, openedAt:Number(v.openedAt)||0};
    (v.finishedDebt?debt:open).push(u);
  });
  open.sort((a,b)=>a.openedAt-b.openedAt);
  return {open,debt};
}
// ── js/posgieo/pos_shift_closing.v2.js
function shiftWeighNewUnitPOS(u){
  return {id:u.id,code:u.code||'',openedAt:u.openedAt||0,capacity:Number(u.capacity)||0,state:'pending',confirmVia:'',manualReason:'',
    pickingManual:false,weighed:null,baseline:null,baselineSig:'',weighings:[],countedAt:null,gone:false,seq:0};
}
// ── js/posgieo/pos_shift_closing.v2.js
function shiftWeighTemLinePOS(it, node, reasons){
  const {open}=shiftWeighSplitRtPOS(node);
  if(!open.length) return null;
  return {itemId:it.id,itemName:it.name||'',unit:it.unit||'',mode:'tem',
    layer:reasons.length?'anomaly':'config',reasons,units:open.map(shiftWeighNewUnitPOS),needReload:false};
}
// ── js/posgieo/pos_shift_closing.v2.js
async function shiftWeighAnomalyItemsPOS(day){
  const out=new Map();
  const add=(id,r)=>{ if(!id)return; const a=out.get(id)||[]; if(!a.includes(r))a.push(r); out.set(id,a); };
  // Cảnh báo và Sổ lệch ghi theo NGÀY LỊCH lúc phát sinh (posDateKey), còn ca có thể kết sau
  // nửa đêm (businessDate vẫn là hôm trước) → đọc cả hai ngày, không thì bỏ sót mọi thứ sau 0h.
  const days=[...new Set([day, posDateKey()])];
  const [al,an]=await Promise.all([
    fstore.collection('alerts_gieogieo').where('businessDate','in',days).get()
      .catch(err=>{ console.warn('[Cân cuối ca] không đọc được cảnh báo trong ngày',err); return null; }),
    fstore.collection(STOCK_ANOMALY_COLL).where('businessDate','in',days).get()
      .catch(err=>{ console.warn('[Cân cuối ca] không đọc được Sổ lệch trong ngày',err); return null; })
  ]);
  if(al) al.forEach(d=>{ const a=d.data();
    if(a.type==='untracked_unit_consumption') add(a.itemId,'Bán khi không có tem mở');
    else if(a.type==='allocate_rtdb_error') add(a.itemId,'Lỗi đồng bộ realtime lúc bán'); });
  if(an) an.forEach(d=>{ const a=d.data(); if(a.status==='open') add(a.itemId,'Có dòng Sổ lệch'); });
  return out;
}
// ── js/posgieo/pos_shift_closing.v2.js
var _swHealCleanDays = new Set();
// ── js/posgieo/pos_shift_closing.v2.js
async function shiftWeighHealRecentPOS(day, savedCloseDoc, includeToday){
  const days=[];
  if(includeToday) days.push(day);
  [1,2].forEach(n=>{ const d=vnDate(day+'T12:00:00'); d.setDate(d.getDate()-n); days.push(posDateKey(d)); });
  for(const d of days){
    if(d!==day && _swHealCleanDays.has(d)) continue;
    try{
      let pending;
      if(d===day && savedCloseDoc) pending=savedCloseDoc.shiftWeighPending;
      else { const sn=await fstore.collection('daily_closings_gieogieo').doc(d).get(); pending=sn.exists?sn.data().shiftWeighPending:null; }
      if(pending && Object.keys(pending).length) await UnitEngine.shift.healPending(d, pending);
      else if(d!==day) _swHealCleanDays.add(d);
    }catch(err){ console.warn('[Cân cuối ca] quét lượt dở dang ngày', d, 'lỗi', err); }
  }
}
// ── js/posgieo/pos_shift_closing.v2.js
function shiftWeighSavedLinePOS(l, now){
  const a=l._applied||{status:'skipped'};
  const ok=a.status==='reconciled';
  const times=l.units.map(u=>u.countedAt).filter(Boolean).sort();
  return {itemId:l.itemId,itemName:l.itemName,unit:l.unit,mode:'tem',layer:l.layer||'config',
    reasons:l.reasons||[], status:a.status, opId:a.opId||null,
    expectedQty:ok?a.book:null, countedQty:ok?a.counted:null, lossQty:ok?a.lossQty:null,
    debtAbsorbed:ok?(a.debtAbsorbed||[]):[], lossAttachedToCode:ok?(a.newestCode||''):'',
    countedAt:times.length?times[times.length-1]:now,
    weighings:[].concat(...l.units.map(u=>u.weighings||[])),
    units:l.units.map(u=>({containerId:u.id,code:u.code||'',state:u.state,confirmVia:u.confirmVia||'',
      manualReason:u.manualReason||'',weighed:u.state==='confirmed'?u.weighed:null,book:u.state==='confirmed'?u.baseline:null}))};
}
// ── js/posgieo/pos_shift.v1.js
function posDateKey(d) {
  d = vnDate(d || Date.now());
  const p = x => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
// ── js/posgieo/pos_shift.v1.js
function posWeekdayKey(d) {
  const w = (d || vnDate()).getDay();   // 0=CN
  return w === 0 ? 8 : w + 1;
}
// ── js/posgieo/pos_shift.v1.js
async function computeOpeningChecklistPOS(opts) {
  const today = posWeekdayKey();
  let defs = [];
  try {
    const snap = await fstore.collection('shift_checklists_gieogieo').where('phase', '==', 'open').get();
    defs = snap.docs.map(d => ({ id: d.id, ...d.data() }))
      .filter(c => c.active !== false)
      .filter(c => !Array.isArray(c.activeDays) || !c.activeDays.length || c.activeDays.includes(today))
      .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
  } catch (err) {
    console.warn('computeOpeningChecklistPOS: không đọc được cấu hình (bỏ qua checklist):', err);
    return [];
  }
  if (opts && opts.gateSkip) defs = defs.filter(d => d.blocking && !opts.gateSkip.has(d.id));
  if (!defs.length) return [];

  // Chỉ nạp dữ liệu cho loại auto thực sự có trong danh sách — tránh 3 query thừa
  // mỗi lần mở ca khi quán chỉ dùng vài mục.
  const kinds = new Set(defs.map(d => d.autoCheck).filter(Boolean));
  const ctx = {};
  if (kinds.has('prep_ready')) ctx.prep = await computePrepPlanPOS();
  if (kinds.has('stockcount_due')) ctx.stockCountDone = await hasStockCountTodayPOS();
  if (kinds.has('refill_below_min')) ctx.refillLow = await countRefillBelowMinPOS();
  // 🆕 GĐ4 kế hoạch V3 — PHẦN 3.2: mục checklist mới "Đếm giao ca" — thường ĐÃ
  // xong tự động vì luồng mở ca (GĐ3) đã bắt đếm ngay sau khi mở ca, trước khi
  // tới màn checklist này. Vẫn tính lại ở đây để hiện đúng trạng thái nếu Quản
  // lý cấu hình mục này, và để có điểm audit/nút hành động rõ ràng.
  if (kinds.has('count_handover')) ctx.handoverPending = await computeHandoverOpenLinesPOS();

  return defs.map(d => {
    const item = { id: d.id, label: d.label || '', blocking: !!d.blocking, autoCheck: d.autoCheck || null, done: false, detail: '', plan: null,
      minDurationSec: Math.max(0, Number(d.minDurationSec) || 0) };
    if (!d.autoCheck) return item;                       // tick tay
    if (d.autoCheck === 'prep_ready') {
      const plan = ctx.prep || [];
      const pending = plan.filter(x => !x.ok);
      item.plan = plan;
      item.done = pending.length === 0;
      item.detail = pending.length
        ? `Còn ${pending.length} loại cần chuẩn bị`
        : (plan.length ? 'Đã đủ hàng để bán' : 'Chưa khai lượng cần chuẩn bị');
    } else if (d.autoCheck === 'stockcount_due') {
      item.done = !!ctx.stockCountDone;
      item.detail = item.done ? 'Đã kiểm kho hôm nay' : 'Hôm nay có lịch kiểm kho — chưa làm';
    } else if (d.autoCheck === 'refill_below_min') {
      item.done = (ctx.refillLow || 0) === 0;
      item.detail = item.done ? 'Không có nguyên liệu dưới mức tối thiểu' : `${ctx.refillLow} nguyên liệu dưới mức tối thiểu ở quầy`;
    } else if (d.autoCheck === 'count_handover') {
      const pending = ctx.handoverPending || [];
      item.done = pending.length === 0;
      item.detail = item.done ? 'Đã đếm giao ca đầu ca' : `Còn ${pending.length} món cần đếm giao ca`;
    }
    return item;
  });
}
// ── js/posgieo/pos_shift.v1.js
async function computePrepPlanPOS() {
  try {
    const [prepSnap, batchSnap] = await Promise.all([
      fstore.collection('prep_items_gieogieo').get(),
      fstore.collection('prep_batches_gieogieo').where('status', '==', 'cooking').get()
    ]);
    const cookingByPrep = {};
    batchSnap.docs.forEach(d => {
      const b = d.data();
      // Lô đang nấu chưa cân được → ước lượng theo tỷ lệ mẻ để biết "sắp có bao nhiêu"
      cookingByPrep[b.prepId] = (cookingByPrep[b.prepId] || 0) + (Number(b.batchRatio) || 0);
    });
    return prepSnap.docs.map(d => ({ id: d.id, ...d.data() }))
      .filter(p => p.active !== false && Number(p.dailyTarget) > 0)
      .map(p => {
        const target = Number(p.dailyTarget) || 0;
        const have = Number(p.currentStock) || 0;
        const yieldPerBatch = Number(p.batchYield) || 0;
        const cookingQty = (cookingByPrep[p.id] || 0) * yieldPerBatch;
        const need = Math.max(0, target - have);
        // ok khi: đã đủ hàng HOẶC phần đang nấu bù được phần thiếu
        const ok = need <= 0 || cookingQty >= need;
        return {
          prepId: p.id, name: p.name || '', unit: p.unit || '', target, have,
          need, cooking: cookingQty, yieldPerBatch,
          ratioNeeded: yieldPerBatch > 0 ? Math.round((need / yieldPerBatch) * 100) / 100 : 0,
          ok
        };
      })
      .sort((a, b) => (a.ok === b.ok ? 0 : a.ok ? 1 : -1));
  } catch (err) {
    console.warn('computePrepPlanPOS lỗi:', err);
    return [];
  }
}
// ── js/posgieo/pos_shift.v1.js
async function hasStockCountTodayPOS() {
  try {
    const snap = await fstore.collection('stock_counts_gieogieo').where('businessDate', '==', posDateKey()).get();
    return snap.size > 0;
  } catch (err) { console.warn('hasStockCountTodayPOS lỗi:', err); return true; } // lỗi mạng → không chặn
}
// ── js/posgieo/pos_shift.v1.js
async function countRefillBelowMinPOS() {
  try {
    const [ruleSnap, itemSnap] = await Promise.all([
      refillRulesSnapPOS(),
      fstore.collection('inventory_items_gieogieo').get()
    ]);
    const items = itemSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    return ruleSnap.docs.map(d => d.data()).filter(r => {
      const it = items.find(x => x.id === r.itemId);
      const cur = (it && it.locationStock && it.locationStock[r.destLocationId]) || 0;
      return cur < (Number(r.minBase) || 0);
    }).length;
  } catch (err) { console.warn('countRefillBelowMinPOS lỗi:', err); return 0; }
}
// ── js/posgieo/pos_shift.v1.js
async function getCashTolerancePOS() {
  try {
    const finDoc = await fstore.collection('finance_gieogieo').doc('current').get();
    if (finDoc.exists) return Number(finDoc.data().cashToleranceAmount) || 0;
  } catch (err) { /* im lặng dùng 0 — không chặn mở ca vì lỗi mạng */ }
  return 0;
}
// ── js/posgieo/pos_shift.v1.js
var _prevRetainedCache = null;
// ── js/posgieo/pos_shift.v1.js
async function loadPrevRetainedInfo() {
  if (_prevRetainedCache !== null) return _prevRetainedCache;
  for (let i = 1; i <= 7; i++) {
    const d = vnDate(); d.setDate(d.getDate() - i);
    const key = posDateKey(d);
    try {
      const snap = await fstore.collection('daily_closings_gieogieo').doc(key).get();
      if (!snap.exists) continue;
      const data = snap.data();
      if (data.retainedAmount === undefined || data.retainedAmount === null) continue;
      _prevRetainedCache = {
        dateKey: key,
        retainedAmount: Number(data.retainedAmount) || 0,
        recipient: data.handoverRecipient || ''
      };
      return _prevRetainedCache;
    } catch (err) {
      console.warn('loadPrevRetainedInfo lỗi (bỏ qua đối chiếu):', err);
      break; // lỗi mạng → không cố lùi tiếp, cho mở ca bình thường
    }
  }
  _prevRetainedCache = false; // đánh dấu "đã tìm, không có" để không query lại
  return null;
}
// ── js/posgieo/pos_stock_units.v1.js
var STOCK_OPEN_LIST = [];
// ── js/posgieo/pos_stock_units.v1.js
async function loadOpenContainers() { STOCK_OPEN_LIST = await UnitEngine.units.listOpen(); return STOCK_OPEN_LIST; }
// ── js/posgieo/pos_stock_units.v1.js
var STOCK_ANOMALY_COLL = 'stock_anomalies_gieogieo';
// ── posgieo.html
var REFILL_RULES_CACHE = [];
// ── posgieo.html
async function refillRulesSnapPOS() {
  await loadRefillRulesCachePOS();
  if (!_posLiveOk('refillRules')) return fstore.collection('refill_rules_gieogieo').where('active', '==', true).get();
  const docs = (REFILL_RULES_CACHE || []).map(r => { const { id, ...rest } = r; return { id, data: () => ({ ...rest }) }; });
  return { docs, size: docs.length, empty: !docs.length, forEach: fn => docs.forEach(fn) };
}
// ── posgieo.html
async function loadRefillRulesCachePOS(force) {
  // [GIẢM-ĐỌC] Listener thay cho đọc lại mỗi 5 phút; các màn/phép tính khác lấy rules qua
  // refillRulesSnapPOS() thay vì tự truy vấn lại từng lần.
  await _posLiveSubscribe('refillRules', fstore.collection('refill_rules_gieogieo').where('active', '==', true),
    snap => { REFILL_RULES_CACHE = snap.docs.map(d => ({ id: d.id, ...d.data() })); });
  if (_posLiveOk('refillRules')) return;
  if (REFILL_RULES_CACHE.length && !force) return;
  try {
    const snap = await fstore.collection('refill_rules_gieogieo').where('active', '==', true).get();
    REFILL_RULES_CACHE = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (err) {
    console.warn('loadRefillRulesCachePOS failed (tính năng cảnh báo refill sẽ tạm không hoạt động):', err);
  }
}
// ── posgieo.html
function getBiggestPackagingUnitPOS(item) {
  const opts = (item.packagingUnits || []).map(p => ({ label: p.name, baseQty: Number(p.baseQty) || 0 })).filter(o => o.baseQty > 0);
  if (!opts.length) return null;
  return opts.reduce((a, b) => (b.baseQty > a.baseQty ? b : a), opts[0]);
}
// ── posgieo.html
var _posLive = {};
// ── posgieo.html
function _posLiveSubscribe(key, target, apply, extra) {
  const cu = _posLive[key];
  if (cu && (cu.ok || Date.now() - (cu.failedAt || 0) < 5 * 60 * 1000)) return cu.ready;
  const st = { ok: true, hasData: false, failedAt: 0, unsub: null, ...(extra || {}) };
  st.ready = new Promise(resolve => {
    let xong = false, hen = null;
    const done = () => { if (!xong) { xong = true; clearTimeout(hen); resolve(); } };
    try {
      st.unsub = target.onSnapshot(snap => {
        try { apply(snap); st.hasData = true; } catch (e) { console.warn('[Bộ đệm sống] áp dữ liệu lỗi', key, e); }
        if (!(snap.metadata && snap.metadata.fromCache)) done();
        else if (!hen) hen = setTimeout(done, 2500);
      }, err => {
        console.warn('[Bộ đệm sống] listener lỗi, lui về đọc thường', key, err);
        st.ok = false; st.failedAt = Date.now();
        try { st.unsub && st.unsub(); } catch (e) {}
        done();
      });
    } catch (err) {
      console.warn('[Bộ đệm sống] không gắn được listener', key, err);
      st.ok = false; st.failedAt = Date.now(); done();
    }
  });
  _posLive[key] = st;
  return st.ready;
}
// ── posgieo.html
function _posLiveOk(key) { const st = _posLive[key]; return !!(st && st.ok && st.hasData); }
return { posDateKey, posDateKeyToDisplay, posWeekdayKey, isExpenseIncludedInCash, orderCashAmountPOS, orderBankAmountPOS, computeExpectedCashPOS, computeExpectedBankPOS, loadSegmentsPOS, ensureOpeningSegmentPOS, currentSegmentPOS, segDocId, computeSegmentExpectedPOS, handoverTolerancePOS, loadPrevRetainedInfo, getCashTolerancePOS, computeHandoverOpenLinesPOS, computeHandoverCloseLinesPOS, handoverIsOverThreshold, computeShiftInventoryCountLinesPOS, shiftWeighSavedLinePOS, shiftWeighIsTemItemPOS, shiftInventoryCountIntegerPOS, computeOpeningChecklistPOS, computeClosingChecklistPOS, computeRefillChecklistPOS, computeBlockingRefillItemsPOS, computePrepCountLinesPOS, closeStaleEmployeeShifts, autoCheckOutAllOnClose, refillRulesSnapPOS, loadPrevHandoverCloseInfo, hasRefillOverrideTodayPOS, loadExpiryCheckLinesPOS, prepExtendLotPOS, prepDiscardExpiredLotPOS, nlExtendOpenUnitPOS,
  shiftState: shiftState, datDon: function (d) { orders = d; }, doan: function () { return _segments; } };
};
