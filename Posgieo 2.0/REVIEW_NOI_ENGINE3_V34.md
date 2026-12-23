# Review các màn POS Gieo v34 nối Engine3

Ngày 23/12/2026 · Nhánh `Phan-tach-unit-engine` · [10 commit sau lần đưa Engine3 lên, đến ecc7ba4](https://github.com/Thecafe33/gieo/compare/6a68eaa3016bf1a5aa4c19a093dbab769fc46a40...ecc7ba41e4c07d5421af967609fbfbf5831a518d)

**Chưa nên đưa v34 vào vận hành thật.** Cần ưu tiên các lỗi có thể làm xác nhận nhầm tiền, mất đơn, ghi hủy hàng còn hạn hoặc quy trách nhiệm sai cho nhân viên.

Đánh giá này áp dụng cho [bản chạy thử v34](https://github.com/Thecafe33/gieo/blob/ecc7ba41e4c07d5421af967609fbfbf5831a518d/Posgieo%202.0/chay_thu/thu_posgieo_moi_v34.html#L8253) ở chế độ `?kho=emu`. Các liên kết mã nguồn cố định tại phiên bản đã review. Bản mặc định vẫn dùng dữ liệu mẫu.

## 1. Năm lỗi cần chặn trước khi vận hành

| Màn | Phát hiện | Điều kiện để nghiệm thu |
|---|---|---|
| [Chuyển khoản](https://github.com/Thecafe33/gieo/blob/ecc7ba41e4c07d5421af967609fbfbf5831a518d/Posgieo%202.0/noi/noi_vo.v1.js#L99) | Đơn 30.000đ nhận 1.000đ vẫn được ghi xác nhận tự động. Bấm [dòng chờ ngân hàng](https://github.com/Thecafe33/gieo/blob/ecc7ba41e4c07d5421af967609fbfbf5831a518d/Posgieo%202.0/chay_thu/thu_posgieo_moi_v34.html#L1280) cũng hoàn tất khi chưa có tiền. | Gỡ thao tác thử. Đối chiếu mã và số tiền phải nhận cho từng lần thanh toán, kể cả đơn chia tiền. Xác nhận thủ công phải lưu người ký. |
| [Đếm bán thành phẩm](https://github.com/Thecafe33/gieo/blob/ecc7ba41e4c07d5421af967609fbfbf5831a518d/Posgieo%202.0/noi/pos_ca_goc.v1.js#L801) | Màn đếm lấy số còn lại trong Firestore trong khi số đã trừ khi bán nằm ở cơ sở dữ liệu thời gian thực. Nhân viên cân đúng vẫn có thể bị báo thiếu. | Kiểm tra đơn chờ gửi, lấy tồn từng lô tại mốc cân và tính cả phần đã bán khi hết lô. Dùng cùng số sổ cho kiểm tra lệch, ghi điều chỉnh và giao việc. |
| [Hủy lô hết hạn](https://github.com/Thecafe33/gieo/blob/ecc7ba41e4c07d5421af967609fbfbf5831a518d/Posgieo%202.0/noi/noi_ca.v1.js#L500) | Chỉ cần một lô hết hạn, màn đếm đặt `discardAll` cho cả loại và đưa số lượng mọi lô về 0. | Xét hạn riêng từng lô. Lô còn hạn vẫn cân bình thường. Chỉ bỏ toàn bộ khi nhân viên chủ động chọn và xác nhận. |
| [Thanh toán](https://github.com/Thecafe33/gieo/blob/ecc7ba41e4c07d5421af967609fbfbf5831a518d/Posgieo%202.0/noi/noi_vo.v1.js#L13) | Giao diện báo xong và xóa giỏ trước khi [Engine3 lưu đơn trên máy](https://github.com/Thecafe33/gieo/blob/ecc7ba41e4c07d5421af967609fbfbf5831a518d/engine3.v1.js#L6694). Khi giả lập lỗi ghi, giỏ đã trống và giao diện vẫn hiện số bill. | Chờ lưu an toàn trên máy rồi mới báo thành công. Có thể gửi lên máy chủ sau. Lỗi lưu phải giữ giỏ để thử lại và tránh tạo trùng đơn. |
| [Đóng ngày](https://github.com/Thecafe33/gieo/blob/ecc7ba41e4c07d5421af967609fbfbf5831a518d/Posgieo%202.0/noi/noi_ca.v1.js#L662) | Ghi `closed` trước khi chốt tồn. [Hàm gửi lại đơn](https://github.com/Thecafe33/gieo/blob/ecc7ba41e4c07d5421af967609fbfbf5831a518d/engine3.v1.js#L6716) có thể trả lỗi riêng từng đơn mà lệnh gọi vẫn hoàn tất. | Kiểm tra kết quả từng đơn, số đơn còn chờ và kết quả chốt tồn trước khi đóng ngày. Khi lỗi phải cho phép tiếp tục từ bước dở. |

### Hai ca kiểm thử cần giữ lại cho bán thành phẩm

| Dữ liệu thử | Kết quả đúng | Kết quả đã tái hiện |
|---|---|---|
| Lô 100 g, bán 20 g, cân thực tế 80 g | Lệch 0 g | Sổ vẫn là 100 g, phát cảnh báo và ghi điều chỉnh −20 g. |
| Hai lô cùng loại, mỗi lô 100 g, chỉ một lô hết hạn | Hủy 100 g, giữ 100 g | Ghi hủy 200 g và đánh dấu cả lô còn hạn là hết hạn. |

Ca đầu xác nhận ghi sai chênh lệch. Chưa có bằng chứng tồn thực tế bị trừ hai lần. Cần kiểm tra tiếp tác động tới lượt cân lại và phân bổ hao hụt trước khi dùng kết quả để đánh giá nhân viên.

## 2. Các điểm cần sửa tiếp

| Màn | Rủi ro | Đề xuất |
|---|---|---|
| [Khuyến mãi](https://github.com/Thecafe33/gieo/blob/ecc7ba41e4c07d5421af967609fbfbf5831a518d/Posgieo%202.0/chay_thu/thu_posgieo_moi_v34.html#L1591) | Đã tái hiện mua 5 tặng 1, chọn quà rồi giảm còn 4 ly nhưng đơn vẫn giữ ly miễn phí. | Tính lại quyền nhận quà khi đổi giỏ và kiểm tra lần cuối trước khi lưu đơn. |
| [Đăng nhập, đăng xuất](https://github.com/Thecafe33/gieo/blob/ecc7ba41e4c07d5421af967609fbfbf5831a518d/Posgieo%202.0/noi/noi_quan.v1.js#L74) | Gửi đơn lỗi vẫn gỡ liên kết cửa hàng. Đơn chờ của quán cũ có thể bị bỏ lại trên máy. Khi mở lại, máy đã gắn chỉ cập nhật tên và địa chỉ, chưa xử lý quán ngừng hoạt động. | Chặn đổi quán khi còn đơn chưa gửi. Kiểm tra trạng thái hoạt động khi kết nối lại và bảo toàn các đơn đã nhận. |
| [Mã chuyển khoản](https://github.com/Thecafe33/gieo/blob/ecc7ba41e4c07d5421af967609fbfbf5831a518d/Posgieo%202.0/chay_thu/thu_posgieo_moi_v34.html#L1820) | Mã chỉ chứa tiền tố và thời gian đến giây. Hai quán tạo mã cùng giây có thể trùng vì [nơi nhận xác nhận dùng chung](https://github.com/Thecafe33/gieo/blob/ecc7ba41e4c07d5421af967609fbfbf5831a518d/data_access.v9.js#L83). | Bảo đảm mã riêng cho mỗi giao dịch và tương thích với bên nhận thông báo ngân hàng. |
| [Đối soát ngân hàng](https://github.com/Thecafe33/gieo/blob/ecc7ba41e4c07d5421af967609fbfbf5831a518d/Posgieo%202.0/noi/noi_ca.v1.js#L485) | Màn chốt lấy số dự kiến làm số thực nhận và ghi chênh lệch bằng 0. | Đối chiếu nguồn thu thực tế. Nếu thiếu dữ liệu, hiển thị chưa đối soát. |
| [Doanh thu](https://github.com/Thecafe33/gieo/blob/ecc7ba41e4c07d5421af967609fbfbf5831a518d/Posgieo%202.0/noi/noi_don.v1.js#L91) | Tổng ngày dùng số sau giảm giá, từng món dùng giá trước giảm. Ví dụ đơn 90.000đ giảm 8.000đ sẽ hiện tổng ngày 82.000đ nhưng tổng theo món 90.000đ. | Phân bổ giảm giá một lần cho các món đủ điều kiện và kiểm tra tổng sau làm tròn. |

## 3. Engine3 đã phân công công việc đến đâu?

| Chức năng | Kết quả rà mã |
|---|---|
| [Việc quản lý giao](https://github.com/Thecafe33/gieo/blob/ecc7ba41e4c07d5421af967609fbfbf5831a518d/Posgieo%202.0/noi/noi_bao.v1.js#L120), cảnh báo sắp hết hạn, hỏi dùng bù | Đã có đường đọc và giao diện xử lý. |
| [Cân lại khi lệch lớn](https://github.com/Thecafe33/gieo/blob/ecc7ba41e4c07d5421af967609fbfbf5831a518d/Posgieo%202.0/noi/noi_ca.v1.js#L529), [người khác xác minh](https://github.com/Thecafe33/gieo/blob/ecc7ba41e4c07d5421af967609fbfbf5831a518d/Posgieo%202.0/noi/noi_bao.v1.js#L188), trách nhiệm và khiếu nại | Đã nối. Kết quả vẫn phụ thuộc số sổ tại thời điểm cân. |
| [Việc cân lại mới phát sinh](https://github.com/Thecafe33/gieo/blob/ecc7ba41e4c07d5421af967609fbfbf5831a518d/Posgieo%202.0/noi/noi_bao.v1.js#L143) | Danh sách được nạp lúc khởi động, khi mở việc và sau xác minh. Nếu ban đầu trống, mục này có thể tiếp tục bị ẩn khi phát sinh việc mới. Cần cập nhật khi mở màn Ca hoặc khi danh sách đổi. |
| Phân công kiểm kê đầu và cuối ca | Chưa thấy bộ phân công thông minh được kích hoạt trong v34. Cần kiểm thử qua chính màn Ca. |

[Engine3 tự nối bộ phân công](https://github.com/Thecafe33/gieo/blob/ecc7ba41e4c07d5421af967609fbfbf5831a518d/engine3.v1.js#L9963) khi tìm thấy `computeShiftInventoryCountLinesPOS` ở phạm vi toàn ứng dụng. Bản v34 gọi hàm qua đối tượng riêng `P` ở [đầu ca](https://github.com/Thecafe33/gieo/blob/ecc7ba41e4c07d5421af967609fbfbf5831a518d/Posgieo%202.0/noi/noi_ca.v1.js#L288) và [cuối ca](https://github.com/Thecafe33/gieo/blob/ecc7ba41e4c07d5421af967609fbfbf5831a518d/Posgieo%202.0/noi/noi_ca.v1.js#L576). Khi chạy mô phỏng, màn Ca đã sẵn sàng nhưng cả hàm toàn cục và `GieoEngine2POS` đều chưa có. Cần nối trực tiếp bộ phân công vào luồng này và kiểm tra người được giao, lượt được miễn và lượt cần người khác xác minh.

## 4. Lượt đọc dữ liệu

| Màn | Điểm cần tối ưu |
|---|---|
| [Doanh thu](https://github.com/Thecafe33/gieo/blob/ecc7ba41e4c07d5421af967609fbfbf5831a518d/Posgieo%202.0/noi/noi_don.v1.js#L105) | Mở lại màn làm mất bộ nhớ đệm và phải đọc lại đơn theo tháng. Giữ tổng theo ngày, chỉ cập nhật ngày có thay đổi. |
| [Gợi ý nấu](https://github.com/Thecafe33/gieo/blob/ecc7ba41e4c07d5421af967609fbfbf5831a518d/Posgieo%202.0/noi/noi_bao.v1.js#L278) | Định kỳ đọc lại đơn cả ngày dù đã nhận lượng dùng theo đơn. Cộng dồn từ đơn mới, xử lý đơn hủy và chỉ đối chiếu lại khi cần. |
| [Kho](https://github.com/Thecafe33/gieo/blob/ecc7ba41e4c07d5421af967609fbfbf5831a518d/Posgieo%202.0/noi/noi_kho_man.v1.js#L61) | Khung Kho và màn bán mở kết nối riêng. Đo phần theo dõi tồn trùng nhau và dùng chung dữ liệu cùng cửa hàng khi phù hợp. |
| [Khách hàng](https://github.com/Thecafe33/gieo/blob/ecc7ba41e4c07d5421af967609fbfbf5831a518d/Posgieo%202.0/noi/noi_vo.v1.js#L40) | Rà các lần đọc lại hồ sơ đã có trong danh sách. Chỉ lấy thêm trường còn thiếu hoặc cần cập nhật. |
| Kiểm kê | Dùng số tồn từng lô đã cập nhật thay vì tải lại nguồn cũ để tính cùng một chỉ số. |

Luồng bán bật [`saleCore`](https://github.com/Thecafe33/gieo/blob/ecc7ba41e4c07d5421af967609fbfbf5831a518d/Posgieo%202.0/noi/noi_kho.v1.js#L59). Cần đo riêng lượt đọc và ghi khi bán, hủy, mất mạng và chốt ca. Chưa có số đo để kết luận mức tiết kiệm FIFO của v34.

## 5. Thứ tự sửa và kiểm thử lại

1. **Tiền và đơn hàng** — thử chuyển thiếu, trùng mã, lỗi lưu trên máy, hủy đơn bị từ chối và đóng ngày khi còn đơn chờ.
2. **Tồn kho** — chạy lại hai ca cân ở trên, thêm trường hợp phát sinh đơn trong lúc cân.
3. **Phân công** — kiểm tra từ màn Ca đến người nhận việc, xác minh và ghi nhận trách nhiệm.
4. **Đa cửa hàng** — thử hai quán cùng lúc, đổi quán khi mất mạng và ngừng hoạt động trên máy đã đăng nhập.
5. **Hiệu năng** — đo trước và sau với cùng dữ liệu, đối chiếu doanh thu và tồn cuối kỳ.

## Phạm vi kiểm chứng

Hai bộ kiểm thử `tests/engine3_can_lai.test.js` và `tests/engine3_cau_noi.test.js` đã chạy đạt. Các ca bổ sung dùng Node, mã v34 và Engine3 với giao diện, cơ sở dữ liệu và một số lỗi được giả lập. Đã tái hiện lỗi chuyển khoản, lưu đơn, quà tặng và hai ca đếm bán thành phẩm. Các điểm còn lại dựa trên rà mã và kiểm tra luồng nối.

Chưa chạy trọn quy trình trên trình duyệt với Firebase Emulator hoặc thiết bị tại quán. Tài liệu chỉ ghi nhận kết quả review, chưa thay đổi mã vận hành hay triển khai.
