// Lõi ghi khi bán — BẢN THỬ cho bước 4.2 (Posgieo 2.0/KE_HOACH_TAC_VU_NEN_CHOT.md). Chưa dùng trong app.
// Một lượt RT.update: bill + increment(−lượng) trên từng tem. Luật (rules_thu.json) từ chối TRỌN lượt khi:
// bill đã có · tem đã đóng / đang chờ huỷ · trừ xuống âm mà không khai là ghi nợ (máy khác vừa trừ trước).
(function (g) {
  const EPS = 1e-9, r2 = x => Math.round(x * 100) / 100;
  let db, cache = {}, dangNghe = {};
  const dem = { lanGui: 0, biTuChoi: 0, daCo: 0, trungMa: 0, chuaTru: 0 };

  // Chép đúng _ueComputeAllocation của unit_engine.v22.js (FIFO B3, nợ dồn tem mở gần nhất B4)
  function chia(openUnits, can) {
    const units = [...openUnits].sort((a, b) => (a.openedAt || 0) - (b.openedAt || 0));
    const alloc = [], moi = {};
    if (!units.length || !(can > 0)) return { alloc, moi };
    let left = can;
    for (const u of units) {
      if (left <= EPS) break;
      const avail = moi[u.id] ?? u.unitBase;
      if (avail <= EPS) continue;
      const take = Math.min(avail, left);
      moi[u.id] = avail - take; alloc.push({ id: u.id, q: take }); left -= take;
    }
    if (left > EPS) {
      const last = units[units.length - 1];
      moi[last.id] = (moi[last.id] ?? last.unitBase) - left;
      const e = alloc.find(a => a.id === last.id);
      if (e) e.q += left; else alloc.push({ id: last.id, q: left });
    }
    return { alloc, moi };
  }

  const nghe = mon => dangNghe[mon] || (dangNghe[mon] = new Promise(res => {
    db.ref('active_units_gieogieo/' + mon).on('value', s => { cache[mon] = s.val() || {}; res(); });
  }));

  // Hộp chờ: IndexedDB ghi «strict» (xuống đĩa rồi mới báo xong). localStorage chỉ để đối chứng — bước thử cho thấy mất bill khi app bị tắt ngang.
  const hop = {
    loai: 'idb',
    async db() {
      return this._db || (this._db = await new Promise((ok, loi) => {
        const q = indexedDB.open('gieo_hop_cho', 1);
        q.onupgradeneeded = () => q.result.createObjectStore('bill', { keyPath: 'id' });
        q.onsuccess = () => ok(q.result); q.onerror = () => loi(q.error);
      }));
    },
    async tx(mode, fn) {
      const d = await this.db();
      return new Promise((ok, loi) => {
        const t = d.transaction('bill', mode, { durability: 'strict' }), s = t.objectStore('bill'), q = fn(s);
        t.oncomplete = () => ok(q && q.result); t.onerror = () => loi(t.error);
      });
    },
    async luu(b) {
      if (this.loai === 'idb') return this.tx('readwrite', s => s.put(b));
      localStorage.setItem('cho_' + b.id, JSON.stringify(b));
    },
    async xoa(id) {
      if (this.loai === 'idb') return this.tx('readwrite', s => s.delete(id));
      localStorage.removeItem('cho_' + id);
    },
    async tatCa() {
      if (this.loai === 'idb') return this.tx('readonly', s => s.getAll());
      return Object.keys(localStorage).filter(k => k.startsWith('cho_')).map(k => JSON.parse(localStorage.getItem(k)));
    }
  };

  function taoLuot(b, chiTru) {
    const up = {}, truKho = {}, thieuTem = {};
    for (const [mon, can] of Object.entries(chiTru ? {} : b.can)) {
      const map = cache[mon] || {};
      const units = Object.keys(map).filter(k => k !== '__prepLock' && !map[k].discardPending).map(id => ({ id, ...map[id] }));
      const { alloc, moi } = chia(units, can);
      if (!alloc.length) { thieuTem[mon] = can; continue; }          // không có tem mở → Sổ lệch
      for (const a of alloc) {
        const p = 'active_units_gieogieo/' + mon + '/' + a.id + '/', q = r2(a.q);
        up[p + 'unitBase'] = firebase.database.ServerValue.increment(-q);
        if (moi[a.id] < -EPS) up[p + 'noOk'] = b.gui;                   // khai «lượt này cố ý ghi nợ»
        if (map[a.id].chgBase !== undefined) up[p + 'chg/' + b.gui] = { t: firebase.database.ServerValue.TIMESTAMP, d: -q }; // lô BTP
        (truKho[mon] = truKho[mon] || {})[a.id] = q;
      }
    }
    up[b.path] = { gui: b.gui, luc: b.luc, tong: b.tong, trangThai: 'xong', truKho,
      ...(Object.keys(thieuTem).length ? { thieuTem } : {}), ...(chiTru ? { chuaTru: true, can: b.can } : {}) };
    return up;
  }

  const dangGui = {};
  function day(b) {                       // gửi 1 bill trong hộp chờ cho tới khi máy chủ có nó
    return dangGui[b.id] || (dangGui[b.id] = (async () => {
      await Promise.all(Object.keys(b.can).map(nghe));
      for (let lan = 0, trung = 1; ; lan++) {
        dem.lanGui++;
        try {
          if (lan >= 8) dem.chuaTru++;
          await db.ref().update(taoLuot(b, lan >= 8));
          break;
        } catch (e) {
          if (!/PERMISSION_DENIED/i.test(e.code || e.message)) throw e;
          dem.biTuChoi++;
          const co = (await db.ref(b.path).get()).val();
          if (co && co.gui === b.gui) { dem.daCo++; break; }                  // lượt trước đã vào, chỉ mất hồi đáp
          if (co) { dem.trungMa++; b.path = b.path.replace(/(~\d+)?$/, '~' + (++trung)); await hop.luu(b); lan--; continue; }   // bill KHÁC trùng mã
          await new Promise(r => setTimeout(r, Math.random() * 40 * lan));
          for (const mon of Object.keys(b.can)) cache[mon] = (await db.ref('active_units_gieogieo/' + mon).get()).val() || {};
        }
      }
      await hop.xoa(b.id); delete dangGui[b.id];
    })());
  }

  g.LoiGhi = {
    chia, nghe, dem, hop,
    init(d) { db = d; },
    async ban(id, can, tong) {            // trả về khi đã nằm chắc trong hộp chờ; .xong là khi máy chủ nhận
      const b = { id, gui: crypto.randomUUID(), can, tong: tong || 0, luc: Date.now(), path: 'orders_gieogieo/2026/12/22/' + id };
      await hop.luu(b);
      return { xong: day(b) };
    },
    async dayHopCho() { const ds = await hop.tatCa(); await Promise.all(ds.map(day)); return ds.length; }
  };
})(window);
