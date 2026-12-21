// E2E nội quy tại quầy (21/12): pos.html — lịch tạo tại quầy (Đặt bed mới) BẮT BUỘC khách đồng ý 3 màn ngay trên POS
// (Nội quy → Miễn trừ → 3 lưu ý + QR), không còn «Bỏ qua» / screen.html. Lịch lưu rulesAgreed + dongYNoiQuy.
// Lịch tại quầy cũ chưa đồng ý → tới thanh toán cũng phải đồng ý 3 màn. Firebase giả, chặn mạng ngoài.
//   node tools/noi_quy/e2e_pos_noi_quy.js
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..'), E2E = path.join(ROOT, 'tools/tet/e2e/');
let mock = fs.readFileSync(E2E + 'mockfb.js', 'utf8').replace('update(d){ FS[key][id]=', 'update(d){ FS[key]=FS[key]||{}; FS[key][id]=');
mock += "\nfirebase.database.ServerValue={TIMESTAMP:0}; firebase.firestore.FieldValue={delete(){return null;},serverTimestamp(){return null;},increment(n){return n;},arrayUnion(){return [];}};\n";
let fail = 0; const ok = (c, m, x) => { console.log((c ? 'ok   ' : 'FAIL ') + m + (c || x === undefined ? '' : ' → ' + JSON.stringify(x))); if (!c) fail++; };
async function mo(b, vp) {
  const p = await b.newPage({ viewport: vp });
  await p.clock.install({ time: new Date('2026-12-21T07:00:00Z') });
  const errs = []; p.on('pageerror', e => { if (!/updateClock|innerText/.test(e.message)) errs.push(e.message); });
  p.on('dialog', d => d.accept());
  await p.route('**/*', r => { const u = r.request().url();
    if (u.includes('firebase-app-compat')) return r.fulfill({ contentType: 'application/javascript', body: mock });
    if (u.includes('firebasejs')) return r.fulfill({ contentType: 'application/javascript', body: '' });
    if (u.startsWith('file:') || u.startsWith('data:')) return r.continue(); return r.abort(); });
  await p.goto('file://' + ROOT + '/pos.html').catch(() => {}); await p.waitForTimeout(2000);
  await p.evaluate(() => {   // bắt lệnh ghi RTDB (mock không gọi callback của set)
    window.__RTW = []; const g = db.ref.bind(db);
    db.ref = function (pth) { const r = g(pth); const wrap = x => { const s0 = x.set; x.set = function (d, cb) { __RTW.push([pth, d]); if (cb) setTimeout(() => cb(null), 0); return Promise.resolve(); };
      const u0 = x.update; x.update = function (d) { __RTW.push(['update:' + pth, d]); return Promise.resolve(); }; const p0 = x.push; x.push = function () { return wrap(p0.apply(x, arguments)); }; return x; }; return wrap(r); };
    window.closeBookingModal = window.closeBookingModal || function () {}; window.openBedManager = function () {};
  });
  return { p, errs };
}
const dien = (p, sdt, ten) => p.evaluate(([s, t]) => {
  document.getElementById('new_cust_phone').value = s; document.getElementById('new_cust_name').value = t;
  document.getElementById('new_comp_name').value = ''; document.getElementById('new_comp_phone').value = '';
  submitNewBooking._camOk = s + '|'; submitNewBooking(); }, [sdt, ten]);
const lich = p => p.evaluate(() => __RTW.filter(w => /^bedBookings\//.test(w[0]) && w[1] && w[1].type === 'walk-in').map(w => w[1]));
const hien = p => p.evaluate(() => { const e = document.getElementById('nqk-pop'); return !!e && getComputedStyle(e).display !== 'none'; });

(async () => {
  const b = await chromium.launch();
  for (const vp of [{ width: 1366, height: 820 }, { width: 390, height: 780 }]) {
    const tag = vp.width > 900 ? '[tablet] ' : '[đt] ';
    const { p, errs } = await mo(b, vp);
    ok(await p.evaluate(() => !document.getElementById('modal-rules-check') && !document.getElementById('modal-waiting-rules') && typeof skipRulesAndPay === 'undefined'), tag + 'đã gỡ hộp cũ (Đẩy nội quy sang màn hình / Bỏ qua)');
    await dien(p, '0977555444', 'Minh <b>x</b>'); await p.waitForTimeout(300);
    ok(await hien(p), tag + 'bấm Tạo lịch → mở màn nội quy cho khách');
    ok((await lich(p)).length === 0, tag + 'chưa đồng ý → CHƯA lưu lịch');
    ok(await p.evaluate(() => document.querySelector('#nqk-pop .nqk-ten').textContent === 'Chào Minh <b>x</b>' && !document.querySelector('#nqk-pop .nqk-ten b')), tag + 'thẻ chào «Chào {tên}», tên không chèn HTML');
    const buoc = async (i, tieu) => {
      ok(await p.evaluate(() => document.querySelector('#nqk-pop .nqk-dongy').disabled), tag + `bước ${i}: chưa tích → nút Đồng ý mờ`);
      ok(await p.evaluate(t => document.querySelector('#nqk-pop .nqk-tieu').textContent === t && /18\+/.test(document.querySelector('#nqk-pop .ck2-18').textContent), tieu), tag + `bước ${i}: «${tieu}» + dòng 18+`);
      await p.click('#nqk-pop .ck2'); ok(!(await p.evaluate(() => document.querySelector('#nqk-pop .nqk-dongy').disabled)), tag + `bước ${i}: tích → nút sáng`);
      await p.click('#nqk-pop .nqk-dongy'); await p.waitForTimeout(150);
    };
    await buoc(1, 'Nội quy sử dụng dịch vụ bed');
    ok(await p.evaluate(() => document.querySelectorAll('#nqk-pop .nqk-st li.da').length === 1 && document.querySelector('#nqk-pop .nqk-than').textContent.includes('Hành vi bị nghiêm cấm')), tag + 'sang bước 2 (Miễn trừ), bước 1 có ✓');
    await p.click('#nqk-pop .nqk-lui'); await p.waitForTimeout(100);
    ok(await p.evaluate(() => document.querySelector('#nqk-pop .nqk-ck').checked && !document.querySelector('#nqk-pop .nqk-dongy').disabled), tag + 'xem lại bước 1: vẫn giữ đã đồng ý');
    await p.click('#nqk-pop .nqk-dongy'); await p.waitForTimeout(100);
    await buoc(2, 'Thoả thuận miễn trừ trách nhiệm');
    ok(await p.evaluate(() => { const t = document.querySelector('#nqk-pop .nqk-than'); return /Đèn bed luôn bật/.test(t.textContent) && /tai nghe/.test(t.textContent) && !!t.querySelector('.nh-qr svg path'); }), tag + 'bước 3: 3 lưu ý + mã QR');
    await buoc(3, '3 điều cần nhớ khi dùng bed');
    ok(await p.evaluate(() => document.getElementById('nqk-pop').classList.contains('xong')), tag + 'xong 3 bước → «Cảm ơn bạn!»');
    await p.waitForTimeout(2700);
    const ds = await lich(p);
    ok(!(await hien(p)) && ds.length === 1 && ds[0].rulesAgreed === true && ds[0].dongYNoiQuy && ds[0].dongYNoiQuy.noiQuy && ds[0].dongYNoiQuy.mienTru && ds[0].dongYNoiQuy.luuY && ds[0].dongYNoiQuy.cach === 'tai_quay', tag + 'đóng màn → lưu lịch kèm rulesAgreed + giờ đồng ý 3 màn', ds);
    // Nhân viên huỷ → không lưu lịch
    await dien(p, '0966333222', 'Lan'); await p.waitForTimeout(300);
    await p.click('#nqk-pop .ck2'); await p.click('#nqk-pop .nqk-dongy'); await p.waitForTimeout(100);
    await p.click('#nqk-pop .nqk-nv'); await p.waitForTimeout(300);
    await p.evaluate(() => { const b = document.querySelector('.pd-ok'); if (b && b.closest('.open')) b.click(); }); await p.waitForTimeout(300);
    ok(!(await hien(p)) && (await lich(p)).length === 1, tag + 'nhân viên huỷ giữa chừng → KHÔNG tạo lịch');
    // Thanh toán lịch tại quầy cũ chưa đồng ý
    const tt = await p.evaluate(async () => {
      let luu = 0; window.saveOrderToFirebase = () => { luu++; };
      pendingBedOrder = { name: 'Cũ', isWalkIn: true, rulesAgreed: false, path: 'bedBookings/2026/12/21/abc' };
      completeOrder(); await new Promise(r => setTimeout(r, 200));
      const mo1 = getComputedStyle(document.getElementById('nqk-pop')).display !== 'none', truoc = luu;
      for (let i = 0; i < 3; i++) { document.querySelector('#nqk-pop .ck2 input').click(); document.querySelector('#nqk-pop .nqk-dongy').click(); await new Promise(r => setTimeout(r, 50)); }
      document.querySelector('#nqk-pop .nqk-ok').click(); await new Promise(r => setTimeout(r, 100));
      const up = __RTW.find(w => w[0] === 'update:bedBookings/2026/12/21/abc');
      return { mo1, truoc, sau: luu, up: !!(up && up[1].rulesAgreed && up[1].dongYNoiQuy.cach === 'tai_quay_thanh_toan') };
    });
    ok(tt.mo1 && tt.truoc === 0 && tt.sau === 1 && tt.up, tag + 'thanh toán lịch tại quầy cũ chưa đồng ý → bắt buộc 3 màn, xong mới thanh toán + lưu đồng ý vào lịch', tt);
    await p.screenshot({ path: '/tmp/claude-0/s/469769773102/scratchpad/mau/that_' + vp.width + '.png' });
    ok(!errs.length, tag + 'không lỗi JS', errs);
    await p.close();
  }
  await b.close(); console.log(fail ? 'SOME FAIL' : 'ALL PASS'); process.exit(fail ? 1 : 0);
})();
