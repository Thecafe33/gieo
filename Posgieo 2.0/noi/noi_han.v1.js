// Gia hạn «Còn dùng được» → hộp dán tem: thấy tem, bấm in, xác nhận đã dán; bận thì «dán sau», tem nằm ở Kho ▸ Tem kho.
// Dấu «chưa dán» là `dan:false` trên lần gia hạn cuối (expiryExtensions) nên đóng app giữa chừng vẫn còn việc.
// Nạp SAU noi_in, TRƯỚC noi_ca. Không có ?kho=emu thì file này không làm gì.
(function () {
  'use strict';
  const q = new URLSearchParams(location.search), N = window.NoiKho;
  if (!N || q.get('kho') !== 'emu') return;
  const HAM = { item: 'printOpenLabel', prep: 'printPrepBatchLabel' }, DONG = { item: 'buildOpenLabelLines', prep: 'buildPrepBatchLabelLines' };
  const BANG = { item: 'containers', prep: 'batches' };
  const MOI_HON = 'Vừa được gia hạn thêm — in và dán tem mới ở Kho ▸ Tem kho';
  const ten = (loai, o) => loai === 'item' ? o.itemName || '' : o.prepName || '', ma = (loai, o) => loai === 'item' ? o.code || '' : o.batchCode || '';

  const choDan = o => { const e = (o && o.expiryExtensions || []).at(-1); return !!e && e.dan === false; };

  async function inTem(loai, o) {
    const T = N.in && N.in.POSTemPrinter; if (!T) return false;
    try {
      return await T._enqueue(async () => {
        try { await N.in.temEnsureConnected(); } catch (e) { console.warn('[tem gia hạn] nối lại lỗi', e); }
        return T[HAM[loai]](o, 1);
      }) !== false;
    } catch (e) { console.warn('[tem gia hạn] in lỗi', e); return false; }
  }

  // `o` = đúng hồ sơ đã dùng để in / đang hiện trên dòng: chỉ lần gia hạn đó được đánh dấu. Trả về danh sách mới nhất.
  async function daDan(loai, o, nguoi) {
    const ds = await window.UnitEngine[BANG[loai]].labelStuck(o.id, (o.expiryExtensions || []).at(-1),
      { danLuc: window.PosGoc.vnDate().toISOString(), danBoi: nguoi && nguoi.fullName || '' });
    return ds;
  }

  function veTem(loai, o) {
    const h = $('dan-tem'); h.textContent = '';
    try { h.append(N.in.renderTemCanvas(N.in.POSTemPrinter[DONG[loai]](o))); }
    catch (e) {                                              // phần máy in chưa nạp: vẫn cho xem nội dung tem
      const d = document.createElement('div'), b = document.createElement('b'), l = (o.expiryExtensions || []).at(-1) || {};
      d.className = 'dan-chu'; b.textContent = ten(loai, o);
      d.append(b, ma(loai, o) + ' · gia hạn lần ' + (o.expiryExtensions || []).length + ' · ' + (l.by || ''), document.createElement('br'), 'HSD mới: ' + hm(Date.parse(o.expiresAt)) + ' ' + dmy(Date.parse(o.expiresAt)));
      h.append(d);
    }
  }

  // Xong = 'dan' (đã xác nhận dán) hoặc 'sau'.
  const mo = (loai, o, nguoi) => new Promise(xong => {
    const nIn = $('dan-in'), nXong = $('dan-xong'), nSau = $('dan-sau'), bao = $('dan-bao'), cho = loai === 'item' ? 'chai / gói' : 'khay';
    const noi = (chu, kieu = '') => { bao.className = 'dan-bao ' + kieu; bao.textContent = chu; };
    const kieu = daIn => { nIn.className = daIn ? 'nut trang' : 'nut'; nXong.className = daIn ? 'nut' : 'nut trang'; };
    const dong = kq => { [nIn, nXong, nSau].forEach(b => { b.onclick = null; }); dongLop('o-dan'); xong(kq); };
    let ban = false, daIn = false;
    $('dan-phu').textContent = ten(loai, o) + ' · ' + ma(loai, o);
    veTem(loai, o); kieu(false); noi('Đã gia hạn 24 giờ. In tem rồi dán đè lên ' + cho + '.');
    nIn.textContent = 'In tem gia hạn'; nIn.disabled = false; nXong.disabled = true; nSau.disabled = false;
    nIn.onclick = async () => {
      if (ban) return;
      ban = true; nIn.disabled = nXong.disabled = nSau.disabled = true; nIn.textContent = 'Đang in…';
      const duoc = await inTem(loai, o);
      daIn = daIn || duoc; ban = false; nIn.disabled = nSau.disabled = false; nXong.disabled = !daIn; nIn.textContent = 'In lại tem'; kieu(daIn);
      if (duoc) noi('Tem đã gửi ra máy in. Dán lên ' + cho + ' rồi bấm «Đã dán tem».', 'tot');
      else noi('Chưa in được. Kiểm tra máy in tem rồi in lại, hoặc để dán sau.', 'hong');
    };
    nXong.onclick = async () => {
      if (ban || !daIn) return;
      ban = true; nIn.disabled = nXong.disabled = nSau.disabled = true;
      try { const ds = await daDan(loai, o, nguoi); dong('dan'); if (choDan({ expiryExtensions: ds })) toast(MOI_HON); }
      catch (e) { console.error(e); noi('Chưa lưu được: ' + (e.message || e), 'hong'); nIn.disabled = nXong.disabled = nSau.disabled = false; }
      ban = false;
    };
    nSau.onclick = () => { if (ban) return; toast('Tem chờ ở Kho ▸ Tem kho'); dong('sau'); };
    moLop('o-dan');
  });

  N.temHan = { mo, in: inTem, daDan, choDan, MOI_HON };
})();
