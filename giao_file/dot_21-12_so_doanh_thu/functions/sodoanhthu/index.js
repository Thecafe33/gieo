'use strict';
// Ghi Sổ doanh thu (S1a-HKD) lên Google Sheets — một hàm HTTP. KHÔNG nằm trong luồng bán hàng:
// chỉ manage.html gọi (lúc bấm Xác nhận ở tab Tiền mặt / Ghi bù) và trang ghi_so_doanh_thu.html.
// Không có khoá riêng nào trong mã: hàm chạy bằng tài khoản dịch vụ mặc định của Cloud Functions — chủ dự án chia sẻ
// 2 file Sổ kinh doanh (quyền Người chỉnh sửa) cho email tài khoản đó (hàm trả email khi chưa được chia sẻ).
// Kế hoạch: docs/KE_HOACH_SO_DOANH_THU_21-12.md
const { onRequest } = require('firebase-functions/v2/https');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getDatabase } = require('firebase-admin/database');
const { getAuth } = require('firebase-admin/auth');
const { GoogleAuth } = require('google-auth-library');
const C = require('./core');
const cfg = require('./cau_hinh.json');

initializeApp();
const db = getFirestore();
const rt = p => getDatabase(undefined, cfg.rtUrl).ref(p).once('value').then(s => s.val());
const gAuth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/spreadsheets'] });
const { LoiSo } = C;

async function emailMay() {
  try { const c = await gAuth.getCredentials(); return c.client_email || ''; } catch (e) { return ''; }
}
async function sheets(url, method, data) {
  const client = await gAuth.getClient();
  try { return (await client.request({ url: 'https://sheets.googleapis.com/v4/spreadsheets/' + url, method: method || 'GET', data })).data; }
  catch (e) {
    const st = e.response && e.response.status;
    if (st === 403 || st === 404) throw new LoiSo('sheet_chua_chia_se', 403, { email: await emailMay() });
    throw new LoiSo('sheet_loi', 502, { chiTiet: String((e.response && e.response.data && e.response.data.error && e.response.data.error.message) || e.message).slice(0, 300) });
  }
}

// ---- Đọc đơn một ngày ----
const ggTen = (base, id) => id === 'gg01' ? base : base + '__' + id;
async function donTC33(k, kho) {
  const p = C.phanNgay(k);
  let don = Object.values((await rt(`orders/${p.yyyy}/${p.mon}/${p.dd}`)) || {}).filter(Boolean);
  if (!don.length) {   // RT trống → orders_archive/{năm}/{tháng}/{ngày} (y như fetchOrdersByDateRange của pos.html)
    const doc = await db.collection('orders_archive').doc(p.yyyy).collection(p.mon).doc(p.dd).get();
    don = doc.exists && doc.data() && doc.data().orders ? Object.values(doc.data().orders).filter(Boolean) : [];
  }
  // Node cũ `order`: chỉ lấy bill của đúng ngày (như manage — pos cũ cộng cả node vào mọi ngày).
  if (!kho.cu) kho.cu = Object.values((await rt('order')) || {}).filter(Boolean);
  return don.concat(kho.cu.filter(o => o.createdAt && C.ngayVN(o.createdAt) === k));
}
async function donXofa(k) {
  const p = C.phanNgay(k);
  const [a, b] = await Promise.all([
    db.collection('orders_xolifa_archive').doc(`${p.mon}_${p.dd}_${p.yyyy}`).get().then(d => d.exists ? (d.data().orders || {}) : {}),
    rt(`orders_xolifa/${p.mon}/${p.dd}`)
  ]);
  return C.gopDon(a, b, p.yyyy);
}
async function donGieo(id, k) {
  const p = C.phanNgay(k);
  const [a, b] = await Promise.all([
    db.collection(ggTen('orders_gieogieo_archive', id)).doc(`${p.mon}_${p.dd}_${p.yyyy}`).get().then(d => d.exists ? (d.data().orders || {}) : {}),
    rt(`${ggTen('orders_gieogieo', id)}/${p.mon}/${p.dd}`)
  ]);
  return C.gopDon(a, b, p.yyyy);
}
async function doanhThuNgay(quan, k, kho) {
  if (quan === 'tc33') { if (!kho.menu) kho.menu = Object.values((await rt('menu')) || {}).filter(Boolean); return C.tinhTC33(await donTC33(k, kho), kho.menu); }
  if (quan === 'xofa') return C.tinhXofa(await donXofa(k));
  return C.tinhGieo(await donGieo(quan, k));
}

// ---- Ghi một tab ----
async function ghiTab(file, tab, muc) {
  const meta = await sheets(`${file}?fields=properties.locale,sheets.properties(sheetId,title)`);
  if (typeof muc === 'function') muc = muc((meta.properties || {}).locale);   // tab chung: công thức theo vùng của file
  const sh = (meta.sheets || []).find(s => s.properties.title === tab);
  if (!sh) throw new LoiSo('sheet_thieu_tab', 500, { tab });
  const v = await sheets(`${file}/values/${encodeURIComponent(`'${tab.replace(/'/g, "''")}'!B1:C`)}?valueRenderOption=UNFORMATTED_VALUE`);
  const { req, ketQua } = C.lapLenh(sh.properties.sheetId, v.values || [], muc);
  if (req.length) await sheets(`${file}:batchUpdate`, 'POST', { requests: req });
  return ketQua;
}

async function pool(list, n, fn) {
  const out = new Array(list.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (i < list.length) { const j = i++; out[j] = await fn(list[j]); } }));
  return out;
}

// quan: tc33 | xofa | gg01; tu..den (YYYY-MM-DD, tối đa cfg.toiDaNgay ngày, không quá hôm nay theo giờ VN).
// boDauKhong: bỏ các ngày 0đ ĐẦU khoảng (quán chưa mở) — chỉ trang ghi bù dùng; ngày nghỉ sau ngày bán đầu tiên vẫn ghi 0.
async function ghi({ quan, tu, den, boDauKhong }) {
  const so = cfg.so[quan];
  if (!so) throw new LoiSo('quan_khong_hop_le');
  C.kiemNgay(tu); C.kiemNgay(den || tu); den = den || tu;
  const homNay = C.ngayVN(Date.now());
  if (tu > den) throw new LoiSo('khoang_ngay_nguoc');
  if (den > homNay) throw new LoiSo('ngay_tuong_lai');
  const ngay = [];
  for (let k = tu; k <= den; k = C.congNgay(k, 1)) { ngay.push(k); if (ngay.length > cfg.toiDaNgay) throw new LoiSo('qua_nhieu_ngay'); }
  const kho = {};
  const soTien = await pool(ngay, 4, k => doanhThuNgay(quan, k, kho));
  let muc = ngay.map((k, i) => ({ ngay: k, soTien: soTien[i] }));
  const boQua = boDauKhong === true ? C.soNgayDauKhong(muc) : 0;
  if (boQua) { muc = muc.slice(boQua); ngay.splice(0, boQua); }
  if (!muc.length) return { quan, ngay: [], boQua };
  const kq = await ghiTab(so.file, so.tab, muc);
  if (so.chung) await ghiTab(cfg.chung.file, cfg.chung.tab, locale => { const ct = C.congThucChung(cfg.chung.thanhPhan, locale); return ngay.map(k => ({ ngay: k, congThuc: ct })); });
  const luc = new Date().toISOString(), batch = db.batch();
  muc.forEach((m, i) => batch.set(db.collection(cfg.trangThai).doc(quan + '_' + m.ngay), { quan, ngay: m.ngay, soTien: m.soTien, tab: so.tab, cach: kq[i] && kq[i].cach, luc, ok: true }));
  await batch.commit();
  return { quan, boQua, ngay: muc.map((m, i) => ({ ngay: m.ngay, soTien: m.soTien, cach: kq[i] && kq[i].cach, trung: kq[i] && kq[i].trung })) };
}

async function nguoiGoi(req) {
  const m = /^Bearer (.+)$/.exec(req.get('Authorization') || '');
  if (!m) throw new LoiSo('chua_dang_nhap', 401);
  let t;
  try { t = await getAuth().verifyIdToken(m[1]); } catch (e) { throw new LoiSo('phien_khong_hop_le', 401); }
  if (!cfg.quanLyEmails.includes(String(t.email || '').toLowerCase())) throw new LoiSo('khong_co_quyen', 403);
  return t;
}

// concurrency 1 + maxInstances 1: các lượt ghi xếp hàng lần lượt → hai quán xác nhận cùng lúc không chèn trùng dòng.
exports.gieoSoDoanhThu = onRequest({ region: 'asia-southeast1', cors: true, maxInstances: 1, concurrency: 1, cpu: 1, timeoutSeconds: 300, memory: '512MiB' }, async (req, res) => {
  try {
    if (req.method !== 'POST') throw new LoiSo('chi_nhan_post', 405);
    await nguoiGoi(req);
    const b = (req.body && typeof req.body === 'object') ? req.body : {};
    let kq;
    if (b.viec === 'ghi') kq = await ghi(b);
    else if (b.viec === 'email') kq = { email: await emailMay() };
    else throw new LoiSo('viec_khong_hop_le');
    res.json(Object.assign({ ok: true }, kq));
  } catch (e) {
    if (e instanceof LoiSo) {
      if (e.ma === 'sheet_loi') console.error('[gieoSoDoanhThu]', e.chiTiet);
      res.status(e.http).json(Object.assign({ ok: false, loi: e.ma }, e.chiTiet || {})); return;
    }
    console.error('[gieoSoDoanhThu]', e);
    res.status(500).json({ ok: false, loi: 'loi_may_chu' });
  }
});
