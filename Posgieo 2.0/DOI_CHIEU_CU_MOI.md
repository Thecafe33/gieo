# Hệ cũ có gì mà hệ mới chưa có

Đối chiếu ngày 23/12/2026: `posgieo.html`, `quanlygieo.html` với quầy mới (v35), Quản lý mới (v8) và `manage.html`.
Cách kiểm: dò mã nguồn hai bên, chụp các màn Quản lý mới trên Firebase giả lập. Chưa thử trên máy thật, nên danh sách có thể còn sót.

Dấu: `[ ]` chưa làm · `[x]` đã làm.

## A. Quầy mới

- [x] **A1. Cân có ảnh dụng cụ và bì gốc** (mẫu `docs/mau/mau_posgieo_can_anh_v1.html`).
- [x] **A2. Cân lúc giao ca, hao hụt, cân mẻ đưa ra mọi dụng cụ**, không lọc theo món, không có bì gốc. Dễ chọn sai.
- [x] **A3. Mở két tay** không hỏi lý do và người mở, không ghi nhật ký. Quản lý không biết ai mở.
- [x] **A4. Chỉ tiêu ngày cho nhân viên.** Con số «68%» trên đầu màn đang là số giả; app cũ tính từ mục tiêu ngày.
- [x] **A5. Lịch sử** chỉ tra được đơn hôm nay và hôm qua; app cũ tra được cả tuần này. (Bản đối chiếu đầu ghi «app cũ chọn được ngày» là nhầm: chỗ chọn ngày nằm ở màn Doanh thu, quầy mới đã có.)
- [x] **A6. Phí bán qua App** viết cứng 10%; app cũ chỉnh được trên máy.
- [ ] **A7. Giờ Việt Nam** — bill và lịch sử của quầy mới lấy ngày theo giờ trên máy; app cũ luôn tính giờ Việt Nam dù máy để sai múi giờ. Máy đặt đúng múi giờ thì không sao.

## B. Quản lý mới

- [x] **B1. Form nguyên liệu**: quy cách to phải bọc quy cách nhỏ (mẫu `docs/mau/mau_quanlygieo_form_nguyen_lieu_v2.html`).
- [x] **B2. Ảnh dụng cụ / bì**: chưa hiện trên thẻ, chưa tải hay đổi được ảnh.
- [x] **B3. Nhật ký mở két** và **in lại tem**: quầy ghi nhưng Quản lý chưa có chỗ xem.

## C. `manage` — phần đã chốt chuyển sang (QUYET_DINH_QUANLY.md) nhưng chưa làm

`manage` đã có: Tổng quan đọc bill mới, chuông cảnh báo trên card quán, Lịch làm việc Gieo, Tổng kết tháng Gieo, Tiền mặt, duyệt chi.

- [x] **C1. Chi phí Gieo**: mới duyệt được, chưa nhập / sửa / xoá khoản chi.
- [x] **C2. Ghi tiền trả nhà cung cấp** theo phiếu nhận.
- [ ] **C3. Chấm công Gieo**: chưa xem / sửa ca (tab chỉ có The cafe 33 và XOFA).
- [ ] **C4. Tài sản Gieo**: chưa thêm / sửa (khấu hao và thu hồi vốn cần số này).
- [ ] **C5. Mục tiêu Gieo**: chỉ đọc. Chưa đặt KPI (giá trị đơn × số đơn) và chỉ tiêu nhân viên.
- [ ] **C6. Điểm hoà vốn Gieo**: chưa sửa vốn ban đầu, tiền dự trữ, mốc thu hồi.
- [ ] **C7. Nhân viên lương cố định**: form ghi «quản lý tại Quản lý Gieo», mà Quản lý mới không có màn này.
- [ ] **C10. Bảng lương Gieo**: mới là cột giờ tham khảo (tiền lương đã tính ở Tổng kết tháng).

## D. Bỏ theo quyết định trước — không làm lại

Refill và quầy, mã giảm giá, chiến dịch bán hàng, đồ ăn, chế độ tại quán, phân tích khách hàng, nhắc nhở nhân viên, dọn dữ liệu tay, đơn ship. Bỏ thêm tối 23/12: ngày đặc biệt (C8), phân tích bán hàng (C9) — ngày nghỉ vẫn giữ.

## E. Cần bạn quyết

1. **Gấu Noel**: quầy mới chưa có trò này. Mặc định của mình: chưa làm, vì là trò theo mùa.
2. **Chế độ thử** (`*_thu.html`) của app cũ: hệ mới đang thử bằng máy giả lập. Mặc định: chưa làm.

## F. Ngoài phần mã, trước khi chạy thật

- Deploy Hosting và Functions (bạn làm).
- Luật Firestore / Realtime Database cho nhánh mới; repo không có bản luật đang chạy.
- Thử máy in bill, in tem, két, máy quét trên máy tính bảng của quán.
- Khi dọn dữ liệu cũ, **giữ lại** `prep_vessels_gieogieo`, `ingredient_original_packs_gieogieo` và ảnh trên Storage.
