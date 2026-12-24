// Hạn dùng: hết hạn → sáng hôm sau mở ca phải kiểm → «Còn dùng được» gia hạn + in tem mới, «Bỏ đi»; đóng ngày nhắc lô chưa ghi hạn.
// Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../noi_kho/e2e_noi_han.js"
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

const p2 = n => String(n).padStart(2, '0');
const VN = d => new Date((d || Date.now()) + 7 * 3600000);        // ngày theo giờ VN
const khoa = d => d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate());
const HOM_NAY = khoa(VN()), HOM_QUA = khoa(VN(Date.now() - 86400000));

const GIO = h => new Date(Date.now() + h * 3600000).toISOString();
const DU_LIEU = () => {
  const lo = (id, them) => ({ prepId: 'pearl', prepName: 'Trân châu', status: 'active', qtyInitial: 500, qtyRemaining: 500, unitBase: 500, batchCode: id.toUpperCase(), shelfLifeType: 'hours', unit: 'g', finishedAt: GIO(-30), ...them });
  const tem = (id, them) => ({ itemId: 'milk', itemName: 'Sữa', code: id, status: 'open', baseQty: 1000, unitBase: 400, unit: 'ml', labelPrinted: true, openedAt: GIO(-50), openShelfLifeHours: 48, ...them });
  return {
    employees_gieogieo: { e1: { fullName: 'Lan Thử', pin: '1111', active: true, payType: 'hourly', hourlyRate: 25000, roles: ['barista'] }, e2: { fullName: 'Minh Thử', pin: '2222', active: true, payType: 'hourly', hourlyRate: 22000 } },
    inventory_items_gieogieo: { milk: { name: 'Sữa', unit: 'ml', trackingMode: 'unit', stockManaged: true, active: true, currentStock: 800, costPerUnit: 1, packagingUnits: [{ name: 'hộp', baseQty: 1000 }] } },
    prep_items_gieogieo: { pearl: { name: 'Trân châu', unit: 'g', batchYield: 1000, batchInputs: [], active: true }, kem: { name: 'Kem', unit: 'g', batchYield: 500, batchInputs: [], active: true } },
    prep_batches_gieogieo: { cu: lo('cu', { expiresAt: GIO(-6) }), xa: lo('xa', { expiresAt: GIO(24 * 9) }), ngay: lo('ngay', { shelfLifeType: 'endOfDay', businessDate: HOM_QUA }),
      kohan: { ...lo('kohan', {}), prepId: 'kem', prepName: 'Kem' } },
    stock_containers_gieogieo: { SA: tem('SA', { expiresAt: GIO(-2) }), SB: tem('SB', { expiresAt: GIO(24 * 5) }) }
  };
};

(async () => {
  await new Promise(r => web.listen(0, '127.0.0.1', r));
  const WEB = 'http://127.0.0.1:' + web.address().port + '/Posgieo%202.0/chay_thu/thu_posgieo_moi_' + (process.env.VO || 'v35') + '.html';
  await rest('PUT', '.settings/rules', fs.readFileSync(path.join(ROOT, 'tools/loi_ghi/rules_thu.json'), 'utf8'));
  await rest('DELETE', 'orders_gieogieo'); await rest('DELETE', 'active_units_gieogieo'); await rest('DELETE', 'rev_marks_gieogieo');
  await fetch(`http://127.0.0.1:${FS}/emulator/v1/projects/demo-gieo/databases/(default)/documents`, { method: 'DELETE' });
  await rest('PUT', 'menu_togo_gieogieo', { ts: { name: 'Trà sữa Gieo', priceM: 30000, priceL: 35000, type: 'Trà sữa' } });
  await rest('DELETE', 'toppings_gieogieo'); await rest('DELETE', 'togoSettings_gieogieo'); await rest('DELETE', 'menu_gieogieo');
  const mo = (code, q) => ({ code, unitBase: q, openedAt: Date.now() - 3600000, capacity: 1000, unit: 'g', chgBase: q, rev: 1 });
  await rest('PUT', 'active_units_gieogieo', { milk: { SA: mo('SA', 400), SB: mo('SB', 400) }, pearl: { cu: mo('CU', 500), xa: mo('XA', 500), ngay: mo('NGAY', 500) }, kem: { kohan: mo('KOHAN', 500) } });

  const br = await chromium.launch();
  const c = await br.newContext({ viewport: { width: 420, height: 860 } });
  await c.route('**/*', route => {
    const u = route.request().url();
    if (u.startsWith('https://www.gstatic.com/firebasejs/')) return route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(SDK, u.split('/').pop())) });
    if (u.startsWith('http://127.0.0.1') || u.startsWith('ws://127.0.0.1') || u.startsWith('data:') || u.startsWith('about:')) return route.continue();
    return route.abort();
  });
  await c.addInitScript(() => { if (!localStorage.getItem('gieo_store_v1') && !localStorage.getItem('thu_chua_gan')) localStorage.setItem('gieo_store_v1', JSON.stringify({ storeId: 'gg01', code: 'GG0001', name: 'Gieo Gieo 01' })); });
  const p = await c.newPage();
  p.on('pageerror', e => { console.log('pageerror', e.message); loi++; });
  p.on('console', m => { if (/^TOAST/.test(m.text()) || m.type() === 'error') console.log(m.text().slice(0, 300)); });
  const URL_ = WEB + '?kho=emu&rt=' + RT + '&fs=' + FS;
  await p.goto(URL_);
  await p.waitForFunction(() => window.NoiKho);
  await p.evaluate(() => NoiKho.sanSang.then(() => true));
  await p.evaluate(async du => { for (const [c, docs] of Object.entries(du)) for (const [id, d] of Object.entries(docs)) await NoiKho.st.collection(c).doc(id).set(d); }, DU_LIEU());
  await p.goto(URL_);                                   // nạp lại để đọc dữ liệu vừa gieo
  await p.waitForFunction(() => window.NoiKho && NoiKho.caSanSang && NoiKho.menuSanSang, null, { timeout: 30000 });
  await p.evaluate(() => { const g = window.toast; window.toast = m => { console.log('TOAST ' + m); g(m); }; typeof dongChao === 'function' && dongChao(); const d = $('m-dn'); d && d.classList.add('an'); });

  // Đọc thẳng máy chủ: máy chủ giả lập thỉnh thoảng đẩy xuống trình duyệt bản «chưa có» ngay sau khi ghi.
  const giai = v => 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, giai(x)]))
    : 'arrayValue' in v ? (v.arrayValue.values || []).map(giai) : 'integerValue' in v ? Number(v.integerValue) : 'nullValue' in v ? null : Object.values(v)[0];
  const doc = async (c, id) => {
    const r = await fetch(`http://127.0.0.1:${FS}/v1/projects/demo-gieo/databases/(default)/documents/${c}/${id}`, { headers: { Authorization: 'Bearer owner' } });
    return r.ok ? giai({ mapValue: await r.json() }) : null;
  };
  const tat = c => p.evaluate(async c => (await NoiKho.st.collection(c).get()).docs.map(d => ({ id: d.id, ...d.data() })), c);
  const cho = async (f, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await ngu(150); } return false; };
  const chu = () => p.evaluate(() => $('ca-cuon').innerText);
  const toiMan = async (re, ms) => cho(async () => re.test(await chu()), ms);
  const pin = async v => { await p.waitForFunction(() => !$('o-pin').classList.contains('an'), null, { timeout: 8000 }); await p.evaluate(v => { $('pin-nhap').value = v; xacPin(); }, v); await ngu(250); };
  const bam = sel => p.evaluate(s => { const n = document.querySelector(s); if (!n) throw new Error('không thấy ' + s); if (n.disabled) throw new Error('nút đang tắt ' + s); n.click(); }, sel);
  const nutChu = t => p.evaluate(t => { const n = [...document.querySelectorAll('#m-ca button')].find(b => b.textContent.trim().startsWith(t)); if (!n) throw new Error('không thấy nút ' + t); if (n.disabled) throw new Error('nút đang tắt ' + t); n.click(); }, t);
  const go = (sel, v) => p.evaluate(([s, v]) => { const i = document.querySelector(s); if (!i) throw new Error('không thấy ô ' + s); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, [sel, v]);
  const demTien = obj => p.evaluate(o => { for (const [d, n] of Object.entries(o)) { $('ms-' + d).value = n; $('ms-' + d).dispatchEvent(new Event('input', { bubbles: true })); } }, obj);

  const chup = async ten => { if (!process.env.ANH_DIR) return; await p.evaluate(() => { $('toast').classList.add('an'); dongLop('o-chan'); }); await ngu(700); await p.screenshot({ path: process.env.ANH_DIR + '/' + ten + '.png' }); };
  // Hai người vào ca (nên mỗi chữ ký phải nhập PIN), mở ca.
  await p.evaluate(() => moCa()); await toiMan(/Chấm công/);
  for (const [i, m] of ['1111', '2222'].entries()) { await go('#cin-pin', m); await nutChu('Check-in'); await cho(async () => (await tat('employee_shifts_gieogieo')).length === i + 1); await ngu(400); }
  await nutChu('Bắt đầu ca'); await demTien({ 500000: 2 });
  // Máy in tem giả: ghi lại lượt in, bật tắt được.
  await cho(() => p.evaluate(() => !!(NoiKho.in && NoiKho.in.POSTemPrinter)));
  await p.evaluate(() => { window.INTEM = []; window.MAYIN = true; const T = NoiKho.in.POSTemPrinter;
    for (const h of ['printPrepBatchLabel', 'printOpenLabel']) T[h] = async (o, n) => { if (!MAYIN) return false; INTEM.push([h, o.batchCode || o.code, o.expiresAt, (o.expiryExtensions || []).length, n]); return true; }; });
  await p.evaluate(() => moCaXong()); await pin('1111');

  kiem('mở ca: hỏi kiểm đúng lô và mã đang mở đã hết hạn, hàng còn hạn không hỏi', await toiMan(/Kiểm hạn dùng/) && /CU[\s\S]*đã hết hạn/.test(await chu()) && /SA/.test(await chu()) && /NGAY/.test(await chu()) && !/XA|SB|KOHAN/.test(await chu()), await chu());
  kiem('chưa kiểm xong thì chưa bán được', await p.evaluate(() => duocBan() === false)); await p.evaluate(() => dongLop('o-chan'));
  const the = (ma, giu) => p.evaluate(([ma, giu]) => { const t = [...document.querySelectorAll('#ca-cuon .the')].find(x => x.innerText.includes(ma)), n = t.querySelector(giu ? '[data-giu]' : '[data-han]:not([data-giu])'); if (n) n.click(); return !!n; }, [ma, giu]);
  kiem('loại hết hạn cuối ngày: chỉ có «Bỏ đi»', await p.evaluate(() => { const t = [...document.querySelectorAll('#ca-cuon .the')].find(x => x.innerText.includes('NGAY')); return !t.querySelector('[data-giu]') && !!t.querySelector('[data-han]'); }));

  const gan24 = iso => Math.abs(Date.parse(iso) - Date.now() - 24 * 3600000) < 120000;
  await the('SA', true); await pin('1111');
  await cho(async () => gan24((await doc('stock_containers_gieogieo', 'SA')).expiresAt));
  const sa = await doc('stock_containers_gieogieo', 'SA');
  kiem('nguyên liệu «Còn dùng được»: thêm 24 giờ từ bây giờ, ghi ai xác nhận', gan24(sa.expiresAt) && sa.expiryExtensions.length === 1 && sa.expiryExtensions[0].by === 'Lan Thử' && sa.status === 'open', sa);
  await cho(() => p.evaluate(() => INTEM.length === 1));
  kiem('nguyên liệu: tự in tem mới mang hạn mới', await p.evaluate(h => INTEM.length === 1 && INTEM[0][0] === 'printOpenLabel' && INTEM[0][1] === 'SA' && INTEM[0][2] === h && INTEM[0][3] === 1, sa.expiresAt), await p.evaluate(() => INTEM));
  await cho(async () => !/SA/.test(await chu()));
  await the('CU', true); await pin('2222');
  await cho(() => p.evaluate(() => INTEM.length === 2));
  const cu = await doc('prep_batches_gieogieo', 'cu');
  kiem('bán thành phẩm: cũng gia hạn 24 giờ và in tem lô mới', gan24(cu.expiresAt) && cu.expiryExtensions[0].by === 'Minh Thử' && await p.evaluate(h => INTEM[1][0] === 'printPrepBatchLabel' && INTEM[1][1] === 'CU' && INTEM[1][2] === h, cu.expiresAt), [cu, await p.evaluate(() => INTEM)]);
  await cho(async () => !/CU/.test(await chu()));
  await the('NGAY', false); await pin('1111');
  await cho(async () => (await doc('prep_batches_gieogieo', 'ngay')).status !== 'active');
  kiem('«Bỏ đi»: ghi huỷ hết lô', (await doc('prep_batches_gieogieo', 'ngay')).qtyRemaining === 0);
  kiem('kiểm xong hết: qua bước hạn dùng', await cho(async () => !!(await doc('daily_openings_gieogieo', HOM_NAY)).expiryCheckedAt), await chu());

  // ── Đóng ngày: lô chưa ghi hạn không được hỏi đầu ca → Quản lý được nhắc, dù hôm nay không bán món đó ──
  await p.evaluate(() => NoiKho.ketCa());
  const lech = await tat('stock_anomalies_gieogieo');
  kiem('đóng ngày: lô thiếu hạn của món không bán hôm nay vẫn được nhắc, một dòng', lech.length === 1 && lech[0].id === 'thieu_han_kohan' && lech[0].kind === 'thieu_han' && /KOHAN/.test(lech[0].note) && lech[0].status === 'open', lech);

  console.log(dat + ' đạt, ' + loi + ' hỏng');
  await br.close(); web.close();
  process.exit(loi ? 1 : 0);
})().catch(e => { console.log('Error', e.message.slice(0, 400)); console.log(dat + ' đạt, ' + (loi + 1) + ' hỏng'); process.exit(1); });
