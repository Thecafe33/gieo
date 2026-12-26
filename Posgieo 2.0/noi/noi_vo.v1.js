// Gắn lớp nối vào màn bán của vỏ POS: BỌC các hàm sẵn có, không đổi giao diện, không đổi luồng.
// Không có ?kho=emu thì file này không làm gì — vỏ chạy dữ liệu giả như cũ.
(function () {
  'use strict';
  const q = new URLSearchParams(location.search), N = window.NoiKho, GOC = document.currentScript.src;
  if (!N || q.get('kho') !== 'emu') return;
  const bao = m => toast(esc(String(m)));
  N.thongBao = bao;
  const moManGoc = window.moMan;                           // mở màn Kho: tồn hiển thị tính cả số đã bán
  window.moMan = function (id, ...a) { if (id === 'm-kho') N.tonMoi(); return moManGoc.call(this, id, ...a); };
  const nguoi = () => (typeof CA !== 'undefined' && CA.giuKet) || '';

  // Bán: bill phải nằm chắc trên máy (engine3 ghi IndexedDB) XONG mới xoá giỏ và báo thành công.
  // taoDon() là chỗ duy nhất vỏ tạo đơn (tiền mặt, chuyển khoản, tính riêng) → dựng đơn, lưu, rồi mới cho vỏ chạy tiếp.
  const taoDonGoc = window.taoDon;
  let sanSang = null;                                       // đơn đã lưu, chờ vỏ dựng popup «xong»
  window.taoDon = function (...a) {
    if (!sanSang) return taoDonGoc.apply(this, a);
    const d = sanSang; sanSang = null;
    if (!DON.some(x => x.id === d.id)) DON.unshift(d);
    return d;
  };
  const che = document.createElement('div');                // đang lưu: chặn chạm (không đổi giỏ giữa chừng)
  che.style.cssText = 'position:fixed;inset:0;z-index:65;display:none';
  document.body.append(che);
  let dangLuu = false;
  // ── Tiền đã thu mà bill chưa lưu: nhớ trên máy tới khi lưu xong ──
  // Tính riêng đang thu dở, chuyển khoản đã về — tắt app mở lại vẫn còn, không thu lại.
  const KHOA_DO = 'gg_thu_dang_do';
  const docDo = () => { try { return JSON.parse(localStorage.getItem(KHOA_DO)); } catch (e) { return null; } };
  // Kho thứ hai trên máy: hết chỗ ở localStorage (dùng chung với app khác cùng trang) vẫn còn chỗ ở đây.
  const idb = viec => new Promise((ok, hong) => {
    if (typeof indexedDB === 'undefined') return hong(new Error('không có IndexedDB'));
    const mo = indexedDB.open('gg_thu_do', 1);
    mo.onupgradeneeded = () => mo.result.createObjectStore('r');
    mo.onerror = () => hong(mo.error);
    mo.onsuccess = () => {
      const t = mo.result.transaction('r', 'readwrite'), q = viec(t.objectStore('r'));
      t.oncomplete = () => { ok(q.result); mo.result.close(); };
      t.onerror = t.onabort = () => { hong(t.error); mo.result.close(); };
    };
  });
  let doNay = null;                                           // bản đang giữ trong bộ nhớ
  // Trả về lời hứa: bản ghi đã nằm chắc trên máy hay chưa.
  function ghiDo(r) {
    r.moi = Date.now(); doNay = r;
    let ok = false;
    try { localStorage.setItem(KHOA_DO, JSON.stringify(r)); ok = true; } catch (e) { console.warn('[thu dở] không nhớ được', e); }
    const kia = idb(k => k.put(JSON.parse(JSON.stringify(r)), 'r')).then(() => true, () => false);
    return ok ? Promise.resolve(true) : kia;
  }
  const xoaDo = () => { doNay = null; try { localStorage.removeItem(KHOA_DO); } catch (e) {} idb(k => k.delete('r')).catch(() => {}); };
  // Đọc ngay khi mở app: chỉ phần dở của lần chạy TRƯỚC mới khôi phục, không đụng đơn đang lưu.
  const lsLucMo = docDo();
  // Phần dở của quán khác (máy đổi quán): cất ngăn riêng theo quán, về lại quán đó mới khôi phục.
  const ngan = quan => KHOA_DO + '__' + quan;
  let coNgan = false;
  try { coNgan = Object.keys(localStorage).some(k => k.startsWith(ngan(''))); } catch (e) {}
  let treoLucMo = lsLucMo || coNgan;
  const docLucMo = idb(k => k.get('r')).catch(() => null).then(x => {
    const r = x && (!lsLucMo || (x.moi || 0) > (lsLucMo.moi || 0)) ? x : lsLucMo;
    treoLucMo = r || coNgan; return r;
  });
  async function dungQuan(r) {
    const nay = N.quan.storeId;
    if (r && r.quan && r.quan !== nay) {
      let ok = false;
      try { localStorage.setItem(ngan(r.quan), JSON.stringify(r)); ok = true; } catch (e) { console.warn('[thu dở] không cất được', e); }
      ok = await idb(k => k.put(JSON.parse(JSON.stringify(r)), ngan(r.quan))).then(() => true, () => ok);
      if (!ok) return null;                                   // không cất được: để nguyên chỗ cũ
      xoaDo(); r = null;
    }
    if (r) return r;
    try { r = JSON.parse(localStorage.getItem(ngan(nay))); } catch (e) {}
    r = r || await idb(k => k.get(ngan(nay))).catch(() => null);
    if (r && await ghiDo(r)) { try { localStorage.removeItem(ngan(nay)); } catch (e) {} idb(k => k.delete(ngan(nay))).catch(() => {}); }
    return r || null;
  }
  const ngauNhien = n => Math.random().toString(36).slice(2, 2 + n).padEnd(n, '0');
  function nhoDo(cach, thua, ck) {
    const truoc = doNay || docDo();   // dùng lại mã đơn CHỈ khi đúng lần thu đó — mượn mã của đơn khác là đơn mới bị coi như đã lưu
    const cu = truoc && truoc.cach === cach && (cach === 'Tách bill' || (truoc.ck && ck && truoc.ck.ma === ck.ma)) ? truoc : null;
    const tach = cach === 'Tách bill' ? { ds: tachDs.map(c => ({ id: c.id, k: c.l.k, gia: c.gia })),
      tang: tachTang.map(c => ({ id: c.id, k: c.l.k })), da: tachDa, lan: tachLan } : null;
    // maGD + gui = định danh lần gửi: gửi lại y hệt thì máy chủ nhận ra là cùng một bill. at / bill: giờ và số bill của lần gửi đầu.
    const r = { quan: N.quan && N.quan.storeId, luc: (cu && cu.luc) || Date.now(), maGD: cu ? cu.maGD : 's' + Date.now() + '_' + ngauNhien(4),
      gui: cu ? cu.gui : ngauNhien(10), at: cu && cu.at, bill: cu && cu.bill, cach, thua, ck, gio, khach, app, bs: { ...BS }, tach,
      tong: cu && cu.tong != null ? cu.tong : tongCuoi(), km: N.kmCfg && N.kmCfg(), san: N.sanCfg && N.sanCfg() };   // số đã thu + luật khuyến mãi lúc thu
    return { r, chac: ghiDo(r) };
  }
  // Biên nhận ngân hàng chỉ dọn khi phần thu đã nằm chắc trên máy.
  const boBienNhan = ma => { if (ma && N.bat) N.db.ref('bank_confirmations/' + ma).remove().catch(e => console.warn('[bank] không xoá được ' + ma, e)); };
  // Việc cần Quản lý đối chiếu (nhân viên không thấy): hiện ở Quản lý ▸ Xử lý.
  const baoDoiChieu = (id, title, message) => {
    try {
      N.st.collection('alerts_gieogieo').doc(id).set({ type: 'quay_doi_chieu', severity: 'warning', status: 'new', title, message,
        createdAt: new Date().toISOString() }, { merge: true }).catch(e => console.warn('[đối chiếu] chưa báo được', e));
    } catch (e) { console.warn('[đối chiếu] chưa báo được', e); }
  };
  N.baoDoiChieu = baoDoiChieu;
  const thuTachGoc = window.thuTach;
  window.thuTach = function (ids, pt, ck) {
    thuTachGoc.call(this, ids, pt, ck);
    const { r, chac } = nhoDo('Tách bill', 0);
    chac.then(ok => {
      if (!ck) return;
      if (ok) return boBienNhan(ck.ma);
      // Không nhớ được: GIỮ biên nhận, báo Quản lý, thử nhớ lại cho tới khi được.
      baoDoiChieu('thu_do_' + r.maGD, 'Máy bán không lưu được phần đã thu', `Đã nhận chuyển khoản ${ck.ma}, bill chưa lưu. Không để khách chuyển lại.`);
      const lai = () => setTimeout(() => { if (doNay && doNay.maGD === r.maGD) ghiDo(doNay).then(xong => (xong ? boBienNhan(ck.ma) : lai())); }, 3000);
      lai();
    });
  };
  window.boTachDo = xoaDo;
  async function khoiPhuc() {
    const r = await dungQuan(await docLucMo);
    if (!r || !(r.gio || []).length) { treoLucMo = null; return; }
    // Đã lưu được rồi (tắt app đúng lúc vừa lưu) thì thôi. Không hỏi được cũng không sao: gửi lại đúng mã lần trước.
    const daLuu = await N.daLuu(r.maGD, r.bs && r.bs.on ? r.bs.ngay : r.at || r.luc).catch(() => false);
    treoLucMo = null;
    if (daLuu) return xoaDo();
    doNay = r; if (N.giuKm) N.giuKm(r.km, r.san);
    gio = r.gio; khach = r.khach; app = r.app; Object.assign(BS, r.bs);
    if (r.tach) {
      const dong = c => ({ ...c, l: gio.find(l => l.k === c.k) || gio[0] });
      tachDs = r.tach.ds.map(dong); tachTang = r.tach.tang.map(dong); tachDa = r.tach.da; tachLan = r.tach.lan; tachChon = {};
    }
    veBan();                                              // đang tính riêng thì vỏ tự giữ ở màn tính riêng
    if (!r.tach || tachDs.every(c => tachDa[c.id])) await window.xongDon(r.cach, r.thua, r.ck);
  }
  const choKhoiPhuc = setInterval(() => {
    if (!N.bat || !N.caSanSang || !N.menuSanSang) return;
    clearInterval(choKhoiPhuc);
    khoiPhuc().catch(e => console.warn('[thu dở] chưa khôi phục được', e));
  }, 300);

  const xongDonGoc = window.xongDon;
  window.xongDon = async function (cach, thua, ck) {
    if (dangLuu) return false;
    const nho = cach === 'Chuyển khoản' || cach === 'Tách bill' ? nhoDo(cach, thua, ck) : null;   // tiền đã thu: nhớ trước khi làm gì tiếp
    const treo = nho && nho.r;
    if (!N.bat) { bao('Kho chưa nối — chưa thu được bill, giỏ còn nguyên'); return false; }
    if (N.quanNgung) { bao('Cửa hàng này đã ngừng hoạt động — không bán được'); return false; }
    if (!treo && N.sietQua && N.sietQua()) { veTT(); moMan('m-tt'); return false; }   // tiền đã về thì luôn lưu, không xét lại quà
    // Như confirmPay của POS: xét lại cổng bán lúc LƯU. Tiền đã về (chuyển khoản, tính riêng) thì vẫn phải lưu.
    const khoaBan = !BS.on && lyDoChan();
    if (khoaBan && cach === 'Tiền mặt') { duocBan(); return false; }
    const chup = JSON.parse(JSON.stringify(gio)), ten = khach ? khach.ten : '';
    const d = taoDonGoc.call(this, cach, thua, ck);
    DON.splice(DON.indexOf(d), 1);                            // chưa lưu thì chưa vào lịch sử
    if (cach === 'Chuyển khoản' && treo) d.total = treo.tong;   // bill ghi đúng số khách đã chuyển
    d.tenKhach = ten; d.giam = tamTinh() - (cach === 'Tách bill' ? tongCuoi() : d.total);   // bán qua App + giảm theo số ly
    if (treo) {                                               // lưu lại sau khi tắt app vẫn đúng một bill
      if (!treo.at) { treo.at = d.ts; treo.bill = d.bill; }
      d.maGD = treo.maGD; d.guiGD = treo.gui; d.ts = d.created = treo.at; d.bill = treo.bill || d.bill;
    }
    if (cach === 'Tách bill') { d.total = (d.groups || []).reduce((a, g) => a + g.total, 0) || d.total; }
    if (khoaBan && (N.daDong || CA.tt === 'dong')) {          // ngày đã chốt: ghi dạng bổ sung sau kết ca để đối soát
      d.bs = { ngay: Date.now(), tru: 'after', tien: 'after_close' };
      bao('Ngày đã đóng — bill lưu dạng bổ sung để đối soát, không bảo khách trả lại');
    }
    const daNhanCK = !!d.ck || !!(d.groups || []).some(g => g.ck);
    const daThu = daNhanCK || cach === 'Tách bill';           // tiền đã cầm: không cho bỏ, chỉ thử lại
    let kq;
    dangLuu = true; che.style.display = '';
    try {
      if (treo) await ghiDo(treo);                            // định danh lần gửi phải nằm trên máy TRƯỚC khi gửi
      for (;;) {
        try { kq = await N.banHang(d, chup, nguoi()); break; }
        catch (e) {
          che.style.display = 'none';
          console.error('[bán] chưa lưu được', e);
          const phu = (daNhanCK ? 'ĐÃ nhận chuyển khoản — không bảo khách chuyển lại. ' : 'Giỏ còn nguyên. ') + e.message;
          const lai = N.hoiLai ? await N.hoiLai('Chưa lưu được bill', phu, 'Thử lại') : window.confirm('Chưa lưu được bill. ' + phu);
          if (!lai && !daThu) return false;
          che.style.display = '';
        }
      }
    } finally { dangLuu = false; che.style.display = 'none'; }
    if (treo) xoaDo();
    boBienNhan(d.ck); (d.groups || []).forEach(g => boBienNhan(g.ck));
    sanSang = d;
    if (N.goiYXong) N.goiYXong(kq.don, kq.path.split('/').pop());
    xongDonGoc.call(this, cach, thua, ck);
    sauBan(d, kq, chup).catch(e => bao('Tem của bill ' + d.bill + ' chưa ghi: ' + e.message));
    return true;
  };

  // Bổ sung bill thiếu: ngày = ngày GẦN NHẤT đã kết ca hẳn trong 14 ngày (cả hôm nay), như POS đang chạy.
  const khoaNg = t => { const d = vnDate(t), p = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };
  async function ngayDaKet() {
    const id = firebase.firestore.FieldPath.documentId();
    const s = await N.st.collection('daily_closings_gieogieo').where(id, '>=', khoaNg(Date.now() - 14 * 86400000)).where(id, '<=', khoaNg(Date.now())).get();
    return s.docs.filter(d => d.data().status === 'closed').map(d => d.id).sort().pop() || null;
  }
  // Ngày đã đóng / chưa mở ca thì không mở bước thu tiền; tính riêng đã thu một phần thì cho thu nốt.
  for (const [ten, duoc] of [['chonPT', () => false], ['traTach', () => tachLan.length > 0]]) {
    const goc = window[ten];
    window[ten] = function (...a) {
      if (treoLucMo) return toast('Chờ giây lát rồi bấm lại');   // chưa mở lại xong phần thu dở: chưa thu thêm
      if (!duoc() && !duocBan()) return; return goc.apply(this, a);
    };
  }
  // Phần thu dở chưa mở lại xong thì chưa nhận món mới — giỏ cũ sắp về sẽ đè mất món vừa bấm.
  for (const ten of ['moSize', 'themMon']) {
    const goc = window[ten];
    window[ten] = function (...a) { return treoLucMo ? toast('Chờ giây lát rồi bấm lại') : goc.apply(this, a); };
  }
  window.moBs = function () {
    hoiPin('Bổ sung bill thiếu', 'Chỉ dùng khi ca đã kết mà phát hiện thiếu 1 bill. Nhập mã để tiếp tục.', MA_QL, async () => {
      toast('Đang tìm ngày gần nhất đã kết ca…');
      let k;
      try { if (!N.bat) throw new Error('kho chưa nối'); k = await ngayDaKet(); }
      catch (e) { return bao('Không tìm được ngày đã kết ca: ' + e.message); }
      if (!k) return toast('Chưa có ngày nào kết ca trong 14 ngày để bổ sung bill');
      BS.ngay = vnDate(k + 'T12:00:00').getTime();
      $('bs1-tieu').textContent = 'Bổ sung bill cho ngày ' + dmy(BS.ngay); moLop('o-bs1');
    });
  };

  // ── Thành viên · tem (nhánh `customers` dùng chung — giữ nguyên cấu trúc) ──
  // Tích tem / trừ ly đổi chạy ĐÚNG hàm của POS đang chạy (pos_tem_goc.v1.js): tối đa 2 tem / ngày, khoá theo mã bill.
  let Tem = null;
  const thanhKhach = d => {
    const tem = d.stamp_count || 0, mien = d.free_drink_available || 0, nay = Tem.loyaltyTodayStr();
    return { ten: d.nickname || d.name || 'Khách hàng', tem, mienPhi: mien + Math.floor(tem / 6),
      homNay: d.last_stamp_date === nay ? d.stamps_today || 0 : 0,
      tran: mien > 0 ? Tem._freeCapsSynced(d.free_drink_caps, mien)[0] : Tem._capOfSixStamps(Tem._stampPricesSynced(d.stamp_prices, tem).slice(0, 6)) };
  };
  async function docKhach(so) {
    const s = await N.st.collection('customers').doc(so).get();
    if (s.exists) { KHACH[so] = thanhKhach(s.data()); if (N.nhoKhach) N.nhoKhach(so, s.data()); } else delete KHACH[so];
    return KHACH[so];
  }
  // [GIẢM-ĐỌC] Danh sách gợi ý SĐT lấy như POS đang chạy (máy → 1 tài liệu dùng chung → cả bảng, mỗi ngày một lần).
  // Dòng gợi ý chỉ có tên + số (`nhe`); tem đọc khi số đó hiện ra, đủ 10 số thì đọc thẳng hồ sơ như cũ.
  async function napKhach() {
    for (const k of Object.keys(KHACH)) delete KHACH[k];      // bỏ khách mẫu của vỏ
    for (const c of await Tem.napGoiY()) {
      const so = String(c.id);
      if (/^0\d{9}$/.test(so) && !KHACH[so]) KHACH[so] = { ten: c.nickname || c.name || 'Khách hàng', tem: '…', mienPhi: 0, homNay: 0, nhe: true };
    }
  }
  async function sauBan(d, kq, chup) {
    const billId = kq.path.split('/').pop(), dong = kq.dong, ly = chup.find(l => l.tang === 'tem' && l.sdtTem);
    if (d.phone) {
      if (dong.some(c => c.isFree === true)) bao('Bill có ly tặng (mua X tặng Y) — không tích tem cho bill này');
      else await Tem.loyaltyProcessAfterPay(d.phone, d.total, dong.reduce((a, c) => a + (c._vKey ? 0 : c.qty), 0), billId, Tem.stampCupPricesOf(dong));
    }
    if (ly) await Tem.doiLyTang(ly.sdtTem, billId, dong, '__free_stamp__' + ly.k);
    for (const so of new Set([d.phone, ly && ly.sdtTem])) if (so) await docKhach(so);
  }
  const bocKhach = () => {
    // Đủ 10 số: đọc thẳng hồ sơ mới nhất rồi mới cho hàm cũ hiện.
    const timGoc = window.timKhach;
    window.timKhach = function () {
      const so = chuanSdt($('sdt').value);
      if (!N.bat || so.length !== 10) return timGoc();
      docKhach(so).then(() => true, e => {
        const co = KHACH[so];
        if (co && co.nhe) KHACH[so] = { ...co, tem: 0 };   // mất mạng: chưa biết tem → không mời đổi ly
        bao('Chưa tra được thành viên: ' + e.message);
        // Máy cũng chưa biết số này thì không mời «Tạo mới» (tạo đè khách đã có sẽ về 0 tem) — như POS đang chạy.
        return !!co;
      }).then(tiep => { if (tiep && chuanSdt($('sdt').value) === so) timGoc(); });
    };
    const goiYGoc = window.veGoiY;
    window.veGoiY = function (so) {
      goiYGoc(so);
      if (!N.bat || (khach && khach.so === so)) return;
      const thieu = locKhach(so).slice(0, 5).filter(k => KHACH[k].nhe);   // đúng 5 dòng vỏ đang hiện
      if (thieu.length) Promise.all(thieu.map(k => docKhach(k).catch(() => {}))).then(() => { if (chuanSdt($('sdt').value) === so) goiYGoc(so); });
    };
    const taoGoc = window.taoKhach;
    window.taoKhach = function () {
      const so = $('moi-sdt').textContent, ten = $('moi-ten').value.trim();
      if (!ten) return;
      taoGoc();
      if (!N.bat) return;
      const luc = Tem.vnDate().toISOString();
      Tem.themGoiY({ id: so, _src: 'fs', name: ten, nickname: ten, total_points: 0 });
      // Đúng bộ trường của confirmAddMember (pos_customers.v1.js).
      N.st.collection('customers').doc(so).set({ phone: so, nickname: ten, name: ten, total_points: 0, stamp_count: 0, stamps_today: 0,
        last_stamp_date: '', free_drink_available: 0, joinDate: luc, lastVisit: luc, source: 'pos_gieogieo' })
        .catch(e => bao('Chưa lưu được thành viên: ' + e.message));
    };
    // Dòng «+N tem» của popup xong: theo trần 2 tem / ngày và bill có ly tặng.
    const xongGoc = window.xongDon;
    window.xongDon = async function (...a) {
      const k = khach, coTang = gio.some(l => l.tang === 'km'), soLy = soLyMua();
      const xong = await xongGoc.apply(this, a);
      if (xong === false || !N.bat || !k) return xong;
      const them = coTang ? 0 : Math.min(soLy, Math.max(0, 2 - (k.homNay || 0)));
      $('xong-tem').innerHTML = `${esc(k.ten)} <b>+${them} tem</b> · ${(k.tem + them) % 6}/6 tem`;
      return xong;
    };
    // Ly đổi tem: nhớ SĐT lúc đổi (POS cũng trừ đúng số đó). Trần giá và menu quà: noi_menu.v1.js.
    const quaGoc = window.xacQua;
    window.xacQua = function () {
      const so = quaKieu === 'tem' && khach ? khach.so : '';
      quaGoc();
      if (so) gio[gio.length - 1].sdtTem = so;
    };
  };

  // ── Chuyển khoản: giữ y cơ chế POS — nghe bank_confirmations/{mã}, dùng xong xoá đúng nút đó ──
  // Vỏ cho chạm dòng «Đang chờ ngân hàng báo» để thử — khi nối thật thì chỉ ngân hàng hoặc «Xác nhận tay» (PIN) mới xong đơn.
  window.ckTuDong = () => {};
  // Mã như genBankOrderId của POS: quán khác GG01 chèn số quán để hai quán không trùng mã trên nhánh ngân hàng dùng chung.
  const maCKGoc = window.maCK;
  window.maCK = ts => {
    const G = window.GieoData, quan = G && G.daDangNhap() && !G.laQuanCu() ? G.ckCode() : '';
    return 'GG' + quan + maCKGoc(ts).slice(2);
  };
  let ngheCK = null;
  const boNghe = () => { if (ngheCK) { ngheCK.ref.off('value', ngheCK.f); ngheCK = null; } };
  const moCKGoc = window.moCK;
  window.moCK = function (...a) {
    boNghe();
    moCKGoc.apply(this, a);
    if (!N.bat || !CK) return;
    const ma = CK.ma, ref = N.db.ref('bank_confirmations/' + ma);
    const f = snap => {
      if (!snap.exists() || !CK || CK.ma !== ma) return;
      const v = snap.val() || {};
      boNghe();
      toast('Đã nhận ' + (v.amount ? fmt(Number(v.amount)) : 'chuyển khoản'));
      ckHoanTat({});                                        // biên nhận dọn sau khi phần thu đã lưu (boBienNhan)
    };
    ngheCK = { ref, f };
    ref.on('value', f);
  };
  for (const ten of ['ckHoanTat', 'dongCK', 'donMoi']) {
    const goc = window[ten];
    window[ten] = function (...a) { boNghe(); return goc.apply(this, a); };
  }

  // Chạy thêm việc sau khi mã PIN được chấp nhận, cho đúng hàm đang hỏi PIN.
  function sauPin(tenHam, lay, sau) {
    const goc = window[tenHam];
    window[tenHam] = function (...a) {
      const truoc = lay(), hoiGoc = window.hoiPin;
      window.hoiPin = function (tieu, phu, ma, cb, ...r) {
        window.hoiPin = hoiGoc;
        return hoiGoc.call(this, tieu, phu, ma, (v, ly) => { cb(v, ly); if (N.bat) sau(truoc, ly); }, ...r);
      };
      try { return goc.apply(this, a); } finally { window.hoiPin = hoiGoc; }
    };
  }
  // Huỷ bill: chỉ hoàn kho cho đơn đã ghi kho (đơn mẫu của vỏ thì thôi).
  sauPin('hoiXoaDon', () => donOf(deId), (d, ly) => {
    if (!d || !N.billCua(d.id)) return;
    const tra = N.traKet ? N.traKet(d).catch(e => { console.warn('[két] chưa hỏi được việc trả tiền', e); return null; }) : Promise.resolve(null);
    N.huyBill(d, 'quản lý', ly)
      .then(kq => {
        tra.then(ghi => ghi && ghi());           // chỉ trừ két khi lệnh xoá đã được nhận
        if (kq && kq.pending) return bao('Đã nhận lệnh huỷ đơn ' + d.bill + ', đang chờ gửi — có mạng sẽ tự hoàn kho');
        if (kq && kq.choHoan) return bao('Đã huỷ đơn ' + d.bill + ', đang chờ hoàn kho ' + kq.choHoan);
        if (d.phone) bao('Đã hoàn kho. Tem / ly tặng của khách cần Quản lý xử lý tay');
      })
      .catch(e => {
        // Kho không nhận lệnh huỷ: đơn vẫn còn hiệu lực → trả lại lịch sử.
        if (!DON.some(x => x.id === d.id)) DON = [d, ...DON].sort((a, b) => b.ts - a.ts);
        const i = DA_XOA.findIndex(x => x.bill === d.bill); if (i >= 0) DA_XOA.splice(i, 1);
        veHi();
        bao('Chưa xoá được bill ' + d.bill + ' — ' + e.message);
        tra.then(ghi => ghi && ghi(true));                    // đã lỡ trả tiền mà đơn còn: vẫn trừ két, báo Quản lý
      });
  });



  // Mở thẳng một màn con của Kho: lần đầu phải đợi khung Kho nối xong, nếu không màn vẽ danh sách trống rồi không vẽ lại.
  const moKhoManVo = window.moKhoMan;
  const moKhoManGoc = function (...a) { N.khoTu = a[1] || null; try { return moKhoManVo.apply(this, a); } finally { N.khoTu = null; } };   // vỏ mở màn xong mới đặt `veDau`
  let luotKho = 0;
  window.moKhoMan = function (...a) {
    const khung = $('warehouse'), luot = ++luotKho;
    if (khung.srcdoc && khung.contentWindow.khoNoi) return moKhoManGoc.apply(this, a);
    const tiep = () => khung.contentWindow.khoSanSang.then(() => { if (luot === luotKho && manHienTai === 'm-kho') moKhoManGoc.apply(this, a); }, () => {});
    if (khung.srcdoc) moMan('m-kho'); else kho.home();
    if (khung.contentWindow.khoSanSang) tiep(); else khung.addEventListener('load', tiep, { once: true });
  };

  N.khoiDong({ rtPort: +q.get('rt') || 9000, fsPort: +q.get('fs') || 8080 })
    .then(async () => {
      if (N.canGan) return;
      await new Promise((ok, loi) => { const t = document.createElement('script'); t.src = new URL('pos_tem_goc.v1.js', GOC).href; t.onload = ok; t.onerror = loi; document.head.append(t); });
      Tem = Object.assign(window.PosTem(N.st, window.PosGoc.vnDate, window.UnitEngine, m => bao(m)), { vnDate: window.PosGoc.vnDate });
      await napKhach().catch(e => console.warn('[gợi ý SĐT]', e));
      bocKhach();
      Tem.loyaltyFlushPending().catch(() => {});
      bao('Đã nối kho giả lập');
    })
    .catch(e => bao('Không nối được kho giả lập: ' + e.message));
})();
