// Review lần 6 · 07: việc cân nhóm dễ nhầm làm được ở quầy mới, từ lúc tạo đến khi biến mất.
// Chạy: cd tools/loi_ghi && npx firebase emulators:exec --config firebase_e3.json --only database,firestore --project demo-gieo "node ../noi_kho/e2e_noi_e2.js"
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
let dat_ = 0, loi = 0;
const kiem = (ten, dung, ct) => { dung ? dat_++ : loi++; console.log((dung ? 'ĐẠT ' : 'HỎNG') + ' ' + ten + (dung ? '' : ' — ' + JSON.stringify(ct))); };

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

const E2 = 'duty_digests_gieogieo/_engine2';
const caLam = (id, ten, ngay, ra) => ({ employeeId: id, employeeName: ten, businessDate: ngay, roles: ['barista'], checkedInAt: new Date(Date.now() - (ra ? 86400000 : 3600000)).toISOString(), checkedOutAt: ra ? new Date(Date.now() - 50000000).toISOString() : null });
const DU_LIEU = () => ({
  inventory_items_gieogieo: { tea: { name: 'Trà', unit: 'g', vesselIds: ['v1'], trackingMode: 'unit', stockManaged: true, active: true, currentStock: 1000, nhomDeNham: 'Cốt', packagingUnits: [{ name: 'gói', baseQty: 1000 }] } },
  prep_vessels_gieogieo: { v1: { name: 'Khay thử', variants: [{ id: 'a', label: 'Mặc định', tareG: 200 }] } },
  prep_items_gieogieo: { sg: { name: 'Cốt sữa gạo', unit: 'g', currentStock: 500, active: true, nhomDeNham: 'Cốt' } },
  prep_batches_gieogieo: Object.fromEntries([['b1', 'SG-01'], ['b2', 'SG-02']].map(([id, ma]) => [id, { prepId: 'sg', prepName: 'Cốt sữa gạo', unit: 'g', status: 'active', qtyInitial: 250, qtyRemaining: 250, unitBase: 250, batchCode: ma, finishedAt: new Date(Date.now() - 7200000).toISOString(), expiresAt: new Date(Date.now() + 36000000).toISOString() }])),
  employees_gieogieo: { e1: { fullName: 'Chi Thử', pin: '1111', active: true }, e2: { fullName: 'Minh Thử', pin: '2222', active: true } },
  employee_shifts_gieogieo: { nay: caLam('e1', 'Chi Thử', HOM_NAY), minh: caLam('e2', 'Minh Thử', HOM_NAY) },
  daily_openings_gieogieo: { [HOM_NAY]: { businessDate: HOM_NAY, openingCash: 0, staff: 'Chi Thử', staffEmployeeId: 'e1', createdAt: new Date().toISOString(), expiryCheckedAt: new Date().toISOString() } },
  duty_digests_gieogieo: { _engine2: { enabled: true, mode: 'active', protocolVersion: 1, fleetConfirmed: true, workerHeartbeatAt: new Date().toISOString(), controlledItemIds: [], fromDate: HOM_QUA, revision: 1, settingsRevision: 1 } },
  [E2 + '/mixup_watch']: { w1: { id: 'w1', storeId: 'gg01', group: 'Cốt', active: true, from: HOM_QUA, until: khoa(VN(Date.now() + 7 * 86400000)), employeeIds: ['e1'], items: [{ id: 'sg', kind: 'prep', name: 'Cốt sữa gạo', unit: 'g' }, { id: 'tea', kind: 'item', name: 'Trà', unit: 'g' }] } }
});

(async () => {
  await new Promise(r => web.listen(0, '127.0.0.1', r));
  const WEB = 'http://127.0.0.1:' + web.address().port + '/Posgieo%202.0/chay_thu/thu_posgieo_moi_' + (process.env.VO || 'v35') + '.html';
  await rest('PUT', '.settings/rules', fs.readFileSync(path.join(ROOT, 'tools/loi_ghi/rules_thu.json'), 'utf8'));
  await rest('DELETE', 'orders_gieogieo'); await rest('DELETE', 'active_units_gieogieo'); await rest('DELETE', 'rev_marks_gieogieo');
  await fetch(`http://127.0.0.1:${FS}/emulator/v1/projects/demo-gieo/databases/(default)/documents`, { method: 'DELETE' });
  await rest('DELETE', 'menu_togo_gieogieo'); await rest('DELETE', 'menu_gieogieo');
  const nut = (code, so, unit) => ({ code, unitBase: so, openedAt: Date.parse('2026-12-21T01:00:00Z'), capacity: 1000, unit });
  await rest('PUT', 'active_units_gieogieo', { tea: { A: nut('STA', 300, 'g') }, milk: { M: nut('STM', 120, 'ml') }, syrup: { S: nut('STS', 400, 'ml') } });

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
  const moApp = async () => {
    await p.goto(URL_);
    await p.waitForFunction(() => window.NoiKho && NoiKho.caSanSang, null, { timeout: 30000 });
    await p.evaluate(() => { const g = window.toast; window.toast = m => { console.log('TOAST ' + m); g(m); }; typeof dongChao === 'function' && dongChao(); const d = $('m-dn'); d && d.classList.add('an'); });
    await p.evaluate(() => { moMan('m-ca'); veCa(); });
  };
  await moApp();
  const tat = c => p.evaluate(async c => (await NoiKho.st.collection(c).get()).docs.map(d => ({ id: d.id, ...d.data() })), c);
  const cho = async (f, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await ngu(150); } return false; };
  const chu = () => p.evaluate(() => $('ca-cuon').innerText);
  const toiMan = async (re, ms) => cho(async () => re.test(await chu()), ms);
  const pin = async v => { await p.waitForFunction(() => !$('o-pin').classList.contains('an'), null, { timeout: 8000 }); await p.evaluate(v => { $('pin-nhap').value = v; xacPin(); }, v); await ngu(250); };
  const bam = sel => p.evaluate(s => { const n = document.querySelector(s); if (!n) throw new Error('không thấy ' + s); n.click(); }, sel);
  const nhapO = (id, v) => p.evaluate(([i, v]) => { $(i).value = v; }, [id, v]);
  const anh = async t => { if (process.env.ANH) { await ngu(400); await p.screenshot({ path: process.env.ANH + '/' + t + '.png' }); } };

  kiem('chưa có việc thì không hiện dòng cân nhóm', !/Cân nhóm dễ nhầm/.test(await chu()), await chu());
  // Máy chủ giao việc khi Chi check-in — gọi đúng hàm đó.
  await p.evaluate(async () => {
    const s = UnitEngine2Store.create({ storeId: 'gg01', fstore: NoiKho.st, collection: k => GieoData.collFor(k + '_gieogieo', 'gg01') });
    await s.handover('nay');
  });
  const viec = async () => (await tat(E2 + '/tasks')).filter(t => t.kind === 'mixup_group_weigh');
  kiem('tạo đúng một việc cân nhóm, đích danh Chi', (await viec()).length === 1 && (await viec())[0].assigneeIds.join() === 'e1', await viec());
  kiem('màn Ca hiện dòng cân nhóm cho Chi', await toiMan(/Cân nhóm dễ nhầm\s*Giao cho Chi Thử/), await chu());
  await anh('nhom-ca');
  await moApp();
  kiem('tải lại màn vẫn còn việc', await toiMan(/Cân nhóm dễ nhầm/), await chu());
  await bam('#ca-nhom-go');
  kiem('mở đúng các lô cần cân', await toiMan(/Mã lô SG-01[\s\S]*Mã lô SG-02[\s\S]*Trà[\s\S]*Gồm cả gói chưa mở/), await chu());
  await anh('nhom-can');
  await bam('#nh-ok'); await ngu(300);
  kiem('chưa cân đủ thì không hỏi PIN', await p.evaluate(() => $('o-pin').classList.contains('an')), null);
  await nhapO('nh-0-0', '200'); await nhapO('nh-0-1', '290');
  kiem('món cân được: nút cân + ô đếm gói chưa mở, không có ô gõ gam', await p.evaluate(() => $('nh-1-0').type === 'hidden' && !!document.querySelector('[data-oc="nh-1-0"] .oc-nut') && !!document.querySelector('[data-oc="nh-1-0"] .oc-goi input') && $('nh-0-0').type !== 'hidden'), await chu());
  await bam('[data-oc="nh-1-0"] .oc-nut'); await ngu(500); await p.evaluate(() => { '200'.split('').forEach(canPhim); canXong(); });      // gói đang mở đã cạn: đúng bằng bì
  await bam('#nh-ok'); await ngu(300);
  kiem('cân rồi mà chưa đếm gói chưa mở: chưa cho xác nhận', await p.evaluate(() => $('o-pin').classList.contains('an') && $('nh-1-0').value === ''), null);
  await p.evaluate(() => { const o = document.querySelector('[data-oc="nh-1-0"] .oc-goi input'); o.value = '1'; o.dispatchEvent(new Event('input')); });      // + 1 gói 1.000 g
  await bam('#nh-ok'); await pin('2222');
  await ngu(500);
  kiem('người khác (Minh) không xác nhận được', (await viec())[0].pending === true, await viec());
  await p.evaluate(() => { typeof dongLop === 'function' && dongLop('o-pin'); });
  await bam('#nh-ok'); await pin('1111');
  kiem('Chi xác nhận → việc đóng đúng mã gốc', await cho(async () => (await viec())[0].status === 'done' || (await viec())[0].pending === false), await viec());
  const bc = (await tat(E2 + '/evidence'))[0];
  kiem('bằng chứng: cộng đủ các lô', bc && bc.byEmployeeId === 'e1' && bc.result.counts.sg === 490 && bc.result.counts.tea === 1000, bc);
  await cho(async () => ((await tat(E2 + '/mixup_watch'))[0].log || []).length > 0);        // theo dõi ghi ngay sau bằng chứng
  const w = (await tat(E2 + '/mixup_watch'))[0];
  kiem('kết quả về đúng theo dõi của nhóm', w.log && w.log.length === 1 && w.clean === 1, w);
  kiem('việc biến mất khỏi màn Ca', await cho(async () => !/Cân nhóm dễ nhầm/.test(await chu())), await chu());
  await moApp(); await ngu(1500);
  kiem('tải lại màn việc không quay lại', !/Cân nhóm dễ nhầm/.test(await chu()), await chu());

  await br.close(); web.close();
  console.log(dat_ + ' đạt, ' + loi + ' hỏng'); process.exit(loi ? 1 : 0);
})().catch(e => { console.error(e.stack); process.exit(1); });
