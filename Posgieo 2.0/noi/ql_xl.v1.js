// Quản lý Gieo mới ▸ Kho ▸ Cần xử lý: chỉ việc có nút hành động, đọc từ tồn, tem, lô, phiếu chờ, sổ lệch, vụ lệch.
// Duyệt phiếu kiểm kho dùng đúng approveStockCount / rejectStockCount của app cũ; báo mất và vụ lệch qua UnitEngine.
// BTP âm và đề xuất định mức ghi đúng như app cũ (btpAm*, thApDung). Lệch theo lô và kết quả Engine 2 chỉ để xem.
(function (root) {
  'use strict';
  const N = root.NoiQL;
  if (!N) return;
  const D = { kk: [], mat: [], lech: [], vu: [], lo: [], tem: [], nv: [], giao: [], ly: [], nhan: [], doi: [], am: [], dm: [], me: [], e2: [] };
  const LO_LECH_PCT = 5;            // mẻ ra lệch công thức từ mức này mới nêu
  N.du.xl = D;
  const so = n => Number(n || 0).toLocaleString('vi-VN', { maximumFractionDigits: 2 });
  const q = s => esc(JSON.stringify(String(s)));
  const loi = e => root.showError((e && (e.message || e.code)) || String(e));
  const item = id => root.INVENTORY_ITEMS.find(x => x.id === id);
  const prep = id => root.PREP_ITEMS.find(x => x.id === id);
  const ms = iso => (iso ? vnDate(iso).getTime() : 0);
  const gio = iso => { if (!ms(iso)) return ''; const d = vnDate(iso); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const xem = () => (root.QL_ALL ? N.quanDs[0].id : N.view);
  const coll = ten => root.GieoData.collFor(ten, xem());
  const lui = n => { const d = vnDate(); d.setDate(d.getDate() - n); return dkey(d); };

  N.batPhan.push(async () => {
    const nghe = (query, nhan) => new Promise((ok, hong) => query.onSnapshot(s => { nhan(s.docs.map(d => ({ id: d.id, ...d.data() }))); ok(); demLai(); N.veLai(); }, hong));
    await Promise.all([
      nghe(coll('stock_counts_gieogieo').where('status', '==', 'pending_review'), ds => { D.kk = ds; }),
      nghe(coll('stock_lost_reports_gieogieo').where('status', '==', 'pending_review'), ds => { D.mat = ds; }),
      nghe(coll('stock_anomalies_gieogieo').where('businessDate', '>=', lui(7)), ds => { D.lech = ds; }),
      nghe(coll('prep_batches_gieogieo').where('status', '==', 'active'), ds => { D.lo = ds; }),
      nghe(coll('stock_containers_gieogieo').where('status', '==', 'open'), ds => { D.tem = ds; }),
      nghe(coll('employees_gieogieo'), ds => { D.nv = ds.filter(e => e.active !== false).sort((a, b) => String(a.fullName).localeCompare(String(b.fullName), 'vi')); }),
      // [REVIEW-6 · 05] việc tự động không có người đang trực nhận.
      nghe(coll('duty_digests_gieogieo').doc('_automation').collection('cases').where('assigneeMissing', '==', true), ds => { D.giao = ds.filter(c => c.visible !== false); }),
      // Đếm ly lệch quá 2 cái sau khi đếm lại (POS ghi).
      nghe(coll('alerts_gieogieo').where('type', '==', 'cup_count_variance').where('status', '==', 'new'), ds => { D.ly = ds; }),
      // Một người vừa đóng ngày vừa nhận bàn giao (POS ghi).
      nghe(coll('alerts_gieogieo').where('type', '==', 'handover_self_received').where('status', '==', 'new'), ds => { D.nhan = ds; }),
      // Quầy cần đối chiếu: không lưu được phần đã thu, đã trả tiền mà chưa xoá được bill.
      nghe(coll('alerts_gieogieo').where('type', '==', 'quay_doi_chieu').where('status', '==', 'new'), ds => { D.doi = ds; }),
      nghe(coll('prep_shortage_recons_gieogieo').where('businessDate', '>=', lui(14)), ds => { D.am = ds.filter(r => r.status === 'substitution_pending' || r.status === 'unexplained'); }),
      nghe(coll('recipe_suggestions_gieogieo').where('trangThai', '==', 'de_xuat'), ds => { D.dm = ds; }),
      nghe(coll('prep_batches_gieogieo').where('startedAt', '>=', new Date(Date.now() - 7 * 86400e3).toISOString()), ds => { D.me = ds.filter(b => Math.abs(Number(b.yieldVariancePct) || 0) >= LO_LECH_PCT && b.status !== 'cooking' && b.status !== 'cancelled'); }),
      nghe(coll('duty_digests_gieogieo').doc('_engine2').collection('cases').orderBy('updatedAt', 'desc').limit(20), ds => { D.e2 = ds.filter(c => c.status !== 'voided' && Number(c.quantity) && ms(c.updatedAt) > vnDate().getTime() - 7 * 86400e3); }),
      // Vụ lệch 14 ngày: nghe để thấy ngay khi máy quầy phản đối.
      nghe(coll('duty_cases_gieogieo').where('businessDate', '>=', lui(14)), ds => { D.vu = ds.filter(c => c.status === 'dispute' || c.status === 'contested'); }),
    ]);
  });

  // Sổ lệch: chỉ dòng còn mở mới là việc (dòng cũ không ghi trạng thái coi là mở); phần đã bù vào tem khác thì trừ ra.
  const lechMo = r => !!r.itemId && (!r.status || r.status === 'open');
  const lechCon = r => { const q = Number(r.qty) || 0; return Math.sign(q) * Math.max(0, Math.abs(q) - (Number(r.absorbedQty) || 0)); };

  // ── Danh sách việc ──────────────────────────────────────────────────────
  const viec = (n, t, p, nut) => ({ n, t, p, nut });
  function dsViec() {
    const ds = [], now = vnDate().getTime();
    root.INVENTORY_ITEMS.filter(m => m.active !== false && m.stockManaged !== false).forEach(m => {
      const ton = Number(m.currentStock) || 0, min = Number(m.minStock) || 0;
      if (ton < 0 || (min > 0 && ton < min)) ds.push(viec('het', `${m.name} ${ton < 0 ? 'đang âm' : 'dưới ngưỡng'}`, `Còn ${so(ton)} ${m.unit}${min ? ` · tối thiểu ${so(min)}` : ''}`, [['Đặt hàng', 'xlDatHang()']]));
    });
    D.lo.filter(b => b.expiresAt && ms(b.expiresAt) - now < 2 * 3600e3).forEach(b => ds.push(viec('het', `Lô ${b.batchCode || ''} ${b.prepName || ''} ${ms(b.expiresAt) <= now ? 'đã hết hạn' : 'sắp hết hạn'}`, `Hạn ${gio(b.expiresAt)} · còn ${so(b.qtyRemaining)} ${b.unit || ''}`, [['Mở lô', `xlMoLo(${q(b.id)})`]])));
    D.tem.filter(c => c.expiresAt && ms(c.expiresAt) <= now).forEach(c => ds.push(viec('het', `Tem ${c.code || ''} ${c.itemName || ''} mở quá hạn`, `Hạn ${gio(c.expiresAt)}`, [['Mở tem', `xlMoTem(${q(c.id)})`]])));
    const trongPhieu = new Set(D.kk.flatMap(c => c.lostReportCodes || []));
    D.kk.slice().sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt))).forEach(c => {
      const it = c.items || [], lech = it.filter(x => Math.abs(Number(x.varianceBase) || 0) > 1e-9).length + (c.lostReportCodes || []).length;
      ds.push(viec('kk', `Kiểm kho ${gio(c.createdAt)}`, `${c.countedBy || ''} gửi · ${it.length} món, lệch ${lech}`, [['Xem & duyệt', `ghi(()=>xlKiemKho(${q(c.id)}))`]]));
    });
    D.mat.filter(r => !trongPhieu.has(r.code)).forEach(r => ds.push(viec('kk', `Báo mất tem ${r.code || ''}`, `${r.reportedBy || ''} báo ${gio(r.createdAt)} · ${r.itemName || item(r.itemId)?.name || ''}`,
      [...(r.xuLy ? [] : [['Từ chối', `ghi(()=>xlMat(${q(r.id)},false))`]]), ['Duyệt', `ghi(()=>xlMat(${q(r.id)},true))`]])));
    const theoMon = {};
    D.lech.filter(lechMo).forEach(r => { (theoMon[r.itemId] = theoMon[r.itemId] || []).push(r); });
    Object.entries(theoMon).forEach(([id, rs]) => {
      const tong = rs.reduce((s, r) => s + lechCon(r), 0), m = item(id) || prep(id);
      const chiSoat = rs.every(r => !Number(r.qty));        // mất hồ sơ / thiếu hạn: không có số lệch, chỉ nhờ kiểm lại
      ds.push(viec('tem', chiSoat ? `${m?.name || rs[0].itemName || id}: cần kiểm lại tem / lô` : `${m?.name || rs[0].itemName || id}: ${tong > 0 ? '+' : ''}${so(tong)} ${m?.unit || rs[0].unit || ''} không gắn được tem`, `Sổ lệch · ${rs.length} khoản trong 7 ngày`,
        [['Mở sổ', `xlSoLech(${q(id)})`], ...(item(id) && isTemTrackedItem(item(id)) ? [['Tính lại theo tem', `ghi(()=>xlTinhLai(${q(id)}))`]] : [])]));
    });
    D.ly.forEach(a => ds.push(viec('vu', `Lệch ${a.itemName}: ${a.variance > 0 ? '+' : ''}${so(a.variance)} ${a.unit || ''}`,
      `${a.luot === 'giao' ? 'Giao két' : a.luot === 'mo' ? 'Đầu ca' : 'Đóng ngày'} ${gio(a.createdAt)} · đếm: ${a.staffName || ''}${a.chiuTrach ? ' · tính cho ' + a.chiuTrach : ''}`,
      [['Đã xem', `ghi(()=>xlLyXem(${q(a.id)}))`]])));
    D.nhan.forEach(a => ds.push(viec('vu', a.title || 'Tự nhận bàn giao', `${a.businessDate || ''} · ${a.message || ''}`, [['Đã xem', `ghi(()=>xlLyXem(${q(a.id)}))`]])));
    D.doi.forEach(a => ds.push(viec('vu', a.title || 'Quầy cần đối chiếu', a.message || '', [['Đã xem', `ghi(()=>xlLyXem(${q(a.id)}))`]])));
    D.giao.forEach(c => ds.push(viec('giao', `Chưa có người nhận: ${c.title || ''}`, c.reason || '', [['Phân công', 'xlPhanCong()']])));
    D.vu.forEach(c => ds.push(viec('vu', `Vụ lệch: ${c.prepName || ''} ${c.variance > 0 ? '+' : ''}${so(c.variance)} ${c.unit || ''}`, `${c.businessDate || ''} · ${c.status === 'contested' ? 'bị phản đối' : 'tranh chấp'}${c.countedBy?.name ? ' · đếm: ' + c.countedBy.name : ''}`,
      [...(c.status === 'contested' ? [['Giữ', `ghi(()=>xlGiu(${q(c.id)}))`]] : []), ['Phân lại', `ghi(()=>xlPhanLai(${q(c.id)}))`], ['Xem bằng chứng', `xlBangChung(${q(c.id)})`]])));
    D.am.slice().sort((a, b) => String(b.businessDate).localeCompare(String(a.businessDate))).forEach(r => {
      const u = r.unit || '', nlThang = r.sourceKind === 'item', bu = dsBu(r);
      const mo2 = nlThang ? `bán ${so(r.shortageQty)} ${u} lúc không có tem mở` : `lô mới thiếu ${so(r.newLotShortfall)} · còn lại ${so(r.remainder)} ${u}`;
      ds.push(viec('am', `${r.prepName || ''} ${nlThang ? 'hụt' : 'âm'} ${so(r.shortageQty)} ${u}`,
        `${r.businessDate || ''} · ${mo2}${bu.length ? ' · báo bù bằng ' + bu.map(x => `${x.prepName || ''} ${so(x.expectedQty)} ${x.unit || ''}`).join(', ') : ''}`,
        r.status === 'substitution_pending' && bu.length
          ? [['Không phải bù', `ghi(()=>xlAmBo(${q(r.id)}))`], ['Xác nhận bù', `ghi(()=>xlAmNhan(${q(r.id)}))`]]
          : [['Đã xem', `ghi(()=>xlAmBo(${q(r.id)}))`], ['Xử lý tay', `ghi(()=>xlAmTay(${q(r.id)}))`]]));
    });
    D.me.slice().sort((a, b) => String(b.finishedAt).localeCompare(String(a.finishedAt))).forEach(b => {
      const pct = Number(b.yieldVariancePct), u = b.unit || prep(b.prepId)?.unit || '';
      ds.push(viec('lo', `Lô ${b.batchCode || ''} ${b.prepName || ''} lệch ${pct > 0 ? '+' : ''}${so(pct)}%`,
        `Công thức ${so(b.declaredYieldTotal)} ${u}, mẻ ra ${so(b.qtyInitial)} ${u}${b.totalInputCost ? ' · giá vốn ' + tien(b.totalInputCost) : ''} · ${gio(b.finishedAt)}`, [['Mở lô', `xlMoLo(${q(b.id)})`]]));
    });
    D.dm.forEach(g => ds.push(viec('dm', `${g.nhan || ''}: ${g.tenNguyenLieu || ''} ${so(g.giaTriGoc)} → ${so(g.giaTriDeXuat)} ${g.donVi || ''}`,
      `Theo ${g.soKy || 0} kỳ đếm${g.kyTu ? ' · ' + g.kyTu + ' → ' + (g.kyDen || '') : ''}`, [['Từ chối', `ghi(()=>xlDmBo(${q(g.id)}))`], ['Áp dụng', `ghi(()=>xlDmNhan(${q(g.id)}))`]])));
    D.e2.forEach(c => ds.push(viec('e2', `Engine 2: ${c.itemName || c.itemId || ''} ${so(c.quantity)} ${c.unit || ''}`,
      `${gio(c.updatedAt)} · ${trangE2(c)}${c.amount != null ? ' · ' + tien(c.amount) : ''}`, [['Xem căn cứ', `xlE2(${q(c.id)})`]])));
    return ds;
  }
  // Số trên tab: vỏ đếm VIEC.length.
  function demLai() { VIEC = new Array(dsViec().length); }
  const dsBu = r => r.substitutions || (r.substitution ? [r.substitution] : []);
  const trangE2 = c => c.mode === 'shadow' ? 'đề xuất đối chiếu' : c.decisionMode === 'manual' ? 'giữ quyết định tay' : c.amount == null ? 'đã chia lượng, chờ giá' : 'đã phân bổ';

  const NHOM = [['het', 'canh', 'Thiếu hàng & sắp hết hạn', 'Lấy từ tồn, tem và lô'], ['kk', 'clip', 'Chờ duyệt', 'Phiếu kiểm kho, báo mất tem'], ['tem', 'tem', 'Lệch tem', 'Khoản chưa gắn được vào tem'], ['vu', 'nguoi', 'Vụ lệch', 'Tranh chấp hoặc bị phản đối, 14 ngày'], ['giao', 'nguoi', 'Việc chưa có người nhận', 'Người phụ trách và dự phòng không trong ca'], ['am', 'lua', 'BTP âm', 'Kiểm tra món bù, ghi đúng giá vốn'], ['lo', 'so', 'Lệch theo lô', 'Mẻ ra lệch công thức, 7 ngày'], ['dm', 'but', 'Lệch định mức', 'Duyệt mới đổi công thức'], ['e2', 'may', 'Kết quả cân tự động', 'Engine 2, 7 ngày']];
  root.xlLyXem = async id => { try { await coll('alerts_gieogieo').doc(id).update({ status: 'seen', seenAt: new Date().toISOString() }); } catch (e) { loi(e); } };
  root.canXuLyThat = function () {
    const ds = dsViec(); VIEC = new Array(ds.length);
    const dong = v => `<div class="dong">${esc(v.t)}<small>${esc(v.p)}</small><div class="nutr">${v.nut.map(([t, bam], j) => `<button class="nut nho ${j === v.nut.length - 1 ? '' : 'trang'}" onclick="${bam}">${t}</button>`).join('')}</div></div>`;
    const nhom = NHOM.map(([n, i, t, p]) => { const x = ds.filter(v => v.n === n); return x.length ? theGap('v_' + n, i, t, p, x.map(dong).join(''), x.length) : ''; }).join('');
    return (nhom ? `<div class="luoi2">${nhom}</div>` : '<div class="the"><div class="trong">Không có việc cần xử lý.</div></div>')
      + '<button class="nut trang rong" style="margin-top:12px" onclick="ghi(()=>xlBuCauHinh())">Loại được bù khi hết</button>'
      + '<button class="nut trang rong" style="margin-top:8px" onclick="ghi(()=>xlTinhDm(60))">Tính đề xuất định mức từ các lần đếm</button>';
  };
  root.xlDatHang = () => { poTab = 'don'; di('po'); };
  root.xlPhanCong = () => { caiTab = 'td'; di('cai'); };
  root.xlMoLo = id => { khoTab = 'tra'; traTab = 'lo'; loLoc = (D.lo.some(b => b.id === id)) ? 'dang' : 'nay'; ve(); xlDoi(() => root.moLo(id), () => N.du.traCuu.lo.some(b => b.id === id)); };
  root.xlMoTem = id => { khoTab = 'tra'; traTab = 'tem'; temLoc = 'han'; ve(); xlDoi(() => root.moMa(id), () => N.du.traCuu.mo.some(c => c.id === id)); };
  // Tab Tra cứu đọc dữ liệu khi mở lần đầu — đợi có rồi mới mở chi tiết.
  const xlDoi = (lam, co, lan = 40) => { if (co()) lam(); else if (lan) setTimeout(() => xlDoi(lam, co, lan - 1), 150); };

  // ── Chờ duyệt ───────────────────────────────────────────────────────────
  root.xlKiemKho = function (id) {
    const c = D.kk.find(x => x.id === id), it = c.items || [];
    const dong = it.map(x => { const lech = Math.abs(Number(x.varianceBase) || 0) > 1e-9, u = x.unit || item(x.itemId)?.unit || '';
      return hang(esc(x.itemName || item(x.itemId)?.name || ''), x.countMode === 'unit' ? 'đếm theo mã' : 'Sổ ' + so(x.expectedBase) + ' ' + esc(u), lech ? `<em class="am">${so(x.countedBase)} ${esc(u)}</em>` : `<b>${so(x.countedBase)} ${esc(u)}</b>`); }).join('');
    mo('Kiểm kho ' + gio(c.createdAt), `<div class="goi">${esc(c.countedBy || '')} gửi. Duyệt thì tồn đổi theo số đếm; phiếu chờ không sửa tồn.</div>${dong}${(c.lostReportCodes || []).length ? `<div class="goi">Mã báo mất trong lượt này: ${c.lostReportCodes.map(esc).join(', ')}</div>` : ''}
      <div class="nutr">${c.xuLy?.kieu === 'duyet' ? '' : `<button class="nut trang" id="kk-bo" onclick="xlDuyetKk(${q(id)},false)">Từ chối</button>`}<button class="nut" id="kk-ok" onclick="xlDuyetKk(${q(id)},true)">Duyệt phiếu</button></div>`);
  };
  let dang = false;
  root.xlDuyetKk = async function (id, duyet) {
    if (dang) return;
    dang = true; ['kk-bo', 'kk-ok'].forEach(k => { if ($(k)) $(k).disabled = true; });
    try {
      if (duyet) await approveStockCount(id, ''); else await rejectStockCount(id, '');
      logAudit(duyet ? 'approve' : 'reject', 'stock_count', id, {});
      dong(); toast(duyet ? 'Đã duyệt kiểm kho' : 'Đã từ chối phiếu');
    } catch (e) { loi(e); }
    finally { dang = false; }
  };
  root.xlMat = function (id, duyet) {
    const r = D.mat.find(x => x.id === id);
    hoi(duyet ? 'Duyệt báo mất?' : 'Từ chối báo mất?', `${esc(r.code || '')} · ${esc(r.itemName || item(r.itemId)?.name || '')}. ${duyet ? 'Mã chuyển sang «báo mất», tồn giảm đúng phần còn của mã.' : 'Mã giữ nguyên, tồn không đổi.'}`, duyet ? 'Duyệt' : 'Từ chối', async () => {
      try {
        if (duyet) {
          const kq = await N.U.lifecycle.approveLostReports(r.itemId, '', [r.code]);
          if (!kq.duyet) throw new Error('Phiếu này đã được xử lý ở máy khác.');
        } else {
          const ref = root.fstore.collection('stock_lost_reports_gieogieo').doc(id);
          await root.fstore.runTransaction(async t => { const d = await t.get(ref);
            if (!d.exists || d.data().status !== 'pending_review') throw new Error('Phiếu này đã được xử lý ở máy khác.');
            if (d.data().xuLy) throw new Error('Phiếu đang được duyệt — chỉ bấm Duyệt để làm nốt được.');
            t.update(ref, { status: 'rejected', reviewedAt: vnDate().toISOString(), reviewNote: 'Quản lý từ chối' }); });
        }
        logAudit(duyet ? 'approve' : 'reject', 'lost_report', id, { code: r.code });
        toast(duyet ? 'Đã duyệt báo mất' : 'Đã từ chối');
      } catch (e) { loi(e); }
    }, duyet);
  };

  // ── Lệch tem ────────────────────────────────────────────────────────────
  root.xlSoLech = function (id) {
    const rs = D.lech.filter(r => r.itemId === id).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    // «Đã kiểm» chỉ cho dòng nhờ kiểm lại (không có số lệch): dòng có số thì tem mở sau còn gánh, không đóng tay.
    const dong = r => { const con = lechMo(r) ? lechCon(r) : Number(r.qty) || 0;
      return hang(esc(r.note || r.kind || ''), `${gio(r.createdAt)}${r.staff ? ' · ' + esc(r.staff) : ''}${lechMo(r) && r.absorbedQty ? ' · đã bù ' + so(r.absorbedQty) : ''}`,
        lechMo(r) && !Number(r.qty) ? `<button class="nut nho" onclick="ghi(()=>xlDaKiem(${q(r.id)},${q(id)}))">Đã kiểm</button>` : `<b>${con > 0 ? '+' : ''}${so(con)} ${esc(r.unit || '')}</b>`); };
    const cho = rs.filter(lechMo), xong = rs.filter(r => !lechMo(r));
    mo('Sổ lệch · ' + (item(id)?.name || rs[0]?.itemName || ''), cho.map(dong).join('') + (xong.length ? '<div class="goi">Đã xử lý</div>' + xong.map(dong).join('') : '')
      + '<div class="goi">Tồn món có tem = tổng các mã; khoản ở đây không đổi tồn.</div>', 'rong');
  };
  root.xlDaKiem = async function (id, mon) {
    try {
      await N.U.anomaly.resolve(id, { status: 'resolved', resolution: 'da_kiem', resolvedAt: new Date().toISOString(), resolvedBy: 'management' });
      logAudit('update', 'stock_anomaly', id, { resolution: 'da_kiem' });
      toast('Đã đánh dấu đã kiểm');
      const r = D.lech.find(x => x.id === id); if (r) r.status = 'resolved';
      if (D.lech.some(x => x.itemId === mon && lechMo(x))) xlSoLech(mon); else dong();
    } catch (e) { loi(e); }
  };
  root.xlTinhLai = async function (id) {
    try {
      const v = await N.U.stock.recompute(id);
      if (v === null || v === undefined) throw new Error('Không tính lại được tồn theo mã');
      memoDropItems();
      toast(`Tồn theo mã: ${so(v)} ${item(id)?.unit || ''}`);
    } catch (e) { loi(e); }
  };

  // ── Vụ lệch ─────────────────────────────────────────────────────────────
  root.xlBangChung = function (id) {
    const c = D.vu.find(x => x.id === id), u = c.unit || '';
    mo('Bằng chứng', `<div class="dong" style="margin-top:12px">${esc(c.prepName || '')}<small>${esc(c.businessDate || '')} · lệch ${so(c.variance)} ${esc(u)}${c.value ? ' · ' + tien(Math.abs(c.value)) : ''}</small></div>
      ${c.interval?.from ? hang('Khoảng đo', `${gio(c.interval.from)} → ${gio(c.interval.to)}`) : hang('Chưa có mốc đếm trước', '')}
      ${hang('Bán theo sổ', `${c.usageEvents || 0} lượt`, `<b>${so(c.usageTotal)} ${esc(u)}</b>`)}
      ${(c.allocations || []).map(a => hang(esc(a.employeeName || ''), 'được quy', `<b>${so((a.share || 0) * 100)}%</b>`)).join('')}
      ${c.contest ? `<div class="goi">${esc(c.contest.by || '')} phản đối: ${esc(c.contest.reason || '')}</div>` : ''}<div class="goi">Người phát hiện không mặc định là người gây lệch.</div>`);
  };
  root.xlGiu = async function (id) {
    try { await N.U.duty.keep(id, { by: { name: 'Quản lý' }, reason: 'giữ nguyên sau khi xem phản đối' }); logAudit('update', 'duty_case', id, { keep: true }); toast('Đã giữ nguyên'); }
    catch (e) { loi(e); }
  };
  root.xlPhanLai = function (id) {
    const c = D.vu.find(x => x.id === id), cu = {};
    (c.allocations || []).forEach(a => { cu[a.employeeId] = Math.round((a.share || 0) * 100); });
    mo('Phân lại · ' + (c.prepName || ''), `<div class="goi">Tổng tối đa 100%. Phần không chia hết để «chưa quy».</div>
      <div class="luoi-o">${D.nv.map(e => truong(esc(e.fullName || '') + ' (%)', `<input id="pl-${esc(e.id)}" type="number" inputmode="numeric" value="${cu[e.id] || ''}">`)).join('') || '<div class="trong">Chưa có nhân viên nào.</div>'}</div>
      ${truong('Lý do (bắt buộc)', '<input id="pl-ly">')}<button class="nut rong" id="pl-luu" style="margin-top:14px" onclick="xlLuuPhan(${q(id)},'manual')">Lưu</button>
      <div class="nutr"><button class="nut trang" onclick="xlLuuPhan(${q(id)},'recipe')">Là lỗi định mức</button><button class="nut trang" onclick="xlLuuPhan(${q(id)},'waived')">Miễn</button></div>`);
  };
  root.xlLuuPhan = async function (id, kind) {
    const ly = $('pl-ly').value.trim();
    const shares = D.nv.map(e => ({ employeeId: e.id, employeeName: e.fullName || '', share: (Number($('pl-' + e.id)?.value) || 0) / 100 })).filter(x => x.share > 0);
    if (kind === 'manual' && !shares.length) return toast('Chọn ít nhất một người');
    if (kind === 'manual' && shares.reduce((s, x) => s + x.share, 0) > 1.0001) return toast('Tổng tỉ lệ vượt 100%');
    if (!ly) return toast('Nhập lý do');
    if (dang) return;
    dang = true;
    try {
      await N.U.duty.reassign(id, kind === 'manual' ? { kind, shares, reason: ly, by: { name: 'Quản lý' } } : { kind, reason: ly, by: { name: 'Quản lý' } });
      logAudit('update', 'duty_case', id, { kind, reason: ly });
      dong(); toast('Đã ghi nhận');
    } catch (e) { loi(e); }
    finally { dang = false; }
  };
  // ── BTP âm (như btpAmConfirm / btpAmManual / btpAmDismiss của app cũ) ─────
  const PB = () => coll('prep_shortage_recons_gieogieo');
  const chuSo = (kind, id) => (kind === 'item' ? item(id) : prep(id));
  const dsLoaiBu = boId => [`<optgroup label="Bán thành phẩm">${root.PREP_ITEMS.filter(p => p.active !== false && p.id !== boId).map(p => `<option value="prep:${esc(p.id)}">${esc(p.name || '')}</option>`).join('')}</optgroup>`,
    `<optgroup label="Nguyên liệu dùng thẳng">${root.INVENTORY_ITEMS.filter(i => i.stockManaged !== false && i.active !== false && i.id !== boId).map(i => `<option value="item:${esc(i.id)}">${esc(i.name || '')}</option>`).join('')}</optgroup>`].join('');
  async function docBu(id) {
    const d = await PB().doc(id).get();
    if (!d.exists) throw new Error('Khoản này không còn');
    const r = { id, ...d.data() };
    if (r.status !== 'substitution_pending' && r.status !== 'unexplained') throw new Error('Khoản này đã được xử lý ở máy khác.');
    return r;
  }
  // Giá vốn ngày đó += lượng loại thay × giá − lượng gốc × giá gốc. Loại thay là BTP thì phần hụt của nó ở lần cân cuối
  // ca không còn là hao hụt; nguồn là nguyên liệu dùng thẳng thì các dòng Sổ lệch trong ngày được đánh dấu đã giải thích.
  async function apDungBu(r, subs) {
    const now = vnDate().toISOString(), costA = Number(r.costPerUnit) || 0;
    let covered = 0, costB = 0;
    subs.forEach(x => { costB += (Number(x.expectedQty) || 0) * (Number(x.costPerUnit) || 0);
      covered += Number(x.coversQty) > 0 ? Number(x.coversQty) : (Number(x.expectedQty) || 0) / (Number(x.ratio) || 1); });
    covered = Math.min(covered, Number(r.remainder) || 0);
    const cogsDelta = Math.round(costB - covered * costA);
    for (const sub of subs.filter(x => (x.kind || 'prep') === 'prep')) {
      const kq = await coll('prep_transactions_gieogieo').where('prepId', '==', sub.id || sub.prepId).where('businessDate', '==', r.businessDate).get();
      const hit = kq.docs.find(d => d.data().type === 'ADJUSTMENT' && d.data().fromPrepCount && Number(d.data().qty) < 0);
      // Đã ghi bù cho đúng khoản này ở lượt trước (bấm lại sau lỗi) thì không cộng thêm.
      if (hit && hit.data().substitutionReconId !== r.id) {
        const subQty = Math.min(Math.abs(Number(hit.data().qty)), (Number(hit.data().substitutionQty) || 0) + (Number(sub.expectedQty) || 0));
        await N.U.ledger.annotate(hit.id, { substitutionQty: subQty, substitutionReconId: r.id, substitutionFor: r.prepId }, { kind: 'prep' });
      }
    }
    if (r.sourceKind === 'item') {
      let ids = r.anomalyIds || [];
      if (!ids.length) {
        const kq = await coll(N.U.consts.STOCK_ANOMALY_COLL).where('itemId', '==', r.prepId).where('businessDate', '==', r.businessDate).get();
        ids = kq.docs.filter(d => d.data().status === 'open' && Number(d.data().qty) < 0).map(d => d.id);
      }
      await Promise.all(ids.map(x => N.U.anomaly.resolve(x, { status: 'explained_substitution', reconId: r.id }).catch(() => {})));
    }
    await PB().doc(r.id).update({ status: 'substitution_confirmed', substitutions: subs, cogsDelta, confirmedAt: now, confirmedBy: 'management' });
    logAudit('confirm', 'prep_shortage_recon', r.id, { substitutes: subs.map(x => (x.kind || 'prep') + ':' + (x.id || x.prepId)), cogsDelta });
    toast(`Đã xác nhận bù, giá vốn ngày ${r.businessDate} ${cogsDelta > 0 ? '+' : ''}${tien(cogsDelta)}`);
  }
  async function lamBu(lam) {
    if (dang) return;
    dang = true;
    try { await lam(); }
    catch (e) { loi(e); }
    finally { dang = false; }
  }
  root.xlAmNhan = function (id) {
    const r = D.am.find(x => x.id === id), subs = dsBu(r);
    hoi('Xác nhận đã bù?', `${esc(r.prepName || '')} được bù bằng ${subs.map(x => `${esc(x.prepName || '')} ${so(x.expectedQty)} ${esc(x.unit || '')}`).join(', ')}. Giá vốn ngày ${esc(r.businessDate || '')} được tính lại.`, 'Xác nhận',
      () => lamBu(async () => { const moi = await docBu(id); if (!dsBu(moi).length) throw new Error('Khoản này không còn chờ xác nhận'); await apDungBu(moi, dsBu(moi)); }));
  };
  root.xlAmBo = id => lamBu(async () => { await docBu(id); await PB().doc(id).update({ status: 'dismissed', dismissedAt: vnDate().toISOString() }); toast('Đã đánh dấu đã xem'); });
  root.xlAmTay = function (id) {
    const r = D.am.find(x => x.id === id);
    mo('Đã bù bằng gì? · ' + (r.prepName || ''), `<div class="goi">Chọn ở đây chỉ tính lại giá vốn, không trừ tem.</div>
      ${truong('Loại đã dùng bù', `<select id="bu-loai"><option value="">Chọn…</option>${dsLoaiBu(r.prepId)}</select>`)}
      ${truong('Lượng đã dùng (theo đơn vị của loại bù)', '<input id="bu-so" type="number" inputmode="decimal">')}
      <button class="nut rong" style="margin-top:14px" onclick="xlLuuAmTay(${q(id)})">Ghi nhận</button>`);
  };
  root.xlLuuAmTay = function (id) {
    const v = $('bu-loai').value, qty = Number($('bu-so').value) || 0;
    if (!v || !(qty > 0)) return toast('Chọn loại đã bù và nhập lượng');
    const [kind, subId] = v.split(':');
    return lamBu(async () => {
      const r = await docBu(id), b = chuSo(kind, subId) || {};
      await ensurePriceHistory();
      const cost = kind === 'item' ? (itemCostOn(subId, r.businessDate) || Number(b.costPerUnit) || 0) : (Number(b.costPerUnit) || 0);
      await apDungBu(r, [{ kind, id: subId, prepId: subId, prepName: b.name || '', unit: b.unit || '', ratio: Number(r.remainder) > 0 ? qty / Number(r.remainder) : 1,
        coversQty: Number(r.remainder) || 0, expectedQty: qty, observedShortQty: null, costPerUnit: cost, manual: true }]);
      dong();
    });
  };

  // Loại được bù khi hết: ghi `substitutes` trên bán thành phẩm / nguyên liệu, máy quầy đọc để hỏi nhân viên.
  const buNorm = x => ({ kind: x.kind === 'item' ? 'item' : 'prep', id: x.id || x.prepId, ratio: Number(x.ratio) > 0 ? Number(x.ratio) : 1 });
  const dsCoBu = () => root.PREP_ITEMS.filter(p => p.active !== false).map(p => ['prep', p]).concat(root.INVENTORY_ITEMS.filter(i => (i.substitutes || []).length).map(i => ['item', i]));
  root.xlBuCauHinh = function () {
    const dongBu = ([kind, o]) => `<div class="hang"><span class="chu">${esc(o.name || '')}<small>${(o.substitutes || []).map(buNorm).map(x => esc((chuSo(x.kind, x.id) || {}).name || x.id) + ' ×' + so(x.ratio)).join(', ') || 'Chưa khai'}</small></span>
      <button class="nut nho trang" onclick="xlBuSua('${kind}',${q(o.id)})">Sửa</button></div>`;
    mo('Loại được bù khi hết', `<div class="goi">Hết một loại thì được dùng loại nào thay. Máy quầy hỏi nhân viên theo danh sách này khi đếm cuối ca.</div>${dsCoBu().map(dongBu).join('') || '<div class="trong">Chưa có bán thành phẩm nào.</div>'}
      ${truong('Thêm nguyên liệu dùng thẳng làm topping', `<select onchange="if(this.value)xlBuSua('item',this.value)"><option value="">Chọn…</option>${root.INVENTORY_ITEMS.filter(i => i.active !== false && i.stockManaged !== false && !(i.substitutes || []).length).map(i => `<option value="${esc(i.id)}">${esc(i.name || '')}</option>`).join('')}</select>`)}`, 'rong');
  };
  root.xlBuSua = function (kind, id, tam) {
    const o = chuSo(kind, id); if (!o) return;
    const ds = tam || (o.substitutes || []).map(buNorm);
    mo('Được bù bằng · ' + (o.name || ''), `${ds.map((x, i) => `<div class="hang"><span class="chu">${esc((chuSo(x.kind, x.id) || {}).name || x.id)}<small>Hệ số ×${so(x.ratio)}</small></span><button class="nut nho trang" onclick="xlBuLuu('${kind}',${q(id)},${i})">Bỏ</button></div>`).join('') || '<div class="trong">Chưa khai loại nào.</div>'}
      <div class="luoi-o">${truong('Thêm loại được bù', `<select id="bu-them"><option value="">Chọn…</option>${dsLoaiBu(id)}</select>`)}${truong('Hệ số (1 = bằng nhau)', '<input id="bu-he" type="number" inputmode="decimal" value="1">')}</div>
      <div class="nutr"><button class="nut trang" onclick="xlBuCauHinh()">Quay lại</button><button class="nut" onclick="xlBuLuu('${kind}',${q(id)})">Thêm</button></div>`);
  };
  root.xlBuLuu = function (kind, id, boThu) {
    const o = chuSo(kind, id); if (!o) return;
    let ds = (o.substitutes || []).map(buNorm);
    if (boThu === undefined) {
      const v = $('bu-them').value, he = Number($('bu-he').value) || 1;
      if (!v) return toast('Chọn loại được bù');
      const [k2, i2] = v.split(':');
      ds = ds.filter(x => !(x.kind === k2 && x.id === i2)).concat([{ kind: k2, id: i2, ratio: he }]);
    } else ds = ds.filter((_, i) => i !== boThu);
    return lamBu(async () => {
      await coll(kind === 'item' ? 'inventory_items_gieogieo' : 'prep_items_gieogieo').doc(id).update({ substitutes: ds, updatedAt: vnDate().toISOString() });
      if (kind === 'item') memoDropItems(); else memoDropPreps();
      o.substitutes = ds; toast('Đã lưu'); root.xlBuSua(kind, id, ds);
    });
  };

  // ── Đề xuất định mức (như thApDung của app cũ) ───────────────────────────
  const DX = () => coll('recipe_suggestions_gieogieo');
  async function apDungDinhMuc(g) {
    if (g.scope === 'recipe') {
      const d = await coll('recipes_gieogieo').doc(g.targetKey).get(), sizes = d.exists ? JSON.parse(JSON.stringify(d.data().sizes || {})) : null;
      const row = sizes && sizes[g.size] && sizes[g.size][g.idx];
      if (!row) throw new Error('Công thức đã đổi cấu trúc — không tìm thấy dòng cần sửa');
      if (row.itemId !== g.itemId) throw new Error('Dòng này giờ là nguyên liệu khác — không áp dụng để tránh sửa nhầm');
      const cu = Number(row.qty) || 0; row.qty = g.giaTriDeXuat;
      await saveRecipe(g.targetKey, sizes);
      return cu;
    }
    if (g.scope === 'prep') {
      root.PREP_ITEMS = await loadPrepItems();
      const p = prep(g.targetKey); if (!p) throw new Error('Không còn bán thành phẩm này');
      const inputs = JSON.parse(JSON.stringify(p.batchInputs || []));
      if (!inputs[g.idx] || inputs[g.idx].itemId !== g.itemId) throw new Error('Công thức mẻ đã đổi — không tìm thấy đúng dòng');
      const cu = Number(inputs[g.idx].qty) || 0; inputs[g.idx].qty = g.giaTriDeXuat;
      const c = computePrepCost(inputs, prepEffectiveYield(p));
      await updatePrepItem(p.id, { batchInputs: inputs, costPerUnit: c.costPerUnit, totalInputCost: c.totalInputCost });
      return cu;
    }
    if (g.scope === 'topping') {
      const d = await coll('topping_recipes_gieogieo').doc(g.targetKey).get();
      if (!d.exists) throw new Error('Không còn cấu hình giá vốn của topping này');
      const rec = d.data(), inputs = JSON.parse(JSON.stringify(rec.batchInputs || []));
      if (!inputs[g.idx] || inputs[g.idx].itemId !== g.itemId) throw new Error('Công thức mẻ topping đã đổi — không tìm thấy đúng dòng');
      const cu = Number(inputs[g.idx].qty) || 0; inputs[g.idx].qty = g.giaTriDeXuat;
      const c = computeToppingCost(inputs, rec.batchYield, rec.yieldMode, rec.qtyPerServing);
      await saveToppingRecipe(g.targetKey, { ...rec, batchInputs: inputs, costPerBatchUnit: c.costPerBatchUnit, costPerServing: c.costPerServing, totalInputCost: c.totalInputCost });
      return cu;
    }
    throw new Error('Loại đề xuất không hợp lệ: ' + g.scope);
  }
  root.xlDmNhan = function (id) {
    const g = D.dm.find(x => x.id === id);
    hoi('Áp dụng đề xuất?', `${esc(g.nhan || '')}<br>${esc(g.tenNguyenLieu || '')}: ${so(g.giaTriGoc)} → ${so(g.giaTriDeXuat)} ${esc(g.donVi || '')}. Công thức được ghi đè, giá trị cũ vẫn lưu lại.`, 'Áp dụng', () => lamBu(async () => {
      const d = await DX().doc(id).get();
      if (!d.exists || d.data().trangThai !== 'de_xuat') throw new Error('Đề xuất này đã được xử lý ở máy khác.');
      const cu = await apDungDinhMuc({ id, ...d.data() });
      await DX().doc(id).update({ trangThai: 'da_ap_dung', apDungLuc: vnDate().toISOString(), giaTriTruocKhiApDung: cu });
      logAudit('update', 'recipe_suggestion', id, { scope: g.scope, targetKey: g.targetKey, tu: cu, den: g.giaTriDeXuat });
      toast('Đã áp dụng, giá trị cũ ' + so(cu) + ' đã được lưu lại');
    }));
  };
  root.xlDmBo = id => lamBu(async () => { await DX().doc(id).update({ trangThai: 'tu_choi', tuChoiLuc: vnDate().toISOString() }); toast('Đã bỏ qua đề xuất'); });

  // Đề xuất định mức: cùng phép đối chiếu hai lần đếm của app cũ (thDoiChieu, ql_xuat_goc), lượng bán lấy thêm từ bill.
  let DC = null, lanDc = 0;
  root.xlTinhDm = async function (ngay) {
    const lan = ++lanDc, tieu = 'Lệch so với định mức';
    mo(tieu, '<div class="trong">Đang đọc sổ kho, phiếu kiểm và bill…</div>', 'rong');
    try {
      const tu = lui(ngay - 1), den = lui(0);
      const du = await thLoadDuLieu(tu, den);
      const co = new Set(du.txs.map(t => t.id));
      du.txs = du.txs.concat((await N.U.sale.rows({ kind: 'nl', days: root._expDateList(tu, den) })).filter(t => !co.has(t.id)));
      const kq = thDoiChieu({ items: du.items, txs: du.txs, counts: du.counts, tuKey: tu, denKey: den });
      DC = { ngay, tu, den, rows: kq.rows, cho: du.counts.filter(c => c.status === 'pending_review').length };
    } catch (e) { return loi(e); }
    if (lan !== lanDc || $('pp-tieu').textContent !== tieu) return;
    const co = DC.rows.filter(r => r.duLieuDu && r.heSoTrungVi != null);
    mo(tieu, `<div class="chip">${[30, 60, 90].map(n => `<button class="${n === ngay ? 'on' : ''}" onclick="xlTinhDm(${n})">${n} ngày</button>`).join('')}</div>
      <div class="goi">Cần ít nhất hai lần đếm đã duyệt của cùng một nguyên liệu.${DC.cho ? ` Đang có ${DC.cho} phiếu chờ duyệt, duyệt trước thì số mới đủ.` : ''}</div>
      ${co.map(r => hang(esc(r.ten), esc(`thực tế bằng ${so(r.heSoTrungVi)} lần định mức · ${r.soKy} kỳ · ${r.tinCay.nhan}${r.tienLech ? ' · lệch ' + tien(Math.round(r.tienLech)) : ''}`), '<span class="sl">Chọn</span>', `xlDmChon(${q(r.itemId)})`)).join('')
        || '<div class="trong">Chưa nguyên liệu nào đủ hai lần đếm trong khoảng này.</div>'}`, 'rong');
  };
  // Nguyên liệu nằm ở công thức nào (món, mẻ chế biến, mẻ topping).
  async function noiDung(itemId) {
    const [ct, tp] = await Promise.all([coll('recipes_gieogieo').get(), coll('topping_recipes_gieogieo').get()]);
    const tenMon = k => { const id = k.replace(/^togo:/, ''), m = N.du.mon || {}; return (m.togo?.[id] || m.menu?.[id] || {}).name || id; };
    const ra = [];
    ct.forEach(d => Object.entries(d.data().sizes || {}).forEach(([size, rows]) => (rows || []).forEach((row, idx) => {
      if (row && row.refType !== 'prep' && row.refType !== 'topping' && row.itemId === itemId) ra.push({ scope: 'recipe', targetKey: d.id, size, idx, qty: Number(row.qty) || 0, nhan: `Định mức món · ${tenMon(d.id)} · size ${size}` }); })));
    root.PREP_ITEMS.forEach(p => (p.batchInputs || []).forEach((row, idx) => {
      if (row && row.itemId === itemId) ra.push({ scope: 'prep', targetKey: p.id, size: null, idx, qty: Number(row.qty) || 0, nhan: 'Mẻ chế biến · ' + (p.name || p.code || p.id) }); }));
    tp.forEach(d => (d.data().batchInputs || []).forEach((row, idx) => {
      if (row && row.refType !== 'prep' && row.itemId === itemId) ra.push({ scope: 'topping', targetKey: d.id, size: null, idx, qty: Number(row.qty) || 0, nhan: 'Mẻ topping · ' + (N.du.mon?.top?.[d.id]?.name || d.id) }); }));
    return ra;
  }
  let dmNoi = [];
  root.xlDmChon = async function (itemId) {
    const r = DC.rows.find(x => x.itemId === itemId);
    let noi;
    try { noi = await noiDung(itemId); } catch (e) { return loi(e); }
    dmNoi = noi;
    const dx = n => Math.round(n.qty * r.heSoTrungVi * 1000) / 1000;
    mo('Tạo đề xuất · ' + r.ten, `${r.tinCay.muc !== 'du' ? `<div class="goi"><b>${esc(r.tinCay.nhan)}.</b> ${esc(r.tinCay.giaiThich)} Nên đợi thêm số trước khi áp dụng.</div>` : ''}
      ${noi.length ? `<div class="goi">Đề xuất bằng định lượng đang khai nhân ${so(r.heSoTrungVi)}. Công thức chưa đổi cho tới khi bấm Áp dụng.</div>
        <div class="chip" id="dm-noi" style="flex-wrap:wrap">${noi.map((n, i) => `<button type="button" data-i="${i}" class="on" aria-pressed="true" onclick="this.classList.toggle('on');this.setAttribute('aria-pressed',this.classList.contains('on'))">${esc(n.nhan)}: ${so(n.qty)} → ${so(dx(n))} ${esc(r.donVi)}</button>`).join('')}</div>`
        : '<div class="trong">Nguyên liệu này không nằm trong công thức nào, lệch là hao hụt vận hành.</div>'}
      <div class="nutr"><button class="nut trang" onclick="xlTinhDm(${DC.ngay})">Quay lại</button>${noi.length ? `<button class="nut" onclick="ghi(()=>xlDmTao(${q(itemId)}))">Ghi đề xuất</button>` : ''}</div>`, 'rong');
  };
  root.xlDmTao = function (itemId) {
    const r = DC.rows.find(x => x.itemId === itemId), chon = [...$('dm-noi').querySelectorAll('[data-i].on')].map(b => dmNoi[Number(b.dataset.i)]);
    if (!chon.length) return toast('Chưa chọn chỗ nào');
    return lamBu(async () => {
      // Đề xuất đang chờ cho đúng chỗ đó thì thay số, không chồng thêm dòng.
      for (const n of chon) {
        const cu = D.dm.find(x => x.scope === n.scope && x.targetKey === n.targetKey && (x.size || null) === n.size && x.idx === n.idx && x.itemId === itemId);
        const data = { scope: n.scope, targetKey: n.targetKey, size: n.size, idx: n.idx, nhan: n.nhan, itemId, tenNguyenLieu: r.ten, donVi: r.donVi,
          giaTriGoc: n.qty, giaTriDeXuat: Math.round(n.qty * r.heSoTrungVi * 1000) / 1000, heSo: r.heSoTrungVi, cv: r.cv, soKy: r.soKy, doTinCay: r.tinCay.muc,
          kyTu: DC.tu, kyDen: DC.den, trangThai: 'de_xuat', taoLuc: vnDate().toISOString() };
        if (cu) await DX().doc(cu.id).set(data); else await DX().add(data);
      }
      logAudit('create', 'recipe_suggestion', itemId, { so: chon.length, heSo: r.heSoTrungVi });
      dong(); toast(`Đã ghi ${chon.length} đề xuất`);
    });
  };

  // ── Kết quả Engine 2: chỉ xem ────────────────────────────────────────────
  root.xlE2 = function (id) {
    const d = D.e2.find(x => x.id === id), u = d.unit || '';
    mo('Căn cứ · ' + (d.itemName || d.itemId || ''), `<div class="goi">${esc(d.explanation || 'Nguồn đã được sửa hoặc không còn hiệu lực.')}</div>
      ${hang('Lượng', trangE2(d), `<b>${so(d.quantity)} ${esc(u)}</b>`)}${d.amount != null ? hang('Giá trị', '', `<b>${tien(d.amount)}</b>`) : ''}
      ${d.interval?.from ? hang('Khoảng đo', `${gio(d.interval.from)} → ${gio(d.interval.to)}`) : ''}
      ${(d.allocations || []).map(a => hang(esc(a.employeeName || a.employeeId || ''), `${so(a.qty)} ${esc(u)}`, a.value != null ? `<b>${tien(a.value)}</b>` : '')).join('')}
      <div class="goi">Phân bổ theo chính sách không tự tạo giao dịch thu tiền hay khấu trừ lương.</div>`);
  };
})(window);
