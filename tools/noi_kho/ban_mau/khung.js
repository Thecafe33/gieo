// Nạp mã đã gói + bảng điều khiển của bản bấm thử. Chạy đầu tiên, sau fb_mau.js và du_lieu.js.
(function () {
  'use strict';
  const M = window.FB_MAU, QL = window.MAU_APP === 'ql';      // QL: đang chạy Quản lý, không phải quầy
  if (M.moi) {
    // Tệp dữ liệu quán (đóng gói riêng, hoặc vừa chọn trong bảng «Bản thử») thì dựng từ tệp, không thì bộ mẫu.
    const chu = localStorage.getItem('gieo_mau_tep'), tep = window.MAU_TEP || (chu ? JSON.parse(chu) : null);
    const d = tep ? window.MAU_TU_TEP(tep) : window.MAU_DU_LIEU(); M.gieo(d.rt, d.fs);
    localStorage.removeItem('gieo_mau_tep');
    localStorage.setItem('gieo_store_v1', JSON.stringify({ storeId: 'gg01', code: 'GIEO01', name: 'Quán mẫu' }));
    localStorage.setItem('pos_printer_layout_cache', JSON.stringify(d.rt.printer_layout_gieogieo)); localStorage.setItem('pos_tem_last_ip', '192.168.1.50');
  }
  const MA = JSON.parse(document.getElementById('mau-ma').textContent);
  // <script src> tới mã đã gói → chèn thẳng mã; SDK Firebase → bỏ qua (đã có bản mẫu). Khung Kho dùng chung.
  const boc = w => {
    const goc = Object.getOwnPropertyDescriptor(w.HTMLScriptElement.prototype, 'src');
    Object.defineProperty(w.HTMLScriptElement.prototype, 'src', { configurable: true, get() { return goc.get.call(this); }, set(u) {
      const ten = String(u).split('/').pop();
      if (!/firebasejs\//.test(u) && !(ten in MA)) throw new Error('Bản mẫu thiếu mã ' + ten);
      this.textContent = MA[ten] || '';
      setTimeout(() => this.dispatchEvent(new w.Event('load')), 0);
    } });
    w.MAU_NAP = ten => { const t = w.document.createElement('script'); t.textContent = MA[ten]; (w.document.head || w.document.documentElement).append(t); };
  };
  boc(window);
  window.MAU_KHUNG = w => { w.firebase = M.firebase; M.doiGio(w); if (window.MAU_TAM) Object.defineProperty(w, 'localStorage', { value: window.localStorage, configurable: true }); if (!w.MAU_NAP) boc(w); };

  // ── Máy in / máy quét giả: đúng cầu nối app Android của quán, nên mọi lệnh in và quét chạy mã thật ──
  const May = { bat: true, giay: [], bill: null };
  const byte = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const chuDau = (b, t) => { for (let i = 0; i <= b.length - t.length; i++) { let j = 0; while (j < t.length && b[i + j] === t.charCodeAt(j)) j++; if (j === t.length) return i; } return -1; };
  const them = (loai, khoi) => {                          // khoi = [{rong (byte), cao, tu, sang}] → ảnh tờ giấy vừa in
    const w = Math.max(...khoi.map(k => k.rong * 8)), h = khoi.reduce((a, k) => a + k.cao, 0), c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'), a = g.createImageData(w, h); a.data.fill(255); let y0 = 0;
    for (const k of khoi) { for (let y = 0; y < k.cao; y++) for (let x = 0; x < k.rong * 8; x++) if (((k.du[k.tu + y * k.rong + (x >> 3)] >> (7 - (x & 7))) & 1) !== k.sang) { const o = ((y0 + y) * w + x) * 4; a.data[o] = a.data[o + 1] = a.data[o + 2] = 0; } y0 += k.cao; }
    g.putImageData(a, 0, 0);
    May.giay.unshift({ loai, url: c.toDataURL(), luc: Date.now() }); May.giay.length = Math.min(May.giay.length, 12);
  };
  window.AndroidPrinter = {
    listBluetoothPrinters: () => JSON.stringify([{ name: 'Máy in bill giả', mac: 'AA:BB:CC:00:00:01' }]),
    connectBillPrinterBluetooth: () => {}, isBillPrinterAvailable: () => May.bat, disconnectBillPrinter: () => {},
    printBillRawBytes: b64 => {
      if (!May.bat) return;
      const b = byte(b64);
      if (b[0] === 0x1d && b[1] === 0x76) { May.dau = { rong: b[4] + b[5] * 256, cao: b[6] + b[7] * 256 }; return; }
      if (May.dau) { (May.bill = May.bill || []).push({ ...May.dau, du: b, tu: 0, sang: 0 }); May.dau = null; clearTimeout(May.hen); May.hen = setTimeout(() => { them('Bill', May.bill); May.bill = null; }, 400); }
      else if (b[0] === 0x1b && b[1] === 0x70) May.giay.unshift({ loai: 'Két tiền bật', luc: Date.now() });
    },
    startLanDiscovery: () => {}, getLanDiscoveryResults: () => JSON.stringify([{ ip: '192.168.1.50', mac: 'AA:BB:CC:00:00:02' }]),
    connectPrinter: () => {}, isAvailable: () => May.bat,
    printRawBytes: b64 => {
      if (!May.bat) return false;
      const b = byte(b64), i = chuDau(b, 'BITMAP ');
      if (i >= 0) { const m = /^BITMAP \d+,\d+,(\d+),(\d+),\d,/.exec(String.fromCharCode(...b.subarray(i, i + 40))); them('Tem', [{ rong: +m[1], cao: +m[2], du: b, tu: i + m[0].length, sang: 1 }]); }
      return true;
    }
  };
  const quet = id => {
    const k = M.xem().fs, ds = [...Object.values(k.stock_containers_gieogieo || {}).filter(c => ['sealed', 'open'].includes(c.status)).map(c => ({ ma: c.code, ten: c.itemName, tt: c.status === 'open' ? 'đang mở' : 'còn nguyên' })),
      ...Object.values(k.prep_batches_gieogieo || {}).filter(b => b.status === 'active').map(b => ({ ma: b.batchCode, ten: b.prepName, tt: 'lô chế biến' }))].sort((a, b) => a.ten.localeCompare(b.ten, 'vi') || a.tt.localeCompare(b.tt, 'vi') || String(a.ma).localeCompare(String(b.ma)));
    const n = document.createElement('div'); n.className = 'mau-nen'; n.id = 'mau-quet';
    n.innerHTML = '<div class="mau-hop"><h3>Máy quét giả</h3><div>Chọn mã muốn «quét», thay cho đưa tem vào camera.</div><input placeholder="Tìm tên hoặc gõ mã" autocomplete="off"><div class="ds"></div><button type="button" data-v="">Huỷ quét</button></div>';
    const o = n.querySelector('input'), l = n.querySelector('.ds');
    const xong = (ok, code) => { n.remove(); window.__androidScanResult({ id, ok, code, format: 'QR_CODE', error: ok ? '' : 'cancelled' }); };
    const ve = () => {
      const t = o.value.trim().toLowerCase(); l.textContent = '';
      ds.filter(d => !t || (d.ten + ' ' + d.ma).toLowerCase().includes(t)).forEach(d => { const b = document.createElement('button'); b.type = 'button'; b.textContent = d.ten + ' · ' + d.ma + ' · ' + d.tt; b.onclick = () => xong(true, d.ma); l.append(b); });
      if (t && !l.children.length) { const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Quét mã lạ «' + o.value.trim() + '»'; b.onclick = () => xong(true, o.value.trim()); l.append(b); }
    };
    o.oninput = ve; ve(); n.querySelector('[data-v]').onclick = () => xong(false, ''); document.body.append(n);
  };
  window.AndroidScanner = { getScannerVersion: () => 1, scan: quet };

  addEventListener('DOMContentLoaded', () => {
    const css = document.createElement('style');
    css.textContent = `@media(min-width:521px){.bar-thu{display:none!important}.dt{height:min(844px,calc(100vh - 48px))!important}}
#mau-nut{position:fixed;${QL ? 'right:0;transform:scaleX(-1) scaleY(-1)' : 'left:0'};top:46%;z-index:99998;border:0;background:#1d2433;color:#fff;font:inherit;font-size:11px;line-height:1;padding:10px 2px;border-radius:0 8px 8px 0;writing-mode:vertical-rl;opacity:.82}
#mau-nen,.mau-nen{position:fixed;inset:0;z-index:99999;background:#0006;display:flex;align-items:center;justify-content:center;padding:16px}#mau-nen[hidden]{display:none}
#mau-hop,.mau-hop{background:#fff;color:#1d2433;border-radius:24px;padding:18px;width:100%;max-width:400px;max-height:88vh;overflow:auto;font-size:14.5px;line-height:1.45}
#mau-hop h3,.mau-hop h3{margin:0 0 8px;font-size:18px;font-weight:inherit}#mau-hop table{width:100%;border-collapse:collapse;margin:8px 0}#mau-hop td{padding:6px 0;border-top:1px solid #e5e9f1;vertical-align:top}#mau-hop td+td{text-align:right}
#mau-hop button,.mau-hop button{display:block;width:100%;height:auto;border:0;border-radius:999px;background:#eef1f6;color:#1d2433;font:inherit;padding:12px;margin:8px 0 0}#mau-hop button.do{background:#fde8ec;color:#b3173a}#mau-hop button.chinh{background:#1d2433;color:#fff}#mau-hop button:disabled{opacity:.45}.mau-hop input{width:100%;box-sizing:border-box;border:1px solid #d5dbe6;border-radius:14px;font:inherit;padding:11px 14px;margin-top:10px}.mau-hop .ds{max-height:46vh;overflow:auto}.mau-hop .ds button{text-align:left;border-radius:14px}#mau-giay img{display:block;width:100%;border:1px solid #d5dbe6;border-radius:8px;margin:4px 0 10px}`;
    document.head.append(css);
    const nut = Object.assign(document.createElement('button'), { id: 'mau-nut', type: 'button', textContent: 'Bản thử' });
    const nen = Object.assign(document.createElement('div'), { id: 'mau-nen', hidden: true });
    nen.innerHTML = `<div id="mau-hop"><h3>Bản thử, dữ liệu mẫu</h3><div>Không nối Firebase thật. Mọi thứ chỉ nằm trong máy này${window.MAU_TAM ? ', đóng trang là mất' : ''}.</div>
      ${QL ? '' : `<table><tr><td>Mã PIN nhân viên</td><td>Lan 1111<br>Minh 2222<br>Hà 3333</td></tr><tr><td>Mã quản lý</td><td>3337</td></tr><tr><td>Khách có sẵn</td><td>0911111111 (5 tem)<br>0922222222 (2 tem)<br>0933333333 (1 ly miễn phí)</td></tr><tr><td>Mã cửa hàng</td><td>GIEO01</td></tr></table>`}${window.MAU_SANG ? `<button type="button" data-v="sang" class="chinh">${QL ? 'Sang Quầy bán' : 'Sang Quản lý'}</button>` : ''}
      ${QL ? '' : '<button type="button" data-v="ck" class="chinh">Giả ngân hàng báo có tiền</button><button type="button" data-v="giay">Xem giấy vừa in</button><div id="mau-giay"></div><button type="button" data-v="mayin"></button>'}<button type="button" data-v="gio">Tua thêm 4 giờ</button><button type="button" data-v="mai">Sang 7:30 sáng mai</button>
      <button type="button" data-v="tep">Nạp dữ liệu quán (tệp .json)</button><input type="file" id="mau-tep" accept=".json,application/json" hidden>
      <button type="button" data-v="lai" class="do">Xoá hết, làm lại từ đầu</button><button type="button" data-v="dong">Đóng</button></div>`;
    document.body.append(nut, nen);
    let hoi = false;
    const veMay = () => { nen.querySelector('[data-v=mayin]').textContent = May.bat ? 'Giả máy in bị tắt' : 'Bật lại máy in giả'; };
    const lai = nen.querySelector('[data-v=lai]');
    // Chọn tệp → dựng thử ngay (tệp sai thì báo, giữ dữ liệu đang có) → xoá dữ liệu thử cũ, nạp lại từ tệp.
    const $tep = nen.querySelector('#mau-tep');
    $tep.onchange = async () => {
      const f = $tep.files[0], nut = nen.querySelector('[data-v=tep]'); $tep.value = '';
      if (!f) return;
      nut.textContent = 'Đang đọc tệp…';
      try { const chu = await f.text(); window.MAU_TU_TEP(JSON.parse(chu)); M.thayTep(chu); }
      catch (e) { nut.textContent = 'Không nạp được: ' + (e instanceof SyntaxError ? 'tệp hỏng' : e.message); }
    };
    nut.onclick = () => { hoi = false; lai.textContent = 'Xoá hết, làm lại từ đầu'; if (!QL) { nen.querySelector('[data-v=ck]').disabled = !(typeof CK !== 'undefined' && CK && CK.ma); veMay(); $('mau-giay').textContent = ''; } nen.hidden = false; };
    nen.onclick = async e => {
      const v = e.target === nen ? 'dong' : e.target.dataset.v;
      if (v === 'dong') nen.hidden = true;
      if (v === 'sang') M.sang(QL ? 'quay' : 'ql');
      if (v === 'ck') { nen.hidden = true; await window.NoiKho.db.ref('bank_confirmations/' + CK.ma).set({ amount: CK.tien || tongCuoi(), at: Date.now() }); }
      if (v === 'mayin') { May.bat = !May.bat; veMay(); }
      if (v === 'giay') { const g = $('mau-giay'); g.textContent = May.giay.length ? '' : 'Chưa in gì từ lúc mở trang.'; May.giay.forEach(t => { const d = document.createElement('div'); d.textContent = t.loai + ' · ' + hm(t.luc); g.append(d); if (t.url) g.append(Object.assign(new Image(), { src: t.url })); }); }
      if (v === 'gio') M.toiGio(Date.now() + 4 * 3600000);
      if (v === 'mai') { const n = new Date(Date.now() + 7 * 3600000); M.toiGio(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate() + 1, 0, 30)); }
      if (v === 'tep') $tep.click();
      if (v === 'lai') { if (hoi) M.lamLai(); else { hoi = true; lai.textContent = 'Bấm lần nữa để xoá'; } }
    };
  });
})();
