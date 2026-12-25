// Kiểm kê ca theo mã (như POS đang chạy): phải xác nhận đang cầm ĐÚNG mã rồi mới cân được.
// Quét đúng / quét nhầm / mã lạ / mã chưa mở, chọn tay kèm lý do, và phiếu ghi lại cách xác nhận.
// Chạy trên bản bấm thử (dữ liệu bịa): node tools/noi_kho/ban_mau/e2e_ban_mau_quet_kk.js
const { chromium } = require('playwright'), mo = require('./mo_trang.js');
const ngu = ms => new Promise(r => setTimeout(r, ms));
let loi = 0;
const kiem = (ten, dung, ct) => { if (!dung) loi++; console.log((dung ? 'ĐẠT  ' : 'HỎNG ') + ten + (dung ? '' : ' — ' + JSON.stringify(ct))); };
(async () => {
  const br = await chromium.launch(), trang = await br.newPage({ viewport: { width: 412, height: 860 } });
  trang.on('pageerror', e => kiem('lỗi trang: ' + e.message, false));
  const { p } = await mo(trang), E = (f, a) => p.evaluate(f, a);
  const chup = async t => { if (process.env.ANH_DIR) { await E(() => $('toast').classList.add('an')); await ngu(400); await trang.screenshot({ path: process.env.ANH_DIR + '/' + t + '.png' }); } };
  const cho = async (f, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await ngu(120); } return false; };
  await p.waitForFunction(() => window.NoiKho && NoiKho.caSanSang && NoiKho.menuSanSang && NoiKho.in);
  // Máy quét giả: trả đúng mã bài thử đặt sẵn.
  await E(() => { window.AndroidScanner = { getScannerVersion: () => 1, scan: id => setTimeout(() => window.__androidScanResult({ id, ok: true, code: window.__ma, format: 'QR_CODE' }), 50) };
    window.__bao = []; const g = window.toast; window.toast = m => { window.__bao.push(String(m)); g(m); }; });
  await E(() => { dongChao(); CA.tt = 'mo'; CA.buoc = 5; CA.giuKet = 'Lan'; });   // Lan giữ két, là người ký phiếu
  await E(() => { moMan('m-ca'); return kc(6); }); await cho(() => E(() => !!document.querySelector('#ca-cuon [data-the]')));
  await ngu(500);

  const oDau = () => E(() => { const o = document.querySelector('#ca-cuon [data-the] .dem-l'); return { chu: o.innerText, quet: !!o.querySelector('[data-quet]'), tay: !!o.querySelector('[data-tay]'), can: !!o.querySelector('[data-bi], input') }; });
  let o = await oDau();
  kiem('chưa xác nhận: có Quét mã / Chọn tay / Không thấy mã, chưa cho cân', o.quet && o.tay && !o.can && /Không thấy mã/.test(o.chu), o);
  kiem('chưa xác nhận đủ mã thì chưa cho xác nhận kiểm kê', await E(() => $('kk-ok').disabled));
  await chup('kk_chua_xac_nhan');

  const d = await E(async () => {
    const L = NoiKho.kiemKe.lines, i = L.findIndex(l => l.mode === 'tem'), l = L[i];
    const c = (await NoiKho.st.collection('stock_containers_gieogieo').get()).docs.map(x => ({ id: x.id, ...x.data() }));
    return { i, itemId: l.itemId, ma: l.units[0].code, khac: (L.find((x, n) => n !== i && x.mode === 'tem') || { units: [{}] }).units[0].code,
      chuaMo: (c.find(x => x.itemId === l.itemId && x.status === 'sealed') || {}).code, soMa: l.units.length };
  });
  const quet = async ma => { await E(m => { window.__ma = m; window.__bao.length = 0; document.querySelector('#ca-cuon [data-the] [data-quet]').click(); }, ma); await ngu(600); return E(() => window.__bao.join(' | ')); };
  const conCho = async () => { const x = await oDau(); return x.quet && !x.can; };

  let bao = await quet('KHONG-CO-MA');
  kiem('quét mã lạ: báo không tìm thấy, ô vẫn chờ', /Không tìm thấy mã/.test(bao) && await conCho(), bao);
  if (d.khac) { bao = await quet(d.khac); kiem('quét mã của món khác: chỉ sang đúng món, ô vẫn chờ', /cân ở món đó|không phải/.test(bao) && await conCho(), bao); }
  if (d.chuaMo) {
    bao = await quet(d.chuaMo);
    kiem('quét mã chưa mở: bảo vào Kho mở, hiện nút «Tải lại mã», khoá xác nhận', /chưa được mở/.test(bao) && await E(() => !!document.querySelector('#ca-cuon [data-tai]') && $('kk-ok').disabled), bao);
    await E(() => document.querySelector('#ca-cuon [data-tai]').click()); await ngu(700);
    kiem('tải lại mã: danh sách như cũ, nút biến mất', await E(() => !document.querySelector('#ca-cuon [data-tai]')) && await conCho());
  } else kiem('dữ liệu thử có mã chưa mở', false, d);

  await quet(d.ma);
  o = await oDau();
  kiem('quét đúng mã: «đang cầm (đã quét)», mở ô cân', /Đang cầm mã này \(đã quét\)/.test(o.chu) && o.can && !o.quet, o);
  await E(() => document.querySelector('#ca-cuon [data-the] [data-bo]').click()); await ngu(200);
  kiem('bỏ xác nhận: về lại ô chờ', await conCho());

  await E(() => document.querySelector('#ca-cuon [data-the] [data-tay]').click()); await ngu(200);
  kiem('chọn tay: phải nêu lý do (4 lý do)', await E(() => document.querySelectorAll('#ca-cuon [data-the] .dem-l .kk-lydo input').length === 4));
  await chup('kk_ly_do');
  await E(() => { const r = document.querySelectorAll('#ca-cuon [data-the] .dem-l .kk-lydo input'); r[2].checked = true; document.querySelector('#ca-cuon [data-the] [data-cam]').click(); }); await ngu(200);
  o = await oDau();
  kiem('xác nhận tay: ghi rõ lý do', /chọn tay: Máy quét lỗi/.test(o.chu) && o.can, o);
  await chup('kk_da_xac_nhan');

  // Quét nối tiếp: món có hai mã đang mở thì quét xong mã đầu, máy tự mở lại cho mã thứ hai.
  await E(() => document.querySelector('#ca-cuon [data-the] [data-bo]').click()); await ngu(300);   // vẽ lại thẻ về ô chờ
  const hai = await E(async i => {
    const l = NoiKho.kiemKe.lines[i], u0 = l.units[0];
    NoiKho.kiemKe.lines[i].units.push({ ...u0, id: 'gia2', code: 'GIA-2' });
    const hang = [u0.code, 'GIA-2']; let lan = 0; const cu = window.AndroidScanner;
    window.AndroidScanner = { getScannerVersion: () => 1, scan: id => { lan++; setTimeout(() => window.__androidScanResult({ id, ok: true, code: hang.shift() || 'THUA', format: 'QR_CODE' }), 50); } };
    document.querySelector('#ca-cuon [data-the] [data-quet]').click();
    await new Promise(ok => setTimeout(ok, 3500));
    const ra = { lan, tt: l.units.map(u => u.state + ':' + u.confirmVia) };
    l.units.pop(); window.AndroidScanner = cu;
    return ra;
  }, d.i);
  kiem('hai mã một món: bấm một lần, quét được cả hai rồi dừng', hai.lan === 2 && hai.tt.join() === 'confirmed:scan,confirmed:scan', hai);
  await E(() => document.querySelector('#ca-cuon [data-the] [data-bo]').click()); await ngu(200);
  await E(() => document.querySelector('#ca-cuon [data-the] [data-tay]').click()); await ngu(200);
  await E(() => { const r = document.querySelectorAll('#ca-cuon [data-the] .dem-l .kk-lydo input'); r[2].checked = true; document.querySelector('#ca-cuon [data-the] [data-cam]').click(); }); await ngu(200);

  // Cân / nhập cho mọi mã rồi nộp: mã đầu chọn tay, các mã còn lại quét.
  for (let n = 0; n < 30; n++) {
    const ma = await E(() => { const b = document.querySelector('#ca-cuon [data-quet]'); if (!b) return null; const [i, j] = b.dataset.quet.split('_').map(Number); window.__ma = NoiKho.kiemKe.lines[i].units[j].code; b.click(); return window.__ma; });
    if (!ma) break; await ngu(500);
  }
  await E(async () => {
    for (const x of document.querySelectorAll('#ca-cuon input[data-u]')) { const [i, j] = x.dataset.u.split('_').map(Number), u = NoiKho.kiemKe.lines[i].units[j];
      x.value = String(Math.round(u.capacity ? u.capacity / 2 : 100)); x.dispatchEvent(new Event('input')); }
    for (const x of document.querySelectorAll('#ca-cuon input[data-k]')) { x.value = '5'; x.dispatchEvent(new Event('input', { bubbles: true })); }
    soDem();
  });
  await ngu(500);
  kiem('đủ mã, đủ số: nút xác nhận mở', !await E(() => $('kk-ok').disabled));
  for (let n = 0; n < 3; n++) { if (await E(() => !!$('kk-ok'))) await E(() => $('kk-ok').click()); await ngu(2500); }
  const phieu = await E(async () => (await NoiKho.st.collection('shift_inventory_counts_gieogieo').get()).docs.map(x => x.data()).find(x => x.phase === 'close' || /close/.test(x.id || '')) || null);
  const ds = phieu ? phieu.lines.flatMap(l => l.units || []) : [];
  kiem('phiếu ghi cách xác nhận từng mã (quét / tay kèm lý do)', ds.length >= d.soMa && ds.some(u => u.confirmVia === 'scan' && !u.manualReason) && ds.some(u => u.confirmVia === 'manual' && u.manualReason === 'may_loi'), ds.map(u => [u.code, u.state, u.confirmVia, u.manualReason]));

  console.log(loi ? `\n${loi} mục CHƯA đạt` : '\nĐạt hết');
  await br.close(); process.exit(loi ? 1 : 0);
})();
