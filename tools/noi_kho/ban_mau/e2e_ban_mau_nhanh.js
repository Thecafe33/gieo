// Thao tác nhanh ở quầy: tra thành viên bằng 4 số cuối; chọn đá từng ly có nút «N ly còn lại: Đá chung».
//   node tools/noi_kho/ban_mau/e2e_ban_mau_nhanh.js      (ANH_DIR=… để chụp màn)
'use strict';
const { chromium } = require('playwright'), moTrang = require('./mo_trang.js');
let loi = 0;
const kiem = (t, d, x) => { console.log((d ? '  ✓ ' : '  ✗ ') + t + (d ? '' : ' → ' + JSON.stringify(x === undefined ? null : x))); if (!d) loi++; };
const ngu = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const br = await chromium.launch(), c = await br.newContext({ viewport: { width: 420, height: 860 }, deviceScaleFactor: process.env.ANH_DIR ? 2 : 1 });
  await c.route(/^(https?|wss?):/, r => r.abort());
  const trang = await c.newPage();
  trang.on('pageerror', e => { console.log('pageerror', String(e.message).slice(0, 200)); loi++; });
  const { p } = await moTrang(trang);
  await p.waitForFunction(() => window.NoiKho && NoiKho.menuSanSang, null, { timeout: 30000 });
  await p.evaluate(() => { dongChao(); document.querySelectorAll('[id^=o-]:not(.an)').forEach(n => dongLop(n.id)); });
  const E = f => p.evaluate(f);
  const chu = id => p.evaluate(id => $(id).innerText.replace(/\s+/g, ' ').trim(), id);
  const go = so => p.evaluate(so => { const d = $('sdt'); d.value = so; goSdt(d); }, so);
  const goiY = () => E(() => [...document.querySelectorAll('#kh-goi .g')].map(n => n.innerText.replace(/\s+/g, ' ')));

  // ── Tra bằng 4 số cuối ──
  await E(() => {
    KHACH['0911002468'] = { ten: 'Đuôi Một', tem: 2 }; KHACH['0933112468'] = { ten: 'Đuôi Hai', tem: 5 }; KHACH['0246800000'] = { ten: 'Đầu Số', tem: 1 };
    monDangChon = monOf('ts'); themMon('M'); moMan('m-tt');
  });
  await E(async () => { for (const k of ['0911002468', '0933112468']) await NoiKho.st.collection('customers').doc(k).set({ phone: k, nickname: KHACH[k].ten, name: KHACH[k].ten, stamp_count: KHACH[k].tem, total_points: 0 }); });
  await go('246'); await ngu(300);
  kiem('3 số cuối: chưa tra, nhắc gõ đủ 4 số, không báo đỏ', (await goiY()).length === 0 && /4 số cuối/.test(await chu('kh-canh')) && !(await E(() => $('kh-canh').classList.contains('loi'))), await chu('kh-canh'));
  await go('2468'); await ngu(600);
  let g = await goiY();
  kiem('4 số cuối: hiện đúng hai khách trùng đuôi, không lẫn số trùng đầu', g.length === 2 && /Đuôi Một/.test(g[0]) && /Đuôi Hai/.test(g[1]), g);
  if (process.env.ANH_DIR) await p.screenshot({ path: process.env.ANH_DIR + '/nhanh_4_so.png' });
  await E(() => timKhach()); await ngu(400);
  kiem('bấm Enter: không tự chọn, không mời tạo mới', (await E(() => !khach)) && (await goiY()).length === 2 && !/Tạo mới/.test(await chu('kh-goi')), await chu('kh-goi'));
  await p.click('#kh-goi .g:nth-child(2)'); await ngu(900);
  kiem('chạm một dòng: chọn đúng khách, ô số điền đủ', (await E(() => khach && khach.so + ' ' + khach.ten)) === '0933112468 Đuôi Hai' && (await E(() => $('sdt').value)) === '0933112468', await E(() => khach));
  await E(() => { boKhach(true); $('sdt').value = ''; }); await go('7777'); await ngu(400);
  kiem('không ai trùng đuôi: nói rõ, không mời tạo mới', /Không có khách/.test(await chu('kh-goi')) && !/Tạo mới/.test(await chu('kh-goi')), await chu('kh-goi'));
  await go('0911002'); await ngu(600);
  g = await goiY();
  kiem('gõ từ số 0: vẫn tra theo đầu số như cũ', g.length === 1 && /Đuôi Một/.test(g[0]), g);

  // 4 số cuối bắt đầu bằng 0: 4 số chưa đủ để tra đầu số nên tra số cuối.
  await E(() => { boKhach(true); KHACH['0988000468'] = { ten: 'Đuôi Không', tem: 3 }; }); await go('0468'); await ngu(600);
  g = await goiY();
  kiem('đuôi bắt đầu bằng 0: gõ đủ 4 số vẫn ra', g.length === 1 && /Đuôi Không/.test(g[0]), g);
  await E(() => timKhach()); await ngu(300);
  kiem('đuôi bắt đầu bằng 0: bấm Enter giữ gợi ý, không rung báo thiếu số', (await goiY()).length === 1 && !(await E(() => $('kh-canh').classList.contains('loi'))), await chu('kh-canh'));
  await go('0912'); await ngu(400);
  kiem('đang gõ đầu số, không ai trùng đuôi: không hiện dòng «không có khách»', (await chu('kh-goi')) === '', await chu('kh-goi'));
  await go('09110'); await ngu(600);
  g = await goiY();
  kiem('đủ 5 số đầu: ra gợi ý theo đầu số', g.length === 1 && /Đuôi Một/.test(g[0]), g);

  // ── Đá: các ly còn lại ──
  await E(() => { $('sdt').value = ''; $('kh-goi').innerHTML = ''; boKhach(true); gio = []; monDangChon = monOf('ts'); for (let i = 0; i < 4; i++) themMon('M'); moMan('m-ban'); moDa(false); });
  await ngu(600); await E(() => document.querySelectorAll('[id^=o-]:not(.an):not(#o-da):not(#o-gio)').forEach(n => dongLop(n.id))); await ngu(400);
  await p.click('#o-da .lien'); await ngu(300);
  const nutDay = () => E(() => { const n = document.querySelector('#da-hop > button.nut'); return { chu: n.textContent, tat: n.disabled }; });
  kiem('chưa chọn ly nào: nút dưới vẫn là «Xác nhận» đang tắt', (await nutDay()).tat && /Xác nhận/.test((await nutDay()).chu), await nutDay());
  await p.click('#da-hop .ly-the:nth-child(1) .seg button:nth-child(3)'); await ngu(300);
  const n1 = await nutDay();
  kiem('đã chọn một ly: nút thành «3 ly còn lại: Đá chung»', !n1.tat && n1.chu === '3 ly còn lại: Đá chung', n1);
  if (process.env.ANH_DIR) await p.screenshot({ path: process.env.ANH_DIR + '/nhanh_da.png' });
  await p.click('#da-hop > button.nut'); await ngu(700);
  const da = await E(() => cups().map(x => x.l.ice[x.n]).join(''));
  kiem('bấm: ly đã chọn giữ nguyên, ba ly kia Đá chung, sang thẳng Thanh toán', da === 'kccc' && await E(() => $('o-da').classList.contains('an') && !$('m-tt').classList.contains('an')), da);

  console.log(loi ? loi + ' HỎNG' : 'TẤT CẢ ĐẠT');
  await br.close(); process.exit(loi ? 1 : 0);
})().catch(e => { console.log('Error', e.message.slice(0, 400)); process.exit(1); });
