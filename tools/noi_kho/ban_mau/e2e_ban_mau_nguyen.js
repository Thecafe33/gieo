// Nguyên liệu NGUYÊN ở quầy mới (bản bấm thử), giữ đúng luật app cũ:
//  - «cái rời» và «nấu dùng nguyên gói» phải quét tem mới bắt đầu nấu được; quét xong mã chuyển hết;
//  - đang chờ cân cho mẻ thì tab Kho không mở được mã mới; «mở mã tiếp theo» ở màn đối chiếu đưa mã mới vào mẻ;
//  - hai phần cùng một mã thì không cho quét;
//  - nhân viên huỷ mẻ thì mã đã quét phải quay lại «còn» (huỷ lúc đang quét, đang nấu, có nguyên liệu cân, rớt mạng).
// Dữ liệu ở đây là BỊA.   node tools/noi_kho/ban_mau/e2e_ban_mau_nguyen.js
'use strict';
const { chromium } = require('playwright'), moTrang = require('./mo_trang.js');
let loi = 0;
const kiem = (t, d, x) => { console.log((d ? '  ✓ ' : '  ✗ ') + t + (d ? '' : ' → ' + JSON.stringify(x === undefined ? null : x).slice(0, 900))); if (!d) loi++; };
const ngu = ms => new Promise(r => setTimeout(r, ms));

const ANH = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const nl = (id, name, unit, goi, ten, them = {}) => ({ id, name, unit, trackingMode: 'unit', packagingUnits: [{ name: ten, baseQty: goi }], countUnitName: goi > 1 ? ten : '', costPerUnit: 10, ...them });
const btp = (id, name, vao) => ({ id, name, unit: 'g', batchYield: 1000, shelfLifeType: 'endOfDay', batchInputs: vao, vesselIds: ['v1'] });
const TEP = {
  loai: 'gieo-du-lieu-dung-lai', phienBan: 1,
  menu: { nguon: 'menu_togo_gieogieo', khuyenMai: {}, topping: {}, mon: { m1: { name: 'Trà giả', type: 'Trà', color: '#1a5276', priceM: 20000, priceL: 25000 } } },
  congThuc: { topping: {}, mon: {}, banThanhPham: [
    btp('p1', 'Cốt kit', [{ itemId: 'kit', qty: 1 }, { itemId: 'duong', qty: 80 }]),
    btp('p2', 'Cốt trái', [{ itemId: 'trai', qty: 600 }]), btp('p3', 'Cốt kit đơn', [{ itemId: 'kit', qty: 1 }])] },
  nguyenLieu: [nl('kit', 'KIT giả', 'cái', 1, 'Gói'), nl('duong', 'Đường giả', 'g', 1000, 'Bao', { vesselIds: ['v1'] }), nl('trai', 'Trái giả', 'g', 600, 'Hộp', { prepWholePack: true })],
  dungCu: [{ id: 'v1', name: 'Ca giả', anh: ANH, variants: [{ id: 'pl1', label: 'Không nắp', tareG: 50, anh: ANH }] }],
  baoBiGoc: [], baoBiTheoLy: {}
};

(async () => {
  const br = await chromium.launch(), c = await br.newContext({ viewport: { width: 420, height: 860 } });
  await c.route(/^(https?|wss?):/, r => r.abort());
  const trang = await c.newPage();
  trang.on('dialog', d => d.accept());
  trang.on('pageerror', e => { console.log('pageerror', String(e.stack || e.message).split('\n').slice(0, 4).join(' | ')); loi++; });
  const { p } = await moTrang(trang);
  const vao = () => p.waitForFunction(() => window.NoiKho && NoiKho.caSanSang && NoiKho.menuSanSang, null, { timeout: 30000 });
  await vao();
  await p.evaluate(() => { window.__cu = 1; document.querySelectorAll('#o-chao, .chong').forEach(e => e.classList.add('an')); document.getElementById('mau-nut').click(); });
  await p.setInputFiles('#mau-tep', { name: 'quan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(TEP)) });
  await p.waitForFunction(() => !window.__cu && !!window.FB_MAU, null, { timeout: 30000 }); await vao(); await ngu(500);

  // ── Mở ca ──
  await p.evaluate(() => { window.__t = []; const g = window.toast; window.toast = m => { window.__t.push(String(m)); g(m); }; dongChao(); });
  const chu = () => p.evaluate(() => $('ca-cuon').innerText);
  const cho = async (f, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await ngu(100); } return false; };
  const pin = async () => { if (await p.evaluate(() => !$('o-pin').classList.contains('an'))) { await p.evaluate(() => { $('pin-nhap').value = '1111'; xacPin(); }); await ngu(900); } };
  const nutCa = t => p.evaluate(t => [...document.querySelectorAll('#m-ca button')].find(b => b.textContent.trim().startsWith(t)).click(), t);
  await p.evaluate(() => moCa()); await cho(async () => /Chấm công/.test(await chu()));
  await p.evaluate(() => { const i = $('cin-pin'); i.value = '1111'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await nutCa('Check-in'); await ngu(900);
  await nutCa('Bắt đầu ca'); await p.evaluate(() => { $('ms-100000').value = 5; $('ms-100000').dispatchEvent(new Event('input', { bubbles: true })); moCaXong(); }); await ngu(700); await pin();
  for (let i = 0; i < 6 && !await p.evaluate(() => CA.tt === 'mo' && duocBan() === true); i++) {
    const t = await chu();
    if (await p.evaluate(() => !!document.querySelector('#ca-cuon [data-the]'))) await p.evaluate(() => { document.querySelectorAll('#ca-cuon input[data-i]').forEach(x => { x.value = '50'; x.dispatchEvent(new Event('input', { bubbles: true })); }); const b = [...document.querySelectorAll('#m-ca button')].find(b => /Xác nhận|Xong/.test(b.textContent)); b && b.click(); });
    else if (/Kiểm hạn dùng/.test(t)) await p.evaluate(() => (document.querySelector('#ca-cuon [data-giu]') || document.querySelector('#ca-cuon [data-han]')).click());
    else if (/Việc đầu ca/.test(t)) { await p.evaluate(() => VIEC.dau.forEach(v => viecXong(v.id))); await ngu(300); await p.evaluate(() => $('ky-viec').click()); }
    await ngu(900); await pin(); await ngu(600);
  }
  kiem('mở được ca để thử', await p.evaluate(() => CA.tt === 'mo' && duocBan() === true));
  await p.evaluate(() => dongLop('o-chan'));

  // ── Công cụ cho khung Kho ──
  const w = f => p.evaluate(f => $('warehouse').contentWindow.eval(f), f);
  const S = f => p.evaluate(f => new Function('S', 'return ' + f)(FB_MAU.xem()), f);
  const tem = ten => S(`Object.values(S.fs.stock_containers_gieogieo).filter(x => x.itemName === ${JSON.stringify(ten)}).map(x => x.code + ':' + x.status)`);
  const ton = ten => S(`Object.values(S.fs.inventory_items_gieogieo).find(x => x.name === ${JSON.stringify(ten)}).currentStock`);
  const maCua = (ten, tt) => S(`Object.values(S.fs.stock_containers_gieogieo).find(x => x.itemName === ${JSON.stringify(ten)} && x.status === '${tt}').code`);
  const me = () => S(`Object.entries(S.fs.prep_batches_gieogieo).filter(([, b]) => b.status === 'cooking').map(([id, b]) => ({ ...b, id }))`);
  const loiNhac = async () => { const t = await p.evaluate(() => window.__t.splice(0)); return t.join(' | '); };
  const oKy = () => w(`document.querySelectorAll('input[id$="Pin"]').forEach(e => e.value = '1111'); 1`);
  const bam = (re, goc = 'document') => w(`(() => { const b = [...${goc}.querySelectorAll('button')].filter(b => b.offsetParent).find(b => ${re}.test(b.textContent) || ${re}.test(b.getAttribute('onclick') || '')); if (!b) return false; b.click(); return true; })()`);
  const sheet = () => w(`(() => { const o = document.getElementById('stockScanSheetOverlay'); return o && o.style.display !== 'none' ? document.getElementById('stockScanSheetBody').innerText : ''; })()`);
  const quet = async ma => { await cho(() => p.evaluate(() => !!document.getElementById('mau-quet'))); const ok = await p.evaluate(ma => { const n = [...document.querySelectorAll('#mau-quet .ds button')].find(b => b.textContent.includes(ma)); if (!n) return false; n.click(); return true; }, ma); await ngu(1500); return ok; };
  const quetDong = async (dong, ma) => { await w(`(() => { const b = [...document.querySelectorAll('#prepBatchBody button')].filter(b => /Quét mã/.test(b.textContent)).find(b => b.parentElement.innerText.includes(${JSON.stringify(dong)})); b && b.click(); return !!b; })()`); await ngu(300); return quet(ma); };
  const moNau = async () => { await p.evaluate(() => moKhoMan('openPrepBatchScreen', 'ban')); await ngu(1800); };
  const batDau = async ten => { await moNau(); await w(`prepBatchSelect('${await S(`Object.entries(S.fs.prep_items_gieogieo).find(([, x]) => x.name === ${JSON.stringify(ten)})[0]`)}'); 1`); await ngu(500); await oKy(); await w('startPrepBatchGate(); 1'); await ngu(1500); await pin(); };

  // ── 1. Cái rời: phải quét mới nấu được ──
  const kit = await maCua('KIT giả', 'sealed'), duongMo = await maCua('Đường giả', 'open');
  await batDau('Cốt kit'); await loiNhac();
  kiem('cái rời: bấm bắt đầu thì hiện cổng quét, chưa tạo mẻ', /QUÉT MÃ NGUYÊN LIỆU TRƯỚC KHI NẤU/i.test(await w(`document.getElementById('prepBatchBody').innerText`)) && !(await me()).length);
  await quetDong('KIT giả', duongMo);
  kiem('quét nhầm món: từ chối', /không phải "KIT giả"/.test(await loiNhac()) && !(await me()).length);
  await quetDong('KIT giả', kit); await ngu(1500);
  const m1 = (await me())[0];
  kiem('quét đủ: mẻ tự bắt đầu, mã vừa quét chuyển hết, tồn còn 2', !!m1 && (m1.atomicScannedContainerIds || []).length === 1 && (await tem('KIT giả')).includes(kit + ':finished') && (await ton('KIT giả')) === 2, [m1 && m1.status, await tem('KIT giả'), await ton('KIT giả')]);

  // ── 2. Đang chờ cân: tab Kho không mở mã mới ──
  const duongMoi = await maCua('Đường giả', 'sealed');
  await p.evaluate(() => moKhoMan('openStockUseScreen', 'ban')); await ngu(1800); await loiNhac();
  await w('scanToOpenContainer(); 1'); await quet(duongMoi);
  await w(`(() => { const r = document.getElementById('openOverrideReason'); if (r) r.value = 'thử'; return !!r; })()`);
  await oKy(); await bam('/Xác nhận đã mở|Vẫn mở/', `document.getElementById('stockScanSheetBody')`); await ngu(1500); await pin();
  const nhac = await loiNhac();
  kiem('nguyên liệu đang chờ cân cho mẻ: không mở được ở tab Kho', /đang chờ cân cho mẻ/.test(nhac) && (await tem('Đường giả')).includes(duongMoi + ':sealed'), await tem('Đường giả'));
  await w('closeStockScanSheet(); 1');

  // ── 3. Mã đang mở hết giữa mẻ: mở mã tiếp theo từ màn đối chiếu ──
  await moNau(); await bam('/Cân còn lại/', `document.getElementById('prepBatchBody')`); await ngu(1500); await oKy();
  await bam('/Đã dùng hết/'); await ngu(700); await pin(); await quet(duongMo); await ngu(1000); await oKy();
  await bam('/prepReconOpenNext/'); await ngu(600); await quet(duongMoi); await oKy();
  await bam('/Xác nhận mở mã mới/', `document.getElementById('stockScanSheetBody')`); await ngu(2000); await pin();
  const trongMe = async () => ((((await me())[0] || {}).reconcileInputs || {}).duong || {}).units || [];
  kiem('mã cũ báo hết, mã mới được mở VÀ nằm trong mẻ để cân', (await tem('Đường giả')).includes(duongMo + ':finished') && (await tem('Đường giả')).includes(duongMoi + ':open') && (await trongMe()).map(u => u.code).includes(duongMoi), [await tem('Đường giả'), (await trongMe()).map(u => u.code)]);

  // ── 4. Hai phần cùng một mã ──
  const trung = await maCua('KIT giả', 'sealed');
  await p.evaluate(ma => { const S = FB_MAU.xem(); Object.values(S.fs.stock_containers_gieogieo).find(x => x.itemName === 'Trái giả' && x.status === 'sealed').code = ma; }, trung);
  await p.evaluate(() => moKhoMan('openStockUseScreen', 'ban')); await ngu(1800); await loiNhac();
  await w('scanToOpenContainer(); 1'); await quet(trung);
  kiem('mã trùng: chặn, không mở bảng xác nhận', /đang trùng/.test(await loiNhac()) && !(await sheet()), await sheet());
  await p.evaluate(ma => { const S = FB_MAU.xem(); Object.values(S.fs.stock_containers_gieogieo).find(x => x.itemName === 'Trái giả' && x.code === ma).code = 'NL999'; }, trung);

  // ── 5. Tab Kho: quét mở một cái rời = báo hết ──
  await w('scanToOpenContainer(); 1'); await quet(trung);
  kiem('quét mở cái rời: hỏi «Báo hết mã này?»', /Báo hết mã này/.test(await sheet()), await sheet());
  await oKy(); await bam('/Xác nhận đã hết/', `document.getElementById('stockScanSheetBody')`); await ngu(1500); await pin();
  kiem('xác nhận xong: mã hết, tồn còn 1', (await tem('KIT giả')).includes(trung + ':finished') && (await ton('KIT giả')) === 1, [await tem('KIT giả'), await ton('KIT giả')]);

  // ── 6. Nấu dùng nguyên gói: chỉ nhận gói còn nguyên ──
  const moDo = await maCua('Trái giả', 'open'), nguyen = await maCua('Trái giả', 'sealed'), truoc = await ton('Trái giả');
  await batDau('Cốt trái'); await loiNhac();
  await quetDong('Trái giả', moDo);
  kiem('gói đã mở: từ chối', /đã mở/.test(await loiNhac()) && (await me()).length === 1);
  await quetDong('Trái giả', nguyen); await ngu(1500);
  kiem('gói còn nguyên: mẻ bắt đầu, gói chuyển hết, tồn giảm đúng 600 g', (await me()).length === 2 && (await tem('Trái giả')).includes(nguyen + ':finished') && (await ton('Trái giả')) === truoc - 600, [await tem('Trái giả'), await ton('Trái giả'), truoc]);

  // ── 7. Huỷ mẻ: mã đã quét phải quay lại «còn» ──
  const cuaMe = async ten => (await me()).find(b => b.prepName === ten);
  const huy = async id => {
    await moNau(); await w(`openPrepCancelForm('${id}'); 1`); await ngu(900);
    await w(`[...document.querySelectorAll('#prepBatchBody button')].filter(b => /Không thể hoàn trả/.test(b.textContent)).forEach(b => b.click()); 1`); await ngu(400);
    await w(`document.getElementById('prepCancelReason') && (document.getElementById('prepCancelReason').value = 'thử huỷ'); 1`); await oKy();
    await w('submitPrepCancel(); 1'); await ngu(900);
    const dongY = `(() => { const b = [...document.querySelectorAll('button')].find(b => b.offsetParent && b.textContent.trim() === 'Huỷ mẻ' && !b.closest('#prepBatchBody')); if (b) { b.click(); return true; } return false; })()`;
    if (!await w(dongY)) await p.evaluate(dongY);
    await ngu(2000); await pin(); await ngu(800);
  };
  const trangThai = id => S(`S.fs.prep_batches_gieogieo['${id}'].status`);

  // 7a. Nguyên gói
  const meTrai = await cuaMe('Cốt trái');
  await huy(meTrai.id);
  kiem('huỷ mẻ nguyên gói: gói quay lại «còn nguyên», tồn về như trước', (await trangThai(meTrai.id)) === 'cancelled' && (await tem('Trái giả')).includes(nguyen + ':sealed') && (await ton('Trái giả')) === truoc, [await trangThai(meTrai.id), await tem('Trái giả'), await ton('Trái giả'), truoc]);

  // 7b. Cái rời trong mẻ còn nguyên liệu phải cân: app bắt cân xong mới cho huỷ
  const meKit = await cuaMe('Cốt kit'); await loiNhac();
  await huy(meKit.id);
  kiem('còn nguyên liệu chưa cân: chưa cho huỷ, mẻ và mã giữ nguyên', /trước khi hủy mẻ/.test(await loiNhac()) && (await trangThai(meKit.id)) === 'cooking' && (await tem('KIT giả')).includes(kit + ':finished'));
  await moNau();
  await w(`(() => { const b = [...document.querySelectorAll('#prepBatchBody button')].find(b => /Cân còn lại/.test(b.textContent)); b && b.click(); return !!b; })()`); await ngu(1200);
  const so = await S(`Object.values(S.fs.stock_containers_gieogieo).find(x => x.code === '${duongMoi}').unitBase`);
  await w(`(() => { const b = [...document.querySelectorAll('#prepBatchBody button')].find(b => /Cân trừ bì/.test(b.textContent)); b && b.click(); return !!b; })()`); await ngu(900);
  await quet(duongMoi); await ngu(600);
  await p.evaluate(() => { const b = $('can-than').querySelector('button'); b && b.click(); }); await ngu(500);
  await p.evaluate(so => { const b = [...$('can-than').querySelectorAll('button')].find(b => /bì [\d.,]+ g/.test(b.innerText)); b && b.click();
    const bi = Number(((b && b.innerText.match(/bì ([\d.,]+) g/)) || [])[1]?.replace(',', '.') || 0); [...String(Math.round(so - 80 + bi))].forEach(canPhim); canXong(); }, so);
  await ngu(1500);
  await w(`(() => { document.querySelectorAll('#prepBatchBody select').forEach(x => { if (x.options.length > 1) { x.selectedIndex = 1; x.dispatchEvent(new Event('change', { bubbles: true })); } }); const g = document.querySelector('#prepBatchBody input[placeholder="Ghi ngắn lý do"]'); if (g) { g.value = 'thử'; g.dispatchEvent(new Event('input', { bubbles: true })); } return 1; })()`); await ngu(400);
  await oKy(); await bam('/Chốt đối chiếu/', `document.getElementById('prepBatchBody')`); await ngu(2500);
  if (await bam('/Đúng, tôi chắc chắn/')) await ngu(2500);
  await huy(meKit.id);
  kiem('huỷ mẻ cái rời: mã quay lại «còn nguyên», tồn cộng lại', (await trangThai(meKit.id)) === 'cancelled' && (await tem('KIT giả')).includes(kit + ':sealed') && (await ton('KIT giả')) === 2, [await trangThai(meKit.id), await tem('KIT giả'), await ton('KIT giả')]);

  // 7c. Huỷ lúc đang quét dở (mẻ ×2 cần 2 mã, mới quét 1)
  await moNau();
  await w(`prepBatchSelect('p1'); 1`); await ngu(500); await w('prepBatchSetRatio(2); 1'); await ngu(300); await oKy(); await w('startPrepBatchGate(); 1'); await ngu(1500); await pin();
  await quetDong('KIT giả', kit);
  await p.evaluate(() => { const n = document.querySelector('#mau-quet [data-v]'); n && n.click(); }); await ngu(300);   // máy quét đã tự mở cho mã thứ hai → bấm quay lại
  await w('cancelPrepStartGate(); 1'); await ngu(1800); await pin();
  kiem('huỷ lúc đang quét dở: chưa mã nào bị trừ, không có mẻ', (await me()).length === 0 && (await tem('KIT giả')).filter(x => x.endsWith(':sealed')).length === 2 && (await ton('KIT giả')) === 2, [(await me()).length, await tem('KIT giả'), await ton('KIT giả')]);

  // 7d. Rớt mạng đúng lúc trả mã: mẻ giữ nút «Hoàn tiếp», bấm thì mã về
  await batDau('Cốt kit đơn'); await quetDong('KIT giả', kit); await ngu(1500);
  const meMat = await cuaMe('Cốt kit đơn');
  await w(`(() => { window.__tra = UnitEngine.lifecycle.reverseAtomicFinish; UnitEngine.lifecycle.reverseAtomicFinish = async () => { throw new Error('mất mạng'); }; return 1; })()`);
  await huy(meMat.id);
  const dang = await tem('KIT giả');
  await w('UnitEngine.lifecycle.reverseAtomicFinish = window.__tra; 1');
  await moNau();
  const coNut = await w(`!!document.getElementById('prepCancelRetry_${meMat.id}')`);
  await w(`retryPrepCancelSettle('${meMat.id}'); 1`); await ngu(2500);
  kiem('rớt mạng lúc trả mã: hiện «Hoàn tiếp», bấm xong mã quay lại', dang.includes(kit + ':finished') && coNut && (await tem('KIT giả')).includes(kit + ':sealed') && (await ton('KIT giả')) === 2, [dang, coNut, await tem('KIT giả'), await ton('KIT giả')]);

  await br.close();
  console.log(loi ? '\n' + loi + ' chỗ HỎNG' : '\nĐạt hết');
  process.exit(loi ? 1 : 0);
})().catch(e => { console.log('HỎNG', e.stack); process.exit(1); });
