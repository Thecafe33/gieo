// Cân trừ bì có ẢNH dụng cụ / bì gốc, và chỉ đưa ra vật đựng đã gắn cho đúng món (mẫu đã duyệt
// docs/mau/mau_posgieo_can_anh_v1.html). Thẻ cân vẫn là `moCan` của vỏ; file này vẽ lại `veCan` và thêm
// `NoiKho.can({itemId|prepId, ten, onXong})` cho các màn Ca / Cân lại. Nạp sau noi_ca.v1.js.
(function () {
  if (!window.NoiKho) return;
  const N = window.NoiKho;
  const bo = document.createElement('style');
  bo.textContent = `
.can-bi.anh{grid-template-columns:repeat(2,minmax(0,1fr))}
.can-bi.anh button{min-width:0;min-height:0;padding:10px;align-items:center;text-align:center;background:#fff;border:1.5px solid #e5e9f1;border-radius:26px}
.can-bi.anh .hinh{display:flex;gap:4px;width:100%;height:118px;justify-content:center;align-items:center}
.can-bi.anh .hinh img{height:100%;width:0;min-width:0;flex:1;object-fit:contain}
.can-bi.anh b{font-size:16.5px;line-height:1.25}.can-bi.anh em{margin-top:2px}
.chu-anh{display:grid;place-items:center;width:78px;height:78px;border-radius:22px;background:#e8f0fb;color:var(--c);font-size:34px}
.can-hero{display:flex;align-items:center;gap:12px;border:2.5px solid var(--c);border-radius:26px;padding:8px 10px 8px 8px;background:#fff}
.can-hero .hinh{display:flex;gap:2px;flex:none}.can-hero .hinh img{width:96px;height:96px;object-fit:contain}
.can-hero .hinh.hai2 img{width:64px}.can-hero .hinh .chu-anh{width:72px;height:72px}
.can-hero>span:nth-child(2){flex:1;min-width:0}.can-hero b{display:block;font-weight:400;font-size:17px;line-height:1.25}.can-hero small{color:#667383;font-size:13px}
.can-nap{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
.can-nap button{flex:1 1 45%;display:flex;align-items:center;gap:8px;min-height:52px;border:1.5px solid #e5e9f1;border-radius:18px;background:#fff;padding:5px 10px 5px 6px;font:inherit;font-size:14px;color:#111;text-align:left}
.can-nap button.on{border-color:var(--c);background:#e8f0fb}.can-nap img{width:42px;height:42px;object-fit:contain}
.can-nhac{margin:0 4px 8px;padding:8px 12px;border-radius:14px;background:#fff4e0;color:#8a5300;font-size:13.5px;line-height:1.4}
@media (max-height:760px){.can-hero .hinh img{width:70px;height:70px}.can-hero .hinh.hai2 img{width:48px}.can-bi.anh .hinh{height:88px}}`;
  document.head.append(bo);

  const anh = u => (u ? `<img src="${esc(u)}" alt="" decoding="async">` : '');
  const chu = ten => `<span class="chu-anh">${esc(String(ten || '?').trim().charAt(0).toUpperCase())}</span>`;
  // Vật đựng trong thẻ cân, kèm vị trí của nó trong danh sách phẳng CAN.ds (mỗi phân loại một dòng).
  function nhomVat() {
    let dau = 0;
    return (CAN.dungCu || []).filter(v => (v.variants || []).length).map(v => { const n = { v, dau, so: v.variants.length }; dau += n.so; return n; });
  }
  // Vỏ gốc đặt trong dụng cụ thì hiện hai ảnh cạnh nhau.
  function hinhVat(v, pl) {
    const ghep = v.phan && v.phan.length > 1;
    const ds = ghep ? v.phan.map((p, i) => (i === 0 && pl && pl.imageUrl) || p) : [(pl && pl.imageUrl) || v.imageUrl];
    return ds.some(Boolean) ? { html: ds.map(anh).join(''), so: ds.filter(Boolean).length } : { html: chu(v.name), so: 1 };
  }
  const biCua = v => { const t = v.variants.map(x => Number(x.tareG) || 0), a = Math.min(...t), b = Math.max(...t); return a === b ? `bì ${fmtG(a)} g` : `bì ${fmtG(a)}–${fmtG(b)} g`; };
  const tenPl = x => (x.label === 'Mặc định' ? '' : x.label || '');
  const nutTay = () => (CAN.onManual ? '<button class="lien" onclick="canTay()">Nhập tay, không cân</button>' : '');

  window.veCan = function () {
    const che = CAN.modeAsk ? `<div class="can-che">${CAN.modeAsk.options.map(([v, n]) => `<button class="${CAN.modeAsk.current === v ? 'on' : ''}" onclick="canChe('${esc(v)}')">${esc(n)}</button>`).join('')}</div>` : '';
    const nhac = CAN.ghiChu ? `<div class="can-nhac">${esc(CAN.ghiChu)}</div>` : '';
    const lan = () => CAN.lan.map((l, i) => `<div class="can-lan"><span>${esc(l.vesselName)} ${esc(l.variantLabel)}<small>${fmtG(l.grossG)} − ${fmtG(l.tareG)} g bì</small></span><b>${fmtG(l.net)} ${esc(CAN.donVi)}</b><button aria-label="Bỏ lần cân này" onclick="CAN.lan.splice(${i},1);veCan()">✕</button></div>`).join('');
    const phim = ds => `<div class="can-phim">${ds.map(k => `<button onclick="canPhim('${k}')" ${k === '⌫' ? 'aria-label="Xoá"' : ''}>${k}</button>`).join('')}</div>`;
    const h = canHienTai(), du = h ? !h.sai : CAN.lan.length > 0;

    if (CAN.tay) {                                   // đơn vị không cân được: gõ thẳng số còn lại
      const le = ['kg', 'l', 'lít'].includes(String(CAN.donVi).toLowerCase());
      $('can-than').innerHTML = che + nhac + `<div class="can-man"><small>Số còn lại (không trừ bì)</small><div><b class="${CAN.so ? '' : 'mo'}">${CAN.so ? esc(CAN.so.replace('.', ',')) : '0'}</b><span>${esc(CAN.donVi)}</span></div><p>Đong / đếm phần còn lại rồi gõ số</p></div>`;
      $('can-chan').innerHTML = phim(['1', '2', '3', '4', '5', '6', '7', '8', '9', le ? '.' : '00', '0', '⌫']) +
        `<div class="can-cuoi"><button class="nut" onclick="canXong()" ${du ? '' : 'disabled'}>Xong${du ? ' · ' + fmtG(canTong()) + ' ' + esc(CAN.donVi) : ''}</button></div>`;
      return;
    }

    const nhom = nhomVat();
    if (CAN.chon !== null) CAN.vat = nhom.findIndex(n => CAN.chon >= n.dau && CAN.chon < n.dau + n.so);
    const g = CAN.vat >= 0 ? nhom[CAN.vat] : null;
    if (!g) {
      $('can-than').innerHTML = che + nhac + `<div class="can-hoi">Đang đựng bằng gì? Nhìn hình, chọn đúng cái trước mặt.</div><div class="can-bi anh">${nhom.map((n, i) => `<button onclick="canVat(${i})"><span class="hinh">${hinhVat(n.v).html}</span><b>${esc(n.v.name)}</b><em>${biCua(n.v)}</em></button>`).join('')}</div>`;
      $('can-chan').innerHTML = nutTay();
      return;
    }
    const v = g.v, pl = CAN.chon === null ? null : v.variants[CAN.chon - g.dau], hi = hinhVat(v, pl), c = pl ? CAN.ds[CAN.chon] : null;
    $('can-than').innerHTML = che + nhac +
      `<div class="can-hero"><span class="hinh ${hi.so > 1 ? 'hai2' : ''}">${hi.html}</span><span><b>${esc(v.name)}${pl && tenPl(pl) ? ' · ' + esc(tenPl(pl)) : ''}</b><small>${pl ? `bì ${fmtG(pl.tareG)} g` : 'chọn đúng loại bên dưới'}</small></span>${nhom.length > 1 || g.so > 1 ? '<button class="chip-nut" onclick="canDoi()">Đổi</button>' : ''}</div>` +
      (g.so > 1 ? `<div class="can-nap">${v.variants.map((x, i) => `<button class="${CAN.chon === g.dau + i ? 'on' : ''}" onclick="CAN.chon=${g.dau + i};veCan()">${anh(x.imageUrl)}<span>${esc(tenPl(x) || 'Mặc định')}<br><small>bì ${fmtG(x.tareG)} g</small></span></button>`).join('')}</div>` : '') +
      lan() +
      (c ? `<div class="can-man ${h && h.sai ? 'sai' : ''}"><small>Số trên cân (cả ${esc(c.ten.toLowerCase())})</small><div><b class="${CAN.so ? '' : 'mo'}">${CAN.so ? fmtG(CAN.so) : '0'}</b><span>g</span></div>
        <p>${!h ? 'Đặt cả vật đựng lên cân rồi gõ số' : h.sai ? `Nhẹ hơn cả bì ${fmtG(c.bi)} g — đã đặt lên cân chưa?` : `${fmtG(h.g)} − ${fmtG(c.bi)} bì = <strong>${fmtG(h.net)} ${esc(CAN.donVi)}</strong>`}</p></div>` : '');
    $('can-chan').innerHTML = c ? phim(['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', '⌫']) +
      `<div class="can-cuoi"><button class="nut trang" onclick="canThem()" ${h && !h.sai ? '' : 'disabled'}>+ Cân thêm khay</button><button class="nut" onclick="canXong()" ${du ? '' : 'disabled'}>Xong${du ? ' · ' + fmtG(canTong()) + ' ' + esc(CAN.donVi) : ''}</button></div>` + nutTay() : nutTay();
  };
  window.canVat = i => { const n = nhomVat()[i]; CAN.vat = i; CAN.chon = n.so === 1 ? n.dau : null; CAN.so = ''; veCan(); };
  window.canDoi = () => { CAN.vat = -1; CAN.chon = null; CAN.so = ''; veCan(); };
  const phimGoc = window.canPhim;
  window.canPhim = k => {
    if (!CAN.tay) return phimGoc(k);
    if (k === '⌫') CAN.so = CAN.so.slice(0, -1);
    else if (k === '.') { if (!CAN.so.includes('.')) CAN.so = (CAN.so || '0') + '.'; }
    else CAN.so = (CAN.so + k).replace(/^0+(?=\d)/, '').slice(0, 7);
    veCan();
  };
  // Lần cân lưu kèm thành phần bì (vỏ gốc + dụng cụ) để về sau kiểm lại được.
  const gopGoc = window.canGop;
  window.canGop = function () {
    const i = CAN.chon, r = gopGoc.apply(this, arguments);
    if (!r) return r;
    const pl = CAN.dungCu.flatMap(v => (v.variants || []).map(x => ({ x, v })))[i], lanCuoi = CAN.lan[CAN.lan.length - 1];
    if (pl && pl.x.tareComponents) lanCuoi.tareComponents = pl.x.tareComponents;
    if (pl && pl.v.originalPackId) lanCuoi.originalPackId = pl.v.originalPackId;
    return r;
  };

  // ---------- Vật đựng của đúng món (luật như vesselsForItemPOS / vesselsForPrepPOS của POS đang chạy) ----------
  let kho = null, luc = 0;
  async function napVat() {
    if (kho && Date.now() - luc < 60000) return kho;
    const [a, b] = await Promise.all(['prep_vessels_gieogieo', 'ingredient_original_packs_gieogieo'].map(t => N.st.collection(t).get()));
    const doc = s => s.docs.map(d => ({ id: d.id, ...d.data() }));
    kho = { vessels: doc(a).filter(v => (v.variants || []).length), packs: doc(b) };
    luc = Date.now();
    return kho;
  }
  const heMon = it => {
    const u = String((it && it.unit) || '').trim().toLowerCase(), d = Number(it && it.densityGPerMl);
    return u === 'g' ? 1 : u === 'kg' ? 1000 : (u === 'ml' || u === 'l') && d > 0 ? d * (u === 'l' ? 1000 : 1) : 0;
  };
  const theoMa = (ids, ds) => (ids || []).map(id => ds.find(v => v.id === id)).filter(Boolean);
  function vatNguyenLieu(it, k) {
    const dc = theoMa(it.vesselIds, k.vessels), pack = k.packs.find(x => x.id === it.originalPackId && (x.variants || []).length);
    if (!pack) return dc;
    const goc = { ...pack, id: 'original:' + pack.id, originalPackId: pack.id };
    const ghep = dc.map(v => ({ id: 'original:' + pack.id + '+vessel:' + v.id, name: pack.name + ' + ' + v.name, imageUrl: pack.imageUrl || v.imageUrl || '', originalPackId: pack.id,
      phan: [pack.imageUrl || '', v.imageUrl || ''],
      variants: pack.variants.flatMap(pv => v.variants.map(vv => ({ id: pv.id + '+' + vv.id, label: [pv.label, vv.label].filter(x => x && x !== 'Mặc định').join(' + '),
        tareG: (Number(pv.tareG) || 0) + (Number(vv.tareG) || 0), imageUrl: pv.imageUrl || '',
        tareComponents: [{ kind: 'original', id: pack.id, variantId: pv.id, label: pv.label, tareG: Number(pv.tareG) || 0 }, { kind: 'vessel', id: v.id, variantId: vv.id, label: vv.label, tareG: Number(vv.tareG) || 0 }] }))) }));
    return [goc, ...dc, ...ghep];
  }

  let dangNap = false;
  N.can = async function ({ itemId, prepId, onXong, ...o }) {
    if (dangNap) return;
    dangNap = true;
    try {
      const k = await napVat();
      let mon, he, ds;
      if (itemId) { mon = N.du.items[itemId] || {}; he = heMon(mon); ds = vatNguyenLieu(mon, k); }
      else {
        const s = await N.st.collection('prep_items_gieogieo').doc(prepId).get();
        mon = s.exists ? s.data() : {}; he = { g: 1, kg: 1000 }[String(mon.unit || '').trim().toLowerCase()] || 0; ds = theoMa(mon.vesselIds, k.vessels);
      }
      let ghiChu = '';
      if (he && !ds.length) {
        ds = k.vessels.filter(v => v.active !== false);
        ghiChu = 'Món này chưa gắn dụng cụ đựng — chọn đúng cái đang đựng, rồi báo quản lý gắn vào món.';
      }
      if (!he || !ds.length) {
        return moCan({ ...o, tay: true, donVi: mon.unit || 'g', he: 1, dungCu: [{ id: 'tay', name: 'Gõ tay', variants: [{ id: 'tay', label: '', tareG: 0 }] }], onXong: g => onXong(g, []) });
      }
      moCan({ ...o, donVi: mon.unit || 'g', he, dungCu: ds, ghiChu, onXong });
    } catch (e) {
      console.warn('[cân] không nạp được dụng cụ', e);
      toast('Không đọc được danh sách dụng cụ — thử lại khi có mạng');
    } finally { dangNap = false; }
  };
})();
