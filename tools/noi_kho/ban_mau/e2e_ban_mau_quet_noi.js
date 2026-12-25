// Quét nối tiếp ở quầy mới (chủ dự án chốt 25/12): vừa nhận một mã mà còn mã phải quét thì máy quét tự mở lại.
//  - cổng nguyên liệu nguyên trước khi nấu (cầm gói nào quét gói đó); kiểm kê kho;
//  - bấm quay lại thì dừng, mã bị từ chối thì dừng, rời màn thì không tự mở.
// Cân đầu / cuối ca kiểm trong e2e_ban_mau_quet_kk.js. Dữ liệu BỊA.   node tools/noi_kho/ban_mau/e2e_ban_mau_quet_noi.js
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
    btp('p4', 'Cốt đôi', [{ itemId: 'kit', qty: 2 }, { itemId: 'mieng', qty: 1 }])] },
  nguyenLieu: [nl('kit', 'KIT giả', 'cái', 1, 'Gói'), nl('mieng', 'Miếng giả', 'cái', 1, 'Gói')],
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

  const moHop = () => p.evaluate(() => !!document.getElementById('mau-quet'));
  const tuMo = () => cho(moHop, 3500);
  const khongMo = async () => { await ngu(2500); return !(await moHop()); };
  const chon = async ma => { const ok = await p.evaluate(ma => { const n = [...document.querySelectorAll('#mau-quet .ds button')].find(b => b.textContent.includes(ma)); if (!n) return false; n.click(); return true; }, ma); await ngu(200); return ok; };
  const la = async ma => { await p.evaluate(ma => { const o = document.querySelector('#mau-quet input'); o.value = ma; o.oninput(); [...document.querySelectorAll('#mau-quet .ds button')].pop().click(); }, ma); await ngu(200); };
  const dongQuet = async () => { await p.evaluate(() => { const n = document.querySelector('#mau-quet [data-v]'); n && n.click(); }); await ngu(200); };
  const bamQuet = async dong => { await w(`(() => { const b = [...document.querySelectorAll('#prepBatchBody button')].filter(b => /Quét mã/.test(b.textContent)).find(b => b.parentElement.innerText.includes(${JSON.stringify(dong)})); b && b.click(); return !!b; })()`); await cho(moHop); };
  const moCong = async () => {
    await moNau(); await w(`prepBatchSelect('p4'); 1`); await ngu(500); await oKy(); await w('startPrepBatchGate(); 1'); await ngu(1500); await pin();
    await w(`(() => { window.__k = []; if (!window.__boc) { window.__boc = 1; const g = window.toast; window.toast = m => { window.__k.push(String(m)); g(m); }; } return 1; })()`);
  };
  const baoKho = () => w(`(window.__k || []).splice(0).join(' | ')`);
  const dem = () => w(`prepStartScanState ? prepStartScanState.requirements.reduce((a, r) => a + r.scannedIds.length, 0) : -1`);
  const huyCong = async () => { await w('cancelPrepStartGate(); 1'); await ngu(1500); await pin(); };
  const [k1, k2] = await S(`Object.values(S.fs.stock_containers_gieogieo).filter(x => x.itemName === 'KIT giả' && x.status === 'sealed').map(x => x.code)`);
  const m1 = await maCua('Miếng giả', 'sealed');

  // ── 1. Bấm một lần, quét đủ cả mẻ ──
  await moCong();
  await w(`(() => { const g = UnitEngine.codes.find; window.__tra = []; UnitEngine.codes.find = ma => { window.__tra.push(ma); return g(ma); }; return 1; })()`);
  await bamQuet('KIT giả'); await chon(k1);
  kiem('nhận một mã, còn thiếu: máy quét tự mở lại', await tuMo() && (await dem()) === 1, await dem());
  await chon(m1);
  kiem('cầm gói nào quét gói đó: mã của nguyên liệu khác trong mẻ vẫn được ghi đúng dòng', await tuMo() && (await dem()) === 2, [await dem(), await baoKho()]);
  await chon(m1);
  kiem('đọc lại đúng mã vừa quét: nhắc đưa sang mã kế, mở lại', await tuMo() && (await dem()) === 2 && /vừa quét — đưa sang mã kế/.test(await baoKho()));
  await chon(k2); await ngu(2000);
  kiem('quét đủ: mẻ tự bắt đầu, không mở thêm máy quét', (await me()).length === 1 && await khongMo(), (await me()).length);

  const tra = await w('window.__tra.slice()');
  kiem('mỗi lần quét chỉ tra mã một lần', tra.join() === [k1, m1, k2].join(), tra);
  // Trả mã về để thử tiếp.
  await p.evaluate(() => { const S = FB_MAU.xem(); Object.values(S.fs.stock_containers_gieogieo).forEach(c => { if (c.status === 'finished') c.status = 'sealed'; }); Object.values(S.fs.prep_batches_gieogieo).forEach(b => { if (b.status === 'cooking') b.status = 'cancelled'; }); });

  // ── 2. Dừng đúng lúc ──
  await moCong(); await bamQuet('KIT giả'); await chon(k1); await tuMo(); await dongQuet();
  kiem('bấm quay lại ở máy quét: dừng, giữ mã đã quét', await khongMo() && (await dem()) === 1);
  await bamQuet('KIT giả'); await la('KHONGCO1');
  kiem('mã bị từ chối: dừng để đọc cảnh báo', await khongMo() && /Không có mã KHONGCO1/.test(await baoKho()) && (await dem()) === 1);
  await bamQuet('KIT giả'); await chon(k2); await p.evaluate(() => veBan());
  kiem('rời màn Kho: không tự mở máy quét', await khongMo() && (await dem()) === 2, await dem());
  await moNau(); await huyCong();

  // ── 3. Kiểm kê kho: quét liên tục tới khi bấm quay lại ──
  await p.evaluate(() => moKhoMan('openStockCountScreen', 'ban')); await ngu(2200); await pin();
  await w(`(() => { window.__k = []; return 1; })()`);
  const daDem = () => w(`stockCountState.scannedLog.length`);
  await w(`[...document.querySelectorAll('#stockCountBody button')].find(b => /stockCountScan\(\)/.test(b.getAttribute('onclick') || '')).click(); 1`); await cho(moHop);
  await chon(k1); const mo1 = await tuMo(); await chon(k2); const mo2 = await tuMo(); await chon(m1); const mo3 = await tuMo();
  kiem('kiểm kê: ba mã liền, chỉ bấm một lần (đếm mù — vẫn mở tiếp)', mo1 && mo2 && mo3 && (await daDem()) === 3, [mo1, mo2, mo3, await daDem()]);
  await chon(k1);
  kiem('quét lại mã đã đếm trước đó: báo và dừng', await khongMo() && (await daDem()) === 3 && /đã quét rồi/.test(await baoKho()));

  await br.close();
  console.log(loi ? '\n' + loi + ' chỗ HỎNG' : '\nĐạt hết');
  process.exit(loi ? 1 : 0);
})().catch(e => { console.log('HỎNG', e.stack); process.exit(1); });
