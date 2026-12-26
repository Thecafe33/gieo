// Màn Ca làm việc + Chi phí của vỏ ↔ dữ liệu thật (đúng tên nhánh, đúng trường của POS đang chạy).
// Phần TÍNH: pos_ca_goc.v1.js (nguyên văn POS). Phần GHI: ở đây. Không có ?kho=emu thì file này không làm gì.
(function () {
  'use strict';
  const q = new URLSearchParams(location.search), N = window.NoiKho, GOC = document.currentScript.src;
  if (!N || q.get('kho') !== 'emu') return;

  // Chưa nối xong thì không cho chạy ca giả trong chế độ nối.
  const moCaVo = window.moCa;
  window.moCa = () => toast('Đang nối dữ liệu ca — thử lại sau giây lát');
  window.moCaSan = () => toast('Đang nối dữ liệu thật — mở ca trong màn Ca làm việc');
  const anThu = document.createElement('style');
  anThu.textContent = '#chan-thu,[onclick="moCaSan()"]{display:none!important}'
    + '[data-viec]:not(:last-child)>.viec{border-bottom:1px solid #f4f4f6}.viec.cho-ky .chu{opacity:1}.viec.cho-ky .chip-nut{flex-shrink:0}';
  document.head.append(anThu);

  let P = null, U = null, F = null, L = null;       // hàm tính · engine · fstore · đếm ly
  const C = { emp: [], caNay: [], chi: [], closing: null, opening: null };
  const sach = s => String(s == null ? '' : s).replace(/[<>"'`&\\]/g, '');   // tên từ Quản lý, vẽ vào chuỗi HTML của vỏ
  const nowIso = () => window.PosGoc.vnDate().toISOString();
  const ngay = () => P.posDateKey();
  const doc = (c, id) => F.collection(c).doc(id);
  const moRa = () => doc('daily_openings_gieogieo', ngay());
  const dongRa = () => doc('daily_closings_gieogieo', ngay());
  const them = (...v) => window.firebase.firestore.FieldValue.arrayUnion(...v);
  const empTheoPin = p => C.emp.find(e => e.pin === p) || null;
  const empTheoTen = t => C.emp.find(e => e.ten === t) || null;
  const dangCa = e => !!e && C.caNay.some(s => s.employeeId === e.id && !s.checkedOutAt);
  const daLam = e => !!e && C.caNay.some(s => s.employeeId === e.id);
  const ky = e => ({ staff: e.fullName, staffEmployeeId: e.id });
  const nguoiKet = () => empTheoTen(CA.giuKet);

  let ban = false;
  const chay = f => async function (...a) {
    if (ban) return toast('Đang xử lý, đợi giây lát');
    ban = true;
    try { return await f(...a); }
    catch (e) { console.error(e); toast('Chưa lưu được: ' + (e.message || e.code || e)); }
    finally { ban = false; }
  };
  // Mở màn (chỉ đọc) — không khoá, lỗi thì báo.
  const xem = f => async function (...a) {
    try { return await f(...a); }
    catch (e) { console.error(e); toast('Không tải được: ' + (e.message || e.code || e)); }
  };
  // Hỏi PIN đúng hộp của vỏ rồi trả về nhân viên; điều kiện theo luật POS (đang trong ca / có làm hôm nay).
  // Như POS đang chạy: nhập sai mã PIN 3 lần liên tiếp thì khoá CHỖ ĐÓ 60 giây (mỗi nơi ký đếm riêng).
  // Chỉ tính mã không phải của ai — đúng mã mà chưa check-in thì không tính. Mã quản lý không đổi.
  const KHOA_PIN = {};
  const conKhoa = o => Math.max(0, Math.ceil(((KHOA_PIN[o] || {}).den - Date.now()) / 1000)) || 0;
  const chuKhoa = o => 'Đang tạm khoá do nhập sai nhiều lần — thử lại sau ' + conKhoa(o) + ' giây';
  function demSai(o, pin, dung) {
    if (!/^\d{4}$/.test(pin)) return;
    const k = KHOA_PIN[o] || (KHOA_PIN[o] = { sai: 0, den: 0 });
    if (dung) k.sai = 0;
    else if (++k.sai >= 3) { k.sai = 0; k.den = Date.now() + 60000; toast('Nhập sai mã PIN 3 lần — tạm khoá 60 giây'); }
  }
  const hoiPinGoc = window.hoiPin;
  window.hoiPin = function (tieu, phu, ma, cb, ...them) {
    if (typeof ma !== 'function') return hoiPinGoc(tieu, phu, ma, cb, ...them);   // ô mã quản lý
    const o = 'hoi:' + String(tieu).split(' · ')[0];
    const noi = () => setTimeout(() => { $('pin-loi').textContent = chuKhoa(o); });
    return hoiPinGoc(tieu, phu, p => {
      if (conKhoa(o)) { noi(); return false; }
      demSai(o, p, !!empTheoPin(p) || p === MA_QL);
      if (conKhoa(o)) { noi(); return false; }
      return ma(p);
    }, cb, ...them);
  };
  const hoiNv = (tieu, phu, dk, sau) => hoiPin(tieu, phu, p => !!dk(empTheoPin(p)), p => chay(sau)(empTheoPin(p)));
  // Một mình trong ca thì khỏi nhập PIN (currentSignerPOS của POS đang chạy). Từ hai người trở lên luôn hỏi — không đoán ai làm.
  // Bước tiền (mở ca, giao két, bàn giao, đóng ngày, chi phí) và check-in / check-out dùng hoiNv: luôn nhập PIN.
  const motNguoi = () => { const s = C.caNay.filter(x => !x.checkedOutAt); return s.length === 1 ? C.emp.find(e => e.id === s[0].employeeId) || null : null; };
  // Đang kết ca thì mọi người đã check-out: người giữ két ký (phiên kết ca của POS đang chạy).
  const nguoiKy = () => motNguoi() || (daChot() && C.closing.status !== 'closed' && C.caNay.every(s => s.checkedOutAt) ? nguoiKet() : null);
  // setTimeout: có chỗ gọi khi đang giữ khoá `ban`, đợi khoá mở rồi mới ghi — như lúc đợi gõ PIN.
  const kyNv = (tieu, phu, dk, sau) => { const e = nguoiKy(); return e && dk(e) ? void setTimeout(() => chay(sau)(e), 0) : hoiNv(tieu, phu, dk, sau); };

  // Người mở ca: từ hai người trở lên thì chọn một người, nhập PIN MỘT lần, rồi ký thay cho mọi bước đầu ca (quỹ, đếm ly, kiểm kê,
  // hạn dùng, việc đầu ca, màn Kho đi từ việc đầu ca). Mở lại app thì lấy theo phiếu mở ca. Người đó đã check-out thì chọn người làm tiếp.
  let nhanMo = null;                                   // { id, ngay }
  const nguoiMo = () => [nhanMo && nhanMo.ngay === ngay() && nhanMo.id, C.opening && C.opening.staffEmployeeId]
    .map(id => id && C.emp.find(e => e.id === id)).find(dangCa) || null;
  const moAi = () => nguoiMo() || motNguoi();
  const kyMo = (tieu, phu, dk, sau) => { const e = moAi(); return e && dk(e) ? void setTimeout(() => chay(sau)(e), 0) : hoiNv(tieu, phu, dk, sau); };
  function chonNguoiMo(tiep) {
    const ds = CIN.map(c => ({ c, e: C.emp.find(e => e.id === c.nv) })).filter(x => x.e), tua = C.opening ? 'Ai làm tiếp việc đầu ca?' : 'Ai mở ca?';
    window.moCaAi = i => { const { e } = ds[i]; hoiNv(tua.slice(0, -1).replace('Ai', e.ten), 'Nhập PIN của ' + e.ten + ' một lần cho tất cả bước đầu ca.', x => x && x.id === e.id && dangCa(x), async () => { nhanMo = { id: e.id, ngay: ngay() }; await tiep(); }); };
    caTrang(tua, `<div class="ca-phu">Người được chọn nhập PIN một lần và chịu trách nhiệm ${C.opening ? 'các bước đầu ca còn lại' : 'toàn bộ: đếm quỹ, kiểm kê, hạn dùng, việc đầu ca'}.</div>`
      + ds.map((x, i) => caHang(esc(x.e.ten), 'Check-in ' + hm(x.c.vao), `moCaAi(${i})`, 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0')).join(''));
  }
  const canNguoiMo = tiep => CA.tt === 'mo' && !choBan() && !moAi() && CIN.length > 1 ? chonNguoiMo(tiep) : tiep();
  // Dòng «Lan mở ca» ở đầu mỗi màn đầu ca; chưa ghi phiếu mở ca thì còn đổi được người.
  function hienMo() {
    const e = nguoiMo(), dau = $('ca-cuon').querySelector('.dau-x');
    if (!e || CIN.length < 2 || !dau || $('mo-ai')) return;
    dau.insertAdjacentHTML('afterend', `<div class="mo-ai" id="mo-ai"><i>${viTat(e.ten)}</i><span><b>${esc(e.ten)}</b> phụ trách ${C.opening && C.opening.staffEmployeeId !== e.id ? 'việc đầu ca' : 'mở ca'}</span>${C.opening ? '' : '<button class="chip-nut" onclick="doiNguoiMo()">Đổi người</button>'}</div>`);
  }
  let demQuyVo = null;                                 // màn đếm quỹ của vỏ
  const demQuy = () => { demQuyVo(); hienMo(); };
  const caMoThat = () => !C.opening && !nguoiMo() && CIN.length > 1 ? chonNguoiMo(demQuy) : demQuy();

  // ── Đọc ─────────────────────────────────────────────────────────────────
  async function napNv() {
    const s = await F.collection('employees_gieogieo').where('active', '==', true).get();
    C.emp = s.docs.map(d => ({ id: d.id, ...d.data() })).map(e => ({ ...e, ten: sach(e.fullName) }));
    for (const k of Object.keys(NV)) delete NV[k];
    C.emp.forEach(e => { if (/^\d{4}$/.test(e.pin || '')) NV[e.pin] = e.ten; });
  }
  async function napCaNay() {
    const s = await F.collection('employee_shifts_gieogieo').where('businessDate', '==', ngay()).get();
    C.caNay = s.docs.map(d => ({ id: d.id, ...d.data() }));
    CIN.length = 0;
    for (const k of Object.keys(LUOT)) delete LUOT[k];
    C.caNay.sort((a, b) => String(a.checkedInAt).localeCompare(String(b.checkedInAt))).forEach(s => {
      const t = sach(s.employeeName);
      LUOT[t] = (LUOT[t] || 0) + 1;
      if (!s.checkedOutAt) CIN.push({ ten: t, vao: Date.parse(s.checkedInAt), id: s.id, nv: s.employeeId });
    });
  }
  async function napChi() {
    C.chi = await P.docChiNgayPOS(ngay());
    CHI.length = 0;
    C.chi.filter(e => e.status !== 'rejected' && e.status !== 'voided')
      .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))
      .forEach(e => {
        const r = P.raKetPOS(e), homNay = !!r && r.ngay === ngay();   // [Review 7 · A] theo ngày tiền rời két
        CHI.push({ dm: sach(e.category), tien: Number(e.amount) || 0, ht: e.paidDate === null ? 'Chưa trả' : homNay && P.isExpenseIncludedInCash(e) ? 'Tiền mặt' : 'Khác',
          gc: e.note || '', nv: sach(e.staff), ts: (homNay ? r.luc : Date.parse(e.createdAt)) || Date.now() });
      });
  }
  async function napDon() {
    await N.guiCho().catch(() => {});
    const [y, m, d] = ngay().split('-');
    const v = (await N.db.ref('orders_gieogieo/' + y + '/' + m + '/' + d).once('value')).val() || {};
    donNgay = Object.values(v).filter(b => b && b.trangThai !== 'huy' && !b.boSungCua);
    P.datDon(donNgay);
  }
  async function napSo() {
    const [o, c] = await Promise.all([moRa().get(), dongRa().get()]);
    // Không app nào xoá phiếu mở ca. Máy đã biết hôm nay mở ca mà lượt đọc bảo «chưa có» thì đó là bản cũ
    // (máy chủ giả lập thỉnh thoảng trả vậy ngay sau khi ghi) — không quay về «chưa mở ca».
    C.opening = o.exists ? o.data() : C.opening && C.opening.businessDate === ngay() ? C.opening : null;
    C.closing = c.exists ? c.data() : null;
    P.shiftState.businessDate = ngay();
    P.shiftState.opening = C.opening;
    P.shiftState.closing = C.closing;
    await P.loadSegmentsPOS(ngay());
  }
  function datCa() {
    const o = C.opening, c = C.closing, doan = P.doan(), mo = P.currentSegmentPOS();
    const cuoi = doan[doan.length - 1];
    Object.assign(CA, { tt: c && c.status === 'closed' ? 'dong' : o ? 'mo' : 'chua' });
    if (!o) { Object.assign(CA, { buoc: 0, quy: 0, giuKet: '', giuLai: 0, banGiao: 0, lech: 0 }); return; }
    Object.assign(CA, {
      quy: Number(o.openingCash) || 0, mo: Date.parse(o.createdAt) || Date.now(),
      giuKet: sach((mo && mo.custodianName) || (cuoi && (cuoi.nextCustodianName || cuoi.custodianName)) || o.staff),
      giuLai: Number(c && c.retainedAmount) || 0, banGiao: Number(c && c.handedOverAmount) || 0,
      lech: Number(c && c.finalVariance) || 0
    });
  }
  // Bước đầu ca còn dở (3 kiểm kê · 4 hạn dùng · 5 việc đầu ca). Số giữ như POS đang chạy; cả quán một kho nên không có bước 2.
  async function tinhBuoc() {
    if (!C.opening) return;
    if (await L.canDem('mo') || (await window.computeShiftInventoryCountLinesPOS('open')).length) CA.buoc = 3;
    else if (!C.opening.expiryCheckedAt && (await P.loadExpiryCheckLinesPOS()).length) CA.buoc = 4;
    else CA.buoc = 5;
  }
  const VIEC_QUAY = ['refill_below_min', 'count_handover'];
  async function napViec(pha) {
    const dau = pha === 'dau', s = dau ? C.opening : C.closing;
    // Cả quán một kho (23/12): việc tự kiểm quầy / đếm giao ca còn trong cấu hình cũ thì bỏ qua.
    const defs = (dau ? await P.computeOpeningChecklistPOS() : await P.computeClosingChecklistPOS()).filter(d => !VIEC_QUAY.includes(d.autoCheck));
    const xongIds = new Set(((s && s[dau ? 'checklistDone' : 'closeChecklistDone']) || []).map(x => x.id));
    const boIds = new Set(((s && s[dau ? 'checklistOverrides' : 'closeChecklistOverrides']) || []).map(x => x.id));
    VIEC[pha] = defs.map(d => ({ id: d.id, nhan: d.label, ten: sach(d.label), bat: d.blocking, phu: sach(d.detail), auto: d.autoCheck, giay: Math.max(0, Number(d.minDurationSec) || 0) }));
    defs.forEach(d => {
      delete VIEC_XONG[d.id];
      if (xongIds.has(d.id) || (d.autoCheck && d.done)) VIEC_XONG[d.id] = 'xong';
      else if (boIds.has(d.id)) VIEC_XONG[d.id] = 'bo';
    });
    if (DAU.ngay !== ngay()) { DAU.ngay = ngay(); DAU.dau.clear(); DAU.cuoi.clear(); }
    for (const id of [...DAU[pha].keys()]) if (VIEC_XONG[id] || !defs.some(d => d.id === id)) DAU[pha].delete(id);   // máy khác đã ký
  }
  async function napHet() {
    await Promise.all([napNv(), napCaNay(), napChi(), napSo()]);
    datCa();
    await tinhBuoc();
    if (C.opening) await napViec('dau');
    veThe();
  }
  function veThe() {
    veChanCa();
    const t = document.querySelector('.mc2-kinh');
    if (t) t.innerHTML = '<i></i>' + (CA.tt === 'dong' ? 'Đã đóng ngày' : CIN.length ? 'Trong ca · ' + CIN.map(c => esc(c.ten)).join(', ') : 'Chưa ai check-in');
  }

  // ── Chấm công ───────────────────────────────────────────────────────────
  async function vao(e) {
    const roles = Array.isArray(e.roles) ? e.roles.filter(r => typeof r === 'string' && r) : [];
    const payTerms = {
      payType: e.payType || null, hourlyRate: Number(e.hourlyRate) || 0, otEnabled: !!e.otEnabled,
      otThresholdHours: Number(e.otThresholdHours) || 8, otRate: Number(e.otRate) || 0,
      fixedMonthlySalary: Number(e.fixedMonthlySalary) || 0, snapshotAt: nowIso()
    };
    // Mã phiếu theo người + lượt trong ngày + phút: hai máy cùng bấm check-in một người thì ghi trùng MỘT phiếu, không thành hai ca.
    const luc = nowIso(), lan = C.caNay.filter(s => s.employeeId === e.id).length + 1;
    await doc('employee_shifts_gieogieo', [ngay(), e.id, lan, luc.slice(11, 16).replace(':', '')].join('_'))
      .set({ employeeId: e.id, employeeName: e.fullName, businessDate: ngay(), payTerms, roles, checkedInAt: luc, checkedOutAt: null });
    await napCaNay();
  }
  async function ra(e) {
    const s = C.caNay.find(x => x.employeeId === e.id && !x.checkedOutAt);
    if (!s) return;
    await doc('employee_shifts_gieogieo', s.id).update({ checkedOutAt: nowIso() });
    await napCaNay();
  }
  const pinO = () => {
    const v = $('cin-pin').value, e = empTheoPin(v);
    if (!v && cinHien()) { cinMo(); return null; }
    if (conKhoa('checkin')) { $('cin-loi').textContent = chuKhoa('checkin'); rungO($('cin-o')); return null; }
    demSai('checkin', v, !!e);
    if (!e) { $('cin-loi').textContent = v ? 'Sai mã PIN nhân viên' : 'Nhập mã PIN nhân viên'; rungO($('cin-o')); }
    return e;
  };
  const checkInThat = chay(async () => {
    const e = pinO(); if (!e) return;
    await napCaNay();
    if (dangCa(e)) return void ($('cin-loi').textContent = 'Bạn đã check-in rồi, chưa check-out lần trước');
    if (C.caNay.filter(s => s.employeeId === e.id).length >= 2) return void ($('cin-loi').textContent = 'Đã đạt tối đa 2 lần check-in/check-out trong hôm nay');
    await vao(e);
    cinBao(e.ten); veThe(); veCa();
  });
  const checkOutThat = chay(async () => {
    const e = pinO(); if (!e) return;
    await napCaNay();
    if (!dangCa(e)) return void ($('cin-loi').textContent = 'Bạn chưa check-in ca nào đang mở');
    // Người giữ két không rời quầy khi chưa bàn giao (còn người khác) / chưa kết ca (người cuối).
    if (CA.tt === 'mo' && CA.giuKet === e.ten) return CIN.length > 1 ? caGiao(true) : caKet();
    // Trong ca có bán món lúc hết lô bán thành phẩm → hỏi đã dùng gì rồi mới check-out (đúng POS đang chạy).
    if (await hoiBu(e)) return;
    await kiemHanRoiRa(e);
  });
  // true = đang hỏi; trả lời xong noi_bao gọi N.checkOutNv → hỏi tiếp hàng quá hạn rồi check-out.
  const hoiBu = async e => !!N.hoiBuRa && !!await N.hoiBuRa(gon(e), C.caNay.find(s => s.employeeId === e.id && !s.checkedOutAt));
  async function raHan(e) {
    await napCaNay();
    if (dangCa(e)) await ra(e);
    cinBao(e.ten, true); veThe(); veCa();
  }
  const kiemHanRoiRa = async e => { if (!await hoiHanRa(chay(() => kiemHanRoiRa(e)), e)) await raHan(e); };

  N.nguoiCoLam = pin => { const e = empTheoPin(pin); return daLam(e) ? { id: e.id, fullName: e.fullName } : null; };
  N.checkOutNv = async id => {
    const e = C.emp.find(x => x.id === id); if (e) await kiemHanRoiRa(e);
  };
  const gon = e => e && { id: e.id, fullName: e.fullName };
  N.motNguoi = () => gon(motNguoi());
  // Người ký sẵn ở màn Kho: đi từ việc đầu ca thì là người mở ca, không thì người duy nhất trong ca.
  const nguoiKho = () => ((veDau || N.khoTu) === 'dau' && moAi()) || motNguoi();
  N.nguoiKho = () => gon(nguoiKho());
  // Ký ở chuông / kiểm hạn: một mình thì khỏi PIN; coLam = chỉ cần có làm hôm nay, không thì phải đang trong ca.
  N.xinKy = (tieu, phu, coLam, sau) => {
    const e = coLam ? nguoiKy() : motNguoi();
    if (e && (!coLam || daLam(e))) return sau(gon(e));
    hoiPin(tieu, phu, p => coLam ? !!N.nguoiCoLam(p) : !!NV[p], async p => { const k = coLam ? N.nguoiCoLam(p) : await N.kyNhanVien(p); if (k) await sau(k); });
  };
  N.tenTheoPin = pin => { const e = empTheoPin(pin); return e ? e.fullName : ''; };
  N.kyNhanVien = async (pin, dangHien) => {            // người ký ở các màn Kho; dangHien = id người màn đang hiện tên
    if (pin === '__signer__') {
      await napCaNay();
      const m = nguoiKho();
      if (m && m.id === dangHien) return gon(m);
      toast('Người trong ca vừa thay đổi — bấm «Đổi người» rồi nhập PIN');
      return null;
    }
    const e = empTheoPin(pin);
    if (conKhoa('kho')) { toast(chuKhoa('kho')); return null; }
    demSai('kho', pin, !!e);
    if (!e) { toast(pin ? 'Sai mã PIN nhân viên' : 'Nhập PIN nhân viên'); return null; }
    await napCaNay();
    if (!dangCa(e)) { toast(e.ten + ' chưa check-in ca hôm nay — vào Ca làm việc để check-in trước'); return null; }
    return { id: e.id, fullName: e.fullName };
  };

  // ── Mở ca ───────────────────────────────────────────────────────────────
  let cho = null;                                     // PIN đã ký, chờ xử lý lệch quỹ
  async function ghiMoCa(lyDo) {
    const { e, quy, to, prev } = cho;
    if ((await moRa().get()).exists) { cho = null; await napHet(); return toast('Ngày hôm nay đã mở ca rồi'); }
    const d = {
      businessDate: ngay(), openingCash: quy, denominations: to, ...ky(e), createdAt: nowIso(),
      ...(prev ? { prevRetainedDate: prev.dateKey, prevRetainedAmount: prev.retainedAmount, prevVariance: quy - prev.retainedAmount } : {}),
      ...(lyDo ? { openingVarianceNote: lyDo, openingVarianceAcknowledged: true } : {})
    };
    // Hai máy cùng mở ca: máy bấm sau không được đè quỹ đầu ca của máy trước. Mất mạng thì giao dịch không chạy — vẫn cho mở như cũ.
    try {
      await F.runTransaction(async tx => {
        if ((await tx.get(moRa())).exists) throw Object.assign(new Error('Ngày hôm nay đã mở ca rồi'), { daMo: true });
        tx.set(moRa(), d);
      });
    } catch (err) {
      if (err.daMo) { cho = null; await napHet(); return toast(err.message); }
      if (err.code !== 'unavailable' && !/offline/i.test(err.message)) throw err;
      await moRa().set(d);
    }
    C.opening = P.shiftState.opening = d;
    await P.loadSegmentsPOS(ngay());
    await P.ensureOpeningSegmentPOS();
    cho = null;
    datCa(); veThe();
    toast(lyDo ? 'Đã mở ca — đã ghi nhận chênh lệch' : 'Đã mở ca');
    await dauCaThat(2);
  }
  // Hôm trước giao hết tiền thì quỹ đầu ca là 0đ — vẫn mở được như POS đang chạy (lệch với số giữ lại thì bước sau hỏi).
  const doiMenhGoc = window.doiMenh;
  window.doiMenh = function (k, ...a) { doiMenhGoc.call(this, k, ...a); if (k === 'mo') $('ca-ok').disabled = false; };
  function moCaXongThat() {
    const quy = tongMenh('mo'), to = { ...MENH.mo };
    const e0 = nguoiMo(), ghi = async e => {
      if (await N.coLuat() === false) return caTrang('Chưa mở ca được', '<div class="ca-phu">Máy chủ của quán chưa cài luật kho. Bán lúc này có thể trừ sai tồn mà không báo.</div><div class="ca-phu">Gọi người quản lý hệ thống, cài xong bấm «Thử lại».</div>',
        chamBuoc(1, 4, 'dauCa') + '<button class="nut" onclick="caMo()">Thử lại</button>');
      const prev = await P.loadPrevRetainedInfo(), nguong = await P.getCashTolerancePOS();
      cho = { e, quy, to, prev };
      const l = prev ? quy - prev.retainedAmount : 0;
      if (!prev || Math.abs(l) <= nguong) return ghiMoCa('');
      caTrang('Quỹ đầu ca không khớp', `<div class="the"><div class="dong-c"><span class="chu">Ca trước giữ lại</span><b>${fmt(prev.retainedAmount)}</b></div><div class="dong-c"><span class="chu">Bạn vừa đếm</span><b>${fmt(quy)}</b></div><div class="dong-c"><span class="chu">${l < 0 ? 'Thiếu' : 'Dư'}</span><b class="do-chu">${fmt(Math.abs(l))}</b></div></div>
        <div class="the"><div class="nhan-o">Nếu vẫn lệch sau khi đếm lại, ghi lý do</div><div class="o-nhap" id="lq-o"><input id="lq-ly" maxlength="200" placeholder="Lý do chênh lệch"></div></div>`,
        chamBuoc(1, 4, 'dauCa') + `<div class="hai"><button class="nut trang" onclick="caMo()">Đếm lại</button><button class="nut" id="lq-ok">Vẫn mở ca</button></div>`);
      $('lq-ok').onclick = chay(async () => {
        const ly = $('lq-ly').value.trim();
        if (!ly) return N.loiO($('lq-o'), 'Nhập lý do chênh lệch trước khi mở ca');
        await ghiMoCa(ly);
      });
      hienMo();
    };
    if (e0) return chay(ghi)(e0);                       // đã nhập PIN lúc nhận mở ca
    hoiNv('Mở ca · ' + fmt(quy), 'Nhập PIN của người giữ két đã check-in.', dangCa, ghi);
  }

  // ── Đếm hàng (giao ca, kiểm kê) ─────────────────────────────────────────
  const soGo = i => { const v = i.value.trim().replace(/\s/g, ''); return v === '' ? null : Number(v.replace(',', '.')); };
  // Món đã gắn dụng cụ thì chỉ có nút cân, chưa gắn mới có ô gõ (noi_can.v1.js).
  const dongSo = (l, i) => N.dongSo({ ma: 'k' + i, itemId: l.itemId, ten: l.itemName, phu: l.locationName || '', dv: l.unit, thuoc: `data-k="${i}" oninput="soDem()"` });
  function manSo(tua, phu, lines, nut, chan, thoat, xong) {
    caTrang(tua, `<div class="ca-phu">${phu}</div><div class="the">${lines.map(dongSo).join('')}</div>`,
      chan + `<button class="nut" id="dem-ok" disabled>${nut}</button>`, thoat);
    N.noiSo();
    $('dem-ok').onclick = chay(async () => {
      const so = lines.map((l, i) => soGo($('ca-cuon').querySelector(`input[data-k="${i}"]`)));
      if (so.some(x => x === null || !Number.isFinite(x) || x < 0)) return toast('Có ô đếm chưa hợp lệ');
      const le = lines.findIndex((l, i) => P.shiftInventoryCountIntegerPOS(l.unit) && !Number.isInteger(so[i]));
      if (le >= 0) return toast(lines[le].itemName + ' chỉ nhận số nguyên');
      await xong(so);
    });
  }
  // ── Đếm ly (noi_ly.v1.js) ───────────────────────────────────────────────
  const lyDau = () => L.mo({ luot: 'mo', tua: 'Đếm ly · Đầu ca', phu: 'Đếm số ly đang có. Máy không hiện số phải còn.', chan: chamBuoc(2, 3, 'dauCa'),
    xin: gui => kyMo('Đếm ly đầu ca', 'Nhập PIN người đếm (đang trong ca).', dangCa, gui), sau: () => kiemKeDau() });
  const lyCuoi = sau => L.mo({ luot: 'dong', tua: 'Đếm ly · Đóng ngày', phu: 'Đếm số ly còn lại trước khi đóng ngày. Máy không hiện số phải còn.', chan: chanKc(6),
    chiuTrach: CA.giuKet, xin: gui => kyNv('Đếm ly đóng ngày', 'Nhập PIN người đếm (có làm hôm nay).', daLam, gui), sau });
  async function kiemKeDau() { const kq = await veKiemKeDau(); hienMo(); return kq; }
  async function veKiemKeDau() {
    if (await L.canDem('mo')) return lyDau();
    const lines = await window.computeShiftInventoryCountLinesPOS('open');
    if (!lines.length) return dauCaThat(4);
    await N.napCan();
    if (lines.some(l => l.mode === 'tem')) return manKiemKe('open', lines);       // Engine 2 giao thêm món cân theo mã
    manSo('Kiểm kê đầu ca', 'Đếm các nguyên liệu Quản lý chọn kiểm mỗi ca.', lines, 'Xác nhận kiểm kê', chamBuoc(2, 3, 'dauCa'), undefined,
      so => kyMo('Kiểm kê đầu ca', 'Nhập PIN người đếm (đang trong ca).', dangCa, async e => {
        await ghiKiemKe('open', lines.map((l, i) => ({ itemId: l.itemId, itemName: l.itemName, unit: l.unit, expectedQty: l.expectedQty, countedQty: so[i], countedAt: nowIso(), weighings: N.lanCan('k' + i) })), e);
        await dauCaThat(4);
      }));
  }
  async function ghiKiemKe(pha, counted, e) {
    const mo = pha === 'open', ref = mo ? moRa() : dongRa(), truong = mo ? 'shiftInventoryOpenLines' : 'shiftInventoryCloseLines';
    const s = await ref.get(), cu = s.exists ? s.data() : {}, co = new Set(counted.map(l => l.itemId)), now = nowIso();
    const du = (cu[truong] || []).filter(l => !co.has(l.itemId)).concat(counted);
    const batch = F.batch();
    batch.set(ref, { [truong]: du, [mo ? 'shiftInventoryOpenAt' : 'shiftInventoryCloseAt']: now, [mo ? 'shiftInventoryOpenBy' : 'shiftInventoryCloseBy']: e.fullName,
      ...(mo ? {} : { shiftInventoryCloseRecountIds: [] }) }, { merge: true });
    batch.set(doc('shift_inventory_counts_gieogieo', ngay() + '_' + pha), { businessDate: ngay(), phase: pha, lines: du, ...ky(e), countedAt: now, pendingRecountItemIds: [] }, { merge: true });
    await batch.commit();
    await napSo();
    toast('Đã lưu số kiểm kê ' + (mo ? 'đầu' : 'cuối') + ' ca');
  }

  // ── Hạn dùng ────────────────────────────────────────────────────────────
  let hanAi = null;                   // người vừa nhập PIN để check-out: ký luôn các món quá hạn, không hỏi lại từng món
  const nguoiRa = () => (dangCa(hanAi) ? hanAi : null) || nguoiKy();
  const kyRa = (tieu, phu, dk, sau) => { const e = nguoiRa(); return e && dk(e) ? void setTimeout(() => chay(sau)(e), 0) : hoiNv(tieu, phu, dk, sau); };
  let hanDs = [], hanRa = null;       // hanRa = việc làm tiếp sau khi xử lý xong hàng quá hạn lúc check-out; null = đang kiểm đầu ca
  const veHan = () => hanRa ? hanRaThat() : hanThat();
  const theHan = () => hanDs.map((x, i) => `<div class="the"><div class="the-t"><b>${esc(x.name)}</b></div>
      <div class="ca-phu">${esc(x.code)} · ${x.expired ? 'đã hết hạn' : 'hết hạn hôm nay'}${N.chuGiaHan(x)}</div>
      <div class="hai" style="margin:0">${x.extendable ? `<button class="nut trang" data-han="${i}" data-giu="1">Còn dùng được</button>` : ''}<button class="nut do-nhat" data-han="${i}" ${x.extendable ? '' : 'style="grid-column:1/-1"'}>Bỏ đi</button></div></div>`).join('');
  const noiHan = () => $('ca-cuon').querySelectorAll('[data-han]').forEach(b => { b.onclick = () => hanChon(+b.dataset.han, !!b.dataset.giu); });
  // Check-out: còn hàng ĐÃ quá hạn thì xử lý trước (expiryAskOnCheckOut của POS đang chạy). true = đang hỏi, dừng check-out.
  // Không đọc được thì không chặn. `tiep` tự khoá lấy; gọi sau khi việc hiện tại đã mở khoá.
  async function hoiHanRa(tiep, e = null) {
    try { hanDs = await P.loadExpiryCheckLinesPOS({ expiredOnly: true }); }
    catch (err) { console.warn('[Hạn dùng] không đọc được — không chặn check-out', err); return false; }
    if (!hanDs.length) return false;
    hanRa = tiep; hanAi = e; moMan('m-ca'); veHanRa();
    return true;
  }
  async function hanRaThat() { const tiep = hanRa; if (!await hoiHanRa(tiep, hanAi)) { hanRa = hanAi = null; setTimeout(tiep, 0); } }
  function veHanRa() {
    caTrang('Còn hàng đã quá hạn', `<div class="ca-phu">${hanAi ? '<b>' + esc(hanAi.ten) + '</b> xử lý' : 'Xử lý'} trước khi check-out để ca sau không dùng nhầm.</div>${theHan()}`, '<button class="nut trang" onclick="veCa()">Quay lại</button>', 'veCa()');
    noiHan();
  }
  async function hanThat() {
    hanRa = hanAi = null;
    hanDs = await P.loadExpiryCheckLinesPOS();
    if (!hanDs.length) {
      await moRa().set({ expiryCheckedAt: nowIso() }, { merge: true });
      await napSo(); CA.buoc = Math.max(CA.buoc, 5);
      return viecDauThat();
    }
    caTrang('Kiểm hạn dùng', `<div class="ca-phu">Kiểm tra bằng mắt và mũi trước khi chọn.</div>${theHan()}`, chamBuoc(3, 3, 'dauCa'), 'veCa()');
    noiHan(); hienMo();
  }
  async function hanChon(i, giu) {
    const x = hanDs[i], nguon = hanRa ? 'pos_checkout' : 'pos_open';
    if (!giu && (hanRa ? nguoiRa() : moAi()) && N.hoiLai && !await N.hoiLai('Bỏ ' + x.name + '?', N.loiBo(x), 'Bỏ đi')) return;   // không có bước PIN thì hỏi lại, tránh chạm nhầm
    (hanRa ? kyRa : kyMo)(giu ? 'Gia hạn ' + x.name : 'Huỷ lô ' + x.name, 'Nhập PIN người kiểm (có làm hôm nay).', daLam, async e => {
      if (giu) return N.giaHan(x, e, nguon, chay(veHan));
      await N.boHan(x, e, 'Hết hạn — nhân viên xác nhận không dùng được (' + (hanRa ? 'trước check-out' : 'kiểm đầu ca') + ')');
      await veHan();
    });
  }

  // «Bỏ đi» làm ngay tại chỗ: lô bán thành phẩm thì huỷ, mã nguyên liệu thì báo hết (phần còn trên sổ thành hao hụt) — không bắt
  // sang Kho tìm lại đúng mã đó trong danh sách đang mở.
  N.boHan = (x, e, lyDo) => x.kind === 'item' ? N.baoHet(x.ref.id, gon(e), 'Hết hạn', false) : P.prepDiscardExpiredLotPOS(x.ref, x.left, e, lyDo);
  N.loiBo = x => 'Mã ' + x.code + (x.kind === 'item' ? ' sẽ báo hết, phần còn lại ghi hao hụt.' : ' sẽ huỷ và ghi hao hụt.');
  // Gia hạn ghi ngay (đã có người ký), rồi mở hộp in / dán tem; đóng hộp mới làm tiếp `sau`. Không giữ khoá trong lúc dán.
  // Chủ dự án chốt 25/12: lần đầu nhân viên tự gia hạn, từ lần hai phải có mã quản lý (thay luật 23/10 «không giới hạn số lần»).
  const lanHan = x => ((x.ref || {}).expiryExtensions || []).length;
  N.chuGiaHan = x => x.extendable && lanHan(x) ? `<br>Đã gia hạn ${lanHan(x)} lần — gia hạn nữa phải có mã quản lý` : '';
  N.giaHan = async (x, e, nguon, sau) => lanHan(x)
    ? hoiPin('Gia hạn lần ' + (lanHan(x) + 1) + ' · ' + x.name, 'Đã gia hạn ' + lanHan(x) + ' lần. Nhập mã quản lý để gia hạn thêm, không thì đóng lại rồi bỏ đi.', MA_QL, () => chay(giaHanNgay)(x, e, nguon + '_ql', sau))
    : giaHanNgay(x, e, nguon, sau);
  const giaHanNgay = async (x, e, nguon, sau) => {
    let o;
    try { o = await (x.kind === 'item' ? P.nlExtendOpenUnitPOS : P.prepExtendLotPOS)(x.ref, e, nguon); }
    catch (err) {
      if (err.code !== 'EXPIRY_CHANGED') throw err;
      // Máy khác vừa đổi hạn: lấy hồ sơ mới rồi đi lại từ đầu — lần kế tiếp phải đúng người duyệt.
      x.ref = { ...x.ref, expiresAt: null, expiryExtensions: [], ...err.meta.doc };   // hạn lấy hẳn từ máy chủ, không lặp mãi
      toast('Máy khác vừa gia hạn ' + x.name + ' — kiểm tra lại');
      return N.giaHan(x, e, nguon, sau);
    }
    x.ref = o;
    N.temHan.mo(x.kind, o, e).then(sau);
  };

  async function dauCaThat(n) {
    if (n === 1) return caMoThat();
    CA.buoc = Math.max(CA.buoc, n);
    if (n < 4) return kiemKeDau();
    if (n === 4) return hanThat();
    return viecDauThat();
  }

  // ── Việc đầu ca / cuối ca ───────────────────────────────────────────────
  const MAN = { stockcount_due: ["moKhoMan('openStockCountScreen','dau')", 'Đi kiểm kê ›'],
    prep_ready: ["moKhoMan('openPrepBatchScreen','dau')", 'Đi nấu ›'] };
  // Đánh dấu xong / bỏ qua nhiều việc rồi ký một lần. Chưa ký thì chưa tính là xong.
  const DAU = { ngay: '', dau: new Map(), cuoi: new Map() };           // mã việc → { at, lyDo }
  // Việc có đặt thời gian tối thiểu: chưa đứng làm đủ thì chưa cho đánh dấu xong (như POS đang chạy). Mốc bắt đầu ghi ở
  // checklist_activity_logs — đóng mở app không tính lại từ đầu; chưa đọc được mốc cũ thì tính từ lúc này.
  const GIO = new Map();                                   // mã nhật ký → mốc bắt đầu (ms)
  const maGio = (pha, id) => ngay() + '_' + (pha === 'dau' ? 'open' : 'close') + '_' + id;
  const nhatKyViec = ma => doc('checklist_activity_logs_gieogieo', ma);
  const conGiay = v => { const t = v.giay && !v.auto && GIO.get(maGio(phaViec(v.id), v.id)); return t ? Math.max(0, Math.ceil(v.giay - (Date.parse(nowIso()) - t) / 1000)) : 0; };
  const loiGio = e => console.warn('[giờ việc]', e);
  function batGio(pha) {
    VIEC[pha].filter(v => v.giay && !v.auto && !VIEC_XONG[v.id]).forEach(v => {
      const ma = maGio(pha, v.id); if (GIO.has(ma)) return;
      const luc = nowIso(), ref = nhatKyViec(ma);
      GIO.set(ma, Date.parse(luc));
      ref.get().then(d => {
        const cu = d.exists && !d.data().completedAt && Date.parse(d.data().startedAt);
        if (cu) return void GIO.set(ma, Math.min(cu, GIO.get(ma)));
        return ref.set({ businessDate: ngay(), phase: pha === 'dau' ? 'open' : 'close', stepKey: v.id, stepLabel: v.nhan, startedAt: luc, completedAt: null,
          durationSec: null, minRequiredSec: v.giay, metMinimum: null });
      }).catch(loiGio);
    });
  }
  const chuXong = s => s ? 'Còn ' + s + 's' : '✓ Đã làm xong';
  setInterval(() => document.querySelectorAll('#ca-cuon button[data-cho]').forEach(b => {
    const v = [...VIEC.dau, ...VIEC.cuoi].find(x => x.id === b.dataset.cho), s = v ? conGiay(v) : 0;
    b.disabled = !!s; if (b.textContent !== chuXong(s)) b.textContent = chuXong(s);
  }), 1000);
  const dongViecThat = v => `<div data-viec="${sach(v.id)}">${ruotViec(v)}</div>`;
  const ruotViec = v => {
    const tt = VIEC_XONG[v.id], d = DAU[phaViec(v.id)].get(v.id);
    if (d && !tt) return `<div class="viec xong cho-ky"><span class="o">${d.lyDo ? '–' : '✓'}</span><span class="chu"><b>${v.ten}</b><small>${d.lyDo ? 'Bỏ qua: ' + esc(d.lyDo) : 'Đã làm xong'} · chờ ký</small></span><button class="chip-nut" onclick="boDauViec('${v.id}')">Bỏ dấu</button></div>`;
    if (tt === 'xong' || tt === 'bo') return `<div class="viec xong"><span class="o">${tt === 'xong' ? '✓' : '–'}</span><span class="chu"><b>${v.ten}</b><small>${tt === 'bo' ? 'Đã bỏ qua có ghi lý do' : 'Đã xong'}</small></span></div>`;
    const di = v.auto && MAN[v.auto];
    return `<div class="viec lam"><span class="chu"><b>${v.ten}${v.bat ? ' <em>Bắt buộc</em>' : ''}</b>${v.phu ? `<small>${v.phu}</small>` : ''}</span>
      <div class="v-nut"><button class="v-bo" onclick="moBoViec('${v.id}')">Bỏ qua</button>${di ? `<button class="v-xong" onclick="${di[0]}">${di[1]}</button>` : v.auto ? '' : `<button class="v-xong" ${v.giay ? `data-cho="${v.id}" ` : ''}${conGiay(v) ? 'disabled ' : ''}onclick="viecXong('${v.id}')">${chuXong(conGiay(v))}</button>`}</div></div>`;
  };
  // Còn việc chờ ký thì nút chính thành «Ký N việc».
  function chanViec(pha) {
    const n = DAU[pha].size, cu = $('ky-viec'), nut = [...$('ca-bar').querySelectorAll('.nut')].find(b => b.id !== 'ky-viec');
    if (cu) cu.remove();
    if (!nut) return;
    nut.classList.toggle('an', n > 0);
    if (n) { nut.insertAdjacentHTML('afterend', `<button class="nut" id="ky-viec">Ký ${n} việc đã đánh dấu</button>`); $('ky-viec').onclick = () => kyViec(pha); }
  }
  function danhDau(id, d) {
    const pha = phaViec(id), v = VIEC[pha].find(x => x.id === id), o = [...$('ca-cuon').querySelectorAll('[data-viec]')].find(n => n.dataset.viec === id);
    if (d) DAU[pha].set(id, d); else DAU[pha].delete(id);
    if (v && o) o.innerHTML = ruotViec(v);
    chanViec(pha);
  }
  const viecDauGoc = window.viecDauCa;
  async function viecDauThat() {
    await napSo();
    await napViec('dau');
    CA.buoc = 5;
    batGio('dau');
    viecDauGoc();
    chanViec('dau'); hienMo();
    veThe();
  }
  const nguoiTick = pha => pha === 'dau' ? dangCa : daLam;
  function kyViec(pha) {
    const ds = VIEC[pha].filter(v => DAU[pha].has(v.id)); if (!ds.length) return;
    (pha === 'dau' ? kyMo : kyNv)('Ký ' + ds.length + ' việc', 'Nhập PIN người làm.', nguoiTick(pha), async e => {
      const dau = pha === 'dau', xong = [], bo = [];
      ds.forEach(v => { const d = DAU[pha].get(v.id); if (d) d.lyDo ? bo.push({ id: v.id, label: v.nhan, reason: d.lyDo, at: d.at, ...ky(e) }) : xong.push({ id: v.id, label: v.nhan, checkedAt: d.at, ...ky(e) }); });
      await (dau ? moRa() : dongRa()).set({
        ...(xong.length ? { [dau ? 'checklistDone' : 'closeChecklistDone']: them(...xong) } : {}),
        ...(bo.length ? { [dau ? 'checklistOverrides' : 'closeChecklistOverrides']: them(...bo) } : {}) }, { merge: true });
      // Bằng chứng đã đứng làm đủ giờ (Quản lý xem lại được) — ghi nền, không chặn.
      ds.forEach(v => {
        const d = DAU[pha].get(v.id), t = v.giay && !d.lyDo && GIO.get(maGio(pha, v.id)); if (!t) return;
        const giay = Math.max(0, Math.round((Date.parse(d.at) - t) / 1000));
        nhatKyViec(maGio(pha, v.id)).set({ completedAt: d.at, durationSec: giay, metMinimum: giay >= v.giay, staff: e.fullName, staffEmployeeId: e.id }, { merge: true }).catch(loiGio);
      });
      DAU[pha].clear();
      await napSo();
      if (dau) await viecDauThat(); else await kcThat(8);
      toast(bo.length ? 'Đã ghi — Quản lý sẽ thấy lý do bỏ qua' : 'Đã ghi ' + xong.length + ' việc');
    });
  }
  const phaViec = id => VIEC.dau.some(v => v.id === id) ? 'dau' : 'cuoi';

  // ── Xoá bill tiền mặt đã qua giao két ───────────────────────────────────
  // Đoạn cũ đã đếm xong nên số của nó giữ nguyên. CÓ lấy tiền két trả khách thì trừ vào đoạn đang giữ két;
  // bill ghi nhầm / ghi trùng (không trả tiền) thì không trừ — vì vậy phải hỏi.
  const doanGiu = async () => {
    let ds = [];
    try {
      const s = await Promise.race([F.collection('shift_segments_gieogieo').where('businessDate', '==', ngay()).get(), new Promise((ok, hong) => setTimeout(() => hong(new Error('chậm')), 4000))]);
      ds = s.docs.map(d => ({ id: d.id, ...d.data() }));
    } catch (e) {}
    if (!ds.length) ds = P.doan().slice();                       // mất mạng: dùng bản máy đang có
    ds.sort((a, b) => (a.seq || 0) - (b.seq || 0));
    return ds.filter(x => x.status === 'open').pop() || ds.pop() || null;
  };
  const laTM = x => String(x.method || '').includes('TIỀN MẶT');
  const tienGoc = d => d.method === 'TÍNH RIÊNG' ? (d.groups || []).filter(laTM).reduce((a, g) => a + (Number(g.total) || 0), 0) : laTM(d) ? Number(d.total) || 0 : 0;
  // Tiền mặt đã thu của đơn (vỏ) trước mốc `moc`: tiền gốc theo giờ bill, mỗi lần thêm topping theo giờ thu.
  const tienMat = (d, moc = Infinity) => ((d.created || d.ts) < moc ? tienGoc(d) : 0)
    + (d.addons || []).filter(x => laTM(x) && x.at < moc).reduce((a, x) => a + (Number(x.amount) || 0), 0);
  const hoiTra = (tien, bill) => new Promise(ok => {
    $('tk-phu').textContent = `Đơn ${bill} · ${fmt(tien)} tiền mặt`;   // không giải thích cách tính két cho nhân viên
    const chon = tra => () => { dongLop('o-traket'); ok(tra); };
    $('tk-tra').onclick = chon(true); $('tk-khong').onclick = chon(false);
    moLop('o-traket');
  });
  // Tiền trả khách nhớ trên máy tới khi máy chủ nhận; ghi đè cùng khoá nên gửi lại không trừ hai lần.
  const KHOA_HOAN = 'gg_hoan_treo';
  const dsHoan = () => { try { return JSON.parse(localStorage.getItem(KHOA_HOAN)) || []; } catch (e) { return []; } };
  const luuHoan = ds => { try { localStorage.setItem(KHOA_HOAN, JSON.stringify(ds)); } catch (e) { console.warn('[két] không nhớ được tiền trả khách', e); } };
  const boHoan = m => luuHoan(dsHoan().filter(x => !(x.id === m.id && x.quan === m.quan)));
  const ghiHoan = m => luuHoan(dsHoan().filter(x => !(x.id === m.id && x.quan === m.quan)).concat([m]));
  const dangGui = new Set(), dangXet = new Set();   // hai dấu riêng: xét xong là gửi được ngay
  const choToi = p => Promise.race([p, new Promise((ok, hong) => setTimeout(() => hong(new Error('máy chủ chậm')), 6000))]);
  // `cho`: đã trả tiền, lệnh huỷ chưa được xác nhận. Chốt khi biết kết quả huỷ.
  function chotHoan(id, tuChoi) {
    const m = dsHoan().find(x => x.id === id && x.quan === N.quan.storeId);
    if (!m || !m.cho) return guiHoan();
    delete m.cho;
    if (tuChoi) {
      m.v.chuaHuy = true;
      if (N.baoDoiChieu) N.baoDoiChieu('hoan_' + m.id, 'Đã trả tiền nhưng chưa xoá được bill', `Đơn ${m.v.bill}: đã trả khách ${fmt(m.v.tra)}, đơn vẫn còn trong sổ.`);
    }
    ghiHoan(m); guiHoan();
  }
  async function xetHoan(m) {
    const o = (await choToi(N.db.ref(m.path).once('value'))).val();
    if (o && o.trangThai === 'huy') return chotHoan(m.id, false);
    if (!(await N.dangHuy(m.path))) chotHoan(m.id, true);
  }
  function guiHoan() {
    if (!N.bat) return;
    for (const m of dsHoan()) {
      if (m.quan !== N.quan.storeId) continue;
      if (m.cho) { if (m.path && N.dangHuy && !dangXet.has(m.id)) { dangXet.add(m.id); xetHoan(m).catch(() => {}).finally(() => dangXet.delete(m.id)); } continue; }
      if (dangGui.has(m.id)) continue;
      dangGui.add(m.id);
      doc('shift_segments_gieogieo', m.doan).set({ hoanBill: { [m.id]: m.v } }, { merge: true })
        .then(() => boHoan(m))
        .catch(e => console.warn('[két] chưa ghi được tiền trả khách, sẽ gửi lại', e))
        .finally(() => dangGui.delete(m.id));
    }
  }
  setInterval(guiHoan, 30000);
  window.addEventListener('online', guiHoan);
  const choGui = setInterval(() => { if (!N.bat || !N.caSanSang) return; clearInterval(choGui); guiHoan(); }, 500);
  // Hỏi và NHỚ NGAY câu trả lời; trả về việc chốt (gọi khi biết kho nhận hay từ chối lệnh huỷ) hoặc null khi không phải trừ gì.
  N.traKet = async d => {
    const luc = d.created || d.ts;
    if (!P || d.bs || !cungNgay(luc, Date.now())) return null;
    const bill = (N.billCua && N.billCua(d.id)) || {};
    const tra = tienMat(d), doan = tra ? await doanGiu() : null;
    if (!doan || (Number(doan.seq) || 1) <= 1) return null;
    const tien = tienMat(d, Date.parse(doan.startAt));    // chỉ phần đã đếm ở lần giao két trước; phần thu trong đoạn này tự mất khi xoá bill
    if (!tien || !(await hoiTra(tra, d.bill))) return null;
    ghiHoan({ id: d.id, quan: N.quan.storeId, doan: P.segDocId(ngay(), doan.seq), path: bill.path, cho: true,
      v: { tien, tra, bill: d.bill, luc: nowIso(), boi: 'quản lý' } });
    return tuChoi => chotHoan(d.id, tuChoi);
  };
  // Lõi POS xếp cả phần thêm topping theo giờ của bill gốc; két thì theo giờ thu thật.
  let donNgay = [];
  const tinhDoan = async (seg, cat) => {
    const m = await P.computeSegmentExpectedPOS(seg, cat);
    const tu = (Number(seg.seq) || 1) <= 1 ? -Infinity : Date.parse(seg.startAt), trong = t => t >= tu && t < cat;
    let lech = 0;
    for (const b of donNgay) {
      const luc = Date.parse(b.createdAt);
      if (isNaN(luc)) continue;
      for (const x of Object.values(b.addons || {})) if (laTM(x) && !isNaN(Date.parse(x.at))) lech += (trong(Date.parse(x.at)) - trong(luc)) * (Number(x.amount) || 0);
    }
    const khoaDoan = P.segDocId(seg.businessDate || ngay(), seg.seq);
    const hoanBill = { ...(seg.hoanBill || {}), ...Object.fromEntries(dsHoan().filter(x => x.doan === khoaDoan && x.quan === N.quan.storeId).map(x => [x.id, x.v])) };
    const hoan = Object.values(hoanBill).reduce((a, x) => a + (Number(x.tien) || 0), 0);
    return hoan || lech ? { ...m, expected: m.expected + lech - hoan, cashSales: m.cashSales + lech } : m;
  };

  // ── Kết ca ──────────────────────────────────────────────────────────────
  let ket = null;                                      // { expected, seg, goc, m, nguong, moc }
  async function tinhKet() {
    await Promise.all([napDon(), napChi(), napSo()]);
    const seg = await P.ensureOpeningSegmentPOS(), nguong = await P.getCashTolerancePOS();
    // [02] Đã đối soát thì đoạn cuối đã đóng (seg = null) — vẫn tính theo ĐÚNG đoạn đó, không đổi sang công thức cả ngày
    // (đổi công thức là khoản hụt của ca trước hiện lại thành «có thay đổi», bắt đếm và ký lại).
    const goc = seg || (C.closing && C.closing.cashPassedAt ? P.doan().slice(-1)[0] || null : null);
    let m = null, expected;
    if (goc && (Number(goc.seq) || 1) > 1) { m = await tinhDoan(goc, Date.now()); expected = m.expected; }
    else expected = await P.computeExpectedCashPOS(ngay(), C.opening.openingCash);
    // Mốc bill / chi tiền mặt CẢ NGÀY: chỉ cái này đổi mới phải đếm lại (kể cả bill mới và chi mới bằng tiền nhau).
    const moc = { ban: P.cashSalesWindowPOS(ngay(), null, Infinity).total, chi: await P.cashExpensesWindowPOS(ngay(), null, Infinity) };
    return (ket = { expected, seg, goc, m, nguong, moc });
  }
  const conKhop = c => !!(c && c.cashPassedAt) && (c.finalCashSales == null ? Math.abs(Number(c.finalExpectedCash) - ket.expected) < 1
    : Math.abs(Number(c.finalCashSales) - ket.moc.ban) < 1 && Math.abs(Number(c.finalCashExpenses) - ket.moc.chi) < 1
      && (c.finalExpectedCash == null || Math.abs(Number(c.finalExpectedCash) - ket.expected) < 1));   // trả tiền khách ghi muộn: bán và chi không đổi mà số phải có đổi
  // Đếm mù: quầy chỉ biết có lệch hay không, số tiền lệch xem ở Quản lý.
  const coLech = () => !!(C.closing && C.closing.finalVariance) || P.doan().some(s => Number(s.variance));
  // Đã chốt số đếm (khớp hoặc hết 2 lần) thì khoá; đếm lại phải có mã quản lý. Có bill / chi mới sau khi chốt thì đếm lại bình thường.
  const daChot = () => !!(C.closing && C.closing.cashPassedAt);
  const demVo = window.caDoiSoat;
  let dangDem = false, moBangMa = false;
  // Đã chốt số đếm rồi mà có bill / chi tiền mặt mới → phải đếm lại, và báo Quản lý biết (như POS đang chạy). Mỗi lượt chốt một cảnh báo.
  const daBaoDemLai = new Set();
  function baoDemLai() {
    const c = C.closing; if (!daChot() || conKhop(c)) return;
    const ma = 'cash_recount_' + ngay() + '_' + Date.parse(c.cashPassedAt); if (daBaoDemLai.has(ma)) return;
    daBaoDemLai.add(ma);
    doc('alerts_gieogieo', ma).set({ type: 'cash_recount_forced', severity: 'warning', status: 'new', businessDate: ngay(), createdAt: nowIso(),
      title: 'Có bill / chi tiền mặt mới sau khi đã đối soát — đã bắt đếm lại' }, { merge: true })
      .catch(e => { daBaoDemLai.delete(ma); console.warn('[đếm lại] chưa báo được Quản lý', e); });
  }
  // Mỗi vòng đếm được 2 lần. Có bill / chi mới sau khi chốt là vòng mới: chỉ kể các lần đếm SAU lần chốt trước (vết cũ vẫn giữ).
  const lanVong = () => {
    const c = C.closing || {}, moc = Date.parse(c.cashPassedAt || '') || 0;
    return (c.attempts || []).filter(a => !moc || Date.parse(a.enteredAt || '') > moc).length;
  };
  const demKet = (lan = 0) => { baoDemLai(); dangDem = true; CA.lan = lan; CA.gc = ''; MENH.ket = {}; demVo(); };
  function caTienThat() {
    const chiTm = CHI.filter(c => c.ht === 'Tiền mặt');
    CA.heThong = ket ? ket.expected : 0;
    return { chiTm, tongChi: chiTm.reduce((a, c) => a + c.tien, 0) };
  }
  function caKetThat() {
    if (CIN.length > 1) return toast('Các nhân viên khác cần check-out trước');
    caTrang('Kết ca', `<div class="the"><h2>${CA.giuKet} là người cuối ca</h2><div class="ca-phu">${CA.giuKet} được check-out khi bắt đầu đối soát, sau đó đếm tiền và bàn giao.</div>${caNut('Đối soát tiền mặt', 'caBatDauKet()')}</div>`);
  }
  // Luật POS đang chạy: CHECK-OUT TRƯỚC rồi mới kết ca — giờ công không tính phần kết ca.
  const batDauKet = chay(async () => {
    const e = nguoiKet();
    if (!e) return toast('Không xác định được người giữ két');
    await napCaNay();
    if (C.caNay.some(s => !s.checkedOutAt && s.employeeId !== e.id)) return toast('Các nhân viên khác cần check-out trước');
    if (!daLam(e)) return toast(e.ten + ' chưa check-in hôm nay');
    if (dangCa(e)) {
      if (await hoiHanRa(() => batDauKet())) return;
      await ra(e);
    }
    veThe();
    await tinhKet();
    const c = C.closing || {}, khop = conKhop(c);
    if (khop && c.status === 'handed_over') return kcThat(8);
    if (khop) return kcThat(2);
    demKet(lanVong() ? 1 : 0);
  });
  const xacKet = chay(async () => {
    CA.dem = tongMenh('ket');
    await tinhKet();
    if (!dangDem && conKhop(C.closing)) return toast('Đã chốt số đếm — đếm lại phải có mã quản lý');
    const e = nguoiKet(), lech = CA.dem - ket.expected, dat = Math.abs(lech) <= ket.nguong;
    const truoc = moBangMa ? ((C.closing && C.closing.attempts) || []).length : lanVong(), het = !dat && truoc + 1 >= 2;
    const ghiChu = het ? String(CA.gc || '').trim().slice(0, 200) : '';
    const luc = nowIso(), attempt = { actualCash: CA.dem, expectedCash: ket.expected, variance: lech, passed: dat, ...ky(e), enteredAt: luc, ...(ghiChu ? { note: ghiChu } : {}), ...(moBangMa ? { managerUnlocked: true } : {}) };
    const chot = dat || het;
    const dong = {
      businessDate: ngay(), status: dat ? 'cash_passed' : (het ? 'cash_variance_recorded' : 'pending'), attempts: them(attempt),
      ...(chot ? { cashPassedAt: luc, finalActualCash: CA.dem, finalExpectedCash: ket.expected, finalVariance: lech, closingStaff: e.fullName,
        finalCashSales: ket.moc.ban, finalCashExpenses: ket.moc.chi,
        varianceAccepted: het || null, varianceNote: ghiChu || null, attemptCount: truoc + 1 } : {})
    };
    if (!chot) { await dongRa().set(dong, { merge: true }); CA.lan = 1; await napSo(); toast('Số tiền chưa khớp — còn 1 lần đếm'); return demVo(); }
    // [01] Sổ kết ca và đoạn ca ghi CÙNG NHAU — không để đã đối soát mà đoạn ca còn mở (hoặc ngược lại).
    const b = F.batch(), s = ket.goc;
    if (s) {
      b.set(doc('shift_segments_gieogieo', P.segDocId(ngay(), s.seq)), {
        endAt: luc, endType: 'close', endCash: CA.dem, expectedEndCash: ket.expected, variance: lech, withinTolerance: dat,
        ...(het ? { varianceAccepted: true, varianceNote: ghiChu } : {}),
        ...(ket.m ? { cashSales: ket.m.cashSales, cashExpenses: ket.m.cashExpenses, unattributedSales: ket.m.unattributedSales || 0 } : {}),
        closingStaff: e.fullName, closingStaffId: e.id, status: 'closed'
      }, { merge: true });
      Object.assign(dong, { segmentCount: Number(s.seq) || 1, lastSegmentStartCash: Number(s.startCash) || 0 });
    }
    b.set(dongRa(), dong, { merge: true });
    await b.commit();
    CA.lech = lech; dangDem = moBangMa = false;
    await napSo();
    toast(dat ? 'Đã đối soát tiền mặt' : 'Đã ghi nhận mức lệch — Quản lý sẽ xem lại');
    await kcThat(2);
  });

  const kcGoc = window.kc;
  async function kcThat(n) {
    if (n === 1) {
      await tinhKet();
      if (!conKhop(C.closing)) return demKet(lanVong() ? 1 : 0);
      return hoiPin('Đếm lại tiền', 'Đã chốt số đếm. Muốn đếm lại phải nhập mã quản lý.', MA_QL, () => { moBangMa = true; demKet(); });
    }
    dangDem = moBangMa = false;
    await napSo();
    if (n === 7 && N.hoiBuKet && await N.hoiBuKet()) return;   // hỏi «dùng bù» trước bàn giao
    if (n < 5) n = 5;
    if (n === 5) return napBtp();
    if (n === 6) return kiemKeCuoi();
    if (n === 7) {
      if (!(C.closing && C.closing.bankPassedAt)) {
        await napDon();
        const bank = P.computeExpectedBankPOS(ngay());
        await dongRa().set({ status: 'bank_passed', bankPassedAt: nowIso(), bankAutoConfirmed: true, finalExpectedBank: bank, finalActualBank: bank, finalBankVariance: 0, ...(bank <= 0 ? { bankSkipped: true } : {}) }, { merge: true });
        await napSo();
      }
      CA.dem = Number(C.closing.finalActualCash) || 0;
      CA.lech = Number(C.closing.finalVariance) || 0;
      return kcGoc(7);
    }
    return manDong();
  }

  // Bán thành phẩm: cân từng lô. Lô quá hạn bỏ riêng lô đó (engine tự huỷ lô quá hạn), lô còn hạn cân như thường.
  let btpDs = [], btpO = 0;
  const r2 = v => Math.round(v * 100) / 100;
  // «Quá hạn» xét theo một mốc giờ: số sổ, số cân và số đổ bỏ của một lượt chốt phải cùng mốc.
  const quaHan = (b, luc = Date.now()) => b.shelfLifeType === 'endOfDay' || (!!b.expiresAt && vnDate(b.expiresAt) <= vnDate(luc));
  const soConHan = (l, luc) => r2(l.activeBatches.filter(b => !quaHan(b, luc)).reduce((s, b) => s + (Number(b.qtyRemaining) || 0), 0));
  // Sổ của lô ngay lúc đọc số cân (số trừ khi bán nằm ở realtime) — để bán thêm sau khi cân không bị tính thành lệch.
  const mocLo = (prepId, lotId) => U.units.ref(prepId).child(lotId).once('value')
    .then(s => (s.val() ? Math.max(0, Number(s.val().unitBase) || 0) : null)).catch(() => null);
  // Số trừ khi bán nằm ở realtime: đọc thẳng từ đó (một lượt mỗi loại) thay vì ghi lại bản lô mỗi lần so.
  async function soRT(ds) {
    await Promise.all(ds.map(async l => {
      const rt = (await U.units.ref(l.prepId).once('value')).val() || {};
      l.activeBatches = l.activeBatches.map(b => (rt[b.id] && Number.isFinite(Number(rt[b.id].unitBase)) ? { ...b, qtyRemaining: Math.max(0, Number(rt[b.id].unitBase)) } : b));
    }));
  }
  // Trừ phần bán sau lúc cân khỏi số cân rồi đặt số sổ mới. Lô quá hạn bỏ riêng, không tính vào số phải khớp.
  async function khopSo(ds, chotLuc) {
    for (const l of ds) {
      for (const b of l.activeBatches) {
        const luc = await l.moc[b.id], nay = Math.max(0, Number(b.qtyRemaining) || 0);
        if (luc != null && l.batchQty[b.id] > 0) l.batchQty[b.id] = Math.max(0, r2(l.batchQty[b.id] - (luc - nay)));
        l.moc[b.id] = nay;
      }
      l.sysQty = soConHan(l, chotLuc);
    }
  }
  async function chotSo(ds, luc) { await N.guiHet(); await soRT(ds); await khopSo(ds, luc); }
  function dongBtp(l) {
    const x = { ...l, perBatch: true, batchQty: {}, batchDone: {}, batchWeighings: {}, weighings: [], discardAll: false, counted: null, moc: {} };
    l.activeBatches.forEach(b => { x.batchQty[b.id] = quaHan(b) ? 0 : null; x.batchWeighings[b.id] = []; });
    x.sysQty = soConHan(x);
    return x;
  }
  // Máy khác nấu thêm giữa lúc đang đếm: thêm đúng lô / loại mới vào danh sách để cân, số đã cân giữ nguyên.
  function themLoMoi(moi) {
    let them = 0;
    for (const m of moi) {
      const l = btpDs.find(x => x.prepId === m.prepId);
      if (!l) { btpDs.push(dongBtp(m)); them++; continue; }
      for (const b of m.activeBatches) {
        if (l.activeBatches.some(x => x.id === b.id)) continue;
        l.activeBatches = l.activeBatches.concat([b]); l.batchQty[b.id] = quaHan(b) ? 0 : null; l.batchWeighings[b.id] = []; l.counted = null; them++;
      }
    }
    return them;
  }
  async function napBtp() {
    let ds;
    try {
      await N.guiHet(); await N.napCan();
      ds = (await P.computePrepCountLinesPOS()).filter(l => l.activeBatches.length);
      await soRT(ds);
    } catch (e) { return toast('Chưa đếm được — ' + e.message); }
    btpDs = ds.map(dongBtp);
    if (!btpDs.length) return kcThat(6);
    btpO = 0; veBtpThat();
  }
  function veBtpThat() {
    btpDs[btpO].activeBatches.forEach(b => { if (quaHan(b)) btpDs[btpO].batchQty[b.id] = 0; });   // vừa quá hạn: không còn gì để cân
    const l = btpDs[btpO], cuoi = btpO === btpDs.length - 1, du = l.activeBatches.every(b => l.batchQty[b.id] !== null);
    // Lời nhắc cân lại đứng yên trên màn tới khi cân xong; không nói số, không nói thừa hay thiếu (cân mù).
    const nhacLai = l.recountDone && l.counted === null ? `<div class="ly-bao"><b>Cân lại ${esc(l.prepName)} một lần nữa.</b><br>Cân từng lô như lần đầu rồi bấm tiếp.</div>` : '';
    caTrang('Đếm bán thành phẩm', `${nhacLai}<div class="ca-phu">${btpO + 1}/${btpDs.length} loại · cân từng lô.${l.activeBatches.some(quaHan) ? ' Lô quá hạn phải bỏ, lô còn hạn cân như thường.' : ''}</div>${btpO ? `<button class="chip-nut" style="margin-bottom:10px" id="btp-lui">‹ Xem lại loại trước</button>` : ''}
      <div class="the"><div class="the-t"><b>${esc(l.prepName)}</b><span class="tag">${l.activeBatches.length} lô</span></div>${l.activeBatches.map(b => {
        const v = l.batchQty[b.id], het = v === 0, can = v !== null && !het;
        return `<div class="dem-l"><div class="ca-row"><span><b>Mã lô ${esc(b.batchCode || b.id)}</b></span>${can ? `<span class="bt-tt can">✓ Đã cân ${fmtG(v)} ${esc(l.unit || '')}</span>` : het ? `<span class="bt-tt het">${quaHan(b) ? '✕ Quá hạn — bỏ' : '✓ Đã báo hết'}</span>` : '<span class="bt-tt">Chưa làm</span>'}</div>
        ${quaHan(b) ? '' : `${het ? '' : `<div class="oc">${N.khungCan({ nut: `data-can="${esc(b.id)}"`, v: can ? v : null, dv: l.unit, lan: l.batchWeighings[b.id], duoc: N.canDuoc({ prepId: l.prepId }) })}</div>`}<button class="oc-phu ${het ? 'chon' : ''}" data-het="${esc(b.id)}">${het ? '✓ Hết / mất tem' : 'Báo hết / không thấy tem'}</button>`}</div>`;
      }).join('')}</div>`,
      chanKc(5) + `<button class="nut" id="btp-ok" ${du ? '' : 'disabled'}>${du ? (cuoi ? 'Xác nhận & tiếp tục' : 'Loại tiếp theo') : 'Cân hoặc báo hết đủ các lô'}</button>`);
    const ve = () => { const y = $('ca-cuon').scrollTop; veBtpThat(); $('ca-cuon').scrollTop = y; };
    const lui = $('btp-lui'); if (lui) lui.onclick = () => { btpO--; veBtpThat(); };
    $('ca-cuon').querySelectorAll('[data-can]').forEach(n => { n.onclick = () => {
      const id = n.dataset.can, b = l.activeBatches.find(x => x.id === id);
      N.can({ prepId: l.prepId, ten: l.prepName + ' · lô ' + (b.batchCode || ''), onXong: (g, lan) => { l.moc[id] = mocLo(l.prepId, id); l.batchQty[id] = r2(g); l.batchWeighings[id] = lan; ve(); } });
    }; });
    $('ca-cuon').querySelectorAll('[data-het]').forEach(n => { n.onclick = async () => {
      const id = n.dataset.het, b = l.activeBatches.find(x => x.id === id);
      if (l.batchQty[id] !== 0 && (Number(b.qtyRemaining) || 0) > 0.005 && N.hoiLai
        && !await N.hoiLai('Đổ bỏ lô ' + sach(b.batchCode) + '?', 'Trên sổ lô này vẫn còn hàng. Báo hết là đổ bỏ toàn bộ phần còn lại và ghi hao hụt. Còn khay / hũ thì bấm «Quay lại» rồi cân.', 'Đổ bỏ hết')) return;
      l.moc[id] = null; l.batchQty[id] = l.batchQty[id] === 0 ? null : 0; l.batchWeighings[id] = []; ve();
    }; });
    $('btp-ok').onclick = chay(async () => {
      const luc = Date.now();
      try { await chotSo([l], luc); } catch (e) { return toast('Chưa so được số sổ — ' + e.message); }
      l.counted = tong(l, luc);
      // Lệch quá ngưỡng → bắt cân lại đúng 1 lần, không nói số / hướng lệch (cân mù). Vẫn lệch thì ghi nhận và đánh dấu nghi ngờ.
      if (l.activeBatches.some(b => !quaHan(b))) {
        let g = null;
        try { g = await U.duty.gateCheck({ ...l, activeBatches: l.activeBatches.filter(b => !quaHan(b)) }); } catch (e) { console.warn('[cân BTP] gateCheck', e); }
        if (g) {
          if (!l.recountDone && g.needs) {
            l.attempt1 = l.counted; l.recountDone = true; l.suspect = false; l.counted = null;
            l.activeBatches.forEach(b => { l.batchQty[b.id] = quaHan(b) ? 0 : null; l.batchWeighings[b.id] = []; });
            return veBtpThat();
          }
          if (l.recountDone) l.suspect = !!g.needs;
        }
      }
      if (!cuoi) { btpO++; return veBtpThat(); }
      ban = false; await ghiBtp();
    });
  }
  const tong = (l, luc) => Math.round(l.activeBatches.reduce((s, b) => s + (quaHan(b, luc) ? 0 : Number(l.batchQty[b.id]) || 0), 0) * 100) / 100;
  const ghiBtp = chay(async () => {
    const e = nguoiKet(), now = nowIso(), jobs = [], jobPrep = [], lines = [];
    try {
      await N.dongBoBtp(btpDs.map(l => l.prepId));
      const moi = await P.computePrepCountLinesPOS();
      if (themLoMoi(moi.filter(l => l.activeBatches.length))) { await soRT(btpDs); btpO = Math.max(0, btpDs.findIndex(l => l.activeBatches.some(b => l.batchQty[b.id] === null))); toast('Vừa có lô mới — cân thêm lô đó'); return veBtpThat(); }
      btpDs.forEach(l => { const m = moi.find(x => x.prepId === l.prepId); if (m) l.activeBatches = l.activeBatches.map(b => m.activeBatches.find(x => x.id === b.id) || b); });
      await soRT(btpDs);
      await khopSo(btpDs, Date.parse(now));
    } catch (x) { return toast('Chưa ghi được — ' + x.message + '. Bấm lại khi có mạng'); }
    // Chụp khoản bán lúc hết lô TRƯỚC khi số cân ghi đè (cân xong là khoản âm về 0).
    let am = null;
    try { am = await P.prepShortageCollect(); } catch (x) { console.warn('[cân BTP] không chụp được khoản âm', x); }
    const vuaHet = btpDs.flatMap(l => l.activeBatches.filter(b => quaHan(b, Date.parse(now)) && Number(l.batchQty[b.id]) > 0).map(b => sach(b.batchCode || b.id)));
    btpDs.forEach(l => {
      l.counted = tong(l, Date.parse(now));
      const r = U.prep.countCommitLine(l, { now, staff: e, businessDate: ngay() });
      lines.push(r.line);
      r.jobs.forEach(j => { jobs.push(j.promise); jobPrep.push(j.prepId); });
    });
    const kq = await Promise.allSettled(jobs);
    const hong = [...new Set(kq.map((r, i) => r.status === 'rejected' ? jobPrep[i] : null).filter(Boolean))];
    if (am) try { await U.prep.shortageClearAll(am); } catch (x) { console.warn('[cân BTP] đóng khoản âm', x); }
    const co = new Set(lines.map(l => l.prepId));
    const du = ((C.closing && C.closing.prepCountLines) || []).filter(l => !co.has(l.prepId)).concat(lines.filter(l => !hong.includes(l.prepId)));
    await dongRa().set({ prepCountLines: du, prepCountAt: now, prepCountRecountIds: hong, prepCountBy: e.fullName, prepCountByEmployeeId: e.id,
      ...(am ? { prepShortage: { ...((C.closing && C.closing.prepShortage) || {}), ...am }, prepShortageAnswered: false } : {}) }, { merge: true });
    await napSo();
    if (hong.length) { toast(hong.length + ' bán thành phẩm chưa lưu được — cân lại'); ban = false; return napBtp(); }
    toast(vuaHet.length ? 'Lô ' + vuaHet.join(', ') + ' vừa quá hạn — đã ghi đổ bỏ, nhớ bỏ đi' : 'Đã ghi nhận tồn bán thành phẩm');
    await kcThat(6);
  });

  // Màn kiểm kê có món cân theo từng mã đang mở (engine ghi phần lệch). Đầu ca chỉ dùng khi Engine 2 giao dòng cân.
  let kqSan = null;          // kết quả vừa quét (quét nối tiếp) — đưa cho hàm cũ, không mở máy lần hai
  let kkXet = null, kkVe = null;   // kkVe: vẽ lại thẻ một món (các hàm quét / chọn mã gọi)
  async function kiemKeCuoi() {
    if (await L.canDem('dong')) return lyCuoi(() => kiemKeCuoi());
    const lines = await window.computeShiftInventoryCountLinesPOS('close');
    if (!lines.length) return kcThat(7);
    await N.napCan();
    manKiemKe('close', lines);
  }
  function manKiemKe(pha, lines) {
    const mo = pha === 'open';
    const moc = async (l, u) => {
      const v = (await U.units.ref(l.itemId).child(u.id).once('value')).val();
      if (!v || v.finishedDebt || v.discardPending) { u.gone = true; u.baseline = null; toast('Mã ' + esc(u.code) + ' không còn đang mở — bấm «Tải lại mã» của món này'); kkVe && kkVe(lines.indexOf(l)); return; }
      u.gone = false; u.baseline = Math.round((Number(v.unitBase) || 0) * 100) / 100; u.baselineSig = U.shift.absSig(v); u.countedAt = nowIso();
    };
    // [TEM = SỰ THẬT] Như POS đang chạy: phải xác nhận đang cầm ĐÚNG mã (quét, hoặc chọn tay kèm lý do) rồi mới cân được.
    P._shiftInventoryCountStatePOS.phase = pha; P._shiftInventoryCountStatePOS.lines = lines;
    const lyDoTay = P.STOCK_MANUAL_REASONS, coQuet = () => !!(N.in && N.in.posScanAvailable());
    const gioMa = t => { const d = window.PosGoc.vnDate(t); return d.getDate() + '/' + (d.getMonth() + 1) + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
    const oMa = (l, i, u, j) => {
      const k = i + '_' + j, so = Number.isFinite(u.weighed) ? u.weighed : '';
      let b;
      if (u.gone) b = '<div class="kk-bao do">Mã này không còn đang mở — bấm «Tải lại mã» bên dưới.</div>';
      else if (u.state === 'pending' && !u.pickingManual) b = `<div class="kk-chon">${coQuet() ? `<button class="nut" data-quet="${k}">Quét mã</button>` : ''}
        <div class="hai"><button class="nut ${coQuet() ? 'trang' : ''}" data-tay="${k}">Chọn tay</button><button class="nut trang" data-mat="${k}">Không thấy mã</button></div></div>`;
      else if (u.state === 'pending') b = `<fieldset class="kk-lydo"><legend>Vì sao không quét được mã?</legend>${lyDoTay.map((r, n) =>
        `<label><input type="radio" name="swReason${k}" value="${r.k}" ${n ? '' : 'checked'}><span>${esc(r.label)}</span></label>`).join('')}</fieldset>
        <div class="hai"><button class="nut" data-cam="${k}">Tôi đang cầm mã này</button><button class="nut trang" data-lai="${k}">Quay lại</button></div>`;
      else if (u.state === 'missing') b = `<div class="kk-bao cam">Không có trên tay — món này sẽ được báo Quản lý và không chỉnh số mã nào.</div><button class="oc-phu chon" data-mat="${k}">✓ Không thấy mã</button>`;
      else {
        const qua = u.confirmVia === 'scan' ? 'đã quét' : 'chọn tay: ' + ((lyDoTay.find(r => r.k === u.manualReason) || {}).label || '');
        b = `<div class="kk-bao xanh">✓ Đang cầm mã này (${esc(qua)})</div>
          <div data-khung="${k}">${N.canDuoc({ itemId: l.itemId }) ? `<input type="hidden" data-u="${k}" value="${so}"><div class="oc" data-oi="${k}"></div>`
            : `<div class="o-nhap o-dv"><input data-u="${k}" inputmode="decimal" placeholder="Còn lại..." aria-label="Còn lại ${esc(u.code)}" value="${so}" data-kk><em>${esc(l.unit)}</em></div>`}</div>
          <button class="lien" data-bo="${k}">Bỏ xác nhận mã này</button>`;
      }
      return `<div class="dem-l" data-ma="${k}"><div class="ca-row"><span><b>Mã ${esc(u.code)}</b>${u.openedAt ? `<small>mở ${gioMa(u.openedAt)}</small>` : ''}</span></div>${b}</div>`;
    };
    const theMon = (l, i) => l.mode !== 'tem' ? `<div class="the">${dongSo(l, i)}</div>` :
      `<div class="the" data-the="${i}"><div class="the-t"><b>${esc(l.itemName)}</b><span class="tag">${l.units.length} mã đang mở</span></div>${
        l.units.length ? l.units.map((u, j) => oMa(l, i, u, j)).join('') : '<div class="kk-bao">Không còn mã nào đang mở — món này không cần cân.</div>'}${
        l.needReload || l.units.some(u => u.gone) ? `<button class="nut trang" data-tai="${i}">Tải lại mã của món này</button>` : ''}</div>`;
    caTrang(mo ? 'Kiểm kê đầu ca' : 'Kiểm kê cuối ca', `<div class="ca-phu">Đếm / cân các nguyên liệu Quản lý chọn kiểm mỗi ca.</div>${lines.map(theMon).join('')}`,
      (mo ? chamBuoc(2, 3, 'dauCa') : chanKc(6)) + '<button class="nut" id="kk-ok" disabled>Xác nhận kiểm kê</button>');
    N.noiSo();
    const xet = kkXet = () => {
      if (!$('kk-ok')) return;
      $('kk-ok').disabled = lines.some((l, i) => l.mode !== 'tem' ? !$('ca-cuon').querySelector(`input[data-k="${i}"]`).value.trim()
        : l.needReload || l.units.some(u => u.gone || (u.state !== 'missing' && !(u.state === 'confirmed' && u.weighed !== null))));
    };
    const cap = k => k.split('_').map(Number);
    // Quét xác nhận mã trước khi cân: món còn mã chờ quét thì máy quét tự mở lại.
    const conCho = l => l.units.findIndex(u => u.state === 'pending' && !u.pickingManual && !u.gone);
    const daXacNhan = l => l.units.filter(u => u.state === 'confirmed').length;
    const quetCan = (i, j) => {
      const l = lines[i];
      const nhan = async r => {
        const k = r.ok ? l.units.findIndex(u => String(u.code || '').toUpperCase() === String(r.code || '').trim().toUpperCase()) : -1;
        const truoc = daXacNhan(l);
        kqSan = r;
        const viec = P.shiftWeighScanPOS(i, k >= 0 ? k : j);      // hàm này gọi máy quét ngay dòng đầu — nhận kqSan
        kqSan = null;
        await viec;
        return daXacNhan(l) > truoc && conCho(l) >= 0;
      };
      if (!N.in || !N.quetNoi) return void chay(() => P.shiftWeighScanPOS(i, j))();
      return N.quetNoi({ quet: () => N.in.posScan(), nhan, bao: m => toast(esc(m)),
        conO: () => { const t = $('ca-cuon').querySelector(`[data-the="${i}"]`); return !!(t && t.getClientRects().length); } });
    };
    const noiThe = the => {
      const nut = (ten, ham) => the.querySelectorAll(`[data-${ten}]`).forEach(n => { n.onclick = () => ham(...cap(n.dataset[ten])); });
      the.querySelectorAll('input[data-u]').forEach(o => { o.addEventListener('input', () => {
        const [i, j] = cap(o.dataset.u), l = lines[i], u = l.units[j];
        l._devAck = false; u.weighed = soGo(o); u.weighings = [];          // gõ tay: không có lần cân nào
        u.doc = moc(l, u).catch(() => { u.baseline = null; }); xet();
      }); });
      const veCanMa = khung => {
        const [i, j] = cap(khung.dataset.oi), l = lines[i], u = l.units[j], o = khung.previousElementSibling;
        khung.innerHTML = N.khungCan({ nut: `data-bi="${i}_${j}"`, v: Number.isFinite(u.weighed) ? u.weighed : null, dv: l.unit, lan: u.weighings });
        // Bao / hũ cạn đặt lên cân ra đúng bì là 0 — vẫn là số cân, không cần gõ.
        khung.querySelector('[data-bi]').onclick = () => N.can({ itemId: l.itemId, ten: l.itemName + ' · ' + u.code, allowZero: true, onXong: (g, lan) => {
          o.value = g; o.dispatchEvent(new Event('input')); u.weighings = lan.map(x => ({ ...x })); veCanMa(khung); } });
      };
      the.querySelectorAll('[data-oi]').forEach(veCanMa);
      nut('quet', quetCan);
      nut('tay', (i, j) => P.shiftWeighPickManualPOS(i, j, true));
      nut('lai', (i, j) => P.shiftWeighPickManualPOS(i, j, false));
      nut('cam', (i, j) => P.shiftWeighManualConfirmPOS(i, j));
      nut('bo', (i, j) => P.shiftWeighMissingPOS(i, j, false));
      nut('mat', (i, j) => P.shiftWeighMissingPOS(i, j, lines[i].units[j].state !== 'missing'));
      const tai = the.querySelector('[data-tai]');
      if (tai) tai.onclick = chay(() => P.shiftWeighReloadLinePOS(Number(tai.dataset.tai)));
    };
    kkVe = i => {
      const cu = $('ca-cuon').querySelector(`[data-the="${i}"]`);
      if (!cu) return;
      cu.insertAdjacentHTML('afterend', theMon(lines[i], i));
      const moiThe = cu.nextElementSibling; cu.remove(); noiThe(moiThe); xet();
    };
    $('ca-cuon').querySelectorAll('[data-the]').forEach(noiThe);
    const nhacKk = chu => { let n = $('kk-nhac'); if (!n) { n = document.createElement('div'); n.id = 'kk-nhac'; n.className = 'ly-bao'; $('kk-ok').before(n); } n.textContent = chu; };
    const seed = 'k' + Date.now().toString(36);
    N.kiemKe = { lines, moc: (i, j) => moc(lines[i], lines[i].units[j]) };   // engine hỏi lại mốc qua đây
    const ghi = async e => {
      const out = [];
      for (let i = 0; i < lines.length; i++) {
        const l = lines[i];
        if (l.mode !== 'tem') {
          const so = soGo($('ca-cuon').querySelector(`input[data-k="${i}"]`));
          if (!Number.isFinite(so) || so < 0 || (P.shiftInventoryCountIntegerPOS(l.unit) && !Number.isInteger(so))) return toast('Số đếm chưa hợp lệ: ' + l.itemName);
          out.push({ itemId: l.itemId, itemName: l.itemName, unit: l.unit, expectedQty: l.expectedQty, countedQty: so, countedAt: nowIso(), weighings: N.lanCan('k' + i) });
          continue;
        }
        for (const u of l.units) {
          await u.doc;
          if (u.state === 'confirmed' && (!Number.isFinite(u.weighed) || u.weighed < 0 || (u.capacity > 0 && u.weighed > u.capacity * 1.1)))
            return toast('Số còn lại chưa hợp lệ: ' + l.itemName + ' · ' + u.code);
          if (u.gone || (u.state === 'confirmed' && u.baseline === null)) return toast('Mã ' + u.code + ' đã thay đổi — mở lại bước kiểm kê');
        }
        try { await U.shift.applyLine(l, ngay(), e, seed); }
        catch (err) {
          if (err && err.code === 'SW_DEVIATION') { l._devAck = true; nhacKk(err.message + ' Kiểm tra lại rồi bấm lần nữa để vẫn ghi.'); return; }
          // Mã đang mở đã đổi giữa lúc cân và lúc ghi: dựng lại danh sách để cân lại (POS đang chạy: «Tải lại mã»).
          if (err && err.code === 'SW_RELOAD') { toast(err.message); return mo ? kiemKeDau() : kiemKeCuoi(); }
          throw err;
        }
        out.push(P.shiftWeighSavedLinePOS(l, nowIso()));
      }
      await ghiKiemKe(pha, out, e);
      await (mo ? dauCaThat(4) : kcThat(7));
    };
    $('kk-ok').onclick = mo ? () => kyMo('Kiểm kê đầu ca', 'Nhập PIN người đếm (đang trong ca).', dangCa, ghi) : chay(() => ghi(nguoiKet()));
  }

  // Màn đóng ngày: việc cuối ca + tóm tắt thật.
  async function manDong() {
    viecLoai = 'cuoi';
    await napViec('cuoi');
    batGio('cuoi');
    const [hh, kk] = await Promise.all([
      F.collection('stock_transactions_gieogieo').where('businessDate', '==', ngay()).where('type', '==', 'WASTE').get(),
      F.collection('stock_counts_gieogieo').where('businessDate', '==', ngay()).get()]);
    const c = conViec('cuoi'), cho2 = kk.docs.filter(d => d.data().status === 'pending_review').length;
    caTrang('Đóng ngày', `${theGiao()}${theNhom('Checklist tham khảo', '', [['Tiền mặt đã đối soát', coLech() ? 'Đã ghi nhận lệch' : 'Đạt', !coLech()],
      ['Hao hụt trong ngày', hh.size + ' giao dịch đã ghi', 1], ['Kiểm kê', kk.size + ' lần hôm nay, ' + cho2 + ' đang chờ Quản lý duyệt', 1], ['Chi phí phát sinh', CHI.length + ' khoản đã ghi hôm nay', 1]]
      .map(([t, p, ok]) => `<div class="viec"><span class="o ${ok ? 'ok' : 'can'}">${ok ? '✓' : '!'}</span><span class="chu"><b>${t}</b><small>${p}</small></span></div>`).join('') + '<label class="tich"><input type="checkbox" id="dc-bill" onchange="soDong()">Xác nhận không còn bill nào đang xử lý dở dang</label>')}
      ${theNhom('Việc cuối ca', c ? 'còn ' + c + ' bắt buộc' : 'đã đủ', VIEC.cuoi.map(dongViecThat).join(''))}`,
      chanKc(8) + '<button class="nut" id="dc-ok" onclick="dongNgay()" disabled>Xác nhận đóng ngày</button>');
    chanViec('cuoi');
  }
  const dongNgayThat = chay(async () => {
    const e0 = nguoiKet();
    await tinhKet(); await napCaNay();
    const c = C.closing || {};
    if (c.status !== 'handed_over' && c.status !== 'closed') return toast('Chưa bàn giao tiền — làm bước 7 trước');
    if (!conKhop(c)) { toast('Có bill / chi tiền mặt mới sau đối soát — đếm lại tiền'); return demKet(); }
    if (CIN.length) return toast(CIN[0].ten + ' đang trong ca — check-out hết mới đóng ngày được');
    if (await L.canDem('dong')) return lyCuoi(() => manDong());
    hoiNv('Đóng ngày', 'Nhập lại mã PIN của ' + CA.giuKet + ' — chữ ký chốt sổ cuối cùng.', e => e && e0 && e.id === e0.id, async e => {
      toast('Đang gửi đơn và chốt tồn…');
      try { await N.ketCa(); } catch (err) { return toast('Chưa đóng được ngày — ' + err.message + '. Bấm lại khi có mạng'); }
      const luc = nowIso();
      // Chuyển khoản tự xác nhận lúc bàn giao: bill chuyển khoản bán sau đó vẫn phải vào sổ (tiền mặt thì đã bắt đếm lại ở trên).
      let ck = null;
      try { await napDon(); ck = P.computeExpectedBankPOS(ngay()); } catch (err) { console.warn('[đóng ngày] chưa tính lại được chuyển khoản', err); }
      await dongRa().set({ status: 'closed', closedAt: luc, closedByEmployeeId: e.id, closedByName: e.fullName,
        closeDurationMin: c.cashPassedAt ? Math.round((Date.parse(luc) - Date.parse(c.cashPassedAt)) / 60000) : null,
        ...(ck === null ? {} : { finalExpectedBank: ck, finalActualBank: ck, finalBankVariance: 0, bankSkipped: ck <= 0 }) }, { merge: true });
      await P.autoCheckOutAllOnClose(luc, ngay());
      const hom = ngay();
      U.duty.writeDigest(hom).then(dg => { if (dg && dg.choPhanBo) [60000, 600000].forEach(ms => setTimeout(() => U.duty.refreshDigest(hom).catch(() => {}), ms)); })
        .catch(err => console.warn('[duty] tóm tắt ngày lỗi', err));
      await napHet(); toast('Đã đóng ngày'); veCa();
    });
  });

  // ── Giao két giữa ca ────────────────────────────────────────────────────
  // [01] Đóng đoạn cũ + mở đoạn mới trong MỘT giao dịch, có mã lượt giao để bấm lại không giao hai lần.
  // Không ghi được thì người cũ vẫn giữ két, không có lúc nào quầy bán mà không ai giữ tiền.
  const giaoXong = chay(async () => {
    const { k, tu, den, ra: raCa } = giao, to = k === 'chung' ? 'chung' : null;
    await tinhKet();
    const eTu = empTheoTen(tu), eDen = empTheoTen(den);
    // Mở lại sau lỗi thì tiếp đúng lượt đã đếm ly, không đếm và không chỉnh tồn lần hai.
    const ma = giao.ma || (giao.ma = (ket.seg && eDen && await L.choGiao(tu, eDen.id, ket.seg.startAt || '')) || 'gk' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
    const daGhi = P.doan().find(s => s.handoverId === ma && s.status === 'open');   // lần trước đã ghi nhưng mất phản hồi
    let v, lech;
    if (daGhi) { v = Number(daGhi.startCash) || 0; lech = !!daGhi.startLech; }
    else {
      v = tongMenh(k);
      const l = v - ket.expected, seg = ket.seg;
      lech = Math.abs(l) > ket.nguong;
      if (lech && !giao.kiem && k !== 'chung') { giao.kiem = true; return caLuot('giao'); }
      if (!seg || !eTu || !eDen) return toast('Không đọc được đoạn ca — thử lại');
      // [Review 7 · D] màn mở từ trước, két đã qua tay người khác → không đóng đoạn của họ.
      if ((seg.custodianId && seg.custodianId !== eTu.id) || (giao.doan != null && Number(seg.seq) !== Number(giao.doan))) {
        await napSo(); datCa(); veThe(); moMan('m-ca'); window.veCa();
        return toast('Két đã đổi người giữ — mở lại màn Giao két');
      }
      if (await L.canDem(ma)) return L.mo({ luot: ma, tua: 'Đếm ly · Giao két', phu: `Người nhận két (${den}) đếm số ly đang có. Máy không hiện số phải còn. Xác nhận xong két mới chuyển.`,
        nguoi: eDen, chiuTrach: tu, sau: () => giaoXong() });
      const m = ket.m || await tinhDoan(seg, Date.now()), luc = nowIso(), seq = (Number(seg.seq) || 1) + 1;
      const dem = (key, e) => ({ denoms: { ...MENH[key] }, total: tongMenh(key), byId: e.id, byName: e.fullName, at: luc });
      const out = to ? dem('chung', eTu) : dem('giao', eTu), vao2 = to ? dem('chung', eDen) : dem('nhan', eDen);
      const cu = doc('shift_segments_gieogieo', P.segDocId(ngay(), seg.seq)), moi = doc('shift_segments_gieogieo', P.segDocId(ngay(), seq));
      try {
        await F.runTransaction(async tx => {
          const a = await tx.get(cu), b = await tx.get(moi), ly = await tx.get(L.refPhieu(ma));
          if (b.exists && b.data().handoverId === ma) return;
          if (!a.exists || a.data().status !== 'open' || b.exists || (a.data().custodianId && a.data().custodianId !== eTu.id)) throw new Error('Két đã được giao hoặc đóng ở máy khác — mở lại màn Ca');
          tx.set(cu, {
            endAt: luc, endType: 'handover', endCash: v, expectedEndCash: m.expected, variance: l, withinTolerance: !lech,
            cashSales: m.cashSales, cashExpenses: m.cashExpenses, unattributedSales: m.unattributedSales || 0,
            outgoingCount: out, incomingCount: vao2, countRounds: (giao.sai || 0) + 1, countMode: to ? 'joint' : 'blind',
            recountForced: !!giao.kiem, restartedByBill: false, agreedAt: luc, status: 'closed', nextCustodianId: eDen.id, nextCustodianName: eDen.fullName
          }, { merge: true });
          tx.set(moi, { businessDate: ngay(), seq, custodianId: eDen.id, custodianName: eDen.fullName,
            startAt: luc, startType: 'handover', startCash: v, prevSeq: seg.seq, prevCustodianName: eTu.fullName, status: 'open', createdAt: luc,
            handoverId: ma, startLech: lech });
          if (ly.exists) tx.set(L.refPhieu(ma), { trangThai: 'da_giao', giaoLuc: luc, nguoiNhan: eDen.fullName }, { merge: true });
          if (lech) tx.set(doc('alerts_gieogieo', 'handover_' + ngay() + '_' + seg.seq), { type: 'handover_cash_variance', title: 'Lệch tiền giao ca', businessDate: ngay(), seq: seg.seq,
            outgoingName: eTu.fullName, outgoingId: eTu.id, incomingName: eDen.fullName, incomingId: eDen.id, startCash: Number(seg.startCash) || 0,
            cashSales: m.cashSales, cashExpenses: m.cashExpenses, expectedCash: m.expected, countedCash: v, variance: l, tolerance: ket.nguong,
            countRounds: (giao.sai || 0) + 1, countMode: to ? 'joint' : 'blind', recountForced: !!giao.kiem, cutAt: luc, agreedAt: luc, status: 'new', createdAt: luc });
        });
      } catch (e) {
        console.warn('[Giao ca]', e);
        try { await napSo(); datCa(); veThe(); } catch (e2) { console.warn('[Giao ca] đọc lại', e2); }
        // Không đọc lại được thì không dám nói «chưa giao»: bấm lại cùng lượt sẽ tự nhận ra, không giao hai lần.
        if (!P.doan().some(s => s.handoverId === ma)) return toast('Chưa giao được két — bấm xác nhận lại. ' + (e.message || e.code || e));
      }
    }
    await napSo(); datCa();
    // Két đã sang tay rồi mới hỏi (dùng bù, hàng quá hạn) — quầy không lúc nào thiếu người giữ tiền.
    if (raCa && dangCa(eTu)) {
      if (await hoiBu(eTu)) { veThe(); veCa(); return toast('Đã giao két cho ' + den); }
      if (await hoiHanRa(chay(() => kiemHanRoiRa(eTu)), eTu)) { veThe(); return toast('Đã giao két cho ' + den); }
      await ra(eTu);
    }
    veThe();
    caTrang('Đã giao két', `<div class="ca-tom"><small>${tu} → ${den}</small><h2>${fmt(v)}</h2><small>${lech ? 'Đã ghi nhận lệch' : 'Khớp quỹ'}${raCa ? ' · ' + tu + ' đã check-out' : ''}</small></div>`, caNut('Về ca làm việc', 'veCa()'))
  });

  // ── Chi phí ─────────────────────────────────────────────────────────────
  let chiCho = null;
  const ghiChiThat = chay(async () => {
    const v = tienCp(), pin = $('cp-pin').value, gc = $('cp-gc').value.trim(), e = empTheoPin(pin);
    $('cp-loi').textContent = '';
    if (!v) { $('cp-loi').textContent = 'Nhập số tiền'; return rungO($('cp-tien-o')); }
    if (cpDm === 'Khác' && !gc) { $('cp-loi').textContent = 'Danh mục «Khác» phải ghi chú'; return rungO($('cp-gc-o')); }
    if (conKhoa('chi')) { $('cp-loi').textContent = chuKhoa('chi'); return rungO($('cp-pin-o')); }
    demSai('chi', pin, !!e);
    if (!e) { $('cp-loi').textContent = pin ? 'Sai mã PIN nhân viên' : 'Nhập mã PIN nhân viên'; return rungO($('cp-pin-o')); }
    await napCaNay();
    if (!dangCa(e)) { $('cp-loi').textContent = 'Bạn chưa check-in'; return rungO($('cp-pin-o')); }
    // Vừa ghi một khoản y hệt (máy này hoặc máy khác) → hỏi lại. Khoản của chính lần bấm lại sau lỗi mạng thì không tính.
    await napChi();
    const trung = C.chi.find(x => (x._id || x.id) !== (chiCho && chiCho.key) && x.category === cpDm && Number(x.amount) === v && x.status !== 'rejected' && x.status !== 'voided' && Date.now() - Date.parse(x.createdAt) < 30 * 60000);
    if (trung && !await N.hoiLai('Ghi thêm một khoản nữa?', 'Lúc ' + hm(Date.parse(trung.createdAt)) + ' ' + sach(trung.staff) + ' đã ghi ' + cpDm + ' ' + fmt(v) + '. Đúng là chi hai lần thì mới ghi thêm.', 'Ghi thêm')) return;
    if (!chiCho || chiCho.dm !== cpDm || chiCho.v !== v || chiCho.gc !== gc) chiCho = { dm: cpDm, v, gc, key: 'exp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8) };
    await doc('expenses_gieogieo', chiCho.key).set({ periodType: 'onetime', date: ngay(), category: cpDm, amount: v, note: gc, ...ky(e),
      paymentMethodId: null, paymentMethodLabel: 'Tiền mặt', baseType: 'cash', status: 'pending_review', source: 'pos', createdAt: nowIso() });
    chiCho = null;
    await napChi();
    ['cp-tien', 'cp-gc', 'cp-pin'].forEach(i => $(i).value = ''); $('cp-tien-o').previousElementSibling.textContent = 'Số tiền'; $('cp-pin-o').classList.remove('loi');
    if (cpTuCa) quayCp();
    N.daGhi('Đã ghi chi phí', [['Danh mục', cpDm], ['Số tiền', fmt(v)], ['Ghi chú', gc], ['Người ghi', e.fullName], ['Lúc', hm(Date.now())], ['Trạng thái', 'Chờ Quản lý duyệt']]);
  });

  // ── Máy khác mở ca / đóng ngày / check-in ───────────────────────────────
  // POS đang chạy nghe trực tiếp ba thứ này. Thay đổi từ máy khác mới đọc lại; máy này tự ghi thì đã biết.
  let ngheNgay = '', boNghe = [];
  const hen = {};
  const chuKyCa = ds => ds.map(x => x.id + (x.checkedOutAt ? '-' : '+')).sort().join();
  const dangBiet = { dong: () => (C.closing && C.closing.status) || '', mo: () => C.opening ? 'co' : '', ca: () => chuKyCa(C.caNay) };
  function ngheCa() {
    const k = ngay();
    if (k === ngheNgay) return;
    boNghe.forEach(f => f()); ngheNgay = k; N.daDong = false;
    const nghe = (ten, ref, tom) => ref.onSnapshot(s => {
      // Mất mạng mà máy chưa có bản nào = «chưa biết», không suy ra là chưa mở ca.
      if (s.metadata.hasPendingWrites || (s.metadata.fromCache && (s.exists === false || s.empty))) return;
      const v = tom(s);
      if (ten === 'dong') N.daDong = v === 'closed';        // chặn bán ngay, không đợi đọc lại cả ca
      if (v !== dangBiet[ten]()) docLai(ten, v);
    }, e => console.warn('[ca] nghe ' + ten, e));
    boNghe = [
      nghe('dong', dongRa(), s => s.exists ? s.data().status || '' : ''),
      nghe('mo', moRa(), s => s.exists ? 'co' : ''),
      nghe('ca', F.collection('employee_shifts_gieogieo').where('businessDate', '==', k), s => chuKyCa(s.docs.map(d => ({ id: d.id, ...d.data() }))))
    ];
  }
  function docLai(ten, v) {
    clearTimeout(hen[ten]);
    hen[ten] = setTimeout(async () => {
      if (ban) return docLai(ten, v);
      if (v === dangBiet[ten]()) return;
      try {
        if (ten === 'ca') { await napCaNay(); veThe(); return; }
        ban = true;                                        // đọc lại cả ca: không cho thao tác chen ngang rồi bị ghi đè
        try { await napHet(); } finally { ban = false; }
      } catch (e) { console.warn('[ca] đọc lại', e); }
    }, 700);
  }

  // ── Cân nhóm dễ nhầm (việc bộ xử lý nền giao) ───────────────────────────
  // [REVIEW-6 · 07] mixup_group_weigh (đích danh người có ca hôm sự cố, lúc bàn giao) và mixup_reweigh (lúc mở ca hôm sau)
  // được tạo ở máy chủ; quầy là nơi làm. Số cân chỉ là bằng chứng — không đổi kho, không hiện số trên sổ.
  let nhomDs = [], nhomKho = null;
  const khoNhom = () => nhomKho || (nhomKho = window.UnitEngine2Store.create({ storeId: N.quan.storeId, fstore: N.st,
    collection: k => window.GieoData.collFor(k + '_gieogieo', N.quan.storeId), now: () => U.clock.now() }));
  // Việc người đang trong ca làm được; mỗi sự cố / nhóm chỉ lấy việc mới nhất.
  const nhomCho = () => {
    const moi = {};
    nhomDs.filter(t => (t.assigneeIds || []).length ? C.caNay.some(s => !s.checkedOutAt && t.assigneeIds.includes(s.employeeId)) : CIN.length)
      .forEach(t => { const k = t.kind + '|' + (t.watchId || t.incidentId) + '|' + (t.assigneeIds || []).join(); if (!moi[k] || String(t.createdAt) > String(moi[k].createdAt)) moi[k] = t; });
    return Object.values(moi);
  };
  const nhomTen = t => (t.kind === 'mixup_reweigh' ? 'Cân lại trước khi bán · ' : 'Cân bàn giao · ') + sach(t.itemName);
  const nhomAi = t => (t.assigneeName ? 'Giao cho ' + sach(t.assigneeName) : 'Người đang trong ca') + (t.businessDate < ngay() ? ' · quá hạn từ ' + String(t.businessDate).split('-').reverse().join('/') : '');
  N.viecNhom = () => nhomCho().map(t => ({ kind: 'e2_nhom', id: t.id, title: nhomTen(t), reason: t.reason || '', employeeName: t.assigneeName || '' }));
  // ── Quên đóng ngày: 7 ngày gần nhất có mở ca mà chưa đóng (loadStaleShiftDays của POS đang chạy). Chỉ nhắc, không chặn bán. ──
  const TREO = { null: 'chưa kết ca', pending: 'đối soát tiền mặt chưa khớp', cash_passed: 'đã đếm tiền, chưa xong bước sau', cash_variance_recorded: 'đã đếm tiền, chưa xong bước sau',
    bank_passed: 'đã đối soát, chưa bàn giao', handed_over: 'đã bàn giao, chưa bấm đóng ngày' };
  let treo = { ngay: '', luc: 0, ds: [] };
  async function napTreo() {
    const nay = ngay();
    if (treo.ngay === nay && Date.now() - treo.luc < 30 * 60000) return;      // 14 lượt đọc, nửa giờ một lần là đủ
    const ds = Array.from({ length: 7 }, (_, i) => { const d = window.PosGoc.vnDate(); d.setDate(d.getDate() - i - 1); return P.posDateKey(d); });
    const kq = await Promise.all(ds.map(k => Promise.all([doc('daily_openings_gieogieo', k).get(), doc('daily_closings_gieogieo', k).get()])));
    treo = { ngay: nay, luc: Date.now(), ds: ds.map((k, i) => [k, kq[i][0].exists, kq[i][1].exists ? kq[i][1].data().status || null : null]).filter(x => x[1] && x[2] !== 'closed') };
    if (!$('m-ca').classList.contains('an') && $('ca-cuon').querySelector('[onclick="caTrachNhiem()"]')) theTreo();
  }
  function theTreo() {
    const cu = $('ca-treo'), tom = $('ca-cuon').querySelector('.ca-tom'); if (cu) cu.remove();
    if (!tom || !treo.ds.length || treo.ngay !== ngay()) return;
    tom.insertAdjacentHTML('afterend', `<div class="ly-bao" id="ca-treo"><b>Còn ${treo.ds.length} ngày chưa đóng</b>${treo.ds.map(([k, , st]) => `<br>${k.slice(8)}/${k.slice(5, 7)} · ${esc(TREO[st] || st)}`).join('')}
      <div style="margin-top:6px;font-size:13px">Ngày cũ chỉ Quản lý đóng được — nhắn Quản lý giúp. Vẫn bán bình thường.</div></div>`);
  }

  function theNhomViec() {
    const ds = nhomCho(), cu = $('ca-nhom-go');
    if (cu) cu.remove();
    if (!ds.length) return;
    const moc = $('ca-cuon').querySelector('[onclick="caTrachNhiem()"]');
    if (moc) moc.insertAdjacentHTML('beforebegin', caHang('Cân nhóm dễ nhầm', esc(nhomAi(ds[0])) + (ds.length > 1 ? ' · ' + ds.length + ' việc' : ''), 'caNhom()', 'M12 3v17M4 6h16M8 21h8M5 6l-3 8h6zM19 6l-3 8h6z', 'vang').replace('<button ', '<button id="ca-nhom-go" '));
  }
  function ngheNhom() {
    if (!window.UnitEngine2Store) return;
    khoNhom().sub('tasks').where('pending', '==', true).limit(100).onSnapshot(s => {
      nhomDs = s.docs.map(d => ({ ...d.data(), id: d.id })).filter(t => ['mixup_group_weigh', 'mixup_reweigh'].includes(t.kind) && !['done', 'cancelled', 'superseded'].includes(t.status));
      if ($('ca-cuon') && $('ca-cuon').querySelector('[onclick="caTrachNhiem()"]')) theNhomViec();
    }, e => console.warn('[cân nhóm]', e));
  }
  window.caNhom = chay(async id => {
    await napCaNay();
    moMan('m-ca');
    const ds = nhomCho(), t = id ? ds.find(x => x.id === id) : ds.length === 1 ? ds[0] : null;
    if (!ds.length) { toast('Không còn việc cân nhóm cho người đang trong ca'); return veCa(); }
    if (t) return veNhom(t);
    caTrang('Cân nhóm dễ nhầm', ds.map(x => `<div class="the"><h2>${esc(nhomTen(x))}</h2><div class="ca-phu">${esc(nhomAi(x))}</div><button class="nut trang" data-nhom="${esc(x.id)}">Mở</button></div>`).join(''));
    $('ca-cuon').querySelectorAll('[data-nhom]').forEach(b => { b.onclick = () => caNhom(b.dataset.nhom); });
  });
  // Mỗi món một thẻ: bán thành phẩm cân từng lô đang mở; nguyên liệu nhập tổng (cả gói chưa mở), ghi sẵn các mã đang mở.
  async function veNhom(t) {
    await N.napCan();
    const me = (t.items || []).some(x => x.kind === 'prep') ? await P.computePrepCountLinesPOS() : [];
    const ds = await Promise.all((t.items || []).map(async x => {
      if (x.kind === 'prep') {
        const lo = (me.find(l => l.prepId === x.id) || {}).activeBatches || [];
        return { x, o: lo.length ? lo.map(b => 'Mã lô ' + (b.batchCode || b.id)) : ['Tổng đang có'], phu: lo.length ? 'Cân từng lô đang mở' : 'Không thấy lô đang mở — hết thì ghi 0' };
      }
      const ma = Object.values((await U.units.ref(x.id).once('value')).val() || {}).map(u => u.code).filter(Boolean);
      return { x, o: ['Tổng đang có'], phu: 'Gồm cả gói chưa mở' + (ma.length ? ' · đang mở: ' + ma.join(', ') : '') };
    }));
    caTrang('Cân nhóm dễ nhầm', `<div class="ca-phu">${esc(nhomTen(t))} — ${esc(nhomAi(t))}. Cân lúc không pha chế. Chỉ để kiểm tra, không đổi kho.</div>${ds.map((d, i) => `<div class="the"><div class="the-t"><b>${esc(sach(d.x.name))}</b></div><div class="ca-phu">${esc(sach(d.phu))}</div>${d.o.map((ten, j) =>
      N.dongSo({ ma: `nh-${i}-${j}`, [d.x.kind === 'prep' ? 'prepId' : 'itemId']: d.x.id, ten: sach(ten), dv: sach(d.x.unit || ''), cho: '0', thuoc: `data-o="${i}" id="nh-${i}-${j}"` })).join('')}</div>`).join('')}`,
      `<button class="nut" id="nh-ok">Xác nhận</button>`, 'veCa()');
    N.noiSo();
    $('nh-ok').onclick = () => {
      const counts = {};
      for (let i = 0; i < ds.length; i++) {
        const o = [...$('ca-cuon').querySelectorAll(`[data-o="${i}"]`)].map(n => n.value.trim().replace(',', '.'));
        if (o.some(v => v === '' || !Number.isFinite(Number(v)) || Number(v) < 0)) return toast('Cân đủ các món trong danh sách — hết thì bấm «Đã hết» hoặc nhập 0');
        counts[ds[i].x.id] = Math.round(o.reduce((a, v) => a + Number(v), 0) * 100) / 100;
      }
      N.xinKy(nhomTen(t), t.assigneeName ? 'Nhập PIN của ' + sach(t.assigneeName) + '.' : 'Nhập PIN người cân.', false, chay(async e => {
        if ((t.assigneeIds || []).length && !t.assigneeIds.includes(e.id)) return toast('Việc này giao cho ' + sach(t.assigneeName || 'người khác'));
        const ok = await khoNhom().submitEvidence(t.id, { counts }, e);
        nhomDs = nhomDs.filter(x => x.id !== t.id);
        toast(ok ? 'Đã ghi số cân nhóm' : 'Việc này đã được làm rồi');
        veCa();
      }));
    };
  }

  let dangSang = false;                                   // đang đọc lại ca cho ngày mới
  function sangNgay() {
    if (dangSang || ban) return;
    dangSang = true;
    napHet().then(ngheCa).catch(e => console.warn('[ca] sang ngày', e)).finally(() => { dangSang = false; });
  }

  // ── Gắn vào vỏ ──────────────────────────────────────────────────────────
  function gan() {
    const veCaGoc = window.veCa, soDemGoc = window.soDem;
    window.soDem = () => ($('kk-ok') && kkXet ? kkXet() : $('dem-ok') && soDemGoc());   // «Cân trừ bì» gọi soDem() ở cả hai màn
    DICH.dau = ['Việc đầu ca', () => { moMan('m-ca'); window.tiepDauCa(); }];           // quay lại đúng bước còn dở
    const lyGoc = window.lyDoChan;                          // như POS đang chạy: chưa ai check-in thì không bán
    // Qua nửa đêm mà màn còn giữ ca hôm qua: chặn bán ngay (đợi lượt kiểm mỗi phút thì bill rơi vào ngày chưa mở ca).
    const quaNgay = () => P.shiftState.businessDate && P.shiftState.businessDate !== ngay();
    window.lyDoChan = () => (quaNgay() ? (sangNgay(), { tieu: 'Đã sang ngày mới', phu: 'Mở ca của ngày mới rồi bán.' }) : null) || (N.daDong ? { tieu: 'Đã đóng ngày', phu: 'Hôm nay đã chốt sổ nên không tạo được bill mới.' } : null) || lyGoc() || (CIN.length ? null : { tieu: 'Chưa ai check-in', phu: 'Check-in trong màn Ca làm việc rồi mới bán được.', nut: 'Check-in', ham: 'moCa()' });
    const caGiaoVo = window.caGiao;
    demQuyVo = window.caMo;
    Object.assign(window, {
      // Nhớ đoạn két lúc mở màn giao, để lúc xác nhận biết có ai đã giao / đóng ở giữa.
      caGiao: ra => { caGiaoVo(ra); const s = P.doan().filter(x => x.status === 'open').slice(-1)[0]; if (s) giao.doan = s.seq; },
      caTien: caTienThat, checkIn: checkInThat, checkOut: checkOutThat, moCaXong: moCaXongThat, caMo: caMoThat, doiNguoiMo: () => chonNguoiMo(demQuy),
      dauCa: xem(n => n === 1 ? caMoThat() : canNguoiMo(() => dauCaThat(n))), viecDauCa: xem(() => canNguoiMo(viecDauThat)), dongViec: dongViecThat,
      viecXong: id => { const v = VIEC[phaViec(id)].find(x => x.id === id), s = v ? conGiay(v) : 0; if (s) return toast('Cần đứng làm đủ thời gian — còn ' + s + ' giây'); danhDau(id, { at: nowIso(), lyDo: '' }); }, boDauViec: id => danhDau(id, null),
      boViec: () => {
        const ly = $('bo-ly').value.trim();
        if (!ly) return N.loiO($('bo-o'), 'Phải ghi lý do');
        dongLop('o-boviec'); danhDau(boId, { at: nowIso(), lyDo: ly });
      },
      caDoiSoat: () => !daChot() || dangDem ? demVo() : window.kc(1),      // nút lui ở Bàn giao, ghi chi phí xong quay lại
      caKet: caKetThat, caBatDauKet: batDauKet, xacKetCa: xacKet, kc: xem(kcThat), dongNgay: dongNgayThat, caChuyen: giaoXong,
      // Bàn giao cuối ngày: người NHẬN ký bằng PIN (luật POS đang chạy).
      xongBanGiao: () => {
        const giu = caCon(), dong = C.closing || {};
        // Người nhận phải khác người đóng ngày (chủ dự án chốt 25/12). Hôm đó chỉ một người làm thì cho nhận; đông hơn mà
        // ở quán chỉ còn người đóng thì phải có mã quản lý. Cả hai đều báo cho Quản lý xem.
        const dongNg = C.emp.find(x => x.id === (dong.closingStaffId || (P.doan().filter(s => s.closingStaffId).slice(-1)[0] || {}).closingStaffId)) || C.emp.find(x => x.fullName === dong.closingStaff) || null;
        const motMinh = new Set(C.caNay.map(s => s.employeeId)).size === 1, chinh = x => !!x && !!dongNg && x.id === dongNg.id;
        let maQl = false;
        const duoc = p => {
          const x = empTheoPin(p);
          maQl = !x && !!dongNg && !motMinh && p === MA_QL;
          if (maQl || (daLam(x) && (motMinh || !chinh(x)))) return true;
          if (chinh(x)) setTimeout(() => { $('pin-loi').textContent = x.ten + ' là người đóng ngày — phải là người khác nhận. Không còn ai thì nhập mã quản lý.'; });
          return false;
        };
        hoiPin('Nhận bàn giao · ' + fmt(CA.dem - giu), motMinh ? 'Nhập PIN người nhận. Hôm nay chỉ có một người làm nên tự nhận được, Quản lý sẽ xem lại.' : 'Nhập PIN người nhận (có làm hôm nay, khác người đóng ngày).', duoc, p => chay(async e => {
          const tuNhan = chinh(e) ? { selfReceived: true, selfReceivedReason: maQl ? 'manager_code' : 'only_one_worked' } : { selfReceived: false };
          const ban2 = Math.max(0, CA.dem - giu), luc = nowIso(), nguoi = (C.closing && C.closing.closingStaff) || '';
          // Phiếu giao, trạng thái ngày và cảnh báo ghi CÙNG một lượt: hỏng thì làm lại từ đầu, không mất cảnh báo (review lần 8).
          const lo = F.batch();
          lo.set(doc('handover_records_gieogieo', ngay()), { businessDate: ngay(), actualCash: CA.dem, retainedAmount: giu, handedOverAmount: ban2, recipient: e.fullName, recipientEmployeeId: e.id, staff: nguoi, confirmedAt: luc, ...tuNhan });
          lo.set(dongRa(), { status: 'handed_over', handoverAt: luc, retainedAmount: giu, handedOverAmount: ban2, handoverRecipient: e.fullName, ...tuNhan }, { merge: true });
          const bao = doc('alerts_gieogieo', 'handover_self_' + ngay());
          if (tuNhan.selfReceived) lo.set(bao, { type: 'handover_self_received', title: 'Một người vừa đóng ngày vừa nhận bàn giao', businessDate: ngay(), staffName: e.fullName, staffEmployeeId: e.id, reason: tuNhan.selfReceivedReason,
            message: e.fullName + ' tự nhận ' + fmt(ban2) + (maQl ? ' bằng mã quản lý vì không còn ai khác ở quán.' : ' vì hôm đó chỉ có một người làm.'), status: 'new', createdAt: luc });
          else if (dong.selfReceived) lo.set(bao, { status: 'resolved', resolvedAt: luc }, { merge: true });   // bàn giao lại cho người khác
          await lo.commit();
          giuLaiCho = giu;
          toast('Đã bàn giao');
          await kcThat(8);
        })(maQl ? dongNg : empTheoPin(p)));
      },
      veCa: () => { veCaGoc(); veThe(); theNhomViec(); theTreo(); napTreo().catch(e => console.warn('[ngày chưa đóng]', e)); },
      ghiChiPhi: ghiChiThat,
      moCaSan: () => toast('Đang dùng dữ liệu thật — mở ca trong màn Ca làm việc'),
      moCa: () => { napHet().then(() => moCaVo()).catch(e => toast('Không tải được ca: ' + e.message)); }
    });
  }

  // ── Phân công kiểm kê (Engine 2) ─────────────────────────────────────────
  // engine3 mang sẵn cầu nối của POS đang chạy (gieo_engine2_pos_v5). Nó gắn vào vài tên toàn cục của POS cũ: cấp đúng
  // các tên đó rồi attach. Cầu nối lo: không hỏi đếm đầu ca khi người mở ca duy nhất là người kết ca hôm trước, thêm
  // món Engine 2 cần cân vào danh sách đầu / cuối ca, và giao số cân cho Engine 2 (Engine 2 tắt thì không thêm gì).
  function ganPhanCong() {
    const g = window;
    Object.assign(g, {
      POS_STORE: { storeId: N.quan.storeId }, fstore: N.st, shiftState: P.shiftState, posDateKey: P.posDateKey,
      shiftWeighIsTemItemPOS: P.shiftWeighIsTemItemPOS, shiftWeighTemLinePOS: P.shiftWeighTemLinePOS,
      ensureKhoItemsPOS: async () => {}, _employeeShiftsTodayCache: [],
      loadEmployeeShiftsTodayCache: async () => {
        const s = await F.collection('employee_shifts_gieogieo').where('businessDate', '==', P.posDateKey()).get();
        g._employeeShiftsTodayCache = s.docs.map(d => ({ id: d.id, ...d.data() }));
      },
      computeShiftInventoryCountLinesPOS: async pha => (await P.computeShiftInventoryCountLinesPOS(pha)).filter(l => !L.laLy(l.itemId)),
      computeHandoverOpenLinesPOS: async () => []     // cầu nối Engine 2 cần tên này; bản mới không đếm giao ca
    });
    Object.defineProperty(g, 'KHO_ITEMS_CACHE', { configurable: true, get: () => Object.values(N.du.items) });
    try { g.GieoEngine.attachPOS().init(); }
    catch (e) { console.warn('[phân công kiểm kê] chưa gắn được, đếm như thường', e); }
  }
  // «Cân trừ bì» của vỏ không ghi mã dụng cụ / mã bì — Engine 2 cần hai mã đó để kiểm lại bì.
  const canGopGoc = window.canGop;
  window.canGop = function () {
    const i = CAN.chon, r = canGopGoc.apply(this, arguments);
    if (r) Object.assign(CAN.lan[CAN.lan.length - 1], CAN.dungCu.flatMap(v => (v.variants || []).map(b => ({ vesselId: v.id, variantId: b.id })))[i]);
    return r;
  };

  N.sanSang.then(async () => {
    for (const ten of ['pos_ca_goc.v1.js', 'noi_ly.v1.js'])
      await new Promise((ok, loi) => { const t = document.createElement('script'); t.src = new URL(ten, GOC).href; t.onload = ok; t.onerror = loi; document.head.append(t); });
    U = window.UnitEngine; F = N.st;
    P = window.PosCa({ inTem: () => N.in && N.in.POSTemPrinter, fstore: N.st, db: N.db, UnitEngine: U, vnDate: window.PosGoc.vnDate, toast: m => toast(esc(String(m))), firebase: window.firebase, getItems: () => Object.values(N.du.items),
      veMa: i => kkVe && kkVe(i), quet: () => kqSan ? Promise.resolve(kqSan) : N.in ? N.in.posScan() : Promise.resolve({ ok: false, code: '', error: 'no-scanner' }),
      tuBao: (m, tieu, them) => { toast(esc(String(m)) + ' — hệ thống đã tự báo Quản lý'); N.baoQuanLy(tieu || m, m, them); } });
    L = window.NoiLy;
    L.gan({ F, U, ngay, nowIso, sach,
      nguoiCa: tu => [...new Set(C.caNay.filter(s => !s.checkedOutAt || !tu || s.checkedOutAt > tu).map(s => sach(s.employeeName)))] });
    ganPhanCong();
    // Dữ liệu ví dụ của vỏ không được lẫn vào dữ liệu thật.
    caViec.length = 0; caLechCu.length = 0; GIAO.length = 0; CB.het.length = 0; CB.nau.length = 0; caCan = {}; giaoXem = 2; daHoiBu = true;
    // Dụng cụ cân thật (để «Cân trừ bì» không dùng bì ví dụ).
    const dc = await F.collection('prep_vessels_gieogieo').get();
    DUNG_CU.length = 0;
    dc.docs.map(d => ({ id: d.id, ...d.data() })).filter(v => v.active !== false && (v.variants || []).length)
      .forEach(v => DUNG_CU.push({ id: v.id, name: v.name, variants: v.variants }));
    gan();
    await P.closeStaleEmployeeShifts();
    await napHet();
    ngheCa();
    ngheNhom();
    N.caSanSang = true;
    // Tóm tắt vài ngày gần đây còn «đang xử lý phân bổ» → lập lại nếu đã có kết quả.
    for (let i = 1; i <= 3; i++) U.duty.refreshDigest(vnDate(Date.parse(ngay() + 'T12:00:00Z') - i * 86400000).toISOString().slice(0, 10)).catch(e => console.warn('[duty] lập lại tóm tắt', e));
    setInterval(() => { if (P.shiftState.businessDate !== ngay()) sangNgay(); }, 60000);
  }).catch(e => { console.error(e); toast('Không tải được dữ liệu ca: ' + (e.message || e)); });
})();
