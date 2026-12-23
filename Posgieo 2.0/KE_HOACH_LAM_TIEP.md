# Kế hoạch làm tiếp hệ thống Gieo 2.0

Lập tối 23/12/2026. Mã mục (A1, B1, C1…) theo `DOI_CHIEU_CU_MOI.md`. Giờ Việt Nam.

## Lịch đề xuất (chưa đặt, chờ bạn duyệt)

| Đợt | Giờ | Mục | Việc | Cần bạn |
|---|---|---|---|---|
| 0 | đang chạy | A1, A2 | Màn cân có ảnh, chỉ hiện dụng cụ đúng món | |
| 1 | 24/12 00:00 | B1, B2 | Form nguyên liệu lồng quy cách; ảnh dụng cụ, bì; tải và đổi ảnh | |
| 2 | 24/12 03:00 | A3–A6 | Quầy: ghi nhật ký mở két, chỉ tiêu ngày, lịch sử theo ngày, phí bán qua app | |
| 3 | 24/12 06:00 | B3 | Quản lý: xem nhật ký mở két, in lại tem; chạy lại toàn bộ kiểm thử | |
| 4 | 24/12 09:00 | C1, C2 | `manage`: nhập / sửa chi phí Gieo, ghi tiền trả nhà cung cấp | |
| 5 | 24/12 12:00 | C3, C7, C10 | `manage`: chấm công Gieo, lương cố định, bảng lương | |
| 6 | 24/12 15:00 | C4, C6, C8 | `manage`: tài sản, vốn và mốc hoà vốn, ngày đặc biệt | |
| 7 | 24/12 18:00 | C5, C9 | `manage`: **mẫu** màn mục tiêu và phân tích bán hàng | Duyệt mẫu |
| 8 | 24/12 21:00 | rà soát | Làm C5, C9 nếu đã duyệt; rà lỗi, kiểm thử toàn bộ, ghi việc cần làm trước khi deploy | |

Mỗi đợt mình ước 30–60 phút làm việc. Đợt nào xong sớm thì dừng, không lấn đợt sau.

## Luật cho mỗi đợt

1. Đọc file này và `DOI_CHIEU_CU_MOI.md` trước khi làm.
2. Chỉ chạy Firebase giả lập. Không deploy, không đụng dữ liệu thật.
3. Xong mục nào: chạy kiểm thử, commit, đẩy lên `Phan-tach-unit-engine`, đánh dấu vào hai file. Sửa file gốc (`manage.html`) thì chạy `sh tools/sinh_lai_tat_ca.sh`.
4. Gặp câu hỏi về tiền, luồng bán hoặc quy tắc khoá mà chưa chốt: ghi vào mục «Chờ quyết» dưới đây, làm mục khác.
5. `manage`: thêm Gieo vào đúng màn đang có. Màn hoàn toàn mới thì dựng mẫu trước.
6. Đợt trước chưa xong thì làm nốt trước, rồi mới sang đợt mình.

## Việc đã đặt lịch

- 24/12 08:07: nhắc bạn gửi ảnh dụng cụ đựng và bì gốc.

## Chờ quyết

- Gấu Noel trên quầy mới (mặc định: chưa làm).
- Chế độ thử như app cũ (mặc định: chưa làm).
