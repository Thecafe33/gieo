// Quản lý Gieo mới ▸ Cài đặt: cửa hàng, quy trình ca, tự động, nhật ký.
// Ghi đúng khuôn app cũ. Cấu hình ca / tự động là của TỪNG quán. Chưa nối: xuất dữ liệu.
(function (root) {
  'use strict';
  const N = root.NoiQL;
  if (!N) return;
  const D = { quan: [], cl: [], ly: [], tien: {}, tuDong: {}, chay: {}, e2: {}, nv: [], nk: null, sq: null, lech: null };
  N.du.cai = D;
  const q = s => esc(JSON.stringify(String(s)));
  const loi = e => root.showError((e && (e.message || e.code)) || String(e));
  const xem = () => (root.QL_ALL ? N.quanDs[0].id : N.view);
  const coll = ten => root.GieoData.collFor(ten, xem());
  const chung = ten => root.fstore.collection(ten);
  const nay = () => vnDate().toISOString();
  const gio = iso => { if (!iso) return ''; const d = vnDate(iso); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const THU = [[2, 'T2'], [3, 'T3'], [4, 'T4'], [5, 'T5'], [6, 'T6'], [7, 'T7'], [8, 'CN']];
  const tenThu = ds => (!ds || !ds.length || ds.length === 7 ? 'Mọi ngày' : THU.filter(([v]) => ds.includes(v)).map(([, t]) => t).join(', '));
  const TU_KIEM = [['', 'Tích xác nhận'], ['prep_ready', 'Tự kiểm: đủ bán thành phẩm'], ['stockcount_due', 'Tự kiểm: đã kiểm kho theo lịch']];
  let dang = false;

  N.batPhan.push(async () => {
    const nghe = (query, nhan) => new Promise((ok, hong) => query.onSnapshot(s => { nhan(s); ok(); N.veLai(); }, hong));
    const ds = s => s.docs.map(d => ({ id: d.id, ...d.data() }));
    const mot = s => (s.exists ? s.data() : {});
    await Promise.all([
      nghe(chung('stores_gieogieo'), s => { D.quan = ds(s).sort((a, b) => a.id.localeCompare(b.id)); }),
      nghe(coll('shift_checklists_gieogieo'), s => { D.cl = ds(s).sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0)); }),
      nghe(coll('waste_reasons_gieogieo'), s => { D.ly = ds(s).sort((a, b) => String(a.label || '').localeCompare(b.label || '', 'vi')); }),
      nghe(coll('finance_gieogieo').doc('current'), s => { D.tien = mot(s); }),
      nghe(coll('duty_digests_gieogieo').doc('_automation_config'), s => { D.tuDong = mot(s); }),
      nghe(coll('duty_digests_gieogieo').doc('_automation'), s => { D.chay = mot(s); }),
      nghe(coll('duty_digests_gieogieo').doc('_engine2'), s => { D.e2 = mot(s); }),
      // [REVIEW-6 · 07] việc cân nhóm dễ nhầm còn chờ làm ở quầy — quá hạn khi đã sang ngày hoặc ca được giao đã ra.
      nghe(coll('duty_digests_gieogieo').doc('_engine2').collection('tasks').where('pending', '==', true).limit(100), s => {
        D.canNhom = ds(s).filter(t => ['mixup_group_weigh', 'mixup_reweigh'].includes(t.kind) && !['done', 'cancelled', 'superseded'].includes(t.status));
        Promise.all(D.canNhom.filter(t => t.shiftId).map(t => coll('employee_shifts_gieogieo').doc(t.shiftId).get().then(c => { t.caXong = !!(c.exists && c.data().checkedOutAt); }))).then(() => N.veLai()).catch(() => {});
      }),
      nghe(coll('employees_gieogieo'), s => { D.nv = ds(s).filter(e => e.active !== false).sort((a, b) => String(a.fullName).localeCompare(String(b.fullName), 'vi')); }),
    ]);
  });

  async function luu(nut, lam) {
    if (dang) return;
    dang = true; if ($(nut)) $(nut).disabled = true;
    try { await lam(); }
    catch (e) { loi(e); }
    finally { dang = false; if ($(nut)) $(nut).disabled = false; }
  }
  const lam = async f => { try { await f(); } catch (e) { loi(e); } };
  const trong = t => `<div class="trong">${t}</div>`;
  const chanCai = (viec, them = '') => `<div class="pp-chan">${them}<span class="gian"></span><button class="nut trang" onclick="dong()">Huỷ</button><button class="nut" id="cai-luu" onclick="${viec}">Lưu</button></div>`;

  // ── Cửa hàng ────────────────────────────────────────────────────────────
  function manQuan() {
    const cur = root.QL_ALL ? null : N.view;
    const the = D.quan.map(s => {
      const bat = s.active !== false;
      return `<div class="the">${dauThe('kho', esc(s.name || s.id.toUpperCase()), `${s.id.toUpperCase()} · ${bat ? (s.catalogReady ? 'Đang bán' : 'Chưa thiết lập xong') : 'Đã ngừng'}`)}
        ${hang('Địa chỉ', esc(s.address || 'Chưa khai'))}
        ${hang('Mã đăng nhập máy POS', '', `<b style="letter-spacing:.12em">${esc(s.code || '—')}</b>`)}
        <div class="nutr"><button class="nut nho trang" onclick="ghi(()=>caiSuaQuan(${q(s.id)}))">Sửa thông tin</button><button class="nut nho trang" onclick="ghi(()=>caiDoiMa(${q(s.id)}))">Đổi mã</button>
        ${!s.catalogReady && cur && s.id !== cur ? `<button class="nut nho" onclick="ghi(()=>caiTiepTuc(${q(s.id)}))">Tiếp tục thiết lập</button>` : ''}
        ${s.id !== (cur || 'gg01') ? `<button class="nut nho trang" onclick="ghi(()=>caiNgung(${q(s.id)}))">${bat ? 'Ngừng bán' : 'Mở lại'}</button>` : ''}</div></div>`;
    }).join('');
    const lech = D.lech === null ? '' : D.lech.filter(x => x.kind !== 'thua').length
      ? `<div class="goi">${D.lech.filter(x => x.kind !== 'thua').length} chỗ lệch hoặc thiếu giữa các quán.</div><button class="nut rong" onclick="ghi(()=>caiDongBo(true))">Sửa chỗ lệch</button>`
      : '<div class="goi">Danh mục các quán khớp nhau.</div>';
    return `<div class="luoi2">${the || `<div class="the">${trong('Chưa khai cửa hàng.')}</div>`}
      <div class="the">${dauThe('kho', 'Thêm điểm bán', 'Chép danh mục, tồn bắt đầu từ 0')}<button class="nut rong" onclick="ghi(()=>caiThemQuan())">+ Thêm cửa hàng</button></div>
      <div class="the">${dauThe('clip', 'Danh mục giữa các quán', 'Không đụng tồn kho')}<button class="nut trang rong" id="cai-kiem" onclick="caiDongBo(false)">Kiểm tra</button>${lech}</div></div>`;
  }
  const oQuan = s => `<div class="luoi-o">${truong('Tên cửa hàng', `<input id="cq-ten" value="${esc(s?.name || '')}">`)}${truong('Địa chỉ', `<input id="cq-dc" value="${esc(s?.address || '')}">`)}</div>`;
  root.caiSuaQuan = id => { const s = D.quan.find(x => x.id === id); mo('Thông tin ' + id.toUpperCase(), oQuan(s) + chanCai(`caiLuuQuan(${q(id)})`)); };
  root.caiLuuQuan = id => luu('cai-luu', async () => {
    const name = $('cq-ten').value.trim(), address = $('cq-dc').value.trim();
    if (!name || !address) return toast('Tên và địa chỉ không được trống');
    await chung('stores_gieogieo').doc(id).update({ name, address, updatedAt: nay() });
    logAudit('update', 'store', id, { name, address });
    dong(); toast('Đã lưu — máy quầy cập nhật ở lần mở kế tiếp');
  });
  root.caiDoiMa = id => hoi('Đổi mã đăng nhập?', `Mã cũ của ${esc(id.toUpperCase())} hết dùng cho máy mới. Máy đang đăng nhập vẫn chạy.`, 'Đổi mã', () => lam(async () => {
    const list = await root.GieoData.stores(true), code = storeNewCode(new Set(list.map(x => x.code)));
    await chung('stores_gieogieo').doc(id).update({ code, updatedAt: nay() });
    logAudit('update', 'store', id, { codeChanged: true });
    toast('Mã mới: ' + code);
  }));
  root.caiNgung = id => {
    const s = D.quan.find(x => x.id === id), ngung = s.active !== false;
    hoi(ngung ? 'Ngừng bán ở điểm này?' : 'Mở lại điểm này?', ngung ? `Máy mới không đăng nhập được, danh mục thôi đồng bộ sang ${esc(id.toUpperCase())}. Máy đang chạy không bị đẩy ra; dữ liệu giữ nguyên.` : `Mở lại ${esc(id.toUpperCase())} và chép danh mục còn thiếu.`, ngung ? 'Ngừng bán' : 'Mở lại', () => lam(async () => {
      await chung('stores_gieogieo').doc(id).update({ active: !ngung, updatedAt: nay() });
      logAudit('update', 'store', id, { active: !ngung });
      if (!ngung) { await root.GieoData.stores(true); await root.GieoData.catalogDiff(true); }
      toast(ngung ? 'Đã ngừng' : 'Đã mở lại');
    }), ngung);
  };
  root.caiDongBo = async function (sua) {
    if ($('cai-kiem')) $('cai-kiem').disabled = true;
    await lam(async () => {
      D.lech = await root.GieoData.catalogDiff(!!sua);
      if (sua) { logAudit('catalog_sync', 'store', '*', { fixed: D.lech.filter(x => x.kind !== 'thua').length }); D.lech = await root.GieoData.catalogDiff(false); toast('Đã đồng bộ danh mục'); }
      ve(true);
    });
    if ($('cai-kiem')) $('cai-kiem').disabled = false;
  };
  async function chepNguong(id, tu, chiKhiChuaCo) {
    const ref = root.GieoData.collFor('finance_gieogieo', id).doc('current');
    if (chiKhiChuaCo && (await ref.get()).exists) return;
    const nguon = await root.GieoData.collFor('finance_gieogieo', tu).doc('current').get(), cu = nguon.exists ? nguon.data() : {}, o = {};
    FINANCE_COPY_FIELDS.forEach(k => { if (cu[k] !== undefined) o[k] = cu[k]; });
    await ref.set({ ...o, copiedFrom: tu, copiedAt: nay() }, { merge: true });
  }
  root.caiThemQuan = () => mo('Thêm cửa hàng', oQuan(null) + '<div class="goi">Danh mục nguyên liệu, bán thành phẩm và ngưỡng được chép từ quán đang xem. Tồn bắt đầu từ 0.</div>' + chanCai('caiTaoQuan()'));
  root.caiTaoQuan = () => luu('cai-luu', async () => {
    const name = $('cq-ten').value.trim(), address = $('cq-dc').value.trim();
    if (!name || !address) return toast('Nhập đủ tên và địa chỉ');
    const list = (await root.GieoData.stores(true)).filter(x => root.GieoData.hopLe(x.id)), cur = N.view;
    const code = storeNewCode(new Set(list.map(x => x.code)));
    let so = list.reduce((m, x) => Math.max(m, Number(x.id.slice(2)) || 0), 1), id = '', ref = null;
    // Máy khác vừa lấy mã này thì giao dịch trả về false → lấy số kế tiếp, không ghi đè hồ sơ của nhau.
    for (let lan = 0; !id && lan < 20; lan++) {
      const thu = 'gg' + String(++so).padStart(2, '0'), r = chung('stores_gieogieo').doc(thu);
      const duoc = await root.fstore.runTransaction(async t => {
        if ((await t.get(r)).exists) return false;
        t.set(r, { name, address, code, active: true, catalogReady: false, createdAt: nay(), createdBy: 'management' });
        return true;
      });
      if (duoc) { id = thu; ref = r; }
    }
    if (!id) return toast('Không lấy được mã cửa hàng mới — tải lại rồi thử');
    toast('Đang chép danh mục sang ' + id.toUpperCase() + '…');
    const dem = await root.GieoData.seedNewStore(id);
    await ref.update({ catalogReady: true, seededAt: nay(), seedCounts: dem });
    await chepNguong(id, cur);
    await root.GieoData.stores(true);
    await root.GieoData.catalogDiff(true);
    logAudit('create', 'store', id, { name, address });
    dong(); toast(`Đã tạo ${id.toUpperCase()} · mã đăng nhập: ${code}`);
  });
  root.caiTiepTuc = id => hoi('Tiếp tục thiết lập?', `Chỉ chép phần còn thiếu từ quán đang xem sang ${esc(id.toUpperCase())}.`, 'Chép phần thiếu', () => lam(async () => {
    const cur = N.view, dem = {};
    const themThieu = async (name, doi) => {
      const [nguon, dich] = await Promise.all([chung(name).get(), root.GieoData.collFor(name, id).get()]);
      const co = new Set(dich.docs.map(d => d.id)), thieu = nguon.docs.filter(d => !co.has(d.id));
      for (let i = 0; i < thieu.length; i += 400) {
        const b = root.fstore.batch();
        thieu.slice(i, i + 400).forEach(d => b.set(root.GieoData.collFor(name, id).doc(d.id), doi(d.data())));
        await b.commit();
      }
      dem[name] = thieu.length;
    };
    for (const name of Object.keys(root.GieoData.CATALOG_FIELDS)) {
      await themThieu(name, src => { const o = {}; root.GieoData.CATALOG_FIELDS[name].forEach(k => { if (src[k] !== undefined) o[k] = src[k]; }); return Object.assign(o, { currentStock: 0, createdAt: nay() }); });
    }
    await chepNguong(id, cur, true);
    await chung('stores_gieogieo').doc(id).update({ catalogReady: true, seededAt: nay(), resumedSetup: dem });
    await root.GieoData.stores(true);
    await root.GieoData.catalogDiff(true);
    logAudit('resume_setup', 'store', id, dem);
    toast(id.toUpperCase() + ' đã thiết lập xong');
  }));

  // ── Quy trình ca ────────────────────────────────────────────────────────
  root.caiPha = 'open';
  function manCa() {
    const ds = D.cl.filter(c => c.phase === root.caiPha);
    const dongCl = (c, i) => `<div class="hang"><button class="chu" style="text-align:left" onclick="ghi(()=>caiSuaBuoc(${q(c.id)}))">${esc(c.label || '')}<small>${esc((TU_KIEM.find(k => k[0] === (c.autoCheck || '')) || TU_KIEM[0])[1])} · ${tenThu(c.activeDays)}${c.minDurationSec ? ` · tối thiểu ${Number(c.minDurationSec)}s` : ''}${c.blocking ? ' · bắt buộc' : ''}</small></button><button class="tron-n" aria-label="Đưa lên" ${i ? '' : 'disabled style="opacity:.3"'} onclick="ghi(()=>caiDoiCho(${q(c.id)},-1))">↑</button>${gat(c.active !== false, `ghi(()=>caiBatBuoc(${q(c.id)}))`, esc(c.label || ''))}</div>`;
    const dongLy = r => `<div class="hang"><span class="chu">${esc(r.label || '')}<small>${r.active === false ? 'Đang tắt · phiếu cũ vẫn đọc được' : 'Đang dùng'}</small></span>${gat(r.active !== false, `ghi(()=>caiBatLy(${q(r.id)}))`, esc(r.label || ''))}<button class="tron-n do-n" aria-label="Xoá lý do" onclick="ghi(()=>caiXoaLy(${q(r.id)}))">✕</button></div>`;
    const t = D.tien, oTien = (nhan, id, v, goi) => truong(nhan, `<input id="${id}" inputmode="numeric" value="${v || v === 0 ? soVN(v) : ''}" placeholder="${goi || ''}">`);
    return `<div class="luoi2"><div class="the">${dauThe('clip', 'Checklist ca', 'Máy quầy làm đúng các bước này')}
        <div class="seg">${[['open', 'Đầu ca'], ['close', 'Cuối ca']].map(([k, ten]) => `<button class="${root.caiPha === k ? 'on' : ''}" onclick="caiPha='${k}';ve(true)">${ten}</button>`).join('')}</div>
        ${ds.map(dongCl).join('') || trong('Chưa có bước tự thêm.')}<button class="nut trang rong" style="margin-top:10px" onclick="ghi(()=>caiSuaBuoc(''))">+ Thêm bước</button></div>
      <div class="the">${dauThe('so', 'Tiền giao ca', 'Đặt riêng cho từng quán')}${oTien('Dung sai đối soát (đ)', 'ct-ds', t.cashToleranceAmount || 0)}${oTien('Dung sai giao ca (đ)', 'ct-gc', t.handoverToleranceAmount, 'Để trống: nửa dung sai đối soát')}${oTien('Tiền giữ lại hôm sau (đ)', 'ct-gl', t.openingCashNextDayDefault || 0)}<button class="nut rong" id="cai-tien" style="margin-top:12px" onclick="ghi(()=>caiLuuTien())">Lưu</button></div>
      <div class="the">${dauThe('lua', 'Lý do hao hụt', 'Máy quầy chọn lúc báo hao hụt')}${D.ly.map(dongLy).join('') || trong('Chưa có lý do nào.')}<button class="nut trang rong" style="margin-top:10px" onclick="ghi(()=>caiThemLy())">+ Lý do mới</button></div></div>`;
  }
  root.caiSuaBuoc = function (id) {
    const c = D.cl.find(x => x.id === id) || { activeDays: THU.map(x => x[0]) };
    const ngay = c.activeDays && c.activeDays.length ? c.activeDays : THU.map(x => x[0]);
    mo(id ? 'Sửa bước' : 'Thêm bước ' + (root.caiPha === 'open' ? 'đầu ca' : 'cuối ca'), `<div class="luoi-o">${truong('Nội dung công việc', `<input id="cl-ten" value="${esc(c.label || '')}">`)}${truong('Cách xác nhận', `<select id="cl-kieu">${TU_KIEM.map(([k, t]) => `<option value="${k}" ${k === (c.autoCheck || '') ? 'selected' : ''}>${t}</option>`).join('')}</select>`)}${truong('Thời gian tối thiểu (giây)', `<input id="cl-giay" type="number" inputmode="numeric" value="${Number(c.minDurationSec) || 0}">`)}</div>
      <div class="truong" style="margin-top:12px"><span>Áp dụng các ngày</span><div class="chip" id="cl-ngay" style="flex-wrap:wrap">${THU.map(([v, t]) => `<button type="button" data-v="${v}" class="${ngay.includes(v) ? 'on' : ''}" onclick="this.classList.toggle('on')">${t}</button>`).join('')}</div></div>
      <div class="hang"><span class="chu">Bắt buộc<small>Chưa xong thì không đi tiếp được</small></span>${gat(!!c.blocking, "this.classList.toggle('on')", 'Bắt buộc')}</div>${chanCai(`caiLuuBuoc(${q(id)})`, id ? `<button class="nut trang" onclick="caiXoaBuoc(${q(id)})">Xoá bước</button>` : '')}`);
  };
  root.caiLuuBuoc = id => luu('cai-luu', async () => {
    const label = $('cl-ten').value.trim(), days = [...document.querySelectorAll('#cl-ngay [data-v].on')].map(b => Number(b.dataset.v));
    if (!label) return toast('Nhập nội dung công việc');
    if (!days.length) return toast('Chọn ít nhất 1 thứ áp dụng');
    const autoCheck = $('cl-kieu').value || null;
    const data = { label, type: autoCheck ? 'auto' : 'manual', autoCheck, blocking: document.querySelector('#pp-noi .gat').classList.contains('on'), activeDays: days, minDurationSec: Math.max(0, Math.round(Number($('cl-giay').value)) || 0) };
    if (id) await coll('shift_checklists_gieogieo').doc(id).update({ ...data, updatedAt: nay() });
    else {
      const cung = D.cl.filter(c => c.phase === root.caiPha);
      await coll('shift_checklists_gieogieo').add({ ...data, phase: root.caiPha, order: cung.length ? Math.max(...cung.map(c => Number(c.order) || 0)) + 1 : 1, active: true, createdAt: nay() });
    }
    logAudit(id ? 'update' : 'create', 'shift_checklist', id, { label });
    dong(); toast('Đã lưu');
  });
  root.caiXoaBuoc = id => hoi('Xoá bước này?', esc(D.cl.find(c => c.id === id)?.label || ''), 'Xoá', () => lam(async () => {
    await coll('shift_checklists_gieogieo').doc(id).delete(); logAudit('delete', 'shift_checklist', id, {}); toast('Đã xoá');
  }), true);
  root.caiBatBuoc = id => lam(async () => { const c = D.cl.find(x => x.id === id); await coll('shift_checklists_gieogieo').doc(id).update({ active: c.active === false, updatedAt: nay() }); });
  root.caiDoiCho = (id, buoc) => lam(async () => {
    const c = D.cl.find(x => x.id === id), ds = D.cl.filter(x => x.phase === c.phase), k = ds[ds.indexOf(c) + buoc];
    if (!k) return;
    const b = root.fstore.batch();
    b.update(coll('shift_checklists_gieogieo').doc(c.id), { order: Number(k.order) || 0 });
    b.update(coll('shift_checklists_gieogieo').doc(k.id), { order: Number(c.order) || 0 });
    await b.commit();
  });
  root.caiThemLy = () => mo('Lý do hao hụt mới', `<div class="luoi-o">${truong('Lý do', '<input id="ly-ten">')}</div>${chanCai('caiLuuLy()')}`);
  root.caiLuuLy = () => luu('cai-luu', async () => {
    const label = $('ly-ten').value.trim();
    if (!label) return toast('Nhập lý do');
    await coll('waste_reasons_gieogieo').add({ label, active: true, createdAt: nay() });
    dong(); toast('Đã thêm');
  });
  root.caiBatLy = id => lam(async () => { const r = D.ly.find(x => x.id === id); await coll('waste_reasons_gieogieo').doc(id).update({ active: r.active === false }); });
  root.caiXoaLy = id => hoi('Xoá lý do này?', esc(D.ly.find(x => x.id === id)?.label || ''), 'Xoá', () => lam(async () => { await coll('waste_reasons_gieogieo').doc(id).delete(); toast('Đã xoá'); }), true);
  root.caiLuuTien = () => luu('cai-tien', async () => {
    const so = id => Number(String($(id).value).replace(/\D/g, '')) || 0;
    // Trống = «chưa khai» (null): quầy tự lấy một nửa dung sai ngày. Số 0 = phải khớp tuyệt đối.
    const data = { cashToleranceAmount: so('ct-ds'), handoverToleranceAmount: String($('ct-gc').value).trim() === '' ? null : so('ct-gc'), openingCashNextDayDefault: so('ct-gl') };
    await coll('finance_gieogieo').doc('current').set(data, { merge: true });
    logAudit('update', 'cash_settings', 'current', data);
    toast('Đã lưu cấu hình');
  });

  // ── Tự động ─────────────────────────────────────────────────────────────
  const chonNv = (id, dang_) => `<select id="${id}"><option value="">Chưa phân công</option>${D.nv.map(e => `<option value="${esc(e.id)}" ${dang_ === e.id ? 'selected' : ''}>${esc(e.fullName || '')}</option>`).join('')}</select>`;
  const chonMot = (id, ds, dang_) => `<select id="${id}">${ds.map(([k, t]) => `<option value="${k}" ${k === dang_ ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  function theCanNhom(ngay) {
    const ds = (D.canNhom || []).map(t => ({ ...t, tre: t.businessDate < ngay || !!t.caXong })).sort((a, b) => Number(b.tre) - Number(a.tre) || String(a.createdAt).localeCompare(String(b.createdAt)));
    if (!ds.length) return '';
    const tre = ds.filter(t => t.tre).length;
    return `<div class="the" id="cai-can-nhom">${dauThe('may', 'Cân nhóm dễ nhầm đang chờ', tre ? tre + ' việc quá hạn' : ds.length + ' việc chờ làm ở quầy')}
      ${ds.map(t => `<div class="hang"><span class="chu">${esc(t.itemName || '')}<small>${t.kind === 'mixup_reweigh' ? 'Cân lại trước khi bán' : 'Cân bàn giao'} · ${esc(t.assigneeName || 'người mở ca')} · ${esc(String(t.businessDate || '').split('-').reverse().join('/'))}</small></span>${t.tre ? '<b style="color:#e0313b">Quá hạn</b>' : '<span>Đang chờ</span>'}</div>`).join('')}</div>`;
  }
  function manTuDong() {
    const c = D.tuDong, e = D.e2, ngay = dkey(vnDate());
    const tt = !c.enabled ? 'Đang tắt' : D.chay.heartbeatAt ? 'Nhịp gần nhất ' + gio(D.chay.heartbeatAt) : 'Đã bật, chưa thấy bộ xử lý chạy';
    return `<div class="luoi2"><div class="the">${dauThe('may', 'Công việc tự động', esc(tt))}
        ${truong('Trạng thái', chonMot('td-bat', [['off', 'Tắt'], ['on', 'Bật']], c.enabled ? 'on' : 'off'))}${truong('Chế độ', chonMot('td-che', [['shadow', 'Chạy thử — giữ cảnh báo hiện tại'], ['active', 'Chạy thật — tự xử lý']], c.mode === 'active' ? 'active' : 'shadow'))}
        ${truong('Tính từ ngày', `<input id="td-tu" type="date" value="${esc(c.startDate || ngay)}">`)}${truong('Ngưỡng khoản nhỏ (đ)', `<input id="td-nguong" inputmode="numeric" value="${soVN(Number(c.lowValueLimit) || 0)}">`)}
        ${truong('Phụ trách vận hành', chonNv('td-vh', c.owners?.operations?.id))}${truong('Phụ trách kho', chonNv('td-kho', c.owners?.stock?.id))}${truong('Dự phòng vận hành', chonNv('td-vh2', c.backups?.operations?.id))}${truong('Dự phòng kho', chonNv('td-kho2', c.backups?.stock?.id))}
        <div class="hang"><span class="chu">Các máy quầy đã cập nhật<small>Bắt buộc khi chạy thật</small></span>${gat(!!c.fleet20Confirmed, "this.classList.toggle('on')", 'Máy quầy đã cập nhật cho công việc tự động')}</div>
        <button class="nut rong" id="cai-td" style="margin-top:12px" onclick="ghi(()=>caiLuuTuDong())">Lưu</button><div class="goi">Nếu bộ xử lý ngừng, việc gốc vẫn hiện ở Kho → Cần xử lý.</div></div>
      <div class="the">${dauThe('may', 'Cân và giải thích lệch', e.enabled ? (e.mode === 'active' ? 'Đang tự phân bổ và giao cân' : 'Đang chạy thử') : 'Mặc định tắt')}
        ${truong('Theo dõi', chonMot('e2-bat', [['off', 'Tắt'], ['on', 'Bật']], e.enabled ? 'on' : 'off'))}${truong('Cách hoạt động', chonMot('e2-che', [['shadow', 'Chạy thử — chỉ xem đề xuất'], ['active', 'Tự phân bổ và giao cân']], e.mode === 'active' ? 'active' : 'shadow'))}
        ${truong('Tính từ ngày', `<input id="e2-tu" type="date" value="${esc(e.fromDate || ngay)}">`)}
        <div class="hang"><span class="chu">Các máy quầy đã cập nhật<small>Bắt buộc khi tự phân bổ</small></span>${gat(!!e.fleetConfirmed, "this.classList.toggle('on')", 'Máy quầy đã cập nhật cho cân lệch')}</div>
        <button class="nut rong" id="cai-e2" style="margin-top:12px" onclick="ghi(()=>caiLuuE2())">Lưu</button><div class="goi">Không tự ghi hao hụt lần nữa và không tự trừ lương. Cần bộ xử lý nền chạy kèm.</div></div>${theCanNhom(ngay)}</div>`;
  }
  const bat = nhan => document.querySelector(`#noi .gat[aria-label="${nhan}"]`).classList.contains('on');
  root.caiLuuTuDong = () => luu('cai-td', async () => {
    const c = D.tuDong, enabled = $('td-bat').value === 'on';
    const ref = coll('duty_digests_gieogieo').doc('_automation_config'), goc = coll('duty_digests_gieogieo').doc('_automation');
    const b = root.fstore.batch();
    if (!enabled) {
      if (!c.enabled) return toast('Đang tắt sẵn');
      b.set(ref, { enabled: false, updatedAt: new Date().toISOString(), by: 'quanlygieo' }, { merge: true });
      b.set(goc, { enabled: false }, { merge: true });
      await b.commit(); return toast('Đã tắt tự động; giữ các thiết lập và lịch sử');
    }
    const startDate = $('td-tu').value, tuoi = Date.parse(dkey(vnDate()) + 'T00:00:00+07:00') - Date.parse(startDate + 'T00:00:00+07:00');
    if (!Number.isFinite(tuoi) || tuoi < 0 || ((!c.enabled || startDate !== c.startDate) && tuoi > 31 * 86400000)) return toast('Chọn ngày trong 31 ngày gần nhất');
    const mode = $('td-che').value, fleet20Confirmed = bat('Máy quầy đã cập nhật cho công việc tự động'), lowValueLimit = Number(String($('td-nguong').value).replace(/\D/g, '')) || 0;
    if (mode === 'active' && !fleet20Confirmed) return toast('Cập nhật các máy quầy trước khi chạy thật');
    const nguoi = id => { const e = D.nv.find(x => x.id === $(id).value); return { id: e?.id || '', name: e?.fullName || '' }; };
    const owners = { operations: nguoi('td-vh'), stock: nguoi('td-kho') }, backups = { operations: nguoi('td-vh2'), stock: nguoi('td-kho2') };
    if (!owners.operations.id || !owners.stock.id) return toast('Chọn người phụ trách vận hành và kho trước khi bật');
    b.set(ref, { enabled, mode, fleet20Confirmed, lowValueLimit, disputeDays: 7, startDate, owners, backups, updatedAt: new Date().toISOString(), by: 'quanlygieo' }, { merge: true });
    // Đổi chính sách thì bộ xử lý quét lại từ đầu; hồ sơ và lịch sử giữ nguyên.
    b.set(goc, { enabled, mode, ready: false, bootstrap: { phase: 0, cursor: '' }, lastError: '' }, { merge: true });
    await b.commit();
    logAudit('update', 'automation_config', '_automation_config', { enabled, mode });
    toast('Đã lưu; bộ xử lý nền sẽ tiếp nhận');
  });
  root.caiLuuE2 = () => luu('cai-e2', async () => {
    const enabled = $('e2-bat').value === 'on', mode = $('e2-che').value, fromDate = $('e2-tu').value, fleetConfirmed = bat('Máy quầy đã cập nhật cho cân lệch');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate)) return toast('Chọn ngày bắt đầu hợp lệ');
    if (enabled && mode === 'active' && !fleetConfirmed) return toast('Cần cập nhật các máy quầy trước khi bật tự động');
    const ref = coll('duty_digests_gieogieo').doc('_engine2');
    await root.fstore.runTransaction(async t => {
      const s = await t.get(ref);
      t.set(ref, { enabled, mode, fromDate, fleetConfirmed, protocolVersion: 1, settingsRevision: (s.exists ? s.data().settingsRevision || 0 : 0) + 1, settingsUpdatedAt: new Date().toISOString() }, { merge: true });
    });
    logAudit('update', 'engine2_config', '_engine2', { enabled, mode });
    toast('Đã lưu');
  });

  // ── Nhật ký ─────────────────────────────────────────────────────────────
  const VIEC_NK = { create: 'Tạo', update: 'Sửa', delete: 'Xoá', approve: 'Duyệt', reject: 'Từ chối', cancel: 'Huỷ', recipe_change: 'Đổi công thức', catalog_sync: 'Đồng bộ danh mục', resume_setup: 'Thiết lập tiếp' };
  const loc = { ngay: '', tim: '' };
  async function taiNk() {
    const s = loc.ngay
      ? await chung('audit_logs_gieogieo').where('createdAt', '>=', new Date(loc.ngay + 'T00:00:00+07:00').toISOString()).where('createdAt', '<', new Date(new Date(loc.ngay + 'T00:00:00+07:00').getTime() + 86400000).toISOString()).get()
      : await chung('audit_logs_gieogieo').orderBy('createdAt', 'desc').limit(100).get();
    D.nk = s.docs.map(d => d.data()).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }
  function dongNk() {
    const k = boDau(loc.tim.trim().toLowerCase());
    const ds = D.nk.filter(x => (root.QL_ALL || (x.storeId || 'gg01') === N.view) && (!k || boDau(`${x.action} ${x.entity} ${x.entityId} ${JSON.stringify(x.details || {})}`.toLowerCase()).includes(k)));
    return ds.map(x => hang(esc(`${VIEC_NK[x.action] || x.action} · ${x.entity}`), esc(`${x.entityId || ''}${root.QL_ALL ? ' · ' + (x.storeId || 'gg01').toUpperCase() : ''}`), `<em>${gio(x.createdAt)}</em>`)).join('') || trong('Không có thao tác nào khớp.');
  }
  function manNk() {
    if (D.nk === null) { taiNk().then(() => ve(true), loi); return `<div class="the">${trong('Đang tải…')}</div>`; }
    return `<div class="luoi2"><div class="the">${dauThe('so', 'Nhật ký thao tác', loc.ngay ? 'Cả ngày đã chọn' : '100 thao tác mới nhất')}<div class="hai-o">${truong('Ngày', `<input type="date" id="nk-ngay" value="${loc.ngay}" onchange="caiNkNgay(this.value)">`)}${truong('Tìm mã, tên', `<input id="nk-tim" value="${esc(loc.tim)}" oninput="caiNkTim(this.value)">`)}</div><div id="nk-ds">${dongNk()}</div></div>
      ${theSoQuay()}
      ${theXuat()}</div>`;
  }
  root.caiNkNgay = v => { loc.ngay = v; D.nk = null; ve(true); };
  root.caiNkTim = v => { loc.tim = v; $('nk-ds').innerHTML = dongNk(); };

  // ── Sổ quầy: mở két tay và in lại tem / bill ────────────────────────────
  // Đọc đúng hai sổ quầy ghi (cash_drawer_logs / label_reprints, riêng từng quán), theo ngày. Chỉ xem.
  const SQ = { loai: 'ket', ngay: '', tim: '' };
  const SO_QUAY = { ket: 'cash_drawer_logs_gieogieo', in: 'label_reprints_gieogieo' };
  let luotSq = 0;
  const quanXem = () => (root.QL_ALL ? N.quanDs.map(x => x.id) : [N.view]);
  async function taiSq() {
    const luot = ++luotSq, khoa = [SQ.loai, SQ.ngay, quanXem().join()].join('|');
    const ds = (await Promise.all(quanXem().map(async st => (await root.GieoData.collFor(SO_QUAY[SQ.loai], st).where('businessDate', '==', SQ.ngay).get())
      .docs.map(d => ({ ...d.data(), quan: st }))))).flat();
    const luc = x => String(x.createdAt || x.at || '');
    if (luot === luotSq) D.sq = { khoa, ds: ds.sort((a, b) => luc(b).localeCompare(luc(a))) };
  }
  const gioPhut = iso => gio(iso).slice(6);
  const noi = x => (root.QL_ALL ? ' · ' + x.quan.toUpperCase() : '');
  const PHAM = { all: 'cả đơn', item: 'một món', unit: 'một ly' };
  function dongSq() {
    const k = boDau(SQ.tim.trim().toLowerCase());
    const loc_ = D.sq.ds.filter(x => !k || boDau(`${x.employeeName || ''} ${x.reason || ''} ${x.note || ''} ${x.billCode || ''} ${x.detail || ''} ${(x.staffOnShift || []).join(' ')}`.toLowerCase()).includes(k));
    if (!loc_.length) return trong(D.sq.ds.length ? 'Không có lượt nào khớp.' : SQ.loai === 'ket' ? 'Không có lần mở két nào ngoài lúc thanh toán.' : 'Không có lượt in lại nào ngày này.');
    if (SQ.loai === 'ket') return loc_.map(x => hang(esc(x.employeeName || '—'), esc(`${x.reason || ''}${x.note ? ' · ' + x.note : ''}${noi(x)}`), `<em>${gioPhut(x.createdAt)}</em>`)).join('');
    return loc_.map(x => hang(esc(`${x.kind === 'tem' ? 'Tem' : 'Bill'} ${PHAM[x.scope] || x.scope || ''} · ${x.billCode || ''}`),
      esc([x.detail, x.minutesSinceBill != null ? 'sau ' + x.minutesSinceBill + ' phút' : '', (x.staffOnShift || []).join(', ')].filter(Boolean).join(' · ') + noi(x)), `<em>${gioPhut(x.at)}</em>`)).join('');
  }
  // Một bill in lại từ 3 lượt trở lên thì nêu tên để đối chiếu camera (cùng ngưỡng app cũ).
  function canXem() {
    if (SQ.loai !== 'in') return '';
    const dem = {};
    D.sq.ds.forEach(x => { const b = x.billCode || x.orderId || '?'; dem[b] = (dem[b] || 0) + 1; });
    const nhieu = Object.entries(dem).filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1]);
    return nhieu.length ? `<div class="goi" id="sq-nhieu" style="color:#b42318">In lại từ 3 lượt trở lên: ${nhieu.map(([b, n]) => `${esc(b)} (${n})`).join(', ')}. Xem camera khung giờ đó.</div>` : '';
  }
  function theSoQuay() {
    if (!SQ.ngay) SQ.ngay = dkey(vnDate());
    const san = D.sq && D.sq.khoa === [SQ.loai, SQ.ngay, quanXem().join()].join('|');
    if (!san) taiSq().then(() => ve(true), loi);
    return `<div class="the" id="so-quay">${dauThe('so', 'Sổ quầy', !san ? 'Đang tải…' : `${D.sq.ds.length} lượt trong ngày`)}
      <div class="seg">${[['ket', 'Mở két'], ['in', 'In lại tem, bill']].map(([m, t]) => `<button class="${SQ.loai === m ? 'on' : ''}" onclick="caiSqLoai('${m}')">${t}</button>`).join('')}</div>
      <div class="hai-o">${truong('Ngày', `<input type="date" id="sq-ngay" value="${SQ.ngay}" onchange="caiSqNgay(this.value)">`)}${truong(SQ.loai === 'ket' ? 'Tìm người, lý do' : 'Tìm mã bill, người', `<input id="sq-tim" value="${esc(SQ.tim)}" oninput="caiSqTim(this.value)">`)}</div>
      ${san ? canXem() + `<div id="sq-ds">${dongSq()}</div>` : trong('Đang tải…')}</div>`;
  }
  root.caiSqLoai = m => { SQ.loai = m; SQ.tim = ''; ve(true); };
  root.caiSqNgay = v => { if (v) { SQ.ngay = v; ve(true); } };
  root.caiSqTim = v => { SQ.tim = v; if ($('sq-ds') && D.sq) $('sq-ds').innerHTML = dongSq(); };

  // ── Xuất dữ liệu ──────────────────────────────────────────────────────
  // File dựng bằng ĐÚNG mã của quanlygieo đang chạy (ql_xuat_goc: buildExportPayload; kiểm toán kho: UnitEngine2Export). Chỉ đọc.
  const lui = n => dkey(vnDate(Date.now() - n * 86400000));
  const X = { tu: '', den: '', dang: false, tin: '', kq: null };
  // Bản mới bán không ghi dòng sổ Firestore (lõi bán của engine3) → ghép thêm các dòng bán, không thì file thiếu toàn bộ phần bán.
  const dongBan = (kind, a, b) => N.U.sale.rows({ kind, days: root._expDateList(a, b) });
  let daGhep = false;
  function ghepDongBan() {
    if (daGhep) return; daGhep = true;
    const gocKy = root._expRange, gocTh = root.thLoadDuLieu;
    // POS mới ghi đơn ở orders_gieogieo/{năm}/{tháng}/{ngày} (POS cũ: {tháng}/{ngày}); bỏ đơn huỷ và lượt trừ kho bổ sung như noi_don.
    root.fetchOrdersForDate = async d => Object.values((await root.db.ref('orders_gieogieo/' + dkey(d).replace(/-/g, '/')).once('value')).val() || {})
      .filter(o => o && o.trangThai !== 'huy' && !o.boSungCua);
    const them = async (rows, kind, a, b) => {
      const co = new Set(rows.map(r => r.id));
      return rows.concat((await dongBan(kind, a, b)).filter(r => !co.has(r.id)));
    };
    root._expRange = async (ten, a, b) => {
      const rows = await gocKy(ten, a, b);
      const kind = ten === 'stock_transactions_gieogieo' ? 'nl' : ten === 'prep_transactions_gieogieo' ? 'prep' : '';
      return kind ? them(rows, kind, a, b) : rows;
    };
    root.thLoadDuLieu = async (a, b) => { const du = await gocTh(a, b); du.txs = await them(du.txs, 'nl', a, b); return du; };
  }
  function ketQuaXuat() {
    if (X.dang) return `<div class="trong" id="exportStatus">${esc(X.tin || 'Đang đọc dữ liệu…')}</div>`;
    const k = X.kq;
    if (!k) return '';
    return `<div class="trong" id="xuat-tom">${esc(k.tom)} · ${Math.round(k.text.length / 1024).toLocaleString('vi-VN')} KB</div>${k.thieu.length ? `<div class="trong" id="xuat-thieu" style="color:#b42318">Đọc thiếu ${k.thieu.length} phần (đã ghi trong file): ${esc(k.thieu.join(', '))}</div>` : ''}
      <button class="nut rong" style="margin-top:8px" onclick="caiXuatTai()">${ico('tai')}Tải file</button>
      <button class="nut trang rong" style="margin-top:8px" onclick="caiXuatChep()">Chép nội dung (máy không tải được file)</button>`;
  }
  function theXuat() {
    if (!X.tu) { X.tu = lui(13); X.den = lui(0); }
    return `<div class="the">${dauThe('tai', 'Xuất dữ liệu', 'Tối đa 62 ngày một lần, chỉ đọc')}<div class="hai-o">${truong('Từ ngày', `<input type="date" id="xuat-tu" value="${esc(X.tu)}" onchange="caiXuatNgay()">`)}${truong('Đến ngày', `<input type="date" id="xuat-den" value="${esc(X.den)}" onchange="caiXuatNgay()">`)}</div>
      ${[['gon', 'Bản gọn'], ['full', 'Bản đầy đủ'], ['kho', 'Bằng chứng kho']].map(([m, t]) => `<button class="nut trang rong" style="margin-top:8px" data-xuat="${m}" onclick="caiXuat('${m}')">${ico('tai')}${t}</button>`).join('')}
      <div id="xuat-kq">${ketQuaXuat()}</div></div>`;
  }
  root.caiXuatNgay = () => { X.tu = $('xuat-tu').value; X.den = $('xuat-den').value; X.kq = null; $('xuat-kq').innerHTML = ''; };
  root.caiXuat = async mode => {
    if (X.dang) return toast('Đang xuất, đợi một chút');
    if (root.QL_ALL) return toast('Chọn một điểm bán rồi xuất');
    if (!X.tu || !X.den || X.tu > X.den) return toast('Chọn khoảng ngày hợp lệ');
    if ((Date.parse(X.den) - Date.parse(X.tu)) / 86400000 >= 62) return toast('Khoảng quá dài, chọn tối đa 62 ngày');
    X.dang = true; X.kq = null; X.tin = ''; ve(true);
    try {
      if (mode === 'kho') {
        const q = root.QL_VIEW, G = root.GieoData;
        const out = await root.UnitEngine2Export.build({
          storeId: q, from: X.tu, to: X.den,
          coll: k => G.collFor(k + '_gieogieo', q), nameFor: k => G.fsName(k + '_gieogieo', q),
          rtRef: n => root.db.ref(n + '_gieogieo'), rtNameFor: n => G.rtPath(n + '_gieogieo', q),
          serverOffset: async () => (await root.db.ref('.info/serverTimeOffset').once('value')).val(),
          onStatus: t => { X.tin = t; const el = $('exportStatus'); if (el) el.textContent = t; },
          meta: { app: 'quanlygieo2', unitEngine: N.U.VERSION, unitEngine2: null }
        });
        const m = out.manifest, nl = await dongBan('nl', X.tu, X.den), btp = await dongBan('prep', X.tu, X.den);
        out.dong_ban = { ghiChu: 'Bản mới: lượt trừ kho khi bán nằm ở đây, không nằm trong sổ Firestore. Mã kiểm trong manifest không gồm mục này.', nl, btp };
        X.kq = { text: JSON.stringify(out), ten: `gieo-${q}-kiemtoankho-${X.tu}_den_${X.den}.json`,
          tom: `${m.docCount} bản ghi · ${nl.length + btp.length} dòng bán`, thieu: m.errors.map(e => e.section || e.phan || 'một phần') };
      } else {
        ghepDongBan();
        root.exportFrom = X.tu; root.exportTo = X.den;
        const p = await root.buildExportPayload(mode), cong = f => Object.values(p.tomTat.banHangTheoNgay).reduce((s, d) => s + f(d), 0);
        X.kq = { text: JSON.stringify(p, null, 1), ten: root._expFileName(mode),
          tom: `${cong(d => d.soBill)} bill · ${cong(d => d.soLy)} ly`, thieu: p._loiKhiDoc.map(e => e.phan) };
      }
    } catch (e) { loi(e); }
    X.dang = false; ve(true);
  };
  root.caiXuatTai = () => { if (X.kq) { root.downloadJsonFile(X.kq.text, X.kq.ten); toast('Đang tải file'); } };
  root.caiXuatChep = async () => {
    if (!X.kq) return;
    try { await navigator.clipboard.writeText(X.kq.text); toast('Đã chép'); }
    catch (e) { $('xuat-kq').insertAdjacentHTML('beforeend', '<textarea readonly style="width:100%;height:180px;margin-top:8px"></textarea>'); const o = $('xuat-kq').querySelector('textarea'); o.value = X.kq.text; o.select(); }
  };

  let tabTruoc = '';
  root.manCai = function () {
    if (caiTab === 'nk' && tabTruoc !== 'nk') { D.nk = null; D.sq = null; } // vào lại tab thì đọc mới
    tabTruoc = caiTab;
    const dau = tabs([['ch', 'Cửa hàng'], ['ca', 'Quy trình ca'], ['td', 'Tự động'], ['nk', 'Nhật ký & xuất']], caiTab, 'caiTab');
    return dau + ({ ch: manQuan, ca: manCa, td: manTuDong, nk: manNk }[caiTab] || manQuan)();
  };
})(window);
