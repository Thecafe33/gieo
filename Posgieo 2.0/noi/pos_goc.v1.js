// FILE SINH TỰ ĐỘNG bởi tools/noi_kho/trich.js — KHÔNG sửa tay. Nguyên văn từ posgieo.html và js/posgieo/.
window.PosGoc = (function () {
// ── js/posgieo/pos_shift_closing.v2.js
const HANDOVER_TOLERANCE_PCT = 0.05;
// ── js/posgieo/pos_shift_closing.v2.js
const HANDOVER_TOLERANCE_FLOOR = 1;
// ── js/posgieo/pos_shift_closing.v2.js
function handoverIsOverThreshold(diff, base) {
  const nguong = Math.max(HANDOVER_TOLERANCE_FLOOR, Math.abs(base) * HANDOVER_TOLERANCE_PCT);
  return Math.abs(diff) > nguong;
}
// ── js/posgieo/pos_stock_units.v1.js
function computeOpenExpiry(hours, fromISO) {
  const h = Number(hours) || 0;
  if (h <= 0) return null;
  const base = fromISO ? vnDate(fromISO) : vnDate();
  if (isNaN(base)) return null;
  return vnDate(base.getTime() + h * 3600000).toISOString();
}
// ── posgieo.html
function vnDate(...args){
  if(!vnDate.Type){
    const NativeDate=Date,offset=7*3600000;
    class VNDate extends NativeDate{
      constructor(...a){
        if(a.length>1)super(NativeDate.UTC(...a)-offset);
        else if(a.length===1 && typeof a[0]==='string' && /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)?$/.test(a[0]))
          super(a[0].length===10?a[0]+'T00:00:00+07:00':a[0].replace(' ','T')+'+07:00');
        else super(...a);
      }
      getTimezoneOffset(){return -420;}
    }
    for(const part of ['FullYear','Month','Date','Day','Hours','Minutes','Seconds','Milliseconds'])
      VNDate.prototype['get'+part]=function(){return new NativeDate(+this+offset)['getUTC'+part]();};
    for(const part of ['FullYear','Month','Date','Hours','Minutes','Seconds','Milliseconds'])
      VNDate.prototype['set'+part]=function(...a){const d=new NativeDate(+this+offset);return this.setTime(d['setUTC'+part](...a)-offset);};
    for(const method of ['toLocaleString','toLocaleDateString','toLocaleTimeString'])
      VNDate.prototype[method]=function(locales,options){return NativeDate.prototype[method].call(this,locales,{timeZone:'Asia/Ho_Chi_Minh',...options});};
    vnDate.Type=VNDate;
  }
  return new vnDate.Type(...args);
}
// ── posgieo.html
function getBiggestPackagingUnitPOS(item) {
  const opts = (item.packagingUnits || []).map(p => ({ label: p.name, baseQty: Number(p.baseQty) || 0 })).filter(o => o.baseQty > 0);
  if (!opts.length) return null;
  return opts.reduce((a, b) => (b.baseQty > a.baseQty ? b : a), opts[0]);
}
// ── posgieo.html
const PACKAGING_BAGGING_DEFAULTS_POS = { trayThreshold: 6, bagSingle: { items: [] }, bagDouble: { items: [] }, tray: { items: [] } };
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
const PKG_GROUPS_POS = ['ly', 'nap', 'muong', 'onghut', 'hu', 'da'];
// ── posgieo.html
const PKG_GROUP_MODE_POS = { ly:'exclusive', nap:'exclusive', muong:'exclusive', onghut:'exclusive', hu:'additive', da:'exclusive' };
// ── posgieo.html
const PKG_RULES_CONFIG_DEFAULTS_POS = { triggerToppingIds:[], triggerPrepIds:[], jarToppingIds:[] };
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
const PKG_BAG_TABLE_DEFAULTS_POS = { maxCups: 6, rows: {} };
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
// ── posgieo.html
function posMgrError(msg) { const e = new Error(msg); e.autoReport = true; return e; }
return { computeConsumptionForOrder, computeOpenExpiry, posMgrError, getBiggestPackagingUnitPOS, PACKAGING_BAGGING_DEFAULTS_POS, PKG_BAG_TABLE_DEFAULTS_POS, PKG_RULES_CONFIG_DEFAULTS_POS, vnDate, handoverIsOverThreshold };
})();
