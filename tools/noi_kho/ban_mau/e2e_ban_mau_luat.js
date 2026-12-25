// Các luật của app cũ mà quầy mới từng bỏ sót (rà 25/12), thử trên bản bấm thử:
//  - việc đầu ca có «thời gian tối thiểu»: chưa đứng làm đủ thì chưa đánh dấu xong được;
//  - đổ ly món chưa khai định mức: chặn, báo Quản lý; xem trước tính bằng định mức thật (không phải số mẫu);
//  - bán món chưa khai định mức: Quản lý nhận cảnh báo «chưa trừ kho được», đếm số lượt;
//  - gõ PIN hiện đúng tên nhân viên thật;
//  - sai PIN 3 lần liên tiếp thì khoá chỗ đó 60 giây.
// Dữ liệu ở đây là BỊA.   node tools/noi_kho/ban_mau/e2e_ban_mau_luat.js
'use strict';
const { chromium } = require('playwright'), moTrang = require('./mo_trang.js');
let loi = 0;
const kiem = (t, d, x) => { console.log((d ? '  ✓ ' : '  ✗ ') + t + (d ? '' : ' → ' + JSON.stringify(x === undefined ? null : x).slice(0, 900))); if (!d) loi++; };
const ngu = ms => new Promise(r => setTimeout(r, ms));

const nl = (id, name, unit, gia) => ({ id, name, unit, costPerUnit: gia });
const TEP = {
  loai: 'gieo-du-lieu-dung-lai', phienBan: 1,
  menu: { nguon: 'menu_togo_gieogieo', khuyenMai: {}, topping: {}, mon: {
    m1: { name: 'Trà giả', type: 'Trà', color: '#1a5276', priceM: 20000, priceL: 25000 },
    m2: { name: 'Món chưa khai', type: 'Trà', color: '#7d3c98', priceM: 30000, priceL: 35000 } } },
  congThuc: { topping: {}, banThanhPham: [], mon: { 'togo:m1': { sizes: { M: [{ itemId: 'duong', qty: 50 }], L: [{ itemId: 'duong', qty: 70 }] } } } },
  nguyenLieu: [nl('duong', 'Đường giả', 'g', 40)], dungCu: [], baoBiGoc: [], baoBiTheoLy: {}
};

(async () => {
  const br = await chromium.launch(), c = await br.newContext({ viewport: { width: 420, height: 860 } });
  await c.route(/^(https?|wss?):/, r => r.abort());
  const trang = await c.newPage();
  trang.on('dialog', d => d.accept());
  trang.on('pageerror', e => { console.log('pageerror', String(e.stack || e.message).split('\n').slice(0, 4).join(' | ')); loi++; });
  const { p } = await moTrang(trang);
  const vao = () => p.waitForFunction(() => window.NoiKho && NoiKho.caSanSang && NoiKho.menuSanSang, null, { timeout: 30000 });
  await vao();
  await p.evaluate(() => { window.__cu = 1; document.querySelectorAll('#o-chao, .chong').forEach(e => e.classList.add('an')); document.getElementById('mau-nut').click(); });
  await p.setInputFiles('#mau-tep', { name: 'quan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(TEP)) });
  await p.waitForFunction(() => !window.__cu && !!window.FB_MAU, null, { timeout: 30000 }); await vao(); await ngu(500);

  // ── Mở ca ──
  await p.evaluate(() => { window.__t = []; const g = window.toast; window.toast = m => { window.__t.push(String(m)); g(m); }; dongChao(); });
  const chu = () => p.evaluate(() => $('ca-cuon').innerText);
  const cho = async (f, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await ngu(100); } return false; };
  const pin = async () => { if (await p.evaluate(() => !$('o-pin').classList.contains('an'))) { await p.evaluate(() => { $('pin-nhap').value = '1111'; xacPin(); }); await ngu(900); } };
  const nutCa = t => p.evaluate(t => [...document.querySelectorAll('#m-ca button')].find(b => b.textContent.trim().startsWith(t)).click(), t);
  // Một việc đầu ca phải đứng làm tối thiểu 4 giây.
  await p.evaluate(() => NoiKho.st.collection('shift_checklists_gieogieo').doc('v0').update({ minDurationSec: 4 }));
  let daThuGio = false;
  await p.evaluate(() => moCa()); await cho(async () => /Chấm công/.test(await chu()));
  await p.evaluate(() => { const i = $('cin-pin'); i.value = '1111'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await nutCa('Check-in'); await ngu(900);
  await nutCa('Bắt đầu ca'); await p.evaluate(() => { $('ms-100000').value = 5; $('ms-100000').dispatchEvent(new Event('input', { bubbles: true })); moCaXong(); }); await ngu(700); await pin();
  for (let i = 0; i < 6 && !await p.evaluate(() => CA.tt === 'mo' && duocBan() === true); i++) {
    const t = await chu();
    if (await p.evaluate(() => !!document.querySelector('#ca-cuon [data-the]'))) await p.evaluate(() => { document.querySelectorAll('#ca-cuon input[data-i]').forEach(x => { x.value = '50'; x.dispatchEvent(new Event('input', { bubbles: true })); }); const b = [...document.querySelectorAll('#m-ca button')].find(b => /Xác nhận|Xong/.test(b.textContent)); b && b.click(); });
    else if (/Kiểm hạn dùng/.test(t)) await p.evaluate(() => (document.querySelector('#ca-cuon [data-giu]') || document.querySelector('#ca-cuon [data-han]')).click());
    else if (/Việc đầu ca/.test(t)) {
      if (!daThuGio) {
        daThuGio = true;
        const nutV = () => p.evaluate(() => { const b = document.querySelector('#ca-cuon button[data-cho="v0"]'); return b && { khoa: b.disabled, chu: b.textContent }; });
        const dau = await nutV();
        kiem('việc có thời gian tối thiểu: nút khoá, đếm ngược', dau && dau.khoa && /^Còn \d+s$/.test(dau.chu), dau);
        await p.evaluate(() => viecXong('v0')); await ngu(200);
        kiem('gọi đánh dấu khi chưa đủ giờ cũng bị chặn', !await p.evaluate(() => /chờ ký/.test(document.querySelector('[data-viec="v0"]').textContent)));
        await ngu(4500);
        const sau = await nutV();
        kiem('đủ giờ thì nút mở lại', sau && !sau.khoa && /Đã làm xong/.test(sau.chu), sau);
      }
      await p.evaluate(() => VIEC.dau.forEach(v => viecXong(v.id))); await ngu(300); await p.evaluate(() => $('ky-viec').click()); }
    await ngu(900); await pin(); await ngu(600);
  }
  kiem('mở được ca để thử', await p.evaluate(() => CA.tt === 'mo' && duocBan() === true));
  await p.evaluate(() => dongLop('o-chan'));

  // ── Công cụ cho khung Kho ──
  const w = f => p.evaluate(f => $('warehouse').contentWindow.eval(f), f);
  const S = f => p.evaluate(f => new Function('S', 'return ' + f)(FB_MAU.xem()), f);
  const tem = ten => S(`Object.values(S.fs.stock_containers_gieogieo).filter(x => x.itemName === ${JSON.stringify(ten)}).map(x => x.code + ':' + x.status)`);
  const ton = ten => S(`Object.values(S.fs.inventory_items_gieogieo).find(x => x.name === ${JSON.stringify(ten)}).currentStock`);
  const maCua = (ten, tt) => S(`Object.values(S.fs.stock_containers_gieogieo).find(x => x.itemName === ${JSON.stringify(ten)} && x.status === '${tt}').code`);
  const me = () => S(`Object.entries(S.fs.prep_batches_gieogieo).filter(([, b]) => b.status === 'cooking').map(([id, b]) => ({ ...b, id }))`);
  const loiNhac = async () => { const t = await p.evaluate(() => window.__t.splice(0)); return t.join(' | '); };
  const oKy = () => w(`document.querySelectorAll('input[id$="Pin"]').forEach(e => e.value = '1111'); 1`);
  const bam = (re, goc = 'document') => w(`(() => { const b = [...${goc}.querySelectorAll('button')].filter(b => b.offsetParent).find(b => ${re}.test(b.textContent) || ${re}.test(b.getAttribute('onclick') || '')); if (!b) return false; b.click(); return true; })()`);
  const sheet = () => w(`(() => { const o = document.getElementById('stockScanSheetOverlay'); return o && o.style.display !== 'none' ? document.getElementById('stockScanSheetBody').innerText : ''; })()`);
  const quet = async ma => { await cho(() => p.evaluate(() => !!document.getElementById('mau-quet'))); const ok = await p.evaluate(ma => { const n = [...document.querySelectorAll('#mau-quet .ds button')].find(b => b.textContent.includes(ma)); if (!n) return false; n.click(); return true; }, ma); await ngu(1500); return ok; };
  const quetDong = async (dong, ma) => { await w(`(() => { const b = [...document.querySelectorAll('#prepBatchBody button')].filter(b => /Quét mã/.test(b.textContent)).find(b => b.parentElement.innerText.includes(${JSON.stringify(dong)})); b && b.click(); return !!b; })()`); await ngu(300); return quet(ma); };
  const moNau = async () => { await p.evaluate(() => moKhoMan('openPrepBatchScreen', 'ban')); await ngu(1800); };
  const batDau = async ten => { await moNau(); await w(`prepBatchSelect('${await S(`Object.entries(S.fs.prep_items_gieogieo).find(([, x]) => x.name === ${JSON.stringify(ten)})[0]`)}'); 1`); await ngu(500); await oKy(); await w('startPrepBatchGate(); 1'); await ngu(1500); await pin(); };


  const nk = await S(`Object.values(S.fs.checklist_activity_logs_gieogieo || {})`);
  kiem('ghi bằng chứng thời gian làm việc đó', nk.length === 1 && nk[0].stepKey === 'v0' && nk[0].metMinimum === true && nk[0].durationSec >= 4 && !!nk[0].staff, nk);
  const bao = loai => S(`Object.values(S.fs.alerts_gieogieo || {}).filter(a => a.type === '${loai}')`);
  const soHaoHut = () => S(`Object.values(S.fs.stock_transactions_gieogieo || {}).filter(x => x.type === 'WASTE')`);
  const toastKho = () => w(`(window.__k || []).splice(0).join(' | ')`);

  // ── Đổ ly ──
  await p.evaluate(() => moKhoMan('openWasteScreen', 'ban')); await ngu(1500);
  await w(`(() => { window.__k = []; const g = window.toast; window.toast = m => { window.__k.push(String(m)); g(m); }; return 1; })()`);
  const chonMon = async ten => { await w(`(() => { const s = document.getElementById('dwItem'); s.value = [...s.options].find(o => o.textContent === ${JSON.stringify(ten)}).value; s.onchange(); return 1; })()`); await ngu(600); };
  const xemTruoc = () => w(`document.getElementById('dwPreview').textContent`);
  const ghiDoLy = async () => { await w(`(() => { const r = document.getElementById('dwReason'); if (r) r.value = 'làm đổ'; return 1; })()`); await w('submitDrinkWaste(); 1'); await ngu(2000); await pin(); await ngu(500); };

  await chonMon('Món chưa khai');
  kiem('món chưa khai định mức: xem trước cảnh báo ngay', /chưa khai định mức/.test(await xemTruoc()), await xemTruoc());
  await ghiDoLy();
  kiem('bấm ghi: không ghi hao hụt nào', !(await soHaoHut()).length, await soHaoHut());
  kiem('báo quầy là đã báo Quản lý', /đã tự báo Quản lý/.test(await toastKho()));
  const tuBao = await bao('pos_auto_report');
  kiem('Quản lý nhận cảnh báo', tuBao.length === 1 && /Đổ ly/.test(tuBao[0].title) && tuBao[0].status === 'new', tuBao);

  await chonMon('Trà giả');
  kiem('món đã khai: xem trước tính tiền bằng định mức thật (50 g × 40đ)', /Sẽ trừ 1 loại nguyên liệu · Thiệt hại ước tính: 2\.000đ/.test(await xemTruoc()), await xemTruoc());
  await ghiDoLy();
  const hh = await soHaoHut();
  kiem('ghi hao hụt đúng 50 g', hh.length === 1 && hh[0].qty === -50, hh);

  // ── Gõ PIN hiện tên thật ──
  const ten = await w(`(() => { switchSignerPOS('dwStaff'); const o = document.getElementById('dwStaffPin'); const thu = v => { o.value = v; onPinFieldInput('dwStaff'); return document.getElementById('dwStaffConfirm').textContent; }; return [thu('2222'), thu('9999'), thu('22')]; })()`);
  kiem('gõ PIN: hiện đúng tên, mã lạ báo sai', ten[0] === 'Minh' && /Sai mã PIN/.test(ten[1]) && ten[2] === '', ten);

  // ── Bán món chưa khai định mức ──
  const ban = async () => {
    await p.evaluate(() => { veBan(); moSize(MENU.find(m => m.ten === 'Món chưa khai').id); themMon('M'); bamThanhToan(); }); await ngu(500);
    await p.evaluate(() => daCaDon('c')); await ngu(600);
    await p.evaluate(() => { chonPT('cash'); }); await ngu(600);
    await p.evaluate(() => xongTien()); await ngu(2000);
    await p.evaluate(() => document.querySelectorAll('.chong, .pp').forEach(e => e.classList.add('an')));
  };
  await ban(); await ban();
  const thieu = (await bao('missing_recipe')).filter(a => /chưa có định mức/.test(a.reason));
  kiem('Quản lý nhận «chưa trừ kho được», gộp một dòng, đếm 2 lượt', thieu.length === 1 && thieu[0].itemName === 'Món chưa khai' && thieu[0].hitCount === 2 && thieu[0].status === 'new' && /^\d{4}-\d\d-\d\d$/.test(thieu[0].businessDate), thieu);

  // ── Sai mã PIN 3 lần thì khoá chỗ đó 60 giây ──
  const thuPin = async ma => { await p.evaluate(m => { $('pin-nhap').value = m; xacPin(); }, ma); await ngu(250); return p.evaluate(() => ({ loi: $('pin-loi').textContent, mo: !$('o-pin').classList.contains('an') })); };
  await p.evaluate(() => hoiPin('Việc thử', 'x', q => q === '2222', () => { window.__vao = (window.__vao || 0) + 1; })); await ngu(400);
  await thuPin('0000'); await thuPin('0000'); const lan3 = await thuPin('0000');
  kiem('ô hỏi PIN: sai 3 lần thì khoá', /tạm khoá/.test(lan3.loi) && lan3.mo, lan3);
  const trongKhoa = await thuPin('2222');
  kiem('đang khoá thì mã đúng cũng chưa vào', trongKhoa.mo && /tạm khoá/.test(trongKhoa.loi) && !await p.evaluate(() => window.__vao), trongKhoa);
  await p.evaluate(() => { const g = Date.now; window.__giu = g; Date.now = () => g() + 61000; });
  await thuPin('2222'); await ngu(300);
  kiem('hết 60 giây thì vào được', await p.evaluate(() => window.__vao === 1));
  await p.evaluate(() => { Date.now = window.__giu; });
  const kho = await p.evaluate(async () => { const ra = []; for (const m of ['0000', '0000', '0000', '2222']) ra.push(!!(await NoiKho.kyNhanVien(m))); return ra; });
  kiem('người ký ở màn Kho cũng khoá sau 3 lần sai', !kho.some(Boolean), kho);

  console.log(loi ? `\n${loi} mục CHƯA đạt` : '\nTất cả đạt.');
  await br.close(); process.exit(loi ? 1 : 0);
})();
