# Review lần 7 · POS v35, quản lý v8, Engine3 và manage

24/12/2026 · Nhánh `Phan-tach-unit-engine` · [42 commit từ báo cáo lần 6 đến cd9400ce](https://github.com/Thecafe33/gieo/compare/42275609ccd3857e3a48fd45d5f3660171150ea6...cd9400ce6241bc73d53e621362deb2b7e244a238)

**Chưa nên dùng số tự động để giao két và duyệt lương thật.** Ca thông thường bán đủ 9 bill và đóng ngày được. Bốn việc ưu tiên cao là ngày chi tiền, vai trò khi bổ sung ca, ca trùng giờ và giao két từ màn cũ. FIFO còn một trường hợp trừ nhầm lô khi máy chưa nhận đủ hạn dùng.

## 1. Kiểm tra lại 7 mục lần 6

Giữ lịch mẫu ngày 23/12. Lan quản lý từ xa, Minh full-time pha chế 07:00–15:00. Ba part-time gồm An thu ngân 07:00–12:00, Bình thu ngân 11:55–17:00 và Chi pha chế 14:55–21:00. Từ 17:00 Chi giữ két một mình. Mỗi bill 30.000đ, dùng 10g trà và 20g trân châu. Các phép thử lỗi dùng những bản sao riêng của ca này.

| Mục cũ | Kết quả ở bản mới |
|---|---|
| 01 · Ngắt lúc giao két | **Đạt ca cũ.** Làm hỏng lần ghi đoạn số 2, đoạn số 1 của An vẫn mở. Thử lại chỉ tạo một đoạn cho Bình. Còn trường hợp ở mục D và F. |
| 02 · Hụt 20.000đ ca sáng | **Đạt.** Chi đếm đúng 660.000đ, giữ 500.000đ, giao 160.000đ, đóng ngay không bị đòi đếm lại. Thử cả khi múi giờ máy đặt ở Los Angeles. |
| 03 · Thiếu 2g trà | **Đạt khi ca do POS ghi.** Tồn về 8g, một dòng hao hụt 200đ. Engine và đề xuất lương cùng chia Minh 100đ, Chi 100đ. Tóm tắt ghi có một món lệch. |
| 04 · Lô quá hạn | **Đạt khi có đủ dữ liệu hạn.** Sau hai ly còn 35g chờ hủy và 125g hợp lệ. Nếu máy chỉ có bản lưu tạm rỗng thì vẫn sai, xem mục E. Hủy bill qua hai lô bình thường hoàn đúng từng lô. |
| 05 · Giao việc kho khi Minh về | **Đạt các ca thử của bộ xử lý.** Chuyển cho Chi đang trực, cả hai về thì hiện thiếu người nhận, đổi lại ca vẫn một hồ sơ. |
| 06 · Xét pha nhầm từ bill mới | **Đạt bài thử v6.** 28 lượt bán cho đúng một cặp, có cả sổ cũ và bill mới không tính trùng, bỏ bill hủy. |
| 07 · Cân nhóm | **Đã có đường làm trên v35.** Đọc mã màn nhận và gửi số cân. Thử ở Engine với việc giao Chi, An bị từ chối, Chi gửi được, gửi lại không ghi lần hai. Chưa kiểm tra thao tác trên máy thật. |

Ngày không lệch thu 180.000đ tiền mặt và 90.000đ chuyển khoản, tổng 270.000đ. Két từ 500.000đ lên 680.000đ. Chưa thấy lỗi mới chặn thu tiền trong các ca đã chạy. Các lỗi dưới đây chủ yếu vẫn cho thao tác tiếp nhưng số hoặc người chịu trách nhiệm có thể sai.

## 2. Bốn việc cần sửa trước

### A · POS trừ tiền chưa chi và bỏ sót tiền đã chi

Chạy hàm lưu chi phí Gieo trong manage rồi gọi trực tiếp hàm đối soát POS. Mỗi dòng bắt đầu lại với 560.000đ trong két và một khoản 40.000đ, chọn hình thức tiền mặt từ két.

| Thao tác | Két phải còn | POS tính |
|---|---:|---:|
| Chi một lần hôm nay, đánh dấu chưa trả | 560.000đ | **520.000đ** |
| Chi theo kỳ 23–31/12, trả hôm nay | 520.000đ | **560.000đ** |
| Khoản ngày 22/12, trả hôm nay 23/12 | 520.000đ | **560.000đ** |
| Khoản hôm nay, trả hôm nay | 520.000đ | 520.000đ |

Manage tách ngày sử dụng và ngày tiền rời két. Phiếu theo kỳ còn bỏ trường `date`. POS truy vấn theo `date`, xét phương thức và trạng thái, rồi lấy giờ tạo phiếu để chia ca. Vì thế một nhân viên có thể bị báo thiếu 40.000đ dù két đúng.

**Sửa đề nghị.** Với khoản từ manage, lấy ngày và giờ thực chi tiền mặt. Khoản chưa trả không vào két. Giữ cách đọc phù hợp cho phiếu POS cũ, tránh trừ hai lần. Nếu chỉ biết ngày mà thiếu giờ, để quán xác định ca chịu khoản đó. Thử cả khi bấm “Đã trả” sau lúc giao két. Chỉ đổi đường Gieo, không đổi quy tắc của TC33 và XOFA.

Căn cứ tại `manage.html` dòng 2760–2768, 2876–2890, 4547–4568 và `noi/pos_ca_goc.v1.js` dòng 172–188, 629–651.

### B · Bổ sung ca thu ngân khiến Engine chia hao hụt pha chế cho thu ngân

Giữ nguyên 9 bill và cùng lần thiếu 2g trà. Thay duy nhất ca của An bằng ca nhập bù trên manage với cùng giờ, cùng nhân viên có vai trò `order`. Chạy lại xử lý cân và đọc Tổng kết tháng.

| Nguồn ca An | Minh | Chi | An |
|---|---:|---:|---:|
| POS chấm công | 100đ | 100đ | 0đ |
| Manage bổ sung ca | 67đ | 66đ | **67đ** |

Số trên là đề xuất trừ, chưa phải lương đã trả. POS lưu vai trò lúc vào ca. Nhánh thêm mới trong `writeShift` thiếu `roles`. Engine coi ca chưa ghi vai trò là có thể pha chế. Hồ sơ An có dấu `not_recorded`, lương đề xuất còn 99.933đ.

**Sửa đề nghị.** Lưu vai trò thực tế và điều kiện lương khi bổ sung ca Gieo. Nếu không rõ vai trò ngày cũ, yêu cầu xác nhận trước khi chia tiền. Không tự động sửa lịch sử của nhân viên khác. Thử thêm một ca pha chế nhập bù để bảo đảm vẫn được tính đúng.

Căn cứ tại `manage.html` dòng 2725–2729, `noi/noi_ca.v1.js` dòng 138–145 và `functions/automation/shared/unit_engine2_v1.js` dòng 29–40.

### C · Hai ca trùng giờ cộng thành 9 giờ công trong lịch 5 giờ

An đã chấm 07:00–12:00, lương 20.000đ/giờ. Bổ sung 08:00–12:00 cho cùng người, cùng ngày trên manage. Hệ thống nhận vì giờ vào khác nhau. Tổng kết tháng ra **180.000đ thay vì 100.000đ**. Từng ca đều nằm trong lịch nên việc giới hạn giờ theo lịch không loại được 4 giờ trùng.

**Sửa đề nghị.** Khi thêm hoặc sửa, kiểm tra khoảng giờ giao nhau, kể cả ca qua đêm và ca chưa ra. Nếu trùng thì mở ca hiện có để sửa. Cho phép hai ca nối tiếp. Đánh dấu các khoảng trùng đã tồn tại trước khi duyệt lương. Hàm ghi dùng chung với TC33 và XOFA, cần kiểm tra riêng từng thương hiệu.

Căn cứ tại `manage.html` dòng 1779–1791, 2724–2729, 2958–2968 và 4183–4188.

### D · Phiên giao két cũ có thể đóng nhầm đoạn mới

Mô phỏng hai lượt đã chọn người giao là An. Lượt đầu giao An → Bình lúc 12:00 thành công. Lúc 12:01 gửi lượt còn giữ thông tin An → Minh. Khi xác nhận, hàm lấy đoạn đang mở mới nhất rồi chỉ kiểm tra trạng thái mở và đoạn tiếp theo chưa tồn tại.

Kết quả có 3 đoạn. Đoạn 2 đứng tên Bình nhưng người giao ghi An. Đoạn 3 mở cho Minh và ghi người trước là An. Bình chưa xác nhận bàn giao. Đây là phép thử gọi hàm xác nhận với dữ liệu cũ, chưa dựng hai máy thật.

**Sửa đề nghị.** Khi bắt đầu đếm, giữ mã đoạn và mã người giữ két. Kiểm tra cả hai trong cùng giao dịch trước khi đóng. Nếu đã đổi người, bắt mở lại màn. Giữ cơ chế thử lại theo mã giao dịch cho chính lượt đã thành công.

Căn cứ tại `chay_thu/thu_posgieo_moi_v35.html` dòng 2189–2195 và `noi/noi_ca.v1.js` dòng 699–737.

## 3. Kho, giám sát từ xa và chốt tháng

### E · FIFO có thể dùng lô quá hạn khi dữ liệu hạn chưa sẵn sàng

Lô cũ 35g hết hạn 07:08, lô mới 165g còn hạn. Hai bill lúc 07:10 và 07:15 cần tổng 40g. Khi đã nhận hạn dùng, tồn đúng 35/125g. Mô phỏng lượt đọc đầu tiên chỉ có dữ liệu tạm rỗng (`fromCache: true`) trong khi danh sách lô mở vẫn có đủ hai lô. Máy lại ghi **0/160g**, cả hai bill đều dùng lô quá hạn trên sổ. Tổng còn 160g ở cả hai trường hợp nên chỉ nhìn tồn tổng sẽ không nhận ra.

Hàm nhận bản tạm là đã sẵn sàng, đồng thời có đường tiếp tục sau 1,5 giây. **Đề nghị** lưu hạn cùng thông tin lô đang mở hoặc phân biệt “chưa biết hạn” với “không có hạn”. Khi chưa chắc, giữ bill đã trả, đánh dấu chờ xác nhận nguồn và không tự trừ vào lô chưa rõ hạn. Không cần tải lại toàn bộ lịch sử.

Căn cứ tại `engine3.v1.js` dòng 6562–6585, 6613–6616.

### F · Phiếu ly đã ghi giao cho Bình trong khi két vẫn do An giữ

Cho tồn sổ 100 ly, Bình đếm 98. Lưu phiếu và làm hỏng giao dịch chuyển két ngay sau đó. Tồn về 98, phiếu đã chỉnh có loại `giao`, người chịu trách nhiệm An, người đếm Bình. Két vẫn mở cho An. Màn quản lý v8 dựng nhãn “Giao két · An → Bình” từ phiếu ly. Quản lý có thể hiểu rằng két đã chuyển và lấy sai mốc trách nhiệm cho lần đếm sau.

**Đề nghị** giữ kết quả đếm thật, tách trạng thái “đã đếm, chờ giao két” khỏi “đã giao”. Dùng mã lượt giao để xác nhận trạng thái cùng lúc chuyển két. Mở lại sau lỗi phải tiếp tục đúng lượt và không chỉnh tồn lần hai.

Căn cứ tại `noi/noi_ly.v1.js` dòng 114–145, `noi/noi_ca.v1.js` dòng 713–723 và `noi/ql_kho.v1.js` dòng 42–46.

### G · Chỉ tiêu tháng bỏ sót bill ghi bù ngày cũ

Mục tiêu tháng 310.000đ. Ngày 22/12 có 100.000đ, ngày 23/12 có 90.000đ. Quầy hiện 61% đúng. Thêm 100.000đ vào ngày 22 rồi yêu cầu tải lại chỉ tiêu. Quầy vẫn hiện **61% thay vì 93%**. Số ngày 22 lưu ở `staff_target_days_gieogieo` vẫn là 100.000đ. Hàm tải lại bỏ qua ngày đã có số.

**Đề nghị** khi máy chủ nhận bill bù, hủy hoặc sửa bill cũ, đánh dấu riêng ngày cần tính lại chỉ tiêu. Chỉ đọc ngày thay đổi. Nếu đọc lỗi, báo số chưa cập nhật cho quản lý.

Căn cứ tại `noi/noi_them.v1.js` dòng 118–136, 142–156 và `noi/noi_kho.v1.js` dòng 251–284.

### H · Vẫn chốt được tháng khi khoản hao hụt đang chờ chia

Đặt hồ sơ thiếu 200đ về trạng thái đang chờ, giả lập ngày 03/01/2027 rồi chốt tháng 12/2026. Màn có một khoản đang chờ, không trừ ai, hàm kiểm tra trả 0 việc chặn và hàm chốt ghi sổ thành công. Tổng hao hụt vẫn là 200đ. Rủi ro nằm ở việc duyệt lương trước khi có kết quả phân bổ.

**Đề nghị** hiển thị việc chờ ngay cạnh nút duyệt lương. Yêu cầu giải quyết hoặc xác nhận quán chịu trước khi khóa số có liên quan. Đây là đề xuất về quy tắc chốt, chưa có bằng chứng đã trả sai lương.

Căn cứ tại `lai_lo.v8.js` dòng 1367–1400 và `manage.html` dòng 3103–3104, 3148–3167, 5092.

## 4. Nghiệm thu và giới hạn

1. Sửa A–D trước khi tin số két và lương. Chạy lại đúng bảng tiền ở A và hai cách chấm công ở B. Thử chồng giờ và hai máy cùng giao két.
2. Sửa E–F trước khi bàn giao trách nhiệm tồn. Kiểm tra bằng máy mới mở app khi mạng chậm, sau đó ngắt mạng giữa đếm ly và giao két.
3. Sửa G và thống nhất quy tắc H trước khi dùng chỉ tiêu hoặc khóa lương cuối tháng.

**Kiểm thử.** 13/14 bộ Node đã chọn đạt. Trong `tests/`, các bộ đạt gồm `gieo_automation_ca`, `unit_engine2_mixup_v6`, `bill_chung`, `bill_live`, `bill_nam_moi`, `engine2_pos_v5`, `engine3_can_lai`, `engine3_cau_noi`, `lai_lo`, `manage_dem_doanh_thu`, `manage_doc_theo_bam`, `unit_engine2_staffing`, `unit_engine2_mixup`. Bài `manage_hao_hut_tru_luong.test.js` trích thiếu `_hoSoPhanBo` và dừng ở dòng 29. Đây là vấn đề bài kiểm đã ghi trong `DOI_CHIEU_CU_MOI.md`. Đường tính lương đã được thử riêng bằng `readGieoMonth` cùng `lai_lo.v8.js` đầy đủ.

**Phạm vi.** Rà thay đổi theo chức năng, tập trung đường bán, ca, tiền, kho, phân công và số quản lý nhìn thấy. Các đường dẫn `noi/` và `chay_thu/` nằm trong `Posgieo 2.0/`. Dùng Node 24, đồng hồ giả, giao diện mô phỏng, dữ liệu trong bộ nhớ và hàm thật từ repo. Một số bước nhập liệu, PIN, trả tiền, kiểm kê được cấp đầu vào trực tiếp. Chưa chạy trọn bộ giao diện trên trình duyệt, thiết bị quầy, nhiều máy đồng thời hay Firebase thật. Chưa nghiệm thu toàn bộ màn khuyến mãi, in tem, tài sản và vốn. Không kiểm tra lại xác nhận ngân hàng bằng giao diện. Chỉ thêm báo cáo, không sửa ứng dụng, không deploy.
