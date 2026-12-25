// Một nút «Quét mã» ở quầy mới (chủ dự án chốt 25/12): máy nhìn trạng thái tem rồi hiện đúng bảng mở / báo hết.
// Chạy trên bản bấm thử (dữ liệu bịa): node tools/noi_kho/ban_mau/e2e_ban_mau_quet_ma.js
const { chromium } = require('playwright'), mo = require('./mo_trang.js');
const ngu = ms => new Promise(r => setTimeout(r, ms));
let loi = 0;
const kiem = (ten, dung, ct) => { if (!dung) loi++; console.log((dung ? 'ĐẠT  ' : 'HỎNG ') + ten + (dung ? '' : ' — ' + JSON.stringify(ct))); };
(async () => {
  const br = await chromium.launch(), trang = await br.newPage({ viewport: { width: 412, height: 860 } });
  trang.on('pageerror', e => kiem('lỗi trang: ' + e.message, false));
  const { p } = await mo(trang), E = (f, a) => p.evaluate(f, a);
  const cho = async (f, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await ngu(120); } return false; };
  await p.waitForFunction(() => window.NoiKho && NoiKho.caSanSang && NoiKho.menuSanSang && NoiKho.in);
  await E(() => { window.AndroidScanner = { getScannerVersion: () => 1, scan: id => setTimeout(() => window.__androidScanResult({ id, ok: window.__ma !== '', error: window.__ma === '' ? 'cancelled' : '', code: window.__ma, format: 'QR_CODE' }), 50) };
    dongChao();
    document.querySelectorAll('.chong').forEach(e => e.classList.add('an')); document.getElementById('mau-nut').style.display = 'none'; });

  // Check-in thật: ghi mở / hết đòi người ký đang trong ca.
  await E(() => moCa());
  await p.waitForFunction(() => !!$('cin-pin')); await p.fill('#cin-pin', '1111'); await p.click('#m-ca button:has-text("Check-in")'); await ngu(1000);
  await E(() => { veBan(); document.querySelectorAll('.chong').forEach(e => e.classList.add('an')); });

  const S = f => E(f => new Function('S', 'return ' + f)(FB_MAU.xem()), f);
  const tem = (ten, tt) => S(`Object.values(S.fs.stock_containers_gieogieo).filter(c => ${ten ? `c.itemName === ${JSON.stringify(ten)} && ` : ''}c.status === '${tt}').map(c => c.code)`);
  const trangThai = ma => S(`Object.values(S.fs.stock_containers_gieogieo).find(c => c.code === ${JSON.stringify(ma)}).status`);
  const w = f => E(f => $('warehouse').contentWindow.eval(f), f);
  const bang = () => w(`(() => { const o = document.getElementById('stockScanSheetOverlay'); return o && o.getClientRects().length && getComputedStyle(o).display !== 'none' ? document.getElementById('stockScanSheetBody').innerText : ''; })()`).catch(() => '');
  const bam = async ma => { await E(m => { window.__ma = m; moKhoMan('openStockUseScreen', 'ban'); }, ma); await ngu(1800); await w(`[...document.querySelectorAll('#stockUseBody button')].find(b => /Quét mã/.test(b.textContent)).click(); 1`); };
  const veBanHang = async () => { await w(`document.getElementById('stockScanSheetOverlay') && closeStockScanSheet(); 1`).catch(() => {}); await E(() => veBan()); await ngu(300); };

  const nguyen = await tem('', 'sealed'), dangMo = await tem('', 'open');
  kiem('thanh giỏ ở màn bán giữ nguyên, không thêm nút', await E(() => [...document.querySelector('.day').querySelectorAll('button')].map(b => b.textContent.trim()).join() === 'Thanh toán'));

  await bam(''); await ngu(600);
  kiem('bấm quay lại ở máy quét: không mở bảng nào', !(await bang()));

  await bam(nguyen[0]);
  await cho(async () => /Xác nhận/.test(await bang()));
  let b = await bang();
  kiem('mã còn nguyên → bảng xác nhận MỞ', /mở/i.test(b) && b.includes(nguyen[0]) && !/Báo hết mã này/.test(b) && (await trangThai(nguyen[0])) === 'sealed', b.slice(0, 200));

  await veBanHang();
  await bam(dangMo[0]); await cho(async () => (await bang()).includes(dangMo[0]));
  b = await bang();
  kiem('mã đang mở → bảng BÁO HẾT, chưa ghi gì', /hết/i.test(b) && b.includes(dangMo[0]) && (await trangThai(dangMo[0])) === 'open', b.slice(0, 200));
  await w(`document.querySelectorAll('#stockScanSheetBody input[type=checkbox]').forEach(x => x.click()); document.querySelectorAll('input[id$="Pin"]').forEach(e => e.value = '1111'); [...document.querySelectorAll('#stockScanSheetBody button')].find(b => /Xác nhận đã hết/.test(b.textContent)).click(); 1`);
  await ngu(1500);
  if (await E(() => !$('o-pin').classList.contains('an'))) { await E(() => { $('pin-nhap').value = '1111'; xacPin(); }); await ngu(1200); }
  kiem('xác nhận: mã đang mở chuyển «hết»', (await trangThai(dangMo[0])) === 'finished', await trangThai(dangMo[0]));

  await veBanHang();
  await w(`(() => { window.__k = []; const g = window.toast; window.toast = m => { window.__k.push(String(m)); g(m); }; return 1; })()`);
  await bam(dangMo[0]); await ngu(1500);
  kiem('quét lại mã đã hết: báo, không mở bảng', /đã báo hết/.test(await w(`window.__k.join('|')`)) && !(await bang()), await w(`window.__k.join('|')`));

  const lo = await S(`Object.values(S.fs.prep_batches_gieogieo).find(x => x.status === 'active' && x.batchCode).batchCode`);
  await w('window.__k = []; 1');
  await veBanHang(); await bam(lo); await ngu(1500);
  kiem('quét tem lô bán thành phẩm: nói rõ là lô, không mở bảng', /lô bán thành phẩm/.test(await w(`window.__k.join('|')`)) && !(await bang()), await w(`window.__k.join('|')`));

  await veBanHang(); await w('window.__k = []; 1'); await bam('KHONGCO1'); await ngu(1500);
  kiem('mã lạ: báo không có mã', /Không có mã KHONGCO1/.test(await w(`window.__k.join('|')`)));

  await veBanHang(); await E(() => moKhoMan('openStockUseScreen', 'ban')); await ngu(1800);
  const o = await w(`[...document.querySelectorAll('#stockUseBody button')].map(b => b.innerText.replace(/\\s+/g, ' ').trim()).filter(t => /Quét/.test(t))`);
  kiem('tab Kho chỉ còn một ô «Quét mã»', o.length === 1 && /^Quét mã/.test(o[0]), o);

  console.log(loi ? `\n${loi} mục CHƯA đạt` : '\nĐạt hết');
  await br.close(); process.exit(loi ? 1 : 0);
})();
