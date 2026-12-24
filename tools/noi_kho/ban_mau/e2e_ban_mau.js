// Bản bấm thử một file: mở thẳng từ đĩa, chặn hết mạng, đi trọn một ngày bán rồi sang sáng hôm sau.
//   node tools/noi_kho/ban_mau/e2e_ban_mau.js      (ANH_DIR=… để chụp màn)
'use strict';
const { chromium } = require('playwright'), moTrang = require('./mo_trang.js');      // KHUNG=1: chạy trong khung xem trước bị khoá
let loi = 0;
const kiem = (t, d, x) => { console.log((d ? '  ✓ ' : '  ✗ ') + t + (d ? '' : ' → ' + JSON.stringify(x === undefined ? null : x).slice(0, 900))); if (!d) loi++; };
const ngu = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const br = await chromium.launch(), c = await br.newContext({ viewport: { width: 420, height: 860 } });
  const mang = [];
  await c.route(/^(https?|wss?):/, r => { mang.push(r.request().url()); r.abort(); });
  const trang = await c.newPage();
  trang.on('pageerror', e => { console.log('pageerror', String(e.stack || e.message).split('\n').slice(0, 4).join(' | ')); loi++; });
  trang.on('console', m => { if (m.type() === 'error' || /^TOAST/.test(m.text())) console.log(m.text().slice(0, 260)); });
  const { p } = await moTrang(trang);
  const vao = async () => { await p.waitForFunction(() => window.NoiKho && NoiKho.caSanSang && NoiKho.menuSanSang, null, { timeout: 30000 });
    await p.evaluate(() => { const g = window.toast; window.toast = m => { console.log('TOAST ' + m); g(m); }; dongChao(); }); };
  await vao();

  const S = f => p.evaluate(f => new Function('S', 'return ' + f)(FB_MAU.xem()), f);
  const cho = async (f, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await ngu(100); } return false; };
  const chu = () => p.evaluate(() => $('ca-cuon').innerText), toi = (re, ms) => cho(async () => re.test(await chu()), ms);
  const pin = async v => { await p.waitForFunction(() => !$('o-pin').classList.contains('an'), null, { timeout: 8000 }); await p.evaluate(v => { $('pin-nhap').value = v; xacPin(); }, v); await ngu(250); };
  const kyNeu = async () => { await ngu(400); if (await p.evaluate(() => !$('o-pin').classList.contains('an'))) await pin('1111'); };   // một mình trong ca thì khỏi hỏi PIN
  const nut = (t, goc = '#m-ca') => p.evaluate(([t, g]) => { const n = [...document.querySelectorAll(g + ' button')].find(b => b.textContent.trim().startsWith(t)); if (!n) throw new Error('không thấy nút ' + t); if (n.disabled) throw new Error('nút đang tắt ' + t); n.click(); }, [t, goc]);
  const go = (sel, v) => p.evaluate(([s, v]) => { const i = document.querySelector(s); if (!i) throw new Error('không thấy ô ' + s); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, [sel, v]);
  const tien = obj => p.evaluate(o => { for (const [d, n] of Object.entries(o)) { $('ms-' + d).value = n; $('ms-' + d).dispatchEvent(new Event('input', { bubbles: true })); } }, obj);
  const chup = async t => { if (process.env.ANH_DIR) { await ngu(700); await p.screenshot({ path: process.env.ANH_DIR + '/mau_' + t + '.png' }); } };
  const bills = () => S('Object.values(S.rt.orders_gieogieo||{}).flatMap(Object.values).flatMap(Object.values).flatMap(Object.values).filter(b=>!/^mau/.test(b.gui))');   // bỏ bill mẫu của 14 ngày trước

  kiem('mở từ tệp: đủ 14 món, không gọi mạng', await p.evaluate(() => MENU.length === 14) && !mang.length, mang);
  kiem('chưa mở ca thì chặn bán', await p.evaluate(() => duocBan() === false)); await p.evaluate(() => dongLop('o-chan'));

  // ── Mở ca ──
  await p.evaluate(() => moCa()); await toi(/Chấm công/);
  await go('#cin-pin', '1111'); await nut('Check-in'); await cho(() => S('Object.keys(S.fs.employee_shifts_gieogieo||{}).length===1')); await ngu(500);
  await nut('Bắt đầu ca'); await tien({ 100000: 5 }); await p.evaluate(() => moCaXong()); await kyNeu();
  kiem('mở ca: tới kiểm kê đầu ca', await toi(/Kiểm kê đầu ca/), await chu()); await chup('kiem_ke');
  await p.evaluate(() => { document.querySelectorAll('#ca-cuon input[data-k]').forEach(i => { i.value = '100'; i.dispatchEvent(new Event('input', { bubbles: true })); }); $('dem-ok').click(); }); await kyNeu();
  kiem('hỏi hạn dùng: hộp sữa quá 48 giờ, lô trân châu hôm qua, pudding', await toi(/Kiểm hạn dùng/) && /Sữa tươi/.test(await chu()) && /Trân châu đen/.test(await chu()) && /Pudding/.test(await chu()), await chu()); await chup('han');
  for (let i = 0; i < 4 && /Kiểm hạn dùng/.test(await chu()); i++) {
    const t = await chu(); await p.evaluate(() => (document.querySelector('#ca-cuon [data-giu]') || document.querySelector('#ca-cuon [data-han]')).click()); await kyNeu();
    await p.evaluate(() => { if (!$('o-xn').classList.contains('an')) [...document.querySelectorAll('#o-xn button')].find(b => b.textContent.trim() === 'Bỏ đi').click(); });   // bỏ hàng thì hỏi lại
    if (await cho(() => p.evaluate(() => !$('o-dan').classList.contains('an')), 1200)) { if (!i) await chup('dan_tem'); await p.click('#dan-in'); await p.waitForFunction(() => !$('dan-xong').disabled); await p.click('#dan-xong'); }
    await cho(async () => (await chu()) !== t, 5000); await ngu(300);
  }
  kiem('xử lý xong hạn: tới việc đầu ca', await toi(/Việc đầu ca/), await chu());
  await p.evaluate(() => { VIEC.dau.forEach(v => viecXong(v.id)); }); await ngu(300); await p.evaluate(() => $('ky-viec').click()); await kyNeu();
  kiem('xong việc đầu ca: bán được', await cho(() => p.evaluate(() => CA.tt === 'mo' && duocBan() === true)), await chu());

  // ── Bán ──
  await p.evaluate(() => moMan('m-ban')); await ngu(400);
  const sl = () => S("Object.values(S.rt.active_units_gieogieo.cot_hong)[0].unitBase"), truoc = await sl();
  await p.evaluate(async () => { monDangChon = monOf('ts'); themMon('M'); themMon('L'); }); await chup('gio');
  await p.evaluate(() => xongDon('Tiền mặt', 0));
  kiem('bán tiền mặt: có bill, trừ đúng cốt hồng trà 120 + 156', await cho(async () => (await bills()).length === 1 && Math.abs(truoc - (await sl()) - 276) < 0.01), [truoc, await sl(), (await bills())[0]]);
  await p.evaluate(() => { donMoi(); moMan('m-ban'); monDangChon = monOf('tdc'); themMon('M'); moCK(tongCuoi(), ck => xongDon('Chuyển khoản', 0, ck)); }); await ngu(500);
  await p.click('#mau-nut'); await chup('bang'); await p.click('#mau-hop [data-v=ck]');
  kiem('chuyển khoản: «giả ngân hàng báo có» thì tự xong bill', await cho(async () => (await bills()).length === 2) && (await bills()).some(b => b.method === 'CHUYỂN KHOẢN' && b.bankConfirmMethod === 'auto'), (await bills()).map(b => b.method));

  // ── Kho ──
  await p.evaluate(() => { donMoi(); moKhoMan('openStockUseScreen'); });
  const kho = (f, ms = 15000) => cho(() => p.evaluate(f => { try { return !!$('warehouse').contentWindow.eval(f); } catch (e) { return false; } }, f), ms);
  kiem('màn Kho chạy bằng cùng dữ liệu mẫu', await kho('cartons.length > 40 && cartons.some(c => c.itemName === "Sữa tươi")'), await p.evaluate(() => { try { return $('warehouse').contentWindow.eval('cartons.length'); } catch (e) { return e.message; } })); await chup('kho');
  await p.evaluate(() => moKhoMan('openPrepBatchScreen')); await kho('PREP_ITEMS_CACHE_POS.length === 8'); await chup('nau');
  kiem('màn Nấu: đủ 8 bán thành phẩm', await kho('PREP_ITEMS_CACHE_POS.length === 8'));
  kiem('màn Nấu: ô chọn món dùng hộp chọn của quầy', await kho("document.querySelectorAll('select').length > 0 && document.querySelectorAll('select:not(.chon-an)').length === 0"));

  await p.evaluate(() => { const w = $('warehouse').contentWindow; w.renderPrepBatchForm(); w.selectPrepForBatch ? w.selectPrepForBatch('pudding') : 0; });
  await p.click('#mau-nut'); await p.click('#mau-hop [data-v=giay]'); await ngu(300); if (process.env.ANH_DIR) { await p.evaluate(() => { $('mau-giay').scrollIntoView(); }); } await chup('giay');
  const giay = await p.evaluate(() => $('mau-giay').innerText); kiem('máy in giả: có bill, tem ly, tem gia hạn', /Bill/.test(giay) && /Tem/.test(giay) && /Két/.test(giay), giay); await p.click('#mau-hop [data-v=dong]');

  // ── Tải lại trang: dữ liệu còn nguyên ──
  await ngu(400); await p.reload(); await vao();
  kiem('tải lại trang: bill và ca vẫn còn', (await bills()).length === 2 && await cho(() => p.evaluate(() => CA.tt === 'mo')));

  // ── Kết ca ──
  await p.evaluate(() => moCa()); await toi(/Kết ca/); await ngu(800); await nut('Kết ca'); await ngu(300); await nut('Đối soát tiền mặt');
  await p.waitForFunction(() => !!$('ms-500000'), null, { timeout: 10000 });
  await tien({ 100000: 5, 50000: 1, 10000: 1, 5000: 1 }); await p.evaluate(() => $('ca-ok').click());
  kiem('đếm tiền mù khớp (500.000 + 65.000): qua đếm bán thành phẩm', await toi(/Đếm bán thành phẩm/), await chu()); await chup('btp');

  // ── Sang sáng mai rồi làm lại từ đầu ──
  const hom = await p.evaluate(() => khoaNgay(Date.now()));
  await p.click('#mau-nut'); await p.click('#mau-hop [data-v=mai]'); await ngu(500); await vao();
  const mai = await p.evaluate(() => [khoaNgay(Date.now()), hm(Date.now())]);
  kiem('sang 7:30 sáng mai', mai[0] > hom && /^07:3/.test(mai[1]), [hom, mai]); await p.evaluate(() => moCa()); await ngu(1200); await chup('sang_mai');
  await p.click('#mau-nut'); await p.click('#mau-hop [data-v=lai]'); await p.click('#mau-hop [data-v=lai]'); await ngu(500); await vao();
  kiem('làm lại từ đầu: sạch bill, về hôm nay', !(await bills()).length && await p.evaluate(() => khoaNgay(Date.now())) === hom);
  kiem('cả bài không gọi mạng lần nào', !mang.length, mang);
  await br.close();
  console.log(loi ? 'HỎNG ' + loi : 'ĐẠT'); process.exit(loi ? 1 : 0);
})().catch(e => { console.error('LỖI', e); process.exit(1); });
