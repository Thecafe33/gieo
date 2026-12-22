// Đo giao diện vỏ POS mới trên khổ điện thoại cảm ứng: chụp từng màn, đếm nút nhỏ, chữ nhỏ / nhạt, popup dính đáy.
// Chạy: node tools/giao_dien_moi/do_giao_dien.js <file vỏ> <thư mục ảnh>
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const FILE = path.resolve(process.argv[2]), RA = path.resolve(process.argv[3]);
fs.mkdirSync(RA, { recursive: true });
const ngu = ms => new Promise(r => setTimeout(r, ms));

const KHO = k => `moKhoMan('${k}')`;
const MAN = [
  ['01-ban', ''],
  ['02-size', "moSize('ts')"],
  ['03-gio', "monDangChon=monOf('ts');themMon('M');themMon('L');monDangChon=monOf('mt');themMon('M');moGio()"],
  ['04-topping', "monDangChon=monOf('ts');themMon('M');moTp(gio[0].k)"],
  ['05-da', "monDangChon=monOf('ts');themMon('M');themMon('M');moDa()"],
  ['06-thanh-toan', "monDangChon=monOf('ts');themMon('M');veTT();moMan('m-tt')"],
  ['07-tien-mat', "monDangChon=monOf('ts');themMon('M');veTT();moMan('m-tt');moTienMat()"],
  ['08-doanh-thu', "rvTab='today';rvLoc=null;veRv();moMan('m-rv')"],
  ['09-lich-su', 'moHi()'],
  ['10-chi-tiet', 'moHi();moDe(DON[0].id)'],
  ['11-chi-phi', 'moCp()'],
  ['12-ca', 'moCa()'],
  ['13-may-in', 'moIn()'],
  ['14-sidebar', "veSdb();moLop('o-sdb')"],
  ['15-pin', 'moRv()'],
  ['16-can', "moCan({ten:'Trân châu',dungCu:DUNG_CU,onXong:()=>{}})"],
  ['20-kho-mo-het', KHO('openStockUseScreen')],
  ['21-kho-kiem-ke', KHO('openStockCountScreen')],
  ['22-kho-nhan-hang', KHO('openPoReceiveScreen')],
  ['23-kho-cham-quay', KHO('openRefillScreen')],
  ['24-kho-hao-hut', KHO('openWasteScreen')],
  ['25-kho-nau', KHO('openPrepBatchScreen')],
  ['26-kho-tem', KHO('openStockLabelScreen')],
];

// Chạy trong trang (và trong khung Kho).
const DO = () => {
  const thay = e => { const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) return null;
    for (let x = e; x && x.nodeType === 1; x = x.parentElement) { const s = getComputedStyle(x); if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity < 0.05) return null; }
    return r; };
  const tren = (e, r) => { const x = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), y = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2));
    const h = document.elementFromPoint(x, y); return !!h && (e === h || e.contains(h) || h.contains(e)); };
  const ten = e => (e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : ''));
  const nho = [], chu = [], nhat = [], day = [];
  for (const e of document.querySelectorAll('button,a[href],input,select,textarea,[onclick],[role=button]')) {
    const r = thay(e); if (!r || !tren(e, r)) continue;
    if (e.type === 'checkbox' || e.type === 'radio' || e.type === 'hidden') continue;
    // Vùng bấm thật: chạm cách tâm 21px theo 4 hướng vẫn trúng nút (tính cả lớp mở rộng ::after).
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const trung = [[cx - 21, cy], [cx + 21, cy], [cx, cy - 21], [cx, cy + 21]].every(([x, y]) => {
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return true;
      const h = document.elementFromPoint(x, y); return !!h && (e === h || e.contains(h)); });
    if ((r.width < 43.5 || r.height < 43.5) && !trung) nho.push(ten(e) + ' ' + Math.round(r.width) + '×' + Math.round(r.height) + ' «' + (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 18) + '»');
  }
  const rgb = c => { const m = c.match(/[\d.]+/g); return m ? m.map(Number) : null; };
  const lum = ([r, g, b]) => [r, g, b].map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0);
  const nen = e => { for (let x = e; x; x = x.parentElement) { const s = getComputedStyle(x); if (s.backgroundImage !== 'none') return null; const c = rgb(s.backgroundColor); if (c && (c[3] === undefined || c[3] > .9)) return c; } return [255, 255, 255]; };
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) {
    const t = n.textContent.trim(), e = n.parentElement;
    if (!t || !e || /^(SCRIPT|STYLE|TEXTAREA|OPTION)$/.test(e.tagName)) continue;
    const r = thay(e); if (!r || !tren(e, r)) continue;
    const s = getComputedStyle(e), px = parseFloat(s.fontSize);
    if (px < 12.9) chu.push(ten(e) + ' ' + px + 'px «' + t.slice(0, 22) + '»');
    const fg = rgb(s.color), bg = nen(e);
    if (fg && bg && !e.closest('[disabled]')) { const a = lum(fg), b = lum(bg), ti = (Math.max(a, b) + .05) / (Math.min(a, b) + .05); if (ti < (px >= 20 ? 3 : 4.5)) nhat.push(ten(e) + ' ' + ti.toFixed(1) + ':1 ' + px + 'px «' + t.slice(0, 22) + '» ' + s.color + ' trên ' + bg.slice(0, 3).join()); }
  }
  // Lớp phủ toàn màn xếp hộp xuống đáy.
  for (const e of document.querySelectorAll('body *')) {
    const s = getComputedStyle(e);
    if (s.position !== 'fixed' || s.display !== 'flex' || !thay(e)) continue;
    const r = e.getBoundingClientRect();
    if (r.height >= innerHeight * .9 && r.width >= innerWidth * .9 && s.alignItems === 'flex-end') day.push(ten(e));
  }
  return { nho, chu, nhat, day };
};

(async () => {
  const br = await chromium.launch();
  const tong = {};
  for (const [ten, lenh] of MAN) {
    const c = await br.newContext({ viewport: { width: 412, height: 860 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await c.addInitScript(() => { try { localStorage.clear(); } catch (e) {} });
    const p = await c.newPage(), loi = [];
    p.on('pageerror', e => loi.push(e.message));
    await c.route(/^https?:/, r => r.abort());
    await p.goto('file://' + FILE, { waitUntil: 'load' });
    await ngu(350);
    await p.evaluate(() => { dongChao && dongChao(); });
    const nut = p.getByRole('button', { name: 'Tiếp tục' });
    if (await nut.isVisible()) { await p.locator('input:visible').first().fill('ABC123'); await nut.click(); await ngu(300); await p.getByRole('button', { name: /vào bán hàng/ }).click(); await ngu(500); }
    await p.evaluate(() => { dongChao && dongChao(); moCaSan(); });
    await ngu(250);
    try { if (lenh) await p.evaluate(lenh); } catch (e) { loi.push('mở màn: ' + e.message.split('\n')[0]); }
    await ngu(ten >= '20' ? 2200 : 800);
    await p.evaluate(() => $('toast').classList.add('an'));
    await p.screenshot({ path: path.join(RA, ten + '.png') });
    let kq = await p.evaluate(DO);
    const f = p.frames().find(x => x.url() === 'about:srcdoc');
    if (ten >= '20' && f) { const k = await f.evaluate(DO); for (const x in kq) kq[x] = kq[x].filter(s => !s.startsWith('iframe')).concat(k[x].map(s => '[khung] ' + s)); }
    tong[ten] = { ...kq, loi };
    await c.close();
  }
  await br.close();
  fs.writeFileSync(path.join(RA, 'do.json'), JSON.stringify(tong, null, 1));
  let a = 0, b = 0, d = 0, e = 0;
  for (const [t, k] of Object.entries(tong)) { a += k.nho.length; b += k.chu.length; d += k.nhat.length; e += k.day.length;
    console.log(t.padEnd(18), 'nút<44:', String(k.nho.length).padStart(2), ' chữ<13:', String(k.chu.length).padStart(2), ' nhạt:', String(k.nhat.length).padStart(2), k.day.length ? ' dính đáy: ' + k.day.join(',') : '', k.loi.length ? ' LỖI ' + k.loi[0] : ''); }
  console.log('TỔNG', 'nút<44:', a, 'chữ<13:', b, 'nhạt:', d, 'dính đáy:', e);
})();
