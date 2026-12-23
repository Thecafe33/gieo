// Quản lý Gieo mới ▸ Kho ▸ Danh mục: Bì cân, Đếm. Cả quán là một kho (23/12): không có vị trí / quầy / quy tắc refill.
// POS mới đọc đúng các trường này (shiftCountTiming, prep_vessels) qua hàm chép từ posgieo.
// Ảnh dụng cụ / bì: cùng trường imageUrl / imagePath và đường Storage của app cũ; thay hay xoá ảnh KHÔNG xoá file cũ trên Storage.
(function (root) {
  'use strict';
  const N = root.NoiQL;
  if (!N) return;
  Object.assign(N.du, { packs: [] });
  const so = n => Number(n || 0).toLocaleString('vi-VN', { maximumFractionDigits: 2 });
  const item = id => root.INVENTORY_ITEMS.find(x => x.id === id);
  const q = s => esc(JSON.stringify(String(s)));
  const loi = e => root.showError((e && (e.message || e.code)) || String(e));
  const theoTen = (a, b) => String(a.name || a.itemName || '').localeCompare(String(b.name || b.itemName || ''), 'vi');

  N.batPhan.push(async () => {
    const view = root.QL_ALL ? N.quanDs[0].id : N.view;
    const nghe = (ten, nhan) => new Promise((ok, hong) => root.GieoData.collFor(ten, view).onSnapshot(s => { nhan(s.docs.map(d => ({ id: d.id, ...d.data() }))); ok(); N.veLai(); }, hong));
    await nghe('ingredient_original_packs_gieogieo', ds => { N.du.packs = ds.sort(theoTen); });
  });

  const css = document.createElement('style');
  css.textContent = `.oc.bi .oc-anh{width:76px;height:76px;border-radius:18px;background:#fff!important;border:1px solid var(--line);overflow:hidden;color:var(--mo)}
.oc-anh img{width:100%;height:100%;object-fit:contain}.anh-nho{width:28px;height:28px;border-radius:8px;object-fit:contain;background:#fff;vertical-align:middle;margin-right:6px}
.anh-o{width:56px;height:56px;border-radius:14px;border:1.5px dashed #9aabc9;background:#fff;display:grid;place-items:center;overflow:hidden;cursor:pointer;font-size:12px;color:var(--mo);text-align:center;line-height:1.2}
.anh-o img{width:100%;height:100%;object-fit:contain}.anh-o input{display:none}.anh-o.to{width:104px;height:104px;font-size:13px}
.bi-dong.co-anh{grid-template-columns:56px minmax(0,1fr) 84px 30px}`;
  document.head.appendChild(css);
  // Thu nhỏ rồi tải lên Storage như app cũ; không có Storage thì nhúng thẳng vào dữ liệu (đường lui của app cũ, ≤ 140 KB).
  const TRAN_NHUNG = 140 * 1024;
  async function thuNho(file, max, chatLuong) {
    const bmp = await createImageBitmap(file), k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height); if (bmp.close) bmp.close();
    return new Promise((ok, hong) => c.toBlob(b => (b ? ok(b) : hong(new Error('Không nén được ảnh'))), 'image/jpeg', chatLuong));
  }
  N.taiAnh = async function (file, duong) {
    if (root.firebase && typeof root.firebase.storage === 'function') {
      try {
        const st = root.firebase.storage(); st.setMaxUploadRetryTime(12000);
        const ref = st.ref(duong); await ref.put(await thuNho(file, 720, 0.82), { contentType: 'image/jpeg' });
        return { imageUrl: await ref.getDownloadURL(), imagePath: duong };
      } catch (e) { N.nhatKy.push('Storage: ' + e.message); }
    }
    const blob = await thuNho(file, 480, 0.78);
    const url = await new Promise((ok, hong) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => hong(new Error('Không đọc được ảnh')); r.readAsDataURL(blob); });
    if (url.length > TRAN_NHUNG) throw new Error('Ảnh còn quá nặng sau khi nén — chụp lại trên nền trơn');
    return { imageUrl: url, imagePath: '' };
  };
  const luoi = ds => ds.length ? `<div class="ds">${ds.join('')}</div>` : '<div class="the"><div class="trong">Không có mục nào.</div></div>';
  const dau = () => `<div class="seg" style="margin-bottom:12px">${[['nl', 'Nguyên liệu'], ['btp', 'BTP'], ['bi', 'Bì cân'], ['kk', 'Đếm']].map(([k, t]) => `<button class="${dmTab === k ? 'on' : ''}" onclick="dmTab='${k}';ve(true)">${t}</button>`).join('')}</div>`;
  const nutThemMoi = (t, n, nhan, viec) => `<div class="ds-dau"><h2>${t}<em>${n}</em></h2>${nhan ? `<button class="nut" onclick="ghi(()=>${viec})">+ ${nhan}</button>` : ''}</div>`;
  const cu = root.danhMuc;
  root.danhMuc = () => (dmTab === 'bi' ? manBi() : dmTab === 'kk' ? manDem() : cu());

  // ── Bì cân ──────────────────────────────────────────────────────────────
  const khoang = l => { const a = (l || []).map(x => Number(x.tareG) || 0); if (!a.length) return '—'; const lo = Math.min(...a), hi = Math.max(...a); return lo === hi ? `${so(lo)} g` : `${so(lo)}–${so(hi)} g`; };
  const dungCho = id => [...root.PREP_ITEMS, ...root.INVENTORY_ITEMS].filter(x => (x.vesselIds || []).includes(id));
  function manBi() {
    const dc = biTab === 'dc', ds = dc ? N.du.vessels : N.du.packs;
    const the = v => oc({ lop: 'bi', ten: esc(v.name), ma: esc(v.code || ''), anh: anhThe(v.imageUrl || ((v.variants || []).find(x => x.imageUrl) || {}).imageUrl, v.name), ...(dc ? { so: khoang(v.variants), soPhu: `bì · ${(v.variants || []).length} phân loại`,
        nhan: [dungCho(v.id).length ? [`Dùng cho ${dungCho(v.id).length} mục`, 'xanh'] : ['Chưa gắn mục nào', 'vang']] } : {}),
      kv: (v.variants || []).map(x => [(x.imageUrl ? `<img class="anh-nho" src="${esc(x.imageUrl)}" alt="">` : '') + esc(x.label), so(x.tareG) + ' g']), meta: [dc ? dungCho(v.id).map(x => x.name).join(', ') : '', v.note].filter(Boolean).map(esc).join(' · '),
      nut: nutSua(`ghi(()=>moBi('${dc ? 'DC' : 'BAO'}',${q(v.id)}))`) + nutXoa(`ghi(()=>xoaBi('${dc ? 'DC' : 'BAO'}',${q(v.id)}))`, dc ? 'Xoá dụng cụ' : 'Xoá bì') });
    return dau() + chips([['dc', 'Dụng cụ đựng'], ['bao', 'Bì bao gói gốc']], biTab, 'biTab')
      + (dc ? nutThemMoi('Dụng cụ đựng', ds.length, 'Dụng cụ mới', "moBi('DC')") : nutThemMoi('Bì bao gói gốc', ds.length, 'Mẫu bì mới', "moBi('BAO')") + '<div class="ds-ghi">Bì của chai, gói còn nguyên — để cân phần còn lại.</div>')
      + luoi(ds.map(the));
  }
  const anhThe = (url, ten) => (url ? `<img src="${esc(url)}" alt="">` : esc(chuDau(ten || '?')));
  let bi = null, dangLuu = false, dangTai = 0;
  const idMoi = () => 'v' + Date.now() + Math.floor(Math.random() * 1000);
  root.moBi = function (loai, id) {
    const o = id ? (loai === 'DC' ? N.du.vessels : N.du.packs).find(x => x.id === id) : null;
    bi = { loai, id: id || null, moi: id || root.fstore.collection(loai === 'DC' ? VESSEL_COLL : ORIGINAL_PACK_COLL).doc().id, name: o?.name || '', note: o?.note || '', imageUrl: o?.imageUrl || '', imagePath: o?.imagePath || '', ct: o ? (o.variants || []).map(x => ({ ...x })) : [{ id: idMoi(), label: 'Có nắp', tareG: '' }] };
    root.veBi();
  };
  root.datBi = (i, k, v) => { if (i < 0) bi[k] = v; else bi.ct[i][k] = v; };
  root.themBi = () => { bi.ct.push({ id: idMoi(), label: '', tareG: '' }); root.veBi(); };
  root.boBi = i => { bi.ct.splice(i, 1); root.veBi(); };
  // i = -1: ảnh chung của mẫu; i >= 0: ảnh riêng của phân loại.
  root.anhBi = async function (i, o) {
    const file = o.files && o.files[0]; o.value = '';
    if (!file) return;
    const dang = bi, dich = i < 0 ? bi : bi.ct[i];
    dangTai++; toast('Đang xử lý ảnh…');
    try {
      const r = await N.taiAnh(file, `${bi.loai === 'DC' ? 'prep_vessels' : 'ingredient_original_packs'}/${bi.moi}/${Date.now()}_${Math.random().toString(36).slice(2)}.jpg`);
      Object.assign(dich, r);
      if (bi === dang && !$('o-pp').classList.contains('an')) { const h = $('o-pp').firstElementChild, c = h.scrollTop; root.veBi(); h.scrollTop = c; }
    } catch (e) { loi(e); }
    finally { dangTai--; }
  };
  root.boAnh = i => { Object.assign(i < 0 ? bi : bi.ct[i], { imageUrl: '', imagePath: '' }); root.veBi(); };
  const oAnh = (i, url, lop, nhan) => `<label class="anh-o ${lop}" aria-label="${nhan}">${url ? `<img src="${esc(url)}" alt="">` : 'Chọn<br>ảnh'}<input type="file" accept="image/*" onchange="anhBi(${i},this)"></label>`;
  root.veBi = function () {
    const dc = bi.loai === 'DC';
    mo(dc ? (bi.id ? 'Sửa dụng cụ' : 'Dụng cụ đựng mới') : (bi.id ? 'Sửa mẫu bì' : 'Mẫu bì mới'),
      `${truong(dc ? 'Tên dụng cụ' : 'Tên mẫu bì', `<input id="bi-ten" value="${esc(bi.name)}" placeholder="${dc ? 'VD: Hộp nhựa 2 lít' : 'VD: Chai sữa tươi 1 kg'}" oninput="datBi(-1,'name',this.value)">`)}<div class="anh-chon" style="margin-top:10px">${oAnh(-1, bi.imageUrl, 'to', 'Ảnh minh hoạ')}<div><div class="goi" style="padding:0 0 8px">Ảnh minh hoạ — quầy hiện ảnh này để nhân viên chọn đúng.</div>${bi.imageUrl ? '<button type="button" class="nut trang" onclick="boAnh(-1)">Bỏ ảnh</button>' : ''}</div></div>${truong('Ghi chú', `<input id="bi-ghi" value="${esc(bi.note)}" oninput="datBi(-1,'note',this.value)">`)}
      <div class="khoi"><div class="khoi-dau"><b>Phân loại cân</b><small>ảnh riêng (nếu khác) · tên · bì (g)</small></div>${bi.ct.map((v, k) => `<div class="tp-dong bi-dong co-anh">${oAnh(k, v.imageUrl, '', 'Ảnh phân loại ' + (k + 1))}<input id="bi-t${k}" style="text-align:left" aria-label="Phân loại ${k + 1}" value="${esc(v.label)}" placeholder="Có nắp / Không nắp" oninput="datBi(${k},'label',this.value)"><input id="bi-g${k}" type="number" inputmode="decimal" aria-label="Bì phân loại ${k + 1} (g)" value="${esc(v.tareG)}" oninput="datBi(${k},'tareG',this.value)"><button class="tp-x" aria-label="Xoá phân loại ${k + 1}" ${bi.ct.length > 1 ? '' : 'disabled'} onclick="boBi(${k})">✕</button></div>`).join('')}
      <button class="tp-them" onclick="themBi()">+ Thêm phân loại</button></div><button class="nut rong" id="bi-luu" style="margin-top:14px" onclick="luuBi()">Lưu</button>`);
  };
  root.luuBi = async function (daHoi) {
    if (dangLuu) return;
    if (dangTai) return toast('Ảnh đang tải, chờ một chút');
    const name = bi.name.trim(), dc = bi.loai === 'DC';
    if (!name) return toast('Nhập tên');
    const variants = bi.ct.map(v => ({ id: v.id, label: String(v.label || '').trim() || (dc ? 'Mặc định' : ''), tareG: Number(v.tareG) || 0, imageUrl: v.imageUrl || '', imagePath: v.imagePath || '' }));
    if (variants.some(v => !v.label || v.tareG < 0)) return toast('Mỗi phân loại cần tên và bì hợp lệ');
    if (variants.some(v => !(v.tareG > 0)) && !daHoi)
      return hoi('Lưu bì 0 g?', 'Có phân loại để bì = 0 g: cân xong sẽ không trừ gì, số tính cả trọng lượng vật đựng.', 'Vẫn lưu', () => { root.veBi(); root.luuBi(true); });
    const coll = dc ? VESSEL_COLL : ORIGINAL_PACK_COLL, ds = dc ? N.du.vessels : N.du.packs, o = bi.id ? ds.find(x => x.id === bi.id) : null;
    const max = Math.max(0, ...ds.map(v => parseInt(String(v.code || '').replace(/\D/g, ''), 10) || 0));
    const data = { name, note: bi.note.trim(), imageUrl: bi.imageUrl, imagePath: bi.imagePath, variants, updatedAt: vnDate().toISOString(), ...(dc ? { code: o ? o.code || '' : 'DC' + pad(max + 1), active: true } : {}) };
    dangLuu = true; if ($('bi-luu')) $('bi-luu').disabled = true;
    try {
      if (o) await root.fstore.collection(coll).doc(bi.id).update(data);
      else { const ref = root.fstore.collection(coll).doc(bi.moi); await ref.set({ ...data, createdAt: vnDate().toISOString() }); }
      logAudit(o ? 'update' : 'create', dc ? 'prep_vessel' : 'original_pack', o ? bi.id : name, data);
      dong(); toast('Đã lưu');
    } catch (e) { loi(e); }
    finally { dangLuu = false; }
  };
  root.xoaBi = function (loai, id) {
    const dc = loai === 'DC', v = (dc ? N.du.vessels : N.du.packs).find(x => x.id === id);
    const dung = dc ? dungCho(id) : root.INVENTORY_ITEMS.filter(x => x.originalPackId === id);
    if (!dc && dung.length) return root.showError('Bì đang được gắn cho: ' + dung.map(x => x.name).join(', ') + ' — gỡ liên kết trước.');
    hoi(dc ? 'Xoá dụng cụ?' : 'Xoá mẫu bì?', `${esc(v.name)}${dung.length ? ` đang được dùng bởi ${esc(dung.map(x => x.name).join(', '))} — các mục đó sẽ mất lựa chọn cân này.` : ' sẽ không còn chọn được.'}`, 'Xoá', async () => {
      try {
        if (dc) {
          // Gỡ khỏi BTP / NL đang trỏ tới TRƯỚC khi xoá dụng cụ (như app cũ); gỡ lỗi thì không xoá.
          const go = await Promise.allSettled(dung.map(x => root.fstore.collection(root.PREP_ITEMS.includes(x) ? 'prep_items_gieogieo' : 'inventory_items_gieogieo').doc(x.id)
            .update({ vesselIds: (x.vesselIds || []).filter(i => i !== id), updatedAt: vnDate().toISOString() })));
          memoDropPreps(); memoDropItems();
          if (go.some(r => r.status === 'rejected')) throw new Error('Chưa gỡ được dụng cụ khỏi mọi món — CHƯA xoá, bấm xoá lại');
        }
        await root.fstore.collection(dc ? VESSEL_COLL : ORIGINAL_PACK_COLL).doc(id).delete();
        logAudit('delete', dc ? 'prep_vessel' : 'original_pack', id, { name: v.name });
        toast('Đã xoá');
      } catch (e) { loi(e); }
    }, true);
  };

  const quyCach = m => { const p = m && (m.packagingUnits || []).find(x => x.name === m.countUnitName && Number(x.baseQty) > 1); return p ? { name: p.name, f: Number(p.baseQty) } : { name: m?.unit || '', f: 1 }; };

  // ── Đếm: nguyên liệu nào đếm đầu ca / cuối ca ──────────────────────────
  function manDem() {
    const ds = root.INVENTORY_ITEMS.filter(m => m.active !== false && m.stockManaged !== false);
    const co = (m, k) => m.shiftCountTiming === k || m.shiftCountTiming === 'both';
    return dau() + nutThemMoi('Thứ cần đếm', ds.length) + '<div class="ds-ghi">POS bắt đếm lúc mở ca / kết ca theo công tắc ở đây.</div>'
      + luoi(ds.map(m => { const k = quyCach(m); return oc({ ten: esc(m.name), so: `${so(Number(m.currentStock || 0) / k.f)} ${esc(k.name)}`, soPhu: 'đang ghi',
        kv: [['Đếm đầu ca', gat(co(m, 'open'), `ghi(()=>datDem(${q(m.id)},'open'))`, 'Đếm đầu ca ' + esc(m.name))], ['Đếm cuối ca', gat(co(m, 'close'), `ghi(()=>datDem(${q(m.id)},'close'))`, 'Đếm cuối ca ' + esc(m.name))]] }); }));
  }
  root.datDem = async function (id, k) {
    const m = item(id), co = x => m.shiftCountTiming === x || m.shiftCountTiming === 'both';
    const open = k === 'open' ? !co('open') : co('open'), close = k === 'close' ? !co('close') : co('close');
    try { await setItemShiftCountTiming(id, open && close ? 'both' : open ? 'open' : close ? 'close' : 'none'); }
    catch (e) { loi(e); }
  };
})(window);
