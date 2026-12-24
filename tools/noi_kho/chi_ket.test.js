// Bảng tiền của Review 7 mục A: két 560.000, một khoản 40.000 tiền mặt.
global.window = {};
require('../../Posgieo 2.0/noi/gio_vn.v1.js');
require('../../Posgieo 2.0/noi/pos_ca_goc.v1.js');
let DS = [];
const col = { where: (k, _, v) => ({ get: async () => ({ docs: DS.filter(e => e[k] === v).map(e => ({ id: e.id, data: () => e })) }) }) };
const P = window.PosCa({ fstore: { collection: () => col }, vnDate: window.vnDate, toast() {}, getItems: () => [] });
const T = (d, h) => new Date(d + 'T' + h + ':00+07:00').toISOString(), N = '2026-12-23';
const k = e => [Object.assign({ id: 'x', amount: 40000, baseType: 'cash', status: 'approved' }, e)];
const ca = [
  ['chưa trả', { date: N, paidDate: null, createdAt: T(N, '10:00') }, 560000],
  ['theo kỳ, trả hôm nay', { startDate: N, endDate: '2026-12-31', periodType: 'period', paidDate: N, createdAt: T(N, '10:00') }, 520000],
  ['khoản ngày 22, trả hôm nay', { date: '2026-12-22', paidDate: N, paidAt: T(N, '10:00'), createdAt: T('2026-12-22', '10:00') }, 520000],
  ['khoản hôm nay, trả hôm nay', { date: N, paidDate: N, createdAt: T(N, '10:00') }, 520000],
  ['phiếu quầy cũ', { date: N, source: 'pos', status: 'pending_review', createdAt: T(N, '10:00') }, 520000],
  ['ngày trả khác (hôm qua)', { date: N, paidDate: '2026-12-22', createdAt: T(N, '10:00') }, 560000],
  ['không tiền mặt', { date: N, paidDate: N, baseType: 'bank', createdAt: T(N, '10:00') }, 560000],
];
(async () => {
  let hong = 0;
  const kiem = (t, a, b) => { if (a !== b) hong++; console.log((a === b ? 'ĐẠT ' : 'HỎNG ') + t + ' → ' + a); };
  for (const [t, e, mong] of ca) { DS = k(e); kiem(t, await P.computeExpectedCashPOS(N, 560000), mong); }
  // Bấm «Đã trả» lúc 13:00 sau khi giao két lúc 12:00: đoạn 1 không trừ, đoạn 2 trừ, cả ngày trừ một lần.
  DS = k({ date: '2026-12-22', paidDate: N, paidAt: T(N, '13:00'), createdAt: T('2026-12-22', '09:00') });
  kiem('đoạn 1 (tới 12:00)', await P.cashExpensesWindowPOS(N, null, Date.parse(T(N, '12:00'))), 0);
  kiem('đoạn 2 (từ 12:00)', await P.cashExpensesWindowPOS(N, Date.parse(T(N, '12:00')), Infinity), 40000);
  DS = k({ date: '2026-12-22', paidDate: N, createdAt: T('2026-12-22', '09:00') });
  kiem('thiếu giờ: đoạn đầu', await P.cashExpensesWindowPOS(N, null, Date.parse(T(N, '12:00'))), 40000);
  kiem('thiếu giờ: đoạn sau', await P.cashExpensesWindowPOS(N, Date.parse(T(N, '12:00')), Infinity), 0);
  console.log(hong ? hong + ' hỏng' : 'tất cả đạt'); process.exit(hong ? 1 : 0);
})();
