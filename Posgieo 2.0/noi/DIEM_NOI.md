# Điểm nối vỏ POS mới ↔ `engine3.v1.js`

Bản thử: `chay_thu/thu_posgieo_moi_v33.html` = v32 (đã duyệt) + lớp nối. Mã vỏ không đổi.

- Mở bình thường: chạy dữ liệu giả như v32, không tải Firebase.
- `?kho=emu&rt=9000&fs=8080`: nối **Firebase giả lập** (`demo-gieo`, 127.0.0.1). Lớp nối không chứa cấu hình thật.

| File | Việc |
|---|---|
| `noi_kho.v1.js` | Một hàm cho mỗi điểm, gọi `UnitEngine` |
| `noi_vo.v1.js` | Bọc hàm của màn bán |
| `noi_kho_man.v1.js` | Thay hàm giả trong khung Kho |
| `pos_goc.v1.js` | Tính định mức, **nguyên văn** từ `posgieo.html` (sinh bằng `node tools/noi_kho/trich.js`) |

Dựng lại v33: `node tools/noi_kho/dung_v33.js`. Kiểm: `tools/noi_kho/e2e_noi_kho.js` (15 ca, cách chạy ở đầu file).

## Đã nối

| Điểm của vỏ | Hàm lớp nối | Engine | Kiểm trên emulator |
|---|---|---|---|
| Thanh toán (tiền mặt, CK, tính riêng) | `banHang` | `sale.sell` | Có (tiền mặt) |
| Bổ sung bill thiếu (chọn ngày) | `banHang` | `sale.sell` + `businessDate` | Có («không trừ tồn»; «có trừ» chưa) |
| Xoá đơn | `huyBill` | `sale.cancel` | Có |
| Đóng ngày | `ketCa` | `sale.flush`, `sale.syncStock` | Có (`ketCa`, chưa bấm qua màn đóng ngày) |
| Quét mã | `timMa` | `codes.find` | **Chưa** |
| Mở tem | `moMa` | `lifecycle.openSealed` | Có |
| Báo hết | `baoHet` | `lifecycle.finish` / `finishAtomic` | Có (mã đo dung tích) |
| Huỷ mã (có tem) | `huyMa` | `lifecycle.requestDiscard` | Có (mã chưa mở) |
| Đổ ly | `huyDoUong` | `consume.allocate`, `ledger.apply`, `prep.wasteQty` | Có |
| Tìm lại mã mất | `timLai` | `lifecycle.markFound` | **Chưa** |
| In lại tem, đánh dấu đã in | `inLai`, `daIn` | `codes.reprint`, `containers.annotate` | **Chưa** |

## Chưa nối (việc lúc 4h) — bấm vào báo «Chưa nối kho», không ghi gì

| Điểm | Lệnh engine đã có |
|---|---|
| Nhận hàng | `ledger.apply` + `lifecycle.createFromReceipt` |
| Kiểm kê, báo mất tem | `ledger.apply`, `anomaly.log` |
| Hao hụt không tem, hao hụt bán thành phẩm | `ledger.apply`, `prep.wasteQty` |
| Châm quầy | `ledger.transfer` |
| Nấu mẻ, hoàn thành, huỷ mẻ, đối chiếu NL | `prep.createBatch` / `finishBatch` / `claimCancel` / `recon*` |

**Đếm đầu ca, cân cuối ca, kết ca ở màn Ca** vẫn chạy dữ liệu giả và **không báo gì** — lệnh engine đã có (`shift.*`, `prep.countCommitLine`).

## Engine3 chưa có

| Điểm | Ghi chú |
|---|---|
| Bổ sung topping vào bill đã bán | Vỏ vẫn đổi bill, lớp nối báo «chưa ghi kho» |
| Trừ tồn quầy khi bán | `locationStock` không đổi theo lượng bán |

## Còn là dữ liệu giả (ngoài phạm vi kho)

Menu và giá, nhân viên và PIN, ca, khách và tem tích, chi phí, máy in, chuyển khoản. `id` món của vỏ (`ts`, `mt`…) phải trùng khoá định mức `togo:<id>`.

## Lưu ý khi làm app thật

1. Máy phải **nghe** `active_units_gieogieo` (lớp nối đã làm). Không nghe thì báo hết bị từ chối «Mã chưa chốt nhưng không còn số RT».
2. Xoá đơn: vỏ gỡ đơn khỏi danh sách ngay. App thật nên gọi `huyBill` trước, được nhận rồi mới gỡ (đang cân mẻ thì engine từ chối).
3. Đường dẫn mới đang chỉ đúng cho `gg01`.
