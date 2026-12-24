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

// Món cân được thì BẮT BUỘC cân (chủ dự án 24/12): có gắn dụng cụ là ẩn ô gõ tay, số chỉ tới từ khung cân.
const NAU_XONG = [
  ['<div class="wal-input-group" style="margin-bottom:2px;display:flex;align-items:center;gap:8px;">\n        ${prepCanWeighPOS(b.prepId) ? \'<span style="font-size:13px;color:#5f6875;font-weight:600;flex-shrink:0;">hoặc</span>\' : \'\'}\n',
    '<div class="wal-input-group" style="margin-bottom:2px;display:${prepCanWeighPOS(b.prepId) ? \'none\' : \'flex\'};align-items:center;gap:8px;">\n'],
  ["'Cân cả khay vừa nấu', 'Đặt nguyên khay/nồi lên cân — máy tự trừ bì'", "'Cân trừ bì', 'Chia nhiều khay, nồi thì cân từng cái — máy tự cộng'"],
  ["weighBtnWide('openPrepFinishWeigh()', 'Cân trừ bì', 'Chia nhiều khay, nồi thì cân từng cái — máy tự cộng') + '<div style=\"height:9px;\"></div>'", "'<div id=\"prepFinishWeighBtn\">' + weighBtnWide('openPrepFinishWeigh()', 'Cân trừ bì', 'Chia nhiều khay, nồi thì cân từng cái — máy tự cộng') + '</div>'"],
  ['<b>Cân/đong rồi gõ số thật.</b>', "<b>${prepCanWeighPOS(b.prepId) ? 'Số lấy từ cân.' : 'Đong rồi gõ số thật.'}</b>"]
];

// Lấy từ `dau` tới hết hàm (dòng «}» đầu tiên ở lề trái).
const thanHam = (s, dau) => {
  const i = s.indexOf(dau), j = s.indexOf('\n}\n', i);
  if (i < 0 || j < 0 || s.indexOf(dau, i + 1) >= 0) throw new Error('Giấu số sổ: không thấy ' + dau);
  return s.slice(i, j + 3);
};

// Hàm thêm vào khung Kho cho hai màn trên (vỏ gốc chưa có nút cân ở đó).
const CAN_KHO = `function canKhoHTML(viec, so, dv, lan) {
  if (so === null) return weighBtnWide(viec, 'Cân trừ bì', 'Đựng nhiều khay, hũ thì cân từng cái — máy tự cộng');
  return '<div style="display:flex;align-items:center;gap:12px;min-height:72px;box-sizing:border-box;padding:12px 12px 12px 24px;border-radius:36px;background:#e7f6ec;color:#14532d;font-weight:700;"><span style="flex:1;min-width:0;"><span style="font-size:28px;">' + fmtG(so) + '</span> ' + escHtmlPos(dv || '')
    + (lan.length ? '<span style="display:block;font-size:13px;font-weight:600;">' + (lan.length > 1 ? lan.length + ' phần: ' : '') + lan.map(l => escHtmlPos(l.vesselName + ' ' + (l.variantLabel || '')) + ' ' + fmtG(l.net)).join(' + ') + '</span>' : '')
    + '</span><button type="button" onclick="' + viec + '" style="flex:none;height:48px;padding:0 18px;border-radius:999px;border:1.5px solid #15803d;background:#fff;color:#14532d;font-size:15px;font-weight:700;">Cân lại</button></div>';
}
function canHuyKhongTem() {
  const st = khoTxState.ntw, it = st && KHO_ITEMS_CACHE.find(x => x.id === st.itemId); if (!it) return;
  openWeighPad({ itemId: it.id, unit: it.unit, title: 'Cân phần huỷ · ' + (it.name || ''), onDone: (g, lan) => {
    if (khoTxState.ntw !== st) return;
    st.qty = g; document.getElementById('ntwQty').value = g;
    document.getElementById('ntwCan').innerHTML = canKhoHTML('canHuyKhongTem()', g, it.unit, lan || []);
  } });
}
function canKiemKeGoi(l) { return l.unitOptions.filter(o => o.baseQty > 1).sort((a, b) => a.baseQty - b.baseQty)[0] || null; }
function canKiemKeHTML(idx) {
  const l = stockCountState.items[idx], goi = canKiemKeGoi(l), g = Number.isFinite(l._can) ? l._can : null;
  return (l._het ? '' : canKhoHTML('canKiemKe(' + idx + ')', g, l.unit, l._lan || []))
    + (g === null || l._het ? '<button type="button" onclick="canKiemKeHet(' + idx + ')" style="width:100%;height:48px;margin-top:8px;border-radius:999px;border:1.5px solid ' + (l._het ? '#c8232c;background:#c8232c;color:#fff' : '#d5dbe4;background:#fff;color:var(--gd)') + ';font-size:15px;font-weight:700;">' + (l._het ? '✓ ' : '') + (goi ? 'Không có phần đang mở' : 'Đã hết') + '</button>' : '')
    + (goi ? '<label style="display:flex;align-items:center;gap:10px;margin-top:8px;padding:6px 6px 6px 24px;border:1.5px solid #dfe5ec;border-radius:999px;font-size:15px;"><span style="flex:1;">Số ' + escHtmlPos(goi.label) + ' chưa mở</span><input id="scGoi' + idx + '" type="number" inputmode="numeric" min="0" step="1" placeholder="0" value="' + (l._goi === undefined ? '' : l._goi) + '" oninput="canKiemKeTinh(' + idx + ',this.value)" style="width:92px;height:48px;border:0;border-radius:999px;background:#f2f3f5;text-align:center;font-size:20px;font-weight:700;"></label>' : '');
}
function canKiemKeVe(idx) { document.getElementById('scCan' + idx).innerHTML = canKiemKeHTML(idx); }
function canKiemKeTinh(idx, goiSo) {
  const l = stockCountState.items[idx], goi = canKiemKeGoi(l);
  if (goiSo !== undefined) l._goi = /^[0-9]+$/.test(goiSo) ? Number(goiSo) : undefined;
  l.unitFactor = 1;
  stockCountLineChange(idx, !Number.isFinite(l._can) || (goi && l._goi === undefined) ? '' : Math.round((l._can + (goi ? l._goi * goi.baseQty : 0)) * 100) / 100);
}
function canKiemKeHet(idx) { const l = stockCountState.items[idx]; l._het = !l._het; l._can = l._het ? 0 : undefined; l._lan = []; canKiemKeVe(idx); canKiemKeTinh(idx); }
function canKiemKe(idx) {
  const l = stockCountState.items[idx];
  openWeighPad({ itemId: l.itemId, unit: l.unit, title: 'Kiểm kê · ' + l.name, allowZero: true, onDone: (g, lan) => { l._can = g; l._lan = lan || []; canKiemKeVe(idx); canKiemKeTinh(idx); } });
}
`;

const khoGoc = s => {
  s = thay(s, [
    LO_CON,
    THIEU,
    ...NAU_XONG,
    ["'⚠️ Cân/đong rồi nhập số thật thu được'", "'⚠️ Chưa có số thu được — cân (hoặc đong) mẻ vừa nấu trước'"],
    ['\'⚠️ Chọn lô bị huỷ — bấm "Cả lô" hoặc gõ số lượng của lô đó\'', '\'⚠️ Chọn lô bị huỷ — bấm «Bỏ hết» hoặc cân phần huỷ của lô đó\''],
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
  ...NAU_XONG,
  // Nút cân to, nền đậm; số vừa cân hiện lớn kèm từng phần
  ['style="width:100%;padding:13px 14px;background:var(--gl);color:var(--gm);border:1.5px solid var(--gd);border-radius:14px;', 'style="width:100%;min-height:72px;padding:12px 24px;background:var(--gd);color:#fff;border:0;border-radius:999px;'],
  ['<span style="display:block;font-size:14.5px;font-weight:700;">${label}</span>', '<span style="display:block;font-size:19px;font-weight:700;">${label}</span>'],
  ['      <span style="flex:1;min-width:0;">${lines.length} lần cân: ${chi} ${unit || \'\'}</span>', '      <span style="flex:1;min-width:0;"><span style="display:block;font-size:30px;line-height:1.2;color:#14532d;">${fmtG(lines.reduce((a, l) => a + l.net, 0))} ${unit || \'\'}</span>${lines.length > 1 ? lines.length + \' phần: \' : \'\'}${chi}</span>'],
  // Huỷ lô bán thành phẩm: cân được thì bỏ «Nhập tay»
  ['            <button type="button" id="pwBtn_${key}_manual" class="hh-pl soft" onclick="pwChoose(\'${key}\',\'manual\',${con})">Nhập tay</button>', '            ${coCan ? \'\' : `<button type="button" id="pwBtn_${key}_manual" class="hh-pl soft" onclick="pwChoose(\'${key}\',\'manual\',${con})">Nhập tay</button>`}'],
  // …và nút cân to, nằm riêng một hàng; «Bỏ hết» là việc phụ ở dưới
  ['#khoTxScreen .hh-row3{display:flex;gap:8px;margin-top:12px}', '#khoTxScreen .hh-row3{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}#khoTxScreen .hh-pl[id$="_weigh"]{flex:1 0 100%;min-height:72px;font-size:19px}#khoTxScreen .hh-pl[id$="_weigh"].dark{background:var(--gd);border-color:var(--gd)}#khoTxScreen .hh-pl[id$="_weigh"].out{min-height:48px;font-size:15px}'],
  // Góc bo theo hệ chung của app (chủ dự án 24/12): nút và ô một hàng = viên thuốc, khối chứa = 26px
  ['#khoTxScreen .hh-pl,#khoTxScreen .hh-tile,#khoTxScreen .hh-row,.ds-sheet-list button{border-radius:22px!important}', '#khoTxScreen .hh-pl,#khoTxScreen .hh-row,#khoTxScreen .hh-chk,#khoTxScreen .hh-pin .wal-input-group,.ds-sheet-list button,.ds-sheet .ds-sheet-search input{border-radius:999px!important}#khoTxScreen .hh-chk,#khoTxScreen .hh-pin .wal-input-group{padding-left:20px}#khoTxScreen .hh-pin,#prepBatchBody div[style*="border-radius:16px"]{border-radius:26px!important}'],
  ['#stockUseBody button[onclick^="scanTo"],#stockCountBody button[onclick="stockCountScan()"]{border-radius:30px!important}', '#stockUseBody button[onclick^="scanTo"]{border-radius:26px!important}#stockCountBody button[onclick="stockCountScan()"]{border-radius:999px!important}#stockCountBody button[onclick="stockCountScan()"]>span:first-child{border-radius:50%!important}#prepBatchBody .wal-input-group{border-radius:999px!important}'],
  ['#khoTxScreen .hh-tile{border-radius:30px!important}', '#khoTxScreen .hh-tile{border-radius:26px!important}'],
  ['text-align:right;border:2px solid #dfe5ec;border-radius:16px;padding:0 14px;', 'text-align:right;border:2px solid #dfe5ec;border-radius:999px;padding:0 22px;'],
  ['color:var(--gd);border:none;border-radius:16px;', 'color:var(--gd);border:none;border-radius:999px;'],
  // Nấu xong: cân rồi thì chỉ còn số to + «Cân lại», nút cân lớn ẩn đi
  ["      if (info) info.innerHTML = weighSummaryHTML(lines, b.unit, 'openPrepFinishWeigh()');\n", "      if (info) info.innerHTML = weighSummaryHTML(lines, b.unit, 'openPrepFinishWeigh()');\n      const nut = document.getElementById('prepFinishWeighBtn'); if (nut) nut.style.display = 'none';\n"],
  // «Bỏ hết» hiện số của cả lô nhưng không cho sửa thành số khác
  ["    if (mode === 'all') inp.value = con;\n", "    inp.readOnly = mode === 'all' && prepCanWeighPOS(khoTxState.prepId);\n    if (mode === 'all') inp.value = con;\n"],
  // Huỷ nguyên liệu không tem: tính theo gam / ml thì cân, tính theo gói thì đếm
  ['      <div class="hh-qty"><input id="ntwQty" type="number"', '      ${cur.baseQty === 1 && vesselsForItemPOS(it.id).length ? `<div id="ntwCan">${canKhoHTML(\'canHuyKhongTem()\', Number(st.qty) || null, it.unit, [])}</div>` : \'\'}\n      <div class="hh-qty" ${cur.baseQty === 1 && vesselsForItemPOS(it.id).length ? \'style="display:none"\' : \'\'}><input id="ntwQty" type="number"'],
  ['  st.factor = Number(factor) || 1; renderKhoTxForm();', "  st.factor = Number(factor) || 1; st.qty = ''; renderKhoTxForm();"],
  // Kiểm kê món không tem: cân phần đang mở + đếm gói chưa mở
  ['          <div style="display:flex;gap:8px;align-items:stretch;">\n            <input type="number" step="0.01" inputmode="decimal" placeholder="Số đếm"', '          <div id="scCan${idx}">${vesselsForItemPOS(l.itemId).length ? canKiemKeHTML(idx) : \'\'}</div>\n          <div style="display:${vesselsForItemPOS(l.itemId).length ? \'none\' : \'flex\'};gap:8px;align-items:stretch;">\n            <input type="number" step="0.01" inputmode="decimal" placeholder="Số đếm"'],
  ['async function submitStockCount() {\n', `async function submitStockCount() {
  const doDang = stockCountState.items.find(l => l.countedBase === null && (Number.isFinite(l._can) || l._goi !== undefined));
  if (doDang) { toast('⚠️ ' + doDang.name + ': cần đủ số cân và số gói chưa mở (không còn gói thì ghi 0)'); return; }
`],
  ['async function submitNoTemWaste() {', CAN_KHO + 'async function submitNoTemWaste() {'],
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
