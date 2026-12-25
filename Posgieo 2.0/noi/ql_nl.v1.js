// Quản lý Gieo mới ▸ form nguyên liệu: quy cách to BỌC quy cách nhỏ (mẫu docs/mau/mau_quanlygieo_form_nguyen_lieu_v2.html).
// Ghi đúng các trường app cũ dùng (packagingUnits, countUnitName, costPerUnit, minStock…); trường khác của bản ghi giữ nguyên.
(function (root) {
  'use strict';
  const N = root.NoiQL;
  if (!N) return;
  const f = (n, le = 2) => Number(n || 0).toLocaleString('vi-VN', { maximumFractionDigits: le });
  const tron = n => Math.round((Number(n) || 0) * 1e6) / 1e6;
  const so = v => Number(String(v).replace(',', '.')) || 0;
  const item = id => root.INVENTORY_ITEMS.find(x => x.id === id);
  const q = s => esc(JSON.stringify(String(s)));
  const loi = e => root.showError((e && (e.message || e.code)) || String(e));
  const laTheTich = u => u === 'ml' || u === 'l';
  const TOI_DA_DC = 5;

  const css = document.createElement('style');
  css.textContent = `.nhom-f{border:1px solid var(--line);border-radius:26px;background:#fff;padding:14px 12px 12px;margin-top:12px}
.nhom-f>h4{font-weight:400;font-size:17px;margin:0 2px 8px;display:flex;align-items:center;justify-content:space-between;gap:8px}.nhom-f>h4 small{font-size:13px;color:var(--mo)}.nhom-f .truong{margin:0}
.chuoi{font-size:16px;text-align:center;background:var(--c);color:#fff;border-radius:18px;padding:10px 12px;line-height:1.4}
.boc{border:2px solid var(--c);border-radius:22px;padding:10px;margin-top:10px;background:#fff}.boc .boc{border-color:#6f8fc0;border-radius:18px}.boc .boc .boc{border-color:#b3c4e0;border-radius:16px}
.boc-dau{display:flex;align-items:center;gap:8px}.boc-dau input.ten{flex:1;min-width:0;height:42px;border:0;border-radius:14px;background:var(--c-nhat);color:var(--c);font:inherit;font-size:18px;padding:0 12px;outline:0}
.boc-dau .tong{font-size:14px;color:var(--mo);white-space:nowrap}.boc-dau .bo{width:34px;height:34px;border-radius:50%;background:var(--fill);flex:0 0 auto}
.cau{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:8px;font-size:15px;color:var(--muc)}
.cau input{width:92px;height:42px;border:1px solid var(--line);border-radius:14px;background:var(--fill);font:inherit;font-size:18px;text-align:center;outline:0}.cau input.gia{width:140px}.cau input[type=date]{width:170px;font-size:15px}
.vai{display:flex;gap:6px;margin-top:8px}.vai button{flex:1;min-height:38px;border-radius:999px;border:1px solid var(--line);background:var(--fill);font:inherit;font-size:13.5px;color:var(--mo)}.vai button.on{background:var(--c);border-color:var(--c);color:#fff}
.goc{margin-top:10px;border-radius:14px;background:var(--fill);border:1px dashed #9aabc9;padding:9px 12px;font-size:14.5px}.goc small{display:block;color:var(--mo)}
.boc-them{width:100%;margin-top:10px;min-height:44px;border-radius:999px;border:1.5px dashed var(--c);color:var(--c);background:#fff;font:inherit;font-size:15px}
.chon3{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.chon3 button{min-height:52px;border-radius:18px;border:1px solid var(--line);background:var(--fill);font:inherit;font-size:14px;line-height:1.25;padding:4px}
.chon3 button.on{background:var(--c);border-color:var(--c);color:#fff}.chon3 button:disabled{opacity:.35}
.con{margin:8px 0 0 10px;padding-left:12px;border-left:3px solid var(--c-nhat);display:grid;gap:8px}
.vi-du{font-size:14px;color:var(--c);background:var(--c-nhat);border-radius:16px;padding:9px 12px;line-height:1.45}
.nhom-f .hang{margin:0;border:1px solid var(--line);border-radius:18px;background:var(--fill);min-height:48px;padding:6px 12px 6px 14px}
.the-anh{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:6px}@media (min-width:600px){.the-anh{grid-template-columns:repeat(4,minmax(0,1fr))}}
.the-anh button{position:relative;border:1.5px solid var(--line);border-radius:20px;background:#fff;padding:6px 6px 8px;font:inherit;text-align:center;color:var(--muc);min-width:0}
.the-anh button.on{border:2.5px solid var(--c);background:var(--c-nhat)}
.the-anh img,.the-anh .trong-anh{width:100%;aspect-ratio:1/1;object-fit:contain;border-radius:14px;background:#fff;display:grid;place-items:center;color:var(--mo);font-size:22px}
.the-anh b{display:block;font-weight:400;font-size:13.5px;line-height:1.25;margin-top:4px;overflow-wrap:anywhere}.the-anh small{display:block;font-size:12.5px;color:var(--mo)}
.the-anh i{position:absolute;top:8px;right:8px;min-width:24px;height:24px;border-radius:50%;background:var(--c);color:#fff;font-style:normal;font-size:13px;display:grid;place-items:center}
.vo{display:flex;align-items:center;gap:10px;margin-top:8px;border:1px solid var(--line);border-radius:16px;padding:6px 10px;background:var(--fill);font-size:14px}.vo img{width:46px;height:46px;background:#fff;border-radius:12px;object-fit:contain}`;
  document.head.appendChild(css);

  // ── Thẻ ảnh dụng cụ / bì (dùng cả ở form bán thành phẩm) ──
  const anhCua = v => (v && (v.imageUrl || ((v.variants || []).find(x => x.imageUrl) || {}).imageUrl)) || '';
  const biCua = v => { const a = (v.variants || []).map(x => Number(x.tareG) || 0); if (!a.length) return 'chưa có bì'; const lo = Math.min(...a), hi = Math.max(...a); return `bì ${lo === hi ? f(lo) : f(lo) + '–' + f(hi)} g`; };
  const the = (anh, ten_, phu, on, bam, thu, chu) => `<button type="button" class="${on ? 'on' : ''}" aria-pressed="${on}" onclick="${bam}">${anh ? `<img src="${esc(anh)}" alt="">` : `<span class="trong-anh">${esc(chu || chuDau(ten_ || '?'))}</span>`}<b>${esc(ten_)}</b><small>${esc(phu)}</small>${thu ? `<i>${thu}</i>` : ''}</button>`;
  // Danh sách dụng cụ để chọn; `chon` = mã đã chọn theo thứ tự hiện ở quầy.
  N.theDungCu = (chon, ham) => {
    const ds = N.du.vessels.filter(v => v.active !== false || chon.includes(v.id));
    if (!ds.length) return '<div class="goi">Chưa khai dụng cụ đựng — khai ở Danh mục ▸ Bì cân.</div>';
    return `<div class="the-anh">${ds.map(v => { const i = chon.indexOf(v.id); return the(anhCua(v), v.name || v.code || v.id, biCua(v), i >= 0, `${ham}(${q(v.id)})`, i >= 0 ? i + 1 : ''); }).join('')}</div>`;
  };
  N.TOI_DA_DC = TOI_DA_DC;

  // ── Trạng thái form ──
  // cap[0] = gói nhỏ nhất; mỗi cấp chứa n lần cấp bên trong. `moc` = số quy đổi đã lưu (giữ nguyên tới khi sửa, tránh trôi số lẻ).
  // Giá (cpu) và ngưỡng (minBase) luôn giữ theo đơn vị pha chế; ô nhập chỉ là cách nhìn theo một quy cách.
  let nl = null, dangLuu = false;
  const tong = i => {
    if (i < 0 || !nl.cap[i]) return 1;
    return nl.cap[i].moc != null ? nl.cap[i].moc : tron(so(nl.cap[i].n) * tong(i - 1));
  };
  const ten = i => (i < 0 ? nl.unit : nl.cap[i].ten.trim() || `quy cách ${i + 1}`);
  const heGoc = u => ({ g: 1, kg: 1000, ml: so(nl.tiTrong), l: 1000 * so(nl.tiTrong) }[u] || 0);
  const canDuoc = () => vesselUnitSupported(nl.unit) || (laTheTich(nl.unit) && so(nl.tiTrong) > 0);
  const giaHien = () => (nl.cpu > 0 && tong(nl.mua) > 0 ? String(Math.round(nl.cpu * tong(nl.mua) * 100) / 100) : '');
  const minHien = () => (tong(nl.dem) > 0 ? String(Math.round(nl.minBase / tong(nl.dem) * 1000) / 1000) : '0');

  root.moNl = function (id) {
    const m = id ? item(id) : null;
    const goc = ((m && m.packagingUnits) || []).filter(p => p && p.name && Number(p.baseQty) > 0);
    const ds = goc.slice().sort((a, b) => Number(a.baseQty) - Number(b.baseQty));
    const cap = m ? ds.map((p, i) => ({ ten: p.name, n: tron(Number(p.baseQty) / (i ? Number(ds[i - 1].baseQty) : 1)), moc: Number(p.baseQty), goc: p })) : [{ ten: 'gói', n: 500, moc: null, goc: null }];
    nl = { id: id || null, name: m?.name || '', unit: m?.unit || 'g', theo: m ? (m.trackingMode || 'none') : 'unit', cap,
      mua: m ? (goc.length ? ds.indexOf(goc[0]) : -1) : 0, dem: m ? ds.findIndex(p => p.name === m.countUnitName) : 0,
      cpu: Number(m?.costPerUnit) || 0, minBase: Number(m?.minStock) || 0, gia: '', min: '', tuNgay: dkey(vnDate()),
      han: Number(m?.openShelfLifeHours) || 0, inTem: !!m?.printOpenLabel, nguyen: !!m?.prepWholePack, nv: m ? m.staffCounts !== false : true,
      baoBi: !!m?.isPackagingMaterial, kho: m ? m.stockManaged !== false : true,
      tiTrong: Number(m?.densityGPerMl) > 0 ? Number(m.densityGPerMl) : '', bi: m?.originalPackId || '', dc: [...(m?.vesselIds || [])], nhom: m?.nhomDeNham || '' };
    nl.gia = giaHien(); nl.min = minHien();
    ve_();
  };

  // ── Phần đổi theo số đang gõ (không vẽ lại cả form để khỏi mất con trỏ) ──
  const chuoi = () => {
    if (!nl.cap.length) return 'Chỉ tính theo ' + esc(nl.unit);
    return nl.cap.map((c, i) => `1 ${esc(ten(i))} = ${f(i ? so(c.n) : tong(0), 3)} ${esc(ten(i - 1))}`).reverse().join('<br>');
  };
  const giaCap = i => `${f(Math.round(nl.cpu * tong(i) * 100) / 100)}đ`;
  function viDu() {
    const i = nl.cap.length ? 0 : -1, day = i < 0 ? 1000 : tong(0), p = (N.du.packs || []).find(x => x.id === nl.bi);
    const bi = Number(p?.variants?.[0]?.tareG) || 0, he = heGoc(nl.unit);
    if (!(day > 0) || !he) return 'Nhập số chứa bên trong để xem ví dụ cân.';
    return `Ví dụ: đặt ${esc(ten(i))} đầy lên cân được <b>${f(Math.round(day * he + bi))} g</b> → trừ bì ${f(bi)} g → ra <b>${f(day)} ${esc(nl.unit)}</b>.`;
  }
  function tinh() {
    const d = (s, fn) => document.querySelectorAll('#pp-noi ' + s).forEach(fn);
    if ($('nl-chuoi')) $('nl-chuoi').innerHTML = chuoi();
    d('[data-tong]', e => { e.textContent = f(tong(+e.dataset.tong), 3); });
    d('[data-ten]', e => { e.textContent = ten(+e.dataset.ten); });
    d('[data-u]', e => { e.textContent = ten(nl.dem); });
    d('[data-gia]', e => { e.textContent = giaCap(+e.dataset.gia); });
    if ($('nl-minqd')) $('nl-minqd').textContent = `= ${f(nl.minBase, 3)} ${nl.unit}`;
    if ($('nl-vidu')) $('nl-vidu').innerHTML = viDu();
  }

  root.datNl = (k, v) => {
    if (k === 'gia') { nl.gia = v; const t = tong(nl.mua); if (t > 0) nl.cpu = so(v) / t; }
    else if (k === 'min') { nl.min = v; nl.minBase = tron(so(v) * tong(nl.dem)); }
    else if (k === 'unit') { nl.unit = v; return ve_(); }
    else if (k === 'trackingMode') { nl.theo = v; return ve_(); }
    else if (k === 'bi') { nl.bi = v; return ve_(); }
    else nl[k] = v;
    tinh();
  };
  root.capTen = (i, v) => { nl.cap[i].ten = v; tinh(); };
  root.capN = (i, v) => {
    nl.cap[i].n = v;
    for (let j = i; j < nl.cap.length; j++) nl.cap[j].moc = null;
    if (nl.mua >= i && nl.gia !== '' && tong(nl.mua) > 0) nl.cpu = so(nl.gia) / tong(nl.mua);
    if (nl.dem >= i && tong(nl.dem) > 0) nl.minBase = tron(so(nl.min) * tong(nl.dem));
    tinh();
  };
  root.nlDem = i => { nl.dem = i; nl.min = minHien(); ve_(); };
  root.nlMua = i => { nl.mua = i; nl.gia = giaHien(); ve_(); };
  root.nlBoc = () => {
    nl.cap.push({ ten: '', n: '', moc: null, goc: null }); ve_();
    const o = $('cap-ten-' + (nl.cap.length - 1)); if (o) o.focus();
  };
  // Bỏ một lớp: lớp ngoài nó chứa thẳng lớp trong, tổng của các lớp còn lại không đổi.
  root.nlBo = i => {
    const ngoai = nl.cap[i + 1];
    if (ngoai) { if (ngoai.moc == null) ngoai.moc = tong(i + 1) || null; ngoai.n = tron(so(ngoai.n) * (so(nl.cap[i].n) || 1)); }
    nl.cap.splice(i, 1);
    const dich = x => (x > i ? x - 1 : x === i ? i - 1 : x);
    nl.dem = dich(nl.dem); nl.mua = dich(nl.mua);
    if (nl.mua < 0 && nl.cap.length) nl.mua = 0;
    nl.gia = giaHien(); nl.min = minHien(); ve_();
  };
  root.batNl = k => {
    nl[k] = !nl[k];
    if (k === 'baoBi' && nl.baoBi && nl.theo === 'unit') nl.theo = 'batch';   // bao bì không dán tem từng cái
    ve_();
  };
  root.datTiTrong = v => { const truoc = canDuoc(); nl.tiTrong = v; if (truoc !== canDuoc()) { ve_(); const o = $('nl-tiTrong'); if (o) o.focus(); } else tinh(); };
  root.chonDungCu = id => {
    const i = nl.dc.indexOf(id);
    if (i >= 0) nl.dc.splice(i, 1);
    else { if (nl.dc.length >= TOI_DA_DC) return toast(`Tối đa ${TOI_DA_DC} dụng cụ — bỏ bớt một cái trước`); nl.dc.push(id); }   // thứ tự chọn = thứ tự trên POS
    ve_();
  };

  // ── Vẽ ──
  const oSo = (id, v, ham, them = '') => `<input id="${id}" type="number" inputmode="decimal" value="${esc(v)}" oninput="${ham}" ${them}>`;
  const giaO = i => (nl.mua === i
    ? `<div class="cau">Giá mua 1 <span data-ten="${i}">${esc(ten(i))}</span> ${oSo('nl-gia', nl.gia, "datNl('gia',this.value)", 'class="gia"')} đ</div>`
    : `<div class="cau" style="color:var(--mo);font-size:14px">Giá 1 <span data-ten="${i}">${esc(ten(i))}</span> ≈ <span data-gia="${i}">${giaCap(i)}</span></div>`);
  const vai = i => `<div class="vai"><button type="button" class="${nl.dem === i ? 'on' : ''}" aria-pressed="${nl.dem === i}" onclick="nlDem(${i})">Nhân viên đếm</button><button type="button" class="${nl.mua === i ? 'on' : ''}" aria-pressed="${nl.mua === i}" onclick="nlMua(${i})">Nhập giá ở đây</button></div>`;
  function hop(i, can) {
    if (i < 0) return `<div class="goc"><b>${esc(nl.unit)}</b> · đơn vị pha chế<small>≈ <span data-gia="-1">${giaCap(-1)}</span> mỗi ${esc(nl.unit)}</small>${nl.mua === -1 ? giaO(-1) : ''}<div class="vai"><button type="button" class="${nl.dem === -1 ? 'on' : ''}" aria-pressed="${nl.dem === -1}" onclick="nlDem(-1)">Đếm theo ${esc(nl.unit)}</button></div></div>`;
    const p = i === 0 && can ? (N.du.packs || []).find(x => x.id === nl.bi) : null;
    return `<div class="boc"><div class="boc-dau"><input class="ten" id="cap-ten-${i}" value="${esc(nl.cap[i].ten)}" placeholder="tên quy cách" aria-label="Tên quy cách cấp ${i + 1}" oninput="capTen(${i},this.value)">
      <span class="tong">= <span data-tong="${i}">${f(tong(i), 3)}</span> ${esc(nl.unit)}</span><button type="button" class="bo" aria-label="Bỏ quy cách ${esc(ten(i))}" onclick="nlBo(${i})">✕</button></div>
      <div class="cau">1 <span data-ten="${i}">${esc(ten(i))}</span> chứa ${oSo('cap-n-' + i, nl.cap[i].n, `capN(${i},this.value)`, 'aria-label="Số lượng bên trong"')} <span data-ten="${i - 1}">${esc(ten(i - 1))}</span></div>
      ${p ? `<div class="vo">${anhCua(p) ? `<img src="${esc(anhCua(p))}" alt="">` : ''}<span>Vỏ <span data-ten="0">${esc(ten(0))}</span>: ${esc(p.name || '')}<br>${biCua(p)}</span></div>` : ''}${giaO(i)}${vai(i)}${hop(i - 1, can)}</div>`;
  }
  function ve_() {
    const h = $('o-pp').firstElementChild, cuon = $('o-pp').classList.contains('an') ? 0 : h.scrollTop;   // vẽ lại không nhảy về đầu
    const u = `<span data-u>${esc(ten(nl.dem))}</span>`, tem = nl.kho && nl.theo !== 'none', can = nl.kho && canDuoc();
    // Nguyên liệu nguyên (cùng luật engine): «cái rời» tự suy ra từ đơn vị + cách dán tem; «nguyên hộp» là công tắc bên dưới.
    const nguyen = tem && nl.theo === 'unit' && String(nl.unit).toLowerCase() === 'cái' && !(tong(nl.dem) > 1) ? `Cái rời: nấu phải quét tem ngay từ đầu, mở dùng cũng phải quét. Quét xong là mã hết (huỷ mẻ thì trả lại).`
      : tem && tong(nl.dem) > 1 && nl.nguyen ? `Khi nấu phải quét ${u} còn nguyên mới bắt đầu được; mã chuyển hết, không cân. Số mẻ phải ra tròn ${u}.` : '';
    const gat_ = (t, k, p = '', nhan = t) => hang(t, p, gat(!!nl[k], `batNl('${k}')`, nhan));
    const o = (k, v, them = '') => `<input id="nl-${k}" value="${esc(v)}" oninput="datNl('${k}',this.value)" ${them}>`;
    const dvDs = nl.id && !STOCK_UNITS.includes(nl.unit) ? [nl.unit, ...STOCK_UNITS] : STOCK_UNITS;
    const theo = (k, t, tat) => `<button type="button" data-theo="${k}" class="${nl.theo === k ? 'on' : ''}" aria-pressed="${nl.theo === k}" ${tat ? 'disabled' : ''} onclick="datNl('trackingMode','${k}')">${t}</button>`;
    const packs = (N.du.packs || []).slice();
    const biThe = packs.map(p => the(anhCua(p), p.name || p.id, biCua(p), nl.bi === p.id, `datNl('bi',${q(p.id)})`)).join('')
      + (nl.bi && !packs.some(p => p.id === nl.bi) ? the('', '(mẫu bì đã xoá)', '', true, `datNl('bi','')`) : '')
      + the('', 'Không dùng', 'đã đổ ra ngoài', !nl.bi, `datNl('bi','')`, '', 'Không');
    mo(nl.id ? item(nl.id).name : 'Nguyên liệu mới', `
    <div class="nhom-f"><h4>Món này</h4>${truong('Tên nguyên liệu', o('name', nl.name, 'placeholder="VD: Sữa tươi"'))}
      <div class="truong" style="margin-top:8px"><span>Đơn vị pha chế (nhỏ nhất, dùng trong công thức)</span><div class="chon3">${dvDs.map(x => `<button type="button" data-dv="${esc(x)}" class="${nl.unit === x ? 'on' : ''}" aria-pressed="${nl.unit === x}" ${nl.id && nl.unit !== x ? 'disabled' : ''} onclick="datNl('unit',${q(x)})">${esc(x)}</button>`).join('')}</div></div></div>
    <div class="nhom-f"><h4>Đóng gói<small>to bọc nhỏ</small></h4>
      <div class="chuoi" id="nl-chuoi">${chuoi()}</div>
      <button type="button" class="boc-them" onclick="nlBoc()">+ Bọc ${esc(ten(nl.cap.length - 1))} vào quy cách to hơn</button>
      ${hop(nl.cap.length - 1, can)}
      <div class="cau" style="margin-top:10px">Giá trên áp dụng từ <input id="nl-tuNgay" type="date" value="${esc(nl.tuNgay)}" max="${dkey(vnDate())}" onchange="datNl('tuNgay',this.value)"></div></div>
    <div class="nhom-f"><h4>Theo dõi tồn<small>${gat(nl.kho, "batNl('kho')", 'Quản lý tồn kho')}</small></h4>
    ${!nl.kho ? '<div class="goi">Đang tắt: không tem, không đếm, không cân, không cảnh báo (nước lọc, đá tự làm).</div>' : `
      <div class="truong"><span>Dán tem thế nào</span><div class="chon3">${theo('unit', `Mỗi ${u} một tem`, nl.baoBi)}${theo('batch', 'Một tem cho cả lô')}${theo('none', 'Không dán tem')}</div></div>
      ${tem ? `<div class="con">${truong(`Mở ${u} ra thì dùng được (giờ, 0 = không hạn)`, o('han', nl.han, 'type="number" inputmode="numeric"'))}${gat_(`In tem mới khi mở ${u}`, 'inTem', '', 'In tem khi mở')}${tong(nl.dem) > 1 ? gat_(`Nấu thì dùng nguyên ${u}`, 'nguyen', '', 'Nấu dùng nguyên quy cách') : ''}</div>` : ''}
      ${nguyen ? `<div class="nhac" id="nl-nguyen" style="margin:8px 0 0;border-radius:16px"><span>${nguyen}</span></div>` : ''}
      <div style="display:grid;gap:8px;margin-top:10px">
        <div class="cau" style="margin:0">Báo sắp hết khi còn dưới ${oSo('nl-min', nl.min, "datNl('min',this.value)")} ${u} <span style="color:var(--mo)" id="nl-minqd">= ${f(nl.minBase, 3)} ${esc(nl.unit)}</span></div>
        ${gat_('Nhân viên kiểm kê món này', 'nv')}
        ${gat_('Vật tư bao bì', 'baoBi', 'Túi, ống hút… không dán tem từng cái')}
        ${truong('Nhóm dễ nhầm', o('nhom', nl.nhom, 'placeholder="Không"'))}</div>`}</div>
    ${nl.kho && (vesselUnitSupported(nl.unit) || laTheTich(nl.unit)) ? `<div class="nhom-f"><h4>Cân phần còn lại</h4>
      ${laTheTich(nl.unit) ? `<div class="cau" style="margin:0 0 8px">1 ml nặng ${oSo('nl-tiTrong', nl.tiTrong, 'datTiTrong(this.value)', 'step="0.001" placeholder="1,03"')} g</div>` : ''}
      ${can ? `<div class="con" style="margin-top:0">
        <div class="truong" id="nl-bi"><span>Còn trong <span data-ten="${nl.cap.length ? 0 : -1}">${esc(ten(nl.cap.length ? 0 : -1))}</span> — chọn vỏ gốc</span><div class="the-anh">${biThe}</div></div>
        <div class="truong" id="nl-dc"><span>Đã đổ sang dụng cụ — tối đa ${TOI_DA_DC}, số là thứ tự hiện ở quầy</span>${N.theDungCu(nl.dc, 'chonDungCu')}</div>
        <div class="vi-du" id="nl-vidu">${viDu()}</div></div>` : '<div class="goi">Nhập số gam của 1 ml thì mới cân được món này.</div>'}</div>` : ''}
    <div class="pp-chan"><span class="gian"></span><button class="nut trang" onclick="dong()">Huỷ</button><button class="nut" id="nl-luu" onclick="ghi(luuNl)">Lưu</button></div>`, 'rong');
    h.scrollTop = cuon;
  }

  // ── Lưu ──
  root.luuNl = async function (daHoi) {
    if (dangLuu) return;
    const name = nl.name.trim();
    if (!name) return toast('Nhập tên nguyên liệu');
    if (nl.cap.some(c => !c.ten.trim() || !(so(c.n) > 0))) return toast('Quy cách: nhập đủ tên và số chứa bên trong, hoặc bấm ✕ để bỏ');
    const tenQc = nl.cap.map(c => c.ten.trim());
    if (new Set(tenQc).size !== tenQc.length) return toast('Hai quy cách đang trùng tên');
    if (nl.tuNgay > dkey(vnDate())) return toast('Ngày áp dụng giá không được ở tương lai');
    const cu = nl.id ? item(nl.id) : null;
    const goi = nl.cap.map((c, i) => ({ ...(c.goc || {}), name: c.ten.trim(), baseQty: tong(i) }));
    // Quy cách nhập giá đứng đầu danh sách (mở lại form thì ô giá nằm đúng chỗ cũ). Quy cách = 1 đơn vị pha chế vẫn ghi như app cũ: «1 Gói = 1 cái» là tên cái tem của KIT.
    const packagingUnits = nl.mua >= 0 ? [goi[nl.mua], ...goi.filter((_, i) => i !== nl.mua)] : goi;
    const cpu = nl.cpu, quanKho = nl.kho;
    const trackingMode = !quanKho ? 'none' : nl.baoBi && nl.theo === 'unit' ? 'batch' : nl.theo, tem = trackingMode !== 'none';
    const demQc = quanKho && nl.dem >= 0 && goi[nl.dem] ? goi[nl.dem] : null;
    const can = quanKho && canDuoc(), dcCo = N.du.vessels.length ? nl.dc.filter(id => N.du.vessels.some(v => v.id === id)) : nl.dc;
    const du = { name, minStock: nl.minBase, costPerUnit: cpu, packagingUnits, staffCounts: nl.nv, nhomDeNham: nhomDeNhamNorm(nl.nhom),
      isPackagingMaterial: nl.baoBi, stockManaged: quanKho,
      trackingMode, countUnitName: demQc ? demQc.name : '', openShelfLifeHours: tem ? Number(nl.han) || 0 : 0, printOpenLabel: tem && nl.inTem,
      prepWholePack: tem && !!demQc && demQc.baseQty > 1 && nl.nguyen,
      vesselIds: can ? dcCo.slice(0, TOI_DA_DC) : [], originalPackId: can ? nl.bi : '',
      ...(laTheTich(nl.unit) ? { densityGPerMl: so(nl.tiTrong) > 0 ? so(nl.tiTrong) : 0 } : {}) };
    if (tem && cu && !isTemTrackedItem(cu) && (Number(cu.currentStock) || 0) > 0 && !daHoi)
      return hoi('Bật tem?', `Từ giờ tồn = tổng các mã. Số đang ghi ${f(cu.currentStock)} ${esc(cu.unit || '')} chưa có mã nào nên sẽ không được tính.`, 'Bật tem', () => { ve_(); root.luuNl(true); });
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
})(window);
