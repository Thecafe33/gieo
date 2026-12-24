// Đếm / cân mù ở màn Kho và Nấu của quầy mới (chủ dự án 24/12): không màn nào cho nhân viên thấy số trên sổ, kể cả sau khi cân —
// thấy số rồi bấm «Cân lại» là chép được. Số đầy đủ vẫn ghi vào sổ kho và cảnh báo cho Quản lý như cũ.
// Dùng bởi trich_kho.js (mã lấy từ POS) và giao_dien_moi/dung_v35.js (khung Kho nằm trong textarea, đã escape).
// Mỗi chỗ thay phải khớp đúng số lần khai; POS gốc đổi chữ thì dừng lại báo, không lặng lẽ để lộ số.
const thay = (s, ds, ma = x => x) => {
  for (const [cu, moi, lan = 1] of ds) {
    const c = ma(cu), n = s.split(c).length - 1;
    if (n !== lan) throw new Error(`Giấu số sổ: cần ${lan} chỗ, thấy ${n}: ${cu.slice(0, 90)}`);
    s = s.split(c).join(ma(moi));
  }
  return s;
};
const LO_CON = ["\n            <div class=\"pbt-qty\">${Number(b.qtyRemaining).toLocaleString('vi-VN')} ${prepUnitInfoPOS(b).oldUnit || prepUnitInfoPOS(b).unit}</div>", ''];                                   // danh sách lô đang còn ở màn Nấu
const THIEU = ['Kho chỉ còn ${fmtPrepQty(ton)} ${unitOf(row.itemId)}', 'Kho không đủ cho lượng này'];

// Lấy từ `dau` tới hết hàm (dòng «}» đầu tiên ở lề trái).
const thanHam = (s, dau) => {
  const i = s.indexOf(dau), j = s.indexOf('\n}\n', i);
  if (i < 0 || j < 0 || s.indexOf(dau, i + 1) >= 0) throw new Error('Giấu số sổ: không thấy ' + dau);
  return s.slice(i, j + 3);
};

const khoGoc = s => {
  s = thay(s, [
    LO_CON,
    THIEU,
    // Cân trước khi lấy NL. Ô ghi chú luôn hiện sau khi cân: chỉ hiện lúc lệch thì chính nó báo «khác sổ».
    [' · sổ ${fmtPrepQty(x.unitBase)} ${escHtmlPos(x.unit)} · cần ', ' · mẻ cần '],
    ['>Tổng các mã đang mở có nguy cơ không đủ cho mẻ. Cân hoặc đếm xong mới bắt đầu mẻ.<', '>Cân hoặc đếm lượng đang có trước khi lấy. Máy không hiện số trên sổ.<'],
    ['(Math.abs(st.values[i].qty-x.unitBase)<=0.015||!!(st.values[i].reason||\'\').trim())', '(!st.values[i].hoiLyDo||!!(st.values[i].reason||\'\').trim())'],
    // Màn tự chốt khi đối chiếu bị kẹt
    ["sổ hiện ${fmtPrepQty(u.book)} ${unit}${f.multi && !u.verified && !Number.isFinite(u.qty) ? ' · quét đúng tem trước' : ''}", "${f.multi && !u.verified && !Number.isFinite(u.qty) ? 'quét đúng tem trước' : ''}"],
    ["': sổ ' + fmtPrepQty(u.book) + ' → ' + (f.countable", "': ' + (f.countable"],
    // Lỗi mốc đổi, cân lại sau khi huỷ mẻ
    ["mốc ${fmtPrepQty(changed.baseline)}, tồn hiện ${current?fmtPrepQty(current.unitBase):'không còn mở'}. Nạp mốc mới và cân lại trước khi chốt.", "${current?'tồn vừa thay đổi':'không còn mở'}. Nạp mốc mới và cân lại trước khi chốt."],
    ['`⚠️ Cân lại ${fmtPrepQty(w)} ${g.unit} nhỏ hơn tồn hiện tại của mã (${fmtPrepQty(cur)} ${g.unit}) — kiểm tra bì / đúng mã rồi cân lại`', "'⚠️ Số cân chưa hợp lý — kiểm tra bì / đúng mã rồi cân lại'"],
    ['`⚠️ Cân lại tăng ${fmtPrepQty(w - cur)} ${g.unit} — nhiều hơn lượng đã lấy (${fmtPrepQty(x.taken)} ${g.unit}). Kiểm tra bì / đúng mã rồi cân lại`', "'⚠️ Số cân chưa hợp lý — kiểm tra bì / đúng mã rồi cân lại'"]
  ]);

  // Cân trước: khung «Nhiều hơn sổ / Ít hơn sổ» → ô ghi chú trung tính, hiện cho mọi số cân.
  const pf = thanHam(s, 'function renderPrepReconPreflight() {');
  const i = pf.indexOf('${Number.isFinite(st.values[i]?.qty)&&Math.abs(st.values[i].qty-x.unitBase)>0.015?'), j = pf.indexOf('<input placeholder="Lý do chênh lệch"', i);
  if (i < 0 || j < 0) throw new Error('Giấu số sổ: khung lệch ở màn cân trước đã đổi');
  s = s.replace(pf, () => pf.slice(0, i) + "${Number.isFinite(st.values[i]?.qty)?`" + pf.slice(j).replace('placeholder="Lý do chênh lệch"', () => 'placeholder="${st.values[i].hoiLyDo?\'Lý do (bắt buộc)\':\'Ghi chú (nếu có)\'}"'));

  // Hỏi lại khi số cân khác nhiều — vẫn chặn nhập nhầm, không nói sổ bao nhiêu, thừa hay thiếu. Chắc chắn đúng thì phải ghi lý do.
  const pd = thanHam(s, 'async function prepReconPreflightDone() {');
  const a = pd.indexOf('const msg='), b = pd.indexOf('if(!(await posConfirm(', a);
  if (a < 0 || b < 0) throw new Error('Giấu số sổ: lời hỏi lại ở màn cân trước đã đổi');
  s = s.replace(pd, () => thay(pd.slice(0, a)
    + "const msg=`${x.itemName} · mã ${x.code}\\nBạn ${verb} được ${fmtPrepQty(v.qty)} ${u} — khác nhiều so với lần ghi trước. Kiểm tra bì, dụng cụ và đúng mã.\\nBạn chắc chắn ${verb} đúng ${fmtPrepQty(v.qty)} ${u}?`;\n      "
    + pd.slice(b), [
    [",p=v.prev;", ';'],
    ['      v.confirmedQty=v.qty;\n', "      v.confirmedQty=v.qty;\n      if(!(v.reason||'').trim()){v.hoiLyDo=true;if(prepReconGate===st)renderPrepReconPreflight();toast('Ghi lý do rồi bấm Tiếp tục');return;}\n"]]));

  // Đối chiếu sau khi nấu: cùng cách hỏi, không nói «lẽ ra còn».
  const bd = thanHam(s, 'function prepReconConfirmBigDiff(');
  s = s.replace(bd, () => `function prepReconConfirmBigDiff(st, row, submitted, comparison, surplusMode, staffEmp, countable) {
  const item = KHO_ITEMS_CACHE.find(x => x.id === st.itemId), name = (item && item.name) || '', u = row.unit || (item && item.unit) || '';
  const verb = countable ? 'đếm' : 'cân', who = staffEmp.fullName || 'bạn', exp = Number(row.expected) || 0;
  const left = round2(submitted.reduce((n, x) => n + (Number(x.after) || 0), 0));
  const lech = surplusMode ? round2(submitted.filter(x => !x.finished && x.after > x.baseline + 0.015).reduce((n, x) => n + x.after - x.baseline, 0)) : round2(comparison.observed - exp);
  if (!prepBigDev(lech, exp, item)) return Promise.resolve(true);
  return posConfirm(\`\${name}: bạn nhập còn \${fmtPrepQty(left)} \${u} — khác nhiều so với mức dùng của mẻ. Kiểm tra bì, dụng cụ và đúng mã.\\n\`
    + (surplusMode ? '' : \`Nếu đúng, phần lệch được ghi tên \${who} và báo Quản lý.\\n\`)
    + \`Bạn chắc chắn \${verb} đúng \${fmtPrepQty(left)} \${u}?\`, { okText: 'Đúng, tôi chắc chắn', cancelText: countable ? 'Đếm lại' : 'Cân lại' });
}
`);
  new Function(s);
  return s;
};

const ESC = x => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const khung = s => thay(s, [
  LO_CON,
  THIEU,
  ["' (sổ còn ~'+fmtPrepQty(u.baseline)+')'", "''"],
  // Đối chiếu sau khi nấu
  ['>Thực tế NHIỀU HƠN sổ<', '>Số cân khác lần ghi trước<'],
  ['Mã <b>${escHtmlPos(l.code)}</b>: cân ${fmtPrepQty(c.values[l.containerId]?.qty)} ${unit}, sổ chỉ ghi ${fmtPrepQty((row.units.find(x=>x.id===l.containerId)||{}).baseline)} ${unit} (hơn ${fmtPrepQty(l.qty)})', 'Mã <b>${escHtmlPos(l.code)}</b>: cân ${fmtPrepQty(c.values[l.containerId]?.qty)} ${unit}'],
  ['Hệ thống hiểu sổ lần cân trước ghi thiếu. ', ''],
  ['Đã giảm <b>${fmtPrepQty(observed)} ${unit}</b> · so với định mức <b>${diff>0?\'+\':\'\'}${fmtPrepQty(diff)} ${unit}</b>', 'Lượng dùng khác định mức của mẻ. Kiểm tra lại bì và đúng mã, rồi chọn nguyên nhân.'],
  ["${changedLots.map(u=>`${escHtmlPos(u.code)}: ${u.delta>0?'+':''}${fmtPrepQty(u.delta)}`).join(' · ')}", "Mã ${changedLots.map(u=>escHtmlPos(u.code)).join(', ')}"],
  ['Đã giảm ${fmtPrepQty(observed)} ${unit} · vượt định mức ${fmtPrepQty(diff)} ${unit} — trong ngưỡng đáy bao, hệ thống tự ghi hao hụt, không cần giải trình.', 'Chênh trong ngưỡng đáy bao — hệ thống tự ghi hao hụt, không cần giải trình.'],
  // Báo hết mã
  ["Mã ${escHtmlPos(c.code||'')} còn ${fmtPrepQty(remaining)} ${escHtmlPos(c.unit||'')}</b>", "Trên sổ mã ${escHtmlPos(c.code||'')} vẫn còn hàng</b>"],
  ["`Tôi xác nhận không dùng tiếp phần còn lại. Báo hết sẽ ghi ${fmtPrepQty(remaining)} ${escHtmlPos(c.unit||'')} là hao hụt.`", "'Tôi xác nhận không dùng tiếp. Phần còn lại trên sổ sẽ ghi là hao hụt.'"],
  // «Nên nấu» ở màn Chế biến: chỉ giờ dự kiến hết
  ["  const con = 'còn ~' + fmtPrepQty(Math.round(x.stock)) + ' ' + x.unit;\n", ''],
  ["con + (x.runoutMin != null ? ', dự kiến hết lúc '", "(x.runoutMin != null ? 'dự kiến hết lúc '", 2],
  // Ô PIN: che số, và để lớp nối cho biết ai đang một mình trong ca
  ['type="tel" inputmode="numeric" maxlength="4"', 'type="password" inputmode="numeric" maxlength="4"'],
  ['const currentSignerPOS=()=>null;', 'var currentSignerPOS=()=>null;']
], ESC);

module.exports = { khoGoc, khung };
