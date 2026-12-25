# Review lần 8 · POS v35, Quản lý v8, manage và Engine3

Ngày 25/12/2026 · Nhánh `Phan-tach-unit-engine` · [53 commit kể từ lần 7](https://github.com/Thecafe33/gieo/compare/9772e8cde5212a4fcd63298a8756464f5fa70990...c5493a08400e270ff98795ceaa983895062fdfa6) · Bản kiểm tra `c5493a08`.

**Cho chạy thử có đối chiếu. Chưa nên giao quán tự vận hành hoàn toàn.** Ca bình thường bán đủ 9 đơn, giao két và đóng ngày khớp. Rủi ro lớn nhất là hủy lô sát lúc bán, mất kết nối khi hủy, dùng lô thiếu hạn và tính trùng lương. Có 7 nhóm phát hiện dưới đây. Các số lệch là kết quả mô phỏng riêng từng tình huống, không phải thiệt hại đã ghi nhận tại quán.

## Ca 5 người

Mô phỏng ngày 23/12 theo giờ Việt Nam. Lan quản lý từ xa. Minh fulltime pha chế 07:00–15:00. An part-time nhận đơn 07:00–12:00, Bình nhận đơn 11:55–17:00, Chi pha chế 14:55–21:00 và đứng một mình sau 17:00.

| Việc | Kết quả |
|---|---|
| Bán hàng | Máy chặn đúng khi chưa mở, chưa xong việc đầu ca và khi người cuối đã ra ca. Trong ca bán 9/9 đơn × 30.000đ, kể cả 3 đơn lúc Chi đứng một mình. |
| Tiền | Đầu ca 500.000đ. An giao Bình 560.000đ, Bình giao Chi 620.000đ. Cuối ngày 680.000đ gồm vốn két và 180.000đ tiền mặt. Thêm 90.000đ chuyển khoản, doanh thu 270.000đ. |
| FIFO | Trà 15 + 85g, trân châu 35 + 165g. Mỗi ly trừ 10g và 20g. Ly thứ hai lấy 5 + 5g trà và 15 + 5g trân châu. Sau 9 ly còn 10g và 20g, đúng cả hai lô. |
| Đóng ngày | Ca có nhiều người nhưng cuối ngày chỉ còn Chi. Chi không tự ký nhận bằng mã cá nhân, Lan không có ca tại quầy. Dùng mã quản lý thì đóng được, ghi tự nhận và có cảnh báo trong lần chạy bình thường. Nếu thiếu người nhận và quản lý không sẵn sàng, bước bàn giao sẽ phải chờ. |
| Engine3 phân việc | Thử riêng trên dữ liệu ca với tình huống cần cân đối chứng. Khi có hai người đủ vai trò, Engine tạo việc M3 và loại Chi là người đã cân. Khi chỉ còn một người đủ vai trò, Engine hoãn đối chứng, vẫn có cân ngẫu nhiên M0. Chưa chứng minh có người nhận ngay tại thời điểm sinh việc. |

**Phạm vi máy chủ.** `functions/automation/engine3.json` trong bản này có `stores` rỗng. Theo cấu hình trong kho mã, đường mặc định vẫn dùng máy xử lý cũ. Đã thử cục bộ cả tắt và bật Engine3. Kết quả phân việc trên đây thuộc bài thử bật Engine3, chưa xác nhận quán thật đã chuyển. Không đổi công tắc.

## 7 nhóm cần xử lý

Các dòng mã bên dưới tính tại `c5493a08`. Tên tệp ngắn của POS và Quản lý nằm trong `Posgieo 2.0/noi/`. “Tồn nhanh” là số máy bán trừ ngay trên Realtime Database. “Sổ kho” là số lưu tại Firestore.

### 1. Cao · Vừa bán xong, bấm bỏ lô hết hạn ghi thừa 20g hao hụt

- Lô U có 35g, lô P có 165g. Lúc 07:10:00 bán 20g từ U, 07:10:01 U hết hạn, 07:10:02 chọn **Bỏ đi**. Tồn nhanh còn 15g nhưng sổ kho chưa cập nhật. Màn báo đã hủy 35g.
- Nhật ký hủy ghi −35g thay vì −15g. Tồn nhanh U xuống −20g. Sau `sale.syncStock`, tổng sổ kho vẫn đúng 165g nhưng nhật ký hủy vẫn thừa 20g và U vẫn âm. Chỉ kiểm tổng cuối ngày sẽ bỏ sót.
- `noi_kho.v1.js` 589–613 có độ trễ đồng bộ. `pos_ca_goc.v1.js` 28–39, 58–61, 90–98 lấy số dư từ sổ. `noi_ca.v1.js` 383–418 chuyển số này sang thao tác hủy, thiếu trường `con` cho nhánh nhận diện hủy hết ở `engine3.v1.js` 4792–4798, 4815–4825.
- **Sửa trước** bằng cách khóa thao tác trên đúng lô, chốt số còn sau các lượt bán và ghi hủy đúng phần đó một lần. Thử thêm lô vừa bán hết và hai máy bấm bỏ cùng lúc. Đạt khi U về 0, hủy đúng 15g hoặc 0g, không mất phần bán.

### 2. Cao · Hủy đã ghi sổ nhưng tồn nhanh lỗi, cuối ngày vẫn dư 20g

- Chạy lại từ 200g. Hủy 20g của U, cho ghi sổ thành công rồi làm các lần cập nhật tồn nhanh đều lỗi. Có cảnh báo, hàm vẫn trả về thành công. Sổ còn 180g, máy bán còn 200g.
- Nối lại rồi bán 20g. Đúng ra lấy U 15g và P 5g, còn 160g. Máy lấy cả 20g từ U. Gọi lại `sale.syncStock` vẫn còn **180g**, không báo thiếu hồ sơ hay hạn. Đây là lần cập nhật chưa chạy thành công, khác trường hợp đã cập nhật nhưng mất phản hồi.
- `engine3.v1.js` 4779–4810, 4815–4825, 7135–7146 và `pos_kho_goc.v1.js` 2692–2699. Dấu chờ trong bộ nhớ được xóa trước khi cập nhật tồn nhanh xong.
- **Sửa** bằng cách lưu việc chờ theo mã lượt hủy và lô cùng lúc ghi sổ. Xử lý lại đúng một lần khi có mạng, giữ riêng lô chưa khớp khỏi FIFO. Thử tắt app, mở lại, gửi lại hai lần. Chỉ có một dòng hủy, tồn U 0g và P 160g.

### 3. Cao · Lô tính hạn theo giờ nhưng thiếu giờ hết hạn vẫn được chọn

- Đặt U có hạn 2 giờ, `shelfLifeType=hours`, `expiresAt=null`, tồn nhanh chưa có `han`. Có lô P hợp lệ. Máy vẫn lấy U 20g. Đến lúc đồng bộ mới báo U trong `thieuHan` với 15g còn lại. Chưa có căn cứ kết luận U thực tế đã hết hạn.
- `engine3.v1.js` 179–184, 6668–6673, 7149–7152. Hàm lấy hạn trả 0 khi thiếu thời điểm hết hạn, trùng với cách biểu diễn không giới hạn.
- **Sửa** bằng cách tách rõ chưa biết hạn và không áp dụng hạn. Khi chưa biết, ưu tiên lô đã xác minh, báo phần thiếu nếu không đủ. Thử cả hồ sơ thiếu trường và bộ nhớ đệm có dữ liệu cũ. Không khóa các món khác.

### 4. Cao · Nhập ca đồng thời có thể cộng thừa 80.000đ và vẫn kết tháng

- Gửi đồng thời hai lượt `writeShift` cho An cùng ngày ở gg01, 07:00–12:00 và 08:00–12:00. Cả hai đều ghi thành công. Gửi lần lượt thì lượt sau bị từ chối.
- Đối chiếu tháng 12 với mức 20.000đ/giờ. Ca thật 5 giờ là 100.000đ, bảng tính ghi 9 giờ là **180.000đ**. Màn đã nhận ra trùng, nhưng `gieoMonthBlocks` trả 0. Đặt ngày thử 03/01/2027, kết tháng 12 vẫn thành công.
- `manage.html` 2734–2751, 3175, 3192–3199, 5110, 5144. Kiểm tra trước rồi thêm bản ghi riêng nên hai lượt có thể cùng vượt qua.
- **Sửa** bằng cách kiểm và ghi trong cùng giao dịch, dùng khóa chung theo nhân viên và ngày cho các điểm Gieo, tính cả ca qua đêm. Chặn kết tháng Gieo khi còn ca trùng chưa xử lý. Thử hai máy lưu đồng thời, chỉ tính 5 giờ sau xác minh. Giữ nguyên luồng của The Cafe 33 và XOFA.

### 5. Cao · Hai máy có thể ghi gia hạn lần hai và xác nhận sai tem

- Hai màn cùng mở khi lô chưa có lần gia hạn nào. Lần lượt lưu lúc 07:06 và 07:07 từ hai bản đã mở. Cả hai đều ghi vào lịch sử theo quyền nhân viên, không hỏi quản lý ở lượt thứ hai. Hạn cuối cách lần đầu một phút, không phải cộng thêm hai ngày.
- Thử riêng việc dán tem. Đã in giả lập hạn A, có hạn B mới trước khi bấm **Đã dán**. Hệ thống đánh dấu B đã dán, A chưa dán, lô biến khỏi danh sách chờ. Tem đang cầm có thể khác hạn trên máy.
- `noi_ca.v1.js` 420–429 đếm từ bản đã mở. `pos_ca_goc.v1.js` 71–86 thêm lịch sử. `noi_han.v1.js` 12, 25–30, 53–66 và `noi_kho_man.v1.js` 148–151 xác nhận theo lô và lần mới nhất.
- **Sửa** bằng cách đối chiếu phiên bản ngay khi lưu và gắn mã lần gia hạn với tem in. Nếu có thay đổi, tải lại và yêu cầu đúng người duyệt. Xác nhận A không được làm mất việc dán B.

### 6. Vừa · Đã đóng ngày nhưng quản lý có thể thiếu cảnh báo tự nhận két

- Chỉ làm lỗi lần ghi `alerts_gieogieo/handover_self_<ngày>` sau khi trạng thái đã là `handed_over`. POS báo chưa lưu được. Tải lại, tiếp tục đóng ngày thành công. Sổ vẫn lưu `selfReceived=true` và `manager_code`, tiền đúng, nhưng danh sách cảnh báo không có sự kiện này.
- `noi_ca.v1.js` 1206–1232 và `ql_xl.v1.js` 36, 78. Quản lý từ xa có thể bỏ sót ca cần đối chiếu nếu chỉ xem mục xử lý.
- **Sửa** bằng cách ghi chung bàn giao và cảnh báo hoặc lưu việc gửi bù theo ngày. Mở lại hai lần phải có đúng một cảnh báo, không phải bàn giao lại.

### 7. Vừa · Quét một gói trước khi nấu tìm cùng mã hai lần

- Với nguyên liệu cần 2 gói, quét L11 một lần. Ghi đúng 1 gói, nhưng đếm được **2 lần gọi** `stock_containers_gieogieo.where('code','==',ma).get()`. Đây là số lần gọi truy vấn, chưa đo phí Firestore.
- `noi_kho_man.v1.js` 327–334 tra mã để chọn dòng. `pos_kho_goc.v1.js` 1586–1596 tra lại trong `prepStartGateScan` qua `engine3.v1.js` 149–168.
- **Sửa** bằng cách truyền kết quả tra đầu vào bước nhận gói trong đúng lượt quét đó. Giữ kiểm tra khi thực sự bắt đầu nấu ở `pos_kho_goc.v1.js` quanh dòng 1664. Đạt khi mỗi lượt tìm một lần và hai máy vẫn không thể cùng dùng một gói.
- Kiểm tra thêm hàm quét nối tiếp bằng phản hồi máy quét giả lập. A → B ghi đủ, A → A → B không ghi trùng. Hủy, từ chối mã hoặc rời màn không mở tiếp vòng quét.

## Kiểm lại 8 mục lần 7

| Mục | Kết quả lần này |
|---|---|
| A · Chi két | Trên POS mới, chưa trả 40.000đ thì giữ 560.000đ. Trả hôm nay còn 520.000đ, kể cả khoản theo kỳ hoặc ghi ngày trước. |
| B · Vai trò ca nhập tay | Giữ vai trò nhận đơn của An. Lệch 2g trị giá 200đ, Engine và manage cùng phân Minh 100đ, Chi 100đ, An 0đ. |
| C · Ca chồng giờ | Chặn khi lưu tuần tự. Còn trường hợp lưu đồng thời ở mục 4. |
| D · Giao két | Sau An → Bình, yêu cầu cũ An → Minh bị từ chối. Giả lập lỗi ghi giữa chừng vẫn giữ An. Thử lại chuyển đúng sang Bình. |
| E · FIFO và hạn | Biết U hết hạn thì bỏ qua, hai đơn lấy từ P, còn U 35g và P 125g. Khi bộ nhớ đệm rỗng và truy vấn quá hạn chờ, hai đơn vẫn ghi, mỗi đơn báo thiếu 20g và không tự trừ lô chưa rõ. Còn mục 3 khi hồ sơ có dữ liệu nhưng thiếu hạn. |
| F · Giao ly | Làm lỗi giao ca thì còn `cho_giao`. Thử lại thành công mới chuyển `da_giao`. |
| G · Mục tiêu tháng | Thêm bill 100.000đ vào ngày trước, mục tiêu 310.000đ cập nhật từ 61% lên 93%. |
| H · Kết tháng | Còn 200đ hao hụt chờ phân bổ thì có một lý do chặn và không kết được. Ca trùng dùng kiểm tra khác, xem mục 4. |

## Thứ tự sửa và mức xác minh

1. Ưu tiên hủy lô và khôi phục tồn (1–2), hạn và tem (3, 5). Đối chiếu cả số bán, số hủy, từng lô và tổng kho sau khi nối lại.
2. Chặn kết lương trùng trước kỳ chốt tiếp theo (4). Bảo đảm quản lý nhận đủ cảnh báo bàn giao (6).
3. Giảm truy vấn quét (7). Chạy lại trên hai máy thật cùng một lô, một gói, một lượt giao ca và một ca nhập tay trước khi mở rộng.

**Kiểm thử cục bộ.** 18/19 bộ được chọn chạy đạt, gồm xử lý nền, hàng đợi, dự báo, nhân sự, phân bổ, đơn hàng, chi két, lãi lỗ và đọc doanh thu. Bộ `tests/manage_hao_hut_tru_luong.test.js` dừng ở dòng 29 do môi trường trích hàm thiếu `_hoSoPhanBo`. Đã kiểm riêng qua hàm của manage với dữ liệu ca trên. Cần bổ sung hàm phụ cho bộ thử này.

Dùng Node 24, các hàm POS, quản lý, manage và Engine3 với Firebase giả lập dựa trên `tests/lib/fakefb`, mô phỏng đồng hồ, giao diện, phản hồi máy quét và lỗi ghi. Các ca bổ sung chạy cục bộ. Chưa chạy trọn luồng trên Android, camera, máy in, ngân hàng hay Firebase thật. Chưa thử xóa hoặc nhập dữ liệu hàng loạt. Chỉ thêm báo cáo, không sửa mã ứng dụng, không triển khai.
