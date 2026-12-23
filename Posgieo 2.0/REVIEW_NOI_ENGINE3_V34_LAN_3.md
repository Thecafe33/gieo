# Review lần 3 · POS Gieo v34 nối Engine3

Ngày 23/12/2026 · Nhánh `Phan-tach-unit-engine` · [6 commit sau review lần 2, đến c04f7a7](https://github.com/Thecafe33/gieo/compare/69fbbf2040177f98cc563b9acd595dfbb0a9c98b...c04f7a731d1dc159ee09a8cb0a7f22ecb56c61e5)

**Ưu tiên trước khi chạy tại quán** là chặn đơn thường sau khi đóng ngày, bảo đảm bill bổ sung được ghi đủ vào sổ tiền và tránh tính lệch khi lô hết hạn giữa lúc cân. Bản mới đã giảm đáng kể số lần tải lại toàn bộ danh sách lô.

## 1. Kiểm tra lại [5 lỗi lần trước](REVIEW_NOI_ENGINE3_V34_LAN_2.md)

| Tình huống | Kết quả mô phỏng |
|---|---|
| Hai lô 200 g, một lô đã hết hạn khi mở màn | Qua. Hủy 200 g, giữ 200 g, lệch 0 g, không kẹt bước cân lại. |
| Đơn chính bị từ chối hủy do nguyên liệu đang chờ cân | Qua. Topping vẫn được tính vào đơn, tồn giữ nguyên 1.950 g. |
| Hai yêu cầu bổ sung topping cùng lúc | Qua trong ca đã thử. Một lượt được nhận, một lượt bị từ chối. Đơn tăng 5.000đ, kho trừ đúng 30 g. |
| Gián đoạn sau khi ghi tiền bổ sung | Qua. Gọi lại bước khớp kho hai lần chỉ trừ một lần. Hủy đơn hoàn đủ về 2.000 g. |
| Lỗi ghi khi chốt tồn | Lỗi ghi lô bán thành phẩm đã được báo và thử lại thành công. Riêng mã nguyên liệu của bill ngày cũ vẫn có thể bị bỏ sót ở lần thử lại, xem mục 04. |

## 2. Sáu vấn đề đã tái hiện

### 01 · Màn thanh toán mở sẵn vẫn tạo đơn sau khi đóng ngày

Mở thanh toán tiền mặt khi còn nhân viên trong ca. Mô phỏng máy nhận trạng thái đã đóng ngày và danh sách nhân viên trong ca rỗng. Màn hình đã báo khóa bán, nhưng bấm xác nhận vẫn ghi đơn thường 30.000đ và xóa giỏ.

[Hàm hoàn tất đơn](https://github.com/Thecafe33/gieo/blob/c04f7a731d1dc159ee09a8cb0a7f22ecb56c61e5/Posgieo%202.0/noi/noi_vo.v1.js#L28) chưa kiểm tra lại điều kiện bán ở thời điểm lưu. Cần chặn đơn thường khi ca đã đóng, giữ riêng luồng bổ sung có phê duyệt. Nếu tiền đã về, phải lưu giao dịch để đối soát và tránh yêu cầu khách trả lại.

### 02 · Bill bổ sung đã trừ kho nhưng thiếu tiền trong hồ sơ ngày cũ

Bổ sung bill tiền mặt 30.000đ cho ngày 22/12 và giả lập lỗi ghi `postCloseBills`. Bill đã lưu, kho đã trừ, máy có báo lỗi nhưng hộp chờ rỗng. Chạy chốt tồn lại hai lần vẫn thiếu khoản tiền này trong hồ sơ ngày 22/12.

[Bước ghi khoản tiền và giá vốn](https://github.com/Thecafe33/gieo/blob/c04f7a731d1dc159ee09a8cb0a7f22ecb56c61e5/Posgieo%202.0/noi/noi_kho.v1.js#L175) chạy riêng sau khi lưu bill. Cần lưu bền vững từng phần chưa xong theo mã bill và thử lại được sau khi mở ứng dụng. Nghiệm thu bằng cách ngắt giữa các bước, mở lại và xác nhận hồ sơ đúng ngày có đúng một khoản 30.000đ.

### 03 · Lô hết hạn giữa lúc cân tạo chênh lệch giả

Lô còn 200 g khi nhân viên cân đúng 200 g. Lô hết hạn trước khi xác nhận. Kết quả ghi hủy 200 g, tồn cuối 0 g nhưng báo dư 200 g.

[Số sổ loại lô đã hết hạn](https://github.com/Thecafe33/gieo/blob/c04f7a731d1dc159ee09a8cb0a7f22ecb56c61e5/Posgieo%202.0/noi/noi_ca.v1.js#L512), trong khi [tổng số cân](https://github.com/Thecafe33/gieo/blob/c04f7a731d1dc159ee09a8cb0a7f22ecb56c61e5/Posgieo%202.0/noi/noi_ca.v1.js#L595) vẫn cộng lượng vừa cân của lô đó. Cần xét hạn tại cùng một thời điểm cho cả số sổ, số cân và số hủy. Ca này phải cho chênh lệch 0 g và không tạo việc xác minh nhầm cho nhân viên.

### 04 · Lần chốt thứ hai báo thành công dù bản sao tem còn sai

Bill bổ sung ngày cũ dùng 10 g từ tem 1.000 g. Lần chốt đầu báo lỗi ghi tem. Sau khi bỏ lỗi và chốt lại, hàm trả về danh sách trống. Bản sao tem vẫn là 1.000 g trong khi tồn theo thời gian thực là 990 g.

[Engine3 ghi nhận số lỗi sau khi đã cập nhật các tem](https://github.com/Thecafe33/gieo/blob/c04f7a731d1dc159ee09a8cb0a7f22ecb56c61e5/engine3.v1.js#L6845). Nếu tính lại tổng tồn thành công, mã nguyên liệu có thể bị xóa khỏi danh sách cần thử lại. Cần ghi nhận lỗi từ trước khi cập nhật tem và chỉ bỏ mã khỏi danh sách sau khi mọi bước của nguyên liệu đó hoàn tất.

### 05 · Tắt quy tắc châm hàng trước khi hủy làm lệch tồn quầy

| Thao tác | Tồn quầy | Lượng chờ châm | Tồn trên tem |
|---|---:|---:|---:|
| Ban đầu | 25 g | 0 g | 1.000 g |
| Bán 10 g | 15 g | 10 g | 990 g |
| Tắt quy tắc rồi hủy đơn | 15 g | 10 g | 1.000 g |
| Kết quả cần đạt sau hủy | 25 g | 0 g | 1.000 g |

[Hàm hoàn tồn quầy](https://github.com/Thecafe33/gieo/blob/c04f7a731d1dc159ee09a8cb0a7f22ecb56c61e5/engine3.v1.js#L6554) bỏ qua bước hoàn nếu không còn quy tắc đang bật. Cần đọc dấu trừ quầy đã lưu khi bán để hoàn đúng vị trí và số lượng thực tế. Kiểm tra thêm trường hợp hủy lại cùng bill để tránh cộng hai lần.

### 06 · Đơn chính đã hủy nhưng giao diện báo chưa hủy khi topping bị khóa

Đặt nguyên liệu của topping vào trạng thái chờ cân, rồi hủy đơn. Máy chủ đã ghi hủy đơn chính. Giao diện báo đã xóa rồi báo chưa xóa và đưa đơn về lịch sử. Trong mô phỏng, sau khi mở khóa và có cập nhật dữ liệu, kho topping được hoàn và đơn biến mất.

[Luồng hủy](https://github.com/Thecafe33/gieo/blob/c04f7a731d1dc159ee09a8cb0a7f22ecb56c61e5/Posgieo%202.0/noi/noi_kho.v1.js#L196) và [xử lý lỗi trên giao diện](https://github.com/Thecafe33/gieo/blob/c04f7a731d1dc159ee09a8cb0a7f22ecb56c61e5/Posgieo%202.0/noi/noi_vo.v1.js#L194) cần phân biệt hai trạng thái. Chỉ khôi phục đơn khi máy chủ từ chối hủy đơn chính. Nếu đã hủy, hiển thị “Đã hủy đơn, đang chờ hoàn kho topping” và theo dõi đến khi hoàn đủ.

## 3. Hiệu năng kiểm kê

Đo cùng kịch bản 10 loại bán thành phẩm, mỗi loại một lô, không bán thêm hay cân lại. Phạm vi gồm mở màn, so sổ từng loại và đồng bộ trước khi ghi kết quả kiểm kê.

| Chỉ số | Lần 2 | Lần 3 | Giảm |
|---|---:|---:|---:|
| Truy vấn toàn bộ danh sách lô | 13 | 2 | 85% |
| Lượt tài liệu trả về từ các truy vấn đó | 130 | 20 | 85% |
| Lượt ghi đồng bộ bản sao lô | 30 | 10 | 67% |

[Màn kiểm kê](https://github.com/Thecafe33/gieo/blob/c04f7a731d1dc159ee09a8cb0a7f22ecb56c61e5/Posgieo%202.0/noi/noi_ca.v1.js#L504) đã dùng số theo thời gian thực cho từng loại. Bảng chỉ đo các thao tác nêu trên trong mô phỏng, chưa bao gồm toàn bộ lượt đọc ghi hoặc chi phí Firebase.

## 4. Phạm vi và thứ tự xử lý

Đã xác nhận [bộ phận phân công kiểm kê](https://github.com/Thecafe33/gieo/blob/c04f7a731d1dc159ee09a8cb0a7f22ecb56c61e5/Posgieo%202.0/noi/noi_ca.v1.js#L873) được gắn vào màn Ca trong mô phỏng. Mã đã nối cân xác minh, gợi ý bán thêm, hồ sơ thói quen khách, theo dõi trạng thái ca từ máy khác và cập nhật tồn quầy. Cần kiểm tra các luồng này trên thiết bị tại quán.

1. Khóa đúng thời điểm ghi đơn và phục hồi khoản tiền bổ sung của ngày cũ.
2. Thống nhất mốc hết hạn khi cân và giữ mã nguyên liệu chưa đồng bộ để thử lại.
3. Hoàn tồn quầy theo lịch sử bán và tách trạng thái hủy đơn khỏi trạng thái hoàn topping.

Hai bộ kiểm thử `tests/engine3_can_lai.test.js` và `tests/engine3_cau_noi.test.js` chạy đạt. Các ca bổ sung dùng Node, mã v34 và Engine3 với giao diện, dữ liệu và tình huống lỗi giả lập. Chưa chạy trọn quy trình trên Firebase Emulator, trình duyệt hoặc thiết bị thật.
