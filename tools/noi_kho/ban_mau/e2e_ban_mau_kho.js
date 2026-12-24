// Bản bấm thử một file, phần kho: quét mở mã, nấu + cân lại mù, nhận hàng, trả riêng, chi phí, huỷ bill, tặng ly.
//   node tools/noi_kho/ban_mau/e2e_ban_mau_kho.js      (ANH_DIR=… để chụp màn)
'use strict';
const path = require('path'), { chromium } = require('playwright');
const F = 'file://' + encodeURI(path.join(__dirname, '../../../Posgieo 2.0/chay_thu/quay_moi_dung_thu.html'));
let loi = 0;
const kiem = (t, d, x) => { console.log((d ? '  ✓ ' : '  ✗ ') + t + (d ? '' : ' → ' + JSON.stringify(x === undefined ? null : x).slice(0, 900))); if (!d) loi++; };
const ngu = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const br = await chromium.launch(), c = await br.newContext({ viewport: { width: 420, height: 860 } });
  const mang = [];
  await c.route(/^(https?|wss?):/, r => { mang.push(r.request().url()); r.abort(); });
  const p = await c.newPage();
  p.on('pageerror', e => { console.log('pageerror', String(e.stack || e.message).split('\n').slice(0, 4).join(' | ')); loi++; });
  p.on('console', m => { if (m.type() === 'error' || /^TOAST/.test(m.text())) console.log(m.text().slice(0, 260)); });
  await p.goto(F); await p.waitForFunction(() => window.NoiKho && NoiKho.caSanSang && NoiKho.menuSanSang, null, { timeout: 30000 });
  // Check-in thật; các bước mở ca còn lại đã có ở e2e_ban_mau.js nên bỏ qua.
  await p.evaluate(async () => { const g = window.toast; window.toast = m => { console.log('TOAST ' + m); g(m); }; dongChao(); moCa(); });
  await p.waitForFunction(() => !!$('cin-pin')); await p.fill('#cin-pin', '1111'); await p.click('#m-ca button:has-text("Check-in")');
  await p.waitForFunction(() => NoiKho.motNguoi && NoiKho.motNguoi());
  await p.evaluate(() => { CA.tt = 'mo'; CA.buoc = 5; VIEC.dau = []; });
  const S = f => p.evaluate(f => new Function('S', 'return ' + f)(FB_MAU.xem()), f);
  const cho = async (f, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await ngu(100); } return false; };
  const chup = async t => { if (process.env.ANH_DIR) { await ngu(700); await p.screenshot({ path: process.env.ANH_DIR + '/mau_' + t + '.png' }); } };
  const mo = id => S(`Object.values((S.rt.active_units_gieogieo||{})['${id}']||{}).filter(x=>x&&x.unitBase!==undefined).reduce((a,x)=>a+x.unitBase,0)`);
  const bills = () => S('Object.values(S.rt.orders_gieogieo||{}).flatMap(Object.values).flatMap(Object.values).flatMap(Object.values)');

  // ── Mở thẳng màn con khi khung Kho chưa nối ──
  await p.evaluate(() => moKhoMan('openStockUseScreen'));
  await cho(() => p.frames().some(x => x.url() === 'about:srcdoc'));
  const f = p.frames().find(x => x.url() === 'about:srcdoc'), chu = () => f.evaluate(() => document.body.innerText);
  kiem('mở thẳng «Quét mở/hết» lần đầu: đợi nối xong rồi hiện đủ mã đang mở', await cho(async () => /Đang mở\s*21/.test(await chu())), (await chu()).slice(0, 300)); await chup('dang_mo');

  // ── Quét mở mã bằng máy quét giả ──
  await f.click('#stockUseBody button:has-text("Quét mở")'); await p.fill('#mau-quet input', 'NL102'); await p.click('#mau-quet .ds button');
  kiem('quét mã còn nguyên: cảnh báo đang có gói khác mở, chưa mở ngay', await cho(async () => /đang có bao khác mở: NL101/.test(await chu())) && await S("S.fs.stock_containers_gieogieo.NL102.status==='sealed'")); await chup('quet_mo');
  await f.evaluate(() => closeStockScanSheet());

  // ── Nấu một mẻ: trừ nguyên liệu, cân lại mù, hoàn thành ──
  const truoc = { nhai: await mo('nhai'), cot: await mo('cot_nhai') };
  await f.evaluate(async () => { await openPrepBatchScreen(); prepBatchSelect('cot_nhai'); await startPrepBatchGate(); });
  const me = () => S("Object.entries(S.fs.prep_batches_gieogieo).map(([id,x])=>({id,...x})).find(x=>x.prepId==='cot_nhai'&&!/^LO/.test(x.id))");
  kiem('nấu: mẻ đang nấu', await cho(async () => (await me() || {}).status === 'cooking'), await me());
  const id = (await me()).id;
  for (const [nl, gam] of [['nhai', 410 - 50 + 25], ['duong', 800 - 60 + 25]]) {
    await f.evaluate(([id, nl]) => openPrepReconForm(id, nl), [id, nl]); await cho(async () => /Chưa cân/.test(await chu()));
    await f.click('button:has-text("Cân trừ bì")'); await cho(() => p.evaluate(() => !$('o-can').classList.contains('an')));
    kiem('cân lại ' + nl + ': hộp cân không lộ số sổ', !new RegExp('\\b(' + (gam - 25) + '|410|800)\\b').test(await p.evaluate(() => $('o-can').innerText)), await p.evaluate(() => $('o-can').innerText));
    await p.click('#o-can button:has-text("Bao bì gốc"):not(:has-text("Ca đong"))'); await ngu(250); if (nl === 'nhai') await chup('can');
    await p.evaluate(g => { String(g).split('').forEach(canPhim); canXong(); }, gam); await ngu(500);
    await f.evaluate(() => prepReconPostSave());
    kiem('cân lại ' + nl + ': chốt được', await cho(() => S(`S.fs.prep_batches_gieogieo['${id}'].reconcileInputs['${nl}'].status==='done'`)), await S(`S.fs.prep_batches_gieogieo['${id}'].reconcileInputs`));
  }
  kiem('nấu: trà trừ 50 g ở gói đang mở', Math.abs(truoc.nhai - await mo('nhai') - 50) < 0.01, [truoc.nhai, await mo('nhai')]);
  await ngu(500); await f.evaluate(async id => { await loadPrepBatchesPOS(); openPrepFinishForm(id); document.getElementById('prepFinishQty').value = '1900'; await submitPrepFinish(); }, id);
  kiem('nấu xong 1.900 ml: lô mới vào dùng', await cho(async () => (await me()).status === 'active' && Math.abs(await mo('cot_nhai') - truoc.cot - 1900) < 0.01), [await me(), await mo('cot_nhai')]);

  // ── Nhận hàng theo đơn đặt ──
  const nguyen = () => S("Object.values(S.fs.stock_containers_gieogieo).filter(x=>x.itemId==='suatuoi'&&x.status==='sealed').length"), n0 = await nguyen();
  await f.evaluate(async () => { window.posConfirm = async () => true; await openPoReceiveScreen(); poSelectPO('DH01'); poReceiveLineChangeField(0, 'goodQty', 6); await submitPoReceive(); });
  kiem('nhận 6 hộp sữa: sinh 6 mã mới', await cho(async () => await nguyen() === n0 + 6), [n0, await nguyen()]);

  // ── Bán: tặng ly, trả riêng, chi phí, huỷ ──
  await p.evaluate(() => { donMoi(); moMan('m-ban'); });
  const c0 = await mo('cot_hong');
  await p.evaluate(async () => { monDangChon = monOf('ts'); themMon('M'); await xongDon('Tiền mặt', 0); });
  kiem('bán một ly: trừ 120 ml cốt', await cho(async () => Math.abs(c0 - await mo('cot_hong') - 120) < 0.01), [c0, await mo('cot_hong')]);
  await p.evaluate(() => { deId = DON[0].id; hoiXoaDon(); $('pin-nhap').value = '3337'; $('xoa-ly').value = 'thử'; xacPin(); });
  kiem('huỷ bill: đánh dấu huỷ, trả đủ cốt', await cho(async () => (await bills()).some(b => b.trangThai === 'huy') && Math.abs(c0 - await mo('cot_hong')) < 0.01), [await mo('cot_hong'), (await bills()).map(b => b.trangThai)]);
  await p.evaluate(() => { donMoi(); moMan('m-ban'); $('sdt').value = '0933333333'; $('sdt').dispatchEvent(new Event('input', { bubbles: true })); });
  kiem('gõ số khách mẫu: nhận ra Thu Trang', await cho(() => p.evaluate(() => khach && /Thu Trang/.test(khach.ten))), await p.evaluate(() => khach));
  await p.evaluate(() => { moCp(); cpDm = 'Ống hút'; veCp(); $('cp-tien').value = '20'; const o = $('cp-pin'); if (o) o.value = '1111'; ghiChiPhi(); });
  kiem('ghi chi phí 20.000đ', await cho(() => S("Object.values(S.fs.expenses_gieogieo||{}).some(x=>x.amount===20000)")));
  await p.evaluate(() => moIn()); await chup('may_in');
  kiem('cả bài không gọi mạng lần nào', !mang.length, mang);
  await br.close();
  console.log(loi ? 'HỎNG ' + loi : 'ĐẠT'); process.exit(loi ? 1 : 0);
})().catch(e => { console.error('LỖI', e); process.exit(1); });
