# Posgieo 2.0

App bán hàng Gieo Gieo viết mới, giao diện theo `index` bản Giáng sinh (navy `#0c3f79`, không Giáng sinh, không đổ bóng). Làm **vỏ trước, ruột sau**; luồng giữ như posgieo cũ, giữ các thao tác quen thuộc và chỉnh bố cục ở những chỗ khó dùng.

- `KE_HOACH_GIAO_DIEN_MOI_POSGIEO_QUANLYGIEO_20-12.md` — kế hoạch + mọi quy tắc giao diện chủ dự án đã chốt (đọc trước).
- `chay_thu/thu_posgieo_moi_v32.html` — **bản chạy thử hiện hành** (bấm được, dữ liệu giả, không Firebase): màn bán + thanh toán (đợt 1) và Doanh thu / Lịch sử / Chi tiết đơn / Chi phí / Ca làm việc / Máy in / Mở két / Bổ sung bill (đợt 2), Kho (đợt 3), các màn còn thiếu (đợt 4), ly tặng và gợi ý bán thêm (đợt 5). Mã thử: quản lý 3337, nhân viên 1111 / 2222 / 3333; SĐT thành viên 0901234567, 0912345678.
- `chay_thu/thu_posgieo_moi_v1…v31.html` — các vòng góp ý trước (giữ để so).
- `mau/mau_posgieo_moi_vo_v1…v8.html` — mẫu tĩnh đợt 1 (v8 = bố cục màn Thanh toán đã chốt).

## Cả quán là một kho — v35

- Ngày giờ của quầy mới luôn theo giờ Việt Nam (`noi/gio_vn.v1.js`, kiểm `tools/noi_kho/e2e_noi_gio.js`).

- Bỏ **Refill / quầy** và **đếm giao ca**. Đầu ca còn 3 bước (quỹ → kiểm kê → hạn dùng), kết ca còn 5 (đối soát → bán thành phẩm → kiểm kê → bàn giao → đóng ngày).
- Thêm **đếm ly** thay cho đếm giao ca: đầu ca, mỗi lần giao két, đóng ngày (chi tiết `noi/DIEM_NOI.md`; mẫu đã duyệt `mau/mau_dem_ly_*_v1.html`).
- Bản mới nhất: `chay_thu/thu_posgieo_moi_v35.html` và `chay_thu/thu_quanlygieo_moi_v8.html`.

## Lớp mờ sidebar, màn đăng nhập — v32

- Mở sidebar thì cả thanh đầu trang và thanh Thanh toán cũng mờ (trước để lộ vùng trắng).
- Máy chưa gắn quán mở ra là màn **Đăng nhập cửa hàng** (bản thử: 6 ký tự bất kỳ), nhớ một lần; «Đăng xuất khỏi cửa hàng» quay lại màn này.
- Điện thoại không có thanh thử: «mở ca sẵn» nằm trong popup chặn bán.

## Cổng chặn bán, việc đầu ca, đếm mù, cân trừ bì — v31

- **Chặn bán như app cũ** (bản vỏ trước đó đã bỏ sót): đã đóng ngày · chưa mở ca · chưa xong việc bắt buộc đầu ca. Có dải báo đỏ trên màn bán và popup khi chạm món / thanh toán. Đang bổ sung bill thiếu thì không chặn. Thử bán nhanh: nút «Mở ca sẵn» ở thanh thử.
- Sau khi đếm quỹ + PIN, ca ở trạng thái **«Đang chuẩn bị ca»**; chỉ «Đang mở» khi xong việc bắt buộc.
- **Việc đầu / cuối ca**: bỏ vòng tròn; mỗi việc hai nút ghi rõ chữ («Đã làm xong» to, «Bỏ qua» nhỏ).
- **Nấu trân châu**: bắt đầu nấu → tự quay về Việc đầu ca (việc hiện «Đang nấu», không chặn bán) → «Cân thành phẩm» mở thẳng form hoàn thành → dán tem xong tự quay về. Đi sang Kho từ một việc luôn có nút «Quay lại …».
- **Đếm mù**: lần đếm cuối và các màn sau chỉ báo «chưa khớp» / «Đã ghi nhận lệch», không hiện số tiền. Màn lệch quỹ đầu ca vẫn hiện số (app cũ cố ý như vậy). Từ 24/12 cân bán thành phẩm, Nấu, hạn dùng, báo hết và chuông cũng không hiện số trên sổ (`noi/DIEM_NOI.md`).
- **Báo hết / không thấy tem**: có trạng thái đã chọn (đỏ, dấu ✓, nhãn trên lô); chạm lại để bỏ.
- **Cân trừ bì**: màn mới dùng chung cho đếm cuối ca, kiểm kê, cân lại và Kho — chọn vật đựng → gõ số trên cân → tự trừ bì, cân được nhiều khay.

## Chuyển động «2027» — v30

Giữ nguyên bố cục, chỉ thêm chuyển động (`transform` / `opacity` / `clip-path`, không bóng đổ; tôn trọng «giảm chuyển động» của máy).

- **Màn chào 2027**: mở app thì số 2026 lăn thành 2027, chào theo buổi; tự đóng sau 2,2 giây, chạm là đóng ngay. Thanh thử có nút xem lại.
- **Thông báo** mọc ra từ viên header (xanh lá = xong, vàng = cần chú ý, vòng quay = đang làm).
- Chọn món: **chấm màu bay vào giỏ**; tổng tiền **lăn từng chữ số**.
- Đổi nhóm món: thẻ vào so le.
- Thanh toán xong: dấu tích được vẽ, vòng sóng lan.

## Cảnh báo từ chuông, logo mở Lịch sử, hộp chọn mới — v29

- Bấm chuông: hộp Cảnh báo **mọc ra từ chuông** (có mũi chỉ lên), không trượt từ đáy nữa.
- Bấm **«gieo gieo GG01»** là mở Lịch sử (mục trong sidebar vẫn còn).
- Mọi danh sách xổ dùng **hộp chọn giữa màn hình** (`ganChon`, áp cho cả màn Kho; `<select>` vẫn giữ giá trị và `onchange`). Ô chọn ngày vẫn là lịch của máy.
- «Báo mất tem»: thay ô chọn bằng **lưới thẻ nguyên liệu** kèm số tem còn. Dữ liệu giả thêm 5 món có tem.

## Viên header hai màu, thẻ món bo tròn — v28

- Header **trả về đúng viên thuốc cũ** (v27 tách hai hộp vuông bị chê): nửa trái navy = thông báo, nửa phải = máy in (xanh nhạt; mất máy in thì đỏ nhạt), bấm vào nửa phải là nối lại.
- Thẻ món: bo 36px, thấp còn 106px (gần vuông). Đang chọn thì nền dưới xanh đậm, **giá chữ trắng**, số lượng xuống góc dưới phải.

## Nút header tách riêng, nút chi phí cao hơn — v27

- Header: **«Thông báo»** (nền navy, số đỏ) và **«Máy in»** (viền) là hai hộp riêng 66×58, có chữ. Mất máy in thì hộp đỏ, chữ **«Nối lại máy»**. Trước đây gộp chung một viên, chạm chấm mới nối máy.
- Số % dời xuống dưới tên quán («đạt 68%»).
- Màn Chi phí: nút danh mục **tự cao theo màn hình** (34–90px).

## Danh mục chi phí mới, chỉ tiền mặt — v26

- Danh mục: **Nước đá, Xà phòng, Nắp ly, Muỗng nhựa, Ống hút, Túi rác, Đơn Shopee, Khác**.
- «Khác» **bắt buộc ghi chú**; danh mục khác ghi chú tuỳ ý.
- Bỏ chọn hình thức thanh toán: chi phí **chỉ tiền mặt**, trừ vào két khi đối soát.

## Topping riêng từng ly, hộp thành công nhanh hơn — v25

- Chạm tên món ở dòng nhiều ly thì hỏi **«Cho mấy ly?»** (như app cũ, hỏi cả khi dòng đã có topping). Chọn ít hơn cả dòng thì các ly đó tách thành dòng riêng.
- Hộp «Thanh toán thành công» hiện **0,9 giây** (trước 1,8).
- Sửa dòng giỏ có topping bị ép ngang (trùng tên kiểu `.cham`, có từ v19).

## Chặn topping tặng, quà «Để sau» — v24

Chốt 22/12: **topping tặng phải xét xong mới thanh toán; ly mua 5 tặng 1 không chặn.**

- Còn ly chưa xét thì Tiền mặt, Chuyển khoản, Tách bill đều mở lại hộp chọn.
- Mỗi ly có nút «Khách không lấy»; hộp danh sách có «Các ly còn lại không lấy». Đổi ý thì bấm «Đổi» ở dải nhắc.
- Hộp chọn quà có «Để sau»; màn Thanh toán còn dải «Còn 1 ly tặng chưa lấy · Chọn». Gọi thêm ly thì hỏi lại.
- Ly bỏ qua **không được lưu cho lần sau** (app cũ cũng không có chỗ lưu).

## Sửa lỗi tặng topping — v23

- Hộp chọn topping tặng kiểm lại **mỗi lần vào màn Thanh toán**, không chỉ lúc nhập SĐT (như app cũ). Gọi thêm ly đủ điều kiện thì hộp hiện cho đúng ly mới.
- Đóng hộp khi chưa chọn thì màn Thanh toán còn dải «Còn N ly chưa chọn topping tặng · Chọn ngay» (v24: không thanh toán được tới khi xét xong).
- «Hoàn tất» chỉ bấm được khi mọi ly đã chọn.
- «+» trên ly đã tặng, đã tự chọn topping hoặc ly quà thì ra dòng mới, không chép topping tặng hay giá 0đ.
- Ly quà không được tặng thêm topping. Có cả mua 5 tặng 1 thì hỏi quà trước, topping sau.

## Năm phần còn thiếu — v22

Gợi ý khách: từ 5 số đầu (chốt 22/12), không còn khớp số đuôi.

| Phần | Cách xem |
| --- | --- |
| Quét thử mã | Máy in ▸ Máy in Tem ▸ cuối trang. Bấm 3 lần ra 3 kết quả: quét được, đã huỷ, không có máy quét. |
| Nối lại máy in | Chạm hai chấm trên header. Chạm chỗ khác của viên đó vẫn mở thông báo. |
| Công việc được giao | Đầu «Việc đầu ca» và «Đóng ngày» ▸ «Xem công việc». Dữ liệu thật chỉ có khi bật lại phần tự động (đợt 7). |
| Gợi ý «Nên nấu» | Kho ▸ Nấu chế biến. Chạm gợi ý để điền sẵn số mẻ. |
| Ghi lý do khi xoá đơn | Chi tiết đơn ▸ xoá. Thiếu lý do thì không xoá. Ba lý do bấm nhanh chỉ là ví dụ. |

## Xác nhận chuyển khoản bằng PIN, bỏ đồ ăn — v21

- **Chuyển khoản** làm như app thật: hiện QR và chờ ngân hàng báo; «Đã chuyển khoản xong» mở cảnh báo, đòi PIN nhân viên đang trong ca (một người trong ca thì không hỏi PIN), bill ghi «NV tự xác nhận: tên». «Huỷ, quay lại chờ tự động» trở về QR.
- **Tách bill** chuyển khoản cũng qua QR; mỗi lần thu là một nhóm riêng. Đóng QR thì phần đã chọn chưa bị tính là đã thu.
- **Nội dung CK** đúng dạng `TTHD GG<ngày tháng giờ phút giây>`.
- **Không bán đồ ăn:** bỏ thẻ «Doanh thu Food», đồ ăn trong xếp hạng và đơn thử.
- Bản thử: chạm dòng «Đang chờ ngân hàng báo» để giả lập tiền tự vào. PIN nhân viên thử 1111 / 2222 / 3333. Chưa ai check-in thì nhận cả ba PIN (app thật không cho bán khi chưa mở ca).


## Tiêu đề đồng bộ, ly tặng, gợi ý bán thêm — v20

Mọi màn (kể cả Kho, Lịch sử, Chi tiết đơn) dùng chung một kiểu tiêu đề: chữ thường 26px, nút đóng trắng viền mảnh.

| Màn | Cách mở |
| --- | --- |
| Gợi ý bán thêm | Thêm 3–4 ly: viên gợi ý trên thanh tạm tính. Trong giỏ và màn Thanh toán hiện đủ (tối đa 3). |
| Ly tặng mua 5 tặng 1 | Bán 5 ly, chọn đá xong: hộp chọn ly tự hiện ở màn Thanh toán. |
| Đổi ly bằng tem | Nhập SĐT 0901234567 → «Đổi ngay». |
| Trả lời trước khi check-out | Mở ca rồi check-out một người (hiện một lần). |
| Đối chiếu topping dùng bù | Kết ca, sau bước Đếm bán thành phẩm. |

Luật mua 5 tặng 1, trần ly tem 35.000đ và các câu gợi ý chỉ là ví dụ.

## Các màn còn thiếu so với posgieo cũ — v19

Chỉ là vỏ: dữ liệu ví dụ viết sẵn trong trang, không tính toán thật. Thứ tự màn theo posgieo cũ.

| Màn | Cách mở |
| --- | --- |
| Quỹ đầu ca không khớp | Ca làm việc → Bắt đầu ca, đếm khác 1.000.000đ (hoặc khác số giữ lại hôm trước). |
| Đếm giao ca đầu ca, đếm lại | Tự hiện sau khi mở ca. |
| Kiểm kê đầu ca, Kiểm hạn dùng | Tiếp sau đếm giao ca. |
| Việc đầu ca, bỏ qua có lý do | Tiếp sau kiểm hạn dùng; mở lại từ Ca làm việc. |
| Kết ca 8 bước | Đối soát → Thiếu đồ bắt buộc → Kiểm tra Refill → Đếm giao ca cuối ca → Đếm bán thành phẩm → Kiểm kê cuối ca → Bàn giao tiền → Đóng ngày (checklist, việc cuối ca, ký PIN). Chạm chấm đã qua để quay lại. |
| Cảnh báo | Chuông trên đầu màn bán: tem cần xác nhận đã hết, nên nấu, sắp hết hạn. |
| Đăng nhập cửa hàng | Menu → Đăng xuất khỏi cửa hàng. |

Hai chỗ đổi so với v13 để khớp posgieo cũ: PIN đóng ngày chuyển từ bước Bàn giao sang bước Đóng ngày, và nút bàn giao đổi tên thành «Xác nhận đã bàn giao».

Hai hộp hỏi về topping dùng bù được dựng ở v20.

## Nút nổi trên chi tiết đơn — v18

Nội dung bill cuộn sát đáy màn hình, phía sau ba nút xoá, in tem và in bill. Cuộn đến cuối để đưa dòng cuối lên trên các nút. Vị trí và kích thước nút giữ nguyên như v17.

## Màu nền, góc bo và nút — v17

Giữ bố cục v16 cho Lịch sử, Chi tiết đơn, In lại tem và Thêm topping. Dùng nền xám trắng `#f5f5f7`, nút chính navy `#0c3f79` và góc bo theo `index_giangsinh.html`. Giữ màu phân loại giao dịch của POS gốc. Không đổi kích thước, khoảng cách hay xử lý dữ liệu.

## Lịch sử và chi tiết đơn — v16

Trở lại bố cục của `posgieo.html` và cách trình bày món trong `pos_orders.v1.js`. Bỏ hình minh hoạ, kiểu vé và mép giấy xé của v15. Giữ màu phân loại thanh toán, mã bill đầy đủ và các nút thao tác gốc. Dành khoảng riêng cho ba nút cuối màn hình để tránh che dữ liệu. Bộ lọc thanh toán nằm trong ô tìm kiếm. Giữ cách tính tiền bổ sung của v14.

## Bản thử đã thay thế — v15

Bản thử riêng cho Lịch sử, Chi tiết đơn, chọn ly thêm topping và in lại tem. Dùng logo Gieo Gieo nhúng trong `index_giangsinh.html`, nền kem và màu phân loại của `posgieo.html`. Giữ navy và Cal Sans. Hình ly và món ăn là minh hoạ SVG mới.

- Số thứ tự và giờ ở mép trái. Ngày nằm trên nhóm đơn, mã bill đầy đủ trong chi tiết. Tìm đơn cũ vẫn cần đủ mã hoặc số điện thoại.
- Giữ thứ tự ưu tiên màu của POS gốc. Tính riêng dùng tím, chuyển khoản dùng hồng, đơn app còn lại dùng xanh lá. Đơn app chuyển khoản vẫn có nhãn APP. Mỗi phương thức có tên và biểu tượng riêng.
- Hoá đơn gom thông tin thanh toán và danh sách món trên cùng tờ giấy. Mỗi ly vẫn ghi tên, cỡ, đá và topping bằng chữ.

## Lịch sử, chi tiết đơn và in lại tem — v14

- Mở Lịch sử, lọc theo tiền mặt, chuyển khoản hoặc tính riêng. Thanh tìm kiếm và bộ lọc luôn hiện khi cuộn. Quay lại từ chi tiết giữ nguyên bộ lọc và từ khoá.
- Danh sách mặc định chỉ hiện đơn trong 60 phút. Đơn cũ cần mã bill đầy đủ hoặc đủ số điện thoại. Trong bản thử, mã và thời gian thay đổi theo ngày mở trang.
- Mở một đơn để xem tổng đã thu, phương thức thanh toán và thông tin khách ở đầu trang. Nút xoá cần PIN quản lý và nằm tách khỏi hai nút in.
- Chọn In lại tem để bỏ chọn tất cả rồi chọn từng ly. Luồng in chỉ mô phỏng, không gửi lệnh ra máy thật.
- Trong 10 phút đầu, thử thêm topping cho một ly của đơn thường. Tiền bổ sung được ghi riêng với bill gốc, cộng một lần vào tổng thu, gắn theo thứ tự ly khi in lại tem. Đơn tính riêng và bill lùi không có thao tác này.

## Ca làm việc và Chi phí — v13

- Check-in Lan (1111) và Minh (2222). Chọn Bắt đầu ca, nhập số tờ hoặc dùng nút cộng trừ. PIN mở ca xác định người giữ két.
- Chọn Giao két hoặc check-out người giữ két khi có người khác trong ca. Mỗi bên đếm riêng và nhập PIN. Sau ba lần lệch nhau, hai người cùng đếm và ký bằng hai PIN. Khoản lệch đã ghi cho người giao được tách khỏi lần đối soát sau.
- Khi còn một người, chọn Kết ca. Có thể bổ sung Chi phí ngay trong Đối soát mà vẫn giữ lượt đếm. Chỉ khoản chi tiền mặt làm giảm quỹ. Số nhập dưới 1.000 ở ô chi phí và tiền giữ lại được hiểu theo nghìn đồng như v12.
- Dùng PIN Minh khi đang trong ca để cân lại bánh flan. Dùng PIN Lan để xem khoản lệch mẫu hôm qua và gửi đề nghị xem lại.
- Dữ liệu chỉ tồn tại trong trang đang mở. Cân lại dùng mẫu riêng, chưa liên thông với Kho. Đề nghị và khoản chi chỉ mô phỏng trạng thái chờ duyệt. Giữ nguyên Kho của v12.

## Tám ô Kho — v12

Bản v12 tăng góc bo của tám ô lên 26 px và nền biểu tượng lên 20 px. Giữ nguyên màu, biểu tượng và luồng thao tác của v11.

## Tám ô Kho — v11

Bản v11 thay tám biểu tượng SVG trên màn Kho. Màu navy `#0c3f79` và nền `#0c3f791a` lấy từ `.o-tat2 .tron` trong `index_giangsinh.html`. Ô bo 20 px, nền biểu tượng bo tối đa 16 px theo `.rounded-2xl` và `.rounded-xl`. Giữ bố cục và các màn con của v10. Không dùng tuyết hay hạt châu.

## Kho — v10

Mở **Menu → Kho**. Các màn dùng lại bố cục, nút, biểu mẫu và hộp thoại từ POS gốc. Ưu tiên chỉnh màu navy, font Cal Sans 400 và bo góc. Khi làm tiếp, đối chiếu từng luồng với bản gốc trước khi chỉnh. Giữ các bước đã có và chỉ sửa phần được góp ý.

Dữ liệu dùng chung trong một lần mở trang. Tải lại để đặt lại. Bộ chọn mã thay camera, lệnh in chỉ hiện thông báo. PIN chỉ dùng để thử giao diện. Không có kết nối kho thật, phê duyệt từ Quản lý hay đồng bộ giữa các máy.

| Màn | Cách thử |
| --- | --- |
| Nhận hàng | Nhận 2 trong 4 hộp sữa, mở phần hàng hỏng và ghi chú. Nhận tiếp 2 hộp cùng 500 g trà. Sau khi đủ đơn, mở Nhận hàng tự do để tìm nguyên liệu. |
| Kiểm kê | Quét ST001 hai lần, kiểm tra chỉ đếm một lần. Đếm tay nguyên liệu khác. Nhập PIN và gửi để kiểm tra mã còn thiếu. ST009 dùng để thử tìm lại hàng báo mất. Phiếu chờ duyệt không tự sửa tồn. |
| Refill | Nhập PIN rồi chuyển đủ mục tiêu hoặc nhập số cần chuyển. Kiểm tra lại nhóm đã đủ. |
| Hao hụt | Thử ba tab Ly thành phẩm, Bán thành phẩm và Nguyên liệu. Muốn thử huỷ theo lô, nấu xong một mẻ trước. Định mức và giá vốn chỉ là ví dụ. |
| Nấu chế biến | Giữ các luồng v9 bên dưới. Lô đã nấu và lượng còn lại được dùng ở Hao hụt. |
| Quét mở/hết | Mở ST001, in thử và xác nhận dán tem mở. Mở thêm ST002 để thử cảnh báo, sau đó báo hết. |
| Tem kho | In từng tem hoặc cả nhóm, xác nhận đã dán. Tem nhận hàng và tem mở có trạng thái riêng. |
| Báo mất tem | Chọn Sữa tươi, quét các mã còn giữ rồi đối chiếu. Thử cấp lại mã còn thiếu hoặc chọn theo ngày nhận. Kiểm tra mã đổi nhưng tồn không đổi. |

Mã giao diện Kho nằm trong `warehouse-source` của file HTML. Các phần hiển thị lấy từ `posgieo.html`, `pos_receive.v2`, `pos_count.v1`, `pos_kho.v2`, `pos_stock_units.v1`, `pos_shift.v1` và `pos_prep.v2`. Phần dữ liệu thử chỉ mô phỏng các trường hợp trên.

## Nấu chế biến — v9

Vào Kho → Nấu chế biến. Bản thử dùng lại giao diện của pos_prep.v2, bảng cân của pos_kho.v2 và ô PIN của pos_shift.v1. Cal Sans 400 được nhúng trong màn chế biến. Tất cả định mức, thời gian và số cân dưới đây đều là ví dụ thử giao diện.

- Cốt trà ô long dùng chung trà, đường và tồn quầy với Kho. Chọn tỷ lệ mẻ, nhập PIN 1111, bắt đầu nấu. Thử xem công thức, huỷ có lý do hoặc hoàn thành bằng cách nhập ml.
- Bánh flan dùng gói mẫu. Chọn 0,25 mẻ và quét một lần. Khi hoàn thành, chọn cân cả khay → Nồi inox. Nhập 700 g để thu 200 g sau khi trừ bì 500 g. Có thể cộng nhiều lượt cân.
- Sốt cacao dùng 500 g bột ban đầu. Với 1 mẻ, cân lại 400 g bột còn lại (900 g cả nồi). Thử số khác để mở phần giải trình chênh lệch.
- Chạm lô còn để xem tem, chọn 1–3 bản in thử. Sửa sản lượng cần mã quản lý 3337 và lý do.
- Bột flan và cacao là nguyên liệu mẫu riêng của màn chế biến. Chưa mô phỏng đồng bộ nhiều máy, đối chiếu nhiều mã, phục hồi giao dịch dở dang hoặc dự báo theo doanh số thật.

Các phần còn lại gồm quanlygieo mới, đồng bộ dữ liệu và nghiệp vụ thật.

## Quản lý mới (quanlygieo) — bản chạy thử

File đang dùng: `chay_thu/thu_quanlygieo_moi_v6.html`, menu theo `QUYET_DINH_QUANLY.md` (đợt 1). Mở thẳng bằng trình duyệt. Chỉ là **vỏ**: số liệu là ví dụ, thao tác chỉ đổi trên màn hình, chưa nối dữ liệu. Bản v1–v5 giữ lại để đối chiếu.

**Chuẩn thiết kế từ v6 là `manage.html`** (chuẩn chung của hệ thống), với hai chỗ khác: phông **Cal Sans** và màu chính **navy `#0c3f79`** (khác xanh lá của manage để phân biệt hai app).

Lấy theo manage: thanh bên bo tròn có biểu tượng tròn nhiều màu, thanh chọn điểm bán ở đầu trang (mỗi quán một màu), tiêu đề trang kèm mô tả, tab dạng viên, thẻ bo lớn phủ màu nhẹ, bóng mờ rất nhẹ, hộp thoại trắng nút Huỷ / Lưu ở góc phải, thanh đáy bo tròn trên điện thoại.

Các danh sách vẫn **mỗi thứ một card** (card chia cột từ khoảng 600px). Ở Danh mục, ô tìm trên cùng lọc card đang hiện. Mở Kho là vào ngay Nguyên liệu.

Sửa công thức món, công thức mẻ, topping, bao bì: mỗi thành phần một dòng (chọn, số lượng, đơn vị, xoá), giá vốn tính ngay khi gõ; màn ngang đặt size M và L cạnh nhau. Luật giao diện (v5, chủ dự án chốt):

- **Chỉ dùng phông Cal Sans** (một độ đậm 400). Muốn nổi thì tăng cỡ chữ và dùng màu, không thêm phông khác.
- **Mọi hộp nằm giữa màn hình**, kể cả trên điện thoại; không có hộp trượt từ đáy.
- Danh sách chọn dùng hộp chọn riêng (có tìm, chia nhóm), không dùng ô chọn mặc định của trình duyệt.
- Cam = sắp hết / chờ xử lý, đỏ = âm / hết hạn: phủ cả thẻ. Thẻ bình thường nền trắng.

| Mục | Trong đó có |
|---|---|
| **Đặt hàng** (mặc định) | Gợi ý đơn thứ Hai / đặt lẻ, chép gửi Zalo, tạo đơn, theo dõi nhận, đóng / huỷ đơn, mở phiếu trả tiền ở manage, phiếu nhận và sửa phiếu 3 bước |
| **Kho** | Ô tìm chung · Cần xử lý (8 nhóm việc) · Tra cứu & sổ (Tem, Lô, Sổ kho) · Danh mục (Nguyên liệu, BTP, Bì cân, Vị trí, Đếm) |
| **Món & ưu đãi** | Món (giá, công thức từng size, giá vốn) · Topping · Bao bì · Khuyến mãi, gợi ý bán, phí kênh |
| **Cài đặt** (bánh răng) | Cửa hàng · Quy trình ca · Tự động · Nhật ký & xuất |

Đầu trang có chọn điểm bán («Tất cả» chỉ để xem) và chuông mở Kho → Cần xử lý.

### Mẫu cho `manage`: Lịch làm việc và Tổng kết tháng Gieo

File `mau/mau_manage_gieo_lich_thangket_v1.html`, chờ duyệt. Dùng nguyên CSS và khung của `manage.html` (phông, màu xanh lá của manage), tách khỏi manage đang chạy, số liệu là ví dụ.

- **Tổng kết tháng**: «Tất cả» hiện bốn quán; chọn Gieo ra phần kết tháng: việc chặn chốt, việc chỉ cần biết, đối chiếu (Kế toán, Nhân sự, Kho, Bán hàng), chốt, mở lại có lý do, chênh lệch sau chốt.
- **Lịch làm việc** (điểm Gieo): chép tuần trước, xếp nhanh, báo trùng giờ, ca có chấm công chưa xếp lịch. Vào từ Tổng kết tháng thì có nút quay lại đúng tháng.

Luật «không đổ bóng» vẫn áp cho posgieo mới; quanlygieo v6 dùng bóng mờ nhẹ theo manage.
