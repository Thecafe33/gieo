// gau_noel_giangsinh.v6.js — v6 (28/11 chủ dự án chốt): cặp ly cao–thấp, phần gấu của cặp = gấu của ngày × giá cặp ÷ doanh thu ngày,
// 40% phần đó quay ngẫu nhiên; khách đã trúng 1 con ×0,4, 2 con ×0,2, từ 3 con không trúng (trừ bill trên 8 ly); ống may mắn +10% mỗi lượt trượt
// (đủ 100% chắc trúng, ống về 0), trúng cách khác → ống chia đôi; SĐT bị chặn; bớt kho; tab quản lý không lộ kết quả lượt chưa quay.
const { makeFake } = require('./lib/fakefb');
let ok = true; const chk = (c, m, x) => { console.log((c ? 'ok ' : 'FAIL ') + m + (c || x === undefined ? '' : ' → ' + JSON.stringify(x))); if (!c) ok = false; };
delete require.cache[require.resolve('../gau_noel_giangsinh.v6.js')];
const G = require('../gau_noel_giangsinh.v6.js');
const at = iso => Date.parse(iso + '+07:00');
const setNow = iso => G._setOffset(at(iso) - Date.now());
const seq = arr => { const a = arr.slice(); return () => (a.length ? a.shift() : 0.999); };
const near = (a, b, e) => Math.abs(a - b) < (e || 1e-6);
G.apCfg({ bat: true });

// ── bắt cặp ly cao nhất + thấp nhất
let c = G.catBill([20000, 25000, 35000, 40000]);
chk(c.L === 2 && c.cap[0].v === 60000 && c.cap[1].v === 60000, '4 ly 20/25/35/40K → cặp (40+20) và (35+25) = 60K mỗi cặp', c.cap);
c = G.catBill([20000, 30000, 50000]);
chk(c.L === 1 && c.cap[0].v === 70000, '3 ly: bỏ ly giá giữa → cặp 50K + 20K = 70K');
c = G.catBill([15000, 20000, 25000, 30000, 35000, 40000, 45000, 50000]);
chk(c.L === 3 && c.cap.length === 3 && c.cap.every(x => x.v === 65000), '8 ly: 4 cặp, giữ tối đa 3 lượt');
chk(G.catBill([30000]).L === 0 && G.catBill([]).L === 0, '1 ly / không ly: không lượt');

// ── gấu của ngày + doanh thu
let v = G.khoV4({ tong: 100, phat: 0 }, '2026-11-28');
v.laiTB = 500000;   // số liệu v5 mang sang (chỉ có lãi TB)
let h = G.sangNgay(v, '2026-11-28');
chk(near(v.dtTB, 500000 * G.CFG.dtTuLai) && near(h.gauHom, 80 / 25), 'nhận tiếp v5: doanh thu TB = lãi TB × 1,6; gấu của ngày = 80 ÷ 25 ngày còn tới 23/12', [v.dtTB, h.gauHom]);
h.dt = 1000000; h = G.sangNgay(v, '2026-11-29');
chk(near(v.dtTB, 0.75 * 800000 + 0.25 * 1000000), 'sang ngày: doanh thu TB trung bình trượt');
const dtTruoc = v.dtTB; h.dt = 50000; G.sangNgay(v, '2026-11-30');
chk(v.dtTB === dtTruoc, 'ngày doanh thu < 30% TB (máy còn trang cũ / nghỉ) → không kéo doanh thu TB xuống');

// v6 lên giữa ngày: hôm nay dạng v5 (không có dt / gauHom) → bổ sung, giữ số đã phát
v = G.khoV4({ tong: 100, phat: 0 }, '2026-11-28'); v.laiTB = 400000;
v.hom = { key: '2026-11-28', lai: 120000, du: 1.2, phat: 2, chac: 1, rho: 0.07, x2: false };
h = G.sangNgay(v, '2026-11-28');
chk(h.phat === 2 && h.lai === 120000 && h.dt === 0 && h.gauHom > 0, 'v6 lên giữa ngày: giữ số đã phát hôm nay, thêm doanh thu + gấu của ngày', h);

// ── xác suất ngẫu nhiên 1 cặp = 40% × gấu của ngày × giá cặp ÷ doanh thu ngày
const ms = at('2026-11-28T10:00:00');
const pCap = (daTrung, rr, gia) => {
  const vv = G.khoV4({ tong: 100, phat: 0 }, '2026-11-28'); vv.dtTB = 2000000;
  const r = G.bocThuan6({ daTrung: daTrung || 0 }, vv, { gia: gia || [30000, 30000] }, ms, seq([rr]));
  return { k: r.luot[0] && r.luot[0].k, p: 0.4 * (80 / 25) * (gia ? gia.reduce((a, b) => a + b, 0) : 60000) / 2000000 };
};
let q = pCap(0, 0);
chk(near(q.p, 0.4 * 3.2 * 0.03) && pCap(0, q.p - 1e-6).k === 'rand' && !pCap(0, q.p + 1e-6).k, 'cặp 60K, doanh thu ngày 2tr, gấu ngày 3,2 → 40% × 3,2 × 3% ≈ 3,84%', q.p);
const q2 = pCap(0, 0, [20000, 80000]);
chk(near(q2.p, q.p * 100 / 60), 'cặp 100K → tỉ lệ gấp 100/60 cặp 60K (theo giá cặp)');
chk(pCap(1, q.p * 0.4 - 1e-6).k === 'rand' && !pCap(1, q.p * 0.4 + 1e-6).k, 'đã trúng 1 con → còn 40% tỉ lệ');
chk(pCap(2, q.p * 0.2 - 1e-6).k === 'rand' && !pCap(2, q.p * 0.2 + 1e-6).k, 'đã trúng 2 con → còn 20% tỉ lệ');
chk(!pCap(3, 0).k, 'đã trúng 3 con → không trúng ngẫu nhiên nữa (rand 0)');
// doanh thu hôm nay vượt TB → phần của mỗi cặp nhỏ lại (không phát lố ngày đông)
v = G.khoV4({ tong: 100, phat: 0 }, '2026-11-28'); v.dtTB = 100000;
G.sangNgay(v, '2026-11-28').dt = 900000;
let r = G.bocThuan6({}, v, { gia: [30000, 30000] }, ms, seq([0.999]));
chk(near(v.hom.du, 3.2 * 60000 / 960000), 'doanh thu hôm nay đã vượt TB → chia theo doanh thu thật của ngày', v.hom.du);

// ── trong cùng bill: trúng lượt đầu thì lượt sau giảm ngay
v = G.khoV4({ tong: 100, phat: 0 }, '2026-11-28'); v.dtTB = 2000000;
r = G.bocThuan6({}, v, { gia: [30000, 30000, 30000, 30000] }, ms, seq([0, 0.03]));
chk(r.luot[0].k === 'rand' && !r.luot[1].win, 'bill 4 ly: lượt 1 trúng → lượt 2 chỉ còn 40% (rand 0,03 > 1,5%) → trượt', r.luot);

// ── ống may mắn: +10% mỗi lượt trượt, lượt thứ 10 chắc trúng (ống về 0); trúng cách khác → ống chia đôi
v = G.khoV4({ tong: 100, phat: 0 }, '2026-11-28'); v.dtTB = 2000000;
let ong = 0, lan = 0, kq = null;
for (lan = 1; lan <= 10; lan++) { r = G.bocThuan6({ ong: ong }, v, { gia: [30000, 30000] }, ms, seq([0.999])); ong = r.ong; kq = r.luot[0].k; if (kq) break; }
chk(lan === 10 && kq === 'pity' && ong === 0, '9 lượt trượt → lượt thứ 10 chắc trúng (ống), ống về 0', [lan, kq, ong]);
r = G.bocThuan6({ ong: 3400 }, v, { gia: [30000, 30000] }, ms, seq([0.999]));
chk(near(r.ong, 3400 + 1700), 'lượt trượt cộng 10% ống (1.700đ = 10% × 17K)');
r = G.bocThuan6({ ong: 8000 }, v, { gia: [30000, 30000] }, ms, seq([0]));
chk(r.luot[0].k === 'rand' && r.ong === 4000, 'trúng ngẫu nhiên → ống chia đôi, lượt trúng không cộng 10% (bản cũ vẫn tăng ống khi trúng)');
r = G.bocThuan6({ ong: 8000, daTrung: 1 }, v, { gia: [30000, 30000] }, ms, seq([0.999]));
chk(near(r.ong, 9700), 'khách đã có 1 con, lượt trượt → ống vẫn +10%');
r = G.bocThuan6({ ong: 15300, daTrung: 2 }, v, { gia: [30000, 30000] }, ms, seq([0.999]));
chk(r.luot[0].k === 'pity' && r.ong === 0, 'khách đã có 2 con, ống 90% + lượt trượt → chắc trúng');
r = G.bocThuan6({ ong: 15300, daTrung: 3 }, v, { gia: [30000, 30000] }, ms, seq([0.999]));
chk(!r.luot[0].win && r.ong === 15300, 'khách từ 3 con: ống đứng yên, không trúng');
r = G.bocThuan6({ ong: 4000 }, v, { gia: Array(6).fill(30000) }, ms, seq([0, 0.999, 0.999]));
chk(r.luot[0].k === 'rand' && near(r.ong, 2000 + 3400), 'bill 6 ly: lượt 1 trúng (ống 4000 → 2000), 2 lượt sau trượt +10% mỗi lượt', r);

// ── ×2 Thứ 2 / Thứ 4: chỉ bù đúng số thiếu của tuần trước rồi tắt
v = G.khoV4({ tong: 200, phat: 0 }, '2026-11-25'); v.dtTB = 2000000;
G.sangNgay(v, '2026-11-25'); v.tuan.du = 6.4; v.tuan.phat = 2;
h = G.sangNgay(v, '2026-11-30');
chk(h.x2 && v.boostCon['2026-11-30'] === 4, 'tuần trước thiếu 4,4 → Thứ 2 ×2, cần bù 4');
const msT2 = at('2026-11-30T10:00:00');
for (let i = 0; i < 4; i++) G.bocThuan6({}, v, { gia: [30000, 30000] }, msT2, seq([0]));
chk(v.boostCon['2026-11-30'] === 0, 'trúng ngẫu nhiên 4 con trong ngày ×2 → đã bù đủ');
const pThuong = 0.4 * v.hom.gauHom * 60000 / Math.max(2000000, v.hom.dt + 60000);
r = G.bocThuan6({}, v, { gia: [30000, 30000] }, msT2, seq([pThuong * 1.5]));
chk(!r.luot[0].win, 'bù đủ → hết ×2 ngay trong ngày (rand 1,5 × tỉ lệ thường trượt)');
chk(G.sangNgay(v, '2026-12-02').x2 === false, 'Thứ 4 không ×2 nữa vì đã bù đủ');
v = G.khoV4({ tong: 200, phat: 0 }, '2026-11-25'); v.boost = { '2026-11-23': true }; v.tuanTruoc = { wk: '2026-11-16', du: 5, phat: 1, x2: true }; v.tuan = { wk: '2026-11-23', du: 0, phat: 0 };
chk(G.sangNgay(v, '2026-11-25').x2 && v.boostCon['2026-11-23'] === 4, 'tuần ×2 bật từ v5 → số cần bù = thiếu tuần trước (4)');

// ── chắc trúng
r = G.bocThuan6({}, v, { gia: Array(6).fill(30000) }, ms, seq([0.999, 0.999, 0.999]));
chk(r.luot[2].k === 'big' && r.luot.filter(x => x.win).length === 1, 'bill 6 ly, khách chưa trúng: lượt cuối chắc trúng (giữ luật cũ)');
r = G.bocThuan6({ daTrung: 2 }, v, { gia: Array(6).fill(30000) }, ms, seq([0.999, 0.999, 0.999]));
chk(r.luot[2].k === 'big', 'khách đã có 2 con: bill 6 ly vẫn chắc trúng');
r = G.bocThuan6({ daTrung: 3 }, v, { gia: Array(8).fill(30000) }, ms, seq([0, 0, 0]));
chk(r.luot.every(x => !x.win), 'khách đã có 3 con, bill 8 ly → không trúng gì');
r = G.bocThuan6({ daTrung: 3 }, v, { gia: Array(9).fill(30000) }, ms, seq([0, 0, 0]));
chk(r.luot.filter(x => x.win).length === 1 && r.luot[2].k === 'big8', 'khách đã có 3 con, bill TRÊN 8 ly (9 ly) → tự trúng 1 con');
r = G.bocThuan6({ daTrung: 4 }, v, { gia: [30000, 30000], bed160: true }, ms, seq([0]));
chk(r.luot.every(x => !x.win), 'đã có từ 3 con: bed 160K cũng không trúng');
r = G.bocThuan6({ chan: true, ong: 16999 }, v, { gia: Array(10).fill(30000), bed160: true }, ms, seq([0, 0, 0]));
chk(r.luot.length === 3 && r.luot.every(x => !x.win), 'SĐT bị chặn: vẫn có lượt, không trúng gì (kể cả 10 ly, bed, ống đầy)');

// ── giao dịch (Firestore giả)
(async () => {
  const f = makeFake();
  G.init({ fstore: f.fstore, FieldValue: f.FieldValue });
  const docK = async s => (await f.fstore.collection('gau_noel_2026_kho').doc(s).get()).data();
  const docC = async p => (await f.fstore.collection('gau_noel_2026').doc(p).get()).data();
  setNow('2026-11-28T10:00:00');
  await f.fstore.collection('gau_noel_2026_kho').doc('_cfg').set({ bat: true });
  await G.datKho('xofa', 206);
  await f.fstore.collection('gau_noel_2026_kho').doc('xofa').set({ phat: 9 }, { merge: true });
  // khách A: 2 bill, trúng 2 con (chưa quay) → ống, đếm đã trúng
  let x = await G.boc({ store: 'xofa', sdt: '0901000001', bill: 'x1', gia: [30000, 30000] }, seq([0]));
  chk(x.trung === 1 && (await docC('0901000001')).ong === 0, 'bill đầu trúng (ống 0 chia đôi = 0)');
  x = await G.boc({ store: 'xofa', sdt: '0901000001', bill: 'x2', gia: [30000, 30000] }, seq([0.03]));
  chk(x.trung === 0, 'bill sau: khách đã trúng 1 con → tỉ lệ còn 40% (rand 0,03 trượt)');
  x = await G.boc({ store: 'xofa', sdt: '0901000001', bill: 'x3', gia: [30000, 30000] }, seq([0]));
  chk(x.trung === 1 && Object.values((await docC('0901000001')).luot).every(l => l.v === 6 || l.v === undefined), 'rand 0 vẫn trúng con thứ 2; lượt ghi dấu v6');
  // tab quản lý: lượt chưa quay KHÔNG lộ kết quả
  let D = await G.dashboard();
  let ka = D.khach.find(z => z.sdt === '0901000001');
  chk(ka && ka.chuaQuay === 3 && ka.trung === 0 && ka.cho === 0 && ka.ong === null && !ka.nghi.length && D.quan.xofa.trungHom === 0,
    'dashboard: 3 lượt chưa quay → trúng 0, chờ nhận 0, ống ẩn, không cờ nghi ngờ, «hôm nay quay trúng» 0', ka);
  await G.mo('0901000001', 'xofa_x1_0');
  D = await G.dashboard(); ka = D.khach.find(z => z.sdt === '0901000001');
  chk(ka.trung === 1 && ka.cho === 1 && ka.chuaQuay === 2 && D.quan.xofa.trungHom === 1, 'khách quay lượt trúng → mới hiện trúng 1, chờ nhận 1', ka);
  // chặn SĐT: lượt chưa quay đang trúng (x3) bị thu hồi, gấu về kho
  const kTruoc = await docK('xofa');
  const ch = await G.chanSdt('0901000001', 'quanly');
  let k = await docK('xofa'), kh = await docC('0901000001'), l3 = kh.luot['xofa_x3_0'];
  chk(ch.traVe === 1 && !l3.win && !l3.code && !l3.opened && l3.chan && k.phat === kTruoc.phat - 1 && k.v4.thuong === kTruoc.v4.thuong + 1,
    'chặn: lượt chưa quay đang trúng → thành lượt chưa quay không trúng, mã huỷ, trả 1 gấu về kho', { ch, l3 });
  chk(kh.luot['xofa_x1_0'].win && kh.qua[kh.luot['xofa_x1_0'].code], 'lượt đã quay trúng giữ nguyên (khách đã thấy)');
  chk(!Object.values(kh.qua).some(g => g.luot === 'xofa_x3_0') && !Object.values(k.ma).some(m => m.bill === 'x3'), 'mã của lượt thu hồi bị xoá ở hồ sơ khách và sổ mã quán');
  chk(G.laChan('0901000001') && G.dsChan().length === 1, 'danh sách chặn có SĐT');
  const m3 = await G.mo('0901000001', 'xofa_x3_0');
  chk(m3 && !m3.win, 'khách quay lượt bị thu hồi → «chưa trúng»');
  x = await G.boc({ store: 'xofa', sdt: '0901000001', bill: 'x4', gia: Array(10).fill(40000) }, seq([0, 0, 0]));
  chk(x.soLuot === 3 && x.trung === 0, 'SĐT bị chặn: bill 10 ly vẫn 3 lượt, không trúng');
  await G.boChan('0901000001');
  chk(!G.laChan('0901000001') && !((await docK('_cfg')).chan || {})['0901000001'], 'bỏ chặn');
  // bớt kho
  k = await docK('xofa');
  const con = k.tong - k.phat;
  await G.giamKho('xofa', 6);
  const k2 = await docK('xofa');
  chk(k2.tong === k.tong - 6 && k2.phat === k.phat && k2.v4.thuong + k2.v4.noel === con - 6 && k2.v4.noel === Math.round((con - 6) * 0.2) && Object.values(k2.giamLog)[0] === 6,
    'bớt 6 gấu: tổng −6, đã phát giữ nguyên, gấu còn chia lại 80/20, có nhật ký', k2.v4);
  chk(near(k2.v4.hom.gauHom, k2.v4.thuong / 25), 'bớt kho → gấu của ngày tính lại ngay');
  let e = null; try { await G.giamKho('xofa', 9999); } catch (er) { e = er.message; }
  chk(e === 'qua-so', 'không bớt quá số gấu còn');
  // cờ nghi ngờ: «Bỏ qua» tắt cờ tới khi khách trúng / nhận thêm
  const nk = { sdt: '0903000001', luot: {}, qua: {} };
  ['a', 'b', 'c'].forEach((id, i) => { nk.luot[id] = { store: 'xofa', bill: 'n' + i, win: true, opened: true, code: 'GAUNNN0' + i, at: '2026-11-2' + i + 'T03:00:00Z', openedAt: '2026-11-2' + i + 'T03:00:00Z' }; nk.qua['GAUNNN0' + i] = { store: 'xofa', luot: id, used: true, usedAt: '2026-11-2' + i + 'T04:00:00Z', at: '2026-11-2' + i }; });
  await f.fstore.collection('gau_noel_2026').doc('0903000001').set(nk);
  let kn = (await G.dashboard()).khach.find(z => z.sdt === '0903000001');
  chk(kn && kn.nghi.length > 0, 'khách nhận 3 con → cờ nghi ngờ', kn && kn.nghi);
  await G.boQuaNghi('0903000001', kn.trung, kn.nhan);
  G.apCfg((await docK('_cfg')));
  kn = (await G.dashboard()).khach.find(z => z.sdt === '0903000001');
  chk(kn && !kn.nghi.length && kn.boQua, 'bấm «Bỏ qua» → tắt cờ');
  await f.fstore.collection('gau_noel_2026').doc('0903000001').set({ luot: { d: { store: 'xofa', bill: 'n9', win: true, opened: true, code: 'GAUNNN09', at: '2026-11-28T03:00:00Z', openedAt: '2026-11-28T03:00:00Z' } } }, { merge: true });
  kn = (await G.dashboard()).khach.find(z => z.sdt === '0903000001');
  chk(kn && kn.nghi.length > 0, 'khách trúng thêm sau lúc bỏ qua → cờ hiện lại');
  await f.fstore.collection('gau_noel_2026_kho').doc('xofa').set({ canhBao: 1 }, { merge: true });
  await G.xoaCanhBao('xofa');
  chk((await docK('xofa')).canhBao === 0 && (await docK('xofa')).tong === k2.tong, 'Đã xem cảnh báo bill xoá → bộ đếm về 0, kho không đổi');
  // nhịp đông khách: khách đã có 3 con không được
  await G.datKho('gg01', 100);
  for (let i = 1; i <= 3; i++) { setNow('2026-11-28T11:0' + i + ':00'); await G.boc({ store: 'gg01', sdt: '090200000' + i, bill: 'g' + i, gia: [30000, 30000] }, seq([0.999])); }
  const p4 = '0902000004';
  await f.fstore.collection('gau_noel_2026').doc(p4).set({ sdt: p4, luot: { a: { store: 'gg01', bill: 'o1', win: true, at: '2026-11-20' }, b: { store: 'gg01', bill: 'o2', win: true, at: '2026-11-21' }, c: { store: 'gg01', bill: 'o3', win: true, at: '2026-11-22' } } });
  setNow('2026-11-28T11:05:00');
  await G.boc({ store: 'gg01', sdt: p4, bill: 'g4', gia: [30000, 30000] }, seq([0]));
  const mn = await G.mo(p4, 'gg01_g4_0', true);
  chk(mn && !mn.win, 'khách đã có 3 con: bill thứ 4 quay tại quầy không được nhịp đông khách');
  console.log(ok ? 'ALL PASS' : 'SOME FAIL');
  process.exit(ok ? 0 : 1);
})().catch(er => { console.log('FAIL lỗi: ' + er.stack); process.exit(1); });
