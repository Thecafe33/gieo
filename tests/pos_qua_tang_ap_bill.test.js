// pos.html (The Cafe 33) — áp phiếu quà khách đổi trên App vào bill (sửa 13/10/2026).
// Phiếu đổi trên index.html mang mã riêng TC33-xxxx, không có rewardKey → POS trước đây không tìm ra quà,
// im lặng không giảm, lúc thanh toán vẫn đánh dấu phiếu đã dùng.
'use strict';
const { extract } = require('./lib/extract');
let ok = true;
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) { ok = false; console.log('FAIL', m, JSON.stringify(a), '!=', JSON.stringify(b)); } else console.log('ok', m); };
const src = extract('pos.html', ['giftVoucherResetOld', 'giftVoucherAddToCart', '_escGiftTxt', '_findRewardForGift']);
function make(cache, firestoreHas) {
  const env = { modals: [], scans: 0 };
  const f = new Function('env', [
    '' + `var cart = [], _discountCache = env.cache, _giftVoucherKey = null, _giftVoucherPhone = null, _giftOrderDiscount = null;
    function renderCart() {} function openPickCartModal() {}
    function showAppModal(t, m) { env.modals.push(t); }
    function scanGiftVouchers() { env.scans++; }
    var fstore = { collection: function() { return {
      doc: function() { return { get: function() { return Promise.resolve({ exists: false }); } }; },
      where: function() { return { limit: function() { return { get: function() { return Promise.resolve({ empty: !env.fsHas, docs: env.fsHas ? [{ data: function() { return env.fsHas; } }] : [] }); } }; } }; } }; } };`,
    src,
    'return { get cart() { return cart; }, set cart(v) { cart = v; }, get key() { return _giftVoucherKey; }, giftVoucherAddToCart, _findRewardForGift };'].join('\n'));
  env.cache = cache; env.fsHas = firestoreHas || null;
  return Object.assign(f(env), { env });
}
const BED = { label: 'Voucher +1h sử dụng bed', name: 'Voucher +1h sử dụng bed', type: 'item', value: 15000, targetItems: ['1h bed'], active: true, code: null };
const cache = { gift_A: BED, gift_B: { label: '1 Gấu bông', type: 'fixed', value: 0, active: true } };

(async () => {
  // 1) Đúng ca trong ảnh: 3 × 1h bed, phiếu TC33-Q7BRUM không có rewardKey
  let t = make(cache);
  t.cart = [{ name: '1h bed', size: 'M', price: 15000, qty: 3 }];
  t.giftVoucherAddToCart('0393601460', 'gift_k1', 'Voucher +1h sử dụng bed', 'TC33-Q7BRUM', null);
  await new Promise(r => setTimeout(r, 0));
  const total = t.cart.reduce((s, i) => s + i.price * i.qty, 0);
  eq(total, 30000, 'Phiếu không có rewardKey, mã riêng TC33-… → tìm theo tên quà, giảm 15.000 (45.000 → 30.000)');
  eq(t.cart.map(i => [i.name, i.qty, i.price, !!i._vKey]), [['1h bed', 2, 15000, false], ['1h bed', 1, 0, true]], 'Tách 1 giờ bed thành dòng quà giá 0');
  eq(t.key, 'gift_k1', 'Phiếu được giữ để đánh dấu đã dùng khi thanh toán');

  // 2) Tên khác hoa thường / khoảng trắng vẫn khớp
  eq(!!t._findRewardForGift(cache, 'TC33-XXXX', '  voucher +1h  SỬ DỤNG bed '), true, 'Khớp tên không phân biệt hoa thường, khoảng trắng thừa');
  // 3) Trùng tên → ưu tiên quà đang BẬT
  const dup = { a: Object.assign({}, BED, { active: false, value: 1 }), b: BED };
  eq(t._findRewardForGift(dup, '', BED.label).key, 'b', 'Trùng tên → lấy quà đang BẬT');
  // 4) Mã của quà vẫn ưu tiên trước tên
  eq(t._findRewardForGift({ x: { code: 'C33-ABC', label: 'Khác' }, y: BED }, 'c33-abc', BED.label).key, 'x', 'Khớp mã quà trước, rồi mới tới tên');

  // 5) Không tìm thấy quà → báo, KHÔNG giữ phiếu (để thanh toán không đánh dấu đã dùng)
  t = make({ gift_B: cache.gift_B });
  t.cart = [{ name: '1h bed', size: 'M', price: 15000, qty: 3 }];
  t.giftVoucherAddToCart('0393601460', 'gift_k2', 'Quà đã bị xoá', 'TC33-ZZZ', null);
  await new Promise(r => setTimeout(r, 0));
  eq([t.key, t.env.modals, t.env.scans], [null, ['Không áp được quà'], 1], 'Không có cấu hình → báo "Không áp được quà", bỏ phiếu khỏi bill, làm mới danh sách phiếu');
  eq(t.cart.reduce((s, i) => s + i.price * i.qty, 0), 45000, 'Giỏ giữ nguyên');

  // 6) Phiếu có rewardKey (bản App mới) → dùng thẳng
  t = make(cache);
  t.cart = [{ name: '1h bed', size: 'M', price: 15000, qty: 1 }];
  t.giftVoucherAddToCart('0393601460', 'gift_k3', 'tên bất kỳ', 'TC33-YYY', 'gift_A');
  eq(t.cart.map(i => i.price), [0], 'Phiếu có rewardKey → áp đúng quà');

  console.log(ok ? 'ALL PASS' : 'SOME FAIL');
  process.exit(ok ? 0 : 1);
})();

// 7) Mở lại lịch bed sau khi đã áp quà → autoAddBedItems không được xoá dòng quà / thêm trùng giờ
(() => {
  const src2 = extract('pos.html', ['autoAddBedItems', 'bedHourPrice', 'bedHourName', '_isBedHourLine', '_pushBedHour', '_parseDateKey', '_pushKeyTimeMs', '_bookingCreatedMs', '_bookingStartMs', '_noPrebookFeeReason', '_qgPhiNgan', '_qgTinh', '_mibSoGio', '_soKhachLich']);
  const mk = tail => new Function('cart0', 'bk', 'arg', [
    "var _PUSH_CHARS = '-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz'; var KMM_COLL = 'uu_dai_khach_moi', KMM_TEN = 'Ưu đãi khách mới'; var NO_PREBOOK_MIN = 10, NO_PREBOOK_FEE = 10000, NO_PREBOOK_FEE_NAME = 'Phí không đặt trước';",
    "var NHOM_TEN = 'Giảm 50% giờ đầu'; var QG_MIEN_MS = 5*60000, QG_NGAN_MS = 15*60000, QG_TEN = 'Quá giờ dưới 15 phút';",
    "var MIB_TEN = 'Morning in Bed 9:00–12:00', MIB_GIA = 39000, MIB_HET = '2027-01-31', MIB_NGHI = ['2026-12-24', '2026-12-25', '2027-01-01'];",
    "var DD_TEN = 'Đổi điểm tích luỹ', DD_TOI_DA = 4000; function _ctTatCo() { return false; }",
    'var cart = cart0; var menu = [];',
    'function renderCart() {} function showToast() {}', src2, tail].join('\n'));
  const run = mk('autoAddBedItems(bk || { start: "14:05", end: "16:29" }); return cart;');
  const fail = (m, v) => { console.log('FAIL ' + m, JSON.stringify(v)); process.exitCode = 1; console.log('SOME FAIL'); };
  const sum = c => c.reduce((s, i) => s + i.price * i.qty, 0);
  const after = run([{ name: '1h bed', size: 'M', price: 20000, qty: 2 },
    { name: '1h bed', size: 'M', price: 0, qty: 1, _vKey: 'gift_k1', _giftType: 'item', _originalPrice: 20000, _originalName: '1h bed' }]);
  const hours = after.reduce((s, i) => s + (/1h bed/.test(i.name) ? i.qty : 0), 0);
  const res = [sum(after), hours, after.filter(i => i._vKey).length];
  // [GIÁ BED 19/12] 3 giờ = giờ 1 (20K) + giờ 2 là dòng quà (0đ) + giờ 3 (25K)
  if (JSON.stringify(res) !== JSON.stringify([45000, 3, 1])) fail('Mở lại lịch giữ dòng quà', res);
  else console.log('ok Mở lại lịch bed (3 giờ) sau khi áp quà → 1 × 20.000 + 1 dòng quà + 1 × 25.000, không thêm trùng');
  const fresh = run([]);
  if (JSON.stringify([sum(fresh), fresh.length]) !== JSON.stringify([65000, 2])) fail('Lịch mới', fresh);
  else console.log('ok Lịch 3 giờ chưa áp quà → 2 × 20.000 + 1 × 25.000');
  // [GIÁ BED 19/12] Giờ 1–2: 20K · 3: 25K · 4: 30K · từ giờ 5 +5K mỗi giờ
  const tiers = [1, 2, 3, 4, 5, 6, 7, 8].map(n => sum(run([], { start: '08:00', end: String(8 + n).padStart(2, '0') + ':00' })));
  const expT = [20000, 40000, 65000, 95000, 130000, 170000, 215000, 265000];
  if (JSON.stringify(tiers) !== JSON.stringify(expT)) fail('Bậc giá bed', tiers);
  else console.log('ok Bậc giá bed 1→8 giờ: ' + expT.join(' / '));
  const l8 = run([], { start: '08:00', end: '16:00' }).map(i => [i.name, i.qty, i.price]);
  const expL = [['1h bed', 2, 20000], ['1h bed giờ 3', 1, 25000], ['1h bed giờ 4', 1, 30000], ['1h bed giờ 5', 1, 35000], ['1h bed giờ 6', 1, 40000], ['1h bed giờ 7', 1, 45000], ['1h bed giờ 8', 1, 50000]];
  if (JSON.stringify(l8) !== JSON.stringify(expL)) fail('Dòng bill 8 giờ', l8);
  else console.log('ok Bill 8 giờ: mỗi giờ khác giá một dòng');
  // Lịch tạo ở quầy → đúng 1 dòng phí 10K (mở lại order không cộng trùng), không giảm nhóm dù có giamNhom
  let w = run([], { start: '14:00', end: '15:00', type: 'walk-in', guestCount: 2, giamNhom: 10000 });
  w = run(w, { start: '14:00', end: '15:00', type: 'walk-in', guestCount: 2, giamNhom: 10000 });
  const fee = w.filter(i => i.name === 'Phí không đặt trước');
  if (fee.length !== 1 || fee[0].price !== 10000 || fee[0].qty !== 2 || sum(w) !== 40000 || w.some(i => i.name === 'Giảm 50% giờ đầu')) fail('Phí không đặt trước walk-in 2 khách = 2 × 10K', w);
  else console.log('ok Lịch tại quầy: 1h bed 20.000 + phí 2 × 10.000, không giảm nhóm, mở lại order không cộng trùng');
  const w1 = run([], { start: '14:00', end: '15:00', type: 'walk-in', compName: 'An, Bình' });
  if (sum(w1) !== 50000) fail('walk-in không có guestCount, 2 người đi cùng → 3 khách × 10K', w1);
  // Lịch app nhóm đặt trước: 1 dòng «Giảm 50% giờ đầu» −10K (size Phí), không phí, không cộng trùng khi mở lại
  let g = run([], { start: '14:00', end: '16:00', type: 'app', guestCount: 2, giamNhom: 10000 });
  g = run(g, { start: '14:00', end: '16:00', type: 'app', guestCount: 2, giamNhom: 10000 });
  const gl = g.filter(i => i.name === 'Giảm 50% giờ đầu');
  if (gl.length !== 1 || gl[0].price !== -10000 || gl[0].size !== 'Phí' || sum(g) !== 30000 || g.some(i => i.name === 'Phí không đặt trước')) fail('Giảm nhóm', g);
  else console.log('ok Nhóm đặt trước 2 giờ: 20.000 + 20.000 − 10.000 = 30.000, một dòng giảm');
  // Lịch app đặt sát giờ (không giamNhom) → không phí, không giảm
  const s1 = run([], { date: '14/10/2026', start: '14:00', end: '15:00', type: 'app', guestCount: 2, createdAt: new Date(Date.now() - 60000).toISOString() });
  if (sum(s1) !== 20000) fail('App sát giờ', s1); else console.log('ok Lịch app sát giờ: chỉ giá giờ, không phí');
  // Không cộng dồn: có cả giảm nhóm và ưu đãi khách mới → chỉ giảm nhóm
  const kk = run([], { start: '14:00', end: '15:00', type: 'app', guestCount: 2, giamNhom: 10000, uuDaiMoi: 10000, phone: '0901' });
  if (kk.some(i => i.name === 'Ưu đãi khách mới') || kk.filter(i => i.name === 'Giảm 50% giờ đầu').length !== 1) fail('Không cộng dồn', kk);
  else console.log('ok Giảm nhóm + ưu đãi khách mới → chỉ giảm nhóm');
  // Quá giờ: ≤ 5 phút miễn · 5–<15 phút 15K (giờ 1–4) / 20K (từ giờ 5) · ≥ 15 phút đủ giờ
  const qg = mk('return _qgTinh(arg[0] * 60000, arg[1]);');
  const ca = [[[5, 2], { gio: [], ngan: 0, tien: 0 }], [[5.02, 2], { gio: [], ngan: 3, tien: 15000 }], [[14.98, 2], { gio: [], ngan: 3, tien: 15000 }],
    [[15, 2], { gio: [3], ngan: 0, tien: 25000 }], [[6, 4], { gio: [], ngan: 5, tien: 20000 }], [[10, 3], { gio: [], ngan: 4, tien: 15000 }],
    [[68, 2], { gio: [3], ngan: 4, tien: 40000 }], [[63, 2], { gio: [3], ngan: 0, tien: 25000 }], [[80, 2], { gio: [3, 4], ngan: 0, tien: 55000 }], [[0, 2], { gio: [], ngan: 0, tien: 0 }]];
  ca.forEach(([a, e]) => { const r = qg(null, null, a); if (JSON.stringify(r) !== JSON.stringify(e)) fail('Quá giờ ' + a[0] + ' phút sau ' + a[1] + ' giờ', r); else console.log('ok Quá giờ ' + a[0] + ' phút sau lịch ' + a[1] + ' giờ → ' + r.tien); });
})();
