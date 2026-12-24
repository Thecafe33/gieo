// Hai người trong ca: chọn người mở ca, PIN một lần; mở lại app giữa chừng; người mở ca rời ca khi việc còn dở.
//   node tools/noi_kho/ban_mau/e2e_ban_mau_mo_ca.js      (ANH_DIR=… để chụp màn)
'use strict';
const { chromium } = require('playwright'), moTrang = require('./mo_trang.js');      // KHUNG=1: chạy trong khung xem trước bị khoá
let loi = 0;
const kiem = (t, d, x) => { console.log((d ? '  ✓ ' : '  ✗ ') + t + (d ? '' : ' → ' + JSON.stringify(x === undefined ? null : x).slice(0, 900))); if (!d) loi++; };
const ngu = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const br = await chromium.launch(), trang = await br.newPage({ viewport: { width: 420, height: 860 } });
  trang.on('pageerror', e => { console.log('pageerror', String(e.stack || e.message).split('\n').slice(0, 4).join(' | ')); loi++; });
  const { p } = await moTrang(trang);
  const E = (f, a) => p.evaluate(f, a), chu = () => E(() => $('ca-cuon').innerText);
  const cho = async (f, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await ngu(80); } return false; };
  const toi = re => cho(async () => re.test(await chu()));
  const san = async () => { await p.waitForFunction(() => window.NoiKho && NoiKho.caSanSang && NoiKho.menuSanSang, null, { timeout: 30000 });
    await E(() => { dongChao(); window.__pin = []; const h = window.hoiPin; window.hoiPin = (...a) => { __pin.push(a[0]); return h(...a); }; }); };
  const nut = t => E(t => { const n = [...document.querySelectorAll('#m-ca button')].find(b => b.textContent.trim().startsWith(t)); if (!n) throw new Error('không thấy nút ' + t); n.click(); }, t);
  const pin = async v => { await p.waitForFunction(() => !$('o-pin').classList.contains('an'), null, { timeout: 8000 }); await E(v => { $('pin-nhap').value = v; xacPin(); }, v); await ngu(300); };
  const chup = async t => { if (process.env.ANH_DIR) { await E(() => $('toast').classList.add('an')); await ngu(500); await p.screenshot({ path: process.env.ANH_DIR + '/mo_' + t + '.png' }); } };
  const soPin = () => E(() => __pin.length), phieu = () => E(() => { const s = FB_MAU.xem().fs; return { mo: Object.values(s.daily_openings_gieogieo || {})[0], dem: Object.entries(s.shift_inventory_counts_gieogieo || {}).map(([i, d]) => [i, d.staffEmployeeId]) }; });

  await san();
  await E(() => moCa()); await toi(/Chấm công/);
  for (const [i, m] of ['1111', '2222'].entries()) { await p.fill('#cin-pin', m); await nut('Check-in'); await cho(() => E(n => CIN.length === n, i + 1)); await ngu(300); if (!i) await p.click('.cin-bao'); }
  await nut('Bắt đầu ca');
  kiem('hai người trong ca: hỏi «Ai mở ca?»', await toi(/Ai mở ca\?[\s\S]*Lan[\s\S]*Minh/), await chu()); await chup('ai');
  await nut('Lan'); await chup('pin'); await pin('1111'); await nut('Đổi người'); await toi(/Ai mở ca\?/); await nut('Minh'); await pin('2222');
  kiem('chọn nhầm thì đổi được trước khi mở ca', await toi(/Minh phụ trách mở ca/), await chu()); await chup('quy');
  const p0 = await soPin();
  await E(() => { $('ms-100000').value = 5; $('ms-100000').dispatchEvent(new Event('input', { bubbles: true })); moCaXong(); });
  await toi(/Kiểm kê đầu ca|Đếm ly|Quỹ đầu ca không khớp/); if (/không khớp/.test(await chu())) { await p.fill('#lq-ly', 'thử'); await p.click('#lq-ok'); }
  kiem('xác nhận quỹ: không hỏi PIN, phiếu ghi tên Minh', await toi(/Kiểm kê đầu ca/) && await soPin() === p0 && (await phieu()).mo.staffEmployeeId === (await E(() => CIN.find(c => c.ten === 'Minh').nv)), await phieu());
  await chup('kiem_ke');

  await p.reload(); await san(); await E(() => { moCa(); }); await toi(/Chấm công/); await nut('Làm tiếp việc đầu ca');
  kiem('mở lại app giữa chừng: vẫn biết Minh phụ trách, không hỏi lại', await toi(/Minh phụ trách mở ca[\s\S]*|Kiểm kê đầu ca/) && /Minh phụ trách/.test(await chu()) && !/Đổi người/.test(await chu()) && await soPin() === 0, await chu());
  await E(() => { document.querySelectorAll('#ca-cuon input[data-k]').forEach(i => { i.value = '100'; i.dispatchEvent(new Event('input', { bubbles: true })); }); $('dem-ok').click(); });
  kiem('kiểm kê ghi luôn', await toi(/Kiểm hạn dùng/) && await soPin() === 0, [await chu(), await phieu()]); await chup('han');

  // «Bỏ đi» mã nguyên liệu: làm ngay tại chỗ, không sang Kho.
  const hanCua = ten => E(ten => { const t = [...document.querySelectorAll('#ca-cuon .the')].find(x => x.innerText.includes(ten)); t.querySelector('[data-han]:not([data-giu])').click(); }, ten);
  await hanCua('Sữa tươi');
  kiem('«Bỏ đi» sữa tươi: hỏi lại một câu, nói rõ mã', await cho(() => E(() => !$('o-xn').classList.contains('an') && /NL163/.test($('o-xn').innerText))), await E(() => $('o-xn').innerText)); await chup('bo_di');
  await E(() => [...document.querySelectorAll('#o-xn button')].find(b => b.textContent.trim() === 'Bỏ đi').click());
  kiem('bỏ xong vẫn ở màn kiểm hạn, món đó biến mất, còn món khác', await cho(async () => /Kiểm hạn dùng/.test(await chu()) && !/Sữa tươi/.test(await chu()) && /Pudding/.test(await chu())) && await E(() => manHienTai === 'm-ca'), await chu());
  const sua = await E(() => { const s = FB_MAU.xem(), c = s.fs.stock_containers_gieogieo.NL163; return { tt: c.status, ai: c.finishedBy, du: c.wasteBase, so: Object.values(s.fs.stock_transactions_gieogieo || {}).filter(t => t.type === 'WASTE' && t.referenceId === 'NL163').map(t => t.qty) }; });
  kiem('mã đã báo hết, phần còn lại vào hao hụt, ghi tên Minh', sua.tt === 'finished' && sua.ai === 'Minh' && sua.du > 0 && sua.so.length === 1 && Math.abs(sua.so[0] + sua.du) < 0.01 && await soPin() === 0, sua);

  // Người mở ca rời ca khi việc đầu ca còn dở, vẫn còn hai người.
  await E(async () => { const st = NoiKho.st, ds = (await st.collection('employee_shifts_gieogieo').get()).docs, m = ds.find(d => d.data().employeeName === 'Minh'), h = ds.find(d => d.data().employeeName === 'Lan').data();
    const ha = (await st.collection('employees_gieogieo').get()).docs.find(d => d.data().fullName === 'Hà');
    await st.collection('employee_shifts_gieogieo').add({ ...h, employeeId: ha.id, employeeName: 'Hà' }); await st.collection('employee_shifts_gieogieo').doc(m.id).update({ checkedOutAt: new Date().toISOString() }); });
  await E(() => moCa()); await cho(() => E(() => CIN.length === 2 && CIN.some(c => c.ten === 'Hà'))); await toi(/Chấm công/); await nut('Làm tiếp việc đầu ca');
  kiem('người mở ca đã về: hỏi ai làm tiếp', await toi(/Ai làm tiếp việc đầu ca\?/) && /Lan/.test(await chu()) && /Hà/.test(await chu()) && !/Minh/.test(await chu()), await chu()); await chup('lam_tiep');
  await nut('Hà'); await pin('3333'); const p1 = await soPin();
  kiem('người làm tiếp cũng chỉ nhập một lần', await toi(/Hà phụ trách việc đầu ca/) && /Kiểm hạn dùng/.test(await chu()), await chu());
  for (let i = 0; i < 4 && /Kiểm hạn dùng/.test(await chu()); i++) {
    const t = await chu(); await E(() => document.querySelector('#ca-cuon [data-han]').click()); await ngu(500);
    await E(() => { if (!$('o-xn').classList.contains('an')) [...document.querySelectorAll('#o-xn button')].find(b => b.textContent.trim() === 'Bỏ đi').click(); });
    if (await cho(() => E(() => !$('o-dan').classList.contains('an')), 1000)) await p.click('#dan-sau');
    await cho(async () => (await chu()) !== t, 5000); await ngu(300);
  }
  await toi(/Việc đầu ca/); await E(() => VIEC.dau.forEach(v => viecXong(v.id))); await ngu(400); await chup('viec'); await E(() => $('ky-viec').click());
  kiem('xong hết việc đầu ca, bán được, không thêm lần nhập PIN nào', await cho(() => E(() => duocBan() === true)) && await soPin() === p1, [await soPin(), p1]);
  kiem('việc đầu ca ghi tên Hà', (await phieu()).mo.checklistDone.every(v => v.staff === 'Hà'), (await phieu()).mo.checklistDone);
  await E(() => moCa()); await toi(/Chấm công/); await nut('Việc đầu ca'); kiem('đã xong thì mở lại chỉ để xem, không hỏi ai làm tiếp', await toi(/Đã đủ điều kiện bán hàng/), await chu());
  await br.close();
  console.log(loi ? 'HỎNG ' + loi : 'ĐẠT'); process.exit(loi ? 1 : 0);
})().catch(e => { console.error('LỖI', e); process.exit(1); });
