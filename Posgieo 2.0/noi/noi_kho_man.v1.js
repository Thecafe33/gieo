// Chạy TRONG khung Kho của vỏ. Khung này có engine3 và app Firebase giả lập RIÊNG (cùng cơ sở dữ liệu
// với màn bán): các hàm ghi kho của POS đang chạy (pos_kho_goc.v1.js, nguyên văn) đè lên hàm giả của vỏ,
// còn hàm vẽ màn giữ của vỏ. Không có ?kho=emu thì file này không làm gì.
(function () {
  'use strict';
  const N = window.parent && window.parent.NoiKho;
  const q = window.parent && new URLSearchParams(window.parent.location.search);
  if (!N || q.get('kho') !== 'emu') return;
  const GOC = document.currentScript.src, SDK = 'https://www.gstatic.com/firebasejs/10.13.2/';
  const tai = src => new Promise((ok, loi) => {
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = () => loi(new Error('Không tải được ' + src));
    document.head.append(s);
  });
  const loi = e => toast(String((e && e.message) || e).replace(/[<>&]/g, ''));
  let noi = false;
  const dung = () => { if (!noi) { toast('Kho chưa nối — chưa ghi gì'); return false; } return true; };
  let dangGhi = false;
  const motLan = f => async (...a) => {          // bấm hai lần không ghi hai lần
    if (dangGhi || !dung()) return;
    dangGhi = true;
    try { await f(...a); } catch (e) { loi(e); } finally { dangGhi = false; }
  };

  // Trong lúc đang nối: chặn mọi nút ghi (không để bản giả chạy rồi tưởng đã ghi).
  const chua = () => toast('Kho chưa nối — chưa ghi gì');
  const CHAN = ['submitPoReceive', 'submitStockCount', 'submitNoTemWaste', 'submitPrepWaste', 'submitRefillLine',
    'submitRefillLineFull', 'submitPrepCancel', 'submitPrepFinish', 'confirmPrepStartAfterScan', 'startPrepBatchGate',
    'submitOpenContainer', 'submitFinishContainer', 'submitKhoTx', 'submitFoundLostContainer', 'submitDrinkWaste'];
  const gocVo = {};
  for (const t of CHAN) { gocVo[t] = window[t]; window[t] = chua; }

  // ── Dữ liệu thật thay cho dữ liệu trong bộ nhớ ───────────────────────────
  const D = { items: [], cartons: [] };
  function dongBo() {
    cartons.splice(0, cartons.length, ...D.cartons.map(c => ({
      ...c, place: c.place || 'store', pending: c.labelPrinted === false,
      openPending: !!c.openLabelNeeded && !c.openLabelPrinted
    })));
    refreshItems();
  }
  const veLai = () => { try { dongBo(); _refreshStockUseListIfActive(); } catch (e) { console.warn(e); } };

  async function noiKho() {
    await N.sanSang;
    if (!window.firebase) await tai(SDK + 'firebase-app-compat.js');
    await tai(SDK + 'firebase-database-compat.js');
    await tai(SDK + 'firebase-firestore-compat.js');
    const demo = window.UnitEngine;
    window.UnitEngine = undefined;               // engine3 từ chối nạp khi đã có một UnitEngine khác
    try { await tai(new URL('../../engine3.v1.js', GOC).href); }
    catch (e) { window.UnitEngine = demo; throw e; }
    await tai(new URL('pos_goc.v1.js', GOC).href);
    await tai(new URL('../../data_access.v9.js', GOC).href);
    const app = firebase.initializeApp({ projectId: 'demo-gieo', apiKey: 'demo', databaseURL: 'https://demo-gieo-default-rtdb.firebaseio.com' }, 'noi-kho-man');
    window.db = app.database();
    const st = app.firestore();
    db.useEmulator('127.0.0.1', +q.get('rt') || 9000, { mockUserToken: { sub: 'pos' } });
    st.useEmulator('127.0.0.1', +q.get('fs') || 8080, { mockUserToken: { sub: 'pos' } });
    fstore = st;
    const goc = db.ref.bind(db), maQuan = N.quan.storeId;     // cùng cửa hàng máy đã gắn
    GieoData.install({ fstore: st, db, storeId: maQuan });
    await tai(new URL('pos_kho_goc.v1.js', GOC).href);      // khai báo lại hàm → đè bản giả
    // Cả quán là một kho (23/12): quy tắc refill còn trên máy chủ cũng không áp.
    window.getPrimaryRefillRulePOS = () => null;
    window.refillRulesSnapPOS = async () => ({ docs: [], size: 0, empty: true });
    window.loadRefillRulesCachePOS = async () => {};

    UnitEngine.init({
      app: 'pos', storeId: maQuan, fstore: st, db, rootRef: () => goc(), FieldValue: firebase.firestore.FieldValue, saleCore: true,
      businessDate: () => posDateKey(),
      getItems: () => KHO_ITEMS_CACHE, getPreps: () => PREP_ITEMS_CACHE_POS,
      getRefillRule: id => getPrimaryRefillRulePOS(id),
      getBiggestPackagingUnit: item => parent.PosGoc.getBiggestPackagingUnitPOS(item),
      appFns: { computeOpenExpiry: PosGoc.computeOpenExpiry, posMgrError: PosGoc.posMgrError,
        prepReconClassifyUsage: (...a) => prepReconClassifyUsage(...a), prepReconExtraNeedsReview: (...a) => prepReconExtraNeedsReview(...a) },
      hooks: { notify: m => toast(String(m).replace(/[<>&]/g, '')), report: (...a) => toastAutoReport(...a), fifoChanged: veLai, openUnitsChanged: veLai, closeScanSheet: () => closeStockScanSheet() }
    });

    // Gợi ý nấu và thanh cảnh báo dùng trước CHƯA nối — để trống, không hiện gợi ý giả.
    Object.defineProperty(_prepSug, 'list', { configurable: true, writable: true, value: [] });
    window.prepSugRefresh = window._prepSugLearnLead = window.refreshFifoAlert = async () => {};
    // Lỗi cần người xử lý thì báo Quản lý thật (như POS đang chạy), không chỉ hiện chữ ở quầy.
    window.toastAutoReport = (m, tieu, them) => {
      const chu = String(m).replace(/[<>&]/g, '');
      toast(chu + ' — hệ thống đã tự báo Quản lý');
      posAutoReportManager(tieu || chu, chu, them).catch(e => { console.warn('[tự báo QL]', e); toast(chu + ' — chưa gửi được cảnh báo, hãy báo Quản lý'); });
    };
    window.refreshRecon = () => {};
    document.head.insertAdjacentHTML('beforeend', '<style>#prepSugCard:empty{display:none!important}</style>');

    const nghe = (ref, gan) => new Promise((ok, hong) => ref.onSnapshot(s => { gan(s.docs.map(d => ({ id: d.id, ...d.data() }))); ok(); }, hong));
    const moNhanh = new Promise((ok, hong) => db.ref('active_units_gieogieo').on('value', () => ok(), hong));
    await Promise.all([
      moNhanh,
      nghe(st.collection('inventory_items_gieogieo'), r => { D.items = r; if (noi) veLai(); }),
      // Chỉ tem còn dùng, như POS đang chạy: bảng này giữ cả tem đã hết từ trước tới nay. Quét mã đã hết thì engine tự đọc đúng mã đó.
      nghe(st.collection('stock_containers_gieogieo').where('status', 'in', ['sealed', 'open', 'lost', 'discard_pending']), r => { D.cartons = r; if (noi) veLai(); }),
      nghe(st.collection('prep_items_gieogieo'), r => { PREP_ITEMS_CACHE_POS = r.sort((a, b) => String(a.code || '').localeCompare(String(b.code || ''), 'vi')); })
    ]);
    PREP_VESSELS_CACHE_POS = [];
    PREP_BATCHES_CACHE_POS = []; WASTE_REASONS_CACHE = [];   // danh sách lý do mẫu của vỏ: bỏ, đọc danh sách Quản lý khai
    await Promise.all([ensurePrepVesselsPOS(true), ensureOriginalPacksPOS(true)]);     // biết món nào cân được trước khi vào màn (món cân được thì không có ô gõ tay)
    await loadPrepBatchesPOS();

    for (const t of CHAN) if (window[t] === chua) window[t] = gocVo[t];
    noi = true;
    ganNoi();
    dongBo();
    loadKhoScreen();
  }

  refreshItems = function () {
    KHO_ITEMS_CACHE = D.items.map(x => ({ ...x, locationStock: x.locationStock || {}, packagingUnits: x.packagingUnits || [] }));
  };
  const moKho = loadKhoScreen;
  loadKhoScreen = function (...a) { if (noi) dongBo(); return moKho.apply(this, a); };

  // ── In tem ở màn Kho / Chế biến: đúng hàm của POS đang chạy, máy in nối ở trang chính ──
  async function inMot(ham, o) {
    const T = N.in && N.in.POSTemPrinter;
    if (!T) { toast('Máy in chưa sẵn sàng'); return false; }
    try {
      return await T._enqueue(async () => {
        try { await N.in.temEnsureConnected(); } catch (e) { console.warn('[tem] nối lại lỗi', e); }
        return T[ham](o, 1);
      }) !== false;
    } catch (e) { console.warn('[tem] in lỗi', e); return false; }
  }
  const HONG_IN = 'Chưa in được — kiểm tra máy in tem';
  function ganInTem() {
    const ghiTem = async (id, d) => { try { await UnitEngine.containers.annotate(id, d); return true; } catch (e) { loi(e); return false; } };
    window.printOneStockLabel = async id => { const c = carton(id); if (c) toast(await inMot('printStockLabel', c) ? 'Đã gửi tem ' + c.code : HONG_IN); };
    window.printOnePendingOpenLabel = async id => { const c = carton(id); if (c) toast(await inMot('printOpenLabel', c) ? 'Đã gửi tem mở ' + c.code : HONG_IN); };
    // Tem gia hạn chờ dán (chọn «để dán sau» hoặc đóng app giữa chừng): cả nguyên liệu đang mở lẫn lô bán thành phẩm.
    let loChua = [];
    const chuaDan = () => D.cartons.filter(c => c.status === 'open' && N.temHan.choDan(c)).map(o => ({ loai: 'item', o, ten: o.itemName, ma: o.code }))
      .concat(loChua.map(o => ({ loai: 'prep', o, ten: o.prepName, ma: o.batchCode })));
    const napLo = async () => { loChua = (await fstore.collection('prep_batches_gieogieo').where('status', '==', 'active').get()).docs.map(d => ({ id: d.id, ...d.data() })).filter(b => N.temHan.choDan(b)); };
    const napTemMo = loadPendingOpenLabels;
    loadPendingOpenLabels = async function (...a) { try { await napLo(); } catch (e) { console.warn('[tem gia hạn]', e); } return napTemMo.apply(this, a); };
    const veO = loadKhoScreen;
    const soO = () => { const el = byId('stockLabelBadge'), n = live().filter(c => c.pending || c.openPending).length + chuaDan().length; el.style.display = n ? 'block' : 'none'; el.textContent = n; };
    loadKhoScreen = function (...a) { const kq = veO.apply(this, a); if (noi) { soO(); napLo().then(soO).catch(e => console.warn('[tem gia hạn]', e)); } return kq; };
    // Nút đi theo đúng mã của dòng đang hiện: danh sách mới có thể đã lệch chỗ (máy khác dán xong, chai vừa bán hết).
    let dangVe = [];
    const daInTem = new Map();   // lần gia hạn của tem vừa in ra, giữ qua các lượt vẽ lại danh sách
    const khoaTem = x => x.loai + ':' + x.o.id;
    const dongCho = i => { const d = dangVe[i], x = d && chuaDan().find(v => v.loai === d.loai && v.o.id === d.o.id); if (!x) { toast('Danh sách vừa đổi — xem lại'); renderStockLabelList(); } return x; };
    window.inTemGiaHan = async i => {
      const x = dongCho(i); if (!x) return;
      const lan = (x.o.expiryExtensions || []).at(-1), ok = await N.temHan.in(x.loai, x.o);
      if (ok) daInTem.set(khoaTem(x), lan);
      toast(ok ? 'Đã gửi tem ' + sachMa(x.ma) + ' — dán xong bấm «Đã dán»' : HONG_IN);
    };
    window.daDanGiaHan = motLan(async i => {
      const x = dongCho(i); if (!x) return;
      // Đánh dấu đúng lần gia hạn của tem đã in / đang hiện trên dòng, không phải lần mới nhất vừa nạp về.
      const ds = await N.temHan.daDan(x.loai, { id: x.o.id, expiryExtensions: [daInTem.get(khoaTem(x)) || dangVe[i].lan] }, N.nguoiKho && N.nguoiKho());
      daInTem.delete(khoaTem(x));
      const con = N.temHan.choDan({ expiryExtensions: ds });
      x.o.expiryExtensions = ds; if (con) x.o.expiresAt = ds.at(-1).to; else loChua = loChua.filter(b => b !== x.o);
      toast(con ? N.temHan.MOI_HON : 'Đã ghi nhận dán tem ' + sachMa(x.ma)); renderStockLabelList();
    });
    const sachMa = m => String(m || '').replace(/[<>&]/g, '');
    const NUT = "flex-shrink:0;height:44px;padding:0 14px;border-radius:12px;font-family:'Google Sans',sans-serif;font-size:14px;font-weight:700;cursor:pointer;";
    const khoiChoDan = () => { const ds = dangVe = chuaDan().map(v => ({ ...v, lan: (v.o.expiryExtensions || []).at(-1) })); return !ds.length ? '' : `<div class="wal-section" id="temGiaHanCho" style="margin:0 0 14px;background:#fff5f5;border:1.5px solid #fecaca;">
        <div class="wal-section-title" style="color:#991b1b;">Tem gia hạn · còn ${ds.length} chưa dán</div>
        <div style="font-size:13px;color:#7f1d1d;line-height:1.6;">Hàng đã gia hạn nhưng trên chai / khay vẫn là tem cũ. In, dán đè lên rồi bấm «Đã dán».</div>
        ${ds.map((x, i) => `<div style="padding:11px 0;border-top:1px solid #fecaca;">
          <div style="font-weight:700;font-size:16px;color:#111;">${escHtmlPos(x.ten || '')}</div>
          <div style="font-size:13px;color:#5f6875;margin-bottom:8px;">${escHtmlPos(x.ma || '')} · ${escHtmlPos(stockExpiryLabel(x.o).text || '')}</div>
          <div style="display:flex;gap:8px;"><button onclick="inTemGiaHan(${i})" style="flex:1;${NUT}background:var(--gd);color:#fff;border:0;">In tem</button>
            <button onclick="daDanGiaHan(${i})" style="flex:1;${NUT}background:#fff;color:#15803d;border:1.5px solid #15803d;">Đã dán</button></div>
        </div>`).join('')}</div>`; };
    // Tem gia hạn đã dán: rách / rơi thì in lại ở đây.
    const temMoGoc = renderOpenLabelPendingSection;
    renderOpenLabelPendingSection = () => {
      const ds = D.cartons.filter(c => c.status === 'open' && (c.expiryExtensions || []).length && !N.temHan.choDan(c) && !(c.openLabelNeeded && !c.openLabelPrinted));
      return khoiChoDan() + temMoGoc() + (ds.length ? `<div class="wal-section" id="temGiaHan" style="margin:0 0 14px;">
        <div class="wal-section-title">Tem gia hạn</div>
        <div style="font-size:13px;color:#5f6875;line-height:1.6;">Mã đang mở đã gia hạn và đã dán tem. Tem rách hoặc rơi thì in lại.</div>
        ${ds.map(c => `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 0;border-top:1px solid #F0EDE6;">
          <div style="min-width:0;"><div style="font-weight:700;font-size:15px;">${escHtmlPos(c.itemName || '')}</div>
            <div style="font-size:13px;color:#5f6875;">${escHtmlPos(c.code || '')} · ${escHtmlPos(stockExpiryLabel(c).text || '')}</div></div>
          <button onclick="printOnePendingOpenLabel('${escHtmlPos(c.id)}')" style="flex-shrink:0;height:44px;padding:0 14px;background:#fff;color:var(--gd);border:1.5px solid var(--gd);border-radius:12px;font-family:'Google Sans',sans-serif;font-size:14px;font-weight:700;cursor:pointer;">In lại tem</button>
        </div>`).join('')}</div>` : '');
    };
    window.printAllStockLabels = async () => {
      const ds = STOCK_LABEL_PENDING.slice(); let hong = 0;
      if (!ds.length) return;
      toast('Đang in ' + ds.length + ' tem');
      for (const c of ds) { if (!(await inMot('printStockLabel', c))) hong++; await new Promise(r => setTimeout(r, 700)); }
      toast(hong ? hong + '/' + ds.length + ' tem chưa in được' : 'Đã gửi ' + ds.length + ' tem');
    };
    window.printPrepBatchLabelNow = async (id, n = 1) => {
      const b = PREP_BATCHES_CACHE_POS.find(x => x.id === id);
      if (!b) return toast('Không tìm thấy mẻ');
      for (let i = 0; i < n; i++) if (!(await inMot('printPrepBatchLabel', b))) return toast(HONG_IN);
      toast('Đã gửi ' + n + ' tem · ' + String(b.batchCode || '').replace(/[<>&]/g, ''));
    };
    window.submitOpenLabelPrintNow = async () => {
      const c = _openLabelPrintCtx;
      if (!c) return closeStockScanSheet();
      const ok = await inMot('printOpenLabel', c);
      _openLabelStep = ok ? 'stick' : 'failed';
      renderOpenLabelSheet();
    };
    window.confirmOpenLabelStuck = async () => {
      const c = _openLabelPrintCtx;
      if (!c) return closeStockScanSheet();
      await ghiTem(c.id, { openLabelPrinted: true, openLabelPrintedAt: vnDate().toISOString() });
      deferOpenLabelPrint();
    };
    window.markOpenLabelStuck = async id => {
      if (await ghiTem(id, { openLabelPrinted: true, openLabelPrintedAt: vnDate().toISOString() })) { toast('Đã đánh dấu đã dán'); openStockLabelScreen(); }
    };
    window.posScanAvailable = () => !!(N.in && N.in.posScanAvailable());
    window.posScan = () => N.in ? N.in.posScan() : Promise.resolve({ ok: false, error: 'no-scanner' });
  }

  function ganNoi() {
    ganInTem();
    // Số còn lại của mã đang mở là số trên RT.
    finishContainerRemaining = async function (id, c = carton(id)) {
      const v = (await db.ref('active_units_gieogieo/' + c.itemId + '/' + id + '/unitBase').once('value')).val();
      return Number(v ?? c.unitBase) || 0;
    };
    // Người ký: đúng mã nhân viên và phải đang trong ca (luật POS) — N.kyNhanVien do noi_ca cung cấp.
    resolveStaffPinAndCheckin = async o => {
      if (!N.kyNhanVien) { toast('Đang tải dữ liệu nhân viên'); return null; }
      return N.kyNhanVien(byId(o + 'Pin').value, nguoiHien);
    };
    // Một mình trong ca, hoặc người mở ca đang làm việc đầu ca: ô PIN thành «Người thực hiện», có nút «Đổi người» (giống POS đang chạy).
    let nguoiHien = '';
    currentSignerPOS = () => { const e = N.nguoiKho && N.nguoiKho(); if (!e) return null; nguoiHien = e.id; return { id: e.id, fullName: escHtmlPos(e.fullName) }; };
    const nguoi = async o => (await resolveStaffPinAndCheckin(o)) || null;
    // Gõ PIN thì hiện đúng tên nhân viên thật (vỏ còn để bảng PIN mẫu).
    window.onPinFieldInput = o => {
      const pin = byId(o + 'Pin').value, ten = pin.length === 4 && N.tenTheoPin ? N.tenTheoPin(pin) : '';
      byId(o + 'Confirm').textContent = ten || (pin.length === 4 ? 'Sai mã PIN nhân viên' : '');
    };

    // Mở mã / báo hết: dùng đúng submitOpenContainer, submitFinishContainer của POS đang chạy (pos_kho_goc) — không viết lại ở đây.
    submitKhoTx = motLan(async () => {
      const c = khoTxState.scannedContainer;
      if (!c) return toast('Quét mã trước');
      if (!byId('ktxDiscardAck').checked) return toast('Xác nhận đúng mã trước khi huỷ');
      const lyDo = reasonFor('ktx'); if (!lyDo) return;
      const who = await nguoi('ktxStaff'); if (!who) return;
      const chu = chuLyDo('ktx');
      await N.huyMa(c.id, lyDo, who, { taiKho: byId('ktxLoc')?.value === 'store' });
      wasteDone('item'); daGhi([['Đã huỷ', (c.itemName || '') + ' · mã ' + (c.code || c.id)], ['Lý do', chu], ['Người ghi', who.fullName]]);
    });
    submitFoundLostContainer = motLan(async id => {
      const who = await nguoi('foundLostStaff'); if (!who) return;
      await N.timLai(id, who);
      toast('Đã khôi phục ' + carton(id).code); openStockCountScreen();
    });
    // Ghi hao hụt xong: hộp «Đã ghi» của vỏ nói rõ đã ghi gì, đứng yên tới khi bấm «Xong». Thiếu lý do thì ghi đỏ ngay dưới ô.
    const chuLyDo = pre => { const s = byId(pre + 'ReasonSelect'); return s && s.value !== '__other__' ? s.selectedOptions[0].textContent.trim() : (byId(pre + 'Reason') || {}).value || ''; };
    const thieuLyDo = pre => {
      const s = byId(pre + 'ReasonSelect'), o = s && s.value !== '__other__' ? s : byId(pre + 'Reason'); if (!o) return;
      const cho = o.closest('.hh-sel') || o; let l = cho.nextElementSibling;
      if (!l || !l.classList.contains('thieu-ly')) {
        l = document.createElement('div'); l.className = 'thieu-ly'; l.style.cssText = 'color:#e0313b;font-size:13px;margin:6px 8px 0'; cho.after(l);
        for (const x of [s, byId(pre + 'Reason')]) if (x) x.addEventListener('input', () => { l.textContent = ''; });
      }
      l.textContent = 'Phải ghi lý do'; cho.scrollIntoView({ block: 'center' });
    };
    const luc = () => { const d = new Date(Date.now() + 7 * 3600000).toISOString(); return d.slice(11, 16); };
    const daGhi = dong => N.daGhi ? N.daGhi('Đã ghi hao hụt', [...dong, ['Lúc', luc()]]) : toast('Đã ghi hao hụt');
    // Hàm của vỏ trả về mã lý do (và hỏng khi quán chưa khai lý do nào) → trả đúng chữ như POS đang chạy ghi sổ.
    reasonFor = pre => { const v = chuLyDo(pre).trim(); if (!v) { thieuLyDo(pre); toast('Phải ghi lý do'); } return v; };
    wasteDone = target => {
      if (target !== 'item') return void showScreen('khoScreen');
      Object.assign(khoTxState, { scannedContainer: null, ntw: null, ntwFilter: '' }); refreshItems(); renderKhoTxForm();
    };
    // Hàm nguyên văn của POS chỉ báo bằng thông báo nhanh: đón câu «✅ …» để đưa vào hộp «Đã ghi».
    const donKq = (f, pre) => async (...a) => {
      const goc = window.toast, ly = chuLyDo(pre), kq = [];
      window.toast = m => { m = String(m); if (m.startsWith('✅')) return void kq.push(m.replace(/^✅\s*(Đã ghi (hao hụt|huỷ) )?/, '')); if (/lý do/.test(m)) thieuLyDo(pre); goc(m); };
      try { await f(...a); } finally { window.toast = goc; }
      if (kq.length) daGhi([['Đã huỷ', kq[0].split(' — ')[0]], ['Thiệt hại', ((kq[0].split(' — thiệt hại ')[1]) || '')], ['Lý do', ly]]);
    };
    submitNoTemWaste = donKq(submitNoTemWaste, 'ntw');
    submitPrepWaste = donKq(submitPrepWaste, 'pw');

    // Tem lô bán thành phẩm cũng có mã QR (như tem kho). Quét ở màn hao hụt — mục nào cũng được — thì nhảy đúng tới lô đó.
    const sachMa = m => String(m || '').replace(/[<>&]/g, '').trim().toUpperCase();
    const loTheoMa = async ma => {
      const s = await fstore.collection('prep_batches_gieogieo').where('batchCode', '==', ma).get();
      const ds = s.docs.map(d => ({ id: d.id, ...d.data() }));
      return ds.find(b => b.status === 'active' && Number(b.qtyRemaining) > 0) || ds[0] || null;
    };
    const moLoHuy = b => {
      const ma = sachMa(b.batchCode);
      if (!(b.status === 'active' && Number(b.qtyRemaining) > 0)) return toast('Lô ' + ma + ' đã hết hoặc đã huỷ');
      if (!PREP_ITEMS_CACHE_POS.some(p => p.id === b.prepId)) return toast('Chưa tải được bán thành phẩm của lô ' + ma + ' — mở lại màn này');
      if (!PREP_BATCHES_CACHE_POS.some(x => x.id === b.id)) PREP_BATCHES_CACHE_POS.push(b);
      // Cùng món thì giữ nguyên số đang nhập ở các lô khác; đổi món mới dọn (như khi chọn trong danh sách).
      if (khoTxState.prepId !== b.prepId) { khoTxState.prepId = b.prepId; _pwWeighings = {}; _pwChoice = {}; khoTxState.target = ''; }
      if (khoTxState.target !== 'prep' || !byId('pwSt_' + b.id)) { khoTxState.target = 'prep'; renderKhoTxForm(); }
      const the = byId('pwSt_' + b.id) && byId('pwSt_' + b.id).closest('.hh-w');
      if (the) { the.style.outline = '3px solid #0c3f79'; the.scrollIntoView({ block: 'center' }); }
      toast('Đã chọn lô ' + ma);
    };
    const quetMa = async () => {
      const r = await posScan();
      if (!r.ok && r.error !== 'cancelled') toast('⚠️ ' + posScanErrorText(r.error));
      return r;
    };
    window.quetLoHuy = async () => {
      const r = await quetMa(); if (!r.ok) return;
      const ma = sachMa(r.code), b = await loTheoMa(ma);
      if (b) return moLoHuy(b);
      toast(await UnitEngine.codes.find(ma) ? 'Mã ' + ma + ' là nguyên liệu — quét ở mục «Nguyên liệu»' : 'Không tìm thấy lô ' + ma);
    };
    const quetNlGoc = window.scanIngredientForWaste;
    window.scanIngredientForWaste = async () => {
      const that = window.posScan, r = await that();
      const b = r.ok ? await loTheoMa(sachMa(r.code)) : null;
      if (b) return moLoHuy(b);
      window.posScan = async () => r;                       // đã quét rồi: đưa đúng kết quả cho hàm cũ, không mở máy quét lần hai
      try { await quetNlGoc(); } finally { window.posScan = that; }
    };
    // ── Quét nối tiếp: cổng nguyên liệu nguyên trước khi nấu, và kiểm kê ───
    const hienRo = el => !!(el && el.getClientRects().length && (!window.frameElement || window.frameElement.getClientRects().length));
    const chay1 = (f, r) => {                    // đã quét rồi: đưa đúng kết quả cho hàm cũ, không mở máy quét lần hai
      const that = window.posScan; window.posScan = async () => r;
      try { return f(); } finally { window.posScan = that; }
    };
    const noiTiep = (nhan, conO) => N.quetNoi ? N.quetNoi({ quet: () => posScan(), nhan, conO, bao: m => toast(m) }) : posScan().then(nhan);
    const nauGoc = window.prepStartGateScan;
    const thieu = () => prepStartScanState ? prepStartScanState.requirements.filter(x => x.scannedIds.length < x.required) : [];
    const daQuet = () => prepStartScanState ? prepStartScanState.requirements.reduce((a, x) => a + x.scannedIds.length, 0) : 0;
    window.prepStartGateScan = itemId => noiTiep(async r => {
      const con = thieu();
      if (!con.length) return false;
      // Cầm gói nào quét gói đó: mã thuộc nguyên liệu nào còn thiếu thì ghi vào đúng dòng đó.
      const c = r.ok ? await UnitEngine.codes.find(r.code) : null;
      const dong = con.find(x => c && x.itemId === c.itemId) || con.find(x => x.itemId === itemId) || con[0];
      const truoc = daQuet();
      await chay1(() => nauGoc(dong.itemId, r.ok ? { c } : undefined), r);   // tra mã một lần
      return daQuet() > truoc && thieu().length > 0;        // đủ mã thì hàm cũ đã tự bắt đầu nấu
    }, () => thieu().length > 0 && hienRo(document.querySelector('[onclick^="prepStartGateScan"]')));
    const kkGoc = window.stockCountScan;
    window.stockCountScan = () => noiTiep(async r => {
      const truoc = stockCountState.scannedLog.length, xet = stockCountState.inMismatchReview;
      await chay1(kkGoc, r);
      if (!(stockCountState.scannedLog.length > truoc)) return false;
      // Đếm mù: không để lộ còn bao nhiêu mã → cứ mở lại tới khi bấm quay lại. Màn «Kiểm tra lại» đã liệt kê mã thiếu → hết thì thôi.
      return !xet || (stockCountState.inMismatchReview && stockCountState.mismatches.length > 0);
    }, () => hienRo(document.getElementById('stockCountBody')));
    const veHuyBtpGoc = window.renderPrepWasteForm;
    window.renderPrepWasteForm = () => `<div class="hh-tiles" style="grid-template-columns:1fr">${_hhTile('quetLoHuy()', 'Quét mã lô', 'Tem trên khay, hũ', true, HH_QR_SVG)}</div>` + veHuyBtpGoc();
    let suKienDoLy = null;
    const topDoLy = () => Object.entries(khoTxState.drinkToppings || {}).map(([id, sl]) => ({ id, name: (TOPPINGS.find(t => t.id === id) || {}).name || id, qty: Number(sl) || 1 }));
    // Xem trước tính bằng đúng định mức thật (vỏ đang để số mẫu). Vẫn chỉ hiện số loại + tiền, không lộ định lượng.
    window._drinkWasteConsumption = async (m, size, sl) => {
      const r = N.dinhMucDoLy({ mon: m.id, ten: m.name, size, sl, tops: topDoLy(), khongLy: !!khoTxState.drinkNoCup });
      return { agg: r.need, prepAgg: r.needPrep, skipped: r.skipped, missingRecipe: r.thieuMon };
    };
    submitDrinkWaste = motLan(async () => {
      const sl = byId('dwQty').valueAsNumber;
      if (!(sl > 0 && Number.isInteger(sl))) return toast('Nhập số ly hợp lệ');
      const lyDo = reasonFor('dw'); if (!lyDo) return;
      const who = await nguoi('dwStaff'); if (!who) return;
      const mon = _drinkWasteMenu().find(m => m.id === khoTxState.drinkId);
      if (!mon) return toast('Chưa chọn món');
      const tops = topDoLy();
      if (N.dinhMucDoLy({ mon: mon.id, ten: mon.name, size: khoTxState.drinkSize, sl, tops, khongLy: !!khoTxState.drinkNoCup }).thieuMon)
        return toastAutoReport('Món/size này chưa khai định mức — chưa ghi được', 'Đổ ly: món chưa khai định mức', { ref: mon.id + '_' + khoTxState.drinkSize });
      const chu = chuLyDo('dw'), dong = [['Đã đổ', sl + ' ly ' + mon.name + (khoTxState.drinkSize && khoTxState.drinkSize !== '-' ? ' ' + khoTxState.drinkSize : '')], ['Topping', tops.map(t => t.name + (t.qty > 1 ? ' ×' + t.qty : '')).join(', ')], ['Lý do', chu], ['Người ghi', who.fullName]];
      const khoa = JSON.stringify([mon.id, khoTxState.drinkSize, sl, tops, lyDo]);
      try {
        await N.huyDoUong({ mon: mon.id, ten: mon.name, size: khoTxState.drinkSize, sl, tops, khongLy: !!khoTxState.drinkNoCup, lyDo, nv: who,
          suKien: suKienDoLy && suKienDoLy.khoa === khoa ? suKienDoLy.id : undefined });
      } catch (e) { if (e.suKien) suKienDoLy = { khoa, id: e.suKien }; throw e; }
      suKienDoLy = null; wasteDone('drink'); daGhi(dong);
    });

    // Bản giả lập chưa nối kho ảnh: báo rõ thay vì lặng lẽ bỏ ảnh phiếu nhận.
    window.poReceiveUploadPhotos = async () => { if (poReceiveState.photoFiles.length) toast('Ảnh phiếu chưa lưu được ở bản thử'); return []; };
    // Việc đầu ca của vỏ nghe «bắt đầu nấu» / «nấu xong».
    const batDau = window._startPrepBatchImpl;
    window._startPrepBatchImpl = async function (...a) {
      const n = PREP_BATCHES_CACHE_POS.length;
      await batDau.apply(this, a);
      if (PREP_BATCHES_CACHE_POS.length > n) parent.nauTienDo('bat-dau');
    };
    const xong = window._submitPrepFinishImpl;
    window._submitPrepFinishImpl = async function (...a) {
      const id = _finishingBatchId;
      await xong.apply(this, a);
      const b = PREP_BATCHES_CACHE_POS.find(x => x.id === id);
      if (b && b.status === 'active') parent.nauTienDo('xong');
    };
    window.moHoanThanhNau = async function () {
      await openPrepBatchScreen();
      const b = PREP_BATCHES_CACHE_POS.find(x => x.status === 'cooking');
      if (b) openPrepFinishForm(b.id);
    };

    // [MẤT MẠNG] Ghi kho lúc đứt kết nối thì treo tới khi nối lại: nút bận mãi, các nút kho khác im theo.
    // Chưa có mạng thì chờ tối đa 4 giây rồi báo, chưa ghi gì. Phải bọc SAU CÙNG (các nút đã gắn xong ở trên).
    let coMang = false;
    db.ref('.info/connected').on('value', s => { coMang = s.val() !== false; });
    const choMang = () => new Promise(ok => { let n = 0; const t = setInterval(() => { if (coMang || ++n >= 20) { clearInterval(t); ok(coMang); } }, 200); });
    const dangCho = new Set();   // bấm thêm trong lúc chờ nối thì không xếp hàng: có mạng chỉ chạy một lần
    for (const t of CHAN) {
      const f = window[t];
      if (typeof f === 'function') window[t] = (...a) => {
        if (coMang) return f(...a);
        const k = t + JSON.stringify(a);
        if (dangCho.has(k)) return;
        dangCho.add(k);
        return choMang().then(ok => { dangCho.delete(k); return ok ? f(...a) : toast('Đang mất mạng — chưa ghi gì. Có mạng rồi bấm lại'); });
      };
    }
  }

  // Chưa nối xong thì chưa cho vào màn con: vào sớm sẽ thấy danh sách trống và nằm im như vậy.
  const khoaO = v => document.querySelectorAll('.kho-tile').forEach(o => { o.disabled = v; o.style.opacity = v ? '.45' : ''; });
  khoaO(true);
  window.khoSanSang = noiKho().then(() => { window.khoNoi = true; khoaO(false); });
  window.khoSanSang.catch(e => loi('Không nối được kho: ' + e.message));
})();
