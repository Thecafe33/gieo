'use strict';
// Máy chủ với công tắc engine3.json: tắt = engine cũ; bật = engine3, thấy lượng bán chỉ có trên bill của quầy mới.
const assert = require('node:assert/strict');
const { makeFake } = require('./lib/fakefb');
const cauHinh = require('../functions/automation/engine3.json');
const { createEngine } = require('../functions/automation/engine');
const { createEngine2Worker } = require('../functions/automation/engine2');
const ROOT = 'duty_digests_gieogieo/_engine2', D = '2026-10-24', T0 = Date.parse(D + 'T15:00:00.000Z');

const vu = (id, prepId, variance) => ['duty_cases_gieogieo/' + id, { prepId, variance, businessDate: D, status: 'auto', costPerUnit: 10, revision: 1,
  interval: { from: '2026-10-23T15:00:00.000Z', to: D + 'T14:30:00.000Z' },
  allocations: variance < 0 ? [{ employeeId: 'a', qty: variance, value: Math.abs(variance) * 10 }] : [], pool: variance > 0 ? [{ kind: 'surplus', qty: variance, value: variance * 10 }] : [] }];
function duLieu() {
  const bills = {};
  const them = (id, prepId, i, qty) => { bills[id] = { gui: 'may1', luc: Date.parse(D + 'T0' + (3 + i % 6) + ':00:00.000Z'), ngay: D, truKho: { btp: { [prepId]: { lo1: qty } } } }; };
  for (let i = 0; i < 18; i++) them('sg_' + i, 'sg', i, i % 4 === 0 ? 300 : 150);
  for (let i = 0; i < 10; i++) them('ts_' + i, 'ts', i, 150);
  const fs = {
    [ROOT]: { enabled: true, mode: 'active', protocolVersion: 1, fleetConfirmed: true, fromDate: D, settingsRevision: 1 },
    'prep_items_gieogieo/sg': { name: 'Cốt sữa gạo', unit: 'ml', nhomDeNham: 'Cốt sữa', currentStock: 500 },
    'prep_items_gieogieo/ts': { name: 'Cốt trà sữa', unit: 'ml', nhomDeNham: 'Cốt sữa', currentStock: 400 },
    'employee_shifts_gieogieo/sa': { employeeId: 'a', employeeName: 'A', businessDate: D, checkedInAt: D + 'T01:00:00.000Z', checkedOutAt: D + 'T14:40:00.000Z' },
    'employee_shifts_gieogieo/sb': { employeeId: 'b', employeeName: 'B', businessDate: D, checkedInAt: D + 'T01:00:00.000Z', checkedOutAt: D + 'T14:40:00.000Z', roles: ['barista'] },
    ...Object.fromEntries([vu('c_sg', 'sg', 320), vu('c_ts', 'ts', -310)])
  };
  const [y, m, d] = D.split('-');
  return makeFake({ fs, rt: { orders_gieogieo: { [y]: { [m]: { [d]: bills } } } } });
}
const may = f => createEngine2Worker({ db: f.fstore, rt: f.db, FieldValue: f.FieldValue, now: () => T0 });
const engine = f => createEngine({ storeId: 'gg01', fstore: f.fstore, db: f.db, FieldValue: f.FieldValue, now: () => T0 });

(async () => {
  const goc = cauHinh.stores;
  cauHinh.stores = [];
  assert.equal(engine(duLieu()).sale, undefined);
  console.log('ok công tắc tắt: máy chủ vẫn dùng engine cũ');

  cauHinh.stores = ['gg01'];
  const f = duLieu();
  assert.equal(engine(f).sale.on, true);
  const ban = await engine(f).sale.rows({ prepId: 'sg', day: D });
  assert.equal(ban.reduce((t, r) => t - r.qty, 0), 3450);
  console.log('ok công tắc bật: đọc được lượng bán trên bill của quầy mới');

  const r = await may(f).service('gg01').mixupDay(D);
  assert.equal(r.pairs, 1, 'pha nhầm phải thấy lượng bán trên bill: ' + JSON.stringify(r));
  const ts = (await f.fstore.collection('duty_cases_gieogieo').doc('c_ts').get()).data();
  assert.equal(ts.allocations[0].qty, 0, 'phần pha nhầm rút khỏi phân bổ cá nhân');
  console.log('ok bộ xử lý nền engine3: pha nhầm ra đúng một cặp, rút phần chia cho cá nhân');
  cauHinh.stores = goc;
  console.log('ALL PASS');
})().catch(e => { console.log('FAIL ' + (e.stack || e)); process.exit(1); });
