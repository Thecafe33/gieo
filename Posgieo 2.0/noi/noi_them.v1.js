// Mở két tay, chỉ tiêu ngày và phí bán qua App của quầy mới — theo đúng luật POS đang chạy.
// Nạp SAU noi_bao (bọc veCb / moKet của các file trước). Không có ?kho=emu thì file này không làm gì.
(function () {
  'use strict';
  const q = new URLSearchParams(location.search), N = window.NoiKho;
  if (!N || q.get('kho') !== 'emu') return;
  const khoa = ts => vnDate((ts || Date.now()) + 7 * 3600000).toISOString().slice(0, 10);   // ngày theo giờ VN
  const duong = k => k.replace(/-/g, '/');
  const bay = () => (window.PosGoc ? window.PosGoc.vnDate() : vnDate());

  const css = document.createElement('style');
  css.textContent = `.ct-dong{display:flex;justify-content:space-between;align-items:baseline;margin:8px 6px 4px;font-size:15px}.ct-dong b{font-size:26px;color:var(--c)}
.ct-thanh{height:12px;border-radius:999px;background:#e5e9f1;margin:0 6px;overflow:hidden}.ct-thanh i{display:block;height:100%;border-radius:999px;background:var(--c)}.ct-thanh.du i{background:#16a34a}`;
  document.head.appendChild(css);
  const hop = (id, than) => {
    const d = document.createElement('div'); d.id = id; d.className = 'pp an'; d.innerHTML = `<div class="pp-hop pp-giua">${than}</div>`;
    d.addEventListener('click', e => { if (e.target === d) dongLop(id); });
    document.body.append(d); return d;
  };

  // ── Mở két tay: lý do + người mở, ghi nhật ký cho Quản lý ────────────────
  const LY_DO = ['Đổi tiền lẻ', 'Thối thêm cho khách', 'Kiểm đếm két', 'Khác'];
  let lyDo = '', dangMo = false;
  hop('o-ket', `<div class="pp-tieu">Mở két tiền</div><div class="pp-phu">Mở ngoài lúc thanh toán được ghi lại cho Quản lý.</div>
    <div class="lydo-chip" id="ket-lydo" style="grid-template-columns:repeat(2,1fr);margin-top:14px">${LY_DO.map(l => `<button type="button">${l}</button>`).join('')}</div>
    <div class="o-nhap"><input id="ket-gc" maxlength="200" placeholder="Ghi chú (bắt buộc nếu chọn Khác)" autocomplete="off"></div>
    <div class="hai"><button class="nut xam" id="ket-huy">Huỷ</button><button class="nut" id="ket-mo">Mở két</button></div>`);
  $('ket-huy').onclick = () => dongLop('o-ket');
  $('ket-lydo').querySelectorAll('button').forEach(b => { b.onclick = () => { lyDo = b.textContent; $('ket-lydo').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); }; });
  const may = () => (N.in && N.in.POSPrinter) || null;
  window.moKet = function () {
    const P = may();
    if (!P || !P.connected || !P.engine || typeof P.engine.openDrawer !== 'function') return toast('Két mở qua máy in bill — máy in bill chưa kết nối');
    lyDo = ''; $('ket-gc').value = ''; $('ket-lydo').querySelectorAll('button').forEach(x => x.classList.remove('on'));
    moLop('o-ket');
  };
  async function guiMo(nv, ly, note) {
    if (dangMo) return;
    dangMo = true;
    try {
      try { await may().engine.openDrawer(); }
      catch (e) { console.warn('[Mở két]', e); return toast('Không gửi được lệnh mở két — kiểm tra máy in bill rồi thử lại'); }
      // Ghi SAU khi két đã bật. Mất mạng thì Firestore tự xếp hàng ghi.
      N.st.collection('cash_drawer_logs_gieogieo').add({ businessDate: khoa(), createdAt: bay().toISOString(), employeeId: nv.id || '', employeeName: nv.fullName || '', reason: ly, note,
        storeId: (window.GieoData && window.GieoData.storeId()) || 'gg01' })
        .catch(e => { console.warn('[Mở két] nhật ký', e); toast('Két đã mở nhưng chưa ghi được nhật ký — báo Quản lý'); });
      toast('Đã mở két — đã ghi nhật ký');
    } finally { dangMo = false; }
  }
  $('ket-mo').onclick = async () => {
    const note = $('ket-gc').value.trim(), ly = lyDo;
    if (!ly) return toast('Cần chọn lý do mở két');
    if (ly === 'Khác' && !note) return toast('Cần ghi rõ lý do vào ô ghi chú');
    try {
      const [nvS, caS] = await Promise.all([N.st.collection('employees_gieogieo').where('active', '==', true).get(),
        N.st.collection('employee_shifts_gieogieo').where('businessDate', '==', khoa()).get()]);
      const nv = nvS.docs.map(d => ({ id: d.id, ...d.data() }));
      const trong = [...new Set(caS.docs.map(d => d.data()).filter(s => !s.checkedOutAt).map(s => s.employeeId))];
      const mot = trong.length === 1 ? nv.find(e => e.id === trong[0]) : null;   // một người trong ca thì khỏi hỏi mã
      dongLop('o-ket');
      if (mot) return guiMo(mot, ly, note);
      hoiPin('Người mở két', 'Nhập PIN 4 số.', p => nv.some(e => e.pin === p), p => guiMo(nv.find(e => e.pin === p), ly, note));
    } catch (e) { toast('Không đọc được danh sách nhân viên: ' + esc(e.message || e.code)); }
  };

  // ── Phí bán qua App: lưu trên máy, cùng khoá với POS đang chạy ──────────
  hop('o-phi', `<div class="pp-tieu">Phí bán qua App</div><div class="pp-phu">Phần trăm sàn giữ lại, trừ khỏi bill khi bật «Bán qua App». Lưu trên máy này.</div>
    <div class="o-nhap" style="margin-top:14px"><input id="phi-so" type="number" inputmode="numeric" min="0" max="100" placeholder="VD: 10"></div>
    <div class="hai"><button class="nut xam" id="phi-huy">Huỷ</button><button class="nut" id="phi-luu">Lưu</button></div>`);
  const veChuPhi = () => { const e = $('phi-chu'); if (e) e.textContent = 'Khấu trừ phí sàn ' + phiApp() + '%'; };
  veChuPhi();
  window.moPhiApp = function () { $('phi-so').value = phiApp(); moLop('o-phi'); };
  $('phi-huy').onclick = () => dongLop('o-phi');
  $('phi-luu').onclick = () => {
    const v = $('phi-so').value.trim(), n = Math.round(Number(v));
    if (v === '' || !(n >= 0 && n <= 100)) return toast('Phí sàn phải từ 0 đến 100 — chưa lưu');
    dongLop('o-phi');
    if (n === phiApp()) return;
    // Phí đổi là tiền thu đổi: phải có mã quản lý (chủ dự án chốt 25/12).
    hoiPin('Đổi phí sàn ' + phiApp() + '% → ' + n + '%', 'Nhập mã quản lý để lưu.', MA_QL, () => {
      localStorage.setItem('appFeeSettings_gieogieo', JSON.stringify({ feePct: n }));
      veSdb(); veTT(); veChuPhi(); toast('Đã lưu phí sàn ' + n + '%');
    });
  };

  // ── Chỉ tiêu ngày / tháng cho nhân viên (chỉ hiện %, không hiện tiền) ────
  // stPickConfig / stDailyTargets / stPct chép nguyên từ posgieo — cùng cấu hình Quản lý đặt.
  const vnD = window.PosGoc ? window.PosGoc.vnDate : (...a) => vnDate(...a);
  function stPickConfig(ym, docs) {
    let best = null;
    (docs || []).forEach(x => { if (x && x.id && x.id <= ym && (!best || x.id > best.id)) best = x; });
    if (!best) return null;
    return { mode: best.mode === 'month' ? 'month' : 'weekday', weekday: { ...(best.weekday || {}) }, monthTotal: Number(best.monthTotal) || 0,
      offDays: best.id === ym ? (best.offDays || []).filter(k => String(k).startsWith(ym + '-')) : [], fromMonth: best.id };
  }
  function stDailyTargets(ym, cfg) {
    const out = {};
    if (!cfg) return out;
    const [y, m] = ym.split('-').map(Number), n = vnDate(Date.UTC(y, m, 0)).getUTCDate();
    const off = new Set(cfg.offDays || []), keys = [];
    for (let i = 1; i <= n; i++) keys.push(ym + '-' + String(i).padStart(2, '0'));
    const soNgayBan = keys.filter(k => !off.has(k)).length;
    keys.forEach(k => {
      if (off.has(k)) out[k] = 0;
      else if (cfg.mode === 'month') out[k] = soNgayBan ? (Number(cfg.monthTotal) || 0) / soNgayBan : 0;
      else out[k] = Number((cfg.weekday || {})[String(vnDate(k + 'T12:00:00Z').getUTCDay())]) || 0;
    });
    return out;
  }
  const stPct = (revenue, target) => (target > 0 ? Math.floor((Number(revenue) || 0) / target * 100) : null);
  const CFG = 'staff_target_config_gieogieo', NGAY = 'staff_target_days_gieogieo';
  const cong = v => Object.values(v || {}).filter(o => o && o.trangThai !== 'huy' && !o.boSungCua).reduce((a, o) => ({ revenue: a.revenue + (Number(o.total) || 0), bills: a.bills + 1 }), { revenue: 0, bills: 0 });
  let C = null, homNay = 0, nghe = null, ngheNgay = '', dangNap = null, napLai = false;
  async function docCfg(ym) {
    const d = await N.st.collection(CFG).doc(ym).get();
    if (d.exists) return stPickConfig(ym, [{ id: d.id, ...d.data() }]);
    const id = window.firebase.firestore.FieldPath.documentId();
    // Không sắp xếp ngược theo mã tài liệu (Firestore từ chối) — mỗi tháng một bản, đọc hết các tháng trước rồi chọn.
    const s = await N.st.collection(CFG).where(id, '<', ym).get();
    return stPickConfig(ym, s.docs.map(x => ({ id: x.id, ...x.data() })));
  }
  // Chụp doanh thu các ngày đã qua trong tháng. Ngày đã chụp chỉ đọc lại khi có bill bù / huỷ / sửa (dấu `dau` đổi);
  // ngày đọc lỗi thì giữ số cũ, lượt sau chụp tiếp và báo «chưa cập nhật».
  async function chup(ym, days, dau, today) {
    const out = { ...(days || {}) }, moi = {}, cu = [];
    for (let i = 1; i <= 31; i++) {
      const k = ym + '-' + String(i).padStart(2, '0');
      if (k >= today) break;
      const m = (dau || {})[k] || null;
      if (out[k] && (out[k].dau || null) === m) continue;
      try { moi[k] = { ...cong((await N.db.ref('orders_gieogieo/' + duong(k)).once('value')).val()), at: bay().toISOString(), ...(m ? { dau: m } : {}) }; out[k] = moi[k]; }
      catch (e) { cu.push(k); console.warn('[chỉ tiêu] chưa chụp được ngày', k, e); }
    }
    if (Object.keys(moi).length) await N.st.collection(NGAY).doc(ym).set({ days: moi }, { merge: true }).catch(e => console.warn('[chỉ tiêu] ghi số chụp', e));
    return { days: out, cu };
  }
  function tienDo() {
    if (!C || !C.cfg) return null;
    const thang = Object.entries(C.days || {}).reduce((a, [k, v]) => (k < C.today && k.startsWith(C.ym) ? a + (Number(v && v.revenue) || 0) : a), homNay);
    const dich = Object.values(C.targets || {}).reduce((a, b) => a + b, 0);
    if (!(dich > 0)) return null;
    const nghi = (C.cfg.offDays || []).includes(C.today);
    return { nghi, ngay: nghi ? null : stPct(homNay, C.targets[C.today] || 0), thang: stPct(thang, dich), so: Number(C.ym.slice(5)), cu: (C.cu || []).length };
  }
  function veVien() {
    const chu = document.querySelector('.bnp .chu'), p = tienDo();
    if (chu) chu.textContent = !p ? '' : p.nghi ? 'Nghỉ' : p.ngay == null ? '' : p.ngay + '%';
  }
  function napChiTieu(ep) {
    const today = khoa(), ym = today.slice(0, 7);
    if (ngheNgay !== today) {
      if (nghe) nghe.off('value');
      ngheNgay = today; homNay = 0; C = null;
      nghe = N.db.ref('orders_gieogieo/' + duong(today));
      nghe.on('value', s => { homNay = cong(s.val()).revenue; veVien(); }, e => console.warn('[chỉ tiêu]', e));
    }
    if (!ep && C && C.today === today && Date.now() - C.at < 30 * 60000) return Promise.resolve(veVien());
    // Lượt đang tải có thể đã đọc dấu cũ (bill bù vừa tới) → tải xong thì tải lại thêm một lượt.
    if (dangNap) { if (ep) napLai = true; return dangNap; }
    dangNap = (async () => {
      const [cfg, d] = await Promise.all([docCfg(ym), N.st.collection(NGAY).doc(ym).get()]);
      const x = d.exists ? d.data() : {}, r = cfg ? await chup(ym, x.days || {}, x.dau || {}, today) : { days: {}, cu: [] };
      C = { today, ym, cfg, days: r.days, cu: r.cu, targets: stDailyTargets(ym, cfg), at: Date.now() };
      veVien();
    })().catch(e => console.warn('[chỉ tiêu] chưa tải được', e)).finally(() => { dangNap = null; if (napLai) { napLai = false; napChiTieu(true); } });
    return dangNap;
  }
  const veCbTruoc = window.veCb;
  window.veCb = function () {
    veCbTruoc();
    const p = tienDo();
    if (!p) return;
    const thanh = v => `<div class="ct-thanh${v >= 100 ? ' du' : ''}"><i style="width:${Math.min(100, Math.max(0, v || 0))}%"></i></div>`;
    $('cb-than').insertAdjacentHTML('afterbegin', `<div class="nhan-o">Chỉ tiêu</div>`
      + (p.nghi ? '<div class="ca-phu">Hôm nay là ngày nghỉ.</div>' : `<div class="ct-dong"><span>Hôm nay</span><b>${p.ngay == null ? '—' : p.ngay + '%'}</b></div>${thanh(p.ngay)}`)
      + `<div class="ct-dong"><span>Tháng ${p.so}</span><b>${p.thang == null ? '—' : p.thang + '%'}</b></div>${thanh(p.thang)}`
      + (p.cu ? `<div class="ca-phu">Chưa cập nhật được ${p.cu} ngày có bill sửa — số tháng có thể thiếu.</div>` : ''));
  };
  const moCbTruoc = window.moCb;
  window.moCb = function () { napChiTieu().then(() => { if (!$('o-cb').classList.contains('an')) veCb(); }); moCbTruoc(); };
  N.napChiTieu = napChiTieu;
  veVien();                                             // bỏ con số mẫu của vỏ ngay
  const cho = setInterval(() => { if (!N.st || !N.db) return; clearInterval(cho); N.sanSang.then(() => { if (N.canGan) return; napChiTieu(); setInterval(() => napChiTieu(), 10 * 60000); }); }, 300);
})();
