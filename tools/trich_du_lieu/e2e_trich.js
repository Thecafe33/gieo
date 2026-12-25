// Trang «Trích dữ liệu dùng lại» (trich_du_lieu.html) trên Firebase giả lập: gieo dữ liệu, đọc, tải file, soát nội dung.
// Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../trich_du_lieu/e2e_trich.js"
process.env.TZ = 'Asia/Ho_Chi_Minh';
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../..');
const SDK = process.env.FIREBASE_SDK || path.join(ROOT, 'node_modules/firebase');
let dat = 0, loi = 0;
const kiem = (ten, dung, ct) => { dung ? dat++ : loi++; console.log((dung ? 'ĐẠT ' : 'HỎNG') + ' ' + ten + (dung ? '' : ' — ' + JSON.stringify(ct))); };

const web = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(fs.readFileSync(f));
});
// Máy chủ ảnh khác cổng = khác nguồn: /co.png cho đọc (CORS), /khong.png không cho.
let ANH = null;
const webAnh = http.createServer((q, r) => {
  r.setHeader('content-type', 'image/png');
  if (q.url.startsWith('/co.png')) r.setHeader('access-control-allow-origin', '*');
  r.end(ANH);
});

(async () => {
  await new Promise(r => web.listen(0, '127.0.0.1', r));
  await new Promise(r => webAnh.listen(0, '127.0.0.1', r));
  const br = await chromium.launch();
  const c = await br.newContext({ viewport: { width: 400, height: 860 }, deviceScaleFactor: 2, acceptDownloads: true });
  await c.route('**/*', route => {
    const u = route.request().url();
    if (u.startsWith('http://127.0.0.1') || u.startsWith('data:')) return route.continue();
    if (u.startsWith('https://www.gstatic.com/firebasejs/')) return route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(SDK, u.split('/').pop())) });
    return route.abort();
  });
  const p = await c.newPage(); const errs = [];
  p.on('pageerror', e => { errs.push(e.message); console.log('pageerror', e.message); });
  p.on('dialog', d => d.accept());
  const xong = () => p.waitForFunction(() => !document.getElementById('btn-doc').disabled, null, { timeout: 30000 });
  await p.goto(`http://127.0.0.1:${web.address().port}/trich_du_lieu.html?kho=emu&fs=8188&rt=9123`);
  await xong();

  // ảnh thử: nhiễu 1200×800 (phải thu nhỏ) và ảnh nhỏ 60×40 nhúng sẵn (giữ nguyên)
  const [to, nho] = await p.evaluate(() => {
    const ve = (w, h, nhieu) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
      x.fillStyle = '#8b5a2b'; x.fillRect(0, 0, w, h);
      if (nhieu) for (let i = 0; i < w; i += 8) for (let j = 0; j < h; j += 8) { x.fillStyle = `hsl(${Math.random() * 360},60%,50%)`; x.fillRect(i, j, 8, 8); }
      return c.toDataURL('image/png'); };
    return [ve(1200, 800, true), ve(60, 40, false)];
  });
  ANH = Buffer.from(to.split(',')[1], 'base64');
  const goc = 'http://127.0.0.1:' + webAnh.address().port;
  const DATA = {
    rt: {
      menu_togo_gieogieo: { '-Na': { name: 'Trà sữa', type: 'Trà', color: '#aa0000', priceM: 20000, priceL: 25000 }, '-Nb': { name: '<img src=x onerror="window.__xss=1">', priceM: 15000 } },
      menu_gieogieo: { '-cu': { name: 'Món menu cũ', priceM: 1000 } },
      toppings_gieogieo: { tp1: { name: 'Trân châu', price: 5000, priceTogo: 5000 } },
      togoSettings_gieogieo: { freeTopping: { enabled: true, itemIds: ['-Na'] } }
    },
    fs: {
      inventory_items_gieogieo: {
        tea: { name: 'Trà đen', unit: 'g', currentStock: 500, locationStock: { bar: 25 }, untrackedBase: 7, packagingUnits: [{ name: 'gói', baseQty: 1000 }], originalPackId: 'bb1', trackingMode: 'unit' },
        milk: { name: 'Sữa tươi', unit: 'ml', vesselIds: ['dc1', 'daxoa'] },
        cup: { name: 'Ly M', unit: 'cái', packagingUnits: [{ name: 'cây', baseQty: 50 }], isPackagingMaterial: true },
        bag: { name: 'Túi đơn', unit: 'cái', active: false },
        oldRef: { name: 'Bột cũ còn dùng', unit: 'g', active: false },
        old: { name: 'Đã bỏ hẳn', unit: 'g', active: false }
      },
      prep_items_gieogieo: {
        pearl: { name: 'Trân châu nấu', unit: 'g', batchYield: 2000, batchInputs: [{ refType: 'item', itemId: 'oldRef', qty: 800 }], vesselIds: ['dc1'], currentStock: 900, yieldActualAvg: 1900 },
        chet: { name: 'Thạch đã ngừng', unit: 'g', active: false, batchInputs: [] }
      },
      recipes_gieogieo: {
        'togo:-Na': { sizes: { M: [{ refType: 'item', itemId: 'tea', qty: 5 }, { refType: 'prep', prepId: 'pearl', qty: 40 }] } }
      },
      topping_recipes_gieogieo: { tp1: { toppingName: 'Trân châu', batchInputs: [{ refType: 'prep', prepId: 'pearl', qty: 30 }] } },
      prep_vessels_gieogieo: {
        dc1: { code: 'K1', name: 'Khay inox', imageUrl: goc + '/co.png', imagePath: 'prep_vessels/x.jpg', active: true, createdAt: '2026-01-01',
          variants: [{ id: 'v1', label: 'Có nắp', tareG: 310, imageUrl: goc + '/khong.png', imagePath: 'y' }, { id: 'v2', label: 'Không nắp', tareG: 0, imageUrl: '' }] }
      },
      ingredient_original_packs_gieogieo: { bb1: { name: 'Gói trà 1kg', imageUrl: nho, variants: [{ id: 'v', label: 'Gói rỗng', tareG: 12.5, imageUrl: '' }] } },
      packaging_rules_gieogieo: { r1: { group: 'ly', itemId: 'cup', qty: 1, condition: 'always', ice: 'any', size: 'M' },
        r2: { group: 'hu', itemId: 'cup', qty: 0, qtyMode: 'per_jar_topping', condition: 'always', ice: 'rieng', size: 'ANY', menuItemId: '-Na' } },
      packaging_rules_config_gieogieo: { current: { triggerToppingIds: ['tp1'], triggerPrepIds: [], jarToppingIds: [] } },
      packaging_bagging_table_gieogieo: { current: { maxCups: 6, rows: { 1: { chung: [{ itemId: 'bag', qty: 1 }], rieng: [] } } } }
    }
  };
  await p.evaluate(async d => {
    for (const [n, v] of Object.entries(d.rt)) await rtdb.ref(n).set(v);
    for (const [b, ds] of Object.entries(d.fs)) for (const [id, x] of Object.entries(ds)) await kho.collection(b).doc(id).set(x);
  }, DATA);

  await p.click('#btn-doc'); await xong();
  const chu = s => p.$eval(s, e => e.textContent);
  kiem('đọc xong, hiện nút tải', await p.isVisible('#day') && !(await p.isVisible('#loi')), await chu('#loi'));
  const soLon = await p.$$eval('#so div', ds => ds.map(d => d.textContent));
  kiem('số đếm đúng', JSON.stringify(soLon) === JSON.stringify(['2món', '1bán thành phẩm', '5nguyên liệu', '1dụng cụ đựng', '1bao bì gốc', '3ảnh']), soLon);
  const thieu = await chu('#thieu');
  for (const [ten, re] of [
    ['phân loại chưa cân', /Khay inox» · Không nắp: chưa có số gam/], ['ml chưa có tỉ trọng', /Sữa tươi» \(ml\) chưa có tỉ trọng/],
    ['dụng cụ đã xoá', /Sữa tươi» gắn một dụng cụ đã bị xoá/], ['size L chưa có công thức', /Trà sữa» size L chưa có công thức/]
  ]) kiem('báo thiếu: ' + ten, re.test(thieu), thieu);
  kiem('không báo nhầm bao bì gốc đủ số', !/Gói trà/.test(thieu), thieu);
  kiem('tên có mã HTML không chạy', !(await p.evaluate(() => window.__xss)) && (await chu('#xem')).includes('<img src=x'), null);
  await p.$$eval('#xem details', ds => ds.forEach(d => d.open = true));
  kiem('xem trước có cân nặng bì', /310 g/.test(await chu('#xem')) && /12,5 g/.test(await chu('#xem')) && /chưa cân/.test(await chu('#xem')), await chu('#xem'));
  kiem('quy tắc bao bì riêng theo món ghi đúng tên món', /Hũ topping: Ly M \(mỗi topping cần hũ riêng\)\s*chỉ món Trà sữa/.test(await chu('#xem')), await chu('#xem'));
  await p.screenshot({ path: process.env.ANH_CHUP || '/tmp/trich.png', fullPage: true });

  const [tai] = await Promise.all([p.waitForEvent('download'), p.click('#btn-tai')]);
  const tep = path.join(require('os').tmpdir(), 'trich_thu.json'); await tai.saveAs(tep);
  const s = fs.readFileSync(tep, 'utf8'), d = JSON.parse(s);
  kiem('tên file có ngày', /^gieo_du_lieu_dung_lai_\d{4}-\d\d-\d\d\.json$/.test(tai.suggestedFilename()), tai.suggestedFilename());
  kiem('menu mang đi, không lẫn menu cũ', d.menu.mon['-Na'] && !d.menu.mon['-cu'] && d.menu.topping.tp1.name === 'Trân châu' && d.menu.khuyenMai.freeTopping.enabled, d.menu);
  const id = ds => ds.map(x => x.id).sort().join(',');
  kiem('nguyên liệu: bỏ cái đã ngừng, giữ cái công thức / bao bì còn dùng', id(d.nguyenLieu) === 'bag,cup,milk,oldRef,tea', id(d.nguyenLieu));
  kiem('bán thành phẩm: bỏ cái đã ngừng không ai dùng', id(d.congThuc.banThanhPham) === 'pearl', id(d.congThuc.banThanhPham));
  kiem('không mang số tồn / số máy tự học', !/currentStock|locationStock|untrackedBase|yieldActualAvg|imagePath|createdAt/.test(s), s.match(/currentStock|locationStock|untrackedBase|yieldActualAvg|imagePath|createdAt/));
  kiem('giữ quy cách, công thức, tỉ lệ bao bì', d.nguyenLieu.find(x => x.id === 'tea').packagingUnits[0].baseQty === 1000
    && d.congThuc.mon['togo:-Na'].sizes.M.length === 2 && d.congThuc.topping.tp1 && d.baoBiTheoLy.quyTac[0].itemId === 'cup' && d.baoBiTheoLy.bangTui.rows['1'], d.baoBiTheoLy);
  const dc = d.dungCu[0], bb = d.baoBiGoc[0];
  kiem('cân nặng bì đủ', dc.variants[0].tareG === 310 && bb.variants[0].tareG === 12.5, [dc.variants, bb.variants]);
  const coAnh = await p.evaluate(async u => { const i = new Image(); i.src = u; await i.decode(); return [i.naturalWidth, i.naturalHeight]; }, dc.anh);
  kiem('ảnh đọc được: thu nhỏ còn 640px, đổi JPEG', dc.anh.startsWith('data:image/jpeg') && coAnh[0] === 640 && coAnh[1] === 427 && !dc.imageUrl && !dc.anhUrl, coAnh);
  kiem('ảnh bị chặn đọc: giữ đường dẫn', dc.variants[0].anhUrl === goc + '/khong.png' && !dc.variants[0].anh && !dc.variants[0].imageUrl, dc.variants[0]);
  kiem('ảnh nhỏ nhúng sẵn giữ nguyên', bb.anh === nho, String(bb.anh).slice(0, 40));
  kiem('có danh sách thiếu trong file', d.thieu.length >= 4 && d.loai === 'gieo-du-lieu-dung-lai' && d.quan === 'gg01', d.thieu);
  kiem('báo số ảnh chưa thu nhỏ', /1 ảnh chưa thu nhỏ được/.test(await chu('#tien')), await chu('#tien'));

  // một bảng không đọc được → không cho tải file thiếu
  await p.evaluate(() => { const goc = kho.collection.bind(kho); kho.collection = n => n === 'recipes_gieogieo' ? { get: () => Promise.reject(Object.assign(new Error('x'), { code: 'permission-denied' })) } : goc(n); });
  await p.click('#btn-doc'); await xong();
  kiem('đọc lỗi một bảng thì báo lỗi, không cho tải', /recipes_gieogieo: permission-denied/.test(await chu('#loi')) && !(await p.isVisible('#day')) && !(await p.isVisible('#kq')), await chu('#loi'));

  const nguon = fs.readFileSync(path.join(ROOT, 'trich_du_lieu.html'), 'utf8');
  kiem('trang không có lệnh ghi', !/(kho|rtdb)\b[^;\n]*\.(set|update|add|delete|remove|push|transaction)\(/.test(nguon) && !/\bbatch\(/.test(nguon), null);
  kiem('không lỗi trang', !errs.length, errs);
  console.log(`\n${dat} đạt, ${loi} hỏng`);
  await br.close(); web.close(); webAnh.close();
  process.exit(loi ? 1 : 0);
})();
