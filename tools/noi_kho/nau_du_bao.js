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
