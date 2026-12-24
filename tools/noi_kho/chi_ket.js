// [Review 7 · A] Tiền chi RỜI KÉT khi nào — phần riêng của quầy mới, trich_ca.js ghép vào cuối window.PosCa.
// Phiếu ghi ở quầy (không có «ngày trả»): ngày của phiếu, giờ tạo phiếu. Phiếu quản lý ghi: theo NGÀY TRẢ; chưa trả thì
// không vào két. Giờ: paidAt (quản lý ghi giờ lấy tiền) → giờ tạo phiếu nếu tạo đúng ngày trả → không rõ (tính vào
// đoạn đầu ngày và tổng ngày, đúng một lần — như luật cũ với phiếu thiếu giờ).
function raKetPOS(e) {
  if (e.paidDate === undefined) return { ngay: e.date, luc: Date.parse(e.createdAt) };
  if (!e.paidDate) return null;
  for (const t of [e.paidAt, e.createdAt]) {
    const ms = Date.parse(t);
    if (!isNaN(ms) && new Date(ms + 7 * 3600000).toISOString().slice(0, 10) === e.paidDate) return { ngay: e.paidDate, luc: ms };
  }
  return { ngay: e.paidDate, luc: NaN };
}
// Đọc cả phiếu ghi cho ngày này lẫn phiếu TRẢ trong ngày này (khoản theo kỳ / ngày cũ trả hôm nay). Lỗi đọc thì dừng đối soát.
async function docChiNgayPOS(ngay) {
  const col = fstore.collection('expenses_gieogieo');
  const hai = await Promise.all([col.where('date', '==', ngay).get(), col.where('paidDate', '==', ngay).get()])
    .catch(err => { throw new Error('Không đọc được chi phí trong ngày — chưa đối soát được, thử lại: ' + (err.message || err)); });
  const m = new Map();
  hai.forEach(s => s.docs.forEach(d => m.set(d.id, Object.assign({ id: d.id }, d.data()))));
  return [...m.values()];
}
cashExpensesWindowPOS = async function (businessDate, fromMs, toMs) {
  let total = 0;
  (await docChiNgayPOS(businessDate)).filter(isExpenseIncludedInCash).forEach(e => {
    const r = raKetPOS(e), amt = Number(e.amount) || 0;
    if (!amt || !r || r.ngay !== businessDate) return;
    if (isNaN(r.luc)) { if (fromMs === null) total += amt; return; }
    if ((fromMs === null || r.luc >= fromMs) && r.luc < toMs) total += amt;
  });
  return total;
};
computeExpectedCashPOS = async function (businessDate, openingCash) {
  const displayDate = posDateKeyToDisplay(businessDate);
  const cashSales = orders.filter(o => o.date === displayDate).reduce((s, o) => s + orderCashAmountPOS(o), 0);
  return (Number(openingCash) || 0) + cashSales - await cashExpensesWindowPOS(businessDate, null, Infinity);
};
