# Prompt: lập kế hoạch tác vụ nền cho Gieo 2.0

Chép toàn bộ phần dưới đường kẻ vào một phiên mới. Chạy hai phiên độc lập thì chỉ đổi chữ `[A]` thành `[B]` ở dòng đầu.

---

Bản kế hoạch: **[A]**

Bạn lập **kế hoạch cho toàn bộ tác vụ nền** của Gieo Gieo 2.0. Phiên này chỉ lập kế hoạch. Trả lời bằng tiếng Việt.

## Chuẩn bị

Repo `thecafe33/gieo`, nhánh `Phan-tach-unit-engine`. Đọc theo thứ tự:

1. `CLAUDE.md` và `docs/TRANG_THAI.md`.
2. `Posgieo 2.0/README.md` và `Posgieo 2.0/QUYET_DINH_QUANLY.md` (nhất là «Những việc ngầm phải thay trước khi ngừng hệ cũ», «Kết tháng ngay trong Manage», «Thứ tự làm»).
3. `data_access.v9.js` (bảng đường dẫn `REG`), `unit_engine.v22.js` với `docs/UNIT_ENGINE.md`.
4. `functions/`, `manage.html`, `quanlygieo.html`, `posgieo.html` và `js/posgieo/`.

File rất lớn thì tìm theo tên hàm rồi đọc từng đoạn.

## Tác vụ nền gồm những gì

Mọi việc chạy mà người dùng không trực tiếp bấm, hoặc chạy kèm theo một thao tác khác:

- Trên máy chủ: Cloud Function theo lịch, theo thay đổi dữ liệu, theo HTTP. Dịch vụ ngoài ghi vào cơ sở dữ liệu (ví dụ xác nhận ngân hàng).
- Trên máy người dùng: tính lãi lỗ ngày khi mở màn, bộ nghe dữ liệu, hàng đợi và gửi lại khi mất mạng, bộ nhớ đệm, tự ghi sổ, giao việc cân tự động, cảnh báo.

Danh sách trên chỉ là gợi ý. Bạn phải tự dò trong mã cho đủ.

## Chủ dự án đã chốt (nếu tài liệu cũ nói khác thì theo phần này)

1. **Hệ mới không dùng lại dữ liệu cũ**: không chuyển lịch sử, số dư, cấu hình hay kết quả học cũ.
2. **Nhánh dữ liệu (cả Realtime Database lẫn Firestore):** không dựng một cây dữ liệu mới song song, không để `manage` phải đọc hai nguồn.
   - Nhánh `manage` đang đọc hoặc ghi: **mặc định giữ** tên và quy ước đường dẫn theo quán, để `manage` dễ quản lý. Hãy liệt kê đủ các nhánh này.
   - Nhánh `manage` không dùng, hoặc bạn đánh giá là cần thay đổi (kể cả nhánh `manage` đang dùng): **nên thay đổi**. Nêu lý do, cấu trúc mới, lợi ích; nhánh `manage` đang dùng thì chỉ rõ `manage.html` và hàm máy chủ phải sửa gì cùng lúc.
   - Mục 3 và 4 dưới đây không thuộc diện thay đổi.
3. Dùng chung với XOFA và The Cafe 33: `customers`, `rewards`, `bank_confirmations`, `kiosk_config`, tài khoản đăng nhập. Không đổi cấu trúc, không xoá. Tìm thêm các nhánh dùng chung khác.
4. **Cơ chế thanh toán ngân hàng giữ y nguyên**, vì số tài khoản nhận tiền không đổi: số tài khoản, mã VietQR, cách tạo nội dung chuyển khoản, dịch vụ ghi `bank_confirmations`, cách POS nghe rồi xoá bản xác nhận, và xác nhận thủ công bằng PIN nhân viên có ghi tên vào bill. Kế hoạch mô tả đủ luồng này và bảo đảm ngày đổi hệ không làm đứt nó, không đề xuất thiết kế lại. Bắt đầu đọc từ `js/posgieo/pos_thanh_toan.v2.js` (`openVietQRPopup`, `startBankListener`, `submitManualBankConfirm`).
5. `manage.html` là nơi chủ quán làm việc hằng ngày và là chuẩn thiết kế. Số ngày, lương, chốt tháng của Gieo phải đủ **dù không ai mở app Quản lý Gieo**.
6. Kho theo nguyên tắc «tem = sự thật» và bất biến B1–B16.
7. Chủ dự án tự deploy. File JS đã phát hành không sửa, tạo bản `vN+1`.

## Câu hỏi kế hoạch phải trả lời

1. **Kiểm kê**: mỗi tác vụ nền được kích hoạt bởi gì, đọc gì, ghi đúng đường dẫn nào, ai dùng kết quả, nằm ở file và hàm nào.
2. **Số phận**: giữ nguyên, sửa, thay hay bỏ, và vì sao.
3. **Dữ liệu cũ nằm trên nhánh dùng lại**: làm sao hệ mới không đọc nhầm (sao lưu rồi dọn, mốc ngày, dấu phiên bản, cách khác). Trả lời cho từng nhánh. Nhánh nào trộn với thương hiệu khác thì xử lý thế nào.
4. **Ngày đổi hệ**: dọn hoặc ghi hàng loạt có kích hoạt nhầm hàm máy chủ không; máy còn mở app cũ có ghi tiếp vào cùng nhánh không và chặn bằng cách nào; thứ tự deploy; cách quay lại nếu hỏng.
5. **Cùng nhánh, khác cấu trúc**: chỗ nào hệ mới cần đổi trường dữ liệu, `manage` và các hàm máy chủ đọc được ra sao.
6. **Nhiều quán**: quán đầu tiên và các quán `__ggNN`; hàm máy chủ hiện xử lý những quán nào, thêm quán mới cần làm gì.
7. **Độ bền**: ghi lặp, gửi lại, mất mạng, hàm ngừng chạy, sửa dữ liệu sau khi chốt.
8. **Chi phí**: số lượt đọc ghi và lịch chạy, chỗ nào tốn và cách giảm.

## Cách làm

- Mọi khẳng định về hệ hiện tại phải dẫn `file` và tên hàm. Chưa kiểm được thì ghi «chưa kiểm chứng», không đoán.
- Phản biện các tài liệu cũ và cả các điều đã chốt ở trên nếu thấy rủi ro, nhưng kế hoạch vẫn bám theo điều đã chốt.
- **Không** sửa mã, không commit, không push, không deploy, không ghi hay xoá dữ liệu thật. Chỉ tạo đúng một file kế hoạch.
- Không đọc file kế hoạch tác vụ nền do phiên khác viết.

## Đầu ra

Một file `KE_HOACH_TAC_VU_NEN_[A].md` đặt trong `Posgieo 2.0/`, gửi file cho chủ dự án. Đúng thứ tự mục sau để so sánh được:

1. **Tóm tắt** (tối đa 10 dòng, nêu quyết định lớn nhất).
2. **Bảng tác vụ nền**: Mã (T01, T02…) | Tên | Chạy ở đâu | Kích hoạt | Đọc | Ghi | File / hàm | Giữ, sửa, thay, bỏ | Lý do.
3. **Bảng nhánh dữ liệu**: Đường dẫn | RT hay Firestore | Ai ghi | Ai đọc | Dùng chung? | Giữ hay đổi (lý do) | Xử lý dữ liệu cũ.
4. **Kế hoạch ngày đổi hệ**, gồm cách quay lại.
5. **Các đợt làm**: việc, file chạm tới, điều kiện qua đợt, cách kiểm thử.
6. **Rủi ro**, xếp từ nặng tới nhẹ (mất tiền hoặc sai tồn đứng đầu).
7. **Câu hỏi cho chủ dự án**: tối đa 8 câu, mỗi câu kèm phương án bạn đề xuất.
8. **Chưa kiểm chứng**.
