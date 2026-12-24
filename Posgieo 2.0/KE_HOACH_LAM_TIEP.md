# Kế hoạch làm tiếp hệ thống Gieo 2.0

Lập tối 23/12/2026. Mã mục (A1, B1, C1…) theo `DOI_CHIEU_CU_MOI.md`. Giờ Việt Nam.

## Lịch đã đặt (tối 23/12)

Hạn của chủ dự án: **08:00 ngày 24/12** có bản hoàn chỉnh, trừ ảnh minh hoạ (gửi lúc 09:00).

| Đợt | Giờ | Mục | Việc |
|---|---|---|---|
| 0 | xong 23/12 | A1, A2 | Màn cân có ảnh, chỉ hiện dụng cụ đúng món |
| 1 | xong 23/12 | B1, B2 | Form nguyên liệu lồng quy cách; ảnh dụng cụ, bì; tải và đổi ảnh |
| 2 | xong 24/12 | A3–A6 | Quầy: nhật ký mở két, chỉ tiêu ngày, lịch sử theo ngày, phí bán qua app |
| 3 | xong 24/12 | B3 | Quản lý: xem nhật ký mở két, in lại tem; kiểm thử toàn bộ |
| 4 | xong 24/12 | C1, C2 | `manage`: chi phí Gieo, trả tiền nhà cung cấp |
| 5 | xong 24/12 | C3, C7, C10 | `manage`: chấm công, lương cố định, bảng lương |
| 6 | xong 24/12 | C4, C6 | `manage`: tài sản, vốn và hoà vốn |
| 7 | xong 24/12 | C5 | `manage`: mục tiêu |
| 8 | xong 24/12 | rà soát | Kiểm thử toàn bộ, việc trước khi deploy, báo cáo trước 08:00 |

C5 là màn mới, lẽ ra chờ duyệt mẫu. Vì hạn 08:00 nên làm thẳng theo dáng `manage`, gửi ảnh để duyệt sau.

Chủ dự án bỏ (tối 23/12): C8 ngày đặc biệt, C9 phân tích bán hàng.

## Luật cho mỗi đợt

1. Đọc file này và `DOI_CHIEU_CU_MOI.md` trước khi làm.
2. Chỉ chạy Firebase giả lập. Không deploy, không đụng dữ liệu thật.
3. Xong mục nào: chạy kiểm thử, commit, đẩy lên `Phan-tach-unit-engine`, đánh dấu vào hai file. Sửa file gốc (`manage.html`) thì chạy `sh tools/sinh_lai_tat_ca.sh`.
4. Gặp câu hỏi về tiền, luồng bán hoặc quy tắc khoá mà chưa chốt: ghi vào mục «Chờ quyết» dưới đây, làm mục khác.
5. `manage`: thêm Gieo vào đúng màn đang có.
6. Đợt trước chưa xong thì làm nốt trước, rồi mới sang đợt mình.

## Việc đã đặt lịch

- 24/12 09:00: nhắc bạn gửi ảnh dụng cụ đựng và bì gốc.

## Chờ quyết

- **Chốt tháng khi còn hao hụt chờ chia** (review 7, H): chặn tới khi chia xong, hay cho chốt khi xác nhận quán chịu?
- **Chạy thật**: hệ mới chỉ nối máy giả lập (xem `DOI_CHIEU_CU_MOI.md` mục F1). Có làm đường nối dữ liệu thật không, và ngày nào ngừng app cũ?
- Người lương cố định MỚI thêm được tính đủ từ đầu tháng (kể cả ngày trước khi vào làm) — giữ đúng như quanlygieo. Có cần ô «tính từ ngày»?

- Gấu Noel trên quầy mới (mặc định: chưa làm).
- Chế độ thử như app cũ (mặc định: chưa làm).
