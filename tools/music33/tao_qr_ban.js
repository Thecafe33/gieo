// Tạo tấm in QR dán bàn music33 (Canon SELPHY CP1300, giấy 10×15 @ 300 dpi). Cần: npm i qrcode (ngoài repo) + playwright.
//   node tools/music33/tao_qr_ban.js giao_file/dot_16-12_music33/in_qr
// Tấm in QR dán bàn cho Canon SELPHY CP1300, giấy 10×15 (100×148 mm) @ 300 dpi = 1181×1748 px.
const QR = require('qrcode'), { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const URL_WEB = 'https://the-cafe-33.web.app/music33.html', OUT = process.argv[2];
const MM = 300 / 25.4, W = 1181, H = 1748;
const px = mm => Math.round(mm * MM);

function card(S, qrSvg, x, y) {
  return `<div class="the" style="--s:${S}px;width:${S}px;height:${S}px;left:${x}px;top:${y}px">
   <div class="dia"></div>
   <div class="dau"><span class="lg">The cafe 33</span><span class="song"><i></i><i></i><i></i><i></i></span></div>
   <h1>Bật nhạc<br>yêu thích</h1>
   <div class="duoi">
    <div class="trai"><b>Quét mã ngay</b><span>Dán link YouTube,<br><span style="white-space:nowrap">quán phát cho bạn nghe</span></span><svg class="mui" viewBox="0 0 48 24"><path d="M2 12h40M32 3l10 9-10 9" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
    <div class="qr">${qrSvg}</div>
   </div></div>`;
}
const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Cal+Sans&display=block');
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:${W}px;height:${H}px;background:#fff;font-family:"Cal Sans",system-ui,sans-serif;-webkit-font-smoothing:antialiased}
.to{position:relative;width:${W}px;height:${H}px}
.the{position:absolute;background:#111;color:#fff;overflow:hidden;padding:calc(var(--s)*.075);display:flex;flex-direction:column}
.dia{position:absolute;width:calc(var(--s)*.62);height:calc(var(--s)*.62);right:calc(var(--s)*-.2);top:calc(var(--s)*-.2);border-radius:50%;
 background:radial-gradient(circle,#111 0 6%,#2a2a2a 6.5% 23%,transparent 23.5%),repeating-radial-gradient(circle,#1c1c1c 0 2px,#161616 2px 5px)}
.dau{position:relative;display:flex;align-items:center;gap:calc(var(--s)*.025)}
.lg{font-size:calc(var(--s)*.048);letter-spacing:.02em;color:#cfcfcf}
.song{display:inline-flex;align-items:flex-end;gap:calc(var(--s)*.008);height:calc(var(--s)*.04)}
.song i{width:calc(var(--s)*.011);border-radius:9px;background:#1fae74}
.song i:nth-child(1){height:45%}.song i:nth-child(2){height:100%}.song i:nth-child(3){height:65%}.song i:nth-child(4){height:85%}
h1{position:relative;font-weight:400;font-size:calc(var(--s)*.128);line-height:.98;letter-spacing:-.015em;margin-top:calc(var(--s)*.045)}
.duoi{position:relative;margin-top:auto;display:flex;align-items:flex-end;justify-content:space-between;gap:calc(var(--s)*.03)}
.trai{display:flex;flex-direction:column;gap:calc(var(--s)*.018);padding-bottom:calc(var(--s)*.01)}
.trai b{font-weight:400;font-size:calc(var(--s)*.072);line-height:1;color:#fff}
.trai span{font-size:calc(var(--s)*.032);line-height:1.3;color:#a8a8a8}
.mui{width:calc(var(--s)*.13);height:auto;margin-top:calc(var(--s)*.01)}
.qr{width:calc(var(--s)*.47);height:calc(var(--s)*.47);background:#fff;border-radius:calc(var(--s)*.045);padding:calc(var(--s)*.022);flex-shrink:0}
.qr svg{width:100%;height:100%;display:block}
.vach{position:absolute;background:#5a5a5a;z-index:2}
`;
// khung: n cột × m hàng, cạnh S mm, khe g mm — canh giữa tờ
function to(cot, hang, Smm, gmm) {
  const S = px(Smm), g = px(gmm), tw = cot * S + (cot - 1) * g, th = hang * S + (hang - 1) * g, x0 = Math.round((W - tw) / 2), y0 = Math.round((H - th) / 2);
  let h = '', vach = '';
  for (let r = 0; r < hang; r++) for (let c = 0; c < cot; c++) h += card(S, '%QR%', x0 + c * (S + g), y0 + r * (S + g));
  // vạch cắt mảnh giữa các khung (ngoài mép tờ)
  // vạch cắt mảnh (xám) giữa các khung ghép sát — không khe trắng
  for (let c = 1; c < cot; c++) h += `<i class="vach" style="left:${x0 + c * S - 1}px;top:${y0}px;width:2px;height:${th}px"></i>`;
  for (let r = 1; r < hang; r++) h += `<i class="vach" style="left:${x0}px;top:${y0 + r * S - 1}px;width:${tw}px;height:2px"></i>`;
  return { html: h, x0, y0, S, g, tw, th };
}
(async () => {
  const qrSvg = await QR.toString(URL_WEB, { type: 'svg', errorCorrectionLevel: 'Q', margin: 1, color: { dark: '#111111', light: '#ffffff' } });
  fs.writeFileSync(path.join(OUT, 'qr_music33.svg'), qrSvg);
  await QR.toFile(path.join(OUT, 'qr_music33.png'), URL_WEB, { errorCorrectionLevel: 'Q', margin: 2, width: 1200, color: { dark: '#111111', light: '#ffffff' } });
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const BO = [['2_khung_70mm', 1, 2, 70, 0], ['6_khung_47mm', 2, 3, 47, 0]];
  for (const [ten, c, r, s, g] of BO) {
    const t = to(c, r, s, g);
    await p.setContent(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body><div class="to">${t.html.split('%QR%').join(qrSvg)}</div></body></html>`);
    await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
    const coFont = await p.evaluate(() => document.fonts.check('40px "Cal Sans"'));
    await p.screenshot({ path: path.join(OUT, 'qr_ban_' + ten + '_10x15.png'), type: 'png' });
    console.log(ten, 'Cal Sans:', coFont, 'khung', t.S + 'px', 'lề', t.x0 + '/' + t.y0 + 'px');
  }
  await b.close();
})();
