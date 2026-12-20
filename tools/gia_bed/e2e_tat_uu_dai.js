// E2E tắt ưu đãi theo SĐT (20/12): pos.html nút «Tắt ưu đãi theo SĐT» ở tab Cafe in Bed → Firestore ct_bed_tat/{sđt} { nhom, mib };
// POS bỏ dòng Morning in Bed / Giảm 50% giờ đầu của SĐT người đặt bị tắt; index.html ẩn thẻ Morning in Bed / nhãn giảm nhóm với số đó.
// Firebase giả (tools/tet/e2e/mockfb.js + rtmem.js), đồng hồ cố định, chặn mạng ngoài.
//   node tools/gia_bed/e2e_tat_uu_dai.js
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..'), E2E = path.join(ROOT, 'tools/tet/e2e/');
let mock = fs.readFileSync(E2E + 'mockfb.js', 'utf8').replace('update(d){ FS[key][id]=', 'update(d){ FS[key]=FS[key]||{}; FS[key][id]=');
mock += "\nfirebase.database.ServerValue={TIMESTAMP:0}; firebase.firestore.FieldValue={delete(){return null;},serverTimestamp(){return null;},increment(n){return n;},arrayUnion(){return [];}};\n";
const mockIdx = mock + fs.readFileSync(E2E + 'rtmem.js', 'utf8');

async function mo(b, file, body, vp) {
  const p = await b.newPage({ viewport: vp });
  await p.clock.install({ time: new Date('2026-12-21T01:00:00Z') });   // 8:00 sáng thứ 2 giờ VN
  const errs = []; p.on('pageerror', e => { if (!/updateClock|innerText/.test(e.message)) errs.push(e.message); }); p.on('dialog', d => d.accept());
  await p.route('**/*', r => { const u = r.request().url();
    if (u.includes('firebase-app-compat')) return r.fulfill({ contentType: 'application/javascript', body });
    if (u.includes('firebasejs')) return r.fulfill({ contentType: 'application/javascript', body: '' });
    if (u.startsWith('file:') || u.startsWith('data:')) return r.continue(); return r.abort(); });
  await p.goto('file://' + ROOT + '/' + file).catch(() => {}); await p.waitForTimeout(2000);
  return { p, errs };
}

(async () => {
  const b = await chromium.launch(); const ALL = [];
  // A) POS
  let { p, errs } = await mo(b, 'pos.html', mock, { width: 1366, height: 820 });
  ALL.push(...await p.evaluate(async () => {
    const out = []; const chk = (c, m, x) => out.push((c ? 'ok   ' : 'FAIL ') + m + (c || x === undefined ? '' : ' → ' + JSON.stringify(x)));
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const sum = () => cart.reduce((s, i) => s + i.price * i.qty, 0);
    const lich = x => Object.assign({ phone: '0912000111', name: 'Lan', bedId: 2, start: '09:00', end: '12:00', date: '21/12/2026', type: 'app', mib: 39000 }, x);
    const chay = async x => { cart = []; autoAddBedItems(lich(x)); await sleep(150); };
    chk(!!document.getElementById('btn-ct-tat'), 'có nút «Tắt ưu đãi theo SĐT»');
    await fstore.collection('customers').doc('0912000111').set({ name: 'Lan <b>x</b>' });
    ctTatMo(); await sleep(100);
    chk(document.getElementById('modal-ct-tat').style.display === 'flex' && /Chưa có SĐT/.test(document.getElementById('ct-tat-list').innerText), 'mở hộp → danh sách trống');
    document.getElementById('ct-tat-sdt').value = '0912 000 111'; ctTatThem(); await sleep(300);
    let d = (await fstore.collection('ct_bed_tat').doc('0912000111').get()).data();
    chk(d && d.nhom === true && d.mib === true && d.ten === 'Lan <b>x</b>', 'thêm SĐT → mặc định tắt cả hai, lưu tên khách', d);
    const html = document.getElementById('ct-tat-list').innerHTML;
    chk(/0912000111/.test(html) && /Lan &lt;b&gt;x&lt;\/b&gt;/.test(html), 'danh sách hiện SĐT + tên đã escape', html.slice(0, 200));
    await chay({});
    chk(!cart.some(i => i.name === MIB_TEN) && sum() === 65000, 'mib tắt → lịch 9–12 tính giá giờ 65.000', cart);
    await chay({ mib: undefined, start: '14:00', end: '16:00', guestCount: 2, giamNhom: 10000 });
    chk(!cart.some(i => i.name === NHOM_TEN) && sum() === 40000, 'nhom tắt → không có dòng giảm 50%', cart);
    ctTatDoi('0912000111', 'nhom'); await sleep(200);
    d = (await fstore.collection('ct_bed_tat').doc('0912000111').get()).data();
    chk(d.nhom === false && d.mib === true, 'bấm bật lại giảm nhóm → chỉ còn tắt Morning in Bed', d);
    await chay({ mib: undefined, start: '14:00', end: '16:00', guestCount: 2, giamNhom: 10000 });
    chk(cart.some(i => i.name === NHOM_TEN) && sum() === 30000, 'giảm nhóm áp lại', cart);
    await chay({ phone: '0999888777' });
    chk(cart.some(i => i.name === MIB_TEN) && sum() === 39000, 'SĐT khác không bị ảnh hưởng', cart);
    await chay({ compPhone: '0912000111', phone: '0999888777' });
    chk(cart.some(i => i.name === MIB_TEN), 'chỉ xét người đặt — người đi cùng bị tắt vẫn áp', cart);
    ctTatDoi('0912000111', 'mib'); await sleep(200);
    chk(!(await fstore.collection('ct_bed_tat').doc('0912000111').get()).exists && /Chưa có SĐT/.test(document.getElementById('ct-tat-list').innerText), 'bật lại cả hai → xoá khỏi danh sách');
    document.getElementById('ct-tat-sdt').value = '12345'; ctTatThem(); await sleep(100);
    chk(!Object.keys(_ctTat).length, 'SĐT sai → không thêm');
    document.getElementById('ct-tat-sdt').value = '0912000111'; ctTatThem(); await sleep(300);
    ctTatXoa('0912000111'); await sleep(200);
    chk(!Object.keys(_ctTat).length, 'nút × → bỏ khỏi danh sách');
    return out;
  }));
  if (errs.length) ALL.push('FAIL lỗi trang POS: ' + errs.slice(0, 3).join(' | '));
  await p.close();

  // B) index: SĐT bị tắt cả hai
  ({ p, errs } = await mo(b, 'index.html', mockIdx, { width: 390, height: 844 }));
  ALL.push(...await p.evaluate(async () => {
    const out = []; const chk = (c, m, x) => out.push((c ? 'ok   ' : 'FAIL ') + m + (c || x === undefined ? '' : ' → ' + JSON.stringify(x)));
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const datGio = (s, e) => { const S = document.getElementById('book-start'), E = document.getElementById('book-end'); S.value = s; E.value = e; _bdFire(S); _bdFire(E); _bdSync(); };
    document.getElementById('login-screen').classList.add('hidden'); document.getElementById('main-app').classList.remove('hidden');
    curPhone = '0901234567'; userData = { name: 'Minh Anh', total_points: 0 }; showTab('bed'); await sleep(300);
    chk(!!document.getElementById('mib'), 'số bình thường → có thẻ Morning in Bed');
    await fstore.collection('ct_bed_tat').doc('0901234567').set({ nhom: true, mib: true });
    _ctTai('0901234567'); await sleep(200); datGio('09:00', '12:00'); await sleep(100);
    chk(!document.getElementById('mib') && !_tienGioBed().mib, 'tắt mib → không còn thẻ, giá giờ thường', _tienGioBed());
    _guestCount = 2; _bdSync();
    chk(!_nhomCo() && getComputedStyle(document.querySelector('#guest-btn-2 .gtag')).display === 'none' && getComputedStyle(document.querySelector('.bnp-b')).display === 'none',
      'tắt nhóm → không giảm 50%, ẩn nhãn «giờ đầu −50%» và dòng pill');
    await fstore.collection('ct_bed_tat').doc('0901234567').set({ nhom: false, mib: true });
    _ctTai('0901234567'); await sleep(200); datGio('14:00', '16:00');
    chk(_nhomCo() && getComputedStyle(document.querySelector('#guest-btn-2 .gtag')).display !== 'none', 'chỉ tắt mib → nhóm vẫn được giảm');
    curPhone = '0902222333'; _ctTai('0902222333'); await sleep(200); datGio('09:00', '12:00');
    chk(!!document.getElementById('mib') && _tienGioBed().mib, 'số khác → thẻ Morning in Bed hiện lại', _tienGioBed());
    return out;
  }));
  if (errs.length) ALL.push('FAIL lỗi trang index: ' + errs.slice(0, 3).join(' | '));
  ALL.forEach(x => console.log(x));
  const n = ALL.filter(x => x.startsWith('FAIL')).length; console.log('FAIL: ' + n + ' / ' + ALL.length);
  await b.close(); process.exit(n ? 1 : 0);
})();
