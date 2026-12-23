# Review lần 2 · POS Gieo v34 nối Engine3

Ngày 23/12/2026 · Nhánh `Phan-tach-unit-engine` · [3 commit sau review lần 1, đến 99cb8a1](https://github.com/Thecafe33/gieo/compare/02b4575e61aa0bf3bdf4b1ee024c3246f0d0c83d...99cb8a11d2ea4ecd35fdf4663308fdad12d38345)

**Chưa nên đưa bản này vào vận hành thật.** Hai việc cần xử lý trước là lỗi kẹt khi cân cuối ngày và các trường hợp tiền bán topping không khớp với kho.

> **Đính chính [review lần 1](REVIEW_NOI_ENGINE3_V34.md) về chuyển khoản.** Function ngân hàng kiểm tra số tiền trước khi gửi xác nhận cho POS theo [mô tả của dự án](https://github.com/Thecafe33/gieo/blob/99cb8a11d2ea4ecd35fdf4663308fdad12d38345/Posgieo%202.0/noi/DIEM_NOI.md#L106). Bài thử trước ghi thẳng vào `bank_confirmations`, bỏ qua bước đó. Rút kết luận “khách chuyển thiếu vẫn thanh toán được”. Lần này đã kiểm tra thao tác chạm thử trên POS, chưa kiểm thử trực tiếp Function ngân hàng.

## 1. Kiểm tra lại các thay đổi

| Luồng | Kết quả tại 99cb8a1 |
|---|---|
| Chạm dòng chờ ngân hàng | Đã thử. Đơn vẫn chờ xác nhận. |
| Lỗi lưu đơn trên máy | Đã thử. Giỏ còn nguyên, lịch sử không thêm đơn. |
| Mua 5 tặng 1 rồi giảm còn 4 ly | Đã thử. Đơn chỉ còn 4 ly tính tiền. |
| Bán thêm sau khi cân | Đã thử. Cân 200 g rồi bán 80 g, số lượng sau điều chỉnh và số sổ đều là 120 g. |
| Hai lô 100 g, một lô hết hạn | Đã thử. Chỉ hủy 100 g, giữ lô còn hạn, không ghi lệch. Với hai lô 200 g vẫn có lỗi ở bước cân lại. |
| Doanh thu theo món | Qua rà mã, đã phân bổ giảm giá và xử lý phần lẻ làm tròn. |
| Đăng xuất và trạng thái cửa hàng | Qua rà mã, đã chặn đăng xuất khi còn đơn chờ gửi và kiểm tra trạng thái khi mở ứng dụng hoặc có mạng lại. |
| Đóng ngày | POS đã chờ chốt tồn rồi mới ghi trạng thái đóng. Engine3 vẫn có thể bỏ qua lỗi ghi từng lô. |
| Phân công kiểm kê thông minh | Chưa nối vào màn Ca. Việc tải lại danh sách cần cân lại khi mở Ca đã được bổ sung. |

## 2. Năm lỗi đã tái hiện

### 01 · Kẹt ở bước cân lại khi có lô hết hạn

Cho lô A hết hạn còn 200 g và lô B cùng loại còn hạn 200 g. Nhân viên cân đúng 200 g của B.

- [Màn Ca](https://github.com/Thecafe33/gieo/blob/99cb8a11d2ea4ecd35fdf4663308fdad12d38345/Posgieo%202.0/noi/noi_ca.v1.js#L515) đã loại A khỏi số sổ. [Engine3](https://github.com/Thecafe33/gieo/blob/99cb8a11d2ea4ecd35fdf4663308fdad12d38345/engine3.v1.js#L5882) trừ tiếp 200 g của A, nên tính số sổ bằng 0 và báo dư 200 g.
- [Khi yêu cầu cân lại](https://github.com/Thecafe33/gieo/blob/99cb8a11d2ea4ecd35fdf4663308fdad12d38345/Posgieo%202.0/noi/noi_ca.v1.js#L563), màn Ca xóa số của cả A và B. A bị ẩn nút cân vì hết hạn. Cân lại B xong, nút xác nhận vẫn bị khóa.
- [Ca thử 100 g](https://github.com/Thecafe33/gieo/blob/99cb8a11d2ea4ecd35fdf4663308fdad12d38345/tools/noi_kho/e2e_noi_ca.js#L227) chưa chạm [ngưỡng cân lại tối thiểu 150 g](https://github.com/Thecafe33/gieo/blob/99cb8a11d2ea4ecd35fdf4663308fdad12d38345/engine3.v1.js#L5437), nên vẫn qua.

**Cần sửa** để chỉ loại lượng hết hạn một lần, giữ số 0 cho lô phải hủy và chỉ yêu cầu cân lại lô còn hạn. Thử cả hai mức 100 g và 200 g, kể cả trường hợp thực sự cần cân lại.

### 02 · Hủy đơn thất bại nhưng kho đã hoàn topping

Bắt đầu với 2.000 g trân châu. Bán một ly dùng 20 g rồi thêm topping 30 g, kho còn 1.950 g. Đặt nguyên liệu trà trong đơn vào trạng thái chờ cân mẻ rồi hủy đơn.

[Engine3 từ chối hủy đơn chính](https://github.com/Thecafe33/gieo/blob/99cb8a11d2ea4ecd35fdf4663308fdad12d38345/engine3.v1.js#L6568) nhưng [POS đã yêu cầu hoàn phần bổ sung](https://github.com/Thecafe33/gieo/blob/99cb8a11d2ea4ecd35fdf4663308fdad12d38345/Posgieo%202.0/noi/noi_kho.v1.js#L171). Đơn vẫn có hiệu lực, kho trân châu tăng lên 1.980 g.

**Cần sửa** để đợi kết quả hủy đơn chính trước khi hoàn topping. Nếu bị từ chối, giữ nguyên cả đơn và tồn 1.950 g. Nếu hủy thành công, phải biết phần bổ sung nào đã hoàn và tiếp tục được phần còn dở.

### 03 · Hai lượt bổ sung cùng lúc chỉ ghi tiền một lượt

Giả lập hai yêu cầu cùng đọc một đơn 30.000đ trước khi một trong hai ghi xong. Mỗi yêu cầu thêm 5.000đ và dùng 30 g trân châu. Cả hai đều báo thành công.

| Chỉ số | Nếu chấp nhận cả hai | Kết quả mô phỏng |
|---|---:|---:|
| Tổng tiền | 40.000đ | 35.000đ |
| Lượt bổ sung trên đơn | 2 | 1 |
| Lượng topping đã trừ | 60 g | 60 g |

[Kiểm tra số lượt và cập nhật đơn](https://github.com/Thecafe33/gieo/blob/99cb8a11d2ea4ecd35fdf4663308fdad12d38345/Posgieo%202.0/noi/noi_kho.v1.js#L202) diễn ra ở hai bước riêng. Hai máy có thể cùng vượt qua bước kiểm tra rồi ghi đè nhau.

**Cần sửa** để kiểm tra và cập nhật đơn trong cùng giao dịch. Chỉ trừ kho cho lượt đã ghi nhận. Nếu một lượt bị từ chối, POS phải báo rõ và chỉ trừ 30 g.

### 04 · Mất liên kết khiến hủy đơn không hoàn đủ kho

Giả lập lỗi khi [lưu liên kết phần bổ sung với đơn chính](https://github.com/Thecafe33/gieo/blob/99cb8a11d2ea4ecd35fdf4663308fdad12d38345/Posgieo%202.0/noi/noi_kho.v1.js#L220). Đơn đã ghi tiền, kho đã trừ topping nhưng đơn chính thiếu mã để tìm lượt trừ kho. Hủy đơn xong chỉ còn 1.970 g so với 2.000 g ban đầu.

**Cần sửa** để lưu mã duy nhất của lượt bổ sung cùng lúc ghi tiền. Dùng mã này để tìm lại lượt trừ kho và phục hồi khi gián đoạn. Kiểm tra cả trường hợp đóng ứng dụng giữa chừng rồi mở lại, không trừ hay hoàn hai lần.

### 05 · Chốt tồn trả thành công dù ghi lô thất bại

Giả lập lỗi ghi bản sao một lô khi gọi `N.ketCa()`. Tồn theo thời gian thực là 120 g, Firestore vẫn giữ 200 g. Hàm trả thành công. Đồng bộ lại khi hết lỗi mới đưa số sổ về 120 g.

[Màn đóng ngày](https://github.com/Thecafe33/gieo/blob/99cb8a11d2ea4ecd35fdf4663308fdad12d38345/Posgieo%202.0/noi/noi_ca.v1.js#L688) đã chờ kết quả, nhưng [Engine3 bỏ qua lỗi cập nhật từng mã và lô](https://github.com/Thecafe33/gieo/blob/99cb8a11d2ea4ecd35fdf4663308fdad12d38345/engine3.v1.js#L6791).

**Cần sửa** để báo rõ lô chưa ghi được, giữ danh sách cần đồng bộ lại và chặn đóng ngày đến khi hoàn tất. Thử cả nguyên liệu lẫn bán thành phẩm.

## 3. Lượt đọc ghi khi kiểm kê

Đo bằng dữ liệu giả lập gồm 10 loại bán thành phẩm, mỗi loại một lô. Không phát sinh bán thêm hoặc cân lại. Mô phỏng mở màn, so sổ từng loại rồi so sổ toàn bộ trước khi lưu.

| Chỉ số | Kết quả |
|---|---:|
| Lần truy vấn toàn bộ danh sách lô đang dùng hoặc đang nấu | 13 |
| Tổng lượt tài liệu trả về từ 13 truy vấn | 130 |
| Lượt cập nhật bản sao lô trước khi ghi kết quả cân | 30 |

[Mở màn](https://github.com/Thecafe33/gieo/blob/99cb8a11d2ea4ecd35fdf4663308fdad12d38345/Posgieo%202.0/noi/noi_ca.v1.js#L519) đọc danh sách hai lần. [Mỗi lần so sổ](https://github.com/Thecafe33/gieo/blob/99cb8a11d2ea4ecd35fdf4663308fdad12d38345/Posgieo%202.0/noi/noi_ca.v1.js#L504) lại truy vấn toàn bộ danh sách, kể cả khi chỉ cần một loại. Cuối bước có thêm một lần so sổ chung.

**Đề xuất** tải danh sách một lần, giữ mốc theo từng lô, chỉ đọc lại lô đã thay đổi và kiểm tra thay đổi từ máy khác trước khi ghi. Đo lại với cùng dữ liệu. Các số trên phản ánh thao tác trong mô phỏng, chưa thể dùng để tính chi phí Firebase thực tế.

## 4. Thứ tự xử lý

1. Gỡ lỗi kẹt cân cuối ngày, kiểm tra cả trường hợp cân đúng và lệch thật.
2. Xử lý đồng bộ tiền, trừ kho và hoàn kho của từng lượt bổ sung topping.
3. Chặn đóng ngày khi còn lỗi ghi tồn.
4. Giảm số lần đọc và ghi lặp trong kiểm kê.
5. Nối phân công kiểm kê thông minh vào màn Ca và kiểm tra qua luồng nhân viên sử dụng.

## Phạm vi kiểm chứng

Hai bộ kiểm thử `tests/engine3_can_lai.test.js` và `tests/engine3_cau_noi.test.js` chạy đạt. Năm lỗi trên được tái hiện bổ sung bằng Node với mã v34, Engine3, giao diện và dữ liệu giả lập. Các ca lỗi ghi và hai yêu cầu đồng thời được tạo có chủ đích. Chưa chạy trọn quy trình trên Firebase Emulator, trình duyệt hoặc thiết bị thật tại quán.
