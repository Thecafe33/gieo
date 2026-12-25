# Lịch làm đêm 25 → 26/12 (giờ Việt Nam)

## Luật mỗi lượt
1. **Kiểm review trước**: `git fetch` nhánh `Phan-tach-unit-engine`. Có review mới → đánh giá từng mục **nên / không nên** (ghi lý do), mục nên thì sửa ngay, xong mới làm việc trong lịch.
2. Lỗi thấy được: viết bài thử bắt đúng lỗi → sửa → chạy lại → commit → đẩy.
3. **Không** đổi quy tắc nghiệp vụ (tiền, luồng bán, khoá) khi chưa hỏi: ghi vào «Chờ bạn quyết».
4. Chỉ hệ mới + phần Gieo trong `manage.html`. Chỉ emulator / dữ liệu giả. Không deploy, không đụng file TC33 / XOFA khác, không đưa dữ liệu quán vào git.
5. Cuối lượt ghi 1–3 dòng vào «Nhật ký». Không có lỗi thì ghi «không thấy lỗi», không sửa cho có.

## Lịch

Việc «Nâng cấp» không đổi nghiệp vụ, không thêm nút ở màn bán / thanh giỏ; đổi giao diện lớn thì chỉ làm mẫu chờ duyệt.

| Giờ | Loại | Việc |
|---|---|---|
| 00:00 | Rà soát | Mất mạng ở mở mã, báo hết, huỷ mã, huỷ nấu mẻ: treo màn, khoá kẹt (cùng kiểu lỗi huỷ lô vừa sửa) |
| 00:30 | Kiểm tra | Bán lúc mất mạng rồi nối lại: đơn chờ gửi, xoá bill, tắt app ngang |
| 01:00 | Kiểm tra | Hai máy cùng lúc: mở mã, báo hết, nấu mẻ, giao ca |
| 01:30 | Nâng cấp | Thông báo lỗi cho nhân viên: thay mã lỗi thô bằng câu tiếng Việt nói rõ làm gì tiếp |
| 02:00 | Kiểm tra | Ca 5 người chạy trọn: mở ca → bán → giao ca → đóng ngày, đối chiếu tiền và tồn |
| 02:30 | Rà soát | FIFO, hạn dùng, bán vắt qua nửa đêm, huỷ đơn / huỷ mẻ trả mã về «còn» |
| 03:00 | Nâng cấp | Tốc độ: đo lượt đọc Firestore / RT khi mở app và đóng ngày, bỏ chỗ đọc thừa |
| 03:30 | Rà soát | Tiền phía quản lý: chi phí, trả nhà cung cấp, két, chấm công, bảng lương, chốt tháng Gieo |
| 04:00 | Fix | 4 bài thử hỏng sẵn trong `tests/run_all.sh`: do bài thử hay do app; do bài thử thì sửa bài, không nới phép kiểm |
| 04:30 | Nâng cấp | Một lệnh chạy hết bài thử emulator + bản dùng thử, in bảng đạt / hỏng |
| 05:00 | Kiểm tra | Màn hệ mới ở cỡ máy quầy và điện thoại: tràn chữ, popup lệch, nút khó bấm; chỉ sửa lỗi hiển thị |
| 05:30 | Nâng cấp (đề xuất) | 3–5 ý giúp quầy thao tác nhanh hơn, chấm nên / không nên, kèm mẫu cho ý đáng nhất. Không sửa app |
| 06:00 | Fix | Đọc lại toàn bộ commit trong đêm, tìm lỗi do chính các lượt sửa gây ra |
| 06:30 | Kiểm tra | Chạy lại toàn bộ bộ thử, đóng gói bản dùng thử, cập nhật tài liệu (`ENGINE3_LOI_BAN.md`, mục chờ deploy) |
| 07:00 | Báo cáo | Đã sửa gì, đã đẩy gì, chờ bạn quyết gì, gì chưa kiểm được |

## Nhật ký
- 23:50 (trước lịch): tự soát 7 mục review lần 8, sửa thêm 3 lỗi (huỷ nhiều lô, huỷ lúc mất mạng, «Đã dán» tem cũ) — chi tiết `ENGINE3_LOI_BAN.md`. Emulator: engine 83/0, phần nối đạt hết. Chưa thử trên máy thật.

## Chờ bạn quyết
