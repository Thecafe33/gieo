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
.can-nap button{flex:1 1 45%;display:flex;align-items:center;gap:8px;min-height:52px;border:1.5px solid #e5e9f1;border-radius:999px;background:#fff;padding:5px 14px 5px 12px;font:inherit;font-size:14px;color:#111;text-align:left}
.can-nap button.on{border-color:var(--c);background:#e8f0fb}.can-nap img{width:42px;height:42px;object-fit:contain}
.can-nhac{margin:0 4px 8px;padding:10px 18px;border-radius:26px;background:#fff4e0;color:#8a5300;font-size:13.5px;line-height:1.4}
.can-tong{display:flex;justify-content:space-between;align-items:baseline;margin:8px 6px 0;padding-top:8px;border-top:1px solid #e5e9f1;font-size:14px;color:#667383}.can-tong b{font-weight:400;font-size:20px;color:#111}
.can-bi.anh{margin-top:8px}
/* Khung «Cân trừ bì» ở các màn đếm: món cân được thì chỉ có nút này, không có ô gõ */
.oc{margin-top:10px}
.oc-nut{display:flex;align-items:center;justify-content:center;gap:12px;width:100%;min-height:72px;padding:10px 24px;border:0;border-radius:999px;background:var(--c);color:#fff;font:inherit;font-size:20px;text-align:left;cursor:pointer}
.oc-nut svg{width:30px;height:30px;flex:none}.oc-nut small{display:block;font-size:13px;line-height:1.3;color:#fff;opacity:.85}
.oc-nut.tay{background:#fff;color:var(--c);border:1.5px solid #cfd6df}.oc-nut.tay small{color:#667383;opacity:1}
.oc-kq{display:flex;align-items:center;gap:12px;min-height:72px;box-sizing:border-box;padding:12px 12px 12px 24px;border-radius:36px;background:#e7f6ec;color:#14532d}
.oc-kq>span{flex:1;min-width:0}.dem-l .oc-kq b{display:inline;font-size:28px;line-height:1.1}.oc-kq em{font-style:normal;font-size:15px;margin-left:5px}.dem-l .oc-kq small,.oc-kq small{display:block;font-size:13px;line-height:1.35;color:#166534;overflow-wrap:anywhere}
.oc-kq button{flex:none;height:48px;padding:0 18px;border-radius:999px;border:1.5px solid #15803d;background:#fff;color:#14532d;font:inherit;font-size:15px}
.oc-phu{display:block;width:100%;height:48px;margin-top:8px;border:1.5px solid #d5dbe4;border-radius:999px;background:#fff;color:var(--c);font:inherit;font-size:15px}
.oc-phu.chon{background:#c8232c;border-color:#c8232c;color:#fff}
.oc-goi{display:flex;align-items:center;gap:10px;margin-top:8px;padding:6px 6px 6px 24px;border:1.5px solid #dfe5ec;border-radius:999px;font-size:15px}.oc-goi span{flex:1}
.oc-goi input{width:92px;height:48px;border:0;border-radius:999px;background:#f2f3f5;text-align:center;font:inherit;font-size:20px}
#o-canlai .oc{text-align:left}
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

  window.veCan = function () {
    const che = CAN.modeAsk ? `<div class="can-che">${CAN.modeAsk.options.map(([v, n]) => `<button class="${CAN.modeAsk.current === v ? 'on' : ''}" onclick="canChe('${esc(v)}')">${esc(n)}</button>`).join('')}</div>` : '';
    const nhac = CAN.ghiChu ? `<div class="can-nhac">${esc(CAN.ghiChu)}</div>` : '';
    const lan = () => CAN.lan.map((l, i) => `<div class="can-lan"><span>${esc(l.vesselName)} ${esc(l.variantLabel)}<small>${fmtG(l.grossG)} − ${fmtG(l.tareG)} g bì</small></span><b>${fmtG(l.net)} ${esc(CAN.donVi)}</b><button aria-label="Bỏ lần cân này" onclick="CAN.lan.splice(${i},1);veCan()">✕</button></div>`).join('');
    const tongLan = () => CAN.lan.length ? `<div class="can-tong"><span>Tổng ${CAN.lan.length} phần đã cân</span><b>${fmtG(CAN.lan.reduce((a, l) => a + l.net, 0))} ${esc(CAN.donVi)}</b></div>` : '';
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
      $('can-than').innerHTML = che + nhac + lan() + tongLan() + `<div class="can-hoi">${CAN.lan.length ? 'Còn phần nào nữa? Chọn vật đang đựng phần đó.' : 'Đang đựng bằng gì? Đựng nhiều khay, hũ thì cân từng cái, máy tự cộng.'}</div><div class="can-bi anh">${nhom.map((n, i) => `<button onclick="canVat(${i})"><span class="hinh">${hinhVat(n.v).html}</span><b>${esc(n.v.name)}</b><em>${biCua(n.v)}</em></button>`).join('')}</div>`;
      $('can-chan').innerHTML = CAN.lan.length ? `<div class="can-cuoi" style="grid-template-columns:1fr"><button class="nut" onclick="canXong()">Xong · ${fmtG(canTong())} ${esc(CAN.donVi)}</button></div>` : '';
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
      `<div class="can-cuoi"><button class="nut trang" onclick="canThem()" ${h && !h.sai ? '' : 'disabled'}>+ Cân phần khác</button><button class="nut" onclick="canXong()" ${du ? '' : 'disabled'}>Xong${du ? ' · ' + fmtG(canTong()) + ' ' + esc(CAN.donVi) : ''}</button></div>` : '';
  };
  window.canVat = i => { const n = nhomVat()[i]; CAN.vat = i; CAN.chon = n.so === 1 ? n.dau : null; CAN.so = ''; veCan(); };
  // Thêm phần khác: bỏ chọn khay cũ, bắt chọn lại (POS đang chạy: wpAddLine) — giữ nguyên thì dễ cân khay B mà trừ bì khay A.
  window.canThem = () => { if (!canGop()) return; CAN.vat = -1; CAN.chon = CAN.ds.length === 1 ? 0 : null; veCan(); };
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
    const [a, b, c] = await Promise.all(['prep_vessels_gieogieo', 'ingredient_original_packs_gieogieo', 'prep_items_gieogieo'].map(t => N.st.collection(t).get()));
    const doc = s => s.docs.map(d => ({ id: d.id, ...d.data() }));
    kho = { vessels: doc(a).filter(v => (v.variants || []).length), packs: doc(b), preps: Object.fromEntries(doc(c).map(x => [x.id, x])) };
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

  const hePrep = p => ({ g: 1, kg: 1000 }[String((p && p.unit) || '').trim().toLowerCase()] || 0);

  // ---------- Món cân được thì BẮT BUỘC cân (chủ dự án 24/12) ----------
  // Cân được = đã gắn dụng cụ / bì gốc và đơn vị quy được ra gam. Chưa gắn mới có ô gõ tay. Gọi N.napCan() trước khi vẽ màn.
  N.napCan = napVat;
  N.canDuoc = ({ itemId, prepId }) => {
    if (!kho) return false;
    if (prepId) { const p = kho.preps[prepId]; return !!(p && hePrep(p) && theoMa(p.vesselIds, kho.vessels).length); }
    const it = N.du.items[itemId];
    return !!(it && heMon(it) && vatNguyenLieu(it, kho).length);
  };
  const CAN_ICO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="8" width="19" height="11.5" rx="3"/><path d="M6.6 8V6.7c0-.7.5-1.2 1.2-1.2h8.4c.7 0 1.2.5 1.2 1.2V8"/><rect x="8.4" y="11.3" width="7.2" height="4.5" rx="1.3"/><path d="M10.3 13.5h3.4"/></svg>';
  // Nút to «Cân trừ bì», cân xong thì đổi thành số vừa cân + «Cân lại». `nut` = thuộc tính để màn gắn việc bấm; `duoc` = false: món phải gõ tay.
  N.khungCan = ({ nut, v = null, dv = '', lan = [], duoc = true }) => {
    if (v === null) return duoc ? `<button class="oc-nut" ${nut}>${CAN_ICO}<span>Cân trừ bì<small>Đựng nhiều khay, hũ thì cân từng cái</small></span></button>`
      : `<button class="oc-nut tay" ${nut}><span>Nhập số còn lại<small>Món này chưa gắn dụng cụ cân</small></span></button>`;
    const chi = (lan || []).map(l => esc(l.vesselName + (l.variantLabel ? ' ' + l.variantLabel : '')) + ' ' + fmtG(l.net)).join(' + ');
    return `<div class="oc-kq"><span><b>${fmtG(v)}</b><em>${esc(dv)}</em>${chi ? `<small>${lan.length > 1 ? lan.length + ' phần: ' : ''}${chi}</small>` : ''}</span><button ${nut}>${duoc ? 'Cân lại' : 'Sửa số'}</button></div>`;
  };
  // Một dòng «tổng đang có»: cân phần đang mở + đếm gói chưa mở (nếu món có quy cách gói). Số ghép nằm trong ô ẩn mang `thuoc`.
  const O = new Map();
  const goiCua = it => {
    const ds = (it.packagingUnits || []).filter(p => p && p.name && Number(p.baseQty) > 1).sort((a, b) => a.baseQty - b.baseQty);
    return ds.find(p => p.name === it.countUnitName) || ds[0] || null;
  };
  N.dongSo = ({ ma, itemId, prepId, ten, phu = '', dv = '', cho = 'Đếm được...', thuoc = '' }) => {
    const dau = `<div class="ca-row"><span><b>${esc(ten)}</b>${phu ? `<small>${esc(phu)}</small>` : ''}</span></div>`;
    if (!N.canDuoc({ itemId, prepId })) { O.delete(ma); return `<div class="dem-l">${dau}<div class="o-nhap o-dv"><input ${thuoc} inputmode="decimal" autocomplete="off" placeholder="${cho}" aria-label="Số đếm ${esc(ten)}"><em>${esc(dv)}</em></div></div>`; }
    O.set(ma, { itemId, prepId, ten, dv, g: null, lan: [], het: false, goi: itemId ? goiCua(N.du.items[itemId]) : null, so: '' });
    return `<div class="dem-l">${dau}<input type="hidden" ${thuoc}><div class="oc" data-oc="${esc(ma)}"></div></div>`;
  };
  N.lanCan = ma => (O.get(ma) ? O.get(ma).lan.map(x => ({ ...x })) : []);
  N.noiSo = () => $('ca-cuon').querySelectorAll('[data-oc]').forEach(khung => {
    const ma = khung.dataset.oc, d = O.get(ma), an = khung.previousElementSibling;
    const tinh = () => {
      const goi = !d.goi ? 0 : /^\d+$/.test(d.so.trim()) ? Number(d.so) * Number(d.goi.baseQty) : null;
      an.value = d.g === null || goi === null ? '' : String(Math.round((d.g + goi) * 100) / 100);
      an.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const ve = () => {
      khung.innerHTML = (d.het ? '' : N.khungCan({ nut: 'data-lam="can"', v: d.g, dv: d.dv, lan: d.lan }))
        + (d.g === null || d.het ? `<button class="oc-phu ${d.het ? 'chon' : ''}" data-lam="het">${d.het ? '✓ ' : ''}${d.goi ? 'Không có phần đang mở' : 'Đã hết'}</button>` : '')
        + (d.goi ? `<label class="oc-goi"><span>Số ${esc(d.goi.name)} chưa mở</span><input inputmode="numeric" maxlength="4" placeholder="0" value="${esc(d.so)}"></label>` : '');
      khung.querySelectorAll('[data-lam]').forEach(n => { n.onclick = () => {
        if (n.dataset.lam === 'het') { d.het = !d.het; d.g = d.het ? 0 : null; d.lan = []; ve(); return tinh(); }
        N.can({ itemId: d.itemId, prepId: d.prepId, ten: d.ten, allowZero: true, onXong: (g, lan) => { d.g = Math.round(g * 100) / 100; d.lan = lan; ve(); tinh(); } });
      }; });
      const o = khung.querySelector('.oc-goi input');
      if (o) o.oninput = e => { e.stopPropagation(); d.so = o.value; tinh(); };
    };
    ve();
  });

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
        mon = s.exists ? s.data() : {}; he = hePrep(mon); ds = theoMa(mon.vesselIds, k.vessels);
      }
      if (!he || !ds.length) {
        return moCan({ ...o, tay: true, donVi: mon.unit || 'g', he: 1, dungCu: [{ id: 'tay', name: 'Gõ tay', variants: [{ id: 'tay', label: '', tareG: 0 }] }], onXong: g => onXong(g, []) });
      }
      moCan({ ...o, donVi: mon.unit || 'g', he, dungCu: ds, onXong });
    } catch (e) {
      console.warn('[cân] không nạp được dụng cụ', e);
      toast('Không đọc được danh sách dụng cụ — thử lại khi có mạng');
    } finally { dangNap = false; }
  };
})();
