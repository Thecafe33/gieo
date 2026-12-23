// Quản lý Gieo mới ▸ Kho ▸ Danh mục: nguyên liệu và bán thành phẩm (tạo, sửa, chỉnh tồn, ngừng dùng, lịch sử, tem, lô).
// Ghi qua đúng hàm của quanlygieo đang chạy (ql_goc.v1.js) → engine3; ở đây chỉ là màn.
// Chưa nối: Bì cân, Đếm, Cần xử lý, Tra cứu & sổ.
(function (root) {
  'use strict';
  const N = root.NoiQL;
  if (!N) return;
  Object.assign(N.du, { preps: [], vessels: [] });
  root.PREP_ITEMS = [];
  const so = n => Number(n || 0).toLocaleString('vi-VN', { maximumFractionDigits: 2 });
  const item = id => root.INVENTORY_ITEMS.find(x => x.id === id);
  const prep = id => root.PREP_ITEMS.find(x => x.id === id);
  const loi = e => root.showError((e && (e.message || e.code)) || String(e));
  const gio = iso => { const d = vnDate(iso || 0); return iso && !isNaN(d) ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}` : ''; };
  const MAU_NL = ['#2b57a8', '#087e57', '#7c4a2d', '#177f79', '#6d4bc4', '#475569', '#a36a08', '#c2336b'];
  const mau = id => MAU_NL[[...String(id)].reduce((a, c) => a + c.charCodeAt(0), 0) % MAU_NL.length];
  const q = s => esc(JSON.stringify(String(s)));          // mã đưa vào thuộc tính onclick

  N.batPhan.push(async () => {
    const view = root.QL_ALL ? N.quanDs[0].id : N.view;
    const nghe = (ten, nhan) => new Promise((ok, hong) => root.GieoData.collFor(ten, view).onSnapshot(s => { nhan(s.docs.map(d => ({ id: d.id, ...d.data() }))); ok(); N.veLai(); }, hong));
    await nghe('prep_items_gieogieo', ds => { root.PREP_ITEMS = N.du.preps = ds.sort((a, b) => String(a.code || '').localeCompare(String(b.code || ''), 'vi') || String(a.name || '').localeCompare(String(b.name || ''), 'vi')); memoDropPreps(); });
    await nghe('prep_vessels_gieogieo', ds => { N.du.vessels = ds; });
    // Phiếu đếm ly 7 ngày gần đây (POS ghi vào nhánh đếm sẵn có, phase 'ly').
    const tu = vnDate(); tu.setDate(tu.getDate() - 6);
    await new Promise((ok, hong) => root.GieoData.collFor('shift_inventory_counts_gieogieo', view).where('businessDate', '>=', dkey(tu))
      .onSnapshot(s => { N.du.ly = s.docs.map(d => d.data()).filter(p => p.phase === 'ly').sort((a, b) => String(b.countedAt).localeCompare(String(a.countedAt))); ok(); N.veLai(); }, hong));
  });

  // ── Khung màn Kho ───────────────────────────────────────────────────────
  root.manKho = function () {
    const chua = t => () => `<div class="the"><div class="trong">${t} chưa nối dữ liệu thật trong bản thử này.</div></div>`;
    return `<label class="tim" style="background:#fff;height:48px;margin:0 0 12px">${ico('tim')}<input placeholder="Tìm nguyên liệu, bán thành phẩm…" value="${esc(tim)}" oninput="timKho(this.value)" autocomplete="off"></label><div id="kq-tim"></div>`
      + tabs([['dm', 'Danh mục'], ['ly', 'Ly'], ['xl', 'Cần xử lý', soViec()], ['tra', 'Tra cứu & sổ']], khoTab, 'khoTab')
      + ({ dm: root.danhMuc, ly: manLy, xl: root.canXuLyThat || chua('Cần xử lý'), tra: root.traCuu }[khoTab])();
  };
  // ── Đếm ly ──────────────────────────────────────────────────────────────
  // POS đếm lúc mở ca, mỗi lần giao két và đóng ngày. Ở đây xem lệch theo lượt và chọn món được đếm (`demLy`).
  const theoTem = m => m.trackingMode === 'unit' || m.trackingMode === 'batch';
  const coTheDem = m => m.active !== false && m.stockManaged !== false && !theoTem(m);
  const dau_ = (n, c = '') => (n === null || n === undefined ? `<td>—</td>` : `<td class="${c}">${so(n)}</td>`);
  const oLech = l => (l.dau === null ? `<td class="lech">mốc</td>` : !l.lech ? '<td class="lech ok">khớp</td>' : `<td class="lech ${Math.abs(l.lech) > 2 ? 'do-n' : ''}">${l.lech > 0 ? '+' : '−'}${so(Math.abs(l.lech))}</td>`);
  function thePhieu(p) {
    const ten = p.luot === 'giao' ? `Giao két · ${esc(p.chiuTrach || '')} → ${esc(p.staff || '')}` : `${p.luot === 'mo' ? 'Đầu ca' : 'Đóng ngày'} · ${esc(p.staff || '')}`;
    const phu = [gio(p.countedAt), p.luot === 'mo' ? (p.chiuTrach ? `từ lần đếm trước của ${esc(p.chiuTrach)}` : '') : `tính cho ${esc(p.chiuTrach || '')}`,
      (p.nguoiCa || []).length > 1 ? `trong ca: ${p.nguoiCa.map(esc).join(', ')}` : ''].filter(Boolean).join(' · ');
    const them = (p.lines || []).map(l => [l.khac ? `sửa tay ${l.khac > 0 ? '+' : ''}${so(l.khac)}` : '', l.lanDem === 2 ? 'đếm 2 lần' : ''].filter(Boolean).map(t => `${esc(l.itemName)}: ${t}`).join(' · ')).filter(Boolean);
    return `<div class="the"><div class="the-t ly-t"><b>${ten}</b><small>${phu}</small></div><table class="ly-bang"><tr><th>Ly</th><th>Đầu</th><th>Nhập</th><th>Bán</th><th>Hỏng</th><th>Đếm</th><th>Lệch</th></tr>`
      + (p.lines || []).map(l => `<tr><td>${esc(l.itemName)}</td>${dau_(l.dau)}${dau_(l.dau === null ? null : l.nhap)}${dau_(l.ban)}${dau_(l.dau === null ? null : l.hong)}${dau_(l.countedQty)}${oLech(l)}</tr>`).join('')
      + `</table>${them.length ? `<div class="ly-them">${them.join(' · ')}</div>` : ''}</div>`;
  }
  function manLy() {
    const hangSize = m => { const i = ['S', 'M', 'L', 'XL'].indexOf(String(m.name || '').trim().split(/\s+/).pop().toUpperCase()); return i < 0 ? 9 : i; };
    const ds = root.INVENTORY_ITEMS.filter(coTheDem).sort((a, b) => hangSize(a) - hangSize(b) || String(a.name).localeCompare(String(b.name), 'vi')), dem = ds.filter(m => m.demLy === true), phieu = N.du.ly || [], nay = dkey(vnDate());
    const tq = dem.map(m => {
      const l = phieu.filter(p => p.businessDate === nay).flatMap(p => p.lines || []).filter(x => x.itemId === m.id && x.dau !== null), t = l.reduce((s, x) => s + x.lech, 0);
      return `<div class="${Math.abs(t) > 2 ? 'xau' : ''}"><span>${esc(m.name)} · lệch hôm nay</span><b>${!l.length ? '—' : !t ? '0' : (t > 0 ? '+' : '−') + so(Math.abs(t))}</b><span>còn ${so(m.currentStock)} ${esc(m.unit || '')}</span></div>`;
    }).join('');
    const gat = m => `<div class="hang"><div class="chu">${esc(m.name)}<small>${quyCach(m) ? `1 ${esc(quyCach(m).name)} = ${so(quyCach(m).f)} ${esc(m.unit)}` : 'chưa có quy cách · đếm từng cái'}</small></div>`
      + `<button class="gat ${m.demLy === true ? 'on' : ''}" role="switch" aria-checked="${m.demLy === true}" aria-label="Đếm ${esc(m.name)}" onclick="ghi(()=>lyDoi(${q(m.id)}))"></button></div>`;
    const giongLy = m => m.demLy === true || /(^|\s)(ly|cốc)(\s|$)/i.test(m.name || '');
    return (tq ? `<div class="ly-tq">${tq}</div>` : '')
      + (phieu.length ? phieu.slice(0, 12).map(thePhieu).join('') : `<div class="the"><div class="trong">${dem.length ? 'Chưa có lượt đếm nào trong 7 ngày.' : 'Bật món cần đếm bên dưới, máy quầy sẽ hỏi đếm lúc mở ca, giao két và đóng ngày.'}</div></div>`)
      + `<div class="the"><div class="the-t"><b>Món được đếm là ly</b><small>thêm size tuỳ ý</small></div>${ds.filter(giongLy).map(gat).join('') || '<div class="trong">Chưa có món nào tên «ly» hoặc «cốc».</div>'}`
      + `<button class="nut trang rong" style="margin-top:10px" onclick="ghi(lyKhac)">Chọn món khác</button></div>`;
  }
  root.lyDoi = async function (id) {
    const m = item(id);
    try { await root.GieoData.collFor('inventory_items_gieogieo', N.view).doc(id).update({ demLy: m.demLy !== true, updatedAt: new Date().toISOString() }); }
    catch (e) { loi(e); }
  };
  root.lyKhac = function () {
    mo('Chọn món đếm', root.INVENTORY_ITEMS.filter(m => coTheDem(m) && m.demLy !== true).sort((a, b) => String(a.name).localeCompare(String(b.name), 'vi'))
      .map(m => hang(esc(m.name), esc(m.unit || ''), '<em>Đếm</em>', `dong();lyDoi(${q(m.id)})`)).join('') || '<div class="trong">Không còn món nào.</div>');
  };
  const cssLy = document.createElement('style');
  cssLy.id = 'ql-dem-ly';
  cssLy.textContent = `.ly-bang{width:100%;border-collapse:collapse;font-size:14px}
.ly-bang th{font-size:12px;color:var(--mo);font-weight:400;text-align:right;padding:0 0 6px}
.ly-bang td{text-align:right;padding:10px 0 10px 4px;border-top:1px solid #f1f2f4;white-space:nowrap}
.ly-bang th:first-child,.ly-bang td:first-child{text-align:left;white-space:normal;padding-left:0}
.ly-bang td.lech{font-size:16px}.ly-bang td.do-n{color:#b91c1c}.ly-bang td.ok{color:#15803d}
.ly-them{font-size:12.5px;color:var(--mo);margin-top:8px}
.the-t.ly-t{display:block}.the-t.ly-t b,.the-t.ly-t small{display:block;margin:0}
.ly-tq{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:12px}
.ly-tq>div{background:#fff;border-radius:30px;box-shadow:var(--vien);padding:16px}
.ly-tq b{display:block;font-size:30px;line-height:1.15}.ly-tq span{display:block;font-size:12.5px;color:var(--mo)}
.ly-tq .xau{box-shadow:inset 0 0 0 1.5px #f1a9a9}.ly-tq .xau b{color:#b91c1c}`;
  document.head.append(cssLy);

  root.timKho = function (v) { tim = v; $('kq-tim').innerHTML = ''; locCard(boDau(v.trim())); };
  root.moTrang = function (k) { if (k === 'kho') { khoTab = 'dm'; dmTab = 'nl'; nlLoc = 'all'; tim = ''; } di(k); };

  const luoi = ds => ds.length ? `<div class="ds">${ds.join('')}</div>` : '<div class="the"><div class="trong">Không có mục nào.</div></div>';
  const duoi = m => m.active !== false && Number(m.minStock) > 0 && Number(m.currentStock) >= 0 && Number(m.currentStock) < Number(m.minStock);
  const am = m => Number(m.currentStock) < 0;
  root.danhMuc = function () {
    const dau = `<div class="seg" style="margin-bottom:12px">${[['nl', 'Nguyên liệu'], ['btp', 'BTP'], ['bi', 'Bì cân'], ['kk', 'Đếm']].map(([k, t]) => `<button class="${dmTab === k ? 'on' : ''}" onclick="dmTab='${k}';ve(true)">${t}</button>`).join('')}</div>`;
    const nut = (t, viec) => `<div class="ds-dau"><h2>${t[0]}<em>${t[1]}</em></h2><button class="nut" onclick="ghi(()=>${viec})">+ ${t[2]}</button></div>`;
    if (dmTab === 'nl') {
      const ds = root.INVENTORY_ITEMS, loc = m => nlLoc === 'all' || (nlLoc === 'duoi' ? duoi(m) : am(m));
      return dau + nut(['Nguyên liệu', ds.length, 'Nguyên liệu mới'], 'moNl()')
        + `<div class="loc-o">${[['all', 'Tất cả', ds.length, ''], ['duoi', 'Dưới ngưỡng', ds.filter(duoi).length, 'm-cam'], ['am', 'Âm', ds.filter(am).length, 'm-do']].map(([k, t, n, c]) => `<button class="${c} ${n ? 'co' : ''} ${nlLoc === k ? 'on' : ''}" aria-pressed="${nlLoc === k}" onclick="nlLoc='${k}';ve(true)"><b>${n}</b><span>${t}</span></button>`).join('')}</div>`
        + luoi(ds.filter(loc).map(theNl));
    }
    if (dmTab === 'btp') return dau + nut(['Bán thành phẩm', root.PREP_ITEMS.length, 'Bán thành phẩm mới'], 'moBtp()') + luoi(root.PREP_ITEMS.map(theBtp));
    return dau + '<div class="the"><div class="trong">Mục này chưa nối dữ liệu thật trong bản thử này.</div></div>';
  };

  // ── Nguyên liệu ─────────────────────────────────────────────────────────
  const quyCach = m => { const p = (m.packagingUnits || []).find(x => x.name === m.countUnitName && Number(x.baseQty) > 1); return p ? { name: p.name, f: Number(p.baseQty) } : null; };
  function theNl(m) {
    const qc = quyCach(m), ton = Number(m.currentStock) || 0, min = Number(m.minStock) || 0, a = am(m), th = duoi(m), tat = m.active === false;
    const gia = Number(m.costPerUnit) || 0;
    return oc({ ten: esc(m.name), ma: (qc ? `1 ${esc(qc.name)} = ${so(qc.f)} ${esc(m.unit)} · ` : '') + `~${so(gia)}đ/${esc(m.unit)}`, anh: esc(chuDau(m.name || '?')), mau: mau(m.id), lop: (a ? 'am' : '') + (tat ? ' tat' : ''),
      so: qc ? `${so(ton / qc.f)} ${esc(qc.name)}` : `${so(ton)} ${esc(m.unit)}`, soPhu: qc ? `${so(ton)} ${esc(m.unit)}` : '', muc: a ? 'm-do' : th ? 'm-cam' : '',
      thanh: min ? `<div class="oc-thanh"><i style="width:${Math.max(0, Math.min(100, ton / min * 50))}%"></i><s></s></div>` : '',
      nhan: [a ? ['Tồn ÂM', 'do-n'] : th ? ['Sắp hết', 'vang'] : null, tat ? ['Ngừng sử dụng', 'vang'] : null,
        m.trackingMode === 'unit' ? ['Tem từng gói'] : m.trackingMode === 'batch' ? ['Tem theo lô'] : null,
        m.printOpenLabel ? ['In tem mở'] : null, m.prepWholePack ? ['Nấu nguyên gói'] : null, m.staffCounts === false ? ['NV không kiểm kê'] : null,
        (m.vesselIds || []).length ? ['Cân được'] : null],
      meta: `Ngưỡng ${so(min)} ${esc(m.unit)}`, bam: `temCua(${q(m.id)})`,
      nut: nutN('Sửa tồn', `ghi(()=>suaTon(${q(m.id)}))`, a || th) + nutSua(`ghi(()=>moNl(${q(m.id)}))`) + nutGio(`lichSuNl(${q(m.id)})`) + nutThem3(`ghi(()=>them3(${q(m.id)}))`) });
  }
  const TT_TEM = { sealed: 'Chưa mở', open: 'Đang mở', finished: 'Đã hết', voided: 'Đã huỷ', pending_discard: 'Chờ bỏ' };
  root.temCua = async function (id) {
    const m = item(id), view = root.QL_ALL ? N.quanDs[0].id : N.view;
    try {
      const ds = (await root.GieoData.collFor('stock_containers_gieogieo', view).where('itemId', '==', id).get()).docs.map(d => d.data())
        .filter(c => c.status === 'sealed' || c.status === 'open').sort((a, b) => String(a.status).localeCompare(String(b.status)) || String(a.code || '').localeCompare(String(b.code || '')));
      mo(m.name + ' · ' + view.toUpperCase(), ds.length ? ds.map(c => hang(esc(c.code || ''), `${TT_TEM[c.status] || ''}${c.receivedAt ? ' · nhận ' + gio(c.receivedAt).slice(0, 5) : ''}`, `<b>${so(c.unitBase ?? c.baseQty)} ${esc(m.unit)}</b>`)).join('') : '<div class="trong">Chưa có tem nào còn hàng.</div>');
    } catch (e) { loi(e); }
  };
  const LOAI = { RECEIVING: 'Nhận hàng', CONSUMPTION: 'Dùng', ADJUSTMENT: 'Điều chỉnh', WASTE: 'Hao hụt', PRODUCTION: 'Nấu', STOCK_COUNT: 'Kiểm kê', TRANSFER: 'Chuyển', SALE: 'Bán' };
  const bangLichSu = (ds, dv) => ds.length ? ds.map(r => hang(esc(LOAI[r.type] || r.type || ''), `${gio(r.createdAt)}${r.note ? ' · ' + esc(r.note) : ''}`, `<b style="color:${Number(r.qty) > 0 ? '#15803d' : '#b91c1c'}">${Number(r.qty) > 0 ? '+' : ''}${so(r.qty)} ${esc(dv)}</b>`)).join('') : '<div class="trong">Chưa có biến động.</div>';
  // Sổ kho (nhận, chỉnh, nấu, hao) + lượng bán 14 ngày nằm trong bill, gộp theo ngày.
  async function lichSu(kind, x) {
    const view = root.QL_ALL ? N.quanDs[0].id : N.view, khoa = kind === 'btp' ? 'prepId' : 'itemId';
    mo('Lịch sử · ' + x.name, '<div class="trong">Đang đọc…</div>');
    try {
      const so_ = (await root.GieoData.collFor(kind === 'btp' ? 'prep_transactions_gieogieo' : 'stock_transactions_gieogieo', view).where(khoa, '==', x.id).get()).docs.map(d => d.data());
      let ban = [];
      if (!root.QL_ALL) {
        const days = [];
        for (let i = 0; i < 14; i++) { const d = vnDate(); d.setDate(d.getDate() - i); days.push(dkey(d)); }
        const theo = {};
        (await N.U.sale.rows(kind === 'btp' ? { days, prepId: x.id } : { days, itemId: x.id })).forEach(r => {
          theo[r.businessDate] = (theo[r.businessDate] || 0) + (r.reversal ? Math.abs(r.qty) : -Math.abs(r.qty));
        });
        ban = Object.entries(theo).filter(([, v]) => Math.abs(v) > 1e-9).map(([d, v]) => ({ type: 'SALE', qty: Math.round(v * 100) / 100, createdAt: d + 'T23:59:00+07:00', note: 'cả ngày, theo bill' }));
      }
      const ds = so_.concat(ban).sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)).slice(0, 40);
      $('pp-noi').innerHTML = bangLichSu(ds, x.unit) + '<div class="goi">40 dòng gần nhất; bán hàng tính 14 ngày.</div>';
    } catch (e) { $('pp-noi').innerHTML = `<div class="trong">Không đọc được: ${esc(e.message)}</div>`; }
  }
  root.lichSuNl = id => lichSu('nl', item(id));
  root.lichSuBtp = id => lichSu('btp', prep(id));

  root.suaTon = function (id) {
    const m = item(id);
    mo('Sửa tồn · ' + m.name, `<div style="margin-top:12px">${hang('Hệ thống đang ghi', '', `<b>${so(m.currentStock)} ${esc(m.unit)}</b>`)}</div>
      ${truong(`Tồn thực tế đúng là (${esc(m.unit)})`, `<input type="number" inputmode="decimal" id="ton-moi" value="${Number(m.currentStock) || 0}">`)}${truong('Lý do chỉnh (bắt buộc)', '<input id="ton-ly" placeholder="VD: cân lại">')}
      <button class="nut rong" id="ton-luu" style="margin-top:14px" onclick="luuTon(${q(id)})">Lưu chỉnh tồn</button>`);
  };
  root.luuTon = async function (id) {
    const m = item(id), moi = Number($('ton-moi').value), ly = $('ton-ly').value.trim(), cu = Number(m.currentStock) || 0;
    if ($('ton-moi').value === '' || !isFinite(moi)) return toast('Nhập số tồn hợp lệ');
    if (moi < 0) return toast('Tồn mới không được âm');
    if (!ly) return toast('Nhập lý do chỉnh');
    if (Math.abs(moi - cu) < 1e-9) return toast('Số mới trùng số cũ, không có gì để chỉnh');
    $('ton-luu').disabled = true;
    try {
      await applyStockTransaction({ itemId: id, type: 'ADJUSTMENT', qty: moi - cu, note: `Quản lý chỉnh tồn ${so(cu)} → ${so(moi)} ${m.unit || ''} · ${ly}`, staff: '', source: 'management' });
      dong();
      // Món có tem: tồn = tổng mã — phần chỉnh không gắn được vào mã nào nằm ở Sổ lệch.
      toast(isTemTrackedItem(m) ? 'Đã ghi. Món có tem: phần lệch nằm ở Sổ lệch, tồn vẫn tính theo tem' : 'Đã chỉnh tồn');
    } catch (e) { loi(e); }
  };
  root.them3 = function (id) {
    const m = item(id), tat = m.active === false;
    mo(m.name, `<button class="chon" onclick="datDung('nl',${q(id)},${tat})"><span>${tat ? 'Dùng lại' : 'Ngừng sử dụng'}<small>${tat ? 'Hiện lại để nhập và pha' : 'Ẩn khỏi nhập hàng và công thức, giữ lịch sử'}${N.quanDs.length > 1 ? ' · áp dụng mọi quán' : ''}</small></span></button><button class="chon" onclick="xoaNl(${q(id)})"><span>Xoá hẳn<small>Chỉ cho món tạo nhầm, chưa dùng lần nào</small></span></button><div class="goi">Nguyên liệu đã dùng không xoá được.</div>`);
  };
  // Tìm mã trong một tài liệu cấu hình (giá trị hoặc tên khoá) — công thức, mẻ, bao bì.
  const coMa = (o, id) => o === id || (!!o && typeof o === 'object' && Object.entries(o).some(([k, v]) => k === id || coMa(v, id)));
  const NOI_DUNG = [['recipes_gieogieo', 'công thức món'], ['topping_recipes_gieogieo', 'công thức topping'], ['prep_items_gieogieo', 'công thức bán thành phẩm'],
    ['packaging_presets_gieogieo', 'bộ bao bì theo size'], ['packaging_item_overrides_gieogieo', 'bao bì riêng theo món'], ['packaging_rules_gieogieo', 'quy tắc bao bì'],
    ['packaging_bagging_table_gieogieo', 'bảng túi & khay']];
  // Lý do KHÔNG xoá được ('' = xoá được). Đã dùng thì chỉ «Ngừng sử dụng» — xoá làm mồ côi tem, sổ kho, công thức.
  async function lyDoKhongXoa(id) {
    for (const quan of N.quanDs) {
      const c = ten => root.GieoData.collFor(ten, quan.id), o = N.quanDs.length > 1 ? ' ở ' + quan.id.toUpperCase() : '';
      const d = await c('inventory_items_gieogieo').doc(id).get();
      if (d.exists && Number(d.data().currentStock)) return 'còn tồn' + o;
      if (!(await c('stock_containers_gieogieo').where('itemId', '==', id).limit(1).get()).empty) return 'đã có tem' + o;
      if (!(await c('stock_transactions_gieogieo').where('itemId', '==', id).limit(1).get()).empty) return 'đã có trong sổ kho' + o;
      if ((await c('purchase_orders_gieogieo').get()).docs.some(x => x.data().status !== 'cancelled' && coMa(x.data().items || x.data().lines || [], id))) return 'đã có trong đơn đặt hàng' + o;
    }
    for (const [ten, nhan] of NOI_DUNG)
      if ((await root.fstore.collection(ten).get()).docs.some(x => coMa(x.data(), id))) return 'đang nằm trong ' + nhan;
    return '';
  }
  root.xoaNl = async function (id) {
    const m = item(id); dong();
    try {
      const lyDo = await lyDoKhongXoa(id);
      if (lyDo) return mo('Không xoá được', `<p class="goi" style="font-size:15px">«${esc(m.name)}» ${esc(lyDo)}. Xoá sẽ mất dấu tra cứu — dùng «Ngừng sử dụng» thay cho xoá.</p><div class="nutr"><button class="nut trang" onclick="dong()">Đóng</button>${m.active === false ? '' : `<button class="nut" onclick="datDung('nl',${q(id)},false)">Ngừng sử dụng</button>`}</div>`);
      hoi('Xoá hẳn?', `«${esc(m.name)}» chưa dùng lần nào. Xoá rồi không lấy lại được${N.quanDs.length > 1 ? ' (mọi quán)' : ''}.`, 'Xoá hẳn', async () => {
        try {
          await root.fstore.collection('inventory_items_gieogieo').doc(id).delete(); memoDropItems();
          logAudit('delete', 'inventory_item', id, { name: m.name || '' });
          toast('Đã xoá');
        } catch (e) { loi(e); }
      }, true);
    } catch (e) { loi(e); }
  };
  root.datDung = async function (kind, id, dungLai) {
    dong();
    try {
      await root.fstore.collection(kind === 'nl' ? 'inventory_items_gieogieo' : 'prep_items_gieogieo').doc(id).update({ active: !!dungLai, updatedAt: vnDate().toISOString() });
      logAudit(dungLai ? 'reactivate' : 'deactivate', kind === 'nl' ? 'inventory_item' : 'prep_item', id, {});
      toast(dungLai ? 'Đã dùng lại' : 'Đã ngừng sử dụng');
    } catch (e) { loi(e); }
  };

  // Form nguyên liệu: chỉ ghi các ô có trên form; trường khác của bản ghi cũ giữ nguyên.
  // nl.dem = quy cách nhân viên đếm: 'chinh' (ô Tên quy cách) · 'goc' (đơn vị pha chế) · 'k<i>' (quy cách khác).
  let nl = null, dangLuu = false;
  const TOI_DA_DC = 5;
  const laTheTich = u => u === 'ml' || u === 'l';
  const canDuoc = () => vesselUnitSupported(nl.unit) || (laTheTich(nl.unit) && Number(nl.tiTrong) > 0);
  root.moNl = function (id) {
    const m = id ? item(id) : null;
    const ds = (m?.packagingUnits || []).filter(p => p && p.name && Number(p.baseQty) > 0);
    const chinh = ds[0] || null;          // quy cách đầu danh sách = quy cách chính (form lưu theo đúng thứ tự)
    const he = chinh ? Number(chinh.baseQty) : (m ? 1 : 500);
    nl = { id: id || null, name: m?.name || '', unit: m?.unit || 'g', trackingMode: m ? (m.trackingMode || 'none') : 'unit', qcTen: chinh ? chinh.name : (m ? '' : 'gói'), qcHe: he,
      khac: ds.filter(p => p !== chinh).map(p => ({ name: p.name, baseQty: Number(p.baseQty) })),
      dem: !chinh || chinh.name === m.countUnitName ? 'chinh' : ds.slice(1).some(p => p.name === m.countUnitName) ? 'k' + (ds.findIndex(p => p.name === m.countUnitName) - 1) : 'goc',
      gia: m ? Math.round((Number(m.costPerUnit) || 0) * (chinh ? he : 1) * 100) / 100 : '', tuNgay: dkey(vnDate()), min: m ? (Number(m.minStock) || 0) : 0,
      han: Number(m?.openShelfLifeHours) || 0, printOpenLabel: !!m?.printOpenLabel, prepWholePack: !!m?.prepWholePack, staffCounts: m ? m.staffCounts !== false : true,
      baoBi: !!m?.isPackagingMaterial, quanKho: m ? m.stockManaged !== false : true,
      tiTrong: Number(m?.densityGPerMl) > 0 ? Number(m.densityGPerMl) : '', biGoi: m?.originalPackId || '', dungCu: [...(m?.vesselIds || [])], nhom: m?.nhomDeNham || '' };
    veNl();
  };
  root.datNl = (k, v) => { nl[k] = v; if (k === 'unit' || k === 'trackingMode') veNl(); else if (k === 'qcTen') doiNhanDem('chinh', v.trim() || 'Quy cách chính'); };
  root.batNl = (k, nut_) => {
    nl[k] = !nl[k]; nut_.classList.toggle('on', nl[k]); nut_.setAttribute('aria-checked', nl[k]);
    if (k === 'baoBi' && nl.baoBi && nl.trackingMode === 'unit') nl.trackingMode = 'batch';   // bao bì không dán tem từng cái
    if (k === 'baoBi' || k === 'quanKho') veNl();
  };
  root.datTiTrong = v => { const truoc = canDuoc(); nl.tiTrong = v; if (truoc !== canDuoc()) veNl(); };
  root.themQc = () => { nl.khac.push({ name: '', baseQty: '' }); veNl(); };
  root.boQc = i => {
    const k = nl.dem[0] === 'k' ? Number(nl.dem.slice(1)) : -1;          // bỏ đúng quy cách đang đếm thì về quy cách chính
    nl.khac.splice(i, 1); if (k === i) nl.dem = 'chinh'; else if (k > i) nl.dem = 'k' + (k - 1); veNl();
  };
  // Đang gõ tên quy cách thì đổi luôn chữ trong ô «đếm theo» (không vẽ lại cả form — mất con trỏ).
  const doiNhanDem = (khoa, chu_) => {
    const sl = $('nl-dem'), o = sl && [...sl.options].find(x => x.value === khoa); if (!o) return;
    o.textContent = chu_;
    const nut_ = sl.nextElementSibling; if (o.selected && nut_?.classList.contains('chon-nut')) nut_.firstChild.textContent = chu_;
  };
  root.datQc = (i, k, v) => { nl.khac[i][k] = v; if (k === 'name') doiNhanDem('k' + i, v.trim() || `Quy cách ${i + 2}`); };
  root.chonDungCu = function (id) {
    const i = nl.dungCu.indexOf(id);
    if (i >= 0) nl.dungCu.splice(i, 1);
    else { if (nl.dungCu.length >= TOI_DA_DC) return toast(`Tối đa ${TOI_DA_DC} dụng cụ — bỏ bớt một cái trước`); nl.dungCu.push(id); }   // thứ tự chọn = thứ tự trên POS
    veNl();
  };
  root.veNl = function () {
    const hop = $('o-pp').firstElementChild, cuon = $('o-pp').classList.contains('an') ? 0 : hop.scrollTop;   // vẽ lại không nhảy về đầu
    const tem = nl.quanKho && nl.trackingMode !== 'none', can = nl.quanKho && canDuoc();
    const bat = (t, k) => hang(t, '', gat(!!nl[k], `batNl('${k}',this)`, t));
    const o = (k, v, them = '') => `<input id="nl-${k}" value="${esc(v)}" oninput="datNl('${k}',this.value)" ${them}>`;
    const chon = (k, ds) => `<select id="nl-${k}" onchange="datNl('${k}',this.value)">${ds.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(nl[k]) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
    const theoDoi = [['unit', 'Tem từng gói'], ['batch', 'Tem theo lô'], ['none', 'Không dán tem']].filter(([k]) => !(nl.baoBi && k === 'unit'));
    const demDs = [['chinh', nl.qcTen.trim() || 'Quy cách chính'], ...nl.khac.map((p, i) => ['k' + i, p.name.trim() || `Quy cách ${i + 2}`]), ['goc', `${nl.unit} (đơn vị pha chế)`]];
    const khac = nl.khac.map((p, i) => `<div class="luoi-o ba">${truong('Quy cách khác', `<input id="qc-ten-${i}" value="${esc(p.name)}" placeholder="VD: thùng" oninput="datQc(${i},'name',this.value)">`)}
      ${truong(`Bằng (${esc(nl.unit)})`, `<input id="qc-he-${i}" type="number" inputmode="decimal" value="${esc(p.baseQty)}" oninput="datQc(${i},'baseQty',this.value)">`)}
      <button type="button" class="nut trang" onclick="boQc(${i})">Bỏ quy cách</button></div>`).join('');
    const dcDs = N.du.vessels.filter(v => v.active !== false || nl.dungCu.includes(v.id));
    const dungCu = !can ? '' : `<div class="truong" style="margin-top:12px"><span>Dụng cụ cân · chọn tối đa ${TOI_DA_DC}, theo thứ tự hiện trên quầy</span>
      <div class="chip" style="flex-wrap:wrap">${dcDs.length ? dcDs.map(v => { const t = nl.dungCu.indexOf(v.id); return `<button type="button" class="${t >= 0 ? 'on' : ''}" aria-pressed="${t >= 0}" onclick="chonDungCu(${q(v.id)})">${t >= 0 ? t + 1 + ' · ' : ''}${esc(v.name || v.code || v.id)}</button>`; }).join('') : '<span class="goi">Chưa khai dụng cụ đựng — khai ở Danh mục ▸ Bì cân.</span>'}</div></div>`;
    const biDs = [['', 'Không dùng bao gói gốc'], ...(N.du.packs || []).map(p => [p.id, p.name || p.id])];
    if (nl.biGoi && !biDs.some(([k]) => k === nl.biGoi)) biDs.push([nl.biGoi, '(mẫu bì đã xoá)']);
    mo(nl.id ? item(nl.id).name : 'Nguyên liệu mới', `<div class="luoi-o ba"><div class="ca2">${truong('Tên nguyên liệu', o('name', nl.name, 'placeholder="VD: Sữa tươi"'))}</div>
      ${nl.quanKho ? truong('Theo dõi tem', chon('trackingMode', theoDoi)) : ''}
      ${truong('Đơn vị pha chế', nl.id ? `<input value="${esc(nl.unit)}" disabled>` : chon('unit', STOCK_UNITS.map(u => [u, u])))}
      ${truong('Tên quy cách', o('qcTen', nl.qcTen, 'placeholder="VD: hộp"'))}${truong(`1 quy cách bằng (${esc(nl.unit)})`, o('qcHe', nl.qcHe, 'type="number" inputmode="decimal"'))}
      ${truong('Giá mỗi ' + esc(nl.qcTen || nl.unit), o('gia', nl.gia, 'type="number" inputmode="decimal"'))}${truong('Giá áp dụng từ', o('tuNgay', nl.tuNgay, `type="date" max="${dkey(vnDate())}"`))}
      ${truong(`Ngưỡng tối thiểu (${esc(nl.unit)})`, o('min', nl.min, 'type="number" inputmode="decimal"'))}
      ${nl.quanKho ? truong('Nhân viên đếm theo', chon('dem', demDs)) : ''}</div>
      ${khac}<button type="button" class="nut trang" style="margin-top:10px" onclick="themQc()">+ Thêm quy cách</button>
      <div class="luoi-o ba">${tem ? truong('Hạn sau mở (giờ, 0 = không)', o('han', nl.han, 'type="number" inputmode="numeric"')) + bat('In tem khi mở gói', 'printOpenLabel') + bat('Nấu nguyên gói', 'prepWholePack') : ''}
      ${bat('Quản lý tồn kho', 'quanKho')}${bat('NV kiểm kê', 'staffCounts')}${bat('Vật tư bao bì', 'baoBi')}
      ${nl.quanKho && laTheTich(nl.unit) ? truong('Tỉ trọng (g/ml) để cân được', `<input id="nl-tiTrong" type="number" inputmode="decimal" step="0.001" value="${esc(nl.tiTrong)}" placeholder="VD: 1,03" oninput="datTiTrong(this.value)">`) : ''}
      ${can ? truong('Bì bao gói gốc', chon('biGoi', biDs)) : ''}
      ${truong('Nhóm dễ nhầm', o('nhom', nl.nhom, 'placeholder="Không"'))}</div>
      ${dungCu}
      <div class="pp-chan"><span class="gian"></span><button class="nut trang" onclick="dong()">Huỷ</button><button class="nut" id="nl-luu" onclick="ghi(luuNl)">Lưu</button></div>`, 'rong');
    hop.scrollTop = cuon;
  };
  root.luuNl = async function (daHoi) {
    if (dangLuu) return;
    const name = nl.name.trim(), qcTen = nl.qcTen.trim(), he = Number(nl.qcHe) || 0;
    if (!name) return toast('Nhập tên nguyên liệu');
    if (qcTen && !(he > 0)) return toast('Nhập 1 quy cách bằng bao nhiêu');
    const khac = nl.khac.map(p => ({ name: p.name.trim(), baseQty: Number(p.baseQty) || 0 }));
    if (khac.some(p => !p.name || !(p.baseQty > 0))) return toast('Quy cách khác: nhập đủ tên và số lượng, hoặc bấm Bỏ quy cách');
    const tenQc = [qcTen, ...khac.map(p => p.name)].filter(Boolean);
    if (new Set(tenQc).size !== tenQc.length) return toast('Hai quy cách đang trùng tên');
    if (nl.tuNgay > dkey(vnDate())) return toast('Ngày áp dụng giá không được ở tương lai');
    const cu = nl.id ? item(nl.id) : null, coQc = !!qcTen && he > 0 && he !== 1;
    const packagingUnits = coQc ? [{ name: qcTen, baseQty: he }, ...khac] : khac;
    const cpu = (Number(nl.gia) || 0) / (coQc ? he : 1);
    const quanKho = nl.quanKho;
    const trackingMode = !quanKho ? 'none' : nl.baoBi && nl.trackingMode === 'unit' ? 'batch' : nl.trackingMode, tem = trackingMode !== 'none';
    const demQc = !quanKho || nl.dem === 'goc' ? null : nl.dem === 'chinh' ? (coQc ? packagingUnits[0] : null) : khac[Number(nl.dem.slice(1))] || null;
    const can = quanKho && canDuoc(), dcCo = N.du.vessels.length ? nl.dungCu.filter(id => N.du.vessels.some(v => v.id === id)) : nl.dungCu;
    const du = { name, minStock: Number(nl.min) || 0, costPerUnit: cpu, packagingUnits, staffCounts: nl.staffCounts, nhomDeNham: nhomDeNhamNorm(nl.nhom),
      isPackagingMaterial: nl.baoBi, stockManaged: quanKho,
      trackingMode, countUnitName: demQc ? demQc.name : '', openShelfLifeHours: tem ? Number(nl.han) || 0 : 0, printOpenLabel: tem && nl.printOpenLabel,
      prepWholePack: tem && !!demQc && demQc.baseQty > 1 && nl.prepWholePack,
      vesselIds: can ? dcCo.slice(0, TOI_DA_DC) : [], originalPackId: can ? nl.biGoi : '',
      ...(laTheTich(nl.unit) ? { densityGPerMl: Number(nl.tiTrong) > 0 ? Number(nl.tiTrong) : 0 } : {}) };
    if (tem && cu && !isTemTrackedItem(cu) && (Number(cu.currentStock) || 0) > 0 && !daHoi)
      return hoi('Bật tem?', `Từ giờ tồn = tổng các mã. Số đang ghi ${so(cu.currentStock)} ${esc(cu.unit || '')} chưa có mã nào nên sẽ không được tính.`, 'Bật tem', () => { root.veNl(); root.luuNl(true); });
    dangLuu = true; const nut_ = $('nl-luu'); if (nut_) nut_.disabled = true;
    try {
      if (cu) {
        const doiGia = Math.abs((Number(cu.costPerUnit) || 0) - cpu) > 1e-9;
        // Mốc giá + bản ghi nguyên liệu trong cùng một batch (như app cũ).
        await ensurePriceHistory();
        const moc = priceHistoryFor(nl.id)[0], lech = !!moc && Math.abs((Number(moc.price) || 0) - cpu) > 1e-9, st = root.fstore, batch = st.batch();
        batch.update(st.collection('inventory_items_gieogieo').doc(nl.id), { ...du, updatedAt: vnDate().toISOString() });
        if (doiGia || lech) batch.set(st.collection(PRICE_COLL).doc(), { itemId: nl.id, itemName: name, unit: cu.unit || '', price: cpu, oldPrice: doiGia ? Number(cu.costPerUnit) || 0 : Number(moc.price) || 0,
          effectiveFrom: nl.tuNgay, source: doiGia ? 'manual' : 'manual_backfill', poId: null, supplier: '', note: doiGia ? '' : 'Bù mốc giá từng ghi lỗi', by: 'management', createdAt: vnDate().toISOString() });
        await batch.commit();
        memoDropItems();
        if (doiGia || lech) { await ensurePriceHistory(true); logAudit('price_change', 'inventory_item', nl.id, { oldPrice: Number(cu.costPerUnit) || 0, newPrice: cpu, effectiveFrom: nl.tuNgay, source: 'manual' }); }
        dong(); toast('Đã lưu thay đổi');
        root.INVENTORY_ITEMS = root.INVENTORY_ITEMS.map(x => (x.id === nl.id ? { ...x, ...du } : x));
        if (doiGia) { await invalidateSalesCache('giá vốn nguyên liệu'); await recalcPrepCostsUsingItem(nl.id); }
      } else {
        const ref = await addInventoryItem({ ...du, unit: nl.unit, currentStock: 0, densityGPerMl: du.densityGPerMl || 0 });
        if (cpu > 0) await recordItemPriceChange({ itemId: ref.id, itemName: name, unit: nl.unit, newPrice: cpu, oldPrice: null, effectiveFrom: dkey(vnDate()), source: 'seed' })
          .catch(e => N.nhatKy.push('mốc giá gốc: ' + e.message));
        dong(); toast('Đã thêm nguyên liệu');
      }
    } catch (e) { loi(e); }
    finally { dangLuu = false; if (nut_) nut_.disabled = false; }
  };

  // ── Bán thành phẩm ──────────────────────────────────────────────────────
  const HAN = { hours: p => `HSD ${so(p.shelfLifeHours)} giờ`, endOfDay: () => 'HSD: cuối ca', none: () => 'Không hạn' };
  function theBtp(p) {
    const tat = p.active === false, ton = Number(p.currentStock) || 0, cu = (p.vesselIds || []).length;
    return oc({ ten: esc(p.name), ma: esc(p.code || ''), anh: esc(chuDau(p.name || '?')), mau: '#067647', so: `${so(ton)} ${esc(p.unit)}`, soPhu: 'đang tồn', lop: (ton < 0 ? 'am' : '') + (tat ? ' tat' : ''),
      nhan: [tat ? ['Ngừng sử dụng — POS không nấu được', 'vang'] : null, [(HAN[p.shelfLifeType] || HAN.endOfDay)(p)], p.prepTimeMinutes ? [`Nấu ~${so(p.prepTimeMinutes)} phút`] : null,
        cu ? [`Cân bằng ${cu} dụng cụ`, 'xanh'] : ['Chưa gắn dụng cụ cân', 'vang']],
      meta: `1 mẻ ra ${so(p.batchYield)} ${esc(p.unit)} · ${so(p.costPerUnit)}đ/${esc(p.unit)} · Cần/ngày ${so(p.dailyTarget)} ${esc(p.unit)}`, bam: `loCua(${q(p.id)})`,
      nut: nutSua(`ghi(()=>moBtp(${q(p.id)}))`) + nutGio(`lichSuBtp(${q(p.id)})`) + nutThem3(`ghi(()=>them3Btp(${q(p.id)}))`) });
  }
  root.loCua = async function (id) {
    const p = prep(id), view = root.QL_ALL ? N.quanDs[0].id : N.view;
    try {
      const ds = (await root.GieoData.collFor('prep_batches_gieogieo', view).where('prepId', '==', id).get()).docs.map(d => d.data())
        .filter(b => b.status === 'active' || b.status === 'cooking').sort((a, b) => String(a.finishedAt || a.createdAt || '').localeCompare(String(b.finishedAt || b.createdAt || '')));
      mo(p.name + ' · lô đang có', ds.length ? ds.map(b => hang(esc(b.batchCode || ''), (b.status === 'cooking' ? 'Đang nấu' : 'Nấu xong ' + gio(b.finishedAt)) + (b.expiresAt ? ' · HSD ' + gio(b.expiresAt) : ''), `<b>${so(b.qtyRemaining ?? b.unitBase)} ${esc(p.unit)}</b>`)).join('') : '<div class="trong">Chưa có lô nào đang dùng.</div>');
    } catch (e) { loi(e); }
  };
  root.them3Btp = function (id) {
    const p = prep(id), tat = p.active === false;
    mo(p.name, `<button class="chon" onclick="datDung('btp',${q(id)},${tat})"><span>${tat ? 'Dùng lại' : 'Ngừng sử dụng'}<small>${tat ? 'POS nấu lại được' : 'POS không nấu được nữa, giữ lịch sử'}</small></span></button>`);
  };

  let b = null;
  const conDungNl = dang => root.INVENTORY_ITEMS.filter(x => x.active !== false || x.id === dang);
  const DV_BTP = ['g', 'ml', 'cái', 'kg', 'l', 'miếng'];
  root.moBtp = function (id) {
    if (!conDungNl().length) return root.showError('Chưa có nguyên liệu — tạo nguyên liệu trước.');
    const p = id ? prep(id) : null;
    const max = Math.max(0, ...root.PREP_ITEMS.map(x => parseInt(String(x.code || '').replace(/\D/g, ''), 10) || 0));
    b = { id: id || null, code: p ? p.code || '' : 'CB' + pad(max + 1), name: p?.name || '', unit: p?.unit || 'g', yield: p?.batchYield || '', wastePct: p?.wastePct || 0,
      shelfLifeType: p?.shelfLifeType || 'endOfDay', shelfLifeHours: p?.shelfLifeHours || '', prep: p?.prepTimeMinutes || '', can: p?.dailyTarget || '', vesselId: (p?.vesselIds || [])[0] || '',
      nhom: p?.nhomDeNham || '', huongDan: p?.instructions || '',
      dong: p ? (p.batchInputs || []).map(x => ({ ...x })) : [{ itemId: conDungNl()[0].id, qty: '' }] };
    veBtp();
  };
  root.datBtp = (k, v) => { b[k] = v; if (k === 'shelfLifeType' || k === 'unit') veBtp(); else tinhBtp(); };
  root.dongBtp = (i, k, v) => { b.dong[i][k] = v; if (k === 'itemId') veBtp(); else tinhBtp(); };
  root.themDongBtp = () => { b.dong.push({ itemId: conDungNl()[0].id, qty: '' }); veBtp(); };
  root.boDongBtp = i => { b.dong.splice(i, 1); veBtp(); };
  function tinhBtp() {
    const von = computePrepCost(b.dong, Number(b.yield) || 0);
    const t = $('btp-tong'); if (t) { t.textContent = `Chi phí mẻ ${tien(von.totalInputCost)}`; $('btp-gia').textContent = `${so(von.costPerUnit)}đ/${b.unit}`; }
  }
  root.veBtp = function () {
    const o = (k, v, them = '') => `<input id="btp-${k}" value="${esc(v)}" oninput="datBtp('${k}',this.value)" ${them}>`;
    const chon = (k, ds) => `<select id="btp-${k}" onchange="datBtp('${k}',this.value)">${ds.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(b[k]) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
    const dongs = b.dong.map((d, i) => `<div class="tp-dong"><select aria-label="Thành phần ${i + 1}" onchange="dongBtp(${i},'itemId',this.value)">${conDungNl(d.itemId).map(x => `<option value="${esc(x.id)}" ${x.id === d.itemId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
      <input id="btp-sl${i}" type="number" inputmode="decimal" aria-label="Định lượng" value="${esc(d.qty)}" oninput="dongBtp(${i},'qty',this.value)"><em>${esc(item(d.itemId)?.unit || '')}</em><button class="tp-x" aria-label="Xoá dòng" onclick="boDongBtp(${i})">✕</button></div>`).join('');
    mo(b.id ? prep(b.id).name : 'Bán thành phẩm mới', `<div class="hai-cot"><div class="khoi"><div class="khoi-dau"><b>Công thức mẻ</b><small>cho 1 lần nấu</small></div>${dongs}
        <button class="tp-them" onclick="themDongBtp()">+ Thêm thành phần</button><div class="tp-tong"><span id="btp-tong"></span><b id="btp-gia"></b></div></div>
      <div class="luoi-o" style="margin-top:0">${truong('Mã CB', o('code', b.code))}${truong('Đơn vị thành phẩm', chon('unit', DV_BTP.map(u => [u, u])))}<div class="ca2">${truong('Tên thành phẩm', o('name', b.name))}</div>
        ${truong('Một mẻ thu được', o('yield', b.yield, 'type="number" inputmode="decimal"'))}${truong('Hao hụt dự kiến (%)', o('wastePct', b.wastePct, 'type="number" inputmode="decimal"'))}
        ${truong('Hạn dùng', chon('shelfLifeType', [['hours', 'Theo giờ'], ['endOfDay', 'Cuối ca'], ['none', 'Không hạn']]))}${b.shelfLifeType === 'hours' ? truong('Số giờ', o('shelfLifeHours', b.shelfLifeHours, 'type="number" inputmode="numeric"')) : ''}
        ${truong('Cần mỗi ngày', o('can', b.can, 'type="number" inputmode="numeric"'))}${truong('Thời gian nấu (phút)', o('prep', b.prep, 'type="number" inputmode="numeric"'))}
        ${truong('Nhóm dễ nhầm', o('nhom', b.nhom, 'placeholder="Không"'))}
        <div class="ca2">${vesselUnitSupported(b.unit) ? truong('Dụng cụ đựng', chon('vesselId', [['', 'Không cân'], ...N.du.vessels.map(v => [v.id, v.name || v.code || v.id])])) : ''}</div>
        <div class="ca2">${truong('Cách chế biến', `<textarea id="btp-huongDan" oninput="datBtp('huongDan',this.value)">${esc(b.huongDan)}</textarea>`)}</div></div></div>
      <div class="pp-chan"><span class="gian"></span><button class="nut trang" onclick="dong()">Huỷ</button><button class="nut" id="btp-luu" onclick="ghi(luuBtp)">Lưu</button></div>`, 'to');
    tinhBtp();
  };
  root.luuBtp = async function (daHoi) {
    if (dangLuu) return;
    const inputs = b.dong.filter(r => r.itemId && Number(r.qty) > 0).map(r => ({ ...r, qty: Number(r.qty) }));
    if (!b.name.trim()) return toast('Nhập tên thành phẩm');
    if (!(Number(b.yield) > 0)) return toast('Nhập lượng thu được của một mẻ');
    if (!inputs.length) return toast('Cần ít nhất 1 nguyên liệu đầu vào');
    if (b.shelfLifeType === 'hours' && !(Number(b.shelfLifeHours) > 0)) return toast('Hạn theo giờ thì phải nhập số giờ');
    const cu = b.id ? prep(b.id) : null;
    if (cu && cu.unit && cu.unit !== b.unit && (Number(cu.currentStock) || 0) !== 0 && !daHoi)
      return hoi('Đổi đơn vị khi đang còn tồn?', `Còn ${so(cu.currentStock)} ${esc(cu.unit)} đang đo bằng đơn vị cũ; hệ thống không tự quy đổi. Nên dùng hết hoặc bỏ lô cũ trước.`, 'Vẫn đổi', () => { root.veBtp(); root.luuBtp(true); });
    const yieldTinh = cu ? prepEffectiveYield({ ...cu, batchYield: Number(b.yield) }) : Number(b.yield);
    const data = { code: b.code.trim(), name: b.name.trim(), unit: b.unit, wastePct: Number(b.wastePct) || 0, batchYield: Number(b.yield), batchInputs: inputs,
      costPerUnit: computePrepCost(inputs, yieldTinh).costPerUnit, shelfLifeType: b.shelfLifeType, shelfLifeHours: b.shelfLifeType === 'hours' ? Number(b.shelfLifeHours) || 0 : 0,
      prepTimeMinutes: Number(b.prep) || 0, dailyTarget: Number(b.can) || 0,
      vesselIds: vesselUnitSupported(b.unit) && b.vesselId ? [b.vesselId, ...(cu?.vesselIds || []).slice(1).filter(x => x !== b.vesselId)] : [],
      instructions: b.huongDan.trim(), nhomDeNham: nhomDeNhamNorm(b.nhom) };
    dangLuu = true; const nut_ = $('btp-luu'); if (nut_) nut_.disabled = true;
    try {
      if (cu) {
        // Đổi công thức thì ghi mốc lịch sử cùng một batch với công thức mới (như app cũ).
        const truoc = { i: cu.batchInputs || [], y: Number(cu.batchYield) || 0 }, doi = JSON.stringify(truoc) !== JSON.stringify({ i: data.batchInputs, y: data.batchYield });
        const st = root.fstore, batch = st.batch();
        if (doi) batch.set(st.collection(PREP_RECIPE_HIST_COLL).doc(), { prepId: b.id, oldBatchInputs: truoc.i, oldBatchYield: truoc.y, newBatchInputs: data.batchInputs, newBatchYield: data.batchYield,
          effectiveFrom: dkey(vnDate()), by: 'management', createdAt: vnDate().toISOString() });
        batch.update(st.collection('prep_items_gieogieo').doc(b.id), { ...data, updatedAt: vnDate().toISOString() });
        await batch.commit();
        memoDropPreps();
        if (doi) { await ensurePrepRecipeHistory(true).catch(() => {}); logAudit('prep_recipe_change', 'prep_item', b.id, { effectiveFrom: dkey(vnDate()) }); }
        logAudit('update', 'prep_item', b.id, data);
      } else {
        const ref = await addPrepItem(data);
        logAudit('create', 'prep_item', ref.id, data);
      }
      dong(); toast(cu ? 'Đã lưu' : 'Đã thêm thành phẩm');
    } catch (e) { loi(e); }
    finally { dangLuu = false; if (nut_) nut_.disabled = false; }
  };
})(window);
