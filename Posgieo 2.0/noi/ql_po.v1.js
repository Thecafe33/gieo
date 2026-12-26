// Quản lý Gieo mới ▸ Đặt hàng: đơn đặt, phiếu nhận, sửa phiếu, gợi ý đặt.
// Mọi lượt ghi gọi đúng hàm của quanlygieo đang chạy (ql_goc.v1.js) → engine3; ở đây chỉ là màn.
(function (root) {
  'use strict';
  const N = root.NoiQL;
  if (!N) return;
  Object.assign(N.du, { don: [], phieu: [], tra: [], temPhieu: {} });
  const so = n => Number(n || 0).toLocaleString('vi-VN', { maximumFractionDigits: 2 });
  const it = id => root.INVENTORY_ITEMS.find(x => x.id === id);
  const ngay = iso => { if (!iso) return ''; const d = vnDate(iso); return isNaN(d) ? '' : `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`; };
  const gio = iso => { const d = vnDate(iso || 0); return iso && !isNaN(d) ? `${ngay(iso)} ${pad(d.getHours())}:${pad(d.getMinutes())}` : ''; };
  const heSo = l => Number(l.orderUnitFactor) || 1;
  const dvDat = l => l.orderUnitName || l.unit || '';
  const soDat = (l, base) => `${so((Number(base) || 0) / heSo(l))} ${esc(dvDat(l))}` + (heSo(l) > 1 ? ` (${so(base)} ${esc(l.unit || '')})` : '');
  const giaGoc = (m, f) => (Number(m && m.costPerUnit) || 0) * (Number(f) || 1);
  const tenTheoQuan = d => root.QL_ALL ? ' · ' + d.diem.toUpperCase() : '';
  const loi = e => root.showError((e && (e.code || e.message)) || String(e));
  let locPo = null;                                  // đang xem phiếu của một đơn
  const MAU = { amber: 'vang', red: 'do-n', nf: 'vang' };

  // ── Nghe dữ liệu ────────────────────────────────────────────────────────
  N.batPhan.push(async () => {
    const moiNhat = ds => ds.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    await N.ngheDiem('purchase_orders_gieogieo', c => c.orderBy('createdAt', 'desc').limit(50), ds => { N.du.don = moiNhat(ds); cuGoiY(); });
    await N.ngheDiem('receiving_records_gieogieo', c => c.orderBy('createdAt', 'desc').limit(20), ds => { phieuMoi = moiNhat(ds); gopPhieu(); });
    await N.ngheDiem('expenses_gieogieo', c => c.where('source', '==', 'po_payment'), ds => { N.du.tra = ds.filter(e => e.status !== 'rejected'); });
  });
  // Danh sách chỉ nghe 20 phiếu mới nhất; mở một đơn thì nghe thêm mọi phiếu của đơn đó, kể cả phiếu cũ.
  let phieuMoi = [], phieuDon = null, thoiNghe = null;
  function gopPhieu() {
    const theo = new Map([...((phieuDon && phieuDon.ds) || []), ...phieuMoi].map(p => [p.diem + '/' + p.id, p]));
    N.du.phieu = [...theo.values()].sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    lamNotSua(); docTem();
  }
  function ngheDon(id) {
    if (thoiNghe) thoiNghe();
    thoiNghe = null; phieuDon = null;
    const po = id && N.du.don.find(x => x.id === id);
    if (!po) return;
    const cua = phieuDon = { id, ds: null, loi: '' };
    thoiNghe = root.GieoData.collFor('receiving_records_gieogieo', po.diem).where('poId', '==', id).onSnapshot(s => {
      if (phieuDon !== cua) return;
      cua.ds = s.docs.map(d => ({ id: d.id, diem: po.diem, ...d.data() })); gopPhieu(); N.veLai();
    }, e => { if (phieuDon !== cua) return; cua.ds = []; cua.loi = (e && (e.message || e.code)) || String(e); N.veLai(); });
  }
  // Số tem của từng phiếu (đọc lại khi danh sách phiếu đổi).
  async function docTem() {
    const theo = {};
    try {
      for (const d of N.cacDiem()) {
        const ids = N.du.phieu.filter(p => p.diem === d).map(p => p.id);
        for (let i = 0; i < ids.length; i += 10) {
          const s = await root.GieoData.collFor('stock_containers_gieogieo', d).where('receiveRefId', 'in', ids.slice(i, i + 10)).get();
          s.docs.forEach(x => { const c = x.data(); if (c.status !== 'voided') (theo[c.receiveRefId] = theo[c.receiveRefId] || []).push(c); });
        }
      }
      N.du.temPhieu = theo; N.veLai();
    } catch (e) { N.nhatKy.push('tem phiếu: ' + e.message); }
  }

  // ── Gợi ý đặt ───────────────────────────────────────────────────────────
  let goiY = null, dangTinh = false, luot = 0;
  function cuGoiY() { goiY = null; luot++; }
  async function tinhGoiY() {
    if (dangTinh) return;
    dangTinh = true;
    const lan = luot;
    try {
      // Bill không ghi Firestore lúc bán — chốt tồn theo số đã bán trước khi tính.
      await N.U.sale.syncStock().catch(e => N.nhatKy.push('chốt tồn: ' + e.message));
      const snap = await fstore.collection('inventory_items_gieogieo').get();
      root.INVENTORY_ITEMS = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'vi'));
      const inp = await gydNap(N.du.don);
      // gydNap đọc sổ kho; hàng bán của engine3 nằm ở bill → cộng thêm (bill huỷ có dòng đảo, trừ lại).
      const rows = await N.U.sale.rows({ days: inp.days.map(d => d.key) });
      const theo = new Map(inp.days.map(d => [d.key, d]));
      rows.forEach(r => {
        const d = theo.get(r.businessDate);
        if (!d || !r.itemId) return;
        const v = Math.abs(Number(r.qty) || 0);
        d.q[r.itemId] = (d.q[r.itemId] || 0) + (r.reversal ? -v : v);
      });
      if (lan === luot) goiY = { kq: gydTinh(inp), inp, luc: Date.now() };
    } catch (e) {
      N.nhatKy.push('gợi ý: ' + e.message);
      if (lan === luot) goiY = { loi: true, luc: Date.now() };
    } finally { dangTinh = false; N.veLai(); }
  }
  root.tinhLaiGoiY = () => { cuGoiY(); ve(true); };
  const khungGoiY = (phu, than) => `<div class="the" id="gy-the">${dauThe('po', 'Gợi ý đặt hàng', phu)}${than}</div>`;
  root.theGoiY = function () {
    if (!goiY || Date.now() - goiY.luc > GYD.songMs) { setTimeout(tinhGoiY); if (!goiY) return khungGoiY('Đang tính…', ''); }
    if (goiY.loi) return khungGoiY('Chưa tính được', '<button class="nut trang rong" onclick="tinhLaiGoiY()">Thử lại</button>');
    const { kq, inp } = goiY, g = gy === 'tuan' ? kq.week : kq.day;
    const cong = n => { const d = vnDate(inp.todayKey + 'T00:00:00'); d.setDate(d.getDate() + n); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`; };
    const dongGy = (x, can) => {
      const m = it(x.id) || {}, f = x.factor || 1;
      const phu = `Còn ${so((Number(m.currentStock) || 0) / f)} ${esc(x.packName)} · đang về ${so((inp.incoming[x.id] || 0) / f)}` + (can ? ` · ${tien(giaGoc(m, f))}/${esc(x.packName)}` : '');
      return `<div class="hang"><span class="mk">${esc(chuDau(x.name))}</span><span class="chu">${esc(x.name)}<small>${phu}</small></span>${can ? `<span class="sl">${so(x.packs)} ${esc(x.packName)}</span>` : nho('Đủ')}</div>`;
    };
    const ten = gy === 'tuan' ? (kq.toiThu2 === 0 ? 'Đơn hôm nay (thứ Hai)' : 'Đơn thứ Hai ' + cong(kq.toiThu2)) : 'Đặt lẻ hôm nay';
    const phu = gy === 'tuan' ? 'Đủ dùng tới hết Chủ nhật ' + cong(kq.toiThu2 + 6) : (kq.toiThu2 === 0 ? 'Thứ Hai dùng đơn tuần' : 'Đủ tới khi đơn thứ Hai về');
    const trong = !g.can.length && !g.du.length
      ? `<div class="trong">${gy === 'ngay' && kq.toiThu2 === 0 ? 'Hôm nay đặt đơn thứ Hai, không cần đặt lẻ.' : 'Chưa đủ dữ liệu bán hoặc chưa khai tồn tối thiểu để gợi ý.'}</div>` : '';
    return `<div class="the" id="gy-the">${dauThe('po', ten, phu)}
      <div class="seg"><button class="${gy === 'tuan' ? 'on' : ''}" onclick="gy='tuan';ve(true)">Đơn thứ Hai</button><button class="${gy === 'ngay' ? 'on' : ''}" onclick="gy='ngay';ve(true)">Đặt lẻ hôm nay</button></div>
      ${g.can.length ? `<div class="nhom-gy">Cần mua · ${g.can.length}</div>${g.can.map(x => dongGy(x, true)).join('')}` : ''}
      ${g.du.length ? `<div class="nhom-gy ok">Đủ, không cần mua · ${g.du.length}</div>${g.du.map(x => dongGy(x, false)).join('')}` : ''}${trong}
      ${g.can.length ? `<div class="nutr"><button class="nut trang" onclick="chepZalo()">${ico('clip')}Chép gửi Zalo</button><button class="nut" onclick="ghi(taoTuGoiY)">Tạo đơn</button></div>` : ''}</div>`;
  };
  const canMua = () => goiY && goiY.kq ? (gy === 'tuan' ? goiY.kq.week : goiY.kq.day).can : [];
  root.chepZalo = function () {
    const t = canMua().map(x => `- ${x.name}: ${so(x.packs)} ${x.packName}`).join('\n');
    navigator.clipboard?.writeText(t).then(() => toast('Đã chép, dán vào Zalo được rồi'), () => toast('Không chép được')) ?? toast('Không chép được');
  };
  root.taoTuGoiY = () => moDon(canMua().map(x => ({ itemId: x.id, qty: x.packs, unitFactor: x.factor })));

  // ── Danh sách ───────────────────────────────────────────────────────────
  const dangCho = d => d.status === 'pending' || d.status === 'partial';
  root.theDon = function (po) {
    const st = PO_STATUS_LABEL[po.status] || { label: po.status, color: '' };
    const lines = po.lines || [];
    const tong = lines.reduce((s, l) => s + (Number(l.receivedGoodBase) || 0) * (l.unitPriceBase != null ? Number(l.unitPriceBase) : Number(it(l.itemId)?.costPerUnit) || 0), 0);
    const daTra = N.du.tra.filter(e => e.purchaseOrderId === po.id && e.diem === po.diem).reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const nhanRoi = po.status === 'partial' || po.status === 'received';
    const coSo = `data-don="${esc(po.id)}"`;
    const nut = [
      nhanRoi ? `<button class="nut nho trang" onclick="ghi(()=>xemPhieu('${esc(po.id)}'))">${ico('but')}Sửa số đã nhận</button>` : '',
      po.status === 'partial' ? `<button class="nut nho trang" onclick="ghi(()=>dongDon('${esc(po.id)}'))">${ico('check')}Đóng đơn</button>` : '',
      dangCho(po) ? `<button class="nut nho x-do" aria-label="Huỷ đơn" onclick="ghi(()=>huyDon('${esc(po.id)}'))">✕</button>` : ''
    ].join('');
    return `<div class="the" ${coSo}><div class="nl-dau"><span><b>${esc(po.supplier || 'Không ghi nhà cung cấp')}</b><small>${ngay(po.createdAt)}${tenTheoQuan(po)}</small></span>${nho(st.label, MAU[st.color] || '')}</div>
      ${lines.map(l => {
        const hut = (Number(l.qtyExpectedBase) || 0) - (Number(l.receivedGoodBase) || 0);
        const co = [l.priceChanged ? nho('Đổi giá', 'vang') : '', l.wrongProduct ? nho('Sai sản phẩm', 'do-n') : '',
          hut > 0 && ['partial', 'received', 'closed'].includes(po.status) ? nho('Thiếu ' + so(hut / heSo(l)) + ' ' + esc(dvDat(l)), 'do-n') : '',
          hut < 0 ? nho('Thừa ' + so(-hut / heSo(l)) + ' ' + esc(dvDat(l))) : '',
          Number(l.receivedDamagedBase) > 0 ? nho('Hư ' + so(l.receivedDamagedBase / heSo(l)) + ' ' + esc(dvDat(l)), 'vang') : ''].join(' ');
        const gia = l.unitPriceOrder != null ? ` · ${tien(l.unitPriceOrder)}/${esc(dvDat(l))}` : '';
        return `<div class="dong">${esc(l.name || '')} ${co}<small>Đặt ${soDat(l, l.qtyExpectedBase)} · nhận ${soDat(l, l.receivedGoodBase)}${gia}</small></div>`;
      }).join('')}
      ${po.note ? `<div class="goi">${esc(po.note)}</div>` : ''}
      ${(po.corrections || []).map(x => `<div class="goi">Đã sửa ${esc(x.name || '')}: ${so(x.fromBase)} → ${so(x.toBase)} · ${esc(x.reason || '')}</div>`).join('')}
      ${po.status === 'pending' ? '<div class="goi">Nhận hàng làm bên POS → Kho → Nhận hàng.</div>' : ''}
      ${tong || daTra ? `<div class="tra"><span>${daTra ? 'Đã trả ' + tien(daTra) + (tong ? ' / ' + tien(tong) : '') : 'Chưa ghi trả tiền · ' + tien(tong)}</span><button class="nut nho trang" onclick="moManage('${esc(po.id)}')">Mở ở manage</button></div>` : ''}
      ${nut ? `<div class="nutr">${nut}</div>` : ''}</div>`;
  };
  root.xemPhieu = id => { locPo = id; poTab = 'phieu'; ngheDon(id); ve(); };
  root.moManage = function (id) {
    const d = N.du.don.find(x => x.id === id);
    mo('Ghi tiền trả NCC', `<p class="goi" style="font-size:15px">Tiền trả ghi ở <b>manage → Chi phí → Mua hàng</b>, mở đúng phiếu này để không ghi chi hai lần.</p><div class="dong" style="margin-top:12px">${esc(d.supplier || 'Không ghi nhà cung cấp')}<small>Đơn ngày ${ngay(d.createdAt)}</small></div><div class="nutr"><button class="nut" onclick="dong()">Đã hiểu</button></div>`);
  };
  root.dongDon = id => hoi('Đóng đơn còn thiếu?', 'Dùng khi phần thiếu sẽ không về nữa từ nhà cung cấp này. Đóng xong POS mới mở lại «Nhận hàng tự do» để nhập hàng bù.', 'Đóng đơn', async () => {
    try {
      await fstore.collection('purchase_orders_gieogieo').doc(id).update({ status: 'closed', closedAt: vnDate().toISOString() });
      logAudit('close_no_more', 'purchase_order', id, {}); toast('Đã đóng đơn');
    } catch (e) { loi(e); }
  });
  root.huyDon = id => hoi('Huỷ đơn đặt hàng?', 'POS sẽ không còn thấy đơn này để nhận hàng.', 'Huỷ đơn', async () => {
    try { await cancelPurchaseOrder(id); logAudit('cancel', 'purchase_order', id, {}); toast('Đã huỷ đơn đặt hàng'); }
    catch (e) { loi(e); }
  }, true);

  function thePhieu(p) {
    const tem = N.du.temPhieu[p.id] || [], sua = (p.corrections || []).length;
    const dongs = (p.lines || []).filter(l => Number(l.qtyGoodBase) > 0);
    return `<div class="the" data-phieu="${esc(p.id)}"><div class="nl-dau"><span><b>${esc(p.supplier || 'Không ghi nhà cung cấp')}</b><small>${gio(p.createdAt)} · ${esc(p.staff || '—')}${tenTheoQuan(p)}</small></span>${sua ? nho('Đã sửa ' + sua + ' lần', 'vang') : ''}</div>
      ${dongs.map(l => {
        const t = tem.filter(c => c.itemId === l.itemId), dv = fixRecDonViNhan(l, it(l.itemId), t);
        const so_ = dv.factor > 0 ? `${so(l.qtyGoodBase / dv.factor)} ${esc(dv.name)}` : `${so(l.qtyGoodBase)} ${esc(l.unit || '')}`;
        return `<div class="dong">${esc(l.name || '')}<small>Nhận ${so_}${t.length ? ` · ${t.length} tem` : ' · không dán tem'}</small></div>`;
      }).join('') || '<div class="dong"><small>Không có dòng nhận hàng lành.</small></div>'}
      ${root.QL_ALL ? '' : `<div class="nutr"><button class="nut nho trang" onclick="ghi(()=>suaPhieu('${esc(p.id)}'))">${ico('but')}Sửa phiếu</button></div>`}</div>`;
  }

  root.manPo = function () {
    const n = N.du.don.filter(dangCho).length;
    const dau = tabs([['don', 'Đơn đặt hàng', n], ['phieu', 'Phiếu nhận']], poTab, 'poTab');
    if (poTab !== 'phieu' && locPo) { locPo = null; ngheDon(null); }
    if (poTab === 'phieu') {
      const ds = locPo ? N.du.phieu.filter(p => p.poId === locPo) : N.du.phieu;
      return dau + `<div class="goi" style="padding:0 4px 12px">Gõ nhầm số lúc nhận hàng? Mở phiếu để sửa tồn, sổ, tem và đơn trong một lần.${locPo ? ' Đang lọc theo một đơn. <button class="nut nho trang" onclick="boLocPhieu()">Xem tất cả</button>' : ''}</div>
        <div class="luoi2">${ds.map(thePhieu).join('') || `<div class="the"><div class="trong">${locPo && phieuDon && !phieuDon.ds ? 'Đang đọc phiếu của đơn này…' : locPo && phieuDon && phieuDon.loi ? 'Không đọc được phiếu của đơn này: ' + esc(phieuDon.loi) : 'Chưa có phiếu nhận hàng nào.'}</div></div>`}</div>`;
    }
    const ds = N.du.don.filter(dangCho).concat(N.du.don.filter(d => !dangCho(d)));
    return dau + `<div class="dau-muc"><h2>Đơn đặt hàng</h2><div class="noi-them"><button class="nut" onclick="ghi(()=>moDon())">+ Đơn đặt hàng mới</button></div></div>
      <div class="luoi">${root.QL_ALL ? '' : theGoiY()}${ds.map(theDon).join('') || '<div class="the"><div class="trong">Chưa có đơn đặt hàng nào.</div></div>'}</div>`;
  };
  root.boLocPhieu = () => { locPo = null; ngheDon(null); gopPhieu(); ve(true); };

  // ── Tạo đơn ─────────────────────────────────────────────────────────────
  let nhapDon = null, dangGui = false;
  const conDung = dang => root.INVENTORY_ITEMS.filter(x => x.active !== false || x.id === dang);
  const donViCua = m => [{ label: m.unit, baseQty: 1 }, ...((m.packagingUnits || []).map(p => ({ label: p.name, baseQty: Number(p.baseQty) || 0 })))].filter(o => o.baseQty > 0);
  // Quy cách mặc định: đơn vị đếm của món nếu đã khai, không thì đơn vị pha chế.
  const dvMacDinh = m => { const p = (m.packagingUnits || []).find(x => x.name === m.countUnitName && Number(x.baseQty) > 1); return p ? Number(p.baseQty) : 1; };
  const dongMoi = () => { const m = conDung()[0]; return { itemId: m.id, qty: '', unitFactor: dvMacDinh(m), priceOrder: null }; };
  root.moDon = function (san) {
    if (!conDung().length) return root.showError('Chưa có nguyên liệu nào — thêm ở Kho → Danh mục trước.');
    nhapDon = { storeId: N.view, supplier: '', note: '', priceFrom: dkey(vnDate()), dong: san && san.length ? san.map(x => ({ ...x, priceOrder: null })) : [dongMoi()] };
    veDon();
  };
  function baoGia(l) {
    const m = it(l.itemId), cu = giaGoc(m, l.unitFactor), dv = esc(poUnitLabelFor(m, l.unitFactor));
    if (l.priceOrder == null || !(l.priceOrder > 0)) return `Giá hiện tại ${tien(cu)}/${dv} — để trống nếu giá không đổi.`;
    const c = l.priceOrder - cu;
    return Math.abs(c) < 1e-9 ? 'Bằng đúng giá hiện tại.' : `${c > 0 ? '▲ Tăng' : '▼ Giảm'} ${tien(Math.abs(c))}/${dv} so với giá hiện tại.`;
  }
  root.suaDong = function (i, truong_, v) {
    const l = nhapDon.dong[i];
    if (truong_ === 'itemId') { l.itemId = v; l.unitFactor = dvMacDinh(it(v)); l.priceOrder = null; return veDon(); }
    if (truong_ === 'unitFactor') { l.unitFactor = Number(v) || 1; return veDon(); }
    if (truong_ === 'qty') { l.qty = v; return; }
    l.priceOrder = String(v).trim() === '' ? null : Number(v) || 0;
    $('bg' + i).textContent = baoGia(l);
  };
  root.suaDon = (k, v) => { nhapDon[k] = v; };
  root.themDong = () => { nhapDon.dong.push(dongMoi()); veDon(); };
  root.boDong = i => { nhapDon.dong.splice(i, 1); veDon(); };
  root.veDon = function () {
    const nhieu = N.quanDs.length > 1;
    mo('Đơn đặt hàng mới', `${nhieu ? truong('Cửa hàng nhận hàng', `<select onchange="suaDon('storeId',this.value)">${N.quanDs.map(s => `<option value="${s.id}" ${s.id === nhapDon.storeId ? 'selected' : ''}>${esc(s.name || s.id)} · ${s.id.toUpperCase()}</option>`).join('')}</select>`) : ''}
      ${truong('Nhà cung cấp (tuỳ chọn)', `<input id="d-ncc" placeholder="VD: Đại lý sữa ABC" value="${esc(nhapDon.supplier)}" oninput="suaDon('supplier',this.value)">`)}
      ${nhapDon.dong.map((l, i) => {
        const m = it(l.itemId) || {}, dv = donViCua(m), ten = esc(poUnitLabelFor(m, l.unitFactor));
        return `<div class="khoi">${nhapDon.dong.length > 1 ? `<button class="go" aria-label="Xoá dòng ${i + 1}" onclick="boDong(${i})">✕</button>` : ''}
          ${truong('Nguyên liệu', `<select onchange="suaDong(${i},'itemId',this.value)">${conDung(l.itemId).map(x => `<option value="${esc(x.id)}" ${x.id === l.itemId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>`)}
          <div class="hai-o">${truong('Số lượng đặt', `<input id="d-sl${i}" type="number" inputmode="decimal" value="${l.qty}" oninput="suaDong(${i},'qty',this.value)">`)}
          ${truong('Đơn vị đặt', `<select onchange="suaDong(${i},'unitFactor',this.value)">${dv.map(o => `<option value="${o.baseQty}" ${o.baseQty === Number(l.unitFactor) ? 'selected' : ''}>${esc(o.label)}${o.baseQty > 1 ? ` (=${so(o.baseQty)} ${esc(m.unit)})` : ''}</option>`).join('')}</select>`)}</div>
          ${truong(`Giá lần này /${ten}`, `<input id="d-gia${i}" type="number" inputmode="decimal" placeholder="${so(giaGoc(m, l.unitFactor))}" value="${l.priceOrder == null ? '' : l.priceOrder}" oninput="suaDong(${i},'priceOrder',this.value)">`)}
          <div class="goi" id="bg${i}">${baoGia(l)}</div></div>`;
      }).join('')}
      <button class="nut trang rong" style="margin-top:10px" onclick="themDong()">+ Thêm nguyên liệu</button>
      <div class="hai-o">${truong('Giá mới áp dụng từ', `<input type="date" value="${nhapDon.priceFrom}" max="${dkey(vnDate())}" onchange="suaDon('priceFrom',this.value)">`)}${truong('Ghi chú', `<input placeholder="Ghi chú cho đơn" value="${esc(nhapDon.note)}" oninput="suaDon('note',this.value)">`)}</div>
      <button class="nut rong" id="d-tao" style="margin-top:14px" onclick="luuDon()">Tạo đơn đặt hàng</button>`);
  };
  root.luuDon = async function () {
    if (dangGui) return;
    const dong_ = nhapDon.dong.filter(l => Number(l.qty) > 0);
    if (!dong_.length) return toast('Nhập số lượng cần đặt');
    dangGui = true;
    const nut = $('d-tao'); if (nut) { nut.disabled = true; nut.textContent = 'Đang ghi…'; }
    let xong = false;
    root.closeEditSheet = () => { xong = true; dong(); };
    root.poDraftLines = dong_.map(l => ({ itemId: l.itemId, qty: Number(l.qty), unitFactor: l.unitFactor, priceOrder: l.priceOrder }));
    root.poDraftMeta = { storeId: nhapDon.storeId, supplier: nhapDon.supplier, note: nhapDon.note, priceFrom: nhapDon.priceFrom };
    try { await submitPurchaseOrder(); }
    catch (e) { loi(e); }
    finally {
      dangGui = false;
      if (xong) { poTab = 'don'; cuGoiY(); N.veLai(); }
      else if (nut) { nut.disabled = false; nut.textContent = 'Tạo đơn đặt hàng'; }
    }
  };
  root.renderKhoPO = () => N.veLai();

  // ── Sửa phiếu nhận: 3 bước, số liệu và lệnh ghi theo fixRecWiz* của app cũ ──
  root.FIXREC_WIZ = null;
  // Lần sửa phiếu còn dở phần lô đang mở (`choRT`, vd tắt app giữa chừng): thấy phiếu là làm nốt.
  const dangNot = new Set();
  function lamNotSua() {
    N.du.phieu.filter(p => p.choRT && !dangNot.has(p.id)).forEach(p => {
      dangNot.add(p.id);
      N.U.lifecycle.fixReceiptResume(p.id).catch(e => N.nhatKy.push('sửa phiếu dở ' + p.id + ': ' + e.message))
        .finally(() => dangNot.delete(p.id));
    });
  }
  root.closeFixRecWizard = () => { root.FIXREC_WIZ = null; dong(); docTem(); };
  root.fixRecWizGo = b => { if (!root.FIXREC_WIZ) return; root.FIXREC_WIZ.step = b; veSua(); };
  root.suaPhieu = async function (id) {
    const rec = N.du.phieu.find(r => r.id === id);
    if (!rec) return toast('Danh sách đã cũ, mở lại màn này');
    const w = root.FIXREC_WIZ = { step: 1, recId: id, rec, lineIdx: null, soDung: '', lyDo: '', dangLuu: false, tem: [] };
    try {
      if (rec.choRT) await N.U.lifecycle.fixReceiptResume(id);
      w.tem = (await fstore.collection('stock_containers_gieogieo').where('receiveRefId', '==', id).get()).docs.map(d => ({ id: d.id, ...d.data() }));
    } catch (e) { return loi(e); }
    if (root.FIXREC_WIZ !== w) return;
    const dongs = fixRecWizDongs();
    if (!dongs.length) { root.FIXREC_WIZ = null; return toast('Phiếu này không có dòng nhận hàng lành'); }
    if (dongs.length === 1) { w.lineIdx = 0; w.step = 2; }
    veSua();
  };
  root.fixRecWizLoi = (m, moLai) => mo('Chưa sửa xong', `<p class="goi" style="font-size:15px">${esc(m)}</p><div class="nutr"><button class="nut trang" onclick="closeFixRecWizard()">Đóng</button><button class="nut" id="sp-lai" onclick="${moLai ? `suaPhieu('${esc(moLai)}')` : 'fixRecWizGo(3)'}">${moLai ? 'Mở lại phiếu' : 'Thử lại'}</button></div>`);
  root.chonDongSua = i => { const w = root.FIXREC_WIZ; Object.assign(w, { lineIdx: i, step: 2, donViFactor: null, donViName: null, soDung: '' }); veSua(); };
  root.chonDonViSua = k => { const c = fixRecWizTinh(), o = c.freeUnitOpts[k], w = root.FIXREC_WIZ; Object.assign(w, { donViFactor: o.baseQty, donViName: o.label, soDung: '' }); veSua(); };
  root.hauQua = function () {
    const c = fixRecWizTinh();
    if (!c || !c.hopLe || Math.abs(c.thua) < 1e-9) return c && c.needsUnit ? 'Chọn đơn vị đã nhận trước.' : 'Số chưa đổi.';
    const sl = v => `${so(v / c.factor)} ${c.donVi}`;
    if (c.thua < 0) return c.coDanTem ? 'Số mới lớn hơn số đang ghi và món này dán tem: màn này không sinh tem, phần thêm phải nhận bên POS.' : `Sẽ cộng thêm ${sl(-c.thua)} vào tồn kho.`;
    return `Sẽ trừ ${sl(c.thua)} khỏi tồn kho` + (c.huy.length ? ` và huỷ ${c.huy.length} tem (${c.huy.map(x => x.code).join(', ')})` : '')
      + (c.thieuTem ? ` — còn thiếu ${c.thieuTem} tem vì đã mở, không huỷ được` : '') + '.';
  };
  const coTheSua = () => { const c = fixRecWizTinh(); return !!(c && c.hopLe && Math.abs(c.thua) > 1e-9 && !(c.thua < 0 && c.coDanTem) && root.FIXREC_WIZ.lyDo.trim()); };
  root.nhapSoSua = v => { root.FIXREC_WIZ.soDung = v; root.capSua(); };
  root.nhapLyDo = v => { root.FIXREC_WIZ.lyDo = v; root.capSua(); };
  root.capSua = () => { $('sp-hq').textContent = root.hauQua(); const n = $('sp-tiep'); n.disabled = !coTheSua(); n.style.opacity = coTheSua() ? 1 : .4; };
  root.veSua = function () {
    const w = root.FIXREC_WIZ, b = w.step, dongs = fixRecWizDongs();
    const dau = `<div class="buoc">${[1, 2, 3].map(x => `<i class="${x <= b ? 'on' : ''}"></i>`).join('')}</div><div class="goi">Bước ${b}/3 · ${['Chọn dòng', 'Nhập số', 'Xác nhận'][b - 1]}</div>`;
    let than;
    if (b === 1) than = dongs.map((l, i) => {
      const dv = fixRecDonViNhan(l, it(l.itemId), w.tem.filter(c => c.itemId === l.itemId));
      return `<button class="chon" onclick="chonDongSua(${i})"><span>${esc(l.name || '')}<small>Đã ghi nhận ${dv.factor > 0 ? so(l.qtyGoodBase / dv.factor) + ' ' + esc(dv.name) : so(l.qtyGoodBase) + ' ' + esc(l.unit || '')}</small></span>${mui}</button>`;
    }).join('');
    else {
      const c = fixRecWizTinh();
      const dang = c.needsUnit ? 'Phiếu cũ chưa lưu đơn vị nhập' : `Đang ghi ${so(c.daGhi)} ${esc(c.donVi)}${c.factor !== 1 ? ` = ${so(c.daGhiBase)} ${esc(c.l.unit || '')}` : ''}`;
      const quay = dongs.length > 1 ? '<button class="nut trang" onclick="fixRecWizGo(1)">Quay lại</button>' : '';
      if (b === 2) than = `<div class="dong" style="margin-top:12px">${esc(c.l.name || '')}<small>${dang}${c.tem.length ? ` · ${c.song.length} tem còn${c.daDung.length ? ` · ${c.daDung.length} đã mở / dùng` : ''}` : ' · không dán tem'}</small></div>
        ${c.coTheChonDonVi && (c.freeUnitOpts.length > 1 || c.needsUnit) ? `<div class="seg" style="margin-top:10px">${c.freeUnitOpts.map((o, k) => `<button class="${!c.needsUnit && o.baseQty === c.donViFactor && o.label === c.donVi ? 'on' : ''}" onclick="chonDonViSua(${k})">${esc(o.label)}</button>`).join('')}</div>` : ''}
        ${truong(`Số ${c.needsUnit ? '' : esc(c.donVi)} thực nhận đúng`, `<input id="sp-so" type="number" inputmode="decimal" value="${esc(w.soDung)}" ${c.needsUnit ? 'disabled' : ''} oninput="nhapSoSua(this.value)">`)}
        <div class="goi" id="sp-hq">${esc(root.hauQua())}</div>
        ${truong('Lý do sửa (bắt buộc)', `<textarea id="sp-ly" placeholder="VD: gõ nhầm 4 thành 2" oninput="nhapLyDo(this.value)">${esc(w.lyDo)}</textarea>`)}
        <div class="nutr">${quay}<button class="nut" id="sp-tiep" ${coTheSua() ? '' : 'disabled style="opacity:.4"'} onclick="fixRecWizGo(3)">Tiếp tục</button></div>`;
      else than = `<div class="dong" style="margin-top:12px">${esc(c.l.name || '')}<small>${so(c.daGhi)} → ${so(c.soDung)} ${esc(c.donVi)} · tồn ${so(c.tonHienTai / c.factor)} → ${so((c.tonHienTai - c.thua) / c.factor)}</small></div>
        <div class="goi">${esc(root.hauQua())}</div>${c.tonHienTai - c.thua < 0 ? '<div class="goi">Tồn sẽ xuống âm: phần ghi thừa đã bị bán trừ qua công thức.</div>' : ''}<div class="goi">Lý do: ${esc(w.lyDo)}</div>
        <div class="nutr"><button class="nut trang" onclick="fixRecWizGo(2)">Sửa lại</button><button class="nut" id="fixrecGo" onclick="fixRecWizApply()">Xác nhận sửa</button></div>`;
    }
    mo('Sửa phiếu nhận ' + ngay(w.rec.createdAt), dau + than);
  };
})(window);
