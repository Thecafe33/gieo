// Gắn lớp nối vào màn bán của vỏ POS: BỌC các hàm sẵn có, không đổi giao diện, không đổi luồng.
// Không có ?kho=emu thì file này không làm gì — vỏ chạy dữ liệu giả như cũ.
(function () {
  'use strict';
  const q = new URLSearchParams(location.search), N = window.NoiKho;
  if (!N || q.get('kho') !== 'emu') return;
  const bao = m => toast(esc(String(m)));
  N.thongBao = bao;
  const nguoi = () => (typeof CA !== 'undefined' && CA.giuKet) || '';

  // Bán: taoDon() là chỗ duy nhất vỏ tạo đơn (tiền mặt, chuyển khoản, tính riêng). Giỏ còn nguyên lúc này.
  const taoDonGoc = window.taoDon;
  window.taoDon = function (...a) {
    const chup = JSON.parse(JSON.stringify(gio));
    const d = taoDonGoc.apply(this, a);
    if (N.bat) N.banHang(d, chup, nguoi()).catch(e => bao('Chưa ghi được bill ' + d.bill + ': ' + e.message));
    else bao('Kho chưa nối — bill ' + d.bill + ' chưa ghi');
    return d;
  };

  // Chạy thêm việc sau khi mã PIN được chấp nhận, cho đúng hàm đang hỏi PIN.
  function sauPin(tenHam, lay, sau) {
    const goc = window[tenHam];
    window[tenHam] = function (...a) {
      const truoc = lay(), hoiGoc = window.hoiPin;
      window.hoiPin = function (tieu, phu, ma, cb, ...r) {
        window.hoiPin = hoiGoc;
        return hoiGoc.call(this, tieu, phu, ma, (v, ly) => { cb(v, ly); if (N.bat) sau(truoc); }, ...r);
      };
      try { return goc.apply(this, a); } finally { window.hoiPin = hoiGoc; }
    };
  }
  // Huỷ bill: chỉ hoàn kho cho đơn đã ghi kho (đơn mẫu của vỏ thì thôi).
  sauPin('hoiXoaDon', () => donOf(deId), d => {
    if (d && N.billCua(d.id)) N.huyBill(d, 'quản lý').catch(e => bao('Chưa hoàn được kho bill ' + d.bill + ': ' + e.message));
  });
  // Đóng ngày: gửi nốt hộp chờ rồi chốt tồn hiển thị.
  sauPin('dongNgay', () => null, () => { N.ketCa().catch(e => bao('Chưa chốt được tồn: ' + e.message)); });

  const addonGoc = window.xongAddon;
  window.xongAddon = function (...a) {
    const r = addonGoc.apply(this, a);
    if (N.bat) bao('Bổ sung bill chưa ghi kho (engine3 chưa có)');
    return r;
  };

  N.khoiDong({ rtPort: +q.get('rt') || 9000, fsPort: +q.get('fs') || 8080 })
    .then(() => bao('Đã nối kho giả lập'))
    .catch(e => bao('Không nối được kho giả lập: ' + e.message));
})();
