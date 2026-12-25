# Điểm nối vỏ Quản lý Gieo mới (v8)

Bản chạy thử `chay_thu/thu_quanlygieo_moi_v8.html` = vỏ v6 + lớp nối (`node tools/noi_ql/dung_ql_v7.js`) rồi bỏ mục Vị trí (`node tools/noi_ql/dung_ql_v8.js`).
Lớp nối chỉ chạy khi mở với `?kho=emu&rt=<cổng>&fs=<cổng>` (Firebase giả lập).

| File | Việc |
|---|---|
| `ql_noi.v1.js` | khởi động, chọn điểm bán (đổi điểm thì nạp lại trang), danh mục nguyên liệu |
| `ql_po.v1.js` | Đặt hàng: đơn, phiếu nhận, sửa phiếu 3 bước, gợi ý đặt |
| `ql_kho.v1.js` | Kho ▸ Danh mục: nguyên liệu, bán thành phẩm |
| `ql_vt.v1.js` | Kho ▸ Danh mục: Bì cân, Đếm |
| `ql_tra.v1.js` | Kho ▸ Tra cứu & sổ, ô tìm mã |
| `ql_xl.v1.js` | Kho ▸ Cần xử lý |
| `ql_mon.v1.js` | Món & ưu đãi ▸ Món, Topping |
| `ql_km.v1.js` | Món & ưu đãi ▸ Bao bì, Khuyến mãi |
| `ql_cai.v1.js` | Cài đặt |
| `ql_goc.v1.js` | sinh tự động (`tools/noi_ql/trich_ql.js`): đường ghi nguyên văn của `quanlygieo.html` |

Kiểm: `tools/noi_ql/e2e_ql_po.js`, `e2e_ql_kho.js`, `e2e_ql_vt.js`, `e2e_ql_tra.js`, `e2e_ql_xl.js`, `e2e_ql_mon.js`, `e2e_ql_km.js`, `e2e_ql_cai.js`, `e2e_ql_noinot.js` (các phần nối đợt cuối 23/12).

## Đặt hàng
- Gợi ý đặt: chốt tồn theo bill (`sale.syncStock`), lượng dùng = sổ kho (nấu, hao) **cộng** dòng bán trong bill engine3.
- Đổi giá trên đơn: ghi mốc giá + giá hiện tại + tính lại giá mẻ, đúng như bản cũ.
- Tiền trả nhà cung cấp chỉ xem; ghi ở `manage` (phần `manage` chưa nối).

## Kho ▸ Danh mục
- Nguyên liệu: tạo, sửa (ghi mốc giá, tính lại giá BTP), chỉnh tồn, ngừng dùng, lịch sử, xem tem. Form có đủ: vật tư bao bì (không cho tem từng gói), quản lý tồn kho, nhiều quy cách + chọn đơn vị đếm (quy cách đầu danh sách = quy cách chính, giá nhập theo nó), tỉ trọng (ml / l), bì bao gói gốc, tối đa 5 dụng cụ cân theo thứ tự chọn. «In tem» làm bên POS.
- Xoá hẳn (⋮): chỉ món chưa từng dùng — mọi quán không còn tồn, không tem, không dòng sổ kho, không trong đơn đặt, công thức hay bao bì; còn lại dùng «Ngừng sử dụng».
- BTP: tạo, sửa công thức (ghi lịch sử công thức), ngừng dùng, lịch sử, xem lô.
- Lịch sử = sổ kho + lượng bán 14 ngày đọc từ bill.

## Kho ▸ Bì cân, Đếm
- Dụng cụ đựng, bì bao gói: thêm, sửa, xoá (dụng cụ đang dùng thì gỡ khỏi BTP / nguyên liệu trước). Ảnh: giữ ảnh cũ khi sửa; chưa chọn ảnh mới, xoá mẫu không xoá file ảnh.
- Cả quán một kho (23/12): không còn quy tắc refill, tồn theo vị trí, vị trí kho.
- Đếm đầu ca / cuối ca theo từng nguyên liệu.
- Không bày «ngưỡng lệch khi đếm» của vỏ: POS mới không đọc số đó.
- Không làm (24/12): công tắc đối chiếu «đã dùng so với bill» (`varianceCheck`) — đếm ly và đếm tem của engine 3 đã đối chiếu với bill.

## Kho ▸ Ly

- Lệch hôm nay và số còn của từng món; mỗi lượt đếm một bảng đầu, nhập, bán, hỏng, đếm, lệch (7 ngày gần nhất, tối đa 12 lượt).
- Công tắc «Món được đếm là ly» (ghi `demLy` trên nguyên liệu). Lệch quá 2 cái hiện ở Cần xử lý ▸ Vụ lệch, bấm «Đã xem» để gỡ.

## Kho ▸ Tra cứu & sổ
- Tem: 6 nhóm; phần còn của tem đang mở đọc từ RT. Sửa lượng còn, «đã xem», khôi phục gói báo hết oan — đều qua engine.
- Lô: sửa sản lượng mẻ (`prep.editYield`), sửa hạn, khôi phục lô báo hết nhầm, tỷ lệ bỏ 30 ngày.
- Sổ: biến động NL / BTP (sổ kho + lượng bán theo bill 14 ngày), phiếu nhận, phiếu kiểm kho.
- Xem «Tất cả»: chỉ đọc tem / lô của điểm đầu tiên, không có phần còn RT và lượng bán.
- Bill ↔ Tem: chọn ngày, gõ mã bill. Đọc phần đã trừ ngay trên bill (`truKho` / `thieu` / `can` và lượt trừ bổ sung `boSungCua`), không dùng `order_stock_traces` của app cũ. Bấm mã để xem tem / lô. Chỉ xem, từng điểm.
- Cấp lại mã làm bên POS (app cũ cũng không cấp lại ở quản lý).

## Kho ▸ Cần xử lý
- Thiếu hàng (dưới ngưỡng / âm), lô và tem sắp / quá hạn.
- Chờ duyệt: phiếu kiểm kho (đúng `approveStockCount` / `rejectStockCount` của app cũ), báo mất tem.
- Lệch tem 7 ngày: mở sổ, tính lại tồn theo mã.
- Vụ lệch 14 ngày (tranh chấp, bị phản đối): bằng chứng, giữ, phân lại, lỗi định mức, miễn.
- BTP âm 14 ngày: xác nhận bù, xử lý tay, đã xem, khai «loại được bù khi hết» (đúng `btpAm*` của app cũ).
- Lệch theo lô: mẻ 7 ngày ra lệch công thức từ 5% trở lên, chỉ xem và mở lô. Ngưỡng 5% là `LO_LECH_PCT` trong `ql_xl.v1.js`.
- Lệch định mức: đề xuất đang chờ, áp dụng (ghi đè công thức, nhớ giá trị cũ) hoặc từ chối. «Tính đề xuất định mức từ các lần đếm» (30 / 60 / 90 ngày) dùng `thDoiChieu` của app cũ, lượng bán lấy thêm từ bill; không tự chạy, quản lý bấm mới tính.
- Kết quả cân tự động: vụ Engine 2 trong 7 ngày, xem căn cứ. Chỉ đọc.
- Engine 3 tự làm (24/12): mốc «lệch định mức» tự đặt lại khi định mức đổi (`duty.recipeSig`); không còn bước xác nhận mọi máy đã cập nhật (hệ mới không có máy bản cũ). Vụ bị phản đối quá 7 ngày máy chủ tự đóng khi bật «Công việc tự động».

## Món & ưu đãi
- Món: sửa đúng nhánh quầy đang đọc (`menu_togo_gieogieo`, trống thì `menu_gieogieo`); giá M / L, nhóm, màu, khách tự chọn topping; công thức size M / L qua `saveRecipe` (có mốc lịch sử); xem lịch sử; xoá món. Không có nút «Đang bán» (dữ liệu cũ không có trường này).
- Topping: tên, giá bán (`priceTogo`), công thức mẻ (`saveToppingRecipe`).
- Bao bì: ô chọn vật tư chỉ liệt kê món đã bật «Vật tư bao bì» (25/12; app cũ liệt kê mọi nguyên liệu). Món khai từ trước mà chưa bật vẫn giữ và vẫn bị trừ, đầu tab có dòng nhắc.
- Bao bì: bộ theo size, ngoại lệ theo món, quy tắc theo vật tư (kèm danh sách topping kích hoạt), túi & khay theo đơn (bảng số ly × đá chung / riêng), bảng thử số ly. Công thức túi ghép cặp đời cũ (`packaging_bagging_rules`) không nối: hệ mới bắt đầu bằng bảng.
  Các màn không có trong vỏ cũ (Theo vật tư, Bill ↔ Tem, tính đề xuất định mức, popup gợi ý bán): chủ dự án duyệt 23/12.
- Khuyến mãi: mua X tặng Y, giảm theo số ly, tặng topping; gợi ý bán (bật / tắt, số gợi ý, thứ tự loại, mời nâng size), luật mời thêm, cặp món – topping, topping đẩy bán / loại trừ, hiệu quả 7 / 30 / 90 ngày, dựng lại bảng topping hay chọn (60 ngày). Chiến dịch: chủ dự án bỏ (23/12).
  Không làm (24/12, quầy dùng mặc định): ngưỡng cảnh báo theo thói quen khách, số tem của gợi ý tem, dựng lại hồ sơ khách (hệ mới không dùng dữ liệu cũ).

## Cài đặt
- Cửa hàng: sửa tên / địa chỉ, đổi mã đăng nhập, ngừng / mở lại, thêm quán (cùng các bước app cũ), tiếp tục thiết lập, kiểm và đồng bộ danh mục.
- Quy trình ca (theo từng quán): checklist đầu / cuối ca, lý do hao hụt, dung sai và tiền giữ lại.
- Tự động: công việc tự động (`_automation_config`) và cân lệch (`_engine2`). Cần bộ xử lý nền; trên emulator chỉ kiểm được dữ liệu ghi xuống.
- Nhật ký: 100 thao tác mới nhất hoặc theo ngày, tìm theo mã.
- Sổ quầy (cùng tab Nhật ký): mở két tay và in lại tem, bill theo ngày của quán đang chọn; bill in lại từ 3 lượt được nêu tên. Chỉ xem.

## Xuất dữ liệu (23/12)
Cài đặt ▸ Nhật ký & xuất: Bản gọn / Bản đầy đủ / Bằng chứng kho, dựng bằng mã của quanlygieo đang chạy (`ql_xuat_goc.v1.js`, sinh bằng `node tools/noi_ql/trich_xuat.js`), ghép thêm dòng trừ kho của lõi bán mới và đọc đơn ở đường năm / tháng / ngày. Kiểm: `tools/noi_ql/e2e_ql_cai.js`.

**Lưu ý:** `ql_goc.v1.js` đã được sửa thẳng ở hai đợt review 4, 5 — chạy lại `trich_ql.js` sẽ **mất các sửa đó**. Cần chuyển các sửa vào chỗ khác trước khi sinh lại.

## Chưa nối
Phía `manage`: ghi tiền trả nhà cung cấp. Giá vốn / lãi lỗ ở `manage` đã đọc bill engine3 (`lai_lo.v8.js`), chưa chạy lại kiểm ở đợt này.
