// FILE SINH TỰ ĐỘNG bởi tools/noi_kho/trich.js — KHÔNG sửa tay. Nguyên văn từ js/posgieo/pos_customers.v1.js.
window.PosTem = function (fstore, vnDate, UnitEngine, toast) {
let loyaltyCustomer = null, cart = {};
async function loyaltyAddPoints() { return 0; }   // POS mới không tích điểm
// ── js/posgieo/pos_customers.v1.js
let _stampFreePhone = null;
// ── js/posgieo/pos_customers.v1.js
let _stampFreeVKey = null;
// ── js/posgieo/pos_customers.v1.js
async function _finalizeStampFreeAfterPay(billId, items) {
  if (!_stampFreePhone) return;
  // [F4] Chốt chặn cuối: bill không có ly đổi tem nào → không trừ (ý định còn sót lại).
  if (Array.isArray(items) && !items.some(c => c && c._vKey && c._vKey === _stampFreeVKey)) {
    _stampFreePhone = null; _stampFreeVKey = null;
    return;
  }
  const phone = _stampFreePhone;
  try {
    const markerRef = billId ? fstore.collection('stamp_free_redemptions_gieogieo').doc(billId) : null;
    await UnitEngine.util.retry(async () => {
      await fstore.runTransaction(async t => {
        if (markerRef) {
          const mdoc = await t.get(markerRef);
          if (mdoc.exists) return; // đã xử lý ở lượt trước (hàm bị gọi lại) — no-op, tránh trừ đúp
        }
        const custRef = fstore.collection('customers').doc(phone);
        const snap = await t.get(custRef);
        if (!snap.exists) {
          if (markerRef) t.set(markerRef, { phone, at: vnDate().toISOString(), skipped: 'customer_not_found' });
          return;
        }
        const data = snap.data();
        const curFree  = data.free_drink_available || 0;
        const curStamp = data.stamp_count || 0;
        if (curFree > 0) {
          // Trường hợp thường: trừ 1 ly có sẵn (bỏ trần của ly cũ nhất — ly vừa đổi)
          t.update(custRef, {
            free_drink_available: curFree - 1,
            free_drink_caps: _freeCapsSynced(data.free_drink_caps, curFree).slice(1)
          });
        } else if (curStamp >= 6) {
          // Trường hợp stamp chưa convert: convert rồi trừ luôn
          const bonus = Math.floor(curStamp / 6);
          const L = _stampLedgerAdd(data, []);
          t.update(custRef, {
            free_drink_available: bonus - 1, stamp_count: curStamp % 6,
            stamp_prices: L.stamp_prices, free_drink_caps: L.free_drink_caps.slice(1)
          });
        }
        if (markerRef) t.set(markerRef, { phone, at: vnDate().toISOString() });
      });
    }, 3);
  } catch(e) {
    console.warn('[_finalizeStampFreeAfterPay]', e);
    if (billId) {
      fstore.collection('alerts_gieogieo').doc('stampfree_failed_' + billId).set({
        type: 'stampfree_failed', severity: 'danger', status: 'new',
        title: 'Trừ ly miễn phí/stamp thất bại',
        note: 'Bill ' + billId + ' đã hưởng đổi ly miễn phí/stamp cho khách ' + phone + ' nhưng ghi DB trừ thất bại sau nhiều lần thử lại — cần đối soát tay (kiểm tra free_drink_available/stamp_count của khách này).',
        billId, phone, at: vnDate().toISOString()
      }, { merge: true }).catch(() => {});
    }
  } finally {
    _stampFreePhone = null;
    _stampFreeVKey = null;
  }
}
// ── js/posgieo/pos_customers.v1.js
function loyaltyTodayStr() {
  const now = vnDate();
  const y = now.getFullYear();
  const m = String(now.getMonth()+1).padStart(2,'0');
  const d = String(now.getDate()).padStart(2,'0');
  return `${y}-${m}-${d}`;
}
// ── js/posgieo/pos_customers.v1.js
const _LOYALTY_PENDING_LS_KEY = 'pos_loyalty_pending_v1';
// ── js/posgieo/pos_customers.v1.js
function _loyaltyPendingRead() {
  try { const raw = localStorage.getItem(_LOYALTY_PENDING_LS_KEY); const a = raw ? JSON.parse(raw) : []; return Array.isArray(a) ? a : []; }
  catch (e) { return []; }
}
// ── js/posgieo/pos_customers.v1.js
function _loyaltyPendingWrite(arr) {
  try { localStorage.setItem(_LOYALTY_PENDING_LS_KEY, JSON.stringify((arr || []).slice(-50))); } catch (e) {}
}
// ── js/posgieo/pos_customers.v1.js
function _loyaltyPendingDrop(billId, kind) {
  _loyaltyPendingWrite(_loyaltyPendingRead().filter(x => !(x && x.billId === billId && x.kind === kind)));
}
// ── js/posgieo/pos_customers.v1.js
function _loyaltyAlertId(entry) { return 'loyalty_failed_' + entry.kind + '_' + (entry.billId || 'nobill'); }
// ── js/posgieo/pos_customers.v1.js
async function _loyaltyGhiNo(entry, err) {
  const e = Object.assign({ at: vnDate().toISOString() }, entry);
  if (e.billId) {
    const arr = _loyaltyPendingRead().filter(x => !(x && x.billId === e.billId && x.kind === e.kind));
    arr.push(e);
    _loyaltyPendingWrite(arr);
  }
  const moTa = e.kind === 'points'
    ? `tích ${e.billAmount ? 'điểm cho bill ' + Number(e.billAmount).toLocaleString('vi-VN') + 'đ' : 'điểm'}`
    : `tích ${e.drinkCount || 0} stamp`;
  try {
    await fstore.collection('loyalty_pending_retry_gieogieo').doc((e.billId || 'nobill') + '_' + e.kind)
      .set(Object.assign({}, e, { status: 'pending', lastError: String((err && (err.message || err)) || err).slice(0, 300) }), { merge: true });
    await fstore.collection('alerts_gieogieo').doc(_loyaltyAlertId(e)).set({
      type: 'loyalty_failed', severity: 'warn', status: 'new',
      title: 'Chưa tích được điểm/stamp cho khách',
      note: `Bill ${e.billId || '(không rõ)'} · khách ${e.phone}: ${moTa} thất bại sau nhiều lần thử lại (${String((err && (err.message || err)) || err).slice(0, 200)}). Máy POS sẽ tự chạy lại khi có mạng; nếu cảnh báo này vẫn còn thì cộng tay cho khách.`,
      billId: e.billId || null, phone: e.phone, kind: e.kind, at: e.at
    }, { merge: true });
  } catch (e2) {
    // Firestore đang chết thì đây là điều hiển nhiên — hàng đợi localStorage ở trên mới là chỗ
    // giữ chắc, lượt flush sau sẽ ghi lại cả cảnh báo này.
    console.warn('[loyalty] ghi nợ lên Firestore lỗi (đã giữ trong hàng đợi máy này):', e2);
  }
}
// ── js/posgieo/pos_customers.v1.js
let _loyaltyFlushing = false;
// ── js/posgieo/pos_customers.v1.js
async function loyaltyFlushPending() {
  if (_loyaltyFlushing) return;
  const arr = _loyaltyPendingRead();
  if (!arr.length) return;
  _loyaltyFlushing = true;
  try {
    for (const e of arr) {
      if (!e || !e.phone || !e.billId) { _loyaltyPendingDrop(e && e.billId, e && e.kind); continue; }
      try {
        if (e.kind === 'points') await loyaltyAddPoints(e.phone, Number(e.billAmount) || 0, !!e.isWallet, e.billId, true);
        else await loyaltyAddStamps(e.phone, Number(e.drinkCount) || 0, e.billId, true, e.cupPrices);
      } catch (err) {
        // Vẫn lỗi ⇒ GIỮ NGUYÊN hàng đợi và dừng vòng lặp (mạng đang hỏng, thử tiếp chỉ tốn thời
        // gian). Không bao giờ xoá một món chưa chạy được.
        console.warn('[loyalty] chạy lại hàng đợi chưa được, để dành lượt sau:', err);
        break;
      }
      _loyaltyPendingDrop(e.billId, e.kind);
      fstore.collection('loyalty_pending_retry_gieogieo').doc(e.billId + '_' + e.kind)
        .set({ status: 'done', doneAt: vnDate().toISOString() }, { merge: true }).catch(() => {});
      fstore.collection('alerts_gieogieo').doc(_loyaltyAlertId(e))
        .set({ status: 'resolved', resolvedAt: vnDate().toISOString(), resolveNote: 'POS đã tự tích lại thành công.' }, { merge: true }).catch(() => {});
      console.log('[loyalty] đã tích lại được cho bill', e.billId, e.kind);
    }
  } finally { _loyaltyFlushing = false; }
}
// ── js/posgieo/pos_customers.v1.js
const STAMP_LEGACY_PRICE = 16000;
// ── js/posgieo/pos_customers.v1.js
const STAMP_CAP_MARGIN = 3000;
// ── js/posgieo/pos_customers.v1.js
const FREE_DRINK_LEGACY_CAP = STAMP_LEGACY_PRICE + STAMP_CAP_MARGIN;
// ── js/posgieo/pos_customers.v1.js
function _numList(arr) { return Array.isArray(arr) ? arr.map(Number).filter(n => isFinite(n) && n > 0) : []; }
// ── js/posgieo/pos_customers.v1.js
function _stampPricesSynced(arr, count) {
  const a = _numList(arr), n = Math.max(0, count | 0);
  if (a.length >= n) return a.slice(a.length - n);
  return Array(n - a.length).fill(STAMP_LEGACY_PRICE).concat(a);
}
// ── js/posgieo/pos_customers.v1.js
function _freeCapsSynced(arr, n) {
  const a = _numList(arr); n = Math.max(0, n | 0);
  if (a.length >= n) return a.slice(a.length - n);
  return Array(n - a.length).fill(FREE_DRINK_LEGACY_CAP).concat(a);
}
// ── js/posgieo/pos_customers.v1.js
function _capOfSixStamps(six) {
  const a = _stampPricesSynced(six, 6);
  return Math.round(a.reduce((x, y) => x + y, 0) / 6) + STAMP_CAP_MARGIN;
}
// ── js/posgieo/pos_customers.v1.js
function _stampPricesPick(cupPrices, canAdd) {
  const a = _numList(cupPrices).sort((x, y) => x - y);
  if (!a.length) return Array(Math.max(0, canAdd)).fill(STAMP_LEGACY_PRICE);
  let pick;
  if (canAdd >= a.length) pick = a;
  else if (canAdd <= 1) pick = [a[0]];
  else pick = [a[0], a[a.length - 1]];
  while (pick.length < canAdd) pick = pick.concat(STAMP_LEGACY_PRICE);
  return pick.slice(0, canAdd);
}
// ── js/posgieo/pos_customers.v1.js
function stampCupPricesOf(items) {
  const out = [];
  (items || []).forEach(c => {
    if (!c || c.isFree || c._vKey) return;
    for (let i = 0; i < (Number(c.qty) || 0); i++) out.push(Number(c.price) || 0);
  });
  return out;
}
// ── js/posgieo/pos_customers.v1.js
function _stampLedgerAdd(data, newPrices) {
  const sp = _stampPricesSynced(data.stamp_prices, data.stamp_count || 0).concat(newPrices || []);
  const caps = _freeCapsSynced(data.free_drink_caps, data.free_drink_available || 0);
  while (sp.length >= 6) caps.push(_capOfSixStamps(sp.splice(0, 6)));
  return { stamp_prices: sp, free_drink_caps: caps };
}
// ── js/posgieo/pos_customers.v1.js
async function loyaltyAddStamps(phone, drinkCount, billId, laChayLai, cupPrices) {
  if (!phone || drinkCount <= 0) return { added: 0, newCount: 0, freeDrink: false };
  try {
    const ref  = fstore.collection('customers').doc(phone);
    const markerRef = billId ? fstore.collection('loyalty_bill_effects_gieogieo').doc(billId) : null;
    let result = { added: 0, newCount: 0, freeDrink: false };
    // [BUG#29 FIX] Thử lại vài lần trước khi coi là thất bại — xem chú thích ở loyaltyAddPoints.
    await UnitEngine.util.retry(async () => { result = { added: 0, newCount: 0, freeDrink: false }; return await fstore.runTransaction(async t => {
      if (markerRef) {
        const mdoc = await t.get(markerRef);
        if (mdoc.exists) {
          const md = mdoc.data();
          result = { added: Number(md.added) || 0, newCount: Number(md.newCount) || 0, freeDrink: !!md.freeDrink };
          return;
        }
      }
      const snap = await t.get(ref);
      if (!snap.exists) return;
      const data = snap.data();

      const today = loyaltyTodayStr();
      const lastDate = data.last_stamp_date || '';
      let stampsToday = (lastDate === today) ? (data.stamps_today || 0) : 0;

      // Tối đa 2 stamp hôm nay
      const canAdd = Math.min(drinkCount, Math.max(0, 2 - stampsToday));
      if (canAdd <= 0) {
        result = { added: 0, newCount: data.stamp_count || 0, freeDrink: false };
        if (markerRef) t.set(markerRef, { phone, kind: 'stamps', added: 0, newCount: result.newCount, freeDrink: false, at: vnDate().toISOString() });
        return;
      }

      const oldStamp = data.stamp_count || 0;
      let newStamp = oldStamp + canAdd;
      let freeDrinkCount = data.free_drink_available || 0;
      let freeDrink = false;

      // Xử lý khi đủ 6 stamp
      while (newStamp >= 6) {
        newStamp -= 6;
        freeDrinkCount += 1;
        freeDrink = true;
      }

      const ledger = _stampLedgerAdd(data, _stampPricesPick(cupPrices, canAdd));
      t.update(ref, {
        stamp_count:          newStamp,
        stamps_today:         stampsToday + canAdd,
        last_stamp_date:      today,
        free_drink_available: freeDrinkCount,
        stamp_prices:         ledger.stamp_prices,
        free_drink_caps:      ledger.free_drink_caps,
        lastVisit:            vnDate().toISOString()
      });
      result = { added: canAdd, newCount: newStamp, freeDrink };
      if (markerRef) t.set(markerRef, { phone, kind: 'stamps', added: canAdd, newCount: newStamp, freeDrink, at: vnDate().toISOString() });
    }); }, 3);
    return result;
  } catch(e) {
    console.warn('Loyalty stamp error:', e);
    // [BUG#29 FIX] Xem chú thích ở loyaltyAddPoints — ghi nợ bền vững rồi throw, KHÔNG trả
    // {added:0} như thể đã xử lý xong.
    if (laChayLai) throw e;
    await _loyaltyGhiNo({ kind: 'stamps', phone, billId: billId || null, drinkCount, cupPrices: cupPrices || null }, e);
    throw e;
  }
}
// ── js/posgieo/pos_customers.v1.js
async function loyaltyProcessAfterPay(phone, billAmount, itemCount, billId, cupPrices) {
  if (!phone) return;
  let msg = '';
  try {
    const result = await loyaltyAddStamps(phone, itemCount, billId, false, cupPrices);
    if (result.added > 0) {
      msg = `☕ +${result.added} Stamp! Đã có ${result.newCount}/6`;
      if (result.freeDrink) msg += ` 🎉 Chúc mừng! Đã đủ 6 Stamp — 1 Ly MIỄN PHÍ!`;
    } else if (itemCount > 0) {
      msg = `⚠️ Đã đạt 2 Stamp hôm nay — không thể thêm`;
    }
  } catch (err) {
    // [BUG#29 FIX] Hai hàm bên trong giờ THROW khi ghi thất bại (sau khi đã ghi nợ bền vững +
    // cảnh báo Quản lý + xếp vào hàng đợi tự chạy lại). Ở đây chặn lại để KHÔNG làm hỏng luồng
    // thanh toán của bill đã ghi xong, nhưng phải nói rõ cho nhân viên tại quầy biết.
    console.warn('[loyalty] chưa tích được cho bill', billId, err);
    setTimeout(() => toast('⚠️ Chưa tích được điểm/stamp cho khách — đã ghi nhận, máy sẽ tự tích lại khi có mạng'), 800);
    return;
  }
  if (msg) { setTimeout(() => toast(msg), 800); }
  // Tích được cho bill này ⇒ mạng đang tốt: tranh thủ chạy nốt các bill còn nợ (nếu có).
  loyaltyFlushPending().catch(() => {});
}
// ── js/posgieo/pos_customers.v1.js
let allCustomersCache = [];
// ── js/posgieo/pos_customers.v1.js
const CUST_AC_LS = 'custAc_gieogieo_v1';
// ── js/posgieo/pos_customers.v1.js
let _custAcDay = null;
// ── js/posgieo/pos_customers.v1.js
let _custAcLoading = null;
// ── js/posgieo/pos_customers.v1.js
function _custAcSave() {
  try { localStorage.setItem(CUST_AC_LS, JSON.stringify({ day: _custAcDay, list: allCustomersCache })); } catch (e) {}
}
// ── js/posgieo/pos_customers.v1.js
const CUST_AC_SHARED = 'customer_ac_cache_gieogieo';
// ── js/posgieo/pos_customers.v1.js
const CUST_AC_MAX_BYTES = 900000;
// ── js/posgieo/pos_customers.v1.js
function _custAcPack(list) { return JSON.stringify(list.map(c => [c.id, c.name || '', c.nickname || '', Number(c.total_points) || 0])); }
// ── js/posgieo/pos_customers.v1.js
function _custAcUnpack(json) {
  const a = JSON.parse(json);
  if (!Array.isArray(a)) throw new Error('bản dùng chung hỏng');
  return a.map(r => ({ id: r[0], _src: 'fs', name: r[1] || undefined, nickname: r[2] || undefined, total_points: r[3] || 0 }));
}
// ── js/posgieo/pos_customers.v1.js
function fetchAllCustomersCache() {
  const today = posDateKey();
  if (_custAcDay === today || _custAcLoading) return;
  let c = null;
  try { c = JSON.parse(localStorage.getItem(CUST_AC_LS) || 'null'); } catch (e) {}
  if (c && Array.isArray(c.list)) {
    if (!allCustomersCache.length) allCustomersCache = c.list;   // bản hôm trước vẫn gợi ý được trong lúc tải bản mới
    if (c.day === today) { _custAcDay = today; return; }
  }
  const dungBan = list => {
    allCustomersCache = list.slice().sort((a, b) => (b.total_points || 0) - (a.total_points || 0));
    _custAcDay = today;
    _custAcSave();
  };
  const docChung = fstore.collection(CUST_AC_SHARED).doc('current');
  _custAcLoading = docChung.get()
    .then(d => {
      const v = d && d.exists ? d.data() : null;
      if (!v || v.day !== today || typeof v.json !== 'string') return false;   // chưa có bản hôm nay → dựng
      dungBan(_custAcUnpack(v.json));
      return true;
    })
    .catch(err => { console.warn('[gợi ý SĐT] không đọc được bản dùng chung — đọc cả bảng như cũ:', err); return false; })
    .then(xong => {
      if (xong) return;
      return fstore.collection('customers').get().then(snap => {
        const list = [];
        snap.forEach(doc => { const d = doc.data() || {}; list.push({ id: doc.id, _src: 'fs', nickname: d.nickname, name: d.name, total_points: d.total_points }); });
        dungBan(list);
        // Chia sẻ cho các máy khác (lỗi ghi không ảnh hưởng máy này).
        try {
          const json = _custAcPack(allCustomersCache);
          const bytes = new TextEncoder().encode(json).length;   // giới hạn doc Firestore tính theo BYTE (tiếng Việt có dấu 2–3 byte / ký tự)
          if (bytes < CUST_AC_MAX_BYTES) docChung.set({ day: today, count: allCustomersCache.length, json, builtAt: vnDate().toISOString() }).catch(e => console.warn('[gợi ý SĐT] không ghi được bản dùng chung:', e));
          else console.warn('[gợi ý SĐT] danh sách khách quá lớn để chia sẻ (' + bytes + ' byte) — mỗi máy tự đọc');
        } catch (e) { console.warn('[gợi ý SĐT] không đóng gói được bản dùng chung:', e); }
      });
    })
    .catch(err => console.error('Cache error', err))
    .then(() => { _custAcLoading = null; });
}
// ── js/posgieo/pos_shift.v1.js
function posDateKey(d) {
  d = vnDate(d || Date.now());
  const p = x => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
// Lớp nối: đặt ý định đổi ly rồi chạy đúng hàm trừ của POS.
function doiLyTang(phone, billId, items, vkey) { _stampFreePhone = phone; _stampFreeVKey = vkey; return _finalizeStampFreeAfterPay(billId, items); }
function napGoiY() { fetchAllCustomersCache(); return Promise.resolve(_custAcLoading).then(() => allCustomersCache); }
function themGoiY(c) { allCustomersCache = [c, ...allCustomersCache.filter(x => x.id !== c.id)]; _custAcSave(); }
return { loyaltyProcessAfterPay, loyaltyAddStamps, loyaltyFlushPending, stampCupPricesOf, _finalizeStampFreeAfterPay, _freeCapsSynced, _stampPricesSynced, _capOfSixStamps, loyaltyTodayStr, fetchAllCustomersCache, _custAcSave, doiLyTang, napGoiY, themGoiY };
};
