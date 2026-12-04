// E2E pos.html (TC33): nợ phí bed gắn cho cả nhóm — B đặt lịch, A (người đi cùng cũ) đang nợ → dòng nợ của A vào bill của B;
// thanh toán xong xoá nợ ở hồ sơ A (trả 1 lần). Firebase giả (tools/tet/e2e/mockfb.js), chặn mạng ngoài.
//   node tools/no_nhom/e2e_pos_no_nhom.js
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..');
let mock = fs.readFileSync(path.join(ROOT, 'tools/tet/e2e/mockfb.js'), 'utf8').replace('update(d){ FS[key][id]=', 'update(d){ FS[key]=FS[key]||{}; FS[key][id]=');
mock += "\nfirebase.database.ServerValue={TIMESTAMP:0}; firebase.firestore.FieldValue={delete(){return null;},serverTimestamp(){return null;},increment(n){return n;},arrayUnion(){return [];}};";
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1366, height: 820 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.dismiss());
  await p.route('**/*', r => { const u = r.request().url();
    if (u.includes('firebase-app-compat')) return r.fulfill({ contentType: 'application/javascript', body: mock });
    if (u.includes('firebasejs')) return r.fulfill({ contentType: 'application/javascript', body: '' });
    if (u.startsWith('file:')) return r.continue(); return r.abort(); });
  await p.goto('file://' + ROOT + '/pos.html'); await p.waitForTimeout(2500);
  const R = await p.evaluate(async () => {
    const out = []; const chk = (c, m, x) => out.push((c ? 'ok   ' : 'FAIL ') + m + (c || x === undefined ? '' : ' → ' + JSON.stringify(x)));
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const A = '0901000001', B = '0902000002', C = '0903000003';
    const C_ = id => fstore.collection('customers').doc(id);
    await C_(A).set({ name: 'An', pendingCancelFee: 20000, pendingCleanFee: 30000 });
    await C_(B).set({ name: 'Bình' });
    await C_(C).set({ name: 'Chi', pendingBedPickFee: 25000 });
    await sleep(100);
    chk(typeof BedNoNhom === 'object' && BedNoNhom.VERSION === 1, 'pos.html nạp bed_no_nhom.v1.js');
    // trước kia A đặt, B đi cùng → nối nhóm
    await BedNoNhom.ghiNhom(fstore, A, B, '2026-11-20');
    cart = []; resetDebtState(); window.showAppModal = function (t, m) { window.__modal = m; };
    scanAndAddDebt(B); await sleep(300);
    const lines = cart.filter(i => i.name.indexOf('Nợ cũ:') === 0);
    chk(lines.length === 2 && lines.reduce((s, i) => s + i.price, 0) === 50000 && lines.every(i => /đi cùng …0001/.test(i.name)), 'B đặt / thanh toán → bill có 2 dòng nợ của A (huỷ muộn 20K + vệ sinh 30K)', lines.map(i => i.name));
    chk(/nợ của An/.test(window.__modal || ''), 'cảnh báo nợ ghi rõ nợ của ai', window.__modal);
    // lịch đang mở của B ghi C đi cùng → cộng thêm nợ của C
    cart = []; resetDebtState(); scanAndAddDebt(B, false, 'Chi ' + C); await sleep(300);
    chk(cart.filter(i => i.name.indexOf('Nợ cũ:') === 0).length === 3, 'lịch đang mở có C đi cùng → cộng cả nợ chọn ô bed của C');
    // thanh toán: đơn chỉ còn 2 dòng của A (nhân viên xoá dòng của C) → xoá nợ A, giữ nợ C
    const items = cart.filter(i => !/…0003/.test(i.name)).map(i => ({ name: i.name, price: i.price, qty: 1 }));
    clearDebtAfterPayment({ itemsArray: items }); await sleep(200);
    const a = (await C_(A).get()).data(), c = (await C_(C).get()).data();
    chk(a.pendingCancelFee === 0 && a.pendingCleanFee === 0, 'thanh toán xong → xoá nợ ở hồ sơ A (trả 1 lần là xong)', a);
    chk(c.pendingBedPickFee === 25000, 'dòng nợ của C bị bỏ khỏi bill → nợ C giữ nguyên', c);
    cart = []; resetDebtState(); scanAndAddDebt(A); await sleep(300);
    chk(cart.filter(i => i.name.indexOf('Nợ cũ:') === 0).length === 0, 'A đặt lại sau đó → không bị thu lần 2');
    return out;
  });
  R.forEach(x => console.log(x));
  if (errs.length) console.log('Lỗi trang:', errs.slice(0, 3).join(' | '));
  const n = R.filter(x => x.startsWith('FAIL')).length; console.log('FAIL: ' + n + ' / ' + R.length);
  await b.close(); process.exit(n ? 1 : 0);
})();
