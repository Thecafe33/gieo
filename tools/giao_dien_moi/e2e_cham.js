// Thử chạm thật trên vỏ: bán trọn một đơn, chạm khung bao ô nhập, hộp nằm giữa và không tràn màn.
// Chạy: node tools/giao_dien_moi/e2e_cham.js [file vỏ]
const { chromium } = require('playwright');
const path = require('path');
const FILE = path.resolve(process.argv[2] || path.join(__dirname, '../../Posgieo 2.0/chay_thu/thu_posgieo_moi_v35.html'));
const ngu = ms => new Promise(r => setTimeout(r, ms));
let dat = 0, hong = 0;
const kiem = (ten, ok, them) => { ok ? dat++ : hong++; console.log((ok ? 'ĐẠT ' : 'HỎNG ') + ten + (ok || them === undefined ? '' : ' — ' + JSON.stringify(them))); };

(async () => {
  const br = await chromium.launch();
  for (const [w, h] of [[360, 640], [412, 860], [800, 1280]]) {
    const c = await br.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
    const p = await c.newPage(), loi = [];
    p.on('pageerror', e => loi.push(e.message));
    await c.route(/^https?:/, r => r.abort());
    await p.goto('file://' + FILE, { waitUntil: 'load' });
    await ngu(350);
    await p.evaluate(() => { dongChao && dongChao(); });
    const nut = p.getByRole('button', { name: 'Tiếp tục' });
    if (await nut.isVisible()) { await p.locator('input:visible').first().fill('ABC123'); await nut.tap(); await ngu(300); await p.getByRole('button', { name: /vào bán hàng/ }).tap(); await ngu(500); }
    await p.evaluate(() => { dongChao && dongChao(); moCaSan(); });
    await ngu(2600);                                   // chờ thông báo tan
    const k = w + '×' + h + ': ';
    // Đo so với lớp phủ (trên màn rộng, vỏ nằm trong khung điện thoại đặt giữa).
    const hop = id => p.evaluate(id => { const n = document.querySelector('#' + id).getBoundingClientRect(), r = document.querySelector('#' + id + ' .pp-hop').getBoundingClientRect();
      return { tren: Math.round(r.top - n.top), duoi: Math.round(n.bottom - r.bottom), trong: r.top >= n.top - 1 && r.bottom <= n.bottom + 1 && r.left >= n.left && r.right <= n.right }; }, id);
    const giua = v => v.trong && Math.abs(v.tren - v.duoi) <= 2;

    await p.locator('.mon', { hasText: 'Trà sữa Gieo' }).first().tap(); await ngu(350);
    let v = await hop('o-size'); kiem(k + 'hộp chọn size nằm giữa', giua(v), v);
    await p.locator('#o-size .size2 button').first().tap(); await ngu(400);
    await p.evaluate(() => { for (const m of ['mt', 'ts', 'mt', 'ts']) { monDangChon = monOf(m); themMon('L'); } moGio(); }); await ngu(400);
    v = await hop('o-gio'); kiem(k + 'giỏ nhiều món nằm giữa, không tràn', giua(v), v);
    const cong = p.locator('#o-gio .sl-nut button').nth(1);
    const truoc = await p.evaluate(() => gio.reduce((t, l) => t + l.sl, 0));
    const b = await cong.boundingBox();
    await p.touchscreen.tap(b.x + b.width / 2, b.y - 5); await ngu(300);   // chạm lệch ra ngoài hình tròn 5px
    const sau = await p.evaluate(() => gio.reduce((t, l) => t + l.sl, 0));
    kiem(k + 'chạm mép ngoài nút + vẫn ăn', sau === truoc + 1, { truoc, sau });
    const tt = p.locator('#o-gio button', { hasText: 'Thanh toán' });
    await tt.scrollIntoViewIfNeeded(); await tt.tap(); await ngu(500);
    if (await p.locator('#o-da:not(.an)').count()) {
      v = await hop('o-da'); kiem(k + 'hộp chọn đá nằm giữa', giua(v), v);
      await p.locator('#o-da button', { hasText: 'Đá chung' }).tap(); await ngu(600);
    }
    kiem(k + 'tới màn thanh toán', await p.evaluate(() => manHienTai === 'm-tt'), await p.evaluate(() => manHienTai));
    if (await p.locator('#o-qua:not(.an)').count()) {    // đủ số ly thì màn thanh toán mở hộp chọn quà
      v = await hop('o-qua'); kiem(k + 'hộp chọn quà nằm giữa', giua(v), v);
      await p.evaluate(() => { if (!$('o-qua').classList.contains('an')) dongLop('o-qua'); }); await ngu(500);
    }
    const khung = p.locator('#sdt').locator('xpath=..');
    await khung.scrollIntoViewIfNeeded();
    const s = await khung.boundingBox();
    await p.touchscreen.tap(s.x + s.width / 2, s.y + 3); await ngu(200);
    kiem(k + 'chạm mép khung số điện thoại thì vào ô', await p.evaluate(() => document.activeElement && document.activeElement.id === 'sdt'), await p.evaluate(() => document.activeElement.tagName));
    await p.evaluate(() => document.activeElement.blur());
    await p.getByText('Tiền mặt', { exact: true }).first().tap(); await ngu(500);
    const so = await p.evaluate(() => DON.length);
    await p.getByRole('button', { name: /Xác nhận thanh toán/ }).tap(); await ngu(700);
    kiem(k + 'xác nhận tiền mặt ghi được một đơn', await p.evaluate(() => DON.length) === so + 1);
    await ngu(2200);
    kiem(k + 'quay về màn bán', await p.evaluate(() => manHienTai !== 'm-tt' && manHienTai !== 'm-tm'), await p.evaluate(() => manHienTai));
    kiem(k + 'không lỗi JavaScript', !loi.length, loi.slice(0, 2));
    await c.close();
  }
  await br.close();
  console.log(`\n${dat} đạt, ${hong} hỏng`);
  process.exit(hong ? 1 : 0);
})();
