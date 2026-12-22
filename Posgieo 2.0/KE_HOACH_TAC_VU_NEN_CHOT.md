# Kế hoạch tác vụ nền Gieo 2.0 — bản chốt

Lập 22/12/2026, gộp từ [bản A](KE_HOACH_TAC_VU_NEN_[A].md) và [bản B](KE_HOACH_TAC_VU_NEN_B.md).

**Khi lệch nhau thì theo file này.** Bảng kiểm kê chi tiết không chép lại: tra bản A mục 2–3 (86 tác vụ, từng nhánh) và bản B mục 2–3 (ai ghi, ai đọc). Mã `A·T12` là tác vụ T12 của bản A, `B·T31` là của bản B. Hai bản đánh số khác nhau.

## 1. Tóm tắt

1. **Dựng mới, không chuyển đổi.** Quán cũ đã nghỉ. Không cần đêm đổi hệ, chạy song song hay chép lịch sử.
2. **Bán hàng ghi một lượt trên RT**: bill và trừ tem cùng thành công hoặc cùng không. Có một bước thử kỹ thuật trước, không đạt thì giữ cách trừ kho v22.
3. **Máy chủ chụp số theo ngày và tháng.** `manage` đủ số dù không ai mở app Quản lý Gieo.
4. **Giữ tên nhánh cũ.** Chỉ thêm một gốc RT mới (`ton`).
5. **Giữ nguyên:** chuyển khoản ngân hàng, điểm và tem khách, hồ sơ nhân viên, mọi nhánh dùng chung.
6. **Làm ngay:** deploy bản chặn Sổ doanh thu ghi đè 0đ, trước khi dọn bất kỳ dữ liệu cũ nào.

## 2. Chỗ hai bản khác nhau và cách chốt

| # | Việc | Bản A | Bản B | Chốt | Lý do |
|---|---|---|---|---|---|
| 1 | Cách đổi hệ | Đổi đầu tháng, có đường quay về hệ cũ | Quán đã nghỉ, mở lúc nào cũng được | **B** | Bạn đã xác nhận quán nghỉ |
| 2 | Điểm, tem khách | Sổ mới `quyen_loi_gieogieo`, bắt đầu từ 0 | Giữ nguyên `customers` | **B** | Bạn chốt giữ tem |
| 3 | Trừ kho khi bán | Chuyển sang máy chủ, vẫn ghi sổ Firestore từng dòng | Trừ tem trong cùng lượt ghi bill | **B, có điều kiện** | Gọn và chắc hơn. Xem mục 4 |
| 4 | Dòng bill gọn `bill_gon` | Không có | Thêm gốc RT mới | **Không làm** | Một bill khoảng 1 KB, 100 bill là 100 KB/ngày. Tiết kiệm không đáng, lại tạo nguồn thứ hai cho `manage` |
| 5 | Gói danh mục `chup/*` | Không có | Làm cùng POS 2.0 | **Để sau** | Một quán tải danh mục vẫn nằm xa hạn miễn phí. Làm khi đo vượt ngưỡng hoặc mở quán thứ hai |
| 6 | Phiên vận hành, mọi lượt ghi qua máy chủ | Có | Không | **Không làm** | Nặng, và bán hàng sẽ phụ thuộc máy chủ. Dữ liệu cũ đã dọn nên không cần dấu phiên |
| 7 | Bảng lương | Nhánh mới `payroll_months` | Giữ `payroll_month_adjustments` | **B** | Giữ nhánh cũ. Bản lương đã duyệt lưu trong phiên bản chốt tháng |
| 8 | Thiếu lịch làm việc | Chờ chủ xác minh | Tạm tính theo check-in, có nhãn, chốt tháng phải bổ sung | **B** | Bạn đã chọn |
| 9 | Phân công, đơn giá Gieo | Nhánh con mới dưới `employees` | Sửa tại chỗ | **B** | `payTerms` đã nằm trên từng ca |
| 10 | Việc sau bill (in, tích tem, mở két) | Ghi kết quả từng việc, không tự in lại khi chưa rõ | Giữ một khoá chung | **A** | Một việc lỗi không được kéo theo việc khác |
| 11 | Chốt tháng | Bốn quyền riêng: đóng ngày, nhận tiền, duyệt lương, chốt | Phiên bản và phần chênh sau chốt | **Cả hai** | Khớp `QUYET_DINH_QUANLY.md` |

## 3. Đã kiểm lại trong mã

| Phát hiện | Bằng chứng | Phải làm |
|---|---|---|
| **Gieo 2.0 không bán đồ ăn** (chủ dự án chốt 22/12) | POS cũ còn đọc `food_gieogieo` (`posgieo.html` `initMenu`, `pos_cart.v2.js` `renderMenu`) | Đúng như hai bản đề xuất: bỏ. POS 2.0, Quản lý Gieo 2.0 và vỏ POS không còn chỗ nào cho đồ ăn |
| Luật RT đang cho đăng nhập là ghi mọi nơi | `giao_file/dot_16-12_music33/rules_rtdb_DAY_DU_dan_thay.json`, gốc `.write: auth != null` | Muốn từ chối lượt ghi phải dùng `.validate`. `.write` ở nhánh con không chặn được |
| Cảnh báo tồn thấp đọc `inventory_items.currentStock` | `gieo_automation.v3.js` hàm `relevant` | Chuyển tồn sang `ton` thì phải sửa chỗ này |
| Máy chủ nghe nhầm lịch giá ở quán thứ hai | `functions/automation/index.js` nghe `price_history_gieogieo__gg02`, còn `data_access.v9.js` coi `price_history` là chung | Sửa trước khi thêm gg02 vào `stores.json`, rà cả danh mục chung khác |
| POS và Quản lý nạp hai bản Engine 2 | `posgieo.html` nạp `unit_engine2_store_v5.js`, `quanlygieo.html` nạp `v1` | Hệ mới chỉ một bản |
| Tính bù lãi lỗ lấy mốc giờ sau khi tính | `manage.html` `plFillMissing` | Lấy mốc trước khi đọc nguồn |
| Thiếu lịch thì tính 0 giờ | `lai_lo.v7.js` `shiftPaidHours`, chế độ `lenient` | Đổi thành giờ check-in |
| `employees_gieogieo` dùng chung với The cafe 33 và XOFA | `pos.html`, `cham_cong.v4.js`, `manage.html` | Không dọn, không đổi cấu trúc |
| Bản chặn ghi đè 0đ đã có | `tests/so_doanh_thu.test.js` đạt hết, gói khớp `ban_deploy/giangsinh` | Deploy gói `giao_file/dot_22-12_chan_ghi_0d/` |

## 4. Lõi ghi khi bán

### 4.1. Một lượt ghi

```
tem = bản active_units POS đang nghe sẵn
chia lượng cần trừ theo FIFO (B3); thiếu thì dồn nợ vào tem mở gần nhất (B4)
lưu bill vào hộp chờ trên máy (localStorage)          ← thêm so với bản B
RT.update một lượt:
   orders_gieogieo/{năm}/{tháng}/{ngày}/{mã}  = bill + truKho {nguyên liệu: {tem, lượng}}
   active_units/{món}/{tem}/unitBase          = increment(−lượng)
máy chủ nhận xong thì xoá khỏi hộp chờ
```

- **Hộp chờ là bắt buộc.** RT trên trình duyệt không giữ lượt ghi chờ khi app bị tắt.
- **Khoá bill cố định.** Gửi lại không tạo bill thứ hai, không trừ hai lần.
- **Huỷ là đánh dấu, không xoá bill.** Xoá rồi thì một lượt gửi lại cũ sẽ dựng bill lên lần nữa.
- Mỗi bill phải có ngày bán, trạng thái, lần sửa. Đơn thiếu ngày không được tự coi là hôm nay.

### 4.2. Bước thử trước khi viết lõi

Chạy trên bộ giả lập Firebase thật. Đạt cả năm mới làm tiếp:

1. Lượt ghi nhiều nhánh có `increment` bị từ chối trọn vẹn khi mã bill đã có.
2. Bị từ chối trọn vẹn khi một tem vừa đóng.
3. Hai máy bán cùng nguyên liệu cùng lúc, tồn đúng.
4. Tắt app lúc mất mạng rồi mở lại: đúng một bill, trừ đúng một lần.
5. Bill 30 nguyên liệu vẫn gửi nhanh trên mạng yếu.

Không đạt thì giữ cách trừ kho của `unit_engine.v22.js`, các phần khác của kế hoạch không đổi.

**Đã thử 22/12: đạt, nhưng 4.1 phải sửa ba chỗ** (hộp chờ IndexedDB thay `localStorage`; luật chặn trừ âm không khai nợ; dấu gửi riêng cho từng bill). Xem [kết quả](KET_QUA_BUOC_THU_LOI_GHI.md).

### 4.3. Phần phải nối lại theo (cả hai bản chưa liệt kê đủ)

Mọi nơi đang đọc dòng bán trong `stock_transactions`, `currentStock` hoặc `order_stock_traces`:

- giá vốn trong lãi lỗ;
- gợi ý đặt hàng 28 ngày và gợi ý số mẻ;
- quy trách nhiệm khi cân lệch, rà bill bán chen lúc kiểm đếm;
- cảnh báo tồn thấp của hàm tự động;
- ghi bù «chỉ ghi dấu»;
- Engine 2.

Lập danh sách này bằng cách dò mã trước khi viết `unit_engine.v23.js`.

### 4.4. Về chi phí

Bản B đo trên Firebase giả: một bill 8 nguyên liệu và 2 bán thành phẩm tốn 74 lượt đọc, 39 lượt ghi Firestore. Mình chưa đo lại. Với 100 bill/ngày là khoảng 7.400 đọc và 3.900 ghi. Theo giá công khai, số đó chỉ cỡ **0,01 USD một ngày cho một quán** (chưa tra được giá đúng vùng Singapore).

Vậy lý do đáng làm là: bill và kho không còn lệch nhau giữa chừng, bỏ được bốn cơ chế vá, và hạn miễn phí 20.000 lượt ghi/ngày là chung cho ba thương hiệu khi mở thêm quán. Tiền tiết kiệm không phải lý do chính.

## 5. Tác vụ nền của hệ mới

### 5.1. Chạy trên máy chủ

| Mã | Việc | Kích hoạt | Ghi | Nguồn |
|---|---|---|---|---|
| **M01** | Chụp số ngày và tháng (codebase riêng `gieo-songay`) | Đóng ngày; 30 phút một lần khi có dấu đổi; 00:20; nút «Tính lại» | `pl_days/{ngày}`, `pl_book/{yyyy-mm}` | B·M01, A·T83 |
| **M02** | Kiểm đủ và tự so kho hằng đêm | 04:40 | `alerts`. Chỉ báo, không tự sửa | B·M02 |
| **M03** | Chuẩn bị, chốt, mở lại tháng | Chủ bấm ở `manage` | `book_closings/{tháng}` và `phien_ban/{n}` | B·M03, A·T84 |
| — | Sổ doanh thu | Xác nhận thực nhận lần đầu, ghi bù | Sheets, `so_doanh_thu_ghi` | B·T07 |
| — | Duyệt máy | Như hiện nay | `may_duoc_duyet` | B·T08 |
| — | Xác nhận tiền vào | Cloud Run ngoài repo, giữ nguyên | `bank_confirmations` | mục 5.4 |
| — | Tự động và Engine 2 | Gỡ lúc quán nghỉ, bật lại ở đợt 7 | — | A·T67–82 |

**Quy tắc của M01:** lấy mốc giờ trước khi đọc; đọc lỗi thì báo thiếu chứ không ghi 0; số không đổi thì không ghi; sửa cấu hình chung thì đánh dấu lại từ ngày hiệu lực; sau khi chốt chỉ ghi phần chênh.

### 5.2. Chạy trên POS

- **Giữ:** khoá bán theo ngày và ca, tích tem và gửi lại, đóng ca bỏ quên (chỉ báo, không đoán giờ ra), chuông tem hết và sắp hết hạn, gợi ý số mẻ (đọc từ ảnh ngày), in và nối lại máy in, quy trách nhiệm, tự báo quản lý.
- **Sửa:** ghi bill (mục 4); việc sau bill ghi kết quả riêng từng việc; phí kênh lấy từ máy chủ có ngày hiệu lực; tiền bill bổ sung suy từ chính bill; nhận hàng gửi lại không nhân đôi (đặt 4, nhận 2 rồi 2 vẫn là 4).
- **Bỏ:** chuyển bill cũ sang lưu trữ, chạy nốt trừ kho dở, phục hồi trừ trùng, chụp số mục tiêu nhân viên, hồ sơ thói quen ghi vào `customers`, đệm cả danh sách khách.

### 5.3. Chạy trên `manage` và Quản lý Gieo

- `manage` **không còn ghi số**: bỏ tính bù, bỏ ghi theo từng bill, bỏ tự bù sổ gộp lúc đọc. Lãi hôm nay vẫn tính để hiện, không ghi.
- `manage` nghe thẳng bill của ngày, gỡ nghe khi đổi phạm vi hoặc màn bị ẩn lâu.
- Thêm: lịch, công, chi, tài sản, mục tiêu của Gieo; thẻ thiếu lịch; tổng kết tháng; cảnh báo khi ảnh ngày cũ quá 90 phút trong giờ mở cửa.
- Quản lý Gieo: bỏ theo dõi hôm nay, bộ đệm doanh số, lưu tóm tắt lãi khi mở màn, dọn tay, dựng hồ sơ khách.
- Bộ đệm trong trình duyệt phải đổi tên khoá, vì dọn máy chủ không xoá được nó.

### 5.4. Chuyển khoản, giữ y nguyên

Tài khoản Cake hiện tại, mã `GG…` (quán khác chèn số quán), nội dung `TTHD <mã>`, nút `bank_confirmations/{mã}`, POS nghe rồi xoá đúng nút đã dùng, xác nhận tay bằng PIN có ghi tên vào bill. Luồng đầy đủ: bản B mục 2.8.

Ba giới hạn có sẵn, không sửa: POS không so số tiền nhận với tiền bill; hai máy cùng quán tạo mã cùng một giây sẽ trùng; xác nhận bị xoá không đợi bill lưu xong. Khi nghi ngờ thì tra sao kê, không thu khách lần hai.

Vỏ `posgieo` v21 đã có bước xác nhận tay bằng PIN, cho cả tách bill.

## 6. Nhánh dữ liệu

| Xử lý | Nhánh (đuôi `_gieogieo`) |
|---|---|
| **Giữ tên và cấu trúc**, dọn rồi khai mới | ca, lịch, mở và đóng ngày, đoạn ca, chi phí, tài sản, cảnh báo, công thức, giá, bao bì, tem, lô, sổ kho (nhận, đổ, đếm, điều chỉnh, nấu), đơn đặt, phiếu nhận, vụ và việc, cấu hình, nhật ký mở két `cash_drawer_logs` |
| **Đổi cấu trúc** | `orders` và `billCounters` thêm `{năm}`; `pl_days` thành ảnh ngày; `pl_book` chia theo tháng; `book_closings` thêm trạng thái và phiên bản; phí kênh vào `config_history` |
| **Thêm** | RT `ton` (lượng tem còn nguyên). Đăng ký trong `GieoData.REG` |
| **Bỏ** | `cashfund`, `food`, `food_menu` (không bán đồ ăn), `orders_archive`, `daily_sales_cache`, `ledger_day_summaries`, `order_stock_traces`, `dup_recovery`, `order_cancel_marks`, `customer_ac_cache`, `staff_target_days`, `assist_profile_effects`, `daily_ops`, `staff_notes`, `note_reasons`, `prep_forecasts`, `employee_stock_deductions`, `menu` (bán tại quán) |
| **Dùng chung, không đụng** | `customers`, `customer_adjust_logs`, `employees`, `rewards`, `rewards_mirror`, `bank_confirmations`, `kiosk_config`, `may_duoc_duyet`, `cau_hinh_bao_mat`, `gau_noel_2026*`, `so_doanh_thu_ghi`, tài khoản đăng nhập, mọi nhánh của TC33 và XOFA |

`order_stock_traces`, `dup_recovery`, `order_cancel_marks` chỉ bỏ khi lõi mới đạt bước thử ở 4.2.

## 7. Mở hệ mới

**Dọn hệ cũ, một lần, theo đúng thứ tự:**

1. Deploy bản chặn ghi đè 0đ.
2. Xác nhận hết tiền các ngày cũ, ghi đủ Sổ doanh thu Gieo tới ngày bán cuối.
3. Lấy về luật Firestore, luật RT đang chạy và mã của dịch vụ ngân hàng.
4. Sao lưu FS, RT, ảnh. Mở thử bản sao lưu.
5. Gỡ `gieo-automation`, để việc dọn không gọi hàm hàng loạt.
6. Dọn bằng script chỉ nhận tên trong danh sách cho phép, từ chối mọi tên dùng chung, chạy thử trước, xoá cả tập con. Đếm nhánh dùng chung trước và sau.
7. Xoá dữ liệu trang trên mọi máy POS cũ.
8. Bật `.validate` để đường bill không có năm bị từ chối.

TC33 và XOFA vẫn đang bán, nên bước 5, 6, 8 làm ngoài giờ cao điểm và kiểm hai quán ngay sau đó.

**Dựng dữ liệu mới:** điểm bán, phân công, nguyên liệu, mẻ, món, định mức, giá, bao bì, quy trình ca. Đếm và cân hàng thật, nhập tồn đầu để sinh tem. Tồn đầu **không tính là chi mua mới**. Đặt ngày bắt đầu bán.

**Thử trước khi mở bán:**

1. Chuyển khoản thật 1.000–2.000đ: tự nhận, bill có mã ngân hàng, nút xác nhận đã xoá.
2. Xác nhận tay bằng PIN: bill ghi đúng tên. Tính riêng: một phần tiền mặt, một phần chuyển khoản.
3. TC33 bán một bill chuyển khoản vẫn tự nhận; XOFA tích tem, đổi ly đúng.
4. Rút mạng lúc bấm xác nhận rồi bấm lại: một bill, trừ kho một lần.
5. Đóng ngày, không mở Quản lý Gieo: `manage` có đủ lãi lỗ.
6. Ca không có lịch: hiện công tạm và thẻ báo; thêm lịch thì thẻ mất.
7. Đếm lượt đọc, ghi cả ngày: dưới 1.500 đọc và 400 ghi Firestore mỗi quán. Nếu bước thử 4.2 không đạt thì đặt lại ngưỡng.

**Khi hỏng:** không quay về hệ cũ. Lượt ghi lõi lỗi thì vẫn ghi bill, đánh dấu «chưa trừ» để trừ bù. M01 hỏng thì sửa hàm và tính lại từ nguồn. Bản JS lỗi thì trỏ về bản trước. Đã thu tiền thật thì không khôi phục đè dữ liệu.

## 8. Các đợt làm

| Đợt | Việc | Điều kiện qua đợt |
|---|---|---|
| **0 · Khoá an toàn** | Mục 7 bước 1–5 | Sổ đủ ngày, có bản sao lưu mở được |
| **1 · Lõi ghi** | Bước thử 4.2, danh sách 4.3, `unit_engine.v23.js`, `data_access.v10.js`, luật RT | Đạt bước thử và toàn bộ B1–B16 |
| **2 · Số ngày, tháng** | `functions/songay`, `lai_lo.v8.js` thành file gốc (không còn sinh từ Quản lý Gieo), M02, công tạm tính | Tính lại tháng cũ từ bản sao lưu, khớp hoặc giải thích được. Thử bill muộn, sửa giữa lúc tính, hàm nghỉ 3 ngày |
| **3 · POS 2.0** | Vỏ bổ sung phần còn thiếu (xem README, mục v21), rồi nối ruột | Mục «Thử trước khi mở bán» 1–4 đạt ở vùng thử |
| **4 · `manage`** | Đường dẫn mới, lịch, chi, tài sản, mục tiêu, tổng kết tháng (duyệt mẫu `mau_manage_gieo_lich_thangket_v1.html` trước), M03 | Kết tháng không cần mở Quản lý Gieo. Số TC33, XOFA không đổi |
| **5 · Quản lý Gieo 2.0** | Nối vỏ v6 | Đặt, nhận, sửa phiếu, kiểm kê đúng tồn |
| **6 · Mở bán** | Mục 7 bước 6–8, dựng dữ liệu, thử | Đạt cả 7 mục thử |
| **7 · Tự động** | Sửa lỗi lịch giá, gộp bản Engine 2, bật đối chiếu rồi chạy thật | 14 ngày sạch; Engine 2 cần ít nhất 28 ngày sổ |

**Rủi ro, từ nặng tới nhẹ:** đứt chuyển khoản tự nhận (của Gieo hoặc TC33) → dọn nhầm nhánh dùng chung → lõi trừ kho mới sai ở ca hiếm → sổ thuế bị ghi 0đ (đã có bản chặn, phải deploy) → công tạm bị hiểu là công thật → sửa `manage` làm lệch số hai quán kia → máy cũ còn ghi được vào Firestore.

## 9. Bảy câu đã chốt (22/12, chủ dự án trả lời)

| # | Việc | Đã chốt |
|---|---|---|
| 1 | Lõi ghi mới ở mục 4 | Làm, bước thử 4.2 chặn trước |
| 2 | «Quỹ & két» | Chỉ mở két và nhật ký mở két (`cash_drawer_logs`). Bỏ `cashfund` |
| 3 | `gieo-automation` | Gỡ lúc quán nghỉ, bật lại ở đợt 7 |
| 4 | Mã quán mở lại | Vẫn `gg01`, giữ tên nhánh và mã chuyển khoản |
| 5 | POS gợi ý khách | Từ **5 số đầu**, tra khi gõ, không tải cả danh sách. Không tìm được theo số đuôi |
| 6 | Gấu Noel | Không đưa vào POS 2.0 |
| 7 | Báo khi máy chủ ngừng | Chỉ báo trong `manage` (mở mỗi ngày), không làm kênh ngoài |

## 10. Chưa kiểm chứng

- Luật Firestore đang chạy: repo không có. Luật RT chỉ có bản kèm gói 16/12, chưa rõ đã dán.
- Lượt ghi RT nhiều nhánh có `increment` kết hợp `.validate`: chưa thử.
- Mã và cách ghi của dịch vụ ngân hàng ngoài repo.
- Các hàm đang thật sự có trên máy chủ, máy còn cài bản cũ.
- Số lượt đọc ghi, cỡ bill, cỡ ảnh ngày: số của bản B, đo trên dữ liệu giả.
- Phần «ai ghi, ai đọc» của hai bản lập bằng dò tên, tên ghép lúc chạy có thể sót.
