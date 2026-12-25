// Lô bán thành phẩm ở quầy mới có mã QR: tem in QR đúng số lô; quét ở màn hao hụt nhảy đúng tới lô đó.
// Chạy trên bản bấm thử (dữ liệu bịa): node tools/noi_kho/ban_mau/e2e_ban_mau_qr_lo.js
const { chromium } = require('playwright'), mo = require('./mo_trang.js');
const ngu = ms => new Promise(r => setTimeout(r, ms));
let loi = 0;
const kiem = (ten, dung, ct) => { if (!dung) loi++; console.log((dung ? 'ĐẠT  ' : 'HỎNG ') + ten + (dung ? '' : ' — ' + JSON.stringify(ct))); };
(async () => {
  const br = await chromium.launch(), trang = await br.newPage({ viewport: { width: 412, height: 860 } });
  trang.on('pageerror', e => kiem('lỗi trang: ' + e.message, false));
  const { p } = await mo(trang), E = (f, a) => p.evaluate(f, a);
  const w = f => p.evaluate(f => $('warehouse').contentWindow.eval(f), f);
  const chup = async t => { if (process.env.ANH_DIR) { await w(`document.getElementById('toast') && document.getElementById('toast').classList.add('an')`); await ngu(400); await trang.screenshot({ path: process.env.ANH_DIR + '/' + t + '.png' }); } };
  await p.waitForFunction(() => window.NoiKho && NoiKho.caSanSang && NoiKho.menuSanSang && NoiKho.in);
  await E(() => { window.AndroidScanner = { getScannerVersion: () => 1, scan: id => setTimeout(() => window.__androidScanResult({ id, ok: true, code: window.__ma, format: 'QR_CODE' }), 50) }; dongChao(); CA.tt = 'mo'; CA.buoc = 5; });

  const lo = await E(async () => (await NoiKho.st.collection('prep_batches_gieogieo').where('status', '==', 'active').get()).docs.map(d => ({ id: d.id, ...d.data() })).filter(b => b.qtyRemaining > 0 && b.batchCode));
  const l1 = lo[0], l2 = lo.find(b => b.prepId !== l1.prepId);
  const tem = await E(b => NoiKho.in.POSTemPrinter.buildPrepBatchLabelLines(b), l1);
  kiem('tem lô có mã QR, cùng chuỗi với chữ «Lô …»', tem[0].type === 'qr' && tem[0].text === l1.batchCode && tem[1].left.text === 'Lô ' + l1.batchCode, tem.slice(0, 2));

  await E(() => moKhoMan('openWasteScreen', 'ban')); await ngu(1800);
  await w(`(() => { window.__k = []; const g = window.toast; window.toast = m => { window.__k.push(String(m)); g(m); }; wasteSetTarget('item'); return 1; })()`);
  await ngu(600);
  const toastKho = () => w(`window.__k.splice(0).join(' | ')`);
  const quet = async (ma, nut) => { await E(m => { window.__ma = m; }, ma); await w(`(() => { [...document.querySelectorAll('.hh-tile')].find(b => b.innerText.includes(${JSON.stringify(nut)})).click(); return 1; })()`); await ngu(900); };
  const man = () => w(`(() => { const t = khoTxState, the = [...document.querySelectorAll('.hh-w')].find(x => x.style.outline); return { muc: t.target, mon: t.prepId || '', lo: the ? the.querySelector('.hh-code').textContent : '', nut: [...document.querySelectorAll('.hh-tile .t')].map(x => x.textContent) }; })()`);

  await quet(l1.batchCode, 'Quét mã');
  let m = await man();
  kiem('mục Nguyên liệu quét trúng tem lô: chuyển sang Bán thành phẩm, chọn đúng món và lô', m.muc === 'prep' && m.mon === l1.prepId && m.lo === l1.batchCode, m);
  kiem('mục Bán thành phẩm có nút «Quét mã lô»', m.nut.includes('Quét mã lô'), m.nut);
  await chup('qr_lo_chon');

  if (l2) {
    await quet(l2.batchCode, 'Quét mã lô'); m = await man();
    kiem('quét lô của món khác: đổi sang món đó', m.mon === l2.prepId && m.lo === l2.batchCode, m);
  } else kiem('dữ liệu thử có hai món đang còn lô', false, lo.map(x => x.prepId));

  await toastKho(); await quet('KHONGCO1', 'Quét mã lô');
  kiem('mã lạ: báo không tìm thấy lô', /Không tìm thấy lô KHONGCO1/.test(await toastKho()));
  const nl = await E(async () => (await NoiKho.st.collection('stock_containers_gieogieo').where('status', '==', 'open').get()).docs.map(d => d.data()).find(c => c.code));
  await quet(nl.code, 'Quét mã lô');
  kiem('quét tem nguyên liệu ở nút quét lô: chỉ sang đúng mục', /là nguyên liệu/.test(await toastKho()));

  await w(`wasteSetTarget('item'); 1`); await ngu(500);
  await quet(nl.code, 'Quét mã'); await ngu(600);
  kiem('quét tem nguyên liệu ở mục Nguyên liệu vẫn như cũ', await w(`khoTxState.target === 'item' && !!khoTxState.scannedContainer && khoTxState.scannedContainer.code === ${JSON.stringify(nl.code)}`), await toastKho());

  await E(async id => NoiKho.st.collection('prep_batches_gieogieo').doc(id).update({ status: 'expired', qtyRemaining: 0 }), l1.id);
  await quet(l1.batchCode, 'Quét mã');
  kiem('lô đã hết: báo, không chuyển màn', /đã hết hoặc đã huỷ/.test(await toastKho()) && await w(`khoTxState.target === 'item'`));

  console.log(loi ? `\n${loi} mục CHƯA đạt` : '\nĐạt hết');
  await br.close(); process.exit(loi ? 1 : 0);
})();
