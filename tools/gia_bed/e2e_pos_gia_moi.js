// E2E pos.html (TC33): giá bed 19/12 — giờ 1–2: 20K, giờ 3: 25K, giờ 4: 30K, từ giờ 5 +5K; nhóm ≥ 2 người đặt trước
// → dòng «Giảm 50% giờ đầu» −10K; phí 10K chỉ cho lịch tạo tại quầy; quá giờ: ≤ 5 phút miễn, 5–<15 phút 15K (giờ 1–4) /
// 20K (từ giờ 5), ≥ 15 phút đủ giờ; đổi điểm (doiDiem) → dòng «Đổi điểm tích luỹ»; điểm tích không tính ăn vặt (_diemTich). Firebase giả (tools/tet/e2e/mockfb.js), đồng hồ cố định 14:00 giờ VN, chặn mạng ngoài.
//   node tools/gia_bed/e2e_pos_gia_moi.js
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..');
let mock = fs.readFileSync(path.join(ROOT, 'tools/tet/e2e/mockfb.js'), 'utf8').replace('update(d){ FS[key][id]=', 'update(d){ FS[key]=FS[key]||{}; FS[key][id]=');
mock += "\nfirebase.database.ServerValue={TIMESTAMP:0}; firebase.firestore.FieldValue={delete(){return null;},serverTimestamp(){return null;},increment(n){return n;},arrayUnion(){return [];}};";
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1366, height: 820 } });
  await p.clock.install({ time: new Date('2026-12-19T07:00:00Z') });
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
    const hm = d => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    const lich = x => Object.assign({ phone: '0912000111', name: 'Lan', bedId: 2, start: '14:00', end: '16:00', date: '19/12/2026', type: 'app', createdAt: new Date(Date.now() - 3600e3).toISOString() }, x);
    // 1) Giá theo giờ
    chk([1, 2, 3, 4, 5, 6, 7].map(bedHourPrice).join() === '20000,20000,25000,30000,35000,40000,45000', 'giá giờ 1→7: 20/20/25/30/35/40/45K');
    cart = []; autoAddBedItems(lich({ end: '18:00' })); await sleep(200);
    chk(sum() === 95000 && cart.filter(i => _isBedHourLine(i.name)).length === 3, 'lịch 4 giờ → 2×20K + 25K + 30K = 95.000, 3 dòng giờ', [sum(), cart]);
    // 2) Nhóm đặt trước
    cart = []; autoAddBedItems(lich({ guestCount: 2, giamNhom: 10000 })); await sleep(200);
    const g = cart.filter(i => i.name === NHOM_TEN);
    chk(g.length === 1 && g[0].price === -10000 && g[0].size === 'Phí' && sum() === 30000, 'nhóm đặt trước 2 giờ → dòng «Giảm 50% giờ đầu» −10.000, tổng 30.000', cart);
    chk(_isKhacLine(NHOM_TEN, 'Phí') && _isKhacLine(QG_TEN, 'Phí'), 'dòng giảm nhóm + phí quá giờ thuộc nhóm «khác»');
    autoAddBedItems(lich({ guestCount: 2, giamNhom: 10000 })); await sleep(200);
    chk(cart.filter(i => i.name === NHOM_TEN).length === 1, 'mở lại lịch → không nhân đôi dòng giảm');
    cart = []; autoAddBedItems(lich({ guestCount: 2 })); await sleep(200);
    chk(!cart.some(i => i.name === NHOM_TEN || i.name === 'Phí không đặt trước') && sum() === 40000, 'nhóm đặt sát giờ (không giamNhom) → không giảm, không phí', cart);
    // 3) Phí chỉ cho lịch tại quầy
    cart = []; autoAddBedItems(lich({ type: 'walk-in', isWalkIn: true, guestCount: 2, giamNhom: 10000, end: '15:00' })); await sleep(200);
    chk(cart.some(i => i.name === 'Phí không đặt trước' && i.price === 10000 && i.qty === 2) && !cart.some(i => i.name === NHOM_TEN) && sum() === 40000, 'lịch tại quầy 2 khách → phí 2 × 10.000, không giảm nhóm', cart);
    cart = []; autoAddBedItems(lich({ guestCount: 1, createdAt: new Date(Date.now() - 60e3).toISOString(), end: '15:00' })); await sleep(200);
    chk(!cart.some(i => i.name === 'Phí không đặt trước') && sum() === 20000, 'đi 1 người đặt qua app sát giờ → không phí', cart);
    // 3b) Đổi điểm (doiDiem): đủ điểm → dòng giảm; thiếu điểm → tự gỡ; lịch tại quầy bỏ qua; tối đa 4.000
    const KH = id => fstore.collection('customers').doc(id);
    await KH('0912000111').set({ total_points: 21000 });
    cart = []; autoAddBedItems(lich({ doiDiem: 3000 })); await sleep(300);
    const dd = cart.filter(i => i.name === DD_TEN);
    chk(dd.length === 1 && dd[0].price === -3000 && dd[0].size === 'Phí' && sum() === 37000 && _ddDaDung(cart) === 3000, 'lịch đổi 3.000 điểm, khách có 21.000 → dòng «Đổi điểm tích luỹ» −3.000', cart);
    chk(_isKhacLine(DD_TEN, 'Phí'), 'dòng đổi điểm thuộc nhóm «khác»');
    autoAddBedItems(lich({ doiDiem: 3000 })); await sleep(300);
    chk(cart.filter(i => i.name === DD_TEN).length === 1, 'mở lại lịch → không nhân đôi dòng đổi điểm');
    await KH('0912000111').set({ total_points: 2500 });
    cart = []; autoAddBedItems(lich({ doiDiem: 3000 })); await sleep(300);
    chk(!cart.some(i => i.name === DD_TEN), 'khách không còn đủ điểm → tự gỡ dòng', cart);
    await KH('0912000111').set({ total_points: 21000 });
    cart = []; autoAddBedItems(lich({ doiDiem: 9000 })); await sleep(300);
    chk(_ddDaDung(cart) === 4000, 'doiDiem lớn hơn 4.000 → chỉ đổi 4.000', cart);
    cart = []; autoAddBedItems(lich({ doiDiem: 3000 })); await sleep(300);
    const w0 = window.__WRITES.length;
    _ddTruDiem({ total: sum(), itemsArray: cart.map(i => ({ name: i.name, size: i.size, price: i.price, qty: i.qty })) }, 'Khách vãng lai', lich({ doiDiem: 3000 }));
    await sleep(300);
    const ghi = window.__WRITES.slice(w0).filter(x => x[1] === 'customers' && x[2] === '0912000111' && x[3] && 'total_points' in x[3]).map(x => x[3].total_points);   // mock: increment(n) = n
    chk(JSON.stringify(ghi) === JSON.stringify([-3000]), 'thanh toán → trừ 3.000 điểm ở SĐT của lịch (kể cả bill ghi khách vãng lai)', ghi);
    cart = []; autoAddBedItems(lich({ type: 'walk-in', isWalkIn: true, doiDiem: 3000 })); await sleep(300);
    chk(!cart.some(i => i.name === DD_TEN), 'lịch tại quầy → không đổi điểm', cart);
    // 3c) Điểm tích: 100đ = 5 điểm trên số tiền thực trả, không tính ăn vặt
    const menu0 = menu; menu = [{ name: 'Bánh tráng trộn', type: 'Ăn vặt', priceM: 20000 }, { name: 'Trà đào', type: 'Trà', priceM: 30000 }];
    const its = [{ name: 'Trà đào', size: 'M', price: 30000, qty: 1 }, { name: 'Bánh tráng trộn', size: 'M', price: 20000, qty: 2 }, { name: '1h bed', size: 'M', price: 20000, qty: 1 }, { name: DD_TEN, size: 'Phí', price: -4000, qty: 1 }];
    chk(_diemTich(86000, its) === Math.floor((86000 - 40000) / 100) * 5, 'bill 86.000 có 40.000 ăn vặt → tích 2.300 điểm', _diemTich(86000, its));
    chk(_diemTich(15000, [{ name: 'Bánh tráng trộn', price: 20000, qty: 1 }, { name: 'Giảm', size: 'Phí', price: -5000, qty: 1 }]) === 0, 'bill toàn ăn vặt → 0 điểm (không âm)');
    menu = menu0;
    // 4) Quá giờ qua màn kết thúc lịch thật
    const calls = []; window.proceedToCheckoutFlow = bk => calls.push('flow'); window.calculateAndSaveCheckout = () => calls.push('free');
    const tra = async (gio, qua) => {   // lịch `gio` giờ, kết thúc cách đây `qua` phút → cart sau khi bấm tự cộng
      const now = vnDate(), en = new Date(now.getTime() - qua * 60000), st = new Date(en.getTime() - gio * 3600000);
      cart = []; calls.length = 0; handleBedCheckout(lich({ start: hm(st), end: hm(en) })); await sleep(100);
      const fee = (document.getElementById('sco-fee') || {}).innerText || '';
      if (calls[0] !== 'free') confirmCheckoutAuto(); await sleep(150);
      return { fee, calls: calls.slice(), lines: cart.map(i => [i.name, i.price]), tong: sum() };
    };
    let r = await tra(2, 3);
    chk(r.calls[0] === 'free' && r.lines.length === 0, 'quá 3 phút → miễn phí, kết thúc thẳng', r);
    r = await tra(2, 8);
    chk(r.tong === 15000 && r.lines.length === 1 && r.lines[0][0] === QG_TEN && /15,000|15\.000/.test(r.fee), 'lịch 2 giờ, quá 8 phút → 15.000 (dòng «Quá giờ dưới 15 phút»)', r);
    r = await tra(4, 7);
    chk(r.tong === 20000 && r.lines[0][0] === QG_TEN, 'lịch 4 giờ, quá 7 phút (lấn giờ 5) → 20.000', r);
    r = await tra(2, 20);
    chk(r.tong === 25000 && r.lines.length === 1 && r.lines[0][0] === '1h bed giờ 3', 'lịch 2 giờ, quá 20 phút → đủ giờ 3 = 25.000', r);
    r = await tra(2, 68);
    chk(r.tong === 40000 && r.lines.length === 2, 'lịch 2 giờ, quá 1 giờ 08 → giờ 3 (25K) + 15K = 40.000', r);
    return out;
  });
  R.forEach(x => console.log(x));
  if (errs.length) console.log('Lỗi trang:', errs.slice(0, 3).join(' | '));
  const n = R.filter(x => x.startsWith('FAIL')).length; console.log('FAIL: ' + n + ' / ' + R.length);
  await b.close(); process.exit(n ? 1 : 0);
})();
