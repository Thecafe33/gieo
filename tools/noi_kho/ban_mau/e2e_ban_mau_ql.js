// Tệp gộp quầy + Quản lý (gieo_moi_dung_thu.html): chọn app, đổi qua lại, hai bên thấy việc của nhau.
//   node tools/noi_kho/ban_mau/e2e_ban_mau_ql.js      (ANH_DIR=… chụp màn · KHUNG=1 chạy trong khung xem trước bị khoá)
'use strict';
const { chromium } = require('playwright'), moTrang = require('./mo_trang.js');
let loi = 0;
const kiem = (t, d, x) => { console.log((d ? '  ✓ ' : '  ✗ ') + t + (d ? '' : ' → ' + JSON.stringify(x === undefined ? null : x).slice(0, 700))); if (!d) loi++; };
const ngu = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const br = await chromium.launch(), c = await br.newContext({ viewport: { width: 412, height: 880 }, hasTouch: true, deviceScaleFactor: process.env.ANH_DIR ? 2 : 1 }), mang = [];
  await c.route(/^(https?|wss?):/, r => { mang.push(r.request().url()); r.abort(); });
  const trang = await c.newPage();
  trang.on('pageerror', e => { console.log('pageerror', String(e.stack || e.message).split('\n').slice(0, 4).join(' | ')); loi++; });
  trang.on('console', m => { if (m.type() === 'error') { console.log('console', m.text().slice(0, 260)); loi++; } });
  const { p } = await moTrang(trang, 'gieo_moi_dung_thu.html', () => window.MAU_SANG === true);
  const E = (f, a) => p.evaluate(f, a);
  const cho = async (f, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await Promise.resolve().then(f).catch(() => false)) return true; await ngu(100); } return false; };
  const chup = async t => { if (process.env.ANH_DIR) { await ngu(500); await trang.screenshot({ path: process.env.ANH_DIR + '/ql_' + t + '.png' }); } };
  const S = f => E(f => new Function('S', 'return ' + f)(FB_MAU.xem()), f);
  const oQl = () => cho(() => E(() => !!(window.NoiQL && NoiQL.bat && document.querySelector('#noi').innerText.length > 50)));
  const oQuay = () => cho(() => E(() => !!(window.NoiKho && NoiKho.caSanSang && NoiKho.menuSanSang)), 30000);
  const sang = async () => { await p.click('#mau-nut'); await p.click('#mau-hop [data-v=sang]'); };
  const chu = () => E(() => document.querySelector('#noi').innerText), man = (m, them) => E(([m, them]) => { moTrang(m); new Function(them)(); ve(); }, [m, them || '']);

  await chup('chon'); await p.click('[data-app=ql]');
  kiem('mở Quản lý từ màn chọn, không gọi mạng', await oQl() && !mang.length, mang);
  kiem('Đặt hàng: có gợi ý theo lượng bán và đơn mẫu', await cho(async () => /Cần mua[\s\S]*Sữa tươi/.test(await chu())) && /Trà và siro mẫu/.test(await chu()), (await chu()).slice(0, 500)); await chup('dat_hang');
  await man('kho', "khoTab='xl'"); kiem('Cần xử lý: đủ các nhóm việc', await cho(async () => { const t = await chu(); return ['Chờ duyệt', 'Lệch tem', 'Vụ lệch', 'Việc chưa có người nhận', 'Lệch theo lô', 'Lệch định mức'].every(x => t.includes(x)); }), await chu()); await chup('can_xu_ly');
  await man('kho', "khoTab='dm'"); await chup('kho');

  // Thanh dưới: chạm thật nhiều lượt, kể cả bấm dồn; nút không bị thay mới dưới ngón tay
  const thanh = async i => { const v = await E(i => { const r = $('duoi').children[i].getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, i); await trang.touchscreen.tap(...v); };
  await E(() => { window.__nut = $('duoi').children[1]; }); const dung = [];
  for (const i of [1, 2, 0, 1, 0, 2, 1]) { await thanh(i); await ngu(60); dung.push(await E(i => man === ['po', 'kho', 'mon'][i] && $('duoi').querySelectorAll('.on').length === 1 && $('duoi').children[i].classList.contains('on'), i)); }
  kiem('thanh dưới: bấm lượt nào ăn lượt đó', dung.every(Boolean) && await E(() => __nut === $('duoi').children[1]), dung);
  // Duyệt phiếu kiểm và đổi giá món ở Quản lý
  await man('kho', "khoTab='xl';moSan.v_kk=true"); await ngu(300);
  await E(() => [...document.querySelectorAll('#noi button')].find(b => b.textContent.trim() === 'Xem & duyệt').click()); await ngu(300);
  await E(() => [...document.querySelectorAll('#pp-noi button')].find(b => b.textContent.trim() === 'Duyệt phiếu').click());
  kiem('duyệt phiếu kiểm: tồn ống hút theo số đếm', await cho(() => S("S.fs.inventory_items_gieogieo.ong_hut.currentStock===1460&&S.fs.stock_counts_gieogieo.KK2.status==='approved'")), await S('S.fs.stock_counts_gieogieo.KK2'));
  await E(() => fstore && db.ref('menu_togo_gieogieo/ts/priceM').set(31000)); await ngu(300);

  await sang();
  kiem('sang Quầy: mở được, đủ món', await oQuay() && await E(() => MENU.length === 14)); await E(() => dongChao()); await chup('quay');
  kiem('quầy thấy giá vừa đổi ở Quản lý', await cho(() => E(() => monOf('ts').m === 31000 || JSON.stringify(monOf('ts')).includes('31000'))), await E(() => monOf('ts')));

  // Vào ca tối thiểu rồi bán một ly bằng đúng đường bán của quầy
  const ban = await E(async () => { const luc = new Date(), d = { id: 's' + Date.now(), ts: Date.now(), created: Date.now(), total: 31000, method: 'TIỀN MẶT', bill: '#01-THU', cashGiven: 50000, change: 19000 };
    const m = monOf('ts'); await NoiKho.banHang(d, [{ k: 'a', id: 'ts', ten: m.ten, size: 'M', gia: 31000, sl: 1, tops: [], ice: ['c'] }], 'Lan'); return luc.getTime(); });
  kiem('bán một ly: bill vào sổ', await cho(() => S("JSON.stringify(S.rt.orders_gieogieo).includes('#01-THU')")), ban);

  await sang(); kiem('về lại Quản lý', await oQl());
  await man('kho', "khoTab='tra';traTab='bill'");
  kiem('Bill ↔ Tem thấy bill vừa bán ở quầy', await cho(async () => /#01-THU/.test(await chu())), await chu());
  await E(() => [...document.querySelectorAll('#bill-ds button')].find(b => b.closest('.dong,.hang,div').innerText.includes('#01-THU'))?.click()); await chup('bill');
  await man('mon', "monTab='mon'"); await chup('mon'); await man('cai', "caiTab='nk'"); await chup('nhat_ky');

  await p.click('#mau-nut'); await chup('bang'); await p.click('#mau-hop [data-v=lai]'); await p.click('#mau-hop [data-v=lai]');
  kiem('xoá làm lại: về màn chọn', await cho(() => E(() => !!document.querySelector('[data-app=quay]') && !window.FB_MAU)));
  await p.click('[data-app=ql]'); kiem('dữ liệu về như đầu', await oQl() && await S("S.fs.inventory_items_gieogieo.ong_hut.currentStock===1500&&S.rt.menu_togo_gieogieo.ts.priceM===30000"));
  await br.close(); console.log(loi ? 'HỎNG ' + loi : 'ĐẠT'); process.exit(loi ? 1 : 0);
})().catch(e => { console.log('LỖI', e.stack.slice(0, 900)); process.exit(1); });
