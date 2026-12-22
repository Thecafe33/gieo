# Chốt màn hình Quản lý Gieo 2.0

**22/12/2026 · Quyết định cho bản mới** · Đối chiếu nhánh `Phan-tach-unit-engine` tại `54dcfa1`.

**Giữ một app Gieo riêng cho đặt hàng, kho và cấu hình bán hàng.** Mở thẳng **Đặt hàng**. Chủ quán dùng `manage` để xếp ca và kết tháng, kể cả khi có khoản cần sửa. Chỉ mở Gieo khi cần tác động vào hàng, công thức hay quy tắc tại quầy. Như vậy chủ quán làm được hai trong ba việc ở nơi quen dùng, còn việc đặt hàng cách một lần bấm từ đó.

Chủ quán xác nhận tháng qua rất ít mở `quanlygieo`, chủ yếu kết tháng, đặt hàng và xếp ca, còn lại dùng `manage`. Chưa rõ tần suất đặt hàng và xếp ca, ai khác dùng từng app và thiết bị thực tế. Phân công dưới đây là thiết kế đề xuất. Không suy ra màn ít mở thì có thể bỏ dữ liệu của nó.

Đề bài mới thay hướng “đổi giao diện, giữ ruột” trong kế hoạch 20/12. Bản quản lý v1 chỉ có hai màn Hôm nay dùng số mẫu. POS v20 đã thử được các thao tác, chưa có nghiệp vụ thật. **Dựng vỏ trước, dùng dữ liệu mới từ đầu, không chuyển lịch sử, số dư, cấu hình hay kết quả học cũ.** Không cắt app đang chạy. Các tên dữ liệu bên dưới chỉ để truy nguyên việc cũ.

## Menu chốt để dựng vỏ

| App | Menu và đường đi |
|---|---|
| Quản lý Gieo | **Đặt hàng** (mặc định) → gợi ý, tạo đơn, theo dõi nhận, sửa phiếu. **Kho** → Cần xử lý, Tra cứu & sổ, Danh mục. **Món & ưu đãi** → Món, Topping, Bao bì, Khuyến mãi. **Cài đặt** (bánh răng) → Cửa hàng, Quy trình ca, Tự động, Nhật ký & xuất dữ liệu. Đầu trang có điểm bán và chuông mở Kho → Cần xử lý. |
| `manage` | **Tổng quan** (thêm lối tắt Đặt hàng khi chọn một điểm Gieo), Mục tiêu, Điểm hoà vốn, COGS, Chi phí, Tài sản, Tiền mặt, Chờ xử lý Gieo, **Tổng kết tháng**, Điểm-tem, Bảo mật, Nhân viên, **Lịch làm việc**, Chấm công, Bảng lương. Giữ tiện ích riêng từng quán. |
| POS Gieo | **Bán hàng** → thanh toán, khách, tem thưởng, gợi ý. **Đơn & doanh thu** → lịch sử, chi tiết, in lại, huỷ có quyền, bổ sung bill. **Ca làm việc** → vào ca, việc cần làm, chấm công, giao ca, kết ca và đóng ngày. **Chi phí**, **Quỹ & két**. **Kho** → Nhận hàng, Kiểm kê, Refill, Hao hụt, Nấu chế biến, Quét mở/hết, Tem kho, Báo mất tem. **Thiết bị & cửa hàng** → máy in, đăng nhập điểm bán. |

Giao diện hẹp dùng ba mục chính và bánh răng. Giao diện rộng dùng cùng các mục ở cột trái. Không dựng tiếp hai trang Hôm nay ở v1. Chi tiết đơn mở từ danh sách, cảnh báo mở đúng hồ sơ. Mọi thao tác ghi phải có điểm bán cụ thể. “Tất cả” chỉ để xem.

## Quyết định cho 49 mục của `quanlygieo.html`

Theo thứ tự `NAV_SECTIONS`. Mỗi số là một mục, dòng có chữ cái tách phần đi nơi khác. Cột đầu ghi tab con hoặc khối chức năng khi không có tab. **Giữ** và **Tinh gọn** đều ở Quản lý Gieo mới. NL là nguyên liệu, BTP là bán thành phẩm, COGS là giá vốn hàng bán.

### Hôm nay, báo cáo và vận hành

| Mục cũ và chức năng | Quyết định và nơi đến | Lý do, phụ thuộc và rủi ro |
|---|---|---|
| 1. **Hôm nay · Sức khoẻ quán** `today`<br>Bill trực tiếp, số bán, giờ công theo giờ, tiền, hoà vốn, thu hồi vốn, nhắc chốt. Có chế độ tất cả quán. | Chuyển sang Manage → Tổng quan | Xem số các quán cùng nơi. Ngày bán, giờ công và lãi ngày phải cùng mốc, thiếu nguồn không hiện 0. |
| 1a. Luồng kho, mẻ và chuông cảnh báo | Tinh gọn → Kho / Cần xử lý | Chỉ hiện việc có hành động, lấy từ tồn và lô. Bỏ thẻ theo dõi lặp nhưng vẫn báo hết hạn. |
| 2. **Tự động & Engine 2** `auto`<br>Công việc tự động, người phụ trách, hộp thư Chờ duyệt chi / Đang xử lý / Đã có kết quả / Tồn trước ngày áp dụng, tổng hợp 7 ngày | Tinh gọn → Cài đặt / Tự động | Giữ người chính, dự phòng, ngưỡng, chế độ thử hoặc thật và tình trạng chạy. Hồ sơ kho về Kho, chi về Manage. Nếu bộ xử lý ngừng phải hiện việc gốc. Bỏ nhóm tồn trước mốc cũ. |
| 2a. Engine 2 → kết quả, căn cứ, POS / việc đang xử lý, học & tự hiệu chuẩn, thiết lập | Tinh gọn → Tự động / Hao hụt | Giữ công tắc, ngày áp dụng, máy đã sẵn sàng, việc cân và giải thích kết quả. Bỏ bảng học chi tiết khỏi menu. Tắt mặc định để tránh giao cân hoặc quy sai khi thiếu dữ liệu. |
| 3. **Hôm nay · Vận hành** `todayops`<br>Checklist, tiền mặt, NL sắp hết, BTP, NL đang dùng, bill | Tinh gọn → Kho / Cần xử lý | Giữ thiếu hàng, mẻ và việc ca bị kẹt. Xem tiền, bill tại Manage. Không đếm một cảnh báo hai lần. |
| 4. **Sức khỏe tài chính** `health`<br>Hôm nay / 7 ngày / Tháng / Năm / Tuỳ chọn. Bán, giá vốn, công, hao hụt, lãi, chốt và mở lại | Chuyển sang Manage → Tổng quan, Điểm hoà vốn, Tổng kết tháng | Dùng chung sổ ngày. Phần gán lại hao hụt phải mở hồ sơ Kho, sai người sẽ ảnh hưởng lương. |
| 5. **Báo cáo kỳ** `report`<br>Tuần trước, sau, so kỳ, chẩn đoán, món bán chạy. Tất cả điểm có so tuần và tháng | Chuyển sang Manage → Tổng quan / So kỳ | Dùng bộ chọn kỳ hiện có. Bỏ chẩn đoán dựa vào ghi chú ngày đã ngừng, tránh kết luận từ dữ liệu trống. |
| 6. **Phân tích bán hàng** `mix`<br>Hôm nay / 7 ngày / Tháng này / Tuỳ chọn. Món, nhóm, size, topping, chưa bán, theo ngày | Chuyển sang Manage → Tổng kết tháng / Bán hàng | Giữ bán chạy, chậm, chưa bán và lọc kỳ từ Tổng quan. Cần dòng món, danh mục và giá vốn đúng ngày, thiếu sẽ sai lãi món. |
| 7. **Khách hàng** `customer`<br>Hôm nay / 7 ngày / 30 ngày / Tuỳ chọn. Tất cả, quay lại, thân thiết, nguy cơ, món và lịch sử ghé | Bỏ màn phân tích khách | Không phục vụ ba việc chính. Đây là phân nhóm từ bill. POS vẫn tích tem, Manage giữ chỉnh quyền lợi. Mất phân tích quay lại, không xoá hồ sơ chung. |
| 8. **Tổng kết tháng** `thangket`<br>Tóm tắt chủ quán, việc cần quyết định, chi tiết kế toán / nhân sự / kho / bán hàng, xuất báo cáo, so các điểm | Chuyển sang Manage → Tổng kết tháng / Gieo | Chủ muốn kết trọn tháng ở đây. Phải thêm tạm tính, chốt, mở lại, đối chiếu phiên bản. Hiện Manage chỉ nghe số chốt Gieo. |
| 8a. Công, thưởng, phạt, quán chịu, thực nhận, lệch két, phiếu lương từng người / cả nhóm | Chuyển sang Manage → Bảng lương, mở từ Tổng kết tháng | Liên kết vụ lệch và điều chỉnh theo người, tháng, điểm. Tách số đề xuất, số duyệt và tiền đã trả. Tránh tính hai lần hoặc tự trừ khi chưa xác minh. |
| 9. **Sức khoẻ NL_BTP** `nlbtp`<br>Theo kỳ, giá vốn, hao hụt, lệch định lượng theo lô | Tinh gọn → Kho / Cần xử lý → Lệch theo lô | Xem lượng và tiền theo lô, mở sổ gốc. Tỷ lệ tổng ở Manage. Cần giá tại lúc phát sinh để tránh định giá lại. |
| 10. **Chi phí** `entry:exp`<br>Cố định / biến đổi / mua hàng, khoản chưa trả, chờ duyệt, chờ số thật, ngày / kỳ, danh mục, phương thức trả | Chuyển sang Manage → Chi phí / Gieo | Bổ sung nhập, sửa, phân bổ, thanh toán và cấu hình cho POS. Liên kết phiếu nhận để mua hàng không bị trừ thêm ngoài giá vốn. |
| 11. **Tiền mặt** `entry:cash`<br>Ngày, đoạn ca, đếm két, mở két, giao tiền, lịch sử, thực nhận, bill sau đóng, ngày treo | Chuyển sang Manage → Tiền mặt và Chờ xử lý Gieo | Một nơi xác nhận, ghi bù sổ doanh thu và đóng hành chính. Cần số giao, bill muộn, lý do và lịch sử để tránh nhận thiếu hoặc ghi đôi. |
| 11a. Dung sai đối soát, dung sai giao ca, tiền giữ lại hôm sau | Tinh gọn → Cài đặt / Quy trình ca | POS dùng lúc mở và giao ca. Đặt theo quán, không lấy nhầm mức của điểm khác. |
| 12. **Lịch sử bill** `bills`<br>Khoảng ngày, tìm kiếm, danh sách, chi tiết, xác nhận chuyển khoản, xoá và hoàn kho | Chuyển sang POS → Lịch sử đơn | Chỉ một đường huỷ có quyền, ghi lý do. Đối chiếu tồn, tiền sau chốt và tem thưởng, vì thao tác cũ không tự thu hồi hết quyền lợi. Manage tra cứu từ bill. |

### Kho

| Mục cũ và chức năng | Quyết định và nơi đến | Lý do, phụ thuộc và rủi ro |
|---|---|---|
| 13. **Tổng quan** `kho2:dash`<br>Việc tồn, tem, lô, mức trừ theo thứ tự nhập | Tinh gọn → Kho / Cần xử lý | Gộp với cảnh báo Hôm nay. Phân biệt không có việc với không đọc được kho. |
| 14. **Đặt & nhận hàng** `kho:po`<br>Đơn đặt hàng, gợi ý Đơn thứ Hai / Đặt lẻ hôm nay, tạo, huỷ, đóng phần còn lại. Phiếu nhận, sửa phiếu | Giữ → Đặt hàng | Việc chủ còn dùng. Hiện tồn, hàng đang về, nhu cầu, quy cách, giá và số còn thiếu. Sửa phiếu phải khớp đơn, tồn, tem và sổ. Thiếu lịch sử vẫn cho đặt tay. |
| 14a. Nhập nhanh, nhận thực tế, nhận từng phần, hàng hỏng, nhận tự do | Chuyển sang POS → Kho / Nhận hàng | Nhận tại quầy, sinh tem một lần. Đường nhập nhanh cũ bị chặn cho hàng theo tem vì cộng tồn không sinh mã. |
| 14b. Ghi tiền đã trả theo phiếu nhận | Chuyển sang Manage → Chi phí / Mua hàng | Đặt hàng hiện trạng thái và mở đúng phiếu bên Manage. Dùng mã phiếu duy nhất để không ghi chi hai lần. |
| 15. **Kiểm kê** `kho:stockcount`<br>Chờ duyệt / Đếm đầu, cuối ca / Cài đặt | Giữ → Kho / Kiểm kê | Duyệt hoặc từ chối phiếu, hàng mất, chọn thứ cần đếm và ngưỡng NL, bao bì. POS đếm và gửi. Phiếu chờ không sửa tồn. |
| 16. **Refill & vị trí** `kho:refill`<br>Quy tắc refill / Tồn theo vị trí / Vị trí kho | Tinh gọn → Kho / Danh mục → Vị trí | Giữ nguồn, đích, mức cần, thời điểm, chặn kết ca và điều chỉnh có lý do. POS chuyển hàng. Sai vị trí gây thiếu giả hoặc kẹt ca. |
| 17. **Tem NL** `kho2:items`<br>Cần xem lại / Quá hạn / Chưa dán / Chưa mở / Đang mở / Đã báo hết | Tinh gọn → Kho / Tra cứu & sổ → Tem | Ba nhóm đầu vào hàng chờ. Giữ lịch sử, xác nhận, sửa lượng và khôi phục có quyền. POS quét và in. Cấp lại tem không được tăng tồn. |
| 18. **Lô BTP** `kho2:prep`<br>Hôm nay + đang dùng / Chỉ đang dùng / Hết hạn, báo hết / Tỷ lệ bỏ & lô huỷ | Tinh gọn → Tra cứu & sổ → Lô | Giữ lọc, sửa sai sản lượng, hạn và lịch sử có kiểm soát. POS nấu và huỷ. Không tự hồi lô đã hết hạn. |
| 19. **Tra cứu** `kho2:search`<br>Tìm mã tem hoặc lô | Tinh gọn → ô tìm chung của Kho | Mở hồ sơ gốc, kèm điểm và loại mã. Tránh nhầm hai lô trùng mã ngắn. |
| 20. **Sổ kho** `kho:history`<br>Biến động NL / Phiếu nhận / Kiểm kho / Bán thành phẩm. Lịch sử từng loại lọc Tất cả, Vào, Ra, Hao hụt, Điều chỉnh | Giữ → Kho / Tra cứu & sổ | Cần lần từ chênh lệch về giao dịch và người làm. Ghi rõ khi chỉ tải một phần, không cộng lại phiếu đã có giao dịch. |
| 21. **Sổ lệch tem** `kho:solech`<br>Khoản không gắn được tem, tính lại tồn theo mã | Tinh gọn → Kho / Cần xử lý → Lệch tem | Giữ khoản chưa giải thích và đối soát theo tem. Bỏ nút chuyển đổi số tồn cũ hàng loạt, vì có thể ghi đè số mới. |
| 22. **Đối chiếu BTP âm** `kho:btpam`<br>Âm BTP, khai món bù, xác nhận, xử lý tay, bỏ qua | Giữ → Kho / Cần xử lý → BTP âm | POS báo loại bù, chủ kiểm tra tỷ lệ và gắn đúng giao dịch. Phải cập nhật cả thiếu và bù để tránh tính hao hụt đôi. |
| 23. **Nguyên liệu** `kho:items`<br>Tất cả, dưới ngưỡng, âm. Quy cách, giá theo ngày, theo dõi tem, nhóm dễ nhầm, tồn và lịch sử | Giữ → Kho / Danh mục → Nguyên liệu | Nguồn đặt hàng, nhận, cân và tính giá. Khóa đơn vị đã dùng, ngừng sử dụng thay vì xoá lịch sử. |
| 24. **Bán thành phẩm** `kho:prep`<br>Công thức mẻ, sản lượng, hao hụt, hạn, hướng dẫn, dụng cụ, nhóm dễ nhầm, tồn | Giữ → Kho / Danh mục → Bán thành phẩm | POS nấu, trừ NL và tính giá mẻ. Lưu phiên bản để đổi sản lượng không đổi giá vốn quá khứ. |
| 25. **Dụng cụ đựng** `kho:vessels`<br>Dụng cụ đựng / Bì bao gói gốc, biến thể và ảnh | Tinh gọn → Kho / Danh mục → Bì cân | Dùng chung danh sách, phân biệt loại bì và trọng lượng. POS và bộ giao cân cần bì đúng, sai bì tạo lệch giả. |
| 26. **Lý do hao hụt** `kho:wastereasons`<br>Thêm, bật, tắt lý do | Tinh gọn → Cài đặt / Quy trình ca | POS cần danh sách lúc báo hao hụt. Tắt lý do vẫn phải đọc được phiếu đã dùng lý do ấy. |
| 27. **Tóm tắt ngày & vụ lệch** `kho:duty`<br>Tóm tắt ngày / Vụ lệch (Cần xử lý, Tất cả), phản đối, giữ, phân lại, đặt lại mốc, xác nhận máy | Tinh gọn → Kho / Cần xử lý → Vụ lệch | Giữ bằng chứng và người quyết định. Mốc và xác nhận máy về Tự động. Không coi người phát hiện là người gây lệch, không dùng nút Đã xem để đóng vụ. |

### Nhân sự, menu và khuyến mãi

| Mục cũ và chức năng | Quyết định và nơi đến | Lý do, phụ thuộc và rủi ro |
|---|---|---|
| 28. **Nhân viên** `entry:nv`<br>Hồ sơ, PIN, trạng thái, vai trò, hình thức và lịch sử lương | Chuyển sang Manage → Nhân viên / Phân công Gieo | Giữ vai trò pha chế và điều khoản cả lương cứng. POS nhận diện đúng người. Ngừng tại Gieo không vô hiệu hoá người đang làm cho quán khác. |
| 29. **Lịch làm việc** `entry:lich`<br>Lịch ngày, tổng quan, xếp nhiều ngày theo thứ, nghỉ, sửa và xoá | Chuyển sang Manage → Lịch làm việc / điểm Gieo | Chủ còn xếp ca. Thêm chọn điểm, sao chép tuần, báo trùng và sửa ca thiếu lịch. Sửa ngày cũ phải tính lại công và lãi. |
| 30. **Chấm công** `entry:chamcong`<br>Ca theo ngày, thiếu giờ ra, thêm, sửa, xoá, ngưỡng trễ | Chuyển sang Manage → Chấm công / Gieo | POS ghi vào và ra. Manage sửa có lý do, đối chiếu lịch. Xử lý ca qua đêm, tránh cộng giờ treo. |
| 31. **Lương** `entry:luong`<br>Giờ, tăng ca, lương cứng, chi tiết người, dùng công thực tế khi tính chi phí | Chuyển sang Manage → Bảng lương / Gieo | Hiện Manage chỉ tham khảo giờ Gieo. Tính theo lịch, công và mức đúng ngày. Thiếu lịch phải báo, không coi là 0. |
| 32. **Quản lý Menu** `mn`<br>To Go / Toppings. Tại quán bị ẩn | Giữ → Món & ưu đãi / Món, Topping | Giữ giá, size, nhóm, tuỳ chọn và trạng thái bán dùng cho POS. Bỏ Tại quán và nhánh đồ ăn ẩn. Đổi mã tuỳ tiện sẽ đứt công thức. |
| 33. **Định mức món** `kho:recipe`<br>Định mức theo món và size, NL, BTP, topping, lịch sử | Giữ → Món / Công thức từng size | Nối đúng mã bán và phiên bản để POS trừ kho. Báo thiếu định mức trước khi bán, không thay bằng tiền vốn. |
| 34. **GOGS Món** `entry:cogs`<br>Giá vốn tự tính, nhập tay dự phòng, bao bì theo size | Tinh gọn → Món / Giá vốn | Hiện cạnh công thức, đánh dấu số tạm và nguồn. Số nhập tay không trừ được nguyên liệu. Tránh cộng bao bì hai lần. |
| 35. **Khuyến mãi** `tg`<br>Mua X tặng Y, giảm theo số lượng có trần, tặng topping theo món | Giữ → Món & ưu đãi / Khuyến mãi | POS cần nhóm, size, món, giá trần và điều kiện áp dụng. Xem thử giỏ trước khi bật để tránh tặng trùng với đổi tem. |
| 35a. Bán qua app, phần trăm phí sàn | Tinh gọn → Món & ưu đãi / Phí kênh | Tách phí khỏi ưu đãi. Nút lưu cũ chỉ ghi máy đang mở. Cần một mức có ngày hiệu lực cho POS và sổ lãi, tránh lệch giữa máy. |

### Nhóm Ít dùng

| Mục cũ và chức năng | Quyết định và nơi đến | Lý do, phụ thuộc và rủi ro |
|---|---|---|
| 36. **Checklist ca** `kho:checklist`<br>Đầu ca / Cuối ca, bước có sẵn, mục tự thêm, kết quả và nhật ký thời gian | Tinh gọn → Cài đặt / Quy trình ca | Giữ ngày áp dụng, bước bắt buộc, thời lượng, cách xác nhận. POS thực hiện. Cấu hình sai có thể chặn đóng ngày. |
| 37. **Nhắc nhở** `entry:nhacnho`<br>Tổng hợp / Từng nhân viên / Cấu hình lý do, ghi nhận, xác nhận và thẻ nhắc | Bỏ chức năng nhắc nhở riêng | Có lưu ghi chú và lý do, không thấy POS, Manage hay bộ xử lý dùng làm điều kiện ca. Mất sổ nhắc riêng, giữ nhật ký vụ lệch độc lập. |
| 38. **Lệch kho & định lượng** `kho:lechkho`<br>Lý thuyết, thực tế, hao hụt, độ phủ, đề xuất, áp dụng hoặc từ chối | Tinh gọn → Kho / Cần xử lý → Lệch định mức | Đối chiếu hai lần đếm đã duyệt. Phê duyệt mới đổi công thức món, mẻ hoặc topping có ngày hiệu lực. Tránh tự sửa theo số đếm sai. |
| 39. **Dự báo & số mẻ** `kho:dubao`<br>Gợi ý mẻ theo nhịp trong ngày, xuất số mẻ | Chuyển sang POS → Kho / Nấu chế biến | Hiện ngay khi nấu, dùng doanh số và tồn còn hạn. Thiếu lịch sử thì báo chưa đủ dữ liệu, cho nhập tay. |
| 39a. Dự báo theo thứ kiểu cũ và lưu kế hoạch | Bỏ | Có lưu dự báo riêng, không thấy POS dùng kế hoạch này để trừ kho. Mất so sánh kế hoạch cũ, vẫn cần số tổng hợp mẻ cho gợi ý. |
| 40. **Ngày đặc biệt** `entry:ngaydacbiet`<br>Lễ, Tết, khuyến mãi, sự kiện, thời tiết, nghỉ, khác | Chuyển sang Manage → Mục tiêu / Lịch bán | Giữ ngày nghỉ theo điểm và ghi chú sự kiện. Không để sửa ghi chú làm mất ngày nghỉ hoặc biến nghỉ một quán thành cả chuỗi. |
| 41. **Trích xuất dữ liệu** `entry:export`<br>Bản gọn / Đầy đủ / Kiểm toán kho Engine 2 | Tinh gọn → Cài đặt / Nhật ký & xuất | Giữ xuất theo kỳ và bằng chứng kho có quyền. Bỏ bản đổ toàn bộ dữ liệu cũ, báo rõ phần thiếu để tránh kết luận sai. |
| 42. **GOGS Topping** `kho:toppingcogs`<br>Giá vốn topping theo phần hoặc trọng lượng, nguyên liệu mẻ | Tinh gọn → Topping / Công thức | Cần cho cả topping bán và tặng. Giá nhập tay ở Manage không thay thế định lượng trừ kho. |
| 43. **Bao bì** `kho:packaging`<br>Bộ theo size, ngoại lệ từng món, quy tắc, túi và khay theo đơn, bảng số ly | Giữ → Món & ưu đãi / Bao bì | Dùng một bộ quy tắc mới theo món và theo đơn. Bỏ hai chế độ cũ song song, thử đơn nhiều ly để tránh trừ túi từng ly. |
| 44. **Trợ lý bán hàng** `assist`<br>Cấu hình / Chiến dịch / Upsale / Hiệu quả, tính lại thống kê và hồ sơ | Tinh gọn → Khuyến mãi / Gợi ý bán | Giữ bật tắt, cặp món, nâng size và lời gợi ý cho POS. Bỏ trình dựng chiến dịch riêng, báo cáo riêng và quét ghi đè hồ sơ chung. Chưa có mẫu mới thì dùng cặp khai tay. |
| 45. **Tài sản** `entry:asset`<br>Tài sản, nguyên giá, ngày mua, kỳ thu hồi, trạng thái | Chuyển sang Manage → Tài sản / Gieo | Khấu hao và thu hồi vốn cần danh sách theo điểm. Tránh tính trùng vốn và hàng tồn hoặc sửa ngược tháng đã khoá. |
| 46. **Mục tiêu** `entry:target`<br>KPI và dự toán công theo phiên bản, mục tiêu nhân viên theo thứ / tháng và ngày nghỉ | Chuyển sang Manage → Mục tiêu / Gieo | Tách chỉ tiêu chủ (giá trị đơn × số đơn) và chỉ tiêu động viên hiện trên POS. Dùng đúng phiên bản, không đổi mục tiêu quán khi chỉnh cho nhân viên. |
| 46a. Tiền dự trữ, vốn ban đầu, mốc thu hồi, mốc ghi nhận tiêu hao | Chuyển sang Manage → Điểm hoà vốn / Gieo | Lưu theo điểm. Kho đọc mốc tiêu hao. Theo dõi lũy kế từ ngày mới, không lấy dòng tiền làm lợi nhuận. |
| 47. **Cửa hàng** `entry:stores`<br>Tạo, đổi thông tin, mã ghép máy, ngừng và mở lại, đồng bộ danh mục | Giữ → Cài đặt / Cửa hàng | POS cần nhận diện điểm, Manage cần danh sách. Khởi tạo mới và kiểm tra tác vụ nền, không chép tồn hoặc mã máy giữa điểm. |
| 48. **Dọn dữ liệu** `entry:dondep`<br>Quét, lưu trữ đơn, xoá xác nhận ngân hàng cũ hoặc không rõ ngày | Bỏ màn dọn tay | Đơn cần thời hạn lưu và tra cứu thống nhất ở hệ mới. Không tiếp tục xoá dữ liệu ngân hàng dùng chung, tránh mất đối soát của cả ba thương hiệu. |
| 49. **Kiểm toán** `entry:audit`<br>Nhật ký thao tác, hoạt động nhân viên, so bao bì với bill, in lại tem hoặc bill, kiểm tra toàn vẹn | Tinh gọn → Cài đặt / Nhật ký & xuất | Lọc theo ngày, người và mã giao dịch. Hiện sai lệch tại Kho. Thiếu dấu vết sẽ không giải thích được lần sửa hoặc in lại. |

**Các lối vào ngoài 49 mục.** `REPORT_SCREENS` dùng chung sáu tab Hôm nay / Tài chính / Theo kỳ / Bán hàng / Khách hàng / Tổng kết tháng. Ba hàng Kho là các tab 13–16, 17–22 và 23–26. Thanh dưới và tìm kiếm chỉ mở lại các mục này. `storehealth` đã gộp vào Hôm nay. `inbox` từ chuông có hồ sơ tự động hoặc danh sách cảnh báo gốc, gồm đánh dấu, xử lý sai lô và mở nguồn. Chuyển phần xem nhanh sang Chờ xử lý Gieo, giữ thao tác kho tại hồ sơ gốc. “Tất cả cửa hàng” có Hôm nay, Báo cáo kỳ, Tổng kết tháng, chuyển cả ba sang Manage. Không dựng lại Mô phỏng, Ghi chú ngày, tab nhập kho và lịch sử mẻ cũ đã bỏ hoặc đổi hướng.

## 15 màn của `manage.html` và phần Gieo phải nối lại

Trong bảng, **hai quán** là The cafe 33 và XOFA. Giữ nguyên giao diện, cách tính, nơi ghi và quyền hiện tại của hai quán. Mỗi bổ sung dưới đây chỉ hiện khi chọn Gieo. Khi xem “Tất cả”, cộng kết quả từng điểm đúng một lần, hiện rõ điểm thiếu dữ liệu. Không đổi bộ chọn nhân sự chung thành danh sách cho phép ghi tuỳ ý.

| `NAV` và phần bên trong | Hiện làm được gì | Nối lại cho Gieo 2.0 và giới hạn ảnh hưởng |
|---|---|---|
| `rev` Tổng quan | Hôm nay, hôm qua, tuần, tháng, năm, khoảng tuỳ chọn, so kỳ, biểu đồ, bảng ngày, chi tiết quán, bill trực tiếp, báo đóng quán | Thay danh sách điểm, đơn theo ngày, luồng bill mới, ca, trạng thái đóng và lãi ngày Gieo. Thêm lối tắt Đặt hàng mang theo điểm. Giữ cách tính đồ ăn và khung bed riêng. |
| `target` Mục tiêu | Mức tháng hai quán và tổng, Gieo đọc cấu hình theo ngày, có ghi ngày nghỉ | Thêm ghi chỉ tiêu chủ, nhân viên và lịch bán Gieo. Không sửa mục tiêu tổng hay ngày nghỉ của hai quán khi sửa một điểm. |
| `hoavon` Điểm hoà vốn | Hai quán nhập chi cố định và tỷ lệ giá vốn theo tháng. Gieo đọc sổ ngày | Nối kết quả ngày, vốn, mốc và tài sản Gieo, thay cả cách tính bù ngày thiếu. Không áp tỷ lệ của hai quán. |
| `cogs` COGS | Nhập giá vốn món và topping theo ngày hiệu lực cho hai quán, XOFA lọc Tất cả / Tại quán / To Go | Giữ nguyên. Gieo tính từ công thức, chỉ đưa kết quả vào báo cáo. Không tạo ô nhập giá vốn thứ hai. |
| `chiphi` Chi phí | Hai quán có sổ chi và danh mục. Gieo có tổng từ lãi ngày và duyệt, từ chối, chọn nhiều khoản chờ | Nối đủ sổ Gieo, khoản dự đoán và thực tế, ngày trả, danh mục, phương thức và mã phiếu mua. Tách danh sách duyệt theo điểm, không dùng danh mục hai quán. |
| `taisan` Tài sản | Thêm, sửa, dừng thu hồi, xoá cho hai quán | Thêm hồ sơ Gieo theo điểm, tính khấu hao từ ngày mua. Không đưa lại khấu hao đã có trong sổ ngày vào tổng chi. |
| `tienmat` Tiền mặt | Chờ nhận, từng ngày, nhập nhiều ngày, chi tiết đoạn ca, sửa thực nhận, ghi sổ và ghi bù | Thay dữ liệu giao ca, giữ két, đơn sau đóng và nơi ghi thực nhận. Nối cả hàm ghi sổ, giữ nguyên trang tính của hai quán. |
| `duyet` Chờ xử lý Gieo | Cảnh báo cần làm và thông tin, đã xem, đã xử lý, ca thiếu giờ ra, đóng hành chính ngày cũ | Thay cả nguồn cảnh báo, ca, mở và đóng ngày. Chi về Chi phí. Hồ sơ kho mở đúng vụ ở Gieo. Mục này chỉ dành cho Gieo. |
| `thangket` Tổng kết tháng | Hai quán có tạm tính, lương tay, chốt và mở lại. Gieo chỉ nhận bản đã chốt | Dựng đầy đủ quy trình Gieo bên dưới, giữ nguyên cách chốt của hai quán. Không gọi `closeMonthTcx` với mã Gieo. |
| `diemkh` Điểm-tem | Tra, sửa điểm, tem, ly miễn phí, dọn theo thời gian vắng, lịch sử điều chỉnh | Giữ dữ liệu chung cho hai quán. Gieo 2.0 chỉ thao tác trên quyền lợi mới của Gieo, không nhập số dư cũ, không xoá chung. |
| `baomat` Bảo mật | Duyệt máy, mã quản lý, đổi mật khẩu | Đăng ký đúng app, máy và quyền mới của Gieo với phần duyệt máy. Không đổi tài khoản hoặc mã dùng cho hai quán. |
| `nv` Nhân viên | Hồ sơ chung, nơi làm, PIN, mức giờ, tăng ca, trạng thái, đã nghỉ | Tạo phân công và điều khoản riêng Gieo, cả điểm chịu lương cứng. Tách thao tác dừng ở một điểm khỏi khoá hồ sơ chung. |
| `lich` Lịch làm việc | Lịch tuần, sửa giờ, nghỉ, xếp hàng loạt cho hai quán | Thêm nguồn lịch riêng theo điểm Gieo và đường quay về tháng đang sửa. Không rơi về The cafe 33 khi thiếu mã điểm. |
| `cc` Chấm công | Ngày, ca mở, ca treo, đi trễ, sửa công và ngưỡng của hai quán | Đọc ca mới của POS Gieo, sửa giờ theo điểm, giữ lịch sử. Không thay ngưỡng của hai quán. |
| `luong` Bảng lương | Tháng, giờ thường, tăng ca, xuất CSV. Giờ Gieo chỉ để tham khảo | Thay cột tham khảo bằng bảng công và lương Gieo theo điểm, phiếu và điều chỉnh riêng. Nhân viên làm nhiều nơi không cộng giờ hai lần. |

`navList()` còn chèn **Gấu Noel** theo mùa. **Nhạc quán** (danh sách, quảng cáo, từ cấm) và lịch bed trực tiếp là tiện ích ngoài `NAV`. Giữ nguyên cho các quán đang dùng, không kéo sang app quản lý Gieo. Khi đổi nguồn bán Gieo, cô lập phần thưởng mùa cũ khỏi đơn mới.

## Kết tháng ngay trong Manage

1. **Chọn tháng và điểm Gieo.** Xem ngay số tạm, ngày thiếu, ca thiếu lịch hoặc giờ ra, chi chờ duyệt hoặc chờ số thật, lệch két, vụ kho chưa rõ. Bấm từng dòng đến đúng ngày và người, sửa xong quay về cùng tháng. Số thiếu phải hiện “chưa đủ”.
2. **Đối chiếu.** Mở bốn phần kế toán, nhân sự, kho và bán hàng. Tách dòng tiền, lãi trước và sau khấu hao, tiến độ thu hồi vốn. Đặt số công tính vào chi phí cạnh lương đề xuất và lương duyệt. Cho xuất phiếu và báo cáo. Không tự quy tiền thiếu cho người ký.
3. **Chốt từng điểm.** Chỉ cho chốt khi tháng kết thúc, số ngày đủ, công tính được và chi ảnh hưởng lãi đã duyệt, có số thật. Vụ chưa rõ phải hiện riêng, không tự khấu trừ. Lưu số tại lúc chốt, thời điểm và người chốt. Tổng chuỗi phân biệt rõ điểm còn tạm.
4. **Có sửa sau chốt.** Tính lại ngày liên quan, báo phần chênh cạnh bản đã chốt. Chủ mở lại có lý do rồi chốt phiên bản mới, giữ dấu vết bản trước. Đóng ngày POS, xác nhận nhận tiền, duyệt lương và chốt tháng là bốn việc riêng.

## Những việc ngầm phải thay trước khi ngừng hệ cũ

Đây là dấu vết trong mã nguồn. `docs/TRANG_THAI.md` còn ghi gợi ý đặt hàng ngày 19/11 chưa triển khai và bản ghi sổ theo tab năm ngày 21/12 chưa triển khai. Tên ngắn dưới đây thường có đuôi `_gieogieo`. Theo `data_access.v9.js`, điểm cũ gg01 giữ tên gốc, điểm khác có thể thêm `__ggNN`. Cấu hình chung, danh mục và số tồn có phạm vi khác nhau. Hệ mới phải định rõ từng phạm vi, không lấy tên cũ làm mẫu dữ liệu bắt buộc.

| Việc | Bằng chứng và phần phải thay |
|---|---|
| Số ngày kể cả khi không mở Gieo | `renderToday`, `renderHealth`, `renderThangKet` gọi `plLuuTomTat`. `chainMonthSaveDays` cũng ghi `pl_days_gieogieo` và `pl_book_gieogieo/days`. Manage có `readPlBook`, `readPlDays` và **tự ghi cả hai** qua `plFillMissing`, `LaiLo.tinh` trong `lai_lo.v7.js`, đọc dấu `pl_dirty_gieogieo`. `billLivePL` còn tính trực tiếp. Thay toàn bộ phần Gieo bằng một nơi tính số ngày từ đơn, công, chi, giá vốn, phí, hao hụt và khấu hao. Tự tính lại ngày bị sửa, bỏ bộ nhớ đệm cũ. Không phụ thuộc mở màn. |
| Chốt tháng và lương | `chotSoThang` và `moLaiThang` ghi, xoá `book_closings_gieogieo`. `readMonthClose` và `tkCard` chỉ nghe và hiển thị cho Gieo. `thangKetSaveAdjust` ghi `payroll_month_adjustments`, duyệt hao hụt còn ghi chú vào sổ kho. Phải thay cả đường ghi, đọc và báo chênh. Mốc đạt thu hồi vốn cũng được lưu vào `finance/current`. |
| Ca và người | `employees_gieogieo` đang dùng chung. `HR_STORE_IDS` của Manage chỉ có hai quán, `gieoHoursByEmployee` chỉ cộng giờ. `saveScheduleEntry` ghi `work_schedules` và đánh dấu ngày cũ. `employee_shifts`, `hr_settings`, vai trò, mức lương theo ngày ảnh hưởng tính công và giao cân. `shift_checklists` điều khiển quy trình POS. Không sao chép hồ sơ cũ vào Gieo mới. |
| Bill, tiền và sổ doanh thu | Thay phần Gieo trong `gieoStores`, `ggFetchDay`, `billPath`, `BillLive`, `orders_gieogieo` và kho đơn lưu trữ. Đổi `daily_openings`, `daily_closings`, `shift_segments`, `ownerReceipt`, bill sau đóng, `alerts` và các đường sửa ca, duyệt chi. `sdtTuGhi` tự ghi khi nhận lần đầu cho ngày đã qua, có ghi bù. `SDT_QUAN` hiện chỉ có gg01 cho Gieo. `functions/sodoanhthu/index.js` tự đọc đơn cũ. Đổi nguồn Gieo tại hàm này, kiểm tra đúng điểm, ngày, năm, không ghi lặp khi sửa thực nhận. |
| Mục tiêu, phí và chi | `saveConfigVersion` ghi `config_history`, `stQlSave` ghi `staff_target_config`, POS ghi `staff_target_days`. `special_days.offStores` cùng tồn tại với loại sự kiện. `finance/current` còn chứa ngưỡng tiền và kiểm kê. `expense_categories`, `payment_methods` cấp lựa chọn cho POS. `submitPoPayment` ghi `expenses` theo mã phiếu. Phải nối cả cấu hình và số phát sinh. |
| Món và giá vốn | `saveMenuItem`, `saveTopping` ghi `menu_togo`, `toppings`. `saveRecipe` ghi `recipes` và lịch sử. Có `topping_recipes`, `prep_items`, `prep_recipe_history`, `price_history`, nhóm `packaging_*` và giá dự phòng `cogs/togo`. POS trừ hàng, lãi ngày tính tiền. `thApDungDeXuat` sửa được cả ba loại công thức. Đổi giá hoặc công thức phải có ngày áp dụng. |
| Bán và gợi ý | `saveTogoSettingsLocal` thực sự ghi `togoSettings_gieogieo` lên máy chủ, còn `saveAppFeeSettings` chỉ lưu tại máy. `saveAssistCfg` ghi `sales_assist_config`. `assistRebuildStats` ghi `sales_assist_stats`, `assistRebuildProfiles` có thể ghi vào `customers.assist_profile` dùng chung. POS đọc cấu hình và ghi nhật ký gợi ý. Dừng ghi hồ sơ chung, tách quyền lợi khỏi ưu đãi giỏ hàng. |
| Kho và sửa sai | `submitPurchaseOrder` → `purchase_orders` → `pos_receive.v2.js` → phiếu nhận, tem, tồn. `fixRecWizApply`, `approveStockCount`, `btpAmConfirm`, `dutyReassignSubmit` và `qlDoDeleteBill` thay đổi nhiều sổ. POS còn đọc `refill_rules`, `prep_vessels`, `ingredient_original_packs`, `waste_reasons` và thiết lập đếm của từng nguyên liệu. Cần một đường ghi kho duy nhất cho nhận, kiểm, điều chuyển, nấu, bán và hoàn. Với hàng có tem, tồn bằng tổng lượng còn trên mã hợp lệ. Chênh chưa gắn được phải lưu riêng. |
| Dữ liệu nền | Đọc báo cáo có thể ghi `daily_sales_cache`. Gợi ý mẻ ghi `ledger_day_summaries`, `dbLuuKeHoach` lưu `prep_forecasts`. `soLechCutover` sửa tồn cũ. Dọn tay có thể chuyển đơn sang kho lưu trữ và xoá `bank_confirmations` chung. Hệ mới tạo lại tổng hợp từ giao dịch mới, bỏ thao tác chuyển đổi cũ. |
| Tự động và Engine 2 | `autoSettings` ghi `duty_digests/_automation_config` và `_automation`, bộ xử lý trong `functions/automation/worker.js` dùng chúng để giao việc và ghi hồ sơ. `Engine2QL.save` ghi `_engine2`, POS v5 và `functions/automation/engine2.js` đọc để giao cân, nhận kết quả. `index.js` dùng `stores.json` và theo dõi cả đơn đặt, kiểm kê, chi, ca, giá, kho, yêu cầu và kết quả cân. Tạo điểm trên giao diện chưa đủ để bật xử lý nền. Phải thay nguồn sự kiện, lịch chạy và phản hồi POS, kiểm thử chế độ đối chiếu trước khi bật thật. |

## Thứ tự làm

| Đợt | Việc cần hoàn thành | Điều kiện qua đợt |
|---|---|---|
| 1 · Vỏ | Dựng Đặt hàng trước, sau đó Kho, Món & ưu đãi và Cài đặt. Dựng mẫu Lịch và Tổng kết tháng Gieo tách khỏi Manage đang chạy. Kiểm tra người dùng và thiết bị thực tế trước khi cấp quyền. | Bấm thử ba việc chủ nêu trên màn hẹp và rộng. Từ tháng thiếu lịch sửa được ca rồi quay lại. |
| 2 · Dữ liệu mới | Tạo điểm, quyền, phân công, lịch, quy tắc ca, NL, mẻ, món, giá và ưu đãi mới. Định nghĩa mã giao dịch dùng chung ba app. | Tạo điểm trắng, chưa có lịch sử vẫn đặt được đơn và thử bán đúng giá. |
| 3 · Kho và POS | Nối đơn đặt, nhận, tem, nấu, bán, hoàn, kiểm kê, đóng ngày và xử lý lệch. | Đặt 4 hộp, nhận 2 rồi 2, thử gửi lặp vẫn chỉ có 4. Sửa phiếu, cấp lại tem và huỷ bill không làm sai tồn hoặc nhân đôi chi. |
| 4 · Manage | Nối Gieo cho lịch, công, lương, chi, tiền, mục tiêu, tài sản, sổ ngày, sổ doanh thu và chốt tháng. | Không mở app quản lý Gieo vẫn lên đủ lãi ngày và kết tháng. Thử ca thiếu lịch, bill muộn, sửa sau chốt và ghi bù. Đối chiếu riêng số và nơi ghi của hai quán còn lại. |
| 5 · Đổi hệ | Kiểm thử cảnh báo gốc khi tự động tắt, đối chiếu thử giao cân. Chốt ngày và kỳ cũ riêng, ngừng đọc và ghi nguồn Gieo cũ tại mốc đổi. | Kiểm tra quầy, Manage và tác vụ nền chỉ dùng nguồn Gieo mới. Không nhập lại dữ liệu cũ, không tắt tác vụ dùng chung. Chỉ bật tự động khi đủ dữ liệu mới và xác nhận máy. |

Phiên này chỉ chốt tài liệu. Không sửa ứng dụng, không đổi dữ liệu và không triển khai.
