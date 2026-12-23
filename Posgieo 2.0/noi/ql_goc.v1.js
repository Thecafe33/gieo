// FILE SINH TỰ ĐỘNG bởi tools/noi_ql/trich_ql.js — nguyên văn từ quanlygieo.html, không sửa tay.
var PRICE_COLL = 'price_history_gieogieo';
var PRICE_HISTORY = null;
var _priceLoadedAt = 0;
var RECIPE_HIST_COLL = 'recipe_history_gieogieo';
var RECIPE_HISTORY = null;
var _recipeHistLoadedAt = 0;
var _costMemo = {};
var PREP_RECIPE_HIST_COLL = 'prep_recipe_history_gieogieo';
var PREP_RECIPE_HISTORY = null;
var _prepRecipeHistLoadedAt = 0;
var CACHE_BUFFER_DAYS = 3;
var FINANCE_COPY_FIELDS = ['stockCountVarianceThresholdPct', 'packagingVarianceThresholdPct', 'cashToleranceAmount',
  'handoverToleranceAmount', 'openingCashNextDayDefault', 'useActualWaste'];
var STOCK_UNITS = ['g','ml','cái','kg','l','miếng'];
var MEMO_TTL = 20000;
var _memo = { items:null, itemsAt:0, preps:null, prepsAt:0 };
var LOCATION_TYPE_SUGGESTIONS = ['Kho tổng','Kệ','Tủ mát','Quầy','Kho nguyên liệu sơ chế','Khác'];
var PREP_YIELD_MIN_SAMPLES_MGR = 3;
var PO_STATUS_LABEL = {
  pending:   {label:'Chờ nhận hàng',   color:'amber'},
  partial:   {label:'Đã nhận 1 phần',  color:'blue'},
  received:  {label:'Đã nhận đủ',      color:'green'},
  cancelled: {label:'Đã huỷ',          color:'red'},
  // [MỚI] Khác "Huỷ": đơn này ĐÃ có hàng về (một phần), chỉ là phần thiếu sẽ KHÔNG về
  // nữa từ đúng nhà cung cấp này (mua bù chỗ khác — đóng đơn xong POS mới mở lại "Nhận hàng
  // tự do" để nhập hàng bù — hoặc chấp nhận thiếu luôn) — xem confirmClosePONoMore().
  closed:    {label:'Đã đóng (thiếu)', color:'nf'}
};
var _qlRefillActive = null;
var MET_SUM_V = 1;
var _metSumOff = false;
var _laDongBanThuong = t => t.type === 'CONSUMPTION' && !t.prepRecon && !t.wasteKind;
var _maxCreatedAt = rows => rows.reduce((m,t)=> (typeof t.createdAt === 'string' && t.createdAt > m) ? t.createdAt : m, '');
var _rowsOf = snap => snap.docs.map(d=>({id:d.id, ...d.data()}));
var _ledgerRangeInflight = new Map();
var LEDGER_SUM_COLL = 'ledger_day_summaries_gieogieo';
var STORE_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
var PREP_MAX_VESSELS = 5;
var VESSEL_COLL = 'prep_vessels_gieogieo';
var VESSEL_UNIT_FACTOR = { g: 1, kg: 1000 };
var ORIGINAL_PACK_COLL = 'ingredient_original_packs_gieogieo';
var poDraftLines = [];
var poDraftMeta = { supplier:'', note:'', priceFrom: dkey(vnDate()) };
var GYD = { soNgay: 28, z90: 1.2816, thuDat: 1, songMs: 5 * 60 * 1000 };
var MN_COLORS = ['#E23A5D','#2d6a4f','#1a5276','#6c3483','#922b21','#784212','#0e6655','#4a235a','#2e4057','#d35400','#1a6b6b','#5d4037'];
var ASSIST_MAX_HARD   = 3;
var ASSIST_DEFAULT_CFG = {
  enabled: true, maxSuggestions: 3, logEnabled: true,
  kinds: {
    customer_check: { enabled: true, rank: 1 },
    promo_near:     { enabled: true, rank: 2 },
    loyalty:        { enabled: true, rank: 3 },
    upsell:         { enabled: true, rank: 4 },
    topping:        { enabled: true, rank: 5 },
    other:          { enabled: true, rank: 6 }
  },
  topping: { maxCards: 2, maxPerCard: 3, minRate: 0.12, minSample: 5,
             pushToppingIds: [], pushBoost: 30, customerBoost: 45,
             excludeToppingIds: [], pairs: {} },
  upsell: { autoUpsize: { enabled: true, minGapPrice: 0 }, rules: [] },
  campaigns: [],
  loyalty: { enabled: true, stampTarget: 6, dailyCap: 2, nearGap: 2 },
  customerCheck: { ice: true, topping: true, size: true, favItem: false, minOrders: 2, minRatio: 0.6 }
};
var ASSIST_KIND_LABEL = {
  customer_check: 'Xác nhận thông tin khách',
  promo_near:     'Khuyến mãi gần đạt điều kiện',
  loyalty:        'Quyền lợi tem tích luỹ',
  upsell:         'Upsale tăng AOV',
  topping:        'Topping hợp món',
  other:          'Gợi ý bổ sung khác'
};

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

function fmtNum(n,d=1){ return (n||0).toLocaleString('vi-VN', {maximumFractionDigits:d}); }

function pad(n){ return String(n).padStart(2,'0'); }

function dkey(d){ d=vnDate(d); return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`; }

async function clearSalesCache(fromKey, toKey, storeId){
  let q = (storeId && window.GieoData && storeId !== GieoData.storeId())
    ? GieoData.collFor('daily_sales_cache_gieogieo', storeId) : fstore.collection('daily_sales_cache_gieogieo');
  if(fromKey) q = q.where(firebase.firestore.FieldPath.documentId(), '>=', fromKey);
  if(toKey)   q = q.where(firebase.firestore.FieldPath.documentId(), '<=', toKey);
  const snap = await q.get();
  const docs = snap.docs;
  const CHUNK = 450;
  for(let i=0; i<docs.length; i+=CHUNK){
    const batch = fstore.batch();
    docs.slice(i, i+CHUNK).forEach(d=>batch.delete(d.ref));
    await batch.commit();
  }
  return docs.length;
}

async function invalidateSalesCache(reason, fromKey){
  // Đổi giá/định mức → mọi giá vốn dẫn xuất đã nhớ đều hết hạn.
  _costMemo = {};
  // [ĐA CỬA HÀNG] Định mức, giá NL, bao bì, GOGS topping… DÙNG CHUNG mọi quán → bộ đệm doanh thu của MỌI quán
  // đều hết hạn, không chỉ quán đang xem (trước đây GG02 giữ giá vốn cũ trong cache tới khi có người tự xoá).
  const ds = (typeof QL_STORES !== 'undefined' && QL_STORES.length > 1) ? QL_STORES.map(x=>x.id) : [null];
  for(const id of ds){
    try{
      const n = await clearSalesCache(fromKey, undefined, id);
      if(n) console.info(`[cache] Đã xoá ${n} ngày cache${id?' ('+id+')':''} do đổi cấu hình: ${reason||''}`);
    }catch(err){
      console.warn('[cache] Xoá cache tự động thất bại (không ảnh hưởng dữ liệu vừa lưu) —', id||'', reason, err);
    }
  }
}

async function ensurePriceHistory(force){
  if(!force && PRICE_HISTORY && Date.now() - _priceLoadedAt < 300000) return PRICE_HISTORY;
  const idx = {};
  try{
    const snap = await fstore.collection(PRICE_COLL).get();
    snap.forEach(d=>{
      const r = { id: d.id, ...d.data() };
      if(!r.itemId || !r.effectiveFrom) return;
      (idx[r.itemId] = idx[r.itemId] || []).push(r);
    });
    Object.values(idx).forEach(list => list.sort((a,b)=>
      String(a.effectiveFrom).localeCompare(String(b.effectiveFrom)) ||
      String(a.createdAt||'').localeCompare(String(b.createdAt||''))));
    PRICE_HISTORY = idx;
    _priceLoadedAt = Date.now();
  }catch(err){
    // Không đọc được thì rơi về giá hiện tại — sai kiểu CŨ, nhưng không được làm
    // trắng báo cáo. Có cảnh báo trong console để còn lần ra.
    console.warn('[Giá] không đọc được lịch sử giá (tạm dùng giá hiện tại):', err);
    PRICE_HISTORY = PRICE_HISTORY || {};
  }
  _costMemo = {};
  return PRICE_HISTORY;
}

function itemCostOn(itemId, dateKey){
  const it = INVENTORY_ITEMS.find(x=>x.id===itemId);
  const hienTai = it ? Number(it.costPerUnit)||0 : 0;
  if(!dateKey) return hienTai;
  const list = PRICE_HISTORY && PRICE_HISTORY[itemId];
  if(!list || !list.length) return hienTai;
  let chon = null;
  for(const r of list){
    if(String(r.effectiveFrom) <= dateKey) chon = r; else break;
  }
  if(chon) return Number(chon.price)||0;
  const dau = list[0];
  return dau.oldPrice != null ? Number(dau.oldPrice)||0 : (Number(dau.price)||0);
}

function priceHistoryFor(itemId){
  const list = (PRICE_HISTORY && PRICE_HISTORY[itemId]) || [];
  return list.slice().reverse();
}

async function recordItemPriceChange({itemId, itemName, unit, newPrice, oldPrice, effectiveFrom, source, poId, supplier, note}){
  const moi = Number(newPrice)||0;
  const cu  = oldPrice == null ? null : (Number(oldPrice)||0);
  if(cu != null && Math.abs(moi - cu) < 1e-9) return false;   // không đổi thì không ghi
  const doc = {
    itemId, itemName: itemName||'', unit: unit||'',
    price: moi, oldPrice: cu,
    effectiveFrom: effectiveFrom || dkey(vnDate()),
    source: source || 'manual',
    poId: poId || null, supplier: supplier || '', note: note || '',
    by: 'management',
    createdAt: vnDate().toISOString()
  };
  await fstore.collection(PRICE_COLL).add(doc);
  // Nạp lại index ngay để mọi phép tính sau đó thấy mốc mới, không phải chờ 5 phút.
  await ensurePriceHistory(true);
  logAudit('price_change','inventory_item',itemId,{
    oldPrice: cu, newPrice: moi, effectiveFrom: doc.effectiveFrom, source: doc.source, poId: doc.poId
  });
  return true;
}

async function ensureRecipeHistory(force){
  if(!force && RECIPE_HISTORY && Date.now() - _recipeHistLoadedAt < 300000) return RECIPE_HISTORY;
  const idx = {};
  try{
    const snap = await fstore.collection(RECIPE_HIST_COLL).get();
    snap.forEach(d=>{
      const r = { id: d.id, ...d.data() };
      if(!r.menuRefKey || !r.effectiveFrom) return;
      (idx[r.menuRefKey] = idx[r.menuRefKey] || []).push(r);
    });
    Object.values(idx).forEach(list => list.sort((a,b)=>
      String(a.effectiveFrom).localeCompare(String(b.effectiveFrom)) ||
      String(a.createdAt||'').localeCompare(String(b.createdAt||''))));
    RECIPE_HISTORY = idx;
    _recipeHistLoadedAt = Date.now();
  }catch(err){
    console.warn('[Định mức] không đọc được lịch sử định mức (tạm dùng định mức hiện tại):', err);
    RECIPE_HISTORY = RECIPE_HISTORY || {};
  }
  _costMemo = {};
  return RECIPE_HISTORY;
}

async function ensurePrepRecipeHistory(force){
  if(!force && PREP_RECIPE_HISTORY && Date.now() - _prepRecipeHistLoadedAt < 300000) return PREP_RECIPE_HISTORY;
  const idx = {};
  try{
    const snap = await fstore.collection(PREP_RECIPE_HIST_COLL).get();
    snap.forEach(d=>{
      const r = { id: d.id, ...d.data() };
      if(!r.prepId || !r.effectiveFrom) return;
      (idx[r.prepId] = idx[r.prepId] || []).push(r);
    });
    Object.values(idx).forEach(list => list.sort((a,b)=>
      String(a.effectiveFrom).localeCompare(String(b.effectiveFrom)) ||
      String(a.createdAt||'').localeCompare(String(b.createdAt||''))));
    PREP_RECIPE_HISTORY = idx;
    _prepRecipeHistLoadedAt = Date.now();
  }catch(err){
    console.warn('[BTP] không đọc được lịch sử công thức mẻ (tạm dùng công thức hiện tại):', err);
    PREP_RECIPE_HISTORY = PREP_RECIPE_HISTORY || {};
  }
  _costMemo = {};
  return PREP_RECIPE_HISTORY;
}

function logAudit(action, entity, entityId, details){
  return fstore.collection('audit_logs_gieogieo').add({
    action, entity, entityId: entityId||null, details: details||{},
    // [ĐA CỬA HÀNG] audit_logs dùng chung mọi quán — ghi quán đang xem để màn Kiểm toán gắn nhãn (thiếu = gg01).
    storeId: (window.GieoData && GieoData.storeId()) || (QL_ALL ? null : QL_VIEW),
    actor: 'management', createdAt: vnDate().toISOString()
  }).catch(err=>console.warn('[Audit] Ghi log thất bại (không chặn thao tác):', err));
}

function memoDropItems(){ _memo.items = null; }

function memoDropPreps(){ _memo.preps = null; }

async function loadInventoryItems(){
  if(_memo.items && Date.now() - _memo.itemsAt < MEMO_TTL) return _memo.items;
  const snap = await fstore.collection('inventory_items_gieogieo').get();
  const list = snap.docs.map(d=>({id:d.id, ...d.data()})).sort((a,b)=>(a.name||'').localeCompare(b.name||'','vi'));
  _memo.items = list; _memo.itemsAt = Date.now();
  return list;
}

function addInventoryItem(data){
  memoDropItems();
  // [F2 — chủ dự án duyệt] Món có tem: tồn = tổng mã, nên tồn khởi tạo luôn 0 ở TẦNG GHI (form
  // submitInventoryItem đã chặn sẵn; đây là chốt cuối cho mọi nơi gọi khác). Tồn khởi tạo ngoài mã
  // sẽ bị lượt suy tồn kế tiếp xoá mất mà không ai biết.
  const temTao = data.trackingMode === 'unit' || data.trackingMode === 'batch';
  return fstore.collection('inventory_items_gieogieo').add({
    name: data.name, unit: data.unit, currentStock: temTao ? 0 : (Number(data.currentStock)||0),
    minStock: Number(data.minStock)||0, costPerUnit: Number(data.costPerUnit)||0,
    // [FIX] packagingUnits vẫn được truyền vào từ submitInventoryItem nhưng
    // trước đây KHÔNG được ghi ở đây → nguyên liệu tạo mới mất sạch quy cách
    // đóng gói vừa khai, phải vào sửa lại mới có. Giờ lưu đúng.
    packagingUnits: data.packagingUnits || [],
    // staffCounts — nhân viên có phải đếm món này khi kiểm kê không.
    // Mặc định true. Dữ liệu cũ không có field này được coi là true ở mọi nơi
    // đọc (staffCounts !== false), nên bật tính năng KHÔNG làm món cũ biến mất
    // khỏi màn kiểm kê của nhân viên.
    staffCounts: data.staffCounts !== false,
    // isPackagingMaterial — món này có phải vật tú bao bì (túi/ống hút/muỗng...)
    // hay không, dùng để áp "Ngưỡng cảnh báo lệch (%) — Bao bì" riêng lúc duyệt
    // kiểm kê thay vì ngưỡng chung (xem renderKhoStockCount()).
    isPackagingMaterial: !!data.isPackagingMaterial,
    // ---- Theo dõi & kiểm kê theo ĐƠN VỊ (chai/hộp/bao) — xem itemTrackingMode() ----
    trackingMode: data.trackingMode || 'none',
    countUnitName: data.countUnitName || '',
    stockManaged: data.stockManaged !== false,
    openShelfLifeHours: Number(data.openShelfLifeHours) || 0,
    // printOpenLabel — nguyên liệu dùng thẳng không qua chế biến (topping...) mà bao bì gốc
    // mang mã tem bị vứt ngay khi mở. Bật thì POS in tem mở mới (giữ mã cũ + giờ mở) để dán
    // sang dụng cụ đựng, xem submitOpenContainer()/POSTemPrinter.printOpenLabel bên posgieo.
    printOpenLabel: !!data.printOpenLabel,
    // prepWholePack — [NẤU NGUYÊN GÓI] công thức chế biến luôn dùng trọn gói: POS quét gói còn nguyên + báo hết, không cân.
    prepWholePack: !!data.prepWholePack,
    // densityGPerMl — tỉ trọng g/ml cho nguyên liệu ml/l, để POS cân trừ bì được (posItemWeighFactor).
    densityGPerMl: Number(data.densityGPerMl) > 0 ? Number(data.densityGPerMl) : 0,
    // [MỚI] vesselIds — dụng cụ đựng dùng để CÂN món này ở POS (tự trừ bì), lấy
    // chung thư viện prep_vessels_gieogieo với bán thành phẩm. Dành cho nguyên
    // liệu MỞ GÓI RA LÀ DÙNG NGAY (trân châu, thạch dừa...) — thứ hao trong ngày
    // theo tay múc chứ không theo định mức, nên cuối ca phải cân như BTP.
    // Rỗng = POS không hiện nút cân, nhân viên gõ tay như trước.
    vesselIds: Array.isArray(data.vesselIds) ? data.vesselIds : [],
    // [NL-RECON] Bì bao gói gốc, tách biệt với dụng cụ đựng và vật tư bao bì bán hàng.
    originalPackId: data.originalPackId || '',
    updatedAt: vnDate().toISOString()
  });
}

function fixRecHeSo(it, tem){
  const t = (tem||[]).find(c=>Number(c.baseQty)>0);
  if(t && (t.trackingMode||'unit') !== 'batch') return Number(t.baseQty);
  if(t) return 0;                       // theo lô: 1 tem = cả lô, không quy ra "mấy cái"
  const dv = it ? itemCountUnit(it) : null;
  return dv && Number(dv.baseQty)>0 ? Number(dv.baseQty) : 1;
}

function fixRecDonViNhan(l, it, tem){
  const t = (tem||[]).find(c=>Number(c.baseQty)>0);
  if(t && t.trackingMode!=='batch') return {name:t.countUnitName || (it&&it.countUnitName) || l.unit || 'đơn vị', factor:Number(t.baseQty)};
  if(!t && it && it.trackingMode==='unit') {
    const dv = itemCountUnit(it);
    if(dv && Number(dv.baseQty)>0) return {name:dv.name, factor:Number(dv.baseQty)};
  }
  const f = Number(l.receiveUnitFactor);
  if(l.receiveUnitName && Number.isFinite(f) && f>0) return {name:l.receiveUnitName, factor:f};
  // Phiếu cũ chỉ lưu g/ml không đủ bằng chứng để biết đã nhập 3 Chai hay 1 Thùng.
  return {name:'', factor:0};
}

function fixRecWizDongs(){
  const w = FIXREC_WIZ; if(!w) return [];
  return (w.rec.lines||[]).filter(l=>Number(l.qtyGoodBase)>0);
}

function fixRecWizTinh(){
  const w = FIXREC_WIZ; if(!w || w.lineIdx==null) return null;
  const l = fixRecWizDongs()[w.lineIdx];
  if(!l) return null;
  const it = INVENTORY_ITEMS.find(x=>x.id===l.itemId);
  const tem = (w.tem||[]).filter(c=>c.itemId===l.itemId);
  const theoLo = !!(tem.length && tem[0].trackingMode === 'batch');
  const heSo = theoLo ? 1 : fixRecHeSo(it, tem);
  const theoDonVi = !theoLo && heSo>0 && tem.length;

  // QR đơn vị: số nhập là số tem kiểm kê, không cho tự đổi quy cách của mã.
  // Không QR đơn vị (cả tem theo LÔ): giữ đơn vị đã nhập trên phiếu. Phiếu cũ thiếu
  // metadata thì yêu cầu chọn rõ, không tự lấy countUnitName của danh mục làm đơn vị nhập.
  const coTheChonDonVi = tem.length === 0 || theoLo;
  const recordedUnit = fixRecDonViNhan(l, it, tem);
  const freeUnitOpts = coTheChonDonVi ? [
    ...(recordedUnit.factor>0 ? [{label:recordedUnit.name, baseQty:recordedUnit.factor}] : []),
    ...((it&&it.packagingUnits)||[]).map(p=>({label:p.name, baseQty:Number(p.baseQty)})),
    {label:l.unit||'', baseQty:1}
  ].filter((o,i,a)=>o.label && Number.isFinite(o.baseQty) && o.baseQty>0 &&
    a.findIndex(x=>x.label===o.label && x.baseQty===o.baseQty)===i) : [];
  const chosen = freeUnitOpts.find(o=>o.baseQty===Number(w.donViFactor) && (!w.donViName || o.label===w.donViName));
  const needsUnit = coTheChonDonVi && !chosen && !(recordedUnit.factor>0);
  const donViFactor = chosen ? chosen.baseQty : (recordedUnit.factor || 1);

  const daGhiBase = Number(l.qtyGoodBase)||0;
  const factor = theoDonVi ? heSo : donViFactor;
  const donVi = theoDonVi ? recordedUnit.name : (chosen ? chosen.label : recordedUnit.name);
  const daGhi = daGhiBase/factor;

  const song   = tem.filter(c=>c.status==='sealed'||c.status==='open');
  const daDung = tem.filter(c=>c.status==='open'||c.status==='finished');
  // Huỷ tem CHƯA IN trước, rồi mới tới tem đã in — bớt được đúng ngần ấy con phải đi bóc
  // khỏi kệ. Trong mỗi nhóm sắp theo mã để lần nào bấm cũng ra cùng một kết quả; sắp theo
  // receivedAt thì vô nghĩa vì cả 30 tem của một lượt nhận sinh cùng một giây.
  const nguyen = tem.filter(c=>c.status==='sealed' && !c.openedAt)
    .sort((a,b)=> (a.labelPrinted?1:0)-(b.labelPrinted?1:0) || String(a.code||'').localeCompare(String(b.code||'')));

  const raw = String(w.soDung).trim();
  const soDung = raw==='' ? null : Number(raw);
  const hopLe = !needsUnit && soDung!==null && isFinite(soDung) && soDung>=0 && (!theoDonVi || Number.isInteger(soDung));
  const baseDung = hopLe ? soDung*factor : null;
  const thua = hopLe ? daGhiBase - baseDung : null;

  let huy = [], giu = song.slice(), canHuy = 0, thieuTem = 0;
  if(hopLe && !theoLo && tem.length){
    canHuy = song.length - soDung;
    thieuTem = Math.max(0, canHuy - nguyen.length);
    huy = nguyen.slice(0, Math.max(0, Math.min(canHuy, nguyen.length)));
    giu = song.filter(c=>!huy.some(h=>h.id===c.id));
  }
  const tonHienTai = Number(it && it.currentStock) || 0;
  // [MỚI] Có phải "sửa tăng" là AN TOÀN không: chỉ khi món này CHƯA TỪNG cần dán tem
  // (trackingMode 'none') — món có bật dán tem (dù dòng này đang lỡ 0 tem) mà tăng số
  // ở đây sẽ tạo ra tồn "ma": Firestore đúng số nhưng không có tem/container nào đại
  // diện, Unit Engine bên POS sẽ không biết lấy hàng đó từ đâu khi bán/nấu. Trường hợp
  // đó phải nhận lại qua đúng POS ▸ Nhận hàng để sinh tem thật.
  const coDanTem = !!(it && (it.trackingMode==='unit' || it.trackingMode==='batch'));
  return { l, it, tem, theoLo, heSo, theoDonVi, coTheChonDonVi, freeUnitOpts, donViFactor, needsUnit, coDanTem, factor,
           daGhiBase, daGhi, donVi, song, daDung, nguyen,
           soDung, hopLe, baseDung, thua, huy, giu, canHuy, thieuTem, tonHienTai };
}

async function fixRecWizApply(){
  const w = FIXREC_WIZ;
  if(!w || w.dangLuu) return;
  const c = fixRecWizTinh();
  // [SỬA] Cho phép cả thua<0 (tăng) khi KHÔNG có tem — cùng điều kiện với
  // fixRecWizTiepTuc()/fixRecWizRenderTomTat(). Chặn tem>0 phòng trường hợp bấm thẳng
  // vào Xác nhận qua đường khác (ít khả năng nhưng rẻ để chặn lại lần nữa cho chắc).
  if(!c || !c.hopLe || Math.abs(c.thua) < 1e-9 || (c.thua < 0 && c.coDanTem)){ toast('⚠️ Dữ liệu không hợp lệ'); return; }
  const lyDoNguoiDung = String(w.lyDo||'').trim();
  if(!lyDoNguoiDung){ toast('⚠️ Phải ghi lý do'); fixRecWizGo(2); return; }
  w.dangLuu = true;
  const nut = document.getElementById('fixrecGo');
  if(nut){ nut.disabled = true; nut.textContent = 'Đang ghi...'; }

  const recId = w.recId, rec = w.rec, l = c.l, huy = c.huy, theoLo = c.theoLo, tem = c.tem;
  const daGhiBase = c.daGhiBase, baseDung = c.baseDung, thua = c.thua;
  try{
    await ensureAuth();
    // [E4.9] Kiểm khoá mẻ, sửa tem + dòng sổ RECEIVING (kèm vết amendments[]) + tồn trong MỘT
    // transaction, trừ lô đang mở trong RT, chốt tồn theo mã — unit_engine.v1.js (lifecycle.fixReceipt).
    // Mã của LẦN SỬA này giữ nguyên qua «Xác nhận» lại: mất mạng giữa chừng thì chạy tiếp, không trừ lần hai.
    const khoaSua = l.itemId + '|' + daGhiBase + '|' + baseDung;
    if(w.opKhoa !== khoaSua){ w.opKhoa = khoaSua; w.op = 'fix_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7); }
    const op = w.op;
    const buoc = {
      by: 'management', itemId: l.itemId, name: l.name || '',
      fromBase: daGhiBase, toBase: baseDung, deltaBase: -thua,
      reason: lyDoNguoiDung,
      voidedCodes: huy.map(x=>x.code||''),
      keptCodes: theoLo ? [] : c.giu.map(x=>x.code||'')
    };
    // Engine sửa tem, dòng sổ nhập, tồn VÀ phiếu (`corrections` chỉ thêm) trong MỘT giao dịch.
    const fx = await UnitEngine.lifecycle.fixReceipt(recId, { l, huy, theoLo, tem, thua, baseDung,
      daGhi: c.daGhi, soDung: c.soDung, donVi: c.donVi, lyDoNguoiDung, daGhiBase, op, lanSua: (rec.corrections||[]).length, buoc });
    const dongLedger = fx.ledgerIds.map(id => ({ id }));
    Object.assign(buoc, { at: fx.nowISO, op, ledgerTxIds: fx.ledgerIds });

    // 4) Đơn đặt hàng cũng phải hạ số "đã nhận" xuống, nếu không đơn vẫn khoe đã nhận đủ 30
    //    và trạng thái vẫn là 'received' — đối chiếu đặt/nhận sai từ gốc.
    if(rec.poId){
      try{ await poTruSoDaNhan(rec.poId, l.itemId, thua, buoc); }
      catch(err){ console.error('[sửa phiếu nhận] cập nhật đơn đặt hàng lỗi', err);
        throw new Error('Đã sửa phiếu nhưng chưa cập nhật được đơn đặt hàng — bấm «Thử lại»'); }
    }

    logAudit('adjust','receiving_record',recId,{itemId:l.itemId, tu:daGhiBase, den:baseDung, lyDo:lyDoNguoiDung, temHuy:huy.length, soDongLedger:dongLedger.length});
    toast(thua>0
      ? `✅ Đã sửa · trừ ${fmtNum(thua,0)} ${l.unit||''} khỏi tồn${huy.length?` · huỷ ${huy.length} tem`:''}`
      : `✅ Đã sửa · cộng thêm ${fmtNum(-thua,0)} ${l.unit||''} vào tồn`);
    closeFixRecWizard();
    renderKhoPO();
  }catch(err){
    console.error('fixRecWizApply lỗi', err);
    if(FIXREC_WIZ) FIXREC_WIZ.dangLuu = false;
    if(nut){ nut.disabled = false; nut.textContent = 'Xác nhận sửa'; }
    // Giữ nguyên lần sửa này để bấm lại: đã ghi được phần nào thì chạy tiếp cùng mã, không trừ lần hai.
    fixRecWizLoi('Không sửa được: '+(err.code||err.message||err));
  }
}

async function poTruSoDaNhan(poId, itemId, thua, buoc){
  const ref = fstore.collection('purchase_orders_gieogieo').doc(poId);
  await fstore.runTransaction(async t=>{
    const doc = await t.get(ref);
    if(!doc.exists) return;
    const data = doc.data();
    if(buoc.op && (data.corrections||[]).some(b=>b.op === buoc.op)) return;   // đã hạ ở lần bấm trước
    const lines = (data.lines||[]).map(l=> l.itemId!==itemId ? l
      : {...l, receivedGoodBase: Math.max(0, (Number(l.receivedGoodBase)||0) - thua)});
    const duNhan  = lines.every(l => (Number(l.receivedGoodBase)||0) >= (Number(l.qtyExpectedBase)||0));
    const coNhan  = lines.some(l => (Number(l.receivedGoodBase)||0) > 0);
    // Đơn đã huỷ thì để yên trạng thái — sửa số không được hồi sinh một đơn đã đóng.
    const status = data.status === 'cancelled' ? data.status
      : (duNhan ? 'received' : (coNhan ? 'partial' : 'pending'));
    t.update(ref, { lines, status,
      corrections: (data.corrections||[]).concat([buoc]),
      updatedAt: vnDate().toISOString() });
  });
}

function itemStockManaged(it){ return !it || it.stockManaged !== false; }

function itemCountUnit(it){
  const base = { name: (it && it.unit) || '', baseQty: 1, isBase: true };
  if(!it || !it.countUnitName) return base;
  const p = (it.packagingUnits||[]).find(x=>x.name === it.countUnitName);
  if(!p || !(Number(p.baseQty) > 0)) return base;
  return { name: p.name, baseQty: Number(p.baseQty), isBase: false };
}

function setItemShiftCountTiming(id, timing){
  if(!['none','open','close','both'].includes(timing)) throw new Error('Thời điểm kiểm kê không hợp lệ');
  memoDropItems();
  return fstore.collection('inventory_items_gieogieo').doc(id)
    .update({ shiftCountTiming: timing, updatedAt: vnDate().toISOString() });
}

function updateInventoryItemMeta(id, data){
  memoDropItems();
  return fstore.collection('inventory_items_gieogieo').doc(id).update({...data, updatedAt: vnDate().toISOString()});
}

async function applyStockTransaction(args){
  if(args && args.type === 'RECEIVING') await _qlEnsureRefillRulesForEngine();
  return UnitEngine.ledger.applyManual(args);
}

function isTemTrackedItem(it){ return UnitEngine.classify.isTemTracked(it); }

// Hai máy không được quyết trái nhau: trước khi ghi phải giành quyền bằng giao dịch trên phiếu (`xuLy`).
// Phiếu vẫn «chờ duyệt» trong lúc làm, nên duyệt dở (mất mạng giữa các dòng) bấm Duyệt lại là chạy tiếp.
async function giuPhieuKiem(ref, kieu){
  return fstore.runTransaction(async t=>{
    const doc = await t.get(ref);
    if(!doc.exists) throw new Error('Không tìm thấy lần kiểm kho này');
    const x = doc.data();
    if(x.status !== 'pending_review') throw new Error('Phiếu này đã ' + (x.status === 'approved' ? 'được duyệt' : 'bị từ chối') + ' ở máy khác.');
    if(x.xuLy && x.xuLy.kieu !== kieu) throw new Error(x.xuLy.kieu === 'duyet' ? 'Phiếu đang duyệt dở — chỉ bấm Duyệt để làm nốt được.' : 'Phiếu đang được từ chối ở máy khác.');
    t.update(ref, {xuLy:{kieu, at: vnDate().toISOString()}});
    return x;
  });
}

async function approveStockCount(countId, reviewerNote){
  const ref = fstore.collection('stock_counts_gieogieo').doc(countId);
  const data = await giuPhieuKiem(ref, 'duyet');
  const items = data.items || [];
  // [TEM = SỰ THẬT] Dòng đếm theo mã (countMode 'unit'): tồn đã là tổng mã, KHÔNG ghi
  // ADJUSTMENT theo số chênh nữa (trước đây cộng vào nợ ảo untrackedPendingDelta trong khi
  // mã vẫn 'sealed' — đếm lần sau lại "khớp", khoản lệch nằm ẩn mãi). Mã không tìm thấy lúc
  // kiểm kê đã được nhân viên báo mất → duyệt kiểm kê = duyệt luôn các phiếu báo mất đó:
  // chuyển mã sang 'lost', tồn tự giảm đúng bằng mã đó.
  const unitRows = items.filter(it => it.countMode === 'unit');
  const lostJobs = unitRows.map(it => UnitEngine.lifecycle.approveLostReports(it.itemId, countId, data.lostReportCodes));
  const jobs = [...lostJobs, ...items
    .filter(it => it.countMode !== 'unit' && Number(it.varianceBase) !== 0)
    .map(it => applyStockTransaction({
      itemId: it.itemId, type: 'ADJUSTMENT', qty: Number(it.varianceBase),
      note: `Điều chỉnh sau kiểm kho (đếm ${fmtNum(it.countedBase,2)} ${it.unit}, hệ thống ${fmtNum(it.expectedBase,2)} ${it.unit})`,
      staff: data.countedBy || '', source: 'management', referenceId: countId,
      txId:'stock_count_'+countId+'_'+it.itemId, anomalyKind: 'stock_count'
    }))];
  const results = await Promise.allSettled(jobs);
  const failed = results.filter(r=>r.status==='rejected');
  if(failed.length){
    // Chưa dòng nào ghi được thì nhả quyền (còn từ chối được); đã ghi một phần thì chỉ còn đường duyệt nốt.
    if(failed.length === results.length && !data.xuLy) await ref.update({xuLy:null}).catch(()=>{});
    throw new Error('Còn '+failed.length+' NL chưa điều chỉnh được (có thể đang chờ cân mẻ). Kiểm tra rồi duyệt lại; các dòng đã ghi sẽ không bị cộng/trừ lần hai.');
  }
  await ref.update({status:'approved', reviewedAt:vnDate().toISOString(), reviewNote: reviewerNote||''});
  return {failedCount: failed.length};
}

async function rejectStockCount(countId, reviewerNote){
  const ref = fstore.collection('stock_counts_gieogieo').doc(countId);
  const codes = (await giuPhieuKiem(ref, 'tuchoi')).lostReportCodes;
  // Từ chối phiếu kiểm kê → từ chối luôn các phiếu báo mất của đúng lượt đó (mã giữ nguyên
  // trạng thái). Không thì chúng nằm chờ và bị duyệt nhầm theo phiếu kiểm kê kế tiếp.
  if(Array.isArray(codes) && codes.length){
    const snap = await fstore.collection('stock_lost_reports_gieogieo').where('status','==','pending_review').get();
    await Promise.all(snap.docs.filter(d=>codes.includes(d.data().code))
      .map(d=>d.ref.update({status:'rejected', reviewedAt:vnDate().toISOString(), reviewNote:'Phiếu kiểm kê bị từ chối'})));
  }
  return ref.update({
    status:'rejected', reviewedAt:vnDate().toISOString(), reviewNote: reviewerNote||''
  });
}

async function loadPrepBatches(limitN){
  const n = limitN||80;
  const sapXep = list => list
    .sort((a,b)=>String(b.startedAt||'').localeCompare(String(a.startedAt||'')))
    .slice(0, n);
  // [GIẢM-ĐỌC] Trước đây đọc TOÀN BỘ lô (collection lớn dần mãi) rồi mới cắt lấy n lô
  // mới nhất. Giờ để Firestore trả đúng n lô mới nhất theo startedAt. Lô nào thiếu
  // startedAt thì orderBy không trả về — bản cũ xếp chúng cuối danh sách, nên chúng chỉ
  // lọt vào kết quả khi tổng số lô có startedAt ÍT HƠN n: đúng trường hợp đó thì lui về
  // đọc cả collection như cũ, để kết quả y hệt.
  // Chỉ áp cho danh sách ngắn (màn Lịch sử lô, 80 lô, mở thường xuyên). Hai chỗ lấy 400/500
  // lô hiếm khi chạy và lúc quán còn ít lô thì truy vấn thêm lại tốn hơn — giữ như cũ.
  if(n <= 100){
    const snap = await fstore.collection('prep_batches_gieogieo').orderBy('startedAt','desc').limit(n).get();
    if(snap.size >= n) return sapXep(snap.docs.map(d=>({id:d.id, ...d.data()})));
  }
  const all = await fstore.collection('prep_batches_gieogieo').get();
  return sapXep(all.docs.map(d=>({id:d.id, ...d.data()})));
}

function addStorageLocation(data){
  return fstore.collection('storage_locations_gieogieo').add({
    name: data.name, type: data.type||'Khác', note: data.note||'', active: true,
    createdAt: vnDate().toISOString()
  });
}

function updateStorageLocation(id, data){
  return fstore.collection('storage_locations_gieogieo').doc(id).update({...data, updatedAt: vnDate().toISOString()});
}

function toggleStorageLocation(id, active){
  return fstore.collection('storage_locations_gieogieo').doc(id).update({active, updatedAt: vnDate().toISOString()});
}

function addRefillRule(data){
  _qlRefillActive = null;   // [F6] quy tắc đổi → engine nạp lại ở lần ghi sau
  return fstore.collection('refill_rules_gieogieo').add({
    itemId: data.itemId, itemName: data.itemName, unit: data.unit,
    sourceLocationId: data.sourceLocationId, sourceLocationName: data.sourceLocationName,
    destLocationId: data.destLocationId, destLocationName: data.destLocationName,
    targetBase: Number(data.targetBase)||0, minBase: Number(data.minBase)||0, maxBase: Number(data.maxBase)||0,
    refillTiming: data.refillTiming || 'open',
    mustCount: !!data.mustCount,
    countTiming: data.mustCount ? (data.countTiming || 'both') : null,
    blockingClose: !!data.blockingClose,
    varianceCheck: !!data.varianceCheck,
    varianceTolerance: Number(data.varianceTolerance) || 0,
    active: true, createdAt: vnDate().toISOString()
  });
}

function updateRefillRuleConfig(id, data){
  _qlRefillActive = null;
  return fstore.collection('refill_rules_gieogieo').doc(id).update({
    refillTiming: data.refillTiming || 'open',
    mustCount: !!data.mustCount,
    countTiming: data.mustCount ? (data.countTiming || 'both') : null,
    blockingClose: !!data.blockingClose,
    varianceCheck: !!data.varianceCheck,
    varianceTolerance: Number(data.varianceTolerance) || 0,
    minDurationSec: Math.max(0, Number(data.minDurationSec) || 0),
    updatedAt: vnDate().toISOString()
  });
}

function deleteRefillRule(id){
  _qlRefillActive = null;
  return fstore.collection('refill_rules_gieogieo').doc(id).delete();
}

async function saveRecipe(menuRefKey, sizesData){
  const ref = fstore.collection('recipes_gieogieo').doc(menuRefKey);
  const doc = await ref.get();
  const oldSizes = doc.exists ? (doc.data().sizes || null) : null;
  // Mốc lịch sử + định mức chính ghi trong CÙNG MỘT batch — không còn "định mức đã đổi mà thiếu
  // mốc" (lưu lại cùng định mức không bù được) hay "có mốc mà định mức chưa từng áp dụng".
  const doiDinhMuc = !!oldSizes && JSON.stringify(oldSizes) !== JSON.stringify(sizesData);
  const batch = fstore.batch();
  if(doiDinhMuc) batch.set(fstore.collection(RECIPE_HIST_COLL).doc(), {
    menuRefKey, oldSizes, newSizes: sizesData, effectiveFrom: dkey(vnDate()),
    by: 'management', createdAt: vnDate().toISOString()
  });
  batch.set(ref, {sizes: sizesData, updatedAt: vnDate().toISOString()});
  await batch.commit();
  if(doiDinhMuc){
    await ensureRecipeHistory(true).catch(()=>{});
    logAudit('recipe_change','recipe',menuRefKey,{effectiveFrom: dkey(vnDate())});
  }
}

async function loadPrepItems(){
  if(_memo.preps && Date.now() - _memo.prepsAt < MEMO_TTL) return _memo.preps;
  const snap = await fstore.collection('prep_items_gieogieo').get();
  const list = snap.docs.map(d=>({id:d.id, ...d.data()}))
    .sort((a,b)=>String(a.code||'').localeCompare(String(b.code||''),'vi'));
  _memo.preps = list; _memo.prepsAt = Date.now();
  return list;
}

function prepEffectiveYield(p){
  const thuc = Number(p && p.yieldActualAvg)||0;
  const n = Number(p && p.yieldSampleCount)||0;
  if(thuc > 0 && n >= PREP_YIELD_MIN_SAMPLES_MGR) return thuc;
  return Number(p && p.batchYield)||0;
}

function computePrepCost(batchInputs, batchYield){
  const totalInput = (batchInputs||[]).reduce((s,r)=>{
    const it = INVENTORY_ITEMS.find(x=>x.id===r.itemId);
    return s + (Number(r.qty)||0) * (Number(it && it.costPerUnit)||0);
  },0);
  const y = Number(batchYield)||0;
  return { totalInputCost: totalInput, costPerUnit: y>0 ? totalInput/y : 0 };
}

function addPrepItem(data){
  memoDropPreps();
  return fstore.collection('prep_items_gieogieo').add({...data, currentStock:0, active:true, createdAt:vnDate().toISOString()});
}

function updatePrepItem(id, data){
  memoDropPreps();
  return fstore.collection('prep_items_gieogieo').doc(id).update({...data, updatedAt:vnDate().toISOString()});
}

function computeToppingCost(batchInputs, batchYield, yieldMode, qtyPerServing){
  const totalInputCost = (batchInputs||[]).reduce((s,r)=>{
    let unitCost = 0;
    if(r.refType==='prep'){
      const p = PREP_ITEMS.find(x=>x.id===r.prepId);
      unitCost = Number(p && p.costPerUnit)||0;
    } else {
      const it = INVENTORY_ITEMS.find(x=>x.id===r.itemId);
      unitCost = Number(it && it.costPerUnit)||0;
    }
    return s + (Number(r.qty)||0) * unitCost;
  },0);
  const y = Number(batchYield)||0;
  const costPerBatchUnit = y>0 ? totalInputCost/y : 0; // giá vốn/phần (servings) hoặc giá vốn/gram (weight)
  const costPerServing = yieldMode==='weight' ? costPerBatchUnit * (Number(qtyPerServing)||0) : costPerBatchUnit;
  return { totalInputCost, costPerBatchUnit, costPerServing };
}

function saveToppingRecipe(toppingId, data){
  return fstore.collection('topping_recipes_gieogieo').doc(toppingId).set({...data, updatedAt:vnDate().toISOString()});
}

function pkgSizeKey(label){ return String(label||'').trim().toUpperCase(); }

function computePackagingItemsCost(items, dateKey){
  return (items||[]).reduce((s,r)=> s + (Number(r.qty)||0) * itemCostOn(r.itemId, dateKey), 0);
}

function savePackagingPreset(sizeKey, data){
  return fstore.collection('packaging_presets_gieogieo').doc(sizeKey).set({...data, updatedAt:vnDate().toISOString()});
}

function savePackagingItemOverride(menuRefKey, data){
  return fstore.collection('packaging_item_overrides_gieogieo').doc(menuRefKey).set({...data, updatedAt:vnDate().toISOString()});
}

async function loadPurchaseOrders(){
  const snap = await fstore.collection('purchase_orders_gieogieo').orderBy('createdAt','desc').limit(50).get();
  return snap.docs.map(d=>({id:d.id, ...d.data()}));
}

function addPurchaseOrder(data){
  // [ĐA CỬA HÀNG — Bước 3] Đơn thuộc về CỬA HÀNG NHẬN (chủ dự án chốt 06/10: đặt đơn riêng, chọn đơn cho quán nào).
  // Quán nhận khác quán đang xem → ghi thẳng vào sổ đơn của quán đó (POS quán đó thấy để nhận hàng).
  const nhan = data.storeId || GieoData.storeId();
  const coll = nhan !== GieoData.storeId() ? GieoData.collFor('purchase_orders_gieogieo', nhan) : fstore.collection('purchase_orders_gieogieo');
  return coll.add({
    storeId: nhan,
    supplier: data.supplier || '',
    note: data.note || '',
    status: 'pending',
    lines: data.lines.map(l=>({
      itemId: l.itemId, name: l.name, unit: l.unit,
      orderUnitName: l.orderUnitName || l.unit || '',
      orderUnitFactor: Number(l.orderUnitFactor)||1,
      qtyExpectedOrder: Number(l.qtyExpectedOrder)||0,
      qtyExpectedBase: Number(l.qtyExpectedBase)||0,
      // [MỚI] Giá của CHÍNH lần đặt này — giữ lại cả theo đơn vị đặt (đ/thùng, để
      // đối chiếu với hoá đơn nhà cung cấp) lẫn theo đơn vị pha chế (đ/g, để khớp
      // với mốc giá đã ghi). null = lần này không khai giá, dùng giá đang có.
      unitPriceOrder: l.unitPriceOrder == null ? null : Number(l.unitPriceOrder)||0,
      unitPriceBase:  l.unitPriceBase  == null ? null : Number(l.unitPriceBase)||0,
      priceChanged: !!l.priceChanged,
      receivedGoodBase: 0, receivedDamagedBase: 0, wrongProduct: false
    })),
    createdAt: vnDate().toISOString(),
    createdBy: data.createdBy || ''
  });
}

function cancelPurchaseOrder(id){
  return fstore.collection('purchase_orders_gieogieo').doc(id).update({status:'cancelled', updatedAt: vnDate().toISOString()});
}

async function loadReceivingRecords(limitN=20){
  const snap = await fstore.collection('receiving_records_gieogieo').orderBy('createdAt','desc').limit(limitN).get();
  return snap.docs.map(d=>({id:d.id, ...d.data()}));
}

async function _qlEnsureRefillRulesForEngine(){
  if(_qlRefillActive) return true;
  try{
    const snap = await fstore.collection('refill_rules_gieogieo').where('active','==',true).get();
    _qlRefillActive = snap.docs.map(d=>({id:d.id, ...d.data()}));
    return true;
  }catch(err){ console.warn('[Hoàn kho] không đọc được refill rules', err); _qlRefillActive = null; return false; }
}

function _metSumFromRows(dateKey, stockRows, prepRows){
  const keep = [], plain = {}, items = new Set();
  stockRows.forEach(t=>{
    if(t.itemId) items.add(t.itemId);
    if(!_laDongBanThuong(t)){ keep.push(t); return; }
    const k = t.itemId == null ? '' : (typeof t.itemId) + ':' + t.itemId;
    const p = plain[k] || (plain[k] = { i: t.itemId == null ? '' : t.itemId, q: 0, n: 0 });
    const dung = txConsumedQty(t);
    p.q += dung; if(dung >= 0) p.n++;
  });
  return { v: MET_SUM_V, date: dateKey, stockMax: _maxCreatedAt(stockRows), prepMax: _maxCreatedAt(prepRows),
    stockCount: stockRows.length, prepCount: prepRows.length, keep, plain: Object.values(plain), items: [...items],
    prep: prepRows.filter(t => t.type === 'ADJUSTMENT' || t.type === 'WASTE') };
}

async function _metSumFresh(sum){
  const [a, b] = await Promise.all([
    fstore.collection('stock_transactions_gieogieo').where('businessDate','==',sum.date).where('createdAt','>',sum.stockMax || '').limit(1).get(),
    fstore.collection('prep_transactions_gieogieo').where('businessDate','==',sum.date).where('createdAt','>',sum.prepMax || '').limit(1).get()
  ]);
  return a.empty && b.empty;
}

async function _ledgerRawRange(a, b){
  const [s, p] = await Promise.all([
    fstore.collection('stock_transactions_gieogieo').where('businessDate','>=',a).where('businessDate','<=',b).get(),
    fstore.collection('prep_transactions_gieogieo').where('businessDate','>=',a).where('businessDate','<=',b).get()
  ]);
  return { stock: _rowsOf(s), prep: _rowsOf(p) };
}

function _ledgerRangeRows(startKey, endKey){
  const key = startKey + '|' + endKey;
  const cu = _ledgerRangeInflight.get(key);
  if(cu && Date.now() - cu.at < 10000) return cu.p;
  const p = _ledgerRangeRowsImpl(startKey, endKey);
  const muc = { p, at: Date.now() };
  _ledgerRangeInflight.set(key, muc);
  p.catch(()=>{}).then(()=>setTimeout(()=>{ if(_ledgerRangeInflight.get(key) === muc) _ledgerRangeInflight.delete(key); }, 10000));
  return p;
}

async function _ledgerRangeRowsImpl(startKey, endKey){
  const out = { stock: [], plain: [], prep: [], items: new Set() };
  const themGoc = r => { r.stock.forEach(t=>{ out.stock.push(t); if(t.itemId) out.items.add(t.itemId); }); r.prep.forEach(t=>out.prep.push(t)); };
  const themSum = s => {
    s.keep.forEach(t=>out.stock.push(t));
    s.plain.forEach(x=>out.plain.push({ date: s.date, i: x.i === '' ? undefined : x.i, q: x.q, n: x.n }));
    s.items.forEach(i=>out.items.add(i));
    s.prep.forEach(t=>out.prep.push(t));
  };
  const homNay = dkey(vnDate());
  const moc = vnDate(homNay+'T00:00:00'); moc.setDate(moc.getDate() - CACHE_BUFFER_DAYS - 1);
  const ngayChotCuoi = dkey(moc);
  const pastEnd = endKey < ngayChotCuoi ? endKey : ngayChotCuoi;
  if(_metSumOff || pastEnd < startKey){ themGoc(await _ledgerRawRange(startKey, endKey)); return out; }

  const tongHop = {};
  try{
    const snap = await fstore.collection(LEDGER_SUM_COLL)
      .where(firebase.firestore.FieldPath.documentId(), '>=', 'met_'+startKey)
      .where(firebase.firestore.FieldPath.documentId(), '<=', 'met_'+pastEnd).get();
    const ung = snap.docs.map(d=>d.data()).filter(x => x && x.v === MET_SUM_V && x.date && typeof x.stockMax === 'string' && typeof x.prepMax === 'string'
      && Array.isArray(x.keep) && Array.isArray(x.plain) && Array.isArray(x.items) && Array.isArray(x.prep));
    if(!ung.length) await _metSumFresh({ date: startKey, stockMax: '9999', prepMax: '9999' });   // biết sớm thiếu index
    const kq = await Promise.all(ung.map(x => _metSumFresh(x).then(ok=>({x, ok}))));
    kq.forEach(({x, ok}) => { if(ok) tongHop[x.date] = x; });
  }catch(err){
    _metSumOff = true;
    console.warn('[Sổ kho] chưa dùng được bản tổng hợp theo ngày — đọc sổ gốc như cũ.'
      + (_histIsMissingIndex(err) ? ' Thiếu composite index (businessDate + createdAt): ' + (_histIndexUrl(err) || err.message) : ''), err);
    themGoc(await _ledgerRawRange(startKey, endKey)); return out;
  }

  // Theo thứ tự ngày (giữ thứ tự dòng như khi đọc cả khoảng một lượt): đoạn thiếu đọc sổ gốc rồi lưu tổng hợp.
  const builtAt = vnDate().toISOString();
  let k = startKey;
  while(k <= pastEnd){
    if(tongHop[k]){ themSum(tongHop[k]); k = _dayShift(k, 1); continue; }
    let b = k; while(_dayShift(b, 1) <= pastEnd && !tongHop[_dayShift(b, 1)]) b = _dayShift(b, 1);
    const r = await _ledgerRawRange(k, b);
    themGoc(r);
    const ngayHopLe = new Set(); for(let x = k; x <= b; x = _dayShift(x, 1)) ngayHopLe.add(x);
    const sTheoNgay = {}, pTheoNgay = {};
    r.stock.forEach(t=>{ (sTheoNgay[t.businessDate] = sTheoNgay[t.businessDate] || []).push(t); });
    r.prep.forEach(t=>{ (pTheoNgay[t.businessDate] = pTheoNgay[t.businessDate] || []).push(t); });
    // Dòng mang businessDate sai dạng mà lọt vào khoảng → không lưu tổng hợp đoạn này (lần sau đọc gốc tiếp, không sót).
    if(![...Object.keys(sTheoNgay), ...Object.keys(pTheoNgay)].some(x => !ngayHopLe.has(x))){
      for(const x of ngayHopLe){
        const sum = { ..._metSumFromRows(x, sTheoNgay[x] || [], pTheoNgay[x] || []), builtAt };
        if(JSON.stringify(sum).length > 900000) continue;   // gần giới hạn 1 MB của một tài liệu → để đọc gốc
        fstore.collection(LEDGER_SUM_COLL).doc('met_'+x).set(sum)
          .catch(err => console.warn('[Sổ kho] không lưu được tổng hợp ngày', x, err));
      }
    }
    k = _dayShift(b, 1);
  }
  if(endKey > pastEnd) themGoc(await _ledgerRawRange(_dayShift(pastEnd, 1), endKey));
  return out;
}

function txConsumedQty(t){
  if(!t) return null;
  const q = Math.abs(Number(t.qty)||0);
  if(t.type === 'CONSUMPTION') return t.reversal === true ? -q : q;
  if(t.type === 'ADJUSTMENT' && t.reversal === true) return -q;
  return null;
}

function _dayShift(k, n){ const d = vnDate(k+'T00:00:00'); d.setDate(d.getDate()+n); return dkey(d); }

function qlStoreName(id){ const s = QL_STORES.find(x=>x.id===id); return (s && s.name) || String(id||'').toUpperCase(); }

function storeNewCode(daCo){
  for(let lan=0; lan<50; lan++){
    const a = new Uint8Array(6); crypto.getRandomValues(a);
    const c = Array.from(a, x => STORE_CODE_CHARS[x % STORE_CODE_CHARS.length]).join('');
    if(!daCo.has(c)) return c;
  }
  throw new Error('Không sinh được mã mới — thử lại');
}

async function recalcPrepCostsUsingItem(itemId){
  let preps = [];
  try{ preps = await loadPrepItems(); }
  catch(err){ console.warn('recalcPrepCostsUsingItem: không đọc được prep_items', err); return 0; }
  const affected = preps.filter(p => (p.batchInputs||[]).some(r => r.itemId === itemId));
  if(!affected.length) return 0;
  const jobs = affected.map(p => {
    // Dùng yield THẬT nếu đã đủ mẫu — nếu vẫn chia cho số khai thì mỗi lần đổi giá
    // nguyên liệu sẽ xoá mất giá vốn mà POS vừa tính đúng theo số cân.
    const { costPerUnit } = computePrepCost(p.batchInputs, prepEffectiveYield(p));
    // Chỉ ghi khi giá thực sự đổi — tránh ghi Firestore vô ích mỗi lần lưu.
    if(Math.abs((Number(p.costPerUnit)||0) - costPerUnit) < 1e-9) return null;
    return updatePrepItem(p.id, { costPerUnit });
  }).filter(Boolean);
  if(!jobs.length) return 0;
  const res = await Promise.allSettled(jobs);
  const failed = res.filter(r => r.status==='rejected').length;
  if(failed) showError(`Đã lưu nguyên liệu nhưng ${failed} bán thành phẩm chưa cập nhật được giá — mở lại mục "Bán thành phẩm" và bấm Lưu để tính lại.`);
  return jobs.length - failed;
}

function nhomDeNhamNorm(v){ return String(v||'').trim().replace(/\s+/g,' ').slice(0,60); }

function vesselUnitFactor(unit){ return VESSEL_UNIT_FACTOR[unit] || 0; }

function vesselUnitSupported(unit){ return vesselUnitFactor(unit) > 0; }

function poUnitLabelFor(it, factor){
  if(!it) return '';
  const f = Number(factor)||1;
  if(f === 1) return it.unit || '';
  const pk = (it.packagingUnits||[]).find(p => (Number(p.baseQty)||0) === f);
  return pk ? pk.name : (it.unit || '');
}

function gydTinh(inp){
  const ngayMo = (inp.days||[]).filter(d => d.key !== inp.todayKey && Object.values(d.q||{}).some(v => Number(v) > 0));
  const homNay = (inp.days||[]).find(d => d.key === inp.todayKey) || { q: {} };
  const toiThu2 = (GYD.thuDat - inp.todayDow + 7) % 7;      // 0 = hôm nay là thứ Hai
  const kq = { toiThu2, week: { can: [], du: [] }, day: { can: [], du: [] } };
  (inp.items||[]).forEach(it => {
    const lay = d => Math.max(0, Number((d.q||{})[it.id]) || 0);
    const theoThu = Array.from({ length: 7 }, () => []);
    ngayMo.forEach(d => theoThu[d.dow].push(lay(d)));
    const tatCa = ngayMo.map(lay);
    const tb = tatCa.length ? tatCa.reduce((s, x) => s + x, 0) / tatCa.length : 0;
    const tbThu = theoThu.map(a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : tb);   // thứ chưa có ngày mở → trung bình chung
    const min = Math.max(0, Number(it.min) || 0);
    if(!(tb > 0) && !(min > 0)) return;                      // không dùng trong 28 ngày, không khai tồn tối thiểu → bỏ qua
    let ss = 0; ngayMo.forEach(d => { ss += (lay(d) - tbThu[d.dow]) ** 2; });
    const sd = ngayMo.length > 1 ? Math.sqrt(ss / (ngayMo.length - 1)) : 0;
    const e = (inp.e2 || {})[it.id] || {};
    const est = Math.max(0, Number(e.estimate) || 0), high = Math.max(est, Number(e.high) || 0);
    const thu = k => tbThu[(inp.todayDow + k) % 7];
    const cong = (a, b) => { let s = 0; for(let k = a; k <= b; k++) s += thu(k); return s; };
    const conHomNay = Math.max(0, thu(0) - lay(homNay));
    const phanHomNay = thu(0) > 0 ? conHomNay / thu(0) : 0;
    const co = Math.max(0, Number(it.stock) || 0) + Math.max(0, Number((inp.incoming || {})[it.id]) || 0);
    const pk = (inp.pack || {})[it.id] || { factor: 1, name: it.unit || '' };
    const f = Number(pk.factor) > 0 ? Number(pk.factor) : 1;
    const lamTron = base => base > 1e-9 ? Math.ceil(base / f - 1e-9) : 0;
    const dong = n => ({ id: it.id, name: it.name || '', packs: n, packName: pk.name || it.unit || '', factor: f });
    // Đơn thứ Hai: dùng tới lúc đặt (hôm nay → hết Chủ nhật trước đó), rồi phải đủ thứ Hai → Chủ nhật.
    const truoc = toiThu2 === 0 ? 0 : conHomNay + cong(1, toiThu2 - 1);
    const chuKy = toiThu2 === 0 ? conHomNay + cong(1, 6) : cong(toiThu2, toiThu2 + 6);
    const ngayChuKy = toiThu2 === 0 ? 6 + phanHomNay : 7;
    const conLucDat = Math.max(0, co - truoc * (1 + est));
    const duTru = Math.max(high * chuKy + GYD.z90 * sd * Math.sqrt(ngayChuKy), min);
    const tuan = lamTron(chuKy * (1 + est) + duTru - conLucDat);
    (tuan > 0 ? kq.week.can : kq.week.du).push(dong(tuan));
    // Đặt lẻ hôm nay (thứ Hai thì chính là ngày đặt đơn tuần → không tính).
    if(toiThu2 > 0){
      const ngayLe = toiThu2 - 1 + phanHomNay;
      const thieu = truoc * (1 + est) + high * truoc + GYD.z90 * sd * Math.sqrt(Math.max(0, ngayLe)) - co;
      const le = thieu > 1e-9 ? lamTron(thieu) : 0;
      (le > 0 ? kq.day.can : kq.day.du).push(dong(le));
    }
  });
  const xep = a => a.sort((x, y) => String(x.name).localeCompare(String(y.name), 'vi'));
  [kq.week.can, kq.week.du, kq.day.can, kq.day.du].forEach(xep);
  return kq;
}

async function gydNap(pos){
  const todayKey = dkey(vnDate()), start = _dayShift(todayKey, -GYD.soNgay);
  const [L, e2Snap] = await Promise.all([
    _ledgerRangeRows(start, todayKey),
    fstore.collection('duty_digests_gieogieo').doc('_engine2').collection('models').doc('current').get()
      .catch(err => { console.warn('[Gợi ý đặt] chưa đọc được mô hình Engine 2 — dự trữ không có phần hao hụt', err); return null; })
  ]);
  const theoNgay = {};
  const cong = (k, id, q) => { if(!k || !id || !q) return; const d = theoNgay[k] || (theoNgay[k] = {}); d[id] = (d[id] || 0) + q; };
  (L.plain || []).forEach(x => cong(x.date, x.i, Number(x.q) || 0));
  (L.stock || []).forEach(t => {
    if(t.type === 'WASTE') return cong(t.businessDate, t.itemId, Math.abs(Number(t.qty) || 0));
    const dung = txConsumedQty(t);
    if(dung !== null) cong(t.businessDate, t.itemId, dung);
  });
  const days = [];
  for(let k = start; k <= todayKey; k = _dayShift(k, 1)) days.push({ key: k, dow: vnDate(k + 'T00:00:00').getDay(), q: theoNgay[k] || {} });
  const items = (INVENTORY_ITEMS || []).filter(it => it.active !== false && itemStockManaged(it))
    .map(it => ({ id: it.id, name: it.name || '', unit: it.unit || '', stock: Number(it.currentStock) || 0, min: Number(it.minStock) || 0 }));
  const incoming = {}, pack = {};
  (pos || []).forEach(po => {
    const treo = po.status === 'pending' || po.status === 'partial';
    (po.lines || []).forEach(l => {
      if(!l.itemId) return;
      if(treo) incoming[l.itemId] = (incoming[l.itemId] || 0) + Math.max(0, (Number(l.qtyExpectedBase) || 0) - (Number(l.receivedGoodBase) || 0));
      if(pack[l.itemId] || po.status === 'cancelled') return;
      const it = INVENTORY_ITEMS.find(x => x.id === l.itemId), f = Number(l.orderUnitFactor) || 0;
      // Chỉ nhận đơn vị còn trong danh sách quy cách của món — form đơn đặt hàng chỉ chọn được các đơn vị đó.
      if(it && (f === 1 || (it.packagingUnits || []).some(p => Number(p.baseQty) === f))) pack[l.itemId] = { factor: f, name: poUnitLabelFor(it, f) };
    });
  });
  (INVENTORY_ITEMS || []).forEach(it => {
    if(pack[it.id]) return;
    const dem = (it.packagingUnits || []).find(p => p.name === it.countUnitName && Number(p.baseQty) > 1);
    pack[it.id] = dem ? { factor: Number(dem.baseQty), name: dem.name } : { factor: 1, name: it.unit || '' };
  });
  const e2 = e2Snap && e2Snap.exists ? ((e2Snap.data() || {}).items || {}) : {};
  return { items, days, todayKey, todayDow: vnDate().getDay(), incoming, e2, pack };
}

async function submitPurchaseOrder(){
  // Đọc từ state, không từ DOM — ô có thể vừa bị vẽ lại vì lý do khác.
  const supplier = (poDraftMeta.supplier||'').trim();
  const note = (poDraftMeta.note||'').trim();
  if(!poDraftLines.length){ toast('⚠️ Thêm ít nhất 1 nguyên liệu'); return; }
  const ngayApDung = poDraftMeta.priceFrom || dkey(vnDate());
  if(ngayApDung > dkey(vnDate())){ toast('⚠️ Ngày áp dụng giá không được ở tương lai'); return; }
  const lines = poDraftLines.map(l=>{
    const it = INVENTORY_ITEMS.find(x=>x.id===l.itemId);
    const f = Number(l.unitFactor)||1;
    const qty = Number(l.qty)||0;
    // Giá gõ theo đơn vị đặt → quy về đơn vị pha chế để so với costPerUnit.
    const giaDat = (l.priceOrder != null && l.priceOrder > 0) ? Number(l.priceOrder) : null;
    const giaBase = giaDat != null && f > 0 ? giaDat / f : null;
    const giaCu = Number(it && it.costPerUnit)||0;
    return {
      itemId: l.itemId, name: it?it.name:'', unit: it?it.unit:'',
      unitPriceOrder: giaDat, unitPriceBase: giaBase,
      priceChanged: giaBase != null && Math.abs(giaBase - giaCu) > 1e-9,
      giaCuBase: giaCu,
      // Giữ CẢ HAI: số theo đơn vị đặt (để hiển thị, để POS đếm) và số quy ra đơn vị
      // pha chế (để cộng tồn kho). Trước đây chỉ giữ vế sau nên đơn vị đặt biến mất.
      orderUnitName: poUnitLabelFor(it, f), orderUnitFactor: f, qtyExpectedOrder: qty,
      qtyExpectedBase: qty * f
    };
  }).filter(l=>l.qtyExpectedBase>0);
  if(!lines.length){ toast('⚠️ Số lượng đặt phải lớn hơn 0'); return; }
  try{
    const storeNhan = poDraftMeta.storeId || GieoData.storeId();
    const poRef = await addPurchaseOrder({ supplier, note, lines, createdBy: '', storeId: storeNhan });
    toast(storeNhan === GieoData.storeId() ? '✅ Đã tạo đơn đặt hàng — POS sẽ thấy khi nhận hàng'
      : `✅ Đã tạo đơn cho ${qlStoreName(storeNhan)} (${storeNhan.toUpperCase()}) — POS cửa hàng đó sẽ thấy khi nhận hàng; danh sách đơn ở đây là của ${QL_VIEW.toUpperCase()}`);

    // ---- Cập nhật giá cho những dòng CÓ đổi giá ----
    // Hai việc, đúng thứ tự: ghi MỐC GIÁ (lịch sử, không xoá được) rồi mới cập nhật
    // costPerUnit (giá "hiện tại" dùng cho giao dịch mới). Ngược lại thì có lúc giá
    // hiện tại đã đổi mà lịch sử chưa có mốc — báo cáo cũ sẽ bị tính theo giá mới.
    const doiGia = lines.filter(l=>l.priceChanged);
    let daGhi = 0, loi = 0;
    for(const l of doiGia){
      try{
        await recordItemPriceChange({ itemId: l.itemId, itemName: l.name, unit: l.unit,
          newPrice: l.unitPriceBase, oldPrice: l.giaCuBase, effectiveFrom: ngayApDung,
          source: 'po', poId: poRef && poRef.id, supplier });
        await updateInventoryItemMeta(l.itemId, { costPerUnit: l.unitPriceBase });
        daGhi++;
      }catch(err){ console.error('[Giá] cập nhật theo PO thất bại', l.itemId, err); loi++; }
    }
    if(daGhi){
      INVENTORY_ITEMS = await loadInventoryItems();
      // Giá đổi → giá vốn bán thành phẩm dùng nguyên liệu đó cũng đổi, và các ngày
      // đã cache phải được tính lại theo ĐÚNG mốc giá (ngày cũ vẫn ra số cũ).
      await Promise.all(doiGia.map(l=>recalcPrepCostsUsingItem(l.itemId).catch(()=>0)));
      // Mốc giá mới chỉ có hiệu lực TỪ ngayApDung (itemCostOn tra giá đúng ngày) — ngày
      // trước đó vẫn ra đúng số cũ, chỉ cần tính lại từ ngayApDung trở đi.
      await invalidateSalesCache('cập nhật giá theo đơn đặt hàng', ngayApDung);
      toast(`✅ Đã tạo mốc giá mới cho ${daGhi} nguyên liệu, áp dụng từ ${ngayApDung}`);
    }
    if(loi) showError(`${loi} nguyên liệu chưa cập nhật được giá — đơn hàng vẫn đã tạo. Vào Kho → Nguyên liệu sửa giá tay cho những món đó.`);

    poDraftLines = [];
    poDraftMeta = { supplier:'', note:'', priceFrom: dkey(vnDate()) };
    closeEditSheet(true);
    poTab = 'po';
    renderKhoPO();
  }catch(err){ console.error(err); showError('Tạo đơn đặt hàng thất bại: '+(err.code||err.message||err)); }
}

function _histIsMissingIndex(err){
  const m = String((err && (err.code||err.message)) || '');
  return /failed-precondition|requires an index|index/i.test(m);
}

function _histIndexUrl(err){
  const m = String((err && err.message) || '').match(/https:\/\/\S+/);
  return m ? m[0].replace(/[).,]+$/,'') : '';
}

function _assistMergeCfg(raw) {
  const d = ASSIST_DEFAULT_CFG, c = raw || {};
  const kinds = {};
  Object.keys(d.kinds).forEach(n => { kinds[n] = Object.assign({}, d.kinds[n], (c.kinds || {})[n] || {}); });
  return {
    enabled: c.enabled !== false,
    maxSuggestions: Math.max(1, Math.min(ASSIST_MAX_HARD, Number(c.maxSuggestions) || d.maxSuggestions)),
    logEnabled: c.logEnabled !== false,
    kinds,
    topping: Object.assign({}, d.topping, c.topping || {}),
    upsell: Object.assign({}, d.upsell, c.upsell || {}, {
      autoUpsize: Object.assign({}, d.upsell.autoUpsize, (c.upsell || {}).autoUpsize || {}),
      rules: Array.isArray((c.upsell || {}).rules) ? (c.upsell || {}).rules : []
    }),
    campaigns: Array.isArray(c.campaigns) ? c.campaigns : [],
    loyalty: Object.assign({}, d.loyalty, c.loyalty || {}),
    customerCheck: Object.assign({}, d.customerCheck, c.customerCheck || {})
  };
}
