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
- 00:00 Rà soát mất mạng đường kho (không có review mới): **báo hết, báo mất / huỷ mã, bỏ đi ở màn ca** bấm lúc mất mạng thì treo, nút kẹt bận, các nút kho khác im theo. Đã sửa ở lớp nối: chờ nối 4 giây rồi báo «Đang mất mạng», chưa ghi gì (cả mở mã, huỷ mẻ và các nút ghi kho khác). `e2e_noi_kho` 58/0, phần nối và bản dùng thử đạt. Còn lại: mạng đứt **giữa chừng** (sau khi đã bấm) vẫn chờ tới khi nối lại rồi tự xong.
- 00:30 Kiểm tra bán lúc mất mạng (không có review mới): đơn chờ gửi, xoá bill chưa gửi / đã gửi, tắt app ngang đều đúng tiền và kho. **1 lỗi**: mở app, chưa bán đơn nào, mất mạng quá 15 giây rồi bán → đơn ghi «thiếu» hết, tem không trừ (máy chưa tải hạn dùng). Đã sửa: tải sẵn hạn dùng khi mở máy (`noi_kho`). Bài thử mới hỏng trước khi sửa, `e2e_noi_kho` 60/0.
- 01:00 Kiểm tra hai máy cùng lúc (không có review mới): mở mã, báo hết, nấu mẻ chỉ ghi một lần, máy sau được báo rõ. **2 lỗi ở màn Ca**: cùng một người check-in hai máy thành hai ca (tính công đôi); hai máy cùng mở ca thì máy sau đè quỹ đầu ca. Đã sửa cả hai (`noi_ca`); mất mạng vẫn mở ca, check-in được như cũ (mở ca lúc mất mạng chờ thêm khoảng 8 giây). Bài thử mới `e2e_noi_hai_may` 3/0 (trước khi sửa 1/2), phần nối và bản dùng thử đạt.
- 01:30 Nâng cấp thông báo lỗi (không có review mới): thêm `noi/noi_loi.v1.js` — lỗi thô (mất mạng, không có quyền, dữ liệu vừa đổi, hết hạn mức, lỗi chạy mã…) hiện thành câu tiếng Việt có việc cần làm, để 5 giây; dùng chung quầy, khung Kho và Quản lý. Không đổi nghiệp vụ. Bài thử phần nối, bản dùng thử, `dich_loi.test.js` đạt.
- 02:00 Kiểm tra ca 5 người (không có review mới): check-in 5, mở ca, bán tiền mặt + chuyển khoản, giao két 3 lượt, xoá bill, 2 khoản chi, kết ca, bàn giao, đóng ngày. Tiền từng đoạn két, chuyển khoản, trà, ly, chấm công khớp. **Không thấy lỗi.** Bài thử mới `e2e_noi_ca5` 23/0.
- 02:30 Rà soát FIFO, hạn dùng, qua nửa đêm, huỷ đơn / huỷ mẻ (không có review mới): FIFO, hạn dùng, hoàn mã khi huỷ đúng (engine 83/0, bản dùng thử nguyên liệu nguyên đạt). **1 lỗi**: đúng 00:00 còn bán được tới 60 giây, bill rơi sang ngày chưa mở ca. Đã sửa: chặn ngay lúc qua ngày. Bài thử mới `e2e_noi_dem` 6/0 (trước khi sửa 5/1), toàn bộ phần nối đạt.
- 03:00 Nâng cấp lượt đọc (không có review mới). Đo trên kho giả lập có 90–180 ngày dữ liệu cũ: mở quầy giữa ngày 68 tài liệu, đóng ngày 61, Quản lý mở lần đầu 619, các lần sau 325; dữ liệu cũ không bị kéo về. **1 chỗ thừa lớn**: quầy mới đọc cả bảng khách (khoảng 1.000, dùng chung 3 thương hiệu) mỗi lần mở. Đã nối lại cơ chế của POS cũ (một bản danh sách chung mỗi ngày; tem đọc khi số đó hiện ra). `e2e_noi_khach` 8/0, toàn bộ phần nối và bản dùng thử đạt.
- 03:30 Rà soát tiền phía quản lý (không có review mới): chi phí, trả NCC, két, chấm công, bảng lương, chốt tháng — 12 bộ thử đạt. **1 lỗi**: sửa khoản chi quầy ghi hôm nay (kể cả chỉ sửa ghi chú) làm giờ tiền rời két thành giờ sửa → ca đang giữ két bị trừ thêm lần nữa. Đã sửa trong `manage.html` (chưa deploy): không đổi ngày / giờ thì giữ nguyên. `e2e_manage_chi_gieo` 46/0.
- 04:00 Fix 4 bài thử hỏng sẵn (không có review mới): cả 4 do **bài thử** đi sau mã (engine máy chủ 22; thiếu hàm tách thêm `_hoSoPhanBo`, `_diemTich`; tên biến / cách đọc bảng lương đổi), không phải lỗi app. Sửa bài thử, thêm 2 phép kiểm cho lệch do Engine 2 chia. `tests/run_all.sh` đạt hết.
- 04:30 Nâng cấp một lệnh chạy thử (không có review mới): `node tools/thu_tat_ca.js` chạy bộ gốc, giả lập (engine, quầy, Quản lý, công cụ), bản dùng thử, `manage` rồi in bảng đạt / hỏng (chọn nhóm hoặc `-k tên`); khoảng 31 phút. Lượt đầu 70 đạt / 5 hỏng, không cái nào do app: 3 bài ăn dữ liệu bài trước (lệnh giờ xoá kho giả lập trước mỗi bài), 2 bài cũ (đường dẫn trình duyệt; khối bed đổi dạng ô).
- 05:00 Kiểm tra hiển thị (không có review mới): chụp quầy và Quản lý mới ở 360×640 tới 1280×800, không thấy tràn hay cụt chữ. Sửa 2 lỗi trên điện thoại màn thấp: màn Tiền mặt che đáy thẻ «Khách đưa», màn Đặt hàng (Quản lý) thẻ cuối nằm dưới nút «+ Đơn đặt hàng mới»; bài thử mới `e2e_ban_mau_man_thap.js`. Sau sửa: bản dùng thử 15/15, giả lập 41/41 (xác nhận 3 bài hỏng lượt 04:30 chỉ do dữ liệu bài trước).
- 05:30 Nâng cấp — đề xuất (không có review mới): `DE_XUAT_THAO_TAC_NHANH_26-12.md`, 5 ý đã chấm, mẫu `docs/mau/mau_quay_tra_so_cuoi_v1.png`. Không sửa app. Đơn 1 ly tiền mặt đo được 6 chạm.
- 06:00 Soát các commit trong đêm (không có review mới): 2 lỗi do chính các lượt sửa, đã sửa kèm bài thử. (1) Lúc chờ mạng, chạm nhiều lần một nút kho thì có mạng là chạy đủ số lần — bước chốt tem nguyên liệu nguyên khi nấu không tự chặn bấm đôi. (2) Mất mạng mà tra số không có trong danh sách gợi ý thì quầy mời «+ Tạo mới», tạo đè sẽ đưa tem khách về 0; giờ chỉ báo lỗi như POS đang chạy. Sau sửa: quầy giả lập 27/27, bản dùng thử 15/15.
- 06:30 Kiểm tra toàn bộ (không có review mới): `node tools/thu_tat_ca.js` **76 đạt, 0 hỏng** (25 phút); bản dùng thử đã đóng gói đúng mã mới nhất; thêm mục 26/12 vào `docs/TRANG_THAI.md`.
- 07:00 Báo cáo sáng (không có review mới). Hết lịch đêm.

## Chờ bạn quyết
- **Đóng ca sau nửa đêm**: qua 00:00 thì máy chuyển sang ngày mới, ngày cũ chưa kết ca chỉ Quản lý đóng được (màn Ca có nhắc). Nhân viên làm vắt qua 00:00 cũng không check-out được ở quầy; lần mở máy sau sẽ tự chốt ra lúc 23:59 (như POS cũ) — giờ sau nửa đêm phải bổ sung ở Quản lý. Nếu quán có hôm đóng sau 00:00 thì cần mốc «ngày kinh doanh» kết thúc muộn hơn (ví dụ 03:00) — bảo tôi nếu cần.
- **Xoá bill tiền mặt của đoạn két đã giao** (khách đòi lại tiền, lấy từ két hiện tại): đoạn cũ giữ nguyên số, cuối ngày người giữ két sau bị báo **thiếu đúng số tiền đó** (đã thử: bill 30.000đ → lệch −30.000đ). Cách tính lấy nguyên từ POS đang chạy. Muốn đổi (ví dụ trừ vào số phải có của đoạn đang giữ két) thì bảo tôi.
- Lúc mất mạng, các nút ghi kho giờ **từ chối ngay** (trước đây treo rồi tự ghi khi có mạng). Nếu muốn kiểu «nhận rồi ghi sau» thì phải làm hàng đợi riêng — báo tôi nếu cần.
- **Máy quầy là máy gì?** Quầy mới rộng hơn 520px là hiện khung điện thoại giữa màn hình (dáng bản mẫu), còn POS cũ tràn kín mọi cỡ. Nếu quầy dùng máy tính bảng thì cần bố cục tràn màn cho bản thật — tôi làm mẫu cho bạn duyệt trước.
- **Thao tác nhanh**: có làm ý 1 (tra thành viên bằng 4 số cuối) và ý 2 (nút «Các ly còn lại: Đá chung») không?
