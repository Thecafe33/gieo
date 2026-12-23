# Điểm nối vỏ Quản lý Gieo mới (v7)

Bản chạy thử `chay_thu/thu_quanlygieo_moi_v7.html` = vỏ v6 + lớp nối, dựng bằng `node tools/noi_ql/dung_ql_v7.js`.
Lớp nối chỉ chạy khi mở với `?kho=emu&rt=<cổng>&fs=<cổng>` (Firebase giả lập).

| File | Việc |
|---|---|
| `ql_noi.v1.js` | khởi động, chọn điểm bán (đổi điểm thì nạp lại trang), danh mục nguyên liệu |
| `ql_po.v1.js` | Đặt hàng: đơn, phiếu nhận, sửa phiếu 3 bước, gợi ý đặt |
| `ql_kho.v1.js` | Kho ▸ Danh mục: nguyên liệu, bán thành phẩm |
| `ql_goc.v1.js` | sinh tự động (`tools/noi_ql/trich_ql.js`): đường ghi nguyên văn của `quanlygieo.html` |

Kiểm: `tools/noi_ql/e2e_ql_po.js`, `e2e_ql_kho.js`.

## Đặt hàng
- Gợi ý đặt: chốt tồn theo bill (`sale.syncStock`), lượng dùng = sổ kho (nấu, hao) **cộng** dòng bán trong bill engine3.
- Đổi giá trên đơn: ghi mốc giá + giá hiện tại + tính lại giá mẻ, đúng như bản cũ.
- Tiền trả nhà cung cấp chỉ xem; ghi ở `manage` (phần `manage` chưa nối).

## Kho ▸ Danh mục
- Nguyên liệu: tạo, sửa (ghi mốc giá, tính lại giá BTP), chỉnh tồn, ngừng dùng, lịch sử, xem tem. Trường không có trên form (tỉ trọng, mẫu bì nguyên gói, quy cách phụ) giữ nguyên khi sửa.
- BTP: tạo, sửa công thức (ghi lịch sử công thức), ngừng dùng, lịch sử, xem lô.
- Lịch sử = sổ kho + lượng bán 14 ngày đọc từ bill.
- Chưa có trên form vỏ: nguyên liệu «vật tư bao bì», chọn đơn vị kiểm kê khác quy cách, tỉ trọng, mẫu bì nguyên gói, nhiều dụng cụ cân, in tem, xoá hẳn.

## Chưa nối
Kho (Bì cân, Vị trí, Đếm, Cần xử lý, Tra cứu & sổ) · Món & ưu đãi · Cài đặt — màn hiện dòng «chưa nối», không hiện số ví dụ.
