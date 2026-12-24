// Trang «Dọn dữ liệu hệ cũ» (don_du_lieu_cu.html) trên Firestore giả lập: gieo dữ liệu cũ lẫn mới, quét, sao lưu, xoá, khôi phục.
// Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../don_cu/e2e_don_du_lieu.js"
process.env.TZ = 'Asia/Ho_Chi_Minh';
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../..');
const SDK = process.env.FIREBASE_SDK || path.join(ROOT, 'node_modules/firebase');
const FS = 8188;
let dat = 0, loi = 0;
const kiem = (ten, dung, ct) => { dung ? dat++ : loi++; console.log((dung ? 'ĐẠT ' : 'HỎNG') + ' ' + ten + (dung ? '' : ' — ' + JSON.stringify(ct))); };

const web = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(fs.readFileSync(f));
});

const ngay = lui => new Date(Date.now() + 7 * 3600000 - lui * 86400000).toISOString().slice(0, 10);
const luc = lui => new Date(Date.now() - lui * 86400000).toISOString();
const banNL = (bill, mon, lui) => [bill + '_ing_' + mon, { itemId: mon, type: 'CONSUMPTION', qty: -10, referenceId: bill, businessDate: ngay(lui), createdAt: luc(lui) }];
const GIEO = () => ({
  inventory_items_gieogieo: {
    tea: { name: 'Trà', currentStock: 500, locationStock: { bar: 25 }, unrefilledConsumption: { bar: 4 }, untrackedBase: 7, temCutoverAt: '2026-09-01' },
    milk: { name: 'Sữa', currentStock: 900 } },
  refill_rules_gieogieo: { r1: { itemId: 'tea', active: true } },
  storage_locations_gieogieo: { bar: { name: 'Quầy pha' } },
  handover_counts_gieogieo: { '2026-09-01_close': { lines: [] } },
  cashfund_gieogieo: { '2026-09-01': { total: 1 } },
  note_reasons_gieogieo: { l1: { text: 'x' } },
  stock_transactions_gieogieo: Object.fromEntries([
    banNL('-Obill1', 'tea', 200), banNL('-Obill2', 'milk', 150),
    ['reversal_-Obill2_ing_milk', { itemId: 'milk', type: 'CONSUMPTION', reversal: true, qty: 10, referenceId: '-Obill2', businessDate: ngay(149), createdAt: luc(149) }],
    banNL('-Omoi', 'tea', 30),                                                                 // bán trong 90 ngày: giữ
    ['nau1', { itemId: 'tea', type: 'CONSUMPTION', qty: -50, referenceId: 'me1', businessDate: ngay(200), createdAt: luc(200), note: 'Nấu' }],   // nấu mẻ: giữ
    ['nhap1', { itemId: 'tea', type: 'RECEIVING', qty: 1000, referenceId: 'NH1', businessDate: ngay(200), createdAt: luc(200) }],
    ['hao1', { itemId: 'tea', type: 'WASTE', qty: -5, referenceId: 'w', businessDate: ngay(200), createdAt: luc(200) }]
  ]),
  prep_transactions_gieogieo: { '-Obill1_prep_pearl': { prepId: 'pearl', type: 'CONSUMPTION', qty: -20, referenceId: '-Obill1', businessDate: ngay(200), createdAt: luc(200) } },
  order_stock_traces_gieogieo: { '-Obill1': { orderId: '-Obill1', createdAt: luc(200) }, '-Omoi': { orderId: '-Omoi', createdAt: luc(30) } },
  customers: { '0911111111': { name: 'Khách', total_points: 7 } },
  employee_stock_deductions_gieogieo: { d1: { amount: 1000 } },
  inventory_items_gieogieo__gg02: { tea: { name: 'Trà', locationStock: { bar: 9 } } }
});

(async () => {
  await new Promise(r => web.listen(0, '127.0.0.1', r));
  const br = await chromium.launch();
  const c = await br.newContext({ viewport: { width: 420, height: 900 }, acceptDownloads: true });
  await c.route('**/*', route => {
    const u = route.request().url();
    if (u.startsWith('http://127.0.0.1')) return route.continue();
    if (u.startsWith('https://www.gstatic.com/firebasejs/')) return route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(SDK, u.split('/').pop())) });
    return route.abort();
  });
  const p = await c.newPage(); const errs = [];
  p.on('pageerror', e => { errs.push(e.message); console.log('pageerror', e.message); });
  p.on('dialog', d => d.accept());
  const url = `http://127.0.0.1:${web.address().port}/don_du_lieu_cu.html?kho=emu&fs=${FS}`;
  await p.goto(url); await p.waitForFunction(() => document.querySelector('#quan option'));

  await p.evaluate(async d => { for (const [b, ds] of Object.entries(d)) for (const [id, x] of Object.entries(ds)) await db.collection(b).doc(id).set(x); }, GIEO());
  await p.evaluate(async () => { await db.collection('handover_counts_gieogieo').doc('2026-09-01_close').set({ lines: [], at: firebase.firestore.Timestamp.fromMillis(1756684800000) }); });
  const chup = () => p.evaluate(async bang => {
    const ra = {};
    for (const b of bang) { const s = await db.collection(b).get(); ra[b] = Object.fromEntries(s.docs.map(d => [d.id, d.data()])); }
    return ra;
  }, Object.keys(GIEO()));
  const TRUOC = await chup();
  const chuan = o => JSON.stringify(o, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v);
  const quet = async () => { await p.click('#btn-quet'); await p.waitForFunction(() => !document.getElementById('btn-quet').disabled, null, { timeout: 30000 }); };
  const chu = id => p.textContent('#' + id);

  // 1) App cũ còn bán → khoá
  await p.evaluate(([id, x]) => db.collection('stock_transactions_gieogieo').doc(id).set(x), banNL('-Ohomnay', 'tea', 0));
  await quet();
  kiem('còn bán trong 7 ngày thì khoá xoá, không cho sao lưu', await p.isVisible('#chan') && !(await p.isVisible('#the-luu')), await chu('chan'));
  await p.evaluate(() => db.collection('stock_transactions_gieogieo').doc('-Ohomnay_ing_tea').delete());

  // 2) Nấu mẻ / nhập hàng hôm nay không làm khoá
  await p.evaluate(x => db.collection('stock_transactions_gieogieo').doc('homnay_nau').set(x), { itemId: 'tea', type: 'CONSUMPTION', qty: -1, referenceId: 'me2', businessDate: ngay(0), createdAt: luc(0) });
  await p.check('#n-bill'); await p.check('#n-bo'); await quet();
  kiem('nấu mẻ hôm nay không bị coi là app cũ còn bán', !(await p.isVisible('#chan')) && await p.isVisible('#the-luu'), await chu('kq'));
  await p.evaluate(() => db.collection('stock_transactions_gieogieo').doc('homnay_nau').delete());
  const dem = await p.evaluate(() => Object.fromEntries(BAN_QUET.muc.map(r => [r.muc, r.docs.map(d => d.id).sort()])));
  kiem('dòng bán: đúng bill cũ + dòng hoàn đi kèm', chuan(dem.dong_nl) === chuan(['-Obill1_ing_tea', '-Obill2_ing_milk', 'reversal_-Obill2_ing_milk']), dem.dong_nl);
  kiem('dòng BTP và vết bill chỉ lấy cái cũ', chuan(dem.dong_btp) === chuan(['-Obill1_prep_pearl']) && chuan(dem.vet_bill) === chuan(['-Obill1']), dem);
  kiem('chưa sao lưu thì chưa hiện bước xoá', !(await p.isVisible('#the-xoa')), null);

  const [tai] = await Promise.all([p.waitForEvent('download'), p.click('#btn-luu')]);
  const tep = path.join(require('os').tmpdir(), 'sao_luu_thu.json'); await tai.saveAs(tep);
  kiem('chưa tích + gõ XOA thì nút xoá khoá', await p.isDisabled('#btn-xoa'), null);
  await p.fill('#go', 'xoa');
  kiem('thiếu ô cam kết vẫn khoá', await p.isDisabled('#btn-xoa'), null);
  await p.check('#da-ngung');
  await p.click('#btn-xoa');
  await p.waitForFunction(() => /Đã xoá|Dừng/.test(document.getElementById('kq').textContent), null, { timeout: 30000 });
  const SAU = await chup();
  kiem('xoá báo xong', /Đã xoá xong/.test(await chu('kq')), await chu('kq'));
  kiem('trường quầy + tem đã mất, tồn và tên còn', chuan(SAU.inventory_items_gieogieo.tea) === chuan({ name: 'Trà', currentStock: 500 }), SAU.inventory_items_gieogieo);
  kiem('các bảng quầy và tính năng cũ đã trống', ['refill_rules_gieogieo', 'storage_locations_gieogieo', 'handover_counts_gieogieo', 'cashfund_gieogieo', 'note_reasons_gieogieo'].every(b => !Object.keys(SAU[b]).length), SAU);
  kiem('sổ kho giữ: bán gần đây, nấu mẻ, nhập, hao hụt', chuan(Object.keys(SAU.stock_transactions_gieogieo).sort()) === chuan(['-Omoi_ing_tea', 'hao1', 'nau1', 'nhap1']), Object.keys(SAU.stock_transactions_gieogieo));
  kiem('không đụng khách, khoản trừ lương, quán khác', ['customers', 'employee_stock_deductions_gieogieo', 'inventory_items_gieogieo__gg02'].every(b => chuan(SAU[b]) === chuan(TRUOC[b])), SAU);

  await quet();
  kiem('quét lại không còn gì', /Không còn gì/.test(await chu('kq')), await chu('kq'));

  await p.setInputFiles('#tep', tep); await p.click('#btn-khoi');
  await p.waitForFunction(() => /khôi phục|Khôi phục|Không đọc/.test(document.getElementById('kq').textContent), null, { timeout: 30000 });
  const LAI = await chup();
  const lech = Object.keys(TRUOC).filter(b => chuan(LAI[b]) !== chuan(TRUOC[b]));
  kiem('khôi phục trả đúng như trước khi xoá (kể cả kiểu giờ)', !lech.length, lech);

  // 3) File lạ không ghi được
  const xau = path.join(require('os').tmpdir(), 'xau.json');
  fs.writeFileSync(xau, JSON.stringify({ loai: 'don_du_lieu_cu', quan: 'gg01', tao: luc(0), muc: [{ muc: 'refill_rules', kieu: 'bang', bang: 'customers', docs: [{ id: '0911111111', data: { total_points: 999 } }] }] }));
  await p.setInputFiles('#tep', xau); await p.click('#btn-khoi');
  await p.waitForTimeout(800);
  kiem('file trỏ sang bảng khác bị từ chối', /mục lạ/.test(await chu('kq')) && (await chup()).customers['0911111111'].total_points === 7, await chu('kq'));

  // 4) Quán khác: chỉ bảng của quán đó
  await p.evaluate(() => db.collection('stores_gieogieo').doc('gg02').set({ name: 'Quán 2' }));
  await p.reload(); await p.waitForFunction(() => document.querySelector('#quan option[value="gg02"]'));
  await p.selectOption('#quan', 'gg02'); await quet();
  const q2 = await p.evaluate(() => BAN_QUET && BAN_QUET.muc.map(r => r.bang));
  kiem('chọn quán 2 chỉ quét bảng quán 2', chuan(q2) === chuan(['inventory_items_gieogieo__gg02']), q2);

  await p.selectOption('#quan', 'gg01'); await quet();
  await p.screenshot({ path: process.env.ANH || path.join(require('os').tmpdir(), 'don.png'), fullPage: true });
  kiem('không lỗi trang', !errs.length, errs);
  console.log(`đạt ${dat}, hỏng ${loi}`);
  await br.close(); web.close(); process.exit(loi ? 1 : 0);
})().catch(e => { console.log('rror', e.stack); process.exit(1); });
