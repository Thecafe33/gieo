// Quầy Gieo mới ghi bill vào {gốc}/{năm}/{tháng số}/{ngày}, giữ lại bill đã huỷ và có bản ghi trừ kho bổ sung.
// manage.html đọc qua bill_live.v2.js + lai_lo.v8.js: vẫn đọc đường cũ, không tính bill huỷ.
'use strict';
const assert = require('assert/strict');
const path = require('path');
const { execFileSync } = require('child_process');
const { extract } = require('./lib/extract');
const BillLive = require('../bill_live.v2.js');

const chay = (file, env) => { execFileSync('node', [path.join(__dirname, file)], { env: { ...process.env, ...env }, stdio: 'pipe' }); console.log('ok ' + file + ' đạt với ' + Object.values(env).join()); };

// Kho RT giả nhiều đường dẫn, phát child_* như SDK.
function rtGia(data) {
  const refs = new Map();
  const ref = p => {
    if (!refs.has(p)) {
      const h = {};
      refs.set(p, {
        rows: data[p] || {},
        on(ev, fn) { (h[ev] || (h[ev] = new Set())).add(fn); if (ev === 'child_added') Object.entries(this.rows).forEach(([k, o]) => fn({ key: k, val: () => o })); },
        off(ev, fn) { h[ev] && h[ev].delete(fn); },
        once() { const v = this.rows; return Promise.resolve({ val: () => v }); },
        emit(ev, k, o) { (h[ev] || []).forEach(fn => fn({ key: k, val: () => o })); },
        size: () => Object.values(h).reduce((n, s) => n + s.size, 0)
      });
    }
    return refs.get(p);
  };
  return { ref };
}

(async () => {
  chay('bill_live.test.js', { BILL_LIVE: 'bill_live.v2.js' });
  chay('lai_lo.test.js', { LAI_LO: 'lai_lo.v8.js' });

  assert.deepEqual(BillLive.gieo('orders_gieogieo__gg02', '2026-01-05').paths, ['orders_gieogieo__gg02/2026/01/05', 'orders_gieogieo__gg02/jan/05']);
  const moi = 'orders_gieogieo/2026/10/06', cu = 'orders_gieogieo/oct/06', d = '06/10/2026';
  const data = {
    [moi]: { m1: { date: d, total: 25000 }, m2: { date: d, total: 30000, trangThai: 'huy' }, bs: { boSungCua: 'm1', total: 0 } },
    [cu]: { c1: { date: d, total: 10000 }, c2: { date: '06/10/2025', total: 999 } }
  };
  const db = rtGia(data), opts = { id: 'gg01', day: '2026-10-06', db, ...BillLive.gieo('orders_gieogieo', '2026-10-06') };
  const su = [];
  BillLive.listen(opts, (t, k) => su.push(t + ':' + k));
  assert.deepEqual(Object.keys(await BillLive.read(opts)).sort(), ['c1', 'm1']);
  console.log('ok gộp đường mới + đường cũ; bỏ bill huỷ, bản ghi bổ sung và bill năm khác');
  su.length = 0;
  db.ref(moi).emit('child_changed', 'm1', { date: d, total: 25000, trangThai: 'huy' });
  db.ref(moi).emit('child_added', 'm3', { date: d, total: 40000, trangThai: 'xong' });
  assert.deepEqual(su, ['remove:m1', 'add:m3']);
  assert.deepEqual(Object.keys(BillLive.snapshot('gg01', opts.day)).sort(), ['c1', 'm3']);
  console.log('ok bill vừa huỷ rời bảng tin; bill mới hiện');
  BillLive.drop('gg01', opts.day);
  assert.equal(db.ref(moi).size() + db.ref(cu).size(), 0);
  console.log('ok gỡ listener ở cả hai đường');

  // manage.html ggFetchDay: ngày đã qua đọc thẳng hai đường.
  const fsTrong = { collection: () => ({ doc: () => ({ get: async () => ({ exists: false }) }) }) };   // không có archive
  const M = new Function('window', 'db', 'fstore', "const MONTH_KEYS=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'], GIEO_LEGACY='gg01';\n" +
    extract('manage.html', ['pad', 'parseDkey', 'dkey', 'daysBetween', 'ggName', 'billPath', 'billNguon', 'ggFetchDay']) + '\nreturn { ggFetchDay, billNguon };')(
    { BillLive }, rtGia(data), fsTrong);
  assert.deepEqual((await M.ggFetchDay('gg01', '2026-10-06')).map(o => o.total).sort(), [10000, 25000]);
  assert.deepEqual([M.billNguon('tc33', '2026-10-06').path, M.billNguon('gg02', '2026-10-06').paths[0]], ['orders/2026/oct/06', 'orders_gieogieo__gg02/2026/10/06']);
  console.log('ok manage đọc ngày đã qua: gộp hai đường, không tính bill huỷ');
  // Đường quầy mới phải đúng đường lõi ghi của engine3 (_saleDayPath).
  const loi = require('fs').readFileSync(path.join(__dirname, '..', 'engine3.v1.js'), 'utf8');
  assert.ok(loi.includes("return SALE_ROOT+'/'+m[1]+'/'+m[2]+'/'+m[3];"));
  console.log('ok đường đọc khớp đường lõi ghi');
  console.log('ALL PASS');
})().catch(e => { console.error('FAIL', e.message); if (e.stdout) console.error(String(e.stdout)); process.exitCode = 1; });
