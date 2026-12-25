// Điện thoại màn thấp (360×640): chân màn cố định không được che mất nội dung, kể cả khi đã cuộn hết.
//   node tools/noi_kho/ban_mau/e2e_ban_mau_man_thap.js      (ANH_DIR=… để chụp màn)
'use strict';
const { chromium } = require('playwright'), moTrang = require('./mo_trang.js');
let loi = 0;
const kiem = (t, d, x) => { console.log((d ? '  ✓ ' : '  ✗ ') + t + (d ? '' : ' → ' + JSON.stringify(x === undefined ? null : x))); if (!d) loi++; };
const ngu = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const br = await chromium.launch(), c = await br.newContext({ viewport: { width: 360, height: 640 } });
  await c.route(/^(https?|wss?):/, r => r.abort());
  const trang = await c.newPage();
  trang.on('pageerror', e => { console.log('pageerror', String(e.message).slice(0, 200)); loi++; });
  const { p } = await moTrang(trang);
  await p.waitForFunction(() => window.NoiKho && NoiKho.menuSanSang, null, { timeout: 30000 });
  await p.evaluate(() => { dongChao(); document.querySelectorAll('[id^=o-]:not(.an)').forEach(n => dongLop(n.id)); });

  // Chỉ xem màn: gọi thẳng hàm vẽ, không cần mở ca.
  await p.evaluate(() => { monDangChon = monOf('ts'); themMon('M'); themMon('L'); moTienMat(); }); await ngu(700);
  const do_ = () => p.evaluate(() => {
    const m = $('m-tm'), c = m.querySelector('.cuon'); c.scrollTop = 1e6;
    const day = m.querySelector('.ho2').getBoundingClientRect().bottom, chan = m.querySelector('.ghim').getBoundingClientRect().top;
    c.scrollTop = 0; return { day: Math.round(day), chan: Math.round(chan), cao: $('tm-thua').getBoundingClientRect().height };
  });
  let r = await do_();
  kiem('360×640 tiền mặt: thẻ «Khách đưa» nằm trọn trên chân màn', r.day <= r.chan, r);
  kiem('360×640 tiền mặt: tiền thừa vẫn là số to nhất', r.cao >= 60, r);
  if (process.env.ANH_DIR) await p.screenshot({ path: process.env.ANH_DIR + '/thap_tien_mat.png' });
  await p.setViewportSize({ width: 360, height: 568 }); await ngu(500); r = await do_();
  kiem('360×568 tiền mặt: cuộn là thấy hết thẻ', r.day <= r.chan, r);

  // Quản lý: ở màn Đặt hàng, cuộn hết thì thẻ cuối phải nằm trên nút nổi «+ Đơn đặt hàng mới».
  const t2 = await c.newPage(); await t2.setViewportSize({ width: 360, height: 640 });
  t2.on('pageerror', e => { console.log('pageerror', String(e.message).slice(0, 200)); loi++; });
  const q = (await moTrang(t2, 'gieo_moi_dung_thu.html', () => window.MAU_SANG === true)).p;
  await q.click('[data-app=ql]');
  await q.waitForFunction(() => window.NoiQL && NoiQL.bat && /Cần mua/.test(document.querySelector('#noi').innerText), null, { timeout: 20000 });
  await ngu(500); await q.evaluate(() => window.scrollTo(0, 1e6)); await ngu(500);
  const d = await q.evaluate(() => {
    const day = Math.max(...[...document.querySelectorAll('#noi .the')].map(n => n.getBoundingClientRect().bottom));
    return { day: Math.round(day), nut: Math.round(document.querySelector('.noi-them').getBoundingClientRect().top) };
  });
  kiem('360×640 đặt hàng: thẻ cuối cuộn lên khỏi nút nổi', d.day <= d.nut - 8, d);
  if (process.env.ANH_DIR) await t2.screenshot({ path: process.env.ANH_DIR + '/thap_dat_hang.png' });

  await br.close();
  console.log(loi ? 'HỎNG ' + loi : 'TẤT CẢ ĐẠT'); process.exit(loi ? 1 : 0);
})().catch(e => { console.log('Error', e.message.slice(0, 300)); process.exit(1); });
