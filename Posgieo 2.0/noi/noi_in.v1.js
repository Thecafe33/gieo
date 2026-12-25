// Máy in bill, máy in tem, máy quét, két tiền của vỏ. Lệnh in chạy ĐÚNG mã của POS đang chạy (pos_in_goc.v1.js).
// Nạp SAU noi_quan. Không có ?kho=emu thì file này không làm gì. Phần cứng chỉ có trong app Android / Chrome.
(function () {
  'use strict';
  const q = new URLSearchParams(location.search), N = window.NoiKho, GOC = document.currentScript.src;
  if (!N || q.get('kho') !== 'emu') return;
  const DA = { c: 'chung', k: 'khong', r: 'rieng' };
  const p2 = n => String(n).padStart(2, '0');
  const app = () => !!window.AndroidPrinter;
  let In = null, P = null, T = null, suaCuoi = false, btDs = null, dangBill = false;
  // Quét nối tiếp (chủ dự án chốt 25/12): vừa nhận một mã mà còn mã phải quét thì máy quét tự mở lại; bấm quay lại là dừng.
  // Màn quét của Google che hết thông báo → mã bị từ chối thì DỪNG để nhân viên đọc được vì sao.
  //   quet()  mở máy quét · nhan(kq) chạy đúng hàm cũ, trả true nếu vừa nhận mã VÀ còn mã phải quét · conO() còn ở đúng màn
  const NGHI = 1000;           // đủ để thấy «đã quét» và đưa máy sang tem kế
  let soLuot = 0, lucBam = 0;
  N.quetNoi = async function ({ quet, nhan, conO, bao }) {
    if (Date.now() - lucBam < 400) return;        // bấm đúp không mở hai máy quét
    lucBam = Date.now();
    let cu = '', lap = 0;
    for (;;) {
      let luot, tiep = false;
      try {
        const viec = quet();
        luot = soLuot;          // số của đúng lượt này (ghi ngay lúc mở)
        const r = await viec;
        const ma = r.ok ? String(r.code || '').trim().toUpperCase() : '';
        // Máy mở lại khi còn đang chĩa vào tem cũ sẽ đọc lại đúng mã đó — bỏ qua, mở lại (tối đa 2 lần).
        if (ma && ma === cu) { if (++lap <= 2) { bao('Mã ' + ma.replace(/[<>&]/g, '') + ' vừa quét — đưa sang mã kế'); tiep = true; } }
        else if (await nhan(r)) { cu = ma; lap = 0; tiep = true; }
      } catch (e) { console.error(e); bao('Chưa lưu được: ' + String(e.message || e.code || e).replace(/[<>&]/g, '')); }
      if (!tiep) return;
      await new Promise(ok => setTimeout(ok, NGHI));
      if (luot !== soLuot || !conO()) return;      // đã bấm quét việc khác, hoặc rời màn
    }
  };
  // Tin của hàm in cũ là chữ thường (có thể kèm biểu tượng) — bỏ biểu tượng, escape trước khi hiện.
  const bao = m => toast(esc(String(m).replace(/[\u{1F000}-\u{1FAFF}\u{2190}-\u{2BFF}\u{FE0F}]/gu, '').trim()));

  // ── Đơn của vỏ → dạng máy in đọc (đúng tên trường của đơn POS đang chạy) ──
  function donIn(d) {
    const luc = vnDate(d.created || d.ts), ngay = vnDate(d.bs ? d.bs.ngay : d.ts);
    const itemsArray = d.dong || d.items.map(c => ({ name: c.ten, size: c.size, qty: c.sl, price: c.gia, ice: DA[c.da] || 'chung',
      toppings: c.tops.map(t => ({ name: t.ten, qty: t.sl || 1, price: t.mien ? 0 : t.gia })) }));
    return { id: d.id, billCode: d.bill, phone: d.phone || '', customerName: d.tenKhach || '', createdAt: luc.toISOString(),
      date: p2(ngay.getDate()) + '/' + p2(ngay.getMonth() + 1) + '/' + ngay.getFullYear(), time: p2(luc.getHours()) + ':' + p2(luc.getMinutes()),
      itemsArray, total: d.total, method: d.method, cashGiven: d.cashGiven, cashChange: d.change || 0,
      discountAmt: d.giam > 0 ? d.giam : null, voucherUsed: d.voucher || (itemsArray.some(c => c._vKey) ? 'Ly miễn phí (6 tem)' : null),
      ...(d.groups ? { splitGroups: d.groups.map(g => ({ method: g.method, total: g.total, cashGiven: g.cashGiven, cashChange: g.change })) } : {}) };
  }
  // Một dòng ly của màn «In lại tem» (lyCuaDon) → một món một ly.
  const monLy = c => ({ name: c.it.ten, size: c.it.size, qty: 1, price: c.it.gia, ice: DA[c.it.da] || 'chung',
    toppings: c.it.tops.map(t => ({ name: t.ten, qty: t.sl || 1, price: t.mien ? 0 : t.gia })) });

  function sauBan(d) {
    const o = donIn(d);
    P.autoPrintIfEnabled(o);
    T.printOrderLabels(o);                                   // không chờ — không chặn luồng bán
    if (In.orderCashAmountPOS(o) > 0) P.openCashDrawerIfConnected();
  }

  // ── Đơn chưa in được tem: nhớ trên máy (máy nào bán máy đó in), hiện ở Lịch sử đơn tới khi in lại đủ ──
  const KHOA_TEM = 'tem_chua_in_gieogieo';
  let temCho = {};
  try { temCho = JSON.parse(localStorage.getItem(KHOA_TEM) || '{}') || {}; } catch (e) { temCho = {}; }
  for (const k of Object.keys(temCho)) if (Date.now() - temCho[k].luc > 7 * 86400000) delete temCho[k];
  function datTem(id, v) {
    if (v) temCho[id] = v; else if (temCho[id]) delete temCho[id]; else return;
    try { localStorage.setItem(KHOA_TEM, JSON.stringify(temCho)); } catch (e) { /* đầy bộ nhớ: chỉ mất dấu nhắc */ }
    if (!$('m-hi').classList.contains('an')) veHi();
    if (!$('m-de').classList.contains('an') && deId === id && donOf(id)) veDe();
  }
  // Đang in thì chưa gọi là «chưa in»; quá một phút mà chưa có kết quả (đóng app giữa chừng) thì có.
  const temThieu = id => { const x = temCho[id]; return x && (!x.dang || Date.now() - x.luc > 60000) ? x.n : 0; };
  function theoDoiTem() {
    const goc = T.printLabelsForItems;
    T.printLabelsForItems = async function (o, items, tong, tu) {
      const id = o && o.id, n = (items || []).reduce((s, x) => s + Math.max(1, (x && x.qty) || 1), 0), truoc = id && temCho[id], lanDau = tu == null;
      if (!id || !n) return goc.apply(this, arguments);
      if (lanDau) datTem(id, { n, luc: Date.now(), dang: true });
      let duoc = 0;
      try { const r = await goc.apply(this, arguments); duoc = (r && r.sentOk) || 0; return r; }
      finally {
        const con = (lanDau ? n : truoc ? truoc.n : 0) - duoc;
        datTem(id, con > 0 ? { n: con, luc: Date.now() } : null);
      }
    };
  }
  const hiNhanVo = window.hiNhan;
  window.hiNhan = d => { const n = temThieu(d.id); return hiNhanVo(d) + (n ? `<span class="nhan chua-tem">CHƯA IN ${n} TEM</span>` : ''); };
  document.head.append(Object.assign(document.createElement('style'), { textContent: '.nhan.chua-tem{background:#fde8e8;color:#c0262d}' }));

  // ── Màn Máy in: số liệu thật đổ vào IN của vỏ ──
  function dongBo() {
    const L = P.layout;
    Object.assign(IN.bill, { ket: P.connected, dang: dangBill, tu: P.autoPrintEnabled, logo: L.showLogo !== false, ban: L.copies || 1,
      chua: L.feedLinesAfter != null ? L.feedLinesAfter : 3, coT: L.fontSizeTitle || 28, coN: L.fontSizeBody || 16, dam: !!L.footerBold });
    if (!suaCuoi) IN.bill.cuoi = L.footerText || '';
    Object.assign(IN.tem, { bat: T.enabled, ket: In._temPrinterReady(), lenh: T.getEngine() === 'escpos' ? 'ESC' : 'TSPL',
      dao: T.getInvert(), dpi: T.getDpi(), gap: T.getGapMm(), off: T.getOffsetMm() });
  }
  const dangMoMan = () => !$('m-in').classList.contains('an');
  let henVe = null;
  function doi() {                                           // máy in báo đổi trạng thái → vẽ lại
    if (henVe) return;
    henVe = setTimeout(() => { henVe = null; if (!P) return; dongBo(); veCham(); veSdb(); if (dangMoMan() && !/^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).tagName || '')) veIn(); }, 60);
  }

  const LUU = {
    'bill.tu': v => P.setAutoPrint(v),
    'bill.logo': v => P.saveLayout({ showLogo: v }), 'bill.dam': v => P.saveLayout({ footerBold: v }),
    'bill.ban': v => P.saveLayout({ copies: v }), 'bill.chua': v => P.saveLayout({ feedLinesAfter: v }),
    'bill.coT': v => P.saveLayout({ fontSizeTitle: v }), 'bill.coN': v => P.saveLayout({ fontSizeBody: v }),
    'tem.bat': v => { T.setEnabled(v); if (v) { In.startTemConnectionWatchdog(); In.temEnsureConnected().catch(() => {}); } },
    'tem.lenh': v => T.setEngine(v === 'ESC' ? 'escpos' : 'tspl'), 'tem.dao': v => T.setInvert(v),
    'tem.dpi': v => T.setDpi(v), 'tem.gap': v => T.setGapMm(v), 'tem.off': v => T.setOffsetMm(v)
  };
  window.inDat = function (nhom, k, v) { if (!P) return toast('Đang nạp phần máy in'); LUU[nhom + '.' + k](v); dongBo(); veIn(); veCham(); };
  window.buocSo = (nhom, k, x, min, max) => inDat(nhom, k, Math.min(max, Math.max(min, IN[nhom][k] + x)));

  async function ketNoiBill() {
    if (!app()) return billWeb();
    let ds = [];
    try { ds = JSON.parse(window.AndroidPrinter.listBluetoothPrinters() || '[]'); } catch (e) { return bao('Lỗi lấy danh sách máy in: ' + e.message); }
    if (!ds.length) return toast('Chưa ghép nối máy in nào — vào Cài đặt Bluetooth của tablet trước');
    btDs = ds; veIn();
  }
  async function billWeb() {                                  // trình duyệt: hộp chọn cổng của Web Serial
    dangBill = true; dongBo(); veIn();
    try { await P.connect(); toast('Đã kết nối máy in bill'); }
    catch (e) { bao('Không kết nối được: ' + e.message); }
    dangBill = false; doi();
  }
  window.inBt = async function (i) {
    const d = btDs && btDs[i]; if (!d) return;
    btDs = null; dangBill = true; dongBo(); veIn();
    try { await P.connectBluetoothApp(d.mac); P.saveLayout({ billPrinterMac: d.mac }); toast('Đã kết nối máy in bill'); }
    catch (e) { bao('Không kết nối được: ' + e.message); }
    dangBill = false; doi();
  };
  window.ketNoi = async function (k) {
    if (!P) return toast('Đang nạp phần máy in');
    if (k === 'bill') return ketNoiBill();
    const m = IN.tem.ds[IN.tem.chon]; if (!m) return;
    IN.tem.dang = true; veIn();
    try {
      window.AndroidPrinter.connectPrinter(m.ip); In._temSaveIp(m.ip); if (m.mac) T.setMac(m.mac);
      const ok = await In._waitForTemReady(8, 500);
      if (ok) { In._temSyncKeepAlive(); toast('Đã kết nối máy in tem'); } else toast('Không kết nối được, thử quét lại');
    } catch (e) { bao('Không kết nối được: ' + e.message); }
    IN.tem.dang = false; doi();
  };
  window.quetTem = function () {
    if (!app() || typeof window.AndroidPrinter.startLanDiscovery !== 'function') return toast('Chỉ quét được máy in tem trong app Android của quán');
    IN.tem.quet = true; IN.tem.ds = []; IN.tem.chon = null; veIn();
    try { window.AndroidPrinter.startLanDiscovery(); } catch (e) { IN.tem.quet = false; veIn(); return bao('Lỗi dò máy in: ' + e.message); }
    setTimeout(() => {
      let ds = [];
      try { ds = JSON.parse(window.AndroidPrinter.getLanDiscoveryResults() || '[]'); } catch (e) { bao('Lỗi đọc kết quả dò'); }
      IN.tem.quet = false;
      IN.tem.ds = ds.map(d => ({ ten: d.mac ? 'Máy in ' + String(d.mac).slice(-8) : 'Máy in tem', ip: String(d.ip), mac: d.mac || '' }));
      IN.tem.chon = ds.length ? 0 : null;
      if (!ds.length) toast('Không tìm thấy máy in trong mạng');
      veIn();
    }, 2200);
  };
  window.inNgat = async function () {
    try { await P.disconnect(); toast('Đã ngắt kết nối máy in bill'); } catch (e) { bao(e.message); }
    doi();
  };
  window.inThu = async function (k) {
    try {
      if (k === 'bill') { if (!P.connected) return toast('Máy in bill chưa kết nối'); await P.engine.printTestPage(); toast('Đã gửi lệnh in thử'); }
      else { if (!(await In.temEnsureConnected())) return toast('Không nối được máy in tem — kiểm tra máy in đã bật và cùng WiFi'); T.printTestLabel(); }
    } catch (e) { bao('Lỗi in thử: ' + e.message); }
  };
  window.inLuu = function () {
    P.saveLayout({ footerText: String(IN.bill.cuoi || '').slice(0, 500) });
    suaCuoi = false; toast('Đã lưu cấu hình in bill');
  };
  window.inChanDoan = function () {
    if (!app()) return toast('Đang mở bằng trình duyệt thường — không có cầu nối máy in');
    const s = In._temStatus();
    bao(s ? 'Cầu nối: ' + (s.connected ? 'đang nối ' + (s.ip || '') : 'chưa nối') + (s.lastError ? ' · ' + s.lastError : '') : 'Cầu nối đang chạy (bản app cũ, không báo chi tiết)');
  };

  const veInVo = window.veIn;
  window.veIn = function () {
    if (!P) return veInVo();
    dongBo();
    veInVo();
    const h = $('in-than');
    // Gạt / chọn trong vỏ ghi thẳng vào IN — thay bằng lệnh lưu thật.
    h.querySelectorAll('[onclick]').forEach(e => {
      const c = e.getAttribute('onclick');
      let m = /^IN\['(\w+)'\]\['(\w+)'\]=!/.exec(c);
      if (m) return e.setAttribute('onclick', `inDat('${m[1]}','${m[2]}',${!IN[m[1]][m[2]]})`);
      m = /^IN\.tem\.(lenh|dpi)=('?\w+'?)/.exec(c);
      if (m) return e.setAttribute('onclick', `inDat('tem','${m[1]}',${m[2]})`);
      if (c.startsWith('IN.bill.ket=false')) e.setAttribute('onclick', "inNgat('bill')");
      else if (c.startsWith('IN.tem.ket=false')) e.remove();   // app Android không có lệnh ngắt máy in tem
      else if (c.includes('Đang in thử tem')) e.setAttribute('onclick', "inThu('tem')");
      else if (c.includes('Đang in thử')) e.setAttribute('onclick', "inThu('bill')");
      else if (c.includes('Đã lưu cấu hình')) e.setAttribute('onclick', 'inLuu()');
      else if (c.includes('Cầu nối máy in')) e.setAttribute('onclick', 'inChanDoan()');
    });
    const o = $('in-cuoi');
    if (o) o.oninput = () => { suaCuoi = true; IN.bill.cuoi = o.value; };
    if (IN.tab === 'bill' && btDs && !IN.bill.ket) h.firstElementChild.insertAdjacentHTML('beforeend',
      `<div class="tim-may">${btDs.map((d, i) => `<div onclick="inBt(${i})">${esc(String(d.name || 'Máy in'))}<small>${esc(String(d.mac))}</small></div>`).join('')}</div>`);
  };

  // ── Chạm chấm máy in trên đầu màn: nối lại cả hai ──
  window.noiNhanh = async function () {
    if (!P) return;
    if (dangNoiNhanh) return;
    dangNoiNhanh = true; veCham(); toast('Đang dò và kết nối lại máy in…');
    let bill = P.connected, tem = null;
    try { if (!bill) bill = app() ? await P.tryReconnectBluetoothAppSilently() : await P.tryReconnectSilently(); } catch (e) { bill = false; }
    try { if (T.enabled) tem = app() ? await In.temEnsureConnected() : false; } catch (e) { tem = false; }
    dangNoiNhanh = false; dongBo(); veCham(); veSdb(); if (dangMoMan()) veIn();
    toast('Bill ' + (bill ? 'đã nối' : 'chưa nối') + (tem === null ? '' : ' · Tem ' + (tem ? 'đã nối' : 'chưa nối')));
  };
  window.moKet = function () {
    if (!P || !P.connected) return toast('Két mở qua máy in bill — máy in bill chưa kết nối');
    P.openCashDrawerIfConnected(); toast('Đã gửi lệnh mở két');
  };

  // ── In lại từ lịch sử (đúng luật của POS đang chạy: ghi sổ mọi lượt, tem chỉ trong 20 phút) ──
  window.inLaiBill = async function () {
    const d = donOf(deId); if (!d || !P) return;
    if (!P.connected) return toast('Máy in bill chưa kết nối — vào Máy in để kết nối');
    const o = donIn(d);
    try { await P.printOrder(o); bao('Đang in lại bill ' + d.bill); In.logReprint(o, 'bill', 'all', d.bill); }
    catch (e) { bao('Lỗi in lại: ' + e.message); }
  };
  const moInTemVo = window.moInTem;
  window.moInTem = function () {
    const d = donOf(deId); if (!d || !P) return moInTemVo();
    const g = In.temReprintInfo(donIn(d));
    if (!g.ok) return bao(g.why);
    moInTemVo();
  };
  window.inTemDaChon = async function () {
    const d = donOf(deId); if (!d || !P) return;
    const o = donIn(d), g = In.temReprintInfo(o);
    if (!g.ok) { dongLop('o-tem'); return bao(g.why); }
    const ds = lyCuaDon(d), chon = ds.map((c, i) => [c, i + 1]).filter(([c]) => temChon[c.k]);
    dongLop('o-tem');
    if (!chon.length) return;
    if (!(await In.temEnsureConnected())) return toast('Không nối được máy in tem — kiểm tra máy in đã bật và cùng WiFi');
    toast('Đang in ' + chon.length + ' tem');
    In.logReprint(o, 'tem', chon.length === ds.length ? 'all' : 'unit', chon.map(([c, so]) => c.it.ten + ' ' + so + '/' + ds.length).join(', '));
    for (const [c, so] of chon) await T.printLabelsForItems(o, [monLy(c)], ds.length, so);
  };
  // Bổ sung topping: phiếu + tem cộng thêm, như POS đang chạy.
  const xongAddonVo = window.xongAddon;
  window.xongAddon = function (...a) {
    const d = donOf(deId), truoc = d ? d.addons.length : 0;
    const r = xongAddonVo.apply(this, a);
    if (P && d && d.addons.length > truoc) {
      const x = d.addons[d.addons.length - 1];
      const bs = { at: vnDate(x.at).toISOString(), seq: x.seq, totalCups: x.tongLy, itemName: x.ten, itemSize: x.size, amount: x.amount,
        method: x.method, cashGiven: x.cashGiven, cashChange: x.change, staff: (typeof CA !== 'undefined' && CA.giuKet) || '',
        toppings: x.tops.map(t => ({ name: t.ten, qty: t.sl || 1, price: t.gia })) };
      In.printAddonReceipt(donIn(d), bs);
      In.printAddonLabel(donIn(d), bs);
      if (x.method === 'TIỀN MẶT') P.openCashDrawerIfConnected();
    }
    return r;
  };

  // ── Máy quét (app Android gọi ngược vào trang chính) ──
  window.__androidScanResult = function (res) {
    const p = res && In && In._scanPending[res.id];
    if (!p) return;
    delete In._scanPending[res.id];
    clearTimeout(p.timer);
    p.resolve({ ok: !!res.ok, code: res.code || '', format: res.format || '', error: res.error || '' });
  };
  window.quetThu = async function () {
    const o = $('quet-kq'); if (!o || !In) return;
    if (!In.posScanAvailable()) { o.innerHTML = `<div class="quet-kq loi"><b>Không tìm thấy máy quét.</b>${app() ? 'App đang cài là bản cũ — cài lại bản mới.' : 'Đang mở bằng trình duyệt thường, không phải app của quán.'}</div>`; return; }
    o.innerHTML = '<div class="quet-kq">Đang mở máy quét…</div>';
    const r = await In.posScan();
    if (!$('quet-kq')) return;
    $('quet-kq').innerHTML = r.ok ? `<div class="quet-kq duoc"><b>Quét được!</b>Mã: <b>${esc(String(r.code))}</b><br>Loại mã: ${esc(String(r.format || '—'))}</div>`
      : `<div class="quet-kq ${r.error === 'cancelled' ? '' : 'loi'}">${esc(r.error === 'cancelled' ? 'Đã huỷ — máy quét hoạt động bình thường.' : In.posScanErrorText(r.error))}</div>`;
  };

  // ── Khởi động ──
  const taoDonTruoc = window.taoDon;
  window.taoDon = function (...a) {
    const chup = N.bat ? N.dongBill(gio) : null;             // giỏ còn nguyên: giữ đá của từng ly cho tem
    const d = taoDonTruoc.apply(this, a);
    if (chup) d.dong = chup;
    if (P) sauBan(d); else if (N.bat) toast('Máy in chưa sẵn sàng — bill ' + d.bill + ' chưa in');
    return d;
  };
  (async function cho() {
    if (N.canGan) return;
    if (!N.bat || !window.PosGoc) return void setTimeout(cho, 100);
    await new Promise((ok, loi) => { const t = document.createElement('script'); t.src = new URL('pos_in_goc.v1.js', GOC).href; t.onload = ok; t.onerror = loi; document.head.append(t); });
    In = window.PosIn({ fstore: N.st, db: N.db, vnDate: window.PosGoc.vnDate, toast: bao, firebase: window.firebase, UnitEngine: window.UnitEngine,
      quan: N.quan, doi, posDateKey: () => window.PosGoc.vnDate().toISOString().split('T')[0],
      nguoiTrongCa: () => (typeof CIN !== 'undefined' ? CIN.map(c => c.ten).filter(Boolean) : []) });
    const moQuet = In.posScan;
    In.posScan = () => { soLuot++; return moQuet(); };
    P = In.POSPrinter; T = In.POSTemPrinter; N.in = In; theoDoiTem();
    IN.tem.ds = []; IN.tem.chon = null;
    In.syncPrinterLayoutFromCloud();
    if (app()) { P.tryReconnectBluetoothAppSilently().then(doi); In.temEnsureConnected().catch(() => {}); In.startTemConnectionWatchdog(); }
    else P.tryReconnectSilently().then(doi);
    doi();
  })().catch(e => { console.error('[máy in]', e); toast('Không nạp được phần máy in'); });
})();
