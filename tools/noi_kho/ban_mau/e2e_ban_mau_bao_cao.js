// Báo cáo trải nghiệm 25/12: nhắc ngày chưa đóng, hộp «Đã ghi», hỏi lại chi phí trùng, dấu «chưa in tem», trách nhiệm không NaN,
// nhận bàn giao phải khác người đóng, gia hạn lần hai và phí sàn cần mã quản lý, topping tặng hết lô.
//   node tools/noi_kho/ban_mau/e2e_ban_mau_bao_cao.js      (ANH_DIR=… để chụp màn; KHUNG=1: khung xem trước)
'use strict';
const { chromium } = require('playwright'), moTrang = require('./mo_trang.js');
let loi = 0;
const kiem = (t, d, x) => { console.log((d ? '  ✓ ' : '  ✗ ') + t + (d ? '' : ' → ' + JSON.stringify(x === undefined ? null : x).slice(0, 900))); if (!d) loi++; };
const ngu = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const br = await chromium.launch(), trang = await br.newPage({ viewport: { width: 420, height: 860 }, deviceScaleFactor: process.env.ANH_DIR ? 2 : 1 });
  trang.on('pageerror', e => { console.log('pageerror', String(e.stack || e.message).split('\n').slice(0, 4).join(' | ')); loi++; });
  trang.setDefaultTimeout(8000);
  const { p, kho: khoFrame } = await moTrang(trang);
  const vao = async () => { await p.waitForFunction(() => window.NoiKho && NoiKho.caSanSang && NoiKho.menuSanSang && NoiKho.in, null, { timeout: 30000 }); await p.evaluate(() => dongChao()); };
  await vao();
  const E = (f, a) => p.evaluate(f, a), hien = id => E(id => !$(id).classList.contains('an') && !$(id).classList.contains('dang-dong'), id);
  const cho = async (f, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await ngu(80); } return false; };
  const S = f => p.evaluate(f => new Function('S', 'return ' + f)(FB_MAU.xem()), f);
  const chu = () => E(() => $('ca-cuon').innerText), toi = (re, ms) => cho(async () => re.test(await chu()), ms);
  const chup = async t => { if (process.env.ANH_DIR) { await E(() => $('toast').classList.add('an')); await ngu(500); await trang.screenshot({ path: process.env.ANH_DIR + '/bc_' + t + '.png' }); } };
  const pin = async v => { await p.waitForFunction(() => !$('o-pin').classList.contains('an')); await ngu(150); await E(v => { $('pin-nhap').value = v; xacPin(); }, v); await ngu(300); };
  const ghi = (c, id, d) => E(([c, id, d]) => NoiKho.st.collection(c).doc(id).set(d, { merge: true }), [c, id, d]);
  const HOM = await E(() => khoaNgay(Date.now())), lui = n => { const d = new Date(HOM + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };

  // ── Ngày chưa đóng ──
  for (const [n, st] of [[1, null], [2, 'handed_over'], [3, 'closed'], [9, null]]) { await ghi('daily_openings_gieogieo', lui(n), { businessDate: lui(n), staff: 'Lan', openingCash: 500000 }); if (st) await ghi('daily_closings_gieogieo', lui(n), { status: st, retainedAmount: 500000 }); else await E(k => NoiKho.st.collection('daily_closings_gieogieo').doc(k).delete(), lui(n)); }
  await E(() => moCa());
  kiem('nhắc đúng 2 ngày chưa đóng (đã đóng / quá 7 ngày thì không nhắc)', await cho(() => E(() => !!$('ca-treo') && /Còn 2 ngày chưa đóng/.test($('ca-treo').innerText))) && await E(([a, b]) => { const t = $('ca-treo').innerText; return t.includes(a + ' · chưa kết ca') && t.includes(b + ' · đã bàn giao'); },
    [1, 2].map(n => lui(n).slice(8) + '/' + lui(n).slice(5, 7))), await E(() => ($('ca-treo') || {}).innerText)); await chup('ngay_treo');

  // Vào ca: Lan và Minh; ca đã mở sẵn, bỏ qua các bước đầu ca (đã có bài riêng).
  for (const m of ['1111', '2222']) { await E(m => { $('cin-pin').value = m; checkIn(); }, m); await cho(() => E(m => CIN.some(c => c.ten === { 1111: 'Lan', 2222: 'Minh' }[m]), m)); await ngu(250); }
  const ma = await S("Object.entries(S.fs.employees_gieogieo).map(([id,e])=>[e.pin,id,e.fullName])"), nv = m => ma.find(x => x[0] === m);

  // ── Chi phí: hộp «Đã ghi», ghi trùng thì hỏi ──
  const chiPhi = async (dm, t, gc = '') => { await E(([dm, t, gc]) => { cpDm = dm; moCp(); $('cp-tien').value = t; $('cp-gc').value = gc; $('cp-pin').value = '1111'; ghiChiPhi(); }, [dm, t, gc]); };
  const soChi = () => S("Object.values(S.fs.expenses_gieogieo||{}).filter(e=>e.source==='pos'&&e.amount===43000).length");
  await chiPhi('Nước đá', '43', 'Mua ở tiệm A');
  kiem('ghi chi phí: hộp «Đã ghi» nói rõ khoản nào, ai ghi; đứng yên quá 2 giây', await cho(() => hien('o-ghi')) && (await ngu(2200), await hien('o-ghi')) && /Đã ghi chi phí[\s\S]*Nước đá[\s\S]*43\.000[\s\S]*tiệm A[\s\S]*Lan[\s\S]*Chờ Quản lý duyệt/.test(await E(() => $('o-ghi').innerText)), await E(() => $('o-ghi').innerText)); await chup('da_ghi_chi');
  await p.click('#ghi-ok'); await ngu(350);
  await chiPhi('Nước đá', '43');
  kiem('ghi lại khoản y hệt: hỏi trước, chưa ghi', await cho(() => hien('o-xn')) && /đã ghi Nước đá 43\.000/.test(await E(() => $('o-xn').innerText)) && await soChi() === 1, [await E(() => $('o-xn').innerText), await soChi()]); await chup('chi_trung');
  await p.click('#xn-khong'); await ngu(500); kiem('«Quay lại»: không ghi thêm, số vừa gõ còn nguyên', await soChi() === 1 && /43/.test(await E(() => $('cp-tien').value)));
  await E(() => { ghiChiPhi(); }); await cho(() => hien('o-xn')); await p.click('#xn-co'); kiem('«Ghi thêm»: ghi khoản thứ hai', await cho(async () => await soChi() === 2)); await cho(() => hien('o-ghi')); await p.click('#ghi-ok'); await ngu(350);
  await chiPhi('Ống hút', '43'); kiem('khác danh mục: không hỏi', await cho(() => hien('o-ghi')) && !await hien('o-xn')); await p.click('#ghi-ok'); await ngu(350);

  // ── Thiếu lý do: chữ đỏ ngay dưới ô ──
  await E(() => { VIEC.dau = [{ id: 'v1', ten: 'Kiểm tủ lạnh' }]; moCa(); }); await ngu(400);
  await E(() => { VIEC.dau = [{ id: 'v1', ten: 'Kiểm tủ lạnh' }]; moBoViec('v1'); boViec(); }); await ngu(2000);
  kiem('bỏ qua việc không ghi lý do: chữ đỏ dưới ô, còn nguyên sau 2 giây', await E(() => $('bo-o').nextElementSibling.textContent === 'Phải ghi lý do') && await hien('o-boviec')); await chup('thieu_ly_do');
  await p.fill('#bo-ly', 'x'); kiem('gõ vào thì hết chữ đỏ', await E(() => !$('bo-o').nextElementSibling.textContent)); await E(() => dongLop('o-boviec')); await ngu(300);

  // ── Trách nhiệm của tôi ──
  await ghi('duty_cases_gieogieo', 'VU1', { type: 'btp', prepId: 'tcden', prepName: 'Trân châu đen', unit: 'g', variance: -210, value: 17000, status: 'auto', businessDate: lui(1), allocations: [{ employeeId: nv('1111')[1], employeeName: 'Lan', share: 1, value: 17000 }] });
  await E(() => { moCa(); caTrachNhiem(); }); await pin('1111');
  kiem('trách nhiệm: thiếu số lượng / cơ sở vẫn không ra NaN, ngày kiểu Việt', await toi(/Trân châu đen/) && !/NaN|undefined/.test(await chu()) && /17\.000/.test(await chu()) && /chưa ghi/.test(await chu()) && (await chu()).includes(lui(1).split('-').reverse().join('/')), await chu()); await chup('trach_nhiem');

  // ── Bán qua App: chưa bật ở Quản lý thì quầy không hiện, không chỉnh được ──
  kiem('quầy không có «Bán qua App» và phí sàn', await E(() => { veBan(); veSdb(); return $('muc-app').classList.contains('an') && !window.moPhiApp && !document.body.innerText.includes('Phí bán qua App'); }));

  // ── Gia hạn: lần đầu tự làm, lần hai cần mã quản lý ──
  const loPud = () => S("S.fs.prep_batches_gieogieo.LO209"), dan = async () => { await cho(() => hien('o-dan')); await p.click('#dan-in'); await p.waitForFunction(() => !$('dan-xong').disabled); await p.click('#dan-xong'); await ngu(400); };
  const conDung = async () => { await E(() => manHan()); await toi(/Kiểm hạn dùng/); await E(() => { const t = [...document.querySelectorAll('#ca-cuon .the')].find(x => x.innerText.includes('Pudding')); t.querySelector('[data-giu]').click(); }); await ngu(400); };
  await conDung(); await pin('1111');
  kiem('gia hạn lần đầu: nhân viên tự làm', await cho(async () => ((await loPud()).expiryExtensions || []).length === 1), await loPud()); await dan();
  await ghi('prep_batches_gieogieo', 'LO209', { expiresAt: new Date(await E(() => Date.now()) - 3600000).toISOString() });
  await E(() => manHan()); await toi(/Pudding/);
  kiem('lần sau: thẻ báo trước đã gia hạn 1 lần', /Đã gia hạn 1 lần — gia hạn nữa phải có mã quản lý/.test(await chu()), await chu()); await chup('gia_han_2');
  await conDung(); await pin('1111'); await cho(() => E(() => !$('o-pin').classList.contains('an') && /Gia hạn lần 2/.test($('pin-tieu').textContent)));
  await pin('2222'); kiem('lần hai: PIN nhân viên không qua', (await loPud()).expiryExtensions.length === 1 && await hien('o-pin'));
  await pin('3337'); kiem('lần hai: mã quản lý thì gia hạn, ghi dấu', await cho(async () => (await loPud()).expiryExtensions.length === 2) && /_ql$/.test((await loPud()).expiryExtensions[1].source), (await loPud()).expiryExtensions); await dan();

  // ── Topping tặng hết lô ──
  const tp = await E(() => ({ tp: TANG_TP.tp.slice(), ct: Object.fromEntries(TANG_TP.tp.map(id => [id, ((NoiKho.du.topping[id] || {}).batchInputs || []).map(x => x.prepId)])) }));
  const cb = tp.ct[tp.tp[0]][0];
  await E(cb => Promise.all(Object.keys(NoiKho.du.dangMo[cb] || {}).map(k => NoiKho.db.ref('active_units_gieogieo/' + cb + '/' + k).update({ unitBase: 0 }))), cb); await ngu(400);
  const dong = await E(() => { gio.length = 0; monDangChon = monOf(TANG_TP.mon[0] || MENU[0].id); themMon('M'); freeDs = [gio[0].k]; moFree2(gio[0].k); return [...document.querySelectorAll('#free2-ds .tp-chon')].map(x => x.innerText.replace(/\s+/g, ' ')); });
  kiem('topping hết lô: ghi «hết lô», xuống cuối; món còn lô không bị ghi', tp.tp.length > 1 && /hết lô/.test(dong.at(-1)) && !/hết lô/.test(dong[0]), [tp, dong]); await chup('het_lo');
  await E(() => [...document.querySelectorAll('#free2-ds .tp-chon')].at(-1).click()); kiem('vẫn chọn được', await E(id => freeTam === id && !$('free2-ok').disabled, tp.tp[0]) || await E(() => !!freeTam && !$('free2-ok').disabled)); await E(() => { dongLop('o-free2'); donMoi(); }); await ngu(300);

  // ── Tem chưa in ──
  const ban = async () => { await E(() => { donMoi(); CA.tt = 'mo'; CA.buoc = 5; moMan('m-ban'); monDangChon = monOf('ts'); themMon('M'); themMon('L'); xongDon('Tiền mặt', 0); }); await ngu(300); };
  await E(() => { window.__gui = AndroidPrinter.printRawBytes; AndroidPrinter.printRawBytes = () => false; }); await ban();
  const nhan = () => E(() => { moMan('m-hi'); veHi(); return document.querySelector('#hi-ds .hd').innerText; });
  kiem('máy in tem không nhận: đơn mang dấu «CHƯA IN 2 TEM»', await cho(async () => /CHƯA IN 2 TEM/.test(await nhan()), 40000), await nhan()); await chup('chua_in');
  await E(() => { AndroidPrinter.printRawBytes = window.__gui; });
  const inLai = async ds => { await E(ds => { moDe(DON[0].id); moInTem(); const ly = lyCuaDon(DON[0]); ly.forEach((c, i) => { temChon[c.k] = ds.includes(i); }); inTemDaChon(); }, ds); };
  await inLai([0]); kiem('in lại 1 tem: còn 1', await cho(async () => /CHƯA IN 1 TEM/.test(await nhan()), 20000), await nhan());
  await p.reload(); await vao(); kiem('tải lại app: dấu vẫn còn', await cho(async () => /CHƯA IN 1 TEM/.test(await nhan()), 8000), await nhan());
  await inLai([1]); kiem('in nốt: hết dấu', await cho(async () => !/CHƯA IN/.test(await nhan()), 20000), await nhan());
  await ban(); await ngu(6000); kiem('in bình thường: không có dấu', !/CHƯA IN/.test(await nhan()), await nhan());

  // ── Đổ ly: hộp «Đã ghi», lý do lưu bằng chữ ──
  await E(() => { donMoi(); moKhoMan('openWasteScreen'); });
  const K = (f, a) => khoFrame().evaluate(f, a);
  await cho(async () => { try { return await K(() => !!(window.dwQty && WASTE_REASONS_CACHE.length && _drinkWasteMenu().length && KHO_ITEMS_CACHE.length)); } catch (e) { return false; } }, 15000); await ngu(800);
  const doLy = async (lyDo, khac) => { await K(() => { khoTxState.drinkId = 'ts'; khoTxState.drinkSize = 'M'; khoTxState.drinkToppings = {}; renderKhoTxForm(); }); await ngu(200); await K(([lyDo, khac]) => { document.getElementById('dwQty').value = '2'; const s = document.getElementById('dwReasonSelect'); s.value = lyDo ? [...s.options].find(o => o.text === lyDo).value : '__other__'; s.dispatchEvent(new Event('change', { bubbles: true })); if (!lyDo) document.getElementById('dwReason').value = khac; const q = document.getElementById('dwStaffPin'); if (q) q.value = '1111'; submitDrinkWaste(); }, [lyDo, khac]); };
  await doLy('', ''); await ngu(2000);
  kiem('chọn «Lý do khác»: ô gõ lý do hiện ra', await K(() => document.getElementById('dwReasonWrap').style.display === 'block'));
  kiem('đổ ly thiếu lý do: chữ đỏ dưới ô, chưa ghi', await K(() => [...document.querySelectorAll('.thieu-ly')].some(x => x.textContent === 'Phải ghi lý do')) && !await hien('o-ghi')); await chup('do_ly_thieu');
  await doLy('Rơi vỡ');
  kiem('đổ ly: hộp «Đã ghi hao hụt» nói rõ món, lý do, người', await cho(() => hien('o-ghi')) && /Đã ghi hao hụt[\s\S]*2 ly [\s\S]*Rơi vỡ[\s\S]*Lan/.test(await E(() => $('o-ghi').innerText)), await E(() => $('o-ghi').innerText + ' | ' + $('toast').innerText)); await chup('da_ghi_do_ly');
  const so = await S("Object.values(S.fs.stock_transactions_gieogieo||{}).filter(t=>JSON.stringify(t).includes('Rơi vỡ')).length");
  kiem('sổ kho ghi chữ «Rơi vỡ», không ghi mã lý do', so > 0, so); await p.click('#ghi-ok');

  // ── Bàn giao: người nhận khác người đóng ──
  const bg = async (sua) => { await E(async ([hom, lan, sua]) => { const s = NoiKho.st; await s.collection('daily_openings_gieogieo').doc(hom).set({ businessDate: hom, openingCash: 500000, staff: lan[2], staffEmployeeId: lan[1], createdAt: new Date().toISOString(), expiryCheckedAt: '1' }, { merge: true });
    await s.collection('daily_closings_gieogieo').doc(hom).set({ businessDate: hom, status: 'cash_passed', closingStaff: lan[2], finalActualCash: 700000, finalExpectedCash: 700000, finalVariance: 0, bankPassedAt: '1', ...sua }, { merge: true }); }, [HOM, nv('1111'), sua || {}]); await p.reload(); await vao(); await E(() => moCa()); await ngu(900);
    await E(() => { CA.dem = 700000; caBanGiao(); xongBanGiao(); }); await cho(() => hien('o-pin')); };
  await bg(); await pin('1111'); await ngu(200);
  kiem('hai người làm: người đóng ngày không tự nhận được, nói rõ vì sao', await hien('o-pin') && /Lan là người đóng ngày — phải là người khác/.test(await E(() => $('pin-loi').textContent)), await E(() => $('pin-loi').textContent)); await chup('ban_giao');
  const phieu = () => S(`(S.fs.handover_records_gieogieo||{})['${HOM}']`), bao = () => S(`(S.fs.alerts_gieogieo||{})['handover_self_${HOM}']`);
  // [Review lần 8 · 6] lượt ghi bàn giao hỏng: không được để lại nửa vời (đã giao mà mất cảnh báo).
  await E(() => { const g = NoiKho.st.batch.bind(NoiKho.st); let hong = true; NoiKho.st.batch = () => { const b = g(); if (hong) { hong = false; window.__HONG = 1; b.commit = () => Promise.reject(new Error('mất mạng')); } return b; }; });
  await pin('3337'); await cho(() => E(() => window.__HONG === 1)); await ngu(800);
  kiem('ghi bàn giao hỏng: chưa giao, chưa có cảnh báo', !(await phieu()) && !(await bao()) && (await S(`S.fs.daily_closings_gieogieo['${HOM}'].status`)) === 'cash_passed', [await phieu(), await bao()]);
  await E(() => xongBanGiao()); await cho(() => hien('o-pin'));
  await pin('3337'); kiem('không còn ai: mã quản lý thì nhận được, báo Quản lý xem', await cho(async () => ((await phieu()) || {}).selfReceivedReason === 'manager_code') && ((await bao()) || {}).status === 'new' && (await phieu()).recipientEmployeeId === nv('1111')[1], [await phieu(), await bao()]);
  await bg({ status: 'cash_passed' }); await pin('2222');
  kiem('người khác nhận: bình thường, cảnh báo cũ tự đóng', await cho(async () => (await phieu()).recipientEmployeeId === nv('2222')[1]) && (await phieu()).selfReceived === false && await cho(async () => (await bao()).status === 'resolved'), [await phieu(), await bao()]);
  await E(async id => { const s = await NoiKho.st.collection('employee_shifts_gieogieo').where('employeeId', '==', id).get(); for (const d of s.docs) await d.ref.delete(); }, nv('2222')[1]);
  await bg({ status: 'cash_passed', selfReceived: false }); await pin('1111');
  kiem('hôm đó chỉ một người làm: tự nhận được, đánh dấu cho Quản lý', await cho(async () => (await phieu()).selfReceivedReason === 'only_one_worked') && await cho(async () => (await bao()).status === 'new'), [await phieu(), await bao()]);

  await br.close();
  console.log(loi ? 'HỎNG ' + loi : 'ĐẠT'); process.exit(loi ? 1 : 0);
})().catch(e => { console.error('LỖI', e); process.exit(1); });
