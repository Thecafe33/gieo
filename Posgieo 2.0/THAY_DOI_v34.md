# Posgieo 2.0 — bản v34 (tối ưu giao diện), chờ duyệt

File thử: `chay_thu/thu_posgieo_moi_v34.html`. Bản v32 (đã duyệt) và v33 (nối kho) giữ nguyên.
Dựng lại: `node tools/giao_dien_moi/dung_v34.js`. Luồng, bố cục, màu, phông không đổi.

## Đã đổi

| # | Chỗ | Trước | Sau |
|---|---|---|---|
| 1 | Giỏ hàng, topping, chọn đá, chọn quà và các hộp đặt thấp | Dính đáy / sát đáy, trượt lên | Giữa màn hình, bung nhẹ |
| 2 | Chữ xám nhạt | Nhiều chỗ khó đọc (tương phản 1,9–3,5) | Xám đậm hơn |
| 3 | Chữ dưới 13px | 9–12,5px | Nâng lên 11–13px |
| 4 | Nút + − trong giỏ, «Sửa đá», «Thêm món», ✕ nhỏ | Vùng bấm 27–34px | Vùng bấm khoảng 44px, hình giữ nguyên |
| 5 | Nút danh mục, nút đóng, «Tìm», nút tem trong Kho | Cao 36–42px | Cao 44px |
| 6 | Ô nhập (SĐT, PIN, ghi chú, tìm bill) | Phải chạm đúng dòng chữ | Chạm cả khung là vào ô |
| 7 | Cảm ứng | Có thể phóng to khi chạm đúp, bôi đen chữ khi giữ, kéo xuống tải lại trang | Đã chặn |
| 8 | Nhấn nút | Chỗ có chỗ không | Nút nào cũng lún nhẹ |
| 9 | Nền mây (thanh bên) | Làm nhoè + lớp hạt, nặng máy | Chuyển màu mềm, không làm nhoè |

Số 1 làm theo luật «mọi popup đều phải nằm giữa màn hình». Muốn hộp nào về đáy như cũ thì nói tên hộp đó.

## Đã đo (khổ 412×860, 23 màn)

| | v33 | v34 |
|---|---|---|
| Vùng bấm dưới 44px | 78 | 10 (đều là ô nhập, đã xử lý bằng mục 6) |
| Chữ dưới 13px | 137 | 37 (giờ trên biểu đồ, số đếm, nhãn nhỏ 11–12,5px) |
| Chữ tương phản thấp | 110 | 8 |

`tools/giao_dien_moi/e2e_cham.js` 30/30 (chạm thật, 3 cỡ màn) · `VO=v34` `tools/noi_kho/e2e_noi_kho.js` 15/15.

Chưa thử trên máy Android thật, nên chưa biết mượt hơn bao nhiêu.
