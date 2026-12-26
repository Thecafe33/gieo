# Đề xuất thao tác nhanh ở quầy mới (26/12) — chủ dự án duyệt ý 1 + 2, đã làm trong quầy mới

Đếm trên bản dùng thử: đơn 1 ly, tiền mặt đủ, khách không tích điểm là **6 chạm** (món → size → Thanh toán → đá → Tiền mặt → Xác nhận).
Luồng này đã ngắn. Chỗ còn tốn thao tác là tra thành viên và chọn đá từng ly.

| # | Ý | Được gì | Chấm |
|---|---|---|---|
| 1 | **Tra thành viên bằng 4 số cuối** | Bây giờ phải gõ ít nhất 5 số từ đầu; gõ số đuôi thì báo «phải bắt đầu bằng 0» | **Nên — đáng nhất** |
| 2 | Chọn đá từng ly: thêm nút **«Các ly còn lại: Đá chung»** sau khi đã chọn ly khác biệt | 4 ly có 1 ly khác: 6 chạm → 3 chạm | **Nên** |
| 3 | Món khách tự chọn topping: **«Giống ly trước»** | Đỡ chọn lại cho ly thứ hai trở đi | Nên, làm sau (ít món dùng) |
| 4 | Chia đôi ô món thành M / L, bỏ popup size | Bớt 1 chạm mỗi ly | Không nên: mỗi nửa ô quá nhỏ, bấm nhầm là sai giá; popup M / L to đang đúng ý bạn |
| 5 | Chọn sẵn «Đá chung», hoặc tự xếp menu theo bán chạy | Bớt 1 chạm / đỡ tìm món | Không nên: dễ pha sai đá; món đổi chỗ làm mất quen tay |

## Ý 1 — mẫu: `docs/mau/mau_quay_tra_so_cuoi_v1.png` (dữ liệu giả)
- Số gõ bắt đầu bằng **0** → tra theo đầu số như hiện nay. Không bắt đầu bằng 0 và đủ **4 số** → tra theo số cuối.
- Hiện tối đa 5 khách, nhân viên **đọc tên cho khách xác nhận** rồi chạm. Không tự chọn, kể cả khi chỉ có một người, để tem không cộng nhầm.
- Lọc trong danh sách khách máy đã tải sẵn mỗi ngày, chỉ đọc thêm hồ sơ của tối đa 5 người đang hiện.
- Lưu ý: tên và số của khách khác trùng đuôi hiện trên màn quầy (tra theo đầu số bây giờ cũng vậy).

## Ý 2
Vẫn giữ luật «ly nào cũng phải chọn»: nút chỉ hiện sau khi đã chọn ít nhất một ly, và là một lần bấm chủ ý cho các ly còn trống.

## Đã cân nhắc và bỏ
«Gọi lại đơn cũ của khách» (một số phần mềm bán hàng có, ví dụ [mô-đun gọi lại đơn của Odoo](https://apps.odoo.com/apps/modules/19.0/eg_pos_reorders_enterprise)): quầy mình nhập SĐT ở bước thanh toán, sau khi đã chọn món, nên không giúp nhanh hơn.
