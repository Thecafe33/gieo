// FILE SINH TỰ ĐỘNG bởi tools/noi_kho/trich_in.js — KHÔNG sửa tay. Nguyên văn từ posgieo.html và js/posgieo/.
window.PosIn = function (ctx) {
var fstore = ctx.fstore, db = ctx.db, vnDate = ctx.vnDate, toast = ctx.toast, toastAutoReport = ctx.toast,
  firebase = ctx.firebase, UnitEngine = ctx.UnitEngine, POS_STORE = ctx.quan, orders = [];
var doi = ctx.doi || function () {}, _updatePrinterStatusUI = doi, _updateTemStatusUI = doi, _updatePrinterQuickStatusUI = doi, _updateTemAppConnectUI = doi,
  _renderTemBridgeDiag = doi, _refreshTemAppConnectStatus = doi, _fillPrinterLayoutInputs = doi;
var posDateKey = ctx.posDateKey, _guardStaffOnShift = ctx.nguoiTrongCa;
// ── js/posgieo/pos_cart.v2.js
function fmt(n) { return n.toLocaleString('vi-VN') + 'đ'; }
// ── js/posgieo/pos_cart.v2.js
function tpQty(t){ return Math.max(1, Number(t && t.qty) || 1); }
// ── js/posgieo/pos_cart.v2.js
function tpSum(list){ return (list || []).reduce((s, t) => s + (Number(t.price) || 0) * tpQty(t), 0); }
// ── js/posgieo/pos_cart.v2.js
function tpLabel(t){ return t.name + (tpQty(t) > 1 ? ` ×${tpQty(t)}` : ''); }
// ── js/posgieo/pos_expiry.v1.js
function fmtPrepTime(iso) { const d = iso ? vnDate(iso) : null; if (!d || isNaN(d)) return '—'; const p = n => String(n).padStart(2, '0'); return p(d.getHours()) + ':' + p(d.getMinutes()) + ' ' + p(d.getDate()) + '/' + p(d.getMonth() + 1); }
// ── js/posgieo/pos_orders.v1.js
function buildAddonReceiptContent(o, addon) {
  const isCash = addon.method === 'TIỀN MẶT';
  const t = vnDate(addon.at);
  const p2 = n => String(n).padStart(2, '0');
  return [
    { type: 'text', text: 'PHIẾU BỔ SUNG', size: 26, align: 'center', bold: true },
    o.billCode ? { type: 'text', text: o.billCode, size: 20, align: 'center', bold: true } : null,
    { type: 'divider', style: 'dashed' },
    { type: 'text', text: `${p2(t.getDate())}/${p2(t.getMonth() + 1)}/${t.getFullYear()}  ${p2(t.getHours())}:${p2(t.getMinutes())}`, size: 15 },
    { type: 'text', text: `Ly ${addon.seq}/${addon.totalCups}: ${addon.itemName}${addon.itemSize && addon.itemSize !== '-' ? ' (' + addon.itemSize + ')' : ''}`, size: 16, bold: true },
    { type: 'divider', style: 'dashed' },
    ...(addon.toppings || []).map(tp => ({
      type: 'row',
      left: { text: '+ ' + tpLabel(tp), size: 16 },
      right: { text: fmt((Number(tp.price) || 0) * tpQty(tp)), size: 16, bold: true }
    })),
    { type: 'divider', style: 'solid' },
    { type: 'text', text: `CỘNG THÊM: ${fmt(addon.amount)}`, size: 24, bold: true, align: 'right' },
    { type: 'text', text: addon.method, size: 16, align: 'right', bold: true },
    isCash ? { type: 'row', left: { text: 'Khách đưa', size: 16 }, right: { text: fmt(addon.cashGiven), size: 17, bold: true } } : null,
    isCash ? { type: 'row', left: { text: 'Thối lại', size: 16 }, right: { text: fmt(addon.cashChange), size: 17, bold: true } } : null,
    { type: 'divider', style: 'dashed' },
    { type: 'text', text: `NV: ${addon.staff}`, size: 13 },
    { type: 'text', text: 'Phiếu này đi kèm hoá đơn gốc', size: 13, align: 'center' },
  ].filter(Boolean);
}
// ── js/posgieo/pos_orders.v1.js
function printAddonReceipt(o, addon) {
  if (!POSPrinter.autoPrintEnabled || !POSPrinter.connected) return;
  POSPrinter.printCustom(buildAddonReceiptContent(o, addon))
    .catch(() => toast('⚠️ Chưa in được phiếu bổ sung — máy in bill mất kết nối'));
}
// ── js/posgieo/pos_orders.v1.js
function buildAddonLabelLines(o, addon) {
  const t = vnDate(addon.at);
  const p2 = n => String(n).padStart(2, '0');
  return [
    { type: 'row',
      left: { text: 'BỔ SUNG', size: 13, bold: true },
      right: { text: `${o.billCode || ''}  ${addon.seq}/${addon.totalCups}`, size: 13, bold: true } },
    { text: addon.itemName + (addon.itemSize && addon.itemSize !== '-' ? ' (' + addon.itemSize + ')' : ''), size: 20, align: 'left', bold: true, noWrap: true },
    ...(addon.toppings || []).map(tp => ({ text: '+ ' + tpLabel(tp), size: 18, align: 'left', bold: true })),
    { type: 'divider' },
    { text: fmt(addon.amount), size: 18, align: 'right', bold: true },
    { text: `${p2(t.getHours())}:${p2(t.getMinutes())} · ${addon.staff}`, size: 10, align: 'left' },
  ];
}
// ── js/posgieo/pos_orders.v1.js
async function printAddonLabel(o, addon) {
  if (!_temBridgeReady()) return;
  try {
    await POSTemPrinter._enqueue(async () => {
      try { await temEnsureConnected(); } catch (e) { console.warn('[addon tem] nối lại lỗi', e); }
      if (POSTemPrinter.printLabel(buildAddonLabelLines(o, addon), 1) === false) {
        const stx = _temStatus();
        toast('⚠️ Chưa in được tem bổ sung' + ((stx && stx.lastError) ? ' — ' + stx.lastError : ''));
      }
    });
  } catch (err) { console.warn('[addon tem] lỗi', err); }
}
// ── js/posgieo/pos_prep.v2.js
function fmtPrepQty(n) {
  const v = Number(n) || 0;
  const r2 = Math.round(v * 100) / 100;
  return Number.isInteger(r2) ? r2.toLocaleString('vi-VN') : r2.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
}
// ── js/posgieo/pos_print_content.v1.js
function renderReceiptCanvas(content, widthPx = 384) {
  const PAD = 8, lineGap = 6;
  const fontStr = (size, bold) => `${bold ? '700' : '400'} ${size}px 'Google Sans', Arial, sans-serif`;

  // Ước lượng chiều cao trước (dư ra một chút, sẽ crop lại sau khi vẽ xong)
  let estH = PAD * 2 + 20;
  content.forEach(c => {
    if (c.type === 'divider') { estH += 14; return; }
    if (c.type === 'lineItem') {
      estH += (18) + lineGap + 4;
      if (c.toppings && c.toppings.length) estH += c.toppings.length * 16;
      if (c.ice) estH += 16; // [NEW-ICE]
      return;
    }
    if (c.type === 'row') {
      const size = Math.max(c.left?.size || 16, c.right?.size || 16);
      estH += size + lineGap;
      return;
    }
    const size = c.size || 16;
    const approxCharsPerLine = Math.max(1, Math.floor(widthPx / (size * 0.55)));
    const lines = Math.max(1, Math.ceil(String(c.text || '').length / approxCharsPerLine));
    estH += lines * (size + lineGap);
  });

  const draft = document.createElement('canvas');
  draft.width = widthPx; draft.height = estH;
  const ctx = draft.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, draft.width, draft.height);
  ctx.fillStyle = '#000';

  function wrapText(text, size, bold) {
    ctx.font = fontStr(size, bold);
    const maxW = widthPx - PAD * 2;
    const words = String(text).split(' ');
    const lines = []; let cur = '';
    words.forEach(w => {
      const test = cur ? cur + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && cur) { lines.push(cur); cur = w; }
      else cur = test;
    });
    if (cur) lines.push(cur);
    return lines;
  }

  let y = PAD;
  content.forEach(c => {
    if (c.type === 'divider') {
      const dy = y + 6;
      if (c.style === 'dashed') {
        for (let x = PAD; x < widthPx - PAD; x += 7) ctx.fillRect(x, dy, 4, 2);
      } else {
        ctx.fillRect(PAD, dy, widthPx - PAD * 2, 2);
      }
      y += 14;
      return;
    }
    if (c.type === 'lineItem') {
      const size = 18;
      ctx.font = fontStr(size, true);
      ctx.textAlign = 'left';
      const nameStr = `${c.name}${c.size && c.size !== '-' ? ' (' + c.size + ')' : ''} x${c.qty}`;
      ctx.fillText(nameStr, PAD, y + size);
      ctx.font = fontStr(16, false);
      ctx.textAlign = 'right';
      ctx.fillText(fmt((c.price || 0) * (c.qty || 1)), widthPx - PAD, y + size);
      y += size + lineGap;
      (c.toppings || []).forEach(t => {
        ctx.font = fontStr(13, false);
        ctx.textAlign = 'left';
        ctx.fillText('  + ' + tpLabel(t), PAD, y + 13);
        if (t.price) { ctx.textAlign = 'right'; ctx.fillText('+' + fmt((Number(t.price)||0) * tpQty(t)), widthPx - PAD, y + 13); }
        y += 16;
      });
      if (c.ice) { // [NEW-ICE] chỉ in khi khác mặc định đá chung
        ctx.font = fontStr(13, true);
        ctx.textAlign = 'left';
        ctx.fillText('  ' + (ICE_LABELS[c.ice] || c.ice).toUpperCase(), PAD, y + 13);
        y += 16;
      }
      y += 4;
      return;
    }
    // 1 dòng có nội dung bên trái + nội dung bên phải, cùng chung 1 baseline
    // (VD: phương thức thanh toán bên trái, "Khách đưa: ..." bên phải)
    if (c.type === 'row') {
      const size = Math.max(c.left?.size || 16, c.right?.size || 16);
      if (c.left && c.left.text) {
        ctx.font = fontStr(c.left.size || 16, !!c.left.bold);
        ctx.textAlign = 'left';
        ctx.fillText(c.left.text, PAD, y + size);
      }
      if (c.right && c.right.text) {
        ctx.font = fontStr(c.right.size || 16, !!c.right.bold);
        ctx.textAlign = 'right';
        ctx.fillText(c.right.text, widthPx - PAD, y + size);
      }
      y += size + lineGap;
      return;
    }
    // text
    const size = c.size || 16, bold = !!c.bold, align = c.align || 'left';
    const lines = wrapText(c.text ?? '', size, bold);
    ctx.font = fontStr(size, bold);
    ctx.textAlign = align;
    const xPos = align === 'center' ? widthPx / 2 : (align === 'right' ? widthPx - PAD : PAD);
    lines.forEach(ln => { y += size; ctx.fillText(ln, xPos, y); y += lineGap; });
  });

  const finalH = Math.min(draft.height, y + PAD + 10);
  if (finalH < draft.height) {
    const trimmed = document.createElement('canvas');
    trimmed.width = widthPx; trimmed.height = finalH;
    trimmed.getContext('2d').drawImage(draft, 0, 0);
    return trimmed;
  }
  return draft;
}
// ── js/posgieo/pos_print_content.v1.js
function maskPhoneForPrint(phone) {
  const digits = String(phone || '').replace(/[^0-9]/g, '');
  if (digits.length <= 4) return digits;
  return digits.slice(0, 4) + 'x'.repeat(digits.length - 4);
}
// ── js/posgieo/pos_print_content.v1.js
function buildReceiptContent(order, layout) {
  const lay = layout || POSPrinter.layout;
  // Khách: gộp tên + SĐT (đã che) trên CÙNG 1 dòng — VD: "Khách: Lan - 0988xxxx"
  const custBits = [];
  if (order.customerName) custBits.push(order.customerName);
  if (order.phone) custBits.push(maskPhoneForPrint(order.phone));
  const custLine = custBits.length ? `Khách: ${custBits.join(' - ')}` : null;

  // Dòng phương thức thanh toán + Khách đưa: cùng 1 dòng, PT bên trái (to bằng dòng TỔNG),
  // "Khách đưa" bên phải. Nếu không phải tiền mặt (không có Khách đưa) thì in PT 1 mình bên phải.
  const isCash = order.method === 'TIỀN MẶT' && order.cashGiven;
  const payRow = isCash
    ? { type: 'row',
        left:  { text: order.method, size: 24, bold: true },
        right: { text: `Khách đưa: ${fmt(order.cashGiven)}`, size: 17, bold: true } }
    : { type: 'text', text: `${order.method}`, size: 16, align: 'right', bold: true };

  return [
    lay.showLogo ? { type: 'text', text: 'GIEO GIEO', size: lay.fontSizeTitle || 28, align: 'center', bold: true } : null,
    order.billCode ? { type: 'text', text: order.billCode, size: 20, align: 'center', bold: true } : null,
    { type: 'divider', style: 'dashed' },
    { type: 'text', text: `${order.date}  ${order.time}`, size: lay.fontSizeBody || 16 },
    custLine ? { type: 'text', text: custLine, size: lay.fontSizeBody || 16 } : null,
    { type: 'divider', style: 'dashed' },
    ...(order.itemsArray || []).map(it => ({
      type: 'lineItem', name: it.name, size: it.size, qty: it.qty, price: it.price,
      toppings: it.toppings || [],
      // [NEW-ICE] chỉ in nhãn đá khi KHÁC mặc định (đá chung) — đỡ rối bill khi cả đơn đều đá chung
      ice: (!it.isFood && it.ice && it.ice !== 'chung') ? it.ice : null
    })),
    { type: 'divider', style: 'solid' },
    order.discountAmt ? { type: 'text', text: `Giảm giá: -${fmt(order.discountAmt)}`, size: 14, align: 'right' } : null,
    order.voucherUsed ? { type: 'text', text: `Voucher: ${stampPromotionLabel(order.voucherUsed)}`, size: 14, align: 'right' } : null,
    { type: 'text', text: `TỔNG: ${fmt(order.total)}`, size: 24, bold: true, align: 'right' },
    payRow,
    (order.cashChange && order.method === 'TIỀN MẶT') ? { type: 'text', text: `Thối lại: ${fmt(order.cashChange)}`, size: 17, bold: true, align: 'right' } : null,
    { type: 'text', text: 'Mua 5 tặng 1 mỗi ngày', size: 15, align: 'center' },
    ...buildFooterLines(lay),
  ].filter(Boolean);
}
// ── js/posgieo/pos_print_content.v1.js
function buildFooterLines(lay) {
  const raw = (lay && lay.footerText) || '';
  const lines = raw.split('\n').map(s => s.trim()).filter(Boolean);
  if (!lines.length) return [];
  return [
    { type: 'divider', style: 'dashed' },
    ...lines.map(text => ({ type: 'text', text, size: 13, align: 'center', bold: !!(lay && lay.footerBold) }))
  ];
}
// ── js/posgieo/pos_print_content.v1.js
var TEM_LABEL_WIDTH_MM = 40;
// ── js/posgieo/pos_print_content.v1.js
var TEM_LABEL_HEIGHT_MM = 30;
// ── js/posgieo/pos_print_content.v1.js
var TEM_DPI_TO_DOTS_PER_MM = { 203: 8, 300: 11.8 };
// ── js/posgieo/pos_print_content.v1.js
function temDotsPerMm() {
  // [FIX-tem-settings-cloud] Đọc qua getter (cloud → localStorage → mặc định) thay vì đọc
  // thẳng localStorage, để DPI dùng khi dựng bitmap luôn khớp với DPI hiện trên màn cấu hình.
  const dpi = POSTemPrinter.getDpi();
  return TEM_DPI_TO_DOTS_PER_MM[dpi] || 8;
}
// ── js/posgieo/pos_print_content.v1.js
function temPxW() { return Math.round(TEM_LABEL_WIDTH_MM * temDotsPerMm()); }
// ── js/posgieo/pos_print_content.v1.js
function temPxH() { return Math.round(TEM_LABEL_HEIGHT_MM * temDotsPerMm()); }
// ── js/posgieo/pos_print_content.v1.js
function drawQrOnCanvas(ctx, text, x, y, box, measureOnly) {
  const data = String(text == null ? '' : text);
  if (!data) return 0;
  if (typeof qrcode !== 'function') { console.warn('[tem] thiếu thư viện qrcode-generator'); return 0; }
  let qr;
  try {
    // typeNumber 0 = tự chọn phiên bản nhỏ nhất đủ chứa. Mức sửa lỗi 'M' (~15%) — đủ chịu
    // tem hơi nhoè/xước mà không phình mã lên quá to như mức 'Q'/'H'.
    qr = qrcode(0, 'M');
    qr.addData(data);
    qr.make();
  } catch (e) { console.warn('[tem] dựng QR lỗi', e); return 0; }
  const n = qr.getModuleCount();
  // Tối thiểu 2 dot/ô. Dưới mức đó thì in ra là một vũng mực, quét không nổi — thà QR tràn
  // hơi to còn hơn in ra một mã chết.
  const cell = Math.max(2, Math.floor(box / n));
  const side = cell * n;
  if (measureOnly) return side;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (qr.isDark(r, c)) ctx.fillRect(x + c * cell, y + r * cell, cell, cell);
    }
  }
  return side;
}
// ── js/posgieo/pos_print_content.v1.js
function renderTemCanvas(lines) {
  const w = temPxW(), h = temPxH();
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  // [FIX-tem-topmargin] Lề TRÊN trước đây bằng lề dưới/2 bên (~5% bề rộng tem) — với tem chỉ
  // cao 30mm thì phần lề thừa này ăn mất chỗ của các dòng cuối (giá, ngày giờ), khiến máy in
  // tràn tem và MẤT hẳn nội dung phía dưới (cắt ngay giữa danh sách topping, không thấy giá).
  // Giờ lề trên chỉ còn vài dot tượng trưng (không dính sát mép) — dư ra bao nhiêu dồn hết
  // xuống cho nội dung, đỡ phí tem.
  const PAD_LEFT = Math.max(8, Math.round(w * 0.045));
  // [FIX-tem-rightmargin] Chữ căn phải (giá, mã bill) trước đây in sát mép phải hơn hẳn so với
  // mép trái — lề phải cần rộng hơn lề trái một chút mới ra đều 2 bên khi in thật.
  const PAD_RIGHT = PAD_LEFT + Math.max(4, Math.round(w * 0.02));
  const PAD_TOP = Math.max(3, Math.round(w * 0.012));
  const PAD_BOTTOM = Math.max(6, Math.round(w * 0.03));
  const maxW = w - PAD_LEFT - PAD_RIGHT;
  const availH = h - PAD_TOP - PAD_BOTTOM;

  function fontStr(size, bold) { return `${bold ? '700' : '400'} ${size}px 'Google Sans', Arial, sans-serif`; }

  function wrapText(text, size, bold) {
    ctx.font = fontStr(size, bold);
    const words = String(text ?? '').split(' ');
    const wlines = []; let cur = '';
    words.forEach(word => {
      const test = cur ? cur + ' ' + word : word;
      if (ctx.measureText(test).width > maxW && cur) { wlines.push(cur); cur = word; }
      else cur = test;
    });
    if (cur) wlines.push(cur);
    return wlines;
  }

  // [FIX-tem-namewrap] Tên món dài (VD "Trà sữa nguyên lá (M)") trước đây tự xuống dòng 2 —
  // dòng 2 này chiếm thêm chỗ ngoài dự tính, dễ vỡ layout / đẩy tràn các dòng bên dưới.
  // Với dòng đánh dấu noWrap (tên món), thay vì xuống dòng thì THU NHỎ cỡ chữ dần cho tới
  // khi vừa đúng 1 dòng — tối đa xuống 60% cỡ gốc, đủ để giữ layout luôn ổn định.
  // Co chữ cho vừa một bề rộng cho trước (dùng cho 2 bên của hàng trái-phải).
  // Khác fitOneLine ở chỗ nhận limitW riêng thay vì luôn dùng cả bề ngang tem.
  function fitWidth(text, size, bold, limitW) {
    let s = size;
    ctx.font = fontStr(s, bold);
    while (s > 8 && ctx.measureText(String(text ?? '')).width > limitW) {
      s -= 1;
      ctx.font = fontStr(s, bold);
    }
    return s;
  }

  function fitOneLine(text, size, bold) {
    const minSize = Math.max(8, Math.round(size * 0.6));
    let s = size;
    ctx.font = fontStr(s, bold);
    while (s > minSize && ctx.measureText(String(text ?? '')).width > maxW) {
      s -= 1;
      ctx.font = fontStr(s, bold);
    }
    return s;
  }

  // Dựng danh sách lệnh vẽ đã tính toạ độ y ở 1 hệ số scale cho trước, đồng thời trả về tổng
  // chiều cao cần dùng — dùng lại y hệt cho cả bước "đo" lẫn bước "vẽ thật" để không lệch nhau.
  function buildOps(scale) {
    let y = 0; const ops = [];
    (lines || []).forEach(ln => {
      if (!ln) return;
      if (ln.type === 'divider') { ops.push({ type: 'divider', y }); y += Math.round(10 * scale); return; }
      // [NEW] Khối mã QR cho tem kho. Chiếm một ô VUÔNG, co giãn theo cùng hệ số `scale`
      // như chữ nên không phá luật "nội dung luôn lấp vừa khung tem" ở dưới.
      // Quy ước y giống hệt chữ: y là ĐÁY của khối, vì fillText cũng vẽ phía trên baseline.
      if (ln.type === 'qr') {
        const box = Math.max(40, Math.round((ln.size || 90) * scale));
        y += box;
        ops.push({ type: 'qr', y, text: ln.text, box, align: ln.align || 'center' });
        y += Math.round(4 * scale);
        return;
      }
      if (ln.type === 'row') {
        const L = ln.left || {}, R = ln.right || {};
        // [FIX] Trước đây row KHÔNG hề chống tràn: chữ hai bên cứ vẽ nguyên cỡ,
        // gặp nội dung dài (tên nhân viên, ngày giờ đầy đủ) là đè chồng lên nhau
        // thành một đống không đọc được. Giờ mỗi bên tự co cho vừa phần chỗ của
        // mình, chừa GAP ở giữa để hai bên không dính sát nhau.
        const GAP = Math.max(6, Math.round(10 * scale));
        // Chia chỗ theo tỉ lệ độ dài chữ, nhưng mỗi bên luôn được ít nhất 30%
        // để bên ngắn không bị bóp đến mức vô nghĩa.
        const lLen = String(L.text ?? '').length, rLen = String(R.text ?? '').length;
        const tong = lLen + rLen || 1;
        const tyLe = Math.min(0.7, Math.max(0.3, lLen / tong));
        const Lmax = Math.floor((maxW - GAP) * tyLe);
        const Rmax = maxW - GAP - Lmax;
        const Lsize = L.text ? fitWidth(L.text, Math.max(8, Math.round((L.size || 12) * scale)), !!L.bold, Lmax) : 8;
        const Rsize = R.text ? fitWidth(R.text, Math.max(8, Math.round((R.size || 12) * scale)), !!R.bold, Rmax) : 8;
        const size = Math.max(Lsize, Rsize);
        y += size;
        ops.push({ type: 'row', y, L: { ...L, size: Lsize }, R: { ...R, size: Rsize } });
        y += Math.round(4 * scale);
        return;
      }
      const baseSize = Math.max(8, Math.round((ln.size || 14) * scale)), bold = !!ln.bold, align = ln.align || 'left';
      if (ln.noWrap) {
        const size = fitOneLine(ln.text, baseSize, bold);
        y += size;
        ops.push({ type: 'text', y, text: ln.text, size, bold, align });
        y += Math.round(4 * scale);
        return;
      }
      wrapText(ln.text, baseSize, bold).forEach(wl => {
        y += baseSize;
        ops.push({ type: 'text', y, text: wl, size: baseSize, bold, align });
        y += Math.round(4 * scale);
      });
    });
    return { ops, total: y };
  }

  // Đo ở scale gốc (1.0) rồi suy ra hệ số co giãn để nội dung lấp gần đầy khung tem:
  // dư chỗ → phóng to, tràn khung → thu nhỏ đến khi VỪA ĐỦ để KHÔNG BAO GIỜ bị
  // cắt mất nội dung (trước đây có sàn 0.62x, món nhiều topping vẫn tràn và bị mất hẳn dòng
  // giá/ngày giờ phía dưới — giờ bỏ sàn, thà chữ nhỏ hơn còn hơn mất nội dung).
  // [FIX] Trần phóng to nâng 1.35 → 2.6: tem ít dòng (tem lô bán thành phẩm chỉ 4
  // dòng, tem ly không topping) trước đây bị chặn ở 1.35x nên chỉ lấp ~52% chiều
  // cao tem, chữ cao 3.4mm — dán lên hũ trong bếp thiếu sáng rất khó đọc, trong
  // khi gần nửa tem để trống. Chỉ nới TRẦN nên tem nhiều dòng không đổi gì.
  //
  // [FIX] Tinh chỉnh nhiều vòng thay vì tính một phát. Lần tính đầu chưa biết
  // chữ sẽ bị co bao nhiêu theo BỀ NGANG (fitOneLine/fitWidth cắt cỡ chữ xuống
  // cho vừa tem), nên chiều cao ước lượng luôn thừa và tem còn trống ~25% mà chữ
  // vẫn bé. Mỗi vòng đo lại chiều cao THẬT rồi nới/thu cho khớp.
  const { total: baseTotal } = buildOps(1);
  let scale = baseTotal > 0 ? Math.min(2.6, availH / baseTotal) : 1;
  for (let i = 0; i < 5; i++) {
    const t = buildOps(scale).total;
    if (t <= 0) break;
    const k = availH / t;
    if (k > 1.02 && scale < 2.6) scale = Math.min(2.6, scale * k);
    else if (k < 1) scale = scale * k;   // tràn khung → thu lại
    else break;
  }
  // Chốt an toàn: dù vòng trên có hội tụ kiểu gì, tuyệt đối không để tràn tem
  // (tràn = mất nội dung, tệ hơn nhiều so với chữ bé hơn một chút).
  const finalTotal = buildOps(scale).total;
  if (finalTotal > availH) scale = scale * (availH / finalTotal);
  const { ops } = buildOps(scale);

  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#000';

  ops.forEach(op => {
    const yy = PAD_TOP + op.y;
    if (yy > h - 1) return; // an toàn tuyệt đối — không vẽ tràn ra ngoài viền dưới của tem
    if (op.type === 'divider') {
      for (let x = PAD_LEFT; x < w - PAD_RIGHT; x += 6) ctx.fillRect(x, yy + 4, 3, Math.max(1.5, 1.5 * scale));
      return;
    }
    if (op.type === 'row') {
      if (op.L.text) { ctx.font = fontStr(op.L.size, op.L.bold); ctx.textAlign = 'left'; ctx.fillText(String(op.L.text), PAD_LEFT, yy); }
      if (op.R.text) { ctx.font = fontStr(op.R.size, op.R.bold); ctx.textAlign = 'right'; ctx.fillText(String(op.R.text), w - PAD_RIGHT, yy); }
      return;
    }
    if (op.type === 'qr') {
      const drawn = drawQrOnCanvas(ctx, op.text, 0, 0, op.box, true); // đo trước, chưa vẽ
      const x = op.align === 'left' ? PAD_LEFT
              : op.align === 'right' ? (w - PAD_RIGHT - drawn)
              : Math.round((PAD_LEFT + (w - PAD_RIGHT) - drawn) / 2);
      drawQrOnCanvas(ctx, op.text, x, yy - drawn, op.box);
      return;
    }
    ctx.font = fontStr(op.size, op.bold);
    ctx.textAlign = op.align;
    const xPos = op.align === 'center' ? (PAD_LEFT + (w - PAD_RIGHT)) / 2 : (op.align === 'right' ? w - PAD_RIGHT : PAD_LEFT);
    ctx.fillText(op.text, xPos, yy);
  });

  return canvas;
}
// ── js/posgieo/pos_print_ui.v1.js
function _waitForTemReady(maxTries, intervalMs) {
  return new Promise(resolve => {
    let tries = 0;
    const timer = setInterval(() => {
      tries++;
      const ok = _temPrinterReady();
      if (ok || tries >= maxTries) { clearInterval(timer); resolve(ok); }
    }, intervalMs);
  });
}
// ── js/posgieo/pos_print_ui.v1.js
function posScanAvailable() {
  try {
    return !!(window.AndroidScanner
      && typeof window.AndroidScanner.scan === 'function'
      && typeof window.AndroidScanner.getScannerVersion === 'function'
      && window.AndroidScanner.getScannerVersion() >= 1);
  } catch (e) { return false; }
}
// ── js/posgieo/pos_print_ui.v1.js
function posScan() {
  if (!posScanAvailable()) {
    return Promise.resolve({ ok: false, code: '', format: '', error: 'no-scanner' });
  }
  const id = 'sc' + (++_scanSeq) + '_' + Date.now();
  return new Promise(resolve => {
    const timer = setTimeout(() => {
      delete _scanPending[id];
      resolve({ ok: false, code: '', format: '', error: 'timeout' });
    }, 90000);
    _scanPending[id] = { resolve, timer };
    try {
      window.AndroidScanner.scan(id);
    } catch (e) {
      delete _scanPending[id];
      clearTimeout(timer);
      resolve({ ok: false, code: '', format: '', error: e.message || 'Không gọi được máy quét' });
    }
  });
}
// ── js/posgieo/pos_print_ui.v1.js
function posScanErrorText(err) {
  if (err === 'no-scanner') return 'Máy này không quét được — cần mở bằng app của quán (bản mới).';
  if (err === 'cancelled')  return 'Đã huỷ quét.';
  if (err === 'timeout')    return 'Máy quét không phản hồi — thử lại hoặc chọn mã bằng tay.';
  if (err === 'busy')       return 'Đang có một lượt quét khác.';
  return err || 'Không quét được.';
}
// ── js/posgieo/pos_print_ui.v1.js
function temAppDiscoverAndConnect(manual) {
  if (!window.AndroidPrinter || typeof window.AndroidPrinter.startLanDiscovery !== 'function') return;
  const statusEl = document.getElementById('tem-app-connect-status');
  if (statusEl) { statusEl.textContent = 'Đang dò máy in...'; statusEl.style.color = '#999'; }
  // [FIX-tem-freeze] Trước đây gọi thẳng không try/catch — nếu bản APK mới ném lỗi ngay tại
  // startLanDiscovery() (VD API native đổi/không tương thích), statusEl bị kẹt mãi ở "Đang dò
  // máy in..." không bao giờ cập nhật lại, wrap tại đây để LUÔN báo được kết quả/lỗi cho người dùng.
  try {
    window.AndroidPrinter.startLanDiscovery();
  } catch (e) {
    console.warn('[temAppDiscoverAndConnect] startLanDiscovery lỗi', e);
    if (statusEl) { statusEl.textContent = '❌ Lỗi dò máy in: ' + (e && e.message ? e.message : e); statusEl.style.color = '#c62828'; }
    if (manual) toast('❌ Lỗi dò máy in tem: ' + (e && e.message ? e.message : e));
    return;
  }
  setTimeout(() => {
    let list = [];
    try { list = JSON.parse(window.AndroidPrinter.getLanDiscoveryResults() || '[]'); } catch (e) {
      console.warn('[temAppDiscoverAndConnect] getLanDiscoveryResults lỗi', e);
      if (statusEl) { statusEl.textContent = '❌ Lỗi đọc kết quả dò: ' + (e && e.message ? e.message : e); statusEl.style.color = '#c62828'; }
      if (manual) toast('❌ Lỗi đọc kết quả dò máy in tem');
      return;
    }
    _handleTemDiscoveryResults(list, manual);
  }, 2200);
}
// ── js/posgieo/pos_print_ui.v1.js
function _handleTemDiscoveryResults(list, manual) {
  const savedMac = POSTemPrinter.getMac();
  const statusEl = document.getElementById('tem-app-connect-status');
  const pickWrap = document.getElementById('tem-printer-pick-wrap');
  const pickSel = document.getElementById('tem-printer-pick-select');

  // Trường hợp 1: đã từng nhớ MAC máy in — nếu lần quét này thấy đúng máy đó, tự kết nối luôn
  if (savedMac) {
    const match = list.find(d => d.mac && d.mac.toUpperCase() === savedMac.toUpperCase());
    if (match) {
      window.AndroidPrinter.connectPrinter(match.ip);
      _temSaveIp(match.ip); // [FIX-tem-keepalive] nhớ IP để lần rớt sau nối lại tức thì, khỏi quét lại LAN
      if (pickWrap) pickWrap.style.display = 'none';
      _pollTemConnectStatus(!manual);
      return;
    }
  }
  // Trường hợp 2: mạng chỉ có ĐÚNG 1 máy in tem — tự chọn luôn, khỏi hỏi.
  // [FIX-tem-selfheal] TRƯỚC ĐÂY điều kiện có thêm `&& !savedMac`, nghĩa là khi đã nhớ MAC cũ
  // mà lần quét này không thấy đúng MAC đó (máy in được thay mới, firmware báo MAC khác định
  // dạng, hoặc MAC nhớ nhầm từ máy khác) thì dù mạng chỉ có duy nhất 1 máy in, app vẫn KHÔNG
  // tự kết nối mà nhảy sang bắt nhân viên chọn tay — watchdog nền vì thế mất khả năng tự phục
  // hồi, quay lại đúng cảnh phải bấm nút giữa ca. Mạng chỉ có 1 máy in tem thì gần như chắc
  // chắn đó là máy của quán: kết nối luôn và CẬP NHẬT LẠI MAC đã nhớ cho các lần sau.
  if (list.length === 1) {
    const d = list[0];
    window.AndroidPrinter.connectPrinter(d.ip);
    _temSaveIp(d.ip); // [FIX-tem-keepalive] nhớ IP để nối lại tức thì khi rớt
    if (d.mac) POSTemPrinter.setMac(d.mac); // chỉ nhớ MAC thật, không ghi đè bằng giá trị rỗng
    if (pickWrap) pickWrap.style.display = 'none';
    _pollTemConnectStatus(!manual);
    return;
  }
  // Trường hợp 3: quét thấy nhiều máy (hoặc máy đã nhớ không thấy) — cho chọn 1 lần, nhớ luôn
  if (list.length > 0) {
    if (pickWrap && pickSel) {
      pickSel.innerHTML = '';
      list.forEach(d => {
        const opt = document.createElement('option');
        opt.value = d.ip + '|' + d.mac;
        opt.textContent = d.ip + (d.mac ? ' (' + d.mac + ')' : '');
        pickSel.appendChild(opt);
      });
      pickWrap.style.display = '';
    }
    if (statusEl) { statusEl.textContent = 'Tìm thấy máy in — chọn bên dưới để kết nối'; statusEl.style.color = '#999'; }
    return;
  }
  // Trường hợp 4: không tìm thấy máy in nào
  if (statusEl) {
    statusEl.textContent = manual ? '❌ Không tìm thấy máy in trong mạng' : 'Chưa kết nối';
    statusEl.style.color = manual ? '#c62828' : '#999';
  }
}
// ── js/posgieo/pos_print_ui.v1.js
var _temPollTimer = null;
// ── js/posgieo/pos_print_ui.v1.js
function _pollTemConnectStatus(silent) {
  const statusEl = document.getElementById('tem-app-connect-status');
  if (statusEl) { statusEl.textContent = 'Đang kết nối...'; statusEl.style.color = '#999'; }
  // [FIX] Trước đây mỗi lần gọi lại tạo thêm một interval mà không dọn cái cũ — vài lượt dò
  // chồng nhau là bắn ra một chuỗi toast "Không kết nối được" trùng lặp.
  if (_temPollTimer) { clearInterval(_temPollTimer); _temPollTimer = null; }
  let tries = 0;
  const timer = setInterval(() => {
    tries++;
    let ok = false;
    try { ok = window.AndroidPrinter.isAvailable(); } catch (e) {}
    if (ok || tries >= 8) {
      clearInterval(timer);
      if (_temPollTimer === timer) _temPollTimer = null;
      if (ok) _temSyncKeepAlive();
      _refreshTemAppConnectStatus();
      if (!ok && !silent) toast('❌ Không kết nối được, thử quét lại');
    }
  }, 500);
  _temPollTimer = timer;
}
// ── js/posgieo/pos_print_ui.v1.js
function temReprintInfo(o) {
  if (!o) return { ok: false, minsLeft: 0, why: 'Không tìm thấy đơn' };
  const mins = _guardMinsSince(o.createdAt);
  if (mins === null) return { ok: false, minsLeft: 0, why: 'Đơn cũ không có mốc thời gian — không in lại tem được' };
  if (mins < 0) return { ok: false, minsLeft: 0, why: 'Mốc thời gian đơn không hợp lệ' };
  const minsLeft = TEM_REPRINT_WINDOW_MIN - mins;
  if (minsLeft <= 0) return { ok: false, minsLeft: 0, why: `Quá ${TEM_REPRINT_WINDOW_MIN} phút kể từ lúc bấm bill — không in lại tem được nữa. Cần in thì báo Quản lý.` };
  return { ok: true, minsLeft, why: '' };
}
// ── js/posgieo/pos_print_ui.v1.js
function logReprint(o, kind, scope, chiTiet) {
  try {
    fstore.collection(REPRINT_LOG_COLL).add({
      orderId: o.id || null,
      billCode: o.billCode || null,
      businessDate: posDateKey(),
      orderDate: o.date || null,
      orderCreatedAt: o.createdAt || null,
      minutesSinceBill: _guardMinsSince(o.createdAt),
      kind,                       // 'tem' | 'bill'
      scope,                      // 'all' | 'item' | 'unit'
      detail: chiTiet || '',
      staffOnShift: _guardStaffOnShift(),
      at: vnDate().toISOString()
    }).catch(err => console.warn('[in lại] không ghi được sổ (không chặn in):', err));
  } catch (err) { console.warn('[in lại] ghi sổ lỗi:', err); }
}
// ── js/posgieo/pos_printer.v1.js
class XprinterWNN58E {
  constructor() {
    this.port = null;
    this.writer = null;
    this.baudRate = 9600;
    this.connected = false;
    this.paperWidthPx = 384; // 58mm ~ 384 dot @203dpi (chuẩn phổ biến của dòng máy này)
  }

  static get COMMON_BAUD_RATES() { return [9600, 19200, 38400, 57600, 115200]; }

  // BẮT BUỘC gọi trong 1 sự kiện click thật của người dùng (giới hạn của Web Serial API)
  async connect(preferredBaud) {
    if (!('serial' in navigator)) {
      throw new Error('Trình duyệt không hỗ trợ Web Serial API — cần dùng Chrome/Edge trên máy tính');
    }
    this.port = await navigator.serial.requestPort();
    return this._openWithBaudSweep(preferredBaud);
  }

  // KHÔNG cần gesture — chỉ hoạt động nếu cổng đã từng được cấp quyền ở phiên trước
  async reconnectFromGrantedPorts() {
    if (!('serial' in navigator)) return false;
    const ports = await navigator.serial.getPorts();
    if (!ports.length) return false;
    this.port = ports[0];
    try { await this._openWithBaudSweep(); return true; }
    catch (e) { return false; }
  }

  async _openWithBaudSweep(preferredBaud) {
    const bauds = preferredBaud
      ? [preferredBaud, ...XprinterWNN58E.COMMON_BAUD_RATES.filter(b => b !== preferredBaud)]
      : XprinterWNN58E.COMMON_BAUD_RATES;
    let lastErr = null;
    for (const baud of bauds) {
      try {
        await this.port.open({ baudRate: baud });
        this.baudRate = baud;
        this.writer = this.port.writable.getWriter();
        this.connected = true;
        return { baudRate: baud };
      } catch (e) {
        lastErr = e;
        try { await this.port.close(); } catch (_) {}
      }
    }
    throw lastErr || new Error('Không mở được cổng ở bất kỳ baudrate nào');
  }

  async disconnect() {
    try {
      if (this.writer) { try { await this.writer.close(); } catch (_) {} this.writer.releaseLock && this.writer.releaseLock(); }
      if (this.port) await this.port.close();
    } catch (e) { console.warn('[XprinterWNN58E] lỗi khi ngắt kết nối', e); }
    this.writer = null; this.port = null; this.connected = false;
  }

  async _write(bytes) {
    if (!this.writer) throw new Error('Máy in chưa kết nối');
    await this.writer.write(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
  }

  async initPrinter() { await this._write([0x1B, 0x40]); } // ESC @
  async feed(lines = 1) { for (let i = 0; i < lines; i++) await this._write([0x0A]); }

  // Mở két tiền — chuẩn ESC/POS: ESC p m t1 t2 (0x1B 0x70 0x00 0x19 0xFA).
  // m=0 chọn chân (pin 2) mà đa số két dùng dây RJ11/RJ12 nối qua máy in đều đấu
  // vào; t1/t2 là độ dài xung mở/đóng, để 25/250 (đơn vị 2ms) là mức phổ biến
  // nhất tương thích hầu hết két trên thị trường — không có cách "dò" universal
  // nào khác ngoài thử trên máy thật.
  async openDrawer() { await this._write([0x1B, 0x70, 0x00, 0x19, 0xFA]); }

  // In canvas dạng raster GS v 0 — chia theo dải ~200 dòng để tránh buffer quá lớn
  async printCanvasRaster(canvas) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    const img = ctx.getImageData(0, 0, w, h).data;
    const bytesPerRow = Math.ceil(w / 8);
    const BAND = 200;

    for (let y0 = 0; y0 < h; y0 += BAND) {
      const bandH = Math.min(BAND, h - y0);
      const data = new Uint8Array(bytesPerRow * bandH);
      for (let y = 0; y < bandH; y++) {
        for (let x = 0; x < w; x++) {
          const idx = ((y0 + y) * w + x) * 4;
          const gray = img[idx] * 0.3 + img[idx + 1] * 0.59 + img[idx + 2] * 0.11;
          const isBlack = img[idx + 3] > 128 && gray < 160;
          if (isBlack) data[y * bytesPerRow + (x >> 3)] |= (0x80 >> (x & 7));
        }
      }
      const header = [0x1D, 0x76, 0x30, 0x00,
        bytesPerRow & 0xFF, (bytesPerRow >> 8) & 0xFF,
        bandH & 0xFF, (bandH >> 8) & 0xFF];
      await this._write(header);
      await this._write(data);
    }
  }

  async printTestPage() {
    const content = [
      { type: 'text', text: 'IN THỬ MÁY IN', size: 26, align: 'center', bold: true },
      { type: 'divider', style: 'dashed' },
      { type: 'text', text: `Xprinter WNN58E — ${this.baudRate} baud`, size: 15, align: 'center' },
      { type: 'text', text: vnDate().toLocaleString('vi-VN'), size: 13, align: 'center' },
      { type: 'divider', style: 'solid' },
      { type: 'text', text: 'Chào Gieo Gieo — tiếng Việt có dấu: ăâêôơưđ', size: 15, align: 'center' },
      ...buildFooterLines(this.layout),
    ];
    const canvas = renderReceiptCanvas(content, this.paperWidthPx);
    await this.initPrinter();
    await this.printCanvasRaster(canvas);
    await this.feed(4);
  }
}
// ── js/posgieo/pos_printer.v1.js
class XprinterBillBridgeEngine {
  constructor() {
    this.paperWidthPx = 384;
    this.connected = false;
    this.baudRate = null; // không áp dụng cho đường Bluetooth qua app, giữ null để UI tự ẩn
  }

  async connect(mac) {
    if (!window.AndroidPrinter) throw new Error('Chức năng này chỉ hoạt động trong app Android');
    window.AndroidPrinter.connectBillPrinterBluetooth(mac);
    return new Promise((resolve, reject) => {
      let tries = 0;
      const timer = setInterval(() => {
        tries++;
        let ok = false;
        try { ok = window.AndroidPrinter.isBillPrinterAvailable(); } catch (e) {}
        if (ok || tries >= 10) {
          clearInterval(timer);
          this.connected = ok;
          if (ok) {
            POSPrinter.saveLayout({ billPrinterMac: mac });
            resolve({ baudRate: null });
          } else {
            reject(new Error('Không kết nối được — kiểm tra máy in đã bật & ghép nối Bluetooth chưa'));
          }
        }
      }, 500);
    });
  }

  async disconnect() {
    try { window.AndroidPrinter && window.AndroidPrinter.disconnectBillPrinter(); } catch (e) {}
    this.connected = false;
  }

  _sendRaw(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    window.AndroidPrinter.printBillRawBytes(btoa(binary));
  }

  async initPrinter() { this._sendRaw(new Uint8Array([0x1B, 0x40])); } // ESC @

  // Cùng chuẩn ESC/POS như engine Web Serial ở trên — xem chú thích ở đó.
  async openDrawer() { this._sendRaw(new Uint8Array([0x1B, 0x70, 0x00, 0x19, 0xFA])); }

  async feed(lines = 1) {
    const arr = [];
    for (let i = 0; i < lines; i++) arr.push(0x0A);
    this._sendRaw(new Uint8Array(arr));
  }

  // Logic dựng raster giống hệt XprinterWNN58E.printCanvasRaster — chỉ khác đường gửi cuối cùng
  async printCanvasRaster(canvas) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    const img = ctx.getImageData(0, 0, w, h).data;
    const bytesPerRow = Math.ceil(w / 8);
    const BAND = 200;

    for (let y0 = 0; y0 < h; y0 += BAND) {
      const bandH = Math.min(BAND, h - y0);
      const data = new Uint8Array(bytesPerRow * bandH);
      for (let y = 0; y < bandH; y++) {
        for (let x = 0; x < w; x++) {
          const idx = ((y0 + y) * w + x) * 4;
          const gray = img[idx] * 0.3 + img[idx + 1] * 0.59 + img[idx + 2] * 0.11;
          const isBlack = img[idx + 3] > 128 && gray < 160;
          if (isBlack) data[y * bytesPerRow + (x >> 3)] |= (0x80 >> (x & 7));
        }
      }
      const header = new Uint8Array([0x1D, 0x76, 0x30, 0x00,
        bytesPerRow & 0xFF, (bytesPerRow >> 8) & 0xFF,
        bandH & 0xFF, (bandH >> 8) & 0xFF]);
      this._sendRaw(header);
      this._sendRaw(data);
    }
  }

  async printTestPage() {
    const content = [
      { type: 'text', text: 'IN THỬ MÁY IN', size: 26, align: 'center', bold: true },
      { type: 'divider', style: 'dashed' },
      { type: 'text', text: 'Xprinter WNN58E — Bluetooth (app)', size: 15, align: 'center' },
      { type: 'text', text: vnDate().toLocaleString('vi-VN'), size: 13, align: 'center' },
      { type: 'divider', style: 'solid' },
      { type: 'text', text: 'Chào Gieo Gieo — tiếng Việt có dấu: ăâêôơưđ', size: 15, align: 'center' },
      ...buildFooterLines(POSPrinter.layout),
    ];
    const canvas = renderReceiptCanvas(content, this.paperWidthPx);
    await this.initPrinter();
    await this.printCanvasRaster(canvas);
    await this.feed(4);
  }
}
// ── js/posgieo/pos_printer.v1.js
function loadPrinterLayout() {
  // Đọc cache local trước (để có ngay khi mở app, tránh giật/trắng khi chưa kịp tải Firebase)
  const def = { paperWidth: 58, showLogo: true, feedLinesAfter: 3, fontSizeTitle: 28, fontSizeBody: 16, copies: 1, footerText: '', footerBold: false,
    billPrinterMac: null,  // MAC máy in Bill (Bluetooth) — nhớ để mọi máy bán hàng tự kết nối lại, không cần ghép lại
    temPrinterMac: null,   // MAC máy in Tem (LAN) — dùng để nhận diện đúng máy in khi IP đổi do DHCP
    temInvert: true };      // Đảo màu tem — mặc định BẬT (đúng chiều với thực tế máy in đang dùng)
  try {
    const raw = localStorage.getItem('pos_printer_layout_cache');
    return raw ? Object.assign(def, JSON.parse(raw)) : def;
  } catch (e) { return def; }
}
// ── js/posgieo/pos_printer.v1.js
function canvasToMonoBitmap(canvas, invert) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  const img = ctx.getImageData(0, 0, w, h).data;
  const bytesPerRow = Math.ceil(w / 8);
  const bitmap = new Uint8Array(bytesPerRow * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const gray = img[idx] * 0.3 + img[idx + 1] * 0.59 + img[idx + 2] * 0.11;
      let isBlack = img[idx + 3] > 128 && gray < 160;
      if (invert) isBlack = !isBlack;
      if (isBlack) bitmap[y * bytesPerRow + (x >> 3)] |= (0x80 >> (x & 7));
    }
  }
  return { w, h, bytesPerRow, bitmap };
}
// ── js/posgieo/pos_printer.v1.js
function _textToBytes(str) {
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) bytes[i] = str.charCodeAt(i) & 0xFF;
  return bytes;
}
// ── js/posgieo/pos_printer.v1.js
function _concatBytes(arrays) {
  let total = 0;
  arrays.forEach(a => total += a.length);
  const out = new Uint8Array(total);
  let offset = 0;
  arrays.forEach(a => { out.set(a, offset); offset += a.length; });
  return out;
}
// ── js/posgieo/pos_printer.v1.js
function canvasToEscPosBytes(canvas, copies) {
  const { bytesPerRow, h, bitmap } = canvasToMonoBitmap(canvas, POSTemPrinter.getInvert());
  const header = [0x1B, 0x40, // ESC @ — khởi tạo máy in
    0x1D, 0x76, 0x30, 0x00,   // GS v 0 — in raster bitmap, m=0 (bình thường)
    bytesPerRow & 0xFF, (bytesPerRow >> 8) & 0xFF,
    h & 0xFF, (h >> 8) & 0xFF];
  const one = _concatBytes([new Uint8Array(header), bitmap, new Uint8Array([0x0A, 0x0A])]);
  const n = Math.max(1, copies || 1);
  const parts = []; for (let i = 0; i < n; i++) parts.push(one);
  return _concatBytes(parts);
}
// ── js/posgieo/pos_printer.v1.js
function canvasToTsplBytes(canvas, copies) {
  const { bytesPerRow, h, bitmap } = canvasToMonoBitmap(canvas, POSTemPrinter.getInvert());
  // [FIX-tem-settings-cloud] Đọc qua getter (cloud → localStorage → mặc định) thay vì đọc
  // thẳng localStorage, để gap/offset dùng khi sinh lệnh TSPL luôn khớp màn cấu hình.
  const gap = POSTemPrinter.getGapMm();       // mặc định 2mm — chỉnh trong màn cấu hình cho khớp tem thật
  // Mặc định 1.5mm — giá trị đã test thật trên máy (khoảng đầu in↔dao xé), chỉnh trong màn
  // cấu hình ("Offset dọc") nếu máy khác cần số khác.
  const offset = POSTemPrinter.getOffsetMm();
  const n = Math.max(1, copies || 1);
  const header = _textToBytes(
    `SIZE ${TEM_LABEL_WIDTH_MM} mm,${TEM_LABEL_HEIGHT_MM} mm\r\n` +
    `GAP ${gap} mm,0 mm\r\n` +
    `SET TEAR ON\r\n` +
    `OFFSET ${offset} mm\r\n` +
    `DIRECTION 0\r\n` +
    `REFERENCE 0,0\r\n` +
    `CLS\r\n` +
    `BITMAP 0,0,${bytesPerRow},${h},0,`
  );
  const footer = _textToBytes(`\r\nPRINT 1,${n}\r\n`);
  return _concatBytes([header, bitmap, footer]);
}
// ── js/posgieo/pos_printer.v1.js
var _temLastSendAt = 0;
// ── js/posgieo/pos_printer.v1.js
function sendBytesToXprinterApp(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  const b64 = btoa(binary);
  const r = window.AndroidPrinter.printRawBytes(b64);
  const ok = r === undefined ? true : !!r;
  if (ok) _temLastSendAt = Date.now();
  return ok;
}
// ── js/posgieo/pos_printer.v1.js
function _temBridgeReady() {
  return !!(window.AndroidPrinter && typeof window.AndroidPrinter.printRawBytes === 'function');
}
// ── js/posgieo/pos_printer.v1.js
function _temFn(name) {
  try { return !!(window.AndroidPrinter && typeof window.AndroidPrinter[name] === 'function'); }
  catch (e) { return false; }
}
// ── js/posgieo/pos_printer.v1.js
var TEM_V2_FNS = ['getTemStatus', 'setTemKeepAlive', 'resetTemCounters'];
// ── js/posgieo/pos_printer.v1.js
function _temV2FnCount() { return TEM_V2_FNS.filter(_temFn).length; }
// ── js/posgieo/pos_printer.v1.js
function _temBridgeVersion() {
  try {
    const ap = window.AndroidPrinter;
    if (!ap) return 0;
    let raw = null;
    if (typeof ap.getBridgeVersion === 'function') raw = ap.getBridgeVersion();
    else if (ap.getBridgeVersion != null) raw = ap.getBridgeVersion;
    else if (typeof ap.getVersion === 'function') raw = ap.getVersion();
    else if (ap.bridgeVersion != null) raw = ap.bridgeVersion;
    const n = parseFloat(String(raw == null ? '' : raw).replace(/[^0-9.]/g, ''));
    if (isFinite(n) && n > 0) return n;
  } catch (e) {}
  return 0;
}
// ── js/posgieo/pos_printer.v1.js
function _temHasV2() {
  if (!_temBridgeReady()) return false;
  if (_temV2FnCount() > 0) return true;
  return _temBridgeVersion() >= 2;
}
// ── js/posgieo/pos_printer.v1.js
function _temStatus() {
  if (!_temFn('getTemStatus')) return null;
  try { return JSON.parse(window.AndroidPrinter.getTemStatus() || 'null'); }
  catch (e) { return null; }
}
// ── js/posgieo/pos_printer.v1.js
async function _temWaitDrain(maxMs) {
  const st0 = _temStatus();
  if (!st0) return;                       // v1: không biết được, phía gọi tự nghỉ cố định
  const t0 = Date.now();
  for (;;) {
    const st = _temStatus();
    if (!st || (st.pending || 0) <= 0) return;
    if (Date.now() - t0 > (maxMs || 8000)) return;
    await new Promise(r => setTimeout(r, 120));
  }
}
// ── js/posgieo/pos_printer.v1.js
var _temKeepAliveSig = null;
// ── js/posgieo/pos_printer.v1.js
function _temSyncKeepAlive() {
  if (!_temBridgeReady() || !_temFn('setTemKeepAlive')) return;
  const sig = POSTemPrinter.getEngine() === 'escpos' ? 'off' : 'tspl';
  if (sig === _temKeepAliveSig) return;   // không đổi thì khỏi gọi lại
  try {
    if (sig === 'off') window.AndroidPrinter.setTemKeepAlive('', 0);
    else window.AndroidPrinter.setTemKeepAlive(btoa('\r\n'), 20000);
    _temKeepAliveSig = sig;
  } catch (e) { console.warn('[tem] không đặt được keepalive', e); }
}
// ── js/posgieo/pos_printer.v1.js
function _temLocal(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
// ── js/posgieo/pos_printer.v1.js
function _temLocalSet(key, val) { try { localStorage.setItem(key, val); } catch (e) {} }
// ── js/posgieo/pos_printer.v1.js
function _temNum(raw) {
  if (raw === null || raw === undefined || raw === '') return NaN;
  return Number(raw);
}
// ── js/posgieo/pos_printer.v1.js
var POSTemPrinter = {
  // Cloud là nguồn chính; localStorage chỉ là dự phòng khi cloud chưa từng lưu.
  // [FIX-tem-wipe] Mặc định giờ là BẬT (trước đây là TẮT). Lý do: quán này LUÔN cần
  // tem cho mọi ly — trạng thái "chưa cấu hình" đúng ra phải là in, không phải im lặng.
  // Mặc định TẮT biến mọi sự cố mất cấu hình (xoá dữ liệu app, cài lại APK, đổi domain,
  // hay lỗi ghi đè cloud ở trên) thành "máy in hỏng" mà không có dấu hiệu gì. Muốn tắt
  // thật thì vào Máy in ▸ tab Máy in Tem gạt công tắc — lúc đó mới ghi false lên cloud.
  // ══════════════════════════════════════════════════════════════════════
  // [FIX-tem-enabled-pin] TRƯỚC ĐÂY đọc `POSPrinter.layout.temEnabled`, mà `layout` là bản
  // TRỘN giữa cache localStorage và cloud:
  //     POSPrinter.layout = Object.assign({}, POSPrinter.layout, cloud)
  // Object.assign chỉ ghi đè key nào CÓ trong cloud. Bản cũ dùng .set() từng xoá hẳn key
  // `temEnabled` khỏi cloud, nhưng cache trên từng tablet vẫn còn `temEnabled:false`. Cloud
  // không còn key đó nên không bao giờ ghi đè lại được → getter thấy boolean false → trả
  // false VĨNH VIỄN. Bản vá "mặc định BẬT" vì thế không bao giờ chạm tới được đúng những
  // máy đã dính lỗi, và in tem tự động chết lặng.
  //
  // Giờ chỉ tin CLOUD (nguồn dùng chung, ghi rõ ràng qua setEnabled), rồi mới tới cờ local
  // riêng của công tắc. Tuyệt đối không đọc từ `layout` đã bị trộn nữa.
  // ══════════════════════════════════════════════════════════════════════
  get enabled() {
    if (typeof _temCloudEnabled === 'boolean') return _temCloudEnabled;
    return _temLocal('pos_tem_print_enabled') !== 'false';
  },

  setEnabled(v) {
    const on = !!v;
    _temCloudEnabled = on;                                        // [FIX-tem-enabled-pin] có hiệu lực ngay
    _temLocalSet('pos_tem_print_enabled', on ? 'true' : 'false'); // cache local để mở app có ngay
    POSPrinter.saveLayout({ temEnabled: on });                    // nguồn chính: cloud, dùng chung mọi máy
  },

  getEngine() { return POSPrinter.layout.temEngine || _temLocal('pos_tem_engine') || 'tspl'; }, // mặc định TSPL — hợp với đa số máy in tem có gap
  setEngine(v) { _temLocalSet('pos_tem_engine', v); POSPrinter.saveLayout({ temEngine: v }); },

  getDpi() { return _temNum(POSPrinter.layout.temDpi) || _temNum(_temLocal('pos_tem_dpi')) || 203; },
  setDpi(v) { _temLocalSet('pos_tem_dpi', String(v)); POSPrinter.saveLayout({ temDpi: Number(v) || 203 }); },

  getGapMm() {
    const c = _temNum(POSPrinter.layout.temGapMm);
    if (isFinite(c) && c >= 0) return c;
    const g = _temNum(_temLocal('pos_tem_gap_mm'));
    return isFinite(g) && g >= 0 ? g : 2;
  },
  setGapMm(v) {
    const g = Math.max(0, Number(v) || 0);
    _temLocalSet('pos_tem_gap_mm', String(g)); POSPrinter.saveLayout({ temGapMm: g });
  },

  getOffsetMm() {
    const c = _temNum(POSPrinter.layout.temOffsetMm);
    if (isFinite(c)) return c;
    const o = _temNum(_temLocal('pos_tem_offset_mm'));
    return isFinite(o) ? o : 1.5;
  },
  setOffsetMm(v) {
    const o = Number(v) || 0;
    _temLocalSet('pos_tem_offset_mm', String(o)); POSPrinter.saveLayout({ temOffsetMm: o });
  },

  // Đảo màu bitmap — bật khi tem in ra bị NGƯỢC (nền đen, chữ trắng) do máy in hiểu ngược quy ước bit.
  // Lưu chung trên cloud (cùng chỗ với cấu hình in bill) — đồng bộ mọi máy bán hàng, mặc định BẬT.
  getInvert() { return POSPrinter.layout.temInvert !== false; },
  setInvert(v) { POSPrinter.saveLayout({ temInvert: !!v }); },

  // MAC máy in tem (LAN) đã ghép nối lần gần nhất — lưu cloud để mọi máy bán hàng tự nhận ra
  // đúng máy in khi quét mạng, không phải setup thủ công từng tablet.
  getMac() { return POSPrinter.layout.temPrinterMac || null; },
  setMac(mac) { POSPrinter.saveLayout({ temPrinterMac: mac }); },

  getStatus() { return { enabled: this.enabled, engine: this.getEngine(), dpi: this.getDpi(), gapMm: this.getGapMm(), offsetMm: this.getOffsetMm(), invert: this.getInvert() }; },

  // In 1 tem từ danh sách dòng chữ đã build sẵn — dùng chung cho in thử & in thật.
  // [REMOVE-rawbt] Chỉ còn MỘT đường in: cầu nối AndroidPrinter của app bọc.
  //
  // Lưu ý về việc CỐ Ý KHÔNG kiểm tra isAvailable() ở đây nữa. Trước đây dòng
  // `useApp = isAvailable()` vừa chọn đường truyền vừa đóng vai người gác cổng, mà
  // isAvailable() là tín hiệu không đáng tin cả hai chiều: nó báo "còn sống" khi socket
  // đã chết, và cũng có lúc báo "chết" khi thật ra vẫn gửi được. Dùng nó để TỪ CHỐI in
  // là tự tay vứt đi những lượt in lẽ ra thành công. Gửi byte vào một socket hỏng thì
  // không hại gì cả — cùng lắm là mất công. Nên nguyên tắc ở đây: CÓ CẦU NỐI THÌ CỨ GỬI.
  //
  // Chỉ ném lỗi khi KHÔNG CÓ cầu nối — đây là dữ kiện nhị phân chắc chắn (đang chạy ngoài
  // app bọc), không phải phỏng đoán về mạng, nên chặn ở đây là chặn đúng.
  printLabel(lines, copies) {
    if (!_temBridgeReady()) {
      throw new Error('Không có cầu nối máy in tem — chức năng in tem chỉ chạy trong app Android của quán');
    }
    const canvas = renderTemCanvas(lines);
    const bytes = this.getEngine() === 'escpos'
      ? canvasToEscPosBytes(canvas, copies)
      : canvasToTsplBytes(canvas, copies);
    // [FIX-bridge-v2] Trả về false khi app báo chắc chắn không gửi được, để nơi gọi đếm
    // đúng số tem hỏng thay vì báo "đã gửi" cho một socket đã chết.
    return sendBytesToXprinterApp(bytes);
  },

  // Nội dung 1 tem — layout: [thương hiệu ...................... mã bill · X/Y] → tên món + size
  // (TO NHẤT) → mỗi topping 1 dòng riêng → đường kẻ đứt → giá (đậm, căn phải) → giờ đặt → ghi chú
  // tích điểm. seq/total = số thứ tự ly này / tổng số ly trong CẢ đơn (không phải số dòng món),
  // để nhân viên dễ đối chiếu đã đủ tem cho cả đơn chưa (vd đơn 6 ly hiện "3/6").
  buildItemLabelLines(order, item, seq, total) {
    const nameLine = `${item.name}${item.size && item.size !== '-' ? ' (' + item.size + ')' : ''}`;
    const toppings = item.toppings || [];
    // [FIX-tem-price] TRƯỚC ĐÂY tem chỉ in item.price (giá ly gốc) — nếu ly có topping trả phí
    // thì giá in trên tem THẤP HƠN số tiền khách thực trả (VD ảnh chụp: ly Phù Nam 25.000đ +3
    // topping nhưng tem in ra vẫn ghi 25.000đ, đúng ra phải là 37.000đ). Giờ cộng thêm tổng giá
    // topping (bỏ qua topping được tặng miễn phí, giá = 0) để giá trên tem luôn khớp với giá
    // ly đó trên hoá đơn.
    const toppingsTotal = tpSum(toppings);
    const priceStr = (item.price != null) ? fmt((item.price || 0) + toppingsTotal) : '';
    const seqStr = (total && total > 1 && seq) ? `  ${seq}/${total}` : '';
    // [NEW-ICE] chỉ in nhãn đá khi KHÁC mặc định (đá chung) — tem đá chung không cần ghi gì thêm
    const iceModeLbl = (!item.isFood && item.ice && item.ice !== 'chung') ? item.ice : null;
    return [
      { type: 'row',
        left:  { text: 'Sữa gạo Gieo gieo', size: 12, bold: true },
        right: { text: `${order.billCode || ''}${seqStr}`, size: 12, bold: true } },
      { text: nameLine, size: 24, align: 'left', bold: true, noWrap: true },
      iceModeLbl ? { text: (iceModeLbl === 'khong' ? '🚫 KHÔNG ĐÁ' : '🧊 ĐÁ RIÊNG'), size: 16, align: 'left', bold: true } : null,
      ...toppings.map(t => ({ text: '+ ' + tpLabel(t) + (t.price ? ` (+${fmt((Number(t.price)||0) * tpQty(t))})` : ''), size: 14, align: 'left' })),
      { type: 'divider' },
      priceStr ? { text: priceStr, size: 22, align: 'right', bold: true } : null,
      { text: `${order.date || ''} ${order.time || ''}`, size: 10, align: 'left' },
      { text: 'Tích 6 điểm nhận 1 ly miễn phí', size: 10, align: 'left' },
    ].filter(Boolean);
  },

  // In tem cho 1 danh sách món bất kỳ — mỗi LY là 1 tem riêng (không gộp qty vào lệnh "copies"
  // nữa) vì mỗi tem giờ có số thứ tự "X/Y" khác nhau, không thể dùng chung 1 bitmap cho nhiều
  // bản sao như trước. Gửi TUẦN TỰ, nghỉ 500ms giữa các tem để máy in kịp xử lý lệnh trước.
  // totalOverride/startSeq cho phép in lại đúng số thứ tự gốc khi chỉ in lại 1 món (xem
  // temReprintOneItem trong phần Chi tiết đơn).
  // [FIX-tem-interleave] Hàng đợi in tem. Hai bill thanh toán cách nhau vài giây thì TRƯỚC ĐÂY
  // hai lượt in chạy song song và chèn xen kẽ nhau tại các mốc nghỉ 500ms → tem ra khỏi máy
  // theo kiểu K01, K02, K01, K02, nhân viên phải ngồi phân loại lại từng tem. Mọi LƯỢT in
  // (tem đơn, in lại, tem lô) đều xếp hàng qua đây: lượt sau chờ lượt trước xong hẳn.
  _queue: Promise.resolve(),

  _enqueue(fn) {
    const next = POSTemPrinter._queue.then(fn, fn); // lỗi lượt trước KHÔNG được chặn lượt sau
    POSTemPrinter._queue = next.catch(() => {});    // giữ hàng đợi luôn ở trạng thái chạy được
    return next;
  },

  async printLabelsForItems(order, items, totalOverride, startSeq) {
    return POSTemPrinter._enqueue(() => this._printBatch(order, items, totalOverride, startSeq));
  },

  async _printBatch(order, items, totalOverride, startSeq) {
    // [REMOVE-rawbt] Không có cầu nối thì báo MỘT lần rồi thôi — không chạy vòng lặp để
    // mỗi ly ném một lỗi giống hệt nhau. Đây là chặn dựa trên dữ kiện chắc chắn (đang chạy
    // ngoài app bọc), khác hoàn toàn với việc chặn dựa trên phỏng đoán trạng thái mạng.
    if (!_temBridgeReady()) {
      toast('⚠ In tem chỉ chạy trong app Android của quán — mở app để in tem');
      return { sentOk: 0, failed: 0 };
    }
    // [FIX-tem-keepalive] Chốt chặn cuối: socket LAN tới máy in tem có thể vừa bị máy in tự
    // đóng do nhàn rỗi. Nối lại trước khi in (đường IP đã nhớ chỉ tốn ~1s) để không bao giờ
    // gửi lệnh vào một kết nối đã chết — trường hợp app báo "đã gửi" mà máy in im lặng.
    // [FIX-bridge-v2] Ghi chú cũ ở đây kết luận "isAvailable() không đáng tin cả HAI CHIỀU".
    // Đọc mã native mới thấy nguyên nhân thật: isAvailable() chỉ phản ánh trạng thái của
    // biến temConnection, mà chính trang web này đã ghi đè biến đó bằng những kết nối hỏng
    // do gọi connectPrinter() chồng nhau. Tức là web tự làm hỏng tín hiệu, rồi xây thêm cả
    // một tầng logic để đối phó với tín hiệu hỏng do chính nó gây ra.
    // Đã có khoá chống gọi chồng (temEnsureConnected) nên tín hiệu này giờ đáng tin. Vẫn
    // giữ nguyên tắc CỨ THỬ GỬI: chỉ cảnh báo, không tự ý từ chối in — nhưng giờ nếu gửi
    // trượt thật thì cuối lượt sẽ báo đúng số tem hỏng thay vì im lặng.
    // [FIX-cold-socket] Chốt chặn cho trường hợp KHÔNG có keepalive (app cũ, hoặc
    // app mới nhưng thiếu setTemKeepAlive). Máy in tem LAN tự đóng socket sau 30–90
    // giây nhàn rỗi. Không có keepalive thì giữa hai bill socket gần như chắc chắn
    // đã chết — nhưng isAvailable() vẫn báo "còn sống" nên temEnsureConnected() trả
    // về true ngay và KHÔNG nối lại. Bytes đi vào socket chết, printRawBytes() trả
    // undefined (mã cũ coi là thành công), không tem nào ra và không một cảnh báo.
    // Đây chính là "bấm thanh toán không tự in tem, vào Lịch sử in tay thì được".
    //
    // Chỉ ép nối lại khi ĐỦ CẢ HAI: không có keepalive, VÀ đã nguội quá ngưỡng.
    // Có keepalive thì tuyệt đối không đụng vào (xem [REVERT-stale]: gọi
    // connectPrinter lúc socket còn sống làm máy in single-session từ chối thẳng).
    // Cầu nối CÓ keepalive: tin native giữ socket, KHÔNG ép nối theo thời gian (gói
    // keepalive không đi qua sendBytesToXprinterApp nên _temLastSendAt vẫn cứ già đi
    // dù socket hoàn toàn khoẻ — lấy nó làm mốc sẽ đá văng những kết nối đang tốt).
    // Chỉ ép khi chính app báo có lỗi ở lượt trước — đó là bằng chứng, không phải suy đoán.
    const _coNguoi = !_temFn('setTemKeepAlive');
    const _stTruoc = _temStatus();
    const _canEp = _coNguoi
      ? (Date.now() - _temLastSendAt) > TEM_COLD_SOCKET_MS
      : !!(_stTruoc && _stTruoc.lastError);
    if (_canEp) {
      try { await _temForceReconnect(); } catch (e) { console.warn('[tem] ép nối lại lỗi', e); }
    }
    let _conn = true;
    try { _conn = await temEnsureConnected(); } catch (e) { console.warn('[tem] nối lại lỗi', e); }
    if (!_conn) toast('⚠ Máy in tem báo mất kết nối — vẫn đang thử gửi, để ý xem tem có ra không');
    // [FIX-bridge-v2] Đặt lại bộ đếm của app để cuối lượt đọc được ĐÚNG số tem của lượt này.
    if (_temHasV2() && typeof window.AndroidPrinter.resetTemCounters === 'function') {
      try { window.AndroidPrinter.resetTemCounters(); } catch (e) {}
    }
    const list = items || [];
    const total = totalOverride || list.reduce((s, it) => s + Math.max(1, (it && it.qty) || 1), 0);
    let seq = startSeq || 1;
    let failed = 0, sentOk = 0, _attempted = 0;
    for (const item of list) {
      const qty = Math.max(1, (item && item.qty) || 1);
      for (let i = 0; i < qty; i++) {
        _attempted++;
        // [FIX-tem-partial-loss] Mỗi tem lỗi riêng lẻ chỉ đếm vào `failed` rồi ĐI TIẾP —
        // một tem hỏng không được làm mất sạch tem còn lại của đơn.
        try {
          // [FIX-bridge-v2] printLabel() giờ trả false khi app báo chắc chắn không gửi được.
          if (this.printLabel(this.buildItemLabelLines(order, item, seq, total), 1) === false) failed++;
          else sentOk++;
        } catch (e) {
          failed++;
          console.warn('[tem] lỗi in tem ' + seq + '/' + total, e);
        }
        seq++;
        // [FIX-tem-flowcontrol] TRƯỚC ĐÂY nghỉ đúng 500ms cố định, không cần biết máy in
        // đã in xong tem trước chưa. Nhưng một tem TSPL có `SET TEAR ON` mất ~1–1,5 giây
        // (lùi giấy về rồi đẩy ra dao xé), tức app nạp nhanh gấp 2–3 lần tốc độ máy in rút
        // ra. Đơn 6 ly dồn ~58KB vào buffer chỉ vài chục KB của module LAN — đầy buffer là
        // nó đóng thẳng socket. Đó chính là "mất kết nối khi vừa bấm bill".
        // Giờ chờ app gửi hết hàng đợi rồi mới cộng thêm một nhịp cố định cho phần cơ khí.
        await _temWaitDrain(8000);
        await new Promise(r => setTimeout(r, 700));
      }
    }
    // [FIX-bridge-v2] Số liệu từ app là nguồn sự thật — nó biết byte có thật sự ra socket
    // hay không, còn phía web chỉ biết mình đã đưa lệnh đi.
    await _temWaitDrain(10000);
    const _st = _temStatus();
    if (_st) {
      // Lấy con số XẤU HƠN trong hai nguồn, vì không nguồn nào bao trọn nguồn kia: phía web
      // biết những tem vỡ ngay lúc dựng ảnh (app không thấy), còn app biết những tem gửi
      // trượt trên socket (web không thấy). Dùng max để không bỏ sót, và cũng không đếm đôi
      // trường hợp cả hai cùng ghi nhận.
      failed = Math.max(failed, _st.failed || 0);
      sentOk = Math.max(0, _attempted - failed);
    }
    if (failed) {
      const _why = (_st && _st.lastError) ? ' (' + _st.lastError + ')' : '';
      toast('⚠ ' + failed + '/' + (failed + sentOk) + ' tem chưa in được' + _why + ' — vào Lịch sử đơn để in lại');
    }
    return { sentOk, failed };
  },

  // Nội dung 1 tem BÁN THÀNH PHẨM (lô chế biến).
  // Tem chỉ 40×30mm (~320×240px ở 203dpi) nên chữ là tài nguyên khan hiếm nhất:
  // càng nhiều DÒNG thì hệ số co giãn càng nhỏ, chữ càng bé, dán lên hũ trong bếp
  // thiếu sáng là không đọc nổi. Nên gói vào 4 dòng, tận dụng hàng TRÁI–PHẢI để
  // nhét 2 thông tin trên cùng một dòng thay vì mỗi thứ một dòng.
  // Viết tắt CB (chế biến) và HSD (hạn sử dụng) — đây là hai từ nhân viên bếp đọc
  // hàng chục lần mỗi ngày, rút gọn để dành chỗ cho SỐ, thứ thật sự cần đọc nhanh.
  // Tên món và HSD là hai thứ to nhất: nhìn tem là biết ngay "cái gì" và "còn dùng
  // được không".
  // [NEW] Nội dung tem KHO — dán lên chai/hộp nguyên liệu ngay khi nhận hàng.
  //
  // Bố cục theo thứ tự người dùng cần nhìn: QR để quét (việc thường xuyên nhất) → tên
  // nguyên liệu (to nhất, để nhặt đúng chai giữa kệ) → mã chữ + dung tích → ngày nhập +
  // người nhận. Mã in CẢ dạng QR lẫn dạng chữ, và là CÙNG MỘT chuỗi — không tạo hai định
  // danh khác nhau, nếu không sẽ có ngày "quét ra A, mắt đọc B".
  //
  // Hạn sau khi mở KHÔNG in ở đây: lúc nhập chưa mở nên chưa biết ngày hết hạn. Số giờ đã
  // lưu trong bản ghi; tem in lại lúc mở nắp mới có dòng HSD thật.
  buildStockLabelLines(c) {
    const p2 = n => String(n).padStart(2, '0');
    const d = c.receivedAt ? vnDate(c.receivedAt) : vnDate();
    const ngay = isNaN(d) ? '' : `${p2(d.getDate())}/${p2(d.getMonth() + 1)}`;
    const nvNgan = (c.receivedBy || '').trim().split(/\s+/).slice(-2).join(' ');
    const dungTich = c.trackingMode === 'batch'
      ? `Lô ${fmtPrepQty(c.baseQty)} ${c.unit || ''}`.trim()
      : `${fmtPrepQty(c.baseQty)} ${c.unit || ''}`.trim();
    return [
      { type: 'qr', text: c.code || '', size: 92, align: 'center' },
      { text: c.itemName || '', size: 22, align: 'center', bold: true, noWrap: true },
      { type: 'row',
        left:  { text: c.code || '', size: 15, bold: true },
        right: { text: dungTich, size: 15, bold: true } },
      { type: 'row',
        left:  { text: `Nhập ${ngay}`, size: 12 },
        right: { text: nvNgan, size: 12 } },
    ].filter(Boolean);
  },

  async printStockLabel(c, copies) {
    return this.printLabel(this.buildStockLabelLines(c), Math.max(1, Number(copies) || 1));
  },

  // [TEM MỞ] Tem in lại lúc MỞ cho nguyên liệu dùng thẳng (topping đóng gói sẵn...) — bao bì
  // gốc mang mã c.code bị vứt ngay khi mở, nên tem này GIỮ NGUYÊN mã cũ (không sinh mã mới),
  // chỉ thêm mốc giờ mở, để dán sang dụng cụ đựng. Xem submitOpenContainer()/openOpenLabelPrintSheet.
  buildOpenLabelLines(c) {
    const p2 = n => String(n).padStart(2, '0');
    const d = c.openedAt ? vnDate(c.openedAt) : vnDate();
    const ngayGio = isNaN(d) ? '' : `${p2(d.getDate())}/${p2(d.getMonth() + 1)} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
    const nvNgan = (c.openedBy || '').trim().split(/\s+/).slice(-2).join(' ');
    return [
      { type: 'qr', text: c.code || '', size: 92, align: 'center' },
      { text: c.itemName || '', size: 22, align: 'center', bold: true, noWrap: true },
      { type: 'row',
        left:  { text: 'TEM MỞ', size: 15, bold: true },
        right: { text: c.code || '', size: 15, bold: true } },
      { type: 'row',
        left:  { text: `Mở ${ngayGio}`, size: 12 },
        right: { text: nvNgan, size: 12 } },
      // [HẠN DÙNG 23/10] Tem gia hạn (chỉ khi đã gia hạn): lần gia hạn + người xác nhận + hạn mới.
      ...((c.expiryExtensions || []).length ? [{ type: 'divider' },
        { text: `GIA HẠN lần ${c.expiryExtensions.length} · ${String((c.expiryExtensions.at(-1) || {}).by || '').trim().split(/\s+/).slice(-2).join(' ')}`, size: 14, align: 'left', bold: true, noWrap: true },
        { text: `HSD: ${fmtPrepTime(c.expiresAt)}`, size: 20, align: 'left', bold: true, noWrap: true }] : []),
    ].filter(Boolean);
  },

  async printOpenLabel(c, copies) {
    return this.printLabel(this.buildOpenLabelLines(c), Math.max(1, Number(copies) || 1));
  },

  buildPrepBatchLabelLines(b) {
    const dt = (iso) => {
      if (!iso) return null;
      const d = vnDate(iso);
      if (isNaN(d)) return null;
      const p = (n) => String(n).padStart(2, '0');
      return { ngay: `${p(d.getDate())}/${p(d.getMonth() + 1)}`,
               nam:  d.getFullYear(),
               gio:  `${p(d.getHours())}:${p(d.getMinutes())}` };
    };
    const lam = dt(b.finishedAt);
    const het = dt(b.expiresAt);
    // HSD — dòng quan trọng nhất trên tem, luôn đứng riêng và to nhất.
    let hsd;
    if (b.shelfLifeType === 'endOfDay') hsd = `HSD: Hết ca ${lam ? lam.ngay : ''}`;
    else if (b.shelfLifeType === 'none' || !het) hsd = 'HSD: Không đặt hạn';
    else hsd = `HSD: ${het.ngay} ${het.gio}`;
    // Tên nhân viên rút còn 2 từ cuối ("Nguyễn Thị Thanh Hương" → "Thanh Hương").
    // Tên đầy đủ chiếm nửa tem và bị co xuống ~2mm, nhỏ hơn cả dòng phụ. Quán chỉ
    // vài nhân viên nên 2 từ cuối là đủ nhận ra; cần truy đúng người thì tra số lô,
    // bản ghi lô có lưu cả họ tên đầy đủ lẫn mã nhân viên.
    const nvNgan = (b.finishedBy || '').trim().split(/\s+/).slice(-2).join(' ');
    const sl = (b.qtyInitial != null) ? `${fmtPrepQty(b.qtyInitial)} ${b.unit || ''}`.trim() : '';
    return [
      b.batchCode ? { type: 'qr', text: b.batchCode, size: 84, align: 'center' } : null,
      // Số lô + khối lượng — thông tin tra cứu, để nhỏ nhất
      { type: 'row',
        left:  { text: `Lô ${b.batchCode || ''}`, size: 12, bold: true },
        right: { text: sl, size: 12, bold: true } },
      // Tên món — to nhất, tự co nếu tên dài
      { text: b.prepName || '', size: 26, align: 'left', bold: true, noWrap: true },
      // Ngày + giờ chế biến gộp một ô, nhân viên chế biến ô còn lại
      { type: 'row',
        left:  { text: `CB ${lam ? lam.ngay + ' ' + lam.gio : ''}`, size: 15 },
        right: { text: nvNgan, size: 15 } },
      { type: 'divider' },
      // [BTP ÂM 23/10] Tem gia hạn: ghi rõ lần gia hạn + người xác nhận (HSD bên dưới đã là hạn mới).
      (b.expiryExtensions || []).length ? { text: `GIA HẠN lần ${b.expiryExtensions.length} · ${String((b.expiryExtensions.at(-1) || {}).by || '').trim().split(/\s+/).slice(-2).join(' ')}`, size: 15, align: 'left', bold: true, noWrap: true } : null,
      { text: hsd, size: 22, align: 'left', bold: true, noWrap: true },
    ].filter(Boolean);
  },

  // In tem cho 1 lô bán thành phẩm. KHÔNG phụ thuộc công tắc in tem tự động
  // (this.enabled) — đó là công tắc cho tem ly bán hàng; ở đây nhân viên bấm tay
  // thì tức là đang chủ động muốn in.
  async printPrepBatchLabel(b, copies) {
    return this.printLabel(this.buildPrepBatchLabelLines(b), Math.max(1, Number(copies) || 1));
  },

  // In tem TỰ ĐỘNG cho toàn bộ món trong đơn lúc thanh toán — chỉ chạy khi tính năng in tem
  // đang BẬT (this.enabled). In lại thủ công sau này KHÔNG qua hàm này (không bị chặn bởi
  // công tắc tự động), xem temReprintAll()/temReprintOneItem() ở phần Chi tiết đơn.
  async printOrderLabels(order) {
    if (!this.enabled) {
      // [FIX-tem-settings-cloud] TRƯỚC ĐÂY chỗ này `return` CHẾT LẶNG: công tắc in tem tắt là
      // bấm bill xong không có tem mà không một dòng thông báo nào, nhân viên tưởng máy in hỏng
      // và phải mò vào tab Lịch sử in lại từng đơn. Giờ nhắc đúng 1 lần mỗi phiên mở app —
      // đủ để biết ngay nguyên nhân, không phiền vì lặp lại ở từng bill.
      if (!POSTemPrinter._warnedDisabled) {
        POSTemPrinter._warnedDisabled = true;
        toast('🔕 In tem đang TẮT — vào Máy in ▸ tab Máy in Tem để bật "Tự động in tem"');
      }
      return;
    }
    // [FIX-tem-partial-loss] Lúc thanh toán hàm này được gọi KHÔNG await (cố ý, để không chặn
    // luồng bán hàng) — nên nếu nó reject thì thành unhandled rejection, không ai bắt được.
    // Nuốt lỗi tại đây; từng tem lỗi đã được _printBatch báo cho nhân viên rồi.
    try {
      await this.printLabelsForItems(order, order.itemsArray || []);
    } catch (e) {
      console.warn('[tem] in tem đơn ' + (order && order.billCode || '') + ' lỗi', e);
    }
  },

  _warnedDisabled: false,

  printTestLabel() {
    // In thử dùng đúng buildItemLabelLines() thật (không phải nội dung viết tay riêng) để
    // tem in thử LUÔN khớp 100% với tem in thật lúc bán hàng — kể cả cách cộng giá topping
    // và cách co giãn cỡ chữ theo nội dung.
    const fakeOrder = { billCode: 'K01', date: vnDate().toLocaleDateString('vi-VN'), time: vnDate().toLocaleTimeString('vi-VN') };
    const fakeItem = {
      name: 'Lục trà Macchiato', size: 'M',
      price: 28000,
      toppings: [ { name: 'Thạch dừa', price: 5000 }, { name: 'Trân châu', price: 5000 } ]
    };
    return this.printLabel(this.buildItemLabelLines(fakeOrder, fakeItem, 2, 6));
  }
};
// ── js/posgieo/pos_printer.v1.js
function _temPrinterReady() {
  // [REMOVE-rawbt] TRƯỚC ĐÂY trả về true khi không có cầu nối, vì đường RawBT vẫn in được
  // mà không có cách kiểm tra trước. Đường đó đã bị xoá — ngoài app bọc giờ là KHÔNG in được,
  // nên phải trả về false cho trung thực, để chấm trạng thái và các cảnh báo nói đúng sự thật.
  if (!_temBridgeReady()) return false;
  try { return window.AndroidPrinter.isAvailable(); } catch (e) { return false; }
}
// ── js/posgieo/pos_printer.v1.js
function _temSavedIp() { try { return localStorage.getItem('pos_tem_last_ip') || null; } catch (e) { return null; } }
// ── js/posgieo/pos_printer.v1.js
function _temSaveIp(ip) { try { if (ip) localStorage.setItem('pos_tem_last_ip', ip); } catch (e) {} }
// ── js/posgieo/pos_printer.v1.js
var TEM_COLD_SOCKET_MS = 25000;
// ── js/posgieo/pos_printer.v1.js
async function _temForceReconnect() {
  if (!_temBridgeReady()) return false;
  const ip = _temSavedIp();
  if (ip && typeof window.AndroidPrinter.connectPrinter === 'function') {
    try { window.AndroidPrinter.connectPrinter(ip); } catch (e) { return false; }
    const ok = await _waitForTemReady(6, 200);
    if (ok) { _temLastSendAt = Date.now(); _updatePrinterQuickStatusUI(); return true; }
  }
  return false;
}
// ── js/posgieo/pos_printer.v1.js
async function _temTryConnectSavedIp() {
  const ip = _temSavedIp();
  if (!ip || !window.AndroidPrinter || typeof window.AndroidPrinter.connectPrinter !== 'function') return false;
  try { window.AndroidPrinter.connectPrinter(ip); } catch (e) { return false; }
  return await _waitForTemReady(6, 200); // đợi tối đa ~1.2s
}
// ── js/posgieo/pos_printer.v1.js
var _temConnectInFlight = null;
// ── js/posgieo/pos_printer.v1.js
function _temTrackInFlight(p) {
  _temConnectInFlight = p;
  const clear = () => { if (_temConnectInFlight === p) _temConnectInFlight = null; };
  p.then(clear, clear);
  return p;
}
// ── js/posgieo/pos_printer.v1.js
function temEnsureConnected() {
  if (!_temBridgeReady()) return Promise.resolve(false);
  if (_temPrinterReady()) { _temSyncKeepAlive(); return Promise.resolve(true); }
  if (_temConnectInFlight) return _temConnectInFlight;   // gộp vào lượt đang chạy
  return _temTrackInFlight(
    _temDoEnsureConnected()
      .catch(e => { console.warn('[tem] nối lại lỗi', e); return false; })
      .then(ok => { if (ok) _temSyncKeepAlive(); return ok; })
  );
}
// ── js/posgieo/pos_printer.v1.js
function _temQuietReconnect() {
  if (!_temBridgeReady()) return Promise.resolve(false);
  if (_temPrinterReady()) return Promise.resolve(true);
  if (_temConnectInFlight) return _temConnectInFlight;
  return _temTrackInFlight((async () => {
    if (await _temTryConnectSavedIp()) return true;
    const now = Date.now();
    if (now - _temLastDiscoveryAt < TEM_DISCOVERY_MIN_GAP_MS) return false;
    _temLastDiscoveryAt = now;
    try { temAppDiscoverAndConnect(false); } catch (e) { return false; }
    return await _waitForTemReady(10, 400);
  })().catch(e => { console.warn('[tem] watchdog nối lỗi', e); return false; })
      .then(ok => { if (ok) _temSyncKeepAlive(); return ok; }));
}
// ── js/posgieo/pos_printer.v1.js
async function _temDoEnsureConnected() {
  // [REMOVE-rawbt] Ngoài app bọc thì không có gì để kết nối và cũng không in được nữa —
  // trả false. Nơi gọi (_printBatch) đã chặn sớm và báo rõ trước khi tới đây.
  if (!_temBridgeReady()) return false;
  // ══════════════════════════════════════════════════════════════════════════
  // [REVERT-stale] ĐÃ GỠ BỎ đoạn "socket nguội quá 20s thì ép connectPrinter() lại".
  //
  // Vì sao nó phá: gần như MỌI máy in tem LAN chỉ nhận ĐÚNG MỘT phiên TCP tại một thời
  // điểm (cổng 9100 là single-session). Gọi connectPrinter() trong khi socket cũ VẪN CÒN
  // MỞ nghĩa là mở phiên thứ hai — máy in từ chối thẳng. Nếu app native lại coi lần từ
  // chối đó là "mất kết nối" thì kết cục là: đang kết nối tốt → bị chính bản vá này đá
  // văng ra. Cứ mỗi lần in cách nhau hơn 20 giây (tức gần như mọi lần) lại đá một phát.
  //
  // Đó là lý do sau bản vá trước máy "khó kết nối và giữ kết nối hơn hẳn". Quay lại
  // nguyên tắc cũ, đúng đắn: ĐANG KẾT NỐI THÌ ĐỂ YÊN, chỉ nối lại khi thật sự đã rớt.
  // ══════════════════════════════════════════════════════════════════════════
  if (_temPrinterReady()) return true;
  if (await _temTryConnectSavedIp()) { _updatePrinterQuickStatusUI(); return true; }
  try { temAppDiscoverAndConnect(false); } catch (e) { return false; }
  const ok = await _waitForTemReady(10, 400); // ~4s: gồm 2.2s chờ quét + thời gian nối
  _updatePrinterQuickStatusUI();
  return ok;
}
// ── js/posgieo/pos_printer.v1.js
var _temWatchdogTimer = null;
// ── js/posgieo/pos_printer.v1.js
var _temWatchdogBusy = false;
// ── js/posgieo/pos_printer.v1.js
var _temLastDiscoveryAt = 0;
// ── js/posgieo/pos_printer.v1.js
var TEM_DISCOVERY_MIN_GAP_MS = 180000;
// ── js/posgieo/pos_printer.v1.js
function startTemConnectionWatchdog() {
  if (_temWatchdogTimer || !window.AndroidPrinter) return;
  // [FIX-bridge-v2] Trên APK CŨ (v1) connectPrinter() là thao tác phá hoại — mỗi lần gọi rò
  // rỉ một socket và chiếm mất phiên TCP duy nhất của máy in. Watchdog nền gọi nó đều đặn
  // cả ca chính là thứ biến một sự cố nhỏ thành hỏng hẳn. Trên bản đó KHÔNG chạy watchdog:
  // chỉ nối lại đúng lúc sắp in, là đủ và an toàn hơn nhiều.
  // [FIX-bridge-detect] Trước đây chặn theo _temHasV2() suy từ getBridgeVersion.
  // Dò nhầm là watchdog không bao giờ chạy — không ai nối lại giữa hai bill, và
  // đó chính là đường dẫn tới "bấm thanh toán mà không có tem nào ra".
  // Điều kiện thật sự cần: app có keepalive HOẶC báo được trạng thái. Có ít nhất
  // một trong hai nghĩa là cầu nối đã đủ mới để connectPrinter() không phá hoại.
  if (!_temFn('setTemKeepAlive') && !_temFn('getTemStatus')) {
    console.warn('[tem] cầu nối cũ (không có keepalive/status) — tắt watchdog nền, chỉ nối lại khi sắp in');
    return;
  }
  _temWatchdogTimer = setInterval(() => {
    if (_temWatchdogBusy) return;                    // lượt nối lại trước chưa xong
    if (!POSTemPrinter.enabled) return;              // đang tắt in tem — khỏi làm phiền máy in
    if (document.hidden) return;                     // app đang ẩn — đỡ tốn pin, mở lại sẽ nối
    if (_temPrinterReady()) return;                  // vẫn đang kết nối — KHÔNG đụng gì tới máy in
    // [FIX-watchdog-backoff] TRƯỚC ĐÂY watchdog gọi thẳng temEnsureConnected(), mà hàm đó
    // khi nối bằng IP thất bại sẽ QUÉT UDP TOÀN MẠNG LAN (startLanDiscovery + chờ 2.2s +
    // chờ nối 4s). Tức là khi máy in tắt/rớt mạng, cứ 10 giây app lại phát một đợt quét
    // broadcast ra toàn bộ WiFi của quán, liên tục không nghỉ. Vừa làm nghẽn mạng vừa khiến
    // chính việc kết nối lại khó khăn hơn — quét đợt sau đè lên đợt trước, chưa kịp xong.
    //
    // Trước đây lỗi này không lộ ra vì công tắc in tem đang bị TẮT nên watchdog ngủ đông.
    // Nay công tắc mặc định BẬT, watchdog chạy thật, nên phải có phanh:
    //   · Mỗi nhịp 10s: CHỈ thử IP đã nhớ (~1.2s, không phát broadcast, rất rẻ).
    //   · Quét LAN toàn mạng: nhiều nhất 3 PHÚT một lần, chỉ khi IP đã nhớ không ăn.
    _temWatchdogBusy = true;
    // [FIX-tem-singleflight] Đi qua khoá chung thay vì gọi thẳng _temTryConnectSavedIp() —
    // trước đây watchdog có thể bắn connectPrinter() ngay giữa lúc thu ngân đang in.
    _temQuietReconnect()
      .then(() => _updatePrinterQuickStatusUI())
      .catch(e => console.warn('[temWatchdog] nối lại lỗi', e))
      .finally(() => { _temWatchdogBusy = false; });
  }, 30000); // [FIX-tem-singleflight] 30s thay vì 10s. Với keepalive giữ socket sống, socket
             // gần như không còn rơi nữa, nên watchdog chỉ còn là lưới an toàn — chạy dày
             // chỉ tổ tăng số lần đụng vào máy in mà không được gì.

  // Nối lại ngay khi quay lại app (trường hợp hay gặp nhất: tablet ngủ dậy, socket đã chết)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && POSTemPrinter.enabled) {
      temEnsureConnected().catch(() => {});
    }
  });
}
// ── js/posgieo/pos_shift_closing.v2.js
function orderCashAmountPOS(o) {
  const adds = o.addons || [];
  const addonTotal = adds.reduce((s,a)=>s+(Number(a.amount)||0),0);
  const addonPaid = adds.filter(a=>(a.method||'').includes('TIỀN MẶT')).reduce((s,a)=>s+(Number(a.amount)||0),0);
  // splitGroups chỉ chứa tiền gốc; total đã gồm các lần mua bổ sung.
  if(o.method === 'TÍNH RIÊNG') return (o.splitGroups||[]).filter(g=>g.method==='TIỀN MẶT').reduce((s,g)=>s+(Number(g.total)||0),0)+addonPaid;
  return ((o.method||'').includes('TIỀN MẶT') ? Math.max(0,(Number(o.total)||0)-addonTotal) : 0)+addonPaid;
}
// ── js/posgieo/pos_thanh_toan.v2.js
function stampPromotionLabel(value){
  const label=String(value==null?'':value);
  return /^__free_stamp__\d+$/.test(label)?'Ly miễn phí (6 tem)':label;
}
// ── posgieo.html
var ICE_LABELS = { chung: 'Đá chung', rieng: 'Đá riêng', khong: 'Không đá' };
// ── posgieo.html
var PRINTER_LAYOUT_FB_PATH = 'printer_layout_gieogieo';
// ── posgieo.html
var _temCloudEnabled;
// ── posgieo.html
function syncPrinterLayoutFromCloud() {
  db.ref(PRINTER_LAYOUT_FB_PATH).on('value', snap => {
    const cloud = snap.val();
    if (!cloud) return; // chưa có ai cấu hình trên Firebase — giữ nguyên cache local hiện tại
    POSPrinter.layout = Object.assign({}, POSPrinter.layout, cloud);
    // [FIX-tem-enabled-pin] Chụp riêng giá trị gốc từ cloud TRƯỚC khi nó bị hoà vào layout.
    if (typeof cloud.temEnabled === 'boolean') _temCloudEnabled = cloud.temEnabled;
    try { localStorage.setItem('pos_printer_layout_cache', JSON.stringify(POSPrinter.layout)); } catch (e) {}
    // Nếu đang mở màn Máy in, cập nhật luôn các ô input cho khớp dữ liệu mới nhất
    if (document.getElementById('printerScreen') && document.getElementById('printerScreen').classList.contains('active')) {
      _fillPrinterLayoutInputs();
      // [FIX-tem-settings-cloud] Cấu hình tem (công tắc in tem, ngôn ngữ lệnh, DPI, gap, offset)
      // giờ cũng nằm trong node này — phải vẽ lại cả khối tem, không thì công tắc hiện sai trạng thái.
      if (typeof _updateTemStatusUI === 'function') _updateTemStatusUI();
    }
    if (typeof _updatePrinterQuickStatusUI === 'function') _updatePrinterQuickStatusUI();
  }, err => console.warn('Lỗi đồng bộ cấu hình in:', err));
}
// ── posgieo.html
var POSPrinter = {
  engine: null,
  connected: false,
  baudRate: null,
  autoPrintEnabled: localStorage.getItem('pos_auto_print') !== 'false',
  layout: loadPrinterLayout(),
  _queue: Promise.resolve(), // queue in tuần tự — tránh chồng lệnh giờ cao điểm (plan mục 5.2)

  async connect() {
    if (!this.engine) this.engine = new XprinterWNN58E();
    const { baudRate } = await this.engine.connect();
    this.connected = true; this.baudRate = baudRate;
    _updatePrinterStatusUI();
    return baudRate;
  },

  async tryReconnectSilently() {
    if (!this.engine) this.engine = new XprinterWNN58E();
    const ok = await this.engine.reconnectFromGrantedPorts().catch(() => false);
    this.connected = !!ok;
    if (ok) this.baudRate = this.engine.baudRate;
    _updatePrinterStatusUI();
    return this.connected;
  },

  // Kết nối máy in Bill qua Bluetooth trực tiếp bằng app Android riêng (dùng khi
  // window.AndroidPrinter tồn tại — thay thế Web Serial không hoạt động trong WebView)
  async connectBluetoothApp(mac) {
    this.engine = new XprinterBillBridgeEngine();
    const { baudRate } = await this.engine.connect(mac);
    this.connected = true; this.baudRate = baudRate;
    _updatePrinterStatusUI();
    return true;
  },

  // Tự thử kết nối lại bằng MAC đã lưu từ lần trước — gọi khi mở màn hình Máy in, không cần bấm
  async tryReconnectBluetoothAppSilently() {
    if (!window.AndroidPrinter) return false;
    const mac = this.layout.billPrinterMac;
    if (!mac) return false;
    try { await this.connectBluetoothApp(mac); return true; }
    catch (e) { return false; }
  },

  async disconnect() {
    if (this.engine) await this.engine.disconnect();
    this.connected = false;
    _updatePrinterStatusUI();
  },

  setAutoPrint(v) {
    this.autoPrintEnabled = !!v;
    localStorage.setItem('pos_auto_print', this.autoPrintEnabled ? 'true' : 'false');
  },

  saveLayout(partial) {
    this.layout = Object.assign({}, this.layout, partial);
    // ══════════════════════════════════════════════════════════════════════
    // [FIX-tem-wipe] ĐÂY LÀ NGUYÊN NHÂN GỐC của "bấm bill xong KHÔNG BAO GIỜ in tem".
    //
    // TRƯỚC ĐÂY dòng này là `.set(this.layout)` — set() GHI ĐÈ TOÀN BỘ node trên
    // Firebase: key nào không có trong object gửi lên là BỊ XOÁ khỏi cloud.
    //
    // Kịch bản xảy ra MỖI SÁNG mở app:
    //   1. App khởi động → `temAppDiscoverAndConnect(false)` chạy nền, ~2.2s sau
    //      quét thấy máy in tem → gọi `POSTemPrinter.setMac(mac)` → saveLayout().
    //   2. Nhưng lúc đó `syncPrinterLayoutFromCloud()` THƯỜNG CHƯA KỊP về (phải chờ
    //      đăng nhập Firebase + mạng), nên `this.layout` vẫn là bản cache cũ của
    //      RIÊNG máy tablet đó — bản cache này KHÔNG có key `temEnabled`.
    //   3. set() bắn nguyên bản cache thiếu key đó lên cloud → `temEnabled` BỊ XOÁ
    //      khỏi cloud, cho TOÀN BỘ máy trong quán.
    //   4. Mất `temEnabled` → getter rơi về localStorage → không có → coi như TẮT →
    //      `printOrderLabels()` return im lặng ở dòng `if (!this.enabled) return`.
    //
    // Đúng khớp triệu chứng: chỉ đường TỰ ĐỘNG lúc bấm bill đi qua cổng `enabled`,
    // còn in lại từ Lịch sử KHÔNG qua cổng này nên vẫn in được. Và nó tự lặp lại:
    // hôm nay bật tay, sáng mai tablet nào mở trước lại xoá đúng key đó lần nữa.
    //
    // update(partial) chỉ ghi ĐÚNG những key vừa đổi, không đụng tới key khác —
    // máy có cấu hình cũ không còn xoá được cấu hình của máy khác nữa.
    // ══════════════════════════════════════════════════════════════════════
    db.ref(PRINTER_LAYOUT_FB_PATH).update(partial).catch(err => {
      console.error('Lỗi lưu cấu hình in lên Firebase:', err);
      toast('⚠ Lưu online thất bại, đã lưu tạm trên máy này — kiểm tra mạng rồi lưu lại');
    });
    // Vẫn giữ cache local để mở app nhanh / phòng khi mất mạng
    try { localStorage.setItem('pos_printer_layout_cache', JSON.stringify(this.layout)); } catch (e) {}
  },

  getStatus() {
    return { connected: this.connected, baudRate: this.baudRate, autoPrintEnabled: this.autoPrintEnabled };
  },

  // [NEW-addon] In một nội dung tuỳ ý (phiếu bổ sung) — cùng hàng đợi với in bill để
  // không chen ngang giữa lúc máy in đang chạy một hoá đơn khác.
  printCustom(content) {
    this._queue = this._queue.then(() => this._doPrintCustom(content));
    return this._queue;
  },

  async _doPrintCustom(content) {
    if (!this.connected || !this.engine) throw new Error('Máy in chưa kết nối');
    const canvas = renderReceiptCanvas(content, this.engine.paperWidthPx);
    await this.engine.initPrinter();
    await this.engine.printCanvasRaster(canvas);
    await this.engine.feed(this.layout.feedLinesAfter != null ? this.layout.feedLinesAfter : 3);
  },

  // In 1 đơn — trả về Promise, dùng cho cả tự động lẫn "In lại" thủ công
  printOrder(order) {
    this._queue = this._queue.then(() => this._doPrint(order));
    return this._queue;
  },

  async _doPrint(order) {
    if (!this.connected || !this.engine) throw new Error('Máy in chưa kết nối');
    const content = buildReceiptContent(order, this.layout);
    const copies = Math.max(1, Math.min(5, this.layout.copies || 1));
    for (let i = 0; i < copies; i++) {
      const thisCopy = (copies > 1 && i > 0)
        ? [...content, { type: 'text', text: `(LIÊN ${i + 1})`, size: 12, align: 'center' }]
        : content;
      const canvas = renderReceiptCanvas(thisCopy, this.engine.paperWidthPx);
      await this.engine.initPrinter();
      await this.engine.printCanvasRaster(canvas);
      await this.engine.feed(this.layout.feedLinesAfter != null ? this.layout.feedLinesAfter : 3);
    }
  },

  // Gọi ngay sau khi lưu đơn thành công — KHÔNG bao giờ chặn/ảnh hưởng luồng bán hàng,
  // lỗi in chỉ toast cảnh báo nhẹ (xem plan mục 2)
  autoPrintIfEnabled(order) {
    if (!this.autoPrintEnabled || !this.connected) return;
    this.printOrder(order).catch(() => {
      toast('⚠ Không in được hoá đơn' + (order.billCode ? ' ' + order.billCode : '') + ' — máy in mất kết nối');
    });
  },

  // Mở két tiền — CHỈ gửi cho máy in Bill (két đấu dây qua cổng máy này), máy in
  // tem không liên quan nên không đụng tới, tránh chồng chéo 2 tính năng.
  // Tách RIÊNG khỏi autoPrintEnabled: "có in giấy hay không" và "có cần mở két
  // hay không" là hai nhu cầu độc lập — nhân viên tắt in giấy để đỡ tốn giấy vẫn
  // phải mở được két khi thu tiền mặt. Chỉ cần máy in đang kết nối là đủ, vì két
  // vật lý đấu dây xuyên qua máy in, không có đường nào khác để bắn lệnh tới nó.
  // Nơi gọi (autoPrintIfEnabled ở confirmPay) tự quyết định CÓ NÊN gọi hàm này
  // hay không dựa trên phương thức thanh toán — xem hasCashPortionPOS().
  openCashDrawerIfConnected() {
    if (!this.connected || !this.engine || typeof this.engine.openDrawer !== 'function') return;
    this.engine.openDrawer().catch(err => {
      console.warn('[Két tiền] Gửi lệnh mở két thất bại:', err);
      // Không toast — mở két là tiện ích phụ, báo lỗi giữa lúc đang thanh toán
      // chỉ gây hoang mang không cần thiết cho nhân viên.
    });
  },

  async printTestPage() {
    if (!this.connected || !this.engine) throw new Error('Máy in chưa kết nối');
    return this.engine.printTestPage();
  }
};
// ── posgieo.html
var _scanPending = {};
// ── posgieo.html
var _scanSeq = 0;
// ── posgieo.html
var TEM_REPRINT_WINDOW_MIN = 20;
// ── posgieo.html
var REPRINT_LOG_COLL = 'label_reprints_gieogieo';
// ── posgieo.html
function _guardMinsSince(iso) {
  const t = Date.parse(iso);
  if (isNaN(t)) return null;
  return Math.floor((Date.now() - t) / 60000);
}
return { POSPrinter, POSTemPrinter, posScanAvailable, posScan, posScanErrorText, startTemConnectionWatchdog, temEnsureConnected, syncPrinterLayoutFromCloud, orderCashAmountPOS, temReprintInfo, logReprint, printAddonReceipt, printAddonLabel, _scanPending, _temPrinterReady, _temSaveIp, _temSyncKeepAlive, _waitForTemReady, _temStatus, renderTemCanvas };
};
