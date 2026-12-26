// Lớp nối vỏ POS mới ↔ engine3.v1.js. Mỗi điểm của vỏ cần chạm kho gọi đúng MỘT hàm ở đây.
// CHỈ chạy với Firebase giả lập (project demo-gieo, 127.0.0.1) — không chứa cấu hình thật nào.
// Danh sách điểm và việc còn thiếu: Posgieo 2.0/noi/DIEM_NOI.md
(function (root) {
  'use strict';
  const SDK = 'https://www.gstatic.com/firebasejs/10.13.2/';
  const GOC = document.currentScript ? document.currentScript.src : location.href;
  const tai = src => new Promise((ok, loi) => {
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = () => loi(new Error('Không tải được ' + src));
    document.head.append(s);
  });
  const tron = x => Math.round((Number(x) || 0) * 1000) / 1000;
  const p2 = n => String(n).padStart(2, '0');
  const ngayKey = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  const DA = { c: 'chung', r: 'rieng', k: 'khong' };

  const D = { items: {}, preps: {}, recipes: {}, topping: {}, pkgPreset: {}, pkgOver: {}, pkgRules: [], pkgCfg: {}, bagRules: {}, bagTable: {}, dangMo: {} };
  const bills = new Map();          // id đơn của vỏ → { path, gui }
  const nghe = new Set();           // ai cần vẽ lại khi dữ liệu kho đổi
  let st, db, U, xong, loiSanSang;

  const N = {
    bat: false,
    sanSang: new Promise((ok, loi) => { xong = ok; loiSanSang = loi; }),
    du: D,
    thongBao: m => console.info('[NoiKho]', m),
    khiDoi: f => { nghe.add(f); },
    nhatKy: []
  };
  N.sanSang.catch(() => {});
  const bao = () => nghe.forEach(f => { try { f(); } catch (e) { console.warn(e); } });
  const ghiNhat = (viec, ct) => { N.nhatKy.push({ viec, ct, luc: Date.now() }); };
  const canBat = () => { if (!N.bat) throw new Error('Kho chưa nối'); };
  // Ghi kho lúc đứt kết nối thì treo tới khi nối lại → chờ nối tối đa 4 giây rồi báo, chưa ghi gì.
  const canMang = () => new Promise((ok, hong) => {
    const r = db.ref('.info/connected'); let xong = false;
    const chot = v => { if (xong) return; xong = true; clearTimeout(hen); r.off('value', nghe); v ? ok() : hong(new Error('Đang mất mạng — chưa ghi gì. Có mạng rồi bấm lại')); };
    const nghe = s => { if (s.val() !== false) chot(true); };
    const hen = setTimeout(() => chot(false), 4000);
    r.on('value', nghe);
  });

  // ── Tự báo Quản lý (như POS đang chạy: toastAutoReport · reportMissingRecipePOS) ──
  // Ghi nền, không chặn bán; mất mạng thì Firestore tự gửi sau. Id cố định theo ngày nên lặp lại không làm ngập hộp thư.
  const maBao = s => String(s).replace(/[^\w\-]/g, '_').slice(0, 180);
  const ghiCanhBao = (id, d) => st.collection('alerts_gieogieo').doc(id).set(d, { merge: true }).catch(e => ghiNhat('canh_bao_loi', e.message));
  N.baoQuanLy = (tieu, noiDung, them = {}) => {
    const day = ngayKey(vnDate()); let h = 0; for (const ch of String(tieu)) h = (h * 31 + ch.charCodeAt(0)) | 0;
    return ghiCanhBao(maBao('pos_auto_' + day + '_' + (h >>> 0).toString(36) + '_' + String(them.ref || '')), {
      type: 'pos_auto_report', severity: 'warning', status: 'new', title: tieu || 'POS cần Quản lý kiểm tra',
      message: String(noiDung || ''), businessDate: day, createdAt: vnDate().toISOString(), ...them });
  };
  // Dòng bán ra mà KHÔNG trừ được kho: thiếu định mức món / topping / bao bì. Gộp theo tên + size + ngày, đếm số lượt.
  function baoThieuDinhMuc(day, thieu) {
    const daCo = new Set();
    for (const sk of thieu || []) {
      const ten = (sk && sk.name) || '(không rõ tên)', khoa = ten + '|' + (sk.size || '');
      if (daCo.has(khoa)) continue;
      daCo.add(khoa);
      ghiCanhBao(maBao('missing_recipe_' + day + '_' + khoa), {
        type: 'missing_recipe', severity: 'warning', status: 'new', businessDate: day, createdAt: vnDate().toISOString(),
        title: 'Bán "' + ten + '" nhưng CHƯA trừ kho được', itemName: ten, size: sk.size || '', reason: sk.reason || '',
        hitCount: root.firebase.firestore.FieldValue.increment(1) });
    }
  }

  // ── Khởi động ────────────────────────────────────────────────────────────
  N.khoiDong = async function (o = {}) {
    try {
      const host = '127.0.0.1', rtPort = o.rtPort || 9000, fsPort = o.fsPort || 8080;
      for (const [co, f] of [[root.firebase, 'firebase-app-compat.js']]) if (!co) await tai(SDK + f);
      if (!root.firebase.database) await tai(SDK + 'firebase-database-compat.js');
      if (!root.firebase.firestore) await tai(SDK + 'firebase-firestore-compat.js');
      if (!root.UnitEngine || !root.UnitEngine.init) await tai(new URL('../../engine3.v1.js', GOC).href);
      if (!root.PosGoc) await tai(new URL('pos_goc.v1.js', GOC).href);
      if (!root.GieoData) await tai(new URL('../../data_access.v9.js', GOC).href);
      U = root.UnitEngine;
      const app = root.firebase.initializeApp({ projectId: 'demo-gieo', apiKey: 'demo', databaseURL: 'https://demo-gieo-default-rtdb.firebaseio.com' }, 'noi-kho');
      db = app.database(); st = app.firestore();
      db.useEmulator(host, rtPort, { mockUserToken: { sub: 'pos' } });
      st.useEmulator(host, fsPort, { mockUserToken: { sub: 'pos' } });
      N.db = db; N.st = st;
      // Máy chưa gắn cửa hàng thì không nghe, không ghi gì — chỉ hiện màn đăng nhập (noi_quan).
      N.quan = root.GieoData.binding.read();
      if (!N.quan) { N.canGan = true; return N; }
      // Quán gg01 giữ nguyên mọi tên; quán khác thêm hậu tố __{mã} (đúng lớp đường dẫn của POS đang chạy).
      const goc = db.ref.bind(db);
      root.GieoData.install({ fstore: st, db, storeId: N.quan.storeId });
      U.init({
        app: 'pos', storeId: N.quan.storeId, fstore: st, db, rootRef: () => goc(), FieldValue: root.firebase.firestore.FieldValue, saleCore: true,
        businessDate: () => ngayKey(vnDate()),
        getItems: () => Object.values(D.items), getPreps: () => Object.values(D.preps),
        getRefillRule: () => null,        // cả quán là một kho: không có quầy, không refill
        getBiggestPackagingUnit: item => root.PosGoc.getBiggestPackagingUnitPOS(item),
        appFns: { computeOpenExpiry: root.PosGoc.computeOpenExpiry, posMgrError: root.PosGoc.posMgrError, handoverIsOverThreshold: root.PosGoc.handoverIsOverThreshold,
          shiftWeighCaptureBaselinePOS: (i, j) => N.kiemKe.moc(i, j) },
        state: { _shiftInventoryCountStatePOS: () => N.kiemKe },     // màn kiểm kê cuối ca (noi_ca)
        hooks: { notify: m => N.thongBao(m), report: (m, tieu, them) => { ghiNhat('bao', m); N.thongBao(m); N.baoQuanLy(tieu || m, m, them); }, fifoChanged: bao, openUnitsChanged: bao, closeScanSheet: () => {} }
      });
      await ngheDuLieu();
      N.bat = true;
      // [MẤT MẠNG] Tải sẵn hạn dùng tem / lô đang mở ngay khi mở máy. Không có sẵn thì bán lúc mất mạng quá 15 giây
      // bị ghi «thiếu» hết, tem không trừ (engine chờ hạn dùng tối đa chừng đó).
      U.sale.hanOf('_', false).catch(() => {});
      root.addEventListener('online', () => { guiCho().then(() => { huyTreo(); return N.lamViecCon(); }).then(xaDau).catch(() => {}); });
      guiCho().then(() => { huyTreo(); return N.lamViecCon(); }).then(xaDau).catch(e => ghiNhat('flush', e.message));   // việc huỷ treo không được chắn việc khác
      xong(N);
      return N;
    } catch (e) { loiSanSang(e); throw e; }
  };

  function ngheDuLieu() {
    const PG = root.PosGoc;
    const mot = (ref, f) => new Promise((ok, loi) => ref.onSnapshot(s => { f(s); ok(); bao(); }, loi));
    const bang = (ten, gan) => mot(st.collection(ten), s => gan(s.docs.map(d => ({ id: d.id, ...d.data() }))));
    const map = rows => Object.fromEntries(rows.map(r => [r.id, r]));
    const hienHanh = (ten, macDinh, gan) => mot(st.collection(ten).doc('current'), d => gan({ ...macDinh, ...(d.exists ? d.data() : {}) }));
    // Máy bán phải nghe nhánh mã đang mở: báo hết / cân chạy transaction RT, máy chưa có sẵn số thì tưởng là trống.
    const moNhanh = new Promise((ok, loi) => db.ref('active_units_gieogieo').on('value', s => { D.dangMo = s.val() || {}; ok(); }, loi));
    // Hồ sơ tem KHÔNG nghe ở đây: bán hàng không dùng tới, mà bảng này dài thêm mãi (màn Kho tự nghe các tem còn dùng).
    return Promise.all([
      moNhanh,
      bang('inventory_items_gieogieo', r => D.items = map(r)),
      bang('prep_items_gieogieo', r => D.preps = map(r)),
      bang('recipes_gieogieo', r => D.recipes = map(r)),
      bang('topping_recipes_gieogieo', r => D.topping = map(r)),
      bang('packaging_presets_gieogieo', r => D.pkgPreset = map(r)),
      bang('packaging_item_overrides_gieogieo', r => D.pkgOver = map(r)),
      bang('packaging_rules_gieogieo', r => D.pkgRules = r),
      hienHanh('packaging_rules_config_gieogieo', PG.PKG_RULES_CONFIG_DEFAULTS_POS, v => D.pkgCfg = v),
      hienHanh('packaging_bagging_rules_gieogieo', PG.PACKAGING_BAGGING_DEFAULTS_POS, v => D.bagRules = v),
      hienHanh('packaging_bagging_table_gieogieo', PG.PKG_BAG_TABLE_DEFAULTS_POS, v => D.bagTable = v)
    ]);
  }

  // ── Đơn của vỏ → lượng trừ kho (đúng công thức của POS đang chạy) ──────────
  // Vỏ ghi đá theo TỪNG LY (l.ice[]), công thức tính theo dòng → tách dòng theo loại đá.
  N.dongBill = function (gio) {
    const ra = [];
    for (const l of gio) {
      const theoDa = {};
      for (let i = 0; i < l.sl; i++) { const d = DA[(l.ice || [])[i]] || 'chung'; theoDa[d] = (theoDa[d] || 0) + 1; }
      const toppings = (l.tops || []).map(t => ({ id: t.id, name: t.ten, qty: t.sl || 1, price: t.mien ? 0 : t.gia }));
      // Ly tặng đánh dấu như POS đang chạy: mua 5 tặng 1 = isFree, đổi 6 tem = _vKey (tích tem dựa vào hai dấu này).
      const tang = l.tang === 'km' ? { isFree: true } : l.tang === 'tem' ? { _vKey: '__free_stamp__' + l.k, _giftType: 'item_free' } : {};
      for (const [ice, qty] of Object.entries(theoDa))
        ra.push({ itemId: l.id, name: l.ten, size: l.size, price: l.gia, qty, ice, toppings, ...tang });   // price = giá ly, topping cộng riêng như POS
    }
    return ra;
  };
  function tinh(dong, khongBaoBi) {
    const r = root.PosGoc.computeConsumptionForOrder({ itemsArray: dong }, D.recipes, D.topping,
      khongBaoBi ? {} : D.pkgPreset, khongBaoBi ? {} : D.pkgOver,
      khongBaoBi ? null : D.bagRules, khongBaoBi ? [] : D.pkgRules, khongBaoBi ? {} : D.pkgCfg, khongBaoBi ? null : D.bagTable);
    const gon = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, tron(v)]).filter(([, v]) => v > 0));
    return { need: gon(r.agg), needPrep: gon(r.prepAgg), skipped: r.skipped };
  }
  N.tinhTru = gio => tinh(N.dongBill(gio));
  // Ai / cách nào xác nhận chuyển khoản — đúng tên trường của POS đang chạy.
  const xacNhanCK = (tay, nguoi) => tay ? { bankConfirmMethod: 'manual_staff', bankConfirmedBy: nguoi || '' } : { bankConfirmMethod: 'auto' };
  // Một lần thu của «Tính riêng» (splitGroups).
  const nhomTra = g => ({
    method: g.method, total: g.total, paid: true, items: g.items.map(x => ({ name: x.ten, size: x.size, price: x.gia, ...(x.seq ? { seq: x.seq } : {}) })),   // seq = số ly trên tem
    ...(g.method === 'TIỀN MẶT' ? { cashGiven: g.cashGiven || g.total, cashChange: g.cashChange || 0 } : {}),
    ...(g.ck ? { bankOrderId: g.ck, ...xacNhanCK(!!g.nguoi, g.nguoi) } : {})
  });

  // ── Bán · huỷ ────────────────────────────────────────────────────────────
  // don = đơn vỏ vừa tạo (taoDon), gio = giỏ lúc đó, nv = tên người bán.
  N.banHang = async function (don, gio, nv) {
    canBat();
    const dong = N.dongBill(gio), t = tinh(dong);
    const bs = don.bs, ngay = vnDate(bs ? bs.ngay : don.ts), luc = vnDate(don.created || don.ts);
    const khongTru = !!bs && bs.tru === 'before';             // vỏ ghi bs.tru = 'before' | 'after' (trừ trước / sau kết ca)
    const data = {
      time: p2(luc.getHours()) + ':' + p2(luc.getMinutes()),
      date: p2(ngay.getDate()) + '/' + p2(ngay.getMonth() + 1) + '/' + ngay.getFullYear(),
      items: dong.map(c => c.name + '(' + c.size + ')x' + c.qty).join(', '), itemsArray: dong,
      total: don.total, method: don.method, phone: don.phone || '', billCode: don.bill, isToGo: true,
      isAppSale: !!don.app, appFeePct: don.app ? phiApp() : null, discountAmt: don.giam > 0 ? don.giam : null, createdAt: luc.toISOString(), cashGiven: don.cashGiven ?? don.total, cashChange: don.change || 0,
      customerName: don.tenKhach || '',
      voucherUsed: dong.some(c => c._vKey) ? 'Ly miễn phí (6 tem)' : null,
      ...(don.ck ? { bankOrderId: don.ck, ...xacNhanCK(don.ckThuCong, don.ckNguoi) } : {}),
      ...(don.groups ? { splitGroups: don.groups.map(nhomTra) } : {}),
      ...(bs ? { backfilled: true, backfillMode: khongTru ? 'before_close' : 'after_close', backfillCashTiming: bs.tien || 'after_close' } : {})
    };
    // Mã giao dịch cố định từ lần bấm đầu: «Thử lại» trên cùng đơn không tạo bill thứ hai.
    const ma = don.maGD || (don.maGD = don.id + '_' + Math.random().toString(36).slice(2, 6));
    don.id = ma;   // mã trên màn = khoá bill: hai máy bấm cùng mili giây vẫn là hai đơn
    const day = bs || don.guiGD ? ngayKey(ngay) : '';   // đơn khôi phục: đúng ngày của lần gửi đầu
    // Bill bổ sung: ghi việc còn lại (tiền, giá vốn) xuống máy TRƯỚC khi bán — không ghi được thì chưa bán gì.
    if (bs) themBoSung(ma, don, data, t, day, khongTru, nv || '', U.sale.pathOf(day, ma));
    const lenh = {
      id: ma, total: don.total,
      ...(day ? { businessDate: day } : {}),
      ...(don.guiGD ? { gui: don.guiGD, at: don.ts } : {}),
      need: khongTru ? {} : t.need, needPrep: khongTru ? {} : t.needPrep, data, staff: nv || ''
    };
    let r;
    try {
      r = await U.sale.sell(lenh);
    } catch (e) {
      // Lõi có thể đã nhận bill rồi mới báo lỗi: hỏi lại theo mã. Đã nhận thì đi tiếp như thu thành công —
      // không để giỏ lại cho thu lần hai. Hỏi không được thì giữ việc bổ sung (chưa thấy bill nó không ghi gì).
      r = await U.sale.find(lenh).catch(() => undefined);
      if (!r) { if (bs && r === null) boViec(ma); throw e; }
    }
    // Từ đây bill đã được nhận: không bước nào được ném lỗi ra ngoài.
    bills.set(don.id, { path: r.path, gui: r.gui, done: r.done });
    if (!khongTru) nhoTon(t.need, t.needPrep);
    // Trùng mã với máy khác thì lõi lưu sang mã khác: nhớ đường dẫn cuối để huỷ / thêm topping đúng bill.
    r.done.then(x => { if (x && x.path && x.path !== r.path) { const b = bills.get(don.id); if (b) b.path = x.path; } noDau((x && x.path) || r.path); }, () => {});
    if (bs) {
      // Ghi tiền / giá vốn khi bill đã tới máy chủ; mất mạng thì vòng 30 giây làm từ bản trên máy.
      r.done.catch(() => {}).then(() => (dangViec.get(ma) || Promise.resolve()).catch(() => {})).then(() => lamViec(ma))
        .catch(baoBoSung({ bill: don.bill }, 'khoản bổ sung, sẽ tự ghi lại'));
      const cash = tienTheo(data, 'TIỀN MẶT');
      if (data.backfillCashTiming === 'after_close' && cash > 0) {
        const [y, m, d] = day.split('-');
        setTimeout(() => N.thongBao('Nộp ' + cash.toLocaleString('vi-VN') + 'đ tiền mặt này CHUNG với tiền bàn giao ngày ' + d + '/' + m + '/' + y + ' — không để lại két'), 2500);
      }
    }
    if (t.skipped.length) { ghiNhat('thieu_dinh_muc', t.skipped); baoThieuDinhMuc(day || ngayKey(vnDate()), t.skipped); }
    r.done.then(x => {
      if (x && x.chuaTru) N.thongBao('Bill ' + don.bill + ' đã lưu nhưng chưa trừ được kho');
    })
      .catch(e => { ghiNhat('ban_loi', e.message); N.thongBao('Bill ' + don.bill + ' chưa gửi được — sẽ gửi lại'); });
    return { path: r.path, gui: r.gui, done: r.done, dong, don: data };
  };
  // ── Bổ sung bill thiếu (như POS đang chạy) ───────────────────────────────
  // Tiền ghi vào hồ sơ đóng ngày của CHÍNH ngày đó (tab Tiền mặt của Quản lý đọc `postCloseBills`).
  // «Trước kết ca» không đụng tồn, chỉ ghi dòng giá vốn. Cả hai ghi sau khi bill đã nằm trên máy, không chặn bán.
  const hoSoNgay = day => st.collection('daily_closings_gieogieo').doc(day);
  const tienTheo = (d, ht) => d.splitGroups ? d.splitGroups.filter(g => g.method === ht).reduce((a, g) => a + (Number(g.total) || 0), 0) : d.method === ht ? Number(d.total) || 0 : 0;
  const baoBoSung = (don, viec) => e => { ghiNhat('bo_sung_bill', don.bill + ' · ' + viec + ': ' + e.message); N.thongBao('Bill ' + don.bill + ': chưa ghi được ' + viec); };
  // Bill đã nằm trên máy rồi mới tới tiền và giá vốn: ghi việc còn lại xuống máy, xong phần nào gạch phần đó,
  // mất mạng hay tắt app thì mở lại vẫn làm nốt.
  const khoaViec = () => 'gg_bo_sung_' + N.quan.storeId;
  const dsViec = () => { try { return JSON.parse(root.localStorage.getItem(khoaViec())) || {}; } catch (e) { return {}; } };
  const luuViec = (id, v) => { const d = dsViec(); if (v && (v.tien || v.kho)) d[id] = v; else delete d[id]; root.localStorage.setItem(khoaViec(), JSON.stringify(d)); };
  const boViec = id => { try { luuViec(id); } catch (e) { ghiNhat('bo_sung_bill', 'không gỡ được việc ' + id + ': ' + e.message); } };
  const dangViec = new Map();
  function lamViec(id) {
    if (dangViec.has(id)) return dangViec.get(id);
    const chay = (async () => {
      let j = dsViec()[id]; if (!j) return;
      const o = (await han(db.ref(j.path).once('value'))).val();
      if (o && o.trangThai === 'huy') return luuViec(id);
      // Chưa thấy bill (chưa gửi xong, hoặc tắt app trước khi bán) → chưa ghi tiền; quá 14 ngày thì bỏ việc.
      if (!o) { if (Date.now() - (j.luc || Date.now()) > 14 * 86400000) luuViec(id); return; }
      if (j.tien) {
        const ref = hoSoNgay(j.day), cl = await han(ref.get());
        // Đã có khoản này rồi thì không ghi lại — ghi lại sẽ bật lại cờ «còn tiền phải nộp» Quản lý đã nhận.
        if (!(cl.exists && ((cl.data() || {}).postCloseBills || {})[id]))
          await han(ref.set({ postCloseBills: { [id]: j.tien }, ...(j.tien.timing === 'after_close' && j.tien.cash > 0 ? { postCloseCashPending: true } : {}) }, { merge: true }));
        j = { ...j, tien: null }; luuViec(id, j);
      }
      if (j.kho) {
        const x = await han(U.consume.backfillNoStock(j.kho, id, { businessDate: j.day, billCode: j.bill }));
        if (x && x.failed) throw new Error(x.failed + ' dòng giá vốn');
        luuViec(id, { ...j, kho: null });
      }
    })().finally(() => dangViec.delete(id));
    dangViec.set(id, chay);
    return chay;
  }
  N.lamViecCon = () => Promise.all(Object.keys(dsViec()).map(id => lamViec(id).catch(e => ghiNhat('bo_sung_bill', id + ': ' + e.message))));
  root.setInterval(() => { if (!N.bat) return; if (Object.keys(dsViec()).length) N.lamViecCon(); if (Object.keys(dsDau()).length) xaDau(); }, 30000);
  const themViec = (id, j) => { luuViec(id, j); lamViec(id).catch(baoBoSung({ bill: j.bill }, 'khoản bổ sung, sẽ tự ghi lại')); };
  function themBoSung(id, don, data, t, day, khongTru, nv, path) {
    const cash = tienTheo(data, 'TIỀN MẶT'), bank = tienTheo(data, 'CHUYỂN KHOẢN'), timing = data.backfillCashTiming;
    const tien = cash > 0 || bank > 0 ? { billCode: don.bill, cash, bank, timing, at: data.createdAt, staff: nv, total: Number(data.total) || 0 } : null;
    luuViec(id, { path, day, bill: don.bill, tien, kho: khongTru ? { agg: t.need, prepAgg: t.needPrep } : null, luc: Date.now() });
  }
  N.tienSauDong = function (don, bs) {                  // topping bổ sung bằng chuyển khoản tới sau khi ngày đã chốt
    const b = bills.get(don.id); if (!b) return;
    themViec(b.path.split('/').pop() + '_' + Date.parse(bs.at).toString(36), { path: b.path, day: ngayKey(vnDate()), bill: don.bill, kho: null,
      tien: { billCode: don.bill, cash: 0, bank: bs.amount, timing: 'after_close', at: bs.at, staff: bs.staff || '', total: bs.amount } });
  };
  async function goBoSung(id, don) {
    luuViec(id);                                           // bỏ việc còn dở trước rồi mới gỡ phần đã ghi
    await (dangViec.get(id) || Promise.resolve()).catch(() => {});
    luuViec(id);
    if (don.bs.tru === 'before') { const x = await U.consume.voidBackfill(id); if (!x.ok) throw new Error('huỷ dòng giá vốn lỗi'); }
    await goKhoan(ngayKey(vnDate(don.bs.ngay)), id);
  }
  async function goKhoan(day, id) {
    const ref = hoSoNgay(day), cl = await ref.get();
    if (cl.exists && ((cl.data() || {}).postCloseBills || {})[id]) await ref.update({ ['postCloseBills.' + id]: root.firebase.firestore.FieldValue.delete() });
  }
  // Topping chuyển khoản tới sau khi ngày đã chốt có khoản đối soát riêng (khoá = mã đơn + giờ thêm) → huỷ cả đơn thì gỡ theo.
  async function goKhoanTopping(path) {
    const id = path.split('/').pop(), o = (await han(db.ref(path).once('value'))).val() || {};
    for (const x of Object.values(o.addons || {})) {
      const luc = Date.parse(x.at);
      if (x.method !== 'CHUYỂN KHOẢN' || !luc) continue;
      const khoan = id + '_' + luc.toString(36);
      luuViec(khoan);                                      // chưa kịp ghi thì bỏ việc, khỏi ghi lại sau khi đã gỡ
      await (dangViec.get(khoan) || Promise.resolve()).catch(() => {});
      await goKhoan(ngayKey(vnDate(luc)), khoan);
    }
  }
  // manage / Quản lý chỉ tính lại một ngày đã qua khi có dấu pl_dirty. Lõi ghi một lượt từ gốc RT nên data_access
  // không tự thấy — bán bù, gửi muộn, xoá hay thêm topping vào bill ngày cũ phải ghi dấu ở đây.
  // CHỈ gọi sau khi MÁY CHỦ đã nhận: ghi sớm thì báo cáo đọc lại lúc bill chưa tới rồi giữ luôn số thiếu.
  // Việc ghi dấu nằm lại trên máy tới khi ghi xong (mất mạng, tắt app thì làm tiếp).
  const khoaDau = () => 'gg_dau_lai_' + N.quan.storeId;
  const dsDau = () => { try { return JSON.parse(root.localStorage.getItem(khoaDau())) || {}; } catch (e) { return {}; } };
  const luuDau = d => { try { root.localStorage.setItem(khoaDau(), JSON.stringify(d)); } catch (e) { ghiNhat('dau_lai_lo', 'không nhớ được: ' + e.message); } };
  let dangXaDau = null;
  function noDau(path) {
    const day = String(path || '').split('/').slice(1, 4).join('-');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day >= ngayKey(vnDate())) return;
    const d = dsDau(); d[day] = Date.now() + '_' + Math.random().toString(36).slice(2, 6); luuDau(d);
    xaDau();
  }
  function xaDau() {
    if (dangXaDau) return dangXaDau;
    return (dangXaDau = (async () => {
      const loi = new Set();
      for (;;) {
        const viec = Object.entries(dsDau()).find(([day]) => !loi.has(day));
        if (!viec) return;
        const [day, v] = viec;
        try {
          await han(Promise.all([
            st.collection(root.GieoData.PL_DIRTY_COLL).doc(N.quan.storeId).set({ m: { [day + '_' + day]: vnDate().toISOString() }, at: vnDate().toISOString() }, { merge: true }),
            st.collection('daily_sales_cache_gieogieo').doc(day).delete(),
            st.collection('staff_target_days_gieogieo').doc(day.slice(0, 7)).set({ dau: { [day]: v } }, { merge: true })   // [Review 7 · G] chỉ tiêu tháng đọc lại ngày này
          ]));
          const d = dsDau(); if (d[day] === v) { delete d[day]; luuDau(d); }        // có bill mới cùng ngày thì ghi lại lần nữa
          if (N.napChiTieu) N.napChiTieu(true);
        } catch (e) { loi.add(day); ghiNhat('dau_lai_lo', day + ': ' + e.message); }
      }
    })().finally(() => { dangXaDau = null; }));
  }
  // Gửi hộp chờ của lõi; bill nào vừa tới máy chủ mà thuộc ngày đã qua thì ghi dấu.
  const guiCho = () => U.sale.flush().then(kq => { kq.forEach(x => { if (x && !x.error) noDau(x.path); }); return kq; });
  N.guiCho = guiCho;
  // Lượt huỷ lô chưa trừ được trên máy bán (mất mạng, tắt app ngang): làm nốt khi mở lại / có mạng.
  const huyTreo = () => U.sale.huyThuLai().catch(e => ghiNhat('huy_treo', e.message));
  N.noDau = noDau;
  N.billCua = id => bills.get(id) || null;
  N.nhoBill = (id, path, gui) => {                                   // đơn đọc từ máy chủ cũng xoá được
    const cu = bills.get(id);
    bills.set(id, { path, gui, done: cu && cu.gui === gui ? cu.done : undefined });
  };
  // Bill mang mã này đã nằm trong hộp chờ hoặc trên máy chủ chưa (khôi phục phần thu dở sau khi tắt app).
  N.daLuu = async (ma, luc) => {
    const day = ngayKey(vnDate(luc));
    if (await U.sale.find({ id: ma, businessDate: day })) return true;
    return !!(await han(db.ref(U.sale.pathOf(day, ma)).once('value'))).val();
  };
  N.dangHuy = path => U.sale.cancelling(path);          // lệnh huỷ còn trong hộp chờ
  N.huyBill = async function (don, nv, lyDo) {
    canBat();
    const b = bills.get(don.id);
    if (!b) throw new Error('Đơn này chưa ghi vào kho');
    const r = await U.sale.cancel({ path: b.path, gui: b.gui, staff: nv || '', lyDo: String(lyDo || '').slice(0, 200) });
    r.done.then(x => { if (!(x && x.pending)) noDau(b.path); }, () => {});
    r.done.then(() => db.ref(b.path).once('value')).then(s => {                  // mã được hoàn: chốt lại tồn hiển thị
      const o = s && s.val(); if (o) nhoTon({ ...(o.truKho || {}).nl, ...(o.thieu || {}).nl }, { ...(o.truKho || {}).btp, ...(o.thieu || {}).btp });
    }).catch(() => {});
    // Đơn chính huỷ được THẬT rồi mới hoàn phần bổ sung — bị từ chối (đang cân mẻ…) thì giữ nguyên cả hai.
    let kq;
    try { kq = await r.done; }
    catch (e) {
      const o = (await han(db.ref(b.path).once('value'))).val();
      if (!o || o.trangThai !== 'huy') throw e;           // máy chủ không nhận lệnh huỷ đơn chính
      kq = { path: b.path, choHoan: 'phần còn lại' };     // đơn đã huỷ, việc hoàn còn trong hộp chờ
    }
    if (!kq || !kq.pending) try { await N.khopBoSung(b.path); }
    catch (e) { ghiNhat('bo_sung_kho_loi', e.message); kq = { ...kq, choHoan: 'topping' }; }
    if (kq && kq.choHoan) theoDoiHoan(b.path, don.bill);
    if (kq && kq.choHoan) noDau(b.path);
    if (don.bs) goBoSung(b.path.split('/').pop(), don).catch(baoBoSung(don, 'việc gỡ khoản bổ sung'));
    goKhoanTopping(b.path).catch(baoBoSung(don, 'việc gỡ khoản topping bổ sung'));
    return kq;
  };

  function theoDoiHoan(path, bill) {                        // làm tới khi kho về đủ; tắt app thì lúc đọc lại đơn làm tiếp
    root.setTimeout(async () => {
      try { await guiCho(); if (await U.sale.pending()) throw new Error('còn việc chờ'); await N.khopBoSung(path); N.thongBao('Đã hoàn kho đủ cho đơn ' + bill); }
      catch (e) { theoDoiHoan(path, bill); }
    }, 15000);
  }

  // ── Bổ sung topping sau bill ─────────────────────────────────────────────
  // Ghi đơn đúng dạng POS đang chạy (total gồm phần thêm, addons[], dòng món đã gắn topping). Mỗi lần bổ sung mang
  // `kho` = mã + lượng của lượt trừ kho, ghi CÙNG LÚC với tiền; lượt đó là một lần bán 0đ có mã cố định (`boSungCua`).
  // khopBoSung() đọc lại đơn rồi trừ / hoàn cho khớp — chạy bao nhiêu lần cũng được, đóng app giữa chừng vẫn làm nốt.
  // Ly thứ `ly` (đếm trải theo số lượng) nhận topping: tách [các ly trước][ly đó][các ly sau] để số ly trên tem không đổi.
  function ganTopping(src, ly, tops, at) {
    const items = (src || []).map(c => ({ ...c, toppings: (c.toppings || []).map(t => ({ ...t })) }));
    let i = 0, k = ly;
    while (i < items.length && k >= (Number(items[i].qty) || 1)) { k -= Number(items[i].qty) || 1; i++; }
    const dong = items[i]; if (!dong) throw new Error('không thấy ly này trong đơn');
    const qty = Number(dong.qty) || 1, ban = n => ({ ...dong, qty: n, toppings: (dong.toppings || []).map(t => ({ ...t })) });
    const phan = [...(k > 0 ? [ban(k)] : []), ban(1), ...(qty - k - 1 > 0 ? [ban(qty - k - 1)] : [])];
    items.splice(i, 1, ...phan);
    const dich = items[i + (k > 0 ? 1 : 0)];
    tops.forEach(t => dich.toppings.push({ ...t, addon: true, addonAt: at }));
    dich.toppingSum = dich.toppings.reduce((a, t) => a + (Number(t.price) || 0) * (Number(t.qty) || 1), 0);
    return items;
  }
  const MAY = (() => {
    let m = '';
    try { m = localStorage.getItem('gg_may') || ''; if (!m) { m = 'm' + Math.random().toString(36).slice(2, 10); localStorage.setItem('gg_may', m); } } catch (e) {}
    return m || 'm0';
  })();
  const dangKhop = new Map();                       // đường đơn → việc khớp đang chạy (chốt ca phải chờ)
  N.khopBoSung = function (path) {
    const chay = (dangKhop.get(path) || Promise.resolve()).catch(() => {}).then(() => khopMot(path));
    dangKhop.set(path, chay);
    chay.finally(() => { if (dangKhop.get(path) === chay) dangKhop.delete(path); }).catch(() => {});
    return chay;
  };
  async function khopMot(path) {
    const doc = async p => (await db.ref(p).once('value')).val();
    let o = await doc(path);
    if (!o || !o.addons) return;
    // Trạng thái «đã huỷ» đang thấy có thể mới ở máy, máy chủ chưa nhận — đợi gửi xong rồi đọc lại.
    if (o.trangThai === 'huy') { await guiCho(); o = await doc(path); if (!o) return; }
    const goc = path.slice(0, path.lastIndexOf('/') + 1), ngayDon = path.split('/').slice(1, 4).join('-');
    for (const x of Object.values(o.addons)) {
      if (!x.kho) continue;
      const duong = goc + x.kho.id, luot = await doc(duong);
      if (o.trangThai === 'huy') {
        if (luot && luot.trangThai === 'huy') continue;
        try { await (await U.sale.cancel({ path: duong, staff: x.staff || '' })).done; nhoTon(x.kho && x.kho.need, x.kho && x.kho.needPrep); }
        catch (e) { if (!/không thấy bill/.test(e.message)) throw e; }        // chưa từng trừ thì không có gì để hoàn
      } else if (!luot && x.may === MAY) {                                     // chỉ máy đã thu mới trừ — tránh hai máy trừ đôi
        const luc = vnDate(x.at);
        const r = await U.sale.sell({ id: x.kho.id, businessDate: ngayDon, total: 0, need: x.kho.need || {}, needPrep: x.kho.needPrep || {}, staff: x.staff || '',
          data: { boSungCua: path.split('/').pop(), itemsArray: [], total: 0, method: '', billCode: o.billCode || '', createdAt: x.at, isToGo: true,
            time: p2(luc.getHours()) + ':' + p2(luc.getMinutes()), date: o.date || '' } });
        r.done.then(() => noDau(duong), e => ghiNhat('bo_sung_kho_loi', e.message));
        nhoTon(x.kho.need, x.kho.needPrep);
      }
    }
  }
  // Bấm thêm topping ngay sau thanh toán thì đơn còn trên đường lên máy chủ. Ghi khoá lên đơn chưa có thì luật kho
  // từ chối — nên đợi đơn tới nơi đã (lúc này chưa thu tiền).
  async function doiDon(don, b) {
    const chua = 'đơn chưa lên tới máy chủ — thử lại sau giây lát';
    const coDon = async () => !!(await han(db.ref(b.path).once('value'))).val();
    const bao = root.setTimeout(() => N.thongBao('Đang đợi đơn ' + don.bill + ' lên máy chủ…'), 800);
    try {
      if (b.done) {
        let x;
        try { x = await han(b.done, 15000); }
        catch (e) { if (/máy chủ chậm/.test(e.message)) throw new Error(chua); }   // lượt gửi lỗi: đẩy lại hộp chờ bên dưới
        if (x && x.path) b.path = x.path;                                          // trùng mã thì đơn nằm ở mã khác
      }
      if (await coDon()) return;
      await han(guiCho(), 15000).catch(() => {});
      if (!(await coDon())) throw new Error(chua);
    } finally { root.clearTimeout(bao); }
  }
  N.boSungBill = async function (don, ly, bs) {
    canBat();
    const b = bills.get(don.id);
    if (!b) throw new Error('đơn chưa gửi lên máy chủ');
    // Luật kho không cho ghi đè nguyên đơn (mã lượt `gui` chỉ ghi một lần) nên không dùng giao dịch trên cả đơn được:
    // giữ khoá `bsKhoa` bằng giao dịch → đọc bản mới → ghi các trường đổi và nhả khoá trong MỘT lượt.
    if ((await db.ref('.info/connected').once('value')).val() === false) throw new Error('đang mất mạng');
    await doiDon(don, b);
    const ref = db.ref(b.path), ma = 'bs' + Date.parse(bs.at).toString(36) + Math.random().toString(36).slice(2, 5);
    const lech = (await db.ref('.info/serverTimeOffset').once('value')).val() || 0, khoa = ref.child('bsKhoa');
    let giu = false;
    for (let lan = 0; !giu && lan < 10; lan++) {
      if (lan) await new Promise(ok => setTimeout(ok, 500));
      const t = await han(khoa.transaction(v => (v && Date.now() + lech - v.t < 30000 ? undefined : { ma, t: Date.now() + lech }), undefined, false));
      giu = t.committed;
    }
    if (!giu) throw new Error('máy khác đang thêm topping vào đơn này — thử lại');
    try {
      const cur = (await han(ref.once('value'))).val();
      if (!cur || cur.trangThai === 'huy') throw new Error('đơn đã huỷ hoặc không còn');
      const daCo = cur.addons ? Object.values(cur.addons) : [];
      if (daCo.length !== (don.addons || []).length) throw new Error('đơn vừa được thêm topping ở máy khác — mở lại đơn rồi thêm');
      const truoc = cur.itemsArray, sau = ganTopping(cur.itemsArray, ly, bs.toppings, bs.at);
      const a = tinh(truoc), z = tinh(sau);
      const them = (x, y) => Object.fromEntries(Object.entries(y).map(([k, v]) => [k, tron(v - (x[k] || 0))]).filter(([, v]) => v > 0));
      const need = them(a.need, z.need), needPrep = them(a.needPrep, z.needPrep);
      const coKho = Object.keys(need).length || Object.keys(needPrep).length;
      try {
        const gui = ref.update({ itemsArray: sau, items: sau.map(c => c.name + '(' + c.size + ')x' + c.qty).join(', '), total: (Number(cur.total) || 0) + bs.amount,
          addons: daCo.concat([{ ...bs, ma, may: MAY, ...(coKho ? { kho: { id: don.id + '_' + ma, need, needPrep } } : {}) }]), bsKhoa: null });
        gui.then(() => noDau(b.path), () => {});             // máy chủ nhận muộn (quá giờ chờ) vẫn ghi dấu
        await han(gui);
        baoThieuDinhMuc(ngayKey(vnDate()), z.skipped.filter(x => !a.skipped.some(y => y.name === x.name && y.reason === x.reason)));   // topping thêm mà chưa khai
      } catch (e) {
        if (/mạng|máy chủ chậm/.test(e.message)) throw Object.assign(new Error('Chưa rõ đã lưu chưa — mở lại đơn kiểm tra trước khi thu tiền'), { chuaRo: true });
        throw e;
      }
    } catch (e) {
      if (!e.chuaRo) khoa.transaction(v => (v && v.ma === ma ? null : undefined), undefined, false).catch(() => {});
      throw e;
    }
    // Tiền đã ghi. Trừ kho lỗi thì báo, không bắt thu lại — lượt trừ còn ghi trên đơn, mở lại app sẽ làm tiếp.
    await N.khopBoSung(b.path).catch(e => { ghiNhat('bo_sung_kho_loi', e.message); N.thongBao('Đã thu tiền bổ sung, chưa trừ được kho — sẽ tự làm lại: ' + e.message); });
  };

  // ── Mã tem ───────────────────────────────────────────────────────────────
  const ref = id => st.collection(U.consts.STOCK_CONTAINERS_COLL).doc(id);
  const moiNhat = async id => { const s = await ref(id).get(); if (!s.exists) throw new Error('Không tìm thấy mã này'); return { id, ...s.data() }; };
  N.timMa = code => { canBat(); return U.codes.find(code); };
  // Cùng phân nhánh như pos_stock_units.v1.js của POS đang chạy.
  N.baoHet = async function (id, nv, lyDo, daQuet) {
    canBat(); await canMang();
    const c = await moiNhat(id), nguyen = U.classify.isAtomic(c);
    if (c.status === 'finished' && !nguyen) return U.lifecycle.finish(id, c, nv, lyDo, daQuet, ref(id));
    await U.prep.reconAssertFree(c.itemId);
    if (c.status !== 'open' && !(c.status === 'sealed' && nguyen)) throw new Error((c.code || '') + ' không ở trạng thái đang mở');
    return nguyen ? U.lifecycle.finishAtomic(ref(id), c, nv, lyDo, daQuet) : U.lifecycle.finish(id, c, nv, lyDo, daQuet, ref(id));
  };
  N.huyMa = async function (id, lyDo, nv, o = {}) {
    canBat();
    return U.lifecycle.requestDiscard(await moiNhat(id), { reason: lyDo, staffEmp: nv, note: o.ghiChu || '', atSource: !!o.taiKho });
  };
  N.timLai = (id, nv) => { canBat(); return U.lifecycle.markFound(id, nv); };
  N.inLai = (id, nv, lyDo) => { canBat(); return U.codes.reprint(id, { staffId: nv.id, reason: lyDo, nowISO: vnDate().toISOString() }); };
  N.daIn = (id, coIn) => { canBat(); return U.containers.annotate(id, { labelPrinted: !!coIn }); };

  // ── Sổ kho · hao hụt ─────────────────────────────────────────────────────
  N.soKho = tx => { canBat(); return U.ledger.apply(tx); };
  N.chuyenKho = o => { canBat(); return U.ledger.transfer(o); };
  N.huyBtp = (prepId, qty, ghiChu, nv, meta, txId) => { canBat(); return U.prep.wasteQty(prepId, qty, ghiChu, nv, meta, txId); };
  // Đổ ly sẽ trừ những gì. thieuMon = CHÍNH món chưa có định mức (topping / bao bì thiếu khai chỉ là trừ chưa đủ).
  N.dinhMucDoLy = ({ mon, ten, size, sl, tops = [], khongLy }) => {
    const t = tinh([{ itemId: mon, name: ten || '', size, qty: sl, toppings: tops }], khongLy);
    const thieu = khongLy ? t.skipped.filter(x => !/Bao bì/.test(x.reason || '')) : t.skipped;
    const thieuMon = t.skipped.some(x => /^chưa có định mức|^chưa khai định mức cho size/.test(x.reason || ''))
      || (!Object.keys(t.need).length && !Object.keys(t.needPrep).length);
    return { need: t.need, needPrep: t.needPrep, skipped: thieu, thieuMon };
  };
  // Đổ ly: cùng thứ tự với submitDrinkWaste của POS đang chạy (phân bổ mã trước, ghi sổ sau, lỗi thì hoàn mã).
  N.huyDoUong = async function (o) {
    canBat();
    const { mon, ten, size, sl, tops = [], khongLy, lyDo, nv } = o;
    const suKien = o.suKien || 'dw_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    const t = N.dinhMucDoLy(o);
    // Chặn hẳn như POS đang chạy: ghi một lần đổ không trừ được món chỉ làm tưởng là kho đã đúng.
    if (t.thieuMon) throw Object.assign(new Error('Món/size này chưa khai định mức — chưa ghi được'), { thieuDinhMuc: true });
    const note = 'Đổ ly ' + (ten || mon) + ' ' + size + ' x' + sl + ' · ' + lyDo;
    const meta = { wasteKind: 'drink', wasteEventId: suKien, drinkItemId: mon, drinkName: ten || '', drinkSize: size, drinkQty: sl, reason: lyDo,
      drinkToppings: Array.from(tops, x => ({ id: x.id, name: x.name || x.id, qty: Number(x.qty) || 1 })), drinkNoCup: !!khongLy };   // Array.from: danh sách gửi sang từ khung Kho (cửa sổ khác)
    const co = async txId => (await st.collection('stock_transactions_gieogieo').doc(txId).get()).exists;
    const viec = Object.entries(t.need).map(async ([itemId, qty]) => {
      const txId = suKien + '_ing_' + itemId;
      if (await co(txId)) return;
      const phan = await U.consume.allocate(itemId, qty, undefined, { type: 'drink_waste', id: suKien, note }).catch(() => []);
      try {
        await U.ledger.apply({ itemId, type: 'WASTE', qty: -qty, txId, note, staff: nv.fullName, staffEmployeeId: nv.id,
          deriveFromUnits: phan.length > 0, meta: phan.length ? { ...meta, fifoAllocations: phan } : meta });
      } catch (e) {
        if (phan.length && !(await co(txId).catch(() => true)))
          await U.consume.reverseClaimed('dwfail_' + txId + '_' + Date.now(), itemId, phan).then(() => U.stock.recompute(itemId, U.consts.STOCK_CONTAINERS_COLL)).catch(() => {});
        throw e;
      }
    }).concat(Object.entries(t.needPrep).map(([id, q]) => U.prep.wasteQty(id, q, note, nv, meta, suKien + '_prep_' + id)));
    const kq = await Promise.allSettled(viec);
    const loi = kq.filter(r => r.status === 'rejected');
    if (loi.length) { const e = new Error(loi.length + '/' + kq.length + ' nguyên liệu chưa trừ được — ghi lại'); e.suKien = suKien; e.loi = loi.map(r => String(r.reason && r.reason.message || r.reason)); throw e; }
    return { suKien, ...t };
  };

  // ── Kết ca ───────────────────────────────────────────────────────────────
  N.choGui = () => N.bat ? U.sale.pending() : Promise.resolve(0);
  // Gửi nốt hộp chờ rồi mới chốt tồn. Còn đơn chưa gửi / gửi lỗi / mất mạng thì báo lỗi — nơi gọi không được đi tiếp.
  const han = (p, ms = 20000) => new Promise((ok, loi) => {
    const t = setTimeout(() => loi(new Error('mất mạng hoặc máy chủ chậm')), ms);
    p.then(v => { clearTimeout(t); ok(v); }, e => { clearTimeout(t); loi(e); });
  });
  N.guiHet = async function () {
    canBat();
    await han(Promise.all([...dangKhop.values()]));         // lượt trừ / hoàn topping đang dở phải vào hộp chờ trước
    const kq = await han(guiCho());
    const loi = kq.filter(r => r && r.error);
    if (loi.length) throw new Error(loi.length + ' đơn gửi bị lỗi (' + loi[0].error + ')');
    const con = await U.sale.pending();
    if (con) throw new Error('còn ' + con + ' đơn chưa gửi xong lên máy chủ');
  };
  // Tem / lô còn mở mà mất hồ sơ, lô thiếu hạn dùng: vẫn bán, vẫn cho đóng ngày, để lại một dòng ở «Lệch tem» của Quản lý
  // (mỗi tem một dòng; bấm lại không thêm, không mở lại dòng đã xử lý). Dòng chưa vào sổ thì báo lỗi, chưa đóng ngày.
  N.ketCa = async function () {
    await N.guiHet();
    const kq = await han(U.sale.syncStock());
    const bao = async (x, kind, note) => {
      const m = (x.btp ? D.preps : D.items)[x.itemId] || {};
      if (!await han(U.anomaly.log(kind + '_' + x.unitId, { itemId: x.itemId, itemName: m.name || x.itemId, unit: m.unit || '', qty: 0, kind, note }, { moi: true })))
        throw new Error('chưa ghi được «' + (m.name || x.itemId) + '» vào Lệch tem');
    };
    for (const x of kq.thieuHoSo || []) await bao(x, 'mat_ho_so', (x.btp ? 'Lô ' : 'Tem ') + x.unitId + ' còn mở (' + tron(x.unitBase) + ') nhưng không thấy hồ sơ — kiểm lại ' + (x.btp ? 'lô' : 'tem') + ' này');
    for (const x of kq.thieuHan || []) await bao(x, 'thieu_han', 'Lô ' + (x.code || x.unitId) + ' còn mở (' + tron(x.unitBase) + ') chưa ghi hạn dùng — máy không tự trừ vào lô này khi bán, kiểm lại lô');
    return kq;
  };
  // Thiếu luật máy chủ thì hai máy bán cùng lúc trừ sai mà không báo. Mất mạng (null) = chưa biết, vẫn cho làm.
  N.coLuat = () => U.sale.checkRules().catch(() => null);
  // Trước khi đếm bán thành phẩm: số trừ khi bán nằm ở realtime, đưa về bản lô rồi mới so với số cân.
  N.dongBoBtp = async function (preps) { await N.guiHet(); return han(U.sale.syncStock({ preps })); };
  // Bán không ghi tồn hiển thị: mở màn Kho thì chốt lại theo mã cho đúng số đã bán (tối đa một lần mỗi phút, không chặn màn).
  let tonLuc = 0;
  N.tonMoi = function () {
    if (!N.bat || Date.now() - tonLuc < 60000) return Promise.resolve();
    tonLuc = Date.now();
    return N.choGui().then(n => n ? guiCho() : 0).then(() => U.sale.syncStock()).catch(e => { tonLuc = 0; ghiNhat('chot_ton', e.message); });
  };

  // ── Tồn món dán tem đi theo đơn vừa bán ─────────────────────────────────
  // Đường bán không ghi `currentStock` của món theo mã; đợi tới đóng ngày thì cảnh báo sắp hết bên Quản lý trễ cả ngày.
  // Gom món vừa bán / huỷ rồi chốt nền: sớm nhất sau 1 phút, hai lần cách nhau ít nhất 10 phút (mỗi lần tốn lượt đọc).
  N.nhipTon = { dau: 60000, cach: 600000 };
  const choTon = { items: new Set(), preps: new Set() };
  let henTon = null, tonChot = 0;
  function henChotTon() {
    if (henTon || !(choTon.items.size || choTon.preps.size)) return;
    henTon = root.setTimeout(chotTonCho, Math.max(N.nhipTon.dau, tonChot + N.nhipTon.cach - Date.now()));
  }
  function nhoTon(nl, btp) {
    for (const id of Object.keys(nl || {})) { const it = D.items[id]; if (!it || U.classify.isTemTracked(it)) choTon.items.add(id); }
    for (const id of Object.keys(btp || {})) choTon.preps.add(id);
    henChotTon();
  }
  async function chotTonCho() {
    henTon = null;
    const items = [...choTon.items], preps = [...choTon.preps];
    if (!items.length && !preps.length) return;                 // danh sách rỗng = engine chốt cả ngày
    choTon.items.clear(); choTon.preps.clear(); tonChot = Date.now();
    try {
      if (await U.sale.pending()) await han(guiCho());
      await han(U.sale.syncStock({ items, preps }));
    } catch (e) {
      items.forEach(i => choTon.items.add(i)); preps.forEach(i => choTon.preps.add(i));
      ghiNhat('chot_ton', e.message);
    }
    henChotTon();
  }

  // ── Điểm chưa nối ────────────────────────────────────────────────────────
  // Gọi vào đây là báo rõ, không giả vờ đã ghi.
  N.CHUA_NOI = ['nhanHang', 'kiemKe', 'demDauCa', 'demCuoiCa', 'canLai', 'nauMe', 'xongMe', 'huyMe', 'doiChieuNL'];
  N.ENGINE_CHUA_CO = ['truTonQuayKhiBan'];
  for (const ten of N.CHUA_NOI.concat(N.ENGINE_CHUA_CO))
    N[ten] = () => Promise.reject(new Error(N.ENGINE_CHUA_CO.includes(ten) ? 'engine3 chưa có: ' + ten : 'Chưa nối: ' + ten));

  root.NoiKho = N;
})(window);
