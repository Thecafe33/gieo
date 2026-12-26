// node tools/noi_kho/review_lan_10.js — kiểm bất biến, không gọi mạng.
// Chạy hàm thật trong VM. Thay DOM, đồng hồ, I/O, định mức và thao tác PIN bằng dữ liệu thử.
'use strict';
const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const { makeFake, FieldValue } = require('../../tests/lib/fakefb.js');
const E = require('../../engine3.v1.js');
const read = f => fs.readFileSync(path.resolve(__dirname, '../../Posgieo 2.0', f), 'utf8');
const html = read('chay_thu/thu_posgieo_moi_v35.html');
const [vo, kho, don, ca] = ['vo', 'kho', 'don', 'ca'].map(n => read('noi/noi_' + n + '.v1.js'));
const day = '2026-12-26', base = 'orders_gieogieo/2026/12/26';
const at = t => Date.parse(day + 'T' + t + ':00+07:00');
const seg = { businessDate: day, seq: 2, startAt: new Date(at('12:00')).toISOString(), startCash: 530000, status: 'open' };
const tick = () => new Promise(ok => setImmediate(ok)), noop = () => {};
function cut(s, a, b) {
  const i = s.indexOf(a), j = s.indexOf(b, i + 1);
  if (i < 0 || j < 0) throw Error('Kiểm lại đoạn nguồn ' + a + ' → ' + b);
  return s.slice(i, j);
}
function state() {
  const f = makeFake({ rt: { active_units_gieogieo: { tea: {
    A: { openedAt: at('07:00'), unitBase: 100, capacity: 100, han: 0 }
  } } } });
  return { f, box: new Map(), local: new Map(), deleted: [], log: [], now: at('11:55'),
    orders: () => f.rtGet(base) || {}, tea: () => f.rtGet('active_units_gieogieo/tea/A/unitBase') };
}
function boot(s = state(), storeId = 'gg01') {
  const { f, box, local } = s;
  const saleOutbox = { all: async () => structuredClone([...box.values()]),
    put: async e => box.set(e.id, structuredClone(e)), del: async id => box.delete(id) };
  // fakefb không chạy Rules. Mô phỏng cấm ghi đè đơn đã tồn tại và phép tăng RT.
  const rootRef = () => ({ update: async up => {
    const values = {};
    for (const [k,v] of Object.entries(up)) {
      if (k.startsWith(base + '/') && v?.gui && v.trangThai === 'xong' && f.rtGet(k)) throw Error('PERMISSION_DENIED');
      values[k] = v?.inc != null ? (Number(f.rtGet(k)) || 0) + v.inc : v;
    }
    await f.db.ref().update(values);
  } });
  const U = E.createEngine({ storeId: 'gg01', fstore: f.fstore, db: f.db, FieldValue, now: () => s.now,
    businessDate: () => day, saleCore: true, saleOutbox, rootRef, increment: inc => ({ inc }) });
  const nodes = {}, jobs = [], timers = [], bills = new Map();
  const N = { bat: true, caSanSang: true, menuSanSang: true, quan: { storeId }, khopBoSung: async () => {},
    db: { ref: k => ({ remove: async () => s.deleted.push(k) }) } };
  const c = vm.createContext({ s, U, N, bills, timers, DA: {c:'chung'}, db: f.db, F: f.fstore, D: {},
    Date: class extends Date { static now() { return s.now; } }, vnDate: t => new Date(t ?? s.now),
    p2: n => String(n).padStart(2,'0'), ngay: () => day, ngayKey: () => day, nowIso: () => new Date(s.now).toISOString(),
    cungNgay: () => true, fmt: String, nguoi: () => 'NV', maBill: n => '#' + n, soBillHomNay: 1,
    console: { warn: (...a) => s.log.push(String(a[0])), error: (...a) => { throw a[1] || Error(a[0]); } },
    localStorage: { getItem: k => local.get(k) ?? null, setItem(k,v) {
      if (s.full) throw Error('QuotaExceededError');
      local.set(k,v);
    }, removeItem: k => local.delete(k) },
    addEventListener: noop, setInterval: (fn,ms) => { timers.push({fn,ms}); return timers.length; }, clearInterval: noop,
    setTimeout: (fn,ms) => jobs.push({fn,ms}), clearTimeout: noop,
    document: {createElement: () => ({style:{}}), body:{append:noop}},
    $: k => nodes[k] ||= { classList:{contains:()=>true}, style:{setProperty:noop} },
    PosGoc: { computeConsumptionForOrder: o => ({agg:{tea:o.itemsArray.reduce((a,b)=>a+b.qty*10,0)},prepAgg:{},skipped:[]}) },
    tron: Number, canBat: noop, nhoTon: noop, noDau: noop, han: p => p, baoBoSung: () => noop, goKhoanTopping: async () => {},
    gio: [], BS:{on:false}, khach:null, app:false, tachLan:[], tachDs:[], tachDa:{}, tachTang:[], tachChon:{},
    lyTra: () => c.gio[0].sl, chanTangTp: () => false, giaLy: l => l.gia,
    tamTinh: () => c.gio.reduce((a,l)=>a+l.sl*l.gia,0), tongCuoi: () => c.tamTinh(), lyDoChan: () => null,
    veHi: noop, veTach: noop, veBan: noop, toast: noop, moMan: noop, moLop: noop, dongLop: noop,
    chaySo: noop, _so:{}, hm: String, gyBo:new Set(), sauBan: async () => {}, bao: msg => s.log.push(msg),
    doc: (coll,id) => f.fstore.collection(coll).doc(id), MA_QL:'test', DA_XOA:[],
    hoiPin: (a,b,m,cb) => cb('test','Nhập nhầm'), deId:null
  });
  c.window = c.root = c;
  const run = src => vm.runInContext(src,c);
  run(read('noi/pos_ca_goc.v1.js'));
  c.P = c.PosCa({fstore:f.fstore,db:f.db,vnDate:c.vnDate,getItems:()=>[],toast:noop});
  run(cut(html,'const donOf=id=>','\n') + '\nwindow.lookup=donOf;');
  run(cut(html,'function chanChiLyTang()', 'function chonPT(') + cut(html,'function moTach(){','function veTach(){') + cut(html,'function thuTach(ids','// ===================== XONG')
    + cut(html,'const XONG_MS=', '// ===================== SIDEBAR') + cut(html,'function soLyTach(c)','// ---------- PIN dùng chung')
    + cut(html,'function hoiXoaDon(){','\n') + '\n' + cut(html,'function veThua(){','function xongTien'));
  run(cut(kho,'  N.dongBill = function','  // ── Bổ sung bill thiếu') + cut(kho,'  N.billCua =','  function theoDoiHoan'));
  run('(()=>{' + cut(don,'  const sach =','  // ── Số bill') + cut(don,'  function don(khoaRT','  let ngheNgay')
    + 'window.sync = () => gopDon(ngay(), s.orders())})()');
  run(cut(ca,'  const doanGiu =','  // Đếm mù:') + 'window.cash=tinhDoan; window.matches=(k,c)=>{ket=k;return conKhop(c)}');
  run(cut(vo,'  const taoDonGoc','  // Bổ sung bill thiếu:') + cut(vo,'  function sauPin','  // Mở thẳng một màn con'));
  c.cart = (sl=2,gia=30000) => { c.gio=[{id:'tea',k:'g1',ten:'Trà',size:'M',gia,sl,ice:Array(sl).fill('c'),tops:[]}]; };
  c.finish = async () => { s.now+=500; await jobs.find(j=>j.ms===500).fn(); await tick(); };
  c.start = async () => { timers.find(j=>j.ms===300).fn(); await tick(); };
  c.refunds = () => f.FS['shift_segments_gieogieo/'+day+'_2']?.hoanBill || {};
  c.cancel = async id => { c.deId=id; c.hoiXoaDon(); await tick(); c.$('tk-tra').onclick(); await tick(); };
  c.cart();
  return c;
}

const cases = [];
function test(name, expected, run) { cases.push({name,expected,run}); }
function split(c) {
  c.moTach();
  c.thuTach(['g1_0'],'TIỀN MẶT');
  c.s.now += 1000;
  c.thuTach(['g1_1'],'CHUYỂN KHOẢN',{ma:'CK_TEST'});
}
async function handover(c) {
  c.s.now = at('12:10');
  await c.F.collection('shift_segments_gieogieo').doc(day+'_2').set(seg);
}
test('C1 Tách xong [đơn RT, lịch sử, tồn, TM, CK]', [1,1,80,30000,30000], async () => {
  const c = boot(); split(c); await c.finish(); c.sync(); c.sync();
  const orders = Object.values(c.s.orders());
  c.P.datDon(orders);
  return [orders.length,c.DON.length,c.s.tea(),c.P.cashSalesWindowPOS(day,null,Infinity).total,c.P.computeExpectedBankPOS(day)];
});
test('C2 Chặn giỏ chỉ có ly tặng kèm topping thu tiền', true, async () => {
  const c=boot(); c.cart(1,0); c.gio[0].tang='tem'; c.gio[0].tops=[{sl:1,gia:5000}];
  return c.chanChiLyTang();
});
test('C3 Tắt rồi mở lại sau nhóm đầu, giữ đúng phần đã thu', [1,'tiền mặt'], async () => {
  const c=boot(); c.moTach(); c.thuTach(['g1_0'],'TIỀN MẶT');
  const b=boot(c.s); await b.start(); b.moTach();
  return [b.tachLan.length,b.tachDa.g1_0];
});
test('C4 Huỷ sau giao két [tiền hoàn, tồn, lý do]', [30000,100,'Nhập nhầm'], async () => {
  const c=boot(); split(c); await c.finish(); c.sync(); await handover(c);
  await c.cancel(c.DON[0].id);
  return [Object.values(c.refunds())[0]?.tien,c.s.tea(),Object.values(c.s.orders())[0].huy?.lyDo];
});
test('C5 Tab mở trùng, đọc RT thành công [đơn, tồn]', [1,80], async () => {
  const c=boot(); split(c); const b=boot(c.s);
  await c.finish(); c.s.now+=3000; await b.start();
  return [Object.keys(c.s.orders()).length,c.s.tea()];
});
test('C6 Topping 10k sau giao két, bill gốc 30k trước giao', 540000, async () => {
  const c=boot();
  const list=[{date:'26/12/2026',createdAt:new Date(at('11:55')).toISOString(),method:'TIỀN MẶT',total:40000,
    addons:[{amount:10000,method:'TIỀN MẶT',at:new Date(at('12:05')).toISOString()}]}];
  c.P.datDon(list); c.list=list; vm.runInContext('donNgay=list',c);
  return (await c.cash(seg,at('12:10'))).expected;
});
test('R1 Khôi phục khi lần đọc RT đầu lỗi [đơn, tổng, tồn]', [1,60000,80], async () => {
  const c=boot(); split(c);
  // Tab B vừa đọc bản dở trong 500 ms trước khi tab A lưu. Tạm hoãn timer khôi phục.
  const b=boot(c.s);
  await c.finish();
  // Cắt tại trạng thái máy chủ đã nhận, bản dở còn trên máy, hộp chờ đã dọn.
  if (c.s.box.size || Object.keys(c.s.orders()).length!==1) throw Error('Sai trạng thái đầu');
  b.han=async () => { throw Error('timeout'); };
  c.s.now+=3000; await b.start(); await tick();
  const orders=Object.values(c.s.orders());
  return [orders.length,orders.reduce((a,d)=>a+d.total,0),c.s.tea()];
});
test('R2 Quá dung lượng lúc thu nhóm CK giữa, còn bản dở đủ hoặc biên nhận', true, async () => {
  const c=boot(); c.cart(3); c.moTach(); c.thuTach(['g1_0'],'TIỀN MẶT');
  c.s.full=true; c.thuTach(['g1_1'],'CHUYỂN KHOẢN',{ma:'CK_2'}); c.s.full=false;
  const b=boot(c.s); await b.start();
  return b.tachLan.some(g=>g.ck==='CK_2') || !c.s.deleted.includes('bank_confirmations/CK_2');
});
test('R3 Đã trả khách, RT đã huỷ, còn chờ khớp kho [huỷ, có dấu hoàn bền vững]', ['huy',true], async () => {
  const c=boot(); split(c); await c.finish(); c.sync(); await handover(c);
  c.N.khopBoSung=()=>new Promise(()=>{});
  await c.cancel(c.DON[0].id);
  return [Object.values(c.s.orders())[0].trangThai, !!(Object.keys(c.refunds()).length || JSON.parse(c.s.local.get('gg_hoan_treo')||'[]').length)];
});
test('R4 Hoàn treo GG01 không trừ két GG02 cùng đoạn', 530000, async () => {
  const s=state(); s.local.set('gg_hoan_treo', JSON.stringify([{id:'s1',quan:'gg01',doan:day+'_2',v:{tien:40000}}]));
  const c=boot(s,'gg02'); c.P.datDon([]);
  return (await c.cash(seg,at('13:00'))).expected;
});
test('R5 Số phải có đổi sau khi chốt, yêu cầu đối soát lại [mới, còn khớp]', [500000,false], async () => {
  const c=boot(); c.P.datDon([]);
  const old=await c.cash(seg,at('12:05'));
  const m=await c.cash({...seg,hoanBill:{s1:{tien:30000}}},at('12:10'));
  const closed={cashPassedAt:at('12:05'),finalCashSales:0,finalCashExpenses:0,finalExpectedCash:old.expected};
  return [m.expected,c.matches({expected:m.expected,moc:{ban:0,chi:0}},closed)];
});
test('R6 Hai máy tạo bill cùng mili giây [đơn RT, chi tiết mở đúng, huỷ đúng]', [2,true,true], async () => {
  const a=boot(), b=boot({...a.s,local:new Map(),box:new Map()});
  a.cart(1,30000); b.cart(1,45000); b.soBillHomNay=2;
  await a.xongDon('Tiền mặt',0); await tick(); await b.xongDon('Tiền mặt',0); await tick();
  a.sync();
  const target=a.DON[0]; // dòng đầu và dòng sau cùng id, ánh xạ bills giữ đường dẫn dòng sau
  const details=a.DON.every(d=>a.lookup(d.id).khoaRT===d.khoaRT);
  // Giống thao tác chọn dòng theo id, sau đó xác nhận PIN.
  a.deId=target.id; a.hoiXoaDon(); await tick();
  const orders=Object.values(a.s.orders());
  return [orders.length,details,orders.find(o=>o.trangThai==='huy')?.total===target.total];
});
(async()=>{
  let fail=0, errors=0;
  for(const {name,expected,run} of cases) {
    try {
      const actual=await run(), ok=JSON.stringify(actual)===JSON.stringify(expected);
      if(!ok) fail++;
      console.log(ok?'PASS':'FAIL',name,JSON.stringify(actual),ok?'':'mong đợi '+JSON.stringify(expected));
    } catch(e) { errors++; console.error('ERROR',name,e); }
  }
  console.log({pass:cases.length-fail-errors,fail,errors});
  process.exitCode=errors?2:fail?1:0;
})();
