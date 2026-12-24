// Đếm ly (POS): mở ca, mỗi lần giao két, đóng ngày. Đếm mù: số cây nguyên + số ly lẻ.
// «Số phải còn» = tồn sổ lúc đếm (ly bán ra engine3 đã trừ thẳng tồn; huỷ bill cộng lại). Đếm xong: tồn = số đếm,
// phần lệch ghi sổ ADJUSTMENT. Món được đếm: Quản lý bật `demLy` trên nguyên liệu không theo mã.
// Lưu vào nhánh đếm sẵn có shift_inventory_counts_gieogieo, mã «ly_<ngày>_<lượt>», phase 'ly'.
// noi_ca.v1.js nạp và gọi file này.
(function () {
  'use strict';
  const N = window.NoiKho;
  if (!N) return;
  const COLL = 'shift_inventory_counts_gieogieo', NGUONG = 2;
  const TEN_LUOT = { mo: 'đầu ca', giao: 'giao két', dong: 'đóng ngày' };
  let M = null;                                          // { F, U, ngay, nowIso, nguoiCa, sach }
  let man = null;                                        // lượt đếm đang mở trên màn
  let ban = false;

  const so = n => Math.round((Number(n) || 0) * 1000) / 1000;
  const doc = (c, id) => M.F.collection(c).doc(id);
  const theoMa = m => m.trackingMode === 'unit' || m.trackingMode === 'batch';
  const laMonLy = m => !!m && m.demLy === true && m.active !== false && m.stockManaged !== false && !theoMa(m);
  // Xếp theo size (S, M, L, XL ở cuối tên) rồi tới tên.
  const hangSize = m => { const i = ['S', 'M', 'L', 'XL'].indexOf(String(m.name || '').trim().split(/\s+/).pop().toUpperCase()); return i < 0 ? 9 : i; };
  const ds = () => Object.values(N.du.items).filter(laMonLy).sort((a, b) => hangSize(a) - hangSize(b) || String(a.name).localeCompare(String(b.name), 'vi'));
  const quyCach = m => { const p = (m.packagingUnits || []).find(x => x.name === m.countUnitName && Number(x.baseQty) > 1); return p ? { ten: M.sach(p.name), he: Number(p.baseQty) } : null; };
  const maPhieu = luot => 'ly_' + M.ngay() + '_' + luot;

  // Ghi phần lệch vào sổ. Mã giao dịch cố định theo phiếu nên gọi lại bao nhiêu lần cũng chỉ trừ một lần.
  async function chinhTon(id, p) {
    for (const l of p.lines) if (l.lech) await M.U.ledger.apply({ itemId: l.itemId, type: 'ADJUSTMENT', qty: l.lech, txId: id + '_' + l.itemId, referenceId: id,
      note: `Đếm ly ${TEN_LUOT[p.luot]} — đếm ${l.countedQty}, sổ ${l.expectedQty}`, staff: p.staff, staffEmployeeId: p.staffEmployeeId, businessDate: p.businessDate });
    await doc(COLL, id).set({ daChinh: true }, { merge: true });
  }
  // Lượt này đã đếm chưa. Phiếu đã ghi mà tồn chưa chỉnh (tắt máy giữa chừng) thì chỉnh nốt.
  async function daDem(luot) {
    const id = maPhieu(luot), s = await doc(COLL, id).get();
    if (!s.exists) return false;
    if (!s.data().daChinh) await chinhTon(id, s.data());
    return true;
  }
  const canDem = async luot => ds().length > 0 && !(await daDem(luot));

  async function phieuTruoc() {
    const tu = vnDate(Date.parse(M.ngay() + 'T12:00:00Z') - 14 * 86400000).toISOString().slice(0, 10);
    const s = await M.F.collection(COLL).where('businessDate', '>=', tu).get();
    return s.docs.map(d => ({ id: d.id, ...d.data() })).filter(p => p.phase === 'ly')
      .sort((a, b) => String(b.countedAt).localeCompare(String(a.countedAt)))[0] || null;
  }
  // Từ lần đếm trước tới giờ: nhập, hỏng, sửa tay — phần còn lại của chênh lệch sổ là đã bán.
  async function phatSinh(truoc) {
    const tong = {};
    if (!truoc) return tong;
    const s = await M.F.collection('stock_transactions_gieogieo').where('createdAt', '>', truoc.countedAt).get();
    s.docs.map(d => d.data()).forEach(t => {
      if (t.referenceId === truoc.id) return;            // phần chỉnh của chính lần đếm trước
      const o = tong[t.itemId] || (tong[t.itemId] = { nhap: 0, hong: 0, khac: 0 }), v = Number(t.qty) || 0;
      if (t.type === 'RECEIVING') o.nhap += v; else if (t.type === 'WASTE') o.hong -= v; else if (t.type === 'ADJUSTMENT') o.khac += v;
    });
    return tong;
  }

  // ── Màn đếm ─────────────────────────────────────────────────────────────
  const css = document.createElement('style');
  css.id = 'noi-dem-ly';
  css.textContent = `.ly-the{background:#fff;border-radius:34px;box-shadow:var(--vien);padding:16px 16px 18px;margin-bottom:12px}
.ly-dau{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
.ly-ten{font-size:24px;min-width:0;overflow-wrap:anywhere}.ly-ten small{display:block;font-size:13px;color:var(--mo)}
.ly-tong{font-size:40px;line-height:1;color:var(--c);letter-spacing:-.02em;white-space:nowrap}#ca-cuon .ly-tong b{display:inline;font-size:40px;color:var(--c);font-weight:inherit;margin:0}#ca-cuon .ly-tong small{display:inline;font-size:15px;color:var(--mo);margin:0 0 0 4px}
.ly-hang{display:flex;align-items:center;justify-content:space-between;gap:10px;background:#f5f5f7;border-radius:999px;padding:6px 6px 6px 18px;margin-top:8px}
.ly-hang span{font-size:15px}.ly-hang span small{display:block;font-size:12.5px;color:var(--mo)}
.ly-nut{display:flex;align-items:center;gap:4px}
.ly-nut button{width:52px;height:52px;border-radius:50%;background:#fff;color:var(--c);font-size:28px;line-height:1}
.ly-nut input{width:76px;height:52px;border:0;border-radius:20px;background:#fff;text-align:center;font:inherit;font-size:28px;color:#111}
.ly-bao{background:#fff6e0;color:#7f5e10;border-radius:26px;padding:12px 16px;font-size:14.5px;margin-bottom:12px}`;
  document.head.append(css);

  const hang = (i, k, t, p) => `<div class="ly-hang"><span>${t}<small>${p}</small></span><div class="ly-nut"><button data-buoc="-1" aria-label="Bớt">−</button><input inputmode="numeric" data-i="${i}" data-o="${k}" aria-label="${t}"><button data-buoc="1" aria-label="Thêm">+</button></div></div>`;
  function the(m, i) {
    const q = quyCach(m), dv = M.sach(m.unit || 'ly');
    return `<div class="ly-the" data-the="${i}"><div class="ly-dau"><div class="ly-ten">${M.sach(m.name)}<small>${q ? `1 ${q.ten} = ${q.he} ${dv}` : 'đếm từng cái'}</small></div><div class="ly-tong"><b>0</b><small>${dv}</small></div></div>`
      + (q ? hang(i, 'cay', `Số ${q.ten} nguyên`, 'chưa bóc') + hang(i, 'le', 'Số lẻ', `ở ${q.ten} đang dùng`) : hang(i, 'le', 'Số đang có', 'đếm từng cái')) + '</div>';
  }
  const oSo = (i, k) => $('ca-cuon').querySelector(`input[data-i="${i}"][data-o="${k}"]`);
  const doc1 = (i, k) => { const o = oSo(i, k); if (!o) return 0; const v = o.value.trim(); return v === '' ? null : Number(v); };
  function tinh(i) {
    const q = quyCach(man.ve[i]);
    $('ca-cuon').querySelector(`[data-the="${i}"] .ly-tong b`).textContent = (q ? (doc1(i, 'cay') || 0) * q.he : 0) + (doc1(i, 'le') || 0);
  }
  function veMan() {
    const lai = man.lan === 2;
    caTrang(lai ? 'Đếm lại' : man.tua, (lai ? '<div class="ly-bao">Số vừa đếm chưa khớp. Đếm lại một lần.</div>' : `<div class="ca-phu">${man.phu}</div>`) + man.ve.map(the).join(''),
      (man.chan || '') + `<button class="nut" id="ly-ok">${lai ? 'Xác nhận đếm lại' : 'Xác nhận đếm'}</button>`, 'veCa()');
    const cuon = $('ca-cuon');
    cuon.querySelectorAll('input[data-i]').forEach(o => { o.oninput = () => { o.value = o.value.replace(/\D/g, ''); tinh(+o.dataset.i); }; });
    cuon.querySelectorAll('[data-buoc]').forEach(b => { b.onclick = () => {
      const o = b.parentNode.querySelector('input'); o.value = Math.max(0, (Number(o.value) || 0) + Number(b.dataset.buoc)); tinh(+o.dataset.i);
    }; });
    $('ly-ok').onclick = () => {
      const dem = man.ve.map((m, i) => { const q = quyCach(m), cay = q ? doc1(i, 'cay') : 0, le = doc1(i, 'le'); return cay === null || le === null ? null : { cay, le, qty: cay * (q ? q.he : 0) + le }; });
      if (dem.some(x => !x)) return toast('Còn ô chưa nhập — không có thì ghi 0');
      const gui = e => chay(() => chot(dem, e));
      if (man.nguoi) return gui(man.nguoi);
      man.xin(gui);
    };
  }
  async function chay(f) {
    if (ban) return toast('Đang xử lý, đợi giây lát');
    ban = true;
    let sau = null;
    try { sau = await f(); }
    catch (e) { console.error('[đếm ly]', e); toast('Chưa lưu được số ly: ' + (e.message || e.code || e)); }
    finally { ban = false; }
    if (sau) await sau();                                // chạy tiếp ngoài khoá (vd chuyển két)
  }

  async function chot(dem, e) {
    const b = man;
    await N.guiHet();                                    // đơn còn trong hộp chờ phải lên đủ rồi mới đọc tồn
    const [truoc, mon] = await Promise.all([phieuTruoc(), Promise.all(b.ve.map(m => doc('inventory_items_gieogieo', m.id).get()))]);
    const daCo = id => !!truoc && truoc.lines.some(l => l.itemId === id);
    b.ve.forEach((m, i) => { b.kq[m.id] = { m, ...dem[i], so: so(mon[i].data().currentStock), lan: b.lan }; });
    if (b.lan === 1) {
      const lai = b.ve.filter(m => daCo(m.id) && Math.abs(b.kq[m.id].qty - b.kq[m.id].so) > NGUONG);
      if (lai.length) { b.lan = 2; b.ve = lai; b.nguoi = e; veMan(); return null; }
    }
    const ps = await phatSinh(truoc), id = maPhieu(b.luot), luc = M.nowIso();
    const lines = Object.values(b.kq).map(k => {
      const cu = truoc && truoc.lines.find(l => l.itemId === k.m.id), o = ps[k.m.id] || { nhap: 0, hong: 0, khac: 0 };
      const dau = cu ? cu.countedQty : null, q = quyCach(k.m);
      return { itemId: k.m.id, itemName: k.m.name || '', unit: k.m.unit || '', expectedQty: k.so, countedQty: k.qty, lech: so(k.qty - k.so),
        cay: k.cay, le: k.le, quyCach: q ? q.he : 1, lanDem: k.lan, dau, nhap: so(o.nhap), hong: so(o.hong), khac: so(o.khac),
        ban: dau === null ? null : so(dau + o.nhap - o.hong + o.khac - k.so) };
    }).sort((x, y) => hangSize({ name: x.itemName }) - hangSize({ name: y.itemName }) || x.itemName.localeCompare(y.itemName, 'vi'));
    const phieu = { businessDate: M.ngay(), phase: 'ly', luot: b.luot.startsWith('gk') ? 'giao' : b.luot, lines, countedAt: luc, staff: e.fullName, staffEmployeeId: e.id,
      chiuTrach: b.chiuTrach || (truoc && truoc.staff) || '', nguoiCa: M.nguoiCa(truoc && truoc.countedAt), tuLuc: truoc ? truoc.countedAt : null, daChinh: false,
      // [Review 7 · F] đếm xong chưa phải đã giao két: chuyển két xong mới đổi thành «da_giao».
      ...(b.luot.startsWith('gk') ? { trangThai: 'cho_giao', giaoMa: b.luot } : {}) };
    await M.F.runTransaction(async t => {                // hai máy cùng đếm một lượt: phiếu đầu tiên là phiếu thật
      const ref = doc(COLL, id), s = await t.get(ref);
      if (s.exists) return;
      t.set(ref, phieu);
      lines.filter(l => l.dau !== null && Math.abs(l.lech) > NGUONG).forEach(l => t.set(doc('alerts_gieogieo', id + '_' + l.itemId), {
        type: 'cup_count_variance', title: 'Lệch ly', businessDate: phieu.businessDate, itemId: l.itemId, itemName: l.itemName, unit: l.unit, variance: l.lech,
        expectedQty: l.expectedQty, countedQty: l.countedQty, luot: phieu.luot, staffName: e.fullName, chiuTrach: phieu.chiuTrach, nguoiCa: phieu.nguoiCa, status: 'new', createdAt: luc }));
    });
    await daDem(b.luot);                                 // chỉnh tồn theo phiếu đã lưu
    man = null;
    toast('Đã lưu số ly ' + TEN_LUOT[phieu.luot]);
    return b.sau;
  }

  // Lượt giao đã đếm ly mà két chưa chuyển (lỗi mạng, tắt màn): cùng người giao, cùng người nhận, trong lúc đoạn két còn đó.
  async function choGiao(tu, nhanId, tuLuc) {
    const s = await M.F.collection(COLL).where('businessDate', '==', M.ngay()).get();
    const p = s.docs.map(d => d.data()).filter(p => p.trangThai === 'cho_giao' && p.chiuTrach === tu && p.staffEmployeeId === nhanId && String(p.countedAt) >= String(tuLuc))
      .sort((a, b) => String(b.countedAt).localeCompare(String(a.countedAt)))[0];
    return p ? p.giaoMa : null;
  }
  const refPhieu = luot => doc(COLL, maPhieu(luot));

  // o: { luot: 'mo' | 'dong' | <mã lượt giao «gk…»>, tua, phu, chan, chiuTrach, nguoi (nhân viên đã ký) | xin(gui), sau }
  function mo(o) {
    man = { ...o, lan: 1, ve: ds(), kq: {} };
    veMan();
  }

  window.NoiLy = { gan: moi => { M = moi; }, ds, laLy: id => laMonLy(N.du.items[id]), daDem, canDem, mo, choGiao, refPhieu };
})();
