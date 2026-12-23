// Quản lý Gieo mới ▸ Món & ưu đãi: Bao bì (theo size, ngoại lệ theo món) và Khuyến mãi (togoSettings, gợi ý bán).
// Ghi đúng khuôn app cũ. Chưa nối: quy tắc bao bì theo vật tư, túi & khay theo đơn, chiến dịch, upsale, cặp topping.
(function (root) {
  'use strict';
  const N = root.NoiQL;
  if (!N || !N.du.mon) return;
  const D = N.du.mon, K = { tg: null, tro: null };
  const q = s => esc(JSON.stringify(String(s)));
  const loi = e => root.showError((e && (e.message || e.code)) || String(e));
  const nl = id => root.INVENTORY_ITEMS.find(x => x.id === id);
  const monDs = () => { const togo = D.togo || {}, menu = D.menu || {}; return Object.entries(Object.keys(togo).length ? togo : menu).filter(([, v]) => v.name).map(([id, v]) => ({ id, ten: v.name, loai: v.type || '' })); };
  const topDs = () => Object.entries(D.top || {}).filter(([, v]) => v.name).map(([id, v]) => ({ id, ten: v.name }));
  const MAC = { gift: { enabled: false, buyQty: 5, freeQty: 1, categories: [], sizes: [] }, giftMenu: { itemIds: [], maxPrice: 0, capByCheapest: true }, discount: { enabled: false, minQty: 3, pct: 10, maxAmt: 50000 }, freeTopping: { enabled: false, itemIds: [], toppingIds: [] } };
  // RT bỏ mảng rỗng và có thể trả mảng dạng object.
  const mang = v => Object.values(v || {});
  const km = ten => { const c = { ...MAC[ten], ...((K.tg || {})[ten] || {}) }; ['categories', 'sizes', 'itemIds', 'toppingIds'].forEach(k => { if (k in MAC[ten]) c[k] = mang((K.tg || {})[ten]?.[k]); }); return c; };
  const troCfg = () => _assistMergeCfg(K.tro);
  let dang = false;

  N.batPhan.push(async () => {
    const rt = (path, khoa) => new Promise((ok, hong) => N.db.ref(path).on('value', s => { K[khoa] = s.val() || {}; ok(); N.veLai(); }, hong));
    await Promise.all([rt('togoSettings_gieogieo', 'tg'), rt('sales_assist_config_gieogieo', 'tro')]);
  });

  const luoi = ds => `<div class="ds">${ds.join('')}</div>`;
  const trong = t => `<div class="the"><div class="trong">${t}</div></div>`;
  const dau = () => tabs([['mon', 'Món'], ['top', 'Topping'], ['bb', 'Bao bì'], ['km', 'Khuyến mãi']], monTab, 'monTab');
  const chanLuu2 = (viec, them = '') => `<div class="pp-chan">${them}<span class="gian"></span><button class="nut trang" onclick="dong()">Huỷ</button><button class="nut" id="km-luu" onclick="${viec}">Lưu</button></div>`;
  async function luu(lam) {
    if (dang) return;
    dang = true; if ($('km-luu')) $('km-luu').disabled = true;
    try { await lam(); }
    catch (e) { loi(e); }
    finally { dang = false; if ($('km-luu')) $('km-luu').disabled = false; }
  }
  const chonNhieu = (id, ds, dang_) => `<div class="chip" id="${id}" style="flex-wrap:wrap">${ds.map(x => `<button type="button" data-id="${esc(x.id)}" class="${dang_.includes(x.id) ? 'on' : ''}" aria-pressed="${dang_.includes(x.id)}" onclick="this.classList.toggle('on');this.setAttribute('aria-pressed',this.classList.contains('on'))">${esc(x.ten)}</button>`).join('') || 'Chưa có.'}</div>`;
  const daChon = id => [...document.querySelectorAll('#' + id + ' [data-id].on')].map(b => b.dataset.id);

  // ── Bao bì ──────────────────────────────────────────────────────────────
  const tpBb = items => (items || []).map(r => [nl(r.itemId)?.name || '(đã xoá)', `${Number(r.qty) || 0} ${nl(r.itemId)?.unit || ''}`]).map(([k, v]) => [esc(k), esc(v)]);
  const vonBb = items => (items || []).reduce((s, r) => s + (Number(r.qty) || 0) * (Number(nl(r.itemId)?.costPerUnit) || 0), 0);
  function manBb() {
    const tb = chips([['size', 'Bộ theo size'], ['ngoai', 'Ngoại lệ theo món'], ['don', 'Túi & khay theo đơn'], ['thu', 'Bảng số ly']], bbTab, 'bbTab');
    const luat = Object.keys(D.bbLuat).length ? '<div class="ds-ghi">Đang có quy tắc bao bì theo vật tư — quầy trừ bao bì theo quy tắc đó, không theo bộ theo size.</div>' : '';
    if (bbTab === 'don' || bbTab === 'thu') return tb + trong('Chưa nối trong bản thử.');
    if (bbTab === 'size') {
      const size = [...new Set(['M', 'L', ...Object.keys(D.bb)])];
      return tb + dauDs('Bộ bao bì theo size') + luat + luoi(size.map(s => { const p = D.bb[s]; return oc({ ten: 'Size ' + esc(s), so: tien(Math.round(vonBb(p?.items))), soPhu: 'bao bì / ly', nhan: [p?.items?.length ? null : ['Chưa khai', 'vang']], kv: tpBb(p?.items), nut: nutSua(`ghi(()=>bbSua(${q(s)}))`) }); }));
    }
    const ds = [];
    Object.entries(D.bbMon).forEach(([khoa, o]) => Object.entries(o.sizes || {}).forEach(([s, pr]) => ds.push({ khoa, s, ten: o.itemName || khoa, pr })));
    return tb + dauDs('Ngoại lệ theo món', ds.length, 'Thêm ngoại lệ', 'bbNgoai()') + '<div class="ds-ghi">Chỉ dùng cho món có bao bì khác mặc định của size.</div>' + luat
      + (ds.length ? luoi(ds.map(x => oc({ ten: `${esc(x.ten)} · size ${esc(x.s)}`, kv: [...tpBb(x.pr.noTopping?.items).map(([k, v]) => ['Không topping: ' + k, v]), ...tpBb(x.pr.withTopping?.items).map(([k, v]) => ['Có topping: ' + k, v])],
        nut: nutSua(`ghi(()=>bbNgoai(${q(x.khoa)},${q(x.s)}))`) + nutXoa(`ghi(()=>bbBoNgoai(${q(x.khoa)},${q(x.s)}))`, 'Xoá ngoại lệ') }))) : trong('Chưa có ngoại lệ nào.'));
  }
  let bb = null; // bản nháp: {nhom: {ten: [{itemId, qty}]}}
  const chonBb = r => { const co = root.INVENTORY_ITEMS.some(x => x.id === r.itemId); return (co ? '' : `<option value="${esc(r.itemId || '')}" selected>${r.itemId ? '(đã xoá)' : 'Chọn vật tư'}</option>`)
    + root.INVENTORY_ITEMS.filter(x => x.active !== false || x.id === r.itemId).map(x => `<option value="${esc(x.id)}" ${x.id === r.itemId ? 'selected' : ''}>${esc(x.name)}</option>`).join(''); };
  const bangBb = n => bb.nhom[n].map((r, j) => `<div class="tp-dong"><select aria-label="Vật tư ${j + 1}" onchange="bbDoi('${n}',${j},'itemId',this.value)">${chonBb(r)}</select><input type="number" inputmode="decimal" aria-label="Số lượng dòng ${j + 1}" value="${r.qty || ''}" oninput="bbDoi('${n}',${j},'qty',this.value)"><em>${esc(nl(r.itemId)?.unit || '')}</em><button class="tp-x" aria-label="Xoá dòng ${j + 1}" onclick="bbBo('${n}',${j})">✕</button></div>`).join('')
    + `<button class="tp-them" onclick="bbThem('${n}')">+ Thêm vật tư</button><div class="tp-tong"><span>Bao bì mỗi ly</span><b>${tien(Math.round(vonBb(bb.nhom[n])))}</b></div>`;
  const veBb = n => { $('bb-' + n).innerHTML = bangBb(n); };
  root.bbThem = n => { bb.nhom[n].push({ itemId: '', qty: 1 }); veBb(n); };
  root.bbBo = (n, j) => { bb.nhom[n].splice(j, 1); veBb(n); };
  root.bbDoi = (n, j, k, v) => { bb.nhom[n][j][k] = k === 'qty' ? Number(v) || 0 : v; veBb(n); if (k === 'qty') { const i = $('bb-' + n).querySelectorAll('input')[j]; i.focus(); } };
  const sachBb = ds => ds.filter(r => r.itemId && Number(r.qty) > 0).map(r => ({ ...r, qty: Number(r.qty) }));
  const khoiBb = (n, t) => `<div class="khoi"><div class="khoi-dau"><b>${t}</b><small>mỗi ly</small></div><div id="bb-${n}">${bangBb(n)}</div></div>`;
  root.bbSua = function (s) {
    bb = { nhom: { s: (D.bb[s]?.items || []).map(r => ({ ...r })) } };
    mo('Bao bì size ' + s, khoiBb('s', 'Định mức bao bì') + chanLuu2(`bbLuu(${q(s)})`));
  };
  root.bbLuu = s => luu(async () => {
    const items = sachBb(bb.nhom.s);
    if (!items.length) return toast('Cần ít nhất 1 thành phần trong bộ bao bì');
    const data = { label: D.bb[s]?.label || s, name: D.bb[s]?.name || '', items, costPerUnit: computePackagingItemsCost(items) };
    await savePackagingPreset(pkgSizeKey(s), data);
    logAudit('update', 'packaging_preset', s, data);
    await invalidateSalesCache('bao bì theo size');
    dong(); toast('Đã lưu bộ bao bì size ' + s);
  });
  root.bbNgoai = function (khoa, s) {
    const cu = khoa ? D.bbMon[khoa]?.sizes?.[s] : null;
    bb = { khoa: khoa || '', nhom: { khong: (cu?.noTopping?.items || []).map(r => ({ ...r })), co: (cu?.withTopping?.items || []).map(r => ({ ...r })) } };
    mo(khoa ? `${D.bbMon[khoa]?.itemName || ''} · size ${s}` : 'Thêm ngoại lệ', (khoa ? '' : `<div class="luoi-o">${truong('Món', `<select id="bb-mon">${monDs().map(m => `<option value="${esc(m.id)}">${esc(m.ten)}</option>`).join('')}</select>`)}${truong('Size', '<select id="bb-size"><option>M</option><option>L</option></select>')}</div>`)
      + khoiBb('khong', 'Khi không có topping') + khoiBb('co', 'Khi có topping') + chanLuu2(`bbLuuNgoai(${q(khoa || '')},${q(s || '')})`), 'to');
  };
  root.bbLuuNgoai = (khoa, s) => luu(async () => {
    const id = khoa ? khoa : 'togo:' + $('bb-mon').value, size = pkgSizeKey(khoa ? s : $('bb-size').value);
    const khong = sachBb(bb.nhom.khong), co = sachBb(bb.nhom.co);
    if (!khong.length && !co.length) return toast('Cần khai ít nhất 1 bộ (không topping hoặc có topping)');
    const cu = D.bbMon[id] || {}, ten = cu.itemName || monDs().find(m => 'togo:' + m.id === id)?.ten || '';
    const sizes = { ...(cu.sizes || {}), [size]: { noTopping: { items: khong, costPerUnit: computePackagingItemsCost(khong) }, withTopping: { items: co, costPerUnit: computePackagingItemsCost(co) } } };
    await savePackagingItemOverride(id, { itemName: ten, sizes });
    logAudit('update', 'packaging_item_override', id, { size });
    await invalidateSalesCache('bao bì riêng theo món');
    dong(); toast('Đã lưu bao bì riêng');
  });
  root.bbBoNgoai = function (khoa, s) {
    const o = D.bbMon[khoa];
    hoi('Xoá ngoại lệ?', `«${esc(o.itemName || '')}» size ${esc(s)} sẽ quay lại dùng bộ mặc định theo size.`, 'Xoá', async () => {
      try {
        const sizes = { ...(o.sizes || {}) }; delete sizes[s];
        const ref = root.fstore.collection('packaging_item_overrides_gieogieo').doc(khoa);
        if (Object.keys(sizes).length) await savePackagingItemOverride(khoa, { itemName: o.itemName || '', sizes });
        else await ref.delete();
        logAudit('delete', 'packaging_item_override', khoa, { size: s });
        await invalidateSalesCache('bao bì riêng theo món'); toast('Đã xoá ngoại lệ');
      } catch (e) { loi(e); }
    }, true);
  };

  // ── Khuyến mãi ──────────────────────────────────────────────────────────
  const ten = (ds, ids) => ids.map(id => ds.find(x => x.id === id)?.ten).filter(Boolean).join(', ');
  const dongKm = (t, p, on, bamGat, bamSua) => `<div class="hang"><button class="chu" style="text-align:left" ${bamSua ? `onclick="${bamSua}"` : ''}>${t}<small>${p}</small></button>${gat(on, bamGat, t)}</div>`;
  function manKm() {
    const g = km('gift'), gm = km('giftMenu'), gg = km('discount'), ft = km('freeTopping'), c = troCfg();
    const qua = gm.itemIds.length ? ten(monDs(), gm.itemIds) : g.categories.length ? 'nhóm ' + g.categories.join(', ') : 'mọi món';
    const khuyen = dongKm(`Mua ${Number(g.buyQty)} tặng ${Number(g.freeQty)}`, esc(`Tính ly ${g.sizes.length ? 'size ' + g.sizes.join(', ') : 'mọi size'} · tặng ${qua}${gm.maxPrice ? ' · trần ' + tien(gm.maxPrice) : ''}${gm.capByCheapest !== false ? ' · không đắt hơn ly đã mua' : ''}`), !!g.enabled, "ghi(()=>kmGat('gift'))", 'ghi(()=>kmQua())')
      + dongKm('Giảm theo số ly', `Từ ${Number(gg.minQty)} ly giảm ${Number(gg.pct)}% · tối đa ${tien(gg.maxAmt)}`, !!gg.enabled, "ghi(()=>kmGat('discount'))", 'ghi(()=>kmGiam())')
      + dongKm('Tặng topping', esc(ft.itemIds.length && ft.toppingIds.length ? `${ten(monDs(), ft.itemIds)} tặng ${ten(topDs(), ft.toppingIds)}` : 'Chưa chọn món và topping'), !!ft.enabled, "ghi(()=>kmGat('freeTopping'))", 'ghi(()=>kmTopping())');
    const loai = Object.keys(ASSIST_KIND_LABEL).sort((a, b) => (Number(c.kinds[a].rank) || 9) - (Number(c.kinds[b].rank) || 9));
    const goiY = dongKm('Gợi ý bán trên quầy', `Tối đa ${c.maxSuggestions} gợi ý một lúc`, c.enabled, "ghi(()=>troGat('enabled'))", 'ghi(()=>troSo())')
      + dongKm('Mời nâng size', 'Tự tính từ giá size M và L', c.upsell.autoUpsize.enabled !== false, "ghi(()=>troGat('upsize'))")
      + loai.map((k, i) => `<div class="hang"><span class="chu">${i + 1}. ${esc(ASSIST_KIND_LABEL[k])}</span><button class="tron-n" aria-label="Đưa lên" ${i ? '' : 'disabled style="opacity:.3"'} onclick="ghi(()=>troDoi('${k}',-1))">↑</button><button class="tron-n" aria-label="Đưa xuống" ${i < loai.length - 1 ? '' : 'disabled style="opacity:.3"'} onclick="ghi(()=>troDoi('${k}',1))">↓</button>${gat(c.kinds[k].enabled !== false, `ghi(()=>troGat('${k}'))`, ASSIST_KIND_LABEL[k])}</div>`).join('');
    return `<div class="luoi2"><div class="the">${dauThe('tang', 'Khuyến mãi', 'Áp ở quầy khi đủ điều kiện')}${khuyen}</div><div class="the">${dauThe('chuong', 'Gợi ý bán', 'Các máy quầy nhận ngay')}${goiY}<div class="ds-ghi">Chưa nối: chiến dịch, luật mời thêm món, cặp món và topping, hiệu quả.</div></div></div>`;
  }
  const ghiKm = async (phan, gia) => {
    await N.db.ref('togoSettings_gieogieo/' + phan).set(gia);
    logAudit('update', 'promotion', phan, gia);
  };
  root.kmGat = async function (phan) {
    try { const c = km(phan); c.enabled = !c.enabled; await ghiKm(phan, c); toast(c.enabled ? 'Đã bật' : 'Đã tắt'); }
    catch (e) { loi(e); }
  };
  const soO = id => Number(String($(id).value).replace(/\D/g, '')) || 0;
  const oSo = (t, id, v) => truong(t, `<input id="${id}" inputmode="numeric" value="${v ? soVN(v) : ''}">`);
  const giaiThich = t => `<div class="ds-ghi">${t}</div>`;
  root.kmQua = function () {
    const g = km('gift'), gm = km('giftMenu');
    // Nhóm lấy từ menu; nhóm đã lưu mà menu không còn món nào vẫn hiện để không mất khi Lưu.
    const nhom = [...new Set([...monDs().map(m => m.loai).filter(Boolean), ...g.categories])];
    mo('Mua X tặng Y', `<div class="luoi-o">${oSo('Mua (ly)', 'km-mua', g.buyQty)}${oSo('Tặng (ly)', 'km-tang', g.freeQty)}</div>
      <div class="truong" style="margin-top:12px"><span>Size được tính</span>${chonNhieu('km-size', [{ id: 'M', ten: 'Size M' }, { id: 'L', ten: 'Size L' }], g.sizes)}</div>
      ${giaiThich('Chỉ đếm ly đúng size đã chọn vào số ly mua (chọn L thì ly M không tính). Không chọn size nào = mọi size đều tính.')}
      <div class="truong" style="margin-top:12px"><span>Món được tặng</span>${chonNhieu('km-mon', monDs(), gm.itemIds)}</div>
      <div class="nutr"><button type="button" class="nut nho trang" onclick="kmChonHet(true)">Chọn tất cả</button><button type="button" class="nut nho trang" onclick="kmChonHet(false)">Bỏ chọn tất cả</button></div>
      <div style="height:8px"></div>${giaiThich('Áp cho cả mua X tặng Y lẫn đổi tem lấy ly miễn phí. Không chọn món nào thì lọc theo danh mục bên dưới.')}
      <div class="truong" style="margin-top:12px"><span>Danh mục được tặng</span>${chonNhieu('km-nhom', nhom.map(x => ({ id: x, ten: x })), g.categories)}</div>
      ${giaiThich('Chỉ dùng khi chưa chọn món nào ở trên. Không chọn gì ở cả hai = tặng được mọi món.')}
      <div class="luoi-o" style="margin-top:12px">${oSo('Giá trần ly tặng', 'km-tran', gm.maxPrice)}</div>
      ${giaiThich('Để trống = không giới hạn. Áp cả khi đổi tem.')}
      <div class="hang"><span class="chu">Ly tặng không đắt hơn ly đã mua<small>Tính theo ly rẻ nhất trong giỏ, kể cả khi đổi tem. Chặn mua ly rẻ rồi lấy ly đắt, dù danh sách món chưa cập nhật.</small></span>${gat(gm.capByCheapest !== false, "this.classList.toggle('on')", 'Ly tặng không đắt hơn ly đã mua')}</div>${chanLuu2('kmLuuQua()')}`, 'rong');
  };
  root.kmChonHet = on => document.querySelectorAll('#km-mon [data-id]').forEach(b => { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  root.kmLuuQua = () => luu(async () => {
    const mua = soO('km-mua'), tang = soO('km-tang');
    if (!mua || !tang) return toast('Nhập số ly mua và số ly tặng');
    const gm = { ...km('giftMenu'), itemIds: daChon('km-mon'), maxPrice: soO('km-tran'), capByCheapest: document.querySelector('#pp-noi .gat').classList.contains('on') };
    // Ghi một lượt: quầy không thấy lúc đã đổi số ly mà chưa đổi món tặng.
    const goi = { gift: { ...km('gift'), buyQty: mua, freeQty: tang, sizes: daChon('km-size'), categories: daChon('km-nhom') }, giftMenu: gm };
    await N.db.ref('togoSettings_gieogieo').update(goi);
    logAudit('update', 'promotion', 'gift', goi);
    dong(); toast('Đã lưu cài đặt tặng quà');
  });
  root.kmGiam = function () {
    const c = km('discount');
    mo('Giảm theo số ly', `<div class="luoi-o">${oSo('Từ số ly', 'km-min', c.minQty)}${oSo('Giảm (%)', 'km-pt', c.pct)}${oSo('Giảm tối đa', 'km-max', c.maxAmt)}</div>${chanLuu2('kmLuuGiam()')}`);
  };
  root.kmLuuGiam = () => luu(async () => {
    const minQty = soO('km-min'), pct = soO('km-pt'), maxAmt = soO('km-max');
    if (!minQty || !pct || pct > 100) return toast('Nhập số ly và phần trăm giảm (1–100)');
    await ghiKm('discount', { ...km('discount'), minQty, pct, maxAmt });
    dong(); toast('Đã lưu');
  });
  root.kmTopping = function () {
    const c = km('freeTopping');
    mo('Tặng topping', `<div class="truong" style="margin-top:12px"><span>Món được tặng</span>${chonNhieu('km-mon', monDs(), c.itemIds)}</div><div class="truong" style="margin-top:12px"><span>Topping tặng kèm</span>${chonNhieu('km-top', topDs(), c.toppingIds)}</div>${chanLuu2('kmLuuTopping()')}`, 'rong');
  };
  root.kmLuuTopping = () => luu(async () => {
    await ghiKm('freeTopping', { ...km('freeTopping'), itemIds: daChon('km-mon'), toppingIds: daChon('km-top') });
    dong(); toast('Đã lưu');
  });

  // Gợi ý bán: ghi nguyên cấu hình (như app cũ) trên bản vừa đọc từ RT.
  async function ghiTro(sua) {
    try {
      const c = troCfg(); sua(c);
      await N.db.ref('sales_assist_config_gieogieo').set(c);
      logAudit('update', 'sales_assist', 'config', {});
      toast('Đã lưu — các máy quầy nhận ngay');
    } catch (e) { loi(e); }
  }
  root.troGat = k => ghiTro(c => {
    if (k === 'enabled') c.enabled = !c.enabled;
    else if (k === 'upsize') c.upsell.autoUpsize.enabled = c.upsell.autoUpsize.enabled === false;
    else c.kinds[k].enabled = c.kinds[k].enabled === false;
  });
  root.troDoi = (k, buoc) => ghiTro(c => {
    const ds = Object.keys(ASSIST_KIND_LABEL).sort((a, b) => (Number(c.kinds[a].rank) || 9) - (Number(c.kinds[b].rank) || 9)), i = ds.indexOf(k), j = i + buoc;
    if (j < 0 || j >= ds.length) return;
    [ds[i], ds[j]] = [ds[j], ds[i]];
    ds.forEach((x, n) => { c.kinds[x].rank = n + 1; });
  });
  root.troSo = function () {
    mo('Số gợi ý một lúc', `<div class="luoi-o">${truong('Tối đa (1–3)', `<input id="tro-so" type="number" inputmode="numeric" value="${troCfg().maxSuggestions}">`)}</div>${chanLuu2('troLuuSo()')}`);
  };
  root.troLuuSo = () => luu(async () => {
    const n = Math.floor(Number($('tro-so').value));
    if (!(n >= 1 && n <= ASSIST_MAX_HARD)) return toast('Nhập từ 1 đến ' + ASSIST_MAX_HARD);
    await ghiTro(c => { c.maxSuggestions = n; }); dong();
  });

  const goc = root.manMon;
  root.manMon = function () {
    if (monTab === 'bb') return dau() + manBb();
    if (monTab === 'km') return dau() + manKm();
    return goc();
  };
})(window);
