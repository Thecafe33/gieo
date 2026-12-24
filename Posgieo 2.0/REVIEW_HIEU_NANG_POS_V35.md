# POS Gieo 2.0 v35 · Hiệu năng quầy và mã dư

[Nhánh Phan-tach-unit-engine tại ba80537](https://github.com/Thecafe33/gieo/tree/ba8053716001f04cd24df024112530922550be4f) · Phạm vi gồm vỏ POS v35, lớp nối, Engine 3 và đường điều phối tác vụ liên quan. Đây là bản chạy với tham số kho=emu. Chưa đo ứng dụng đã triển khai tại quán.

**Nên giữ cơ chế lưu bill tại máy và ưu tiên giảm công việc vẽ lại lịch sử, tải dữ liệu kho và xử lý lặp sau mỗi sự kiện.** Trong bài thử thông thường chưa thấy đứng máy kéo dài. Ở tải cao, dựng lại màn lịch sử đang ẩn chiếm phần đáng kể thời gian thu tiền. Có mã dư, nhưng xóa vài hàm không được gọi sẽ ít tác động đến tốc độ hơn sửa phần đang chạy lặp lại.

## 1. Đo luồng khách chờ

Dùng Chromium trên Cloud, Firebase Emulator RTDB và Firestore, SDK compat 11.10.0 do bộ chạy thử cấp, dữ liệu giả từ tools/noi_kho/e2e_noi_du_bao.js. Giả lập ca đã mở, một món, tiền mặt, không khách thành viên, không định mức trừ kho cho món thử, không máy in vật lý. Mỗi lượt gọi donMoi, chọn món rồi đo từ khi gọi xongDon tới lúc hàm hoàn tất và tới callback requestAnimationFrame thứ hai. Mốc sau chỉ xấp xỉ cơ hội hiển thị. Không bao gồm thời gian khách chọn món, nhập tiền, chờ ngân hàng, in hoặc chờ máy chủ. Gọi guiHet cuối nhóm để kiểm tra hộp chờ. Dữ liệu lịch sử có thêm 14 bill hôm qua. Chưa đo cả ca dài trên tablet hoặc máy có cầu nối máy in.

### So sánh trên cùng trang

Mỗi mức chạy bốn nhóm 10 lượt theo thứ tự gốc, thử, thử, gốc. Bản thử chỉ bỏ qua veHi khi m-hi đang ẩn, giữ cập nhật dữ liệu và phần còn lại. Thay đổi tạm trong bộ nhớ trình duyệt. Các lượt bán làm lịch sử tăng dần. p95 là giá trị gần cuối trong mẫu nhỏ, chưa phải cam kết cho mọi máy.

| Bill có sẵn hôm nay | Chế độ | Trung vị xongDon | p95 xongDon | Trung vị đến khung thứ hai | Tác vụ chính trên 50 ms |
|---|---|---:|---:|---:|---:|
| 500, cách nhau một phút | Gốc | 26,6 ms | 45,1 ms | 38,4 ms | 0 |
| 500, cách nhau một phút | Hoãn vẽ | 18,2 ms | 27,8 ms | 38,9 ms | 0 |
| 1.500, cách nhau một giây | Gốc | 128,2 ms | 186,5 ms | 141,9 ms | 20 |
| 1.500, cách nhau một giây | Hoãn vẽ | 35,6 ms | 46,6 ms | 46,0 ms | 0 |

Ở mức 500 bill trải đều, thời gian ra khung hình gần như nhau. Trong bài thử cực hạn 1.500 bill trong 25 phút, riêng veHi mất trung vị 89,9 ms. Bài thử này nhằm tìm giới hạn. Không suy ra một quán bán 1.500 bill cả ngày cũng gặp độ trễ như vậy. Vỏ lọc 60 phút trước khi vẽ nhưng vẫn phải chuyển đổi và lọc danh sách ngày.

### Điểm phát sinh và cách sửa

- [noi_don.v1.js dòng 73–96](https://github.com/Thecafe33/gieo/blob/ba80537/Posgieo%202.0/noi/noi_don.v1.js#L73-L96) nhận sự kiện value toàn ngày, rà topping bổ sung, chuyển lại từng bill, gộp, sắp xếp, gọi veHi và có thể veDe. [Vỏ dòng 1924–1943](https://github.com/Thecafe33/gieo/blob/ba80537/Posgieo%202.0/chay_thu/thu_posgieo_moi_v35.html#L1924-L1943) tạo lại HTML lịch sử. Ưu tiên chỉ vẽ khi đang xem. Khi mở màn phải làm mới ngay. Giữ cập nhật dữ liệu và đối soát topping dù màn đang ẩn.
- Sau đó cập nhật từng bill theo khóa RTDB, duy trì chỉ mục theo mã và số điện thoại. Giữ giao dịch cục bộ chưa gửi và kiểm tra trường hợp hủy từ máy khác, trùng mã, chuyển ngày, tìm đơn cũ, thêm topping và quay lại từ chi tiết. Không giới hạn dữ liệu nguồn còn 60 phút vì vẫn cần đối soát và tra cứu cả ngày.
- [noi_them.v1.js dòng 144–155](https://github.com/Thecafe33/gieo/blob/ba80537/Posgieo%202.0/noi/noi_them.v1.js#L144-L155) nghe cùng nhánh để tính chỉ tiêu. Dùng một nguồn chung với lịch sử, duy trì tổng theo thay đổi và đối chiếu với phép tính đầy đủ khi tải lại. Hai callback cùng đường dẫn không đồng nghĩa Firebase tính tiền hai lần.
- [noi_kho.v1.js dòng 136–165](https://github.com/Thecafe33/gieo/blob/ba80537/Posgieo%202.0/noi/noi_kho.v1.js#L136-L165) tính định mức để bán. [noi_bao.v1.js dòng 311–317](https://github.com/Thecafe33/gieo/blob/ba80537/Posgieo%202.0/noi/noi_bao.v1.js#L311-L317) lại tính từ giỏ để cập nhật gợi ý. Truyền needPrep đã tính của lần bán được nhận. Chỉ cập nhật một lần, xử lý riêng bill bổ sung không trừ kho.

## 2. Mở ứng dụng và dữ liệu kho

HTML 886.786 byte, trong đó 524.776 byte là nội dung Kho nhúng trong textarea. Tổng HTML và JS nội bộ quan sát lúc mở quầy là 2.349.858 byte trước nén, gồm Engine 3 chiếm 861.731 byte. Chưa tính Firebase SDK, hình, font hay tải thêm sau khi mở Kho. Đây là kích thước tài nguyên giải mã, không phải RAM và không phải lượng truyền sau nén. Các phiên bản v1–v34 nằm trong repo không tự chạy cùng v35.

- Vỏ đã trì hoãn tạo iframe tới khi mở Kho. Tuy nhiên vẫn tải sẵn nội dung nhúng. Có thể tách Kho thành tài nguyên riêng, tải trước khi quầy rảnh, giữ bản cục bộ đã xác minh để không làm hỏng nhu cầu vào Kho khi mất mạng.
- [noi_kho.v1.js dòng 39–100](https://github.com/Thecafe33/gieo/blob/ba80537/Posgieo%202.0/noi/noi_kho.v1.js#L39-L100) tải nhiều script nối tiếp, đợi nhánh mã đang mở và 11 nguồn Firestore trước khi bật bán. Gồm cả stock_containers_gieogieo không lọc. Mỗi snapshot tạo lại mảng từ toàn bộ tài liệu. Trong một cặp tải thử, quầy từ 0 tem tới 3.000 tem đã kết thúc tăng từ 656 lên 1.618 ms và ghi nhận một tác vụ dài 675 ms ở lượt 3.000 tem. Không quy toàn bộ chênh lệch cho một truy vấn. Đây là thời gian tới các cờ sẵn sàng, chưa bao gồm quy trình mở ca.
- Thử giới hạn nguồn tại quầy còn mã đang mở và loại cần thao tác. Tra chứng từ theo ID khi quét, kiểm thử cả tem chưa mở, đóng lại, in bù, gia hạn, cân mẻ và truy xuất lịch sử trước khi thay nguồn. Không bỏ điều kiện sẵn sàng của công thức, giá bán, dữ liệu cửa hàng hoặc các khóa nghiệp vụ.
- [noi_kho_man.v1.js dòng 44–102](https://github.com/Thecafe33/gieo/blob/ba80537/Posgieo%202.0/noi/noi_kho_man.v1.js#L44-L102) tạo thêm ứng dụng Firebase riêng trong iframe và nghe lại nguồn kho. Nên chia sẻ dữ liệu đọc qua lớp nối, hoặc dừng đăng ký chỉ phục vụ hiển thị khi đóng màn, đồng bộ lại lúc mở. Không hủy giao dịch đang cân, ghi, in hay xử lý dở.

**Kiểm tra sau khi rời Kho.** Chạy thêm với 3.000 tem nguyên kiện và hồ sơ nguyên liệu tương ứng. Có 4 đăng ký dữ liệu trong iframe. Sau khi về màn bán, thay đúng mã hiển thị của tem t1. Khung Kho vẫn nhận giá trị mới. Đối tượng đại diện tem t3 không đổi nội dung nhưng được tạo lại ở cả trang chính và iframe. Đây là bằng chứng có xử lý lặp khi màn Kho ẩn. Không có bằng chứng số listener tăng sau mỗi lần mở, vì iframe được dùng lại. Ở lượt này, sẵn sàng khi chưa có tem mất 722 ms, có 3.000 tem mất 1.615 ms.

## 3. Tác vụ nền và cách phân chia

Phiên đầu ghi nhận 28 lần đăng ký qua on và onSnapshot trên trang chính, 5 bộ hẹn lặp của ứng dụng còn hoạt động, thêm một bộ hẹn của SDK. Số này thay đổi khi dùng chức năng khác. Không phải 28 luồng CPU hay 28 kết nối vật lý. Sau 20 lượt bán thử, một khoảng nghỉ 12 giây tiêu tốn khoảng 56 ms thời gian tác vụ chính. Khoảng đo ngắn hơn chu kỳ 30 giây và 10 phút, không đủ để kết luận về tải cả ca.

| Nhóm | Hiện trạng | Đề xuất |
|---|---|---|
| Thu tiền | noi_vo.v1.js:28–65 khóa chạm trong lúc lưu. Engine ghi IndexedDB rồi trả kết quả, xử lý máy chủ qua done. In, tích tem, gợi ý vẫn có phần chạy trên luồng giao diện | Giữ thứ tự lưu trước báo xong. Không chờ dự báo hoặc cập nhật báo cáo. Hiện rõ số bill chưa đồng bộ |
| Đơn và ca | noi_don:87–97 và noi_ca:842–858,1036 kiểm ngày mỗi phút, có kiểm tra ngày cũ và tháo nghe khi đổi ngày | Hợp lý. Không phải cứ mỗi phút tải lại tất cả dữ liệu |
| Bill bổ sung | noi_kho:232 kiểm việc cục bộ mỗi 30 giây. Có mốc chưa xong mới xử lý | Giữ. Phân biệt với hàng chờ bán chung, không gọi gửi lại mọi bill theo chu kỳ ngắn |
| Chốt tồn | noi_kho:548–585 gom món thay đổi, đợi một phút và giới hạn nhịp sau 10 phút. Mở kho có đường chốt riêng | Giữ gom theo món, tránh hai lượt chốt giao nhau. Chốt ca vẫn phải đợi gửi đủ |
| Chỉ tiêu và chuông | noi_them:144–177 và noi_bao:281–322 mỗi 10 phút, chỉ tiêu có lưu tạm 30 phút. Mở chuông cũng làm mới | Gộp các yêu cầu đang chạy, hoãn phần trang trí khi app ẩn và cập nhật khi trở lại |
| Dự báo mẻ | pos_ca_goc:522–528 gom lượt sau 1,5 giây, có cờ busy và again. Mô hình học theo ngày, lưu theo quán và nhường luồng giữa các vòng | Đúng hướng. Nên tải lịch sử sau phần thiết yếu, kiểm soát số truy vấn bản tổng hợp. Không chuyển thao tác trừ kho sang tác vụ có thể bị trì hoãn |
| Máy in và CK | Theo dõi CK được tháo ở noi_vo:169–190. pos_in_goc:1559 trở đi có điều kiện theo cầu nối, tình trạng kết nối và tab ẩn | Giữ kiểm tra. Chưa đo Bluetooth và máy in thật |
| Máy chủ | functions/automation/clock.js:14–55 xét tín hiệu, giờ hẹn và nhịp an toàn. Việc xử lý nền được kích hoạt theo điều kiện | Tách khỏi luồng quầy là hợp lý. Kiểm cấu hình triển khai thực tế, không dùng kích thước file để suy ra worker đang chạy trên POS |

**Chi phí mở app.** Với 28 ngày dữ liệu giả, lần đầu đến lúc dự báo sẵn sàng ghi nhận 138 lần gọi get qua lớp SDK được theo dõi, các lượt sau còn 26. Gồm truy vấn khác của trang. Đây không phải số tài liệu bị tính phí. Mốc lấy mẫu sau khi có dự báo thêm 0,5 giây là 11,4 giây lần đầu và khoảng 6,3 giây khi dùng lại dữ liệu. Các cờ bán, ca, menu, đơn đã bật từ khoảng 0,87–1,69 giây trong cùng loạt. Do đó không cộng cả thời gian dự báo vào độ trễ thu tiền. Hai lượt sau có dữ liệu bill khác nhau và được hưởng cache.

**Rủi ro khi mất mạng dài.** engine3.v1.js:6898–6962 giữ S.chain và S.sold theo mã trong phiên, tìm một bill qua box.all, khi flush thì khởi chạy tất cả việc khác bill bằng Promise.all. S.watch còn giữ đăng ký theo món đã dùng. Chưa đo rò rỉ bộ nhớ. Đo thêm khi chạy xuyên ca và khi mạng trở lại. Ưu tiên get theo khóa, đếm trực tiếp, thử giới hạn đồng bộ đồng thời, chỉ dọn kết quả khi bảo toàn chống thu trùng. Không xóa S.sold theo thời gian một cách tùy ý.

**Màn doanh thu.** noi_don:160–197 đọc nguyên tháng theo lựa chọn, có thể đọc nhiều tháng với báo cáo năm. Đây là tải theo yêu cầu. Ưu tiên tổng ngày và lấy chi tiết khi cần, vô hiệu hóa tổng ngày khi có sửa hoặc bill đến muộn.

## 4. Mã không dùng và mã có chức năng trùng

Đã phân tích cú pháp bằng Acorn và phạm vi biến bằng eslint-scope cho Engine 3, các tệp noi_*, pos_* và script trực tiếp của v35. Kiểm tra thêm tên trong chuỗi HTML và nơi gán lại hàm. Các kết luận sau chỉ áp dụng tại mốc đã kiểm. Không suy ra mọi hàm của màn ít dùng là mã chết.

| Mức chắc chắn | Vị trí | Nhận xét |
|---|---|---|
| Cao | engine3.v1.js:5733 và 6362–6366 | _dutyNowMs và _dutyCase là hàm nội bộ không có tham chiếu đọc hoặc xuất ra. Có thể bỏ sau chạy test nghiệp vụ |
| Cao | engine3.v1.js:6112–6116, 6165 và 6187 | touched và retry trong đúng hai phạm vi này chỉ được gán. Giữ các lệnh nghiệp vụ và biến rtStarted |
| Cao | noi_bao.v1.js:233 và noi_them.v1.js:83 | chonBu và vnD không được đọc |
| Cao trong v35 | thu_posgieo_moi_v35.html:2487 | ghiLyDo chỉ thấy định nghĩa, không thấy nơi gọi hoặc trường ly-ly tương ứng. Kiểm lại các bản sinh dùng chung trước khi bỏ |
| Bị thay thế | pos_ca_goc.v1.js:495,530 và 2001,2007 | Thân cũ _prepSugInitUsed và _prepSugRefreshImpl bị gán lại trước khi PosCa trả API. Giữ bản mới. Chuỗi cũ prepSugLoadHistory, prepDaySumFromRows, _prepSugShift và prepSugCardHTML chỉ phục vụ thân cũ trong tệp này |
| Bị thay thế | pos_goiy_goc.v1.js:473,995,1020,1226–1230 | assistProviderCampaigns bị vô hiệu hóa, assistApplyTopping và assistApplyUpsize đổi sang hàm lớp nối. Bỏ phần cài đặt cũ ở bước sinh, giữ giao diện gọi cần thiết |
| Có chạy nhưng ít giá trị | pos_goiy_goc.v1.js:870–918 và noi_goiy.v1.js:68–103 | assistRender dựng HTML cho ba vùng assistBar cũ không có trong v35. Vỏ tự vẽ gợi ý lần nữa. Giữ tính gợi ý và ghi nhận hiển thị, tách phần vẽ kiểu cũ |
| Chồng lớp | noi_menu.v1.js:139 và noi_goiy.v1.js:68 | Hai nơi gán window.gyDs. Bản gợi ý tải sau thay bản menu khi kết nối. Xác minh cách chạy thiếu module trước khi bỏ phương án dự phòng |
| Cần kiểm tra thêm | pos_ca_goc.v1.js:734–797 và 2069 | Nhóm kiểm tra refill vẫn được xuất dù v35 bỏ quầy. Chưa thấy nơi dùng trực tiếp các API này ở lớp nối. Không xóa trọn nhóm, vì một số hàm dùng chung còn đường gọi khác |

Đặc biệt, không xóa hàm dựa riêng vào đếm tên. Ví dụ assistToggleMain có tham chiếu trong onclick dạng chuỗi. prepSugEvaluate vẫn phục vụ công thức dự phòng. Các file pos_*_goc sinh tự động cần sửa từ tools/noi_kho/trich_ca.js, nau_du_bao.js, trich_goiy.js và trình sinh tương ứng. Vỏ được dựng qua tools/giao_dien_moi/dung_v35.js. Kiểm cả bản máy chủ sau khi sinh lại lõi.

## 5. Thứ tự xử lý

1. Hoãn vẽ lịch sử và chi tiết đang ẩn. Kiểm thử hủy, thêm topping, chuyển ngày và tra cứu sau khi mở lại. So sánh cùng kịch bản trước và sau.
2. Hạn chế đọc toàn bộ tem, gộp nguồn bill hôm nay, thay đổi từng dòng thay vì dựng lại cả danh sách. Đo trên máy quầy với số tem tích lũy thực tế.
3. Tách phần xem kho, báo cáo và tính dự báo khỏi công việc thiết yếu lúc mở. Chỉ cân nhắc Web Worker cho tính toán thuần khi có số đo tác vụ dài. Giữ các tác vụ lưu bill, đồng bộ, xác nhận chuyển khoản và khóa kho hoạt động đúng vòng đời.
4. Dọn mã dư trong trình sinh, thay dần các lớp bọc window bằng một hàm điều phối bán có đầu vào và đầu ra rõ ràng. Thêm kiểm tra tự động phát hiện biến nội bộ không dùng, giữ danh sách ngoại lệ cho API công khai và sự kiện HTML.
5. Trước phát hành, đo cả ca trên thiết bị yếu nhất có máy in, bán nhiều món, CK, tích tem, thay đổi từ máy thứ hai, mất mạng và mở Kho nhiều lần. So thời gian xác nhận, lần khựng trên 50 ms, số đăng ký còn hoạt động, bộ nhớ sau thu gom, số việc chờ và tính đúng tiền, kho, bản in.
