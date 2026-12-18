/* bed_no_nhom.v1.js — The cafe 33: NỢ PHÍ BED GẮN CHO CẢ NHÓM (người đặt ↔ người đi cùng).
 * Chủ dự án chốt 04/12/2026: khách né phí huỷ / phí vệ sinh bằng cách đổi người đặt thành người đi cùng (tạo tài khoản mới).
 *   - Nợ vẫn nằm ở hồ sơ người nợ (customers/{sđt}.pendingCleanFee / pendingCancelFee / pendingBedPickFee — không đổi cấu trúc).
 *   - Nhóm = các SĐT từng đi chung 1 lịch bed (người đặt ↔ từng người đi cùng), lưu 2 chiều ở bed_no_nhom/{sđt}.lien.{sđt khác}.
 *     Thêm: «người đi cùng mặc định» trên hồ sơ khách (customers.compPhone) và người đi cùng của lịch đang mở.
 *   - Ai trong nhóm đặt / thanh toán trước thì nợ của cả nhóm cộng vào bill đó; trả 1 lần → xoá nợ ở hồ sơ người nợ (không thu 2 lần).
 *   - Nợ phát sinh trước bản này: quetLichSu dò lịch bed cũ (RT + bản lưu trữ) một lần để nối nhóm.
 * Dùng chung: pos.html (POS TC33) + index.html (app khách). Không phụ thuộc biến toàn cục của app — truyền fstore / db vào.
 */
(function (root) {
  'use strict';
  var COLL = 'bed_no_nhom', CO_QUET = '_quet';
  var TRUONG = [   // các khoản phí bed gắn cho cả nhóm (chủ dự án chốt: huỷ muộn + vệ sinh + chọn ô bed)
    { field: 'pendingCancelFee', ten: 'Phí hủy muộn' },
    { field: 'pendingCleanFee', ten: 'Phí vệ sinh' },
    { field: 'pendingBedPickFee', ten: 'Phí chọn ô Bed' }
  ];
  function sdt(p) {
    var s = String(p || '').replace(/\D/g, '');
    if (s.indexOf('84') === 0 && s.length >= 11) s = '0' + s.slice(2);
    return s;
  }
  function hopLe(p) { return /^0\d{8,10}$/.test(p); }
  /** «0901 111 222, 0902333444» → ['0901111222', '0902333444'] (bỏ số không hợp lệ / trùng). */
  function tachSdt(chuoi) {
    var out = [];
    String(chuoi || '').split(/[,;\/\n]+/).forEach(function (x) { var p = sdt(x); if (hopLe(p) && out.indexOf(p) < 0) out.push(p); });
    return out;
  }
  function homNay() { var d = new Date(Date.now() + 7 * 3600e3); return d.toISOString().slice(0, 10); }

  /** Nối người đặt với từng người đi cùng (2 chiều). ngay: 'YYYY-MM-DD' (để tra). Trả Promise số cặp đã nối. */
  function ghiNhom(fs, nguoiDat, compPhone, ngay) {
    var a = sdt(nguoiDat), ds = tachSdt(compPhone).filter(function (p) { return p !== a; });
    if (!fs || !hopLe(a) || !ds.length) return Promise.resolve(0);
    ngay = String(ngay || homNay()).slice(0, 10);
    var ghi = [];
    ds.forEach(function (b) {
      var ua = { lien: {} }, ub = { lien: {} };
      ua.lien[b] = ngay; ub.lien[a] = ngay;
      ghi.push(fs.collection(COLL).doc(a).set(ua, { merge: true }));
      ghi.push(fs.collection(COLL).doc(b).set(ub, { merge: true }));
    });
    return Promise.all(ghi).then(function () { return ds.length; }).catch(function (e) { console.warn('[nợ nhóm] ghi', e); return 0; });
  }

  /** Các SĐT cùng nhóm với p (không gồm p): bed_no_nhom + người đi cùng mặc định (2 chiều) + themSdt (người đi cùng lịch đang mở).
   *  khach: hàm (sđt) → hồ sơ khách đã có trong máy (POS: customerMap) hoặc null; dsKhach: mảng hồ sơ để dò chiều ngược (tuỳ chọn). */
  function layNhom(fs, p, opt) {
    p = sdt(p); opt = opt || {};
    var nhom = [];
    var them = function (x) { x = sdt(x); if (hopLe(x) && x !== p && nhom.indexOf(x) < 0) nhom.push(x); };
    (opt.themSdt ? tachSdt(Array.isArray(opt.themSdt) ? opt.themSdt.join(',') : opt.themSdt) : []).forEach(them);
    var hs = opt.khach ? opt.khach(p) : null;
    if (hs && hs.compPhone) tachSdt(hs.compPhone).forEach(them);
    (opt.dsKhach || []).forEach(function (k) { if (k && k.compPhone && tachSdt(k.compPhone).indexOf(p) >= 0) them(k.phone || k.id); });
    if (!fs || !hopLe(p)) return Promise.resolve(nhom);
    return fs.collection(COLL).doc(p).get().then(function (s) {
      var d = s && s.exists ? (s.data() || {}) : {};
      Object.keys(d.lien || {}).forEach(them);
      return nhom;
    }).catch(function () { return nhom; });
  }

  /** Các khoản nợ bed trong 1 hồ sơ khách → [{ field, ten, amount }]. */
  function noCua(hs) {
    var out = [];
    TRUONG.forEach(function (t) { var n = parseInt(hs && hs[t.field], 10) || 0; if (n > 0) out.push({ field: t.field, ten: t.ten, amount: n }); });
    return out;
  }

  /** Nợ bed của NHÓM (không gồm chính p) → Promise [{ sdt, ten, fees:[{field, ten, amount}] }].
   *  opt.khach(sđt) đọc hồ sơ đã có trong máy; thiếu thì đọc customers/{sđt}. */
  function noNhom(fs, p, opt) {
    opt = opt || {};
    return layNhom(fs, p, opt).then(function (nhom) {
      return Promise.all(nhom.map(function (x) {
        var hs = opt.khach ? opt.khach(x) : null;
        var lay = hs ? Promise.resolve(hs) : (fs ? fs.collection('customers').doc(x).get().then(function (s) { return s.exists ? s.data() : null; }).catch(function () { return null; }) : Promise.resolve(null));
        return lay.then(function (h) {
          var fees = noCua(h);
          return fees.length ? { sdt: x, ten: String((h && (h.nickname || h.name)) || '').trim(), fees: fees } : null;
        });
      })).then(function (ds) { return ds.filter(Boolean); });
    });
  }

  /** Trả xong → xoá đúng các khoản đã thu ở hồ sơ người nợ. ds: [{ sdt, field }]. */
  function xoaNo(fs, ds) {
    var theo = {};
    (ds || []).forEach(function (x) { var p = sdt(x.sdt); if (!hopLe(p) || !x.field) return; (theo[p] = theo[p] || {})[x.field] = 0; });
    return Promise.all(Object.keys(theo).map(function (p) {
      return fs.collection('customers').doc(p).update(theo[p]).catch(function (e) { console.warn('[nợ nhóm] xoá', p, e); });
    }));
  }

  /** Dò lịch bed cũ MỘT lần (cờ bed_no_nhom/_quet) để nối nhóm cho nợ phát sinh trước bản này.
   *  Đọc từng ngày: RT bedBookings/{y}/{m}/{d}, không có thì bedBookings_archive/{y}/{m}/{d}. Trả Promise { ngay, cap } | null (đã dò). */
  function quetLichSu(db, fs, soNgay) {
    if (!db || !fs) return Promise.resolve(null);
    soNgay = soNgay || 120;
    var co = fs.collection(COLL).doc(CO_QUET);
    return co.get().then(function (s) {
      if (s.exists && s.data() && s.data().xong) return null;
      var ngay = [], goc = Date.now() + 7 * 3600e3;
      for (var i = 0; i <= soNgay; i++) ngay.push(new Date(goc - i * 864e5).toISOString().slice(0, 10));
      var cap = 0;
      var motNgay = function (k) {
        var y = k.slice(0, 4), m = k.slice(5, 7), d = k.slice(8, 10);
        var xuLy = function (bk) {
          return Promise.all(Object.keys(bk || {}).map(function (id) {
            var b = bk[id]; if (!b || !b.phone || !b.compPhone) return 0;
            return ghiNhom(fs, b.phone, b.compPhone, k).then(function (n) { cap += n; });
          }));
        };
        return db.ref('bedBookings/' + y + '/' + m + '/' + d).once('value').then(function (sn) {
          var v = sn && sn.val ? sn.val() : null;
          if (v && Object.keys(v).length) return xuLy(v);
          return fs.collection('bedBookings_archive').doc(y).collection(m).doc(d).get()
            .then(function (doc) { return doc.exists ? xuLy((doc.data() || {}).bookings) : 0; }).catch(function () { return 0; });
        }).catch(function () { return 0; });
      };
      // tuần tự từng lô 10 ngày — không dồn 120 lượt đọc cùng lúc lên máy POS
      var lo = [];
      for (var j = 0; j < ngay.length; j += 10) lo.push(ngay.slice(j, j + 10));
      return lo.reduce(function (pr, l) { return pr.then(function () { return Promise.all(l.map(motNgay)); }); }, Promise.resolve())
        .then(function () { return co.set({ xong: true, at: new Date().toISOString(), soNgay: soNgay, cap: cap }); })
        .then(function () { return { ngay: ngay.length, cap: cap }; });
    }).catch(function (e) { console.warn('[nợ nhóm] dò lịch sử', e); return null; });
  }

  var BedNoNhom = { VERSION: 1, COLL: COLL, TRUONG: TRUONG, sdt: sdt, tachSdt: tachSdt, ghiNhom: ghiNhom, layNhom: layNhom, noCua: noCua, noNhom: noNhom, xoaNo: xoaNo, quetLichSu: quetLichSu };
  root.BedNoNhom = BedNoNhom;
  if (typeof module !== 'undefined' && module.exports) module.exports = BedNoNhom;
})(typeof window !== 'undefined' ? window : globalThis);
