// E2E pos.html (TC33): ưu đãi khách mới −10K — lịch App có nhãn uuDaiMoi → bill có dòng giảm; voucher đã dùng → tự gỡ;
// thanh toán đơn có giờ bed → đóng voucher uu_dai_khach_moi/{sđt}. Firebase giả (tools/tet/e2e/mockfb.js), chặn mạng ngoài.
//   node tools/uu_dai/e2e_pos_uu_dai_moi.js
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..');
let mock = fs.readFileSync(path.join(ROOT, 'tools/tet/e2e/mockfb.js'), 'utf8').replace('update(d){ FS[key][id]=', 'update(d){ FS[key]=FS[key]||{}; FS[key][id]=');
mock += "\nfirebase.database.ServerValue={TIMESTAMP:0}; firebase.firestore.FieldValue={delete(){return null;},serverTimestamp(){return null;},increment(n){return n;},arrayUnion(){return [];}};";
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1366, height: 820 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.dismiss());
  await p.route('**/*', r => { const u = r.request().url();
    if (u.includes('firebase-app-compat')) return r.fulfill({ contentType: 'application/javascript', body: mock });
    if (u.includes('firebasejs')) return r.fulfill({ contentType: 'application/javascript', body: '' });
    if (u.startsWith('file:')) return r.continue(); return r.abort(); });
  await p.goto('file://' + ROOT + '/pos.html'); await p.waitForTimeout(2500);
  const R = await p.evaluate(async () => {
    const out = []; const chk = (c, m, x) => out.push((c ? 'ok   ' : 'FAIL ') + m + (c || x === undefined ? '' : ' → ' + JSON.stringify(x)));
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const N = '0987654321', K = id => fstore.collection('uu_dai_khach_moi').doc(id);
    const dong = () => cart.filter(i => i.name === 'Ưu đãi khách mới');
    const lich = (x) => Object.assign({ phone: N, start: '14:00', end: '16:00', date: '19/12/2026', type: 'app', createdAt: new Date(Date.now() - 3600e3).toISOString() }, x);
    await K(N).set({ trangThai: 'con', ten: 'Trần Lan' });
    cart = []; autoAddBedItems(lich({ uuDaiMoi: 10000 })); await sleep(300);
    chk(dong().length === 1 && dong()[0].price === -10000 && dong()[0].size === 'Phí', 'lịch có nhãn khách mới + voucher còn → bill có dòng −10.000đ', dong());
    chk(cart.some(i => _isBedHourLine(i.name)), 'vẫn đủ dòng giờ bed');
    autoAddBedItems(lich({ uuDaiMoi: 10000 })); await sleep(300);
    chk(dong().length === 1, 'mở lại lịch → không nhân đôi dòng giảm', dong().length);
    chk(_isKhacLine('Ưu đãi khách mới', 'Phí'), 'dòng giảm thuộc nhóm «khác» (không trừ doanh thu nước)');
    cart = []; autoAddBedItems(lich({})); await sleep(300);
    chk(dong().length === 0, 'lịch không có nhãn → không giảm');
    // thanh toán đơn chỉ có nước → voucher còn nguyên
    _kmmDong({ itemsArray: [{ name: 'Bạc xỉu', price: 29000, qty: 1 }] }, N, null); await sleep(200);
    chk((await K(N).get()).data().trangThai === 'con', 'đơn không có giờ bed → voucher còn');
    // thanh toán lịch bed đầu tiên (giữ dòng giảm) → đóng voucher
    cart = []; autoAddBedItems(lich({ uuDaiMoi: 10000, id: 'L1' })); await sleep(300);
    _kmmDong({ itemsArray: cart.map(i => ({ name: i.name, price: i.price, qty: i.qty })) }, N, lich({ uuDaiMoi: 10000, id: 'L1' })); await sleep(200);
    let d = (await K(N).get()).data();
    chk(d.trangThai === 'da_dung' && d.coGiam === true && d.lich === 'L1', 'thanh toán lịch bed đầu tiên → đóng voucher, ghi có giảm', d);
    // lịch thứ 2 vẫn mang nhãn → POS tự gỡ dòng giảm
    cart = []; autoAddBedItems(lich({ uuDaiMoi: 10000, id: 'L2' })); await sleep(400);
    chk(dong().length === 0, 'voucher đã dùng → lịch sau tự gỡ dòng giảm', dong());
    // nhân viên xoá dòng giảm (khách lách luật) → thanh toán vẫn đóng voucher
    const M = '0977000111'; await K(M).set({ trangThai: 'con' });
    cart = []; autoAddBedItems(lich({ phone: M, uuDaiMoi: 10000 })); await sleep(300);
    cart = cart.filter(i => i.name !== 'Ưu đãi khách mới');
    _kmmDong({ itemsArray: cart.map(i => ({ name: i.name, price: i.price, qty: i.qty })) }, M, lich({ phone: M, uuDaiMoi: 10000 })); await sleep(200);
    d = (await K(M).get()).data();
    chk(d.trangThai === 'da_dung' && d.coGiam === false, 'nhân viên xoá dòng giảm → thanh toán xong voucher vẫn đóng', d);
    return out;
  });
  R.forEach(x => console.log(x));
  if (errs.length) console.log('Lỗi trang:', errs.slice(0, 3).join(' | '));
  const n = R.filter(x => x.startsWith('FAIL')).length; console.log('FAIL: ' + n + ' / ' + R.length);
  await b.close(); process.exit(n ? 1 : 0);
})();
