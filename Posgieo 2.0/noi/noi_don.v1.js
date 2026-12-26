// Lịch sử đơn, doanh thu và số bill của vỏ ↔ đơn thật (orders_gieogieo/{năm}/{tháng}/{ngày}, billCounters cùng dạng).
// Không có ?kho=emu thì file này không làm gì.
(function () {
  'use strict';
  const q = new URLSearchParams(location.search), N = window.NoiKho;
  if (!N || q.get('kho') !== 'emu') return;
  const sach = s => String(s == null ? '' : s).replace(/[<>"'`&\\]/g, '');
  const so = v => Number(v) || 0, hai = n => String(n).padStart(2, '0');
  const khoa = ts => vnDate((ts || Date.now()) + 7 * 3600000).toISOString().slice(0, 10);   // ngày theo giờ VN
  const duong = k => k.replace(/-/g, '/');
  const DA = { chung: 'c', rieng: 'r', khong: 'k' };
  DON = [];                              // bỏ đơn ví dụ

  // ── Số bill: giữ trước một số từ bộ đếm chung để bấm là có ngay, tải lại không trùng ──
  const LUU = 'gg_so_bill';
  let bo = {};
  try { bo = JSON.parse(localStorage.getItem(LUU)) || {}; } catch (e) { bo = {}; }
  const ghiNho = () => { try { localStorage.setItem(LUU, JSON.stringify(bo)); } catch (e) {} };
  const dangGiu = new Set();
  function giuSo(k) {
    const x = bo[k] || (bo[k] = { cuoi: 0, giu: 0 });
    if (!N.db || x.giu > x.cuoi || dangGiu.has(k)) return;
    dangGiu.add(k);
    N.db.ref('billCounters_gieogieo/' + duong(k)).transaction(c => Math.max(so(c), x.cuoi) + 1)
      .then(r => { x.giu = so(r.snapshot.val()); ghiNho(); })
      .catch(e => console.warn('[bill] chưa giữ được số', e))
      .finally(() => dangGiu.delete(k));
  }
  window.maBill = (n, ts) => {
    const k = khoa(ts), x = bo[k] || (bo[k] = { cuoi: 0, giu: 0 });
    x.cuoi = x.giu > x.cuoi ? x.giu : x.cuoi + 1;        // mất mạng chưa giữ được số thì đếm tiếp trên máy
    ghiNho(); giuSo(k);
    const [y, m, d] = k.split('-');
    return '#' + hai(x.cuoi) + '-' + d + '.' + m + '.' + y.slice(2);
  };
  const veTTGoc = window.veTT;
  window.veTT = function (...a) { if (BS.on && BS.ngay) giuSo(khoa(BS.ngay)); return veTTGoc.apply(this, a); };

  // ── Đơn từ máy chủ → dạng của vỏ ────────────────────────────────────────
  function don(khoaRT, o) {
    const id = (/(?:^|_)(s\d+_[a-z0-9]+)$/.exec(khoaRT) || [])[1] || khoaRT;   // giữ cả phần phân biệt máy — trùng mili giây không lẫn đơn
    const ts = Date.parse(o.createdAt) || so(o.luc) || Date.now();
    // Vỏ để riêng phần bổ sung (addons), còn đơn trên máy chủ gộp vào dòng món và tổng như POS đang chạy → tách ra khi đọc.
    const dsTop = ts => (ts || []).map(t => ({ ten: sach(t.name), gia: so(t.price), sl: so(t.qty) || 1, mien: !so(t.price) }));
    const items = (o.itemsArray || []).map(c => ({ ten: sach(c.name), size: sach(c.size), gia: so(c.price), sl: so(c.qty), da: DA[c.ice] || 'c',
      tops: dsTop((c.toppings || []).filter(t => !t.addon)) }));
    const addons = Object.values(o.addons || {}).map(x => ({ seq: so(x.seq), tongLy: so(x.totalCups), ten: sach(x.itemName), size: sach(x.itemSize),
      tops: dsTop(x.toppings), amount: so(x.amount), method: sach(x.method), at: Date.parse(x.at) || 0, cashGiven: so(x.cashGiven), change: so(x.cashChange) }));
    const daThem = addons.reduce((t, x) => t + x.amount, 0);
    const groups = o.splitGroups && o.splitGroups.map(g => ({ method: sach(g.method), total: so(g.total), ck: sach(g.bankOrderId), nguoi: sach(g.bankConfirmedBy),
      cashGiven: so(g.cashGiven), change: so(g.cashChange), items: (g.items || []).map(x => ({ seq: so(x.seq), ten: sach(x.name), size: sach(x.size), gia: so(x.price), sl: 1, da: 'c', tops: [] })) }));
    const [dd, mm, yy] = String(o.date || '').split('/');
    return { id, khoaRT, ts, created: ts, phone: sach(o.phone), items, app: !!o.isAppSale, ...(o.appFeePct != null ? { phiApp: Number(o.appFeePct) } : {}), ship: !!o.isShip, method: sach(o.method), total: so(o.total) - daThem,
      bill: sach(o.billCode), cashGiven: so(o.cashGiven), change: so(o.cashChange), ck: sach(o.bankOrderId),
      ckThuCong: o.bankConfirmMethod === 'manual_staff', ckNguoi: sach(o.bankConfirmedBy), addons,
      tenKhach: sach(o.customerName), giam: so(o.discountAmt), voucher: sach(o.voucherUsed),
      ...(groups ? { groups } : {}), ...(o.backfilled ? { bs: { ngay: vnDate(+yy, +mm - 1, +dd, 12).getTime(), tien: o.backfillCashTiming, tru: o.backfillMode === 'before_close' ? 'before' : 'after' } } : {}) };
  }
  const conHieuLuc = v => Object.entries(v || {}).filter(([, o]) => o && o.trangThai !== 'huy' && !o.boSungCua);   // lượt trừ kho bổ sung không phải bill

  const ngayDon = {};                    // ngày → đơn (hôm nay nghe trực tiếp, hôm qua đọc một lần)
  // Đơn có bổ sung: khớp lại kho (làm nốt phần dở sau khi đóng app, hoàn khi đơn bị huỷ ở máy khác). Lỗi thì lần đọc sau làm lại.
  const daKhop = new Set();
  function khopKho(k, v) {
    for (const [key, o] of Object.entries(v || {})) {
      if (!o || !o.addons || !N.bat) continue;
      const dau = k + '/' + key + '/' + Object.keys(o.addons).length + '/' + (o.trangThai || '');
      if (daKhop.has(dau)) continue;
      daKhop.add(dau);
      N.khopBoSung('orders_gieogieo/' + duong(k) + '/' + key).catch(e => { daKhop.delete(dau); console.warn('[bổ sung] chưa khớp được kho', e.message); });
    }
  }
  function gopDon(k, v) {
    khopKho(k, v);
    ngayDon[k] = conHieuLuc(v).map(([key, o]) => {
      const d = don(key, o);
      if (o.gui) N.nhoBill(d.id, 'orders_gieogieo/' + duong(k) + '/' + key, o.gui);
      return d;
    });
    const tuMay = Object.values(ngayDon).flat(), co = new Set(tuMay.map(d => d.id));
    // Đơn vừa bấm mà máy chủ chưa trả về (còn trong hộp chờ) vẫn phải thấy trong lịch sử.
    DON = tuMay.concat(DON.filter(d => !d.khoaRT && !co.has(d.id))).sort((a, b) => b.ts - a.ts);
    // Màn đang ẩn thì không vẽ: moHi, nút «Về lịch sử» và moDe đều tự vẽ lại lúc mở.
    const hien = id => !$(id).classList.contains('an');
    if (hien('m-hi')) veHi();
    if (hien('m-de') && deId && donOf(deId)) veDe();
  }
  let ngheNgay = '', ngheRef = null;
  function ngheHomNay() {
    const k = khoa();
    if (k === ngheNgay) return;
    if (ngheRef) ngheRef.off('value');
    for (const x of Object.keys(ngayDon)) delete ngayDon[x];
    ngheNgay = k;
    const qua = khoa(Date.now() - 86400000);
    N.db.ref('orders_gieogieo/' + duong(qua)).once('value').then(s => gopDon(qua, s.val()));
    ngheRef = N.db.ref('orders_gieogieo/' + duong(k));
    ngheRef.on('value', s => gopDon(k, s.val()), e => toast('Không tải được đơn: ' + esc(e.message)));
    giuSo(k);
  }
  // Lịch sử tra được cả tuần này (từ thứ Hai) như POS đang chạy; đơn cũ vẫn phải gõ đúng mã bill hoặc đủ số điện thoại.
  const moHiGoc = window.moHi;
  window.moHi = function () {
    moHiGoc();
    if (!N.bat) return;
    const thu = (vnDate(Date.now() + 7 * 3600000).getUTCDay() + 6) % 7;          // 0 = thứ Hai
    for (let i = 2; i <= thu; i++) {                                               // hôm nay và hôm qua đã nghe sẵn
      const k = khoa(Date.now() - i * 86400000);
      if (!ngayDon[k]) N.db.ref('orders_gieogieo/' + duong(k)).once('value').then(s => gopDon(k, s.val())).catch(e => toast('Không tải được đơn cũ: ' + esc(e.message)));
    }
  };

  // Bổ sung topping: ghi lên đơn XONG mới báo «đã bổ sung» và in.
  let dangBs = false;
  const addonGoc = window.xongAddon;
  window.xongAddon = async function (...args) {
    if (dangBs || !addonConHan()) return;
    const d = donOf(deId), ds = lyCuaDon(d), c = ds[AD.ly], t = tienAddon();
    if (!c || !(t > 0)) return;
    if (!N.bat || !N.billCua(d.id)) return toast('Đơn chưa gửi lên máy chủ — chờ giây lát rồi thêm');
    const tienMat = AD.ht === 'TIỀN MẶT';
    if (tienMat && !duocBan()) return;                   // ngày vừa đóng: chưa thu tiền thì không nhận thêm
    const bs = { at: vnDate().toISOString(), staff: (typeof CA !== 'undefined' && CA.giuKet) || '', itemName: c.it.ten, itemSize: c.it.size,
      seq: AD.ly + 1, totalCups: ds.length, amount: t, method: AD.ht, cashGiven: tienMat ? AD.dua : t, cashChange: tienMat ? AD.dua - t : 0,
      toppings: TOP.filter(tp => AD.tops[tp.id]).map(tp => ({ id: tp.id, name: tp.ten, qty: AD.tops[tp.id], price: tp.gia })) };
    dangBs = true;
    try { await N.boSungBill(d, AD.ly, bs); }
    catch (e) { return toast(e.chuaRo ? e.message : 'Chưa lưu được, chưa thu tiền — ' + e.message); }
    finally { dangBs = false; }
    if (!tienMat && !BS.on && (N.daDong || CA.tt === 'dong')) N.tienSauDong(d, bs);   // tiền đã về sau khi chốt: ghi để đối soát
    const moi = donOf(d.id);             // máy chủ có thể đã trả bản mới — bỏ khoản này để vỏ tự thêm một lần
    if (moi) moi.addons = moi.addons.filter(x => x.at !== Date.parse(bs.at));
    return addonGoc.apply(this, args);
  };

  // ── Doanh thu: cộng từ đơn thật, đọc theo tháng khi cần ─────────────────
  let thang = {};                        // 'yyyy-mm' → { ngày: tổng }
  function congNgay(ds) {
    const o = { tong: 0, tm: 0, ck: 0, ship: 0, mon: {} };
    for (const [, b] of ds) {
      // Tổng bill gồm cả phần bổ sung; mỗi lần bổ sung có cách thu riêng.
      const them = Object.values(b.addons || {}), tienThem = them.reduce((a, x) => a + so(x.amount), 0);
      const phan = b.splitGroups || [{ method: b.method, total: so(b.total) - tienThem }];
      for (const g of phan.concat(them.map(x => ({ method: x.method, total: x.amount })))) { o.tong += so(g.total); o[g.method === 'TIỀN MẶT' ? 'tm' : 'ck'] += so(g.total); }
      if (b.isShip) o.ship++;
      // Doanh thu theo món: chia tiền thật thu (sau giảm) theo giá gốc từng dòng để cộng lại đúng bằng tổng ngày.
      const giaTop = (c, addon) => (c.toppings || []).filter(t => !!t.addon === addon).reduce((a, t) => a + so(t.price) * (so(t.qty) || 1), 0);
      const dong = (b.itemsArray || []).map(c => ({ c, goc: (so(c.price) + giaTop(c, false)) * so(c.qty) }));
      const gocTong = dong.reduce((a, x) => a + x.goc, 0), thuGoc = phan.reduce((a, g) => a + so(g.total), 0);
      let con = thuGoc;
      for (const x of dong) { x.tien = gocTong ? Math.round(x.goc * thuGoc / gocTong) : 0; con -= x.tien; }
      if (con && gocTong) dong.reduce((a, x) => (x.goc > a.goc ? x : a)).tien += con;       // phần lẻ làm tròn
      for (const { c, tien } of dong) {
        const x = o.mon[sach(c.name)] || (o.mon[sach(c.name)] = { sl: 0, tien: 0 });
        x.sl += so(c.qty); x.tien += tien + giaTop(c, true) * so(c.qty);
      }
    }
    return o;
  }
  const RONG = { tong: 0, tm: 0, ck: 0, ship: 0, mon: {} };
  const cua = k => (thang[k.slice(0, 7)] || {})[k] || RONG;
  async function napThang(ds) {
    const can = [...new Set(ds.filter(k => k <= khoa()).map(k => k.slice(0, 7)))].filter(m => !thang[m]);
    await Promise.all(can.map(async m => {
      const v = (await N.db.ref('orders_gieogieo/' + duong(m)).once('value')).val() || {};
      thang[m] = Object.fromEntries(Object.entries(v).map(([d, b]) => [m + '-' + d, congNgay(conHieuLuc(b))]));
    }));
    return can.length > 0;
  }
  window.soNgay = k => { const o = cua(k); return { tong: o.tong, tm: o.tm, ck: o.ck }; };
  const lui = n => khoa(Date.now() - n * 86400000);
  function veShip() {
    const nay = vnDate(), thu = (nay.getDay() + 6) % 7;
    const dem = ds => ds.reduce((a, k) => a + cua(k).ship, 0);
    const tuan = Array.from({ length: thu + 1 }, (_, i) => lui(i)), thg = Array.from({ length: nay.getDate() }, (_, i) => lui(i));
    $('rv-ship').innerHTML = `<div class="the-t"><b>Đơn ship</b></div><div class="so-4">${[['Hôm nay', [lui(0)]], ['Hôm qua', [lui(1)]], ['Tuần này', tuan], ['Tháng này', thg]]
      .map(([n, ds]) => `<div><small>${n}</small><b>${dem(ds)}</b><em>đơn</em></div>`).join('')}</div>`;
  }
  const veRvGoc = window.veRv;
  window.veRv = function () {
    const ve = () => { veRvGoc(); veShip(); };
    ve();
    napThang([...khoangRv().ds, lui(0), lui(1), lui(7), lui(vnDate().getDate() - 1)])
      .then(moi => moi && ve()).catch(e => toast('Không tải được doanh thu: ' + esc(e.message)));
  };
  const moRvGoc = window.moRv;
  window.moRv = function () { thang = {}; moRvGoc(); };     // mở lại là đọc số mới
  window.veRvm = function () {
    veTab('rvm-tab', rvmTab, 'chonRvmTab');
    const n = vnDate(), dau = rvmTab === 'today' ? vnDate() : rvmTab === 'week' ? vnDate(n.getFullYear(), n.getMonth(), n.getDate() - (n.getDay() + 6) % 7)
      : rvmTab === 'month' ? vnDate(n.getFullYear(), n.getMonth(), 1) : vnDate(n.getFullYear(), 0, 1);
    const ds = rvLoc && rvmTab === 'today' ? dayNgay(vnDate(rvLoc[0]), vnDate(rvLoc[1])) : dayNgay(dau, n);
    const ve = () => {
      const g = {};
      for (const k of ds) for (const [ten, x] of Object.entries(cua(k).mon)) { const y = g[ten] || (g[ten] = { sl: 0, tien: 0 }); y.sl += x.sl; y.tien += x.tien; }
      const xep = Object.entries(g).sort((a, b) => b[1].tien - a[1].tien), max = xep.length ? xep[0][1].tien || 1 : 1;
      $('rvm-ds').innerHTML = xep.length ? `<div class="the-t"><b>Doanh thu theo món</b><small>${xep.length} món</small></div>` + xep.map(([ten, x], i) => `<div class="hang"><span class="stt ${i < 3 ? 'top' : ''}">${i + 1}</span><span class="chu"><b>${esc(ten)}</b><small>${x.sl} ly</small><div class="thanh"><i style="width:${x.tien / max * 100}%;animation-delay:${i * 30}ms"></i></div></span><span class="tien">${fmt(x.tien)}</span></div>`).join('')
        : '<div class="trong">Chưa có đơn trong khoảng này.</div>';
    };
    ve();
    napThang(ds).then(moi => moi && ve()).catch(e => toast('Không tải được doanh thu: ' + esc(e.message)));
  };

  N.sanSang.then(() => {
    ngheHomNay();
    setInterval(ngheHomNay, 60000);
    N.donSanSang = true;
  }).catch(() => {});
})();
