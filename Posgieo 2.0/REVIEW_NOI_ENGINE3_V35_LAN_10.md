# Review lần 10 — POS v35 · khôi phục đơn, hoàn tiền và giao két

26/12/2026 · Phan-tach-unit-engine · [a0d0ad5](https://github.com/Thecafe33/gieo/commit/a0d0ad5a1e108776a938a1a2bcc0456f0fad7526)

**Ưu tiên sửa R1 và R3 trước khi cho quầy tự đối soát.** Khi thử khôi phục cùng một khoản thu, có thể vừa tăng doanh thu vừa giảm tồn lần hai. Khi xoá bill đã qua giao két, có khoảng thời gian kho đã hoàn nhưng khoản tiền trả khách chưa có dấu vết bền vững. Các con số dưới đây là dữ liệu giả lập. Chưa có bằng chứng quán đã mất tiền.

## Kết quả theo luồng

| Ca | Thao tác | Kết quả |
| --- | --- | --- |
| C1 | Tách 30.000đ tiền mặt + 30.000đ chuyển khoản, đồng bộ hai lần | Đạt. Một bill, một dòng lịch sử, tồn 100 → 80. Lỗi trùng dòng thấy tại 2f983a5 đã hết ở ca này. |
| C2 | Chỉ có ly tặng và topping tính tiền | Đạt. Hàm kiểm tra chặn theo quyết định mới của chủ quán. |
| C3 | Đóng app sau nhóm tiền mặt, mở lại | Đạt. Nhớ đúng một nhóm đã trả. |
| C4 | Huỷ sau giao két, chờ xử lý xong | Đạt. Hoàn 30.000đ tiền mặt, tồn về 100, giữ lý do huỷ. |
| C5 | Hai tab cùng thấy bản thu dở, đọc máy chủ thành công | Đạt. Chỉ có một đơn và tồn 80. |
| C6 | Thu 30.000đ trước giao, thêm topping 10.000đ sau giao | Đạt. Đoạn sau từ 530.000đ lên 540.000đ. |

Mục hai máy cùng đổi một quyền tem từ lần 9 vẫn được chủ quán để sau. Không tính lại vào sáu phát hiện dưới đây. Phạm vi chuyển khoản bắt đầu khi quầy đã nhận xác nhận hợp lệ.

## P1 — sai tiền hoặc sai kho

### R1 · Đọc trạng thái thất bại có thể biến một khoản thu thành hai bill

- Mở tab B khi tab A vừa thu đủ hai nhóm, trong khoảng 500 ms trước khi hoàn tất. B đã đọc bản dở vào bộ nhớ. A lưu thành công, hộp chờ đã rỗng. Cho lần kiểm tra RT của B hết thời gian, sau đó cho phép ghi và đọc bình thường.
- C5 chỉ đổi một điều kiện là đọc thành công. Với R1 có **2 bill, tổng 120.000đ, tồn 60**, thay vì 1 bill 60.000đ và tồn 80. Đây là ghi đúp sổ, chưa có căn cứ nói ngân hàng trừ tiền hai lần.
- `noi/noi_vo.v1.js:32,51–64` giữ ảnh chụp cũ và biến lỗi đọc thành false. `noi/noi_kho.v1.js:348–351,570` tra hộp chờ rồi tra RT. `engine3.v1.js:7119–7146,6873–6882` sinh gui mới khi hộp chờ rỗng. Ghi đè bị từ chối, gui khác nên engine cấp đuôi ~2 như hai giao dịch độc lập.
- Giữ ba trạng thái đã có, chưa có và chưa xác định. Khi chưa xác định, giữ riêng giao dịch đó để đối chiếu lại. Lưu định danh lần gửi cùng khoản thu qua lần mở app, kiểm lại bản dở trước khi phát lại. Không bỏ cơ chế phân biệt hai bill thực sự trùng mã. Chạy C5 và R1, cả hai phải ra đúng một đơn.

### R2 · Hết chỗ lưu giữa lúc tách bill vẫn xoá biên nhận chuyển khoản

- Ba ly, mỗi ly 30.000đ. Thu nhóm đầu tiền mặt, nhóm hai chuyển khoản. Giả lập lỗi ghi localStorage đúng nhóm hai rồi mở lại trước nhóm ba. Bản dở chỉ còn nhóm đầu và quầy đã yêu cầu xoá biên nhận nhóm hai. Khách có thể bị hỏi lại 30.000đ.
- `noi/noi_vo.v1.js:33–48` nuốt lỗi ghi, vẫn trả bản ghi trong RAM và gọi boBienNhan. `chay_thu/thu_posgieo_moi_v35.html:1818–1820` đã đánh dấu thu trên màn hình.
- Chỉ dọn biên nhận sau khi ghi bền vững thành công. Nếu lỗi, giữ mã CK để nối lại đúng nhóm, cảnh báo quản lý và cho phép thử lưu lại. Kiểm thêm mất điện sau lần ghi lỗi. Không bảo khách chuyển lại.

### R3 · Đã trả tiền, đơn đã huỷ, tắt ứng dụng trước khi ghi khoản hoàn

- Dùng C4 nhưng giữ bước khớp kho bổ sung ở trạng thái chờ. Quản lý xác nhận đã trả khách. RT đã ghi huỷ, cả hàng đợi hoàn trên máy và sổ hoàn đoạn 2 đều trống. Nếu tắt app tại đây, két thực 500.000đ nhưng sổ có thể vẫn yêu cầu 530.000đ.
- `noi/noi_vo.v1.js:278–284` chỉ gọi hàm ghi sau khi huyBill hoàn tất. `noi/noi_ca.v1.js:593–604` chỉ trả về hàm ghi khi chọn đã trả. `noi/noi_kho.v1.js:353–376` còn chờ khớp bổ sung sau khi huỷ. `engine3.v1.js:7013–7026` ghi RT trước các bước còn lại.
- Lưu ngay lựa chọn trả khách cùng quán, đường dẫn bill, gui và đoạn két. Khi mở lại, xác minh trạng thái huỷ và ghi hoàn đúng một lần. Nếu huỷ bị từ chối mà đã trả tiền, đưa vào danh sách quản lý cần đối chiếu. Kiểm cả tắt app trước và sau khi máy chủ nhận.

### R5 · Đã chốt đếm vẫn báo khớp khi tiền hoàn đến muộn

- Chốt ở 530.000đ khi bill đã huỷ, khoản hoàn 30.000đ chưa đồng bộ. Sau đó số phải có về 500.000đ. Tổng bán và chi cả ngày giữ nguyên. Hàm conKhop vẫn trả true. R5 kiểm điều kiện quyết định, chưa chạy toàn màn kết ca.
- `noi/noi_ca.v1.js:617–620,638–639,694–695,1039` lưu cả số phải có nhưng bỏ qua giá trị này khi đã có finalCashSales.
- So thêm số phải có, định danh đoạn và phiên bản các khoản hoàn đã tính. Khi thay đổi, yêu cầu đối soát lại hoặc đánh dấu quản lý kiểm tra nếu đã khoá ngày. Giữ cách đếm mù của quầy.

## P2 — điều kiện hẹp, cần chặn trước khi dùng chung máy hoặc nhiều quầy

### R4 · Khoản hoàn treo quán trước làm giảm số két quán sau

Đổi quán trên cùng bộ nhớ trình duyệt. GG01 còn khoản hoàn 40.000đ chưa gửi. GG02 cùng ngày và đoạn 2 có 530.000đ, không bán hoặc chi, lại tính ra 490.000đ. `noi/noi_ca.v1.js:574–584,601–603,617–620` lọc quán lúc gửi nhưng chỉ lọc đoạn lúc cộng. `noi/pos_ca_goc.v1.js:104` mã đoạn chỉ gồm ngày và số thứ tự. Lọc cả quán khi tính, chống trùng và xoá sau xác nhận. R4 chỉ kiểm phép tính cục bộ, chưa kết luận ghi nhầm dữ liệu lên máy chủ quán khác.

### R6 · Hai máy tạo bill cùng mili giây có thể huỷ nhầm đơn

Hai đơn tiền mặt 30.000đ và 45.000đ có khoá RT khác nhau. Ép đồng hồ hai máy trùng mili giây. Hai dòng dùng chung id, chi tiết lấy dòng đầu trong khi bảng tra đường dẫn giữ dòng sau. Thử huỷ dòng đầu đã huỷ đơn 45.000đ thay cho 30.000đ. Điều kiện hiếm, tác động trực tiếp đến tiền và tồn.

`noi/noi_don.v1.js:38–39,73–82` bỏ hậu tố phân biệt máy. `chay_thu/thu_posgieo_moi_v35.html:2002–2014,2060` mở và xoá theo id. `noi/noi_kho.v1.js:343–357` tra đường dẫn theo cùng id. Dùng khoá đầy đủ kèm quán/ngày và đối chiếu gui khi huỷ. Kiểm thêm thứ tự đồng bộ đảo ngược và tình huống sửa topping.

## Chạy lại

Từ gốc repo chạy `node tools/noi_kho/review_lan_10.js`. Ba lần đều **6 PASS, 6 FAIL, 0 ERROR**. Mã thoát 1 khi còn ca sai, 2 khi bộ kiểm thử lỗi, 0 khi tất cả đạt. Sau sửa, giữ nguyên kết quả kỳ vọng. Nếu đổi tên hay tách hàm, cập nhật điểm lấy mã trong bộ kiểm thử.

Bộ kiểm thử chạy các đoạn nguồn v35, lớp nối, PosCa và engine3 với fakefb. DOM, PIN, đồng hồ, định mức, phản hồi chậm và lỗi lưu được mô phỏng. Mô phỏng quy tắc cấm ghi đè gui theo `tools/loi_ghi/rules_thu.json:10–14`. Chưa chạy Rules trên emulator, Android, ngân hàng, Firebase thật hoặc E2E trình duyệt do thiếu Chromium. Trước khi phát hành, kiểm lại hai thiết bị, đóng tiến trình ở đúng các mốc trên, đối chiếu từng mã thu với đơn, tồn và két. Không phơi chi tiết kỹ thuật hay số lệch cho nhân viên.
