// Firebase mẫu chạy ngay trong trang (Realtime Database + Firestore, đúng phần API mà engine3 và lớp nối dùng).
// CHỈ dùng cho bản bấm thử một file (dong_goi.js). Không mạng, không cấu hình thật. Dữ liệu nằm trong máy người thử.
// Luật RT lấy nguyên từ tools/loi_ghi/rules_thu.json (window.MAU_LUAT) — ghi trái luật bị từ chối như máy chủ.
(function (root) {
  'use strict';
  const KHOA = 'gieo_ban_mau_v1';
  const chep = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  // Android mở tệp tải về qua content:// thì Chrome có thể cấm bộ nhớ trang. Khi đó giữ trong window.name:
  // còn nguyên qua các lần tải lại của cùng thẻ, mất khi đóng thẻ.
  let ls, giuTen = () => {};
  try { ls = root.localStorage; ls.setItem('_mau', '1'); ls.removeItem('_mau'); }
  catch (e) {
    const DAU_TEN = 'gieo_ban_mau:';
    let m; try { m = new Map(JSON.parse(root.name.startsWith(DAU_TEN) ? root.name.slice(DAU_TEN.length) : '[]')); } catch (e2) { m = new Map(); }
    giuTen = () => { root.name = DAU_TEN + JSON.stringify([...m]); };
    let h = 0; const hen = () => { if (!h) h = setTimeout(() => { h = 0; giuTen(); }, 0); };   // thứ app tự nhớ trên máy (phí sàn, tem chưa in…) cũng phải còn sau khi tải lại
    ls = { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); hen(); }, removeItem: k => { m.delete(k); hen(); }, clear: () => { m.clear(); hen(); }, key: i => [...m.keys()][i] ?? null, get length() { return m.size; } };
    Object.defineProperty(root, 'localStorage', { value: ls, configurable: true });
    root.MAU_TAM = true;
  }

  let S = null;
  try { S = JSON.parse(ls.getItem(KHOA)); } catch (e) {}
  if (!S || S.ban !== root.MAU_BAN) S = { ban: root.MAU_BAN, rt: {}, fs: {}, hop: {}, lech: 0, moi: true };

  // ── Đồng hồ: «sang sáng mai» dời giờ của cả trang và khung Kho ──
  const doiGio = w => {
    if (!S.lech) return;
    const D = w.Date;
    class Gio extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + S.lech); } static now() { return D.now() + S.lech; } }
    w.Date = Gio;
  };
  doiGio(root);

  let henLuu = null, xoa = false;
  const luuNgay = () => { clearTimeout(henLuu); henLuu = null; if (xoa) return; try { ls.setItem(KHOA, JSON.stringify(S)); giuTen(); } catch (e) { console.warn('[mẫu] không lưu được', e); } };
  const luu = () => { if (!henLuu) henLuu = setTimeout(luuNgay, root.MAU_TAM ? 0 : 250); };   // window.name ghi lúc rời trang có khi không giữ được → lưu ngay
  root.addEventListener('pagehide', luuNgay);

  // ═════════ Realtime Database ═════════  (cây bất biến: ghi là dựng đường mới, nhánh không đổi giữ nguyên tham chiếu)
  const manh = p => String(p || '').split('/').filter(Boolean);
  const lay = (cay, ks) => { let o = cay; for (const k of ks) { if (o == null || typeof o !== 'object') return undefined; o = o[k]; } return o; };
  const sach = v => {                                    // null / nhánh rỗng = không có, như máy chủ
    if (v === null || v === undefined) return undefined;
    if (typeof v !== 'object') return v;
    const o = {}; let co = false;
    for (const k of Object.keys(v)) { const x = sach(v[k]); if (x !== undefined) { o[k] = x; co = true; } }
    return co ? o : undefined;
  };
  const dat = (cay, ks, v) => {
    if (!ks.length) return v === undefined ? {} : v;
    const goc = cay && typeof cay === 'object' ? cay : {}, [k, ...con] = ks;
    const x = con.length ? dat(goc[k], con, v) : v, o = { ...goc };
    if (x === undefined || (typeof x === 'object' && !Object.keys(x).length)) delete o[k]; else o[k] = x;
    return o;
  };
  const soat = (v, p) => {
    if (v === undefined) throw new Error('RTDB: giá trị undefined tại ' + p);
    if (typeof v === 'number' && !Number.isFinite(v)) throw new Error('RTDB: số không hợp lệ tại ' + p);
    if (v && typeof v === 'object') for (const k of Object.keys(v)) { if (k !== '.sv' && /[.#$\[\]\/]/.test(k)) throw new Error('RTDB: khoá không hợp lệ «' + k + '» tại ' + p); soat(v[k], p + '/' + k); }
  };
  const giaiSv = (v, cu) => {
    if (!v || typeof v !== 'object') return v;
    if ('.sv' in v) return v['.sv'] === 'timestamp' ? root.Date.now() : (Number(cu) || 0) + v['.sv'].increment;
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, giaiSv(x, cu && typeof cu === 'object' ? cu[k] : undefined)]));
  };

  // Luật: biểu thức của Firebase đọc được như JavaScript.
  Object.defineProperty(String.prototype, 'matches', { value(re) { return re.test(this); }, enumerable: false, configurable: true });
  const nut = (cay, ks) => {
    const v = () => lay(cay, ks);
    return { val: () => { const x = v(); return x === undefined ? null : x; }, exists: () => v() !== undefined, child: p => nut(cay, ks.concat(manh(p))), parent: () => nut(cay, ks.slice(0, -1)),
      hasChild: k => lay(cay, ks.concat(manh(k))) !== undefined, hasChildren: ds => { const x = v(); return ds ? ds.every(k => x && typeof x === 'object' && x[k] !== undefined) : !!x && typeof x === 'object'; },
      isNumber: () => typeof v() === 'number', isString: () => typeof v() === 'string', isBoolean: () => typeof v() === 'boolean' };
  };
  const hamLuat = new Map();
  function hop(bt, ten, gt, cu, moi, ks) {
    if (bt === false || bt === 'false') return false;
    if (bt === true || bt === 'true') return true;
    const kh = bt + '|' + ten.join();
    if (!hamLuat.has(kh)) hamLuat.set(kh, new Function('data', 'newData', 'auth', 'now', ...ten, 'return (' + bt + ')'));
    try { return !!hamLuat.get(kh)(nut(cu, ks), nut(moi, ks), { uid: 'mau' }, root.Date.now(), ...gt); } catch (e) { return false; }
  }
  function kiemLuat(cu, moi, duong) {
    const xuong = (luat, ks, i, ten, gt) => {
      if (!luat || lay(moi, ks) === undefined) return true;                     // xoá thì không xét .validate
      if ('.validate' in luat && !hop(luat['.validate'], ten, gt, cu, moi, ks)) return false;
      const di = k => {
        if (luat[k] && k[0] !== '$') return xuong(luat[k], ks.concat(k), i + 1, ten, gt);
        const b = Object.keys(luat).find(x => x[0] === '$');
        return b ? xuong(luat[b], ks.concat(k), i + 1, ten.concat(b), gt.concat(k)) : true;
      };
      if (i < duong.length) return di(duong[i]);
      const v = lay(moi, ks);
      return !v || typeof v !== 'object' || Object.keys(v).every(di);
    };
    return xuong((root.MAU_LUAT || {}).rules, [], 0, [], []);
  }

  // Máy chủ trả mảng khi khoá là số nguyên và hơn nửa chỗ có giá trị.
  const ra = v => {
    if (!v || typeof v !== 'object') return v === undefined ? null : v;
    const k = Object.keys(v), so = k.every(x => /^(0|[1-9]\d*)$/.test(x)), dai = so ? Math.max(...k.map(Number)) + 1 : 0;
    if (so && k.length && dai < 2 * k.length) return Array.from({ length: dai }, (_, i) => (v[i] === undefined ? null : ra(v[i])));
    return Object.fromEntries(k.map(x => [x, ra(v[x])]));
  };
  const ngheRt = new Set();
  const THUOC = { '.info/connected': true, '.info/serverTimeOffset': 0 };
  const anh = (ks, v, q) => ({
    key: ks[ks.length - 1] ?? null, ref: null, val: () => ra(v), exists: () => v !== undefined, toJSON: () => ra(v),
    child: p => anh(ks.concat(manh(p)), lay(v, manh(p))), hasChild: p => lay(v, manh(p)) !== undefined, hasChildren: () => !!v && typeof v === 'object', numChildren: () => (v && typeof v === 'object' ? Object.keys(v).length : 0),
    forEach: f => { if (v && typeof v === 'object') for (const k of (q ? q(v) : Object.keys(v).sort())) if (f(anh(ks.concat(k), v[k])) === true) return true; return false; }
  });
  const goiNghe = (n, dau) => {
    const v = n.info ? THUOC[n.p] : n.loc(lay(S.rt, n.ks));
    if (!dau && v === n.cu) return;
    const cu = n.cu; n.cu = v;
    const goi = (k, x) => { try { n.f(k === null ? anh(n.ks, v, n.xep) : anh(n.ks.concat(k), x)); } catch (e) { setTimeout(() => { throw e; }); } };
    if (n.ev === 'value') return goi(null);
    const a = (dau ? {} : cu) || {}, b = v || {};
    if (n.ev === 'child_added') Object.keys(b).sort().forEach(k => { if (a[k] === undefined) goi(k, b[k]); });
    if (n.ev === 'child_changed') Object.keys(b).forEach(k => { if (a[k] !== undefined && a[k] !== b[k]) goi(k, b[k]); });
    if (n.ev === 'child_removed') Object.keys(a).forEach(k => { if (b[k] === undefined) goi(k, a[k]); });
  };
  const xongViec = v => new Promise(ok => setTimeout(() => ok(v), 4));
  function ghiRt(cap) {                                   // cap = [[mảnh đường, giá trị]] — cùng vào hoặc cùng không
    const cu = S.rt; let moi = cu;
    for (const [ks, v] of cap) { soat(v, ks.join('/')); moi = dat(moi, ks, sach(giaiSv(v, lay(cu, ks)))); }
    for (const [ks] of cap) if (!kiemLuat(cu, moi, ks)) { const e = new Error('PERMISSION_DENIED: Permission denied'); e.code = 'PERMISSION_DENIED'; return xongViec().then(() => { throw e; }); }
    S.rt = moi; luu();
    [...ngheRt].forEach(n => { if (n.san && ngheRt.has(n) && !n.info) goiNghe(n); });
    return xongViec();
  }
  let sttKhoa = 0;
  const khoaMoi = () => { const c = '-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz'; let t = root.Date.now(), s = ''; for (let i = 0; i < 8; i++) { s = c[t % 64] + s; t = Math.floor(t / 64); } let n = ++sttKhoa, d = ''; for (let i = 0; i < 4; i++) { d = c[n % 64] + d; n = Math.floor(n / 64); } return s + d + Array.from({ length: 8 }, () => c[Math.floor(Math.random() * 64)]).join(''); };
  function truyVan(ks, L) {
    const gtk = (k, x) => L.theo === 'khoa' || !L.theo ? k : L.theo === 'gt' ? x : lay(x, manh(L.theo)) ?? null;
    const ss = (a, b) => (a === b ? 0 : a === null ? -1 : b === null ? 1 : typeof a === typeof b ? (a < b ? -1 : 1) : typeof a === 'number' ? -1 : 1);
    const xep = v => Object.keys(v).sort((a, b) => ss(gtk(a, v[a]), gtk(b, v[b])) || ss(a, b));
    const co = L.theo || 'tu' in L || 'den' in L || L.dau || L.cuoi;
    const loc = v => {
      if (!co || !v || typeof v !== 'object') return v;
      let ds = xep(v).filter(k => { const x = gtk(k, v[k]); return !('tu' in L && ss(x, L.tu) < 0) && !('den' in L && ss(x, L.den) > 0); });
      if (L.dau) ds = ds.slice(0, L.dau); if (L.cuoi) ds = ds.slice(-L.cuoi);
      return ds.length ? Object.fromEntries(ds.map(k => [k, v[k]])) : undefined;
    };
    const p = ks.join('/'), info = ks[0] === '.info', doc = () => anh(ks, info ? THUOC[p] : loc(lay(S.rt, ks)), xep), them = o => truyVan(ks, { ...L, ...o });
    const r = {
      key: ks[ks.length - 1] ?? null, toString: () => 'https://mau/' + p,
      once: (ev, f) => xongViec().then(() => { const s = doc(); if (typeof f === 'function') f(s); return s; }), get: () => xongViec().then(doc),
      on: (ev, f) => { const n = { ks, p, ev, f, loc, xep, info, san: false }; ngheRt.add(n); setTimeout(() => { if (ngheRt.has(n)) { n.san = true; goiNghe(n, true); } }, 0); return f; },
      off: (ev, f) => { [...ngheRt].forEach(n => { if (n.p === p && (!ev || n.ev === ev) && (!f || n.f === f)) ngheRt.delete(n); }); },
      orderByChild: c => them({ theo: c }), orderByKey: () => them({ theo: 'khoa' }), orderByValue: () => them({ theo: 'gt' }), startAt: v => them({ tu: v }), endAt: v => them({ den: v }), equalTo: v => them({ tu: v, den: v }),
      limitToFirst: n => them({ dau: n }), limitToLast: n => them({ cuoi: n })
    };
    r.ref = r;
    return r;
  }
  function nhanh(ks) {
    const r = truyVan(ks, {});
    Object.defineProperty(r, 'parent', { get: () => (ks.length ? nhanh(ks.slice(0, -1)) : null) });
    Object.defineProperty(r, 'root', { get: () => nhanh([]) });
    return Object.assign(r, {
      child: p => nhanh(ks.concat(manh(p))), set: v => ghiRt([[ks, v]]), remove: () => ghiRt([[ks, null]]),
      update: o => ghiRt(Object.entries(o).map(([k, v]) => [ks.concat(manh(k)), v])),
      push: v => { const c = nhanh(ks.concat(khoaMoi())); if (v !== undefined) { const x = c.set(v); c.then = (a, b) => x.then(() => { delete c.then; return c; }).then(a, b); } return c; },
      onDisconnect: () => ({ set: async () => {}, update: async () => {}, remove: async () => {}, cancel: async () => {} }),
      transaction: async (f, xong) => {
        try {
          const v = lay(S.rt, ks), kq = f(ra(v));
          if (kq === undefined) { const s = anh(ks, v); await xongViec(); if (xong) xong(null, false, s); return { committed: false, snapshot: s }; }
          await ghiRt([[ks, kq]]); const s = anh(ks, lay(S.rt, ks)); if (xong) xong(null, true, s); return { committed: true, snapshot: s };
        } catch (e) { if (xong) xong(e, false, null); throw e; }
      }
    });
  }

  // ═════════ Firestore ═════════  S.fs[bảng][mã] = dữ liệu (không sửa tại chỗ)
  const DAU = '__mau_fv';
  const FieldValue = { delete: () => ({ [DAU]: 'xoa' }), increment: n => ({ [DAU]: 'cong', n }), arrayUnion: (...a) => ({ [DAU]: 'gop', a: chep(a) }), arrayRemove: (...a) => ({ [DAU]: 'bot', a: chep(a) }), serverTimestamp: () => ({ [DAU]: 'gio' }) };
  const giong = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
  const laMap = v => !!v && typeof v === 'object' && !Array.isArray(v) && typeof v.toISOString !== 'function' && !(DAU in v);
  const tri = (v, cu, duong) => {                         // giá trị sau khi áp dấu FieldValue
    if (v === undefined) throw new Error('Firestore: giá trị undefined tại ' + duong);
    if (v && typeof v === 'object') {
      if (typeof v.toISOString === 'function') return v.toISOString();
      if (Array.isArray(v)) return v.map((x, i) => tri(x, undefined, duong + '.' + i));
      if (v[DAU] === 'xoa') return undefined;
      if (v[DAU] === 'cong') return (typeof cu === 'number' ? cu : 0) + v.n;
      if (v[DAU] === 'gop') { const r = Array.isArray(cu) ? cu.slice() : []; v.a.forEach(x => { if (!r.some(y => giong(y, x))) r.push(x); }); return r; }
      if (v[DAU] === 'bot') return (Array.isArray(cu) ? cu : []).filter(y => !v.a.some(x => giong(x, y)));
      if (v[DAU] === 'gio') return new root.Date().toISOString();
      const o = {}; for (const [k, x] of Object.entries(v)) { const y = tri(x, undefined, duong + '.' + k); if (y !== undefined) o[k] = y; } return o;
    }
    return v;
  };
  const gop = (cu, v, duong) => {
    const o = { ...(cu || {}) };
    for (const [k, x] of Object.entries(v)) { const y = laMap(x) && Object.keys(x).length ? gop(laMap(o[k]) ? o[k] : {}, x, duong + '.' + k) : tri(x, o[k], duong + '.' + k); if (y === undefined) delete o[k]; else o[k] = y; }
    return o;
  };
  const datTruong = (o, ks, v, duong) => { const [k, ...con] = ks, r = { ...(laMap(o) ? o : {}) }; const y = con.length ? datTruong(r[k], con, v, duong) : tri(v, r[k], duong); if (y === undefined) delete r[k]; else r[k] = y; return r; };
  const cu = (c, id) => (S.fs[c] || {})[id];
  const loiFs = (code, m) => Object.assign(new Error(m), { code, name: 'FirebaseError' });
  const LENH = {
    set: (c, id, v, o) => (o && (o.merge || o.mergeFields) ? gop(cu(c, id), v, c + '/' + id) : tri(v, undefined, c + '/' + id)),
    update: (c, id, v) => { let d = cu(c, id); if (d === undefined) throw loiFs('not-found', 'No document to update: ' + c + '/' + id); for (const [k, x] of Object.entries(v)) d = datTruong(d, k.split('.'), x, c + '/' + id + '.' + k); return d; },
    delete: () => undefined
  };
  const ngheFs = new Set(); let henFs = false;
  function ghiFs(ds) {                                    // cả lô cùng vào: tính hết trên bản nháp rồi mới gán
    const truoc = S.fs; S.fs = { ...truoc };
    try {
      for (const [lenh, c, id, v, o] of ds) { const d = LENH[lenh](c, id, v, o), b = { ...(S.fs[c] || {}) }; if (d === undefined) delete b[id]; else b[id] = d; S.fs[c] = b; }
    } catch (e) { S.fs = truoc; throw e; }
    luu();
    if (!henFs) { henFs = true; Promise.resolve().then(() => { henFs = false; [...ngheFs].forEach(n => ngheFs.has(n) && n.xet()); }); }
  }
  const ghiCho = ds => { try { ghiFs(ds); } catch (e) { return Promise.reject(e); } return xongViec(); };
  const META = { fromCache: false, hasPendingWrites: false };
  const truong = (d, f) => String(f).split('.').reduce((o, k) => (o == null ? undefined : o[k]), d);
  const anhDoc = (c, id, d) => ({ id, exists: d !== undefined, metadata: META, get ref() { return taiLieu(c, id); }, data: () => chep(d), get: f => (d === undefined ? undefined : chep(truong(d, f))) });
  const thu = v => (v === null ? 0 : typeof v === 'boolean' ? 1 : typeof v === 'number' ? 2 : typeof v === 'string' ? 4 : 6);
  const soSanh = (a, b) => (thu(a) - thu(b)) || (a < b ? -1 : a > b ? 1 : 0);
  const PHEP = {
    '==': (a, b) => giong(a, b), '!=': (a, b) => a !== null && !giong(a, b), in: (a, b) => b.some(x => giong(a, x)), 'not-in': (a, b) => a !== null && !b.some(x => giong(a, x)),
    'array-contains': (a, b) => Array.isArray(a) && a.some(x => giong(x, b)), 'array-contains-any': (a, b) => Array.isArray(a) && a.some(x => b.some(y => giong(x, y))),
    '<': (a, b) => thu(a) === thu(b) && a < b, '<=': (a, b) => thu(a) === thu(b) && a <= b, '>': (a, b) => thu(a) === thu(b) && a > b, '>=': (a, b) => thu(a) === thu(b) && a >= b
  };
  const MA_DOC = '__name__';
  const nghe = (chay, khac) => (...a) => {
    if (a[0] && typeof a[0] === 'object' && !a[0].next && typeof a[0] !== 'function') a.shift();
    const f = typeof a[0] === 'function' ? a[0] : a[0].next.bind(a[0]);
    let truoc = null;
    const n = { xet: () => { if (!n.san) return; const s = chay(truoc); if (truoc && !khac(truoc, s)) return; truoc = s; try { f(s.anh); } catch (e) { setTimeout(() => { throw e; }); } } };
    ngheFs.add(n); setTimeout(() => { n.san = true; if (ngheFs.has(n)) n.xet(); }, 0);
    return () => { ngheFs.delete(n); };
  };
  function taiLieu(c, id) {
    const r = {
      id, path: c + '/' + id, _c: c, get parent() { return bang(c); }, collection: s => bang(c + '/' + id + '/' + s), isEqual: x => !!x && x.path === c + '/' + id,
      get: () => xongViec().then(() => anhDoc(c, id, cu(c, id))),
      set: (v, o) => ghiCho([['set', c, id, v, o]]), delete: () => ghiCho([['delete', c, id]]),
      update: (v, ...rest) => ghiCho([['update', c, id, typeof v === 'string' ? { [v]: rest[0] } : v]]),
      onSnapshot: nghe(() => { const d = cu(c, id); return { d, anh: anhDoc(c, id, d) }; }, (a, b) => a.d !== b.d)
    };
    return r;
  }
  function hoi(c, q) {
    const them = o => hoi(c, { ...q, ...o }), ten = f => (typeof f === 'object' ? MA_DOC : f), gtri = (id, d, f) => (f === MA_DOC ? id : truong(d, f));
    const tim = () => {
      const b = S.fs[c] || {}; let ds = Object.keys(b);
      for (const [f, op, v] of q.loc) ds = ds.filter(id => { const x = gtri(id, b[id], f); return x !== undefined && PHEP[op](x, v); });
      const xep = q.xep.length ? q.xep : (q.loc.filter(l => /[<>]/.test(l[1])).slice(0, 1).map(l => [l[0], 'asc']));
      xep.forEach(([f]) => { ds = ds.filter(id => gtri(id, b[id], f) !== undefined); });
      const theo = (x, y) => { for (const [i, [, dir]] of xep.entries()) { const r = soSanh(x[i], y[i]); if (r) return dir === 'desc' ? -r : r; } return 0; };
      const cotDoc = id => xep.map(([f]) => gtri(id, b[id], f));
      const huong = xep.length && xep[xep.length - 1][1] === 'desc' ? -1 : 1;
      ds.sort((m, n) => theo(cotDoc(m), cotDoc(n)) || (m < n ? -huong : huong));
      for (const [k, moc] of q.moc) {
        const laAnh = moc.length === 1 && moc[0] && typeof moc[0] === 'object' && 'exists' in moc[0], cot = laAnh ? xep.map(([f]) => gtri(moc[0].id, moc[0].data(), f)) : moc;
        const vt = id => theo(cotDoc(id).slice(0, laAnh ? undefined : cot.length), cot) || (laAnh ? (id === moc[0].id ? 0 : id < moc[0].id ? -huong : huong) : 0);
        ds = ds.filter(id => { const r = vt(id); return k === 'sau' ? r > 0 : k === 'tu' ? r >= 0 : k === 'den' ? r <= 0 : r < 0; });
      }
      if (q.dau) ds = ds.slice(0, q.dau); if (q.cuoi) ds = ds.slice(-q.cuoi);
      return ds.map(id => [id, b[id]]);
    };
    const anhHoi = (ds, truoc) => {
      const docs = ds.map(([id, d]) => anhDoc(c, id, d));
      return { docs, size: docs.length, empty: !docs.length, metadata: META, forEach: f => docs.forEach(d => f(d)), docChanges: () => {
        const a = new Map((truoc || []).map(x => x)), b = new Map(ds);
        return [...[...a].filter(([id]) => !b.has(id)).map(([id, d]) => ({ type: 'removed', doc: anhDoc(c, id, d) })), ...ds.filter(([id, d]) => a.get(id) !== d).map(([id, d]) => ({ type: a.has(id) ? 'modified' : 'added', doc: anhDoc(c, id, d) }))];
      } };
    };
    return {
      where: (f, op, v) => them({ loc: q.loc.concat([[ten(f), op, chep(v)]]) }), orderBy: (f, dir) => them({ xep: q.xep.concat([[ten(f), dir || 'asc']]) }), limit: n => them({ dau: n }), limitToLast: n => them({ cuoi: n }),
      startAfter: (...a) => them({ moc: q.moc.concat([['sau', a]]) }), startAt: (...a) => them({ moc: q.moc.concat([['tu', a]]) }), endAt: (...a) => them({ moc: q.moc.concat([['den', a]]) }), endBefore: (...a) => them({ moc: q.moc.concat([['truoc', a]]) }),
      get: () => xongViec().then(() => anhHoi(tim())), count: () => ({ get: () => xongViec().then(() => ({ data: () => ({ count: tim().length }) })) }),
      onSnapshot: nghe(truoc => { const ds = tim(); return { ds, anh: anhHoi(ds, truoc && truoc.ds) }; }, (a, b) => a.ds.length !== b.ds.length || a.ds.some((x, i) => x[0] !== b.ds[i][0] || x[1] !== b.ds[i][1]))
    };
  }
  const maMoi = () => Array.from({ length: 20 }, () => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 62)]).join('');
  function bang(c) {
    const ks = manh(c);
    return Object.assign(hoi(c, { loc: [], xep: [], moc: [] }), { id: ks[ks.length - 1], path: c, get parent() { return ks.length > 1 ? taiLieu(ks.slice(0, -2).join('/'), ks[ks.length - 2]) : null; },
      doc: id => taiLieu(c, id == null ? maMoi() : String(id)), add: v => { const id = maMoi(); return ghiCho([['set', c, id, v]]).then(() => taiLieu(c, id)); } });
  }
  const gomLenh = ds => { const b = { set: (r, v, o) => { ds.push(['set', r._c, r.id, v, o]); return b; }, update: (r, v, ...x) => { ds.push(['update', r._c, r.id, typeof v === 'string' ? { [v]: x[0] } : v]); return b; }, delete: r => { ds.push(['delete', r._c, r.id]); return b; } }; return b; };
  const khoFs = () => ({
    collection: c => bang(manh(c).join('/')), doc: p => { const ks = manh(p); return taiLieu(ks.slice(0, -1).join('/'), ks[ks.length - 1]); },
    batch: () => { const ds = []; return Object.assign(gomLenh(ds), { commit: () => ghiCho(ds) }); },
    runTransaction: async f => {
      for (let lan = 0; lan < 8; lan++) {
        const ds = [], doc = new Map(), t = gomLenh(ds);
        t.get = async r => { if (ds.length) throw new Error('Firestore transactions require all reads to be executed before all writes.'); await xongViec(); const d = cu(r._c, r.id); doc.set(r.path, [r._c, r.id, d]); return anhDoc(r._c, r.id, d); };
        const kq = await f(t);
        if ([...doc.values()].some(([c, id, d]) => cu(c, id) !== d)) continue;      // có người ghi chen → chạy lại như máy chủ
        ghiFs(ds); await xongViec(); return kq;
      }
      throw loiFs('aborted', 'transaction: quá nhiều xung đột');
    },
    settings: () => {}, enablePersistence: async () => {}, waitForPendingWrites: async () => {}, useEmulator: () => {}
  });
  const khoRt = () => ({ ref: p => nhanh(manh(p)), refFromURL: u => nhanh(manh(String(u).replace(/^https?:\/\/[^/]+/, ''))), goOnline: () => {}, goOffline: () => {}, useEmulator: () => {} });

  const ServerValue = { TIMESTAMP: { '.sv': 'timestamp' }, increment: n => ({ '.sv': { increment: n } }) };
  const app = () => { const d = khoRt(), f = khoFs(); return { database: () => d, firestore: () => f, delete: async () => {} }; };   // mỗi «app» một vỏ riêng (GieoData bọc riêng), chung dữ liệu
  let chinh = null; const mac = () => chinh || (chinh = app());
  const firebase = { SDK_VERSION: 'mau', apps: [], initializeApp: () => { const a = app(); firebase.apps.push(a); return a; },
    database: Object.assign(() => mac().database(), { ServerValue }), firestore: Object.assign(() => mac().firestore(), { FieldValue, FieldPath: { documentId: () => ({ [MA_DOC]: true }) } }) };

  // Có khung xem trước không cho trang tự nạp lại → báo rõ thay vì đứng im.
  const taiLai = () => { root.location.reload(); setTimeout(() => root.alert('Nơi đang mở tệp không cho nạp lại trang. Hãy mở tệp bằng Chrome.'), 3000); };
  root.FB_MAU = {
    firebase, doiGio, moi: S.moi === true,
    gieo: (rt, fs) => { S.rt = sach(chep(rt)) || {}; S.fs = chep(fs); S.moi = false; luuNgay(); },
    lamLai: () => { xoa = true; clearTimeout(henLuu); const n = []; for (let i = 0; i < ls.length; i++) n.push(ls.key(i)); n.forEach(k => ls.removeItem(k)); giuTen(); taiLai(); },
    // Nạp bộ dữ liệu khác: bỏ hết dữ liệu thử đang có (giữ app đang chọn), để tệp lại cho lần mở sau dựng.
    thayTep: chu => { xoa = true; clearTimeout(henLuu); const n = []; for (let i = 0; i < ls.length; i++) n.push(ls.key(i)); n.filter(k => k !== 'gieo_mau_app').forEach(k => ls.removeItem(k)); ls.setItem('gieo_mau_tep', chu); giuTen(); taiLai(); },
    toiGio: ms => { S.lech += ms - root.Date.now(); luuNgay(); taiLai(); },
    // Hộp chờ của lõi bán: thay IndexedDB để cùng sống, cùng xoá với dữ liệu mẫu.
    hopCho: { put: async e => { S.hop = { ...S.hop, [e.id]: chep(e) }; luu(); }, del: async id => { const h = { ...S.hop }; delete h[id]; S.hop = h; luu(); }, all: async () => Object.values(S.hop).map(chep) },
    sang: app => { ls.setItem('gieo_mau_app', app); luuNgay(); taiLai(); },   // bản gộp quầy + Quản lý (chon_app.html)
    xem: () => S
  };
  root.firebase = firebase;
})(window);
