// Nút «Nạp dữ liệu quán (tệp .json)» của bản bấm thử: tệp đúng thì menu / nguyên liệu đổi theo, tệp sai thì giữ nguyên.
// Dữ liệu ở đây là BỊA. Không đưa tệp xuất thật của quán vào kho mã.
//   node tools/noi_kho/ban_mau/e2e_ban_mau_tep.js      (ANH_DIR=… để chụp màn)
'use strict';
const { chromium } = require('playwright'), moTrang = require('./mo_trang.js');
let loi = 0;
const kiem = (t, d, x) => { console.log((d ? '  ✓ ' : '  ✗ ') + t + (d ? '' : ' → ' + JSON.stringify(x === undefined ? null : x).slice(0, 900))); if (!d) loi++; };
const ngu = ms => new Promise(r => setTimeout(r, ms));

const ANH = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const TEP = {
  loai: 'gieo-du-lieu-dung-lai', phienBan: 1,
  menu: { nguon: 'menu_togo_gieogieo', khuyenMai: {}, topping: { t1: { name: 'Thạch giả', price: 5000, priceTogo: 5000 } },
    mon: { m1: { name: 'Trà giả một', type: 'Trà', color: '#1a5276', priceM: 20000, priceL: 25000 }, m2: { name: 'Sữa giả <hai>', type: 'Sữa', color: '#c2185b', priceM: 0, priceL: 30000 } } },
  congThuc: { topping: {}, mon: { 'togo:m1': { sizes: { M: [{ prepId: 'p1', qty: 150 }, { itemId: 'ly', qty: 1 }], L: [{ prepId: 'p1', qty: 200 }, { itemId: 'ly', qty: 1 }] } } },
    banThanhPham: [{ id: 'p1', name: 'Cốt giả', unit: 'g', batchYield: 1000, shelfLifeType: 'endOfDay', batchInputs: [{ itemId: 'kit', qty: 1 }], vesselIds: ['v1'] }] },
  nguyenLieu: [
    { id: 'kit', name: 'KIT giả', unit: 'cái', trackingMode: 'unit', packagingUnits: [{ name: 'Gói', baseQty: 1 }], costPerUnit: 1000 },
    { id: 'ly', name: 'Ly giả 500', unit: 'cái', isPackagingMaterial: true, costPerUnit: 600 }],
  dungCu: [{ id: 'v1', name: 'Ca giả', anh: ANH, variants: [{ label: 'Không nắp', tareG: 50, anh: ANH }] }],
  baoBiGoc: [], baoBiTheoLy: {}
};

(async () => {
  const br = await chromium.launch(), c = await br.newContext({ viewport: { width: 420, height: 860 } });
  const mang = [];
  await c.route(/^(https?|wss?):/, r => { mang.push(r.request().url()); r.abort(); });
  const trang = await c.newPage();
  trang.on('pageerror', e => { console.log('pageerror', String(e.stack || e.message).split('\n').slice(0, 4).join(' | ')); loi++; });
  const { p } = await moTrang(trang);
  const vao = () => p.waitForFunction(() => window.NoiKho && NoiKho.caSanSang && NoiKho.menuSanSang, null, { timeout: 30000 });
  await vao();
  const S = f => p.evaluate(f => new Function('S', 'return ' + f)(FB_MAU.xem()), f);
  const tenMon = () => S('Object.values(S.rt.menu_togo_gieogieo||{}).map(m=>m.name)');
  const chon = async (ten, noiDung) => {
    await p.evaluate(() => { document.querySelectorAll('#o-chao, .chong').forEach(e => e.classList.add('an')); document.getElementById('mau-nut').click(); });
    await p.setInputFiles('#mau-tep', { name: ten, mimeType: 'application/json', buffer: Buffer.from(noiDung) });
  };
  const nhan = () => p.evaluate(() => document.querySelector('#mau-hop [data-v=tep]').textContent);

  const mau = await tenMon();
  await chon('sai.json', '{"loai":"khac"}'); await ngu(500);
  kiem('tệp không phải của quán: báo lỗi, giữ dữ liệu đang có', /Không nạp được: Đây không phải tệp/.test(await nhan()) && JSON.stringify(await tenMon()) === JSON.stringify(mau), await nhan());
  await chon('hong.json', '{"loai":'); await ngu(500);
  kiem('tệp hỏng: báo lỗi', /tệp hỏng/.test(await nhan()), await nhan());

  await p.evaluate(() => { window.__cu = 1; });
  await chon('quan.json', JSON.stringify(TEP));
  await p.waitForFunction(() => !window.__cu && !!window.FB_MAU, null, { timeout: 30000 }); await vao(); await ngu(800);
  kiem('menu đổi theo tệp', JSON.stringify(await tenMon()) === JSON.stringify(['Trà giả một', 'Sữa giả <hai>']), await tenMon());
  const the = await p.evaluate(() => document.body.innerText);
  // quầy bỏ ký tự HTML khỏi tên món (noi_menu.v1.js) nên «<hai>» thành «hai», không thành thẻ
  kiem('quầy hiện món trong tệp, tên không chạy thành thẻ HTML', the.includes('Trà giả một') && the.includes('Sữa giả hai') && !(await p.evaluate(() => !!document.querySelector('hai'))), the.slice(0, 300));
  kiem('ly được bật đếm, KIT còn «1 Gói = 1 cái», có 3 tem nguyên', await S('S.fs.inventory_items_gieogieo.ly.demLy===true && S.fs.inventory_items_gieogieo.kit.packagingUnits[0].baseQty===1 && Object.values(S.fs.stock_containers_gieogieo).filter(t=>t.itemId==="kit"&&t.status==="sealed"&&t.trackingMode==="unit").length===3'), await S('[S.fs.inventory_items_gieogieo, S.fs.stock_containers_gieogieo]'));
  kiem('vật đựng có ảnh', await S('S.fs.prep_vessels_gieogieo.v1.imageUrl.indexOf("data:image/")===0 && S.fs.prep_vessels_gieogieo.v1.variants[0].imageUrl.indexOf("data:image/")===0'));
  kiem('không để lại bản sao tệp trong máy', await p.evaluate(() => !localStorage.getItem('gieo_mau_tep')));

  await p.reload(); await vao(); await ngu(500);
  kiem('mở lại vẫn là dữ liệu trong tệp', JSON.stringify(await tenMon()) === JSON.stringify(['Trà giả một', 'Sữa giả <hai>']), await tenMon());
  if (process.env.ANH_DIR) await p.screenshot({ path: process.env.ANH_DIR + '/mau_tep.png' });
  kiem('không gọi mạng', !mang.length, mang.slice(0, 5));
  await br.close();
  console.log(loi ? '\n' + loi + ' chỗ HỎNG' : '\nĐạt hết');
  process.exit(loi ? 1 : 0);
})().catch(e => { console.log('HỎNG', e.stack); process.exit(1); });
