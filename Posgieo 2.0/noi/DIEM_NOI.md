# Điểm nối vỏ POS mới ↔ `engine3.v1.js`

Bản thử: `chay_thu/thu_posgieo_moi_v35.html` (mới nhất; v33 = v32 + lớp nối, v34 = tối ưu giao diện, v35 = cả quán một kho).

- Mở bình thường: chạy dữ liệu giả như trước, không tải Firebase.
- `?kho=emu&rt=9000&fs=8080`: nối **Firebase giả lập** (`demo-gieo`, 127.0.0.1). Lớp nối không chứa cấu hình thật.

| File | Việc |
|---|---|
| `noi_kho.v1.js` | Bán, huỷ, mã tem, đổ ly — gọi `UnitEngine` |
| `noi_vo.v1.js` | Bọc hàm của màn bán: tạo đơn, chuyển khoản, thành viên, tem, xoá đơn |
| `noi_kho_man.v1.js` | Khung Kho: engine3 riêng, đè hàm ghi thật lên hàm giả |
| `noi_menu.v1.js` | Menu, giá, size, topping, tặng topping thành viên, mua X tặng Y, giảm theo số ly (`menu_togo_gieogieo`, `toppings_gieogieo`, `togoSettings_gieogieo`) |
| `noi_don.v1.js` | Lịch sử đơn, doanh thu, số bill (`orders_gieogieo`, `billCounters_gieogieo`, cùng dạng năm / tháng / ngày) |
| `noi_quan.v1.js` | Đăng nhập / đăng xuất cửa hàng bằng mã 6 ký tự; quán khác GG01 ghi vào nhánh `__{mã}` qua `data_access.v9.js` (bán hàng và khung Kho). Kiểm: `tools/noi_kho/e2e_noi_quan.js` (13 mục) |
| `noi_in.v1.js` | Máy in bill, máy in tem, máy quét, két: chạy đúng mã in của POS đang chạy (`pos_in_goc.v1.js`, sinh bằng `tools/noi_kho/trich_in.js`). In khi bán, in lại (tem trong 20 phút, ghi `label_reprints`), phiếu + tem bổ sung, tem kho / tem mở / tem mẻ ở màn Kho và Chế biến. Kiểm: `tools/noi_kho/e2e_noi_in.js` (16 mục, cầu nối Android giả) |
| `noi_bao.v1.js` | Chuông (đã hết / chưa hết, nên nấu, sắp hết hạn), việc được giao, cần cân lại, trách nhiệm của tôi, hỏi «dùng bù» lúc check-out và lúc kết ca. Kiểm: `tools/noi_kho/e2e_noi_bao.js` (18 mục) |
| `ql_nl.v1.js` (Quản lý) | Form nguyên liệu: quy cách to bọc quy cách nhỏ, chọn chỗ đếm và chỗ nhập giá, thẻ ảnh vỏ gốc và dụng cụ (dùng chung cho form bán thành phẩm, chọn tối đa 5). Ảnh tải ở Danh mục ▸ Bì cân: có Storage thì tải lên đúng đường app cũ, không thì nhúng vào dữ liệu (≤ 140 KB); thay ảnh không xoá file cũ. Kiểm: `tools/noi_ql/e2e_ql_kho.js` |
| `noi_them.v1.js` | Mở két tay (lý do + người mở, ghi `cash_drawer_logs_gieogieo`); chỉ tiêu ngày / tháng từ `staff_target_config_gieogieo` (viên đầu màn + hộp chuông, chỉ hiện %); phí bán qua App KHÔNG chỉnh ở quầy — đặt ở Quản lý ▸ Khuyến mãi (`appFeeSettings_gieogieo` `{enabled, feePct}`, `ql_km`), mặc định tắt = quầy ẩn nút (`noi_menu` `apSan`). Lịch sử tra cả tuần ở `noi_don`. Kiểm: `tools/noi_kho/e2e_noi_them.js` (16 mục) |
| `noi_can.v1.js` | Thẻ cân có ảnh dụng cụ / bì gốc; giao ca, hao hụt, cân lại chỉ hiện vật đựng của đúng món (chưa gắn thì gõ tay); đơn vị không cân được (vd ml chưa có tỷ trọng) thì gõ tay. Kiểm: `tools/noi_kho/e2e_noi_can.js` (9 mục) |
| `noi_goiy.v1.js` + `pos_goiy_goc.v1.js` | Gợi ý bán thêm: luật nguyên văn `pos_assist.v1.js` (`node tools/noi_kho/trich_goiy.js`), cấu hình `sales_assist_config_gieogieo`, nhật ký gợi ý, hồ sơ thói quen khách. Kiểm: `tools/noi_kho/e2e_noi_goiy.js` (15). Giỏ và thanh toán hiện một dòng gọn, bấm «+N» mới bung đủ |
| `pos_goc.v1.js` | Tính định mức — nguyên văn từ POS đang chạy (`node tools/noi_kho/trich.js`) |
| `pos_tem_goc.v1.js` | Tích tem, trừ ly đổi tem — nguyên văn từ `pos_customers.v1.js` (cùng lệnh trên) |
| `pos_kho_goc.v1.js` | Nhận hàng, nấu mẻ, hao hụt, kiểm kê — logic nguyên văn, chỉ chỉnh màu / cỡ chữ (`node tools/noi_kho/trich_kho.js`) |
| `noi_ca.v1.js` | Màn Ca làm việc + Chi phí: đọc / ghi đúng nhánh và đúng trường của POS đang chạy; người ký ở màn Kho |
| `noi_ly.v1.js` | Đếm ly lúc mở ca, mỗi lần giao két, đóng ngày (noi_ca nạp và gọi) |
| `pos_ca_goc.v1.js` | Đối soát tiền, kiểm kê, việc đầu ca, hạn dùng — phần tính nguyên văn (`node tools/noi_kho/trich_ca.js`) |

**Từ 26/12 `thu_posgieo_moi_v35.html` sửa tay — KHÔNG chạy lệnh dựng dưới đây (mất các sửa đó), chỉ chạy `tools/noi_kho/ban_mau/dong_goi.js`.** Cách dựng ban đầu: `node tools/noi_kho/dung_v33.js && node tools/giao_dien_moi/dung_v34.js && node tools/giao_dien_moi/dung_v35.js`. Trong khung Kho, v33 chỉ đổi vài `const` thành `var` để thay được dữ liệu giả; bản mở bình thường không đổi.

Kiểm (trình duyệt + Firebase giả lập, cách chạy ở đầu file): `tools/noi_kho/e2e_noi_kho.js` — 48 mục bán / kho / menu / lịch sử (mặc định v35); `tools/noi_kho/e2e_noi_ca.js` — 36 mục, chạy trọn một ngày ca.

## Đã nối, đã thử trên trình duyệt

| Màn / điểm của vỏ | Đã thử |
|---|---|
| Tiền mặt | Bill, mã bill, giá ly + topping, trừ định mức theo tem |
| Chuyển khoản | Nghe `bank_confirmations/{mã}` → tự xong → xoá đúng nút; xác nhận tay ghi tên |
| Tính riêng | `splitGroups` đúng dạng POS (tiền mặt + chuyển khoản) |
| Thành viên | Tra số, tạo mới (đúng bộ trường `customers` của POS) |
| Tem, ly đổi tem | Trần 2 tem / ngày, đủ 6 → 1 ly, trần giá ly theo hồ sơ, khoá theo mã bill |
| Xoá đơn | Hoàn kho; tem / ly tặng không tự hoàn (như POS, có báo) |
| Bổ sung bill thiếu | «Không trừ tồn» |
| Tồn, mở tem, báo hết, huỷ mã, đổ ly | Có |
| Nhận hàng theo đơn | Đơn đặt ghi đủ, sinh mã hộp, phiếu nhận |
| Nấu mẻ | Bắt đầu, chốt nguyên liệu (đếm), hoàn thành, huỷ mẻ |
| Hao hụt không tem, huỷ bán thành phẩm, kiểm kê | Có |
| Chấm công | Check-in / check-out bằng PIN nhân viên thật, điều khoản lương, tối đa 2 lượt / ngày |
| Mở ca | So với tiền giữ lại hôm trước; lệch thì bắt ghi lý do; mở đoạn ca số 1 |
| Đầu ca | Kiểm kê, huỷ lô quá hạn, việc đầu ca (đánh dấu xong / bỏ qua nhiều việc rồi ký một lần) |
| Chặn bán | Chưa mở ca, chưa xong việc đầu ca, đã đóng ngày |
| Chi phí | Tiền mặt, chờ duyệt |
| Giao két giữa ca | Đếm hai phía, chốt đoạn ca, mở đoạn mới |
| Kết ca | Đối soát (được đếm lại 1 lần), bán thành phẩm (cân trừ bì), kiểm kê cuối ca (đếm số + cân theo mã), bàn giao, đóng ngày |

| Menu | Món, giá M / L (món một size thì nút kia tắt), món tự chọn topping, topping giá To Go |
| Khuyến mãi | Tặng topping thành viên; mua X tặng Y (nhiều lượt, lọc menu quà); giảm theo số ly có trần, bill ghi `discountAmt`; bán qua App ghi `appFeePct` |
| Lịch sử, doanh thu | Đơn thật hôm nay và hôm qua; xoá được đơn đọc từ máy chủ; doanh thu ngày / tuần / tháng / năm và theo món |
| Số bill | Giữ trước một số ở bộ đếm chung, tải lại không trùng (bản trước đếm theo đơn ví dụ nên bị trùng) |

Vỏ tự vẽ khác POS cũ, đã theo POS cũ: mua 10 được 2 ly; gợi ý «đá riêng», «trân châu đen» viết cứng đã bỏ.

Một chỗ vỏ khác POS cũ, đã sửa theo POS cũ: người giữ két được **check-out trước** khi đối soát tiền (không phải sau khi bàn giao), để giờ công không tính phần kết ca.

## Đã nối nhưng CHƯA thử

- Nhận hàng tự do; nhận nhiều đợt.
- Nấu mẻ có nguyên liệu dán tem (quét mã trước khi nấu) và chốt bằng **cân** (mới thử đếm).
- Tìm lại mã mất, in lại tem, đánh dấu đã in.
- Bổ sung bill «có trừ tồn».
- Màn Ca: đếm chung khi giao két, giao két kèm check-out, «Không thấy mã», cảnh báo cân lệch lớn, nút «Đi nấu» rồi quay lại.

## Chưa nối

| Điểm | Ghi chú |
|---|---|
| Số bill của đơn bổ sung khi mất mạng | Đếm tiếp trên máy, hai máy có thể trùng |

## Chủ dự án bỏ (23/12)

**Refill và quầy:** cả quán là một kho (cơ chế cũ làm chậm vận hành). Bỏ màn Refill, ba bước kết ca (thiếu đồ, refill, đếm quầy), đếm giao ca đầu / cuối ca, việc tự kiểm quầy. Quy tắc refill còn trên máy chủ bị bỏ qua (`getRefillRule` trả rỗng) — engine3 không sửa. Món cần đếm mỗi ca thì bật ở Quản lý ▸ Danh mục ▸ Đếm.

Đơn ship (không cần thêm ở bản mới). Chiến dịch bán hàng (rườm rà) — `trich_goiy.js` tắt nhà cung cấp gợi ý `campaigns`.

## Còn là dữ liệu giả

Doanh thu «năm» đọc cả 12 tháng từ Realtime Database — khi chạy thật nên đọc bản tóm tắt ngày để đỡ tốn lượt tải.

## Lưu ý khi làm app thật

1. Máy phải **nghe** `active_units_gieogieo` (lớp nối đã làm). Không nghe thì báo hết bị từ chối «Mã chưa chốt nhưng không còn số RT».
2. Xoá đơn: vỏ gỡ đơn khỏi danh sách ngay. App thật nên gọi `huyBill` trước, được nhận rồi mới gỡ (đang cân mẻ thì engine từ chối).
3. Đường dẫn mới đang chỉ đúng cho `gg01` (mã chuyển khoản quán khác chưa chèn số quán).
4. Ly đổi tem có trần = trung bình 6 tem + 3.000đ (luật POS đang chạy), thay số 35.000đ viết cứng trong vỏ. Menu giả của vỏ cao hơn trần nên bản thử có thể không đổi được ly nào.

Ba bước của POS cũ ở màn đếm bán thành phẩm mà bản nối đầu còn thiếu, đã bổ sung: bắt cân lại một lần khi lệch lớn (cân mù), hỏi lại trước khi đổ bỏ lô còn hàng trên sổ, chụp khoản bán lúc hết lô trước khi số cân ghi đè.

## Chưa kiểm trên máy thật

Máy in bill, máy in tem, két, máy quét mới chạy với cầu nối Android **giả** (kiểm byte lệnh gửi đi). Cần thử trên máy tính bảng của quán. Màn Máy in bỏ nút ngắt máy in tem vì app Android không có lệnh đó.

## Sửa theo review 23/12 (`../REVIEW_NOI_ENGINE3_V34.md`)

Kiểm: `tools/noi_kho/e2e_noi_review.js` (18) và các ca thêm trong `e2e_noi_ca.js`.

- Bán: lưu bill xuống máy xong mới xoá giỏ / báo thành công; lỗi lưu thì giữ giỏ, cho thử lại.
- Chuyển khoản: bỏ chạm thử ở dòng «đang chờ»; mã CK quán khác GG01 chèn số quán như POS đang chạy. Số tiền do function ngân hàng kiểm (giữ cơ chế cũ, chủ dự án chốt).
- Đếm bán thành phẩm: đồng bộ số đã bán trước khi so; bán thêm sau khi cân không bị tính lệch; lô quá hạn bỏ riêng lô đó.
- Đóng ngày: gửi hết đơn và chốt tồn xong mới ghi «đã đóng».
- Bổ sung topping: ghi lên đơn đúng dạng POS đang chạy (`total` gồm phần thêm, `addons[]`), trừ kho bằng lượt bán 0đ (`boSungCua`, không tính là bill), huỷ đơn thì hoàn cả hai.
- Ly tặng mua X tặng Y rút lại khi giỏ không còn đủ ly. Doanh thu theo món chia giảm giá, cộng khớp tổng ngày.
- Đăng xuất bị chặn khi còn đơn chưa gửi; cửa hàng ngừng hoạt động thì máy đã gắn không bán được. Màn Ca đọc lại việc cân lại.

Chưa làm / giữ nguyên:
- Đối soát chuyển khoản cuối ca vẫn lấy số dự kiến làm số thực nhận, như POS đang chạy.
- Các điểm tối ưu lượt đọc ở mục 4 của review chưa đo.

## Sửa theo review lần 2, 23/12 (`../REVIEW_NOI_ENGINE3_V34_LAN_2.md`)

- **01 · Kẹt cân lại khi có lô quá hạn:** cổng cân lại chỉ nhận các lô còn hạn (engine không trừ lô quá hạn lần hai); cân lại giữ 0 cho lô phải bỏ.
- **02 · Huỷ bị từ chối:** đợi đơn chính huỷ được mới hoàn topping; bị từ chối thì đơn hiện lại trong lịch sử.
- **03 · Hai lượt bổ sung cùng lúc:** giữ khoá `bsKhoa` trên đơn bằng giao dịch (tự hết hạn sau 30 giây), lượt sau được báo rõ.
- **04 · Mất liên kết kho:** `addons[].kho` (mã + lượng) ghi cùng lúc với tiền; `NoiKho.khopBoSung(đơn)` trừ / hoàn cho khớp mỗi khi đọc đơn, chạy lại không trừ hai lần. Chỉ máy đã thu mới trừ bù. Lượt dở chỉ được làm nốt khi máy còn đọc đơn đó (hôm nay và hôm qua).
- **05 · Chốt tồn lỗi vẫn báo xong:** `engine3` `sale.syncStock` ném lỗi kèm mã / lô chưa ghi và giữ mốc để chạy lại.
- **Lượt đọc khi đếm BTP:** số trừ khi bán đọc thẳng từ realtime (một lượt mỗi loại); danh sách lô đọc 2 lần (mở màn, trước khi ghi), bản lô ghi 1 lần. Lô mới xuất hiện giữa chừng thì chỉ cân thêm lô đó.

Luật realtime thật khi dán phải cho ghi `orders_gieogieo/…/{đơn}/bsKhoa`.

## Phân công kiểm kê Engine 2 (23/12)

Cầu nối nằm sẵn trong `engine3` (bản chép `gieo_engine2_pos_v5.js`); `noi_ca` cấp các tên toàn cục của POS cũ rồi gọi `GieoEngine2POS`. Kiểm: `tools/noi_kho/e2e_noi_e2.js` (12).

- Giống POS đang chạy, không cần bật Engine 2: người mở ca duy nhất chính là người kết ca hôm trước thì không hỏi kiểm kê đầu ca.
- Engine 2 bật: thêm món cần cân vào danh sách cuối ca; giao cân độc lập thì màn đầu ca có dòng cân theo mã.
- Màn kiểm kê không còn hiện lý do cân (POS đang chạy cũng không hiện).
- «Cân trừ bì» ghi mã dụng cụ, mã bì; món ml quy theo tỷ trọng, không có tỷ trọng thì không có nút cân.
- Đã thử với bộ xử lý nền thật (`functions/automation`) trên máy giả lập (24/12): lượt cân, chia hao hụt khi báo hết, tự đóng vụ phản đối quá 7 ngày — `e2e_noi_e2.js` (cần `ADMIN_SDK_DIR` có `firebase-admin`). Lần thử này lộ lỗi ở `functions/automation/engine.js` (bản đang phát hành cũng có): giao dịch engine trên máy chủ luôn bị Firestore từ chối. Đã sửa, chờ deploy Functions; máy chủ chỉ chạy quán trong `stores.json` (hiện `gg01`).
- Đếm bán thành phẩm đơn vị ml: gõ tay theo ml như POS cũ (màn cân không quy gam cho món ml).

## Bổ sung bill thiếu (23/12)

Kiểm: `tools/noi_kho/e2e_noi_bs.js` (11). Giống POS đang chạy:
- Ngày = ngày gần nhất đã kết ca trong 14 ngày (`daily_closings_gieogieo`), thay số giả.
- Tiền ghi `postCloseBills` (và `postCloseCashPending`) vào hồ sơ đóng ngày của ngày đó.
- «Trước kết ca»: không trừ tồn, ghi dòng giá vốn; xoá bill thì huỷ dòng đó và gỡ khoản tiền.
- Lịch sử chỉ đọc đơn hôm nay, hôm qua: bill bổ sung cho ngày cũ hơn, tải lại là không còn thấy để xoá.

## Ca từ máy khác · chưa ai check-in (23/12)

Kiểm: `tools/noi_kho/e2e_noi_nghe.js` (7).
- Máy khác mở ca, check-in / check-out, đóng ngày: máy đang mở biết ngay, không cần tải lại.
- Chưa ai check-in thì không bán (như POS đang chạy). Trước đó vỏ không chặn.

## Tồn ở màn Kho (23/12)

Kiểm: `tools/noi_kho/e2e_noi_quay.js` (5).
- Mở màn Kho thì chốt tồn hiển thị theo mã (tối đa một lần mỗi phút), vì đường bán không ghi `currentStock`.
- Bán / huỷ xong để yên: máy quầy tự chốt tồn các món dán tem và bán thành phẩm vừa động tới (sớm nhất sau 1 phút, hai lần cách nhau ít nhất 10 phút). Tắt app thì phần chưa chốt đợi tới lúc mở màn Kho / đóng ngày.

## Review lần 3 (23/12)

Kiểm: `tools/noi_kho/e2e_noi_review3.js` (11) · ca lô hết hạn giữa lúc cân nằm trong `e2e_noi_ca.js`.
- **01** · Lúc lưu đơn xét lại cổng bán như `confirmPay` của POS. Ngày đã đóng: tiền mặt bị chặn, giỏ còn nguyên; tiền đã về (chuyển khoản, tính riêng) thì lưu dạng bổ sung sau kết ca để đối soát.
- **02** · Tiền và giá vốn của bill bổ sung được nhớ trên máy tới khi ghi xong (`gg_bo_sung_{quán}`), mở lại app làm nốt, đã có rồi thì không ghi lại.
- **03** · Hạn của lô xét theo một mốc giờ cho số sổ, số cân và số đổ bỏ.
- **04** · `syncStock` giữ mã cần chốt lại khi ghi bản sao tem lỗi.
- ~~**05** · Huỷ bill hoàn tồn quầy theo dấu đã lưu~~ — không còn tồn quầy.
- **06** · Đơn chính đã huỷ mà topping chưa hoàn được: báo «đang chờ hoàn kho», không trả đơn về lịch sử, tự làm tiếp.

Đã vá (24/12): topping bổ sung trả bằng chuyển khoản sau khi đã đóng ngày, rồi huỷ cả đơn → khoản đối soát của phần topping được gỡ theo (`e2e_noi_review3.js`).


## Đếm ly (23/12)

- **Món được đếm:** Quản lý bật `demLy` trên nguyên liệu không theo mã. Số ly mỗi cây lấy từ quy cách của món.
- **Lúc đếm:** đầu ca (trước kiểm kê, ký PIN), giao két (người nhận đếm, xong két mới chuyển), đóng ngày (ở bước kiểm kê cuối ca, ký PIN). Đếm mù.
- **Số phải còn** = tồn sổ lúc đếm, sau khi gửi hết đơn trong hộp chờ. Lần đếm đầu tiên của một món chỉ làm mốc, không đòi đếm lại và không báo.
- **Lệch quá 2 cái:** đếm lại một lần riêng món đó; vẫn lệch thì ghi `alerts_gieogieo` loại `cup_count_variance`.
- **Sau đếm:** tồn = số đếm, phần lệch ghi sổ `ADJUSTMENT` (mã giao dịch theo phiếu, chạy lại không trừ đúp).
- **Phiếu:** `shift_inventory_counts_gieogieo/ly_<ngày>_<mo|dong|mã lượt giao>`, `phase: 'ly'`. Không thêm nhánh dữ liệu mới.
- Món đếm ly không nằm thêm trong kiểm kê đầu / cuối ca.
- Kiểm: `tools/noi_kho/e2e_noi_ly.js` (22 mục).

## Ba điểm yếu lúc bán (23/12)

Kiểm: `tools/noi_kho/e2e_noi_quay.js`.
- Thêm topping khi đơn vừa thanh toán chưa lên tới máy chủ: đợi đơn tới (tối đa 15 giây, có báo «Đang đợi đơn…») rồi mới ghi. Trước đó luật kho từ chối (`permission_denied`). Quá hạn thì báo «chưa thu tiền», bấm lại sau.
- Tồn món dán tem: tự chốt nền (mục «Tồn ở màn Kho»).
- Phiếu mở ca: máy đã biết hôm nay mở ca thì một lượt đọc «chưa có» không kéo máy về «chưa mở ca». Máy chủ giả lập thỉnh thoảng đẩy bản cũ như vậy ngay sau khi ghi; chưa thấy trên Firebase thật.

## Đếm / cân mù và số lần nhập PIN (24/12, chủ dự án duyệt)

- **Không màn nào ở quầy hiện số trên sổ**, kể cả sau khi cân (thấy số rồi bấm «Cân lại» là chép được): cân bán thành phẩm, cân trước khi nấu, đối chiếu sau khi nấu, tự chốt, lô đang còn, thiếu nguyên liệu, «Dùng hết mã», hạn dùng, báo hết, chuông. Chuông chỉ ghi giờ dự kiến hết. Số đầy đủ vẫn vào sổ kho và cảnh báo cho Quản lý.
- **Cân trước khi nấu**: chép số sổ và cân thật ra màn giống hệt nhau. Lệch nhỏ không bắt ghi lý do (vẫn vào sổ, `needsReview`); lệch lớn thì hỏi lại trung tính và bắt ghi lý do.
- Mã lấy từ POS được thay chữ ở `tools/noi_kho/che_so_kho.js` (dùng chung cho `trich_kho.js` và `dung_v35.js`). POS gốc đổi chữ thì script dừng và báo chỗ không khớp.
- **Đếm tiền**: khớp hoặc hết 2 lần thì khoá. Mọi đường quay lại (chấm bước 1, nút lui ở Bàn giao) đều hỏi mã quản lý; lần đếm đó ghi `attempts[].managerUnlocked`, các lần trước giữ nguyên. Có bill / chi tiền mặt mới sau khi chốt thì đếm lại không cần mã. Đóng ngày chỉ ghi «Đã ghi nhận lệch».
- **PIN**: `kyNv` / `N.xinKy` — đúng một người trong ca thì khỏi nhập, từ hai người luôn hỏi; đang kết ca thì người giữ két ký. `hoiNv` luôn hỏi: mở ca, giao két, bàn giao, đóng ngày; chi phí, check-in / check-out và «Trách nhiệm của tôi» cũng vậy. Màn Kho hiện «Người thực hiện» + «Đổi người» (`__signer__`), ô PIN che số. Bỏ lô hết hạn khi không có bước PIN thì hỏi lại.
- **Người mở ca** (`nguoiMo` / `kyMo` / `chonNguoiMo` ở `noi_ca`, chủ dự án yêu cầu 24/12): từ hai người trong ca, «Bắt đầu ca» hỏi «Ai mở ca?», người được chọn nhập PIN một lần rồi ký mọi bước đầu ca: quỹ, đếm ly, kiểm kê, hạn dùng, việc đầu ca, màn Kho đi từ việc đầu ca (`N.nguoiKho`, vẫn có «Đổi người»). Đổi được người cho tới khi ghi phiếu mở ca. Mở lại app thì lấy theo `daily_openings.staffEmployeeId`. Người đó đã check-out mà việc còn dở → «Ai làm tiếp việc đầu ca?», cũng một lần. Giao két, check-out, kết ca, chi phí giữ luật cũ. Kiểm: `tools/noi_kho/ban_mau/e2e_ban_mau_mo_ca.js`, `e2e_noi_ca.js`.
- **Hàng quá hạn lúc check-out** (`hanAi` / `kyRa`): người vừa nhập PIN để check-out ký luôn mọi món; giao két rồi check-out thì là người giao két. «Bỏ đi» hỏi lại một câu. Kiểm: `e2e_noi_han.js`.
- **Việc đầu / cuối ca**: đánh dấu xong hoặc bỏ qua (có lý do) rồi «Ký N việc»; chưa ký thì chưa ghi, chưa mở bán.
- Kiểm: `tools/noi_kho/e2e_noi_mu.js`.

## Mở quầy và lịch sử nhẹ hơn (24/12, chủ dự án duyệt)

- Trang bán không nghe `stock_containers`: bán hàng không dùng tới, mà bảng này giữ cả tem đã hết nên dài thêm mãi. Đã bỏ `NoiKho.du.cartons`, `NoiKho.maDangMo` (không nơi nào gọi); `huyMa` đọc thẳng đúng mã.
- Màn Kho chỉ nghe tem `sealed`, `open`, `lost`, `discard_pending`. Quét mã đã hết vẫn nhận ra vì engine tự đọc mã đó.
- `noi_don` chỉ vẽ Lịch sử / Chi tiết đơn khi màn đó đang mở; dữ liệu và khớp topping vẫn cập nhật khi ẩn.
- Đo trên trình duyệt giả lập máy chậm 6 lần, 3.000 tem đã hết: mở quầy 3,8 → 1,2 giây. Không có tem cũ: khoảng 1 giây, không đổi.
- Khi nối dữ liệu thật: bật lưu tạm Firestore như `posgieo.html` (`enablePersistence`), bản giả lập chưa bật.

Kiểm: `tools/noi_kho/e2e_noi_kho.js`.

## Nhắc nấu, Lệch tem, lô thiếu hạn (24/12, review ed9cfd4)

- **Nhắc nấu**: POS gốc trả «không gợi ý» khi cần hơn 10 mẻ. `chonSoMe` lấy mức cao nhất cho phép, sau đó vẫn chặn theo lượng bán kịp trong hạn. Áp cho cả bộ dự báo lẫn công thức cũ.
- **Lệch tem** (Quản lý): việc = dòng `open` hoặc chưa ghi trạng thái; tổng = số lệch trừ `absorbedQty`. Nút «Đã kiểm» chỉ có ở dòng nhờ kiểm lại (số lệch bằng 0); dòng có số lệch không cho đóng tay vì tem mở sau còn gánh.
- **Lô thiếu hạn**: lúc đóng ngày engine xét mọi lô `active` hạn theo giờ còn hàng, kể cả món không bán hôm đó. Lô đã hết thì bỏ qua.
- **Hạn dùng đầu ca** đã thử trọn (`tools/noi_kho/e2e_noi_han.js`): mã nguyên liệu đang mở và lô bán thành phẩm hết hạn → «Còn dùng được» thêm 24 giờ, ghi người xác nhận, mở hộp dán tem (dưới); loại cuối ngày chỉ có «Bỏ đi»; chưa kiểm xong thì chưa bán.
- **Check-out** (`hoiHanRa` ở `noi_ca`, như `expiryAskOnCheckOut` của POS gốc): chỉ hỏi hàng ĐÃ quá hạn. Áp cho check-out thường (sau câu hỏi dùng bù), giao két rồi check-out (két sang tay trước, rồi mới hỏi) và người cuối bấm «Đối soát tiền mặt». Xử lý xong tự làm tiếp; «Quay lại» = chưa check-out; không đọc được dữ liệu thì không chặn. «Bỏ đi» làm ngay tại chỗ (`N.boHan`, dùng chung cho đầu ca, check-out và chuông): lô bán thành phẩm thì huỷ, mã nguyên liệu thì báo hết với lý do «Hết hạn», phần còn trên sổ thành hao hụt — khác POS gốc (POS gốc bắt sang màn báo hết tìm lại mã).
- **Dán tem gia hạn** (`noi_han.v1.js`, `N.temHan`): gia hạn ghi ngay với `dan:false` trên phần tử cuối của `expiryExtensions`, không tự in. Hộp `#o-dan` cho xem tem, «Đã dán tem» chỉ sáng sau khi in được, ghi `dan:true, danLuc, danBoi`. «Để dán sau» hoặc đóng app giữa chừng → mục «Tem gia hạn · còn N chưa dán» ở Kho ▸ Tem kho (cả nguyên liệu lẫn bán thành phẩm, cộng vào số đỏ ô Tem kho). Bản ghi cũ không có `dan` coi như đã dán. Áp cho kiểm hạn đầu ca, trước check-out và chuông.
- **In lại tem gia hạn**: Kho ▸ Tem kho ▸ «Tem gia hạn» liệt kê mã đang mở đã gia hạn (`noi_kho_man`), in lại không đổi hạn. Bán thành phẩm in lại ở màn Chế biến như cũ. 
- **Dùng bù khi giao két rồi check-out** (`hoiBu` trong `giaoXong`): két sang tay trước, rồi hỏi người giao «đã dùng gì thay», rồi hàng quá hạn, rồi tự check-out. «Để sau» = còn trong ca, bấm Check-out thì hỏi lại. Lúc kết ca câu trả lời được điền sẵn.

## Tính riêng: topping bổ sung, ly tặng (24/12)
- **Thêm topping sau bill** áp cho cả đơn tính riêng (POS gốc: «chưa hỗ trợ»). Vẫn ghi vào `addons` + dòng món; `splitGroups` giữ nguyên tiền gốc — đúng cách kết ca, `manage` và Quản lý đang đọc. Mỗi ly trong `splitGroups[].items` có thêm `seq` = số ly trên tem để biết topping thuộc nhóm nào.
- **Ly 0đ không phải một lần thu**: không vào danh sách tách bill, không có trong `splitGroups`; trên bill nằm ở khối «Ly tặng». «Tách bill» cần từ hai ly phải trả tiền. Đơn 0đ không mở chuyển khoản.
- **Chọn ly tặng** (`moQua`): chỉ hiện món chọn được, không còn dòng mờ «Vượt trần…».
- Kiểm: `tools/noi_kho/ban_mau/e2e_ban_mau_gop_y.js`.

## Món cân được thì bắt buộc cân (24/12, chủ dự án yêu cầu)
- **Cân được** = món đã gắn dụng cụ (`vesselIds`) hoặc bì gốc, và đơn vị quy được ra gam: `NoiKho.canDuoc({itemId|prepId})` (gọi `await NoiKho.napCan()` trước khi vẽ màn; đọc hỏng thì báo lỗi, không lùi về gõ tay). Món đó CHỈ có nút to «Cân trừ bì»; chưa gắn dụng cụ mới có ô gõ. Như POS đang chạy ở bước giao ca, nay áp cho mọi màn: kiểm kê đầu / cuối ca, đếm bán thành phẩm, cân nhóm dễ nhầm, «Chưa hết — cân lại», cân lại việc được giao, nấu xong, huỷ lô, huỷ món không tem theo gam, kiểm kê Kho. Đã bỏ «Nhập tay, không cân» trong thẻ cân.
- **Nhiều phần, nhiều vật đựng**: «+ Cân phần khác» cộng phần vừa cân rồi quay về chọn vật đựng (không giữ khay cũ, tránh trừ nhầm bì). Danh sách từng phần (vật, bì, số trên cân) lưu vào `weighings` / `batchWeighings`.
- **Gói chưa mở** không cân: món đếm theo tổng có thêm ô «Số gói chưa mở» (× quy cách). Phải đủ cả hai số mới tính là đã đếm (không còn gói thì ghi 0). Hết phần đang mở thì bấm «Đã hết» / «Không có phần đang mở».
- Vẫn gõ số: món đếm cái, nhận hàng, bán thành phẩm đơn vị ml, sửa sản lượng (có mã quản lý).
- Hàm dùng chung: `khungCan`, `dongSo`, `noiSo`, `lanCan` (`noi_can.v1.js`); phần Kho sửa trong `tools/noi_kho/che_so_kho.js`. Kiểm: `tools/noi_kho/ban_mau/e2e_ban_mau_can.js`, `tools/noi_kho/e2e_noi_can.js`.

**Góc bo** (chủ dự án góp ý 24/12): nút và ô một hàng = viên thuốc 999px, thẻ / khối chứa = 26px, hộp nổi = 36px. Phần Kho ghi đè trong `che_so_kho.js` (`khung`), phần quầy ở `gop_y_24_12.js`.

## Báo cáo trải nghiệm từ góc nhân viên (25/12, chủ dự án duyệt nhóm 1 + 2)
- **Ngày chưa đóng** (`napTreo` / `theTreo` ở `noi_ca`): màn Ca nhắc các ngày trong 7 ngày gần nhất có mở ca mà chưa `closed`. Chỉ nhắc, không chặn; lỗi mạng thì bỏ qua.
- **Hộp «Đã ghi»** (`N.daGhi(tiêu đề, [[tên, giá trị]])` ở `noi_bao`): ghi chi phí và mọi loại hao hụt xong thì nói rõ đã ghi gì, đứng yên tới khi bấm «Xong».
- **Thiếu lý do**: `N.loiO(ô, chữ)` ghi chữ đỏ ngay dưới ô, gõ vào mới mất. Màn Kho có `thieuLyDo` làm y vậy.
- **Cân lại bán thành phẩm** và **số kiểm kê lệch xa**: lời nhắc nằm trên màn (`.ly-bao`), không nói số, không nói thừa hay thiếu.
- **Chi phí trùng**: cùng danh mục, cùng số tiền trong 30 phút (máy nào ghi cũng tính) → hỏi lại trước khi ghi.
- **Đơn chưa in được tem** (`theoDoiTem` ở `noi_in`): nhớ trên máy `tem_chua_in_gieogieo`, hiện «CHƯA IN N TEM» ở Lịch sử đơn và Chi tiết đơn, in lại đủ thì mất. Đóng app giữa lúc in cũng tính là chưa in.
- **Nhận bàn giao**: người nhận khác người đóng ngày. Hôm đó chỉ một người làm → tự nhận được. Có người khác đã làm nhưng không còn ở quán → nhập mã quản lý vào đúng ô PIN đó. Hai trường hợp sau ghi `selfReceived`, `selfReceivedReason` (`only_one_worked` / `manager_code`) và cảnh báo `alerts_gieogieo/handover_self_{ngày}` (loại `handover_self_received`); Quản lý mới hiện ở «Cần xử lý», `manage.html` tự hiện ở «Chờ xử lý · Gieo».
- **Gia hạn hạn dùng**: lần đầu nhân viên tự làm, từ lần hai cần mã quản lý (`source` có đuôi `_ql`). Thay luật 23/10 «không giới hạn số lần»; `posgieo.html` đang chạy chưa đổi.
- **Bán qua App** (chủ dự án chốt 25/12): bật / tắt và % phí sàn chỉ ở Quản lý, quầy không cấu hình; Gieo chưa bán qua sàn nào nên mặc định tắt, quầy không hiện nút.
- **Topping tặng hết lô** (`hetLo` ở `noi_menu`): công thức có bán thành phẩm không còn lô nào còn hạn và còn hàng → ghi «hết lô», xuống cuối, vẫn chọn được.
- **Lý do hao hụt**: danh sách mẫu của vỏ từng che danh sách Quản lý khai; đổ ly và huỷ theo mã từng lưu mã lý do thay vì chữ. Đã sửa cả hai.
- Giữ nguyên theo ý chủ dự án: đếm mù không báo thừa / thiếu, tự xác nhận chuyển khoản, mở két không hỏi PIN khi chỉ một người trong ca.
- Kiểm: `tools/noi_kho/ban_mau/e2e_ban_mau_bao_cao.js`.
