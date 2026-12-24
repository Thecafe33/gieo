// «Nên nấu» theo bộ dự báo của Engine 3, trên quầy v35 + Firebase giả lập. Lịch sử CHỈ có bill của lõi bán mới (sổ BTP cũ trống):
// đúng tình huống sau khi chuyển hẳn sang quầy mới, lúc cách cũ mất dữ liệu rồi tắt.
// Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../noi_kho/e2e_noi_du_bao.js"
process.env.TZ = 'Asia/Ho_Chi_Minh';
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../..');
const SDK = process.env.FIREBASE_SDK || path.join(ROOT, 'node_modules/firebase');
const RT = 9123, FS = 8188, NS = 'demo-gieo-default-rtdb';
const ngu = ms => new Promise(r => setTimeout(r, ms));
const rest = async (method, p, body) => {
  const r = await fetch(`http://127.0.0.1:${RT}/${p}.json?ns=${NS}`, { method, headers: { Authorization: 'Bearer owner' }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
  if (!r.ok) throw new Error(method + ' ' + p + ' ' + r.status + ' ' + await r.text());
  return r.json();
};
let dat = 0, loi = 0;
const kiem = (ten, dung, ct) => { dung ? dat++ : loi++; console.log((dung ? 'ĐẠT ' : 'HỎNG') + ' ' + ten + (dung ? '' : ' — ' + JSON.stringify(ct))); };

const web = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', f.endsWith('.html') ? 'text/html; charset=utf-8' : 'text/javascript; charset=utf-8');
  r.end(fs.readFileSync(f));
});

const p2 = n => String(n).padStart(2, '0');
const VN = d => new Date((d || Date.now()) + 7 * 3600000);        // ngày theo giờ VN
const khoa = d => d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate());
const HOM_NAY = khoa(VN()), HOM_QUA = khoa(VN(Date.now() - 86400000));

const ngayTruoc = n => khoa(VN(Date.now() - n * 86400000));
const GIO_THU = Date.parse(HOM_NAY + 'T10:00:00+07:00');      // đồng hồ của trang đứng ở 10 giờ sáng để bài không phụ thuộc giờ chạy
// 28 ngày bán: thứ của HÔM NAY luôn đông gấp đôi. Trân châu nhịp trải đều, flan bán ít (để có lô khó bán kịp hạn).
const BILL = n => { const d = ngayTruoc(n), he = n % 7 === 0 ? 2 : 1, o = {};
  for (let h = 8; h <= 21; h++) { const luc = Date.parse(d + 'T' + p2(h) + ':30:00+07:00');
    o['bill_' + luc] = { gui: 'g' + n + '_' + h, ngay: d, luc, tong: 30000, trangThai: 'xong', truKho: { nl: {}, btp: { pearl: { x: 200 * he }, ...(h % 3 === 0 ? { flan: { y: 1 } } : {}) } } }; }
  return o; };
const DU_LIEU = () => ({
  prep_items_gieogieo: {
    pearl: { name: 'Trân châu', unit: 'g', batchYield: 1000, batchInputs: [], currentStock: 100, active: true, shelfLifeType: 'endOfDay' },
    flan: { name: 'Bánh flan', unit: 'cái', batchYield: 10, batchInputs: [], currentStock: 30, active: true, shelfLifeType: 'hours', shelfLifeHours: 24 }
  },
  prep_batches_gieogieo: {
    lo1: { prepId: 'pearl', prepName: 'Trân châu', status: 'active', qtyInitial: 1500, qtyRemaining: 100, batchCode: 'LO1', shelfLifeType: 'endOfDay', businessDate: HOM_NAY, unit: 'g' },
    // Hai lô hôm qua chưa ai đổ bỏ (một lô mở từ trước khi tem mang hạn): không phải hàng để bán, không được làm mất lời nhắc nấu.
    cu1: { prepId: 'pearl', prepName: 'Trân châu', status: 'active', qtyInitial: 5000, qtyRemaining: 5000, batchCode: 'CU1', shelfLifeType: 'endOfDay', businessDate: HOM_QUA, unit: 'g' },
    cu2: { prepId: 'pearl', prepName: 'Trân châu', status: 'active', qtyInitial: 5000, qtyRemaining: 5000, batchCode: 'CU2', shelfLifeType: 'endOfDay', businessDate: HOM_QUA, unit: 'g' },
    fl1: { prepId: 'flan', prepName: 'Bánh flan', status: 'active', qtyInitial: 30, qtyRemaining: 30, batchCode: 'FL1', shelfLifeType: 'hours', expiresAt: new Date(GIO_THU + 8 * 3600000).toISOString(), unit: 'cái' }
  }
});

(async () => {
  await new Promise(r => web.listen(0, '127.0.0.1', r));
  const WEB = 'http://127.0.0.1:' + web.address().port + '/Posgieo%202.0/chay_thu/thu_posgieo_moi_' + (process.env.VO || 'v35') + '.html';
  await rest('PUT', '.settings/rules', fs.readFileSync(path.join(ROOT, 'tools/loi_ghi/rules_thu.json'), 'utf8'));
  for (const n of ['orders_gieogieo', 'active_units_gieogieo', 'rev_marks_gieogieo', 'menu_gieogieo']) await rest('DELETE', n);
  await fetch(`http://127.0.0.1:${FS}/emulator/v1/projects/demo-gieo/databases/(default)/documents`, { method: 'DELETE' });
  await rest('PUT', 'menu_togo_gieogieo', { ts: { name: 'Trà sữa Gieo', priceM: 30000, priceL: 35000, type: 'Trà sữa' } });
  await rest('PUT', 'active_units_gieogieo', {
    pearl: { cu1: { code: 'CU1', unitBase: 5000, openedAt: GIO_THU - 90000000, capacity: 5000, unit: 'g', chgBase: 5000, rev: 1, han: HOM_QUA },
      cu2: { code: 'CU2', unitBase: 5000, openedAt: GIO_THU - 90000001, capacity: 5000, unit: 'g', chgBase: 5000, rev: 1 }, lo1: { code: 'LO1', unitBase: 100, openedAt: GIO_THU - 86400000, capacity: 1500, unit: 'g', chgBase: 100, rev: 1, han: HOM_NAY } },
    flan: { fl1: { code: 'FL1', unitBase: 30, openedAt: GIO_THU - 7200000, capacity: 30, unit: 'cái', chgBase: 30, rev: 1, han: GIO_THU + 8 * 3600000 } }
  });
  await rest('PUT', 'orders_gieogieo/' + HOM_NAY.replace(/-/g, '/'), Object.fromEntries(Object.entries(BILL(0)).filter(([, b]) => b.luc < GIO_THU)));   // 8h30, 9h30 đã bán ở máy KHÁC
  for (let n = 1; n <= 28; n++) await rest('PUT', 'orders_gieogieo/' + ngayTruoc(n).replace(/-/g, '/'), BILL(n));

  const br = await chromium.launch();
  const c = await br.newContext({ viewport: { width: 420, height: 860 } });
  await c.route('**/*', route => {
    const u = route.request().url();
    if (u.startsWith('https://www.gstatic.com/firebasejs/')) return route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(SDK, u.split('/').pop())) });
    if (u.startsWith('http://127.0.0.1') || u.startsWith('ws://127.0.0.1') || u.startsWith('data:') || u.startsWith('about:')) return route.continue();
    return route.abort();
  });
  await c.addInitScript(() => { if (!localStorage.getItem('gieo_store_v1') && !localStorage.getItem('thu_chua_gan')) localStorage.setItem('gieo_store_v1', JSON.stringify({ storeId: 'gg01', code: 'GG0001', name: 'Gieo Gieo 01' })); });
  await c.addInitScript(lech => { const D = Date; const now = () => D.now() + lech; window.Date = class extends D { constructor(...a) { super(...(a.length ? a : [now()])); } static now() { return now(); } }; }, GIO_THU - Date.now());
  const p = await c.newPage();
  p.on('pageerror', e => { console.log('pageerror', e.message); loi++; });
  p.on('console', m => { if (/^TOAST/.test(m.text()) || m.type() === 'error' || m.type() === 'warning') console.log(m.text().slice(0, 300)); });
  const URL_ = WEB + '?kho=emu&rt=' + RT + '&fs=' + FS;
  await p.goto(URL_); await p.waitForFunction(() => window.NoiKho); await p.evaluate(() => NoiKho.sanSang.then(() => true));
  await p.evaluate(async du => { for (const [c, docs] of Object.entries(du)) for (const [id, d] of Object.entries(docs)) await NoiKho.st.collection(c).doc(id).set(d); localStorage.removeItem('duBao_v1'); }, DU_LIEU());
  await p.goto(URL_);
  await p.waitForFunction(() => window.NoiKho && NoiKho.baoSanSang, null, { timeout: 30000 });
  await p.evaluate(() => { typeof dongChao === 'function' && dongChao(); const d = $('m-dn'); d && d.classList.add('an'); });
  await p.waitForFunction(() => NoiKho.goiY().lastAt > 0, null, { timeout: 30000 }).catch(() => {});

  const K = await p.evaluate(async () => { const K = await NoiKho.duBao(); return { use: K.use, days: K.days, err: K.err, errOld: K.errOld, why: K.why }; });
  kiem('học được từ bill mới dù sổ BTP cũ trống', K.days === 28, K);
  kiem('tự chấm: hơn cách cũ nên được dùng', K.use === 'moi' && K.err < K.errOld, K);
  const ton = await p.evaluate(() => NoiKho.goiY().list.map(x => [x.prepId, x.stock]));
  kiem('lô hết hạn không tính là còn hàng (cả lô chưa mang hạn trên tem)', JSON.stringify(ton) === '[["pearl",100]]', ton);
  const g = await p.evaluate(() => ({ list: NoiKho.goiY().list, du: NoiKho.goiY().du, chu: CB.nau }));
  const tc = g.list.find(x => x.prepId === 'pearl');
  // Cả ngày hôm nay thật cần 14 giờ × 400 = 5.600 g; trung vị kiểu cũ chỉ ra 2.800 g.
  kiem('nhận ra hôm nay là ngày đông gấp đôi', tc && tc.dayEst > 4300 && tc.dayEst < 6200, tc);
  kiem('chuông: nên nấu trân châu, có nói lý do theo thứ', g.chu.length === 1 && /Trân châu — nấu/.test(g.chu[0][0]) && /thường bán hơn/.test(g.chu[0][1]), g.chu);
  await p.evaluate(() => moCb()); await ngu(2500);
  const chu = await p.evaluate(() => $('cb-than').innerText);
  kiem('chuông: báo flan khó bán kịp hạn, đúng giờ hết hạn', /Nên bán trước \(1\)/.test(chu) && /Bánh flan\n/.test(chu) && !/dư ~/.test(chu) && /lúc 18h00/.test(chu), chu);
  kiem('«Nên bán trước» không cộng vào số trên chuông', await p.evaluate(() => document.querySelector('.bnp .tr em').textContent === String(CB.het.length + CB.nau.length + HAN.length)));
  if (process.env.ANH_DIR) await p.screenshot({ path: path.join(process.env.ANH_DIR, 'du_bao_chuong.png') });
  const chuaBan = await p.evaluate(async () => { const K = await NoiKho.duBao(), F = GieoEngine.forecast, n = NoiKho.goiY(); return { ban: n.used.pearl, dem: F.today(K.M, 'pearl', K.today, 600, {}).day }; });
  kiem('đã dùng hôm nay gồm bill của máy khác', chuaBan.ban === 800, chuaBan);
  kiem('chưa có bill nào (mở trễ) thì không vội kết luận là vắng', chuaBan.dem > 2800 * 1.3, chuaBan);   // 2.800 = trung vị kiểu cũ; học dè dặt vì mỗi thứ mới có 4 mẫu nên chưa tới 5.600
  // Bấm vào gợi ý vẫn mở Chế biến đúng món.
  await p.evaluate(() => { const n = window.moKhoMan; window.moKhoMan = (h, v, s) => { window.daMo = [h, v]; window.sau = s; }; $('cb-than').querySelector('button.ca-go').click(); window.sau({ prepBatchSelect: id => window.daMo.push(id) }); window.moKhoMan = n; });
  kiem('bấm gợi ý: mở Chế biến đúng món', (await p.evaluate(() => window.daMo)).join() === 'openPrepBatchScreen,ban,pearl', await p.evaluate(() => window.daMo));
  // Mất mạng lúc mở app: dùng bản đã lưu, bán hàng không bị ảnh hưởng.
  const luu = await p.evaluate(() => JSON.parse(localStorage.getItem('duBao_v1')));
  kiem('lưu trên máy theo quán và ngày', luu.quan === 'gg01' && luu.ngay === HOM_NAY && luu.btp.length === 35, luu && [luu.quan, luu.ngay, luu.btp.length]);
  const cho = await p.evaluate(async () => (await NoiKho.st.collection('ledger_day_summaries_gieogieo').get()).docs.map(d => d.id));
  kiem('không ghi đè bản tổng hợp của app cũ', cho.length > 0 && cho.every(i => /^ban_/.test(i)), cho);
  await br.close(); web.close();
  console.log('\n' + dat + ' đạt, ' + loi + ' hỏng');
  process.exit(loi ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
