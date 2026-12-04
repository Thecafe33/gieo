// bed_no_nhom.v1.js — nợ phí bed TC33 gắn cho cả nhóm (người đặt ↔ người đi cùng), trả 1 lần, dò lịch cũ.
const { makeFake } = require('./lib/fakefb');
const N = require('../bed_no_nhom.v1.js');
let ok = true; const chk = (c, m, x) => { console.log((c ? 'ok ' : 'FAIL ') + m + (c || x === undefined ? '' : ' → ' + JSON.stringify(x))); if (!c) ok = false; };
chk(JSON.stringify(N.tachSdt('0901 111 222, 0902333444; 0901111222, abc, 84903444555')) === JSON.stringify(['0901111222', '0902333444', '0903444555']), 'tách SĐT người đi cùng (bỏ trùng / số lạ, 84 → 0)');
(async () => {
  const f = makeFake(), fs = f.fstore, C = p => fs.collection('customers').doc(p);
  const A = '0901000001', B = '0902000002', D = '0903000003';
  await C(A).set({ name: 'A', pendingCancelFee: 20000, pendingCleanFee: 30000, pendingFee: 5000 });
  await C(B).set({ name: 'B' });
  await C(D).set({ name: 'D', pendingBedPickFee: 10000 });
  chk((await N.noNhom(fs, B)).length === 0, 'chưa nối nhóm → B không thấy nợ của A');
  // A đặt bed, B đi cùng → nối 2 chiều
  chk(await N.ghiNhom(fs, A, 'Bé B ' + B, '2026-11-20') === 1, 'A đặt, B đi cùng → nối 1 cặp');
  let nb = await N.noNhom(fs, B);
  chk(nb.length === 1 && nb[0].sdt === A && nb[0].fees.length === 2 && nb[0].fees.reduce((s, x) => s + x.amount, 0) === 50000, 'B đặt lịch mới → thấy nợ của A: huỷ muộn 20K + vệ sinh 30K (không lấy pendingFee cũ)', nb);
  chk((await N.noNhom(fs, A)).length === 0, 'A đặt → B không nợ gì → không cộng');
  // người đi cùng của lịch đang mở + người đi cùng mặc định trên hồ sơ (chiều ngược)
  nb = await N.noNhom(fs, B, { themSdt: D });
  chk(nb.length === 2 && nb.some(x => x.sdt === D), 'lịch đang mở của B ghi D đi cùng → cộng cả nợ của D');
  const dsKhach = [{ phone: D, compPhone: B, pendingBedPickFee: 10000 }];
  nb = await N.noNhom(fs, B, { dsKhach, khach: p => (p === D ? dsKhach[0] : null) });
  chk(nb.some(x => x.sdt === D && x.fees[0].field === 'pendingBedPickFee'), 'D có «người đi cùng mặc định» là B → B thấy nợ chọn ô bed của D');
  // trả 1 lần → xoá ở hồ sơ người nợ
  await N.xoaNo(fs, [{ sdt: A, field: 'pendingCancelFee' }, { sdt: A, field: 'pendingCleanFee' }]);
  const a = (await C(A).get()).data();
  chk(a.pendingCancelFee === 0 && a.pendingCleanFee === 0 && a.pendingFee === 5000, 'trả xong → xoá đúng 2 khoản ở hồ sơ A, khoản khác giữ nguyên');
  chk((await N.noNhom(fs, B)).length === 0, 'đã trả → B không bị tính lại (không thu 2 lần)');
  // dò lịch cũ
  const f2 = makeFake(), fs2 = f2.fstore, db2 = f2.db;
  const d0 = new Date(Date.now() + 7 * 3600e3), k = d0.toISOString().slice(0, 10), [y, m, d] = k.split('-');
  await db2.ref('bedBookings/' + y + '/' + m + '/' + d).set({ b1: { phone: A, compPhone: B }, b2: { phone: D, compPhone: '' } });
  const old = new Date(d0.getTime() - 40 * 864e5).toISOString().slice(0, 10), [y2, m2, dd2] = old.split('-');
  await fs2.collection('bedBookings_archive').doc(y2).collection(m2).doc(dd2).set({ bookings: { z: { phone: D, compPhone: A } } });
  const r = await N.quetLichSu(db2, fs2, 60);
  const lA = (await fs2.collection('bed_no_nhom').doc(A).get()).data().lien;
  chk(r && r.cap === 2 && lA[B] && lA[D], 'dò lịch cũ (RT + bản lưu trữ) → nối A–B, A–D', { r, lA });
  chk((await N.quetLichSu(db2, fs2, 60)) === null, 'đã dò 1 lần → không dò lại');
  console.log(ok ? 'ALL PASS' : 'SOME FAIL'); process.exit(ok ? 0 : 1);
})().catch(e => { console.log('FAIL lỗi: ' + e.stack); process.exit(1); });
