// Món cân được thì bắt buộc cân: mọi màn của quầy mới (gói bấm thử) không còn ô gõ gam cho món đã gắn dụng cụ,
// và một mã / một lô cân được nhiều phần ở nhiều vật đựng. Chạy: node tools/noi_kho/ban_mau/e2e_ban_mau_can.js (KHUNG=1: trong khung xem trước)
const { chromium } = require('playwright'), mo = require('./mo_trang.js');
const ngu = ms => new Promise(r => setTimeout(r, ms));
let loi = 0;
const kiem = (ten, dung, ct) => { if (!dung) loi++; console.log((dung ? 'ĐẠT  ' : 'HỎNG ') + ten + (dung ? '' : ' — ' + JSON.stringify(ct))); };
(async () => {
  const br = await chromium.launch(), trang = await br.newPage({ viewport: { width: 412, height: 860 } });
  trang.on('pageerror', e => kiem('lỗi trang: ' + e.message, false));
  const { p } = await mo(trang), E = (f, a) => p.evaluate(f, a);
  const chup = async t => { if (process.env.ANH_DIR) { await ngu(300); await trang.screenshot({ path: process.env.ANH_DIR + '/' + t + '.png' }); } };
  const cho = async (f, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await ngu(120); } return false; };
  const can = async (ds, xong = true) => { await cho(() => E(() => !$('o-can').classList.contains('an'))); await E(([ds, xong]) => { ds.forEach(([vat, so], i) => { if (i) canThem(); if (CAN.chon === null) { canVat(vat); if (CAN.chon === null) document.querySelector('.can-nap button').click(); } String(so).split('').forEach(canPhim); }); if (xong) canXong(); }, [ds, xong]); await ngu(350); };
  await p.waitForFunction(() => window.NoiKho && NoiKho.caSanSang && NoiKho.menuSanSang);
  // Một món không dán tem mà cân được: để kiểm hai màn Kho theo số.
  await E(() => NoiKho.st.collection('inventory_items_gieogieo').doc('dua_kho').set({ name: 'Dừa khô', unit: 'g', trackingMode: 'none', stockManaged: true, active: true, currentStock: 1500, costPerUnit: 1, vesselIds: ['ca', 'khay'], packagingUnits: [{ name: 'gói', baseQty: 500 }], countUnitName: 'gói' }));
  await E(() => { dongChao(); CA.tt = 'mo'; CA.buoc = 5; });

  // Kiểm kê cuối ca: hai vật đựng cho một mã
  await E(() => { moMan('m-ca'); return kc(6); }); await cho(() => E(() => !!document.querySelector('#ca-cuon [data-bi]')));
  await E(() => { for (let n = 0; n < 20; n++) { const b = document.querySelector('#ca-cuon [data-tay]'); if (!b) break; b.click(); document.querySelector('#ca-cuon [data-cam]').click(); } });   // xác nhận đang cầm từng mã (chọn tay)
  const kk = await E(() => ({ tay: [...document.querySelectorAll('#ca-cuon input:not([type=hidden])')].map(o => o.closest('.dem-l').innerText), nut: [...document.querySelectorAll('.oc-nut')].map(b => { const r = b.getBoundingClientRect(); return [r.height, r.width / b.closest('.dem-l').getBoundingClientRect().width]; }) }));
  kiem('kiểm kê: món cân được không có ô gõ, chỉ món đếm cái mới gõ', kk.nut.length >= 4 && kk.tay.length > 0 && kk.tay.every(t => /cái/.test(t)), kk);
  kiem('nút cân to, rộng hết thẻ', kk.nut.every(([h, w]) => h >= 70 && w > 0.98), kk.nut); await chup('kiem_ke');
  await p.click('#ca-cuon [data-bi]'); await can([[1, 500], [0, 125]], false); await chup('can_nhieu'); await E(() => canXong()); await ngu(300);
  kiem('một mã ở hai vật đựng: cộng 190 + 100, ghi rõ từng phần', await E(() => { const k = document.querySelector('.oc-kq'); return /290/.test(k.innerText) && /2 phần/.test(k.innerText) && document.querySelector('#ca-cuon input[data-u]').value === '290' && NoiKho.kiemKe.lines.some(l => (l.units || []).some(u => u.weighed === 290 && u.weighings.length === 2 && u.weighings.reduce((a, w) => a + w.net, 0) === 290)); }), await E(() => $('ca-cuon').innerText));
  await E(() => document.querySelector('[data-bo]').click()); await E(() => document.querySelector('#ca-cuon [data-mat]').click());
  kiem('«Không thấy mã»: bỏ số cân, không còn nút cân của mã đó', await E(() => { const o = document.querySelector('#ca-cuon [data-mat]').closest('.dem-l'); return !o.querySelector('[data-bi]') && !o.querySelector('input') && /không chỉnh số mã nào/.test(o.innerText); }));
  await E(() => document.querySelector('#ca-cuon [data-mat]').click()); await E(() => { for (let n = 0; n < 20; n++) { const b = document.querySelector('#ca-cuon [data-tay]'); if (!b) break; b.click(); document.querySelector('#ca-cuon [data-cam]').click(); } });
  kiem('bỏ dấu: xác nhận rồi cân lại từ đầu', await E(() => !!document.querySelector('#ca-cuon .oc-nut[data-bi]').offsetParent && !document.querySelector('.oc-kq')));

  // Đếm bán thành phẩm: có dụng cụ thì cân, đơn vị ml thì nhập số
  await E(() => kc(5)); await cho(() => E(() => /Đếm bán thành phẩm/.test($('m-ca').innerText)));
  const thay = {};
  for (let i = 0; i < 8; i++) {
    const o = await E(() => ({ ten: document.querySelector('#ca-cuon .the-t b').textContent, can: [...document.querySelectorAll('.oc-nut')].map(b => b.innerText.split('\n')[0]) }));
    if (o.can.length) thay[o.ten] = o.can[0];
    if (o.can[0] === 'Cân trừ bì' && !thay.xong) { await p.click('.oc-nut'); await can([[0, 1200], [0, 700]]); thay.xong = await E(() => (document.querySelector('.oc-kq') || {}).innerText); await chup('btp'); }
    if (await E(() => [...document.querySelectorAll('.oc-nut')].length)) await E(() => document.querySelectorAll('[data-het]:not(.chon)').forEach(b => { if (!b.closest('.dem-l').querySelector('.oc-kq')) b.click(); }));
    if (await cho(() => E(() => !$('o-hoi') || $('o-hoi').classList.contains('an')), 200)) { /* không hỏi lại */ }
    if (i < 7 && await E(() => { const b = $('btp-ok'); return !b || b.disabled || /Xác nhận/.test(b.textContent); })) break;
    await E(() => $('btp-ok').click()); await ngu(700);
  }
  kiem('bán thành phẩm: loại có dụng cụ ra nút cân, cân được hai khay', /2 phần/.test(thay.xong || ''), thay);

  // ── Kho ──
  await E(() => { document.querySelectorAll('.pp:not(.an)').forEach(x => x.classList.add('an')); kho.home(); });
  await cho(() => E(() => { try { return !!$('warehouse').contentWindow.khoSanSang; } catch (e) { return false; } })); await E(() => $('warehouse').contentWindow.khoSanSang);
  const K = (f, a) => E(([f, a]) => { const w = $('warehouse').contentWindow; return w.eval('(' + f + ')')(a); }, [f.toString(), a]);
  // Nấu xong
  const me = await K(async () => { const b = PREP_BATCHES_CACHE_POS.find(x => x.status === 'cooking') || { id: 'thu', prepId: 'tcden', prepName: 'Trân châu đen', unit: 'g', status: 'cooking', batchRatio: 1, startedAt: new Date().toISOString() }; if (b.id === 'thu') PREP_BATCHES_CACHE_POS.push(b); await openPrepBatchScreen(); if (!PREP_BATCHES_CACHE_POS.includes(b)) PREP_BATCHES_CACHE_POS.push(b); b.reconcileInputs = {}; openPrepFinishForm(b.id); return { can: prepCanWeighPOS(b.prepId), an: !document.getElementById('prepFinishQty').offsetParent, chu: document.getElementById('prepBatchBody').innerText }; });
  kiem('nấu xong: chỉ có nút «Cân trừ bì», không có ô gõ tay', me.can && me.an && /Cân trừ bì/.test(me.chu) && !/hoặc|gõ số/i.test(me.chu), me); await chup('nau_xong');
  await K(() => openPrepFinishWeigh()); await can([[0, 1200], [0, 700]]);
  kiem('nấu xong: hai khay cộng lại thành số thu được', await K(() => Number(document.getElementById('prepFinishQty').value) === 1500 && !document.getElementById('prepFinishWeighBtn').offsetParent && /1\.500[\s\S]*2 phần/.test(document.getElementById('prepFinishWeighInfo').innerText)), await K(() => [document.getElementById('prepFinishQty').value, document.getElementById('prepFinishWeighInfo').innerText])); await chup('nau_xong_can');
  // Huỷ lô bán thành phẩm
  const huy = await K(async () => { await openWasteScreen(); const co = PREP_ITEMS_CACHE_POS.find(x => prepCanWeighPOS(x.id) && pwBatchesFor(x.id).length), khong = PREP_ITEMS_CACHE_POS.find(x => !prepCanWeighPOS(x.id) && pwBatchesFor(x.id).length); const xem = x => { khoTxState = { type: 'WASTE', target: 'prep', prepId: x.id }; renderKhoTxForm(); return [...document.querySelectorAll('#khoTxScreen .hh-row3 button')].map(b => b.textContent.trim()); }; return { khong: khong && xem(khong), co: co && xem(co) }; });
  kiem('huỷ lô: món cân được không còn «Nhập tay», món chưa gắn dụng cụ vẫn có', !!huy.co && !huy.co.includes('Nhập tay') && huy.co.includes('Cân trừ bì') && (!huy.khong || (huy.khong.includes('Nhập tay') && !huy.khong.includes('Cân trừ bì'))), huy); await chup('huy_lo');
  const lo = await K(() => { const b = document.querySelector('#khoTxScreen [id^="pwBtn_"][id$="_weigh"]'), r = b.getBoundingClientRect(), id = b.id.slice(6, -6); document.getElementById('pwBtn_' + id + '_all').click(); const o = document.getElementById('pwB_' + id); return { cao: r.height, rong: r.width / b.parentElement.getBoundingClientRect().width, khoa: o.readOnly, so: Number(o.value) }; });
  kiem('huỷ lô: nút cân to hết hàng; «Bỏ hết» không cho sửa số', lo.cao >= 70 && lo.rong > 0.98 && lo.khoa && lo.so > 0, lo);
  // Huỷ món không tem
  await K(() => { khoTxState = { type: 'WASTE', target: 'item', itemMode: 'notem' }; renderKhoTxForm(); wasteNoTemPick('dua_kho'); wasteNoTemSetUnit(1); });
  kiem('huỷ món không tem tính theo gam: phải cân', await K(() => !document.getElementById('ntwQty').offsetParent && /Cân trừ bì/.test(document.getElementById('ntwCan').innerText)));
  await K(() => canHuyKhongTem()); await can([[0, 460]]);                        // 460 − 310 g bì
  kiem('huỷ món không tem: số huỷ lấy từ cân', await K(() => document.getElementById('ntwQty').value === '150' && khoTxState.ntw.qty === 150 && /150/.test(document.getElementById('ntwCan').innerText))); await chup('huy_khong_tem');
  await K(() => wasteNoTemSetUnit(500)); kiem('đổi sang gói: đếm gói, không giữ số gam cũ', await K(() => !!document.getElementById('ntwQty').offsetParent && document.getElementById('ntwQty').value === ''));
  // Kiểm kê Kho
  await K(() => openStockCountScreen()); await ngu(700);
  const dong = () => K(() => { const l = stockCountState.items.find(x => x.itemId === 'dua_kho'); return { base: l.countedBase, lan: (l._lan || []).length, i: stockCountState.items.indexOf(l) }; });
  const i = (await dong()).i;
  kiem('kiểm kê Kho: món không tem cân được thì có nút cân', await K(i => /Cân trừ bì[\s\S]*Số gói chưa mở/.test(document.getElementById('scCan' + i).innerText), i));
  await K(i => canKiemKe(i), i); await can([[0, 410], [1, 350]]);                  // 100 + 150 g
  kiem('kiểm kê Kho: cân mà chưa đếm gói thì chưa tính là đã đếm, không cho gửi', (await dong()).base === null && await K(async () => { let t = ''; const g = toast; toast = m => { t = m; }; await submitStockCount(); toast = g; return /Dừa khô: cần đủ/.test(t); }), await dong());
  await K(i => { const o = document.getElementById('scGoi' + i); o.value = '2'; canKiemKeTinh(i, '2'); }, i);
  kiem('kiểm kê Kho: 250 g cân + 2 gói 500 g', (await dong()).base === 1250 && (await dong()).lan === 2, await dong()); await K(i => document.getElementById('scCan' + i).scrollIntoView({ block: 'center' }), i); await chup('kiem_ke_kho');
  await br.close();
  console.log(loi ? 'HỎNG ' + loi : 'ĐẠT'); process.exit(loi ? 1 : 0);
})().catch(e => { console.error('LỖI', e); process.exit(1); });
