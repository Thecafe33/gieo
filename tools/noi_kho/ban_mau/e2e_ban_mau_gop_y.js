// Góp ý của chủ dự án sau khi bấm thử (24/12): check-in rõ, giỏ sát đáy, không hỏi đá lại, tên khách, tách bill, thêm topping, topping bổ sung.
//   node tools/noi_kho/ban_mau/e2e_ban_mau_gop_y.js      (ANH_DIR=… để chụp màn). Tem gia hạn: ../e2e_noi_han.js.
'use strict';
const { chromium } = require('playwright'), moTrang = require('./mo_trang.js');      // KHUNG=1: chạy trong khung xem trước bị khoá
let loi = 0;
const kiem = (t, d, x) => { console.log((d ? '  ✓ ' : '  ✗ ') + t + (d ? '' : ' → ' + JSON.stringify(x === undefined ? null : x).slice(0, 900))); if (!d) loi++; };
const ngu = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const br = await chromium.launch(), trang = await br.newPage({ viewport: { width: 420, height: 860 } });
  trang.on('pageerror', e => { console.log('pageerror', String(e.stack || e.message).split('\n').slice(0, 4).join(' | ')); loi++; });
  const { p } = await moTrang(trang); await p.waitForFunction(() => window.NoiKho && NoiKho.caSanSang && NoiKho.menuSanSang, null, { timeout: 30000 });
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

  // 9 + 11 + 12. Tính riêng: ly tặng không thành lần thu, thêm topping được đúng nhóm
  await don(); await them('ts', 'M', 5); await E(() => { gio[0].ice = ['c', 'r', 'c', 'k', 'c']; veTT(); moMan('m-tt'); moQua('km'); }); await ngu(350);
  const qua = await E(() => ({ tat: document.querySelectorAll('#qua-ds .qua[disabled]').length, gia: [...document.querySelectorAll('#qua-ds .qua small')].map(x => +x.textContent.match(/([\d.]+)đ →/)[1].replace(/\./g, '')), tran: monOf('ts').M }));
  kiem('chọn ly tặng: chỉ hiện món chọn được', qua.gia.length > 0 && !qua.tat && qua.gia.every(g => g <= qua.tran), qua); await chup('ly_tang');
  await p.click('#qua-ds .qua'); await p.click('#qua-ok'); await cho(() => hien('o-da')); await ngu(350); await p.click('.da3 .rieng'); await ngu(500);
  await E(() => moTach()); await ngu(350);
  kiem('tách bill: 5 ly phải trả, ly tặng chỉ ghi chú, không chọn được', await E(() => tachDs.length === 5 && tachDs.every(c => c.gia > 0) && !document.querySelector('.tach.tang').onclick && /không phải thu tiền/.test(document.querySelector('.tach.tang').innerText)), await E(() => $('tach-ds').innerText)); await chup('tach');
  await E(() => { [0, 1].forEach(i => { tachChon[tachDs[i].id] = true; }); traTach('cash'); }); await ngu(300);
  await E(() => { tachDs.slice(2).forEach(c => { tachChon[c.id] = true; }); traTach('bank'); ckTay(); const o = $('ck-pin'); if (o) o.value = '1111'; ckXacNhan(); });
  kiem('thu xong 5 ly là xong bill, không đòi thu 0đ', await cho(() => E(() => DON[0].method === 'TÍNH RIÊNG' && !!NoiKho.billCua(DON[0].id))));
  const may = () => E(() => { const S = FB_MAU.xem(), v = Object.values(S.rt.orders_gieogieo).flatMap(Object.values).flatMap(Object.values).flatMap(Object.values); const mang = x => !x || typeof x !== 'object' ? x : Object.keys(x).every((k, i) => k === String(i)) ? Object.values(x).map(mang) : Object.fromEntries(Object.entries(x).map(([k, y]) => [k, mang(y)])); return mang(v.filter(o => o.method === 'TÍNH RIÊNG').pop() || null); });
  await cho(async () => !!await may()); let o = await may();
  kiem('máy chủ: hai lần thu, không lần nào 0đ, đủ 6 ly trong đơn', o.splitGroups.length === 2 && o.splitGroups.every(g => g.total > 0) && o.splitGroups.reduce((a, g) => a + g.total, 0) === o.total && o.itemsArray.reduce((a, x) => a + x.qty, 0) === 6, o);
  const lyThu = o.itemsArray.flatMap(x => Array(x.qty).fill(x.ice)), nhom = o.splitGroups.map(g => g.items.map(x => lyThu[x.seq - 1]));
  kiem('từng ly của nhóm khớp đúng ly trên tem, kể cả đá', JSON.stringify(nhom) === JSON.stringify([['chung', 'rieng'], ['chung', 'khong', 'chung']]), [nhom, o.splitGroups, lyThu]);
  await E(() => { dongXong(); moDe(DON[0].id); }); await ngu(400);
  kiem('bill: ly tặng nằm riêng, không ghi cách thu', await E(() => { const t = document.querySelector('.nhom-b.tang'); return getComputedStyle(t).borderTopColor === 'rgb(207, 214, 223)' && document.querySelectorAll('.nhom-b').length === 3 && /Ly tặng · 1 món/.test(t.innerText) && !/Chuyển khoản|Tiền mặt/.test(t.innerText); }), await E(() => $('de-noi').innerText));
  await p.click('#m-de .addon-o .nut'); await ngu(350);
  kiem('đơn tính riêng: thêm topping được, ghi rõ ly thuộc nhóm nào', await E(() => { const x = [...document.querySelectorAll('#addon-hop .ly-ds')].map(e => e.innerText); return x.length === 6 && x.filter(t => /Nhóm 1 · Tiền mặt/.test(t)).length === 2 && x.filter(t => /Nhóm 2 · Chuyển khoản/.test(t)).length === 3 && x.filter(t => /Ly tặng/.test(t)).length === 1; }), await E(() => $('addon-hop').innerText)); await chup('rieng_chon_ly');
  const s2 = o.splitGroups[1].items[1].seq; await E(n => { AD.ly = n - 1; }, s2); await thu([[0, 1]], 'TIỀN MẶT');
  await cho(async () => Object.keys((await may()).addons || {}).length === 1); const o2 = await may();
  kiem('topping nằm đúng dưới ly thứ 2 của nhóm chuyển khoản', await E(() => { const g = document.querySelectorAll('.nhom-b'); return g[1].querySelectorAll('.mon-b')[1].nextElementSibling.classList.contains('bs-nhom') && document.querySelectorAll('#de-noi .bs-l').length === 1; }), await E(() => $('de-noi').innerText)); await chup('rieng_bo_sung');
  kiem('tiền: tổng tăng đúng, hai lần thu cũ giữ nguyên', o2.total === o.total + 5000 && JSON.stringify(o2.splitGroups) === JSON.stringify(o.splitGroups) && o2.itemsArray.reduce((a, x) => a + x.qty, 0) === 6, o2);
const nguon = require('fs').readFileSync(require('path').join(__dirname, '../../../Posgieo 2.0/noi/pos_ca_goc.v1.js'), 'utf8');       // đúng hai hàm kết ca đang dùng
  const lay = t => { const i = nguon.indexOf('function ' + t + '('); return nguon.slice(i, nguon.indexOf('\n}', i) + 2); };
  const dt = new Function('o', lay('orderCashAmountPOS') + lay('orderBankAmountPOS') + 'return [orderCashAmountPOS(o), orderBankAmountPOS(o)]')(o2);
  kiem('kết ca: tiền mặt = nhóm tiền mặt + topping, chuyển khoản giữ nguyên', dt[0] === 65000 && dt[1] === 90000, dt);

  // 13. Thông báo không che nút sidebar · 14. Sidebar vẽ sẵn ngoài mép, chạm là trượt
  await don(); await ngu(2200);
  const tb = () => E(() => { const m = document.querySelector('.p-menu').getBoundingClientRect(), t = $('toast').getBoundingClientRect(), d = $('dt').getBoundingClientRect(); return { hien: !$('toast').classList.contains('an'), cach: t.left - m.right, phai: d.right - t.right, trai: t.left - d.left }; });
  await E(() => toast('Giỏ hàng trống!')); await ngu(450); const t1 = await tb(); await chup('thong_bao');
  kiem('thông báo ở màn bán: chừa nút sidebar, vẫn rộng tới mép phải', t1.hien && t1.cach >= 6 && t1.cach <= 12 && Math.abs(t1.phai - 20) < 2, t1);
  await ngu(2200); await E(() => { moMan('m-ca'); toast('Đã lưu'); }); await ngu(450); const t2 = await tb(); kiem('màn khác: thông báo rộng như cũ', t2.hien && Math.abs(t2.trai - 20) < 2, t2);
  await E(() => moMan('m-ban')); await ngu(900);
  const sb = () => E(() => { const d = $('dt').getBoundingClientRect(), r = document.querySelector('.sdb').getBoundingClientRect(), x = document.elementFromPoint(d.left + 120, d.top + 400); return { trai: Math.round(r.left - d.left), rong: Math.round(r.width), trung: !!(x && x.closest('#o-sdb')), dung: $('o-sdb').inert }; });
  const s0 = await sb(); kiem('sidebar đóng: nằm chờ ngoài màn, không chặn chạm', s0.rong > 200 && s0.trai <= -s0.rong && !s0.trung && s0.dung, s0);
  await E(() => { window.__muc = document.querySelector('.sdi'); });
  const cc = await trang.context().newCDPSession(trang), cham = (type, x) => cc.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: 38 }] });
  await cham('touchStart', 43); await ngu(120); kiem('ngón tay vừa chạm, chưa nhấc: sidebar đã mở', await E(() => !$('o-sdb').classList.contains('an'))); await cham('touchEnd'); await ngu(450); const sm = await sb(); await chup('sidebar');
  kiem('chạm: trượt vào đủ, dùng lại danh sách đã vẽ', sm.trai === 10 && sm.trung && !sm.dung && await E(() => document.querySelector('.sdi') === window.__muc && document.querySelectorAll('.sdi').length === 10), sm);
  kiem('nhấc tay không làm đóng lại', (await sb()).trai === 10); await E(() => document.querySelector('.nen-sdb').click()); await ngu(500); kiem('chạm nền: đóng lại', await sb().then(x => x.trai <= -x.rong && !x.trung));
  await p.click('.p-menu'); await ngu(400); await E(() => [...document.querySelectorAll('.sdi')].find(x => /Ca làm việc/.test(x.innerText)).click()); await ngu(700);
  kiem('chọn mục: sang màn đó, sidebar tự đóng', await E(() => !$('m-ca').classList.contains('an')) && !(await sb()).trung); await E(() => moMan('m-ban')); await ngu(400);

  // 10. Một kiểu ô chọn; vuốt được trong Kho
  await E(() => kho.home()); await cho(() => E(() => { try { return !!$('warehouse').contentWindow.khoSanSang; } catch (e) { return false; } })); await E(() => $('warehouse').contentWindow.khoSanSang); await E(() => $('warehouse').contentWindow.openWasteScreen()); await ngu(900);
  const kieu = await E(() => { const d = $('warehouse').contentDocument; return [...d.querySelectorAll('.chon-nut')].filter(x => x.offsetParent).map(b => { const w = b.parentElement, c = getComputedStyle(w), a = getComputedStyle(w, '::after'); return { v: c.borderTopWidth, m: a.display === 'none' || a.content === 'none', r: getComputedStyle(b).borderRadius, h: Math.round(b.getBoundingClientRect().height) }; }); });
  kiem('ô chọn trong Kho: một viền, một mũi tên, cùng một kiểu', kieu.length > 0 && kieu.every(k => k.v === '0px' && k.m && k.r === kieu[0].r && k.h === kieu[0].h), kieu); await chup('o_chon');
  const c = await trang.context().newCDPSession(trang), T = (type, y) => c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 200, y }] });
  await E(() => $('warehouse').contentWindow.openStockCountScreen()); await ngu(900); await T('touchStart', 700); for (let y = 680; y > 300; y -= 20) { await T('touchMove', y); await ngu(16); } await T('touchEnd'); await ngu(400);
  kiem('vuốt tay trong tab con của Kho: cuộn được', await E(() => { const w = $('warehouse'), r = w.shadowRoot; return (r ? r.lastElementChild : w.contentDocument.scrollingElement).scrollTop > 100; }));
  await br.close();
  console.log(loi ? 'HỎNG ' + loi : 'ĐẠT'); process.exit(loi ? 1 : 0);
})().catch(e => { console.error('LỖI', e); process.exit(1); });
