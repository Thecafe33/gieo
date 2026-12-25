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
- [x] **A6. Phí bán qua App** viết cứng 10%; app cũ chỉnh được trên máy. (25/12: chuyển sang Quản lý, mặc định tắt.)
- [x] **A7. Giờ Việt Nam** — bill và lịch sử của quầy mới lấy ngày theo giờ trên máy; app cũ luôn tính giờ Việt Nam dù máy để sai múi giờ. Máy đặt đúng múi giờ thì không sao.

## B. Quản lý mới

- [x] **B1. Form nguyên liệu**: quy cách to phải bọc quy cách nhỏ (mẫu `docs/mau/mau_quanlygieo_form_nguyen_lieu_v2.html`).
- [x] **B2. Ảnh dụng cụ / bì**: chưa hiện trên thẻ, chưa tải hay đổi được ảnh.
- [x] **B3. Nhật ký mở két** và **in lại tem**: quầy ghi nhưng Quản lý chưa có chỗ xem.

## C. `manage` — phần đã chốt chuyển sang (QUYET_DINH_QUANLY.md) nhưng chưa làm

`manage` đã có: Tổng quan đọc bill mới, chuông cảnh báo trên card quán, Lịch làm việc Gieo, Tổng kết tháng Gieo, Tiền mặt, duyệt chi.

- [x] **C1. Chi phí Gieo**: mới duyệt được, chưa nhập / sửa / xoá khoản chi.
- [x] **C2. Ghi tiền trả nhà cung cấp** theo phiếu nhận.
- [x] **C3. Chấm công Gieo**: chưa xem / sửa ca (tab chỉ có The cafe 33 và XOFA).
- [x] **C4. Tài sản Gieo**: chưa thêm / sửa (khấu hao và thu hồi vốn cần số này).
- [x] **C5. Mục tiêu Gieo**: chỉ đọc. Chưa đặt KPI (giá trị đơn × số đơn) và chỉ tiêu nhân viên.
- [x] **C6. Điểm hoà vốn Gieo**: chưa sửa vốn ban đầu, tiền dự trữ, mốc thu hồi.
- [x] **C7. Nhân viên lương cố định**: form ghi «quản lý tại Quản lý Gieo», mà Quản lý mới không có màn này.
- [x] **C10. Bảng lương Gieo**: mới là cột giờ tham khảo (tiền lương đã tính ở Tổng kết tháng).

## D. Bỏ theo quyết định trước — không làm lại

Refill và quầy, mã giảm giá, chiến dịch bán hàng, đồ ăn, chế độ tại quán, phân tích khách hàng, nhắc nhở nhân viên, dọn dữ liệu tay, đơn ship. Bỏ thêm tối 23/12: ngày đặc biệt (C8), phân tích bán hàng (C9) — ngày nghỉ vẫn giữ.

## E. Cần bạn quyết

1. **Gấu Noel**: quầy mới chưa có trò này. Mặc định của mình: chưa làm, vì là trò theo mùa.
2. **Chế độ thử** (`*_thu.html`) của app cũ: hệ mới đang thử bằng máy giả lập. Mặc định: chưa làm.

## F. Ngoài phần mã, trước khi chạy thật

Rà ngày 24/12: các mục A, B, C ở trên đã làm. Hệ mới **chưa chạy được với dữ liệu thật**.

### F1. Phần mã còn thiếu để chạy thật (chờ bạn cho phép)

- [ ] Quầy mới (v35) và Quản lý mới (v8) **chỉ nối máy giả lập** (`?kho=emu`); mở không có đuôi đó thì chỉ là vỏ bấm thử. Cần thêm: cấu hình project thật, đăng nhập tài khoản quán, SDK Storage (chưa nạp nên ảnh đang nhúng thẳng vào dữ liệu), đưa trang lên Hosting, mở được trong APK bọc.
- [ ] `engine3.v1.js` chưa từng chạy với dữ liệu thật.
- [ ] Hệ mới ghi vào đúng các nhánh hệ cũ đang dùng, nên **không chạy song song** hai quầy trên cùng một quán.

### F2. `manage.html` (deploy được riêng)

- [ ] Gửi kèm `bill_live.v2.js` và `lai_lo.v8.js` (tạo 23/12). Kiểm thêm `data_access.v9.js`, `nhac_quan.v8.js` đã ở trang thật chưa: `sh tools/predeploy_check.sh <thư mục deploy>`.
- [ ] Bản này mang theo cả những thay đổi chưa deploy trước đó (sổ doanh thu cần hàm `gieo-sodoanhthu` bản mới, nhạc quán…).

### F3. Việc của bạn

- Deploy Hosting và Functions.
- Luật Firestore / Realtime Database cho nhánh mới; repo không có bản luật đang chạy.
- Thử máy in bill, in tem, két, máy quét trên máy tính bảng của quán.
- Khi dọn dữ liệu cũ, **giữ lại** `prep_vessels_gieogieo`, `ingredient_original_packs_gieogieo` và ảnh trên Storage.

## G. Điểm cần biết (chưa sửa)

- App cũ `posgieo.html`: câu hỏi mục tiêu ngày có thể lấy sai phiên bản (cách sắp ngược); hệ mới đã sửa, app cũ giữ nguyên.
- «Nên nấu» đã đổi sang bộ dự báo của Engine 3 ([chi tiết](ENGINE3_LOI_BAN.md)); chưa chấm trên số bán thật.
- Lò có hơn 10 mẻ thì gợi ý nấu có thể lệch (giống app cũ).
- 4 bài trong `tests/` hỏng sẵn vì bài kiểm cũ (đòi engine 21, trích thiếu hàm phụ, đòi tên biến cũ): `gieo_automation_queue`, `manage_hao_hut_tru_luong`, `manage_tong_chi_lai`, `xuyen_app_thanh_toan_ngay`.
- `tools/ql_giao_dien/e2e_manage_bed.js` hỏng sẵn một mục («1366: only waiting and active»).
- **`posgieo.html` đang chạy** đối soát tiền chi theo *ngày dùng*, không theo *ngày trả* (lỗi A của review 7) — mới sửa ở quầy mới, chưa đụng app đang chạy.
- Nhân viên thêm ở `manage.html` trước hôm nay chưa có vai trò (danh sách ghi «chưa chọn vai trò»): mở hồ sơ chọn Pha chế / Order, nếu không quầy coi là pha chế.
- Ca trùng giờ của TC33 / XOFA chưa bị chặn (mới làm cho Gieo).
- Một mục kiểm hỏng sẵn (bản trước khi sửa cũng hỏng): `e2e_store_dropdown` «Escape closes».

## H. Đã sửa theo Review lần 7 (24/12)

- [x] A Tiền chi rời két theo ngày + giờ trả; chưa trả không trừ (`tools/noi_kho/chi_ket.test.js`, bảng tiền của review).
- [x] B Ca Gieo bổ sung phải chọn vai trò, lưu điều kiện lương. [x] C Chặn ca trùng giờ, đánh dấu ca trùng đã có.
- [x] D Màn giao két mở từ trước không đóng được đoạn của người khác.
- [x] E Chưa tải được hạn dùng thì không tự trừ vào lô đó, ghi Sổ lệch chờ xác nhận.
- [x] F Phiếu đếm ly «chờ giao két» tách khỏi «đã giao»; làm lại tiếp đúng phiếu.
- [x] G Bill bù / huỷ / sửa ngày cũ thì chỉ tiêu tháng đọc lại ngày đó.
- [x] H Còn hao hụt chờ chia thì chặn chốt tháng (chủ dự án chốt 24/12). Gỡ: đợi hệ thống chia, hoặc «Gán người chịu» ngay trong `manage`; gán nhầm thì «Đổi người».

### Rà lại lần 2 (24/12, chủ dự án: «engine 3 làm được thì gắn vào nó, tự động hoàn toàn»)

- [x] Phiếu lương: `manage` đã có sẵn (lần rà trước ghi nhầm là thiếu) — bổ sung ngày công, giờ tăng ca, lý do thưởng / phạt, nghỉ / trễ, từng khoản hao hụt.
- [x] Mốc lệch định mức: engine 3 tự đặt lại khi định mức đổi. Bỏ mọi công tắc «máy quầy đã cập nhật» (trước đó hệ mới không có chỗ bật nên cân lại luôn bị chặn).
- [x] `manage` không còn nút mở `quanlygieo.html`.
- Không thêm (engine 3 / hệ mới đã lo): kiểm tra toàn vẹn dữ liệu (chặn xoá mã đã dùng, tồn tính từ tem), hoạt động nhân viên theo ngày, đối chiếu bao bì với bill, khai danh mục chi (quầy dùng 8 mục cố định, lãi lỗ tự xếp loại).

## I. Rà các LUẬT của app cũ (25/12)

Lần đối chiếu trước so theo màn / chức năng. Lần này so theo luật chặn, cảnh báo, bằng chứng ghi lại.

- [x] Việc đầu / cuối ca có «thời gian tối thiểu»: quầy mới từng bỏ qua dù Quản lý mới cho đặt. Nay khoá nút, đếm ngược, ghi `checklist_activity_logs_gieogieo`.
- [x] Có bill / chi tiền mặt mới sau đối soát: bắt đếm lại **và** báo Quản lý (`cash_recount_forced`).
- [x] Đổ ly: xem trước tính bằng định mức thật (từng hiện số mẫu); món / size chưa khai định mức thì chặn và báo Quản lý; dòng sổ ghi cả topping.
- [x] Bán / thêm topping mà thiếu định mức: Quản lý nhận `missing_recipe`, đếm số lượt.
- [x] Lỗi cần người xử lý ở màn Kho: tự báo Quản lý (`pos_auto_report`), không chỉ hiện chữ ở quầy.
- [x] Gõ PIN hiện đúng tên nhân viên thật (từng dùng bảng PIN mẫu).
- [x] Quản lý mới: nguyên liệu quản lý bằng tem không còn sửa được con số tổng.
- [x] Cân kiểm kê đầu / cuối ca (chủ dự án chốt 25/12: làm như cũ): phải quét mã, hoặc chọn tay kèm 1 trong 4 lý do, hoặc «Không thấy mã» — xong mới cân được. Hàm quét dùng nguyên văn của app cũ. Lỗi ở bước này cũng tự báo Quản lý. Màn mới không hiện «Cần cân hôm nay vì…» (giữ đếm mù).
- [x] Sai PIN 3 lần liên tiếp khoá chỗ đó 60 giây (check-in, người ký màn Kho, phiếu chi, ô hỏi PIN nhân viên). Ô mã quản lý không đổi.
- [ ] Chuyển bill cũ từ RTDB sang Firestore định kỳ (`runArchiveIfNeeded`): chưa có; chỉ ảnh hưởng dung lượng về lâu dài. **Cần bạn quyết.**
- [ ] Quản lý mới chưa có chỗ xem nhật ký thời gian làm việc ca (dữ liệu đã ghi).
- [ ] Phiếu đối chiếu mẻ nấu thiếu dòng «Đã giảm X · so với định mức ±Y» (chỉ là thông tin).

Kiểm: `tools/noi_kho/ban_mau/e2e_ban_mau_luat.js`, `e2e_ban_mau_quet_kk.js`.

## J. Hệ mới làm thêm so với app cũ

- [x] Tem lô bán thành phẩm có mã QR (25/12). Quét ở màn Hao hụt nhảy đúng lô cần huỷ.
- [x] Đếm BTP cuối ca / huỷ lô **chưa bắt buộc** quét mã — chọn lô bằng tay vẫn được (chủ dự án chốt 25/12).
- [x] Quét nối tiếp (25/12): còn mã phải quét thì máy quét tự mở lại — cổng nguyên liệu nguyên, cân đầu / cuối ca, kiểm kê kho.
