// Chạy TRONG khung Kho của vỏ: thay các hàm giả bằng lời gọi lớp nối. Hình dạng màn giữ nguyên.
(function () {
  'use strict';
  const N = window.parent && window.parent.NoiKho;
  if (!N || new URLSearchParams(window.parent.location.search).get('kho') !== 'emu') return;
  const loi = e => toast(String((e && e.message) || e).replace(/[<>&]/g, ''));
  const dung = () => { if (!N.bat) { toast('Kho chưa nối — chưa ghi gì'); return false; } return true; };
  let dangGhi = false;
  const motLan = f => async (...a) => {          // bấm hai lần không ghi hai lần
    if (dangGhi || !dung()) return;
    dangGhi = true;
    try { await f(...a); } catch (e) { loi(e); } finally { dangGhi = false; }
  };

  function dongBo() {
    cartons.splice(0, cartons.length, ...N.du.cartons.map(c => ({
      ...c, place: c.place || 'store', pending: c.labelPrinted === false,
      openPending: !!c.openLabelNeeded && !c.openLabelPrinted
    })));
    refreshItems();
  }
  refreshItems = function () {
    KHO_ITEMS_CACHE = Object.values(N.du.items).map(x => ({
      ...x, locationStock: x.locationStock || {}, packagingUnits: x.packagingUnits || [] }));
  };
  async function nguoi(o) {
    const s = await resolveStaffPinAndCheckin(o);
    return s || null;
  }

  UnitEngine.codes.find = async code => { if (!dung()) return null; const c = await N.timMa(code); dongBo(); return c && cartons.find(x => x.id === c.id) || c; };
  UnitEngine.codes.reprint = async (id, info) => { const r = await N.inLai(id, { id: info.staffId }, info.reason); dongBo(); return r; };
  UnitEngine.containers.annotate = (id, v) => N.daIn(id, v.labelPrinted).catch(loi);
  UnitEngine.ledger = { apply: tx => N.soKho(tx), transfer: o => N.chuyenKho(o) };
  // Số còn lại của mã đang mở là số trên RT.
  finishContainerRemaining = async function (id) {
    const c = carton(id);
    const v = (await N.db.ref('active_units_gieogieo/' + c.itemId + '/' + id + '/unitBase').once('value')).val();
    return Number(v ?? c.unitBase) || 0;
  };

  submitOpenContainer = motLan(async (id, override) => {
    const lyDo = byId('openOverrideReason')?.value.trim();
    if (override && !lyDo) return toast('Nhập lý do mở thêm hộp');
    const who = await nguoi('openCtStaff');
    if (!who) return;
    const kq = await N.moMa(id, who, override ? { lyDo } : {});
    if (kq !== 'ok') return toast(kq === 'taken' ? 'Mã này đã được mở ở máy khác' : 'Không tìm thấy mã này');
    dongBo(); _refreshStockUseListIfActive();
    openOpenLabelPrintSheet({ ...carton(id), openPending: true });
  });
  submitFinishContainer = motLan(async (id, daQuet) => {
    const xacNhan = byId('finishPositiveWasteAck');
    if (xacNhan && !xacNhan.checked) return toast('Xác nhận lượng còn lại');
    const who = await nguoi('finishCtStaff');
    if (!who) return;
    const lyDo = daQuet ? 'scanned' : (document.querySelector('[name=finishReason]:checked')?.value || 'khong_ro');
    await N.baoHet(id, who, lyDo, daQuet);
    dongBo(); closeStockScanSheet(); _refreshStockUseListIfActive(); toast('Đã báo hết');
  });
  submitKhoTx = motLan(async () => {
    const c = khoTxState.scannedContainer;
    if (!c) return toast('Quét mã trước');
    if (!byId('ktxDiscardAck').checked) return toast('Xác nhận đúng mã trước khi huỷ');
    const lyDo = reasonFor('ktx'); if (!lyDo) return;
    const who = await nguoi('ktxStaff'); if (!who) return;
    await N.huyMa(c.id, lyDo, who, { taiKho: byId('ktxLoc')?.value === 'store' });
    dongBo(); wasteDone('item');
  });
  submitFoundLostContainer = motLan(async id => {
    const who = await nguoi('foundLostStaff'); if (!who) return;
    await N.timLai(id, who);
    dongBo(); toast('Đã khôi phục ' + carton(id).code); openStockCountScreen();
  });
  let suKienDoLy = null;
  submitDrinkWaste = motLan(async () => {
    const sl = byId('dwQty').valueAsNumber;
    if (!(sl > 0 && Number.isInteger(sl))) return toast('Nhập số ly hợp lệ');
    const lyDo = reasonFor('dw'); if (!lyDo) return;
    const who = await nguoi('dwStaff'); if (!who) return;
    const mon = _drinkWasteMenu().find(m => m.id === khoTxState.drinkId);
    const tops = Object.entries(khoTxState.drinkToppings || {}).map(([id, q]) => ({ id, name: (TOPPINGS.find(t => t.id === id) || {}).name || id, qty: Number(q) || 1 }));
    const khoa = JSON.stringify([mon.id, khoTxState.drinkSize, sl, tops, lyDo]);
    try {
      await N.huyDoUong({ mon: mon.id, ten: mon.name, size: khoTxState.drinkSize, sl, tops, khongLy: !!khoTxState.drinkNoCup, lyDo, nv: who,
        suKien: suKienDoLy && suKienDoLy.khoa === khoa ? suKienDoLy.id : undefined });
    } catch (e) { if (e.suKien) suKienDoLy = { khoa, id: e.suKien }; throw e; }
    suKienDoLy = null; wasteDone('drink');
  });

  // Việc chưa nối: báo rõ, KHÔNG giả vờ đã ghi.
  const chua = () => toast('Chưa nối kho — chưa ghi gì');
  submitPoReceive = submitStockCount = submitNoTemWaste = submitPrepWaste = chua;
  submitRefillLine = submitRefillLineFull = submitPrepCancel = chua;
  submitPrepFinish = async () => chua();
  confirmPrepStartAfterScan = chua;

  const moKho = loadKhoScreen;
  loadKhoScreen = function (...a) { if (N.bat) dongBo(); return moKho.apply(this, a); };
  N.sanSang.then(() => {
    dongBo();
    N.khiDoi(() => { try { dongBo(); _refreshStockUseListIfActive(); } catch (e) { console.warn(e); } });
    loadKhoScreen();
  }).catch(() => {});
})();
