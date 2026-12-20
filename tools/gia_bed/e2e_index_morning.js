// E2E index.html (app khách TC33): Morning in Bed 20/12 — thẻ khung sáng ở tab Đặt bed (trong form khi ngày chọn còn đặt được,
// lên đầu tab kèm dòng «không áp dụng» khi không), giá giờ bed 39K ở thẻ Gọi món, lịch mang mib, không cộng giảm 50% nhóm,
// popup khi giờ bắt đầu còn chưa tới 10 phút. Firebase giả (tools/tet/e2e/mockfb.js + rtmem.js), đồng hồ cố định, chặn mạng ngoài.
//   node tools/gia_bed/e2e_index_morning.js
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..'), E2E = path.join(ROOT, 'tools/tet/e2e/');
let mock = fs.readFileSync(E2E + 'mockfb.js', 'utf8').replace('update(d){ FS[key][id]=', 'update(d){ FS[key]=FS[key]||{}; FS[key][id]=');
mock += "\nfirebase.firestore.FieldValue={delete(){return null;},serverTimestamp(){return null;},increment(n){return n;},arrayUnion(){return [];}};\n";
mock += fs.readFileSync(E2E + 'rtmem.js', 'utf8');

async function moTrang(b, isoUtc) {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  await p.clock.install({ time: new Date(isoUtc) });
  const errs = []; p.on('pageerror', e => { if (!/updateClock|innerText/.test(e.message)) errs.push(e.message); }); p.on('dialog', d => d.accept());
  await p.route('**/*', r => { const u = r.request().url();
    if (u.includes('firebase-app-compat')) return r.fulfill({ contentType: 'application/javascript', body: mock });
    if (u.includes('firebasejs')) return r.fulfill({ contentType: 'application/javascript', body: '' });
    if (u.startsWith('file:') || u.startsWith('data:')) return r.continue(); return r.abort(); });
  await p.goto('file://' + ROOT + '/index.html').catch(() => {}); await p.waitForTimeout(1500);
  await p.evaluate(() => {
    document.getElementById('login-screen').classList.add('hidden'); document.getElementById('main-app').classList.remove('hidden');
    curPhone = '0901234567'; userData = { name: 'Minh Anh', total_points: 12000 }; showTab('bed');
    const _c = fstore.collection.bind(fstore);
    fstore.collection = n => { const c = _c(n), _d = c.doc.bind(c); c.doc = id => { const r = _d(id); if (!r.onSnapshot) r.onSnapshot = cb => { r.get().then(cb); return () => {}; }; return r; }; return c; };
  });
  await p.waitForTimeout(400);
  return { p, errs };
}
const HAM = () => {
  window.__out = []; window.chk = (c, m, x) => __out.push((c ? 'ok   ' : 'FAIL ') + m + (c || x === undefined ? '' : ' → ' + JSON.stringify(x)));
  window.sleep = ms => new Promise(r => setTimeout(r, ms));
  window.the = () => { const e = document.getElementById('mib'); return e ? { vt: e.classList.contains('dau') ? 'dau' : 'trong', on: e.classList.contains('on'), chu: e.innerText.replace(/\s+/g, ' ') } : null; };
  window.datGio = (d, s, e) => { const D = document.getElementById('book-date'), S = document.getElementById('book-start'), E = document.getElementById('book-end');
    if (d) { D.value = d; _bdFire(D); } S.value = s; E.value = e; _bdFire(S); _bdFire(E); _bdSync(); };
  window.lich = () => { const out = []; (function w(o) { Object.keys(o || {}).forEach(k => { const v = o[k]; if (v && v.phone) out.push(v); else if (v && typeof v === 'object') w(v); }); })(__RT2.tree().bedBookings); return out; };
  window.chuanBiDat = n => { document.getElementById('agree-rules').checked = true; _guestCount = n || 1;
    _poPendingPreorder = { items: [{ name: 'Bạc xỉu', size: 'M', price: 29000, qty: 1 }, { name: 'Trà đào', size: 'M', price: 35000, qty: 1 }].slice(0, n || 1) };
    const c = document.getElementById('book-cname'); if (c) c.value = 'Lan'; };
};

(async () => {
  const b = await chromium.launch(); const ALL = [];
  // A) Chủ nhật 20/12 15:00 → thẻ lên đầu, bấm «Đặt sáng mai» → T2 21/12 9:00–12:00, 39K; lịch nhóm 2 người mang mib, không giamNhom
  let { p, errs } = await moTrang(b, '2026-12-20T08:00:00Z');
  ALL.push(...await p.evaluate(async H => { eval(H);
    let t = the();
    chk(t && t.vt === 'dau' && /không áp dụng cho hôm nay/.test(t.chu) && /Đặt sáng mai/.test(t.chu), 'CN → thẻ trên đầu tab: «Hiện không áp dụng cho hôm nay» + «Đặt sáng mai»', t);
    chk(document.getElementById('mib').previousElementSibling.tagName === 'H3', 'thẻ nằm ngay dưới tiêu đề, ngoài form đặt');
    document.querySelector('#mib .mib-btn').click(); await sleep(300);
    t = the();
    chk(document.getElementById('book-date').value === '2026-12-21' && document.getElementById('book-start').value === '09:00' && document.getElementById('book-end').value === '12:00',
      'bấm → ngày 21/12, 9:00–12:00', [document.getElementById('book-date').value, document.getElementById('book-start').value, document.getElementById('book-end').value]);
    chk(t.vt === 'trong' && t.on && /Đã áp dụng/.test(t.chu) && document.getElementById('mib').previousElementSibling.id === 'bd-sum', 'thẻ về trong form, «Đã áp dụng»', t);
    chk(JSON.stringify(_tienGioBed()) === JSON.stringify({ gio: 3, tien: 39000, mib: true }), 'tiền giờ bed 3 giờ = 39.000', _tienGioBed());
    chuanBiDat(2); poInlineUpdatePreview(); _bdSync(); await sleep(100);
    const pv = document.getElementById('po-inline-items-preview').innerText;
    chk(/Morning in Bed/.test(pv) && /39\.000đ/.test(pv) && !/Giảm 50%/.test(pv) && /103\.000đ/.test(pv), 'thẻ Gọi món: dòng Morning in Bed 39.000, không giảm nhóm, tạm tính 103.000', pv);
    chk(_nhomDuDk() && !_nhomCo(), 'nhóm đủ điều kiện nhưng không được cộng giảm 50%');
    datGio(null, '09:00', '13:00'); chk(_tienGioBed().tien === 69000, '9:00–13:00 → 39K + 30K = 69.000', _tienGioBed());
    datGio(null, '09:00', '10:30'); chk(!_tienGioBed().mib && _nhomCo() && /giá tốt hơn/.test(the().chu), '9:00–10:30 nhóm: giảm nhóm rẻ hơn → giữ giảm 50%, thẻ báo «giá tốt hơn»', [_tienGioBed(), the()]);
    datGio(null, '10:00', '12:00'); chk(!_tienGioBed().mib && /khung giờ này/.test(the().chu), 'bắt đầu 10:00 → «Không áp dụng cho khung giờ này»', the());
    datGio('2026-12-24', '09:00', '12:00'); t = the(); chk(t.vt === 'dau' && /ngày này/.test(t.chu) && !_tienGioBed().mib, '24/12 → thẻ lên đầu, không áp', t);
    datGio('2026-12-21', '09:00', '12:00'); chuanBiDat(2); handleBooking(); await sleep(2500);
    const L = lich(); chk(L.length === 1 && L[0].mib === 39000 && !L[0].giamNhom && L[0].start === '09:00', 'đặt → lịch mang mib 39000, không giamNhom', L);
    return __out;
  }, '(' + HAM + ')()'));
  ALL.push(...errs.map(e => 'FAIL lỗi trang: ' + e)); await p.close();

  // B) Thứ 2 21/12 9:31 → giờ sớm nhất 9:45; chọn 9:30 → popup, «Đổi sang 9:45» → lịch 9:45 mang mib
  ({ p, errs } = await moTrang(b, '2026-12-21T02:31:00Z'));
  ALL.push(...await p.evaluate(async H => { eval(H);
    let t = the();
    chk(t && t.vt === 'trong' && /sớm nhất 9:45/.test(t.chu), 'T2 9:31 → thẻ trong form, «Bắt đầu sớm nhất 9:45»', t);
    document.querySelector('#mib .mib-btn').click(); await sleep(200);
    chk(document.getElementById('book-start').value === '09:45' && the().on, 'bấm → 9:45–12:00, đã áp dụng', document.getElementById('book-start').value);
    datGio(null, '09:30', '12:00'); chk(!_tienGioBed().mib, 'tự sửa 9:30 (chưa tới 10 phút) → chưa được 39K', _tienGioBed());
    chuanBiDat(1); handleBooking(); await sleep(400);
    const ov = document.getElementById('modal-overlay');
    chk(!ov.classList.contains('hidden') && /đặt trước ít nhất 10 phút/.test(ov.innerText) && document.getElementById('modal-btn-main').textContent === 'Đổi sang 9:45', 'popup «Morning in Bed» đề nghị đổi sang 9:45', ov.innerText);
    document.getElementById('modal-btn-main').click(); await sleep(2500);
    const L = lich(); chk(L.length === 1 && L[0].start === '09:45' && L[0].mib === 39000, '«Đổi sang 9:45» → lịch 9:45–12:00 mang mib', L);
    return __out;
  }, '(' + HAM + ')()'));
  ALL.push(...errs.map(e => 'FAIL lỗi trang: ' + e)); await p.close();

  // C) Thứ 2 21/12 9:31, chọn «Vẫn đặt 9:32» → lịch không mib; 9:50 → thẻ lên đầu «khung giờ này»
  ({ p, errs } = await moTrang(b, '2026-12-21T02:31:00Z'));
  ALL.push(...await p.evaluate(async H => { eval(H);
    datGio('2026-12-21', '09:32', '11:00'); chuanBiDat(1); handleBooking(); await sleep(400);
    chk(document.getElementById('modal-btn-sub').textContent === 'Vẫn đặt 9:32', 'popup có nút «Vẫn đặt 9:32»');
    document.getElementById('modal-btn-sub').click(); await sleep(2500);
    const L = lich(); chk(L.length === 1 && L[0].start === '09:32' && !L[0].mib, '«Vẫn đặt» → lịch tính giá giờ (không mib)', L);
    return __out;
  }, '(' + HAM + ')()'));
  ALL.push(...errs.map(e => 'FAIL lỗi trang: ' + e)); await p.close();
  ({ p, errs } = await moTrang(b, '2026-12-21T02:50:00Z'));
  ALL.push(...await p.evaluate(async H => { eval(H);
    const t = the(); chk(t && t.vt === 'dau' && /khung giờ này/.test(t.chu) && /Đặt sáng mai/.test(t.chu), 'T2 9:50 → thẻ lên đầu «Hiện không áp dụng cho khung giờ này» + «Đặt sáng mai»', t);
    return __out;
  }, '(' + HAM + ')()'));
  ALL.push(...errs.map(e => 'FAIL lỗi trang: ' + e)); await p.close();

  // D) Sau khi chương trình kết thúc (1/2/2027) → không còn thẻ
  ({ p, errs } = await moTrang(b, '2027-02-01T01:00:00Z'));
  ALL.push(...await p.evaluate(async H => { eval(H);
    chk(!document.getElementById('mib'), 'từ 1/2/2027 → không hiện thẻ'); return __out;
  }, '(' + HAM + ')()'));
  ALL.push(...errs.map(e => 'FAIL lỗi trang: ' + e)); await p.close();

  ALL.forEach(x => console.log(x));
  const n = ALL.filter(x => x.startsWith('FAIL')).length; console.log('FAIL: ' + n + ' / ' + ALL.length);
  await b.close(); process.exit(n ? 1 : 0);
})();
