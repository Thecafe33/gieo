# Review lần 5 · POS v34, Quản lý Gieo v7, Engine3 và manage

23/12/2026 · `Phan-tach-unit-engine` · [Commit 09088d1c](https://github.com/Thecafe33/gieo/commit/09088d1c30271baefee0bed998ce01a0b35ac0f8) · [Review lần 4](REVIEW_NOI_ENGINE3_V34_LAN_4.md)

**12 tình huống gốc đã qua khi chạy lại.** Thử thêm lúc gửi bill chậm, đổi trạng thái tem và xử lý dở giữa hai máy, mình tái hiện được 7 vấn đề. Ưu tiên 01–05 trước khi dùng để chốt số thật. Mục 06 có thể gây nhiều lượt đọc lúc mạng lỗi. Mục 07 dễ làm người xem báo cáo hiểu nhầm số liệu.

## 01 · Cao · Bill bổ sung đến muộn vẫn bị bỏ ngoài doanh thu

- POS đánh dấu cần tính lại và xóa bản lưu ngay khi Engine nhận bill trên máy. Việc gửi lên máy chủ có thể hoàn tất sau đó. Xem [noi_kho · 170](https://github.com/Thecafe33/gieo/blob/09088d1c30271baefee0bed998ce01a0b35ac0f8/Posgieo%202.0/noi/noi_kho.v1.js#L170), [noi_kho · 248](https://github.com/Thecafe33/gieo/blob/09088d1c30271baefee0bed998ce01a0b35ac0f8/Posgieo%202.0/noi/noi_kho.v1.js#L248), [engine3.v1.js · 6759](https://github.com/Thecafe33/gieo/blob/09088d1c30271baefee0bed998ce01a0b35ac0f8/engine3.v1.js#L6759).
- Đã giữ chậm bước gửi của POS. Khi bill còn trong hàng chờ, dấu đã được ghi. Cho báo cáo lưu lại số cũ rồi mới cho gửi xong. Hàng chờ về 0, dấu vẫn như cũ, hàm kiểm tra trả về “không cần tính lại”.
- Thử riêng phía manage với ngày 18/12 đã có 50.000đ, xem vào 23/12. Ghi dấu, xóa bản lưu, mở báo cáo trước khi bill bổ sung 30.000đ đến. Mở lại sau khi bill đến vẫn **50.000đ** cả doanh thu lẫn chuyển khoản. Xóa bản lưu lần nữa mới ra **80.000đ**. Xem [lai_lo.v8.js · 436](https://github.com/Thecafe33/gieo/blob/09088d1c30271baefee0bed998ce01a0b35ac0f8/lai_lo.v8.js#L436), [manage.html · 1614](https://github.com/Thecafe33/gieo/blob/09088d1c30271baefee0bed998ce01a0b35ac0f8/manage.html#L1614).
- Gắn việc cập nhật dấu và xóa bản lưu với lúc máy chủ nhận bill. Giữ việc đó qua lần gửi lại và khởi động lại. Kiểm tra bằng cách mở manage đúng lúc POS đang chờ gửi. Sau khi gửi xong phải ra 80.000đ mà không cần xóa tay.

## 02 · Cao · Sửa phiếu vẫn hủy được tem vừa mở ở quầy

- Mở màn sửa phiếu khi tem còn nguyên. Trước lúc xác nhận, cho POS mở tem 100 đơn vị. Quản lý sửa số nhận về 0. Phiếu và sổ về 0, tem bị hủy nhưng số đang dùng và tồn vẫn 100. Với lô 100 sửa về 80, phiếu và sổ còn 80 nhưng số đang dùng và tồn vẫn 100.
- [ql_po · 246](https://github.com/Thecafe33/gieo/blob/09088d1c30271baefee0bed998ce01a0b35ac0f8/Posgieo%202.0/noi/ql_po.v1.js#L246) lấy trạng thái tem lúc mở màn. [engine3.v1.js · 5216](https://github.com/Thecafe33/gieo/blob/09088d1c30271baefee0bed998ce01a0b35ac0f8/engine3.v1.js#L5216) kiểm tra phiên bản phiếu nhưng ghi tem theo danh sách cũ. [engine3.v1.js · 5267](https://github.com/Thecafe33/gieo/blob/09088d1c30271baefee0bed998ce01a0b35ac0f8/engine3.v1.js#L5267) cũng dựa vào trạng thái mở trên màn cũ.
- Đọc lại từng tem sắp đổi trong giao dịch, trước mọi lệnh ghi. Nếu trạng thái, dung tích hoặc mã liên kết đã đổi thì dừng, tải lại và yêu cầu xác nhận theo số mới. Thử cả tem đơn vị và lô.

## 03 · Cao · Phiếu kiểm ghi “Từ chối” sau khi đã trừ kho

- Một nguyên liệu có hai tem báo mất, mỗi tem 50. Tem A còn nguyên, tem B đang mở và nguyên liệu đang chờ cân mẻ. Bấm duyệt. A đã chuyển sang mất, sổ ghi −50. B bị chặn. Sau đó vẫn từ chối được cả phiếu. Kết quả là **phiếu bị từ chối, tồn từ 100 còn 50, A đã duyệt, B bị từ chối**.
- [engine3.v1.js · 3832](https://github.com/Thecafe33/gieo/blob/09088d1c30271baefee0bed998ce01a0b35ac0f8/engine3.v1.js#L3832) xử lý nhiều tem rồi mới báo lỗi ở [engine3.v1.js · 3896](https://github.com/Thecafe33/gieo/blob/09088d1c30271baefee0bed998ce01a0b35ac0f8/engine3.v1.js#L3896). [ql_goc · 550](https://github.com/Thecafe33/gieo/blob/09088d1c30271baefee0bed998ce01a0b35ac0f8/Posgieo%202.0/noi/ql_goc.v1.js#L550) nhả quyền khi mọi tác vụ theo nguyên liệu đều báo lỗi. Một tác vụ lỗi vẫn có thể đã ghi một số tem bên trong.
- Chỉ nhả quyền nếu chắc chắn chưa thay đổi tem nào. Khi đã ghi một phần, giữ trạng thái đang duyệt và chỉ cho làm tiếp. Sau khi chốt mẻ, duyệt lại phải xử lý riêng B, không ghi thêm −50 cho A.

## 04 · Cao · Duyệt và từ chối báo mất lẻ có thể làm mất số đang dùng

- Thử báo mất độc lập cho tem B đang mở còn 50. Máy A bấm duyệt. Cho máy B từ chối sau khi A gỡ số đang dùng nhưng trước khi A cập nhật phiếu. Cả hai máy đều báo thành công. Phiếu thành “Từ chối”, tem vẫn “Đang mở”, dữ liệu đang dùng của B đã biến mất.
- [engine3.v1.js · 3864](https://github.com/Thecafe33/gieo/blob/09088d1c30271baefee0bed998ce01a0b35ac0f8/engine3.v1.js#L3864) gỡ dữ liệu trước khi kiểm tra quyền xử lý phiếu. Nếu máy kia vừa từ chối, giao dịch sau đó bỏ qua. [ql_xl · 103](https://github.com/Thecafe33/gieo/blob/09088d1c30271baefee0bed998ce01a0b35ac0f8/Posgieo%202.0/noi/ql_xl.v1.js#L103) vẫn báo duyệt thành công.
- Giành quyền trên từng phiếu trước khi gỡ số đang dùng. Trả kết quả cụ thể cho máy thua. Thử đảo thứ tự hai máy. Khi từ chối thắng, tem phải còn đủ 50 và chỉ máy từ chối được báo thành công.

## 05 · Cao · Đóng màn khi sửa phiếu dở làm đơn đặt hàng lệch lâu dài

- Nhận 100 ly, sửa về 80, cho riêng bước cập nhật đơn đặt hàng lỗi. Nếu bấm “Thử lại” ngay, cả bốn nơi về 80. Nếu đóng màn và mở lại rồi sửa tiếp về 75, **phiếu, sổ, tồn là 75 nhưng đơn đặt hàng ghi đã nhận 95**.
- Mã lần sửa trên màn bị mất khi đóng. Phiếu và đơn đặt hàng được ghi trong hai giao dịch. Xem [ql_goc · 438](https://github.com/Thecafe33/gieo/blob/09088d1c30271baefee0bed998ce01a0b35ac0f8/Posgieo%202.0/noi/ql_goc.v1.js#L438), [ql_goc · 446](https://github.com/Thecafe33/gieo/blob/09088d1c30271baefee0bed998ce01a0b35ac0f8/Posgieo%202.0/noi/ql_goc.v1.js#L446), [ql_goc · 468](https://github.com/Thecafe33/gieo/blob/09088d1c30271baefee0bed998ce01a0b35ac0f8/Posgieo%202.0/noi/ql_goc.v1.js#L468), [ql_po · 241](https://github.com/Thecafe33/gieo/blob/09088d1c30271baefee0bed998ce01a0b35ac0f8/Posgieo%202.0/noi/ql_po.v1.js#L241).
- Gộp cập nhật đơn đặt hàng vào cùng giao dịch nếu có thể. Nếu vẫn tách, lưu việc chưa xong theo mã lần sửa trên phiếu và tự làm tiếp sau khi mở lại. Thử đóng hẳn ứng dụng ở đúng điểm lỗi.

## 06 · Vừa · Sổ kho tự đọc liên tục khi đọc bill lỗi

- Mở Sổ kho và giả lập mọi yêu cầu đọc bill đều trả lỗi ngay. Không chạm thêm. Dừng phép thử ở lượt vẽ lại thứ 10, đã đếm **140 lần gọi đọc theo ngày**, 10 lần ghi lỗi. Đây là số lần gọi trong mô phỏng, không quy đổi thành số lượt Firebase tính phí.
- [ql_tra · 44](https://github.com/Thecafe33/gieo/blob/09088d1c30271baefee0bed998ce01a0b35ac0f8/Posgieo%202.0/noi/ql_tra.v1.js#L44) chỉ cập nhật mốc 15 giây khi đọc thành công. [ql_tra · 58](https://github.com/Thecafe33/gieo/blob/09088d1c30271baefee0bed998ce01a0b35ac0f8/Posgieo%202.0/noi/ql_tra.v1.js#L58) bắt lỗi rồi kết thúc như thành công, dẫn đến gọi vẽ lại sau 60 mili giây ở [ql_noi · 34](https://github.com/Thecafe33/gieo/blob/09088d1c30271baefee0bed998ce01a0b35ac0f8/Posgieo%202.0/noi/ql_noi.v1.js#L34). Lần vẽ lại tiếp tục đọc 14 ngày. [engine3.v1.js · 6773](https://github.com/Thecafe33/gieo/blob/09088d1c30271baefee0bed998ce01a0b35ac0f8/engine3.v1.js#L6773) xóa bản nhớ khi yêu cầu lỗi.
- Ghi mốc ngay khi bắt đầu thử, tăng khoảng chờ sau mỗi lỗi, cho bấm tải lại. Giữ số cũ kèm cảnh báo. Bình thường chỉ làm mới ngày hiện tại và ngày có thay đổi.

## 07 · Vừa · Đã chặn chốt khi thiếu bill nhưng CSV vẫn ghi 0đ

- Một bill chuyển khoản 50.000đ ngày 11/11. Cho lần đọc đường bill mới lỗi. Màn báo lỗi đúng ngày và chặn chốt. Gọi chức năng xuất CSV vẫn nhận hai dòng “Doanh thu” và “Chuyển khoản” đều bằng **0**. Đọc lại thành công, cùng báo cáo có hai số 50.000đ.
- [manage.html · 2893](https://github.com/Thecafe33/gieo/blob/09088d1c30271baefee0bed998ce01a0b35ac0f8/manage.html#L2893) khởi tạo số 0. [manage.html · 4664](https://github.com/Thecafe33/gieo/blob/09088d1c30271baefee0bed998ce01a0b35ac0f8/manage.html#L4664) và [manage.html · 4740](https://github.com/Thecafe33/gieo/blob/09088d1c30271baefee0bed998ce01a0b35ac0f8/manage.html#L4740) hiển thị hoặc xuất thẳng các số đó. Khi thiếu dữ liệu, ghi “chưa đủ” ở những ô phụ thuộc vào nguồn bị lỗi hoặc khóa xuất đến khi đọc đủ. Vẫn cho hiện 0đ khi đã đọc thành công và đúng là không có bill.

## Một tình huống cần thử thêm ở POS

Dùng cách giả lập của [bài kiểm thử POS](tools/noi_kho/e2e_noi_review4.js) để buộc hàm bán báo lỗi ngay sau khi Engine nhận bill. Chọn “Thử lại” thì đúng một bill. Nếu đóng thông báo, bill tiền mặt 30.000đ vẫn đến máy chủ nhưng giỏ còn nguyên, hồ sơ ngày cũ thiếu khoản thu. Bấm thanh toán từ giỏ lần nữa tạo hai bill và trừ 20g thay vì 10g.

Ở [noi_kho](noi/noi_kho.v1.js), nhánh lỗi gỡ việc bổ sung. [noi_vo](noi/noi_vo.v1.js) cho quay lại giỏ tiền mặt. Cần đối chiếu mã đơn trong hàng chờ và trên máy chủ trước khi cho bán lại. **Chưa xác nhận được đường gây lỗi tự nhiên sau khi Engine đã nhận đơn**, nên tách ca này khỏi 7 mục trên.

## Đối chiếu 12 ca của lần 4

| Mục cũ | Kết quả chạy lại |
|---|---|
| 01 | Lương tháng 11 đủ 6.000.000đ ở cả hai bảng. |
| 02 | Lỗi đọc bill chặn chốt, không lưu ngày lỗi. Đọc lại đúng 50.000đ. |
| 03 | Máy lưu việc lỗi một lần rồi thử lại có một bill, một khoản thu 30.000đ và tồn 1.000 → 990g. |
| 04, 06 | Giao dịch lỗi giữ nguyên 100. Thử lại ra 80, sửa lần tiếp về 75 ở phiếu, sổ và tồn. |
| 05 | Khi bill đến trước lúc báo cáo đọc lại, cả doanh thu lẫn chuyển khoản lên đúng 80.000đ. |
| 07 | Duyệt và từ chối cùng lúc trên phiếu đếm số lượng chỉ có một bên thành công. Từ chối sau khi đã duyệt cũng bị chặn. |
| 08 | Lỗi lưu công thức rồi thử lại, món và topping mỗi loại có một mã bán và một công thức. |
| 09 | Hai yêu cầu tạo cửa hàng nhận GG02 và GG03 riêng. |
| 10–12 | Sổ có dòng bán thành phẩm −30, phiếu hiện 80 cái và lô hiện 70 theo dữ liệu trực tiếp. |

## Lượt đọc và phạm vi kiểm tra

- Ca tính tháng đã giảm từ hai lượt đọc cùng đường bill xuống một. Truy vấn sổ nguyên liệu và bán thành phẩm cho lãi lỗ và hao hụt lương giảm từ 5 xuống 3. Kiểm kê 10 loại, mỗi loại một lô vẫn thấy 2 lượt đọc danh sách, 20 tài liệu trả về và 10 cập nhật đồng bộ lô.
- 10 tệp trong `tests/` đã chạy đạt với Node, gồm `bill_chung`, `bill_live`, `bill_nam_moi`, `engine2_pos_v5`, `engine3_can_lai`, `engine3_cau_noi`, `lai_lo`, `manage_dem_doanh_thu`, `manage_doc_theo_bam`, `manage_hao_hut_tru_luong` (đuôi `.test.js`).
- Các ca bổ sung dùng mã của commit trên và dữ liệu giả. Hai máy được mô phỏng bằng cách sắp thứ tự đọc, ghi và phản hồi. Hai nửa của ca 01 được thử riêng ở POS và manage. Chưa chạy ba bài kiểm thử trên trình duyệt vì môi trường thiếu tệp thực thi Chromium. Chưa thử trên máy quầy hoặc Firebase thật.
- Chỉ thêm báo cáo. Không sửa mã ứng dụng, không triển khai.
