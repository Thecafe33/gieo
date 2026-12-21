// E2E cấm đặt bed theo SĐT (20/12): pos.html nút «Cấm đặt bed theo SĐT» → Firestore cam_bed/{sđt}; POS không tạo lịch tại quầy cho
// người đặt / người đi cùng bị cấm; index.html khoá tab Đặt bed với số bị cấm, người đi cùng bị cấm → báo đổi người đi cùng.
// Firebase giả (tools/tet/e2e/mockfb.js + rtmem.js), đồng hồ cố định, chặn mạng ngoài.
//   node tools/gia_bed/e2e_cam_bed.js
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..'), E2E = path.join(ROOT, 'tools/tet/e2e/');
let mock = fs.readFileSync(E2E + 'mockfb.js', 'utf8').replace('update(d){ FS[key][id]=', 'update(d){ FS[key]=FS[key]||{}; FS[key][id]=');
mock += "\nfirebase.database.ServerValue={TIMESTAMP:0}; firebase.firestore.FieldValue={delete(){return null;},serverTimestamp(){return null;},increment(n){return n;},arrayUnion(){return [];}};\n";
const mockIdx = mock + fs.readFileSync(E2E + 'rtmem.js', 'utf8');
async function mo(b, file, body, vp) {
  const p = await b.newPage({ viewport: vp });
  await p.clock.install({ time: new Date('2026-12-21T07:00:00Z') });   // 14:00 thứ 2 giờ VN
  const errs = [], alerts = []; p.on('pageerror', e => { if (!/updateClock|innerText/.test(e.message)) errs.push(e.message); });
  p.on('dialog', d => { alerts.push(d.message()); d.accept(); });
  await p.route('**/*', r => { const u = r.request().url();
    if (u.includes('firebase-app-compat')) return r.fulfill({ contentType: 'application/javascript', body });
    if (u.includes('firebasejs')) return r.fulfill({ contentType: 'application/javascript', body: '' });
    if (u.startsWith('file:') || u.startsWith('data:')) return r.continue(); return r.abort(); });
  await p.goto('file://' + ROOT + '/' + file).catch(() => {}); await p.waitForTimeout(2000);
  return { p, errs, alerts };
}
(async () => {
  const b = await chromium.launch(); const ALL = [];
  // A) POS
  let { p, errs, alerts } = await mo(b, 'pos.html', mock, { width: 1366, height: 820 });
  ALL.push(...await p.evaluate(async () => {
    const out = []; const chk = (c, m, x) => out.push((c ? 'ok   ' : 'FAIL ') + m + (c || x === undefined ? '' : ' → ' + JSON.stringify(x)));
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    chk(!!document.getElementById('btn-cam-bed'), 'có nút «Cấm đặt bed theo SĐT»');
    await fstore.collection('customers').doc('0912000111').set({ name: 'Bảo <i>' });
    camBedMo(); await sleep(100);
    chk(/Chưa có SĐT/.test(document.getElementById('cam-bed-list').innerText), 'mở hộp → danh sách trống');
    const bamOk = async () => { for (let i = 0; i < 20; i++) { await sleep(50); const b = document.querySelector('.pd-ok'); if (b && b.closest('.open')) { b.click(); return true; } } return false; };
    window.bamOk = bamOk;
    document.getElementById('cam-bed-sdt').value = '0912.000.111'; camBedThem(); await bamOk(); await sleep(300);
    const d = (await fstore.collection('cam_bed').doc('0912000111').get()).data();
    chk(d && d.ten === 'Bảo <i>', 'thêm SĐT → lưu cam_bed kèm tên khách', d);
    chk(/Bảo &lt;i&gt;/.test(document.getElementById('cam-bed-list').innerHTML), 'tên khách đã escape');
    return out;
  }));
  // tạo lịch tại quầy
  const taoLich = async (sdt, ngdc) => { alerts.length = 0; await p.evaluate(([s, n]) => {
      document.getElementById('new_cust_phone').value = s; document.getElementById('new_cust_name').value = 'Khách';
      document.getElementById('new_comp_name').value = n ? 'Bạn' : ''; document.getElementById('new_comp_phone').value = n || '';
      // 21/12: lịch tại quầy bắt khách đồng ý nội quy 3 màn (tools/noi_quy/) — ở đây tự đồng ý
      window.NoiQuyTaiQuay.mo = () => Promise.resolve({ noiQuy: 1, mienTru: 1, luuY: Date.now() });
      submitNewBooking(); }, [sdt, ngdc]); await p.waitForTimeout(500);
    const dl = await p.evaluate(() => { const e = document.querySelector('.pd-msg'); const t = e && e.closest('.open') ? e.textContent : ''; const ok = document.querySelector('.pd-ok'); if (t && ok) ok.click(); return t; }); if (dl) alerts.push(dl);
    return p.evaluate(() => { const o = []; (function w(x) { Object.keys(x || {}).forEach(k => { const v = x[k]; if (v && v.type === 'walk-in') o.push(v.phone); else if (v && typeof v === 'object') w(v); }); })(window.__RT2 ? __RT2.tree().bedBookings : {}); return o; }).catch(() => null); };
  const rt = () => p.evaluate(() => JSON.stringify(window.__WRITES || []).includes('walk-in'));
  await taoLich('0912000111', '');
  ALL.push((/không được sử dụng Cafe in Bed/.test(alerts.join('|')) && !(await rt()) ? 'ok   ' : 'FAIL ') + 'tại quầy: người đặt bị cấm → báo, không tạo lịch' + ' → ' + JSON.stringify(alerts));
  await taoLich('0988777666', '0912000111');
  ALL.push((/người đi cùng 0912000111/.test(alerts.join('|')) ? 'ok   ' : 'FAIL ') + 'tại quầy: người đi cùng bị cấm → báo đổi người đi cùng' + ' → ' + JSON.stringify(alerts));
  await taoLich('0977555444', '0966333222');
  ALL.push((!alerts.length && await p.evaluate(() => (window.__WRITES || []).some(w => w[1] === 'customers' && w[2] === '0977555444')) ? 'ok   ' : 'FAIL ') + 'tại quầy: số không bị cấm → tạo lịch bình thường' + ' → ' + JSON.stringify(alerts));
  ALL.push(...await p.evaluate(async () => {
    const out = []; const chk = (c, m, x) => out.push((c ? 'ok   ' : 'FAIL ') + m + (c || x === undefined ? '' : ' → ' + JSON.stringify(x)));
    camBedXoa('0912000111'); await bamOk(); await new Promise(r => setTimeout(r, 300));
    chk(!(await fstore.collection('cam_bed').doc('0912000111').get()).exists && /Chưa có SĐT/.test(document.getElementById('cam-bed-list').innerText), 'Bỏ cấm → xoá khỏi danh sách');
    return out;
  }));
  if (errs.length) ALL.push('FAIL lỗi trang POS: ' + errs.slice(0, 3).join(' | '));
  await p.close();

  // B) index
  ({ p, errs, alerts } = await mo(b, 'index.html', mockIdx, { width: 390, height: 844 }));
  ALL.push(...await p.evaluate(async () => {
    const out = []; const chk = (c, m, x) => out.push((c ? 'ok   ' : 'FAIL ') + m + (c || x === undefined ? '' : ' → ' + JSON.stringify(x)));
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const hien = id => { const e = document.getElementById(id); return !!e && getComputedStyle(e).display !== 'none' && e.offsetParent !== null; };
    document.getElementById('login-screen').classList.add('hidden'); document.getElementById('main-app').classList.remove('hidden');
    await fstore.collection('cam_bed').doc('0901234567').set({ ten: 'X' });
    curPhone = '0901234567'; userData = { name: 'Minh', total_points: 0 }; _camTai('0901234567'); showTab('bed'); await sleep(300);
    chk(hien('cam-khoa') && !hien('bed-booking-view'), 'số bị cấm → tab Đặt bed chỉ còn thẻ khoá');
    chk(/không thể đặt Cafe in Bed/.test(document.getElementById('cam-khoa').innerText), 'thẻ khoá có thông báo');
    chk(_camChan() === true, 'bấm Đặt với số bị cấm → dừng ngay');
    curPhone = '0902222333'; _camTai('0902222333'); await sleep(200);
    chk(!hien('cam-khoa') && hien('bed-booking-view'), 'số khác → tab Đặt bed bình thường');
    _guestCount = 2; setGuestCount && setGuestCount(2); await sleep(100);
    const ip = document.getElementById('book-cphone'); ip.value = '0901234567'; ip.dispatchEvent(new Event('input', { bubbles: true })); await sleep(300);
    const m = document.querySelector('.bk-err-msg');
    chk(m && /Người đi cùng này không thể sử dụng Cafe in Bed của The cafe 33, vui lòng thay đổi người đi cùng/.test(m.textContent), 'nhập SĐT người đi cùng bị cấm → báo đổi người đi cùng', m && m.textContent);
    document.querySelectorAll('.bk-err-msg').forEach(x => x.remove());
    document.getElementById('agree-rules').checked = true; document.getElementById('book-cname').value = 'Lan';
    _poPendingPreorder = { items: [{ name: 'Bạc xỉu', size: 'M', price: 29000, qty: 2 }] };
    handleBooking(); await sleep(300);
    const m2 = document.querySelector('.bk-err-msg');
    chk(m2 && /thay đổi người đi cùng/.test(m2.textContent), 'bấm Đặt với người đi cùng bị cấm → chặn, báo đổi người đi cùng', m2 && m2.textContent);
    return out;
  }));
  if (errs.length) ALL.push('FAIL lỗi trang index: ' + errs.slice(0, 3).join(' | '));
  ALL.forEach(x => console.log(x));
  const n = ALL.filter(x => x.startsWith('FAIL')).length; console.log('FAIL: ' + n + ' / ' + ALL.length);
  await b.close(); process.exit(n ? 1 : 0);
})();
