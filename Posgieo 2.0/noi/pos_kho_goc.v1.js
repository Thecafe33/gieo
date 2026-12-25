// FILE SINH TỰ ĐỘNG bởi tools/noi_kho/trich_kho.js — KHÔNG sửa tay. Nguyên văn từ posgieo.html và js/posgieo/, trừ màu / cỡ chữ và phần giấu số sổ (tools/noi_kho/che_so_kho.js).
// ── js/posgieo/pos_count.v1.js
async function _doSubmitStockCount(preResolvedStaff) {
  const staffEmp = preResolvedStaff || await resolveStaffPinAndCheckin('scStaff');
  if (!staffEmp) return;
  const staff = staffEmp.fullName;
  // Chỉ lấy đúng những dòng nhân viên đã THỰC SỰ gõ số — dòng để trống (countedBase===null)
  // là "chưa đếm", không gửi lên, không tính khớp hay lệch.
  //
  // [NEW] Lưu thêm countedInput + countedUnitLabel (số & đơn vị GỐC nhân viên đã gõ,
  // trước khi quy đổi) song song countedBase — phục vụ audit khi Management thấy lệch
  // bất thường: có thể soi lại nhân viên đếm "5 Hộp" hay "500 ml" để phát hiện lỗi chọn
  // nhầm đơn vị (nguồn sai số phổ biến nhất khi cho chọn nhiều đơn vị đếm khác nhau).
  const items = stockCountState.items
    .filter(l => l.countedBase !== null)
    .map(l => {
      // Dòng đếm theo CHAI: gửi thêm số chai nguyên / chai đang mở để Quản lý đối chiếu
      // theo ĐƠN VỊ, không phải theo ml. Vẫn giữ nguyên bộ ba expectedBase/countedBase/
      // varianceBase như cũ để luồng duyệt và điều chỉnh tồn bên Management không phải sửa.
      if (l.countMode === 'unit') {
        const dangMo = l.countedOpen === null ? 0 : l.countedOpen;
        // [FIX ĐẾM ĐÔI] Mã đã báo mất TRONG LƯỢT NÀY (bấm "Không tìm thấy") sẽ được Quản lý
        // trừ tồn kho RIÊNG khi duyệt phiếu báo mất (approveLostReport bên quanlygieo.html) —
        // không được để lệch kiểm kê tính luôn phần đó vào varianceBase, nếu không cùng một
        // đơn vị mất sẽ bị trừ HAI LẦN (một lần lúc duyệt báo mất, một lần lúc duyệt kiểm kê).
        // Cách sửa: hạ "số hệ thống mong đợi" xuống đúng bằng số đã báo mất trước khi tính
        // lệch — coi như phần đó tạm "không tính" ở phép so sánh này, để riêng cho luồng
        // báo mất xử lý.
        const maBaoMat = (l.allCodes || []).filter(c => stockCountState.reportedLostSet.has(c.code));
        const lostSealed = maBaoMat.filter(c => c.status === 'sealed').length;
        const lostOpen = maBaoMat.filter(c => c.status === 'open').length;
        const expectedSealedAdj = Math.max(0, l.expectedSealedUnits - lostSealed);
        const expectedOpenAdj = Math.max(0, l.expectedOpenUnits - lostOpen);
        const expectedBaseAdj = expectedSealedAdj * l.baseQtyPerUnit;
        return {
          itemId: l.itemId, name: l.name, unit: l.unit,
          countMode: 'unit',
          countUnitName: l.countUnitName, baseQtyPerUnit: l.baseQtyPerUnit,
          countedSealedUnits: l.countedSealed, countedOpenUnits: dangMo,
          expectedSealedUnits: expectedSealedAdj, expectedOpenUnits: expectedOpenAdj,
          varianceSealedUnits: l.countedSealed - expectedSealedAdj,
          varianceOpenUnits: dangMo - expectedOpenAdj,
          expectedBase: expectedBaseAdj, countedBase: l.countedBase,
          varianceBase: l.countedBase - expectedBaseAdj,
          countedInput: l.countedSealed, countedUnitLabel: l.countUnitName,
          // [MỚI] Dòng có tem giờ luôn đếm bằng quét mã (trừ khi markedEmpty = khai tay
          // "không còn tem" cho dòng đang 0/0) — Quản lý cần biết để phân biệt với đếm tay cũ.
          countedByScan: !l.markedEmpty, markedEmpty: !!l.markedEmpty,
          reportedLostCount: maBaoMat.length
        };
      }
      const unitOpt = l.unitOptions.find(o => o.baseQty === l.unitFactor);
      return {
        itemId: l.itemId, name: l.name, unit: l.unit,
        countMode: 'qty',
        expectedBase: l.expectedBase, countedBase: l.countedBase, varianceBase: l.countedBase - l.expectedBase,
        countedInput: l.countedInput, countedUnitLabel: unitOpt ? unitOpt.label : l.unit
      };
    });
  if (!items.length) { toast('⚠️ Chưa đếm dòng nào'); return; }
  try {
    // scannedCodes: đúng danh sách mã tem đã quét trong lượt này (không gồm mã bị "Bỏ" giữa
    // chừng) — bằng chứng thô cho Quản lý, phòng khi cần soi lại một dòng bị nghi ngờ.
    const scannedCodes = stockCountState.scannedLog.map(e => ({ code: e.code, itemId: e.itemId, status: e.status, timeStr: e.timeStr }));
    const scRef = await fstore.collection('stock_counts_gieogieo').add({
      items, countedBy: staff, status: 'pending_review',
      createdAt: vnDate().toISOString(), businessDate: posDateKey(), source: 'pos',
      scannedCodes,
      // Mã nhân viên báo "Không tìm thấy" TRONG lượt này — duyệt/từ chối phiếu kiểm kê bên
      // Quản lý chỉ xử lý đúng các phiếu báo mất này, không vơ phiếu của lượt khác.
      lostReportCodes: [...stockCountState.reportedLostSet]
    });
    // 🆕 GĐ4 kế hoạch V3 — PHẦN 3.2b: ghi audit trỏ đúng phiếu kiểm kê vừa gửi.
    logAutoChecklistResolved('stockcount_due', scRef.id, staffEmp);
    toast('✅ Đã gửi kiểm kê — chờ Quản lý duyệt điều chỉnh');
    showScreen('khoScreen');
    loadKhoScreen();
  } catch (err) {
    console.error('submitStockCount failed', err);
    toast('❌ Lỗi: ' + (err.code || err.message || err));
  }
}
// ── js/posgieo/pos_kho.v2.js
async function openWasteScreen() {
  showScreen('khoTxScreen');
  // target: 'drink' = đổ ly thành phẩm (trừ nguyên liệu theo công thức)
  //       | 'prep'  = huỷ bán thành phẩm | 'item' = hao hụt nguyên liệu thô.
  // Mặc định 'drink': làm đổ/pha sai 1 ly là tình huống hao hụt hay gặp nhất lúc
  // đang bán, và trước đây KHÔNG có đường nào ghi nhận (chỉ ghi được nguyên liệu
  // thô hoặc bán thành phẩm) nên nhân viên hoặc bỏ qua, hoặc phải tự tính ngược
  // ra từng nguyên liệu — vừa mất thời gian vừa dễ sai.
  khoTxState = { type: 'WASTE', target: 'drink' };
  const box = document.getElementById('khoTxBody');
  showLoading(box);
  if (!KHO_ITEMS_CACHE.length) {
    try {
      const snap = await fstore.collection('inventory_items_gieogieo').get();
      KHO_ITEMS_CACHE = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.name || '').localeCompare(b.name || '', 'vi'));
    } catch (err) {
      console.error('openKhoTxScreen load items failed', err);
      box.innerHTML = `<div style="text-align:center;padding:40px;color:#e74c3c;font-size:13px;">⚠️ Không tải được danh mục nguyên liệu<br><span style="color:#5f6875;font-size:13px">${err.message || ''}</span></div>`;
      return;
    }
  }
  if (!WASTE_REASONS_CACHE.length) {
    try {
      const rsnap = await fstore.collection('waste_reasons_gieogieo').where('active', '==', true).get();
      WASTE_REASONS_CACHE = rsnap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.label || '').localeCompare(b.label || '', 'vi'));
    } catch (err) {
      console.warn('openKhoTxScreen load waste reasons failed (không chặn, dùng ô tự nhập):', err);
    }
  }
  // Nạp bán thành phẩm cho nhánh huỷ CB — kèm LÔ, vì huỷ BTP phải chỉ đúng lô nào bị đổ
  // (xem renderPrepWasteForm). Chạy song song để không cộng thêm một lượt chờ.
  try {
    const [psnap] = await Promise.all([
      fstore.collection('prep_items_gieogieo').get(),
      loadPrepBatchesPOS()
    ]);
    PREP_ITEMS_CACHE_POS = psnap.docs.map(d => ({ id: d.id, ...d.data() }))   // ĐỦ cả BTP ngừng dùng — xem POS_PREP_CON_DUNG
      .sort((a, b) => String(a.code || '').localeCompare(String(b.code || ''), 'vi'));
    // [MỚI] Dụng cụ đựng để huỷ bằng hình thức cân.
    await ensurePrepVesselsPOS();
    preloadVesselImagesPOS(PREP_ITEMS_CACHE_POS.map(x => x.id));
  } catch (err) {
    console.warn('openWasteScreen load prep items failed:', err);
  }
  // [CHANGED] Trước đây: chưa khai bán thành phẩm nào thì ép về nhánh 'item'.
  // Giờ mặc định là 'drink' (không phụ thuộc prep) nên không cần ép nữa.
  if (!KHO_ITEMS_CACHE.length && !PREP_ITEMS_CACHE_POS.length) {
    box.innerHTML = '<div style="text-align:center;padding:40px;color:#747c88">Chưa có nguyên liệu nào.<br><span style="font-size:13px">Thêm ở app Quản lý trước.</span></div>';
    return;
  }
  renderKhoTxForm();
}
// ── js/posgieo/pos_kho.v2.js
function renderScannedWasteForm() {
  const c = khoTxState.scannedContainer, pending = c?.status === 'discard_pending';
  const rule = c && getPrimaryRefillRulePOS(c.itemId);
  const source = c?.status === 'sealed' || c?.discardPending?.originalStatus === 'sealed';
  if (!c) return `<div class="hh-hint">Quét tem trên bao/chai cần hủy. Hệ thống ghi phần còn lại của đúng mã này là hao hụt. NL không dán tem (vd bánh flan): bấm «Không tem».</div>`;
  return `<section class="hh-w" style="--c:#b8862f">
    <div class="hh-big">${escHtmlPos(c.itemName || '')}</div>
    <div style="margin-top:8px"><span class="hh-mono">${escHtmlPos(c.code || '')}</span></div>
    <div class="hh-res left"><b>${Number.isFinite(Number(c.wastePreview)) ? fmtPrepQty(c.wastePreview) : '…'}</b><span>${escHtmlPos(c.unit || '')}</span><small>${Number.isFinite(Number(c.wastePreview)) ? 'còn lại trên mã này — sẽ ghi là hao hụt' : 'Đang đối chiếu'}</small></div>
    ${pending ? `<div class="hh-note">Lần báo hủy trước đang chờ hoàn tất. Lý do: ${escHtmlPos(c.discardPending?.reason || '—')}. Xác nhận để tiếp tục cùng giao dịch.</div>` : `
      <div class="hh-lb">Lý do hủy (bắt buộc)</div>
      ${WASTE_REASONS_CACHE.length ? `<div class="hh-sel"><select id="ktxReasonSelect" onchange="khoTxReasonSelectChange()">
        <option value="">Chọn lý do...</option>
        ${WASTE_REASONS_CACHE.map(r => `<option value="${escHtmlPos(r.id)}">${escHtmlPos(r.label)}</option>`).join('')}
        <option value="__other__">Khác (ghi rõ)</option>
      </select></div><div id="ktxReasonOtherWrap" style="display:none;margin-top:10px"><input id="ktxReason" class="hh-fld" placeholder="Ghi rõ lý do hủy"></div>` :
      `<input id="ktxReason" class="hh-fld" placeholder="VD: Hết hạn, đổ vỡ, hư hỏng">`}
      <div class="hh-lb">Ghi chú thêm (nếu cần)</div>
      <input id="ktxNote" class="hh-fld" placeholder="Chi tiết thêm">
      ${rule ? `<div class="hh-lb">Hàng hủy đang ở đâu?</div><div class="hh-sel"><select id="ktxLoc">
          <option value="source" ${source ? 'selected' : ''}>${escHtmlPos(rule.sourceLocationName || 'Kho tổng')}</option>
          <option value="dest" ${source ? '' : 'selected'}>${escHtmlPos(rule.destLocationName || 'Quầy pha')}</option>
        </select></div>` : ''}
    `}
  </section>
  <section class="hh-w" style="--c:#2f7d6d">
    <div class="hh-pin">${renderPinInput('ktxStaff')}</div>
    <label class="hh-chk"><input id="ktxDiscardAck" type="checkbox" onchange="this.parentNode.classList.toggle('on', this.checked)"><i></i><div>Tôi xác nhận hủy đúng mã ${escHtmlPos(c.code || '')}<span>Mã sẽ chuyển thành “Đã báo hết · Hủy” và không được báo hết lần nữa.</span></div></label>
  </section>
  <button type="button" class="hh-cta" onclick="submitKhoTx()">${pending ? 'Hoàn tất báo hủy' : 'Xác nhận báo hủy'}</button>`;
}
// ── js/posgieo/pos_kho.v2.js
async function _submitNoTemWasteImpl() {
  const st = khoTxState.ntw;
  const it = st && KHO_ITEMS_CACHE.find(x => x.id === st.itemId);
  if (!it) { toast('⚠️ Chọn nguyên liệu cần hủy'); return; }
  // Lưới an toàn: NL vừa được đổi sang có tem (Quản lý bật theo dõi tem) thì KHÔNG hủy theo số được nữa — bắt buộc quét mã.
  if (UnitEngine.classify.isTemTracked(it)) { toast('⛔ Nguyên liệu này có dán tem — quét mã QR để báo hủy'); return; }
  const qty = Number(document.getElementById('ntwQty')?.value);
  if (!(qty > 0) || !Number.isFinite(qty)) { toast('⚠️ Nhập số lượng huỷ lớn hơn 0'); return; }
  const units = wasteNoTemUnits(it), unit = units.find(u => u.baseQty === Number(st.factor)) || units[0];
  const baseQty = Math.round(qty * unit.baseQty * 1e6) / 1e6;
  if (!(baseQty > 0) || !Number.isFinite(baseQty)) { toast('⚠️ Số lượng không hợp lệ'); return; }
  const sel = document.getElementById('ntwReasonSelect');
  const reason = sel && sel.value !== '__other__'
    ? (sel.value ? (WASTE_REASONS_CACHE.find(r => r.id === sel.value) || {}).label || '' : '')
    : (document.getElementById('ntwReason')?.value || '').trim();
  if (!reason) { toast('⚠️ Ghi rõ lý do hủy'); return; }
  if (!document.getElementById('ntwAck')?.checked) { toast('⚠️ Tích xác nhận trước khi hủy'); return; }
  const staffEmp = await resolveStaffPinAndCheckin('ntwStaff');
  if (!staffEmp) return;
  const extra = (document.getElementById('ntwNote')?.value || '').trim();
  const note = `Hủy NL không tem: ${fmtPrepQty(qty)} ${unit.name} ${it.name} · Lý do: ${reason}${extra ? ' · ' + extra : ''}`;
  // Lần hủy lỗi giữa chừng → bấm lại dùng LẠI id cũ: dòng sổ id cố định nên đã ghi thì bỏ qua, không trừ kho hai lần.
  const sig = [it.id, qty, unit.baseQty, reason, extra].join('|');
  if (!khoTxState.ntwPending) { try { khoTxState.ntwPending = JSON.parse(localStorage.getItem('ntwPending_pos') || 'null'); } catch (e) {} }
  const pend = khoTxState.ntwPending && khoTxState.ntwPending.sig === sig ? khoTxState.ntwPending : null;
  const eventId = pend ? pend.eventId : `ntw_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  khoTxState.ntwPending = { sig, eventId };
  try { localStorage.setItem('ntwPending_pos', JSON.stringify(khoTxState.ntwPending)); } catch (e) {}
  await UnitEngine.ledger.apply({
    itemId: it.id, type: 'WASTE', qty: -baseQty, txId: eventId + '_ing_' + it.id,
    note, staff: staffEmp.fullName, staffEmployeeId: staffEmp.id, deriveFromUnits: false,
    meta: { wasteKind: 'item_no_tem', wasteEventId: eventId, reason, itemName: it.name, enteredQty: qty, enteredUnit: unit.name, unitFactor: unit.baseQty }
  });
  khoTxState.ntwPending = null;
  try { localStorage.removeItem('ntwPending_pos'); } catch (e) {}
  toast(`✅ Đã ghi hao hụt ${fmtPrepQty(qty)} ${unit.name} ${it.name}`);
  khoTxState.ntw = null; khoTxState.ntwFilter = '';
  renderKhoTxForm();
}
// ── js/posgieo/pos_kho.v2.js
var _prepVesselsLoadedAt = 0;
// ── js/posgieo/pos_kho.v2.js
function posItemWeighFactor(it) {
  const unit=String(it&&it.unit||'').trim().toLowerCase();
  if(unit==='g')return 1;
  if(unit==='kg')return 1000;
  const density=Number(it&&it.densityGPerMl);
  return (unit==='ml'||unit==='l') && Number.isFinite(density) && density>0
    ? density*(unit==='l'?1000:1) : 0;
}
// ── js/posgieo/pos_kho.v2.js
async function ensurePrepVesselsPOS(force) {
  if (!force && PREP_VESSELS_CACHE_POS.length && Date.now() - _prepVesselsLoadedAt < 300000) return PREP_VESSELS_CACHE_POS;
  try {
    const snap = await fstore.collection('prep_vessels_gieogieo').get();
    PREP_VESSELS_CACHE_POS = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    _prepVesselsLoadedAt = Date.now();
  } catch (err) {
    // Không có dụng cụ thì chỉ mất nút cân, mọi thứ còn lại chạy y như cũ —
    // tuyệt đối không để lỗi này chặn màn nào.
    console.warn('[Dụng cụ] không nạp được (bỏ qua, vẫn gõ tay được):', err);
  }
  return PREP_VESSELS_CACHE_POS;
}
// ── js/posgieo/pos_kho.v2.js
function vesselsForItemPOS(itemId) {
  const it = (KHO_ITEMS_CACHE || []).find(x => x.id === itemId);
  if (!it) return [];
  const reusable = _vesselsByIdsPOS(it.vesselIds, it.unit, it);
  // [NL-RECON] Bao gói gốc là vật chứa THAY THẾ khay/ca khi cân nguyên liệu ngay
  // trong chai/túi. Nếu đặt nguyên chai trong khay, thêm lựa chọn kết hợp để
  // trừ cả hai bì; mỗi thành phần được lưu tại thời điểm cân.
  const pack = ORIGINAL_PACKS_CACHE_POS.find(x => x.id === it.originalPackId);
  if(!pack || !posItemWeighFactor(it))return reusable;
  const original={...pack,id:'original:'+pack.id,originalPackId:pack.id};
  const combined=reusable.map(v=>({id:'original:'+pack.id+'+vessel:'+v.id,
    name:pack.name+' + '+v.name,imageUrl:pack.imageUrl||v.imageUrl||'',originalPackId:pack.id,
    variants:(pack.variants||[]).flatMap(pv=>(v.variants||[]).map(vv=>({
      id:pv.id+'+'+vv.id,label:(pv.label||'')+' + '+(vv.label||''),
      tareG:(Number(pv.tareG)||0)+(Number(vv.tareG)||0),
      imageUrl:pv.imageUrl||vv.imageUrl||pack.imageUrl||v.imageUrl||'',
      tareComponents:[{kind:'original',id:pack.id,variantId:pv.id,label:pv.label,tareG:Number(pv.tareG)||0},
        {kind:'vessel',id:v.id,variantId:vv.id,label:vv.label,tareG:Number(vv.tareG)||0}]
    })))}));
  return [...reusable,original,...combined];
}
// ── js/posgieo/pos_kho.v2.js
function itemCanWeighPOS(itemId) { return vesselsForItemPOS(itemId).length > 0; }
// ── js/posgieo/pos_kho.v2.js
var ORIGINAL_PACKS_CACHE_POS = [];
// ── js/posgieo/pos_kho.v2.js
var _originalPacksLoadedAtPOS = 0;
// ── js/posgieo/pos_kho.v2.js
async function ensureOriginalPacksPOS(force) {
  if (!force && _originalPacksLoadedAtPOS && Date.now() - _originalPacksLoadedAtPOS < 300000) return ORIGINAL_PACKS_CACHE_POS;
  const snap = await fstore.collection('ingredient_original_packs_gieogieo').get();
  ORIGINAL_PACKS_CACHE_POS = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  _originalPacksLoadedAtPOS = Date.now();
  return ORIGINAL_PACKS_CACHE_POS;
}
// ── js/posgieo/pos_kho.v2.js
async function ensureKhoItemsPOS(force) {
  if (!force && KHO_ITEMS_CACHE.length) return KHO_ITEMS_CACHE;
  try {
    const snap = await fstore.collection('inventory_items_gieogieo').get();
    KHO_ITEMS_CACHE = snap.docs.map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'vi'));
  } catch (err) {
    console.warn('[Dụng cụ] không nạp được nguyên liệu (bỏ qua, vẫn gõ tay được):', err);
  }
  return KHO_ITEMS_CACHE;
}
// ── js/posgieo/pos_kho.v2.js
function preloadVesselImagesPOS(prepIds) { _preloadVesselsPOS((prepIds || []).map(vesselsForPrepPOS)); }
// ── js/posgieo/pos_kho.v2.js
function _preloadVesselsPOS(danhSach) {
  const urls = new Set();
  (danhSach || []).forEach(ds => (ds || []).forEach(v => {
    if (v.imageUrl) urls.add(v.imageUrl);
    (v.variants || []).forEach(x => { if (x.imageUrl) urls.add(x.imageUrl); });
  }));
  urls.forEach(u => { const im = new Image(); im.src = u; });
}
// ── js/posgieo/pos_prep.v2.js
async function openPrepBatchScreen() {
  showScreen('prepBatchScreen');
  _prepActiveListExpanded = false;
  const box = document.getElementById('prepBatchBody');
  prepSetBack(null);
  showLoading(box);
  try {
    const [prepSnap, itemSnap] = await Promise.all([
      fstore.collection('prep_items_gieogieo').get(),
      fstore.collection('inventory_items_gieogieo').get()
    ]);
    PREP_ITEMS_CACHE_POS = prepSnap.docs.map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => String(a.code || '').localeCompare(String(b.code || ''), 'vi'));
    KHO_ITEMS_CACHE = itemSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (err) {
    console.error('openPrepBatchScreen load failed', err);
    box.innerHTML = `<div style="text-align:center;padding:40px;color:#e74c3c;font-size:13px;">⚠️ Không tải được danh sách chế biến<br><span style="color:#5f6875;font-size:13px">${err.message || ''}</span></div>`;
    return;
  }
  if (!PREP_ITEMS_CACHE_POS.length) {
    box.innerHTML = '<div style="text-align:center;padding:40px 20px;color:#5f6875;"><div style="font-size:40px;margin-bottom:12px;">🥣</div><div style="font-weight:700;font-size:15px;color:var(--td);margin-bottom:8px;">Chưa có công thức chế biến nào</div><div style="font-size:13.5px;line-height:1.6;">Quản lý cần khai ở mục "Chế biến cấp 1" trước khi nhân viên báo nấu mẻ.</div></div>';
    return;
  }
  // [GĐ2] Nạp cả lô đang mở để hiện mục "Lô đang còn" + đồng hồ đếm ngược
  await loadPrepBatchesPOS();
  // [NL-RECON] Lượt chốt đã lưu xong nhưng mất mạng khi xóa khóa: dọn lại khi
  // quay vào màn nấu. Chỉ xóa khóa đúng chủ và đúng NL có trạng thái done.
  PREP_BATCHES_CACHE_POS.filter(b=>b.status==='cooking').forEach(b=>{
    const done=Object.entries(b.reconcileInputs||{}).filter(([,r])=>r.status==='done').map(([id])=>id);
    if(done.length)UnitEngine.prep.reconRelease(b.id,done).catch(err=>console.warn('Khôi phục khóa NL lỗi',err));
  });
  // [MỚI] Thư viện dụng cụ đựng + nạp trước ảnh. KHÔNG await ảnh — nút cân hiện
  // ngay, ảnh về sau; chờ ảnh ở đây là bắt bếp đứng nhìn màn trắng.
  await ensurePrepVesselsPOS();
  preloadVesselImagesPOS(PREP_ITEMS_CACHE_POS.map(x => x.id));
  const first = POS_PREP_CON_DUNG()[0] || PREP_ITEMS_CACHE_POS[0];
  prepBatchState = { prepId: first.id, ratio: 1, actualYield: Number(first.batchYield) || 0 };
  _prepSugLearnLead(PREP_BATCHES_CACHE_POS);
  const pre = window._prepSugPreselect; window._prepSugPreselect = null;
  const preP = pre && PREP_ITEMS_CACHE_POS.find(x => x.id === pre.prepId);
  if (preP) prepBatchState = { prepId: preP.id, ratio: pre.ratio, actualYield: round2((Number(preP.batchYield) || 0) * pre.ratio) };
  prepSugRefresh();

  // [MỚI] Có tiến trình quét mã dở dang được lưu tạm (xem prepStartGateScan) — khôi
  // phục đúng thành phẩm/tỷ lệ mẻ đang quét dở và mở thẳng màn quét, thay vì màn
  // chọn công thức mặc định khiến tưởng như mọi thứ đã mất.
  const savedScan = loadPrepStartScanState();
  const savedP = savedScan && PREP_ITEMS_CACHE_POS.find(x => x.id === savedScan.prepId);
  if (savedScan && savedP) {
    prepBatchState = { prepId: savedP.id, ratio: savedScan.ratio, actualYield: round2((Number(savedP.batchYield) || 0) * savedScan.ratio) };
    prepStartScanState = savedScan;
    toast('↩️ Đã khôi phục tiến trình quét mã dở dang');
    renderPrepStartScanGate();
    return;
  } else if (savedScan) {
    // Công thức đã bị xoá/tắt trong lúc bỏ dở — bỏ luôn bản lưu tạm, không có gì để khôi phục.
    clearPrepStartScanState();
  }

  renderPrepBatchForm();
}
// ── js/posgieo/pos_prep.v2.js
async function loadPrepBatchesPOS() {
  try {
    const snap = await fstore.collection('prep_batches_gieogieo')
      .where('status', 'in', ['cooking', 'finishing', 'active']).get();
    PREP_BATCHES_CACHE_POS = snap.docs.map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => String(a.finishedAt || a.startedAt || '').localeCompare(String(b.finishedAt || b.startedAt || '')));
    _prepBatchesLoadError = null;
    // [v18] Mẻ đã huỷ mà hoàn kho chưa xong (cancelSettled:false) — hiện thẻ "Hoàn tiếp". Lỗi đọc phần này không
    // được làm hỏng danh sách chính.
    try {
      const un = await fstore.collection('prep_batches_gieogieo').where('cancelSettled', '==', false).get();
      un.docs.forEach(d => { if (!PREP_BATCHES_CACHE_POS.some(x => x.id === d.id)) PREP_BATCHES_CACHE_POS.push({ id: d.id, ...d.data() }); });
    } catch (e) { console.warn('loadPrepBatchesPOS: không đọc được mẻ huỷ chưa hoàn xong', e); }
  } catch (err) {
    console.warn('loadPrepBatchesPOS lỗi:', err);
    PREP_BATCHES_CACHE_POS = [];
    _prepBatchesLoadError = err.code || err.message || 'Lỗi không rõ';
  }
}
// ── js/posgieo/pos_prep.v2.js
function renderPrepBatchForm() {
  const box = document.getElementById('prepBatchBody');
  prepSetBack(null);
  const p = PREP_ITEMS_CACHE_POS.find(x => x.id === prepBatchState.prepId);
  if (!p) { box.innerHTML = '<div style="text-align:center;padding:40px;color:#747c88">Chọn thành phẩm</div>'; return; }
  const nameOf = id => (KHO_ITEMS_CACHE.find(x => x.id === id) || {}).name || '(nguyên liệu đã xoá)';
  const unitOf = id => (KHO_ITEMS_CACHE.find(x => x.id === id) || {}).unit || '';
  const r = prepBatchState.ratio;

  // Lô đang chế biến / còn hạn của TẤT CẢ thành phẩm (không chỉ cái đang chọn) —
  // nhân viên cần thấy toàn cảnh để biết còn gì đang trên bếp, khỏi nấu trùng.
  const cooking = PREP_BATCHES_CACHE_POS.filter(b => b.status === 'cooking' || b.status === 'finishing');
  const unsettled = PREP_BATCHES_CACHE_POS.filter(b => b.status === 'cancelled' && b.cancelSettled === false);
  const active  = PREP_BATCHES_CACHE_POS.filter(b => b.status === 'active' && Number(b.qtyRemaining) > 0);

  const ratioBtn = (label, val) => `<button onclick="prepBatchSetRatio(${val})" style="flex:1;min-width:64px;min-height:44px;padding:11px 6px;border-radius:12px;border:1.5px solid ${Math.abs(r-val)<0.001?'var(--gd)':'#e6e1d2'};background:${Math.abs(r-val)<0.001?'#FDE6EA':'#fff'};color:${Math.abs(r-val)<0.001?'var(--gd)':'#888'};font-family:'Google Sans',sans-serif;font-weight:700;font-size:13.5px;cursor:pointer;">${label}</button>`;

  box.innerHTML = `
    ${prepSugCardHTML()}
    ${_prepBatchesLoadError ? `
    <div class="wal-section" style="margin:0 0 14px;border:1.5px solid #fca5a5;background:#fee2e2;">
      <div class="wal-section-title" style="color:#b91c1c;">⚠️ Không tải được danh sách lô đang chế biến</div>
      <div style="font-size:13px;color:#991b1b;line-height:1.6;">Lỗi: ${escHtmlPos(_prepBatchesLoadError)}<br>Nếu vừa bấm "Bắt đầu chế biến" mà không thấy thẻ hiện ra ở dưới: nguyên liệu <b>có thể đã bị trừ kho rồi</b>, chỉ là màn này không đọc lại được để hiện thẻ. Đừng bấm chế biến lại — thử bấm nút tải lại ở góc trên hoặc thoát vào lại màn này trước.</div>
      <button onclick="loadPrepBatchesPOS().then(renderPrepBatchForm)" style="width:100%;margin-top:8px;padding:11px;background:#fff;color:#b91c1c;border:1.5px solid #fca5a5;border-radius:12px;font-weight:700;font-size:13px;cursor:pointer;">Tải lại</button>
    </div>` : ''}
    ${unsettled.length ? `
    <div class="wal-section" style="margin:0 0 14px;border:1.5px solid #fca5a5;background:#fef2f2;">
      <div class="wal-section-title" style="color:#b91c1c;font-size:15px;">⚠️ Mẻ đã huỷ — hoàn kho chưa xong (${unsettled.length})</div>
      ${unsettled.map(b => `
        <div style="background:#fff;border:1.5px solid #fca5a5;border-radius:18px;padding:14px;margin-top:10px;">
          <div style="font-size:18px;font-weight:800;color:#7f1d1d;">${escHtmlPos(b.prepName || '')}</div>
          <div style="font-size:13px;color:#991b1b;margin-top:3px;">Huỷ ${b.cancelledAt ? fmtDateTimeShort(b.cancelledAt) : ''}${b.cancelledBy ? ' · ' + escHtmlPos(b.cancelledBy) : ''}${b.cancelReason ? ' · ' + escHtmlPos(b.cancelReason) : ''}</div>
          <div style="font-size:13px;color:#7f1d1d;margin-top:6px;line-height:1.5;">Còn nguyên liệu / tem chưa hoàn về kho (mất mạng hoặc tắt app giữa lúc huỷ). Bấm Hoàn tiếp — làm đúng như lúc huỷ, không cần nhập lại.</div>
          <button id="prepCancelRetry_${b.id}" onclick="retryPrepCancelSettle('${b.id}')" style="width:100%;min-height:52px;margin-top:10px;background:#b91c1c;color:#fff;border:none;border-radius:99px;font-family:'Google Sans',sans-serif;font-weight:800;font-size:15.5px;cursor:pointer;">Hoàn tiếp</button>
        </div>`).join('')}
    </div>` : ''}

    ${cooking.length ? `
    <div class="wal-section" style="margin:0 0 14px;border:1.5px solid #fcd34d;background:#fffbeb;">
      <div class="wal-section-title" style="color:#92400e;font-size:15px;">🔥 Đang chế biến (${cooking.length})</div>
      ${cooking.map(b => {
        if (b.status === 'finishing') return prepFinishingCardHTML(b);
        // [MỚI] Công thức mẻ này có dùng nguyên liệu "cái" (đơn vị nguyên, cần
        // dán tem) không — nếu có, nhắc quét ngay tại đây thay vì bắt nhân viên
        // nhớ quay lại màn Container sau. Bắt đầu chế biến chính là lúc gói/hộp
        // đó thực sự bị mở ra dùng.
        // [MỚI] Lô nào đã quét đủ ở cổng quét bắt buộc lúc bắt đầu (atomicScanDone)
        // thì khỏi nhắc lại — chỉ lô cũ tạo trước khi có cổng quét (thiếu cờ này)
        // mới còn cần banner nhắc quét ở đây.
        const atomicInputs = b.atomicScanDone ? [] : atomicUnitInputsForPrep(b.prepId);
        const reconPending = Object.entries(b.reconcileInputs || {}).filter(([,v])=>v.status!=='done');
        const pendingNames = reconPending.map(([itemId]) => (KHO_ITEMS_CACHE.find(x=>x.id===itemId)||{}).name||itemId);
        return `
        <div style="background:#fff;border:1.5px solid #fde68a;border-radius:22px;padding:16px;margin-top:12px;box-shadow:0 2px 10px rgba(146,64,14,.06);">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
            <div style="min-width:0;">
              <div style="font-size:21px;font-weight:800;color:#78350f;line-height:1.25;">${escHtmlPos(b.prepName || '')}</div>
              <div style="font-size:13px;color:#a16207;margin-top:4px;">Bắt đầu ${fmtDateTimeShort(b.startedAt)}</div>
            </div>
            <span class="prep-countdown" data-ready="${b.expectedReadyAt || ''}" data-pending="${reconPending.length}" style="flex-shrink:0;padding:7px 12px;border-radius:99px;background:#fef3c7;color:#92400e;font-size:13.5px;font-weight:800;white-space:nowrap;">—</span>
          </div>
          ${reconPending.length?`<div id="prepRecon_${b.id}" style="margin-top:14px;padding:14px;background:#EAF3FA;border-radius:18px;">
            <div style="font-size:14px;font-weight:800;color:#0c3f79;margin-bottom:10px;">⚖️ Cân lại NL đã lấy · còn ${reconPending.length}</div>
            ${reconPending.map(([itemId,row],i)=>{
              const act=row.status==='processing'?'Tiếp tục chốt':prepReconIsCountable(KHO_ITEMS_CACHE.find(x=>x.id===itemId))?'Đếm còn lại':'Cân còn lại';
              return `<button onclick="openPrepReconForm('${b.id}','${itemId}')" style="width:100%;min-height:64px;padding:12px 12px 12px 18px;margin-top:${i?8:0}px;background:#fff;border:2px solid #0c3f79;border-radius:18px;display:flex;align-items:center;justify-content:space-between;gap:10px;cursor:pointer;font-family:'Google Sans',sans-serif;">
                <span style="font-size:19px;font-weight:800;color:#0b2540;text-align:left;">${escHtmlPos(pendingNames[i])}${prepReconLowHint(row)}</span>
                <span style="flex-shrink:0;padding:10px 14px;border-radius:99px;background:#0c3f79;color:#fff;font-size:14px;font-weight:800;">${act} →</span>
              </button>`;}).join('')}
          </div>`:''}
          <button onclick="openPrepRecipeView('${b.id}')" class="pbt-recipe-btn" style="margin-top:12px;min-height:50px;border-radius:99px;font-size:15px;">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><line x1="9" y1="12" x2="15" y2="12"/><line x1="9" y1="16" x2="13" y2="16"/></svg>
            Xem công thức &amp; cách chế biến
          </button>
          <div style="display:flex;gap:10px;margin-top:12px;">
            <button onclick="openPrepCancelForm('${b.id}')" style="flex:1;min-height:56px;background:#fff;color:#b91c1c;border:2px solid #fca5a5;border-radius:99px;font-family:'Google Sans',sans-serif;font-weight:800;font-size:16px;cursor:pointer;">Huỷ mẻ</button>
            <button onclick="${reconPending.length?`prepFinishBlocked('${b.id}')`:`openPrepFinishForm('${b.id}')`}" style="flex:1.6;min-height:56px;background:#16a34a;color:#fff;opacity:${reconPending.length?'.45':'1'};border:none;border-radius:99px;font-family:'Google Sans',sans-serif;font-weight:800;font-size:16px;cursor:pointer;box-shadow:${reconPending.length?'none':'0 4px 12px rgba(22,163,74,.35)'};">Hoàn thành</button>
          </div>
          ${atomicInputs.length ? `
          <div style="margin-top:8px;padding:8px 10px;background:#fff7ed;border:1.5px solid #fdba74;border-radius:10px;">
            <div style="font-size:13px;font-weight:700;color:#9a3412;margin-bottom:4px;">📦 Mẻ này dùng nguyên liệu cần báo tem — quét mã gói vừa mở</div>
            ${atomicInputs.map(r => `
            <button onclick="scanToFinishContainerForItem('${r.itemId}')" style="width:100%;display:flex;justify-content:space-between;align-items:center;padding:12px 12px;min-height:48px;margin-top:6px;background:#fff;border:1.5px solid #fdba74;border-radius:11px;font-size:13.5px;font-weight:700;color:#9a3412;cursor:pointer;">
              <span>${(r.item && r.item.name) || ''}</span><span>🔍 Quét mã</span>
            </button>`).join('')}
          </div>` : ''}
        </div>`;
      }).join('')}
    </div>` : ''}

    ${active.length ? `
    <div class="wal-section" style="margin:0 0 14px;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
        <div style="font-size:20px;font-weight:800;color:var(--td);">Lô đang còn <span style="display:inline-block;min-width:28px;text-align:center;font-size:14px;font-weight:800;color:var(--gd);background:var(--gl);border-radius:999px;padding:3px 9px;margin-left:4px;vertical-align:3px;">${active.length}</span></div>
        ${active.length > PREP_ACTIVE_PREVIEW ? `<button onclick="togglePrepActiveList()" style="flex-shrink:0;display:flex;align-items:center;gap:5px;height:42px;padding:0 15px;background:#F6F4EF;color:var(--td);border:none;border-radius:999px;font-family:'Google Sans',sans-serif;font-size:14.5px;font-weight:800;cursor:pointer;">
          ${_prepActiveListExpanded ? 'Thu gọn' : 'Xem tất cả'}
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" style="${_prepActiveListExpanded ? 'transform:rotate(180deg);' : ''}"><path d="M6 9l6 6 6-6"/></svg>
        </button>` : ''}
      </div>
      ${(() => {
        // [MỚI] Nấu nhiều BTP dồn lại có thể tới 40-50 lô còn hạn — liệt kê hết là một
        // danh sách dài ngoằn phải cuộn qua trước khi tới được ô chọn thành phẩm cần
        // nấu bên dưới. Mặc định chỉ hiện 5 lô hoàn thành GẦN NHẤT, bấm "Xem thêm" mới
        // bung hết — luôn sắp theo đúng thời gian chế biến (finishedAt), mới nhất trước.
        const sorted = active.slice().sort((x, y) => String(y.finishedAt || '').localeCompare(String(x.finishedAt || '')));
        const shown = _prepActiveListExpanded ? sorted : sorted.slice(0, PREP_ACTIVE_PREVIEW);
        return `
        ${shown.map(b => {
          const nvNgan = (b.finishedBy || '').trim();
          const cookDur = fmtPrepCookDuration(b.startedAt, b.finishedAt);
          return `
        <div class="pbt-card" onclick="showPrepLabelCard('${b.id}')">
          <div class="pbt-card-top">
            <div style="min-width:0;">
              <div class="pbt-name">${escHtmlPos(b.prepName || '')}</div>
              ${b.batchCode ? `<div class="pbt-code">${escHtmlPos(b.batchCode)}</div>` : ''}
              <div class="pbt-meta">
                ${cookDur ? `Nấu <b>${cookDur}</b> · ` : ''}${fmtDateTimeShort(b.finishedAt)}<br>
                HSD <b>${prepExpiryLabel(b)}</b>${nvNgan ? ` · Người nấu <b>${escHtmlPos(nvNgan)}</b>` : ''}
              </div>
              ${prepUnitInfoPOS(b).stale ? `<div style="font-size:12.5px;color:#c0392b;font-weight:700;margin-top:4px;">Lô cũ đo bằng ${prepUnitInfoPOS(b).oldUnit} — nay tính bằng ${prepUnitInfoPOS(b).unit}. Dùng hết hoặc bỏ lô này rồi đếm lại.</div>` : ''}
            </div>
          </div>
          <div class="pbt-actions">
            <button class="pbt-btn pbt-edit" onclick="event.stopPropagation(); openPrepYieldEditForm('${b.id}')" title="Sửa định lượng thu được (cần mã quản lý)">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
              Sửa
            </button>
            <button class="pbt-btn pbt-print" onclick="event.stopPropagation(); printPrepBatchLabelNow('${b.id}')" title="In lại tem">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
              In tem
            </button>
          </div>
        </div>`;
        }).join('')}
`;
      })()}
      <div style="font-size:12.5px;color:#747c88;margin-top:8px;">Bấm vào lô để xem lại nội dung tem; bấm Sửa để sửa định lượng thu được nếu ghi sai lúc Hoàn thành (cần mã quản lý); bấm In tem để in lại khi bị bong/mờ hoặc khi chia lô sang hũ khác.</div>
    </div>` : ''}

    <div class="wal-section" style="margin:0 0 14px;">
      <div class="wal-section-title">Thành phẩm cần nấu</div>
      <div class="wal-input-group" style="padding:4px 14px;">
        <select onchange="prepBatchSelect(this.value)" style="width:100%;border:none;outline:none;font-family:'Google Sans',sans-serif;font-size:15px;font-weight:600;color:var(--td);background:transparent;padding:10px 0;">
          ${POS_PREP_CON_DUNG(p.id).map(x => `<option value="${x.id}" ${x.id === p.id ? 'selected' : ''}>${x.code || ''} · ${x.name || ''}</option>`).join('')}
        </select>
      </div>
      <div style="font-size:13px;color:#5f6875;margin-top:8px;">1 mẻ ra ${Number(p.batchYield || 0).toLocaleString('vi-VN')} ${p.unit || ''} · HSD ${prepExpiryLabel({ shelfLifeType: p.shelfLifeType, shelfLifeHours: p.shelfLifeHours, expiresAt: null })}${Number(p.prepTimeMinutes) > 0 ? ` · nấu ~${p.prepTimeMinutes} phút` : ''}</div>

      <div class="wal-input-label" style="margin:12px 0 6px;">Nấu bao nhiêu mẻ?</div>
      <!-- [FIX-UI] Ký hiệu phân số (¼ ½ ¾ 1½) trước đây dễ đọc nhầm/lẫn với nhau lúc đang
           bận tay pha chế — đổi hẳn sang số thập phân (0,25/0,5/0,75/1,5), viết theo đúng
           dấu phẩy thập phân tiếng Việt như mọi số khác trong app (xem toLocaleString('vi-VN')
           ở dòng ngay trên) để nhân viên đọc quen mắt, không phải suy ra phân số là bao nhiêu. -->
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        ${ratioBtn('0,25 mẻ', 0.25)}${ratioBtn('0,5 mẻ', 0.5)}${ratioBtn('0,75 mẻ', 0.75)}${ratioBtn('1 mẻ', 1)}
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;">
        ${ratioBtn('1,5 mẻ', 1.5)}${ratioBtn('2 mẻ', 2)}${ratioBtn('3 mẻ', 3)}${ratioBtn('4 mẻ', 4)}
      </div>
      <div style="display:flex;gap:10px;margin-top:8px;">
        <div style="flex:1;">
          <div class="wal-input-label" style="margin:0 0 4px;">Tỷ lệ mẻ</div>
          <div class="wal-input-group" style="margin-bottom:0;">
            <input type="number" inputmode="decimal" step="0.05" value="${r}" oninput="prepBatchSetRatio(this.value)">
          </div>
        </div>
        <div style="flex:1;">
          <div class="wal-input-label" style="margin:0 0 4px;">Hoặc cần thu (${p.unit || ''})</div>
          <div class="wal-input-group" style="margin-bottom:0;">
            <input type="number" inputmode="decimal" step="1" value="${prepBatchState.actualYield}" oninput="prepBatchSetTargetQty(this.value)">
          </div>
        </div>
      </div>
    </div>

    <div class="wal-section" style="margin:0 0 14px;">
      <div class="wal-section-title">Nguyên liệu cần cân</div>
      ${(p.batchInputs || []).map(row => {
        const exact = (Number(row.qty) || 0) * r;
        // [MỚI] Đối chiếu với tồn kho. Trước đây chỉ nấu được tối đa 1 mẻ nên hiếm
        // khi thiếu; giờ chọn được 4 mẻ thì rất dễ vượt tồn — mà kho vẫn trừ tuốt
        // xuống âm, không ai hay cho tới lúc kiểm kê.
        const it = KHO_ITEMS_CACHE.find(x => x.id === row.itemId);
        // NL không quản lý tồn (nước lọc, đá lấy từ máy) không có tồn kho → không báo thiếu.
        const ton = it && it.stockManaged !== false ? (Number(it.currentStock) || 0) : null;
        const thieu = (ton !== null) && exact > ton;
        return `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:12px 14px;margin-top:8px;background:${thieu ? '#fef2f2' : '#FFFCF0'};border:1.5px solid ${thieu ? '#fca5a5' : '#f0ead9'};border-radius:16px;">
          <span style="min-width:0;font-size:17px;font-weight:800;color:var(--td);line-height:1.3;">${nameOf(row.itemId)}${prepWholePackSize(it) ? `<span style="display:block;font-size:13px;color:#9a3412;font-weight:700;margin-top:2px;">Dùng nguyên ${escHtmlPos(it.countUnitName || 'gói')} — quét mã, không cân</span>` : ''}${thieu ? `<span style="display:block;font-size:13px;color:#c0392b;font-weight:700;margin-top:2px;">Kho không đủ cho lượng này</span>` : ''}</span>
          <span style="flex-shrink:0;padding:8px 14px;border-radius:99px;background:${thieu ? '#c0392b' : 'var(--gd)'};color:#fff;font-size:16px;font-weight:800;white-space:nowrap;">${fmtPrepQty(exact)} ${unitOf(row.itemId)}</span>
        </div>`;
      }).join('') || '<div style="font-size:13px;color:#747c88;padding:8px 0;">Công thức mẻ chưa khai nguyên liệu nào.</div>'}
      ${(() => {
        const thieuList = (p.batchInputs || []).filter(row => {
          const it = KHO_ITEMS_CACHE.find(x => x.id === row.itemId);
          return it && it.stockManaged !== false && (Number(row.qty) || 0) * r > (Number(it.currentStock) || 0);
        });
        return thieuList.length
          ? `<div style="margin-top:10px;padding:10px 12px;background:#fdf2f2;border:1.5px solid #f5c2c2;border-radius:10px;font-size:13px;color:#c0392b;font-weight:700;">Kho không đủ cho ${fmtPrepQty(r)} mẻ (${thieuList.length} nguyên liệu thiếu). Vẫn nấu được nhưng tồn kho sẽ âm — nên giảm số mẻ hoặc nhập hàng trước.</div>`
          : '';
      })()}
      <div style="font-size:12.5px;color:#5f6875;margin-top:8px;">Số lẻ giữ nguyên — cân bằng cân tiểu ly, không làm tròn để khỏi lệch công thức khi nấu mẻ nhỏ.</div>
    </div>

    ${(p.instructions || '').trim() ? `
    <div class="wal-section" style="margin:0 0 14px;">
      <div class="wal-section-title">Cách chế biến</div>
      <div style="font-size:13.5px;color:var(--td);line-height:1.7;white-space:pre-wrap;">${escHtmlPos(p.instructions.trim())}</div>
    </div>` : ''}

    <div class="wal-section" style="margin:0 0 14px;">
      ${renderPinInput('prepBatchStaff')}
    </div>
    <button id="prepStartBtn" onclick="startPrepBatchGate()" style="width:100%;padding:16px;min-height:54px;background:var(--gd);color:#fff;border:none;border-radius:14px;font-weight:700;font-size:16px;cursor:pointer;">🔥 Bắt đầu chế biến</button>
    <div style="font-size:13px;color:#5f6875;margin-top:8px;text-align:center;">Nguyên liệu bị trừ kho ngay khi bắt đầu. Nấu xong bấm "Hoàn thành" để cân và lấy mã lô.</div>
  `;
  startPrepCountdownTicker();
}
// ── js/posgieo/pos_prep.v2.js
function prepFinishBlocked(batchId) {
  const b = PREP_BATCHES_CACHE_POS.find(x => x.id === batchId);
  if (!b) return;
  const names = Object.entries(b.reconcileInputs || {}).filter(([, v]) => v.status !== 'done')
    .map(([id]) => (KHO_ITEMS_CACHE.find(x => x.id === id) || {}).name || id);
  toast('⚠️ Cần cân ' + names.join(', ') + ' trước khi Hoàn thành');
  const box = document.getElementById('prepRecon_' + batchId);
  if (box) {
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });
    box.animate([{ boxShadow: '0 0 0 0 rgba(0,98,173,.6)' }, { boxShadow: '0 0 0 10px rgba(0,98,173,0)' }], { duration: 700, iterations: 3 });
  }
}
// ── js/posgieo/pos_prep.v2.js
function prepFinishingCardHTML(b) {
  const pf = b._pendingFinish || null;
  const unit = escHtmlPos(b.unit || '');
  return `
        <div style="background:#fff;border:2px solid #fca5a5;border-radius:22px;padding:16px;margin-top:12px;">
          <div style="font-size:21px;font-weight:800;color:#78350f;line-height:1.25;">${escHtmlPos(b.prepName || '')}</div>
          <div style="font-size:13px;color:#a16207;margin-top:4px;">Bắt đầu ${fmtDateTimeShort(b.startedAt)}</div>
          <div style="margin-top:12px;padding:12px 14px;background:#fef2f2;border-radius:14px;font-size:13.5px;font-weight:700;color:#b91c1c;line-height:1.5;">
            Đã bấm Hoàn thành nhưng lưu chưa xong (mất mạng giữa chừng).${pf ? ` Số đã cân: <b>${fmtPrepQty(pf.qty)} ${unit}</b>${pf.staffFullName ? ' · ' + escHtmlPos(pf.staffFullName) : ''} — không cần cân lại.` : ''}
          </div>
          <button id="prepResume_${b.id}" onclick="${pf ? `resumePrepFinish('${b.id}')` : `openPrepFinishForm('${b.id}')`}" style="width:100%;min-height:56px;margin-top:12px;background:#16a34a;color:#fff;border:none;border-radius:99px;font-family:'Google Sans',sans-serif;font-weight:800;font-size:16px;cursor:pointer;">${pf ? 'Tiếp tục lưu' : 'Hoàn thành'}</button>
        </div>`;
}
// ── js/posgieo/pos_prep.v2.js
var PREP_START_SCAN_LS_KEY = 'gieo_prepStartScanState_v1';
// ── js/posgieo/pos_prep.v2.js
function savePrepStartScanState() {
  try {
    if (prepStartScanState) localStorage.setItem(PREP_START_SCAN_LS_KEY, JSON.stringify(prepStartScanState));
    else localStorage.removeItem(PREP_START_SCAN_LS_KEY);
  } catch (e) { /* localStorage không dùng được thì thôi, không chặn luồng chính */ }
}
// ── js/posgieo/pos_prep.v2.js
function loadPrepStartScanState() {
  try {
    const raw = localStorage.getItem(PREP_START_SCAN_LS_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}
// ── js/posgieo/pos_prep.v2.js
function clearPrepStartScanState() {
  prepStartScanState = null;
  try { localStorage.removeItem(PREP_START_SCAN_LS_KEY); } catch (e) {}
}
// ── js/posgieo/pos_prep.v2.js
function computeAtomicRequirementsForPrep(p, ratio) {
  const grouped=new Map();
  (p && p.batchInputs || []).filter(r=>r.itemId&&Number(r.qty)>0).forEach(r=>
    grouped.set(r.itemId,(grouped.get(r.itemId)||0)+Number(r.qty)));
  return [...grouped].map(([itemId,qty])=>({itemId,qty,
    item:KHO_ITEMS_CACHE.find(x=>x.id===itemId)}))
    .filter(r => UnitEngine.classify.isAtomic(r.item) || prepWholePackSize(r.item) > 0)
    .map(r => {
      const goi = prepWholePackSize(r.item);
      return {
        itemId: r.itemId,
        name: (r.item && r.item.name) || '',
        // Nguyên gói: số GÓI = lượng cần ÷ quy cách (prepCountQuantityError đã chặn trường hợp ra số gói lẻ).
        required: Math.max(1, Math.round(r.qty * (Number(ratio) || 0) / (goi || 1))),
        ...(goi ? { wholePack: goi, packName: r.item.countUnitName || 'gói', unit: r.item.unit || '' } : {})
      };
    });
}
// ── js/posgieo/pos_prep.v2.js
var PREP_RECON_LOCK_COLL = 'prep_ingredient_locks_gieogieo';
// ── js/posgieo/pos_prep.v2.js
var prepReconGate = null;
// ── js/posgieo/pos_prep.v2.js
function prepFlowError(msg, kind) { const e = new Error(msg); e.kind = kind; return e; }
// ── js/posgieo/pos_prep.v2.js
function prepBlockedAlertId(batchId, itemId) { return ('pos_prep_blocked_' + (batchId || 'x') + '_' + (itemId || 'x')).replace(/[^\w\-]/g, '_').slice(0, 180); }
// ── js/posgieo/pos_prep.v2.js
var _prepReconStuck = {};
// ── js/posgieo/pos_prep.v2.js
async function prepFlowToastError(err, prefix) {
  const msg = (prefix || '') + (err && err.message || err);
  const st = prepReconForm;
  if (err && err.kind === 'reload') {
    toast('🔄 Mẻ vừa được cập nhật — đã tự tải lại màn hình');
    try {
      if (st && st.batchId && st.itemId) { prepReconForm = null; await openPrepReconForm(st.batchId, st.itemId); }
      else if (typeof openPrepBatchScreen === 'function') openPrepBatchScreen();
    } catch (e) { console.warn('[NL-RECON] tự tải lại lỗi', e); }
    return;
  }
  if (err && err.kind === 'manager') {
    const it = st && KHO_ITEMS_CACHE.find(x => x.id === st.itemId);
    const docId = prepBlockedAlertId(st && st.batchId, st && st.itemId);
    if (st && st.batchId && st.itemId) _prepReconStuck[st.batchId + '|' + st.itemId] = String(err.message || err);
    try {
      await fstore.collection('alerts_gieogieo').doc(docId).set({
        type: 'pos_prep_blocked', severity: 'warning', status: 'new',
        title: 'Đối chiếu NL khi nấu cần Quản lý xử lý',
        message: String(err.message || err), batchId: (st && st.batchId) || '', itemId: (st && st.itemId) || '',
        itemName: (it && it.name) || '', businessDate: posDateKey(), createdAt: vnDate().toISOString()
      }, { merge: true });
      toast('⚠️ ' + msg + ' — đã báo Quản lý. Có thể tự chốt theo số cân hiện có ở khung đỏ trên màn này');
    } catch (e) {
      console.warn('[NL-RECON] gửi cảnh báo Quản lý lỗi', e);
      toast('⚠️ ' + msg + ' — chưa gửi được cảnh báo. Có thể tự chốt theo số cân hiện có ở khung đỏ trên màn này');
    }
    // Vẽ lại màn đối chiếu để hiện khối tự chốt (openPrepReconForm tự bắt lỗi của nó — không lặp lại vào đây).
    if (st && st.batchId && st.itemId) openPrepReconForm(st.batchId, st.itemId).catch(() => {});
    return;
  }
  toast('❌ ' + msg);
}
// ── js/posgieo/pos_prep.v2.js
var PREP_CONFIRM_RATIO = 0.25;
// ── js/posgieo/pos_prep.v2.js
function prepConfirmMin(item) {
  const u = String(item && item.unit || '').trim().toLowerCase();
  return ({ g: 15, ml: 15, kg: 0.015, l: 0.015, 'lít': 0.015 })[u] ?? 1;
}
// ── js/posgieo/pos_prep.v2.js
function prepBigDev(dev, base, item) {
  const d = Math.abs(Number(dev) || 0);
  return d >= Math.max(prepConfirmMin(item), Math.max(0, Number(base) || 0) * PREP_CONFIRM_RATIO) - 0.005;
}
// ── js/posgieo/pos_prep.v2.js
function _prepMs(v) { return typeof v === 'number' ? v : (Date.parse(v) || 0); }
// ── js/posgieo/pos_prep.v2.js
async function prepLastRecorder(x) {
  const out = [], cp = x && x.fromCheckpoint;
  if (cp && cp.at) out.push({ stage: cp.stage || '', at: cp.at, employeeId: cp.employeeId || '', employeeName: cp.employeeName || '', batchId: cp.batchId || '' });
  if (x && x.id && x.id !== '__aggregate') {
    try {
      const d = await fstore.collection(STOCK_CONTAINERS_COLL).doc(x.id).get(), c = d.exists ? (d.data() || {}) : {};
      const sw = c.lastShiftWeigh;
      if (sw && sw.at) {
        const emp = (EMPLOYEES_CACHE_POS || []).find(e => e.fullName === sw.by);
        out.push({ stage: 'shift', at: sw.at, employeeId: emp ? emp.id : '', employeeName: sw.by || '', op: sw.op || '' });
      }
      const ma = (Array.isArray(c.managerAdjusts) ? c.managerAdjusts : []).filter(a => a && a.at).sort((a, b) => _prepMs(b.at) - _prepMs(a.at))[0];
      if (ma) out.push({ stage: 'manager', at: ma.at, employeeId: '', employeeName: 'Quản lý (sửa tồn mã)', op: ma.op || '' });
    } catch (err) { console.warn('[CHẶN NHẬP SAI] chưa đọc được lần ghi trước của mã', x.id, err); }
  }
  out.sort((a, b) => _prepMs(b.at) - _prepMs(a.at));
  return out[0] || null;
}
// ── js/posgieo/pos_prep.v2.js
function prepPriorRowIds(prev, x) {
  if (!prev || !x) return [];
  if (prev.stage === 'after' && prev.batchId) return ['prep_after_' + prev.batchId + '_' + x.itemId, 'prep_variance_' + prev.batchId + '_' + x.itemId];
  if (prev.stage === 'before' && prev.batchId) return ['prep_pre_' + prev.batchId + '_' + x.id];
  if (prev.stage === 'new_open' && prev.batchId) return ['prep_new_' + prev.batchId + '_' + x.id];
  if (prev.stage === 'shift' && prev.op) return [prev.op + '_' + x.id];
  return [];
}
// ── js/posgieo/pos_prep.v2.js
async function prepMarkPriorEntryError(prev, x, qty, batchId, staffEmp, prepName, counted) {
  try {
    const at = vnDate().toISOString();
    const fields = { entryErrorConfirmed: true, entryErrorQty: qty, entryErrorFoundInBatch: batchId,
      entryErrorCorrectedBy: staffEmp.fullName || '', entryErrorCorrectedById: staffEmp.id || '', entryErrorAt: at };
    const marked = [];
    for (const id of prepPriorRowIds(prev, x))
      if (await UnitEngine.ledger.annotate(id, fields).then(() => true, () => false)) marked.push(id);
    const who = prev ? (prev.employeeName || 'chưa rõ người') : 'chưa rõ người';
    await fstore.collection('alerts_gieogieo').doc('prep_entry_error_' + batchId + '_' + x.itemId).set({
      type: 'prep_entry_error', severity: 'danger', status: 'new', stage: 'before',
      businessDate: posDateKey(), createdAt: at, itemId: x.itemId, batchId, gap: qty, markedTxIds: marked,
      title: 'Sổ ' + (x.itemName || x.itemId) + ' ghi thấp hơn thực tế ' + fmtPrepQty(qty) + ' ' + (x.unit || '') + ' — lần ghi trước nhập sai (' + who + ')',
      previousWeighers: [{ unitId: x.id, code: x.code || '', qty, stage: prev ? prev.stage : '', employeeId: prev ? prev.employeeId || '' : '',
        employeeName: prev ? prev.employeeName || '' : '', batchId: prev ? prev.batchId || '' : '', at: prev ? String(prev.at || '') : '' }],
      correctedBy: staffEmp.fullName || '', correctedById: staffEmp.id || '',
      note: 'Cân trước mẻ ' + (prepName || '') + ': ' + (staffEmp.fullName || '') + ' ghi ' + fmtPrepQty(counted) + ' ' + (x.unit || '') + ', sổ chỉ còn '
        + fmtPrepQty(x.unitBase) + ' (mã ' + (x.code || '') + '). Lần ghi trước: ' + who + (prev && prev.at ? ' lúc ' + fmtDateTimeShort(prev.at) : '')
        + ' — đã xác nhận nhập sai, phần chênh ghi cho người nhập sai, không tính cho người phát hiện. Quán không mất hàng.'
    }, { merge: true });
  } catch (err) { console.warn('[CHẶN NHẬP SAI] chưa đánh dấu / báo được lần ghi trước', x && x.itemId, err); }
}
// ── js/posgieo/pos_prep.v2.js
function prepReconConfirmBigDiff(st, row, submitted, comparison, surplusMode, staffEmp, countable) {
  const item = KHO_ITEMS_CACHE.find(x => x.id === st.itemId), name = (item && item.name) || '', u = row.unit || (item && item.unit) || '';
  const verb = countable ? 'đếm' : 'cân', who = staffEmp.fullName || 'bạn', exp = Number(row.expected) || 0;
  const left = round2(submitted.reduce((n, x) => n + (Number(x.after) || 0), 0));
  const lech = surplusMode ? round2(submitted.filter(x => !x.finished && x.after > x.baseline + 0.015).reduce((n, x) => n + x.after - x.baseline, 0)) : round2(comparison.observed - exp);
  if (!prepBigDev(lech, exp, item)) return Promise.resolve(true);
  return posConfirm(`${name}: bạn nhập còn ${fmtPrepQty(left)} ${u} — khác nhiều so với mức dùng của mẻ. Kiểm tra bì, dụng cụ và đúng mã.\n`
    + (surplusMode ? '' : `Nếu đúng, phần lệch được ghi tên ${who} và báo Quản lý.\n`)
    + `Bạn chắc chắn ${verb} đúng ${fmtPrepQty(left)} ${u}?`, { okText: 'Đúng, tôi chắc chắn', cancelText: countable ? 'Đếm lại' : 'Cân lại' });
}
// ── js/posgieo/pos_prep.v2.js
function prepCountPartsToQty(whole,partial,ref) {
  const w=Number(whole),pc=Number(partial);
  if(!Number.isInteger(w)||w<0||!Number.isInteger(pc)||pc<0)return NaN;
  if(!pc)return w;
  const r=Math.max(0,Number(ref)||0),f=round2(r-Math.floor(r+0.005));
  const first=f>0.005&&f<0.995?f:0.5;
  return round2(w+first+(pc-1)*0.5);
}
// ── js/posgieo/pos_prep.v2.js
function prepCountInputsHtml(idPrefix,v,onEvent,handler) {
  const st='width:100%;min-width:0;box-sizing:border-box;padding:11px;border:1.5px solid #0c3f7955;border-radius:12px';
  return `<div style="display:flex;gap:6px;flex:1;min-width:0">
    <label style="flex:1;min-width:0;font-size:12.5px;color:#0c3f79;font-weight:700">Còn nguyên
      <input id="${idPrefix}_w" type="number" min="0" step="1" inputmode="numeric" value="${Number.isInteger(v?.whole)?v.whole:''}" placeholder="0" ${onEvent}="${handler}" style="${st}"></label>
    <label style="flex:1;min-width:0;font-size:12.5px;color:#0c3f79;font-weight:700">Đang dùng dở
      <input id="${idPrefix}_p" type="number" min="0" step="1" inputmode="numeric" value="${Number.isInteger(v?.partial)?v.partial:''}" placeholder="0" ${onEvent}="${handler}" style="${st}"></label>
  </div>`;
}
// ── js/posgieo/pos_prep.v2.js
function prepCountReadInputs(idPrefix) {
  const w=document.getElementById(idPrefix+'_w'),pc=document.getElementById(idPrefix+'_p');
  const wv=w?w.value:'',pv=pc?pc.value:'';
  if(wv===''&&pv==='')return null;
  return {whole:wv===''?0:Number(wv),partial:pv===''?0:Number(pv)};
}
// ── js/posgieo/pos_prep.v2.js
function prepCountQuantityError(p,ratio) {
  const per=new Map();
  (p.batchInputs||[]).filter(r=>r.itemId&&Number(r.qty)>0).forEach(r=>
    per.set(r.itemId,(per.get(r.itemId)||0)+Number(r.qty)));
  for(const [id,perBatch] of per){
    const item=KHO_ITEMS_CACHE.find(x=>x.id===id);
    const goi=prepWholePackSize(item);
    if(goi){   // [NẤU NGUYÊN GÓI] số mẻ phải ra tròn gói
      const soGoi=round2(perBatch*ratio/goi);
      if(!Number.isInteger(soGoi))
        return item.name+' dùng nguyên '+(item.countUnitName||'gói')+' ('+fmtPrepQty(goi)+' '+(item.unit||'')+'): '+fmtPrepQty(perBatch*ratio)+' '+(item.unit||'')+' = '+fmtPrepQty(soGoi)+' '+(item.countUnitName||'gói')+' — chọn số mẻ ra tròn '+(item.countUnitName||'gói');
      continue;
    }
    if(!item||item.stockManaged===false||!prepReconIsCountable(item))continue;
    const qty=round2(perBatch*ratio);
    if(!(UnitEngine.classify.isAtomic(item)||Number.isInteger(round2(perBatch))))continue;   // loại C
    if(!Number.isInteger(qty))
      return 'Định mức '+item.name+' × tỷ lệ mẻ ra '+qty+' cái lẻ — chọn số mẻ khác để ra số cái nguyên';
  }
  return '';
}
// ── js/posgieo/pos_prep.v2.js
function prepReconRows(p, ratio) {
  const grouped=new Map();
  (p.batchInputs||[]).filter(r=>r.itemId&&Number(r.qty)>0).forEach(r=>
    grouped.set(r.itemId,(grouped.get(r.itemId)||0)+Number(r.qty)*ratio));
  return [...grouped].map(([itemId,expected])=>({itemId,expected,
    item:KHO_ITEMS_CACHE.find(x=>x.id===itemId)})).filter(r=>
    r.item && r.item.stockManaged !== false && r.item.staffCounts !== false
    && (posItemWeighFactor(r.item)>0 || prepReconIsCountable(r.item))
    && !UnitEngine.classify.isAtomic(r.item) && !prepWholePackSize(r.item));
}
// ── js/posgieo/pos_prep.v2.js
function prepReconRiskUnits(units,expected) {
  const total=units.reduce((n,u)=>n+Math.max(0,u.unitBase),0);
  if(total>=expected-0.005)return [];
  const out=[];let left=expected;
  for(const u of units){if(left<=0)break;out.push({unit:u,need:left});left-=Math.max(0,u.unitBase);}
  return out;
}
// ── js/posgieo/pos_prep.v2.js
var PREP_RESIDUE_RATIO = 0.02;
// ── js/posgieo/pos_prep.v2.js
function prepReconResidueAuto(units,finishedIds,comparison,expected) {
  const fin=units.filter(u=>finishedIds.has(u.id));
  if(!fin.length||!comparison)return null;
  const diff=round2(comparison.observed-expected);
  const limit=round2(fin.reduce((n,u)=>n+(Number(u.capacity)||0)*PREP_RESIDUE_RATIO,0));
  if(!(diff>0.015)||diff>limit+0.005)return null;
  if(comparison.lotBreakdown.some(u=>u.delta< -0.015))return null;
  return {kind:'waste',note:'Hao hụt đáy bao (tự ghi, ≤'+Math.round(PREP_RESIDUE_RATIO*100)+'% dung tích) · '+fin.map(u=>u.code).join(', ')};
}
// ── js/posgieo/pos_prep.v2.js
async function prepReconBeforeGate(p, ratio) {
  const countError=prepCountQuantityError(p,ratio);
  if(countError)throw new Error(countError);
  const key=p.id+':'+ratio;
  if(prepReconGate && prepReconGate.key===key && prepReconGate.ready) return true;
  if(!prepReconGate || prepReconGate.key!==key) {
    await ensureOriginalPacksPOS().catch(err=>{ throw new Error('Không tải được bì bao gói: '+(err.message||err)); });
    const rows=prepReconRows(p,ratio), targets=[];
    for(const r of rows) {
      if(!prepReconIsCountable(r.item)&&!itemCanWeighPOS(r.itemId))
        throw new Error('NL '+r.item.name+' cần cân nhưng chưa có dụng cụ hoặc bì bao gói gốc trong Quản lý');
      if(r.item.trackingMode==='unit' || r.item.trackingMode==='batch') {
        const units=await UnitEngine.prep.reconReadUnits(r.itemId);
        if(!units.length) throw new Error('Mở mã '+r.item.name+' trong Kho trước khi bắt đầu nấu');
        for(const {unit:u,need} of prepReconRiskUnits(units,r.expected))
          targets.push({itemId:r.itemId,itemName:r.item.name,unit:r.item.unit,...u,
            expected:need,multiOpen:units.length>1,
            fromCheckpoint:await UnitEngine.prep.reconCheckpointAtStart(u)});
      } else {
        const doc=await fstore.collection('inventory_items_gieogieo').doc(r.itemId).get();
        const book=Number(doc.data().currentStock)||0;
        if(book<r.expected)targets.push({itemId:r.itemId,itemName:r.item.name,unit:r.item.unit,id:'__aggregate',
          code:'Tồn chung',unitBase:book,expected:r.expected});
      }
    }
    prepReconGate={key,targets,values:{},ready:!targets.length};
  }
  if(!prepReconGate.ready) { renderPrepReconPreflight(); return false; }
  return true;
}
// ── js/posgieo/pos_prep.v2.js
function renderPrepReconPreflight() {
  const st=prepReconGate,box=document.getElementById('prepBatchBody');if(!st||!box)return;
  prepSetBack(() => { prepReconGate = null; renderPrepBatchForm(); });
  // Màn này thay thế form mẻ (nơi có ô PIN) — phải vẽ lại ô PIN ở đây, không thì
  // bấm Tiếp tục sẽ không xác thực được người bắt đầu mẻ. Giữ PIN đã gõ qua lượt vẽ lại.
  const pinEl=document.getElementById('prepBatchStaffPin');
  const pinTyped=pinEl&&pinEl.type!=='hidden'?pinEl.value:'';
  box.innerHTML=`<div class="wal-section" style="--gd:#0c3f79;--gl:#EAF3FA;border:1.5px solid #0c3f79;background:#EAF3FA">
    <div class="wal-section-title" style="color:#0c3f79">Cân trước khi lấy NL</div>
    <div style="font-size:13px;color:#345">Cân hoặc đếm lượng đang có trước khi lấy. Máy không hiện số trên sổ.</div>
    ${st.targets.map((x,i)=>`<div style="padding:12px 0;border-bottom:1px solid #0c3f7944;display:flex;align-items:center;gap:10px">
      <div style="flex:1"><b>${escHtmlPos(x.itemName)}</b><div style="font-size:13px">${escHtmlPos(x.code)} · mẻ cần ${fmtPrepQty(x.expected)}</div>
      ${Number.isFinite(st.values[i]?.qty)?`<b style="color:#0c3f79">Đã ghi: ${fmtPrepQty(st.values[i].qty)} ${escHtmlPos(x.unit)}</b>`:''}
      ${prepReconIsCountable(KHO_ITEMS_CACHE.find(it=>it.id===x.itemId))?`<b id="prepReconPre${i}_q" style="display:block;color:#0c3f79;font-size:13px">${Number.isFinite(st.values[i]?.qty)?'= '+fmtPrepQty(st.values[i].qty)+' '+escHtmlPos(x.unit):''}</b>`:''}
      ${Number.isFinite(st.values[i]?.qty)?`<input placeholder="${st.values[i].hoiLyDo?'Lý do (bắt buộc)':'Ghi chú (nếu có)'}" value="${escHtmlPos(st.values[i].reason||'')}" oninput="prepReconPreReason(${i},this.value)" style="width:100%;box-sizing:border-box;padding:9px;margin-top:6px;border:1px solid #0c3f79;border-radius:10px">`:''}
      ${x.multiOpen?`<div style="font-size:13px;color:#0c3f79">${st.values[i]?.verifiedUnitId===x.id?'Đã quét đúng tem':'Quét đúng tem '+escHtmlPos(x.code)+' trước khi cân/đếm'}</div>`:''}</div>
      ${prepReconIsCountable(KHO_ITEMS_CACHE.find(it=>it.id===x.itemId))
        ? `${x.multiOpen?`<button onclick="prepReconPreScan(${i})" style="padding:10px;background:#fff;color:#0c3f79;border:1px solid #0c3f79;border-radius:10px">Quét tem</button>`:''}${prepCountInputsHtml('prepReconPre'+i,st.values[i],'oninput','prepReconPreCount('+i+')')}`
        : `<button onclick="prepReconPreWeigh(${i})" style="padding:10px;background:#0c3f79;color:#fff;border:0;border-radius:10px">Cân</button>`}
    </div>`).join('')}</div>
    <div class="wal-section" style="margin:12px 0">${renderPinInput('prepBatchStaff')}</div>
    <button id="prepReconPreContinue" onclick="prepReconPreflightDone()" ${prepReconGateReady(st)?'':'disabled'} style="width:100%;padding:14px;border:0;border-radius:12px;background:#0c3f79;color:#fff">Tiếp tục</button>
    <button onclick="prepReconGate=null;renderPrepBatchForm()" style="width:100%;padding:12px;border:0;background:none;color:#0c3f79">Quay lại</button>`;
  const pinNew=document.getElementById('prepBatchStaffPin');
  if(pinTyped&&pinNew&&pinNew.type!=='hidden'){pinNew.value=pinTyped;if(typeof onPinFieldInput==='function')onPinFieldInput('prepBatchStaff');}
}
// ── js/posgieo/pos_prep.v2.js
function prepReconGateReady(st) {
  return !!st&&st.targets.every((x,i)=>Number.isFinite(st.values[i]?.qty)
    &&(!st.values[i].hoiLyDo||!!(st.values[i].reason||'').trim())
    &&(!x.multiOpen||st.values[i].verifiedUnitId===x.id));
}
// ── js/posgieo/pos_prep.v2.js
function prepReconPreReason(i,value) {
  if(!prepReconGate?.values[i])return;
  prepReconGate.values[i].reason=value;
  const btn=document.getElementById('prepReconPreContinue');
  if(btn)btn.disabled=!prepReconGateReady(prepReconGate);
}
// ── js/posgieo/pos_prep.v2.js
async function prepReconScanExact(itemId,unitId,code) {
  if(typeof posScan!=='function'){toast('⚠️ Máy này chưa quét được tem');return false;}
  const scan=await posScan();
  if(!scan.ok){if(scan.error!=='cancelled')toast('⚠️ '+posScanErrorText(scan.error));return false;}
  const container=await UnitEngine.codes.find(scan.code);
  if(!container||container.id!==unitId||container.itemId!==itemId||container.status!=='open'){
    toast('⚠️ Cần quét đúng tem '+code+' đang mở, không dùng số cân của mã khác');return false;
  }
  return true;
}
// ── js/posgieo/pos_prep.v2.js
async function prepReconPreScan(i) {
  const x=prepReconGate?.targets[i];if(!x||!x.multiOpen)return;
  try{
    if(!await prepReconScanExact(x.itemId,x.id,x.code))return;
    prepReconGate.values[i]={...(prepReconGate.values[i]||{}),verifiedUnitId:x.id};
    renderPrepReconPreflight();
  }catch(err){toast('❌ Không kiểm tra được tem: '+(err.message||err));}
}
// ── js/posgieo/pos_prep.v2.js
async function prepReconPreWeigh(i) {
  const x=prepReconGate&&prepReconGate.targets[i];if(!x)return;
  if(x.multiOpen){
    try{if(!await prepReconScanExact(x.itemId,x.id,x.code))return;}
    catch(err){toast('❌ Không kiểm tra được tem: '+(err.message||err));return;}
  }
  openWeighPad({itemId:x.itemId,unit:x.unit,title:'Cân trước · '+x.itemName+' · '+x.code,
    reconcileMode:true,allowZero:true,onDone:(qty,lines)=>{prepReconGate.values[i]={qty,lines,
      reason:prepReconGate.values[i]?.reason||'',verifiedUnitId:x.multiOpen?x.id:''};renderPrepReconPreflight();}});
}
// ── js/posgieo/pos_prep.v2.js
function prepReconPreCount(i) {
  if(!prepReconGate)return;
  const x=prepReconGate.targets[i],c=prepCountReadInputs('prepReconPre'+i);
  const qty=c?prepCountPartsToQty(c.whole,c.partial,x&&x.unitBase):NaN;
  prepReconGate.values[i]={...(prepReconGate.values[i]||{}),qty,manual:true,
    whole:c?c.whole:undefined,partial:c?c.partial:undefined};
  const hint=document.getElementById('prepReconPre'+i+'_q');
  if(hint)hint.textContent=Number.isFinite(qty)?'= '+fmtPrepQty(qty)+' '+(x&&x.unit||''):'';
  const btn=document.getElementById('prepReconPreContinue');
  if(btn)btn.disabled=!prepReconGateReady(prepReconGate);
}
// ── js/posgieo/pos_prep.v2.js
var _prepPreflightAsking = false;
// ── js/posgieo/pos_prep.v2.js
async function prepReconPreflightDone() {
  if(_prepPreflightAsking||!prepReconGateReady(prepReconGate))return;
  const st=prepReconGate;_prepPreflightAsking=true;
  try{
    for(let i=0;i<st.targets.length;i++){
      const x=st.targets[i],v=st.values[i],item=KHO_ITEMS_CACHE.find(it=>it.id===x.itemId);
      const dev=round2(v.qty-x.unitBase),u=x.unit||'',countable=prepReconIsCountable(item);
      if(dev>0.015&&v.prev===undefined)v.prev=await prepLastRecorder(x);   // ghi kèm dòng cân trước lúc bắt đầu mẻ
      if(v.confirmedQty===v.qty||!prepBigDev(dev,x.expected,item))continue;
      const verb=countable?'đếm':'cân';
      const msg=`${x.itemName} · mã ${x.code}\nBạn ${verb} được ${fmtPrepQty(v.qty)} ${u} — khác nhiều so với lần ghi trước. Kiểm tra bì, dụng cụ và đúng mã.\nBạn chắc chắn ${verb} đúng ${fmtPrepQty(v.qty)} ${u}?`;
      if(!(await posConfirm(msg,{okText:'Đúng, tôi chắc chắn',cancelText:countable?'Đếm lại':'Cân lại'}))){
        st.values[i]={reason:v.reason||'',verifiedUnitId:v.verifiedUnitId||'',...(v.prev!==undefined?{prev:v.prev}:{})};
        if(prepReconGate===st)renderPrepReconPreflight();
        return;
      }
      v.confirmedQty=v.qty;
      if(!(v.reason||'').trim()){v.hoiLyDo=true;if(prepReconGate===st)renderPrepReconPreflight();toast('Ghi lý do rồi bấm Tiếp tục');return;}
    }
  }finally{_prepPreflightAsking=false;}
  if(prepReconGate!==st||!prepReconGateReady(st))return;
  st.ready=true;startPrepBatchGate();
}
// ── js/posgieo/pos_prep.v2.js
async function prepReconBaseline(row) {
  if(row.item.trackingMode==='unit'||row.item.trackingMode==='batch'){
    const units=await UnitEngine.prep.reconReadUnits(row.itemId);
    if(!units.length)throw new Error('Chưa có mã đang mở cho '+row.item.name);
    const pre=prepReconGate&&prepReconGate.targets||[];
    return {status:'pending',expected:row.expected,unit:row.item.unit,units:await Promise.all(units.map(async u=>({
      id:u.id,code:u.code,baseline:u.unitBase,heldAtBook:u.held||0,capacity:u.capacity,
      startCheckpoint:await UnitEngine.prep.reconCheckpointAtStart(u),
      preVerified:pre.some(x=>x.itemId===row.itemId&&x.id===u.id)})))};
  }
  const snap=await fstore.collection('inventory_items_gieogieo').doc(row.itemId).get();
  return {status:'pending',expected:row.expected,unit:row.item.unit,
    units:[{id:'__aggregate',code:'Tồn chung',baseline:Number(snap.data().currentStock)||0,capacity:0,
      preVerified:!!(prepReconGate&&prepReconGate.targets.some(x=>x.itemId===row.itemId&&x.id==='__aggregate'))}]};
}
// ── js/posgieo/pos_prep.v2.js
async function prepReconCheckNewRisk(rows, gate) {
  const pre=gate&&gate.targets||[];
  for(const r of rows) {
    if(r.item.trackingMode==='unit'||r.item.trackingMode==='batch') {
      for(const {unit:u} of prepReconRiskUnits(await UnitEngine.prep.reconReadUnits(r.itemId),r.expected))
        if(!pre.some(x=>x.itemId===r.itemId&&x.id===u.id))
          throw new Error('Tồn '+r.item.name+' vừa thay đổi — cân trước lại rồi bắt đầu mẻ');
    }else{
      const doc=await fstore.collection('inventory_items_gieogieo').doc(r.itemId).get();
      if((Number(doc.data().currentStock)||0)<r.expected
          && !pre.some(x=>x.itemId===r.itemId&&x.id==='__aggregate'))
        throw new Error('Tồn '+r.item.name+' vừa xuống dưới lượng mẻ — cân trước lại');
    }
  }
}
// ── js/posgieo/pos_prep.v2.js
async function prepReconOpenNext(batchId,itemId) {
  const st=prepReconForm;
  if(!st||st.batchId!==batchId||st.itemId!==itemId)return;
  const batchRef=fstore.collection('prep_batches_gieogieo').doc(batchId);
  const doc=await batchRef.get(),row=doc.data()&&doc.data().reconcileInputs&&doc.data().reconcileInputs[itemId];
  if(!row||row.status!=='pending'){prepFlowToastError(prepFlowError('NL đã được chốt','reload'));return;}
  const live=await UnitEngine.prep.reconReadUnits(itemId);
  if(live.some(u=>!row.units.some(x=>x.id===u.id))){toast('⚠️ Ghi mốc mã vừa mở trước khi quét tiếp');return;}
  const exhausted=row.units.find(u=>u.id!=='__aggregate'&&st.values[u.id]
    && Math.abs(st.values[u.id].qty)<0.005&&!(row.transitionCounts||{})[u.id]);
  if(!exhausted){toast('⚠️ Ghi số còn 0 của mã cũ trước khi mở mã tiếp theo');return;}
  if(st.values[exhausted.id].manual&&!(st.note||'').trim()){
    toast('⚠️ Nhập lý do khi ghi hết mã bằng tay');return;
  }
  if(typeof posScan!=='function'){toast('⚠️ Máy này chưa quét được');return;}
  const r=await posScan();if(!r.ok)return;
  const c=await UnitEngine.codes.find(r.code);
  if(!c||c.itemId!==itemId||c.status!=='sealed'){
    toast('⚠️ Quét đúng mã còn nguyên seal của nguyên liệu này');return;
  }
  try{
    // [E4.6] Ghi mốc "mã cũ đã hết" vào mẻ — unit_engine.v1.js (prep.reconMarkExhausted).
    await UnitEngine.prep.reconMarkExhausted(batchId,itemId,exhausted.id,{after:0,code:exhausted.code,at:vnDate().toISOString(),
      manual:!!st.values[exhausted.id].manual,reason:(st.note||'').trim(),
      weighings:st.values[exhausted.id].lines||[]});
  }catch(err){prepFlowToastError(err,'Không ghi được mốc mã cũ: ');return;}
  prepReconOpeningContext={batchId,itemId,exhaustedId:exhausted.id};
  openStockScanSheet(`<div class="wal-section" style="--gd:#0c3f79;--gl:#EAF3FA;border:1.5px solid #0c3f79;background:#EAF3FA">
    <div class="wal-section-title" style="color:#0c3f79">Mở mã tiếp theo · ${escHtmlPos(c.itemName||'')}</div>
    <div>${escHtmlPos(c.code||'')} · ${fmtPrepQty(c.baseQty)} ${escHtmlPos(c.unit||'')}</div>
    <div style="font-size:13px;margin-top:8px">Sau khi mở, quay lại mẻ và ghi mốc ${prepReconIsCountable(KHO_ITEMS_CACHE.find(x=>x.id===itemId))?'đếm':'cân'} mã này <b>trước khi lấy</b>.</div></div>
    <div class="wal-section"><div class="wal-input-label">Lý do mở tiếp</div>
      <input id="openOverrideReason" value="Mẻ chế biến cần chuyển sang mã tiếp theo" style="width:100%;padding:11px;border:1px solid #0c3f79;border-radius:10px"></div>
    <div class="wal-section">${renderPinInput('openCtStaff')}</div>
    <button onclick="submitOpenContainer('${c.id}',true)" style="width:100%;padding:15px;background:#0c3f79;color:#fff;border:0;border-radius:12px">Xác nhận mở mã mới</button>
    <button onclick="prepReconOpeningContext=null;closeStockScanSheet()" style="width:100%;padding:12px;border:0;background:none;color:#0c3f79">Quay lại</button>`);
}
// ── js/posgieo/pos_prep.v2.js
async function openPrepReconForm(batchId,itemId) {
  try{
    let doc=await fstore.collection('prep_batches_gieogieo').doc(batchId).get();
    if(!doc.exists)throw new Error('Không thấy mẻ');
    let b={id:batchId,...doc.data()},row=b.reconcileInputs&&b.reconcileInputs[itemId];
    if(!row||row.status==='done'){openPrepBatchScreen();return;}
    const live=row.units[0]?.id==='__aggregate'?[]:await UnitEngine.prep.reconReadUnits(itemId);
    // Mã mở ở tab Kho được đưa vào mẻ ngay khi mở. Nếu lần ghi đó rớt mạng,
    // gắn lại từ RT trước khi vẽ form; không để nhân viên cân nhầm tồn chung.
    for(const unit of live.filter(u=>!row.units.some(x=>x.id===u.id)))
      await UnitEngine.prep.reconAttachOpenUnit(batchId,itemId,unit.id);
    if(live.some(u=>!row.units.some(x=>x.id===u.id))){
      doc=await fstore.collection('prep_batches_gieogieo').doc(batchId).get();
      b={id:batchId,...doc.data()};row=b.reconcileInputs[itemId];
    }
    if(!prepReconForm||prepReconForm.batchId!==batchId||prepReconForm.itemId!==itemId)
      prepReconForm={batchId,itemId,values:{},note:row.note||'',varianceKind:row.varianceKind||''};
    if(row.status==='processing'&&row.submitted?.length){
      prepReconForm.note=row.note||'';
      prepReconForm.varianceKind=row.varianceKind||'';
      for(const u of row.submitted)prepReconForm.values[u.id]={qty:u.after,
        lines:u.weighings||[],manual:!!u.manual,verifiedUnitId:u.verifiedUnitId||u.id,
        finished:!!u.finished,
        ...(Number.isFinite(u.heldAtMeasure)?{book:u.bookBaseline??u.baseline,held:u.heldAtMeasure}:{})};
    }
    const it=KHO_ITEMS_CACHE.find(x=>x.id===itemId)||{};
    const countable=prepReconIsCountable(it);
    const finishedUnits=new Map();
    await Promise.all(row.units.filter(u=>u.id!=='__aggregate'&&!live.some(x=>x.id===u.id))
      .map(async u=>{
        const unitDoc=await fstore.collection(STOCK_CONTAINERS_COLL).doc(u.id).get();
        const data=unitDoc.data();
        if(unitDoc.exists&&data.status==='finished'&&data.prepReconPendingBatchId===batchId)
          finishedUnits.set(u.id,data);
      }));
    prepReconForm.finishedUnits=finishedUnits;
    // Số dự kiến còn lại của từng mã sau mẻ (trừ định mức lần lượt theo thứ tự
    // mã) — làm mốc suy phần lẻ khi nhân viên đếm "cái đang dùng dở".
    prepReconForm.countRefs={};
    {let left=Number(row.expected)||0;
      for(const u of row.units){const cur=live.find(x=>x.id===u.id),base=Number(cur?cur.unitBase:u.baseline)||0,take=Math.min(Math.max(0,left),Math.max(0,base));
        prepReconForm.countRefs[u.id]=round2(base-take);left-=take;}}
    const staleUnits=row.units.filter(u=>{
      if(u.id==='__aggregate')return false;
      const current=live.find(x=>x.id===u.id);
      if(!current)return !finishedUnits.has(u.id);
      const opId='prep_after_'+batchId+'_'+itemId+'_'+u.id;
      const submitted=(row.submitted||[]).find(x=>x.id===u.id);
      if(submitted && current.lastPrepReconOp===opId && Math.abs(current.unitBase-submitted.after)<=0.015)return false;
      // Tồn đổi vì BÁN trong lúc khoá (đã ghi bộ đếm saleHeld) không phải mốc lệch: mốc lúc cân/đầu mẻ trừ đúng phần đã bán.
      const v=prepReconForm.values[u.id],hasBook=v&&Number.isFinite(v.book);
      const book=hasBook?v.book:(u.bookBaseline??u.baseline),heldRef=hasBook?(v.held||0):(u.heldAtBook||0);
      return Math.abs(current.unitBase-(book-Math.max(0,(current.held||0)-heldRef)))>0.015;
    });
    // Mốc sổ dùng để tính lượng mẻ đã dùng: mốc chụp lúc cân (đã trừ phần bán trước lúc cân); mã đã báo hết thì
    // mốc lúc báo hết; còn lại mốc đầu mẻ.
    const bookOf=u=>{const v=prepReconForm.values[u.id];
      if(v&&Number.isFinite(v.book))return v.book;
      const f=finishedUnits.get(u.id);if(f&&Number.isFinite(Number(f.prepReconFinishBookBase)))return Number(f.prepReconFinishBookBase);
      return u.baseline;};
    const windowSales=await UnitEngine.prep.reconWindowSales(batchId,itemId).catch(()=>[]);
    const processingUncommitted=row.status==='processing' && row.units[0]?.id!=='__aggregate'
      && !row.units.some(u=>live.some(current=>current.id===u.id
        && current.lastPrepReconOp==='prep_after_'+batchId+'_'+itemId+'_'+u.id));
    for(const u of row.units)if(finishedUnits.has(u.id))
      prepReconForm.values[u.id]={qty:0,lines:[],verifiedUnitId:u.id,finished:true};
    const complete=row.units.every(u=>Number.isFinite(prepReconForm.values[u.id]?.qty));
    const observed=complete?round2(row.units.reduce((sum,u)=>sum+bookOf(u)-prepReconForm.values[u.id].qty,0)):0;
    const diff=round2(observed-row.expected);
    const compared=complete?prepReconClassifyUsage(row.units.map(u=>({
      id:u.id,code:u.code,baseline:bookOf(u),after:prepReconForm.values[u.id].qty,
      startCheckpoint:u.startCheckpoint,preVerified:u.preVerified
    })),row.expected,prepReconForm.varianceKind):null;
    const residue=compared?prepReconResidueAuto(row.units,finishedUnits,compared,row.expected):null;
    const changedLots=residue?[]:(compared?.lotBreakdown.filter(u=>Math.abs(u.delta)>0.015)||[]);
    const multiCode=row.units.filter(u=>u.id!=='__aggregate').length>1;
    const palette='#0c3f79';
    const box=document.getElementById('prepBatchBody');
    prepSetBack(openPrepBatchScreen);
    // [v18 — phương án A] NL đang kẹt → khối "Tự chốt theo số cân hiện có" ở đầu màn.
    prepForcePrepare(await prepReconStuckReason(batchId,itemId,row),{batchId,itemId,it,b,row,live,finishedUnits,countable});
    box.innerHTML=prepForcePanelHTML()+prepReconFormHTML({it,b,row,batchId,itemId,finishedUnits,values:prepReconForm.values,countable,multiCode,
      complete,changedLots,observed,diff,compared,residue,staleUnits,processingUncommitted,windowSales,
      varianceKind:prepReconForm.varianceKind,note:prepReconForm.note});
    if(row.status==='processing'&&!processingUncommitted)toast('↩️ Đang tiếp tục lượt chốt số cân trước đó');
  }catch(err){toast('❌ '+(err.message||err));}
}
// ── js/posgieo/pos_prep.v2.js
async function prepReconRefreshStale(batchId,itemId) {
  if(_posSubmitBusy)return;
  _posSubmitBusy=true;
  try{
    // [E4.6] Nạp lại mốc / huỷ lượt chốt dở — unit_engine.v1.js (prep.reconRebase).
    const rebased=await UnitEngine.prep.reconRebase(batchId,itemId);
    if(rebased&&prepReconForm&&prepReconForm.batchId===batchId&&prepReconForm.itemId===itemId)
      prepReconForm.values={};
    toast(rebased?'✅ Đã hủy lượt chốt dở / nạp mốc tồn — cân lại rồi chốt':'Mốc đã khớp — kiểm tra số còn lại rồi chốt');
    await openPrepReconForm(batchId,itemId);
  }catch(err){prepFlowToastError(err);}
  finally{_posSubmitBusy=false;}
}
// ── js/posgieo/pos_prep.v2.js
async function prepReconRetryUncommitted(batchId,itemId) {
  if(_posSubmitBusy)return;
  try{
    const batch=await fstore.collection('prep_batches_gieogieo').doc(batchId).get();
    const row=batch.data()&&batch.data().reconcileInputs&&batch.data().reconcileInputs[itemId];
    if(!row||row.status!=='processing'||!row.submitted?.length)
      throw prepFlowError('Lượt chốt đã thay đổi — mở lại mẻ đang nấu','reload');
    const live=await UnitEngine.prep.reconReadUnits(itemId);
    for(const u of row.submitted.filter(x=>x.finished)){
      const d=await fstore.collection(STOCK_CONTAINERS_COLL).doc(u.id).get();
      if(!d.exists||d.data().status!=='finished'||d.data().prepReconPendingBatchId!==batchId)
        throw prepFlowError('Mã đã báo hết đổi trạng thái — báo Quản lý kiểm tra','manager');
    }
    if(row.submitted.filter(u=>!u.finished).some(u=>{
      const current=live.find(x=>x.id===u.id);
      const op='prep_after_'+batchId+'_'+itemId+'_'+u.id;
      const sold=Math.max(0,(current?.held||0)-(Number.isFinite(u.heldAtMeasure)?u.heldAtMeasure:((row.units.find(x=>x.id===u.id)||{}).heldAtBook||0)));
      return !current||(current.lastPrepReconOp===op
        ? Math.abs(current.unitBase-(u.after-sold))>0.015
        : Math.abs(current.unitBase-((u.bookBaseline??u.baseline)-sold))>0.015);
    }))throw prepFlowError('Mốc mã đã đổi so với số cân đã lưu — mở lại mẻ để kiểm tra','reload');
    if(!prepReconForm||prepReconForm.batchId!==batchId||prepReconForm.itemId!==itemId)
      prepReconForm={batchId,itemId,values:{},note:row.note||'',varianceKind:row.varianceKind||''};
    await prepReconPostSave();
  }catch(err){prepFlowToastError(err);}
}
// ── js/posgieo/pos_prep.v2.js
async function prepReconVerifyCode(unitId) {
  const st=prepReconForm;if(!st)return;
  try {
    const doc=await fstore.collection('prep_batches_gieogieo').doc(st.batchId).get();
    const row=doc.data()?.reconcileInputs?.[st.itemId];
    if(!row||row.status!=='pending')throw prepFlowError('Mẻ đã đổi trạng thái — mở lại màn đối chiếu','reload');
    const unit=row.units.find(u=>u.id===unitId);
    if(!unit)throw new Error('Mã này không còn trong mẻ');
    if(!await prepReconScanExact(st.itemId,unitId,unit.code))return;
    if(prepReconForm!==st)return;
    st.values[unitId]={...(st.values[unitId]||{}),verifiedUnitId:unitId};
    await openPrepReconForm(st.batchId,st.itemId);
  } catch(err){prepFlowToastError(err);}
}
// ── js/posgieo/pos_prep.v2.js
async function prepReconFinishUnit(unitId) {
  const st=prepReconForm;if(!st||_posSubmitBusy)return;
  try {
    const batchRef=fstore.collection('prep_batches_gieogieo').doc(st.batchId);
    const doc=await batchRef.get(),row=doc.data()?.reconcileInputs?.[st.itemId];
    if(!row||row.status!=='pending')throw prepFlowError('Mẻ đã đổi trạng thái — mở lại màn đối chiếu','reload');
    const unit=row.units.find(u=>u.id===unitId);
    if(!unit||unit.id==='__aggregate')throw new Error('Mã này không còn trong mẻ');
    if(st.finishedUnits?.has(unitId))throw new Error('Mã đã báo hết rồi');
    const staffEmp=await resolveStaffPinAndCheckin('prepReconStaff');
    if(!staffEmp)return;
    toast('📷 Quét tem '+unit.code+' để báo hết');
    if(!await prepReconScanExact(st.itemId,unitId,unit.code))return;
    if(prepReconForm!==st)return;
    const ref=fstore.collection(STOCK_CONTAINERS_COLL).doc(unitId);
    const cDoc=await ref.get();
    if(!cDoc.exists||cDoc.data().status!=='open')throw new Error('Mã '+unit.code+' không còn đang mở');
    _posSubmitBusy=true;
    try{ await UnitEngine.lifecycle.finish(unitId,{id:unitId,...cDoc.data()},staffEmp,'prep_reconcile',true,ref,st.batchId,true); }
    finally{ _posSubmitBusy=false; }
    st.values[unitId]={qty:0,lines:[],finished:true,verifiedUnitId:unitId};
    toast('✅ Đã báo hết '+unit.code);
    await openPrepReconForm(st.batchId,st.itemId);
  } catch(err){prepFlowToastError(err);}
}
// ── js/posgieo/pos_prep.v2.js
async function prepReconSnapBook(itemId,unitId,target) {
  try{ const b=await UnitEngine.prep.reconBookOf(itemId,unitId); if(b){target.book=b.book;target.held=b.held;} }
  catch(err){console.warn('[NL-RECON] chưa chụp được mốc sổ lúc cân — dùng mốc đầu mẻ',unitId,err);}
}
// ── js/posgieo/pos_prep.v2.js
async function prepReconCount(unitId) {
  const st=prepReconForm;if(!st)return;
  const c=prepCountReadInputs('prepReconCnt_'+unitId);
  const qty=c?prepCountPartsToQty(c.whole,c.partial,st.countRefs&&st.countRefs[unitId]):NaN;
  st.values[unitId]={...(st.values[unitId]||{}),qty,manual:true,lines:[],
    whole:c?c.whole:undefined,partial:c?c.partial:undefined};
  if(Number.isFinite(qty))await prepReconSnapBook(st.itemId,unitId,st.values[unitId]);
  openPrepReconForm(st.batchId,st.itemId);
}
// ── js/posgieo/pos_prep.v2.js
async function prepReconWeigh(unitId) {
  const st=prepReconForm;if(!st)return;
  try {
    const doc=await fstore.collection('prep_batches_gieogieo').doc(st.batchId).get();
    const row=doc.data()?.reconcileInputs?.[st.itemId];
    if(!row||row.status!=='pending')throw prepFlowError('Mẻ đã đổi trạng thái — mở lại màn đối chiếu','reload');
    const unit=row.units.find(u=>u.id===unitId);
    if(!unit)throw new Error('Mã này không còn trong mẻ');
    if(st.finishedUnits?.has(unitId))throw new Error('Mã đã báo hết, không cân lại mã này');
    const multiCode=row.units.filter(u=>u.id!=='__aggregate').length>1;
    if(multiCode && !await prepReconScanExact(st.itemId,unitId,unit.code))return;
    if(prepReconForm!==st)return;
    const it=KHO_ITEMS_CACHE.find(x=>x.id===st.itemId);if(!it)return;
    openWeighPad({itemId:st.itemId,unit:it.unit,title:'Cân còn lại · '+it.name+' · '+unit.code,
      reconcileMode:true,allowZero:true,onDone:async(qty,lines)=>{
        if(prepReconForm!==st)return;
        st.values[unitId]={qty,lines,verifiedUnitId:multiCode?unitId:''};
        await prepReconSnapBook(st.itemId,unitId,st.values[unitId]);
        openPrepReconForm(st.batchId,st.itemId);
      }});
  } catch(err){prepFlowToastError(err);}
}
// ── js/posgieo/pos_prep.v2.js
var PREP_EXTRA_REVIEW_RATIO = 0.05;
// ── js/posgieo/pos_prep.v2.js
function prepReconExtraNeedsReview(kind, observed, expected) {
  if (kind !== 'extra_usage') return false;
  const exp = Number(expected) || 0, extra = (Number(observed) || 0) - exp;
  if (extra <= 0.015) return false;
  return exp <= 0 || extra > exp * PREP_EXTRA_REVIEW_RATIO;
}
// ── js/posgieo/pos_prep.v2.js
function prepReconClassifyUsage(submitted, expected, kind='') {
  let plannedLeft=Number(expected)||0,recipeLeft=Number(expected)||0;
  const lotBreakdown=submitted.map(u=>{
    const observed=round2(Math.max(0,u.baseline-u.after));
    const planned=round2(Math.min(Math.max(0,u.baseline),Math.max(0,plannedLeft)));
    plannedLeft=round2(plannedLeft-planned);
    const recipeQty=round2(Math.min(observed,Math.max(0,recipeLeft)));
    recipeLeft=round2(recipeLeft-recipeQty);
    return {containerId:u.id,code:u.code,baseline:u.baseline,after:u.after,
      observed,planned,delta:round2(observed-planned),recipeQty,extraQty:round2(observed-recipeQty),
      fromCheckpoint:u.startCheckpoint||null,preVerified:!!u.preVerified};
  });
  const observed=round2(lotBreakdown.reduce((n,u)=>n+u.observed,0));
  // [Cân ra NHIỀU HƠN sổ] Mã có số cân lớn hơn mốc sổ = sổ lần trước ghi thiếu (VD lần trước cân sai). Lượng mẻ
  // dùng không đo được → tính theo định mức; phần dư xử lý riêng (ghi điều chỉnh tăng + truy người cân mốc trước).
  const surplusLots=submitted.filter(u=>!u.finished&&u.after>u.baseline+0.015)
    .map(u=>({containerId:u.id,code:u.code,qty:round2(u.after-u.baseline)}));
  if(surplusLots.length){
    return {observed,variance:0,actual:round2(Number(expected)||0),
      allocations:lotBreakdown.filter(u=>u.planned>0.005).map(u=>({containerId:u.containerId,code:u.code,qty:u.planned})),
      varianceAllocations:[],lotBreakdown,shortfall:0,surplusLots};
  }
  const variance=kind==='extra_usage'?0:Math.max(0,round2(observed-expected));
  const actual=round2(observed-variance);
  const allocations=lotBreakdown.filter(u=>u.containerId!=='__aggregate')
    .map(u=>({containerId:u.containerId,code:u.code,
      qty:kind==='extra_usage'?u.observed:u.recipeQty})).filter(u=>u.qty>0.005);
  let varianceLeft=variance;
  const varianceAllocations=[];
  for(const u of lotBreakdown.filter(x=>x.delta>0.005).reverse()){
    const qty=round2(Math.min(u.delta,varianceLeft));
    if(qty>0.005)varianceAllocations.push({containerId:u.containerId,code:u.code,qty,
      fromCheckpoint:u.fromCheckpoint});
    varianceLeft=round2(varianceLeft-qty);
  }
  return {observed,variance,actual,allocations,varianceAllocations,lotBreakdown,
    shortfall:Math.max(0,round2(expected-observed))};
}
// ── js/posgieo/pos_prep.v2.js
async function prepReconPostSave() {
  if(_posSubmitBusy)return;
  const st=prepReconForm;if(!st)return;
  _posSubmitBusy=true;
  // Khoá nút ngay khi bấm + hiện đang xử lý — lượt chốt ghi nhiều bước (RT, sổ kho), bấm
  // lần 2 lúc đang chờ mạng là dễ gây nhầm. Màn được vẽ lại sau khi xong/lỗi.
  const restoreBtn=setBtnBusy('prepReconSaveBtn','⏳ Đang chốt đối chiếu…');
  try{
    const ref=fstore.collection('prep_batches_gieogieo').doc(st.batchId);
    let doc=await ref.get(),b=doc.data(),row=b&&b.reconcileInputs&&b.reconcileInputs[st.itemId];
    if(!row||b.status!=='cooking')throw new Error('Mẻ không còn ở trạng thái đang nấu');
    if(row.status==='done'){await UnitEngine.prep.reconRelease(st.batchId,[st.itemId]);openPrepBatchScreen();return;}
    let submitted=row.submitted;
    if(row.status==='pending') {
      const live=row.units[0]&&row.units[0].id==='__aggregate'?[]:await UnitEngine.prep.reconReadUnits(st.itemId);
      if(live.some(u=>!row.units.some(x=>x.id===u.id)))throw new Error('Có mã mới chưa ghi mốc trước khi lấy');
      const finished=new Map();
      for(const u of row.units.filter(u=>u.id!=='__aggregate'&&!live.some(x=>x.id===u.id))){
        const snapshot=await fstore.collection(STOCK_CONTAINERS_COLL).doc(u.id).get();
        const data=snapshot.data();
        if(snapshot.exists&&data.status==='finished'&&data.prepReconPendingBatchId===st.batchId)
          finished.set(u.id,data);
      }
      if(row.units.some(u=>u.id!=='__aggregate'&&!live.some(x=>x.id===u.id)&&!finished.has(u.id)))
        throw prepFlowError('Một mã đã mất khỏi danh sách đang mở — kiểm tra tem trước khi chốt','manager');
      for(const u of row.units)if(finished.has(u.id))
        st.values[u.id]={qty:0,lines:[],finished:true,verifiedUnitId:u.id};
      if(row.units.some(u=>!st.values[u.id]||!Number.isFinite(st.values[u.id].qty)||st.values[u.id].qty<0))
        throw new Error('Cân phần còn lại của tất cả mã');
      if(row.units.filter(u=>u.id!=='__aggregate').length>1
          && row.units.some(u=>!finished.has(u.id)&&st.values[u.id].verifiedUnitId!==u.id))
        throw new Error('Có nhiều mã cùng mở — quét đúng tem từng mã trước khi cân/đếm');
      if(prepReconIsCountable(KHO_ITEMS_CACHE.find(x=>x.id===st.itemId))
          && row.units.some(u=>{const v=st.values[u.id];
            return v.whole!==undefined&&!(Number.isInteger(v.whole)&&Number.isInteger(v.partial));}))
        throw new Error('Số cái còn nguyên và đang dùng dở phải là số nguyên');
      const countable=prepReconIsCountable(KHO_ITEMS_CACHE.find(x=>x.id===st.itemId));
      if(!countable && row.units.some(u=>!finished.has(u.id)
          && (st.values[u.id].manual||!st.values[u.id].lines?.length)))
        throw new Error('Phải cân trừ bì từng mã; không được nhập số còn lại bằng tay');
      if(Object.keys(row.transitionCounts||{}).some(id=>!st.values[id]||Math.abs(st.values[id].qty)>0.005))
        throw new Error('Mã đã ghi hết khi chuyển sang mã mới phải giữ số còn 0');
      // [Bán trong lúc NL khoá cân] Mốc để tính lượng mẻ đã dùng = mốc sổ chụp NGAY LÚC cân/đếm mã đó (đã trừ phần
      // bán trước lúc cân); mã báo hết = mốc lúc báo hết; không chụp được thì dùng mốc đầu mẻ như cũ.
      submitted=row.units.map(u=>{
        const v=st.values[u.id]||{},fin=finished.get(u.id),hasBook=Number.isFinite(v.book);
        const book=hasBook?v.book:(fin&&Number.isFinite(Number(fin.prepReconFinishBookBase))?Number(fin.prepReconFinishBookBase):(u.bookBaseline??u.baseline));
        return {id:u.id,code:u.code,baseline:book,preVerified:!!u.preVerified,
          after:round2(v.qty),weighings:v.lines||[],manual:!!v.manual,
          verifiedUnitId:v.verifiedUnitId||'',finished:finished.has(u.id),
          bookBaseline:book,...(hasBook?{heldAtMeasure:v.held||0}:{}),startCheckpoint:u.startCheckpoint||null};
      });
      const changed=submitted.find(u=>{
        if(u.id==='__aggregate'||u.finished)return false;
        const cur=live.find(x=>x.id===u.id);if(!cur)return true;
        const heldRef=Number.isFinite(u.heldAtMeasure)?u.heldAtMeasure:((row.units.find(x=>x.id===u.id)||{}).heldAtBook||0);
        const sold=Math.max(0,(cur.held||0)-heldRef);
        if(!Number.isFinite(u.heldAtMeasure)&&sold>0.015)return true;   // có hàng bán mà không chụp được mốc lúc cân → cân lại
        return Math.abs(cur.unitBase-(u.bookBaseline-sold))>0.015;
      });
      if(changed){
        const current=live.find(x=>x.id===changed.id);
        const err=new Error(`Mã ${changed.code}: ${current?'tồn vừa thay đổi':'không còn mở'}. Nạp mốc mới và cân lại trước khi chốt.`);
        err.code='PREP_RECON_STALE';throw err;
      }
      // Số cân lớn hơn sổ KHÔNG còn bị chặn: chốt theo nhánh "sổ ghi thấp hơn thực tế" (xem prepReconClassifyUsage) —
      // tồn = số cân, mẻ dùng theo định mức, phần dư truy người cân mốc trước, báo Quản lý. Bắt buộc ghi lý do.
      const surplusMode=submitted.some(u=>!u.finished&&u.after>u.baseline+0.015);
      if(surplusMode)st.varianceKind='book_understated';
      let comparison=prepReconClassifyUsage(submitted,row.expected,st.varianceKind);
      const residue=prepReconResidueAuto(row.units,finished,comparison,row.expected);
      if(residue){st.varianceKind=residue.kind;st.note=residue.note;
        comparison=prepReconClassifyUsage(submitted,row.expected,st.varianceKind);}
      if(comparison.lotBreakdown.some(u=>Math.abs(u.delta)>0.015)&&!(st.note||'').trim())
        throw new Error('Một hoặc nhiều mã lệch định mức — ghi lý do trước khi chốt');
      const diff=round2(comparison.observed-row.expected);
      const kinds=surplusMode?['book_understated']:diff>0.015?['prior_variance','extra_usage','waste','uncertain']
        :diff< -0.015?['under_usage','uncertain']:['lot_shift','uncertain'];
      if(comparison.lotBreakdown.some(u=>Math.abs(u.delta)>0.015)&&!kinds.includes(st.varianceKind))
        throw new Error('Một hoặc nhiều mã lệch định mức — chọn nguyên nhân và nhận trách nhiệm');
      if(st.varianceKind==='prior_variance'
          && !comparison.lotBreakdown.some(u=>u.delta>0.015&&!u.preVerified))
        throw new Error('Không có mã thiếu tồn thuộc khoảng chưa cân trước — chọn nguyên nhân khác');
      const staffEmp=await resolveStaffPinAndCheckin('prepReconStaff');
      if(!staffEmp)return;
      // [CHẶN NHẬP SAI — v2] Số còn lại lệch LỚN so với định mức / sổ → hỏi lại một lần, nói rõ hậu quả.
      if(!(await prepReconConfirmBigDiff(st,row,submitted,comparison,surplusMode,staffEmp,countable)))return;
      const checkpointAt=vnDate().toISOString();
      submitted=submitted.map(u=>({...u,toCheckpoint:{stage:'after',at:checkpointAt,
        batchId:st.batchId,employeeId:staffEmp.id,employeeName:staffEmp.fullName}}));
      // [E4.6] Đánh dấu "đang chốt" + lưu số đã cân — unit_engine.v1.js (prep.reconMarkProcessing).
      await UnitEngine.prep.reconMarkProcessing(st.batchId,st.itemId,{submitted,note:(st.note||'').trim(),
        varianceKind:st.varianceKind||'',weighedBy:staffEmp.fullName,weighedById:staffEmp.id});
      doc=await ref.get();b=doc.data();row=b.reconcileInputs[st.itemId];submitted=row.submitted;
    }
    // [E4.6] Chốt đối chiếu (ghi số từng mã, sổ hao hụt/tiêu hao, vết mẻ, đóng tem đã báo hết,
    // nhả khoá) — unit_engine.v1.js (prep.reconCommit). Idempotent theo opId/txId cố định.
    const {actual}=await UnitEngine.prep.reconCommit(st.batchId,st.itemId,{b,row,submitted});
    prepReconForm=null;toast('✅ Đã đối chiếu '+actual+' '+row.unit+' và mở khóa NL');
    refreshFifoAlert().catch(()=>{});
    openPrepBatchScreen();
  }catch(err){
    if(err.kind){prepFlowToastError(err);}
    else{
      toast('❌ '+(err.message||err));
      if(['PREP_RECON_STALE','PREP_RECON_RETRY'].includes(err.code)) await openPrepReconForm(st.batchId,st.itemId);
    }
  }
  finally{_posSubmitBusy=false;restoreBtn();}
}
// ── js/posgieo/pos_prep.v2.js
var _prepForce = null;
// ── js/posgieo/pos_prep.v2.js
async function prepReconStuckReason(batchId, itemId, row) {
  if (!row || row.status === 'done' || (row.units || [])[0]?.id === '__aggregate') return '';
  const key = batchId + '|' + itemId;
  if (_prepReconStuck[key]) return _prepReconStuck[key];
  try {
    const d = await fstore.collection('alerts_gieogieo').doc(prepBlockedAlertId(batchId, itemId)).get();
    if (d.exists && d.data().status === 'new') return (_prepReconStuck[key] = String(d.data().message || 'Đối chiếu NL bị kẹt'));
  } catch (err) { console.warn('[Tự chốt] không đọc được cảnh báo kẹt', err); }
  return '';
}
// ── js/posgieo/pos_prep.v2.js
function prepForcePrepare(msg, c) {
  if (!msg) { _prepForce = null; return; }
  const key = c.batchId + '|' + c.itemId;
  const cu = _prepForce && _prepForce.key === key ? _prepForce : null;
  const live = c.live || [];
  _prepForce = {
    key, batchId: c.batchId, itemId: c.itemId, itemName: (c.it && c.it.name) || '', unit: (c.it && c.it.unit) || c.row.unit || '',
    batchName: c.b.prepName || '', countable: !!c.countable, multi: live.length > 1, msg,
    units: live.map(u => { const o = cu && cu.units.find(x => x.id === u.id); return o || { id: u.id, code: u.code, book: u.unitBase, qty: null, held: null, lines: [], manual: false, verified: false }; }),
    vanished: (c.row.units || []).filter(u => u.id !== '__aggregate' && !live.some(x => x.id === u.id) && !c.finishedUnits.has(u.id)).map(u => ({ id: u.id, code: u.code })),
    finished: (c.row.units || []).filter(u => c.finishedUnits.has(u.id)).map(u => ({ id: u.id, code: u.code }))
  };
}
// ── js/posgieo/pos_prep.v2.js
function prepForceUnitsHTML() {
  const f = _prepForce; if (!f) return '';
  const unit = escHtmlPos(f.unit);
  const rows = f.units.map((u, j) => {
    let right;
    if (Number.isFinite(u.qty)) right = `<b style="color:#b91c1c">${fmtPrepQty(u.qty)} ${unit}</b><button onclick="prepForceRedo(${j})" style="margin-left:8px;padding:7px 11px;border-radius:10px;border:1px solid #b91c1c;background:#fff;color:#b91c1c;font-size:13px;font-weight:700">${f.countable ? 'Đếm lại' : 'Cân lại'}</button>`;
    else if (f.countable) right = `<input id="prepForceCount_${j}" type="number" inputmode="decimal" min="0" step="0.01" placeholder="Còn lại" style="width:90px;padding:9px;border:1.5px solid #b91c1c;border-radius:10px">
        <button onclick="prepForceMeasure(${j})" style="margin-left:6px;padding:9px 12px;border-radius:10px;border:0;background:#b91c1c;color:#fff;font-weight:800">Lưu</button>`;
    else right = `<button onclick="prepForceMeasure(${j})" style="padding:10px 16px;border-radius:10px;border:0;background:#b91c1c;color:#fff;font-weight:800">⚖️ Cân</button>`;
    return `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 0;border-top:1px dashed #fca5a5">
      <span style="font-size:14px"><b>mã ${escHtmlPos(u.code)}</b><br><span style="font-size:13px;color:#7f1d1d">${f.multi && !u.verified && !Number.isFinite(u.qty) ? 'quét đúng tem trước' : ''}</span></span>
      <span style="text-align:right;white-space:nowrap">${right}</span></div>`;
  }).join('');
  const other = f.finished.map(u => `<div style="font-size:13px;color:#7f1d1d;padding:4px 0">mã ${escHtmlPos(u.code)} — đã báo hết trong mẻ (tính vào mẻ)</div>`).join('')
    + f.vanished.map(u => `<div style="font-size:13px;color:#7f1d1d;padding:4px 0">mã ${escHtmlPos(u.code)} — không còn mở, không cân được (ghi Sổ lệch)</div>`).join('');
  return rows + other;
}
// ── js/posgieo/pos_prep.v2.js
function prepForcePanelHTML() {
  const f = _prepForce; if (!f) return '';
  const xong = f.units.every(u => Number.isFinite(u.qty));
  return `<div id="prepForcePanel" class="kc-card" style="margin:0 0 12px;border:2px solid #fca5a5;background:#fef2f2">
    <div style="font-size:16px;font-weight:900;color:#b91c1c">⚠️ Không chốt bình thường được</div>
    <div style="font-size:13px;color:#7f1d1d;margin-top:6px;line-height:1.5">Lý do: ${escHtmlPos(f.msg)}</div>
    <div style="font-size:13px;color:#7f1d1d;margin-top:6px;line-height:1.5">Tự chốt: ${f.countable ? 'đếm' : 'cân'} lại <b>các mã đang mở</b> của ${escHtmlPos(f.itemName)} rồi bấm nút dưới. Tồn mã đặt theo số ${f.countable ? 'đếm' : 'cân'}; phần không khớp ghi Sổ lệch (chưa quy cho ai) và báo Quản lý. NL được mở khoá, mẻ Hoàn thành / Huỷ như thường.</div>
    <div id="prepForceUnits" style="margin-top:8px">${prepForceUnitsHTML()}</div>
    <div style="margin-top:10px">${renderPinInput('prepForceStaff')}</div>
    <button id="prepForceBtn" onclick="prepForceSubmit()" ${xong ? '' : 'disabled'} style="width:100%;min-height:56px;margin-top:10px;background:${xong ? '#b91c1c' : '#e5e7eb'};color:${xong ? '#fff' : '#9ca3af'};border:0;border-radius:99px;font:800 16px 'Google Sans',sans-serif">Chốt theo số ${f.countable ? 'đếm' : 'cân'} hiện có</button>
  </div>`;
}
// ── js/posgieo/pos_prep.v2.js
function prepForceRerender() {
  const f = _prepForce, box = document.getElementById('prepForceUnits'), btn = document.getElementById('prepForceBtn');
  if (box) box.innerHTML = prepForceUnitsHTML();
  if (btn && f) {
    const xong = f.units.every(u => Number.isFinite(u.qty));
    btn.disabled = !xong; btn.style.background = xong ? '#b91c1c' : '#e5e7eb'; btn.style.color = xong ? '#fff' : '#9ca3af';
  }
}
// ── js/posgieo/pos_prep.v2.js
function prepForceRedo(j) {
  const u = _prepForce && _prepForce.units[j]; if (!u) return;
  Object.assign(u, { qty: null, held: null, lines: [], manual: false });
  prepForceRerender();
}
// ── js/posgieo/pos_prep.v2.js
async function prepForceMeasure(j) {
  const f = _prepForce, u = f && f.units[j]; if (!u) return;
  if (f.multi && !u.verified) {   // nhiều mã cùng mở: quét đúng tem trước khi cân/đếm — không lấy số của mã khác
    try { if (!await prepReconScanExact(f.itemId, u.id, u.code)) return; u.verified = true; }
    catch (err) { toast('❌ Không kiểm tra được tem: ' + (err.message || err)); return; }
  }
  if (f.countable) {
    const el = document.getElementById('prepForceCount_' + j), v = el ? el.value : '';
    if (v === '' || !(Number(v) >= 0)) { toast('⚠️ Nhập số còn lại của mã ' + u.code); return; }
    return prepForceSet(j, Number(v), [], true);
  }
  openWeighPad({ itemId: f.itemId, unit: f.unit, title: 'Cân lại · ' + f.itemName + ' · ' + u.code, reconcileMode: true, allowZero: true,
    onDone: (qty, lines) => prepForceSet(j, qty, lines, false) });
}
// ── js/posgieo/pos_prep.v2.js
async function prepForceSet(j, qty, lines, manual) {
  const f = _prepForce, u = f && f.units[j]; if (!u) return;
  let bk = null;
  try { bk = await UnitEngine.prep.reconBookOf(f.itemId, u.id); }
  catch (err) { toast('❌ Không đọc được tồn hiện tại của mã — kiểm tra mạng rồi cân lại'); return; }
  if (!bk) { toast('⚠️ Mã ' + u.code + ' không còn đang mở — đã tải lại màn'); openPrepReconForm(f.batchId, f.itemId); return; }
  Object.assign(u, { qty: round2(Number(qty) || 0), lines: lines || [], manual: !!manual, held: bk.held, book: bk.book });
  prepForceRerender();
}
// ── js/posgieo/pos_prep.v2.js
async function prepForceSubmit() {
  const f = _prepForce; if (!f) return;
  if (_posSubmitBusy) { toast('⏳ Đang xử lý, vui lòng đợi giây lát...'); return; }
  const chua = f.units.find(u => !Number.isFinite(u.qty));
  if (chua) { toast('⚠️ ' + (f.countable ? 'Đếm' : 'Cân') + ' mã ' + chua.code + ' trước'); return; }
  const staffEmp = await resolveStaffPinAndCheckin('prepForceStaff');
  if (!staffEmp) return;
  const ds = f.units.map(u => '• mã ' + u.code + ': ' + (f.countable ? 'đếm ' : 'cân ') + fmtPrepQty(u.qty) + ' ' + f.unit).join('\n');
  if (!(await posConfirm(`Tự chốt ${f.itemName} của mẻ ${f.batchName} theo số ${f.countable ? 'đếm' : 'cân'} hiện có?\n\n${ds}${f.vanished.length ? '\n• ' + f.vanished.length + ' mã không còn mở → ghi Sổ lệch' : ''}\n\nPhần không khớp ghi Sổ lệch và báo Quản lý.`,
    { okText: 'Chốt', cancelText: 'Không' }))) return;
  _posSubmitBusy = true;
  const restoreBtn = setBtnBusy('prepForceBtn', '⏳ Đang chốt...');
  try {
    const kq = await UnitEngine.prep.reconForceSettle(f.batchId, f.itemId, { staffEmp, reason: f.msg,
      units: f.units.map(u => ({ unitId: u.id, qty: u.qty, lines: u.lines || [], heldAt: u.held, manual: !!u.manual })) });
    // Cảnh báo "kẹt" đã được xử lý bằng tự chốt — chỉ cập nhật nếu có (update không tạo doc mới).
    fstore.collection('alerts_gieogieo').doc(prepBlockedAlertId(f.batchId, f.itemId))
      .update({ status: 'resolved', resolvedBy: 'pos_force_settle', resolvedByName: staffEmp.fullName, resolvedAt: vnDate().toISOString() }).catch(() => {});
    delete _prepReconStuck[f.key];
    _prepForce = null; prepReconForm = null;
    toast(kq && kq.already ? 'ℹ️ Nguyên liệu này đã được chốt rồi' : `✅ Đã tự chốt ${f.itemName} — NL đã mở khoá, đã báo Quản lý`);
    refreshFifoAlert().catch(() => {});
    openPrepBatchScreen();
  } catch (err) {
    console.error('prepForceSubmit', err);
    toast('❌ ' + (err.message || err));
    if (err && err.code === 'PREP_FORCE_UNWEIGHED') openPrepReconForm(f.batchId, f.itemId);
  } finally { _posSubmitBusy = false; restoreBtn(); }
}
// ── js/posgieo/pos_prep.v2.js
async function startPrepBatchGate() {
  const p = PREP_ITEMS_CACHE_POS.find(x => x.id === prepBatchState.prepId);
  if (!p) { toast('⚠️ Chưa chọn thành phẩm'); return; }
  if (!(prepBatchState.ratio > 0)) { toast('⚠️ Tỷ lệ mẻ phải lớn hơn 0'); return; }
  try { if(!(await prepReconBeforeGate(p,prepBatchState.ratio)))return; }
  catch(err){ toast('⚠️ '+(err.message||err)); return; }
  const requirements = computeAtomicRequirementsForPrep(p, prepBatchState.ratio);
  if (!requirements.length) { startPrepBatch(); return; }
  // Xác thực PIN NGAY Ở ĐÂY (một lần), vì màn quét tiếp theo không còn ô PIN —
  // quét xong bấm "Bắt đầu chế biến thật" sẽ dùng lại đúng người này.
  const staffEmp = await resolveStaffPinAndCheckin('prepBatchStaff');
  if (!staffEmp) return;
  prepStartScanState = {
    prepId: p.id, ratio: prepBatchState.ratio, staffEmp,
    requirements: requirements.map(r => ({ ...r, scannedIds: [] }))
  };
  savePrepStartScanState();
  renderPrepStartScanGate();
}
// ── js/posgieo/pos_prep.v2.js
async function prepStartGateScan(itemId, daTra) {
  const st = prepStartScanState;
  if (!st) return;
  const reqRow = st.requirements.find(r => r.itemId === itemId);
  if (!reqRow || reqRow.scannedIds.length >= reqRow.required) return;
  if (typeof posScan !== 'function') { toast('⚠️ Máy này chưa quét được'); return; }
  const r = await posScan();
  if (!r.ok) { if (r.error !== 'cancelled') toast('⚠️ ' + posScanErrorText(r.error)); return; }
  const c = daTra ? daTra.c : await UnitEngine.codes.find(r.code);
  if (chanMaTrung(c)) return;
  if (!c) { toast('❌ Không có mã ' + r.code + ' trong hệ thống'); return; }
  if (c.itemId !== itemId) {
    toast('⚠️ Mã này là "' + (c.itemName || '') + '", không phải "' + reqRow.name + '" — quét đúng mã của nguyên liệu đang cần');
    return;
  }
  if (c.status === 'voided') { toast('⛔ ' + c.code + ' đã bị huỷ (phiếu nhận ghi thừa) — bóc tem này bỏ đi, đừng dùng'); return; }
  if (c.status === 'lost') { toast('⚠️ ' + c.code + ' đang ở trạng thái "báo mất" — dùng nút "Quét mã hàng tìm lại được" ở Kiểm kê để phục hồi'); return; }
  if (c.status === 'finished') { toast('ℹ️ ' + c.code + ' đã báo hết trước đó'); return; }
  if (c.status !== 'sealed' && c.status !== 'open') { toast('⚠️ ' + c.code + ' đang chờ xử lý huỷ — không dùng được'); return; }
  if (reqRow.wholePack) {
    // [NẤU NGUYÊN GÓI] chỉ nhận gói CHƯA MỞ, đúng quy cách (công thức dùng trọn gói — không có gói dở).
    if (c.status !== 'sealed') { toast('⚠️ ' + c.code + ' đã mở — mẻ này dùng nguyên ' + reqRow.packName + ', quét ' + reqRow.packName + ' còn nguyên'); return; }
    if (Math.abs((Number(c.baseQty) || 0) - reqRow.wholePack) > 0.005) {
      toast('⚠️ Tem ' + c.code + ' là ' + fmtPrepQty(c.baseQty) + ' ' + (c.unit || '') + ', không phải 1 ' + reqRow.packName + ' (' + fmtPrepQty(reqRow.wholePack) + ' ' + reqRow.unit + ')'); return;
    }
  } else if (!isAtomicUnitContainer(c)) { toast('⚠️ ' + c.code + ' không phải nguyên liệu đếm theo "cái" — không dùng ở bước này'); return; }
  if (reqRow.scannedIds.includes(c.id) || st.requirements.some(rr => rr.scannedIds.includes(c.id))) {
    toast('⚠️ Mã ' + c.code + ' vừa được quét rồi, không tính thêm lần nữa'); return;
  }
  // [SỬA — xem ghi chú đầu file ở khai báo prepStartScanState] KHÔNG ghi 'finished'
  // lên Firestore ngay lúc quét nữa — chỉ nhớ tạm mã đã quét (và lưu localStorage) để
  // tem vẫn còn nguyên 'sealed' nếu lỡ thoát ra bán hàng ưu tiên rồi quay lại quét
  // tiếp. Hệ thống chỉ thật sự báo "đã mở & hết" khi quét đủ và tự động chuyển sang
  // chế biến ngay bên dưới (xem confirmPrepStartAfterScan).
  reqRow.scannedIds.push(c.id);
  // [MỚI — FIX "KIT bột sữa/Sữa gạo quét rồi mà Chi tiết lô không thấy tem"] Giữ lại
  // luôn mã + đơn vị của tem vừa quét, không chỉ mỗi id — xem lý do đầy đủ ở
  // confirmPrepStartAfterScan().
  (reqRow.scannedContainers = reqRow.scannedContainers || []).push({ id: c.id, code: c.code || '', unit: c.unit || '', baseQty: Number(c.baseQty) || 1 });
  savePrepStartScanState();
  toast('✅ Đã quét ' + c.code);
  const allDone = st.requirements.every(x => x.scannedIds.length >= x.required);
  if (allDone) {
    // [MỚI] Quét đủ là TỰ ĐỘNG chuyển sang chế biến luôn — không bắt bấm thêm nút nào
    // nữa (nhân viên quên bấm "Bắt đầu chế biến" sau khi quét đủ chính là vòng lặp lỗi
    // ban đầu: quét đủ rồi bỏ dở, quay lại bị bắt quét lại).
    toast('🔥 Đã quét đủ — tự động bắt đầu chế biến...');
    await confirmPrepStartAfterScan();
    return;
  }
  renderPrepStartScanGate();
}
// ── js/posgieo/pos_prep.v2.js
async function confirmPrepStartAfterScan() {
  const st = prepStartScanState;
  if (!st) return;
  if (!st.requirements.every(r => r.scannedIds.length >= r.required)) { toast('⚠️ Quét đủ mã trước khi bắt đầu'); return; }
  const staffEmp = st.staffEmp;
  // [MỚI] Gom lại ĐÚNG những tem đã quét ở cổng này, gắn vào lô sắp tạo (xem
  // _startPrepBatchImpl) — để lỡ sau này bấm "Huỷ mẻ" thì biết đường hoàn lại đúng
  // những tem đó về 'sealed', thay vì để chúng kẹt vĩnh viễn ở 'finished' dù mẻ
  // chưa từng thực sự nấu (xem _reverseAtomicContainerFinish).
  const scannedContainerIds = st.requirements.reduce((acc, r) => acc.concat(r.scannedIds), []);
  // [MỚI — FIX "KIT bột sữa/Sữa gạo quét rồi mà Chi tiết lô không thấy tem"] Trước đây
  // scannedContainerIds bị GỘP PHẲNG mất luôn liên kết itemId -> tem nào, nên
  // _startPrepBatchImpl không có gì để ghi vào inputTrace[itemId].allocations ngoài
  // mảng rỗng — Chi tiết lô hiện "KIT..." mà không có "Xem tem" lẫn nhãn "Không gắn
  // tem" (vì untracked cũng bị tính sai thành false). Giữ NGUYÊN scannedContainerIds
  // phẳng cho đúng mục đích cũ của nó (hoàn tem lúc "Huỷ mẻ"), chỉ THÊM map theo
  // itemId để nối đúng tem vào đúng nguyên liệu trong inputTrace.
  const atomicAllocationsByItem = {};
  st.requirements.forEach(r => {
    atomicAllocationsByItem[r.itemId] = (r.scannedContainers || []).map(c => ({
      containerId: c.id, code: c.code, itemName: r.name || '', unit: c.unit || '', qty: r.wholePack ? (Number(c.baseQty) || r.wholePack) : 1
    }));
  });

  // [MỚI] Giờ mới THẬT SỰ báo "đã mở & hết" lên hệ thống cho từng tem đã quét — trước
  // đó (prepStartGateScan) chỉ nhớ tạm, không ghi gì lên Firestore. Đọc lại trạng thái
  // mới nhất trước khi chốt, phòng trường hợp hiếm: tem bị đổi trạng thái ở nơi khác
  // trong lúc đang bỏ dở (ví dụ bị báo mất/huỷ phiếu nhận).
  const allScanned = [];
  st.requirements.forEach(r => (r.scannedContainers || []).forEach(c => allScanned.push({ ...c, reqRow: r })));
  for (const sc of allScanned) {
    let cData;
    try {
      const cDoc = await fstore.collection(STOCK_CONTAINERS_COLL).doc(sc.id).get();
      if (!cDoc.exists) { toast('❌ Mã ' + sc.code + ' không còn tồn tại — bấm huỷ và quét lại'); renderPrepStartScanGate(); return; }
      cData = { id: cDoc.id, ...cDoc.data() };
      // 'open' (cái rời lỡ bị quét mở ở Kho) vẫn dùng được — writeAtomicContainerFinish tự gỡ RT.
      // [NẤU NGUYÊN GÓI] gói phải còn nguyên tới lúc chốt — bị mở ở nơi khác trong lúc chờ thì quét lại.
      const goiDaMo = sc.reqRow.wholePack && cData.status === 'open';
      if (goiDaMo || (cData.status !== 'sealed' && cData.status !== 'open')) {
        // [FIX] Bấm lại sau khi lượt trước lỡ đứt mạng giữa chừng (một số mã đã kịp
        // ghi 'finished', số khác thì chưa) — mã NÀY đã do chính người này chốt xong ở
        // lượt trước rồi thì coi là ổn, bỏ qua chứ không báo lỗi/bắt huỷ lại từ đầu.
        const daXongTuTruoc = cData.status === 'finished' && cData.finishScanned && cData.finishedByEmployeeId === staffEmp.id;
        if (!daXongTuTruoc) {
          toast('⚠️ Mã ' + sc.code + ' đã đổi trạng thái (' + (cData.status || '?') + ') trong lúc chờ — bấm huỷ, quét lại từ đầu');
          renderPrepStartScanGate();
          return;
        }
      } else {
        await UnitEngine.lifecycle.finishAtomic(fstore.collection(STOCK_CONTAINERS_COLL).doc(sc.id), cData, staffEmp, 'scanned', true);
      }
    } catch (err) {
      console.error('confirmPrepStartAfterScan: ghi nhận container lỗi', err);
      toast('❌ Không lưu được mã ' + sc.code + ': ' + (err.message || err) + ' — bấm lại "Bắt đầu chế biến" để thử tiếp');
      renderPrepStartScanGate();
      return;
    }
  }
  refreshFifoAlert().catch(() => {});

  clearPrepStartScanState();
  await startPrepBatch(staffEmp, true, scannedContainerIds, atomicAllocationsByItem);
}
// ── js/posgieo/pos_prep.v2.js
async function cancelPrepStartGate() {
  const st = prepStartScanState;
  const scannedIds = st ? st.requirements.reduce((acc, r) => acc.concat(r.scannedIds), []) : [];
  if (scannedIds.length && !confirm('Đã quét ' + scannedIds.length + ' mã — huỷ sẽ bỏ tiến trình quét này. Vẫn huỷ và quay lại?')) return;
  clearPrepStartScanState();
  if (scannedIds.length) {
    const staffEmp = st.staffEmp;
    const results = await Promise.allSettled(
      scannedIds.map(cid => UnitEngine.lifecycle.reverseAtomicFinish(cid, '', staffEmp, 'Huỷ ở bước quét trước khi bắt đầu chế biến'))
    );
    const reverted = results.filter(r => r.status === 'fulfilled' && r.value).length;
    if (reverted) {
      // Có ít nhất 1 mã thật sự bị 'finished' (do đứt mạng giữa chừng lúc xác nhận) và
      // vừa được hoàn lại — báo rõ, còn lại (đa số) chỉ đang 'sealed' nên không có gì để
      // hoàn, _reverseAtomicContainerFinish() tự bỏ qua (xem điều kiện status!=='finished').
      refreshFifoAlert().catch(() => {});
      toast(`✅ Đã huỷ, hoàn lại ${reverted} mã lỡ bị chốt hết do đứt giữa chừng`);
    } else {
      toast('✅ Đã huỷ tiến trình quét');
    }
  }
  renderPrepBatchForm();
}
// ── js/posgieo/pos_prep.v2.js
async function startPrepBatch(preResolvedStaff, atomicScanDone, atomicScannedContainerIds, atomicAllocationsByItem) {
  if (_posSubmitBusy) { toast('⏳ Đang xử lý, vui lòng đợi giây lát...'); return; }
  _posSubmitBusy = true;
  const restoreBtn = setBtnBusy('prepStartBtn', '⏳ Đang trừ kho nguyên liệu...');
  try { await _startPrepBatchImpl(preResolvedStaff, atomicScanDone, atomicScannedContainerIds, atomicAllocationsByItem); } finally { _posSubmitBusy = false; restoreBtn(); }
}
// ── js/posgieo/pos_prep.v2.js
async function _startPrepBatchImpl(preResolvedStaff, atomicScanDone, atomicScannedContainerIds, atomicAllocationsByItem) {
  const p = PREP_ITEMS_CACHE_POS.find(x => x.id === prepBatchState.prepId);
  if (!p) { toast('⚠️ Chưa chọn thành phẩm'); return; }
  if (!(prepBatchState.ratio > 0)) { toast('⚠️ Tỷ lệ mẻ phải lớn hơn 0'); return; }
  const staffEmp = preResolvedStaff || await resolveStaffPinAndCheckin('prepBatchStaff');
  if (!staffEmp) return;

  const ratio = prepBatchState.ratio;
  const batchRef = fstore.collection('prep_batches_gieogieo').doc();
  // [NL-RECON] Một NL có thể xuất hiện hai dòng trong công thức; gộp trước khi
  // trừ kho/ghi trace để không ghi đè một phần lượng đã lấy.
  const inputTotals=new Map();
  (p.batchInputs||[]).filter(r=>r.itemId&&Number(r.qty)>0).forEach(r=>
    inputTotals.set(r.itemId,(inputTotals.get(r.itemId)||0)+Number(r.qty)));
  const inputs=[...inputTotals].map(([itemId,qty])=>({itemId,qty}));
  const reconRows = prepReconRows(p, ratio);
  const reconIds = new Set(reconRows.map(r=>r.itemId));
  let reconLockHeld = false, batchCreated = false;
  const reconcileInputs = {};

  try {
    const countError=prepCountQuantityError(p,ratio);
    if(countError)throw new Error(countError);
    // [NL-RECON] Giành mọi NL cần cân cùng lúc. Cân trước chỉ được ghi sau khi
    // đã giành khóa, và trừ định mức bị hoãn đến lúc có số cân sau khi lấy.
    await UnitEngine.prep.reconAcquire(batchRef.id, reconRows);
    reconLockHeld = reconRows.length > 0;
    const pre = prepReconGate && prepReconGate.key===p.id+':'+ratio ? prepReconGate : null;
    await prepReconCheckNewRisk(reconRows,pre);
    if(pre) for(let i=0;i<pre.targets.length;i++) {
      const x=pre.targets[i],v=pre.values[i];if(!v)throw new Error('Thiếu số cân trước của '+x.itemName);
      const delta=round2(v.qty-x.unitBase),opId='prep_pre_'+batchRef.id+'_'+x.id;
      if(x.id==='__aggregate'){
        const fresh=await fstore.collection('inventory_items_gieogieo').doc(x.itemId).get();
        if(Math.abs((Number(fresh.data().currentStock)||0)-x.unitBase)>0.015)
          throw new Error('Tồn '+x.itemName+' đã đổi từ lúc mở cân — cân lại trước khi bắt đầu');
      }
      const checkpoint={stage:'before',at:vnDate().toISOString(),batchId:batchRef.id,
        employeeId:staffEmp.id,employeeName:staffEmp.fullName};
      // [CHẶN NHẬP SAI — v2] Cân ra NHIỀU hơn sổ = sổ lần trước ghi thiếu → khoản dư quy cho NGƯỜI GHI LẦN TRƯỚC;
      // người đang bắt đầu mẻ chỉ là người phát hiện. Thiếu so với sổ: giữ như v1 (người bắt đầu mẻ giải trình).
      const under=delta>0.005,prev=under?(v.prev!==undefined?v.prev:await prepLastRecorder(x)):null;
      const resp=under?{employeeId:(prev&&prev.employeeId)||'',employeeName:(prev&&prev.employeeName)||'',
        role:'người ghi lần trước — sổ ghi thấp hơn thực tế (nhập sai)',
        status:prev&&(prev.employeeId||prev.employeeName)?'assigned':'unassigned',classification:'book_understated',
        reason:(v.reason||'').trim(),discoveredById:staffEmp.id,discoveredByName:staffEmp.fullName}:null;
      const bigUnder=under&&prepBigDev(delta,x.expected,KHO_ITEMS_CACHE.find(it=>it.id===x.itemId));
      if(x.id!=='__aggregate') await UnitEngine.prep.reconSetUnit(x.itemId,x.id,v.qty,opId,x.unitBase,checkpoint);
      if(Math.abs(delta)>0.005) await UnitEngine.ledger.apply({itemId:x.itemId,type:'ADJUSTMENT',qty:delta,
        note:'Cân trước mẻ '+(p.name||'')+' · mã '+x.code+' · sổ '+x.unitBase+' → thật '+v.qty
          +(under?' · sổ lần trước ghi thiếu ('+(resp.employeeName||'chưa rõ người ghi')+')':''),
        staff:staffEmp.fullName,staffEmployeeId:staffEmp.id,referenceId:batchRef.id,
        deriveFromUnits:x.id!=='__aggregate',txId:opId,
        meta:{prepReconStage:'before',containerId:x.id,containerCode:x.code,
          bookBefore:x.unitBase,weighedBefore:v.qty,possiblePriorShortage:Math.max(0,-delta),
          reason:(v.reason||'').trim(),resolutionStatus:under?resp.status:'assigned',
          fromCheckpoint:x.fromCheckpoint||null,toCheckpoint:checkpoint,
          responsibleEmployeeId:under?resp.employeeId:staffEmp.id,responsibleEmployeeName:under?resp.employeeName:staffEmp.fullName,
          responsibilityRole:under?resp.role:'người chốt cân và giải trình chênh lệch',
          ...(under?{responsibility:resp,varianceKind:'book_understated',previousRecord:prev||null,
            discoveredById:staffEmp.id,discoveredByName:staffEmp.fullName,
            ...(bigUnder?{entryErrorAlertId:'prep_entry_error_'+batchRef.id+'_'+x.itemId}:{})}:{}),
          weighings:v.lines||[],needsReview:true}});
      if(bigUnder) prepMarkPriorEntryError(prev,x,delta,batchRef.id,staffEmp,p.name||'',v.qty);   // chạy nền, không chặn mẻ
      else if(x.id!=='__aggregate') await UnitEngine.stock.recompute(x.itemId,STOCK_CONTAINERS_COLL);
    }
    for(const row of reconRows) reconcileInputs[row.itemId]=await prepReconBaseline(row);
    // Trừ nguyên liệu TRƯỚC: nếu thiếu/lỗi mạng thì dừng luôn, chưa tạo lô —
    // tránh lô "cooking" mà nguyên liệu chưa hề bị trừ.
    // [MỚI] Phân bổ FIFO vào đúng tem đang mở trước khi ghi sổ — cùng cơ chế với lúc bán
    // hàng (xem fifoAllocateConsumption), để biết mẻ này lấy nguyên liệu từ đúng tem nào.
    // [BUG "RT trừ nhưng ledger fail — mất tồn" — chuẩn bị fix] Giữ lại allocations của TỪNG
    // input ngay khi vừa phân bổ xong, kể cả khi applyStockTransactionPOS() của CHÍNH input
    // đó thất bại ngay sau — trước đây bước cuộn ngược chỉ dựa vào ledger đã ghi
    // (referenceId=batchId), nên input nào chưa kịp có ledger (applyStockTransactionPOS tự nó
    // lỗi) thì RT đã bị trừ ở allocate() lại không có cách nào được hoàn.
    const perInputAllocations = {};
    const results = await Promise.allSettled(inputs.map(async r => {
      const qty = Math.abs((Number(r.qty) || 0) * ratio);
      const item = KHO_ITEMS_CACHE.find(x=>x.id===r.itemId);
      if(item && item.stockManaged===false){
        perInputAllocations[r.itemId]={qty,allocations:[],unmanaged:true};return;
      }
      if(reconIds.has(r.itemId)){
        perInputAllocations[r.itemId]={qty,allocations:[],pending:true};return;
      }
      // [FIX "KIT bột sữa/Sữa gạo âm dù kho thật còn hàng" — nguyên liệu "cái rời" (isAtomicUnitItem)
      // đã bị BẮT BUỘC quét mã ở cổng startPrepBatchGate TRƯỚC khi vào tới đây — writeAtomicContainerFinish()
      // đã chốt đúng tem đó 'finished' và recompute currentStock đúng NGAY LÚC QUÉT rồi (khớp thực tế).
      // Trước đây bước này vẫn cứ gọi unitEngineAllocateConsumption() cho MỌI input như thường — nhưng
      // hàm đó chỉ tìm tem "đang mở" trong RTDB, mà nguyên liệu quét-chốt-nguyên-cái không bao giờ đi qua
      // RTDB (không có khái niệm "mở dần") nên luôn trả về [] → deriveFromUnits=false → applyStockTransactionPOS
      // tưởng nhầm khoản này "không có tem nào đại diện" rồi CỘNG DỒN THÊM vào untrackedPendingDelta, dù
      // tem thật đã bị trừ đúng 1 lần rồi qua đường quét. Mỗi lần nấu là một khoản nợ ảo -1 cộng dồn vĩnh
      // viễn (không tự hồi phục), kéo currentStock ngày càng âm sâu so với số tem 'sealed' thật sự còn lại
      // — đúng nguyên nhân "-17 cái" dù quầy vẫn còn 8 gói. Bỏ qua unitEngineAllocateConsumption (không có
      // gì để phân bổ) và báo deriveFromUnits=true thẳng cho các input này để formula tự suy lại đúng theo
      // tem sealed, không cộng thêm nợ ảo — đồng thời tránh luôn cảnh báo giả "không có tem nào đang mở".
      const alreadyAtomicScanned = !!atomicScanDone && (UnitEngine.classify.isAtomic(item) || prepWholePackSize(item) > 0);
      // [FIX "Chi tiết lô không thấy tem của KIT bột sữa/Sữa gạo dù đã quét bắt buộc"]
      // TRƯỚC ĐÂY luôn là [] — đúng cho việc TRỪ KHO (tem đã chốt 'finished' ngay lúc
      // quét ở cổng, không cần allocate lại), nhưng lại làm inputTrace của lô không có
      // gì để hiện: allocations rỗng VÀ untracked=false (vì alreadyAtomicScanned=true)
      // nên màn Chi tiết lô không hiện "Xem tem" mà cũng không hiện "Không gắn tem".
      // Giờ lấy đúng tem đã quét cho ITEM NÀY từ atomicAllocationsByItem (gói ở
      // confirmPrepStartAfterScan) để nối vào inputTrace — không đổi gì ở việc trừ kho.
      const allocations = alreadyAtomicScanned
        ? ((atomicAllocationsByItem && atomicAllocationsByItem[r.itemId]) || [])
        : await UnitEngine.consume.allocate(r.itemId, qty, undefined, { type: 'prep_batch', id: batchRef.id })
          .catch(err => { console.warn('[FIFO] phân bổ lỗi', r.itemId, err); return []; });
      perInputAllocations[r.itemId] = { allocations, qty, alreadyAtomicScanned };
      return UnitEngine.ledger.apply({
        itemId: r.itemId, type: 'CONSUMPTION',
        // KHÔNG làm tròn — cân tiểu ly cân được số lẻ, làm tròn sẽ lệch công thức
        qty: -qty,
        note: `Nấu ${p.code || ''} ${p.name || ''} (${Number(ratio).toLocaleString('vi-VN')} mẻ)`,
        staff: staffEmp.fullName, staffEmployeeId: staffEmp.id, referenceId: batchRef.id,
        deriveFromUnits: alreadyAtomicScanned || allocations.length > 0,
        ...(allocations.length ? { meta: { fifoAllocations: allocations } } : {}),
        ...(alreadyAtomicScanned ? { meta: { atomicScanned: true } } : {})
      });
    }));
    const failed = results.filter(r => r.status === 'rejected');
    if (failed.length) {
      console.error('startPrepBatch: trừ nguyên liệu thất bại', failed);
      // [FIX-batch-rollback] TRƯỚC ĐÂY chỉ `return` — những nguyên liệu ĐÃ trừ xong
      // trước khi gặp lỗi thì nằm lại luôn, mà lô thì không được tạo nên chẳng có gì
      // để bấm huỷ. Kho hụt âm thầm, không dấu vết nào ngoài dòng log này.
      // Giờ cuộn ngược đúng những giao dịch đã ghi được (gắn referenceId = id lô).
      let backOk = 0;
      try {
        const rb = await _reversePrepBatchInputsPOS(batchRef.id,
          `Hoàn kho do BẮT ĐẦU MẺ LỖI ${p.code || ''} ${p.name || ''}`);
        backOk = rb.ok;
      } catch (e) { console.warn('startPrepBatch: cuộn ngược lỗi', e); }
      // [BUG "RT trừ nhưng ledger fail — mất tồn" — FIX] _reversePrepBatchInputsPOS() ở trên
      // chỉ hoàn được input CÓ ledger (kể cả khi promise reject vì mất gói tin ack nhưng
      // Firestore đã ghi thật — tự an toàn nhờ đọc đúng ledger thật, không đoán). Input nào
      // THẬT SỰ không có ledger (applyStockTransactionPOS tự nó lỗi hẳn) thì không nằm trong
      // đó — kiểm lại đúng những input KHÔNG có ledger rồi hoàn thẳng allocations đã tự lưu.
      let existingTxItemIds = new Set();
      try {
        existingTxItemIds = new Set((await _loadBatchConsumptionTxPOS(batchRef.id)).map(t => t.itemId));
      } catch (err) { console.warn('startPrepBatch: đọc lại ledger để đối chiếu lỗi', err); }
      const failedItemIds = inputs.filter((r, i) => results[i].status === 'rejected').map(r => r.itemId);
      const trulyMissingIds = failedItemIds.filter(id => !existingTxItemIds.has(id));
      await Promise.allSettled(trulyMissingIds.map(async itemId => {
        const rec = perInputAllocations[itemId];
        if (!rec || !rec.allocations.length) return;
        // [FIX] rec.allocations của nguyên liệu atomic-scanned giờ KHÔNG còn rỗng nữa
        // (đã nối tem vào để hiện đúng ở Chi tiết lô — xem allocations ở trên), nhưng
        // đó là tem "cái rời" chưa từng đi qua RTDB. unitEngineReverseAllocations() chỉ
        // biết hoàn vào RTDB — gọi nhầm cho loại này sẽ CỘNG QUA tem đang mở KHÁC (ăn
        // nhầm currentStock của tem không liên quan) thay vì không làm gì. Loại đã có
        // cơ chế hoàn riêng, đúng (huỷ mẻ → _reverseAtomicContainerFinish qua
        // atomicScannedContainerIds), nên bỏ qua ở đây.
        if (rec.alreadyAtomicScanned) return;
        try {
          // Cùng claimId với _reverseIngredientConsumptionPOS (bước hoàn theo sổ ở trên): nếu lần
          // đọc sổ thứ hai lỗi khiến một input ĐÃ được hoàn bị coi nhầm là "không có sổ", claim
          // đã tồn tại → không cộng vào tem lần hai.
          const rv = await UnitEngine.consume.reverseClaimed(batchRef.id + '_ing_' + itemId, itemId, rec.allocations);
          if (rv.ambiguous || rv.appliedQty >= rv.totalQty - 1e-6) await UnitEngine.stock.recompute(itemId, STOCK_CONTAINERS_COLL).catch(() => {});
          backOk++;
        } catch (err) { console.warn('[FIFO] hoàn allocations của input không có ledger lỗi', itemId, err); }
      }));
      toast(backOk
        ? `❌ Trừ kho thất bại ${failed.length}/${inputs.length} nguyên liệu — đã hoàn lại ${backOk}, chưa tạo lô`
        : `❌ Trừ kho thất bại ${failed.length}/${inputs.length} nguyên liệu — chưa tạo lô`);
      return;
    }

    const now = vnDate();
    const mins = Number(p.prepTimeMinutes) || 0;
    try {
      // [E4.6] Tạo lô 'cooking' qua engine (prep.createBatch) — dữ liệu lô do engine ghi.
      await UnitEngine.prep.createBatch(batchRef.id, {
        prepId: p.id, prepCode: p.code || '', prepName: p.name || '', unit: p.unit || '',
        batchRatio: ratio,
        qtyInitial: 0, qtyRemaining: 0,       // chưa cân → điền ở bước Hoàn thành
        startedAt: now.toISOString(),
        expectedReadyAt: mins > 0 ? vnDate(now.getTime() + mins * 60000).toISOString() : null,
        finishedAt: null, expiresAt: null,
        // Chép cấu hình hạn dùng vào lô để hiện tem & tra lịch sử về sau mà không
        // phải join ngược sang prep_items.
        shelfLifeType: p.shelfLifeType || 'endOfDay',
        shelfLifeHours: Number(p.shelfLifeHours) || 0,
        status: 'cooking',
        // [NL-RECON] Mỗi NL chốt độc lập; lô cooking vẫn hiện khi chờ cân.
        reconcileInputs, reconcileMode: reconRows.length>0,
        staff: staffEmp.fullName, staffEmployeeId: staffEmp.id,
        // [MỚI] true khi nguyên liệu "cái" của công thức đã được quét đủ ở cổng
        // quét bắt buộc TRƯỚC lúc tạo lô này (xem startPrepBatchGate) — banner
        // "🔥 Đang chế biến" (renderPrepBatchForm) dựa vào cờ này để khỏi nhắc
        // quét lại một việc đã xong, chỉ còn nhắc cho lô cũ tạo trước khi có cổng
        // quét này (không có cờ).
        atomicScanDone: !!atomicScanDone,
        // [MỚI] Đúng những container "cái" đã bị quét-chốt (status → 'finished') ở
        // cổng quét lúc bắt đầu — xem _reverseAtomicContainerFinish(): "Huỷ mẻ" đọc
        // đúng danh sách này để hoàn tem về 'sealed', không thì tem coi như dùng hết
        // vĩnh viễn dù mẻ chưa từng thực sự được nấu.
        atomicScannedContainerIds: Array.isArray(atomicScannedContainerIds) ? atomicScannedContainerIds : [],
        businessDate: posDateKey(), source: 'pos',
        // [MỚI — Tuần 4 truy xuất] Nối "nguyên liệu → lô BTP": allocations đã tính sẵn trong
        // perInputAllocations lúc trừ nguyên liệu ở trên (đúng tem/không tem nào), gắn thẳng vào
        // chính lô ngay lúc sinh ra — không phải dò lại qua stock_transactions.referenceId==
        // batchId mỗi lần cần tra. Đây là mắt xích còn thiếu duy nhất trong chuỗi truy xuất đầy
        // đủ "tem nguyên liệu → lô BTP → bill" (2 đoạn còn lại — lô BTP→bill và tem→bill — đã có
        // từ unitAllocations/fifoAllocations + order_stock_traces_gieogieo, xem Tuần 2).
        inputTrace: Object.fromEntries(inputs.map(r => {
          const rec = perInputAllocations[r.itemId] || { qty: Math.abs((Number(r.qty) || 0) * ratio), allocations: [] };
          const itName = (KHO_ITEMS_CACHE.find(x => x.id === r.itemId) || {}).name || '';
          return [r.itemId, { itemName: itName, qty: rec.qty, allocations: rec.allocations,
            untracked: !rec.allocations.length && !rec.alreadyAtomicScanned && !rec.pending && !rec.unmanaged,
            pending:!!rec.pending,unmanaged:!!rec.unmanaged,
            estimated:(KHO_ITEMS_CACHE.find(x=>x.id===r.itemId)||{}).staffCounts===false }];
        }))
      });
      batchCreated = true;
      prepReconGate = null;
    } catch (setErr) {
      // [BUG "trừ kho thành công nhưng không có mẻ" — FIX] TRƯỚC ĐÂY: lỗi ở đúng bước này rơi
      // thẳng xuống catch ngoài cùng, chỉ toast lỗi — mọi nguyên liệu đã trừ RT+ledger THÀNH CÔNG
      // ở vòng lặp trên nằm lại luôn, không có lô "cooking" nào để bấm Huỷ mẻ mà hoàn. Kho hụt
      // âm thầm đúng bằng cả mẻ, không dấu vết nào ngoài lỗi console.
      // Mọi input ở trên đã CHẮC CHẮN có ledger (chỉ tới được đây khi failed.length===0), nên
      // cuộn ngược qua đúng cơ chế dựa-vào-ledger đã có sẵn (_reversePrepBatchInputsPOS) là đủ,
      // không cần đường vòng qua perInputAllocations như nhánh lỗi-giữa-chừng ở trên.
      console.error('startPrepBatch: ghi lô cooking thất bại, đang hoàn lại nguyên liệu đã trừ', setErr);
      // [Sửa lỗi mất phản hồi mạng] "Ghi lô lỗi" chưa chắc là lô CHƯA được ghi: lệnh có thể đã thành công
      // ở máy chủ, chỉ mất phản hồi. Đọc lại đúng lô đó trước khi hoàn nguyên liệu — hoàn khi lô vẫn tồn tại
      // thì vừa có lô đang nấu vừa có nguyên liệu quay lại kho (kho dư đúng bằng cả mẻ).
      let batchState = 'unknown';
      try { const chk = await batchRef.get(); batchState = chk.exists ? 'exists' : 'missing'; }
      catch (chkErr) { console.warn('startPrepBatch: không đọc lại được lô để kiểm tra', chkErr); }
      if (batchState === 'exists') {
        batchCreated = true;   // lô đã có thật → coi như tạo xong, KHÔNG hoàn nguyên liệu, KHÔNG nhả khoá
        prepReconGate = null;
        toast('⚠️ Mạng chập chờn nhưng lô đã được tạo — kiểm tra thẻ "Đang chế biến"');
        refreshFifoAlert().catch(() => {});
        await loadPrepBatchesPOS();
        renderPrepBatchForm();
        return;
      }
      if (batchState === 'unknown') {
        batchCreated = true;   // không biết lô có hay không → không được hoàn/nhả gì (hoàn nhầm nguy hiểm hơn để nguyên)
        posAutoReportManager('Bắt đầu mẻ: không xác định được lô đã tạo chưa',
          `${p.name || ''}: nguyên liệu đã trừ, chưa đọc lại được lô ${batchRef.id}. Kiểm tra tab Chế biến; nếu không có lô "đang nấu" thì hoàn nguyên liệu tay.`,
          { ref: batchRef.id, prepName: p.name || '' }).catch(() => {});
        toast('⚠️ Mạng lỗi — chưa xác định được lô đã tạo chưa. Đã báo Quản lý, đừng bấm bắt đầu lại.');
        return;
      }
      let backOk = 0;
      try {
        const rb = await _reversePrepBatchInputsPOS(batchRef.id,
          `Hoàn kho do BẮT ĐẦU MẺ LỖI (không tạo được lô) ${p.code || ''} ${p.name || ''}`);
        backOk = rb.ok;
      } catch (e) { console.warn('startPrepBatch: cuộn ngược sau lỗi tạo lô cũng lỗi', e); }
      toast(backOk >= inputs.length
        ? `❌ Tạo lô thất bại — đã hoàn lại toàn bộ ${backOk} nguyên liệu, chưa tạo lô`
        : `❌ Tạo lô thất bại — chỉ hoàn được ${backOk}/${inputs.length} nguyên liệu (đã tự báo Quản lý)`);
      if (backOk < inputs.length) posAutoReportManager('Tạo lô BTP thất bại, hoàn kho chưa đủ',
        `${p.name || ''}: hoàn được ${backOk}/${inputs.length} nguyên liệu`, { ref: batchRef.id, prepName: p.name || '' }).catch(() => {});
      return;
    }

    toast(mins > 0 ? `🔥 Bắt đầu chế biến — dự kiến ${mins} phút` : '🔥 Đã bắt đầu chế biến');
    refreshFifoAlert().catch(() => {}); // mẻ này có thể vừa làm cạn tem nguyên liệu nào đó
    prepSugRefresh();                    // mẻ vừa bắt đầu → bỏ gợi ý trùng
    await loadPrepBatchesPOS();
    renderPrepBatchForm();
  } catch (err) {
    console.error('startPrepBatch failed', err);
    if (err && err.kind === 'manager') toastAutoReport('❌ Chưa bắt đầu được mẻ ' + (p.name || '') + ': ' + err.message, 'Bắt đầu mẻ bị chặn', { ref: batchRef.id, prepName: p.name || '' });
    else toast('❌ Lỗi: ' + (err.code || err.message || err));
  } finally {
    if(reconLockHeld && !batchCreated){
      await UnitEngine.prep.reconRelease(batchRef.id,reconRows.map(r=>r.itemId)).catch(err=>console.warn('Không giải phóng được khóa NL sau lỗi bắt đầu',err));
      prepReconGate=null;
    }
    if(!batchCreated && atomicScanDone && Array.isArray(atomicScannedContainerIds) && atomicScannedContainerIds.length){
      await Promise.allSettled(atomicScannedContainerIds.map(id=>
        UnitEngine.lifecycle.reverseAtomicFinish(id,batchRef.id,staffEmp,'Bắt đầu mẻ không thành công')));
    }
  }
}
// ── js/posgieo/pos_prep.v2.js
var PREP_YIELD_WINDOW = 8;
// ── js/posgieo/pos_prep.v2.js
var PREP_YIELD_MIN_SAMPLES = 3;
// ── js/posgieo/pos_prep.v2.js
var PREP_YIELD_ALERT_PCT = 10;
// ── js/posgieo/pos_prep.v2.js
function prepBatchInputCostPOS(p, ratio, batch) {
  const grouped=new Map();
  (p&&p.batchInputs||[]).filter(r=>r.itemId&&Number(r.qty)>0).forEach(r=>
    grouped.set(r.itemId,(grouped.get(r.itemId)||0)+Number(r.qty)));
  return [...grouped].reduce((sum,[itemId,formulaQty])=>{
    const it=KHO_ITEMS_CACHE.find(x=>x.id===itemId);
    const trace=batch&&batch.inputTrace&&batch.inputTrace[itemId];
    const qty=trace&&trace.reconciled?Number(trace.qty)||0:formulaQty*(Number(ratio)||1);
    return sum+qty*(Number(it&&it.costPerUnit)||0);
  },0);
}
// ── js/posgieo/pos_prep.v2.js
async function refreshPrepYieldStatsPOS(prepId) {
  const p = PREP_ITEMS_CACHE_POS.find(x => x.id === prepId);
  if (!p) return;
  const snap = await fstore.collection('prep_batches_gieogieo').where('prepId', '==', prepId).get();
  const done = snap.docs.map(d => d.data())
    .filter(b => b.status !== 'cancelled' && Number(b.qtyInitial) > 0 && Number(b.batchRatio) > 0)
    .sort((a, b) => String(b.finishedAt || '').localeCompare(String(a.finishedAt || '')))
    .slice(0, PREP_YIELD_WINDOW);
  if (!done.length) return;

  const sumQty = done.reduce((s, b) => s + Number(b.qtyInitial), 0);
  const sumRatio = done.reduce((s, b) => s + Number(b.batchRatio), 0);
  // Lô cũ (nấu trước khi có tính năng này) không có inputCost → tính bù theo công
  // thức hiện tại. Không chính xác bằng nhưng vẫn tốt hơn là bỏ cả lô ra khỏi mẫu.
  const sumCost = done.reduce((s, b) => s + (Number(b.inputCost) || prepBatchInputCostPOS(p, Number(b.batchRatio) || 1)), 0);
  const yieldActualAvg = sumQty / sumRatio;
  const costPerUnit = sumQty > 0 ? sumCost / sumQty : 0;
  const khai = Number(p.batchYield) || 0;
  const lechPct = khai > 0 ? (yieldActualAvg - khai) / khai * 100 : null;

  const patch = {
    yieldActualAvg, yieldSampleCount: done.length,
    yieldVariancePct: lechPct == null ? null : Math.round(lechPct * 10) / 10,
    yieldStatsAt: vnDate().toISOString()
  };
  // Chỉ ghi đè giá vốn khi đã đủ mẫu — một lô lẻ cân sai sẽ kéo lệch cả giá vốn.
  if (done.length >= PREP_YIELD_MIN_SAMPLES && costPerUnit > 0) patch.costPerUnit = costPerUnit;
  await fstore.collection('prep_items_gieogieo').doc(prepId).update(patch);
  Object.assign(p, patch);

  if (lechPct != null && Math.abs(lechPct) > PREP_YIELD_ALERT_PCT && done.length >= PREP_YIELD_MIN_SAMPLES) {
    // 1 cảnh báo/BTP/ngày — nấu 3 mẻ trong ngày không đẻ ra 3 cảnh báo giống nhau.
    const docId = ('prep_yield_' + posDateKey() + '_' + prepId).replace(/[^\w\-]/g, '_');
    await fstore.collection('alerts_gieogieo').doc(docId).set({
      type: 'prep_yield_mismatch', severity: 'warning', status: 'new',
      businessDate: posDateKey(), createdAt: vnDate().toISOString(),
      title: `Yield khai lệch thực tế: ${p.name || p.code || ''}`,
      prepId, prepCode: p.code || '', prepName: p.name || '', unit: p.unit || '',
      declaredYield: khai, actualYield: Math.round(yieldActualAvg * 100) / 100,
      variancePct: Math.round(lechPct * 10) / 10, sampleCount: done.length,
      costPerUnitOld: Number(p.costPerUnit) || 0,
      costPerUnitNew: Math.round(costPerUnit * 10000) / 10000
    }, { merge: true });
  }
}
// ── js/posgieo/pos_prep.v2.js
function openPrepFinishForm(batchId) {
  const b = PREP_BATCHES_CACHE_POS.find(x => x.id === batchId);
  if (!b) { toast('⚠️ Không tìm thấy lô'); return; }
  const pending=Object.entries(b.reconcileInputs||{}).find(([,r])=>r.status!=='done');
  if(pending){toast('⚠️ Cân và chốt NL trước khi hoàn thành');openPrepReconForm(batchId,pending[0]);return;}
  _finishingBatchId = batchId;
  _prepFinishWeighLines = [];
  const p = PREP_ITEMS_CACHE_POS.find(x => x.id === b.prepId);
  const suggest = round2((Number(p && p.batchYield) || 0) * (Number(b.batchRatio) || 1));
  _prepFinishSuggest = suggest;   // giữ trong biến, chỉ hiện SAU khi nhân viên đã gõ số
  const box = document.getElementById('prepBatchBody');
  prepSetBack(openPrepBatchScreen);
  box.innerHTML = `
    <div class="wal-section" style="margin:0 0 14px;">
      <div class="wal-section-title">Hoàn thành: ${b.prepName || ''}</div>
      <div style="font-size:13px;color:#5f6875;margin-bottom:10px;">Bắt đầu lúc ${fmtDateTimeShort(b.startedAt)} · ${Number(b.batchRatio).toLocaleString('vi-VN')} mẻ</div>
      <div class="wal-input-label" style="margin:0 0 6px;">Thực tế thu được (cân/đong)</div>
      ${prepCanWeighPOS(b.prepId)
        ? '<div id="prepFinishWeighBtn">' + weighBtnWide('openPrepFinishWeigh()', 'Cân trừ bì', 'Chia nhiều khay, nồi thì cân từng cái — máy tự cộng') + '</div>'
        : prepWeighHintHTML(b.prepId)}
      <div class="wal-input-group" style="margin-bottom:2px;display:${prepCanWeighPOS(b.prepId) ? 'none' : 'flex'};align-items:center;gap:8px;">
        <input id="prepFinishQty" type="number" inputmode="decimal" step="0.01" placeholder="Gõ tay số đã cân" oninput="onPrepFinishQtyInput(true)" style="flex:1;">
        <span style="font-size:13px;font-weight:700;color:var(--gd);white-space:nowrap;">${b.unit || ''}</span>
      </div>
      <div id="prepFinishWeighInfo"></div>
      <div style="font-size:13px;color:#5f6875;margin:4px 2px 0;"><b>${prepCanWeighPOS(b.prepId) ? 'Số lấy từ cân.' : 'Đong rồi gõ số thật.'}</b> Số này là số cộng vào kho VÀ là số dùng để tính giá vốn mỗi ${b.unit || 'đơn vị'}.</div>
      <div id="prepFinishCompare"></div>
      ${renderPinInput('prepFinishStaff')}
    </div>
    <button id="prepFinishBtn" onclick="submitPrepFinish()" style="width:100%;padding:14px;background:var(--gd);color:#fff;border:none;border-radius:14px;font-weight:700;font-size:15px;cursor:pointer;">✅ Xác nhận nấu xong</button>
    <button onclick="openPrepBatchScreen()" style="width:100%;padding:12px;background:none;border:1px solid #ddd;color:var(--gt);border-radius:14px;font-weight:600;font-size:13px;cursor:pointer;margin-top:8px;">← Quay lại</button>
  `;
}
// ── js/posgieo/pos_prep.v2.js
function openPrepRecipeView(batchId) {
  const b = PREP_BATCHES_CACHE_POS.find(x => x.id === batchId);
  if (!b) { toast('⚠️ Không tìm thấy lô'); return; }
  const p = PREP_ITEMS_CACHE_POS.find(x => x.id === b.prepId) || {};
  const ratio = Number(b.batchRatio) || 1;
  const nameOf = id => (KHO_ITEMS_CACHE.find(x => x.id === id) || {}).name || '(nguyên liệu đã xoá)';
  const unitOf = id => (KHO_ITEMS_CACHE.find(x => x.id === id) || {}).unit || '';
  const box = document.getElementById('prepBatchBody');
  prepSetBack(renderPrepBatchForm);
  box.innerHTML = `
    <div class="wal-section" style="margin:0 0 14px;border:1.5px solid #fcd34d;background:#fffbeb;">
      <div class="wal-section-title" style="color:#92400e;">${b.prepName || ''}</div>
      <div style="font-size:13px;color:#a16207;">Bắt đầu ${fmtDateTimeShort(b.startedAt)} · ${ratio.toLocaleString('vi-VN')} mẻ</div>
    </div>
    <div class="wal-section" style="margin:0 0 14px;">
      <div class="wal-section-title">Nguyên liệu (đã tính đúng mẻ này)</div>
      ${(p.batchInputs || []).map(row => `
        <div style="display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px solid #f0f0f0;font-size:13px;">
          <span style="color:var(--td);">${nameOf(row.itemId)}</span>
          <span style="font-weight:700;color:var(--gd);white-space:nowrap;">${fmtPrepQty((Number(row.qty) || 0) * ratio)} ${unitOf(row.itemId)}</span>
        </div>`).join('') || '<div style="font-size:13px;color:#747c88;padding:8px 0;">Công thức mẻ chưa khai nguyên liệu nào.</div>'}
    </div>
    ${(p.instructions || '').trim() ? `
    <div class="wal-section" style="margin:0 0 14px;">
      <div class="wal-section-title">Cách chế biến</div>
      <div style="font-size:13.5px;color:var(--td);line-height:1.7;white-space:pre-wrap;">${escHtmlPos(p.instructions.trim())}</div>
    </div>` : `
    <div class="wal-section" style="margin:0 0 14px;">
      <div style="font-size:13px;color:#747c88;">Chưa có hướng dẫn cách chế biến cho thành phẩm này — Quản lý khai ở "Chế biến cấp 1".</div>
    </div>`}
    <button onclick="renderPrepBatchForm()" style="width:100%;padding:12px;background:none;border:1px solid #ddd;color:var(--gt);border-radius:14px;font-weight:600;font-size:13px;cursor:pointer;">← Quay lại</button>
  `;
}
// ── js/posgieo/pos_prep.v2.js
async function _loadBatchConsumptionTxPOS(batchId) {
  const out = [];
  const snap = await fstore.collection('stock_transactions_gieogieo')
    .where('referenceId', '==', batchId).get();
  snap.docs.forEach(d => {
    const tx = d.data();
    if (tx.prepRecon === true) return; // NL đã thực lấy không tự hồi sinh khi huỷ BTP.
    if (tx.reversal === true) return;          // bỏ qua chính các bản ghi hoàn
    if (tx.type !== 'CONSUMPTION') return;
    const q = Number(tx.qty) || 0;
    if (q >= 0) return;                        // chỉ lấy giao dịch TRỪ (qty âm)
    out.push({
      itemId: tx.itemId,
      qty: Math.abs(q),
      // [Sửa lỗi 3] Trả quầy về đúng vị trí đã trừ ({vị trí: lượng}); dòng cũ không ghi vị trí → số như trước.
      locDeducted: (typeof tx.locDeducted === 'number') ? (tx.locDeductedAt ? { [tx.locDeductedAt]: tx.locDeducted } : tx.locDeducted) : undefined,
      fifoAllocations: Array.isArray(tx.fifoAllocations) ? tx.fifoAllocations : null,
      // [FIX cùng đợt với "KIT bột sữa/Sữa gạo âm ảo"] Đánh dấu khoản trừ này đã có tem
      // quét-chốt đại diện (xem _startPrepBatchImpl) — khi hoàn (Huỷ mẻ), _reverseAtomicContainerFinish
      // ở BƯỚC 3.5 tự lo phần tem quay lại 'sealed' + recompute rồi, _reverseIngredientConsumptionPOS
      // không ghi Sổ lệch và không recompute sớm cho khoản này.
      atomicScanned: tx.atomicScanned === true
    });
  });
  return out;
}
// ── js/posgieo/pos_prep.v2.js
async function _reversePrepBatchInputsPOS(batchId, note) {
  const txs = await _loadBatchConsumptionTxPOS(batchId);
  if (!txs.length) return { ok: 0, failed: 0 };
  const results = await Promise.allSettled(txs.map(t =>
    UnitEngine.consume.reverseIngredient(t.itemId, t.qty, note, batchId, t.locDeducted, t.fifoAllocations, t.atomicScanned)
  ));
  const failed = results.filter(r => r.status === 'rejected');
  if (failed.length) console.warn('[Huỷ mẻ] hoàn nguyên liệu lỗi:', failed.map(f => f.reason));
  refreshFifoAlert().catch(() => {}); // huỷ mẻ có thể vừa "mở lại" phần tem chưa thật sự cạn
  return { ok: results.length - failed.length, failed: failed.length };
}
// ── js/posgieo/pos_prep.v2.js
function openPrepCancelForm(batchId) {
  const b = PREP_BATCHES_CACHE_POS.find(x => x.id === batchId);
  if (!b) { toast('⚠️ Không tìm thấy lô'); return; }
  const pending=Object.entries(b.reconcileInputs||{}).find(([,r])=>r.status!=='done');
  if(pending){toast('⚠️ Chốt lượng NL đã lấy trước khi hủy mẻ');openPrepReconForm(batchId,pending[0]);return;}
  _cancellingBatchId = batchId;
  const p = PREP_ITEMS_CACHE_POS.find(x => x.id === b.prepId) || {};
  const ratio = Number(b.batchRatio) || 1;
  const nameOfItem = id => (KHO_ITEMS_CACHE.find(x => x.id === id) || {}).name || '(nguyên liệu đã xoá)';
  const unitOfItem = id => (KHO_ITEMS_CACHE.find(x => x.id === id) || {}).unit || '';
  // Danh sách xem trước dựng từ công thức — chỉ để nhân viên hình dung. Số hoàn THẬT
  // lấy từ giao dịch gốc lúc bấm nút, nên nếu hai bên lệch thì bản ghi mới là đúng.
  // NL lấy qua cân đối chiếu KHÔNG hoàn theo công thức — có khối riêng "cân lại" bên dưới.
  const reconIds = new Set(Object.keys(b.reconcileInputs || {}));
  _prepCancelRecon = prepCancelReconState(b);
  const rows = (p.batchInputs || []).filter(r => r.itemId && Number(r.qty) > 0 && !reconIds.has(r.itemId)).map(r =>
    `<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #f0f0f0;font-size:13px;">
       <span style="color:var(--td);">${nameOfItem(r.itemId)}</span>
       <span style="font-weight:700;color:#16a34a;white-space:nowrap;">+${fmtPrepQty((Number(r.qty) || 0) * ratio)} ${unitOfItem(r.itemId)}</span>
     </div>`).join('');
  const chip = txt => `<button onclick="prepCancelPickReason('${txt}')" style="padding:8px 12px;border-radius:11px;border:1.5px solid #e6e1d2;background:#fff;color:#666;font-family:'Google Sans',sans-serif;font-size:13px;font-weight:600;cursor:pointer;">${txt}</button>`;
  const box = document.getElementById('prepBatchBody');
  prepSetBack(openPrepBatchScreen);
  box.innerHTML = `
    <div class="wal-section" style="margin:0 0 14px;border:1.5px solid #fca5a5;background:#fef2f2;">
      <div class="wal-section-title" style="color:#b91c1c;">Huỷ mẻ: ${b.prepName || ''}</div>
      <div style="font-size:13px;color:#a16207;margin-bottom:10px;">Bắt đầu ${fmtDateTimeShort(b.startedAt)} · ${Number(ratio).toLocaleString('vi-VN')} mẻ</div>
      <div style="font-size:13px;color:#b91c1c;font-weight:700;margin-bottom:6px;">Nguyên liệu sẽ được hoàn về kho</div>
      ${rows || '<div style="font-size:13px;color:#747c88;padding:6px 0;">Lô này không trừ nguyên liệu nào.</div>'}
      <div style="font-size:12.5px;color:#5f6875;margin-top:8px;">Số hoàn thật lấy đúng theo bản ghi trừ kho lúc bắt đầu, không tính lại từ công thức.</div>
    </div>
    <div id="prepCancelReconBox"></div>

    <div class="wal-section" style="margin:0 0 14px;">
      <div class="wal-input-label" style="margin:0 0 6px;">Lý do huỷ (bắt buộc)</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
        ${chip('Bấm nhầm thành phẩm')}${chip('Nhầm số mẻ')}${chip('Thiếu nguyên liệu')}${chip('Hỏng giữa chừng')}
      </div>
      <div class="wal-input-group" style="margin-bottom:0;">
        <input id="prepCancelReason" type="text" placeholder="Chọn nhanh bên trên hoặc gõ lý do khác" style="width:100%;">
      </div>
    </div>

    <div class="wal-section" style="margin:0 0 14px;">
      ${renderPinInput('prepCancelStaff')}
    </div>
    <button id="prepCancelBtn" onclick="submitPrepCancel()" style="width:100%;padding:14px;background:#b91c1c;color:#fff;border:none;border-radius:14px;font-weight:700;font-size:15px;cursor:pointer;">Huỷ mẻ &amp; hoàn nguyên liệu</button>
    <button onclick="openPrepBatchScreen()" style="width:100%;padding:12px;background:none;border:1px solid #ddd;color:var(--gt);border-radius:14px;font-weight:600;font-size:13px;cursor:pointer;margin-top:8px;">← Quay lại</button>
  `;
  renderPrepCancelRecon();
}
// ── js/posgieo/pos_prep.v2.js
function prepCancelReconState(b) {
  const items = [];
  for (const [itemId, r] of Object.entries(b.reconcileInputs || {})) {
    if (!r || r.status !== 'done') continue;
    const it = KHO_ITEMS_CACHE.find(x => x.id === itemId) || {};
    const g = { itemId, itemName: it.name || r.itemName || itemId, unit: it.unit || r.unit || '', countable: prepReconIsCountable(it),
      taken: 0, answer: '', units: [], blocked: [] };
    for (const u of (r.submitted || [])) {
      const taken = round2((Number(u.bookBaseline ?? u.baseline) || 0) - (Number(u.after) || 0));
      if (!(taken > 0.005)) continue;
      g.taken = round2(g.taken + taken);
      const base = { unitId: u.id, code: u.code || '', taken };
      if (u.id === '__aggregate' || u.finished) g.blocked.push(base);
      else g.units.push({ ...base, weighed: null, live: null, returned: 0, lines: [], gone: false });
    }
    if (!(g.taken > 0.005)) continue;
    if (!g.units.length) g.answer = 'khong_tra';   // mọi mã đã báo hết → không trả lại được
    items.push(g);
  }
  return items.length ? { batchId: b.id, items } : null;
}
// ── js/posgieo/pos_prep.v2.js
function prepCancelReconAnswer(i, v) {
  const g = _prepCancelRecon && _prepCancelRecon.items[i];
  if (g && g.units.length) { g.answer = v; renderPrepCancelRecon(); }
}
// ── js/posgieo/pos_prep.v2.js
async function prepCancelReconMeasure(i, j) {
  const g = _prepCancelRecon && _prepCancelRecon.items[i], x = g && g.units[j];
  if (!x) return;
  if (g.countable) {
    const el = document.getElementById('pcrCount_' + i + '_' + j);
    if (x.weighed != null && !el) { x.weighed = null; x.returned = 0; renderPrepCancelRecon(); return; }   // "Đếm lại"
    const v = el ? el.value : '';
    if (v === '' || !Number.isInteger(Number(v)) || Number(v) < 0) { toast('⚠️ Đếm số còn lại của mã ' + x.code); return; }
    return prepCancelReconSet(i, j, Number(v), []);
  }
  await openWeighPad({ itemId: g.itemId, unit: g.unit, title: 'Cân lại sau khi huỷ · ' + g.itemName + ' · ' + x.code,
    reconcileMode: true, allowZero: true, onDone: (qty, lines) => prepCancelReconSet(i, j, qty, lines) });
}
// ── js/posgieo/pos_prep.v2.js
async function prepCancelReconSet(i, j, qty, lines) {
  const g = _prepCancelRecon && _prepCancelRecon.items[i], x = g && g.units[j];
  if (!x) return;
  let live = null;
  try { live = (await UnitEngine.prep.reconReadUnits(g.itemId)).find(u => u.id === x.unitId); }
  catch (err) { toast('❌ Không đọc được tồn hiện tại của mã — kiểm tra mạng rồi cân lại'); return; }
  if (!live) { x.gone = true; toast('⚠️ Mã ' + x.code + ' không còn đang mở — phần này ghi hao hụt, báo Quản lý'); renderPrepCancelRecon(); return; }
  const w = round2(Number(qty) || 0), cur = Number(live.unitBase) || 0;
  if (w < cur - 0.015) { toast('⚠️ Số cân chưa hợp lý — kiểm tra bì / đúng mã rồi cân lại'); return; }
  if (w - cur > x.taken + 0.015) { toast('⚠️ Số cân chưa hợp lý — kiểm tra bì / đúng mã rồi cân lại'); return; }
  x.weighed = w; x.live = cur; x.lines = lines || []; x.returned = Math.max(0, round2(w - cur));
  renderPrepCancelRecon();
}
// ── js/posgieo/pos_prep.v2.js
async function submitPrepCancel() {
  if (_posSubmitBusy) { toast('⏳ Đang xử lý, vui lòng đợi giây lát...'); return; }
  _posSubmitBusy = true;
  const restoreBtn = setBtnBusy('prepCancelBtn', '⏳ Đang hoàn nguyên liệu...');
  try { await _submitPrepCancelImpl(); } finally { _posSubmitBusy = false; restoreBtn(); }
}
// ── js/posgieo/pos_prep.v2.js
async function _submitPrepCancelImpl() {
  const b = PREP_BATCHES_CACHE_POS.find(x => x.id === _cancellingBatchId);
  if (!b) { toast('⚠️ Không tìm thấy lô'); return; }
  if(Object.values(b.reconcileInputs||{}).some(r=>r.status!=='done')){
    toast('⚠️ NL còn chờ cân — chưa thể hủy mẻ');return;
  }
  const reason = (document.getElementById('prepCancelReason')?.value || '').trim();
  if (!reason) { toast('⚠️ Phải ghi lý do huỷ'); return; }
  // [Huỷ mẻ — NL đã cân đối chiếu] từng NL phải có câu trả lời; "Đã hoàn trả" thì phải cân lại đủ từng mã.
  const rc = (_prepCancelRecon && _prepCancelRecon.batchId === b.id && _prepCancelRecon.items.length) ? _prepCancelRecon : null;
  if (rc) {
    const chuaTraLoi = rc.items.find(g => !g.answer);
    if (chuaTraLoi) { toast('⚠️ ' + chuaTraLoi.itemName + ': chọn "Đã hoàn trả" hoặc "Không thể hoàn trả"'); return; }
    const chuaCan = rc.items.filter(g => g.answer === 'da_tra').flatMap(g => g.units.filter(x => !x.gone && x.weighed == null).map(x => [g, x]));
    if (chuaCan.length) { toast('⚠️ Cân lại ' + chuaCan.length + ' mã trước khi huỷ (vd ' + chuaCan[0][0].itemName + ' · mã ' + chuaCan[0][1].code + ')'); return; }
  }
  const staffEmp = await resolveStaffPinAndCheckin('prepCancelStaff');
  if (!staffEmp) return;
  let reconNote = '';
  if (rc) {
    reconNote = '\n\nNL đã cân lấy ra:' + rc.items.map(g => {
      const s = prepCancelReconSum(g), p = [];
      if (s.tra > 0.005) p.push(`hoàn +${fmtPrepQty(s.tra)} ${g.unit}`);
      if (s.hao > 0.005) p.push(`HAO HỤT ${fmtPrepQty(s.hao)} ${g.unit}`);
      return `\n• ${g.itemName}: ${p.join(' · ') || '—'}` + (g.answer === 'da_tra' && !(s.tra > 0.005) ? ' (chọn "Đã hoàn trả" nhưng cân lại không tăng)' : '');
    }).join('');
  }
  if (!(await posConfirm(
    `Huỷ mẻ ${b.prepName || ''} và hoàn nguyên liệu về kho?\n\nLý do: ${reason}${reconNote}`,
    { danger: true, okText: 'Huỷ mẻ', cancelText: 'Không' }))) return;

  // BƯỚC 1 — đọc giao dịch gốc TRƯỚC khi đụng vào bất cứ thứ gì. Đọc lỗi thì dừng
  // hẳn, chưa có gì thay đổi, nhân viên thử lại được.
  let txs;
  try {
    txs = await _loadBatchConsumptionTxPOS(b.id);
  } catch (err) {
    console.error('submitPrepCancel: không đọc được giao dịch gốc', err);
    toast('❌ Không đọc được dữ liệu trừ kho của lô — chưa huỷ, thử lại');
    return;
  }

  // BƯỚC 2 — GIÀNH lô bằng transaction trước khi hoàn. Hai tablet cùng bấm huỷ một
  // lô thì chỉ một bên qua được cửa này; nếu hoàn trước rồi mới đổi trạng thái thì
  // cả hai cùng hoàn và kho dư gấp đôi — sai nặng hơn nhiều so với việc huỷ hụt.
  // [v18] Kế hoạch huỷ (lý do, người, câu trả lời từng NL đã cân + phần cân lại) ghi CÙNG transaction —
  // app tắt/rớt mạng giữa lúc hoàn thì mẻ vẫn hiện "Hoàn tiếp" (cancelSettled:false), làm tiếp đúng kế hoạch.
  const cancelledAt = vnDate().toISOString();
  const plan = { reason, staffName: staffEmp.fullName, staffId: staffEmp.id,
    recon: rc ? rc.items.map(g => ({ itemId: g.itemId, itemName: g.itemName, unit: g.unit, answer: g.answer, taken: g.taken,
      returns: g.answer === 'da_tra' ? g.units.filter(x => !x.gone && x.returned > 0.005).map(x => ({ unitId: x.unitId, code: x.code, returned: x.returned })) : [] })) : [] };
  try {
    // [E4.6] Giành lô 'cooking' → 'cancelled' (transaction) — unit_engine.v1.js (prep.claimCancel).
    await UnitEngine.prep.claimCancel(b.id, { cancelledAt, reason, staffEmp, plan });
  } catch (err) {
    console.warn('submitPrepCancel: không giành được lô', err);
    toast('⚠️ ' + (err.message || err));
    openPrepBatchScreen();   // hàm này tự nạp lại danh sách lô
    return;
  }

  // BƯỚC 3 → 3.5 — tới đây lô đã chắc chắn là của mình.
  const note = `Hoàn kho do HUỶ MẺ ${b.prepName || ''}${b.prepCode ? ' (' + b.prepCode + ')' : ''} — ${reason}`;
  const reconDetail = rc ? { cancelReconAnswer: Object.fromEntries(rc.items.map(g => [g.itemId, g.answer])),
    cancelReconWeighed: rc.items.flatMap(g => g.units.map(x => ({ itemId: g.itemId, containerId: x.unitId, code: x.code, taken: x.taken, answer: g.answer,
      weighed: x.weighed, liveBefore: x.live, returned: (g.answer === 'da_tra' && !x.gone) ? x.returned : 0, gone: !!x.gone })).concat(
      g.blocked.map(x => ({ itemId: g.itemId, containerId: x.unitId, code: x.code, taken: x.taken, answer: g.answer, returned: 0, finished: true })))) } : null;
  const r = await _runPrepCancelSettle(b, { txs, plan, staffEmp, note, reason, retry: false, reconDetail });
  const { ok, failed, reconFail, reconTxt, atomicIds, atomicOk, atomicFailed } = r;

  const atomicMsg = atomicIds.length
    ? (atomicFailed ? ` — ${atomicFailed}/${atomicIds.length} tem đã quét CHƯA hoàn lại được` : `, ${atomicOk} tem đã quét cũng được hoàn lại`)
    : '';
  const conLai = r.allOk ? '' : ' · bấm "Hoàn tiếp" ở màn Nấu chế biến để làm nốt';
  if (rc) {
    _prepCancelRecon = null;
    const reconMsg = reconTxt.length ? ` · ${reconTxt.join(' · ')}` : '';
    if (failed || reconFail) toastAutoReport(`⚠️ Đã huỷ mẻ nhưng ${failed + reconFail} NL hoàn kho lỗi${reconMsg}${atomicMsg}${conLai}`, 'Huỷ mẻ: hoàn kho lỗi', { ref: String(Date.now()) });
    else toast(`✅ Đã huỷ mẻ${ok ? ` và hoàn ${ok} nguyên liệu về kho` : ''}${reconMsg}${atomicMsg}${conLai}`);
  } else if (failed) {
    toastAutoReport(`⚠️ Đã huỷ mẻ nhưng ${failed}/${ok + failed} nguyên liệu hoàn kho lỗi${atomicMsg}${conLai}`, 'Huỷ mẻ: hoàn kho lỗi', { ref: String(Date.now()) });
  } else if (ok) {
    toast(`✅ Đã huỷ mẻ và hoàn ${ok} nguyên liệu về kho${atomicMsg}${conLai}`);
  } else {
    toast(`✅ Đã huỷ mẻ (lô này không trừ nguyên liệu nào)${atomicMsg}${conLai}`);
  }
  openPrepBatchScreen();     // hàm này tự nạp lại danh sách lô
}
// ── js/posgieo/pos_prep.v2.js
async function _runPrepCancelSettle(b, o) {
  const { txs, plan, staffEmp, note, reason, retry } = o;
  let ok = 0, failed = 0;
  if (txs.length) {
    const results = await Promise.allSettled(txs.map(t =>
      UnitEngine.consume.reverseIngredient(t.itemId, t.qty, note, b.id, t.locDeducted, t.fifoAllocations, t.atomicScanned)
    ));
    failed = results.filter(x => x.status === 'rejected').length;
    ok = results.length - failed;
    if (failed) console.warn('[Huỷ mẻ] hoàn lỗi:', results.filter(x => x.status === 'rejected').map(f => f.reason));
    refreshFifoAlert().catch(() => {}); // huỷ mẻ có thể vừa "mở lại" phần tem chưa thật sự cạn
  }

  // [NL đã cân đối chiếu] từng NL: hoàn phần đã trả (cân lại) vào đúng mã, phần còn lại → HAO HỤT (engine).
  let reconOk = 0, reconFail = 0; const reconTxt = [];
  for (const g of ((plan && plan.recon) || [])) {
    try {
      const kq = await UnitEngine.prep.cancelSettleRecon(b.id, g.itemId, {
        answer: g.answer, staffEmp, batchName: b.prepName || '', reason, returns: g.returns || [], ...(retry ? { skipMissing: true } : {}) });
      reconOk++;
      const p = [];
      if (kq.returned > 0.005) p.push(`hoàn +${fmtPrepQty(kq.returned)} ${g.unit || ''}`);
      if (kq.lost > 0.005) p.push(`hao hụt ${fmtPrepQty(kq.lost)} ${g.unit || ''}`);
      if (kq.skipped && kq.skipped.length) p.push(`mã ${kq.skipped.join(', ')} không còn mở — tính hao hụt`);
      if (p.length) reconTxt.push(`${g.itemName || g.itemId} ${p.join(', ')}`);
    } catch (err) { reconFail++; console.warn('[Huỷ mẻ] xử lý NL đã cân lỗi', g.itemId, err); }
  }

  // Hoàn lại đúng những tem "cái" đã quét ở cổng quét bắt buộc lúc bắt đầu về 'sealed'. Số LƯỢNG nguyên liệu đã
  // được cộng lại ở bước trên, nhưng thiếu bước này thì CHÍNH CÁI TEM đã quét vẫn kẹt ở 'finished' (coi như đã
  // dùng hết) dù mẻ chưa từng thực sự được nấu.
  const atomicIds = Array.isArray(b.atomicScannedContainerIds) ? b.atomicScannedContainerIds : [];
  let atomicOk = 0, atomicFailed = 0;
  if (atomicIds.length) {
    const results = await Promise.allSettled(
      atomicIds.map(cid => UnitEngine.lifecycle.reverseAtomicFinish(cid, b.id, staffEmp, note))
    );
    results.forEach(x => { if (x.status === 'fulfilled' && x.value) atomicOk++; else atomicFailed++; });
  }

  const allOk = !failed && !reconFail && !atomicFailed;
  // Ghi lại kết quả hoàn lên chính lô — để Quản lý rà được lô nào hoàn hụt; cancelSettled quyết định "Hoàn tiếp".
  const reconDetail = o.reconDetail || ((plan && plan.recon && plan.recon.length)
    ? { cancelReconAnswer: Object.fromEntries(plan.recon.map(g => [g.itemId, g.answer])), cancelReconWeighed: b.cancelReconWeighed || [] } : null);
  try {
    await UnitEngine.prep.recordCancelResult(b.id, {   // [E4.6]
      cancelReversedCount: ok, cancelReverseFailedCount: failed,
      cancelAtomicRevertedCount: atomicOk, cancelAtomicRevertFailedCount: atomicFailed,
      ...(reconDetail ? { ...reconDetail, cancelReconReturnedCount: reconOk, cancelReconReturnFailedCount: reconFail } : {}),
      cancelSettled: allOk
    });
  } catch (err) { console.warn('submitPrepCancel: không ghi được kết quả hoàn', err); }
  return { ok, failed, reconOk, reconFail, reconTxt, atomicIds, atomicOk, atomicFailed, allOk };
}
// ── js/posgieo/pos_prep.v2.js
async function retryPrepCancelSettle(batchId) {
  if (_posSubmitBusy) { toast('⏳ Đang xử lý, vui lòng đợi giây lát...'); return; }
  _posSubmitBusy = true;
  const restoreBtn = setBtnBusy('prepCancelRetry_' + batchId, '⏳ Đang hoàn tiếp...');
  try {
    const doc = await fstore.collection('prep_batches_gieogieo').doc(batchId).get();
    const b = doc.exists ? { id: doc.id, ...doc.data() } : null;
    if (!b || b.status !== 'cancelled' || b.cancelSettled !== false) {
      toast('ℹ️ Mẻ này đã hoàn xong — đã tải lại');
      await loadPrepBatchesPOS(); renderPrepBatchForm();
      return;
    }
    const plan = b.cancelPlan || { recon: [] };
    const reason = plan.reason || b.cancelReason || '';
    const staffEmp = { id: plan.staffId || b.cancelledByEmployeeId || '', fullName: plan.staffName || b.cancelledBy || '' };
    let txs;
    try { txs = await _loadBatchConsumptionTxPOS(b.id); }
    catch (err) { toast('❌ Không đọc được dữ liệu trừ kho của lô — thử lại khi có mạng'); return; }
    const note = `Hoàn kho do HUỶ MẺ ${b.prepName || ''}${b.prepCode ? ' (' + b.prepCode + ')' : ''} — ${reason}`;
    const r = await _runPrepCancelSettle(b, { txs, plan, staffEmp, note, reason, retry: true });
    const conLoi = r.failed + r.reconFail + r.atomicFailed;
    toast(r.allOk ? `✅ Đã hoàn xong mẻ huỷ ${b.prepName || ''}${r.reconTxt.length ? ' · ' + r.reconTxt.join(' · ') : ''}`
      : `⚠️ Vẫn còn ${conLoi} bước chưa hoàn được — thử lại sau (có thể NL đang chờ cân ở mẻ khác)`);
    await loadPrepBatchesPOS(); renderPrepBatchForm();
  } catch (err) {
    console.error('retryPrepCancelSettle', err);
    toast('❌ Chưa hoàn tiếp được: ' + (err.message || err));
  } finally { _posSubmitBusy = false; restoreBtn(); }
}
// ── js/posgieo/pos_prep.v2.js
async function submitPrepFinish() {
  if (_posSubmitBusy) { toast('⏳ Đang xử lý, vui lòng đợi giây lát...'); return; }
  _posSubmitBusy = true;
  const restoreBtn = setBtnBusy('prepFinishBtn', '⏳ Đang lưu lô...');
  try { await _submitPrepFinishImpl(); } finally { _posSubmitBusy = false; restoreBtn(); }
}
// ── js/posgieo/pos_prep.v2.js
async function _submitPrepFinishImpl() {
  const b = PREP_BATCHES_CACHE_POS.find(x => x.id === _finishingBatchId);
  if (!b) { toast('⚠️ Không tìm thấy lô'); return; }
  const freshRecon=await fstore.collection('prep_batches_gieogieo').doc(b.id).get();
  if(Object.values((freshRecon.data()||{}).reconcileInputs||{}).some(r=>r.status!=='done')){
    toast('⚠️ NL còn chờ cân — chưa thể hoàn thành');return;
  }
  const qty = Number(document.getElementById('prepFinishQty').value) || 0;
  if (!(qty > 0)) { toast('⚠️ Chưa có số thu được — cân (hoặc đong) mẻ vừa nấu trước'); return; }
  const staffEmp = await resolveStaffPinAndCheckin('prepFinishStaff');
  if (!staffEmp) return;

  // Chụp lại bảng kê NGAY, trước mọi await: nhân viên có thể bấm mở bộ cân lần
  // nữa trong lúc đang chờ mạng, biến _prepFinishWeighLines thành của lần khác.
  const _weighLines = (_prepFinishWeighLines || []).slice(0);
  const p = PREP_ITEMS_CACHE_POS.find(x => x.id === b.prepId) || {};
  // Lệch quá lớn thì hỏi lại ĐÚNG MỘT lần — gõ nhầm 1 chữ số (199 thay vì 1995)
  // sẽ kéo lệch giá vốn của cả BTP đó, mà không ai phát hiện ra ngay.
  const ratio = Number(b.batchRatio) || 1;
  const sug = round2((Number(p.batchYield) || 0) * ratio);
  const lechPct = sug > 0 ? (qty - sug) / sug * 100 : 0;
  if (sug > 0 && Math.abs(lechPct) > PREP_FINISH_CONFIRM_PCT) {
    if (!(await posConfirm(
      `Công thức dự kiến ra ${fmtPrepQty(sug)} ${b.unit || ''} mà bạn nhập ${fmtPrepQty(qty)} ${b.unit || ''} (lệch ${lechPct > 0 ? '+' : ''}${lechPct.toFixed(0)}%).\n\nSố này sẽ được dùng để tính giá vốn. Đúng là số vừa cân chứ?`,
      { okText: 'Đúng, lưu', cancelText: 'Để nhập lại' }))) return;
  }
  const inputCost = prepBatchInputCostPOS(p, ratio, freshRecon.data());
  const finishedAt = vnDate().toISOString();
  const batchCode = await UnitEngine.codes.batchCode({ id: b.prepId, code: b.prepCode }, b.businessDate || posDateKey());
  const expiresAt = computePrepExpiry({ shelfLifeType: b.shelfLifeType, shelfLifeHours: b.shelfLifeHours }, finishedAt);

  try {
    // [E4.6] Giành lô (transaction), ghi PRODUCTION id cố định, cập nhật lô, đăng ký RT + hấp thụ
    // nợ, chốt tồn — unit_engine.v1.js (prep.finishBatch). Ở đây chỉ xử lý kết quả cho màn hình.
    const fin = await UnitEngine.prep.finishBatch(b, { qty, batchCode, expiresAt, inputCost, weighLines: _weighLines,
      staffEmp, sug, lechPct, finishedAt });
    if (fin.status === 'not_found') { toast('⚠️ Lô không tồn tại (có thể vừa bị xoá)'); return; }
    if (fin.status === 'taken') {
      toast('ℹ️ Lô này vừa được hoàn thành/xử lý ở máy khác rồi');
      openPrepBatchScreen();
      return;
    }
    if (fin.status === 'no_finish') { toast('❌ Lỗi nội bộ: thiếu dữ liệu hoàn thành, thử lại'); return; }
    _prepAfterFinishOK(b, fin.finish);
  } catch (err) {
    console.error('submitPrepFinish failed', err);
    toast('❌ Lỗi: ' + (err.code || err.message || err));
  }
}
// ── js/posgieo/pos_prep.v2.js
function _prepAfterFinishOK(b, finish) {
  // [TỐI ƯU] Trước đây gọi loadPrepBatchesPOS() — tải lại TOÀN BỘ lô từ Firestore
  // chỉ để đọc lại đúng 1 lô vừa ghi, cộng thêm ~1 lượt mạng vào chuỗi 4 lượt đã có
  // (PIN → sinh số lô → transaction → update lô) khiến nút đứng im tới ~3 giây.
  // Ta đã biết chính xác mọi field vừa ghi, nên cập nhật thẳng cache tại chỗ.
  Object.assign(b, {
    batchCode: finish.batchCode, qtyInitial: finish.qty, qtyRemaining: finish.qty,
    finishedAt: finish.finishedAt, expiresAt: finish.expiresAt, status: 'active',
    finishedBy: finish.staffFullName, finishedByEmployeeId: finish.staffEmployeeId
  });
  showPrepLabelCard(b.id);   // hiện thẻ tem để nhân viên chép tay
  // Tính lại giá vốn/yield thật của BTP — chạy nền, KHÔNG chặn nhân viên; lỗi ở
  // đây không ảnh hưởng lô vừa lưu.
  refreshPrepYieldStatsPOS(b.prepId).catch(err => console.warn('[Yield] cập nhật giá vốn lỗi:', err));
  // Đồng bộ lại nền cho chắc (lô do máy khác tạo...) — KHÔNG await, không chặn UI.
  loadPrepBatchesPOS().catch(err => console.warn('loadPrepBatchesPOS (nền) lỗi:', err));
  prepSugRefresh();   // mẻ vừa xong → tồn BTP đổi, tính lại gợi ý
}
// ── js/posgieo/pos_prep.v2.js
async function resumePrepFinish(batchId) {
  if (_posSubmitBusy) { toast('⏳ Đang xử lý, vui lòng đợi giây lát...'); return; }
  _posSubmitBusy = true;
  const restoreBtn = setBtnBusy('prepResume_' + batchId, '⏳ Đang lưu tiếp...');
  try {
    const doc = await fstore.collection('prep_batches_gieogieo').doc(batchId).get();
    const fresh = doc.exists ? { id: doc.id, ...doc.data() } : null;
    const pf = fresh && fresh._pendingFinish;
    if (!fresh || fresh.status !== 'finishing' || !pf) {
      toast('ℹ️ Lô này đã được xử lý ở máy khác — đã tải lại');
      await loadPrepBatchesPOS(); renderPrepBatchForm();
      return;
    }
    const fin = await UnitEngine.prep.finishBatch(fresh, {
      qty: pf.qty, batchCode: pf.batchCode, expiresAt: pf.expiresAt, inputCost: pf.inputCost,
      weighLines: pf.weighLines || [], finishedAt: pf.finishedAt,
      staffEmp: { id: pf.staffEmployeeId, fullName: pf.staffFullName },
      sug: Number(pf.declaredYieldTotal) || 0, lechPct: Number(pf.yieldVariancePct) || 0
    });
    if (fin.status !== 'ok') {
      toast('ℹ️ Lô này đã được xử lý ở máy khác — đã tải lại');
      await loadPrepBatchesPOS(); renderPrepBatchForm();
      return;
    }
    let b = PREP_BATCHES_CACHE_POS.find(x => x.id === batchId);
    if (!b) { b = fresh; PREP_BATCHES_CACHE_POS.push(b); }
    delete b._pendingFinish;
    toast('✅ Đã lưu xong lô ' + (fin.finish.batchCode || ''));
    _prepAfterFinishOK(b, fin.finish);
  } catch (err) {
    console.error('resumePrepFinish failed', err);
    toast('❌ Chưa lưu được: ' + (err.code || err.message || err) + ' — bấm "Tiếp tục lưu" lại');
  } finally { _posSubmitBusy = false; restoreBtn(); }
}
// ── js/posgieo/pos_prep.v2.js
async function submitPrepYieldEdit() {
  if (_posSubmitBusy) { toast('⏳ Đang xử lý, vui lòng đợi giây lát...'); return; }
  const pass = (document.getElementById('yieldEditPass')?.value || '').trim();
  const errEl = document.getElementById('yieldEditError');
  if (pass !== MANAGER_OVERRIDE_PIN) {
    if (errEl) errEl.style.display = 'block';
    return;
  }
  if (errEl) errEl.style.display = 'none';
  const newQty = Number(document.getElementById('yieldEditQty')?.value);
  if (!(newQty > 0)) { toast('⚠️ Nhập định lượng đúng, lớn hơn 0'); return; }
  const reason = (document.getElementById('yieldEditReason')?.value || '').trim();
  if (!reason) { toast('⚠️ Phải ghi rõ lý do sửa'); return; }
  const batchId = _yieldEditingBatchId;
  const b = PREP_BATCHES_CACHE_POS.find(x => x.id === batchId);
  if (!b) { toast('⚠️ Không tìm thấy lô'); return; }
  if (Math.abs(newQty - (Number(b.qtyInitial) || 0)) < 0.005) { toast('⚠️ Số mới trùng số cũ — không có gì để sửa'); return; }
  if (!(await posConfirm(
    `Sửa định lượng lô ${b.batchCode || ''} từ ${fmtPrepQty(b.qtyInitial)} thành ${fmtPrepQty(newQty)} ${b.unit || ''}?\n\nLý do: ${reason}`,
    { danger: true, okText: 'Lưu', cancelText: 'Không' }))) return;

  _posSubmitBusy = true;
  const restoreBtn = setBtnBusy('yieldEditSaveBtn', '⏳ Đang lưu...');
  try {
    await _applyPrepYieldEdit(batchId, newQty, reason, _yieldEditOpId);
    toast('✅ Đã sửa định lượng — nhớ in lại tem mới cho lô này');
    showPrepLabelCard(batchId);
  } catch (err) {
    console.error('submitPrepYieldEdit lỗi', err);
    toast('❌ Không lưu được: ' + (err.message || err));
  } finally { _posSubmitBusy = false; restoreBtn(); }
}
// ── js/posgieo/pos_prep.v2.js
async function _applyPrepYieldEdit(batchId, newQty, reason, opId) {
  // [E4.6] Bước 1–4 (đọc tươi lô, ghi RT, Firestore, suy tồn, dòng sổ ADJUSTMENT id cố định) nằm
  // trong unit_engine.v1.js (UnitEngine.prep.editYield). Ở đây chỉ còn phần của màn hình POS.
  const r = await UnitEngine.prep.editYield(batchId, newQty, reason, {
    opId, batchInputCost: (p, ratio) => prepBatchInputCostPOS(p, ratio)
  });
  // 5) Cập nhật cache tại chỗ — màn hình + tem in ngay sau đó phải phản ánh số mới.
  const b = PREP_BATCHES_CACHE_POS.find(x => x.id === batchId);
  if (b) {
    Object.assign(b, {
      qtyInitial: newQty, qtyRemaining: r.finalRemaining, unitBase: r.finalRemaining,
      actualCostPerUnit: r.newActualCostPerUnit, status: r.status
    });
  }

  // 6) Số cũ (sai) đã từng được tính vào trung bình yield/giá vốn lúc Hoàn thành —
  // tính lại với số đã sửa để giá vốn BTP không còn lệch theo sai số cũ.
  refreshPrepYieldStatsPOS(r.prepId).catch(() => {});
}
// ── js/posgieo/pos_prep.v2.js
async function submitPrepWaste() {
  if (_posSubmitBusy) { toast('⏳ Đang xử lý, vui lòng đợi giây lát...'); return; }
  _posSubmitBusy = true;
  try { await _submitPrepWasteImpl(); } finally { _posSubmitBusy = false; }
}
// ── js/posgieo/pos_prep.v2.js
async function _submitPrepWasteImpl() {
  const p = PREP_ITEMS_CACHE_POS.find(x => x.id === khoTxState.prepId);
  if (!p) { toast('⚠️ Chưa chọn bán thành phẩm'); return; }

  // Hai chế độ loại trừ nhau: còn lô thì huỷ THEO LÔ, không còn lô nào thì mới cho gõ tổng.
  const lines = pwReadLines(p.id);
  const coLo = pwBatchesFor(p.id).length > 0;
  const qty = lines.length ? lines.reduce((t, l) => t + l.qty, 0)
                           : (Number(document.getElementById('pwQty')?.value) || 0);
  if (coLo && !lines.length) { toast('⚠️ Chọn lô bị huỷ — bấm «Bỏ hết» hoặc cân phần huỷ của lô đó'); return; }
  if (qty <= 0) { toast('⚠️ Nhập số lượng huỷ'); return; }
  const qua = lines.find(l => l.qty > l.con + 0.001);
  if (qua) { toast(`⚠️ Lô ${qua.batchCode} chỉ còn ${fmtPrepQty(qua.con)} ${p.unit || ''}`); return; }

  const sel = document.getElementById('pwReasonSelect');
  let reason = '';
  if (sel && sel.value !== '__other__') {
    reason = (WASTE_REASONS_CACHE.find(r => r.id === sel.value) || {}).label || '';
  } else {
    reason = (document.getElementById('pwReason')?.value || '').trim();
  }
  if (!reason) { toast('⚠️ Chọn hoặc nhập lý do huỷ'); return; }

  const staffEmp = await resolveStaffPinAndCheckin('pwStaff');
  if (!staffEmp) return;

  const batchYield = Number(p.batchYield) || 0;
  const ratio = batchYield > 0 ? qty / batchYield : 0;
  const nameOf = id => (KHO_ITEMS_CACHE.find(x => x.id === id) || {}).name || '';
  const unitOf = id => (KHO_ITEMS_CACHE.find(x => x.id === id) || {}).unit || '';
  const costOf = id => Number((KHO_ITEMS_CACHE.find(x => x.id === id) || {}).costPerUnit) || 0;
  // Bảng quy đổi — chỉ để báo cáo, không sinh giao dịch kho nào.
  const ingredientBreakdown = (p.batchInputs || []).map(r => {
    const q = (Number(r.qty) || 0) * ratio;
    return { itemId: r.itemId, name: nameOf(r.itemId), unit: unitOf(r.itemId), qty: q, cost: q * costOf(r.itemId) };
  });
  const totalCost = qty * (Number(p.costPerUnit) || 0);

  try {
    // [E4.6] Trừ tồn + trừ đúng từng lô + dòng sổ WASTE (một transaction) + đồng bộ RT + chốt tồn
    // — unit_engine.v1.js (prep.discardByLots). Ở đây chỉ đọc form và báo kết quả.
    const kq = await UnitEngine.prep.discardByLots(p, { qty, lines, reason, totalCost, ingredientBreakdown,
      weighings: _pwWeighings, staffEmp });
    const moTa = lines.length === 1
      ? ` lô ${lines[0].batchCode}`
      : (lines.length > 1 ? ` ${lines.length} lô` : '');
    const ghi = kq ? kq.qty : qty;
    toast(!ghi ? 'Lô vừa bán hết — không còn gì để huỷ' : `✅ Đã ghi huỷ ${fmtPrepQty(ghi)} ${p.unit || ''}${moTa} — thiệt hại ${Math.round(totalCost * (qty ? ghi / qty : 0)).toLocaleString('vi-VN')}đ`);
    // Cache lô đang giữ số cũ; không nạp lại thì lần huỷ kế tiếp trong cùng phiên sẽ thấy
    // lô vẫn còn nguyên số. Chạy nền, không chặn.
    loadPrepBatchesPOS().catch(() => {});
    showScreen('khoScreen');
  } catch (err) {
    console.error('submitPrepWaste failed', err);
    toast('❌ Lỗi: ' + (err.code || err.message || err));
  }
}
// ── js/posgieo/pos_print_ui.v1.js
function posScanErrorText(err) {
  if (err === 'no-scanner') return 'Máy này không quét được — cần mở bằng app của quán (bản mới).';
  if (err === 'cancelled')  return 'Đã huỷ quét.';
  if (err === 'timeout')    return 'Máy quét không phản hồi — thử lại hoặc chọn mã bằng tay.';
  if (err === 'busy')       return 'Đang có một lượt quét khác.';
  return err || 'Không quét được.';
}
// ── js/posgieo/pos_receive.v2.js
async function poReceiveUploadPhotos(recordId) {
  if (!storageRef || !poReceiveState.photoFiles.length) return [];
  if (Array.isArray(poReceiveState.photoUrlsDone) &&
      poReceiveState.photoUrlsDone.length === poReceiveState.photoFiles.length) {
    return poReceiveState.photoUrlsDone;
  }
  const uploads = poReceiveState.photoFiles.map(async (file, i) => {
    try {
      const ref = storageRef.ref(`receiving_photos_gieogieo/${recordId}/${i}_${file.name || 'photo.jpg'}`);
      const snap = await ref.put(file);
      return await snap.ref.getDownloadURL();
    } catch (err) {
      console.warn('[Giai đoạn 5] Upload ảnh thất bại (bỏ qua, không chặn nhận hàng):', err);
      return null;
    }
  });
  const urls = (await Promise.all(uploads)).filter(Boolean);
  if (urls.length === poReceiveState.photoFiles.length) poReceiveState.photoUrlsDone = urls;
  return urls;
}
// ── js/posgieo/pos_receive.v2.js
async function poReceiveUpdatePODoc(poId, deltasByItemId, idemKey) {
  const poRef = fstore.collection('purchase_orders_gieogieo').doc(poId);
  await fstore.runTransaction(async (t) => {
    const doc = await t.get(poRef);
    if (!doc.exists) return; // PO có thể đã bị xoá — không chặn, chỉ bỏ qua cập nhật này
    const data = doc.data();
    const lines = (data.lines || []).map(l => {
      const d = deltasByItemId[l.itemId];
      if (!d) return l;
      // [BUG "nhận hàng cộng kho 2 lần khi retry" — FIX] Mỗi dòng chỉ cộng dồn theo ĐÚNG một
      // idemKey (1 phiếu nhận) một lần — bấm lại sau khi mạng chập chờn (server đã ghi thật,
      // client tưởng lỗi) sẽ gọi lại hàm này với CÙNG deltasByItemId, nếu không chặn ở đây thì
      // "đã nhận" trên PO sẽ bị cộng đúp dù kho/ledger đã tự chặn đúp ở tầng khác rồi.
      const applied = l.appliedReceiveRecordIds || [];
      if (idemKey && applied.includes(idemKey)) return l;
      return {
        ...l,
        receivedGoodBase: (Number(l.receivedGoodBase) || 0) + d.good,
        receivedDamagedBase: (Number(l.receivedDamagedBase) || 0) + d.damaged,
        wrongProduct: l.wrongProduct || d.wrongProduct,
        ...(idemKey ? { appliedReceiveRecordIds: [...applied, idemKey] } : {})
      };
    });
    const allReceived = lines.every(l => (Number(l.receivedGoodBase) || 0) >= (Number(l.qtyExpectedBase) || 0));
    const anyReceived = lines.some(l => (Number(l.receivedGoodBase) || 0) > 0);
    const status = allReceived ? 'received' : (anyReceived ? 'partial' : data.status);
    t.update(poRef, { lines, status, updatedAt: vnDate().toISOString() });
  });
}
// ── js/posgieo/pos_receive.v2.js
async function poReceiveMergeRecord(recordRef, o) {
  await fstore.runTransaction(async (t) => {
    const doc = await t.get(recordRef);
    const cu = doc.exists ? (doc.data() || {}) : null;
    const theoItem = new Map();
    ((cu && Array.isArray(cu.lines)) ? cu.lines : []).forEach(l => { if (l && l.itemId) theoItem.set(l.itemId, l); });
    (o.newLines || []).forEach(l => theoItem.set(l.itemId, Object.assign({}, theoItem.get(l.itemId) || {}, l)));
    const lines = Array.from(theoItem.values());
    const anhCu = (cu && Array.isArray(cu.photoUrls)) ? cu.photoUrls : [];
    const photoUrls = Array.from(new Set(anhCu.concat(o.photoUrls || [])));
    // Còn dòng chưa ghi được hay không tính theo TỔNG số dòng của phiếu so với số dòng đã ghi
    // trọn vẹn — không theo riêng lượt bấm này (lượt retry có thể chỉ chạy 1 dòng).
    const conThieu = lines.length < o.totalLines || (o.failedCount || 0) > 0;
    const payload = {
      poId: o.poId, supplier: o.supplier, lines,
      failedLines: o.failedLines || [],
      staff: o.staff, staffEmployeeId: o.staffEmployeeId, note: o.note, photoUrls,
      partial: conThieu,
      lineCountExpected: o.totalLines,
      createdAt: (cu && cu.createdAt) ? cu.createdAt : o.nowISO,
      businessDate: (cu && cu.businessDate) ? cu.businessDate : o.businessDate,
      updatedAt: o.nowISO, source: 'pos'
    };
    if (doc.exists) t.update(recordRef, payload); else t.set(recordRef, payload);
  });
}
// ── js/posgieo/pos_receive.v2.js
async function _submitPoReceiveImpl() {
  // Chụp lựa chọn NGAY LÚC BẤM, trước await kiểm tra nhân viên/ghi kho. Không giữ
  // tham chiếu dòng và quy cách có thể đổi giữa lúc chờ rồi đọc lại ở bước cuối.
  const lines = poReceiveState.lines.map(l => ({ ...l,
    packagingUnits: (l.packagingUnits || []).map(p => ({ ...p })) }));
  const receiptItems = new Map(lines.map(l => {
    const it = KHO_ITEMS_CACHE.find(x => x.id === l.itemId);
    return [l.itemId, it ? { ...it, packagingUnits: (it.packagingUnits || []).map(p => ({ ...p })) } : null];
  }));
  if (!lines.length) { toast('⚠️ Chưa có nguyên liệu nào'); return; }
  const staffEmp = await resolveStaffPinAndCheckin('poReceiveStaff');
  if (!staffEmp) return;
  const staff = staffEmp.fullName;
  const hasAnyQty = lines.some(l => l.wrongProduct || (Number(l.goodQty) || 0) > 0 || (Number(l.damagedQty) || 0) > 0);
  if (!hasAnyQty) { toast('⚠️ Nhập số lượng cho ít nhất 1 dòng'); return; }
  // [BUG#31 FIX] Chốt chặn cuối, fail-closed TRƯỚC mọi lệnh ghi: nếu vì lý do gì đó vẫn còn hai
  // dòng cùng nguyên liệu (trạng thái cũ còn trong RAM trước khi nạp bản này), thà không ghi còn
  // hơn ghi một phiếu mà kho chỉ cộng một nửa. Xem poReceiveAddFreeLine().
  const trung = lines.map(l => l.itemId).filter((id, i, a) => a.indexOf(id) !== i);
  if (trung.length) {
    const ten = (lines.find(l => l.itemId === trung[0]) || {}).name || trung[0];
    toast(`⚠️ "${ten}" có 2 dòng trong phiếu — gộp thành 1 dòng rồi ghi nhận (kho sẽ cộng thiếu nếu để trùng)`);
    return;
  }

  const generalNote = (document.getElementById('poReceiveNote').value || '').trim();
  // [BUG "nhận hàng cộng kho 2 lần khi retry" — FIX] Trước đây MỖI LẦN gọi hàm này đều sinh
  // recordRef/txRef MỚI hoàn toàn (`.doc()` ngẫu nhiên) — bấm "Ghi nhận" lại sau khi app timeout
  // (server đã commit RECEIVING thật, client chỉ mất gói ACK) tạo ra một phiếu nhận + ledger THỨ
  // HAI cho đúng lô hàng đó, cộng đúp tồn kho. Giờ sinh idemKey MỘT LẦN, giữ nguyên trong
  // poReceiveState xuyên suốt các lần bấm lại (chỉ mất khi mở lại màn hoặc khi đã ghi nhận XONG
  // HẲN) — mọi id downstream (recordRef, mỗi dòng ledger, mỗi tem) đều suy ra CỐ ĐỊNH từ idemKey
  // này, nên bấm lại chỉ là no-op an toàn cho phần đã ghi, và ghi thật cho phần còn thiếu.
  if (!poReceiveState.idemKey) {
    poReceiveState.idemKey = 'recv_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10);
  }
  const idemKey = poReceiveState.idemKey;
  const recordRef = fstore.collection('receiving_records_gieogieo').doc(idemKey);

  // Tính base qty từng dòng trước, dùng lại cho cả ledger tx lẫn doc receiving_records + cập nhật PO.
  let computed;
  try { computed = lines.map(poReceiveQuantities); }
  catch (err) { toast('⚠️ ' + err.message); return; }

  // [BUG#33 FIX] Bấm lại SAU KHI một dòng đã vào kho, nhưng với SỐ KHÁC.
  // Kịch bản: lượt 1 dòng A ghi 10 thành công, dòng B lỗi → giữ form để bấm lại; nhân viên phát
  // hiện dòng A gõ sai nên sửa 10 → 5 rồi bấm "Ghi nhận" lại. txId của A đã tồn tại nên
  // applyStockTransactionPOS no-op (kho vẫn 10 — ĐÚNG theo thiết kế chống cộng đúp), NHƯNG phiếu
  // nhận lại được ghi theo số MỚI là 5 ⇒ sổ kho nói 10, phiếu nói 5, không ai được cảnh báo.
  // Sửa số đã vào kho là việc của công cụ riêng (Quản lý ▸ Sửa phiếu nhận — nó sửa đồng thời tồn,
  // ledger, tem và đơn đặt hàng). Ở đây chặn lại và nói rõ, thay vì ghi ra một phiếu sai.
  const daGhi = poReceiveState.appliedLines || {};
  const lechSo = computed.filter(l => daGhi[l.itemId] &&
    (Math.abs((Number(daGhi[l.itemId].goodBase) || 0) - l.goodBase) > 1e-9 ||
     Math.abs((Number(daGhi[l.itemId].damagedBase) || 0) - l.damagedBase) > 1e-9));
  if (lechSo.length) {
    const l0 = lechSo[0], cu = daGhi[l0.itemId];
    toast(`⚠️ "${l0.name}" đã vào kho ${cu.goodBase} ${l0.unit || ''} ở lượt trước — không sửa được số ở đây. Trả lại đúng số cũ rồi ghi nhận, sau đó sửa bằng Quản lý ▸ Sửa phiếu nhận.`);
    return;
  }
  // [TEM = SỰ THẬT] Món dán tem theo đơn vị: tồn = tổng mã, mà mỗi mã là MỘT đơn vị đếm
  // (chai/hộp...). Nhận một lượng không chia hết thành đơn vị đếm (chọn nhầm "ml", gõ 2,5 hộp),
  // chưa khai quy cách, hoặc quá 60 tem thì createContainersForReceipt() sinh thiếu/không sinh
  // tem, còn RECEIVING đã cộng đủ — rồi recompute xoá phần không có mã, KHÔNG để lại vết nào.
  // "Bấm Ghi nhận lại" cũng không cứu được (làm tròn vẫn ra đúng số tem cũ). Chặn ngay ở đây,
  // khi chưa có gì được ghi. Dòng đã vào kho ở lượt trước thì bỏ qua (đã bị chốt ở trên).
  const temChan = computed.map(l => {
    if (daGhi[l.itemId] || !(l.goodBase > 0)) return null;
    const it = receiptItems.get(l.itemId);
    if (!it || it.stockManaged === false || it.trackingMode !== 'unit') return null;
    const isDiscrete = String(it.unit || '').trim().toLowerCase() === 'cái';
    const pk = (it.packagingUnits || []).find(p => p.name === it.countUnitName);
    if (!pk && !isDiscrete) return `"${l.name}" dán tem theo đơn vị nhưng chưa khai đơn vị đếm (quy cách) — báo Quản lý khai trước khi nhận`;
    const bq = pk && Number(pk.baseQty) > 0 ? Number(pk.baseQty) : 1;
    const dv = (pk && pk.name) || it.unit || 'đơn vị';
    const n = l.goodBase / bq;
    if (Math.abs(n - Math.round(n)) > 1e-6)
      return `"${l.name}": ${fmtPrepQty(l.goodBase)} ${l.unit || ''} không tròn số ${dv} (1 ${dv} = ${fmtPrepQty(bq)} ${l.unit || ''}) — mỗi ${dv} là một tem, nhập theo số ${dv} nguyên`;
    if (Math.round(n) > 60) return `"${l.name}": ${Math.round(n)} tem là bất thường — kiểm tra lại đơn vị nhập`;
    return null;
  }).filter(Boolean);
  if (temChan.length) { toast('⚠️ ' + temChan[0]); return; }

  // Đặt 1 thùng nhưng gõ 6 khi ô đang là Thùng: không âm thầm nhận gấp 6 lần.
  // Vẫn cho giao dư thực tế, nhưng phải đọc lại số/đơn vị rõ ràng trước khi ghi kho.
  const vuotDon = computed.filter(l => !daGhi[l.itemId] && l.qtyExpectedBase != null &&
    l.goodBase > Math.max(0, Number(l.qtyExpectedBase) - (Number(l.receivedGoodBase) || 0)) + 1e-6);
  if (vuotDon.length) {
    const detail = vuotDon.map(l => `${l.name}: đang nhận ${fmtPrepQty(l.goodQty)} ${l.receiveUnitName} (${fmtPrepQty(l.goodBase)} ${l.unit}). Đơn còn ${poLineQtyText(l, Math.max(0, Number(l.qtyExpectedBase) - (Number(l.receivedGoodBase) || 0)))}.`).join('\n');
    if (!(await posConfirm('Số lượng nhận vượt đơn đặt. Kiểm tra Bịch/Thùng trước khi tiếp tục.\n\n' + detail,
      { okText: 'Đúng, nhận hàng dư', cancelText: 'Sửa số lượng' }))) return;
  }

  try {
    const photoUrls = await poReceiveUploadPhotos(recordRef.id);

    const supplierNote = poReceiveState.supplier ? ` — ${poReceiveState.supplier}` : '';
    // [FIX] LỖI TRỪ KHO 2 LẦN: trước đây RECEIVING chỉ cộng `goodBase`, rồi WASTE
    // lại trừ `damagedBase` — nhưng số hư hỏng CHƯA TỪNG được cộng vào kho. Kết quả
    // tồn kho bị hụt đúng bằng số hư hỏng sau mỗi lần nhận hàng có hàng vỡ/hỏng
    // (nhập 100 chai, vỡ 10 → kho chỉ tăng 80 thay vì 90), và sai này tích luỹ dần.
    //
    // Cách đúng: NHẬN HẾT trước (good + damaged, vì hàng vỡ vẫn thực sự được giao
    // tới quán), rồi ghi WASTE trừ đi phần hỏng. Tồn kho ròng = goodBase (đúng), và
    // sổ kho vẫn còn đủ 2 vết để đối chiếu/khiếu nại nhà cung cấp.
    //
    // [BUG "nhận hàng tạo phiếu nhập giả khi ledger chỉ ghi một phần" — FIX] Trước đây TẤT CẢ
    // dòng chạy song song qua Promise.allSettled rồi bất kể dòng nào lỗi, code vẫn ghi
    // receiving_records/PO/tem cho ĐỦ MỌI dòng — phiếu nhận hiện "đã nhận" và tem đã sinh dù
    // currentStock của đúng dòng đó chưa hề tăng. Giờ theo dõi ĐÚNG TỪNG DÒNG có ghi kho trọn vẹn
    // hay không (cả RECEIVING lẫn WASTE của dòng đó, nếu có, đều phải thành công); chỉ dòng nào
    // trọn vẹn mới được đưa vào phiếu nhận/PO/sinh tem — dòng lỗi coi như CHƯA nhận, giữ nguyên
    // trong form để bấm "Ghi nhận" lại (idemKey cố định nên chỉ dòng lỗi mới thực sự ghi lại).
    const lineOutcomes = await Promise.all(computed.map(async (l) => {
      const receiveBase = l.goodBase + l.damagedBase;
      let ok = true;
      if (receiveBase > 0) {
        try {
          await UnitEngine.ledger.apply({
            itemId: l.itemId, type: 'RECEIVING', qty: receiveBase,
            note: `Nhận hàng${supplierNote}` + (l.damagedBase > 0 ? ` (gồm ${l.damagedBase} hư hỏng)` : '') + (l.note ? ` · ${l.note}` : ''),
            staff, staffEmployeeId: staffEmp.id, referenceId: recordRef.id,
            txId: `${idemKey}_${l.itemId}_RECEIVING`
          });
        } catch (err) { ok = false; console.warn('[Giai đoạn 5] RECEIVING lỗi', l.itemId, err); }
      }
      if (l.damagedBase > 0) {
        try {
          await UnitEngine.ledger.apply({
            itemId: l.itemId, type: 'WASTE', qty: -l.damagedBase,
            // locationId '__SOURCE__' → trừ ở KHO TỔNG, không trừ quầy pha và không
            // làm nhiễu cơ chế cảnh báo refill của quầy (xem applyStockTransactionPOS).
            locationId: '__SOURCE__',
            note: `Hư hỏng khi nhận hàng${supplierNote}` + (l.note ? ` · ${l.note}` : ''),
            staff, staffEmployeeId: staffEmp.id, referenceId: recordRef.id,
            txId: `${idemKey}_${l.itemId}_WASTE`
          });
        } catch (err) { ok = false; console.warn('[Giai đoạn 5] WASTE (hư hỏng) lỗi', l.itemId, err); }
      }
      return { l, ok };
    }));
    const succeeded = lineOutcomes.filter(r => r.ok).map(r => r.l);
    const failedCount = lineOutcomes.length - succeeded.length;
    // [BUG#33 FIX] Ghi lại CHỮ KÝ SỐ LƯỢNG của những dòng đã thật sự vào ledger ở lượt này —
    // chốt chặn ở đầu hàm dựa vào đây để lượt bấm lại không được đổi số của dòng đã vào kho.
    poReceiveState.appliedLines = poReceiveState.appliedLines || {};
    lineOutcomes.forEach(r => {
      if (!r.ok) return;
      if (!(r.l.goodBase + r.l.damagedBase > 0)) return;   // dòng "sai sản phẩm" không ghi ledger
      if (!poReceiveState.appliedLines[r.l.itemId]) {
        poReceiveState.appliedLines[r.l.itemId] = { goodBase: r.l.goodBase, damagedBase: r.l.damagedBase };
      }
    });

    if (succeeded.length) {
      await poReceiveMergeRecord(recordRef, {
        poId: poReceiveState.poId || null,
        supplier: poReceiveState.supplier || '',
        newLines: succeeded.map(l => ({
          itemId: l.itemId, name: l.name, unit: l.unit,
          qtyExpectedBase: l.qtyExpectedBase != null ? l.qtyExpectedBase : null,
          qtyGoodBase: l.goodBase, qtyDamagedBase: l.damagedBase,
          receiveUnitName: l.receiveUnitName, receiveUnitFactor: l.unitFactor,
          qtyGoodReceived: Number(l.goodQty), qtyDamagedReceived: Number(l.damagedQty),
          wrongProduct: !!l.wrongProduct, note: l.note || '', status: 'completed'
        })),
        failedLines: lineOutcomes.filter(r => !r.ok).map(r => ({
          itemId: r.l.itemId, name: r.l.name, unit: r.l.unit,
          qtyGoodBase: r.l.goodBase, qtyDamagedBase: r.l.damagedBase,
          wrongProduct: !!r.l.wrongProduct, status: 'failed'
        })),
        staff, staffEmployeeId: staffEmp.id, note: generalNote, photoUrls,
        failedCount, totalLines: computed.length,
        businessDate: posDateKey(), nowISO: vnDate().toISOString()
      });
    }

    // [BUG#32 FIX] Lỗi cập nhật PO KHÔNG còn bị nuốt. Trước đây `.catch(console.warn)`: kho đúng,
    // phiếu nhận đúng, nhưng đơn đặt hàng vẫn đứng nguyên "chưa nhận"/số cũ — nhân viên thấy
    // "✅ Đã ghi nhận hàng" và không ai biết là đối chiếu đặt/nhận đã sai, không cảnh báo, không
    // có gì chạy lại (đúng cùng lỗ hổng với #25 bên Management). Nay: ghi cảnh báo durable cho
    // Quản lý + GIỮ NGUYÊN poReceiveState (idemKey cố định) và dừng lại ở form để nhân viên bấm
    // "Ghi nhận" lại — lượt sau ledger/phiếu tự no-op, chỉ bước PO thực sự chạy lại
    // (poReceiveUpdatePODoc idempotent theo appliedReceiveRecordIds nên không cộng đúp).
    let poSyncFailed = null;
    if (poReceiveState.poId && succeeded.length) {
      const deltas = {};
      succeeded.forEach(l => {
        // Cộng dồn theo itemId thay vì gán đè — phòng trường hợp có hai dòng cùng nguyên liệu
        // lọt qua được (xem chốt chặn ở đầu hàm, BUG#31).
        const d = deltas[l.itemId] || { good: 0, damaged: 0, wrongProduct: false };
        deltas[l.itemId] = { good: d.good + l.goodBase, damaged: d.damaged + l.damagedBase,
                             wrongProduct: d.wrongProduct || !!l.wrongProduct };
      });
      try {
        await poReceiveUpdatePODoc(poReceiveState.poId, deltas, idemKey);
      } catch (err) {
        poSyncFailed = err;
        console.error('[Giai đoạn 5] Cập nhật PO thất bại:', err);
        fstore.collection('alerts_gieogieo').doc('po_receive_sync_failed_' + idemKey).set({
          type: 'po_receive_sync_failed', severity: 'danger', status: 'new',
          title: 'Đã nhận hàng nhưng chưa cập nhật được đơn đặt hàng',
          note: `Phiếu nhận ${idemKey} (đơn ${poReceiveState.poId}): kho và phiếu nhận đã ghi đúng, nhưng số "đã nhận" trên đơn đặt hàng CHƯA được cập nhật (${(err && (err.message || err)) || 'lỗi không rõ'}). Nhân viên bấm "Ghi nhận" lại là hệ thống tự chạy nốt bước này (không cộng đúp); nếu không, đối soát tay trên tab Đặt hàng.`,
          poId: poReceiveState.poId, recordId: idemKey, at: vnDate().toISOString()
        }, { merge: true }).catch(() => {});
      }
    }

    // [NEW] Sinh mã + tem cho hàng có theo dõi theo đơn vị. Chạy SAU khi phiếu nhận đã ghi
    // xong: nhập hàng là việc chính, sinh tem là việc phụ — hỏng phần tem tuyệt đối không
    // được làm hỏng phiếu nhập đã vào sổ.
    //
    // Chỉ tính hàng LÀNH (goodBase) của những dòng đã ghi kho trọn vẹn. Hàng vỡ lúc nhận đã bị
    // ghi WASTE trừ đi ngay, dán tem cho nó là tạo ra những mã không bao giờ được mở, kẹt vĩnh
    // viễn ở "chờ dán".
    let containers = [];
    try {
      for (const l of succeeded) {
        if (!(l.goodBase > 0)) continue;
        const it = receiptItems.get(l.itemId);
        if (!it) continue;
        const made = await UnitEngine.lifecycle.createFromReceipt({
          item: it, qtyBase: l.goodBase, staff, staffEmployeeId: staffEmp.id, refId: recordRef.id,
          idPrefix: `${idemKey}_ctn_${l.itemId}`
        });
        containers = containers.concat(made);
      }
    } catch (err) {
      console.error('[tem kho] sinh mã sau nhận hàng lỗi', err);
      toast('⚠️ Đã nhận hàng nhưng sinh tem lỗi — vào Kho ▸ Tem chờ dán để sinh lại');
    }
    // [TEM = SỰ THẬT] RECEIVING cộng tạm currentStock trước khi có tem — sinh tem xong thì
    // chốt lại theo tổng mã (tem sinh thiếu thì tồn thiếu đúng phần đó, bấm Ghi nhận lại để
    // sinh nốt — idPrefix cố định nên không sinh trùng).
    for (const l of succeeded) {
      const it = receiptItems.get(l.itemId);
      if (UnitEngine.classify.isTemTracked(it)) await UnitEngine.stock.recompute(l.itemId, STOCK_CONTAINERS_COLL).catch(() => {});
    }
    // [MỚI — đóng vòng "phiếu nhận ↔ tem"] Tem đã có receiveRefId trỏ NGƯỢC về phiếu nhận, nhưng
    // chiều XUÔI (từ phiếu nhận xem được đã sinh những tem nào) trước giờ không có — phải quét
    // toàn bộ container theo receiveRefId mới ra được danh sách. Lưu thẳng containerIds lên chính
    // phiếu nhận, arrayUnion để bấm "Ghi nhận" lại (idemKey cố định, xem BUG#31/33 ở trên) chỉ
    // cộng thêm tem của phần vừa sinh mới, không ghi đè danh sách cũ. Best-effort — tem là việc
    // phụ, lỗi ở đây không được lùi phiếu nhận đã ghi xong.
    if (containers.length) {
      recordRef.update({ containerIds: firebase.firestore.FieldValue.arrayUnion(...containers.map(c => c.id)) })
        .catch(err => console.warn('[tem kho] ghi containerIds lên phiếu nhận lỗi', err));
    }

    if (poSyncFailed) {
      // [BUG#32 FIX] Giữ nguyên state để bấm lại chạy nốt bước PO — xem chú thích ở trên.
      toast('⚠️ Đã ghi kho + phiếu nhận nhưng CHƯA cập nhật được đơn đặt hàng — bấm "Ghi nhận" lại để chạy nốt (không cộng đúp)');
      renderPoReceiveForm();
      return;
    }

    if (failedCount > 0) {
      // KHÔNG xoá poReceiveState/idemKey — giữ nguyên để nhân viên bấm "Ghi nhận" lại đúng chỗ
      // vừa lỗi. Dòng đã ghi trọn vẹn ở lượt này sẽ tự no-op ở lượt sau (txId/idPrefix cố định),
      // không ghi đúp; chỉ dòng lỗi mới thực sự chạy lại.
      toast(`⚠️ Đã ghi ${succeeded.length}/${computed.length} dòng — bấm "Ghi nhận" lại để thử lại ${failedCount} dòng còn lỗi`);
      renderPoReceiveForm();
      return;
    }

    toast('✅ Đã ghi nhận hàng');
    // Có tem cần dán thì đưa thẳng sang màn in, đừng bắt nhân viên tự nhớ vào tìm.
    if (containers.length) {
      _stockLabelQueue = containers;
      openStockLabelScreen();
      poReceiveState = { poId: null, supplier: '', lines: [], photoFiles: [], idemKey: null };
      KHO_ITEMS_CACHE = [];
      return;
    }
    poReceiveState = { poId: null, supplier: '', lines: [], photoFiles: [], idemKey: null };
    KHO_ITEMS_CACHE = [];
    showScreen('khoScreen');
    loadKhoScreen();
  } catch (err) {
    console.error('submitPoReceive failed', err);
    toast('❌ Lỗi: ' + (err.code || err.message || err));
  }
}
// ── js/posgieo/pos_shift.v1.js
var EMPLOYEES_CACHE_POS = [];
// ── js/posgieo/pos_shift.v1.js
function switchSignerPOS(fieldId) {
  _pinFieldForceAsk[fieldId] = true;
  const box = document.getElementById(fieldId + 'Box');
  if (box) {
    box.outerHTML = renderPinInput(fieldId, box.dataset.label || undefined);
    const inp = document.getElementById(fieldId + 'Pin');
    if (inp && inp.type !== 'hidden') inp.focus();
  }
}
// ── js/posgieo/pos_shift.v1.js
function posDateKey(d) {
  d = vnDate(d || Date.now());
  const p = x => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
// ── js/posgieo/pos_stock_units.v1.js
function chanMaTrung(c) {
  if (!c || !c._trungMa) return false;
  toastAutoReport('⛔ Mã ' + c.code + ' đang trùng trên ' + c.soChai + ' phần — chọn tay đúng thứ đang cầm', 'Mã tem bị trùng — cần cấp lại mã', { ref: c.code || '', itemName: c.itemName || '' });
  return true;
}
// ── js/posgieo/pos_stock_units.v1.js
var prepReconOpeningContext = null;
// ── js/posgieo/pos_stock_units.v1.js
async function prepReconStockBatch(itemId) {
  const lock=await fstore.collection(PREP_RECON_LOCK_COLL).doc(itemId).get();
  if(!lock.exists)return null;
  const batchId=lock.data().batchId;
  const batch=await fstore.collection('prep_batches_gieogieo').doc(batchId).get();
  const row=batch.data()?.reconcileInputs?.[itemId];
  if(!batch.exists||batch.data().status!=='cooking'||!row||row.status!=='pending')
    throw new Error('Nguyên liệu đang khóa để đối chiếu — mở mẻ đang nấu để tiếp tục');
  return batchId;
}
// ── js/posgieo/pos_stock_units.v1.js
async function submitOpenContainer(id, isOverride) {
  if (_posSubmitBusy) { toast('⏳ Đang xử lý...'); return; }
  _posSubmitBusy = true;
  try {
    let overrideReason = '';
    if (isOverride) {
      const reasonEl = document.getElementById('openOverrideReason');
      overrideReason = (reasonEl && reasonEl.value.trim()) || '';
      if (!overrideReason) { toast('⚠️ Cần ghi rõ lý do mới mở được bao thứ 2'); return; }
    }
    // [Khoá NL đang chờ cân] NL của mẻ đang nấu chưa cân xong: mở mã mới CHỈ làm từ màn Đối chiếu NL của mẻ
    // (có prepReconOpeningContext) — kiểm ngay từ đầu, trước khi bắt nhập PIN.
    {
      const pre = await fstore.collection(STOCK_CONTAINERS_COLL).doc(id).get();
      if (pre.exists) {
        const lk = await fstore.collection('prep_ingredient_locks_gieogieo').doc(pre.data().itemId).get();
        if (lk.exists && !(prepReconOpeningContext && prepReconOpeningContext.itemId === pre.data().itemId)) {
          toast('⛔ Nguyên liệu này đang chờ cân cho mẻ chế biến — mở mã mới ở màn "Đối chiếu NL" của mẻ (Chế biến ▸ mẻ đang nấu), không mở ở tab Kho.'); closeStockScanSheet(); return;
        }
      }
    }
    const staffEmp = await resolveStaffPinAndCheckin('openCtStaff');
    if (!staffEmp) return;
    const ref = fstore.collection(STOCK_CONTAINERS_COLL).doc(id);
    const doc = await ref.get();
    if (!doc.exists) { toast('❌ Không tìm thấy mã này'); return; }
    const c = doc.data();
    const lockDoc=await fstore.collection('prep_ingredient_locks_gieogieo').doc(c.itemId).get();
    if(prepReconOpeningContext && prepReconOpeningContext.itemId===c.itemId){
      const batchDoc=await fstore.collection('prep_batches_gieogieo').doc(prepReconOpeningContext.batchId).get();
      const batch=batchDoc.data(),row=batch&&batch.reconcileInputs&&batch.reconcileInputs[c.itemId];
      if(!batchDoc.exists||batch.status!=='cooking'||!row||row.status!=='pending'
          ||!lockDoc.exists||lockDoc.data().batchId!==prepReconOpeningContext.batchId)
        throw new Error('Mẻ đã chốt hoặc không còn giữ khóa nguyên liệu — tải lại mẻ trước khi mở mã');
    }
    const activePrepBatch=lockDoc.exists ? await prepReconStockBatch(c.itemId) : null;
    if(lockDoc.exists && !activePrepBatch){toast('⚠️ NL đang chờ đối chiếu — mở lại mẻ');return;}
    // Đọc lại trạng thái ngay trước khi ghi: hai máy cùng quét một chai thì máy sau phải
    // biết chai đã được mở rồi, chứ không ghi đè ngày mở của máy trước.
    if (c.status !== 'sealed') { toast('ℹ️ ' + (c.code || '') + ' không còn nguyên seal'); closeStockScanSheet(); _refreshStockUseListIfActive(); return; }
    if(prepReconOpeningContext?.exhaustedId && activePrepBatch===prepReconOpeningContext.batchId){
      const oldRef=fstore.collection(STOCK_CONTAINERS_COLL).doc(prepReconOpeningContext.exhaustedId);
      const oldDoc=await oldRef.get(),old=oldDoc.data();
      if(!oldDoc.exists||old.itemId!==c.itemId)throw new Error('Không tìm thấy mã cũ cần báo hết');
      if(old.status==='open')await UnitEngine.lifecycle.finish(oldRef.id,old,staffEmp,'prep_reconcile',false,
        oldRef,activePrepBatch,true);
      else if(old.status!=='finished'||old.prepReconPendingBatchId!==activePrepBatch)
        throw new Error('Mã cũ đã đổi trạng thái — mở lại đối chiếu mẻ');
    }

    // [MỚI] Chốt chặn thật của khoá "1 nguyên liệu = 1 bao đang mở" — đọc tươi ngay trước
    // khi ghi (khác với gợi ý hiển thị ở openConfirmOpenSheet() dựa vào cache). Bỏ qua nếu
    // đã có lý do override hợp lệ ở trên. Lỗi đọc (mất mạng...) thì cho qua, không chặn bán
    // hàng/vận hành vì lỗi hạ tầng.
    if (!isOverride) {
      let dangMoKhac = null;
      try {
        dangMoKhac = await fstore.collection(STOCK_CONTAINERS_COLL)
          .where('itemId', '==', c.itemId).where('status', '==', 'open').get();
      } catch (err) { console.warn('[khoá 1 bao mở] không kiểm tra được, cho qua', err); }
      let blockingDocs = (dangMoKhac && !dangMoKhac.empty) ? dangMoKhac.docs : [];
      // [UNIT ENGINE v2] Bao đã CẠN (unitBase<=0, đang chờ carry-forward hấp thụ nợ khi mở
      // bao mới) không phải "2 bao cùng mở thật" — đó chính xác là luồng bình thường của
      // engine mới (hết mà chưa kịp quét báo hết thì mở luôn bao kế tiếp). Đọc RT (nguồn thật
      // của phần đang mở) để lọc đúng những bao THẬT SỰ còn hàng ra khỏi khoá này.
      if (blockingDocs.length) {
        try {
          const liveSnap = await UnitEngine.units.ref(c.itemId).once('value');
          const live = liveSnap.val() || {};
          blockingDocs = blockingDocs.filter(d => {
            const base = (live[d.id] && typeof live[d.id].unitBase === 'number')
              ? live[d.id].unitBase : Number(d.data().unitBase);
            return !(isFinite(base) && base <= 0); // base<=0 → đã cạn, không chặn
          });
        } catch (err) { console.warn('[UnitEngine] không đọc được RT để lọc khoá mở bao, dùng nguyên danh sách', err); }
      }
      if (blockingDocs.length) {
        const otherCodes = blockingDocs.map(d => d.data().code || '—').join(', ');
        toast('⛔ ' + (c.itemName || 'Nguyên liệu này') + ' đang có bao mở: ' + otherCodes + ' — báo hết bao đó trước, hoặc quét lại và chọn "Vẫn mở" kèm lý do');
        closeStockScanSheet();
        _refreshStockUseListIfActive();
        return;
      }
    }

    // [RACE FIX] Trước đây get() rồi update() RIÊNG — 2 máy cùng quét 1 mã lúc còn 'sealed'
    // đều đọc thấy 'sealed' và CẢ HAI đều ghi 'open' thành công, rồi cả hai đều gọi
    // unitEngineOnOpen() cho CÙNG containerId (unitEngineOnOpen đã tự vá thành idempotent ở
    // trên, không còn mất số nếu bị gọi 2 lần — nhưng bản thân việc claim sealed→open vẫn nên
    // atomic để đúng ngữ nghĩa). Gộp đọc+kiểm tra+ghi vào 1 transaction Firestore: chỉ đúng 1
    // máy "thắng" claim này, máy còn lại thấy status không còn 'sealed' ngay trong transaction
    // và tự dừng sạch, không ghi gì cả.
    const nowISO = vnDate().toISOString();
    // [TEM MỞ] Nguyên liệu dùng thẳng không qua chế biến (topping đóng gói sẵn...) mà bao bì
    // gốc mang mã tem sẽ bị vứt ngay khi mở — cấu hình ở tab Nguyên liệu (quanlygieo.html).
    // Ghi cờ "cần in tem mở" NGAY TRONG transaction claim, cùng lúc với status:'open': nếu
    // tách thành một lượt ghi riêng sau đó, lượt ghi đó có thể trượt (mất mạng, đóng app giữa
    // chừng) và để lại một chai đã mở nhưng vĩnh viễn không lọt vào hàng chờ dán tem mở.
    // Đọc tươi cờ này từ doc nguyên liệu, không dựa vào KHO_ITEMS_CACHE: cache chỉ được nạp
    // khi đã vào màn Kho (quét mở từ màn Nấu chế biến có thể chưa có) và không biết Quản lý
    // vừa bật cờ — cache trống/cũ là tem mở bị bỏ qua mà không ai hay.
    let itemCfg = KHO_ITEMS_CACHE.find(x => x.id === c.itemId);
    try {
      const itemDoc = await fstore.collection('inventory_items_gieogieo').doc(c.itemId).get();
      if (itemDoc.exists) itemCfg = { id: itemDoc.id, ...itemDoc.data() };
    } catch (err) { console.warn('[tem mở] đọc cấu hình nguyên liệu lỗi, dùng cache', err); }
    const canPrintOpenLabel = !!(itemCfg && itemCfg.printOpenLabel);
    // [E4.2] Claim sealed→open (transaction) + đăng ký RT/hấp thụ nợ + chốt tồn nằm trong
    // unit_engine.v1.js (lifecycle.openSealed). Ở đây chỉ xử lý kết quả cho màn hình.
    const opened = await UnitEngine.lifecycle.openSealed(id, c, { nowISO, staffEmp, isOverride, overrideReason, canPrintOpenLabel });
    if (opened === 'not_found') { toast('❌ Không tìm thấy mã này'); return; }
    if (opened === 'taken') {
      toast('ℹ️ ' + (c.code || '') + ' vừa được mở ở máy khác rồi');
      closeStockScanSheet();
      _refreshStockUseListIfActive();
      return;
    }
    fifoOlderSealedHint(id, c).catch(() => {});
    if(activePrepBatch) await UnitEngine.prep.reconAttachOpenUnit(activePrepBatch,c.itemId,id)
      .catch(err=>toast('⚠️ Đã mở mã nhưng chưa ghi được vào mẻ — mở màn đối chiếu để thử lại: '+(err.message||err)));
    const reconOpening=prepReconOpeningContext;
    prepReconOpeningContext=null;
    toast('✅ Đã mở ' + (c.code || ''));
    if (canPrintOpenLabel) {
      openOpenLabelPrintSheet({ id, code: c.code, itemName: c.itemName, unit: c.unit, openedAt: nowISO, openedBy: staffEmp.fullName });
    } else {
      closeStockScanSheet();
    }
    _refreshStockUseListIfActive();
    if(reconOpening)openPrepReconForm(reconOpening.batchId,reconOpening.itemId);
  } catch (err) {
    console.error('submitOpenContainer lỗi', err);
    toast('❌ Không lưu được: ' + (err.message || err));
  } finally { _posSubmitBusy = false; }
}
// ── js/posgieo/pos_stock_units.v1.js
async function scanToFinishContainerForItem(expectedItemId) {
  if (typeof posScan !== 'function') { toast('⚠️ Máy này chưa quét được'); return; }
  const r = await posScan();
  if (!r.ok) {
    if (r.error !== 'cancelled') toast('⚠️ ' + posScanErrorText(r.error));
    return;
  }
  const c = await UnitEngine.codes.find(r.code);
  if (chanMaTrung(c)) return;
  if (!c) { toast('❌ Không có mã ' + r.code + ' trong hệ thống'); return; }
  if (expectedItemId && c.itemId !== expectedItemId) {
    const expectedName = (KHO_ITEMS_CACHE.find(x => x.id === expectedItemId) || {}).name || '';
    toast('⚠️ Mã này là "' + (c.itemName || '') + '", không phải "' + expectedName + '" — quét đúng mã của nguyên liệu vừa mở');
    return;
  }
  if (c.status === 'voided')   { toast('⛔ ' + c.code + ' đã bị huỷ (phiếu nhận ghi thừa) — bóc tem này bỏ đi, đừng dùng'); return; }
  if (c.status === 'lost')     { toast('⚠️ ' + c.code + ' đang ở trạng thái "báo mất" — dùng nút "Quét mã hàng tìm lại được" ở Kiểm kê để phục hồi'); return; }
  if (c.status === 'sealed' && !isAtomicUnitContainer(c)) { toast('ℹ️ ' + c.code + ' còn nguyên seal — mở trước đã'); return; }
  if (c.status === 'discard_pending') { toast('⏳ Mã ' + c.code + ' đang báo hủy — vào Hao hụt nguyên liệu, quét lại để hoàn tất'); return; }
  if (c.status === 'finished') { toast(c.finishReason === 'discarded' ? 'ℹ️ Mã ' + c.code + ' đã báo hủy, không báo hết lần nữa' : 'ℹ️ ' + c.code + ' đã báo hết trước đó'); return; }
  // Gọi từ màn Chế biến (#prepBatchScreen) — openConfirmFinishSheet() vẽ vào sheet nổi
  // dùng chung (#stockScanSheetOverlay), không phải #stockUseBody nữa, nên KHÔNG cần
  // chuyển sang màn Kho mới thấy được sheet. TRƯỚC ĐÂY có gọi showScreen('stockUseScreen')
  // ở đây — đúng là sheet hiện ra được, nhưng đẩy nhân viên rời khỏi màn Chế biến đang
  // làm dở, quét xong phải tự bấm quay lại — đúng thứ bị phàn nàn là "mắc công chuyển về
  // tab cũ rất mệt".
  openConfirmFinishSheet(c, true);
}
// ── js/posgieo/pos_stock_units.v1.js
async function submitFinishContainer(id, daQuet) {
  if (_posSubmitBusy) { toast('⏳ Đang xử lý...'); return; }
  _posSubmitBusy = true;
  try {
    const staffEmp = await resolveStaffPinAndCheckin('finishCtStaff');
    if (!staffEmp) return;
    const lyDoEl = document.querySelector('input[name="finishReason"]:checked');
    const lyDo = daQuet ? 'scanned' : (lyDoEl ? lyDoEl.value : 'khong_ro');

    const ref = fstore.collection(STOCK_CONTAINERS_COLL).doc(id);
    const doc = await ref.get();
    if (!doc.exists) { toast('❌ Không tìm thấy mã này'); return; }
    const c = doc.data();
    // v19: sổ/mã đã chốt nhưng lượt dọn marker RT có thể lỗi. Cho engine tiếp tục
    // hoặc no-op nếu đã xong; không chặn retry chỉ vì status đã là finished.
    if (c.status === 'finished' && !isAtomicUnitContainer(c)) {
      await UnitEngine.lifecycle.finish(id, c, staffEmp, lyDo, daQuet, ref);
      return;
    }
    const activePrepBatch=await prepReconStockBatch(c.itemId);
    if(activePrepBatch){toast('⛔ Nguyên liệu này đang chờ cân cho mẻ chế biến — báo hết mã ở màn "Đối chiếu NL" của mẻ (Chế biến ▸ mẻ đang nấu), không báo hết ở tab Kho.');closeStockScanSheet();return;}
    await UnitEngine.prep.reconAssertFree(c.itemId,activePrepBatch);
    const laDonViNguyen = isAtomicUnitContainer(c);
    // Đơn vị nguyên (cái rời) cho phép chốt thẳng từ 'sealed' (mở+dùng hết gộp
    // một lượt quét) — mọi loại khác vẫn phải qua 'open' trước như cũ.
    if (c.status !== 'open' && !(c.status === 'sealed' && laDonViNguyen)) {
      toast('ℹ️ ' + (c.code || '') + ' không ở trạng thái đang mở'); closeStockScanSheet(); _refreshStockUseListIfActive(); return;
    }

    // Đơn vị nguyên: không có khái niệm "còn thừa một phần" như chai đo được
    // dung tích còn lại — dùng là dùng hết trọn cái, nên KHÔNG chạy phép trừ
    // tồn sổ/tồn lịch sử/chai nguyên bên dưới (phép trừ đó chỉ có nghĩa với
    // hàng đo ml/g). Luôn chốt wasteBase=0, không cần Quản lý xem lại.
    if (laDonViNguyen) {
      await UnitEngine.lifecycle.finishAtomic(ref, c, staffEmp, lyDo, daQuet);
      toast('✅ Đã chốt ' + (c.code || ''));
      refreshFifoAlert().catch(() => {}); // gỡ khỏi pill "cần xác nhận đã hết" nếu có
      closeStockScanSheet();
      _refreshStockUseListIfActive();
      return;
    }

    const remaining=await finishContainerRemaining(id,c);
    if(remaining>0.005 && !document.getElementById('finishPositiveWasteAck')?.checked){
      toast('⚠️ Mã '+(c.code||'')+' còn '+fmtPrepQty(remaining)+' '+(c.unit||'')+'. Xác nhận gói đã hết trước khi báo hết.');
      return;
    }
    // [UNIT ENGINE v2] unitBase đã LÀ số dư thật của đúng tem này (đồng bộ liên tục qua RT
    // mỗi lượt bán) — tính waste thẳng từ đó, không cần tái dựng qua tồn sổ/tồn lịch sử/chai
    // nguyên nào cả.
    await UnitEngine.lifecycle.finish(id, c, staffEmp, lyDo, daQuet, ref, activePrepBatch);
    return;

  } catch (err) {
    console.error('submitFinishContainer lỗi', err);
    toast('❌ Không lưu được: ' + (err.message || err));
  } finally { _posSubmitBusy = false; }
}
// ── js/posgieo/pos_stock_units.v1.js
async function fifoOlderSealedHint(id, c) {
  if (!c || !c.itemId) return;
  const snap = await fstore.collection(STOCK_CONTAINERS_COLL)
    .where('itemId', '==', c.itemId).where('status', '==', 'sealed').get();
  const mine = String(c.receivedAt || c.createdAt || '');
  if (!mine) return;
  const older = snap.docs.map(d => ({ id: d.id, ...d.data() }))
    .filter(x => x.id !== id && String(x.receivedAt || '') && String(x.receivedAt) < mine.slice(0, 10))
    .sort((a, b) => String(a.receivedAt).localeCompare(String(b.receivedAt)));
  if (older.length) toast('ℹ️ Còn ' + older.length + ' mã ' + (c.itemName || '') + ' nhập sớm hơn (vd ' + (older[0].code || '') + ') — lần sau mở mã cũ trước');
}
// ── js/posgieo/pos_stock_units.v1.js
function atomicUnitInputsForPrep(prepId) {
  const p = PREP_ITEMS_CACHE_POS.find(x => x.id === prepId);
  if (!p) return [];
  return (p.batchInputs || [])
    .filter(r => r.itemId && Number(r.qty) > 0)
    .map(r => ({ itemId: r.itemId, item: KHO_ITEMS_CACHE.find(x => x.id === r.itemId) }))
    .filter(r => UnitEngine.classify.isAtomic(r.item));
}
// ── posgieo.html
var storageRef = (typeof firebase.storage === 'function') ? firebase.storage() : null;
// ── posgieo.html
function setBtnBusy(btnId, busyLabel) {
  const el = document.getElementById(btnId);
  if (!el) return () => {};
  const oldHtml = el.innerHTML, oldDisabled = el.disabled, oldOpacity = el.style.opacity;
  el.innerHTML = busyLabel || '⏳ Đang lưu...';
  el.disabled = true;
  el.style.opacity = '.6';
  return () => { el.innerHTML = oldHtml; el.disabled = oldDisabled; el.style.opacity = oldOpacity; };
}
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
function getPrimaryRefillRulePOS(itemId) {
  return REFILL_RULES_CACHE.find(r => r.itemId === itemId) || null;
}
// ── posgieo.html
async function openRefillScreen() {
  showScreen('refillScreen');
  const box = document.getElementById('refillBody');
  showLoading(box);
  try {
    const [ruleSnap, itemSnap] = await Promise.all([
      refillRulesSnapPOS(),
      fstore.collection('inventory_items_gieogieo').get() // luôn lấy mới, không dùng cache cũ — cần locationStock chính xác lúc refill
    ]);
    REFILL_RULES_CACHE = ruleSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    KHO_ITEMS_CACHE = itemSnap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.name || '').localeCompare(b.name || '', 'vi'));
  } catch (err) {
    console.error('openRefillScreen load failed', err);
    box.innerHTML = `<div style="text-align:center;padding:40px;color:#e74c3c;font-size:13px;">⚠️ Không tải được dữ liệu<br><span style="color:#5f6875;font-size:13px">${err.message || ''}</span></div>`;
    return;
  }
  renderRefillList();
}
// ── posgieo.html
async function _submitRefillLineImpl(idx) {
  const r = REFILL_RULES_CACHE[idx];
  const qty = Number(document.getElementById('rfQty' + idx).value) || 0;
  const staffEmp = await resolveStaffPinAndCheckin('rfStaff');
  if (!staffEmp) return;
  const staff = staffEmp.fullName;
  if (qty <= 0) { toast('⚠️ Số lượng chuyển phải lớn hơn 0'); return; }
  // Chuyển nhiều hơn tồn nguồn KHÔNG bị chặn — tồn theo vị trí hiện còn nhiều chỗ
  // chưa từng đặt số, chặn cứng sẽ khoá luôn việc tiếp hàng. Nhưng phải hỏi lại,
  // vì đây đúng là cách tồn quầy tụt xuống âm mà không ai biết.
  const _item = KHO_ITEMS_CACHE.find(x => x.id === r.itemId);
  const _srcRaw = _item && _item.locationStock ? _item.locationStock[r.sourceLocationId] : undefined;
  const _src = Number.isFinite(Number(_srcRaw)) ? Number(_srcRaw) : null;
  if (_src !== null && qty > _src) {
    if (!(await posConfirm(
      `${r.sourceLocationName} chỉ còn ${_src.toLocaleString('vi-VN')} ${r.unit} mà bạn chuyển ${qty.toLocaleString('vi-VN')} ${r.unit}.\n\nNếu đúng là kho còn hàng thì số trên máy đang sai — báo Quản lý đếm và đặt lại tồn theo vị trí.\n\nVẫn chuyển?`,
      { okText: 'Vẫn chuyển', cancelText: 'Để xem lại' }))) return;
  }
  // [BUG "refill retry double-transfer" — FIX] idemKey giữ trên CHÍNH rule object (cache sống
  // suốt phiên, không bị tạo lại giữa các lần bấm) — chỉ tái dùng khi số lượng/2 đầu chuyển bấm
  // lại TRÙNG với lần trước (đúng là thử lại sau lỗi, không phải một lượt chuyển MỚI với số
  // khác); đổi số hoặc đổi hướng thì tự sinh key mới, không lỡ coi 2 lượt chuyển khác nhau là 1.
  const pending = r._pendingTransfer;
  if (!pending || pending.qty !== qty || pending.from !== r.sourceLocationId || pending.to !== r.destLocationId) {
    r._pendingTransfer = { qty, from: r.sourceLocationId, to: r.destLocationId, key: 'rf_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8) };
  }
  const idemKey = r._pendingTransfer.key;
  try {
    const txId = await UnitEngine.ledger.transfer({
      itemId: r.itemId, fromLocationId: r.sourceLocationId, toLocationId: r.destLocationId, qty,
      note: `Refill ${r.itemName}: ${r.sourceLocationName} → ${r.destLocationName}`,
      staff, staffEmployeeId: staffEmp.id, referenceId: r.id, txId: idemKey
    });
    r._pendingTransfer = null; // xong hẳn — lượt sau là một lượt chuyển MỚI, cần idemKey mới
    toast(`✅ Đã chuyển ${qty.toLocaleString('vi-VN')} ${r.unit} ${r.itemName}`);
    // Cập nhật lại cache locationStock tại chỗ để list refresh đúng ngay, khỏi phải load lại toàn bộ.
    const item = KHO_ITEMS_CACHE.find(x => x.id === r.itemId);
    if (item) {
      item.locationStock = item.locationStock || {};
      item.locationStock[r.sourceLocationId] = (Number(item.locationStock[r.sourceLocationId]) || 0) - qty;
      item.locationStock[r.destLocationId] = (Number(item.locationStock[r.destLocationId]) || 0) + qty;
      // 🆕 GĐ4 kế hoạch V3 — PHẦN 3.2b: refill đưa nguyên liệu về TRÊN mức tối thiểu →
      // ghi "bằng chứng có thể kiểm toán" vào checklist đầu ca (nếu quán có cấu hình
      // mục refill_below_min), trỏ đúng phiếu refill vừa tạo qua resolvedRef.
      const nowAboveMin = (Number(item.locationStock[r.destLocationId]) || 0) >= (Number(r.minBase) || 0);
      if (nowAboveMin) logAutoChecklistResolved('refill_below_min', txId, staffEmp);
    }
    renderRefillList();
  } catch (err) {
    console.error('submitRefillLine failed', err);
    toast('❌ Lỗi: ' + (err.code || err.message || err));
  }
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
// ── posgieo.html
function posAutoReportManager(title, detail, extra) {
  const day = (typeof posDateKey === 'function') ? posDateKey() : '';
  const ref = String((extra && extra.ref) || '');
  let h = 0; for (const ch of String(title)) h = (h * 31 + ch.charCodeAt(0)) | 0;   // tiêu đề có dấu → băm cho khỏi trùng
  const docId = ('pos_auto_' + day + '_' + (h >>> 0).toString(36) + '_' + ref).replace(/[^\w\-]/g, '_').slice(0, 180);
  return fstore.collection('alerts_gieogieo').doc(docId).set({
    type: 'pos_auto_report', severity: 'warning', status: 'new', title: title || 'POS cần Quản lý kiểm tra',
    message: String(detail || ''), businessDate: day, createdAt: vnDate().toISOString(),
    ...(extra || {})
  }, { merge: true });
}
