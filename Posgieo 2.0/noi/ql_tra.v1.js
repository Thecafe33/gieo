// Quản lý Gieo mới ▸ Kho ▸ Tra cứu & sổ: tem nguyên liệu, lô bán thành phẩm, sổ kho; ô tìm mã.
// Sửa tem / lô đi qua UnitEngine (containers, batches, prep). Sổ chỉ đọc; phần bán lấy từ bill.
(function (root) {
  'use strict';
  const N = root.NoiQL;
  if (!N) return;
  const D = { mo: [], xem: [], het: [], lo: [], soNl: [], soBtp: [], pn: [], kk: [], ban: [], banBtp: [], rt: {}, xong: false };
  N.du.traCuu = D;
  const so = n => Number(n || 0).toLocaleString('vi-VN', { maximumFractionDigits: 2 });
  const q = s => esc(JSON.stringify(String(s)));
  const loi = e => root.showError((e && (e.message || e.code)) || String(e));
  const item = id => root.INVENTORY_ITEMS.find(x => x.id === id);
  const prep = id => root.PREP_ITEMS.find(x => x.id === id);
  const ms = iso => (iso ? vnDate(iso).getTime() : 0);
  const gio = iso => { if (!ms(iso)) return ''; const d = vnDate(iso); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const xem = () => (root.QL_ALL ? N.quanDs[0].id : N.view);
  const coll = ten => root.GieoData.collFor(ten, xem());

  // Chỉ đọc khi người dùng mở tab (tem, lô, sổ có thể dài).
  // Đọc lỗi KHÔNG tự thử lại theo lượt vẽ: vẽ → đọc → lỗi → vẽ sẽ thành vòng đọc không dừng.
  let cho = null, napLoi = '';
  const huy = [];
  const goNghe = () => { huy.splice(0).forEach(f => f()); };
  function napTra() {
    if (cho || napLoi) return cho || Promise.resolve();
    const nghe = (query, nhan) => new Promise((ok, hong) => { huy.push(query.onSnapshot(s => { nhan(s.docs.map(d => ({ id: d.id, ...d.data() }))); ok(); N.veLai(); }, hong)); });
    const viec = [
      nghe(coll('stock_containers_gieogieo').where('status', 'in', ['sealed', 'open']), ds => { D.mo = ds; }),
      nghe(coll('stock_containers_gieogieo').where('needsReview', '==', true), ds => { D.xem = ds; }),
      nghe(coll('stock_containers_gieogieo').orderBy('finishedAt', 'desc').limit(100), ds => { D.het = ds.filter(c => c.status === 'finished'); }),
      nghe(coll('prep_batches_gieogieo').orderBy('startedAt', 'desc').limit(200), ds => { D.lo = ds; }),
      nghe(coll('stock_transactions_gieogieo').orderBy('createdAt', 'desc').limit(150), ds => { D.soNl = ds; }),
      nghe(coll('prep_transactions_gieogieo').orderBy('createdAt', 'desc').limit(150), ds => { D.soBtp = ds; }),
      nghe(coll('receiving_records_gieogieo').orderBy('createdAt', 'desc').limit(30), ds => { D.pn = ds; }),
      nghe(coll('stock_counts_gieogieo').orderBy('createdAt', 'desc').limit(30), ds => { D.kk = ds; }),
    ];
    if (!root.QL_ALL) {
      const ref = root.db.ref('active_units_gieogieo');
      viec.push(new Promise(ok => { const cb = ref.on('value', s => { D.rt = s.val() || {}; ok(); N.veLai(); }, () => ok()); huy.push(() => ref.off('value', cb)); }));
      viec.push(docBan());
    }
    cho = Promise.all(viec).then(() => { D.xong = true; N.veLai(); })
      .catch(e => { goNghe(); cho = null; napLoi = (e && (e.message || e.code)) || String(e); N.nhatKy.push('tra cứu: ' + napLoi); N.veLai(); });
    return cho;
  }
  root.taiLaiTra = () => { napLoi = ''; ve(true); };

  // Lượng bán lấy từ bill: lần đầu đọc 14 ngày, quay lại Sổ chỉ đọc hôm nay và ngày có dấu thay đổi (bill bù, huỷ).
  // Đọc lỗi thì giữ số cũ, giãn dần khoảng chờ (30s → 10 phút); người dùng bấm «Tải lại» để đọc ngay.
  const CHO_BAN = 15000, CHO_TOI_DA = 600000, banNgay = {}, banCu = new Set();   // banCu: ngày đọc lại hỏng, số đang giữ là số cũ
  let banLuc = 0, banDang = null, banHong = 0, banMoc = '';
  const gop = rows => {
    const t = {};
    rows.forEach(r => { const k = r.businessDate + '|' + (r.itemId || r.prepId); t[k] = t[k] || { itemId: r.itemId, prepId: r.prepId, createdAt: r.businessDate + 'T23:59:00+07:00', qty: 0, type: 'SALE', note: 'cả ngày, theo bill' };
      t[k].qty += r.reversal ? Math.abs(r.qty) : -Math.abs(r.qty); });
    return Object.values(t).filter(x => Math.abs(x.qty) > 1e-9);
  };
  function docBan() {
    if (banDang) return banDang;
    const days = [], batDau = new Date().toISOString();
    for (let i = 0; i < 14; i++) { const d = vnDate(); d.setDate(d.getDate() - i); days.push(dkey(d)); }
    return (banDang = (async () => {
      try {
        const G = root.GieoData, dau = banMoc ? await G.plDocDau(root.fstore, xem()) : {};
        const can = days.filter((d, i) => i === 0 || !banNgay[d] || banCu.has(d) || (banMoc && G.plCoDau(dau, d, banMoc)));
        // Nguyên liệu và bán thành phẩm cùng một lượt đọc bill (engine nhớ 15 giây).
        const kq = await Promise.allSettled(can.map(async d => {
          const [nl, btp] = await Promise.all([N.U.sale.rows({ day: d }), N.U.sale.rows({ day: d, kind: 'prep' })]);
          banNgay[d] = { nl: gop(nl), btp: gop(btp) };
        }));
        const loiNgay = kq.filter(r => r.status === 'rejected');
        // Ngày đọc hỏng giữ số cũ (nếu có), lần sau đọc lại đúng ngày đó, không đọc lại cả 14 ngày.
        can.forEach((d, i) => { if (kq[i].status === 'rejected') banCu.add(d); else banCu.delete(d); });
        if (loiNgay.length) throw loiNgay[0].reason;
        banHong = 0; banMoc = batDau;
      } catch (e) { banHong++; N.nhatKy.push('lượng bán: ' + e.message); }
      D.ban = days.flatMap(d => banNgay[d]?.nl || []); D.banBtp = days.flatMap(d => banNgay[d]?.btp || []);
      banLuc = Date.now();   // tính từ lúc đọc XONG: mạng chậm cũng không thành đọc nối đuôi
    })().finally(() => { banDang = null; }));
  }
  const lamMoiBan = () => {
    if (root.QL_ALL || !D.xong || banDang || Date.now() - banLuc < Math.min(CHO_BAN * 2 ** banHong, CHO_TOI_DA)) return;
    docBan().then(() => N.veLai());
  };
  root.taiLaiBan = () => { docBan().then(() => ve(true)); };
  const baoBan = () => (banHong ? '<div class="the"><div class="trong">Chưa đọc được lượng bán từ bill — số bán đang hiện có thể thiếu.</div><button class="nut trang rong" onclick="taiLaiBan()">Tải lại</button></div>' : '');

  // ── Tem ─────────────────────────────────────────────────────────────────
  const conLai = c => { if (c.status !== 'open') return Number(c.status === 'finished' ? 0 : c.unitBase ?? c.baseQty) || 0; const u = (D.rt[c.itemId] || {})[c.id]; return Number(u ? u.unitBase : c.unitBase ?? c.baseQty) || 0; };
  const quaHan = c => c.status === 'open' && c.expiresAt && ms(c.expiresAt) <= ms(nowIso());
  const nowIso = () => vnDate().toISOString();
  const tatCaTem = () => { const m = new Map(); [...D.mo, ...D.xem, ...D.het].forEach(c => m.set(c.id, c)); return [...m.values()]; };
  const NHOM_TEM = [['xem', 'Cần xem lại', () => D.xem], ['han', 'Quá hạn', () => D.mo.filter(quaHan)], ['dan', 'Chưa dán', () => D.mo.filter(c => c.status === 'sealed' && c.labelPrinted === false)],
    ['chua', 'Chưa mở', () => D.mo.filter(c => c.status === 'sealed')], ['dang', 'Đang mở', () => D.mo.filter(c => c.status === 'open')], ['het', 'Đã báo hết', () => D.het]];
  const TT = { sealed: 'Chưa mở', open: 'Đang mở', finished: 'Đã hết', voided: 'Đã huỷ', lost: 'Báo mất', discard_pending: 'Chờ bỏ', pending_discard: 'Chờ bỏ' };
  const nhanTem = c => c.needsReview ? ['Cần xem lại', 'vang'] : quaHan(c) ? ['Hết hạn', 'do-n'] : c.status === 'sealed' && c.labelPrinted === false ? ['Chưa dán', 'vang'] : [TT[c.status] || c.status, ''];
  const metaTem = c => [c.status === 'open' ? `Mở ${gio(c.openedAt)}${c.openedBy ? ' · ' + c.openedBy : ''}` : c.status === 'finished' ? `Hết ${gio(c.finishedAt)}${c.finishedBy ? ' · ' + c.finishedBy : ''}` : `Nhận ${gio(c.receivedAt).slice(0, 5)}`,
    c.expiresAt ? 'HSD ' + gio(c.expiresAt).slice(0, 5) : ''].filter(Boolean).map(esc).join(' · ');
  const theTem = c => oc({ ten: esc(c.itemName || item(c.itemId)?.name || ''), ma: esc(c.code || ''), so: `${so(conLai(c))} ${esc(c.unit || '')}`, soPhu: 'còn / ' + so(c.baseQty),
    muc: mucCua(nhanTem(c)[1]), nhan: [nhanTem(c)], meta: metaTem(c), bam: `moMa(${q(c.id)})`, nut: c.needsReview ? nutN('Đã xem', `ghi(()=>daXem(${q(c.id)}))`, true) : null });

  // ── Lô ──────────────────────────────────────────────────────────────────
  const dangDung = b => b.status === 'active' || b.status === 'cooking';
  // Lô đã hết / huỷ / bỏ = 0. Còn lại: số trực tiếp (kể cả 0) là chính, chưa có mới dùng số lưu.
  const conLo = b => { if (b.status === 'used_up' || b.status === 'expired' || b.status === 'cancelled') return 0;
    const u = ((D.rt || {})[b.prepId] || {})[b.id], n = u ? Number(u.unitBase) : NaN;
    return u && u.unitBase != null && Number.isFinite(n) ? Math.round(n * 100) / 100 : Number(b.qtyRemaining ?? b.unitBase) || 0; };
  const sapHan = b => b.status === 'active' && b.expiresAt && ms(b.expiresAt) - ms(nowIso()) < 2 * 3600e3;
  const nhanLo = b => b.status === 'cooking' ? ['Đang nấu', ''] : b.status === 'active' ? (b.expiresAt && ms(b.expiresAt) <= ms(nowIso()) ? ['Hết hạn', 'do-n'] : sapHan(b) ? ['Sắp hết hạn', 'vang'] : ['Đang dùng', ''])
    : b.status === 'used_up' ? ['Đã hết', ''] : b.status === 'expired' ? ['Hết hạn, đã bỏ', 'do-n'] : b.status === 'cancelled' ? ['Đã huỷ mẻ', 'vang'] : [b.status || '', ''];
  const theLo = b => { const dau = Number(b.qtyInitial) || 0, con = conLo(b);
    return oc({ ten: esc(b.prepName || prep(b.prepId)?.name || ''), ma: esc(b.batchCode || ''), so: `${so(con)} ${esc(b.unit || '')}`, soPhu: dau ? `còn / ${so(dau)} (${Math.round(con / dau * 100)}%)` : 'còn',
      muc: mucCua(nhanLo(b)[1]), nhan: [nhanLo(b)], meta: [b.startedAt ? 'Bắt đầu ' + gio(b.startedAt) : '', b.startedBy || '', b.expiresAt ? 'HSD ' + gio(b.expiresAt) : ''].filter(Boolean).map(x => esc(String(x))).join(' · '),
      bam: `moLo(${q(b.id)})`, nut: sapHan(b) ? nutN('Gia hạn', `ghi(()=>suaHan(${q(b.id)}))`) : null }); };
  const homNay = b => dangDung(b) || String(b.startedAt || '') >= dkey(vnDate());
  const NHOM_LO = { nay: homNay, dang: dangDung, het: b => b.status === 'used_up' || b.status === 'expired' };
  function tyLeBo() {
    const tu = vnDate(); tu.setDate(tu.getDate() - 30);
    const moc = tu.toISOString(), theo = {};
    const o = id => (theo[id] = theo[id] || { nau: 0, bo: 0, lo: 0, huy: 0 });
    D.soBtp.filter(t => String(t.createdAt) >= moc).forEach(t => { if (t.type === 'WASTE') o(t.prepId).bo += Math.abs(Number(t.qty) || 0); });
    D.lo.filter(b => String(b.startedAt) >= moc).forEach(b => { const x = o(b.prepId); x.lo++; x.nau += Number(b.qtyInitial) || 0; if (b.status === 'cancelled') x.huy++; });
    return Object.entries(theo).filter(([, x]) => x.nau > 0).map(([id, x]) => oc({ ten: esc(prep(id)?.name || id), so: `${so(Math.round(x.bo / x.nau * 1000) / 10)}%`, soPhu: 'bỏ · 30 ngày', o: [['Đã nấu', x.lo + ' lô'], ['Đã huỷ', x.huy + ' lô']] }));
  }

  // ── Sổ ──────────────────────────────────────────────────────────────────
  const KIEU = { RECEIVING: ['vao', 'Nhận hàng'], PRODUCTION: ['vao', 'Nấu'], CONSUMPTION: ['ra', 'Dùng'], SALE: ['ra', 'Bán'], WASTE: ['hao', 'Hao hụt'], ADJUSTMENT: ['dc', 'Điều chỉnh'], STOCK_COUNT: ['dc', 'Kiểm kê'], TRANSFER: ['dc', 'Chuyển vị trí'] };
  const DUYET = { pending_review: ['Chờ duyệt', 'vang'], approved: ['Đã duyệt', ''], rejected: ['Từ chối', 'do-n'] };
  function dongSo() {
    const the = (loai, ten, soHien, dv, nhan, meta, mauSo) => ({ loai, html: oc({ ten: esc(ten), so: `${soHien} ${esc(dv)}`, mauSo, nhan: [nhan], meta }) });
    const tuSo = (ds, ten, dv) => ds.sort((a, b) => ms(b.createdAt) - ms(a.createdAt)).map(t => {
      const [loai, nhan] = KIEU[t.type] || ['dc', t.type || ''], n = Number(t.qty) || 0;
      return the(loai, ten(t), (n > 0 ? '+' : '') + so(n), dv(t), [nhan, ''], esc([gio(t.createdAt), t.staff, t.note].filter(Boolean).join(' · ')), n > 0 ? 'cong' : 'tru');
    });
    if (soLoai === 'nl') return tuSo([...D.soNl, ...D.ban], t => item(t.itemId)?.name || t.itemName || t.itemId, t => item(t.itemId)?.unit || t.unit || '');
    if (soLoai === 'btp') return tuSo([...D.soBtp, ...D.banBtp], t => prep(t.prepId)?.name || t.prepName || t.prepId, t => prep(t.prepId)?.unit || t.unit || '');
    if (soLoai === 'pn') return D.pn.flatMap(r => (r.lines || []).map(l => the('vao', l.name || l.itemName || item(l.itemId)?.name || '', so(l.qtyGoodBase ?? l.receivedGoodBase ?? l.receivedBase ?? l.qtyBase), item(l.itemId)?.unit || l.unit || '', ['Phiếu nhận', ''],
      esc([gio(r.createdAt), r.staff || r.receivedBy, r.supplier].filter(Boolean).join(' · ')))));
    return D.kk.map(c => { const ds = c.items || [], lech = ds.filter(x => Math.abs(Number(x.varianceBase) || 0) > 1e-9).length;
      return the('dc', 'Kiểm kho ' + gio(c.createdAt), so(ds.length), 'món', DUYET[c.status] || [c.status || '', ''], esc([c.countedBy, lech ? `lệch ${lech} món` : 'khớp'].filter(Boolean).join(' · '))); });
  }

  const luoi = ds => ds.length ? `<div class="ds">${ds.join('')}</div>` : '<div class="the"><div class="trong">Không có mục nào trong nhóm này.</div></div>';
  root.traCuu = function () {
    const dau = `<div class="seg">${[['tem', 'Tem NL'], ['lo', 'Lô BTP'], ['so', 'Sổ kho'], ['bill', 'Bill ↔ Tem']].map(([k, t]) => `<button class="${traTab === k ? 'on' : ''}" onclick="traTab='${k}';ve(true)">${t}</button>`).join('')}</div>`;
    if (traTab === 'bill') return dau + manBill();
    napTra();
    if (napLoi) return dau + `<div class="the"><div class="trong">Chưa đọc được sổ kho: ${esc(napLoi)}</div><button class="nut trang rong" onclick="taiLaiTra()">Tải lại</button></div>`;
    const laSoBan = traTab === 'so' && (soLoai === 'nl' || soLoai === 'btp');
    if (laSoBan) lamMoiBan();
    if (!D.xong) return dau + '<div class="the"><div class="trong">Đang đọc sổ kho…</div></div>';
    if (traTab === 'tem') { const nhom = NHOM_TEM.find(x => x[0] === temLoc) || NHOM_TEM[0];
      return dau + chips(NHOM_TEM.map(([k, t, ds]) => [k, `${t} ${ds().length}`]), temLoc, 'temLoc') + luoi(nhom[2]().slice().sort((a, b) => String(a.code).localeCompare(String(b.code))).slice(0, 80).map(theTem)); }
    if (traTab === 'lo') return dau + chips([['nay', 'Hôm nay + đang dùng'], ['dang', 'Chỉ đang dùng'], ['het', 'Hết hạn, báo hết'], ['bo', 'Tỷ lệ bỏ & lô huỷ']], loLoc, 'loLoc')
      + luoi(loLoc === 'bo' ? tyLeBo() : D.lo.filter(NHOM_LO[loLoc] || homNay).slice(0, 60).map(theLo));
    const rows = dongSo().filter(x => soLoc === 'all' || x.loai === soLoc);
    return dau + (laSoBan ? baoBan() : '') + chips([['nl', 'Biến động NL'], ['pn', 'Phiếu nhận'], ['kk', 'Kiểm kho'], ['btp', 'Bán thành phẩm']], soLoai, 'soLoai') + chips([['all', 'Tất cả'], ['vao', 'Vào'], ['ra', 'Ra'], ['hao', 'Hao hụt'], ['dc', 'Điều chỉnh']], soLoc, 'soLoc')
      + luoi(rows.slice(0, 120).map(x => x.html)) + `<div class="ds-ghi">150 dòng sổ gần nhất${root.QL_ALL ? ' · chọn một điểm bán để xem lượng bán' : '; bán hàng gộp theo ngày từ bill, 14 ngày'}.</div>`;
  };

  // ── Bill ↔ Tem: bill bán của bản mới tự mang phần đã trừ (truKho / thiếu / cân), đọc thẳng từ bill ──
  let billNgay = '', billTim = '';
  const billCache = {};                        // ngày → {khoá: bill} | 'dang' | {loi}
  function docBill(ngay, lai) {
    if (billCache[ngay] && !lai) return;
    billCache[ngay] = 'dang';
    root.db.ref('orders_gieogieo/' + ngay.replace(/-/g, '/')).once('value')
      .then(s => { billCache[ngay] = s.val() || {}; N.veLai(); }, e => { billCache[ngay] = { loi: e.message || e.code }; N.veLai(); });
  }
  const dsBill = v => Object.entries(v).filter(([, b]) => b && b.gui && !b.boSungCua).sort((a, b) => (b[1].luc || 0) - (a[1].luc || 0));
  const gioLuc = luc => { const d = vnDate(luc || 0); return luc ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : ''; };
  const soLy = b => Object.values(b.itemsArray || {}).reduce((n, c) => n + (c && !c.isFood && !c._discountId ? Number(c.qty) || 0 : 0), 0);
  const hangBill = ([k, b]) => hang(esc(b.billCode || k), [gioLuc(b.luc), soLy(b) + ' ly', b.trangThai === 'huy' || b.huy ? 'đã huỷ' : '', b.chuaTru ? 'chưa trừ kho' : ''].filter(Boolean).join(' · '), `<span class="sl">${tien(Number(b.total ?? b.tong) || 0)}</span>`, `moBill(${q(k)})`);
  const locBill = v => { const c = billTim.trim().toUpperCase(); return dsBill(v).filter(([k, b]) => !c || String(b.billCode || k).toUpperCase().includes(c)); };
  const oDsBill = v => { const ds = locBill(v); return ds.length ? ds.slice(0, 80).map(hangBill).join('') : '<div class="trong">Không thấy bill nào.</div>'; };
  function manBill() {
    if (root.QL_ALL) return '<div class="the"><div class="trong">Chọn một điểm bán để tra bill.</div></div>';
    billNgay = billNgay || dkey(vnDate());
    docBill(billNgay);
    const v = billCache[billNgay];
    const dau = `<div class="luoi-o">${truong('Ngày bán', `<input type="date" id="bill-ngay" value="${billNgay}" max="${dkey(vnDate())}" onchange="billChon(this.value)">`)}${truong('Mã bill', `<input id="bill-tim" value="${esc(billTim)}" placeholder="Gõ một phần mã" oninput="billLoc(this.value)">`)}</div>`;
    if (v === 'dang') return dau + '<div class="the"><div class="trong">Đang đọc bill…</div></div>';
    if (v.loi) return dau + `<div class="the"><div class="trong">Chưa đọc được bill: ${esc(v.loi)}</div><button class="nut trang rong" onclick="billTaiLai()">Tải lại</button></div>`;
    return dau + `<div class="the" id="bill-ds">${oDsBill(v)}</div><button class="nut trang rong" style="margin-top:12px" onclick="billTaiLai()">Tải lại</button>`;
  }
  root.billChon = d => { if (d) { billNgay = d; delete billCache[d]; ve(true); } };
  root.billLoc = c => { billTim = c; const v = billCache[billNgay]; if ($('bill-ds') && v && v !== 'dang') $('bill-ds').innerHTML = oDsBill(v); };
  root.billTaiLai = () => { docBill(billNgay, true); ve(true); };
  root.moBill = async function (khoa) {
    const v = billCache[billNgay], b = v && v[khoa];
    if (!b) return;
    const phan = [b, ...Object.values(v).filter(x => x && x.boSungCua === khoa)];
    const gom = (truong_, g) => { const ra = {}; phan.forEach(x => Object.entries(x[truong_]?.[g] || {}).forEach(([id, val]) => {
      if (truong_ === 'truKho') { const o = ra[id] = ra[id] || {}; Object.entries(val || {}).forEach(([u, n]) => { o[u] = (o[u] || 0) + Number(n); }); }
      else ra[id] = (ra[id] || 0) + Number(val || 0); })); return ra; };
    mo('Bill ' + (b.billCode || khoa), '<div class="trong">Đang đọc tem…</div>', 'rong');
    const tem = new Map(tatCaTem().map(c => [c.id, c])), lo = new Map(D.lo.map(x => [x.id, x]));
    const nlTru = gom('truKho', 'nl'), btpTru = gom('truKho', 'btp');
    try {
      const thieuTem = [...new Set(Object.values(nlTru).flatMap(o => Object.keys(o)))].filter(id => !tem.has(id));
      const thieuLo = [...new Set(Object.values(btpTru).flatMap(o => Object.keys(o)))].filter(id => !lo.has(id));
      await Promise.all([...thieuTem.map(async id => { const d = await coll('stock_containers_gieogieo').doc(id).get(); if (d.exists) tem.set(id, { id, ...d.data() }); }),
        ...thieuLo.map(async id => { const d = await coll('prep_batches_gieogieo').doc(id).get(); if (d.exists) lo.set(id, { id, ...d.data() }); })]);
    } catch (e) { return loi(e); }
    if ($('pp-tieu').textContent !== 'Bill ' + (b.billCode || khoa)) return;
    const khoi = (g, dsTru, tra, ma, mo_) => {
      const thieu = gom('thieu', g), can = gom('can', g);
      return [...new Set([...Object.keys(dsTru), ...Object.keys(thieu), ...Object.keys(can)])].map(id => {
        const x = tra(id) || {}, u = x.unit || '', tru = Object.entries(dsTru[id] || {});
        const tong = tru.reduce((n, [, sl]) => n + sl, 0) + (thieu[id] || 0) + (can[id] || 0);
        if (!tong) return '';
        const chu = [thieu[id] ? `${so(thieu[id])} ${u} không gắn được ${g === 'nl' ? 'tem' : 'lô'}` : '', can[id] ? `${so(can[id])} ${u} tính khi cân cuối ca` : ''].filter(Boolean).join(' · ');
        return `${hang(esc(x.name || id), esc(chu), `<b>${so(tong)} ${esc(u)}</b>`)}${tru.length ? `<div class="chip" style="flex-wrap:wrap">${tru.map(([uid, sl]) => `<button type="button" onclick="${mo_}(${q(uid)})">${esc(ma(uid))} · ${so(sl)}</button>`).join('')}</div>` : ''}`;
      }).join('');
    };
    const mon = Object.values(b.itemsArray || {}).filter(Boolean);      // topping thêm sau đã gắn vào đúng dòng món
    const nl = khoi('nl', nlTru, item, id => tem.get(id)?.code || id, 'billTem'), btp = khoi('btp', btpTru, prep, id => lo.get(id)?.batchCode || id, 'billLo');
    mo('Bill ' + (b.billCode || khoa), `<div class="goi">${[gioLuc(b.luc), tien(Number(b.total ?? b.tong) || 0), b.trangThai === 'huy' || b.huy ? 'đã huỷ' + (b.huy && b.huy.lyDo ? ' · ' + esc(b.huy.lyDo) : '') : '', b.chuaTru ? 'bill chưa trừ kho' : ''].filter(Boolean).join(' · ')}</div>
      ${mon.map(c => hang(esc(c.name || ''), esc([c.size && c.size !== '-' ? 'Size ' + c.size : '', ...Object.values(c.toppings || {}).map(t => t.name)].filter(Boolean).join(' · ')), `<span class="sl">×${Number(c.qty) || 1}</span>`)).join('')}
      ${nl ? `<div class="khoi"><div class="khoi-dau"><b>Nguyên liệu</b><small>bấm mã để xem tem</small></div>${nl}</div>` : ''}
      ${btp ? `<div class="khoi"><div class="khoi-dau"><b>Bán thành phẩm</b><small>bấm mã để xem lô</small></div>${btp}</div>` : ''}
      ${nl || btp ? '' : '<div class="trong">Bill này không trừ kho (món có thể chưa khai công thức).</div>'}`, 'rong');
  };
  // Tem / lô chưa nằm trong danh sách đang nghe thì đọc thêm rồi mở.
  root.billTem = id => { napTra().then(() => root.moMa(id)); };
  root.billLo = id => { napTra().then(() => root.moLo(id)); };

  // ── Chi tiết & sửa ──────────────────────────────────────────────────────
  const moc = (t, p, n) => (n ? hang(t, p, `<em>${gio(n).slice(0, 5)}</em>`) : '');
  root.moMa = function (id) {
    const c = tatCaTem().find(x => x.id === id);
    if (!c) { if (D.lo.some(b => b.id === id)) return root.moLo(id); return toast('Không thấy tem này'); }
    const nut = [c.status === 'open' ? `<button class="nut trang" onclick="ghi(()=>suaCon(${q(id)}))">Sửa lượng còn</button>` : '',
      c.status === 'finished' && c.wasteBasis === 'don_vi_nguyen' ? `<button class="nut trang" onclick="ghi(()=>khoiPhucTem(${q(id)}))">Khôi phục</button>` : '',
      c.needsReview ? `<button class="nut" onclick="ghi(()=>daXem(${q(id)}))">Đã xem</button>` : ''].join('');
    mo(c.code || id, `<div style="margin-top:12px">${theTem({ ...c, needsReview: false })}</div><div class="goi">Lịch sử</div>${moc('Nhận hàng', esc(c.receivedBy || ''), c.receivedAt)}${moc('Mở tem', esc(c.openedBy || ''), c.openedAt)}${moc('Báo hết', esc(c.finishedBy || ''), c.finishedAt)}
      ${c.needsReviewReasons?.length ? `<div class="goi">${c.needsReviewReasons.map(esc).join('<br>')}</div>` : ''}<div class="nutr">${nut}</div><div class="goi">Quét mở / hết và in tem làm bên POS.</div>`);
  };
  root.daXem = async function (id) {
    dong();
    try {
      await N.U.containers.annotate(id, { needsReview: false, reviewedAt: nowIso(), reviewedBy: 'management' });
      logAudit('review', 'stock_container', id, {});
      toast('Đã đánh dấu xem rồi');
    } catch (e) { loi(e); }
  };
  root.suaCon = function (id) {
    const c = tatCaTem().find(x => x.id === id), live = conLai(c);
    mo('Sửa lượng còn · ' + (c.code || ''), `<div style="margin-top:12px">${hang('Hệ thống đang ghi', '', `<b>${so(live)} ${esc(c.unit || '')}</b>`)}</div>${truong(`Cân / đếm được (${esc(c.unit || '')})`, '<input id="tem-so" type="number" inputmode="decimal">')}${truong('Lý do (bắt buộc)', '<input id="tem-ly" placeholder="VD: cân lại lúc kiểm kho">')}
      <button class="nut rong" id="tem-luu" style="margin-top:14px" onclick="luuCon(${q(id)},${live},${q('qladj_' + id + '_' + Date.now().toString(36))})">Lưu</button>`);
  };
  root.luuCon = async function (id, live, opId) {
    const c = tatCaTem().find(x => x.id === id), v = $('tem-so').value.trim(), qty = Math.round(Number(v) * 100) / 100, ly = $('tem-ly').value.trim(), cap = Number(c.baseQty) || 0;
    if (v === '' || !(qty >= 0)) return toast('Nhập số tồn thực tế (từ 0 trở lên)');
    if (cap > 0 && qty > cap * 1.05) return toast('Số mới lớn hơn dung tích của mã');
    if (Math.abs(qty - live) < 0.005) return toast('Số mới giống số hệ thống');
    if (!ly) return toast('Nhập lý do');
    $('tem-luu').disabled = true;
    try {
      const r = await N.U.containers.adjust(c, qty, live, opId, ly);
      logAudit('adjust', 'stock_container', id, { unitBaseFrom: r.before, unitBaseTo: qty, reason: ly });
      dong(); toast(`Đã sửa ${c.code || ''}: ${so(r.before)} → ${so(qty)}`);
    } catch (e) { loi(e); }
  };
  root.khoiPhucTem = function (id) {
    const c = tatCaTem().find(x => x.id === id);
    hoi('Khôi phục tem?', `${esc(c.code || '')} (${esc(c.itemName || '')}) về «chưa mở», cộng lại ${so(c.baseQty)} ${esc(c.unit || '')}. Chỉ làm khi chắc chắn gói chưa mở.`, 'Khôi phục', async () => {
      try { await N.U.lifecycle.restoreAtomic(id, c); logAudit('adjust', 'stock_container', id, { restoreAtomicSealed: Number(c.baseQty) || 0 }); toast('Đã khôi phục tem'); }
      catch (e) { loi(e); }
    });
  };

  root.moLo = function (id) {
    const b = D.lo.find(x => x.id === id);
    if (!b) return toast('Không thấy lô này');
    const nut = b.status === 'active' ? `<button class="nut trang" onclick="ghi(()=>suaSanLuong(${q(id)}))">Sửa sản lượng</button><button class="nut trang" onclick="ghi(()=>suaHan(${q(id)}))">Sửa hạn</button>`
      : b.status === 'used_up' || b.status === 'expired' ? `<button class="nut trang" onclick="ghi(()=>khoiPhucLo(${q(id)}))">Khôi phục lô</button>` : '';
    mo(b.batchCode || 'Lô', `<div style="margin-top:12px">${theLo(b)}</div><div class="goi">Lịch sử</div>${moc('Bắt đầu nấu', esc(b.startedBy || ''), b.startedAt)}${moc('Nấu xong', esc(b.finishedBy || ''), b.finishedAt)}${moc('Hết', '', b.usedUpAt)}${moc('Hết hạn', esc(b.expiredReason || ''), b.expiredAt)}
      <div class="nutr">${nut}</div><div class="goi">Nấu và huỷ lô làm bên POS.</div>`);
  };
  root.suaSanLuong = function (id) {
    const b = D.lo.find(x => x.id === id);
    mo('Sửa sản lượng · ' + (b.batchCode || ''), `${truong(`Sản lượng đúng của mẻ (${esc(b.unit || '')})`, `<input id="lo-so" type="number" inputmode="decimal" value="${Number(b.qtyInitial) || ''}">`)}${truong('Lý do (bắt buộc)', '<input id="lo-ly">')}
      <button class="nut rong" id="lo-luu" style="margin-top:14px" onclick="luuSanLuong(${q(id)},${q('qlyield_' + id + '_' + Date.now().toString(36))})">Lưu</button>`);
  };
  root.luuSanLuong = async function (id, opId) {
    const qty = Number($('lo-so').value), ly = $('lo-ly').value.trim();
    if (!(qty > 0)) return toast('Nhập sản lượng lớn hơn 0');
    if (!ly) return toast('Nhập lý do');
    $('lo-luu').disabled = true;
    try {
      const r = await N.U.prep.editYield(id, qty, ly, { opId, batchInputCost: (p, tyLe) => computePrepCost(p.batchInputs || [], 1).totalInputCost * tyLe });
      logAudit('adjust', 'prep_batch', id, { sanLuong: qty, reason: ly });
      dong(); toast(`Đã sửa sản lượng, lô còn ${so(r.finalRemaining)}`);
    } catch (e) { loi(e); }
  };
  root.suaHan = function (id) {
    const b = D.lo.find(x => x.id === id), d = vnDate(b.expiresAt || nowIso());
    mo('Sửa hạn · ' + (b.batchCode || ''), `${truong('Hạn mới', `<input id="lo-han" type="datetime-local" value="${dkey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}">`)}
      <button class="nut rong" id="lo-luu" style="margin-top:14px" onclick="luuHan(${q(id)})">Lưu</button>`);
  };
  root.luuHan = async function (id, daHoi) {
    const v = daHoi || $('lo-han').value, moi = v ? vnDate(v) : null;
    if (!moi || isNaN(moi)) return toast('Chọn hạn mới');
    if (moi.getTime() <= ms(nowIso()) && !daHoi) return hoi('Hạn đã qua?', 'Lô sẽ bị coi là hết hạn ngay.', 'Vẫn lưu', () => root.luuHan(id, v));
    try { await N.U.batches.annotate(id, { expiresAt: moi.toISOString() }); logAudit('adjust', 'prep_batch', id, { hsdMoi: moi.toISOString() }); dong(); toast('Đã đổi hạn lô này'); }
    catch (e) { loi(e); }
  };
  root.khoiPhucLo = function (id) {
    const b = D.lo.find(x => x.id === id);
    mo('Khôi phục lô · ' + (b.batchCode || ''), `${truong(`Thực tế còn lại (${esc(b.unit || '')})`, '<input id="lo-con" type="number" inputmode="decimal">')}
      <div class="goi">Dùng khi lô bị báo hết nhầm: lô về «đang dùng» với số này.</div><button class="nut rong" id="lo-luu" style="margin-top:14px" onclick="luuKhoiPhucLo(${q(id)})">Khôi phục</button>`);
  };
  root.luuKhoiPhucLo = async function (id) {
    const qty = Number($('lo-con').value);
    if (!(qty > 0)) return toast('Nhập số còn lại lớn hơn 0');
    $('lo-luu').disabled = true;
    try {
      const r = await N.U.prep.restoreBatch(id, qty);
      logAudit('adjust', 'prep_batch', id, { tuHetNham: true, qtyKhoiPhuc: qty, rtOk: r.rtOk });
      dong(); toast(r.rtOk === false ? 'Đã khôi phục, số trên máy quầy đồng bộ chậm' : 'Đã khôi phục lô');
    } catch (e) { loi(e); }
  };

  // ── Ô tìm: mã tem, mã lô, tên nguyên liệu ───────────────────────────────
  root.timKho = function (v) {
    tim = v;
    const k = boDau(v.trim()), o = $('kq-tim');
    if (khoTab === 'dm') { o.innerHTML = ''; locCard(k); return; }
    if (!k) { o.innerHTML = ''; return; }
    napTra().then(() => {
      if (tim !== v || !$('kq-tim')) return;
      const ds = [...tatCaTem().map(c => [c.code, c.itemName, 'Tem', `moMa(${q(c.id)})`]), ...D.lo.map(b => [b.batchCode, b.prepName || prep(b.prepId)?.name, 'Lô', `moLo(${q(b.id)})`]),
        ...root.INVENTORY_ITEMS.map(m => ['', m.name, 'Nguyên liệu', `ghi(()=>moNl(${q(m.id)}))`])].filter(x => boDau(`${x[0] || ''} ${x[1] || ''}`).includes(k)).slice(0, 6);
      $('kq-tim').innerHTML = `<div class="the">${ds.map(x => hang(esc([x[0], x[1]].filter(Boolean).join(' · ')), x[2] + ' · ' + xem().toUpperCase(), mui, x[3])).join('') || '<div class="trong">Không thấy mã hay tên này.</div>'}</div>`;
    });
  };
})(window);
