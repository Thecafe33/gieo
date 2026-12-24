// Màn cân của quầy mới trên Firebase giả lập: ảnh dụng cụ / bì gốc và chỉ hiện vật đựng của đúng món.
// Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../noi_kho/e2e_noi_can.js"
process.env.TZ = 'Asia/Ho_Chi_Minh';   // quán ở giờ Việt Nam; trình duyệt chạy giờ UTC làm lệch ngày sau nửa đêm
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

const hinh = m => 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="' + m + '"/></svg>');
const DU_LIEU = {
  inventory_items_gieogieo: {
    siro: { name: 'Siro đào', unit: 'ml', densityGPerMl: 1.3, active: true, vesselIds: ['ca'], originalPackId: 'chai' },
    duong: { name: 'Đường', unit: 'g', active: true },
    ly: { name: 'Ly', unit: 'cái', active: true }
  },
  prep_items_gieogieo: { tc: { name: 'Trân châu', unit: 'g', vesselIds: ['khay'], active: true }, tra: { name: 'Trà ủ', unit: 'ml', vesselIds: ['khay'], active: true } },
  prep_vessels_gieogieo: {
    ca: { name: 'Ca inox', imageUrl: hinh('gray'), variants: [{ id: 'a', label: 'Mặc định', tareG: 310 }] },
    khay: { name: 'Khay', variants: [{ id: 'n', label: 'Nhỏ', tareG: 200 }, { id: 'l', label: 'Lớn', tareG: 350 }] },
    thua: { name: 'Nồi', variants: [{ id: 'a', label: 'Mặc định', tareG: 500 }] }
  },
  ingredient_original_packs_gieogieo: { chai: { name: 'Chai siro', imageUrl: hinh('orange'), variants: [{ id: 'co', label: 'Có nắp', tareG: 420 }, { id: 'khong', label: 'Không nắp', tareG: 408 }] } }
};

(async () => {
  await new Promise(r => web.listen(0, '127.0.0.1', r));
  const WEB = 'http://127.0.0.1:' + web.address().port + '/Posgieo%202.0/chay_thu/thu_posgieo_moi_v35.html';
  await rest('PUT', '.settings/rules', fs.readFileSync(path.join(ROOT, 'tools/loi_ghi/rules_thu.json'), 'utf8'));
  await fetch(`http://127.0.0.1:${FS}/emulator/v1/projects/demo-gieo/databases/(default)/documents`, { method: 'DELETE' });
  const br = await chromium.launch();
  const c = await br.newContext({ viewport: { width: 420, height: 860 } });
  await c.route('**/*', route => {
    const u = route.request().url();
    if (u.startsWith('https://www.gstatic.com/firebasejs/')) return route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(SDK, u.split('/').pop())) });
    if (u.startsWith('http://127.0.0.1') || u.startsWith('ws://127.0.0.1') || u.startsWith('data:') || u.startsWith('about:')) return route.continue();
    return route.abort();
  });
  await c.addInitScript(() => { if (!localStorage.getItem('gieo_store_v1')) localStorage.setItem('gieo_store_v1', JSON.stringify({ storeId: 'gg01', code: 'GG0001', name: 'Gieo Gieo' })); });
  const p = await c.newPage();
  p.on('pageerror', e => { console.log('pageerror', e.message); loi++; });
  const URL_ = WEB + '?kho=emu&rt=' + RT + '&fs=' + FS;
  await p.goto(URL_);
  await p.waitForFunction(() => window.NoiKho && window.NoiKho.can);
  await p.evaluate(() => NoiKho.sanSang.then(() => true));
  await p.evaluate(async d => { for (const [t, ds] of Object.entries(d)) for (const [id, v] of Object.entries(ds)) await NoiKho.st.collection(t).doc(id).set(v); }, DU_LIEU);
  await p.goto(URL_);
  await p.waitForFunction(() => window.NoiKho && window.NoiKho.caSanSang && NoiKho.du.items.siro, null, { timeout: 30000 });
  const can = async o => { await p.evaluate(o => { dongLop('o-can'); window.KQ = null; return NoiKho.can({ ...o, ten: 'Thử', onXong: (g, lan) => { window.KQ = { g, lan }; } }); }, o); await ngu(250); };
  const the = () => p.evaluate(() => [...document.querySelectorAll('#can-than .can-bi button')].map(b => ({ ten: b.querySelector('b').textContent, anh: b.querySelectorAll('img').length })));
  const chu = () => p.evaluate(() => $('can-than').innerText);
  const go = s => p.evaluate(s => s.split('').forEach(canPhim), s);
  const xong = () => p.evaluate(() => { canXong(); return window.KQ; });

  await can({ itemId: 'siro' });
  let t = await the();
  kiem('siro: đúng 3 lựa chọn — vỏ gốc, dụng cụ đã gắn, vỏ đặt trong dụng cụ', t.map(x => x.ten).join('|') === 'Chai siro|Ca inox|Chai siro + Ca inox', t);
  kiem('mỗi thẻ có ảnh, thẻ ghép hai ảnh', t.map(x => x.anh).join('') === '112', t);
  await p.evaluate(() => canVat(2));
  kiem('vỏ gốc hai loại nắp: chưa chọn thì chưa hiện bàn phím', await p.evaluate(() => !document.querySelector('#can-chan .can-phim') && document.querySelectorAll('.can-nap button').length === 2), await chu());
  await p.evaluate(() => document.querySelector('.can-nap button').click()); await go('1705');
  let kq = await xong();
  kiem('chai trong ca: trừ cả hai bì, quy theo tỷ trọng', !!kq && kq.g === 750 && kq.lan[0].tareG === 730, kq);
  kiem('lần cân lưu mã bì và từng thành phần bì', !!kq && kq.lan[0].originalPackId === 'chai' && kq.lan[0].tareComponents.length === 2 && /vessel:ca$/.test(kq.lan[0].vesselId), kq && kq.lan[0]);
  await can({ prepId: 'tc' });
  t = await the();
  kiem('bán thành phẩm chỉ hiện khay đã gắn; một dụng cụ hai cỡ thì chọn cỡ ngay', t.length === 0 ? /Khay/.test(await chu()) && !/Nồi|Ca inox/.test(await chu()) : t.map(x => x.ten).join() === 'Khay', await chu());
  await can({ itemId: 'duong' });
  kiem('món chưa gắn dụng cụ: gõ tay, không mượn dụng cụ của món khác', (await the()).length === 0 && /không trừ bì/.test(await chu()), await chu());
  // Một mã đựng ở nhiều vật: cân từng phần, mỗi lần chọn lại vật đựng.
  await can({ itemId: 'siro' });
  await p.evaluate(() => canVat(1)); await go('440'); await p.evaluate(() => canThem());   // ca: 440 − 310 = 130 g = 100 ml
  kiem('cân phần khác: quay về chọn vật đựng, phần đã cân còn đó', (await the()).length === 3 && /Ca inox[\s\S]*100 ml[\s\S]*Tổng 1 phần/.test(await chu()) && await p.evaluate(() => /Xong · 100/.test($('can-chan').innerText)), await chu());
  await p.evaluate(() => { canVat(0); document.querySelector('.can-nap button').click(); }); await go('680');   // chai có nắp: 680 − 420 = 260 g = 200 ml
  kq = await xong();
  kiem('nhiều vật đựng: cộng đủ, mỗi phần trừ đúng bì của nó', !!kq && kq.g === 300 && kq.lan.map(l => l.tareG).join() === '310,420', kq);
  await can({ itemId: 'siro' });
  kiem('khung cân không có đường gõ tay thay cân', !/Nhập tay/.test(await p.evaluate(() => $('o-can').innerText)), '');
  kiem('biết món nào bắt buộc cân', await p.evaluate(() => NoiKho.canDuoc({ itemId: 'siro' }) && NoiKho.canDuoc({ prepId: 'tc' }) && !NoiKho.canDuoc({ itemId: 'duong' }) && !NoiKho.canDuoc({ itemId: 'ly' }) && !NoiKho.canDuoc({ prepId: 'tra' })), '');
  await can({ prepId: 'tra' });
  kiem('bán thành phẩm đơn vị ml: gõ tay, không trừ bì', /không trừ bì/.test(await chu()), await chu());
  await go('850'); kq = await xong();
  kiem('gõ tay trả đúng số, không ghi lần cân', !!kq && kq.g === 850 && kq.lan.length === 0, kq);
  await can({ itemId: 'siro' });
  await p.screenshot({ path: process.env.ANH || '/dev/null', type: 'png' }).catch(() => {});
  console.log(dat + ' đạt, ' + loi + ' hỏng');
  await br.close(); web.close(); process.exit(loi ? 1 : 0);
})();
