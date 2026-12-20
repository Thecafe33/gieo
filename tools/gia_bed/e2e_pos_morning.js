// E2E pos.html (TC33): Morning in Bed 20/12 — lịch App mang mib, thứ 2 – thứ 6 (tới hết 31/1/2027, nghỉ 24/12, 25/12, 1/1),
// bắt đầu 9:00 – 9:59 → các giờ trong khung 9:00 – 12:00 gộp một dòng 39K size «Phí» (chỉ khi rẻ hơn giá lẻ), giờ sau 12:00 tính tiếp bậc;
// không thêm dòng giảm nhóm; ưu đãi khách mới vẫn áp. Firebase giả (tools/tet/e2e/mockfb.js), đồng hồ cố định, chặn mạng ngoài.
//   node tools/gia_bed/e2e_pos_morning.js
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..');
let mock = fs.readFileSync(path.join(ROOT, 'tools/tet/e2e/mockfb.js'), 'utf8').replace('update(d){ FS[key][id]=', 'update(d){ FS[key]=FS[key]||{}; FS[key][id]=');
mock += "\nfirebase.database.ServerValue={TIMESTAMP:0}; firebase.firestore.FieldValue={delete(){return null;},serverTimestamp(){return null;},increment(n){return n;},arrayUnion(){return [];}};";
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1366, height: 820 } });
  await p.clock.install({ time: new Date('2026-12-21T01:00:00Z') });   // 8:00 sáng thứ 2 giờ VN
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.dismiss());
  await p.route('**/*', r => { const u = r.request().url();
    if (u.includes('firebase-app-compat')) return r.fulfill({ contentType: 'application/javascript', body: mock });
    if (u.includes('firebasejs')) return r.fulfill({ contentType: 'application/javascript', body: '' });
    if (u.startsWith('file:')) return r.continue(); return r.abort(); });
  await p.goto('file://' + ROOT + '/pos.html'); await p.waitForTimeout(2500);
  const R = await p.evaluate(async () => {
    const out = []; const chk = (c, m, x) => out.push((c ? 'ok   ' : 'FAIL ') + m + (c || x === undefined ? '' : ' → ' + JSON.stringify(x)));
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const sum = () => cart.reduce((s, i) => s + i.price * i.qty, 0);
    const mibL = () => cart.filter(i => i.name === MIB_TEN);
    const lich = x => Object.assign({ phone: '0912000111', name: 'Lan', bedId: 2, start: '09:00', end: '12:00', date: '21/12/2026', type: 'app', mib: 39000 }, x);
    const chay = async x => { cart = []; autoAddBedItems(lich(x)); await sleep(200); };

    await chay({});
    chk(mibL().length === 1 && mibL()[0].price === 39000 && mibL()[0].size === 'Phí' && sum() === 39000 && !cart.some(i => _isBedHourLine(i.name)),
      'T2 9:00–12:00 → một dòng «Morning in Bed» 39.000, không còn dòng giờ', cart);
    chk(_isKhacLine(MIB_TEN, 'Phí'), 'dòng Morning in Bed thuộc nhóm «khác»');
    autoAddBedItems(lich({})); await sleep(200);
    chk(mibL().length === 1 && sum() === 39000, 'mở lại lịch → không nhân đôi', cart);
    await chay({ end: '13:00' });
    chk(sum() === 69000 && cart.some(i => i.name === '1h bed giờ 4' && i.price === 30000), '9:00–13:00 → 39K + giờ 4 (30K) = 69.000', cart);
    await chay({ start: '09:45', end: '12:00' });
    chk(sum() === 39000 && mibL().length === 1, '9:45–12:00 (3 giờ làm tròn) → 39.000', cart);
    await chay({ start: '09:30', end: '11:30' });
    chk(sum() === 39000 && mibL().length === 1, '9:30–11:30 (2 giờ, giá lẻ 40K) → 39.000', cart);
    await chay({ end: '10:00' });
    chk(sum() === 20000 && !mibL().length, '9:00–10:00 (giá lẻ 20K rẻ hơn) → tính giá giờ', cart);
    await chay({ guestCount: 2, giamNhom: 10000 });
    chk(!cart.some(i => i.name === NHOM_TEN) && sum() === 39000, 'có cả giamNhom → không cộng giảm 50% nhóm', cart);
    await fstore.collection(KMM_COLL).doc('0912000111').set({ trangThai: 'con' });
    await chay({ uuDaiMoi: 10000 }); await sleep(200);
    chk(mibL().length === 1 && cart.some(i => i.name === KMM_TEN && i.price === -10000) && sum() === 29000, 'Morning in Bed + ưu đãi khách mới −10K → 29.000', cart);
    for (const [x, m] of [[{ date: '26/12/2026' }, 'thứ 7'], [{ date: '27/12/2026' }, 'chủ nhật'], [{ date: '24/12/2026' }, '24/12'], [{ date: '25/12/2026' }, '25/12'],
      [{ date: '01/01/2027' }, '1/1'], [{ date: '01/02/2027' }, 'sau 31/1/2027'], [{ start: '10:00', end: '13:00' }, 'bắt đầu 10:00'], [{ start: '08:30', end: '11:30' }, 'bắt đầu 8:30'],
      [{ type: 'walk-in', isWalkIn: true }, 'lịch tại quầy'], [{ mib: undefined }, 'lịch không mang mib']]) {
      await chay(x);
      chk(!mibL().length && sum() === (x.type ? 75000 : 65000), m + ' → tính giá giờ bình thường', cart);
    }
    await chay({ date: '29/01/2027' });
    chk(mibL().length === 1, 'thứ 6 29/1/2027 → vẫn áp', cart);
    await chay({ date: '2026-12-22' });
    chk(mibL().length === 1, 'ngày dạng YYYY-MM-DD → vẫn nhận', cart);
    cart = [{ name: '1h bed', size: 'M', price: 0, qty: 1, _vKey: 'v1', _originalName: '1h bed' }]; autoAddBedItems(lich({})); await sleep(200);
    chk(!mibL().length, 'lịch đã có giờ quà → tính như thường (không gộp)', cart);
    await chay({});
    addBedHourToCart(_bedBookedHours('09:00', '12:00') + 1);
    chk(sum() === 69000 && cart.some(i => i.name === '1h bed giờ 4'), 'gia hạn thêm 1 giờ sau Morning in Bed → giờ 4 (30K)', cart);
    return out;
  });
  R.forEach(x => console.log(x));
  if (errs.length) console.log('Lỗi trang:', errs.slice(0, 3).join(' | '));
  const n = R.filter(x => x.startsWith('FAIL')).length; console.log('FAIL: ' + n + ' / ' + R.length);
  await b.close(); process.exit(n ? 1 : 0);
})();
