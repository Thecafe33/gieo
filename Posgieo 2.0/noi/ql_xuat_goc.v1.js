// FILE SINH TỰ ĐỘNG bởi tools/noi_ql/trich_xuat.js — nguyên văn từ quanlygieo.html, không sửa tay.
var MONTH_KEYS = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
var TH_TYPES = ['CONSUMPTION','WASTE','RECEIVING','ADJUSTMENT','TRANSFER','LOC_SET'];
var TH_LECH_BAT_THUONG = 0.30;
var TH_MIN_KY = 3;
var TH_CV_MAX = 0.20;
var exportFrom = null;
var exportTo = null;
var EXPORT_CONFIG_COLLS = [
  'inventory_items_gieogieo', 'prep_items_gieogieo', 'recipes_gieogieo',
  'topping_recipes_gieogieo', 'cogs_gieogieo', 'refill_rules_gieogieo',
  'storage_locations_gieogieo', 'packaging_rules_gieogieo', 'packaging_presets_gieogieo',
  'packaging_item_overrides_gieogieo', 'packaging_rules_config_gieogieo',
  'packaging_bagging_table_gieogieo', 'packaging_bagging_rules_gieogieo',
  'waste_reasons_gieogieo', 'shift_checklists_gieogieo',
  // [GIÁ] Lịch sử giá nguyên liệu — BẮT BUỘC có trong bản sao lưu: thiếu nó thì
  // mọi báo cáo cũ dựng lại từ file sẽ tính bằng giá hiện tại, đúng cái bệnh mà
  // bảng này sinh ra để chữa.
  'price_history_gieogieo',
  // [ĐỊNH MỨC] Lịch sử định mức món — cùng lý do với price_history_gieogieo ở trên,
  // nhưng cho CÔNG THỨC thay vì GIÁ: thiếu nó thì báo cáo cũ dựng lại từ file sẽ tính
  // theo định mức hiện tại thay vì định mức có hiệu lực đúng ngày bill phát sinh.
  'recipe_history_gieogieo',
  // [BTP] Lịch sử công thức mẻ chế biến — cùng lý do, cho batchInputs/batchYield của
  // prep_items_gieogieo thay vì định mức món.
  'prep_recipe_history_gieogieo',
  // [TIÊU HAO] Ba nguồn mới. special_days + recipe_suggestions nhỏ, lấy trọn.
  // recipe_suggestions phải nằm trong file: nó là TẦNG "đề xuất", tách khỏi tầng
  // "dữ liệu gốc" (recipes_gieogieo) — Claude cần thấy cả hai mới biết cái nào đã
  // được áp dụng, cái nào còn đang chờ, và giá trị trước khi áp dụng là bao nhiêu.
  'special_days_gieogieo', 'recipe_suggestions_gieogieo'
];
var EXPORT_FORECAST_COLL = 'prep_forecasts_gieogieo';
var EXPORT_RANGE_COLLS = [
  'stock_transactions_gieogieo', 'prep_transactions_gieogieo', 'prep_batches_gieogieo',
  'stock_counts_gieogieo', 'employee_shifts_gieogieo', 'shift_segments_gieogieo',
  'daily_openings_gieogieo', 'daily_closings_gieogieo',
  // [TIÊU HAO] Tem từng chai/gói — mã 8 ký tự POS tự sinh khi nhận hàng. Đây là
  // nguồn duy nhất biết được một chai mở lúc nào, hết lúc nào, còn thừa bao nhiêu
  // lúc báo hết, và có quá hạn sau khi mở hay không.
  'stock_containers_gieogieo',
  // [Trích xuất v2] Sổ lệch: mọi khoản trừ/chỉnh không gắn được vào mã/lô nào — nơi lệch BTP/NL thường lộ ra.
  'stock_anomalies_gieogieo',
  // [Trích xuất v3] Hồ sơ vụ lệch: ai chịu, vì sao, cơ sở, độ tin cậy (quy trách nhiệm theo ca).
  'duty_cases_gieogieo'
];
var EXPORT_SMALL_COLLS = ['alerts_gieogieo', 'handover_records_gieogieo', 'receiving_records_gieogieo', 'purchase_orders_gieogieo'];
var _EXP_THU = ['Chủ nhật','Thứ 2','Thứ 3','Thứ 4','Thứ 5','Thứ 6','Thứ 7'];
var _EXP_VERSION = 3;

async function fetchOrdersForDate(d){
  const month = MONTH_KEYS[d.getMonth()], day = pad(d.getDate()), year = d.getFullYear();
  // Một ngày có thể có bill ở CẢ archive lẫn RTDB (bill bổ sung ghi vào RTDB sau khi ngày đó
  // đã archive, hoặc archive xong mà chưa kịp xoá RTDB). Đọc cả hai, gộp theo khoá bill (RTDB
  // thắng) — trước đây RTDB có ≥1 bill là bỏ hẳn archive, bill cũ biến khỏi báo cáo.
  const byKey = {};
  const liveDay = dkey(d)===dkey(vnDate()) && typeof window!=='undefined' && window.BillLive;
  if(liveDay)return Object.values(await window.BillLive.read({id:GieoData.storeId(),day:dkey(d),db,path:`orders_gieogieo/${month}/${day}`}));
  const cungNam = o => { if(!o || !o.date) return true; return String(o.date.split('/')[2]) === String(year); };
  try{
    const docId = `${month}_${day}_${year}`;
    const doc = await fstore.collection('orders_gieogieo_archive').doc(docId).get();
    if(doc.exists) Object.entries(doc.data().orders || {}).forEach(([k,o]) => { byKey[k] = o; });
  }catch(e){ console.warn('Archive orders read failed', e); }
  try{
    const snap = await db.ref(`orders_gieogieo/${month}/${day}`).once('value');
    if(snap.exists()) Object.entries(snap.val() || {}).forEach(([k,o]) => { if(cungNam(o)) byKey[k] = o; });
  }catch(e){ console.warn('RTDB orders read failed', e); }
  // POS ghi archive vào `orders_gieogieo_archive/{month}_{day}_{year}` (field `orders` = nguyên
  // node RTDB) rồi xoá các bill đó khỏi RTDB — archive là đường đọc duy nhất của ngày cũ.
  const orders = Object.values(byKey);
  return orders;
}

function demToppingDong(it, out){
  const qty = Number(it && it.qty)||0;
  ((it && it.toppings)||[]).forEach(t=>{
    const tid = t && (t.id || t._freeTpId);
    if(!tid) return;
    out[tid] = (out[tid]||0) + Math.max(1, Number(t.qty)||1) * qty;
  });
  return out;
}

function thChuanType(t){
  const s = String(t||'').toUpperCase();
  if(s === 'STOCK_IN') return 'RECEIVING';
  if(s === 'SALE') return 'CONSUMPTION';
  return TH_TYPES.includes(s) ? s : 'KHAC';
}

function thGomLedger(txs){
  const out = {};
  (txs||[]).forEach(tx=>{
    const itemId = tx.itemId; if(!itemId) return;
    const date = tx.businessDate || String(tx.createdAt||'').slice(0,10);
    if(!date) return;
    const loai = thChuanType(tx.type);
    out[itemId] = out[itemId] || {};
    const o = out[itemId][date] = out[itemId][date] || { CONSUMPTION:0, WASTE:0, RECEIVING:0, ADJUSTMENT:0, TRANSFER:0, LOC_SET:0, KHAC:0, soDong:0 };
    // Hoàn khi xoá bill trừ ngược vào CONSUMPTION (xem txConsumedQty).
    const dung = txConsumedQty({ ...tx, type: loai });
    if(dung !== null) o.CONSUMPTION += dung;
    else o[loai] += Math.abs(Number(tx.qty)||0);
    o.soDong++;
  });
  return out;
}

function thCongLedger(theoNgayCuaItem, tuKhongGomKhong, den){
  const t = { CONSUMPTION:0, WASTE:0, RECEIVING:0, ADJUSTMENT:0, TRANSFER:0, LOC_SET:0, KHAC:0, soDong:0 };
  Object.entries(theoNgayCuaItem||{}).forEach(([d, o])=>{
    if(d > tuKhongGomKhong && d <= den) TH_TYPES.concat('KHAC','soDong').forEach(k=>{ t[k] += Number(o[k])||0; });
  });
  return t;
}

function thPhieuCuaItem(counts, itemId){
  return (counts||[])
    .filter(c => c.status === 'approved')
    .map(c => {
      const d = (c.items||[]).find(x => x.itemId === itemId);
      return d ? { countId: c.id, date: c.businessDate || String(c.createdAt||'').slice(0,10),
                   qty: Number(d.countedBase)||0, expected: Number(d.expectedBase)||0,
                   variance: Number(d.varianceBase)||0, countedBy: c.countedBy||'' } : null;
    })
    .filter(x => x && x.date)
    .sort((a,b)=> a.date < b.date ? -1 : 1);
}

function thTinhMotKy(phieuDau, phieuCuoi, ledgerItem){
  const led = thCongLedger(ledgerItem, phieuDau.date, phieuCuoi.date);
  const tonDau = phieuDau.qty, tonCuoi = phieuCuoi.qty;
  const nhap = led.RECEIVING;
  const thucTe = tonDau + nhap - tonCuoi;
  const lyThuyet = led.CONSUMPTION;
  const haoHut = led.WASTE;
  const chenh = thucTe - lyThuyet;
  const chuaGiaiThich = thucTe - lyThuyet - haoHut;
  const batThuong = [];
  if(thucTe < 0) batThuong.push('Tiêu hao thực tế ÂM — tồn cuối lớn hơn tồn đầu cộng nhập. Nhiều khả năng đếm sót lần đầu, hoặc nhập hàng chưa ghi vào sổ.');
  if(lyThuyet > 0 && Math.abs(chuaGiaiThich) > TH_LECH_BAT_THUONG * lyThuyet)
    batThuong.push('Lệch chưa giải thích được vượt ' + Math.round(TH_LECH_BAT_THUONG*100) + '% so với định mức.');
  if(lyThuyet <= 0 && thucTe > 0) batThuong.push('Có tiêu hao thật nhưng định mức trừ ra 0 — món dùng nguyên liệu này chưa khai định mức.');
  if(led.ADJUSTMENT > 0) batThuong.push('Có điều chỉnh sổ giữa kỳ (' + fmtNum(led.ADJUSTMENT,1) + ') — số sổ đã bị sửa tay, đọc kỹ trước khi kết luận.');
  if(led.TRANSFER > 0) batThuong.push('Có chuyển kho giữa kỳ (' + fmtNum(led.TRANSFER,1) + ') — nếu chỉ đếm một vị trí thì con số này làm lệch kết quả.');
  return {
    kyTu: phieuDau.date, kyDen: phieuCuoi.date,
    soNgay: Math.max(0, Math.round((vnDate(phieuCuoi.date+'T12:00:00') - vnDate(phieuDau.date+'T12:00:00'))/86400000)),
    tonDau, tonCuoi, nhap, thucTe, lyThuyet, haoHutDaGhi: haoHut,
    dieuChinh: led.ADJUSTMENT, chuyenKho: led.TRANSFER, soDongLedger: led.soDong,
    chenh, chuaGiaiThich,
    pctChenh: lyThuyet > 0 ? chenh/lyThuyet*100 : null,
    heSo: lyThuyet > 0 ? thucTe/lyThuyet : null,
    countIdDau: phieuDau.countId, countIdCuoi: phieuCuoi.countId,
    batThuong
  };
}

function thTrungVi(arr){
  const a = (arr||[]).filter(x=>typeof x === 'number' && isFinite(x)).slice().sort((x,y)=>x-y);
  if(!a.length) return null;
  const m = Math.floor(a.length/2);
  return a.length % 2 ? a[m] : (a[m-1]+a[m])/2;
}

function thCV(arr){
  const a = (arr||[]).filter(x=>typeof x === 'number' && isFinite(x));
  if(a.length < 2) return null;
  const tb = a.reduce((s,x)=>s+x,0)/a.length;
  if(!(Math.abs(tb) > 0)) return null;
  const pv = a.reduce((s,x)=>s+(x-tb)*(x-tb),0)/(a.length-1);
  return Math.sqrt(pv)/Math.abs(tb);
}

function thDoTinCay(soKy, cv){
  if(soKy < TH_MIN_KY) return { muc:'chuaDu', nhan:'Chưa đủ dữ liệu', giaiThich:'Mới có '+soKy+' kỳ có đủ hai phiếu kiểm kê — cần ít nhất '+TH_MIN_KY+' kỳ mới nói được gì chắc chắn.' };
  if(cv != null && cv > TH_CV_MAX) return { muc:'daoDong', nhan:'Dao động mạnh', giaiThich:'Hệ số giữa các kỳ dao động '+fmtNum(cv*100,0)+'% — số trung bình chưa đáng tin, nên tìm nguyên nhân trước khi sửa định mức.' };
  return { muc:'du', nhan:'Đáng tin', giaiThich:soKy+' kỳ, dao động '+(cv==null?'—':fmtNum(cv*100,0)+'%')+'.' };
}

function thDoiChieu({ items, txs, counts, tuKey, denKey }){
  const ledger = thGomLedger(txs);
  const rows = (items||[]).map(it=>{
    const phieu = thPhieuCuaItem(counts, it.id).filter(p => (!tuKey || p.date >= tuKey) && (!denKey || p.date <= denKey));
    const led = ledger[it.id] || {};
    const base = { itemId: it.id, ten: it.name||'', donVi: it.unit||'', giaVon: Number(it.costPerUnit)||0,
                   soPhieu: phieu.length, cacKy: [], kyGanNhat: null,
                   heSoTrungVi: null, cv: null, soKy: 0, tinCay: null, duLieuDu: false, thieuLyDo: '' };
    if(phieu.length < 2){
      base.thieuLyDo = phieu.length === 0
        ? 'Chưa có phiếu kiểm kê nào (đã duyệt) đếm nguyên liệu này trong khoảng đang xem.'
        : 'Mới có 1 phiếu kiểm kê. Cần HAI lần đếm mới đo được đã dùng hết bao nhiêu giữa hai lần đó.';
      // Vẫn đưa ra phần ledger để nhìn được, nhưng KHÔNG gọi đó là "thực tế".
      const t = thCongLedger(led, tuKey ? _thLui1Ngay(tuKey) : '0000-00-00', denKey || '9999-12-31');
      base.chiCoLedger = { lyThuyet: t.CONSUMPTION, haoHutDaGhi: t.WASTE, nhap: t.RECEIVING, dieuChinh: t.ADJUSTMENT };
      return base;
    }
    for(let i=1;i<phieu.length;i++) base.cacKy.push(thTinhMotKy(phieu[i-1], phieu[i], led));
    base.kyGanNhat = base.cacKy[base.cacKy.length-1];
    const heSo = base.cacKy.map(k=>k.heSo).filter(x=>x!=null);
    base.soKy = heSo.length;
    base.heSoTrungVi = thTrungVi(heSo);
    base.cv = thCV(heSo);
    base.tinCay = thDoTinCay(base.soKy, base.cv);
    base.duLieuDu = true;
    base.coBatThuong = base.cacKy.some(k=>k.batThuong.length);
    return base;
  });
  // Nặng nhất lên đầu: lệch chưa giải thích được QUY RA TIỀN, vì 100g bột sữa và
  // 100g đường là hai mức thiệt hại rất khác nhau.
  rows.forEach(r=>{
    r.tienLech = r.kyGanNhat ? Math.abs(r.kyGanNhat.chuaGiaiThich) * r.giaVon : 0;
  });
  rows.sort((a,b)=> b.tienLech - a.tienLech);
  const coSo = rows.filter(r=>r.duLieuDu);
  return {
    rows,
    tongQuan: {
      soNguyenLieu: rows.length,
      soCoDuLieu: coSo.length,
      soThieuDuLieu: rows.length - coSo.length,
      soBatThuong: rows.filter(r=>r.coBatThuong).length,
      tienLechTong: coSo.reduce((s,r)=>s+r.tienLech,0)
    }
  };
}

function _thLui1Ngay(k){
  const d = vnDate(k+'T12:00:00'); d.setDate(d.getDate()-1); return dkey(d);
}

function thDoPhu(alerts, soLyBanRa, tuKey, denKey){
  const ds = (alerts||[]).filter(a => a.type === 'missing_recipe'
    && (!tuKey || (a.businessDate||'') >= tuKey) && (!denKey || (a.businessDate||'') <= denKey));
  const soLuotHut = ds.reduce((s,a)=>s+(Number(a.hitCount)||0), 0);
  const mon = {};
  ds.forEach(a=>{
    const k = (a.itemName||'?') + (a.size ? ' ('+a.size+')' : '');
    mon[k] = (mon[k]||0) + (Number(a.hitCount)||0);
  });
  const tong = Number(soLyBanRa)||0;
  return {
    soLuotHut, soLyBanRa: tong,
    doPhu: tong > 0 ? Math.max(0, (tong - soLuotHut)/tong) : null,
    monThieuDinhMuc: Object.entries(mon).map(([ten,soLuot])=>({ten, soLuot})).sort((a,b)=>b.soLuot-a.soLuot)
  };
}

async function thLoadDuLieu(startKey, endKey){
  const [items, txs, counts, alerts] = await Promise.all([
    loadInventoryItems(),
    fstore.collection('stock_transactions_gieogieo')
      .where('businessDate','>=',startKey).where('businessDate','<=',endKey).get()
      .then(s=>s.docs.map(d=>({id:d.id,...d.data()}))),
    // Phiếu kiểm kê: lấy RỘNG hơn khoảng đang xem 60 ngày về trước, vì "tồn đầu kỳ"
    // là phiếu gần nhất TRƯỚC ngày bắt đầu — cắt đúng khoảng thì kỳ đầu luôn thiếu mốc.
    fstore.collection('stock_counts_gieogieo')
      .where('businessDate','>=',_thLuiNgay(startKey,60)).where('businessDate','<=',endKey).get()
      .then(s=>s.docs.map(d=>({id:d.id,...d.data()}))),
    fstore.collection('alerts_gieogieo').where('type','==','missing_recipe').get()
      .then(s=>s.docs.map(d=>({id:d.id,...d.data()}))).catch(()=>[])
  ]);
  return { items, txs, counts, alerts };
}

function _thLuiNgay(k, n){
  const d = vnDate(k+'T12:00:00'); d.setDate(d.getDate()-n); return dkey(d);
}

function thLichSuBTP(prepTxs){
  const out = {};
  (prepTxs||[]).forEach(t=>{
    const id = t.prepId; if(!id) return;
    const d = t.businessDate || String(t.createdAt||'').slice(0,10); if(!d) return;
    const loai = String(t.type||'').toUpperCase();
    out[id] = out[id] || {};
    const o = out[id][d] = out[id][d] || { dung:0, huy:0, nau:0 };
    const q = Math.abs(Number(t.qty)||0);
    if(loai === 'CONSUMPTION') o.dung += (t.reversal === true ? -q : q);
    else if(loai === 'WASTE') o.huy += q;
    else if(loai === 'PRODUCTION') o.nau += q;
  });
  return out;
}

function thDoiChieuDuBao(forecasts, lichSuBTP){
  return (forecasts||[]).map(f=>{
    const ls = (lichSuBTP||{})[f.prepId] || {};
    const that = ls[f.date];
    if(!that) return { ...f, thucTeDung:null, thucTeHuy:null, saiSo:null, saiSoPct:null, chuaCoThucTe:true };
    const saiSo = (Number(f.duBao)||0) - that.dung;
    return { ...f, thucTeDung: that.dung, thucTeHuy: that.huy, thucTeNau: that.nau,
      saiSo, saiSoPct: that.dung > 0 ? saiSo/that.dung*100 : null,
      // "Đúng" nghĩa là đủ bán mà không phải đổ nhiều — không phải trúng phóc con số.
      duBan: (Number(f.tongKhaDung)||0) >= that.dung,
      chuaCoThucTe:false };
  });
}

function qlActiveStores(){ return QL_STORES.filter(s=>s.active!==false); }

function qlMultiStore(){ return QL_ALL || qlActiveStores().length > 1 || QL_VIEW !== 'gg01'; }

async function _expAll(coll){
  const snap = await fstore.collection(coll).get();
  return snap.docs.map(d=>({id:d.id, ...d.data()}));
}

async function _expRange(coll, startKey, endKey){
  const snap = await fstore.collection(coll)
    .where('businessDate','>=',startKey).where('businessDate','<=',endKey).get();
  return snap.docs.map(d=>({id:d.id, ...d.data()}));
}

async function _expSafe(label, fn, errors){
  try { return await fn(); }
  catch(err){ console.warn('[Trích xuất] '+label+' lỗi', err); errors.push({phan:label, loi:String(err.message||err)}); return null; }
}

function _expDateList(startKey, endKey){
  const out = [];
  let d = vnDate(startKey+'T12:00:00'), end = vnDate(endKey+'T12:00:00');
  while(d <= end){ out.push(dkey(d)); d.setDate(d.getDate()+1); }
  return out;
}

function _expInRange(v, startKey, endKey){
  if(!v) return false;
  const k = String(v).slice(0,10);
  return k >= startKey && k <= endKey;
}

function _expSummarizeOrders(ordersByDate){
  const out = {};
  Object.entries(ordersByDate).forEach(([date, list])=>{
    const day = { soBill: list.length, soLy: 0, doanhThu: 0, mon: {}, topping: {} };
    list.forEach(o=>{
      day.doanhThu += Number(o.total)||0;
      (o.itemsArray||[]).forEach(it=>{
        const qty = Number(it.qty)||0;
        const key = `${it.name||'?'}|${it.size||'-'}`;
        day.mon[key] = (day.mon[key]||0) + qty;
        day.soLy += qty;
        (it.toppings||[]).forEach(tp=>{
          const tn = tp.name || tp.id || '?';
          day.topping[tn] = (day.topping[tn]||0) + (Number(tp.qty)||qty||0);
        });
      });
    });
    out[date] = day;
  });
  return out;
}

function _expSummarizeStockTx(txs){
  const out = {};
  (txs||[]).forEach(tx=>{
    const d = tx.businessDate || String(tx.createdAt||'').slice(0,10) || 'khong-ro';
    const it = tx.itemId || 'khong-ro';
    out[d] = out[d] || {};
    out[d][it] = out[d][it] || { CONSUMPTION:0, WASTE:0, ADJUSTMENT:0, RECEIVING:0, TRANSFER:0, khac:0, soDong:0, net:0 };
    const b = out[d][it];
    const q = Number(tx.qty)||0;
    if(b[tx.type] !== undefined) b[tx.type] += q; else b.khac += q;
    b.soDong++; b.net += q;
  });
  return out;
}

function _expSummarizeBatches(batches, prepItems){
  const byId = {};
  (prepItems||[]).forEach(p=> byId[p.id] = p);
  return (batches||[]).map(b=>{
    const p = byId[b.prepId];
    const yieldMoiMe = p ? Number(p.batchYield)||0 : null;
    const ratio = Number(b.batchRatio)||0;
    const leRa = yieldMoiMe != null ? yieldMoiMe * ratio : null;
    const that = Number(b.qtyInitial)||0;
    return {
      id: b.id, businessDate: b.businessDate || String(b.startedAt||'').slice(0,10),
      prepCode: b.prepCode, prepName: b.prepName, unit: b.unit,
      soMe: ratio, leRaThuDuoc: leRa, canThucTe: that,
      lech: leRa != null ? +(that - leRa).toFixed(3) : null,
      lechPct: leRa ? +(((that - leRa) / leRa) * 100).toFixed(1) : null,
      conLai: Number(b.qtyRemaining)||0,
      status: b.status, staff: b.staff,
      startedAt: b.startedAt, finishedAt: b.finishedAt,
      // Nguyên liệu đã trừ để nấu mẻ này — dùng referenceId = id lô để soi ledger.
      nguyenLieuVao: p ? (p.batchInputs||[]).map(r=>({itemId:r.itemId, qtyMoiMe:Number(r.qty)||0, qtyMeNay:(Number(r.qty)||0)*ratio})) : null
    };
  });
}

function _expThuTrongTuan(dateKey){
  const d = vnDate(dateKey+'T12:00:00');
  return isNaN(d) ? null : _EXP_THU[d.getDay()];
}

function _expLichSuTheoNgay(dates, banHangTheoNgay, batches, prepTxs, specialDays){
  const sdMap = {};
  (specialDays||[]).forEach(d=> sdMap[d.date || d.id] = d);
  const meTheoNgay = {}, huyTheoNgay = {};
  (batches||[]).forEach(b=>{
    const d = b.businessDate || String(b.startedAt||'').slice(0,10);
    if(!d) return;
    (meTheoNgay[d] = meTheoNgay[d] || []).push({
      prepId: b.prepId, prepName: b.prepName, soMe: Number(b.batchRatio)||0,
      canThucTe: Number(b.qtyInitial)||0, conLai: Number(b.qtyRemaining)||0,
      batDau: b.startedAt, xongLuc: b.finishedAt, trangThai: b.status
    });
  });
  (prepTxs||[]).forEach(t=>{
    const d = t.businessDate || String(t.createdAt||'').slice(0,10);
    if(!d || String(t.type).toUpperCase() !== 'WASTE') return;
    (huyTheoNgay[d] = huyTheoNgay[d] || []).push({
      prepId: t.prepId, prepName: t.prepName, qty: Math.abs(Number(t.qty)||0), unit: t.unit, note: t.note||''
    });
  });
  return dates.map(d=>{
    const bh = banHangTheoNgay[d] || {};
    const sd = sdMap[d];
    return {
      ngay: d, thu: _expThuTrongTuan(d), ngayTrongThang: Number(d.slice(8,10)), thang: Number(d.slice(5,7)),
      // null = CHƯA KHAI. Không suy ra "ngày thường".
      ngayDacBiet: sd ? { loai: sd.loai, ten: sd.ten||'' } : null,
      soBill: bh.soBill||0, soLy: bh.soLy||0, doanhThu: bh.doanhThu||0,
      banTheoMon: bh.mon||{}, banTheoTopping: bh.topping||{},
      meDaNau: meTheoNgay[d] || [], banThanhPhamHuy: huyTheoNgay[d] || []
    };
  });
}

function _expTomTatTem(containers){
  return (containers||[]).map(c=>({
    code: c.code, itemId: c.itemId, itemName: c.itemName, unit: c.unit,
    dungTich: Number(c.baseQty)||0, trangThai: c.status,
    nhanLuc: c.receivedAt, moLuc: c.openedAt, hetLuc: c.finishedAt,
    hanSauKhiMo: c.expiresAt, soGioHanSauMo: Number(c.openShelfLifeHours)||0,
    quaHanKhiConMo: !!(c.status==='open' && c.expiresAt && vnDate(c.expiresAt) <= vnDate()),
    thuaKhiBaoHet: Number(c.wasteBase)||0, cachTinhThua: c.wasteBasis||'',
    lyDoBaoHet: c.finishReason||'', daQuetMa: !!c.finishScanned, canXemLai: !!c.needsReview,
    nguoiMo: c.openedBy||'', nguoiBaoHet: c.finishedBy||''
  }));
}

function _expHuongDanPhanTich(){
  return {
    boi_canh: 'Quán trà sữa mang đi Gieo Gieo. Mô hình kho 4 tầng: nguyên liệu thô → chế biến cấp 1 (bán thành phẩm) → topping → món bán. POS trừ kho TỰ ĐỘNG theo định mức ngay lúc thanh toán.',
    ba_con_so_khac_nhau: {
      ly_thuyet: 'Tổng CONSUMPTION trong stock_transactions — chính là lượng POS đã trừ theo định mức. Đây là "lẽ ra hết bao nhiêu".',
      thuc_te: 'tồn đầu + nhập − tồn cuối, đo bằng HAI phiếu kiểm kê ĐÃ DUYỆT (stock_counts, status=approved). Đây là "hết thật bao nhiêu".',
      hao_hut_da_ghi: 'Tổng WASTE — phần nhân viên đã khai đổ/hỏng. TÁCH RIÊNG, không trộn vào hai số trên.',
      chenh_chua_giai_thich: 'thực tế − lý thuyết − hao hụt đã ghi. Đây mới là phần cần đi tìm nguyên nhân.'
    },
    nhiem_vu: [
      '1. Tính tiêu hao thực tế của từng nguyên liệu theo từng kỳ (giữa hai lần kiểm kê).',
      '2. So với tiêu hao lý thuyết theo định mức.',
      '3. Tính chênh lệch, tỷ lệ chênh, và phần hao hụt đã được khai.',
      '4. Chỉ ra dữ liệu bất thường (đã gắn cờ sẵn ở doi_chieu_dinh_muc[].cacKy[].batThuong) và nêu giả thuyết nguyên nhân.',
      '5. Tính mức tiêu hao trung bình đáng tin: dùng TRUNG VỊ, nêu số kỳ và hệ số biến thiên.',
      '6. Chỉ ra nguyên liệu nào đang thất thoát nhiều nhất TÍNH THEO TIỀN, không phải theo số lượng.',
      '7. Chỉ ra món nào nhiều khả năng gây lệch (đối chiếu banTheoMon với nguyên liệu lệch).',
      '8. Đề xuất sửa định mức món (recipes_gieogieo.sizes[size][].qty).',
      '9. Đề xuất sửa định lượng mẻ chế biến (prep_items.batchInputs) và mẻ topping (topping_recipes.batchInputs).',
      '10. Đề xuất cỡ mẻ (batchYield) nếu lô cân thật lệch nhiều so với số khai.',
      '11. Phân tích tốc độ tiêu thụ bán thành phẩm/topping theo ngày và theo giờ nếu có.',
      '12. Phân tích tỷ lệ dư cuối ngày và tỷ lệ phải huỷ.',
      '13. Phân tích hạn sử dụng: tem quá hạn khi còn đang mở, phần thừa lúc báo hết (tem[].thuaKhiBaoHet).',
      '14. Dự báo nhu cầu từng ngày cho bán thành phẩm/topping.',
      '15. Tính riêng theo THỨ trong tuần (lich_su_theo_ngay[].thu).',
      '16. Xem xu hướng theo ngày trong tháng và theo tháng.',
      '17. Xem ngày đặc biệt (lich_su_theo_ngay[].ngayDacBiet) — null nghĩa là CHƯA KHAI, không phải ngày thường.',
      '18. Đề xuất số phần cần chuẩn bị mỗi ngày.',
      '19. Đề xuất số mẻ cần nấu (theo prep_items.batchYield hoặc yieldActualAvg nếu đã đủ 3 lô).',
      '20. Đề xuất thời điểm nấu (dựa prepTimeMinutes, shelfLifeType/shelfLifeHours và phân bố bill theo giờ).',
      '21. Đánh giá nguy cơ thiếu hàng / dư hàng / phải huỷ cho từng đề xuất.',
      '22. Đề xuất cách giảm thất thoát, ưu tiên hàng HSD ngắn, khó bảo quản, tỷ lệ huỷ cao, giá trị nguyên liệu cao.'
    ],
    bat_buoc: [
      'Luôn đọc do_phu_dinh_muc TRƯỚC khi kết luận về mức lệch. Độ phủ 70% nghĩa là 30% số ly bán ra KHÔNG trừ kho gam nào — phần đó rơi hết vào "chênh chưa giải thích", nên mọi tỷ lệ lệch đều bị thổi lên.',
      'Nguyên liệu có duLieuDu=false thì KHÔNG được đưa ra kết luận về tiêu hao thực tế — chỉ được nói là chưa đo được và cần thêm phiếu kiểm kê.',
      'Dưới 3 kỳ, hoặc hệ số biến thiên trên 20%: phải nói rõ "chưa đủ tin cậy", không được đưa một con số như thể đã chắc chắn.',
      'KHÔNG loại bỏ dòng bất thường khỏi phép tính rồi im lặng. Dòng bất thường đã được gắn cờ, hãy phân tích riêng và nói ra.',
      'Phân biệt rõ HAO HỤT VẬN HÀNH (đổ, hỏng, cân sai, lấy dư) với LỖI ĐỊNH MỨC (công thức khai sai) — hai nguyên nhân này xử lý khác hẳn nhau.',
      'Mọi đề xuất phải nêu: giá trị hiện tại → giá trị đề xuất → căn cứ (số kỳ, hệ số, độ dao động) → rủi ro nếu áp dụng sai.',
      'Nếu dữ liệu không đủ để trả lời một mục, hãy nói thẳng là không đủ và nêu CẦN THÊM GÌ (thêm phiếu kiểm kê, khai định mức cho món nào, ghi hao hụt kỹ hơn).'
    ]
  };
}

function _expNguyenTacDuLieu(){
  return {
    bon_tang: ['1. Dữ liệu gốc — cauHinh, duLieuTheoNgay: KHÔNG bị sửa, không bị lọc.',
               '2. Dữ liệu tính — tomTat, doi_chieu_dinh_muc, lich_su_theo_ngay: cộng lại từ tầng 1, luôn tính lại được.',
               '3. Phân tích — do Claude làm, nằm ngoài file này.',
               '4. Đề xuất — recipe_suggestions_gieogieo, có trạng thái de_xuat/da_ap_dung/tu_choi.'],
    khong_ghi_de: 'Công thức khai 50g mà phân tích ra 47g thì 50g vẫn nằm nguyên ở recipes_gieogieo. 47g nằm ở recipe_suggestions với trạng thái "de_xuat". Chỉ khi chủ quán bấm Áp dụng thì recipes mới đổi, và giá trị cũ được chép vào giaTriTruocKhiApDung nên luôn quay lại được.',
    du_lieu_bat_thuong: 'Không xoá, không bỏ qua. Được gắn cờ ở doi_chieu_dinh_muc[].cacKy[].batThuong kèm lý do, và vẫn nằm nguyên trong dữ liệu gốc.',
    moc_bat_dau_ghi_nhan: 'usage_tracking_start — từ ngày này quán chạy quy trình mới (tem kho từng chai + kiểm kê định kỳ). Dữ liệu trước mốc vẫn có trong file nhưng thuộc giai đoạn cũ, không nên trộn chung khi tính trung bình.'
  };
}

async function buildExportPayload(mode){
  const startKey = exportFrom, endKey = exportTo;
  const errors = [];
  const dates = _expDateList(startKey, endKey);
  const setStatus = (s)=>{ const el = document.getElementById('exportStatus'); if(el) el.textContent = s; };

  setStatus('Đang đọc danh mục & định mức...');
  const cfg = {};
  for(const c of EXPORT_CONFIG_COLLS){
    cfg[c] = await _expSafe(c, ()=>_expAll(c), errors) || [];
  }
  cfg['finance_gieogieo/current'] = await _expSafe('finance', async()=>{
    const d = await fstore.collection('finance_gieogieo').doc('current').get();
    return d.exists ? d.data() : null;
  }, errors);

  setStatus('Đang đọc menu...');
  const menu = await _expSafe('menu (RTDB)', async()=>{
    const [n,t,tp,f] = await Promise.all([
      db.ref('menu_gieogieo').once('value'), db.ref('menu_togo_gieogieo').once('value'),
      db.ref('toppings_gieogieo').once('value'), db.ref('food_menu_gieogieo').once('value')
    ]);
    return { menu_gieogieo:n.val()||{}, menu_togo_gieogieo:t.val()||{}, toppings_gieogieo:tp.val()||{}, food_menu_gieogieo:f.val()||{} };
  }, errors);

  setStatus('Đang đọc giao dịch kho / lô chế biến...');
  const rangeData = {};
  for(const c of EXPORT_RANGE_COLLS){
    rangeData[c] = await _expSafe(c, ()=>_expRange(c, startKey, endKey), errors) || [];
  }
  for(const c of EXPORT_SMALL_COLLS){
    const all = await _expSafe(c, ()=>_expAll(c), errors) || [];
    rangeData[c] = all.filter(x=> _expInRange(x.businessDate || x.date || x.createdAt, startKey, endKey));
  }
  rangeData['expenses_gieogieo'] = await _expSafe('expenses', async()=>{
    const snap = await fstore.collection('expenses_gieogieo').where('date','>=',startKey).where('date','<=',endKey).get();
    return snap.docs.map(d=>({id:d.id, ...d.data()}));
  }, errors) || [];
  rangeData['daily_ops_gieogieo'] = await _expSafe('daily_ops', async()=>{
    const docs = await Promise.all(dates.map(k=> fstore.collection('daily_ops_gieogieo').doc(k).get()));
    return docs.filter(d=>d.exists).map(d=>({id:d.id, ...d.data()}));
  }, errors) || [];

  setStatus('Đang đọc bill từng ngày...');
  const ordersByDate = {};
  for(const k of dates){
    const list = await _expSafe('bill '+k, ()=>fetchOrdersForDate(vnDate(k+'T12:00:00')), errors);
    ordersByDate[k] = list || [];
    setStatus('Đang đọc bill... '+k);
  }

  // [TIÊU HAO] Tem đang sống (sealed/open) không nằm trong khoảng ngày nhận hàng —
  // chai nhận từ tháng trước mà đang mở thì vẫn phải có trong file, vì nó đang giữ
  // hàng và đang chạy hạn sử dụng.
  const temDangSong = await _expSafe('tem đang mở/nguyên', async()=>{
    const snap = await fstore.collection('stock_containers_gieogieo').where('status','in',['sealed','open']).get();
    return snap.docs.map(d=>({id:d.id, ...d.data()}));
  }, errors) || [];
  const temTrongKy = rangeData['stock_containers_gieogieo'] || [];
  const temGop = [...temTrongKy];
  const daCo = new Set(temTrongKy.map(x=>x.id));
  temDangSong.forEach(x=>{ if(!daCo.has(x.id)) temGop.push(x); });

  setStatus('Đang đối chiếu định mức với kiểm kê...');
  // Đọc RIÊNG cho phần đối chiếu: phiếu kiểm kê phải lấy rộng hơn khoảng đang xem
  // (tồn đầu kỳ là phiếu gần nhất TRƯỚC ngày bắt đầu), nên không dùng lại rangeData.
  const doiChieu = await _expSafe('đối chiếu định mức', async()=>{
    const du = await thLoadDuLieu(startKey, endKey);
    const kq = thDoiChieu({ items: du.items, txs: du.txs, counts: du.counts, tuKey: startKey, denKey: endKey });
    const soLy = Object.values(_expSummarizeOrders(ordersByDate)).reduce((s,d)=>s+(d.soLy||0),0);
    kq.doPhu = thDoPhu(du.alerts, soLy, startKey, endKey);
    return kq;
  }, errors);

  // [DỰ BÁO] Dự báo đã lưu + kết quả thật của chính những ngày đó. Đây là mục §8
  // "dữ liệu dự báo trước đó và kết quả thực tế sau dự báo" — không có cặp này thì
  // không đánh giá được dự báo đang tốt lên hay xấu đi.
  const duBaoDaLuu = await _expSafe('dự báo đã lưu', async()=>{
    const snap = await fstore.collection(EXPORT_FORECAST_COLL)
      .where('date','>=',startKey).where('date','<=',endKey).get();
    return snap.docs.map(d=>({id:d.id, ...d.data()}));
  }, errors) || [];
  // Dự báo TOPPING lưu với khoá 'tp:<id>' — lịch sử của nó nằm ở bill chứ không ở
  // ledger bán thành phẩm, nên phải đếm riêng rồi gộp vào, nếu không mọi dòng dự
  // báo topping đều hiện "chưa có thực tế" dù ngày đó đã bán xong từ lâu.
  const tpLichSuExp = {};
  Object.entries(ordersByDate).forEach(([d, list])=>{
    const mix = {};
    (list||[]).forEach(o => (o.itemsArray||[]).forEach(it => demToppingDong(it, mix)));
    Object.entries(mix).forEach(([tid,q])=>{
      const k = 'tp:'+tid;
      (tpLichSuExp[k] = tpLichSuExp[k] || {})[d] = { dung:q, huy:0, nau:0 };
    });
  });
  const duBaoDoiChieu = thDoiChieuDuBao(duBaoDaLuu,
    { ...thLichSuBTP(rangeData['prep_transactions_gieogieo']), ...tpLichSuExp });

  setStatus('Đang cộng số liệu...');
  const tomTat = {
    banHangTheoNgay: _expSummarizeOrders(ordersByDate),
    khoTheoNgay: _expSummarizeStockTx(rangeData['stock_transactions_gieogieo']),
    loCheBien: _expSummarizeBatches(rangeData['prep_batches_gieogieo'], cfg['prep_items_gieogieo']),
    // Bảng tra id → tên, để đọc phần cộng sẵn ở trên mà không phải tự join.
    tenNguyenLieu: Object.fromEntries((cfg['inventory_items_gieogieo']||[]).map(i=>[i.id, {ten:i.name, donVi:i.unit, tonHienTai:Number(i.currentStock)||0, tonToiThieu:Number(i.minStock)||0, giaVon:Number(i.costPerUnit)||0}])),
    tenBanThanhPham: Object.fromEntries((cfg['prep_items_gieogieo']||[]).map(p=>[p.id, {ma:p.code, ten:p.name, donVi:p.unit, yieldMoiMe:Number(p.batchYield)||0, soNguyenLieuVao:(p.batchInputs||[]).length}]))
  };

  // [Trích xuất v2] Khối dựng sẵn để truy lệch BTP / NL
  const btp = _expSafe('btp theo ngày', async()=> _expBtpTheoNgay(dates, rangeData['daily_closings_gieogieo'], rangeData['prep_batches_gieogieo'],
    rangeData['prep_transactions_gieogieo'], cfg['prep_items_gieogieo']), errors);
  const payload = {
    _phienBan: _EXP_VERSION,
    btp_theo_ngay: await btp,
    ca_lam_viec: _expCaLamViec(rangeData['employee_shifts_gieogieo']),
    nl_dem_giao_ca: _expDemNlGiaoCa(rangeData['daily_closings_gieogieo'], rangeData['daily_openings_gieogieo']),
    dong_doi_chieu_nl: _expDongDoiChieu(rangeData['stock_transactions_gieogieo']),
    so_lech_theo_ngay: _expTomTatSoLech(rangeData['stock_anomalies_gieogieo']),
    _mota: 'Trích xuất dữ liệu Gieo Gieo để đối chiếu định mức / chế biến / tồn kho. Mọi số lượng theo đơn vị pha chế đã khai ở inventory_items.',
    huong_dan_phan_tich: _expHuongDanPhanTich(),
    nguyen_tac_du_lieu: _expNguyenTacDuLieu(),
    usage_tracking_start: (cfg['finance_gieogieo/current'] || {}).usageTrackingStart || null,
    // Kết quả TÍNH TOÁN (tầng 2) — luôn dựng lại được từ dữ liệu gốc bên dưới.
    doi_chieu_dinh_muc: doiChieu ? doiChieu.rows : null,
    do_phu_dinh_muc: doiChieu ? doiChieu.doPhu : null,
    tong_quan_lech: doiChieu ? doiChieu.tongQuan : null,
    lich_su_theo_ngay: _expLichSuTheoNgay(dates, _expSummarizeOrders(ordersByDate),
      rangeData['prep_batches_gieogieo'], rangeData['prep_transactions_gieogieo'],
      cfg['special_days_gieogieo']),
    tem_kho: _expTomTatTem(temGop),
    // Dự báo đã đưa ra ↔ chuyện đã thật sự xảy ra. `chuaCoThucTe:true` = ngày chưa
    // tới hoặc chưa có giao dịch nào — KHÔNG được hiểu là bán 0.
    du_bao_va_thuc_te: duBaoDoiChieu,
    _taoLuc: vnDate().toISOString(),
    _cuaHang: { id: QL_VIEW, ten: qlStoreName(QL_VIEW) },
    _khoang: { tuNgay: startKey, denNgay: endKey, soNgay: dates.length },
    _cheDo: mode,
    _loiKhiDoc: errors,
    cauHinh: cfg,
    menu,
    tomTat,
    duLieuTheoNgay: mode === 'full' ? { ...rangeData, orders: ordersByDate } : {
      // Bản gọn: giữ những thứ ít dòng mà giá trị chẩn đoán cao, bỏ 2 thứ nặng
      // nhất là từng bill và từng dòng ledger (đã có bản cộng sẵn ở "tomTat").
      prep_batches_gieogieo: rangeData['prep_batches_gieogieo'],
      stock_counts_gieogieo: rangeData['stock_counts_gieogieo'],
      daily_ops_gieogieo: rangeData['daily_ops_gieogieo'],
      shift_segments_gieogieo: rangeData['shift_segments_gieogieo'],
      daily_closings_gieogieo: rangeData['daily_closings_gieogieo'],
      alerts_gieogieo: rangeData['alerts_gieogieo'],
      receiving_records_gieogieo: rangeData['receiving_records_gieogieo'],
      daily_openings_gieogieo: rangeData['daily_openings_gieogieo'],
      stock_anomalies_gieogieo: rangeData['stock_anomalies_gieogieo'],
      duty_cases_gieogieo: rangeData['duty_cases_gieogieo']
    }
  };
  // Bỏ mục RỖNG/chết (dễ làm người đọc tưởng "không có dữ liệu" khi thật ra mục đó không còn nguồn) — ghi rõ ở _mucBoQua.
  const boQua = [];
  ['usage_tracking_start','du_bao_va_thuc_te'].forEach(k=>{ const v = payload[k]; if(v==null || (Array.isArray(v) && !v.length)){ delete payload[k]; boQua.push(k); } });
  if(payload.do_phu_dinh_muc && !payload.do_phu_dinh_muc.soLyBanRa){ delete payload.do_phu_dinh_muc; boQua.push('do_phu_dinh_muc'); }
  if(payload.tong_quan_lech && !payload.tong_quan_lech.soCoDuLieu){
    payload.doi_chieu_dinh_muc_ghiChu = 'doi_chieu_dinh_muc KHÔNG có dữ liệu: mục này tính từ stock_counts (phiếu kiểm kê đã duyệt) mà quy trình hiện tại không còn tạo. Dùng nl_dem_giao_ca (số đếm giao ca) + khoTheoNgay thay thế.';
    delete payload.doi_chieu_dinh_muc; boQua.push('doi_chieu_dinh_muc');
  }
  payload._mucBoQua = boQua;
  payload.huong_dan_phan_tich.khoi_moi_v2 = {
    btp_theo_ngay: 'Chuỗi BTP từng ngày: demHomTruoc + nauThem − dungTheoBill = soCuoiNgay; so với demCuoiNgay. tongKet[] có trung vị lệch, số ngày âm/dương, ngày nghi nhập sai. canhBao[] gắn sẵn cờ.',
    vu_lech: 'Hồ sơ vụ lệch ở duLieuTheoNgay.duty_cases_gieogieo: variance (âm=thiếu), allocations[] (người, %, cơ sở, độ tin cậy), pool[] (phần không ai chịu: recipe/unknown/unverified/dispute/waived), verification (người cân lại), status.',
    ca_lam_viec: 'Ai vào/ra ca lúc nào, kèm chức năng (pha chế/order) chụp lúc check-in; chucNang=null là ca ghi trước khi có chức năng. Dùng để biết ai có mặt trong khoảng giữa hai lần đếm. btp_theo_ngay có nguoiDem/demLuc cho từng lần đếm cuối ca.',
    nl_dem_giao_ca: 'Số đếm NL theo mã/vị trí lúc giao ca & đóng ngày (thay cho phiếu kiểm kê đã duyệt).',
    dong_doi_chieu_nl: 'Các dòng sổ của luồng cân đối chiếu NL khi nấu: mẻ nào, ai cân, lệch loại gì; bán trong lúc NL khoá cân; sổ ghi thiếu + người cân mốc trước; đã xác minh nhập sai.',
    so_lech_theo_ngay: 'Sổ lệch gộp theo ngày/loại; dòng gốc ở duLieuTheoNgay.stock_anomalies_gieogieo.',
    luu_y: 'Lệch ĐỀU cùng chiều nhiều ngày → nghi định mức/cỡ mẻ khai sai. Lệch VỌT một ngày → nghi nhập sai số đếm/cân. usageEvents chỉ có từ usageEventsTuNgay.'
  };
  return payload;
}

function _expMedian(a){ const v=a.filter(x=>Number.isFinite(x)).sort((x,y)=>x-y); if(!v.length) return null; const m=v.length>>1; return v.length%2?v[m]:(v[m-1]+v[m])/2; }

function _expR(n){ return Number.isFinite(n) ? Math.round(n*100)/100 : null; }

function _expDayOf(iso){ const t=vnDate(iso); return isNaN(t)?'':dkey(t); }

function _expBtpTheoNgay(dates, closings, batches, prepTxs, prepItems){
  const nameOf = {}; (prepItems||[]).forEach(p=> nameOf[p.id] = { ten:p.name, ma:p.code, donVi:p.unit, mePhai:Number(p.batchYield)||0 });
  const closeBy = {}; (closings||[]).forEach(c=> closeBy[c.businessDate||c.id] = c);
  const per = {};   // prepId → ngày → cộng dồn
  const acc = (pid, day)=>{ per[pid] = per[pid]||{}; return per[pid][day] = per[pid][day] || { nau:0, soMe:0, dung:0, bills:new Set(), theoLoaiSoBTP:{}, huyLo:0 }; };
  let ngayDauCoEvent = null;
  (batches||[]).forEach(b=>{
    if(!b.prepId) return;
    const q = Number(b.qtyInitial)||0;
    if(q > 0){ const a = acc(b.prepId, (b.finishedAt ? _expDayOf(b.finishedAt) : '') || b.businessDate || _expDayOf(b.startedAt)); a.nau += q; a.soMe++; }
    if(b.status==='cancelled' || b.status==='discarded'){ const a = acc(b.prepId, b.businessDate || _expDayOf(b.startedAt)); a.huyLo++; }
    (b.usageEvents||[]).forEach(e=>{
      if(e.type!=='consumed') return;
      const day = _expDayOf(e.at); if(!day) return;
      const a = acc(b.prepId, day); a.dung += Number(e.qty)||0; if(e.refId) a.bills.add(e.refId);
      if(!ngayDauCoEvent || day < ngayDauCoEvent) ngayDauCoEvent = day;
    });
  });
  (prepTxs||[]).forEach(t=>{
    if(!t.prepId) return;
    const day = t.businessDate || _expDayOf(t.createdAt); if(!day) return;
    const a = acc(t.prepId, day);
    const key = (t.reversal ? 'hoan_' : '') + String(t.type||'khac');
    const o = a.theoLoaiSoBTP[key] = a.theoLoaiSoBTP[key] || { qty:0, soDong:0 };
    o.qty = _expR(o.qty + (Number(t.qty)||0)); o.soDong++;
  });
  const ids = new Set([...Object.keys(per)]);
  (closings||[]).forEach(c=> (c.prepCountLines||[]).forEach(l=>{ if(l.prepId) ids.add(l.prepId); }));
  const rows = [], tongKet = {};
  ids.forEach(pid=>{
    const meta = nameOf[pid] || {};
    let truoc = null;
    const lechDs = [], nghi = [];
    dates.forEach(day=>{
      const l = ((closeBy[day]||{}).prepCountLines||[]).find(x=>x.prepId===pid);
      const a = (per[pid]||{})[day];
      if(!l && !a) return;
      const sc = l ? Number(l.systemQty) : null, dem = l ? Number(l.countedQty) : null, lech = l ? Number(l.varianceQty) : null;
      const nau = a ? _expR(a.nau) : 0, dung = a ? _expR(a.dung) : 0;
      const row = { prepId:pid, ten:meta.ten||(l&&l.prepName)||pid, donVi:meta.donVi||(l&&l.unit)||'', ngay:day,
        demHomTruoc:truoc, nauThem:nau, soMeNau:a?a.soMe:0, dungTheoBill:dung, soBillDung:a?a.bills.size:0,
        theoLoaiSoBTP:a?a.theoLoaiSoBTP:{}, loHuy:a?a.huyLo:0,
        soCuoiNgay:_expR(sc), demCuoiNgay:_expR(dem), lechKhiDem:_expR(lech), daBoKhiDem:l?_expR(Number(l.discardedQty)||0):null,
        phuongPhapCan:l?(l.weighMethod||''):'',
        // Ai đếm lượt cuối ca này (một người cho cả phiếu đếm) và lúc nào — để tách lệch theo người.
        nguoiDem:l?((closeBy[day]||{}).prepCountBy||''):'', nguoiDemId:l?((closeBy[day]||{}).prepCountByEmployeeId||''):'',
        demLuc:l?((closeBy[day]||{}).prepCountAt||''):'' };
      row.chenhChuoi = (truoc!=null && sc!=null && dung!=null) ? _expR(sc - (truoc + nau - dung)) : null;
      row.lechPctSo = (sc && sc>50 && lech!=null) ? _expR(lech/sc*100) : null;
      const canhBao = [];
      if(lech!=null && Math.abs(lech) > 300 && sc!=null && Math.abs(lech) > 0.5*Math.max(Math.abs(sc),1)) canhBao.push('dem_vot_so_voi_so');
      if(ngayDauCoEvent && day < ngayDauCoEvent) canhBao.push('chua_co_usageEvents_truoc_ngay_'+ngayDauCoEvent);
      if(row.chenhChuoi!=null && Math.abs(row.chenhChuoi) > 100) canhBao.push('chuoi_khong_khop');
      row.canhBao = canhBao;
      if(lech!=null) lechDs.push(lech);
      if(canhBao.includes('dem_vot_so_voi_so')) nghi.push({ ngay:day, lech:_expR(lech), dem:_expR(dem), so:_expR(sc) });
      if(dem!=null) truoc = dem;
      rows.push(row);
    });
    tongKet[pid] = { ten:meta.ten||pid, donVi:meta.donVi||'', soNgayCoDem:lechDs.length, trungViLech:_expR(_expMedian(lechDs)),
      soNgayAm:lechDs.filter(x=>x<-1).length, soNgayDuong:lechDs.filter(x=>x>1).length, ngayNghiNhapSai:nghi };
  });
  rows.sort((a,b)=> String(a.ten).localeCompare(String(b.ten),'vi') || a.ngay.localeCompare(b.ngay));
  return { usageEventsTuNgay:ngayDauCoEvent, ghiChu:'usageEvents (bill nào trừ BTP lô nào) chỉ có từ ngày usageEventsTuNgay; trước đó dungTheoBill=0 KHÔNG có nghĩa là không bán.', tongKet, theoNgay:rows };
}

function _expCaLamViec(shifts){
  const out = {};
  (shifts||[]).forEach(s=>{
    const day = s.businessDate || _expDayOf(s.checkedInAt); if(!day) return;
    (out[day] = out[day]||[]).push({ nhanVien:s.employeeName||'', nhanVienId:s.employeeId||'', vao:s.checkedInAt||'', ra:s.checkedOutAt||null,
      chucNang:Array.isArray(s.roles)?s.roles:null });
  });
  Object.values(out).forEach(a=> a.sort((x,y)=>String(x.vao).localeCompare(String(y.vao))));
  return out;
}

function _expDemNlGiaoCa(closings, openings){
  const out = {};
  const take = (doc, nguon)=>{
    const day = doc.businessDate || doc.id;
    Object.keys(doc).forEach(k=>{
      const arr = doc[k];
      if(!Array.isArray(arr) || !arr.length || !arr[0] || typeof arr[0]!=='object' || !('itemId' in arr[0]) || !('countedQty' in arr[0])) return;
      arr.forEach(l=>{ (out[day] = out[day]||[]).push({ nguon:nguon+'.'+k, itemId:l.itemId, ten:l.itemName||'', donVi:l.unit||'',
        viTri:l.locationId||'', dem:_expR(Number(l.countedQty)), soSo:_expR(Number(l.expectedQty ?? l.systemQty ?? NaN)),
        lechGhiNhan:_expR(Number(l.lossQty ?? l.varianceQty ?? NaN)), trangThai:l.status||'', lyDo:l.reasons||null }); });
    });
  };
  (closings||[]).forEach(c=> take(c,'daily_closings'));
  (openings||[]).forEach(c=> take(c,'daily_openings'));
  return out;
}

function _expDongDoiChieu(txs){
  return (txs||[]).filter(t=> t.prepRecon || t.prepReconVariance || t.prepReconSurplus || t.prepReconStage || t.prepWindowBatchId || t.entryErrorConfirmed)
    .map(t=>({ id:t.id, ngay:t.businessDate||_expDayOf(t.createdAt), at:t.createdAt||'', itemId:t.itemId, loai:t.type, qty:Number(t.qty)||0,
      meId:t.referenceId||'', nguoi:(t.responsibility&&t.responsibility.employeeName)||t.staff||'',
      kieuLech:t.varianceKind||'', dinhMuc:t.expectedQty!=null?Number(t.expectedQty):null, canXemLai:!!t.needsReview,
      banTrongLucKhoaChoMe:t.prepWindowBatchId||'', soBanGhiThieu:!!t.prepReconSurplus,
      nhapSai:t.entryErrorConfirmed?{ qty:t.entryErrorQty, phatHienOMe:t.entryErrorFoundInBatch, nguoiSua:t.entryErrorCorrectedBy }:null,
      mocTruoc:(t.previousWeighers||[]).map(w=>({ nguoi:w.employeeName, ma:w.code, me:w.batchId, luc:w.at })),
      ghiChu:t.note||'' }));
}

function _expTomTatSoLech(rows){
  const out = {};
  (rows||[]).forEach(r=>{
    const d = r.businessDate || _expDayOf(r.createdAt) || 'khong-ro';
    const k = (r.kind||r.loai||'khac');
    const o = ((out[d] = out[d]||{})[k] = (out[d][k] || { soDong:0, qty:0, theoNguyenLieu:{} }));
    const q = Number(r.qty)||0; o.soDong++; o.qty = _expR(o.qty + q);
    const id = r.itemName || r.itemId || '?'; o.theoNguyenLieu[id] = _expR((o.theoNguyenLieu[id]||0) + q);
  });
  return out;
}

function _expQuanTag(){ return qlMultiStore() ? QL_VIEW + '-' : ''; }

function _expFileName(mode){
  return `gieo-${_expQuanTag()}${mode==='full'?'daydu':'gon'}-${exportFrom}_den_${exportTo}.json`;
}

function _expSizeLabel(str){
  const kb = str.length / 1024;
  return kb > 1024 ? (kb/1024).toFixed(1)+' MB' : Math.round(kb)+' KB';
}

function downloadJsonFile(text, filename){
  const blob = new Blob([text], {type:'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click();
  setTimeout(()=>{ URL.revokeObjectURL(url); a.remove(); }, 3000);
}
