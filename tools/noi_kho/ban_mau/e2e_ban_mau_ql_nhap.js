// Quản lý mới ▸ nhập liệu: số lẻ, chữ đang gõ khi có dữ liệu mới, báo «Đã lưu» chỉ khi đã lưu thật, đơn cũ, món mới.
//   node tools/noi_kho/ban_mau/e2e_ban_mau_ql_nhap.js
'use strict';
const { chromium } = require('playwright'), moTrang = require('./mo_trang.js');
let loi = 0;
const kiem = (t, d, x) => { console.log((d ? '  ✓ ' : '  ✗ ') + t + (d ? '' : ' → ' + JSON.stringify(x === undefined ? null : x).slice(0, 500))); if (!d) loi++; };
const ngu = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const br = await chromium.launch(), c = await br.newContext({ viewport: { width: 412, height: 880 }, hasTouch: true });
  await c.route(/^(https?|wss?):/, r => r.abort());
  const trang = await c.newPage(), kb = trang.keyboard;
  trang.on('pageerror', e => { console.log('pageerror', e.message.slice(0, 300)); loi++; });
  const { p } = await moTrang(trang, 'gieo_moi_dung_thu.html', () => window.MAU_SANG === true);
  const E = (f, a) => p.evaluate(f, a), S = f => E(f => new Function('S', 'return ' + f)(FB_MAU.xem()), f);
  const cho = async (f, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await Promise.resolve().then(f).catch(() => false)) return true; await ngu(80); } return false; };
  const man = (m, them) => E(([m, them]) => { moTrang(m); new Function(them)(); ve(); }, [m, them || '']);
  const gia = id => E(id => $(id).value, id), ghi = (ten, id, d) => E(([ten, id, d]) => NoiQL.st.collection(ten).doc(id).set(d, { merge: true }), [ten, id, d]);
  await p.click('[data-app=ql]');
  await cho(() => E(() => !!(window.NoiQL && NoiQL.bat && NoiQL.du.cai && NoiQL.du.mon)));

  console.log('Số lượng bao bì');
  await man('mon', "monTab='bb';bbTab='size'");
  for (const so of ['0.5', '1.5', '12']) {
    await E(() => bbSua('M')); await p.click('#bb-s input'); await kb.press('Control+A'); await kb.type(so, { delay: 25 });
    const thay = await E(() => document.querySelector('#bb-s input').value); await E(() => bbLuu('M'));
    kiem(`gõ ${so} lưu đúng ${so}`, thay === so && await cho(() => S(`S.fs.packaging_presets_gieogieo.M.items[0].qty===${so}`)), thay);
  }
  const tienBb = await E(() => { bbSua('M'); const o = document.querySelector('#bb-s input'), t = $('bb-tong-s').textContent; o.value = '500'; o.dispatchEvent(new Event('input')); return [t, $('bb-tong-s').textContent]; });
  kiem('gõ số lượng: tiền bao bì tính lại ngay', tienBb[0] !== tienBb[1], tienBb); await E(() => dong());

  console.log('Phần trăm lẻ');
  for (const [go, dung] of [['7,5', 7.5], ['7.5', 7.5], ['10', 10]]) {
    await E(v => { kmGiam(); $('km-pt').value = v; return kmLuuGiam(); }, go);
    kiem(`giảm «${go}» = ${dung}%`, await S('S.rt.togoSettings_gieogieo.discount.pct') === dung, await S('S.rt.togoSettings_gieogieo.discount'));
  }
  await E(() => { kmGiam(); $('km-pt').value = '7,5'; return kmLuuGiam(); }); await E(() => kmGiam());
  kiem('mở lại vẫn hiện 7,5', await gia('km-pt') === '7,5', await gia('km-pt'));
  await E(() => kmLuuGiam()); kiem('lưu lại không đổi số', await S('S.rt.togoSettings_gieogieo.discount.pct') === 7.5);
  await E(() => { kmGiam(); $('km-pt').value = '150'; return kmLuuGiam(); });
  kiem('quá 100% thì không nhận', await S('S.rt.togoSettings_gieogieo.discount.pct') === 7.5); await E(() => dong());
  await E(() => { sanSua(); $('san-pt').value = '22,5'; return sanLuu(false); });
  kiem('phí sàn 22,5%', await S('S.rt.appFeeSettings_gieogieo.feePct') === 22.5);

  console.log('Đang nhập dở thì có dữ liệu mới');
  await man('cai', "caiTab='ca'"); await p.fill('#ct-gl', '777000');
  await ghi('finance_gieogieo', 'current', { cashToleranceAmount: 9000 }); await cho(async () => await gia('ct-ds') === '9.000');
  kiem('ô đang gõ giữ nguyên, ô chưa đụng nhận số mới', await gia('ct-gl') === '777000' && await gia('ct-ds') === '9.000', [await gia('ct-gl'), await gia('ct-ds')]);
  kiem('con trỏ vẫn ở ô đang gõ', await E(() => document.activeElement.id === 'ct-gl' && $('ct-gl').selectionStart === 6));
  await E(() => caiLuuTien());
  kiem('lưu đúng số vừa gõ, hiện số đã lưu', await S('S.fs.finance_gieogieo.current.openingCashNextDayDefault') === 777000 && await gia('ct-gl') === '777.000', await gia('ct-gl'));
  await ghi('finance_gieogieo', 'current', { openingCashNextDayDefault: 500000 });
  kiem('lưu xong rồi: số mới từ máy khác hiện lên', await cho(async () => await gia('ct-gl') === '500.000'), await gia('ct-gl'));
  await man('cai', "caiTab='td'"); await E(() => { $('td-bat').value = 'on'; $('td-nguong').value = '99.000'; });
  await ghi('duty_digests_gieogieo', '_automation', { heartbeatAt: new Date().toISOString() }); await ngu(400);
  kiem('Công việc tự động: lựa chọn và ngưỡng còn nguyên', await gia('td-bat') === 'on' && await gia('td-nguong') === '99.000', [await gia('td-bat'), await gia('td-nguong')]);
  kiem('nút chọn hiện đúng lựa chọn đang giữ', await E(() => $('td-bat').nextElementSibling.textContent.includes('Bật')));
  await man('kho'); await p.click('#kho-tim'); await kb.type('s'); await ghi('waste_reasons_gieogieo', 'thu', { label: 'Thử', active: true }); await ngu(1700); await kb.type('ua', { delay: 40 });
  kiem('ô tìm Kho: gõ tiếp được, không phải chạm lại', await gia('kho-tim') === 'sua', await gia('kho-tim'));

  console.log('Công thức topping');
  const id = await E(() => Object.keys(NoiQL.du.mon.ctTop)[0]);
  await E(id => { moTop(id); monDoi('p', 0, 'qty', ''); return topLuu(); }, id);
  kiem('xoá số để gõ lại rồi lỡ Lưu: không mất công thức', !!await S(`S.fs.topping_recipes_gieogieo['${id}']`) && await E(() => !$('o-pp').classList.contains('an')));
  await E(id => { moTop(id); while (document.querySelector('#tp-p .tp-x')) monBo('p', 0); return topLuu(); }, id);
  kiem('bỏ hết dòng: công thức hết thật, topping vẫn còn bán', !await S(`S.fs.topping_recipes_gieogieo['${id}']`) && !!await S(`S.rt.toppings_gieogieo['${id}'].name`));
  kiem('báo rõ không còn trừ kho', await E(() => $('toast').textContent.includes('không còn trừ kho')));

  console.log('Lưu gợi ý bán bị từ chối');
  await E(() => { const g = NoiQL.db.ref; window.__tra = () => { NoiQL.db.ref = g; }; NoiQL.db.ref = function (x) { const o = g.apply(NoiQL.db, arguments); if (String(x).startsWith('sales_assist_config')) o.set = () => Promise.reject(new Error('bị từ chối')); return o; }; });
  const hien = () => E(() => !$('o-pp').classList.contains('an') && $('pp-tieu').textContent === 'Không làm được');
  for (const [ten, viec] of [['số gợi ý', "troSo();$('tro-so').value=2;return troLuuSo()"], ['topping đẩy bán', 'troTop();return troTopLuu()'], ['luật mới', "troLuatSua('');$('lm-cau').value='Mời thêm';return troLuatLuu()"],
    ['cặp món', "troCapSua('ts');return troCapLuu('ts')"], ['bật tắt', "return troGat('enabled')"], ['ghi nhật ký', 'return troNhatKy(7)']]) { await E(v => new Function(v)(), viec); kiem(ten + ': báo lỗi, không đóng như đã lưu', await hien()); await E(() => dong()); }
  await E(() => __tra()); await E(() => { troSo(); $('tro-so').value = 2; return troLuuSo(); });
  kiem('lưu được thì đóng cửa sổ', await S('S.rt.sales_assist_config_gieogieo.maxSuggestions') === 2 && await E(() => $('o-pp').classList.contains('an')));

  console.log('Đơn đặt hàng cũ');
  await E(async () => { const st = NoiQL.st, luc = n => new Date(Date.now() - n * 3600e3).toISOString(), dong = [{ itemId: 'suatuoi', name: 'Sữa cũ', unit: 'ml', qtyGoodBase: 1000 }];
    await st.collection('purchase_orders_gieogieo').doc('POCU').set({ supplier: 'Nhà cung cấp cũ', status: 'partial', createdAt: luc(100), lines: [{ itemId: 'suatuoi', name: 'Sữa cũ', unit: 'ml', qtyExpectedBase: 2000, receivedGoodBase: 1000 }] });
    await st.collection('receiving_records_gieogieo').doc('PNCU').set({ poId: 'POCU', staff: 'Người Nhận', createdAt: luc(99), lines: dong });
    for (let i = 0; i < 21; i++) await st.collection('receiving_records_gieogieo').doc('PNM' + i).set({ staff: 'A', createdAt: luc(i), lines: dong }); });
  await cho(() => E(() => NoiQL.du.don.some(d => d.id === 'POCU'))); await man('po'); await E(() => xemPhieu('POCU'));
  kiem('bấm Sửa số đã nhận: thấy phiếu của đơn cũ', await cho(() => E(() => !!document.querySelector('[data-phieu=PNCU]') && document.querySelectorAll('[data-phieu]').length === 1)), await E(() => $('noi').innerText.slice(0, 300)));
  await E(() => suaPhieu('PNCU')); kiem('mở sửa phiếu cũ được', await cho(() => E(() => !!$('sp-so')))); await E(() => closeFixRecWizard());
  await E(() => boLocPhieu()); kiem('xem tất cả: về danh sách 20 phiếu mới', await E(() => document.querySelectorAll('[data-phieu]').length) === 20);

  console.log('Lưu món rồi mở món khác ngay');
  const kq = await E(async () => {
    moMon(); $('mn-ten').value = 'MÓN MỚI THỬ'; const o = $('mn-gM'); o.value = '30000'; monGia('M', o); monThem('M'); monDoi('M', 0, 'ma', 'item:' + INVENTORY_ITEMS[0].id); monDoi('M', 0, 'qty', '5');
    const g = saveRecipe; saveRecipe = async (...x) => { await new Promise(r => setTimeout(r, 300)); return g(...x); };
    const h = monLuu(); await new Promise(r => setTimeout(r, 60)); dong(); moMon('ts'); const ten = $('pp-tieu').textContent; await h; saveRecipe = g;
    return { con: !$('o-pp').classList.contains('an') && $('pp-tieu').textContent === ten, tin: $('toast').textContent };
  });
  kiem('món mới vào menu', await S("Object.values(S.rt.menu_togo_gieogieo).filter(m=>m.name==='MÓN MỚI THỬ').length") === 1 && kq.tin === 'Đã thêm món', kq);
  kiem('cửa sổ món đang mở không bị đóng nhầm', kq.con); await E(() => dong());

  console.log('Tra cứu');
  const tem = await E(() => Object.keys(FB_MAU.xem().fs.stock_containers_gieogieo)[0]);
  await ghi('stock_containers_gieogieo', tem, { status: 'discard_pending', needsReview: true }); await man('kho', "khoTab='tra';traTab='tem'");
  await ngu(600); await cho(() => E(id => { moMa(id); return $('pp-noi').innerText.includes('Lịch sử'); }, tem));
  kiem('tem chờ bỏ hiện «Chờ bỏ»', await E(() => $('pp-noi').innerText.includes('Chờ bỏ') && !$('pp-noi').innerText.includes('discard')), await E(() => $('pp-noi').innerText)); await E(() => dong());
  await man('kho', "khoTab='tra';traTab='so';soLoai='pn'");
  kiem('sổ phiếu nhận có tên người nhận', await cho(() => E(() => $('noi').innerText.includes('Phiếu nhận') && / · A\b/.test($('noi').innerText))), await E(() => $('noi').innerText.slice(0, 300)));

  await br.close(); console.log(loi ? 'HỎNG ' + loi : 'ĐẠT'); process.exit(loi ? 1 : 0);
})().catch(e => { console.log('LỖI', e.stack.slice(0, 900)); process.exit(1); });
