# Điểm nối vỏ POS mới ↔ `engine3.v1.js`

Bản thử: `chay_thu/thu_posgieo_moi_v34.html` (mới nhất; v33 = v32 + lớp nối, v34 = v33 + tối ưu giao diện).

- Mở bình thường: chạy dữ liệu giả như trước, không tải Firebase.
- `?kho=emu&rt=9000&fs=8080`: nối **Firebase giả lập** (`demo-gieo`, 127.0.0.1). Lớp nối không chứa cấu hình thật.

| File | Việc |
|---|---|
| `noi_kho.v1.js` | Bán, huỷ, mã tem, đổ ly — gọi `UnitEngine` |
| `noi_vo.v1.js` | Bọc hàm của màn bán: tạo đơn, chuyển khoản, thành viên, tem, xoá đơn |
| `noi_kho_man.v1.js` | Khung Kho: engine3 riêng, đè hàm ghi thật lên hàm giả |
| `pos_goc.v1.js` | Tính định mức — nguyên văn từ POS đang chạy (`node tools/noi_kho/trich.js`) |
| `pos_tem_goc.v1.js` | Tích tem, trừ ly đổi tem — nguyên văn từ `pos_customers.v1.js` (cùng lệnh trên) |
| `pos_kho_goc.v1.js` | Nhận hàng, nấu mẻ, hao hụt, châm quầy, kiểm kê — logic nguyên văn, chỉ chỉnh màu / cỡ chữ (`node tools/noi_kho/trich_kho.js`) |

Dựng lại: `node tools/noi_kho/dung_v33.js && node tools/giao_dien_moi/dung_v34.js`. Trong khung Kho, v33 chỉ đổi vài `const` thành `var` để thay được dữ liệu giả; bản mở bình thường không đổi.

Kiểm: `tools/noi_kho/e2e_noi_kho.js` — 38 ca trên trình duyệt + Firebase giả lập (cách chạy ở đầu file; `VO=v34`).

## Đã nối, đã thử trên trình duyệt

| Màn / điểm của vỏ | Đã thử |
|---|---|
| Tiền mặt | Bill, mã bill, giá ly + topping, trừ định mức theo tem |
| Chuyển khoản | Nghe `bank_confirmations/{mã}` → tự xong → xoá đúng nút; xác nhận tay ghi tên |
| Tính riêng | `splitGroups` đúng dạng POS (tiền mặt + chuyển khoản) |
| Thành viên | Tra số, tạo mới (đúng bộ trường `customers` của POS) |
| Tem, ly đổi tem | Trần 2 tem / ngày, đủ 6 → 1 ly, trần giá ly theo hồ sơ, khoá theo mã bill |
| Xoá đơn | Hoàn kho; tem / ly tặng không tự hoàn (như POS, có báo) |
| Bổ sung bill thiếu | «Không trừ tồn» |
| Tồn, mở tem, báo hết, huỷ mã, đổ ly | Có |
| Nhận hàng theo đơn | Đơn đặt ghi đủ, sinh mã hộp, phiếu nhận |
| Nấu mẻ | Bắt đầu, chốt nguyên liệu (đếm), hoàn thành, huỷ mẻ |
| Châm quầy, hao hụt không tem, huỷ bán thành phẩm, kiểm kê | Có |

## Đã nối nhưng CHƯA thử

- Nhận hàng tự do; nhận nhiều đợt.
- Nấu mẻ có nguyên liệu dán tem (quét mã trước khi nấu) và chốt bằng **cân** (mới thử đếm).
- Tìm lại mã mất, in lại tem, đánh dấu đã in.
- Bổ sung bill «có trừ tồn».
- Đóng ngày bấm qua màn (mới gọi thẳng `ketCa`).

## Chưa nối

| Điểm | Ghi chú |
|---|---|
| Đếm đầu ca, cân cuối ca, kết ca ở màn Ca | Vẫn dữ liệu giả và **không báo gì** — engine có `shift.*`, `prep.countCommitLine` |
| Gợi ý nấu, thanh cảnh báo dùng trước | Để trống khi nối (không hiện gợi ý giả) |
| Máy in (tem, bill), máy quét, ảnh phiếu nhận | Phần cứng / kho ảnh, chưa nối ở bản thử |
| Bổ sung topping vào bill đã bán | Engine3 chưa có — lớp nối báo «chưa ghi kho» |
| Trừ tồn quầy khi bán | Engine3 chưa có — `locationStock` không đổi theo lượng bán |

## Còn là dữ liệu giả

Menu và giá, chương trình tặng topping, nhân viên và PIN, ca, chi phí. `id` món của vỏ (`ts`, `mt`…) phải trùng khoá định mức `togo:<id>`.

## Lưu ý khi làm app thật

1. Máy phải **nghe** `active_units_gieogieo` (lớp nối đã làm). Không nghe thì báo hết bị từ chối «Mã chưa chốt nhưng không còn số RT».
2. Xoá đơn: vỏ gỡ đơn khỏi danh sách ngay. App thật nên gọi `huyBill` trước, được nhận rồi mới gỡ (đang cân mẻ thì engine từ chối).
3. Đường dẫn mới đang chỉ đúng cho `gg01` (mã chuyển khoản quán khác chưa chèn số quán).
4. Ly đổi tem có trần = trung bình 6 tem + 3.000đ (luật POS đang chạy), thay số 35.000đ viết cứng trong vỏ. Menu giả của vỏ cao hơn trần nên bản thử có thể không đổi được ly nào.
