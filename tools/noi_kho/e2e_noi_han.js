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
    prep_items_gieogieo: { pearl: { name: 'Trân châu', unit: 'g', batchYield: 1000, batchInputs: [], active: true }, thach: { name: 'Thạch', unit: 'g', batchYield: 500, batchInputs: [], active: true, untrackedPendingDelta: -50, substitutes: [{ kind: 'prep', id: 'pearl', ratio: 1 }] }, kem: { name: 'Kem', unit: 'g', batchYield: 500, batchInputs: [], active: true } },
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
  // App báo «đợi giây lát» (lần lưu trước chưa xong, máy chậm) thì bấm lại như nhân viên.
  const bam = async sel => {
    for (let lan = 0; ; lan++) {
      const doi = await p.evaluate(s => {
        const n = document.querySelector(s); if (!n) throw new Error('không thấy ' + s); if (n.disabled) throw new Error('nút đang tắt ' + s);
        const g = window.toast; let doi = false; window.toast = m => { if (/^Đang xử lý/.test(m)) doi = true; else g(m); };
        try { n.click(); } finally { window.toast = g; } return doi; }, sel);
      if (!doi || lan > 40) return; await ngu(250);
    }
  };
  const nutChu = t => p.evaluate(t => { const n = [...document.querySelectorAll('#m-ca button')].find(b => b.textContent.trim().startsWith(t)); if (!n) throw new Error('không thấy nút ' + t); if (n.disabled) throw new Error('nút đang tắt ' + t); n.click(); }, t);
  const go = (sel, v) => p.evaluate(([s, v]) => { const i = document.querySelector(s); if (!i) throw new Error('không thấy ô ' + s); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, [sel, v]);
  const demTien = obj => p.evaluate(o => { for (const [d, n] of Object.entries(o)) { $('ms-' + d).value = n; $('ms-' + d).dispatchEvent(new Event('input', { bubbles: true })); } }, obj);

  const chup = async ten => { if (!process.env.ANH_DIR) return; await p.evaluate(() => { $('toast').classList.add('an'); dongLop('o-chan'); }); await ngu(700); await p.screenshot({ path: process.env.ANH_DIR + '/' + ten + '.png' }); };
  // Hai người vào ca, Lan nhận mở ca: ký các bước đầu ca không hỏi PIN nữa.
  await p.evaluate(() => moCa()); await toiMan(/Chấm công/);
  for (const [i, m] of ['1111', '2222'].entries()) { await go('#cin-pin', m); await nutChu('Check-in'); await cho(async () => (await tat('employee_shifts_gieogieo')).length === i + 1); await ngu(400); }
  await nutChu('Bắt đầu ca'); await nutChu('Lan'); await pin('1111'); await demTien({ 500000: 2 });
  // Máy in tem giả: ghi lại lượt in, bật tắt được.
  await cho(() => p.evaluate(() => !!(NoiKho.in && NoiKho.in.POSTemPrinter)));
  await p.evaluate(() => { window.INTEM = []; window.MAYIN = true; const T = NoiKho.in.POSTemPrinter;
    for (const h of ['printPrepBatchLabel', 'printOpenLabel']) T[h] = async (o, n) => { if (!MAYIN) return false; INTEM.push([h, o.batchCode || o.code, o.expiresAt, (o.expiryExtensions || []).length, n]); return true; }; });
  await p.evaluate(() => moCaXong());

  kiem('mở ca: hỏi kiểm đúng lô và mã đang mở đã hết hạn, hàng còn hạn không hỏi', await toiMan(/Kiểm hạn dùng/) && /CU[\s\S]*đã hết hạn/.test(await chu()) && /SA/.test(await chu()) && /NGAY/.test(await chu()) && !/XA|SB|KOHAN/.test(await chu()), await chu());
  kiem('chưa kiểm xong thì chưa bán được', await p.evaluate(() => duocBan() === false)); await p.evaluate(() => dongLop('o-chan'));
  const the = (ma, giu) => p.evaluate(([ma, giu]) => { const t = [...document.querySelectorAll('#ca-cuon .the')].find(x => x.innerText.includes(ma)), n = t.querySelector(giu ? '[data-giu]' : '[data-han]:not([data-giu])'); if (n) n.click(); return !!n; }, [ma, giu]);
  kiem('loại hết hạn cuối ngày: chỉ có «Bỏ đi»', await p.evaluate(() => { const t = [...document.querySelectorAll('#ca-cuon .the')].find(x => x.innerText.includes('NGAY')); return !t.querySelector('[data-giu]') && !!t.querySelector('[data-han]'); }));

  // Hộp «Dán tem gia hạn»: bấm in → «Đã dán tem» mới sáng; hoặc để dán sau.
  const hop = () => cho(() => p.evaluate(() => !$('o-dan').classList.contains('an') && !!$('dan-in').onclick));
  const dan = async () => { await hop(); await bam('#dan-in'); await cho(() => p.evaluate(() => !$('dan-xong').disabled)); await bam('#dan-xong'); return cho(() => p.evaluate(() => !$('dan-xong').onclick)); };
  const coQr = () => p.evaluate(() => { const c = document.querySelector('#dan-tem canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height * .42).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 90) n++; return n; });
  const gan24 = iso => Math.abs(Date.parse(iso) - Date.now() - 24 * 3600000) < 120000;
  await the('SA', true);
  await cho(async () => gan24((await doc('stock_containers_gieogieo', 'SA')).expiresAt));
  const sa = await doc('stock_containers_gieogieo', 'SA');
  kiem('nguyên liệu «Còn dùng được»: thêm 24 giờ từ bây giờ, ghi ai xác nhận', gan24(sa.expiresAt) && sa.expiryExtensions.length === 1 && sa.expiryExtensions[0].by === 'Lan Thử' && sa.status === 'open', sa);
  await hop();
  kiem('mở hộp dán tem: chưa in thì chưa xác nhận dán được, đánh dấu «chưa dán»', await p.evaluate(() => INTEM.length === 0 && $('dan-xong').disabled) && sa.expiryExtensions[0].dan === false, sa);
  kiem('tem xem trước có mã QR để quét', await coQr() > 400, await coQr());
  await chup('hop_dan_tem');
  kiem('in rồi bấm «Đã dán tem»: ghi ai dán, lúc nào', await dan() && await cho(async () => { const e = (await doc('stock_containers_gieogieo', 'SA')).expiryExtensions; return e.length === 1 && e[0].dan === true && e[0].danBoi === 'Lan Thử' && !!e[0].danLuc && e[0].to === sa.expiresAt; }), (await doc('stock_containers_gieogieo', 'SA')).expiryExtensions);
  kiem('nguyên liệu: tem mới mang hạn mới, in đúng một lần', await p.evaluate(h => INTEM.length === 1 && INTEM[0][0] === 'printOpenLabel' && INTEM[0][1] === 'SA' && INTEM[0][2] === h && INTEM[0][3] === 1, sa.expiresAt), await p.evaluate(() => INTEM));
  await cho(async () => !/SA/.test(await chu()));
  await the('CU', true); await dan();
  await cho(() => p.evaluate(() => INTEM.length === 2));
  const cu = await doc('prep_batches_gieogieo', 'cu');
  kiem('bán thành phẩm: cũng gia hạn 24 giờ và in tem lô mới', gan24(cu.expiresAt) && cu.expiryExtensions[0].by === 'Lan Thử' && await p.evaluate(h => INTEM[1][0] === 'printPrepBatchLabel' && INTEM[1][1] === 'CU' && INTEM[1][2] === h, cu.expiresAt), [cu, await p.evaluate(() => INTEM)]);
  await cho(async () => !/CU/.test(await chu()));
  await the('NGAY', false); await p.waitForFunction(() => !$('o-xn').classList.contains('an')); await p.evaluate(() => [...document.querySelectorAll('#o-xn button')].find(b => b.textContent.trim() === 'Bỏ đi').click());
  await cho(async () => (await doc('prep_batches_gieogieo', 'ngay')).status !== 'active');
  kiem('«Bỏ đi»: ghi huỷ hết lô', (await doc('prep_batches_gieogieo', 'ngay')).qtyRemaining === 0);
  kiem('kiểm xong hết: qua bước hạn dùng', await cho(async () => !!(await doc('daily_openings_gieogieo', HOM_NAY)).expiryCheckedAt), await chu());

  // ── Check-out: còn hàng ĐÃ quá hạn thì xử lý trước, cả ba đường rời ca ──
  const hetHan = (c, id) => p.evaluate(([c, id, h]) => NoiKho.st.collection(c).doc(id).update({ expiresAt: h }), [c, id, GIO(-1)]);
  const LO = 'prep_batches_gieogieo', TEM = 'stock_containers_gieogieo', ca2 = async id => (await tat('employee_shifts_gieogieo')).filter(s => s.employeeId === id && !s.checkedOutAt).length;
  const loiBao = () => p.evaluate(() => $('toast').textContent);
  await hetHan(LO, 'xa'); await hetHan(TEM, 'SB');
  await p.evaluate(() => moCa()); await toiMan(/Minh Thử/);
  await go('#cin-pin', '2222'); await nutChu('Check-out');
  kiem('check-out: dừng lại hỏi đúng hàng đã quá hạn, hàng mới gia hạn không hỏi', await toiMan(/Còn hàng đã quá hạn/) && /XA/.test(await chu()) && /SB/.test(await chu()) && !/CU|SA|KOHAN/.test(await chu()) && await ca2('e2') === 1, await chu());
  await chup('check_out_qua_han');
  await nutChu('Quay lại'); await ngu(400);
  kiem('«Quay lại»: chưa check-out', await ca2('e2') === 1 && !/quá hạn/.test(await chu()));
  await go('#cin-pin', '2222'); await nutChu('Check-out'); await toiMan(/Còn hàng đã quá hạn/);
  await p.evaluate(() => { MAYIN = false; window.__pin = []; const h = window.hoiPin; window.hoiPin = (...a) => { __pin.push(a[0]); return h(...a); }; });
  kiem('màn ghi rõ ai đang xử lý', /Minh Thử xử lý trước khi check-out/.test(await chu()), await chu());
  await the('SB', true);
  await hop(); await bam('#dan-in');
  await cho(() => p.evaluate(() => /Chưa in được/.test($('dan-bao').textContent)));
  const sb = await doc(TEM, 'SB');
  kiem('máy in hỏng: gia hạn vẫn lưu, báo chưa in được, không cho bấm «Đã dán»', gan24(sb.expiresAt) && sb.expiryExtensions[0].source === 'pos_checkout' && await p.evaluate(() => /Chưa in được/.test($('dan-bao').textContent) && $('dan-xong').disabled && INTEM.length === 2), [sb, await p.evaluate(() => $('dan-bao').textContent)]);
  await bam('#dan-sau');
  kiem('«Để dán sau»: vẫn nhớ là chưa dán, làm tiếp việc đang dở', await cho(async () => !/SB/.test(await chu())) && (await doc(TEM, 'SB')).expiryExtensions[0].dan === false);
  await the('XA', false); await p.waitForFunction(() => !$('o-xn').classList.contains('an')); await p.evaluate(() => [...document.querySelectorAll('#o-xn button')].find(b => b.textContent.trim() === 'Bỏ đi').click());
  kiem('xử lý xong thì tự check-out, không phải bấm lại', await cho(async () => await ca2('e2') === 0) && (await doc(LO, 'xa')).status !== 'active' && await ca2('e1') === 1, await chu());
  kiem('hai người trong ca: check-out nhập PIN một lần, từng món quá hạn không hỏi lại, ghi đúng người check-out', !(await p.evaluate(() => __pin)).length && (await doc(TEM, 'SB')).expiryExtensions[0].by === 'Minh Thử', await p.evaluate(() => __pin));

  // ── In lại tem gia hạn ở Kho ▸ Tem kho ──
  await p.evaluate(() => { MAYIN = true; moKhoMan('openStockUseScreen'); });
  await cho(() => p.evaluate(() => { try { return $('warehouse').contentWindow.eval("cartons.some(c => c.code === 'SB' && (c.expiryExtensions || []).length)"); } catch (e) { return false; } }), 20000);
  await p.evaluate(() => moKhoMan('openStockLabelScreen'));
  await cho(() => p.evaluate(() => { try { return !!$('warehouse').contentDocument.getElementById('temGiaHanCho'); } catch (e) { return false; } }), 20000);
  const khoi = id => p.evaluate(id => $('warehouse').contentDocument.getElementById(id)?.innerText || '', id);
  const bamKho = (id, chu) => p.evaluate(([id, chu]) => [...$('warehouse').contentDocument.querySelectorAll('#' + id + ' button')].find(b => b.textContent.trim() === chu).click(), [id, chu]);
  kiem('Tem kho: mã để dán sau nằm ở mục chờ dán, mã đã dán ở mục in lại', /SB/.test(await khoi('temGiaHanCho')) && !/SA|CU/.test(await khoi('temGiaHanCho')) && /SA/.test(await khoi('temGiaHan')) && !/SB/.test(await khoi('temGiaHan')), [await khoi('temGiaHanCho'), await khoi('temGiaHan')]);
  if (process.env.ANH_DIR) { await ngu(500); await p.screenshot({ path: process.env.ANH_DIR + '/tem_gia_han.png' }); }
  await bamKho('temGiaHanCho', 'In tem');
  kiem('in ở Tem kho: đúng hạn mới, không gia hạn thêm', await cho(() => p.evaluate(() => INTEM.length === 3)) && await p.evaluate(h => INTEM[2][0] === 'printOpenLabel' && INTEM[2][1] === 'SB' && INTEM[2][2] === h && INTEM[2][3] === 1, sb.expiresAt) && (await doc(TEM, 'SB')).expiresAt === sb.expiresAt, await p.evaluate(() => INTEM));
  await ngu(300); await bamKho('temGiaHanCho', 'Đã dán');
  kiem('bấm «Đã dán»: rời mục chờ, ghi vào mã', await cho(async () => (await doc(TEM, 'SB')).expiryExtensions[0].dan === true && !(await khoi('temGiaHanCho')) && /SB/.test(await khoi('temGiaHan'))), [await doc(TEM, 'SB'), await khoi('temGiaHanCho')]);
  // Danh sách đổi khi màn đang mở (máy khác dán xong, chai vừa bán hết): nút trên dòng nào chỉ được đụng đúng mã dòng đó.
  const chuaDanDat = (id, v) => p.evaluate(async ([id, v]) => { const ref = NoiKho.st.collection('stock_containers_gieogieo').doc(id), e = (await ref.get()).data().expiryExtensions; e[e.length - 1].dan = v; await ref.update({ expiryExtensions: e }); }, [id, v]);
  await chuaDanDat('SA', false); await chuaDanDat('SB', false);
  await p.evaluate(() => moKhoMan('openStockLabelScreen'));
  await cho(async () => /SA[\s\S]*SB/.test(await khoi('temGiaHanCho')));
  await chuaDanDat('SA', true);
  await cho(() => p.evaluate(() => $('warehouse').contentWindow.eval("(cartons.find(c => c.id === 'SA').expiryExtensions.at(-1).dan) === true")));
  await bamKho('temGiaHanCho', 'Đã dán'); await ngu(1200);
  kiem('dòng đã đổi chỗ: bấm «Đã dán» ở dòng SA không ghi nhầm sang SB', (await doc(TEM, 'SB')).expiryExtensions.at(-1).dan === false && /SB/.test(await khoi('temGiaHanCho')) && !/SA/.test(await khoi('temGiaHanCho')), [await doc(TEM, 'SB'), await khoi('temGiaHanCho')]);
  await chuaDanDat('SB', true);
  // In tem rồi máy khác gia hạn tiếp, danh sách vẽ lại: «Đã dán» vẫn là tem đang cầm trên tay, tem mới còn chờ.
  const goc = await doc(TEM, 'SB');
  await chuaDanDat('SB', false);
  await cho(() => p.evaluate(() => $('warehouse').contentWindow.eval("cartons.find(c => c.id === 'SB').expiryExtensions.at(-1).dan === false")));
  await p.evaluate(() => moKhoMan('openStockLabelScreen'));
  await cho(async () => /SB/.test(await khoi('temGiaHanCho')));
  const inTruoc = await p.evaluate(() => INTEM.length);
  await bamKho('temGiaHanCho', 'In tem'); await cho(() => p.evaluate(n => INTEM.length === n + 1, inTruoc)); await ngu(300);
  await p.evaluate(async h => { const ref = NoiKho.st.collection('stock_containers_gieogieo').doc('SB'), e = (await ref.get()).data().expiryExtensions; await ref.update({ expiresAt: h, expiryExtensions: [...e, { id: 'gh_moi', at: h, to: h, dan: false }] }); }, GIO(48));
  await cho(() => p.evaluate(() => $('warehouse').contentWindow.eval("cartons.find(c => c.id === 'SB').expiryExtensions.at(-1).id === 'gh_moi'")));
  await p.evaluate(() => moKhoMan('openStockLabelScreen'));
  await cho(async () => /SB/.test(await khoi('temGiaHanCho'))); await ngu(300);
  await bamKho('temGiaHanCho', 'Đã dán'); await ngu(1200);
  const eSB = (await doc(TEM, 'SB')).expiryExtensions;
  kiem('in tem A rồi mới có lần gia hạn B: «Đã dán» chỉ tính tem A, B vẫn chờ dán', eSB.at(-2).dan === true && eSB.at(-1).dan === false && /SB/.test(await khoi('temGiaHanCho')), eSB);
  await p.evaluate(async o => { await NoiKho.st.collection('stock_containers_gieogieo').doc('SB').update({ expiresAt: o.expiresAt, expiryExtensions: o.expiryExtensions }); }, goc);
  await p.evaluate(n => { INTEM.length = n; }, inTruoc);

  await p.evaluate(async () => { const w = $('warehouse').contentWindow; await w.openPrepBatchScreen(); await w.loadPrepBatchesPOS(); w.printPrepBatchLabelNow('cu'); });
  kiem('lô bán thành phẩm: in lại ở màn Chế biến cũng ra hạn mới', await cho(() => p.evaluate(() => INTEM.length === 4)) && await p.evaluate(h => INTEM[3][1] === 'CU' && INTEM[3][2] === h, cu.expiresAt), await p.evaluate(() => INTEM));

  // [Review lần 8 · 5] hai màn mở sẵn cùng một lô: lần lưu sau không được lọt như «lần đầu», «Đã dán» tem cũ không nuốt tem mới.
  await p.evaluate(h => NoiKho.st.collection('prep_batches_gieogieo').doc('hai').set({ prepId: 'pearl', prepName: 'Trân châu', batchCode: 'HAI', status: 'active', shelfLifeType: 'hours', shelfLifeHours: 4, unitBase: 100, qtyRemaining: 100, expiresAt: h }), GIO(2));
  await p.evaluate(async () => {
    const d = await NoiKho.st.collection('prep_batches_gieogieo').doc('hai').get();
    const man = () => ({ kind: 'prep', name: 'Trân châu', code: 'HAI', ref: { id: 'hai', ...d.data() }, extendable: true, left: 100 });
    NoiKho.giaHan(man(), { id: 'e1', fullName: 'Lan Thử' }, 'pos', () => {});
    NoiKho.giaHan(man(), { id: 'e2', fullName: 'Minh Thử' }, 'pos', () => {});          // màn thứ hai còn thấy «chưa gia hạn lần nào»
  });
  kiem('hai máy cùng gia hạn: một lần được ghi, máy kia phải qua mã quản lý như lần hai', await cho(() => p.evaluate(() => !$('o-pin').classList.contains('an') && /Gia hạn lần 2/.test($('pin-tieu').textContent))) && (await doc('prep_batches_gieogieo', 'hai')).expiryExtensions.length === 1, await p.evaluate(() => $('pin-tieu').textContent));
  const tem_A = await doc('prep_batches_gieogieo', 'hai');
  await pin('3337'); await cho(async () => (await doc('prep_batches_gieogieo', 'hai')).expiryExtensions.length === 2); await hop(); await bam('#dan-sau');
  await p.evaluate(o => NoiKho.temHan.daDan('prep', o, { fullName: 'Lan Thử' }), { id: 'hai', expiryExtensions: tem_A.expiryExtensions });
  const e2 = (await doc('prep_batches_gieogieo', 'hai')).expiryExtensions;
  kiem('bấm «Đã dán» cho tem A: tem B vẫn chờ dán', e2.length === 2 && e2[0].dan === true && e2[1].dan === false && e2[0].id !== e2[1].id, e2);
  await p.evaluate(() => NoiKho.st.collection('prep_batches_gieogieo').doc('hai').update({ status: 'used_up', expiryExtensions: [] }));

  // Người giữ két giao két rồi check-out: két sang tay trước, xong mới hỏi «dùng bù» rồi hàng quá hạn.
  await p.evaluate(() => moCa()); await toiMan(/Chấm công|Ca làm việc/); await ngu(400);
  await go('#cin-pin', '2222'); await nutChu('Check-in'); await cho(async () => await ca2('e2') === 1); await ngu(500);
  await hetHan(LO, 'cu');
  await p.evaluate(d => NoiKho.st.collection('prep_transactions_gieogieo').doc('het_lo').set({ businessDate: d, prepId: 'thach', prepName: 'Thạch', type: 'CONSUMPTION', qty: -50, referenceId: 'bill_x', createdAt: new Date().toISOString() }), HOM_NAY);
  await go('#cin-pin', '1111'); await nutChu('Check-out'); await toiMan(/Giao két/); await nutChu('Bắt đầu đếm');
  for (const m of ['1111', '2222']) { await demTien({ 500000: 2 }); await p.evaluate(() => caKy()); await pin(m); }
  const dangHoiBu = () => p.evaluate(() => $('o-bu').classList.contains('an') ? '' : $('o-bu').innerText);
  kiem('giao két rồi check-out: hỏi người giao đã dùng gì thay, két đã sang tay, chưa ra ca', await cho(async () => /Lan Thử[\s\S]*Thạch · 50[\s\S]*Dùng Trân châu thay/.test(await dangHoiBu())) && (await doc('shift_segments_gieogieo', HOM_NAY + '_2')).custodianId === 'e2' && await ca2('e1') === 1 && /Minh Thử giữ két/.test(await chu()), [await dangHoiBu(), await chu()]);
  await p.click('#bu-sau'); await ngu(400);
  kiem('«Để sau»: vẫn trong ca, két không quay lại', await ca2('e1') === 1 && !(await dangHoiBu()));
  await go('#cin-pin', '1111'); await nutChu('Check-out'); await cho(async () => !!(await dangHoiBu()));
  await p.click('#o-bu input[value="sub:prep:pearl"]'); await p.click('#bu-ok');
  const phieu = () => doc('prep_shortage_recons_gieogieo', HOM_NAY + '_thach');
  await cho(async () => !!(await phieu()));
  kiem('câu trả lời ghi đúng người giao két', Object.values((await phieu()).checkoutAnswers).map(a => a.employeeId + a.choice).join() === 'e1sub:prep:pearl', await phieu());
  kiem('trả lời xong thì hỏi tiếp hàng quá hạn, người giao chưa ra ca', await toiMan(/Còn hàng đã quá hạn/) && (await doc('shift_segments_gieogieo', HOM_NAY + '_2')).custodianId === 'e2' && await ca2('e1') === 1, await chu());
  await the('CU', true); await ngu(300);
  kiem('gia hạn lần hai: hỏi mã quản lý, PIN nhân viên không qua', await p.evaluate(() => { const c = !$('o-pin').classList.contains('an') && /Gia hạn lần 2/.test($('pin-tieu').textContent); $('pin-nhap').value = '1111'; xacPin(); return c && !$('o-pin').classList.contains('an'); })); await pin('3337'); await dan();
  kiem('giao két rồi check-out: hàng quá hạn ghi tên người giao', (await doc(LO, 'cu')).expiryExtensions.at(-1).by === 'Lan Thử');
  kiem('giao két: xử lý xong thì người giao tự check-out', await cho(async () => await ca2('e1') === 0) && await ca2('e2') === 1, await chu());

  // Người cuối kết ca (một mình: không hỏi PIN). Nguyên liệu «Bỏ đi» → báo hết ở Kho → quay lại làm tiếp.
  await ngu(500); await hetHan(TEM, 'SA');
  await p.evaluate(() => moCa()); await ngu(1000); await cho(() => p.evaluate(() => [...document.querySelectorAll('#m-ca button')].some(b => b.textContent.trim() === 'Kết ca')));
  await nutChu('Kết ca'); await nutChu('Đối soát tiền mặt');
  kiem('kết ca: người cuối cũng phải xử lý trước khi check-out', await toiMan(/Còn hàng đã quá hạn/) && /SA/.test(await chu()) && await ca2('e2') === 1, await chu());
  await the('SA', false);
  await p.waitForFunction(() => !$('o-xn').classList.contains('an')); await p.evaluate(() => [...document.querySelectorAll('#o-xn button')].find(b => b.textContent.trim() === 'Bỏ đi').click());
  kiem('nguyên liệu «Bỏ đi»: báo hết tại chỗ, tự check-out và sang đếm tiền', await cho(async () => await ca2('e2') === 0) && await cho(() => p.evaluate(() => !!$('ms-500000'))), await chu());
  const saHet = await doc(TEM, 'SA');
  kiem('mã đã đóng, ghi đúng người và lý do hết hạn', saHet.status === 'finished' && saHet.finishedByEmployeeId === 'e2' && saHet.finishReason === 'Hết hạn', saHet);

  // ── Đóng ngày: lô chưa ghi hạn không được hỏi đầu ca → Quản lý được nhắc, dù hôm nay không bán món đó ──
  await p.evaluate(() => NoiKho.ketCa());
  const lech = await tat('stock_anomalies_gieogieo');
  kiem('đóng ngày: lô thiếu hạn của món không bán hôm nay vẫn được nhắc, một dòng', lech.length === 1 && lech[0].id === 'thieu_han_kohan' && lech[0].kind === 'thieu_han' && /KOHAN/.test(lech[0].note) && lech[0].status === 'open', lech);

  console.log(dat + ' đạt, ' + loi + ' hỏng');
  await br.close(); web.close();
  process.exit(loi ? 1 : 0);
})().catch(e => { console.log('Error', e.message.slice(0, 400)); console.log(dat + ' đạt, ' + (loi + 1) + ' hỏng'); process.exit(1); });
