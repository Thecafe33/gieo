// FILE SINH TỰ ĐỘNG bởi tools/noi_kho/trich_ca.js — KHÔNG sửa tay. Nguyên văn từ posgieo.html và js/posgieo/.
window.PosCa = function (ctx) {
var fstore = ctx.fstore, db = ctx.db, UnitEngine = ctx.UnitEngine, vnDate = ctx.vnDate, toast = ctx.toast,
  toastAutoReport = ctx.tuBao || ctx.toast, shiftWeighRerenderLinePOS = ctx.veMa || function () {}, posScan = ctx.quet, firebase = ctx.firebase, orders = [], shiftState = { businessDate: null, opening: null, closing: null },
  KHO_ITEMS_CACHE = [], warmHandoverWeighPOS = async function () {}, loadEmployeeShiftsTodayCache = async function () {},
  ensureKhoItemsPOS = async function () { KHO_ITEMS_CACHE = ctx.getItems(); }, ensurePrepVesselsPOS = async function () {},
  POSTemPrinter = { printPrepBatchLabel: async function (b, n) { var p = ctx.inTem && ctx.inTem(); return p ? p.printPrepBatchLabel(b, n) : false; },
    printOpenLabel: async function (c, n) { var p = ctx.inTem && ctx.inTem(); return p ? p.printOpenLabel(c, n) : false; } };
var khong = function () {}, renderFifoAlertBar = ctx.veChuong || khong, renderPrepShortageAsk = ctx.veBuKet || khong,
  renderPrepUntrackedAsk = ctx.veBuRa || khong, resolveStaffPinWorkedToday = ctx.nguoiKy || (async function () { return null; }),
  _continueAfterShiftInventoryClosePOS = ctx.tiepKetCa || (async function () {}), doCheckOut = ctx.checkOut || (async function () {}),
  renderPinInput = khong;
// ── js/posgieo/pos_expiry.v1.js
var PREP_EXTEND_HOURS = 24;
// ── js/posgieo/pos_expiry.v1.js
var EXP_SOON_MIN = 30;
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
  const ext = { at: vnDate().toISOString(), by: who.fullName || '', byId: who.id || '', from: b.expiresAt || null, to, source: source || 'pos', dan: false };
  await UnitEngine.batches.annotate(b.id, { expiresAt: to, expiryExtensions: firebase.firestore.FieldValue.arrayUnion(ext) });
  const nb = { ...b, expiresAt: to, expiryExtensions: [...(b.expiryExtensions || []), ext] };
  _expSyncCaches('prep', b.id, { expiresAt: to, expiryExtensions: nb.expiryExtensions });
  return nb;
}
// ── js/posgieo/pos_expiry.v1.js
async function nlExtendOpenUnitPOS(c, who, source) {
  const to = expiryExtendTo(c.expiresAt, Date.now());
  const ext = { at: vnDate().toISOString(), by: who.fullName || '', byId: who.id || '', from: c.expiresAt || null, to, source: source || 'pos', dan: false };
  await UnitEngine.containers.annotate(c.id, { expiresAt: to, expiryExtensions: firebase.firestore.FieldValue.arrayUnion(ext) });
  const nc = { ...c, expiresAt: to, expiryExtensions: [...(c.expiryExtensions || []), ext] };
  _expSyncCaches('item', c.id, { expiresAt: to, expiryExtensions: nc.expiryExtensions });
  return nc;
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
// ── js/posgieo/pos_kho.v2.js
function posItemWeighFactor(it) {
  const unit=String(it&&it.unit||'').trim().toLowerCase();
  if(unit==='g')return 1;
  if(unit==='kg')return 1000;
  const density=Number(it&&it.densityGPerMl);
  return (unit==='ml'||unit==='l') && Number.isFinite(density) && density>0
    ? density*(unit==='l'?1000:1) : 0;
}
// ── js/posgieo/pos_prep.v2.js
var PREP_ITEMS_CACHE_POS = [];
// ── js/posgieo/pos_prep.v2.js
function POS_PREP_CON_DUNG(dangChon) { return PREP_ITEMS_CACHE_POS.filter(x => x.active !== false || (dangChon && x.id === dangChon)); }
// ── js/posgieo/pos_prep.v2.js
var PREP_BATCHES_CACHE_POS = [];
// ── js/posgieo/pos_prep.v2.js
var PREP_SUG = { s:0.10, morningUntilMin:17*60, stopShare:0.08, bufMin:30, bufMinMulti:120, step:0.25, minDays:7, maxRatio:10 };
// ── js/posgieo/pos_prep.v2.js
function prepSugProfile(sums){
  const acc = new Array(1441).fill(0); let n = 0;
  (sums||[]).forEach(s=>{
    const h = (s && s.h) || []; const T = h.reduce((a,b)=>a+Math.max(0,Number(b)||0),0);
    if(!(T > 0)) return; n++;
    // phần còn lại sau phút m: giờ sau nguyên vẹn + phần chưa qua của giờ hiện tại
    const after = new Array(25).fill(0);
    for(let H=23; H>=0; H--) after[H] = after[H+1] + Math.max(0,Number(h[H])||0);
    for(let m=0; m<=1440; m++){
      const H = Math.min(23, Math.floor(m/60)), f = m>=1440 ? 1 : (m%60)/60;
      acc[m] += (after[H+1] + Math.max(0,Number(h[H])||0)*(1-f)) / T;
    }
  });
  return n ? { rem: acc.map(x=>x/n), days: n } : null;
}
// ── js/posgieo/pos_prep.v2.js
function prepSugDemand(sums, prepId){
  const v = [];
  (sums||[]).forEach(s=>{
    const T = ((s && s.h) || []).reduce((a,b)=>a+Math.max(0,Number(b)||0),0);
    if(!(T > 0)) return;           // ngày quán không bán gì → bỏ, không kéo trung vị xuống 0
    const r = (s.prep||[]).find(x=>x.p===prepId);
    v.push(Math.max(0, Number(r && r.c) || 0));
  });
  if(!v.length) return { d:0, n:0 };
  v.sort((a,b)=>a-b);
  const mid = Math.floor(v.length/2);
  return { d: v.length%2 ? v[mid] : (v[mid-1]+v[mid])/2, n: v.length };
}
// ── js/posgieo/pos_prep.v2.js
function prepSugRatioOk(prep, r, khoItems, isAtomic){
  const per = {};
  (prep.batchInputs||[]).forEach(x=>{ if(x.itemId && Number(x.qty)>0) per[x.itemId]=(per[x.itemId]||0)+Number(x.qty); });
  for(const [id, q] of Object.entries(per)){
    const it = (khoItems||[]).find(i=>i.id===id);
    if(!it || it.stockManaged===false) continue;
    const r2 = x => Math.round(x*100)/100;
    // [NẤU NGUYÊN GÓI] NL bật "Nấu dùng nguyên gói": số mẻ phải ra tròn gói (chép y hệt ở 2 app).
    const pkNg = it.prepWholePack===true ? (it.packagingUnits||[]).find(x=>x.name===it.countUnitName) : null;
    const goiNg = pkNg && Number(pkNg.baseQty)>1 ? Number(pkNg.baseQty) : 0;
    if(goiNg){ if(!Number.isInteger(r2(q*r/goiNg))) return false; continue; }
    const u = String(it.unit||'').trim().toLowerCase();
    if(u!=='cái' && u!=='miếng') continue;
    const need = isAtomic(it) || Number.isInteger(r2(q));
    if(need && !Number.isInteger(r2(q*r))) return false;
  }
  return true;
}
// ── js/posgieo/pos_prep.v2.js
function prepSugPickRatio(prep, raw, dir, khoItems, isAtomic){
  const st = PREP_SUG.step, max = PREP_SUG.maxRatio;
  if(dir === 'up'){
    for(let k=Math.max(1, Math.ceil(raw/st - 1e-9)); k*st<=max; k++) if(prepSugRatioOk(prep, k*st, khoItems, isAtomic)) return k*st;
    return null;
  }
  for(let k=Math.floor(raw/st + 1e-9); k>=1; k--) if(prepSugRatioOk(prep, k*st, khoItems, isAtomic)) return k*st;
  return null;
}
// ── js/posgieo/pos_prep.v2.js
function prepSugEvaluate(o){
  const P = PREP_SUG, prep = o.prep, Y = Number(prep.batchYield)||0;
  if(!(Y > 0) || !o.rem || o.nDays < P.minDays || !(o.dest > 0)) return null;
  const rem = o.rem, at = m => rem[Math.max(0, Math.min(1440, Math.round(m)))];
  const now = o.nowMin, L = o.leadMin;
  if(at(now + L) < P.stopShare) return null;                        // cuối ngày: thôi gợi ý
  const done = 1 - at(now);
  const pace = done > 0.1 ? (o.used||0)/done : o.dest;
  const w = Math.min(1, done/0.5);
  const Dt = w*pace + (1-w)*o.dest;                                 // lượng cả ngày ước theo nhịp hôm nay
  const avail = Math.max(0, o.stock||0) + Math.max(0, o.pending||0);
  const eod = prep.shelfLifeType === 'endOfDay';
  // Cần đủ tới lúc mẻ mới kịp xong + đệm. Hàng hết hạn cuối ngày đệm ngắn (nấu sớm là
  // dễ đổ); hàng để nhiều ngày đệm dài (dư không mất gì, thiếu mới mất khách).
  const soon = Dt*(at(now) - at(now + L + (eod ? P.bufMin : P.bufMinMulti)));
  if(avail >= soon) return null;
  const coverLead = Math.max(0, avail - Dt*(at(now) - at(now + L)));  // phần tồn còn lại sau thời gian nấu
  let need, kind, capped = false, ratio;
  if(eod){
    if(!o.cookedToday){ kind = 'morning';
      need = Dt*(at(now) - at(Math.max(P.morningUntilMin, now + L + P.bufMin)))*(1+P.s) - avail;
    } else { kind = 'topup'; need = Dt*at(now + L)*(1+P.s) - coverLead; }
    ratio = prepSugPickRatio(prep, Math.max(0.01, need)/Y, 'up', o.khoItems, o.isAtomic);
  } else {
    kind = 'restock';
    const shelfDays = prep.shelfLifeType === 'hours' ? Math.max(0.5, (Number(prep.shelfLifeHours)||0)/24) : 7;
    need = Dt*(at(now + L) + 1)*(1+P.s) - coverLead;                 // hết hôm nay + thêm 1 ngày
    const capRatio = (o.dest*shelfDays)/Y;                           // không hơn lượng bán kịp trong hạn
    ratio = prepSugPickRatio(prep, Math.max(0.01, need)/Y, 'up', o.khoItems, o.isAtomic);
    if(ratio != null && ratio > capRatio){ const dn = prepSugPickRatio(prep, capRatio, 'down', o.khoItems, o.isAtomic); if(dn != null){ ratio = dn; capped = true; } }
  }
  if(ratio == null) return null;
  let runout = null;                                                 // giờ dự kiến hết
  for(let m=now; m<=1440; m+=5){ if(Dt*(at(now)-at(m)) > avail){ runout = m; break; } }
  return { ratio, qty: ratio*Y, kind, capped, runoutMin: runout, dayEst: Dt, avail };
}
// ── js/posgieo/pos_prep.v2.js
var PREP_DAY_SUM_COLL = 'ledger_day_summaries_gieogieo';
// ── js/posgieo/pos_prep.v2.js
var PREP_DAY_SUM_V = 1;
// ── js/posgieo/pos_prep.v2.js
var PREP_SUG_BUFFER_DAYS = 3;
// ── js/posgieo/pos_prep.v2.js
var PREP_SUG_HIST_DAYS = 14;
// ── js/posgieo/pos_prep.v2.js
var PREP_SPOIL_RE = /chua|hôi|hỏng|mốc|thiu|ôi|nhớt/i;
// ── js/posgieo/pos_prep.v2.js
function prepDaySumFromRows(dateKey, rows) {
  const h = new Array(24).fill(0), per = {};
  let maxCreatedAt = '';
  (rows || []).forEach(t => {
    if (typeof t.createdAt === 'string' && t.createdAt > maxCreatedAt) maxCreatedAt = t.createdAt;
    if (!t.prepId) return;
    const x = per[t.prepId] || (per[t.prepId] = { p: t.prepId, c: 0, w: 0, pr: 0, sp: 0 });
    const q = Number(t.qty) || 0, note = String(t.reason || t.note || '');
    if (t.type === 'CONSUMPTION') {
      x.c += -q;
      const d = vnDate(t.createdAt); if (!isNaN(d)) h[d.getHours()] += -q;
    } else if (t.type === 'ADJUSTMENT' && /XOÁ ĐƠN/.test(note)) x.c -= q;
    else if (t.type === 'WASTE' && q < 0) { x.w += -q; if (PREP_SPOIL_RE.test(note)) x.sp += -q; }
    else if (t.type === 'PRODUCTION' && q > 0) x.pr += q;
  });
  const r1 = v => Math.round(v * 10) / 10;
  return { v: PREP_DAY_SUM_V, kind: 'prep', date: dateKey, maxCreatedAt, rowCount: (rows || []).length,
    h: h.map(r1), prep: Object.values(per).map(x => ({ p: x.p, c: r1(x.c), w: r1(x.w), pr: r1(x.pr), sp: r1(x.sp) })) };
}
// ── js/posgieo/pos_prep.v2.js
function _prepSugShift(k, n) { const d = vnDate(k + 'T00:00:00'); d.setDate(d.getDate() + n); return posDateKey(d); }
// ── js/posgieo/pos_prep.v2.js
var _prepSug = { histDay: '', sums: [], hist: null, usedDay: '', used: {}, usedReady: false, list: [], busy: false, lastAt: 0, again: false,
  rt: {}, rtAt: 0, touched: new Set(), full: true };
// ── js/posgieo/pos_prep.v2.js
async function prepSugLoadHistory() {
  const today = posDateKey();
  if (_prepSug.histDay === today && _prepSug.hist) return;
  try {
    const c = JSON.parse(localStorage.getItem('prepSugHist_v1') || 'null');
    if (c && c.day === today && Array.isArray(c.sums)) { _prepSug.sums = c.sums; _prepSug.hist = prepSugProfile(c.sums); _prepSug.histDay = today; return; }
  } catch (e) {}
  const end = _prepSugShift(today, -(PREP_SUG_BUFFER_DAYS + 1)), start = _prepSugShift(end, -(PREP_SUG_HIST_DAYS - 1));
  const FP = firebase.firestore.FieldPath.documentId();
  const snap = await fstore.collection(PREP_DAY_SUM_COLL).where(FP, '>=', 'prep_' + start).where(FP, '<=', 'prep_' + end).get();
  const have = {};
  snap.forEach(d => { const x = d.data(); if (x && x.v === PREP_DAY_SUM_V && x.date) have[x.date] = x; });
  const segs = [];
  for (let k = start; k <= end; k = _prepSugShift(k, 1)) {
    if (have[k]) continue;
    const last = segs[segs.length - 1];
    if (last && last.b === _prepSugShift(k, -1)) last.b = k; else segs.push({ a: k, b: k });
  }
  const builtAt = vnDate().toISOString();
  for (const { a, b } of segs) {
    const rows = (await fstore.collection('prep_transactions_gieogieo').where('businessDate', '>=', a).where('businessDate', '<=', b).get()).docs.map(d => d.data());
    const byDay = {};
    rows.forEach(t => { if (t.businessDate) (byDay[t.businessDate] = byDay[t.businessDate] || []).push(t); });
    for (let k = a; k <= b; k = _prepSugShift(k, 1)) {
      const sum = { ...prepDaySumFromRows(k, byDay[k] || []), builtAt };
      have[k] = sum;
      fstore.collection(PREP_DAY_SUM_COLL).doc('prep_' + k).set(sum).catch(err => console.warn('[Gợi ý mẻ] không lưu được tổng hợp ngày', k, err));
    }
  }
  const sums = Object.values(have).sort((x, y) => String(x.date).localeCompare(String(y.date)));
  _prepSug.sums = sums; _prepSug.hist = prepSugProfile(sums); _prepSug.histDay = today;
  try { localStorage.setItem('prepSugHist_v1', JSON.stringify({ day: today, sums })); } catch (e) {}
}
// ── js/posgieo/pos_prep.v2.js
async function _prepSugInitUsed() {
  const today = posDateKey(), display = posDateKeyToDisplay(today);
  const [recipes, toppingRecipes, packagingPresets, packagingItemOverrides, baggingRules, pkgRulesPack, baggingTable] = await Promise.all([ensureRecipesLoadedPOS(), ensureToppingRecipesLoadedPOS(), ensurePackagingPresetsLoadedPOS(), ensurePackagingItemOverridesLoadedPOS(), ensurePackagingBaggingRulesLoadedPOS(), ensurePackagingRulesLoadedPOS(), ensurePackagingBaggingTableLoadedPOS()]);
  const used = {};
  (orders || []).filter(o => o && o.date === display && !o.backfilled).forEach(o => {
    try {
      const { prepAgg } = computeConsumptionForOrder(o, recipes, toppingRecipes, packagingPresets, packagingItemOverrides, baggingRules, pkgRulesPack.rules, pkgRulesPack.config, baggingTable);
      Object.entries(prepAgg || {}).forEach(([id, q]) => { used[id] = (used[id] || 0) + Math.abs(Number(q) || 0); });
    } catch (e) {}
  });
  _prepSug.used = used; _prepSug.usedDay = today; _prepSug.usedReady = true;
}
// ── js/posgieo/pos_prep.v2.js
function prepSugOnUsage(prepAgg) {
  try {
    if (_prepSug.usedReady && _prepSug.usedDay === posDateKey())
      Object.entries(prepAgg || {}).forEach(([id, q]) => { _prepSug.used[id] = (_prepSug.used[id] || 0) + Math.abs(Number(q) || 0); });
    Object.keys(prepAgg || {}).forEach(id => _prepSug.touched.add(id));
    if (Object.keys(prepAgg || {}).length) prepSugRefresh(false);
  } catch (e) { console.warn('[Gợi ý mẻ] ghi lượt dùng lỗi', e); }
}
// ── js/posgieo/pos_prep.v2.js
function _prepSugLead(prep) {
  try { const m = JSON.parse(localStorage.getItem('prepSugLead_v1') || '{}'); if (m[prep.id]) return m[prep.id]; } catch (e) {}
  return Math.max(30, (Number(prep.prepTimeMinutes) || 0) + 20);
}
// ── js/posgieo/pos_prep.v2.js
function prepSugRefresh(full) {
  if (full !== false) _prepSug.full = true;
  if (_prepSug.busy) { _prepSug.again = true; return; }
  _prepSug.busy = true;
  setTimeout(() => { _prepSugRefreshImpl().catch(err => console.warn('[Gợi ý mẻ] lỗi', err))
    .finally(() => { _prepSug.busy = false; if (_prepSug.again) { _prepSug.again = false; prepSugRefresh(false); } }); }, 1500);
}
// ── js/posgieo/pos_prep.v2.js
async function _prepSugRefreshImpl() {
  if (!fstore || !db) return;
  await prepSugLoadHistory();
  if (!_prepSug.hist) { _prepSug.list = []; renderFifoAlertBar(); return; }
  if (!_prepSug.usedReady || _prepSug.usedDay !== posDateKey()) await _prepSugInitUsed();
  if (!PREP_ITEMS_CACHE_POS.length) {
    const ps = await fstore.collection('prep_items_gieogieo').get();
    PREP_ITEMS_CACHE_POS = ps.docs.map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => String(a.code || '').localeCompare(String(b.code || ''), 'vi'));
  }
  if (typeof ensureKhoItemsPOS === 'function') await ensureKhoItemsPOS().catch(() => {});
  const now = vnDate(), nowMin = now.getHours() * 60 + now.getMinutes();
  const dayStart = vnDate(now); dayStart.setHours(0, 0, 0, 0);
  const found = [];
  const full = _prepSug.full || Date.now() - _prepSug.rtAt > 10 * 60000 || vnDate(_prepSug.rtAt).getDate() !== now.getDate();
  const touched = _prepSug.touched; _prepSug.touched = new Set(); _prepSug.full = false;
  if (full) _prepSug.rtAt = Date.now();
  for (const prep of POS_PREP_CON_DUNG()) {
    const dm = prepSugDemand(_prepSug.sums, prep.id);
    if (dm.n < PREP_SUG.minDays || !(dm.d > 0)) continue;
    if (full || touched.has(prep.id) || !_prepSug.rt[prep.id]) {
      const snap = await UnitEngine.units.ref(prep.id).once('value');   // RT: đúng vai trò "lô đang còn"
      let st = 0, ck = false;
      Object.entries(snap.val() || {}).forEach(([id, u]) => {
        if (id === '__prepLock' || !u || u.finishedDebt || u.discardPending) return;
        st += Math.max(0, Number(u.unitBase) || 0);
        if (Number(u.openedAt) >= dayStart.getTime()) ck = true;
      });
      _prepSug.rt[prep.id] = { stock: st, cooked: ck };
    }
    const { stock, cooked } = _prepSug.rt[prep.id];
    const base = { prep, rem: _prepSug.hist.rem, dest: dm.d, nDays: dm.n, nowMin, used: _prepSug.used[prep.id] || 0,
      stock, pending: 0, cookedToday: cooked, leadMin: _prepSugLead(prep), khoItems: KHO_ITEMS_CACHE, isAtomic: UnitEngine.classify.isAtomic };
    if (prepSugEvaluate(base)) found.push(base);
  }
  // Có món cần nấu mới hỏi Firestore mẻ đang nấu (thường 0–2 lô) — tránh gợi ý trùng mẻ
  // mà máy khác vừa bắt đầu.
  if (found.length) {
    const cs = await fstore.collection('prep_batches_gieogieo').where('status', '==', 'cooking').get();
    const pend = {};
    cs.forEach(d => { const b = d.data(), p = PREP_ITEMS_CACHE_POS.find(x => x.id === b.prepId);
      const q = Number(b.qtyInitial) || (Number(b.batchRatio) || 1) * (Number(p && p.batchYield) || 0);   // lô ghi số mẻ ở batchRatio
      pend[b.prepId] = (pend[b.prepId] || 0) + q; if (p) found.find(f => f.prep.id === b.prepId && (f.cookedToday = true)); });
    found.forEach(f => { f.pending = pend[f.prep.id] || 0; });
  }
  _prepSug.list = found.map(f => ({ o: f, r: prepSugEvaluate(f) })).filter(x => x.r)
    .map(({ o, r }) => ({ prepId: o.prep.id, name: o.prep.name || '', unit: o.prep.unit || '', ...r, stock: o.stock }))
    .sort((a, b) => (a.runoutMin ?? 9999) - (b.runoutMin ?? 9999));
  _prepSug.lastAt = Date.now();
  renderFifoAlertBar();
  const box = document.getElementById('prepSugCard');
  if (box) box.outerHTML = prepSugCardHTML();
}
// ── js/posgieo/pos_prep.v2.js
function _prepSugTime(m) { return m == null ? '' : String(Math.floor(m / 60)).padStart(2, '0') + 'h' + String(m % 60).padStart(2, '0'); }
// ── js/posgieo/pos_prep.v2.js
function prepSugLineText(x) {
  const soMe = fmtPrepQty(x.ratio) + ' mẻ', luong = fmtPrepQty(Math.round(x.qty)) + ' ' + x.unit;
  const con = 'còn ~' + fmtPrepQty(Math.round(x.stock)) + ' ' + x.unit;
  const why = x.kind === 'morning' ? 'nấu đầu ngày, đủ bán tới khoảng 17h — chiều sẽ nhắc nấu bù nếu bán chạy'
    : x.kind === 'topup' ? con + (x.runoutMin != null ? ', dự kiến hết lúc ' + _prepSugTime(x.runoutMin) : '')
    : con + (x.runoutMin != null ? ', dự kiến hết lúc ' + _prepSugTime(x.runoutMin) : '') + (x.capped ? ' · giới hạn theo lượng bán kịp trong hạn dùng' : '');
  return { title: x.name + ' — nấu ' + soMe + ' (~' + luong + ')', why };
}
// ── js/posgieo/pos_prep.v2.js
function prepSugCardHTML() {
  const list = _prepSug.list || [];
  if (!list.length) return '<div id="prepSugCard"></div>';
  return `<div id="prepSugCard" class="wal-section" style="margin:0 0 14px;border:1.5px solid #f59e0b;background:#fffbeb;">
    <div class="wal-section-title" style="color:#92400e;">🔔 Nên nấu</div>
    ${list.map(x => { const t = prepSugLineText(x); return `<button onclick="prepSugPick('${x.prepId}',${x.ratio})" style="width:100%;text-align:left;padding:11px 12px;margin-top:6px;background:#fff;border:1.5px solid #fcd34d;border-radius:12px;font-family:'Google Sans',sans-serif;cursor:pointer;">
      <div style="font-size:14.5px;font-weight:800;color:#78350f;">${escHtmlPos(t.title)}</div>
      <div style="font-size:12px;color:#92400e;margin-top:2px;">${escHtmlPos(t.why)}</div></button>`; }).join('')}
    <div style="font-size:11px;color:#a16207;margin-top:6px;">Chỉ là gợi ý — vẫn chọn số mẻ khác được.</div>
  </div>`;
}
// ── js/posgieo/pos_prep.v2.js
function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
// ── js/posgieo/pos_prep.v2.js
function fmtPrepQty(n) {
  const v = Number(n) || 0;
  const r2 = Math.round(v * 100) / 100;
  return Number.isInteger(r2) ? r2.toLocaleString('vi-VN') : r2.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
}
// ── js/posgieo/pos_print_ui.v1.js
function posScanErrorText(err) {
  if (err === 'no-scanner') return 'Máy này không quét được — cần mở bằng app của quán (bản mới).';
  if (err === 'cancelled')  return 'Đã huỷ quét.';
  if (err === 'timeout')    return 'Máy quét không phản hồi — thử lại hoặc chọn mã bằng tay.';
  if (err === 'busy')       return 'Đang có một lượt quét khác.';
  return err || 'Không quét được.';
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
var PREP_SHORTAGE_RECON_COLL = 'prep_shortage_recons_gieogieo';
// ── js/posgieo/pos_shift_closing.v2.js
var PREP_SHORTAGE_TOL_PCT = 5;
// ── js/posgieo/pos_shift_closing.v2.js
function prepSubNorm(x) {
  return { kind: x.kind === 'item' ? 'item' : 'prep', id: x.id || x.prepId, ratio: Number(x.ratio) > 0 ? Number(x.ratio) : 1 };
}
// ── js/posgieo/pos_shift_closing.v2.js
async function prepShortageCollect() {
  const itemsSnap = await fstore.collection('prep_items_gieogieo').get();
  const shortage = {};
  await Promise.all(itemsSnap.docs.map(async d => {
    const p = d.data();
    let neg = 0;
    try {
      const rt = (await UnitEngine.units.ref(d.id).once('value')).val() || {};
      Object.keys(rt).forEach(k => { if (k !== '__prepLock') neg += Math.min(0, Number(rt[k] && rt[k].unitBase) || 0); });
    } catch (err) { neg = -(Number(p.pendingShortage) || 0); }
    const S = round2(Math.max(0, -(neg + Math.min(0, Number(p.untrackedPendingDelta) || 0))));
    if (S > 0.005) shortage[d.id] = S;
  }));
  return shortage;
}
// ── js/posgieo/pos_shift_closing.v2.js
function prepShortageBuild(data) {
  const { shortage, preps, nls, lotsByPrep, nlShort, prepVar, nlVar } = data;
  const tolPct = PREP_SHORTAGE_TOL_PCT / 100;
  const candidatesFor = (subs, R) => (subs || []).map(prepSubNorm).map(x => {
    const o = x.kind === 'item' ? nls[x.id] : preps[x.id];
    const v = x.kind === 'item' ? nlVar[x.id] : prepVar[x.id];
    if (!o || v === undefined || !(v < 0)) return null;           // chỉ loại HỤT sau đếm/cân cuối ca
    const need = round2(R * x.ratio), short = round2(-v);
    return { kind: x.kind, id: x.id, name: o.name || '', unit: o.unit || '', ratio: x.ratio,
      need, short, costPerUnit: Number(o.costPerUnit) || 0 };
  }).filter(Boolean).sort((a, b) => Math.abs(a.short - a.need) - Math.abs(b.short - b.need));
  const out = [];
  Object.keys(shortage || {}).forEach(prepId => {
    const p = preps[prepId] || {};
    const S = shortage[prepId];
    const lots = (lotsByPrep[prepId] || []).map(b => {
      const ratio = Number(b.batchRatio) || 1;
      const expected = round2(Number(b.declaredYieldTotal) > 0 ? Number(b.declaredYieldTotal) : (Number(p.batchYield) || 0) * ratio);
      const actual = round2(Number(b.qtyInitial) || 0);
      return { batchId: b.id, code: b.batchCode || '', ratio, expected, actual, shortfall: round2(Math.max(0, expected - actual)) };
    }).filter(l => l.expected > 0);
    const expectedTotal = lots.reduce((a, l) => a + l.expected, 0);
    const tol = round2(tolPct * (expectedTotal > 0 ? expectedTotal : (Number(p.batchYield) || 0)));
    const F = round2(lots.reduce((a, l) => a + l.shortfall, 0));
    const explained = (F > 0 && Math.abs(F - S) <= tol) ? S : round2(Math.min(S, F));
    const R = round2(S - explained);
    const candidates = R > tol ? candidatesFor(p.substitutes, R) : [];
    out.push({
      sourceKind: 'prep', prepId, prepName: p.name || '', unit: p.unit || '', costPerUnit: Number(p.costPerUnit) || 0,
      shortageQty: S, lots, newLotShortfall: F, tolerance: tol, explainedByNewLot: explained, remainder: R,
      status: R <= tol ? 'explained' : (candidates.length ? 'ask' : 'unexplained'), candidates
    });
  });
  Object.keys(nlShort || {}).forEach(itemId => {
    const it = nls[itemId];
    if (!it || !(it.substitutes || []).length) return; // không cấu hình bù — khoản này đã nằm ở Sổ lệch tem
    const Q = nlShort[itemId].qty;
    const candidates = candidatesFor(it.substitutes, Q);
    out.push({
      sourceKind: 'item', prepId: itemId, prepName: it.name || '', unit: it.unit || '', costPerUnit: Number(it.costPerUnit) || 0,
      shortageQty: Q, lots: [], newLotShortfall: 0, tolerance: 0, explainedByNewLot: 0, remainder: Q,
      status: candidates.length ? 'ask' : 'unexplained', candidates, anomalyIds: nlShort[itemId].ids
    });
  });
  return out;
}
// ── js/posgieo/pos_shift_closing.v2.js
function prepShortageAllocate(r, picked, usedShort) {
  let left = r.remainder;
  const subs = [];
  picked.forEach(c => {
    if (!(left > 0.005)) return;
    const key = c.kind + ':' + c.id;
    const avail = round2(c.short - (usedShort[key] || 0));
    const qty = round2(Math.min(avail, left * c.ratio));
    if (!(qty > 0.005)) return;
    usedShort[key] = round2((usedShort[key] || 0) + qty);
    left = round2(left - qty / c.ratio);
    subs.push({ kind: c.kind, id: c.id, prepId: c.id, prepName: c.name, unit: c.unit, ratio: c.ratio,
      expectedQty: qty, observedShortQty: c.short, costPerUnit: c.costPerUnit, coversQty: round2(qty / c.ratio) });
  });
  return { subs, uncovered: Math.max(0, left) };
}
// ── js/posgieo/pos_shift_closing.v2.js
function prepUntrackedSales(rows, fromMs, toMs) {
  const rev = new Set((rows || []).filter(t => String(t.type || '').toUpperCase() === 'ADJUSTMENT' && t.reversal === true).map(t => t.referenceId).filter(Boolean));
  const events = (rows || []).filter(t => String(t.type || '').toUpperCase() === 'CONSUMPTION' && !(t.unitAllocations || []).length && !t.prepRecon && !(t.referenceId && rev.has(t.referenceId)))
    .map(t => ({ at: t.createdAt || '', ms: Date.parse(t.createdAt || ''), qty: Math.abs(Number(t.qty) || 0), ref: t.referenceId || t.id }))
    .filter(e => e.qty > 0 && Number.isFinite(e.ms) && e.ms > fromMs && e.ms <= toMs).sort((a, b) => a.ms - b.ms);
  return { events, qty: round2(events.reduce((a, e) => a + e.qty, 0)) };
}
// ── js/posgieo/pos_shift_closing.v2.js
var _prepUntrackedAsk = null;
// ── js/posgieo/pos_shift_closing.v2.js
async function prepUntrackedAskOnCheckOut(emp, shift) {
  const day = posDateKey();
  let preps;
  try { preps = (await fstore.collection('prep_items_gieogieo').where('untrackedPendingDelta', '<', 0).get()).docs.map(d => ({ id: d.id, ...d.data() })); }
  catch (err) { console.warn('[BTP âm] không đọc được BTP bán không lô — không chặn check-out', err); return false; }
  if (!preps.length) return false;
  const fromMs = Date.parse(shift.checkedInAt || ''), toMs = Date.now(), rows = [];
  for (const p of preps) {
    try {
      const recId = (day + '_' + p.id).replace(/[^\w\-]/g, '_');
      const [tx, rec] = await Promise.all([fstore.collection('prep_transactions_gieogieo').where('prepId', '==', p.id).where('businessDate', '==', day).get(),
        fstore.collection(PREP_SHORTAGE_RECON_COLL).doc(recId).get()]);
      const r = rec.exists ? rec.data() : {};
      if ((r.checkoutAnswers || {})[shift.id] || ['substitution_confirmed', 'dismissed'].includes(r.status)) continue;
      const u = prepUntrackedSales(tx.docs.map(d => ({ id: d.id, ...d.data() })), Number.isFinite(fromMs) ? fromMs : 0, toMs);
      if (u.qty > 0.005) rows.push({ p, recId, ...u, subs: (p.substitutes || []).map(prepSubNorm) });
    } catch (err) { console.warn('[BTP âm] bỏ qua câu hỏi của', p.id, err); }
  }
  if (!rows.length) return false;
  const need = [...new Set(rows.flatMap(r => r.subs.map(s => s.kind + ':' + s.id)))];
  const names = {};
  await Promise.all(need.map(async k => { const [kind, id] = k.split(':');
    try { const d = await fstore.collection(kind === 'item' ? 'inventory_items_gieogieo' : 'prep_items_gieogieo').doc(id).get(); names[k] = d.exists ? (d.data().name || id) : id; } catch (e) { names[k] = id; } }));
  rows.forEach(r => { r.subs = r.subs.map(s => ({ ...s, name: names[s.kind + ':' + s.id] || s.id })); });
  _prepUntrackedAsk = { emp, shift, day, rows, answers: {} };
  renderPrepUntrackedAsk();
  return true;
}
// ── js/posgieo/pos_shift_closing.v2.js
async function prepUntrackedSubmit() {
  const st = _prepUntrackedAsk; if (!st || st.busy) return;
  if (st.rows.some((r, i) => !st.answers[i])) { document.getElementById('puaMsg').textContent = 'Trả lời hết các món trước khi check-out'; return; }
  st.busy = true;
  try {
    const at = vnDate().toISOString();
    for (let i = 0; i < st.rows.length; i++) {
      const r = st.rows[i];
      await fstore.collection(PREP_SHORTAGE_RECON_COLL).doc(r.recId).set({ prepId: r.p.id, prepName: r.p.name || '', unit: r.p.unit || '', businessDate: st.day, sourceKind: 'prep',
        checkoutAnswers: { [st.shift.id]: { employeeId: st.emp.id, employeeName: st.emp.fullName || '', at, choice: st.answers[i], qty: r.qty, events: r.events.length } } }, { merge: true });
    }
    document.getElementById('prep-untracked-overlay')?.remove(); _prepUntrackedAsk = null;
    toast('✅ Đã ghi câu trả lời');
    await doCheckOut();
  } catch (err) { console.error('[BTP âm] lưu câu trả lời lỗi', err); const m = document.getElementById('puaMsg'); if (m) m.textContent = 'Chưa lưu được: ' + (err.message || err); st.busy = false; }
}
// ── js/posgieo/pos_shift_closing.v2.js
function prepShortagePrefillFromCheckout(row, rec) {
  const ans = Object.values((rec && rec.checkoutAnswers) || {});
  if (!ans.length) return null;
  const keys = new Set((row.candidates || []).map(c => c.kind + ':' + c.id));
  const picked = new Set(ans.map(a => String(a.choice || '')).filter(c => c.startsWith('sub:')).map(c => c.slice(4)).filter(k => keys.has(k)));
  return { answer: picked.size ? picked : 'none', staff: [...new Set(ans.map(a => a.employeeName).filter(Boolean))].join(', ') };
}
// ── js/posgieo/pos_shift_closing.v2.js
var _prepShortAsk = null;
// ── js/posgieo/pos_shift_closing.v2.js
async function prepShortageAskIfNeeded() {
  const day = shiftState.businessDate;
  let cl;
  try { cl = (await fstore.collection('daily_closings_gieogieo').doc(day).get()).data() || {}; }
  catch (err) { console.warn('[BTP âm] không đọc được phiếu kết ca — bỏ qua bước hỏi bù', err); return false; }
  if (cl.prepShortageAnswered) return false;
  try {
    // Không có BTP nào để cân (không lô nào đang mở) → bước cân bị bỏ qua, khoản âm chưa được
    // chụp/đóng (vd bán trước khi nấu, cả ngày không nấu). Chụp và đóng ngay tại đây.
    if (!cl.prepShortage) {
      const sh = await prepShortageCollect();
      await UnitEngine.prep.shortageClearAll(sh);
      cl.prepShortage = sh;
      await fstore.collection('daily_closings_gieogieo').doc(day).set({ prepShortage: sh }, { merge: true });
    }
    const [pSnap, nSnap, lotSnap, anSnap] = await Promise.all([
      fstore.collection('prep_items_gieogieo').get(),
      fstore.collection('inventory_items_gieogieo').get(),
      fstore.collection('prep_batches_gieogieo').where('businessDate', '==', day).get(),
      fstore.collection(STOCK_ANOMALY_COLL).where('businessDate', '==', day).get()
    ]);
    const preps = {}, nls = {}, lotsByPrep = {}, nlShort = {}, prepVar = {}, nlVar = {};
    pSnap.docs.forEach(d => { preps[d.id] = { id: d.id, ...d.data() }; });
    nSnap.docs.forEach(d => { nls[d.id] = { id: d.id, ...d.data() }; });
    lotSnap.docs.forEach(d => { const b = d.data();
      if (b.prepId && b.finishedAt) (lotsByPrep[b.prepId] = lotsByPrep[b.prepId] || []).push({ id: d.id, ...b }); });
    // Cộng ròng: bán không tem (âm) trừ đi phần hoàn ngoài tem (dương, vd xoá bill) cùng ngày.
    anSnap.docs.forEach(d => { const a = d.data();
      if (a.status !== 'open' || !['no_open_tem', 'atomic_unscanned', 'reversal_outside_tem'].includes(a.kind)) return;
      const g = nlShort[a.itemId] || (nlShort[a.itemId] = { qty: 0, ids: [] });
      g.qty = round2(g.qty - (Number(a.qty) || 0)); g.ids.push(d.id); });
    Object.keys(nlShort).forEach(k => { if (!(nlShort[k].qty > 0.005)) delete nlShort[k]; });
    (cl.prepCountLines || []).forEach(l => { prepVar[l.prepId] = round2((Number(l.countedQty) || 0) - (Number(l.systemQty) || 0)); });
    (cl.shiftInventoryCloseLines || []).forEach(l => {
      if (l.countedQty == null || l.expectedQty == null) return; // món có tem chưa xác nhận đủ mã — không phải số hụt
      nlVar[l.itemId] = round2((Number(l.countedQty) || 0) - (Number(l.expectedQty) || 0)); });
    const rows = prepShortageBuild({ shortage: cl.prepShortage || {}, preps, nls, lotsByPrep, nlShort, prepVar, nlVar });
    if (!rows.length) {
      await fstore.collection('daily_closings_gieogieo').doc(day).set({ prepShortageAnswered: true }, { merge: true });
      return false;
    }
    // [BTP ÂM 23/10] Câu đã trả lời lúc check-out điền sẵn; trả lời đủ thì không hỏi lại.
    const answers = {};
    await Promise.all(rows.map(async (r, i) => {
      if (r.status !== 'ask') return;
      try {
        const rid = (day + (r.sourceKind === 'item' ? '_nl_' : '_') + r.prepId).replace(/[^\w\-]/g, '_');
        const rec = await fstore.collection(PREP_SHORTAGE_RECON_COLL).doc(rid).get();
        const pf = prepShortagePrefillFromCheckout(r, rec.exists ? rec.data() : null);
        if (pf) { answers[i] = pf.answer; r.checkoutStaff = pf.staff; }
      } catch (e) { console.warn('[BTP âm] không đọc được câu trả lời lúc check-out', r.prepId, e); }
    }));
    _prepShortAsk = { day, rows, answers };
    if (!rows.some((r, i) => r.status === 'ask' && !answers[i])) { await prepShortageSubmitAnswers(true); return false; }
    renderPrepShortageAsk();
    return true;
  } catch (err) {
    console.warn('[BTP âm] dựng câu hỏi bù lỗi — không chặn kết ca', err);
    return false;
  }
}
// ── js/posgieo/pos_shift_closing.v2.js
async function prepShortageSubmitAnswers(auto) {
  const st = _prepShortAsk; if (!st) return;
  if (_posSubmitBusy && !auto) { toast('⏳ Đang xử lý...'); return; }
  const askIdx = st.rows.map((r, i) => r.status === 'ask' ? i : -1).filter(i => i >= 0);
  if (!auto && askIdx.some(i => !st.answers[i])) { toast('⚠️ Trả lời hết các món trước khi xác nhận'); return; }
  let staffEmp = { fullName: '', id: '' };
  if (!auto) {
    staffEmp = await resolveStaffPinWorkedToday('prepShortStaff');
    if (!staffEmp) return;
    _posSubmitBusy = true;
  }
  const now = vnDate().toISOString();
  const usedShort = {};
  try {
    // [CÂN THEO MÃ] NL có tem đã cân chốt cuối ca: tem đã mang số THẬT (đã gồm phần lấy đi bù),
    // phần hụt đã ghi "hao hụt cân cuối ca". Nếu nhân viên xác nhận phần hụt đó là dùng bù BTP
    // thì chỉ chuyển loại (hao hụt → tiêu hao), không trừ tem thêm lần nữa.
    const clDoc = await fstore.collection('daily_closings_gieogieo').doc(st.day).get();
    const weighedTem = new Map(((clDoc.exists && clDoc.data().shiftInventoryCloseLines) || [])
      .filter(l => l.mode === 'tem' && l.status === 'reconciled' && l.opId).map(l => [l.itemId, l.opId]));
    for (let i = 0; i < st.rows.length; i++) {
      const r = st.rows[i];
      const a = st.answers[i];
      const picked = a instanceof Set ? r.candidates.filter(c => a.has(c.kind + ':' + c.id)) : [];
      const { subs, uncovered } = prepShortageAllocate(r, picked, usedShort);
      const status = r.status === 'explained' ? 'explained' : (subs.length ? 'substitution_pending' : 'unexplained');
      const id = (st.day + (r.sourceKind === 'item' ? '_nl_' : '_') + r.prepId).replace(/[^\w\-]/g, '_');
      // NL dùng thẳng được xác nhận đã dùng để bù → trừ vào tem đang mở (FIFO) như một lượt dùng thật.
      // Bấm lại / cân lại rồi trả lời lại: KHÔNG ghi đè mục Quản lý đã xử lý, KHÔNG trừ tem lần 2.
      const existing = await fstore.collection(PREP_SHORTAGE_RECON_COLL).doc(id).get();
      if (existing.exists && ['substitution_confirmed', 'dismissed'].includes(existing.data().status)) continue;
      for (const sub of subs.filter(x => x.kind === 'item')) {
        const substTxId = 'subst_' + id + '_' + sub.id;
        if (weighedTem.has(sub.id)) {
          // Chuyển loại NGAY TRÊN dòng hao hụt cân cuối ca (giảm qty) + 1 dòng CONSUMPTION, cùng
          // một transaction. Không đi qua applyStockTransactionPOS: lượng này đã rời quầy/tem từ
          // lúc ghi hao hụt, ghi lại qua đó sẽ trừ quầy/cộng refill thêm một lần nữa.
          await UnitEngine.shift.reclassToConsumption({ itemId: sub.id, qty: sub.expectedQty, day: st.day,
            opId: weighedTem.get(sub.id), txId: substTxId, reconId: id, prepId: r.prepId, prepName: r.prepName,
            unit: sub.unit, staffEmp })
            .catch(err => console.warn('[BTP âm] chuyển hao hụt cân cuối ca sang dùng bù lỗi', sub.id, err));
          continue;
        }
        if ((await fstore.collection('stock_transactions_gieogieo').doc(substTxId).get()).exists) continue;
        const ref = { type: 'substitution', id, note: 'Dùng bù cho ' + r.prepName };
        const allocations = await UnitEngine.consume.allocate(sub.id, sub.expectedQty, undefined, ref)
          .catch(err => { console.warn('[BTP âm] trừ tem NL dùng bù lỗi', sub.id, err); return []; });
        await UnitEngine.ledger.apply({
          itemId: sub.id, type: 'CONSUMPTION', qty: -sub.expectedQty,
          note: 'Dùng bù cho ' + r.prepName + ' (nhân viên xác nhận cuối ca)',
          staff: staffEmp.fullName, staffEmployeeId: staffEmp.id, referenceId: id,
          deriveFromUnits: allocations.length > 0, businessDate: st.day, txId: substTxId,
          meta: { substitutionFor: r.prepId, substitutionReconId: id, ...(allocations.length ? { fifoAllocations: allocations } : {}) }
        }).catch(err => console.warn('[BTP âm] ghi sổ NL dùng bù lỗi', sub.id, err));
      }
      const { candidates, ...rest } = r;
      // merge: giữ câu trả lời lúc check-out (checkoutAnswers) đã ghi vào cùng phiếu.
      const { checkoutStaff, ...restClean } = rest;
      await fstore.collection(PREP_SHORTAGE_RECON_COLL).doc(id).set({
        ...restClean, status, businessDate: st.day, createdAt: now,
        candidates, substitutions: subs, uncoveredQty: round2(uncovered),
        staffAnswer: r.status !== 'ask' ? null : (a === 'none' ? 'none' : subs.map(x => x.kind + ':' + x.id)),
        staff: staffEmp.fullName || checkoutStaff || '', staffEmployeeId: staffEmp.id || ''
      }, { merge: true });
      if (status !== 'explained') {
        await fstore.collection('alerts_gieogieo').doc('prep_shortage_' + id).set({
          type: 'prep_shortage_recon', severity: status === 'unexplained' ? 'danger' : 'warning', status: 'new',
          businessDate: st.day, createdAt: now, prepId: r.prepId, itemName: r.prepName, reconId: id,
          title: status === 'substitution_pending'
            ? `${r.prepName}: nhân viên xác nhận đã bù bằng ${subs.map(x => x.prepName).join(', ')} — hệ thống tự đối chiếu số cân`
            : `${r.prepName}: thiếu ${fmtPrepQty(r.remainder)} ${r.unit} chưa giải thích được`
        }, { merge: true }).catch(() => {});
      }
    }
    await fstore.collection('daily_closings_gieogieo').doc(st.day).set({ prepShortageAnswered: true, prepShortageAnsweredAt: now }, { merge: true });
    _prepShortAsk = null;
    if (!auto) await _continueAfterShiftInventoryClosePOS();
  } catch (err) {
    console.error('[BTP âm] lưu câu trả lời lỗi', err);
    toast('❌ Chưa lưu được: ' + (err.message || err));
  } finally { if (!auto) _posSubmitBusy = false; }
}
// ── js/posgieo/pos_shift_closing.v2.js
var _shiftInventoryCountStatePOS = { phase:'', lines:[] };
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
function shiftWeighUnitPOS(i,j){
  const l=_shiftInventoryCountStatePOS.lines[i];
  return (l && l.mode==='tem') ? { l, u: l.units[j] } : { l:null, u:null };
}
// ── js/posgieo/pos_shift_closing.v2.js
function shiftWeighConfirmPOS(i,j,via,reason){
  const {u}=shiftWeighUnitPOS(i,j); if(!u) return;
  u.state='confirmed'; u.confirmVia=via; u.manualReason=reason||''; u.pickingManual=false;
  UnitEngine.shift.resetUnit(u);
  shiftWeighRerenderLinePOS(i);
}
// ── js/posgieo/pos_shift_closing.v2.js
async function shiftWeighScanPOS(i,j){
  const {l}=shiftWeighUnitPOS(i,j); if(!l || l._rtDone) return;
  const r=await posScan();
  if(!r.ok){ if(r.error!=='cancelled') toast('⚠️ '+posScanErrorText(r.error)); return; }
  const ma=String(r.code||'').trim().toUpperCase();
  if(!ma) return;
  const k=l.units.findIndex(u=>String(u.code||'').toUpperCase()===ma);
  if(k>=0){
    if(l.units[k].state==='confirmed'){ toast('ℹ️ Mã '+ma+' đã xác nhận rồi'); return; }
    if(k!==j) toast('ℹ️ Đây là mã '+ma+' — đã ghi vào đúng ô của mã đó');
    shiftWeighConfirmPOS(i,k,'scan','');
    return;
  }
  const other=_shiftInventoryCountStatePOS.lines.find(x=>x.mode==='tem'&&x.units.some(u=>String(u.code||'').toUpperCase()===ma));
  if(other){ toast('⚠️ Mã '+ma+' là của '+other.itemName+' — cân ở món đó'); return; }
  const c=await UnitEngine.codes.find(ma);
  if(!c){ toast('⚠️ Không tìm thấy mã '+ma); return; }
  if(chanMaTrung(c)) return;
  const k2=l.units.findIndex(u=>u.id===c.id);
  if(k2>=0){
    const u=l.units[k2];
    if(u.state==='confirmed'){ toast('ℹ️ Mã '+ma+' đã xác nhận rồi'); return; }
    u.code=c.code||ma;   // tem đã cấp lại — hiện đúng mã đang dán trên chai
    shiftWeighConfirmPOS(i,k2,'scan','');
    return;
  }
  const otherById=_shiftInventoryCountStatePOS.lines.find(x=>x.mode==='tem'&&x.units.some(u=>u.id===c.id));
  if(otherById){ toast('⚠️ Mã '+ma+' là của '+otherById.itemName+' — cân ở món đó'); return; }
  if(c.itemId!==l.itemId){ toast('⚠️ Mã '+ma+' là của '+(c.itemName||'nguyên liệu khác')+', không phải '+l.itemName); return; }
  // Bước cân KHÔNG tự mở mã (đúng nguyên tắc: quét ở đây chỉ để xác nhận). Chai đã mở thật mà
  // hệ thống còn ghi chưa mở thì phải đi đúng luồng mở ở Kho, rồi tải lại ô của món này.
  if(c.status==='sealed'){ l.needReload=true; shiftWeighRerenderLinePOS(i); toast('⚠️ Mã '+ma+' chưa được mở trên hệ thống — vào Kho quét mở mã này, rồi bấm "Tải lại mã"'); return; }
  if(c.status==='open'){
    const live=(await UnitEngine.units.ref(c.itemId).child(c.id).once('value').catch(()=>null));
    const v=live&&live.val();
    if(v && !v.finishedDebt && !v.discardPending){ l.needReload=true; shiftWeighRerenderLinePOS(i); toast('ℹ️ Mã '+ma+' vừa mở sau khi tải danh sách — bấm "Tải lại mã"'); return; }
    // Sổ ghi đang mở nhưng realtime không có mã này — cân ở đây không ghi vào đâu được.
    toastAutoReport('⚠️ Mã '+ma+' đang mở trên sổ nhưng mất đồng bộ realtime — không cân được mã này',
      'Mã đang mở bị mất khỏi realtime (phát hiện khi cân cuối ca)', { ref: ma, itemName: l.itemName });
    return;
  }
  toast('⚠️ Mã '+ma+' không còn đang mở (đã báo hết/huỷ) — không cân mã này');
}
// ── js/posgieo/pos_shift_closing.v2.js
function shiftWeighPickManualPOS(i,j,on){
  const {l,u}=shiftWeighUnitPOS(i,j); if(!u || l._rtDone) return;
  u.pickingManual=!!on; shiftWeighRerenderLinePOS(i);
}
// ── js/posgieo/pos_shift_closing.v2.js
function shiftWeighManualConfirmPOS(i,j){
  const el=document.querySelector(`input[name="swReason${i}_${j}"]:checked`);
  if(!el){ toast('⚠️ Chọn lý do không quét được mã'); return; }
  shiftWeighConfirmPOS(i,j,'manual',el.value);
}
// ── js/posgieo/pos_shift_closing.v2.js
function shiftWeighMissingPOS(i,j,on){
  const {l,u}=shiftWeighUnitPOS(i,j); if(!u || l._rtDone) return;
  u.state=on?'missing':'pending'; u.confirmVia=''; u.manualReason=''; u.pickingManual=false;
  UnitEngine.shift.resetUnit(u);
  shiftWeighRerenderLinePOS(i);
}
// ── js/posgieo/pos_shift_closing.v2.js
async function shiftWeighReloadLinePOS(i){
  const l=_shiftInventoryCountStatePOS.lines[i]; if(!l || l.mode!=='tem' || l._rtDone) return;
  try{
    const node=(await UnitEngine.units.ref(l.itemId).once('value')).val();
    const {open}=shiftWeighSplitRtPOS(node);
    const old=new Map(l.units.map(u=>[u.id,u]));
    l.units=open.map(u=>{ const o=old.get(u.id); return (o && !o.gone) ? o : shiftWeighNewUnitPOS(u); });
    l.needReload=false;
    if(!l.units.length) toast('ℹ️ '+l.itemName+' không còn mã nào đang mở — món này không cần cân');
    shiftWeighRerenderLinePOS(i);
  }catch(err){ toast('⚠️ Không tải lại được mã: '+(err.message||err)); }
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
var STOCK_MANUAL_REASONS = [
  { k: 'tem_mo',    label: 'Tem mờ / rách, không quét được' },
  { k: 'tem_bong',  label: 'Tem bong mất' },
  { k: 'may_loi',   label: 'Máy quét lỗi' },
  { k: 'chua_tem',  label: 'Chưa có tem (nhập trước khi bật tính năng)' }
];
// ── js/posgieo/pos_stock_units.v1.js
var STOCK_OPEN_LIST = [];
// ── js/posgieo/pos_stock_units.v1.js
async function loadOpenContainers() { STOCK_OPEN_LIST = await UnitEngine.units.listOpen(); return STOCK_OPEN_LIST; }
// ── js/posgieo/pos_stock_units.v1.js
function chanMaTrung(c) {
  if (!c || !c._trungMa) return false;
  toastAutoReport('⛔ Mã ' + c.code + ' đang trùng trên ' + c.soChai + ' phần — chọn tay đúng thứ đang cầm', 'Mã tem bị trùng — cần cấp lại mã', { ref: c.code || '', itemName: c.itemName || '' });
  return true;
}
// ── js/posgieo/pos_stock_units.v1.js
var STOCK_ANOMALY_COLL = 'stock_anomalies_gieogieo';
// ── js/posgieo/pos_ui.v1.js
function escHtmlPos(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
// ── posgieo.html
var _posSubmitBusy = false;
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
var RECIPES_CACHE_POS = null;
// ── posgieo.html
var RECIPES_CACHE_POS_AT = 0;
// ── posgieo.html
var RECIPES_CACHE_POS_TTL = 5 * 60 * 1000;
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
// ── posgieo.html
var _mapDocs = snap => { const m = {}; snap.forEach(d => { m[d.id] = d.data(); }); return m; };
// ── posgieo.html
async function ensureRecipesLoadedPOS() {
  await _posLiveSubscribe('recipes', fstore.collection('recipes_gieogieo'), snap => { RECIPES_CACHE_POS = _mapDocs(snap); RECIPES_CACHE_POS_AT = Date.now(); });
  if (_posLiveOk('recipes') && RECIPES_CACHE_POS) return RECIPES_CACHE_POS;
  const now = Date.now();
  if (RECIPES_CACHE_POS && (now - RECIPES_CACHE_POS_AT) < RECIPES_CACHE_POS_TTL) return RECIPES_CACHE_POS;
  const snap = await fstore.collection('recipes_gieogieo').get();
  const map = {};
  snap.forEach(d => { map[d.id] = d.data(); });
  RECIPES_CACHE_POS = map;
  RECIPES_CACHE_POS_AT = now;
  return map;
}
// ── posgieo.html
var TOPPING_RECIPES_CACHE_POS = null;
// ── posgieo.html
var TOPPING_RECIPES_CACHE_POS_AT = 0;
// ── posgieo.html
async function ensureToppingRecipesLoadedPOS() {
  await _posLiveSubscribe('toppingRecipes', fstore.collection('topping_recipes_gieogieo'), snap => { TOPPING_RECIPES_CACHE_POS = _mapDocs(snap); TOPPING_RECIPES_CACHE_POS_AT = Date.now(); });
  if (_posLiveOk('toppingRecipes') && TOPPING_RECIPES_CACHE_POS) return TOPPING_RECIPES_CACHE_POS;
  const now = Date.now();
  if (TOPPING_RECIPES_CACHE_POS && (now - TOPPING_RECIPES_CACHE_POS_AT) < RECIPES_CACHE_POS_TTL) return TOPPING_RECIPES_CACHE_POS;
  const snap = await fstore.collection('topping_recipes_gieogieo').get();
  const map = {};
  snap.forEach(d => { map[d.id] = d.data(); });
  TOPPING_RECIPES_CACHE_POS = map;
  TOPPING_RECIPES_CACHE_POS_AT = now;
  return map;
}
// ── posgieo.html
var PACKAGING_PRESETS_CACHE_POS = null;
// ── posgieo.html
var PACKAGING_PRESETS_CACHE_POS_AT = 0;
// ── posgieo.html
async function ensurePackagingPresetsLoadedPOS() {
  await _posLiveSubscribe('pkgPresets', fstore.collection('packaging_presets_gieogieo'), snap => { PACKAGING_PRESETS_CACHE_POS = _mapDocs(snap); PACKAGING_PRESETS_CACHE_POS_AT = Date.now(); });
  if (_posLiveOk('pkgPresets') && PACKAGING_PRESETS_CACHE_POS) return PACKAGING_PRESETS_CACHE_POS;
  const now = Date.now();
  if (PACKAGING_PRESETS_CACHE_POS && (now - PACKAGING_PRESETS_CACHE_POS_AT) < RECIPES_CACHE_POS_TTL) return PACKAGING_PRESETS_CACHE_POS;
  const snap = await fstore.collection('packaging_presets_gieogieo').get();
  const map = {};
  snap.forEach(d => { map[d.id] = d.data(); });
  PACKAGING_PRESETS_CACHE_POS = map;
  PACKAGING_PRESETS_CACHE_POS_AT = now;
  return map;
}
// ── posgieo.html
var PACKAGING_ITEM_OVERRIDES_CACHE_POS = null;
// ── posgieo.html
var PACKAGING_ITEM_OVERRIDES_CACHE_POS_AT = 0;
// ── posgieo.html
async function ensurePackagingItemOverridesLoadedPOS() {
  await _posLiveSubscribe('pkgOverrides', fstore.collection('packaging_item_overrides_gieogieo'), snap => { PACKAGING_ITEM_OVERRIDES_CACHE_POS = _mapDocs(snap); PACKAGING_ITEM_OVERRIDES_CACHE_POS_AT = Date.now(); });
  if (_posLiveOk('pkgOverrides') && PACKAGING_ITEM_OVERRIDES_CACHE_POS) return PACKAGING_ITEM_OVERRIDES_CACHE_POS;
  const now = Date.now();
  if (PACKAGING_ITEM_OVERRIDES_CACHE_POS && (now - PACKAGING_ITEM_OVERRIDES_CACHE_POS_AT) < RECIPES_CACHE_POS_TTL) return PACKAGING_ITEM_OVERRIDES_CACHE_POS;
  const snap = await fstore.collection('packaging_item_overrides_gieogieo').get();
  const map = {};
  snap.forEach(d => { map[d.id] = d.data(); });
  PACKAGING_ITEM_OVERRIDES_CACHE_POS = map;
  PACKAGING_ITEM_OVERRIDES_CACHE_POS_AT = now;
  return map;
}
// ── posgieo.html
var PACKAGING_BAGGING_DEFAULTS_POS = { trayThreshold: 6, bagSingle: { items: [] }, bagDouble: { items: [] }, tray: { items: [] } };
// ── posgieo.html
var PACKAGING_BAGGING_RULES_CACHE_POS = null;
// ── posgieo.html
var PACKAGING_BAGGING_RULES_CACHE_POS_AT = 0;
// ── posgieo.html
async function ensurePackagingBaggingRulesLoadedPOS() {
  await _posLiveSubscribe('pkgBagRules', fstore.collection('packaging_bagging_rules_gieogieo').doc('current'), doc => {
    PACKAGING_BAGGING_RULES_CACHE_POS = { ...PACKAGING_BAGGING_DEFAULTS_POS, ...(doc.exists ? doc.data() : {}) };
    PACKAGING_BAGGING_RULES_CACHE_POS_AT = Date.now();
  });
  if (_posLiveOk('pkgBagRules') && PACKAGING_BAGGING_RULES_CACHE_POS) return PACKAGING_BAGGING_RULES_CACHE_POS;
  const now = Date.now();
  if (PACKAGING_BAGGING_RULES_CACHE_POS && (now - PACKAGING_BAGGING_RULES_CACHE_POS_AT) < RECIPES_CACHE_POS_TTL) return PACKAGING_BAGGING_RULES_CACHE_POS;
  const doc = await fstore.collection('packaging_bagging_rules_gieogieo').doc('current').get();
  PACKAGING_BAGGING_RULES_CACHE_POS = { ...PACKAGING_BAGGING_DEFAULTS_POS, ...(doc.exists ? doc.data() : {}) };
  PACKAGING_BAGGING_RULES_CACHE_POS_AT = now;
  return PACKAGING_BAGGING_RULES_CACHE_POS;
}
// ── posgieo.html
function computeBaggingPlanPOS(cups, trayThreshold) {
  const total = cups.length;
  if (!total) return { bagSingle: 0, bagDouble: 0, tray: 0 };
  const threshold = Number(trayThreshold) || 0;
  if (threshold > 0 && total >= threshold) return { bagSingle: 0, bagDouble: 0, tray: 1 };
  const riengCount = cups.filter(c => c === 'rieng').length;
  const chungCount = total - riengCount;
  const chungDouble = Math.floor(chungCount / 2);
  const chungSingle = chungCount % 2;
  return { bagSingle: chungSingle, bagDouble: riengCount + chungDouble, tray: 0 };
}
// ── posgieo.html
var PKG_GROUPS_POS = ['ly', 'nap', 'muong', 'onghut', 'hu', 'da'];
// ── posgieo.html
var PKG_GROUP_MODE_POS = { ly:'exclusive', nap:'exclusive', muong:'exclusive', onghut:'exclusive', hu:'additive', da:'exclusive' };
// ── posgieo.html
var PKG_RULES_CONFIG_DEFAULTS_POS = { triggerToppingIds:[], triggerPrepIds:[], jarToppingIds:[] };
// ── posgieo.html
var PACKAGING_RULES_CACHE_POS = null;
// ── posgieo.html
var PACKAGING_RULES_CACHE_POS_AT = 0;
// ── posgieo.html
var PACKAGING_RULES_CONFIG_CACHE_POS = null;
// ── posgieo.html
async function ensurePackagingRulesLoadedPOS() {
  await Promise.all([
    _posLiveSubscribe('pkgRules', fstore.collection('packaging_rules_gieogieo'), snap => {
      PACKAGING_RULES_CACHE_POS = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    }),
    _posLiveSubscribe('pkgRulesCfg', fstore.collection('packaging_rules_config_gieogieo').doc('current'), doc => {
      PACKAGING_RULES_CONFIG_CACHE_POS = { ...PKG_RULES_CONFIG_DEFAULTS_POS, ...(doc.exists ? doc.data() : {}) };
    })
  ]);
  if (_posLiveOk('pkgRules') && _posLiveOk('pkgRulesCfg') && PACKAGING_RULES_CACHE_POS && PACKAGING_RULES_CONFIG_CACHE_POS) {
    PACKAGING_RULES_CACHE_POS_AT = Date.now();
    return { rules: PACKAGING_RULES_CACHE_POS, config: PACKAGING_RULES_CONFIG_CACHE_POS };
  }
  const now = Date.now();
  if (PACKAGING_RULES_CACHE_POS && (now - PACKAGING_RULES_CACHE_POS_AT) < RECIPES_CACHE_POS_TTL) {
    return { rules: PACKAGING_RULES_CACHE_POS, config: PACKAGING_RULES_CONFIG_CACHE_POS };
  }
  const [rulesSnap, cfgDoc] = await Promise.all([
    fstore.collection('packaging_rules_gieogieo').get(),
    fstore.collection('packaging_rules_config_gieogieo').doc('current').get()
  ]);
  PACKAGING_RULES_CACHE_POS = rulesSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  PACKAGING_RULES_CONFIG_CACHE_POS = { ...PKG_RULES_CONFIG_DEFAULTS_POS, ...(cfgDoc.exists ? cfgDoc.data() : {}) };
  PACKAGING_RULES_CACHE_POS_AT = now;
  return { rules: PACKAGING_RULES_CACHE_POS, config: PACKAGING_RULES_CONFIG_CACHE_POS };
}
// ── posgieo.html
function _normIcePOS(ice) { return ice === 'rieng' ? 'rieng' : 'chung'; }
// ── posgieo.html
function _lineHasToppingTriggerPOS(menuItemId, size, toppings, recipes, config) {
  const trigTp = config.triggerToppingIds || [], trigPrep = config.triggerPrepIds || [];
  if ((toppings || []).some(t => trigTp.includes(t.toppingId || t.id))) return true;
  const recipe = menuItemId ? recipes['togo:' + menuItemId] : null;
  const rows = recipe && recipe.sizes && recipe.sizes[size];
  return (rows || []).some(r =>
    (r.refType === 'topping' && trigTp.includes(r.toppingId)) ||
    (r.refType === 'prep' && trigPrep.includes(r.prepId))
  );
}
// ── posgieo.html
function _pkgRuleMatchesPOS(rule, ctx) {
  if (rule.menuItemId && rule.menuItemId !== ctx.menuItemId) return false;
  if (rule.size && rule.size !== 'ANY' && rule.size !== _pkgSizeKeyPOS(ctx.size)) return false;
  if (rule.ice && rule.ice !== 'any' && rule.ice !== _normIcePOS(ctx.ice)) return false;
  if (rule.condition === 'has_tp' && !ctx.hasTopping) return false;
  if (rule.condition === 'no_tp' && ctx.hasTopping) return false;
  return true;
}
// ── posgieo.html
function _pkgRuleSpecificityPOS(rule) {
  let s = 0;
  if (rule.menuItemId) s += 8;
  if (rule.size && rule.size !== 'ANY') s += 4;
  if (rule.ice && rule.ice !== 'any') s += 2;
  if (rule.condition && rule.condition !== 'always') s += 1;
  return s;
}
// ── posgieo.html
function _pkgRuleQtyPOS(rule, ctx, config) {
  if (rule.qtyMode === 'per_jar_topping') {
    const jar = config.jarToppingIds || [];
    return (ctx.toppings || []).filter(t => jar.includes(t.toppingId || t.id)).length;
  }
  return Number(rule.qty) || 0;
}
// ── posgieo.html
function resolvePackagingForCupPOS(ctx, rules, config) {
  const out = {};
  const add = (itemId, qty) => { if (itemId && qty > 0) out[itemId] = (out[itemId] || 0) + qty; };
  PKG_GROUPS_POS.forEach(group => {
    const matched = rules.filter(r => r.group === group && _pkgRuleMatchesPOS(r, ctx));
    if (!matched.length) return;
    if (PKG_GROUP_MODE_POS[group] === 'additive') {
      matched.forEach(r => add(r.itemId, _pkgRuleQtyPOS(r, ctx, config)));
    } else {
      const best = matched.reduce((a, b) => _pkgRuleSpecificityPOS(b) > _pkgRuleSpecificityPOS(a) ? b : a);
      add(best.itemId, _pkgRuleQtyPOS(best, ctx, config));
    }
  });
  return Object.entries(out).map(([itemId, qty]) => ({ itemId, qty }));
}
// ── posgieo.html
function _pkgSizeKeyPOS(label) { return String(label || '').trim().toUpperCase(); }
// ── posgieo.html
var PKG_BAG_TABLE_DEFAULTS_POS = { maxCups: 6, rows: {} };
// ── posgieo.html
var PACKAGING_BAGGING_TABLE_CACHE_POS = null;
// ── posgieo.html
var PACKAGING_BAGGING_TABLE_CACHE_POS_AT = 0;
// ── posgieo.html
async function ensurePackagingBaggingTableLoadedPOS() {
  await _posLiveSubscribe('pkgBagTable', fstore.collection('packaging_bagging_table_gieogieo').doc('current'), doc => {
    PACKAGING_BAGGING_TABLE_CACHE_POS = { ...PKG_BAG_TABLE_DEFAULTS_POS, ...(doc.exists ? doc.data() : {}) };
    PACKAGING_BAGGING_TABLE_CACHE_POS_AT = Date.now();
  });
  if (_posLiveOk('pkgBagTable') && PACKAGING_BAGGING_TABLE_CACHE_POS) return PACKAGING_BAGGING_TABLE_CACHE_POS;
  const now = Date.now();
  if (PACKAGING_BAGGING_TABLE_CACHE_POS && (now - PACKAGING_BAGGING_TABLE_CACHE_POS_AT) < RECIPES_CACHE_POS_TTL) return PACKAGING_BAGGING_TABLE_CACHE_POS;
  const doc = await fstore.collection('packaging_bagging_table_gieogieo').doc('current').get();
  PACKAGING_BAGGING_TABLE_CACHE_POS = { ...PKG_BAG_TABLE_DEFAULTS_POS, ...(doc.exists ? doc.data() : {}) };
  PACKAGING_BAGGING_TABLE_CACHE_POS_AT = now;
  return PACKAGING_BAGGING_TABLE_CACHE_POS;
}
// ── posgieo.html
function baggingItemsForCountPOS(n, mode, table) {
  const out = {};
  const rows = (table && table.rows) || {};
  const maxCups = Number(table && table.maxCups) || 6;
  let left = Number(n) || 0;
  let guard = 0; // chặn vòng lặp vô hạn nếu dữ liệu bảng hỏng
  while (left > 0 && guard++ < 200) {
    const take = left >= maxCups ? maxCups : left;
    const row = rows[String(take)];
    const items = row && row[mode];
    if (items && items.length) {
      items.forEach(r => { if (r.itemId) out[r.itemId] = (out[r.itemId] || 0) + (Number(r.qty) || 0); });
    }
    left -= take;
  }
  return out;
}
// ── posgieo.html
function computeBaggingItemsForCupsPOS(cups, table) {
  if (!cups.length) return {};
  const riengCount = cups.filter(c => c === 'rieng').length;
  const chungCount = cups.length - riengCount;
  const merged = {};
  const addAll = obj => Object.entries(obj).forEach(([id, q]) => { merged[id] = (merged[id] || 0) + q; });
  if (chungCount > 0) addAll(baggingItemsForCountPOS(chungCount, 'chung', table));
  if (riengCount > 0) addAll(baggingItemsForCountPOS(riengCount, 'rieng', table));
  return merged;
}
// ── posgieo.html
function _findRecipeSizeKeyPOS(sizesObj, cartSize) {
  if (!sizesObj) return null;
  const want = String(cartSize || '').trim().toUpperCase();
  return Object.keys(sizesObj).find(k => String(k).trim().toUpperCase() === want) || null;
}
// ── posgieo.html
function computeConsumptionForOrder(order, recipes, toppingRecipes, packagingPresets, packagingItemOverrides, baggingRules, pkgRules, pkgRulesConfig, baggingTable) {
  const agg = {};      // { ingredientItemId: tổng qty tiêu hao }
  const prepAgg = {};  // { prepId: tổng qty tiêu hao }
  const skipped = [];  // log các dòng không khớp GOGS — không chặn, chỉ để dò khi verify
  const tRec = toppingRecipes || {};
  const pkgPresets = packagingPresets || {};
  const pkgOverrides = packagingItemOverrides || {};

  // [NEW — GĐ1] Danh sách {itemId,qty} bao bì áp dụng cho 1 DÒNG món cụ thể —
  // ưu tiên override theo món+size+topping nếu có khai, rơi về mặc định theo
  // size nếu không. PHẢI khớp Y HỆT resolvePackagingItemsForLine() bên
  // quanlygieo.html (xem ghi chú ở ensurePackagingItemOverridesLoadedPOS()).
  function resolvePackagingItemsForLinePOS(itemId, size, hasTopping) {
    const sizeKey = _pkgSizeKeyPOS(size);
    const override = itemId ? pkgOverrides['togo:' + itemId] : null;
    const sizeOverride = override && override.sizes && override.sizes[sizeKey];
    const profile = sizeOverride ? (hasTopping ? sizeOverride.withTopping : sizeOverride.noTopping) : null;
    if (profile && profile.items && profile.items.length) return profile.items;
    const def = pkgPresets[sizeKey];
    return (def && def.items) || [];
  }

  // Nổ 1 topping (theo servingsCount lần được thêm vào bill) ra thành nguyên
  // liệu/CB thật, dùng ĐÚNG công thức mẻ (batchInputs/batchYield/yieldMode) đã
  // khai ở GOGS Topping — y hệt cách computeToppingCost() bên Quản lý tính tiền,
  // chỉ khác là ở đây cộng dồn SỐ LƯỢNG nguyên liệu thay vì cộng dồn CHI PHÍ.
  function applyToppingConsumption(toppingId, servingsCount, labelForSkip) {
    if (!(servingsCount > 0)) return;
    const rec = tRec[toppingId];
    const y = rec && Number(rec.batchYield);
    if (!rec || !(y > 0) || !rec.batchInputs || !rec.batchInputs.length) {
      skipped.push({ name: labelForSkip, reason: 'topping chưa khai GOGS (hoặc chưa đủ dữ liệu mẻ) — CHƯA trừ kho được' });
      return;
    }
    // servingFactor = phần mẻ tiêu tốn cho ĐÚNG 1 lần thêm topping:
    //  - yieldMode 'weight'   → (gram/ml dùng mỗi phần) ÷ (tổng gram/ml cả mẻ)
    //  - yieldMode 'servings' (mặc định) → 1 ÷ (số phần cả mẻ chia ra được)
    const servingFactor = rec.yieldMode === 'weight' ? (Number(rec.qtyPerServing) || 0) / y : 1 / y;
    rec.batchInputs.forEach(r => {
      const amount = (Number(r.qty) || 0) * servingFactor * servingsCount;
      if (amount <= 0) return;
      if (r.refType === 'prep') {
        if (!r.prepId) return;
        prepAgg[r.prepId] = (prepAgg[r.prepId] || 0) + amount;
      } else {
        if (!r.itemId) return;
        agg[r.itemId] = (agg[r.itemId] || 0) + amount;
      }
    });
  }

  // Trừ bộ bao bì cho `servingsCount` lần bán — bao bì luôn là nguyên liệu thô
  // (không có refType 'prep'/'topping'), theo đúng thiết kế ở Quản lý ("bao bì
  // chỉ lấy nguyên liệu từ tab Nguyên liệu"). Từ GĐ1: ưu tiên override riêng
  // theo món (resolvePackagingItemsForLinePOS), rơi về mặc định theo size nếu
  // món không khai override.
  function applyPackagingConsumption(it, itemId, sizeLabel, hasTopping, servingsCount, labelForSkip) {
    if (!(servingsCount > 0)) return;
    // Ưu tiên engine MỚI (quy tắc theo vật tư) nếu đã khai dòng nào; chưa khai thì
    // rơi về mô hình BỘ cũ, để chuyển đổi dần mà không gãy trừ kho đang chạy.
    const items = (pkgRules && pkgRules.length)
      ? resolvePackagingForCupPOS({
          menuItemId: itemId || null,
          size: sizeLabel,
          ice: it && it.ice,
          toppings: (it && it.toppings) || [],
          hasTopping: _lineHasToppingTriggerPOS(itemId || null, sizeLabel, (it && it.toppings) || [], recipes, pkgRulesConfig || {})
        }, pkgRules, pkgRulesConfig || {})
      : resolvePackagingItemsForLinePOS(itemId, sizeLabel, hasTopping);
    if (!items.length) {
      skipped.push({ name: labelForSkip, size: sizeLabel, reason: 'chưa khai Bao bì cho size/món này — CHƯA trừ kho bao bì được' });
      return;
    }
    items.forEach(r => {
      if (!r.itemId) return;
      const amount = (Number(r.qty) || 0) * servingsCount;
      if (amount <= 0) return;
      agg[r.itemId] = (agg[r.itemId] || 0) + amount;
    });
  }

  const items = (order && order.itemsArray) || [];
  items.forEach(it => {
    if (!it || !it.itemId || !it.qty) return; // dòng giảm giá/voucher không có itemId → tự loại
    const qty = Number(it.qty);

    // [NEW] Topping BÁN THÊM/TẶNG THÊM ở giỏ hàng — trừ kho ĐỘC LẬP với việc món
    // chính có định mức hay không, vì nguyên liệu topping là THẬT ĐÃ DÙNG dù món
    // chính chưa kịp khai định mức.
    (it.toppings || []).forEach(t => {
      const tId = t && (t.id || t._freeTpId);
      const label = (it.name || '(món)') + ' + topping ' + ((t && t.name) || '(không rõ)');
      if (!tId) { skipped.push({ name: label, reason: 'topping của bill cũ (trước khi vá) không có id — CHƯA trừ kho được' }); return; }
      const servings = Math.max(1, Number(t && t.qty) || 1) * qty;
      applyToppingConsumption(tId, servings, label);
    });

    // [NEW] Bao bì — trừ ĐỘC LẬP với việc món có định mức pha chế hay chưa (đặt
    // TRƯỚC gate "chưa có định mức return" bên dưới, không phải sau). Từ GĐ1:
    // hasTopping xét ĐÚNG DÒNG này (topping bán thêm ở giỏ hàng của dòng đó),
    // dùng để chọn đúng bộ override "Có/Không topping" nếu món có khai riêng.
    if (it.size) {
      const lineHasTopping = !!(it.toppings && it.toppings.length);
      applyPackagingConsumption(it, it.itemId, it.size, lineHasTopping, qty, it.name || '(món)');
    }

    const recipeKey = 'togo:' + it.itemId;
    const recipe = recipes[recipeKey];
    if (!recipe || !recipe.sizes) { skipped.push({ name: it.name, reason: 'chưa có định mức (recipe)' }); return; }
    const sizeKey = _findRecipeSizeKeyPOS(recipe.sizes, it.size);
    if (!sizeKey) { skipped.push({ name: it.name, size: it.size, reason: 'chưa khai định mức cho size này' }); return; }
    (recipe.sizes[sizeKey] || []).forEach(row => {
      if (!row || !row.qty) return;
      const amount = Number(row.qty) * qty;
      if (row.refType === 'prep') {
        if (!row.prepId) return;
        prepAgg[row.prepId] = (prepAgg[row.prepId] || 0) + amount;
      } else if (row.refType === 'topping') {
        // [NEW] Topping ĐÍNH KÈM SẴN trong định mức món (vd trà sữa mặc định có
        // trân châu) — nổ ra thành nguyên liệu/CB thật rồi cộng dồn, KHÔNG cộng
        // thẳng theo toppingId (topping không có currentStock riêng của nó).
        if (!row.toppingId) return;
        applyToppingConsumption(row.toppingId, amount, it.name + ' (topping đính kèm định mức)');
      } else {
        if (!row.itemId) return;
        agg[row.itemId] = (agg[row.itemId] || 0) + amount;
      }
    });
  });

  // [NEW — GĐ2] Tầng B: trừ túi/khay 1 LẦN CHO CẢ ĐƠN (không phải theo từng dòng
  // như topping/bao bì Tầng A ở trên) — vì túi/khay phụ thuộc TOÀN BỘ các ly
  // trong cùng bill (đá chung/riêng + tổng số ly), không gán riêng được cho 1
  // dòng. Đếm theo TỪNG LY THẬT (đã nhân qty), bỏ qua food/dòng không có itemId.
  if (baggingRules) {
    // [FIX] KHÔNG lọc theo `itemId`: ly TẶNG tách ra từ dòng nhiều ly (cart[k+'_v'])
    // không mang itemId → lọc theo itemId sẽ đếm THIẾU ly và ra sai số túi. Lọc theo
    // `size` thay (ly nước có 'M'/'L'; đồ ăn '-'; dòng giảm giá/voucher ''), khớp Y
    // HỆT isCupLineForBagging() bên quanlygieo.html.
    const cups = [];
    items.forEach(it => {
      if (!it || it.isFood || it._discountId) return;
      const size = String(it.size || '').trim();
      if (!size || size === '-') return;
      const q = Number(it.qty) || 0;
      for (let i = 0; i < q; i++) cups.push(it.ice || 'chung');
    });
    // Ưu tiên BẢNG mới (tra theo số ly + tình trạng đá) nếu đã khai; chưa khai thì
    // rơi về công thức ghép cặp cũ để chuyển đổi không gián đoạn bán hàng.
    if (baggingTable && baggingTable.rows && Object.keys(baggingTable.rows).length) {
      const merged = computeBaggingItemsForCupsPOS(cups, baggingTable);
      Object.entries(merged).forEach(([itemId, qty]) => {
        if (itemId && qty > 0) agg[itemId] = (agg[itemId] || 0) + qty;
      });
      return { agg, prepAgg, skipped };
    }
    const plan = computeBaggingPlanPOS(cups, baggingRules.trayThreshold);
    const addKit = (kitItems, count) => {
      if (!count || !kitItems || !kitItems.length) return;
      kitItems.forEach(r => {
        if (!r.itemId) return;
        const amount = (Number(r.qty) || 0) * count;
        if (amount <= 0) return;
        agg[r.itemId] = (agg[r.itemId] || 0) + amount;
      });
    };
    addKit(baggingRules.bagSingle && baggingRules.bagSingle.items, plan.bagSingle);
    addKit(baggingRules.bagDouble && baggingRules.bagDouble.items, plan.bagDouble);
    addKit(baggingRules.tray && baggingRules.tray.items, plan.tray);
  }

  return { agg, prepAgg, skipped };
}
// [Review 7 · A] Tiền chi RỜI KÉT khi nào — phần riêng của quầy mới, trich_ca.js ghép vào cuối window.PosCa.
// Phiếu ghi ở quầy (không có «ngày trả»): ngày của phiếu, giờ tạo phiếu. Phiếu quản lý ghi: theo NGÀY TRẢ; chưa trả thì
// không vào két. Giờ: paidAt (quản lý ghi giờ lấy tiền) → giờ tạo phiếu nếu tạo đúng ngày trả → không rõ (tính vào
// đoạn đầu ngày và tổng ngày, đúng một lần — như luật cũ với phiếu thiếu giờ).
function raKetPOS(e) {
  if (e.paidDate === undefined) return { ngay: e.date, luc: Date.parse(e.createdAt) };
  if (!e.paidDate) return null;
  for (const t of [e.paidAt, e.createdAt]) {
    const ms = Date.parse(t);
    if (!isNaN(ms) && new Date(ms + 7 * 3600000).toISOString().slice(0, 10) === e.paidDate) return { ngay: e.paidDate, luc: ms };
  }
  return { ngay: e.paidDate, luc: NaN };
}
// Đọc cả phiếu ghi cho ngày này lẫn phiếu TRẢ trong ngày này (khoản theo kỳ / ngày cũ trả hôm nay). Lỗi đọc thì dừng đối soát.
async function docChiNgayPOS(ngay) {
  const col = fstore.collection('expenses_gieogieo');
  const hai = await Promise.all([col.where('date', '==', ngay).get(), col.where('paidDate', '==', ngay).get()])
    .catch(err => { throw new Error('Không đọc được chi phí trong ngày — chưa đối soát được, thử lại: ' + (err.message || err)); });
  const m = new Map();
  hai.forEach(s => s.docs.forEach(d => m.set(d.id, Object.assign({ id: d.id }, d.data()))));
  return [...m.values()];
}
cashExpensesWindowPOS = async function (businessDate, fromMs, toMs) {
  let total = 0;
  (await docChiNgayPOS(businessDate)).filter(isExpenseIncludedInCash).forEach(e => {
    const r = raKetPOS(e), amt = Number(e.amount) || 0;
    if (!amt || !r || r.ngay !== businessDate) return;
    if (isNaN(r.luc)) { if (fromMs === null) total += amt; return; }
    if ((fromMs === null || r.luc >= fromMs) && r.luc < toMs) total += amt;
  });
  return total;
};
computeExpectedCashPOS = async function (businessDate, openingCash) {
  const displayDate = posDateKeyToDisplay(businessDate);
  const cashSales = orders.filter(o => o.date === displayDate).reduce((s, o) => s + orderCashAmountPOS(o), 0);
  return (Number(openingCash) || 0) + cashSales - await cashExpensesWindowPOS(businessDate, null, Infinity);
};

// ── «Nên nấu» theo bộ dự báo của Engine 3 (tools/noi_kho/nau_du_bao.js, ghép bởi trich_ca.js) — thay cách đọc lịch sử và cách tính cũ.
// Lịch sử lấy từ bill (sale.daySums): lõi bán mới không ghi sổ BTP nên cách cũ mất dần dữ liệu rồi tắt hẳn.
// Mỗi ngày học một lần, tự chấm với cách cũ; không hơn thì vẫn dùng công thức cũ. Lỗi hay mất mạng không bao giờ chặn bán hàng.
var _duBao = { ngay: '', quan: '', K: null, p: null };
function duBaoNap() {
  var F = window.GieoEngine.forecast, nay = posDateKey(), quan = UnitEngine.storeId;
  if (_duBao.K && _duBao.ngay === nay && _duBao.quan === quan) return Promise.resolve(_duBao.K);
  if (_duBao.p) return _duBao.p;
  return _duBao.p = (async function () {
    var luu = null, days = [];
    try { luu = JSON.parse(localStorage.getItem('duBao_v1') || 'null'); if (luu && (luu.quan !== quan || !Array.isArray(luu.btp))) luu = null; } catch (e) {}
    var btp = luu && luu.ngay === nay ? luu.btp : null;
    if (!btp) {
      for (var i = F.LIMITS.window; i >= 1; i--) days.push(F.shift(nay, -i));
      try {
        btp = (await UnitEngine.sale.daySums(days)).btp;
        try { localStorage.setItem('duBao_v1', JSON.stringify({ quan: quan, ngay: nay, btp: btp })); } catch (e) {}
      } catch (e) { if (!luu) throw e; btp = luu.btp; }          // mất mạng: học tạm từ bản của ngày trước
    }
    // Nhường máy giữa các ngày thử: màn bán không khựng trên máy tính bảng yếu.
    var K = await F.learn(btp, nay, { nghi: function () { return new Promise(function (r) { setTimeout(r, 0); }); } });
    _duBao.K = K; _duBao.ngay = nay; _duBao.quan = quan;
    // Bản tổng hợp cùng dạng cũ, cho công thức cũ dùng khi bộ mới chưa chứng minh được là hơn.
    _prepSug.sums = F.prepare(btp).slice(-PREP_SUG_HIST_DAYS).map(function (d) {
      var h = new Array(24).fill(0), prep = Object.keys(d.q).map(function (id) { d.q[id].h.forEach(function (v, i) { h[i] += v; }); return { p: id, c: d.q[id].t }; });
      return { date: d.date, h: h, prep: prep };
    });
    _prepSug.hist = prepSugProfile(_prepSug.sums); _prepSug.histDay = nay;
    return K;
  })().finally(function () { _duBao.p = null; });
}
// Cần hơn 10 mẻ (mẻ nhỏ, món để nhiều ngày) thì POS gốc trả null → hết hàng mà không nhắc. Lấy mức cao nhất cho phép; hạn dùng vẫn chặn lại sau.
function chonSoMe(goc, toiDa) {
  return (prep, raw, dir, ...r) => goc(prep, raw, dir, ...r) ?? (dir === 'up' ? goc(prep, Math.min(raw, toiDa), 'down', ...r) : null);
}
prepSugPickRatio = chonSoMe(prepSugPickRatio, PREP_SUG.maxRatio);
// Công thức cũ coi hạn dưới 12 giờ là 12 giờ: chặn lại theo lượng bán kịp trong đúng số giờ khai cho món.
function hanNganCu(r, o) {
  const gio = o.prep.shelfLifeType === 'hours' ? Number(o.prep.shelfLifeHours) || 0 : 0;
  if (!r || !(gio > 0 && gio < 12)) return r;
  const Y = Number(o.prep.batchYield), con = m => o.rem[Math.min(1440, Math.round(m))], xong = o.nowMin + o.leadMin, ban = r.dayEst * (con(xong) - con(xong + gio * 60));
  if (r.qty <= ban) return r;
  const chon = (raw, dir) => prepSugPickRatio(o.prep, raw, dir, o.khoItems, o.isAtomic), d = chon(ban / Y, 'down') ?? chon(0.01, 'up');
  return d != null && d < r.ratio ? { ...r, ratio: d, qty: d * Y, capped: true } : r;
}
// Đã dùng hôm nay = bill của CẢ QUÁN (mọi máy), đọc lại mỗi lượt làm mới đủ; giữa hai lượt cộng dần bill của máy này.
_prepSugInitUsed = async function () {
  const today = posDateKey(), used = {}, cu = _prepSug.usedDay === today ? _prepSug.used : {};
  (await UnitEngine.sale.rows({ kind: 'prep', day: today })).forEach(r => { used[r.prepId] = (used[r.prepId] || 0) - (Number(r.qty) || 0); });
  if (await UnitEngine.sale.pending()) Object.keys(cu).forEach(id => { used[id] = Math.max(used[id] || 0, cu[id]); });   // bill chưa gửi xong chỉ có trên máy này
  _prepSug.used = used; _prepSug.usedDay = today; _prepSug.usedReady = true;
};
_prepSugRefreshImpl = async function () {
  if (!fstore || !db) return;
  const F = window.GieoEngine.forecast, K = await duBaoNap(), moi = K.use === 'moi', today = posDateKey();
  if (!_prepSug.hist) { _prepSug.list = []; _prepSug.du = []; renderFifoAlertBar(); return; }
  if (!PREP_ITEMS_CACHE_POS.length) PREP_ITEMS_CACHE_POS = (await fstore.collection('prep_items_gieogieo').get()).docs.map(d => ({ id: d.id, ...d.data() }));
  await ensureKhoItemsPOS().catch(() => {});
  const now = vnDate(), nowMin = now.getHours() * 60 + now.getMinutes(), dayStart = vnDate(now); dayStart.setHours(0, 0, 0, 0);
  const full = _prepSug.full || Date.now() - _prepSug.rtAt > 10 * 60000 || vnDate(_prepSug.rtAt).getDate() !== now.getDate();
  const touched = _prepSug.touched; _prepSug.touched = new Set(); _prepSug.full = false;
  if (full) _prepSug.rtAt = Date.now();
  if (full || !_prepSug.usedReady || _prepSug.usedDay !== today) await _prepSugInitUsed().catch(e => { if (!_prepSug.usedReady || _prepSug.usedDay !== today) throw e; });
  const tinh = o => moi ? F.cook(K, { ...o, date: today, used: _prepSug.used, pickRatio: (p, raw, dir) => prepSugPickRatio(p, raw, dir, KHO_ITEMS_CACHE, UnitEngine.classify.isAtomic) }) : hanNganCu(prepSugEvaluate(o), o);
  const found = [], du = []; let hoiHan = true;
  for (const prep of POS_PREP_CON_DUNG()) {
    const dm = prepSugDemand(_prepSug.sums, prep.id);
    if (moi ? !K.M.items[prep.id] : dm.n < PREP_SUG.minDays || !(dm.d > 0)) continue;
    if (full || touched.has(prep.id) || !_prepSug.rt[prep.id]) {
      const lots = Object.entries((await UnitEngine.units.ref(prep.id).once('value')).val() || {})
        .filter(([id, u]) => id !== '__prepLock' && u && !u.finishedDebt && !u.discardPending).map(([id, u]) => ({ ...u, _id: id }));
      // Lô mở từ trước khi tem mang hạn: hỏi hồ sơ. Vẫn không rõ thì tạm coi là còn dùng được.
      for (const u of lots) if (hoiHan && u.han === undefined) { const t = Date.now(); u.han = await UnitEngine.sale.hanOf(u._id, true).catch(() => undefined); hoiHan = Date.now() - t < 4000; }   // mạng chậm: lượt sau hỏi tiếp
      _prepSug.rt[prep.id] = { cooked: lots.some(u => Number(u.openedAt) >= dayStart.getTime()), lots };
    }
    const { cooked } = _prepSug.rt[prep.id];
    // Phút hết hạn tính từ 0 giờ hôm nay. Lô quá hạn không phải hàng để bán: không tính vào tồn, không đẩy lô sau vào diện «nên bán trước».
    const hetPhut = h => typeof h === 'number' && h > 0 ? Math.floor((h - dayStart.getTime()) / 60000) : typeof h !== 'string' || h > today ? null : h === today ? 1440 : 0;
    const lots = _prepSug.rt[prep.id].lots.map(u => ({ ...u, toMin: hetPhut(u.han) })).filter(u => u.toMin === null || u.toMin > nowMin);
    const stock = lots.reduce((s, u) => s + Math.max(0, Number(u.unitBase) || 0), 0);
    const o = { prep, rem: _prepSug.hist.rem, dest: dm.d, nDays: dm.n, nowMin, used: _prepSug.used[prep.id] || 0,
      stock, pending: 0, cookedToday: cooked, leadMin: _prepSugLead(prep), khoItems: KHO_ITEMS_CACHE, isAtomic: UnitEngine.classify.isAtomic };
    if (tinh(o)) found.push(o);
    // Lô khó bán kịp hạn: cộng dồn từ lô cũ (bán trước) tới lô mới. Hạn nằm sẵn trên tem ở RT; lô chưa ghi hạn thì bỏ qua.
    if (moi) { let don = 0, xau = null;
      for (const u of lots.slice().sort((a, b) => (Number(a.openedAt) || 0) - (Number(b.openedAt) || 0))) {
        const con = Math.max(0, Number(u.unitBase) || 0); don += con;
        const toi = u.toMin;
        if (!con || toi === null || toi > nowMin + 2880) continue;
        const r = F.leftover(K, { id: prep.id, date: today, nowMin, used: _prepSug.used, toMin: toi, stock: don });
        if (r) { const it = Math.min(con, r.atLeast), nhieu = Math.min(con, r.likely); if (it > 0.1 * con && (!xau || nhieu > xau.likely)) xau = { atLeast: it, likely: nhieu, toi }; }
      }
      if (xau) du.push({ prepId: prep.id, name: prep.name || '', unit: prep.unit || '', ...xau }); }
  }
  // Có món cần nấu mới hỏi mẻ đang nấu — tránh gợi ý trùng mẻ máy khác vừa bắt đầu.
  if (found.length) (await fstore.collection('prep_batches_gieogieo').where('status', '==', 'cooking').get()).forEach(d => {
    const b = d.data(), o = found.find(f => f.prep.id === b.prepId); if (!o) return;
    o.cookedToday = true; o.pending += Number(b.qtyInitial) || (Number(b.batchRatio) || 1) * (Number(o.prep.batchYield) || 0);
  });
  _prepSug.list = found.map(o => ({ o, r: tinh(o) })).filter(x => x.r)
    .map(({ o, r }) => ({ prepId: o.prep.id, name: o.prep.name || '', unit: o.prep.unit || '', ...r, stock: o.stock }))
    .sort((a, b) => (a.runoutMin ?? 9999) - (b.runoutMin ?? 9999));
  _prepSug.du = du.sort((a, b) => a.toi - b.toi);
  _prepSug.lastAt = Date.now();
  renderFifoAlertBar();
};
var _dongNauCu = prepSugLineText;
prepSugLineText = function (x) {
  const t = _dongNauCu(x);
  t.why = t.why.replace(/^còn ~[\d.]+ .*?(?:, (?=dự kiến)| · (?=giới hạn)|$)/, '') || 'sắp hết';      // đếm mù: chỉ giờ dự kiến hết, không số còn lại
  if (!x.smart) return t;
  if (x.kind !== 'morning' && x.runoutMin != null && x.runoutEarly != null && x.runoutEarly < x.runoutMin - 10) t.why = t.why.replace(_prepSugTime(x.runoutMin), _prepSugTime(x.runoutMin) + ' (sớm nhất ' + _prepSugTime(x.runoutEarly) + ')');
  if (x.reasons.length) t.why = [t.why, x.reasons.join(', ')].filter(Boolean).join(' · ');
  return t;
};
function duBanText(x) {
  const m = x.toi % 1440, ngay = Math.floor(x.toi / 1440), luc = x.toi === 1440 ? 'khi đóng ngày' : 'lúc ' + _prepSugTime(m) + (ngay === 1 ? ' ngày mai' : ngay > 1 ? ' ngày kia' : '');
  return { title: x.name, why: 'theo nhịp bán, có thể chưa bán hết trước khi hết hạn ' + luc };
}

return { duBanText: duBanText, duBaoNap: duBaoNap, raKetPOS: raKetPOS, docChiNgayPOS: docChiNgayPOS, posDateKey, posDateKeyToDisplay, posWeekdayKey, isExpenseIncludedInCash, orderCashAmountPOS, orderBankAmountPOS, computeExpectedCashPOS, computeExpectedBankPOS, loadSegmentsPOS, ensureOpeningSegmentPOS, currentSegmentPOS, segDocId, computeSegmentExpectedPOS, cashSalesWindowPOS, cashExpensesWindowPOS, handoverTolerancePOS, loadPrevRetainedInfo, getCashTolerancePOS, computeHandoverOpenLinesPOS, computeHandoverCloseLinesPOS, handoverIsOverThreshold, computeShiftInventoryCountLinesPOS, shiftWeighSavedLinePOS, shiftWeighIsTemItemPOS, shiftInventoryCountIntegerPOS, shiftWeighTemLinePOS, posItemWeighFactor, STOCK_MANUAL_REASONS, _shiftInventoryCountStatePOS, shiftWeighUnitPOS, shiftWeighConfirmPOS, shiftWeighScanPOS, chanMaTrung, shiftWeighPickManualPOS, shiftWeighManualConfirmPOS, shiftWeighMissingPOS, shiftWeighReloadLinePOS, computeOpeningChecklistPOS, computeClosingChecklistPOS, computeRefillChecklistPOS, computeBlockingRefillItemsPOS, computePrepCountLinesPOS, closeStaleEmployeeShifts, autoCheckOutAllOnClose, refillRulesSnapPOS, loadPrevHandoverCloseInfo, hasRefillOverrideTodayPOS, _prepSugRefreshImpl, prepSugRefresh, prepSugLineText, prepSugOnUsage, EXP_SOON_MIN, prepShortageCollect, prepShortageBuild, prepShortageAskIfNeeded, prepShortageSubmitAnswers, prepUntrackedAskOnCheckOut, prepUntrackedSubmit, loadExpiryCheckLinesPOS, prepExtendLotPOS, prepDiscardExpiredLotPOS, nlExtendOpenUnitPOS,
  shiftState: shiftState, datDon: function (d) { orders = d; }, doan: function () { return _segments; },
  goiY: function () { return _prepSug; }, hoiKet: function () { return _prepShortAsk; }, hoiRa: function () { return _prepUntrackedAsk; },
  boHoiRa: function () { _prepUntrackedAsk = null; } };
};
