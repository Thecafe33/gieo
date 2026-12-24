# Rà soát POS Gieo 2.0 và Engine 3 tại ed9cfd4

Nhánh `Phan-tach-unit-engine` · [So sánh e2ec514c với ed9cfd4](https://github.com/Thecafe33/gieo/compare/e2ec514c...ed9cfd415fe3b9881f47dea0302dbfceee6c46d6) · 28 tệp. Hai thay đổi chính là sửa Engine tại `4e5d605` và giảm tải quầy tại `ed9cfd4`. Các đường dẫn dưới đây tính từ gốc repo, riêng các tệp giao diện nằm trong `Posgieo 2.0/noi/`.

**Khuyến nghị** giữ hai tối ưu ở quầy. Ưu tiên sửa việc mất gợi ý nấu và lọc sai việc của quản lý trước khi coi đợt sửa A–F đã hoàn tất. Chưa gặp lỗi chặn thanh toán trong các kịch bản đã chạy. Chưa đo tại cửa hàng.

## 1. Ba tình huống còn tồn tại

### Ưu tiên cao — Tồn bằng 0 nhưng mất gợi ý nấu khi mẻ nhỏ

[engine3.v1.js dòng 10061–10068](https://github.com/Thecafe33/gieo/blob/ed9cfd4/engine3.v1.js#L10061-L10068) và `pos_ca_goc.v1.js:328,379–386`.

Hàm chọn số mẻ theo nhu cầu tới cuối ngày hôm sau trước khi giới hạn lượng bán kịp trong hạn dùng. Nếu cần hơn 10 mẻ, hàm làm tròn lên trả về null. Điều kiện áp trần lại yêu cầu đã chọn được số mẻ. Vì vậy bếp có thể không nhận được nhắc nấu dù sắp hết hàng.

Tái hiện bằng `tools/automation/engine3_du_bao.js`, kịch bản `cuoi_tuan`, seed 7, học 42 ngày từ 02/03/2026. Chọn `tran_chau`, 08:00, nấu 45 phút, hạn 2 giờ, tồn và lượng đang nấu bằng 0, chưa nấu hôm nay. Cùng một dự báo bán được khoảng 264 g sau khi nấu xong trong hạn dùng.

| Định lượng mỗi mẻ | Nhu cầu ban đầu tính theo mẻ | Kết quả thực tế |
|---|---:|---|
| 150 g | 28,56 | Không gợi ý |
| 300 g | 14,28 | Không gợi ý |
| 450 g | 9,52 | 225 g |
| 600 g | 7,14 | 150 g |

**Sửa đề xuất** tính trần theo hạn trước khi chọn tỷ lệ. Khi trần thấp hơn nhu cầu, chọn mức hợp lệ làm tròn xuống trong giới hạn 10 mẻ, giữ quy tắc mẻ tối thiểu. Kiểm tra cả nhánh dự phòng trong `pos_ca_goc.v1.js:416–420,2000–2007`. Bổ sung kiểm thử mẻ 300 g cho kết quả 225 g khi cho phép bước 1/4 mẻ, cùng các ca sát ngưỡng 10 mẻ và có nguyên liệu bắt buộc dùng nguyên đơn vị.

### Ưu tiên vừa — Việc đã xử lý vẫn nằm trên tab cần làm

[ql_xl.v1.js dòng 62–67](https://github.com/Thecafe33/gieo/blob/ed9cfd4/Posgieo%202.0/noi/ql_xl.v1.js#L62-L67) và dòng 27, 157–161.

Bản mới đổi đúng nhãn khi lượng lệch bằng 0. Bộ lọc cũ chỉ loại trạng thái bắt đầu bằng `explained`. Khi đổi `stock_anomalies_gieogieo/thieu_han_L9` từ `open` sang `resolved` trong bài thử quản lý, dữ liệu trên trình duyệt đã nhận trạng thái mới nhưng vẫn hiện “cần kiểm lại tem / lô”. Theo cùng điều kiện, dòng `absorbed` cũng lọt qua. Khi gộp theo món, dòng đã đóng có thể làm sai tổng lượng cần xử lý.

**Sửa đề xuất** dùng chung bộ lọc trạng thái cần xử lý cho danh sách, số đếm và tổng lượng. Quy định rõ cách đọc bản ghi cũ thiếu trạng thái. Tách lịch sử trong màn chi tiết. Thử một món có đồng thời dòng mở, đã giải quyết và đã bù, sau đó đóng dòng cuối và kiểm tra số việc giảm ngay.

### Cần chốt phạm vi — Có thể bỏ sót lô thiếu hạn khi đóng ngày

`engine3.v1.js:314–329,7085–7097,7117–7126` và `noi_kho.v1.js:531–545`.

Theo quy ước mới, lô hạn theo giờ thiếu ngày hết hạn vẫn được bán. Cảnh báo dựa vào các món có trên bill trong ngày hoặc còn dấu cần đồng bộ trên máy, rồi chỉ xem lô còn mở. Đây là giới hạn của cách phát hiện hiện tại.

Thử với fakefb, lô 100 g hạn 2 giờ mở từ hôm trước, chưa ghi hạn. Khi chưa có bill, gọi `syncStock()` trả danh sách trống, còn chỉ định trực tiếp `preps:['tc']` thì phát hiện lô. Sau khi bán 10 g có phân bổ trên bill, đồng bộ nhận cảnh báo. Mô phỏng bỏ nút lô khỏi danh sách đang mở trước lần đồng bộ kế tiếp thì cảnh báo biến mất. Phép thử chỉ xác minh lựa chọn lô và kết quả cảnh báo, chưa chạy toàn bộ quy trình đóng lô thực tế.

Nếu cần truy vết mọi lô thiếu hạn đã dùng, ghi nhận mã lô ngay khi phân bổ vào bill và tổng hợp một lần theo ngày, tránh truy vấn bổ sung lúc thanh toán. Nếu chỉ cần nhắc lô còn mở thuộc món đã giao dịch, ghi rõ phạm vi đó trong tài liệu và kiểm thử.

## 2. Tải quầy và tác vụ nền

Chromium và Firebase Emulator, quầy V35, 20 lượt thanh toán tiền mặt mỗi kịch bản, một món, không công thức và máy in. Mốc cũ lấy từ REVIEW_HIEU_NANG_POS_V35.md. Thời gian dưới đây đo hàm xongDon, không đại diện toàn bộ thời gian khách chờ.

| Dữ liệu ngày bán | Trung vị cũ → mới | P95 cũ → mới | Tác vụ dài trên 50 ms cũ → mới |
|---|---:|---:|---:|
| 500 bill cách nhau một phút | 26,6 → 37,1 ms | 45,1 → 63,1 ms | 0 → 2 |
| 1.500 bill cách nhau một giây | 128,2 → 41,7 ms | 186,5 → 76,7 ms | 20 → 1 |

Ở bài tải cao, thời gian trung vị đến khung hình tiếp theo giảm từ 141,9 xuống 54,6 ms. Ở 500 bill, chỉ số này tăng từ 38,4 lên 58,3 ms. Lần mới chạy đồng thời với các bộ thử khác. Cần đo lại xen kẽ hai phiên bản trên cùng máy rảnh trước khi kết luận về mức chậm ở tải thường.

- `noi_don.v1.js:73–86` đã bỏ vẽ lịch sử khi ẩn. Không ghi nhận lần gọi veHi nào khi chốt đơn trong bài đo mới. Việc chuyển đổi và sắp xếp toàn bộ bill ngày vẫn còn. Đo riêng phần này trước khi chuyển sang cập nhật theo bill thay đổi.
- `noi_kho.v1.js:83–100` bỏ nghe toàn bộ kho tem tại quầy. Thử 0 và 3.000 tem đã hết cho thời gian sẵn sàng lần lượt 846 và 851 ms, cả hai đều tải 0 tem cũ. Số lượt đăng ký nghe trong bài đo giảm từ 28 xuống 27. Đây là số đăng ký, không phải số kết nối mạng.
- `noi_kho_man.v1.js:88–96` giới hạn theo bốn trạng thái cần dùng. Sau khi rời màn Kho, các bộ nghe này vẫn tồn tại. Đo lưu lượng khi để máy qua ca và độ trễ mở lại trước khi quyết định tạm ngưng. Kiểm tra việc nghe dữ liệu đơn ở `noi_them.v1.js:150` trước khi gộp.
- Đợt thay đổi này chưa xử lý toàn bộ hàm ít dùng trong báo cáo trước. Chưa có căn cứ mới để xoá hàm chỉ vì không thấy lời gọi trực tiếp trong phần thay đổi.

## 3. Đối chiếu Engine và kiểm thử

- **A và E** phân biệt được lô hết hạn đã biết với lô thiếu hạn. Dự báo loại lô đã hết hạn. Phạm vi báo thiếu hạn còn giới hạn như mục 1.
- **B và C** khi huỷ mà mất hồ sơ, hệ thống ghi lượng cần đối soát, tránh tự hoàn thêm lần nữa. Chốt kho đã báo thiếu hồ sơ bán thành phẩm và có đường thử ghi lại cảnh báo.
- **D** với mẻ 600 g, hạn 2, 4 và 12 giờ lần lượt cho 150, 600 và 1.950 g trong bài thử cũ. Cần bổ sung trường hợp mẻ nhỏ.
- **F** hàng đợi đã xét thời điểm hết quyền giữ việc. Bài thử việc thứ 31 qua được khi các việc trước đang bị giữ. Hai bản engine ở gốc và trong functions/automation/shared giống nhau. Cấu hình functions/automation/engine3.json trong repo có danh sách cửa hàng rỗng. Chưa xác minh triển khai thực tế.

| Bộ kiểm tra | Kết quả |
|---|---:|
| Engine trên emulator | 62/62 |
| Quầy và kho | 55/55 |
| Ca | 48/48 |
| Dự báo | 12/12 |
| Quản lý, có thêm bước quan sát trạng thái resolved | 14/14 kiểm tra gốc đạt, bước quan sát phát hiện lỗi ở mục 1 |
| Node theo tệp | 9/10 |

`tests/gieo_automation_queue.test.js:31` mong đợi 21.0.0, thực tế 22.0.0. Sai lệch đã có trước đợt sửa. Cần xác nhận phiên bản hợp đồng rồi cập nhật kiểm thử và chạy lại toàn bộ tệp. Các ca bổ sung trong báo cáo được chạy ngoài repo, chưa trở thành kiểm thử hồi quy.
