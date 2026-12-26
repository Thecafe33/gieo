// Giỏ nhiều món trên màn thấp: nút của tấm đứng yên ở đáy, chỉ danh sách cuộn (giỏ, topping, đá từng ly).
//   node tools/noi_kho/ban_mau/e2e_ban_mau_gio_day.js      (ANH_DIR=… để chụp màn)
'use strict';
const { chromium } = require('playwright'), moTrang = require('./mo_trang.js');
let loi = 0;
const kiem = (t, d, x) => { console.log((d ? '  ✓ ' : '  ✗ ') + t + (d ? '' : ' → ' + JSON.stringify(x === undefined ? null : x))); if (!d) loi++; };
const ngu = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const br = await chromium.launch(), c = await br.newContext({ viewport: { width: 400, height: 620 }, deviceScaleFactor: process.env.ANH_DIR ? 2 : 1 });
  await c.route(/^(https?|wss?):/, r => r.abort());
  const trang = await c.newPage();
  trang.on('pageerror', e => { console.log('pageerror', String(e.message).slice(0, 200)); loi++; });
  const { p } = await moTrang(trang);
  await p.waitForFunction(() => window.NoiKho && NoiKho.menuSanSang, null, { timeout: 30000 });
  await p.evaluate(() => { dongChao(); document.querySelectorAll('[id^=o-]:not(.an)').forEach(n => dongLop(n.id)); });
  await p.evaluate(() => {
    for (const m of MENU.filter(m => !m.tuChon).slice(0, 7)) { monDangChon = m; themMon('M'); }
    document.querySelectorAll('[id^=o-]:not(.an)').forEach(n => dongLop(n.id));
  });
  // Nút nằm trọn trong màn, bấm trúng được, tấm không cuộn, danh sách thì cuộn được.
  const xem = (lop, ds, nut) => p.evaluate(([lop, ds, nut]) => {
    const hop = document.querySelector('#' + lop + ' .pp-hop'), d = hop.querySelector(ds), n = hop.querySelector(nut), r = n.getBoundingClientRect(), k = hop.getBoundingClientRect();
    const trung = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return { thay: !!trung && (trung === n || n.contains(trung)), day: Math.round(k.bottom - r.bottom), tam: hop.scrollHeight - hop.clientHeight, ds: d.scrollHeight - d.clientHeight, cao: d.clientHeight };
  }, [lop, ds, nut]);
  const chup = async t => { if (process.env.ANH_DIR) await p.screenshot({ path: process.env.ANH_DIR + '/' + t + '.png' }); };
  const dung = (t, x) => kiem(t, x.thay && x.day >= 0 && x.day < 70 && x.tam <= 1 && x.ds > 20 && x.cao > 120, x);

  await p.evaluate(() => moGio()); await ngu(600);
  dung('giỏ 7 ly: «Thanh toán» thấy ngay, chỉ danh sách cuộn', await xem('o-gio', '#gio-ds', '#gio-ok')); await chup('gio_day');
  // Bấm + ở món cuối: danh sách giữ chỗ đang cuộn, không nhảy về đầu.
  const [truoc, sau] = await p.evaluate(() => {
    const d = $('gio-ds'); d.scrollTop = 9999; const a = d.scrollTop;
    doiSl(gio[gio.length - 1].k, 1); return [a, d.scrollTop];
  });
  kiem('thêm ly ở cuối giỏ: không nhảy về đầu', truoc > 0 && sau >= truoc - 2, [truoc, sau]);
  dung('cuộn xuống cuối vẫn thấy nút', await xem('o-gio', '#gio-ds', '#gio-ok'));

  await p.evaluate(() => moTp(gio[0].k)); await ngu(600);
  const tp = await xem('o-tp', '#tp-ds', '#tp-ok');
  kiem('thêm topping: «Hoàn tất chọn» đứng yên ở đáy', tp.thay && tp.day >= 0 && tp.tam <= 1, tp);
  await p.evaluate(() => { dongLop('o-tp'); moDa(); }); await ngu(600);   // gọi thẳng: bản thử chưa mở ca thì «Thanh toán» bị chặn
  await p.evaluate(() => { daTungLy = true; veDa(); }); await ngu(300);
  // Chọn đá cho ly cuối: danh sách không nhảy về đầu, nút «N ly còn lại» vẫn ở đáy.
  const [a, b] = await p.evaluate(() => {
    const d = () => $('da-hop').querySelector('.cuon-ds'); d().scrollTop = 9999; const a = d().scrollTop;
    [...d().querySelectorAll('.ly-the')].pop().querySelector('button').click(); return [a, d().scrollTop];
  });
  kiem('chọn đá ly cuối: giữ chỗ đang cuộn', a > 0 && b >= a - 2, [a, b]);
  dung('chọn đá từng ly: nút cuối tấm thấy ngay', await xem('o-da', '.cuon-ds', '.pp-hop > .nut')); await chup('da_tung_ly');

  console.log(loi ? loi + ' mục hỏng' : 'tất cả đạt');
  await br.close(); process.exit(loi ? 1 : 0);
})();
