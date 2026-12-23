# Review lần 4 · POS Gieo v34, Quản lý Gieo v7, Engine3 và manage

23/12/2026 · Nhánh `Phan-tach-unit-engine` · [15 commit sau lần 3, đến 1dc14edd](https://github.com/Thecafe33/gieo/compare/c65feca6eaf35acfbfb90aa77f29f0e60ea59795...1dc14edd949d512327d721abadd28773323c4181)

**Chưa nên dùng bản này để duyệt lương, chốt tháng hoặc sửa kho thật.** Tái hiện 12 vấn đề trên dữ liệu giả. Bốn lỗi đầu có thể trực tiếp làm sai tiền hoặc tồn kho khi người dùng thao tác bình thường hay bấm thử lại. Cả 6 tình huống của [lần 3](REVIEW_NOI_ENGINE3_V34_LAN_3.md) đã qua khi thử lại.

## Bốn lỗi cần sửa trước

### 01 · Lương cố định cả tháng chỉ tính một ngày

- Thử GG01 tháng 11/2026, một nhân viên lương cố định 6.000.000đ, không thưởng, phạt hay hao hụt. Lãi lỗ tính đủ 6.000.000đ. Bảng nhân viên đề xuất **200.000đ**, không báo thiếu dữ liệu. Khi chưa có lương duyệt, ô nhập lấy số đề xuất.
- Trong phần tính toán của manage, `addDays` trả về đối tượng ngày. Sau vòng đầu, so sánh đối tượng đó với chuỗi `2026-11-30` khiến vòng lặp dừng. Hàm cùng tên ở giao diện thuộc phạm vi khác. Xem [manage.html · 1159](https://github.com/Thecafe33/gieo/blob/1dc14edd949d512327d721abadd28773323c4181/manage.html#L1159), [manage.html · 2911](https://github.com/Thecafe33/gieo/blob/1dc14edd949d512327d721abadd28773323c4181/manage.html#L2911), [manage.html · 4663](https://github.com/Thecafe33/gieo/blob/1dc14edd949d512327d721abadd28773323c4181/manage.html#L4663) và [lai_lo.v8.js · 623](https://github.com/Thecafe33/gieo/blob/1dc14edd949d512327d721abadd28773323c4181/lai_lo.v8.js#L623).
- Dùng cùng cách duyệt ngày với lãi lỗ, giữ ngày ở một kiểu và gộp theo mã nhân viên. Thử tháng 28–31 ngày, tháng chưa hết và đổi mức lương giữa tháng. Với ca trên, lương trước điều chỉnh phải là 6.000.000đ.

### 02 · Đọc bill lỗi một lần vẫn chốt được doanh thu 0đ

- Tháng 11 chỉ có một bill chuyển khoản 50.000đ ngày 11/11. Đọc dòng tiền thành công. Cho lần đọc thứ hai cùng đường bill của lãi lỗ lỗi đúng một lần. Kết quả là **chuyển khoản 50.000đ, doanh thu 0đ, số việc chặn chốt bằng 0**. Đã gọi `closeGieoMonth` và ghi được bản chốt 0đ vào kho dữ liệu giả.
- Hàm đọc chỉ ghi cảnh báo khi một nguồn lỗi. Ngày cũ thiếu bill vẫn được lưu vào `daily_sales_cache_gieogieo`. Lần đọc sau khi mạng bình thường tiếp tục ra 0đ. Xem [lai_lo.v8.js · 79](https://github.com/Thecafe33/gieo/blob/1dc14edd949d512327d721abadd28773323c4181/lai_lo.v8.js#L79), [lai_lo.v8.js · 425](https://github.com/Thecafe33/gieo/blob/1dc14edd949d512327d721abadd28773323c4181/lai_lo.v8.js#L425), [manage.html · 2889](https://github.com/Thecafe33/gieo/blob/1dc14edd949d512327d721abadd28773323c4181/manage.html#L2889), [manage.html · 2934](https://github.com/Thecafe33/gieo/blob/1dc14edd949d512327d721abadd28773323c4181/manage.html#L2934).
- Trả về ngày và nguồn đọc lỗi. Chặn chốt, không lưu tổng ngày khi thiếu nguồn. Dùng chung kết quả đọc bill cho dòng tiền và lãi lỗ. Kiểm tra cả trường hợp lỗi ở kho lưu trữ, đường cũ và đường mới. Sau khi đọc lại thành công mới cho chốt 50.000đ.

### 03 · Thử lại bill bổ sung có thể bán hai lần

- Bổ sung sau kết ca một bill tiền mặt 30.000đ dùng 10g trà. Giả lập máy không lưu được danh sách việc còn lại `gg_bo_sung_gg01` đúng một lần, rồi chọn **Thử lại**. Có hai bản ghi cùng số bill, cùng trạng thái `xong`, mỗi bản 30.000đ. Tồn từ 1.000g còn **980g**, đúng ra 990g.
- Engine đã nhận đơn trước khi POS lưu việc bổ sung. Lỗi ở bước sau làm màn hình gọi lại toàn bộ giao dịch với mã mới. Xem [noi_kho · 154](https://github.com/Thecafe33/gieo/blob/1dc14edd949d512327d721abadd28773323c4181/Posgieo%202.0/noi/noi_kho.v1.js#L154), [noi_kho · 179](https://github.com/Thecafe33/gieo/blob/1dc14edd949d512327d721abadd28773323c4181/Posgieo%202.0/noi/noi_kho.v1.js#L179), [noi_kho · 214](https://github.com/Thecafe33/gieo/blob/1dc14edd949d512327d721abadd28773323c4181/Posgieo%202.0/noi/noi_kho.v1.js#L214), [noi_vo · 49](https://github.com/Thecafe33/gieo/blob/1dc14edd949d512327d721abadd28773323c4181/Posgieo%202.0/noi/noi_vo.v1.js#L49).
- Cố định mã giao dịch từ lần bấm đầu. Lưu việc bổ sung cùng đơn chờ gửi. Khi đã nhận đơn, chỉ thử lại phần còn thiếu. Thử thêm đóng mở ứng dụng ngay sau lỗi. Phải còn đúng một bill, một khoản thu và một lần trừ kho.

### 04 · Sửa phiếu nhận rồi thử lại làm trừ tồn hai lần

- Nhận 100 ly không tem, sửa về 80. Cho bước ghi phiếu lỗi sau khi kho đã lưu. Bấm xác nhận lại, ứng dụng báo thành công.

| Sau bước | Phiếu nhận | Sổ nhập | Tồn thực ghi |
|---|---:|---:|---:|
| Ban đầu | 100 | 100 | 100 |
| Ghi phiếu lỗi | 100 | 80 | 80 |
| Thử lại | 80 | 80 | **60** |

- [ql_goc · 423](https://github.com/Thecafe33/gieo/blob/1dc14edd949d512327d721abadd28773323c4181/Posgieo%202.0/noi/ql_goc.v1.js#L423) gọi Engine cập nhật tồn và sổ trước khi [ql_goc · 445](https://github.com/Thecafe33/gieo/blob/1dc14edd949d512327d721abadd28773323c4181/Posgieo%202.0/noi/ql_goc.v1.js#L445) ghi phiếu riêng. Xem [engine3.v1.js · 5203](https://github.com/Thecafe33/gieo/blob/1dc14edd949d512327d721abadd28773323c4181/engine3.v1.js#L5203).
- Đọc lại phiên bản phiếu và ghi phiếu, sổ, tem, tồn trong cùng giao dịch. Nếu phải chia bước, giữ mã lần sửa để chạy tiếp an toàn. Thử lại hoặc mở lại app đều phải ra 80 ở cả ba nơi.

## Tám vấn đề còn lại

| Mức | Tình huống đã thử và tác động | Cách sửa và điểm kiểm tra |
|---|---|---|
| Cao · 05 | **Bổ sung ngày cũ vẫn thiếu doanh thu.** Đọc 18/12 có 50.000đ, thêm bill 30.000đ và dấu `pl_dirty`, đọc lại tổng kết ngày 23/12. Cả doanh thu và tiền chuyển khoản vẫn 50.000đ. POS cho chọn ngày chốt gần nhất trong 14 ngày, nên có thể gặp sau khi quán nghỉ vài ngày. | [noi_vo · 70](https://github.com/Thecafe33/gieo/blob/1dc14edd949d512327d721abadd28773323c4181/Posgieo%202.0/noi/noi_vo.v1.js#L70), [noi_kho · 231](https://github.com/Thecafe33/gieo/blob/1dc14edd949d512327d721abadd28773323c4181/Posgieo%202.0/noi/noi_kho.v1.js#L231), [lai_lo.v8.js · 389](https://github.com/Thecafe33/gieo/blob/1dc14edd949d512327d721abadd28773323c4181/lai_lo.v8.js#L389), [manage.html · 1610](https://github.com/Thecafe33/gieo/blob/1dc14edd949d512327d721abadd28773323c4181/manage.html#L1610). Khi bill ghi thành công, bỏ số đã lưu của đúng quán và ngày ở cả hai nơi. Dấu tính lại lãi lỗ chưa làm mất hiệu lực tổng bán đã lưu quá 3 ngày và số doanh thu trong máy. Thử cả hủy và thêm topping. Ca này phải ra 80.000đ. |
| Cao · 06 | **Sửa phiếu hợp lệ lần hai làm lệch sổ.** Không gây lỗi mạng, sửa 100 → 80 → 75. Phiếu và tồn còn 75, sổ nhập dừng ở 80. | [engine3.v1.js · 5203](https://github.com/Thecafe33/gieo/blob/1dc14edd949d512327d721abadd28773323c4181/engine3.v1.js#L5203) lọc bỏ dòng đã có `correctedAt`. Bám theo dòng nhập gốc, lưu lịch sử từng lần sửa. Phân biệt lần sửa mới với thử lại ở mục 04. |
| Cao · 07 | **Hai máy quyết định trái nhau về kiểm kho.** Duyệt phiếu đếm 90 thay cho 100. Từ màn mở trước đó bấm từ chối. Phiếu thành “Từ chối” trong khi tồn vẫn 90. | [ql_xl · 89](https://github.com/Thecafe33/gieo/blob/1dc14edd949d512327d721abadd28773323c4181/Posgieo%202.0/noi/ql_xl.v1.js#L89), [ql_goc · 520](https://github.com/Thecafe33/gieo/blob/1dc14edd949d512327d721abadd28773323c4181/Posgieo%202.0/noi/ql_goc.v1.js#L520), [ql_goc · 548](https://github.com/Thecafe33/gieo/blob/1dc14edd949d512327d721abadd28773323c4181/Posgieo%202.0/noi/ql_goc.v1.js#L548). Chỉ máy giành được quyền xử lý phiếu đang chờ mới được cập nhật. Máy kia phải tải lại. Có cách tiếp tục nếu mất mạng giữa các dòng. |
| Cao · 08 | **Lưu món lỗi tạo hai món cùng tên.** Tạo Trà 30.000đ có định mức, cho ghi công thức lỗi một lần rồi bấm lại. Menu có hai mã, một mã thiếu công thức. POS lọc theo tên và giá nên có thể bán nhầm mã. | [ql_mon · 165](https://github.com/Thecafe33/gieo/blob/1dc14edd949d512327d721abadd28773323c4181/Posgieo%202.0/noi/ql_mon.v1.js#L165), [noi_menu · 33](https://github.com/Thecafe33/gieo/blob/1dc14edd949d512327d721abadd28773323c4181/Posgieo%202.0/noi/noi_menu.v1.js#L33). Giữ mã món suốt lần tạo, lưu công thức đã nhập trước khi cho POS thấy món. Thử lại phải chỉ có một mã và trừ đúng nguyên liệu. |
| Cao · 09 | **Hai lần tạo cửa hàng cùng lấy GG02.** Hai yêu cầu cùng đọc danh sách chỉ có GG01, cả hai báo thành công, cuối cùng chỉ còn hồ sơ thứ hai. | [ql_cai · 111](https://github.com/Thecafe33/gieo/blob/1dc14edd949d512327d721abadd28773323c4181/Posgieo%202.0/noi/ql_cai.v1.js#L111). Đặt trước mã cửa hàng và mã đăng nhập bằng giao dịch có kiểm tra trùng trước khi chép danh mục. Thử đồng thời phải được hai mã riêng hoặc một lần bị từ chối rõ ràng. |
| Vừa · 10 | **Sổ thiếu bán thành phẩm đã bán.** Một bill dùng 10 đơn vị nguyên liệu và 30g trân châu. Engine trả −30g khi hỏi bán thành phẩm. Sổ chỉ hiện −10 đơn vị nguyên liệu. | [ql_tra · 52](https://github.com/Thecafe33/gieo/blob/1dc14edd949d512327d721abadd28773323c4181/Posgieo%202.0/noi/ql_tra.v1.js#L52), [engine3.v1.js · 6805](https://github.com/Thecafe33/gieo/blob/1dc14edd949d512327d721abadd28773323c4181/engine3.v1.js#L6805). Gọi thêm `kind: 'prep'` cùng danh sách ngày. [engine3.v1.js · 6773](https://github.com/Thecafe33/gieo/blob/1dc14edd949d512327d721abadd28773323c4181/engine3.v1.js#L6773) dùng lại bill trong 15 giây nên hai lời gọi sát nhau chia sẻ lượt đọc. Làm mới ngày hiện tại khi quay lại sổ. |
| Vừa · 11 | **Sổ phiếu nhận hiện 0 cái dù nhận 80.** Dựng một dòng theo mẫu POS có `qtyGoodBase: 80`. Màn tra cứu trả “0 cái”. | [pos_kho_goc · 2967](https://github.com/Thecafe33/gieo/blob/1dc14edd949d512327d721abadd28773323c4181/Posgieo%202.0/noi/pos_kho_goc.v1.js#L2967), [ql_tra · 103](https://github.com/Thecafe33/gieo/blob/1dc14edd949d512327d721abadd28773323c4181/Posgieo%202.0/noi/ql_tra.v1.js#L103). Ưu tiên `qtyGoodBase`, giữ số 0 hợp lệ và đối chiếu phiếu sau khi sửa. |
| Vừa · 12 | **Tra cứu lô còn 100g dù số trực tiếp còn 70g.** Thử lô đang dùng với bản lưu 100g và số trực tiếp 70g. Hàm hiển thị vẫn trả 100. | [ql_tra · 36](https://github.com/Thecafe33/gieo/blob/1dc14edd949d512327d721abadd28773323c4181/Posgieo%202.0/noi/ql_tra.v1.js#L36), [ql_tra · 73](https://github.com/Thecafe33/gieo/blob/1dc14edd949d512327d721abadd28773323c4181/Posgieo%202.0/noi/ql_tra.v1.js#L73), [engine3.v1.js · 5877](https://github.com/Thecafe33/gieo/blob/1dc14edd949d512327d721abadd28773323c4181/engine3.v1.js#L5877). Dùng số hiện tại theo mã bán thành phẩm và mã lô, kể cả khi bằng 0. Chỉ dùng số lưu khi chưa có số trực tiếp, giữ quy tắc lô đã hết hoặc hủy. |

## Lượt đọc và ghi có thể giảm

- **Tổng kết tháng** đang đọc bill cho dòng tiền rồi đọc lại cho lãi lỗ khi cả hai chưa có dữ liệu lưu. Đã đếm hai lượt cùng đường bill ngày 11/11 ở mục 02. Nên lấy một danh sách bill hợp lệ theo quán và ngày, rồi tính hai bảng từ cùng danh sách.
- **Hao hụt** được đọc cho lãi lỗ rồi lặp lại khi tính lương. Khi tính tháng với `truLuong:true`, ghi nhận 3 truy vấn sổ nguyên liệu và 2 truy vấn sổ bán thành phẩm trong ca thử không có hao hụt. Có thể giảm từ 5 xuống 3 truy vấn này bằng cách dùng chung hai tập `WASTE`, chỉ đọc thêm `ADJUSTMENT`. Vẫn cần đọc hồ sơ phân trách nhiệm riêng. Đối chiếu `lai_lo.v8.js` tại `computeWasteByDateRange` và `haoHutTruLuong`.
- **Kiểm kê cuối ca** với 10 loại, mỗi loại 1 lô vẫn thấy 2 lượt đọc cả danh sách, 20 tài liệu trả về và 10 lượt cập nhật đồng bộ lô. Giống lần 3. Nên dùng lại danh sách nếu phiên bản chưa đổi và chỉ ghi lô thay đổi. Các số trên đo ở bước được theo dõi, chưa phải tổng chi phí Firebase.

## Kiểm tra lại sáu lỗi POS lần 3

| Ca thử | Kết quả lần này |
|---|---|
| Đang mở thanh toán, máy khác đóng ngày | Chặn đơn mới và giữ giỏ |
| Bổ sung bill, ghi tiền vào hồ sơ ngày cũ lỗi | Chạy bù hai lần vẫn chỉ có một khoản 30.000đ. Mục 03 là lỗi khác, xảy ra sớm hơn khi lưu việc trên máy |
| Lô 200g hết hạn giữa lúc cân | Ghi hủy 200g, chênh lệch bằng 0 |
| Đồng bộ tem lỗi rồi chốt lại | Lần đầu báo lỗi, lần sau cả hai nơi cùng 990g |
| Tắt quy tắc châm hàng trước khi hủy | Quầy trở lại 25g, lượng chờ châm về 0 |
| Hủy đơn có topping đang khóa | Hiện đã hủy và chờ hoàn kho. Mở khóa xong tồn trở về 1.000g |

## Phạm vi và thứ tự kiểm tra sau sửa

1. Sửa 01–04 trước, chạy cùng 05–06 vì dùng chung phần tính tháng và sửa phiếu. Đối chiếu số hiển thị, phiếu lương, bản chốt và sổ sau khi mở lại.
2. Xử lý 07–09, thử hai máy cùng lúc và ngắt kết nối giữa từng bước ghi. Sửa 10–12 rồi so chéo màn tra cứu với chi tiết từng món và từng lô.
3. Đo lại lượt đọc trên cùng dữ liệu sau khi số liệu khớp. Giữ kiểm thử đọc bill cũ và mới, loại bill hủy và dòng trừ kho bổ sung. Khi thay đổi phần dùng chung của manage, chạy lại kiểm thử bill của The cafe 33 và XOFA.

**Đã chạy đạt 9 tệp kiểm thử Node** trong `tests/` gồm `bill_chung`, `bill_live`, `bill_nam_moi`, `lai_lo`, `manage_doc_theo_bam`, `manage_hao_hut_tru_luong`, `engine2_pos_v5`, `engine3_can_lai` và `engine3_cau_noi` (đuôi `.test.js`). Bài đối chiếu hao hụt với quản lý cũ đã qua, nhưng chưa kiểm tra vòng tính lương cố định của cả tháng.

**Giới hạn** · Các tình huống bổ sung chạy bằng Node với mã tại commit trên, dữ liệu và giao diện giả lập. Ca hai máy mô phỏng các yêu cầu đồng thời hoặc thao tác từ màn đã mở sẵn. Chưa chạy xuyên suốt trên trình duyệt, thiết bị thật hay Firebase thật. Không kiểm thử giao dịch ngân hàng thật. Xác nhận ngân hàng do Cloud Functions phụ trách. Chỉ thêm báo cáo, không sửa ứng dụng và không triển khai.
