# Review lần 6 · Một ngày ở Gieo với 5 người

Ngày kiểm tra 23/12/2026 · Nhánh `Phan-tach-unit-engine` · Mã đã thử [7d55fe82](https://github.com/Thecafe33/gieo/commit/7d55fe82fc923777c0cd63c5957fc4420da93b79). Phạm vi gồm POS v34, quản lý v7, Engine3, phần xử lý nền và `manage.html`.

**Đề nghị tiếp tục chạy thử có người đối chiếu. Chưa nên để quán tự vận hành hoàn toàn từ xa hoặc duyệt lương theo số đề xuất.** Ngày bình thường khớp cả 9 bill. Rủi ro lớn nhất xuất hiện khi giao két dở dang, có chênh lệch từ ca trước, cân thiếu hoặc còn lô quá hạn.

## 1. Lịch giả lập và số kiểm tra

Đây là lịch tự đặt để thử hai lần giao két, hai người pha chế chỉ trùng nhau 5 phút và một người làm một mình buổi tối. Không dùng dữ liệu quán thật.

| Người | Ca và nhiệm vụ | Kết quả |
|---|---|---|
| Lan · quản lý từ xa | Không chấm công tại quầy. Đọc doanh thu, két, ca, lương và việc cần xử lý | Xem được dòng tiền. Chưa thấy đầy đủ việc cân và kết quả phân bổ ở cùng một nơi. |
| Minh · full-time | 07:00–15:00, pha chế, phụ trách kho | 8 giờ. Có mặt trong kết quả chia lệch của Engine. |
| An · part-time 1 | 07:00–12:00, thu ngân mở quầy | 5 giờ. Nhận 500.000đ, giao Bình 560.000đ. |
| Bình · part-time 2 | 11:55–17:00, thu ngân | 5 giờ 05 phút. Giao Chi 620.000đ. |
| Chi · part-time 3 | 14:55–21:00, pha chế, giữ két từ 17:00, đếm và đóng ngày | 6 giờ 05 phút đến khi bắt đầu đối soát. Két 680.000đ, để lại 500.000đ, cần giao 180.000đ. |

- Mỗi ly 30.000đ dùng 10g trà và 20g trân châu. Bán lúc 07:10, 07:15, 08:00, 13:00, 15:20, 16:00, 18:00, 19:00 và 20:00. Ba bill chuyển khoản lúc 07:15, 15:20 và 19:00. Không có chi tiền mặt.
- POS và hàm tổng hợp của manage cùng ra **270.000đ**, gồm tiền mặt 180.000đ và chuyển khoản 90.000đ. Mỗi đoạn két tăng đúng 60.000đ. Đọc lại đủ ba người giữ két.
- Tồn đầu theo thứ tự mở là trà 15 + 85g, trân châu 35 + 165g. Sau 9 bill còn 0 + 10g và 0 + 20g. Các tình huống dưới đây thay đổi từng điều kiện riêng.

## 2. Có gì chặn bán hoặc chặn kết ca?

| Tình huống | Kết quả kiểm tra | Đánh giá |
|---|---|---|
| Chưa mở ca hoặc thiếu việc bắt buộc “Vệ sinh” | Thử thu tiền mặt bị từ chối, số bill vẫn bằng 0. Xong việc thì thu được. | Chặn đúng cấu hình. Chỉ đặt bắt buộc cho việc thật sự cần trước khi bán. |
| Máy in chưa sẵn sàng, bộ xử lý nền ngừng báo trạng thái | Bill vẫn ghi. Khi tín hiệu nền quá cũ, POS tự lưu lượt cân và đóng được ngày. | Không chặn trong ca thử. Chưa thử mất toàn bộ mạng. |
| Chi chỉ có vai trò thu ngân | Vẫn bán và đóng được. Bộ xử lý từ chối nhận lượt cân do không xác nhận được ca pha chế của Chi, POS tự ghi. | Quản lý cần biết lượt nào đã chuyển sang cách ghi dự phòng. |
| Chi là người cuối, vừa bấm đối soát | Chi đã ra ca trước khi đếm. Thử thu thêm tiền mặt bị chặn ở 9 bill. PIN ký kho thông thường cũng bị từ chối. Riêng cân kết ca và ký đóng ngày vẫn chạy. | Đây là quy tắc hiện có. Nên báo trước và cho quay lại bán có ghi nhận. Tách quyền sửa tồn cuối ca khỏi quyền bán. |
| Không còn lô mở | Vẫn nhận bill, đánh dấu thiếu 10g trà và 20g trân châu. | Phải có người đối chiếu nguồn đã dùng. |
| Mất một lượt ghi lúc giao két | Vẫn bán bill thứ 4. Thử giao lại không được. | **Lỗi 01**, mất dấu người chịu trách nhiệm két. |
| Đoạn đầu hụt 20.000đ | Đến lúc đóng ngày bị yêu cầu đếm lại vì “có bill / chi tiền mặt mới”. | **Lỗi 02**, có thể đóng sau khi đếm và ký lại. |

Căn cứ trong `Posgieo 2.0/noi/` gồm `noi_vo.v1.js` dòng 30–35, `noi_ca.v1.js` dòng 183–188, 394–412 và 832–833. Đường ghi dự phòng ở `engine3.v1.js` dòng 9154 và 9973–9990.

## 3. Bốn việc phải sửa trước khi giao quán vận hành độc lập

### 01 · Đã đóng két của An nhưng chưa mở két của Bình, POS vẫn thu tiền

Lúc 12:00 cho lần ghi đoạn két số 2 thất bại sau khi đã lưu đoạn số 1. Nạp lại dữ liệu và thử giao lại, POS báo “Không đọc được đoạn ca — thử lại”. Màn ca hiển thị Bình giữ két, An vẫn chưa ra ca. Trong sổ chỉ có đoạn số 1 đã đóng. Lúc 13:00 thu thêm 30.000đ thành công dù không có đoạn két mở.

**Sửa** bằng một giao dịch đóng đoạn cũ và mở đoạn mới, kèm mã bàn giao để thử lại an toàn. Nếu lỗi thì giữ nguyên người giữ két cũ. Đọc lại sau khi mất phản hồi phải tìm được đúng một đoạn đang mở và một người chịu trách nhiệm cho bill tiếp theo.

Căn cứ tại `noi_ca.v1.js` dòng 743–765 và `pos_ca_goc.v1.js` dòng 121–130. Hai lần ghi đang tách rời. Khi tất cả đoạn đã đóng, hàm tìm đoạn hiện hành trả về rỗng.

### 02 · Hụt ở ca sáng lại bắt ca tối đếm và bàn giao lần nữa

An đếm 540.000đ thay vì 560.000đ. Bình giao đúng 600.000đ. Chi đếm đúng 660.000đ, giữ lại 500.000đ và ký giao 160.000đ. Không thêm bill hay phiếu chi. Khi đóng ngày, hệ thống tính lại thành 680.000đ do đoạn cuối đã đóng và công thức đổi sang cả ngày.

Thử đếm lại 660.000đ và ký lại thì đóng được. Ba đoạn lần lượt lệch **−20.000 / 0 / 0đ**, còn chênh lệch cả ngày là **−20.000đ**. Đây là cùng một khoản. Chưa thấy bằng chứng đã trừ tiền hai lần.

**Sửa** bằng cách lưu mốc bill và phiếu chi khi đối soát. Kiểm tra phát sinh mới trên cùng kỳ tính. Hiển thị riêng lệch từng người và tổng lệch ngày. Ca của Chi phải đóng được ngay, vẫn giữ cảnh báo hụt ở An. Thử thêm trường hợp có bill mới thật để bảo đảm vẫn yêu cầu đếm lại.

Căn cứ tại `noi_ca.v1.js` dòng 380–386, 426–435, 723–729 và `pos_ca_goc.v1.js` dòng 126–129.

### 03 · Một lần thiếu trà cho ba kết quả khác nhau

Cuối ngày lẽ ra còn 10g, Chi cân được 8g, giá giả lập 100đ/g. Gửi phép cân cho bộ xử lý nền rồi chạy đọc tháng bằng dữ liệu sau xử lý. Tồn trên hai nơi đều về 8g và chỉ phát sinh một dòng hao hụt −2g.

| Nguồn | Thấy gì |
|---|---|
| Hồ sơ Engine đã quyết định | Chia đều cho hai người pha chế Minh 100đ và Chi 100đ. |
| Tổng kết tháng của manage | Đề xuất trừ Minh 0đ và Chi 200đ, lương Chi từ 121.667đ xuống 121.467đ. Đây là đề xuất, chưa phải số đã trả. |
| Tóm tắt ngày gửi chủ | “Không có NL/BTP nào lệch.” Cảnh báo này vẫn còn sau khi xử lý xong lượt cân. |

Hồ sơ mới nằm trong `duty_digests_gieogieo/_engine2/cases`. Hàm tính khoản trừ tìm vụ việc ở `duty_cases_gieogieo`, rồi có thể lấy người đứng cân trên phiếu hao hụt. Bản tóm tắt lập khi đóng ngày chưa có kết quả xử lý, còn phần tổng hợp tự động loại dòng `shift_weigh` và đọc hồ sơ cũ.

**Sửa** bằng cách đối chiếu theo một mã lượt cân xuyên suốt. Trong lúc chờ ghi “đang xử lý”, chưa quy tiền cho người cân. Sau khi có quyết định, cập nhật lại tóm tắt và đề xuất lương theo cùng kết quả. Tách việc chủ duyệt khoản trừ khỏi kết luận phân bổ. Thử xử lý lại cùng một lượt hai lần, tổng hao hụt vẫn chỉ 200đ.

Căn cứ tại `lai_lo.v8.js` dòng 1346–1374, `manage.html` dòng 2909–2925, `engine3.v1.js` dòng 5718 và 6445–6464, `functions/automation/worker.js` dòng 126–141.

### 04 · FIFO trừ vào lô đã quá hạn nếu lô vẫn đang mở

Cho lô trân châu cũ 35g hết hạn lúc 07:08, lô mới 165g còn hạn. Bill 07:10 trừ 20g lô cũ. Bill 07:15 trừ 15g lô cũ và 5g lô mới. POS có màn xử lý hạn riêng, nhưng phép chia lượng bán vẫn chọn lô cũ khi nhân viên chưa xử lý màn đó.

| Sau hai ly | Lô cũ | Lô mới | Tổng còn vật lý trước khi hủy |
|---|---:|---:|---:|
| Máy ghi | 0g | 160g | 160g |
| Nếu nhân viên lấy đủ 40g từ lô còn hạn | 35g chờ hủy | 125g | 160g |

Tổng vẫn khớp trong khi tồn bán được cao hơn thực tế 35g. Lô cũ cũng mất dấu phần cần hủy. Thử nghiệm chỉ xác nhận cách phần mềm ghi sổ.

**Sửa** bằng cách loại lô quá hạn khỏi danh sách được trừ trước khi xếp FIFO. Giữ nguyên lượng chờ xử lý. Nếu không còn lô hợp lệ, đánh dấu món cần xác nhận nguồn trước khi pha và giữ các món khác bán được. Không làm mất bill đã thanh toán.

Căn cứ tại `engine3.v1.js` dòng 243–246 và 6523–6551, `noi_bao.v1.js` dòng 99–112.

## 4. Các phép kiểm FIFO khác

| Ca thử độc lập | Kết quả |
|---|---|
| Bán qua ranh giới hai lô | Sau ly 1 còn trà 5/85g và trân châu 15/165g. Sau ly 2 còn 0/80g và 0/160g. Đúng thứ tự mở. |
| Hủy ly 2 rồi bán lại | Hoàn về đúng 5/85g và 15/165g. Két còn 530.000đ. Bán lại về đúng 0/80g và 0/160g. |
| Bán ly 11 với lượng đủ 10 ly | Vẫn nhận bill. Lô mở cuối thành −10g trà và −20g trân châu. Đây là cơ chế ghi nợ có chủ đích, khác trường hợp không còn lô nào. |

Trong đường bán đã thử, Engine dùng số dư lô đang mở, lưu lượng từng lô trên bill và hoàn theo bill. Không cần dựng lại toàn bộ lịch sử cho từng ly. Nên cho quản lý thấy riêng số âm, số chưa có lô và số quá hạn chờ xử lý. Không tự quy cả ba vào tiền nhân viên.

## 5. Engine3 tự giao việc đến đâu?

**Phân công cân theo ca đã hoạt động một phần. Việc kho vẫn theo người được cấu hình.** Lịch làm việc do quản lý sắp. Engine dùng ca đã chấm công và vai trò để chọn người phù hợp cho từng loại việc.

- Ca mẫu có bốn người tại quầy. Engine nhận đúng hai người pha chế là Minh và Chi, chọn Chi là người kết ca. Việc cân trà cuối ngày đi từ chờ xử lý đến hoàn thành khi chạy phần xử lý nền.
- Trong bài thử riêng có lịch sử lệch lặp lại, khi có hai người pha chế, Engine tạo cân kiểm tra độc lập (M3) loại Chi là người đã cân và thêm lượt cân ngẫu nhiên (M0) cho món khác. Khi chỉ giữ một người pha chế, Engine giữ mức 2 và không tạo lượt độc lập bất khả thi. M3 được ghép lúc mở ca nếu có người khác phù hợp. Không phải cứ có 5 tài khoản là có 5 người đủ điều kiện.
- Đường cân dùng thành phần có tên cũ `_engine2` bên trong Engine3. Phần tự động theo dõi việc kho dùng `_automation`. Máy chủ trong repo vẫn có bộ xử lý riêng. Cần kiểm tra đường giao nhận giữa các phần này.

### 05 · Việc kho vẫn đứng tên người đã về

Cấu hình Minh phụ trách kho, Chi dự phòng. Cho một lô hết hạn lúc 18:00. Lúc 18:15 bộ phân công trả `LOT_EXPIRED`, người nhận vẫn là Minh đã về lúc 15:00, Chi chỉ là dự phòng. Hàm chọn người chính nếu có mã, chưa xét ai đang làm. Việc vẫn có thể xuất hiện trên danh sách chung.

**Sửa** bằng cách giao Chi nếu đang trực và đủ quyền, lưu lý do chuyển. Nếu không ai phù hợp thì báo Lan là chưa có người nhận. Khi đổi ca phải kiểm tra lại việc còn mở, tránh tạo bản thứ hai.

Căn cứ tại `functions/automation/shared/gieo_automation.v3.js` dòng 44–50, `noi_bao.v1.js` dòng 121–139.

### 06 · Dấu hiệu pha nhầm có thể biến mất khi chỉ còn bill mới

Bài thử riêng dùng hai món cùng nhóm, một món dư 320ml, món kia thiếu 310ml, cùng 28 lượt tiêu hao. Dùng sổ bán cũ thì phát hiện một cặp, tạo việc cân lại và rút phần nghi pha nhầm khỏi phân bổ cá nhân. Chuyển cùng lượng sang `truKho.btp` trên bill, bỏ dòng tiêu hao cũ thì còn 0 cặp, không giao cân lại, 310ml vẫn nằm trong phân bổ cá nhân. Đây là kết quả bộ xét pha nhầm, chưa phải khoản trừ lương.

**Sửa** bằng cách lấy lượng bán ròng từ bill Engine3 cho đúng ngày và nhóm cần xét, ưu tiên dùng lại dữ liệu đã đọc. Loại bill hủy và không tính trùng nếu có cả hai nguồn. Cả hai bộ dữ liệu phải nhận cùng một cặp.

Căn cứ tại `functions/automation/shared/unit_engine2_store_v5.js` dòng 407–443 và `engine3.v1.js` quanh dòng 8835.

### 07 · Có việc được tạo nhưng chưa tìm thấy chỗ làm trên POS v34

Tạo theo dõi nhóm dễ nhầm từ hôm trước cho Chi. Khi Chi vào ca, hàm bàn giao tạo đúng việc `mixup_group_weigh` đích danh Chi, trạng thái chờ. Mục “Công việc được giao” đọc các việc chung của `_automation`. Mục “Cần cân lại” dùng danh sách khác. Đường đọc việc cân M0/M3 lọc theo `weigh_open_units`. Chưa tìm thấy thao tác nhận và gửi kết quả cân nhóm này trên v34 hay quản lý v7.

**Sửa** bằng cách đưa việc vào danh sách của Chi, mở đúng các lô cần cân và trả kết quả về mã việc gốc. Chỉ người đủ điều kiện xác nhận được. Lan cần thấy việc quá hạn. Thử từ lúc tạo đến khi việc biến mất sau xác nhận, kể cả tải lại màn.

Căn cứ tại `engine3.v1.js` dòng 8949–8962, 9091–9097, 9426–9434 và 9858–9871, `noi_bao.v1.js` dòng 121–150.

## 6. Quản lý từ xa nắm được gì?

**Nắm được doanh thu, chấm công và số tiền phải nhận. Chưa đủ căn cứ để kết luận hết việc, kho đúng hoặc ai phải chịu phần thiếu.**

- Lan không có ca tại quầy nên bước ký nhận bằng PIN tại POS không nhận Lan. Trong ca thử, Chi vừa là người đóng vừa được phép ký nhận 180.000đ. Manage vẫn tách số phải nhận và số chủ thực nhận. Trước khi chủ xác nhận, số tiền mặt thực nhận trong tổng kết tháng là 0đ. Đây không phải mất doanh thu. Nên hiển thị rõ “Chi đang giữ 180.000đ, chờ chủ nhận” khi cùng người giao và nhận.
- Màn cấu hình có thể hiện “Đang tự phân bổ và giao cân” theo công tắc và chế độ đã bật dù POS đã chuyển sang ghi dự phòng. Nên cho Lan thấy lần xử lý thành công gần nhất, số lượt chờ, số lượt POS tự ghi và nhân viên đang giữ việc. Tách riêng trạng thái tự động kho và tự động cân.
- Ưu tiên hiển thị ngoại lệ ở đầu màn Gieo. Gồm két thiếu người giữ, số chênh theo đoạn, tiền chờ nhận, lô quá hạn hoặc âm, việc quá hạn và chênh chưa có quyết định. Dùng dữ liệu theo điểm bán Gieo, giữ nguyên cách tính của The cafe 33 và XOFA.

Căn cứ tại `noi_ca.v1.js` dòng 856–862, `ql_cai.v1.js` dòng 225–238, `manage.html` dòng 1941–1991, 2060 và 2899, `engine3.v1.js` dòng 9938–9964 và 9977–9982.

## 7. Thứ tự làm và nghiệm thu

1. **Két và lô hàng** · Sửa 01, 02, 04. Chạy lại hai lần giao két trên hai máy, mất mạng giữa thao tác, lệch từ ca trước, có bill mới thật và lô hết hạn giữa hai bill. Mọi bill có người giữ két, mọi lượng trừ có lô hợp lệ hoặc có hồ sơ chờ xử lý.
2. **Trách nhiệm và lương** · Sửa 03, 06. Chạy cả trường hợp máy chủ xong trước và sau đóng ngày. Cùng lượt cân ra một khoản hao hụt, một kết quả phân bổ, tóm tắt và đề xuất lương cùng căn cứ. Chưa duyệt tự động khi còn sai khác.
3. **Giao việc và giám sát** · Sửa 05, 07 và trạng thái từ xa. Thử Minh về, Chi nhận việc, Lan thấy việc mở, Chi hoàn thành, Lan thấy bằng chứng. Thử tiếp hôm sau Chi mở một mình rồi Minh đến để kiểm tra cân độc lập.

## 8. Cách thử và giới hạn

Chạy JavaScript của POS v34, các phần nối ca, kho, đơn và Engine3 trong Node.js 24 với đồng hồ giả, giao diện giả và cơ sở dữ liệu trong bộ nhớ theo `tests/lib/fakefb.js`. Dùng hàm thật của manage và `lai_lo.v8.js` trên số liệu mô phỏng. Gọi riêng bộ xử lý lượt cân ở `functions/automation/shared/unit_engine2_store_v5.js` theo cách máy chủ đang dùng trong repo. Các bài thử giao việc, nhận diện pha nhầm và lịch sử ca có dữ liệu riêng. Tên tệp nối rút gọn trong báo cáo nằm ở `Posgieo 2.0/noi/`.

Đã chạy đạt 12 bộ trong `tests/` với đuôi `.test.js`, gồm `bill_chung`, `bill_live`, `bill_nam_moi`, `engine2_pos_v5`, `engine3_can_lai`, `engine3_cau_noi`, `lai_lo`, `manage_dem_doanh_thu`, `manage_doc_theo_bam`, `manage_hao_hut_tru_luong`, `unit_engine2_staffing` và `unit_engine2_mixup`. Hai bộ cuối còn kiểm tra các phiên bản cũ. Các tình huống bổ sung trên mới kiểm tra đường dữ liệu mới.

Đây là mô phỏng theo vai trên một tiến trình. Một số bước nhập, quét tem, PIN, xác nhận chuyển khoản và checklist được cấp dữ liệu trực tiếp. Chưa thử trên thiết bị thật, nhiều máy đồng thời, quyền Firebase thật, máy in, cân thật hay Functions đang triển khai. Không đánh giá xác nhận ngân hàng từ giao diện POS. Chỉ lưu báo cáo, không sửa ứng dụng hoặc triển khai.
