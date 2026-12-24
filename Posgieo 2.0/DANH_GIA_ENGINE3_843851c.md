# POS Gieo 2.0 · Đánh giá sau nâng cấp Engine 3.1

[Thay đổi từ báo cáo trước đến 843851c](https://github.com/Thecafe33/gieo/compare/c1fb4128...843851c) · Nhánh `Phan-tach-unit-engine`

**Có thể tiếp tục thử nghiệm có giám sát. Nên sửa xử lý hạn và hoàn kho trước khi nhân rộng.** Lõi bán giải quyết được tình huống hủy xen giữa của vòng trước. Luồng dự báo có thể đưa ra số mẻ quá cao với món hạn ngắn hoặc không nhắc nấu khi tồn đã hết hạn. Đánh giá dựa trên mã nguồn và dữ liệu dựng, chưa đối chiếu vận hành thực tế.

## 1. Kiểm lại các tình huống cũ

| Mục | Kết quả quan sát |
|---|---|
| 01 · Hủy trước khi hoàn tất trừ kho | Đạt. Ly còn 100, chênh trân châu 0, không còn dòng lệch mở, hai hộp chờ rỗng. |
| 02 · Tem nguyên liệu thiếu hồ sơ, chưa biết hạn | Đạt. Không ghi phân bổ vào mã mất hồ sơ. Kiểm riêng trường hợp hồ sơ có nhưng thiếu hạn ở phần 2. |
| 03 · Chốt tồn | Trả đúng tem nguyên liệu thiếu hồ sơ và 40g còn lại. Phạm vi chưa bao gồm đầy đủ lô bán thành phẩm. |
| 04 · Mất hồ sơ món trước khi bán | Ghi hai dòng cho hai món thiếu. Hủy thì đóng dòng. Cần xử lý riêng trường hợp mất hồ sơ sau bán. |
| 05 · Trùng mã | Hủy đúng giao dịch thứ năm và thứ sáu khi các hậu tố liên tục. |
| 06 · Dùng lại mã với dữ liệu khác | Vẫn trả kết quả cũ. Gọi lần hai với tổng 900 nhận bill 100. Đây là giới hạn API đã chủ động hoãn, chưa chứng minh có đường thao tác gây ra ở POS v35. |
| 07 · Hủy chưa gửi | Engine trả pending, giữ hai việc. Đọc mã xác nhận vỏ hiển thị chờ. Chưa thử toàn bộ các bước gỡ khoản bổ sung khi hủy bị từ chối. |
| 08 · Lịch xử lý nền | Khi nhận việc mới đã dời giờ thử đến hết thời gian giữ. Khi cùng việc được xếp lại giữa chừng, giờ thử lại bị đặt về hiện tại. |

## 2. Những điểm cần sửa theo thứ tự

### A · Lô theo giờ thiếu ngày hết hạn vẫn được bán

Trên Chromium và Firebase Emulator, tạo lô 40g mở cách 24 giờ, đặt `shelfLifeType: hours`, `shelfLifeHours: 2`, thiếu cả `han` trong RTDB và `expiresAt` trong Firestore. Bán 10g, RTDB còn 30g. [Hàm chuyển hạn](https://github.com/Thecafe33/gieo/blob/843851c/engine3.v1.js#L179-L184) trả 0 khi thiếu ngày hết hạn, giống mã không hạn.

Với lô có quy định hạn theo giờ, chuyển thiếu hạn thành chưa xác định. Giữ bill, ghi lý do và chờ xác nhận nguồn. Kiểm cả lô cũ với han bằng 0 được tạo do thiếu dữ liệu và lô thật sự không hạn. Tránh sửa hàng loạt khi chưa có chứng từ gốc.

### B · Hồ sơ biến mất giữa lúc bán và hủy

Trên emulator, bán 10 ly từ 100 và 20g trân châu chưa có lô. Lưu bản sao hai hồ sơ sau bán, xóa hai hồ sơ thử, hủy, khôi phục bản sao rồi gọi hủy lại. Còn 90 ly, chênh −20g, 0 việc chờ, 0 dòng lệch. Khác ca 01, ở đây đã có dấu trừ và món không tồn tại đúng lúc cần hoàn.

[Hoàn nguyên liệu](https://github.com/Thecafe33/gieo/blob/843851c/engine3.v1.js#L6838-L6855) và [hoàn bán thành phẩm](https://github.com/Thecafe33/gieo/blob/843851c/engine3.v1.js#L6873-L6884) vẫn ghi dấu đảo khi không cập nhật được hồ sơ. Giữ dấu chặn bán muộn. Nếu có dấu đã trừ nhưng chưa thể hoàn, ghi việc đối soát riêng trước khi bỏ khỏi hộp chờ. Không tự cộng lại khi chưa xác minh số tồn trong bản phục hồi. Thử phục hồi hai lần và kiểm số hoàn chỉ phát sinh một lần.

### C · Chốt ngày chưa ghi nhận đủ ngoại lệ

Trên emulator, giữ lô trân châu còn mở 40g ở RTDB nhưng xóa bản sao Firestore. `syncStock({preps:['tc']})` báo đã chốt tc, tồn 40 và `thieuHoSo:[]`. [Đồng bộ lô](https://github.com/Thecafe33/gieo/blob/843851c/engine3.v1.js#L314-L326) thoát khi không thấy hồ sơ. [Đoạn chốt](https://github.com/Thecafe33/gieo/blob/843851c/engine3.v1.js#L7063-L7089) chỉ thêm ngoại lệ cho nguyên liệu.

Với nguyên liệu, [hàm ghi Sổ lệch](https://github.com/Thecafe33/gieo/blob/843851c/engine3.v1.js#L1421-L1433) chỉ cảnh báo ra console khi lỗi. Thử ép ghi thất bại cho thấy hàm hoàn thành bình thường. Lớp nối chờ hàm này nên có nguy cơ đóng ngày mà quản lý không thấy dòng lệch. Chưa chạy trọn màn đóng ngày với lỗi này.

Đề xuất trả kết quả thiếu hồ sơ cho cả hai loại, đọc lại đúng mã còn mở, lưu việc thử lại bền vững hoặc trả lỗi rõ ràng nếu chưa ghi được. Kiểm thêm trường hợp cùng mã đã được quản lý xử lý để tránh mở lại dòng cũ.

### D · Dự báo tính sai thời gian bán được của mẻ mới

[Hàm cook](https://github.com/Thecafe33/gieo/blob/843851c/engine3.v1.js#L10022-L10029) nâng hạn dưới 12 giờ thành 12 giờ. [Màn cấu hình](https://github.com/Thecafe33/gieo/blob/843851c/Posgieo%202.0/noi/ql_kho.v1.js#L301) cho nhập số giờ dương. Thử dữ liệu giả `cuoi_tuan`, seed 7, 42 ngày, trân châu 600g/mẻ, bắt đầu 08:00, nấu 45 phút, không có tồn và mẻ chờ.

| Hạn sau khi nấu | Nhu cầu trung bình từ 08:45 đến hết hạn theo mô hình | Gợi ý |
|---|---:|---:|
| 2 giờ | 264g | 1.950g |
| 4 giờ | 607g | 1.950g |
| 12 giờ | 1.982g | 1.950g |

Số trên là dự báo, không phải lượng bán hoặc lượng đổ thực tế. Dùng đúng hạn cấu hình, trừ tồn còn sử dụng được và mẻ sắp xong. Nếu mẻ nhỏ nhất vẫn quá lớn thì báo rõ lượng dư ước tính. Bổ sung kiểm thử 2, 4, 8 và 12 giờ.

### E · Tồn hết hạn làm mất gợi ý nấu

[Lớp nối dự báo](https://github.com/Thecafe33/gieo/blob/843851c/Posgieo%202.0/noi/pos_ca_goc.v1.js#L2021-L2042) cộng tồn trước khi xét hạn. Chạy hàm làm mới của POS với cùng mô hình, không có lô thì gợi ý 1.500g. Thêm duy nhất lô 5.000g hết hạn hôm qua thì gợi ý biến mất. Dùng chung quy tắc hạn với lõi bán, loại lô quá hạn khỏi cả tồn khả dụng và lượng cộng dồn khi tính lô sắp dư. Tách lô chưa biết hạn thành cảnh báo cần xác minh.

### F · Xếp lại việc trong lúc worker đang giữ

[enqueue](https://github.com/Thecafe33/gieo/blob/843851c/engine3.v1.js#L8691-L8699) giữ leaseUntil nhưng đặt nextTryAt về hiện tại. Dùng fakefb với 30 việc đã nhận còn 110 giây, gọi enqueue lại cho cùng 30 khóa rồi thêm một việc đủ điều kiện. retryDue trả 30, việc 31 vẫn chờ, nextDue muộn 110 giây. Đây là thời điểm tính ra, chưa đo độ trễ thật. Khi xếp lại, giữ giờ lớn hơn giữa hiện tại và thời điểm hết quyền giữ. Kiểm cả đường tạo yêu cầu cân, hoàn tất phiên bản cũ và worker tắt ngang.

## 3. Điều kiện áp dụng

- Giữ “Nên nấu” ở mức gợi ý. So sánh số mẻ, lượng thiếu và lượng đổ trên cùng tập ngày thực tế, tách nhóm hạn ngắn.
- [checkRules](https://github.com/Thecafe33/gieo/blob/843851c/engine3.v1.js#L6964-L6968) dựa vào một đường dẫn thử bị từ chối ghi. Kết quả không xác nhận toàn bộ luật của từng quán. Kiểm riêng giao dịch trùng và âm kho trên môi trường thử với bộ luật dự kiến triển khai.
- [Cấu hình worker trong Git](https://github.com/Thecafe33/gieo/blob/843851c/functions/automation/engine3.json) vẫn có danh sách quán trống. Xác nhận cấu hình thực tế trước khi chuyển. Không suy ra trạng thái đang vận hành từ mã nguồn.
- Kiểm tra quy ước ngày quá ba ngày không còn thay đổi. Mô phỏng tổng hợp ngày cũ rỗng rồi nhận bill đến muộn cho thấy máy mới vẫn đọc tổng cũ. Nếu cho nhập bù hoặc gửi muộn, cần đánh dấu tính lại ngày bị ảnh hưởng.

## 4. Bằng chứng kiểm thử

| Bộ kiểm tra đã chạy | Kết quả |
|---|---|
| tools/loi_ghi/engine3_thu.js | 56/56 đạt trên Chromium, SDK Firebase compat, Emulator RTDB và Firestore |
| tools/noi_kho/e2e_noi_du_bao.js | 11/11 đạt trên POS v35 với 28 ngày bill giả |
| tests/engine3_du_bao.test.js | 23/23 đạt, nằm trong nhóm Node dưới đây |
| Nhóm Node gồm 4 tệp engine3, bán trong lúc cân, FIFO, thứ tự đọc ghi, hàng đợi và chi két | 8/9 tệp đạt. gieo_automation_queue.test.js dòng 31 vẫn kỳ vọng 21.0.0 trong khi engine cũ trả 22.0.0. Lỗi này có từ trước. |
| So sánh lõi POS và bản sao trong functions/automation/shared | Giống từng byte |

Ca A, B và lô mất hồ sơ ở C được chạy riêng bằng Chromium và hai emulator. Với E, ngoài kiểm thử hàm độc lập, đã chạy thêm biến thể kịch bản POS v35 ở 10:00, chỉ có 6.000g trân châu đã hết hạn hôm qua thay cho 100g còn hạn. Mô hình vẫn chọn cách mới nhưng danh sách nhắc nấu và chuông nấu đều rỗng. Bản gốc có lời nhắc. Không dùng dữ liệu thật của quán.

### Chạy lại ca hạn ngắn ở gốc repo

~~~bash
node <<'NODE'
const M = require('./tools/automation/engine3_du_bao.js')
const F = M.F
;(async () => {
  const days = M.quan(M.KICH_BAN.find(k => k.ten === 'cuoi_tuan'), 7, 42)
  const date = F.shift('2026-03-02', 42)
  const K = await F.learn(days, date)
  const id = 'tran_chau'
  for (const shelfLifeHours of [2, 4, 12]) {
    const prep = {id, batchYield:600, shelfLifeType:'hours', shelfLifeHours}
    const o = {prep, date, nowMin:480, leadMin:45, used:{}, stock:0,
      pending:0, cookedToday:false, pickRatio:M.chon}
    const median = F.demand(K, id, date, 525, {}, 525+shelfLifeHours*60, .5)
    console.log(shelfLifeHours, F.cook(K,o)?.qty, median)
  }
})()
NODE
~~~

## 5. Hiệu quả dự báo trên dữ liệu giả

Chạy `node tools/automation/engine3_du_bao.js` với cấu hình mặc định. Mỗi kịch bản dùng 3 chuỗi ngẫu nhiên, mỗi chuỗi 35 ngày học ban đầu và 21 ngày mô phỏng bán. Cột sai số là điểm dự báo trên các ngày dành để chấm. Hụt và đổ được tính theo số phần khách gọi. Các cặp số theo thứ tự cũ → mới.

| Kịch bản | Sai số | Hụt | Đổ | Mẻ |
|---|---:|---:|---:|---:|
| Đều | 27,2% → 23,7% | 2,7% → 1,9% | 6,9% → 5,6% | 527 → 598 |
| Cuối tuần đông | 30,8% → 22,7% | 2,4% → 1,6% | 8,1% → 6,0% | 537 → 597 |
| Cuối tuần vắng | 31,4% → 23,7% | 2,4% → 1,8% | 12,7% → 6,3% | 495 → 586 |
| Khách tăng dần | 22,9% → 20,3% | 1,8% → 1,6% | 5,4% → 3,7% | 590 → 636 |
| Khách thất thường | 31,9% → 29,3% | 2,4% → 1,9% | 9,9% → 9,4% | 511 → 536 |

Tổng số mẻ tăng từ 2.660 lên 2.953, khoảng 11%. Nên tính cả công chuẩn bị, vệ sinh, năng lượng mỗi mẻ và giá trị phần hụt, phần đổ trước khi kết luận về lợi nhuận.

[Trình mô phỏng](https://github.com/Thecafe33/gieo/blob/843851c/tools/automation/engine3_du_bao.js#L47-L68) loại lô hết hạn trước khi tính tồn và cộng cả nhu cầu khách gọi dù thiếu hàng vào lượng đã dùng. POS hiện lấy lượng bán từ bill, nên có thể không biết nhu cầu bị hụt. Nên chạy thêm phiên bản mô phỏng chỉ dùng lượng phục vụ được và đo khoảng dự báo trên ngày tiếp theo. Chỉ số cover80 hiện dùng cả dữ liệu chấm khi xây phân bố sai số nên chưa phải đánh giá độc lập.
