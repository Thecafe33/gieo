// Bước thử 4.2 trên Firebase Realtime Database emulator. Cách chạy: xem README.md cùng thư mục.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const { spawn } = require('child_process');
const proxy = require('./proxy');
const SDK = process.env.FIREBASE_SDK || path.join(__dirname, '../../node_modules/firebase');
const EMU = Number(process.env.EMU_PORT || 9123), NS = 'demo-gieo-default-rtdb';
const RULES = fs.readFileSync(path.join(__dirname, 'rules_thu.json'), 'utf8');
const ngu = ms => new Promise(r => setTimeout(r, ms));

// ---- quyền chủ trên emulator: nạp dữ liệu và đọc lại để chấm ----
const rest = async (method, p, body) => {
  const res = await fetch(`http://127.0.0.1:${EMU}/${p}.json?ns=${NS}`, { method, headers: { Authorization: 'Bearer owner' }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
  if (!res.ok) throw new Error(method + ' ' + p + ' ' + res.status + ' ' + await res.text());
  return res.json();
};
const tem = (unitBase, openedAt, them) => ({ unitBase, openedAt, capacity: unitBase, unit: 'g', ...them });
const nap = async units => { await rest('DELETE', 'orders_gieogieo'); await rest('DELETE', 'active_units_gieogieo'); await rest('PUT', 'active_units_gieogieo', units); };
const bill = async () => (await rest('GET', 'orders_gieogieo/2026/12/22')) || {};
const kho = async () => (await rest('GET', 'active_units_gieogieo')) || {};

const KQ = []; let loiChung = 0;
const ket = (ma, ten, dat, so) => { KQ.push({ ma, ten, dat, so }); if (!dat) loiChung++; console.log((dat ? 'ĐẠT ' : 'HỎNG') + ' ' + ma + ' ' + ten + (so ? ' — ' + so : '')); };

// ---- trang chạy lõi ghi ----
const web = http.createServer((q, r) => {
  const u = q.url.split('?')[0];
  if (u === '/') { r.setHeader('content-type', 'text/html'); return r.end('<!doctype html><script src="/app.js"></script><script src="/db.js"></script><script src="/loi_ghi.js"></script>'); }
  const f = { '/app.js': SDK + '/firebase-app-compat.js', '/db.js': SDK + '/firebase-database-compat.js', '/loi_ghi.js': __dirname + '/loi_ghi.js' }[u];
  if (!f) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', 'text/javascript'); r.end(fs.readFileSync(f));
});
let WEB;
const khoiTao = async (page, px, hopLoai) => {
  await page.goto(WEB);
  await page.evaluate(([port, ns, loai]) => {
    firebase.initializeApp({ projectId: 'demo-gieo', databaseURL: `https://${ns}.firebaseio.com` });
    const db = firebase.database(); db.useEmulator('127.0.0.1', port, { mockUserToken: { sub: 'pos' } });
    LoiGhi.init(db); if (loai) LoiGhi.hop.loai = loai;
    window.db = db; window.XONG = [];
  }, [px.port, NS, hopLoai || '']);
};

// Trình duyệt thật, tắt ngang bằng SIGKILL cả nhóm tiến trình (như Android «buộc dừng»)
async function moMay(dir, px, loai) {
  try { fs.unlinkSync(dir + '/DevToolsActivePort'); } catch (e) {}
  const con = spawn(chromium.executablePath(), ['--headless=new', '--no-sandbox', '--remote-debugging-port=0', '--user-data-dir=' + dir, 'about:blank'], { detached: true, stdio: 'ignore' });
  let port;
  for (let i = 0; i < 200 && !port; i++) { await ngu(50); try { port = fs.readFileSync(dir + '/DevToolsActivePort', 'utf8').split('\n')[0]; } catch (e) {} }
  const br = await chromium.connectOverCDP('http://127.0.0.1:' + port);
  const page = br.contexts()[0].pages()[0] || await br.contexts()[0].newPage();
  await khoiTao(page, px, loai);
  return { page, async tatNgang() { const het = new Promise(r => con.on('exit', r)); process.kill(-con.pid, 'SIGKILL'); await het; await br.close().catch(() => {}); await ngu(300); } };
}

(async () => {
  await new Promise(r => web.listen(0, '127.0.0.1', r)); WEB = 'http://127.0.0.1:' + web.address().port + '/';
  await rest('PUT', '.settings/rules', RULES);
  const br = await chromium.launch();
  const may = async (px, loai) => { const c = await br.newContext(); const p = await c.newPage(); p.on('pageerror', e => { console.log('pageerror', e.message); loiChung++; }); await khoiTao(p, px, loai); return p; };
  const px = proxy(EMU); await px.nghe();
  const tong = (k, mon) => Object.values(k[mon] || {}).reduce((s, t) => s + (t.unitBase || 0), 0);
  const tron = x => Math.round(x * 100) / 100;

  // ===== 1. Bill đã có → cả lượt bị từ chối =====
  {
    await nap({ tra: { A: tem(100, 1), B: tem(1000, 2) } });
    const p = await may(px);
    await p.evaluate(async () => (await LoiGhi.ban('GG1', { tra: 30 }, 30000)).xong);
    const truoc = tong(await kho(), 'tra');
    const r = await p.evaluate(async () => {
      const u = { 'active_units_gieogieo/tra/A/unitBase': firebase.database.ServerValue.increment(-30), 'orders_gieogieo/2026/12/22/GG1': { gui: 'GG1', luc: 1, tong: 30000 } };
      try { await db.ref().update(u); return 'đã ghi'; } catch (e) { return e.code || e.message; }
    });
    const sau = tong(await kho(), 'tra');
    ket('1a', 'Gửi lại bill đã có: từ chối trọn lượt, tem không đổi', /PERMISSION/i.test(r) && truoc === 1070 && sau === 1070, `tem trước ${truoc}, sau ${sau}; máy chủ trả ${r}`);
    const huy = await p.evaluate(async () => { try { await db.ref('orders_gieogieo/2026/12/22/GG1').update({ trangThai: 'huy' }); return 'được'; } catch (e) { return e.code; } });
    ket('1b', 'Huỷ (đánh dấu) bill đã có vẫn ghi được', huy === 'được', huy);
    const cu = await p.evaluate(async () => { try { await db.ref('orders_gieogieo/12/22/x').set({ gui: 'x', luc: 1, tong: 1 }); return 'đã ghi'; } catch (e) { return e.code; } });
    ket('1c', 'Đường bill không có năm bị từ chối', /PERMISSION/i.test(cu), cu);
    await p.context().close();
    const p2 = await may(px);
    await p2.evaluate(async () => (await LoiGhi.ban('GG1', { tra: 10 }, 1)).xong);   // máy khác tạo trùng mã GG1
    const b = await bill(), d = await p2.evaluate(() => LoiGhi.dem);
    ket('1d', 'Bill KHÁC trùng mã: không bị nuốt, lưu sang mã ~2 và trừ đủ', !!b['GG1~2'] && tong(await kho(), 'tra') === 1060 && d.trungMa === 1, `mã đã lưu: ${Object.keys(b).join(', ')}`);
    await p2.context().close();
  }

  // ===== 2. Tem vừa đóng → cả lượt bị từ chối, tính lại rồi trừ tem còn mở =====
  {
    await nap({ tra: { A: tem(100, 1), B: tem(1000, 2) } });
    const p = await may(px);
    const r = await p.evaluate(async () => {
      const u = { 'active_units_gieogieo/tra/DA_DONG/unitBase': firebase.database.ServerValue.increment(-5), 'orders_gieogieo/2026/12/22/GG2': { gui: 'GG2', luc: 1, tong: 1 } };
      try { await db.ref().update(u); return 'đã ghi'; } catch (e) { return e.code || e.message; }
    });
    ket('2a', 'Trừ vào tem không còn: từ chối, không sinh tem ma, không sinh bill', /PERMISSION/i.test(r) && !(await kho()).tra.DA_DONG && !(await bill()).GG2, r);
    await p.evaluate(() => LoiGhi.nghe('tra'));
    px.ngat();
    await rest('DELETE', 'active_units_gieogieo/tra/A');       // máy khác báo hết tem A trong lúc máy này mất mạng
    await p.evaluate(async () => { window.cho = (await LoiGhi.ban('GG3', { tra: 40 }, 1)).xong; });
    px.noi();
    await p.evaluate(() => cho);
    const k = await kho(), b = (await bill()).GG3, d = await p.evaluate(() => LoiGhi.dem);
    ket('2b', 'Mất mạng, tem A bị đóng: nối lại thì bị từ chối rồi tự trừ sang tem B', !k.tra.A && k.tra.B.unitBase === 960 && b && b.truKho.tra.B === 40, `bị từ chối ${d.biTuChoi} lần; tem B còn ${k.tra.B.unitBase}`);
    await p.context().close();
  }

  // ===== 2c. Tem đang chờ huỷ, khoá cân; 2d. bị từ chối mãi thì vẫn giữ bill =====
  {
    await nap({ tra: { A: tem(100, 1, { discardPending: true }), B: tem(1000, 2) } });
    const p = await may(px);
    const r = await p.evaluate(async () => {
      try { await db.ref().update({ 'active_units_gieogieo/tra/A/unitBase': firebase.database.ServerValue.increment(-5) }); return 'đã ghi'; } catch (e) { return e.code; }
    });
    const khoa = await p.evaluate(async () => { try { await db.ref('active_units_gieogieo/tra/__prepLock').set({ batchId: 'm1' }); return 'được'; } catch (e) { return e.code; } });
    await p.evaluate(async () => (await LoiGhi.ban('GG4', { tra: 30 }, 1)).xong);
    const k = await kho();
    ket('2c', 'Tem chờ huỷ không bị trừ; node khoá cân vẫn ghi được', /PERMISSION/i.test(r) && khoa === 'được' && k.tra.A.unitBase === 100 && k.tra.B.unitBase === 970, `tem A ${k.tra.A.unitBase}, tem B ${k.tra.B.unitBase}`);
    const rules = JSON.parse(RULES); rules.rules.active_units_gieogieo.$mon.$tem.unitBase['.validate'] = 'false';
    await rest('PUT', '.settings/rules', JSON.stringify(rules));
    await p.evaluate(async () => (await LoiGhi.ban('GG5', { tra: 30 }, 1)).xong);
    await rest('PUT', '.settings/rules', RULES);
    const b = (await bill()).GG5, con = (await kho()).tra.B.unitBase;
    ket('2d', 'Trừ kho bị từ chối 8 lần liền: vẫn lưu bill, đánh dấu «chưa trừ»', !!b && b.chuaTru === true && b.can.tra === 30 && con === 970, b ? `chuaTru=${b.chuaTru}, tem không đổi (${con})` : 'MẤT BILL');
    await p.context().close();
  }

  // ===== 3. Hai máy bán cùng nguyên liệu =====
  const haiMay = async (matMang) => {
    await nap({ tra: { A: tem(300, 1), B: tem(100000, 2) } });
    const m1 = await may(px), m2 = await may(px);
    for (const m of [m1, m2]) await m.evaluate(() => LoiGhi.nghe('tra'));
    if (matMang) px.ngat(); else px.tre = 80;
    const ban = (m, ten) => m.evaluate(async (ten) => { for (let i = 0; i < 30; i++) { XONG.push((await LoiGhi.ban(ten + i, { tra: 7 }, 1)).xong); await new Promise(r => setTimeout(r, 10)); } }, ten);
    await Promise.all([ban(m1, 'M1_'), ban(m2, 'M2_')]);
    if (matMang) px.noi();
    await Promise.all([m1, m2].map(m => m.evaluate(() => Promise.all(XONG))));
    px.tre = 0;
    const k = await kho(), ds = Object.values(await bill());
    const theoBill = {}; ds.forEach(b => Object.entries((b.truKho || {}).tra || {}).forEach(([t, q]) => theoBill[t] = (theoBill[t] || 0) + q));
    const d = await Promise.all([m1, m2].map(m => m.evaluate(() => LoiGhi.dem)));
    const r = { bills: ds.length, tong: tron(tong(k, 'tra')), A: tron(k.tra.A.unitBase), B: tron(k.tra.B.unitBase),
      khopSo: tron(300 - k.tra.A.unitBase) === tron(theoBill.A || 0) && tron(100000 - k.tra.B.unitBase) === tron(theoBill.B || 0),
      tuChoi: d[0].biTuChoi + d[1].biTuChoi, chuaTru: ds.filter(b => b.chuaTru).length };
    await m1.context().close(); await m2.context().close();
    return r;
  };
  for (const [ma, ten, mm] of [['3a', 'Hai máy bán dồn dập cùng lúc (mạng trễ 80 ms)', false], ['3b', 'Hai máy cùng mất mạng, bán, rồi nối lại', true]]) {
    const r = await haiMay(mm);
    ket(ma, ten, r.bills === 60 && r.tong === 100300 - 420 && r.A === 0 && r.B === 99880 && r.khopSo && !r.chuaTru,
      `${r.bills}/60 bill; tem A ${r.A}, tem B ${r.B}; khớp sổ bill ${r.khopSo ? 'có' : 'KHÔNG'}; bị từ chối ${r.tuChoi} lần; chưa trừ ${r.chuaTru}`);
  }
  {
    const rules = JSON.parse(RULES); delete rules.rules.active_units_gieogieo.$mon.$tem.unitBase;
    await rest('PUT', '.settings/rules', JSON.stringify(rules));
    const r = await haiMay(true);
    await rest('PUT', '.settings/rules', RULES);
    ket('3c', 'Đối chứng: bỏ luật chặn âm thì tổng vẫn đúng nhưng chia tem SAI', r.tong === 100300 - 420 && r.A < 0, `tem A ${r.A} (âm) trong khi tem B còn ${r.B}`);
  }

  // ===== 3d. Ghi nợ thật (mọi tem đã cạn) và lô BTP =====
  {
    await nap({ tra: { A: tem(10, 1) }, tranchau: { L1: tem(500, 1, { chgBase: 500 }) } });
    const p = await may(px);
    await p.evaluate(async () => (await LoiGhi.ban('NO1', { tra: 25, tranchau: 40, sua: 5 }, 1)).xong);
    const k = await kho(), b = (await bill()).NO1;
    ket('3d', 'Hết hàng thì ghi nợ vào tem (B4); món chưa mở tem ghi vào bill', k.tra.A.unitBase === -15 && b.thieuTem.sua === 5, `tem trà ${k.tra.A.unitBase}; thiếu tem sữa ${b.thieuTem.sua}`);
    const l = k.tranchau.L1, cong = Object.values(l.chg || {}).reduce((s, e) => s + e.d, 0);
    ket('3e', 'Lô bán thành phẩm: nhật ký ghi cùng lượt, unitBase = chgBase + Σ chg', l.unitBase === 460 && l.chgBase + cong === l.unitBase, `còn ${l.unitBase} = ${l.chgBase} + (${cong})`);
    await p.context().close();
  }

  // ===== 4. Tắt app =====
  const motLan = async (ten, chuanBi, choTruocKhiTat, loai) => {
    await nap({ tra: { A: tem(1000, 1) } });
    const dir = fs.mkdtempSync(os.tmpdir() + '/may-');
    let m = await moMay(dir, px, loai);
    await m.page.evaluate(() => LoiGhi.nghe('tra'));
    await ngu(500);                       // để hồ sơ trình duyệt ổn định
    chuanBi();
    await m.page.evaluate(async () => { await LoiGhi.ban('K1', { tra: 50 }, 1); });
    await choTruocKhiTat();
    await m.tatNgang();
    const truocMo = Object.keys(await bill()).length;
    px.noi();
    m = await moMay(dir, px, loai);
    const conCho = await m.page.evaluate(() => LoiGhi.dayHopCho());
    await ngu(300);
    const r = { truocMo, conCho, bills: Object.keys(await bill()).length, con: (await kho()).tra.A.unitBase, dem: await m.page.evaluate(() => LoiGhi.dem) };
    await m.tatNgang(); fs.rmSync(dir, { recursive: true, force: true });
    return r;
  };
  {
    const r = await motLan('mất mạng', () => px.ngat(), () => ngu(500));
    ket('4a', 'Mất mạng, bán, tắt app, mở lại: đúng 1 bill, trừ 1 lần', r.truocMo === 0 && r.bills === 1 && r.con === 950, `trước khi mở lại máy chủ có ${r.truocMo} bill; sau ${r.bills}; tem còn ${r.con}`);
  }
  {
    const r = await motLan('mất hồi đáp', () => px.chanVe = true, async () => { for (let i = 0; i < 100 && !(await bill()).K1; i++) await ngu(50); await ngu(500); });
    ket('4b', 'Máy chủ đã nhận nhưng mất hồi đáp, tắt app, mở lại: không trừ hai lần', r.truocMo === 1 && r.bills === 1 && r.con === 950 && r.dem.daCo === 1, `gửi lại ${r.conCho} bill, bị từ chối vì đã có; tem còn ${r.con}`);
  }
  {
    await nap({ tra: { A: tem(1000, 1) } });
    const p = await may(px);
    await p.evaluate(() => LoiGhi.nghe('tra'));
    px.ngat();
    await p.evaluate(async () => { window.cho = (await LoiGhi.ban('S1', { tra: 50 }, 1)).xong; });
    px.noi();
    await p.evaluate(() => Promise.all([cho, LoiGhi.dayHopCho()]));
    ket('4c', 'Mất mạng rồi có lại (app không tắt): 1 bill, trừ 1 lần', Object.keys(await bill()).length === 1 && (await kho()).tra.A.unitBase === 950);
    await p.context().close();
  }
  // 4d. Tắt NGAY sau khi bấm bán (chưa kịp xuống đĩa?)
  for (const loai of ['local', 'idb']) {
    for (const tre of [0, 1000]) {
      let mat = 0, sai = 0; const N = 8;
      for (let i = 0; i < N; i++) {
        const r = await motLan('ngay', () => px.ngat(), () => ngu(tre), loai);
        if (r.bills === 0) mat++; else if (r.bills !== 1 || r.con !== 950) sai++;
      }
      if (loai === 'local') ket(`4d-doi-chung-${tre}`, `ĐỐI CHỨNG hộp chờ localStorage, tắt ngang sau ${tre} ms: bill bị mất`, mat > 0 && !sai, `mất ${mat}/${N}`);
      else ket(`4d-${tre}`, `Hộp chờ IndexedDB ghi chắc, tắt ngang sau ${tre} ms: không mất bill`, !mat && !sai, `mất ${mat}/${N}, sai ${sai}`);
    }
  }

  // ===== 5. Bill 30 nguyên liệu trên mạng yếu =====
  {
    const units = {}, can = {};
    for (let i = 0; i < 30; i++) { units['nl' + i] = { A: tem(10, 1), B: tem(100000, 2) }; can['nl' + i] = 12.5; }
    await nap(units);
    const p = await may(px);
    await p.evaluate(ds => Promise.all(ds.map(m => LoiGhi.nghe(m))), Object.keys(can));
    for (const [ma, ten, tre, toc] of [['5a', 'mạng 3G yếu (khứ hồi 600 ms, 25 KB/s)', 300, 25000], ['5b', 'mạng rất yếu (khứ hồi 2 s, 5 KB/s)', 1000, 5000]]) {
      px.tre = tre; px.toc = toc; const ms = [], hopMs = [], len = [];
      for (let i = 0; i < 5; i++) {
        const l0 = px.len;
        const r = await p.evaluate(async ([id, can]) => { const t0 = performance.now(); const h = await LoiGhi.ban(id, can, 1); const t1 = performance.now(); await h.xong; return [t1 - t0, performance.now() - t0]; }, [ma + i, can]);
        hopMs.push(r[0]); ms.push(r[1]); len.push(px.len - l0);
      }
      px.tre = 0; px.toc = 0;
      ms.sort((a, b) => a - b); len.sort((a, b) => a - b); hopMs.sort((a, b) => a - b);
      ket(ma, `Bill 30 nguyên liệu, ${ten}: bán không phải chờ mạng`, hopMs[4] < 100, `vào hộp chờ ${hopMs[2].toFixed(1)} ms; máy chủ nhận sau ${Math.round(ms[2])} ms (lâu nhất ${Math.round(ms[4])}); gửi lên ${(len[2] / 1024).toFixed(1)} KB`);
    }
    const k = await kho(); ket('5c', '10 bill × 30 nguyên liệu trừ đúng', Object.keys(can).every(m => tron(tong(k, m)) === tron(100010 - 10 * 12.5)));
    await p.context().close();
  }

  fs.writeFileSync(path.join(process.env.KQ_DIR || os.tmpdir(), 'loi_ghi_ket_qua.json'), JSON.stringify(KQ, null, 1));
  console.log(`\n${KQ.length - KQ.filter(x => !x.dat).length}/${KQ.length} đạt`);
  await br.close(); px.dong(); web.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
