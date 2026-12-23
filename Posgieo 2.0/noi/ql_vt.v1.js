// Quản lý Gieo mới ▸ Kho ▸ Danh mục: Bì cân, Vị trí (quy tắc refill, tồn theo vị trí, vị trí kho), Đếm.
// POS mới đọc đúng các trường này (refill_rules, shiftCountTiming, prep_vessels) qua hàm chép từ posgieo.
// Chưa nối: ảnh dụng cụ (giữ ảnh cũ khi sửa; xoá mẫu không xoá file ảnh).
(function (root) {
  'use strict';
  const N = root.NoiQL;
  if (!N) return;
  Object.assign(N.du, { packs: [], rules: [], viTri: [] });
  const so = n => Number(n || 0).toLocaleString('vi-VN', { maximumFractionDigits: 2 });
  const item = id => root.INVENTORY_ITEMS.find(x => x.id === id);
  const q = s => esc(JSON.stringify(String(s)));
  const loi = e => root.showError((e && (e.message || e.code)) || String(e));
  const theoTen = (a, b) => String(a.name || a.itemName || '').localeCompare(String(b.name || b.itemName || ''), 'vi');

  N.batPhan.push(async () => {
    const view = root.QL_ALL ? N.quanDs[0].id : N.view;
    const nghe = (ten, nhan) => new Promise((ok, hong) => root.GieoData.collFor(ten, view).onSnapshot(s => { nhan(s.docs.map(d => ({ id: d.id, ...d.data() }))); ok(); N.veLai(); }, hong));
    await nghe('ingredient_original_packs_gieogieo', ds => { N.du.packs = ds.sort(theoTen); });
    await nghe('refill_rules_gieogieo', ds => { N.du.rules = ds.sort(theoTen); });
    await nghe('storage_locations_gieogieo', ds => { N.du.viTri = ds.sort(theoTen); });
  });

  const luoi = ds => ds.length ? `<div class="ds">${ds.join('')}</div>` : '<div class="the"><div class="trong">Không có mục nào.</div></div>';
  const dau = () => `<div class="seg" style="margin-bottom:12px">${[['nl', 'Nguyên liệu'], ['btp', 'BTP'], ['bi', 'Bì cân'], ['vt', 'Vị trí'], ['kk', 'Đếm']].map(([k, t]) => `<button class="${dmTab === k ? 'on' : ''}" onclick="dmTab='${k}';ve(true)">${t}</button>`).join('')}</div>`;
  const nutThemMoi = (t, n, nhan, viec) => `<div class="ds-dau"><h2>${t}<em>${n}</em></h2>${nhan ? `<button class="nut" onclick="ghi(()=>${viec})">+ ${nhan}</button>` : ''}</div>`;
  const cu = root.danhMuc;
  root.danhMuc = () => (dmTab === 'bi' ? manBi() : dmTab === 'vt' ? manVt() : dmTab === 'kk' ? manDem() : cu());

  // ── Bì cân ──────────────────────────────────────────────────────────────
  const khoang = l => { const a = (l || []).map(x => Number(x.tareG) || 0); if (!a.length) return '—'; const lo = Math.min(...a), hi = Math.max(...a); return lo === hi ? `${so(lo)} g` : `${so(lo)}–${so(hi)} g`; };
  const dungCho = id => [...root.PREP_ITEMS, ...root.INVENTORY_ITEMS].filter(x => (x.vesselIds || []).includes(id));
  function manBi() {
    const dc = biTab === 'dc', ds = dc ? N.du.vessels : N.du.packs;
    const the = v => oc({ ten: esc(v.name), ma: esc(v.code || ''), anh: esc(chuDau(v.name || '?')), ...(dc ? { so: khoang(v.variants), soPhu: `bì · ${(v.variants || []).length} phân loại`,
        nhan: [dungCho(v.id).length ? [`Dùng cho ${dungCho(v.id).length} mục`, 'xanh'] : ['Chưa gắn mục nào', 'vang']] } : {}),
      kv: (v.variants || []).map(x => [esc(x.label), so(x.tareG) + ' g']), meta: [dc ? dungCho(v.id).map(x => x.name).join(', ') : '', v.note].filter(Boolean).map(esc).join(' · '),
      nut: nutSua(`ghi(()=>moBi('${dc ? 'DC' : 'BAO'}',${q(v.id)}))`) + nutXoa(`ghi(()=>xoaBi('${dc ? 'DC' : 'BAO'}',${q(v.id)}))`, dc ? 'Xoá dụng cụ' : 'Xoá bì') });
    return dau() + chips([['dc', 'Dụng cụ đựng'], ['bao', 'Bì bao gói gốc']], biTab, 'biTab')
      + (dc ? nutThemMoi('Dụng cụ đựng', ds.length, 'Dụng cụ mới', "moBi('DC')") : nutThemMoi('Bì bao gói gốc', ds.length, 'Mẫu bì mới', "moBi('BAO')") + '<div class="ds-ghi">Bì của chai, gói còn nguyên — để cân phần còn lại.</div>')
      + luoi(ds.map(the));
  }
  let bi = null, dangLuu = false;
  const idMoi = () => 'v' + Date.now() + Math.floor(Math.random() * 1000);
  root.moBi = function (loai, id) {
    const o = id ? (loai === 'DC' ? N.du.vessels : N.du.packs).find(x => x.id === id) : null;
    bi = { loai, id: id || null, name: o?.name || '', note: o?.note || '', ct: o ? (o.variants || []).map(x => ({ ...x })) : [{ id: idMoi(), label: 'Có nắp', tareG: '' }] };
    root.veBi();
  };
  root.datBi = (i, k, v) => { if (i < 0) bi[k] = v; else bi.ct[i][k] = v; };
  root.themBi = () => { bi.ct.push({ id: idMoi(), label: '', tareG: '' }); root.veBi(); };
  root.boBi = i => { bi.ct.splice(i, 1); root.veBi(); };
  root.veBi = function () {
    const dc = bi.loai === 'DC';
    mo(dc ? (bi.id ? 'Sửa dụng cụ' : 'Dụng cụ đựng mới') : (bi.id ? 'Sửa mẫu bì' : 'Mẫu bì mới'),
      `${truong(dc ? 'Tên dụng cụ' : 'Tên mẫu bì', `<input id="bi-ten" value="${esc(bi.name)}" placeholder="${dc ? 'VD: Hộp nhựa 2 lít' : 'VD: Chai sữa tươi 1 kg'}" oninput="datBi(-1,'name',this.value)">`)}${truong('Ghi chú', `<input id="bi-ghi" value="${esc(bi.note)}" oninput="datBi(-1,'note',this.value)">`)}
      <div class="khoi"><div class="khoi-dau"><b>Phân loại cân</b><small>tên · bì (g)</small></div>${bi.ct.map((v, k) => `<div class="tp-dong bi-dong"><input id="bi-t${k}" style="text-align:left" aria-label="Phân loại ${k + 1}" value="${esc(v.label)}" placeholder="Có nắp / Không nắp" oninput="datBi(${k},'label',this.value)"><input id="bi-g${k}" type="number" inputmode="decimal" aria-label="Bì phân loại ${k + 1} (g)" value="${esc(v.tareG)}" oninput="datBi(${k},'tareG',this.value)"><button class="tp-x" aria-label="Xoá phân loại ${k + 1}" ${bi.ct.length > 1 ? '' : 'disabled'} onclick="boBi(${k})">✕</button></div>`).join('')}
      <button class="tp-them" onclick="themBi()">+ Thêm phân loại</button></div><button class="nut rong" id="bi-luu" style="margin-top:14px" onclick="luuBi()">Lưu</button>`);
  };
  root.luuBi = async function (daHoi) {
    if (dangLuu) return;
    const name = bi.name.trim(), dc = bi.loai === 'DC';
    if (!name) return toast('Nhập tên');
    const variants = bi.ct.map(v => ({ id: v.id, label: String(v.label || '').trim() || (dc ? 'Mặc định' : ''), tareG: Number(v.tareG) || 0, imageUrl: v.imageUrl || '', imagePath: v.imagePath || '' }));
    if (variants.some(v => !v.label || v.tareG < 0)) return toast('Mỗi phân loại cần tên và bì hợp lệ');
    if (variants.some(v => !(v.tareG > 0)) && !daHoi)
      return hoi('Lưu bì 0 g?', 'Có phân loại để bì = 0 g: cân xong sẽ không trừ gì, số tính cả trọng lượng vật đựng.', 'Vẫn lưu', () => { root.veBi(); root.luuBi(true); });
    const coll = dc ? VESSEL_COLL : ORIGINAL_PACK_COLL, ds = dc ? N.du.vessels : N.du.packs, o = bi.id ? ds.find(x => x.id === bi.id) : null;
    const max = Math.max(0, ...ds.map(v => parseInt(String(v.code || '').replace(/\D/g, ''), 10) || 0));
    const data = { name, note: bi.note.trim(), imageUrl: o?.imageUrl || '', imagePath: o?.imagePath || '', variants, updatedAt: vnDate().toISOString(), ...(dc ? { code: o ? o.code || '' : 'DC' + pad(max + 1), active: true } : {}) };
    dangLuu = true; if ($('bi-luu')) $('bi-luu').disabled = true;
    try {
      if (o) await root.fstore.collection(coll).doc(bi.id).update(data);
      else { const ref = root.fstore.collection(coll).doc(); await ref.set({ ...data, createdAt: vnDate().toISOString() }); }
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

  // ── Vị trí ──────────────────────────────────────────────────────────────
  const tenVt = id => N.du.viTri.find(x => x.id === id)?.name || id;
  const quyCach = m => { const p = m && (m.packagingUnits || []).find(x => x.name === m.countUnitName && Number(x.baseQty) > 1); return p ? { name: p.name, f: Number(p.baseQty) } : { name: m?.unit || '', f: 1 }; };
  const LUC = { open: 'Đầu ca', close: 'Cuối ca', both: 'Đầu và cuối ca' };
  function manVt() {
    const tb = chips([['rule', 'Quy tắc refill'], ['ton', 'Tồn theo vị trí'], ['kho', 'Vị trí kho']], vtTab, 'vtTab');
    if (vtTab === 'rule') {
      const the = r => {
        const k = quyCach(item(r.itemId)), v = x => so(Number(x || 0) / k.f);
        return oc({ ten: esc(r.itemName), so: `${v(r.targetBase)} ${esc(k.name)}`, soPhu: 'mức cần', lop: r.active === false ? 'tat' : '',
          nhan: [r.active === false ? ['Đang tắt', 'vang'] : null, [LUC[r.refillTiming] || LUC.open], r.mustCount ? ['Phải đếm tay khi giao ca', 'xanh'] : null, r.blockingClose ? ['Chặn đóng ngày nếu thiếu', 'do-n'] : null],
          o: [['Tối thiểu', v(r.minBase)], ['Mức cần', v(r.targetBase)], ['Tối đa', v(r.maxBase)]], meta: `${esc(r.sourceLocationName || tenVt(r.sourceLocationId))} → <b>${esc(r.destLocationName || tenVt(r.destLocationId))}</b>`,
          nut: nutSua(`ghi(()=>moRule(${q(r.id)}))`) + nutXoa(`ghi(()=>xoaRule(${q(r.id)}))`, 'Xoá quy tắc') });
      };
      return dau() + tb + nutThemMoi('Quy tắc refill', N.du.rules.length, 'Quy tắc mới', 'moRule()') + luoi(N.du.rules.map(the));
    }
    if (vtTab === 'ton') {
      const co = root.INVENTORY_ITEMS.filter(m => Object.keys(m.locationStock || {}).length || N.du.rules.some(r => r.itemId === m.id));
      return dau() + tb + nutThemMoi('Tồn theo vị trí', co.length) + luoi(co.map(m => {
        const ds = Object.entries(m.locationStock || {});
        return oc({ ten: esc(m.name), so: `${so(ds.reduce((s, [, v]) => s + (Number(v) || 0), 0))} ${esc(m.unit)}`, soPhu: 'tổng các vị trí', kv: ds.map(([id, v]) => [esc(tenVt(id)), `${so(v)} ${esc(m.unit)}`]),
          nut: nutN('Điều chỉnh', `ghi(()=>moTonVt(${q(m.id)}))`) });
      }));
    }
    return dau() + tb + nutThemMoi('Vị trí kho', N.du.viTri.length, 'Vị trí mới', 'moViTri()') + luoi(N.du.viTri.map(v => oc({ ten: esc(v.name), so: root.INVENTORY_ITEMS.filter(m => Number((m.locationStock || {})[v.id]) > 0).length, soPhu: 'mặt hàng',
      lop: v.active === false ? 'tat' : '', nhan: [v.active === false ? ['Ngừng dùng', 'vang'] : null, [esc(v.type || 'Khác')]], meta: esc(v.note || ''), nut: nutSua(`ghi(()=>moViTri(${q(v.id)}))`) })));
  }
  const chonVt = (id, dang) => `<select id="${id}">${N.du.viTri.filter(v => v.active !== false || v.id === dang).map(v => `<option value="${esc(v.id)}" ${v.id === dang ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select>`;

  root.moViTri = function (id) {
    const v = id ? N.du.viTri.find(x => x.id === id) : null;
    mo(v ? 'Sửa vị trí' : 'Vị trí mới', `${truong('Tên vị trí', `<input id="vt-ten" value="${esc(v?.name || '')}">`)}${truong('Loại', `<select id="vt-loai">${LOCATION_TYPE_SUGGESTIONS.map(t => `<option ${t === (v?.type || 'Kho tổng') ? 'selected' : ''}>${t}</option>`).join('')}</select>`)}${truong('Ghi chú', `<input id="vt-ghi" value="${esc(v?.note || '')}">`)}
      <button class="nut rong" id="vt-luu" style="margin-top:14px" onclick="luuViTri(${q(id || '')})">Lưu</button>
      ${v ? `<button class="nut rong trang" style="margin-top:8px" onclick="batViTri(${q(id)},${v.active === false})">${v.active === false ? 'Dùng lại' : 'Ngừng dùng'}</button>` : ''}`);
  };
  root.luuViTri = async function (id) {
    const name = $('vt-ten').value.trim(), type = $('vt-loai').value, note = $('vt-ghi').value.trim();
    if (!name) return toast('Nhập tên vị trí');
    $('vt-luu').disabled = true;
    try { if (id) await updateStorageLocation(id, { name, type, note }); else await addStorageLocation({ name, type, note }); dong(); toast('Đã lưu'); }
    catch (e) { loi(e); }
  };
  root.batViTri = async function (id, bat) { dong(); try { await toggleStorageLocation(id, bat); toast(bat ? 'Đã dùng lại' : 'Đã ngừng dùng'); } catch (e) { loi(e); } };

  root.moRule = function (id) {
    const r = id ? N.du.rules.find(x => x.id === id) : null;
    const nlDs = root.INVENTORY_ITEMS.filter(x => x.active !== false || x.id === r?.itemId);
    if (!nlDs.length || N.du.viTri.length < 2) return root.showError('Cần có nguyên liệu và ít nhất 2 vị trí kho trước.');
    const m = item(r?.itemId) || nlDs[0], k = quyCach(m), v = x => (r ? Number(x || 0) / k.f : '');
    const bat = (idg, t, on) => hang(t, '', gat(on, 'batGat(this)', t).replace('<button ', `<button id="${idg}" `));
    const chon = (idc, ds, dang) => `<select id="${idc}">${ds.map(([a, b]) => `<option value="${a}" ${a === dang ? 'selected' : ''}>${b}</option>`).join('')}</select>`;
    mo(r ? 'Sửa quy tắc refill' : 'Quy tắc refill mới', `${truong('Nguyên liệu', r ? `<input value="${esc(r.itemName)}" disabled><input type="hidden" id="ru-nl" value="${esc(r.itemId)}">` : `<select id="ru-nl" onchange="donViRule(this.value)">${nlDs.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select>`)}
      <div class="hai-o">${truong('Từ vị trí', chonVt('ru-tu', r?.sourceLocationId || N.du.viTri[0].id))}${truong('Đến vị trí', chonVt('ru-den', r?.destLocationId || N.du.viTri[1].id))}</div>
      <div class="goi">Số lượng tính theo <b id="ru-dv">${esc(k.name)}</b></div>
      <div class="hai-o">${truong('Mức cần', `<input id="ru-t" type="number" inputmode="decimal" value="${v(r?.targetBase)}">`)}${truong('Tối thiểu', `<input id="ru-min" type="number" inputmode="decimal" value="${v(r?.minBase)}">`)}${truong('Tối đa', `<input id="ru-max" type="number" inputmode="decimal" value="${v(r?.maxBase)}">`)}
      ${truong('Bắt buộc refill lúc', chon('ru-luc', Object.entries(LUC), r?.refillTiming || 'open'))}</div>
      ${bat('ru-dem', 'Phải đếm tay khi giao ca', r ? !!r.mustCount : true)}${truong('Đếm lúc', chon('ru-dluc', Object.entries(LUC), r?.countTiming || 'both'))}${bat('ru-chan', 'Chặn đóng ngày nếu thiếu', !!r?.blockingClose)}
      <button class="nut rong" id="ru-luu" style="margin-top:14px" onclick="luuRule(${q(id || '')})">Lưu</button>`);
  };
  root.batGat = b => { const on = b.classList.toggle('on'); b.setAttribute('aria-checked', on); };
  root.donViRule = id => { $('ru-dv').textContent = quyCach(item(id)).name; };
  root.luuRule = async function (id) {
    if (dangLuu) return;
    const r = id ? N.du.rules.find(x => x.id === id) : null, m = item($('ru-nl').value), k = quyCach(m);
    const src = N.du.viTri.find(x => x.id === $('ru-tu').value), dst = N.du.viTri.find(x => x.id === $('ru-den').value);
    const soO = o => (Number($(o).value) || 0) * k.f, dem = $('ru-dem').classList.contains('on');
    if (!m || !src || !dst) return toast('Thiếu dữ liệu');
    if (src.id === dst.id) return toast('Vị trí nguồn và đích phải khác nhau');
    if (!(soO('ru-t') > 0)) return toast('Mức cần phải lớn hơn 0');
    if (dst.type === 'Kho tổng' && src.type !== 'Kho tổng') return root.showError(`Đang khai chuyển từ ${src.name} VÀO kho tổng ${dst.name}. Refill đi từ kho tổng ra quầy — đổi lại hai ô vị trí.`);
    if (N.du.rules.some(x => x.id !== id && x.active !== false && x.itemId === m.id && x.destLocationId === dst.id)) return root.showError('Đã có quy tắc cho nguyên liệu này ở vị trí đến — sửa quy tắc đó.');
    const moi = { itemId: m.id, itemName: m.name, unit: m.unit, sourceLocationId: src.id, sourceLocationName: src.name, destLocationId: dst.id, destLocationName: dst.name,
      targetBase: soO('ru-t'), minBase: soO('ru-min'), maxBase: soO('ru-max'), refillTiming: $('ru-luc').value, mustCount: dem, countTiming: $('ru-dluc').value, blockingClose: $('ru-chan').classList.contains('on'),
      varianceCheck: !!r?.varianceCheck, varianceTolerance: Number(r?.varianceTolerance) || 0, minDurationSec: Number(r?.minDurationSec) || 0 };
    dangLuu = true; $('ru-luu').disabled = true;
    try {
      const doiSo = r && ['sourceLocationId', 'destLocationId', 'targetBase', 'minBase', 'maxBase'].some(f => (r[f] || 0) !== moi[f]);
      if (!r) await addRefillRule(moi);
      else if (!doiSo) await updateRefillRuleConfig(id, moi);
      else { // đổi số / vị trí: tạo quy tắc mới rồi bỏ quy tắc cũ (cách app cũ: xoá và tạo lại)
        const ref = await addRefillRule(moi);
        if (moi.minDurationSec) await updateRefillRuleConfig(ref.id, moi);
        await deleteRefillRule(id);
      }
      logAudit(r ? 'update' : 'create', 'refill_rule', id || m.id, moi);
      dong(); toast('Đã lưu');
    } catch (e) { loi(e); }
    finally { dangLuu = false; }
  };
  root.xoaRule = function (id) {
    const r = N.du.rules.find(x => x.id === id);
    hoi('Xoá quy tắc?', `${esc(r.itemName)}: ${esc(r.sourceLocationName)} → ${esc(r.destLocationName)}`, 'Xoá', async () => {
      try { await deleteRefillRule(id); logAudit('delete', 'refill_rule', id, { itemName: r.itemName }); toast('Đã xoá'); } catch (e) { loi(e); }
    }, true);
  };

  root.moTonVt = function (id) {
    const m = item(id);
    if (!N.du.viTri.length) return root.showError('Chưa có vị trí kho.');
    mo('Đặt tồn tại vị trí · ' + m.name, `${truong('Vị trí', chonVt('tv-vt', Object.keys(m.locationStock || {})[0] || N.du.viTri[0].id))}${truong(`Số đúng tại đó (${esc(m.unit)})`, '<input id="tv-so" type="number" inputmode="decimal">')}${truong('Người đếm', '<input id="tv-nv">')}
      <button class="nut rong" id="tv-luu" style="margin-top:14px" onclick="luuTonVt(${q(id)})">Lưu</button>`);
  };
  root.luuTonVt = async function (id) {
    const loc = N.du.viTri.find(x => x.id === $('tv-vt').value), qty = Number($('tv-so').value), staff = $('tv-nv').value.trim();
    if ($('tv-so').value === '' || !(qty >= 0)) return toast('Nhập số đúng');
    if (!staff) return toast('Nhập tên người đếm');
    $('tv-luu').disabled = true;
    try {
      await N.U.ledger.setLocationStockManual({ itemId: id, locationId: loc.id, locationName: loc.name, qty, staff });
      logAudit('update', 'location_stock', id, { locationId: loc.id, qty, staff });
      dong(); toast('Đã đặt tồn');
    } catch (e) { loi(e); }
  };

  // ── Đếm: nguyên liệu nào đếm đầu ca / cuối ca ──────────────────────────
  function manDem() {
    const ds = root.INVENTORY_ITEMS.filter(m => m.active !== false && m.stockManaged !== false);
    const co = (m, k) => m.shiftCountTiming === k || m.shiftCountTiming === 'both';
    return dau() + nutThemMoi('Thứ cần đếm', ds.length) + '<div class="ds-ghi">POS bắt đếm lúc mở ca / kết ca theo công tắc ở đây. Thứ có quy tắc refill «phải đếm» được đếm ở bước giao ca.</div>'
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
