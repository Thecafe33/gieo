// Quản lý Gieo mới ▸ Món & ưu đãi: Món và Topping.
// Ghi đúng khuôn app cũ: menu / topping ở RT; công thức qua saveRecipe (có mốc lịch sử), GOGS topping qua saveToppingRecipe.
(function (root) {
  'use strict';
  const N = root.NoiQL;
  if (!N) return;
  const D = { menu: null, togo: null, top: null, ct: {}, ctTop: {}, bb: {}, bbMon: {}, bbLuat: [] };
  N.du.mon = D;
  const so = n => Number(n || 0).toLocaleString('vi-VN', { maximumFractionDigits: 2 });
  const q = s => esc(JSON.stringify(String(s)));
  const loi = e => root.showError((e && (e.message || e.code)) || String(e));
  const nl = id => root.INVENTORY_ITEMS.find(x => x.id === id);
  const btp = id => root.PREP_ITEMS.find(x => x.id === id);
  // POS đọc menu To Go; chưa có món To Go nào thì POS đọc menu chung — sửa đúng nhánh POS đang đọc.
  const nhanh = () => (!Object.keys(D.togo || {}).length && Object.keys(D.menu || {}).length ? 'menu_gieogieo' : 'menu_togo_gieogieo');
  const dsMon = () => Object.entries((nhanh() === 'menu_gieogieo' ? D.menu : D.togo) || {}).map(([id, v]) => ({ id, ...v })).filter(m => m.name);
  const dsTop = () => Object.entries(D.top || {}).map(([id, v]) => ({ id, ...v })).filter(t => t.name);
  const mauOk = c => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : '#0c3f79');
  let dang = false;

  N.batPhan.push(async () => {
    const rt = (path, khoa) => new Promise((ok, hong) => N.db.ref(path).on('value', s => { D[khoa] = s.val() || {}; ok(); N.veLai(); }, hong));
    const fs = (ten, khoa) => new Promise((ok, hong) => root.fstore.collection(ten).onSnapshot(s => { const o = {}; s.forEach(d => { o[d.id] = d.data(); }); D[khoa] = o; ok(); N.veLai(); }, hong));
    await Promise.all([
      rt('menu_gieogieo', 'menu'), rt('menu_togo_gieogieo', 'togo'), rt('toppings_gieogieo', 'top'),
      fs('recipes_gieogieo', 'ct'), fs('topping_recipes_gieogieo', 'ctTop'),
      fs('packaging_presets_gieogieo', 'bb'), fs('packaging_item_overrides_gieogieo', 'bbMon'), fs('packaging_rules_gieogieo', 'bbLuat'),
    ]);
  });

  // ── Giá vốn ─────────────────────────────────────────────────────────────
  const loaiDong = r => (r.refType === 'prep' || r.refType === 'topping' ? r.refType : 'item');
  const maDong = r => (loaiDong(r) === 'prep' ? r.prepId : loaiDong(r) === 'topping' ? r.toppingId : r.itemId);
  const tenTop = id => D.top?.[id]?.name || '(topping đã xoá)';
  const tenDong = (loai, id) => (loai === 'item' ? nl(id)?.name : loai === 'prep' ? btp(id)?.name : D.top?.[id]?.name) || '(đã xoá)';
  const dvDong = (loai, id) => (loai === 'item' ? nl(id)?.unit : loai === 'prep' ? btp(id)?.unit : 'phần') || '';
  const giaDong = (loai, id) => Number(loai === 'item' ? nl(id)?.costPerUnit : loai === 'prep' ? btp(id)?.costPerUnit : giaTop(id)) || 0;
  const giaTop = id => { const r = D.ctTop[id]; return r ? computeToppingCost(r.batchInputs, r.batchYield, r.yieldMode, r.qtyPerServing).costPerServing : 0; };
  const giaCt = rows => (rows || []).reduce((s, r) => s + giaDong(loaiDong(r), maDong(r)) * (Number(r.qty) || 0), 0);
  const khoaSize = (sizes, s) => Object.keys(sizes || {}).find(k => k.trim().toUpperCase() === s) || s;
  const dongSize = (id, s) => { const sizes = D.ct['togo:' + id]?.sizes; return (sizes && sizes[khoaSize(sizes, s)]) || []; };
  // Có bao bì theo quy tắc vật tư thì bộ theo size không còn đúng — chỉ tính nguyên liệu.
  const giaBaoBi = (id, s) => {
    if (Object.keys(D.bbLuat).length) return null;
    const ov = D.bbMon['togo:' + id]?.sizes?.[s]?.noTopping?.items;
    const ds = ov && ov.length ? ov : D.bb[s]?.items || [];
    return ds.reduce((t, r) => t + (Number(r.qty) || 0) * (Number(nl(r.itemId)?.costPerUnit) || 0), 0);
  };
  const pt = (von, ban) => (ban ? Math.round(von / ban * 100) + '%' : '');

  // ── Màn ─────────────────────────────────────────────────────────────────
  const luoi = ds => `<div class="ds">${ds.join('')}</div>`;
  const dau = () => tabs([['mon', 'Món'], ['top', 'Topping'], ['bb', 'Bao bì'], ['km', 'Khuyến mãi']], monTab, 'monTab');
  function theMonThat(m) {
    const coCt = ['M', 'L'].some(s => dongSize(m.id, s).length), s = m.priceM ? 'M' : 'L', gia = m.priceM || m.priceL;
    const von = giaCt(dongSize(m.id, s)) + (giaBaoBi(m.id, s) || 0);
    const chon = m.pickTopping && m.pickTopping.n;
    return oc({ nen: 1, ten: esc(m.name), anh: esc(chuDau(m.name)), mau: mauOk(m.color),
      nhan: [coCt ? null : ['Chưa có công thức', 'vang'], chon ? [`Khách tự chọn ${Number(chon)} topping`] : null],
      o: [['Size M', m.priceM ? tien(m.priceM) : 'Không bán'], ['Size L', m.priceL ? tien(m.priceL) : 'Không bán']],
      meta: coCt ? `Giá vốn size ${s} <b>${tien(Math.round(von))}</b> · ${pt(von, gia)}` : 'Chưa trừ kho khi bán',
      bam: `ghi(()=>moMon(${q(m.id)}))`, nut: nutSua(`ghi(()=>moMon(${q(m.id)}))`) + nutGio(`monLichSu(${q(m.id)})`) });
  }
  function theTopThat(t) {
    const r = D.ctTop[t.id], von = giaTop(t.id);
    return oc({ ten: esc(t.name), so: tien(Number(t.priceTogo) || 0), soPhu: 'giá bán', nhan: [r ? null : ['Chưa khai giá vốn', 'vang']],
      meta: [r ? esc((r.batchInputs || []).map(x => tenDong(loaiDong(x), maDong(x))).join(' + ')) : 'Chưa trừ kho khi bán', r ? `Giá vốn/lần thêm: <b>${tien(Math.round(von))}</b> · ${pt(von, Number(t.priceTogo))}` : ''],
      bam: `ghi(()=>moTop(${q(t.id)}))`, nut: nutSua(`ghi(()=>moTop(${q(t.id)}))`) + nutXoa(`ghi(()=>xoaTop(${q(t.id)}))`, 'Xoá topping') });
  }
  root.manMon = function () {
    if (monTab === 'mon') {
      const ds = dsMon().sort((a, b) => String(a.name).localeCompare(b.name, 'vi'));
      const nhom = [...new Set(ds.map(m => m.type || 'Khác'))].sort((a, b) => a.localeCompare(b, 'vi'));
      if (nhomMon !== 'all' && !nhom.includes(nhomMon)) nhomMon = 'all';
      const chip = `<div class="chip">${['all', ...nhom].map(n => `<button class="${nhomMon === n ? 'on' : ''}" onclick="nhomMon=${q(n)};ve(true)">${n === 'all' ? 'Tất cả' : esc(n)}</button>`).join('')}</div>`;
      return dau() + dauDs('Món đang khai', ds.length, 'Thêm món', 'moMon()') + (ds.length ? chip + nhom.filter(n => nhomMon === 'all' || n === nhomMon).map(n => `<div class="nhom-mn">${esc(n)}</div>` + luoi(ds.filter(m => (m.type || 'Khác') === n).map(theMonThat))).join('') : '<div class="the"><div class="trong">Chưa có món nào.</div></div>');
    }
    if (monTab === 'top') { const ds = dsTop(); return dau() + dauDs('Topping', ds.length, 'Thêm topping', 'moTop()') + (ds.length ? luoi(ds.map(theTopThat)) : '<div class="the"><div class="trong">Chưa có topping nào.</div></div>'); }
    return dau() + '<div class="the"><div class="trong">Chưa nối trong bản thử.</div></div>';
  };

  // ── Bảng thành phần ─────────────────────────────────────────────────────
  let f = null; // bản nháp đang sửa
  const chonTp = (nguon, r) => {
    const dangMa = loaiDong(r) + ':' + maDong(r);
    const nhom = [['item', 'Nguyên liệu', root.INVENTORY_ITEMS.filter(x => x.active !== false || x.id === r.itemId)], ['prep', 'Bán thành phẩm', root.PREP_ITEMS.filter(x => x.active !== false || x.id === r.prepId)], ['topping', 'Topping', dsTop()]].filter(x => nguon.includes(x[0]));
    const co = nhom.some(([l, , ds]) => ds.some(x => l + ':' + x.id === dangMa));
    return (co ? '' : `<option value="${esc(dangMa)}" selected>${maDong(r) ? '(đã xoá)' : 'Chọn thành phần'}</option>`)
      + nhom.map(([l, t, ds]) => `<optgroup label="${t}">${ds.map(x => `<option value="${esc(l + ':' + x.id)}" ${dangMa === l + ':' + x.id ? 'selected' : ''}>${esc(x.name)}${x.active === false ? ' (ngừng dùng)' : ''}</option>`).join('')}</optgroup>`).join('');
  };
  const bang = n => f.nhom[n].map((r, j) => `<div class="tp-dong"><select aria-label="Thành phần ${j + 1}" onchange="monDoi('${n}',${j},'ma',this.value)">${chonTp(f.nguon, r)}</select><input type="number" inputmode="decimal" aria-label="Định lượng dòng ${j + 1}" value="${r.qty || ''}" oninput="monDoi('${n}',${j},'qty',this.value)"><em>${esc(dvDong(loaiDong(r), maDong(r)))}</em><button class="tp-x" aria-label="Xoá dòng ${j + 1}" onclick="monBo('${n}',${j})">✕</button></div>`).join('')
    + `<button class="tp-them" onclick="monThem('${n}')">+ Thêm thành phần</button><div class="tp-tong"><span id="tt-${n}"></span><b id="tg-${n}"></b></div>`;
  const khung = n => `<div id="tp-${n}">${bang(n)}</div>`;
  const veBang = n => { $('tp-' + n).innerHTML = bang(n); tinh(); };
  root.monBo = (n, j) => { f.nhom[n].splice(j, 1); veBang(n); };
  root.monThem = n => { f.nhom[n].push({ refType: 'item', itemId: '', qty: 0 }); veBang(n); };
  root.monDoi = function (n, j, o, v) {
    const r = f.nhom[n][j];
    if (o === 'qty') { r.qty = Number(v) || 0; tinh(); return; }
    const i = v.indexOf(':'), l = v.slice(0, i), id = v.slice(i + 1);
    delete r.itemId; delete r.prepId; delete r.toppingId;
    r.refType = l; r[l === 'prep' ? 'prepId' : l === 'topping' ? 'toppingId' : 'itemId'] = id;
    veBang(n);
  };
  function tinh() {
    if (!f) return;
    Object.keys(f.nhom).forEach(n => {
      if (!$('tt-' + n)) return;
      const von = giaCt(f.nhom[n]);
      if (f.kieu === 'mon') {
        const bb = giaBaoBi(f.id, n), tong = von + (bb || 0);
        $('tt-' + n).textContent = bb === null ? 'Giá vốn nguyên liệu (chưa gồm bao bì)' : `Giá vốn (gồm bao bì ${tien(Math.round(bb))})`;
        $('tg-' + n).textContent = `${tien(Math.round(tong))} ${f.gia[n] ? '· ' + pt(tong, f.gia[n]) : ''}`;
      } else {
        const c = computeToppingCost(f.nhom[n], f.ra, f.cach, f.moiPhan);
        $('tt-' + n).textContent = `Chi phí mẻ ${tien(Math.round(c.totalInputCost))}`;
        $('tg-' + n).textContent = `${tien(Math.round(c.costPerServing))}/phần ${f.gia ? '· ' + pt(c.costPerServing, f.gia) : ''}`;
      }
    });
  }
  const nhap = () => f;
  const sachDong = ds => ds.filter(r => maDong(r) && Number(r.qty) > 0).map(r => ({ ...r, qty: Number(r.qty) }));
  const chan = (viec, them = '') => `<div class="pp-chan">${them}<span class="gian"></span><button class="nut trang" onclick="dong()">Huỷ</button><button class="nut" id="mon-luu" onclick="${viec}">Lưu</button></div>`;
  async function luu(lam) {
    if (dang) return toast('Đang lưu thao tác trước, đợi chút rồi bấm lại');
    dang = true; if ($('mon-luu')) $('mon-luu').disabled = true;
    try { await lam(); }
    catch (e) { loi(e); }
    finally { dang = false; if ($('mon-luu')) $('mon-luu').disabled = false; }
  }

  // ── Món ─────────────────────────────────────────────────────────────────
  root.moMon = function (id) {
    const m = id ? dsMon().find(x => x.id === id) : null, cu = m?.pickTopping;
    const nhom = {};
    ['M', 'L'].forEach(s => { nhom[s] = m ? dongSize(id, s).map(r => ({ ...r })) : []; });
    f = { kieu: 'mon', id: id || null, nguon: ['item', 'prep', 'topping'], nhom, gia: { M: Number(m?.priceM) || 0, L: Number(m?.priceL) || 0 }, mau: m?.color || MN_COLORS[0], chon: !!cu, ctCu: JSON.stringify([sachDong(nhom.M), sachDong(nhom.L)]) };
    if (sizeCt !== 'L') sizeCt = 'M';
    const cot = s => `<div class="khoi ${sizeCt === s ? 'on' : ''}" data-s="${s}"><div class="khoi-dau"><b>Công thức size ${s}</b><small>mỗi ly</small></div>${khung(s)}</div>`;
    const oGia = s => truong('Giá size ' + s, `<input id="mn-g${s}" inputmode="numeric" value="${f.gia[s] ? soVN(f.gia[s]) : ''}" oninput="monGia('${s}',this)">`);
    mo(m ? m.name : 'Món mới', `<div class="luoi-o">${truong('Tên món', `<input id="mn-ten" value="${esc(m?.name || '')}">`)}${truong('Nhóm', `<input id="mn-nhom" value="${esc(m?.type || '')}">`)}${oGia('M')}${oGia('L')}</div>
      <div class="truong" style="margin-top:12px"><span>Màu thẻ ở quầy</span><div style="display:flex;gap:10px;flex-wrap:wrap">${MN_COLORS.map(c => `<button type="button" aria-label="Màu ${c}" aria-pressed="${c === f.mau}" data-mau="${c}" onclick="monMau('${c}')" style="width:36px;height:36px;border-radius:12px;background:${c};outline:${c === f.mau ? '3px solid var(--chu,#111)' : '0'};outline-offset:2px"></button>`).join('')}</div></div>
      <div class="hang"><span class="chu">Khách tự chọn topping<small>Không tính thêm tiền</small></span>${gat(f.chon, 'monBatChon(this)', 'Khách tự chọn topping')}</div>
      <div id="mn-chon" ${f.chon ? '' : 'hidden'}>${truong('Số topping được chọn', `<input id="mn-n" type="number" inputmode="numeric" value="${cu?.n || 1}">`)}<div class="chip" style="flex-wrap:wrap">${dsTop().map(t => `<button type="button" data-tp="${esc(t.id)}" class="${(cu?.toppingIds || []).includes(t.id) ? 'on' : ''}" onclick="this.classList.toggle('on')">${esc(t.name)}</button>`).join('') || 'Chưa có topping nào.'}</div></div>
      <div class="seg ct-chon">${['M', 'L'].map(s => `<button class="${sizeCt === s ? 'on' : ''}" onclick="ctSize('${s}',this)">Size ${s}</button>`).join('')}</div>
      <div class="hai-cot ct-2">${cot('M')}${cot('L')}</div>${chan('monLuu()', m ? `<button class="nut trang" onclick="monXoa(${q(id)})">Xoá món</button>` : '')}`, 'to');
    tinh();
  };
  root.monGia = (s, o) => { f.gia[s] = soNhap(o); tinh(); };
  root.monMau = c => { f.mau = c; document.querySelectorAll('#pp-noi [data-mau]').forEach(b => { const on = b.dataset.mau === c; b.setAttribute('aria-pressed', on); b.style.outline = on ? '3px solid var(--chu,#111)' : '0'; }); };
  root.monBatChon = nut => { f.chon = !f.chon; nut.classList.toggle('on', f.chon); nut.setAttribute('aria-checked', f.chon); $('mn-chon').hidden = !f.chon; };
  // Lúc đang lưu người dùng có thể đóng rồi mở món khác: giữ bản nháp của lần bấm này, và chỉ đóng đúng cửa sổ của nó.
  const cuaSo = id => { const o = $(id); return () => { if (o.isConnected) dong(); }; };
  root.monLuu = () => luu(async () => {
    const f = nhap(), dongHop = cuaSo('mn-ten');
    const ten = $('mn-ten').value.trim();
    if (!ten) return toast('Vui lòng nhập tên món');
    if (!f.gia.M && !f.gia.L) return toast('Vui lòng nhập ít nhất 1 giá');
    const node = nhanh(), cu = f.id ? (node === 'menu_gieogieo' ? D.menu : D.togo)[f.id] : {};
    const data = { ...cu, name: ten, type: $('mn-nhom').value.trim(), color: f.mau, priceM: f.gia.M || 0, priceL: f.gia.L || 0 };
    delete data.pickTopping;
    if (f.chon) {
      const n = Math.floor(Number($('mn-n').value)) || 0, ids = [...document.querySelectorAll('#mn-chon [data-tp].on')].map(b => b.dataset.tp);
      if (n < 1) return toast('Nhập số topping khách được chọn (≥ 1)');
      if (!ids.length) return toast('Chọn ít nhất 1 topping cho khách chọn');
      data.pickTopping = { n, toppingIds: ids };
    }
    const M = sachDong(f.nhom.M), L = sachDong(f.nhom.L), doiCt = JSON.stringify([M, L]) !== f.ctCu;
    // Món mới chỉ hiện ở quầy SAU khi lưu được công thức: lỗi giữa chừng thì làm lại cũng không ra hai món.
    const id = f.id || N.db.ref(node).push().key, ref = N.db.ref(node + '/' + id);
    if (f.id) await ref.set(data);
    if (doiCt) {
      const sizes = { ...(D.ct['togo:' + id]?.sizes || {}) };
      if (M.length || sizes[khoaSize(sizes, 'M')]) sizes[khoaSize(sizes, 'M')] = M;
      if (L.length || sizes[khoaSize(sizes, 'L')]) sizes[khoaSize(sizes, 'L')] = L;
      await saveRecipe('togo:' + id, sizes);
      await invalidateSalesCache('định mức món');
    }
    if (!f.id) await ref.set(data);
    logAudit(f.id ? 'update' : 'create', 'menu_item', id, { name: ten });
    dongHop(); toast(f.id ? 'Đã cập nhật món' : 'Đã thêm món');
  });
  root.monXoa = function (id) {
    const node = nhanh(), m = dsMon().find(x => x.id === id);
    hoi('Xoá món?', `Xoá «${esc(m.name)}» khỏi menu bán. Công thức vẫn giữ.`, 'Xoá món', async () => {
      try { await N.db.ref(node + '/' + id).remove(); logAudit('delete', 'menu_item', id, { name: m.name }); toast('Đã xoá món'); }
      catch (e) { loi(e); }
    }, true);
  };
  root.monLichSu = async function (id) {
    const m = dsMon().find(x => x.id === id);
    try {
      const s = await root.fstore.collection(RECIPE_HIST_COLL).where('menuRefKey', '==', 'togo:' + id).get();
      const ds = s.docs.map(d => d.data()).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      const ke = sizes => Object.entries(sizes || {}).map(([k, rows]) => `${k}: ${(rows || []).map(r => `${tenDong(loaiDong(r), maDong(r))} ${so(r.qty)} ${dvDong(loaiDong(r), maDong(r))}`).join(', ') || 'trống'}`).join(' · ');
      mo('Lịch sử công thức · ' + m.name, ds.map(h => `<div class="dong">Áp dụng từ ${esc(h.effectiveFrom || '')}<small>Trước: ${esc(ke(h.oldSizes))}</small><small>Sau: ${esc(ke(h.newSizes))}</small></div>`).join('') || '<div class="trong">Công thức chưa đổi lần nào.</div>', 'rong');
    } catch (e) { loi(e); }
  };

  // ── Topping ─────────────────────────────────────────────────────────────
  root.moTop = function (id) {
    const t = id ? D.top[id] : null, r = id ? D.ctTop[id] : null;
    f = { kieu: 'top', id: id || null, nguon: ['item', 'prep'], nhom: { p: (r?.batchInputs || []).map(x => ({ ...x })) }, gia: Number(t?.priceTogo) || 0, cach: r?.yieldMode || 'servings', ra: Number(r?.batchYield) || 0, moiPhan: Number(r?.qtyPerServing) || 0, dv: r?.yieldUnit || 'g' };
    f.ctCu = JSON.stringify([sachDong(f.nhom.p), f.cach, f.ra, f.moiPhan, f.dv]);
    mo(t ? t.name : 'Topping mới', `<div class="luoi-o">${truong('Tên topping', `<input id="tp-ten" value="${esc(t?.name || '')}">`)}${truong('Giá bán', `<input id="tp-gia" inputmode="numeric" value="${f.gia ? soVN(f.gia) : ''}" oninput="topGia(this)">`)}</div>
      <div class="khoi"><div class="khoi-dau"><b>Công thức một mẻ</b><small>dùng để trừ kho và tính giá vốn</small></div>${khung('p')}</div>
      <div class="seg">${[['servings', 'Đếm theo phần'], ['weight', 'Cân theo g / ml']].map(([k, ten]) => `<button class="${f.cach === k ? 'on' : ''}" data-cach="${k}" onclick="topCach('${k}',this)">${ten}</button>`).join('')}</div>
      <div class="luoi-o">${truong('Một mẻ thu được', `<input id="tp-ra" type="number" inputmode="decimal" value="${f.ra || ''}" oninput="topSo('ra',this.value)">`)}
      <div id="tp-can" style="display:contents">${topCan()}</div></div>${chan('topLuu()')}`);
    tinh();
  };
  const topCan = () => (f.cach === 'weight' ? truong('Đơn vị cân', `<input id="tp-dv" value="${esc(f.dv)}" oninput="topDv(this.value)">`) + truong('Mỗi phần dùng', `<input id="tp-moi" type="number" inputmode="decimal" value="${f.moiPhan || ''}" oninput="topSo('moiPhan',this.value)">`) : '');
  root.topGia = o => { f.gia = soNhap(o); tinh(); };
  root.topSo = (k, v) => { f[k] = Number(v) || 0; tinh(); };
  root.topDv = v => { f.dv = v; };
  root.topCach = (k, nut) => { f.cach = k; nut.parentNode.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === nut)); $('tp-can').innerHTML = topCan(); tinh(); };
  root.topLuu = () => luu(async () => {
    const f = nhap(), dongHop = cuaSo('tp-ten');
    const ten = $('tp-ten').value.trim();
    if (!ten) return toast('Vui lòng nhập tên topping');
    const vao = sachDong(f.nhom.p), doiCt = JSON.stringify([vao, f.cach, f.ra, f.moiPhan, f.dv]) !== f.ctCu;
    // Bỏ hết dòng = bỏ hẳn công thức (quầy thôi trừ kho); dòng còn đó mà thiếu số thì là nhập dở, không được hiểu thành bỏ.
    const boCt = !!f.id && !f.nhom.p.length && !!D.ctTop[f.id];
    if (f.nhom.p.length && !vao.length) return toast('Chọn thành phần và nhập định lượng, hoặc bấm ✕ để bỏ dòng');
    if (doiCt && vao.length) {
      if (!(f.ra > 0)) return toast('Nhập sản lượng mẻ');
      if (f.cach === 'weight' && !(f.moiPhan > 0)) return toast('Nhập số g / ml dùng cho mỗi phần');
    }
    const id = f.id || N.db.ref('toppings_gieogieo').push().key, ref = N.db.ref('toppings_gieogieo/' + id), cu = f.id ? D.top[f.id] : {};
    // Quầy chỉ đọc priceTogo; priceTại chỗ cũ giữ nguyên.
    const ghiTop = () => ref.set({ ...cu, name: ten, price: f.id ? Number(cu.price) || 0 : f.gia, priceTogo: f.gia });
    if (f.id) await ghiTop();
    if (doiCt && vao.length) {
      const c = computeToppingCost(vao, f.ra, f.cach, f.moiPhan);
      await saveToppingRecipe(id, { toppingName: ten, batchInputs: vao, yieldMode: f.cach, batchYield: f.ra, yieldUnit: f.cach === 'weight' ? f.dv : '', qtyPerServing: f.cach === 'weight' ? f.moiPhan : 0, note: D.ctTop[id]?.note || '', costPerBatchUnit: c.costPerBatchUnit, costPerServing: c.costPerServing });
      await invalidateSalesCache('GOGS topping');
    }
    if (boCt) {
      await root.fstore.collection('topping_recipes_gieogieo').doc(id).delete();
      logAudit('delete', 'topping_recipe', id, {});
      await invalidateSalesCache('xoá GOGS topping');
    }
    if (!f.id) await ghiTop();
    logAudit(f.id ? 'update' : 'create', 'topping', id, { name: ten });
    dongHop(); toast(boCt ? 'Đã lưu, topping này không còn trừ kho' : f.id ? 'Đã cập nhật topping' : 'Đã thêm topping');
  });
  root.xoaTop = function (id) {
    const t = D.top[id];
    hoi('Xoá topping?', `Xoá «${esc(t.name || '')}» khỏi danh sách bán. Công thức mẻ vẫn giữ.`, 'Xoá topping', async () => {
      try { await N.db.ref('toppings_gieogieo/' + id).remove(); logAudit('delete', 'topping', id, { name: t.name }); toast('Đã xoá topping'); }
      catch (e) { loi(e); }
    }, true);
  };
})(window);
