'use strict';
// Engine nạp trên máy chủ chạy trong vm: giao dịch Firestore phải trả về Promise CỦA MÁY CHỦ, đúng như firebase-admin đòi.
const assert = require('node:assert/strict');
const { createEngine } = require('../functions/automation/engine');
(async () => {
  const ref = { get: async () => ({ exists: false }) };
  const fstore = {
    collection: () => ({ doc: () => ref }),
    batch: () => ({}),
    // Chép đúng điều kiện của @google-cloud/firestore (transaction.js).
    runTransaction: f => { const p = f({ get: r => r.get() }); if (!(p instanceof Promise)) throw new Error('You must return a Promise in your transaction()-callback.'); return p; }
  };
  const engine = createEngine({ storeId: 'gg01', fstore, db: { ref: () => ({}) }, FieldValue: {} });
  assert.equal(await engine.duty.closePolicy('khong_co', {}), false);
  console.log('ok giao dịch engine trên máy chủ trả Promise đúng loại');
  console.log('ALL PASS');
})().catch(e => { console.log('FAIL ' + (e.stack || e)); process.exit(1); });
