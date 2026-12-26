/* Gieo Engine 3.0 — POS, Quản lý và máy chủ. Không tự kết nối Firebase.
 * Nguồn Thecafe33/gieo @ 6f6113d. API kho 22, giao thức cân 1, cầu nối 5.
 * Dùng file này thay cho các thẻ unit_engine*, gieo_engine2_pos_v5 (không nạp đôi).
 * Trình duyệt: GieoEngine + các tên tương thích. Node: require('./engine3.v1.js').
 * Xem các mục dưới đây: định tuyến, kho, suy luận, dịch vụ, cầu nối, máy chủ.
 */
(function (host) {
'use strict';
const node = typeof module === 'object' && module && !!module.exports;
if (!node && host.GieoEngine?.version === '3.0.0') return;
if (!node && ['UnitEngine','UnitEngine2','UnitEngine2Store','GieoEngine2POS'].some(k=>host[k])) {
  throw Error('Đã nạp engine khác. Không được cài hai nơi ghi kho.');
}
const shared = new Set(["audit_logs", "config_history", "customer_ac_cache", "duty_config", "employees", "expense_categories", "hr_settings", "ingredient_original_packs", "loyalty_bill_effects", "loyalty_pending_retry", "note_reasons", "packaging_bagging_rules", "packaging_bagging_table", "packaging_item_overrides", "packaging_presets", "packaging_rules", "packaging_rules_config", "payment_methods", "pl_dirty", "prep_recipe_history", "prep_vessels", "price_history", "recipe_history", "recipe_suggestions", "recipes", "shift_checklists", "special_days", "stamp_free_redemptions", "stores", "topping_recipes", "waste_reasons"]);
function storeKey(store) {
  if (typeof store !== 'string' || !/^gg\d{2}$/.test(store)) throw Error('Mã quán không hợp lệ');
  return store;
}
function pathFor(path, store) {
  storeKey(store);
  const [root, ...tail] = path.split('/');
  if (root === '.info') return path;
  const m = /^([a-zA-Z0-9_]+)_gieogieo(?:__(gg\d{2}))?$/.exec(root);
  if (!m || (m[2] && m[2] !== store) || (m[2] && shared.has(m[1]))) {
    throw Error('Sai phạm vi dữ liệu của ' + store + ': ' + root);
  }
  const suffix = store === 'gg01' || shared.has(m[1]) ? '' : '__' + store;
  return [m[1] + '_gieogieo' + suffix, ...tail].join('/');
}
function stateOf(cfg, now=Date.now()) {
  if (cfg?.enabled !== true) return 'off';
  if (cfg.mode !== 'active' || cfg.protocolVersion !== 1 || cfg.fleetConfirmed !== true) return 'observe';
  const last = Date.parse(cfg.workerHeartbeatAt);
  return Number.isFinite(last) && Math.abs(now-last)<45*60000 ? 'ready' : 'stale';
}
function conflict(message) {
  return Object.assign(new Error(message), {code:'UE_CONFLICT'});
}
// Chỉ hợp nhất lời gọi còn đang chạy. Biên nhận RT + Firestore chịu trách nhiệm
// ở máy khác hoặc sau khi khởi động lại. Không lưu đệm lỗi hay kết quả đã hoàn tất.
function singleFlight() {
  const jobs = new Map();
  return (id, fingerprint, run) => {
    const old = jobs.get(id);
    if (old) {
      if (old.fingerprint !== fingerprint) return Promise.reject(conflict('Cùng mã, khác nội dung. Kiểm tra lại lượt cân.'));
      return old.promise;
    }
    const promise = Promise.resolve().then(run).finally(()=>jobs.delete(id));
    jobs.set(id,{promise,fingerprint});
    return promise;
  };
}
function weighKey(line,day,staff) {
  return policy.stable([day,line.itemId,staff?.id,line.e2?.taskId,line.engine2OpId,line._devAck,
    line.units?.map(u=>[u.id,u.state,u.gone,u.weighed,u.baseline,u.baselineSig,u.countedAt,u.weighings])]);
}
function weighDispatcher(apply, route) {
  const run = singleFlight();
  return async function applyLine(line,day,staff,seed) {
    if (line._applied) return line._applied;
    if (!line.itemId || !Array.isArray(line.units) ||
        line.units.some(u=>!u.id) || new Set(line.units.map(u=>u.id)).size !== line.units.length)
      throw conflict('Dòng cân thiếu hoặc trùng mã tem');
    const key=policy.stable([day,line.itemId]);
    // Cùng món tại một quán trong một thời điểm chỉ có một lượt chốt.
    const result=await run(key,weighKey(line,day,staff),
      ()=>route ? route(apply,line,day,staff,seed) : apply(line,day,staff,seed));
    if(result?.status==='reconciled' && !line._applied) line._applied=result;
    return result;
  };
}
// Biên nhận chỉ dùng trong đúng quán và đúng lượt. Dữ liệu RT chưa phải là bằng chứng đã ghi sổ.
function weighIdentity(line,day,staff,opId) {
  return JSON.stringify([opId,day,line.itemId,staff.id,line.units.map(u=>
    [u.id,Number(u.baseline),Number(u.weighed),u.baselineSig||'',u.countedAt||''])]);
}
function weighSummary(res) {
  const round=n=>Math.round(n*100)/100;
  const debt=round(res.debt.reduce((s,d)=>s+(Number(d.amount)||0),0));
  const book=round(res.per.reduce((s,p)=>s+Number(p.baseline),0)+debt);
  const counted=round(res.per.reduce((s,p)=>s+Number(p.weighed),0));
  return {book,counted,lossQty:round(book-counted),debtAbsorbed:res.debt,
    newestCode:res.per.find(p=>p.id===res.newestId)?.code||''};
}
function finishedWeigh(receipt,line,day,staff,opId) {
  const res=receipt?.inventoryResult;
  if(receipt?.inventoryKey&&receipt.inventoryKey!==weighIdentity(line,day,staff,opId))
    throw Error('Lượt cân không khớp yêu cầu ban đầu.');
  if(!res||!receipt.inventoryFinal)return null;
  if(receipt.inventoryFinal!==2 || !receipt.inventoryKey ||
     !Array.isArray(res.debt)||!Array.isArray(res.per)||res.per.length!==line.units.length||
     res.per.some((p,i)=>p.id!==line.units[i].id||Number(p.weighed)!==Number(line.units[i].weighed)||Number(p.baseline)!==Number(line.units[i].baseline)))
    throw Error('Biên nhận cân khác dữ liệu đã xác nhận. Cần đối chiếu.');
  return {status:'reconciled',opId,...weighSummary(res)};
}

function makeInventory(root,route) {
  const VERSION = '22.0.0';
  let C = null;   // cấu hình từ init()
  // [E3] Dòng sổ / Sổ lệch ghi từ Quản lý mang source 'management' như bản chép cũ bên Quản lý.
  const _src = () => (C.app === 'quanly' ? 'management' : 'pos');

  // ── Lớp truy cập dữ liệu (giữ hậu tố _gieogieo — D16). Hằng số dùng trong lõi. ──
  const STOCK_CONTAINERS_COLL = 'stock_containers_gieogieo';
  const STOCK_ANOMALY_COLL = 'stock_anomalies_gieogieo';
  const PREP_RECON_LOCK_COLL = 'prep_ingredient_locks_gieogieo';
  // [E6] Mọi bản ghi Firestore MỚI do engine tạo mang storeId (hiện cố định 'gg01' — D4 hướng B).
  // Chỉ THÊM trường (tương thích ngược); không đổi đường dẫn — M2 mới đổi khoá/đường dẫn theo cửa hàng.
  // [v17] Firestore THẬT từ chối giá trị undefined (app không bật ignoreUndefinedProperties) — trước đây một trường thiếu (VD businessDate của vụ lệch) làm cả lệnh ghi
  // thất bại và bị nuốt im lặng. Bỏ các khoá undefined (đệ quy trong object thường; phần tử mảng undefined → null). FieldValue/đối tượng đặc biệt giữ nguyên.
  const _isPlainObj = v => !!v && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype && Object.getOwnPropertySymbols(v).length === 0;
  const _noUndef = v => {
    if (Array.isArray(v)) return v.map(x => (x === undefined ? null : _noUndef(x)));
    if (!_isPlainObj(v)) return v;
    const o = {}; Object.keys(v).forEach(k => { if (v[k] !== undefined) o[k] = _noUndef(v[k]); }); return o;
  };
  const _st = d => { d = _noUndef(d); return (d && typeof d === 'object' && !Array.isArray(d) && !('storeId' in d)) ? Object.assign({}, d, { storeId: C.storeId }) : d; };
  const P = {
    storeId: () => (C ? C.storeId : 'gg01'),
    units: itemId => 'active_units_gieogieo/' + itemId,
    unit: (itemId, id) => 'active_units_gieogieo/' + itemId + '/' + id,
    containers: () => STOCK_CONTAINERS_COLL,
    batches: () => 'prep_batches_gieogieo',
    stockTx: () => 'stock_transactions_gieogieo',
    prepTx: () => 'prep_transactions_gieogieo',
    anomalies: () => STOCK_ANOMALY_COLL,
    claims: () => 'reversal_unit_claims_gieogieo',
    locks: () => PREP_RECON_LOCK_COLL,
    traces: () => 'order_stock_traces_gieogieo',
    itemState: (itemId, kind) => (kind === 'prep' ? ['prep_items_gieogieo', itemId] : ['inventory_items_gieogieo', itemId]),
    key: (...p) => p.join('_').replace(/[^\w\-]/g, '_').slice(0, 180)
  };
  let STOCK_OPEN_LIST = [];   // danh sách tem mở lần nạp gần nhất (loadOpenContainers)

  // ════════════════════════ LÕI (chép từ posgieo.html) ════════════════════════
  async function loadOpenContainers() {
    try {
      const snap = await C.fstore.collection(STOCK_CONTAINERS_COLL).where('status', '==', 'open').get();
      STOCK_OPEN_LIST = snap.docs.map(d => ({ id: d.id, ...d.data() }))
        .sort((a, b) => String(a.openedAt || '').localeCompare(String(b.openedAt || '')));
    } catch (err) {
      console.warn('loadOpenContainers lỗi', err);
      STOCK_OPEN_LIST = [];
    }
    return STOCK_OPEN_LIST;
  }

  async function findContainerByCode(code) {
    const ma = String(code || '').trim().toUpperCase();
    if (!ma) return null;
    try {
      const snap = await C.fstore.collection(STOCK_CONTAINERS_COLL).where('code', '==', ma).get();
      const tatCa = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      if (!tatCa.length) return null;
      // TRƯỚC ĐÂY lấy thẳng docs[0]. Với mã trùng thì đó là chọn BỪA một chai trong nhóm — quét
      // chai Trà đen có thể trừ chai Trà lài, và sổ kho sai mà không ai biết. Thà từ chối.
      // Chai đã dùng hết không còn trên kệ nên không tính vào việc phân định trùng; giữ lại để
      // nơi gọi vẫn báo được "đã báo hết trước đó" thay vì "không có mã này".
      // 'voided' = tem sinh nhầm đã bị Quản lý huỷ khi sửa phiếu nhận ghi thừa. Nó không
      // còn đại diện cho hàng nào, nên KHÔNG được tính vào việc phân định trùng mã (không thì
      // một con tem đã huỷ làm kẹt luôn con tem thật cùng mã), và cũng không được mở.
      const song = tatCa.filter(c => c.status !== 'finished' && c.status !== 'voided');
      if (song.length > 1) return { _trungMa: true, code: ma, soChai: song.length };
      return song[0] || tatCa[0];
    } catch (err) { console.warn('findContainerByCode lỗi', err); return null; }
  }

  // [v10] MỌI transaction RT trên active_units_gieogieo đi qua bộ bọc này: (1) node bị dựng lại (setBatchQty, đổ bỏ, đếm…) KHÔNG làm mất metadata
  // `chg`/`chgTrim` (nhật ký thay đổi có dấu), `revOps` (dấu chống hoàn lặp), `dutyVerifyOp/Gen`; (2) với lô BTP, mọi lần `unitBase` đổi mà nơi gọi chưa tự ghi
  // nhật ký thì bộ bọc ghi dòng delta CÙNG transaction. `prepHint`: true/false nếu nơi gọi biết đó là BTP; bỏ trống thì dò bằng C.getPreps().
  function _ueIsPrepId(itemId, hint) {
    if (hint === true || hint === false) return hint;
    try { return ((C.getPreps && C.getPreps()) || []).some(x => x.id === itemId); } catch (e) { return false; }
  }
  const _ueClone = o => (o == null ? o : JSON.parse(JSON.stringify(o)));
  const _ueCarryKeys = ['chg', 'chgTrim', 'chgBase', 'rev', 'revOps', 'dutyVerifyOp', 'dutyVerifyGen', '_fifoCarry', 'lastConsumeOps', '_anomCarry', 'han'];
  // số ms | 'YYYY-MM-DD' | 0 = không áp dụng hạn | undefined = CHƯA BIẾT (thiếu / sai định dạng) → không tự trừ khi bán.
  // Lô «hạn theo giờ» mà thiếu giờ hết hạn là chưa biết; riêng món chưa đặt số giờ (shelfLifeHours = 0) thì không áp dụng hạn.
  function _hanCua(d, prep) {
    if (prep && d.shelfLifeType === 'none') return 0;
    if (prep && d.shelfLifeType === 'endOfDay') return /^\d{4}-\d\d-\d\d$/.test(d.businessDate || '') ? d.businessDate : undefined;
    if (!d.expiresAt) return prep && d.shelfLifeType === 'hours' && d.shelfLifeHours !== 0 ? undefined : 0;
    const t = Date.parse(d.expiresAt); return Number.isFinite(t) ? t : undefined;
  }
  async function _hanGhi(id, prep) {
    const d = await C.fstore.collection(prep ? 'prep_batches_gieogieo' : STOCK_CONTAINERS_COLL).doc(id).get(); if (!d.exists) return;
    const x = d.data(), h = _hanCua(x, prep); if (h === undefined) return;
    await _ueActiveUnitsRef(prep ? x.prepId : x.itemId, prep).child(id).transaction(n => { if (!n) return n; n.han = h; return n; });
  }
  const _ueChgBroken = v => !!v && v.chgBase !== undefined && !_ueChgConsistent(v);
  function _ueCarryMeta(b, o, isPrep) {
    // [v16] MỌI node lô BTP mới dựng (không có node trước đó) được cấp `rev` NGAY trong transaction dựng node.
    if ((!b || typeof b !== 'object') && isPrep && o && typeof o === 'object' && o.rev === undefined) o.rev = C.now() * 1000;
    if (!b || typeof b !== 'object' || !o || typeof o !== 'object') return;
    _ueCarryKeys.forEach(k => { if (o[k] === undefined && b[k] !== undefined) o[k] = b[k]; });
    if (isPrep && Number.isFinite(Number(o.unitBase)) && Number.isFinite(Number(b.unitBase)) && Math.abs(Number(o.unitBase) - Number(b.unitBase)) > 1e-9
        && o.chg !== null && JSON.stringify(o.chg || null) === JSON.stringify(b.chg || null)) _ueChgPush(o, C.now(), Number(o.unitBase) - Number(b.unitBase));
  }
  function _ueMetaTx(itemId, isNode, prepHint, fn) {
    return cur => {
      const before = _ueClone(cur);
      const out = fn(cur);
      if (out === undefined || out === null || typeof out !== 'object') return out;
      const isPrep = _ueIsPrepId(itemId, prepHint);
      if (C.saleCore) {   // [E3-BÁN] luật RT: trừ xuống âm phải đổi noOk
        const mark = (b, a) => { if (b && a && typeof a === 'object' && Number(a.unitBase) < Number(b.unitBase) && Number(a.unitBase) < -0.001) a.noOk = _saleToken(); };
        if (isNode) mark(before, out); else Object.keys(out).forEach(k => { if (k !== '__prepLock') mark(before && before[k], out[k]); });
      }
      if (isNode) _ueCarryMeta(before, out, isPrep);
      else Object.keys(out).forEach(k => { if (k !== '__prepLock' && out[k] && typeof out[k] === 'object') _ueCarryMeta(before && before[k], out[k], isPrep); });
      return out;
    };
  }
  function _ueWrapUnitsRef(ref, itemId, isNode, prepHint) {
    const w = Object.create(ref);
    w.transaction = (fn, ...rest) => ref.transaction(_ueMetaTx(itemId, isNode, prepHint, fn), ...rest);
    w.child = id => _ueWrapUnitsRef(ref.child(id), itemId, true, prepHint);
    // `set` node lô BTP cũng cấp rev (dựng/đăng ký lại node bằng set).
    w.set = (v, ...a) => ref.set(isNode && _ueIsPrepId(itemId, prepHint) && v && typeof v === 'object' && v.rev === undefined && Number.isFinite(Number(v.unitBase)) ? { ...v, rev: C.now() * 1000 } : v, ...a);
    ['once', 'update', 'remove', 'on', 'off'].forEach(m => { if (typeof ref[m] === 'function') w[m] = (...a) => ref[m](...a); });
    return w;
  }
  function _ueActiveUnitsRef(itemId, prepHint) { return _ueWrapUnitsRef(C.db.ref('active_units_gieogieo/' + itemId), itemId, false, prepHint); }
  // [v10] Dấu chống hoàn lặp `revOps` = { khoá: ms }. KHÔNG loại theo số lượng, KHÔNG xoá khi thao tác 'xong' (một lượt chậm vẫn có thể đến sau) — chỉ hết hạn theo tuổi (3 ngày, dài hơn mọi đường phục hồi).
  const REV_MARK_TTL_MS = 3 * 24 * 3600 * 1000, REV_DURABLE_TTL_MS = 90 * 24 * 3600 * 1000, DUP_MAX_AGE_MS = 60 * 24 * 3600 * 1000;
  const _ueMarkKey = (idemKey, i) => String(idemKey).replace(/[^A-Za-z0-9_-]/g, '_') + '__' + i;   // khoá RT không được chứa . # $ [ ] /
  function _ueRevHas(node, key) { const r = node && node.revOps; if (!r) return false; return Array.isArray(r) ? r.indexOf(key) >= 0 : Object.prototype.hasOwnProperty.call(r, key); }
  function _ueRevAdd(node, key, nowMs) {
    const src = node.revOps, m = {};
    if (Array.isArray(src)) src.forEach(k => { m[String(k).replace(/[^A-Za-z0-9_-]/g, '_')] = nowMs; });
    else if (src && typeof src === 'object') Object.keys(src).forEach(k => { if (nowMs - (Number(src[k]) || 0) < REV_MARK_TTL_MS) m[k] = src[k]; });
    m[key] = nowMs; node.revOps = m;
  }

  // Thử lại tối đa `tries` lần, cách nhau 400ms — dùng riêng cho việc GHI ĐĂNG KÝ một unit mới
  // vào RT (unitEngineOnOpen): nếu bước này thất bại hẳn, Firestore đã ghi 'open'/'active'
  // nhưng RT (nguồn thật của phần đang mở) lại KHÔNG biết tới unit đó — lượt bán kế tiếp sẽ im
  // lặng KHÔNG trừ được unit này (coi như "chưa có tem nào đang mở"). Các lỗi khác trong hệ
  // thống được phép "best-effort, không chặn" vì hậu quả chỉ là một số tham khảo sai; lỗi CHỖ
  // NÀY nghiêm trọng hơn hẳn (mù hoàn toàn với một unit còn hàng thật) nên đáng thử lại.
  async function _ueRetryAsync(fn, tries) {
    tries = tries || 3;
    let lastErr;
    for (let i = 0; i < tries; i++) {
      try { return await fn(); } catch (err) {
        lastErr = err;
        if (i < tries - 1) await new Promise(r => setTimeout(r, 400));
      }
    }
    throw lastErr;
  }

  // Thuật toán thuần giống hệt allocateConsumption() trong unitEngine.js (đã kiểm chứng bằng
  // Node) — nhân bản tại đây vì posgieo.html là 1 file HTML độc lập, không import module được.
  function _ueComputeAllocation(openUnits, qtyNeeded) {
    return allocateSorted([...openUnits].sort((a,b)=>(a.openedAt||0)-(b.openedAt||0)),qtyNeeded);
  }
  function allocateSorted(units,qtyNeeded){
    const EPS=1e-9;
    const allocations = [];
    const updates = {};
    if (!units.length || !(qtyNeeded > 0)) return { allocations, updates };
    let left = qtyNeeded;
    for (const u of units) {
      if (left <= EPS) break;
      const avail = (updates[u.id] ?? u.unitBase);
      if (avail <= EPS) continue;
      const take = Math.min(avail, left);
      updates[u.id] = avail - take;
      allocations.push({ unitId: u.id, qty: take });
      left -= take;
    }
    if (left > EPS) {
      // Mọi tem đang mở đều đã cạn (unitBase<=0) mà vẫn còn cần lấy — dồn phần thiếu thành NỢ
      // FIFO lên tem mở GẦN NHẤT (cuối hàng FIFO). Quy ước mở rộng cho ca nhiều tem mở song
      // song cùng cạn một lúc (spec gốc chỉ mô tả 1 chuỗi đơn tuyến).
      const last = units[units.length - 1];
      const cur = (updates[last.id] ?? last.unitBase);
      updates[last.id] = cur - left;
      const existing = allocations.find(a => a.unitId === last.id);
      if (existing) existing.qty += left; else allocations.push({ unitId: last.id, qty: left });
    }
    return { allocations, updates };
  }

  /** Cảnh báo vượt capacity (spec mục 7): |unitBase| > capacity nghĩa là còn ít nhất 1 tem chưa được quét mở. */
  function missingUnitsWarning(unitBase, capacity) {
    if (!(capacity > 0)) return 0;
    if (Math.abs(unitBase) <= capacity) return 0;
    return Math.ceil(Math.abs(unitBase) / capacity);
  }

  // [v9] Nhật ký thay đổi sổ NGAY TRONG node RT của lô BTP ({t: ms, d: thay đổi unitBase}, tối đa CHG_MAX dòng) — ghi cùng transaction đổi unitBase
  // nên số dư và nhật ký luôn cùng một thời điểm. Dùng cho duty.lotBookAt (sổ lô TẠI mốc cân): bán VÀ hoàn đều có dấu. Cắt bớt thì ghi `chgTrim`.
  const CHG_MAX = 30;
  // [v11] `chgBase` = unitBase TRƯỚC mọi dòng còn lại trong `chg` (cuốn theo khi cắt) → bất biến unitBase == chgBase + Σ chg.d. Vi phạm = có thay đổi KHÔNG được ghi nhật ký
  // (máy chạy engine cũ, ghi đè trực tiếp) → sổ tại mốc không còn chứng minh được (exact:false). Đây là bằng chứng "không có biến động", thay cho usageEvents (best-effort).
  // [E3-BÁN] nhật ký `chg` là mảng (v22) hoặc đối tượng theo khoá lượt bán → đọc chung một kiểu.
  const _ueChgList = c => Array.isArray(c) ? c.filter(Boolean) : c && typeof c === 'object' ? Object.values(c).filter(Boolean).sort((a, b) => (a.t || 0) - (b.t || 0)) : [];
  function _ueChgPush(node, atMs, d) {
    if (!node || !d) return;
    // [v14] `rev` = số phiên bản của node: tăng MỖI lần đổi tồn, cùng transaction. Node mới khởi từ giờ×1000 để dựng lại node (đóng rồi mở lại) không tụt dưới rev cũ trên Firestore.
    node.rev = node.rev === undefined ? C.now() * 1000 + 1 : (Number(node.rev) || 0) + 1;
    const arr = _ueChgList(node.chg).slice();
    if (node.chgBase === undefined) node.chgBase = round2((Number(node.unitBase) || 0) - d - arr.reduce((sum, e) => sum + (Number(e && e.d) || 0), 0));
    arr.push({ t: atMs, d: round2(d) });
    if (arr.length > CHG_MAX) { const cut = arr.splice(0, arr.length - CHG_MAX); node.chgTrim = Math.max(Number(node.chgTrim) || 0, cut[cut.length - 1].t); node.chgBase = round2(node.chgBase + cut.reduce((sum, e) => sum + (Number(e && e.d) || 0), 0)); }
    node.chg = arr;
  }
  const _ueChgConsistent = v => v && v.chgBase !== undefined && Math.abs((Number(v.unitBase) || 0) - ((Number(v.chgBase) || 0) + _ueChgList(v.chg).reduce((sum, e) => sum + (Number(e && e.d) || 0), 0))) <= 0.011;
  // [v14] ĐỒNG BỘ LÔ BTP — một hàm chung: bản sao Firestore của lô chỉ nhận số tuyệt đối từ RT khi `rev` bằng hoặc mới hơn `rtRev` đang giữ (lượt đồng bộ chậm mang số cũ
  // bị bỏ qua, không ghi đè số mới). Node chưa có rev (dựng bằng set) → ghi không điều kiện và đặt lại rtRev 0. `extra` (usageEvents, trạng thái đóng…) luôn được áp dụng.
  // `extra`: trường trạng thái CHỈ áp dụng khi số được nhận (đóng lô…); `always`: nhật ký/ghi chú luôn áp dụng (usageEvents, số liệu cân).
  // Trả 'mat' = không thấy hồ sơ lô.
  async function _ueSyncPrepLot(prepId, lotId, node, extra, always) {
    const ref = C.fstore.collection('prep_batches_gieogieo').doc(lotId);
    return C.fstore.runTransaction(async t => {
      const d = await t.get(ref);
      if (!d.exists) return 'mat';
      const upd = Object.assign({}, always || {});
      const rev = node && node.rev !== undefined ? Number(node.rev) : null, cur = Number(d.data().rtRev);
      // Số THIẾU phiên bản chỉ được ghi khi bản sao lô CHƯA từng có phiên bản (rtRev) — không bao giờ đè bản đã có phiên bản.
      if (node && Number.isFinite(Number(node.unitBase)) && (rev === null ? !Number.isFinite(cur) : !(Number.isFinite(cur) && cur > rev))) {
        Object.assign(upd, extra || {});
        upd.unitBase = round2(Number(node.unitBase)); upd.qtyRemaining = Math.max(0, upd.unitBase);
        if (rev !== null) upd.rtRev = rev;
      }
      if (Object.keys(upd).length) t.update(ref, upd);
    });
  }
  // Thay cho fifoAllocateConsumption — trả về ĐÚNG shape cũ ({containerId, code, itemName,
  // unit, qty}) để mọi chỗ gọi/lưu meta.fifoAllocations không phải đổi gì thêm.
  // `coll` = collection Firestore để đồng bộ bản sao unitBase — STOCK_CONTAINERS_COLL cho
  // nguyên liệu (mặc định), 'prep_batches_gieogieo' cho BTP (itemId truyền vào lúc đó là prepId).
  // `ref` (tuỳ chọn) = {type, id, note} — nơi gọi truyền vào để ghi một dòng sự kiện NGAY TRÊN
  // chính document tem/lô bị trừ (mảng `usageEvents`), phục vụ màn "Chi tiết tem" xem timeline
  // sau này mà không phải dò ngược qua nhiều dòng ledger theo referenceId. Không truyền thì vẫn
  // hoạt động y hệt trước giờ (event chỉ thiếu `ref`, không mất tính năng gì).
  // [v22 F3] Dấu chống lặp trên tem: vòng ≤ CONSUME_OPS_MAX lượt gần nhất {k: mã lượt, q: lượng trừ từ tem này}. Ghi CÙNG transaction trừ.
  const CONSUME_OPS_MAX = 30, ALLOC_RETRY_MS = [250, 500];
  const _ueRtErrOps = new Map();   // mã lượt → ms: lượt trừ tem lỗi kết nối (ledger.apply cùng txId ghi Sổ lệch 'rt_error' dù nơi gọi quên cờ)
  const _ueRtErrItems = new Map(); // món → ms: lỗi kết nối gần nhất khi trừ tem (nơi gọi chưa truyền mã lượt: thêm topping, đổ ly, bắt đầu mẻ…)
  const RT_ERR_ITEM_MS = 15000;
  function _ueRtErrRecent(itemId, txId) {
    if (txId && _ueRtErrOps.has(String(txId))) return true;
    const t = _ueRtErrItems.get(itemId); return !!t && C.now() - t <= RT_ERR_ITEM_MS;
  }
  // RT có thể trả mảng dạng object {0:…,1:…} — đọc cả hai dạng.
  const _ueOpsList = v => (Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.keys(v).sort((a, b) => Number(a) - Number(b)).map(k => v[k]) : []));
  function _ueOpsPush(node, k, q) {
    const arr = _ueOpsList(node.lastConsumeOps).filter(e => e && e.k !== k);
    arr.push({ k, q: round2(q) });
    node.lastConsumeOps = arr.slice(-CONSUME_OPS_MAX);
  }
  function _ueOpsFind(map, k) {
    const out = [];
    Object.keys(map || {}).forEach(id => {
      if (id === '__prepLock' || !map[id] || typeof map[id] !== 'object') return;
      _ueOpsList(map[id].lastConsumeOps).forEach(e => { if (e && e.k === k) out.push({ unitId: id, qty: Number(e.q) || 0 }); });
    });
    return out;
  }
  // Ghi nhớ ngắn hạn theo từng engine và từng món. Không đọc lịch sử bán.
  // Chỉ nối bước nếu cả tem RT và bản ghi món vẫn khớp lần đối chiếu trước.
  const fifoChecks=new Map(),fifoSteps=new WeakMap();
  const FIFO_MAX_AGE=90000,FIFO_MAX_STEPS=16;
  let fifoEpoch=0;
  function forgetFifo(id){
    if(id==null)fifoChecks.clear();else fifoChecks.delete(id);
  }
  function liveFifo(id){
    const x=fifoChecks.get(id);
    if(!x)return null;
    const age=C.now()-x.at,wall=Date.now()-x.wall;
    if(age<0||age>FIFO_MAX_AGE||wall<0||wall>FIFO_MAX_AGE||x.steps>=FIFO_MAX_STEPS||
       (C.serverClock&&!C.clockReady)){forgetFifo(id);return null;}
    return x;
  }
  function fifoView(rt){
    if(!rt||rt.__prepLock)return null;
    const entries=[];
    let total=0;
    for(const id of Object.keys(rt)){
      const u=rt[id];
      if(!u||u.finishedDebt||u.discardPending||u._finishPending||u._fifoCarry||u._anomCarry||
         u._ueRtStale||!Number.isFinite(u.unitBase)||u.unitBase<0)return null;
      entries.push([id,u.openedAt,u.unitBase,u.shiftWeigh?.op,u.lastPrepReconOp,u.lastMgrAdjustOp,u.rev]);
      total+=u.unitBase;
    }
    if(!entries.length||!Number.isFinite(total))return null;
    // Thứ tự thay đổi cũng được xem là mất mốc, không dùng lại kết quả cũ.
    return {key:JSON.stringify(entries),total};
  }
  // Chỉ giữ mã còn có thể cấp hàng và tem mới nhất để nhận nợ nếu tất cả đã hết.
  function fifoOrder(rt,previous){
    const order=previous||Object.keys(rt).sort((a,b)=>(rt[a].openedAt||0)-(rt[b].openedAt||0));
    return order.filter((id,i)=>rt[id].unitBase>1e-9||i===order.length-1);
  }
  const progressByRows=new WeakMap();
  function fifoProgress(rows){return progressByRows.get(rows)??null;}
  function saleStep(itemId,referenceId,txId,qty,rows){
    const token=fifoSteps.get(rows?.[0]);
    if(!token)return null;
    fifoSteps.delete(rows[0]);
    if(token.itemId!==itemId||txId!==token.txId||referenceId!==token.orderId||
       token.amount!==-Number(qty)||token.check!==liveFifo(itemId)||
       token.parts.length!==rows.length||token.parts.some(([id,q],i)=>
         id!==rows[i]?.containerId||q!==rows[i]?.qty))return null;
    return token;
  }
  async function unitEngineAllocateConsumption(itemId, qtyUsed, coll, ref) {
    coll = coll || STOCK_CONTAINERS_COLL;
    const used = Math.abs(Number(qtyUsed) || 0);
    if (!itemId || !used) return [];
    // [v22 F3] opKey = mã lượt nghiệp vụ (txId dòng sổ). Không có mã → như v21 (không dấu, không thử lại — thử lại mù có thể trừ đôi).
    const opKey = ref && ref.opId ? String(ref.opId) : null;
    let replayed = false;
    // [NL-RECON] Không để bill/mẻ khác đổi số của NL đang được cân cho một mẻ.
    // Đặt ngoài catch RTDB phía dưới: khóa là lỗi nghiệp vụ, không được nuốt như lỗi mạng.
    // [Bán trong lúc NL khoá cân] Lượt BÁN (ref.duringPrepLock) được đi qua khoá của mẻ chế biến: vẫn trừ tem
    // đúng FIFO như bình thường và cộng dồn `saleHeld` trên tem — để lúc cân sau hệ thống biết bao nhiêu đã
    // bán đi trong khoảng đó (không tính vào lượng mẻ đã dùng). Mọi thao tác khác vẫn bị chặn như cũ.
    const duringLock = !!(ref && ref.duringPrepLock);
    if (coll === STOCK_CONTAINERS_COLL && !duringLock) await prepReconAssertFree(itemId, ref && ref.id);
    let finalAllocations = [];
    let finalNodes = {};   // [v14] unitId -> {unitBase, rev} sau transaction (dùng đồng bộ lô BTP theo phiên bản)
    let finalUpdates = {}; // unitId -> unitBase MỚI (giá trị RT vừa chốt trong transaction — dùng để
                            // đồng bộ qtyRemaining KHÔNG cần đọc lại Firestore, tránh race — xem BUG#4).
    let meta = {};
    const check=C.fifoContinuity && coll===STOCK_CONTAINERS_COLL && duringLock && opKey &&
      ref.type==='order' && _isBillRef(ref.id) && !ref.backfillAfterClose ? liveFifo(itemId) : null;
    if(!check&&coll===STOCK_CONTAINERS_COLL)forgetFifo(itemId);
    let match=false,committed=null,rtAt=null;
    let prepLocked = false;
    const runTx = () => _ueActiveUnitsRef(itemId, coll === 'prep_batches_gieogieo').transaction(current => {
        match=false;
        finalAllocations = [];
        finalUpdates = {};
        finalNodes = {};
        prepLocked = false;
        replayed = false;
        if (!current) return current; // không có tem nào đang mở — xử lý cảnh báo riêng bên dưới
        // [v22 F3] Lượt này (cùng mã) đã trừ ở lần trước (mất ACK / thử lại / chạy nốt) → trả lại phân bổ cũ, KHÔNG trừ nữa.
        if (opKey) {
          const done = _ueOpsFind(current, opKey);
          if (done.length) {
            replayed = true;
            meta = {};
            done.forEach(a => { const u = current[a.unitId] || {}; meta[a.unitId] = { code: u.code || '', itemName: u.itemName || '', unit: u.unit || '' }; });
            finalAllocations = done;
            return; // huỷ transaction — không ghi gì
          }
        }
        // Khóa cùng node RT với lượng tồn: lượt bán không thể lọt giữa kiểm tra
        // khóa và trừ FIFO, kể cả khi Firestore/RT chạy ở hai hệ thống khác nhau.
        const lockedByOther = coll===STOCK_CONTAINERS_COLL && current.__prepLock
            && current.__prepLock.batchId!==(ref&&ref.id);
        if(lockedByOther && !duringLock){prepLocked=true;return;}
        // Tem đang báo hủy giữ một mốc RT tạm để retry an toàn. Nó không còn được
        // bán tiếp hoặc nhận nợ FIFO trong lúc giao dịch WASTE hoàn tất.
        if(check)match=check===liveFifo(itemId)&&fifoView(current)?.key===check.view.key;
        const ids=match?check.order:Object.keys(current).filter(id=>id!=='__prepLock'&&!current[id]?.discardPending);
        const units=ids.map(id=>({id,openedAt:current[id]?.openedAt,unitBase:current[id]?.unitBase}));
        const {allocations,updates}=match?allocateSorted(units,used):_ueComputeAllocation(units,used);
        meta={};
        for(const {unitId:id} of allocations){
          const u=current[id];
          meta[id]={code:u.code||'',itemName:u.itemName||'',unit:u.unit||'',before:Number(u.unitBase)};
        }
        finalAllocations = allocations;
        finalUpdates = updates;
        const atChg = C.now();
        Object.keys(updates).forEach(id => { if (current[id]) { const before = Number(current[id].unitBase) || 0; current[id].unitBase = updates[id]; if (coll === 'prep_batches_gieogieo') _ueChgPush(current[id], atChg, updates[id] - before); finalNodes[id] = { unitBase: current[id].unitBase, rev: current[id].rev }; } });
        if (opKey) allocations.forEach(a => { if (current[a.unitId]) _ueOpsPush(current[a.unitId], opKey, a.qty); });
        // Bán trong lúc khoá: ghi số đã bán vào chính tem (cùng transaction với việc trừ) — bộ đếm này là
        // căn cứ để bước cân đối chiếu tách phần bán ra khỏi phần mẻ dùng.
        if(lockedByOther) allocations.forEach(a => {
          const u = current[a.containerId || a.unitId];
          if (u) u.saleHeld = round2((Number(u.saleHeld) || 0) + (Number(a.qty) || 0));
        });
        return current;
      });
    try {
      // [v22 F3] Lỗi kết nối → thử lại (chỉ khi có mã lượt: dấu chống lặp làm thử lại an toàn kể cả khi lần trước đã ghi ở máy chủ).
      // Khoá cân của mẻ khác là lỗi nghiệp vụ — không thử lại.
      const tries = opKey ? ALLOC_RETRY_MS.length + 1 : 1;
      for (let i = 0; ; i++) {
        try { if(check)rtAt=C.now();committed=await runTx();break; }
        catch (e) { if (prepLocked || i >= tries - 1) throw e; await new Promise(r => setTimeout(r, ALLOC_RETRY_MS[i])); }
      }
    } catch (err) {
      if(prepLocked)throw new Error('NL đang chờ cân ở mẻ khác');
      // [BUG "allocator nuốt lỗi RTDB" — FIX] Trước đây lỗi hạ tầng (mất mạng/timeout RTDB) và
      // "item này thật sự không có tem nào đang mở" đều rơi vào CÙNG MỘT return [] — nơi gọi
      // không phân biệt được, và cảnh báo untracked_unit_consumption bên dưới sẽ hiện sai lý do
      // ("chưa dán tem") khiến Quản lý đi tìm tem không tồn tại thay vì biết đây là lỗi kết
      // nối. Vẫn KHÔNG chặn bán hàng (đúng nguyên tắc xuyên suốt hệ thống — lỗi hạ tầng nhất
      // thời không được làm nghẽn quầy), nhưng cảnh báo phải nói ĐÚNG nguyên nhân.
      console.warn('[UnitEngine] allocateConsumption lỗi RTDB', itemId, err);
      _ueWarnAllocateRtdbError(itemId, used, coll, err).catch(() => {});
      // [v22 F3] Cờ cho nơi gọi: đây là LỖI KẾT NỐI (tem có thể đang mở), không phải «chưa có tem mở» → Sổ lệch loại 'rt_error'.
      { const nowMs = C.now(); _ueRtErrOps.forEach((t, k) => { if (nowMs - t > 600000) _ueRtErrOps.delete(k); }); if (opKey) _ueRtErrOps.set(opKey, nowMs); _ueRtErrItems.set(itemId, nowMs); }
      const out = []; out.rtError = true; return out;
    }
    if(prepLocked)throw new Error('NL đang chờ cân ở mẻ khác');
    if (replayed) {
      // [v22 F3] Không trừ lần hai. Bản sao Firestore: lô BTP đồng bộ số tuyệt đối theo phiên bản (an toàn khi chạy lại); tem NL dùng
      // increment → KHÔNG đồng bộ lại (lần trước có thể đã đồng bộ; bản sao chỉ phục vụ màn tĩnh, tồn suy từ RT).
      if (coll === 'prep_batches_gieogieo') finalAllocations.forEach(a => {
        _ueActiveUnitsRef(itemId, true).child(a.unitId).once('value').then(s => { const v = s.val(); if (v) return _ueSyncPrepLot(itemId, a.unitId, { unitBase: v.unitBase, rev: v.rev }); })
          .catch(err => console.warn('[UnitEngine] đồng bộ lô BTP (chạy lại) lỗi', a.unitId, err));
      });
      const out = finalAllocations.map(a => ({ containerId: a.unitId, code: (meta[a.unitId] || {}).code || '', itemName: (meta[a.unitId] || {}).itemName || '', unit: (meta[a.unitId] || {}).unit || '', qty: a.qty }));
      out.replayed = true; out.opMarked = true; return out;
    }
    if (!finalAllocations.length) {
      // [BUG#2] Không tem/lô nào đang mở để trừ — currentStock vẫn bị trừ bình thường ở nơi gọi
      // (không chặn bán hàng), nhưng nếu nguyên liệu/BTP này ĐÁNG LẼ phải có tem/lô thì đây là
      // một khoảng hở dữ liệu thật cần Quản lý biết, không phải im lặng bỏ qua như trước.
      _ueMaybeWarnUntrackedConsumption(itemId, used, coll).catch(() => {});
    }
    // Đồng bộ bản sao Firestore (không chặn/await luồng bán hàng vì lỗi ở đây — RT mới là
    // nguồn thật của phần đang mở, Firestore chỉ là bản sao để màn báo cáo tĩnh đọc nhanh).
    const nowISO = new Date(C.now()).toISOString();
    finalAllocations.forEach(a => {
      // [MỚI] usageEvents — nhật ký NGẮN ngay trên tem/lô, ghi mỗi lần bị trừ (bill nào/mẻ nào,
      // trừ bao nhiêu, lúc nào). Chỉ cần THÊM (arrayUnion), không đọc lại doc trước — không tăng
      // round-trip, best-effort giống hệt cách cập nhật unitBase ngay dưới đây. Mảng có thể dài
      // dần theo thời gian sống của tem — chấp nhận được vì tem/lô có vòng đời hữu hạn (mở tới
      // hết), không phải mãi mãi như 1 nguyên liệu.
      const event = { type: 'consumed', qty: a.qty, at: nowISO };
      if (ref && ref.type) event.refType = ref.type;
      if (ref && ref.id) event.refId = ref.id;
      if (ref && ref.note) event.note = ref.note;
      // [FIX — "bổ sung bill thiếu sau đóng ngày gán sai lô"] businessDate của chính bill (không
      // phải `at`, luôn là giờ THẬT của lượt bổ sung) — để nơi tra cứu sau này (vd Chi tiết lô bên
      // Quản lý) mở lại ĐÚNG bill theo ngày phát sinh, không lệch ngày khi bill được bổ sung muộn.
      if (ref && ref.businessDate) event.businessDate = ref.businessDate;
      // Bill bổ sung SAU KHI đã đóng ngày ("có trừ tồn kho hiện tại") buộc phải trừ vào lô ĐANG MỞ
      // LÚC BỔ SUNG — không có cách nào biết lô nào thật sự đang mở vào đúng ngày bán gốc (RT chỉ
      // giữ trạng thái HIỆN TẠI, không phải ảnh chụp lịch sử). Đánh dấu rõ để mọi nơi hiển thị
      // usageEvents này KHÔNG được trình bày như một dấu vết FIFO đáng tin cho đúng ngày bán gốc.
      if (ref && ref.backfillAfterClose) event.backfillAfterClose = true;
      if (coll === 'prep_batches_gieogieo') {
        // [v14] lô BTP: số tuyệt đối từ RT kèm phiên bản (không còn increment lẫn số tuyệt đối) — lượt đồng bộ cũ đến muộn không ghi đè số mới.
        _ueSyncPrepLot(itemId, a.unitId, finalNodes[a.unitId], undefined, { usageEvents: C.FieldValue.arrayUnion(event) })
          .catch(err => console.warn('[UnitEngine] đồng bộ lô BTP Firestore lỗi (không ảnh hưởng RT)', a.unitId, err));
      } else {
        C.fstore.collection(coll).doc(a.unitId)
          .update({
            unitBase: C.FieldValue.increment(-a.qty),
            usageEvents: C.FieldValue.arrayUnion(event)
          })
           .catch(err => {
            fifoEpoch++;forgetFifo(itemId);
            console.warn('[UnitEngine] đồng bộ unitBase Firestore lỗi (không ảnh hưởng RT)',a.unitId,err);
          });
      }
    });
    const out = finalAllocations.map(a => ({
      containerId: a.unitId,
      code: (meta[a.unitId] || {}).code || '',
      itemName: (meta[a.unitId] || {}).itemName || '',
      unit: (meta[a.unitId] || {}).unit || '',
      qty: a.qty
    }));
    // Số liệu xác nhận trong lần trừ này, không phải số dư hiện tại sau một đơn khác.
    if(committed?.committed&&out.length){
      const details=out.map(a=>Object.freeze({containerId:a.containerId,code:a.code,
        before:meta[a.containerId].before,taken:a.qty,after:finalUpdates[a.containerId]}));
      progressByRows.set(out,Object.freeze(details));
    }
    // Một lần dùng, chỉ trên đối tượng do chính allocator trả về. Không lưu token lên bill.
    if(match&&out.length&&committed?.committed&&check===liveFifo(itemId)){
      const rt=committed.snapshot?.val(),after=fifoView(rt);
      if(after&&Math.abs(check.view.total-after.total-used)<1e-8)
        fifoSteps.set(out[0],{itemId,txId:opKey,orderId:ref.id,amount:used,check,after,rtAt,order:fifoOrder(rt,check.order),
          parts:out.map(a=>[a.containerId,a.qty])});
    }
    if (opKey && out.length) out.opMarked = true;   // [v22 F3] có dấu chống lặp → lượt trùng cùng mã KHÔNG trừ thêm, nơi gọi không cần bù trùng
    return out;
  }

  // [BUG#2] Cảnh báo "bán ra nhưng không có tem/lô nào đang mở" — CHỈ báo khi nguyên liệu/BTP
  // này thật sự được khai là có theo dõi tem/lô (trackingMode 'unit'/'batch', hoặc là BTP —
  // BTP luôn bắt buộc qua prep_batches). Nguyên liệu trackingMode 'none' (cố ý không dán tem)
  // thì đây KHÔNG phải lỗi — bỏ qua, không tạo nhiễu. Dùng chung collection alerts_gieogieo +
  // idempotency key theo ngày (giống reportMissingRecipePOS) để 1 ngày chỉ có 1 dòng/1 món dù
  // bán lặp lại nhiều lượt, đếm dồn qua hitCount cho Quản lý biết mức độ.
  async function _ueMaybeWarnUntrackedConsumption(itemId, qty, coll) {
    let mode = 'none', name = '';
    if (coll === 'prep_batches_gieogieo') {
      const p = _ueSafeList(C.getPreps).find(x => x.id === itemId);
      mode = 'batch'; // BTP luôn cần qua lô — không có lô nào đang mở tức là hở dữ liệu thật
      name = p ? p.name : '';
    } else {
      // [v22 F3] Bộ nhớ đệm món chưa có (app vừa mở / môi trường thử) → đọc thẳng doc món thay vì im lặng bỏ cảnh báo.
      let it = _ueSafeList(C.getItems).find(x => x.id === itemId);
      if (!it) { try { const d = await C.fstore.collection('inventory_items_gieogieo').doc(itemId).get(); if (d.exists) it = d.data(); } catch (e) {} }
      mode = (it && it.trackingMode) || 'none';
      name = it ? it.name : '';
    }
    if (mode !== 'unit' && mode !== 'batch') return;
    try {
      const day = C.businessDate();
      const docId = ('untracked_unit_consumption_' + day + '_' + itemId).replace(/[^\w\-]/g, '_').slice(0, 180);
      await C.fstore.collection('alerts_gieogieo').doc(docId).set(_st({
        type: 'untracked_unit_consumption', severity: 'warning', status: 'new',
        businessDate: day, createdAt: new Date(C.now()).toISOString(),
        title: `"${name || itemId}" bán ra nhưng KHÔNG có tem/lô nào đang mở để trừ`,
        itemId, itemName: name, trackingMode: mode,
        note: coll === 'prep_batches_gieogieo' ? 'Không lô nào đang mở để trừ — khoản bán vào "âm chờ đối chiếu", đối chiếu ở cân BTP cuối ca' : 'Tồn theo mã KHÔNG bị trừ (khoản này ghi vào Sổ lệch tem) — kiểm tra có tem cần quét mở/quét dùng không',
        hitCount: C.FieldValue.increment(1)
      }), { merge: true });
    } catch (err) { console.warn('[UnitEngine] ghi cảnh báo untracked_unit_consumption lỗi', itemId, err); }
  }

  // [BUG "allocator nuốt lỗi RTDB" — FIX] Cảnh báo RIÊNG cho trường hợp bán được nhưng KHÔNG
  // phân bổ được vào tem/lô vì lỗi hạ tầng (mất mạng/timeout RTDB) — khác hẳn "chưa dán tem"
  // (_ueMaybeWarnUntrackedConsumption): ở đây tem/lô CÓ tồn tại, chỉ là hệ thống không đọc/ghi
  // RT được lúc đó. Báo đúng nguyên nhân để Quản lý biết cần đối soát lại bằng kiểm kê, không
  // đi tìm tem để dán.
  // [v22 F3] Tra danh sách cấu hình KHÔNG được ném: trước đây C.getItems() ném (biến bộ nhớ đệm chưa khai báo) nằm ngoài try → cảnh báo bị nuốt.
  function _ueSafeList(get) { try { const v = typeof get === 'function' ? get() : null; return Array.isArray(v) ? v : []; } catch (e) { return []; } }
  async function _ueWarnAllocateRtdbError(itemId, qty, coll, err) {
    const isPrep = coll === 'prep_batches_gieogieo';
    const name = isPrep
      ? (_ueSafeList(C.getPreps).find(x => x.id === itemId) || {}).name
      : (_ueSafeList(C.getItems).find(x => x.id === itemId) || {}).name;
    try {
      const day = C.businessDate();
      const docId = ('allocate_rtdb_error_' + day + '_' + itemId).replace(/[^\w\-]/g, '_').slice(0, 180);
      await C.fstore.collection('alerts_gieogieo').doc(docId).set(_st({
        type: 'allocate_rtdb_error', severity: 'danger', status: 'new',
        businessDate: day, createdAt: new Date(C.now()).toISOString(),
        title: `"${name || itemId}" bán ra nhưng LỖI ĐỒNG BỘ realtime — KHÔNG phải chưa dán tem`,
        itemId, itemName: name || '', errorMessage: String((err && err.message) || err || ''),
        note: 'currentStock đã bị trừ nhưng tem/lô không được cập nhật do lỗi kết nối lúc bán — không phải thiếu tem, cần đối soát lại số bằng kiểm kê',
        hitCount: C.FieldValue.increment(1)
      }), { merge: true });
    } catch (e) { console.warn('[UnitEngine] ghi cảnh báo allocate_rtdb_error lỗi', itemId, e); }
  }

  // [BUG#3 FIX] currentStock của 1 item = SUY RA từ tổng unit thật, không phải một số cộng/trừ
  // độc lập nữa (đó chính là "2 sổ không atomic" — gốc rễ đã audit). Công thức: tổng dung tích
  // các unit CÒN NGUYÊN SEAL (Firestore là nguồn thật cho phần này) + tổng unitBase các unit
  // ĐANG MỞ (RT là nguồn thật cho phần này, có thể âm). BTP không có trạng thái "sealed" (mẻ
  // nấu xong là mở luôn) nên bỏ qua phần sealed, chỉ tính RT.
  // CHỈ gọi hàm này ở những nơi ĐÃ CHẮC CHẮN vừa có một unit thật bị đụng vào (allocations
  // không rỗng, hoặc onOpen/finish vừa chạy xong) — gọi bừa cho item không có unit nào sẽ SUY
  // RA 0 và ghi đè sai currentStock của chính item đó.
  async function _ueRecomputeCurrentStock(itemId, coll, strict=false) {
    coll = coll || STOCK_CONTAINERS_COLL;
    const isPrep = coll === 'prep_batches_gieogieo';
    if(!isPrep)forgetFifo(itemId);
    const epoch=fifoEpoch;
    let clean=!isPrep&&C.fifoContinuity,seed=null;
    const itemColl = isPrep ? 'prep_items_gieogieo' : 'inventory_items_gieogieo';
    // [RACE FIX] Đọc RT và ghi currentStock là 2 hệ thống khác nhau (RTDB/Firestore), không thể
    // gộp thành 1 transaction thật sự — 2 lượt recompute chạy gần nhau có thể ghi ngược thứ tự
    // (lượt ĐỌC RT trước nhưng GHI Firestore sau lại đè số MỚI của lượt đọc sau nó). Mốc
    // `myStartedAt` = lúc BẮT ĐẦU đọc RT của chính lượt gọi này — ghi kèm lên chính doc, lượt
    // nào bắt đầu SAU (đọc RT mới hơn) luôn được ưu tiên; lượt bắt đầu trước mà chạy chậm hơn tự
    // biết mình đã lỗi thời (so trong transaction Firestore) và bỏ qua, không ghi đè.
    // [Sửa lỗi đồng hồ] Có giờ máy chủ mà chưa nhận được lệch giờ → chờ tối đa 3 giây; vẫn chưa có thì
    // lượt này ghi tồn KHÔNG đóng mốc và KHÔNG so mốc (giờ máy chưa tin được).
    const clockOk = await _ueClockReady();
    const myStartedAt = C.now();
    let sealedTotal = 0;
    // [RACE FIX #2] 3 lượt đọc (sealed Firestore → RT → open Firestore) không cùng snapshot.
    // Một container chuyển sealed→open ĐÚNG giữa lượt (1) và (2) bị đếm 2 lần: lượt (1) đã cộng
    // baseQty của nó vào sealedTotal lúc còn 'sealed', rồi lượt (2) đọc RT lại thấy nó đã 'open'
    // (mới ghi xong) nên cộng thêm unitBase vào openTotal — cùng một hàng hoá vật lý bị tính 2
    // lần, currentStock ghi dư đúng bằng dung tích container đó (lộ ra ở kỳ kiểm kê kế tiếp
    // thành "hao hụt" ma). Nhớ lại id+baseQty đã đếm ở (1); nếu id đó XUẤT HIỆN LẠI trong RT ở
    // (2) — tức đã kịp mở giữa 2 lượt đọc — trừ ngược phần đã cộng nhầm ở sealedTotal, giữ đúng
    // 1 lần theo số RT mới nhất (unitBase, có thể đã bị bán trừ ngay sau khi mở).
    const sealedById = {};
    let computed = null;   // [E3] trả về tồn vừa tính (Quản lý dùng — soLechCutover); POS không đọc
    try {
      if (!isPrep) {
        const sealedSnap = await C.fstore.collection(coll).where('itemId', '==', itemId).where('status', '==', 'sealed').get();
        if(sealedSnap.metadata?.fromCache||sealedSnap.metadata?.hasPendingWrites)clean=false;
        sealedSnap.forEach(d => {
          const bq = Number(d.data().baseQty) || 0;
          sealedById[d.id] = bq;
          sealedTotal += bq;
        });
      }
      const rtSnap = await _ueActiveUnitsRef(itemId).once('value');
      const rt = rtSnap.val() || {};
      let openTotal = 0;
      // RT đã chuyển nợ sang mã mới nhưng chưa đóng xong bản sao cũ: không cộng
      // mã nợ đó lần hai qua nhánh orphan Firestore.
      const carriedIds = new Set();
      Object.keys(rt).forEach(k => Object.keys((rt[k] && rt[k]._fifoCarry && rt[k]._fifoCarry.units) || {}).forEach(id => carriedIds.add(id)));
      const ubById = {}; // unitBase cuối cùng của từng lô/tem đang mở — BTP cần tách dương/âm
      Object.keys(rt).filter(k=>k!=='__prepLock').forEach(k => {
        if (sealedById[k] !== undefined) {clean=false;sealedTotal -= sealedById[k];}
        if (!rt[k]?.discardPending) { ubById[k] = Number(rt[k].unitBase) || 0; openTotal += ubById[k]; }
      });
      // [BUG "Firestore open nhưng RT fail → mất Unit khi recompute" — FIX] unitEngineOnOpen() có
      // thể fail SAU KHI Firestore đã chuyển status sealed→open (hoặc BTP đã 'active') — hàng vật
      // lý CÓ THẬT, Firestore biết, nhưng RT (nguồn thật cho phần "đang mở") lại không có node
      // cho unit đó. Trước đây recompute chỉ cộng sealed(Firestore) + open(RT) — unit này rơi
      // vào khoảng trống giữa 2 vế, biến mất khỏi currentStock dù đang tồn tại thật. Giờ quét
      // thêm các unit "đang mở" trên Firestore mà KHÔNG có mặt trong RT snapshot, cộng bù bằng
      // unitBase cuối cùng Firestore biết (bản sao, không tệ hơn hiện trạng trước khi có RT).
      const openStatus = isPrep ? 'active' : 'open';
      let orphanOpenTotal = 0;
      // [BUG "kiểm kê RT lỗi vẫn bị recompute sau ghi đè lại số cũ" — FIX] Trường hợp KHÁC với
      // "orphan" ở trên: unit VẪN CÓ mặt trong RT (không missing), nhưng chính RT đó đã được biết
      // là SAI (vd kiểm kê cuối ngày ghi Firestore đúng số đếm thật rồi, còn bước ghi RT lại lỗi
      // dù đã thử lại nhiều lần — xem _submitPrepCountImpl). Nếu không xử lý, `openTotal` ở trên đã
      // lỡ cộng nhầm số RT CŨ của đúng unit này, và KHÔNG có nhánh nào phát hiện ra để sửa — bất kỳ
      // recompute nào sau đó (kể cả do một nghiệp vụ hoàn toàn khác của cùng món) sẽ ghi đè
      // currentStock lùi về số sai. Firestore tự đánh dấu `_ueRtStale:true` lên đúng unit đó khi
      // biết RT đã lỗi; ở đây bù lại phần chênh lệch để dùng số Firestore (mới, đúng) thay cho số
      // RT (cũ, sai) đã cộng nhầm.
      try {
        const openSnap = await C.fstore.collection(coll).where(isPrep ? 'prepId' : 'itemId', '==', itemId).where('status', '==', openStatus).get();
        const openIds = new Set();
        if(openSnap.metadata?.fromCache||openSnap.metadata?.hasPendingWrites||
           openSnap.docs.length!==Object.keys(rt).length)clean=false;
        openSnap.forEach(d => {
          openIds.add(d.id);
          const data = d.data();
          if(data._ueRtStale||!rt[d.id]||Number(data.unitBase)!==rt[d.id].unitBase)clean=false;
          if (!rt[d.id]) {
            if (carriedIds.has(d.id)) return;
            orphanOpenTotal += Number(data.unitBase) || 0; ubById[d.id] = Number(data.unitBase) || 0; return;
          } // đã có trong RT — openTotal đã tính rồi, không cộng đôi
          if (data._ueRtStale) {
            orphanOpenTotal += (Number(data.unitBase) || 0) - (Number(rt[d.id].unitBase) || 0);
            ubById[d.id] = Number(data.unitBase) || 0;
          }
        });
        // Lượt báo hết đã ghi sổ + đóng mã nhưng mất mạng ở bước dọn RT. Khi suy
        // tồn lại cùng món, dọn tiếp bằng dấu đã giữ; KHÔNG thêm đọc ở luồng thường.
        if (!isPrep) for (const id of Object.keys(rt)) {
          const pending = rt[id] && rt[id]._finishPending;
          if (!pending || openIds.has(id)) continue;
          try {
            const done = await C.fstore.collection(coll).doc(id).get();
            const d = done.exists ? done.data() : null;
            if (!d || d.status !== 'finished' || d.finishedAt !== new Date(pending.at).toISOString()
                || d.finishedByEmployeeId !== pending.employeeId) continue;
            await _ueActiveUnitsRef(itemId, false).child(id).transaction(cur => {
              if (!cur || !cur._finishPending || cur._finishPending.id !== pending.id || cur._finishPending.at !== pending.at) return;
              if (pending.qty < 0) { delete cur._finishPending; return cur; }
              return null;
            });
          } catch (err) { console.warn('[UnitEngine] còn dấu báo hết chờ dọn', id, err); }
        }
      } catch (err) { clean=false;if(strict)throw err;console.warn('[UnitEngine] quét unit mở lệch RT lỗi (bỏ qua bù, dùng số RT thuần)', itemId, err); }
      openTotal += orphanOpenTotal;
      const view=clean&&clockOk?fifoView(rt):null;
      const itemRef = C.fstore.collection(itemColl).doc(itemId);
      await C.fstore.runTransaction(async t => {
        seed=null;
        const doc = await t.get(itemRef);
        let lastStart = (doc.exists && Number(doc.data()._ueLastRecomputeStart)) || 0;
        // [E6 — C1, mục 6.5] Có giờ máy chủ: mốc lớn hơn now()+10 phút là mốc "tương lai" do máy chạy
        // giờ nhanh để lại trước E6 → bỏ qua và ghi đè bằng mốc mới. Chưa có giờ máy chủ thì KHÔNG bỏ
        // qua (giờ các máy chưa thống nhất — bỏ qua sẽ phá chống ghi đè R3).
        if (C.serverClock && clockOk && lastStart > C.now() + FUTURE_STAMP_MS) lastStart = 0;
        // [E3 — R3] Quản lý: chỉ dùng mốc B9 khi có giờ máy chủ (E6). Chưa có thì như bản chép
        // recomputeTemStock cũ: luôn ghi, KHÔNG đụng mốc (máy lệch giờ sẽ so sai).
        const noStamp = (C.app === 'quanly' && !C.serverClock) || (C.serverClock && !clockOk);
        if (noStamp && !doc.exists) return;
        if (!noStamp && myStartedAt < lastStart) {
          // đã có lượt đọc RT MỚI HƠN ghi rồi — bỏ qua, không đè. [E6] Có giờ máy chủ: trả tồn MỚI
          // HƠN đó cho nơi gọi cần số (Quản lý) thay vì null (null = "không tính được" → báo lỗi oan).
          if (C.serverClock && doc.exists) computed = Number(doc.data().currentStock) || 0;
          return;
        }
        const stamp = noStamp ? {} : { _ueLastRecomputeStart: myStartedAt };
        // [TEM = SỰ THẬT] Nguyên liệu: tồn = CHỈ tổng các mã (sealed + đang mở). Khoản nào
        // không gắn được vào mã thì nằm ở Sổ lệch (STOCK_ANOMALY_COLL), không vào tồn.
        if (!isPrep) {
          computed = sealedTotal + openTotal;
          const updatedAt=new Date(C.now()).toISOString();
          t.update(itemRef,{currentStock:computed,updatedAt,...stamp});
          if(view&&doc.exists&&isTemTrackedNL(doc.data())&&Number.isFinite(computed))
            seed={at:myStartedAt,wall:Date.now(),steps:0,view,order:fifoOrder(rt),sealed:sealedTotal,stock:computed,
              updatedAt,stamp:stamp._ueLastRecomputeStart??doc.data()._ueLastRecomputeStart};

          return;
        }
        // [BTP — ÂM CHỜ ĐỐI CHIẾU] Tồn BTP = tổng phần DƯƠNG của các lô (hàng thật đang có).
        // Phần âm (bán vượt lô) + untrackedPendingDelta (bán/đổ khi chưa có lô nào) KHÔNG trừ
        // vào tồn mà gom thành pendingShortage — "đã bán nhưng chưa rõ lấy từ đâu", đối chiếu
        // ở cuối ca (prepShortageCollect → prepShortageAskIfNeeded).
        const vals = Object.values(ubById);
        const posTotal = vals.reduce((a, v) => a + Math.max(0, v), 0);
        const negTotal = vals.reduce((a, v) => a + Math.min(0, v), 0);
        // Chỉ lấy phần ÂM của delta: delta dương chỉ sinh ra khi hoàn một khoản bán không có lô
        // SAU khi cân cuối ca đã đóng khoản âm đó — không được dùng nó che khoản âm của ngày sau.
        const delta = Math.min(0, Number((doc.exists && doc.data().untrackedPendingDelta)) || 0);
        const pendingShortage = round2(Math.max(0, -(negTotal + delta)));
        t.update(itemRef, { currentStock: round2(posTotal), pendingShortage, updatedAt: new Date(C.now()).toISOString(), ...stamp });
        computed = round2(posTotal);
      });
      if(seed&&epoch===fifoEpoch){
        if(fifoChecks.size>=512)forgetFifo(fifoChecks.keys().next().value);
        fifoChecks.set(itemId,seed);
      }
    } catch (err) { if(strict)throw err;console.warn('[UnitEngine] suy currentStock từ tổng unit lỗi', itemId, err); }
    if (computed !== null) C.hooks.stockChanged(itemId, isPrep ? 'prep' : 'item');
    return computed;
  }

  // prep_batches_gieogieo vẫn giữ `qtyRemaining` song song để báo cáo/chi phí theo lô cũ
  // (đọc field này) không bị vỡ trong giai đoạn chuyển tiếp — luôn kẹp về >=0 (khác unitBase
  // có thể âm). `knownUnitBase` = giá trị RT vừa chốt trong CÙNG transaction gọi hàm này —
  // [BUG#4 FIX] dùng thẳng số đó thay vì đọc lại Firestore, vì bản ghi Firestore có thể chưa
  // kịp áp dụng increment() (không await) lúc hàm này chạy, gây đọc trúng số cũ (race). Không
  // truyền knownUnitBase (vd gọi từ chỗ khác) thì mới rơi về đọc lại Firestore như trước.
  async function _ueSyncQtyRemainingClamped(batchId, knownUnitBase) {
    try {
      let unitBase;
      if (typeof knownUnitBase === 'number' && isFinite(knownUnitBase)) {
        unitBase = knownUnitBase;
      } else {
        const doc = await C.fstore.collection('prep_batches_gieogieo').doc(batchId).get();
        if (!doc.exists) return;
        unitBase = Number(doc.data().unitBase) || 0;
      }
      await C.fstore.collection('prep_batches_gieogieo').doc(batchId).update({ qtyRemaining: Math.max(0, unitBase) });
    } catch (err) { console.warn('[UnitEngine] đồng bộ qtyRemaining BTP lỗi', batchId, err); }
  }

  // Thay cho fifoReverseAllocations — nhận thêm itemId (đã sẵn có ở mọi call site hiện tại)
  // vì RT lưu theo path riêng từng item, không suy ra được itemId chỉ từ containerId như bên
  // Firestore trước đây. `coll` = collection Firestore để đồng bộ (STOCK_CONTAINERS_COLL mặc
  // định, 'prep_batches_gieogieo' cho BTP).
  // [BUG "reverse nuốt lỗi" — FIX] Trước đây hàm này LUÔN return bình thường (không throw) kể
  // cả khi transaction RTDB lỗi, hoặc khi một allocation "không còn tem nào để hoàn vào" bị bỏ
  // qua — caller (vd _reverseIngredientConsumptionPOS) thấy await không throw thì coi
  // unitsTouched=true, sau đó suy currentStock từ tổng unit; nhưng phần bị bỏ qua đó KHÔNG nằm
  // trong bất kỳ unit nào, nên suy từ unit sẽ làm nó biến mất vĩnh viễn (recompute THAY THẾ
  // toàn bộ, không cộng dồn). Giờ trả về { appliedQty, totalQty } để caller biết CHÍNH XÁC đã
  // áp dụng được bao nhiêu — chỉ tin tưởng suy từ unit khi appliedQty === totalQty (100%).
  // NL đang khoá cân cho mẻ chế biến → KHÔNG hoàn kho được (bill phải được giữ, làm lại sau khi chốt mẻ). Mã riêng để các tầng trên không nuốt.
  function _uePrepLocked() {
    const e = new Error('NL đang chờ cân — chưa thể hoàn kho');
    e.code = 'PREP_LOCKED';
    return e;
  }
  async function unitEngineReverseAllocations(itemId, allocations, coll, idemKey, opts) {
    coll = coll || STOCK_CONTAINERS_COLL;
    const unmarkOp = opts && opts.unmarkOp ? String(opts.unmarkOp) : null;   // [v22 F3] gỡ dấu chống lặp của lượt trừ được hoàn — cùng transaction
    const totalQty = (allocations || []).reduce((s, a) => s + (Number(a.qty) || 0), 0);
    if (!itemId || !allocations || !allocations.length) return { appliedQty: 0, totalQty: 0 };
    const netByUnit = {};   // để đồng bộ Firestore đúng 1 lần/unit sau khi transaction RT xong
    const finalRevByUnit = {};   // [v14]
    const finalByUnit = {}; // [BUG#4] unitBase MỚI của từng unit sau transaction — dùng thẳng
                             // cho _ueSyncQtyRemainingClamped, không đọc lại Firestore (tránh race).
    let appliedQty = 0;
    let prepLocked = false;
    // [v11] Dấu hoàn BỀN ngoài vòng đời tem/lô: rev_marks_gieogieo/{itemId}/{khoá} = ms (giữ 90 ngày). Dấu trong node (`revOps`) vẫn là bảo vệ nguyên tử cùng transaction;
    // dấu bền cứu trường hợp node bị gỡ/đóng trước khi việc chạy lại. Đọc dấu bền lỗi → dựa vào dấu trong node.
    const durable = new Set(); let newlyApplied = [];
    if (idemKey) {
      try { const m = (await C.db.ref('rev_marks_gieogieo/' + itemId).once('value')).val() || {}; allocations.forEach((a, i) => { if (Object.prototype.hasOwnProperty.call(m, _ueMarkKey(idemKey, i))) durable.add(i); }); }
      catch (e) {
        // KHÔNG đọc được dấu = chưa biết đã hoàn hay chưa (dấu trong node có thể đã mất cùng node) → không hoàn; caller giữ việc/bill để thử lại.
        console.warn('[UnitEngine] không đọc được dấu hoàn bền — không hoàn (chưa rõ đã hoàn hay chưa)', itemId, e);
        return { appliedQty: 0, totalQty, ambiguous: true };
      }
    }
    try {
      await _ueActiveUnitsRef(itemId, coll === 'prep_batches_gieogieo').transaction(current => {
        newlyApplied = [];
        const map = current || {};
        prepLocked = !!(coll===STOCK_CONTAINERS_COLL && map.__prepLock);
        if(prepLocked)return;
        Object.keys(netByUnit).forEach(k => delete netByUnit[k]); // reset mỗi lượt retry
        Object.keys(finalByUnit).forEach(k => delete finalByUnit[k]);
        Object.keys(finalRevByUnit).forEach(k => delete finalRevByUnit[k]);
        appliedQty = 0;
        const atChg = C.now();
        let ai = -1;
        // [v9] idemKey: mỗi khoản hoàn mang dấu `idemKey#i` ghi NGAY trên node nhận (cùng transaction) — lượt hoàn thứ hai cùng khoá (lượt chậm / giành lại claim /
        // lượt phục hồi) thấy dấu thì coi là đã hoàn, KHÔNG cộng lại.
        const markOf = i => idemKey ? _ueMarkKey(idemKey, i) : null;
        const applyTo = (node, qty, key) => {
          node.unitBase = (Number(node.unitBase) || 0) + qty;
          if (coll === 'prep_batches_gieogieo') _ueChgPush(node, atChg, qty);
          if (key) _ueRevAdd(node, key, atChg);
        };
        for (const a of allocations) {
          ai++;
          const uid = a.containerId || a.unitId;
          const qty = Number(a.qty) || 0;
          if (!qty) continue;
          const key = markOf(ai);
          if (key && durable.has(ai)) { appliedQty += qty; continue; }
          if (key && Object.keys(map).some(k => k !== '__prepLock' && _ueRevHas(map[k], key))) { appliedQty += qty; continue; }
          if (map[uid] && !map[uid].discardPending) {
            applyTo(map[uid], qty, key);
            netByUnit[uid] = (netByUnit[uid] || 0) + qty;
            finalByUnit[uid] = map[uid].unitBase; finalRevByUnit[uid] = map[uid].rev;
            appliedQty += qty; if (key) newlyApplied.push(key);
            continue;
          }
          // Tem gốc không còn trong RT (đã báo hết/đóng) — hoàn vào tem đang mở CŨ NHẤT hiện
          // tại theo đúng thứ tự FIFO, không FIFO lại từ đầu, không suy luận lại (quyết định
          // của chủ quán khi bàn thiết kế).
          const stillOpen = Object.keys(map).filter(id=>id!=='__prepLock' && !map[id]?.discardPending)
            .sort((x, y) => (map[x].openedAt || 0) - (map[y].openedAt || 0));
          if (!stillOpen.length) {
            // KHÔNG cộng vào appliedQty — phần này không nằm trong unit nào cả, caller phải tự
            // cộng thẳng vào currentStock (xem ghi chú đầu hàm).
            console.warn('[UnitEngine] hoàn kho: item', itemId, 'không còn tem nào đang mở để hoàn vào, bỏ qua', a);
            continue;
          }
          const target = stillOpen[0];
          applyTo(map[target], qty, key);
          netByUnit[target] = (netByUnit[target] || 0) + qty;
          finalByUnit[target] = map[target].unitBase; finalRevByUnit[target] = map[target].rev;
          appliedQty += qty; if (key) newlyApplied.push(key);
        }
        // [v22 F3] Lượt trừ đã được hoàn → gỡ dấu, để lần chạy lại (nếu có) trừ thật thay vì «đã trừ rồi».
        if (unmarkOp) Object.keys(map).forEach(k => { const n = map[k]; if (k !== '__prepLock' && n && n.lastConsumeOps) { const all = _ueOpsList(n.lastConsumeOps), kept = all.filter(e => e && e.k !== unmarkOp); if (kept.length !== all.length) n.lastConsumeOps = kept.length ? kept : null; } });
        return Object.keys(map).length ? map : null;
      });
    } catch (err) {
      if(prepLocked)throw _uePrepLocked();
      console.warn('[UnitEngine] reverseAllocations lỗi RTDB', itemId, err);
      return { appliedQty: 0, totalQty }; // lỗi hẳn transaction — coi như KHÔNG có gì được áp dụng
    }
    if(prepLocked)throw _uePrepLocked();
    if (newlyApplied.length) {
      const nowMs = C.now(), keys = newlyApplied.slice();
      try {
        await _ueRetryAsync(() => C.db.ref('rev_marks_gieogieo/' + itemId).transaction(cur => {
          const m = {}; Object.keys(cur || {}).forEach(k => { if (nowMs - (Number(cur[k]) || 0) < REV_DURABLE_TTL_MS) m[k] = cur[k]; });
          keys.forEach(k => { m[k] = nowMs; }); return m;
        }));
      } catch (e) { console.warn('[UnitEngine] không ghi được dấu hoàn bền (còn dấu trong node)', itemId, e); }
    }
    Object.keys(netByUnit).forEach(uid => {
      if (coll === 'prep_batches_gieogieo') {
        _ueSyncPrepLot(itemId, uid, { unitBase: finalByUnit[uid], rev: finalRevByUnit[uid] })
          .catch(err => console.warn('[UnitEngine] đồng bộ lô BTP Firestore (hoàn kho) lỗi', uid, err));
        return;
      }
      C.fstore.collection(coll).doc(uid)
        .update({ unitBase: C.FieldValue.increment(netByUnit[uid]) })
        .catch(err => console.warn('[UnitEngine] đồng bộ unitBase Firestore (hoàn kho) lỗi', uid, err));
    });
    return { appliedQty, totalQty };
  }

  // [BUG "hoàn Unit trước, ghi ledger sau → retry hoàn đôi" — FIX] unitEngineReverseAllocations()
  // cộng thẳng vào RT NGAY khi gọi, không chờ bước ghi ledger reversal mà CALLER tự làm ngay sau
  // đó. Nếu bước ghi ledger đó thất bại THẬT SỰ (không phải mất ACK — Firestore chưa hề commit),
  // một lượt retry gọi lại từ đầu (vd claim 'failed' của bill_deletion_claims cho phép thử lại) sẽ
  // gọi unitEngineReverseAllocations() THÊM MỘT LẦN NỮA cho ĐÚNG allocations đó — RT được cộng 2
  // lần trong khi ledger reversal (lần này mới thành công) chỉ ghi đúng 1 dòng. Unit "hồi sinh"
  // nhiều hơn số thực đã bán ra, sai không có cách nào tự phát hiện.
  //
  // Giữ 1 bản ghi "claim" CỐ ĐỊNH theo (nguồn gốc nghiệp vụ + item) — vd orderId+itemId khi xoá
  // bill — để RT chỉ được cộng ĐÚNG MỘT LẦN cho mỗi claimId, bất kể phần ghi ledger phía sau có bị
  // gọi lại bao nhiêu lần. claimId PHẢI ổn định qua các lần retry (do caller tự ghép, thường là
  // referenceId + loại item + itemId/prepId).
  //
  // [BUG "claim get-rồi-set không atomic — vẫn race" — FIX] TRƯỚC ĐÂY: đọc claim bằng .get() rời,
  // rồi mới .set() SAU KHI đã credit RT — 2 lượt gọi gần nhau (double-tap, hoặc duyệt + retry chạy
  // gần như đồng thời) đều có thể đọc thấy "chưa có claim" TRƯỚC KHI lượt nào kịp .set(), nên cả 2
  // đều tự cho phép mình credit — RT bị cộng 2 lần dù claim cuối cùng chỉ lưu 1 bản ghi. Giờ bước
  // "giành quyền" (chuyển claim từ không-tồn-tại sang 'claiming') chạy trong 1 Firestore
  // transaction — 2 transaction cùng đọc "chưa tồn tại" thì Firestore CHỈ cho ĐÚNG MỘT cái commit,
  // cái còn lại tự động retry và lần này đọc trúng bản đã 'claiming'/'done' của đối thủ, không tự
  // cho mình credit nữa (đúng cơ chế compare-and-swap, không phải suy đoán).
  // [FIX #2] Ngưỡng takeover claim hoàn kho — claim 'claiming' quá cũ (app crash/bị OS kill
  // đúng giữa lúc giành claim và lúc ghi 'done') coi như của một lượt đã chết, cho lượt sau
  // giành lại thay vì kẹt vĩnh viễn ở ambiguous:true (xem 2 nhánh comment ngay dưới giải thích
  // vì sao trước đây cố ý KHÔNG takeover — hệ quả là mất hẳn, không có đường tự phục hồi).
  // Rộng rãi (2 phút) so với một lượt claim khoẻ mạnh (RTDB transaction + tối đa 3 lần retry
  // trong unitEngineReverseAllocations/_ueRetryAsync, tổng cộng dưới ~2 giây) — cửa sổ vẫn có
  // rủi ro double-credit nếu app A chỉ CHẬM bất thường (>2 phút) chứ chưa chết hẳn, nhưng đó là
  // tình huống cực hiếm hơn hẳn "kẹt vĩnh viễn, mất luôn" mà bản cũ chấp nhận.
  const REVERSAL_CLAIM_STALE_MS = 2 * 60 * 1000;

  // [Sửa lỗi 1] Lỗi "đang có lượt hoàn khác giữ tem" — nơi gọi giữ bill / báo đợi rồi làm lại.
  function _ueReversalBusy() {
    const e = new Error('đang có lượt hoàn kho khác cho bill này — đợi 2 phút rồi xoá lại');
    e.code = 'REVERSAL_BUSY';
    return e;
  }

  async function _ueClaimedReverseAllocations(claimId, itemId, allocations, coll, idemKey, opts) {
    const totalQty = (allocations || []).reduce((s, a) => s + (Number(a.qty) || 0), 0);
    if (!allocations || !allocations.length) return { appliedQty: 0, totalQty: 0 };
    const claimRef = C.fstore.collection('reversal_unit_claims_gieogieo').doc(claimId);
    let iAmClaimer = false, existingData = null, tookOver = false;
    try {
      await C.fstore.runTransaction(async t => {
        iAmClaimer = false; existingData = null; tookOver = false;      // [v10] callback có thể chạy lại sau xung đột — cờ của lần chạy trước không được sống sót
        const doc = await t.get(claimRef);
        if (doc.exists) {
          const data = doc.data();
          existingData = data;
          // Claim 'claiming' còn tươi → tôn trọng, không giành. [Sửa lỗi 1] Tuổi claim lấy từ
          // claimedAt (số), không có thì từ `at` (ISO); không rõ tuổi thì coi là quá hạn — nay lượt xoá
          // bill DỪNG khi gặp claim đang giữ (xem _ueReversalBusy), không giành thì kẹt bill vĩnh viễn.
          const age = typeof data.claimedAt === 'number' ? C.now() - data.claimedAt
            : (Number.isFinite(Date.parse(data.at)) ? C.now() - Date.parse(data.at) : Infinity);
          if (data.status === 'claiming' && age < REVERSAL_CLAIM_STALE_MS) return;
          // Còn lại: status !=='claiming' lạ (không phải 'done') hoặc 'claiming' đã quá cũ —
          // coi là của một lượt đã chết, giành lại.
          if (data.status === 'done') return; // đã xong hẳn — không có gì để giành
          tookOver = true;
        }
        iAmClaimer = true;
        t.set(claimRef, _st({ status: 'claiming', itemId, claimedAt: C.now(), at: new Date(C.now()).toISOString() }), { merge: true });
      });
    } catch (err) {
      // [BUG "acquisition-transaction lỗi vẫn fallback như 'chưa hoàn'" — FIX] TRƯỚC ĐÂY trả thẳng
      // {appliedQty:0} khi bản thân bước giành claim lỗi (mất mạng giữa chừng) — coi như "chắc chắn
      // chưa hoàn" y hệt lỗi đã vá ở nhánh 'claiming' bên dưới: người khác có thể ĐÃ giành xong và
      // ĐÃ hoàn RT thật, chỉ là lượt đọc/giao dịch này của mình lỗi trước khi biết kết quả. Trả
      // ambiguous:true để caller KHÔNG cộng thêm untrackedPendingDelta (tránh hoàn đúp), chỉ recompute.
      console.warn('[UnitEngine] giành claim hoàn Unit lỗi — KHÔNG hoàn để tránh hoàn đúp', claimId, err);
      return { appliedQty: 0, totalQty, ambiguous: true };
    }
    if (!iAmClaimer) {
      // Lượt khác đã/đang xử lý claimId này. Đã xong (status:'done', có appliedQty) thì dùng đúng
      // kết quả đó.
      if (existingData && existingData.status === 'done') {
        // 'done' thiếu appliedQty (dữ liệu cũ): lượt kia đã xong → coi như hoàn đủ, không coi là "chưa rõ".
        if (typeof existingData.appliedQty !== 'number') return { appliedQty: totalQty, totalQty };
        return { appliedQty: Number(existingData.appliedQty) || 0, totalQty: Number(existingData.totalQty) || totalQty };
      }
      // [BUG "fallback claiming biến 1 lần credit thành 2 lần tồn" — FIX] status vẫn 'claiming'
      // (chưa có 'done') — KHÔNG THỂ biết chắc RT đã được hoàn hay chưa: người thắng claim có thể
      // đã hoàn RT xong nhưng chết đúng lúc ghi 'done', hoặc chưa kịp hoàn gì cả. TRƯỚC ĐÂY trả
      // thẳng {appliedQty:0} khiến caller coi là "chắc chắn chưa hoàn" rồi cộng thêm vào
      // untrackedPendingDelta — nếu RT THẬT SỰ đã được hoàn ở lượt kia thì thành hoàn đúp (RT +
      // untrackedPendingDelta cùng cộng 1 khoản). Giờ trả `ambiguous:true` để caller KHÔNG cộng gì
      // thêm (an toàn hơn: lỡ mất đúng lượng hoàn đó còn dễ phát hiện/sửa qua kiểm kê hơn là cộng
      // đúp âm thầm), chỉ trigger recompute để tự phản ánh đúng RT hiện có.
      return { appliedQty: 0, totalQty, ambiguous: true };
    }
    // [FIX #2] Ghi cảnh báo durable khi TAKEOVER một claim cũ — đây là dấu hiệu có lượt trước
    // đã chết giữa chừng (crash/mất mạng/OS kill app). Không chặn luồng hoàn kho, chỉ để Quản lý
    // biết mà đối soát nếu ngờ có double-credit (rủi ro rất nhỏ, xem chú thích REVERSAL_CLAIM_STALE_MS).
    if (tookOver) {
      C.fstore.collection('alerts_gieogieo').add(_st({
        type: 'reversal_claim_takeover', severity: 'warning', status: 'new',
        claimId, itemId, businessDate: C.businessDate(), createdAt: new Date(C.now()).toISOString(),
        title: `Claim hoàn kho "${claimId}" kẹt quá ${Math.round(REVERSAL_CLAIM_STALE_MS / 60000)} phút — đã giành lại để hoàn tiếp`,
        previousClaimedAt: (existingData && existingData.claimedAt) || null,
        note: 'Lượt trước có thể đã crash/mất mạng giữa lúc hoàn kho. Lượt này đã giành lại claim và tiếp tục hoàn — nếu nghi ngờ RT bị cộng đúp (rất hiếm), đối soát bằng kiểm kê.'
      })).catch(() => {});
    }
    let r;
    if (idemKey === undefined) idemKey = claimId;                                  // [v10] đường hoàn bill cũng có dấu chống ghi lặp ngay tại RT
    try { r = await unitEngineReverseAllocations(itemId, allocations, coll, idemKey, opts); }
    catch (err) {
      // NL đang khoá cân: chưa hoàn gì cả → NHẢ claim để lần xoá bill sau (khi hết khoá) hoàn được ngay, không chờ claim quá hạn.
      if (err && err.code === 'PREP_LOCKED') await claimRef.delete().catch(e2 => console.warn('[UnitEngine] không nhả được claim hoàn kho', claimId, e2));
      throw err;
    }
    if (r && r.ambiguous) {                                           // chưa rõ đã hoàn hay chưa → nhả claim để lượt sau thử lại, không ghi 'done'
      await claimRef.delete().catch(e2 => console.warn('[UnitEngine] không nhả được claim', claimId, e2));
      return r;
    }
    // [BUG cùng trên — FIX] Thử lại vài lần trước khi chấp nhận ghi 'done' lỗi — thu hẹp tối đa cửa
    // sổ "RT đã hoàn thật nhưng claim vẫn kẹt ở claiming" (không thể triệt tiêu hoàn toàn vì RTDB
    // và Firestore không thể chung 1 transaction, nhưng retry giảm mạnh khả năng gặp phải).
    await _ueRetryAsync(() => claimRef.set(_st({ status: 'done', appliedQty: r.appliedQty, totalQty: r.totalQty, itemId, at: new Date(C.now()).toISOString() }), { merge: true }))
      .catch(err => console.warn('[UnitEngine] ghi claim hoàn Unit lỗi (không ảnh hưởng RT đã hoàn)', claimId, err));
    return r;
  }

  // Gọi SAU KHI submitOpenContainer đã ghi Firestore status:'open' thành công (hoặc SAU KHI
  // một mẻ BTP vừa hoàn thành — coi như "mở" luôn). Hấp thụ toàn bộ nợ (unitBase<0) của các
  // unit ĐANG MỞ KHÁC của cùng item trong RT, đóng (finish) chúng lại bên Firestore, unit mới
  // gánh phần nợ còn dư (có thể vẫn âm nếu nợ > dung tích unit mới) — đúng ví dụ mục 8 spec,
  // mở rộng cho trường hợp có nhiều unit cùng gánh nợ song song. `coll` = collection Firestore
  // (STOCK_CONTAINERS_COLL mặc định cho nguyên liệu, 'prep_batches_gieogieo' cho BTP).
  // Hoàn tất phần Firestore của một lần chuyển nợ đã được RT xác nhận.
  // Danh sách nguồn nằm trong RT cùng lượng nợ, nên mất ACK/đóng app không mất dấu.
  async function _ueSettleFifoCarry(itemId, containerId, carry, coll) {
    if (!carry || !carry.units || !Object.keys(carry.units).length) return;
    const ids = Object.keys(carry.units);
    await C.fstore.runTransaction(async t => {
      const docs = await Promise.all(ids.map(id => t.get(C.fstore.collection(coll).doc(id))));
      docs.forEach((doc, i) => {
        if (!doc.exists) return;
        const meta = carry.units[ids[i]], data = doc.data();
        const finish = meta.finish;
        const fields = data.status === 'finished' ? { unitBase: 0 }
          : finish && finish.qty < 0 ? {
              status: 'finished', unitBase: 0, finishedAt: new Date(finish.at).toISOString(),
              finishedBy: finish.by, finishedByEmployeeId: finish.employeeId,
              finishReason: finish.reason, finishScanned: finish.scanned, wasteBase: 0,
              wasteBasis: finish.prepBatchId ? 'prep_reconcile_pending' : 'unit_engine_debt',
              ...(finish.prepBatchId ? { prepReconPendingBatchId: finish.prepBatchId, prepReconFinishBookBase: finish.qty } : {}),
              needsReview: false, needsReviewReasons: []
            }
          : meta.finishedDebt ? { unitBase: 0 }
          : { status: 'finished', finishedAt: new Date(meta.at).toISOString(), finishedBy: 'unit_engine_carry_forward',
              finishReason: 'fifo_debt_absorbed', wasteBase: 0, wasteBasis: 'unit_engine_carried', needsReview: false };
        t.update(C.fstore.collection(coll).doc(ids[i]), fields);
      });
    });
    await _ueActiveUnitsRef(itemId, false).child(containerId).transaction(cur => {
      if (!cur || !cur._fifoCarry || cur._fifoCarry.id !== carry.id) return;
      cur._fifoCarry = null; // explicit null: không bị _ueCarryMeta dựng lại marker vừa xoá
      return cur;
    });
  }
  // [v22 F2 — B16] Mở tem gánh khoản «bán khi chưa có tem mở» của món. Đọc TRƯỚC transaction RT (mở tem không nằm trên đường bán):
  // doc món (loại theo dõi, mốc lần mở tem trước) + dòng Sổ lệch đang mở của món (một truy vấn có giới hạn, chỉ mục đơn trường).
  // Chỉ NL có tem theo lượng (không «cái rời», không BTP); chỉ dòng 'no_open_tem' do v22 ghi (dữ liệu cũ không tự sửa — chủ dự án chốt),
  // chưa từng được một lần mở tem nào xét (`absorbedBy` / `absorbSkippedBy` — dòng đó thuộc tem đã mở trước) và trong ANOM_ABSORB_DAYS ngày.
  // Lỗi đọc → không gánh (null). KHÔNG ghi gì lên doc món (danh mục đồng bộ giữa các quán).
  const ANOM_ABSORB_DAYS = 3;
  async function _ueAnomCandidates(itemId) {
    try {
      const [it, sn] = await Promise.all([
        C.fstore.collection('inventory_items_gieogieo').doc(itemId).get(),
        C.fstore.collection(STOCK_ANOMALY_COLL).where('itemId', '==', itemId).where('status', '==', 'open').limit(50).get()
      ]);
      if (!it.exists) return [];
      const item = it.data(), nowMs = C.now();
      if (!isTemTrackedNL(item) || isAtomicUnitItem(item)) return [];
      const lo = nowMs - ANOM_ABSORB_DAYS * 86400000;
      return sn.docs.map(d => Object.assign({ id: d.id }, d.data()))
        .filter(a => a.kind === 'no_open_tem' && a.ue === 22 && !a.absorbedBy && !a.absorbSkippedBy && a.itemId === itemId && Number(a.qty) < 0
          && Date.parse(a.createdAt) > lo && Date.parse(a.createdAt) <= nowMs)
        .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || String(a.id).localeCompare(String(b.id)));
    } catch (err) { console.warn('[UnitEngine] mở tem: không đọc được Sổ lệch để gánh (bỏ qua)', itemId, err); return null; }
  }
  // Pha 2 của gánh Sổ lệch (sau khi RT đã trừ + giữ dấu `_anomCarry` cùng transaction): đóng dòng Sổ lệch + nối vết dòng sổ gốc
  // (một transaction Firestore đọc-rồi-ghi), rồi gỡ dấu RT. Dòng đã bị tem khác gánh / quản lý đóng giữa chừng → trả phần đó lại tem
  // (cùng transaction gỡ dấu — chạy lại không trả hai lần). Chạy lại bao nhiêu lần cũng cho cùng kết quả.
  async function _ueSettleAnomCarry(itemId, containerId, carry, c) {
    const ids = Object.keys((carry && carry.anomalies) || {});
    const atIso = new Date(Number(carry && carry.at) || C.now()).toISOString();
    let lost = 0;
    if (ids.length) await C.fstore.runTransaction(async t => {
      lost = 0;
      const aRefs = ids.map(id => C.fstore.collection(STOCK_ANOMALY_COLL).doc(id));
      const lRefs = ids.map(id => id.startsWith('tx_') ? C.fstore.collection('stock_transactions_gieogieo').doc(id.slice(3)) : null);
      const aDocs = await Promise.all(aRefs.map(r => t.get(r)));
      const lDocs = await Promise.all(lRefs.map(r => (r ? t.get(r) : Promise.resolve(null))));
      aDocs.forEach((d, i) => {
        const q = Number(carry.anomalies[ids[i]]) || 0, a = d.exists ? d.data() : null;
        if (a && a.absorbedBy === containerId) return;                                         // đã chốt ở lượt trước
        if (!a || a.status !== 'open' || a.absorbedBy || a.itemId !== itemId) { lost += q; return; }
        const absorbed = round2((Number(a.absorbedQty) || 0) + q), full = absorbed >= Math.abs(Number(a.qty) || 0) - 0.005;
        t.update(aRefs[i], Object.assign({ absorbedQty: absorbed, absorbedBy: containerId, absorbedAt: atIso },
          full ? { status: 'absorbed', resolvedAt: atIso, resolvedBy: 'unit_engine', resolution: 'absorbed_on_open' } : {}));
        if (lDocs[i] && lDocs[i].exists && lDocs[i].data().itemId === itemId)
          t.update(lRefs[i], { absorbedIntoContainerId: containerId, absorbedAt: atIso,
            absorbedAllocations: [{ containerId, code: c.code || '', itemName: c.itemName || '', unit: c.unit || '', qty: round2(q) }] });
      });
    });
    await _ueActiveUnitsRef(itemId, false).child(containerId).transaction(cur => {
      if (!cur || !cur._anomCarry || cur._anomCarry.id !== carry.id) return;
      if (lost > 0.005) cur.unitBase = round2((Number(cur.unitBase) || 0) + lost);
      cur._anomCarry = null; // explicit null: không bị _ueCarryMeta dựng lại dấu vừa gỡ
      return cur;
    });
    return { lost: round2(lost) };
  }
  async function unitEngineOnOpen(containerId, c, coll) {
    coll = coll || STOCK_CONTAINERS_COLL;
    const itemId = c.itemId;
    const capacity = Number(c.baseQty) || 0;
    let newUnitBase = capacity;
    let pendingCarry = null;
    // [v22 F2] Ứng viên gánh (dòng Sổ lệch «bán khi chưa có tem mở» của món, chưa lần mở tem nào xét).
    const isNL = coll === STOCK_CONTAINERS_COLL;
    const anomCands = isNL ? await _ueAnomCandidates(itemId) : [];
    let pendingAnom = null;
    try {
      await _ueRetryAsync(() => _ueActiveUnitsRef(itemId).transaction(current => {
        const map = current || {};
        // [RACE FIX — idempotent] containerId ĐÃ có sẵn trong RT nghĩa là unit này đã được mở
        // (bởi chính lượt gọi này retry lại, hoặc — nghiêm trọng hơn — một máy khác đã thắng
        // race mở cùng mã này trước). TUYỆT ĐỐI không ghi đè unitBase về lại capacity ở đây:
        // số hiện có có thể đã bị trừ bởi các lượt bán xen giữa, ghi đè sẽ "hồi sinh" hàng đã
        // bán mất. Coi như no-op, giữ nguyên state, không hấp thụ nợ lần 2.
        if (map[containerId]) {
          newUnitBase = Number(map[containerId].unitBase) || 0;
          pendingCarry = map[containerId]._fifoCarry || null;
          pendingAnom = map[containerId]._anomCarry || null;
          return current;
        }
        pendingAnom = null;
        // [BTP — ÂM CHỜ ĐỐI CHIẾU] Lô BTP mới = đúng số cân sau khi nấu (số thật lúc đó), KHÔNG
        // gánh khoản âm của lô cũ. Khoản âm để nguyên trên lô cũ, đối chiếu ở bước cân BTP cuối
        // ca (xem prepShortageAskIfNeeded). Nguyên liệu có tem vẫn hấp thụ nợ FIFO như cũ.
        const debtIds = coll === 'prep_batches_gieogieo' ? []
          : Object.keys(map).filter(k => k !== '__prepLock' && Number(map[k].unitBase) < 0);
        const totalDebt = debtIds.reduce((s, k) => s + Math.abs(Number(map[k].unitBase) || 0), 0);
        const carryUnits = {}, carryAt = debtIds.length ? C.now() : 0;
        debtIds.forEach(k => {
          Object.assign(carryUnits, (map[k]._fifoCarry && map[k]._fifoCarry.units) || {});
          carryUnits[k] = { finishedDebt: !!map[k].finishedDebt, at: carryAt,
            ...(map[k]._finishPending ? { finish: map[k]._finishPending } : {}) };
          delete map[k]; // nợ đã được gánh hết, gỡ khỏi RT — Firestore đóng nốt bên dưới
        });
        // [v22 F2] Gánh Sổ lệch «bán khi chưa có tem mở»: chỉ khi KHÔNG còn tem nào khác của món đang mở (có tem mở thì khoản bán đã
        // vào tem đó, dòng Sổ lệch không thuộc tem này); tổng gánh ≤ dung tích còn lại sau nợ FIFO.
        const anomTake = {}; let anomQty = 0;
        if (anomCands && anomCands.length && !Object.keys(map).some(k => k !== '__prepLock' && k !== containerId && map[k] && !map[k].discardPending)) {
          let room = Math.max(0, capacity - totalDebt);
          for (const a of anomCands) {
            if (room <= 0.005) break;
            const q = round2(Math.min(room, Math.abs(Number(a.qty) || 0) - (Number(a.absorbedQty) || 0)));
            if (q <= 0.005) continue;
            anomTake[a.id] = q; anomQty = round2(anomQty + q); room -= q;
          }
        }
        newUnitBase = round2(capacity - totalDebt - anomQty);
        map[containerId] = {
          code: c.code || '', itemName: c.itemName || '', unit: c.unit || '',
          unitBase: newUnitBase, capacity, openedAt: C.now(), ...(c.han !== undefined ? { han: c.han } : {})
        };
        pendingCarry = debtIds.length ? { id: 'carry_' + containerId + '_' + carryAt, units: carryUnits } : null;
        if (pendingCarry) map[containerId]._fifoCarry = pendingCarry;
        pendingAnom = anomQty > 0 ? { id: 'anom_' + containerId + '_' + C.now(), anomalies: anomTake, qty: anomQty, at: C.now() } : null;
        if (pendingAnom) map[containerId]._anomCarry = pendingAnom;
        return map;
      }));
    } catch (err) {
      // Thử lại 3 lần vẫn lỗi — Firestore đã 'open'/'active' nhưng RT không biết unit này, hệ
      // thống sẽ "mù" với nó ở lượt trừ kho kế tiếp. Báo NGAY cho nhân viên biết để xử lý tay
      // (báo Quản lý ghi nhận thủ công), không để lỗi trôi âm thầm trong console.
      console.error('[UnitEngine] onOpen lỗi RTDB sau 3 lần thử', itemId, err);
      C.hooks.report('⚠️ Mở ' + (c.code || 'tem này') + ' xong nhưng lỗi đồng bộ — hàng vẫn dùng được', 'Mở mã: lỗi đồng bộ tồn', { ref: c.code || '', itemName: c.itemName || '' });
      return;
    }
    if (pendingCarry) await _ueRetryAsync(() => _ueSettleFifoCarry(itemId, containerId, pendingCarry, coll))
      .catch(err => C.hooks.report('⚠️ Mở mã đã xong, còn đồng bộ nợ FIFO — tồn dùng số RT', 'Mở mã: còn dấu chuyển nợ', { ref: c.code || '', itemId }));
    // [v22 F2] Pha 2 gánh Sổ lệch. Lỗi: dấu ở lại RT, lần báo hết mã này chạy nốt trước khi chốt (không thêm chữ nào cho nhân viên).
    if (pendingAnom) {
      const r = await _ueRetryAsync(() => _ueSettleAnomCarry(itemId, containerId, pendingAnom, c))
        .catch(err => { console.warn('[UnitEngine] mở tem: chưa đóng xong Sổ lệch đã gánh (dấu còn trên RT, báo hết sẽ chạy nốt)', containerId, err); return null; });
      if (r && r.lost) newUnitBase = round2(newUnitBase + r.lost);
    }
    // Dòng ứng viên mà lần mở này KHÔNG gánh (đang có tem khác mở / vượt dung tích) thuộc tem mở trước hoặc tem này → đánh dấu đã xét,
    // tem mở SAU không gánh lại (một dòng chỉ một lần mở tem xét). Chỉ ghi khi có dòng như vậy (hiếm).
    const skipped = (anomCands || []).filter(a => !(pendingAnom && pendingAnom.anomalies && pendingAnom.anomalies[a.id]));
    if (skipped.length) {
      const atIso = new Date(C.now()).toISOString();
      await Promise.all(skipped.map(a => C.fstore.collection(STOCK_ANOMALY_COLL).doc(a.id).update({ absorbSkippedBy: containerId, absorbSkippedAt: atIso })
        .catch(err => console.warn('[UnitEngine] đánh dấu Sổ lệch đã xét lúc mở tem lỗi', a.id, err))));
    }
    const newFields = coll === 'prep_batches_gieogieo' ? { unitBase: newUnitBase, qtyRemaining: Math.max(0, newUnitBase) } : { unitBase: newUnitBase };
    await C.fstore.collection(coll).doc(containerId)
      .update(newFields).catch(err => console.warn('[UnitEngine] đồng bộ unitBase unit mới lỗi', containerId, err));
  }

  // Gọi TRƯỚC KHI submitFinishContainer ghi Firestore status:'finished'. Gỡ tem khỏi RT (đọc
  // lại số dư mới nhất ngay lúc gỡ — tránh lệch nếu vừa có lượt bán khác ghi thêm giữa lúc mở
  // form và lúc bấm xác nhận), rồi tự tính waste trực tiếp từ unitBase — không cần tái dựng
  // qua tồn sổ/tồn lịch sử/chai nguyên như bản cũ (đó là cơ chế bù cho việc "2 sổ không đồng
  // bộ", Unit Engine không còn 2 sổ nữa nên không cần bù).
  async function unitEngineFinishOpenUnit(id, c, staffEmp, lyDo, daQuet, ref, prepBatchId, silent) {
    const itemId = c.itemId;
    const beforeDoc = await ref.get(); // không dùng form cũ để quyết định một mã đã báo hết
    if (!beforeDoc.exists) throw new Error('Không tìm thấy mã nguyên liệu');
    const finishedBefore = beforeDoc.data().status === 'finished';
    let op = null;
    // Lưu số RT thật CÙNG transaction bắt đầu báo hết. Số dương chờ hoàn tất bị loại
    // khỏi FIFO qua discardPending; số âm vẫn giữ nợ và được tiếp tục hấp thụ như cũ.
    // [v22 F2] Mã còn dấu gánh Sổ lệch chưa chốt (mất mạng lúc mở) → chạy nốt TRƯỚC khi lấy số báo hết (như dấu chuyển nợ).
    for (let attempt = 0; attempt < 3; attempt++) {
      let carry = null, anomCarry = null;
      let invalid = '';
      try {
        await _ueActiveUnitsRef(itemId, false).child(id).transaction(current => {
          op = null;
          carry = null; anomCarry = null; invalid = '';
          if (current && current._fifoCarry) { carry = current._fifoCarry; return; }
          if (current && current._anomCarry && !current._finishPending) { anomCarry = current._anomCarry; return; }
          if (current && current._finishPending) { op = current._finishPending; return current; }
          if (finishedBefore) return current;
          if (!current || !Number.isFinite(Number(current.unitBase))) {
            invalid = 'Mã chưa chốt nhưng không còn số RT — cần đối soát, không dùng số cũ của form'; return;
          }
          if (current.discardPending) { invalid = 'Mã đang chờ xử lý huỷ, chưa thể báo hết'; return; }
          op = {
            id: 'finish_' + id, qty: Number(current.unitBase), at: C.now(),
            by: staffEmp.fullName || '', employeeId: staffEmp.id || '', reason: lyDo || '',
            scanned: !!daQuet, prepBatchId: prepBatchId || '', businessDate: C.businessDate()
          };
          current._finishPending = op;
          if (op.qty < 0) current.finishedDebt = true;
          else current.discardPending = true;
          return current;
        });
        if (invalid) throw new Error(invalid);
      } catch (err) {
        throw new Error('Chưa xác nhận xong báo hết — bấm lại để tiếp tục an toàn: ' + (err.message || err));
      }
      if (anomCarry) {
        try { await _ueRetryAsync(() => _ueSettleAnomCarry(itemId, id, anomCarry, Object.assign({}, beforeDoc.data(), c))); }
        catch (err) { throw new Error('Chưa đối trừ xong Sổ lệch của mã — bấm lại để tiếp tục an toàn: ' + (err.message || err)); }
        if (attempt === 2) throw new Error('Chưa đối trừ xong Sổ lệch của mã, thử lại');
        continue;
      }
      if (!carry) break;
      await _ueRetryAsync(() => _ueSettleFifoCarry(itemId, id, carry, STOCK_CONTAINERS_COLL));
      if (attempt === 2) throw new Error('Chưa đồng bộ xong nợ FIFO, thử lại');
    }
    if (!op) { // mã đã chốt ở lượt trước (kể cả dữ liệu v18): không ghi thêm WASTE
      await _ueRecomputeCurrentStock(itemId, STOCK_CONTAINERS_COLL);
      if (!silent) { C.hooks.notify('✅ Mã đã được báo hết trước đó'); C.hooks.closeScanSheet(); C.hooks.openUnitsChanged(); }
      return;
    }
    const finalUnitBase = op.qty, waste = Math.max(0, finalUnitBase), isDebt = finalUnitBase < 0;
    // Ghi sổ TRƯỚC khi đóng mã. Lỗi để lại marker RT và Firestore vẫn open, nhân viên
    // bấm lại tiếp tục đúng lượng đó. Mất ACK của WASTE cũng không ghi đôi vì txId cố định.
    if (!op.prepBatchId && waste > 0) {
      try {
        await applyStockTransactionPOS({
          itemId, type: 'WASTE', qty: -waste, txId: op.id + '_WASTE', referenceId: id,
          businessDate: op.businessDate || C.businessDate(),
          note: `Báo hết ${c.code || ''} — còn thừa ${fmtPrepQty(waste)} ${c.unit || ''}`
            + (op.scanned ? ' (đã quét mã)' : ' (chọn tay)'),
          staff: op.by, staffEmployeeId: op.employeeId, deriveFromUnits: true
        });
      } catch (err) {
        throw new Error('Chưa ghi xong hao hụt — bấm lại, số báo hết đã được giữ: ' + (err.message || err));
      }
    }
    try {
      await _ueRetryAsync(() => ref.update({
        status: 'finished', finishedAt: new Date(op.at).toISOString(), finishedBy: op.by,
        finishedByEmployeeId: op.employeeId, finishReason: op.reason, finishScanned: op.scanned,
        unitBase: finalUnitBase, wasteBase: op.prepBatchId ? 0 : waste,
        wasteBasis: op.prepBatchId ? 'prep_reconcile_pending' : (isDebt ? 'unit_engine_debt' : 'unit_engine'),
        ...(op.prepBatchId ? { prepReconPendingBatchId: op.prepBatchId, prepReconFinishBookBase: finalUnitBase } : {}),
        needsReview: false, needsReviewReasons: []
      }));
    } catch (err) {
      throw new Error('Số báo hết đã giữ nhưng chưa lưu xong mã — bấm lại, không ghi đôi');
    }
    try {
      await _ueRetryAsync(() => _ueActiveUnitsRef(itemId, false).child(id).transaction(cur => {
        if (!cur || !cur._finishPending || cur._finishPending.id !== op.id) return;
        if (isDebt) { delete cur._finishPending; cur.finishedDebt = true; return cur; }
        return null;
      }));
    } catch (err) {
      throw new Error('Đã ghi báo hết nhưng chưa dọn xong trạng thái — bấm lại (không ghi đôi)');
    }
    if (op.prepBatchId) {
      if (!silent) C.hooks.notify('✅ Đã báo hết ' + (c.code || '') + ' — mã này sẽ được đối chiếu trong mẻ đang nấu');
    } else if (isDebt) {
      const missing = missingUnitsWarning(finalUnitBase, Number(c.baseQty) || 0);
      C.hooks.notify('⚠️ ' + (c.code || '') + ' đã hết trước khi báo — có thể còn '
        + (missing || 1) + ' chai/gói khác chưa được quét mở');
    } else if (!(waste > 0)) C.hooks.notify('✅ Đã chốt ' + (c.code || ''));
    await _ueRecomputeCurrentStock(itemId, STOCK_CONTAINERS_COLL).catch(() => {});
    C.hooks.fifoChanged().catch(() => {});
    if (!silent) { C.hooks.closeScanSheet(); C.hooks.openUnitsChanged(); }
  }

  // Bảng 32 ký tự, đã bỏ I, L, O, U — bốn ký tự hay bị đọc nhầm thành 1, 1, 0, V khi nhìn tem in
  // nhiệt hoặc khi đọc cho nhau qua điện thoại.
  const MA_BANG_CHU = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

  // 8 ký tự = 32^8 ≈ 1,1 nghìn tỷ khả năng.
  // - Đoán: với khoảng 2.000 mã đang sống, xác suất bịa trúng một mã thật là 1 phần 550 triệu.
  // - Gõ sai: sai 1 ký tự sinh ra 248 chuỗi lân cận, xác suất một trong số đó là mã thật khoảng
  //   1 phần 2 triệu — nên gõ sai gần như luôn ra "không tìm thấy" chứ không ra NHẦM CHAI KHÁC.
  //   Vì vậy không cần thêm ký tự kiểm tra, chỉ tổ làm tem dài thêm.
  // getRandomValues cho byte 0–255, & 31 lấy 5 bit thấp: mỗi ký tự trúng đúng 8 giá trị byte nên
  // phân bố đều tuyệt đối (dùng % 32 trên số thập phân thì lệch).
  function sinhMaNgauNhien() {
    const a = new Uint8Array(8);
    C.randomBytes(a);
    let s = '';
    for (let i = 0; i < 8; i++) s += MA_BANG_CHU[a[i] & 31];
    return s;
  }

  // Ngẫu nhiên đã đủ để không trùng, nhưng vẫn đọc lại một lượt cho chắc: rẻ (1 lượt đọc, nhập
  // hàng thì thưa) và biến "gần như chắc chắn không trùng" thành "đã kiểm tra là không trùng".
  // KHÔNG dùng transaction/sổ đăng ký riêng: hai máy cùng lúc sẽ bốc hai chuỗi ngẫu nhiên khác
  // nhau, tranh chấp chỉ xảy ra ở xác suất 1 phần nghìn tỷ — thêm collection mới chỉ tạo thêm
  // một chỗ để hỏng (quyền Firestore, mạng) chứ không mua được gì.
  async function capMaKhoDuyNhat(coll, truong) {
    let code = sinhMaNgauNhien();
    for (let i = 0; i < 5; i++) {
      try {
        const snap = await C.fstore.collection(coll).where(truong, '==', code).limit(1).get();
        if (snap.empty) return code;
        console.warn('[mã] bốc trúng mã đã có, bốc lại:', code);
      } catch (err) {
        // Không kiểm tra được thì vẫn trả mã ngẫu nhiên — an toàn hơn mã cũ hàng tỷ lần, và
        // không được để việc kiểm tra hỏng làm kẹt cả lượt nhập hàng.
        console.warn('[mã] không kiểm tra được trùng, dùng thẳng mã ngẫu nhiên:', err);
        return code;
      }
      code = sinhMaNgauNhien();
    }
    return code;
  }

  // Giữ nguyên chữ ký hàm (itemId, itemName, businessDate) để không phải sửa nơi gọi; ba tham số
  // này nay không còn tham gia vào chuỗi mã nữa — đó chính là chỗ sửa lỗi.
  async function genStockContainerCode(itemId, itemName, businessDate) {
    return capMaKhoDuyNhat(STOCK_CONTAINERS_COLL, 'code');
  }

  function isTemTrackedNL(it) {
    return !!it && it.stockManaged !== false && (it.trackingMode === 'unit' || it.trackingMode === 'batch');
  }

  // kind: 'atomic_unscanned' | 'no_open_tem' | 'rt_error' (v22) | 'waste_no_tem' | 'reversal_outside_tem'
  // Ghi lỗi → giữ trên máy, lần chốt tồn sau ghi lại (saleSyncStock). Trả true = đã vào sổ.
  // `opt.moi`: đã có dòng cùng mã thì để nguyên, không mở lại dòng Quản lý đã xử lý.
  const _lechKey = () => 'gieo_cho_lech_' + C.storeId;
  const _lechCho = () => { try { return JSON.parse(root.localStorage.getItem(_lechKey())) || {}; } catch (e) { return {}; } };
  const _lechLuu = o => { try { root.localStorage.setItem(_lechKey(), JSON.stringify(o)); } catch (e) {} };
  const _lechGhiMoi = (ref, dong) => C.fstore.runTransaction(async t => { if (!(await t.get(ref)).exists) t.set(ref, dong); });
  async function _lechGuiLai() {
    const loi = [];
    for (const [id, dong] of Object.entries(_lechCho())) {
      try { await _lechGhiMoi(C.fstore.collection(STOCK_ANOMALY_COLL).doc(id), dong); const o = _lechCho(); delete o[id]; _lechLuu(o); }
      catch (e) { loi.push('dòng Sổ lệch ' + (dong.itemName || dong.itemId || id) + ': ' + ((e && e.message) || e)); }
    }
    return loi;
  }
  async function logStockAnomalyPOS(docId, a, opt) {
    let ref = null, dong = null;
    try {
      ref = docId ? C.fstore.collection(STOCK_ANOMALY_COLL).doc(docId) : C.fstore.collection(STOCK_ANOMALY_COLL).doc();
      dong = _st({
        itemId: a.itemId, itemName: a.itemName || '', unit: a.unit || '',
        qty: Number(a.qty) || 0, kind: a.kind, txType: a.txType || '',
        note: a.note || '', referenceId: a.referenceId || '', staff: a.staff || '',
        businessDate: a.businessDate || C.businessDate(), createdAt: new Date(C.now()).toISOString(),
        source: _src(), status: 'open',
        ...(a.kind === 'no_open_tem' ? { ue: 22 } : {})   // [v22 F2] chỉ dòng «bán khi chưa có tem mở» ghi từ v22 mới được mở tem gánh (dữ liệu cũ không tự sửa)
      });
      if (opt && opt.moi) await _lechGhiMoi(ref, dong); else await ref.set(dong, { merge: true });
      return true;
    } catch (err) {
      console.warn('[Sổ lệch] ghi lỗi', a && a.itemId, err);
      if (ref && dong) { const o = _lechCho(); o[ref.id] = dong; _lechLuu(o); }
      return false;
    }
  }

  function isAtomicUnitItem(it) {
    if (!it || it.stockManaged === false || it.trackingMode !== 'unit') return false;
    if (String(it.unit || '').trim().toLowerCase() !== 'cái') return false;
    const pk = (it.packagingUnits || []).find(p => p.name === it.countUnitName);
    const baseQty = pk && Number(pk.baseQty) > 0 ? Number(pk.baseQty) : 1;
    return !(baseQty > 1);
  }

  /**
   * Sinh bản ghi container cho một dòng hàng vừa nhận.
   *
   * qtyBase = số lượng nhận, tính theo ĐƠN VỊ PHA CHẾ (ml/g/cái) — cùng đơn vị mà kho đang lưu.
   * Trả về mảng bản ghi đã ghi vào Firestore (kèm id), để nơi gọi in tem ngay.
   *
   * KHÔNG ném lỗi ra ngoài: nhập hàng đã ghi vào sổ kho rồi, không được để việc sinh tem hỏng
   * kéo theo cả phiếu nhập. Sinh trượt thì báo và để lại cho màn "Tem chờ dán" xử lý sau.
   */
  async function createContainersForReceipt({ item, qtyBase, staff, staffEmployeeId, refId, idPrefix }) {
    const mode = (item && item.trackingMode) || 'none';
    if (mode !== 'unit' && mode !== 'batch') return [];
    if (!(Number(qtyBase) > 0)) return [];

    // Đơn vị đếm do Quản lý chọn (Chai/Khay/...). Chưa chọn thì rơi về đơn vị pha chế — lúc đó
    // "một đơn vị" là 1ml, sinh tem cho từng ml là vô nghĩa, nên chặn ở mức 'unit'.
    //
    // [FIX] Ngoại lệ: đơn vị pha chế đã là "cái" (nguyên liệu đếm rời từng gói/hộp, không
    // phải đo bằng ml/g) thì bản thân 1 cái ĐÃ LÀ một đối tượng dán tem được — không cần
    // khai quy cách đóng gói nào cả. Trước đây điều kiện chặn dùng `baseQty <= 1`, nên dù
    // Quản lý CÓ chọn đúng quy cách (vd "1 gói = 1 cái") thì tỷ lệ quy đổi 1:1 vẫn bị hiểu
    // nhầm là "chưa chọn gì" và chặn luôn — im lặng không sinh tem, không báo lỗi cho ai
    // thấy. Giờ chỉ chặn khi THẬT SỰ chưa chọn quy cách nào (không tìm thấy `pk`) và đơn vị
    // pha chế không phải "cái".
    const isDiscreteUnit = String(item.unit || '').trim().toLowerCase() === 'cái';
    const pk = (item.packagingUnits || []).find(p => p.name === item.countUnitName);
    // Phần nhận về mà không có mã nào đỡ: tồn (= tổng mã) sẽ không có nó. Ghi Sổ lệch để còn
    // thấy — trước đây chỉ console.warn / toast rồi mất hẳn. Nhận hàng POS đã chặn trước các
    // trường hợp này (xem _submitPoReceiveImpl); đây là lưới cho đường gọi khác.
    const logNoTem = (qty, why) => logStockAnomalyPOS(idPrefix ? ('recv_notem_' + idPrefix).slice(0, 180) : null, {
      itemId: item.id, itemName: item.name, unit: item.unit, qty, kind: 'receive_no_tem', txType: 'RECEIVING',
      note: why, referenceId: refId || '', staff: staff || ''
    });
    if (mode === 'unit' && !pk && !isDiscreteUnit) {
      console.warn('[tem kho] bỏ qua: chưa chọn đơn vị đếm cho', item.name);
      await logNoTem(Number(qtyBase), 'Chưa khai đơn vị đếm (quy cách) — không sinh được tem nào');
      return [];
    }
    const baseQty = pk && Number(pk.baseQty) > 0 ? Number(pk.baseQty) : 1;

    const soDonVi = mode === 'batch' ? 1 : Math.floor(Number(qtyBase) / baseQty + 1e-9);
    const phanLe = mode === 'batch' ? 0 : Math.round((Number(qtyBase) - soDonVi * baseQty) * 100) / 100;
    if (soDonVi < 1) { await logNoTem(Number(qtyBase), 'Lượng nhận nhỏ hơn một đơn vị đếm — không sinh tem'); return []; }
    // Chặn trần cho khỏi lỡ tay sinh hàng nghìn bản ghi vì khai nhầm đơn vị (nhập "12000" trong
    // khi định nhập "12"). 60 tem đã là một lần giao hàng rất lớn với quán cà phê.
    if (soDonVi > 60) {
      C.hooks.notify(`⚠️ ${item.name}: ${soDonVi} tem là bất thường — kiểm tra lại đơn vị nhập, chưa sinh tem`);
      await logNoTem(Number(qtyBase), soDonVi + ' tem vượt trần 60 — chưa sinh tem nào');
      return [];
    }
    if (phanLe > 0.005) await logNoTem(phanLe, 'Phần lẻ không đủ một đơn vị đếm (' + baseQty + ') — không có mã đại diện');

    const businessDate = C.businessDate();
    const nowISO = new Date(C.now()).toISOString();
    const out = [];
    for (let i = 0; i < soDonVi; i++) {
      try {
        // [BUG "nhận hàng cộng kho 2 lần khi retry" — FIX] idPrefix cố định (truyền từ nơi biết
        // đây là ĐÚNG một lần nghiệp vụ, vd 1 phiếu nhận hàng) → id tem cũng CỐ ĐỊNH theo thứ tự,
        // bấm lại sau khi tưởng lỗi (server đã tạo tem thật) sẽ ĐỌC TRÚNG tem cũ thay vì sinh thêm
        // tem thứ 2 cho cùng một món hàng vật lý.
        const ref = idPrefix
          ? C.fstore.collection(STOCK_CONTAINERS_COLL).doc(`${idPrefix}_${i}`)
          : C.fstore.collection(STOCK_CONTAINERS_COLL).doc();
        if (idPrefix) {
          const existing = await ref.get();
          if (existing.exists) { out.push({ id: ref.id, ...existing.data() }); continue; }
        }
        const code = await genStockContainerCode(item.id, item.name, businessDate);
        const rec = {
          code,
          itemId: item.id, itemName: item.name || '',
          unit: item.unit || '',
          trackingMode: mode,
          countUnitName: mode === 'batch' ? (item.countUnitName || item.unit || '') : (item.countUnitName || ''),
          // 'unit'  → 1 đơn vị đếm; 'batch' → cả lô, giữ nguyên số lượng đã nhận
          baseQty: mode === 'batch' ? Number(qtyBase) : baseQty,
          // [UNIT ENGINE v2] unitBase = số dư CÒN LẠI của chính tem này, khởi tạo bằng dung
          // tích khai báo (baseQty) lúc còn sealed — không đổi cho tới khi mở (xem
          // unitEngineOnOpen).
          unitBase: mode === 'batch' ? Number(qtyBase) : baseQty,
          status: 'sealed',
          labelPrinted: false,
          openShelfLifeHours: Number(item.openShelfLifeHours) || 0,
          receivedAt: nowISO, receivedBy: staff || '', receivedByEmployeeId: staffEmployeeId || '',
          receiveRefId: refId || '', businessDate,
          openedAt: null, openedBy: null, expiresAt: null,
          finishedAt: null, finishedBy: null, finishReason: '', wasteBase: 0,
          // [MỚI] originalLabelId/labelStatus/labelEvents — theo dõi vòng đời TEM riêng biệt
          // với vòng đời TỒN KHO (status ở trên). originalLabelId KHÔNG BAO GIỜ đổi kể cả
          // sau nhiều lần cấp lại tem (xem missingLabelDoReprint() — "BÁO MẤT TEM").
          originalLabelId: code, labelStatus: 'active',
          labelEvents: [{ type: 'CREATED', timestamp: nowISO, employeeId: staffEmployeeId || '', oldLabelId: null, newLabelId: code, reason: '', referenceId: refId || '' }]
        };
        await ref.set(_st(rec));
        out.push({ id: ref.id, ...rec });
      } catch (err) {
        console.error('createContainersForReceipt: ghi bản ghi lỗi', err);
        C.hooks.notify(`⚠️ ${item.name}: sinh tem thứ ${i + 1} lỗi — vào "Tem chờ dán" sinh lại`);
        break;   // hỏng một cái thì dừng, đừng đẻ tiếp một loạt bản ghi mồ côi
      }
    }
    return out;
  }

  // Số lô — 8 ký tự ngẫu nhiên, cùng bảng chữ và cùng lý do với mã tem kho (xem
  // sinhMaNgauNhien). Dạng cũ `${prepItem.code}-${ddMM}-${seq}` mắc đúng bệnh của mã kho, mà
  // còn nặng hơn ở một chỗ: BTP nào quản lý chưa đặt `code` thì rơi hết về 'CB', tức MỌI lô của
  // MỌI thành phẩm chưa có mã, làm cùng ngày, đều mang chung một số lô.
  // Ngắn hơn dạng cũ (8 ký tự so với 12) nên chép tay lên tem vẫn nhanh như trước.
  async function genPrepBatchCode(prepItem, businessDate) {
    return capMaKhoDuyNhat('prep_batches_gieogieo', 'batchCode');
  }

  // Làm tròn 2 chữ số chỉ để HIỂN THỊ tỷ lệ/sản lượng cho gọn. Định lượng NGUYÊN
  // LIỆU thì KHÔNG làm tròn (xem renderPrepBatchForm) — quán cân bằng cân tiểu ly.
  function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }

  // Hiển thị định lượng: giữ số lẻ, chỉ bỏ đuôi .00 cho gọn mắt.
  function fmtPrepQty(n) {
    const v = Number(n) || 0;
    const r2 = Math.round(v * 100) / 100;
    return Number.isInteger(r2) ? r2.toLocaleString('vi-VN') : r2.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
  }

  // Lỗi ở luồng đối chiếu NL chia 2 loại để nhân viên KHÔNG phải tự xử lý:
  //   'reload' : mẻ vừa đổi ở máy khác/mất mạng → hệ thống TỰ tải lại màn hình.
  //   'manager': tình huống nhân viên không tự sửa được (tránh trừ hai lần...) → hệ
  //              thống TỰ gửi cảnh báo cho Quản lý (alerts_gieogieo), nhân viên chỉ
  //              cần biết là đã báo. Không đụng luồng bán hàng.
  function prepFlowError(msg, kind) { const e = new Error(msg); e.kind = kind; return e; }

  // [NL-RECON] Thu hồi khóa không còn chủ: mẻ đã xong/huỷ hoặc NL đã chốt cân thì thu
  // hồi ngay; mẻ chưa hề được ghi (bắt đầu dở, đứt mạng) thì chỉ thu hồi khi khóa >=10 phút.
  async function prepReconRecoverOrphan(itemId) {
    const lockRef=C.fstore.collection(PREP_RECON_LOCK_COLL).doc(itemId);
    const [fsLock,rtLock]=await Promise.all([lockRef.get(),_ueActiveUnitsRef(itemId).child('__prepLock').once('value')]);
    const owners=[fsLock.exists?fsLock.data():null,rtLock.val()].filter(Boolean);
    for(const owner of owners) {
      if(!owner.batchId)continue;
      const batch=await C.fstore.collection('prep_batches_gieogieo').doc(owner.batchId).get();
      const old=C.now()-new Date(owner.at||0).getTime()>=600000;
      // Mẻ chưa ghi xong (đang bắt đầu dở trên máy khác): chờ đủ 10 phút mới thu hồi.
      if(!batch.exists){ if(old)await prepReconRelease(owner.batchId,[itemId]); continue; }
      // Mẻ đã hoàn thành/huỷ, hoặc NL này của mẻ đã chốt cân xong: khóa không còn giữ
      // gì nữa, thu hồi ngay chứ không bắt đợi.
      const b=batch.data(),row=(b.reconcileInputs||{})[itemId];
      if(b.status!=='cooking' || !row || row.status==='done')
        await prepReconRelease(owner.batchId,[itemId]);
    }
  }

  async function prepReconAcquire(batchId, rows) {
    if(!rows.length)return;
    const ids=[...new Set(rows.map(r=>r.itemId))].sort();
    const refs=ids.map(id=>C.fstore.collection(PREP_RECON_LOCK_COLL).doc(id));
    const claimed=[];
    try{
      for(const id of ids)await prepReconRecoverOrphan(id);
      // RT trước: allocator FIFO nhìn thấy khóa TRONG CÙNG transaction với trừ mã.
      for(const id of ids){
        let conflict=false;
        const result=await _ueActiveUnitsRef(id).transaction(cur=>{
          const map=cur||{};
          if(map.__prepLock && map.__prepLock.batchId!==batchId){conflict=true;return;}
          map.__prepLock={batchId,at:new Date(C.now()).toISOString()};return map;
        });
        if(!result.committed||conflict)throw new Error('NL '+(rows.find(r=>r.itemId===id).item.name)+' đang chờ cân ở mẻ khác');
        claimed.push(id);
      }
      await C.fstore.runTransaction(async t=>{
        const docs=await Promise.all(refs.map(ref=>t.get(ref)));
        docs.forEach((d,i)=>{if(d.exists && d.data().batchId!==batchId)
          throw new Error('NL '+(rows.find(r=>r.itemId===ids[i]).item.name)+' đang chờ cân ở mẻ khác.');});
        refs.forEach(ref=>t.set(ref,_st({batchId,at:new Date(C.now()).toISOString(),status:'pending'})));
      });
    }catch(err){await prepReconRelease(batchId,claimed).catch(()=>{});throw err;}
  }

  async function prepReconRelease(batchId, itemIds) {
    for(const id of itemIds){
      const ref=C.fstore.collection(PREP_RECON_LOCK_COLL).doc(id);
      await C.fstore.runTransaction(async t=>{const d=await t.get(ref);if(d.exists&&d.data().batchId===batchId)t.delete(ref);});
      // [FIX "NL đã cân xong vẫn báo đang chờ cân ở mẻ khác"] RTDB gọi hàm transaction
      // lần đầu với dữ liệu trong cache máy, thường là null khi node chưa được nghe. Trước
      // đây gặp null là `return` (undefined) → Firebase HUỶ transaction, không bao giờ hỏi
      // server → __prepLock nằm lại vĩnh viễn dù khóa Firestore đã xóa, và lần giành khóa
      // sau của NL đó luôn báo "đang chờ cân ở mẻ khác". Trả null để Firebase so với server
      // rồi gọi lại với dữ liệu thật; chỉ bỏ qua khi đã thấy dữ liệu thật mà khóa không phải của mẻ này.
      await _ueActiveUnitsRef(id).transaction(cur=>{
        if(!cur)return null;
        if(!cur.__prepLock||cur.__prepLock.batchId!==batchId)return;
        delete cur.__prepLock;
        // Hết khoá: bộ đếm "đã bán trong lúc khoá" của các mã không còn ý nghĩa — dọn để mẻ sau đếm từ 0.
        Object.keys(cur).forEach(k=>{ if(cur[k]&&typeof cur[k]==='object'&&cur[k].saleHeld!==undefined)delete cur[k].saleHeld; });
        return Object.keys(cur).length?cur:null;
      });
      try{ // NL không tem: dọn bộ đếm bán-trong-lúc-khoá trên chính NL (chỉ ghi khi thật sự có)
        const itemRef=C.fstore.collection('inventory_items_gieogieo').doc(id),itemDoc=await itemRef.get();
        if(itemDoc.exists&&itemDoc.data().prepSaleHeld!==undefined)await itemRef.update({prepSaleHeld:C.FieldValue.delete()});
      }catch(err){console.warn('[NL-RECON] chưa dọn được prepSaleHeld',id,err);}
    }
  }

  async function prepReconAssertFree(itemId, batchId) {
    const live=await _ueActiveUnitsRef(itemId).child('__prepLock').once('value');
    if(live.val() && live.val().batchId!==batchId)throw new Error('NL đang chờ cân của mẻ khác.');
    const d=await C.fstore.collection(PREP_RECON_LOCK_COLL).doc(itemId).get();
    if(d.exists && d.data().batchId!==batchId)throw new Error('NL đang chờ cân của mẻ khác. Hoàn tất cân trước khi lấy tiếp.');
  }

  // heldAt (tuỳ chọn) = bộ đếm `saleHeld` của mã LÚC CÂN. Có heldAt thì phần đã BÁN sau lúc cân
  // (saleHeld hiện tại − heldAt) là chênh lệch hợp lệ: tồn RT hiện = mốc − phần đã bán; số ghi vào RT = số cân
  // − phần đã bán (hàng bán đi sau lúc cân vẫn phải bị trừ). Trả before = mốc lúc cân (không lẫn phần bán).
  async function prepReconSetUnit(itemId, unitId, qty, opId, expected, checkpoint, heldAt) {
    const parent=_ueActiveUnitsRef(itemId);
    const driftOf=u=>heldAt==null?0:Math.max(0,round2((Number(u&&u.saleHeld)||0)-Number(heldAt)));
    let writeQty=qty;
    const syncCopy=cp=>C.fstore.collection(STOCK_CONTAINERS_COLL).doc(unitId).update({unitBase:writeQty,
      ...(cp?{lastPrepCheckpoint:cp}:{})});
    // Đọc node CHA trước giao dịch. Transaction trực tiếp trên child có thể thấy
    // null từ cache dù child vẫn là 1.000 g trên máy chủ, rồi báo nhầm "tồn đã đổi".
    for(let i=0;i<4;i++){
      const snap=await parent.once('value'),map=snap.val()||{},live=map[unitId];
      if(!live){
        const err=new Error(`Mã ${unitId} không còn đang mở. Kiểm tra tem trước khi đối chiếu.`);
        err.code='PREP_RECON_STALE';throw err;
      }
      const amount=Number(live.unitBase)||0;
      const drift=driftOf(live);
      writeQty=round2(qty-drift);
      const lockBatch=map.__prepLock?.batchId;
      if(!lockBatch){
        const err=new Error('Khóa mẻ đã mất trước khi ghi mã '+(live.code||unitId)+'. Mở lại mẻ để kiểm tra, chưa ghi đè tồn.');
        err.code='PREP_RECON_STALE';throw err;
      }
      if(checkpoint?.batchId&&checkpoint.batchId!==lockBatch){
        const err=new Error('Mã '+(live.code||unitId)+' đang khóa cho mẻ khác. Chưa ghi tồn.');
        err.code='PREP_RECON_STALE';throw err;
      }
      const fsLock=await C.fstore.collection(PREP_RECON_LOCK_COLL).doc(itemId).get();
      if(!fsLock.exists||fsLock.data().batchId!==lockBatch){
        const err=new Error('Khóa mẻ trong sổ không khớp khóa tồn của mã '+(live.code||unitId)+'. Chưa ghi tồn.');
        err.code='PREP_RECON_STALE';throw err;
      }
      if(live.lastPrepReconOp===opId){
        // Lượt này đã ghi rồi: tồn hiện phải = số vừa cân − phần đã bán sau lúc cân (nếu có).
        if(Math.abs(amount-(qty-drift))>0.015){
          throw prepFlowError(`Mã ${live.code||unitId} đã ghi lượt chốt này với ${fmtPrepQty(amount)}, khác số vừa cân`,'manager');
        }
        writeQty=amount;
        await syncCopy(live.lastPrepCheckpoint||checkpoint);
        return {before:Number(live.lastPrepReconBefore)||0,already:true};
      }
      if(Math.abs(amount-(expected-drift))>0.015){
        const err=new Error(`Mã ${live.code||unitId}: mốc trước ${fmtPrepQty(expected)}, tồn hiện ${fmtPrepQty(amount)}. Nạp mốc mới và cân lại.`);
        err.code='PREP_RECON_STALE';throw err;
      }
      let before=null,abortReason='';
      const result=await parent.transaction(cur=>{
        before=null;abortReason='';
        // Firebase có thể gọi callback lần đầu với null dù parent.once() vừa đọc
        // thấy mã trên server. Trả về đề xuất từ snapshot vừa đọc để server phát
        // hiện xung đột và gọi lại callback với trạng thái thật; return undefined
        // tại đây sẽ HỦY ngay giao dịch và để mẻ kẹt ở status processing.
        const source=cur==null?map:cur;
        if(!source.__prepLock||source.__prepLock.batchId!==lockBatch){abortReason='lock';return;}
        const unit=source[unitId];
        if(!unit){abortReason='missing';return;}
        if(unit.lastPrepReconOp===opId){
          if(Math.abs((Number(unit.unitBase)||0)-(qty-driftOf(unit)))>0.015){abortReason='op_conflict';return;}
          before=Number(unit.lastPrepReconBefore)||0;
          return source; // lượt trước đã ghi: tiếp tục đồng bộ/ghi sổ, không trừ hai lần
        }
        const dr=driftOf(unit);
        if(Math.abs((Number(unit.unitBase)||0)-(expected-dr))>0.015){abortReason='amount';return;}
        before=heldAt==null?(Number(unit.unitBase)||0):expected;
        writeQty=round2(qty-dr);
        return {...source,[unitId]:{...unit,unitBase:writeQty,lastPrepReconOp:opId,lastPrepReconBefore:before,
          ...(checkpoint?{lastPrepCheckpoint:checkpoint}:{})}};
      });
      if(result.committed){
        const committed=result.snapshot?.val()||(await parent.once('value')).val()||{};
        const saved=committed[unitId];
        if(!saved||saved.lastPrepReconOp!==opId||Math.abs((Number(saved.unitBase)||0)-writeQty)>0.015){
          const err=new Error('Giao dịch mã '+(live.code||unitId)+' không xác nhận được số đã lưu; chưa ghi sổ. Mở lại mẻ để kiểm tra.');
          err.code='PREP_RECON_STALE';throw err;
        }
        await syncCopy(saved.lastPrepCheckpoint||checkpoint);
        return {before,already:false};
      }
      if(abortReason==='lock'||abortReason==='op_conflict'){
        const err=new Error('Khóa hoặc lượt chốt mã '+(live.code||unitId)+' đã đổi trên máy khác; tải lại mẻ trước khi lưu.');
        err.code='PREP_RECON_STALE';throw err;
      }
      // Transaction bị hủy không đồng nghĩa tồn đã đổi. Đọc lại node cha và
      // thử tiếp; nếu thực sự đổi, lượt kế sẽ báo đúng số đang có.
      if(i<3)await new Promise(resolve=>setTimeout(resolve,120*(i+1)));
    }
    const err=new Error(`Chưa chốt được mã ${unitId} sau khi kiểm tra mốc. Số cân đã được giữ trong mẻ; bấm thử lưu lại.`);
    err.code='PREP_RECON_RETRY';throw err;
  }

  const SHIFT_LEDGER=Symbol('shift ledger');
  async function applyStockTransactionPOS({ itemId, type, qty, note, staff, staffEmployeeId, locationId, referenceId, meta, deriveFromUnits, txId, businessDate, measured, duringPrepLock, rtError },group) {
    // [NL-RECON] Bao cả đường trừ không có tem; chỉ chặn khi một mẻ khác đang cân
    // NL này. Bước chốt của chính mẻ giữ khóa được phép ghi sổ.
    // [Bán trong lúc NL khoá cân] duringPrepLock chỉ hợp lệ cho dòng BÁN (CONSUMPTION): dòng sổ vẫn ghi, gắn
    // prepWindowBatchId của mẻ đang giữ khoá; NL không tem thì cộng bộ đếm prepSaleHeld trên chính NL.
    const soldInWindow = !!duringPrepLock && type === 'CONSUMPTION';
    const step=soldInWindow&&deriveFromUnits&&!rtError&&txId&&!meta?.backfillAfterClose
      ?saleStep(itemId,referenceId,txId,qty,meta?.fifoAllocations):null;
    let advance=null;
    if(!step)forgetFifo(itemId);
    if (!soldInWindow && group!==SHIFT_LEDGER) await prepReconAssertFree(itemId,referenceId);
    if (!soldInWindow && group===SHIFT_LEDGER) {
      // Khóa Firestore được kiểm trong chính giao dịch bên dưới. Vẫn phải kiểm khóa RT riêng.
      const live=await _ueActiveUnitsRef(itemId).child('__prepLock').once('value');
      if(live.val() && live.val().batchId!==referenceId)throw new Error('NL đang chờ cân của mẻ khác.');
    }
    const itemRef = C.fstore.collection('inventory_items_gieogieo').doc(itemId);
    // [BUG "nhận hàng cộng kho 2 lần khi retry" — FIX] Mặc định vẫn tự sinh id ngẫu nhiên (mọi nơi
    // gọi hàm này từ trước không đổi hành vi). Nơi gọi nào TỰ có khái niệm "đây là đúng một lần
    // nghiệp vụ, bấm lại vẫn phải là NÓ" (vd nhận hàng — xem submitPoReceive) truyền sẵn `txId` cố
    // định; transaction dưới đây sẽ đọc lại đúng doc đó trước, thấy đã ghi rồi thì KHÔNG cộng/trừ
    // currentStock lần 2 — bấm lại sau khi mất gói ACK (server đã commit thật) trở thành no-op an
    // toàn thay vì cộng đúp.
    const txRef = txId ? C.fstore.collection('stock_transactions_gieogieo').doc(txId) : C.fstore.collection('stock_transactions_gieogieo').doc();
    // rule/packUnit tra TRƯỚC transaction (chỉ đọc cache trong bộ nhớ, không tốn round-trip Firestore
    // — Firestore transaction chỉ nên chứa các lệnh đọc/ghi thật sự cần thiết).
    // [FIX] atSource=true → giao dịch xảy ra ở KHO TỔNG, không phải ở quầy pha.
    // Dùng cho hao hụt lúc NHẬN HÀNG (hàng vỡ/hỏng khi giao tới): hàng đó chưa từng
    // được refill ra quầy, nên không được trừ tồn quầy và cũng không được đụng vào
    // cơ chế đếm refill (unrefilledConsumption / refillUncertain) của quầy — nếu
    // đụng sẽ bắt quầy vào "chế độ nghi ngờ" một cách vô cớ, làm nhiễu cảnh báo refill.
    const atSource = locationId === '__SOURCE__';
    // [CÂN CUỐI CA] measured=true: số lệch ĐO BẰNG CÂN tại quầy (hao hụt/dư cân cuối ca). Khác
    // WASTE ước lượng ("khoảng 1/2 hộp") vốn làm unrefilledConsumption mất căn cứ nên phải bật
    // refillUncertain — số đo được thì cộng thẳng vào unrefilledConsumption (hụt) hoặc trừ ra (dư),
    // không bắt quầy vào chế độ nghi ngờ.
    const isMeasured = !!measured && !atSource && (type === 'WASTE' || type === 'ADJUSTMENT');
    const rule = (!atSource && (type === 'CONSUMPTION' || type === 'WASTE' || isMeasured)) ? C.getRefillRule(itemId) : null;
    // [FIX BUG A] Tra rule cho CẢ 3 loại để biết vị trí cần cập nhật locationStock:
    //  · CONSUMPTION/WASTE → trừ ở rule.destLocationId (QUẦY PHA — nơi nhân viên thực
    //    tế lấy hàng ra dùng, đúng với việc mỗi ngày refill từ kho tổng sang quầy).
    //  · RECEIVING        → cộng vào rule.sourceLocationId (KHO TỔNG — hàng nhập về
    //    luôn vào kho tổng trước, sau đó mới refill dần ra quầy).
    // Nguyên liệu KHÔNG có Refill Rule thì không xác định được vị trí → chỉ cập nhật
    // currentStock như cũ, không đụng locationStock (tránh đoán bừa làm sai thêm).
    const locRule = C.getRefillRule(itemId);
    const result = await C.fstore.runTransaction(async (t) => {
      advance=null; // Firestore có thể chạy lại callback sau xung đột.
      // [NL-RECON] Đọc khóa trong cùng transaction để không lọt giao dịch vừa
      // kiểm tra xong nhưng mẻ khác giành khóa ngay trước lúc ghi sổ.
      // Bill đã ghi xong không chạm lại món, khóa hay dấu huỷ. Các lần ghi mới vẫn đọc
      // toàn bộ điều kiện trong giao dịch, trước bất kỳ thay đổi nào.
      if (soldInWindow && txId && (await t.get(txRef)).exists)
        return {alreadyApplied:true,refillAlert:null,uncertainAlert:null};
      const [activeLock,itemDoc,txDoc,cm]=await Promise.all([
        t.get(C.fstore.collection(PREP_RECON_LOCK_COLL).doc(itemId)),t.get(itemRef),
        txId&&!soldInWindow?t.get(txRef):null,
        type==='CONSUMPTION'&&_isBillRef(referenceId)?t.get(C.fstore.collection(ORDER_CANCEL_COLL).doc(String(referenceId))):null
      ]);
      let windowBatch = null;
      if(activeLock.exists && activeLock.data().batchId!==referenceId){
        if(!soldInWindow) throw new Error('NL đang chờ cân của mẻ khác — chốt mẻ đó trước khi đổi tồn');
        windowBatch = activeLock.data().batchId;
      }
      if (!itemDoc.exists) throw new Error('Nguyên liệu không tồn tại (có thể vừa bị xoá)');
      if (txDoc?.exists) return { alreadyApplied:true, refillAlert:null, uncertainAlert:null };
      if (cm?.exists) return { alreadyApplied:true, cancelled:true, refillAlert:null, uncertainAlert:null };
      const itemData = itemDoc.data();
      // [NL-RECON] Nước máy lọc/đá tự làm không quản kho: công thức/giá vốn
      // vẫn đọc được, nhưng mọi CONSUMPTION/WASTE đều không tạo tồn âm ảo.
      if(itemData.stockManaged===false && (type==='CONSUMPTION'||type==='WASTE'))
        return {alreadyApplied:true,unmanaged:true,refillAlert:null,uncertainAlert:null};
      const current = Number(itemData.currentStock) || 0;
      // [TEM = SỰ THẬT] Món có tem mà khoản trừ này KHÔNG gắn được vào mã nào (không có tem
      // đang mở, món "cả cái" bị trừ ngoài cổng quét...) → KHÔNG trừ vào tồn (tồn = tổng mã),
      // ghi Sổ lệch sau transaction. Trừ tồn quầy/locationStock vẫn chạy như cũ.
      const temNL = isTemTrackedNL(itemData);
      // ADJUSTMENT không gắn mã cũng tính là ngoài tem: trước đây nó đổi currentStock rồi bị
      // recompute xoá mất ngay — âm thầm, không vết. Nơi nào thay đổi đã nằm trong tem (mở,
      // báo hết, cân lại mã, tìm lại mã...) phải truyền deriveFromUnits:true.
      const outsideTem = temNL && !deriveFromUnits && type !== 'RECEIVING';
      const started=C.now();
      const updatedAt=new Date(started).toISOString();
      const x=step?.check;
      const fast=x&&x===liveFifo(itemId)&&temNL&&!activeLock.exists&&
        itemData.currentStock===x.stock&&itemData.updatedAt===x.updatedAt&&
        itemData._ueLastRecomputeStart===x.stamp&&!(Number(x.stamp)>step.rtAt)&&
        started>=step.rtAt&&started-step.rtAt<=5000&&
        Math.abs(x.stock+Number(qty)-(x.sealed+step.after.total))<1e-8;
      const next=fast?x.sealed+step.after.total:(outsideTem?current:current+Number(qty));
      const updates={currentStock:next,updatedAt};
      if(fast){
        if(C.app!=='quanly'||C.serverClock)updates._ueLastRecomputeStart=step.rtAt;
        advance={...x,steps:x.steps+1,updatedAt,stock:next,view:step.after,order:step.order,
          stamp:updates._ueLastRecomputeStart??x.stamp};
      }
      let refillAlert = null;
      let uncertainAlert = null;
      let locDeducted = 0;      // số thực trừ được ở quầy (xem ghi chú ở nhánh CONSUMPTION/WASTE)
      let locDeductedAt = null; // trừ tại vị trí nào

      // [FIX BUG A] Cập nhật tồn theo VỊ TRÍ. Trước đây locationStock CHỈ được đụng
      // tới bởi TRANSFER (refill) → tồn ở quầy chỉ tăng mãi không bao giờ giảm khi
      // bán, tồn kho tổng chỉ giảm mãi không bao giờ tăng khi nhập. Hệ quả: màn
      // Refill hiện "tồn tại quầy" cao hơn thực tế rất nhiều → số gợi ý chuyển
      // (Target − tồn) tính ra 0 → nhân viên KHÔNG được gợi ý refill gì cả, và
      // checklist đóng ngày báo "0 nguyên liệu dưới mức tối thiểu" một cách giả tạo.
      if (locRule) {
        const locStock = itemData.locationStock || {};
        if (atSource) {
          // Hao hụt ngay tại kho tổng (vd vỡ khi nhận hàng) → trừ đúng kho tổng.
          const prevLoc = Number(locStock[locRule.sourceLocationId]) || 0;
          updates[`locationStock.${locRule.sourceLocationId}`] = Math.max(0, prevLoc + Number(qty));
        } else if (type === 'CONSUMPTION' || type === 'WASTE') {
          // qty của 2 loại này luôn ÂM → cộng thẳng là ra số đã trừ.
          // Chặn sàn 0: tồn theo vị trí âm là số liệu vô nghĩa với nhân viên, và
          // dữ liệu cũ vốn đã lệch sẵn nên rất dễ chạm âm ngay sau khi cập nhật.
          const prevLoc = Number(locStock[locRule.destLocationId]) || 0;
          const nextLoc = Math.max(0, prevLoc + Number(qty));
          updates[`locationStock.${locRule.destLocationId}`] = nextLoc;
          // [FIX] Ghi lại số THỰC SỰ trừ được ở quầy. Do có chặn sàn 0 ở trên, số
          // này có thể ÍT HƠN số theo định mức: quầy còn 50ml mà công thức cần
          // 100ml thì chỉ trừ được 50. Nếu không ghi lại, lúc xoá đơn sẽ hoàn đủ
          // 100ml và quầy tự sinh thêm 50ml từ không khí — đúng kiểu sai lệch âm
          // thầm mà cơ chế hoàn kho vốn sinh ra để tránh.
          locDeducted = prevLoc - nextLoc;
          locDeductedAt = locRule.destLocationId;
        } else if (type === 'RECEIVING') {
          const prevLoc = Number(locStock[locRule.sourceLocationId]) || 0;
          updates[`locationStock.${locRule.sourceLocationId}`] = Math.max(0, prevLoc + Number(qty));
        } else if (isMeasured && type === 'ADJUSTMENT') {
          // Dư đo được tại quầy (cân cuối ca) — quầy thật có nhiều hơn sổ.
          const prevLoc = Number(locStock[locRule.destLocationId]) || 0;
          updates[`locationStock.${locRule.destLocationId}`] = Math.max(0, prevLoc + Number(qty));
        }
      }
      if (rule) {
        const packUnit = C.getBiggestPackagingUnit(itemData);
        if (packUnit) {
          if (isMeasured) {
            // qty âm (hụt) → quầy đã vơi thêm đúng lượng đó; qty dương (dư) → vơi ít hơn công thức.
            const prevUnrefilled = Number((itemData.unrefilledConsumption || {})[rule.destLocationId]) || 0;
            const nextUnrefilled = Math.max(0, prevUnrefilled - Number(qty));
            updates[`unrefilledConsumption.${rule.destLocationId}`] = nextUnrefilled;
            const alreadyUncertain = !!(itemData.refillUncertain || {})[rule.destLocationId];
            if (!alreadyUncertain && Math.floor(nextUnrefilled / packUnit.baseQty) > Math.floor(prevUnrefilled / packUnit.baseQty)) {
              refillAlert = { itemName: itemData.name, packLabel: packUnit.label, destLocationName: rule.destLocationName };
            }
          } else if (type === 'CONSUMPTION') {
            // CỘNG DỒN unrefilledConsumption — số liệu LÝ THUYẾT theo công thức, chỉ đáng tin
            // khi KHÔNG có hao hụt xen giữa (xem nhánh WASTE bên dưới để hiểu lý do).
            const prevUnrefilled = Number((itemData.unrefilledConsumption || {})[rule.destLocationId]) || 0;
            const addQty = Math.abs(Number(qty)); // qty của CONSUMPTION luôn âm, cộng dồn theo trị tuyệt đối
            const nextUnrefilled = prevUnrefilled + addQty;
            updates[`unrefilledConsumption.${rule.destLocationId}`] = nextUnrefilled;
            // "Vừa vượt thêm 1 ngưỡng" = số lần đóng gói tính được TĂNG so với trước đó —
            // tránh báo lặp lại liên tục mỗi lần bán thêm 1 ly sau khi đã vượt ngưỡng lần đầu.
            // CHỈ báo theo kiểu "khẳng định" (🚚) khi KHÔNG đang ở chế độ nghi ngờ — nếu đang
            // nghi ngờ thì để nguyên, chờ nhân viên tự kiểm tra thay vì tin số liệu nữa.
            const alreadyUncertain = !!(itemData.refillUncertain || {})[rule.destLocationId];
            if (!alreadyUncertain) {
              const crossedBefore = Math.floor(prevUnrefilled / packUnit.baseQty);
              const crossedAfter = Math.floor(nextUnrefilled / packUnit.baseQty);
              if (crossedAfter > crossedBefore) {
                refillAlert = { itemName: itemData.name, packLabel: packUnit.label, destLocationName: rule.destLocationName };
              }
            }
          } else if (type === 'WASTE') {
            // [NEW — theo phản hồi người dùng] HAO HỤT làm số liệu `unrefilledConsumption`
            // MẤT CĂN CỨ: nhân viên chỉ ƯỚC LƯỢNG được đã đổ bao nhiêu (VD đổ thật 360ml
            // nhưng nhập "khoảng 1/2 hộp" = 500ml) — nếu CỘNG số ước lượng đó vào phép toán
            // để "sửa" lại thì chỉ thay 1 sai số bằng 1 sai số khác, KHÔNG làm số liệu đúng
            // hơn. Quyết định đúng hơn: KHÔNG cố sửa số bằng ước lượng — thay vào đó đánh
            // dấu "nghi ngờ" (`refillUncertain`), chuyển từ "tin công thức" sang "bắt buộc
            // nhân viên tự kiểm tra thực tế", duy trì cho tới khi có 1 lần Refill THẬT (mốc
            // chuẩn mới, biết chắc vừa thêm bao nhiêu) — xem applyStockTransferPOS bên dưới.
            const wasAlreadyUncertain = !!(itemData.refillUncertain || {})[rule.destLocationId];
            if (!wasAlreadyUncertain) {
              updates[`refillUncertain.${rule.destLocationId}`] = true;
              uncertainAlert = { itemName: itemData.name, destLocationName: rule.destLocationName };
            }
          }
        }
      }
      if (windowBatch && !temNL) updates.prepSaleHeld = round2((Number(itemData.prepSaleHeld) || 0) + Math.abs(Number(qty) || 0));
      t.update(itemRef, updates);
      const txData = {
        itemId, type, qty: Number(qty), resultingStock: next, note: note || '', staff: staff || '',
        // [MỚI] Bổ sung bill thiếu sau kết ca — businessDate CÓ THỂ được truyền lùi về đúng ngày
        // phát sinh (khác createdAt luôn là thời điểm ghi THẬT) để báo cáo doanh thu/giá vốn theo
        // ngày không lệch — xem startBackfillBill()/_backfillMode.
        createdAt: new Date(C.now()).toISOString(), businessDate: businessDate || C.businessDate(), status: 'posted', source: _src()
      };
      // staffEmployeeId — field MỚI song song `staff` (mục 2.1 "Migration"), để
      // sau này liên kết chính xác về employees_gieogieo/{id} (vd khi nhân viên
      // đổi tên) — chỉ set khi có (bản ghi qua luồng PIN mới), không migrate ngược
      // dữ liệu cũ trước khi có hệ thống PIN.
      if (staffEmployeeId) txData.staffEmployeeId = staffEmployeeId;
      if (locationId && !atSource) txData.locationId = locationId;
      if (atSource) txData.atSourceLocation = true; // đánh dấu hao hụt xảy ra ở kho tổng
      // referenceId — Giai đoạn 4: gắn về orderId (billCode) khi tx là CONSUMPTION tự sinh theo GOGS,
      // đúng field tuỳ chọn đã có sẵn trong schema mục 20 (Management dùng cùng field này).
      if (referenceId) txData.referenceId = referenceId;
      // Lưu kèm để lúc hoàn kho (xoá đơn) biết chính xác phải trả lại bao nhiêu
      // vào quầy, thay vì tính lại từ định mức rồi trả dư.
      if (locDeductedAt) { txData.locDeducted = locDeducted; txData.locDeductedAt = locDeductedAt; }
      // meta — các field mô tả SỰ KIỆN sinh ra giao dịch này (vd đổ ly thành phẩm:
      // món gì, size nào, mấy ly, lý do). Trước đây chỉ nhét vào chuỗi `note`, nên
      // app Quản lý muốn đếm "hôm nay đổ mấy ly" phải bóc tách chuỗi tiếng Việt —
      // vừa mong manh vừa không gom được nhiều dòng của cùng một lần đổ.
      if (meta) Object.assign(txData, meta);
      if (windowBatch) txData.prepWindowBatchId = windowBatch;   // bán trong lúc NL khoá cân cho mẻ này
      if (outsideTem) txData.outsideTem = true; // không trừ vào tồn — xem Sổ lệch
      if (isMeasured) txData.measured = true;
      t.set(txRef, _st(txData));
      return { refillAlert, uncertainAlert, temNL, outsideTem, txDocId: txRef.id,
        itemName: itemData.name || '', unit: itemData.unit || '', atomic: isAtomicUnitItem(itemData) };
    });
    if (result && result.outsideTem && !result.alreadyApplied && !atSource) {
      await logStockAnomalyPOS('tx_' + result.txDocId, {
        itemId, itemName: result.itemName, unit: result.unit, qty: Number(qty), txType: type,
        kind: type === 'ADJUSTMENT' ? 'manual_adjust'
          : result.atomic ? 'atomic_unscanned'
          // [v22 F3] Trừ tem lỗi KẾT NỐI (tem có thể đang mở) ≠ chưa có tem mở — quản lý không đi tìm tem chưa quét; mở tem không gánh.
          : (rtError || _ueRtErrRecent(itemId, txId)) ? 'rt_error'
          : (type === 'WASTE' ? 'waste_no_tem' : 'no_open_tem'),
        note, referenceId, staff, businessDate
      });
    }
    // [BUG#3 FIX] `next` ở trên chỉ là số cộng/trừ TẠM (giữ để không có khoảng trống nếu recompute
    // lỗi) — khi nơi gọi đã CHẮC CHẮN vừa đụng vào đúng unit thật (deriveFromUnits=true, vd sau
    // unitEngineAllocateConsumption/unitEngineFinishOpenUnit), suy lại currentStock từ tổng unit
    // ngay để chốt số ĐÚNG, không dựa cộng dồn lý thuyết nữa. Không truyền (RECEIVING, hoặc
    // CONSUMPTION không có unit nào để phân bổ) thì giữ nguyên số vừa cộng/trừ ở trên.
    // [TEM = SỰ THẬT] Món có tem: mọi giao dịch (trừ RECEIVING — tem được sinh SAU bước này)
    // đều chốt lại tồn theo tổng mã, không để số cộng/trừ tay tồn tại lơ lửng.
    if (group!==SHIFT_LEDGER && !result.alreadyApplied && (deriveFromUnits || (result.temNL && type !== 'RECEIVING'))) {
      if(advance&&liveFifo(itemId)===step.check){
        fifoChecks.set(itemId,advance);
        try{C.hooks.stockChanged(itemId,'item');}catch(e){console.warn('[FIFO] lỗi thông báo tồn sau khi ghi',e);}
      }else await _ueRecomputeCurrentStock(itemId, STOCK_CONTAINERS_COLL).catch(() => {});
    }
    return result; // { refillAlert, uncertainAlert, alreadyApplied? } — dùng cho cảnh báo sớm lúc bán hàng / lúc ghi hao hụt
  }

  // ============================================================
  // [MỚI] ĐỒNG BỘ locationStock TỪ SỐ ĐẾM GIAO CA THẬT (handover_counts_gieogieo)
  //
  // GỐC RỄ ĐÃ VÁ: locationStock (tồn theo vị trí) chỉ được cộng/trừ qua TRANSFER/
  // CONSUMPTION/WASTE — KHÔNG có đường nào đưa nó về đúng số THẬT dù nhân viên đã
  // đếm mù đầu ca/cuối ca (mustCount) rất cẩn thận. Số đếm thật chỉ nằm trong
  // handover_counts_gieogieo, không hề chảy ngược lại locationStock. Hậu quả: một khi
  // locationStock đã trôi lệch (dù đã đếm bù bằng tay ở màn giao ca), MỌI phép tự kiểm
  // dựa trên nó — checklist "refill_below_min" (đầu ca lẫn cuối ca) và chặn đóng ca
  // thiếu refill (computeBlockingRefillItemsPOS) — vẫn đọc trúng con số cũ đã lệch,
  // im lặng báo "đủ hàng" dù có đếm thật hay không. Đây đúng là lý do "trước có báo,
  // giờ không thấy báo gì nữa" dù không ai đổi gì trong quy trình.
  //
  // CÁCH VÁ: ngay sau khi lưu xong đếm giao ca (mở ca ở _finalizeHandoverOpen, đóng ca
  // ở _submitHandoverCloseImpl), ghi THẲNG số đếm được vào locationStock tại đúng vị
  // trí — best-effort, không chặn luồng chính nếu lỗi (đếm giao ca đã lưu thành công
  // là việc quan trọng nhất, đồng bộ lại là bước dọn dẹp theo sau).
  // ============================================================
  async function setLocationStockFromCountPOS(itemId, locationId, qty, staffName) {
    if (!itemId || !locationId || !Number.isFinite(Number(qty))) return;
    const itemRef = C.fstore.collection('inventory_items_gieogieo').doc(itemId);
    const txRef = C.fstore.collection('stock_transactions_gieogieo').doc();
    await C.fstore.runTransaction(async (t) => {
      // [NL-RECON] Không đặt lại số quầy của NL đang chờ cân mẻ.
      const lock=await t.get(C.fstore.collection(PREP_RECON_LOCK_COLL).doc(itemId));
      if(lock.exists)throw new Error('NL đang chờ đối chiếu mẻ, chưa đặt lại tồn quầy');
      const doc = await t.get(itemRef);
      if (!doc.exists) return;
      const data = doc.data();
      const prev = Number((data.locationStock || {})[locationId]) || 0;
      t.update(itemRef, { [`locationStock.${locationId}`]: Number(qty), updatedAt: new Date(C.now()).toISOString() });
      t.set(txRef, _st({
        itemId, type: 'LOC_SET', qty: Number(qty) - prev,
        prevLocStock: prev, resultingLocStock: Number(qty),
        resultingStock: Number(data.currentStock) || 0,
        locationId, note: 'Tự động đặt lại theo số đếm giao ca',
        staff: staffName || '', createdAt: new Date(C.now()).toISOString(),
        businessDate: C.businessDate(), status: 'posted', source: _src()
      }));
    });
  }

  // ============================================================
  // [NEW] GIAI ĐOẠN 7 — Refill Engine (Transfer giữa các vị trí kho)
  // (POS_Management_Integration_Workflow.md, mục 2.5 + "Giai đoạn 7")
  //
  // QUYẾT ĐỊNH KIẾN TRÚC (xem chú thích đầy đủ ở applyStockTransfer() bên Management):
  // TRANSFER KHÔNG được đụng vào `currentStock` (tổng tồn kho toàn cửa hàng không đổi khi
  // chuyển nội bộ Kho tổng → Kệ) — chỉ cập nhật field mới `locationStock` (map trên chính
  // doc nguyên liệu) qua cùng cơ chế runTransaction. Vì vậy đây là hàm RIÊNG, không dùng
  // chung applyStockTransactionPOS() ở trên (hàm đó luôn cộng/trừ currentStock).
  // ============================================================
  async function applyStockTransferPOS({ itemId, fromLocationId, toLocationId, qty, note, staff, staffEmployeeId, referenceId, txId }) {
    if (fromLocationId === toLocationId) throw new Error('Vị trí nguồn và đích phải khác nhau');
    await prepReconAssertFree(itemId,referenceId);
    const itemRef = C.fstore.collection('inventory_items_gieogieo').doc(itemId);
    // [BUG "refill retry double-transfer" — FIX] Mặc định vẫn tự sinh id ngẫu nhiên. Nơi gọi nào
    // tự biết "đây là ĐÚNG một lượt chuyển, bấm lại vẫn phải là NÓ" (xem _submitRefillLineImpl)
    // truyền sẵn `txId` cố định — bấm lại sau khi mất ACK (server đã commit thật) sẽ đọc trúng
    // dòng đã ghi và KHÔNG trừ/cộng locationStock lần 2.
    const txRef = txId ? C.fstore.collection('stock_transactions_gieogieo').doc(txId) : C.fstore.collection('stock_transactions_gieogieo').doc();
    await C.fstore.runTransaction(async (t) => {
      const lock=await t.get(C.fstore.collection(PREP_RECON_LOCK_COLL).doc(itemId));
      if(lock.exists && lock.data().batchId!==referenceId)
        throw new Error('NL đang chờ cân của mẻ khác — chốt mẻ trước khi Refill');
      const itemDoc = await t.get(itemRef);
      if (!itemDoc.exists) throw new Error('Nguyên liệu không tồn tại (có thể vừa bị xoá)');
      if (txId) {
        const txDoc = await t.get(txRef);
        if (txDoc.exists) return; // đã chuyển ở lượt trước rồi (bấm lại) — không cộng/trừ đúp
      }
      const itemData = itemDoc.data();
      const locStock = itemData.locationStock || {};
      const fromNext = (Number(locStock[fromLocationId]) || 0) - Number(qty);
      const toNext = (Number(locStock[toLocationId]) || 0) + Number(qty);
      const updates = {
        [`locationStock.${fromLocationId}`]: fromNext,
        [`locationStock.${toLocationId}`]: toNext,
        updatedAt: new Date(C.now()).toISOString()
      };
      // [NEW] Refill THẬT SỰ xảy ra → trừ bớt "khoản nợ" unrefilledConsumption tại đúng vị trí
      // đích, floor về 0 (không cho âm — refill nhiều hơn mức đã tiêu thụ ghi nhận thì chỉ về 0,
      // không "để dành" âm cho lần tiêu thụ sau, tránh số liệu khó hiểu).
      const prevUnrefilled = Number((itemData.unrefilledConsumption || {})[toLocationId]) || 0;
      updates[`unrefilledConsumption.${toLocationId}`] = Math.max(0, prevUnrefilled - Number(qty));
      // [NEW — theo phản hồi người dùng] Refill THẬT là MỐC CHUẨN MỚI (biết chắc vừa thêm bao
      // nhiêu, không còn là số ước lượng) → XOÁ cờ "nghi ngờ" đã bật bởi lần hao hụt trước đó
      // (nếu có). Từ đây hệ thống tin lại vào công thức cho tới khi có hao hụt mới.
      updates[`refillUncertain.${toLocationId}`] = false;
      t.update(itemRef, updates);
      const txData = {
        itemId, type: 'TRANSFER', qty: Number(qty), fromLocationId, toLocationId,
        resultingFromStock: fromNext, resultingToStock: toNext,
        note: note || '', staff: staff || '',
        createdAt: new Date(C.now()).toISOString(), businessDate: C.businessDate(), status: 'posted', source: _src()
      };
      if (staffEmployeeId) txData.staffEmployeeId = staffEmployeeId;
      if (referenceId) txData.referenceId = referenceId;
      // Chuyển nhiều hơn số hệ thống ghi ở nguồn. Không chặn (nhân viên đã được hỏi
      // lại ở màn Refill), nhưng để lại vết — đây đúng là cách tồn một vị trí tụt
      // xuống âm mà sau đó không ai lần ra nguyên nhân.
      if (fromNext < 0) txData.sourceWentNegative = true;
      t.set(txRef, _st(txData));
    });
    return txRef.id; // 🆕 GĐ4 kế hoạch V3: cho phép nơi gọi ghi resolvedRef trỏ đúng phiếu refill
  }

  // Trừ tồn bán thành phẩm + ghi ledger riêng (xem ghi chú ở phần "Nấu chế biến"
  // về lý do tách collection). Cho phép tồn âm — giống nguyên liệu thô: chặn ở đây
  // sẽ chặn cả việc thanh toán, mà bán hàng không bao giờ được chặn vì lý do kho.
  // [v7] Hai lượt CÙNG txId chạy chồng nhau (bấm đúp / bill gửi lại sau timeout) từng cùng vượt bước kiểm tra sổ rồi cùng trừ RT.
  // Nay: (1) tuần tự hoá theo txId trong cùng máy; (2) transaction ghi sổ đọc lại txRef — nếu máy khác đã ghi thì HOÀN đúng phần vừa phân bổ.
  // [v8] Hoàn phần RT vừa trừ THÊM do lượt trùng txId (máy khác đã ghi sổ trước). Kiểm tra hoàn ĐỦ; chưa đủ → việc phục hồi BỀN
  // (dup_recovery_gieogieo) + cảnh báo, làm lại bằng consume.recoverDuplicates(). kind: 'item' (NL, tem) | 'prep' (BTP, lô).
  const ORDER_CANCEL_COLL = 'order_cancel_marks_gieogieo';
  // [v15] Bill bị xoá: dấu huỷ ghi TRƯỚC khi hoàn kho. Mọi khoản trừ kho gắn bill (referenceId 'bill_…') kiểm dấu này TRONG transaction ghi sổ — khoản đến muộn (worker cũ, thuê hết hạn)
  // thấy dấu thì không ghi sổ và hoàn phần đã phân bổ (cùng cơ chế bù trùng). Hoàn kho đọc sổ SAU khi ghi dấu nên thấy mọi khoản đã commit trước dấu.
  const _isBillRef = r => /^bill_/.test(String(r || ''));
  async function consumeMarkOrderCancelled(orderId, by) {
    await _ueRetryAsync(() => C.fstore.collection(ORDER_CANCEL_COLL).doc(String(orderId)).set(_st({ orderId: String(orderId), at: new Date(C.now()).toISOString(), by: by || '' }), { merge: true }));
    return true;
  }
  const DUP_RECOVERY = 'dup_recovery_gieogieo';
  // [v9] Việc phục hồi: (1) khoản hoàn mang khoá idempotent theo opId NGAY TRÊN node RT (hai lượt chạy chồng / claim bị giành lại không thể cộng đôi);
  // (2) lượt phục hồi giành "thuê" 60 giây trên việc nên lượt khác không chạy chồng; (3) ghi việc lỗi (Firestore) thì giữ hàng đợi cục bộ
  // (bộ nhớ + localStorage) để consume.recoverDuplicates() ghi lại / chạy tiếp — không để mất dấu.
  const DUP_LEASE_MS = 60 * 1000, DUP_LS_PREFIX = 'ue_dup_recovery_gieogieo__';
  const _dupMem = new Map();
  // [v10] Mỗi việc một khoá localStorage RIÊNG (`prefix + opId`): nhiều tab/máy cùng origin không ghi đè danh sách của nhau; chỉ xoá khoá đã lên Firestore thành công.
  function _dupLocalRead() {
    try {
      if (typeof localStorage === 'undefined') return;
      const n = localStorage.length, keys = [];
      for (let i = 0; i < n; i++) { const k = localStorage.key(i); if (k && k.indexOf(DUP_LS_PREFIX) === 0) keys.push(k); }
      keys.forEach(k => { try { const r = JSON.parse(localStorage.getItem(k)); if (r && r.id && !_dupMem.has(r.id)) _dupMem.set(r.id, r); } catch (e) { /* khoá hỏng — bỏ qua */ } });
    } catch (e) { /* không có localStorage */ }
  }
  function _dupLocalPut(rec) { try { if (typeof localStorage !== 'undefined') localStorage.setItem(DUP_LS_PREFIX + rec.id, JSON.stringify(rec)); } catch (e) { /* bỏ qua */ } }
  function _dupLocalDel(id) { try { if (typeof localStorage !== 'undefined') localStorage.removeItem(DUP_LS_PREFIX + id); } catch (e) { /* bỏ qua */ } }
  // Ghi việc lên Firestore (có thử lại); lỗi → giữ cục bộ. Trả true nếu đã lên Firestore.
  async function _dupWrite(rec) {
    try { await _ueRetryAsync(() => C.fstore.collection(DUP_RECOVERY).doc(rec.id).set(_st(rec), { merge: true })); _dupMem.delete(rec.id); _dupLocalDel(rec.id); return true; }
    catch (e) { _dupMem.set(rec.id, rec); _dupLocalPut(rec); console.warn('[UnitEngine] không ghi được việc phục hồi trừ trùng — giữ hàng đợi cục bộ', rec.id, e); return false; }
  }
  async function consumeCompensateDuplicate(kind, id, allocations, txId) {
    if (!allocations || !allocations.length) return { ok: true, appliedQty: 0 };
    const opId = P.key('dup', txId, C.now(), Math.floor(C.random() * 1e9));
    const nowISO = new Date(C.now()).toISOString();
    const rec = { id: opId, kind, itemId: id, txId, allocations, status: 'pending', attempts: 0, createdAt: nowISO, leaseAt: nowISO };
    await _dupWrite(rec);
    return _dupRun(rec);
  }
  async function _dupRun(rec) {
    const coll = rec.kind === 'prep' ? 'prep_batches_gieogieo' : STOCK_CONTAINERS_COLL;
    const attempt = Number(rec.attempts) || 0;
    let rv = null, err = null;
    // claim theo lượt (CAS chống chạy chồng), khoá idempotent theo THAO TÁC (opId) — chạy lại / claim bị giành lại cũng không cộng đôi.
    try { rv = await _ueClaimedReverseAllocations('dupfix_' + rec.id + '_' + attempt, rec.itemId, rec.allocations, coll, 'dupfix_' + rec.id); } catch (e) { err = e; }
    const full = rv && !rv.ambiguous && rv.appliedQty >= rv.totalQty - 1e-6;
    const now = new Date(C.now()).toISOString();
    if (full) {
      await _ueRecomputeCurrentStock(rec.itemId, coll).catch(() => {});
      Object.assign(rec, { status: 'done', doneAt: now, attempts: attempt + 1, appliedQty: rv.appliedQty });
      await _dupWrite(rec);
      return { ok: true, appliedQty: rv.appliedQty };
    }
    // Hoàn được MỘT PHẦN (tem/lô không còn đủ chỗ nhận) hoặc chưa rõ/lỗi: làm lại an toàn (khoá idempotent), tối đa 5 lượt rồi chờ người xử lý.
    const status = attempt + 1 >= 5 ? 'needs_manual' : 'pending';
    Object.assign(rec, { status, attempts: attempt + 1, lastTryAt: now, leaseAt: '', lastError: err ? String(err.message || err) : (rv && rv.ambiguous ? 'claim chưa rõ' : ''), appliedQty: rv ? rv.appliedQty : 0 });
    await _dupWrite(rec);
    await _ueRetryAsync(() => C.fstore.collection('alerts_gieogieo').doc(P.key('dupfix', rec.id)).set(_st({ type: 'duplicate_deduction_unreversed', severity: 'danger', status: 'new', businessDate: C.businessDate(), createdAt: now,
      title: 'Trừ kho trùng chưa hoàn được — ' + (rec.kind === 'prep' ? 'BTP' : 'NL') + ' ' + rec.itemId, itemId: rec.itemId, kind: rec.kind, allocations: rec.allocations, opStatus: status,
      note: 'Cùng một giao dịch bị trừ hai lần; phần trừ thừa chưa hoàn được vào tem/lô. Hệ thống sẽ thử lại (consume.recoverDuplicates); nếu vẫn lỗi, chỉnh tồn tay.' }), { merge: true })).catch(() => {});
    return { ok: false, appliedQty: rv ? rv.appliedQty : 0 };
  }
  async function consumeRecoverDuplicates() {
    _dupLocalRead();
    const recs = new Map();
    try { (await C.fstore.collection(DUP_RECOVERY).where('status', '==', 'pending').get()).docs.forEach(d => recs.set(d.id, Object.assign({ id: d.id }, d.data()))); } catch (e) { console.warn('[UnitEngine] không đọc được việc phục hồi trừ trùng', e); }
    _dupMem.forEach((r, id) => { if (r.status === 'pending' && !recs.has(id)) recs.set(id, r); });
    let done = 0;
    for (const rec of recs.values()) {
      if (C.now() - (_dMs(rec.createdAt) || C.now()) > DUP_MAX_AGE_MS) {        // quá lâu: dấu hoàn bền (90 ngày) không còn đủ chứng minh → chuyển đối soát tay, không tự hoàn
        Object.assign(rec, { status: 'needs_manual', lastError: 'qua_han_tu_phuc_hoi' }); await _dupWrite(rec);
        await C.fstore.collection('alerts_gieogieo').doc(P.key('dupfix', rec.id)).set(_st({ type: 'duplicate_deduction_unreversed', severity: 'danger', status: 'new', businessDate: C.businessDate(), createdAt: new Date(C.now()).toISOString(),
          title: 'Trừ kho trùng quá hạn tự phục hồi — ' + (rec.kind === 'prep' ? 'BTP' : 'NL') + ' ' + rec.itemId, itemId: rec.itemId, kind: rec.kind, allocations: rec.allocations, opStatus: 'needs_manual',
          note: 'Việc nằm chờ quá 60 ngày — không còn chứng minh được đã hoàn hay chưa. Kiểm kê và chỉnh tay.' }), { merge: true }).catch(() => {});
        continue;
      }
      const lease = rec.leaseAt ? C.now() - (_dMs(rec.leaseAt) || 0) : Infinity;
      if (lease < DUP_LEASE_MS) continue;                                // đang có lượt khác xử lý — không chạy chồng
      rec.leaseAt = new Date(C.now()).toISOString();
      if (!(await _dupWrite(rec)) && !_dupMem.has(rec.id)) continue;
      const r = await _dupRun(rec);
      if (r.ok) done++;
    }
    return done;
  }
  const _prepTxChains = new Map();
  async function applyPrepConsumptionPOS(prepId, qty, note, referenceId, businessDate, txId, isBackfillAfterClose) {
    if (!txId) return _applyPrepConsumptionCore(prepId, qty, note, referenceId, businessDate, txId, isBackfillAfterClose);
    const key = prepId + '|' + txId;
    const prev = _prepTxChains.get(key) || Promise.resolve();
    const run = prev.catch(() => {}).then(() => _applyPrepConsumptionCore(prepId, qty, note, referenceId, businessDate, txId, isBackfillAfterClose));
    _prepTxChains.set(key, run);
    try { return await run; } finally { if (_prepTxChains.get(key) === run) _prepTxChains.delete(key); }
  }
  async function _applyPrepConsumptionCore(prepId, qty, note, referenceId, businessDate, txId, isBackfillAfterClose) {
    const prepRef = C.fstore.collection('prep_items_gieogieo').doc(prepId);
    // [BUG "duplicate bill sau timeout có thể trừ kho BTP đúp" — FIX] txId cố định (khi caller
    // truyền, vd orderId+prepId từ applySalesConsumptionPOS) khiến việc gọi lại hàm này cho ĐÚNG
    // orderId đó (bill trùng key sau khi mất ACK — xem confirmPay()/finalizeSplitPay()) tự nhận ra
    // đã ghi rồi, không trừ đúp.
    const txRef = txId ? C.fstore.collection('prep_transactions_gieogieo').doc(txId) : C.fstore.collection('prep_transactions_gieogieo').doc();
    // [BUG "duplicate bill sau timeout vẫn trừ RT đúp" — FIX] Phải kiểm tra ledger đã ghi CHƯA
    // TRƯỚC KHI phân bổ FIFO — nếu allocate() chạy trước rồi mới để bước ghi sổ bên dưới tự nhận
    // ra "đã ghi rồi" và no-op, RT vẫn bị trừ THÊM một lần nữa ở bước allocate dù ledger không hề
    // bị ghi đúp (xem lỗi tương tự vừa vá ở applySalesConsumptionPOS).
    if (txId) {
      // [BUG "pre-check ledger fail-open" — FIX] TRƯỚC ĐÂY: đọc ledger lỗi (mất mạng/timeout, KHÁC
      // hẳn "đọc được và thấy chưa tồn tại") vẫn cho `alreadyDone=false` rồi CHẠY TIẾP FIFO — trong
      // khi "không đọc được" không hề đồng nghĩa "chắc chắn chưa ghi" (ledger có thể ĐÃ commit ở
      // lượt trước, chỉ là lần đọc lại này bị lỗi mạng). Nếu ledger thật ra đã tồn tại mà vẫn chạy
      // FIFO lần nữa, RT bị trừ đúp trong khi bước ghi sổ bên dưới tự nhận ra đã có rồi và no-op —
      // đúng lỗ hổng "lớp txId không tự cứu được" vì txId chỉ bảo vệ được BƯỚC GHI, không bảo vệ
      // được bước ALLOCATE chạy trước nó. Giờ FAIL-CLOSED: không xác minh được thì THÀ DỪNG HẲN
      // (ném lỗi, không trừ gì) còn hơn liều trừ tiếp.
      let txDoc;
      try { txDoc = await txRef.get(); }
      catch (checkErr) { throw new Error('Không xác định được trạng thái ledger BTP — không chạy FIFO: ' + (checkErr.message || checkErr)); }
      if (txDoc.exists) return;
    }
    // [UNIT ENGINE v2] Phân bổ vào đúng lô (RTDB) TRƯỚC khi ghi sổ, để đính kèm breakdown vào
    // transaction (unitAllocations) — cùng cơ chế với nguyên liệu thô, cho phép hoàn NGƯỢC
    // đúng lô lúc xoá đơn (bản cũ chỉ hoàn currentStock aggregate, không hoàn đúng lô — xem
    // _reversePrepConsumptionPOS).
    // [v22 F3] opId = txId: dấu chống lặp trên lô → chạy lại / thử lại cùng txId không trừ lô lần hai.
    const unitAllocations = await unitEngineAllocateConsumption(prepId, Math.abs(qty), 'prep_batches_gieogieo', referenceId ? { type: 'order', id: referenceId, note, businessDate, backfillAfterClose: isBackfillAfterClose, ...(txId ? { opId: txId } : {}) } : undefined)
      .catch(err => { console.warn('[UnitEngine] phân bổ lô BTP lỗi', prepId, err); return []; });
    let cancelledInTx = false;
    let nextAfter = 0;   // tồn sau lượt bán theo số cộng/trừ tạm — âm = bán nhiều hơn tồn các lô
    let dupInTx = false;
    try {
      await C.fstore.runTransaction(async (t) => {
        // Giữ bước kiểm tra sổ trước FIFO. Chỉ đọc đồng thời bên trong giao dịch chốt.
        const [doc,existing,cancelled]=await Promise.all([
          t.get(prepRef),txId?t.get(txRef):null,
          _isBillRef(referenceId)?t.get(C.fstore.collection(ORDER_CANCEL_COLL).doc(String(referenceId))):null
        ]);
        if (!doc.exists) throw new Error('Bán thành phẩm không tồn tại');
        dupInTx = false; cancelledInTx = false;
        if(existing?.exists){dupInTx=true;return;}
        if(cancelled?.exists){cancelledInTx=true;return;}
        const d = doc.data();
        // Có lô thì số tạm này bị recompute bên dưới chốt lại theo tổng lô. KHÔNG có lô nào
        // (bán trước khi nấu lô đầu tiên) → tồn không đổi, khoản bán vào "âm chờ đối chiếu"
        // (untrackedPendingDelta → pendingShortage), đối chiếu ở bước cân BTP cuối ca.
        const next = unitAllocations.length ? (Number(d.currentStock) || 0) - Math.abs(qty) : (Number(d.currentStock) || 0);
        nextAfter = next;
        const updates = { currentStock: next, updatedAt: new Date(C.now()).toISOString() };
        if (!unitAllocations.length) updates.untrackedPendingDelta = C.FieldValue.increment(-Math.abs(qty));
        t.update(prepRef, updates);
        t.set(txRef, _st({
          prepId, prepCode: d.code || '', prepName: d.name || '', unit: d.unit || '',
          type: 'CONSUMPTION', qty: -Math.abs(qty), resultingStock: next,
          note: note || '', referenceId: referenceId || null,
          createdAt: new Date(C.now()).toISOString(), businessDate: businessDate || C.businessDate(), source: _src(),
          ...(unitAllocations.length ? { unitAllocations } : {}),
          ...(isBackfillAfterClose ? { backfillAfterClose: true } : {})
        }));
      });
      if (cancelledInTx) {
        let compensated = true;
        if (unitAllocations.length) {
          try { compensated = (await consumeCompensateDuplicate('prep', prepId, unitAllocations, txId || ('cancel_' + referenceId))).ok; }
          catch (revErr) { compensated = false; console.error('[UnitEngine] hoàn phần trừ muộn của bill đã xoá lỗi', prepId, revErr); }
        }
        return { unitAllocations: [], cancelled: true, compensated };
      }
      if (dupInTx) {
        // Giao dịch này đã được ghi bởi lượt khác: hoàn đúng phần RT vừa trừ thêm (không trừ đôi), không ghi sổ lần nữa.
        let compensated = true;
        // [v22 F3] Phân bổ có dấu chống lặp = chính phần trừ của dòng sổ đã ghi (không phải trừ thêm) → không bù.
        if (unitAllocations.length && !unitAllocations.opMarked) {
          try { compensated = (await consumeCompensateDuplicate('prep', prepId, unitAllocations, txId)).ok; }
          catch (revErr) { compensated = false; console.error('[UnitEngine] hoàn phần trừ trùng (cùng txId) lỗi', prepId, revErr); }
        }
        return { unitAllocations: [], duplicate: true, compensated };
      }
      // [MỚI] Trả allocations ra ngoài — applySalesConsumptionPOS() dùng để ghép stockTrace
      // (đường truy xuất bill → tem/lô), không đổi hành vi cũ (trước đây không ai đọc giá trị
      // trả về của hàm này).
      // [v6] Bán nhiều hơn lô đang có (lô đi âm / không đủ lô / không có lô) → PHẢI suy tồn ngay để tồn không âm và khoản thiếu hiện vào
      // "âm chờ đối chiếu" — trước đây `return` đặt trước bước suy tồn phía dưới nên nhánh thành công không bao giờ chạy tới.
      // Bán đủ lô thì giữ nguyên (không thêm lượt đọc nào trên đường bán).
      const allocatedQty = unitAllocations.reduce((s, a) => s + (Number(a.qty) || 0), 0);
      if (!unitAllocations.length || allocatedQty + 1e-6 < Math.abs(qty) || nextAfter < -1e-6) await _ueRecomputeCurrentStock(prepId, 'prep_batches_gieogieo').catch(() => {});
      return { unitAllocations };
    } catch (err) {
      // [BUG "RT trừ nhưng ledger fail — mất tồn" — FIX] Trước đây transaction ghi sổ này không
      // có try/catch: lỗi thì lô đã bị unitEngineAllocateConsumption() trừ ở RT rồi mà không ai
      // hoàn lại — mất tồn thật, không chỉ là log lỗi. Hoàn thẳng allocations đã phân bổ (đang
      // có sẵn trong tay, không cần dò ledger) rồi mới throw lại để caller biết dòng này lỗi.
      // Trước khi hoàn: đọc lại CHÍNH txRef đã tạo id sẵn ở trên — promise có thể reject vì mất
      // gói ack dù Firestore đã commit thật; nếu doc đó THẬT SỰ tồn tại thì transaction đã thành
      // công, tuyệt đối không được hoàn allocations (sẽ hoàn nhầm một giao dịch đã ghi sổ đúng).
      if (unitAllocations.length) {
        let actuallyCommitted = false;
        try { actuallyCommitted = (await txRef.get()).exists; }
        catch (checkErr) { console.warn('[UnitEngine] không kiểm tra lại được ledger BTP, KHÔNG hoàn để tránh hoàn nhầm', prepId, checkErr); actuallyCommitted = true; }
        if (!actuallyCommitted) {
          try {
            const rv = await unitEngineReverseAllocations(prepId, unitAllocations, 'prep_batches_gieogieo');
            if (rv.appliedQty >= rv.totalQty - 1e-6) await _ueRecomputeCurrentStock(prepId, 'prep_batches_gieogieo').catch(() => {});
          } catch (revErr) { console.error('[UnitEngine] hoàn allocations sau khi ghi sổ BTP lỗi cũng lỗi luôn', prepId, revErr); }
        }
      }
      throw err;
    }
    // Luôn chốt lại tồn + pendingShortage theo tổng lô (kể cả khi không có lô nào — để khoản
    // âm chờ đối chiếu hiện ra ngay).
    await _ueRecomputeCurrentStock(prepId, 'prep_batches_gieogieo').catch(() => {});
  }

  // ════════════════════════ E3 — HOÀN KHO KHI XOÁ BILL (chép từ posgieo.html) ════════════════════════
  // POS và Quản lý cùng gọi (consume.reverseOrder) — một cơ chế claim, một id dòng sổ hoàn.
  // ============================================================
  // [FIX] HOÀN KHO KHI XOÁ ĐƠN
  //
  // Lỗi cũ: delOrderConfirm() chỉ xoá bill khỏi RTDB. Nguyên liệu đã bị
  // applySalesConsumptionPOS() trừ vẫn mất vĩnh viễn → xoá vài đơn mỗi tháng là số
  // liệu kho lệch dần mà không tìm ra nguyên nhân.
  //
  // Vì sao viết hàm RIÊNG thay vì gọi applyStockTransactionPOS với qty dương:
  // hàm đó khi gặp type 'CONSUMPTION' luôn CỘNG DỒN `unrefilledConsumption` theo
  // TRỊ TUYỆT ĐỐI của qty — nên nếu hoàn kho bằng qty dương, bộ đếm "đã bán bao
  // nhiêu chưa refill" sẽ TĂNG thay vì giảm, làm cảnh báo refill sai hoàn toàn.
  // Ở đây phải TRỪ ngược bộ đếm đó (chặn sàn 0).
  //
  // Ledger: vẫn ghi type 'CONSUMPTION' nhưng qty DƯƠNG (tiêu hao âm = hoàn lại) để
  // tổng cộng dồn ledger tự ra đúng tồn kho, và giao dịch vẫn nằm đúng nhóm nghiệp
  // vụ nó sinh ra — không tạo type mới mà Management App chưa biết đọc.
  //
  // GIỚI HẠN CÓ CHỦ ĐÍCH: chỉ hoàn KHO. KHÔNG hoàn stamp/điểm đã tích và KHÔNG trả
  // lại voucher đã đánh dấu dùng — vì stamp có thể đã quy đổi thành ly miễn phí và
  // khách có thể đã dùng, đảo ngược tự động sẽ tạo sai lệch khó lần hơn. Hai việc
  // đó cần Quản lý xử lý tay trên Management App.
  // ============================================================
  // [BUG "xoá bill không await reverse" — FIX] Trả về { ok, failedCount } thay vì chỉ tự toast —
  // caller (delOrderConfirm) giờ AWAIT hàm này trước khi xoá bill khỏi RTDB, nên cần biết kết
  // quả thật để quyết định thông báo gì, không còn tự ý toast từ bên trong (tránh chồng toast).
  // Lượng + tem/lô CÒN PHẢI HOÀN của từng món khi xoá cả đơn = đã trừ − đã hoàn một phần trước đó.
  // Tem/lô: trừ theo reversedAllocations của các lượt hoàn trước; dòng hoàn cũ không lưu tem thì
  // co tỷ lệ allocations về đúng lượng ròng để không cộng vào tem nhiều hơn lượng cần hoàn.
  function prepareOrderReversalNetPOS(orderId, docs, idField, allocField, sep) {
    const gross = {}, back = {}, allocs = {}, backAlloc = {}, daHoanCu = new Set();
    docs.forEach(d => {
      const t = d.data(), k = t[idField];
      // [Sửa lỗi 2] Món đã được hoàn theo cách CŨ (Quản lý trước đây ghi ADJUSTMENT + reversal:true, id
      // ngẫu nhiên) → bỏ qua đúng món đó, không hoàn lần hai (như daHoanCu của bản Quản lý cũ).
      if (k && t.reversal === true && t.type === 'ADJUSTMENT' && !t.voided) { daHoanCu.add(k); return; }
      if (!k || t.type !== 'CONSUMPTION' || t.backfillNoStockEffect || t.voided) return;
      if (t.reversal === true) {
        if (d.id === 'reversal_' + orderId + sep + k) return;       // chính lượt xoá cả đơn
        // NL có tem mà lượt hoàn trước chỉ vào tem được một phần (outsideTem): phần chưa vào tem
        // chỉ là dòng Sổ lệch, tồn (= tổng mã) chưa hề nhận lại → lượt này vẫn phải hoàn phần đó.
        const daVao = t.outsideTem ? (Number(t.appliedToUnitsQty) || 0) : Math.abs(Number(t.qty) || 0);
        back[k] = (back[k] || 0) + daVao;
        (t.reversedAllocations || []).forEach(a => { const c = a.containerId || a.unitId; backAlloc[k + '|' + c] = (backAlloc[k + '|' + c] || 0) + (Number(a.qty) || 0); });
        return;
      }
      if (!(Number(t.qty) < 0)) return;
      gross[k] = (gross[k] || 0) + Math.abs(Number(t.qty) || 0);
      if (Array.isArray(t[allocField])) allocs[k] = (allocs[k] || []).concat(t[allocField]);
      // [v22 F2] Khoản bán ngoài tem đã được tem mở sau gánh → hoàn về đúng tem đó (như phân bổ FIFO).
      if (allocField === 'fifoAllocations' && Array.isArray(t.absorbedAllocations)) allocs[k] = (allocs[k] || []).concat(t.absorbedAllocations);
    });
    const qty = {};
    Object.keys(gross).forEach(k => {
      const n = round2(gross[k] - (back[k] || 0));
      if (n > 0.005) qty[k] = n;
      const list = [];
      const byC = {};
      (allocs[k] || []).forEach(a => { const c = a.containerId || a.unitId; byC[c] = (byC[c] || 0) + (Number(a.qty) || 0); });
      Object.keys(byC).forEach(c => { const q = byC[c] - (backAlloc[k + '|' + c] || 0); if (q > 0.005) list.push({ containerId: c, qty: q }); });
      const tong = list.reduce((a, x) => a + x.qty, 0);
      const f = tong > (qty[k] || 0) && tong > 0 ? (qty[k] || 0) / tong : 1;
      allocs[k] = qty[k] ? list.map(x => ({ containerId: x.containerId, qty: round2(x.qty * f) })).filter(x => x.qty > 0) : [];
    });
    daHoanCu.forEach(k => { delete qty[k]; });
    Object.keys(allocs).forEach(k => { if (!qty[k]) delete allocs[k]; });
    return { qty, allocs, gross, daHoanCu: [...daHoanCu] };
  }

  async function reverseSalesConsumptionPOS(order, orderId) {
    try {
      // [v16] Xoá bill (POS và Quản lý cùng đi qua đây): ghi DẤU HUỶ bill TRƯỚC khi đọc sổ để hoàn — khoản trừ/hoàn gắn bill đến muộn (worker bổ sung topping…) thấy dấu và bị bỏ/bù.
      if (_isBillRef(orderId)) await consumeMarkOrderCancelled(orderId, 'reverseSales');
      // [FIX #C — "hoàn đơn tính lại công thức thay vì đọc ledger gốc"] TRƯỚC ĐÂY hàm này gọi
      // computeConsumptionForOrder() để TÍNH LẠI tiêu hao theo công thức HIỆN TẠI rồi hoàn theo
      // số đó — sai ở 3 tình huống có thật, đúng loại bug mà _reversePrepBatchInputsPOS() (hoàn
      // mẻ BTP) đã tự vá từ trước bằng cách đọc ledger gốc thay vì tính lại (xem chú thích của
      // hàm đó): (1) Quản lý sửa định mức món GIỮA lúc bán và lúc xoá đơn — hoàn theo số MỚI
      // trong khi ledger ghi số CŨ, kho dư/hụt đúng phần chênh; (2) lúc bán bị chặn sàn 0 ở
      // locationStock (quầy pha) nên số trừ THẬT ít hơn định mức — hoàn theo định mức tự sinh
      // thêm hàng từ không khí; (3) một nguyên liệu bị XOÁ KHỎI công thức sau khi bán — tính lại
      // sẽ không còn thấy id đó để hoàn, mất dấu vĩnh viễn dù ledger vẫn còn dòng CONSUMPTION.
      // Giờ đọc thẳng đúng những dòng CONSUMPTION (chưa reversal) mà chính đơn này đã ghi lúc
      // bán — không cần biết công thức hiện tại là gì nữa.
      const [stockSnap, prepSnap] = await Promise.all([
        C.fstore.collection('stock_transactions_gieogieo').where('referenceId', '==', orderId).get(),
        C.fstore.collection('prep_transactions_gieogieo').where('referenceId', '==', orderId).get()
      ]);
      // Tính RÒNG: tổng đã trừ của đơn (bán + thêm topping) TRỪ ĐI những gì đã hoàn một phần trước
      // đó (bớt topping khi sửa đơn). Trước đây lấy tổng gộp → hoàn thừa; hoặc lượt bớt topping
      // dùng chung id nên lượt này bỏ qua cả món → hoàn thiếu. Dòng hoàn của CHÍNH lượt xoá cả
      // đơn (id reversal_{đơn}_...) không trừ — nó đã có thì hàm hoàn tự bỏ qua (idempotent).
      const net = prepareOrderReversalNetPOS(orderId, stockSnap.docs, 'itemId', 'fifoAllocations', '_ing_');
      const agg = net.qty, fifoMap = net.allocs, locBackMap = {};
      // [Sửa lỗi 3] Trả tồn QUẦY về ĐÚNG vị trí đã trừ lúc bán (locDeductedAt trên từng dòng), không theo
      // quy tắc châm hiện tại (có thể đã đổi, hoặc chưa nạp). Dòng cũ không có locDeductedAt → khoá ''
      // = vị trí theo quy tắc hiện tại (như trước).
      stockSnap.forEach(d => {
        const t = d.data();
        if (t.reversal === true || t.type !== 'CONSUMPTION' || !(Number(t.qty) < 0) || t.backfillNoStockEffect || t.voided) return;
        if (typeof t.locDeducted !== 'number') return;
        const m = locBackMap[t.itemId] || (locBackMap[t.itemId] = {});
        const loc = t.locDeductedAt || '';
        m[loc] = (m[loc] || 0) + t.locDeducted;
      });
      Object.keys(locBackMap).forEach(k => {
        const f = net.gross[k] > 0 ? (agg[k] || 0) / net.gross[k] : 0;
        Object.keys(locBackMap[k]).forEach(loc => { locBackMap[k][loc] = round2(locBackMap[k][loc] * f); });
      });
      const pnet = prepareOrderReversalNetPOS(orderId, prepSnap.docs, 'prepId', 'unitAllocations', '_prep_');
      const prepAgg = pnet.qty, prepUnitAllocMap = pnet.allocs;
      const note = 'Hoàn kho do ' + (C.app === 'quanly' ? 'Quản lý ' : '') + 'XOÁ ĐƠN' + (order && order.billCode ? ' — ' + order.billCode : '');
      const ingredientIds = Object.keys(agg);
      const prepIds = Object.keys(prepAgg);
      if (!ingredientIds.length && !prepIds.length) return { ok: true, failedCount: 0, ingredients: 0, preps: 0 };
      const results = await Promise.allSettled([
        ...ingredientIds.map(ingId => _reverseIngredientConsumptionPOS(ingId, agg[ingId], note, orderId, locBackMap[ingId], fifoMap[ingId])),
        ...prepIds.map(pid => _reversePrepConsumptionPOS(pid, prepAgg[pid], note, orderId, prepUnitAllocMap[pid]))
      ]);
      const failed = results.filter(r => r.status === 'rejected');
      const busy = failed.filter(f => f.reason && f.reason.code === 'REVERSAL_BUSY').length;
      if (failed.length) {
        console.warn('[Hoàn kho] Một số nguyên liệu hoàn thất bại:', failed.map(f => f.reason));
        // Cảnh báo BỀN vào Hộp thư (khác toast thoáng qua) — Quản lý chắc chắn thấy lại được dù
        // không kịp đọc toast, orderId vẫn tra được từ ledger dù bill đã bị xoá khỏi RTDB.
        // [Sửa lỗi 1] Chỉ "đang có lượt khác giữ tem" thì không phải lỗi — bill giữ nguyên, xoá lại sau.
        if (failed.length > busy) _ueWarnReverseFailed(orderId, order && order.billCode, failed.length - busy).catch(() => {});
      }
      C.hooks.fifoChanged().catch(() => {}); // xoá đơn có thể vừa "mở lại" phần tem chưa thật sự cạn
      const message = busy ? _ueReversalBusy().message : (failed.length ? String((failed[0].reason && failed[0].reason.message) || failed[0].reason) : '');
      // [Sửa lỗi B] Chỉ đánh dấu trace đã hoàn khi hoàn XONG hết — lỗi thì bill được giữ để xoá lại.
      if (failed.length) return { ok: false, failedCount: failed.length, busy, message, ingredients: ingredientIds.length, preps: prepIds.length };
      // [MỚI — Tuần 4 truy xuất] order_stock_traces_gieogieo (xem applySalesConsumptionPOS) đóng
      // băng allocations tại THỜI ĐIỂM BÁN — hoàn kho ở trên không hề sửa lại field đó, nên nếu
      // không đánh dấu, Bill ↔ Tem sẽ mãi mãi nói "bill này lấy từ tem X" dù đã hoàn/xoá thật.
      // Không xoá doc (vẫn còn giá trị lịch sử — "lúc bán từng lấy từ tem nào"), chỉ gắn cờ để
      // màn tra cứu biết KHÔNG còn hiệu lực với tồn kho hiện tại.
      await _ueMarkTraceReversed(orderId, { reversePartialFailure: false });
      return { ok: true, failedCount: 0, ingredients: ingredientIds.length, preps: prepIds.length };
    } catch (err) {
      console.warn('[Hoàn kho] reverseSalesConsumptionPOS lỗi:', err);
      _ueWarnReverseFailed(orderId, order && order.billCode, null).catch(() => {});
      return { ok: false, failedCount: null, message: String((err && err.message) || err) };
    }
  }

  // [BUG FIX — "xoá bill bổ sung trước kết ca lại CỘNG ẢO tồn kho"] applyBackfillConsumptionNoStock
  // Effect() (xem hàm đó) CỐ Ý không đụng currentStock/RT — bill dạng này chưa từng lấy hàng thật
  // ra khỏi kho theo Unit Engine, ledger chỉ ghi để đúng doanh thu/giá vốn NGÀY đó. Trước đây
  // delOrderConfirm() xoá MỌI bill đều gọi thẳng reverseSalesConsumptionPOS() — hàm đó tính lại
  // tiêu hao theo công thức rồi CỘNG THẲNG vào currentStock/RT, coi như "hoàn" một lượng hàng
  // CHƯA TỪNG bị trừ. Mỗi lần xoá một bill bổ sung kiểu này, kho ảo tăng lên đúng bằng công thức
  // của bill đó — sai theo chiều ngược hẳn với lỗi gốc mà tính năng backfill sinh ra để sửa.
  // Sửa: chỉ đánh dấu 'voided' lên đúng những dòng ledger backfillNoStockEffect của bill này
  // (không tạo giao dịch hoàn nào, vì có gì đâu mà hoàn) và gắn cờ reversed lên order_stock_traces.
  function _ueMarkTraceReversed(orderId, extra) {
    return C.fstore.collection('order_stock_traces_gieogieo').doc(orderId).set(_st({
      reversed: true, reversedAt: new Date(C.now()).toISOString(), ...(extra || {})
    }), { merge: true }).catch(err => console.warn('[stockTrace] đánh dấu reversed lỗi', orderId, err));
  }

  // opts.markTrace === false: KHÔNG đánh dấu trace (reverseOrder tự đánh dấu sau khi hoàn kho xong).
  async function _voidBackfillConsumptionPOS(orderId, opts) {
    try {
      const [stockSnap, prepSnap] = await Promise.all([
        C.fstore.collection('stock_transactions_gieogieo').where('referenceId', '==', orderId).get(),
        C.fstore.collection('prep_transactions_gieogieo').where('referenceId', '==', orderId).get()
      ]);
      const nowISO = new Date(C.now()).toISOString();
      const jobs = [];
      stockSnap.forEach(d => { if (d.data().backfillNoStockEffect) jobs.push(d.ref.update({ voided: true, voidedAt: nowISO, voidedReason: 'Bill bị xoá' })); });
      prepSnap.forEach(d => { if (d.data().backfillNoStockEffect) jobs.push(d.ref.update({ voided: true, voidedAt: nowISO, voidedReason: 'Bill bị xoá' })); });
      const results = await Promise.allSettled(jobs);
      const failedCount = results.filter(r => r.status === 'rejected').length;
      // [Sửa lỗi B] Trace chỉ đánh dấu sau khi huỷ dòng sổ xong hết.
      if (!failedCount && !(opts && opts.markTrace === false)) await _ueMarkTraceReversed(orderId);
      return { ok: failedCount === 0, failedCount };
    } catch (err) {
      // KHÔNG đụng currentStock/RT dù lỗi ở đây — bill xoá vẫn an toàn, chỉ là dòng ledger có thể
      // còn hiện trong báo cáo giá vốn ngày đó dù bill đã mất, đối soát tay nếu cần.
      console.warn('[Hoàn kho] _voidBackfillConsumptionPOS lỗi (không ảnh hưởng tồn kho):', err);
      return { ok: false, failedCount: null };
    }
  }

  // [BUG "xoá bill không await reverse" — FIX một phần] Cảnh báo BỀN (khác toast thoáng qua) khi
  // hoàn kho do xoá đơn thất bại một phần/toàn phần — orderId vẫn tra được từ
  // stock_transactions_gieogieo/prep_transactions_gieogieo (referenceId) dù bill đã bị xoá khỏi
  // RTDB, nên Quản lý vẫn đối soát lại được dù không kịp thấy toast.
  async function _ueWarnReverseFailed(orderId, billCode, failedCount) {
    try {
      await C.fstore.collection('alerts_gieogieo').add(_st({
        type: 'bill_delete_reverse_failed', severity: 'danger', status: 'new',
        businessDate: C.businessDate(), createdAt: new Date(C.now()).toISOString(),
        title: 'Xoá bill ' + (billCode || orderId) + ' nhưng hoàn kho ' + (failedCount ? 'lỗi ' + failedCount + ' dòng' : 'lỗi hoàn toàn'),
        orderId, billCode: billCode || '',
        note: 'Bill đã bị xoá khỏi hệ thống nhưng kho có thể chưa được hoàn đúng — đối soát bằng kiểm kê hoặc tra sổ theo referenceId=' + orderId
      }));
    } catch (err) { console.warn('[UnitEngine] ghi cảnh báo bill_delete_reverse_failed lỗi', orderId, err); }
  }

  // opKey (tuỳ chọn): khoá của RIÊNG lượt hoàn này, dùng cho id dòng sổ + claim. Mặc định =
  // referenceId (xoá cả đơn / huỷ mẻ). Hoàn MỘT PHẦN (bớt topping khi sửa đơn) phải truyền khoá
  // riêng — dùng chung id với lượt xoá cả đơn thì lượt xoá sau thấy "đã hoàn" và bỏ qua cả món.
  // [Sửa lỗi 3] Kế hoạch trả tồn QUẦY khi hoàn: { vị trí: { add: cộng lại locationStock, unref: trừ bộ đếm chờ refill } }.
  // locBack: {vị trí: lượng} (đúng nơi đã trừ — khoá '' = dòng cũ không ghi vị trí → theo quy tắc hiện tại),
  // hoặc số (bản cũ: số đã trừ ở vị trí theo quy tắc hiện tại), hoặc không có (trả đủ `back` theo quy tắc).
  function _ueLocBackPlan(locBack, back, rule) {
    const dest = rule && rule.destLocationId;
    const src = {};
    if (locBack && typeof locBack === 'object') {
      Object.keys(locBack).forEach(k => {
        const loc = k || dest; if (!loc) return;   // dòng cũ + không còn quy tắc: như trước, bỏ qua quầy
        src[loc] = (src[loc] || 0) + Math.max(0, Number(locBack[k]) || 0);
      });
    } else if (dest) src[dest] = typeof locBack === 'number' ? Math.max(0, locBack) : back;
    const locs = Object.keys(src), tong = locs.reduce((a, l) => a + src[l], 0);
    const plan = {};
    // Bộ đếm chờ refill: trừ đủ `back`, chia theo tỷ lệ lượng đã trừ ở từng vị trí (thường chỉ 1 vị trí).
    locs.forEach(l => { plan[l] = { add: src[l], unref: tong > 0 ? back * src[l] / tong : back / locs.length }; });
    return plan;
  }

  // [v16] Hoàn do SỬA topping (opKey) của bill đã bị huỷ: bỏ qua (khác "hoàn để xoá bill" — gọi không opKey). Đọc dấu lỗi → ném (không biết thì không hoàn).
  async function _orderCancelledCheck(orderId) { return (await C.fstore.collection(ORDER_CANCEL_COLL).doc(String(orderId)).get()).exists; }
  async function _reverseIngredientConsumptionPOS(itemId, consumedQty, note, referenceId, locBack, fifoAllocations, atomicScanned, opKey) {
    const revKey = opKey || referenceId || 'norefid';
    const back = Math.abs(Number(consumedQty) || 0);
    if (!back) return;
    if (opKey && _isBillRef(referenceId) && await _orderCancelledCheck(referenceId)) return;
    // [BUG#3 FIX] Hoàn NGƯỢC đúng phần đã phân bổ FIFO cho (các) tem lúc trừ — đọc thẳng từ
    // breakdown đã lưu trên giao dịch gốc, không tính lại nên chính xác dù đã có xen lẫn
    // giao dịch khác giữa chừng. Trước đây KHÔNG await bước này (coi currentStock cộng/trừ
    // độc lập bên dưới mới là số quyết định) — giờ currentStock phải SUY RA từ tổng unit nên
    // phải await xong bước hoàn vào tem TRƯỚC mới biết tổng mới; lỗi ở bước này thì rơi về
    // cộng/trừ currentStock trực tiếp như cũ (transaction bên dưới), không chặn hoàn kho.
    let unitsTouched = false, claim = null;
    let appliedQty = 0; // phần đã hoàn được vào tem — phần còn lại mới là "hoàn ngoài tem"
    if (fifoAllocations && fifoAllocations.length) {
      try {
        // [BUG "hoàn Unit trước, ghi ledger sau → retry hoàn đôi" — FIX] claimId cố định theo
        // (referenceId + itemId) — bấm lại xoá đơn/huỷ mẻ sau khi bước ghi ledger reversal bên
        // dưới lỗi thật sẽ KHÔNG cộng RT lần 2, chỉ ghi nốt phần ledger còn thiếu.
        claim = await _ueClaimedReverseAllocations(revKey + '_ing_' + itemId, itemId, fifoAllocations);
        // Chỉ tin suy từ unit khi ÁP DỤNG ĐỦ 100% — thiếu 1 phần (transaction lỗi, hoặc không
        // còn tem nào để hoàn vào) mà vẫn suy từ unit sẽ làm đúng phần thiếu đó biến mất (xem
        // chú thích unitEngineReverseAllocations).
        unitsTouched = claim.appliedQty >= claim.totalQty - 1e-6;
        appliedQty = Number(claim.appliedQty) || 0;
      } catch (err) {
        // NL đang khoá cân: dừng hẳn (không ghi dòng "hoàn ngoài tem") để bill được giữ và hoàn lại sau.
        if (err && err.code === 'PREP_LOCKED') throw err;
        console.warn('[FIFO] hoàn phân bổ lỗi:', err);
      }
    }
    // [Sửa lỗi 1] ambiguous (lượt khác đang giữ claim / giành claim lỗi mạng): KHÔNG biết tem đã được
    // hoàn chưa → dừng, không ghi dòng hoàn. Trước đây coi như đã hoàn rồi ghi dòng hoàn → bill bị xoá
    // mà tem có thể chưa được cộng lại. Bill giữ nguyên; xoá lại sau 2 phút (claim quá hạn thì giành lại).
    if (claim && claim.ambiguous) throw _ueReversalBusy();
    // [FIX cùng đợt "KIT bột sữa/Sữa gạo âm ảo"] atomicScanned=true → khoản trừ gốc KHÔNG hề đi
    // qua RTDB (fifoAllocations rỗng là bình thường, không phải "không có tem nào"). Tem thật SẼ
    // được _reverseAtomicContainerFinish() trả về 'sealed' + tự recompute riêng — nhưng bước đó
    // (BƯỚC 3.5) chạy SAU hàm này (BƯỚC 3), nên KHÔNG dùng unitsTouched=true ở đây (sẽ recompute
    // sớm, lúc tem vẫn còn 'finished', hụt mất đúng phần chưa kịp trả). Chỉ cần coi khoản này
    // đã có tem lo (không ghi Sổ lệch "hoàn ngoài tem").
    const coveredByTem = unitsTouched || atomicScanned;
    const itemRef = C.fstore.collection('inventory_items_gieogieo').doc(itemId);
    // [BUG "xoá đơn bấm lại sau khi xoá RTDB lỗi → hoàn đúp" — FIX] TRƯỚC ĐÂY id tự sinh ngẫu
    // nhiên: delOrderConfirm() cố ý cho bấm lại khi bước xoá bill khỏi RTDB lỗi (hoàn kho lúc đó
    // ĐÃ chạy xong rồi) — comment cũ ở delOrderConfirm tưởng _loadLocDeductedForOrderPOS() lọc bỏ
    // dòng reversal là đủ để không cộng dồn, nhưng đó chỉ là lọc dữ liệu ĐẦU VÀO (không tính lại số
    // cần hoàn 2 lần), KHÔNG chặn được bước ghi bên dưới tự chạy lại — currentStock/ledger vẫn bị
    // cộng thêm `back` một lần nữa. Giờ id CỐ ĐỊNH theo (referenceId + itemId): bấm lại đọc trúng
    // đúng dòng đã ghi, tự bỏ qua, không cộng đúp.
    const txRef = C.fstore.collection('stock_transactions_gieogieo').doc('reversal_' + revKey + '_ing_' + itemId);
    const locPlan = _ueLocBackPlan(locBack, back, C.getRefillRule(itemId));
    let revOutside = null; // [TEM = SỰ THẬT] hoàn ngoài tem → ghi Sổ lệch sau transaction
    let revTemNL = false;
    await C.fstore.runTransaction(async (t) => {
      revOutside = null;
      const itemDoc = await t.get(itemRef);
      if (!itemDoc.exists) throw new Error('Nguyên liệu không tồn tại (có thể vừa bị xoá)');
      const existingTx = await t.get(txRef);
      if (existingTx.exists) return; // đã hoàn ở lượt trước rồi (bấm lại) — không cộng đúp
      const itemData = itemDoc.data();
      // [TEM = SỰ THẬT] Món có tem: tồn chỉ đổi qua tem. Không hoàn được vào tem nào thì KHÔNG
      // cộng thẳng tồn (khoản trừ gốc ngoài tem cũng đã không trừ vào tồn) — ghi Sổ lệch.
      const temNL = isTemTrackedNL(itemData);
      revTemNL = temNL;
      if (temNL && !coveredByTem) revOutside = { itemName: itemData.name || '', unit: itemData.unit || '' };
      const next = temNL ? (Number(itemData.currentStock) || 0) : (Number(itemData.currentStock) || 0) + back;
      const updates = { currentStock: next, updatedAt: new Date(C.now()).toISOString() };
      Object.keys(locPlan).forEach(loc => {
        // TRỪ ngược bộ đếm "đã tiêu hao chưa refill", chặn sàn 0 để không âm khi đơn
        // bị xoá sau một lần Refill đã reset bộ đếm.
        const prev = Number((itemData.unrefilledConsumption || {})[loc]) || 0;
        updates[`unrefilledConsumption.${loc}`] = Math.max(0, round2(prev - locPlan[loc].unref));
        // [FIX BUG A] Hoàn luôn tồn tại QUẦY — phải đối xứng với việc bán hàng đã trừ locationStock.
        const prevLoc = Number((itemData.locationStock || {})[loc]) || 0;
        updates[`locationStock.${loc}`] = round2(prevLoc + locPlan[loc].add);
      });
      t.update(itemRef, updates);
      t.set(txRef, _st({
        itemId, type: 'CONSUMPTION', qty: back, resultingStock: next,
        note: note || '', staff: C.app === 'quanly' ? 'Quản lý' : '', reversal: true, reversedOrderId: referenceId || null,
        createdAt: new Date(C.now()).toISOString(), businessDate: C.businessDate(), status: 'posted', source: _src(),
        // [Chốt semantics] Đánh dấu rõ hoàn này có thật sự vào đúng tem/lô hay chỉ cộng thẳng
        // currentStock (không có tem nào nhận) — 'full' vs 'untracked', không để trông giống
        // một lượt hoàn bình thường đã xong xuôi hoàn toàn khi thực ra là ngoại lệ. atomicScanned
        // xem như 'full' (tem thật sẽ được BƯỚC 3.5 hoàn riêng), dù chưa recompute ngay tại đây.
        reversalCoverage: coveredByTem ? 'full' : 'untracked',
        ...(revOutside ? { outsideTem: true } : {}),
        // Tem ĐÃ hoàn thật trong lượt này — lượt xoá cả đơn sau đó trừ ra, không hoàn trùng vào tem.
        // Chỉ lưu khi hoàn ĐỦ (hoàn thiếu thì không biết tem nào đã nhận); appliedToUnitsQty = lượng
        // thật sự vào tem — phần còn lại chưa vào tem nào nên lượt xoá cả đơn vẫn phải hoàn nó.
        ...(coveredByTem && fifoAllocations && fifoAllocations.length ? { reversedAllocations: fifoAllocations } : {}),
        ...(revTemNL ? { appliedToUnitsQty: coveredByTem ? back : round2(appliedQty) } : {}),
        ...(referenceId ? { referenceId } : {})
      }));
    });
    if (revOutside) {
      await logStockAnomalyPOS('rev_' + txRef.id, {
        itemId, itemName: revOutside.itemName, unit: revOutside.unit, qty: round2(Math.max(0, back - appliedQty)),
        kind: 'reversal_outside_tem', txType: 'CONSUMPTION', note, referenceId
      });
    }
    // Món có tem: tồn luôn chốt lại theo tổng mã (kể cả khi hoàn vào tem chỉ được một phần).
    // atomicScanned thì để BƯỚC 3.5 (_reverseAtomicContainerFinish) tự chốt sau khi trả tem.
    if (unitsTouched || (revTemNL && !atomicScanned)) {
      await _ueRecomputeCurrentStock(itemId, STOCK_CONTAINERS_COLL).catch(() => {});
    }
  }

  async function _reversePrepConsumptionPOS(prepId, consumedQty, note, referenceId, unitAllocations, opKey) {
    const revKey = opKey || referenceId || 'norefid';   // xem _reverseIngredientConsumptionPOS
    const back = Math.abs(Number(consumedQty) || 0);
    if (!back) return;
    if (opKey && _isBillRef(referenceId) && await _orderCancelledCheck(referenceId)) return;
    // [BUG#3 FIX] Hoàn NGƯỢC đúng lô đã trừ lúc tiêu thụ — bản cũ chỉ hoàn currentStock
    // aggregate, không hoàn đúng qtyRemaining của lô đã bị trừ. Trước đây KHÔNG await bước
    // này — giờ currentStock phải SUY RA từ tổng lô nên phải await xong mới biết tổng mới;
    // lỗi thì rơi về cộng/trừ trực tiếp như cũ (transaction bên dưới).
    let unitsTouched = false, claim = null;
    let appliedQty = 0;
    if (unitAllocations && unitAllocations.length) {
      try {
        // [BUG "hoàn Unit trước, ghi ledger sau → retry hoàn đôi" — FIX] claimId cố định theo
        // (referenceId + prepId), cùng cơ chế với hoàn nguyên liệu ở trên.
        claim = await _ueClaimedReverseAllocations(revKey + '_prep_' + prepId, prepId, unitAllocations, 'prep_batches_gieogieo');
        unitsTouched = claim.appliedQty >= claim.totalQty - 1e-6;
        appliedQty = Number(claim.appliedQty) || 0;
      } catch (err) { console.warn('[UnitEngine] hoàn lô BTP lỗi:', err); }
    }
    if (claim && claim.ambiguous) throw _ueReversalBusy();   // [Sửa lỗi 1] xem _reverseIngredientConsumptionPOS
    const prepRef = C.fstore.collection('prep_items_gieogieo').doc(prepId);
    // [BUG "xoá đơn bấm lại sau khi xoá RTDB lỗi → hoàn đúp" — FIX] id CỐ ĐỊNH theo
    // (referenceId + prepId) — cùng lý do với _reverseIngredientConsumptionPOS ở trên.
    const txRef = C.fstore.collection('prep_transactions_gieogieo').doc('reversal_' + revKey + '_prep_' + prepId);
    await C.fstore.runTransaction(async (t) => {
      const doc = await t.get(prepRef);
      if (!doc.exists) throw new Error('Bán thành phẩm không tồn tại');
      const existingTx = await t.get(txRef);
      if (existingTx.exists) return; // đã hoàn ở lượt trước rồi (bấm lại) — không cộng đúp
      const d = doc.data();
      // Không hoàn được vào lô nào → giảm "âm chờ đối chiếu" (untrackedPendingDelta), tồn
      // không đổi; recompute bên dưới chốt lại cả hai.
      const next = unitsTouched ? (Number(d.currentStock) || 0) + back : (Number(d.currentStock) || 0);
      const updates = { currentStock: next, updatedAt: new Date(C.now()).toISOString() };
      // Chỉ phần CHƯA hoàn được vào lô (hoàn một phần thì phần đã vào lô không tính lại).
      if (!unitsTouched) updates.untrackedPendingDelta = C.FieldValue.increment(round2(Math.max(0, back - appliedQty)));
      t.update(prepRef, updates);
      t.set(txRef, _st({
        prepId, prepCode: d.code || '', prepName: d.name || '', unit: d.unit || '',
        type: 'CONSUMPTION', qty: back, resultingStock: next,
        note: note || '', referenceId: referenceId || null, reversal: true,
        reversalCoverage: unitsTouched ? 'full' : 'untracked',
        // Chỉ lưu khi hoàn ĐỦ vào lô (phần không vào lô đã giảm "âm chờ đối chiếu" — xem trên).
        ...(unitsTouched && unitAllocations && unitAllocations.length ? { reversedAllocations: unitAllocations } : {}),
        createdAt: new Date(C.now()).toISOString(), businessDate: C.businessDate(), source: _src()
      }));
    });
    await _ueRecomputeCurrentStock(prepId, 'prep_batches_gieogieo').catch(() => {});
  }

  // [E3] Sổ kho THỦ CÔNG của Quản lý (nhập kho tay, duyệt kiểm kê, trả tem cái rời…) — chép từ
  // applyStockTransaction của quanlygieo.html. Khác bản POS (applyStockTransactionPOS):
  //   · [F6 — chủ dự án duyệt 28/09/2026] RECEIVING món không tem: cộng vào kho NGUỒN theo quy tắc
  //     refill như POS. Loại khác không đụng tồn vị trí / bộ đếm refill (Quản lý không ghi bán/hao hụt
  //     qua đây; POS cũng không đổi vị trí khi điều chỉnh không cân đo);
  //   · món có tem: MỌI loại đều không đổi tồn — ghi sổ + Sổ lệch (anomalyKind). RECEIVING món có tem
  //     không tới được đây (form Nhập kho nhanh chặn, hướng sang POS sinh tem);
  //   · anomalyKind === null → không ghi Sổ lệch (trả tem cái rời về seal).
  async function applyStockTransactionManual({ itemId, type, qty, note, staff, businessDate, source, referenceId, locationId, txId, anomalyKind }) {
    // [NL-RECON] Các thao tác Kho trong Quản lý cũng không được chen vào số cân
    // dở của một mẻ POS. Từ chối rõ ràng để người vận hành chốt mẻ trước.
    const rtLock = await _ueActiveUnitsRef(itemId).child('__prepLock').once('value');
    if (rtLock.val() && rtLock.val().batchId !== referenceId)
      throw new Error('Nguyên liệu đang chờ cân của mẻ chế biến khác.');
    const reconLock = await C.fstore.collection(PREP_RECON_LOCK_COLL).doc(itemId).get();
    if (reconLock.exists && reconLock.data().batchId !== referenceId)
      throw new Error('Nguyên liệu đang chờ cân ở mẻ chế biến khác — chốt số cân trước khi sửa tồn.');
    C.hooks.stockChanged(itemId, 'item');   // tồn kho vừa đổi — số trong bộ đệm không còn đúng
    const itemRef = C.fstore.collection('inventory_items_gieogieo').doc(itemId);
    const txRef = txId ? C.fstore.collection('stock_transactions_gieogieo').doc(txId)
      : C.fstore.collection('stock_transactions_gieogieo').doc();
    let temTracked = false, temMeta = null, txDocId = null;
    // [F6] Nhập hàng (RECEIVING) cộng vào kho NGUỒN theo quy tắc refill — giống applyStockTransactionPOS.
    // Chỉ RECEIVING: điều chỉnh tay / duyệt kiểm kho vẫn không đụng tồn vị trí (POS cũng vậy khi không cân đo).
    const recvRule = type === 'RECEIVING' ? C.getRefillRule(itemId) : null;
    await C.fstore.runTransaction(async (t) => {
      temTracked = false; temMeta = null; txDocId = null;
      const activeLock = await t.get(C.fstore.collection(PREP_RECON_LOCK_COLL).doc(itemId));
      if (activeLock.exists && activeLock.data().batchId !== referenceId)
        throw new Error('Nguyên liệu đang chờ cân ở mẻ chế biến — chốt số cân trước khi sửa tồn.');
      if (txId) { const done = await t.get(txRef); if (done.exists) return; }
      const itemDoc = await t.get(itemRef);
      if (!itemDoc.exists) throw new Error('Nguyên liệu không tồn tại (có thể vừa bị xoá)');
      const itemData = itemDoc.data();
      const current = Number(itemData.currentStock) || 0;
      const next = current + Number(qty);
      const updates = { currentStock: next, updatedAt: new Date(C.now()).toISOString() };
      // [TEM = SỰ THẬT] Món có tem: tồn CHỈ là tổng các mã. Khoản thay đổi qua hàm này không gắn
      // vào mã nào nên KHÔNG đổi tồn — chỉ ghi sổ + Sổ lệch (anomalyKind), rồi chốt lại tồn theo mã.
      temTracked = isTemTrackedNL(itemData);
      if (temTracked) {
        updates.currentStock = current;
        temMeta = { itemName: itemData.name || '', unit: itemData.unit || '' };
      } else if (recvRule && recvRule.sourceLocationId) {
        const prevLoc = Number((itemData.locationStock || {})[recvRule.sourceLocationId]) || 0;
        updates['locationStock.' + recvRule.sourceLocationId] = Math.max(0, prevLoc + Number(qty));
      }
      t.update(itemRef, updates);
      const txData = {
        itemId, type, qty: Number(qty), resultingStock: next, note: note || '', staff: staff || '',
        createdAt: new Date(C.now()).toISOString(),
        businessDate: businessDate || C.businessDate(),
        status: 'posted', source: source || 'management'
      };
      if (referenceId) txData.referenceId = referenceId;
      if (locationId) txData.locationId = locationId;
      if (temTracked) { txData.outsideTem = true; txData.resultingStock = current; }
      t.set(txRef, _st(txData));
      txDocId = txRef.id;
    });
    if (temTracked && txDocId) {
      if (anomalyKind !== null) await logStockAnomalyPOS('tx_' + txDocId, {
        itemId, itemName: temMeta.itemName, unit: temMeta.unit, qty: Number(qty),
        kind: anomalyKind || 'manual_adjust', txType: type, note, referenceId, staff, businessDate
      });
      await _ueRecomputeCurrentStock(itemId, STOCK_CONTAINERS_COLL);
    }
  }
  // [E3] Xoá bill từ bất kỳ app nào: huỷ dòng sổ bill bổ sung (nếu có) + hoàn kho theo sổ.
  // Cả hai idempotent (id dòng sổ hoàn + claim cố định theo bill + món).
  async function reverseOrder(orderId, opts) {
    // [Sửa lỗi B] Huỷ dòng bill bổ sung KHÔNG đánh dấu trace; chỉ đánh dấu khi cả hai bước xong
    // (reverseSales tự đánh dấu khi có hoàn; ở đây đánh dấu lại cho chắc — idempotent).
    const v = await _voidBackfillConsumptionPOS(orderId, { markTrace: false });
    const r = await reverseSalesConsumptionPOS({ billCode: (opts && opts.billCode) || '' }, orderId);
    const ok = !!(v.ok && r.ok);
    if (ok) await _ueMarkTraceReversed(orderId);
    return { ok, failedCount: (r.failedCount == null || v.failedCount == null) ? null : r.failedCount + v.failedCount,
      voidOk: v.ok, reverseOk: r.ok, busy: r.busy || 0, message: r.message || (v.ok ? '' : 'huỷ dòng sổ bill bổ sung lỗi'),
      ingredients: r.ingredients || 0, preps: r.preps || 0 };
  }

  // ════════════════════════ E4 — GOM ĐƯỜNG GHI THẲNG ════════════════════════
  // [E4.0 — F3] Ghi MỘT dòng sổ với id cố định, chỉ tạo khi chưa có — thay mọi .add() (id ngẫu
  // nhiên) trên sổ: gọi lại / bấm lại sau khi mất phản hồi không ghi đôi. Trả true nếu vừa tạo.
  async function _ledgerCreateOnce(coll, txId, data) {
    const ref = C.fstore.collection(coll).doc(txId);
    return C.fstore.runTransaction(async t => { const d = await t.get(ref); if (d.exists) return false; t.set(ref, _st(data)); return true; });
  }

  // [E4.2] Xác nhận "chưa hết" ở chấm FIFO — ghi thẳng số cân vào tem (chép từ posgieo.html).
  // Áp dụng thật sự — đọc TƯƠI Firestore ngay trước khi ghi (tem có thể đã bị báo hết/huỷ ở
  // máy khác từ lúc mở popup tới lúc bấm Lưu), ghi THẲNG unitBase đo được vào RT (nguồn thật)
  // rồi Firestore, suy lại currentStock từ RT, và ghi một dòng ADJUSTMENT vào sổ.
  async function _applyFifoNotEmpty(containerId, qty, note, staffEmp, weighLines, opId) {
    const ref = C.fstore.collection(STOCK_CONTAINERS_COLL).doc(containerId);
    const doc = await ref.get();
    if (!doc.exists) throw new Error('Không tìm thấy mã này (có thể vừa bị xoá)');
    const c = doc.data();
    if (c.status !== 'open') {
      throw new Error(c.status === 'finished'
        ? 'Tem này đã được báo hết ở máy khác rồi — không sửa lại được nữa'
        : `Tem không còn ở trạng thái đang mở (hiện là "${c.status || '?'}") — thoát ra và thử lại`);
    }
    const oldUnitBase = Number(c.unitBase);
    const nowISO = new Date(C.now()).toISOString();

    // 1) RT trước — nguồn thật. Ghi THẲNG số vừa cân/đong (không cộng/trừ delta): số đo được
    // TẠI THỜI ĐIỂM NÀY là sự thật, không phải suy diễn tiếp từ lịch sử — đúng tinh thần kiểm
    // kê mà _submitPrepCountImpl() đã dùng cho BTP.
    await _ueRetryAsync(() => _ueActiveUnitsRef(c.itemId).child(containerId).transaction(cur => ({
      code: (cur && cur.code) || c.code || '', itemName: (cur && cur.itemName) || c.itemName || '',
      unit: (cur && cur.unit) || c.unit || '', capacity: (cur && cur.capacity) || Number(c.baseQty) || qty,
      openedAt: (cur && cur.openedAt) || C.now(), unitBase: qty
    })));

    // 2) Firestore của chính tem — giữ lại TOÀN BỘ lần "báo chưa hết" trước đó nếu có, không
    // ghi đè mất lịch sử. needsReview:true để việc này TỰ hiện lên màn "Chai & tem kho ▸ Cần
    // xem lại" bên quanlygieo.html — infra đó vốn có sẵn cho "báo hết khi còn nhiều", giờ dùng
    // chung cho cả "chưa hết": hệ thống tính sai (dù theo chiều nào) đều đáng để chủ quán nhìn
    // lại, không chỉ nằm im trong sổ giao dịch chờ ai đó chủ động lật ra đọc.
    await ref.update({
      unitBase: qty,
      needsReview: true, reviewedAt: null, reviewedBy: '',
      notEmptyChecks: C.FieldValue.arrayUnion({
        at: nowISO, by: staffEmp.fullName, byId: staffEmp.id,
        oldUnitBase: isFinite(oldUnitBase) ? oldUnitBase : null, newUnitBase: qty, note,
        // Cân bằng dụng cụ hay gõ tay, và cân những gì — cùng cách _submitPrepFinishImpl ghi
        // weighMethod/weighings, để soi lại được "cân mấy khay, khay nào" chứ không chỉ một số.
        weighMethod: (weighLines && weighLines.length) ? 'vessel' : 'manual',
        weighings: weighLines || []
      })
    });

    // 3) Suy lại currentStock từ RT (đã đúng) thay vì cộng/trừ tay delta — an toàn hơn trước
    // mọi lượt Unit Engine chạy song song khác (đúng cơ chế xuyên suốt file này).
    await _ueRecomputeCurrentStock(c.itemId, STOCK_CONTAINERS_COLL).catch(() => {});

    // 4) Vết ADJUSTMENT vào sổ để báo cáo/COGS thấy được LÝ DO tồn kho vừa nhảy lên, không chỉ
    // thấy con số đổi mà không hiểu vì sao. Ghi TRỰC TIẾP (không qua applyStockTransactionPOS)
    // vì hàm đó tự cộng/trừ currentStock theo qty — làm thêm lần nữa SAU KHI bước 3 đã suy đúng
    // số từ RT sẽ tạo 2 nguồn cộng dồn chồng nhau, đúng thứ Unit Engine cố tránh xuyên suốt file
    // này. Đọc lại currentStock MỚI (đã suy đúng ở bước 3) để ghi resultingStock cho khớp.
    let resultingStock = null;
    try {
      const itemDoc = await C.fstore.collection('inventory_items_gieogieo').doc(c.itemId).get();
      resultingStock = itemDoc.exists ? (Number(itemDoc.data().currentStock) || 0) : null;
    } catch (err) { console.warn('[FIFO chưa hết] đọc lại currentStock để ghi sổ lỗi', err); }
    const delta = round2(qty - (isFinite(oldUnitBase) ? oldUnitBase : 0));
    try {
      // [E4.0 — F3] id cố định theo lượt sửa (opId do màn hình tạo một lần khi mở popup) thay .add():
      // bấm Lưu lại sau khi mất phản hồi KHÔNG ghi thêm dòng. Nơi gọi cũ không truyền opId → id theo tem + giờ.
      await _ledgerCreateOnce('stock_transactions_gieogieo', P.key('fifo_not_empty', opId || (containerId + '_' + C.now())), {
        itemId: c.itemId, type: 'ADJUSTMENT', qty: delta, resultingStock,
        note: `Báo "chưa hết" tem ${c.code || ''} — cân/đong lại còn ${fmtPrepQty(qty)} ${c.unit || ''} (hệ thống trước đó tính đã hết) — ${note}`,
        staff: staffEmp.fullName, staffEmployeeId: staffEmp.id, referenceId: containerId,
        createdAt: nowISO, businessDate: C.businessDate(), source: _src(), status: 'posted'
      });
    } catch (err) { console.warn('[FIFO chưa hết] ghi sổ ADJUSTMENT lỗi (số liệu chính đã lưu đúng, chỉ thiếu dòng sổ)', err); }
  }

  // [E4.6] Sửa định lượng thu được của lô BTP (chép bước 1–4 của _applyPrepYieldEdit trong posgieo.html).
  // opts.opId: id lượt sửa (F3); opts.batchInputCost(p, ratio): app tính giá vốn đầu vào cho lô cũ
  // chưa lưu inputCost (công thức nằm ở app). Trả về số mới để app cập nhật bộ đệm màn hình.
  async function prepEditYield(batchId, newQty, reason, opts) {

    // Đọc TƯƠI Firestore ngay trước khi ghi — không tin cache cục bộ cho phần quyết định
    // đúng/sai này, vì đây là hành động sửa số liệu đã chốt, sai một lần là rất khó dò lại.
    const batchRef = C.fstore.collection('prep_batches_gieogieo').doc(batchId);
    const freshDoc = await batchRef.get();
    if (!freshDoc.exists) throw new Error('Lô không còn tồn tại (có thể vừa bị xoá)');
    const fresh = freshDoc.data();
    if (fresh.status !== 'active') {
      throw new Error(fresh.status === 'used_up'
        ? 'Lô này đã bán/dùng hết từ lúc mở form tới giờ — thoát ra xem lại, không sửa tiếp được nữa'
        : `Lô không còn ở trạng thái "đang còn" (hiện là "${fresh.status || '?'}", có thể vừa bị huỷ/kiểm kê ở máy khác) — thoát ra và thử lại`);
    }
    const oldQtyInitial = Number(fresh.qtyInitial) || 0;
    const qtyRemainingFallback = Number(fresh.qtyRemaining) || 0; // chỉ dùng khi RT thiếu hẳn node

    const p = (C.getPreps() || []).find(x => x.id === fresh.prepId) || {};
    // Lô cũ (nấu trước khi có field inputCost) — tính bù theo công thức hiện tại, cùng
    // cách refreshPrepYieldStatsPOS() đang làm cho các lô thiếu field này.
    const batchInputCost = Number(fresh.inputCost) || ((opts && opts.batchInputCost) ? opts.batchInputCost(p, Number(fresh.batchRatio) || 1) : 0);
    const newActualCostPerUnit = newQty > 0 ? batchInputCost / newQty : 0;

    // 1) RT trước — nguồn thật. Tính "đã dùng mất bao nhiêu" NGAY TRONG callback (xem lý
    // do (1) ở trên) — finalRemaining giữ lại số của LẦN CHẠY CUỐI, chính là số thật sự
    // được RTDB chấp nhận ghi.
    let finalRemaining = null;
    await _ueRetryAsync(() => _ueActiveUnitsRef(fresh.prepId, true).child(batchId).transaction(cur => {
      const curBase = (cur && typeof cur.unitBase === 'number') ? cur.unitBase : qtyRemainingFallback;
      const daDung = Math.max(0, oldQtyInitial - curBase); // đã bán/dùng mất từ lúc hoàn thành
      finalRemaining = round2(Math.max(0, newQty - daDung));
      return {
        code: (cur && cur.code) || fresh.batchCode || '', itemName: (cur && cur.itemName) || fresh.prepName || '',
        unit: (cur && cur.unit) || fresh.unit || '', capacity: newQty,
        openedAt: (cur && cur.openedAt) || C.now(), unitBase: finalRemaining
      };
    }));
    if (finalRemaining === null) throw new Error('Không tính được số dư mới sau khi đồng bộ RT — thử lại');

    // 2) Firestore của chính lô — kèm dấu vết sửa (arrayUnion giữ lại TOÀN BỘ lần sửa
    // trước nếu có, không ghi đè mất lịch sử). Đồng bộ status CẢ HAI CHIỀU theo số dư mới
    // (xem lý do (3) ở trên), không chỉ chiều "về 0".
    const nowISO = new Date(C.now()).toISOString();
    try {
      await batchRef.update({
        qtyInitial: newQty, qtyRemaining: finalRemaining, unitBase: finalRemaining,
        actualCostPerUnit: newActualCostPerUnit,
        status: finalRemaining <= 0 ? 'used_up' : 'active',
        usedUpAt: finalRemaining <= 0 ? nowISO : C.FieldValue.delete(),
        ...(fresh.declaredYieldTotal > 0
          ? { yieldVariancePct: Math.round((newQty - fresh.declaredYieldTotal) / fresh.declaredYieldTotal * 1000) / 10 }
          : {}),
        yieldEdits: C.FieldValue.arrayUnion({
          at: nowISO, oldQty: oldQtyInitial, newQty, reason, byManagerCode: true
        })
      });
    } catch (err) {
      // [BUG "RT đã ghi nhưng Firestore lỗi" — cùng lớp lỗi mà mọi flow Unit Engine khác
      // trong file này đều phải phòng] RT ở bước 1 đã đổi xong — không được để lỗi ở đây
      // trôi thành thông báo lỗi chung chung "không lưu được", nhân viên sẽ bấm Lưu lại và
      // tưởng chưa có gì xảy ra trong khi RT đã đổi. Bấm lại vẫn AN TOÀN (transaction ở
      // bước 1 tự tính lại đúng từ trạng thái RT hiện tại), chỉ cần nói rõ để họ bấm lại
      // thay vì hoang mang.
      console.error('[Sửa định lượng] RT đã ghi xong nhưng Firestore lỗi', batchId, err);
      throw new Error('Đã đồng bộ RT nhưng lưu Firestore lỗi — bấm "Lưu định lượng đã sửa" lại (an toàn, không ghi đôi)');
    }

    // 3) Suy lại currentStock từ RT (đã đúng) thay vì cộng/trừ tay delta — an toàn hơn
    // trước mọi lượt Unit Engine chạy song song khác.
    await _ueRecomputeCurrentStock(fresh.prepId, 'prep_batches_gieogieo').catch(() => {});

    // 4) Vết ADJUSTMENT vào ledger để báo cáo/COGS thấy được lý do thay đổi, không chỉ
    // thấy con số nhảy mà không hiểu vì sao. Lỗi ở bước này KHÔNG throw — số liệu chính
    // (RT + batch doc) đã lưu đúng rồi, thiếu 1 dòng ledger không đáng để báo "lưu lỗi".
    const delta = round2(newQty - oldQtyInitial);
    if (delta !== 0) {
      const gia = Number(p.costPerUnit) || 0;
      // [E4.0 — F3] id cố định theo lượt sửa (opId) thay .add() — bấm Lưu lại không ghi đôi.
      await _ledgerCreateOnce('prep_transactions_gieogieo', P.key('prep_yield_edit', (opts && opts.opId) || (batchId + '_' + C.now())), {
        prepId: fresh.prepId, prepCode: fresh.prepCode || '', prepName: fresh.prepName || '', unit: fresh.unit || '',
        type: 'ADJUSTMENT', qty: delta, totalCost: round2(Math.abs(delta) * gia), costPerUnit: gia,
        batchId, batchCode: fresh.batchCode || '',
        note: `Sửa định lượng thu được lô ${fresh.batchCode || ''} (mã quản lý) — ${reason}`,
        reason, source: _src(), createdAt: nowISO, businessDate: C.businessDate()
      }).catch(err => console.warn('[Sửa định lượng] ghi ADJUSTMENT ledger lỗi (số liệu chính đã lưu đúng, chỉ thiếu dòng sổ)', err));
    }

    return { prepId: fresh.prepId, finalRemaining, newActualCostPerUnit, status: finalRemaining <= 0 ? 'used_up' : 'active' };
  }

  // [E4.8] Bill bổ sung TRƯỚC kết ca: ghi sổ tiêu hao theo công thức nhưng KHÔNG đụng tồn/RT (chép phần
  // ghi của applyBackfillConsumptionNoStockEffect — posgieo.html). lines = { agg, prepAgg } do app quy
  // công thức ra. Dòng sổ id cố định backfill_{bill}_ing|prep_{món} (F3). Trả { failed }.
  async function consumeBackfillNoStock(lines, orderId, ctx) {
    const agg = (lines && lines.agg) || {}, prepAgg = (lines && lines.prepAgg) || {};
    const businessDate = ctx && ctx.businessDate, billCode = (ctx && ctx.billCode) || '';
    const note = 'Bổ sung bill thiếu (TRƯỚC kết ca — không đụng tồn kho, kiểm kê hôm đó coi như đã bắt đúng)' + (billCode ? ' — ' + billCode : '');
    const nowISO = new Date(C.now()).toISOString();
    const jobs = [];
    Object.keys(agg).forEach(itemId => {
      const qty = Math.abs(agg[itemId]);
      if (!(qty > 0)) return;
      jobs.push(_ledgerCreateOnce('stock_transactions_gieogieo', P.key('backfill', orderId, 'ing', itemId), {
        itemId, type: 'CONSUMPTION', qty: -qty, resultingStock: null,
        note, staff: '', referenceId: orderId,
        createdAt: nowISO, businessDate, status: 'posted', source: _src(),
        // Đánh dấu rõ để không ai nhầm đây là một lượt trừ kho thật — chỉ để đúng số doanh
        // thu/giá vốn theo ngày, currentStock KHÔNG đổi vì dòng này.
        backfillNoStockEffect: true
      }));
    });
    Object.keys(prepAgg).forEach(prepId => {
      const qty = Math.abs(prepAgg[prepId]);
      if (!(qty > 0)) return;
      const p = (C.getPreps() || []).find(x => x.id === prepId) || {};
      jobs.push(_ledgerCreateOnce('prep_transactions_gieogieo', P.key('backfill', orderId, 'prep', prepId), {
        prepId, prepCode: p.code || '', prepName: p.name || '', unit: p.unit || '',
        type: 'CONSUMPTION', qty: -qty, resultingStock: null,
        note, referenceId: orderId,
        createdAt: nowISO, businessDate, source: _src(),
        backfillNoStockEffect: true
      }));
    });
    let loi = 0;
    if (jobs.length) {
      const rs = await Promise.allSettled(jobs);
      loi = rs.filter(r => r.status === 'rejected').length;
    }
    // [MỚI — Tuần 4 truy xuất] Đường này CỐ Ý không phân bổ FIFO (xem chú thích đầu hàm) nên
    // tra Bill ↔ Tem sẽ không thấy gì nếu không ghi rõ — dễ hiểu lầm thành "bill lỗi, không trừ
    // được kho" giống món chưa khai định mức. Ghi tường minh untrackedReason để phân biệt: đây
    // là MỘT QUYẾT ĐỊNH NGHIỆP VỤ có chủ đích (đã kiểm kê bắt đúng), không phải một khoảng hở.
    C.fstore.collection('order_stock_traces_gieogieo').doc(orderId).set(_st({
      orderId, billCode: billCode, businessDate: businessDate || C.businessDate(),
      createdAt: nowISO, backfillNoStockEffect: true,
      ingredients: Object.fromEntries(Object.keys(agg).filter(id => Math.abs(agg[id]) > 0)
        .map(id => [id, { qty: Math.abs(agg[id]), allocations: [], untracked: true, untrackedReason: 'backfill_before_close' }])),
      preps: Object.fromEntries(Object.keys(prepAgg).filter(id => Math.abs(prepAgg[id]) > 0)
        .map(id => [id, { qty: Math.abs(prepAgg[id]), allocations: [], untracked: true, untrackedReason: 'backfill_before_close' }]))
    }), { merge: true }).catch(err => console.warn('[stockTrace] ghi tổng hợp bill→tem (backfill) lỗi', orderId, err));
    return { failed: loi };
  }

  // [E4.3/E4.6/E4.7] chép nguyên văn từ posgieo.html: writeAtomicContainerFinish, _reverseAtomicContainerFinish, _wastePrepQtyPOS, prepShortageClearAll
  // [MỚI] Ghi nhận MỘT container "đơn vị nguyên" (cái rời) đã dùng hết — tách
  // riêng khỏi submitFinishContainer() để dùng chung được cho cả sheet xác nhận
  // thường (đọc PIN từ #finishCtStaff ngay lúc bấm) lẫn bước "quét mã trước khi
  // nấu" mới (xem prepStartGateScan) — bước đó xác thực PIN MỘT LẦN ở đầu, rồi
  // quét nhiều mã liên tiếp, không hỏi lại PIN mỗi lần quét.
  async function writeAtomicContainerFinish(ref, c, staffEmp, lyDo, daQuet) {
    const nowISO = new Date(C.now()).toISOString();
    // [FIX #B — "atomic finish không dọn RT, gây tồn ảo tích luỹ"] Container "cái rời" có thể
    // đã đi qua bước 'mở' bình thường trước đó (unitEngineOnOpen() đăng ký node RT cho MỌI
    // container, không phân biệt atomic hay không — xem submitFinishContainer: nhánh atomic
    // vẫn chạy khi c.status==='open'). unitEngineFinishOpenUnit() (container đo dung tích)
    // luôn dọn RT khi chốt, nhưng hàm này trước đây chỉ update() Firestore, không đụng RT —
    // node cũ (unitBase=baseQty, vì "cái rời" không bao giờ bị trừ dần) nằm lại vĩnh viễn.
    // Lượt _ueRecomputeCurrentStock() kế tiếp cộng thêm đúng unitBase đó vào openTotal dù
    // Firestore đã 'finished' — currentStock dư 1 đơn vị mỗi lần chốt qua đường này. Atomic
    // container không có khái niệm nợ FIFO (baseQty luôn =1, không bị trừ dần như chai đo
    // dung tích) nên luôn remove() thẳng, không cần nhánh finishedDebt như bên kia.
    //
    // [SỔ LỆCH] Gỡ bằng transaction để biết ĐÚNG số dư node lúc bị gỡ. Tem cái rời mở từ trước khi
    // có cổng chặn (dữ liệu cũ) vẫn có thể đã bị bán trừ xuống âm — khoản vượt đó không còn mã nào
    // đỡ sau khi gỡ, nên ghi Sổ lệch thay vì để mất im lặng. (Callback lần đầu có thể nhận null từ
    // cache: trả null để máy chủ gọi lại với số thật — cùng cách các transaction khác trong file.)
    let dangGo = null;
    const goRt = () => _ueActiveUnitsRef(c.itemId).child(ref.id).transaction(cur => { dangGo = cur; return null; });
    let daGo = false;
    try {
      await goRt(); daGo = true;
    } catch (err) {
      console.warn('[UnitEngine] atomic finish: gỡ RT lỗi, thử lại', ref.id, err);
      try { await goRt(); daGo = true; }
      catch (err2) { console.error('[UnitEngine] atomic finish: KHÔNG gỡ được RT node — currentStock có thể dư 1 đơn vị, cần kiểm kê', ref.id, err2); }
    }
    const soDuLucGo = dangGo && typeof dangGo === 'object' ? (Number(dangGo.unitBase) || 0) : null;
    if (daGo && soDuLucGo !== null && soDuLucGo < -0.005) {
      await logStockAnomalyPOS(('atomic_debt_' + ref.id).slice(0, 180), {
        itemId: c.itemId, itemName: c.itemName || '', unit: c.unit || '',
        qty: Math.round(soDuLucGo * 100) / 100, kind: 'atomic_debt_dropped', txType: '',
        note: `Tem cái rời ${c.code || ref.id} đang âm ${Math.round(soDuLucGo * 100) / 100} lúc báo hết — phần bán vượt tem không còn mã nào đỡ`,
        referenceId: ref.id, staff: (staffEmp && staffEmp.fullName) || ''
      });
    }
    await ref.update({
      status: 'finished',
      finishedFromStatus: c.status === 'open' ? 'open' : 'sealed',   // hoàn (Huỷ mẻ) trả về đúng trạng thái này
      // Đi thẳng từ sealed (chưa từng quét "mở") thì điền luôn mốc mở = mốc báo
      // hết, cùng người — để lịch sử vẫn có đủ openedAt/openedBy như container
      // thường, không bỏ trống gây khó hiểu khi xem lại sau này.
      openedAt: c.openedAt || nowISO, openedBy: c.openedBy || staffEmp.fullName,
      openedByEmployeeId: c.openedByEmployeeId || staffEmp.id,
      finishedAt: nowISO, finishedBy: staffEmp.fullName,
      finishedByEmployeeId: staffEmp.id,
      finishReason: lyDo, finishScanned: !!daQuet,
      wasteBase: 0, wasteBasis: 'don_vi_nguyen',
      needsReview: false
    });
    // [FIX #B] Suy lại currentStock từ tổng unit (RT đã gỡ node) — nếu container này TỪNG ở
    // 'open' (có mặt trong RT), currentStock đang dư đúng 1 đơn vị cho tới khi recompute chạy;
    // gọi ngay ở đây thay vì chờ recompute tiếp theo do một nghiệp vụ khác kích hoạt.
    await _ueRecomputeCurrentStock(c.itemId, STOCK_CONTAINERS_COLL).catch(() => {});
  }

  // [MỚI] Hoàn lại MỘT container "cái" đã bị writeAtomicContainerFinish() chốt 'finished'
  // — dùng khi "Huỷ mẻ" một lô Chế biến đã đi qua cổng quét bắt buộc lúc bắt đầu (xem
  // startPrepBatchGate/prepStartGateScan): nếu không hoàn, tem đó kẹt vĩnh viễn ở
  // 'finished' (coi như đã dùng hết) dù mẻ chưa từng thực sự được nấu — số LƯỢNG thì
  // _reverseIngredientConsumptionPOS() đã cộng lại currentStock đúng rồi, nhưng tem/mã
  // vật lý cụ thể đã quét vẫn không có đường quay lại 'sealed' nếu thiếu hàm này.
  //
  // CHỈ hoàn nếu tem vẫn đang đúng ở 'finished' — nếu từ lúc quét tới giờ nó đã bị đổi
  // trạng thái bởi một thao tác khác (Quản lý báo mất, hoặc trớ trêu hơn là đã bị dùng
  // cho một mẻ MỚI khác) thì ĐỪNG đụng vào, tránh ghi đè lịch sử thật của thao tác sau.
  // Giữ lại finishedAt/finishedBy cũ (không xoá) — chỉ thêm revertedFinish để biết vì
  // sao một tem 'sealed' lại có vết đã từng 'finished' nếu sau này cần soi lại.
  async function _reverseAtomicContainerFinish(containerId, batchId, staffEmp, note) {
    const ref = C.fstore.collection(STOCK_CONTAINERS_COLL).doc(containerId);
    try {
      const doc = await ref.get();
      if (!doc.exists) return false;
      const c = doc.data();
      // [v18] Đã hoàn cho CHÍNH mẻ này ở lượt trước → xong (true), không đụng nữa: tem có thể đã được mẻ khác
      // dùng lại sau đó ('finished' lần nữa) — hoàn lại lần hai là trả nhầm tem của mẻ khác.
      if (batchId && c.revertedFinish && c.revertedFinish.batchId === batchId) return true;
      if (c.status !== 'finished') return false;
      const backTo = c.finishedFromStatus === 'open' ? 'open' : 'sealed';
      if (backTo === 'open') {
        // Đang mở trước khi chốt → đăng ký lại vào RT (nguồn thật của phần đang mở), không thì tồn thiếu.
        await _ueRetryAsync(() => _ueActiveUnitsRef(c.itemId).child(containerId).set({
          code: c.code || '', itemName: c.itemName || '', unit: c.unit || '',
          unitBase: Number(c.baseQty) || 1, capacity: Number(c.baseQty) || 1,
          openedAt: c.openedAt ? new Date(c.openedAt).getTime() : C.now()
        }));
      }
      await ref.update({
        status: backTo,
        revertedFinish: {
          batchId: batchId || '', at: new Date(C.now()).toISOString(),
          by: (staffEmp && staffEmp.fullName) || '', reason: note || ''
        }
      });
      // [FIX cùng đợt "KIT bột sữa/Sữa gạo âm ảo"] Đối xứng với writeAtomicContainerFinish() ở
      // chiều thuận — tem vừa quay lại 'sealed' phải suy lại currentStock NGAY, không chờ một
      // nghiệp vụ khác của item này kích hoạt recompute (_reverseIngredientConsumptionPOS gọi
      // TRƯỚC hàm này trong luồng Huỷ mẻ nên không tự làm thay được — xem chú thích ở đó).
      await _ueRecomputeCurrentStock(c.itemId, STOCK_CONTAINERS_COLL).catch(() => {});
      return true;
    } catch (err) {
      console.warn('[Huỷ mẻ] hoàn tem đã quét lỗi', containerId, err);
      return false;
    }
  }

  // Trừ bán thành phẩm với type WASTE (dùng cho ly bị đổ có chứa CB, VD trân châu).
  // Viết riêng thay vì dùng applyPrepConsumptionPOS vì hàm đó ghi cứng type
  // 'CONSUMPTION' — cần phân biệt bán ra và đổ bỏ trong báo cáo.
  // [BUG BTP "Đổ ly" bypass Unit Engine — FIX] Trước đây chỉ trừ thẳng prep_items.currentStock,
  // không đụng RT/unitBase của lô nào cả — lô vẫn hiện còn nguyên trong khi thực tế đã mất một
  // phần vào ly bị đổ, lần bán kế tiếp Unit Engine tưởng lô còn nhiều hơn thực tế. Giờ phân bổ
  // FIFO vào đúng lô đang mở TRƯỚC (như applyPrepConsumptionPOS), cùng cơ chế, chỉ khác type.
  async function _wastePrepQtyPOS(prepId, qty, note, staffEmp, meta, txId) {
    const back = Math.abs(Number(qty) || 0);
    if (!back) return;
    // txId cố định (đổ ly) → đã ghi ở lượt trước thì bỏ qua, không trừ lô lần 2.
    if (txId && (await C.fstore.collection('prep_transactions_gieogieo').doc(txId).get()).exists) return;
    const unitAllocations = await unitEngineAllocateConsumption(prepId, back, 'prep_batches_gieogieo')
      .catch(err => { console.warn('[UnitEngine] phân bổ lô BTP (đổ ly) lỗi', prepId, err); return []; });
    const prepRef = C.fstore.collection('prep_items_gieogieo').doc(prepId);
    const txRef = txId ? C.fstore.collection('prep_transactions_gieogieo').doc(txId) : C.fstore.collection('prep_transactions_gieogieo').doc();
    try {
    await C.fstore.runTransaction(async (t) => {
      const doc = await t.get(prepRef);
      if (!doc.exists) throw new Error('Bán thành phẩm không tồn tại');
      const d = doc.data();
      // Không có lô nào để trừ → vào "âm chờ đối chiếu" như bán (xem applyPrepConsumptionPOS).
      // Trước đây trừ thẳng currentStock và bị recompute kế tiếp xoá mất.
      const next = unitAllocations.length ? (Number(d.currentStock) || 0) - back : (Number(d.currentStock) || 0);
      const gia = Number(d.costPerUnit) || 0;
      t.update(prepRef, { currentStock: next, updatedAt: new Date(C.now()).toISOString(),
        ...(unitAllocations.length ? {} : { untrackedPendingDelta: C.FieldValue.increment(-back) }) });
      t.set(txRef, _st({
        prepId, prepCode: d.code || '', prepName: d.name || '', unit: d.unit || '',
        type: 'WASTE', qty: -back, resultingStock: next, note: note || '',
        // [FIX] Thiếu totalCost thì app Quản lý cộng ra 0đ — ly đổ có trân châu
        // bên trong sẽ không bao giờ hiện lên trong waste, dù đã ghi nhận đầy đủ.
        totalCost: round2(back * gia), costPerUnit: gia,
        reason: (meta && meta.reason) || note || 'Ly bị đổ',
        staff: staffEmp ? staffEmp.fullName : '', staffEmployeeId: staffEmp ? staffEmp.id : null,
        createdAt: new Date(C.now()).toISOString(), businessDate: C.businessDate(), source: _src(),
        ...(unitAllocations.length ? { unitAllocations } : {}),
        ...(meta || {})
      }));
    });
    } catch (err) {
      // Lô đã bị trừ ở RT mà sổ chưa ghi → hoàn lô (cùng lý do nhánh nguyên liệu ở đổ ly).
      if (unitAllocations.length) {
        let daGhi = true;
        try { daGhi = (await txRef.get()).exists; } catch (e) {}
        if (!daGhi) await _ueClaimedReverseAllocations('dwfail_' + txRef.id + '_' + C.now(), prepId, unitAllocations, 'prep_batches_gieogieo')
          .then(() => _ueRecomputeCurrentStock(prepId, 'prep_batches_gieogieo')).catch(e => console.warn('[Đổ ly] hoàn lô sau lỗi ghi sổ lỗi', prepId, e));
      }
      throw err;
    }
    await _ueRecomputeCurrentStock(prepId, 'prep_batches_gieogieo').catch(() => {});
  }

  // Đóng khoản âm đã chụp sau khi cân: về 0 untrackedPendingDelta (kể cả BTP không có lô nào để
  // cân — bán trước khi nấu, cả ngày không nấu) và gỡ mọi node RT còn âm (lô cân rồi đã được ghi
  // đè bằng số cân ≥ 0; node âm còn sót là lô không còn 'active' nên màn cân không thấy).
  async function prepShortageClearAll(shortage) {
    const now = new Date(C.now()).toISOString();
    await Promise.allSettled(Object.keys(shortage || {}).map(async id => {
      await C.fstore.collection('prep_items_gieogieo').doc(id).update({ untrackedPendingDelta: 0, updatedAt: now });
      const rt = (await _ueActiveUnitsRef(id).once('value')).val() || {};
      await Promise.all(Object.keys(rt).filter(k => k !== '__prepLock' && Number(rt[k] && rt[k].unitBase) < 0)
        .map(k => _ueActiveUnitsRef(id).child(k).remove()));
      await _ueRecomputeCurrentStock(id, 'prep_batches_gieogieo');
    }));
  }

  // [E4.5] chép nguyên văn từ posgieo.html: shiftWeighErr, shiftWeighAbsSig, shiftWeighResetUnitPOS, shiftWeighResFromRtPOS, shiftWeighFinishPOS, shiftWeighHealPendingPOS, shiftWeighReclassToConsumptionPOS, shiftWeighApplyLinePOS
  const SHIFT_WEIGH_DEVIATION_PCT = 25;
  function shiftWeighErr(msg,code){ const e=new Error(msg); e.code=code||''; return e; }

  function shiftWeighAbsSig(node){
    if(!node) return '';
    return [(node.shiftWeigh&&node.shiftWeigh.op)||'', node.lastPrepReconOp||'', node.lastMgrAdjustOp||''].join('|');
  }

  function shiftWeighResetUnitPOS(u){
    u.weighed=null; u.baseline=null; u.weighings=[]; u.countedAt=null; u.seq++;
    if(u._t){ clearTimeout(u._t); u._t=null; }
    u._p=null;
  }

  // Dựng lại kết quả lượt cân từ chính các node RT (trường shiftWeigh ghi cùng transaction).
  function shiftWeighResFromRtPOS(src, unitIds, opId){
    if(!src || !unitIds.length || !unitIds.every(id=>src[id] && src[id].shiftWeigh && src[id].shiftWeigh.op===opId)) return null;
    const per=unitIds.map(id=>{ const n=src[id], sw=n.shiftWeigh;
      return {id, code:n.code||'', openedAt:Number(n.openedAt)||0, before:Number(sw.before)||0,
        after:Number(sw.after)||0, baseline:Number(sw.baseline)||0, weighed:Number(sw.weighed)||0, newest:!!sw.newest, debt:sw.debt||[]}; });
    const nw=per.find(p=>p.newest)||per[per.length-1];
    return {per:per.map(({newest,debt,...p})=>p), debt:Array.isArray(nw.debt)?nw.debt:Object.values(nw.debt||{}), newestId:nw.id};
  }

  // Bản sao và dấu của cùng lượt ghi chung giao dịch. Lần chạy lại không đặt số cân
  // cũ lên một mã đã bán tiếp. Dòng sổ vẫn có mã cố định riêng để bù khi mất kết nối.
  async function shiftWeighFinishPOS(m, res){
    const nowISO=new Date(C.now()).toISOString();
    const rows=[
      ...res.per.map(p=>({id:p.id,p,values:{unitBase:p.after,
        lastShiftWeigh:{op:m.opId,at:nowISO,book:p.baseline,weighed:p.weighed,by:m.staffName}}})),
      ...res.debt.map(d=>({id:d.id,values:{unitBase:0,debtClosedAt:nowISO,
        debtClosedBy:'shift_weigh',debtClosedOp:m.opId,debtClosedAmount:d.amount}}))
    ].map(r=>({...r,ref:C.fstore.collection(STOCK_CONTAINERS_COLL).doc(r.id)}));
    if(m.engine2Owner){
      await C.fstore.runTransaction(async t=>{
        const snaps=await Promise.all(rows.map(r=>t.get(r.ref)));
        let live;
        for(const [index,r] of rows.entries()){
          const doc=snaps[index],ct=doc.exists?doc.data():null;
          if(!ct||ct.itemId!==m.itemId)throw Error('Thiếu bản sao mã cân '+r.id);
          if(r.p?ct.lastShiftWeigh?.op===m.opId:ct.debtClosedOp===m.opId)continue;
          let values=r.values;
          if(r.p){
            if(ct.status!=='open')continue; // Đã báo hết sau lượt cân, không mở lại.
            if(Number(ct.unitBase)!==r.p.before){
              live??=(await _ueActiveUnitsRef(m.itemId).once('value')).val()||{};
              const u=live[r.id];
              if(!u||u.shiftWeigh?.op!==m.opId||!Number.isFinite(u.unitBase))
                throw Error('Mã thay đổi sau khi cân, cần đối chiếu '+r.id);
              values={...values,unitBase:u.unitBase};
            }
          }
          t.update(r.ref,values);
        }
      });
    }else{
      await Promise.all(rows.map(r=>_ueRetryAsync(()=>r.ref.update(r.values))
        .catch(err=>console.warn('[Cân cuối ca] đồng bộ mã lỗi',r.id,err))));
    }
    const debtSum=round2(res.debt.reduce((s,d)=>s+(Number(d.amount)||0),0));
    // Từng mã có txId riêng. Dù đứt giữa lượt vẫn tính tồn theo trạng thái RT đã ghi.
    let stock=null;
    try {
      for(const p of res.per){
        let amt=round2(p.baseline-p.weighed);            // >0 = hụt, <0 = dư
        const isNewest=p.id===res.newestId;
        if(isNewest) amt=round2(amt+debtSum);
        if(Math.abs(amt)<=0.005) continue;
        const debtNote=(isNewest && res.debt.length)
          ? ' · chốt nợ FIFO '+res.debt.map(d=>(d.code||'')+' '+fmtPrepQty(d.amount)).join(', ') : '';
        await applyStockTransactionPOS({
          itemId:m.itemId, type:amt>0?'WASTE':'ADJUSTMENT', qty:-amt,
          note:`Hao hụt cân cuối ca · mã ${p.code}: sổ ${fmtPrepQty(p.baseline)} → cân ${fmtPrepQty(p.weighed)} ${m.unit||''}`+debtNote,
          staff:m.staffName, staffEmployeeId:m.staffId, referenceId:m.opId,
          deriveFromUnits:true, txId:m.opId+'_'+p.id, businessDate:m.day, measured:true,
          meta:{ wasteKind:'shift_weigh', ...(m.engine2Owner?{engine2Owner:true}:{}), shiftWeighOp:m.opId, containerId:p.id, containerCode:p.code,
            bookQty:p.baseline, weighedQty:p.weighed,
            ...((m.largeDevIds||[]).includes(p.id) ? { largeDeviation:true } : {}),
            ...(isNewest && res.debt.length ? { debtAbsorbed:res.debt } : {}) }
        },SHIFT_LEDGER);
      }
    } finally {
      stock=await _ueRecomputeCurrentStock(m.itemId, STOCK_CONTAINERS_COLL,!!m.engine2Owner).catch(()=>null);
    }
    if(res.debt.length) C.hooks.fifoChanged().catch(()=>{});
    if(m.engine2Owner && !Number.isFinite(stock))
      throw Error('Chưa xác nhận được tồn sau cân. Thử lại theo biên nhận.');
    const out=weighSummary(res);
    // [v5 duty] Hồ sơ vụ lệch theo ca cho NL — chạy NỀN, không chặn luồng cân/kết ca/bán hàng.
    // Engine2 measurement commands own their responsibility/checkpoint records.
    // The inventory operation remains the same idempotent v20 protocol.
    if (!m.engine2Owner) dutyBg(dutyOnNlWeigh(m, out), 'nl_' + m.itemId);
    return out;
  }

  // Tự bù lượt cân dở dang (RT đã ghi, sổ chưa ghi xong) của đúng ngày đang kết ca.
  //   · 'rt_done' có kết quả → ghi nốt sổ theo kết quả đó.
  //   · 'planned' → đọc RT: mọi mã đã mang dấu lượt này → dựng lại kết quả và ghi nốt; không mã
  //     nào mang dấu → RT chưa từng bị đổi, bỏ lượt; dở dang/không dựng lại được → báo Quản lý.
  async function shiftWeighHealPendingPOS(day, pending){
    const closeRef=C.fstore.collection('daily_closings_gieogieo').doc(day);
    const drop=opId=>closeRef.update({ ['shiftWeighPending.'+opId]: C.FieldValue.delete() }).catch(()=>{});
    for(const opId of Object.keys(pending||{})){
     try{
      const p=pending[opId]||{};
      if(p.engine2Owner) continue; // Engine2 durable request owns recovery and its single responsibility writer.
      if(!p.itemId) { await drop(opId); continue; }
      const m={itemId:p.itemId, itemName:p.itemName||'', unit:p.unit||'', opId, day:p.day||day,
        staffName:p.staffName||'', staffId:p.staffId||''};
      let res=(p.stage==='rt_done' && p.result && Array.isArray(p.result.per)) ? p.result : null;
      if(!res){
        const src=(await _ueActiveUnitsRef(p.itemId).once('value')).val()||{};
        const ids=Array.isArray(p.unitIds)?p.unitIds:[];
        const marked=ids.filter(id=>src[id] && src[id].shiftWeigh && src[id].shiftWeigh.op===opId);
        if(!marked.length && ids.every(id=>src[id])){ await drop(opId); continue; }
        res=shiftWeighResFromRtPOS(src, ids, opId);
        if(!res){
          await C.fstore.collection('alerts_gieogieo').doc(('shift_weigh_heal_failed_'+opId).slice(0,180)).set(_st({
            type:'shift_weigh_heal_failed', severity:'danger', status:'new', businessDate:day, createdAt:new Date(C.now()).toISOString(),
            itemId:p.itemId, itemName:p.itemName||'', opId,
            title:`"${p.itemName||p.itemId}": lượt cân cuối ca bị ngắt giữa chừng, không tự hoàn tất được`,
            note:'Tồn theo mã có thể đã đổi mà chưa có dòng sổ hao hụt. Đối chiếu tem của món này và ghi bù tay nếu cần.'
          }),{merge:true}).catch(()=>{});
          await drop(opId); continue;
        }
      }
      res={...res, debt:Array.isArray(res.debt)?res.debt:Object.values(res.debt||{})};
      await shiftWeighFinishPOS(m, res);
      await drop(opId);
     }catch(err){ console.warn('[Cân cuối ca] tự bù lượt', opId, 'lỗi — thử lại lần sau', err); }
    }
  }

  // Chuyển một phần "hao hụt cân cuối ca" của NL sang dùng bù BTP: giảm qty trên đúng các dòng
  // WASTE của lượt cân + ghi 1 dòng CONSUMPTION, trong CÙNG một transaction. Không đổi tồn/quầy:
  // lượng này đã rời tem và quầy từ lúc ghi hao hụt. txId của dòng CONSUMPTION cố định → chạy
  // lại không chuyển hai lần. Không ghi WASTE dương vì các báo cáo bên Quản lý cộng trị tuyệt đối.
  async function shiftWeighReclassToConsumptionPOS(o){
    const coll=C.fstore.collection('stock_transactions_gieogieo');
    const txRef=coll.doc(o.txId);
    const rows=(await coll.where('shiftWeighOp','==',o.opId).get()).docs
      .filter(d=>d.data().type==='WASTE' && d.data().itemId===o.itemId)
      .sort((a,b)=>a.id.localeCompare(b.id));
    const nowISO=new Date(C.now()).toISOString();
    await C.fstore.runTransaction(async t=>{
      const done=await t.get(txRef);
      if(done.exists) return;
      const snaps=await Promise.all(rows.map(d=>t.get(d.ref)));
      let left=round2(o.qty);
      const touched=[];
      snaps.forEach(sn=>{
        if(!(left>0.005) || !sn.exists) return;
        const x=sn.data(), avail=round2(-(Number(x.qty)||0));
        if(!(avail>0.005)) return;
        const take=round2(Math.min(avail,left));
        left=round2(left-take);
        touched.push({ref:sn.ref, x, take});
      });
      if(left>0.005) throw new Error('Lượng dùng bù lớn hơn hao hụt cân cuối ca đã ghi — cần Quản lý kiểm tra');
      touched.forEach(({ref,x,take})=>t.update(ref,{
        qty:round2((Number(x.qty)||0)+take),
        qtyBeforeReclass: x.qtyBeforeReclass!=null ? x.qtyBeforeReclass : (Number(x.qty)||0),
        reclassifiedToConsumptionQty: round2((Number(x.reclassifiedToConsumptionQty)||0)+take),
        reclassifiedAt: nowISO,
        note: `[Chuyển ${fmtPrepQty(take)} ${o.unit||''} sang dùng bù ${o.prepName||''}] ` + (x.note||'')
      }));
      t.set(txRef,_st({
        itemId:o.itemId, type:'CONSUMPTION', qty:-round2(o.qty), resultingStock:null,
        note:'Dùng bù cho '+(o.prepName||'')+' (nhân viên xác nhận cuối ca — chuyển từ hao hụt cân cuối ca)',
        staff:o.staffEmp.fullName||'', staffEmployeeId:o.staffEmp.id||'', referenceId:o.reconId,
        createdAt:nowISO, businessDate:o.day, status:'posted', source:'pos',
        substitutionFor:o.prepId, substitutionReconId:o.reconId,
        reclassFromShiftWeigh:o.opId, reclassFromTxIds:touched.map(x=>x.ref.id)
      }));
    });
  }

  // Chốt một món có tem. Trả về kết quả và gắn vào l._applied (bấm xác nhận lại không làm lại).
  //   · Có mã "không có trên tay" → không ghi gì vào mã nào, chỉ báo Quản lý.
  //   · Đủ mã → MỘT transaction RT trên node của NL: đặt unitBase từng mã = số cân (giữ lượt bán
  //     xen giữa), gỡ các node nợ đã báo hết (finishedDebt) vì lượng đó đã nằm trong số cân.
  //     Hao hụt = sổ (Σ mốc + Σ nợ) − Σ số cân; phần nợ gắn vào mã mở MỚI NHẤT — cùng quy ước
  //     dồn nợ của _ueComputeAllocation/unitEngineOnOpen.
  //   · Sổ: mỗi mã có lệch → 1 dòng WASTE (hụt) hoặc ADJUSTMENT (dư), txId cố định theo lượt.
  async function shiftWeighApplyLinePOS(l, day, staffEmp, seed){
    if(l._applied) return l._applied;
    const nowISO=new Date(C.now()).toISOString();
    if(l.engine2Owner&&!/^e2sw_[a-f0-9]{32}$/.test(l.engine2OpId||''))throw shiftWeighErr('Mã lượt cân Engine2 không hợp lệ');
    const opId=l.engine2Owner?l.engine2OpId:('sw_'+day+'_'+l.itemId+'_'+seed).replace(/[^\w\-]/g,'_').slice(0,150);
    if(!l.units.length) return (l._applied={status:'skipped',opId});
    const missing=l.units.filter(u=>u.state==='missing');
    if(missing.length){
      await C.fstore.collection('alerts_gieogieo').doc(('shift_weigh_unconfirmed_'+day+'_'+l.itemId).replace(/[^\w\-]/g,'_').slice(0,180)).set(_st({
        type:'shift_weigh_unconfirmed', severity:'warning', status:'new', businessDate:day, createdAt:nowISO,
        itemId:l.itemId, itemName:l.itemName,
        title:`"${l.itemName}" cân cuối ca: ${missing.length} mã đang mở không có trên tay`,
        codes:missing.map(u=>u.code||''), opId,
        note:'Chưa chỉnh số của mã nào và chưa chốt nợ của món này. Kiểm tra mã đó đã dùng hết (vứt vỏ) hay thất lạc, rồi báo hết / báo mất đúng luồng.',
        staff:staffEmp.fullName, staffEmployeeId:staffEmp.id
      }),{merge:true});
      return (l._applied={status:'unconfirmed',opId});
    }
    // Mốc còn đang chờ (vừa gõ xong) → lấy nốt; mốc không đọc được thì lấy lại ngay bây giờ.
    for(let j=0;j<l.units.length;j++){
      const u=l.units[j];
      const i=C.state._shiftInventoryCountStatePOS().lines.indexOf(l);
      if(u._t){ clearTimeout(u._t); u._t=null; u._p=C.af.shiftWeighCaptureBaselinePOS(i,j); }
      if(u._p) await u._p;
      if(u.baseline===null && !u.gone) await C.af.shiftWeighCaptureBaselinePOS(i,j);
      if(u.gone || u.baseline===null) throw shiftWeighErr(l.itemName+': mã '+u.code+' không còn đang mở hoặc chưa đọc được sổ — tải lại mã của món này','SW_RELOAD');
    }
    // Lệch > 25% dung tích (hoặc của số sổ nếu mã không có dung tích) gần như luôn là cân sai
    // (quên bì, chọn nhầm dụng cụ, nhầm đơn vị) chứ không phải hao hụt thật. Hỏi lại một lần.
    const devs=l.units.filter(u=>{
      const base=u.capacity>0?u.capacity:Math.max(Math.abs(u.baseline),1);
      return Math.abs(u.baseline-u.weighed)>base*SHIFT_WEIGH_DEVIATION_PCT/100;
    });
    if(devs.length && !l._devAck && !l._rtDone){
      throw shiftWeighErr(l.itemName+': số cân của mã '+devs.map(u=>u.code).join(', ')+' lệch nhiều so với sổ. Kiểm tra lại bì, dụng cụ đựng và đơn vị rồi cân lại.','SW_DEVIATION');
    }
    const meta={itemId:l.itemId, itemName:l.itemName, unit:l.unit, opId, day, ...(l.engine2Owner?{engine2Owner:true}:{}),
      staffName:staffEmp.fullName||'', staffId:staffEmp.id||'', largeDevIds:devs.map(u=>u.id)};
    const closeRef=C.fstore.collection('daily_closings_gieogieo').doc(day);
    let res=l._rtDone||null;
    const receiptRef=l.engine2Owner?C.fstore.collection('duty_digests_gieogieo').doc('_engine2').collection('operations').doc(opId):null;
    let recorded=false;
    if(receiptRef){
      const receipt=await receiptRef.get(), savedOp=receipt.exists?receipt.data():null;
      const completed=finishedWeigh(savedOp,l,day,staffEmp,opId);
      if(completed)return (l._applied=completed);
      if(savedOp?.inventoryResult){res=savedOp.inventoryResult;recorded=true;}
      else {const pending=await closeRef.get();const saved=pending.exists&&pending.data().shiftWeighPending?.[opId];if(saved?.stage==='rt_done'&&saved.result)res=saved.result;}
    }
    if(!res){
      await prepReconAssertFree(l.itemId, null);
      // [BỀN VỮNG] Ghi lượt dở dang TRƯỚC khi đổi RT. App tắt / mất mạng đúng lúc RT đã ghi mà sổ
      // chưa ghi → lần vào bước kiểm kê cuối ca kế tiếp tự hoàn tất nốt (shiftWeighHealPendingPOS),
      // không để tồn đổi mà thiếu dòng sổ. Ghi lỗi thì DỪNG — RT chưa bị đụng tới.
      await closeRef.set(_st({ shiftWeighPending: { [opId]: { ...meta, stage:'planned', at:nowISO,
        unitIds:l.units.map(u=>u.id) } } }), { merge:true });
      const parent=_ueActiveUnitsRef(l.itemId);
      const known=new Set(l.units.map(u=>u.id));
      for(let attempt=0; attempt<4 && !res; attempt++){
        const map=(await parent.once('value')).val()||{};
        let out=null, abort='', overwritten=[];
        const r=await parent.transaction(cur=>{
          out=null; abort=''; overwritten=[];
          // Callback lần đầu có thể nhận null từ cache dù máy chủ có dữ liệu — dùng snapshot vừa
          // đọc để máy chủ tự phát hiện xung đột và gọi lại (cùng cách prepReconSetUnit).
          const src=cur==null?map:cur;
          if(!src || !Object.keys(src).length){ abort='empty'; return; }
          if(src.__prepLock){ abort='prep_lock'; return; }
          const applied=l.units.filter(u=>src[u.id] && src[u.id].shiftWeigh && src[u.id].shiftWeigh.op===opId);
          if(applied.length===l.units.length){ out={already:true,src}; return; }
          if(applied.length){ abort='partial'; return; }
          overwritten=l.units.filter(u=>src[u.id] && shiftWeighAbsSig(src[u.id])!==(u.baselineSig||''));
          if(overwritten.length){ abort='concurrent'; return; }
          const ids=Object.keys(src).filter(k=>k!=='__prepLock' && src[k] && typeof src[k]==='object');
          if(ids.some(k=>!src[k].finishedDebt && !src[k].discardPending && !known.has(k))){ abort='new_unit'; return; }
          if(l.units.some(u=>!src[u.id] || src[u.id].finishedDebt || src[u.id].discardPending)){ abort='unit_gone'; return; }
          const per=l.units.map(u=>{
            const node=src[u.id], before=round2(Number(node.unitBase)||0);
            return {id:u.id, code:node.code||u.code||'', openedAt:Number(node.openedAt)||0,
              before, after:round2(Number(u.weighed)+(before-u.baseline)), baseline:Number(u.baseline), weighed:Number(u.weighed)};
          });
          const debt=ids.filter(k=>src[k].finishedDebt && !src[k].discardPending)
            .map(k=>({id:k, code:src[k].code||k, amount:round2(Number(src[k].unitBase)||0)}));
          const newest=per.reduce((a,b)=>(b.openedAt>=a.openedAt?b:a), per[0]);
          const next={...src};
          per.forEach(p=>{
            next[p.id]={...src[p.id], unitBase:p.after, shiftWeigh:{op:opId, before:p.before, after:p.after,
              baseline:p.baseline, weighed:p.weighed, newest:p.id===newest.id, ...(p.id===newest.id && debt.length?{debt}:{})}};
          });
          debt.forEach(d=>{ delete next[d.id]; });
          out={already:false, per, debt, newestId:newest.id};
          return next;
        });
        if(out && out.already){ res=shiftWeighResFromRtPOS(out.src, l.units.map(u=>u.id), opId); break; }
        if(r.committed && out){
          const saved=(r.snapshot && r.snapshot.val()) || {};
          if(!l.units.every(u=>saved[u.id] && saved[u.id].shiftWeigh && saved[u.id].shiftWeigh.op===opId))
            throw shiftWeighErr(l.itemName+': không xác nhận được số vừa ghi — bấm xác nhận lại (an toàn, không ghi đôi)');
          res={per:out.per, debt:out.debt, newestId:out.newestId}; break;
        }
        if(abort==='prep_lock'||abort==='partial'||abort==='new_unit'||abort==='unit_gone'||abort==='empty'||abort==='concurrent'){
          // RT chưa bị đổi — bỏ lượt dở dang đã ghi ở trên để bước tự bù không phải đoán.
          await closeRef.update({ ['shiftWeighPending.'+opId]: C.FieldValue.delete() }).catch(()=>{});
        }
        if(abort==='concurrent'){
          // Số cân của các mã này không còn áp được — buộc cân lại (vẫn giữ xác nhận đang cầm mã).
          overwritten.forEach(u=>shiftWeighResetUnitPOS(u));
          throw shiftWeighErr(l.itemName+': mã '+overwritten.map(u=>u.code).join(', ')+' vừa được chỉnh số ở nơi khác sau lúc cân — cân lại mã đó','SW_RELOAD');
        }
        if(abort==='prep_lock') throw shiftWeighErr(l.itemName+' đang chờ cân của mẻ chế biến — chốt mẻ trước rồi xác nhận lại');
        if(abort==='partial') throw shiftWeighErr(l.itemName+': lượt cân này đã ghi dở trên một phần mã — báo Quản lý kiểm tra, không tự ghi lại');
        if(abort==='new_unit'||abort==='unit_gone'||abort==='empty')
          throw shiftWeighErr(l.itemName+': danh sách mã đang mở vừa đổi (có mã mới mở hoặc vừa báo hết) — tải lại mã của món này rồi cân lại','SW_RELOAD');
        await new Promise(rs=>setTimeout(rs,120*(attempt+1)));
      }
      if(!res) throw shiftWeighErr('Chưa ghi được số cân của '+l.itemName+' — bấm xác nhận lại (an toàn, không ghi đôi)');
      l._rtDone=res;
      // Luồng cũ dùng sổ ngày. Luồng tự động giữ kết quả tại operations, chỉ ghi
      // dự phòng vào sổ ngày nếu không xác nhận được lần ghi biên nhận bên dưới.
      if(!receiptRef)await savePendingResult();
    }
    async function savePendingResult(){
      await closeRef.set(_st({shiftWeighPending:{[opId]:{stage:'rt_done',result:res}}}),{merge:true})
        .catch(err=>console.warn('[Cân cuối ca] không ghi được bản dự phòng, cần đối chiếu tem',err));
    }
    // Luôn lưu kết quả RT trước khi ghi bản sao và sổ.
    if(receiptRef){
      if(res.per.length!==l.units.length||res.per.some((p,i)=>p.id!==l.units[i].id||
        Number(p.weighed)!==Number(l.units[i].weighed)||Number(p.baseline)!==Number(l.units[i].baseline)))
        throw Error('Số cân khác kết quả đã ghi vào kho.');
      if(!recorded){
        try{await receiptRef.set({inventoryResult:res,inventoryRecordedAt:nowISO},{merge:true});}
        catch(err){await savePendingResult();throw err;}
      }
    }
    const sum=await shiftWeighFinishPOS(meta, res);
    if(devs.length){
      await C.fstore.collection('alerts_gieogieo').doc(('shift_weigh_large_dev_'+opId).slice(0,180)).set(_st({
        type:'shift_weigh_large_deviation', severity:'warning', status:'new', businessDate:day, createdAt:nowISO,
        itemId:l.itemId, itemName:l.itemName, opId, codes:devs.map(u=>u.code||''),
        title:`"${l.itemName}" cân cuối ca: mã ${devs.map(u=>u.code).join(', ')} lệch nhiều so với sổ — nhân viên đã xác nhận vẫn ghi`,
        note:'Hao hụt/dư của lượt này đã ghi theo số cân. Nếu là cân sai, chỉnh lại mã ở Kho ▸ Cân lại mã.',
        staff:staffEmp.fullName, staffEmployeeId:staffEmp.id
      }),{merge:true}).catch(()=>{});
    }
    if(receiptRef){
      // Chỉ xác nhận sau khi tem, từng dòng sổ và tổng tồn đều đã xong.
      const batch=C.fstore.batch();
      batch.update(receiptRef,{inventoryFinal:2,inventoryKey:weighIdentity(l,day,staffEmp,opId)});
      batch.update(closeRef,{['shiftWeighPending.'+opId]:C.FieldValue.delete()});
      await batch.commit();
    }else await closeRef.update({ ['shiftWeighPending.'+opId]: C.FieldValue.delete() })
      .catch(err=>console.warn('[Cân cuối ca] dọn lượt dở dang lỗi (lần tự bù sau chạy lại vô hại)', err));
    return (l._applied={status:'reconciled', opId, ...sum});
  }

  // [E4.2] Cấp lại mã cho MỘT tem — chép khối ghi dùng chung của missingLabelDoReprint /
  // bulkReprintByDateConfirm (posgieo.html). Đọc lại ngay trước khi ghi; chỉ tem sealed/open.
  // Trả { containerId, oldCode, newCode, itemName } hoặc null (bỏ qua).
  async function codesReprint(containerId, o) {
    const staffId = (o && o.staffId) || '', reason = (o && o.reason) || '';
    const nowISO = (o && o.nowISO) || new Date(C.now()).toISOString();
    const ref = C.fstore.collection(STOCK_CONTAINERS_COLL).doc(containerId);
    const doc = await ref.get();
    if (!doc.exists) return null;
    const c = doc.data();
    // Đọc lại NGAY TRƯỚC KHI GHI — nếu ai đó vừa tìm thấy tem này và quét mở/báo hết
    // trong lúc đang xử lý ở đây thì bỏ qua, đừng cấp tem mới đè lên một container đã
    // đổi trạng thái từ lúc đối chiếu xong tới giờ.
    if (c.status !== 'sealed' && c.status !== 'open') return null;
    const oldCode = c.code || '';
    const newCode = await genStockContainerCode(c.itemId, c.itemName, c.businessDate);
    const events = Array.isArray(c.labelEvents) ? c.labelEvents.slice() : [];
    events.push({ type: 'REPORTED_MISSING', timestamp: nowISO, employeeId: staffId, oldLabelId: oldCode, newLabelId: null, reason, referenceId: null });
    events.push({ type: 'REPRINTED', timestamp: nowISO, employeeId: staffId, oldLabelId: oldCode, newLabelId: newCode, reason, referenceId: null });
    await ref.update({
      code: newCode,
      // originalLabelId giữ nguyên từ lần cấp tem ĐẦU TIÊN — không ghi đè qua nhiều
      // lần reprint, để luôn truy ngược được về tem gốc.
      originalLabelId: c.originalLabelId || oldCode,
      labelStatus: 'active',
      labelEvents: events,
      // Tem MỚI chưa in — phải rơi vào đúng hàng đợi "Tem chưa dán" có sẵn để nhân
      // viên in & dán lên, không tự bịa luồng in riêng.
      labelPrinted: false, labelPrintedAt: null
    });
    // [UNIT ENGINE v2] Tem đang 'open' có 1 bản sao `code` sống trong RT (dùng để hiện
    // trong toast/log lúc trừ kho) — containerId (khoá RT) không đổi khi cấp lại tem, chỉ
    // riêng `code` đổi, nên phải đồng bộ theo, không thì log sau này hiện mã CŨ trong khi
    // tem thật đã dán mã MỚI.
    if (c.status === 'open') {
      _ueActiveUnitsRef(c.itemId).child(containerId).update({ code: newCode })
        .catch(err => console.warn('[UnitEngine] đồng bộ code mới vào RT lỗi (không chặn cấp lại tem)', err));
    }
    return { containerId, oldCode, newCode, itemName: c.itemName || '' };
  }

  // [E4.2] Tìm lại tem đã báo mất — chép khối ghi của submitFoundLostContainer (posgieo.html):
  // đăng ký lại RT nếu tem đang mở lúc mất, trả trạng thái, ghi ADJUSTMENT +dung tích (tồn chốt theo tem).
  // Trả { status: 'ok'|'not_found'|'not_lost', c, nowISO }.
  async function lifecycleMarkFound(id, staffEmp) {
    const ref = C.fstore.collection(STOCK_CONTAINERS_COLL).doc(id);
    const doc = await ref.get();
    if (!doc.exists) return { status: 'not_found' };
    const c = doc.data();
    if (c.status !== 'lost') return { status: 'not_lost', c };
    const restoreStatus = c.lostFromStatus || 'sealed';
    const nowISO = new Date(C.now()).toISOString();
    // [BUG "Tìm lại hàng báo mất" — FIX] Nếu tem này ĐANG MỞ lúc bị báo mất, nó đã bị gỡ khỏi
    // RT khi chuyển sang 'lost' (xem approveLostReport/reportLostContainerManual bên
    // quanlygieo.html) — phục hồi status Firestore về 'open' thôi thì RT vẫn KHÔNG biết tem
    // này tồn tại, lần _ueRecomputeCurrentStock kế tiếp (bất kỳ lượt bán nào khác của CÙNG
    // nguyên liệu) sẽ suy currentStock thiếu mất đúng phần unitBase của tem này — coi như
    // tem tìm lại được vẫn bị "biến mất" khỏi kho sau vài lượt bán. Phải đăng ký lại vào RT
    // TRƯỚC khi đổi status — dùng baseQty (dung tích đầy) chứ không phải unitBase còn dở lúc
    // mất, để KHỚP với đúng số đang được cộng vào tồn kho ngay dưới đây (applyStockTransactionPOS
    // qty:+baseQty — quy ước sẵn có: tìm lại tính như tem mới nguyên, không suy luận lại phần
    // đã dùng trước khi mất).
    if (restoreStatus === 'open') {
      try {
        await _ueRetryAsync(() => _ueActiveUnitsRef(c.itemId).child(id).set({
          code: c.code || '', itemName: c.itemName || '', unit: c.unit || '',
          unitBase: Number(c.baseQty) || 0,
          capacity: Number(c.baseQty) || 0, openedAt: c.openedAt ? new Date(c.openedAt).getTime() : C.now()
        }));
      } catch (err) {
        console.error('[UnitEngine] đăng ký lại RT cho tem tìm lại lỗi sau 3 lần thử', id, err);
        C.hooks.report('⚠️ Tìm lại được ' + (c.code || '') + ' nhưng lỗi đồng bộ realtime', 'Tìm lại tem: lỗi đồng bộ', { ref: c.code || '' });
      }
  }
  await ref.update({
    status: restoreStatus,
    foundAt: nowISO, foundBy: staffEmp.fullName, foundByEmployeeId: staffEmp.id
  });
  await applyStockTransactionPOS({
    itemId: c.itemId, type: 'ADJUSTMENT', qty: Number(c.baseQty) || 0,
    note: 'Tìm lại hàng báo mất — mã ' + (c.code || ''), staff: staffEmp.fullName, staffEmployeeId: staffEmp.id,
    referenceId: id,
    // Mã đã về sealed/open (và RT nếu đang mở) ở trên — tồn chốt lại theo tem.
    deriveFromUnits: true,
    // reason: phân loại nhỏ hơn type — báo cáo cuối kỳ bên Quản lý tách riêng "Tìm lại
    // được" khỏi Điều chỉnh chung (xem computeLedgerRealMetrics bên quanlygieo.html).
    meta: { reason: 'lost_item_found' }
  });
    return { status: 'ok', c, nowISO };
  }

  // [E4.8] Vết bill → tem/lô (order_stock_traces) — dữ liệu engine; app quy công thức, engine ghi.
  function consumeWriteTrace(orderId, data, opts) { return C.fstore.collection('order_stock_traces_gieogieo').doc(orderId).set(_st(data), opts || { merge: true }); }

  // [E4 — Quản lý] Tên Quản lý vẫn dùng trong các nghiệp vụ chép nguyên văn từ quanlygieo.html.
  const CTN_COLL = STOCK_CONTAINERS_COLL;
  // [F1] Mốc mở (ms) của một lô BTP theo dữ liệu Firestore: lô "mở" lúc nấu xong.
  function _batchOpenedAtMs(b) {
    const v = b && (b.openedAt || b.finishedAt || b.completedAt);
    if (typeof v === 'number') return v;
    const t = Date.parse(v || '');
    return isFinite(t) ? t : 0;
  }
  // Suy tồn NL — bản Quản lý: không tính được thì BÁO LỖI (nơi gọi tự bắt), trả về tồn vừa tính.
  async function recomputeTemStock(itemId) {
    const v = await _ueRecomputeCurrentStock(itemId, STOCK_CONTAINERS_COLL);
    if (v === null || v === undefined) throw new Error('Không tính lại được tồn theo mã của ' + itemId);
    return v;
  }
  async function recomputePrepStock(prepId) { await _ueRecomputeCurrentStock(prepId, 'prep_batches_gieogieo'); }
  function logStockAnomaly(docId, a) { return logStockAnomalyPOS(docId, a); }

  // [E4.4/E4.9 — Quản lý] chép nguyên văn từ quanlygieo.html: setLocationStock, prepBatchSetQtyCore, prepBatchRestoreCore, approvePendingLostReportsForItem, ctnAdjustCore
  // Ghi 1 dòng ledger cho mỗi lần đặt số — không có vết thì lần sau nhìn con số lạ
  // sẽ không ai biết là do đếm lại hay do lỗi.
  async function setLocationStock({itemId, locationId, locationName, qty, staff}){
    const itemRef = C.fstore.collection('inventory_items_gieogieo').doc(itemId);
    const txRef = C.fstore.collection('stock_transactions_gieogieo').doc();
    await C.fstore.runTransaction(async (t)=>{
      const lock=await t.get(C.fstore.collection('prep_ingredient_locks_gieogieo').doc(itemId));
      if(lock.exists)throw new Error('NL đang chờ cân của mẻ — chốt mẻ trước khi đặt lại tồn quầy');
      const doc = await t.get(itemRef);
      if(!doc.exists) throw new Error('Nguyên liệu không tồn tại (có thể vừa bị xoá)');
      const data = doc.data();
      const prev = Number((data.locationStock||{})[locationId])||0;
      t.update(itemRef, { [`locationStock.${locationId}`]: Number(qty), updatedAt:new Date(C.now()).toISOString() });
      t.set(txRef, _st({
        itemId, type:'LOC_SET', qty: Number(qty)-prev,
        prevLocStock: prev, resultingLocStock: Number(qty),
        resultingStock: Number(data.currentStock)||0,   // tổng KHÔNG đổi, ghi lại cho màn lịch sử đọc được
        locationId, locationName: locationName||'',
        note: `Đếm và đặt lại tồn tại ${locationName||locationId}`,
        staff: staff||'', createdAt:new Date(C.now()).toISOString(),
        businessDate: C.af.dkey(new Date(C.now())), status:'posted', source:'management'
      }));
    });
  }

  // [MỚI] Sửa TRỰC TIẾP số lượng còn lại của một lô ĐANG 'active'/'cooking' (chưa từng
  // bị đóng) — dùng cho chiều "dư" của cảnh báo lệch đếm BTP: nhân viên đếm cuối ca gõ
  // nhầm số CAO hơn hệ thống, hệ thống ghi đè thẳng qtyRemaining của lô mà không qua bước
  // duyệt nào (xem _submitPrepCountImpl bên posgieo.html). Khác hẳn prepBatchRestoreCore()
  // bên dưới (dành cho lô ĐÃ bị đánh dấu 'hết' rồi mở lại): lô active vẫn đang đóng góp
  // đúng qtyRemaining HIỆN TẠI vào currentStock rồi, nên chỉ được cộng/trừ đúng PHẦN
  // CHÊNH LỆCH (delta) — cộng nguyên qty như bên kia sẽ ra tồn kho tăng gấp đôi.
  async function prepBatchSetQtyCore(batchId, qty){
    const batchRef = C.fstore.collection('prep_batches_gieogieo').doc(batchId);
    const batchDoc = await batchRef.get();
    if(!batchDoc.exists) throw new Error('Lô không còn tồn tại');
    const b = batchDoc.data();
    // [v14] Đang có lượt cân lại (xác minh) DỞ trên BTP này → không chỉnh số lô: phải hoàn tất/làm lại lượt đó trước (chữa lịch sử không được xoá dữ liệu lượt đã sửa RT).
    try {
      const tk = await C.fstore.collection('duty_tasks_gieogieo').doc('verify_' + b.prepId).get();
      if (tk.exists && (tk.data().status === 'processing' || (tk.data().status === 'open' && tk.data().partialRt === true)))
        throw new Error('Đang có lượt cân lại dở cho BTP này — hoàn tất hoặc làm lại lượt đó trước khi chỉnh số lô');
    } catch (e) { if (/lượt cân lại dở/.test(String(e.message))) throw e; console.warn('[Điều chỉnh] không đọc được việc cân lại', e); }
    const before = Number(b.qtyRemaining) || 0;
    const delta = Math.round((qty - before)*100)/100;
    const nowISO = new Date(C.now()).toISOString();
    await batchRef.update({
      qtyRemaining: qty, unitBase: qty,
      correctedAt: nowISO, correctedBy: 'management', correctedFromQty: before,
      correctedNote: 'Điều chỉnh — nhân viên đếm cuối ca ghi nhầm số, sửa lại theo số Quản lý nhập'
    });
    // Đồng bộ RTDB (Unit Engine) — GHI ĐÈ thẳng unitBase mới, cùng cách _submitPrepCountImpl()
    // bên POS đã ghi lúc đếm cuối ca (không phải cộng/trừ delta ở đây, RT lưu số tuyệt đối).
    let rtOk = false;
    try{
      await _ueActiveUnitsRef(b.prepId, true).child(batchId).transaction(cur => {
        const node = {
          code: (cur && cur.code) || b.batchCode || '', itemName: (cur && cur.itemName) || b.prepName || '',
          unit: (cur && cur.unit) || b.unit || '', capacity: (cur && cur.capacity) || Number(b.qtyInitial) || qty,
          openedAt: (cur && cur.openedAt) || C.now(), unitBase: qty
        };
        if (cur && cur.rev !== undefined) node.rev = cur.rev;
        if (cur && _ueChgBroken(cur)) {
          // Nhật ký của node ĐÃ VỠ (có thay đổi không ghi): chữa bằng MỐC LỊCH SỬ MỚI, kể cả khi số nhập đúng bằng số RT hiện tại — chgBase đặt theo số mới, nhật ký cũ xoá,
          // chgTrim = bây giờ → mọi mốc cân TRƯỚC lúc chữa vẫn bị từ chối (không tính lại baseline để công nhận quá khứ).
          node.chgBase = qty; node.chg = null; node.chgTrim = C.now();
          node.rev = (Number(cur.rev) || C.now() * 1000) + 1;
        } else if (cur && Number.isFinite(Number(cur.unitBase)) && Math.abs(qty - Number(cur.unitBase)) > 1e-9) {
          // Nhật ký còn nguyên: giữ lịch sử, thêm dòng delta (mốc cân trước lúc chỉnh vẫn dựng lại được).
          if (cur.chg) node.chg = _ueChgList(cur.chg);
          if (cur.chgTrim) node.chgTrim = cur.chgTrim;
          if (cur.chgBase !== undefined) node.chgBase = cur.chgBase;
          _ueChgPush(node, C.now(), qty - Number(cur.unitBase));
        }
        return node;
      });
      rtOk = true;
    }catch(rtErr){
      console.warn('[Điều chỉnh] ghi RTDB lỗi — Firestore đã đúng số, đánh dấu _ueRtStale để không bị ăn nhầm:', rtErr);
    }
    await batchRef.update({ _ueRtStale: !rtOk });

    // RT đã đúng số → chốt tồn theo tổng lô; RT lỗi thì cộng tay (lô đã đánh dấu _ueRtStale).
    if(rtOk) await recomputePrepStock(b.prepId);
    else{
      const prepRef = C.fstore.collection('prep_items_gieogieo').doc(b.prepId);
      await C.fstore.runTransaction(async t=>{
        const doc = await t.get(prepRef);
        if(!doc.exists) return;
        const cur = Number(doc.data().currentStock)||0;
        t.update(prepRef, { currentStock: Math.round((cur+delta)*100)/100, updatedAt: nowISO });
      });
    }

    return { b, qty, delta, rtOk };
  }

  // [SỬA] Lõi khôi phục lô — tách ra dùng chung cho CẢ HAI lối vào:
  //   1. Từ cảnh báo "Lệch đếm bán thành phẩm" (submitPrepVarianceAdjust)
  //   2. Từ ngay dòng "Bán hết"/"Hết hạn/bỏ" trong popup "Hoạt động BTP" ở màn
  //      Hôm nay (submitBatchAdjustDirect) — thêm theo yêu cầu: cảnh báo vừa mới
  //      có mã lô gần đây, còn lô cũ hơn (hoặc đang xem trực tiếp trong feed)
  //      vẫn cần sửa được mà không phải đoán qua cảnh báo nào.
  // Cả hai lối vào đều chỉ cần TRUYỀN ĐÚNG batchId — không còn phải đoán "lô nào
  // bị hết cùng lúc" từ bên ngoài: hàm này tự tra bằng CHÍNH mốc usedUpAt/expiredAt
  // của lô đang sửa (đọc TRƯỚC khi xoá 2 trường đó), nên đúng bằng cách cảnh báo
  // vẫn dùng, chỉ khác nguồn gốc mốc thời gian.
  // CHỈ dùng cho lô ĐÃ bị đóng (used_up/expired) — lô còn 'active' dùng
  // prepBatchSetQtyCore() ở trên, KHÔNG dùng hàm này (sẽ cộng đúp tồn kho).
  async function prepBatchRestoreCore(batchId, qty){
    const batchRef = C.fstore.collection('prep_batches_gieogieo').doc(batchId);
    const batchDoc = await batchRef.get();
    if(!batchDoc.exists) throw new Error('Lô không còn tồn tại');
    const b = batchDoc.data();
    const markedAt = b.usedUpAt || b.expiredAt || null;

    // Có lô nào KHÁC của cùng nguyên liệu cũng bị đánh dấu hết đúng cùng khoảnh khắc
    // này không — quyết định có đảo được dòng hao hụt hay không (đọc TRƯỚC khi sửa,
    // vì sau khi sửa chính lô này sẽ không còn usedUpAt/expiredAt để tự khớp mình nữa).
    let siblingCount = 0;
    if(markedAt){
      const [usedUpSnap, expiredSnap] = await Promise.all([
        C.fstore.collection('prep_batches_gieogieo').where('prepId','==',b.prepId).where('usedUpAt','==',markedAt).get(),
        C.fstore.collection('prep_batches_gieogieo').where('prepId','==',b.prepId).where('expiredAt','==',markedAt).get()
      ]);
      const ids = new Set();
      usedUpSnap.forEach(d=>{ if(d.id!==batchId) ids.add(d.id); });
      expiredSnap.forEach(d=>{ if(d.id!==batchId) ids.add(d.id); });
      siblingCount = ids.size;
    }

    const nowISO = new Date(C.now()).toISOString();
    await batchRef.update({
      qtyRemaining: qty, unitBase: qty, status: 'active',
      usedUpAt: null, expiredAt: null, expiredReason: null,
      correctedAt: nowISO, correctedBy: 'management', correctedFromStatus: b.status,
      correctedNote: 'Điều chỉnh — nhân viên báo hết nhầm, khôi phục theo số Quản lý nhập'
    });

    // [MỚI] Ghi lại đúng node RTDB của lô này — đây mới là nguồn THẬT mà Unit Engine
    // bên POS dùng để biết "bán/nấu tiếp thì lấy từ lô nào" theo thời gian thực. Node
    // này đã bị XOÁ lúc lô báo hết (xem posgieo.html: nhánh discard của
    // _submitPrepCountImpl gọi `.remove()`) — không ghi lại thì lô tuy đúng số ở
    // Firestore nhưng "vô hình" với FIFO cho tới tận lần kiểm kê cuối ngày kế tiếp mới
    // tự đồng bộ lại. Dùng ĐÚNG path + schema với _ueActiveUnitsRef() bên POS.
    let rtOk = false;
    try{
      await _ueActiveUnitsRef(b.prepId).child(batchId).set({
        code: b.batchCode || '', itemName: b.prepName || '', unit: b.unit || '',
        // [F1 — chủ dự án duyệt] Giữ mốc mở GỐC của lô (lô BTP "mở" lúc nấu xong — finishedAt) để lô
        // khôi phục đứng đúng chỗ trong hàng FIFO (B3). Trước đây openedAt = giờ khôi phục → lô cũ
        // nhảy xuống cuối hàng, bán/nấu tiếp lấy lô mới trước dù lô cũ gần hết hạn hơn.
        capacity: Number(b.qtyInitial) || qty, openedAt: _batchOpenedAtMs(b) || C.now(), unitBase: qty
      });
      rtOk = true;
    }catch(rtErr){
      console.warn('[Điều chỉnh] ghi RTDB lỗi — Firestore đã đúng số, đánh dấu _ueRtStale để không bị ăn nhầm:', rtErr);
    }
    // RT ghi được thì tin RT (mới, khớp Firestore) — RT lỗi thì đánh dấu stale để lần suy
    // tồn tiếp theo bên POS biết bỏ qua RT (thiếu node) và tin số Firestore vừa sửa.
    await batchRef.update({ _ueRtStale: !rtOk });

    // Lô này vừa đóng góp lại đúng bằng ấy vào currentStock (trước đó đang đóng góp 0 vì bị
    // đánh dấu hết) — cộng thẳng vào Firestore, KHÔNG suy lại toàn bộ từ RTDB (app này
    // không chạy engine recompute đầy đủ như POS, chỉ ghi đúng 1 node vừa sửa ở trên).
    if(rtOk) await recomputePrepStock(b.prepId);
    else{
      const prepRef = C.fstore.collection('prep_items_gieogieo').doc(b.prepId);
      await C.fstore.runTransaction(async t=>{
        const doc = await t.get(prepRef);
        if(!doc.exists) return;
        const cur = Number(doc.data().currentStock)||0;
        t.update(prepRef, { currentStock: Math.round((cur+qty)*100)/100, updatedAt: nowISO });
      });
    }

    // Chỉ đảo lại đúng dòng hao hụt của lượt đếm gốc khi ĐÂY LÀ LÔ DUY NHẤT bị đánh dấu hết
    // đúng khoảnh khắc đó — có từ 2 lô trở lên thì không tách được phần nào của dòng waste
    // (ghi gộp theo nguyên liệu) thuộc đúng lô đang sửa, nên bỏ qua thay vì đoán.
    let daoHaoHut = 0;
    if(markedAt && siblingCount===0){
      const businessDate = C.af.dkey(new Date(markedAt));
      const txSnap = await C.fstore.collection('prep_transactions_gieogieo')
        .where('prepId','==',b.prepId).where('businessDate','==',businessDate).where('type','==','WASTE').get();
      const dong = txSnap.docs.filter(d => d.data().createdAt===markedAt && d.data().fromPrepCount && !d.data().reclassifiedFrom);
      if(dong.length){
        const wbatch = C.fstore.batch();
        dong.forEach(d => { daoHaoHut += Math.abs(Number(d.data().qty)||0); wbatch.update(d.ref, {
          type: 'ADJUSTMENT',
          reclassifiedFrom: 'WASTE', reclassifiedAt: nowISO, reclassifiedBy: 'management',
          reclassifyReason: 'Báo hết nhầm — lô thực tế vẫn còn, đã điều chỉnh lại đúng tồn',
          note: 'ĐIỀU CHỈNH (đảo từ hao hụt ghi nhầm do báo hết sai) · ' + (d.data().note||'')
        }); });
        await wbatch.commit();
      }
    }

    return { b, qty, rtOk, daoHaoHut };
  }

  // Duyệt các phiếu báo mất đang chờ của MỘT nguyên liệu (nhân viên bấm "Không tìm thấy" ở
  // màn Kiểm tra lại của kiểm kê POS). Mã → 'lost' (giữ lostFromStatus để POS "Tìm lại hàng
  // báo mất" phục hồi đúng), gỡ khỏi RT nếu đang mở, ghi Sổ lệch 'lost', rồi tính lại tồn.
  async function approvePendingLostReportsForItem(itemId, countId, codes){
    const snap = await C.fstore.collection('stock_lost_reports_gieogieo')
      .where('itemId','==',itemId).where('status','==','pending_review').get();
    const nowISO = new Date(C.now()).toISOString();
    // Phiếu kiểm kê mới ghi đúng danh sách mã báo mất của lượt đó; phiếu cũ (chưa có danh sách)
    // thì duyệt mọi phiếu báo mất đang chờ của món như trước.
    const docs = Array.isArray(codes) ? snap.docs.filter(d=>codes.includes(d.data().code)) : snap.docs;
    let loi = 0, khoa = 0;
    let daDoi = 0, duyet = 0;            // daDoi: số tem / phiếu ĐÃ đổi (kể cả mới giành) — nơi gọi dựa vào đó để biết còn từ chối được không
    // [v18] NL đang chờ cân của mẻ chế biến: KHÔNG gỡ mã đang mở khỏi RT (mẻ sẽ kẹt vì "mã mất khỏi danh sách
    // đang mở"). Giống mọi thao tác kho khác của Quản lý — để phiếu chờ, chốt mẻ xong duyệt lại. Mã chưa mở vẫn duyệt.
    let prepLocked = false;
    if (docs.length) {
      const [lkRt, lkFs] = await Promise.all([_ueActiveUnitsRef(itemId).child('__prepLock').once('value'),
        C.fstore.collection(PREP_RECON_LOCK_COLL).doc(itemId).get()]);
      prepLocked = !!(lkRt.val() || lkFs.exists);
    }
    try{
    for(const rep of docs){
      const r = rep.data();
      const cRef = C.fstore.collection(CTN_COLL).doc(r.containerId);
      let lostQty = 0, meta = null;
      // Giành phiếu TRƯỚC khi đụng tem: máy khác đang bấm «Từ chối» thì hoặc nó xong trước (mình dừng ở đây),
      // hoặc nó thấy phiếu đã có người duyệt và dừng. Không thể vừa gỡ tem vừa bị từ chối.
      let gianh = null;
      await C.fstore.runTransaction(async t=>{
        const repDoc = await t.get(rep.ref), cDoc = await t.get(cRef);
        if(!repDoc.exists || repDoc.data().status !== 'pending_review'){ gianh = null; return; }
        if(cDoc.exists && cDoc.data().status === 'open' && prepLocked){ gianh = { khoa: true }; return; }
        const cu = repDoc.data().xuLy;
        gianh = { conLai: cu && cu.conLai };
        if(!cu) t.update(rep.ref, { xuLy: { kieu:'duyet', at: nowISO } });
      });
      if(!gianh) continue;
      if(gianh.khoa){ khoa++; continue; }
      daDoi++;
      // Tem ĐANG MỞ: gỡ khỏi RT (nguồn thật của phần đang mở) TRƯỚC khi đổi trạng thái. Gỡ lỗi thì
      // để phiếu nguyên 'pending_review' — duyệt lại sẽ thử tiếp. Làm ngược lại (duyệt trước, gỡ
      // sau) thì gỡ lỗi là tem đã 'lost' nhưng vẫn nằm trong RT, tồn tính lại vẫn cộng nó.
      let liveUB = null;
      const pre = await cRef.get();
      if(pre.exists && pre.data().status === 'open'){
        try{
          const live = (await _ueActiveUnitsRef(itemId).child(r.containerId).once('value')).val();
          if(live){ liveUB = Number(live.unitBase)||0; await rep.ref.update({ 'xuLy.conLai': liveUB }); }
          else if(gianh.conLai !== undefined && gianh.conLai !== null) liveUB = Number(gianh.conLai)||0;   // lượt trước đã gỡ
          let ok = false;
          for(let i=0;i<3 && !ok;i++){
            try{ await _ueActiveUnitsRef(itemId).child(r.containerId).remove(); ok = true; }
            catch(e){ if(i<2) await new Promise(res=>setTimeout(res,400)); else throw e; }
          }
        }catch(err){ console.warn('[báo mất] gỡ RT lỗi — để phiếu chờ, duyệt lại sau', r.containerId, err); loi++; continue; }
      }
      await C.fstore.runTransaction(async t=>{
        lostQty = 0; meta = null;
        const cDoc = await t.get(cRef);
        const repDoc = await t.get(rep.ref);
        if(!repDoc.exists || repDoc.data().status !== 'pending_review') return;
        if(!cDoc.exists || !['sealed','open'].includes(cDoc.data().status)){
          t.update(rep.ref, {status:'rejected', reviewedAt:nowISO, reviewNote:'Mã không còn ở trạng thái chưa mở/đang mở'});
          return;
        }
        const c = cDoc.data();
        // Tem vừa được mở giữa chừng: chưa gỡ khỏi RT thì chưa được đánh «mất» — duyệt lại.
        if(c.status === 'open' && !(pre.exists && pre.data().status === 'open')) throw new Error('Mã ' + (c.code||'') + ' vừa được mở ở quầy — bấm Duyệt lại');
        meta = { status: c.status, code: c.code||'', itemName: c.itemName||'', unit: c.unit||'' };
        lostQty = c.status === 'sealed' ? (Number(c.baseQty)||0) : (Number(c.unitBase)||0);
        t.update(cRef, {status:'lost', lostFromStatus:c.status, lostAt:nowISO, lostBy:'management',
          lostReportId: rep.id, lostCountId: countId||''});
        t.update(rep.ref, {status:'approved', reviewedAt:nowISO, approvedVia:'stock_count', countId: countId||''});
      });
      if(!meta) continue;
      duyet++;
      if(meta.status === 'open' && liveUB !== null) lostQty = liveUB;
      await C.fstore.collection('stock_transactions_gieogieo').doc('lost_'+rep.id).set(_st({
        itemId, type:'WASTE', qty:-lostQty, reason:'lost_item', containerId:r.containerId,
        note:`Mất mã ${meta.code} (không tìm thấy khi kiểm kê)`, staff: r.reportedBy||'',
        referenceId: rep.id, createdAt: nowISO, businessDate: C.af.dkey(new Date(C.now())), status:'posted', source:'management'
      })).catch(err=>console.warn('[báo mất] ghi sổ lỗi', err));
      await logStockAnomaly('lost_'+rep.id, {itemId, itemName: meta.itemName, unit: meta.unit, qty: -lostQty,
        kind:'lost', txType:'WASTE', note:`Mất mã ${meta.code} — không tìm thấy khi kiểm kê`, referenceId: rep.id, staff: r.reportedBy||''});
    }
    }catch(err){ if(err && typeof err === 'object') err.daDoi = daDoi; throw err; }
    await recomputeTemStock(itemId).catch(err=>{ throw Object.assign(err, { daDoi }); });
    if(khoa) throw Object.assign(new Error(khoa + ' mã đang mở thuộc NL đang chờ cân của mẻ chế biến — chốt mẻ trên POS rồi duyệt lại'), { daDoi });
    if(loi) throw Object.assign(new Error(loi + ' mã đang mở chưa gỡ được khỏi realtime — duyệt lại để thử tiếp'), { daDoi });
    return { duyet, daDoi };
  }

  async function ctnAdjustCore(c, qty, expected, opId, note){
    const parent = _ueActiveUnitsRef(c.itemId);
    // Đọc node cha từ máy chủ trước: transaction RTDB có thể được gọi lần đầu với cache rỗng.
    const map = (await parent.once('value')).val() || {};
    let before = null, abort = '';
    const res = await parent.transaction(cur => {
      before = null; abort = '';
      const src = cur == null ? map : cur;
      if(src.__prepLock){ abort = 'lock'; return; }
      const u = src[c.id];
      if(!u){ abort = 'missing'; return; }
      if(u.lastMgrAdjustOp === opId){ before = Number(u.lastMgrAdjustBefore) || 0; return src; }  // lượt trước đã ghi RTDB
      if(Math.abs((Number(u.unitBase) || 0) - expected) > 0.015){ abort = 'amount'; return; }
      before = Number(u.unitBase) || 0;
      return { ...src, [c.id]: { ...u, unitBase: qty, lastMgrAdjustOp: opId, lastMgrAdjustBefore: before } };
    });
    if(!res.committed){
      if(abort === 'lock') throw new Error('Nguyên liệu vừa bị khóa cho một mẻ chế biến. Chốt số cân bên POS rồi sửa lại.');
      if(abort === 'missing') throw new Error('Mã này vừa được báo hết hoặc không còn mở. Chưa sửa gì.');
      if(abort === 'amount') throw new Error('Tồn của mã vừa đổi (có bill mới trừ kho). Chưa sửa gì. Bấm Quay lại rồi mở Sửa tồn lại để xem số mới.');
      throw new Error('Chưa ghi được tồn mới. Bấm Lưu lại.');
    }
    const delta = Math.round((qty - before)*100)/100;
    const nowISO = new Date(C.now()).toISOString();
    C.af.memoDropItems();
    const itemRef = C.fstore.collection('inventory_items_gieogieo').doc(c.itemId);
    const txRef = C.fstore.collection('stock_transactions_gieogieo').doc(opId);
    const ctnRef = C.fstore.collection(CTN_COLL).doc(c.id);
    try{
      await C.fstore.runTransaction(async t => {
        const done = await t.get(txRef);
        if(done.exists) return;
        const it = await t.get(itemRef);
        if(!it.exists) throw new Error('Nguyên liệu không tồn tại (có thể vừa bị xoá)');
        const next = Math.round(((Number(it.data().currentStock) || 0) + delta)*100)/100;
        t.update(itemRef, { currentStock: next, updatedAt: nowISO });
        t.set(txRef, _st({
          itemId: c.itemId, type: 'ADJUSTMENT', qty: delta, resultingStock: next,
          note: `Sửa tồn mã ${c.code||''}: ${C.af.fmtNum(before,2)} → ${C.af.fmtNum(qty,2)} ${c.unit||''}` + (note ? ' · ' + note : ''),
          staff: 'Quản lý', createdAt: nowISO, businessDate: C.af.dkey(new Date(C.now())),
          status: 'posted', source: 'management', referenceId: c.id
        }));
        t.update(ctnRef, { unitBase: qty,
          managerAdjusts: C.FieldValue.arrayUnion({ at: nowISO, before, after: qty, note: note || '', op: opId }) });
      });
    }catch(err){
      // RTDB đã giữ số mới; lượt Lưu lại dùng cùng opId nên không trừ hai lần.
      throw new Error('Đã ghi tồn mới cho mã nhưng chưa ghi được sổ kho: ' + (err.message || err) + '. Bấm Lưu lại để hoàn tất.');
    }
    await recomputeTemStock(c.itemId).catch(err => console.warn('[Tem] chốt tồn theo mã lỗi', err));
    return { before, delta };
  }

  // [E4.3] Báo huỷ MỘT tem — chép khối ghi của _submitKhoTxImpl (posgieo.html). Claim trạng thái
  // discard_pending (transaction; retry giữ nguyên lý do/người/vị trí của lần đầu), chốt số dư
  // (tem đang mở: mốc RT discardBase), ghi WASTE txId cố định, đóng tem, gỡ mốc RT, chốt tồn.
  // o = { reason, note, atSource, staffEmp }. Trả { c, qty }.
  async function lifecycleRequestDiscard(scanned, o) {
    const reason = o.reason, staffEmp = o.staffEmp;
    const ref=C.fstore.collection(STOCK_CONTAINERS_COLL).doc(scanned.id);
    await prepReconAssertFree(scanned.itemId);
    // Claim trạng thái nguyên tử. Retry giữ nguyên lý do, người và vị trí của lần đầu.
    const c=await C.fstore.runTransaction(async t=>{
      const snap=await t.get(ref);
      if(!snap.exists||snap.data().code!==scanned.code)throw new Error('Mã tem đã đổi — quét lại');
      const old=snap.data();
      if(old.status==='finished')throw new Error(old.finishReason==='discarded'?'Mã đã báo hủy, không tính hai lần':'Mã đã báo hết');
      if(old.status==='discard_pending'){
        if(!old.discardPending?.reason)throw C.af.posMgrError('Báo hủy đang dở thiếu dữ liệu');
        return old;
      }
      if(old.status!=='sealed'&&old.status!=='open')throw new Error('Mã đã đổi trạng thái — quét lại');
      const item=await t.get(C.fstore.collection('inventory_items_gieogieo').doc(old.itemId));
      if(!item.exists||item.data().stockManaged===false)throw new Error('Nguyên liệu này không quản lý tồn bằng mã');
      const pending={originalStatus:old.status,at:new Date(C.now()).toISOString(),
        businessDate:C.businessDate(),reason,
        note:o.note||'',
        staff:staffEmp.fullName,staffEmployeeId:staffEmp.id,
        atSource:!!o.atSource};
      t.update(ref,{status:'discard_pending',discardPending:pending});
      return {...old,status:'discard_pending',discardPending:pending};
    });
    const pending=c.discardPending;
    let qty;
    if(pending.originalStatus==='open'){
      // Mốc RT ghi discardBase để mất ACK rồi quét lại vẫn dùng đúng lượng cũ.
      // Allocator bỏ qua mốc này nên không bán tiếp hoặc dồn nợ vào tem đã hủy.
      const rtRef=_ueActiveUnitsRef(c.itemId).child(scanned.id);
      const result=await _ueRetryAsync(()=>rtRef.transaction(cur=>{
        if(!cur)return;
        if(cur.discardPending)return cur;
        const live=Number(cur.unitBase);
        if(!Number.isFinite(live)||live<=0)return;
        return {...cur,unitBase:0,discardPending:true,discardBase:live};
      }));
      const live=result.snapshot?.val();
      if(!result.committed||!live?.discardPending||!(Number(live.discardBase)>0))
        throw C.af.posMgrError('Mã đang mở không còn số dương trong RT — chưa ghi hao hụt');
      qty=Number(live.discardBase);
    }else if(pending.originalStatus==='sealed')qty=Number(c.baseQty);
    else throw new Error('Trạng thái mã trước khi hủy không hợp lệ');
    if(!(qty>0))throw new Error('Mã không có lượng còn lại để hủy');
    await ref.update({'discardPending.wasteBase':qty});
    const note=`Hủy ${c.code||''} — ${fmtPrepQty(qty)} ${c.unit||''} · Lý do: ${pending.reason}`+
      (pending.note?' · '+pending.note:'');
    await applyStockTransactionPOS({
      itemId:c.itemId,type:'WASTE',qty:-qty,note,
      staff:pending.staff,staffEmployeeId:pending.staffEmployeeId,
      locationId:pending.atSource?'__SOURCE__':undefined,
      referenceId:scanned.id,deriveFromUnits:true,txId:'waste_unit_'+scanned.id,
      businessDate:pending.businessDate,
      meta:{wasteKind:'ingredient_unit',containerId:scanned.id,containerCode:c.code,
        discardReason:pending.reason,discardNote:pending.note||''}
    });
    await C.fstore.runTransaction(async t=>{
      const snap=await t.get(ref);
      if(!snap.exists||snap.data().status!=='discard_pending')
        throw C.af.posMgrError('Trạng thái mã đã đổi khi chốt hủy');
      t.update(ref,{status:'finished',finishedAt:pending.at,finishedBy:pending.staff,
        finishedByEmployeeId:pending.staffEmployeeId,finishReason:'discarded',
        finishScanned:true,discardReason:pending.reason,discardNote:pending.note||'',
        unitBase:qty,wasteBase:qty,wasteBasis:'scanned_discard',
        needsReview:false,needsReviewReasons:[],
        discardPending:C.FieldValue.delete()});
    });
    if(pending.originalStatus==='open')
      await _ueActiveUnitsRef(c.itemId).child(scanned.id).remove()
        .catch(err=>console.warn('Đã chốt hủy, dọn mốc RT lỗi (mốc không cộng tồn)',err));
    await _ueRecomputeCurrentStock(c.itemId,STOCK_CONTAINERS_COLL)
      .catch(err=>console.warn('Đã chốt hủy, đồng bộ tồn lỗi',err));
    return { c, qty };
  }

  // [E4.2 — lifecycle.open] Mở một tem còn seal — chép khối ghi của submitOpenContainer (posgieo.html).
  // [RACE FIX] Gộp đọc+kiểm tra+ghi vào 1 transaction Firestore: chỉ đúng 1 máy "thắng" claim
  // sealed→open; máy còn lại thấy status không còn 'sealed' và dừng sạch. Sau đó đăng ký RT +
  // hấp thụ nợ FIFO (unitEngineOnOpen) và chốt tồn theo mã.
  // o = { nowISO, staffEmp, isOverride, overrideReason, canPrintOpenLabel }. Trả 'ok' | 'not_found' | 'taken'.
  async function lifecycleOpenSealed(id, c, o) {
    const ref = C.fstore.collection(STOCK_CONTAINERS_COLL).doc(id);
    const nowISO = o.nowISO || new Date(C.now()).toISOString(), staffEmp = o.staffEmp;
    let claimed = true, moi = null;
    try {
      await C.fstore.runTransaction(async t => {
        const freshDoc = await t.get(ref);
        if (!freshDoc.exists) throw new Error('NOT_FOUND');
        if (freshDoc.data().status !== 'sealed') { claimed = false; return; }
        moi = freshDoc.data();
        t.update(ref, {
          status: 'open', openedAt: nowISO, openedBy: staffEmp.fullName,
          openedByEmployeeId: staffEmp.id,
          expiresAt: C.af.computeOpenExpiry(freshDoc.data().openShelfLifeHours, nowISO),
          // [MỚI] Vết audit khi mở bao thứ 2 bất chấp cảnh báo — để Quản lý xem lại biết đích
          // xác vì sao, không phải suy đoán.
          ...(o.isOverride ? { openedWithOtherOpen: true, openOverrideReason: o.overrideReason } : {}),
          ...(o.canPrintOpenLabel ? { openLabelNeeded: true, openLabelPrinted: false } : {})
        });
      });
    } catch (err) {
      if (err.message === 'NOT_FOUND') return 'not_found';
      throw err;
    }
    if (!claimed) return 'taken';
    await unitEngineOnOpen(id, Object.assign({}, c, moi, { han: _hanCua({ expiresAt: C.af.computeOpenExpiry(moi.openShelfLifeHours, nowISO) }, false) })).catch(err => console.warn('[UnitEngine] onOpen lỗi (không chặn mở tem)', err));
    // [TEM = SỰ THẬT] Chốt tồn theo mã ngay khi mở (hấp thụ nợ FIFO cũng đổi số ở đây).
    await _ueRecomputeCurrentStock(c.itemId, STOCK_CONTAINERS_COLL).catch(() => {});
    return 'ok';
  }

  // ── [E4.6] Đối chiếu NL khi nấu mẻ — các khối ghi chép từ posgieo.html (prepReconRegisterNew,
  //    prepReconOpenNext, prepReconRefreshStale, prepReconPostSave). Giao diện ở lại app.
  // Thêm một mã (vừa ghi mốc) vào NL đang đối chiếu của mẻ.
  async function prepReconAddUnit(batchId, itemId, unit) {
    const ref=C.fstore.collection('prep_batches_gieogieo').doc(batchId);
    await C.fstore.runTransaction(async t=>{
      const d=await t.get(ref),r=d.data().reconcileInputs[itemId];
      if(r.status!=='pending')throw new Error('NL đã được chốt trên máy khác');
      if(r.units.some(x=>x.id===unit.id))return;
      t.update(ref,{['reconcileInputs.'+itemId+'.units']:[...r.units,unit]});
    });
  }
  // Ghi mốc "mã cũ đã hết (còn 0)" khi chuyển sang mã tiếp theo trong mẻ.
  async function prepReconMarkExhausted(batchId, itemId, unitId, entry) {
    const batchRef=C.fstore.collection('prep_batches_gieogieo').doc(batchId);
    await C.fstore.runTransaction(async t=>{
      const fresh=await t.get(batchRef),r=fresh.data()&&fresh.data().reconcileInputs&&fresh.data().reconcileInputs[itemId];
      if(!r||r.status!=='pending'||!r.units.some(u=>u.id===unitId))
        throw prepFlowError('Mẻ đã đổi trạng thái — tải lại trước khi mở mã','reload');
      t.update(batchRef,{['reconcileInputs.'+itemId+'.transitionCounts']:{...(r.transitionCounts||{}),
        [unitId]:entry}});
    });
  }
  // Nạp lại mốc tồn / huỷ lượt chốt dở chưa ghi tồn. Trả true nếu đã nạp lại (rebased).
  async function prepReconRebase(batchId, itemId) {
    let rebased=false;
    const live=await prepReconReadUnits(itemId);
    const byId=new Map(live.map(u=>[u.id,u]));
    const ref=C.fstore.collection('prep_batches_gieogieo').doc(batchId);
    const varianceRef=C.fstore.collection('stock_transactions_gieogieo').doc('prep_variance_'+batchId+'_'+itemId);
    const usageRef=C.fstore.collection('stock_transactions_gieogieo').doc('prep_after_'+batchId+'_'+itemId);
    await C.fstore.runTransaction(async t=>{
      rebased=false;
      const [d,varianceDoc,usageDoc]=await Promise.all([t.get(ref),t.get(varianceRef),t.get(usageRef)]);
      const b=d.data(),r=b&&b.reconcileInputs&&b.reconcileInputs[itemId];
      if(!r||b.status!=='cooking'||!['pending','processing'].includes(r.status))
        throw prepFlowError('Mẻ đã đổi trạng thái — tải lại mẻ đang nấu','reload');
      const finished=new Set();
      for(const u of r.units.filter(x=>x.id!=='__aggregate'&&!byId.has(x.id))){
        const old=await t.get(C.fstore.collection(STOCK_CONTAINERS_COLL).doc(u.id));
        if(old.exists&&old.data().status==='finished'&&old.data().prepReconPendingBatchId===batchId)
          finished.add(u.id);
      }
      if(varianceDoc.exists||usageDoc.exists)
        throw prepFlowError('Một phần đối chiếu đã ghi sổ. Không nạp mốc tự động để tránh trừ hai lần; báo Quản lý kiểm tra mẻ này.','manager');
      if(live.some(u=>!r.units.some(x=>x.id===u.id)))
        throw new Error('Có mã mới đang mở — ghi mốc trước của mã mới rồi mới cân lại');
      if(r.units.some(u=>!byId.has(u.id)&&!finished.has(u.id)))
        throw prepFlowError('Có mã cũ không còn mở — kiểm tra tem và báo Quản lý trước khi sửa mốc','manager');
      if(r.units.some(u=>byId.has(u.id)&&byId.get(u.id).lastPrepReconOp==='prep_after_'+batchId+'_'+itemId+'_'+u.id))
        throw prepFlowError('Một mã đã được chốt trên RT. Không nạp mốc tự động để tránh trừ hai lần; báo Quản lý kiểm tra.','manager');
      if(r.status==='processing' && (r.submitted||[]).some(u=>u.id!=='__aggregate'&&byId.has(u.id)
          && Math.abs(byId.get(u.id).unitBase-u.after)<=0.015
          && Math.abs(u.baseline-u.after)>0.015))
        throw prepFlowError('Tồn hiện trùng số đã cân của lượt chốt dở. Có thể RT đã lưu trước khi lỗi; báo Quản lý kiểm tra, không cân lại để tránh trừ hai lần.','manager');
      const changes=r.units.filter(u=>byId.has(u.id)&&Math.abs(byId.get(u.id).unitBase-(u.bookBaseline??u.baseline))>0.015)
        .map(u=>({id:u.id,code:u.code,before:u.baseline,now:byId.get(u.id).unitBase}));
      if(!changes.length&&r.status!=='processing')return;
      const next={...r,status:'pending',rebaseHistory:[...(r.rebaseHistory||[]),{
        at:new Date(C.now()).toISOString(),reason:changes.length?'Tồn mã đổi trong lúc cân':'Hủy lượt chốt dở chưa ghi tồn',
        changes,discardedSubmitted:(r.submitted||[]).map(u=>({id:u.id,code:u.code,baseline:u.baseline,after:u.after}))
      }],units:r.units.map(u=>{
        const current=byId.get(u.id);if(!current)return u;
        const changed=Math.abs(current.unitBase-(u.bookBaseline??u.baseline))>0.015;
        return {...u,baseline:current.unitBase,bookBaseline:current.unitBase,heldAtBook:current.held||0,
          startCheckpoint:current.lastPrepCheckpoint||u.startCheckpoint||null,
          preVerified:changed?false:!!u.preVerified};
      })};
      delete next.submitted;delete next.weighedBy;delete next.weighedById;
      t.update(ref,{['reconcileInputs.'+itemId]:next});
      rebased=true;
    });
    return rebased;
  }
  // Đánh dấu NL của mẻ "đang chốt" + lưu số đã cân (một transaction; máy khác đã chốt → dừng).
  async function prepReconMarkProcessing(batchId, itemId, f) {
    const ref=C.fstore.collection('prep_batches_gieogieo').doc(batchId);
    await C.fstore.runTransaction(async t=>{
      const d=await t.get(ref),r=d.data().reconcileInputs[itemId];
      if(r.status!=='pending')throw prepFlowError('NL đã bắt đầu chốt trên máy khác — mở lại mẻ để tiếp tục','reload');
      t.update(ref,{['reconcileInputs.'+itemId+'.status']:'processing',
        ['reconcileInputs.'+itemId+'.submitted']:f.submitted,
        ['reconcileInputs.'+itemId+'.note']:f.note,
        ['reconcileInputs.'+itemId+'.varianceKind']:f.varianceKind,
        ['reconcileInputs.'+itemId+'.weighedBy']:f.weighedBy,
        ['reconcileInputs.'+itemId+'.weighedById']:f.weighedById});
    });
  }
  // Chốt đối chiếu một NL của mẻ: ghi số từng mã (opId cố định — đứt mạng sau RT, mở lại chốt tiếp
  // không trừ lần hai), sổ hao hụt/tiêu hao (txId cố định), vết mẻ, đóng tem đã báo hết, nhả khoá.
  // s = { b, row, submitted } (đã đọc lại sau khi đánh dấu processing). Trả { actual }.
  async function prepReconCommit(batchId, itemId, s) {
    const {b,row,submitted}=s;
    const ref=C.fstore.collection('prep_batches_gieogieo').doc(batchId);
    // Mỗi mã có opId cố định. Đứt mạng sau RT, mở lại chốt tiếp không trừ lần hai.
    for(const u of submitted) if(u.id!=='__aggregate'&&!u.finished)
      await prepReconSetUnit(itemId,u.id,u.after,'prep_after_'+batchId+'_'+itemId+'_'+u.id,u.bookBaseline??u.baseline,u.toCheckpoint,u.heldAtMeasure);
    const {observed,variance,actual,allocations,varianceAllocations,lotBreakdown,shortfall,surplusLots}=
      C.af.prepReconClassifyUsage(submitted,row.expected,row.varianceKind);
    const responsibility={employeeId:row.weighedById||b.staffEmployeeId||'',
      employeeName:row.weighedBy||b.staff||'',role:'người cân chốt và giải trình',
      batchOperatorId:b.staffEmployeeId||'',batchOperatorName:b.staff||'',
      reason:row.note||'',classification:row.varianceKind||'',status:'assigned'};
    const codeIntervals=lotBreakdown.map(u=>({...u,
      toCheckpoint:submitted.find(x=>x.id===u.containerId)?.toCheckpoint||null,
      responsibility}));
    if(variance>0.005) await applyStockTransactionPOS({itemId,
      type:row.varianceKind==='waste'?'WASTE':'ADJUSTMENT',qty:-variance,
      note:(row.varianceKind==='waste'?'Hao hụt lúc nấu ':row.varianceKind==='prior_variance'?'Lệch tồn từ mốc trước ':'Chênh lệch cần giải trình ')+(b.prepName||'')+' · '+(row.note||''),
      staff:row.weighedBy||b.staff,staffEmployeeId:row.weighedById||b.staffEmployeeId,referenceId:batchId,
      txId:'prep_variance_'+batchId+'_'+itemId,deriveFromUnits:submitted[0].id!=='__aggregate',
      meta:{prepReconVariance:true,needsReview:row.varianceKind==='uncertain'||row.varianceKind==='prior_variance',
        observedDecrease:observed,expectedQty:row.expected,
        varianceKind:row.varianceKind||'uncertain',varianceAllocations,codeIntervals,responsibility}});
    // [Cân ra NHIỀU HƠN sổ] Sổ của lần cân trước nhập thiếu (VD lần trước cân sai, trừ oan 165 g): tồn thật = số cân;
    // mẻ dùng tính theo định mức; phần dư ghi điều chỉnh TĂNG "sổ ghi thiếu" — gắn người cân mốc trước (đã ghi chi phí
    // dùng-thêm/hao hụt ở lượt đó, VẪN chịu trách nhiệm), đánh dấu lượt trước là nhập sai và báo Quản lý.
    let bookUnderstated=null;
    if(surplusLots&&surplusLots.length){
      const sumBase=submitted.reduce((n,u)=>n+(Number(u.baseline)||0),0),sumAfter=submitted.reduce((n,u)=>n+(Number(u.after)||0),0);
      const gap=round2(sumAfter-(sumBase-actual));
      const prev=surplusLots.map(l=>{const u=submitted.find(x=>x.id===l.containerId)||{},cp=u.startCheckpoint||{};
        return {unitId:l.containerId,code:l.code,qty:l.qty,stage:cp.stage||'',employeeId:cp.employeeId||'',employeeName:cp.employeeName||'',
          batchId:cp.batchId||'',at:cp.at||''};});
      bookUnderstated={qty:gap,surplusLots,previousWeighers:prev};
      if(gap>0.005) await applyStockTransactionPOS({itemId,type:'ADJUSTMENT',qty:gap,
        note:'Sổ ghi thấp hơn thực tế khi cân mẻ '+(b.prepName||'')+' · '+(row.note||''),
        staff:row.weighedBy||b.staff,staffEmployeeId:row.weighedById||b.staffEmployeeId,referenceId:batchId,
        txId:'prep_surplus_'+batchId+'_'+itemId,deriveFromUnits:submitted[0].id!=='__aggregate',
        meta:{prepReconSurplus:true,needsReview:true,varianceKind:'book_understated',expectedQty:row.expected,
          surplusLots,previousWeighers:prev,responsibility}});
      // Lượt cân trước (cùng mã) = bản ghi dùng-thêm của người đó: đánh dấu "đã xác minh nhập sai".
      for(const p of prev.filter(x=>x.stage==='after'&&x.batchId&&x.batchId!==batchId))
        await ledgerAnnotate('prep_after_'+p.batchId+'_'+itemId,{entryErrorConfirmed:true,entryErrorQty:p.qty,
          entryErrorFoundInBatch:batchId,entryErrorCorrectedBy:responsibility.employeeName||'',
          entryErrorCorrectedById:responsibility.employeeId||'',entryErrorAt:new Date(C.now()).toISOString()})
          .catch(err=>console.warn('[NL-RECON] chưa đánh dấu nhập sai ở lượt trước',p.batchId,err));
      await C.fstore.collection('alerts_gieogieo').doc('prep_entry_error_'+batchId+'_'+itemId).set(_st({
        type:'prep_entry_error',severity:'danger',status:'new',businessDate:C.businessDate(),createdAt:new Date(C.now()).toISOString(),
        title:'Sổ '+(((C.getItems()||[]).find(x=>x.id===itemId)||{}).name||itemId)+' ghi thấp hơn thực tế '+fmtPrepQty(gap)+' — lần cân trước nhập sai',
        itemId,batchId,gap,previousWeighers:prev,correctedBy:responsibility.employeeName||'',
        note:'Mẻ '+(b.prepName||'')+': '+(responsibility.employeeName||'')+' cân ra nhiều hơn sổ. Người cân mốc trước: '+
          (prev.map(x=>x.employeeName||'chưa rõ').join(', '))+' — phần chênh vẫn tính trách nhiệm người nhập sai; đã ghi điều chỉnh tăng và đánh dấu lượt trước.'
      })).catch(err=>console.warn('[NL-RECON] chưa ghi cảnh báo nhập sai',err));
    }
    if(actual>0.005) await applyStockTransactionPOS({itemId,type:'CONSUMPTION',qty:-actual,
      note:'Nấu '+(b.prepName||'')+' · lượng cân thực tế'+(row.note?' · '+row.note:''),
      staff:row.weighedBy||b.staff,staffEmployeeId:row.weighedById||b.staffEmployeeId,referenceId:batchId,
      txId:'prep_after_'+batchId+'_'+itemId,deriveFromUnits:submitted[0].id!=='__aggregate',
      meta:{prepRecon:true,weighings:submitted,fifoAllocations:allocations,expectedQty:row.expected,
        uncertainVariance:variance,varianceKind:row.varianceKind||'',
        needsReview:row.varianceKind==='uncertain'||C.af.prepReconExtraNeedsReview(row.varianceKind,observed,row.expected),
        codeIntervals,shortfall,responsibility}});
    // Các bill đã BÁN trong lúc NL này khoá cho mẻ — đã được tách khỏi lượng mẻ dùng (mốc lấy lúc cân); ghi lại
    // để truy xuất và đánh dấu đã tất toán.
    const windowSales=await prepReconWindowSales(batchId,itemId).catch(()=>[]);
    const trace={itemName:((C.getItems()||[]).find(x=>x.id===itemId)||{}).name||'',qty:actual,
      ...(bookUnderstated?{bookUnderstated}:{}),
      windowSales:windowSales.map(x=>({orderId:x.orderId,qty:x.qty,at:x.at})),
      windowSoldQty:round2(windowSales.reduce((n,x)=>n+x.qty,0)),
      allocations,untracked:!allocations.length,reconciled:true,expectedQty:row.expected,
      uncertainVariance:variance,varianceAllocations,varianceKind:row.varianceKind||'',
      codeIntervals,shortfall,responsibility};
    await ref.update({['reconcileInputs.'+itemId+'.status']:'done',
      ['reconcileInputs.'+itemId+'.actualQty']:actual,
      ['reconcileInputs.'+itemId+'.uncertainVariance']:variance,
      ['reconcileInputs.'+itemId+'.codeIntervals']:codeIntervals,
      ['reconcileInputs.'+itemId+'.responsibility']:responsibility,
      ['reconcileInputs.'+itemId+'.finishedAt']:new Date(C.now()).toISOString(),
      ['inputTrace.'+itemId]:trace});
    for(const u of submitted.filter(x=>x.finished))
      await C.fstore.collection(STOCK_CONTAINERS_COLL).doc(u.id)
        .update({unitBase:0,wasteBase:0,wasteBasis:'prep_reconciled',lastPrepCheckpoint:u.toCheckpoint,
          prepReconReconciledBatchId:batchId,prepReconReconciledAt:new Date(C.now()).toISOString()})
        .catch(err=>console.warn('[NL-RECON] chưa đồng bộ được tem đã báo hết',u.id,err));
    for(const x of windowSales.filter(y=>!y.settled))
      await C.fstore.collection('stock_transactions_gieogieo').doc(x.txId)
        .update({prepWindowSettled:true,prepWindowSettledAt:new Date(C.now()).toISOString()})
        .catch(err=>console.warn('[NL-RECON] chưa đánh dấu tất toán dòng bán',x.txId,err));
    await prepReconRelease(batchId,[itemId]);
    return { actual };
  }

  // [v18 — Phương án A, chủ dự án chốt 01/10/2026] TỰ CHỐT NL của mẻ khi bước đối chiếu bị KẸT (POS báo lỗi loại
  // "Quản lý": mã mất khỏi danh sách đang mở, lượt chốt ghi dở rồi tồn đổi...). Trước đây mẻ kẹt vĩnh viễn: không hoàn
  // thành/huỷ được, NL khoá (chặn mẻ mới dùng NL đó, chặn cân cuối ca, Quản lý cũng không sửa được tồn) mà không có nút gỡ.
  // Nhân viên cân/đếm lại MỌI mã đang mở của NL:
  //   · tồn mã = số cân (tem = sự thật) — trừ phần BÁN sau lúc cân (saleHeld), như prepReconSetUnit;
  //   · mẻ dùng = Σ(mốc lúc cân − số cân) + phần còn lại của mã đã báo hết trong mẻ → dòng tiêu hao của mẻ (tối đa
  //     định mức, id prep_after_ như chốt thường để Huỷ mẻ sửa được); phần chênh → dòng chênh lệch "chưa quy" (không
  //     đổ cho người bấm chốt) + Sổ lệch; mã không còn mở (không cân được) → Sổ lệch;
  //   · đã có dòng sổ từ lượt chốt dở (prep_after_/prep_variance_/prep_surplus_ không phải của lượt này) → KHÔNG ghi
  //     thêm dòng sổ (tránh tính trùng), toàn bộ phần giảm ghi Sổ lệch cho Quản lý xem;
  //   · đóng NL của mẻ (done, forced) và mở khoá NL. Idempotent: RT theo op trên node, sổ id cố định, Sổ lệch id cố định.
  // o = { staffEmp, units: [{unitId, qty, lines, heldAt, manual}], reason }.
  // Trả { already } hoặc { used, excess, observed, vanished, priorLines }.
  async function prepReconForceSettle(batchId, itemId, o) {
    const st = o.staffEmp || {};
    if (!st.id) throw new Error('Thiếu người chốt');
    const ref = C.fstore.collection('prep_batches_gieogieo').doc(batchId);
    const bd = await ref.get();
    if (!bd.exists) throw new Error('Không thấy mẻ');
    const b = bd.data(), row = (b.reconcileInputs || {})[itemId];
    if (!row) throw new Error('Mẻ không có nguyên liệu này');
    if (row.status === 'done') return { already: true };
    if (b.status !== 'cooking') throw new Error('Mẻ không còn ở trạng thái đang nấu');
    if ((row.units || [])[0] && row.units[0].id === '__aggregate') throw new Error('Nguyên liệu không tem — dùng nút chốt thường');
    // Khoá NL phải của mẻ này (hoặc đã nhả) — không ghi đè tồn khi mẻ khác đang cân NL này.
    const [lkRt, lkFs] = await Promise.all([_ueActiveUnitsRef(itemId).child('__prepLock').once('value'),
      C.fstore.collection(PREP_RECON_LOCK_COLL).doc(itemId).get()]);
    if ((lkRt.val() && lkRt.val().batchId !== batchId) || (lkFs.exists && lkFs.data().batchId !== batchId))
      throw new Error('Nguyên liệu đang chờ cân của mẻ khác — chốt mẻ đó trước');
    const op = 'prep_force_' + batchId + '_' + itemId;
    const nowISO = new Date(C.now()).toISOString();
    const given = new Map((o.units || []).map(x => [x.unitId, x]));
    const parent = _ueActiveUnitsRef(itemId);
    const map0 = (await parent.once('value')).val() || {};
    const liveIds = Object.keys(map0).filter(k => k !== '__prepLock' && map0[k] && typeof map0[k] === 'object'
      && !map0[k].finishedDebt && !map0[k].discardPending);
    const chuaCan = liveIds.filter(id => !given.has(id) && map0[id].lastPrepForceOp !== op);
    if (chuaCan.length) {
      const e = new Error('Còn mã đang mở chưa cân/đếm: ' + chuaCan.map(id => map0[id].code || id).join(', '));
      e.code = 'PREP_FORCE_UNWEIGHED'; throw e;
    }
    const checkpoint = { stage: 'force', at: nowISO, batchId, employeeId: st.id, employeeName: st.fullName || '' };
    const measured = [];
    for (const id of liveIds) {
      const g = given.get(id) || {};
      let rec = null, abort = '';
      const res = await parent.child(id).transaction(cur => {
        rec = null; abort = '';
        const src = cur == null ? map0[id] : cur;   // lần gọi đầu có thể là null từ cache (như prepReconSetUnit)
        if (!src) { abort = 'missing'; return; }
        if (src.lastPrepForceOp === op) { rec = { before: Number(src.lastPrepForceBefore) || 0, after: Number(src.lastPrepForceAfter) || 0 }; return src; }
        const qty = round2(Number(g.qty));
        if (!Number.isFinite(qty) || qty < 0) { abort = 'qty'; return; }
        const drift = g.heldAt == null ? 0 : Math.max(0, round2((Number(src.saleHeld) || 0) - Number(g.heldAt)));
        const write = round2(qty - drift), before = Number(src.unitBase) || 0;
        rec = { before, after: write };   // before − write = mốc lúc cân − số cân (phần bán sau lúc cân triệt tiêu)
        return { ...src, unitBase: write, lastPrepForceOp: op, lastPrepForceBefore: before, lastPrepForceAfter: write, lastPrepCheckpoint: checkpoint };
      });
      if (!res.committed || !rec) {
        if (abort === 'missing') continue;   // vừa bị đóng ở luồng khác → tính như mã không còn mở
        throw new Error('Chưa ghi được số cân của mã ' + ((map0[id] || {}).code || id) + (abort === 'qty' ? ' (số cân không hợp lệ)' : '') + ' — thử lại');
      }
      const node = (res.snapshot && res.snapshot.val()) || {};
      await C.fstore.collection(STOCK_CONTAINERS_COLL).doc(id).update({ unitBase: Number(node.unitBase) || 0, lastPrepCheckpoint: node.lastPrepCheckpoint || checkpoint })
        .catch(err => console.warn('[Tự chốt] đồng bộ unitBase bản sao lỗi', id, err));
      measured.push({ id, code: (map0[id] || {}).code || id, baseline: rec.before, bookBaseline: rec.before, after: rec.after,
        finished: false, weighings: g.lines || [], manual: !!g.manual });
    }
    // Mã của mẻ không còn trong RT: đã báo hết TRONG mẻ (đóng với dấu mẻ) → phần còn lại lúc báo hết đã vào nồi, tính
    // vào mẻ như chốt thường; còn lại = mã đã mất/đóng ở luồng khác → không cân được, ghi Sổ lệch.
    const finished = [], vanished = [];
    for (const u of (row.units || [])) {
      if (u.id === '__aggregate' || measured.some(m => m.id === u.id)) continue;
      const d = await C.fstore.collection(STOCK_CONTAINERS_COLL).doc(u.id).get();
      const c = d.exists ? d.data() : null;
      if (c && c.status === 'finished' && c.prepReconPendingBatchId === batchId) {
        const fb = Number(c.prepReconFinishBookBase);
        finished.push({ id: u.id, code: u.code || c.code || u.id, baseline: Number.isFinite(fb) ? fb : (Number(u.bookBaseline ?? u.baseline) || 0),
          bookBaseline: Number.isFinite(fb) ? fb : (Number(u.bookBaseline ?? u.baseline) || 0), after: 0, finished: true });
      } else vanished.push({ id: u.id, code: u.code || u.id, book: Number(u.bookBaseline ?? u.baseline) || 0, status: c ? (c.status || '') : 'missing' });
    }
    const observed = round2(measured.reduce((n, u) => n + (u.baseline - u.after), 0) + finished.reduce((n, u) => n + u.baseline, 0));
    const expected = Number(row.expected) || 0;
    const txIds = ['prep_after_', 'prep_variance_', 'prep_surplus_'].map(k => k + batchId + '_' + itemId);
    const txDocs = await Promise.all(txIds.map(id => C.fstore.collection('stock_transactions_gieogieo').doc(id).get()));
    const priorLines = txDocs.some(d => d.exists && !(d.data() || {}).forcedSettle);
    const used = priorLines ? 0 : round2(Math.min(Math.max(observed, 0), expected));
    const excess = priorLines ? 0 : round2(observed - used);
    const it = (C.getItems() || []).find(x => x.id === itemId) || {};
    const unit = it.unit || row.unit || '';
    const ghiChu = 'Tự chốt khi đối chiếu bị kẹt' + (o.reason ? ' — ' + o.reason : '');
    // Phần chênh KHÔNG đổ cho người bấm chốt (họ chỉ gỡ kẹt) — "chưa quy", Quản lý gán người nếu cần.
    const chuaQuy = { employeeId: '', employeeName: 'Chưa quy — tự chốt khi đối chiếu kẹt', role: 'chưa quy',
      settledBy: st.fullName || '', settledById: st.id, batchOperatorId: b.staffEmployeeId || '', batchOperatorName: b.staff || '',
      reason: o.reason || '', classification: 'uncertain', status: 'unassigned' };
    if (used > 0.005) await applyStockTransactionPOS({ itemId, type: 'CONSUMPTION', qty: -used,
      note: 'Nấu ' + (b.prepName || '') + ' · ' + ghiChu, staff: st.fullName || '', staffEmployeeId: st.id, referenceId: batchId,
      txId: txIds[0], deriveFromUnits: true,
      meta: { prepRecon: true, forcedSettle: true, weighings: measured.concat(finished), expectedQty: expected, needsReview: true, responsibility: chuaQuy } });
    if (Math.abs(excess) > 0.005) await applyStockTransactionPOS({ itemId, type: 'ADJUSTMENT', qty: -excess,
      note: (excess > 0 ? 'Chênh lệch dùng vượt định mức ' : 'Chênh lệch cân ra nhiều hơn sổ ') + (b.prepName || '') + ' · ' + ghiChu,
      staff: st.fullName || '', referenceId: batchId, txId: txIds[1], deriveFromUnits: true,
      meta: { prepReconVariance: true, forcedSettle: true, needsReview: true, varianceKind: 'uncertain', observedDecrease: observed, expectedQty: expected, responsibility: chuaQuy } });
    if (priorLines || Math.abs(excess) > 0.005 || vanished.length) {
      const phan = [];
      if (priorLines) phan.push('đã có dòng sổ từ lượt chốt dở — mã giảm thêm ' + fmtPrepQty(observed) + ' ' + unit + ' lúc tự chốt (có thể trùng, cần kiểm tra)');
      else if (Math.abs(excess) > 0.005) phan.push((excess > 0 ? 'dùng vượt định mức ' : 'cân ra nhiều hơn sổ ') + fmtPrepQty(Math.abs(excess)) + ' ' + unit);
      if (vanished.length) phan.push('mã không còn mở, không cân được: ' + vanished.map(v => v.code + ' (sổ lúc đầu mẻ ' + fmtPrepQty(v.book) + ')').join(', '));
      await logStockAnomalyPOS(op, { itemId, itemName: it.name || '', unit, qty: round2(priorLines ? -observed : -excess), kind: 'prep_force_settle',
        txType: priorLines ? '' : 'ADJUSTMENT', note: 'Mẻ ' + (b.prepName || '') + ': ' + ghiChu + ' · ' + phan.join(' · '), referenceId: batchId, staff: st.fullName || '' });
    }
    for (const u of finished)
      await C.fstore.collection(STOCK_CONTAINERS_COLL).doc(u.id)
        .update({ unitBase: 0, wasteBase: 0, wasteBasis: 'prep_reconciled', lastPrepCheckpoint: checkpoint, prepReconReconciledBatchId: batchId, prepReconReconciledAt: nowISO })
        .catch(err => console.warn('[Tự chốt] chưa đồng bộ được tem đã báo hết', u.id, err));
    const windowSales = await prepReconWindowSales(batchId, itemId).catch(() => []);
    for (const x of windowSales.filter(y => !y.settled))
      await C.fstore.collection('stock_transactions_gieogieo').doc(x.txId).update({ prepWindowSettled: true, prepWindowSettledAt: nowISO })
        .catch(err => console.warn('[Tự chốt] chưa đánh dấu tất toán dòng bán', x.txId, err));
    const forced = { by: st.fullName || '', byId: st.id, at: nowISO, reason: o.reason || '', observed, used, excess, priorLines,
      vanished: vanished.map(v => ({ id: v.id, code: v.code, book: v.book, status: v.status })) };
    const trace = { itemName: it.name || '', qty: used, allocations: [], untracked: false, reconciled: true, forced: true, expectedQty: expected,
      uncertainVariance: Math.max(0, excess), responsibility: chuaQuy,
      windowSales: windowSales.map(x => ({ orderId: x.orderId, qty: x.qty, at: x.at })), windowSoldQty: round2(windowSales.reduce((n, x) => n + x.qty, 0)) };
    await C.fstore.runTransaction(async t => {
      const cur = await t.get(ref), r = ((cur.data() || {}).reconcileInputs || {})[itemId];
      if (!r || r.status === 'done') return;   // máy khác vừa chốt xong — không ghi đè
      t.update(ref, _noUndef({ ['reconcileInputs.' + itemId + '.status']: 'done',
        ['reconcileInputs.' + itemId + '.actualQty']: used,
        ['reconcileInputs.' + itemId + '.uncertainVariance']: Math.max(0, excess),
        ['reconcileInputs.' + itemId + '.submitted']: measured.concat(finished),
        ['reconcileInputs.' + itemId + '.responsibility']: chuaQuy,
        ['reconcileInputs.' + itemId + '.finishedAt']: nowISO,
        ['reconcileInputs.' + itemId + '.forced']: forced,
        ['inputTrace.' + itemId]: trace }));
    });
    await _ueRecomputeCurrentStock(itemId, STOCK_CONTAINERS_COLL).catch(() => {});
    await prepReconRelease(batchId, [itemId]);
    await C.fstore.collection('alerts_gieogieo').doc(op).set(_st({
      type: 'pos_auto_report', kind: 'prep_force_settle', severity: 'warning', status: 'new', businessDate: C.businessDate(), createdAt: nowISO,
      title: 'Mẻ ' + (b.prepName || '') + ': ' + (it.name || 'NL') + ' tự chốt khi đối chiếu bị kẹt',
      message: (st.fullName || '') + ' cân lại ' + measured.length + ' mã · mẻ dùng ' + fmtPrepQty(used) + ' ' + unit
        + (Math.abs(excess) > 0.005 ? ' · chênh ' + fmtPrepQty(excess) + ' ' + unit + ' (chưa quy)' : '')
        + (vanished.length ? ' · ' + vanished.length + ' mã không còn mở' : '') + (priorLines ? ' · có dòng sổ từ lượt chốt dở — xem Sổ lệch' : ''),
      itemName: it.name || '', prepName: b.prepName || '', ref: batchId
    }), { merge: true }).catch(err => console.warn('[Tự chốt] chưa ghi được cảnh báo', err));
    return { used, excess, observed, vanished: forced.vanished, priorLines };
  }

  // Các dòng BÁN đã ghi trong lúc NL khoá cho mẻ (sổ gắn prepWindowBatchId). Bill xoá (dòng hoàn) không tính.
  async function prepReconWindowSales(batchId, itemId) {
    const snap=await C.fstore.collection('stock_transactions_gieogieo')
      .where('prepWindowBatchId','==',batchId).where('itemId','==',itemId).get();
    const rows=snap.docs.map(d=>({id:d.id,...d.data()}));
    if(C.saleCore){   // [E3-BÁN] bill bán trong lúc khoá (mẻ có thể vắt qua nửa đêm → đọc hôm nay và hôm qua)
      const today=C.businessDate(),prev=new Date(Date.parse(today+'T00:00:00Z')-86400000).toISOString().slice(0,10);
      rows.push(...(await saleRows({itemId,days:[prev,today]})).filter(r=>r.prepWindowBatchId===batchId&&!r.huyBill));
    }
    return rows.filter(r=>r.type==='CONSUMPTION'&&!r.reversal&&Number(r.qty)<0)
      .map(r=>({txId:r.id,orderId:r.referenceId||'',qty:Math.abs(Number(r.qty)||0),at:r.createdAt||'',settled:!!r.prepWindowSettled}))
      .sort((a,b)=>String(a.at).localeCompare(String(b.at)));
  }
  // Mốc sổ + bộ đếm "đã bán trong lúc khoá" của một mã NGAY LÚC này — chụp lúc cân/đếm xong để chốt theo mốc đó.
  // NL không tem (__aggregate): tồn chung + prepSaleHeld trên chính NL.
  async function prepReconBookOf(itemId, unitId) {
    if(unitId==='__aggregate'){
      const d=await C.fstore.collection('inventory_items_gieogieo').doc(itemId).get();
      if(!d.exists)return null;
      return {book:Number(d.data().currentStock)||0,held:Number(d.data().prepSaleHeld)||0};
    }
    const u=(await prepReconReadUnits(itemId)).find(x=>x.id===unitId);
    return u?{book:u.unitBase,held:u.held||0}:null;
  }

  // ── [E4.6] Vòng đời mẻ BTP — các khối ghi chép từ posgieo.html (_startPrepBatchImpl, _submitPrepCancelImpl).
  // Tạo lô 'cooking' (id do app cấp trước để trừ NL theo referenceId = id lô).
  async function prepCreateBatch(batchId, data) { await C.fstore.collection('prep_batches_gieogieo').doc(batchId).set(_st(data)); }
  // GIÀNH lô bằng transaction trước khi hoàn. Hai tablet cùng bấm huỷ một lô thì chỉ một bên qua
  // được cửa này; nếu hoàn trước rồi mới đổi trạng thái thì cả hai cùng hoàn và kho dư gấp đôi.
  // [Huỷ mẻ — NL đã cân đối chiếu] NL lấy qua cân đối chiếu không tự hoàn khi huỷ mẻ (có thể đã đổ vào nồi).
  // Chủ dự án chốt (28/09/2026): hỏi RIÊNG từng NL — "Đã hoàn trả" (bắt cân lại từng mã, hoàn đúng phần
  // cân lại tăng thêm) hoặc "Không thể hoàn trả" (→ HAO HỤT). Mẻ đã huỷ không "dùng" NL nào: sau khi huỷ,
  // lượng đã lấy = phần trả lại (về mã) + phần mất (HAO HỤT).
  // Sổ: KHÔNG thêm dòng mới — sửa CÓ VẾT (ledger.amend) 2 dòng của bước đối chiếu:
  //   prep_after_{mẻ}_{NL}    (CONSUMPTION −actual)  → qty −(actual − R_c); còn > 0 thì type WASTE (reclassifiedFrom)
  //   prep_variance_{mẻ}_{NL} (−variance)            → qty −(variance − R_v) nếu phần trả vượt actual
  // với R = tổng trả lại, R_c = min(R, actual), R_v = R − R_c. Tổng sổ = −(lượng lấy − R) = đúng hàng mất.
  // o = { answer: 'da_tra'|'khong_tra', returns: [{unitId, code, returned}], staffEmp, batchName, reason }
  // Idempotent: RT theo op trên node; sổ theo opId trong lý do amend. Trả { returned, waste, lost }.
  async function prepCancelSettleRecon(batchId, itemId, o) {
    const opId = 'prep_cancel_' + batchId + '_' + itemId;
    const st = o.staffEmp || {};
    const returns = (o.answer === 'da_tra' ? (o.returns || []) : []).filter(x => round2(x.returned) > 0);
    // 1) Trả vào đúng mã (RT) — cộng phần cân lại tăng thêm
    let R = 0;
    const skipped = [];
    for (const x of returns) {
      const add = round2(x.returned), op = opId + '_' + x.unitId;
      const ref = _ueActiveUnitsRef(itemId).child(x.unitId);
      const live = (await ref.once('value')).val();
      let abortReason = '';
      const res = await ref.transaction(cur => {
        abortReason = '';
        const src = cur == null ? live : cur;   // như prepReconSetUnit: lần gọi đầu có thể là null từ cache
        if (!src) { abortReason = 'missing'; return; }
        if (src.lastCancelReturnOp === op) return src;   // lượt trước đã cộng — không cộng lần hai
        if (src.discardPending || src.finishedDebt) { abortReason = 'state'; return; }
        return { ...src, unitBase: round2((Number(src.unitBase) || 0) + add), lastCancelReturnOp: op, lastCancelReturnBefore: Number(src.unitBase) || 0 };
      });
      // [v18] Lượt "Hoàn tiếp": mã không còn nhận được (đã đóng/báo huỷ ở luồng khác) thì bỏ qua — phần NL đó
      // tính là hao hụt (sổ sửa theo R thật bên dưới), không để mẻ kẹt "chưa hoàn xong" mãi.
      if (!res.committed && o.skipMissing) { skipped.push(x.code || x.unitId); continue; }
      if (!res.committed) throw new Error('Mã ' + (x.code || x.unitId) + (abortReason === 'missing' ? ' không còn đang mở' : ' đang báo huỷ / báo hết') + ' — không hoàn được, báo Quản lý cân lại mã');
      const node = (res.snapshot && res.snapshot.val()) || {};
      await C.fstore.collection(STOCK_CONTAINERS_COLL).doc(x.unitId).update({ unitBase: Number(node.unitBase) || 0 })
        .catch(err => console.warn('[Huỷ mẻ] đồng bộ unitBase bản sao lỗi', x.unitId, err));
      R = round2(R + add);
    }
    // 2) Sửa có vết 2 dòng sổ của bước đối chiếu
    const usageRef = C.fstore.collection('stock_transactions_gieogieo').doc('prep_after_' + batchId + '_' + itemId);
    const varRef = C.fstore.collection('stock_transactions_gieogieo').doc('prep_variance_' + batchId + '_' + itemId);
    const tag = '[' + opId + ']';
    const out = await C.fstore.runTransaction(async t => {
      const u = await t.get(usageRef), v = await t.get(varRef);
      const ud = u.exists ? u.data() : null, vd = v.exists ? v.data() : null;
      const done = d => !!(d && (d.amendments || []).some(a => String(a.reason || '').includes(tag)));
      const actual = ud && Number(ud.qty) < 0 ? -Number(ud.qty) : 0;
      const variance = vd && Number(vd.qty) < 0 ? -Number(vd.qty) : 0;
      if (done(ud) || done(vd)) return { returned: R, waste: 0, lost: 0, already: true, skipped };
      const Rc = round2(Math.min(R, actual)), Rv = round2(Math.min(R - Rc, variance));
      const conLai = round2(actual - Rc);
      const lyDo = 'Huỷ mẻ ' + (o.batchName || '') + ' — ' + (o.answer === 'da_tra' ? 'NL đã hoàn trả (cân lại)' : 'NL không thể hoàn trả') + (o.reason ? ' · ' + o.reason : '') + ' ' + tag;
      if (ud && actual > 0) {
        const patch = { qty: -conLai, amendNote: lyDo };
        if (conLai > 0.005) Object.assign(patch, { type: 'WASTE', reclassifiedFrom: ud.type || 'CONSUMPTION', reclassifiedAt: new Date(C.now()).toISOString(), reclassifiedBy: st.fullName || '',
          note: (o.answer === 'da_tra' ? 'Hao hụt — phần NL không trả lại được khi huỷ mẻ ' : 'Hao hụt — NL không thể hoàn trả khi huỷ mẻ ') + (o.batchName || '') + (o.reason ? ' · ' + o.reason : '') });
        else patch.note = 'Hoàn toàn bộ NL do huỷ mẻ ' + (o.batchName || '') + ' (cân lại)';
        ledgerAmendInTx(t, usageRef, ud, patch, { reason: lyDo, by: st.fullName || '' });
      }
      if (vd && Rv > 0.005) ledgerAmendInTx(t, varRef, vd, { qty: -round2(variance - Rv), amendNote: lyDo }, { reason: lyDo, by: st.fullName || '' });
      return { returned: R, waste: conLai, lost: round2(actual + variance - R), skipped };
    });
    // 3) Suy tồn theo mã
    if (R > 0) await _ueRecomputeCurrentStock(itemId, STOCK_CONTAINERS_COLL).catch(() => {});
    return out;
  }
  async function prepClaimCancel(batchId, o) {
    const batchRef = C.fstore.collection('prep_batches_gieogieo').doc(batchId);
    await C.fstore.runTransaction(async (t) => {
      const doc = await t.get(batchRef);
      if (!doc.exists) throw new Error('Lô không tồn tại (có thể vừa bị xoá)');
      const st = doc.data().status;
      if (st !== 'cooking') throw new Error(st === 'cancelled' ? 'Lô này đã được huỷ rồi' : 'Lô đã nấu xong, không huỷ được nữa');
      if(Object.values(doc.data().reconcileInputs||{}).some(r=>r.status!=='done'))
        throw new Error('NL của mẻ vẫn chờ cân — không thể hủy');
      // [v18] Kế hoạch huỷ ghi CÙNG transaction với trạng thái: app tắt/rớt mạng giữa lúc hoàn kho thì mẻ vẫn còn
      // cancelSettled:false + đủ dữ liệu (lý do, người, câu trả lời NL đã cân) để POS "Hoàn tiếp" — không mất dấu.
      t.update(batchRef, {
        status: 'cancelled', cancelledAt: o.cancelledAt, cancelReason: o.reason,
        cancelledBy: o.staffEmp.fullName, cancelledByEmployeeId: o.staffEmp.id,
        cancelSettled: false, cancelPlan: _noUndef(o.plan || { recon: [] })
      });
    });
  }
  // Ghi lại kết quả hoàn lên chính lô — để Quản lý rà được lô nào hoàn hụt (chỉ các trường đếm).
  async function prepRecordCancelResult(batchId, r) {
    await C.fstore.collection('prep_batches_gieogieo').doc(batchId).update({
      cancelReversedCount: r.cancelReversedCount, cancelReverseFailedCount: r.cancelReverseFailedCount,
      cancelAtomicRevertedCount: r.cancelAtomicRevertedCount, cancelAtomicRevertFailedCount: r.cancelAtomicRevertFailedCount,
      // [Huỷ mẻ — NL đã cân đối chiếu] câu trả lời + kết quả cân lại (chỉ có khi mẻ có NL đối chiếu)
      ...(r.cancelReconAnswer != null ? { cancelReconAnswer: r.cancelReconAnswer, cancelReconReturnedCount: r.cancelReconReturnedCount,
        cancelReconReturnFailedCount: r.cancelReconReturnFailedCount, cancelReconWeighed: r.cancelReconWeighed || [] } : {}),
      // [v18] true = mọi bước hoàn đã xong (hết hiện "Hoàn tiếp"); false = còn bước lỗi, POS cho làm tiếp.
      ...(r.cancelSettled != null ? { cancelSettled: !!r.cancelSettled, cancelSettleTries: C.FieldValue.increment(1),
        ...(r.cancelSettled ? { cancelSettledAt: new Date(C.now()).toISOString() } : {}) } : {})
    });
  }

  // [E4.6 — prep.finishBatch] Hoàn thành mẻ — chép khối ghi của _submitPrepFinishImpl (posgieo.html).
  // [RACE FIX] GIÀNH lô bằng transaction TRƯỚC khi đụng vào bất cứ thứ gì khác — 2 máy cùng bấm
  // "Hoàn thành" một lô 'cooking' thì chỉ máy THẮNG mới đi tiếp; máy thua dừng sạch. Số liệu của lượt
  // hoàn thành chốt BẤT BIẾN ở lần claim đầu (_pendingFinish); resume dùng đúng bản đã chốt.
  // d = { qty, batchCode, expiresAt, inputCost, weighLines, staffEmp, sug, lechPct, finishedAt }.
  // Trả { status: 'ok'|'not_found'|'taken'|'no_finish', finish }.
  async function prepFinishBatch(b, d) {
    const { qty, batchCode, expiresAt, inputCost, finishedAt, sug, lechPct, staffEmp } = d;
    const _weighLines = d.weighLines || [];
    const batchRef = C.fstore.collection('prep_batches_gieogieo').doc(b.id);
    let claimed = true;
    // [BUG "resume finishing dùng qty mới → lệch sản lượng" — FIX] Trước đây resume (status đã
    // là 'finishing') vẫn chạy tiếp với qty/batchCode/expiresAt/inputCost/weighLines lấy từ INPUT
    // MỚI của lượt bấm hiện tại — nếu PRODUCTION đã ghi +1000 ở lượt 1 (doc ledger cố định nên
    // resume không cộng currentStock lần 2), rồi lượt 2 nhân viên lỡ gõ lại 800, batch vẫn bị
    // ghi đè qtyInitial/qtyRemaining/unitBase=800 trong khi currentStock đã chốt +1000 — 2 con số
    // lệch nhau vĩnh viễn, không có cơ chế nào tự phát hiện hay sửa lại. Giờ chốt BẤT BIẾN toàn
    // bộ số liệu của lượt hoàn thành ngay khi claim LẦN ĐẦU (status vẫn 'cooking'), lưu thẳng vào
    // batch doc (`_pendingFinish`); nếu đang resume thì đọc lại ĐÚNG bản đã chốt đó, không cho
    // input mới của lượt resume ghi đè bất cứ số nào.
    let finish = null;
    try {
      await C.fstore.runTransaction(async t => {
        const bd = await t.get(batchRef);
        if (!bd.exists) throw new Error('NOT_FOUND');
        const data = bd.data();
        // [BUG "kẹt ở finishing" — FIX] Trước đây CHỈ nhận 'cooking' — nếu bước nào sau claim
        // (ghi PRODUCTION/update batch/onOpen) lỡ đứt mạng giữa chừng, batch nằm mãi ở
        // 'finishing' và KHÔNG BAO GIỜ claim lại được nữa (nút Hoàn thành chỉ tác động lên
        // batch 'cooking'), phải can thiệp dữ liệu tay. Giờ NHẬN LUÔN 'finishing' để cho phép
        // resume — an toàn vì bước ghi PRODUCTION bên dưới đã có doc ID cố định + guard
        // "đã ghi rồi thì không cộng currentStock lần 2".
        if (data.status !== 'cooking' && data.status !== 'finishing') { claimed = false; return; }
        if (data.status === 'finishing' && data._pendingFinish) {
          finish = data._pendingFinish; // resume — dùng ĐÚNG số đã chốt, không nhận số mới
          return;
        }
        finish = {
          qty, batchCode, expiresAt, inputCost,
          weighLines: _weighLines, weighMethod: _weighLines.length ? 'vessel' : 'manual',
          staffFullName: staffEmp.fullName, staffEmployeeId: staffEmp.id,
          declaredYieldTotal: sug, yieldVariancePct: Math.round(lechPct * 10) / 10,
          finishedAt
        };
        t.update(batchRef, { status: 'finishing', _pendingFinish: finish });
      });
    } catch (err) {
      if (err.message === 'NOT_FOUND') return { status: 'not_found' };
      throw err;
    }
    if (!claimed) return { status: 'taken' };
    if (!finish) return { status: 'no_finish' };

    // Cộng tồn tổng (currentStock) + ghi ledger — giữ nguyên cơ chế cũ để mọi
    // báo cáo/COGS hiện có không phải sửa gì.
    // [BUG "kẹt ở finishing" — FIX] Doc ID CỐ ĐỊNH theo batchId (thay vì .doc() tự sinh ngẫu
    // nhiên) — resume sau khi kẹt sẽ đọc TRÚNG đúng bản ghi cũ nếu bước này đã từng chạy
    // thành công, nhờ đó biết mà KHÔNG cộng currentStock lần 2.
    const prepRef = C.fstore.collection('prep_items_gieogieo').doc(b.prepId);
    const txRef = C.fstore.collection('prep_transactions_gieogieo').doc('production_batch_' + b.id);
    await C.fstore.runTransaction(async (t) => {
      const doc = await t.get(prepRef);
      if (!doc.exists) throw new Error('Thành phẩm không tồn tại (có thể vừa bị xoá)');
      const existingTx = await t.get(txRef);
      if (existingTx.exists) return; // đã ghi PRODUCTION + cộng currentStock ở lượt trước rồi — resume, không cộng lại
      const next = (Number(doc.data().currentStock) || 0) + finish.qty;
      t.update(prepRef, { currentStock: next, updatedAt: finish.finishedAt });
      t.set(txRef, _st({
        prepId: b.prepId, prepCode: b.prepCode || '', prepName: b.prepName || '', unit: b.unit || '',
        type: 'PRODUCTION', batches: Number(b.batchRatio) || 1,
        qty: finish.qty, resultingStock: next, batchId: b.id, batchCode: finish.batchCode,
        // [MỚI] Cân bằng dụng cụ hay gõ tay, và cân những gì. Ghi ở cả ledger lẫn
        // lô: ledger là thứ báo cáo đọc, lô là thứ màn Chế biến đọc.
        weighMethod: finish.weighMethod,
        weighings: finish.weighLines,
        staff: finish.staffFullName, staffEmployeeId: finish.staffEmployeeId,
        createdAt: finish.finishedAt, businessDate: C.businessDate(), source: _src()
      }));
    });

    await C.fstore.collection('prep_batches_gieogieo').doc(b.id).update({
      batchCode: finish.batchCode, qtyInitial: finish.qty, qtyRemaining: finish.qty,
      // [UNIT ENGINE v2] unitBase = số dư còn lại của CHÍNH lô này, dùng chung công thức
      // với tem nguyên liệu (itemKind:'prep', item = prepId thay vì itemId). Khởi tạo = số
      // cân thật vừa nhập, y hệt qtyRemaining — giữ cả 2 field trong giai đoạn chuyển tiếp
      // để báo cáo cũ đọc qtyRemaining không bị vỡ.
      unitBase: finish.qty,
      finishedAt: finish.finishedAt, expiresAt: finish.expiresAt, status: 'active',
      weighMethod: finish.weighMethod,
      weighings: finish.weighLines,
      finishedBy: finish.staffFullName, finishedByEmployeeId: finish.staffEmployeeId,
      // Giá vốn THẬT của chính lô này: tiền nguyên liệu đã bỏ ra ÷ số cân được.
      inputCost: finish.inputCost, actualCostPerUnit: finish.qty > 0 ? finish.inputCost / finish.qty : 0,
      declaredYieldTotal: finish.declaredYieldTotal, yieldVariancePct: finish.yieldVariancePct,
      // Trùng khít số công thức đến từng số lẻ = nhiều khả năng không cân thật.
      // Nhưng nếu số đến từ bộ cân thì KHÔNG cần đoán nữa — có bảng kê từng khay,
      // trùng số công thức chỉ là trùng hợp.
      weighedSuspect: !finish.weighLines.length && finish.declaredYieldTotal > 0 && Math.abs(finish.qty - finish.declaredYieldTotal) < 0.005,
      _pendingFinish: C.FieldValue.delete()
    });

    // BTP không có trạng thái 'sealed' riêng — hoàn thành mẻ là coi như mở luôn (dùng được
    // ngay), nên cũng chạy qua carry-forward hấp thụ nợ của các lô cùng prepId đang âm.
    // [RACE/CONSISTENCY FIX] Trước đây .catch() nuốt lỗi rồi vẫn chạy recompute ngay dưới —
    // nếu onOpen thất bại (RT không có node cho lô mới), recompute sẽ suy currentStock THIẾU
    // đúng phần `qty` vừa nấu (vì RT không thấy lô này) và ghi ĐÈ lên số ĐÚNG vừa cộng ở
    // transaction phía trên. Giờ chỉ recompute khi onOpen THẬT SỰ thành công; lỗi thì giữ
    // nguyên currentStock đã cộng đúng ở bước trước (onOpen tự toast báo Quản lý rồi).
    let onOpenOk = true;
    await unitEngineOnOpen(b.id, { itemId: b.prepId, code: finish.batchCode, itemName: b.prepName || '', unit: b.unit || '', baseQty: finish.qty, han: _hanCua({ ...b, expiresAt: finish.expiresAt }, true) }, 'prep_batches_gieogieo')
      .catch(err => { onOpenOk = false; console.warn('[UnitEngine] onOpen BTP lỗi (không chặn hoàn thành mẻ)', err); });
    if (onOpenOk) {
      await _ueRecomputeCurrentStock(b.prepId, 'prep_batches_gieogieo').catch(() => {});
    }
    return { status: 'ok', finish };
  }

  // [E4.6 — prep.discardByLots] Huỷ BTP theo lô nhân viên chọn — chép khối ghi của _submitPrepWasteImpl
  // (posgieo.html): một transaction trừ tồn + trừ đúng từng lô (đọc lại trong transaction) + dòng
  // sổ WASTE; rồi đồng bộ RT theo đúng lô đã chọn (không qua FIFO) và chốt tồn khi RT khớp 100%.
  // d = { qty, lines, reason, totalCost, ingredientBreakdown, weighings, staffEmp }.
  // [HUỶ LÔ — MẤT HỒI ĐÁP] Máy chủ đã ghi mà hồi đáp không về thì SDK tự chạy lại transaction, hoặc nhân viên bấm lại.
  // Mã dòng sổ giữ cố định cho cùng một lượt (món + lô + số lượng) tới khi biết chắc kết quả → dòng đã có = đã huỷ, không trừ lần hai.
  const _wstDo = new Map(), WST_DO_MS = 600000;   // lượt chưa rõ kết quả → { id, at }
  // [HUỶ LÔ ĐANG BÁN] (review lần 8, mục 1–2) Lõi ghi mới: số đã bán nằm trên máy bán, sổ Firestore đi sau.
  // Trước khi ghi huỷ: khoá lô trên RT (discardPending → đường bán bỏ qua, luật RT chặn lượt trừ chen vào) rồi lấy số còn THẬT.
  // `huyCho` {op, qty, het} = việc chờ: còn trên lô nghĩa là máy bán chưa trừ → huyThuLai() làm tiếp đúng một lần, lô đứng ngoài FIFO.
  async function _huyTx(prepId, lotId, fn) {
    for (let i = 0; ; i++) {
      try { return await _ueActiveUnitsRef(prepId, true).child(lotId).transaction(fn); }
      catch (e) { if (i >= ALLOC_RETRY_MS.length) throw e; await new Promise(r => setTimeout(r, ALLOC_RETRY_MS[i])); }
    }
  }
  // → {con, qty, het, rev} | 'roi' (lượt này đã trừ xong) | null (lô không có trên máy bán)
  async function _huyKhoa(prepId, l, op) {
    let kq = null, ban = false;
    await _huyTx(prepId, l.batchId, cur => {
      kq = null; ban = false;
      if (!cur) return cur;
      if (_ueOpsFind({ lo: cur }, op).length) { kq = 'roi'; return; }
      if (cur.huyCho && cur.huyCho.op !== op) { ban = true; return; }
      const con = round2(Number(cur.unitBase) || 0), cho = cur.huyCho;
      const qty = cho ? cho.qty : l.het ? Math.max(0, con) : l.qty, het = cho ? cho.het : l.het || l.qty >= con - 0.001;
      cur.discardPending = true; cur.huyCho = { op, qty, het, at: C.now() };
      kq = { con, qty, het, rev: cur.rev === undefined ? null : cur.rev };
      return cur;
    });
    if (ban) throw new Error(`Lô ${l.batchCode} đang được huỷ ở máy khác — đợi một lát rồi kiểm lại`);
    if (kq && kq !== 'roi' && kq.rev === null) kq.rev = undefined;
    return kq;
  }
  const HUY_CHO_MS = 15000, MAT_MANG_HUY = 'Mất mạng — chưa huỷ được lô, có mạng rồi bấm lại';
  // Máy vừa mở / vừa có lại mạng cần một nhịp mới nối xong → chờ tối đa 4 giây rồi mới kết luận mất mạng.
  const _rtNoi = () => new Promise(ok => {
    const r = C.db.ref('.info/connected'); let xong = false;
    const chot = v => { if (xong) return; xong = true; clearTimeout(hen); r.off('value', nghe); ok(v); };
    const nghe = s => { if (s.val() !== false) chot(true); };
    const hen = setTimeout(() => chot(false), 4000);
    r.on('value', nghe);
  });
  async function _huyMo(prepId, lotId, op) {
    await _huyTx(prepId, lotId, cur => {
      if (!cur || !cur.huyCho || cur.huyCho.op !== op) return cur;
      delete cur.huyCho; delete cur.discardPending; return cur;
    });
  }
  // Trừ lô trên máy bán và mở khoá trong một lượt; bỏ cả lô mà về đúng 0 thì gỡ lô. Dấu `op` giữ cho không trừ đôi.
  async function _huyApDung(prepId, lotId, op) {
    await _huyTx(prepId, lotId, cur => {
      if (!cur || !cur.huyCho || cur.huyCho.op !== op) return cur;
      const { qty, het } = cur.huyCho;
      cur.unitBase = round2((Number(cur.unitBase) || 0) - qty);
      _ueOpsPush(cur, op, qty);
      delete cur.huyCho; delete cur.discardPending;
      return het && Math.abs(cur.unitBase) <= 0.001 ? null : cur;
    });
  }
  // Làm nốt việc huỷ còn treo (mất mạng, tắt app ngang). Có dòng sổ → trừ máy bán; chắc chắn không có và đã cũ → mở khoá.
  async function huyThuLai(prepIds) {
    if (!C.saleCore) return 0;
    const ids = prepIds || (await C.fstore.collection('prep_items_gieogieo').get()).docs.map(d => d.id);
    let xong = 0;
    for (const id of ids) {
      const rt = (await _saleRead('active_units_gieogieo/' + id)) || {};
      let n = 0;
      for (const [k, v] of Object.entries(rt)) {
        if (k === '__prepLock' || !v || !v.huyCho) continue;
        const so = await C.fstore.collection('prep_transactions_gieogieo').doc(v.huyCho.op).get({ source: 'server' });
        if (so.exists) await _huyApDung(id, k, v.huyCho.op);
        else if (C.now() - v.huyCho.at > WST_DO_MS) await _huyMo(id, k, v.huyCho.op);
        else continue;                                        // có thể máy khác đang ghi dở
        n++;
      }
      if (n) await _ueRecomputeCurrentStock(id, 'prep_batches_gieogieo').catch(() => {});
      xong += n;
    }
    return xong;
  }

  async function prepDiscardByLots(p, d) {
    const { qty, lines, reason, totalCost, ingredientBreakdown, staffEmp } = d;
    const _pwWeighings = d.weighings || {};
    const prepRef = C.fstore.collection('prep_items_gieogieo').doc(p.id);
    const luot = JSON.stringify([p.id, qty, lines.map(l => [l.batchId, l.qty])]), do_ = _wstDo.get(luot);
    const soCol = C.fstore.collection('prep_transactions_gieogieo');
    const txRef = do_ && C.now() - do_.at < WST_DO_MS ? soCol.doc(do_.id) : soCol.doc();
    _wstDo.set(luot, { id: txRef.id, at: C.now() });
    const now = new Date(C.now()).toISOString();
    // [HUỶ LÔ ĐANG BÁN] khoá lô trên máy bán, lấy số còn thật trước khi ghi (xem _huyKhoa). `bo` = từng lô sẽ ghi huỷ bao nhiêu.
    const bo = lines.map(l => ({ ...l, het: l.con !== undefined && l.qty >= l.con - 0.001 }));
    const moKhoa = () => Promise.all(bo.filter(l => l.may).map(l => _huyMo(p.id, l.batchId, txRef.id).catch(() => {})));
    // Lô đã bán hết trong lúc chờ bấm: không ghi huỷ, nhưng bản sao trên sổ phải theo số bán trước khi lô rời máy bán.
    const chotHet = l => _ueSyncPrepLot(p.id, l.batchId, { unitBase: l.conMay, rev: l.revMay }, l.conMay >= -0.001 ? { status: 'used_up' } : {});
    if (C.saleCore && bo.length) {
      // Giao dịch RT lúc mất mạng không trả lời cho tới khi nối lại → hỏi trước, và có hạn chờ cho mạng «sống mà không thông».
      if (!(await _rtNoi())) throw new Error(MAT_MANG_HUY);
      await Promise.race([saleFlush().catch(() => {}), new Promise(r => setTimeout(r, 5000))]);   // đơn máy này chưa gửi: gửi trước
      const khoa = (async () => {
        for (const l of bo) {
          const k = await _huyKhoa(p.id, l, txRef.id);
          if (k === 'roi') l.roi = true;
          if (!k || k === 'roi') continue;
          l.may = true;
          if (!l.het && l.qty > Math.max(0, k.con) + 0.001) throw new Error(`Lô ${l.batchCode} chỉ còn ${fmtPrepQty(Math.max(0, k.con))} ${p.unit || ''} (vừa bán thêm) — kiểm tra lại`);
          l.qty = k.qty; l.het = k.het; l.conMay = k.con; l.revMay = k.rev;
        }
        for (const l of bo) if (l.may && l.qty <= 0.001) await chotHet(l);
      })();
      let hen;
      try {
        await Promise.race([khoa, new Promise((_, no) => { hen = setTimeout(() => no(Object.assign(new Error(MAT_MANG_HUY), { quaHan: true })), HUY_CHO_MS); })]);
      } catch (e) {
        // Quá hạn: lượt khoá còn treo trong SDK → mở khi nó xong; lần bấm lại dùng mã lượt mới.
        if (e.quaHan) { _wstDo.delete(luot); khoa.then(moKhoa, moKhoa).catch(() => {}); } else await moKhoa();
        throw e;
      } finally { clearTimeout(hen); }
    }
    const xin = lines.reduce((t, l) => t + l.qty, 0), thuc = bo.reduce((t, l) => t + l.qty, 0);
    const qtyGhi = lines.length ? round2(qty - xin + thuc) : qty, tiLe = qty > 0 ? qtyGhi / qty : 0;
    const tiLeHoa = x => (tiLe === 1 || !x ? x : { ...x, ...(isFinite(x.qty) ? { qty: x.qty * tiLe } : {}), ...(isFinite(x.cost) ? { cost: x.cost * tiLe } : {}) });
    if (lines.length && qtyGhi <= 0.001) {                       // đã bán hết sạch trong lúc chờ bấm: không có gì để ghi huỷ
      for (const l of bo.filter(x => x.may)) await _huyApDung(p.id, l.batchId, txRef.id);
      _wstDo.delete(luot);
      await _ueRecomputeCurrentStock(p.id, 'prep_batches_gieogieo').catch(() => {});
      return { qty: 0 };
    }
    const ghiSo = () => C.fstore.runTransaction(async (t) => {
      // Firestore bắt ĐỌC HẾT rồi mới được ghi, nên gom toàn bộ get() lên đầu.
      if ((await t.get(txRef)).exists) return;   // lượt này đã ghi rồi
      const doc = await t.get(prepRef);
      if (!doc.exists) throw new Error('Bán thành phẩm không tồn tại (có thể vừa bị xoá)');
      const loDocs = [];
      for (const l of bo.filter(x => x.qty > 0.001)) {
        const ref = C.fstore.collection('prep_batches_gieogieo').doc(l.batchId);
        loDocs.push({ l, ref, snap: await t.get(ref) });
      }

      const next = (Number(doc.data().currentStock) || 0) - qtyGhi;
      t.update(prepRef, { currentStock: next, updatedAt: now });

      // Trừ đúng từng lô. Đọc lại trong transaction chứ không tin số trong cache: giữa lúc
      // mở form và lúc bấm gửi, máy khác có thể đã bán bớt lô đó.
      for (const d of loDocs) {
        if (!d.snap.exists) throw new Error(`Lô ${d.l.batchCode} không còn tồn tại`);
        const conThat = Number(d.snap.data().qtyRemaining) || 0;
        const may = d.l.conMay !== undefined;                 // số còn thật lấy từ máy bán, bản sao Firestore đi sau
        // Bỏ một phần còn đối chiếu thêm số trên sổ: sổ chỉ đi sau (cao hơn), thấp hơn nghĩa là có người vừa sửa thẳng lô.
        if ((!may || !d.l.het) && d.l.qty > conThat + 0.001) throw new Error(`Lô ${d.l.batchCode} chỉ còn ${fmtPrepQty(conThat)} ${p.unit || ''} (máy khác vừa dùng bớt) — kiểm tra lại`);
        const left = Math.max(0, (may ? d.l.conMay : conThat) - d.l.qty);
        // [BUG BTP hủy lô — FIX] Trước đây chỉ ghi qtyRemaining, KHÔNG đụng unitBase — bản
        // sao Firestore của unitBase (dùng làm nguồn cho các màn đọc trực tiếp Firestore,
        // vd chi tiết lô bên Quản lý) bị lệch, giữ nguyên số CŨ cao hơn thực tế sau khi huỷ.
        // unitBase có thể khác qtyRemaining nếu lô đang trong trạng thái nợ FIFO
        // (qtyRemaining luôn kẹp >=0, unitBase thì không) — trừ trên CHÍNH unitBase hiện tại,
        // không suy từ qtyRemaining.
        const unitBaseThat = may ? d.l.conMay : isFinite(Number(d.snap.data().unitBase)) ? Number(d.snap.data().unitBase) : conThat;
        t.update(d.ref, {
          qtyRemaining: left,
          unitBase: unitBaseThat - d.l.qty,
          ...(may && d.l.revMay !== undefined ? { rtRev: Number(d.l.revMay) } : {}),
          // Huỷ sạch lô → 'discarded', khác 'used_up' (bán hết) và 'expired' (dọn cuối ngày),
          // để báo cáo phân biệt được hàng BÁN hết với hàng ĐỔ đi.
          ...(left <= 0 ? { status: 'discarded', discardedAt: now, discardReason: reason } : {})
        });
      }

      t.set(txRef, _st({
        prepId: p.id, prepCode: p.code || '', prepName: p.name || '', unit: p.unit || '',
        type: 'WASTE', qty: -Math.abs(qtyGhi), resultingStock: next,
        reason, totalCost: round2((Number(totalCost) || 0) * tiLe), ingredientBreakdown: (ingredientBreakdown || []).map(tiLeHoa),
        // Huỷ lô nào, mỗi lô bao nhiêu — đây là thứ trước đây không ghi lại được.
        batches: bo.filter(l => l.qty > 0.001).map(l => ({
          batchId: l.batchId, batchCode: l.batchCode, qty: l.qty, caLo: l.het,
          // [MỚI] Cân bằng dụng cụ thì kèm luôn bảng kê: cân cái gì, mấy khay, bì
          // bao nhiêu. Với kiểu "cân phần còn lại" thì số huỷ là HIỆU, không phải
          // số trên cân — không ghi rõ ra thì người đọc sau chắc chắn hiểu ngược.
          ...(_pwWeighings[l.batchId] ? { weigh: _pwWeighings[l.batchId] } : {})
        })),
        weighMethod: Object.keys(_pwWeighings).length ? 'vessel' : 'manual',
        ...(_pwWeighings.plain ? { weigh: _pwWeighings.plain } : {}),
        // Một lô thì điền luôn vào batchCode cho khớp với giao dịch PRODUCTION.
        batchCode: lines.length === 1 ? lines[0].batchCode : '',
        // Cờ này để người đọc dữ liệu sau không nhầm: bảng quy đổi ở trên KHÔNG
        // tương ứng với giao dịch trừ kho nguyên liệu nào cả.
        breakdownIsReportOnly: true,
        staff: staffEmp.fullName, staffEmployeeId: staffEmp.id,
        createdAt: now, businessDate: C.businessDate(), source: _src()
      }));
    });
    try { await ghiSo(); }
    catch (e) {
      // Lỗi nhưng có khi máy chủ đã ghi: thấy dòng sổ thì coi là xong. Không đọc được → giữ mã cho lần bấm lại.
      const co = await txRef.get({ source: 'server' }).then(x => x.exists, () => null);
      if (!co) { if (co === false) await moKhoa(); throw e; }   // chắc chắn chưa ghi → mở khoá; chưa rõ → giữ khoá, huyThuLai() xét sau
    }
    _wstDo.delete(luot);
    if (lines.length) {
      // [UNIT ENGINE v2] Huỷ theo lô là staff TỰ CHỌN lô (không qua FIFO tự động), nên đồng
      // bộ thẳng RTDB theo đúng batchId đã chọn thay vì gọi unitEngineAllocateConsumption
      // (hàm đó luôn ưu tiên lô cũ nhất, không đúng ý "huỷ đúng lô này").
      // [BUG#5 FIX] Trước đây mỗi lô .catch(console.warn) riêng lẻ → Promise.all không bao giờ
      // reject, nên dù RT đồng bộ lỗi vẫn cứ toast "✅ Đã ghi huỷ" như thành công hoàn toàn —
      // trong khi Firestore (qtyRemaining/currentStock) đã trừ xong nhưng RT giữ nguyên số cũ,
      // lệch mà không ai biết. Giờ gom lỗi lại và báo thẳng cho nhân viên như các luồng khác.
      const rtResults = await Promise.allSettled(bo.map(l =>
        C.saleCore ? (l.may ? _huyApDung(p.id, l.batchId, txRef.id) : Promise.resolve())
          : _wstTruRt(p.id, l, txRef.id).then(() => {
            // Lô đã huỷ sạch (discarded) thì gỡ luôn khỏi RT — không còn "đang mở" nữa.
            if (l.het) return _ueActiveUnitsRef(p.id).child(l.batchId).remove();
          })
      ));
      const rtFailed = rtResults.filter(r => r.status === 'rejected');
      if (rtFailed.length) {
        console.warn('[UnitEngine] đồng bộ RT lúc huỷ lô BTP lỗi', rtFailed.map(r => r.reason));
        C.hooks.report(C.saleCore ? '⚠️ Đã ghi huỷ, máy bán chưa trừ được — tự làm lại khi có mạng; lô này tạm không bán' : '⚠️ Đã ghi huỷ nhưng đồng bộ realtime lỗi (' + rtFailed.length + ' lô)', 'Huỷ lô BTP: lỗi đồng bộ realtime', { ref: String(Date.now()) });
      } else {
        // [BUG "Firestore/RT commit tách rời" — FIX] Trước đây recompute chạy VÔ ĐIỀU KIỆN dù
        // RT vừa lỗi — đọc RT lúc đó vẫn là số CŨ (chưa trừ), ghi đè currentStock về số cũ,
        // xoá sạch dấu vết vừa huỷ dù Firestore (qtyRemaining/unitBase) đã trừ đúng. Giờ chỉ
        // suy lại currentStock từ tổng lô khi RT đồng bộ đủ 100% (biết chắc RT đã khớp
        // Firestore) — RT lỗi thì giữ nguyên currentStock đã trừ đúng ở transaction phía trên.
        await _ueRecomputeCurrentStock(p.id, 'prep_batches_gieogieo').catch(() => {});
      }
    }
    return { qty: qtyGhi };
  }

  // Trừ lô trên RT, kèm dấu của lượt huỷ trong cùng transaction → rớt kết nối thì thử lại được mà không trừ đôi.
  async function _wstTruRt(prepId, l, opKey) {
    for (let i = 0; ; i++) {
      try {
        return await _ueActiveUnitsRef(prepId, true).child(l.batchId).transaction(cur => {
          if (!cur) return cur;
          if (_ueOpsFind({ lo: cur }, opKey).length) return;
          cur.unitBase = (Number(cur.unitBase) || 0) - l.qty;
          _ueOpsPush(cur, opKey, l.qty);
          return cur;
        });
      } catch (e) { if (i >= ALLOC_RETRY_MS.length) throw e; await new Promise(r => setTimeout(r, ALLOC_RETRY_MS[i])); }
    }
  }

  // [E4.6] chép nguyên văn từ posgieo.html: prepReconIsLow, prepReconReadUnits, prepReconCheckpointAtStart, prepReconAttachOpenUnit
  function prepReconIsLow(u) {
    const cap=Number(u&&u.capacity)||0,base=Number(u&&(u.unitBase??u.baseline))||0;
    return cap>0&&base<=cap*0.1;
  }

  async function prepReconReadUnits(itemId) {
    const snap = await _ueActiveUnitsRef(itemId).once('value');
    return Object.entries(snap.val() || {}).filter(([id,v]) => id!=='__prepLock' && !v.finishedDebt && !v.discardPending)
      .map(([id,v]) => ({ id, code:v.code||id, unitBase:Number(v.unitBase)||0,
        capacity:Number(v.capacity)||0, openedAt:Number(v.openedAt)||0, held:Number(v.saleHeld)||0,
        lastPrepReconOp:v.lastPrepReconOp||'',lastPrepCheckpoint:v.lastPrepCheckpoint||null }))
      .sort((a,b) => (prepReconIsLow(b)?1:0)-(prepReconIsLow(a)?1:0) || a.openedAt-b.openedAt);
  }

  async function prepReconCheckpointAtStart(u) {
    if(u.lastPrepCheckpoint)return u.lastPrepCheckpoint;
    const d=await C.fstore.collection(STOCK_CONTAINERS_COLL).doc(u.id).get();
    const c=d.data()||{};
    return {stage:'open',at:c.openedAt||new Date(u.openedAt||C.now()).toISOString(),
      employeeId:c.openedByEmployeeId||'',employeeName:c.openedBy||''};
  }

  // Mã quét mở từ tab Kho khi mẻ đang nấu vẫn thuộc cùng lượt đối chiếu. Mốc RT
  // được chụp lúc mở; lúc về màn cân có thể gắn lại nếu mất mạng sau khi mở tem.
  async function prepReconAttachOpenUnit(batchId,itemId,unitId) {
    const live=(await prepReconReadUnits(itemId)).find(u=>u.id===unitId);
    if(!live)throw new Error('Mã mới chưa đồng bộ tồn; thử lại khi có mạng');
    const startCheckpoint=await prepReconCheckpointAtStart(live);
    const ref=C.fstore.collection('prep_batches_gieogieo').doc(batchId);
    await C.fstore.runTransaction(async t=>{
      const doc=await t.get(ref),batch=doc.data(),row=batch?.reconcileInputs?.[itemId];
      if(!doc.exists||batch.status!=='cooking'||!row||row.status!=='pending')
        throw new Error('Mẻ đã chốt hoặc đổi trạng thái');
      if(row.units.some(u=>u.id===unitId))return;
      t.update(ref,{['reconcileInputs.'+itemId+'.units']:[...row.units,{
        id:unitId,code:live.code,baseline:live.unitBase,bookBaseline:live.unitBase,heldAtBook:live.held||0,
        capacity:live.capacity,preVerified:false,openedDuringBatch:true,openedAt:live.openedAt,
        startCheckpoint
      }]});
    });
  }

  // [E4.3 — lifecycle.restoreAtomic] Quản lý khôi phục tem "cái rời" bị chốt oan về 'sealed' — chép
  // khối ghi của ctnRestoreAtomicSealed (quanlygieo.html). Nguyên liệu cái rời không đi qua RTDB nên
  // chỉ đổi status; sổ thủ công (anomalyKind:null) ghi dòng + tính lại tồn theo mã.
  async function lifecycleRestoreAtomic(containerId, c) {
    await C.fstore.collection(STOCK_CONTAINERS_COLL).doc(containerId).update({
      status: 'sealed',
      revertedFinish: { at: new Date(C.now()).toISOString(), by: 'management', reason: 'Bắt đầu chế biến lỗi, không tạo được lô nấu — quét ở cổng bị kẹt oan' }
    });
    await applyStockTransactionManual({
      itemId: c.itemId, type: 'ADJUSTMENT', qty: Number(c.baseQty) || 0,
      note: `Khôi phục tem ${c.code||''} bị chốt "cái rời" oan (lô chế biến không tạo được) — quản lý xác nhận gói chưa mở`,
      staff: '', source: 'management', referenceId: containerId,
      anomalyKind: null   // tem đã về 'sealed' → tồn tự đúng theo mã, không phải khoản lệch
    });
  }

  // [E4.7 — prep.adjustStock] Quản lý chỉnh tồn BTP — chép khối ghi của submitPrepAdjust (quanlygieo.html).
  // Bước 1: tồn tổng + nhật ký ADJUSTMENT (transaction). Bước 2: áp PHẦN CHÊNH vào lô (FIFO theo
  // openedAt — R2), ghi RT đúng số mới (lô về 0 thì gỡ khỏi RT), chốt tồn theo lô. Lỗi bước 2 không
  // làm hỏng bước 1. o = { newQty, oldQty, diff, reason, now }. Trả { remain, lotError }.
  async function prepAdjustStock(p, o) {
    const { newQty, oldQty, diff, reason, now } = o;
      // 1. Tồn tổng + nhật ký (transaction để không đè lẫn thao tác khác)
      C.hooks.stockChanged(p.id, 'prep');
      const prepRef = C.fstore.collection('prep_items_gieogieo').doc(p.id);
      const txRef = C.fstore.collection('prep_transactions_gieogieo').doc();
      await C.fstore.runTransaction(async t=>{
        const doc = await t.get(prepRef);
        if(!doc.exists) throw new Error('Bán thành phẩm không tồn tại (có thể vừa bị xoá)');
        t.update(prepRef, { currentStock: newQty, updatedAt: now });
        t.set(txRef, _st({
          prepId: p.id, prepCode: p.code||'', prepName: p.name||'', unit: p.unit||'',
          type: 'ADJUSTMENT', qty: diff, resultingStock: newQty,
          previousStock: oldQty, reason,
          note: 'Quản lý chỉnh tay tồn bán thành phẩm',
          createdAt: now, businessDate: C.businessDate(), source: 'management'
        }));
      });

      // 2. [FIX] Áp phần CHÊNH LỆCH (diff) vào lô, không rót lại TOÀN BỘ newQty theo
      // kiểu "cap-fill" như trước. Cách cũ luôn cố nhồi đầy lô CŨ nhất tới cap trước
      // rồi mới xét lô mới — bất kể lô cũ đó thực tế đã dùng bao nhiêu — nên hễ có
      // chênh lệch là lô cũ tự nhiên "đầy trở lại" còn lô mới bị đẩy về 0/'used_up'
      // dù chưa hề đụng tới. Đây chính là lỗi khiến lô nấu SAU lại bị báo dùng hết
      // TRƯỚC lô nấu trước đó khi Quản lý chỉnh tồn.
      // GIỜ: chỉ ĐỘNG vào đúng số lô cần để giải thích hết phần diff, các lô còn lại
      // giữ nguyên số đang có (không bị viết đè oan).
      //   - diff < 0 (giảm tồn / ghi hao hụt): trừ vào lô CŨ NHẤT trước — đúng
      //     nguyên tắc lô cũ dùng/hỏng trước.
      //   - diff > 0 (tăng tồn / khôi phục do lỡ trừ nhầm): cộng bù vào lô CŨ NHẤT
      //     trước, chỉ tràn sang lô mới hơn khi lô cũ đã về đúng sản lượng gốc
      //     (qtyInitial) — vì tình huống cần khôi phục thường là lô cũ bị ép nhầm.
      // Lỗi ở bước này KHÔNG được làm hỏng bước 1 đã xong — chỉ cảnh báo.
    let remain = 0;
    try{
        // Lấy CẢ lô 'used_up': khi nhân viên đếm nhầm số bé, POS tự đặt các lô về
        // qtyRemaining=0 + status='used_up'. Nếu chỉ lọc 'active' thì đúng những lô
        // cần khôi phục lại bị bỏ sót → chỉnh xong tổng vẫn không khớp các lô.
        // KHÔNG lấy 'expired': đó là lô đã bị bỏ có chủ đích (hết hạn / bấm "Bỏ hết"
        // kèm lý do), khôi phục lại là làm sống lại hàng đã đổ đi.
        // [E3 — R2] FIFO theo openedAt (RT — nguồn thật của lô đang mở, B3) như POS; lô không còn
        // trên RT thì lấy openedAt/finishedAt đã lưu trên lô.
        const rtLo = (await _ueActiveUnitsRef(p.id).once('value')).val() || {};
        const moc = b => (rtLo[b.id] && Number(rtLo[b.id].openedAt)) || Date.parse(b.openedAt || b.finishedAt || '') || 0;
        const batches = (await C.af.loadPrepBatches(500))
          .filter(b=>b.prepId===p.id && (b.status==='active' || b.status==='used_up'))
          .sort((a,b)=>moc(a)-moc(b));

        const jobs = [];
        const touched = [];   // lô vừa đổi số — phải ghi cả RT (nguồn thật của lô đang mở)
        remain = Math.abs(diff);

        if(diff < 0){
          // Giảm tồn: trừ dần vào lô CŨ NHẤT trước, chỉ tới khi giải thích đủ phần
          // giảm — không đụng các lô chưa cần tới.
          for(const b of batches){
            if(remain <= 0.0001) break;
            const cur = Number(b.qtyRemaining)||0;
            if(cur <= 0) continue;
            const take = Math.min(cur, remain);
            const left = Math.round((cur - take)*100)/100;
            remain -= take;
            jobs.push(C.fstore.collection('prep_batches_gieogieo').doc(b.id).update({
              qtyRemaining: left, unitBase: left,
              ...(left<=0 ? {status:'used_up', usedUpAt:now} : {status:'active'})
            }));
            touched.push({ b, qty: left });
          }
        } else {
          // Tăng tồn: cộng bù vào lô CŨ NHẤT trước, giới hạn ở sản lượng gốc
          // (qtyInitial) của từng lô — không cho vượt quá lượng đã thực nấu ra.
          for(const b of batches){
            if(remain <= 0.0001) break;
            const cur = Number(b.qtyRemaining)||0;
            const cap = Number(b.qtyInitial) || cur;
            const room = Math.max(0, cap - cur);
            if(room <= 0) continue;
            const add = Math.min(room, remain);
            const next = Math.round((cur + add)*100)/100;
            remain -= add;
            jobs.push(C.fstore.collection('prep_batches_gieogieo').doc(b.id).update({
              qtyRemaining: next, unitBase: next, status: 'active'
            }));
            touched.push({ b, qty: next });
          }
        }

        await Promise.all(jobs);
        // [UNIT ENGINE] Trước đây chỉ sửa qtyRemaining — RT giữ số cũ, lượt tính lại kế tiếp bên
        // POS ghi đè tồn về số cũ. Ghi RT đúng số mới (lô về 0 thì gỡ khỏi RT) rồi chốt theo lô.
        await Promise.all(touched.map(({b, qty}) => qty > 0
          ? _ueActiveUnitsRef(p.id, true).child(b.id).transaction(cur => ({
              code: (cur && cur.code) || b.batchCode || '', itemName: (cur && cur.itemName) || b.prepName || '',
              unit: (cur && cur.unit) || b.unit || '', capacity: (cur && cur.capacity) || Number(b.qtyInitial) || qty,
              openedAt: (cur && cur.openedAt) || C.now(), unitBase: qty }))
          : _ueActiveUnitsRef(p.id).child(b.id).remove()));
        await recomputePrepStock(p.id);
    }catch(err){
      console.warn('Phân bổ lại lô thất bại (tồn tổng ĐÃ chỉnh xong):', err);
      return { remain: 0, lotError: true };
    }
    return { remain, lotError: false };
  }

  // [E4.9 — lifecycle.fixReceipt] Sửa phiếu nhận ghi thừa/thiếu — chép khối ghi của fixRecWizApply
  // (quanlygieo.html). Sửa tem (huỷ tem thừa / sửa dung tích lô), dòng sổ RECEIVING (sửa qty TẠI CHỖ —
  // 2.5 — kèm vết amendments[]) và tồn trong CÙNG một transaction; lô đang mở thì trừ phần thừa trong RT;
  // chốt tồn theo mã. o = { l, huy, theoLo, tem, thua, baseDung, daGhi, soDung, donVi, lyDoNguoiDung }.
  // Trả { nowISO, lyDo, ledgerIds }.
  // [E4] Kiểm kê BTP cuối ca — ghi cho MỘT dòng BTP: lô (Firestore), RT, sổ prep_transactions,
  // cảnh báo lệch/đồng bộ RT, rồi suy tồn. Chép NGUYÊN VĂN từ vòng lặp của _submitPrepCountImpl (POS).
  // ctx: { now (ISO), staff:{fullName,id}, businessDate }. Trả { line, jobs:[{prepId, promise}] } —
  // prepId null = job phụ (cảnh báo). Hàm đồng bộ để thứ tự khởi chạy các lượt ghi y như bản cũ.
  function prepCountCommitLine(l, ctx) {
    const now = ctx.now, staffEmp = ctx.staff;
    const shiftState = { businessDate: ctx.businessDate };
    const lines = [], jobs = [];
    const pushJob = (prepId, p) => { jobs.push({ prepId, promise: p }); };
    const counted = Number(l.counted) || 0;
    const variance = counted - l.sysQty;   // âm = hụt so với hệ thống
    // Đóng/điều chỉnh từng lô. Lô 'cooking' KHÔNG đụng tới — nó chưa thành hàng,
    // để nguyên cho nhân viên hoàn thành, tránh mất dấu mẻ đang nấu dở.
    //
    // [FIX] TRƯỚC ĐÂY: rót số "counted" (tổng) vào lô CŨ nhất trước, giới hạn ở
    // qtyRemaining hiện có của mỗi lô → nếu lô cũ lỡ chưa được trừ đúng trong ngày
    // (vd deductPrepBatchesFIFO lỗi âm thầm), thuật toán này vẫn "giữ" lô cũ ở mức
    // cao, đẩy hết phần hụt sang lô MỚI — biến lô mới nấu, chưa hề dùng, thành
    // "đã dùng hết" trên hệ thống. Đây chính là lỗi khiến lô nấu sau lại báo hết
    // trước lô nấu trước.
    // GIỜ: dùng ĐÚNG số nhân viên đã xác nhận cho TỪNG LÔ (l.batchQty, nhập theo
    // tem thật hoặc bấm "Hết / không thấy tem") — không suy luận/phân bổ lại gì
    // nữa. Với dòng chỉ có 1 lô, số đó chính là l.counted.
    // [FIX ĐỔ BỎ = 0đ] Gom lại ĐÚNG số đã đổ đi thật, lấy từ qtyRemaining của
    // các lô bị huỷ — KHÔNG lấy từ chênh lệch currentStock (xem lý do ở khối
    // ghi ledger bên dưới).
    let discardedQty = 0;
    let discardReason = '';
    let conLaiThucTe = 0;   // tổng qtyRemaining của các lô SAU thao tác này
    // [MỚI] Đúng những lô BỊ ĐÁNH DẤU HẾT trong lượt này (used_up/expired) — gắn vào cảnh
    // báo lệch đếm bên dưới, để Quản lý biết ĐÍCH DANH lô nào chứ không phải chỉ tên
    // nguyên liệu. Trước đây alert không lưu batchId nào — muốn điều chỉnh lại phải đoán
    // qua mốc thời gian trùng khớp (usedUpAt/expiredAt == alert.createdAt), dễ sai nếu
    // trùng giây với một lượt khác. Giờ ghi thẳng, khỏi phải đoán.
    const affectedBatches = [];
    const activeBatches = l.activeBatches;
    // [BUG "Kiểm kê BTP cuối ca bypass unitBase/RT" — FIX] Trước đây chỉ ghi qtyRemaining/status
    // trên Firestore, không đụng unitBase (bản sao) lẫn RT (nguồn thật phần đang mở) — kiểm kê
    // là kiểm THẬT, phải ghi thẳng vào Unit Engine như mọi biến động khác, không đứng ngoài.
    // Gom job RT riêng theo từng prep item để biết CHẮC đã đồng bộ xong mới cho phép suy
    // currentStock từ tổng unit; đồng bộ lỗi thì rơi về tin thẳng tonSauDem như trước giờ.
    const rtJobsOfItem = [];
    for (const b of activeBatches) {
      const isExpired = b.shelfLifeType === 'endOfDay' || (b.expiresAt && new Date(b.expiresAt) <= new Date(now || C.now()));
      if (l.discardAll || isExpired) {
        discardedQty += Math.max(0, Number(b.qtyRemaining) || 0);
        if (!discardReason) discardReason = l.discardAll ? 'Nhân viên bỏ hết cuối ngày' : 'Quá hạn sử dụng';
        pushJob(l.prepId, C.fstore.collection('prep_batches_gieogieo').doc(b.id).update({
          qtyRemaining: 0, unitBase: 0, status: 'expired', expiredAt: now,
          expiredReason: l.discardAll ? 'Nhân viên bỏ hết cuối ngày' : 'Quá hạn sử dụng'
        }));
        affectedBatches.push({
          id: b.id, code: b.batchCode || '',
          qtyBefore: round2(Math.max(0, Number(b.qtyRemaining) || 0)),
          qtyAfter: 0, closed: true, statusAfter: 'expired',
          closeReason: l.discardAll ? 'discard_all' : 'expired'
        });
        // [BUG "kiểm kê BTP: RT lỗi vẫn để Firestore đi trước" — FIX] Thử lại vài lần (mạng
        // chập chờn qua khỏi) trước khi chấp nhận là lỗi thật — RT sai sau kiểm kê là một quả
        // bom hẹn giờ: BẤT KỲ recompute nào sau đó (kể cả từ một nghiệp vụ hoàn toàn khác của
        // CÙNG món) sẽ đọc trúng số RT cũ và ghi đè currentStock quay lại số trước kiểm kê,
        // xoá sạch kết quả đếm thật vừa xác nhận.
        rtJobsOfItem.push({ batchId: b.id, stillActive: false, promise: _ueRetryAsync(() => _ueActiveUnitsRef(l.prepId).child(b.id).remove()) });
        continue;
      }
      // perBatch: lấy đúng số nhân viên nhập cho lô này. Dòng 1-lô: dùng thẳng
      // "counted" (đã bằng số nhập ở ô duy nhất của dòng đó).
      const take = round2(Math.max(0, l.perBatch ? (Number(l.batchQty[b.id]) || 0) : counted));
      conLaiThucTe += take;
      // [MỚI] Bảng kê cân của ĐÚNG lô này: dòng 1 lô dùng l.weighings (số cân đó
      // chính là số của lô duy nhất), dòng nhiều lô dùng bảng kê riêng từng lô.
      const wLo = l.perBatch ? (l.batchWeighings[b.id] || []) : (l.weighings || []);
      pushJob(l.prepId, C.fstore.collection('prep_batches_gieogieo').doc(b.id).update({
        qtyRemaining: take, unitBase: take,
        ...(wLo.length ? { countWeighMethod: 'vessel', countWeighings: wLo, countWeighedAt: now } : {}),
        ...(take <= 0 ? { status: 'used_up', usedUpAt: now } : {})
      }));
      // [MỚI] Luôn ghi lại lô này vào affectedBatches — kể cả khi KHÔNG bị đóng (take>0).
      // Trước đây chỉ ghi khi take<=0 (lô bị đóng hẳn), vì lúc đó Quản lý chỉ cần biết để
      // RESTORE. Giờ cảnh báo lệch đếm cần điều chỉnh được CẢ CHIỀU DƯ (nhân viên đếm
      // nhiều hơn hệ thống, gõ nhầm số — lô vẫn 'active', KHÔNG bị đóng) nên phải biết
      // đích danh lô nào vừa bị sửa qtyRemaining, sửa thành bao nhiêu — không có field
      // này thì Quản lý không có cách nào tự động điều chỉnh lại, phải tự mò vào Kho sửa tay.
      affectedBatches.push({
        id: b.id, code: b.batchCode || '',
        qtyBefore: round2(Math.max(0, Number(b.qtyRemaining) || 0)),
        qtyAfter: take, closed: take <= 0,
        statusAfter: take <= 0 ? 'used_up' : 'active'
      });
      // Đếm cuối ca là số THẬT vừa xác nhận — ghi ĐÈ thẳng vào RT (không phải cộng/trừ delta),
      // tạo node nếu vì lý do gì đó chưa từng có (vd onOpen lúc nấu mẻ từng lỗi). Thử lại vài
      // lần trước khi chấp nhận lỗi — cùng lý do ở trên.
      rtJobsOfItem.push({
        batchId: b.id, stillActive: take > 0,
        promise: _ueRetryAsync(() => _ueActiveUnitsRef(l.prepId, true).child(b.id).transaction(cur => ({
          code: (cur && cur.code) || b.batchCode || '', itemName: (cur && cur.itemName) || l.prepName || '',
          unit: (cur && cur.unit) || l.unit || '', capacity: (cur && cur.capacity) || Number(b.qtyInitial) || take,
          openedAt: (cur && cur.openedAt) || C.now(), unitBase: take
        })))
      });
    }
    discardedQty = round2(discardedQty);
    conLaiThucTe = round2(conLaiThucTe);
    // [FIX tồn ma] currentStock phải LUÔN bằng tổng qtyRemaining của các lô — đó
    // là bất biến mà toàn bộ cơ chế trừ FIFO dựa vào. Bản cũ gán thẳng
    // currentStock = counted kể cả khi vừa huỷ sạch mọi lô: nhân viên gõ "còn
    // 300" cho một loại hạn-cuối-ngày thì 300g đó ở lại sổ mà KHÔNG có lô nào
    // đỡ, sáng hôm sau hệ thống tưởng còn hàng và tính sai lượng cần nấu.
    const tonSauDem = conLaiThucTe;
    const lechVoiSoDem = round2(counted - tonSauDem);

    // [NEW] Gửi CẢNH BÁO cho Quản lý khi lệch vượt ngưỡng.
    //
    // Trước đây chênh lệch chỉ được ghi âm thầm vào ledger (type WASTE) và trường
    // varianceQty — không có cảnh báo nào nổi lên, nên Quản lý KHÔNG BAO GIỜ biết
    // nhân viên vừa ghi đè tồn kho bằng một con số sai. Đây là lỗ hổng nghiêm trọng
    // vì màn này ghi đè THẲNG currentStock, khác kiểm kê thường (có luồng duyệt).
    // Bỏ qua khi "Bỏ hết" — đó là hành động CÓ CHỦ ĐÍCH đã ghi rõ lý do, không phải
    // nghi vấn đếm sai; và bỏ qua khi hệ thống vốn đã 0 (không có gì để so).
    // [SỬA] Chuyển xuống đây (sau vòng lặp lô) để đính kèm được affectedBatches —
    // trước đây tạo TRƯỚC vòng lặp nên alert không biết lô nào vừa bị đánh dấu hết.
    if (!l.discardAll && l.sysQty > 0 && C.af.handoverIsOverThreshold(variance, l.sysQty)) {
      const variancePct = Math.round((variance / l.sysQty) * 1000) / 10;
      pushJob(null, C.fstore.collection('alerts_gieogieo').add(_st({
        type: 'prep_count_variance',
        // Hụt (âm) nguy hiểm hơn dư: có thể là thất thoát thật hoặc gõ nhầm làm mất
        // hàng khỏi sổ sách. Dư thì thường chỉ là đếm/nhập sai.
        severity: variance < 0 ? 'danger' : 'warning',
        businessDate: shiftState.businessDate, createdAt: now,
        title: `Lệch đếm bán thành phẩm — ${l.prepName || ''}`,
        prepId: l.prepId, itemName: l.prepName || '', unit: l.unit || '',
        systemQty: l.sysQty, countedQty: counted, varianceQty: variance, variancePct,
        staff: staffEmp.fullName, staffEmployeeId: staffEmp.id,
        // Gồm cả lô khớp, lô thiếu/dư và lô về 0 để Quản lý đối chiếu từng mã.
        affectedBatches,
        status: 'new'
      })));
    }

    lines.push({
      prepId: l.prepId, prepName: l.prepName, unit: l.unit,
      countedQty: counted, systemQty: l.sysQty, varianceQty: variance, countedAt: now,
      discardAll: !!l.discardAll, discardedQty, closingQty: tonSauDem,
      // [MỚI] Đếm bằng cân trừ bì hay gõ tay. Quản lý nhìn dòng lệch là biết ngay
      // nên nghi số đếm hay nghi hao hụt thật.
      weighMethod: (l.perBatch
        ? l.activeBatches.some(b => (l.batchWeighings[b.id] || []).length)
        : (l.weighings || []).length) ? 'vessel' : 'manual',
      // Nhân viên gõ "còn X" nhưng lô đó bị huỷ hết (hạn cuối ngày) → X không
      // được giữ lại. Ghi ra để Quản lý thấy, thay vì âm thầm bỏ đi.
      ...(lechVoiSoDem ? { countedIgnoredQty: lechVoiSoDem } : {})
    });


    // Đồng bộ currentStock về ĐÚNG số đếm thật + ghi vết vào ledger.
    //
    // [FIX — vì sao "bỏ hết" mà app Quản lý báo waste 0đ]
    // Bản cũ ghi ĐÚNG MỘT dòng, type WASTE, qty = counted − currentStock, và
    // KHÔNG có field totalCost. Hai lỗi cộng lại thành waste = 0:
    //
    //   1) THIẾU totalCost. computeLedgerRealMetrics() bên Quản lý cộng waste
    //      bán thành phẩm bằng Σ|totalCost| (cố ý dùng giá tại thời điểm huỷ chứ
    //      không nhân lại theo giá hiện tại). Không có field đó thì mỗi dòng
    //      đóng góp 0đ — đổ bao nhiêu cũng ra 0.
    //   2) LẤY SAI SỐ LƯỢNG. currentStock là bộ đếm chạy song song, hay lệch so
    //      với tổng qtyRemaining của các lô (FIFO trừ hụt, sửa tay, lỗi mạng...).
    //      Nếu nó đã về 0 từ trước thì diff = 0 → KHÔNG ghi dòng nào, đổ cả nồi
    //      trân châu vẫn không để lại vết gì.
    //
    // GIỜ tách bạch 2 việc vốn khác hẳn nhau, mỗi việc một dòng ledger:
    //   · WASTE      = hàng ĐỔ ĐI THẬT (bỏ hết / hết hạn), số lượng lấy từ
    //                  qtyRemaining của chính các lô vừa huỷ. Đây là tiền mất thật.
    //   · ADJUSTMENT = phần sổ sách lệch còn lại KHÔNG giải thích được bằng việc
    //                  đổ bỏ (đếm sai, FIFO trừ hụt...). Là sai số ghi chép, không
    //                  phải hao hụt — gộp chung vào waste sẽ thổi phồng con số và
    //                  làm mất ý nghĩa của chỉ tiêu waste.
    // Cộng lại 2 dòng vẫn đưa currentStock về đúng `counted`, không lệch sổ.
    pushJob(l.prepId, (async () => {
      // Chờ RT của TẤT CẢ lô thuộc item này xong TRƯỚC khi quyết định có suy currentStock từ
      // tổng unit hay không — thiếu bước chờ này thì recompute có thể chạy trước khi RT kịp
      // cập nhật, đọc trúng số cũ.
      const rtResults = await Promise.allSettled(rtJobsOfItem.map(j => j.promise));
      const rtAllOk = rtResults.every(r => r.status === 'fulfilled');
      // [BUG "kiểm kê RT lỗi vẫn bị recompute sau ghi đè lại số cũ" — FIX] Trước đây chỉ CẢNH
      // BÁO khi RT lỗi rồi thôi — không có gì thật sự chặn được lượt Unit Engine TIẾP THEO (của
      // CHÍNH món này, có thể do một nghiệp vụ hoàn toàn khác kích hoạt) đọc trúng RT cũ và ghi
      // đè currentStock lùi lại. Giờ đánh dấu ĐÚNG từng lô có RT lỗi bằng `_ueRtStale:true` trên
      // Firestore — _ueRecomputeCurrentStock() sẽ tự biết bỏ qua số RT (cũ) của riêng lô đó, dùng
      // số Firestore (mới, đúng) thay thế, ở BẤT KỲ lượt suy tồn nào sau này chứ không riêng gì
      // lượt kiểm kê này. Lô nào RT ghi đúng thì gỡ cờ (phòng khi bị đánh dấu từ một lượt trước).
      await Promise.allSettled(rtJobsOfItem.map((j, i) => {
        if (!j.stillActive) return Promise.resolve(); // đã 'expired'/'used_up' — không nằm trong query recompute nữa, cờ vô nghĩa
        const ok = rtResults[i].status === 'fulfilled';
        return C.fstore.collection('prep_batches_gieogieo').doc(j.batchId).update({ _ueRtStale: !ok }).catch(() => {});
      }));
      if (!rtAllOk) {
        console.warn('[UnitEngine] đồng bộ RT lúc kiểm kê BTP cuối ca lỗi', l.prepId, rtResults.filter(r => r.status === 'rejected').map(r => r.reason));
        // Cảnh báo BỀN (không chỉ console.warn) — cho Quản lý biết cần theo dõi/đồng bộ lại thủ
        // công; bản thân số liệu đã được bảo vệ khỏi bị ghi đè nhờ `_ueRtStale` ở trên.
        C.fstore.collection('alerts_gieogieo').add(_st({
          type: 'stock_count_rt_sync_failed', severity: 'danger', status: 'new',
          businessDate: shiftState.businessDate, createdAt: new Date(C.now()).toISOString(),
          title: `Kiểm kê "${l.prepName || ''}" đã ghi Firestore nhưng đồng bộ RT lỗi`,
          prepId: l.prepId, itemName: l.prepName || '',
          note: 'currentStock đã ghi đúng số kiểm kê; lô lỗi đã được đánh dấu _ueRtStale để các lượt suy tồn sau không đọc nhầm số RT cũ. Vẫn nên kiểm tra lại lô này thủ công khi rảnh.'
        })).catch(err => console.warn('[UnitEngine] ghi cảnh báo stock_count_rt_sync_failed lỗi', l.prepId, err));
      }
      const prepRef = C.fstore.collection('prep_items_gieogieo').doc(l.prepId);
      const wasteRef = C.fstore.collection('prep_transactions_gieogieo').doc();
      const adjRef = C.fstore.collection('prep_transactions_gieogieo').doc();
      // [v4 duty] mốc đếm trước + số liệu cho hồ sơ vụ lệch (gán lại mỗi lần giao dịch chạy).
      let dutyPrev = null, dutyMeta = null, dutyAdjust = 0, dutyBook = 0;
      await C.fstore.runTransaction(async (t) => {
        const doc = await t.get(prepRef);
        if (!doc.exists) return;
        const d = doc.data();
        const cur = Number(d.currentStock) || 0;
        const gia = Number(d.costPerUnit) || 0;
        dutyPrev = d.lastCount || null; dutyMeta = { id: l.prepId, name: l.prepName || d.name || '', unit: l.unit || d.unit || '', costPerUnit: gia, batchYield: Number(d.batchYield) || 0 };
        const diff = tonSauDem - cur;
        // Phần lệch KHÔNG do đổ bỏ. VD sổ đã về 0 từ trước, đếm 0, đổ 100:
        // diff = 0 nhưng thực tế đổ 100 → adjust = +100 (sổ vốn thiếu 100 so
        // với hàng thật đang nằm trong lô), waste = −100. Tổng vẫn = 0.
        const adjust = round2(diff + discardedQty);
        const chung = {
          prepId: l.prepId, prepCode: d.code || '', prepName: l.prepName || '', unit: l.unit || '',
          staff: staffEmp.fullName, staffEmployeeId: staffEmp.id,
          createdAt: now, businessDate: shiftState.businessDate, source: 'pos'
        };
        // Cân cuối ca là số THẬT: khoản "âm chờ đối chiếu" (untrackedPendingDelta + lô âm) đã
        // được chụp ở prepShortageCollect (đối chiếu sau kiểm kê NL cuối ca) — đóng lại tại đây,
        // không dồn sang ngày sau.
        dutyAdjust = adjust; dutyBook = round2(cur - discardedQty);
        t.update(prepRef, { currentStock: tonSauDem, untrackedPendingDelta: 0, pendingShortage: 0, updatedAt: now,
          lastCount: { at: now, qty: tonSauDem, byId: staffEmp.id || '', by: staffEmp.fullName || '', businessDate: shiftState.businessDate, suspect: !!l.suspect, kind: 'close_count' } });
        if (discardedQty > 0) {
          t.set(wasteRef, _st({
            ...chung,
            type: 'WASTE', qty: -discardedQty, resultingStock: tonSauDem,
            // totalCost — field mà app Quản lý thực sự cộng. Không có nó thì
            // dòng waste này vô hình về mặt tiền.
            totalCost: round2(discardedQty * gia), costPerUnit: gia,
            reason: discardReason || 'Đổ bỏ cuối ngày',
            note: l.discardAll ? 'Bỏ hết cuối ngày (hết hạn/không dùng được)' : 'Lô quá hạn — huỷ khi đếm cuối ngày',
            fromPrepCount: true
          }));
        }
        if (adjust !== 0) {
          t.set(adjRef, _st({
            ...chung,
            type: 'ADJUSTMENT', qty: adjust, resultingStock: tonSauDem,
            totalCost: round2(Math.abs(adjust) * gia), costPerUnit: gia,
            note: 'Chênh lệch kiểm đếm cuối ngày (sổ sách vs đếm thật)',
            fromPrepCount: true
          }));
        }
      });
      // [v4 duty] Hồ sơ vụ lệch (và việc xác minh nếu số này nghi lệch). Lỗi ở đây KHÔNG làm hỏng lần đếm.
      if (dutyMeta) {
        try { await dutyOnCount({ prep: dutyMeta, prev: dutyPrev, now, by: { id: staffEmp.id, name: staffEmp.fullName }, count: tonSauDem, book: dutyBook, variance: dutyAdjust, businessDate: shiftState.businessDate, suspect: !!l.suspect, attempt1: l.attempt1 != null ? l.attempt1 : null }); }
        catch (err) { console.warn('[duty] ghi hồ sơ vụ lệch lỗi', l.prepId, err); }
      }
      // RT của mọi lô đã đúng số đếm — suy lại currentStock từ đó thay vì tin tonSauDem cộng
      // tay (2 số phải khớp nhau nếu RT đồng bộ đủ, nhưng suy từ unit mới là nguồn không thể
      // lệch tiếp ở lần Unit Engine chạy kế tiếp). RT lỗi thì giữ nguyên tonSauDem vừa ghi.
      if (rtAllOk) await _ueRecomputeCurrentStock(l.prepId, 'prep_batches_gieogieo').catch(() => {});
    })());
    return { line: lines[0], jobs };
  }

  // Phần RT của «sửa phiếu» (lô đang mở) không nằm được trong giao dịch Firestore: việc còn dở ghi trên phiếu (`choRT`),
  // đóng app giữa chừng thì lần mở sau làm nốt. Trừ có đánh dấu mã lần sửa nên chạy bao nhiêu lần cũng chỉ trừ một.
  async function lifecycleFixReceiptResume(recId) {
    const recRef = C.fstore.collection('receiving_records_gieogieo').doc(recId);
    const d = await recRef.get();
    const v = d.exists && d.data().choRT;
    if(!v) return false;
    const dau = String(v.op).replace(/[.#$\[\]\/]/g,'_');
    const kq = await _ueActiveUnitsRef(v.itemId).child(v.containerId).transaction(cur=>{
      if(cur===null) return null;
      if(cur.fixOps && cur.fixOps[dau]) return cur;
      cur.unitBase = Math.round(((Number(cur.unitBase)||0) - v.thua)*100)/100;
      cur.capacity = v.baseDung;
      cur.fixOps = { ...(cur.fixOps||{}), [dau]: true };
      return cur;
    });
    const moi = kq && kq.snapshot && kq.snapshot.val();
    if(moi) await C.fstore.collection(CTN_COLL).doc(v.containerId).update({ unitBase: Number(moi.unitBase)||0 });
    // [TEM = SỰ THẬT] chốt tồn theo tổng mã trước khi gỡ việc dở.
    const itFix = (C.getItems()||[]).find(x=>x.id===v.itemId);
    if(isTemTrackedNL(itFix)) await recomputeTemStock(v.itemId);
    await C.fstore.runTransaction(async t=>{
      const x = await t.get(recRef);
      if(x.exists && x.data().choRT && x.data().choRT.op === v.op) t.update(recRef, { choRT: C.FieldValue.delete() });
    });
    return true;
  }
  async function lifecycleFixReceipt(recId, o) {
    const { l, huy, theoLo, tem, thua, baseDung, lyDoNguoiDung } = o;
    // [NL-RECON] Sửa phiếu nhận có thể đổi tem trước khi sửa currentStock.
    // Dừng ngay từ đầu nếu mã này đang được đối chiếu trong mẻ chế biến.
    const prepLock=await C.fstore.collection('prep_ingredient_locks_gieogieo').doc(l.itemId).get();
    const prepRt=await _ueActiveUnitsRef(l.itemId).child('__prepLock').once('value');
    if(prepLock.exists||prepRt.val())throw new Error('NL đang chờ cân của mẻ — chốt mẻ trước khi sửa phiếu nhận');
    const nowISO = new Date(C.now()).toISOString();
    const lyDo = `Sửa phiếu nhận ghi ${thua>0?'thừa':'thiếu'}: ${C.af.fmtNum(o.daGhi,2)} → ${C.af.fmtNum(o.soDung,2)} ${o.donVi} · ${lyDoNguoiDung}`;

    // 1) Sửa tem, dòng ledger RECEIVING và tồn kho trong CÙNG một transaction, để không bao giờ
    //    tồn tại trạng thái "đã trừ tồn nhưng sổ vẫn ghi 30" hay ngược lại.
    // Bám theo dòng nhập GỐC (dòng đã sửa vẫn sửa tiếp được). Đọc lỗi thì dừng — không sửa tồn mà bỏ sổ.
    const dongNhap = (await C.fstore.collection('stock_transactions_gieogieo').where('referenceId','==',recId).get())
      .docs.filter(d=>{ const t=d.data(); return t.type==='RECEIVING' && t.itemId===l.itemId && !t.reversal; });
    // Cùng NL nhiều dòng trên phiếu → chỉ sửa dòng đang mang đúng số của dòng được chọn.
    const trung = dongNhap.filter(d=>Math.abs((Number(d.data().qty)||0) - Number(o.daGhiBase)) < 1e-9);
    const dongLedger = trung.length ? [trung[0]] : dongNhap;
    const recRef = C.fstore.collection('receiving_records_gieogieo').doc(recId);
    let daLam = false;
    await lifecycleFixReceiptResume(recId);   // lần sửa trước còn dở thì làm nốt đã
    C.af.memoDropItems();
    const itemRef = C.fstore.collection('inventory_items_gieogieo').doc(l.itemId);
    await C.fstore.runTransaction(async t=>{
      const lock=await t.get(C.fstore.collection('prep_ingredient_locks_gieogieo').doc(l.itemId));
      if(lock.exists)throw new Error('NL đang chờ cân của mẻ — chốt mẻ trước khi sửa phiếu nhận');
      // Phiếu là chốt: lần sửa này đã ghi rồi (thử lại) thì không động gì nữa; phiếu đổi ở nơi khác thì dừng.
      const recDoc = await t.get(recRef);
      if(!recDoc.exists) throw new Error('Không thấy phiếu nhận — tải lại.');
      const rec = recDoc.data(), lanSua = rec.corrections || [];
      daLam = lanSua.some(b=>b.op === o.op);
      if(daLam) return;
      if(lanSua.length !== o.lanSua || !(rec.lines||[]).some(x=>x.itemId===l.itemId && Number(x.qtyGoodBase)===o.daGhiBase))
        throw new Error('Phiếu vừa được sửa ở nơi khác — đóng rồi mở lại để xem số mới.');
      const doc = await t.get(itemRef);
      if(!doc.exists) throw new Error('Nguyên liệu không tồn tại');
      // Danh sách tem được chụp lúc mở màn; quầy có thể đã mở / dùng / huỷ sau đó. Đọc lại trong chính giao dịch,
      // TRƯỚC mọi lệnh ghi: tem sắp huỷ phải còn nguyên, lô sắp sửa phải y như đã thấy, số tem còn sống không đổi.
      const conSong = s => s==='sealed' || s==='open';
      const temMoi = await Promise.all(tem.map(x=>t.get(C.fstore.collection(CTN_COLL).doc(x.id))));
      const doiTem = tem.some((x,i)=>{
        const m = temMoi[i].exists ? temMoi[i].data() : null;
        if(!m || conSong(m.status)!==conSong(x.status) || m.receiveRefId!==x.receiveRefId) return true;
        if(huy.some(h=>h.id===x.id)) return m.status!=='sealed' || !!m.openedAt;
        return !!theoLo && i===0 && (m.status!==x.status || Number(m.baseQty)!==Number(x.baseQty));
      });
      if(doiTem) throw Object.assign(new Error('Tem của phiếu này vừa đổi ở quầy (đã mở, dùng hoặc huỷ) — mở lại phiếu để xem số mới rồi xác nhận lại.'), { temDoi: true });
      const cur = Number(doc.data().currentStock)||0;
      // Đơn đặt hàng hạ số «đã nhận» trong CÙNG giao dịch: tắt app giữa chừng không để đơn lệch với phiếu.
      const poRef = rec.poId ? C.fstore.collection('purchase_orders_gieogieo').doc(rec.poId) : null;
      const poDoc = poRef ? await t.get(poRef) : null;
      let daDoiDong = false;
      const lines = (rec.lines||[]).map(x=>{
        if(daDoiDong || x.itemId!==l.itemId || Number(x.qtyGoodBase)!==o.daGhiBase) return x;
        daDoiDong = true;
        // Giữ con số GỐC của lần nhận đầu tiên, không để lần sửa thứ hai đè mất nó.
        return {...x, qtyGoodBase: baseDung, qtyGoodBaseOriginal: x.qtyGoodBaseOriginal != null ? x.qtyGoodBaseOriginal : o.daGhiBase, correctNote: lyDo};
      });
      const buocMoi = { ...o.buoc, op: o.op, at: nowISO, ledgerTxIds: dongLedger.map(d=>d.id) };
      t.update(recRef, {
        lines, correctedAt: nowISO, correctedBy:'management', correctReason: lyDo,
        corrections: lanSua.concat([buocMoi]),
        ...(theoLo && tem.length && tem[0].status==='open' && thua ? { choRT: { op: o.op, containerId: tem[0].id, itemId: l.itemId, thua, baseDung } } : {})
      });
      if(poDoc && poDoc.exists){
        const po = poDoc.data();
        const dongPo = (po.lines||[]).map(x=> x.itemId!==l.itemId ? x : {...x, receivedGoodBase: Math.max(0, (Number(x.receivedGoodBase)||0) - thua)});
        const duNhan = dongPo.every(x => (Number(x.receivedGoodBase)||0) >= (Number(x.qtyExpectedBase)||0));
        const coNhan = dongPo.some(x => (Number(x.receivedGoodBase)||0) > 0);
        // Đơn đã huỷ thì để yên trạng thái — sửa số không được hồi sinh một đơn đã đóng.
        t.update(poRef, { lines: dongPo, status: po.status === 'cancelled' ? po.status : (duNhan ? 'received' : (coNhan ? 'partial' : 'pending')),
          corrections: (po.corrections||[]).concat([buocMoi]), updatedAt: nowISO });
      }
      if(huy.length)huy.forEach(x=>t.update(C.fstore.collection(CTN_COLL).doc(x.id), {
        status:'voided',voidedAt:nowISO,voidedBy:'management',voidReason:lyDo,needsReview:false
      }));
      else if(theoLo&&tem.length)t.update(C.fstore.collection(CTN_COLL).doc(tem[0].id),{
        baseQtyOriginal:Number(tem[0].baseQty)||0,baseQty:baseDung,
        correctedAt:nowISO,correctedBy:'management',correctReason:lyDo
      });
      t.update(itemRef, {currentStock: cur - thua, updatedAt: nowISO});
      dongLedger.forEach(d=>{
        const cu = d.data();
        t.update(d.ref, {
          qty: baseDung,
          correctedFromQty: cu.correctedFromQty != null ? Number(cu.correctedFromQty) : Number(cu.qty)||0,
          correctedAt: nowISO, correctedBy:'management', correctReason: lyDo,
          // Số "còn lại sau giao dịch" chụp lúc đó nay không còn đúng nữa. Để null thay vì
          // một con số sai — màn lịch sử kho tự bỏ dòng "còn lại" khi gặp null.
          resultingStock: null,
          note: `[ĐÃ SỬA] ${lyDo} · ` + (cu.note||''),
          // [E4.9 — ledger.amend] vết sửa số lượng tại chỗ: trước/sau, lý do, ai, lúc (chỉ thêm).
          amendments: C.FieldValue.arrayUnion({ at: nowISO, by: 'management', reason: lyDo,
            before: { qty: Number(cu.qty)||0, resultingStock: cu.resultingStock ?? null }, after: { qty: baseDung, resultingStock: null } })
        });
      });
    });

    // Hàng theo LÔ mà lô đó đang MỞ: RT vẫn giữ số cũ — trừ đúng phần ghi thừa (việc dở ghi trên phiếu ở trên).
    await lifecycleFixReceiptResume(recId);
    // [TEM = SỰ THẬT] Tem vừa huỷ/sửa dung tích → chốt tồn theo tổng mã.
    const itFix = (C.getItems()||[]).find(x=>x.id===l.itemId);
    if(isTemTrackedNL(itFix)) await recomputeTemStock(l.itemId).catch(err=>console.warn('[Tem] chốt tồn theo mã lỗi', err));
    return { nowISO, lyDo, daLam, ledgerIds: dongLedger.map(d => d.id) };
  }

  // ════════════════════════ E2 — CHÚ THÍCH / SỬA SỔ / FIFO (API mới) ════════════════════════
  // Lỗi có mã (3.5). Nơi gọi đọc err.code; message tiếng Việt để hiện thẳng cho người dùng.
  function UnitEngineError(code, message, meta) {
    const e = new Error(message || code); e.name = 'UnitEngineError'; e.code = code; if (meta) e.meta = meta; return e;
  }
  // Danh sách trường CHÚ THÍCH được phép ghi từ ngoài engine (3.9) — chốt từ code ở E0:
  //  tem   : markStockLabelsPrinted, markOpenLabelStuck, confirmOpenLabelStuck (POS), ctnMarkReviewed (QL)
  //  lô    : prepBatchExtendExpiryCore (QL)
  //  sổ    : wasteAssignSave, thangKetDuyetSuKien (QL), _voidBackfillConsumptionPOS (POS)
  // Trường số lượng/trạng thái (unitBase, qty, type, status…) KHÔNG nằm đây → FIELD_NOT_ANNOTATABLE.
  const ANNOTATABLE = {
    containers: ['labelPrinted', 'labelPrintedAt', 'openLabelPrinted', 'openLabelPrintedAt', 'needsReview', 'reviewedAt', 'reviewedBy', 'note', 'expiresAt', 'expiryExtensions'],
    batches: ['expiresAt', 'needsReview', 'reviewedAt', 'reviewedBy', 'note', 'expiryExtensions'],
    ledger: ['responsibility', 'responsibilityOriginal', 'responsibilityHistory', 'needsReview', 'reviewedAt', 'reviewedBy', 'voided', 'voidedAt', 'voidedReason', 'note',
      'substitutionQty', 'substitutionReconId', 'substitutionFor',
      'entryErrorConfirmed', 'entryErrorQty', 'entryErrorFoundInBatch', 'entryErrorCorrectedBy', 'entryErrorCorrectedById', 'entryErrorAt',
      'autoReview', 'absorbedIntoContainerId', 'absorbedAt', 'absorbedAllocations'],
    anomalies: ['status', 'reconId', 'resolvedAt', 'resolvedBy', 'resolution', 'resolutionNote', 'note', 'absorbedBy', 'absorbedQty', 'absorbedAt', 'absorbSkippedBy', 'absorbSkippedAt']
  };
  function _checkAnnotate(kind, fields) {
    const ok = ANNOTATABLE[kind];
    for (const k of Object.keys(fields || {})) {
      if (!ok.includes(String(k).split('.')[0])) throw UnitEngineError('FIELD_NOT_ANNOTATABLE', 'Trường "' + k + '" không được sửa qua chú thích (' + kind + ')', { field: k });
    }
  }
  function _ledgerColl(kind) { return kind === 'prep' ? 'prep_transactions_gieogieo' : 'stock_transactions_gieogieo'; }
  async function containersAnnotate(id, fields) { _checkAnnotate('containers', fields); await C.fstore.collection(STOCK_CONTAINERS_COLL).doc(id).update(fields); if ('expiresAt' in fields) await _hanGhi(id, false); }
  async function batchesAnnotate(id, fields) { _checkAnnotate('batches', fields); await C.fstore.collection('prep_batches_gieogieo').doc(id).update(fields); if ('expiresAt' in fields) await _hanGhi(id, true); }
  // [Review lần 8] Gia hạn và «Đã dán» đi qua transaction. `da` = hồ sơ mà người bấm đang NHÌN THẤY: máy khác vừa gia hạn
  // (hoặc đổi hạn) thì ném EXPIRY_CHANGED kèm hồ sơ mới, để lớp gọi hỏi đúng quyền của lần gia hạn kế tiếp.
  const _hanRef = prep => id => C.fstore.collection(prep ? 'prep_batches_gieogieo' : STOCK_CONTAINERS_COLL).doc(id);
  async function _giaHan(prep, id, ext, da) {
    const ref = _hanRef(prep)(id), moi = { id: 'gh' + C.now().toString(36) + Math.random().toString(36).slice(2, 8), ...ext };
    const kq = await C.fstore.runTransaction(async t => {
      const d = await t.get(ref); if (!d.exists) throw UnitEngineError('NOT_FOUND', prep ? 'Lô không còn tồn tại' : 'Mã không còn tồn tại');
      const x = d.data(), ds = x.expiryExtensions || [];
      if (ds.length !== ((da && da.expiryExtensions) || []).length || (x.expiresAt || null) !== ((da && da.expiresAt) || null))
        throw UnitEngineError('EXPIRY_CHANGED', 'Hạn vừa được đổi ở máy khác', { doc: { ...x, id } });
      const sau = { expiresAt: moi.to, expiryExtensions: [...ds, moi] }; t.update(ref, sau); return sau;
    });
    await _hanGhi(id, prep); return kq;
  }
  // Đánh dấu đã dán ĐÚNG lần gia hạn của tem vừa dán; lần gia hạn sau đó (nếu có) vẫn còn chờ dán.
  async function _danTem(prep, id, lan, dau) {
    const ref = _hanRef(prep)(id), khoa = e => e.id || e.at + '|' + e.to;
    return C.fstore.runTransaction(async t => {
      const d = await t.get(ref), ds = (d.exists && d.data().expiryExtensions || []).slice();
      const i = lan ? ds.findIndex(e => khoa(e) === khoa(lan)) : -1;
      if (i < 0 || ds[i].dan !== false) return ds;
      ds[i] = { ...ds[i], ...dau, dan: true }; t.update(ref, { expiryExtensions: ds }); return ds;
    });
  }
  // opts.kind: 'stock' (mặc định) | 'prep' — hoặc opts.coll truyền thẳng tên collection sổ.
  async function ledgerAnnotate(txId, fields, opts) {
    _checkAnnotate('ledger', fields);
    const coll = (opts && opts.coll) || _ledgerColl(opts && opts.kind);
    if (coll !== 'stock_transactions_gieogieo' && coll !== 'prep_transactions_gieogieo') throw UnitEngineError('INVALID_QTY', 'Không phải collection sổ: ' + coll);
    await C.fstore.collection(coll).doc(txId).update(fields);
  }
  async function ledgerAnnotateAuto(txId,fields,opts) {
    _checkAnnotate('ledger',fields);
    if(!opts||!Number.isInteger(opts.expectedRevision))throw new Error('Cần phiên bản trách nhiệm');
    const ref=C.fstore.collection(_ledgerColl(opts.kind)).doc(txId);
    return C.fstore.runTransaction(async t=>{const sn=await t.get(ref);if(!sn.exists)return false;
      const d=sn.data(),r=d.responsibility||{};
      if(['assigned_by_manager','manual'].includes(r.status)||r.manual || (Number(r.revision)||0)!==opts.expectedRevision)return false;
      t.update(ref,Object.assign({},fields,{responsibility:Object.assign({},fields.responsibility||r,{revision:opts.expectedRevision+1,engineVersion:VERSION})}));return true;
    });
  }
  // [Engine2 23/10] Tự duyệt dòng sổ «Chờ quản lý duyệt» (lệch NL khi nấu mẻ BTP). Chỉ tắt cờ + ghi căn cứ autoReview,
  // không đổi số lượng / tiền / trách nhiệm. Bỏ qua (false) khi dòng đã được duyệt, đã huỷ hoặc có quyết định tay.
  async function ledgerAutoReview(txId,fields) {
    _checkAnnotate('ledger',fields);
    if(!fields||fields.needsReview!==false||!fields.reviewedBy||!fields.reviewedAt||!fields.autoReview)throw UnitEngineError('INVALID_QTY','Tự duyệt cần needsReview:false, reviewedAt, reviewedBy và autoReview');
    const ref=C.fstore.collection('stock_transactions_gieogieo').doc(txId);
    return C.fstore.runTransaction(async t=>{const sn=await t.get(ref);if(!sn.exists)return false;
      const d=sn.data(),r=d.responsibility||{};
      if(d.needsReview!==true||d.voided===true||['assigned_by_manager','manual'].includes(r.status)||r.manual)return false;
      t.update(ref,fields);return true;
    });
  }
  // Declared WASTE does not become a personal fault because somebody reported it.
  function dutyWasteDecision(row,evidence) {
    const d=row||{},e=evidence||{},manual=d.responsibility||{};
    if(['assigned_by_manager','manual'].includes(manual.status))return {state:'manual',confidence:'strong',allocations:[manual],rule:'MANUAL'};
    const person=e.admission&&e.admission.confirmed===true&&e.admission.at&&e.admission.byId===e.admission.employeeId&&e.admission.employeeId,verified=e.verified&&e.verified.confirmed===true&&e.verified.at&&e.verified.byId&&e.verified.byId!==e.verified.employeeId&&e.verified.employeeId;
    if(person||verified)return {state:'allocated',confidence:person?'strong':'medium',allocations:[{employeeId:person||verified}],rule:person?'EXPLICIT_ADMISSION':'SECOND_PERSON_VERIFIED'};
    return {state:d.reason||d.note?'recorded':'insufficient',confidence:'none',allocations:[],rule:'DECLARED_UNASSIGNED'};
  }
  async function anomalyResolve(id, fields) { _checkAnnotate('anomalies', fields); await C.fstore.collection(STOCK_ANOMALY_COLL).doc(id).update(fields); }
  // Sửa SỐ LƯỢNG / LOẠI của một dòng sổ đã có (2.5) — luôn lưu vết amendments[] {at, by, reason,
  // before, after}; trường cũ giữ nguyên nghĩa (6.6). Dùng trong transaction của nghiệp vụ gọi:
  //   ledgerAmendInTx(t, ref, dataĐãĐọc, patch, {reason, by})  — không tự đọc, không tự commit.
  const AMENDABLE = ['qty', 'type', 'resultingStock', 'reclassifiedFrom', 'reclassifiedToConsumptionQty', 'reclassifiedAt', 'reclassifiedBy', 'amendNote', 'note'];
  function ledgerAmendInTx(t, ref, data, patch, meta) {
    if (!meta || !meta.reason) throw UnitEngineError('INVALID_QTY', 'ledger.amend cần lý do');
    const before = {}, after = {};
    for (const [k, v] of Object.entries(patch)) {
      if (!AMENDABLE.includes(k)) throw UnitEngineError('FIELD_NOT_ANNOTATABLE', 'ledger.amend không sửa trường "' + k + '"', { field: k });
      before[k] = data && data[k] !== undefined ? data[k] : null; after[k] = v;
    }
    const entry = { at: new Date(C.now()).toISOString(), by: meta.by || '', reason: meta.reason, before, after };
    t.update(ref, Object.assign({}, patch, { amendments: C.FieldValue.arrayUnion(entry) }));
    return entry;
  }
  async function ledgerAmend(txId, patch, meta) {
    const ref = C.fstore.collection((meta && meta.coll) || _ledgerColl(meta && meta.kind)).doc(txId);
    return C.fstore.runTransaction(async t => {
      const d = await t.get(ref);
      if (!d.exists) throw UnitEngineError('LEDGER_UNKNOWN', 'Không có dòng sổ ' + txId);
      return ledgerAmendInTx(t, ref, d.data(), patch, meta);
    });
  }
  // FIFO — "tem cần xác nhận đã hết": tem NGUYÊN LIỆU đang mở mà unitBase ≤ 0 (bỏ qua nợ đã báo
  // hết và tem đang báo huỷ). Tính thuần từ ảnh chụp RT active_units_gieogieo (phần dữ liệu của
  // refreshFifoAlert — POS giữ listener + vẽ).
  function fifoPendingFromRt(rtRoot, nlIds) {
    const nl = nlIds instanceof Set ? nlIds : new Set(nlIds || []);
    const list = [];
    Object.entries(rtRoot || {}).forEach(([itemId, node]) => {
      if (!nl.has(itemId) || !node || typeof node !== 'object') return;
      Object.entries(node).forEach(([id, u]) => {
        if (id === '__prepLock' || !u || typeof u !== 'object' || u.finishedDebt || u.discardPending) return;
        if (!(Number(u.unitBase) <= 0)) return;
        list.push({ id, itemId, code: u.code || '', itemName: u.itemName || '', unit: u.unit || '',
          unitBase: Number(u.unitBase) || 0, status: 'open',
          openedAt: u.openedAt ? new Date(Number(u.openedAt)).toISOString() : '' });
      });
    });
    list.sort((a, b) => String(a.openedAt || '').localeCompare(String(b.openedAt || '')));
    return list;
  }

  // ════════════════════════ KHỞI TẠO & API ════════════════════════
  const noop = () => {};
  // Bảng hàm giao diện: gọi tên chưa khai → no-op (không làm hỏng nghiệp vụ kho vì thiếu một lần vẽ lại).
  function _safeTable(t) { return new Proxy(t || {}, { get: (o, k) => (typeof o[k] === 'function' ? o[k] : noop) }); }
  // [Sửa lỗi đồng hồ] Mốc B9 lớn hơn now()+60 giây coi là mốc "tương lai" (máy chạy giờ nhanh để lại).
  const FUTURE_STAMP_MS = 60 * 1000;
  // Chờ tối đa bấy nhiêu cho .info/serverTimeOffset lần đầu (RTDB chỉ báo sau khi bắt tay máy chủ).
  const CLOCK_WAIT_MS = 3000;
  // serverClock mà chưa nhận được lệch giờ từ máy chủ → chờ tối đa CLOCK_WAIT_MS. Trả true nếu đã có.
  function _ueClockReady(ms) {
    if (!C.serverClock || C.clockReady) return Promise.resolve(true);
    return new Promise(res => {
      const t = setTimeout(() => { C.clockWaiters = C.clockWaiters.filter(f => f !== done); res(false); }, ms == null ? CLOCK_WAIT_MS : ms);
      const done = () => { clearTimeout(t); res(true); };
      C.clockWaiters.push(done);
    });
  }
  function init(cfg) {
    if (!cfg || !cfg.fstore || !cfg.db) throw new Error('UnitEngine.init: thiếu fstore/db');
    if (cfg.app != null && typeof cfg.app !== 'string') throw new Error("UnitEngine.init: 'app' là tên app ('pos' | 'quanly'); bảng hàm app truyền qua 'appFns'");
    const hooks = Object.assign({ notify: noop, report: noop, fifoChanged: () => Promise.resolve(), closeScanSheet: noop, openUnitsChanged: noop, stockChanged: noop }, cfg.hooks || {});
    const fifo = hooks.fifoChanged; hooks.fifoChanged = (...a) => Promise.resolve(fifo(...a));
    fifoEpoch++;fifoChecks.clear();
    C = {
      // Chỉ bật cho POS đã phối hợp vô hiệu hóa khi có sửa riêng Firestore.
      fifoContinuity:cfg.fifoContinuity===true,
      // [E3-BÁN] lõi ghi một lượt (mặc định tắt)
      saleCore:cfg.saleCore===true, saleOutbox:cfg.saleOutbox||null, rootRef:cfg.rootRef||null,
      increment:cfg.increment||(n=>root.firebase.database.ServerValue.increment(n)),
      app: cfg.app || 'pos', storeId: cfg.storeId || 'gg01',
      fstore: cfg.fstore, db: cfg.db,
      FieldValue: cfg.FieldValue || (root.firebase && root.firebase.firestore && root.firebase.firestore.FieldValue),
      businessDate: cfg.businessDate || (() => { const d = new Date(C.now()); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }),
      // [E6 — C1] serverClock:true → now() = giờ máy chủ (Date.now() + .info/serverTimeOffset; lệch mặc
      // định 0, không chờ). Test truyền `now` riêng thì dùng `now` đó (vẫn bật logic giờ máy chủ).
      serverClock: !!cfg.serverClock, clockOffset: 0, clockReady: !!cfg.now, clockWaiters: [],
      now: cfg.now || (() => Date.now() + (C ? C.clockOffset : 0)),
      random: cfg.random || (() => Math.random()),
      randomBytes: cfg.randomBytes || (a => (root.crypto || root.msCrypto).getRandomValues(a)),
      getItems: cfg.getItems || (() => []), getPreps: cfg.getPreps || (() => []),
      getRefillRule: cfg.getRefillRule || (() => null), getBiggestPackagingUnit: cfg.getBiggestPackagingUnit || (() => null),
      hooks,
      // [E4] Nghiệp vụ chuyển nguyên văn vào engine vẫn gọi đúng các bước giao diện / đọc đúng trạng
      // thái màn hình như trước — qua 3 bảng do app truyền vào (thiếu hàm nào thì bỏ qua, không ném lỗi):
      //   ui    — vẽ lại / mở popup (app);  state — đọc trạng thái màn hình (chỉ đọc);
      //   appFns (C.af) — hàm tính toán thuần của app (công thức, giá vốn…) mà engine không sở hữu.
      ui: _safeTable(cfg.ui), state: cfg.state || {}, af: cfg.appFns || {}
    };
    if (C.serverClock && !cfg.now) {
      try {
        // RTDB chỉ báo giá trị này SAU khi bắt tay máy chủ — trước đó lệch = 0 là CHƯA BIẾT, không phải
        // "đúng giờ" (máy chạy nhanh 8 phút sẽ ghi mốc tương lai). clockReady chỉ bật khi có số thật.
        C.db.ref('.info/serverTimeOffset').on('value', snap => {
          const raw = snap && snap.val(); const v = Number(raw);
          if (raw == null || !Number.isFinite(v)) return;
          C.clockOffset = v;
          if (!C.clockReady) { C.clockReady = true; const w = C.clockWaiters; C.clockWaiters = []; w.forEach(f => f()); }
        });
      } catch (err) { console.warn('[UnitEngine] không đọc được .info/serverTimeOffset — dùng giờ máy', err); }
    }
    return api;
  }
  // ════════════════════════ [v4] DUTY — quy trách nhiệm lệch/hao hụt theo ca ════════════════════════
  // Hàm THUẦN (không đọc/ghi dữ liệu) — kế hoạch docs/KE_HOACH_TRACH_NHIEM_CA.md mục 2–3. Quy ước dấu:
  //   variance < 0 = THIẾU (thực tế ít hơn sổ), > 0 = DƯ. Mọi phần quy trách nhiệm mang cùng dấu với variance.
  // Nguyên tắc: phần nào quy cho một người phải có cơ sở (nhập sai đã xác minh, người nấu mẻ, có mặt lúc bán);
  // không đủ cơ sở → vào `pool` ("chưa quy"), không đổ đại.
  const DUTY = {
    RECOUNT_PCT: 0.5, RECOUNT_MIN: 150,     // bắt cân lại: ≥50% lượng dùng VÀ ≥150
    NOTIFY_PCT: 1.0, NOTIFY_MIN: 50,        // báo chủ: >100% lượng dùng VÀ ≥50
    RESOLUTION: 1,                          // dưới 1 đơn vị đo nhỏ nhất = làm tròn, không phải lệch
    VERIFY_TTL_MS: 48 * 3600 * 1000,        // việc xác minh tự đóng sau 48 giờ
    BIAS_MIN_N: 5, BIAS_SAME_SIGN: 0.8, BIAS_MIN_EXPOSURE: 0.2,
    PROD_DEV_PCT: 0.15,                     // mẻ nấu lệch ≥15% so với định lượng mới gán người nấu
    OPEN_SHIFT_CAP_MS: 14 * 3600 * 1000,
    PROCESSING_STALE_MS: 60 * 1000, BOOK_FRESH_MS: 10 * 1000,         // việc xác minh đang xử lý quá 60 giây mà chưa xong → người khác giành lại được
    COVER_MIN: 0.5                          // dưới mức này (số bán xác định được ca) → cả khoản vào "chưa quy"
  };
  const _dAbs = Math.abs;
  const _dSign = x => (x < 0 ? -1 : 1);
  const _dMs = iso => { const t = typeof iso === 'number' ? iso : Date.parse(iso || ''); return Number.isFinite(t) ? t : null; };
  // Nền để so phần trăm: lượng dùng theo sổ trong khoảng đo; không có thì lấy số sổ.
  function dutyBase(usage, book) { const u = Number(usage) || 0; if (u > 0) return u; const b = Number(book) || 0; return b > 0 ? b : 1; }
  function dutyNeedsRecount(o) {
    const v = _dAbs(Number(o && o.variance) || 0), base = dutyBase(o && o.usage, o && o.book);
    return v >= base * DUTY.RECOUNT_PCT && v >= DUTY.RECOUNT_MIN;
  }
  function dutyNeedsNotify(o) {
    const v = _dAbs(Number(o && o.variance) || 0), base = dutyBase(o && o.usage, o && o.book);
    return v > base * DUTY.NOTIFY_PCT && v >= DUTY.NOTIFY_MIN;
  }
  // Hai lần cân "như nhau" (vẫn nhập như vậy): sai khác trong sai số cân.
  function dutySameWeigh(a, b) { a = Number(a) || 0; b = Number(b) || 0; return _dAbs(a - b) <= Math.max(10, 0.03 * Math.max(_dAbs(a), _dAbs(b))); }

  // Ca → khoảng có mặt. Ca chưa check-out: cắt theo giờ đóng ngày (closeAt) hoặc tối đa 14 giờ.
  function dutyPresence(shifts, closeAt) {
    const closeMs = _dMs(closeAt);
    return (shifts || []).map(s => {
      const from = _dMs(s.checkedInAt); if (from == null) return null;
      let to = _dMs(s.checkedOutAt);
      if (to == null) to = closeMs != null && closeMs > from ? closeMs : from + DUTY.OPEN_SHIFT_CAP_MS;
      return { id: s.employeeId || '', name: s.employeeName || '', roles: Array.isArray(s.roles) ? s.roles : null, from, to };
    }).filter(Boolean);
  }
  // Ai chịu trách nhiệm định lượng tại thời điểm t: người "pha chế" có mặt; không ai khai chức năng thì dự phòng tất cả.
  function dutyOnDuty(presence, t) {
    const here = presence.filter(p => p.from <= t && t <= p.to);
    const bar = here.filter(p => p.roles && p.roles.indexOf('barista') >= 0);
    if (bar.length) return { people: bar, fallback: false };
    return { people: here, fallback: here.length > 0 };
  }
  // Lệch nền do công thức: so các khoảng đo gần đây. history: [{variance, usage, weights:{employeeId: tỉ trọng}}].
  // Lệch do công thức thì MỌI người đều lệch cùng chiều/cùng mức; lệch do thói quen một người thì chỉ người đó lệch.
  function dutyDetectRecipeBias(history) {
    const h = (history || []).filter(x => x && Number(x.usage) > 0 && x.variance != null);
    if (h.length < DUTY.BIAS_MIN_N) return { recipe: false, reason: 'it_mau', n: h.length };
    const ratios = h.map(x => x.variance / x.usage).sort((a, b) => a - b);
    const med = ratios.length % 2 ? ratios[ratios.length >> 1] : (ratios[ratios.length / 2 - 1] + ratios[ratios.length / 2]) / 2;
    if (!med) return { recipe: false, reason: 'khong_lech', n: h.length };
    const same = ratios.filter(r => _dSign(r) === _dSign(med)).length / ratios.length;
    if (same < DUTY.BIAS_SAME_SIGN) return { recipe: false, reason: 'khong_cung_chieu', n: h.length };
    // Lệch bình quân theo từng người, trọng số = phần tiếp xúc của người đó.
    const per = {};
    let totalU = 0;
    h.forEach(x => {
      totalU += x.usage;
      Object.keys(x.weights || {}).forEach(id => {
        const w = Number(x.weights[id]) || 0; if (w <= 0) return;
        const o = per[id] || (per[id] = { v: 0, u: 0 }); o.v += w * x.variance; o.u += w * x.usage;
      });
    });
    const people = Object.keys(per).filter(id => per[id].u >= totalU * DUTY.BIAS_MIN_EXPOSURE);
    if (people.length < 2) return { recipe: false, reason: 'khong_phan_biet_duoc_voi_nguoi', n: h.length };
    const rp = people.map(id => per[id].v / per[id].u);
    const allSame = rp.every(r => _dSign(r) === _dSign(med));
    const ratio = Math.min.apply(null, rp.map(_dAbs)) / Math.max.apply(null, rp.map(_dAbs));
    if (!allSame || ratio < 0.5) {
      const byPerson = {}; people.forEach((id, i) => { byPerson[id] = round2(rp[i]); });
      return { recipe: false, reason: 'lech_theo_nguoi', n: h.length, byPerson };
    }
    return { recipe: true, ratio: round2(med * 1000) / 1000, n: h.length, same: round2(same) };
  }

  // Phân rã một vụ lệch. input:
  //   variance, costPerUnit, usage:[{at, qty, refId, timeUnknown}], shifts:[...], closeAt,
  //   entryError:{qty, byId, byName, clean} | null, baseline:{ratio} | null, verified (đã xác minh là lệch thật), book,
  //   production:[{staffId, staffName, recorded, expected, at}]
  function dutyAttributeInterval(inp) {
    const cost = Number(inp.costPerUnit) || 0;
    const v = round2(inp.variance);
    const out = { variance: v, value: round2(_dAbs(v) * cost), parts: [], allocations: [], pool: [], notes: [], confidence: 'weak', kind: 'none' };
    if (_dAbs(v) < DUTY.RESOLUTION) return out;
    let rem = v;
    const addAlloc = (part, id, name, qty, basis, conf) => {
      qty = round2(qty); if (!qty) return;
      part.allocations.push({ employeeId: id || '', employeeName: name || '', qty, value: round2(_dAbs(qty) * cost), basis, confidence: conf });
    };
    // 1. Lỗi nhập số đã xác minh → người nhập.
    const ee = inp.entryError;
    if (ee && Number(ee.qty)) {
      const q = _dAbs(ee.qty) > _dAbs(rem) && _dSign(ee.qty) === _dSign(rem) ? rem : Number(ee.qty);
      const part = { kind: 'entry_error', qty: round2(q), allocations: [] };
      addAlloc(part, ee.byId, ee.byName, q, 'nhap_sai_da_xac_minh', ee.clean === false ? 'medium' : 'strong');
      if (ee.clean === false) out.notes.push('khoang_khong_sach');
      out.parts.push(part); rem = round2(rem - q);
    }
    // 2. Lệch nền do công thức → không ai chịu.
    const usageTotal = (inp.usage || []).reduce((s, e) => s + (Number(e.qty) || 0), 0);
    if (inp.baseline && Number(inp.baseline.ratio) && usageTotal > 0 && _dAbs(rem) >= DUTY.RESOLUTION) {
      const rq = inp.baseline.ratio * usageTotal;
      if (_dSign(rq) === _dSign(rem)) {
        const take = _dSign(rem) * Math.min(_dAbs(rq), _dAbs(rem));
        out.parts.push({ kind: 'recipe', qty: round2(take), allocations: [] });
        out.pool.push({ kind: 'recipe', qty: round2(take), value: round2(_dAbs(take) * cost), reason: 'dinh_muc_lech_nen' });
        rem = round2(rem - take);
      }
    }
    // 3. Mẻ nấu có sản lượng ghi lệch lớn so với định lượng → người nấu (chỉ phần cùng chiều với lệch còn lại).
    (inp.production || []).forEach(p => {
      if (_dAbs(rem) < DUTY.RESOLUTION) return;
      const exp = Number(p.expected) || 0, rec = Number(p.recorded) || 0;
      if (!(exp > 0)) return;
      const dev = rec - exp;                    // ghi nhiều hơn thực → sổ phồng → sau này THIẾU
      if (_dAbs(dev) / exp < DUTY.PROD_DEV_PCT || _dSign(-dev) !== _dSign(rem)) return;
      const q = _dSign(rem) * Math.min(_dAbs(dev), _dAbs(rem));
      const part = { kind: 'production', qty: round2(q), allocations: [] };
      addAlloc(part, p.staffId, p.staffName, q, 'nguoi_nau_me', 'medium');
      out.parts.push(part); rem = round2(rem - q);
    });
    // 3b. Lệch cực đoan CHƯA được cân lại/xác minh (đáng lẽ phải bị bắt cân lại): có thể là nhập sai số, không đủ
    //     cơ sở chia theo ca → "chưa quy" cho tới khi có người xác minh (inp.verified = true khi đã xác minh là lệch thật).
    if (_dAbs(rem) >= DUTY.RESOLUTION && !inp.verified && dutyNeedsRecount({ variance: rem, usage: usageTotal, book: inp.book })) {
      out.pool.push({ kind: 'unverified', qty: rem, value: round2(_dAbs(rem) * cost), reason: 'lech_cuc_doan_chua_xac_minh' });
      out.parts.push({ kind: 'unverified', qty: rem, allocations: [] });
      out.notes.push('chua_xac_minh'); rem = 0;
    }
    // 4. Phần còn lại chia theo tiếp xúc: số bán theo sổ của từng người pha chế có mặt lúc đó.
    if (_dAbs(rem) >= DUTY.RESOLUTION) {
      const presence = dutyPresence(inp.shifts, inp.closeAt);
      const weights = {}, names = {}, ids = {};
      let covered = 0, total = 0, fb = 0;
      (inp.usage || []).forEach(e => {
        const q = Number(e.qty) || 0; if (q <= 0) return;
        total += q;
        const t = e.timeUnknown ? null : _dMs(e.at);
        if (t == null) return;
        const d = dutyOnDuty(presence, t);
        if (!d.people.length) return;
        covered += q; if (d.fallback) fb += q;
        d.people.forEach(p => { const k = p.id || p.name; weights[k] = (weights[k] || 0) + q / d.people.length; names[k] = p.name; ids[k] = p.id; });
      });
      const part = { kind: 'exposure', qty: rem, allocations: [] };
      const cover = total > 0 ? covered / total : 0;
      if (total <= 0) { out.pool.push({ kind: 'unknown', qty: rem, value: round2(_dAbs(rem) * cost), reason: 'khong_co_luot_ban_trong_khoang' }); part.qty = 0; }
      else if (cover < DUTY.COVER_MIN) { out.pool.push({ kind: 'unknown', qty: rem, value: round2(_dAbs(rem) * cost), reason: 'khong_xac_dinh_duoc_ca_cua_so_ban' }); part.qty = 0; out.notes.push('phu_ban_' + Math.round(cover * 100) + '%'); }
      else {
        const share = rem * cover, sumW = Object.keys(weights).reduce((s, k) => s + weights[k], 0);
        Object.keys(weights).forEach(k => addAlloc(part, ids[k], names[k], share * weights[k] / sumW, 'chia_theo_so_ban', 'medium'));
        const left = round2(rem - share);
        if (_dAbs(left) >= DUTY.RESOLUTION) out.pool.push({ kind: 'unknown', qty: left, value: round2(_dAbs(left) * cost), reason: 'ban_khong_ro_gio_hoac_ca' });
        part.qty = round2(share);
        if (fb > 0) out.notes.push('du_phong_khong_ai_khai_pha_che');
        if (cover < 0.9) out.notes.push('phu_ban_' + Math.round(cover * 100) + '%');
      }
      out.parts.push(part);
    }
    // Gộp theo người.
    const by = {};
    out.parts.forEach(p => p.allocations.forEach(a => {
      const k = a.employeeId || a.employeeName; const o = by[k] || (by[k] = { employeeId: a.employeeId, employeeName: a.employeeName, qty: 0, value: 0, confidence: a.confidence, basis: [] });
      o.qty = round2(o.qty + a.qty); o.value = round2(o.value + a.value);
      if (o.basis.indexOf(a.basis) < 0) o.basis.push(a.basis);
      if (a.confidence === 'strong') o.confidence = 'strong';
    }));
    out.allocations = Object.keys(by).map(k => Object.assign(by[k], { share: round2(by[k].qty / v * 1000) / 1000 })).sort((a, b) => _dAbs(b.qty) - _dAbs(a.qty));
    const personQty = out.allocations.reduce((s, a) => s + _dAbs(a.qty), 0);
    const strongQty = out.allocations.filter(a => a.confidence === 'strong').reduce((s, a) => s + _dAbs(a.qty), 0);
    out.confidence = strongQty >= _dAbs(v) * 0.5 ? 'strong' : (personQty >= _dAbs(v) * 0.5 ? 'medium' : 'weak');
    out.kind = out.parts.some(p => p.kind === 'entry_error') ? 'entry_error' : (out.allocations.length ? 'exposure' : (out.pool.length ? 'pool' : 'none'));
    return out;
  }

  // Người B cân lại (xác minh) so với số A đã chốt.
  //   a: {count, book, byId, byName}  — số A cân và sổ lúc A cân
  //   b: {count, book, byId, byName}  — số B cân và sổ TẠI GIỜ B cân (đã trừ các lần bán từ lúc A chốt)
  //   base: nền so phần trăm (lượng dùng), clean: khoảng giữa chỉ có bán đã ghi
  // Trả {outcome:'confirmed'|'entry_error'|'dispute', trueVariance, entryErrorQty, dB}. Tranh chấp chỉ khi B lệch nhiều so với A
  // VÀ cũng không khớp sổ gốc.
  function dutyResolveVerification(o) {
    const vA = round2((Number(o.a.count) || 0) - (Number(o.a.book) || 0));
    const dB = round2((Number(o.b.count) || 0) - (Number(o.b.book) || 0));
    if (_dAbs(dB) < DUTY.RESOLUTION || dutySameWeigh(o.b.count, o.b.book)) return { outcome: 'confirmed', vA, dB, trueVariance: vA, entryErrorQty: 0 };   // B cân như số A (trong sai số cân)
    const big = dutyNeedsRecount({ variance: dB, usage: o.base, book: o.a.book });
    // Số B cân khớp với SỔ GỐC trước lần đếm của A (đã trừ các lần bán từ đó) = hai nguồn độc lập (sổ + B) cùng chống lại số của A
    // → A nhập sai, dù hai lần cân lệch nhau nhiều. B không khớp cả A lẫn sổ gốc → không ai chắc đúng → chủ quyết.
    const bookAgree = dutySameWeigh(o.b.count, (Number(o.b.book) || 0) - vA);
    if (big && !bookAgree) return { outcome: 'dispute', vA, dB, trueVariance: null, entryErrorQty: null };
    // A đếm sai e = −dB; vA = vTrue + e.
    return { outcome: 'entry_error', vA, dB, trueVariance: round2(vA + dB), entryErrorQty: round2(-dB), clean: o.clean !== false, bookAgree };
  }


  // ════════════════════════ [v4] DUTY — đọc dữ liệu, ghi hồ sơ vụ lệch, việc xác minh ════════════════════════
  const DUTY_CASES = 'duty_cases_gieogieo', DUTY_TASKS = 'duty_tasks_gieogieo', DUTY_CFG = 'duty_config_gieogieo';
  const _dayKey = ms => new Date(ms + 7 * 3600 * 1000).toISOString().slice(0, 10);       // ngày theo giờ Việt Nam
  const _dutyDays = (fromMs, toMs) => { const out = []; for (let t = fromMs - 86400000; t <= toMs + 86400000; t += 86400000) { const k = _dayKey(t); if (out.indexOf(k) < 0) out.push(k); } return out; };
  const _dutyNowMs = () => C.now();
  // Giờ của dòng bán: id bill mang giờ tạo (bill_<ms>_…) — đúng cả với bill bổ sung sau đóng ngày (createdAt khi đó là giờ bổ sung).
  function dutyTxTime(t) {
    const m = /^bill_(\d{12,14})_/.exec(String(t.referenceId || t.id || ''));
    if (m) return Number(m[1]);
    if (t.backfillAfterClose) return null;
    return _dMs(t.createdAt);
  }
  async function dutyLoadPrepTx(prepId, fromMs, toMs) {
    const rows = [], seen = {};
    const snaps = await Promise.all(_dutyDays(fromMs, toMs).map(day => C.fstore.collection(P.prepTx()).where('prepId', '==', prepId).where('businessDate', '==', day).get()));
    snaps.forEach(snap => snap.docs.forEach(d => { if (!seen[d.id]) { seen[d.id] = 1; rows.push(Object.assign({ id: d.id }, d.data())); } }));
    (await saleRows({ prepId, days: _dutyDays(fromMs, toMs) })).forEach(r => { if (!seen[r.id]) { seen[r.id] = 1; rows.push(r); } });   // [E3-BÁN]
    return rows;
  }
  // NL: sổ kho theo ngày của MỘT nguyên liệu (bán theo bill, nấu mẻ, hao hụt, nhập…).
  async function dutyLoadStockTx(itemId, fromMs, toMs) {
    const rows = [], seen = {};
    const snaps = await Promise.all(_dutyDays(fromMs, toMs).map(day => C.fstore.collection(P.stockTx()).where('itemId', '==', itemId).where('businessDate', '==', day).get()));
    snaps.forEach(snap => snap.docs.forEach(d => { if (!seen[d.id]) { seen[d.id] = 1; rows.push(Object.assign({ id: d.id }, d.data())); } }));
    (await saleRows({ itemId, days: _dutyDays(fromMs, toMs) })).forEach(r => { if (!seen[r.id]) { seen[r.id] = 1; rows.push(r); } });   // [E3-BÁN]
    return rows;
  }
  // Lượng dùng theo sổ trong (fromMs, toMs] — gộp theo bill, trừ phần đã hoàn khi xoá bill.
  function dutyUsageFromTx(rows, fromMs, toMs) {
    const by = {};
    (rows || []).forEach(t => {
      const ty = String(t.type || '').toUpperCase(), q = Number(t.qty) || 0;
      const isCons = ty === 'CONSUMPTION', isRev = ty === 'ADJUSTMENT' && t.reversal === true;
      if (!isCons && !isRev) return;
      const key = t.referenceId || t.id;
      const o = by[key] || (by[key] = { refId: key, qty: 0, at: null, ms: null, timeUnknown: false, createdMs: null });
      o.qty += -q;
      if (isCons) { const tm = dutyTxTime(t); if (tm == null) o.timeUnknown = true; else { o.ms = tm; o.at = new Date(tm).toISOString(); } o.createdMs = _dMs(t.createdAt); }
    });
    return Object.keys(by).map(k => by[k]).filter(e => e.qty > 0.0001).filter(e => { const ms = e.timeUnknown ? e.createdMs : e.ms; return ms != null && ms > fromMs && ms <= toMs; });
  }
  // Khoảng "sạch" = chỉ có bán đã ghi (không nấu, đổ, điều chỉnh khác) trong (fromMs, toMs].
  function dutyIsClean(rows, fromMs, toMs) {
    return !(rows || []).some(t => {
      const ty = String(t.type || '').toUpperCase(); if (ty === 'CONSUMPTION' || (ty === 'ADJUSTMENT' && t.reversal === true)) return false;
      const ms = _dMs(t.createdAt); return ms != null && ms > fromMs && ms <= toMs;
    });
  }
  // Ca làm việc: nhiều BTP cùng đếm một lúc dùng chung một lượt đọc (nhớ ngắn hạn).
  const _dutyShiftMemo = {};
  async function dutyLoadShifts(fromMs, toMs) {
    const key = _dutyDays(fromMs, toMs).join(',');
    const memo = _dutyShiftMemo[key];
    if (memo && C.now() - memo.at < 60000) return memo.promise.then(list => list.filter(s => { const a = _dMs(s.checkedInAt), b = _dMs(s.checkedOutAt); return a != null && a <= toMs && (b == null || b >= fromMs); }));
    const promise = (async () => {
      const out = [], seen = {};
      const snaps = await Promise.all(_dutyDays(fromMs, toMs).map(day => C.fstore.collection('employee_shifts_gieogieo').where('businessDate', '==', day).get()));
      snaps.forEach(snap => snap.docs.forEach(d => { if (seen[d.id]) return; seen[d.id] = 1; out.push(Object.assign({ id: d.id }, d.data())); }));
      return out;
    })();
    _dutyShiftMemo[key] = { at: C.now(), promise };
    promise.catch(() => { delete _dutyShiftMemo[key]; });
    return promise.then(out => out.filter(s => { const a = _dMs(s.checkedInAt), b = _dMs(s.checkedOutAt); return a != null && a <= toMs && (b == null || b >= fromMs); }));
  }
  async function dutyLoadProduction(prep, fromMs, toMs) {
    const out = [], seen = {};
    const snaps = await Promise.all(_dutyDays(fromMs, toMs).map(day => C.fstore.collection(P.batches()).where('prepId', '==', prep.id).where('businessDate', '==', day).get()));
    for (const snap of snaps) {
      snap.docs.forEach(d => {
        if (seen[d.id]) return; seen[d.id] = 1; const b = d.data();
        const f = _dMs(b.finishedAt); if (b.status === 'cancelled' || f == null || f <= fromMs || f > toMs || !(Number(b.qtyInitial) > 0)) return;
        out.push({ batchId: d.id, staffId: b.staffEmployeeId || '', staffName: b.staff || '', recorded: Number(b.qtyInitial) || 0, expected: (Number(b.batchRatio) || 1) * (Number(prep.batchYield) || 0), at: b.finishedAt });
      });
    }
    return out;
  }
  async function dutyConfig() {
    try { const d = await C.fstore.collection(DUTY_CFG).doc('current').get(); return d.exists ? d.data() : {}; } catch (e) { return {}; }
  }
  // [MỐC TỰ ĐỘNG] Dấu của định mức ĐANG DÙNG một bán thành phẩm / nguyên liệu (món, topping, mẻ nấu có nó làm đầu vào). Mỗi khoảng đo mang theo dấu; định mức đổi
  // → dấu đổi → các khoảng cũ tự thôi được tính vào «lệch định mức», không ai phải bấm đặt lại nền.
  async function dutyRecipeSig(id) {
    const names = ['recipes_gieogieo', 'topping_recipes_gieogieo', 'prep_items_gieogieo'];
    const snaps = await Promise.all(names.map(n => C.fstore.collection(n).get()));
    const docs = [];
    snaps.forEach((snap, i) => snap.docs.forEach(d => docs.push({ coll: i, id: d.id, data: d.data() })));
    const rowsOf = (data, match) => {
      const out = [];
      (function walk(o, path) {
        if (!o || typeof o !== 'object') return;
        if (match(o)) out.push(path + ':' + (Number(o.qty) || 0));
        else Object.keys(o).forEach(k => walk(o[k], Array.isArray(o) ? path : path + '.' + k));
      })(data, '');
      return out.sort().join(',');
    };
    const uses = o => o.refType === 'prep' ? o.prepId === id : o.refType === 'topping' ? false : (o.itemId === id || o.prepId === id);
    const tops = new Set(), parts = [];
    docs.forEach(x => {
      if (x.coll === 2 && x.id === id) return;
      const r = rowsOf(x.data, uses);
      if (!r) return;
      if (x.coll === 1) tops.add(x.id);
      const per = x.coll === 0 ? '' : '/' + (Number(x.data.batchYield) || 0) + '/' + (Number(x.data.qtyPerServing) || 0) + '/' + (x.data.yieldMode || '');
      parts.push(x.coll + ':' + x.id + '=' + r + per);
    });
    // Món đổi số phần topping có dùng nó cũng làm lượng dùng đổi.
    if (tops.size) docs.forEach(x => { if (x.coll !== 0) return; const r = rowsOf(x.data, o => o.refType === 'topping' && tops.has(o.toppingId)); if (r) parts.push('t:' + x.id + '=' + r); });
    let h = 0;
    for (const ch of parts.sort().join(';')) h = (h * 31 + ch.charCodeAt(0)) | 0;
    return 'd' + (h >>> 0).toString(36);
  }
  async function dutyLoadHistory(prepId, sinceMs, sig) {
    const snap = await C.fstore.collection(DUTY_CASES).where('prepId', '==', prepId).get();
    return snap.docs.map(d => d.data()).filter(c => c.bias && (!sig || c.bias.sig === sig) && c.interval && (_dMs(c.interval.to) || 0) > (sinceMs || 0))
      .sort((a, b) => (_dMs(a.interval.to) || 0) - (_dMs(b.interval.to) || 0)).slice(-10).map(c => c.bias);
  }
  // Tính phân rã cho một khoảng đo (đọc dữ liệu rồi gọi hàm thuần). o: {prep, fromMs, toMs, variance, book, entryError, verified}
  async function dutyCompute(o) {
    const { prep, fromMs, toMs } = o;
    const rows = o.nl ? await dutyLoadStockTx(prep.id, fromMs, toMs) : await dutyLoadPrepTx(prep.id, fromMs, toMs);
    const usage = dutyUsageFromTx(rows, fromMs, toMs);
    const shifts = await dutyLoadShifts(fromMs, toMs);
    const production = o.nl ? [] : await dutyLoadProduction(prep, fromMs, toMs);
    const cfg = await dutyConfig();
    const resetMs = _dMs((cfg.baselineResetAt || {})[prep.id]) || 0;
    const sig = await dutyRecipeSig(prep.id);
    const base = dutyDetectRecipeBias(await dutyLoadHistory(prep.id, resetMs, sig));
    const usageTotal = round2(usage.reduce((s, e) => s + e.qty, 0));
    const result = dutyAttributeInterval({ variance: o.variance, costPerUnit: prep.costPerUnit, usage: usage.map(e => ({ at: e.at, qty: e.qty, refId: e.refId, timeUnknown: e.timeUnknown })),
      shifts, closeAt: new Date(toMs).toISOString(), entryError: o.entryError || null, baseline: base.recipe ? { ratio: base.ratio } : null,
      production, verified: !!o.verified, book: o.book });
    // Hồ sơ cho phát hiện lệch nền sau này: chỉ khoảng đã đủ tin cậy (không phải lệch cực đoan chưa xác minh / tranh chấp).
    let bias = null;
    if (result.notes.indexOf('chua_xac_minh') < 0) {
      const vTrue = round2(o.variance - ((o.entryError && Number(o.entryError.qty)) || 0));
      const w = {}, ex = result.parts.find(p => p.kind === 'exposure'), exSum = ex ? ex.allocations.reduce((s, a) => s + _dAbs(a.qty), 0) : 0;
      if (ex && exSum > 0) ex.allocations.forEach(a => { w[a.employeeId || a.employeeName] = round2(_dAbs(a.qty) / exSum * 1000) / 1000; });
      if (usageTotal > 0) bias = { variance: vTrue, usage: usageTotal, weights: w, sig };
    }
    return { result, usageTotal, usageEvents: usage.length, usageRefs: usage.slice(0, 40).map(e => e.refId), clean: dutyIsClean(rows, fromMs, toMs), rows, bias, baseline: base };
  }
  const _dutyCaseId = (prepId, ms) => P.key('prep', prepId, ms);
  async function dutyAlert(c, kind, title, severity) {
    await C.fstore.collection('alerts_gieogieo').doc(P.key('duty', c.id, kind)).set(_st({
      type: 'duty_case', severity: severity || 'warning', status: 'new', businessDate: c.businessDate || C.businessDate(), createdAt: new Date(C.now()).toISOString(),
      title, caseId: c.id, prepId: c.prepId, itemName: c.prepName, unit: c.unit, variance: c.variance, value: c.value,
      allocations: (c.allocations || []).map(a => ({ employeeId: a.employeeId, employeeName: a.employeeName, qty: a.qty, share: a.share })),
      confidence: c.confidence, caseStatus: c.status, kindOfAlert: kind }));
  }
  // Ghi hồ sơ vụ lệch sau một lần ĐẾM CUỐI CA. o: {prep, prev:{at,qty,byId,by}|null, now (ISO), by:{id,name}, count, book, variance, businessDate, suspect}
  async function dutyOnCount(o) {
    const v = round2(o.variance), toMs = _dMs(o.now);
    if (_dAbs(v) < DUTY.RESOLUTION) return null;
    const fromMs = o.prev && _dMs(o.prev.at);
    const id = _dutyCaseId(o.prep.id, toMs);
    const doc = { id, type: 'prep', prepId: o.prep.id, prepName: o.prep.name || '', unit: o.prep.unit || '', costPerUnit: Number(o.prep.costPerUnit) || 0,
      businessDate: o.businessDate, createdAt: o.now, interval: { from: o.prev ? o.prev.at : null, to: o.now }, countedBy: { id: o.by.id || '', name: o.by.name || '' },
      count: round2(o.count), book: round2(o.book), variance: v, recount: o.attempt1 != null ? { first: round2(o.attempt1) } : null, value: round2(_dAbs(v) * (Number(o.prep.costPerUnit) || 0)), verified: false, history: [] };
    let status = 'auto';
    if (fromMs == null || fromMs >= toMs) {
      Object.assign(doc, { status: 'no_checkpoint', allocations: [], parts: [], pool: [{ kind: 'unknown', qty: v, value: doc.value, reason: 'khong_co_moc_dem_truoc' }], confidence: 'weak', notes: ['khong_co_moc_dem_truoc'], usageTotal: 0, usageEvents: 0, bias: null });
    } else {
      const c = await dutyCompute({ prep: o.prep, fromMs, toMs, variance: v, book: o.book, verified: false });
      status = o.suspect ? 'pending_verify' : 'auto';
      Object.assign(doc, { status, allocations: c.result.allocations, parts: c.result.parts, pool: c.result.pool, confidence: c.result.confidence, notes: c.result.notes, kind: c.result.kind,
        usageTotal: c.usageTotal, usageEvents: c.usageEvents, usageRefs: c.usageRefs, bias: c.bias });
    }
    doc.needsNotify = dutyNeedsNotify({ variance: v, usage: doc.usageTotal, book: o.book });
    const caseRef=C.fstore.collection(DUTY_CASES).doc(id);
    const created=await C.fstore.runTransaction(async t=>{const sn=await t.get(caseRef);if(sn.exists)return false;t.set(caseRef,_st(Object.assign({},doc,{revision:1})));return true;});
    if(!created)return null;
    if (o.suspect) {
      const old = await C.fstore.collection(DUTY_TASKS).doc('verify_' + o.prep.id).get();
      if (old.exists && old.data().status === 'open') {
        await C.fstore.collection(DUTY_TASKS).doc('verify_' + o.prep.id).update({ status: 'superseded', supersededAt: o.now });
        if (old.data().caseId) await C.fstore.runTransaction(async t=>{const r=C.fstore.collection(DUTY_CASES).doc(old.data().caseId),sn=await t.get(r);if(sn.exists && !_dutyProtected(sn.data()) && sn.data().status==='pending_verify')t.update(r,{status:'closed_pool',closedReason:'bi_dem_lai_truoc_khi_xac_minh',closedAt:o.now,revision:(Number(sn.data().revision)||0)+1});});
      }
      await C.fstore.collection(DUTY_TASKS).doc('verify_' + o.prep.id).set(_st({ id: 'verify_' + o.prep.id, type: 'verify_count', status: 'open', prepId: o.prep.id, prepName: o.prep.name || '', unit: o.prep.unit || '',
        caseId: id, firstById: o.by.id || '', firstBy: o.by.name || '', firstAt: o.now, countedQty: round2(o.count), bookBeforeCount: round2(o.book), usageBase: doc.usageTotal,
        createdAt: o.now, expireAt: new Date(toMs + DUTY.VERIFY_TTL_MS).toISOString(), businessDate: o.businessDate }));
    }
    if (doc.needsNotify)
      await dutyAlert(doc, 'big', 'Lệch lớn — ' + (o.prep.name || '') + (o.suspect ? ' (chờ người khác cân lại)' : ''), o.suspect ? 'warning' : 'danger').catch(() => {});
    return doc;
  }
  // Sổ của lô TẠI thời điểm atMs (lúc đọc số cân) + cờ `exact`. Dựng từ nhật ký thay đổi CÓ DẤU trong node RT (`chg`, ghi cùng transaction với unitBase; mọi đường đổi
  // số lô đi qua bộ bọc RT): book(atMs) = unitBase − Σ d(t > atMs). exact:true CHỈ khi chứng minh được:
  //   · (hệ mới: mọi máy đều ghi nhật ký — không còn cổng xác nhận tay); và
  //   · node có `chgBase`, bất biến unitBase == chgBase + Σ d đúng, nhật ký chưa bị cắt quá mốc; hoặc
  //   · node CHƯA TỪNG được theo dõi (không chgBase, không chg) và đọc ngay sau lúc cân (≤ DUTY.BOOK_FRESH_MS) → đóng dấu (kiểm lại TRONG transaction); hoặc
  //   · lô không có node RT, kiểm lại RT SAU khi đọc Firestore vẫn không có (node xuất hiện giữa chừng thì dùng lịch sử của nó).
  // Nhật ký bị cắt quá mốc hoặc bất biến vỡ → exact:false, KHÔNG đóng dấu lại (lịch sử đã có thì không công nhận lại mốc cũ). Chữa: Quản lý "Điều chỉnh số lô" đặt lại theo dõi
  // (prepBatchSetQtyCore) hoặc cân lại sau khi hết cắt. Lỗi ĐỌC (RT/Firestore) thì NÉM LỖI, không rơi về số cũ.
  async function dutyLotBookAtExact(prepId, batchId, atMs) {
    const ref = _ueActiveUnitsRef(prepId, true).child(batchId);
    const fresh = C.now() - atMs <= DUTY.BOOK_FRESH_MS;
    const fromLog = n => round2(Number(n.unitBase) - _ueChgList(n.chg).reduce((sum, e) => sum + ((Number(e && e.t) || 0) > atMs ? Number(e.d) || 0 : 0), 0));
    const fromNode = async v => {
      const hasChg = _ueChgList(v.chg).length > 0;
      const consistent = _ueChgConsistent(v) || (v.chgBase === undefined && hasChg);            // v9: có nhật ký nhưng chưa có chgBase — coi là đủ
      if (Number(v.chgTrim) > atMs) return { book: round2(Number(v.unitBase)), exact: false, reason: 'nhat_ky_bi_cat' };
      if (consistent && (v.chgBase !== undefined || hasChg)) return { book: fromLog(v), exact: true };
      if (v.chgBase === undefined && !hasChg && fresh) {
        let stamped = false;
        const r = await _ueRetryAsync(() => ref.transaction(cur => {
          stamped = false;
          if (!cur) return cur;
          if (cur.chgBase !== undefined || _ueChgList(cur.chg).length) return cur;     // máy khác vừa ghi nhật ký — không xoá
          cur.chgBase = Number(cur.unitBase) || 0; stamped = true; return cur;
        }));
        const n = r && r.snapshot ? r.snapshot.val() : null;
        if (n && Number.isFinite(Number(n.unitBase))) {
          if (stamped) return { book: round2(Number(n.unitBase)), exact: true, restamped: true };
          if (_ueChgConsistent(n) && !(Number(n.chgTrim) > atMs)) return { book: fromLog(n), exact: true };
        }
      }
      return { book: round2(Number(v.unitBase)), exact: false, reason: v.chgBase === undefined ? 'chua_theo_doi_doc_muon' : 'co_thay_doi_khong_ghi_nhat_ky' };
    };
    let v = (await ref.once('value')).val();
    for (let i = 0; i < 3; i++) {
      if (v && Number.isFinite(Number(v.unitBase))) return fromNode(v);
      const d = await C.fstore.collection(P.batches()).doc(batchId).get();
      const again = (await ref.once('value')).val();                                         // node có thể vừa xuất hiện (đăng ký lại) trong lúc đọc Firestore
      if (again && Number.isFinite(Number(again.unitBase))) { v = again; continue; }
      return { book: d.exists ? round2(Number(d.data().qtyRemaining) || 0) : 0, exact: true, reason: 'khong_node_rt' };
    }
    return { book: null, exact: false, reason: 'node_rt_thay_doi_lien_tuc' };
  }
  async function dutyLotBookAt(prepId, batchId, atMs) { return (await dutyLotBookAtExact(prepId, batchId, atMs)).book; }
  // Việc duty chạy NỀN (không chặn bán, không chặn luồng kết ca); flush() chờ xong khi cần (VD trước khi lập tóm tắt ngày).
  const _dutyPending = new Set();
  function dutyBg(promise, label) {
    const p = Promise.resolve(promise).catch(err => console.warn('[duty] việc nền lỗi', label || '', err));
    _dutyPending.add(p); p.then(() => _dutyPending.delete(p), () => _dutyPending.delete(p));
    return p;
  }
  async function dutyFlush() { while (_dutyPending.size) await Promise.allSettled(Array.from(_dutyPending)); }
  // NL: sau một lượt cân cuối ca của một nguyên liệu. m: {itemId, itemName, unit, opId, day, staffName, staffId, largeDevIds}, sum: {book, counted, lossQty}.
  // Cùng khung với dutyOnCount: khoảng đo = từ mốc cân trước (inventory_items.lastCount) đến lần cân này; bán theo giờ bill; chia theo người pha chế có mặt.
  async function dutyOnNlWeigh(m, sum) {
    const id = P.key('nl', m.itemId, m.opId);
    const caseRef = C.fstore.collection(DUTY_CASES).doc(id);
    if ((await caseRef.get()).exists) return null;                    // chạy lại (tự bù lượt dở dang) — đã có hồ sơ, không đổi mốc lần nữa
    const itemRef = C.fstore.collection('inventory_items_gieogieo').doc(m.itemId);
    const it = await itemRef.get(); if (!it.exists) return null;
    const d = it.data(), prev = d.lastCount || null, now = new Date(C.now()).toISOString(), toMs = _dMs(now);
    await itemRef.update({ lastCount: { at: now, qty: round2(sum.counted), byId: m.staffId || '', by: m.staffName || '', businessDate: m.day, kind: 'shift_weigh', op: m.opId } });
    const v = round2((Number(sum.counted) || 0) - (Number(sum.book) || 0));       // âm = thiếu (cân ít hơn sổ)
    if (_dAbs(v) < DUTY.RESOLUTION) return null;
    const prep = { id: m.itemId, name: m.itemName || d.name || '', unit: m.unit || d.unit || '', costPerUnit: Number(d.costPerUnit) || 0 };
    const fromMs = prev && _dMs(prev.at);
    const doc = { id, type: 'nl', prepId: m.itemId, prepName: prep.name, unit: prep.unit, costPerUnit: prep.costPerUnit, shiftWeighOp: m.opId, businessDate: m.day, createdAt: now,
      interval: { from: prev ? prev.at : null, to: now }, countedBy: { id: m.staffId || '', name: m.staffName || '' }, count: round2(sum.counted), book: round2(sum.book), variance: v,
      value: round2(_dAbs(v) * prep.costPerUnit), verified: false, history: [], largeDeviation: (m.largeDevIds || []).length > 0 };
    if (fromMs == null || fromMs >= toMs) {
      Object.assign(doc, { status: 'no_checkpoint', allocations: [], parts: [], pool: [{ kind: 'unknown', qty: v, value: doc.value, reason: 'khong_co_moc_dem_truoc' }], confidence: 'weak', notes: ['khong_co_moc_dem_truoc'], usageTotal: 0, usageEvents: 0, bias: null });
    } else {
      const c = await dutyCompute({ prep, fromMs, toMs, variance: v, book: sum.book, verified: false, nl: true });
      Object.assign(doc, { status: 'auto', allocations: c.result.allocations, parts: c.result.parts, pool: c.result.pool, confidence: c.result.confidence, notes: c.result.notes, kind: c.result.kind,
        usageTotal: c.usageTotal, usageEvents: c.usageEvents, usageRefs: c.usageRefs, bias: c.bias });
    }
    doc.needsNotify = dutyNeedsNotify({ variance: v, usage: doc.usageTotal, book: sum.book });
    const created=await C.fstore.runTransaction(async t=>{const sn=await t.get(caseRef);if(sn.exists)return false;t.set(caseRef,_st(Object.assign({},doc,{revision:1})));return true;});
    if(!created)return null;
    if (doc.needsNotify) await dutyAlert(doc, 'big', 'Lệch lớn khi cân cuối ca — ' + prep.name, 'danger').catch(() => {});
    return doc;
  }
  // Cân lúc đang bán: sổ hiện tại của MỘT lô (RT là nguồn thật phần đang mở, thiếu thì Firestore).
  async function dutyLotBookNow(prepId, batchId) {
    try { const v = (await _ueActiveUnitsRef(prepId).child(batchId).once('value')).val(); if (v && Number.isFinite(Number(v.unitBase))) return round2(Number(v.unitBase)); } catch (e) { /* rơi về Firestore */ }
    const d = await C.fstore.collection(P.batches()).doc(batchId).get();
    return d.exists ? round2(Number(d.data().qtyRemaining) || 0) : 0;
  }
  // Cổng "cân lại một lần": trả {needs, variance, usage, book}. KHÔNG đưa số này ra màn hình (cân mù).
  async function dutyGateCheck(l) {
    const now = C.now(), batches = l.activeBatches || [];
    const expired = b => b.shelfLifeType === 'endOfDay' || (b.expiresAt && new Date(b.expiresAt) <= new Date(now));
    const declared = batches.reduce((s, b) => s + ((l.discardAll || expired(b)) ? Math.max(0, Number(b.qtyRemaining) || 0) : 0), 0);
    const book = round2((Number(l.sysQty) || 0) - declared);
    const variance = round2((Number(l.counted) || 0) - book);
    let usage = 0;
    try {
      const pd = await C.fstore.collection('prep_items_gieogieo').doc(l.prepId).get();
      const last = pd.exists ? pd.data().lastCount : null, fromMs = last && _dMs(last.at);
      if (fromMs != null) usage = dutyUsageFromTx(await dutyLoadPrepTx(l.prepId, fromMs, now), fromMs, now).reduce((s, e) => s + e.qty, 0);
    } catch (e) { console.warn('[duty] gateCheck không đọc được lượng dùng — so với số sổ', e); }
    return { needs: !l.discardAll && dutyNeedsRecount({ variance, usage, book }), variance, usage: round2(usage), book };
  }
  // Việc xác minh đang mở; hết hạn thì đóng (chuyển "chưa quy").
  const _dutyProtected = c => !!c && (c.status === 'manual' || !!c.manual);
  async function dutyExpireTask(taskId,opts) {
    const tRef=C.fstore.collection(DUTY_TASKS).doc(taskId), now=new Date(C.now()).toISOString();
    return C.fstore.runTransaction(async t=>{
      if(opts&&opts.guard){const g=await t.get(opts.guard.ref);if(!g.exists||!g.data().enabled||g.data().mode!=='active'||g.data().fleet20Confirmed!==true||(g.data().updatedAt||'')!==opts.guard.updatedAt)return false;}
      const sn=await t.get(tRef); if(!sn.exists)return false;
      const task=sn.data();
      if(!['open','processing'].includes(task.status)||!(_dMs(task.expireAt)<=C.now()))return false;
      // A live verification owns its lease; expiry must not invalidate it mid-RT commit.
      if(task.status==='processing' && C.now()-(_dMs(task.processingAt)||0)<=DUTY.PROCESSING_STALE_MS)return false;
      const cRef=task.caseId?C.fstore.collection(DUTY_CASES).doc(task.caseId):null;
      const cs=cRef?await t.get(cRef):null,c=cs&&cs.exists?cs.data():null;
      const prepRef=C.fstore.collection('prep_items_gieogieo').doc(task.prepId),ps=await t.get(prepRef);
      t.update(tRef,{status:'expired',expiredAt:now,processingToken:''});
      const last=ps.exists?ps.data().lastCount:null;
      if(last && (last.at===task.firstAt || last.caseId===task.caseId))t.update(prepRef,{'lastCount.suspect':false});
      if(c && !_dutyProtected(c) && c.status==='pending_verify')t.update(cRef,{
        status:'closed_pool',closedReason:'khong_xac_minh_duoc_48h',closedAt:now,revision:(Number(c.revision)||0)+1,
        allocations:[],pool:[{kind:'unknown',qty:c.variance||0,value:Math.abs(Number(c.value)||0),reason:'khong_xac_minh_duoc_48h'}],
        confidence:'weak',history:C.FieldValue.arrayUnion({at:now,type:'policy_expiry',rule:'VERIFY_48H',engineVersion:VERSION})
      });
      // lastCount belongs to the latest checkpoint; only clear the matching one.
      return true;
    });
  }
  async function dutyExpireTasks() {
    const snaps=await Promise.all(['open','processing'].map(status=>C.fstore.collection(DUTY_TASKS).where('status','==',status).get()));
    let n=0;for(const d of snaps.flatMap(s=>s.docs))if(await dutyExpireTask(d.id))n++;return n;
  }
  async function dutyClosePolicy(caseId, opts) {
    const ref=C.fstore.collection(DUTY_CASES).doc(caseId),now=new Date(C.now()).toISOString();
    return C.fstore.runTransaction(async t=>{
      if(opts&&opts.guard){const g=await t.get(opts.guard.ref);if(!g.exists||!g.data().enabled||g.data().mode!=='active'||g.data().fleet20Confirmed!==true||(g.data().updatedAt||'')!==opts.guard.updatedAt)return false;}
      const sn=await t.get(ref);if(!sn.exists)return false;const c=sn.data();
      if(_dutyProtected(c)||!['contested','dispute'].includes(c.status))return false;
      if(opts && opts.expectedRevision!=null && (Number(c.revision)||0)!==opts.expectedRevision)return false;
      const at=_dMs(c.contest&&c.contest.at)||_dMs(c.verification&&c.verification.at)||_dMs(c.createdAt);
      const days=opts&&Number(opts.days)>0?Number(opts.days):7;if(!at||C.now()<at+days*86400000)return false;
      t.update(ref,{status:'closed_pool',closedReason:'policy_insufficient_evidence',closedAt:now,
        revision:(Number(c.revision)||0)+1,allocations:[],confidence:'weak',
        pool:[{kind:'unknown',qty:c.variance||0,value:Math.abs(Number(c.value)||0),reason:'policy_insufficient_evidence'}],
        history:C.FieldValue.arrayUnion({at:now,type:'policy_close',rule:'DISPUTE_DEADLINE',engineVersion:VERSION,
          before:{status:c.status,allocations:c.allocations||[],pool:c.pool||[]}})});return true;
    });
  }
  // [Engine2 pha nhầm — chủ quán 23/10] Phần lệch đã ghép «nghi pha nhầm / nhập nhầm ô» trong NHÓM DỄ NHẦM không phải hao hụt
  // cá nhân: rút đúng lượng đó khỏi phân bổ + pool khác (theo tỉ lệ, tổng vẫn = |lệch|), đưa vào pool kind 'mixup'.
  // Hồ sơ quyết định tay không đụng; chạy lại cùng sự cố không trừ lần hai.
  async function dutyMarkMixup(caseId, o) {
    if (!o || !o.mixupId || !(Number(o.qty) > 0)) throw new Error('Cần mã sự cố và lượng đã ghép');
    const ref = C.fstore.collection(DUTY_CASES).doc(caseId), now = new Date(C.now()).toISOString();
    return C.fstore.runTransaction(async t => {
      const sn = await t.get(ref); if (!sn.exists) return false; const c = sn.data();
      if (_dutyProtected(c) || (c.mixupIds || []).includes(o.mixupId)) return false;
      const v = Number(c.variance) || 0, av = _dAbs(v), sign = v < 0 ? -1 : 1, cost = Number(c.costPerUnit) || 0;
      const PK = ['mixup', 'substitution'], kind = o.kind === 'substitution' ? 'substitution' : 'mixup';   // [23/10] dùng thay hợp lệ (BTP âm) cùng cơ chế
      const pool = c.pool || [], prev = pool.filter(x => PK.includes(x.kind)).reduce((a, x) => a + _dAbs(x.qty), 0);
      const take = round2(Math.min(Number(o.qty), av - prev)); if (!(take > 0.005)) return false;
      const rest = (c.allocations || []).concat(pool.filter(x => !PK.includes(x.kind))), total = rest.reduce((a, x) => a + _dAbs(x.qty), 0);
      const f = total > 0 ? Math.max(0, (total - take) / total) : 0;
      const scale = x => Object.assign({}, x, { qty: round2((Number(x.qty) || 0) * f), value: round2((Number(x.value) || 0) * f) });
      t.update(ref, { allocations: (c.allocations || []).map(scale),
        pool: pool.filter(x => PK.includes(x.kind)).concat(pool.filter(x => !PK.includes(x.kind)).map(scale),
          [{ kind, qty: round2(sign * take), value: round2(take * cost), reason: o.reason || (kind === 'substitution' ? 'dung_thay_the' : 'nghi_pha_nham'), mixupId: o.mixupId }]),
        mixupIds: C.FieldValue.arrayUnion(o.mixupId), revision: (Number(c.revision) || 0) + 1,
        history: C.FieldValue.arrayUnion({ at: now, type: 'mixup', mixupId: o.mixupId, qty: take, engineVersion: VERSION,
          before: { allocations: c.allocations || [], pool } }) });
      return true;
    });
  }
  async function dutyListOpenTasks() {
    // 'processing' = lượt xác minh đang làm hoặc bị đứt giữa chừng — vẫn hiện để làm lại (engine tự chặn nếu người khác đang xử lý).
    const snaps = await Promise.all([C.fstore.collection(DUTY_TASKS).where('status', '==', 'open').get(), C.fstore.collection(DUTY_TASKS).where('status', '==', 'processing').get()]);
    return [].concat(...snaps.map(sn => sn.docs)).map(d => Object.assign({ id: d.id }, d.data())).filter(t => !(_dMs(t.expireAt) <= C.now()))
      .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  }

  // [v11] Việc HOÀN TÁC phần ghi RT của lượt xác minh bị mất rào thế hệ — ghi BỀN (Firestore, lỗi thì hàng đợi cục bộ theo khoá riêng) NGAY SAU khi ghi node và TRƯỚC khi đọc rào:
  // đọc rào lỗi hay hoàn tác lỗi đều không để số tạm tồn tại vĩnh viễn — duty.recoverVerifyUndo() (POS gọi lúc check-in) xử lý tiếp: rào đã thuộc thế hệ mới hơn → hoàn tác; không → xác nhận hợp lệ.
  const UNDO_COLL = 'duty_verify_undo_gieogieo', UNDO_LS = 'ue_verify_undo_gieogieo__';
  const _undoMem = new Map();
  function _undoLocalRead() {
    try {
      if (typeof localStorage === 'undefined') return;
      const keys = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.indexOf(UNDO_LS) === 0) keys.push(k); }
      keys.forEach(k => { try { const r = JSON.parse(localStorage.getItem(k)); if (r && r.id && !_undoMem.has(r.id)) _undoMem.set(r.id, r); } catch (e) { /* bỏ qua khoá hỏng */ } });
    } catch (e) { /* không có localStorage */ }
  }
  async function _undoWrite(rec) {
    try { await _ueRetryAsync(() => C.fstore.collection(UNDO_COLL).doc(rec.id).set(_st(rec), { merge: true })); _undoMem.delete(rec.id); try { if (typeof localStorage !== 'undefined') localStorage.removeItem(UNDO_LS + rec.id); } catch (e) { /* bỏ qua */ } return true; }
    catch (e) { _undoMem.set(rec.id, rec); try { if (typeof localStorage !== 'undefined') localStorage.setItem(UNDO_LS + rec.id, JSON.stringify(rec)); } catch (e2) { /* bỏ qua */ } console.warn('[duty] không ghi được việc hoàn tác xác minh — giữ hàng đợi cục bộ', rec.id, e); return false; }
  }
  // Hoàn tác phần ghi của rec trên node RT: trừ ĐÚNG phần mình đã thêm vào (node chưa tồn tại trước đó thì phần thêm = cả `next`, bán xen sau đó thành nợ âm đúng như thực tế).
  async function _dutyUndoNode(rec) {
    let after = null, touched = false;
    const r = await _ueRetryAsync(() => _ueActiveUnitsRef(rec.prepId, true).child(rec.lotId).transaction(cur => {
      touched = false;
      if (!cur || cur.dutyVerifyOp !== rec.opId) return cur;                 // không còn là của lượt này (việc mới ghi đè / đã hoàn tác) — không đụng
      touched = true;
      const delta = rec.prev ? rec.next - rec.prev.unitBase : rec.next;
      if (!rec.prev && Math.abs((Number(cur.unitBase) || 0) - rec.next) <= 0.005) return null;       // node do mình dựng và chưa ai bán xen → gỡ
      cur.unitBase = round2((Number(cur.unitBase) || 0) - delta);
      cur.dutyVerifyOp = rec.prev && rec.prev.op ? rec.prev.op : null; cur.dutyVerifyGen = rec.prev && rec.prev.gen ? rec.prev.gen : null;
      return cur;
    }));
    // Đồng bộ phần còn lại của số liệu bán hàng từ RT hiện hành: bản sao Firestore của lô, tồn tổng và thiếu chờ đối chiếu. Lỗi → ném (việc hoàn tác còn pending, thử lại).
    // LUÔN chạy (kể cả khi RT đã được hoàn tác ở lượt trước — node không còn dấu của lượt này): tiến độ "đã hoàn tác RT" tách khỏi "đã đồng bộ"; đồng bộ từ RT là idempotent.
    after = r && r.snapshot ? r.snapshot.val() : null;
    if (after && Number.isFinite(Number(after.unitBase))) await _ueRetryAsync(() => _ueSyncPrepLot(rec.prepId, rec.lotId, after));   // theo phiên bản: không ghi đè số mới hơn
    if ((await _ueRecomputeCurrentStock(rec.prepId, 'prep_batches_gieogieo')) === null) throw new Error('không suy lại được tồn BTP sau hoàn tác');
  }
  // Lượt xác minh đã HOÀN TẤT hợp lệ? (hồ sơ vụ lệch mang verification.op = opId, ghi cùng transaction đóng việc). Rào mới hơn KHÔNG đủ để hoàn tác một lượt đã chốt.
  async function _dutyVerifyCompleted(rec) {
    if (!rec.caseId) return false;
    const d = await C.fstore.collection(DUTY_CASES).doc(rec.caseId).get();
    return !!(d.exists && d.data().verification && d.data().verification.op === rec.opId);
  }
  async function dutyRecoverVerifyUndo() {
    _undoLocalRead();
    const recs = new Map();
    try { (await C.fstore.collection(UNDO_COLL).where('status', '==', 'pending').get()).docs.forEach(d => recs.set(d.id, Object.assign({ id: d.id }, d.data()))); } catch (e) { console.warn('[duty] không đọc được việc hoàn tác xác minh', e); }
    _undoMem.forEach((r, id) => { if (r.status === 'pending' && !recs.has(id)) recs.set(id, r); });
    let done = 0;
    for (const rec of recs.values()) {
      let f;
      try { f = (await C.db.ref('duty_verify_fence_gieogieo/' + rec.prepId).once('value')).val(); } catch (e) { continue; }   // không đọc được rào → chưa xác nhận, giữ nguyên
      try { if (f && Number(f.gen) > Number(rec.gen) && !(await _dutyVerifyCompleted(rec))) await _dutyUndoNode(rec); } catch (e) { console.warn('[duty] hoàn tác xác minh lỗi — thử lại lần sau', rec.id, e); continue; }
      rec.status = 'done'; rec.doneAt = new Date(C.now()).toISOString(); await _undoWrite(rec); done++;
    }
    return done;
  }
  // Người KHÁC cân lại lúc đang bán (không khoá): mỗi lô chốt theo mốc sổ chụp lúc cân — số còn lại = số cân − phần đã bán
  // từ lúc cân. Sau đó giải vụ: lệch thật / A nhập sai (tự quy A) / tranh chấp (chủ quyết).
  // l: {prepId, prepName, unit, activeBatches, batchQty, batchWeighings, snaps:{batchId:{book,at}}}; task: dòng duty_tasks;
  // ctx: {now (ISO), staff:{id, fullName}, businessDate}.
  async function dutyVerifyCommit(l, task, ctx) {
    const now = ctx.now, st = ctx.staff, nowMs = _dMs(now);
    if (!st || !st.id) throw new Error('Thiếu người cân lại');
    if (st.id === task.firstById) throw new Error('Người cân lại phải khác người cân lần trước');
    if (l.prepId !== task.prepId) throw new Error('Bán thành phẩm đang cân không khớp với việc xác minh');
    const tRef = C.fstore.collection(DUTY_TASKS).doc(task.id);
    // GIÀNH việc bằng transaction, kèm TOKEN của lượt này:
    //  · việc trên server phải đúng THẾ HỆ với màn đang cầm (firstAt + caseId) — màn cũ không xử lý được việc mới;
    //  · người cân đầu kiểm tra trên dữ liệu VỪA ĐỌC (không tin task từ màn hình);
    //  · việc đang 'processing' còn mới (≤60 giây) thì KỂ CẢ cùng một nhân viên trên máy khác cũng bị từ chối;
    //  · lượt lỗi tự nhả việc về 'open' (xem release) nên làm lại ngay được; lượt chết hẳn thì sau 60 giây giành lại được.
    const token = P.key('tok', st.id, C.now(), Math.floor(C.random() * 1e9));
    let retry = false, rtStarted = false;
    // Dữ liệu lượt này (số cân, sổ lúc cân, bảng cân của từng lô) chốt TRƯỚC khi giành việc và LƯU BỀN trên việc: lượt lỗi giữa chừng được làm
    // tiếp bằng đúng dữ liệu này (không lấy số cân/sổ mới của màn mở lại), kể cả khi người khác giành lại sau 60 giây.
    const fromScreen = { at: now, lots: [] };
    for (const b of (l.activeBatches || [])) {
      const counted = Number((l.batchQty || {})[b.id]);
      if (!Number.isFinite(counted)) throw new Error('Chưa cân lô ' + (b.batchCode || ''));
      const sn = l.snaps && l.snaps[b.id];
      if (!(sn && sn.exact === true && Number.isFinite(Number(sn.book)))) (fromScreen.inexact = fromScreen.inexact || []).push(b.batchCode || b.id);   // thiếu snapshot / không chắc chính xác → không dùng để điều chỉnh kho
      const snapBook = sn && Number.isFinite(Number(sn.book)) ? Number(sn.book) : await dutyLotBookNow(l.prepId, b.id);
      fromScreen.lots.push({ id: b.id, batchCode: b.batchCode || '', qtyInitial: Number(b.qtyInitial) || 0, counted, snapBook, weighings: (l.batchWeighings || {})[b.id] || [] });
    }
    let attempt = fromScreen;
    const x = await C.fstore.runTransaction(async t => {
      const d = await t.get(tRef);
      if (!d.exists) throw new Error('Việc xác minh này đã được xử lý');
      const v = d.data();
      if ((v.firstAt || '') !== (task.firstAt || '') || (v.caseId || '') !== (task.caseId || '')) throw new Error('Việc xác minh đã thay đổi — tải lại màn cân lại');
      if (v.firstById === st.id) throw new Error('Người cân lại phải khác người cân lần trước');
      const age = v.processingAt ? C.now() - (_dMs(v.processingAt) || 0) : Infinity;
      if (v.status === 'open' || (v.status === 'processing' && age > DUTY.PROCESSING_STALE_MS)) {
        const reuse = !!(v.attempt && Array.isArray(v.attempt.lots) && (v.partialRt === true || v.status === 'processing'));
        retry = v.status === 'processing' || v.partialRt === true;
        if (!reuse && fromScreen.inexact && fromScreen.inexact.length) { const e = new Error('Không đủ dữ liệu để chốt sổ tại lúc cân của lô ' + fromScreen.inexact.join(', ') + ' — cân lại lô đó'); e.code = 'BOOK_INEXACT'; throw e; }
        attempt = reuse ? v.attempt : fromScreen;
        t.update(tRef, { status: 'processing', processingById: st.id, processingToken: token, processingAt: new Date(C.now()).toISOString(), attempt });
        return v;
      }
      if (v.status === 'processing') throw new Error('Việc xác minh đang xử lý ở máy khác — thử lại sau ít phút');
      throw new Error('Việc xác minh này đã được xử lý');
    });
    task = Object.assign({}, task, x, { id: task.id });
    const opId = 'verify_' + task.id + '_' + (_dMs(task.firstAt) || 0);
    const assertToken = async () => {
      const d = await tRef.get();
      if (!d.exists || d.data().processingToken !== token) throw new Error('Việc xác minh đã bị lượt khác giành — không ghi tiếp');
    };
    const release = async () => {
      try {
        await C.fstore.runTransaction(async t => {
          const d = await t.get(tRef); if (!d.exists) return;
          const v = d.data();
          if (v.status === 'processing' && v.processingToken === token) t.update(tRef, { status: 'open', processingToken: C.FieldValue.delete(), partialRt: rtStarted || v.partialRt === true });
        });
      } catch (e2) { console.warn('[duty] không nhả được việc xác minh (tự giành lại được sau 60 giây)', e2); }
    };
    try {
    const lots = []; let Bcount = 0, Bbook = 0;
    const gen = _dMs(task.firstAt) || 0;
    // [v10] HÀNG RÀO THẾ HỆ bền (duty_verify_fence_gieogieo/{prepId} = {gen}, KHÔNG xoá khi lô đóng): lượt cũ chậm không dựng lại / ghi đè RT của việc mới đã xong,
    // kể cả khi node đã bị gỡ về 0. RTDB không có transaction chéo đường dẫn nên: giành rào TRƯỚC, ghi node, đọc lại rào SAU — thấy thế hệ mới hơn thì HOÀN TÁC phần mình
    // vừa ghi (trừ đúng phần chênh mình thêm, giữ bán xen) rồi dừng.
    const fenceRef = C.db.ref('duty_verify_fence_gieogieo/' + l.prepId);
    const lostErr = () => { const e = new Error('Việc xác minh đã bị lượt khác giành — không ghi tiếp'); e.code = 'TOKEN_LOST'; return e; };
    const acquireFence = async () => { const r = await _ueRetryAsync(() => fenceRef.transaction(cur => (cur && Number(cur.gen) > gen ? undefined : { gen, at: C.now() }))); if (r && r.committed === false) throw lostErr(); };
    const fenceLost = async () => { const f = (await fenceRef.once('value')).val(); return !!(f && Number(f.gen) > gen); };
    const written = [];
    const rollbackWritten = async () => {
      for (const rec of written.slice().reverse()) {
        try { await _dutyUndoNode(rec); rec.status = 'done'; rec.doneAt = new Date(C.now()).toISOString(); await _undoWrite(rec); }
        catch (e) { console.warn('[duty] hoàn tác phần ghi RT lỗi — việc hoàn tác đã lưu bền, sẽ chạy lại', rec.lotId, e); }
      }
    };
    // Tiến độ TỪNG LÔ lưu bền trong attempt (rtDone) — thử lại không phải đoán "node không còn = đã xử lý" (lô chưa từng có node RT vẫn được dựng từ số Firestore).
    const markRtDone = async id => {
      await C.fstore.runTransaction(async t => {
        const d = await t.get(tRef);
        if (!d.exists || d.data().processingToken !== token) throw new Error('Việc xác minh đã bị lượt khác giành — không ghi tiếp');
        const at = d.data().attempt || attempt;
        t.update(tRef, { attempt: Object.assign({}, at, { lots: (at.lots || []).map(x => x.id === id ? Object.assign({}, x, { rtDone: true }) : x) }) });
      });
      attempt.lots.forEach(x => { if (x.id === id) x.rtDone = true; });
    };
    for (const a of attempt.lots) {
      const b = { id: a.id, batchCode: a.batchCode, qtyInitial: a.qtyInitial };
      const counted = Number(a.counted), snapBook = Number(a.snapBook);
      const curNow = await dutyLotBookNow(l.prepId, b.id);
      // Ghi RT bằng transaction: remain = số cân + (sổ hiện tại − sổ lúc cân) = số cân − bán + HOÀN sau mốc cân (có dấu, không kẹp). Nợ lô âm được giữ.
      // Dấu thao tác (dutyVerifyOp) trên chính node: lượt trước đã ghi thì lượt làm lại GIỮ NGUYÊN. Thế hệ (dutyVerifyGen = firstAt của việc) kiểm NGAY TRONG transaction RT:
      // lượt cũ chậm không ghi đè kết quả của việc mới hơn đã xác minh. Lô đã ghi (rtDone) mà node không còn thì không dựng lại.
      await assertToken();
      await acquireFence();
      rtStarted = true;
      let wrote = null;
      const res = await _ueRetryAsync(() => _ueActiveUnitsRef(l.prepId, true).child(b.id).transaction(cur => {
        wrote = null;
        if (cur && cur.dutyVerifyOp === opId) return cur;
        if (cur && Number(cur.dutyVerifyGen) > gen) return cur;
        if (!cur && a.rtDone) return;
        const base = cur && Number.isFinite(Number(cur.unitBase)) ? Number(cur.unitBase) : curNow;
        const next = round2(counted + (base - snapBook));
        wrote = { id: opId + '__' + b.id, prepId: l.prepId, lotId: b.id, opId, gen, caseId: task.caseId || '', prev: cur ? { unitBase: Number(cur.unitBase) || 0, op: cur.dutyVerifyOp || null, gen: cur.dutyVerifyGen || null } : null, base, next, status: 'pending', createdAt: new Date(C.now()).toISOString() };
        const node = { code: (cur && cur.code) || b.batchCode || '', itemName: (cur && cur.itemName) || l.prepName || '', unit: (cur && cur.unit) || l.unit || '',
          capacity: (cur && cur.capacity) || Number(b.qtyInitial) || counted, openedAt: (cur && cur.openedAt) || C.now(), unitBase: next, dutyVerifyOp: opId, dutyVerifyGen: gen };
        return node;                                                    // chg/chgBase/revOps được bộ bọc RT giữ và ghi delta (cur → node)
      }));
      if (wrote && res && res.committed !== false) { written.push(wrote); await _undoWrite(wrote); }   // lưu bền việc hoàn tác TRƯỚC khi đọc rào
      let lost;
      try { lost = await fenceLost(); }
      catch (e) { throw new Error('Chưa xác nhận được rào thế hệ của lượt xác minh — phần ghi RT được giữ chờ xác nhận/hoàn tác tự động (' + (e && e.message || e) + ')'); }
      if (lost) { await rollbackWritten(); throw lostErr(); }
      if (wrote && res && res.committed !== false) { wrote.status = 'done'; wrote.doneAt = new Date(C.now()).toISOString(); await _undoWrite(wrote); }
      const node = (res && res.snapshot && res.snapshot.val()) || (a.rtDone ? { unitBase: 0 } : { unitBase: round2(counted + (curNow - snapBook)) });
      await markRtDone(b.id);
      lots.push({ b, counted, snapBook, weighings: a.weighings || [], remain: round2(Number(node.unitBase) || 0) });
      Bcount += counted; Bbook += snapBook;
    }
    Bcount = round2(Bcount); Bbook = round2(Bbook);
    // Giải vụ
    const cRef = C.fstore.collection(DUTY_CASES).doc(task.caseId);
    const cs = (await cRef.get()).data() || {};
    const fromMs = _dMs(task.firstAt);
    const rows = await dutyLoadPrepTx(l.prepId, fromMs, nowMs);
    const clean = dutyIsClean(rows, fromMs, nowMs);
    const res2 = dutyResolveVerification({ a: { count: task.countedQty, book: task.bookBeforeCount }, b: { count: Bcount, book: Bbook }, base: task.usageBase, clean });
    const prep = { id: l.prepId, name: l.prepName, unit: l.unit, costPerUnit: Number(cs.costPerUnit) || 0, batchYield: 0 };
    try { const pd = await C.fstore.collection('prep_items_gieogieo').doc(l.prepId).get(); if (pd.exists) { prep.costPerUnit = Number(pd.data().costPerUnit) || prep.costPerUnit; prep.batchYield = Number(pd.data().batchYield) || 0; } } catch (e) { /* giữ số cũ */ }
    const cFrom = cs.interval && _dMs(cs.interval.from), cTo = cs.interval && _dMs(cs.interval.to);
    const patch = { verification: { op: opId, outcome: res2.outcome, byId: st.id, by: st.fullName || '', at: now, bCount: Bcount, bBook: Bbook, dB: res2.dB, clean }, history: C.FieldValue.arrayUnion({ at: now, type: 'verify', outcome: res2.outcome, by: st.fullName || '', dB: res2.dB }) };
    const responsibility = res2.outcome === 'entry_error'
      ? { employeeId: task.firstById, employeeName: task.firstBy, role: 'người cân sai (đã xác minh)', status: 'assigned', reason: 'Cân lại lệch so với số đã ghi' }
      : res2.outcome === 'dispute' ? { employeeId: '', employeeName: '', role: 'tranh chấp — chờ quản lý quyết', status: 'pending' } : null;
    if (res2.outcome === 'dispute') {
      Object.assign(patch, { status: 'dispute', allocations: [], parts: [], pool: [{ kind: 'dispute', qty: cs.variance, value: cs.value, reason: 'hai_lan_can_lech_nhau_nhieu' }], confidence: 'weak', verified: false, needsNotify: true });
    } else if (cFrom != null && cTo != null) {
      const ee = res2.outcome === 'entry_error' ? { qty: res2.entryErrorQty, byId: task.firstById, byName: task.firstBy, clean: res2.clean !== false } : null;
      const c = await dutyCompute({ prep, fromMs: cFrom, toMs: cTo, variance: cs.variance, book: cs.book, entryError: ee, verified: true });
      Object.assign(patch, { status: 'auto', verified: true, allocations: c.result.allocations, parts: c.result.parts, pool: c.result.pool, confidence: c.result.confidence, notes: c.result.notes, kind: c.result.kind,
        usageTotal: c.usageTotal, usageEvents: c.usageEvents, usageRefs: c.usageRefs, bias: c.bias, entryErrorConfirmed: !!ee, entryErrorQty: ee ? ee.qty : 0 });
    } else {
      Object.assign(patch, { status: 'closed_pool', verified: true });
    }
    await assertToken();
    // Lô: chốt trạng thái RT trong CÙNG một transaction quyết định có gỡ node hay không (về 0 mới gỡ; vừa có bán xen làm âm thì giữ nợ),
    // rồi đồng bộ bản Firestore theo RT hiện hành, đọc lại tối đa 3 vòng. Ghi lô lỗi (sau thử lại) thì BÁO LỖI — không đóng việc.
    for (const x of lots) {
      await assertToken();
      const ref = _ueActiveUnitsRef(l.prepId, true).child(x.b.id);
      const wLo = x.weighings || [];
      const v0 = (await ref.once('value')).val();
      let lastRev;
      const rr = await _ueRetryAsync(() => ref.transaction(cur => {
        const src = cur == null ? v0 : cur;
        if (!src) return;
        lastRev = src.rev;
        return Math.abs(Number(src.unitBase) || 0) <= 0.005 ? null : src;
      }));
      const after = rr && rr.snapshot ? rr.snapshot.val() : null;
      const closed = !after;
      const live = after && Number.isFinite(Number(after.unitBase)) ? round2(Number(after.unitBase)) : 0;
      const always = wLo.length ? { countWeighMethod: 'vessel', countWeighings: wLo, countWeighedAt: now } : undefined;
      const extra = closed ? { status: 'used_up', usedUpAt: now } : undefined;     // trạng thái đóng chỉ áp dụng khi số đóng được nhận (không đè lô đã dựng lại)
      // [v15] đóng lô mang PHIÊN BẢN: rev của node vừa gỡ + 1 (bền trên Firestore sau khi gỡ node) — lượt đóng chậm không đè lô được dựng lại với rev mới hơn.
      const closeNode = closed ? (lastRev !== undefined ? { unitBase: 0, rev: Number(lastRev) + 1 } : { unitBase: 0 }) : after;
      await _ueRetryAsync(() => _ueSyncPrepLot(l.prepId, x.b.id, closeNode, extra, always));
      x.remain = live;
    }
    // Tồn tổng: bước RIÊNG, suy từ các lô (không gán số riêng của lần cân này).
    await _ueRecomputeCurrentStock(l.prepId, 'prep_batches_gieogieo').catch(() => {});
    // Sổ: điều chỉnh = ĐÚNG phần B cân khác sổ lúc cân (Σ số cân − Σ sổ lúc cân của các lô đã cân) — không lẫn với bán xen hay lô mới.
    const adjust = round2(Bcount - Bbook);
    const prepRef = C.fstore.collection('prep_items_gieogieo').doc(l.prepId);
    await C.fstore.runTransaction(async t => {
      const td = await t.get(tRef);                                  // quyền ghi kiểm NGAY trong giao dịch: lượt đã hết quyền không ghi đè sổ/mốc đếm
      if (!td.exists || td.data().processingToken !== token) throw new Error('Việc xác minh đã bị lượt khác giành — không ghi sổ');
      const doc = await t.get(prepRef), latestCase=await t.get(cRef); if (!doc.exists) return;
      const allowResponsibility=latestCase.exists&&!_dutyProtected(latestCase.data())&&latestCase.data().status!=='contested';
      const d = doc.data(), cur = Number(d.currentStock) || 0, gia = Number(d.costPerUnit) || 0;
      t.update(prepRef, { updatedAt: now, lastCount: { at: now, qty: round2(cur), byId: st.id, by: st.fullName || '', businessDate: ctx.businessDate, suspect: false, kind: 'verify', taskId: task.id } });
      if (adjust !== 0) t.set(C.fstore.collection(P.prepTx()).doc('prep_' + opId), _st({
        prepId: l.prepId, prepCode: d.code || '', prepName: l.prepName || '', unit: l.unit || '', type: 'ADJUSTMENT', qty: adjust, resultingStock: round2(cur),
        totalCost: round2(Math.abs(adjust) * gia), costPerUnit: gia, note: 'Cân lại xác minh số đếm của ' + (task.firstBy || '') + ' (' + res2.outcome + ')',
        staff: st.fullName || '', staffEmployeeId: st.id, referenceId: task.caseId, createdAt: now, businessDate: ctx.businessDate, source: _src(), fromPrepVerify: true, dutyCaseId: task.caseId,
        ...(responsibility && allowResponsibility ? { responsibility } : {}) }));
    });
    const committedCase=await C.fstore.runTransaction(async t => {
      const d = await t.get(tRef), current = await t.get(cRef);
      if (!d.exists || d.data().processingToken !== token) throw new Error('Việc xác minh đã bị lượt khác giành — không ghi hồ sơ / đóng việc');
      const latest=current.exists?current.data():{};
      const protectedDecision=_dutyProtected(latest)||latest.status==='contested'||(Number(latest.revision)||0)!==(Number(cs.revision)||0);
      t.update(cRef, protectedDecision ? {verification:patch.verification,history:patch.history,revision:(Number(latest.revision)||0)+1} : Object.assign({},patch,{revision:(Number(latest.revision)||0)+1}));                                         // hồ sơ vụ lệch + đóng việc cùng một giao dịch, cùng kiểm quyền
      t.update(tRef, { status: 'done', outcome: res2.outcome, verifiedById: st.id, verifiedBy: st.fullName || '', verifiedAt: now, dB: res2.dB, bCount: Bcount, bBook: Bbook });
      return protectedDecision?latest:Object.assign({},latest,patch);
    });
    const merged = Object.assign({}, committedCase, { id: task.caseId });
    if (res2.outcome === 'entry_error')
      await dutyAlert(merged, 'entry_error', task.firstBy + ' nhập sai số ' + (l.prepName || '') + ' (' + fmtPrepQty(res2.entryErrorQty) + ' ' + (l.unit || '') + ') — ' + (st.fullName || '') + ' cân lại', 'warning').catch(() => {});
    if (res2.outcome === 'dispute')
      await dutyAlert(merged, 'dispute', 'Hai lần cân lệch nhau nhiều — cần quy trách nhiệm: ' + (l.prepName || ''), 'danger').catch(() => {});
    return { outcome: res2.outcome, dB: res2.dB, caseId: task.caseId, adjust };
    } catch (err) {
      await release();
      throw err;
    }
  }

  // ── Quản lý / nhân viên tác động lên vụ lệch ──
  async function _dutyCase(caseId) {
    const ref = C.fstore.collection(DUTY_CASES).doc(caseId), s = await ref.get();
    if (!s.exists) throw new Error('Không thấy vụ lệch ' + caseId);
    return { ref, c: s.data() };
  }
  async function _dutyAlertDone(caseId, by) {
    const snap = await C.fstore.collection('alerts_gieogieo').where('caseId', '==', caseId).get().catch(() => null);
    if (snap) await Promise.all(snap.docs.map(d => d.ref.update({ status: 'resolved', resolvedAt: new Date(C.now()).toISOString(), resolvedBy: by || '' }).catch(() => {})));
  }
  // Chủ chia lại: o = {kind:'manual'|'entry_error'|'recipe'|'waived', shares:[{employeeId, employeeName, share 0..1}], reason, by:{id,name}}
  async function dutyReassign(caseId, o) {
    const ref=C.fstore.collection(DUTY_CASES).doc(caseId);
    const result=await C.fstore.runTransaction(async t=>{
    const sn=await t.get(ref);if(!sn.exists)throw new Error('Không thấy vụ lệch');const c=sn.data();
    if (!o || !String(o.reason || '').trim()) throw new Error('Cần nhập lý do');
    const v = Number(c.variance) || 0, cost = Number(c.costPerUnit) || 0, kind = o.kind || 'manual';
    let allocations = [], pool = [];
    if (kind === 'recipe') pool = [{ kind: 'recipe', qty: v, value: round2(_dAbs(v) * cost), reason: 'chu_xac_nhan_dinh_muc' }];
    else if (kind === 'waived') pool = [{ kind: 'waived', qty: v, value: round2(_dAbs(v) * cost), reason: 'chu_mien' }];
    else {
      const sh = (o.shares || []).filter(x => Number(x.share) > 0); const sum = sh.reduce((s, x) => s + Number(x.share), 0);
      if (!sh.length || sum > 1.0001) throw new Error('Tỉ lệ chia không hợp lệ');
      allocations = sh.map(x => { const q = round2(v * Number(x.share)); return { employeeId: x.employeeId || '', employeeName: x.employeeName || '', qty: q, value: round2(_dAbs(q) * cost), share: round2(Number(x.share) * 1000) / 1000, basis: ['chu_quyet_dinh'], confidence: 'strong' }; });
      const left = round2(v - allocations.reduce((s, a) => s + a.qty, 0));
      if (_dAbs(left) >= DUTY.RESOLUTION) pool = [{ kind: 'unknown', qty: left, value: round2(_dAbs(left) * cost), reason: 'chu_chua_quy_het' }];
    }
    const now = new Date(C.now()).toISOString();
    t.update(ref,_st({ revision:(Number(c.revision)||0)+1, status: 'manual', manualKind: kind, allocations, pool, parts: [{ kind: 'manual', qty: v, allocations }], confidence: 'strong', verified: true, needsNotify: false,
      manual: { by: (o.by && o.by.name) || '', byId: (o.by && o.by.id) || '', at: now, reason: o.reason },
      history: C.FieldValue.arrayUnion({ at: now, type: 'reassign', kind, by: (o.by && o.by.name) || '', reason: o.reason, before: { allocations: c.allocations || [], pool: c.pool || [], status: c.status } }) }));
    return {allocations,pool};
    });
    await _dutyAlertDone(caseId, o.by && o.by.name);
    return result;
  }
  // Nhân viên phản đối phần của mình.
  async function dutyContest(caseId,o) {
    if(!o||!o.byId||!String(o.reason||'').trim())throw new Error('Cần PIN và lý do');
    const ref=C.fstore.collection(DUTY_CASES).doc(caseId),now=new Date(C.now()).toISOString();
    const c=await C.fstore.runTransaction(async t=>{
      const sn=await t.get(ref);if(!sn.exists)throw new Error('Không thấy vụ lệch');const c=sn.data();
      if(!(c.allocations||[]).some(a=>a.employeeId===o.byId)&&!(c.countedBy&&c.countedBy.id===o.byId))throw new Error('Vụ này không có phần của bạn');
      if(c.status==='contested')return c;
      t.update(ref,{status:'contested',revision:(Number(c.revision)||0)+1,contest:{byId:o.byId,by:o.byName||'',reason:o.reason,at:now,previousStatus:c.status},
        history:C.FieldValue.arrayUnion({at:now,type:'contest',by:o.byName||'',reason:o.reason})});return c;
    });
    await dutyAlert(Object.assign({},c,{status:'contested',id:caseId}),'contest',(o.byName||'')+' phản đối phần trách nhiệm — '+(c.prepName||''),'warning').catch(()=>{});
  }
  async function dutyKeep(caseId,o) {
    const ref=C.fstore.collection(DUTY_CASES).doc(caseId),now=new Date(C.now()).toISOString();
    await C.fstore.runTransaction(async t=>{const sn=await t.get(ref);if(!sn.exists||sn.data().status!=='contested')throw new Error('Vụ này không có phản đối');const c=sn.data();
      t.update(ref,{status:(c.contest&&c.contest.previousStatus)||'auto',revision:(Number(c.revision)||0)+1,
        history:C.FieldValue.arrayUnion({at:now,type:'keep',by:(o.by&&o.by.name)||'',reason:o.reason||''})});});
    await _dutyAlertDone(caseId,o.by&&o.by.name);
  }
  async function dutyResetBaseline(prepId, by) {
    const now = new Date(C.now()).toISOString();
    await C.fstore.collection(DUTY_CFG).doc('current').set(_st({ baselineResetAt: { [prepId]: now }, updatedAt: now, updatedBy: by || '' }), { merge: true });
    return now;
  }
  async function dutyListCases(fromDate, toDate) {
    const snap = await C.fstore.collection(DUTY_CASES).where('businessDate', '>=', fromDate).where('businessDate', '<=', toDate).get();
    return snap.docs.map(d => Object.assign({ id: d.id }, d.data())).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }


  // ════════════════════════ [v5] TÓM TẮT NGÀY — NL/BTP đi đâu, lệch ở đâu, ai chịu ════════════════════════
  // Hàm THUẦN dựng bảng từ dữ liệu của MỘT ngày kinh doanh. inp: {day, stockTx[], prepTx[], cases[], anomalies[], items:{id:{name,unit,costPerUnit}}, preps:{id:{...}}}
  function dutyBuildDigest(inp) {
    const rowsOf = {};
    const get = (kind, id) => { const k = kind + ':' + id; return rowsOf[k] || (rowsOf[k] = { kind, id, name: '', unit: '', costPerUnit: 0, flows: { sales: 0, cooking: 0, produced: 0, wasteDeclared: 0, received: 0, countVariance: 0, otherAdjust: 0 }, anomalies: 0, anomalyQty: 0, cases: [] }); };
    const meta = (r, src) => { const m = (src && src[r.id]) || {}; r.name = m.name || r.name || r.id; r.unit = m.unit || r.unit || ''; r.costPerUnit = Number(m.costPerUnit) || r.costPerUnit || 0; };
    const isBill = t => /^bill_/.test(String(t.referenceId || t.id || ''));
    (inp.stockTx || []).forEach(t => {
      if (!t.itemId) return;
      const r = get('nl', t.itemId), q = Number(t.qty) || 0, ty = String(t.type || '').toUpperCase();
      if (ty === 'CONSUMPTION') { if (isBill(t)) r.flows.sales += -q; else r.flows.cooking += -q; }
      else if (ty === 'WASTE' && t.wasteKind !== 'shift_weigh') r.flows.wasteDeclared += _dAbs(q);
      else if (ty === 'RECEIVING') r.flows.received += q;
      else if (t.wasteKind === 'shift_weigh') r.flows.countVariance += q;
      else if (ty === 'ADJUSTMENT') { if (t.reversal === true) r.flows.sales += -q; else r.flows.otherAdjust += q; }
    });
    (inp.prepTx || []).forEach(t => {
      if (!t.prepId) return;
      const r = get('prep', t.prepId), q = Number(t.qty) || 0, ty = String(t.type || '').toUpperCase();
      if (ty === 'CONSUMPTION') r.flows.sales += -q;
      else if (ty === 'PRODUCTION') r.flows.produced += q;
      else if (ty === 'WASTE') r.flows.wasteDeclared += _dAbs(q);
      else if (ty === 'ADJUSTMENT') { if (t.reversal === true) r.flows.sales += -q; else if (t.fromPrepCount || t.fromPrepVerify) r.flows.countVariance += q; else r.flows.otherAdjust += q; }
    });
    (inp.anomalies || []).forEach(a => { if (!a.itemId) return; const r = get('nl', a.itemId); r.anomalies++; r.anomalyQty += Number(a.qty) || 0; });
    (inp.cases || []).forEach(c => { if (!c.prepId) return; get(c.type === 'nl' ? 'nl' : 'prep', c.prepId).cases.push(c); });
    const totals = { person: 0, recipe: 0, unknown: 0, dispute: 0, waived: 0, varianceValue: 0 };
    const items = Object.keys(rowsOf).map(k => rowsOf[k]).map(r => {
      meta(r, r.kind === 'nl' ? inp.items : inp.preps);
      const cs = r.cases;
      const variance = round2(cs.reduce((s, c) => s + (Number(c.variance) || 0), 0));
      const value = round2(cs.reduce((s, c) => s + (Number(c.value) || 0), 0));
      const byEmp = {};
      cs.forEach(c => (c.allocations || []).forEach(a => { const key = a.employeeId || a.employeeName; const o = byEmp[key] || (byEmp[key] = { employeeId: a.employeeId, employeeName: a.employeeName, qty: 0, value: 0, confidence: a.confidence }); o.qty = round2(o.qty + a.qty); o.value = round2(o.value + a.value); if (a.confidence === 'strong') o.confidence = 'strong'; }));
      const pool = { recipe: 0, unknown: 0, dispute: 0, waived: 0 };
      cs.forEach(c => (c.pool || []).forEach(p => { const v = _dAbs(Number(p.value) || 0); if (p.kind === 'recipe') pool.recipe += v; else if (p.kind === 'dispute') pool.dispute += v; else if (p.kind === 'waived') pool.waived += v; else pool.unknown += v; }));
      const person = Object.keys(byEmp).reduce((s, k) => s + _dAbs(byEmp[k].value), 0);
      totals.person += person; totals.recipe += pool.recipe; totals.unknown += pool.unknown; totals.dispute += pool.dispute; totals.waived += pool.waived; totals.varianceValue += value;
      const open = cs.filter(c => c.status === 'dispute' || c.status === 'contested' || c.status === 'pending_verify');
      const status = cs.some(c => c.dangPhanBo) ? 'dang_phan_bo' : !cs.length ? 'ok' : (cs.some(c => c.status === 'dispute' || c.status === 'contested') ? 'cho_quyet' : (cs.some(c => c.status === 'pending_verify') ? 'cho_xac_minh' : (pool.unknown > 0 && person === 0 ? 'chua_quy' : 'da_quy')));
      Object.keys(r.flows).forEach(f => { r.flows[f] = round2(r.flows[f]); });
      return Object.assign(r, { variance, value, allocations: Object.keys(byEmp).map(k => byEmp[k]).sort((a, b) => _dAbs(b.value) - _dAbs(a.value)), pool, status, openCaseIds: open.map(c => c.id), caseIds: cs.map(c => c.id) });
    });
    Object.keys(totals).forEach(k => { totals[k] = round2(totals[k]); });
    items.sort((a, b) => (b.value - a.value) || (_dAbs(b.flows.sales + b.flows.cooking) - _dAbs(a.flows.sales + a.flows.cooking)));
    const lech = items.filter(i => i.cases.length);
    const needs = items.filter(i => i.status === 'cho_quyet' || i.status === 'cho_xac_minh' || i.status === 'dang_phan_bo');
    const fmtN = n => (Math.round(n * 10) / 10).toLocaleString('vi-VN');
    const money = n => Math.round(n).toLocaleString('vi-VN') + 'đ';
    const lines = [];
    lines.push(lech.length ? lech.length + ' NL/BTP có lệch, tổng ' + money(totals.varianceValue) + ': đã quy cho người ' + money(totals.person) + ', lỗi định mức ' + money(totals.recipe) + ', chưa quy ' + money(totals.unknown) + (totals.dispute ? ', chờ bạn quyết ' + money(totals.dispute) : '') + '.' : 'Không có NL/BTP nào lệch.');
    lech.slice(0, 5).forEach(i => lines.push((i.kind === 'nl' ? 'NL ' : 'BTP ') + i.name + ' lệch ' + (i.variance > 0 ? '+' : '−') + fmtN(_dAbs(i.variance)) + ' ' + i.unit + ' (' + money(i.value) + ')' +
      (i.allocations.length ? ': ' + i.allocations.slice(0, 3).map(a => (a.employeeName || '?') + ' ' + money(a.value)).join(', ') : ': chưa quy được') + (i.status === 'cho_quyet' ? ' — CHỜ BẠN QUYẾT' : i.status === 'dang_phan_bo' ? ' — đang xử lý phân bổ' : i.status === 'cho_xac_minh' ? ' — chờ người khác cân lại' : '')));
    if (needs.length) lines.push(needs.length + ' vụ cần bạn hoặc người khác xử lý.');
    return { day: inp.day, items, totals, lines, needsAttention: needs.map(i => i.id), itemCount: items.length, lechCount: lech.length };
  }
  // [REVIEW-6 · 03] Lượt cân / báo hết do Engine 2 phân bổ không có hồ sơ ở duty_cases — đọc hồ sơ Engine 2 theo MÃ DÒNG sổ,
  // chưa phân bổ xong thì vẫn hiện là lệch «đang xử lý phân bổ» (không được ghi «không có lệch»).
  async function dutyPhanBoCases(stockTx, items) {
    const rows = stockTx.filter(t => t.id && !t.voided && String(t.type || '').toUpperCase() === 'WASTE' && (t.engine2Owner || /^finish_.+_WASTE$/.test(t.id)));
    if (!rows.length) return [];
    const hoSo = {}, coll = C.fstore.collection('duty_digests_gieogieo').doc('_engine2').collection('cases');
    for (let i = 0; i < rows.length; i += 10) (await coll.where('sourceId', 'in', rows.slice(i, i + 10).map(t => t.id)).get()).forEach(d => {
      const c = d.data(); if (c.mode !== 'active' || c.status === 'voided' || c.status === 'superseded') return;
      const cu = hoSo[c.sourceId]; if (!cu || (Number(c.revision) || 0) > (Number(cu.revision) || 0)) hoSo[c.sourceId] = c;
    });
    return rows.map(t => {
      const hs = hoSo[t.id], r = t.responsibility || {}, tayChu = ['assigned_by_manager', 'manual'].includes(r.status);
      if (!hs && !t.engine2Owner) return null;
      const qty = _dAbs(Number(t.qty) || 0), it = items[t.itemId] || {};
      const value = round2(_dAbs(Number(t.totalCost) || 0) || qty * (Number(t.costPerUnit) || Number(it.costPerUnit) || 0));
      const c = { id: 'e2_' + t.id, type: 'nl', prepId: t.itemId, variance: -qty, value, allocations: [], pool: [], status: 'auto' };
      if (tayChu && r.employeeId) c.allocations = [{ employeeId: r.employeeId, employeeName: r.employeeName || '', qty, value }];
      else if (!hs || !['decided', 'closed'].includes(hs.status)) Object.assign(c, { status: 'pending_verify', dangPhanBo: true });
      else {
        const tong = Number(hs.quantity) || qty;
        c.allocations = (hs.allocations || []).map(a => ({ employeeId: a.employeeId, employeeName: a.employeeName, qty: round2(qty * (Number(a.qty) || 0) / tong), value: round2(value * (Number(a.qty) || 0) / tong) }));
        const du = round2(tong - (hs.allocations || []).reduce((n, a) => n + (Number(a.qty) || 0), 0));
        if (du > 0.005) c.pool = [{ kind: 'unknown', value: round2(value * du / tong) }];
      }
      return c;
    }).filter(Boolean);
  }
  async function dutyDigest(day) {
    const q = (coll) => C.fstore.collection(coll).where('businessDate', '==', day).get().then(s => s.docs.map(d => Object.assign({ id: d.id }, d.data())));
    const [stockTx, prepTx, cases, anomalies, itemsSnap, prepsSnap] = await Promise.all([q(P.stockTx()), q(P.prepTx()), q(DUTY_CASES), q(STOCK_ANOMALY_COLL),
      C.fstore.collection('inventory_items_gieogieo').get(), C.fstore.collection('prep_items_gieogieo').get()]);
    stockTx.push(...await saleRows({ kind: 'nl', day })); prepTx.push(...await saleRows({ kind: 'prep', day }));   // [E3-BÁN]
    const items = {}, preps = {};
    itemsSnap.docs.forEach(d => { const x = d.data(); items[d.id] = { name: x.name, unit: x.unit, costPerUnit: x.costPerUnit }; });
    prepsSnap.docs.forEach(d => { const x = d.data(); preps[d.id] = { name: x.name, unit: x.unit, costPerUnit: x.costPerUnit }; });
    cases.push(...await dutyPhanBoCases(stockTx, items));
    const dg = dutyBuildDigest({ day, stockTx, prepTx, cases, anomalies, items, preps });
    dg.choPhanBo = cases.filter(c => c.dangPhanBo).length;
    return dg;
  }
  // Lập và LƯU tóm tắt ngày + thông báo cho chủ (gọi khi đóng ngày). Chờ các việc duty chạy nền xong trước.
  // Phân bổ chạy sau khi đóng ngày → tóm tắt còn «đang xử lý» được lập lại khi đã có kết quả (chỉ ghi khi nội dung đổi).
  async function dutyRefreshDigest(day) {
    const s = await C.fstore.collection('duty_digests_gieogieo').doc(day).get();
    if (!s.exists || !s.data().choPhanBo) return false;
    const dg = await dutyDigest(day);
    if (JSON.stringify(dg.lines) === JSON.stringify(s.data().lines)) return false;
    await dutyWriteDigest(day); return true;
  }
  async function dutyWriteDigest(day) {
    await dutyFlush();
    const dg = await dutyDigest(day), now = new Date(C.now()).toISOString();
    const top = dg.items.filter(i => i.cases.length).slice(0, 12).map(i => ({ kind: i.kind, id: i.id, name: i.name, unit: i.unit, variance: i.variance, value: i.value, status: i.status,
      allocations: i.allocations.slice(0, 4).map(a => ({ employeeId: a.employeeId, employeeName: a.employeeName, value: a.value })), pool: i.pool }));
    await C.fstore.collection('duty_digests_gieogieo').doc(day).set(_st({ day, generatedAt: now, totals: dg.totals, lines: dg.lines, top, itemCount: dg.itemCount, lechCount: dg.lechCount, needsAttention: dg.needsAttention, choPhanBo: dg.choPhanBo || 0 }));
    await C.fstore.collection('alerts_gieogieo').doc('duty_digest_' + day).set(_st({ type: 'duty_digest', severity: dg.needsAttention.length ? 'warning' : 'info', status: 'new', businessDate: day, createdAt: now,
      title: 'Tóm tắt ngày ' + day + ' — ' + (dg.lechCount ? dg.lechCount + ' NL/BTP lệch' : 'không có lệch'), lines: dg.lines, totals: dg.totals, needsAttention: dg.needsAttention.length }), { merge: true });
    return dg;
  }

  // ════════════════════════ [E3-BÁN] LÕI GHI MỘT LƯỢT KHI BÁN ════════════════════════
  // Bật bằng init({saleCore:true}); mặc định TẮT → mọi đường cũ y như v22.
  // Một lượt RT.update gồm bill + increment(−lượng) trên từng tem / lô → cùng vào hoặc cùng không. Đường bán không đọc/ghi
  // Firestore; ngoại lệ duy nhất: món KHÔNG có mã mở → Sổ lệch (nguyên liệu) / «âm chờ đối chiếu» (bán thành phẩm).
  // Bill nằm chắc trong hộp chờ IndexedDB trước khi gửi; gửi lại bao nhiêu lần cũng chỉ trừ một lần.
  // Bắt buộc dùng luật RT ở tools/loi_ghi/rules_thu.json (thiếu luật thì hai máy bán cùng lúc làm âm tem sai chỗ).
  // Kế hoạch: «Posgieo 2.0/KE_HOACH_TAC_VU_NEN_CHOT.md» mục 4.
  const SALE_ROOT='orders_gieogieo', SALE_MARKS='checkout_side_effects_gieogieo', SALE_TRIES=8, SALE_BAD_KEY=/[.#$\[\]\/~]/;
  const _r3=n=>Math.round((Number(n)||0)*1000)/1000;
  const _saleToken=()=>Array.from(C.randomBytes(new Uint8Array(10)),x=>(x%36).toString(36)).join('');
  const _saleRefId=(id,at)=>/^bill_/.test(id)?id:'bill_'+at+'_'+id;
  function _saleDayPath(day){
    const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day||''));
    if(!m)throw new Error('sale: ngày bán không hợp lệ: '+day);
    return SALE_ROOT+'/'+m[1]+'/'+m[2]+'/'+m[3];
  }
  function _saleIdbOutbox(name){
    let db=null;
    const open=()=>db||(db=new Promise((ok,no)=>{const q=root.indexedDB.open(name,1);
      q.onupgradeneeded=()=>q.result.createObjectStore('cho',{keyPath:'id'});q.onsuccess=()=>{q.result.onclose=()=>{db=null;};ok(q.result);};q.onerror=()=>{db=null;no(q.error);};}));
    // «strict»: xuống đĩa rồi mới báo xong (bước thử: localStorage mất bill khi app bị tắt ngang).
    const tx=async(mode,fn)=>{let d=await open(),t;try{t=d.transaction('cho',mode,{durability:'strict'});}catch(e){if(e.name!=='InvalidStateError')throw e;db=null;d=await open();t=d.transaction('cho',mode,{durability:'strict'});}
      return new Promise((ok,no)=>{const q=fn(t.objectStore('cho'));
      t.oncomplete=()=>ok(q&&q.result);t.onerror=t.onabort=()=>no(t.error);});};
    return {put:e=>tx('readwrite',s=>s.put(e)),del:id=>tx('readwrite',s=>s.delete(id)),all:()=>tx('readonly',s=>s.getAll())};
  }
  let _sale=null;
  function _saleState(){
    if(!C.saleCore)throw new Error('sale: lõi ghi mới chưa bật (init saleCore:true)');
    if(!_sale||_sale.ctx!==C)_sale={ctx:C,box:null,han:null,cache:{},watch:{},chain:{},busy:{},sold:{},days:{},seq:0};
    return _sale;
  }
  function _saleBox(S){
    if(!S.box){
      S.box=C.saleOutbox||(root.indexedDB?_saleIdbOutbox('gieo_hop_cho_'+C.storeId):null);
      if(!S.box)throw new Error('sale: máy không có IndexedDB — không nhận bán vì tắt app sẽ mất bill');
    }
    return S.box;
  }
  async function _saleRead(path){const r=C.db.ref(path);return (await (r.get?r.get():r.once('value'))).val();}
  function _saleWatch(S,id){
    return S.watch[id]||(S.watch[id]=new Promise((ok,no)=>{
      C.db.ref('active_units_gieogieo/'+id).on('value',s=>{S.cache[id]=s.val()||{};ok();},err=>{delete S.watch[id];no(err);});
    }));
  }
  async function _saleUpdate(S,up){
    S.days={};
    if(C.rootRef){const o={};Object.keys(up).forEach(k=>{o[pathFor(k,C.storeId)]=up[k];});return C.rootRef().update(o);}
    if(C.storeId!=='gg01')throw new Error('sale: quán '+C.storeId+' cần rootRef (lớp đường dẫn hiện chưa ghi được nhiều nhánh một lượt)');
    return C.db.ref().update(up);
  }
  // Hạn dùng của tem / lô đang mở (Firestore giữ, RT không có). «Chưa biết hạn» khác «không có hạn»: mã chưa thấy
  // trong dữ liệu hạn (bản lưu tạm rỗng, máy chủ chưa trả lời) thì không tự trừ vào đó — bill vẫn lưu, chờ xác nhận nguồn.
  function _saleHan(S){
    if(S.han)return S.han.san;
    const h=S.han={nl:{},btp:{},chac:{nl:false,btp:false}};
    const nghe=(q,khoa,lay)=>new Promise(ok=>{
      const nhan=s=>{const m={};s.docs.forEach(d=>{m[d.id]=lay(d.data());});h[khoa]=m;
        const tam=!!(s.metadata&&s.metadata.fromCache);if(!tam)h.chac[khoa]=true;if(!tam||s.docs.length)ok();};
      const hong=err=>{console.warn('[sale] không đọc được hạn dùng',err);if(S.han===h)S.han=null;ok();};
      if(typeof q.onSnapshot==='function')q.onSnapshot({includeMetadataChanges:true},nhan,hong);else q.get().then(nhan,hong);
    });
    return h.san=Promise.all([
      nghe(C.fstore.collection(STOCK_CONTAINERS_COLL).where('status','==','open'),'nl',d=>_hanCua(d,false)),
      nghe(C.fstore.collection('prep_batches_gieogieo').where('status','==','active'),'btp',d=>_hanCua(d,true))]);
  }
  // Hạn của một lô / mã theo hồ sơ (undefined = chưa biết). Chỉ gọi khi node RT chưa mang `han`.
  async function saleHanOf(id,prep){
    const S=_saleState();await Promise.race([_saleHan(S),new Promise(r=>setTimeout(r,5000))]);
    return ((S.han||{})[prep?'btp':'nl']||{})[id];
  }
  // Chia lượng cần trừ lên tem / lô đang mở (FIFO theo openedAt — B3; thiếu thì nợ dồn mã mở gần nhất — B4).
  // Tem / lô đã QUÁ HẠN mà còn mở thì bỏ qua (số trong đó giữ nguyên chờ đổ bỏ); không còn mã hợp lệ → «thiếu», chờ xác nhận nguồn.
  function _salePlan(S,up,need,e,prep,tok){
    const used={},thieu={},canMe={},canhBao=[],boHan={};
    const hanFs=(S.han||{})[prep?'btp':'nl']||{};
    for(const [id,qty] of Object.entries(need||{})){
      const map=S.cache[id]||{};
      // Hồ sơ nói «chưa biết hạn» thì thắng số cũ còn nằm trên máy bán.
      const han=k=>k in hanFs&&hanFs[k]===undefined?undefined:map[k].han!==undefined?map[k].han:hanFs[k],chuaRo=k=>han(k)===undefined;   // từng mã một, không suy cả nhóm
      const quaHan=k=>{const h=han(k);return !!h&&(typeof h==='string'?h<e.day:h<=e.luc);};
      const mo=Object.keys(map).filter(k=>k!=='__prepLock'&&map[k]&&!map[k].discardPending);
      const units=mo.filter(k=>!quaHan(k)&&!chuaRo(k)).map(k=>({id:k,openedAt:map[k].openedAt,unitBase:Number(map[k].unitBase)||0}));
      const {allocations,updates}=_ueComputeAllocation(units,qty);
      if(!allocations.length){thieu[id]=qty;if(mo.length>units.length)boHan[id]=mo.some(chuaRo)?'chuaRo':'quaHan';continue;}
      const lock=!prep&&map.__prepLock;                       // B12: bán trong lúc nguyên liệu đang khoá cân cho một mẻ
      if(lock)canMe[id]=String(lock.batchId||'');
      for(const a of allocations){
        const n=map[a.unitId],p='active_units_gieogieo/'+id+'/'+a.unitId+'/',q=_r3(a.qty);
        if(!q)continue;
        up[p+'unitBase']=C.increment(-q);
        up[p+'ban']=tok;                                      // đánh dấu «lượt bán» để luật kiểm khoá cân và mã đang chờ huỷ
        if(updates[a.unitId]<-0.0005)up[p+'noOk']=tok;        // khai «lượt này cố ý ghi nợ»
        if(lock)up[p+'saleHeld']=C.increment(q);
        if(prep){
          if(n.chgBase===undefined)up[p+'chgBase']=Number(n.unitBase)||0;
          up[p+'chg/'+tok]={t:e.luc,d:-q};
          up[p+'rev']=n.rev===undefined?C.now()*1000:C.increment(1);
        }
        (used[id]=used[id]||{})[a.unitId]=q;
        const over=missingUnitsWarning(updates[a.unitId],Number(n.capacity)||0);
        if(over)canhBao.push({itemId:id,unitId:a.unitId,code:n.code||'',thieuTem:over});
      }
    }
    return {used,thieu,canMe,canhBao,boHan};
  }
  const _saleIds=e=>[...Object.keys(e.need||{}),...Object.keys(e.needPrep||{})];
  async function _saleReload(S,ids){await Promise.all(ids.map(async id=>{S.cache[id]=(await _saleRead('active_units_gieogieo/'+id))||{};}));}
  const _saleDenied=err=>/PERMISSION_DENIED/i.test(String((err&&(err.code||err.message))||err));
  const _saleMarkKey=(e,id)=>('sale_'+e.day+'_'+e.path.split('/').pop()+'_'+id).replace(/\//g,'_');

  async function _saleDoSell(S,e){
    const box=_saleBox(S),ids=_saleIds(e);
    await Promise.all(ids.map(id=>_saleWatch(S,id)));
    // Mã nào chưa mang hạn mới phải hỏi Firestore; bill đã nằm trên máy nên chờ lâu không làm khách đợi.
    if(ids.some(id=>Object.entries(S.cache[id]||{}).some(([k,n])=>k!=='__prepLock'&&n&&n.han===undefined)))
      await Promise.race([_saleHan(S),new Promise(r=>setTimeout(r,15000))]);
    let written=null;
    for(let lan=0;!written;lan++){
      if(e.type==='tru'){                                     // bill đã lưu với «chưa trừ» — nay trừ bù
        const co=await _saleRead(e.path);
        if(co&&co.gui===e.gui&&!co.huy&&co.truBu&&co.truBu.gui===e.gui){   // RT đã trừ bù, còn dở các khoản ngoài mã (các việc đó chạy lại không ghi đúp)
          const th=co.thieu||{};written={thieuNL:th.nl||{},thieuBTP:th.btp||{},canhBao:[],skip:false};break;
        }
        if(!co||co.gui!==e.gui||co.huy||co.truBu||co.chuaTru!==true){await box.del(e.id);return {path:e.path,gui:e.gui,done:true};}
        if(lan>=SALE_TRIES)return {path:e.path,gui:e.gui,chuaTru:true};
      }
      const skip=e.type==='ban'&&lan>=SALE_TRIES,up={},tok=e.type==='tru'?e.gui+'_b':e.gui;
      const none={used:{},thieu:{},canMe:{},canhBao:[],boHan:{}};
      const nl=skip?none:_salePlan(S,up,e.need,e,false,tok),btp=skip?none:_salePlan(S,up,e.needPrep,e,true,tok);
      const kho={truKho:{nl:nl.used,btp:btp.used},thieu:{nl:nl.thieu,btp:btp.thieu},canMe:nl.canMe};
      if(e.type==='ban')up[e.path]=_noUndef(Object.assign({},e.data,{gui:e.gui,luc:e.luc,tong:e.tong,ngay:e.day,trangThai:'xong'},kho,
        skip?{chuaTru:true,can:{nl:e.need,btp:e.needPrep}}:{}));
      else Object.assign(up,{[e.path+'/truBu']:{gui:e.gui,luc:C.now()},[e.path+'/truKho']:kho.truKho,[e.path+'/thieu']:kho.thieu,
        [e.path+'/canMe']:kho.canMe,[e.path+'/chuaTru']:null,[e.path+'/can']:null});
      try{
        await _saleUpdate(S,up);
        e.boHan=nl.boHan;
        written={thieuNL:nl.thieu,thieuBTP:btp.thieu,canhBao:nl.canhBao.concat(btp.canhBao),skip};
      }catch(err){
        if(!_saleDenied(err))throw err;                       // lỗi khác: giữ trong hộp chờ, flush() gửi lại
        if(e.type==='ban'){
          const co=await _saleRead(e.path);
          if(co&&co.gui===e.gui){                             // lượt trước đã vào, chỉ mất hồi đáp
            const th=(!co.huy&&co.thieu)||{};written={thieuNL:th.nl||{},thieuBTP:th.btp||{},canhBao:[],skip:co.chuaTru===true&&!co.huy};break;
          }
          if(co){                                             // máy khác đã dùng mã bill này → lưu sang mã~2
            const m=/~(\d+)$/.exec(e.path),n=m?Number(m[1])+1:2;
            e.path=e.path.replace(/~\d+$/,'')+'~'+n;await box.put(e);lan--;continue;
          }
          if(lan>SALE_TRIES+1)throw err;                      // cả bill «chưa trừ» cũng bị từ chối: luật sai → báo ra ngoài
        }
        await new Promise(r=>setTimeout(r,C.random()*40*(lan+1)));
        await _saleReload(S,ids);
      }
    }
    if(written.skip){e.type='tru';await box.put(e);return {path:e.path,gui:e.gui,chuaTru:true};}
    for(const [id,q] of Object.entries(written.thieuNL))await _saleShortItem(e,id,q);
    for(const [id,q] of Object.entries(written.thieuBTP))await _saleShortPrep(e,id,q);
    const refill=await _saleCounter(e);
    await box.del(e.id);
    ids.forEach(forgetFifo);
    Promise.resolve(C.hooks.fifoChanged()).catch(()=>{});
    return {path:e.path,gui:e.gui,canhBao:written.canhBao,thieu:{nl:written.thieuNL,btp:written.thieuBTP},refill};
  }
  // Tồn quầy và số chờ châm như v22: chỉ nguyên liệu có quy tắc châm, một transaction cho cả bill, sau khi máy chủ nhận bill.
  // Dấu «bán» giữ số THẬT đã trừ ở quầy (có chặn sàn 0) để huỷ hoàn đúng; dấu «huỷ» chặn lượt bán tới muộn trừ lại.
  const _saleCounterRefs=e=>[_saleMarkKey(e,'quay'),_saleMarkKey(e,'quay_huy')].map(k=>C.fstore.collection(SALE_MARKS).doc(k));
  const _saleItemRef=id=>C.fstore.collection('inventory_items_gieogieo').doc(id);
  async function _saleCounter(e){
    const ids=Object.keys(e.need||{}).filter(id=>C.getRefillRule(id));
    if(!ids.length)return [];
    const [mRef,xRef]=_saleCounterRefs(e);
    let bao=[];
    await C.fstore.runTransaction(async t=>{
      bao=[];
      const [m,x,...ds]=await Promise.all([t.get(mRef),t.get(xRef),...ids.map(id=>t.get(_saleItemRef(id)))]);
      if(m.exists||x.exists)return;
      const da={},at=new Date(C.now()).toISOString();
      ids.forEach((id,i)=>{
        const d=ds[i].exists&&ds[i].data();
        if(!d||d.stockManaged===false)return;
        const rule=C.getRefillRule(id),loc=rule.destLocationId,qty=Number(e.need[id])||0,pack=C.getBiggestPackagingUnit(d);
        const truoc=Number((d.locationStock||{})[loc])||0,sau=Math.max(0,truoc-qty),up={['locationStock.'+loc]:sau,updatedAt:at};
        da[id]={loc,qty,lay:_r3(truoc-sau),cho:!!pack};
        if(pack){
          const no=Number((d.unrefilledConsumption||{})[loc])||0;
          up['unrefilledConsumption.'+loc]=no+qty;
          if(!(d.refillUncertain||{})[loc]&&Math.floor((no+qty)/pack.baseQty)>Math.floor(no/pack.baseQty))
            bao.push({itemName:d.name||'',packLabel:pack.label,destLocationName:rule.destLocationName});
        }
        t.update(_saleItemRef(id),up);
      });
      t.set(mRef,_st({type:'sale_counter',items:da,referenceId:e.ref,createdAt:at}));
    });
    return bao;
  }
  async function _saleCounterBack(e){
    const [mRef,xRef]=_saleCounterRefs(e);
    await C.fstore.runTransaction(async t=>{
      const [m,x]=await Promise.all([t.get(mRef),t.get(xRef)]);
      if(x.exists)return;
      const da=Object.entries((m.exists&&m.data().items)||{}),at=new Date(C.now()).toISOString();
      const ds=await Promise.all(da.map(([id])=>t.get(_saleItemRef(id))));
      da.forEach(([id,v],i)=>{
        const d=ds[i].exists&&ds[i].data();
        if(!d)return;
        const up={['locationStock.'+v.loc]:_r3((Number((d.locationStock||{})[v.loc])||0)+v.lay),updatedAt:at};
        if(v.cho)up['unrefilledConsumption.'+v.loc]=Math.max(0,_r3((Number((d.unrefilledConsumption||{})[v.loc])||0)-v.qty));
        t.update(_saleItemRef(id),up);
      });
      t.set(xRef,_st({type:'sale_counter_reversed',referenceId:e.ref,createdAt:at}));
    });
  }
  // Nguyên liệu bán khi chưa có mã mở: một dòng Sổ lệch mã cố định → mở mã mới vẫn gánh được (B16).
  async function _saleShortItem(e,itemId,qty){
    const key=_saleMarkKey(e,itemId),itemRef=C.fstore.collection('inventory_items_gieogieo').doc(itemId),
      aRef=C.fstore.collection(STOCK_ANOMALY_COLL).doc(key),mRef=C.fstore.collection(SALE_MARKS).doc(key);
    await C.fstore.runTransaction(async t=>{
      const [it,a,m,x]=await Promise.all([t.get(itemRef),t.get(aRef),t.get(mRef),t.get(C.fstore.collection(SALE_MARKS).doc(key+'_huy'))]);
      if(a.exists||m.exists||x.exists)return;
      if(!it.exists){t.set(aRef,_st({itemId,itemName:itemId,unit:'',qty:-qty,kind:'mat_ho_so',txType:'CONSUMPTION',note:'Không thấy hồ sơ nguyên liệu — chưa trừ kho',referenceId:e.ref,staff:e.by,businessDate:e.day,createdAt:new Date(e.luc).toISOString(),source:_src(),status:'open'}));return;}
      const d=it.data(),at=new Date(e.luc).toISOString();
      if(d.stockManaged===false)return;
      if(!isTemTrackedNL(d)){                                  // không theo mã: trừ thẳng tồn như v22
        t.update(itemRef,{currentStock:round2((Number(d.currentStock)||0)-qty),updatedAt:new Date(C.now()).toISOString()});
        t.set(mRef,_st({type:'sale_item',itemId,qty,referenceId:e.ref,createdAt:at}));return;
      }
      const atomic=isAtomicUnitItem(d);
      t.set(aRef,_st({itemId,itemName:d.name||'',unit:d.unit||'',qty:-qty,kind:atomic?'atomic_unscanned':'no_open_tem',txType:'CONSUMPTION',
        note:(e.boHan&&e.boHan[itemId])==='chuaRo'?'Máy chưa tải được hạn dùng nên chưa trừ vào mã nào — xác nhận đã dùng mã nào':(e.boHan&&e.boHan[itemId])?'Mã đang mở đã quá hạn nên không trừ vào đó — xác nhận đã dùng mã nào':'Bán khi chưa có mã đang mở',referenceId:e.ref,staff:e.by,businessDate:e.day,createdAt:at,source:_src(),status:'open',...(atomic?{}:{ue:22})}));
    });
  }
  async function _saleShortPrep(e,prepId,qty){
    const key=_saleMarkKey(e,prepId),ref=C.fstore.collection('prep_items_gieogieo').doc(prepId),mRef=C.fstore.collection(SALE_MARKS).doc(key);
    await C.fstore.runTransaction(async t=>{
      const aRef=C.fstore.collection(STOCK_ANOMALY_COLL).doc(key),[p,m,x,a]=await Promise.all([t.get(ref),t.get(mRef),t.get(C.fstore.collection(SALE_MARKS).doc(key+'_huy')),t.get(aRef)]);
      if(m.exists||x.exists||a.exists)return;
      if(!p.exists){t.set(aRef,_st({itemId:prepId,itemName:prepId,unit:'',qty:-qty,kind:'mat_ho_so',txType:'CONSUMPTION',note:'Không thấy hồ sơ bán thành phẩm — chưa trừ kho',referenceId:e.ref,staff:e.by,businessDate:e.day,createdAt:new Date(e.luc).toISOString(),source:_src(),status:'open'}));return;}
      t.update(ref,{untrackedPendingDelta:C.FieldValue.increment(-qty),updatedAt:new Date(C.now()).toISOString()});
      t.set(mRef,_st({type:'sale_prep',prepId,qty,referenceId:e.ref,createdAt:new Date(e.luc).toISOString()}));
    });
    await _ueRecomputeCurrentStock(prepId,'prep_batches_gieogieo').catch(()=>{});
  }
  // Huỷ bill: đánh dấu (không xoá) + hoàn về đúng mã; mã đã đóng → mã mở cũ nhất (B7). Hai máy cùng huỷ chỉ hoàn một lần (B8).
  async function _saleDoCancel(S,e){
    const box=_saleBox(S);
    let bill=null,hoanThieu=null;
    for(let lan=0;;lan++){
      bill=await _saleRead(e.path);
      if(bill&&e.gui&&bill.gui!==e.gui){                        // bill bị đẩy sang mã~n vì trùng mã
        for(let n=2;;n++){const p=e.path.replace(/~\d+$/,'')+'~'+n,b=await _saleRead(p);if(!b)break;if(b.gui===e.gui){e.path=p;bill=b;await box.put(e);break;}}
        if(bill.gui!==e.gui)bill=null;
      }
      if(!bill){
        if((await box.all()).some(x=>x.type!=='huy'&&x.key===e.key))return {path:e.path,pending:true};   // bill chưa lên máy chủ: chờ
        await box.del(e.id);throw new Error('sale: không thấy bill để huỷ');
      }
      if(bill.huy){if(bill.huy.gui!==e.huyGui){await box.del(e.id);return {path:e.path,daHuy:true};}hoanThieu=bill.hoanThieu||{};break;}
      const up={},tok='h'+e.huyGui,lost={nl:{},btp:{}},ids=[];
      for(const kind of ['nl','btp'])for(const [id,units] of Object.entries((bill.truKho&&bill.truKho[kind])||{})){
        ids.push(id);await _saleWatch(S,id);
        const map=S.cache[id]||{};
        if(kind==='nl'&&map.__prepLock){await box.del(e.id);throw _uePrepLocked();}
        const open=Object.keys(map).filter(k=>k!=='__prepLock'&&map[k]&&!map[k].discardPending).sort((a,b)=>(map[a].openedAt||0)-(map[b].openedAt||0));
        const add={};
        for(const [uid,q] of Object.entries(units)){
          const to=open.includes(uid)?uid:open[0];
          if(!to){lost[kind][id]=_r3((lost[kind][id]||0)+q);continue;}
          add[to]=_r3((add[to]||0)+q);
        }
        for(const [uid,q] of Object.entries(add)){
          const n=map[uid],p='active_units_gieogieo/'+id+'/'+uid+'/';
          up[p+'unitBase']=C.increment(q);
          if(kind==='btp'){
            if(n.chgBase===undefined)up[p+'chgBase']=Number(n.unitBase)||0;
            up[p+'chg/'+tok]={t:C.now(),d:q};up[p+'rev']=n.rev===undefined?C.now()*1000:C.increment(1);
          }
        }
      }
      up[e.path+'/trangThai']='huy';
      up[e.path+'/huy']={luc:e.luc,boi:e.by,gui:e.huyGui,truBu:!!bill.truBu,...(e.lyDo?{lyDo:e.lyDo}:{})};
      if(Object.keys(lost.nl).length||Object.keys(lost.btp).length)up[e.path+'/hoanThieu']=lost;
      try{await _saleUpdate(S,up);ids.forEach(forgetFifo);hoanThieu=lost;break;}
      catch(err){
        if(!_saleDenied(err)||lan>=SALE_TRIES)throw err;
        await new Promise(r=>setTimeout(r,C.random()*40*(lan+1)));await _saleReload(S,ids);
      }
    }
    const cham=(k)=>Object.assign({},bill.truKho&&bill.truKho[k],bill.thieu&&bill.thieu[k]);
    _saleTouch(S,cham('nl'),cham('btp'));
    await _saleCancelExtras(e,bill,hoanThieu||{});
    await _saleCounterBack(e);
    await box.del(e.id);
    Promise.resolve(C.hooks.fifoChanged()).catch(()=>{});
    return {path:e.path,hoanThieu};
  }
  // Phần ngoại lệ của bill bị huỷ: dòng Sổ lệch / «âm chờ đối chiếu» đã ghi lúc bán, và phần hoàn không còn mã nào nhận.
  async function _saleCancelExtras(e,bill,lost){
    const at=new Date(C.now()).toISOString(),ref=_saleRefId(e.path.split('/').pop().replace(/~\d+$/,''),bill.luc);
    for(const id of Object.keys((bill.thieu&&bill.thieu.nl)||{})){
      const key=_saleMarkKey(e,id),aRef=C.fstore.collection(STOCK_ANOMALY_COLL).doc(key),mRef=C.fstore.collection(SALE_MARKS).doc(key),
        done=C.fstore.collection(SALE_MARKS).doc(key+'_huy'),itemRef=C.fstore.collection('inventory_items_gieogieo').doc(id);
      let absorbed=null;
      await C.fstore.runTransaction(async t=>{
        absorbed=null;
        const [a,m,x,it]=await Promise.all([t.get(aRef),t.get(mRef),t.get(done),t.get(itemRef)]);
        if(a.exists){
          const d=a.data();
          if(d.absorbedBy&&Number(d.absorbedQty)>0)absorbed={containerId:d.absorbedBy,qty:Number(d.absorbedQty)};   // mã mới đã gánh → hoàn về mã đó
          if(d.status==='open'||d.status==='absorbed')t.update(aRef,{status:'resolved',resolution:'bill_deleted',resolvedAt:at,resolvedBy:e.by||'unit_engine'});
        }
        if(m.exists&&!x.exists){                               // món không theo mã đã trừ thẳng tồn → cộng lại
          if(it.exists)t.update(itemRef,{currentStock:round2((Number(it.data().currentStock)||0)+Number(m.data().qty)),updatedAt:at});
          else t.set(C.fstore.collection(STOCK_ANOMALY_COLL).doc(key+'_huy_mat'),_saleHoanMat(e,id,Number(m.data().qty),ref,at));
        }
        if(!x.exists)t.set(done,_st({type:'sale_item_reversed',itemId:id,createdAt:at}));   // huỷ tới trước vẫn để dấu
      });
      if(absorbed)await _saleBackAbsorbed(e,id,absorbed,key,ref);
    }
    for(const [id,q] of Object.entries((bill.thieu&&bill.thieu.btp)||{}))await _salePrepBack(e,id,q,'_huy',ref,true);
    for(const [id,q] of Object.entries(lost.btp||{}))await _salePrepBack(e,id,q,'_hoan',ref,false);
    for(const [id,q] of Object.entries(lost.nl||{}))
      await C.fstore.collection(STOCK_ANOMALY_COLL).doc(_saleMarkKey(e,id)+'_hoan').set(_st({itemId:id,qty:q,kind:'reversal_outside_tem',txType:'ADJUSTMENT',
        note:'Huỷ bill nhưng không còn mã đang mở để hoàn',referenceId:ref,staff:e.by,businessDate:e.day,createdAt:at,source:_src(),status:'open'}),{merge:true});
  }
  // Huỷ bill mà hồ sơ món đã mất: chưa cộng lại được → để một dòng cho Quản lý đối chiếu, không tự cộng về sau.
  const _saleHoanMat=(e,itemId,qty,ref,at)=>_st({itemId,itemName:itemId,unit:'',qty,kind:'mat_ho_so',txType:'ADJUSTMENT',
    note:'Huỷ bill nhưng không thấy hồ sơ món — chưa cộng lại kho',referenceId:ref,staff:e.by||'',businessDate:e.day,createdAt:at,source:_src(),status:'open'});
  // Hoàn phần mã mới đã gánh. Chưa chắc đã hoàn (đọc dấu / transaction lỗi) → ném lỗi để việc huỷ còn trong hộp chờ;
  // không còn mã mở nào để nhận → ghi Sổ lệch.
  async function _saleBackAbsorbed(e,itemId,phan,key,ref){
    const r=await unitEngineReverseAllocations(itemId,[phan],undefined,'huy_'+key);
    if(r.appliedQty>=r.totalQty-0.0005)return;
    const rt=(await _saleRead('active_units_gieogieo/'+itemId))||{};
    if(r.ambiguous||Object.keys(rt).some(k=>k!=='__prepLock'&&rt[k]&&!rt[k].discardPending))throw new Error('sale: chưa hoàn được mã đã gánh — sẽ thử lại');
    await C.fstore.collection(STOCK_ANOMALY_COLL).doc(key+'_hoan').set(_st({itemId,qty:_r3(r.totalQty-r.appliedQty),kind:'reversal_outside_tem',txType:'ADJUSTMENT',
      note:'Huỷ bill nhưng không còn mã đang mở để hoàn',referenceId:ref,staff:e.by,businessDate:e.day,createdAt:new Date(C.now()).toISOString(),source:_src(),status:'open'}),{merge:true});
  }
  async function _salePrepBack(e,prepId,qty,suffix,ref,needSale){
    const key=_saleMarkKey(e,prepId),pRef=C.fstore.collection('prep_items_gieogieo').doc(prepId),
      sold=C.fstore.collection(SALE_MARKS).doc(key),done=C.fstore.collection(SALE_MARKS).doc(key+suffix);
    await C.fstore.runTransaction(async t=>{
      const aRef=C.fstore.collection(STOCK_ANOMALY_COLL).doc(key),[p,s,x,a]=await Promise.all([t.get(pRef),t.get(sold),t.get(done),t.get(aRef)]);
      if(x.exists)return;
      if(needSale&&a.exists&&a.data().status==='open')t.update(aRef,{status:'resolved',resolution:'bill_deleted',resolvedAt:new Date(C.now()).toISOString(),resolvedBy:e.by||'unit_engine'});
      if(!needSale||s.exists){
        if(p.exists)t.update(pRef,{untrackedPendingDelta:C.FieldValue.increment(qty),updatedAt:new Date(C.now()).toISOString()});
        else t.set(C.fstore.collection(STOCK_ANOMALY_COLL).doc(key+suffix+'_mat'),_saleHoanMat(e,prepId,qty,ref,new Date(C.now()).toISOString()));
      }
      t.set(done,_st({type:'sale_prep_reversed',prepId,qty,referenceId:ref,createdAt:new Date(C.now()).toISOString()}));
    });
    await _ueRecomputeCurrentStock(prepId,'prep_batches_gieogieo').catch(()=>{});
  }
  // Máy này bán / huỷ chạm món nào thì nhớ tới khi chốt tồn xong — gồm cả bill bổ sung và bill huỷ của ngày cũ.
  const _saleDirtyKey=()=>'gieo_cho_chot_'+C.storeId;
  function _saleDirty(S){
    if(!S.dirty){let v={};try{v=JSON.parse(root.localStorage.getItem(_saleDirtyKey()))||{};}catch(_){}S.dirty={nl:v.nl||{},btp:v.btp||{}};}
    return S.dirty;
  }
  function _saleDirtySave(S){try{root.localStorage.setItem(_saleDirtyKey(),JSON.stringify(S.dirty));}catch(_){}}
  function _saleTouch(S,nl,btp){
    const d=_saleDirty(S),tok=_saleToken();
    Object.keys(nl||{}).forEach(k=>{d.nl[k]=tok;});Object.keys(btp||{}).forEach(k=>{d.btp[k]=tok;});
    _saleDirtySave(S);
  }
  // Mọi việc của cùng một bill chạy lần lượt (bán trước, huỷ sau); bill khác nhau không chờ nhau.
  function _saleQueue(S,e){
    if(S.busy[e.id])return S.busy[e.id];
    const prev=S.chain[e.key]||Promise.resolve();
    const run=prev.catch(()=>{}).then(()=>e.type==='huy'?_saleDoCancel(S,e):_saleDoSell(S,e)).finally(()=>{delete S.busy[e.id];});
    S.busy[e.id]=run;S.chain[e.key]=run;run.catch(()=>{});
    return run;
  }
  const _saleSeq=S=>C.now()*1000+(S.seq++%1000);
  function _saleQty(map){
    const o={};
    Object.entries(map||{}).forEach(([k,v])=>{
      const q=Number(v);
      if(SALE_BAD_KEY.test(k)||!Number.isFinite(q)||q<0)throw new Error('sale: lượng không hợp lệ ('+k+': '+v+')');
      if(_r3(q)>0)o[k]=_r3(q);
    });
    return o;
  }
  // gui: nơi gọi gửi lại đúng lần trước (khôi phục sau tắt app) — máy chủ nhận ra là cùng một bill, không tạo bill thứ hai.
  // bill = { id, businessDate?, at?, gui?, total, need:{itemId:lượng}, needPrep:{prepId:lượng}, data:{…trường bill của app}, staff? }
  // Trả về NGAY khi bill đã nằm chắc trên máy (in được); `done` xong khi máy chủ đã nhận.
  async function saleSell(bill){
    const S=_saleState(),box=_saleBox(S);
    const id=String((bill&&bill.id)||'');
    if(!id||SALE_BAD_KEY.test(id))throw new Error('sale: mã bill không hợp lệ');
    const day=bill.businessDate||C.businessDate(),entry='ban|'+day+'|'+id;
    if(S.sold[entry])return S.sold[entry];                     // bấm hai lần / gọi lại: không tạo bill thứ hai
    const work=(async()=>{
      let e=(await box.all()).find(x=>x.id===entry);
      if(!e){
        const luc=Number(bill.at)||C.now();
        e={id:entry,key:day+'|'+id,type:'ban',gui:/^[0-9a-z]{8,20}$/.test(bill.gui||'')?bill.gui:_saleToken(),luc,day,path:_saleDayPath(day)+'/'+id,tong:Number(bill.total)||0,
          data:_noUndef(bill.data||{}),need:_saleQty(bill.need),needPrep:_saleQty(bill.needPrep),by:bill.staff||'',ref:_saleRefId(id,luc),seq:_saleSeq(S)};
        await box.put(e);
      }
      _saleTouch(S,e.need,e.needPrep);
      return {path:e.path,gui:e.gui,done:_saleQueue(S,e)};
    })();
    S.sold[entry]=work;work.catch(()=>{delete S.sold[entry];});
    return work;
  }
  // Lõi đã nhận bill mang mã này chưa (trong phiên này hoặc còn trong hộp chờ)? Trả đúng như sell(), chưa nhận → null.
  // Nơi gọi hỏi khi sell() báo lỗi: đã nhận thì không được coi là «chưa bán» rồi thu lại thành bill thứ hai.
  async function saleFind(bill){
    const S=_saleState(),id=String((bill&&bill.id)||''),day=(bill&&bill.businessDate)||C.businessDate(),entry='ban|'+day+'|'+id;
    if(S.sold[entry])return S.sold[entry];
    const e=(await _saleBox(S).all()).find(x=>x.id===entry);
    return e?{path:e.path,gui:e.gui,done:_saleQueue(S,e)}:null;
  }
  // { path, gui } lấy từ kết quả sell(), hoặc { businessDate, id }.
  async function saleCancel(o){
    const S=_saleState(),box=_saleBox(S);
    const path=o.path||(_saleDayPath(o.businessDate)+'/'+o.id);
    const s=path.split('/');
    const day=s[1]+'-'+s[2]+'-'+s[3],seg=s[4],billId=String(seg).replace(/~\d+$/,''),entry='huy|'+day+'|'+seg;
    let e=(await box.all()).find(x=>x.id===entry);
    if(!e){
      e={id:entry,key:day+'|'+billId,type:'huy',path,gui:o.gui||'',huyGui:_saleToken(),luc:C.now(),day,by:o.staff||'',lyDo:o.lyDo||'',ref:billId,seq:_saleSeq(S)};
      await box.put(e);
    }
    return {path,done:_saleQueue(S,e)};
  }
  // Gọi khi mở app và khi có mạng lại.
  async function saleFlush(){
    const S=_saleState(),all=(await _saleBox(S).all()).sort((a,b)=>a.seq-b.seq);
    return Promise.all(all.map(e=>_saleQueue(S,e).catch(err=>({id:e.id,error:String((err&&err.message)||err)}))));
  }
  // Luật có mã phiên bản riêng cho từng quán: ghi thử phải BỊ TỪ CHỐI. true = có luật, false = thiếu, null = chưa biết (mất mạng).
  async function saleRules(){
    const p='gieo_luat/'+C.storeId+'/v1',r=C.rootRef?C.rootRef().child(p):C.db.ref(p);
    try{await Promise.race([r.set(true),new Promise((_,no)=>setTimeout(()=>no(new Error('cho')),8000))]);await r.remove();return false;}
    catch(err){return _saleDenied(err)?true:null;}
  }
  async function salePending(){return (await _saleBox(_saleState()).all()).length;}
  // ── Đọc bill thành «dòng sổ» cho phần phân công hao hụt, tóm tắt ngày, ghép pha nhầm, cân mẻ ──
  function _saleDayBills(S,day){
    const hit=S.days[day];
    if(hit&&Date.now()-hit.at<15000)return hit.p;
    const p=_saleRead(_saleDayPath(day)).then(v=>v||{});
    S.days[day]={at:Date.now(),p};p.catch(()=>{delete S.days[day];});
    return p;
  }
  function _saleRowsOf(bills,prep,only,day){
    const rows=[],g=prep?'btp':'nl',field=prep?'prepId':'itemId';
    for(const [key,b] of Object.entries(bills||{})){
      if(!b||!b.gui||!b.luc)continue;
      const base=key.replace(/~\d+$/,''),ref=_saleRefId(base,b.luc)+key.slice(base.length).replace('~','_');
      const pick=o=>(o&&o[g])||{};
      for(const id of new Set([...Object.keys(pick(b.truKho)),...Object.keys(pick(b.thieu)),...Object.keys(pick(b.can))])){
        if(only&&id!==only)continue;
        const units=Object.entries(pick(b.truKho)[id]||{});
        const qty=_r3(units.reduce((s,[,q])=>s+q,0)+(Number(pick(b.thieu)[id])||0)+(Number(pick(b.can)[id])||0));
        if(!qty)continue;
        const alloc=units.map(([u,q])=>({unitId:u,containerId:u,qty:q}));
        const row={id:ref+(prep?'_prep_':'_ing_')+id,[field]:id,type:'CONSUMPTION',qty:-qty,referenceId:ref,createdAt:new Date(b.luc).toISOString(),
          businessDate:b.ngay||day,status:'posted',source:'pos',sale:true,[prep?'unitAllocations':'fifoAllocations']:alloc};
        if(!prep&&b.canMe&&b.canMe[id]){row.prepWindowBatchId=b.canMe[id];row.prepWindowSettled=true;row.huyBill=!!b.huy;}
        rows.push(row);
        if(b.huy)rows.push({id:'reversal_'+row.id,[field]:id,type:'ADJUSTMENT',reversal:true,qty,referenceId:ref,createdAt:new Date(b.huy.luc).toISOString(),
          businessDate:row.businessDate,status:'posted',source:'pos',sale:true});
      }
    }
    return rows;
  }
  // q = { itemId } | { prepId } | { kind:'nl'|'prep' }, kèm day hoặc days. Lõi chưa bật → rỗng.
  async function saleRows(q){
    if(!C.saleCore)return [];
    const S=_saleState(),prep=!!q.prepId||q.kind==='prep',days=q.days||[q.day];
    const all=await Promise.all(days.map(d=>_saleDayBills(S,d).then(b=>_saleRowsOf(b,prep,prep?q.prepId:q.itemId,d))));
    return all.flat();
  }
  // [E3-DỰ BÁO] Lượng dùng theo giờ của các ngày ĐÃ QUA: { nl:[{date,q}], btp:[{date,q}] }. Nguồn = bill (lõi mới) + sổ cũ của ngày chưa chuyển.
  // Ngày đã quá 3 ngày (bill không còn sửa) lưu lại `ban_{ngày}` cho các máy sau; ngày gần thì tính lại từ bill.
  const SALE_SUM='ledger_day_summaries_gieogieo';
  async function saleDaySums(days){
    const col=C.fstore.collection(SALE_SUM),nay=C.businessDate(),cu=new Date(Date.parse(nay+'T12:00:00Z')-3*86400000).toISOString().slice(0,10);
    const mot=async day=>{
      const s=await col.doc('ban_'+day).get();
      if(s.exists&&s.data().v===1&&s.data().nl)return s.data();
      const co=await _saleDayBills(_saleState(),day),coBill=Object.values(co).some(b=>b&&b.gui);
      const nl=_saleRowsOf(co,false,null,day);let btp=_saleRowsOf(co,true,null,day),approx=false,q=null;
      if(!coBill){                                            // ngày của app cũ: ưu tiên bản tổng hợp sẵn có, đỡ đọc cả sổ
        const p=await col.doc('prep_'+day).get(),x=p.exists?p.data():null,T=x&&Array.isArray(x.h)?x.h.reduce((a,v)=>a+Math.max(0,Number(v)||0),0):0;
        if(T>0){approx=true;q={};(x.prep||[]).forEach(r=>{const c=Math.max(0,Number(r.c)||0);if(c)q[r.p]=Object.fromEntries(x.h.map((v,h)=>[h,_r3(c*Math.max(0,Number(v)||0)/T)]).filter(([,v])=>v>0));});}
      }
      if(!q){
        const so=await C.fstore.collection('prep_transactions_gieogieo').where('businessDate','==',day).get();
        btp=btp.concat(so.docs.map(d=>({id:d.id,...d.data()})));q=forecast.summarize(btp,day).q;
      }
      const out={v:1,kind:'ban',date:day,nl:forecast.summarize(nl,day).q,btp:q,approx};
      // Hộp chờ còn bill hoặc ngày còn gần → chưa chốt; bản ước theo giờ chung cũng không lưu đè.
      if(day<cu&&!approx&&!(await _saleBox(_saleState()).all()).length)col.doc('ban_'+day).set(_st({...out,builtAt:new Date(C.now()).toISOString()})).catch(()=>{});
      return out;
    };
    const ra=[];
    for(let i=0;i<days.length;i+=7)ra.push(...await Promise.all(days.slice(i,i+7).map(mot)));   // từng tuần một, không dồn cùng lúc
    const lay=k=>ra.map(x=>({date:x.date,q:x[k]||{},approx:k==='btp'&&x.approx===true}));
    return {nl:lay('nl'),btp:lay('btp')};
  }
  // Bán không ghi Firestore nên tồn hiển thị (currentStock) và bản sao mã đi sau. Gọi lúc đóng ca / trước khi đặt hàng.
  // Nhật ký lô chỉ giữ CHG_MAX dòng (đường bán thêm khoá mà không cắt được trong lượt ghi) — gộp dòng cũ vào chgBase.
  async function _saleTrimChg(prepId,lotId){
    const r=await _ueActiveUnitsRef(prepId,true).child(lotId).transaction(n=>{
      if(!n||!n.chg)return n;
      const ds=Object.entries(n.chg).filter(([,x])=>x).sort((a,b)=>(a[1].t||0)-(b[1].t||0));
      if(ds.length<=CHG_MAX)return n;
      const cat=ds.slice(0,ds.length-CHG_MAX),giu=ds.slice(ds.length-CHG_MAX);
      n.chgBase=round2((Number(n.chgBase)||0)+cat.reduce((t,[,x])=>t+(Number(x.d)||0),0));
      n.chgTrim=Math.max(Number(n.chgTrim)||0,Number(cat[cat.length-1][1].t)||0);
      n.chg=Array.isArray(n.chg)?giu.map(([,x])=>x):Object.fromEntries(giu);
      return n;
    });
    return r.snapshot.val();
  }
  async function saleSyncStock(o={}){
    const S=_saleState(),items=new Set(o.items||[]),preps=new Set(o.preps||[]),cho={nl:{},btp:{}},caNgay=!items.size&&!preps.size;
    if(caNgay){
      const day=o.day||C.businessDate();
      S.days={};
      const bills=await _saleDayBills(S,day),d=_saleDirty(S);
      Object.assign(cho.nl,d.nl);Object.assign(cho.btp,d.btp);
      _saleRowsOf(bills,false,null,day).forEach(r=>items.add(r.itemId));
      _saleRowsOf(bills,true,null,day).forEach(r=>preps.add(r.prepId));
      Object.keys(cho.nl).forEach(k=>items.add(k));Object.keys(cho.btp).forEach(k=>preps.add(k));
    }
    await huyThuLai(caNgay?null:[...preps]);
    // Chỉ xoá mốc nhớ khi hộp chờ rỗng và không có lượt bán mới chạm món đó trong lúc đang chốt.
    const rong=!(await _saleBox(S).all()).length,xong=(k,id)=>{const d=_saleDirty(S);if(rong&&cho[k][id]&&d[k][id]===cho[k][id])delete d[k][id];};
    const loiLech=await _lechGuiLai(),chot=[],loi=caNgay?loiLech:[],thieuHoSo=[],thieuHan=[];
    // Mã / lô chưa ghi được thì giữ mốc nhớ và báo lỗi ra ngoài (đóng ca không được coi là đã chốt).
    const ghi=(p,ten)=>p.catch(e=>{if((e&&e.code)!=='not-found'&&!/No document to update/i.test(String(e&&e.message)))loi.push(ten+': '+((e&&e.message)||e));else return 'mat';});
    for(const id of items){
      // Món không theo mã (ly, ống hút…) đã trừ thẳng tồn lúc bán — cộng lại theo mã sẽ ra 0.
      const it=await C.fstore.collection('inventory_items_gieogieo').doc(id).get();
      if(!it.exists||!isTemTrackedNL(it.data())){xong('nl',id);continue;}
      const rt=(await _saleRead('active_units_gieogieo/'+id))||{},truoc=loi.length;
      await Promise.all(Object.entries(rt).filter(([k,n])=>k!=='__prepLock'&&n&&!n.discardPending).map(([k,n])=>
        ghi(C.fstore.collection(STOCK_CONTAINERS_COLL).doc(k).update({unitBase:round2(n.unitBase)}),'mã '+k)
          .then(async r=>{if(r==='mat'&&await _saleRead('active_units_gieogieo/'+id+'/'+k))thieuHoSo.push({itemId:id,unitId:k,unitBase:round2(n.unitBase)});})));
      await ghi(_ueRecomputeCurrentStock(id,undefined,true),'tồn '+id);
      if(loi.length===truoc){chot.push(id);xong('nl',id);}
    }
    for(const id of preps){
      const rt=(await _saleRead('active_units_gieogieo/'+id))||{},truoc=loi.length;
      for(let [k,n] of Object.entries(rt)){
        if(k==='__prepLock'||!n||n.huyCho)continue;
        if(n.chg&&Object.keys(n.chg).length>CHG_MAX)n=(await _saleTrimChg(id,k).catch(()=>null))||n;
        const r=await ghi(_ueSyncPrepLot(id,k,{unitBase:n.unitBase,rev:n.rev}),'lô '+k);
        if(r==='mat'&&!n.discardPending&&await _saleRead('active_units_gieogieo/'+id+'/'+k))thieuHoSo.push({itemId:id,unitId:k,unitBase:round2(n.unitBase),btp:true});
      }
      await ghi(_ueRecomputeCurrentStock(id,'prep_batches_gieogieo',true),'tồn '+id);
      if(loi.length===truoc)xong('btp',id);
    }
    // Lô hạn theo giờ chưa ghi hạn: xét MỌI lô còn hàng, kể cả món hôm nay không bán. Lô đã hết thì không còn gì để kiểm.
    if(caNgay)(await C.fstore.collection('prep_batches_gieogieo').where('status','==','active').get()).docs.forEach(d=>{const b=d.data(),con=round2(b.unitBase??b.qtyRemaining);
      if(b.shelfLifeType==='hours'&&_hanCua(b,true)===undefined&&con>0.005)thieuHan.push({itemId:b.prepId,unitId:d.id,code:b.batchCode||'',unitBase:con,btp:true});});
    _saleDirtySave(S);
    if(loi.length)throw new Error('chưa ghi được '+loi.length+' mã / lô ('+loi[0]+')');
    return {items:chot,preps:[...preps],thieuHoSo,thieuHan};
  }

  const fn = { _ueActiveUnitsRef, _ueRetryAsync, _ueComputeAllocation, missingUnitsWarning, unitEngineAllocateConsumption, _ueMaybeWarnUntrackedConsumption, _ueWarnAllocateRtdbError, _ueRecomputeCurrentStock, _ueSyncQtyRemainingClamped, unitEngineReverseAllocations, _ueClaimedReverseAllocations, unitEngineOnOpen, unitEngineFinishOpenUnit, isTemTrackedNL, isAtomicUnitItem, prepReconRecoverOrphan, prepReconAcquire, prepReconRelease, prepReconAssertFree, prepReconSetUnit, applyPrepConsumptionPOS, applyStockTransactionPOS, applyStockTransferPOS, setLocationStockFromCountPOS, logStockAnomalyPOS, createContainersForReceipt, findContainerByCode, loadOpenContainers, sinhMaNgauNhien, capMaKhoDuyNhat, genStockContainerCode, genPrepBatchCode, prepareOrderReversalNetPOS, reverseSalesConsumptionPOS, _voidBackfillConsumptionPOS, _ueWarnReverseFailed, _reverseIngredientConsumptionPOS, _reversePrepConsumptionPOS, _applyFifoNotEmpty, writeAtomicContainerFinish, _reverseAtomicContainerFinish, _wastePrepQtyPOS, prepShortageClearAll, shiftWeighErr, shiftWeighAbsSig, shiftWeighResetUnitPOS, shiftWeighResFromRtPOS, shiftWeighFinishPOS, shiftWeighHealPendingPOS, shiftWeighReclassToConsumptionPOS, shiftWeighApplyLinePOS, setLocationStock, prepBatchSetQtyCore, prepBatchRestoreCore, approvePendingLostReportsForItem, ctnAdjustCore, prepReconIsLow, prepReconReadUnits, prepReconCheckpointAtStart, prepReconAttachOpenUnit };
  const api = {
    VERSION, init, P, fn, get storeId(){return C?.storeId;},
    isReady: () => !!C,
    // [E3-BÁN] lõi ghi một lượt khi bán
    sale: { get on(){return !!C&&C.saleCore;}, pathOf: (day,id) => _saleDayPath(day||C.businessDate())+'/'+id, sell: saleSell, find: saleFind, cancel: saleCancel, cancelling: async path => (await _saleBox(_saleState()).all()).some(x=>x.type==='huy'&&x.path===path), flush: saleFlush, pending: salePending, rows: saleRows, daySums: saleDaySums, hanOf: saleHanOf, syncStock: saleSyncStock, huyThuLai, checkRules: saleRules },
    consts: { STOCK_CONTAINERS_COLL, STOCK_ANOMALY_COLL, PREP_RECON_LOCK_COLL, REVERSAL_CLAIM_STALE_MS },
    consume: { progress:fifoProgress, markOrderCancelled: consumeMarkOrderCancelled, compensateDuplicate: consumeCompensateDuplicate, recoverDuplicates: consumeRecoverDuplicates, reverseIngredient: _reverseIngredientConsumptionPOS, reversePrep: _reversePrepConsumptionPOS, allocate: unitEngineAllocateConsumption, reverse: unitEngineReverseAllocations, reverseClaimed: _ueClaimedReverseAllocations, prepSale: applyPrepConsumptionPOS,
      reverseOrder, reverseSales: reverseSalesConsumptionPOS, voidBackfill: _voidBackfillConsumptionPOS, backfillNoStock: consumeBackfillNoStock, writeTrace: consumeWriteTrace },
    lifecycle: { finishAtomic: writeAtomicContainerFinish, reverseAtomicFinish: _reverseAtomicContainerFinish, approveLostReports: approvePendingLostReportsForItem, fixReceiptResume: lifecycleFixReceiptResume, fixReceipt: lifecycleFixReceipt, restoreAtomic: lifecycleRestoreAtomic, openSealed: lifecycleOpenSealed, requestDiscard: lifecycleRequestDiscard, markFound: lifecycleMarkFound, open: unitEngineOnOpen, finish: unitEngineFinishOpenUnit, createFromReceipt: createContainersForReceipt },
    stock: { recompute: _ueRecomputeCurrentStock, invalidate:id=>{fifoEpoch++;forgetFifo(id);} },
    units: { fifoNotEmpty: _applyFifoNotEmpty, ref: _ueActiveUnitsRef, listOpen: loadOpenContainers, computeAllocation: _ueComputeAllocation, missingWarning: missingUnitsWarning, fifoPendingFromRt },
    codes: { reprint: codesReprint, find: findContainerByCode, generate: capMaKhoDuyNhat, containerCode: genStockContainerCode, batchCode: genPrepBatchCode },
    classify: { isTemTracked: isTemTrackedNL, isAtomic: isAtomicUnitItem },
    ledger: { setLocationStockManual: setLocationStock, apply: applyStockTransactionPOS, applyManual: applyStockTransactionManual, transfer: applyStockTransferPOS, setLocationStock: setLocationStockFromCountPOS, annotate: ledgerAnnotate, annotateAuto: ledgerAnnotateAuto, autoReview: ledgerAutoReview, amend: ledgerAmend, amendInTx: ledgerAmendInTx },
    containers: { adjust: ctnAdjustCore, annotate: containersAnnotate, extend: (id, ext, da) => _giaHan(false, id, ext, da), labelStuck: (id, lan, dau) => _danTem(false, id, lan, dau) },
    batches: { annotate: batchesAnnotate, extend: (id, ext, da) => _giaHan(true, id, ext, da), labelStuck: (id, lan, dau) => _danTem(true, id, lan, dau) },
    anomaly: { log: logStockAnomalyPOS, resolve: anomalyResolve },
    Error: UnitEngineError, ANNOTATABLE,
    prep: { cancelSettleRecon: prepCancelSettleRecon, reconReadUnits: prepReconReadUnits, reconIsLow: prepReconIsLow, reconCheckpointAtStart: prepReconCheckpointAtStart, reconAttachOpenUnit: prepReconAttachOpenUnit, shortageClearAll: prepShortageClearAll, wasteQty: _wastePrepQtyPOS, setBatchQty: prepBatchSetQtyCore, restoreBatch: prepBatchRestoreCore, adjustStock: prepAdjustStock, countCommitLine: prepCountCommitLine, finishBatch: prepFinishBatch, discardByLots: prepDiscardByLots, createBatch: prepCreateBatch, claimCancel: prepClaimCancel, recordCancelResult: prepRecordCancelResult, reconForceSettle: prepReconForceSettle,
      editYield: prepEditYield, reconAddUnit: prepReconAddUnit, reconMarkExhausted: prepReconMarkExhausted, reconRebase: prepReconRebase,
      reconMarkProcessing: prepReconMarkProcessing, reconWindowSales: prepReconWindowSales, reconBookOf: prepReconBookOf, reconCommit: prepReconCommit, reconAcquire: prepReconAcquire, reconRelease: prepReconRelease, reconAssertFree: prepReconAssertFree, reconSetUnit: prepReconSetUnit, reconRecoverOrphan: prepReconRecoverOrphan },
    shift: { resetUnit: shiftWeighResetUnitPOS, healPending: shiftWeighHealPendingPOS, applyLine: weighDispatcher(shiftWeighApplyLinePOS,route), reclassToConsumption: shiftWeighReclassToConsumptionPOS, absSig: shiftWeighAbsSig, finish: shiftWeighFinishPOS, resFromRt: shiftWeighResFromRtPOS },
    util: { retry: _ueRetryAsync, round2, fmtQty: fmtPrepQty },
    duty: { CFG: DUTY, wasteDecision: dutyWasteDecision, closePolicy: dutyClosePolicy, markMixup: dutyMarkMixup, expireTask: dutyExpireTask, base: dutyBase, needsRecount: dutyNeedsRecount, needsNotify: dutyNeedsNotify, sameWeigh: dutySameWeigh, presence: dutyPresence, onDuty: dutyOnDuty,
      detectRecipeBias: dutyDetectRecipeBias, attributeInterval: dutyAttributeInterval, resolveVerification: dutyResolveVerification,
      lotBookAt: dutyLotBookAt, lotBookAtExact: dutyLotBookAtExact, recipeSig: dutyRecipeSig, recoverVerifyUndo: dutyRecoverVerifyUndo, onNlWeigh: dutyOnNlWeigh, flush: dutyFlush, bg: dutyBg, buildDigest: dutyBuildDigest, digest: dutyDigest, refreshDigest: dutyRefreshDigest, writeDigest: dutyWriteDigest, gateCheck: dutyGateCheck, lotBookNow: dutyLotBookNow, onCount: dutyOnCount, verifyCommit: dutyVerifyCommit, expireTasks: dutyExpireTasks, listOpenTasks: dutyListOpenTasks,
      reassign: dutyReassign, contest: dutyContest, keep: dutyKeep, resetBaseline: dutyResetBaseline, listCases: dutyListCases, usageSince: async (prepId, fromMs, toMs) => dutyUsageFromTx(await dutyLoadPrepTx(prepId, fromMs, toMs), fromMs, toMs), txTime: dutyTxTime },
    // [E6] Đồng hồ engine: now() (giờ máy chủ khi serverClock), offset (ms) đang dùng.
    clock: { now: () => C.now(), offset: () => C.clockOffset, isServer: () => !!C.serverClock }
  };
  fn.shiftWeighApplyLinePOS=api.shift.applyLine;
  return api;
}
// unit_engine2_v1.js
const policy=(function(root){
'use strict';
const VERSION=1, POLICY='finish_equal_barista_v1', DAY=86400000;
const states={case:['new','checking','ready','decided','review','closed','voided','superseded'],task:['queued','claimed','in_progress','waiting_dependency','retry_wait','exception_recorded','done','superseded','cancelled']};
const ms=v=>v&&typeof v.toMillis==='function'?v.toMillis():typeof v==='number'?v:Date.parse(v||'');
const finite=v=>v!==null&&v!==undefined&&String(v).trim()!==''&&Number.isFinite(Number(v));
const stable=v=>v===undefined?'null':v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(stable).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';
function storeId(id){if(!/^gg\d{2}$/.test(id))throw Error('Engine2: điểm bán không hợp lệ');return id;}
function collection(kind,id){storeId(id);return kind+'_gieogieo'+(id==='gg01'?'':'__'+id);}
// Bảng DÙNG CHUNG mọi quán (loại G trong data_access) — không thêm hậu tố quán. Test đối chiếu GieoData.REG.
const SHARED=['price_history','prep_vessels','employees','recipes','recipe_history','prep_recipe_history','special_days'];
function tableName(kind,id){storeId(id);return pathFor(kind+'_gieogieo',id);}
const rootPath=id=>collection('duty_digests',id)+'/_engine2';
async function digest(value){const crypto=root.crypto||(typeof require==='function'?require('node:crypto').webcrypto:null);if(!crypto?.subtle)throw Error('Chưa có công cụ xác định mã thao tác');const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(String(value)));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');}
function key(...parts){return parts.map(x=>encodeURIComponent(String(x))).join('~');}
function round(n){return Math.round((Number(n)+Number.EPSILON)*100)/100;}
function split(total,ids){
 if(!finite(total)||Number(total)<0)throw Error('Engine2: tổng phân bổ không hợp lệ');
 const people=[...new Set(ids)].sort();if(!people.length)throw Error('Engine2: chưa nối được nhóm pha chế');
 const cents=Math.round(Number(total)*100);if(!Number.isSafeInteger(cents))throw Error('Engine2: lượng vượt độ chính xác');
 const q=Math.floor(cents/people.length),r=cents%people.length;
 return people.map((id,i)=>({employeeId:id,value:(q+(i<r?1:0))/100}));
}
// Chủ quán chốt 22/10: ca KHÔNG ghi chức năng (thiếu trường roles hoặc rỗng) = pha chế — ở Gieo ai đứng ca cũng pha chế
// (dữ liệu thật 1/9–22/10: không ca nào ghi chức năng). Ca có ghi chức năng thì theo đúng chức năng đó (chỉ 'order' → không).
const isBarista=s=>!!s&&(!Array.isArray(s.roles)||!s.roles.length||s.roles.includes('barista'));
function group(shifts,from,to){
 const start=ms(from),end=ms(to);if(!Number.isFinite(start)||!Number.isFinite(end)||start>=end)throw Error('Engine2: khoảng trách nhiệm không hợp lệ');
 const names=new Map(),refs=[],recorded=new Set();
 for(const s of shifts||[]){
  if(!s.employeeId||!isBarista(s))continue;
  const a=ms(s.checkedInAt),b=s.checkedOutAt?ms(s.checkedOutAt):Math.min(end,a+14*3600000);
  if(!Number.isFinite(a)||!Number.isFinite(b)||b<=a||a>=end||b<=start)continue;
  names.set(s.employeeId,s.employeeName||s.employeeId);if(s.id)refs.push(s.id);
  if(Array.isArray(s.roles)&&s.roles.includes('barista'))recorded.add(s.employeeId);
 }
 return {people:[...names].sort(([a],[b])=>a.localeCompare(b)).map(([id,name])=>({id,name,roleBasis:recorded.has(id)?'recorded':'not_recorded'})),shiftIds:[...new Set(refs)].sort()};
}
function interval(container,checkpoint,to){
 const opened=ms(container.openedAt),end=ms(to);if(!Number.isFinite(opened)||!Number.isFinite(end)||opened>=end)throw Error('Engine2: thiếu mốc mở hợp lệ');
 const at=checkpoint&&checkpoint.status==='valid'&&checkpoint.containerId===container.id?ms(checkpoint.countedAt):NaN;
 return {from:new Date(Number.isFinite(at)&&at>opened&&at<end?at:opened).toISOString(),to:new Date(end).toISOString(),checkpointId:Number.isFinite(at)&&at>opened&&at<end?checkpoint.id||'':null};
}
/* Luật «nhập sai quy cách» (chủ quán 23/10). Quán không cân hàng nhập → KHÔNG kết luận từ một mã:
 * - báo hết còn dư < minFrac dung tích → xử lý hao hụt bình thường;
 * - mã không thuộc phiếu nhận THẬT (vd RESET_TON_KHO — opts.receipt === false) → hao hụt;
 * - đã đối chiếu nhãn bao mà quy cách in trên bao = khai báo (opts.rejected) → hao hụt (không phải sai quy cách);
 * - mã DUY NHẤT của nguyên liệu đó trong phiếu nhận → kết luận HAO HỤT (như ca 300 g);
 * - có mã cùng loại cùng phiếu nhận: mã đó đã dùng xong mà CŨNG còn dư gần cùng tỷ lệ → nghi sai quy cách (không quy pha chế);
 *   mã đó dùng xong bình thường → hao hụt; mã đó CHƯA dùng xong → CHỜ (không phân bổ), quá maxWaitDays thì xử lý hao hụt. */
const SPEC={minFrac:0.15,tol:0.1,maxWaitDays:45};
function lotKey(c){return c&&c.itemId&&c.receiveRefId?c.itemId+'|'+c.receiveRefId:null;}
// leftover = tổng phần hụt suốt đời của mã này (dư lúc báo hết + hụt đã ghi ở các lần cân); siblings[].shortfall tương tự.
function specCheck(container,leftover,siblings,now,opts){
 const P={...SPEC,...(opts||{})},cap=Number(container&&container.baseQty)||0,f=cap>0?(Number(leftover)||0)/cap:0;
 if(!(cap>0)||f<P.minFrac)return {action:'decide',reason:'normal',frac:f};
 const key=lotKey(container),sib=key?(siblings||[]).filter(s=>s&&s.id!==container.id&&lotKey(s)===key&&!['voided','cancelled'].includes(s.status)):[];
 if(P.receipt===false)return {action:'decide',reason:'no_receipt',frac:f,lot:key};
 if(P.rejected)return {action:'decide',reason:'spec_rejected',frac:f,lot:key};
 if(!sib.length)return {action:'decide',reason:'only_unit',frac:f,lot:key};
 const done=sib.filter(s=>s.status==='finished');
 // Tổng phần hụt SUỐT ĐỜI mã (các lần cân đã ghi hụt + dư lúc báo hết) — mã đã cân giữa chừng thì lúc báo hết dư rất ít.
 const fr=s=>Number(s.baseQty)>0?(Number(s.shortfall!=null?s.shortfall:s.wasteBase)||0)/Number(s.baseQty):0;
 const match=done.find(s=>fr(s)>=P.minFrac&&Math.abs(fr(s)-f)<=P.tol);
 if(match)return {action:'spec',reason:'sibling_same_shortfall',frac:f,lot:key,siblingId:match.id,siblingFrac:fr(match)};
 if(done.length)return {action:'decide',reason:'sibling_normal',frac:f,lot:key,siblingId:done[0].id,siblingFrac:fr(done[0])};
 const fin=ms(container.finishedAt);if(Number.isFinite(fin)&&Number.isFinite(Number(now))&&Number(now)-fin>P.maxWaitDays*DAY)return {action:'decide',reason:'wait_timeout',frac:f,lot:key};
 return {action:'wait',reason:'waiting_sibling',frac:f,lot:key,siblingIds:sib.map(s=>s.id).sort()};
}
// Biến quyết định chia đều thành hồ sơ «chờ mã cùng phiếu» / «nghi sai quy cách»: không phân bổ cho người, giữ toàn bộ ở pending.
function specOutcome(result,check){
 if(!check||!['spec','wait'].includes(check.action)||result.status==='voided')return result;
 const pct=Math.round(check.frac*100),spec=check.action==='spec';
 return {...result,status:spec?'decided':'checking',basis:spec?'spec_mismatch':'waiting_sibling',allocations:[],pending:{qty:result.quantity,value:result.amount},
  spec:{...check},waitLot:spec?null:check.lot,control:spec?null:result.control,actions:spec?[{type:'spec_confirm',targetId:result.itemId,assignment:'current_barista_group'}]:[],
  explanation:spec?'Mã cùng loại cùng phiếu nhận cũng còn dư ~'+Math.round(check.siblingFrac*100)+'% khi báo hết (mã này '+pct+'%) → nghi nhập sai quy cách. Không quy trách nhiệm cho pha chế; đối chiếu nhãn bao với phiếu nhận.'
   :'Báo hết còn dư '+pct+'% dung tích. Phiếu nhận còn mã cùng loại chưa dùng xong → CHỜ mã đó dùng xong mới kết luận (sai quy cách hay hao hụt); chưa phân bổ trách nhiệm.'};
}
// Lệch NL khi nấu mẻ BTP (dòng sổ «Chờ quản lý duyệt» do POS bật) — chủ quán chốt 23/10: công thức đã R&D kỹ nên
// không giữ lại việc nào cho quản lý. Trong sai số (≤ max(15 g/ml, 5%)) → tự duyệt; 5–25% → tự duyệt + theo dõi dồn
// (cùng người, cùng NL, cùng chiều lặp lại → thông báo); > 25% «lệch lớn», > 50% «lệch rất lớn» → vẫn tự xử lý: ghi rõ
// người chịu trách nhiệm + mốc thời gian vào báo cáo tháng và tạo THÔNG BÁO ĐỂ BIẾT (quản lý hỏi giải trình riêng).
const PREP_REVIEW={absQty:{g:15,ml:15,kg:0.015,l:0.015},minor:0.05,large:0.25,veryLarge:0.5,repeatN:3,repeatDays:30};
const PREP_ROW=/^prep_(after|variance|surplus|pre)_/;
function prepVariance(tx,unit){
 const t=tx||{},id=String(t.id||''),m=id.match(PREP_ROW);if(!m||t.needsReview!==true||t.voided===true)return null;
 const kind=m[1],r=t.responsibility||{},batchId=t.referenceId||'',itemId=t.itemId||'';
 let base,dev,basis;
 if(kind==='pre'){base=Number(t.bookBefore)||0;dev=-(Number(t.qty)||0);basis='book';}   // cân trước mẻ: số cân − sổ = qty → lệch dương = thiếu tồn
 else if(kind==='surplus'){base=Number(t.expectedQty)||0;dev=-(Number(t.qty)||0);basis='book';}   // sổ ghi thấp hơn thực tế (qty > 0)
 else{base=Number(t.expectedQty)||0;basis='recipe';
  const obs=kind==='variance'?Number(t.observedDecrease):Math.abs(Number(t.qty)||0)+(Number(t.uncertainVariance)||0);
  if(!Number.isFinite(obs))return null;dev=obs-base;}
 const u=String(unit||'').toLowerCase(),abs=PREP_REVIEW.absQty[u]||0,mag=Math.abs(dev);
 const ratio=base>0?mag/base:mag>abs?Infinity:0;
 const resp=kind==='pre'?{employeeId:t.responsibleEmployeeId||t.staffEmployeeId||'',employeeName:t.responsibleEmployeeName||t.staff||'',role:t.responsibilityRole||'người chốt cân'}
  :{employeeId:r.employeeId||t.staffEmployeeId||'',employeeName:r.employeeName||t.staff||'',role:r.role||'người cân chốt',batchOperatorId:r.batchOperatorId||'',batchOperatorName:r.batchOperatorName||''};
 return {kind,basis,txId:id,batchId,itemId,unit:u,base:round(base),deviation:round(dev),ratio,abs,direction:dev>0?'over':dev<0?'under':'none',
  key:kind==='pre'?key('pre',batchId,t.containerId||id):key(batchId,itemId),responsible:resp,businessDate:t.businessDate||''};
}
function prepReviewClass(v){
 if(!v)return null;const mag=Math.abs(v.deviation);
 if(mag<=Math.max(v.abs,PREP_REVIEW.minor*v.base))return {band:'within',fyi:false,track:false,label:'Trong sai số cân'};
 if(v.ratio<=PREP_REVIEW.large)return {band:'moderate',fyi:false,track:true,label:'Lệch vừa (5–25%) — theo dõi dồn'};
 if(v.ratio<=PREP_REVIEW.veryLarge)return {band:'large',fyi:true,track:true,severity:'warning',label:'Lệch lớn (25–50%) — cần nhân viên giải trình'};
 return {band:'very_large',fyi:true,track:true,severity:'danger',label:'Lệch rất lớn (> 50%) — cần người chịu trách nhiệm giải trình'};
}
// Theo dõi dồn: các lần lệch vừa trở lên cùng người / NL / chiều trong repeatDays (mỗi mẻ tính một lần — key).
function prepTrack(entries,v,cls,at){
 const cut=ms(at)-PREP_REVIEW.repeatDays*DAY,list=(entries||[]).filter(e=>ms(e.at)>=cut&&e.k!==v.key);
 list.push({k:v.key,at,ratio:Number.isFinite(v.ratio)?round(v.ratio*100)/100:null,band:cls.band,txId:v.txId});
 return {entries:list.slice(-20),repeated:list.length>=PREP_REVIEW.repeatN};
}
// Pha nhầm trong NHÓM DỄ NHẦM (chủ quán 23/10, docs/KE_HOACH_PHA_NHAM_NHOM.md). Thuần, không đọc / ghi.
// Chỉ ghép trong cùng nhóm do chủ quán khai báo (trường nhomDeNham). Không bao giờ suy ra bill / người cụ thể.
const MIXUP={tolAbs:15,tolFrac:0.1,minQty:15,ambiguity:0.05,reweighTol:0.35,watchDays:7,watchCleanNeeded:3,zSig:3.5,zTol:2,scoop:0.15,noiseDays:30};
const mixTol=q=>Math.max(MIXUP.tolAbs,MIXUP.tolFrac*Math.abs(Number(q)||0));
const groupKey=v=>String(v||'').trim().replace(/\s+/g,' ').toLowerCase();
// Phần ăn 1 ly ước từ bán trong khoảng: lượng nhỏ nhất của một bill (bill 2 ly vẫn ≥ 1 phần).
function mixPortion(events){const q=(events||[]).map(e=>Number(e.qty)).filter(x=>x>0.0001).sort((a,b)=>a-b);return q.length?q[0]:0;}
// m = {id, group, variance (đếm − sổ), sold, portion, production:[qty]} ; trả null nếu không hợp lệ.
// Độ nhiễu đếm hằng ngày của một món (σ) ước từ |lệch| các ngày trước: σ ≈ trung vị |lệch| / 0.6745. Thiếu lịch sử → 0 (dùng ngưỡng cố định).
function mixNoise(pastVariances){const a=(pastVariances||[]).map(v=>Math.abs(Number(v))).filter(Number.isFinite).sort((p,q)=>p-q);if(a.length<5)return 0;const m=a.length%2?a[(a.length-1)/2]:(a[a.length/2-1]+a[a.length/2])/2;return round(m/0.6745);}
function mixPair(x,y){
 const s=Number(x.variance),d=-Number(y.variance);if(!(s>=MIXUP.minQty)||!(d>=MIXUP.minQty)||groupKey(x.group)!==groupKey(y.group)||!groupKey(x.group)||x.id===y.id)return null;
 if(!(Number(x.portion)>0))return null;
 const nx=Number(x.noise)||0,ny=Number(y.noise)||0;
 if(s<MIXUP.zSig*nx||d<MIXUP.zSig*ny)return null;                  // lệch phải BẤT THƯỜNG so với nhiễu đếm hằng ngày của chính món đó
 const k=Math.round(s/Number(x.portion));if(k<1)return null;
 if(Math.abs(s-k*x.portion)>Math.max(mixTol(s),MIXUP.zTol*nx))return null;   // dư ≈ bội số phần 1 ly của món dư
 if(s>(Number(x.sold)||0)+mixTol(s))return null;                  // không thể pha nhầm nhiều hơn số đã bán
 const e1=Math.abs(d-s),e2=Number(y.portion)>0?Math.abs(d-k*y.portion):Infinity,err=Math.min(e1,e2);
 if(err>Math.max(mixTol(Math.max(s,d)),MIXUP.zTol*Math.hypot(nx,ny)+MIXUP.scoop*s))return null;   // thiếu ≈ dư (muỗng / ca của món khác lệch chút)
 const batch=[x,y].find(m=>(m.production||[]).some(q=>Math.abs(Number(q)-s)<=mixTol(s)||Math.abs(Number(q)-d)<=mixTol(d)));
 return {surplusId:x.id,shortageId:y.id,group:x.group,k,qty:round(Math.min(s,d)),surplus:round(s),shortage:round(d),
  err:round(err/Math.max(s,d)+Math.abs(s-k*x.portion)/s),hypothesis:batch?'batch_mislabel':'mixup',batchItemId:batch?batch.id:null};
}
// Ghép một-một trong nhóm: nhiều cặp nhất, rồi sai số nhỏ nhất; cách ghép khác cùng số cặp và sai số gần bằng → mập mờ.
function mixMatch(members,opts={}){
 const out={pairs:[],ambiguous:[],reversed:[]},byGroup=new Map();
 for(const m of members||[])if(groupKey(m.group)){const k=groupKey(m.group);if(!byGroup.has(k))byGroup.set(k,[]);byGroup.get(k).push(m);}
 for(const [gk,list] of byGroup){
  const S=list.filter(m=>Number(m.variance)>=MIXUP.minQty),T=list.filter(m=>-Number(m.variance)>=MIXUP.minQty);if(!S.length||!T.length)continue;
  const options=[];
  (function walk(i,used,acc){if(i===S.length){if(acc.length)options.push(acc.slice());return;}walk(i+1,used,acc);
   for(const y of T)if(!used.has(y.id)){const p=mixPair(S[i],y);if(p){used.add(y.id);acc.push(p);walk(i+1,used,acc);acc.pop();used.delete(y.id);}}})(0,new Set(),[]);
  if(!options.length)continue;
  const score=o=>o.reduce((a,p)=>a+p.err,0),sig=o=>o.map(p=>p.surplusId+'>'+p.shortageId).sort().join(',');
  options.sort((a,b)=>b.length-a.length||score(a)-score(b));
  const best=options[0],rival=options.find(o=>o.length===best.length&&sig(o)!==sig(best)&&score(o)-score(best)<=MIXUP.ambiguity*best.length);
  if(rival){out.ambiguous.push({group:list[0].group,options:[sig(best),sig(rival)]});continue;}
  for(const p of best){
   // Hôm trước kết luận «nhập nhầm ô» cho cặp ngược chiều cùng lượng → hôm nay chỉ là sổ tự đúng lại, không phải sự cố mới.
   const rev=(opts.entryErrors||[]).find(e=>e.surplusId===p.shortageId&&e.shortageId===p.surplusId&&Math.abs(Number(e.qty)-p.qty)<=mixTol(p.qty));
   if(rev){out.reversed.push({...p,hypothesis:'entry_error_reverse',reverseOf:rev.id||null});continue;}
   out.pairs.push(p);
  }
 }
 return out;
}
// Cân lại lúc mở ca (trước bán): sổ X đã bị cộng ~qty, sổ Y bị trừ ~qty nếu là nhập nhầm ô → cân lại X thấp hơn sổ ~qty, Y cao hơn ~qty.
function mixReweigh(pair,read){
 const dx=Number(read.surplusCounted)-Number(read.surplusBook),dy=Number(read.shortageCounted)-Number(read.shortageBook);
 if(![dx,dy].every(Number.isFinite))return {outcome:'invalid'};
 const tol=Math.max(mixTol(pair.qty),MIXUP.reweighTol*pair.qty);
 if(Math.abs(dx+pair.qty)<=tol&&Math.abs(dy-pair.qty)<=tol)return {outcome:'entry_error',dx:round(dx),dy:round(dy)};
 if(Math.abs(dx)<=tol&&Math.abs(dy)<=tol)return {outcome:'suspected_wrong_drink',dx:round(dx),dy:round(dy)};
 return {outcome:'inconclusive',dx:round(dx),dy:round(dy)};
}
// Thông báo «Lệch đếm bán thành phẩm» / «Lệch lớn» (vụ lệch đếm cuối ngày) — cùng nguyên tắc chủ quán chốt 23/10 cho lệch NL
// khi nấu mẻ: so với lượng ĐÃ DÙNG trong khoảng (như Unit Engine dutyBase), ≤ max(15, 5%) / ≤ 25% → hệ thống tự xử lý (đóng
// thông báo); > 25% → giữ làm THÔNG BÁO ĐỂ BIẾT. Phân bổ trách nhiệm do Unit Engine (vụ lệch) quyết, ở đây không đổi.
function countAlertClass(variance,usage,book,unit){
 const u=Number(usage)||0,b=Number(book)||0,base=u>0?u:b>0?b:1,abs=PREP_REVIEW.absQty[String(unit||'').toLowerCase()]||0,mag=Math.abs(Number(variance)||0);
 const v={deviation:round(Number(variance)||0),base:round(base),abs,ratio:mag/base};return {...v,...prepReviewClass(v)};
}
const ueKey=(...p)=>p.join('_').replace(/[^\w\-]/g,'_').slice(0,180);   // = P.key của unit_engine (mã hồ sơ vụ lệch)
// BTP âm — dùng loại thay thế (chủ quán 23/10, docs/KE_HOACH_BTP_AM.md): hệ thống tự xác nhận khi loại thay thế THIẾU cuối
// ngày khớp lượng cần bù trong ±10%, tối đa 30 (nhân viên còn nếm thử). Lượng thiếu của loại thay thế quy về đơn vị món bị âm.
const SUB_TOL={frac:0.1,cap:30};
// ctx.allocated {kind:id → tổng lượng đã phân bổ cho MỌI phiếu cùng ngày dùng loại này}: một loại thay thiếu 200 g có thể chia cho nhiều
// phiếu — mỗi phiếu chỉ được tính phần ĐÃ PHÂN BỔ cho nó (expectedQty, POS phân theo phần còn lại), không phải cả lượng thiếu chung.
//   · thiếu phủ: Σ min(đã phân bổ, thiếu thật)/tỉ lệ so với lượng cần bù;  · thừa: phần thiếu của loại thay mà KHÔNG phiếu nào giải thích.
// Không có ctx / phiếu cũ không có expectedQty → như cũ (so thẳng tổng thiếu với lượng cần bù).
function subCheck(r,ctx){
 const subs=(r&&r.substitutions)||[],R=Number(r&&r.remainder)||0;
 if(!subs.length||!(R>0))return {ok:false,reason:'no_substitution',need:R,covered:0,tol:0};
 let covered=0,more=0;
 for(const x of subs){
  const ratio=Number(x.ratio)>0?Number(x.ratio):1,short=Number(x.observedShortQty)||0,exp=Number(x.expectedQty);
  const give=Number.isFinite(exp)&&exp>=0?Math.min(exp,short):short;
  covered+=give/ratio;
  const key=(x.kind||'prep')+':'+(x.id||x.prepId),alloc=ctx&&ctx.allocated?Number(ctx.allocated[key]):NaN;
  more+=Math.max(0,short-(Number.isFinite(alloc)?Math.max(alloc,give):give))/ratio;
 }
 covered=round(covered);more=round(more);
 const tol=round(Math.min(SUB_TOL.frac*R,SUB_TOL.cap)),under=round(R-covered);
 if(under>tol)return {ok:false,reason:'substitute_short_less',need:round(R),covered,diff:round(-under),tol};
 if(more>tol)return {ok:false,reason:'substitute_short_more',need:round(R),covered,diff:more,tol};
 return {ok:true,reason:'match',need:round(R),covered,diff:round(covered-R),tol};
}
// Chênh giá vốn khi xác nhận bù — chép công thức _btpAmApplySubstitution (quanlygieo).
function subCogsDelta(r){
 const costA=Number(r.costPerUnit)||0;let covered=0,costB=0;
 for(const x of r.substitutions||[]){costB+=(Number(x.expectedQty)||0)*(Number(x.costPerUnit)||0);covered+=Number(x.coversQty)>0?Number(x.coversQty):(Number(x.expectedQty)||0)/(Number(x.ratio)||1);}
 covered=Math.min(covered,Number(r.remainder)||0);return Math.round(costB-covered*costA);
}
function decision(input){
 const {store,sourceId,source,container,shifts,checkpoint,valuation}=input;storeId(store);
 if(!source||source.type!=='WASTE'||source.voided===true||!(Number(source.qty)<0))return {schemaVersion:1,policyVersion:POLICY,storeId:store,sourceId,sourcePath:collection('stock_transactions',store)+'/'+sourceId,status:'voided',quantity:0,amount:0,allocations:[],reason:'SOURCE_INACTIVE'};
 if(!container||container.id!==source.referenceId||container.itemId!==source.itemId||sourceId!=='finish_'+container.id+'_WASTE')throw Error('Engine2: nguồn báo hết không khớp tem');
 if(container.status!=='finished'||container.wasteBasis!=='unit_engine'||Math.abs(Number(container.wasteBase)+Number(source.qty))>0.005)throw Error('Engine2: báo hết chưa chốt hoặc nguồn vừa thay đổi');
 const range=interval(container,checkpoint,container.finishedAt),g=group(shifts,range.from,range.to);
 if(!g.people.length)throw Error('Engine2: chưa đọc được nhóm pha chế của khoảng này');
 const quantity=round(-Number(source.qty)),qty=split(quantity,g.people.map(p=>p.id));
 const amount=valuation&&finite(valuation.amount)&&Number(valuation.amount)>=0?round(valuation.amount):null;
 const money=amount===null?null:split(amount,g.people.map(p=>p.id));
 return {schemaVersion:1,policyVersion:POLICY,storeId:store,status:'decided',decisionMode:'auto',basis:'policy_equal_share',sourceId,
  sourcePath:collection('stock_transactions',store)+'/'+sourceId,containerId:container.id,itemId:source.itemId,itemName:container.itemName||source.itemId,unit:container.unit||'',quantity,
  interval:range,shiftIds:g.shiftIds,valuation:valuation||{status:'missing',amount:null},amount,
  allocations:qty.map((p,i)=>({employeeId:p.employeeId,employeeName:g.people.find(e=>e.id===p.employeeId).name,qty:p.value,value:money?money[i].value:null,basis:'policy_equal_share',roleBasis:g.people.find(e=>e.id===p.employeeId).roleBasis})),
  explanation:'Chia đều nhóm pha chế có ca thực tế giao với khoảng từ mốc cân hợp lệ gần nhất hoặc mở tem đến báo hết. Đây là trách nhiệm theo chính sách, không kết luận hành vi cá nhân.',
  control:{level:2,targetId:source.itemId,requirements:['checkpoint_soon','barista_handover','day_close'],manualFloor:0},
  actions:[{type:'weigh_open_units',targetId:source.itemId,assignment:'current_barista_group',handover:'next_barista_group'}]};
}
function audit(d){
 const issues=[];if(d.status==='voided')return issues;
 if(!d.allocations?.length&&!['manual_source','spec_mismatch','waiting_sibling'].includes(d.basis))issues.push('NO_BARISTA_ALLOCATION');
 if(Math.abs(round((d.allocations||[]).reduce((s,a)=>s+Number(a.qty),0)+(Number(d.pending?.qty)||0))-d.quantity)>0.005)issues.push('QUANTITY_MISMATCH');
 if(d.amount!==null&&Math.abs(round(d.allocations.reduce((s,a)=>s+Number(a.value),0)+(Number(d.pending?.value)||0))-d.amount)>0.005)issues.push('MONEY_MISMATCH');
 if(new Set((d.allocations||[]).map(a=>a.employeeId)).size!==d.allocations?.length)issues.push('DUPLICATE_PERSON');
 if(!Number.isFinite(ms(d.interval?.from))||ms(d.interval.from)>=ms(d.interval.to))issues.push('INVALID_INTERVAL');
 return issues;
}
function measuredDecision(input){
 const {store,sourceId,source,container,shifts,checkpoint,countedAt,valuation}=input;storeId(store);
 if(!source||source.type!=='WASTE'||source.voided||!(Number(source.qty)<0)||source.containerId!==container.id||source.itemId!==container.itemId)throw Error('Engine2: dòng hao hụt cân không khớp mã');
 const range=interval(container,checkpoint,countedAt),g=group(shifts,range.from,range.to);if(!g.people.length)throw Error('Engine2: chưa đọc được nhóm pha chế của khoảng cân');
 const quantity=round(-Number(source.qty)),amount=valuation&&finite(valuation.amount)?round(valuation.amount):null;
 const qty=split(quantity,g.people.map(p=>p.id)),money=amount===null?null:split(amount,g.people.map(p=>p.id));
 return {schemaVersion:1,policyVersion:POLICY,storeId:store,status:'decided',decisionMode:'auto',basis:'policy_equal_share',sourceId,sourcePath:collection('stock_transactions',store)+'/'+sourceId,
  itemId:source.itemId,itemName:container.itemName||source.itemId,containerId:container.id,unit:container.unit||'',quantity,amount,valuation:valuation||{status:'missing',amount:null},interval:range,shiftIds:g.shiftIds,
  allocations:qty.map((p,i)=>({employeeId:p.employeeId,employeeName:g.people.find(e=>e.id===p.employeeId).name,qty:p.value,value:money?money[i].value:null,basis:'policy_equal_share',roleBasis:g.people.find(e=>e.id===p.employeeId).roleBasis})),
  explanation:'Hao hụt đã ghi trong lượt cân, chia đều pha chế thuộc khoảng giữa mốc vật lý trước và lần cân này. Không ghi thêm WASTE.'};
}
function transition(kind,state,event){
 if(!states[kind]?.includes(state))throw Error('Engine2: trạng thái không hợp lệ');
 // Bảng theo DAC_TA 3.2–3.4 (test tích Descartes tests/unit_engine2_fsm.test.js). Trùng / đến muộn → không đổi trạng thái.
 if(event==='RETRY'||event==='LATE_ACK'||event==='LATE_EVENT')return state;
 const table=kind==='case'?{
  CHECK_START:{new:'checking'},EVIDENCE_READY:{checking:'ready'},EVIDENCE_MISSING:{checking:'checking'},DUE:{checking:'checking'},DECIDE:{ready:'decided'},RESULTS_CONFIRMED:{decided:'closed'},
  CONTEST:{decided:'review',closed:'review'},REVIEW_RESULT:{review:'decided'},REVIEW_DUE:{review:'review'},SOURCE_CORRECTED:{checking:'checking',ready:'checking',decided:'checking',closed:'checking',review:'review'},
  SOURCE_REMOVED:{new:'checking',checking:'checking',ready:'checking',decided:'checking',closed:'checking',review:'review'},RESTORE_SOURCE:{voided:'checking'}
 }:{CLAIM:{queued:'claimed',retry_wait:'claimed'},START:{claimed:'in_progress'},NEED_INPUT:{claimed:'waiting_dependency',in_progress:'waiting_dependency'},DEPENDENCY_READY:{waiting_dependency:'queued'},
  TRANSIENT_FAILURE:{claimed:'retry_wait',in_progress:'retry_wait'},LEASE_EXPIRED:{claimed:'retry_wait',in_progress:'retry_wait'},VALID_RESULT:{in_progress:'done'},RECOVERY:{exception_recorded:'queued'},NEXT_SHIFT:{exception_recorded:'queued'},DUE:{exception_recorded:'queued'}};
 if(event==='EXPLICIT_VOID'&&kind==='case'&&!['voided','superseded'].includes(state))return 'voided';
 if(event==='CASE_MERGED'&&kind==='case'&&state!=='superseded')return 'superseded';
 if(kind==='task'&&event==='HANDOVER_EXIT_WITH_EXCEPTION'&&!['done','superseded','cancelled'].includes(state))return 'exception_recorded';
 if(kind==='task'&&['NEW_REVISION','VALID_VOID'].includes(event)&&!['done','superseded','cancelled'].includes(state))return event==='VALID_VOID'?'cancelled':'superseded';
 const result=table[event]?.[state];if(!result)throw Error('INVALID_TRANSITION: '+kind+'/'+state+'/'+event);return result;
}
// Đi qua từng bước; bước nào sai bảng thì ném INVALID_TRANSITION (không «đánh dấu xong» âm thầm).
function path(kind,state,events){let s=state;for(const e of events)s=transition(kind,s,e);return s;}
// Hồ sơ hao hụt: trạng thái mới khi worker chốt kết quả (outcome 'decided' | 'voided') — chưa có hồ sơ thì bắt đầu từ 'new'.
function caseFlow(old,outcome){
 const from=old||'new';
 if(outcome==='voided'){const events=from==='voided'?[]:['EXPLICIT_VOID'];return {status:path('case',from,events),events};}
 // Chờ thêm bằng chứng (mã cùng phiếu nhận chưa dùng xong): new → checking; đang checking thì giữ (EVIDENCE_MISSING).
 if(outcome==='checking'){if(from==='review')return {status:'review',events:[],hold:true};const events=from==='new'?['CHECK_START']:from==='checking'?['EVIDENCE_MISSING']:from==='voided'?['RESTORE_SOURCE']:['SOURCE_CORRECTED'];return {status:path('case',from,events),events};}
 if(from==='review')return {status:path('case',from,['SOURCE_CORRECTED']),events:['SOURCE_CORRECTED'],hold:true};
 const events=from==='new'?['CHECK_START','EVIDENCE_READY','DECIDE']:from==='voided'?['RESTORE_SOURCE','EVIDENCE_READY','DECIDE']:from==='checking'?['EVIDENCE_READY','DECIDE']:['SOURCE_CORRECTED','EVIDENCE_READY','DECIDE'];
 return {status:path('case',from,events),events};
}
// Việc cân: bắt đầu thực hiện từ trạng thái hiện tại (nhận việc + bắt đầu, qua đúng các bước đặc tả).
function taskStart(state){
 const pre={queued:[],retry_wait:[],exception_recorded:['RECOVERY'],waiting_dependency:['DEPENDENCY_READY'],claimed:null,in_progress:null}[state];
 if(state==='in_progress')return {status:'in_progress',events:[]};
 const events=pre===null?['START']:[...(pre||[]),'CLAIM','START'];return {status:path('task',state,events),events};
}
function control(previous,event,evidence={}){
 const p=previous||{level:0,manualFloor:0},floor=Math.max(0,Math.min(3,Number(p.manualFloor)||0));let level=Math.max(floor,Number(p.level)||0);
 if(event==='NEED_BASELINE')level=Math.max(level,1);
 else if(event==='PHYSICAL_LOSS')level=Math.max(level,2);
 else if(event==='MEASUREMENT_CONFLICT'){if(level<1)throw Error('INVALID_CONTROL_EVENT: MEASUREMENT_CONFLICT cần món đang được kiểm soát (mức ≥ 1)');level=3;}
 // Đổi cấu hình / công thức / cách đo: giữ mức (không xoá rủi ro); cần mốc mới thì tối thiểu M1.
 else if(['CONFIG_CHANGED','RECIPE_CHANGED','MEASUREMENT_CHANGED'].includes(event)){if(evidence.requireCheckpoint===true)level=Math.max(level,1);}
 else if(event==='CLEAN_WINDOW_PASSED'){
  // Automatic release is disabled until calibrated criteria have been explicitly configured.
  // Tiêu chí lấy từ bộ tham số đã hiệu chuẩn (evidence.criteria); thiếu thì dùng mốc khởi điểm đặc tả 3.3 (5 mốc / 3 ngày / cách 7 ngày).
  const k=evidence.criteria||{validPoints:5,activeDays:3,daysBetween:7};
  if(evidence.releaseEnabled===true&&evidence.validPoints>=k.validPoints&&evidence.activeDays>=k.activeDays&&evidence.usedEnough===true&&evidence.pending===0&&evidence.ackComplete===true&&evidence.daysSinceLastRelease>=k.daysBetween)level=Math.max(floor,level-1);
 }else if(!['ACK','TASK_RESULT','DUE','OFFLINE','NO_ACTIVITY','EXCEPTION','MANUAL_FLOOR_SET'].includes(event))throw Error('INVALID_CONTROL_EVENT');
 return {...p,level,manualFloor:floor};
}
function measurement(lines,item){
 const unit=String(item.unit||'').toLowerCase();const density=Number(item.densityGPerMl);
 const factor=unit==='g'?1:unit==='kg'?1000:unit==='ml'&&density>0?density:unit==='l'&&density>0?density*1000:0;
 if(!factor)throw Error('Chưa có đơn vị cân/tỷ trọng hợp lệ');
 if(!Array.isArray(lines)||!lines.length)throw Error('Chưa có số cân');
 let net=0;
 for(const l of lines){
  if(!l.vesselId||!l.variantId||!finite(l.tareG)||Number(l.tareG)<0||!finite(l.grossG)||Number(l.grossG)<Number(l.tareG))throw Error('Kiểm tra dụng cụ, bì và số cân tổng');
  net+=(Number(l.grossG)-Number(l.tareG))/factor;
 }
 return {net:round(net),factor,unit,tareSnapshots:lines.map(l=>({...l})),densitySnapshot:unit==='ml'||unit==='l'?density:null};
}
function outbox(storage,store){
 storeId(store);const name='gieo_engine2_outbox_v1_'+store;
 const read=()=>{const value=JSON.parse(storage.getItem(name)||'[]');if(!Array.isArray(value)||value.some(x=>x.storeId!==store))throw Error('Bộ nhớ công việc cần kiểm tra');return value;};
 return {read,put(command){if(!command.id||!['measurement','exception','close_exception','evidence'].includes(command.kind))throw Error('Lệnh lưu không hợp lệ');const rows=read();if(rows.some(x=>x.id===command.id))return;if(rows.length>=100)throw Error('Bộ nhớ công việc đã đầy; kết nối để đồng bộ trước');storage.setItem(name,JSON.stringify([...rows,{...command,storeId:store}]));},remove(id){storage.setItem(name,JSON.stringify(read().filter(x=>x.id!==id)));}};
}
const api={VERSION,POLICY,DAY,states,ms,finite,stable,storeId,collection,SHARED,tableName,rootPath,key,digest,round,split,isBarista,group,interval,SPEC,lotKey,specCheck,specOutcome,PREP_REVIEW,PREP_ROW,prepVariance,prepReviewClass,prepTrack,SUB_TOL,subCheck,subCogsDelta,countAlertClass,ueKey,MIXUP,groupKey,mixTol,mixPortion,mixNoise,mixPair,mixMatch,mixReweigh,decision,measuredDecision,audit,transition,path,caseFlow,taskStart,control,measurement,outbox};

return api;
})(host);

// unit_engine2_staffing_v1.js
const staffing=(function(root){
'use strict';
const VERSION=1;
const DAY_MS=86400000;
// Cùng định nghĩa với unit_engine2_v1.isBarista: ca KHÔNG ghi chức năng (thiếu/rỗng) = pha chế; có ghi thì theo đúng chức năng.
const isBarista=s=>!!s&&(!Array.isArray(s.roles)||!s.roles.length||s.roles.includes('barista'));
const ms=x=>typeof x==='number'?x:Date.parse(x||'');
const ids=list=>[...new Set(list.filter(Boolean))];

/* Mô hình vận hành theo ca thật. `shifts`: ca (employeeId, roles, checkedInAt, checkedOutAt) trong cửa sổ gần đây.
 * 'single' = trong `recentDays` ngày gần nhất chỉ MỘT pha chế làm việc; 'multi' = từ hai người; 'unknown' = chưa có ca pha chế nào.
 * Chỉ nhìn người đang làm gần đây: người đã nghỉ từ lâu không giữ quán ở mô hình nhiều người; người mới làm một ca là chuyển ngay. */
function operatingModel(shifts,opts={}){
 const now=opts.now??Date.now(),recentDays=opts.recentDays??14,windowDays=opts.windowDays??28;
 const from=now-windowDays*DAY_MS,recentFrom=now-recentDays*DAY_MS;
 const inWindow=(shifts||[]).filter(s=>s&&s.employeeId&&isBarista(s)&&ms(s.checkedInAt)>=from);
 const recent=inWindow.filter(s=>ms(s.checkedInAt)>=recentFrom);
 const hours={};for(const s of inWindow){const a=ms(s.checkedInAt),b=Number.isFinite(ms(s.checkedOutAt))?ms(s.checkedOutAt):a;hours[s.employeeId]=(hours[s.employeeId]||0)+Math.max(0,b-a)/3600000;}
 const people=ids(inWindow.map(s=>s.employeeId)).map(id=>({id,hours:Math.round((hours[id]||0)*10)/10}));
 const recentIds=ids(recent.map(s=>s.employeeId));
 const model=recentIds.length>=2?'multi':recentIds.length===1?'single':'unknown';
 return {model,recentIds,people,windowDays,recentDays,shifts:inWindow.length};
}

/* Người kết ca của một ngày = pha chế có giờ ra muộn nhất (chưa check-out thì tính giờ vào). Rỗng nếu ngày đó không có ca pha chế. */
function lastCloser(dayShifts){
 let best=null,bestAt=-Infinity;
 for(const s of dayShifts||[]){
  if(!s||!s.employeeId||!isBarista(s))continue;
  const at=Number.isFinite(ms(s.checkedOutAt))?ms(s.checkedOutAt):ms(s.checkedInAt);
  if(Number.isFinite(at)&&at>=bestAt){best=s.employeeId;bestAt=at;}
 }
 return best||'';
}
/* Người đang có ca MỞ (chưa check-out) hôm nay và làm được việc pha chế. */
function openBaristas(todayShifts){return ids((todayShifts||[]).filter(s=>s&&!s.checkedOutAt&&isBarista(s)).map(s=>s.employeeId));}
/* Đầu ca mà người mở ca duy nhất chính là người kết ca hôm trước → không được yêu cầu cân bất cứ thứ gì.
 * Thận trọng: chưa biết ai mở (không ai check-in) hoặc có từ hai người đang làm → KHÔNG bỏ (hỏi như thường). */
function sameOperator(openers,closer){return !!closer&&Array.isArray(openers)&&openers.length===1&&openers[0]===closer;}
/* Cân độc lập (M3) làm được khi có ít nhất một người đang mở ca KHÁC người cân trước. */
function independentPossible(openers,excludeId){
 if(!Array.isArray(openers)||!openers.length)return false;
 return !excludeId||openers.some(id=>id!==excludeId);
}

/* Chọn món cân ngẫu nhiên M0. `pool`: món có thể lấy mẫu (đã lọc điều kiện loại trừ). Ưu tiên món ĐÃ có trong danh sách cân bắt buộc
 * (`mandatory`) — lấy mẫu mà không tốn thêm lần cân nào. Chỉ khi không chọn được món nào như vậy mới thêm tối đa `extra` món ngoài danh sách.
 * Xoay vòng: món lâu chưa lấy mẫu trước, hòa thì món dùng nhiều trước. Trả {ids, extraIds} (extraIds = phần phải thêm dòng cân mới). */
function pickM0({pool,mandatory,lastM0={},act={},budget=2,extra=1}){
 const order=list=>[...list].sort((a,b)=>String(lastM0[a]||'').localeCompare(String(lastM0[b]||''))||(act[b]||0)-(act[a]||0)||String(a).localeCompare(String(b)));
 const inList=new Set(mandatory||[]),all=[...pool];
 const free=order(all.filter(id=>inList.has(id))).slice(0,Math.max(0,budget));
 const extraIds=free.length?[]:order(all.filter(id=>!inList.has(id))).slice(0,Math.max(0,Math.min(budget,extra)));
 return {ids:[...free,...extraIds],extraIds};
}

const api={VERSION,isBarista,operatingModel,lastCloser,openBaristas,sameOperator,independentPossible,pickM0};

return api;
})(host);

// unit_engine2_learn_v1.js
const learn=(function(root){
'use strict';
const VERSION=1,Z90=1.6449,LN2=Math.log(2);
// Kiểm được bằng phép đo: sai bì, tỷ trọng, định mức, tiêu hao không khai, đồng bộ, nhận hàng sai dung tích (D1), cân lệch hệ số.
const HYPOTHESES=['tare','density','recipe','unrecorded','sync','spec','scale'];
const TESTS={tare:'tare_check',density:'density_proof',recipe:'recipe_portion_weigh',unrecorded:'scan_open_units',sync:'resync_recount',spec:'spec_confirm',scale:'reference_weigh',physical:'handover_weigh_m2'};
// Tham số mặc định = TIÊN NGHIỆM khai báo (chưa hiệu chuẩn). Bản hiệu chuẩn mô phỏng / thật thay thế qua calibrate().
const DEFAULT_PARAMS={
 version:'prior-1',origin:'declared_prior',
 kEscalate:2.5,kClean:1.5,coldStartFactor:1.6,minMeasLearn:10,measUnsureFactor:2.5,measUpper:1,minExcess:{g:15,ml:15,cai:2,other:5},
 measSigma:{g:3,ml:4,cai:0.5,other:2},              // sai số một lần cân/đếm (đơn vị nền); đếm cái làm tròn ±0,5 → σ ≥ 0,5
 cusum:{k:0.5,h:4},                                 // cộng dồn thiếu nhỏ dưới ngưỡng từng lần (case A8)
 flagLik:{anomalyGivenSync:0.9,anomalyGivenOther:0.05,untrackedGivenUnrecorded:0.9,untrackedGivenOther:0.05},
 // Tiên nghiệm khai báo theo nhóm đơn vị — dùng khi nhóm chưa đủ món có dữ liệu (≥ minGroupItems), dữ liệu dần thay thế.
 groupPrior:{g:{mu:0.015,tau:0.01,sigma:0.02},ml:{mu:0.012,tau:0.01,sigma:0.02},cai:{mu:0.01,tau:0.02,sigma:0.05},other:{mu:0.015,tau:0.02,sigma:0.04}},minGroupItems:3,
 baseline:{minTrusted:20,minDays:14,minLearning:3,tauFloor:0.004,sigmaFloor:0.006,minObsUsed:{g:50,ml:50,cai:5,other:10},kCap:3},
 release:{validPoints:5,activeDays:3,minUsedRatio:2,daysBetween:7},
 priors:{tare:0.08,density:0.04,recipe:0.08,unrecorded:0.06,sync:0.04,spec:0.04,scale:0.03,physical:0.12,noise:0.51},
 tareSigma:{g:12,ml:12,cai:0,other:5},densitySigma:{unproven:0.05,proven:0.01},specMinFrac:0.15,specTol:0.1,scaleSigma:0.03,
 minutes:{tare_check:2,density_proof:4,recipe_portion_weigh:5,scan_open_units:2,resync_recount:3,spec_confirm:2,reference_weigh:1,handover_weigh_m2:3,m3_blind:4},
 calibration:{minLabels:30,maxBrier:0.2,minFit:10,ridge:1,keep:300},
 bounds:{'baseline.kCap':[2,5],kEscalate:[1.8,4],kClean:[0.8,2.5],coldStartFactor:[1,2.5],measUnsureFactor:[1,4],'cusum.h':[2.5,8],'release.validPoints':[3,12],'release.activeDays':[2,10]},
 liveStep:0.05
};
const unitGroup=u=>{u=String(u||'').toLowerCase();return u==='g'||u==='kg'?'g':u==='ml'||u==='l'?'ml':['cái','cai','miếng','mieng','gói','goi','chai','túi','tui','lon','hộp','hop'].includes(u)?'cai':'other';};
const median=a=>{const v=a.filter(Number.isFinite).sort((x,y)=>x-y);if(!v.length)return NaN;const m=v.length>>1;return v.length%2?v[m]:(v[m-1]+v[m])/2;};
const mad=a=>{const m=median(a);return 1.4826*median(a.map(x=>Math.abs(x-m)));};
const npdf=(x,mu,sd)=>{const z=(x-mu)/sd;return Math.exp(-0.5*z*z)/(sd*Math.sqrt(2*Math.PI));};
const get=(o,k)=>k.split('.').reduce((x,p)=>x==null?x:x[p],o);
const setK=(o,k,v)=>{const ps=k.split('.');let x=o;for(const p of ps.slice(0,-1))x=x[p];x[ps.at(-1)]=v;};
const clone=v=>JSON.parse(JSON.stringify(v));
const stable=v=>v===undefined?'null':v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(stable).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';
function hash(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(16).padStart(8,'0');}
const rate=o=>o.used>0?o.loss/o.used:NaN;
const usable=o=>o.verified!==false&&o.used>0&&Number.isFinite(o.loss)&&o.sampling!=='exception';
// Dữ liệu HỌC baseline: chỉ khoảng sạch — quan sát đã bị báo bất thường / cộng dồn bị LOẠI (có lý do), để baseline không hấp thụ hao hụt.
// Nợ FIFO / sổ âm (bán vượt sổ = DƯ so với sổ) đi nhánh KIỂM SỔ, không trộn vào mức hao hụt (không bù trừ che khoản thiếu khác).
const learnable=o=>usable(o)&&!o.flagged&&!(o.ctx&&o.ctx.fifoDebt);

/* ---------- Cấp 3: baseline gộp tầng (empirical Bayes, ước lượng bền) ---------- */
// accepted: {itemId: rate} mức thường đã XÁC MINH (cân phần định mức / quản lý chấp nhận có lý do) — mới được vượt trần nhóm.
function baseline(obs,params=DEFAULT_PARAMS,accepted={}){
 const P=params.baseline,by={};let excluded=0;
 for(const o of obs){if(usable(o)&&!learnable(o)){excluded++;continue;}if(learnable(o))(by[o.itemId]=by[o.itemId]||[]).push(o);}
 const lists=Object.entries(by),gOf=list=>unitGroup(list[0].unit);
 // 1) Sai số cân HỌC theo nhóm đơn vị: phân tán bền của phần dư LƯỢNG quanh trung vị tỷ lệ của món, ở các lượt có cân — cân kém thì tự nới.
 const meas={};
 // Học trên MỌI lượt có cân dùng được (cả mẫu đã báo bất thường): chỉ học trên mẫu chưa báo là cắt cụt phân bố → ước thấp sai số
 // → báo sai nhiều hơn → càng cắt cụt. MAD bền với số ít bất thường thật.
 const allBy={};for(const o of obs)if(usable(o)&&!(o.ctx&&o.ctx.fifoDebt)&&o.nWeigh>0)(allBy[o.itemId]=allBy[o.itemId]||[]).push(o);
 for(const [id,list] of Object.entries(allBy)){const g=unitGroup(list[0].unit),m=median((by[id]||list).map(rate));if(Number.isFinite(m))for(const o of list)(meas[g]=meas[g]||[]).push((o.loss-m*o.used)/Math.sqrt(o.nWeigh));}   // chuẩn hoá về MỘT lần cân
 // Cận trên theo cỡ mẫu (MAD hiệu suất ~37% → sai chuẩn ≈ σ/√(0,74·n)): ít mẫu thì nới, nhiều mẫu thì sát ước lượng.
 const measLearned=g=>meas[g]&&meas[g].length>=10?mad(meas[g])*(1+(params.measUpper??1)/Math.sqrt(0.74*meas[g].length)):null,measOf=g=>Math.max(params.measSigma[g]||0,measLearned(g)||0);
 // 2) Từng món: tách phân tán QUÁ TRÌNH khỏi sai số cân — var(tỷ lệ) = σp² + σm²·nCân/lượng² (không cộng sai số cân hai lần).
 const stats={};
 for(const [id,list] of lists){const g=gOf(list),r=list.map(rate),raw=mad(r),mv=median(list.map(o=>o.nWeigh>0?Math.pow(measOf(g),2)*o.nWeigh/Math.pow(o.used,2):0));
  stats[id]={g,list,r,n:r.length,m:median(r),raw:Number.isFinite(raw)?raw:NaN,sp:r.length>=3?Math.sqrt(Math.max(P.sigmaFloor*P.sigmaFloor,raw*raw-(Number.isFinite(mv)?mv:0))):NaN};}
 // 3) Tiên nghiệm nhóm (gộp tầng).
 const groupPrior={};
 for(const g of new Set(Object.values(stats).map(x=>x.g))){
  const items=Object.values(stats).filter(x=>x.g===g),ms=items.filter(i=>i.n>=P.minLearning).map(i=>i.m),all=items.map(i=>i.m),D=params.groupPrior[g]||params.groupPrior.other;
  let mu0=median(ms.length?ms:all),tau=Math.max(P.tauFloor,mad(ms.length>1?ms:all)||0),sig=Math.max(P.sigmaFloor,median(items.map(i=>i.sp))||0);
  // Nhóm chưa đủ món có dữ liệu → trộn với tiên nghiệm khai báo theo tỷ lệ số món (không để 1–2 món nhiễu quyết mức cả nhóm).
  const k=Math.min(1,ms.length/params.minGroupItems);if(k<1){mu0=k*(Number.isFinite(mu0)?mu0:D.mu)+(1-k)*D.mu;tau=Math.max(tau,D.tau*(1-k)+tau*k);sig=Math.max(sig,D.sigma*(1-k)+sig*k);}
  groupPrior[g]={mu0:Number.isFinite(mu0)?mu0:D.mu,tau,sigma:sig,items:items.length,dataItems:ms.length,measQty:measLearned(g),measN:(meas[g]||[]).length};
 }
 // 4) Ước lượng từng món: co về nhóm; trần nhóm khi chưa xác minh.
 const out={};
 for(const [id,x] of Object.entries(stats)){
  const gp=groupPrior[x.g],n=x.n,sp=Number.isFinite(x.sp)?x.sp:gp.sigma,rawS=Number.isFinite(x.raw)&&n>=3?Math.max(x.raw,sp):Math.sqrt(sp*sp+gp.tau*gp.tau);
  // «Đủ tin cậy» cần mốc CÓ THÔNG TIN: lượng dùng của khoảng ≥ ngưỡng theo nhóm (đặc tả 6.2 — lượng dùng đủ).
  const info=x.list.filter(o=>o.used>=(P.minObsUsed?.[x.g]??0)),days=new Set(info.map(o=>o.day||String(o.at).slice(0,10))).size;
  const se2=(Math.PI/2)*rawS*rawS/Math.max(1,n),w=n<P.minLearning?0:gp.tau*gp.tau/(gp.tau*gp.tau+se2);
  let est=w*x.m+(1-w)*gp.mu0,capped=false,sd=Math.sqrt(sp*sp+(1-w)*gp.tau*gp.tau+w*se2);
  // Trần: mức thường không tự vượt nhóm cùng đơn vị (+kCap·τ) khi chưa xác minh — chặn baseline học luôn thất thoát nhỏ / định mức thiếu.
  // Bị chặn trần thì độ phân tán của chính món cũng đã lẫn hao hụt → dùng phân tán điển hình của nhóm.
  const cap=gp.dataItems>=params.minGroupItems?gp.mu0+P.kCap*gp.tau:Infinity;if(est>cap&&!(Number.isFinite(accepted[id])&&accepted[id]>=est)){est=cap;capped=true;sd=Math.sqrt(gp.sigma*gp.sigma+gp.tau*gp.tau);}
  const state=n<P.minLearning?'cold_start':info.length<P.minTrusted||days<P.minDays?'learning':'trusted';
  out[id]={itemId:id,unitGroup:x.g,n,informative:info.length,days,median:x.m,estimate:est,sd,processSd:sp,low:est-Z90*sd,high:est+Z90*sd,shrink:w,state,capped};
 }
 return {items:out,groups:groupPrior,params:params.version,excluded};
}
function predict(base,itemId,unit){const b=base.items[itemId];if(b)return b;const D=DEFAULT_PARAMS.groupPrior[unitGroup(unit)]||DEFAULT_PARAMS.groupPrior.other,gp=base.groups[unitGroup(unit)]||{mu0:D.mu,tau:D.tau,sigma:D.sigma};const sd=Math.sqrt(gp.sigma*gp.sigma+gp.tau*gp.tau);return {itemId,unitGroup:unitGroup(unit),n:0,estimate:gp.mu0,sd,low:gp.mu0-Z90*sd,high:gp.mu0+Z90*sd,shrink:0,state:'cold_start'};}

/* Điểm bất thường của một quan sát so với baseline. */
function score(o,base,params=DEFAULT_PARAMS){
 const b=predict(base,o.itemId,o.unit),g=unitGroup(o.unit),learned=o.nWeigh>0?base.groups?.[g]?.measQty:null,gp=base.groups?.[g];
 // Chưa học được sai số cân của nhóm (ít lượt cân) hoặc món còn cold_start → đòi bằng chứng mạnh hơn.
 // «Biết mình chưa biết»: chưa học được sai số cân của nhóm → coi sai số có thể lớn tới measUnsureFactor × danh định.
 const measUnknown=o.nWeigh>0&&!((gp?.measN||0)>=params.minMeasLearn),unsure=b.state==='cold_start'||measUnknown,k=params.kEscalate*(b.state==='cold_start'?params.coldStartFactor:1);
 const meas=Math.max(params.measSigma[g]*(measUnknown?params.measUnsureFactor:1),Number.isFinite(learned)?learned:0)*Math.sqrt(Math.max(1,o.nWeigh||1));
 const expected=b.estimate*o.used,sdLoss=Math.sqrt(Math.pow(b.sd*o.used,2)+meas*meas),excess=o.loss-expected,z=sdLoss>0?excess/sdLoss:0;
 return {expected,sdLoss,excess,z,threshold:k,abnormal:z>k&&excess>=params.minExcess[g],clean:Math.abs(z)<=params.kClean,state:b.state,unsure};
}

/* ---------- Cấp 4: giả thuyết KIỂM ĐƯỢC + phần dư ----------
 * evidence: {tareChecks:{vesselId:[{recorded,measured}]}, recipeAudits:{itemId:[{book,measured}]}, itemResiduals:{itemId:[{groupKey,rate}]}, openHistory:{itemId:[{id,at,fromOpen,frac,sdFrac,z}]} (mọi khoảng có cân, cả mẫu đã báo), labelsCount:{h:n}, brier:{h:x}} */
function hypotheses(o,base,evidence={},params=DEFAULT_PARAMS){
 const s=score(o,base,params),g=unitGroup(o.unit),ex=s.excess,sig=Math.max(1e-6,s.sdLoss),cap=Math.max(Math.abs(ex),o.measured||0,o.used||0,1)*2,ctx=o.ctx||{};
 const L={},why={};
 // Sai bì: tem cân bằng dụng cụ có kiểm bì → độ lệch bì b; bì ghi > thật làm lượng ròng thấp → thiếu ảo = −b × số lần cân.
 const checks=(o.vesselIds||[]).flatMap(v=>evidence.tareChecks?.[v]||[]);
 const n=Math.max(1,o.nWeigh||1);
 if(checks.length){const b=median(checks.map(c=>c.measured-c.recorded)),sb=Math.max(1,mad(checks.map(c=>c.measured-c.recorded))||params.measSigma[g]);L.tare=npdf(ex,-b*n,Math.sqrt(sig*sig+Math.pow(sb*n,2)));why.tare='kiểm bì '+checks.length+' lần, lệch bì '+(Math.round(b*10)/10);}
 else{const sb=params.tareSigma[g]||0;L.tare=sb?npdf(ex,0,Math.sqrt(sig*sig+Math.pow(sb*n,2)))*0.5+npdf(Math.abs(ex),sb*n,sig)*0.5:1e-12;why.tare='chưa kiểm bì dụng cụ này';}
 // Tỷ trọng (ml/l): sai lệch tỷ lệ f với lượng đo.
 if(g==='ml'){const sf=ctx.densityProven?params.densitySigma.proven:params.densitySigma.unproven;L.density=npdf(ex,0,Math.sqrt(sig*sig+Math.pow(sf*(o.measured||o.used||1),2)));why.density=ctx.densityProven?'tỷ trọng đã đo':'tỷ trọng chưa có mẫu đo';}else L.density=1e-12;
 // Định mức thiếu: phần dư cùng dấu, tỷ lệ với lượng bán, lặp ở ≥ 2 nhóm pha chế khác nhau.
 const res=(evidence.itemResiduals?.[o.itemId]||[]).filter(r=>Number.isFinite(r.rate));
 const groups=new Set(res.filter(r=>r.rate>0).map(r=>r.groupKey));
 const audits=evidence.recipeAudits?.[o.itemId]||[];
 if(audits.length){const beta=median(audits.map(a=>(a.measured-a.book)/Math.max(a.book,1e-9)));L.recipe=npdf(ex,beta*o.used,Math.sqrt(sig*sig+Math.pow(0.02*o.used,2)));why.recipe='cân phần định mức '+audits.length+' lần';}
 else if(groups.size>=2&&res.length>=3){const beta=median(res.map(r=>r.rate)),same=res.filter(r=>Math.sign(r.rate)===Math.sign(beta)).length/res.length;L.recipe=same>=0.8?npdf(ex,beta*o.used,Math.sqrt(sig*sig+Math.pow(0.5*Math.abs(beta)*o.used,2))):npdf(ex,0,sig)*0.2;why.recipe=groups.size+' nhóm pha chế cùng chiều lệch';}
 else{L.recipe=1e-6/cap;why.recipe='chưa đủ nhóm để tách định mức';}
 // Mở tem / tiêu hao không khai; lỗi đồng bộ — chỉ khi có dấu hiệu trong khoảng.
 // Nhập sai quy cách (chủ quán 23/10). Quán KHÔNG cân hàng nhập → không bao giờ kết luận từ một mã:
 // chỉ khi MÃ CÙNG LOẠI CÙNG PHIẾU NHẬN đã dùng xong và cũng còn dư gần cùng tỷ lệ. Mã duy nhất của phiếu → không thể là sai quy cách
 // (tính là hao hụt). Còn mã cùng phiếu chưa dùng xong → CHỜ (không kết luận). evidence.lots[itemId|receiveRefId] = {size, units:[{id,finished,frac}]}.
 const lot=o.receiveRefId?evidence.lots?.[o.itemId+'|'+o.receiveRefId]:null,fSpec=Number(o.cap)>0?ex/Number(o.cap):0;let specWait=false;
 if(!o.fromOpen||!(Number(o.cap)>0)){L.spec=1e-12;why.spec='khoảng không bắt đầu từ lúc mở tem';}
 else if(fSpec<params.specMinFrac){L.spec=1e-12;why.spec='thiếu dưới '+Math.round(params.specMinFrac*100)+'% dung tích — không xét sai quy cách';}
 else if(!lot||lot.size<=1){L.spec=1e-12;why.spec='mã duy nhất của phiếu nhận → không thể kết luận sai quy cách; tính là hao hụt';}
 else{const others=(lot.units||[]).filter(u=>u.id!==o.containerId),done=others.filter(u=>u.finished),m=done.find(u=>u.frac>=params.specMinFrac&&Math.abs(u.frac-fSpec)<=params.specTol);
  if(m){L.spec=npdf(ex,m.frac*o.cap,Math.sqrt(sig*sig+Math.pow(params.specTol*o.cap/2,2)));why.spec='mã cùng phiếu nhận cũng còn dư ~'+Math.round(m.frac*100)+'% khi báo hết → nghi nhập sai quy cách';}
  else if(done.length){L.spec=1e-12;why.spec='mã cùng phiếu nhận dùng xong bình thường → không phải sai quy cách';}
  else{L.spec=1e-12;specWait=true;why.spec='chờ mã cùng phiếu nhận dùng xong mới kết luận';}}
 // Cân lệch hệ số: thiếu ảo tỷ lệ với lượng đo (mọi đơn vị có cân); vật mẫu biết trước khối lượng xác minh.
 const refs=evidence.referenceChecks||[];
 if(o.nWeigh>0&&Number(o.measured)>0){if(refs.length){const gn=median(refs.map(c=>(c.reading-c.known)/c.known));L.scale=npdf(ex,-gn*o.measured,Math.sqrt(sig*sig+Math.pow(0.005*o.measured,2)));why.scale='cân vật mẫu '+refs.length+' lần';}
  else{L.scale=npdf(ex,0,Math.sqrt(sig*sig+Math.pow(params.scaleSigma*o.measured,2)));why.scale='chưa cân vật mẫu biết trước khối lượng';}}
 else{L.scale=1e-12;why.scale='không có lần cân';}
 L.unrecorded=ex>0?1/cap:1e-9;L.sync=ex>0?1/cap:1e-9;L.physical=ex>0?1/cap:1e-9;L.noise=npdf(ex,0,sig);
 // Dấu hiệu ngữ cảnh là BẰNG CHỨNG: P(dấu | giả thuyết). Sổ lệch gần như luôn có khi lỗi đồng bộ, hiếm khi do nguyên nhân khác.
 const F=params.flagLik,anom=!!(ctx.anomalies||ctx.rtStale),untr=!!(ctx.fifoDebt||ctx.untracked||ctx.otherOpen);
 for(const k of [...HYPOTHESES,'physical','noise']){L[k]*=(k==='sync'?(anom?F.anomalyGivenSync:1-F.anomalyGivenSync):(anom?F.anomalyGivenOther:1-F.anomalyGivenOther));L[k]*=(k==='unrecorded'?(untr?F.untrackedGivenUnrecorded:1-F.untrackedGivenUnrecorded):(untr?F.untrackedGivenOther:1-F.untrackedGivenOther));}
 why.unrecorded=untr?'có nợ FIFO / tiêu hao không gắn mã / mở nhiều mã':'không có dấu hiệu';why.sync=anom?'có Sổ lệch / RT sai trong khoảng':'không có dấu hiệu';
 const pri=params.priors,keys=[...HYPOTHESES,'physical','noise'];let Z=0;const post={};
 for(const k of keys){post[k]=(pri[k]||1e-6)*Math.max(L[k],1e-300);Z+=post[k];}
 for(const k of keys)post[k]=post[k]/Z;
 // Giả thuyết đã hiệu chuẩn đủ nhãn mới in %; thất thoát chưa khai (physical) KHÔNG BAO GIỜ in %.
 // Xác suất in ra = hậu nghiệm đã HIỆU CHỈNH theo nhãn của chính quán (evidence.calibration — fitCalibration), chỉ khi Brier NGOÀI MẪU đạt.
 const cal=params.calibration,isCal=h=>{const c=evidence.calibration?.[h];return c?c.n>=cal.minLabels&&c.brier!=null&&c.brier<=cal.maxBrier:(evidence.labelsCount?.[h]||0)>=cal.minLabels&&(evidence.brier?.[h]??1)<=cal.maxBrier;};
 const list=HYPOTHESES.map(h=>({h,p:post[h],calibrated:isCal(h),shown:evidence.calibration?.[h]?applyCalibration(evidence.calibration[h],post[h]):post[h],why:why[h]})).sort((a,b)=>b.p-a.p);
 const explained=Math.max(0,...HYPOTHESES.map(h=>post[h]>0.5?(h==='tare'&&checks.length?-median(checks.map(c=>c.measured-c.recorded))*n:ex*post[h]):0));
 const top=list[0],explainedBy=top&&top.p>=(params.minTestPosterior??0.05)?top.h:null;
 return {score:s,explainedBy,waiting:specWait?['spec']:[],ranking:list.map(x=>({hypothesis:x.h,probability:x.calibrated?Math.round(x.shown*1000)/1000:null,rankScore:x.p,calibrated:x.calibrated,why:x.why})),
  residual:{qty:Math.max(0,ex-explained),sd:sig,note:'Phần dư chưa giải thích bởi giả thuyết kiểm được — không quy nguyên nhân, không có xác suất.'},posterior:post,next:nextMeasurement(post,o,params)};
}
/* Chọn phép đo tiếp: tách được giả thuyết nào × giá trị đang rủi ro ÷ phút công. */
function nextMeasurement(post,o,params=DEFAULT_PARAMS){
 const H=p=>p.reduce((s,x)=>x>0?s-x*Math.log(x):s,0)/LN2,all=Object.values(post),h0=H(all),risk=Math.max(1,o.excessValue||Math.abs(o.loss||0));
 // Chỉ phép đo CHẨN ĐOÁN được (xác minh một giả thuyết kiểm được). M2 là biện pháp kiểm soát, không phải chẩn đoán.
 const opts=Object.entries(TESTS).filter(([h])=>HYPOTHESES.includes(h)&&(post[h]||0)>=(params.minTestPosterior??0.05)).map(([h,test])=>{const p=post[h]||0,rest=Object.entries(post).filter(([k])=>k!==h).map(([,v])=>v),s=rest.reduce((a,b)=>a+b,0);const after=(1-p)*H(rest.map(v=>v/(s||1)));const gain=Math.max(0,h0-after);return {test,resolves:h,gain,minutes:params.minutes[test],value:gain*Math.log1p(risk)/params.minutes[test]};}).sort((a,b)=>b.value-a.value);
 return opts[0]?{...opts[0],alternatives:opts.slice(1,3).map(x=>x.test)}:{test:null,resolves:null,reason:'Không giả thuyết kiểm được nào đủ khả năng — giữ biện pháp kiểm soát (M2/M3)'};
}

// Cộng dồn thiếu nhỏ (A8): mỗi quan sát cộng z − k; vượt h thì coi là bất thường dù từng lần dưới ngưỡng. Báo xong đặt lại 0.
function accumulate(prev,scoreResult,params=DEFAULT_PARAMS){const S=Math.max(0,(prev||0)+scoreResult.z-params.cusum.k),alarm=S>params.cusum.h&&!scoreResult.abnormal;return {S:alarm||scoreResult.abnormal?0:S,alarm};}

/* ---------- Cấp 5: tăng / hạ mức có tiêu chí ---------- */
function controlAdvice(control,recent,base,ctx={},params=DEFAULT_PARAMS){
 const level=Number(control?.level)||0,floor=Number(control?.manualFloor)||0,R=params.release;
 const scored=recent.filter(usable).map(o=>({o,s:score(o,base,params)}));
 if(scored.some(x=>x.s.abnormal)){const repeat=level>=2&&scored.filter(x=>x.s.abnormal).length>=1;return {action:repeat?'escalate':'hold_or_raise',to:Math.max(level,repeat?3:2),reason:repeat?'Tái diễn dù đã M2 → xác nhận độc lập M3':'Thiếu vượt mức thường → M2'};}
 const clean=scored.filter(x=>x.s.clean&&['random_m0','control','m3'].includes(x.o.sampling));
 const days=new Set(clean.map(x=>x.o.day||String(x.o.at).slice(0,10))).size,used=clean.reduce((a,x)=>a+x.o.used,0),cap=Math.max(1,ctx.typicalUnit||1);
 const ok=level>floor&&clean.length>=R.validPoints&&days>=R.activeDays&&used>=R.minUsedRatio*cap&&!(ctx.pending>0)&&ctx.ackComplete!==false&&(ctx.daysSinceLastRelease??99)>=R.daysBetween;
 return ok?{action:'release',to:Math.max(floor,level-1),reason:clean.length+' mốc sạch / '+days+' ngày'}:{action:'hold',to:level,reason:'Chưa đủ mốc sạch ('+clean.length+'/'+R.validPoints+', '+days+'/'+R.activeDays+' ngày)'};
}

/* ---------- Cấp 6: đánh giá, hiệu chuẩn có rào, drift, quay lui, kiểm toán mô hình ---------- */
// Đánh giá đi tiến theo thời gian: baseline chỉ học từ quan sát TRƯỚC mỗi quan sát (ngoài thời gian học).
function evaluate(obs,params=DEFAULT_PARAMS,opts={}){
 const seq=obs.filter(usable).slice().sort((a,b)=>String(a.at).localeCompare(String(b.at))),warm=opts.warm||0;
 let cov=0,covN=0,mae=0,flags=0,falseAlarm=0,missed=0,trueAbn=0,minutes=0;const brier={},labels={};
 const refit=Math.max(1,opts.refitEvery||10);let base=baseline([],params);
 for(let i=0;i<seq.length;i++){
  if(i%refit===0)base=baseline(seq.slice(0,i),params);
  const o=seq[i],s=score(o,base,params);if(i<warm)continue;
  const b=predict(base,o.itemId,o.unit),t=o.truth,normalTruth=!t||(t.abnormalQty||0)<params.minExcess[unitGroup(o.unit)];
  // Phủ của khoảng dự báo 90% — theo LƯỢNG của từng quan sát (gồm sai số cân), chỉ trên quan sát «bình thường» (nếu biết sự thật).
  if(b.state!=='cold_start'&&normalTruth){covN++;if(Math.abs(o.loss-s.expected)<=Z90*s.sdLoss)cov++;mae+=Math.abs(rate(o)-b.estimate);}
  // Báo sai = báo khi GẦN NHƯ không có gì bất thường (< ¼ ngưỡng); thất thoát thật dưới ngưỡng từng lần (bắt bằng cộng dồn) không phải báo sai.
  if(t){const me=params.minExcess[unitGroup(o.unit)],abn=(t.abnormalQty||0)>=me,nothing=(t.abnormalQty||0)<me/4;if(abn)trueAbn++;
   // Sót = bất thường thật mà KHÔNG bị báo và món KHÔNG đang được kiểm soát (M2+): ở M2 mọi phần thiếu đo được đều thành
   // hao hụt được phân bổ theo chính sách dù dưới ngưỡng báo động.
   const controlled=o.controlled===true||o.sampling==='control'||o.sampling==='m3';
   if(s.abnormal){flags++;minutes+=params.minutes.handover_weigh_m2*3;if(nothing)falseAlarm++;}else if(abn&&!controlled)missed++;
   if(s.abnormal&&t.cause){const hy=hypotheses(o,base,opts.evidence?opts.evidence(o):{},params);for(const h of HYPOTHESES){const y=t.cause===h?1:0;brier[h]=(brier[h]||0)+Math.pow(hy.posterior[h]-y,2);labels[h]=(labels[h]||0)+1;}}}
 }
 for(const h of Object.keys(brier))brier[h]=brier[h]/labels[h];
 return {n:seq.length,coverage90:covN?cov/covN:null,mae:covN?mae/covN:null,flags,falseAlarm,falseAlarmRate:flags?falseAlarm/flags:0,missed,trueAbnormal:trueAbn,missRate:trueAbn?missed/trueAbn:0,minutes,brier,labels};
}
function objective(m){return (m.missRate*10)+(m.falseAlarmRate*3)+(m.coverage90==null?1:Math.abs(m.coverage90-0.9)*4)+m.minutes/Math.max(1,m.n)/20+(m.failures||0)*2;}
// Hiệu chuẩn: tìm quanh tham số hiện hành, đánh giá trên phần THỜI GIAN SAU (chưa học), chỉ nhận khi tốt hơn và
// không tăng bỏ sót. mode 'sim' (khởi tạo từ mô phỏng) được bước lớn trong biên; 'live' tối đa ±liveStep mỗi lần (7 ngày hoạt động).
function calibrate(current,obs,opts={}){
 const mode=opts.mode||'live',P=clone(current),seq=obs.filter(usable).slice().sort((a,b)=>String(a.at).localeCompare(String(b.at)));
 const cut=Math.floor(seq.length*(opts.trainShare||0.6)),valid=seq.slice(cut);
 // opts.evaluator: đánh giá VÒNG KÍN (mô phỏng chạy lại với tham số ứng viên) thay cho chấm lại offline.
 const evalOn=opts.evaluator||(p=>evaluate(seq,p,{warm:cut,evidence:opts.evidence}));
 if(!opts.evaluator&&valid.length<(opts.minValidation||30))return {promoted:false,reason:'Chưa đủ quan sát kiểm (cần '+(opts.minValidation||30)+', có '+valid.length+')',params:current};
 const before=evalOn(P);let best=P,bestM=before,bestObj=objective(before);
 const keys=Object.keys(P.bounds),steps=mode==='sim'?[-0.3,-0.15,0.15,0.3]:[-P.liveStep,P.liveStep];
 for(let round=0;round<(mode==='sim'?3:1);round++)for(const k of keys){
  for(const st of steps){
   const cand=clone(best),[lo,hi]=P.bounds[k],v=get(best,k);let nv=Math.min(hi,Math.max(lo,v*(1+st)));if(k.startsWith('release.'))nv=Math.round(nv);if(nv===v)continue;setK(cand,k,nv);
   const m=evalOn(cand),obj=objective(m);
   if(m.missRate<=bestM.missRate+(opts.missTolerance||1e-9)&&(m.failures||0)<=(bestM.failures||0)&&obj<bestObj-1e-6){best=cand;bestM=m;bestObj=obj;}
  }
 }
 const promoted=best!==P,dataHash=hash(stable(seq.map(o=>[o.id,o.loss,o.used])));
 const changes=keys.filter(k=>get(best,k)!==get(P,k)).map(k=>({param:k,from:get(P,k),to:get(best,k)}));
 if(promoted){best.version=(mode==='sim'?'sim-':'live-')+hash(stable([dataHash,keys.map(k=>get(best,k))]))+'-'+(opts.stamp||'');/* tên theo dữ liệu + tham số: hai bộ khác nhau không trùng tên */best.origin=mode==='sim'?'calibrated_simulation':'calibrated_live';best.parent=current.version;}
 return {promoted,mode,reason:promoted?'Tốt hơn trên phần thời gian chưa học, bỏ sót không tăng':'Không có bộ tham số tốt hơn trong biên',params:promoted?best:current,
  record:{version:promoted?best.version:current.version,parent:current.version,mode,dataHash,window:{from:seq[0]?.at||null,to:seq.at(-1)?.at||null,train:cut,validation:valid.length},metricsBefore:before,metricsAfter:bestM,changes,rollbackRef:current.version}};
}
// Quay lui: số đo thật sau khi nhận kém hơn lúc kiểm định quá biên → về bản cha.
function shouldRollback(record,live,opts={}){const tol=opts.tolerance||0.05;const a=record.metricsAfter;if(!a||!live)return {rollback:false};
 const worse=live.missRate>a.missRate+tol||(live.coverage90!=null&&a.coverage90!=null&&Math.abs(live.coverage90-0.9)>Math.abs(a.coverage90-0.9)+tol*2);
 return worse?{rollback:true,to:record.parent,reason:'Chất lượng thật kém hơn lúc kiểm định — quay về '+record.parent}:{rollback:false};}
// Drift: CUSUM một phía trên điểm z theo từng món (thiếu tăng dần / mùa / đổi nhà cung cấp).
function drift(obs,base,params=DEFAULT_PARAMS,opts={}){
 const k=opts.k??0.5,h=opts.h??5,by={},out=[];
 for(const o of obs.filter(usable).sort((a,b)=>String(a.at).localeCompare(String(b.at))))(by[o.itemId]=by[o.itemId]||[]).push(o);
 for(const [id,list] of Object.entries(by)){let S=0,at=null;for(const o of list){S=Math.max(0,S+score(o,base,params).z-k);if(S>h&&!at)at=o.at;}if(at)out.push({itemId:id,at,cusum:Math.round(S*100)/100});}
 return out;
}
// Baseline đang «học» luôn cả thất thoát? Ước lượng tăng dần qua các phiên bản trong khi vẫn có bất thường → đóng băng.
function baselineAbsorption(history,opts={}){
 const out=[];for(const [id,vals] of Object.entries(history)){if(vals.length<3)continue;const first=vals[0].estimate,last=vals.at(-1).estimate,ups=vals.slice(1).filter((v,i)=>v.estimate>vals[i].estimate+1e-6).length;
  if(last-first>(opts.minRise||0.01)&&ups>=vals.length-2&&vals.some(v=>v.abnormal>0))out.push({itemId:id,from:first,to:last,action:'freeze_baseline',reason:'Mức thường tăng liên tục kèm bất thường — không cho baseline hấp thụ hao hụt'});}
 return out;
}
// Món có mức thường vượt hẳn các món cùng nhóm (định mức thiếu ngay từ đầu, thất thoát từ trước khi học) — baseline riêng của
// món đó không được dùng để «bình thường hoá»: đề xuất cân phần định mức / M2.
function outlierItems(base,opts={}){
 const k=opts.k??3,out=[];for(const b of Object.values(base.items)){const g=base.groups[b.unitGroup];if(!g||b.n<3||g.items<3)continue;if(b.median>g.mu0+k*g.tau)out.push({itemId:b.itemId,median:b.median,groupMedian:g.mu0,tau:g.tau,next:TESTS.recipe,reason:'Mức hao hụt thường cao hơn hẳn nhóm cùng đơn vị'});}
 return out;
}
// Kiểm toán mô hình độc lập: mọi phiên bản có căn cứ, kiểm định, biên, đường quay lui.
function auditModels(records,params=DEFAULT_PARAMS){
 const issues=[];
 for(const r of records){
  if(!r.dataHash||!r.window||!r.metricsBefore||!r.metricsAfter)issues.push({code:'MODEL_NO_EVIDENCE',version:r.version});
  if(r.version!==r.parent&&!r.rollbackRef)issues.push({code:'MODEL_NO_ROLLBACK',version:r.version});
  if(r.metricsAfter&&r.metricsBefore&&r.metricsAfter.missRate>r.metricsBefore.missRate+1e-9&&r.version!==r.parent)issues.push({code:'MODEL_PROMOTED_WORSE_MISS',version:r.version});
  if(r.mode==='live')for(const c of r.changes||[])if(Math.abs(c.to-c.from)>Math.abs(c.from)*params.liveStep+1e-9&&!String(c.param).startsWith('release.'))issues.push({code:'MODEL_STEP_OUT_OF_BOUNDS',version:r.version,param:c.param});
  for(const c of r.changes||[]){const b=params.bounds[c.param];if(b&&(c.to<b[0]||c.to>b[1]))issues.push({code:'MODEL_OUT_OF_RANGE',version:r.version,param:c.param});}
 }
 return issues;
}
// Bộ tham số cũ (thiếu khoá mới) → bổ sung khoá thiếu bằng tiên nghiệm khai báo; không ghi đè giá trị đã hiệu chuẩn.
function withDefaults(p){const out=clone(DEFAULT_PARAMS);(function merge(dst,src){for(const [k,v] of Object.entries(src||{})){if(v&&typeof v==='object'&&!Array.isArray(v)&&dst[k]&&typeof dst[k]==='object'&&!Array.isArray(dst[k]))merge(dst[k],v);else dst[k]=v;}})(out,p);return out;}
/* Hiệu chỉnh xác suất theo nhãn (Platt, hồi quy logistic trên logit hậu nghiệm, kéo về đồng nhất bằng ridge).
 * pairs: [[p,y]] theo thứ tự thời gian. brier = Brier NGOÀI MẪU (mỗi nhãn chấm bằng ánh xạ học từ các nhãn TRƯỚC nó) — không tự chấm điểm mình. */
const sig=x=>1/(1+Math.exp(-x)),logit=p=>{const q=Math.min(1-1e-4,Math.max(1e-4,Number(p)||0));return Math.log(q/(1-q));};
function fitMap(pairs,ridge){let a=1,b=0;for(let it=0;it<30;it++){let ga=ridge*(a-1),gb=ridge*b,haa=ridge,hab=0,hbb=ridge;
 for(const [p,y] of pairs){const x=logit(p),q=sig(a*x+b),r=q-y,w=Math.max(1e-6,q*(1-q));ga+=r*x;gb+=r;haa+=w*x*x;hab+=w*x;hbb+=w;}
 const det=haa*hbb-hab*hab;if(!(det>0))break;const da=(hbb*ga-hab*gb)/det,db=(haa*gb-hab*ga)/det;a-=da;b-=db;if(Math.abs(da)+Math.abs(db)<1e-7)break;}
 return {a,b};}
function applyCalibration(map,p){return map&&Number.isFinite(map.a)?sig(map.a*logit(p)+map.b):p;}
function fitCalibration(pairs,params=DEFAULT_PARAMS){
 const C={...DEFAULT_PARAMS.calibration,...(params.calibration||{})},P=(pairs||[]).filter(x=>Array.isArray(x)&&Number.isFinite(Number(x[0]))&&(x[1]===0||x[1]===1)).slice(-C.keep);
 let s=0,n=0,raw=0;for(let i=0;i<P.length;i++){raw+=Math.pow(P[i][0]-P[i][1],2);if(i>=C.minFit){const m=fitMap(P.slice(0,i),C.ridge);s+=Math.pow(applyCalibration(m,P[i][0])-P[i][1],2);n++;}}
 const m=P.length>=C.minFit?fitMap(P,C.ridge):null;
 return {n:P.length,a:m?m.a:1,b:m?m.b:0,brier:n?s/n:null,brierRaw:P.length?raw/P.length:null,evaluated:n,calibrated:P.length>=C.minLabels&&n>0&&s/n<=C.maxBrier};}
const api={VERSION,withDefaults,fitCalibration,applyCalibration,HYPOTHESES,TESTS,DEFAULT_PARAMS,unitGroup,median,mad,rate,baseline,predict,score,hypotheses,nextMeasurement,accumulate,controlAdvice,evaluate,objective,calibrate,shouldRollback,drift,baselineAbsorption,outlierItems,auditModels,hash,stable};

return api;
})(host);

// unit_engine2_params_v1.js
const params=(function(root){'use strict';const P={
 "version": "sim-ce296084-v1",
 "origin": "calibrated_simulation",
 "kEscalate": 2.5,
 "kClean": 1.9061249999999996,
 "coldStartFactor": 1.1199999999999999,
 "minMeasLearn": 10,
 "measUnsureFactor": 2.875,
 "measUpper": 1,
 "minExcess": {
  "g": 15,
  "ml": 15,
  "cai": 2,
  "other": 5
 },
 "measSigma": {
  "g": 3,
  "ml": 4,
  "cai": 0.5,
  "other": 2
 },
 "cusum": {
  "k": 0.5,
  "h": 4
 },
 "flagLik": {
  "anomalyGivenSync": 0.9,
  "anomalyGivenOther": 0.05,
  "untrackedGivenUnrecorded": 0.9,
  "untrackedGivenOther": 0.05
 },
 "groupPrior": {
  "g": {
   "mu": 0.015,
   "tau": 0.01,
   "sigma": 0.02
  },
  "ml": {
   "mu": 0.012,
   "tau": 0.01,
   "sigma": 0.02
  },
  "cai": {
   "mu": 0.01,
   "tau": 0.02,
   "sigma": 0.05
  },
  "other": {
   "mu": 0.015,
   "tau": 0.02,
   "sigma": 0.04
  }
 },
 "minGroupItems": 3,
 "baseline": {
  "minTrusted": 20,
  "minDays": 14,
  "minLearning": 3,
  "tauFloor": 0.004,
  "sigmaFloor": 0.006,
  "minObsUsed": {
   "g": 50,
   "ml": 50,
   "cai": 5,
   "other": 10
  },
  "kCap": 2.9899999999999998
 },
 "release": {
  "validPoints": 5,
  "activeDays": 3,
  "minUsedRatio": 2,
  "daysBetween": 7
 },
 "priors": {
  "tare": 0.08,
  "density": 0.04,
  "recipe": 0.08,
  "unrecorded": 0.06,
  "sync": 0.04,
  "spec": 0.04,
  "scale": 0.03,
  "physical": 0.12,
  "noise": 0.51
 },
 "tareSigma": {
  "g": 12,
  "ml": 12,
  "cai": 0,
  "other": 5
 },
 "densitySigma": {
  "unproven": 0.05,
  "proven": 0.01
 },
 "specMinFrac": 0.15,
 "specTol": 0.1,
 "scaleSigma": 0.03,
 "minutes": {
  "tare_check": 2,
  "density_proof": 4,
  "recipe_portion_weigh": 5,
  "scan_open_units": 2,
  "resync_recount": 3,
  "spec_confirm": 2,
  "reference_weigh": 1,
  "handover_weigh_m2": 3,
  "m3_blind": 4
 },
 "calibration": {
  "minLabels": 30,
  "maxBrier": 0.2,
  "minFit": 10,
  "ridge": 1,
  "keep": 300
 },
 "bounds": {
  "baseline.kCap": [
   2,
   5
  ],
  "kEscalate": [
   1.8,
   4
  ],
  "kClean": [
   0.8,
   2.5
  ],
  "coldStartFactor": [
   1,
   2.5
  ],
  "measUnsureFactor": [
   1,
   4
  ],
  "cusum.h": [
   2.5,
   8
  ],
  "release.validPoints": [
   3,
   12
  ],
  "release.activeDays": [
   2,
   10
  ]
 },
 "liveStep": 0.05,
 "parent": "prior-1",
 "record": {
  "version": "sim-ce296084-v1",
  "parent": "prior-1",
  "mode": "sim",
  "dataHash": "f7f6f7f3",
  "window": {
   "from": "2026-01-05T20:00:00.000Z",
   "to": "2026-03-05T20:00:00.000Z",
   "train": 20904,
   "validation": 13937
  },
  "metricsBefore": {
   "n": 34841,
   "flags": 1096,
   "falseAlarm": 32,
   "falseAlarmRate": 0.029197080291970802,
   "missed": 10,
   "trueAbnormal": 1447,
   "missRate": 0.006910850034554251,
   "minutes": 69044,
   "failures": 0,
   "coverage90": 0.9363745886360891,
   "runs": 150
  },
  "metricsAfter": {
   "n": 34767,
   "flags": 1119,
   "falseAlarm": 31,
   "falseAlarmRate": 0.02770330652368186,
   "missed": 6,
   "trueAbnormal": 1420,
   "missRate": 0.004225352112676056,
   "minutes": 68681,
   "failures": 0,
   "coverage90": 0.9367758753052858,
   "runs": 150
  },
  "changes": [
   {
    "param": "baseline.kCap",
    "from": 3,
    "to": 2.9899999999999998
   },
   {
    "param": "kClean",
    "from": 1.5,
    "to": 1.9061249999999996
   },
   {
    "param": "coldStartFactor",
    "from": 1.6,
    "to": 1.1199999999999999
   },
   {
    "param": "measUnsureFactor",
    "from": 2.5,
    "to": 2.875
   }
  ],
  "rollbackRef": "prior-1",
  "origin": "calibrated_simulation",
  "scenarios": [
   "yen_tinh",
   "that_thoat_keo_dai",
   "that_thoat_mot_nguoi",
   "sai_bi",
   "sai_ty_trong",
   "dinh_muc_thieu_giua_ky",
   "dinh_muc_thieu_tu_dau",
   "tieu_hao_khong_khai",
   "loi_dong_bo",
   "drift_mua",
   "me_do_mot_lan",
   "doi_nha_cung_cap",
   "mon_it_ban",
   "nhieu_loi_cung_luc",
   "can_nhieu",
   "thieu_nho_lap_lai",
   "du_hang",
   "quy_cach_khac_khai_bao",
   "quy_cach_mot_ma",
   "can_lech_he_so",
   "nhan_vien_moi_qua_tay",
   "cuoi_tuan_dong",
   "ban_dot_bien",
   "that_thoat_sau_ha_muc",
   "mo_nhieu_ma"
  ],
  "trainSeeds": [
   1,
   2,
   3,
   4,
   5,
   6
  ],
  "holdoutSeeds": [
   101,
   102,
   103,
   104,
   105,
   106,
   107,
   108,
   109,
   110
  ],
  "holdoutMetrics": {
   "n": 57773,
   "flags": 1846,
   "falseAlarm": 18,
   "falseAlarmRate": 0.009750812567713976,
   "missed": 18,
   "trueAbnormal": 2488,
   "missRate": 0.007234726688102894,
   "minutes": 113929,
   "failures": 0,
   "coverage90": 0.9370010891460162,
   "runs": 250
  },
  "holdoutFailures": []
 }
};

return P;
})(host);

// unit_engine2_audit_v1.js
const audit=(function(root){
'use strict';
const VERSION=1,EPS=0.005;
// [severity, message]. violation = bất biến vỡ; warning = thiếu căn cứ / chưa có hiệu lực.
const CODES={
 STORE_MISMATCH:['violation','Bản ghi Engine 2 hoặc nguồn thuộc quán khác'],
 SOURCE_MISSING:['violation','Hồ sơ còn hiệu lực nhưng không còn dòng hao hụt gốc'],
 SOURCE_VOIDED_CASE_ACTIVE:['violation','Nguồn đã huỷ/không còn là hao hụt nhưng hồ sơ vẫn phân bổ'],
 QUANTITY_SOURCE_MISMATCH:['violation','Lượng hồ sơ khác lượng dòng hao hụt gốc'],
 ALLOCATION_QTY_MISMATCH:['violation','Tổng lượng phân bổ + chưa phân bổ khác lượng hồ sơ'],
 ALLOCATION_MONEY_MISMATCH:['violation','Tổng tiền phân bổ + chưa phân bổ khác số tiền hồ sơ'],
 MONEY_WITHOUT_VALUATION:['violation','Có số tiền nhưng không có căn cứ giá (hoặc ngược lại)'],
 VALUATION_SOURCE_MISMATCH:['violation','Số tiền khác căn cứ giá được ghi'],
 DUPLICATE_PERSON:['violation','Một người xuất hiện hai lần trong phân bổ'],
 MANUAL_OVERRIDDEN:['violation','Quyết định tay trên nguồn bị phân bổ lại'],
 SPEC_WITHOUT_LOT_EVIDENCE:['violation','Kết luận «nghi sai quy cách» khi không có mã cùng loại cùng phiếu nhận đã dùng xong cũng còn dư gần cùng tỷ lệ'],
 SPEC_WAIT_WITHOUT_SIBLING:['violation','Hồ sơ «chờ mã cùng phiếu» khi phiếu nhận không còn mã cùng loại chưa dùng xong — phải kết luận'],
 SPEC_ALLOCATED:['violation','Hồ sơ chờ / nghi sai quy cách lại phân bổ trách nhiệm cho người'],
 PREP_REVIEW_WRONG_BAND:['violation','Tự duyệt lệch NL khi nấu mẻ sai mức (≤ max(15 g/ml, 5%) / 25% / 50%) so với số lệch và định lượng ghi trong hồ sơ'],
 PREP_REVIEW_SOURCE_MISMATCH:['violation','Hồ sơ tự duyệt lệch NL khác dòng sổ gốc (số lệch / người chịu trách nhiệm) hoặc dòng sổ không mang dấu tự duyệt'],
 PREP_REVIEW_BEFORE_START:['violation','Tự duyệt dòng phát sinh trước ngày áp dụng (tồn quá khứ phải giữ nguyên)'],
 PREP_REVIEW_FYI_MISSING:['violation','Lệch > 25% đã tự duyệt nhưng không có thông báo để biết cho quản lý'],
 SUB_CONFIRMED_OUT_OF_TOL:['violation','Hệ thống tự xác nhận dùng thay (BTP âm) khi loại thay thế thiếu lệch lượng cần bù quá ±10% / 30'],
 ALERT_AUTO_CLOSED_LARGE:['violation','Hệ thống tự ĐÓNG thông báo lệch đếm mà lệch > 25% lượng dùng (phải giữ làm thông báo để biết)'],
 ALERT_REVIEW_BEFORE_FINAL:['violation','Tự xử lý thông báo lệch đếm khi vụ lệch còn chờ cân lại / tranh chấp'],
 MIXUP_CROSS_GROUP:['violation','Sự cố pha nhầm ghép hai món KHÁC nhóm dễ nhầm (hoặc món không thuộc nhóm nào)'],
 MIXUP_NAMED_PERSON:['violation','Sự cố pha nhầm chỉ đích danh bill / người — từ số kho không xác định được'],
 MIXUP_CONCLUDED_WITHOUT_REWEIGH:['violation','Kết luận «nghi pha sai món» / «nhập nhầm ô» mà không có kết quả cân lại'],
 MIXUP_STILL_ALLOCATED:['violation','Phần lệch đã ghép pha nhầm vẫn bị chia hao hụt cá nhân trong vụ lệch'],
 INTERVAL_INVALID:['violation','Khoảng trách nhiệm sai (ngoài thời gian mở/kết thúc tem)'],
 CHECKPOINT_MISSING:['violation','Khoảng bắt đầu từ mốc cân không còn bản ghi'],
 CHECKPOINT_WRONG_OBJECT:['violation','Mốc cân không thuộc đúng tem/nguyên liệu'],
 CHECKPOINT_INVALID:['violation','Mốc cân không hợp lệ'],
 INTERVAL_CHECKPOINT_MISMATCH:['violation','Đầu khoảng không trùng thời điểm mốc cân'],
 INTERVAL_IGNORED_CHECKPOINT:['violation','Có mốc cân hợp lệ nằm trong khoảng nhưng không được dùng'],
 INTERVAL_OVERLAP:['violation','Hai hồ sơ cùng tem có khoảng trách nhiệm chồng nhau'],
 ELIGIBLE_MISSING:['violation','Pha chế có ca trong khoảng nhưng không được phân bổ'],
 INELIGIBLE_ALLOCATED:['violation','Người không có ca pha chế trong khoảng bị phân bổ'],
 DECISION_LOG_MISSING:['violation','Không có bản ghi quyết định tương ứng hồ sơ'],
 DECISION_LOG_MISMATCH:['violation','Hồ sơ khác bản ghi quyết định cùng mã (bị ghi đè)'],
 DUPLICATE_LOSS_CASE:['violation','Một dòng hao hụt có nhiều hồ sơ còn hiệu lực'],
 SHADOW_EFFECT:['violation','Hồ sơ đối chiếu thử đã bật kiểm soát/giao việc'],
 WASTE_EXCEEDS_UNIT:['violation','Tổng hao hụt của một tem vượt dung tích tem (WASTE đúp)'],
 FINISH_WASTE_OPEN_UNIT:['violation','Có hao hụt báo hết nhưng tem chưa kết thúc'],
 CHECKPOINT_NO_DENSITY:['violation','Mốc cân ml/l không có tỷ trọng'],
 CHECKPOINT_BAD_TARE:['violation','Mốc cân có bì âm hoặc số tổng nhỏ hơn bì'],
 CHECKPOINT_NET_MISMATCH:['violation','Lượng ròng của mốc khác số tính lại từ số tổng − bì'],
 MEASUREMENT_LEDGER_MISSING:['violation','Lượt cân thiếu hàng nhưng không có dòng hao hụt'],
 MEASUREMENT_LEDGER_MISMATCH:['violation','Dòng hao hụt của lượt cân khác chênh lệch đo'],
 TASK_BAD_STATUS:['violation','Việc có trạng thái không có trong đặc tả'],
 CASE_BAD_STATUS:['violation','Hồ sơ có trạng thái không có trong đặc tả'],
 TASK_DONE_WITHOUT_RESULT:['violation','Việc báo xong nhưng không có kết quả cân hợp lệ'],
 TASK_STATE_INCONSISTENT:['violation','Việc kết thúc nhưng vẫn đánh dấu còn chờ'],
 LOCK_STALE:['violation','Khoá cân treo: lượt cân đã kết thúc hoặc không tồn tại'],
 CONTROL_BELOW_FLOOR:['violation','Mức kiểm soát thấp hơn mức sàn quản lý đặt'],
 CONTROL_BAD_LEVEL:['violation','Mức kiểm soát ngoài 0–3'],
 // [F1 12/11] Sổ lệch giải thích hao hụt (bán khi chưa có tem mở / lỗi kết nối lúc trừ tem) — viết lại độc lập với store.
 ANOMALY_EXPLAINED_BUT_ALLOCATED:['violation','Phần hao hụt đã có Sổ lệch giải thích vẫn bị phân bổ cho pha chế'],
 ANOMALY_EXPLAIN_UNSUPPORTED:['violation','Hồ sơ trừ phần «Sổ lệch giải thích» nhưng không có dòng Sổ lệch tương ứng (cùng món, bán ngoài tem, đủ lượng)'],
 ANOMALY_EXPLAINED_CONTROL:['violation','Hồ sơ được Sổ lệch giải thích hết nhưng vẫn làm căn cứ nâng mức kiểm soát'],
 ANOMALY_NOT_DEDUCTED:['warning','Hồ sơ phân bổ đủ trong khi có Sổ lệch đang mở cùng món trong khoảng (hồ sơ chốt trước luật F1, hoặc Sổ lệch vừa mở lại)'],
 CONTROL_NOT_PUBLISHED:['violation','Món đang kiểm soát nhưng POS không nhận được (thiếu trong danh sách)'],
 CLEAN_SAMPLE_INVALID:['violation','Ngoại lệ / không có mã mở được tính là mẫu sạch để hạ mức'],
 CONTROL_NOT_ACKED:['warning','Chưa máy POS nào xác nhận kiểm soát — biện pháp chưa có hiệu lực'],
 DEVICE_STALE:['warning','Có máy POS chưa nhận thiết lập mới nhất'],
 CASE_NOT_CREATED:['warning','Báo hết trong phạm vi chưa có hồ sơ và không có việc chờ xử lý'],
 SOURCE_CHANGED_AFTER_DECISION:['warning','Nguồn sửa sau quyết định, chưa có việc tính lại'],
 UNIT_CHANGED_SINCE:['warning','Đơn vị nguyên liệu đổi sau mốc cân'],
 OPEN_SHIFT_IN_INTERVAL:['warning','Ca chưa check-out giao khoảng — không xác định chắc nhóm pha chế']
};
const CASE_STATUS=['new','checking','ready','decided','review','closed','voided','superseded'];
const TASK_STATUS=['queued','claimed','in_progress','waiting_dependency','retry_wait','exception_recorded','done','superseded','cancelled'];
const ms=v=>v&&typeof v.toMillis==='function'?v.toMillis():typeof v==='number'?v:Date.parse(v||'');
const num=v=>v!==null&&v!==undefined&&String(v).trim()!==''&&Number.isFinite(Number(v));
const near=(a,b,eps=EPS)=>Math.abs(Number(a)-Number(b))<=eps;
const sum=(rows,f)=>(rows||[]).reduce((s,r)=>s+(Number(f(r))||0),0);
const stable=v=>v===undefined?'null':v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(stable).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';
function storeId(id){if(!/^gg\d{2}$/.test(id))throw Error('Kiểm toán: điểm bán không hợp lệ');return id;}
// Bảng DÙNG CHUNG mọi quán (loại G trong data_access) — không thêm hậu tố quán. Test đối chiếu với GieoData.REG.
const SHARED=['price_history','prep_vessels','employees','recipes','recipe_history','prep_recipe_history','special_days'];
const collName=(kind,store)=>kind+'_gieogieo'+(store==='gg01'||SHARED.includes(kind)?'':'__'+store);
const lastSeg=p=>String(p||'').split('/').pop();
const active=c=>!['voided','superseded'].includes(c.status);

/* Pure check over a collected snapshot. Never throws on bad data: every anomaly is an issue. */
function check(snap){
 const store=storeId(snap.store),issues=[],add=(code,ref,detail)=>issues.push({code,severity:CODES[code][0],message:CODES[code][1],ref,detail:detail||null});
 const S=snap.sources||{},C=snap.containers||{},RC=snap.receipts||null,CP=snap.checkpoints||{},D=snap.decisions||{},M=snap.measurements||{},P=snap.prices||{},I=snap.items||{},R=snap.requests||{};
 const txPrefix=collName('stock_transactions',store)+'/',cases=snap.cases||[],cfg=snap.config||{};
 const isActiveCfg=cfg.enabled===true&&cfg.mode==='active';
 const sourceActive=s=>s&&s.type==='WASTE'&&s.voided!==true&&Number(s.qty)<0;
 const unitOf=s=>s&&(s.containerId||s.referenceId);
 // --- cases ---
 const bySource=new Map(),byUnit=new Map();
 for(const c of cases){
  const ref='cases/'+c.id;
  if(c.storeId!==store||(c.sourcePath&&!String(c.sourcePath).startsWith(txPrefix)))add('STORE_MISMATCH',ref,{storeId:c.storeId,sourcePath:c.sourcePath});
  if(c.status!==undefined&&!CASE_STATUS.includes(c.status))add('CASE_BAD_STATUS',ref,{status:c.status});
  if(!active(c))continue;
  if(!bySource.has(c.sourceId))bySource.set(c.sourceId,[]);bySource.get(c.sourceId).push(c);
  const s=S[c.sourceId];
  if(!s){if(c.status!=='voided'&&Number(c.quantity)>0)add('SOURCE_MISSING',ref,{sourceId:c.sourceId});}
  else if(!sourceActive(s)){if(Number(c.quantity)>0||(c.allocations||[]).length)add('SOURCE_VOIDED_CASE_ACTIVE',ref,{sourceId:c.sourceId});continue;}
  else if(!near(c.quantity,-Number(s.qty)))add('QUANTITY_SOURCE_MISMATCH',ref,{case:c.quantity,source:-Number(s.qty)});
  const alloc=c.allocations||[];
  if(!near(sum(alloc,a=>a.qty)+(Number(c.pending?.qty)||0),c.quantity))add('ALLOCATION_QTY_MISMATCH',ref,{allocated:sum(alloc,a=>a.qty),pending:c.pending?.qty||0,quantity:c.quantity});
  const hasAmount=c.amount!==null&&c.amount!==undefined;
  if(hasAmount&&!near(sum(alloc,a=>a.value)+(Number(c.pending?.value)||0),c.amount))add('ALLOCATION_MONEY_MISMATCH',ref,{allocated:sum(alloc,a=>a.value),amount:c.amount});
  if(hasAmount!==(c.valuation?.status==='known')||(!hasAmount&&alloc.some(a=>a.value!==null&&a.value!==undefined)))add('MONEY_WITHOUT_VALUATION',ref,{amount:c.amount,valuation:c.valuation?.status||null});
  if(hasAmount&&s){
   const v=c.valuation||{};
   if(v.method==='source_totalCost'&&num(s.totalCost)&&!near(c.amount,Math.abs(Number(s.totalCost)),0.01))add('VALUATION_SOURCE_MISMATCH',ref,{amount:c.amount,totalCost:s.totalCost});
   if(v.method==='price_history'){const p=P[v.priceId];if(!p||!near(c.amount,Math.round(-Number(s.qty)*Number(p.price)*100)/100,0.01))add('VALUATION_SOURCE_MISMATCH',ref,{amount:c.amount,priceId:v.priceId,price:p?p.price:null});}
  }
  if(new Set(alloc.map(a=>a.employeeId)).size!==alloc.length)add('DUPLICATE_PERSON',ref);
  if(c.decisionMode==='manual'&&(alloc.length||!near(Number(c.pending?.qty)||0,c.quantity)))add('MANUAL_OVERRIDDEN',ref);
  // Luật sai quy cách (chủ quán 23/10) — viết lại ĐỘC LẬP với lõi: chỉ kết luận theo mã cùng loại cùng phiếu nhận.
  if(['spec_mismatch','waiting_sibling'].includes(c.basis)){
   if(alloc.length)add('SPEC_ALLOCATED',ref);
   const me=C[c.containerId],lot=me&&me.receiveRefId?Object.values(C).filter(x=>x.id!==me.id&&x.itemId===me.itemId&&x.receiveRefId===me.receiveRefId&&!['voided','cancelled'].includes(x.status)):[];
   const f=me&&Number(me.baseQty)>0?((Number(c.quantity)||0)+cases.filter(k=>k.containerId===me.id&&k.originKind==='measurement'&&k.status!=='voided').reduce((a,k)=>a+(Number(k.quantity)||0),0))/Number(me.baseQty):0,msr=id=>cases.filter(k=>k.containerId===id&&k.originKind==='measurement'&&k.status!=='voided').reduce((a,k)=>a+(Number(k.quantity)||0),0),fr=x=>Number(x.baseQty)>0?((Number(x.wasteBase)||0)+msr(x.id))/Number(x.baseQty):0;
   if(RC&&me?.receiveRefId&&!RC[me.receiveRefId])add('SPEC_WITHOUT_LOT_EVIDENCE',ref,{containerId:c.containerId,receiveRefId:me.receiveRefId,reason:'không có phiếu nhận thật'});
   else if(c.basis==='spec_mismatch'&&!lot.some(x=>x.status==='finished'&&fr(x)>=0.15&&Math.abs(fr(x)-f)<=0.1))add('SPEC_WITHOUT_LOT_EVIDENCE',ref,{containerId:c.containerId,receiveRefId:me?.receiveRefId||null});
   if(c.basis==='waiting_sibling'&&!lot.some(x=>x.status!=='finished'))add('SPEC_WAIT_WITHOUT_SIBLING',ref,{containerId:c.containerId});
  }
  // interval vs raw container
  const u=C[c.containerId],iv=c.interval||{},from=ms(iv.from),to=ms(iv.to);
  if(!u||!Number.isFinite(from)||!Number.isFinite(to)||from>=to||from<ms(u.openedAt)-1||(c.originKind==='finish'&&u.finishedAt&&!near(to,ms(u.finishedAt),1)))add('INTERVAL_INVALID',ref,{from:iv.from,to:iv.to,openedAt:u?.openedAt,finishedAt:u?.finishedAt});
  else{
   if(c.containerId&&!byUnit.has(c.containerId))byUnit.set(c.containerId,[]);if(c.containerId)byUnit.get(c.containerId).push(c);
   if(iv.checkpointId&&!String(iv.checkpointId).startsWith('legacy_')){
    const cp=CP[iv.checkpointId];
    if(!cp)add('CHECKPOINT_MISSING',ref,{checkpointId:iv.checkpointId});
    else{if(cp.containerId!==c.containerId)add('CHECKPOINT_WRONG_OBJECT',ref,{checkpointId:cp.id});if(cp.status!=='valid')add('CHECKPOINT_INVALID',ref,{checkpointId:cp.id});if(!near(ms(cp.countedAt),from,1))add('INTERVAL_CHECKPOINT_MISMATCH',ref,{checkpoint:cp.countedAt,from:iv.from});}
   }
   const inside=Object.values(CP).filter(p=>p.containerId===c.containerId&&p.status==='valid'&&ms(p.countedAt)>from+1&&ms(p.countedAt)<to-1);
   if(inside.length)add('INTERVAL_IGNORED_CHECKPOINT',ref,{checkpointIds:inside.map(p=>p.id)});
   // eligibility re-derived from raw shifts (closed shifts must be in; open shifts may be either)
   if(c.basis==='policy_equal_share'&&!snap.truncated?.includes('shifts')){
    const must=new Set(),may=new Set();
    for(const sh of snap.shifts||[]){
     // Chủ quán 22/10: ca không ghi chức năng (thiếu / rỗng) = pha chế; có ghi thì phải có 'barista'. Viết lại độc lập với lõi.
     const roles=Array.isArray(sh.roles)?sh.roles:[];if(!sh.employeeId||(roles.length&&!roles.includes('barista')))continue;
     const a=ms(sh.checkedInAt),b=sh.checkedOutAt?ms(sh.checkedOutAt):NaN;
     if(!Number.isFinite(a)||a>=to)continue;
     if(Number.isFinite(b)){if(b>from)must.add(sh.employeeId);}else may.add(sh.employeeId);
    }
    const got=new Set(alloc.map(a=>a.employeeId)),missing=[...must].filter(x=>!got.has(x)),extra=[...got].filter(x=>!must.has(x)&&!may.has(x));
    if(missing.length)add('ELIGIBLE_MISSING',ref,{missing});if(extra.length)add('INELIGIBLE_ALLOCATED',ref,{extra});
    if([...may].some(x=>!must.has(x)))add('OPEN_SHIFT_IN_INTERVAL',ref,{employees:[...may].filter(x=>!must.has(x))});
   }
  }
  const d=D[c.decisionId];
  if(!d)add('DECISION_LOG_MISSING',ref,{decisionId:c.decisionId});
  else if(!near(d.quantity,c.quantity)||stable((d.allocations||[]).map(a=>[a.employeeId,a.qty,a.value]))!==stable(alloc.map(a=>[a.employeeId,a.qty,a.value])))add('DECISION_LOG_MISMATCH',ref,{decisionId:c.decisionId});
  if(c.mode==='shadow'&&(snap.controls||[]).some(k=>(k.reasonCaseIds||[]).includes(c.id)))add('SHADOW_EFFECT',ref);
  if(s&&s.updatedAt&&ms(s.updatedAt)>ms(c.updatedAt)&&!Object.values(R).some(r=>r.dirty&&r.sourceId===(c.originId||c.sourceId)))add('SOURCE_CHANGED_AFTER_DECISION',ref,{sourceUpdatedAt:s.updatedAt,caseUpdatedAt:c.updatedAt});
 }
 // --- [F1 12/11] Sổ lệch giải thích hao hụt ---
 const AN=snap.anomalies||{},ANK=['no_open_tem','rt_error'],anLeft=a=>Math.abs(Number(a.qty)||0)-(Number(a.absorbedQty)||0);
 const claimed=new Set(cases.filter(c=>active(c)&&c.status!=='voided').flatMap(c=>c.explainedByAnomaly?.anomalyIds||[]));
 for(const c of cases){
  if(!active(c)||c.status==='voided'||c.basis==='manual_source')continue;
  const ref='cases/'+c.id,ex=c.explainedByAnomaly,alloc=sum(c.allocations||[],a=>a.qty);
  if(ex){
   const rows=(ex.anomalyIds||[]).map(id=>AN[id]),cover=rows.reduce((a,x)=>a+(x?Math.abs(Number(x.qty))||0:0),0);
   if(!rows.length||rows.some(a=>!a||a.itemId!==c.itemId||!ANK.includes(a.kind)||!(Number(a.qty)<0))||cover<Number(ex.qty)-EPS)add('ANOMALY_EXPLAIN_UNSUPPORTED',ref,{anomalyIds:ex.anomalyIds||[],qty:ex.qty});
   if(alloc>Number(c.quantity)-Number(ex.qty)+EPS||!near(Number(c.pending?.qty)||0,Math.max(Number(ex.qty)||0,c.basis==='anomaly_explained'?Number(c.quantity):0)))add('ANOMALY_EXPLAINED_BUT_ALLOCATED',ref,{allocated:alloc,explained:ex.qty,quantity:c.quantity});
   if(c.basis==='anomaly_explained'&&(snap.controls||[]).some(k=>(k.reasonCaseIds||[]).includes(c.id)))add('ANOMALY_EXPLAINED_CONTROL',ref);
  }else if(alloc>EPS){
   const iv=c.interval||{},lo=iv.checkpointId?ms(iv.from):ms(C[c.containerId]?.openedAt)-3*86400000,hi=ms(iv.to),dec=ms(c.updatedAt);
   const miss=Object.values(AN).filter(a=>a.status==='open'&&a.itemId===c.itemId&&ANK.includes(a.kind)&&Number(a.qty)<0&&anLeft(a)>EPS&&!claimed.has(a.id)&&ms(a.createdAt)>=lo&&ms(a.createdAt)<=hi&&!(ms(a.createdAt)>dec));
   if(miss.length)add('ANOMALY_NOT_DEDUCTED',ref,{anomalyIds:miss.map(a=>a.id)});
  }
 }
 for(const [sid,rows] of bySource)if(rows.length>1)add('DUPLICATE_LOSS_CASE','stock_transactions/'+sid,{cases:rows.map(c=>c.id)});
 for(const [uid,rows] of byUnit){
  const sorted=rows.filter(c=>c.basis!=='manual_source').sort((a,b)=>ms(a.interval.from)-ms(b.interval.from));
  for(let i=1;i<sorted.length;i++)if(ms(sorted[i].interval.from)<ms(sorted[i-1].interval.to)-1)add('INTERVAL_OVERLAP','stock_containers/'+uid,{cases:[sorted[i-1].id,sorted[i].id]});
 }
 // --- raw ledger ---
 const wasteByUnit=new Map();
 for(const [id,s] of Object.entries(S)){
  if(!sourceActive(s))continue;const uid=unitOf(s);if(!uid)continue;
  wasteByUnit.set(uid,(wasteByUnit.get(uid)||0)-Number(s.qty));
  const u=C[uid];
  if(/^finish_.+_WASTE$/.test(id)&&u&&u.status!=='finished')add('FINISH_WASTE_OPEN_UNIT','stock_transactions/'+id,{status:u.status});
  if(/^finish_.+_WASTE$/.test(id)&&isActiveCfg&&(!cfg.fromDate||s.businessDate>=cfg.fromDate)&&!cases.some(c=>c.sourceId===id)&&!Object.values(R).some(r=>r.dirty&&r.sourceId===id))add('CASE_NOT_CREATED','stock_transactions/'+id);
 }
 for(const [uid,total] of wasteByUnit){const u=C[uid],cap=Number(u?.baseQty||u?.capacity);if(u&&cap>0&&total>cap+EPS)add('WASTE_EXCEEDS_UNIT','stock_containers/'+uid,{waste:total,capacity:cap});}
 // --- checkpoints: recompute net from gross − tare, independent of E.measurement ---
 for(const cp of Object.values(CP)){
  const ref='checkpoints/'+cp.id;
  if(cp.storeId&&cp.storeId!==store)add('STORE_MISMATCH',ref,{storeId:cp.storeId});
  const u=C[cp.containerId];if(u&&u.itemId!==cp.itemId)add('CHECKPOINT_WRONG_OBJECT',ref,{containerItem:u.itemId,itemId:cp.itemId});
  if(!Array.isArray(cp.weighings))continue;
  const unit=String(cp.unitSnapshot||'').toLowerCase(),dens=Number(cp.densitySnapshot);
  if(['ml','l'].includes(unit)&&!(dens>0)){add('CHECKPOINT_NO_DENSITY',ref);continue;}
  const factor={g:1,kg:1000,ml:dens,l:dens*1000}[unit];
  if(cp.weighings.some(w=>!num(w.tareG)||!num(w.grossG)||Number(w.tareG)<0||Number(w.grossG)<Number(w.tareG))){add('CHECKPOINT_BAD_TARE',ref);continue;}
  const net=sum(cp.weighings,w=>Number(w.grossG)-Number(w.tareG))/(factor||NaN);
  if(!Number.isFinite(net)||!near(net,cp.counted,0.015))add('CHECKPOINT_NET_MISMATCH',ref,{recomputed:Number.isFinite(net)?Math.round(net*1000)/1000:null,counted:cp.counted,unit});
  const item=I[cp.itemId];if(item&&String(item.unit||'').toLowerCase()!==unit)add('UNIT_CHANGED_SINCE',ref,{was:unit,now:item.unit});
 }
 // --- measurements → ledger ---
 for(const m of Object.values(M)){
  if(m.status!=='done'||!m.result?.opId||!Array.isArray(m.line?.units))continue;
  const debt=(m.result.debtAbsorbed||[]).length>0;
  for(const u of m.line.units){
   const short=Number(u.baseline)-Number(u.weighed);if(!(short>EPS))continue;
   const tx=S[m.result.opId+'_'+u.id];
   if(!tx){if(!debt)add('MEASUREMENT_LEDGER_MISSING','measurements/'+m.id,{unit:u.id,short});}
   else if(tx.voided!==true&&tx.type==='WASTE'&&!debt&&!near(-Number(tx.qty),short,0.01))add('MEASUREMENT_LEDGER_MISMATCH','measurements/'+m.id,{unit:u.id,short,ledger:-Number(tx.qty)});
  }
 }
 // --- tasks / locks ---
 for(const t of snap.tasks||[]){
  const ref='tasks/'+t.id;
  if(!TASK_STATUS.includes(t.status)){add('TASK_BAD_STATUS',ref,{status:t.status});continue;}
  if(['done','cancelled','superseded'].includes(t.status)&&t.pending===true)add('TASK_STATE_INCONSISTENT',ref);
  if(t.status==='done'){const m=M[lastSeg(t.resultRef)];if(!t.resultRef||!m||m.status!=='done')add('TASK_DONE_WITHOUT_RESULT',ref,{resultRef:t.resultRef||null});}
 }
 for(const l of snap.locks||[]){const m=M[l.measurementId];if(!m||['done','rejected'].includes(m.status))add('LOCK_STALE','measurement_locks/'+l.itemId,{measurementId:l.measurementId,status:m?.status||null});}
 // --- controls / ACK ---
 const tasksById=Object.fromEntries((snap.tasks||[]).map(t=>[t.id,t]));
 const live=(snap.controls||[]).filter(k=>Number(k.level)>=1);
 for(const k of snap.controls||[]){
  const ref='controls/'+k.itemId;
  if(k.storeId&&k.storeId!==store)add('STORE_MISMATCH',ref,{storeId:k.storeId});
  if(!Number.isInteger(Number(k.level))||k.level<0||k.level>3)add('CONTROL_BAD_LEVEL',ref,{level:k.level});
  if(Number(k.level)<Number(k.manualFloor||0))add('CONTROL_BELOW_FLOOR',ref,{level:k.level,manualFloor:k.manualFloor});
  if(Number(k.level)>=1&&isActiveCfg&&!(cfg.controlledItemIds||[]).includes(k.itemId))add('CONTROL_NOT_PUBLISHED',ref);
  const used=(k.deescalationEvidence?.taskIds||[]).map(id=>tasksById[id]).filter(Boolean);
  if(used.some(t=>t.status!=='done'||M[lastSeg(t.resultRef)]?.result?.kind==='no_open_units'))add('CLEAN_SAMPLE_INVALID',ref);
 }
 if(isActiveCfg&&live.length){
  const dev=(snap.devices||[]).filter(d=>d.storeId===store&&d.protocolVersion===1);
  if(!dev.length)add('CONTROL_NOT_ACKED','devices',{controlled:live.length});
  else{const stale=dev.filter(d=>(d.settingsRevision||0)!==(cfg.settingsRevision||0));if(stale.length)add('DEVICE_STALE','devices',{stale:stale.length,total:dev.length});}
 }
 // --- tự duyệt lệch NL khi nấu mẻ (chủ quán 23/10) — tính lại ĐỘC LẬP từ dòng sổ gốc, không dùng mức hồ sơ tự ghi ---
 const PS=snap.prepSources||{},PA=snap.prepAlerts||{},ABS={g:15,ml:15,kg:0.015,l:0.015};
 for(const r of snap.prepReviews||[]){
  const ref='prep_reviews/'+r.id,t=PS[r.txId];
  if(r.storeId!==store)add('STORE_MISMATCH',ref,{storeId:r.storeId});
  if(cfg.fromDate&&String(r.businessDate||'')<cfg.fromDate)add('PREP_REVIEW_BEFORE_START',ref,{businessDate:r.businessDate,fromDate:cfg.fromDate});
  const kind=(String(r.txId||'').match(/^prep_(after|variance|surplus|pre)_/)||[])[1];
  let dev=null,b=null;
  if(t&&kind==='pre'){b=Number(t.bookBefore)||0;dev=-(Number(t.qty)||0);}
  else if(t&&kind==='surplus'){b=Number(t.expectedQty)||0;dev=-(Number(t.qty)||0);}
  else if(t&&kind){b=Number(t.expectedQty)||0;dev=(kind==='variance'?Number(t.observedDecrease):Math.abs(Number(t.qty)||0)+(Number(t.uncertainVariance)||0))-b;}
  if(!t||dev===null||!near(dev,r.deviation)||!near(b,r.base)){add('PREP_REVIEW_SOURCE_MISMATCH',ref,{txId:r.txId});continue;}
  // [05/11 — chính sách prep_review_v2, nhập sai] dòng đã xác minh nhập sai chỉ còn phần lệch thật (lệch − entryErrorQty);
  // dòng «sổ ghi thấp» (cân trước ra nhiều hơn sổ / prep_surplus) quy cho người ghi lần trước, không phải hao hụt.
  const ee=r.policy==='prep_review_v2'?(t.entryErrorConfirmed===true?'confirmed':(kind==='surplus'||(kind==='pre'&&(Number(t.qty)||0)>0.005))?'found':null):null;
  let who=kind==='pre'?(t.responsibleEmployeeId||t.staffEmployeeId||''):((t.responsibility||{}).employeeId||t.staffEmployeeId||'');
  if(ee==='found'){
   if(kind==='pre')who=(t.responsibility||{}).classification==='book_understated'?(t.responsibleEmployeeId||''):((t.fromCheckpoint||{}).employeeId||'');
   else who=((Array.isArray(t.previousWeighers)?t.previousWeighers:[]).slice().sort((x,y)=>(Number(y.qty)||0)-(Number(x.qty)||0))[0]||{}).employeeId||'';
  }
  if((r.responsible||{}).employeeId!==who)add('PREP_REVIEW_SOURCE_MISMATCH',ref,{responsible:(r.responsible||{}).employeeId,source:who});
  if(r.mode==='active'&&r.appliedResult==='reviewed'&&!(t.needsReview===false&&t.autoReview&&t.autoReview.caseId===r.id))add('PREP_REVIEW_SOURCE_MISMATCH',ref,{txId:r.txId,needsReview:t.needsReview});
  const AB=ABS[String(r.unit||'').toLowerCase()]||0,cut=x=>{const q=Math.abs(Number(t.entryErrorQty)||0);return ee==='confirmed'?(q>0?Math.max(0,x-q):0):x;};
  const bandOf=a=>{const ratio=b>0?a/b:a>AB?Infinity:0;return a<=Math.max(AB,0.05*b)?'within':ratio<=0.25?'moderate':ratio<=0.5?'large':'very_large';};
  const rawBand=bandOf(Math.abs(dev));let band=bandOf(cut(Math.abs(dev)));
  if(ee==='confirmed'&&band==='within')band='entry_error';
  if(ee==='found'&&band!=='within')band='entry_error_found';
  if(band!==r.band)add('PREP_REVIEW_WRONG_BAND',ref,{expected:band,recorded:r.band});
  const needFyi=['large','very_large'].includes(band)||(ee==='found'&&kind==='pre'&&!t.entryErrorAlertId&&['large','very_large'].includes(rawBand));
  if(r.mode==='active'&&needFyi&&(!r.fyiAlertId||!PA[r.fyiAlertId]||PA[r.fyiAlertId].fyi!==true))add('PREP_REVIEW_FYI_MISSING',ref,{alert:r.fyiAlertId||null});
 }
 // --- BTP âm: tự xác nhận dùng thay (23/10) — tính lại độc lập từ phiếu ---
 const SR=snap.subRecons||{};
 for(const r of snap.subReviews||[]){
  if(r.mode!=='active'||!r.ok)continue;const x=SR[r.reconId];if(!x)continue;
  // Tính lại độc lập: phần loại thay gắn với PHIẾU NÀY = min(đã phân bổ, thiếu thật); thiếu thừa = thiếu thật − tổng đã phân bổ cho mọi
  // phiếu cùng ngày dùng loại đó (một loại thiếu 200 g chia cho nhiều phiếu — không so cả lượng thiếu chung với từng phiếu).
  const R=Number(x.remainder)||0,rt=y=>Number(y.ratio)>0?Number(y.ratio):1,gv=y=>{const e=Number(y.expectedQty),sh=Number(y.observedShortQty)||0;return Number.isFinite(e)&&e>=0?Math.min(e,sh):sh;};
  const kk=y=>(y.kind||'prep')+':'+(y.id||y.prepId),pool={};
  for(const o of Object.values(SR))if(o.businessDate===x.businessDate&&o.status!=='dismissed')for(const y of o.substitutions||[])pool[kk(y)]=(pool[kk(y)]||0)+(Number(y.expectedQty)||0);
  const cov=(x.substitutions||[]).reduce((a,y)=>a+gv(y)/rt(y),0),more=(x.substitutions||[]).reduce((a,y)=>a+Math.max(0,(Number(y.observedShortQty)||0)-Math.max(pool[kk(y)]||0,gv(y)))/rt(y),0),tol=Math.min(0.1*R,30);
  if(!(R>0)||R-cov>tol+EPS||more>tol+EPS)add('SUB_CONFIRMED_OUT_OF_TOL','sub_reviews/'+r.id,{need:R,covered:Math.round(cov*100)/100,unexplainedShort:Math.round(more*100)/100});
 }
 // --- thông báo lệch đếm tự xử lý (23/10) — tính lại độc lập từ vụ lệch gốc ---
 const AR=snap.alertReviewCases||{};
 for(const r of snap.alertReviews||[]){
  if(r.mode!=='active')continue;const ref='alert_reviews/'+r.id,c=AR[r.caseId];if(!c)continue;
  if(!['auto','closed_pool','no_checkpoint','manual'].includes(r.caseStatus))add('ALERT_REVIEW_BEFORE_FINAL',ref,{caseStatus:r.caseStatus});
  const u=Number(c.usageTotal)||0,b=Number(c.book)||0,base=u>0?u:b>0?b:1,abs={g:15,ml:15,kg:0.015,l:0.015}[String(c.unit||'').toLowerCase()]||0,mag=Math.abs(Number(c.variance)||0);
  const large=mag>Math.max(abs,0.05*base)&&mag/base>0.25;
  if(!r.fyi&&(large||['duty_case','shift_weigh_large_deviation'].includes(r.type)))add('ALERT_AUTO_CLOSED_LARGE',ref,{ratio:Math.round(mag/base*1000)/10,type:r.type});
 }
 // --- pha nhầm trong nhóm dễ nhầm (chủ quán 23/10) — kiểm lại độc lập từ danh mục + vụ lệch gốc ---
 const MC=snap.mixupCatalog||{},MD=snap.mixupCases||{},gk=v=>String(v||'').trim().replace(/\s+/g,' ').toLowerCase();
 for(const x of snap.mixups||[]){
  const ref='mixups/'+x.id;if(x.storeId&&x.storeId!==store)add('STORE_MISMATCH',ref,{storeId:x.storeId});
  if(!x.surplusId||x.status==='superseded')continue;
  const a=gk(MC[x.surplusId]?.nhomDeNham),b=gk(MC[x.shortageId]?.nhomDeNham);if(!a||a!==b)add('MIXUP_CROSS_GROUP',ref,{surplus:a||null,shortage:b||null});
  if(x.billId||x.employeeId||(x.responsibility&&x.responsibility.basis!=='shift_group'))add('MIXUP_NAMED_PERSON',ref);
  if(['suspected_wrong_drink','entry_error','inconclusive'].includes(x.outcome)&&!(x.reweigh&&x.reweigh.evidenceTaskId))add('MIXUP_CONCLUDED_WITHOUT_REWEIGH',ref,{outcome:x.outcome});
  if(x.mode==='active'&&x.pooled)for(const cid of x.caseIds?.shortage||[]){const c=MD[cid];if(!c||c.status==='manual'||c.manual)continue;
   const pooled=(c.pool||[]).filter(p=>p.kind==='mixup'&&p.mixupId===x.id).reduce((s2,p)=>s2+Math.abs(Number(p.qty)||0),0);
   if(pooled+EPS<Math.min(Number(x.qty)||0,Math.abs(Number(c.variance)||0)))add('MIXUP_STILL_ALLOCATED',ref,{caseId:cid,pooled,qty:x.qty});}
 }
 const violations=issues.filter(i=>i.severity==='violation').length,warnings=issues.length-violations,complete=!(snap.truncated||[]).length;
 return {version:VERSION,store,range:snap.range||null,complete,truncated:snap.truncated||[],ok:complete&&violations===0,violations,warnings,issues,
  coverage:{cases:cases.length,sources:Object.keys(S).length,containers:Object.keys(C).length,checkpoints:Object.keys(CP).length,controls:(snap.controls||[]).length,tasks:(snap.tasks||[]).length,devices:(snap.devices||[]).length}};
}

/* Bounded, read-only loader. Each query has a limit; hitting it marks the snapshot incomplete
 * (report.ok=false) instead of silently auditing a partial picture. */
async function collect({fstore,storeId:sid,from,to,limit=500,collection}){
 const store=storeId(sid);if(!/^\d{4}-\d{2}-\d{2}$/.test(from||'')||!/^\d{4}-\d{2}-\d{2}$/.test(to||'')||from>to)throw Error('Kiểm toán: cần khoảng ngày YYYY-MM-DD');
 const coll=collection||(k=>fstore.collection(collName(k,store))),base=coll('duty_digests').doc('_engine2'),sub=n=>base.collection(n);
 const fromIso=new Date(Date.parse(from+'T00:00:00+07:00')).toISOString(),toIso=new Date(Date.parse(to+'T00:00:00+07:00')+86400000).toISOString();
 const truncated=[],data=s=>s.exists?{...s.data(),id:s.id}:null;
 async function rows(name,q){const s=await q.limit(limit+1).get();if(s.docs.length>limit)truncated.push(name);return s.docs.slice(0,limit).map(data);}
 async function byIds(c,ids,into){for(const id of [...new Set(ids)].filter(x=>x&&!(x in into))){const d=data(await c.doc(String(id)).get());if(d)into[id]=d;}}
 const cfgSn=await base.get(),config=cfgSn.exists?cfgSn.data():{};
 const sources={},containers={},checkpoints={},decisions={},measurements={},prices={},items={},requests={};
 for(const s of await rows('sources',coll('stock_transactions').where('type','==','WASTE').where('businessDate','>=',from).where('businessDate','<=',to).orderBy('businessDate')))sources[s.id]=s;
 const cases=await rows('cases',sub('cases').where('interval.to','>=',fromIso).where('interval.to','<',toIso).orderBy('interval.to'));
 await byIds(coll('stock_transactions'),cases.map(c=>c.sourceId),sources);
 for(const c of await rows('checkpoints',sub('checkpoints').where('countedAt','>=',fromIso).where('countedAt','<',toIso)))checkpoints[c.id]=c;
 await byIds(sub('checkpoints'),cases.map(c=>c.interval?.checkpointId).filter(id=>id&&!String(id).startsWith('legacy_')),checkpoints);
 const tasks=[...await rows('tasks',sub('tasks').where('updatedAt','>=',fromIso))];
 for(const t of await rows('pending_tasks',sub('tasks').where('pending','==',true)))if(!tasks.some(x=>x.id===t.id))tasks.push(t);
 const locks=(await rows('locks',sub('measurement_locks'))).map(l=>({...l,itemId:l.id}));
 await byIds(sub('measurements'),[...tasks.map(t=>lastSeg(t.resultRef)),...tasks.map(t=>t.measurementId),...locks.map(l=>l.measurementId),...Object.values(checkpoints).map(c=>c.measurementId)],measurements);
 for(const m of Object.values(measurements))if(m.result?.opId)await byIds(coll('stock_transactions'),(m.line?.units||[]).map(u=>m.result.opId+'_'+u.id),sources);
 await byIds(coll('stock_containers'),[...Object.values(sources).map(s=>s.containerId||s.referenceId),...cases.map(c=>c.containerId),...Object.values(checkpoints).map(c=>c.containerId)],containers);
 // Hồ sơ chờ / nghi sai quy cách: lấy đủ các mã cùng phiếu nhận (1 truy vấn có giới hạn / phiếu).
 const specRefs=[...new Set(cases.filter(c=>['spec_mismatch','waiting_sibling'].includes(c.basis)).map(c=>containers[c.containerId]?.receiveRefId).filter(Boolean))],receipts={};
 for(const ref of specRefs)for(const x of await rows('lot_units',coll('stock_containers').where('receiveRefId','==',ref)))containers[x.id]=x;
 for(const ref of specRefs){const r=await coll('receiving_records').doc(ref).get();if(r.exists)receipts[ref]=true;}
 await byIds(sub('decisions'),cases.map(c=>c.decisionId),decisions);
 await byIds(coll('price_history'),cases.map(c=>c.valuation?.priceId),prices);
 await byIds(coll('inventory_items'),Object.values(checkpoints).map(c=>c.itemId),items);
 await byIds(sub('requests'),[...cases.map(c=>(c.originKind==='measurement'?'measurement':'finish')+'~'+encodeURIComponent(c.originId||c.sourceId)),...Object.keys(sources).filter(id=>/^finish_/.test(id)).map(id=>'finish~'+encodeURIComponent(id))],requests);
 const starts=cases.map(c=>ms(c.interval?.from)).filter(Number.isFinite),ends=cases.map(c=>ms(c.interval?.to)).filter(Number.isFinite);
 const shifts=starts.length?await rows('shifts',coll('employee_shifts').where('checkedInAt','>=',new Date(Math.min(...starts)-14*3600000).toISOString()).where('checkedInAt','<=',new Date(Math.max(...ends)).toISOString())):[];
 const subReviews=await rows('sub_reviews',sub('sub_reviews').where('businessDate','>=',from).where('businessDate','<=',to)),subRecons={};
 await byIds(coll('prep_shortage_recons'),subReviews.map(r=>r.reconId),subRecons);
 const alertReviews=await rows('alert_reviews',sub('alert_reviews').where('businessDate','>=',from).where('businessDate','<=',to)),alertReviewCases={};
 await byIds(coll('duty_cases'),alertReviews.map(r=>r.caseId),alertReviewCases);
 const mixups=await rows('mixups',sub('mixups').where('day','>=',from).where('day','<=',to)),mixupCatalog={},mixupCases={};
 for(const x of mixups){for(const [id,kind] of [[x.surplusId,x.surplusKind],[x.shortageId,x.shortageKind]])if(id)await byIds(coll(kind==='item'?'inventory_items':'prep_items'),[id],mixupCatalog);
  await byIds(coll('duty_cases'),[...(x.caseIds?.surplus||[]),...(x.caseIds?.shortage||[])],mixupCases);}
 const prepReviews=await rows('prep_reviews',sub('prep_reviews').where('businessDate','>=',from).where('businessDate','<=',to)),prepSources={},prepAlerts={};
 await byIds(coll('stock_transactions'),prepReviews.map(r=>r.txId),prepSources);await byIds(coll('alerts'),prepReviews.map(r=>r.fyiAlertId),prepAlerts);
 // [F1] Sổ lệch: dòng hồ sơ đã dùng + dòng đang mở của các món có hồ sơ (một truy vấn có giới hạn / món).
 const anomalies={};
 await byIds(coll('stock_anomalies'),cases.flatMap(c=>c.explainedByAnomaly?.anomalyIds||[]),anomalies);
 for(const item of [...new Set(cases.map(c=>c.itemId).filter(Boolean))])for(const a of await rows('anomalies',coll('stock_anomalies').where('itemId','==',item).where('status','==','open')))anomalies[a.id]=a;
 const controls=(await rows('controls',sub('controls'))).map(k=>({...k,itemId:k.itemId||k.id}));
 const devices=await rows('devices',sub('devices'));
 return {store,range:{from,to},config,subReviews,subRecons,alertReviews,alertReviewCases,mixups,mixupCatalog,mixupCases,prepReviews,prepSources,prepAlerts,anomalies,sources,containers,receipts,checkpoints,decisions,measurements,prices,items,requests,cases,shifts,tasks,locks,controls,devices,truncated};
}

async function run(opts){return check(await collect(opts));}
function summary(report){
 const head=(report.ok?'ĐẠT':'CHƯA ĐẠT')+' — quán '+report.store+(report.range?' '+report.range.from+'→'+report.range.to:'')+': '+report.violations+' vi phạm, '+report.warnings+' cảnh báo'+(report.complete?'':' (CHƯA ĐỦ DỮ LIỆU: '+report.truncated.join(', ')+')');
 return [head,...report.issues.map(i=>(i.severity==='violation'?'✗ ':'! ')+i.code+' · '+i.ref+' — '+i.message+(i.detail?' '+JSON.stringify(i.detail):''))].join('\n');
}
const api={VERSION,CODES,TASK_STATUS,SHARED,collName,check,collect,run,summary};

return api;
})(host);

// unit_engine2_export_v2.js
const exportData=(function(root){
'use strict';
const SCHEMA='gieo-e2-export',VERSION=2,MAX_DAYS=62;
// Bảng DÙNG CHUNG mọi quán (loại G trong data_access) — không thêm hậu tố quán. Test đối chiếu với GieoData.REG.
const SHARED=['price_history','prep_vessels','employees','recipes','recipe_history','prep_recipe_history','special_days'];
const physName=(kind,store)=>kind+'_gieogieo'+(store==='gg01'||SHARED.includes(kind)?'':'__'+store);
// Theo ngày nghiệp vụ (businessDate) — sổ gốc và hồ sơ liên quan family NL có tem (+ BTP cho các family sau).
const BY_DAY=['stock_transactions','prep_transactions','prep_batches','stock_containers','stock_anomalies','daily_closings','daily_openings','shift_segments','duty_cases','prep_shortage_recons'];
// Danh mục / lịch sử cần để định giá, quy đổi đơn vị và kiểm bì (đọc hết — ít dòng).
const CATALOG=['inventory_items','prep_items','price_history','prep_vessels','refill_rules'];
const E2_SUBS=['cases','decisions','audits','checkpoints','unit_checkpoints','controls','tasks','measurements','measurement_locks','devices','requests','operations','obs','evidence','models','model_versions',
 // Hồ sơ tự xử lý (23/10): duyệt lệch BTP, theo dõi dồn, pha nhầm, thông báo, dùng thay — bộ kiểm toán có luật cho từng nhóm.
 'prep_reviews','prep_track','mixups','mixup_watch','alert_reviews','sub_reviews'];
// Phạm vi tính năng của bản xuất: manifest.scope — bản xuất thiếu một mục cần có thì complete=false (không «báo đủ» khi chưa chứa hồ sơ).
const FEATURES={learning:['obs','evidence','models','model_versions'],auto_review:['prep_reviews','prep_track','alert_reviews','sub_reviews','mixups','mixup_watch'],sources:['prep_shortage_recons']};
const DAY=86400000;
const stable=v=>v===undefined?'null':v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(stable).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';
// Timestamp Firestore → chuỗi ISO (mất phần dưới mili-giây, ghi trong manifest). Giữ nguyên mọi trường khác.
function plain(v){
 if(v&&typeof v.toDate==='function')return v.toDate().toISOString();
 if(Array.isArray(v))return v.map(plain);
 if(v&&typeof v==='object'){const o={};for(const k of Object.keys(v))o[k]=plain(v[k]);return o;}
 return v;
}
async function sha256(text){
 const c=root.crypto||(typeof require==='function'?require('node:crypto').webcrypto:null);
 if(!c?.subtle)return null;
 const b=await c.subtle.digest('SHA-256',new TextEncoder().encode(text));
 return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
}
function dayList(from,to){const out=[];for(let t=Date.parse(from+'T12:00:00+07:00');t<=Date.parse(to+'T12:00:00+07:00');t+=DAY)out.push(new Date(t+7*3600000).toISOString().slice(0,10));return out;}

/* opts: storeId, from, to (YYYY-MM-DD, giờ VN), coll(kind) → CollectionReference của quán,
 * rtRef(rootName) → RT ref của quán, nameFor(kind)/rtNameFor(rootName) → tên vật lý (mặc định theo quy tắc data_access),
 * serverOffset() → ms lệch giờ máy chủ (tuỳ chọn), onStatus(text), pageSize, limit (mỗi phần), meta (app, phiên bản). */
async function build(opts){
 const store=opts.storeId;if(!/^gg\d{2}$/.test(store||''))throw Error('Bản kiểm toán: cần chọn một điểm bán');
 const {from,to}=opts;if(!/^\d{4}-\d{2}-\d{2}$/.test(from||'')||!/^\d{4}-\d{2}-\d{2}$/.test(to||'')||from>to)throw Error('Bản kiểm toán: khoảng ngày không hợp lệ');
 const days=dayList(from,to);if(days.length>MAX_DAYS)throw Error('Bản kiểm toán: tối đa '+MAX_DAYS+' ngày một lần (đang chọn '+days.length+')');
 const coll=opts.coll,nameFor=opts.nameFor||(k=>physName(k,store)),rtNameFor=opts.rtNameFor||(n=>n+'_gieogieo'+(store==='gg01'?'':'__'+store));
 const pageSize=opts.pageSize||500,limit=opts.limit||50000,now=opts.now||Date.now,status=opts.onStatus||(()=>{});
 const startedAt=new Date(now()).toISOString(),docs={},sections={},errors=[];
 const fromIso=new Date(Date.parse(from+'T00:00:00+07:00')).toISOString(),toIso=new Date(Date.parse(to+'T00:00:00+07:00')+DAY).toISOString();
 function sec(name){return sections[name]||(sections[name]={count:0,truncated:false,keys:[]});}
 function put(name,prefix,snap){const key=prefix+'/'+snap.id;if(!(key in docs)){docs[key]=plain(snap.data());const s=sec(name);s.count++;s.keys.push(key);}}
  const attempted=new Set();   // phần đã THỬ đọc (bảng rỗng vẫn tính là đã đọc; lỗi thì có trong errors)
 async function guard(name,fn){attempted.add(name);try{await fn();}catch(e){errors.push({phan:name,loi:String(e&&e.message||e)});sec(name).error=String(e&&e.message||e);}}
 // Đọc theo trang bằng con trỏ snapshot; chạm limit → đánh dấu chưa đủ, không cắt âm thầm.
 async function paged(name,prefix,query){
  let last=null,n=0;
  for(;;){
   const s=await (last?query.startAfter(last):query).limit(pageSize).get();
   for(const d of s.docs){if(n>=limit){sec(name).truncated=true;return;}put(name,prefix,d);n++;}
   if(s.docs.length<pageSize)return;last=s.docs[s.docs.length-1];
   status('Đang đọc '+name+'… '+n);
  }
 }
 async function byIds(name,kind,ids){
  const prefix=nameFor(kind),todo=[...new Set(ids)].filter(id=>id&&!((prefix+'/'+id) in docs));
  for(let i=0;i<todo.length;i+=20){
   const snaps=await Promise.all(todo.slice(i,i+20).map(id=>coll(kind).doc(String(id)).get()));
   for(const s of snaps)if(s.exists)put(name,prefix,s);else sec(name).missing=(sec(name).missing||0)+1;
  }
 }
 status('Đang đọc danh mục, lịch sử giá, dụng cụ…');
 for(const k of CATALOG)await guard(k,()=>paged(k,nameFor(k),coll(k)));
 for(const k of BY_DAY){status('Đang đọc '+k+'…');await guard(k,()=>paged(k,nameFor(k),coll(k).where('businessDate','>=',from).where('businessDate','<=',to).orderBy('businessDate')));}
 // Tem: còn sống (nhận trước kỳ vẫn đang giữ hàng) + mọi tem có dòng sổ trong kỳ (nhận trước kỳ, hết trong kỳ).
 status('Đang đọc tem liên quan…');
 await guard('stock_containers_live',()=>paged('stock_containers_live',nameFor('stock_containers'),coll('stock_containers').where('status','in',['sealed','open'])));
 // Chỉ những trường THỰC SỰ trỏ tem: containerId, fifoAllocations[].containerId, finish_<tem>_WASTE, WASTE.referenceId (báo hết kiểu cũ).
 const unitRefs=[];for(const k of Object.keys(docs).filter(k=>k.startsWith(nameFor('stock_transactions')+'/'))){const t=docs[k],id=k.slice(k.indexOf('/')+1);
  if(t.containerId)unitRefs.push(t.containerId);for(const a of t.fifoAllocations||[])if(a&&a.containerId)unitRefs.push(a.containerId);
  const m=/^finish_(.+)_WASTE$/.exec(id);if(m)unitRefs.push(m[1]);else if(t.type==='WASTE'&&t.referenceId&&!t.containerId&&!/^prep_/.test(id))unitRefs.push(t.referenceId);}   // prep_variance_* trỏ mẻ chế biến, không phải tem
 await guard('stock_containers_ref',()=>byIds('stock_containers_ref','stock_containers',unitRefs));
 // Phiếu nhận của các tem (luật «sai quy cách» chỉ xét phiếu nhận THẬT; mã như RESET_TON_KHO không có phiếu → ghi «absent», không phải thiếu dữ liệu).
 await guard('receiving_records',async()=>{const prefix=nameFor('receiving_records'),ids=[...new Set(Object.keys(docs).filter(k=>k.startsWith(nameFor('stock_containers')+'/')).map(k=>docs[k].receiveRefId).filter(Boolean))];
  for(let i=0;i<ids.length;i+=20){const snaps=await Promise.all(ids.slice(i,i+20).map(id=>coll('receiving_records').doc(String(id)).get()));for(const sn of snaps)if(sn.exists)put('receiving_records',prefix,sn);else sec('receiving_records').absent=(sec('receiving_records').absent||0)+1;}});
 status('Đang đọc ca làm việc…');
 await guard('employee_shifts',()=>paged('employee_shifts',nameFor('employee_shifts'),coll('employee_shifts').where('checkedInAt','>=',new Date(Date.parse(fromIso)-14*3600000).toISOString()).where('checkedInAt','<',toIso).orderBy('checkedInAt')));
 status('Đang đọc dữ liệu Engine 2…');
 const e2=coll('duty_digests').doc('_engine2'),e2Prefix=nameFor('duty_digests')+'/_engine2';
 await guard('engine2_config',async()=>{const s=await e2.get();if(s.exists){docs[e2Prefix]=plain(s.data());sec('engine2_config').count=1;sec('engine2_config').keys.push(e2Prefix);}});
 for(const n of E2_SUBS)await guard('engine2_'+n,()=>paged('engine2_'+n,e2Prefix+'/'+n,e2.collection(n)));
 // Thông báo mà hồ sơ tự xử lý trỏ tới (không đọc cả bảng thông báo): duyệt lệch → fyiAlertId; duyệt thông báo → alertId; dùng thay → prep_shortage_<phiếu>.
 await guard('alerts_ref',()=>byIds('alerts_ref','alerts',Object.keys(docs).flatMap(k=>{const d=docs[k];
  if(k.startsWith(e2Prefix+'/prep_reviews/'))return [d.fyiAlertId];if(k.startsWith(e2Prefix+'/alert_reviews/'))return [d.alertId];
  if(k.startsWith(e2Prefix+'/sub_reviews/'))return [d.reconId?'prep_shortage_'+d.reconId:null];return [];}).filter(Boolean)));
 status('Đang chụp tem đang mở (RT)…');
 const rt={},rtName=rtNameFor('active_units');let rtAt=null;
 await guard('active_units',async()=>{const v=await opts.rtRef('active_units').once('value');rt[rtName]=plain(v.val()||{});rtAt=new Date(now()).toISOString();sec('active_units').count=Object.keys(rt[rtName]).length;});
 let serverOffsetMs=null;if(opts.serverOffset)try{serverOffsetMs=Number(await opts.serverOffset());}catch(e){errors.push({phan:'serverOffset',loi:String(e.message||e)});}
 // Thao tác dở lúc xuất: cần biết để không coi ảnh chụp giữa chừng là sổ đã khép.
 const val=k=>docs[k];
 const inflight={
  measurementLocks:Object.keys(docs).filter(k=>k.startsWith(e2Prefix+'/measurement_locks/')).length,
  dirtyRequests:Object.keys(docs).filter(k=>k.startsWith(e2Prefix+'/requests/')&&val(k).dirty===true).length,
  queuedMeasurements:Object.keys(docs).filter(k=>k.startsWith(e2Prefix+'/measurements/')&&val(k).status==='queued').length,
  rtPrepLocks:Object.values(rt[rtName]||{}).filter(v=>v&&v.__prepLock).length,
  rtDiscardPending:Object.values(rt[rtName]||{}).reduce((s,units)=>s+Object.values(units||{}).filter(u=>u&&u.discardPending).length,0)
 };
 status('Đang tính mã kiểm (SHA-256)…');
 const hashes={};
 for(const [name,s] of Object.entries(sections))if(s.keys.length)hashes[name]=await sha256(stable(s.keys.slice().sort().map(k=>[k,docs[k]])));
 if(rt[rtName])hashes.active_units=await sha256(stable(rt[rtName]));
 const total=await sha256(stable({docs,rt}));
 const finishedAt=new Date(now()).toISOString();
 const manifest={
  schema:SCHEMA,version:VERSION,store,range:{from,to,days:days.length},timezone:'Asia/Ho_Chi_Minh (UTC+7)',
  startedAt,finishedAt,rtCapturedAt:rtAt,serverOffsetMs,meta:opts.meta||{},
  // complete: không lỗi, không cắt bớt VÀ đủ mọi phần phạm vi tính năng (phần không đọc được = không «đủ»).
  complete:!errors.length&&!Object.values(sections).some(s=>s.truncated)&&Object.values(FEATURES).flat().every(n=>attempted.has('engine2_'+n)||attempted.has(n)),
  scope:{version:2,features:FEATURES,sections:[...attempted].sort()},
  sections:Object.fromEntries(Object.entries(sections).map(([k,s])=>[k,{count:s.count,truncated:s.truncated,...(s.missing?{missing:s.missing}:{}),...(s.error?{error:s.error}:{})}])),
  errors,inflight,hashes,sha256:total,docCount:Object.keys(docs).length,
  notes:[
   'Chỉ đọc. Firestore và Realtime DB đọc ở hai thời điểm khác nhau — KHÔNG phải ảnh chụp nguyên tử; xem inflight và rtCapturedAt.',
   'Timestamp Firestore đổi sang chuỗi ISO (độ chính xác mili-giây).',
   'Không gồm từng bill / thông tin khách; tiêu hao theo bill nằm ở dòng sổ stock_transactions/prep_transactions.',
   'Tem: còn sống + có dòng sổ trong kỳ + nhận trong kỳ. Tem hết trước kỳ và không có dòng sổ trong kỳ không có trong file.',
   'Ca làm việc từ 14 giờ trước ngày đầu (ca qua đêm). File có tên nhân viên — không đưa lên GitHub/nơi công khai.'
  ]
 };
 return {manifest,docs,rt};
}
const api={SCHEMA,VERSION,MAX_DAYS,SHARED,BY_DAY,CATALOG,E2_SUBS,FEATURES,physName,build};

return api;
})(host);

// unit_engine2_store_v5.js
const storeAPI=(function(root){
'use strict';
const E=policy, S=staffing;
// [v3-A] Bì của MỘT lần cân theo thư viện hiện tại. vessel(id) / pack(id) → dữ liệu doc hoặc null (hàm lấy do nơi gọi cấp: worker đọc
// từng doc, POS đọc bộ nhớ đệm). Trả số gam bì, hoặc null khi không xác định được (dụng cụ / biến thể không còn).
async function tareOf(w,{vessel,pack}){
 const vid=String(w?.vesselId||''),varId=String(w?.variantId||''),tare=(doc,id)=>{const v=(doc?.variants||[]).find(x=>x.id===id);return v&&E.finite(v.tareG)?Number(v.tareG):null;};
 const both=/^original:(.+)\+vessel:(.+)$/.exec(vid);
 if(both){
  const [p,v]=await Promise.all([pack(both[1]),vessel(both[2])]);if(!p||!v)return null;
  for(let i=varId.indexOf('+');i>0;i=varId.indexOf('+',i+1)){const a=tare(p,varId.slice(0,i)),b=tare(v,varId.slice(i+1));if(a!==null&&b!==null)return a+b;}
  return null;
 }
 const only=/^original:(.+)$/.exec(vid);
 if(only)return tare(await pack(only[1]),varId);
 return vid?tare(await vessel(vid),varId):null;
}
const tareSame=(a,b)=>a!==null&&E.finite(b)&&Math.abs(a-Number(b))<1e-9;
function create(opts){
 const store=E.storeId(opts.storeId),fs=opts.fstore,now=opts.now||Date.now;
 // Mặc định theo luật data_access (bảng dùng chung không hậu tố) — worker không có GieoData vẫn đúng ở quán ≠ gg01.
 if(opts.inventory?.storeId && opts.inventory.storeId!==store)throw conflict('Kho và dịch vụ khác điểm bán');
 const coll=opts.collection||(kind=>fs.collection(E.tableName(kind,store)));
 const base=coll('duty_digests').doc('_engine2'),sub=n=>base.collection(n),iso=()=>new Date(now()).toISOString();
 // Bao gói gốc là bảng DÙNG CHUNG (data_access: G) — không nằm trong E.SHARED nên không qua E.tableName (sẽ gắn hậu tố quán).
 const packColl=()=>opts.collection?opts.collection('ingredient_original_packs'):fs.collection('ingredient_original_packs_gieogieo');
 const docData=async ref=>{const s=await ref.get();return s.exists?s.data():null;};
 const tareLookups={vessel:id=>docData(coll('prep_vessels').doc(id)),pack:id=>docData(packColl().doc(id))};
 const error=m=>{const e=new Error(m);e.code='ENGINE2_RETRY';return e;};
 const data=s=>s.exists?{...s.data(),id:s.id}:null;
 const active=c=>c.enabled===true&&c.mode==='active'&&c.protocolVersion===1&&c.fleetConfirmed===true;
 function checkpointOf(c,point,to){
  const old=c.lastShiftWeigh,legacy=old&&old.op!==point?.operationId&&E.finite(old.weighed)&&old.op&&Number.isFinite(E.ms(old.at))?{id:'legacy_'+old.op,status:'valid',containerId:c.id,countedAt:old.at,quality:'legacy_recorded',sourcePath:coll('stock_containers').doc(c.id).path,sourceOp:old.op}:null;
  return [point,legacy].filter(p=>p&&E.ms(p.countedAt)>E.ms(c.openedAt)&&E.ms(p.countedAt)<E.ms(to)).sort((a,b)=>E.ms(b.countedAt)-E.ms(a.countedAt))[0]||null;
 }
 // [F1 12/11 — docs/KE_HOACH_FIX_TRU_KHO_HAO_HUT_12-11.md] Hao hụt (báo hết còn dư / hụt cân) mà Sổ lệch đã giải thích — bán khi chưa
 // có tem mở (no_open_tem) hoặc lỗi kết nối lúc trừ tem (rt_error, kho v22): phần đó KHÔNG phân bổ cho pha chế, không làm căn cứ nâng mức,
 // quan sát học của khoảng đó không dùng. CHỈ ĐỌC Sổ lệch (không đóng / sửa dòng nào — việc của quản lý / của kho khi mở tem).
 // Một truy vấn có giới hạn (itemId + status, chỉ mục đơn trường). Cửa sổ: từ mốc cân hợp lệ (nếu có) hoặc từ lúc mở tem − 3 ngày (bán
 // trước khi quét mở) tới lúc báo hết / cân. Một dòng Sổ lệch chỉ giải thích MỘT hồ sơ (hồ sơ khác đã dùng thì bỏ qua).
 const ANOMALY_KINDS=['no_open_tem','rt_error'],ANOMALY_PREOPEN_MS=3*E.DAY,anomalyLeft=a=>E.round(Math.abs(Number(a.qty)||0)-(Number(a.absorbedQty)||0));
 // Một dòng Sổ lệch chỉ giải thích một hồ sơ. Khi xem hai tem trong
 // cùng lượt, loại ngay dòng đã dành cho tem trước. Khi hai máy chạy
 // đồng thời, bảo vệ bằng đọc + ghi trên cùng tài liệu trong giao dịch.
 function anomalyIds(d) {
   return d && d.status!=='voided' ? d.explainedByAnomaly?.anomalyIds || [] : [];
 }
 async function prepareClaims(t,changes) {
   const writes=[];
   for(const [caseId,old,next] of changes) {
     const ids=new Set(anomalyIds(next));
     for(const id of new Set([...anomalyIds(old),...ids])) {
       const ref=sub('anomaly_claims').doc(id);
       const snap=await t.get(ref);
       const owner=snap.exists ? snap.data().caseId : null;
       if(ids.has(id) && owner && owner!==caseId) {
         throw error('Dòng Sổ lệch đã thuộc hồ sơ khác. Đọc lại trước khi phân bổ.');
       }
       if(ids.has(id) && !owner) writes.push(()=>t.set(ref,{storeId:store,caseId,at:iso()}));
       if(!ids.has(id) && owner===caseId) writes.push(()=>t.delete(ref));
     }
   }
   return ()=>writes.forEach(write=>write());
 }
 // Chặn việc dùng lại mã phiên cho một người hoặc số cân khác.
 function measurementProof(line,staff){
   return E.stable([staff?.id,line.businessDate,line.itemId,line.unit,line.densitySnapshot,
     line.units.map(u=>[u.id,u.code,u.openedAt,u.countedAt,u.baseline,u.baselineSig,u.weighed,u.weighings])]);
 }

 async function anomalyExplain(itemId,container,range,quantity,caseId,reserved,memo={}){
  if(!(Number(quantity)>0))return null;
  const lo=range.checkpointId?E.ms(range.from):E.ms(container.openedAt)-ANOMALY_PREOPEN_MS,hi=E.ms(range.to);
  const sn=await (memo.anomalies??=coll('stock_anomalies').where('itemId','==',itemId).where('status','==','open').limit(50).get());
  const rows=sn.docs.map(data).filter(a=>ANOMALY_KINDS.includes(a.kind)&&Number(a.qty)<0&&anomalyLeft(a)>0.005&&E.ms(a.createdAt)>=lo&&E.ms(a.createdAt)<=hi)
   .sort((a,b)=>E.ms(a.createdAt)-E.ms(b.createdAt)||String(a.id).localeCompare(String(b.id)));
  const use=[];let left=Number(quantity),total=0;
  for(const a of rows){
   if(left<=0.005)break;
   if(reserved?.has(a.id))continue;
   const other=await sub('cases').where('explainedByAnomaly.anomalyIds','array-contains',a.id).limit(5).get();
   if(other.docs.some(d=>d.id!==caseId&&d.data().status!=='voided'))continue;
   const take=Math.min(left,anomalyLeft(a));use.push(a);total+=take;left-=take;
  }
  return use.length?{qty:E.round(total),anomalyIds:use.map(a=>a.id),rows:use}:null;
 }
 // Áp phần đã giải thích lên quyết định: tổng lượng / tiền giữ nguyên (khớp dòng hao hụt gốc), phần giải thích nằm ở pending.
 function explainOutcome(result,ex){
  if(!ex||result.status==='voided'||['manual_source','spec_mismatch','waiting_sibling'].includes(result.basis))return result;
  const q=Number(result.quantity)||0,exQ=E.round(Math.min(q,ex.qty));if(!(exQ>0))return result;
  const rest=E.round(q-exQ),amount=result.amount===null||result.amount===undefined?null:Number(result.amount),exV=amount===null?null:rest>0.005?E.round(amount*exQ/q):amount;
  const tag={qty:exQ,anomalyIds:ex.anomalyIds,kinds:[...new Set(ex.rows.map(a=>a.kind))].sort()};
  if(rest<=0.005)return {...result,basis:'anomaly_explained',allocations:[],pending:{qty:q,value:amount},explainedByAnomaly:tag,control:null,actions:[],
   explanation:'Toàn bộ '+exQ+' '+(result.unit||'')+' đã có Sổ lệch giải thích (bán khi chưa có tem mở / lỗi kết nối lúc trừ tem) — cùng một lượng hàng, không phải hao hụt của pha chế. Không phân bổ, không nâng mức kiểm soát.'};
  const people=(result.allocations||[]).map(a=>a.employeeId),byId=new Map((result.allocations||[]).map(a=>[a.employeeId,a]));
  const qty=E.split(rest,people),money=amount===null?null:E.split(E.round(amount-exV),people);
  return {...result,allocations:qty.map((p,i)=>({...byId.get(p.employeeId),qty:p.value,value:money?money[i].value:null})),pending:{qty:exQ,value:exV},explainedByAnomaly:tag,
   explanation:result.explanation+' Trừ trước '+exQ+' '+(result.unit||'')+' đã có Sổ lệch giải thích (không phân bổ).'};
 }
 const auditOf=d=>E.audit(d).filter(f=>!(f==='NO_BARISTA_ALLOCATION'&&d.basis==='anomaly_explained'));
 // Việc của chính lượt cân: in_progress → done (VALID_RESULT). Việc khác cùng món được lượt cân này phủ → superseded (NEW_REVISION):
 // đặc tả 3.4 chỉ cho VALID_RESULT dẫn tới done.
 function finalOwn(status){return status==='in_progress'?{status:E.transition('task',status,'VALID_RESULT')}:['done','superseded','cancelled'].includes(status)?{}:{status:E.transition('task',status,'NEW_REVISION')};}
 function settle(t,docs,resultRef,cut){const closed=[];for(const w of docs){const st=w.data().status;if(E.ms(w.data().createdAt)>cut||['done','superseded','cancelled','in_progress'].includes(st))continue;t.set(w.ref,{status:E.transition('task',st,'NEW_REVISION'),pending:false,resultRef,updatedAt:iso()},{merge:true});closed.push(w.id);}return closed;}
 // [Cấp 3–6] Quan sát khoảng (đầu vào học, unit_engine2_learn_v1.js) — suy từ mốc đầu / cuối, KHÔNG đọc thêm sổ bán:
 // used = số đo đầu khoảng − sổ lúc mốc cuối; loss = sổ − số đo. Ghi cùng giao dịch với quyết định / mốc cân.
 function startPoint(c,point){
  if(point&&point.status==='valid'){const m=E.finite(point.counted)?Number(point.counted):point.quality==='legacy_recorded'&&E.finite(c.lastShiftWeigh?.weighed)?Number(c.lastShiftWeigh.weighed):null;if(m!==null)return {at:point.countedAt,measured:m,weighed:true,id:point.id};}
  return {at:typeof c.openedAt==='number'?new Date(c.openedAt).toISOString():c.openedAt,measured:Number(c.baseQty)||0,weighed:false,id:'open'};
 }
 function observation(c,start,end,extra){
  const used=Math.max(0,E.round(start.measured-end.book));
  return {schemaVersion:1,id:E.key(c.id,end.kind,end.at),storeId:store,itemId:c.itemId,unit:c.unit||'',containerId:c.id,from:start.at,fromPoint:start.id,at:end.at,day:new Date(E.ms(end.at)+7*3600000).toISOString().slice(0,10),
   used,loss:E.round(end.book-end.measured),book:end.book,measured:end.measured,nWeigh:(start.weighed?1:0)+(end.weighed?1:0),fromOpen:start.id==='open',cap:start.id==='open'?start.measured:null,receiveRefId:c.receiveRefId||null,verified:used>0,scored:false,...extra,createdAt:iso(),updatedAt:iso()};
 }
 const DIAG=['tare_check','density_proof','recipe_portion_weigh','scan_open_units','spec_confirm','reference_weigh','mixup_reweigh','mixup_group_weigh'];
 const MIX=['mixup_reweigh','mixup_group_weigh'];
 async function fence(t,guard){if(!guard)return;const s=await t.get(guard.ref);if(!s.exists||s.data().leaseToken!==guard.token||s.data().revision!==guard.revision)throw error('Lease hoặc phiên bản công việc đã thay đổi');}
 async function config(){const s=await base.get();return s.exists?s.data():{};}
 // Công bố danh sách món đang kiểm soát (root `controlledItemIds`) + tăng revision — POS đọc danh sách này cho mã mới mở / bàn giao /
 // cuối ngày và ACK theo revision. Một transaction; idempotent (chạy lại không đổi gì nếu đã đủ). Lượt học luôn đối chiếu để tự lành.
 async function publishControls(ids){
  const want=[...new Set(ids||[])];if(!want.length)return false;
  return fs.runTransaction(async t=>{
   const sn=await t.get(base),cur=sn.exists?sn.data():{},list=cur.controlledItemIds||[],add=want.filter(id=>!list.includes(id));
   if(!add.length)return false;
   const all=[...list,...add];if(all.length>500)throw error('Giới hạn danh sách control; chưa công bố vượt phạm vi');
   t.set(base,{controlledItemIds:all,revision:(cur.revision||0)+1,lastDecisionAt:iso()},{merge:true});return true;
  });
 }
 async function enqueue(kind,id,resumeCursor=false,onlyNew=false){
  if(!['finish','measurement','handover','bootstrap','reprice','recompute_shift','discover_shift','opened','prep_review','mixup_day','alert_review','sub_review'].includes(kind))throw Error('Engine2: loại việc không hợp lệ');
  // Việc đang có người xử lý: hẹn đúng lúc hết hạn giữ, kẻo chiếm chỗ của việc làm được trong lượt quét 30 việc (retryDue).
  const ref=sub('requests').doc(E.key(kind,id));
  return fs.runTransaction(async t=>{
   const [c,s]=await Promise.all([t.get(base),t.get(ref)]);const cfg=c.exists?c.data():{};
   if(onlyNew&&s.exists)return false;   // [v4-2] đã có trong hàng (POS tự xếp lúc gửi lượt cân) → không xếp lại
   if(!cfg.enabled){if(kind!=='measurement')return false;const accepted=await t.get(sub('measurements').doc(id));if(!accepted.exists||accepted.data().acceptedProtocol!==1)return false;}const old=s.exists?s.data():{};
   t.set(ref,{...old,cursor:resumeCursor?old.cursor||null:null,kind,sourceId:id,storeId:store,dirty:true,revision:(old.revision||0)+1,nextTryAt:Math.max(now(),old.leaseUntil||0),leaseUntil:old.leaseUntil||0,updatedAt:iso()});return ref.id;
  });
 }
 async function prices(itemId,day,source,item,memo={}){
  if(E.finite(source.totalCost)&&Number(source.totalCost)>=0)return {status:'known',amount:E.round(Math.abs(Number(source.totalCost))),method:'source_totalCost',sourceId:source.id};
  const s=await (memo.history??=coll('price_history').where('itemId','==',itemId).get());
  const rows=s.docs.map(data).filter(x=>x.effectiveFrom&&x.effectiveFrom<=day&&E.finite(x.price)&&Number(x.price)>=0).sort((a,b)=>String(a.effectiveFrom).localeCompare(String(b.effectiveFrom))||String(a.createdAt||'').localeCompare(String(b.createdAt||'')));
  if(rows.length){const p=rows.at(-1);return {status:'known',amount:E.round(-Number(source.qty)*Number(p.price)),method:'price_history',priceId:p.id,price:Number(p.price),effectiveFrom:p.effectiveFrom};}
  // A current price is useful information, never a silently invented historic price.
  return {status:'missing',amount:null,currentPrice:E.finite(item.costPerUnit)?Number(item.costPerUnit):null,method:'missing_effective_price'};
 }
 async function finish(id,guard){
  const sourceRef=coll('stock_transactions').doc(id),sn=await sourceRef.get(),source=data(sn);
  if(source&&!/^finish_.+_WASTE$/.test(id))return false;
  if(source&&!source.referenceId)throw error('Thiếu mã nguồn của lần báo hết');
  const caseRef=sub('cases').doc(E.key('finish',id)),previous=await caseRef.get();
  if(!source){if(previous.exists)throw error('Không đọc được dòng hao hụt gốc; giữ hồ sơ và thử lại');return false;}
  const cfg=await config();if(!cfg.enabled)return false;
  if(cfg.fromDate&&source.businessDate<cfg.fromDate)return false;
  const containerRef=coll('stock_containers').doc(source.referenceId),itemRef=coll('inventory_items').doc(source.itemId);
  const [ct,it]=await Promise.all([containerRef.get(),itemRef.get()]);const c=data(ct),item=data(it);
  if(!c||!item)throw error('Chưa đọc được tem/nguyên liệu của khoản hao hụt');
  if(source.type==='WASTE'&&!source.voided&&c.status!=='finished')throw error('Báo hết đang chốt; giữ việc và thử lại');
  const cpRef=sub('unit_checkpoints').doc(c.id),cpSn=await cpRef.get();
  const persistedPoint=cpSn.exists?cpSn.data():null;
  const cp=checkpointOf(c,persistedPoint,c.finishedAt);
  const range=E.interval(c,cp,c.finishedAt||source.createdAt);
  const shifts=await coll('employee_shifts').where('checkedInAt','>=',new Date(E.ms(range.from)-14*3600000).toISOString()).where('checkedInAt','<=',range.to).limit(501).get();
  if(shifts.docs.length>500)throw error('Khoảng ca vượt giới hạn một lượt; chưa tự chốt trách nhiệm');
  const shiftRows=shifts.docs.map(data),valuation=await prices(source.itemId,source.businessDate,{...source,id},item);
  // Luật sai quy cách (chủ quán 23/10): mã cùng loại cùng phiếu nhận — đọc khi báo hết còn dư đáng kể (≥ SPEC.minFrac), 1 truy vấn có giới hạn.
  const leftover=-Number(source.qty)||0,needLot=c.receiveRefId&&source.type==='WASTE'&&!source.voided&&Number(c.baseQty)>0;
  // Tổng hụt suốt đời = dư lúc báo hết + hụt đã ghi ở các lượt cân Engine 2 của chính mã (hồ sơ measurement còn hiệu lực).
  const measuredShort=async cid=>(await sub('cases').where('containerId','==',cid).limit(100).get()).docs.map(data).filter(k=>k.originKind==='measurement'&&k.status!=='voided').reduce((a,k)=>a+(Number(k.quantity)||0),0);
  const ownShort=needLot?leftover+await measuredShort(c.id):leftover;
  const lotNeeded=needLot&&ownShort/Number(c.baseQty)>=E.SPEC.minFrac,siblings=lotNeeded?await Promise.all((await coll('stock_containers').where('receiveRefId','==',c.receiveRefId).limit(51).get()).docs.map(data).filter(x=>x.itemId===c.itemId&&x.id!==c.id).map(async x=>({id:x.id,itemId:x.itemId,receiveRefId:x.receiveRefId,status:x.status,baseQty:x.baseQty,wasteBase:x.wasteBase,shortfall:x.status==='finished'?(Number(x.wasteBase)||0)+await measuredShort(x.id):null}))):[];
  const input={store,sourceId:id,source,container:c,shifts:shiftRows,checkpoint:cp,valuation,siblings};
  // Phiếu nhận THẬT (receiving_records) + kết quả đối chiếu nhãn bao (nếu đã làm) — chỉ đọc khi cần xét.
  let receipt,rejected=false;if(lotNeeded){const [rs,es]=await Promise.all([coll('receiving_records').doc(c.receiveRefId).get(),sub('evidence').doc(E.key('spec_confirm',c.receiveRefId,c.itemId)).get()]);receipt=rs.exists;
   const r=es.exists?es.data().result||{}:null;rejected=!!(r&&Number(r.recordedQty)>0&&Math.abs(Number(r.labelQty)-Number(r.recordedQty))/Number(r.recordedQty)<=0.02);}
  const specCheck=needLot?E.specCheck(c,ownShort,siblings,now(),lotNeeded?{receipt,rejected}:{}):null;
  // [F1] Phần hao hụt đã có Sổ lệch giải thích — đọc trước khi chốt (chỉ khi nguồn còn hiệu lực).
  const ex=source.type==='WASTE'&&!source.voided&&Number(source.qty)<0?await anomalyExplain(source.itemId,c,range,-Number(source.qty),caseRef.id):null;
  const result=explainOutcome(E.specOutcome(E.decision(input),specCheck),ex),groupKey=(result.allocations||[]).map(a=>a.employeeId).sort().join('+');
  if(['assigned_by_manager','manual'].includes(source.responsibility?.status)&&result.status!=='voided'){Object.assign(result,{decisionMode:'manual',basis:'manual_source',manualSource:source.responsibility,allocations:[],pending:{qty:result.quantity,value:result.amount},explanation:'Giữ nguyên quyết định tay trong chứng từ nguồn. Engine 2 không phân bổ lại hoặc tạo khoản thu thứ hai.'});delete result.explainedByAnomaly;}
  const faults=auditOf(result);if(faults.length)throw error('Tự kiểm toán: '+faults.join(', '));
  // Không có Sổ lệch giải thích → dấu vân tay y hệt trước (hồ sơ cũ không bị tính lại).
  const fpInput=result.explainedByAnomaly?{...input,anomaly:{qty:result.explainedByAnomaly.qty,ids:result.explainedByAnomaly.anomalyIds}}:input,anomalyRefs=result.explainedByAnomaly?ex.rows.map(a=>coll('stock_anomalies').doc(a.id)):[];
  const fingerprint=E.stable(specCheck&&specCheck.action!=='decide'||specCheck?.reason==='wait_timeout'?{input:fpInput,spec:specCheck.action+':'+specCheck.reason}:fpInput),controlRef=sub('controls').doc(source.itemId),taskRef=sub('tasks').doc(E.key('baseline',id));
  return fs.runTransaction(async t=>{
   await fence(t,guard);
   const refs=[base,sourceRef,containerRef,itemRef,cpRef,caseRef,controlRef,taskRef,...shifts.docs.map(s=>s.ref),...anomalyRefs,...(valuation.priceId?[coll('price_history').doc(valuation.priceId)]:[])];
   const snaps=await Promise.all(refs.map(r=>t.get(r)));const [cs,ss,cc,ii,pp,oldSn,ctlSn,taskSn]=snaps;
   const active=cs.exists?cs.data():{};if(!active.enabled)return false;
   if(E.stable(data(ss))!==E.stable(source)||E.stable(data(cc))!==E.stable(c)||E.stable(data(ii))!==E.stable(item)||E.stable(pp.exists?pp.data():null)!==E.stable(persistedPoint)||E.stable(snaps.slice(8,8+shiftRows.length).map(data))!==E.stable(shiftRows))throw error('Nguồn/ca vừa đổi; tính lại từ dữ liệu mới');
   if(E.stable([active.enabled,active.mode,active.fromDate,active.settingsRevision])!==E.stable([cfg.enabled,cfg.mode,cfg.fromDate,cfg.settingsRevision]))throw error('Thiết lập vừa đổi — tính lại theo phiên bản mới');
   if(anomalyRefs.length&&snaps.slice(8+shiftRows.length,8+shiftRows.length+anomalyRefs.length).some((a,i)=>!a.exists||a.data().status!=='open'||anomalyLeft(a.data())!==anomalyLeft(ex.rows[i])))throw error('Sổ lệch vừa đổi; tính lại');
   if(valuation.priceId){const p=snaps.at(-1);if(!p.exists||Number(p.data().price)!==valuation.price||p.data().effectiveFrom!==valuation.effectiveFrom)throw error('Giá vốn vừa đổi — tính lại');}
   const old=oldSn.exists?oldSn.data():null;if(old?.decisionMode==='manual'&&result.status!=='voided')return false;
   // Trạng thái hồ sơ đi qua bảng DAC_TA 3.2; hồ sơ đã gộp (superseded) / đang xem xét (review) không bị ghi đè.
   let flow;try{flow=E.caseFlow(old?.status,result.status==='voided'?'voided':result.status==='checking'?'checking':'decided');}catch(e){return false;}if(flow.hold)return false;
   const mode=active.mode==='active'&&active.protocolVersion===1&&active.fleetConfirmed===true?'active':'shadow';
   if(old?.fingerprint===fingerprint&&old.mode===mode)return false;
   const revision=(old?.revision||0)+1,at=iso(),decisionId=caseRef.id+'_'+revision;
   const d={...result,status:flow.status,statusEvents:flow.events,originKind:'finish',originId:id,containerId:c.id,itemName:c.itemName||item.name||source.itemId,storeId:store,itemId:source.itemId,id:caseRef.id,revision,decisionId,mode,fingerprint,updatedAt:at,createdAt:old?.createdAt||at};
   const commitClaims=await prepareClaims(t,[[caseRef.id,old,d]]);
   commitClaims();
   t.set(caseRef,d);t.set(sub('decisions').doc(decisionId),{...d,previousDecisionId:old?.decisionId||null});
   if(d.mode==='active'&&d.status!=='voided'&&!['spec_mismatch','waiting_sibling','anomaly_explained'].includes(d.basis)){
    const oldCtl=ctlSn.exists?ctlSn.data():{level:0,manualFloor:0};
    const control=E.control(oldCtl,'PHYSICAL_LOSS');
    t.set(controlRef,{...control,storeId:store,itemId:source.itemId,itemName:d.itemName,unit:d.unit,revision:(oldCtl.revision||0)+1,requirements:d.control.requirements,updatedAt:at,reasonCaseIds:[...new Set([...(oldCtl.reasonCaseIds||[]),caseRef.id])].slice(-20)});
    if(!taskSn.exists&&active.legacyWeighTasks===true)t.set(taskRef,{id:taskRef.id,storeId:store,itemId:source.itemId,itemName:d.itemName,caseId:caseRef.id,kind:'weigh_open_units',status:'queued',pending:true,assignment:'current_barista_group',createdAt:at,updatedAt:at,controlRevision:(oldCtl.revision||0)+1,revision:1});
    const ids=[...new Set([...(active.controlledItemIds||[]),source.itemId])];if(ids.length>500)throw error('Giới hạn danh sách control; chưa ghi hồ sơ vượt phạm vi');
    t.set(base,{controlledItemIds:ids,revision:(active.revision||0)+1,lastDecisionAt:at},{merge:true});
   }
   if(d.status==='voided'&&taskSn.exists&&!['done','cancelled','superseded'].includes(taskSn.data().status))t.set(taskRef,{status:E.transition('task',taskSn.data().status,'VALID_VOID'),pending:false,reason:'Nguồn hao hụt không còn hiệu lực',updatedAt:at},{merge:true});
   for(const sid of result.shiftIds||[])t.set(sub('shift_links').doc(sid).collection('cases').doc(caseRef.id),{sourceId:id});
   t.set(sub('item_links').doc(source.itemId).collection('cases').doc(caseRef.id),{kind:'finish',sourceId:id});
   t.set(sub('audits').doc(decisionId),{decisionId,storeId:store,at,issues:faults,quantity:d.quantity||0,sourceId:id,policyVersion:E.POLICY});
   // Quan sát báo hết (cả đối chiếu thử — dữ liệu học không đổi kho / trách nhiệm). Nguồn huỷ → quan sát không dùng để học.
   const ob=observation(c,startPoint(c,cp),{kind:'finish',at:c.finishedAt,book:Number(c.wasteBase)||0,measured:0,weighed:false},{sampling:'finish',groupKey,vesselIds:[],controlled:!!(ctlSn.exists&&ctlSn.data().level>=2),ctx:{fifoDebt:false,densityProven:Number(item.densityGPerMl)>0},decisionId,mode});
   if(d.status==='voided')Object.assign(ob,{verified:false,reason:'Nguồn hao hụt đã huỷ'});else if(d.explainedByAnomaly)Object.assign(ob,{verified:false,reason:'Có Sổ lệch chưa đối trừ'});t.set(sub('obs').doc(ob.id),ob);
   // Nghi sai quy cách → việc đối chiếu nhãn bao với phiếu nhận (không cân) cho pha chế đang ca.
   if(d.basis==='spec_mismatch'&&d.mode==='active')t.set(sub('tasks').doc(E.key('spec_confirm',c.receiveRefId,c.itemId)),{id:E.key('spec_confirm',c.receiveRefId,c.itemId),storeId:store,itemId:c.itemId,itemName:d.itemName,kind:'spec_confirm',status:'queued',pending:true,assignment:'current_barista_group',receiveRefId:c.receiveRefId,recordedQty:Number(c.baseQty),resolves:'spec',caseId:caseRef.id,reason:'Đối chiếu quy cách in trên bao với phiếu nhận — nghi nhập sai quy cách',createdAt:at,updatedAt:at,revision:1},{merge:true});
   return d;
  }).then(async d=>{
   // Mã này vừa báo hết → hồ sơ khác của CÙNG phiếu nhận đang chờ thì tính lại ngay (không đợi lượt ngày).
   if(c.receiveRefId&&!(specCheck&&specCheck.action==='wait')){const lot=E.lotKey(c),w=await sub('cases').where('waitLot','==',lot).limit(20).get().catch(()=>null);for(const x of (w?w.docs:[])){const o=x.data();if(o.status==='checking'&&o.originId&&o.originId!==id)await finish(o.originId).catch(()=>{});}}
   return d;
  });
 }
 // Lệch NL khi nấu mẻ BTP (dòng sổ needsReview do POS bật) — chủ quán 23/10: tự xử lý MỌI mức, chỉ từ ngày áp dụng
 // (cfg.fromDate) trở đi; tồn trước ngày áp dụng giữ nguyên. Lệch > 25% vẫn tự duyệt nhưng ghi rõ người chịu trách nhiệm +
 // mốc thời gian (báo cáo tháng) và tạo THÔNG BÁO ĐỂ BIẾT (fyi) — quản lý không phải thao tác. Chế độ thử: chỉ ghi hồ sơ.
 // [CHẶN NHẬP SAI 05/11 — chính sách prep_review_v2] Vụ trà ô long: nhập «còn 2» thay vì 20 → sổ ghi mất 18; lần cân sau
 // đếm ra 20 → khoản dư. Quán KHÔNG mất hàng: (1) dòng đã được xác minh «nhập sai» (entryErrorConfirmed, do POS / engine
 // đánh dấu) chỉ còn phần lệch THẬT (lệch − entryErrorQty) → hết lệch thì mức «entry_error», không theo dõi dồn, đóng thông
 // báo lệch lớn cũ; (2) dòng «sổ ghi thấp hơn thực tế» (cân trước mẻ ra nhiều hơn sổ / prep_surplus) quy cho NGƯỜI GHI LẦN
 // TRƯỚC, mức «entry_error_found» (không phải hao hụt, không theo dõi dồn); chế độ chạy thật thì đánh dấu dòng sổ của lần
 // ghi đó «đã xác minh nhập sai» nếu POS / engine chưa đánh dấu. Dòng đã duyệt chỉ được xét lại khi đã có hồ sơ Engine 2.
 const PREP_POLICY='prep_review_v2';
 const PREP_PREV_ROLE='người ghi lần trước — sổ ghi thấp hơn thực tế (nhập sai)';
 function prepEntryKind(id,tx){
  const k=(String(id).match(E.PREP_ROW)||[])[1];if(!k)return null;
  if(tx.entryErrorConfirmed===true)return 'confirmed';
  if(k==='surplus'||(k==='pre'&&(Number(tx.qty)||0)>0.005))return 'found';
  return null;
 }
 // Người ghi lần trước của dòng «sổ ghi thấp»: POS v2 ghi sẵn (responsibility.classification book_understated) → giữ;
 // dòng cũ (POS v1) lấy mốc fromCheckpoint; prep_surplus lấy lô dư nhiều nhất trong previousWeighers.
 function prepPrevRecord(id,tx){
  const k=(String(id).match(E.PREP_ROW)||[])[1];
  if(k==='pre'){
   if(tx.responsibility?.classification==='book_understated')return {...(tx.previousRecord||{}),employeeId:tx.responsibleEmployeeId||'',employeeName:tx.responsibleEmployeeName||'',unitId:tx.containerId||''};
   const cp=tx.fromCheckpoint||null;return cp?{stage:cp.stage||'',batchId:cp.batchId||'',at:cp.at||'',employeeId:cp.employeeId||'',employeeName:cp.employeeName||'',unitId:tx.containerId||''}:null;
  }
  if(k==='surplus'){const l=(Array.isArray(tx.previousWeighers)?tx.previousWeighers:[]).slice().sort((a,b)=>(Number(b.qty)||0)-(Number(a.qty)||0))[0];
   return l?{stage:l.stage||'',batchId:l.batchId||'',at:l.at||'',employeeId:l.employeeId||'',employeeName:l.employeeName||'',unitId:l.unitId||''}:null;}
  return null;
 }
 // Dòng sổ của lần ghi trước (txId cố định — cùng quy tắc POS pos_prep.v2 prepPriorRowIds).
 function prepPriorRowIds(prev,itemId){
  if(!prev)return [];
  if(prev.stage==='after'&&prev.batchId)return ['prep_after_'+prev.batchId+'_'+itemId,'prep_variance_'+prev.batchId+'_'+itemId];
  if(prev.stage==='before'&&prev.batchId&&prev.unitId)return ['prep_pre_'+prev.batchId+'_'+prev.unitId];
  if(prev.stage==='new_open'&&prev.batchId&&prev.unitId)return ['prep_new_'+prev.batchId+'_'+prev.unitId];
  if(prev.stage==='shift'&&prev.op&&prev.unitId)return [prev.op+'_'+prev.unitId];
  return [];
 }
 // Phân loại theo chính sách v2 (dùng chung cho kiểm toán — unit_engine2_audit_v1 tính lại độc lập cùng quy tắc).
 function prepPolicy(id,tx,unit){
  const raw=E.prepVariance(tx.needsReview===true?tx:{...tx,needsReview:true},unit);if(!raw)return null;
  const ee=prepEntryKind(id,tx);let v=raw,cls=E.prepReviewClass(raw),entryError=null;
  if(ee==='confirmed'){
   const q=Math.abs(Number(tx.entryErrorQty)||0),mag=Math.abs(raw.deviation),left=q>0?Math.max(0,mag-q):0,resid=E.round(Math.sign(raw.deviation)*left);
   const rv={...raw,deviation:resid,ratio:raw.base>0?left/raw.base:left>raw.abs?Infinity:0},rc=E.prepReviewClass(rv);
   entryError={kind:'confirmed',qty:q||mag,residual:resid,foundIn:tx.entryErrorFoundInBatch||'',correctedBy:tx.entryErrorCorrectedBy||'',correctedById:tx.entryErrorCorrectedById||''};
   if(rc.band==='within')cls={band:'entry_error',fyi:false,track:false,label:'Nhập sai số — lần cân sau đã xác minh, quán không mất hàng (không tính hao hụt)'};
   else{cls={...rc,label:'Nhập sai một phần (đã trừ '+E.round(q)+') — '+rc.label};v={...rv,deviation:raw.deviation};}
   v.effectiveDeviation=resid;
  }else if(ee==='found'){
   const prev=prepPrevRecord(id,tx);
   v={...raw,responsible:{employeeId:prev?.employeeId||'',employeeName:prev?.employeeName||'',role:PREP_PREV_ROLE,
    discoveredById:tx.responsibility?.discoveredById||tx.staffEmployeeId||'',discoveredByName:tx.responsibility?.discoveredByName||tx.staff||''}};
   entryError={kind:'found',qty:Math.abs(Number(tx.qty)||0),previous:prev};
   if(cls.band!=='within')cls={band:'entry_error_found',fyi:['large','very_large'].includes(cls.band)&&raw.kind==='pre'&&!tx.entryErrorAlertId,track:false,severity:'warning',
    label:'Sổ ghi thấp hơn thực tế — lần ghi trước nhập sai (quán không mất hàng); trách nhiệm: người ghi lần trước'};
  }
  return {v,cls,entryError};
 }
 async function prepReview(id,guard){
  const sourceRef=coll('stock_transactions').doc(id),tx=data(await sourceRef.get());
  if(!tx||!E.PREP_ROW.test(id)||tx.voided===true)return false;
  if(['assigned_by_manager','manual'].includes(tx.responsibility?.status))return false;
  // Dòng đã duyệt (needsReview false): chỉ xét lại theo chính sách nhập sai, và chỉ khi Engine 2 đã có hồ sơ của dòng đó.
  const review=tx.needsReview===true;if(!review&&!prepEntryKind(id,tx))return false;
  const caseRef=sub('prep_reviews').doc(E.key(id));
  if(!review&&!(await caseRef.get()).exists)return false;
  const cfg=await config();if(!cfg.enabled||!/^\d{4}-\d{2}-\d{2}$/.test(cfg.fromDate||'')||!(String(tx.businessDate||'')>=cfg.fromDate))return false;
  const item=data(await coll('inventory_items').doc(tx.itemId).get());if(!item)throw error('Chưa đọc được nguyên liệu của dòng lệch');
  const pol=prepPolicy(id,tx,item.unit);if(!pol)return false;const {v,cls,entryError}=pol;
  const batch=cls.fyi&&v.batchId?data(await coll('prep_batches').doc(v.batchId).get()):null;
  const fingerprint=E.stable({tx,unit:item.unit||'',policy:PREP_POLICY});
  const trackRef=cls.track?sub('prep_track').doc(E.key(v.responsible.employeeId||'_none',v.itemId,v.direction)):null;
  const alertRef=cls.fyi?coll('alerts').doc(E.key('e2_prep_var',v.key)):null;
  const pct=Number.isFinite(v.ratio)?Math.round(v.ratio*1000)/10:null,itemName=item.name||v.itemId,prepName=batch?.prepName||'';
  const what=entryError?.kind==='found'?'sổ ghi thấp hơn cân thực tế (lần ghi trước nhập sai)':v.basis==='book'?'sổ tồn lệch so với cân thực tế':v.direction==='over'?'dùng nhiều hơn định lượng':'dùng ít hơn định lượng';
  const plan=await fs.runTransaction(async t=>{
   await fence(t,guard);
   const [cs,ss,oldSn,tr,al]=await Promise.all([t.get(base),t.get(sourceRef),t.get(caseRef),trackRef?t.get(trackRef):null,alertRef?t.get(alertRef):null]);
   if(E.stable(data(ss))!==E.stable(tx))throw error('Dòng sổ vừa đổi; tính lại');
   const c=cs.exists?cs.data():{};if(!c.enabled)return null;
   if(E.stable([c.enabled,c.mode,c.fromDate,c.settingsRevision])!==E.stable([cfg.enabled,cfg.mode,cfg.fromDate,cfg.settingsRevision]))throw error('Thiết lập vừa đổi — tính lại theo phiên bản mới');
   const mode=active(c)?'active':'shadow',old=oldSn.exists?oldSn.data():null;
   if(old&&old.fingerprint===fingerprint&&old.mode===mode&&(mode==='shadow'||old.applied))return null;
   // Hồ sơ cũ đang theo dõi dồn ở chỗ khác (đổi người chịu / hết lệch) hoặc có thông báo lệch lớn không còn đúng → gỡ (chạy thật).
   const oldTrackId=old&&['moderate','large','very_large'].includes(old.band)?E.key(old.responsible?.employeeId||'_none',old.itemId,old.direction):null;
   const untrackRef=mode==='active'&&oldTrackId&&oldTrackId!==(trackRef?trackRef.id:null)?sub('prep_track').doc(oldTrackId):null;
   const closeRef=mode==='active'&&old?.fyiAlertId&&old.fyiAlertId!==(alertRef?alertRef.id:null)?coll('alerts').doc(old.fyiAlertId):null;
   const [ut,ca]=await Promise.all([untrackRef?t.get(untrackRef):null,closeRef?t.get(closeRef):null]);
   const at=old?.mode===mode&&old.at?old.at:iso();
   const d={id:caseRef.id,storeId:store,txId:id,policy:PREP_POLICY,mode,fingerprint,band:cls.band,label:cls.label,severity:cls.severity||null,fyi:cls.fyi,
    kind:v.kind,basis:v.basis,direction:v.direction,deviation:v.deviation,base:v.base,ratioPct:pct,unit:v.unit,itemId:v.itemId,itemName,batchId:v.batchId,prepName,
    responsible:v.responsible,businessDate:v.businessDate,applied:false,at,updatedAt:iso(),revision:(old?.revision||0)+1,
    ...(entryError?{entryError}:{}),...(v.effectiveDeviation!==undefined?{effectiveDeviation:v.effectiveDeviation}:{}),...(review?{}:{reReview:true}),
    ...(old&&(old.band!==cls.band||old.responsible?.employeeId!==v.responsible.employeeId)?{previous:{band:old.band||'',policy:old.policy||'',responsible:old.responsible||null,at:old.at||''}}:{})};
   if(ut&&ut.exists){const en=(Array.isArray(ut.data().entries)?ut.data().entries:[]).filter(e=>e&&e.txId!==id);t.set(untrackRef,{entries:en,updatedAt:iso()},{merge:true});}
   if(ca&&ca.exists&&ca.data().status==='new')t.set(closeRef,{status:'resolved',resolvedAt:at,resolvedBy:'engine2_auto',
    autoReview:{by:'engine2',policy:PREP_POLICY,band:cls.band,label:cls.label,txId:id,responsible:v.responsible,at}},{merge:true});
   let repeat=null;
   if(mode==='active'&&trackRef){
    const old2=tr.exists?tr.data():{},tk=E.prepTrack(old2.entries,v,cls,at);
    const due=tk.repeated&&(!old2.lastAlertAt||E.ms(at)-E.ms(old2.lastAlertAt)>E.PREP_REVIEW.repeatDays*E.DAY);
    t.set(trackRef,{storeId:store,employeeId:v.responsible.employeeId||'',employeeName:v.responsible.employeeName||'',itemId:v.itemId,itemName,direction:v.direction,entries:tk.entries,...(due?{lastAlertAt:at}:{}),updatedAt:iso()},{merge:true});
    if(due){repeat=coll('alerts').doc(E.key('e2_prep_repeat',trackRef.id,at.slice(0,10)));
     t.set(repeat,{type:'prep_variance_repeat',fyi:true,source:'engine2',severity:'warning',status:'new',businessDate:v.businessDate,createdAt:at,itemId:v.itemId,
      employeeId:v.responsible.employeeId||'',employeeName:v.responsible.employeeName||'',direction:v.direction,count:tk.entries.length,txIds:tk.entries.map(e=>e.txId),
      title:(v.responsible.employeeName||'Chưa rõ người')+' lệch '+itemName+' '+tk.entries.length+' mẻ trong '+E.PREP_REVIEW.repeatDays+' ngày ('+(v.direction==='over'?'cùng chiều thiếu / dùng nhiều':'cùng chiều thừa / dùng ít')+')',
      note:'Thông báo để biết — hệ thống đã tự duyệt từng mẻ và ghi vào báo cáo tháng. Lặp lại cùng chiều nên quản lý trao đổi với nhân viên hoặc xem lại định lượng; không cần thao tác trên hệ thống.'});}
   }
   if(mode==='active'&&alertRef&&!al.exists)t.set(alertRef,{type:entryError?.kind==='found'?'prep_entry_error':'prep_variance_large',fyi:true,source:'engine2',severity:cls.severity,status:'new',businessDate:v.businessDate,createdAt:at,
    itemId:v.itemId,batchId:v.batchId,txId:id,ratioPct:pct,deviation:v.deviation,base:v.base,unit:v.unit,direction:v.direction,band:cls.band,responsible:v.responsible,
    title:itemName+' '+what+' '+(pct===null?Math.abs(v.deviation)+' '+v.unit+' (không có định lượng)':pct+'%')+(prepName?' · mẻ '+prepName:''),
    note:cls.label+'. Hệ thống đã tự ghi nhận vào báo cáo tháng (mốc '+new Date(E.ms(at)+7*3600000).toISOString().slice(0,16).replace('T',' ')+' giờ VN) — người chịu trách nhiệm: '+(v.responsible.employeeName||'chưa rõ')+' ('+v.responsible.role+'). Thông báo để biết; quản lý yêu cầu nhân viên giải trình riêng, không cần thao tác trên hệ thống.'});
   d.fyiAlertId=alertRef?alertRef.id:null;d.repeatAlertId=repeat?repeat.id:null;
   t.set(caseRef,d);return d;
  });
  if(!plan||plan.mode!=='active')return plan;
  const inventory=opts.getInventory?await opts.getInventory(tx.itemId):opts.inventory;if(!inventory?.ledger?.autoReview)throw error('Chưa có inventory adapter (ledger.autoReview)');
  // «Sổ ghi thấp» lệch rõ (không trong sai số): đánh dấu dòng sổ của lần ghi trước «đã xác minh nhập sai» nếu chưa ai đánh dấu
  // (POS v1 / dòng prep_variance mà engine không đánh dấu). Đọc từng dòng trước — không ghi đè dấu đã có.
  let marked=[];
  if(entryError?.kind==='found'&&plan.band==='entry_error_found'&&inventory?.ledger?.annotate){
   for(const pid of prepPriorRowIds(entryError.previous,tx.itemId)){
    if(pid===id)continue;const pr=data(await coll('stock_transactions').doc(pid).get().catch(()=>null));
    if(!pr||pr.entryErrorConfirmed===true||pr.voided===true)continue;
    const ok=await inventory.ledger.annotate(pid,{entryErrorConfirmed:true,entryErrorQty:entryError.qty,entryErrorFoundInBatch:tx.referenceId||'',
     entryErrorCorrectedBy:plan.responsible.discoveredByName||'',entryErrorCorrectedById:plan.responsible.discoveredById||'',entryErrorAt:plan.at}).then(()=>true,()=>false);
    if(ok)marked.push(pid);
   }
  }
  if(!review){await caseRef.set({applied:true,appliedResult:'policy_update',appliedAt:iso(),...(marked.length?{markedPrior:marked}:{})},{merge:true});
   return {...plan,applied:true,appliedResult:'policy_update',markedPrior:marked};}
  const autoReview={by:'engine2',policy:plan.policy,band:plan.band,label:plan.label,ratioPct:plan.ratioPct,deviation:plan.deviation,base:plan.base,unit:plan.unit,basis:plan.basis,direction:plan.direction,
   responsible:plan.responsible,at:plan.at,caseId:plan.id,fyiAlertId:plan.fyiAlertId};
  const ok=await inventory.ledger.autoReview(id,{needsReview:false,reviewedAt:plan.at,reviewedBy:'engine2_auto',autoReview});
  await caseRef.set({applied:true,appliedResult:ok?'reviewed':'skipped_source_changed',appliedAt:iso(),...(marked.length?{markedPrior:marked}:{})},{merge:true});
  return {...plan,applied:true,appliedResult:ok?'reviewed':'skipped_source_changed',markedPrior:marked};
 }
 // Quét dòng còn chờ duyệt từ ngày áp dụng (lượt ngày + khởi động) — bù trigger bị lỡ. 1 truy vấn một trường, có giới hạn.
 async function sweepPrepReview(cfg0){
  const cfg=cfg0||await config();if(!cfg.enabled||!/^\d{4}-\d{2}-\d{2}$/.test(cfg.fromDate||''))return 0;
  const s=await coll('stock_transactions').where('needsReview','==',true).limit(200).get();let n=0;
  for(const d of s.docs)if(E.PREP_ROW.test(d.id)&&String(d.data().businessDate||'')>=cfg.fromDate&&d.data().voided!==true){await enqueue('prep_review',d.id);n++;}
  // [v2 — nhập sai] MỘT lần cho mỗi phiên bản chính sách (mốc models/prep_policy): xét lại hồ sơ cũ có thể đổi — dòng «sổ ghi
  // thấp» (pre / surplus) và dòng đã được đánh dấu nhập sai. Sau đó chỉ trigger (needsReview / entryErrorConfirmed đổi) lo.
  const mref=sub('models').doc('prep_policy'),m=await mref.get();
  if(!m.exists||m.data().version!==PREP_POLICY){
   const ids=new Set();
   const [a,b]=await Promise.all([sub('prep_reviews').where('kind','in',['pre','surplus']).limit(500).get(),
    coll('stock_transactions').where('entryErrorConfirmed','==',true).limit(500).get()]);
   for(const d of a.docs){const x=d.data();if(x.policy!==PREP_POLICY&&x.txId)ids.add(x.txId);}
   for(const d of b.docs)if(E.PREP_ROW.test(d.id)&&String(d.data().businessDate||'')>=cfg.fromDate)ids.add(d.id);
   for(const id of ids){await enqueue('prep_review',id);n++;}
   await mref.set({version:PREP_POLICY,at:iso(),queued:ids.size},{merge:true});
  }
  return n;
 }
 // ── Pha nhầm trong NHÓM DỄ NHẦM (chủ quán 23/10, docs/KE_HOACH_PHA_NHAM_NHOM.md P3–P4) ──
 // Chạy theo NGÀY sau khi đếm BTP / cân NL cuối ngày tạo vụ lệch (duty_cases). Chỉ ghép trong nhóm chủ quán khai báo
 // (nhomDeNham). Kết quả là SỰ CỐ CHẤT LƯỢNG (mixups), không phải hao hụt: phần ghép khớp rút khỏi phân bổ (duty.markMixup);
 // trách nhiệm ghi cho ca / nhóm pha chế trong ngày — KHÔNG xác định được bill. Không thêm thao tác lúc bán: chỉ việc cân lại
 // lúc mở ca kế tiếp (loại «nhập nhầm ô») và cân nhóm lúc bàn giao cho đúng nhân viên có ca trong ngày sự cố.
 const dayAdd=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*E.DAY).toISOString().slice(0,10);
 const vnDay=ms=>new Date(ms+7*3600000).toISOString().slice(0,10);
 async function dutyEngine(itemHint){if(opts.getEngine)return opts.getEngine();if(opts.inventory)return opts.inventory;if(opts.getInventory)return opts.getInventory(itemHint);throw error('Chưa có inventory adapter');}
 function salesOf(rows,from,to){
  const by={},prod=[];
  for(const t of rows){const ty=String(t.type||'').toUpperCase(),q=Number(t.qty)||0,at=E.ms(t.createdAt);
   if(ty==='PRODUCTION'&&q>0){prod.push(q);continue;}
   if(t.prepRecon||t.substitutionFor||/^prep_/.test(String(t.id||'')))continue;   // NL dùng nấu mẻ / dùng bù — không phải bán
   const sale=ty==='CONSUMPTION',rev=ty==='ADJUSTMENT'&&t.reversal===true;if(!sale&&!rev)continue;
   if(from&&Number.isFinite(at)&&(at<=E.ms(from)||at>E.ms(to)))continue;
   const k=t.referenceId||t.id,o=(by[k]=by[k]||{refId:k,qty:0,at:null});o.qty+=-q;if(sale&&t.createdAt)o.at=t.createdAt;}
  const events=Object.values(by).filter(e=>e.qty>0.0001);
  return {events,sold:E.round(events.reduce((a,e)=>a+e.qty,0)),portion:E.mixPortion(events),production:prod};
 }
 async function fyiOnce(t,ref,doc){const sn=await t.get(ref);return ()=>{if(!sn.exists)t.set(ref,{fyi:true,source:'engine2',status:'new',createdAt:iso(),...doc});};}
 async function mixupDay(day,guard){
  const cfg=await config();if(!cfg.enabled||!/^\d{4}-\d{2}-\d{2}$/.test(day||'')||!/^\d{4}-\d{2}-\d{2}$/.test(cfg.fromDate||'')||day<cfg.fromDate)return null;
  const [ps,is]=await Promise.all([coll('prep_items').where('nhomDeNham','>','').limit(300).get(),coll('inventory_items').where('nhomDeNham','>','').limit(300).get()]);
  const cat=new Map();
  for(const d of ps.docs){const x=d.data();if(x.active!==false&&E.groupKey(x.nhomDeNham))cat.set(d.id,{id:d.id,kind:'prep',name:x.name||d.id,unit:x.unit||'',group:String(x.nhomDeNham).trim()});}
  for(const d of is.docs){const x=d.data();if(x.active!==false&&E.groupKey(x.nhomDeNham))cat.set(d.id,{id:d.id,kind:'item',name:x.name||d.id,unit:x.unit||'',group:String(x.nhomDeNham).trim()});}
  const size={};for(const m of cat.values())size[E.groupKey(m.group)]=(size[E.groupKey(m.group)]||0)+1;
  for(const [id,m] of cat)if(size[E.groupKey(m.group)]<2)cat.delete(id);
  if(!cat.size)return {day,pairs:0,reason:'no_groups'};
  const cs=await coll('duty_cases').where('businessDate','==',day).limit(501).get();if(cs.docs.length>500)throw error('Quá nhiều vụ lệch trong ngày; chưa xét pha nhầm');
  const varOf=new Map();
  for(const d of cs.docs){const c=d.data();if(!cat.has(c.prepId)||c.status==='voided')continue;const o=varOf.get(c.prepId)||{variance:0,cases:[],from:null,to:null};
   // Phần đã xác nhận DÙNG THAY hợp lệ (BTP âm, pool kind substitution) không phải lệch — trừ ra trước khi ghép pha nhầm.
   const subQ=(c.pool||[]).filter(x=>x.kind==='substitution').reduce((a,x)=>a+(Number(x.qty)||0),0);
   o.variance=E.round(o.variance+(Number(c.variance)||0)-subQ);o.cases.push({id:d.id,variance:Number(c.variance)||0});
   if(c.interval?.from&&(!o.from||E.ms(c.interval.from)<E.ms(o.from)))o.from=c.interval.from;if(c.interval?.to&&(!o.to||E.ms(c.interval.to)>E.ms(o.to)))o.to=c.interval.to;varOf.set(c.prepId,o);}
  const hot=new Set();
  for(const g of new Set([...cat.values()].map(m=>E.groupKey(m.group)))){const ms=[...cat.values()].filter(m=>E.groupKey(m.group)===g),v=ms.map(m=>varOf.get(m.id)?.variance||0);
   if(v.some(x=>x>=E.MIXUP.minQty)&&v.some(x=>-x>=E.MIXUP.minQty))ms.forEach(m=>hot.add(m.id));}
  const members=[],salesById={};
  for(const id of hot){const m=cat.get(id),o=varOf.get(id)||{variance:0,cases:[]};
   const q=m.kind==='prep'?coll('prep_transactions').where('prepId','==',id):coll('stock_transactions').where('itemId','==',id);
   const rows=(await q.where('businessDate','==',day).limit(1001).get()).docs.map(data);
   const kho=await dutyEngine(id).catch(()=>null);if(kho?.sale?.on){const co=new Set(rows.map(r=>r.referenceId).filter(Boolean));rows.push(...(await kho.sale.rows(m.kind==='prep'?{prepId:id,day}:{itemId:id,day})).filter(r=>!co.has(r.referenceId)));}   // [E3-BÁN] không tính trùng dòng sổ
   if(rows.length>3000)throw error('Quá nhiều dòng sổ trong ngày; chưa xét pha nhầm');
   const sl=salesOf(rows,o.from,o.to);salesById[id]=sl;
   // Độ nhiễu đếm của chính món: |lệch| các ngày trước (≤ 30 ngày) — lệch phải bất thường so với nhiễu mới xét ghép.
   const past=(await coll('duty_cases').where('prepId','==',id).limit(120).get()).docs.map(x=>x.data()).filter(c=>c.businessDate&&c.businessDate<day&&c.businessDate>=dayAdd(day,-E.MIXUP.noiseDays)&&c.status!=='voided');
   const byDay={};for(const c of past)byDay[c.businessDate]=(byDay[c.businessDate]||0)+(Number(c.variance)||0);
   members.push({...m,variance:o.variance,sold:sl.sold,portion:sl.portion,noise:E.mixNoise(Object.values(byDay)),production:m.kind==='prep'?sl.production:[],cases:o.cases});}
  const prev=(await sub('mixups').where('day','==',dayAdd(day,-1)).limit(50).get()).docs.map(data).filter(x=>x.outcome==='entry_error');
  const r=E.mixMatch(members,{entryErrors:prev});
  const shifts=(await coll('employee_shifts').where('businessDate','==',day).limit(200).get()).docs.map(data).filter(E.isBarista);
  const staffRows=[...new Map(shifts.filter(x=>x.employeeId).map(x=>[x.employeeId,{id:x.employeeId,name:x.employeeName||x.employeeId}])).values()].sort((a,b)=>a.id.localeCompare(b.id));
  const found=[...r.pairs,...r.reversed],keep=new Set();
  const results=[];
  for(const p of found){
   const X=cat.get(p.surplusId),Y=cat.get(p.shortageId),id=E.key('mixup',day,p.surplusId,p.shortageId);keep.add(id);
   const candidates=(salesById[p.surplusId]?.events||[]).map(e=>({ref:e.refId,at:e.at||null})).sort((a,b)=>String(a.at).localeCompare(String(b.at))).slice(0,200);
   const doc={id,storeId:store,day,group:X.group,surplusId:X.id,surplusName:X.name,surplusKind:X.kind,shortageId:Y.id,shortageName:Y.name,shortageKind:Y.kind,unit:X.unit||Y.unit,
    k:p.k,qty:p.qty,surplus:p.surplus,shortage:p.shortage,err:p.err,noise:{surplus:members.find(m=>m.id===X.id)?.noise||0,shortage:members.find(m=>m.id===Y.id)?.noise||0},hypothesis:p.hypothesis,batchItemId:p.batchItemId||null,reverseOf:p.reverseOf||null,
    caseIds:{surplus:(members.find(m=>m.id===X.id)?.cases||[]).map(c=>c.id),shortage:(members.find(m=>m.id===Y.id)?.cases||[]).map(c=>c.id)},
    candidateBills:candidates,candidateCount:(salesById[p.surplusId]?.events||[]).length,staff:staffRows,
    responsibility:{basis:'shift_group',note:'Không xác định được bill / người — ghi cho ca / nhóm pha chế trong ngày'}};
   const fingerprint=E.stable(doc),ref=sub('mixups').doc(id),taskRef=sub('tasks').doc(E.key('mixup_reweigh',id));
   const res=await fs.runTransaction(async t=>{
    await fence(t,guard);const [c,old]=await Promise.all([t.get(base),t.get(ref)]);const cf=c.exists?c.data():{};if(!cf.enabled)return null;
    const mode=active(cf)?'active':'shadow',o=old.exists?old.data():null;
    if(o&&(o.fingerprint===fingerprint&&o.mode===mode||o.status==='closed'))return null;   // đã kết luận thì không mở lại
    const at=iso(),checking=p.hypothesis==='mixup';
    const d={...doc,fingerprint,mode,status:checking?'checking':'closed',outcome:checking?null:p.hypothesis,createdAt:o?.createdAt||at,updatedAt:at,revision:(o?.revision||0)+1,pooled:o?.pooled||false};
    if(checking&&mode==='active'){d.reweighTaskId=taskRef.id;
     t.set(taskRef,{id:taskRef.id,storeId:store,kind:'mixup_reweigh',itemId:X.id,itemName:X.name+' · '+Y.name,incidentId:id,status:'queued',pending:true,assignment:'opening',
      items:[{id:X.id,kind:X.kind,name:X.name,unit:X.unit,role:'surplus'},{id:Y.id,kind:Y.kind,name:Y.name,unit:Y.unit,role:'shortage'}],
      reason:'Cân lại 2 món lúc mở ca, TRƯỚC khi bán — hệ thống kiểm tra cuối ngày '+day+' có nhập nhầm ô hay không',businessDate:dayAdd(day,1),createdAt:at,updatedAt:at,revision:1},{merge:true});
     t.set(base,{revision:(cf.revision||0)+1,lastTaskAt:at},{merge:true});}
    if(!checking&&mode==='active'&&p.hypothesis==='batch_mislabel'){const add=await fyiOnce(t,coll('alerts').doc(E.key('e2_mixup',id)),{type:'mixup_batch_mislabel',severity:'warning',businessDate:day,
     title:'Nghi ghi nhầm loại mẻ: '+X.name+' dư '+p.surplus+' – '+Y.name+' thiếu '+p.shortage+' '+(X.unit||''),note:'Lượng lệch ≈ cỡ một mẻ nấu trong ngày. Không phải hao hụt, không ảnh hưởng khách. Thông báo để biết.'});add();}
    t.set(ref,d);return d;
   });
   if(res)results.push(res);
  }
  // Lượt trước của cùng ngày (khi chưa đủ dữ liệu đếm) ghép khác → bỏ hồ sơ cũ còn đang chờ.
  const olds=(await sub('mixups').where('day','==',day).limit(50).get()).docs;
  for(const o of olds)if(!keep.has(o.id)&&o.data().status==='checking')await fs.runTransaction(async t=>{const sn=await t.get(o.ref);if(!sn.exists||sn.data().status!=='checking')return;
   const tr=sub('tasks').doc(E.key('mixup_reweigh',o.id)),ts=await t.get(tr);t.set(o.ref,{status:'superseded',updatedAt:iso()},{merge:true});
   if(ts.exists&&!['done','cancelled','superseded'].includes(ts.data().status))t.set(tr,{status:E.transition('task',ts.data().status,'NEW_REVISION'),pending:false,updatedAt:iso()},{merge:true});});
  for(const a of r.ambiguous){const id=E.key('mixup',day,'ambiguous',E.groupKey(a.group));
   await sub('mixups').doc(id).set({id,storeId:store,day,group:a.group,status:'closed',outcome:'ambiguous',options:a.options,staff:staffRows,updatedAt:iso()},{merge:true});}
  // Phần đã ghép không chia hao hụt cá nhân (chỉ chế độ chạy thật).
  const all=(await sub('mixups').where('day','==',day).limit(50).get()).docs.map(data).filter(x=>x.mode==='active'&&!x.pooled&&['checking','closed'].includes(x.status)&&x.surplusId);
  for(const x of all){const eng=await dutyEngine(x.surplusKind==='item'?x.surplusId:x.shortageKind==='item'?x.shortageId:x.surplusId);
   for(const cid of [...(x.caseIds?.surplus||[]),...(x.caseIds?.shortage||[])])await eng.duty.markMixup(cid,{qty:x.qty,mixupId:x.id,reason:x.hypothesis==='batch_mislabel'?'ghi_nham_loai_me':x.hypothesis==='entry_error_reverse'?'nhap_nham_o_tu_dung_lai':'nghi_pha_nham'});
   await sub('mixups').doc(x.id).set({pooled:true,pooledAt:iso()},{merge:true});}
  return {day,pairs:results.length,ambiguous:r.ambiguous.length};
 }
 async function mixupWatchUpsert(t,inc,at){
  const ref=sub('mixup_watch').doc(E.key(E.groupKey(inc.group))),sn=await t.get(ref),o=sn.exists?sn.data():{};
  const items=[];const seen=new Set();for(const x of [...(o.items||[]),{id:inc.surplusId,kind:inc.surplusKind,name:inc.surplusName,unit:inc.unit},{id:inc.shortageId,kind:inc.shortageKind,name:inc.shortageName,unit:inc.unit}])if(!seen.has(x.id)){seen.add(x.id);items.push(x);}
  const emp=new Map((o.active?o.staff||[]:[]).map(s=>[s.id,s]));for(const s of inc.staff||[])emp.set(s.id,s);
  return ()=>t.set(ref,{id:ref.id,storeId:store,group:inc.group,items,staff:[...emp.values()],employeeIds:[...emp.keys()],active:true,from:inc.day,until:dayAdd(inc.day,E.MIXUP.watchDays),
   clean:0,needed:E.MIXUP.watchCleanNeeded,incidentIds:[...new Set([...(o.active?o.incidentIds||[]:[]),inc.id])].slice(-20),updatedAt:at});
 }
 async function mixupEvidence(taskId){
  const task=data(await sub('tasks').doc(taskId).get()),ev=data(await sub('evidence').doc(taskId).get());if(!task||!ev)return null;const r=ev.result||{};
  if(task.kind==='mixup_reweigh'){const ref=sub('mixups').doc(task.incidentId);
   return fs.runTransaction(async t=>{const sn=await t.get(ref);if(!sn.exists||sn.data().status!=='checking')return null;const inc=sn.data();
    const out=E.mixReweigh(inc,{surplusCounted:r.counts[inc.surplusId],surplusBook:r.books[inc.surplusId],shortageCounted:r.counts[inc.shortageId],shortageBook:r.books[inc.shortageId]});
    const at=iso(),wrong=out.outcome!=='entry_error';
    const add=await fyiOnce(t,coll('alerts').doc(E.key('e2_mixup',inc.id)),wrong?{type:'mixup_suspected',severity:out.outcome==='suspected_wrong_drink'?'danger':'warning',businessDate:inc.day,
      title:(out.outcome==='suspected_wrong_drink'?'Nghi pha sai món: ':'Nghi pha sai món hoặc nhập nhầm ô: ')+'~'+inc.k+' ly '+inc.surplusName+' có thể đã pha bằng '+inc.shortageName+' ngày '+inc.day,
      note:'Không xác định được bill: '+inc.candidateCount+' bill có '+inc.surplusName+' trong ngày. Ca / nhóm pha chế: '+(inc.staff||[]).map(s=>s.name).join(', ')+'. Phần lệch '+inc.qty+' '+(inc.unit||'')+' không tính hao hụt. Những ngày tới, nhân viên có ca hôm đó sẽ cân nhóm «'+inc.group+'» lúc bàn giao. Thông báo để biết.',
      incidentId:inc.id,group:inc.group}
     :{type:'mixup_entry_error',severity:'warning',businessDate:inc.day,title:'Nhập nhầm ô khi đếm cuối ngày '+inc.day+': '+inc.surplusName+' ↔ '+inc.shortageName,
      note:'Cân lại lúc mở ca cho thấy số của hai món bị ghi lẫn. Khách không bị ảnh hưởng; sổ tự đúng lại ở lần đếm tối nay. Thông báo để biết (lỗi nhập liệu).',incidentId:inc.id});
    const watch=wrong?await mixupWatchUpsert(t,inc,at):null;
    t.set(ref,{status:'closed',outcome:out.outcome,reweigh:{...out,evidenceTaskId:taskId,byEmployeeId:ev.byEmployeeId,at:ev.at},closedAt:at,updatedAt:at},{merge:true});
    if(inc.mode==='active'){add();if(watch)watch();}
    return out;});
  }
  if(task.kind==='mixup_group_weigh'){const ref=sub('mixup_watch').doc(task.watchId);
   return fs.runTransaction(async t=>{const sn=await t.get(ref);if(!sn.exists||!sn.data().active)return null;const w=sn.data(),at=iso();
    const d=(task.items||[]).map(x=>({id:x.id,name:x.name,delta:E.round(Number(r.counts[x.id])-Number(r.books[x.id]))}));
    const S=d.filter(x=>x.delta>=E.MIXUP.minQty),T=d.filter(x=>-x.delta>=E.MIXUP.minQty);
    const hit=S.flatMap(a=>T.map(b=>({a,b}))).find(({a,b})=>Math.abs(a.delta+b.delta)<=E.mixTol(Math.max(a.delta,-b.delta)));
    const log=[...(w.log||[]),{taskId,shiftId:task.shiftId||null,employeeId:ev.byEmployeeId,at:ev.at,deltas:d,repeat:!!hit}].slice(-30);
    if(hit){const add=await fyiOnce(t,coll('alerts').doc(E.key('e2_mixup_repeat',w.id,task.shiftId||taskId)),{type:'mixup_repeat',severity:'danger',businessDate:vnDay(now()),group:w.group,employeeId:ev.byEmployeeId,
      title:'Lặp lại nghi pha nhầm nhóm «'+w.group+'»: '+hit.a.name+' dư '+hit.a.delta+' – '+hit.b.name+' thiếu '+(-hit.b.delta)+' lúc bàn giao ca',
      note:'Cân bàn giao của nhân viên có ca trong ngày sự cố trước. Thông báo để biết; quản lý trao đổi riêng.'});add();
     t.set(ref,{log,clean:0,until:dayAdd(vnDay(now()),E.MIXUP.watchDays),repeats:(w.repeats||0)+1,updatedAt:at},{merge:true});}
    else{const clean=(w.clean||0)+1;t.set(ref,{log,clean,active:clean<(w.needed||E.MIXUP.watchCleanNeeded),updatedAt:at,...(clean>=(w.needed||E.MIXUP.watchCleanNeeded)?{closedAt:at,closedReason:'clean'}:{})},{merge:true});}
    return {repeat:!!hit};});
  }
  return null;
 }
 // Nhân viên có ca trong ngày sự cố check-in (ngày sau) → việc cân nhóm lúc bàn giao, giao ĐÍCH DANH người đó; nhân viên khác không.
 async function mixupHandover(shiftId,shift,guard){
  if(!shift?.employeeId||!shift.checkedInAt||shift.checkedOutAt)return;
  const day=shift.businessDate||vnDay(E.ms(shift.checkedInAt));
  const ws=await sub('mixup_watch').where('employeeIds','array-contains',shift.employeeId).limit(20).get();
  for(const w of ws.docs){const wd=w.data();if(!wd.active||day<=wd.from||day>wd.until)continue;
   const ref=sub('tasks').doc(E.key('mixup_group_weigh',w.id,shiftId));
   await fs.runTransaction(async t=>{await fence(t,guard);const [c,old]=await Promise.all([t.get(base),t.get(ref)]);if(!c.exists||!active(c.data())||old.exists)return;const at=iso();
    t.set(ref,{id:ref.id,storeId:store,kind:'mixup_group_weigh',itemId:(wd.items[0]||{}).id||'',itemName:'Nhóm «'+wd.group+'»',items:wd.items,watchId:w.id,shiftId,
     assigneeIds:[shift.employeeId],assigneeName:shift.employeeName||'',assignment:'assigned_employee',status:'queued',pending:true,businessDate:day,
     reason:'Cân các món nhóm dễ nhầm lúc bàn giao ca (ngoài giờ bán) — chỉ nhân viên có ca trong ngày xảy ra sự cố',createdAt:at,updatedAt:at,revision:1});
    t.set(base,{revision:(c.data().revision||0)+1,lastTaskAt:at},{merge:true});});
  }
 }
 // Lượt ngày: chưa cân lại sau 36 giờ → kết luận ở mức «nghi» (không phân biệt được với nhập nhầm ô), báo để biết; hết hạn theo dõi → đóng.
 async function mixupSweep(cfg0){
  const cfg=cfg0||await config();if(!cfg.enabled)return 0;let n=0;
  for(const d of (await sub('mixups').where('status','==','checking').limit(50).get()).docs){const inc=d.data();if(now()-E.ms(inc.createdAt)<36*3600000)continue;
   await fs.runTransaction(async t=>{const sn=await t.get(d.ref);if(!sn.exists||sn.data().status!=='checking')return;const at=iso();
    const add=await fyiOnce(t,coll('alerts').doc(E.key('e2_mixup',inc.id)),{type:'mixup_suspected',severity:'warning',businessDate:inc.day,incidentId:inc.id,group:inc.group,
     title:'Nghi pha sai món hoặc nhập nhầm ô: ~'+inc.k+' ly '+inc.surplusName+' / '+inc.shortageName+' ngày '+inc.day+' (chưa cân lại lúc mở ca)',
     note:'Không cân lại nên không loại được nhập nhầm ô. '+inc.candidateCount+' bill có '+inc.surplusName+' trong ngày; không xác định được bill. Thông báo để biết.'});
    const watch=await mixupWatchUpsert(t,inc,at),tr=sub('tasks').doc(E.key('mixup_reweigh',inc.id)),ts=await t.get(tr);
    t.set(d.ref,{status:'closed',outcome:'reweigh_missed',closedAt:at,updatedAt:at},{merge:true});
    if(inc.mode==='active'){add();watch();}
    if(ts.exists&&!['done','cancelled','superseded'].includes(ts.data().status))t.set(tr,{status:'cancelled',pending:false,reason:'Quá hạn cân lại',updatedAt:at},{merge:true});});n++;}
  for(const d of (await sub('mixup_watch').where('active','==',true).limit(50).get()).docs)if(vnDay(now())>d.data().until)await d.ref.set({active:false,closedAt:iso(),closedReason:'expired'},{merge:true});
  return n;
 }
 // ── Thông báo lệch đếm cuối ngày (prep_count_variance / duty_case) — chủ quán 23/10: quản lý không phải xử lý thông báo
 // từ ngày áp dụng. Chờ vụ lệch Unit Engine chốt (không còn chờ cân lại / tranh chấp) rồi: ≤ 25% → đóng thông báo kèm căn cứ;
 // > 25% (và mọi «Lệch lớn») → giữ làm THÔNG BÁO ĐỂ BIẾT. Không đổi vụ lệch / phân bổ. Chế độ thử: chỉ ghi hồ sơ.
 // handover_variance (đếm giao ca NL, đã đếm lại 2 lần ở POS — không có vụ lệch): so với số chốt ca trước.
 // shift_weigh_large_deviation (cân cuối ca theo mã lệch nhiều): vụ lệch NL của lượt cân → luôn để biết như «Lệch lớn».
 const ALERT_TYPES=['prep_count_variance','duty_case','handover_variance','shift_weigh_large_deviation'],CASE_FINAL=['auto','closed_pool','no_checkpoint','manual'];
 async function alertReview(id,guard){
  const ref=coll('alerts').doc(id),a=data(await ref.get());
  if(!a||!ALERT_TYPES.includes(a.type)||a.status!=='new'||a.fyi===true||a.autoReview)return false;
  const cfg=await config();if(!cfg.enabled||!/^\d{4}-\d{2}-\d{2}$/.test(cfg.fromDate||'')||!(String(a.businessDate||'')>=cfg.fromDate))return false;
  let c=null;
  if(a.type==='handover_variance'){
   if(!E.finite(a.varianceQty))return false;
   c={id:null,status:'auto',variance:Number(a.varianceQty),usageTotal:0,book:Math.abs(Number(a.closeQty)||0),unit:a.unit,allocations:[],handover:true};
  }
  else if(a.type==='shift_weigh_large_deviation'&&a.itemId&&a.opId)c=data(await coll('duty_cases').doc(E.ueKey('nl',a.itemId,a.opId)).get());
  else if(a.type==='duty_case'&&a.caseId)c=data(await coll('duty_cases').doc(a.caseId).get());
  else if(a.prepId){c=data(await coll('duty_cases').doc(E.ueKey('prep',a.prepId,E.ms(a.createdAt))).get());
   if(!c){const q=(await coll('duty_cases').where('prepId','==',a.prepId).where('businessDate','==',a.businessDate).limit(5).get()).docs.map(data);c=q.sort((x,y)=>Math.abs(E.ms(x.createdAt)-E.ms(a.createdAt))-Math.abs(E.ms(y.createdAt)-E.ms(a.createdAt)))[0]||null;}}
  if(!c)return false;                                     // vụ lệch chưa ghi xong — trigger vụ lệch / lượt ngày sẽ gọi lại
  if(!CASE_FINAL.includes(c.status))return false;         // đang chờ cân lại / tranh chấp: đợi Unit Engine chốt
  const cls=E.countAlertClass(c.variance,c.usageTotal,c.book,c.unit||a.unit);
  const fyi=['duty_case','shift_weigh_large_deviation'].includes(a.type)||cls.fyi,pct=Number.isFinite(cls.ratio)?Math.round(cls.ratio*1000)/10:null;
  const who=(c.allocations||[]).filter(x=>Math.abs(Number(x.qty)||0)>0.005).map(x=>(x.employeeName||x.employeeId)+' '+E.round(Math.abs(Number(x.qty)))).join(', ');
  const mix=(c.mixupIds||[]).length?' Một phần đã ghép «nghi pha nhầm» trong nhóm dễ nhầm — xem sự cố trong Tổng kết tháng.':'';
  const label=a.type==='duty_case'||a.type==='shift_weigh_large_deviation'?'Lệch lớn — vụ lệch đã được Unit Engine chốt':cls.label;
  const reason=(c.variance<0?'Thiếu ':'Dư ')+Math.abs(E.round(c.variance))+' '+(c.unit||a.unit||'')+(pct!==null?' (~'+pct+(c.handover?'% số chốt ca trước':'% lượng dùng')+')':'')+'. '+
   (c.handover?(a.recountMatched?'Đã đếm lại 2 lần khớp nhau — lệch giữa ca trước và ca sau.':'Lần đếm lại khác lần đầu — lấy số đếm lại.')+(a.closeStaff||a.openStaff?' Ca trước: '+(a.closeStaff||'—')+' · ca sau: '+(a.openStaff||'—')+'.':'')
    :c.status==='manual'?'Giữ quyết định của quản lý.':who?'Unit Engine đã quy theo ca: '+who+'.':'Unit Engine ghi phần chưa quy cá nhân (không đủ căn cứ).')+mix;
  const rec={by:'engine2',policy:'count_alert_v1',band:cls.band,label,ratioPct:pct,caseId:c.id||null,caseStatus:c.status,reason};
  const auditRef=sub('alert_reviews').doc(E.key(id));
  return fs.runTransaction(async t=>{
   await fence(t,guard);const [cs,as]=await Promise.all([t.get(base),t.get(ref)]);const cf=cs.exists?cs.data():{};if(!cf.enabled)return false;
   const cur=as.exists?as.data():null;if(!cur||cur.status!=='new'||cur.fyi===true||cur.autoReview)return false;
   const mode=active(cf)?'active':'shadow',at=iso();
   t.set(auditRef,{id:auditRef.id,storeId:store,alertId:id,type:a.type,businessDate:a.businessDate,mode,fyi,...rec,at});
   if(mode==='active')t.set(ref,fyi?{fyi:true,source:'engine2',autoReview:{...rec,at},note:(cur.note?cur.note+' · ':'')+'Thông báo để biết — '+reason}
    :{status:'resolved',resolvedAt:at,resolvedBy:'engine2_auto',autoReview:{...rec,at}},{merge:true});
   return {mode,fyi,band:cls.band};
  });
 }
 // Vụ lệch vừa chốt (đổi trạng thái) → xếp lại các thông báo của chính vụ đó.
 async function alertsForCase(c){
  if(!c||!CASE_FINAL.includes(c.status))return 0;const ids=new Set();
  if(c.id)for(const d of (await coll('alerts').where('caseId','==',c.id).limit(10).get()).docs)ids.add(d.id);
  if(c.type==='nl'&&c.shiftWeighOp)ids.add(('shift_weigh_large_dev_'+c.shiftWeighOp).slice(0,180));
  if(c.prepId&&c.businessDate)for(const d of (await coll('alerts').where('prepId','==',c.prepId).where('businessDate','==',c.businessDate).limit(20).get()).docs)if(d.data().type==='prep_count_variance')ids.add(d.id);
  for(const id of ids)await enqueue('alert_review',id);return ids.size;
 }
 async function sweepAlerts(cfg0){
  const cfg=cfg0||await config();if(!cfg.enabled||!/^\d{4}-\d{2}-\d{2}$/.test(cfg.fromDate||''))return 0;let n=0;
  for(const d of (await coll('alerts').where('status','==','new').limit(300).get()).docs){const a=d.data();if(ALERT_TYPES.includes(a.type)&&!a.fyi&&!a.autoReview&&String(a.businessDate||'')>=cfg.fromDate){await enqueue('alert_review',d.id);n++;}}
  return n;
 }
 // ── BTP âm: dùng loại thay thế (chủ quán 23/10) — thay bước quản lý bấm «Xác nhận bù» ở quanlygieo. Phiếu
 // prep_shortage_recons «chờ xác nhận bù» từ ngày áp dụng: loại thay thế thiếu cuối ngày khớp lượng cần bù ±10% (≤ 30) →
 // ghi y _btpAmApplySubstitution (qua Unit Engine) + phần bù không chia hao hụt (duty.markMixup kind substitution);
 // không khớp / «không dùng gì» → để hao hụt theo luật thường + THÔNG BÁO ĐỂ BIẾT. Chế độ thử: chỉ ghi hồ sơ.
 async function subReview(id,guard){
  const ref=coll('prep_shortage_recons').doc(id),r=data(await ref.get());
  if(!r||!['substitution_pending','unexplained'].includes(r.status)||r.autoReview)return false;
  const cfg=await config();if(!cfg.enabled||!/^\d{4}-\d{2}-\d{2}$/.test(cfg.fromDate||'')||!(String(r.businessDate||'')>=cfg.fromDate))return false;
  // Tổng đã phân bổ cho mọi phiếu cùng ngày theo từng loại thay (một loại thiếu 200 g chia cho nhiều phiếu). Một truy vấn khi duyệt, không theo bill.
  const allocated={};
  if(r.status!=='unexplained'&&(r.substitutions||[]).length)for(const d of (await coll('prep_shortage_recons').where('businessDate','==',r.businessDate).limit(100).get()).docs){
   const o=d.data();if(['dismissed'].includes(o.status))continue;
   for(const x of o.substitutions||[]){const k=(x.kind||'prep')+':'+(x.id||x.prepId);allocated[k]=E.round((allocated[k]||0)+(Number(x.expectedQty)||0));}
  }
  const chk=r.status==='unexplained'?{ok:false,reason:'staff_none',need:Number(r.remainder)||0,covered:0,tol:0}:E.subCheck(r,{allocated});
  const cs=await base.get(),cf=cs.exists?cs.data():{};const mode=active(cf)?'active':'shadow',at=iso();
  const alertRef=coll('alerts').doc('prep_shortage_'+id),auditRef=sub('sub_reviews').doc(E.key(id));
  const reason=chk.reason==='match'?'Loại dùng thay thiếu '+chk.covered+' — khớp lượng cần bù '+chk.need+' (±'+chk.tol+'). Hệ thống tự xác nhận bù.'
   :chk.reason==='staff_none'?'Nhân viên trả lời không dùng gì / không rõ — '+chk.need+' '+(r.unit||'')+' tính hao hụt theo luật thường.'
   :'Loại dùng thay thiếu '+chk.covered+', cần bù '+chk.need+' (lệch '+chk.diff+', quá ±'+chk.tol+') — không xác nhận bù, tính hao hụt theo luật thường.';
  const rec={by:'engine2',policy:'sub_review_v1',ok:chk.ok,reason,check:chk,at,mode};
  if(mode!=='active'){await auditRef.set({id:auditRef.id,storeId:store,reconId:id,businessDate:r.businessDate,...rec});return {mode,ok:chk.ok};}
  if(chk.ok){
   const eng=await dutyEngine(r.sourceKind==='item'?r.prepId:null);
   for(const x of (r.substitutions||[]).filter(x=>(x.kind||'prep')==='prep')){
    const id2=x.id||x.prepId,rows=(await coll('prep_transactions').where('prepId','==',id2).where('businessDate','==',r.businessDate).limit(200).get()).docs;
    const hit=rows.find(d=>d.data().type==='ADJUSTMENT'&&d.data().fromPrepCount&&Number(d.data().qty)<0);
    if(hit&&hit.data().substitutionReconId!==id)await eng.ledger.annotate(hit.id,{substitutionQty:E.round(Math.min(Math.abs(Number(hit.data().qty)),(Number(hit.data().substitutionQty)||0)+(Number(x.expectedQty)||0))),substitutionReconId:id,substitutionFor:r.prepId},{kind:'prep'});
    for(const c of (await coll('duty_cases').where('prepId','==',id2).where('businessDate','==',r.businessDate).limit(10).get()).docs)
     if(Number(c.data().variance)<0)await eng.duty.markMixup(c.id,{qty:Number(x.expectedQty)||0,mixupId:'sub_'+id,kind:'substitution',reason:'dung_thay_the'});
   }
   if(r.sourceKind==='item'){let ids=r.anomalyIds||[];
    if(!ids.length)ids=(await coll('stock_anomalies').where('itemId','==',r.prepId).where('businessDate','==',r.businessDate).limit(50).get()).docs.filter(d=>d.data().status==='open'&&Number(d.data().qty)<0).map(d=>d.id);
    for(const a of ids)await eng.anomaly.resolve(a,{status:'explained_substitution',reconId:id}).catch(()=>{});}
  }
  return fs.runTransaction(async t=>{
   await fence(t,guard);const [ss,as]=await Promise.all([t.get(ref),t.get(alertRef)]);const cur=ss.exists?ss.data():null;
   if(!cur||cur.status!==r.status||cur.autoReview)return false;
   t.set(auditRef,{id:auditRef.id,storeId:store,reconId:id,businessDate:r.businessDate,...rec});
   if(chk.ok){
    const cogsDelta=E.subCogsDelta(r);
    t.set(ref,{status:'substitution_confirmed',cogsDelta,confirmedAt:at,confirmedBy:'engine2_auto',autoReview:rec},{merge:true});
    // Giá vốn của NGÀY ĐÃ QUA đổi → đánh dấu để lãi/lỗ (quanlygieo / manage) tính lại — worker ghi thẳng, không qua lớp bọc data_access.
    // Cùng định dạng GieoData.danhDau: pl_dirty_gieogieo/{quán} { m:{'từ_đến':lúc}, at }; ngày hôm nay không cần dấu.
    const day=String(r.businessDate||''),today=new Date(now()+7*3600000).toISOString().slice(0,10);
    if(cogsDelta&&/^\d{4}-\d{2}-\d{2}$/.test(day)&&day<today)t.set(fs.collection('pl_dirty_gieogieo').doc(store),{m:{[day+'_'+day]:at},at},{merge:true});
   }
   else t.set(ref,{status:'unexplained',autoReview:rec},{merge:true});
   if(as.exists&&as.data().status==='new')t.set(alertRef,chk.ok?{status:'resolved',resolvedAt:at,resolvedBy:'engine2_auto',autoReview:{...rec,label:'Dùng thay hợp lệ'}}
    :{fyi:true,source:'engine2',autoReview:{...rec,label:'Không xác nhận bù'},note:'Thông báo để biết — '+reason},{merge:true});
   return {mode,ok:chk.ok};
  });
 }
 async function sweepSubReviews(cfg0){
  const cfg=cfg0||await config();if(!cfg.enabled||!/^\d{4}-\d{2}-\d{2}$/.test(cfg.fromDate||''))return 0;let n=0;
  for(const st of ['substitution_pending','unexplained'])for(const d of (await coll('prep_shortage_recons').where('status','==',st).limit(50).get()).docs)
   if(!d.data().autoReview&&String(d.data().businessDate||'')>=cfg.fromDate){await enqueue('sub_review',d.id);n++;}
  return n;
 }
 async function handover(id,guard){
  const c=await config();if(!active(c))return;
  await enqueue('recompute_shift',id);await enqueue('discover_shift',id);
  const s=await coll('employee_shifts').doc(id).get();if(!s.exists||!E.isBarista(s.data()))return;
  const at=iso(),shift=s.data();
  await mixupHandover(id,shift,guard);
  // [v4-F1] Việc cân giao ca: POS không có chỗ làm → chỉ tạo khi bật lại legacyWeighTasks (đối chiếu pha nhầm ở trên vẫn chạy).
  for(const itemId of c.legacyWeighTasks===true&&Math.abs(now()-E.ms(shift.checkedOutAt||shift.checkedInAt))<=14*3600000?c.controlledItemIds||[]:[]){
   const ctl=await sub('controls').doc(itemId).get();if(!ctl.exists||ctl.data().level<1)continue;
   const ref=sub('tasks').doc(E.key('handover',id,itemId,shift.checkedOutAt||shift.checkedInAt));
   await fs.runTransaction(async t=>{await fence(t,guard);const [cfg,old]=await Promise.all([t.get(base),t.get(ref)]);if(!cfg.exists||!active(cfg.data())||old.exists)return;
    t.set(ref,{id:ref.id,storeId:store,itemId,itemName:ctl.data().itemName||itemId,caseId:(ctl.data().reasonCaseIds||[]).at(-1)||'',kind:'weigh_open_units',status:'queued',pending:true,assignment:'current_barista_group',reason:'Nhóm pha chế thay đổi — cân bàn giao',createdAt:at,updatedAt:at,revision:1,shiftId:id});t.set(base,{revision:(cfg.data().revision||0)+1,lastTaskAt:at},{merge:true});});
  }
 }
 async function opened(id,guard){
  const cfg=await config();if(!active(cfg)||cfg.legacyWeighTasks!==true)return;   // [v4-F1] kiểm công tắc TRƯỚC khi đọc mã
  const sn=await coll('stock_containers').doc(id).get();if(!sn.exists||sn.data().status!=='open'||!(cfg.controlledItemIds||[]).includes(sn.data().itemId))return;
  const c=sn.data(),ref=sub('tasks').doc(E.key('opened',id,c.openedAt));
  return fs.runTransaction(async t=>{await fence(t,guard);const [cs,ctl,old]=await Promise.all([t.get(base),t.get(sub('controls').doc(c.itemId)),t.get(ref)]);if(!cs.exists||!active(cs.data())||!ctl.exists||ctl.data().level<1||old.exists)return;
   const at=iso();t.set(ref,{id:ref.id,storeId:store,itemId:c.itemId,itemName:c.itemName||ctl.data().itemName||c.itemId,caseId:(ctl.data().reasonCaseIds||[]).at(-1)||'',kind:'weigh_open_units',status:'queued',pending:true,assignment:'current_barista_group',reason:'Mã mới mở — lấy mốc cân theo kiểm soát',containerId:id,createdAt:at,updatedAt:at,revision:1});t.set(base,{revision:(cs.data().revision||0)+1,lastTaskAt:at},{merge:true});});
 }
 // [v5-B1] MỘT transaction cho mọi món (đọc: tài liệu điều khiển + mức kiểm soát & việc của từng món; không đọc cấu hình riêng).
 // Điều kiện tạo việc y hệt v4. Trả danh sách món ĐÃ CÓ việc sau lệnh gọi (đã có sẵn hoặc vừa tạo) — POS nhớ để không hỏi lại.
 async function ensureCloseTasks(day,cycle='',targets=null){
  return fs.runTransaction(async t=>{
   const c=await t.get(base);if(!c.exists||!active(c.data()))return [];
   const ids=(c.data().controlledItemIds||[]).filter(id=>!targets||targets.includes(id));if(!ids.length)return [];
   const refs=ids.map(id=>sub('tasks').doc(E.key('day_close',day,id,cycle)));
   const [ctls,olds]=await Promise.all([Promise.all(ids.map(id=>t.get(sub('controls').doc(id)))),Promise.all(refs.map(r=>t.get(r)))]);
   const at=iso(),have=[];
   ids.forEach((itemId,i)=>{
    if(olds[i].exists){have.push(itemId);return;}
    const ctl=ctls[i];if(!ctl.exists||ctl.data().level<1)return;
    t.set(refs[i],{id:refs[i].id,storeId:store,itemId,itemName:ctl.data().itemName||itemId,caseId:(ctl.data().reasonCaseIds||[]).at(-1)||'',kind:'weigh_open_units',status:'queued',pending:true,assignment:'current_barista_group',reason:'Cân cuối ngày',businessDate:day,closeCycle:cycle,createdAt:at,updatedAt:at,revision:1});have.push(itemId);
   });
   return have;
  });
 }
 async function registerVessel(name,tareG,staff){
  if(!staff?.id||!String(name||'').trim()||!E.finite(tareG)||Number(tareG)<0)throw Error('Nhập tên dụng cụ và bì đã cân thực tế');
  const ref=coll('prep_vessels').doc();await ref.set({name:String(name).trim().slice(0,100),variants:[{id:'measured',label:'Bì đã cân',tareG:Number(tareG)}],createdAt:iso(),updatedAt:iso(),createdByEmployeeId:staff.id,source:'engine2_measured_tare'});return ref.id;
 }
 // [v5-B2] Xác thực ca của người cân: nhớ 60 giây theo (người, ngày) — transaction vẫn đọc lại TỪNG ca và so; ca vừa đổi thì bỏ nhớ, hỏi lại một lần.
 const proofMemo=new Map(),PROOF_MS=60000;
 async function staffProof(staffId,dayStart,dayEnd,fresh){
  const k=staffId+'|'+dayStart,hit=proofMemo.get(k);if(!fresh&&hit&&now()-hit.at<PROOF_MS)return hit.snap;
  const snap=await coll('employee_shifts').where('employeeId','==',staffId).where('checkedInAt','>=',new Date(dayStart-14*3600000).toISOString()).where('checkedInAt','<',new Date(dayEnd).toISOString()).limit(51).get();
  proofMemo.set(k,{at:now(),snap});return snap;
 }
 async function requestMeasurement(taskId,line,staff){return (await requestMeasurementEx(taskId,line,staff)).id;}
 // Trả {id,status,operationId,lastError}: status 'queued' (đã nhận, đã xếp hàng) | 'rejected' | trạng thái hiện có nếu lượt đã tồn tại.
 async function requestMeasurementEx(taskId,line,staff,_retry){
  if(!staff?.id||!line?.itemId||!Array.isArray(line.units)||!line.sessionId)throw Error('Thiếu người cân hoặc mã phiên đo');
  if(line.units.some(u=>!u.id || !E.finite(u.baseline) || !E.finite(u.weighed)))
    throw conflict('Chưa có đủ số cân hợp lệ');
  if(new Set(line.units.map(u=>u.id)).size!==line.units.length)
    throw conflict('Một mã chỉ được xuất hiện một lần trong lượt cân');
  const ref=sub('measurements').doc(E.key(taskId,line.itemId,line.sessionId)),taskRef=sub('tasks').doc(taskId),lockRef=sub('measurement_locks').doc(line.itemId);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(line.businessDate||''))throw Error('Thiếu ngày của lượt cân');
  const dayStart=Date.parse(line.businessDate+'T00:00:00+07:00'),dayEnd=dayStart+86400000;
  const staffShifts=await staffProof(staff.id,dayStart,dayEnd,_retry);
  if(staffShifts.docs.length>50||!E.group(staffShifts.docs.map(data),new Date(dayStart).toISOString(),new Date(dayEnd).toISOString()).people.some(p=>p.id===staff.id)){
   if(!_retry){proofMemo.delete(staff.id+'|'+dayStart);return requestMeasurementEx(taskId,line,staff,true);}   // bản nhớ có thể cũ (vừa vào ca) → hỏi mới một lần
   throw Error('Chưa xác thực được ca pha chế của người cân trong ngày');}
  const operationId='e2sw_'+(await E.digest(ref.id)).slice(0,32),jobRef=sub('requests').doc(E.key('measurement',ref.id));
  let result;try{result=await fs.runTransaction(async t=>{
   const [cfg,ts,old,lock,job,...evidence]=await Promise.all([t.get(base),t.get(taskRef),t.get(ref),t.get(lockRef),t.get(jobRef),...line.units.map(u=>t.get(sub('unit_checkpoints').doc(u.id))),...line.units.map(u=>t.get(coll('stock_containers').doc(u.id))),...staffShifts.docs.map(sh=>t.get(sh.ref))]);
   const points=evidence.slice(0,line.units.length),containers=evidence.slice(line.units.length,line.units.length*2),actorProof=evidence.slice(line.units.length*2);
   if(E.stable(actorProof.map(data))!==E.stable(staffShifts.docs.map(data)))throw error('Ca người cân vừa đổi — xác thực lại');
   if(old.exists&&measurementProof(old.data().line,old.data().staff)!==measurementProof(line,staff))
     throw conflict('Mã phiên này đã nhận một số cân khác. Tải lại trước khi tiếp tục.');
   if(old.exists)return {id:ref.id,status:old.data().status,operationId:old.data().operationId||null,lastError:old.data().lastError||'',existed:true,blocked:old.data().blocked===true,queuedInline:job.exists&&job.data().dirty===true};
   function rejected(message,blocked=false){const at=iso();t.set(ref,{id:ref.id,taskId,storeId:store,itemId:line.itemId,line,staff,status:'rejected',blocked,acceptedProtocol:1,lastError:message,createdAt:at,updatedAt:at});
    // Bị từ chối trước khi bắt đầu: giữ nguyên trạng thái việc (chưa nhận), chỉ ghi lý do để POS hiện.
    if(ts.exists&&!['done','cancelled','superseded','in_progress'].includes(ts.data().status))t.set(taskRef,{pending:true,lastError:message,updatedAt:at},{merge:true});
    if(cfg.exists)t.set(base,{revision:(cfg.data().revision||0)+1,lastRejectedAt:at},{merge:true});return {id:ref.id,status:'rejected',operationId:null,lastError:message,blocked};}
   if(!cfg.exists||!active(cfg.data()))return rejected('Engine2 đã dừng nhận phép cân mới; chưa thay đổi kho');
   if(!ts.exists||ts.data().itemId!==line.itemId)return rejected('Nhiệm vụ đã thay đổi — tải lại danh sách');
   if(['done','cancelled','superseded'].includes(ts.data().status))return rejected('Việc cân đã kết thúc; không áp thêm lần nữa',true);
   if(ts.data().blind&&ts.data().excludeStaffId&&ts.data().excludeStaffId===staff.id)return rejected('Cân xác nhận độc lập (M3) cần người khác người cân trước');
   if(lock.exists&&lock.data().measurementId!==ref.id)return rejected('Món này có lượt cân đang xử lý; chờ kết quả để tránh cân trùng',true);
   if(containers.some(s=>!s.exists||s.data().itemId!==line.itemId||s.data().status!=='open'))return rejected('Mã đang mở đã đổi trạng thái — tải lại danh sách');
   if(new Set(line.units.map(u=>u.id)).size!==line.units.length)throw Error('Một mã chỉ được xuất hiện một lần trong lượt cân');
   const frozen={...line,units:line.units.map((u,i)=>({...u,checkpointSnapshot:checkpointOf(data(containers[i]),points[i].exists?points[i].data():null,u.countedAt)}))};
   const at=iso();t.set(ref,{id:ref.id,taskId,operationId,storeId:store,itemId:line.itemId,line:frozen,staff,status:'queued',acceptedProtocol:1,createdAt:at,updatedAt:at});
   t.set(sub('operations').doc(operationId),{measurementId:ref.id,storeId:store,inventoryKey:weighIdentity(line,line.businessDate,staff,operationId)});
   t.set(lockRef,{measurementId:ref.id,createdAt:at});
   const start=E.taskStart(ts.data().status);t.set(taskRef,{status:start.status,statusEvents:start.events,measurementId:ref.id,byEmployeeId:staff.id,startedAt:line.startedAt||null,updatedAt:at},{merge:true});
   // [v5-B2] Xếp hàng cho worker NGAY trong transaction này (tài liệu giống hệt enqueue('measurement') ghi) — bớt một vòng mạng mỗi dòng.
   const oj=job.exists?job.data():{};t.set(jobRef,{...oj,cursor:null,kind:'measurement',sourceId:ref.id,storeId:store,dirty:true,revision:(oj.revision||0)+1,nextTryAt:Math.max(now(),oj.leaseUntil||0),leaseUntil:oj.leaseUntil||0,updatedAt:at});
   return {id:ref.id,status:'queued',operationId,lastError:'',queuedInline:true};
  });}catch(e){
   // Ca người cân vừa đổi so với bản nhớ → bỏ nhớ, xác thực lại đúng một lần (v4 luôn hỏi mới nên không gặp).
   if(!_retry&&e&&e.code==='ENGINE2_RETRY'&&/Ca người cân vừa đổi/.test(e.message)){proofMemo.delete(staff.id+'|'+dayStart);return requestMeasurementEx(taskId,line,staff,true);}
   throw e;
  }
  // Chỉ phục hồi yêu cầu còn chờ nhưng thiếu việc, không đánh thức một lượt đã xong.
  if(!result.queuedInline&&result.status==='queued')await enqueue('measurement',result.id);
  return result;
 }
 // [v5-B5] POS đã hết thời gian chờ và TỰ GHI kho, sau đó mới biết lượt cân đã được nhận → rút lại: lượt cân → rejected, mở khoá món,
 // đóng việc (VALID_VOID) kèm lý do như posFallback. Worker đã áp / đã xong thì không đụng (trả false).
 async function withdraw(measurementId,staff,detail=''){
  const ref=sub('measurements').doc(measurementId);
  return fs.runTransaction(async t=>{
   // Lượt còn chờ (queued) → rút. Lượt đã bị worker TỪ CHỐI vì kho vừa đổi (POS tự ghi trước khi worker tới) → lượt giữ nguyên, nhưng
   // việc của nó đang «chờ cân lại» (retry_wait) mà POS đã ghi xong → vẫn phải đóng việc, không để treo 3 ngày chặn hạ mức.
   const ms=await t.get(ref);if(!ms.exists||!['queued','rejected'].includes(ms.data().status)||!ms.data().operationId)return false;
   const m=ms.data(),taskRef=sub('tasks').doc(m.taskId),lockRef=sub('measurement_locks').doc(m.itemId);
   const [op,ts,lock,c]=await Promise.all([t.get(sub('operations').doc(m.operationId)),t.get(taskRef),t.get(lockRef),t.get(base)]);
   if(op.exists&&op.data().inventoryResult)return false;                       // kho đã áp theo mã lượt của Engine 2 → Engine 2 giữ lượt này
   if(m.status==='rejected'&&!(ts.exists&&ts.data().measurementId===measurementId&&ts.data().status==='retry_wait'))return false;
   const at=iso(),why='POS đã tự ghi kho (quá thời gian chờ Engine 2)';
   if(m.status==='queued')t.set(ref,{status:'rejected',lastError:why,withdrawnAt:at,updatedAt:at},{merge:true});
   if(lock.exists&&lock.data().measurementId===measurementId)t.delete(lockRef);
   if(ts.exists&&!['done','cancelled','superseded'].includes(ts.data().status)){
    const task=ts.data(),note={taskId:m.taskId,itemId:task.itemId||'',itemName:task.itemName||'',sampling:task.sampling||'',code:'request_failed',detail:String(detail||'quá thời gian chờ').slice(0,200),byEmployeeId:staff?.id||'',byName:staff?.fullName||'',at};
    t.set(taskRef,{status:E.transition('task',task.status,'VALID_VOID'),pending:false,posFallback:note,updatedAt:at,revision:(task.revision||0)+1},{merge:true});
    if(c.exists){const plan=planWithout(c.data(),[m.taskId]);t.update(base,{posFallbacks:[...(c.data().posFallbacks||[]),note].slice(-20),lastPosFallbackAt:at,e2Daily:bumpDaily(c.data().e2Daily,vnDay(now()),'fb','request_failed'),...(plan?{e2Plan:plan}:{})});}
   }
   return true;
  });
 }

 async function measure(id,guard){
  const ref=sub('measurements').doc(id),s=await ref.get();if(!s.exists||s.data().status==='rejected')return;
  if(s.data().acceptedProtocol!==1)throw error('Lượt cân chưa có xác nhận giao thức');
  if(!opts.inventory&&!opts.getInventory)throw error('Chưa có inventory adapter');
  const m=s.data(),line=JSON.parse(JSON.stringify(m.line)),alreadyComplete=m.status==='done';
  if(alreadyComplete&&!line.units.length)return;
  const [itemSn,opSn]=await Promise.all([coll('inventory_items').doc(m.itemId).get(),
    alreadyComplete?null:sub('operations').doc(m.operationId).get()]);
  if(!itemSn.exists)throw error('Nguyên liệu đã thay đổi');
  const item=itemSn.data(),op=opSn?.exists?opSn.data():null;
  if(op&&(op.measurementId!==id||op.storeId!==store))throw error('Biên nhận không thuộc lượt cân của quán');
  const applied=alreadyComplete||!!op?.inventoryResult;
  const day=m.line.businessDate||new Date(E.ms(m.createdAt)+7*3600000).toISOString().slice(0,10);
  const completed=alreadyComplete?m.result:finishedWeigh(op,line,day,m.staff,m.operationId);
  // Với lượt đã ghi sổ, chỉ chạy phần đối chiếu. Không ghi lại tem sau khi đã có đơn mới.
  const inventory=completed?null:opts.getInventory?await opts.getInventory(m.itemId,itemSn):opts.inventory;
  if(!completed&&Number(String(inventory.VERSION).split('.')[0])<21)throw error('Inventory adapter cần phiên bản 21');
  async function reject(message){
   await fs.runTransaction(async t=>{await fence(t,guard);const [s,l,c,tk]=await Promise.all([t.get(ref),t.get(sub('measurement_locks').doc(m.itemId)),t.get(base),t.get(sub('tasks').doc(m.taskId))]);if(!s.exists||s.data().status==='done')return;t.set(ref,{status:'rejected',lastError:message,updatedAt:iso()},{merge:true});
    // Lượt cân bị từ chối sau khi bắt đầu → retry_wait (đặc tả 3.4); POS vẫn thấy việc (pending) để cân lại.
    if(tk.exists)t.set(sub('tasks').doc(m.taskId),{...(['claimed','in_progress'].includes(tk.data().status)?{status:E.transition('task',tk.data().status,'TRANSIENT_FAILURE')}:{}),pending:true,lastError:message,updatedAt:iso()},{merge:true});if(l.exists&&l.data().measurementId===id)t.delete(sub('measurement_locks').doc(m.itemId));if(c.exists)t.set(base,{revision:(c.data().revision||0)+1,lastRejectedAt:iso()},{merge:true});});
   return {rejected:true};
  }
  if(!line.units.length){
   const [rt,open]=await Promise.all([inventory.units.ref(m.itemId).once('value'),coll('stock_containers').where('itemId','==',m.itemId).where('status','==','open').limit(1).get()]);
   const live=Object.entries(rt.val()||{}).filter(([k,v])=>k!=='__prepLock'&&v&&!v.finishedDebt&&!v.discardPending);
   if(live.length||open.docs.length)return reject('Có mã đang mở — tải lại danh sách và cân đúng mã');
   const older=await sub('tasks').where('itemId','==',m.itemId).where('pending','==',true).limit(100).get();
   await fs.runTransaction(async t=>{await fence(t,guard);const [l,c,own]=await Promise.all([t.get(sub('measurement_locks').doc(m.itemId)),t.get(base),t.get(sub('tasks').doc(m.taskId))]);   // mọi lượt ĐỌC trước mọi lượt GHI (Firestore thật từ chối ngược lại)
   if(c.exists)t.set(base,{revision:(c.data().revision||0)+1,lastInspectionAt:iso()},{merge:true});t.set(ref,{status:'done',result:{kind:'no_open_units',verified:true},completedAt:iso()},{merge:true});settle(t,older.docs,ref.path,now());if(own.exists)t.set(own.ref,{...finalOwn(own.data().status),pending:false,resultRef:ref.path,updatedAt:iso()},{merge:true});if(l.exists&&l.data().measurementId===id)t.delete(sub('measurement_locks').doc(m.itemId));});return;
  }
  if(!(Number(item.densityGPerMl)>0)&&line.densityProof){const p=line.densityProof;if(!E.finite(p.netG)||!E.finite(p.volumeMl)||Number(p.netG)<=0||Number(p.volumeMl)<=0)return reject('Số đo tỷ trọng không hợp lệ');item.densityGPerMl=Number(p.netG)/Number(p.volumeMl);}
  if(!applied&&['ml','l'].includes(String(item.unit).toLowerCase())){if(!E.finite(line.densitySnapshot)||!(Number(line.densitySnapshot)>0))return reject('Thiếu bản chụp tỷ trọng lúc cân — cân lại để giữ đủ căn cứ');if(Math.abs(Number(item.densityGPerMl)-Number(line.densitySnapshot))>1e-9)return reject('Tỷ trọng vừa thay đổi — kiểm tra lại số cân');}
  const tareMemo=new Map(),once=(kind,get)=>id=>{const k=kind+id;if(!tareMemo.has(k))tareMemo.set(k,get(id));return tareMemo.get(k);},tareOnce={vessel:once('v:',tareLookups.vessel),pack:once('p:',tareLookups.pack)};
  if(!applied)try{
  for(const u of line.units){
   for(const w of u.weighings||[]){if(!tareSame(await tareOf(w,tareOnce),w.tareG))return reject('Dụng cụ hoặc bì đã thay đổi — chọn lại rồi cân');}   // [v3-A] cả bao gói gốc; [v5-A3] mỗi dụng cụ đọc một lần / lượt
   const v=E.measurement(u.weighings,item);if(Math.abs(v.net-Number(u.weighed))>0.015||!E.finite(u.baseline)||!Number.isFinite(E.ms(u.countedAt)))throw error('Phép cân không khớp chứng cứ');
   if(Number(u.capacity)>0&&u.weighed>Number(u.capacity)*1.1)return reject('Số cân lớn hơn dung tích mã — kiểm tra bì và đơn vị');
   const limit=(Number(u.capacity)>0?Number(u.capacity):Math.max(Math.abs(u.baseline),1))*.25;
   if(Math.abs(u.baseline-u.weighed)>limit&&!line.largeDeviationConfirmed)return reject('Cần cân lại khi số đo lệch lớn');
  }
  }catch(e){return reject(e.message);}
  if(m.operationId!=='e2sw_'+(await E.digest(id)).slice(0,32))throw error('Mã lượt cân không khớp');
  line.engine2Owner=true;line.engine2OpId=m.operationId;line._devAck=true;
  let out;try{out=completed||await inventory.shift.applyLine(line,day,m.staff,m.operationId);}catch(e){if(e.code==='SW_RELOAD')return reject(e.message);throw e;}
  if(out?.status!=='reconciled')throw error('Chưa đối soát đủ mã; không đóng nhiệm vụ');
  const decisions=[],proofs=[],memo={};
  // [v5-A3] Nhớ trong MỘT lần gọi: ca theo khoảng và giá theo (ngày, nguồn không có totalCost) — nhiều mã cùng món không đọc lại.
  const reserved=new Set();
  const shiftMemo=new Map(),shiftsIn=range=>{const k=range.from+'|'+range.to;if(!shiftMemo.has(k))shiftMemo.set(k,coll('employee_shifts').where('checkedInAt','>=',new Date(E.ms(range.from)-14*3600000).toISOString()).where('checkedInAt','<=',range.to).limit(501).get());return shiftMemo.get(k);};
  // Đọc sổ theo nhóm nhỏ. Vẫn phân bổ theo thứ tự xác nhận để không nhận cùng khoản lệch hai lần.
  for(let start=0;start<line.units.length;start+=8){
   const group=line.units.slice(start,start+8);
   const entries=await Promise.all(group.map(u=>coll('stock_transactions').doc(out.opId+'_'+u.id).get()));
   const containers=await Promise.all(entries.map((entry,i)=>{
    const tx=entry.exists?entry.data():null;
    return tx?.type==='WASTE'&&!tx.voided?coll('stock_containers').doc(group[i].id).get():null;
   }));
   for(const [index,u] of group.entries()){
    const txSn=entries[index];
    if(!txSn.exists){const debt=u.code===out.newestCode?(out.debtAbsorbed||[]).reduce((s,d)=>s+Number(d.amount||0),0):0;if(Math.abs(E.round(u.baseline-u.weighed+debt))>0.005)throw error('Không đọc được dòng sổ của lượt cân đã áp dụng');continue;}
    proofs.push({ref:txSn.ref,data:data(txSn)});
    if(txSn.data().type!=='WASTE'||txSn.data().voided){decisions.push({schemaVersion:1,policyVersion:E.POLICY,storeId:store,itemId:m.itemId,containerId:u.id,sourceId:txSn.id,sourcePath:txSn.ref.path,status:'voided',quantity:0,amount:0,allocations:[]});continue;}
    const tx=data(txSn),ctSn=containers[index],ct=data(ctSn);if(!ct)throw error('Thiếu mã khi phân bổ hao hụt cân');
    const range=E.interval(ct,u.checkpointSnapshot,u.countedAt),sh=await shiftsIn(range);
    if(sh.docs.length>500)throw error('Khoảng pha chế vượt giới hạn một lượt');
    proofs.push({ref:ctSn.ref,data:ct},...sh.docs.map(s=>({ref:s.ref,data:data(s)})));
    const ex=await anomalyExplain(m.itemId,ct,range,-Number(tx.qty),E.key('weigh',id,u.id),reserved,memo);   // [F1] hụt cân đã có Sổ lệch giải thích
    let d=explainOutcome(E.measuredDecision({store,sourceId:tx.id,source:tx,container:ct,shifts:sh.docs.map(data),checkpoint:u.checkpointSnapshot,countedAt:u.countedAt,valuation:await prices(m.itemId,day,tx,item,memo)}),ex);
    if(d.explainedByAnomaly)proofs.push(...ex.rows.map(a=>({ref:coll('stock_anomalies').doc(a.id),data:a})));
    if(['assigned_by_manager','manual'].includes(tx.responsibility?.status)){Object.assign(d,{decisionMode:'manual',basis:'manual_source',manualSource:tx.responsibility,allocations:[],pending:{qty:d.quantity,value:d.amount},explanation:'Giữ quyết định tay trên dòng hao hụt gốc; không tự phân bổ lại.'});delete d.explainedByAnomaly;}
    for(const key of anomalyIds(d)) reserved.add(key);
    const faults=auditOf(d);if(faults.length)throw error(faults.join(', '));decisions.push(d);
   }
  }
  // Cùng chứng cứ có thể xuất hiện ở nhiều tem. Nếu hai bản khác nhau thì đọc lại cả lượt.
  const unique=new Map();
  for(const p of proofs){
   const old=unique.get(p.ref.path);
   if(old&&E.stable(old.data)!==E.stable(p.data))throw error('Nguồn/ca vừa đổi sau cân — đối chiếu lại');
   unique.set(p.ref.path,p);
  }
  proofs.length=0;
  for(const p of unique.values())proofs.push(p);
  const waiting=await sub('tasks').where('itemId','==',m.itemId).where('pending','==',true).limit(100).get();
  return fs.runTransaction(async t=>{
   await fence(t,guard);
   const [latest,cs,ts,...observed]=await Promise.all([t.get(ref),t.get(base),t.get(sub('tasks').doc(m.taskId)),...line.units.map(u=>t.get(sub('unit_checkpoints').doc(u.id))),...proofs.map(p=>t.get(p.ref)),...decisions.map(d=>t.get(sub('cases').doc(E.key('weigh',id,d.containerId))))]);
   const previousPoints=observed.slice(0,line.units.length),checked=observed.slice(line.units.length,line.units.length+proofs.length),oldCases=observed.slice(line.units.length+proofs.length);
   if(!latest.exists || latest.data().status==='rejected' || (!alreadyComplete && latest.data().status==='done'))return;
   if(checked.some((s,i)=>E.stable(data(s))!==E.stable(proofs[i].data)))throw error('Nguồn/ca vừa đổi sau cân — đối chiếu lại');
   const updates=[];
   for (const [i,d] of decisions.entries()) {
     const old=oldCases[i].exists?oldCases[i].data():null;
     if((old?.decisionMode==='manual'&&d.status!=='voided')||old?.fingerprint===E.stable(d)||(!old&&d.status==='voided')) continue;
     let flow;
     try{flow=E.caseFlow(old?.status,d.status==='voided'?'voided':'decided');}catch(e){continue;}
     if(!flow.hold)updates.push({caseId:E.key('weigh',id,d.containerId),old,d,flow});
   }
   const commitClaims=await prepareClaims(t,updates.map(({caseId,old,d})=>[caseId,old,d]));
   commitClaims();
   // Applied inventory must always be acknowledged even if the UI disabled new decisions meanwhile.
   const at=iso();if(!alreadyComplete)t.set(ref,{status:'done',result:out,completedAt:at,updatedAt:at},{merge:true});
   if(!alreadyComplete&&ts.exists)t.set(sub('tasks').doc(m.taskId),{...finalOwn(ts.data().status),pending:false,resultRef:ref.path,finishedAt:line.finishedAt||null,updatedAt:at},{merge:true});
   const cut=Math.min(...line.units.map(u=>E.ms(u.countedAt)));
   const closedTasks=alreadyComplete?[]:[m.taskId,...settle(t,waiting.docs,ref.path,cut)];
   for(const {caseId,old,d,flow} of updates){
    const fingerprint=E.stable(d);
    const revision=(old?.revision||0)+1,decisionId=caseId+'_'+revision;t.set(sub('cases').doc(caseId),{...d,status:flow.status,statusEvents:flow.events,originKind:'measurement',originId:id,id:caseId,decisionId,mode:'active',fingerprint,revision,createdAt:old?.createdAt||at,updatedAt:at});t.set(sub('decisions').doc(decisionId),{...d,decisionId,mode:'active',createdAt:at});t.set(sub('audits').doc(decisionId),{issues:[],decisionId,storeId:store,at,sourceId:d.sourceId});
    for(const sid of d.shiftIds||[])t.set(sub('shift_links').doc(sid).collection('cases').doc(caseId),{kind:'measurement',sourceId:id});
    t.set(sub('item_links').doc(d.itemId).collection('cases').doc(caseId),{kind:'measurement',sourceId:id});
   }
   for(const [i,u] of line.units.entries()){
    if(alreadyComplete)break;
    const cp={id:E.key(id,u.id),storeId:store,itemId:m.itemId,containerId:u.id,status:'valid',countedAt:u.countedAt,byEmployeeId:m.staff.id,book:u.baseline,counted:u.weighed,weighings:u.weighings,unitSnapshot:item.unit,densitySnapshot:['ml','l'].includes(String(item.unit).toLowerCase())?Number(item.densityGPerMl):null,measurementId:id,operationId:out.opId,createdAt:at};
    if(ts.exists){const tk=ts.data();Object.assign(cp,{sampling:tk.sampling||'control',blind:!!tk.blind,startedAt:line.startedAt||null,finishedAt:line.finishedAt||null});}
    t.set(sub('checkpoints').doc(cp.id),cp);
    const dc=decisions.find(x=>x.containerId===u.id),tk=ts.exists?ts.data():{};
    const ob=observation({id:u.id,itemId:m.itemId,unit:item.unit,openedAt:u.openedAt,baseQty:u.capacity},startPoint({openedAt:u.openedAt,baseQty:u.capacity},u.checkpointSnapshot),{kind:'weigh',at:u.countedAt,book:Number(u.baseline),measured:Number(u.weighed),weighed:true},
     {sampling:tk.sampling||'control',blind:!!tk.blind,groupKey:(dc?.allocations||[]).map(a=>a.employeeId).sort().join('+'),vesselIds:(u.weighings||[]).map(w=>w.vesselId),controlled:(tk.sampling||'control')==='control',measuredBy:m.staff.id,measurementId:id,
      minutes:line.startedAt&&line.finishedAt?Math.max(0,(E.ms(line.finishedAt)-E.ms(line.startedAt))/60000):null,ctx:{fifoDebt:Number(u.baseline)<0,densityProven:!['ml','l'].includes(String(item.unit).toLowerCase())||Number(item.densityGPerMl)>0}});
    if(dc?.explainedByAnomaly)Object.assign(ob,{verified:false,reason:'Có Sổ lệch chưa đối trừ'});t.set(sub('obs').doc(ob.id),ob);if(!previousPoints[i].exists||E.ms(previousPoints[i].data().countedAt)<=E.ms(cp.countedAt))t.set(sub('unit_checkpoints').doc(u.id),cp);
   }
   if(!alreadyComplete){t.delete(sub('measurement_locks').doc(m.itemId));
    if(cs.exists){const plan=planWithout(cs.data(),closedTasks);t.update(base,{lastMeasurementAt:at,revision:(cs.data().revision||0)+1,e2Daily:bumpDaily(cs.data().e2Daily,vnDay(now()),'e2'),...(plan?{e2Plan:plan}:{})});}   // [v4-4] đếm «Engine 2 nhận»; [v5-B3] gỡ việc xong khỏi danh sách
    else t.set(base,{lastMeasurementAt:at,revision:1},{merge:true});}
  });
 }
 // Việc do worker học sinh ra (chẩn đoán / cân ngẫu nhiên M0 / xác nhận độc lập M3). Mã việc cố định → chạy lại không đúp.
 async function createTask(kind,itemId,key,extra={}){
  if(![...DIAG,'weigh_open_units'].includes(kind))throw Error('Engine2: loại việc không hợp lệ');
  const ref=sub('tasks').doc(E.key(kind,itemId,key));
  return fs.runTransaction(async t=>{const [old,cfg]=await Promise.all([t.get(ref),t.get(base)]);if(old.exists||!cfg.exists||!active(cfg.data()))return false;const at=iso();
   t.set(ref,{id:ref.id,storeId:store,itemId,kind,status:'queued',pending:true,assignment:'current_barista_group',createdAt:at,updatedAt:at,revision:1,...extra});t.set(base,{revision:(cfg.data().revision||0)+1,lastTaskAt:at},{merge:true});return ref.id;});
 }
 // Kết quả việc chẩn đoán = NHÃN cho giả thuyết (worker học chấm). Không đổi kho; đề xuất đổi bì / định mức đi đường riêng.
 async function submitEvidence(taskId,result,staff){
  if(!staff?.id)throw Error('Cần người thực hiện');const ref=sub('tasks').doc(taskId);let lot=null,mixTask=null;
  return fs.runTransaction(async t=>{
   const ts=await t.get(ref);if(!ts.exists)throw Error('Không có việc này');const task=ts.data();if(task.kind==='spec_confirm')lot=task.itemId+'|'+task.receiveRefId;if(MIX.includes(task.kind))mixTask=taskId;if(!DIAG.includes(task.kind))throw Error('Việc này không phải việc chẩn đoán');
   if(['done','cancelled','superseded'].includes(task.status))return false;
   const r={...result};
   if(task.kind==='tare_check'){if(!r.vesselId||!r.variantId||!E.finite(r.measuredTareG)||Number(r.measuredTareG)<0)throw Error('Cân bì dụng cụ rỗng và chọn đúng dụng cụ');const v=await t.get(coll('prep_vessels').doc(r.vesselId));const vr=v.exists?(v.data().variants||[]).find(x=>x.id===r.variantId):null;if(!vr)throw Error('Dụng cụ đã thay đổi');r.recordedTareG=Number(vr.tareG);r.measuredTareG=Number(r.measuredTareG);}
   else if(task.kind==='recipe_portion_weigh'){if(!(Number(r.bookG)>0)||!(Number(r.measuredG)>0))throw Error('Nhập định lượng theo công thức và số cân thực của một phần');r.bookG=Number(r.bookG);r.measuredG=Number(r.measuredG);}
   else if(task.kind==='density_proof'){if(!(Number(r.netG)>0)||!(Number(r.volumeMl)>0))throw Error('Nhập khối lượng ròng và thể tích mẫu');r.density=Number(r.netG)/Number(r.volumeMl);}
   else if(task.kind==='scan_open_units'){if(!Array.isArray(r.present)||!Array.isArray(r.unregistered))throw Error('Đánh dấu mã có trên tay và ghi mã đang mở chưa khai');}
   else if(task.kind==='spec_confirm'){if(!(Number(r.labelQty)>0))throw Error('Nhập quy cách in trên bao (đơn vị nền)');r.recordedQty=Number(task.recordedQty)||null;}
   else if(MIX.includes(task.kind)){
    // Cân lại nhóm dễ nhầm: số cân từng món + sổ lúc gửi (đọc trong cùng giao dịch). Chỉ là bằng chứng — không đổi kho.
    const items=task.items||[],counts=r.counts||{};
    if(!items.length||items.some(x=>!E.finite(counts[x.id])||Number(counts[x.id])<0))throw Error('Cân đủ các món trong danh sách');
    if(task.kind==='mixup_group_weigh'&&(task.assigneeIds||[]).length&&!task.assigneeIds.includes(staff.id))throw Error('Việc này giao cho nhân viên có ca trong ngày xảy ra sự cố');
    const books={};for(const x of items){const d=await t.get(coll(x.kind==='prep'?'prep_items':'inventory_items').doc(x.id));books[x.id]=d.exists&&E.finite(d.data().currentStock)?Number(d.data().currentStock):null;}
    if(Object.values(books).some(b=>b===null))throw Error('Chưa đọc được sổ của món cần cân');
    r.counts=Object.fromEntries(items.map(x=>[x.id,Number(counts[x.id])]));r.books=books;
   }
   else if(task.kind==='reference_weigh'){if(!(Number(r.known)>0)||!(Number(r.reading)>=0))throw Error('Đặt vật mẫu biết trước khối lượng lên cân: nhập khối lượng chuẩn và số cân hiện');r.known=Number(r.known);r.reading=Number(r.reading);}
   const at=iso(),start=E.taskStart(task.status);
   t.set(sub('evidence').doc(taskId),{taskId,storeId:store,kind:task.kind,itemId:task.itemId,resolves:task.resolves||null,posterior:task.posterior??null,obsId:task.obsId||null,result:r,byEmployeeId:staff.id,at,labeled:MIX.includes(task.kind)});
   t.set(ref,{status:E.transition('task',start.status,'VALID_RESULT'),statusEvents:[...start.events,'VALID_RESULT'],pending:false,resultRef:sub('evidence').doc(taskId).path,updatedAt:at},{merge:true});return true;
  }).then(async ok=>{
   // Đối chiếu nhãn bao xong → tính lại các hồ sơ «nghi sai quy cách» của phiếu đó (nhãn = khai báo → chuyển thành hao hụt).
   if(ok&&mixTask)await mixupEvidence(mixTask);
   if(ok&&lot){const w=await sub('cases').where('basis','==','spec_mismatch').limit(50).get().catch(()=>null);for(const x of (w?w.docs:[])){const o=x.data();if(o.spec?.lot===lot&&o.originId)await finish(o.originId).catch(()=>{});}}
   return ok;
  });
 }
 /* [Cấp 3–6] Lượt HỌC hằng ngày (worker gọi; chỉ chạy một lần / ngày VN trừ khi force). Đọc có giới hạn:
  * quan sát 90 ngày (≤ 3000), kết quả chẩn đoán chưa gắn nhãn (≤ 200), control (≤ 500). Không đụng kho / tiền.
  * 1) gắn nhãn kết quả chẩn đoán → hiệu chuẩn giả thuyết; 2) chấm quan sát mới (bất thường / cộng dồn) → giả thuyết kiểm được →
  * việc chẩn đoán, tăng mức (M3 → cân độc lập người khác); 3) hạ mức theo tiêu chí đã hiệu chuẩn; 4) cân ngẫu nhiên M0 theo ngân sách;
  * 5) hiệu chuẩn có rào hằng tuần + quay lui + kiểm toán mô hình; 6) ghi models/current (QL2 + chứng nhận đọc). */
 // [v4-1a] Học dồn — gói tuần quan sát. Đọc: mốc (1) + gói trong cửa sổ (~14) + quan sát đổi từ mốc. Ghi: gói tuần có thay đổi + mốc.
 const FULL_EVERY_MS=7*86400000,OBS_WINDOW_DAYS=90,OBS_PART_ROWS=400,OBS_PART_BYTES=700000,OBS_MAX=20000,SYNC_MARGIN_MS=10*60000,PAGE=500;
 const weekOf=at=>{const d=new Date(E.ms(at)+7*3600000),dow=(d.getUTCDay()+6)%7;d.setUTCDate(d.getUTCDate()-dow);return d.toISOString().slice(0,10);};
 const byAt=(a,b)=>String(a.at)<String(b.at)?-1:String(a.at)>String(b.at)?1:a.id<b.id?-1:a.id>b.id?1:0;
 async function pages(q,each){let last=null;for(;;){const sn=await (last?q.startAfter(last):q).limit(PAGE).get();sn.docs.forEach(d=>each(data(d)));if(sn.docs.length<PAGE)return;last=sn.docs[sn.docs.length-1];}}
 async function loadObsWindow(since){
  const metaRef=sub('models').doc('obs_sync'),startedAt=now(),meta=await metaRef.get(),m=meta.exists?meta.data():null,rows=new Map(),touched=new Set();
  let mode='bootstrap';
  // Đối soát toàn bộ định kỳ (7 ngày): quan sát ghi không dấu updatedAt (vd quay lui worker về bản cũ rồi lên lại) không bị sót vĩnh viễn.
  if(m&&m.version===1&&m.cursor&&!m.dirty&&now()-E.ms(m.lastFullAt||0)<FULL_EVERY_MS){
   mode='incremental';
   const keep=(m.parts||[]).filter(x=>x.week>=weekOf(since)),cq=sub('obs').where('at','>=',since);
   const [snaps,cnt]=await Promise.all([Promise.all(keep.map(x=>sub('obs_weeks').doc(x.id).get())),typeof cq.count==='function'?cq.count().get().then(r=>r.data().count).catch(()=>null):null]);
   for(const sn of snaps)if(sn.exists)for(const o of sn.data().rows||[])rows.set(o.id,o);
   await pages(sub('obs').where('updatedAt','>=',new Date(E.ms(m.cursor)-SYNC_MARGIN_MS).toISOString()).orderBy('updatedAt'),o=>{rows.set(o.id,o);touched.add(o.id);});
   // Đối chiếu số lượng (count() ~1 lượt đọc / 1000 dòng): lệch → có quan sát ghi không dấu / gói hỏng → đọc toàn bộ ngay đêm nay.
   if(cnt!=null&&cnt!==[...rows.values()].filter(o=>String(o.at||'')>=since).length){mode='bootstrap';rows.clear();touched.clear();}
  }
  if(mode==='bootstrap')await pages(sub('obs').where('at','>=',since).orderBy('at'),o=>{rows.set(o.id,o);touched.add(o.id);});
  const obs=[...rows.values()].filter(o=>String(o.at||'')>=since).sort(byAt);
  if(obs.length>OBS_MAX)throw error('Quá '+OBS_MAX+' quan sát trong '+OBS_WINDOW_DAYS+' ngày — cần xem lại phân vùng học, chưa tự chốt');
  return {obs,touched,mode,startedAt,metaRef,oldParts:m?.parts||[],lastFullAt:mode==='bootstrap'?new Date(startedAt).toISOString():m.lastFullAt};
 }
 // Ghi lại gói tuần: chỉ tuần có quan sát đổi (đồng bộ / nhãn mới đêm nay) hoặc mọi tuần khi dựng lần đầu; xoá gói ngoài cửa sổ; ghi mốc SAU CÙNG
 // (hỏng giữa chừng → đêm sau đọc lại từ mốc cũ, gộp theo mã nên không đôi).
 async function saveObsWindow(win,obs,changedIds){
  const weeks=new Map();for(const o of obs){const w=weekOf(o.at);if(!weeks.has(w))weeks.set(w,[]);weeks.get(w).push(o);}
  const dirty=new Set(win.mode==='bootstrap'?[...weeks.keys()]:obs.filter(o=>win.touched.has(o.id)||changedIds.has(o.id)).map(o=>weekOf(o.at)));
  const parts=win.oldParts.filter(x=>weeks.has(x.week)&&!dirty.has(x.week)),stale=win.oldParts.filter(x=>!weeks.has(x.week)||dirty.has(x.week));
  for(const w of [...dirty].sort()){
   let cur=[],bytes=0,i=0;const flush=async()=>{const id=w+'~'+i++;await sub('obs_weeks').doc(id).set({week:w,rows:cur,updatedAt:iso()});parts.push({id,week:w,n:cur.length});cur=[];bytes=0;};
   for(const o of weeks.get(w)){const b=JSON.stringify(o).length;if(cur.length&&(cur.length>=OBS_PART_ROWS||bytes+b>OBS_PART_BYTES))await flush();cur.push(o);bytes+=b;}
   if(cur.length)await flush();
  }
  const ids=new Set(parts.map(x=>x.id));for(const x of stale)if(!ids.has(x.id))await sub('obs_weeks').doc(x.id).delete();
  await win.metaRef.set({version:1,cursor:new Date(win.startedAt).toISOString(),lastFullAt:win.lastFullAt,parts:parts.sort((a,b)=>a.id<b.id?-1:1),total:obs.length,updatedAt:iso()});
  return {weeksWritten:dirty.size,parts:parts.length};
 }
 // [v5-B3] Danh sách việc cân POS cần biết ngoài món kiểm soát: cân ngẫu nhiên M0 / đồng bộ lại (m0) và cân độc lập M3 (m3) ĐANG CHỜ.
 // Cùng quy tắc POS v4 tự lọc: việc mới nhất trước, mỗi món một việc. POS v5 đọc từ tài liệu đang nghe (0 lượt đọc).
 function planOf(tasks){
  const m0={},m3={};
  for(const t of [...tasks].sort((a,b)=>String(b.createdAt||'')<String(a.createdAt||'')?-1:1)){
   if(t.pending!==true||t.kind!=='weigh_open_units'||!t.itemId||['done','cancelled','superseded'].includes(t.status))continue;
   if((t.sampling==='random_m0'||t.sampling==='resync')&&!m0[t.itemId])m0[t.itemId]=t.id;
   else if(t.sampling==='m3'&&!m3[t.itemId])m3[t.itemId]={taskId:t.id,excludeStaffId:t.excludeStaffId||''};
  }
  return {m0,m3,at:iso()};
 }
 // Gỡ các việc vừa kết thúc khỏi danh sách (trong transaction đã đọc tài liệu điều khiển). Không có danh sách / không đổi → null.
 function planWithout(cur,taskIds){
  const p=cur&&cur.e2Plan;if(!p||typeof p!=='object')return null;const gone=new Set(taskIds);let hit=false;const m0={},m3={};
  for(const [k,v] of Object.entries(p.m0||{}))if(gone.has(v))hit=true;else m0[k]=v;
  for(const [k,v] of Object.entries(p.m3||{}))if(gone.has(v&&v.taskId))hit=true;else m3[k]=v;
  return hit?{m0,m3,at:iso()}:null;
 }
 async function publishPlan(){
  const sn=await sub('tasks').where('pending','==',true).limit(300).get();
  const plan=planOf(sn.docs.map(d=>({...d.data(),id:d.id})));
  try{await base.update({e2Plan:plan,workerStoreVersion:5});}catch(e){if(opts.log)opts.log(e);}
  return plan;
 }
 // [v4-4] Bộ đếm 14 ngày: {ngày: {e2: n, fb: {mã: n}, fbTotal: n}} — giữ trên tài liệu điều khiển (đọc sẵn trong transaction).
 function bumpDaily(map,day,kind,code){
  const out={};for(const k of Object.keys(map||{}).sort().reverse().filter(k=>k!==day).slice(0,13))out[k]=map[k];
  const cur=JSON.parse(JSON.stringify((map||{})[day]||{}));
  if(kind==='e2')cur.e2=(cur.e2||0)+1;else{cur.fb={...(cur.fb||{}),[code]:((cur.fb||{})[code]||0)+1};cur.fbTotal=(cur.fbTotal||0)+1;}
  out[day]=cur;return out;
 }
 // [v4] Thử lại giãn dần: 1, 2, 4, 8 … phút, tối đa 6 giờ — việc hỏng vĩnh viễn không bị đọc lại mỗi nhịp đồng hồ.
 const retryDelay=attempt=>Math.min(60000*2**Math.max(0,attempt-1),6*3600000);
 // [v4-F2] Việc cân POS không có chỗ làm (F1) — nhận theo tiền tố mã việc (E.key) và loại việc.
 const STALE_DAYS=3,DIAG_KINDS=['tare_check','density_proof','recipe_portion_weigh','scan_open_units','spec_confirm','reference_weigh','mixup_reweigh','mixup_group_weigh'];
 function orphanReason(task,cfg){
  const id=String(task.id||'');
  if(task.kind==='weigh_open_units'&&cfg.legacyWeighTasks!==true&&/^(baseline|handover|opened)~/.test(id))return 'Không có chỗ làm ở POS (việc cân '+id.split('~')[0]+')';
  if(DIAG_KINDS.includes(task.kind)&&cfg.diagTasks!==true)return 'Không có chỗ làm ở POS (việc chẩn đoán)';
  return '';
 }
 // Dọn việc treo — MỘT truy vấn (chỉ việc đang chờ, giới hạn 300), ghi gộp một batch, không đọc lại từng việc. Bỏ qua việc đang xử lý
 // một lượt cân (in_progress). Trả số việc đã đóng.
 async function sweepStaleTasks(cfg){
  const snap=await sub('tasks').where('pending','==',true).limit(300).get();
  const at=iso(),cut=now()-STALE_DAYS*86400000,rows=[];
  for(const d of snap.docs){
   const t={...d.data(),id:d.id};if(['done','cancelled','superseded','in_progress'].includes(t.status))continue;
   const why=orphanReason(t,cfg)||(E.ms(t.createdAt)<cut?'Quá hạn '+STALE_DAYS+' ngày chưa có lượt cân phù hợp':'');
   if(why)rows.push([d.ref,{status:E.transition('task',t.status,'VALID_VOID'),pending:false,expired:{reason:why,at},updatedAt:at,revision:(t.revision||0)+1}]);
  }
  for(let i=0;i<rows.length;i+=400){const b=fs.batch();rows.slice(i,i+400).forEach(([r,v])=>b.set(r,v,{merge:true}));await b.commit();}
  // [v5-A4] việc CÒN chờ sau lượt dọn, đếm theo món — lượt học dùng lại thay cho một truy vấn / món. complete=false khi chạm giới hạn.
  const closed=new Set(rows.map(([r])=>r.id)),left={};for(const d of snap.docs)if(!closed.has(d.id)&&d.data().pending===true&&d.data().itemId)left[d.data().itemId]=(left[d.data().itemId]||0)+1;
  sweepStaleTasks.last={left,complete:snap.docs.length<300};
  return rows.length;
 }
 async function learnDay(opts={}){
  const L=opts.learn||learn;if(!L)throw error('Chưa nạp module học');
  const cfg=await config();if(!cfg.enabled)return {skipped:'disabled'};
  const day=new Date(now()+7*3600000).toISOString().slice(0,10),modelRef=sub('models').doc('current'),paramsRef=sub('models').doc('params');
  const [mSn,pSn]=await Promise.all([modelRef.get(),paramsRef.get()]),prev=mSn.exists?mSn.data():{};
  if(prev.day===day&&!opts.force)return {skipped:'done_today'};
  // [v4-F2] Dọn việc treo TRƯỚC khi xét hạ mức (xét hạ mức chặn khi món còn việc chờ). Lỗi dọn không chặn lượt học.
  let swept=0,pendLeft=null;sweepStaleTasks.last=null;try{swept=await sweepStaleTasks(cfg);if(sweepStaleTasks.last&&sweepStaleTasks.last.complete)pendLeft=sweepStaleTasks.last.left;}catch(e){opts.log?.(e);}
  // Hồ sơ đang CHỜ mã cùng phiếu nhận: tính lại mỗi ngày (mã kia đã dùng xong / quá hạn chờ → kết luận). Giới hạn 50.
  const waiting=[];try{for(const x of (await sub('cases').where('status','==','checking').limit(50).get()).docs){const o=x.data();if(o.basis==='waiting_sibling'&&o.originId){await finish(o.originId).catch(()=>{});waiting.push(o.originId);}}}catch(e){}
  const P=L.withDefaults(pSn.exists&&pSn.data().params?pSn.data().params:(opts.params||L.DEFAULT_PARAMS));
  const since=new Date(now()-90*86400000).toISOString();
  // [v4-1a] Quan sát 90 ngày từ gói tuần + phần đổi từ mốc (thay cho đọc lại toàn bộ và dừng khi quá 3000).
  const [win,eSn,cSn,vSn]=await Promise.all([loadObsWindow(since),sub('evidence').where('labeled','==',false).limit(200).get(),sub('controls').limit(501).get(),sub('model_versions').orderBy('createdAt').limit(200).get()]);
  const obs=win.obs,controls=Object.fromEntries(cSn.docs.map(d=>[d.id,data(d)])),at=iso(),writes=[];
  const createdFor=new Set(),mk=(kind,itemId,key,extra)=>{createdFor.add(itemId);return createTask(kind,itemId,key,extra);};   // [v5-A4] món vừa có việc tạo trong lượt này cũng tính là còn việc chờ
  // [Nhân sự 28/10] Mô hình vận hành theo ca thật (28 ngày): một người làm xuyên suốt = mô hình chủ đích, không phải thiếu nhân sự.
  let operating={model:'unknown',recentIds:[],people:[],windowDays:28,recentDays:14,shifts:0};
  try{const shSn=await coll('employee_shifts').where('checkedInAt','>=',new Date(now()-28*86400000).toISOString()).limit(501).get();operating=S.operatingModel(shSn.docs.map(data),{now:now()});}catch(e){if(opts.log)opts.log(e);}
  const independentWanted=[];
  // 1) Nhãn từ kết quả chẩn đoán (quy tắc cố định, kiểm được).
  // Nhãn / cờ «đã chấm» của quan sát chỉ ghi SAU khi models/current đã lưu bền (late[]); nhãn đã tính vào mô hình được nhớ (consumedEvidence)
  // → lỗi giữa chừng thì chạy lại khôi phục đúng kết quả: không mất nhãn (cờ chưa ghi) và không đếm đôi (đã nhớ).
  const late=[],consumed=new Set(prev.consumedEvidence||[]);
  const labels=JSON.parse(JSON.stringify(prev.labels||{})),tareChecks=JSON.parse(JSON.stringify(prev.tareChecks||{})),recipeAudits=JSON.parse(JSON.stringify(prev.recipeAudits||{}));
  const specChecks=JSON.parse(JSON.stringify(prev.specChecks||{})),referenceChecks=JSON.parse(JSON.stringify(prev.referenceChecks||[]));
  for(const ev of eSn.docs.map(data)){
   if(consumed.has(ev.taskId)){late.push([sub('evidence').doc(ev.taskId),{labeled:true,labeledAt:at}]);continue;}
   const r=ev.result||{};let y=null;
   if(ev.kind==='tare_check'){y=Math.abs(r.measuredTareG-r.recordedTareG)>2*(P.measSigma.g||3)?1:0;(tareChecks[r.vesselId]=tareChecks[r.vesselId]||[]).push({recorded:r.recordedTareG,measured:r.measuredTareG});tareChecks[r.vesselId]=tareChecks[r.vesselId].slice(-20);}
   else if(ev.kind==='recipe_portion_weigh'){y=Math.abs(r.measuredG-r.bookG)/r.bookG>0.05?1:0;(recipeAudits[ev.itemId]=recipeAudits[ev.itemId]||[]).push({book:r.bookG,measured:r.measuredG});recipeAudits[ev.itemId]=recipeAudits[ev.itemId].slice(-20);}
   else if(ev.kind==='density_proof'){const it=await coll('inventory_items').doc(ev.itemId).get(),old=Number(it.exists&&it.data().densityGPerMl);y=old>0?(Math.abs(r.density-old)/old>0.03?1:0):1;}
   else if(ev.kind==='scan_open_units')y=(r.unregistered||[]).length>0?1:0;
   else if(ev.kind==='spec_confirm'){y=r.recordedQty>0&&Math.abs(r.labelQty-r.recordedQty)/r.recordedQty>0.02?1:0;(specChecks[ev.itemId]=specChecks[ev.itemId]||[]).push({recorded:r.recordedQty,label:r.labelQty});specChecks[ev.itemId]=specChecks[ev.itemId].slice(-20);}
   else if(ev.kind==='reference_weigh'){y=Math.abs(r.reading-r.known)/r.known>0.01?1:0;referenceChecks.push({known:r.known,reading:r.reading});referenceChecks.splice(0,Math.max(0,referenceChecks.length-20));}
   if(y!==null&&ev.resolves){const l=labels[ev.resolves]=labels[ev.resolves]||{n:0,brierSum:0,pairs:[]},p=Number(ev.posterior)||0;if(!Number.isFinite(l.brierSum))l.brierSum=(Number(l.brier)||0)*(l.n||0);l.n=(l.n||0)+1;l.brierSum+=Math.pow(p-y,2);l.pairs=[...(l.pairs||[]),[p,y]].slice(-(P.calibration.keep||300));}
   late.push([sub('evidence').doc(ev.taskId),{labeled:true,label:y,labeledAt:at}]);consumed.add(ev.taskId);
  }
  // Hiệu chỉnh xác suất từng giả thuyết theo nhãn của quán (Brier ngoài mẫu) — chỉ giả thuyết đạt mới in %.
  const calMaps=Object.fromEntries(Object.entries(labels).map(([h,l])=>[h,L.fitCalibration(l.pairs||[],P)]));
  const evidence={tareChecks,recipeAudits,specChecks,referenceChecks,calibration:calMaps,labelsCount:Object.fromEntries(Object.entries(labels).map(([h,l])=>[h,l.n])),brier:Object.fromEntries(Object.entries(labels).map(([h,l])=>[h,l.brierSum/Math.max(1,l.n)]))};
  // 2) Chấm quan sát mới theo thời gian, baseline học từ các quan sát đã chấm trước đó (mẫu bất thường không học).
  const scored=obs.filter(o=>o.scored),fresh=obs.filter(o=>!o.scored),cusum={...(prev.cusum||{})},created=[];
  let base=L.baseline(scored,P);
  const residuals={};for(const o of scored)if(o.verified&&o.used>0&&o.nWeigh>0&&!o.flagged){const b=L.predict(base,o.itemId,o.unit);(residuals[o.itemId]=residuals[o.itemId]||[]).push({groupKey:o.groupKey,rate:(o.loss-b.estimate*o.used)/o.used});}
  evidence.itemResiduals=residuals;
  // Mã cùng loại cùng phiếu nhận (giả thuyết sai quy cách) — đọc khi cần, 1 truy vấn có giới hạn / phiếu.
  evidence.lots={};const lotFor=async(itemId,ref,selfId)=>{const k=itemId+'|'+ref;if(evidence.lots[k])return;let rows=[];try{if((await coll('receiving_records').doc(ref).get()).exists)rows=(await coll('stock_containers').where('receiveRefId','==',ref).limit(51).get()).docs.map(data).filter(x=>x.itemId===itemId&&!['voided','cancelled'].includes(x.status));}catch(e){}
   const lossOf=id=>obs.filter(q=>q.containerId===id&&q.verified!==false).reduce((a,q)=>a+Math.max(0,Number(q.loss)||0),0);
   evidence.lots[k]={size:rows.length,units:rows.map(x=>({id:x.id,finished:x.status==='finished',frac:Number(x.baseQty)>0?Math.max(Number(x.wasteBase)||0,lossOf(x.id))/Number(x.baseQty):0,finishedAt:x.finishedAt||null}))};};
  for(const o of fresh){
   const upd={scored:true,scoredAt:at};
   if(o.verified&&o.used>0){
    const sc=L.score(o,base,P),acc=o.nWeigh>0?L.accumulate(cusum[o.itemId],sc,P):{S:cusum[o.itemId]||0,alarm:false};cusum[o.itemId]=acc.S;
    Object.assign(upd,{score:{z:sc.z,excess:sc.excess,expected:sc.expected,threshold:sc.threshold,state:sc.state},flagged:sc.abnormal||acc.alarm,accumulated:acc.alarm});
    if(upd.flagged&&!(o.ctx&&o.ctx.fifoDebt)){
     if(o.fromOpen&&o.receiveRefId)await lotFor(o.itemId,o.receiveRefId,o.containerId);
     const hy=L.hypotheses(o,base,evidence,P);Object.assign(upd,{explainedBy:hy.explainedBy,residualQty:hy.residual.qty,ranking:hy.ranking.slice(0,3)});
     // [Nhân sự 28/10] Việc chẩn đoán dạng nhập riêng (bì, tỷ trọng, định mức, rà mã, vật mẫu) chưa có chỗ hiển thị trong danh sách cân cuối ca của POS — không tạo việc
     // không ai làm (việc dở còn chặn hạ mức). Bật lại bằng cfg.diagTasks=true khi POS có dòng tương ứng. «Đếm/cân lại đồng bộ sổ» là cân mã nên vẫn tạo.
     const test=hy.next&&hy.next.test&&(cfg.diagTasks===true||hy.next.test==='resync_recount')?hy.next.test:null,common={obsId:o.id,resolves:hy.next&&hy.next.resolves,posterior:hy.next?hy.posterior[hy.next.resolves]:null,reason:'Chẩn đoán: '+(hy.ranking[0]?.why||'')};
     if(test==='tare_check'&&o.vesselIds?.[0])created.push(mk('tare_check',o.itemId,o.id,{...common,vesselId:o.vesselIds[0],reason:'Kiểm bì dụng cụ — giả thuyết sai bì'}));
     else if(test==='density_proof')created.push(mk('density_proof',o.itemId,o.id,{...common,reason:'Đo lại tỷ trọng — giả thuyết sai tỷ trọng'}));
     else if(test==='recipe_portion_weigh')created.push(mk('recipe_portion_weigh',o.itemId,o.id,{...common,reason:'Cân một phần theo định mức — giả thuyết định mức sai'}));
     else if(test==='scan_open_units')created.push(mk('scan_open_units',o.itemId,o.id,{...common,reason:'Rà mã đang mở / chưa khai — giả thuyết tiêu hao không khai'}));
     else if(test==='reference_weigh')created.push(mk('reference_weigh','_scale',day,{...common,reason:'Cân vật mẫu biết trước khối lượng — giả thuyết cân lệch hệ số'}));
     else if(test==='resync_recount')created.push(mk('weigh_open_units',o.itemId,'resync~'+o.id,{...common,sampling:'resync',reason:'Đếm/cân lại để đồng bộ sổ — giả thuyết lỗi đồng bộ'}));
     // «Tái diễn» chỉ tính bất thường xảy ra SAU lúc món được nâng mức (không đếm hai lần chính sự kiện đã gây nâng mức).
     const ctl=controls[o.itemId]||{level:0,manualFloor:0},raisedAt=ctl.lastEscalationAt||ctl.updatedAt||'',adv=(ctl.level||0)>=2&&!(o.at>raisedAt)?{to:ctl.level}:L.controlAdvice(ctl,[o],base,{},P);
     if(adv.to>(ctl.level||0)&&(cfg.mode==='active')&&operating.model==='single'&&adv.to>=3&&(ctl.level||0)>=1){
      // Mức 3 chỉ thêm cân độc lập (người KHÁC cân). Một người vận hành xuyên suốt → không có người thứ hai: giữ mức hiện tại, dựa vào bằng chứng khách quan
      // (cân vật mẫu, số học tem, phiếu nhận hàng); không tạo việc không bao giờ hoàn thành và không gắn nhãn «thiếu nhân sự».
      independentWanted.push({itemId:o.itemId,obsId:o.id,at});
     }else if(adv.to>(ctl.level||0)&&(cfg.mode==='active')){
      const next=E.control(ctl,adv.to>=3&&ctl.level>=1?'MEASUREMENT_CONFLICT':'PHYSICAL_LOSS');
      writes.push([sub('controls').doc(o.itemId),{...next,storeId:store,itemId:o.itemId,revision:(ctl.revision||0)+1,reasonObsIds:[...(ctl.reasonObsIds||[]),o.id].slice(-20),lastEscalationAt:at,updatedAt:at}]);controls[o.itemId]={...ctl,...next};
      if(next.level>=3)created.push(mk('weigh_open_units',o.itemId,'m3~'+o.id,{sampling:'m3',blind:true,excludeStaffId:o.measuredBy||null,obsId:o.id,reason:'Cân xác nhận độc lập (người khác, không xem số trước)'}));
     }
    }
   }
   late.push([sub('obs').doc(o.id),upd]);Object.assign(o,upd);   // nhãn của chính lượt học: gói tuần ghi ngay sau (mốc dirty che khoảng giữa)
  }
  // 3) Hạ mức theo tiêu chí đã hiệu chuẩn (chỉ khi bật tự hạ; không dưới sàn; mỗi lần một bậc).
  const allScored=obs.filter(o=>o.scored);base=L.baseline(allScored,P);
  const recentFrom=new Date(now()-14*86400000).toISOString(),released=[];
  // ACK thật: mọi thiết bị POS hoạt động gần đây (7 ngày) đã nhận phiên bản yêu cầu hiện hành (revision gốc) — không giả định đã ACK.
  let ackComplete=false;
  if(cfg.mode==='active'&&cfg.autoRelease!==false&&!prev.safeMode&&/^calibrated/.test(String(P.origin||''))){
   const devs=(await sub('devices').orderBy('ackedAt','desc').limit(20).get()).docs.map(data).filter(d=>E.ms(d.ackedAt)>=now()-7*86400000);
   ackComplete=devs.length>0&&devs.every(d=>(Number(d.controlRevision)||0)>=(Number(cfg.revision)||0));
  }
  if(cfg.mode==='active'&&cfg.autoRelease!==false&&!prev.safeMode&&/^calibrated/.test(String(P.origin||'')))for(const [itemId,ctl] of Object.entries(controls)){
   if(!(ctl.level>=1))continue;
   // Chỉ mốc SAU lần đổi mức gần nhất của món (nâng / hạ / sửa sàn): mốc sạch cũ không dùng lại cho một sự cố mới.
   const effective=[recentFrom,ctl.lastEscalationAt,ctl.lastReleaseAt,ctl.updatedAt].filter(Boolean).map(x=>typeof x==='string'?x:new Date(E.ms(x)).toISOString()).sort().pop();
   const recent=allScored.filter(o=>o.itemId===itemId&&o.at>=effective);
   // [v5-A4] số việc còn chờ của món: lấy từ lượt dọn vừa chạy (việc tạo trong lượt học này chưa ghi — y như v4, v4 truy vấn trước khi tạo).
   const pend=pendLeft?{docs:Array(pendLeft[itemId]||createdFor.has(itemId)?1:0).fill(0)}:await sub('tasks').where('itemId','==',itemId).where('pending','==',true).limit(1).get();
   const days=ctl.lastReleaseAt?(now()-E.ms(ctl.lastReleaseAt))/86400000:99,cap=Math.max(1,...recent.map(o=>o.used||0));
   const adv=L.controlAdvice(ctl,recent,base,{typicalUnit:cap/2,daysSinceLastRelease:days,pending:pend.docs.length,ackComplete},P);
   if(adv.action!=='release')continue;
   const clean=recent.filter(o=>!o.flagged&&['random_m0','control','m3'].includes(o.sampling));
   const next=E.control(ctl,'CLEAN_WINDOW_PASSED',{releaseEnabled:true,validPoints:clean.length,activeDays:new Set(clean.map(o=>o.day)).size,usedEnough:true,pending:pend.docs.length,ackComplete,daysSinceLastRelease:days,criteria:P.release});
   if(next.level<ctl.level){writes.push([sub('controls').doc(itemId),{...next,revision:(ctl.revision||0)+1,lastReleaseAt:at,lastReleaseReason:adv.reason,updatedAt:at}]);released.push(itemId);}
  }
  // 4) Cân ngẫu nhiên M0 theo ngân sách (mẫu không thiên lệch cho baseline — lộ trình điều chỉnh 2).
  const budget=Number(cfg.randomM0PerDay??P.sampling?.perDay??2),lastM0={...(prev.lastM0||{})},act={};
  for(const o of allScored)if(o.at>=recentFrom&&o.used>0)act[o.itemId]=(act[o.itemId]||0)+o.used;
  // Ứng viên = món có quan sát + MỌI món đang có mã mở (một truy vấn / lượt học) — món sạch chưa từng có quan sát cũng được lấy mẫu đầu tiên.
  // Xoay vòng: món lâu chưa cân M0 (hoặc chưa từng) trước, hòa thì món dùng nhiều trước — mẫu không thiên về món đã có sự cố.
  const openIds=new Set();if(cfg.mode==='active')try{for(const d of (await coll('stock_containers').where('status','==','open').limit(300).get()).docs)if(d.data().itemId)openIds.add(d.data().itemId);}catch(e){}
  const m0Pool=new Set([...Object.keys(act),...openIds]);
  // [Nhân sự 28/10] Không làm việc thừa: ưu tiên món ĐÃ nằm trong danh sách cân bắt buộc cuối ca (lấy mẫu mà không tốn thêm lần cân); chỉ khi không có món nào
  // như vậy mới thêm tối đa một món ngoài danh sách.
  const mandatory=[];if(cfg.mode==='active')try{for(const d of (await coll('inventory_items').where('shiftCountTiming','in',['close','both']).limit(300).get()).docs)if(d.data().stockManaged!==false)mandatory.push(d.id);}catch(e){}
  const eligible=[...m0Pool].filter(id=>!(controls[id]?.level>=1)&&(!lastM0[id]||lastM0[id]<new Date(now()-2*86400000).toISOString().slice(0,10)));
  const cand=S.pickM0({pool:eligible,mandatory,lastM0,act,budget:Math.max(0,budget)}).ids;
  if(cfg.mode==='active')for(const id of cand){created.push(mk('weigh_open_units',id,'m0~'+day,{sampling:'random_m0',reason:'Cân ngẫu nhiên — dữ liệu mức thường (không phải vì có nghi vấn)'}));lastM0[id]=day;}
  // 5) Hiệu chuẩn có rào hằng tuần (live ±5%), quay lui, kiểm toán mô hình.
  const versions=vSn.docs.map(data);let calib=null,rollback=null,safeMode=!!prev.safeMode;const lastCal=prev.lastCalibratedDay||'';
  if(!lastCal||(Date.parse(day)-Date.parse(lastCal))/86400000>=7){
   const c=L.calibrate(P,allScored,{mode:'live',minValidation:30,stamp:day,evidence:()=>evidence});
   calib={promoted:c.promoted,reason:c.reason,changes:c.record?.changes||[]};
   if(c.promoted&&!versions.some(v=>v.version===P.version)){
    // Bản đang chạy (vd bản mô phỏng nạp từ JS) chưa từng lưu ở model_versions → lưu TRƯỚC khi nhận bản mới, để quay lui được.
    const baseRec={version:P.version,parent:P.version,rollbackRef:P.version,mode:'baseline',dataHash:'baseline',window:{},metricsBefore:{missRate:0},metricsAfter:{missRate:0},changes:[],createdAt:new Date(E.ms(at)-1).toISOString(),params:P};
    writes.push([sub('model_versions').doc(P.version),baseRec]);versions.push(baseRec);
   }
   if(c.promoted){const rec={...c.record,createdAt:at,params:c.params};writes.push([sub('model_versions').doc(c.params.version),rec],[paramsRef,{params:c.params,version:c.params.version,parent:P.version,updatedAt:at}]);versions.push(rec);}
   const lastRec=versions.at(-1);if(lastRec&&lastRec.metricsAfter){const live=L.evaluate(allScored.filter(o=>o.at>=(lastRec.createdAt||'')),P);const rb=L.shouldRollback(lastRec,live);if(rb.rollback){const parent=versions.find(v=>v.version===rb.to);if(parent?.params){writes.push([paramsRef,{params:parent.params,version:parent.version,rolledBackFrom:lastRec.version,updatedAt:at}]);rollback=rb;}else{rollback={...rb,failed:true,reason:'Không tìm thấy bản cha '+rb.to+' để quay lui — chế độ an toàn: dừng tự hạ mức'};safeMode=true;}}}
  }
  const issues=L.auditModels(versions,P);if(rollback&&rollback.failed)issues.push({code:'ROLLBACK_PARENT_MISSING',version:P.version,to:rollback.to});const evalM=L.evaluate(allScored,P);
  const items=Object.fromEntries(Object.values(base.items).map(b=>[b.itemId,{n:b.n,informative:b.informative,days:b.days,estimate:b.estimate,low:b.low,high:b.high,state:b.state,capped:b.capped,level:controls[b.itemId]?.level||0}]));
  const model={day,storeId:store,updatedAt:at,params:{version:P.version,origin:P.origin||null},items,groups:base.groups,excluded:base.excluded,outliers:L.outlierItems(base),drift:L.drift(allScored,L.baseline(allScored.slice(0,Math.floor(allScored.length/2)),P),P),
   labels:Object.fromEntries(Object.entries(labels).map(([h,l])=>{const c=calMaps[h];return [h,{n:l.n,brierSum:l.brierSum,brier:l.brierSum/Math.max(1,l.n),pairs:l.pairs||[],calBrier:c.brier,a:c.a,b:c.b,calibrated:l.n>=P.calibration.minLabels&&c.calibrated}];})),
   coverage90:evalM.coverage90,obs:{total:obs.length,scored:allScored.length,flagged:allScored.filter(o=>o.flagged).length,fifoDebt:allScored.filter(o=>o.ctx?.fifoDebt).length,minutesKnown:allScored.filter(o=>o.minutes!=null).length},
   operating:{model:operating.model,recentIds:operating.recentIds,people:operating.people,windowDays:operating.windowDays,recentDays:operating.recentDays,shifts:operating.shifts,at},
   independentWanted:[...(prev.independentWanted||[]),...independentWanted].slice(-20),
   cusum,lastM0,tareChecks,recipeAudits,specChecks,referenceChecks,released,calibration:calib,rollback,safeMode,modelIssues:issues,lastCalibratedDay:calib?day:lastCal,autoRelease:cfg.autoRelease!==false&&/^calibrated/.test(String(P.origin||''))};
  for(const [ref,val] of writes)await ref.set(val,{merge:true});
  // [Rà soát 23/10 #3] Món vừa nâng mức (hoặc nâng dở ở lượt trước) phải nằm trong danh sách POS thực thi — đối chiếu mỗi lượt.
  if(cfg.mode==='active')await publishControls(Object.entries(controls).filter(([,c])=>Number(c.level)>=1).map(([id])=>id));
  model.consumedEvidence=[...consumed].slice(-400);
  await modelRef.set(model);
  // [v4-1a] Đánh dấu mốc «dở» TRƯỚC khi ghi nhãn quan sát; gói tuần + mốc mới ghi xong mới gỡ. Chết giữa chừng → đêm sau đọc toàn bộ.
  await win.metaRef.set({dirty:true,dirtyAt:at},{merge:true});
  for(const [ref,val] of late)await ref.set(val,{merge:true});
  const lateObs=new Set(late.filter(([r])=>r.path&&r.path.includes('/obs/')).map(([r])=>r.id));
  let obsSync=null;try{obsSync={mode:win.mode,...await saveObsWindow(win,obs,lateObs)};}catch(e){opts.log?.(e);}   // lỗi ghi gói: đêm sau đọc lại từ mốc cũ
  const tasks=(await Promise.all(created)).filter(Boolean);
  if(cfg.mode==='active')try{await publishPlan();}catch(e){opts.log?.(e);}   // [v5-B3]
  return {day,swept,obsSync,scored:fresh.length,flagged:fresh.filter(o=>o.flagged).length,tasks,released,calibration:calib,rollback,issues,operating:operating.model,independentWanted:independentWanted.length};
 }
 async function exception(taskId,staff,reason){
  if(!staff?.id||!String(reason||'').trim())throw Error('Cần người ghi nhận và tình trạng thực tế');
  const ref=sub('tasks').doc(taskId);return fs.runTransaction(async t=>{const s=await t.get(ref);if(!s.exists||['done','cancelled','superseded'].includes(s.data().status))return;
   const at=iso();t.set(ref,{status:E.transition('task',s.data().status,'HANDOVER_EXIT_WITH_EXCEPTION'),exception:{reason:String(reason).slice(0,500),byEmployeeId:staff.id,at},updatedAt:at,revision:(s.data().revision||0)+1},{merge:true});});
 }
 async function bootstrap(guard){
  const cfg=await config();if(!cfg.enabled||!/^\d{4}-\d{2}-\d{2}$/.test(cfg.fromDate||''))return;
  const job=await guard.ref.get(),cursor=job.data().cursor;
  let q=coll('stock_transactions').where('type','==','WASTE').where('businessDate','>=',cfg.fromDate).orderBy('businessDate').orderBy(opts.documentId||'__name__').limit(50);
  if(cursor)q=q.startAfter(cursor.day,cursor.id);
  const s=await q.get();for(const d of s.docs)if(/^finish_.+_WASTE$/.test(d.id))await enqueue('finish',d.id);
  if(s.docs.length===50){const last=s.docs.at(-1);await fs.runTransaction(async t=>{await fence(t,guard);t.set(guard.ref,{cursor:{day:last.data().businessDate,id:last.id}},{merge:true});});await enqueue('bootstrap',job.data().sourceId,true);}
  else{await sweepPrepReview();await fs.runTransaction(async t=>{await fence(t,guard);const cs=await t.get(base);if(cs.exists&&cs.data().settingsRevision===cfg.settingsRevision)t.set(base,{bootstrapFinishedAt:iso()},{merge:true});});}
 }
 async function discoverShift(id,guard){
  const shift=await coll('employee_shifts').doc(id).get();if(!shift.exists||!E.isBarista(shift.data()))return;
  const sh=shift.data(),job=await guard.ref.get(),cursor=job.data().cursor;
  let q=sub('cases').where('interval.to','>',sh.checkedInAt).where('interval.from','<',sh.checkedOutAt||iso()).orderBy('interval.to').orderBy('interval.from').orderBy(opts.documentId||'__name__').limit(50);if(cursor)q=q.startAfter(cursor.to,cursor.from,cursor.id);
  const s=await q.get();for(const row of s.docs)await enqueue(row.data().originKind||'finish',row.data().originId||row.data().sourceId);
  if(s.docs.length===50){const last=s.docs.at(-1);await fs.runTransaction(async t=>{await fence(t,guard);t.set(guard.ref,{cursor:{to:last.data().interval.to,from:last.data().interval.from,id:last.id}},{merge:true});});await enqueue('discover_shift',id,true);}
 }
 async function dependencies(kind,id,guard){
  const job=await guard.ref.get(),parent=sub(kind==='reprice'?'item_links':'shift_links').doc(id).collection('cases');let q=parent.orderBy(opts.documentId||'__name__').limit(50);if(job.data().cursor)q=q.startAfter(job.data().cursor);
  const s=await q.get();for(const row of s.docs)await enqueue(row.data().kind||'finish',row.data().sourceId);
  if(s.docs.length===50){await fs.runTransaction(async t=>{await fence(t,guard);t.set(guard.ref,{cursor:s.docs.at(-1).id},{merge:true});});await enqueue(kind,id,true);}
 }
 async function drain(id){
  const ref=sub('requests').doc(id),token=String(now())+'_'+Math.random().toString(36).slice(2);
  const job=await fs.runTransaction(async t=>{const [s,c]=await Promise.all([t.get(ref),t.get(base)]);if(!s.exists)return null;const j=s.data();if(j.kind!=='measurement'&&(!c.exists||!c.data().enabled))return null;if(!j.dirty||j.leaseUntil>now()||j.nextTryAt>now())return null;t.set(ref,{leaseUntil:now()+120000,nextTryAt:now()+120000,leaseToken:token},{merge:true});return j;});
  if(!job)return false;
  try{
   const guard={ref,token,revision:job.revision};if(job.kind==='finish')await finish(job.sourceId,guard);else if(job.kind==='measurement')await measure(job.sourceId,guard);else if(job.kind==='bootstrap')await bootstrap(guard);else if(['reprice','recompute_shift'].includes(job.kind))await dependencies(job.kind,job.sourceId,guard);else if(job.kind==='discover_shift')await discoverShift(job.sourceId,guard);else if(job.kind==='opened')await opened(job.sourceId,guard);else if(job.kind==='prep_review')await prepReview(job.sourceId,guard);else if(job.kind==='mixup_day')await mixupDay(job.sourceId,guard);else if(job.kind==='alert_review')await alertReview(job.sourceId,guard);else if(job.kind==='sub_review')await subReview(job.sourceId,guard);else await handover(job.sourceId,guard);
   return await fs.runTransaction(async t=>{const s=await t.get(ref);if(!s.exists||s.data().leaseToken!==token)return false;t.set(ref,{dirty:s.data().revision!==job.revision,leaseUntil:0,leaseToken:'',nextTryAt:now(),lastError:'',completedAt:iso()},{merge:true});return true;});
   }catch(e){await fs.runTransaction(async t=>{const s=await t.get(ref);if(!s.exists||s.data().leaseToken!==token)return;if(s.data().revision!==job.revision){t.set(ref,{leaseUntil:0,leaseToken:'',nextTryAt:now()},{merge:true});return;}const attempt=(s.data().attempt||0)+1;t.set(ref,{leaseUntil:0,leaseToken:'',lastError:String(e.message||e),nextTryAt:now()+retryDelay(attempt),attempt},{merge:true});});
    if(opts.onDue)try{await opts.onDue(store);}catch(x){}   // [v5-G1] có việc hẹn thử lại → báo nhịp đồng hồ
    throw e;}
 }
 // [v3-B] POS đã tự ghi kho dòng Engine 2 cần nhưng không giao được lượt cân → đóng việc kèm lý do (không để nằm chờ / lặp hằng ngày).
 // Việc đang xử lý một lượt cân (in_progress) hoặc đã kết thúc thì không đụng. Không tăng revision (không làm mọi máy POS ghi xác nhận lại).
 const FALLBACK_CODES=['manual_entry','missing_unit','no_open_units','unknown_tare','net_mismatch','over_capacity','no_density','no_item','baseline_pending',
  'large_unconfirmed','worker_stale','not_active','rejected','request_failed'];
 async function posFallback(taskId,staff,code,detail=''){
  if(!taskId||!FALLBACK_CODES.includes(code))throw Error('Engine2: lý do không hợp lệ');
  const ref=sub('tasks').doc(taskId);
  return fs.runTransaction(async t=>{
   const [s,c]=await Promise.all([t.get(ref),t.get(base)]);
   if(!s.exists||['done','cancelled','superseded','in_progress'].includes(s.data().status))return false;
   const at=iso(),task=s.data(),note={taskId,itemId:task.itemId||'',itemName:task.itemName||'',sampling:task.sampling||'',code,detail:String(detail||'').slice(0,200),
    byEmployeeId:staff?.id||'',byName:staff?.fullName||'',at};
   t.set(ref,{status:E.transition('task',task.status,'VALID_VOID'),pending:false,posFallback:note,updatedAt:at,revision:(task.revision||0)+1},{merge:true});
   if(c.exists){const plan=planWithout(c.data(),[taskId]);t.update(base,{posFallbacks:[...(c.data().posFallbacks||[]),note].slice(-20),lastPosFallbackAt:at,e2Daily:bumpDaily(c.data().e2Daily,vnDay(now()),'fb',code),...(plan?{e2Plan:plan}:{})});}
   return true;
  });
 }
 // [v3-C] Dấu «bộ xử lý nền còn chạy» — gọi mỗi nhịp đồng hồ của worker, SAU khi chạy lại hàng đợi thành công.
 // [v4] Ghi thẳng (update thất bại khi chưa có tài liệu điều khiển — không tự tạo), không đọc trước: bớt 96 lượt đọc / ngày.
 async function heartbeat(){try{await base.update({workerHeartbeatAt:iso(),workerStoreVersion:5});return true;}catch(e){if(e&&(e.code===5||e.code==='not-found'||/NOT_FOUND|No document/i.test(e.message||'')))return false;throw e;}}
 // [v5-G1] Giờ sớm nhất còn việc hẹn (0 = không có việc nào đang chờ trong hàng). Một truy vấn giới hạn 1.
 async function nextDue(){const s=await sub('requests').where('dirty','==',true).orderBy('nextTryAt').limit(1).get();return s.docs.length?Math.max(Number(s.docs[0].data().nextTryAt)||0,Number(s.docs[0].data().leaseUntil)||0,1):0;}
 async function retryDue(){const s=await sub('requests').where('dirty','==',true).where('nextTryAt','<=',now()).orderBy('nextTryAt').limit(30).get();for(const d of s.docs)try{await drain(d.id);}catch(e){if(opts.log)opts.log(e);}return s.docs.length;}
 return {storeId:store,base,sub,coll,config,posFallback,heartbeat,sweepStaleTasks,tareOf:w=>tareOf(w,tareLookups),enqueue,finish,prepReview,prepPolicy,sweepPrepReview,mixupDay,mixupSweep,alertReview,alertsForCase,sweepAlerts,subReview,sweepSubReviews,handover,opened,ensureCloseTasks,registerVessel,requestMeasurement,requestMeasurementEx,withdraw,measure,createTask,submitEvidence,learnDay,exception,drain,retryDue,nextDue,publishPlan,observation,startPoint};
}
const api={create,tareOf,VERSION:5};
return api;
})(host);


// ════════════════════════ [E3-DỰ BÁO] NHÌN TRƯỚC LƯỢNG BÁN, TỰ CHẤM ĐIỂM ════════════════════════
// Phần TÍNH thuần: không đọc, không ghi, không đụng đường bán. Dữ liệu vào = lượng đã dùng theo ngày × giờ (sale.daySums).
// 1) Học: mức gần đây + nhịp theo THỨ + nhịp theo GIỜ của từng món. Món ít dữ liệu mượn nhịp chung của quán (co về nhóm).
// 2) Trong ngày: cả quán đông / vắng hơn thường lệ thì kéo dự báo theo, rồi mới xét riêng từng món.
// 3) Khoảng bất định lấy từ chính sai số đã mắc ở những ngày trước, không giả định phân phối.
// 4) TỰ CHẤM: mỗi ngày thử lại trên quá khứ (chỉ học từ ngày trước ngày bị chấm). Không hơn cách cũ trên phần để dành → dùng cách cũ.
// Tham khảo ý tưởng: Nixtla statsforecast (khoảng conformal từ kiểm thử cuốn chiếu), nickbitzis/demand-forecast (dự báo → lượng cần nấu).
const forecast=(function(){
 const VERSION=1,DAY=86400000;
 const DEFAULTS={halfLife:14,kStore:2,kItem:6,kHour:6,paceStore:0.4,paceItem:1};
 const LIMITS={minDays:7,minProof:14,window:35,holdout:7,mustWin:0.98,
  serve:{day:0.55,multi:0.6},         // mức đủ hàng khi chọn số mẻ, và mức chắc còn hàng để chưa cần nhắc. Chọn trên quán giả lập
  warn:0.9,                           // (tools/automation/engine3_du_bao.js), CHƯA hiệu chuẩn bằng số thật của quán
  stopShare:0.08,buffer:{day:30,multi:120},morningUntil:17*60};
 const num=v=>{v=Number(v);return Number.isFinite(v)?v:0;};
 const dow=k=>new Date(k+'T12:00:00Z').getUTCDay();
 const gap=(a,b)=>Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/DAY);
 const shift=(k,n)=>new Date(Date.parse(k+'T12:00:00Z')+n*DAY).toISOString().slice(0,10);
 const sum=a=>a.reduce((s,x)=>s+x,0);
 const median=a=>{if(!a.length)return 0;const b=[...a].sort((x,y)=>x-y),m=b.length>>1;return b.length%2?b[m]:(b[m-1]+b[m])/2;};
 // Phân vị có sửa mẫu nhỏ: ít mẫu thì lấy mốc xa hơn (không tỏ ra chắc chắn).
 const quant=(a,p)=>{if(!a.length)return 0;const b=[...a].sort((x,y)=>x-y),n=b.length,up=p>=0.5;
  const i=up?Math.min(n-1,Math.ceil((n+1)*p)-1):Math.max(0,Math.floor((n+1)*p)-1);return b[i];};

 // Dòng bán → lượng dùng theo giờ (giờ VN). Bill huỷ: dòng đảo trừ lại đúng giờ của dòng gốc.
 function summarize(rows,date){
  const q={},hourOf={},vn=t=>new Date(Date.parse(t)+7*3600000).getUTCHours(),seen=new Set();
  const add=(id,h,v)=>{const a=q[id]||(q[id]=new Array(24).fill(0));a[h]+=v;};
  const list=(rows||[]).filter(r=>r&&(r.prepId||r.itemId)&&Number.isFinite(Date.parse(r.createdAt)));
  for(const r of list)if(r.type==='CONSUMPTION'){if(r.id&&seen.has(r.id))continue;seen.add(r.id);const h=vn(r.createdAt);if(r.id)hourOf[r.id]=h;add(r.prepId||r.itemId,h,-num(r.qty));}
  for(const r of list)if(r.type==='ADJUSTMENT'&&(r.reversal===true||/XOÁ ĐƠN/.test(String(r.reason||r.note||'')))){
   if(r.id&&seen.has(r.id))continue;seen.add(r.id);const g=hourOf[String(r.id||'').replace(/^reversal_/,'')];add(r.prepId||r.itemId,g===undefined?vn(r.createdAt):g,-num(r.qty));}
  const out={};
  for(const [id,a] of Object.entries(q)){   // hoàn rơi khác giờ (dữ liệu cũ) → dồn phần âm vào các giờ có bán, tổng ngày giữ đúng
   let neg=0;for(let h=0;h<24;h++)if(a[h]<0){neg-=a[h];a[h]=0;}
   const T=sum(a);if(!(T-neg>1e-9))continue;
   const o={};for(let h=0;h<24;h++){const v=Math.round(a[h]*(T-neg)/T*100)/100;if(v>0)o[h]=v;}
   if(Object.keys(o).length)out[id]=o;
  }
  return {date,q:out};
 }
 // Gói ngày → mảng 24 giờ; bỏ ngày quán không bán gì (đóng cửa không phải là «bán 0»).
 function prepare(days){
  const m=new Map();
  for(const d of days||[]){
   if(!d||!d.date)continue;const q={};
   for(const [id,o] of Object.entries(d.q||{})){const a=new Array(24).fill(0);for(const [h,v] of Object.entries(o||{}))if(h>=0&&h<24)a[h]=Math.max(0,num(v));const t=sum(a);if(t>0)q[id]={h:a,t};}
   if(Object.keys(q).length)m.set(d.date,{date:d.date,w:dow(d.date),q,approx:d.approx===true});
  }
  return [...m.values()].sort((a,b)=>a.date<b.date?-1:1);
 }
 const cumOf=share=>{const c=[0];for(let h=0;h<24;h++)c.push(c[h]+share[h]);const T=c[24]||1;return c.map(x=>x/T);};
 const at=(cum,min)=>{const m=Math.max(0,Math.min(1440,min)),h=Math.min(23,Math.floor(m/60));return cum[h]+(cum[h+1]-cum[h])*(m-h*60)/60;};

 function fit(ready,today,P){
  P={...DEFAULTS,...P};
  const days=ready.filter(d=>d.date<today);if(!days.length)return null;
  const ids=[...new Set(days.flatMap(d=>Object.keys(d.q)))],N=days.length;
  const age=days.map(d=>Math.pow(0.5,gap(d.date,today)/P.halfLife)),W=sum(age);
  const tot=(d,id)=>d.q[id]?d.q[id].t:0,items={};
  // Mức thô (để cộng được các món khác đơn vị) → chỉ số quán từng ngày → hệ số theo thứ của quán.
  const rough={},sold={};
  for(const id of ids){const v=days.map(d=>tot(d,id));sold[id]=v.filter(x=>x>0).length;const md=median(v);rough[id]=md>0?md:sum(v)/N;}
  const gw=id=>sold[id]/N,GW=sum(ids.map(gw));
  const idx=days.map(d=>sum(ids.map(id=>gw(id)*Math.min(4,tot(d,id)/rough[id])))/GW);
  const lvl=sum(idx.map((x,i)=>x*age[i]))/W||1;
  const store=new Array(7).fill(0).map((_,w)=>{let a=P.kStore,n=P.kStore;days.forEach((d,i)=>{if(d.w===w){a+=Math.min(3,idx[i]/lvl);n++;}});return Number.isFinite(P.kStore)?a/n:1;});
  // Nhịp giờ chung.
  const hs=new Array(24).fill(0);
  days.forEach((d,i)=>{for(const id of Object.keys(d.q))for(let h=0;h<24;h++)hs[h]+=age[i]*gw(id)*d.q[id].h[h]/rough[id];});
  const HS=sum(hs)||1,shareS=hs.map(x=>x/HS),cumS=cumOf(shareS);
  for(const id of ids){
   const v=days.map((d,i)=>tot(d,id)/store[d.w]),md=median(v),mad=1.4826*median(v.map(x=>Math.abs(x-md)));
   const cap=x=>md>0&&mad>0?Math.max(md-4*mad,Math.min(md+4*mad,x)):x;   // một ngày đột biến không kéo lệch mức thường
   const L=sum(v.map((x,i)=>cap(x)*age[i]))/W;if(!(L>0))continue;
   const f=store.map((s,w)=>{if(!Number.isFinite(P.kItem))return s;let a=P.kItem*s,n=P.kItem;days.forEach(d=>{if(d.w===w){a+=Math.min(3*s,tot(d,id)/L);n++;}});return a/n;});
   const hi=shareS.map(x=>x*P.kHour);
   days.forEach((d,i)=>{if(!d.approx&&d.q[id])for(let h=0;h<24;h++)hi[h]+=age[i]*d.q[id].h[h]/L;});
   items[id]={id,level:L,f,cum:cumOf(hi),g:gw(id),n:sold[id]};
  }
  return {v:VERSION,today,days:N,store,cumS,items,params:P};
 }
 const dayMean=(M,id,date)=>{const b=M.items[id];return b?b.level*b.f[dow(date)]:0;};
 // Cả quán hôm nay nhanh / chậm bao nhiêu lần so với thường lệ, đã co về 1 khi mới bán ít.
 function pulse(M,date,nowMin,used){
  let a=0,b=0,G=0;for(const it of Object.values(M.items)){const D=dayMean(M,it.id,date);if(!(D>0))continue;a+=it.g*Math.min(4,num(used&&used[it.id])/D);b+=it.g*at(it.cum,nowMin);G+=it.g;}
  const done=G?b/G:0;if(!(done>0.02)||!(a>0))return {m:1,done};   // chưa có bill nào: quán mở trễ, chưa kết luận là vắng
  const w=done/(done+M.params.paceStore);return {m:Math.max(0.3,Math.min(3,1+w*(a/b-1))),done};
 }
 // Lượng bán ước cho phần còn lại của ngày `date`.
 function today(M,id,date,nowMin,used,ps){
  const b=M.items[id];if(!b)return null;
  const D=dayMean(M,id,date),done=at(b.cum,nowMin),U=num(used&&used[id]);ps=ps||pulse(M,date,nowMin,used);
  let m=ps.m;if(done>0.02&&D>0&&(U>0||ps.m!==1)){const w=done/(done+M.params.paceItem);m*=Math.max(0.2,1+w*(U/(D*done*ps.m)-1));}
  m=Math.max(0.2,Math.min(4,m));
  return {rate:D*m,rest:D*m*(1-done),day:U+D*m*(1-done),done,pace:m,usual:D};
 }
 // Cách cũ («Nên nấu» của POS đang chạy): trung vị 14 ngày, một nhịp giờ cho mọi món, không phân biệt thứ.
 function oldFit(ready,todayKey){
  const days=ready.filter(d=>d.date<todayKey).slice(-14);if(!days.length)return null;
  const sh=new Array(24).fill(0);let n=0;
  for(const d of days){const h=new Array(24).fill(0);for(const x of Object.values(d.q))for(let i=0;i<24;i++)h[i]+=x.h[i];const T=sum(h);if(!T)continue;n++;for(let i=0;i<24;i++)sh[i]+=h[i]/T;}
  const items={};for(const id of new Set(days.flatMap(d=>Object.keys(d.q))))items[id]=median(days.map(d=>d.q[id]?d.q[id].t:0));
  return {cum:cumOf(sh),items};
 }
 function oldRest(O,id,nowMin,U){const d=O.items[id]||0,done=at(O.cum,nowMin),pace=done>0.1?U/done:d,w=Math.min(1,done/0.5);return (w*pace+(1-w)*d)*(1-done);}

 const POINTS=[0,0.25,0.5,0.75],bucket=done=>done<0.12?0:done<0.38?1:done<0.63?2:3;
 // Chấm một ngày đã qua: đứng ở 4 thời điểm, chỉ biết những gì lúc đó biết.
 function scoreDay(M,O,d){
  const out=[],usedAt=H=>Object.fromEntries(Object.entries(d.q).map(([id,x])=>[id,sum(x.h.slice(0,H))]));
  POINTS.forEach((p,b)=>{
   let H=0;while(H<23&&M.cumS[H+1]<=p+1e-9)H++;if(p>0&&M.cumS[H]<p-0.12)H++;
   const used=usedAt(H),ps=pulse(M,d.date,H*60,used);
   for(const id of Object.keys(M.items)){
    if(d.approx&&p>0)continue;                       // ngày chỉ có tổng (bản tổng hợp cũ): không chấm giữa ngày
    const it=M.items[id],real=(d.q[id]?d.q[id].t:0)-(used[id]||0),t=today(M,id,d.date,H*60,used,ps);
    out.push({id,b,g:it.g/it.level,real,moi:t.rest,cu:O?oldRest(O,id,H*60,used[id]||0):null,scale:t.rest+0.05*it.level});
   }
  });
  return out;
 }
 const wape=(rows,k)=>{let a=0,b=0;for(const r of rows){a+=r.g*Math.abs(r[k]-r.real);b+=r.g*r.real;}return b>0?a/b:null;};
 const GRID=(()=>{const o=[];for(const halfLife of [7,14,30])for(const [kStore,kItem] of [[Infinity,Infinity],[2,Infinity],[2,4]])o.push({halfLife,kStore,kItem});return o;})();
 const PACE=(()=>{const o=[];for(const paceStore of [0.15,0.5,2])for(const paceItem of [0.3,1,4])o.push({paceStore,paceItem});return o;})();
 // Học + tự chấm. nghi(): nhường máy giữa các ngày để không khựng màn bán.
 async function learnFrom(daysIn,todayKey,opts={}){
  const nghi=opts.nghi||(()=>null),ready=prepare(daysIn).filter(d=>d.date<todayKey&&gap(d.date,todayKey)<=(opts.window||LIMITS.window));
  const n=ready.length,base={v:VERSION,today:todayKey,days:n,params:{...DEFAULTS},use:'cu',state:'dang_hoc',err:null,errOld:null,tested:0};
  if(n<LIMITS.minDays)return {...base,M:null,O:oldFit(ready,todayKey),res:null,why:'mới có '+n+' ngày bán, cần '+LIMITS.minDays};
  const tests=ready.slice(LIMITS.minDays),run=async(P,ds)=>{const rows=[];for(const d of ds){const M=fit(ready,d.date,P);rows.push(...scoreDay(M,oldFit(ready,d.date),d).map(r=>({...r,date:d.date})));await nghi();}return rows;};
  const pick=async ds=>{let best=null;const thu=async P=>{const e=wape(await run(P,ds),'moi');if(e!==null&&(!best||e<best.e-0.002))best={P,e};};   // hơn không đáng kể thì giữ bộ đơn giản
   for(const g of [{},...GRID])await thu({...DEFAULTS,...g});const g0=best?best.P:DEFAULTS;for(const p of PACE)await thu({...g0,...p});return best?best.P:{...DEFAULTS};};
  if(tests.length<LIMITS.minProof-LIMITS.minDays){const M=fit(ready,todayKey,DEFAULTS);return {...base,M,O:oldFit(ready,todayKey),res:null,why:'mới có '+n+' ngày bán, cần '+LIMITS.minProof+' ngày để tự chấm'};}
  // Phần để dành: chọn bộ tham số ở các ngày trước, chấm trên các ngày cuối chưa dùng để chọn.
  const h=Math.min(LIMITS.holdout,Math.max(3,Math.floor(tests.length/2))),truoc=tests.slice(0,-h),sau=tests.slice(-h);
  const P0=truoc.length>=4?await pick(truoc):{...DEFAULTS},proof=await run(P0,sau),err=wape(proof,'moi'),errOld=wape(proof,'cu');
  const thang=err!==null&&errOld!==null&&err<errOld*LIMITS.mustWin&&errOld-err>0.005,P=tests.length>=10?await pick(tests):P0;
  const all=await run(P,tests),M=fit(ready,todayKey,P);
  // Sai số tương đối theo thời điểm trong ngày; món nào hay lệch hơn thì khoảng rộng hơn (co về mức chung khi ít mẫu).
  const pool=[[],[],[],[]],theo={};
  for(const r of all){if(!(r.scale>0))continue;const z=(r.real-r.moi)/r.scale;pool[r.b].push(z);(theo[r.id]=theo[r.id]||[]).push(Math.abs(z));}
  const chung=median(Object.values(theo).flat())||0.2,rong={};
  for(const [id,a] of Object.entries(theo)){const k=8,ng=a.length/POINTS.length;rong[id]=Math.max(0.5,Math.min(3,(k+ng*(median(a)/chung))/(k+ng)));}
  let trong=0,dem=0;for(const r of proof){if(!(r.scale>0))continue;const z=(r.real-r.moi)/r.scale,s=rong[r.id]||1;dem++;if(z>=quant(pool[r.b],0.1)*s&&z<=quant(pool[r.b],0.9)*s)trong++;}
  return {...base,params:P,use:thang?'moi':'cu',state:'da_cham',err,errOld,tested:h,cover80:dem?trong/dem:null,M,O:oldFit(ready,todayKey),res:{pool,rong},
   why:thang?'sai ít hơn cách cũ trên '+h+' ngày để dành':'chưa hơn cách cũ trên '+h+' ngày để dành'};
 }

 // Nhu cầu từ bây giờ tới phút `to` (có thể sang các ngày sau: 1440 = hết hôm nay). p = mức đủ hàng (0,5 = trung bình).
 function demand(K,id,date,nowMin,used,to,p,ps){
  const M=K&&K.M,b=M&&M.items[id];if(!b)return null;
  const t=today(M,id,date,nowMin,used,ps),phan=[];
  phan.push([t.rate*Math.max(0,at(b.cum,Math.min(1440,to))-t.done),bucket(t.done)]);
  for(let k=1;to>k*1440;k++){const c=at(b.cum,Math.min(1440,to-k*1440));phan.push([dayMean(M,id,shift(date,k))*c,0]);}
  const mean=sum(phan.map(x=>x[0]));if(!K.res||p===undefined||p===0.5)return mean;
  const s=K.res.rong[id]||1,le=Math.sqrt(sum(phan.map(([m,bk])=>{const e=quant(K.res.pool[bk],p)*s*(m+0.05*(m>0?b.level:0)*Math.min(1,m/b.level*4));return e*e;})));
  return Math.max(0,p>0.5?mean+Math.max(0,le):mean-le);
 }
 // Phút hết hàng: trung bình và sớm nhất (mức 90%).
 function runout(K,id,date,nowMin,used,avail,maxMin=1440,ps){
  const tim=p=>{for(let m=nowMin;m<=maxMin;m+=5)if(demand(K,id,date,nowMin,used,m,p,ps)>avail+1e-9)return m;return null;};
  return {mean:tim(0.5),early:tim(0.9)};
 }
 const THU=['Chủ nhật','thứ Hai','thứ Ba','thứ Tư','thứ Năm','thứ Sáu','thứ Bảy'],pt=x=>Math.round(Math.abs(x)*100)+'%';
 function reasons(K,id,date,t,ps){
  const o=[],f=K.M.items[id].f,tb=sum(f)/7,w=dow(date);
  if(Math.abs(f[w]/tb-1)>=0.12)o.push(THU[w]+' thường bán '+(f[w]>tb?'hơn':'kém')+' '+pt(f[w]/tb-1));
  if(ps.done>0.1&&Math.abs(ps.m-1)>=0.12)o.push('hôm nay quán đang '+(ps.m>1?'đông':'vắng')+' hơn '+pt(ps.m-1));
  else if(t.done>0.15&&Math.abs(t.pace-1)>=0.2)o.push('món này hôm nay bán '+(t.pace>1?'nhanh':'chậm')+' hơn '+pt(t.pace-1));
  return o;
 }
 /* Nên nấu bao nhiêu. o: {prep, date, nowMin, leadMin, used:{}, stock, pending, cookedToday, pickRatio(prep,raw,'up'|'down')}.
  * Trả cùng dạng với cách cũ + khoảng + lý do. null = chưa cần nấu. */
 function cook(K,o){
  const Y=num(o.prep.batchYield),id=o.prep.id,b=K&&K.M&&K.M.items[id];if(!(Y>0)||!b)return null;
  const eod=o.prep.shelfLifeType==='endOfDay',loai=eod?'day':'multi',L=o.leadMin,now=o.nowMin,B=LIMITS.buffer[loai],q=LIMITS.serve[loai];
  const ps=pulse(K.M,o.date,now,o.used),t=today(K.M,id,o.date,now,o.used,ps),dm=(to,p)=>demand(K,id,o.date,now,o.used,to,p,ps);
  if(1-at(b.cum,now+L)<LIMITS.stopShare)return null;
  const avail=Math.max(0,num(o.stock))+Math.max(0,num(o.pending));
  if(avail>=dm(Math.min(1440,now+L+B),LIMITS.warn))return null;
  let kind,need,capped=false;
  // Lúc mẻ mới xong thì tồn cũ còn chừng này; bán hụt trong lúc chờ nấu không nấu bù được.
  const mat=Math.min(avail,dm(now+L,0.5));
  if(eod){
   const toi=o.cookedToday?1440:Math.max(LIMITS.morningUntil,now+L+B);kind=o.cookedToday?'topup':'morning';need=dm(toi,q)-dm(now+L,0.5)-(avail-mat);
   if(!o.cookedToday)need=dm(toi,q)-avail;
  }else{kind='restock';need=dm(2880,q)-dm(now+L,0.5)-(avail-mat);}
  let ratio=o.pickRatio(o.prep,Math.max(0.01,need)/Y,'up');
  if(!eod){
   // Đúng hạn dùng khai cho món; chưa khai số giờ thì tạm lấy 12. Mẻ nhỏ nhất vẫn hơn lượng bán kịp → gợi ý mẻ nhỏ nhất.
   const han=o.prep.shelfLifeType==='hours'?(num(o.prep.shelfLifeHours)>0?num(o.prep.shelfLifeHours):12)*60:7*1440,ban=dm(now+L+han,0.5)-dm(now+L,0.5);
   if(ratio!=null&&ratio*Y>ban){const d=o.pickRatio(o.prep,ban/Y,'down')??o.pickRatio(o.prep,0.01,'up');if(d!=null&&d<ratio){ratio=d;capped=true;}}
  }
  if(ratio==null)return null;
  const r=runout(K,id,o.date,now,o.used,avail,1440,ps);
  return {ratio,qty:ratio*Y,kind,capped,runoutMin:r.mean,runoutEarly:r.early,dayEst:t.day,dayLow:num(o.used&&o.used[id])+dm(1440,0.1),dayHigh:num(o.used&&o.used[id])+dm(1440,0.9),avail,reasons:reasons(K,id,o.date,t,ps),smart:true};
 }
 // Lô sẽ hết hạn trước khi bán kịp: chỉ báo khi bán NHANH (mức 80%) vẫn dư. toMin = phút hết hạn tính từ 0 giờ hôm nay.
 function leftover(K,o){
  const nhanh=demand(K,o.id,o.date,o.nowMin,o.used,o.toMin,0.8),tb=demand(K,o.id,o.date,o.nowMin,o.used,o.toMin,0.5);
  if(nhanh===null)return null;const du=num(o.stock)-nhanh;
  return du>0.1*num(o.stock)?{atLeast:du,likely:Math.max(du,num(o.stock)-tb)}:null;
 }
 return {VERSION,DEFAULTS,LIMITS,summarize,prepare,fit,today,pulse,oldFit,oldRest,learn:learnFrom,demand,runout,cook,leftover,shift,dow};
})();

// Tạo ngữ cảnh cố định theo quán từ Firebase chưa bọc. Không đổi quán toàn cục
// giữa hai lời gọi bất đồng bộ. POS cũ vẫn init qua GieoData đã bọc sẵn.
function createEngine(options) {
  const {storeId,fstore,db,items=[],rules=[]}=options;
  storeKey(storeId);
  if (!fstore || !db) throw Error('Thiếu Firestore hoặc RT');
  const fs={collection:p=>fstore.collection(pathFor(p,storeId)),
    runTransaction:(...args)=>fstore.runTransaction(...args),batch:()=>fstore.batch()};
  const rt={ref:p=>p===undefined&&storeId==='gg01'?db.ref():db.ref(pathFor(p,storeId))};
  const engine=makeInventory(host);
  engine.init({app:'quanly',state:{_shiftInventoryCountStatePOS:()=>({lines:[]})},
    getItems:()=>items,getRefillRule:id=>rules.find(r=>r.itemId===id)||null,
    getBiggestPackagingUnit:it=>(it.packagingUnits||[]).map(p=>({label:p.name,baseQty:Number(p.baseQty)}))
      .filter(p=>p.baseQty>0).sort((a,b)=>b.baseQty-a.baseQty)[0]||null,
    ...options,storeId,fstore:fs,db:rt,
    businessDate:options.businessDate||(()=>new Date(engine.clock.now()+7*3600000).toISOString().slice(0,10))});
  return engine;
}
function create(options) {
  const inventory=createEngine(options);
  const intelligence=storeAPI.create({storeId:options.storeId,inventory,
    fstore:options.fstore,now:()=>inventory.clock.now(),documentId:options.documentId,
    onDue:options.onDue,log:options.log});
  return Object.freeze({storeId:options.storeId,inventory,intelligence,
    status:async()=>stateOf(await intelligence.config(),inventory.clock.now())});
}

function createEngine2Worker({db,rt,FieldValue,now=Date.now,documentId,onDue,saleCore}){
 const E=policy, create=storeAPI.create;
 const services=new Map(), during=singleFlight();
 function service(store){
  let shared=null;
  storeKey(store);
  if(!services.has(store))services.set(store,create({storeId:store,fstore:db,now,documentId,onDue,log:e=>console.error('Engine2',store,e.message),
   getEngine:async()=>shared||(shared=createEngine({storeId:store,fstore:db,db:rt,FieldValue,now,saleCore,items:[],rules:[]})),
   getInventory:async (itemId,knownItem)=>{
    const [item,rules]=await Promise.all([knownItem||db.collection(E.collection('inventory_items',store)).doc(itemId).get(),db.collection(E.collection('refill_rules',store)).where('itemId','==',itemId).limit(2).get()]);
    if(!item.exists)throw Error('Không đọc được nguyên liệu');
    return createEngine({storeId:store,fstore:db,db:rt,FieldValue,now,saleCore,items:[{...item.data(),id:itemId}],rules:rules.docs.map(d=>({...d.data(),id:d.id}))});
   }
  }));return services.get(store);
 }
 async function source(store,kind,id,before,after){
  if(kind==='stock_transactions'){
   const owned=after?.engine2Owner?after:before?.engine2Owner?before:null;
   if(owned&&before&&E.stable(before)!==E.stable(after)){const op=await service(store).sub('operations').doc(owned.shiftWeighOp).get();if(op.exists)await service(store).enqueue('measurement',op.data().measurementId);return;}
   // Lệch NL khi nấu mẻ BTP vừa được POS gắn «Chờ quản lý duyệt» → Engine 2 tự xử lý (store tự chặn ngày trước ngày áp dụng).
   if(E.PREP_ROW.test(id)&&after?.needsReview===true&&before?.needsReview!==true){await service(store).enqueue('prep_review',id);return;}
   // [05/11 nhập sai] Dòng lệch vừa được đánh dấu «đã xác minh nhập sai» (POS / engine / Engine 2) → xét lại hồ sơ
   // (store chỉ xét dòng đã duyệt khi Engine 2 đã có hồ sơ của dòng đó).
   if(E.PREP_ROW.test(id)&&after&&after.entryErrorConfirmed===true&&before?.entryErrorConfirmed!==true){await service(store).enqueue('prep_review',id);return;}
   if(!/^finish_.+_WASTE$/.test(id)||![before,after].some(d=>d?.type==='WASTE'))return;
   await service(store).enqueue('finish',id);
  }else if(kind==='duty_cases'){
   // Vụ lệch đếm BTP / cân NL cuối ngày vừa tạo → xét «pha nhầm trong nhóm dễ nhầm» cho ngày đó (store tự lọc nhóm + ngày áp dụng).
   if(!before&&after?.businessDate)await service(store).enqueue('mixup_day',after.businessDate);
   // Vụ lệch chốt / đổi trạng thái → xếp lại thông báo «Lệch đếm BTP» / «Lệch lớn» của chính vụ đó.
   if(after&&before?.status!==after.status)await service(store).alertsForCase({...after,id});
  }else if(kind==='alerts'){
   if(!before&&['prep_count_variance','duty_case','handover_variance','shift_weigh_large_deviation'].includes(after?.type))await service(store).enqueue('alert_review',id);
   // BTP âm: phiếu «chờ xác nhận bù» / «chưa giải thích» vừa ghi (thông báo prep_shortage_recon) → Engine 2 tự đối chiếu.
   if(after?.type==='prep_shortage_recon'&&after.reconId&&(!before||before.status!==after.status))await service(store).enqueue('sub_review',after.reconId);
  }else if(kind==='stock_containers'){
   if(after?.status==='finished'&&Number(after.wasteBase)>0&&after.wasteBasis==='unit_engine'&&(before?.status!==after.status||before?.wasteBase!==after.wasteBase))await service(store).enqueue('finish','finish_'+id+'_WASTE');
   if(after?.status==='open'&&(before?.status!=='open'||before?.openedAt!==after.openedAt))await service(store).enqueue('opened',id);
  }else if(kind==='employee_shifts'&&[before,after].some(d=>E.isBarista(d))&&E.stable(before)!==E.stable(after))await service(store).enqueue('handover',id);
  else if(kind==='price_history'&&E.stable(before)!==E.stable(after)){for(const item of new Set([before?.itemId,after?.itemId].filter(Boolean)))await service(store).enqueue('reprice',item);}
 }
 // Lượt học mỗi ngày (store tự chặn chạy lại trong ngày); lỗi học không chặn hàng đợi nghiệp vụ.
 // [v5-A1] Bốn lượt quét đi CÙNG lượt học và chỉ chạy khi hôm nay chưa học: kiểm mốc bền (models/current.day, 1 lượt đọc) TRƯỚC khi
 // quét — instance khởi động lạnh không quét lại; một lần đọc cấu hình dùng chung cho cả bốn lượt quét.
 const learn=store=>during(storeKey(store),null,()=>learnOnce(store));
 const learned=new Map(),learnOnce=async store=>{const day=new Date(now()+7*3600000).toISOString().slice(0,10);if(learned.get(store)===day)return {skipped:'memo'};try{
   const sv=service(store),[cur,cfg]=await Promise.all([sv.sub('models').doc('current').get(),sv.config()]);
   if(cur.exists&&cur.data().day===day){learned.set(store,day);return {skipped:'done_today'};}
   if(!cfg.enabled){learned.set(store,day);return {skipped:'disabled'};}
   await sv.sweepPrepReview(cfg).catch(e=>console.error('Engine2 prep sweep',store,e.message));await sv.mixupSweep(cfg).catch(e=>console.error('Engine2 mixup sweep',store,e.message));await sv.sweepAlerts(cfg).catch(e=>console.error('Engine2 alert sweep',store,e.message));await sv.sweepSubReviews(cfg).catch(e=>console.error('Engine2 sub sweep',store,e.message));
   const r=await sv.learnDay({params:params||undefined});if(r)learned.set(store,day);return r;}catch(e){console.error('Engine2 learn',store,e.message);return null;}};
 // tick(store,{learn}): learn=false → không thử lượt học (nhịp đồng hồ chỉ bật khi sang ngày mới). Trả {n, learned}.
 // Chỉ đăng ký MỘT bộ nghe trên bảng giá dùng chung, kể cả gg02.
 async function priceChanged(stores,id,before,after) {
   const targets=[...new Set(stores)].map(storeKey);
   return Promise.all(targets.map(store=>source(store,'price_history',id,before,after)));
 }
 return {service,source,priceChanged,learn,drain:(store,id)=>service(store).drain(id),nextDue:store=>service(store).nextDue(),
  // Dấu «còn sống» ghi mù (0 lượt đọc) — nhịp không có tín hiệu vẫn giữ dấu cho POS / quanlygieo2.
  beat:store=>service(store).heartbeat(),
  tick:async(store,o={})=>{const n=await service(store).retryDue();
  // [v3-C] Dấu «bộ xử lý nền còn chạy» — chỉ sau khi chạy lại hàng đợi thành công; POS chỉ giao lượt cân khi dấu còn mới (45 phút).
  await service(store).heartbeat().catch(e=>console.error('Engine2 heartbeat',store,e.message));
  const r=o.learn===false?null:await learn(store);return {n,learned:!!r};}};
}


// Chỉ cài cầu nối POS một lần mỗi trang. Quản lý và Node không cài bộ nghe POS.
let pos=null;
function attachPOS(){
  if(pos) return pos;
  if (node || !host.document || !host.UnitEngine) throw Error('Cần môi trường trình duyệt POS');
  pos=makeBridge(host);
  host.GieoEngine2POS=pos;
  pos.install();
  return pos;
}
function makeBridge(window) {
const UnitEngine=window.UnitEngine, UnitEngine2Store=storeAPI;
const E=window.UnitEngine2,S=window.UnitEngine2Staffing||null;
let service=null,state=null,unsubscribe=null,journal=null,flushing=false,ackSent='';
let vesselCache={at:0,list:null},taskCache={day:'',at:0,promise:null};
const ensured=new Set();                              // [v5-B1] 'ngày|món' đã có việc cân cuối ngày
const WAIT_BUDGET_MS=4000;let waitUsed=0,waitDay='';    // [v5-B5] trần chờ Engine 2 cho cả lần kết ca (tính lại khi sang ngày / mở lại danh sách)
const CYCLE='c';                                   // một việc «cân cuối ngày» cố định cho mỗi (ngày, món)
const TASK_CACHE_MS=15000,VESSEL_CACHE_MS=60000;
const active=()=>['ready','stale'].includes(stateOf(state));
const BRIDGE_VERSION=5;
const workerFresh=()=>stateOf(state)==='ready';
async function ack(){
 if(!service||!state?.enabled)return;const signature=E.stable([state.mode,state.settingsRevision,state.revision,state.controlledItemIds,BRIDGE_VERSION]);if(ackSent===signature)return;
 try{const key='gieo_engine2_device_'+service.storeId;let id=localStorage.getItem(key);if(!id){id=crypto.randomUUID();localStorage.setItem(key,id);}await service.sub('devices').doc(id).set({storeId:service.storeId,protocolVersion:1,inventoryVersion:UnitEngine.VERSION,controlRevision:state.revision||0,settingsRevision:state.settingsRevision||0,bridgeVersion:BRIDGE_VERSION,storeVersion:UnitEngine2Store.VERSION||null,ackedAt:new Date(UnitEngine.clock.now()).toISOString()},{merge:true});ackSent=signature;}catch(e){console.warn('Engine2 chưa xác nhận thiết bị',e.message);}
}
function init(){
 if(service||typeof POS_STORE==='undefined'||!POS_STORE.storeId||!window.UnitEngine2Store||!window.GieoData)return;
 const store=POS_STORE.storeId;
 if(UnitEngine.storeId && UnitEngine.storeId!==store)throw conflict('POS và kho khác điểm bán');
 service=UnitEngine2Store.create({storeId:store,fstore,collection:k=>GieoData.collFor(k+'_gieogieo',store)});journal=E.outbox(localStorage,store);
 const current=service;
 unsubscribe=service.base.onSnapshot(s=>{
  if(current!==service)return;
  const next=s.exists?s.data():null;
  if(E.stable([state?.revision,state?.settingsRevision,state?.e2Plan,state?.controlledItemIds])!==
     E.stable([next?.revision,next?.settingsRevision,next?.e2Plan,next?.controlledItemIds])){
    taskCache={day:'',at:0,promise:null};ensured.clear();
  }
  state=next;ack();if(active())flush();
 },e=>{console.warn('Engine2 control',e);});
}
// Lệnh còn nằm trong hộp thư máy từ bản v1 (đo / ghi tình trạng / chứng cứ / bỏ qua cuối ngày) vẫn được giao nốt.
async function deliver(command){
 const p=command.payload;
 if(command.kind==='measurement')await service.requestMeasurement(p.taskId,p.line,p.staff);
 else if(command.kind==='exception')await service.exception(p.taskId,p.staff,p.reason);
 else if(command.kind==='evidence')await service.submitEvidence(p.taskId,p.result,p.staff);
 else{await service.ensureCloseTasks(p.day,p.cycle,p.itemIds);for(const id of p.itemIds)await service.exception(E.key('day_close',p.day,id,p.cycle),p.staff,p.reason);}
 journal.remove(command.id);
}
// [v3-B] Hộp thư riêng cho lệnh «POS tự ghi» — E.outbox (unit_engine2_v1, đã phát hành, dùng chung với worker) chỉ nhận các loại lệnh cũ.
const fbKey=()=>'gieo_engine2_fallback_v3_'+(service?.storeId||'');
const fbRead=()=>{try{const v=JSON.parse(localStorage.getItem(fbKey())||'[]');return Array.isArray(v)?v:[];}catch(e){return [];}};
const fbWrite=rows=>{try{localStorage.setItem(fbKey(),JSON.stringify(rows.slice(-100)));}catch(e){}};
async function fbDeliver(c){await service.posFallback(c.taskId,c.staff,c.code,c.detail);fbWrite(fbRead().filter(x=>x.id!==c.id));}
async function flush(){if(flushing||!service||!journal)return;flushing=true;try{for(const c of journal.read().slice(0,10))await deliver(c);for(const c of fbRead().slice(0,10))await fbDeliver(c);}catch(e){console.warn('Engine2 còn việc chờ đồng bộ',e.message);}finally{flushing=false;}}

// ── Việc Engine 2 cần cân ở cuối ca ───────────────────────────────────────────
// Trả {controlled:[itemId], m0:{itemId→taskId}}. Kiểm soát: đọc từ bản cấu hình đã nghe sẵn (0 lượt đọc thêm). Cân ngẫu nhiên M0:
// một truy vấn việc đang chờ, nhớ 15 giây để các lần dựng danh sách liên tiếp không đọc lại.
async function wanted(day){
 const now=Date.now();
 if(taskCache.day===day&&now-taskCache.at<TASK_CACHE_MS&&taskCache.promise)return taskCache.promise;
 const p=(async()=>{
  const m0={},m3={};
  // [v5-B3] Worker (store ≥ 5) công bố sẵn việc cân ngẫu nhiên / độc lập đang chờ trên tài liệu điều khiển — 0 lượt đọc.
  const plan=state&&Number(state.workerStoreVersion)>=5&&state.e2Plan&&typeof state.e2Plan==='object'?state.e2Plan:null;
  if(plan)return {controlled:[...(state.controlledItemIds||[])],m0:{...(plan.m0||{})},m3:JSON.parse(JSON.stringify(plan.m3||{}))};
  try{
   const s=await service.sub('tasks').where('pending','==',true).orderBy('createdAt','desc').limit(40).get({source:'server'});
   s.docs.forEach(d=>{const t=d.data();if(t.kind!=='weigh_open_units'||!t.itemId)return;if((t.sampling==='random_m0'||t.sampling==='resync')&&!m0[t.itemId])m0[t.itemId]=d.id;else if(t.sampling==='m3'&&!m3[t.itemId])m3[t.itemId]={taskId:d.id,excludeStaffId:t.excludeStaffId||''};});
  }catch(e){console.warn('Engine2: chưa đọc được việc cân ngẫu nhiên / độc lập',e.message);}
  return {controlled:[...(state.controlledItemIds||[])],m0,m3};
 })();
 taskCache={day,at:now,promise:p};
 return p;
}
const byName=(a,b)=>(a.itemName||'').localeCompare(b.itemName||'','vi');
async function extendCloseLines(lines){
 if(!active()||!service)return lines;
 const day=(typeof shiftState!=='undefined'&&shiftState.businessDate)||posDateKey();
 let w;try{w=await wanted(day);}catch(e){console.warn('Engine2: bỏ qua việc cân bổ sung',e.message);return lines;}
 const controlled=new Set(w.controlled),m0=w.m0,ids=new Set([...controlled,...Object.keys(m0)]);
 if(!ids.size)return lines;
 const byItem=new Map(lines.map(l=>[l.itemId,l]));
 const tasks=new Map();                              // itemId → taskId của các dòng sẽ đánh dấu
 // 1) Món đã có trong danh sách cân (bắt buộc / bất thường): chỉ gắn dấu ngầm.
 const missing=[...ids].filter(id=>!byItem.has(id));
 // 2) Món chưa có: thêm dòng nếu còn mã mở và hôm nay chưa cân. Đọc 1 phiếu đóng ngày + RT từng món (ít món).
 let extra=[];
 if(missing.length){
  try{
   await ensureKhoItemsPOS();
   const snap=await fstore.collection('daily_closings_gieogieo').doc(day).get();
   const done=new Set(((snap.exists?snap.data().shiftInventoryCloseLines:[])||[]).map(l=>l.itemId));
   // [v5] đọc RT các món thiếu SONG SONG (trước: lần lượt từng món); thứ tự dòng giữ theo thứ tự món.
   const cand=missing.filter(id=>!done.has(id)).map(id=>(KHO_ITEMS_CACHE||[]).find(x=>x.id===id)).filter(it=>it&&it.stockManaged!==false&&shiftWeighIsTemItemPOS(it));
   const nodes=await Promise.all(cand.map(it=>UnitEngine.units.ref(it.id).once('value')));
   cand.forEach((it,i)=>{const line=shiftWeighTemLinePOS(it,nodes[i].val(),[]);if(line)extra.push(line);});   // lý do rỗng: không giải thích
  }catch(e){console.warn('Engine2: chưa dựng được dòng cân bổ sung',e.message);extra=[];}
 }
 const all=lines.concat(extra);
 const controlledIds=[];
 for(const l of all){
  if(controlled.has(l.itemId)){controlledIds.push(l.itemId);tasks.set(l.itemId,E.key('day_close',day,l.itemId,CYCLE));}
  else if(m0[l.itemId])tasks.set(l.itemId,m0[l.itemId]);
 }
 // [v5-B1] chỉ hỏi cho món CHƯA biết đã có việc hôm nay; một transaction cho tất cả.
 const need=controlledIds.filter(id=>!ensured.has(day+'|'+id));
 if(need.length){try{const have=await service.ensureCloseTasks(day,CYCLE,need);for(const id of (Array.isArray(have)?have:[]))ensured.add(day+'|'+id);}catch(e){console.warn('Engine2: chưa tạo việc cân cuối ngày',e.message);return lines;}}
 if(waitDay!==day){waitDay=day;}waitUsed=0;        // [v5-B5] mỗi lần dựng danh sách = một lần kết ca mới → trần chờ tính lại
 for(const l of all)if(tasks.has(l.itemId))l.e2={taskId:tasks.get(l.itemId)};
 return extra.length?all.sort(byName):all;
}

// ── Đầu ca: không làm việc thừa ─────────────────────────────────────────────────
// Người kết ca hôm trước = pha chế có giờ ra muộn nhất của ngày làm việc gần nhất có ca (lùi tối đa 7 ngày). Nhớ theo ngày làm việc.
let closerCache={day:'',id:''};
async function previousCloser(day){
 if(closerCache.day===day)return closerCache.id;
 // [v5-B4] nhớ ở máy theo ngày: tải lại trang trong ngày không đọc lại (chỉ nhớ khi ĐÃ tìm thấy người kết ca).
 const lsKey='gieo_engine2_closer_'+(service?.storeId||(typeof POS_STORE!=='undefined'&&POS_STORE.storeId)||'');
 try{const v=JSON.parse(localStorage.getItem(lsKey)||'null');if(v&&v.day===day&&v.id){closerCache={day,id:v.id};return v.id;}}catch(e){}
 let id='';
 for(let i=1;i<=7&&!id;i++){
  const d=posDateKey(new Date(Date.parse(day+'T12:00:00+07:00')-i*86400000));
  const snap=await fstore.collection('employee_shifts_gieogieo').where('businessDate','==',d).get();
  id=S.lastCloser(snap.docs.map(x=>x.data()));
 }
 closerCache={day,id};if(id)try{localStorage.setItem(lsKey,JSON.stringify({day,id}));}catch(e){}
 return id;
}
async function openersNow(){await loadEmployeeShiftsTodayCache();return S.openBaristas(_employeeShiftsTodayCache);}
const businessDay=()=>(typeof shiftState!=='undefined'&&shiftState.businessDate)||posDateKey();
// true = người mở ca duy nhất chính là người kết ca hôm trước → không được yêu cầu cân / đếm bất cứ thứ gì ở đầu ca.
async function sameOperatorOpening(){
 if(!S||typeof loadEmployeeShiftsTodayCache!=='function')return false;
 try{const openers=await openersNow();if(openers.length!==1)return false;return S.sameOperator(openers,await previousCloser(businessDay()));}
 catch(e){console.warn('Engine2: chưa xác định người mở ca, hỏi như thường —',e.message);return false;}
}
// Cân độc lập (M3): chỉ khi có người KHÁC người cân trước đang mở ca. Số cân của người nhận ca chính là phép đo độc lập — dòng nằm trong
// danh sách kiểm kê đầu ca sẵn có, không việc riêng, không cân thêm lần nào.
async function extendOpenLines(lines){
 if(!active()||!service||!S)return lines;
 const day=businessDay();let w;try{w=await wanted(day);}catch(e){return lines;}
 const ids=Object.keys(w.m3||{});if(!ids.length)return lines;
 try{
  const openers=await openersNow(),have=new Set(lines.map(l=>l.itemId));
  await ensureKhoItemsPOS();
  const snap=await fstore.collection('daily_openings_gieogieo').doc(day).get();
  const done=new Set(((snap.exists?snap.data().shiftInventoryOpenLines:[])||[]).map(l=>l.itemId));
  const extra=[];
  for(const id of ids){
   const t=w.m3[id];if(done.has(id)||!S.independentPossible(openers,t.excludeStaffId))continue;
   if(have.has(id)){
    // Đã có dòng cân đầu ca thì gắn nhiệm vụ vào chính dòng đó.
    const row=lines.find(x=>x.itemId===id && x.mode==='tem' && x.units?.length);
    if(row && !row.e2)row.e2={taskId:t.taskId};
    continue;
   }
   const it=(KHO_ITEMS_CACHE||[]).find(x=>x.id===id);if(!it||it.stockManaged===false||!shiftWeighIsTemItemPOS(it))continue;
   const line=shiftWeighTemLinePOS(it,(await UnitEngine.units.ref(id).once('value')).val(),[]);if(!line)continue;
   line.e2={taskId:t.taskId};extra.push(line);
  }
  return extra.length?lines.concat(extra).sort(byName):lines;
 }catch(e){console.warn('Engine2: chưa dựng được dòng cân độc lập đầu ca',e.message);return lines;}
}

// ── Đưa số cân của dòng POS cho Engine 2 ───────────────────────────────────────
// Thư viện bì: dụng cụ + bao gói gốc (hai bảng dùng chung), nhớ 60 giây — đọc lại mỗi lần kết ca, không đọc theo từng lần cân.
async function vessels(){
 const now=Date.now();if(vesselCache.list&&now-vesselCache.at<VESSEL_CACHE_MS)return vesselCache;
 const [v,p]=await Promise.all([fstore.collection('prep_vessels_gieogieo').get(),fstore.collection('ingredient_original_packs_gieogieo').get()]);
 vesselCache={at:now,list:v.docs.map(d=>({...d.data(),id:d.id})),packs:p.docs.map(d=>({...d.data(),id:d.id}))};return vesselCache;
}
const uuid=()=>window.crypto?.randomUUID?.()||Date.now()+'_'+Math.random().toString(36).slice(2);
// Trả {ok:true} khi Engine 2 đã nhận lượt cân (dòng được đánh dấu engine2Owner). Không chắc chắn → {ok:false, code, detail}: POS ghi như
// thường và mã lý do đi vào store.posFallback (đóng việc Engine 2, quanlygieo2 xem được vì sao).
const no=(code,detail='')=>({ok:false,code,detail});
async function engage(l,day,staff){
 if(l.engine2Owner)return {ok:true};
 if(!active()||!service)return no('not_active');
 if(!workerFresh())return no('worker_stale',state?.workerHeartbeatAt?'dấu gần nhất '+state.workerHeartbeatAt:'chưa có dấu');
 if(!staff?.id)return no('request_failed','thiếu người cân');
 const units=l.units||[];
 if(!units.length)return no('no_open_units');
 if(units.some(u=>u.state==='missing'||u.gone))return no('missing_unit',units.filter(u=>u.state==='missing'||u.gone).map(u=>u.code).join(', '));
 if(units.some(u=>u.weighed==null||u.baseline==null||!Number.isFinite(Date.parse(u.countedAt||''))))return no('baseline_pending');
 // Lệch lớn: để POS hỏi xác nhận như cũ trước; chỉ nhận lượt sau khi nhân viên đã xác nhận.
 const large=units.some(u=>Math.abs(u.baseline-u.weighed)>(u.capacity>0?u.capacity:Math.max(Math.abs(u.baseline),1))*.25);
 if(large&&!l._devAck)return no('large_unconfirmed');
 const item=(typeof KHO_ITEMS_CACHE!=='undefined'?KHO_ITEMS_CACHE:[]).find(x=>x.id===l.itemId);
 if(!item)return no('no_item');
 const unit=String(item.unit||'').toLowerCase(),liquid=unit==='ml'||unit==='l';
 if(liquid&&!(Number(item.densityGPerMl)>0))return no('no_density');
 // [v5-B5] Hết trần chờ của lần kết ca này → không gọi mạng nữa, POS tự ghi ngay.
 if(waitUsed>=WAIT_BUDGET_MS)return no('request_failed','quá thời gian chờ');
 const t0=Date.now(),left=()=>WAIT_BUDGET_MS-waitUsed-(Date.now()-t0);
 try{
  const lib=await timed(vessels(),left()),look={vessel:async id=>lib.list.find(x=>x.id===id)||null,pack:async id=>lib.packs.find(x=>x.id===id)||null};
  for(const u of units){
   if(!Array.isArray(u.weighings)||!u.weighings.length)return no('manual_entry',u.code);   // số gõ tay không có dụng cụ → Engine 2 không kiểm được bì
   let net;try{net=E.measurement(u.weighings,item).net;}catch(e){return no('net_mismatch',u.code+': '+e.message);}
   if(Math.abs(net-Number(u.weighed))>0.015)return no('net_mismatch',u.code);
   if(Number(u.capacity)>0&&u.weighed>Number(u.capacity)*1.1)return no('over_capacity',u.code);
   for(const w of u.weighings){const t=await UnitEngine2Store.tareOf(w,look);if(t===null||Math.abs(t-Number(w.tareG))>1e-9)return no('unknown_tare',u.code+' · '+(w.vesselName||w.vesselId||''));}
  }
  const finishedAt=new Date(UnitEngine.clock.now()).toISOString(),times=units.map(u=>u.countedAt).sort();
  const line={itemId:l.itemId,itemName:l.itemName,unit:item.unit,mode:'tem',businessDate:day,sessionId:l._e2Session||(l._e2Session=uuid()),
   startedAt:times[0],finishedAt,
   units:units.map(u=>({id:u.id,code:u.code||'',openedAt:u.openedAt||0,capacity:Number(u.capacity)||0,state:'confirmed',confirmVia:u.confirmVia||'scan',manualReason:u.manualReason||'',
    weighed:Number(u.weighed),weighings:u.weighings,baseline:Number(u.baseline),baselineSig:u.baselineSig||'',countedAt:u.countedAt,seq:u.seq||0,gone:false,checkpointSnapshot:null})),
   densitySnapshot:liquid?Number(item.densityGPerMl):null,largeDeviationConfirmed:!!large};
  // [v5-B2] một vòng mạng: xin lượt + xếp hàng + nhận kết quả. [v5-B5] quá trần → POS tự ghi; lượt được nhận MUỘN thì rút lại.
  const who={id:staff.id,fullName:staff.fullName||''},pending=service.requestMeasurementEx(l.e2.taskId,line,who);
  let r;try{r=await timed(pending,left());}
  catch(e){
   if(e&&e.code==='E2_WAIT'){l._e2Timeout={mid:E.key(l.e2.taskId,l.itemId,line.sessionId)};l._e2Late=pending.then(x=>x&&x.status==='queued'&&!x.existed?service.withdraw(x.id,who,'quá thời gian chờ').then(ok=>{if(ok)l._e2Reported=true;}):null).catch(()=>{});
    return no('request_failed','quá thời gian chờ');}
   throw e;
  }
  if(!r||!r.id)return no('request_failed','không nhận được lượt cân');
  // Engine 2 không nhận lượt cân (kể cả vì việc đã xong / đang xử lý) → POS tự ghi như thường. KHÔNG BAO GIỜ chặn kết ca.
  if(r.status==='rejected')return no('rejected',r.lastError||'');
  if(!r.operationId)return no('request_failed','lượt cân thiếu mã thao tác');
  l.engine2Owner=true;l.engine2OpId=r.operationId;return {ok:true};
 }catch(e){console.warn('Engine2: không nhận lượt cân, POS ghi như thường —',e.message);return no('request_failed',e.code==='E2_WAIT'?'quá thời gian chờ':e.message);}
 finally{waitUsed+=Date.now()-t0;}
}
// [v5-B5] POS tự ghi sau khi hết trần chờ nhưng kho báo mã vừa đổi: kiểm biên nhận kho của CHÍNH lượt Engine 2 này (mã lượt tính được
// tại máy). Có biên nhận = worker đã áp đúng số cân này → dòng thuộc Engine 2: trả lại số vừa cân, ghi nốt phần sổ bằng mã lượt đó
// (kho nhận ra biên nhận, không áp lần hai). Không có → để lỗi «tải lại mã» đi tiếp như thường.
async function adopt(l,keep){
 const opId='e2sw_'+(await E.digest(l._e2Timeout.mid)).slice(0,32);
 const doc=await timed(service.sub('operations').doc(opId).get(),2000);
 if(!doc.exists||!doc.data().inventoryResult||doc.data().measurementId!==l._e2Timeout.mid)return false;
 l.units.forEach((u,i)=>{if(keep[i])Object.assign(u,keep[i]);});
 l.engine2Owner=true;l.engine2OpId=opId;l._e2Reported=true;l._e2Why=null;l.needReload=false;
 return true;
}
// [v5-B5] Chờ có trần: quá hạn → lỗi mã E2_WAIT (lời hứa gốc vẫn chạy tiếp ở nền, nơi gọi tự xử lý kết quả muộn).
function timed(p,ms){
 if(!(ms>0))return Promise.reject(Object.assign(new Error('quá thời gian chờ'),{code:'E2_WAIT'}));
 let h;return Promise.race([p,new Promise((_,rej)=>{h=setTimeout(()=>rej(Object.assign(new Error('quá thời gian chờ'),{code:'E2_WAIT'})),ms);})]).finally(()=>clearTimeout(h));
}
// [v3-B] Dòng có việc Engine 2 nhưng POS đã tự ghi → đóng việc kèm lý do. Hộp thư máy giữ lệnh khi mất mạng (gửi bù lúc có mạng).
// Không bao giờ chặn kết ca: mọi lỗi chỉ ghi console.
async function reportFallback(l,staff){
 if(!l?.e2?.taskId||l.engine2Owner||l._e2Reported||!service||typeof service.posFallback!=='function')return;
 if(l._e2Late){try{await l._e2Late;}catch(e){}if(l._e2Reported)return;}   // [v5-B5] lượt nhận muộn đã được rút lại kèm lý do
 l._e2Reported=true;
 const why=l._e2Why||no('request_failed','không rõ');
 const c={id:E.key('pos_fallback',l.e2.taskId),taskId:l.e2.taskId,staff:{id:staff?.id||'',fullName:staff?.fullName||''},code:why.code,detail:String(why.detail||'').slice(0,200)};
 const rows=fbRead();if(!rows.some(x=>x.id===c.id))fbWrite([...rows,c]);
 try{await fbDeliver(c);}catch(e){console.warn('Engine2: chưa gửi được lý do POS tự ghi, sẽ gửi bù —',e.message);}
}

const LIST_WAIT_MS=3000,capped=(p,fallback)=>timed(Promise.resolve(p),LIST_WAIT_MS).catch(e=>{if(!(e&&e.code==='E2_WAIT'))console.warn('Engine2:',e&&e.message);return fallback;});
let installed=false;
function install(){
 if(installed)return;
 installed=true;
 // 1) Danh sách cân cuối ca = danh sách sẵn có + món Engine 2 điều phối.
 const compute=window.computeShiftInventoryCountLinesPOS;
 if(typeof compute==='function')window.computeShiftInventoryCountLinesPOS=async function(...args){
  init();
  // [v5-B5] Phần Engine 2 thêm vào lúc DỰNG danh sách cũng có trần chờ (LIST_WAIT_MS): quá trần → trả danh sách sẵn có của POS
  // (đầu ca: hỏi như thường) — mở màn cân không bao giờ treo vì Engine 2.
  if(args[0]==='open'){if(await capped(sameOperatorOpening(),false))return [];const base=await compute.apply(this,args);return capped(extendOpenLines(base),base);}
  const lines=await compute.apply(this,args);
  return args[0]==='close'?capped(extendCloseLines(lines),lines):lines;
 };
 // Đếm giao ca đầu ca (đối chiếu số ca tối hôm qua) cũng không hỏi khi chính người đó đã kết ca hôm trước.
 const handover=window.computeHandoverOpenLinesPOS;
 if(typeof handover==='function')window.computeHandoverOpenLinesPOS=async function(...args){if(await capped(sameOperatorOpening(),false))return [];return handover.apply(this,args);};
 // 3) Không giải thích với nhân viên: bỏ dòng «Cần cân hôm nay vì …» (dữ liệu lý do vẫn nằm trong dòng, chỉ không hiển thị).
 const lineHTML=window.shiftWeighLineHTML;
 if(typeof lineHTML==='function')window.shiftWeighLineHTML=function(l,i){return l&&l.reasons&&l.reasons.length?lineHTML.call(this,{...l,reasons:[]},i):lineHTML.call(this,l,i);};
 window.addEventListener('online',flush);
 if(typeof firebase!=='undefined'&&typeof firebase.auth==='function'&&typeof firebase.auth().onAuthStateChanged==='function')firebase.auth().onAuthStateChanged(u=>{if(u)init();else{unsubscribe?.();unsubscribe=null;service=null;state=null;journal=null;ackSent='';
  taskCache={day:'',at:0,promise:null};ensured.clear();closerCache={day:'',id:''};
  vesselCache={at:0,list:null};waitUsed=0;waitDay='';}});
}

async function applyLine(apply,l,day,staff,seed){
   if(l&&l.e2&&!l._applied){try{const r=await engage(l,day,staff);l._e2Why=r.ok?null:r;}catch(e){l._e2Why=no('request_failed',e&&e.message);console.warn('Engine2',e&&e.message);}}
   // [v5-B5] Giữ bản chụp số cân: nếu lượt xin trễ đã tới máy chủ và worker ÁP KHO TRƯỚC POS, kho báo «mã vừa được chỉnh ở nơi khác»
   // và xoá số vừa cân — không được bắt nhân viên cân lại một lần cân đã được ghi.
   const keep=l&&l._e2Timeout&&!l.engine2Owner?l.units.map(u=>({weighed:u.weighed,baseline:u.baseline,baselineSig:u.baselineSig,weighings:u.weighings,countedAt:u.countedAt,state:u.state})):null;
   let out;
   try{out=await apply.call(this,l,day,staff,seed);}
   catch(e){
    if(keep&&e&&e.code==='SW_RELOAD'){const got=await adopt(l,keep).catch(()=>false);if(got){out=await apply.call(this,l,day,staff,seed);return out;}}
    // Số sổ đã đổi giữa lúc cân và lúc ghi (cần tải lại mã): lượt Engine 2 đã xin không còn đúng → xin lại ở lần ghi sau.
    if(l&&l.engine2Owner&&e&&e.code==='SW_RELOAD'){l.engine2Owner=false;delete l.engine2OpId;l._e2Session=null;}
    throw e;
   }
   // Kho đã ghi xong mà dòng không giao được cho Engine 2 → đóng việc Engine 2 kèm lý do (không chờ, không chặn).
   if(l&&l.e2&&!l.engine2Owner)reportFallback(l,staff).catch(()=>{});
   return out;
 
}
return {install,init,applyLine,status:()=>stateOf(state),flush,_engage:engage,_extend:extendCloseLines,_workerFresh:()=>workerFresh(),_resetCache:()=>{taskCache={day:'',at:0,promise:null};},_budget:()=>({used:waitUsed,limit:WAIT_BUDGET_MS}),VERSION:BRIDGE_VERSION};

}
const api=Object.freeze({version:'3.0.0',create,createEngine,createWorker:createEngine2Worker,
  pathFor,stateOf,attachPOS,forecast,policy,staffing,learn,params,store:storeAPI,audit,exportData});
if(node) { module.exports=api; return; }
const inventory=makeInventory(host,(apply,...args)=>pos ? pos.applyLine(apply,...args) : apply(...args));
Object.assign(host,{GieoEngine:api,UnitEngine:inventory,UnitEngine2:policy,
  UnitEngine2Store:storeAPI,UnitEngine2Learn:learn,UnitEngine2Staffing:staffing,
  UnitEngine2Export:exportData,UnitEngine2Audit:audit,UnitEngine2Params:params});
function start() {
  if(typeof host.computeShiftInventoryCountLinesPOS==='function') attachPOS();
}
if(host.document?.readyState==='loading') host.document.addEventListener('DOMContentLoaded',start,{once:true});
else start();
})(typeof window!=='undefined'?window:globalThis);
