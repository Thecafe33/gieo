// 8 lỗi tìm thấy 26/12: khuyến mãi đổi lúc khách đang trả tiền, trần ly tặng, lượt đếm két, ghi chú lệch, quỹ đầu ca 0đ, phần thu dở.
//   node tools/noi_kho/ban_mau/e2e_ban_mau_tam_loi.js
'use strict';
const { chromium } = require('playwright'), moTrang = require('./mo_trang.js');
let loi = 0;
const kiem = (t, d, x) => { console.log((d ? '  ✓ ' : '  ✗ ') + t + (d ? '' : ' → ' + JSON.stringify(x === undefined ? null : x))); if (!d) loi++; };
const ngu = ms => new Promise(r => setTimeout(r, ms));
const KHOA = 'gg_thu_dang_do';

// Mỗi bài một trang riêng: Lan đã mở ca với quỹ 500.000đ, việc đầu ca đã xong.
async function bai(ten, f) {
  const br = await chromium.launch(), c = await br.newContext({ viewport: { width: 420, height: 860 } });
  await c.route(/^(https?|wss?):/, r => r.abort());
  const trang = await c.newPage();
  trang.on('pageerror', e => { console.log('pageerror', ten, String(e.message).slice(0, 200)); loi++; });
  const { p } = await moTrang(trang), E = (g, a) => p.evaluate(g, a);
  const vao = async () => {
    await p.waitForFunction(() => window.NoiKho && NoiKho.bat && NoiKho.caSanSang && NoiKho.menuSanSang, null, { timeout: 30000 }); await ngu(500);
    await E(() => { window.__t = []; const g = window.toast; window.toast = m => { __t.push(String(m)); g(m); }; dongChao(); document.querySelectorAll('[id^=o-]:not(.an)').forEach(n => dongLop(n.id)); }); await ngu(400);
  };
  const taiLai = async () => { await ngu(1200); await E(() => { window.__cu = 1; setTimeout(() => location.reload(), 0); }); await p.waitForFunction(() => !window.__cu && !!window.FB_MAU, null, { timeout: 30000 }); };
  try {
    await vao();
    await E(async () => {
      const k = PosGoc.vnDate().toISOString().slice(0, 10), t = PosGoc.vnDate(Date.now() - 3600000).toISOString(), F = NoiKho.st;
      await F.collection('employee_shifts_gieogieo').doc(k + '_nv1').set({ employeeId: 'nv1', employeeName: 'Lan', businessDate: k, checkedInAt: t, checkedOutAt: null, roles: ['barista'] });
      await F.collection('daily_openings_gieogieo').doc(k).set({ businessDate: k, openingCash: 500000, denominations: {}, staff: 'Lan', staffEmployeeId: 'nv1', createdAt: t, expiryCheckedAt: t, shiftInventoryOpenAt: t, checklistDone: ['v0','v1','v2'].map(id => ({ id, label: id, checkedAt: t, staff: 'Lan', staffEmployeeId: 'nv1' })) });
      for (const id of ['ly_m', 'ly_l']) { await F.collection('inventory_items_gieogieo').doc(id).update({ demLy: false }); await F.collection('refill_rules_gieogieo').doc('dem_' + id).update({ active: false }); }
      await F.collection('shift_segments_gieogieo').doc(k + '_1').set({ businessDate: k, seq: 1, custodianId: 'nv1', custodianName: 'Lan', startAt: t, startType: 'open', startCash: 500000, status: 'open', createdAt: t });
    });
    const vaoCa = async () => { await vao(); await E(() => { CA.buoc = 5; }); };
    await taiLai(); await vaoCa();
    await f({ p, E, taiLai, vao, vaoCa });
  } catch (e) { kiem(ten + ': chạy hết kịch bản', false, e.message.slice(0, 300)); }
  await br.close();
}
const gio = (E, ds) => E(ds => { ds.forEach(([id, n]) => { for (let i = 0; i < n; i++) { monDangChon = monOf(id); themMon('M'); } }); cups().forEach(c => { c.l.ice[c.n] = 'c'; }); veTT(); moMan('m-tt'); }, ds);
const km = (E, v) => E(v => NoiKho.db.ref('togoSettings_gieogieo').update(v).then(() => 1), v);
const bill = E => E(async () => { const k = PosGoc.vnDate().toISOString().slice(0, 10).replace(/-/g, '/'); return Object.values((await NoiKho.db.ref('orders_gieogieo/' + k).once('value')).val() || {}); });
const ckVe = E => E(() => NoiKho.db.ref('bank_confirmations/' + CK.ma).set({ amount: CK.tien }).then(() => 1));
const chonQuaDau = async E => { await E(() => moQua('km')); await ngu(300); await E(() => { document.querySelector('#qua-ds .qua').click(); xacQua(); }); await ngu(700);
  await E(() => { cups().forEach(c => { c.l.ice[c.n] = 'c'; }); document.querySelectorAll('[id^=o-]:not(.an)').forEach(n => dongLop(n.id)); veTT(); }); await ngu(400); };
const GIAM = { gift: { enabled: false }, discount: { enabled: true, minQty: 2, pct: 10, maxAmt: 0 } };
const dem = async (E, k, so) => { await E(([k, so]) => { document.querySelectorAll('#ca-cuon input[id^=ms-]').forEach(i => { const d = Number(i.id.slice(3)), n = Math.floor(so / d); so -= n * d; i.value = n; doiMenh(k, d, 0); }); }, [k, so]); };
const nopDem = async (E, so) => { await dem(E, 'ket', so); await E(() => { __t = []; xacKetCa(); }); await ngu(1900); };
const so = E => E(async () => (await NoiKho.st.collection('daily_closings_gieogieo').doc(PosGoc.vnDate().toISOString().slice(0, 10)).get()).data() || {});
const vaoKet = async E => {
  await E(async () => { const r = NoiKho.st.collection('employee_shifts_gieogieo').doc(PosGoc.vnDate().toISOString().slice(0, 10) + '_nv1'); if (!(await r.get()).data().checkedOutAt) await r.update({ checkedOutAt: PosGoc.vnDate().toISOString() }); });
  await E(() => { moCa(); }); await ngu(1000); await E(() => { caBatDauKet(); }); await ngu(1800);
};
const themBill = (E, n) => E(async n => {        // máy khác vừa bán thêm một bill tiền mặt 30.000đ (chép bill đã có, đổi định danh)
  const k = PosGoc.vnDate().toISOString().slice(0, 10).replace(/-/g, '/'), cu = Object.values((await NoiKho.db.ref('orders_gieogieo/' + k).once('value')).val())[0];
  await NoiKho.db.ref('orders_gieogieo/' + k + '/s' + Date.now() + '_zz1' + n).set({ ...cu, createdAt: PosGoc.vnDate().toISOString(), billCode: '#9' + n, gui: 'abcdefgh1' + n });
}, n);
// Chuyển khoản đã về mà chưa lưu được, rồi tắt app → còn phần thu dở.
const thuDo = async (E, ds) => { await gio(E, ds); if (ds.quaDau) await chonQuaDau(E);
  await E(() => { NoiKho.banHang = () => Promise.reject(new Error('thử')); NoiKho.hoiLai = () => new Promise(() => {}); chonPT('bank'); }); await ngu(400);
  const tien = await E(() => CK.tien); await ckVe(E); await ngu(1500); return tien; };

const BAI = [
  ['1', async ({ E }) => {
    await gio(E, [['ts', 5]]); await chonQuaDau(E);
    await E(() => { chonPT('bank'); }); await ngu(400);
    await km(E, { gift: { enabled: false } }); await ngu(500); await ckVe(E); await ngu(2500);
    const b = await bill(E);
    kiem('1. tắt «mua 5 tặng 1» lúc khách đang quét QR: bill vẫn lưu đủ 6 ly, đúng 150.000đ', b.length === 1 && b[0].total === 150000 && b[0].itemsArray.reduce((a, c) => a + c.qty, 0) === 6 && await E(() => soLy()) === 0, b);
    await gio(E, [['ts', 5]]);
    kiem('1. đơn sau: hết luật tặng', await E(() => !conQuaKm()));
  }],
  ['1b', async ({ E, taiLai, vao }) => {
    const ds = [['ts', 5]]; ds.quaDau = true;
    const tien = await thuDo(E, ds);
    await km(E, { gift: { enabled: false }, discount: { enabled: true, minQty: 2, pct: 50, maxAmt: 0 } });
    await taiLai(); await vao(); await ngu(2500);
    const b = await bill(E);
    kiem('1. tắt app lúc bill chưa lưu, khuyến mãi đã đổi: mở lại vẫn đúng số đã thu và đủ ly tặng', b.length === 1 && b[0].total === tien && b[0].itemsArray.reduce((a, c) => a + c.qty, 0) === 6, [tien, b]);
    await gio(E, [['ts', 2]]);
    kiem('1. lưu xong thì về luật hiện hành', await E(() => tongCuoi()) === 30000, await E(() => tongCuoi()));
  }],
  ['2', async ({ E }) => {
    await km(E, GIAM); await ngu(500); await gio(E, [['ts', 2]]);
    await E(() => { chonPT('bank'); }); await ngu(400); await km(E, { discount: { enabled: false } }); await ngu(500); await ckVe(E); await ngu(2500);
    const b = await bill(E);
    kiem('2. đổi giảm giá lúc chờ chuyển khoản: bill bằng số trên QR', b.length === 1 && b[0].total === 54000, b.map(x => x.total));
    await km(E, GIAM); await ngu(500); await gio(E, [['ts', 2]]);
    await E(() => { chonPT('cash'); }); await ngu(400); await km(E, { discount: { enabled: false } }); await ngu(500); await E(() => { xongTien(); }); await ngu(2500);
    const t = (await bill(E)).find(x => x.method === 'TIỀN MẶT');
    kiem('2. đổi giảm giá lúc thu tiền mặt: bill bằng số trên màn, không âm tiền thối', t && t.total === 54000 && t.cashGiven === 54000 && !t.cashChange, t);
    await gio(E, [['ts', 1]]); await km(E, GIAM); await ngu(500);
    await E(() => { doiSl(gio[0].k, -1); }); await ngu(300); await gio(E, [['ts', 2]]);
    kiem('2. bớt hết món rồi bán lại: áp luật mới', await E(() => tongCuoi()) === 54000, await E(() => tongCuoi()));
  }],
  ['3', async ({ E }) => {
    await gio(E, [['ts', 5]]);
    const ds = () => E(() => { moQua('km'); return [...document.querySelectorAll('#qua-ds .qua small')].map(x => Number(x.textContent.replace(/→.*/, '').replace(/^\D*/, '').replace(/\D/g, ''))); });
    const truoc = await ds(); await E(() => { quaDeSau(); }); await ngu(500);
    await E(() => { $('sdt').value = Object.keys(KHACH)[0]; timKhach(); }); await ngu(900);
    await E(() => { freeKhong(freeDs.slice()); dongLop('o-free1'); veTT(); }); await ngu(300);
    const sau = await ds();
    kiem('3. đã trả lời topping tặng: vẫn chỉ hiện ly tặng không đắt hơn ly rẻ nhất đã mua', truoc.length > 0 && sau.length === truoc.length && Math.max(...sau) <= 30000, [truoc, sau]);
  }],
  ['4', async ({ E }) => {
    await gio(E, [['ts', 1]]); await E(() => { chonPT('cash'); }); await ngu(300); await E(() => { xongTien(); }); await ngu(2000);
    await vaoKet(E); await nopDem(E, 530000);
    let s = await so(E); kiem('4. đếm khớp lần đầu: chốt', s.status === 'cash_passed', s.status);
    await themBill(E, 1); await ngu(800); await vaoKet(E);
    kiem('4. có bill mới: hỏi đếm lại, chưa phải lần cuối', await E(() => CA.lan === 0 && !!$('ms-500000')));
    await nopDem(E, 540000); s = await so(E);
    kiem('4. đếm nhầm một lần: chưa chốt, còn lần nữa', s.status === 'pending' && s.finalVariance === 0 && /còn 1 lần/.test((await E(() => __t)).join()), [s.status, s.finalVariance]);
    await vaoKet(E);
    kiem('4. thoát ra vào lại: vẫn nhắc đây là lần cuối', await E(() => CA.lan === 1 && /lần đếm cuối/.test($('ca-lech').innerText)));
    await nopDem(E, 560000); s = await so(E);
    kiem('4. đếm lại đúng: khớp, vết các lần cũ còn đủ', s.status === 'cash_passed' && s.finalVariance === 0 && s.attempts.length === 3 && s.attemptCount === 2, s);
    await themBill(E, 2); await ngu(800); await vaoKet(E); await nopDem(E, 540000); await nopDem(E, 540000); s = await so(E);
    kiem('4. vòng mới vẫn chỉ được 2 lần', s.status === 'cash_variance_recorded' && s.finalVariance === -50000 && s.attemptCount === 2, s);
  }],
  ['5', async ({ E }) => {
    await vaoKet(E); await nopDem(E, 480000);
    await E(() => { const t = document.querySelector('#ca-cuon textarea'); t.value = '  Thối nhầm khách 20k '; t.dispatchEvent(new Event('input', { bubbles: true })); });
    await nopDem(E, 480000);
    const s = await so(E), d = await E(async () => (await NoiKho.st.collection('shift_segments_gieogieo').doc(PosGoc.vnDate().toISOString().slice(0, 10) + '_1').get()).data());
    kiem('5. ghi chú chênh lệch vào sổ kết ca và đoạn ca', s.varianceNote === 'Thối nhầm khách 20k' && s.attempts[1].note === s.varianceNote && d.varianceNote === s.varianceNote, [s.varianceNote, d.varianceNote]);
  }],
  ['6', async ({ E, taiLai, vao }) => {
    await E(async () => {
      const k = PosGoc.vnDate().toISOString().slice(0, 10), q = PosGoc.vnDate(Date.now() - 86400000).toISOString().slice(0, 10), F = NoiKho.st;
      await F.collection('daily_openings_gieogieo').doc(k).delete(); await F.collection('shift_segments_gieogieo').doc(k + '_1').delete();
      await F.collection('daily_closings_gieogieo').doc(q).set({ businessDate: q, status: 'closed', retainedAmount: 0, handedOverAmount: 500000 }, { merge: true });
    });
    await taiLai(); await vao();
    const kyPin = async () => { await E(() => { if (!$('o-pin').classList.contains('an')) { $('pin-nhap').value = '1111'; xacPin(); } }); };
    await E(() => { moCa(); }); await ngu(500); await E(() => { caMo(); }); await ngu(600); await kyPin(); await ngu(1200); await dem(E, 'mo', 0);
    kiem('6. quỹ 0đ: nút mở ca bấm được', await E(() => !$('ca-ok').disabled && $('ca-tong').textContent.startsWith('0')));
    await E(() => { moCaXong(); }); await ngu(700);
    await kyPin(); await ngu(3000);
    const r = await E(async () => { const k = PosGoc.vnDate().toISOString().slice(0, 10), F = NoiKho.st; return [(await F.collection('daily_openings_gieogieo').doc(k).get()).data(), (await F.collection('shift_segments_gieogieo').doc(k + '_1').get()).data(), CA.tt, $('ca-cuon').innerText.slice(0, 80)]; });
    kiem('6. hôm trước giao hết: mở được ca, quỹ 0đ, không báo lệch', r[0] && r[0].openingCash === 0 && r[0].prevVariance === 0 && r[1] && r[1].startCash === 0 && r[2] === 'mo', r);
  }],
  ['7', async ({ E, p, taiLai }) => {
    await thuDo(E, [['cpm', 1]]); await taiLai();
    await p.waitForFunction(() => window.NoiKho && NoiKho.daLuu && NoiKho.caSanSang && NoiKho.menuSanSang, null, { timeout: 30000, polling: 5 });
    const r = await E(async () => {
      const g = NoiKho.daLuu; NoiKho.daLuu = async (...a) => { await new Promise(r => setTimeout(r, 1500)); return g(...a); };   // mạng chậm
      dongChao(); CA.buoc = 5; await new Promise(r => setTimeout(r, 500));
      moSize('mt'); const mo = !$('o-size').classList.contains('an'); monDangChon = monOf('mt'); themMon('M');
      const luc = gio.length; await new Promise(r => setTimeout(r, 3500));
      moSize('mt'); themMon('M'); return { mo, luc, sau: gio.map(l => l.id) };
    });
    const b = await bill(E);
    kiem('7. mở lại app còn phần thu dở: chưa nhận món mới cho tới khi lưu xong', !r.mo && r.luc === 0, r);
    kiem('7. lưu xong: bill cũ đúng 29.000đ, bấm món bình thường', b.length === 1 && b[0].total === 29000 && r.sau.join() === 'mt', [b.map(x => x.total), r]);
  }],
  ['8', async ({ E, taiLai, vao, vaoCa }) => {
    const tien = await thuDo(E, [['cpm', 1]]);
    // Máy đổi sang quán khác rồi bán một đơn chuyển khoản, sau đó về lại quán cũ (đổi tên quán trong phần dở để giả việc đổi quán).
    const doi = q => E(async ([K, q]) => {
      const r = JSON.parse(localStorage.getItem(K)); r.quan = q; localStorage.setItem(K, JSON.stringify(r));
      await new Promise((ok, hong) => { const m = indexedDB.open('gg_thu_do', 1); m.onsuccess = () => { const t = m.result.transaction('r', 'readwrite'); t.objectStore('r').clear(); t.oncomplete = () => { m.result.close(); ok(); }; }; m.onerror = hong; });
    }, [KHOA, q]);
    const nay = await E(() => NoiKho.quan.storeId);
    await doi('gg99'); await taiLai(); await vaoCa();
    const cat = await E(([K]) => [localStorage.getItem(K), !!localStorage.getItem(K + '__gg99')], [KHOA]);
    kiem('8. phần dở của quán khác: không lẫn vào quán này, cất riêng', !cat[0] && cat[1] && (await bill(E)).length === 0, cat);
    await gio(E, [['ts', 1]]); await E(() => { chonPT('bank'); }); await ngu(400); await ckVe(E); await ngu(2500);
    kiem('8. bán tiếp ở quán này: phần dở của quán kia còn nguyên', (await bill(E)).length === 1 && await E(([K]) => JSON.parse(localStorage.getItem(K + '__gg99')).tong, [KHOA]) === tien);
    // Về quán cũ: ngăn của quán đang gắn được mở lại và lưu thành bill.
    await E(([K, nay]) => { const r = JSON.parse(localStorage.getItem(K + '__gg99')); r.quan = nay; localStorage.setItem(K + '__' + nay, JSON.stringify(r)); localStorage.removeItem(K + '__gg99'); }, [KHOA, nay]);
    await taiLai(); await vao(); await ngu(2500);
    const b = await bill(E);
    kiem('8. về lại quán cũ: tự lưu thành bill, dọn ngăn', b.length === 2 && b.some(x => x.total === tien) && await E(([K]) => !Object.keys(localStorage).some(k => k.startsWith(K)), [KHOA]), b.map(x => x.total));
  }]
];
(async () => {
  const chon = process.argv[2], ds = BAI.filter(b => !chon || b[0] === chon);
  for (let i = 0; i < ds.length; i += 5) await Promise.all(ds.slice(i, i + 5).map(b => bai(...b)));
  console.log(loi ? 'HỎNG ' + loi : 'TẤT CẢ ĐẠT'); process.exit(loi ? 1 : 0);
})();
