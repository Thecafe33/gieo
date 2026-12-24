# Engine 3 của POS Gieo 2.0 — rà soát và đề xuất bản 3.1

Nhánh `Phan-tach-unit-engine` · [Mốc mã đã kiểm tra 71a1378](https://github.com/Thecafe33/gieo/tree/71a1378c63abe49dafd3c3dae9f8bead89618464) · POS v35 và lớp nối trong `Posgieo 2.0/noi`

**Nên nâng cấp theo từng bước. Ưu tiên giữ đúng tồn sau khi hủy và phát hiện hồ sơ kho bị thiếu trước khi chốt ngày.** Trong mô phỏng, sau khi hủy một bill, cả hai máy đều báo còn 0 việc nhưng kho vẫn mất 10 ly, trà còn một dòng Sổ lệch mở và trân châu còn thiếu 20g. Không nên dùng các chênh lệch chưa đối soát này để tự động quy trách nhiệm cho nhân viên.

Đây là báo cáo và đề xuất. Chưa thay đổi mã chạy, quy tắc Firebase, dữ liệu hay cấu hình cửa hàng. Các số dưới đây đến từ dữ liệu giả. Chưa đo tần suất ở quán.

## 0. Phương án gộp (rà lần 2, 24/12)

Gộp báo cáo này với lần chấm Engine 3 cùng ngày (70/100, bốn lỗi L1–L4). Phần này thay mức ưu tiên ở mục 1 và cách sửa ở mục 2, 3. Các mục sau giữ làm bằng chứng.

Kịch bản 01–08 chạy lại ra đúng như bảng ở mục 4. Các mục ghi «đã thử» có bản vá nháp [`REVIEW_ENGINE3_DE_XUAT_3_1.patch`](REVIEW_ENGINE3_DE_XUAT_3_1.patch), thử bằng SDK thật trên Firebase Emulator. **Bản vá chưa áp vào `engine3.v1.js`.**

### Sửa trước khi chạy ở quán

| Việc | Gốc từ | Sửa thế nào | Bản gốc → bản vá |
|---|---|---|---|
| **A. Thiếu luật RTDB thì sai mà không báo** | L1 | Luật có thêm `gieo_luat/{quán}/v1` luôn từ chối ghi. `sale.checkRules()` ghi thử: bị từ chối = có luật, ghi được = thiếu, mất mạng = chưa biết | Không biết → nhận đúng cả hai trường hợp, không để lại rác |
| **B. Luật chưa phủ `gg02`** | L2 | Chép khối luật cho từng quán, theo đúng tên nhánh `__gg02` | Gửi lại bill 30g: còn 940 → 970. Trùng mã: giữ 1 bill → 2 bill |
| **C. Huỷ chen giữa lúc bán** | 01 | Huỷ luôn để lại dấu `…_huy`, kể cả khi chưa thấy dấu bán. Lượt bán đọc dấu này trong cùng transaction rồi mới trừ | Ly 99, trân châu −20, một dòng lệch → 100, 0, không dòng nào |
| **D. Hạn dùng về chậm hoặc thiếu hồ sơ** | L3, 02 | Ghi hạn ngay trong tem ở RTDB (`han`) lúc mở tem, nấu xong, gia hạn. Xét từng mã. Tem cũ chưa có `han` thì hỏi Firestore, chờ tối đa 15 giây | Hạn về chậm 4 giây: không trừ → trừ đúng. Mã thiếu hồ sơ: vẫn trừ → chờ xác nhận |
| **E. Kho lưu trên máy bị đóng** | L4 | Tự mở lại kết nối IndexedDB rồi ghi lại | Không bán được → bán được |
| **F. Món mất hồ sơ** | 04 | Ghi một dòng Sổ lệch loại `mat_ho_so`, huỷ bill thì đóng dòng đó | Không dấu vết → hai dòng cho hai món |
| **G. Chốt tồn bỏ qua tem thiếu hồ sơ** | 03 | `syncStock` đọc lại RTDB. Tem còn mở thì trả trong `thieuHoSo` | Báo xong → báo rõ tem `lost` còn 40g |

### Sửa kèm vì nhỏ

| Việc | Gốc từ | Sửa thế nào |
|---|---|---|
| **H. Huỷ bill trùng mã** | 05 | Dò tới khi hết bill, bỏ mức 5. Hậu tố đánh số liên tục và bill không bị xoá nên không cần bảng ánh xạ. Đã thử |
| **I. Báo «Đã hoàn kho» khi còn chờ** | 07 | Trong `noi_vo.v1.js`, `kq.pending` thì báo «Đã nhận lệnh huỷ, đang chờ gửi». Chưa làm nháp |
| **J. Giờ hẹn của worker** | 08 | Lúc nhận việc, đẩy luôn `nextTryAt` tới giờ hết quyền giữ. Không cần chỉ mục mới hay chuyển dữ liệu. Đã thử |

### Chưa nên làm

- **06 · Cùng mã khác nội dung.** Quầy v35 chụp giỏ và chặn chạm trong lúc lưu. Mã giao dịch gắn với đúng đơn đó, «Thử lại» gửi lại y nguyên. Chưa thấy đường nào trong quầy tạo ra lỗi này.
- **09 · Tối ưu hộp chờ.** Khi có 1.000 việc đang chờ, từ bấm thu đến lưu xong mất 45 ms (trung vị) và 54 ms (p95). 200 việc: 12 và 13 ms. Chưa cần sửa.
- **Sinh bản lõi máy chủ.** Đã có `tools/automation/sync.js`, chạy trong `tools/sinh_lai_tat_ca.sh`.

### Vì sao khác đề xuất cũ

- **01:** không cần thêm hồ sơ trạng thái. Phần tồn quầy trong chính Engine 3 đã dùng hai dấu bán / huỷ, chỉ cần làm giống cho nguyên liệu và bán thành phẩm. Lỗi chỉ xảy ra khi máy bán khựng đúng giữa hai lượt ghi: thả hai máy đua tự nhiên 15 lần không gặp.
- **02:** nếu chỉ siết theo từng mã mà vẫn đọc hạn từ Firestore thì tem vừa mở ở máy khác dễ bị coi là thiếu hồ sơ, bill bị đẩy sang Sổ lệch. Đưa hạn vào RTDB tránh được việc này, và bill bán từ tem mới không phải hỏi Firestore.
- **08:** mức thấp. Thời gian giữ quyền là 120 giây, chỉ kẹt khi worker tắt ngang. Cùng đoạn này có trong `unit_engine2_store_v6.js`, bản vá chưa đụng tới.

### Kết quả thử bản vá

- `engine3_thu.js`: 44 đạt, 1 hỏng, giống bản gốc. Ca hỏng ghi cứng ngày 22/12.
- Quầy v35 trên trình duyệt: `e2e_noi_kho`, `e2e_noi_ca`, `e2e_noi_e2`, `e2e_noi_review5`, `e2e_noi_review6` đạt 129/129.
- 3 máy × 40 bill × 12 nguyên liệu: không sai tổng, không tem cũ nào âm.
- Chưa thử: Firebase thật, máy tính bảng, APK, toàn bộ `tests/` và các màn Quản lý.

### Cần chủ dự án quyết

1. **Thiếu luật thì làm gì?** Đề nghị: chặn mở ca và báo rõ, không chặn giữa ca đang bán. Mất mạng nên chưa kiểm được thì vẫn cho bán.
2. **Đóng ngày khi còn tem thiếu hồ sơ?** Đề nghị: vẫn cho đóng, tạo việc cho quản lý.

### Thứ tự làm

1. Áp bản vá vào `engine3.v1.js`. Bản này chưa deploy, chưa có trong sổ phát hành nên không phải tạo v2. Chạy `sh tools/sinh_lai_tat_ca.sh` để sinh bản máy chủ.
2. Nối lớp `noi/`: gọi `checkRules()` lúc mở ca, xử lý `thieuHoSo` lúc đóng ngày, sửa câu báo huỷ (I), thêm `mat_ho_so` vào danh sách loại lệch trong `pos_ca_goc.v1.js`, lưu đường dẫn cuối của bill sau `done`.
3. Chuyển 01–05, 08 và L1–L4 thành ca riêng trong `engine3_thu.js`. Sửa ca đang ghi cứng ngày.
4. Gộp luật vào luật đang chạy thật rồi mới thử một quán. Repo không có bản luật đang chạy.

## 1. Quyết định và phạm vi

Giữ thao tác lưu bill vào IndexedDB trước khi in và lượt ghi chung bill với phân bổ tem trên Realtime Database (RTDB). Điểm cần bảo vệ là khoảng thời gian giữa lượt ghi RTDB và các giao dịch Firestore tiếp theo. Một máy khác có thể nhìn thấy và hủy bill ngay trong khoảng đó.

| Mức | Mục | Hậu quả cần ngăn | Tiêu chí chính |
|---|---|---|---|
| P0 | 01 | Hủy rồi vẫn trừ kho, sinh thiếu giả | Đổi thứ tự bán và hủy vẫn cho cùng số dư |
| P0 | 02, 03 | Dùng tem không rõ hạn rồi báo đã chốt | Mã thiếu hồ sơ được tách riêng và có người xử lý |
| P1 | 04 | Thiếu hồ sơ món nhưng việc biến mất khỏi hộp chờ | Còn dấu đối soát bền vững cho từng món |
| P1 | 05, 06 | Hủy hụt bill trùng mã hoặc nhận nhầm lần bán cũ | Đúng giao dịch, đúng nội dung và đúng đường dẫn |
| P1 | 07 | Giao diện có thể báo đã hoàn khi hủy còn chờ | Phân biệt lệnh đã lưu, đã hủy và đã hoàn |
| P2 | 08, 09 | Việc nền bị chậm, gửi lại tốn tài nguyên | Đo số việc thực xử lý và tải trên máy quầy |

P0 nên xử lý trước khi mở rộng quán. P1 nên hoàn tất trước khi cho phép tự đối soát và chốt không cần kiểm tra tay. P2 cần số đo để chọn giới hạn phù hợp. Mức ưu tiên là đề xuất dựa trên hậu quả, chưa phải thống kê xác suất.

**Phạm vi đã kiểm.** [POS mở lõi bán](noi/noi_kho.v1.js#L43-L69) với `saleCore:true`, ngày Việt Nam và `getRefillRule:()=>null`. V35 dùng cả quán làm một kho nên kiểm thử tập trung vào tồn tổng. Bản [lõi POS](../engine3.v1.js) và [bản máy chủ](../functions/automation/shared/engine3.v1.js) giống từng byte tại mốc này. [Cấu hình trong Git](../functions/automation/engine3.json) có `stores: []`, vì vậy đường chọn mặc định của [máy chủ](../functions/automation/engine.js#L4-L15) vẫn nạp v22. Chưa xác minh bản triển khai thực tế. Mục 08 thử trực tiếp worker Engine 3.

Báo cáo bổ sung cho [review lần 7](REVIEW_NOI_ENGINE3_V35_LAN_7.md). Không kiểm định lại toàn bộ tiền két, lương hay màn hình quản lý. Ghi chú “chưa app nào nạp” trong [tài liệu lõi ban đầu](ENGINE3_LOI_BAN.md) đã cũ so với lớp nối v35.

## 2. Các tình huống đã mô phỏng

### 01 · Hai máy bán và hủy xen nhau

Nguồn gồm [ghi sau khi bán](../engine3.v1.js#L6679-L6687), [thiếu nguyên liệu và bán thành phẩm](../engine3.v1.js#L6738-L6763) và [hoàn phần ngoại lệ](../engine3.v1.js#L6819-L6866).

1. Máy A bán một bill gồm 10 ly không theo tem, 10g trà theo tem nhưng chưa có mã mở và 20g trân châu chưa có lô mở. Tạm dừng trước giao dịch Firestore đầu tiên, sau khi bill đã lên RTDB.
2. Máy B hủy đúng bill bằng đường dẫn và `gui`, chờ hủy hoàn tất.
3. Cho A ghi tiếp, chờ cả hai máy kết thúc.

| Chỉ số | Kỳ vọng khi chưa có thao tác kho khác | Đã thấy |
|---|---:|---:|
| Trạng thái bill | huy | huy |
| Ly còn lại từ 100 | 100 | 90 |
| Dòng thiếu trà còn mở | 0 | 1 |
| untrackedPendingDelta của trân châu | 0g | −20g |
| Hộp chờ A và B | 0 và 0 | 0 và 0 |

Khi hủy đến trước, chưa có dấu bán hoặc dòng lệch để đảo. Với nguyên liệu, dấu hoàn chỉ ghi khi đã thấy dấu bán. Với bán thành phẩm, hàm hoàn thoát sớm nếu chưa thấy dấu bán. Lượt bán đến muộn vẫn có thể ghi. Phần tồn quầy đã có [cách kiểm tra cả hai dấu](../engine3.v1.js#L6691-L6736) để tham khảo.

**Đề xuất.** Dùng một hồ sơ trạng thái cho mỗi cửa hàng, ngày, giao dịch `gui`, loại tác động và mã món. Bán và hủy cùng đọc, ghi hồ sơ đó trong transaction Firestore cùng với thay đổi số lượng. Nếu hủy đến trước, lưu trạng thái đã hủy kể cả khi chưa trừ. Nếu đã trừ, đảo chính xác lượng đã ghi một lần. Lượt bán đến sau thấy đã hủy thì kết thúc. Giữ dấu đủ lâu để chặn máy ngoại tuyến gửi lại. Chỉ đọc lại RTDB trước khi trừ vẫn còn khoảng trống cho máy khác hủy.

Riêng dòng lệch đã được mã mới gánh cần giữ liên kết tới mã nhận, dùng mã hoàn cố định và theo dõi kết quả RTDB trước khi đánh dấu hoàn tất. Khi chuyển phiên bản phải đọc cả dấu cũ để tránh trừ lại bill đã ghi.

**Nghiệm thu.** Thử hủy trước, giữa và sau từng tác động, hủy đồng thời hai máy, mất phản hồi sau khi ghi, tắt máy rồi gửi lại, và mã đã gánh thiếu trước khi hủy. So bill, tồn, sổ lệch, số thiếu và dấu hoàn sau ít nhất hai lượt gửi lại.

### 02 · Máy chủ trả lời nhưng thiếu đúng hồ sơ hạn dùng

[Đọc hạn và phân bổ](../engine3.v1.js#L6582-L6611). RTDB có tem `lost` còn 40g, Firestore trả danh sách mở rỗng từ máy chủ. Bán 10g, bill ghi `truKho.nl.tea.lost = 10`. Phép thử xác nhận phân bổ, không chứng minh tem thực tế đã hết hạn.

Trường hợp này khác [ca 8b2 kiểm cache rỗng](../tools/loi_ghi/engine3_thu.js#L205-L215). Khi đã có phản hồi máy chủ, biến `chac` của cả nhóm thành đúng khiến `!chac && !han[k]` bỏ lọt mã thiếu hồ sơ. Dữ liệu hạn sai định dạng cũng cần kiểm riêng vì so sánh với `NaN` không phát hiện quá hạn.

**Đề xuất.** Xác định trạng thái theo từng mã và loại món. Chỉ chọn mã còn hạn hoặc được xác nhận không áp dụng hạn theo quy tắc của món. Tách quá hạn, chưa tải, thiếu hồ sơ và sai định dạng. Ưu tiên các mã hợp lệ theo FIFO. Nếu không có mã hợp lệ, vẫn lưu bill, lưu nguyên nhân cùng bill để gửi lại không mất lý do, chuyển sang xác nhận nguồn. Không tự suy ra lượng thực tế đã dùng từ mã nào khi hồ sơ xuất hiện trở lại.

**Nghiệm thu.** Kiểm cache rỗng, cache một phần, phản hồi máy chủ thiếu một mã, mã không hạn hợp lệ, ngày hết hạn sai, lô hết cuối ngày theo giờ Việt Nam và hai mã mở chỉ một mã hợp lệ. Kiểm riêng quy tắc ghi nợ khi mã hợp lệ còn ít hơn lượng cần.

### 03 · Chốt tồn có thể báo thành công dù thiếu bản sao tem

[Chốt tồn](../engine3.v1.js#L6998-L7036) → [lớp nối](noi/noi_kho.v1.js#L523-L538) → [đóng ngày](noi/noi_ca.v1.js#L685-L692). Cùng dữ liệu 40g ở mục 02, gọi `syncStock({items:['tea']})` trước khi bán. Firestore thiếu chứng từ tem. Hàm trả `items:['tea']` và cập nhật tồn từ 100 thành 40. Số 40 có thể đúng theo RTDB. Vấn đề là kết quả không cho biết bản sao tem vẫn thiếu. Phép thử chưa chạy toàn bộ màn đóng ngày.

Hàm `ghi` bỏ qua lỗi `not-found`. Có trường hợp hợp lệ khi tem vừa đóng ở máy khác. Nên đọc lại riêng mã lỗi, phân biệt mã đã đóng với mã vẫn đang hoạt động. Nếu còn mở mà thiếu bản sao, ghi việc đối soát, giữ mốc cần đồng bộ, trả danh sách mã chưa khớp. Đường đóng ngày phải xử lý kết quả này rõ ràng, chẳng hạn yêu cầu quản lý xác nhận ngoại lệ. Không dựng lại ngày hết hạn bằng phỏng đoán.

### 04 · Mất hồ sơ món, bill còn thiếu nhưng hộp chờ rỗng

Trong [hai hàm xử lý thiếu](../engine3.v1.js#L6738-L6763), khi không có chứng từ món, transaction trả về sớm. Thử bán 3 đơn vị nguyên liệu `gone` và 4 đơn vị bán thành phẩm `gone2`. Kết quả `done.thieu` còn đủ 3 và 4, hộp chờ bằng 0, không có dấu xử lý tương ứng trong Firestore. Đây là mất đường theo dõi tiếp, bill RTDB vẫn còn dữ liệu.

Tạo việc đối soát có mã cố định trước khi xóa khỏi hộp chờ. Phân biệt món ngừng quản lý tồn với mất hồ sơ ngoài dự kiến. Khi phục hồi món, đọc lại trạng thái hủy và trạng thái đã xử lý trước khi ghi. Thử phục hồi hai lần, phục hồi sau hủy và một bill chứa cả món hợp lệ lẫn món mất hồ sơ.

### 05 · Đường hủy chỉ dò đến hậu tố thứ năm

[Đổi mã khi bán](../engine3.v1.js#L6669-L6674) tăng hậu tố tiếp tục, [hủy theo đường dẫn gốc](../engine3.v1.js#L6766-L6779) chỉ dò từ `~2` đến `~5`. Tạo sẵn sáu bill cùng gốc, gửi đường dẫn gốc và đúng `gui`. Bill thứ năm chuyển sang hủy, bill thứ sáu báo không thấy, vẫn `xong` và hộp chờ rỗng. Điều kiện là bên gọi còn giữ đường dẫn gốc. Không suy rộng sang trường hợp đã có đường dẫn cuối.

Cập nhật [bản ghi cục bộ](noi/noi_kho.v1.js#L171-L176) bằng đường dẫn cuối từ `done`. Lưu ánh xạ giao dịch sang đường dẫn thực để khôi phục sau tải lại. Dùng đường dẫn đã xác minh cho topping, bill bổ sung và đọc lại sau lỗi. Khi chưa xác định được đích, giữ việc cần tra soát. Kiểm cả trường hợp đường dẫn gốc đã mất, trùng ngày khác và hai bill có topping riêng.

### 06 · Cùng mã giao dịch nhưng khác nội dung

[Hàm sell và find](../engine3.v1.js#L6899-L6927) dùng ngày và mã làm khóa. Cùng một máy bán lần đầu tổng 100, lượng 10, sau đó cùng mã tổng 900, lượng 40. Lần hai trả cùng `gui`, tổng trên bill vẫn 100. Chống bấm đúp là đúng với cùng nội dung. Rủi ro xảy ra khi nội dung thực sự thay đổi mà bên gọi coi là thành công.

So sánh nội dung nghiệp vụ đã chuẩn hóa gồm tổng, dòng món, lượng trừ, phương thức và tham chiếu thanh toán. Bỏ trường chỉ thay đổi theo lần gửi. Cùng nội dung trả kết quả cũ. Khác nội dung trả lỗi xung đột riêng, hiển thị bill gốc và không tự thu thêm. [Lớp nối bắt lỗi rồi gọi find](noi/noi_kho.v1.js#L154-L172) cũng phải xử lý xung đột trước khi tìm lại, nếu không sẽ nuốt lỗi mới.

### 07 · Hủy còn chờ có thể được hiểu là đã hoàn

Ép lượt ghi bán lỗi và lượt đọc sau đó trả về chưa có bill. [Engine](../engine3.v1.js#L6775-L6778) trả `pending:true` cho yêu cầu hủy và giữ hai việc. Đây là hành vi có thể phục hồi. Rủi ro giao diện được xác định qua [lớp nối](noi/noi_kho.v1.js#L309-L338) và [vỏ POS](noi/noi_vo.v1.js#L204-L219). Vỏ kiểm `choHoan` nhưng không kiểm `pending`. Với đơn có số điện thoại, nhánh tiếp theo có thể báo “Đã hoàn kho”. Các bước gỡ khoản bổ sung cũng cần chờ xác nhận hủy. Chưa tái hiện trên trình duyệt thật.

Đề xuất hiển thị lần lượt “Chờ gửi lệnh hủy”, “Đã hủy, chờ hoàn kho”, “Đã hoàn kho” hoặc “Hủy bị từ chối”. Khôi phục trạng thái sau tải lại và theo dõi theo từng giao dịch. Thử mất mạng, có mạng lại khi đang khóa cân mẻ, hủy bị từ chối và có một bill khác đang lỗi.

### 08 · Việc đủ điều kiện có thể nằm sau 30 việc đang bị giữ

[Worker](../engine3.v1.js#L9742-L9776) lấy 30 yêu cầu đầu theo `nextTryAt`, sau đó mới xét quyền xử lý tạm thời (`leaseUntil`). [Đồng hồ](../functions/automation/clock.js#L48-L56) dùng `nextDue` để lên lịch tiếp.

Tạo 31 yêu cầu đã đến giờ. 30 yêu cầu đầu còn bị giữ 110 giây, yêu cầu 31 có thể chạy ngay. `retryDue()` trả 30 dù cả 30 bị bỏ qua, yêu cầu 31 vẫn `dirty`, `nextDue()` trả thời điểm sau 110 giây. Đây là sai khác của lịch tính ra, chưa phải thời gian chờ thực đo tại quán.

Đề xuất lưu thời điểm có thể chạy bằng giá trị lớn hơn giữa giờ thử lại và giờ hết quyền giữ. Cập nhật đồng thời khi nhận, trả, gia hạn hoặc thay phiên bản công việc. Bổ sung chỉ mục và điền dữ liệu cũ trước khi chuyển truy vấn. Tách số đã đọc, đã nhận, thành công, bỏ qua và lỗi. Kiểm trường hợp worker tắt ngang, yêu cầu mới đến khi việc cũ đang chạy và nhiều máy cùng nhận việc.

## 3. Nâng cấp tiếp theo và thứ tự triển khai

### 09 · Hiệu năng và bảo trì cần đo thêm

Đây là các giả thuyết từ [hộp chờ](../engine3.v1.js#L6548-L6576) và [điều phối](../engine3.v1.js#L6880-L6952), chưa đo tải. Tránh đặt chỉ tiêu tiết kiệm Firebase khi chưa có số nền.

| Quan sát | Thay đổi thử nghiệm | Cách đo và điều kiện giữ lại |
|---|---|---|
| Tìm một bill hoặc đếm hàng chờ đều đọc toàn bộ | Dùng IndexedDB get, count và thêm có kiểm tra trong cùng giao dịch. Giữ chế độ ghi bền | Đo thời gian từ bấm thu đến lưu chắc trên máy, thử hai tab cùng bán một mã |
| Gửi lại dùng Promise.all cho toàn bộ danh sách | So sánh giới hạn 2, 4, 8 việc song song. Giữ thứ tự bán trước hủy cho cùng bill | Đo thời gian rút hết hàng, số lỗi, số ghi lại, không trừ hai lần |
| S.sold và S.chain giữ kết quả theo mã trong phiên | Dọn chuỗi khi đúng tác vụ cuối đã xong. Chỉ dọn kết quả bán sau khi có cách tra giao dịch bền vững | Đo bộ nhớ sau ca dài và thử lại mã cũ sau tải lại |
| Listener theo món và hạn được gắn lâu dài | Lưu hàm hủy đăng ký, dọn khi đổi cửa hàng hoặc khởi tạo lại | Đo số listener, lượt đọc và tính đúng sau khi chuyển quán nhiều lần |
| Hai bản lõi giống nhau nhưng được lưu riêng | Chọn một nguồn, sinh bản máy chủ lúc đóng gói và kiểm tra sai khác tự động | Build phải phát hiện trường hợp chỉ sửa một bản |

Ma trận tải đề xuất gồm 1, 2 và 5 máy, hộp chờ 0, 100 và 1.000 bill, cả mạng ổn định lẫn ngắt giữa chừng. Dùng cùng danh sách bill và thiết bị khi so sánh. Báo trung vị và phân vị 95 của thời gian lưu, thời gian máy chủ xác nhận, độ trễ hoàn kho, số đọc ghi mỗi bill và tuổi việc cũ nhất. Loại phương án nếu tồn hoặc số bill sai dù tốc độ tăng.

### Đối soát, chuyển đổi và đường lui

1. **Bổ sung quan sát trước.** Đối chiếu theo quán, ngày và giao dịch giữa bill RTDB, phân bổ tem, dấu trừ hoặc hoàn, Sổ lệch và lượng thiếu bán thành phẩm. Phân loại đang chờ, thiếu chứng từ, xung đột và đã khớp. Không dùng riêng số việc chờ trên một máy để xác nhận cả quán.
2. **Sửa 01–04.** Chạy chế độ chỉ báo cáo trên dữ liệu thử. Với chứng từ cũ thiếu bằng chứng, yêu cầu quản lý xác nhận thay vì tự cộng kho. Giữ chứng từ nguồn, lý do, thời điểm và người xác nhận. Không cộng trừ thêm vào tem đã được RTDB xử lý cùng bill.
3. **Sửa 05–07 và đồng bộ giao diện.** Thử trên hai thiết bị, có topping, bill bổ sung, tắt ứng dụng sau khi in và đóng ngày lúc máy khác còn việc. Đối chiếu cả tiền và kho. Thử 08–09 riêng để phân biệt lỗi nghiệp vụ với lỗi tải.
4. **Trước khi chọn một quán thử.** Kiểm kê phiên bản POS, quản lý, manage và worker thực sự đang chạy. Xác nhận mọi app ghi kho đọc được nhật ký lô mới, kiểm luật RTDB theo đường dẫn từng quán và kiểm bản sao lõi. [Luật thử](../tools/loi_ghi/rules_thu.json) chỉ là tài liệu thử nghiệm. Không chép đè luật đang chạy. Kiểm hai quán có cùng mã bill để bảo đảm tách dữ liệu.
5. **Mở rộng khi đã đạt.** Chạy hết một chu kỳ mở ca, bán, mất mạng, hủy, cân, đóng ngày và mở lại. Yêu cầu không có bill trùng, không có chênh lệch chưa giải thích, không còn thông báo hoàn sai và mọi ngoại lệ có đường xử lý. Nếu thất bại, ngừng mở rộng, tắt phần tự sửa, giữ hộp chờ và các dấu đã ghi, đối soát trước khi chuyển phiên bản. Tránh quay về ứng dụng cũ không đọc được nhật ký mới.

Sau khi số tồn và nguồn hao hụt đáng tin cậy, mới đánh giá dự báo lượng nấu theo khung giờ. Dùng lịch sử ngày đã đối soát, so sai số với mức trung bình cùng thứ và khung giờ, theo dõi đồng thời lượng bỏ và số lần hết hàng. Chưa có dữ liệu thực để kết luận lợi ích.

## 4. Kiểm chứng và cách chạy lại

Chạy tại thư mục gốc repo, Node.js 24.22.3. Đếm theo tệp lệnh, không phải số ca con.

- Ba tệp `tests/engine3_*.test.js` đều đạt. Các tệp `ban_trong_luc_can`, `kho_fifo_nang_cao`, `giao_dich_doc_truoc_ghi` và `tools/noi_kho/chi_ket.test.js` cũng đạt. Các bài liên quan chỉ kiểm phạm vi riêng của chúng.
- [gieo_automation_queue.test.js dòng 31](../tests/gieo_automation_queue.test.js#L31) kỳ vọng 21.0.0, nhận 22.0.0. Chạy chẩn đoán bằng cách chỉ thay kỳ vọng thành 22.0.0 qua đầu vào chuẩn thì các bước còn lại đạt. Bản gốc vẫn lỗi. Cần chốt phiên bản mong đợi của nhánh cũ và kiểm riêng công tắc Engine 3.
- Chưa chạy trọn bộ repo, Firebase Emulator, luật thật, Chromium hay thiết bị quầy. Các bài dưới mô phỏng thứ tự thao tác xác định. Chúng không thay thế kiểm thử transaction đồng thời trên Firebase.

~~~bash
node --test tests/engine3_*.test.js tests/ban_trong_luc_can.test.js tests/kho_fifo_nang_cao.test.js tests/giao_dich_doc_truoc_ghi.test.js tests/gieo_automation_queue.test.js tools/noi_kho/chi_ket.test.js
cmp engine3.v1.js functions/automation/shared/engine3.v1.js
~~~

### Kịch bản độc lập cho 01–08

Chạy khối sau bằng Bash tại gốc repo ở mốc đã kiểm. Dùng [fakefb của repo](../tests/lib/fakefb.js), hộp chờ trong bộ nhớ và thời gian cố định, không kết nối Firebase. Kịch bản in kết quả quan sát, không tự quyết định đạt hay trượt. Mục 05 tạo sẵn dữ liệu trùng để cô lập thao tác hủy. Mục 07 ép lỗi ghi và cho phép đọc rỗng, không giả định mọi lần mất mạng đều trả về ngay.

~~~bash
node <<'NODE'
const { makeFake } = require('./tests/lib/fakefb')
const E = require('./engine3.v1.js')
const D = '2026-12-23', T = Date.parse(D + 'T01:00Z')
const I = 'inventory_items_gieogieo/', P = 'prep_items_gieogieo/tc'
const R = 'duty_digests_gieogieo/_engine2'
function machine(f, runTransaction = f.fstore.runTransaction) {
  const box = new Map()
  // fakefb chỉ hỗ trợ onSnapshot(callback), dùng nhánh get() cho truy vấn hạn.
  const collection = c => {
    const ref = f.fstore.collection(c), where = ref.where
    ref.where = (...args) => {
      const q = where(...args)
      delete q.onSnapshot
      return q
    }
    return ref
  }
  return E.createEngine({
    db: f.db, fstore: { ...f.fstore, collection, runTransaction },
    storeId: 'gg01', now: () => T, FieldValue: f.FieldValue, saleCore: true,
    randomBytes: a => require('node:crypto').randomFillSync(a),
    increment: n => n, // chỉ xem phân bổ trên bill, không kiểm số dư RT sau increment
    saleOutbox: {
      all: async () => [...box.values()], put: async e => box.set(e.id, e),
      del: async id => box.delete(id)
    }
  }).sale
}
async function review() {
  const f = makeFake({fs: {
    [I+'cup']: {currentStock:100}, [I+'tea']: {trackingMode:'unit'},
    [P]: {untrackedPendingDelta:0}
  }})
  let release, started
  const wait = new Promise(r => { release = r })
  const ready = new Promise(r => { started = r })
  const a = machine(f, async fn => {
    started()
    await wait
    return f.fstore.runTransaction(fn)
  })
  const b = machine(f)
  const bill = await a.sell({id:'race', total:30000,
    need:{cup:10,tea:10}, needPrep:{tc:20}})
  await ready
  await (await b.cancel(bill)).done
  release()
  await bill.done
  console.log('01', f.rtGet(bill.path).trangThai, f.FS[I+'cup'].currentStock,
    f.FS[P].untrackedPendingDelta, Object.values(f.FS)
      .filter(v => v.kind === 'no_open_tem').map(v => v.status),
    await a.pending(), await b.pending())

  const g = makeFake({fs:{[I+'tea']:{trackingMode:'unit',currentStock:100}},
    rt:{active_units_gieogieo:{tea:{lost:{unitBase:40,openedAt:T-1}}}}})
  const s = machine(g)
  console.log('03', await s.syncStock({items:['tea']}), g.FS[I+'tea'].currentStock)
  const x = await s.sell({id:'expiry',total:100,need:{tea:10}})
  await x.done
  console.log('02', g.rtGet(x.path).truKho)
  const y = await s.sell({id:'expiry',total:900,need:{tea:40}})
  await y.done
  console.log('06', x.gui === y.gui, g.rtGet(y.path).tong)

  const z = await b.sell({id:'missing',total:20,need:{gone:3},needPrep:{gone2:4}})
  console.log('04', (await z.done).thieu, await b.pending(),
    Object.keys(f.FS).filter(k => k.includes('missing')))
  const path = b.pathOf(D,'same')
  for (let n=1; n<=6; n++) await f.db.ref(path+(n===1?'':'~'+n))
    .set({gui:'id'+n,luc:T,tong:1,trangThai:'xong'})
  for (const n of [5,6]) {
    try { await (await b.cancel({path,gui:'id'+n})).done }
    catch(e) { console.log(e.message) }
    console.log('05', n, f.rtGet(path+'~'+n).trangThai, await b.pending())
  }

  const fs = {[R]:{enabled:true}}
  for(let i=1;i<=31;i++) fs[R+'/requests/r'+i] = {
    kind:'measurement',sourceId:'m'+i,dirty:true,revision:1,
    nextTryAt:T-100+i,leaseUntil:i<=30?T+110000:0
  }
  const h = makeFake({fs})
  const w = E.createWorker({db:h.fstore,rt:h.db,FieldValue:h.FieldValue,
    now:()=>T,saleCore:true}).service('gg01')
  console.log('08', await w.retryDue(), (await w.nextDue())-T,
    h.FS[R+'/requests/r31'].dirty)

  const ref = f.db.ref
  f.db.ref = p => {
    const r = ref(p)
    if (!p) r.update = async () => { throw Error('offline') }
    return r
  }
  const o = await b.sell({id:'offline',total:10})
  await o.done.catch(()=>{})
  console.log('07', await (await b.cancel(o)).done, await b.pending())
}
review().catch(e => { console.error(e); process.exitCode=1 })
NODE
~~~

Bảng sau tóm tắt đầu ra ở bản gốc theo thứ tự chương trình chạy.

| Mục | Kết quả rút gọn | Sau nâng cấp cần thấy |
|---|---|---|
| 01 | huy, 90, −20, open, 0, 0 | huy, 100, 0, không dòng mở, 0, 0 |
| 03 | tea được chốt, tồn 40 | Báo rõ tem lost thiếu bản sao nếu vẫn mở |
| 02 | tea.lost bằng 10 | Không phân bổ vào lost khi chưa xác định hạn |
| 06 | Cùng gui, tổng 100 | Báo xung đột với yêu cầu tổng 900 |
| 04 | Thiếu 3 và 4, chờ 0, không dấu | Có việc đối soát cho hai món |
| 05 | Bill 5 hủy, bill 6 vẫn xong | Cả hai hủy đúng gui hoặc chuyển tra soát nếu thiếu ánh xạ |
| 08 | 30, 110000 ms, true | Việc 31 đủ điều kiện được xét ngay |
| 07 | pending true, 2 việc | Giữ việc an toàn và giao diện báo đang chờ |

Khi chuyển thành kiểm thử hồi quy, tách từng mục thành ca độc lập để một lỗi xung đột ở mục 06 không dừng các ca sau. Kiểm giao diện mục 07 và quy tắc phân bổ mục 02 bằng SDK thật trên emulator trước khi phát hành.
