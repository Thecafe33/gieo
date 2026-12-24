// Góp ý của chủ dự án sau khi bấm thử (24/12): check-in rõ, giỏ sát đáy, không hỏi đá lại, tên khách, tách bill, thêm topping, topping bổ sung.
//   node tools/noi_kho/ban_mau/e2e_ban_mau_gop_y.js      (ANH_DIR=… để chụp màn). Tem gia hạn: ../e2e_noi_han.js.
'use strict';
const path = require('path'), { chromium } = require('playwright');
const F = 'file://' + encodeURI(path.join(__dirname, '../../../Posgieo 2.0/chay_thu/quay_moi_dung_thu.html'));
let loi = 0;
const kiem = (t, d, x) => { console.log((d ? '  ✓ ' : '  ✗ ') + t + (d ? '' : ' → ' + JSON.stringify(x === undefined ? null : x).slice(0, 900))); if (!d) loi++; };
const ngu = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const br = await chromium.launch(), p = await br.newPage({ viewport: { width: 420, height: 860 } });
  p.on('pageerror', e => { console.log('pageerror', String(e.stack || e.message).split('\n').slice(0, 4).join(' | ')); loi++; });
  await p.goto(F); await p.waitForFunction(() => window.NoiKho && NoiKho.caSanSang && NoiKho.menuSanSang, null, { timeout: 30000 });
  const chup = async t => { if (process.env.ANH_DIR) { await p.evaluate(() => $('toast').classList.add('an')); await ngu(500); await p.screenshot({ path: process.env.ANH_DIR + '/gy_' + t + '.png' }); } };
  const E = (f, a) => p.evaluate(f, a), hien = id => E(id => !$(id).classList.contains('an') && !$(id).classList.contains('dang-dong'), id);
  const cho = async (f, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await ngu(80); } return false; };
  const da = () => E(() => gio.map(l => [l.id + l.size, l.sl, l.ice.join('')].join(':')).join(' '));
  const them = (id, size, n = 1) => E(([id, size, n]) => { for (let i = 0; i < n; i++) { monDangChon = monOf(id); themMon(size); } }, [id, size, n]);
  const don = async () => { await E(() => { donMoi(); moMan('m-ban'); }); await ngu(350); };

  // 1. Check-in
  await E(async () => { const h = new Date(Date.now() + 5 * 864e5).toISOString();                 // hàng quá hạn đã có bài riêng
    await NoiKho.st.collection('stock_containers_gieogieo').doc('NL163').update({ expiresAt: h }); for (const id of ['LO205', 'LO209']) await NoiKho.st.collection('prep_batches_gieogieo').doc(id).update(id === 'LO205' ? { status: 'finished' } : { expiresAt: h }); });
  await E(() => { dongChao(); moCa(); }); await p.fill('#cin-pin', '1111'); await p.click('#m-ca button:has-text("Check-in")');
  kiem('check-in: ô PIN thành thẻ xanh có dấu tích và tên', await cho(() => E(() => $('cin-o').classList.contains('xong') && /Lan đã check-in/.test($('cin-o').innerText) && !!$('cin-o').querySelector('.cin-bao svg')))); await chup('check_in');
  await p.click('#m-ca button:has-text("Check-in")');
  kiem('bấm Check-in lần nữa khi thẻ còn hiện: chỉ mở lại ô nhập, không báo lỗi', await E(() => !$('cin-o').classList.contains('xong') && document.activeElement.id === 'cin-pin' && !$('cin-loi').textContent));
  await p.fill('#cin-pin', '2222'); await p.click('#m-ca button:has-text("Check-in")'); await cho(() => E(() => /Minh đã check-in/.test($('cin-o').innerText)));
  await p.click('.cin-bao'); await p.fill('#cin-pin', '2222'); await p.click('#m-ca button:has-text("Check-out")');
  kiem('check-out cũng báo ngay ô PIN', await cho(() => E(() => !!$('cin-o') && $('cin-o').classList.contains('ra') && /Minh đã check-out/.test($('cin-o').innerText))), await E(() => [$('ca-cuon').innerText, $('toast').innerText, $('cin-loi') && $('cin-loi').textContent]));
  await E(() => { CA.tt = 'mo'; CA.buoc = 5; VIEC.dau = []; });

  // 3 + 4. Giỏ sát đáy, đá
  await don(); await them('ts', 'M', 3); await E(() => moGio()); await ngu(500);
  const day = id => E(id => { const h = document.querySelector('#' + id + '>.pp-hop').getBoundingClientRect(), d = $(id).getBoundingClientRect(); return Math.abs(h.bottom - d.bottom) < 1.5 && Math.abs(h.width - d.width) < 1.5; }, id);
  kiem('giỏ hàng nằm sát đáy', await day('o-gio')); await chup('gio');
  await E(() => moTp(gio[0].k)); await ngu(400); kiem('«Cho mấy ly?» sát đáy', await day('o-soly'));
  await E(() => { dongLop('o-soly'); moTpChon(gio[0].k, 3); }); await ngu(400); kiem('chọn topping sát đáy', await day('o-tp')); await E(() => dongLop('o-tp')); await ngu(300);
  await p.click('#gio-ok'); await ngu(450); kiem('hỏi đá sát đáy, hỏi cả 3 ly', await day('o-da') && /3 ly nước/.test(await E(() => $('da-hop').innerText)));
  await E(() => moLop('o-hoi')); await ngu(400); kiem('hộp hỏi / báo vẫn ở giữa màn', await E(() => { const h = document.querySelector('#o-hoi>.pp-hop').getBoundingClientRect(), d = $('o-hoi').getBoundingClientRect(); return Math.abs((h.top + h.bottom) / 2 - (d.top + d.bottom) / 2) < 3; })); await E(() => dongLop('o-hoi'));
  await p.click('.da3 .rieng'); await cho(() => hien('m-tt')); kiem('chọn đá riêng: cả 3 ly', await da() === 'tsM:3:rrr', await da());
  await E(() => veBan()); await ngu(350); await E(() => moGio()); await p.click('#gio-ok'); await ngu(500);
  kiem('quay ra rồi vào lại, giỏ không đổi: vào thẳng Thanh toán', await hien('m-tt') && !await hien('o-da'));
  await E(() => veBan()); await ngu(350); await them('ts', 'M'); await them('cf', 'L').catch(() => {}); const la = await E(() => { const m = MENU.find(m => m.id !== 'ts' && !m.tuChon); if (!gio.some(l => l.id !== 'ts')) { monDangChon = m; themMon('L'); } return m.id; });
  await E(() => moGio()); await p.click('#gio-ok'); await ngu(450);
  kiem('thêm 2 ly: chỉ hỏi 2 ly mới, nói rõ là ly nào', await E(() => daDs.length === 2 && /Ly mới thêm/.test($('da-hop').innerText) && /các ly trước giữ nguyên/.test($('da-hop').innerText)), await E(() => $('da-hop').innerText)); await chup('da_moi');
  await p.click('#o-da .lien'); kiem('«Chọn từng ly»: cũng chỉ 2 ly mới', await E(() => document.querySelectorAll('#da-hop .ly-the').length) === 2); await E(() => { daTungLy = false; veDa(); });
  await p.click('.da3 .khong'); await ngu(450); const d1 = await da();
  kiem('ly cũ giữ đá riêng, ly mới không đá', /^tsM:4:rrrk /.test(d1) && /L:1:k$/.test(d1), d1);
  await E(() => ['o-qua', 'o-free1'].forEach(dongLop)); await ngu(500); await E(() => dongLop('o-qua'));
  await E(() => doiSl(gio[1].k, 1)); await E(() => doiSl(gio[1].k, -1)); kiem('thêm rồi bớt lại đúng ly đó: đá không mất', /L:1:k$/.test(await da()), await da());
  await E(() => doiSl(gio[0].k, -1)); kiem('bớt ly ở dòng lẫn hai loại đá: hỏi lại riêng dòng đó', /^tsM:3: /.test(await da()) && /L:1:k$/.test(await da()), await da());
  await E(() => { gio[0].ice = ['c', 'c', 'c']; doiSl(gio[0].k, -1); }); kiem('bớt ly ở dòng một loại đá: giữ nguyên', /^tsM:2:cc /.test(await da()), await da());
  await E(() => { veTT(); moMan('m-tt'); moDa(true); }); await ngu(350); await p.click('.da3 .chung'); await ngu(400); kiem('«Sửa đá»: vẫn sửa được cả đơn', /^tsM:2:cc .*:1:c$/.test(await da()), await da());

  // Ly tặng thêm ở màn Thanh toán: hỏi đá riêng ly đó
  await don(); await them('ts', 'M', 5); await E(() => { gio[0].ice = Array(5).fill('r'); veTT(); moMan('m-tt'); moQua('km'); }); await ngu(350);
  await p.click('#qua-ds .qua:not([disabled])'); await p.click('#qua-ok');
  kiem('ly tặng: hỏi đá đúng 1 ly tặng', await cho(() => hien('o-da')) && await E(() => daDs.length === 1 && daDs[0].l.tang === 'km')); await ngu(350); await p.click('.da3 .khong'); await ngu(400);
  kiem('ly tặng có đá riêng của nó, ở lại Thanh toán', /:5:rrrrr .*:1:k$/.test(await da()) && await hien('m-tt') && !await hien('o-gio'), await da());

  // 5 + 6. Tên khách, tách bill
  await don(); await them('ts', 'M'); await E(() => { gio[0].ice = ['c']; veTT(); moMan('m-tt'); $('sdt').value = '09111'; goSdt($('sdt')); }); await ngu(300);
  const co = s => E(s => parseFloat(getComputedStyle(document.querySelector(s)).fontSize), s);
  kiem('gợi ý khách: tên đứng trước, to hơn số', await E(() => document.querySelector('.kh-goi .chu').firstElementChild.textContent === 'Minh Anh') && await co('.kh-goi .ten-kh') > await co('.kh-goi .g small'));
  await E(() => { $('sdt').value = '0911111111'; goSdt($('sdt')); }); await cho(() => E(() => !!khach)); await ngu(300); await E(() => ['o-free1', 'o-free2'].forEach(dongLop));
  kiem('tên khách to gần gấp đôi dòng số điện thoại', await co('.kh-co .ten-kh') >= 24 && await co('.kh-co small') <= 14.5); await chup('khach');
  await E(() => moTach()); kiem('một ly: «Tách bill» mờ, bấm không vào', await E(() => $('muc-tach').classList.contains('khoa') && $('tach-chu').textContent === 'Cần từ 2 ly trở lên' && $('m-tach').classList.contains('an')));
  await E(() => { gio[0].freeXong = true; gio.push({ ...gio[0], k: 'x9', ice: ['c'], tops: [] }); veTT(); moTach(); }); kiem('hai ly: tách được', await E(() => !$('muc-tach').classList.contains('khoa') && tachDs.length === 2 && !$('m-tach').classList.contains('an')));

  // 7 + 8. Thêm topping sau bill
  const ban = async ds => { await don(); for (const [id, s, n] of ds) await them(id, s, n); await E(async () => { gio.forEach(l => { l.ice = Array(l.sl).fill('c'); }); await xongDon('Tiền mặt', 0); }); await cho(() => E(() => NoiKho.billCua(DON[0].id))); await E(() => { dongXong(); moDe(DON[0].id); }); await ngu(300); };
  const thu = async (tops, ht) => { await E(([tops, ht]) => { tops.forEach(([i, n]) => { AD.tops[TOP[i].id] = n; }); AD.buoc = 3; AD.ht = ht; AD.dua = 50000; veAddon(); return xongAddon(); }, [tops, ht]); await ngu(700); };
  await ban([['ts', 'M', 1]]); await p.click('#m-de .addon-o .nut'); await ngu(350);
  kiem('bill một ly: vào thẳng chọn topping, không hỏi ly nào', await E(() => AD.buoc === 2 && AD.ly === 0 && !/Ly 1\/1|chọn ly/.test($('addon-hop').innerText) && !$('addon-hop').querySelector('.lui')), await E(() => $('addon-hop').innerText)); await chup('them_topping');
  await thu([[0, 1]], 'TIỀN MẶT');
  const mau = await E(() => { const b = document.querySelector('#de-noi .co-bs+.bs-nhom .bs-l'), c = b && getComputedStyle(b).color; return { chu: b && b.innerText, c, he: getComputedStyle(document.documentElement).getPropertyValue('--c') }; });
  kiem('topping bổ sung nằm ngay dưới món, màu riêng, đủ tiền và cách thu', /\+ Trân châu đen[\s\S]*\+5\.000đ[\s\S]*Tiền mặt/.test(mau.chu || '') && mau.c === 'rgb(157, 23, 77)' && !await E(() => /Đã bổ sung sau khi/.test($('de-noi').innerText)), mau); await chup('bill_mot_ly');
  await ban([['ts', 'M', 2], [la, 'L', 1]]); await p.click('#m-de .addon-o .nut'); await ngu(350);
  kiem('bill ba ly: vẫn hỏi ly nào', await E(() => AD.buoc === 1 && document.querySelectorAll('#addon-hop .ly-ds').length === 3));
  await E(() => { AD.ly = 1; }); await thu([[0, 1], [1, 2]], 'CHUYỂN KHOẢN'); await E(() => moAddon()); await E(() => { AD.ly = 2; }); await thu([[2, 1]], 'TIỀN MẶT');
  const nh = await E(() => [...document.querySelectorAll('#de-noi .mon-b')].map(m => m.nextElementSibling && m.nextElementSibling.classList.contains('bs-nhom') ? m.nextElementSibling.innerText.replace(/\s+/g, ' ') : ''));
  kiem('bổ sung ly 2, ly 3 nằm đúng dưới ly đó, không lẫn sang ly 1', nh.length === 3 && !nh[0] && /Trân châu trắng ×2/.test(nh[1]) && /Chuyển khoản/.test(nh[1]) && /Kem cheese/.test(nh[2]) && /Tiền mặt/.test(nh[2]), nh); await chup('bill_ba_ly');
  await br.close();
  console.log(loi ? 'HỎNG ' + loi : 'ĐẠT'); process.exit(loi ? 1 : 0);
})().catch(e => { console.error('LỖI', e); process.exit(1); });
