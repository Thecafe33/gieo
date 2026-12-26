// Lương cố định và khấu hao theo NGÀY (26/12): manage.html và lai_lo.v8.js phải dùng cùng một luật — hai nơi lệch nhau thì
// «Kết tháng» và sổ lãi / lỗ ra hai số khác nhau.
'use strict';
const assert = require('assert/strict'), fs = require('fs'), path = require('path');
const { extract } = require('./lib/extract');
const ROOT = path.join(__dirname, '..'), doc = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const lay = (src, ten) => { const i = src.indexOf('function ' + ten + '('), e = src.indexOf('\n}\n', i); assert.ok(i >= 0 && e > i, ten); return src.slice(i, e + 2); };
const M = doc('manage.html'), L = doc('lai_lo.v8.js');
for (const t of ['empDangLamOn', 'empQuanChinhOn']) assert.equal(lay(M, t), lay(L, t), t + ' phải giống hệt ở hai file');
console.log('ok hai hàm giống hệt ở manage.html và lai_lo.v8.js');

const { empDangLamOn: lam, empQuanChinhOn: quan } = new Function(lay(L, 'empDangLamOn') + lay(L, 'empQuanChinhOn') + 'return {empDangLamOn,empQuanChinhOn}')();
assert.deepEqual([lam({}, '2020-01-01'), lam({ active: false }, '2026-01-01'), quan({}, '2026-01-01'), quan({ homeStore: 'gg02' }, '2026-01-01')], [true, false, 'gg01', 'gg02']);
console.log('ok hồ sơ cũ (không có trường mới) như trước');
const nghi = { active: false, resignedAt: '2026-11-16' };
assert.deepEqual([lam(nghi, '2026-11-15'), lam(nghi, '2026-11-16')], [true, false]);
const e = { startDate: '2026-03-10', active: false, offHistory: [{ from: '2026-05-01', to: '2026-06-01' }, { from: '2026-11-16', to: null }] };
assert.deepEqual(['2026-03-09', '2026-03-10', '2026-04-30', '2026-05-01', '2026-05-31', '2026-06-01', '2026-11-15', '2026-11-16', '2026-12-01'].map(d => lam(e, d)), [false, true, true, false, false, true, true, false, false]);
console.log('ok tính từ ngày bắt đầu, bỏ kỳ tạm ngưng, dừng từ ngày nghỉ');
const h = { homeStore: 'gg02', homeHistory: [{ from: '2026-12-01', store: 'gg02' }, { from: '0000-00-00', store: 'gg01' }] };
assert.deepEqual(['2026-11-30', '2026-12-01'].map(d => quan(h, d)), ['gg01', 'gg02']);
console.log('ok đổi quán chính chỉ áp từ ngày đổi');

// Chạy thật lai_lo.v8.js với Firestore giả: lương + khấu hao từng ngày.
const FS = {
  config_history_gieogieo: { v: { effectiveFrom: '2026-01-01', targets: { cogsPct: 30 }, labor: {} } }, hr_settings_gieogieo: { current: { useActualLaborCost: true } },
  assets_gieogieo: { m: { purchaseCost: 31000000, usefulLifeMonths: 10, purchaseDate: '2026-01-01', active: false, stoppedAt: '2026-10-16' }, cu: { purchaseCost: 31000000, usefulLifeMonths: 10, purchaseDate: '2026-01-01', active: false } },
  employees_gieogieo: {
    a: { fullName: 'A', payType: 'fixed', fixedMonthlySalary: 3100000, active: false, resignedAt: '2026-10-16', workStores: ['gieo'] },
    b: { fullName: 'B', payType: 'fixed', fixedMonthlySalary: 6200000, active: true, startDate: '2026-10-17', workStores: ['gieo'] }
  }
};
const q = (c, f) => ({ where: (k, o, v) => q(c, f.concat([[k, o, v]])), orderBy: () => q(c, f), limit: () => q(c, f),
  get: async () => { const docs = Object.entries(FS[c] || {}).filter(([id, d]) => f.every(([k, o, v]) => { const x = k === '__id' ? id : d[k]; return x != null && (o === '>=' ? x >= v : o === '<=' ? x <= v : o === '>' ? x > v : o === '==' ? x === v : true); })).map(([id, d]) => ({ id, exists: true, data: () => JSON.parse(JSON.stringify(d)) })); return { docs, size: docs.length, empty: !docs.length, forEach: g => docs.forEach(g) }; },
  doc: id => ({ id, get: async () => { const d = (FS[c] || {})[id]; return { id, exists: !!d, data: () => d }; }, set: async () => {} }) });
global.firebase = { firestore: { FieldPath: { documentId: () => '__id' } } };
global.localStorage = { getItem: () => null, setItem() {} };
global.GieoData = require('../data_access.v9.js').GieoData;
require('../lai_lo.v8.js');
(async () => {
  const r = await global.LaiLo.tinh({ fstore: { collection: c => q(c, []), batch: () => ({ set() {}, commit: async () => {} }) }, db: { ref: () => ({ once: async () => ({ exists: () => false, val: () => null }) }) }, storeId: 'gg01', from: '2026-10-15', to: '2026-10-17' });
  assert.deepEqual(r.days.map(d => Math.round(d.luong)), [100000, 0, 200000]); console.log('ok sổ lãi / lỗ: người nghỉ ngày 16 còn lương ngày 15, người mới tính từ ngày 17');
  assert.deepEqual(r.days.map(d => Math.round(d.khauHao)), [100000, 0, 0]); console.log('ok sổ lãi / lỗ: tài sản ngừng ngày 16 còn khấu hao ngày 15; ngừng không ghi ngày thì như cũ');
  console.log('ALL PASS');
})().catch(x => { console.log('FAIL', x.stack); process.exit(1); });
