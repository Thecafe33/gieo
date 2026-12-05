'use strict';
// Số đếm thực tế = tồn tổng (món KHÔNG tem) + nguyên nhân lệch — pos_shift_closing.v3.js
// Chạy các hàm kc* trong vm với kho giả; không đụng Firebase thật.
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = fs.readFileSync(path.join(__dirname, '..', 'js/posgieo/pos_shift_closing.v3.js'), 'utf8');

function make({ stock = {}, prior = {} } = {}) {
  const calls = [], toasts = [];
  const items = { flan: { id: 'flan', name: 'Bánh Flan', unit: 'cái', trackingMode: 'none' },
    sua: { id: 'sua', name: 'Sữa', unit: 'g', trackingMode: 'unit' },
    duong: { id: 'duong', name: 'Đường', unit: 'g', trackingMode: 'none' } };
  const fstore = { collection(name) {
    return {
      doc(id) { return { async get() { const it = items[id]; return { exists: !!it, data: () => ({ currentStock: stock[id] }) }; } }; },
      where(f, _o, v) { const q = { f: [[f, v]], where(f2, _o2, v2) { q.f.push([f2, v2]); return q; }, limit() { return q; },
        async get() { const id = (q.f.find(x => x[0] === 'itemId') || [])[1]; return { empty: !prior[id] }; } }; return q; }
    };
  } };
  const ctx = {
    console, fstore, shiftState: { businessDate: '2026-12-05' },
    UnitEngine: { classify: { isTemTracked: it => it.trackingMode === 'unit' }, ledger: { apply: async a => { calls.push(a); } } },
    KHO_ITEMS_CACHE: Object.values(items), toast: m => toasts.push(m), round2: x => Math.round(x * 100) / 100,
    escHtmlPos: s => String(s), document: { getElementById: () => null }, vnDate: () => new Date(),
    _handoverCloseState: [], _handoverOpenState: [], _shiftInventoryCountStatePOS: { lines: [] }, _kcStep: {}
  };
  ctx.window = ctx;   // script gán window.PosGieoMods → trở thành biến toàn cục của vm
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  vm.runInContext("shiftState.businessDate = '2026-12-05'", ctx);   // shiftState do chính script khai báo
  return { ctx, calls, toasts, run: code => vm.runInContext(code, ctx) };
}

(async () => {
  // 1. Lần đếm ĐẦU: lấy số đếm làm gốc, không hỏi nguyên nhân (sổ -4 → 32 = +36)
  {
    const t = make({ stock: { flan: -4 } });
    const l = { itemId: 'flan', itemName: 'Bánh Flan', unit: 'cái', firstBase: true };
    ctxLines(t, 'hc', [l]);
    assert.strictEqual(t.run('kcNeedCausePOS')(l, 32), false);
    assert.strictEqual(await t.run('kcApplyTotalCountsPOS')('hc', [{ l, counted: 32 }], { fullName: 'A', id: 'e1' }, 's1'), true);
    assert.strictEqual(t.calls.length, 1);
    assert.strictEqual(t.calls[0].qty, 36);
    assert.strictEqual(t.calls[0].type, 'ADJUSTMENT');
    assert.strictEqual(t.calls[0].meta.varianceCause, 'khoi_tao');
    assert.strictEqual(t.calls[0].meta.varianceExplained, true);
    console.log('ok lần đếm đầu lấy số đếm làm gốc (+36), không hỏi nguyên nhân');
  }
  // 2. Lệch mà chưa chọn nguyên nhân → dừng, không ghi
  {
    const t = make({ stock: { flan: 30 } });
    const l = { itemId: 'flan', itemName: 'Bánh Flan', unit: 'cái', firstBase: false, bookQty: 30 };
    ctxLines(t, 'hc', [l]);
    assert.strictEqual(t.run('kcNeedCausePOS')(l, 32), true);
    assert.strictEqual(t.run('kcCauseOkPOS')(l, 32), false);
    assert.strictEqual(await t.run('kcApplyTotalCountsPOS')('hc', [{ l, counted: 32 }], { fullName: 'A', id: 'e1' }, 's1'), false);
    assert.strictEqual(t.calls.length, 0);
    assert.ok(t.toasts.some(m => /nguyên nhân/.test(m)));
    console.log('ok lệch chưa chọn nguyên nhân → không ghi, báo nhân viên');
  }
  // 3. Có nguyên nhân đúng hướng → ghi, đã giải thích; sai hướng → ghi nhưng chưa giải thích
  {
    const t = make({ stock: { flan: 30 } });
    const l = { itemId: 'flan', itemName: 'Bánh Flan', unit: 'cái', firstBase: false, bookQty: 30, cause: 'khach_khong_lay' };
    ctxLines(t, 'hc', [l]);
    assert.strictEqual(await t.run('kcApplyTotalCountsPOS')('hc', [{ l, counted: 32 }], { fullName: 'A', id: 'e1' }, 's1'), true);
    assert.strictEqual(t.calls[0].qty, 2);
    assert.strictEqual(t.calls[0].meta.varianceExplained, true);
    assert.strictEqual(t.calls[0].meta.varianceBook, 30);
    assert.strictEqual(t.calls[0].meta.varianceCounted, 32);
    assert.strictEqual(t.calls[0].txId, 'cntv_2026-12-05_hc_flan_s1');
    const t2 = make({ stock: { flan: 30 } });
    const l2 = { itemId: 'flan', itemName: 'Bánh Flan', unit: 'cái', firstBase: false, bookQty: 30, cause: 'khach_khong_lay' };
    ctxLines(t2, 'hc', [l2]);
    await t2.run('kcApplyTotalCountsPOS')('hc', [{ l: l2, counted: 27 }], { fullName: 'A', id: 'e1' }, 's1');
    assert.strictEqual(t2.calls[0].qty, -3);
    assert.strictEqual(t2.calls[0].meta.varianceExplained, false);
    console.log('ok nguyên nhân đúng hướng → đã giải thích; sai hướng (khách không lấy mà đếm hụt) → chưa giải thích');
  }
  // 4. "Khác" phải ghi chú, và không tính là đã giải thích
  {
    const t = make({ stock: { flan: 30 } });
    const l = { itemId: 'flan', itemName: 'Bánh Flan', unit: 'cái', firstBase: false, bookQty: 30, cause: 'khac', causeNote: '' };
    assert.strictEqual(t.run('kcCauseOkPOS')(l, 33), false);
    l.causeNote = 'ab'; assert.strictEqual(t.run('kcCauseOkPOS')(l, 33), false);
    l.causeNote = 'Nhập thêm từ quán bạn'; assert.strictEqual(t.run('kcCauseOkPOS')(l, 33), true);
    ctxLines(t, 'hc', [l]);
    await t.run('kcApplyTotalCountsPOS')('hc', [{ l, counted: 33 }], { fullName: 'A', id: 'e1' }, 's1');
    assert.strictEqual(t.calls[0].meta.varianceExplained, false);
    assert.ok(/Nhập thêm/.test(t.calls[0].note));
    console.log('ok "Khác" bắt buộc ghi chú, vẫn để Engine 2 báo (chưa giải thích)');
  }
  // 5. Khớp sổ → không ghi gì; chênh nhỏ (đơn vị không nguyên) → sai số nhỏ, không hỏi
  {
    const t = make({ stock: { flan: 30, duong: 1000 } });
    const a = { itemId: 'flan', itemName: 'Bánh Flan', unit: 'cái', firstBase: false, bookQty: 30 };
    const b = { itemId: 'duong', itemName: 'Đường', unit: 'g', firstBase: false, bookQty: 1000 };
    ctxLines(t, 'hc', [a, b]);
    assert.strictEqual(t.run('kcNeedCausePOS')(b, 1005), false);
    assert.strictEqual(await t.run('kcApplyTotalCountsPOS')('hc', [{ l: a, counted: 30 }, { l: b, counted: 1005 }], { fullName: 'A', id: 'e1' }, 's1'), true);
    assert.strictEqual(t.calls.length, 1);
    assert.strictEqual(t.calls[0].itemId, 'duong');
    assert.strictEqual(t.calls[0].meta.varianceCause, 'sai_so_nho');
    console.log('ok khớp sổ → không ghi; chênh nhỏ (g) → sai số nhỏ, không hỏi nguyên nhân');
  }
  // 6. Món có tem không bị đụng; chưa nạp sổ (firstBase chưa biết) thì chưa hiện ô nguyên nhân
  {
    const t = make({ stock: { sua: 500 } });
    const l = { itemId: 'sua', itemName: 'Sữa', unit: 'g', firstBase: false, bookQty: 500 };
    assert.strictEqual(t.run('kcNeedCausePOS')(l, 100), false);
    assert.strictEqual(await t.run('kcApplyTotalCountsPOS')('hc', [{ l, counted: 100 }], { fullName: 'A', id: 'e1' }, 's1'), true);
    assert.strictEqual(t.calls.length, 0);
    const f = { itemId: 'flan', itemName: 'Bánh Flan', unit: 'cái' };
    assert.strictEqual(t.run('kcNeedCausePOS')(f, 5), false);
    console.log('ok món có tem không bị đặt lại tồn; chưa nạp sổ thì chưa hỏi');
  }
  // 7. Chưa biết firstBase lúc bấm xác nhận → tự tra; chưa từng đếm → lấy số đếm làm gốc
  {
    const t = make({ stock: { flan: -4 }, prior: {} });
    const l = { itemId: 'flan', itemName: 'Bánh Flan', unit: 'cái' };
    ctxLines(t, 'hc', [l]);
    assert.strictEqual(await t.run('kcApplyTotalCountsPOS')('hc', [{ l, counted: 32 }], { fullName: 'A', id: 'e1' }, 's1'), true);
    assert.strictEqual(t.calls[0].meta.varianceCause, 'khoi_tao');
    console.log('ok chưa biết lần đầu → tự tra rồi lấy số đếm làm gốc');
  }
  // 8. Thẻ: ô nguyên nhân chỉ hiện khi lệch, có đủ 6 nguyên nhân
  {
    const t = make();
    const l = { itemId: 'flan', itemName: 'Bánh Flan', unit: 'cái', firstBase: false, bookQty: 30 };
    assert.strictEqual(t.run('kcCauseBoxHTML')('hc', 0, l, 30), '');
    const html = t.run('kcCauseBoxHTML')('hc', 0, l, 32);
    assert.ok(/Khách không lấy hàng/.test(html) && /Khác \(phải ghi chú\)/.test(html));
    assert.strictEqual((html.match(/type="radio"/g) || []).length, 6);
    assert.ok(!/30/.test(html.replace(/kcc_hc_0|kccn_hc_0/g, '')), 'không lộ số sổ cho nhân viên');
    console.log('ok ô nguyên nhân chỉ hiện khi lệch, đủ 6 lựa chọn, không lộ số sổ');
  }
  console.log('ALL PASS');
})().catch(e => { console.error('FAIL', e); process.exit(1); });

function ctxLines(t, scope, lines) {
  const key = scope === 'hc' ? '_handoverCloseState' : scope === 'ho' ? '_handoverOpenState' : null;
  if (key) t.ctx[key] = lines; // KC_SCOPES_POS đọc qua closure → gán lại biến toàn cục của vm
  vm.runInContext(`${key} = ${key}`, t.ctx);
  t.ctx.__tmp = lines; vm.runInContext(`${key} = __tmp`, t.ctx);
}
