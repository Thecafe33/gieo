// Mở bản bấm thử cho các bài e2e. Thường: mở thẳng tệp. KHUNG=1: đặt trong khung hộp cát như màn xem trước của app
// (trang chính không chạm được iframe con) — khi đó Kho chạy bằng kho_trong_trang.js.
'use strict';
const fs = require('fs'), path = require('path');
const KHUNG = process.env.KHUNG === '1';
module.exports = async (page, tep = 'quay_moi_dung_thu.html', sanSang = () => !!window.FB_MAU) => {
  const F = path.join(__dirname, '../../../Posgieo 2.0/chay_thu', tep);
  if (!KHUNG) {
    await page.goto('file://' + encodeURI(F));
    return { p: page, kho: () => page.frames().find(x => x.url() === 'about:srcdoc') };
  }
  await page.setContent('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><iframe id="x" sandbox="allow-scripts" style="border:0;width:100vw;height:100vh;display:block"></iframe>');
  await page.evaluate(h => { document.getElementById('x').srcdoc = h; }, fs.readFileSync(F, 'utf8'));
  const f = () => page.frames().find(x => x.parentFrame() === page.mainFrame());
  await f().waitForFunction(sanSang);
  const p = new Proxy(page, { get: (t, k) => k === 'reload' ? async () => { await f().evaluate(() => { window.__cu = 1; setTimeout(() => location.reload(), 0); }); await f().waitForFunction(() => !window.__cu && !!window.FB_MAU); }
    : ['evaluate', 'click', 'fill', 'waitForFunction', 'waitForSelector'].includes(k) ? (...a) => f()[k](...a) : typeof t[k] === 'function' ? t[k].bind(t) : t[k] });
  const kho = { evaluate: (g, a) => f().evaluate(([g, a]) => document.getElementById('warehouse').contentWindow.eval('(' + g + ')')(a), [String(g), a]), click: s => f().click('#warehouse ' + s) };
  return { p, kho: () => kho };
};
