// Quản lý Gieo mới ▸ Món & ưu đãi: Bao bì (theo size, ngoại lệ theo món) và Khuyến mãi (togoSettings, gợi ý bán).
// Ghi đúng khuôn app cũ. Bao bì theo vật tư và túi theo đơn ghi đúng khuôn app cũ (quầy đọc cùng tài liệu đó).
(function (root) {
  'use strict';
  const N = root.NoiQL;
  if (!N || !N.du.mon) return;
  const D = N.du.mon, K = { tg: null, tro: null, san: null };
  const q = s => esc(JSON.stringify(String(s)));
  const so = n => Number(n || 0).toLocaleString('vi-VN', { maximumFractionDigits: 2 });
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
    const doc = (ten, khoa) => new Promise((ok, hong) => root.fstore.collection(ten).doc('current').onSnapshot(s => { D[khoa] = s.exists ? s.data() : {}; ok(); N.veLai(); }, hong));
    await Promise.all([rt('togoSettings_gieogieo', 'tg'), rt('sales_assist_config_gieogieo', 'tro'), rt('appFeeSettings_gieogieo', 'san'),
      doc('packaging_bagging_table_gieogieo', 'tui'), doc('packaging_rules_config_gieogieo', 'cfgBb')]);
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
    const tb = chips([['size', 'Bộ theo size'], ['ngoai', 'Ngoại lệ theo món'], ['vt', 'Theo vật tư'], ['don', 'Túi & khay theo đơn'], ['thu', 'Bảng số ly']], bbTab, 'bbTab') + canhCo();
    const luat = Object.keys(D.bbLuat).length ? '<div class="ds-ghi">Đang có quy tắc bao bì theo vật tư — quầy trừ bao bì theo quy tắc đó, không theo bộ theo size.</div>' : '';
    if (bbTab === 'vt') return tb + manLuat();
    if (bbTab === 'don') return tb + manTui();
    if (bbTab === 'thu') return tb + manThuTui();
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
  // Chỉ món đã bật «Vật tư bao bì»; món đang khai sẵn mà chưa bật vẫn giữ ở đúng dòng của nó để không mất khai báo cũ.
  const laBb = x => x.isPackagingMaterial === true;
  const chonBb = r => { const co = root.INVENTORY_ITEMS.some(x => x.id === r.itemId); return (co ? '' : `<option value="${esc(r.itemId || '')}" selected>${r.itemId ? '(đã xoá)' : 'Chọn vật tư'}</option>`)
    + root.INVENTORY_ITEMS.filter(x => (x.active !== false && laBb(x)) || x.id === r.itemId).map(x => `<option value="${esc(x.id)}" ${x.id === r.itemId ? 'selected' : ''}>${esc(x.name)}</option>`).join(''); };
  const ghiBb = () => root.INVENTORY_ITEMS.some(x => x.active !== false && laBb(x)) ? '' : '<div class="ds-ghi">Chưa có món nào bật «Vật tư bao bì». Bật ở Kho → Nguyên liệu → Sửa.</div>';
  // Món đang bị trừ như bao bì mà công tắc chưa bật: nói rõ, vì ô chọn sẽ không còn liệt kê món đó.
  function canhCo() {
    const dung = new Set([...Object.values(D.bb || {}).flatMap(x => mang(x.items)), ...Object.values(D.bbMon || {}).flatMap(o => Object.values(o.sizes || {}).flatMap(x => [...mang(x.noTopping?.items), ...mang(x.withTopping?.items)])),
      ...Object.values(D.bbLuat || {}), ...Object.values(D.tui?.rows || {}).flatMap(r => [...mang(r?.chung), ...mang(r?.rieng)])].map(r => r.itemId));
    const thieu = [...dung].map(nl).filter(x => x && !laBb(x));
    return thieu.length ? `<div class="ds-ghi"><b>Đang khai ở bao bì nhưng chưa bật «Vật tư bao bì»:</b> ${thieu.map(x => esc(x.name)).join(', ')}. Quầy vẫn trừ các món này; bật ở Kho → Nguyên liệu → Sửa, hoặc bỏ khỏi bao bì.</div>` : '';
  }
  const bangBb = n => bb.nhom[n].map((r, j) => `<div class="tp-dong"><select aria-label="Vật tư ${j + 1}" onchange="bbDoi('${n}',${j},'itemId',this.value)">${chonBb(r)}</select><input type="number" inputmode="decimal" aria-label="Số lượng dòng ${j + 1}" value="${r.qty || ''}" oninput="bbDoi('${n}',${j},'qty',this.value)"><em>${esc(nl(r.itemId)?.unit || '')}</em><button class="tp-x" aria-label="Xoá dòng ${j + 1}" onclick="bbBo('${n}',${j})">✕</button></div>`).join('')
    + ghiBb() + `<button class="tp-them" onclick="bbThem('${n}')">+ Thêm vật tư</button><div class="tp-tong"><span>${bb.tong || 'Bao bì mỗi ly'}</span><b id="bb-tong-${n}">${tien(Math.round(vonBb(bb.nhom[n])))}</b></div>`;
  const veBb = n => { $('bb-' + n).innerHTML = bangBb(n); };
  root.bbThem = n => { bb.nhom[n].push({ itemId: '', qty: 1 }); veBb(n); };
  root.bbBo = (n, j) => { bb.nhom[n].splice(j, 1); veBb(n); };
  // Đang gõ số thì chỉ tính lại tiền, KHÔNG vẽ lại ô (vẽ lại làm con trỏ về đầu và mất dấu thập phân).
  root.bbDoi = (n, j, k, v) => {
    bb.nhom[n][j][k] = k === 'qty' ? Number(v) || 0 : v;
    if (k === 'qty') $('bb-tong-' + n).textContent = tien(Math.round(vonBb(bb.nhom[n]))); else veBb(n);
  };
  const sachBb = ds => ds.filter(r => r.itemId && Number(r.qty) > 0).map(r => ({ ...r, qty: Number(r.qty) }));
  const khoiBb = (n, t, phu = 'mỗi ly') => `<div class="khoi"><div class="khoi-dau"><b>${t}</b><small>${phu}</small></div><div id="bb-${n}">${bangBb(n)}</div></div>`;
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

  // ── Túi & khay theo đơn: bảng theo số ly × tình trạng đá (packaging_bagging_table_gieogieo) ──
  const soToiDa = () => Number(D.tui?.maxCups) || 6;
  const oTui = (n, da) => mang(D.tui?.rows?.[n]?.[da]);
  const chuTui = ds => ds.length ? ds.map(r => `${esc(nl(r.itemId)?.name || '(đã xoá)')} ×${so(Number(r.qty) || 0)}`).join(', ') : 'Chưa khai';
  // Vật tư khai ở cả phần theo ly lẫn túi theo đơn thì bị trừ hai lần.
  function canhTrung() {
    const luat = Object.values(D.bbLuat || {});
    const theoLy = new Set(luat.length ? luat.map(r => r.itemId)
      : [...Object.values(D.bb || {}).flatMap(x => mang(x.items)), ...Object.values(D.bbMon || {}).flatMap(o => Object.values(o.sizes || {}).flatMap(x => [...mang(x.noTopping?.items), ...mang(x.withTopping?.items)]))].map(r => r.itemId));
    const trung = new Set();
    Object.values(D.tui?.rows || {}).forEach(r => ['chung', 'rieng'].forEach(k => mang(r?.[k]).forEach(x => { if (theoLy.has(x.itemId)) trung.add(x.itemId); })));
    return trung.size ? `<div class="ds-ghi"><b style="color:var(--do,#c62828)">Khai trùng, sẽ trừ kho hai lần:</b> ${[...trung].map(id => esc(nl(id)?.name || id)).join(', ')} đang nằm ở cả bao bì theo ly và túi theo đơn.</div>` : '';
  }
  function manTui() {
    const max = soToiDa();
    return dauDs('Túi & khay theo đơn', max, 'Thêm số ly', 'tuiThem()') + `<div class="ds-ghi">Đông hơn ${max} ly thì cắt thành từng khối ${max} ly. Ly đá chung và đá riêng tính riêng.</div>` + canhTrung()
      + luoi(Array.from({ length: max }, (_, i) => i + 1).map(n => {
        const c = oTui(n, 'chung'), r = oTui(n, 'rieng');
        return oc({ ten: n + ' ly', so: tien(Math.round(vonBb(c))), soPhu: 'túi khi đá chung', nhan: [c.length || r.length ? null : ['Chưa khai', 'vang']], kv: [['Đá chung', chuTui(c)], ['Đá riêng', chuTui(r)]],
          nut: nutSua(`ghi(()=>tuiSua(${n}))`) + (n === max && n > 1 ? nutXoa(`ghi(()=>tuiBot())`, 'Bỏ dòng ' + n + ' ly') : '') });
      }));
  }
  const luuTui = async (max, rows, viec) => {
    await root.fstore.collection('packaging_bagging_table_gieogieo').doc('current').set({ maxCups: max, rows }, { merge: true });
    logAudit('update', 'packaging_bagging_table', 'current', { maxCups: max, viec });
    await invalidateSalesCache('bảng túi theo số ly');
  };
  root.tuiSua = function (n) {
    const chep = da => oTui(n, da).map(r => ({ ...r }));
    bb = { nhom: { chung: chep('chung'), rieng: chep('rieng') }, tong: 'Tiền túi' };
    mo(`Túi & khay · đơn ${n} ly`, khoiBb('chung', 'Đá chung / không đá', `đơn ${n} ly`) + khoiBb('rieng', 'Đá riêng', `đơn ${n} ly`)
      + `<div class="pp-chan"><button class="nut trang" onclick="tuiChep()">Đá riêng giống đá chung</button><span class="gian"></span><button class="nut trang" onclick="dong()">Huỷ</button><button class="nut" id="km-luu" onclick="tuiLuu(${n})">Lưu</button></div>`, 'to');
  };
  root.tuiChep = () => { bb.nhom.rieng = bb.nhom.chung.map(r => ({ ...r })); veBb('rieng'); };
  root.tuiLuu = n => luu(async () => {
    const rows = { ...(D.tui?.rows || {}), [n]: { chung: sachBb(bb.nhom.chung), rieng: sachBb(bb.nhom.rieng) } };
    await luuTui(soToiDa(), rows, n + ' ly');
    dong(); toast(`Đã lưu túi cho đơn ${n} ly`);
  });
  root.tuiThem = () => { const n = soToiDa() + 1; return luu(async () => { await luuTui(n, D.tui?.rows || {}, 'thêm dòng'); root.tuiSua(n); }); };
  root.tuiBot = function () {
    const n = soToiDa();
    hoi(`Bỏ dòng ${n} ly?`, `Đơn ${n} ly sẽ được cắt thành ${n - 1} ly + 1 ly.`, 'Bỏ', () => luu(async () => {
      // `merge` không xoá khoá con nên phải xoá hẳn dòng bỏ đi.
      const ref = root.fstore.collection('packaging_bagging_table_gieogieo').doc('current');
      const rows = { ...(D.tui?.rows || {}) }; delete rows[n];
      await ref.set({ maxCups: n - 1, rows });
      logAudit('update', 'packaging_bagging_table', 'current', { maxCups: n - 1, viec: 'bỏ dòng' });
      await invalidateSalesCache('bảng túi theo số ly'); toast('Đã bỏ dòng');
    }), true);
  };
  // Cùng phép tra bảng quầy dùng để trừ kho (baggingItemsForCount).
  function traTui(n, da) {
    const max = soToiDa(), ra = {}, khoi = [];
    for (let con = n, i = 0; con > 0 && i < 200; i++) {
      const lay = Math.min(con, max); khoi.push(lay);
      oTui(lay, da).forEach(r => { if (r.itemId) ra[r.itemId] = (ra[r.itemId] || 0) + (Number(r.qty) || 0); });
      con -= lay;
    }
    return { khoi, ds: Object.entries(ra).map(([itemId, qty]) => ({ itemId, qty })) };
  }
  function manThuTui() {
    const max = soToiDa(), ds = [...Array.from({ length: max }, (_, i) => i + 1), max + 1, max + 2, max * 2 + 1];
    return dauDs('Bảng số ly') + '<div class="ds-ghi">Thử đơn nhiều ly để chắc không trừ túi từng ly.</div>' + canhTrung()
      + luoi([...new Set(ds)].map(n => { const c = traTui(n, 'chung'), r = traTui(n, 'rieng');
        return oc({ ten: n + ' ly', so: tien(Math.round(vonBb(c.ds))), soPhu: c.khoi.length > 1 ? 'cắt ' + c.khoi.join(' + ') : 'đá chung', kv: [['Đá chung', chuTui(c.ds)], ['Đá riêng', chuTui(r.ds)]] }); }));
  }

  // ── Theo vật tư (packaging_rules_gieogieo + danh sách kích hoạt) ─────────
  const NHOM_VT = [['ly', 'Ly'], ['nap', 'Nắp / màng ép'], ['muong', 'Muỗng'], ['onghut', 'Ống hút'], ['hu', 'Hũ topping'], ['da', 'Đá']];
  const DK = [['always', 'Luôn luôn'], ['has_tp', 'Có topping'], ['no_tp', 'Không topping']];
  const DA = [['any', 'Mọi tình trạng'], ['chung', 'Đá chung / không đá'], ['rieng', 'Đá riêng']];
  const nhanCua = (ds, k) => (ds.find(x => x[0] === k) || [])[1] || k;
  const tenMon = id => monDs().find(m => m.id === id)?.ten || id;
  const nhanLuat = r => [nhanCua(DK, r.condition || 'always'), r.ice && r.ice !== 'any' ? nhanCua(DA, r.ice) : '', r.size && r.size !== 'ANY' ? 'size ' + r.size : '', r.menuItemId ? 'chỉ ' + tenMon(r.menuItemId) : '', r.note || ''].filter(Boolean).join(' · ');
  const cfgBb = k => mang(D.cfgBb?.[k]);
  function manLuat() {
    const ds = Object.entries(D.bbLuat || {}).map(([id, r]) => ({ id, ...r }));
    const nhom = NHOM_VT.map(([k, t]) => {
      const co = ds.filter(r => r.group === k);
      return co.length ? `<div class="the">${dauThe('box', t, k === 'hu' ? 'Nhiều dòng khớp thì cộng lại' : 'Nhiều dòng khớp thì lấy dòng cụ thể nhất')}${co.map(r => hang(esc(nl(r.itemId)?.name || '(đã xoá)'), esc(nhanLuat(r)),
        `<span class="sl">${r.qtyMode === 'per_jar_topping' ? 'mỗi topping 1' : so(Number(r.qty) || 0) + ' ' + esc(nl(r.itemId)?.unit || '')}</span>`, `ghi(()=>luatSua(${q(r.id)}))`)).join('')}</div>` : '';
    }).join('');
    return dauDs('Quy tắc theo vật tư', ds.length, 'Thêm quy tắc', 'luatSua()')
      + `<div class="ds-ghi">${ds.length ? 'Đang áp dụng: quầy trừ bao bì theo các dòng này, không theo bộ theo size.' : 'Chưa có dòng nào, quầy đang trừ theo bộ theo size. Khai một dòng là quầy chuyển sang cách này.'}</div>` + canhTrung()
      + `<div class="the">${hang('Topping kích hoạt', `${cfgBb('triggerToppingIds').length + cfgBb('triggerPrepIds').length} mục tính là có topping · ${cfgBb('jarToppingIds').length} mục cần hũ riêng khi đá riêng`, '<span class="sl">Sửa</span>', 'ghi(()=>luatKichHoat())')}</div>`
      + nhom;
  }
  let lu = null; // bản nháp một dòng quy tắc
  const oChon = (id, ds, dang_) => `<select id="${id}">${ds.map(([k, t]) => `<option value="${esc(k)}" ${k === dang_ ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  function veLuat() {
    const sizes = [...new Set(['M', 'L', ...Object.keys(D.bb || {})])];
    mo(lu.id ? 'Sửa quy tắc' : 'Thêm quy tắc', `<div class="chip" style="flex-wrap:wrap">${NHOM_VT.map(([k, t]) => `<button type="button" class="${lu.group === k ? 'on' : ''}" onclick="luatNhom('${k}')">${t}</button>`).join('')}</div>${ghiBb()}
      <div class="luoi-o">${truong('Vật tư', `<select id="lu-nl">${chonBb(lu)}</select>`)}${truong('Số lượng mỗi ly', `<input id="lu-so" type="number" inputmode="decimal" value="${lu.qty || ''}">`)}
      ${truong('Khi nào', oChon('lu-dk', DK, lu.condition))}${truong('Tình trạng đá', oChon('lu-da', DA, lu.ice))}
      ${truong('Size', oChon('lu-size', [['ANY', 'Mọi size'], ...sizes.map(x => [x, 'Size ' + x])], lu.size))}${truong('Món', oChon('lu-mon', [['', 'Mọi món'], ...monDs().map(m => [m.id, m.ten])], lu.menuItemId || ''))}</div>
      ${lu.group === 'hu' ? `<div class="chip"><button type="button" id="lu-hu" class="${lu.qtyMode === 'per_jar_topping' ? 'on' : ''}" aria-pressed="${lu.qtyMode === 'per_jar_topping'}" onclick="this.classList.toggle('on');this.setAttribute('aria-pressed',this.classList.contains('on'))">Đếm theo topping cần hũ (bỏ qua số lượng)</button></div>` : ''}
      ${truong('Ghi chú lý do', `<input id="lu-ghi" value="${esc(lu.note || '')}">`)}
      ${chanLuu2('luatLuu()', lu.id ? '<button class="nut trang" onclick="luatXoa()">Xoá dòng</button>' : '')}`, 'to');
  }
  const docLuat = () => { Object.assign(lu, { itemId: $('lu-nl').value, qty: Number($('lu-so').value) || 0, condition: $('lu-dk').value, ice: $('lu-da').value, size: $('lu-size').value, menuItemId: $('lu-mon').value || null, note: $('lu-ghi').value.trim(),
    qtyMode: lu.group === 'hu' && $('lu-hu')?.classList.contains('on') ? 'per_jar_topping' : 'fixed' }); };
  root.luatSua = id => { lu = { group: 'ly', itemId: '', qty: 1, condition: 'always', ice: 'any', size: 'ANY', menuItemId: null, qtyMode: 'fixed', note: '', ...(id ? D.bbLuat[id] : {}), id: id || '' }; veLuat(); };
  root.luatNhom = k => { docLuat(); lu.group = k; if (k !== 'hu') lu.qtyMode = 'fixed'; veLuat(); };
  root.luatLuu = () => luu(async () => {
    docLuat();
    if (!lu.itemId) return toast('Chọn vật tư');
    if (lu.qtyMode === 'fixed' && !(lu.qty > 0)) return toast('Số lượng phải lớn hơn 0');
    const data = { group: lu.group, itemId: lu.itemId, qty: lu.qty, condition: lu.condition, ice: lu.ice, size: lu.size, menuItemId: lu.menuItemId, qtyMode: lu.qtyMode, note: lu.note };
    const col = root.fstore.collection('packaging_rules_gieogieo'), kem = { ...data, updatedAt: vnDate().toISOString() };
    if (lu.id) await col.doc(lu.id).set(kem); else await col.add(kem);
    logAudit(lu.id ? 'update' : 'create', 'packaging_rule', lu.id || '(new)', data);
    await invalidateSalesCache('quy tắc bao bì theo vật tư');
    dong(); toast('Đã lưu quy tắc');
  });
  root.luatXoa = function () {
    const id = lu.id;
    hoi('Xoá dòng quy tắc?', 'Quầy sẽ không trừ vật tư theo dòng này nữa. Xoá hết các dòng thì quay về bộ theo size.', 'Xoá', () => luu(async () => {
      await root.fstore.collection('packaging_rules_gieogieo').doc(id).delete();
      logAudit('delete', 'packaging_rule', id, {});
      await invalidateSalesCache('xoá quy tắc bao bì'); toast('Đã xoá');
    }), true);
  };
  root.luatKichHoat = function () {
    const tp = topDs(), btp = (root.PREP_ITEMS || []).filter(p => p.active !== false).map(p => ({ id: p.id, ten: p.name || p.code || p.id }));
    mo('Topping kích hoạt', `<div class="goi">Tính là «có topping»: cần muỗng, ống hút to. Chỉ chọn thứ thật sự cần muỗng.</div>
      ${truong('Topping khách gọi thêm', chonNhieu('kh-tp', tp, cfgBb('triggerToppingIds')))}
      ${truong('Bán thành phẩm nằm sẵn trong công thức', chonNhieu('kh-btp', btp, cfgBb('triggerPrepIds')))}
      ${truong('Cần hũ riêng khi khách gọi đá riêng', chonNhieu('kh-hu', tp, cfgBb('jarToppingIds')))}
      ${chanLuu2('luatKhLuu()')}`, 'to');
  };
  root.luatKhLuu = () => luu(async () => {
    const data = { triggerToppingIds: daChon('kh-tp'), triggerPrepIds: daChon('kh-btp'), jarToppingIds: daChon('kh-hu') };
    await root.fstore.collection('packaging_rules_config_gieogieo').doc('current').set(data, { merge: true });
    logAudit('update', 'packaging_rules_config', 'current', data);
    await invalidateSalesCache('danh sách kích hoạt bao bì');
    dong(); toast('Đã lưu danh sách');
  });

  // ── Khuyến mãi ──────────────────────────────────────────────────────────
  const ten = (ds, ids) => ids.map(id => ds.find(x => x.id === id)?.ten).filter(Boolean).join(', ');
  const dongKm = (t, p, on, bamGat, bamSua) => `<div class="hang"><button class="chu" style="text-align:left" ${bamSua ? `onclick="${bamSua}"` : ''}>${t}<small>${p}</small></button>${gat(on, bamGat, t)}</div>`;
  function manKm() {
    const g = km('gift'), gm = km('giftMenu'), gg = km('discount'), ft = km('freeTopping'), c = troCfg();
    const qua = gm.itemIds.length ? ten(monDs(), gm.itemIds) : g.categories.length ? 'nhóm ' + g.categories.join(', ') : 'mọi món';
    const khuyen = dongKm(`Mua ${Number(g.buyQty)} tặng ${Number(g.freeQty)}`, esc(`Tính ly ${g.sizes.length ? 'size ' + g.sizes.join(', ') : 'mọi size'} · tặng ${qua}${gm.maxPrice ? ' · trần ' + tien(gm.maxPrice) : ''}${gm.capByCheapest !== false ? ' · không đắt hơn ly đã mua' : ''}`), !!g.enabled, "ghi(()=>kmGat('gift'))", 'ghi(()=>kmQua())')
      + dongKm('Giảm theo số ly', `Từ ${Number(gg.minQty)} ly giảm ${so(gg.pct)}% · tối đa ${tien(gg.maxAmt)}`, !!gg.enabled, "ghi(()=>kmGat('discount'))", 'ghi(()=>kmGiam())')
      + dongKm('Tặng topping', esc(ft.itemIds.length && ft.toppingIds.length ? `${ten(monDs(), ft.itemIds)} tặng ${ten(topDs(), ft.toppingIds)}` : 'Chưa chọn món và topping'), !!ft.enabled, "ghi(()=>kmGat('freeTopping'))", 'ghi(()=>kmTopping())');
    const loai = Object.keys(ASSIST_KIND_LABEL).sort((a, b) => (Number(c.kinds[a].rank) || 9) - (Number(c.kinds[b].rank) || 9));
    const goiY = dongKm('Gợi ý bán trên quầy', `Tối đa ${c.maxSuggestions} gợi ý một lúc`, c.enabled, "ghi(()=>troGat('enabled'))", 'ghi(()=>troSo())')
      + dongKm('Mời nâng size', 'Tự tính từ giá size M và L', c.upsell.autoUpsize.enabled !== false, "ghi(()=>troGat('upsize'))")
      + loai.map((k, i) => `<div class="hang"><span class="chu">${i + 1}. ${esc(ASSIST_KIND_LABEL[k])}</span><button class="tron-n" aria-label="Đưa lên" ${i ? '' : 'disabled style="opacity:.3"'} onclick="ghi(()=>troDoi('${k}',-1))">↑</button><button class="tron-n" aria-label="Đưa xuống" ${i < loai.length - 1 ? '' : 'disabled style="opacity:.3"'} onclick="ghi(()=>troDoi('${k}',1))">↓</button>${gat(c.kinds[k].enabled !== false, `ghi(()=>troGat('${k}'))`, ASSIST_KIND_LABEL[k])}</div>`).join('');
    return `<div class="luoi2"><div class="the">${dauThe('tang', 'Khuyến mãi', 'Áp ở quầy khi đủ điều kiện')}${khuyen}</div><div class="the">${dauThe('chuong', 'Gợi ý bán', 'Các máy quầy nhận ngay')}${goiY}${themGoiY(c)}</div>
      <div class="the">${dauThe('so', 'Bán qua App', 'Đơn từ ứng dụng giao hàng')}${dongKm('Nhận đơn qua App', sanPt() ? `Trừ phí sàn ${so(sanPt())}% khỏi bill` : 'Chưa đặt phí sàn', K.san?.enabled === true, 'ghi(()=>sanGat())', 'ghi(()=>sanSua())')}${giaiThich('Tắt thì quầy không hiện nút «Bán qua App».')}</div></div>`;
  }
  const ghiKm = async (phan, gia) => {
    await N.db.ref('togoSettings_gieogieo/' + phan).set(gia);
    logAudit('update', 'promotion', phan, gia);
  };
  root.kmGat = async function (phan) {
    try { const c = km(phan); c.enabled = !c.enabled; await ghiKm(phan, c); toast(c.enabled ? 'Đã bật' : 'Đã tắt'); }
    catch (e) { loi(e); }
  };
  // Phí sàn: ghi lên cloud, mọi quầy nhận ngay; quầy không chỉnh được.
  const sanPt = () => { const p = Number(K.san?.feePct); return p > 0 && p <= 100 ? p : 0; };
  const ghiSan = async sua => { await N.db.ref('appFeeSettings_gieogieo').update(sua); logAudit('update', 'app_fee', 'current', sua); };
  root.sanGat = async function () {
    if (K.san?.enabled !== true && !sanPt()) return root.sanSua(true);          // bật lần đầu: phải có % trước
    try { const enabled = K.san?.enabled !== true; await ghiSan({ enabled }); toast(enabled ? 'Đã bật — quầy hiện nút Bán qua App' : 'Đã tắt — quầy ẩn nút Bán qua App'); }
    catch (e) { loi(e); }
  };
  root.sanSua = bat => mo('Phí sàn', `<div class="luoi-o">${oPt('Phí sàn (%)', 'san-pt', sanPt())}</div>${giaiThich('Phần trăm sàn giữ lại, trừ khỏi bill khi quầy bật «Bán qua App».')}${chanLuu2(`sanLuu(${bat === true})`)}`);
  root.sanLuu = bat => luu(async () => {
    const pct = ptO('san-pt');
    if (!pct || pct > 100) return toast('Nhập phí sàn lớn hơn 0, tối đa 100');
    await ghiSan({ feePct: pct, ...(bat ? { enabled: true } : {}) });
    dong(); toast(bat ? 'Đã lưu và bật Bán qua App' : 'Đã lưu phí sàn');
  });
  const soO = id => Number(String($(id).value).replace(/\D/g, '')) || 0;
  // Phần trăm nhận số lẻ: «7,5» và «7.5» đều là bảy phẩy rưỡi.
  const ptO = id => Math.round((parseFloat(String($(id).value).replace(',', '.').replace(/[^\d.]/g, '')) || 0) * 100) / 100;
  const oPt = (t, id, v) => truong(t, `<input id="${id}" inputmode="decimal" value="${v ? so(v) : ''}">`);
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
    mo('Giảm theo số ly', `<div class="luoi-o">${oSo('Từ số ly', 'km-min', c.minQty)}${oPt('Giảm (%)', 'km-pt', c.pct)}${oSo('Giảm tối đa', 'km-max', c.maxAmt)}</div>${chanLuu2('kmLuuGiam()')}`);
  };
  root.kmLuuGiam = () => luu(async () => {
    const minQty = soO('km-min'), pct = ptO('km-pt'), maxAmt = soO('km-max');
    if (!minQty || !pct || pct > 100) return toast('Nhập số ly và phần trăm giảm (trên 0, tối đa 100)');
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
  // Lưu hỏng thì NÉM lỗi: nơi gọi không được đóng cửa sổ hay mở màn khác đè lên thông báo.
  async function ghiTro(sua) {
    const c = troCfg(); sua(c);
    await N.db.ref('sales_assist_config_gieogieo').set(c);
    logAudit('update', 'sales_assist', 'config', {});
    toast('Đã lưu — các máy quầy nhận ngay');
  }
  const ghiTroRoi = (sua, xong) => ghiTro(sua).then(xong).catch(loi);
  root.troGat = k => ghiTroRoi(c => {
    if (k === 'enabled') c.enabled = !c.enabled;
    else if (k === 'upsize') c.upsell.autoUpsize.enabled = c.upsell.autoUpsize.enabled === false;
    else c.kinds[k].enabled = c.kinds[k].enabled === false;
  });
  root.troDoi = (k, buoc) => ghiTroRoi(c => {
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

  // ── Gợi ý bán: luật mời thêm, cặp món – topping, hiệu quả (sales_assist_*) ──
  const hangMo = (t, p, bam) => hang(t, p, '<span class="sl">Xem</span>', bam);
  const dsLuatMoi = c => mang(c.upsell.rules);
  const dsCap = c => Object.entries(c.topping.pairs || {}).filter(([, v]) => mang(v).length);
  const themGoiY = c => hangMo('Luật mời thêm', `${dsLuatMoi(c).filter(r => r.enabled !== false).length} luật đang chạy`, 'troLuat()')
    + hangMo('Cặp món – topping', `${dsCap(c).length} món đã khai`, 'troCap()')
    + hangMo('Topping đẩy bán, loại trừ', 'Ngưỡng để một topping được gợi ý', 'ghi(()=>troTop())')
    + hangMo('Hiệu quả gợi ý', 'Gợi ý nào khách đồng ý', 'troHieuQua(7)');

  root.troLuat = function () {
    const ds = dsLuatMoi(troCfg());
    mo('Luật mời thêm', `<div class="goi">Câu mời quán tự khai. Chỗ điền: {qty} số ly trong đơn, {tong} tiền đơn.</div>
      ${ds.map(r => dongKm(esc(r.name || 'Luật chưa đặt tên'), esc(r.say || ''), r.enabled !== false, `ghi(()=>troLuatBat(${q(r.id)}))`, `ghi(()=>troLuatSua(${q(r.id)}))`)).join('') || '<div class="trong">Chưa có luật nào.</div>'}
      <button class="nut rong" style="margin-top:14px" onclick="ghi(()=>troLuatSua(''))">+ Thêm luật</button>`, 'rong');
  };
  root.troLuatBat = id => ghiTroRoi(c => { c.upsell.rules = dsLuatMoi(c).map(r => (r.id === id ? { ...r, enabled: r.enabled === false } : r)); }, () => root.troLuat());
  root.troLuatSua = function (id) {
    const r = dsLuatMoi(troCfg()).find(x => x.id === id) || { kind: 'custom', when: {} }, w = r.when || {};
    mo(id ? 'Sửa luật mời thêm' : 'Thêm luật mời thêm', `${truong('Tên luật (để mình nhớ)', `<input id="lm-ten" value="${esc(r.name || '')}">`)}
      ${truong('Câu nói cho nhân viên', `<input id="lm-cau" value="${esc(r.say || '')}">`)}
      ${truong('Nút trên quầy', `<select id="lm-nut"><option value="custom">Chỉ ghi «đã hỏi khách»</option><option value="attach" ${r.kind === 'attach' ? 'selected' : ''}>Mở màn chọn món để thêm</option></select>`)}
      <div class="luoi-o">${oSo('Đơn có ít nhất (ly)', 'lm-ly', Number(w.minQty) || 0)}${oSo('Đơn từ (đ)', 'lm-tien', Number(w.minAmount) || 0)}</div>
      <div class="truong" style="margin-top:12px"><span>Chỉ khi đơn có một trong các món (không chọn = mọi món)</span>${chonNhieu('lm-mon', monDs(), mang(w.itemIds))}</div>
      ${chanLuu2(`troLuatLuu(${q(id || '')})`, id ? `<button class="nut trang" onclick="troLuatXoa(${q(id)})">Xoá luật</button>` : '')}`, 'to');
  };
  root.troLuatLuu = id => luu(async () => {
    const cau = $('lm-cau').value.trim();
    if (!cau) return toast('Nhập câu nói cho nhân viên');
    const sua = { name: $('lm-ten').value.trim(), say: cau, kind: $('lm-nut').value }, when = { minQty: soO('lm-ly'), minAmount: soO('lm-tien'), itemIds: daChon('lm-mon') };
    await ghiTro(c => {
      const ds = dsLuatMoi(c), cu = ds.find(x => x.id === id);
      const r = { id: id || 'ups_' + vnDate().getTime().toString(36), enabled: true, ...cu, ...sua, when: { ...(cu?.when || {}), ...when } };
      c.upsell.rules = cu ? ds.map(x => (x.id === id ? r : x)) : [...ds, r];
    });
    root.troLuat();
  });
  root.troLuatXoa = id => hoi('Xoá luật này?', 'Quầy sẽ không mời theo luật này nữa.', 'Xoá', () => ghiTroRoi(c => { c.upsell.rules = dsLuatMoi(c).filter(r => r.id !== id); }, () => root.troLuat()), true);

  root.troCap = function () {
    const c = troCfg(), tenTp = v => ten(topDs(), mang(v));
    mo('Cặp món – topping', `<div class="goi">Cặp quán tự khai luôn được ưu tiên hơn số liệu bán. Dùng cho món mới hoặc cặp biết chắc là ngon.</div>
      ${dsCap(c).map(([id, v]) => hang(esc(monDs().find(m => m.id === id)?.ten || '(món đã xoá)'), esc(tenTp(v)), '<span class="sl">Sửa</span>', `ghi(()=>troCapSua(${q(id)}))`)).join('') || '<div class="trong">Chưa khai cặp nào.</div>'}
      ${truong('Thêm cho món', `<select onchange="if(this.value){const v=this.value;ghi(()=>troCapSua(v))}"><option value="">Chọn món…</option>${monDs().filter(m => !mang(c.topping.pairs?.[m.id]).length).map(m => `<option value="${esc(m.id)}">${esc(m.ten)}</option>`).join('')}</select>`)}`, 'rong');
  };
  root.troCapSua = function (id) {
    mo('Topping đi kèm · ' + (monDs().find(m => m.id === id)?.ten || ''), `${chonNhieu('cap-tp', topDs(), mang(troCfg().topping.pairs?.[id]))}
      ${giaiThich('Bỏ chọn hết rồi Lưu để xoá cặp này.')}${chanLuu2(`troCapLuu(${q(id)})`)}`, 'to');
  };
  root.troCapLuu = id => luu(async () => {
    const tp = daChon('cap-tp');
    await ghiTro(c => { const p = { ...(c.topping.pairs || {}) }; if (tp.length) p[id] = tp; else delete p[id]; c.topping.pairs = p; });
    root.troCap();
  });

  root.troTop = function () {
    const t = troCfg().topping;
    mo('Topping đẩy bán, loại trừ', `<div class="truong"><span>Đang cần đẩy bán</span>${chonNhieu('tt-day', topDs(), mang(t.pushToppingIds))}</div>
      <div class="truong" style="margin-top:12px"><span>Không bao giờ gợi ý</span>${chonNhieu('tt-bo', topDs(), mang(t.excludeToppingIds))}</div>
      <div class="luoi-o" style="margin-top:12px">${oSo('Món được gợi ý cùng lúc (1–3)', 'tt-mon', t.maxCards)}${oSo('Topping mỗi gợi ý (1–3)', 'tt-sl', t.maxPerCard)}
      ${oPt('Khách chọn ít nhất (%)', 'tt-pt', Math.round((Number(t.minRate) || 0) * 10000) / 100)}${oSo('Món đã bán ít nhất (ly)', 'tt-mau', t.minSample)}</div>
      ${chanLuu2('troTopLuu()')}`, 'to');
  };
  root.troTopLuu = () => luu(async () => {
    const trong13 = id => Math.max(1, Math.min(3, soO(id) || 1));
    const sua = { pushToppingIds: daChon('tt-day'), excludeToppingIds: daChon('tt-bo'), maxCards: trong13('tt-mon'), maxPerCard: trong13('tt-sl'), minRate: Math.min(100, ptO('tt-pt')) / 100, minSample: soO('tt-mau') };
    await ghiTro(c => { Object.assign(c.topping, sua); }); dong();
  });

  const lui = n => dkey(vnDate(Date.now() - n * 86400000));
  const pt = (a, b) => (b > 0 ? Math.round(a * 100 / b) + '%' : '—');
  // Cách gộp như _assistAggregate của app cũ. Chỉ đo được tương quan, không phải nhân quả.
  function gopNhatKy(logs) {
    const kinds = {}, tops = {}, nv = {}, coAd = [], koAd = [];
    let hien = 0, lam = 0, dongY = 0, them = 0;
    logs.forEach(l => {
      const ds = mang(l.suggestions), ad = ds.some(x => x.applied), tong = Number(l.totalFinal) || 0;
      hien += ds.length;
      if (ad) { coAd.push(tong); them += tong - (Number(l.totalBefore) || 0); } else koAd.push(tong);
      ds.forEach(x => {
        if (x.action === 'accepted') lam++;
        if (x.applied) dongY++;
        const k = kinds[x.kind] || (kinds[x.kind] = { hien: 0, lam: 0, dongY: 0 });
        k.hien++; if (x.action === 'accepted') k.lam++; if (x.applied) k.dongY++;
        if (x.kind === 'topping') mang(x.meta?.toppingNames).forEach(n => { const t = tops[n] || (tops[n] = { hien: 0, ban: 0 }); t.hien++; if (x.applied && (x.chosen === n || !x.chosen)) t.ban++; });
      });
      mang(l.staffOnShift).forEach(e => { const key = e.name || e.id || '—', st = nv[key] || (nv[key] = { don: 0, hien: 0, lam: 0, dongY: 0 });
        st.don++; st.hien += ds.length; st.lam += ds.filter(x => x.action === 'accepted').length; st.dongY += ds.filter(x => x.applied).length; });
    });
    const tb = a => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : 0);
    return { don: logs.length, hien, lam, dongY, coAd: coAd.length, koAd: koAd.length, tbCo: tb(coAd), tbKo: tb(koAd), them: coAd.length ? Math.round(them / coAd.length) : 0, kinds, tops, nv };
  }
  let lanXem = 0;
  root.troHieuQua = async function (ngay) {
    const lan = ++lanXem;
    mo('Hiệu quả gợi ý', '<div class="trong">Đang đọc nhật ký…</div>', 'rong');
    let d;
    try {
      const tu = lui(ngay - 1), den = lui(0);
      const goi = await Promise.all(N.cacDiem().map(id => root.GieoData.collFor('sales_assist_logs_gieogieo', id).where('businessDate', '>=', tu).where('businessDate', '<=', den).get()));
      d = gopNhatKy(goi.flatMap(s => s.docs.map(x => x.data())));
    } catch (e) { return loi(e); }
    if (lan !== lanXem || $('pp-tieu').textContent !== 'Hiệu quả gợi ý') return;
    const c = troCfg();
    const bang = (t, ds) => (ds.length ? `<div class="khoi"><div class="khoi-dau"><b>${t}</b></div>${ds.join('')}</div>` : '');
    mo('Hiệu quả gợi ý', `<div class="chip">${[7, 30, 90].map(n => `<button class="${n === ngay ? 'on' : ''}" onclick="troHieuQua(${n})">${n} ngày</button>`).join('')}</div>
      ${d.don ? `${hang('Đơn có gợi ý', d.hien + ' gợi ý đã hiện', `<b>${d.don}</b>`)}
        ${hang('Nhân viên có mời', '', `<b>${pt(d.lam, d.hien)}</b>`)}${hang('Khách thật sự đồng ý', 'So giỏ lúc gợi ý với đơn lúc chốt', `<b>${pt(d.dongY, d.hien)}</b>`)}
        ${hang('Đơn trung bình có nhận gợi ý', d.coAd + ' đơn', `<b>${tien(d.tbCo)}</b>`)}${hang('Đơn trung bình không nhận', d.koAd + ' đơn', `<b>${tien(d.tbKo)}</b>`)}
        ${giaiThich('Hai dòng trên là tương quan: đơn to vốn dễ có gợi ý hơn, đừng đọc thành «gợi ý làm tăng ngần này tiền».')}
        ${bang('Theo loại gợi ý', Object.entries(d.kinds).sort((a, b) => b[1].hien - a[1].hien).map(([k, v]) => hang(esc(ASSIST_KIND_LABEL[k] || k), `hiện ${v.hien} · mời ${pt(v.lam, v.hien)}`, `<span class="sl">đồng ý ${pt(v.dongY, v.hien)}</span>`)))}
        ${bang('Topping bán được nhờ gợi ý', Object.entries(d.tops).sort((a, b) => b[1].ban - a[1].ban).slice(0, 10).map(([n, v]) => hang(esc(n), `được gợi ý ${v.hien}`, `<span class="sl">${v.ban} · ${pt(v.ban, v.hien)}</span>`)))}
        ${bang('Theo người trong ca', Object.entries(d.nv).sort((a, b) => b[1].dongY - a[1].dongY).map(([n, v]) => hang(esc(n), `${v.don} đơn · mời ${pt(v.lam, v.hien)}`, `<span class="sl">đồng ý ${pt(v.dongY, v.hien)}</span>`)))}`
      : '<div class="trong">Chưa có đơn nào có gợi ý trong khoảng này.</div>'}
      <div class="hang"><span class="chu">Ghi nhật ký gợi ý<small>Tắt thì màn này không có số mới.</small></span>${gat(c.logEnabled !== false, 'ghi(()=>troNhatKy(' + ngay + '))', 'Ghi nhật ký gợi ý')}</div>
      <button class="nut trang rong" id="tro-dung" style="margin-top:14px" onclick="ghi(()=>troDung(${ngay}))">Dựng lại bảng topping hay chọn (60 ngày)</button>
      ${giaiThich('Đếm lại từ đơn đã bán để quầy gợi ý topping đúng món. Nên chạy mỗi tuần một lần.')}`, 'rong');
  };
  root.troNhatKy = ngay => ghiTroRoi(c => { c.logEnabled = c.logEnabled === false; }, () => root.troHieuQua(ngay));
  root.troDung = async function () {
    if (dang) return;
    dang = true; if ($('tro-dung')) $('tro-dung').disabled = true;
    try {
      const items = {}, tops = {}; let soDon = 0;
      for (let i = 0; i < 60; i++) {
        const v = (await N.db.ref('orders_gieogieo/' + lui(i).replace(/-/g, '/')).once('value')).val() || {};
        const don = Object.values(v).filter(o => o && o.trangThai !== 'huy' && !o.boSungCua);
        soDon += don.length;
        don.forEach(o => mang(o.itemsArray).forEach(c => {
          if (!c || !c.itemId || c.isFood) return;
          const n = Number(c.qty) || 1, rec = items[c.itemId] || (items[c.itemId] = { name: c.name || '', cups: 0, toppings: {} });
          rec.cups += n;
          mang(c.toppings).forEach(t => {
            if (!t) return;
            const tid = t.id || t.toppingId || 'name:' + String(t.name || '').replace(/[.#$\[\]\/]/g, ' ');
            (rec.toppings[tid] || (rec.toppings[tid] = { name: t.name || '', cups: 0 })).cups += n;
            (tops[tid] || (tops[tid] = { name: t.name || '', cups: 0 })).cups += n;
          });
        }));
      }
      await N.db.ref('sales_assist_stats_gieogieo').set({ items, toppings: tops, days: 60, updatedAt: vnDate().toISOString(), orders: soDon });
      toast(`Đã dựng từ ${soDon} đơn, ${Object.keys(items).length} món`);
    } catch (e) { loi(e); }
    finally { dang = false; if ($('tro-dung')) $('tro-dung').disabled = false; }
  };

  const goc = root.manMon;
  root.manMon = function () {
    if (monTab === 'bb') return dau() + manBb();
    if (monTab === 'km') return dau() + manKm();
    return goc();
  };
})(window);
