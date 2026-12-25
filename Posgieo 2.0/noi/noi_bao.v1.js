// Chuông cảnh báo, việc được giao, cần cân lại, trách nhiệm, «dùng bù» của vỏ ↔ dữ liệu thật.
// Phần TÍNH và các câu hỏi dùng bù: pos_ca_goc.v1.js (nguyên văn POS). Nạp SAU noi_ca. Không có ?kho=emu thì không làm gì.
(function () {
  'use strict';
  const q = new URLSearchParams(location.search), N = window.NoiKho;
  if (!N || q.get('kho') !== 'emu') return;
  const sach = s => String(s == null ? '' : s).replace(/[<>"'`&\\]/g, '');
  const so = v => Number(v) || 0;
  let P = null, U = null, F = null;
  let het = [], nau = [], han = [];
  const gioPhut = iso => vnDate(Date.parse(iso) + 7 * 3600000).toISOString().slice(11, 16).replace(':', 'h');
  const ngayGio = iso => { const s = vnDate(Date.parse(iso) + 7 * 3600000).toISOString(); return s.slice(11, 16) + ' ' + s.slice(8, 10) + '/' + s.slice(5, 7); };
  let ban = false;
  const chay = f => async function (...a) {
    if (ban) return toast('Đang xử lý, đợi giây lát');
    ban = true;
    try { return await f(...a); }
    catch (e) { console.error(e); toast('Chưa lưu được: ' + (e.message || e.code || e)); }
    finally { ban = false; }
  };

  // Hộp hỏi lại (cùng khung với hộp «Xoá hết giỏ»).
  const hop = document.createElement('div');
  hop.id = 'o-xn'; hop.className = 'pp thap an';
  hop.innerHTML = '<div class="pp-hop pp-giua"><div class="pp-tieu" id="xn-tieu"></div><div class="pp-phu" id="xn-phu"></div><div class="hai"><button class="nut xam" id="xn-khong">Quay lại</button><button class="nut do" id="xn-co"></button></div></div>';
  document.body.append(hop);
  hop.style.zIndex = 70;
  N.hoiLai = (tieu, phu, nut) => new Promise(xong => {
    $('xn-tieu').textContent = tieu; $('xn-phu').textContent = phu; $('xn-co').textContent = nut;
    const ra = v => { dongLop('o-xn'); xong(v); };
    $('xn-co').onclick = () => ra(true); $('xn-khong').onclick = () => ra(false);
    moLop('o-xn');
  });

  // Ghi xong chi phí / hao hụt: hiện rõ đã ghi gì, đứng yên tới khi bấm «Xong» (thông báo nhanh 1,7 giây dễ lỡ rồi ghi hai lần).
  const hopGhi = document.createElement('div');
  hopGhi.id = 'o-ghi'; hopGhi.className = 'pp thap an'; hopGhi.style.zIndex = 70;
  hopGhi.innerHTML = '<div class="pp-hop pp-giua"><div class="pp-tieu" id="ghi-tieu"></div><div id="ghi-than" style="margin-top:12px;text-align:left"></div><button class="nut" id="ghi-ok" style="margin-top:16px">Xong</button></div>';
  document.body.append(hopGhi);
  $('ghi-ok').onclick = () => dongLop('o-ghi');
  N.daGhi = (tieu, dong) => {
    $('ghi-tieu').textContent = '✓ ' + tieu; $('ghi-than').innerHTML = '';
    dong.filter(d => d[1]).forEach(([ten, gt]) => {
      const d = document.createElement('div'), a = document.createElement('span'), c = document.createElement('b');
      d.className = 'dong-c'; a.className = 'chu'; a.textContent = ten; c.textContent = gt; c.style.textAlign = 'right';
      d.append(a, c); $('ghi-than').append(d);
    });
    moLop('o-ghi');
  };
  // Thiếu gì thì ghi chữ đỏ ngay dưới ô đó, gõ vào mới mất.
  N.loiO = (o, chu) => {
    let l = o.nextElementSibling;
    if (!l || !l.classList.contains('loi-chu')) {
      l = document.createElement('div'); l.className = 'loi-chu'; l.style.textAlign = 'left'; o.after(l);
      o.addEventListener('input', () => { l.textContent = ''; o.classList.remove('loi'); });
    }
    l.textContent = chu; rungO(o);
  };
  N.xoaLoiO = o => { const l = o.nextElementSibling; o.classList.remove('loi'); if (l && l.classList.contains('loi-chu')) l.textContent = ''; };

  // ── Chuông ──────────────────────────────────────────────────────────────
  function veSo() {
    const n = het.length + nau.length + han.length, e = document.querySelector('.bnp .tr em');
    if (e) { e.textContent = n > 9 ? '9+' : n; e.style.display = n ? '' : 'none'; }
  }
  function gomChuong() {
    if (!P) return;
    het = U.units.fifoPendingFromRt(N.du.dangMo, Object.keys(N.du.items));
    nau = (P.goiY().list || []).map(x => ({ x, t: P.prepSugLineText(x) }));
    CB.het.length = 0; het.forEach(c => CB.het.push([sach(c.itemName), sach(c.code)]));
    CB.nau.length = 0; nau.forEach(v => CB.nau.push([sach(v.t.title), sach(v.t.why)]));
    HAN.length = 0;
    han.forEach(x => HAN.push([sach(x.name), sach(x.code) + ' · ' + (x.endOfDay ? 'hết hạn khi đóng ngày' : (x.expired ? 'đã hết hạn lúc ' : 'hết hạn lúc ') + gioPhut(x.expiresAt)), x.extendable]));
    veSo();
    if (!$('o-cb').classList.contains('an')) veCb();
  }
  async function napHan() {
    han = await P.loadExpiryCheckLinesPOS({ untilMs: Date.now() + P.EXP_SOON_MIN * 60000 });
    gomChuong();
  }
  const veCbGoc = window.veCb;
  window.veCb = function () {
    veCbGoc();
    // Bán thành phẩm khó bán kịp hạn (dự báo): chỉ để biết mà ưu tiên bán, không tính vào số trên chuông.
    const du = (P && P.goiY().du) || [], nut = [...$('cb-than').children].pop();
    if (du.length && nut) nut.insertAdjacentHTML('beforebegin', `<div class="nhan-o">Nên bán trước (${du.length})</div>` + du.map(x => { const t = P.duBanText(x); return `<div class="dong-c"><span class="chu"><b>${sach(t.title)}</b><small>${sach(t.why)}</small></span></div>`; }).join(''));
    // Bấm «Nên nấu» mở Chế biến đúng món được gợi ý.
    $('cb-than').querySelectorAll('button.ca-go').forEach((b, i) => {
      b.onclick = () => { const v = nau[i]; dongLop('o-cb'); moKhoMan('openPrepBatchScreen', 'ban', w => v && w.prepBatchSelect && w.prepBatchSelect(v.x.prepId)); };
    });
  };
  const moCbGoc = window.moCb;
  window.moCb = function () { gomChuong(); moCbGoc(); if (P) { napHan().catch(() => {}); P.prepSugRefresh(); } };

  // «Chưa hết — cân lại»: số thật + lý do + PIN người đang trong ca (đúng luật POS).
  let dangCan = null;
  const gc = document.createElement('div');
  gc.innerHTML = '<div class="o-nhap" id="can-gc-o" style="margin-top:10px;text-align:left"><input id="can-gc" maxlength="200" placeholder="Lý do (bắt buộc), VD: rót ít hơn công thức"></div>';
  $('can-o').after(gc.firstChild);
  // Món đã gắn dụng cụ: chỉ có nút cân, ô gõ ẩn đi.
  const oCan = document.createElement('div'); oCan.className = 'oc'; $('can-o').before(oCan);
  let lanLai = [];
  const veCanLai = v => {
    const duoc = N.canDuoc({ itemId: dangCan.itemId });
    $('can-o').style.display = duoc ? 'none' : ''; oCan.style.display = duoc ? '' : 'none';
    if (!duoc) return;
    oCan.innerHTML = N.khungCan({ nut: 'data-lam="can"', v, dv: dangCan.unit, lan: lanLai });
    oCan.querySelector('[data-lam]').onclick = () => N.can({ itemId: dangCan.itemId, ten: sach(dangCan.itemName) + ' · ' + sach(dangCan.code), onXong: (g, lan) => { lanLai = lan; $('can-so').value = g; veCanLai(g); } });
  };
  window.chuaHet = async function (i) {
    dangCan = het[i]; if (!dangCan) return toast('Không tìm thấy mã này');
    try { await N.napCan(); } catch (e) { return toast('Không đọc được danh sách dụng cụ — thử lại khi có mạng'); }
    lanLai = []; veCanLai(null);
    $('can-phu').textContent = sach(dangCan.itemName) + ' · ' + sach(dangCan.code) + ' · còn lại bao nhiêu ' + sach(dangCan.unit) + '?';
    $('can-so').value = ''; $('can-gc').value = ''; N.xoaLoiO($('can-gc-o')); moLop('o-canlai');
  };
  window.luuCanLai = function () {
    const c = dangCan, qty = Number(String($('can-so').value).replace(',', '.')), ghiChu = $('can-gc').value.trim();
    if (!(qty > 0)) { rungO(N.canDuoc({ itemId: c.itemId }) ? oCan : $('can-o')); return toast('Cần số cân thật, lớn hơn 0 — đã hết thì dùng «Quét mã xác nhận»'); }
    if (!ghiChu) return N.loiO($('can-gc-o'), 'Phải ghi lý do');
    const lan = lanLai.map(x => ({ ...x }));
    dongLop('o-canlai');
    N.xinKy('Chưa hết — cân lại', 'Nhập PIN nhân viên đang trong ca.', false, chay(async e => {
      await U.units.fifoNotEmpty(c.id, qty, ghiChu, e, lan, 'fne_' + c.id + '_' + Date.now());
      toast('Đã sửa lại tồn kho — mã vẫn đang mở');
      gomChuong();
    }));
  };

  // «Kiểm tra lúc rảnh»: lô / mã sắp hết hạn.
  let hanDs = [];
  async function hanRanh() {
    hanDs = await P.loadExpiryCheckLinesPOS();
    moMan('m-ca');
    if (!hanDs.length) { toast('Không có lô nào sắp hết hạn'); return veCa(); }
    caTrang('Kiểm hạn dùng', `<div class="ca-phu">Kiểm tra bằng mắt và mũi trước khi chọn.</div>${hanDs.map((x, i) => `<div class="the"><div class="the-t"><b>${esc(x.name)}</b></div>
      <div class="ca-phu">${esc(x.code)} · ${x.expired ? 'đã hết hạn' : 'hết hạn hôm nay'}${N.chuGiaHan(x)}</div>
      <div class="hai" style="margin:0">${x.extendable ? `<button class="nut trang" data-han="${i}" data-giu="1">Còn dùng được</button>` : ''}<button class="nut do-nhat" data-han="${i}" ${x.extendable ? '' : 'style="grid-column:1/-1"'}>Không dùng được</button></div></div>`).join('')}`,
      '<button class="nut trang" onclick="veCa()">Để sau</button>');
    $('ca-cuon').querySelectorAll('[data-han]').forEach(b => { b.onclick = async () => {
      const x = hanDs[+b.dataset.han], giu = !!b.dataset.giu;
      if (!giu && N.motNguoi() && !await N.hoiLai('Bỏ ' + sach(x.name) + '?', sach(N.loiBo(x)), 'Bỏ đi')) return;
      N.xinKy(giu ? 'Gia hạn ' + x.name : 'Huỷ lô ' + x.name, 'Nhập PIN người kiểm (có làm hôm nay).', true, chay(async e => {
        if (giu) return N.giaHan(x, e, 'pos_soon', chay(async () => { await napHan(); await hanRanh(); }));
        await N.boHan(x, e, 'Hết hạn — nhân viên xác nhận không dùng được');
        await napHan(); await hanRanh();
      }));
    }; });
  }
  window.manHan = () => hanRanh().catch(e => toast('Không tải được: ' + esc(e.message || String(e))));

  // ── Công việc được giao (Tự động của Quản lý) ───────────────────────────
  let giaoDs = [], giaoBao = '';
  window.theGiao = () => `<div class="the" id="the-giao"><div class="the-t"><b>Công việc được giao tại điểm bán</b>${giaoXem === 2 && giaoDs.length ? `<span class="tag">${giaoDs.length} việc</span>` : ''}</div>
    <div class="giao-phu">Kiểm tra việc vận hành trong ca. Không ảnh hưởng thao tác bán hàng.</div>
    ${giaoXem === 0 ? '<button class="nut trang" onclick="xemGiao()">Xem công việc</button>' : giaoXem === 1 ? '<div class="giao-phu">Đang tải…</div>'
      : giaoDs.map((g, i) => `<div class="giao"><b>${esc(sach(g.title))}</b><p>${esc(sach(g.reason))}</p><small>${esc(sach(g.assigneeName || g.employeeName ? 'Phụ trách: ' + (g.assigneeName || g.employeeName) : g.assigneeMissing ? 'Chưa có người nhận' : ''))}</small><button class="chip-nut dam" onclick="moViecGiao(${i})">Mở kiểm tra</button></div>`).join('')
        || `<div class="giao-phu">${esc(giaoBao || 'Không có việc nào.')}</div>`}</div>`;
  window.xemGiao = async function () {
    giaoXem = 1; giaoDs = []; giaoBao = ''; veGiao();
    try {
      const root = F.collection('duty_digests_gieogieo').doc('_automation'), tq = await root.get();
      const st = tq.exists ? tq.data() : {}, at = Date.parse(st.heartbeatAt || '');
      if (!st.enabled || !st.ready || st.mode !== 'active') giaoBao = 'Tự động chưa được bật cho điểm bán. Thực hiện checklist hiện có.';
      else if (st.lastError || st.lastSourceError || st.sourceErrorCount || !Number.isFinite(at) || at > Date.now() + 300000 || Date.now() - at > 3600000 || st.countsVerifiedVersion !== 3)
        giaoBao = 'Chưa xác nhận được danh sách tự động mới nhất. Vẫn thực hiện checklist và kiểm tra công việc tại quầy.';
      else {
        const s = await root.collection('cases').where('group', '==', 'working').where('visible', '==', true).orderBy('updatedAt', 'desc').limit(20).get();
        giaoDs = s.docs.map(d => ({ ...d.data(), id: d.id }));
      }
    } catch (e) { giaoBao = 'Chưa đọc được công việc. Bạn vẫn có thể thực hiện checklist và bán hàng.'; console.warn('[giao việc]', e); }
    giaoDs = [...(N.viecNhom ? N.viecNhom() : []), ...giaoDs];   // việc cân nhóm không phụ thuộc công việc tự động
    giaoXem = 2; veGiao();
  };
  window.moViecGiao = function (i) {
    const r = giaoDs[i]; if (!r) return;
    if (r.kind === 'e2_nhom') return caNhom(r.id);
    if (r.kind === 'duty_cases') return r.sourceStatus === 'pending_verify' ? caCanLai() : caTrachNhiem();
    moKhoMan(r.kind === 'stock_containers' ? 'openStockUseScreen' : r.kind === 'prep_batches' ? 'openPrepBatchScreen' : r.kind === 'purchase_orders' ? 'openPoReceiveScreen' : 'openStockUseScreen', viecLoai);
  };

  // ── Cần cân lại (xác minh số nghi lệch) ─────────────────────────────────
  let viec = [];
  async function napViec() {
    try { await U.duty.expireTasks(); viec = await U.duty.listOpenTasks(); } catch (e) { console.warn('[cân lại]', e); viec = []; }
    caCan = viec.length ? null : {};
  }
  window.caCanLai = chay(async () => {
    await napViec();
    moMan('m-ca');
    if (!viec.length) { toast('Không còn việc cần cân lại'); return veCa(); }
    caTrang('Cần cân lại', `<div class="ca-phu">Người khác phải cân lại. Làm khi rảnh — không ảnh hưởng bán hàng.</div>${viec.map((t, i) => `<div class="the"><h2>${esc(sach(t.prepName))}</h2>
      <div class="ca-phu">Cân từ ${ngayGio(t.createdAt)}</div><button class="nut trang" data-cl="${i}">Cân lại</button></div>`).join('')}`);
    $('ca-cuon').querySelectorAll('[data-cl]').forEach(b => { b.onclick = () => moViec(viec[+b.dataset.cl]); });
  });
  const moViec = chay(async t => {
    await N.napCan();
    const l = (await P.computePrepCountLinesPOS()).find(x => x.prepId === t.prepId);
    if (!l || !l.activeBatches.length) return toast('Bán thành phẩm này không còn lô để cân — việc sẽ tự đóng');
    const d = { ...l, perBatch: true, batchQty: {}, batchDone: {}, batchWeighings: {}, weighings: [], snaps: {}, counted: null };
    l.activeBatches.forEach(b => { d.batchQty[b.id] = null; d.batchWeighings[b.id] = []; });
    veViec(t, d);
  });
  // Sổ của lô tại đúng mốc đọc số cân (cân giữa lúc đang bán) — không đọc được thì không nhận số.
  async function chup(d, batchId) {
    const at = U.clock.now();
    try { const k = await U.duty.lotBookAtExact(d.prepId, batchId, at); d.snaps[batchId] = { book: k.book, exact: k.exact === true, at: vnDate(at).toISOString() };
      return true; }
    catch (e) { delete d.snaps[batchId]; toast('Không đọc được sổ của lô — chưa nhận số cân, thử lại khi có mạng'); return false; }
  }
  function veViec(t, d) {
    const du = d.activeBatches.every(b => d.batchQty[b.id] !== null);
    caTrang('Cân lại', `<div class="the"><div class="the-t"><b>${esc(sach(d.prepName))}</b><span class="tag">${d.activeBatches.length} lô</span></div>${d.activeBatches.map(b => {
      const v = d.batchQty[b.id], h = v === 0, c = v !== null && !h;
      return `<div class="dem-l"><div class="ca-row"><span><b>Mã lô ${esc(sach(b.batchCode || b.id))}</b></span>${c ? `<span class="bt-tt can">✓ Đã cân · ${fmtG(v)} ${esc(d.unit || '')}</span>` : h ? '<span class="bt-tt het">✕ Đã báo hết</span>' : '<span class="bt-tt">Chưa làm</span>'}</div>
        ${h ? '' : `<div class="oc">${N.khungCan({ nut: `data-can="${esc(b.id)}"`, v: c ? v : null, dv: d.unit, lan: d.batchWeighings[b.id], duoc: N.canDuoc({ prepId: d.prepId }) })}</div>`}<button class="oc-phu ${h ? 'chon' : ''}" data-het="${esc(b.id)}">${h ? '✓ Đã báo hết' : 'Báo hết / không thấy tem'}</button></div>`;
    }).join('')}</div>`, `<button class="nut" id="cl-ok" ${du ? '' : 'disabled'}>${du ? 'Xác nhận' : 'Cân hoặc báo hết đủ các lô'}</button>`, 'caCanLai()');
    const ve = () => { const y = $('ca-cuon').scrollTop; veViec(t, d); $('ca-cuon').scrollTop = y; };
    $('ca-cuon').querySelectorAll('[data-can]').forEach(n => { n.onclick = () => {
      const id = n.dataset.can, b = d.activeBatches.find(x => x.id === id);
      N.can({ prepId: d.prepId, ten: sach(d.prepName) + ' · lô ' + sach(b.batchCode), onXong: async (g, lan) => { if (await chup(d, id)) { d.batchQty[id] = Math.round(g * 100) / 100; d.batchWeighings[id] = lan; } ve(); } });
    }; });
    $('ca-cuon').querySelectorAll('[data-het]').forEach(n => { n.onclick = async () => {
      const id = n.dataset.het;
      if (d.batchQty[id] === 0) d.batchQty[id] = null;
      else if (await chup(d, id)) { d.batchQty[id] = 0; d.batchWeighings[id] = []; }
      ve();
    }; });
    $('cl-ok').onclick = () => hoiPin('Cân lại · ' + sach(d.prepName), 'PIN người đang trong ca, khác người cân lần trước.', p => !!NV[p], chay(async p => {
      const e = await N.kyNhanVien(p); if (!e) return;
      if (e.id === t.firstById) return toast('Cần người khác với người cân lần trước');
      d.counted = Math.round(d.activeBatches.reduce((s, b) => s + so(d.batchQty[b.id]), 0) * 100) / 100;
      await U.duty.verifyCommit(d, t, { now: window.PosGoc.vnDate(U.clock.now()).toISOString(), staff: e, businessDate: P.posDateKey() });
      toast('Đã ghi nhận số cân lại');
      await napViec(); veCa();
    }));
  }

  // ── Trách nhiệm của tôi ─────────────────────────────────────────────────
  const CO_SO = { nhap_sai_da_xac_minh: 'nhập sai số (đã xác minh)', chia_theo_so_ban: 'có mặt lúc bán', nguoi_nau_me: 'nấu mẻ', chu_quyet_dinh: 'quản lý quyết định' };
  const TT = { auto: 'Đã chốt tự động', manual: 'Quản lý đã quyết', contested: 'Đang chờ quản lý xem phản đối', dispute: 'Chờ quản lý quyết', pending_verify: 'Chờ cân lại', closed_pool: 'Đã đóng' };
  const ngayGon = s => /^\d{4}-\d\d-\d\d$/.test(s || '') ? s.slice(8) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : sach(s);
  let toi = null;
  window.caTrachNhiem = () => hoiPin('Trách nhiệm của tôi', 'Nhập PIN nhân viên để xem.', p => !!NV[p], chay(async p => {
    const s = await F.collection('employees_gieogieo').where('pin', '==', p).get();
    if (s.empty) return toast('Sai mã PIN nhân viên');
    toi = { id: s.docs[0].id, ...s.docs[0].data() };
    await veToi();
  }));
  async function veToi() {
    moMan('m-ca');
    caTrang('Trách nhiệm của tôi', '<div class="ca-phu">Đang tải…</div>');
    const den = P.posDateKey(), tu = vnDate(Date.now() - 30 * 86400000 + 7 * 3600000).toISOString().slice(0, 10);
    const ds = (await U.duty.listCases(tu, den)).filter(c => (c.allocations || []).some(a => a.employeeId === toi.id) || (c.countedBy && c.countedBy.id === toi.id && c.status === 'dispute'));
    caTrang('Trách nhiệm của tôi', `<div class="ca-phu">${esc(sach(toi.fullName))} · 30 ngày gần nhất</div>` + (ds.map((c, i) => {
      const a = (c.allocations || []).find(x => x.employeeId === toi.id);
      return `<div class="the"><div class="the-t"><b>${esc(sach(c.prepName))}</b><small>${esc(ngayGon(c.businessDate))}</small></div>
        <div class="ca-phu">${a ? 'Phần của bạn: ' + (Number.isFinite(Number(a.qty)) && a.qty != null ? fmtG(Math.abs(a.qty)) + ' ' + esc(sach(c.unit)) + ' (' + fmt(Math.round(Math.abs(so(a.value)))) + ')' : fmt(Math.round(Math.abs(so(a.value))))) : 'Đang chờ quản lý quyết'}<br>Cơ sở: ${esc(a ? (a.basis || []).map(b => CO_SO[b] || sach(b)).join(', ') || 'chưa ghi' : 'chờ quyết')} · ${esc(TT[c.status] || sach(c.status))}</div>
        ${a && c.status !== 'contested' ? `<div class="o-nhap"><input data-ly="${i}" maxlength="200" placeholder="Lý do đề nghị xem lại"></div><button class="nut trang" style="margin-top:10px" data-gui="${i}">Đề nghị xem lại</button>` : ''}</div>`;
    }).join('') || '<div class="the"><div class="ca-phu" style="margin:0">Không có khoản nào.</div></div>'));
    $('ca-cuon').querySelectorAll('[data-gui]').forEach(b => { b.onclick = chay(async () => {
      const i = +b.dataset.gui, ly = $('ca-cuon').querySelector(`[data-ly="${i}"]`).value.trim();
      if (!ly) return N.loiO($('ca-cuon').querySelector(`[data-ly="${i}"]`).parentElement, 'Ghi lý do đề nghị xem lại');
      await U.duty.contest(ds[i].id, { byId: toi.id, byName: toi.fullName, reason: ly });
      toast('Đã gửi đề nghị cho Quản lý');
      await veToi();
    }); });
  }

  // ── Bán lúc hết lô → hỏi «dùng bù» (lúc check-out và lúc kết ca) ─────────
  let nvKy = null, raAi = null;
  const chonBu = {};
  function veBuRa() {
    const st = P.hoiRa(); if (!st) return;
    const hop = $('o-bu').querySelector('.pp-hop');
    hop.innerHTML = `<div class="pp-tieu">Trả lời trước khi check-out</div><div class="pp-phu">Trong ca của ${esc(sach(st.emp.fullName))} có bán món cần bán thành phẩm lúc <b>không còn lô nào</b>. Lúc đó đã làm thế nào?</div>
      <div style="max-height:52vh;overflow:auto">${st.rows.map((r, i) => `<div class="ca-row" style="margin-top:14px"><b>${esc(sach(r.p.name))} · ${fmtG(r.qty)} ${esc(sach(r.p.unit))}</b><small style="color:var(--mo)">Lúc ${r.events.slice(0, 6).map(e => gioPhut(e.at)).join(', ')}</small></div>
      ${[...r.subs.map(s => ['sub:' + s.kind + ':' + s.id, 'Dùng ' + sach(s.name) + ' thay']), ['new_batch', 'Nấu mẻ mới kịp — lấy từ nồi đang nấu'], ['none', 'Không dùng gì / không rõ']]
        .map(([v, t]) => `<label class="tich"><input type="radio" name="bu${i}" data-i="${i}" value="${esc(v)}" ${st.answers[i] === v ? 'checked' : ''}>${esc(t)}</label>`).join('')}`).join('')}</div>
      <div class="hai"><button class="nut xam" id="bu-sau">Để sau</button><button class="nut" id="bu-ok" ${st.rows.every((r, i) => st.answers[i]) ? '' : 'disabled'}>Lưu &amp; check-out</button></div>`;
    hop.querySelectorAll('input[type=radio]').forEach(n => { n.onchange = () => { st.answers[n.dataset.i] = n.value; $('bu-ok').disabled = !st.rows.every((r, i) => st.answers[i]); }; });
    $('bu-sau').onclick = () => { P.boHoiRa(); dongLop('o-bu'); };
    $('bu-ok').onclick = chay(async () => { await P.prepUntrackedSubmit(); if (!P.hoiRa()) dongLop('o-bu'); });
    moLop('o-bu');
  }
  function veBuKet() {
    const st = P.hoiKet(); if (!st) return;
    const ask = st.rows.map((r, i) => ({ r, i })).filter(x => x.r.status === 'ask');
    const dang = (i, k) => { const a = st.answers[i]; return k === 'none' ? a === 'none' : a instanceof Set && a.has(k); };
    moMan('m-ca');
    const y = $('ca-cuon').scrollTop;
    caTrang('Đối chiếu dùng bù', `<div class="ca-phu">Có món bán ra nhiều hơn lượng đã nấu / đã mở tem, và loại được phép dùng thay lại hụt. Lúc đó đã dùng gì?</div>${ask.map(({ r, i }) => `<div class="the"><div class="the-t"><b>${esc(sach(r.prepName))}</b></div>
      <div class="ca-phu">${r.sourceKind === 'item' ? 'Bán ' + fmtG(r.remainder) + ' ' + esc(sach(r.unit)) + ' lúc không còn tem nào đang mở' : 'Bán vượt ' + fmtG(r.remainder) + ' ' + esc(sach(r.unit)) + ' so với lượng đã nấu'}</div>
      ${[...r.candidates.map(c => [c.kind + ':' + c.id, 'Đã dùng ' + sach(c.name) + ' để bù · cuối ca hụt ' + fmtG(c.short) + ' ' + sach(c.unit)]), ['none', 'Không dùng loại nào']]
        .map(([k, t]) => `<label class="tich"><input type="checkbox" data-i="${i}" value="${esc(k)}" ${dang(i, k) ? 'checked' : ''}>${esc(t)}</label>`).join('')}</div>`).join('')}`,
      '<button class="nut" id="bu-ket">Xác nhận</button>', 'veCa()');
    $('ca-cuon').scrollTop = y;
    $('ca-cuon').querySelectorAll('input[type=checkbox]').forEach(n => { n.onchange = () => {
      const i = +n.dataset.i, k = n.value;
      if (k === 'none') st.answers[i] = n.checked ? 'none' : undefined;
      else { const c = st.answers[i] instanceof Set ? st.answers[i] : new Set(); n.checked ? c.add(k) : c.delete(k); st.answers[i] = c.size ? c : undefined; }
      veBuKet();
    }; });
    $('bu-ket').onclick = () => {
      if (ask.some(({ i }) => !st.answers[i])) return toast('Trả lời hết các món trước khi xác nhận');
      N.xinKy('Đối chiếu dùng bù', 'Nhập PIN người trả lời (có làm hôm nay).', true, chay(async e => {
        nvKy = e;
        await P.prepShortageSubmitAnswers();
      }));
    };
  }
  // noi_ca gọi trước khi check-out / trước bước bàn giao. true = đang hỏi, dừng lại.
  N.hoiBuRa = async (emp, shift) => {
    raAi = emp.id; P.shiftState.businessDate = P.posDateKey();
    return !!(await P.prepUntrackedAskOnCheckOut(emp, shift));
  };
  N.hoiBuKet = async () => { P.shiftState.businessDate = P.posDateKey(); return !!(await P.prepShortageAskIfNeeded()); };

  // ── Khởi động ───────────────────────────────────────────────────────────
  async function donHomNay() {
    const k = P.posDateKey().replace(/-/g, '/');
    const v = (await N.db.ref('orders_gieogieo/' + k).once('value')).val() || {};
    P.datDon(Object.values(v).filter(o => o && o.trangThai !== 'huy' && !o.boSungCua));
  }
  const cho = () => new Promise(ok => { const t = setInterval(() => { if (N.caSanSang && window.PosCa) { clearInterval(t); ok(); } }, 150); });
  N.sanSang.then(async () => {
    await cho();
    U = window.UnitEngine; F = N.st;
    P = window.PosCa({ fstore: N.st, db: N.db, UnitEngine: U, vnDate: window.PosGoc.vnDate, toast: m => toast(esc(String(m))), firebase: window.firebase,
      getItems: () => Object.values(N.du.items), veChuong: () => gomChuong(), veBuRa: () => veBuRa(), veBuKet: () => veBuKet(),
      nguoiKy: async () => nvKy, checkOut: () => N.checkOutNv(raAi), tiepKetCa: async () => { window.kc(7); } });
    await donHomNay();
    await napViec();
    N.khiDoi(() => gomChuong());
    await napHan();
    P.prepSugRefresh();
    const veCaGoc = window.veCa;
    let lanNap = 0;
    window.veCa = function () {
      veCaGoc();
      // Việc cân lại phát sinh sau lúc mở app: đọc lại khi mở màn Ca, có việc mới thì vẽ lại (chỉ khi còn đang ở màn chính).
      if (Date.now() - lanNap > 15000) {
        lanNap = Date.now();
        const truoc = viec.length;
        napViec().then(() => { if (viec.length !== truoc && document.querySelector('#ca-cuon button.ca-go')) window.veCa(); });
      }
      const d = [...$('ca-cuon').querySelectorAll('button.ca-go')].find(b => b.textContent.startsWith('Cần cân lại'));
      if (d && viec.length) d.querySelector('small').textContent = viec.length + ' bán thành phẩm · ' + sach(viec[0].prepName);
    };
    const taoDonGoc = window.taoDon;
    window.taoDon = function (...a) {
      let prep = null; try { prep = N.tinhTru(gio).needPrep; } catch (e) {}
      const d = taoDonGoc.apply(this, a);
      if (prep) P.prepSugOnUsage(prep);
      return d;
    };
    setInterval(() => { napHan().catch(() => {}); if (Date.now() - P.goiY().lastAt > 10 * 60000) { donHomNay().catch(() => {}); P.prepSugRefresh(); } }, 10 * 60000);
    N.goiY = () => P.goiY();
    N.duBao = () => P.duBaoNap();
    N.baoSanSang = true;
    gomChuong();
  }).catch(e => console.warn('[chuông]', e));
})();
