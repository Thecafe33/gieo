// Quản lý Gieo mới ▸ Kho ▸ Cần xử lý: chỉ việc có nút hành động, đọc từ tồn, tem, lô, phiếu chờ, sổ lệch, vụ lệch.
// Duyệt phiếu kiểm kho dùng đúng approveStockCount / rejectStockCount của app cũ; báo mất và vụ lệch qua UnitEngine.
// Chưa nối: BTP âm, lệch theo lô, lệch định mức, kết quả cân tự động.
(function (root) {
  'use strict';
  const N = root.NoiQL;
  if (!N) return;
  const D = { kk: [], mat: [], lech: [], vu: [], lo: [], tem: [], nv: [], giao: [], ly: [] };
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
      // Vụ lệch 14 ngày: nghe để thấy ngay khi máy quầy phản đối.
      nghe(coll('duty_cases_gieogieo').where('businessDate', '>=', lui(14)), ds => { D.vu = ds.filter(c => c.status === 'dispute' || c.status === 'contested'); }),
    ]);
  });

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
    D.lech.filter(r => !String(r.status || '').startsWith('explained') && r.itemId).forEach(r => { (theoMon[r.itemId] = theoMon[r.itemId] || []).push(r); });
    Object.entries(theoMon).forEach(([id, rs]) => {
      const tong = rs.reduce((s, r) => s + (Number(r.qty) || 0), 0), m = item(id) || prep(id);
      ds.push(viec('tem', `${m?.name || rs[0].itemName || id}: ${tong > 0 ? '+' : ''}${so(tong)} ${m?.unit || rs[0].unit || ''} không gắn được tem`, `Sổ lệch · ${rs.length} khoản trong 7 ngày`,
        [['Mở sổ', `xlSoLech(${q(id)})`], ...(item(id) && isTemTrackedItem(item(id)) ? [['Tính lại theo tem', `ghi(()=>xlTinhLai(${q(id)}))`]] : [])]));
    });
    D.ly.forEach(a => ds.push(viec('vu', `Lệch ${a.itemName}: ${a.variance > 0 ? '+' : ''}${so(a.variance)} ${a.unit || ''}`,
      `${a.luot === 'giao' ? 'Giao két' : a.luot === 'mo' ? 'Đầu ca' : 'Đóng ngày'} ${gio(a.createdAt)} · đếm: ${a.staffName || ''}${a.chiuTrach ? ' · tính cho ' + a.chiuTrach : ''}`,
      [['Đã xem', `ghi(()=>xlLyXem(${q(a.id)}))`]])));
    D.giao.forEach(c => ds.push(viec('giao', `Chưa có người nhận: ${c.title || ''}`, c.reason || '', [['Phân công', 'xlPhanCong()']])));
    D.vu.forEach(c => ds.push(viec('vu', `Vụ lệch: ${c.prepName || ''} ${c.variance > 0 ? '+' : ''}${so(c.variance)} ${c.unit || ''}`, `${c.businessDate || ''} · ${c.status === 'contested' ? 'bị phản đối' : 'tranh chấp'}${c.countedBy?.name ? ' · đếm: ' + c.countedBy.name : ''}`,
      [...(c.status === 'contested' ? [['Giữ', `ghi(()=>xlGiu(${q(c.id)}))`]] : []), ['Phân lại', `ghi(()=>xlPhanLai(${q(c.id)}))`], ['Xem bằng chứng', `xlBangChung(${q(c.id)})`]])));
    return ds;
  }
  // Số trên tab: vỏ đếm VIEC.length.
  function demLai() { VIEC = new Array(dsViec().length); }

  const NHOM = [['het', 'canh', 'Thiếu hàng & sắp hết hạn', 'Lấy từ tồn, tem và lô'], ['kk', 'clip', 'Chờ duyệt', 'Phiếu kiểm kho, báo mất tem'], ['tem', 'tem', 'Lệch tem', 'Khoản chưa gắn được vào tem'], ['vu', 'nguoi', 'Vụ lệch', 'Tranh chấp hoặc bị phản đối, 14 ngày'], ['giao', 'nguoi', 'Việc chưa có người nhận', 'Người phụ trách và dự phòng không trong ca']];
  root.xlLyXem = async id => { try { await coll('alerts_gieogieo').doc(id).update({ status: 'seen', seenAt: new Date().toISOString() }); } catch (e) { loi(e); } };
  root.canXuLyThat = function () {
    const ds = dsViec(); VIEC = new Array(ds.length);
    const dong = v => `<div class="dong">${esc(v.t)}<small>${esc(v.p)}</small><div class="nutr">${v.nut.map(([t, bam], j) => `<button class="nut nho ${j === v.nut.length - 1 ? '' : 'trang'}" onclick="${bam}">${t}</button>`).join('')}</div></div>`;
    const nhom = NHOM.map(([n, i, t, p]) => { const x = ds.filter(v => v.n === n); return x.length ? theGap('v_' + n, i, t, p, x.map(dong).join(''), x.length) : ''; }).join('');
    return (nhom ? `<div class="luoi2">${nhom}</div>` : '<div class="the"><div class="trong">Không có việc cần xử lý.</div></div>')
      + '<div class="ds-ghi">Chưa nối trong bản thử: BTP âm, lệch theo lô, lệch định mức, kết quả cân tự động.</div>';
  };
  root.xlDatHang = () => { poTab = 'don'; di('po'); };
  root.xlPhanCong = () => { caiTab = 'td'; di('cai'); };
  root.xlMoLo = id => { khoTab = 'tra'; traTab = 'lo'; loLoc = 'dang'; ve(); xlDoi(() => root.moLo(id), () => N.du.traCuu.lo.some(b => b.id === id)); };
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
    mo('Sổ lệch · ' + (item(id)?.name || rs[0]?.itemName || ''), rs.map(r => hang(esc(r.note || r.kind || ''), `${gio(r.createdAt)}${r.staff ? ' · ' + esc(r.staff) : ''}`, `<b>${r.qty > 0 ? '+' : ''}${so(r.qty)} ${esc(r.unit || '')}</b>`)).join('')
      + '<div class="goi">Tồn món có tem = tổng các mã; khoản ở đây không đổi tồn.</div>', 'rong');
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
})(window);
