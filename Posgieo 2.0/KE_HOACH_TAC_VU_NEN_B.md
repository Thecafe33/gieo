# Kế hoạch tác vụ nền Gieo 2.0 — bản [B]

Lập 22/12/2026, đối chiếu nhánh `Phan-tach-unit-engine` tại `c24d04b`. **Bản 2**, viết lại cùng ngày theo 9 câu trả lời của chủ dự án (mục 7).

**Quy ước.** «RT» = Realtime Database, «FS» = Firestore. Tên ngắn trong bảng có đuôi `_gieogieo`; quán khác gg01 thêm `__ggNN`. ⚡ = nhánh có hàm máy chủ nghe theo thay đổi. **[Đã thử]**, **[Đã đo]** = chạy trong phiên này trên Firebase giả, chưa phải máy chủ thật.

## 1. Tóm tắt

1. **Đây là hệ dựng mới, không phải chuyển hệ.** Quán cũ đã nghỉ. Không cần đêm đổi hệ, chạy song song hay chép lịch sử. Xong thì mở.
2. **Bán hàng không ghi Firestore để trừ kho nữa.** Bill, trừ tem và dòng tóm tắt đi trong một lượt ghi RT. Một bill 8 nguyên liệu + 2 bán thành phẩm hiện tốn 74 đọc + 39 ghi FS. [Đã đo] Bản mới là 0.
3. **Báo cáo chỉ đọc ảnh chụp.** Máy chủ chụp số theo ngày và theo tháng. Xem một năm cần 12 lượt đọc mỗi quán.
4. **Danh mục là một gói có mã phiên bản.** Máy chỉ tải lại khi gói đổi.
5. **Số ngày do máy chủ tính**, không cần ai mở app nào.
6. **Thiếu lịch làm việc thì tạm tính theo check-in**, đồng thời báo ở `manage` để quản lý bổ sung.
7. **Ngân hàng, tem khách, hồ sơ nhân viên giữ nguyên**, vì dùng chung với TC33 và XOFA đang chạy.
8. **Đã làm xong một việc:** chặn Sổ doanh thu bị ghi đè thành 0đ. Chờ deploy.

**Tìm câu trả lời cho 8 câu hỏi:** (1)(2) mục 2.1–2.3 · (3) mục 3 · (4) mục 4 · (5) mục 3.4 · (6) mục 3.5 · (7) mục 2.4 · (8) mục 2.6 và 2.7.

## 2. Bảng tác vụ nền

### 2.1. Máy chủ và dịch vụ ngoài

| Mã | Tên | Chạy ở đâu | Kích hoạt | Đọc | Ghi | File / hàm | Giữ, sửa, thay, bỏ | Lý do |
|---|---|---|---|---|---|---|---|---|
| T01 | Nhịp gác cổng | Cloud Function | Lịch 15 phút | `duty_digests/_fleet` | `_fleet`, dấu còn sống | `functions/automation/index.js` `gieoAutomationClock`; `clock.js` `run` | **Giữ** | Đã tối ưu: quán không có tín hiệu thì không bị đọc. |
| T02 | Nhận sự kiện 13 loại nguồn | Cloud Function | Ghi vào `alerts`, `duty_cases`, `stock_transactions`, `prep_transactions`, `stock_containers`, `prep_batches`, `inventory_items`, `stock_counts`, `purchase_orders`, `expenses`, `daily_openings`, `daily_closings`, `duty_tasks` | Bản ghi nguồn, `_automation_config` | `_automation/jobs`, `_automation/errors` | `index.js` vòng `A.kinds`; `queue.js` `enqueue` | **Giữ** | Bán hàng không còn ghi sổ từng dòng ở FS nên hàm chỉ chạy khi có việc thật (nhận hàng, đổ bỏ, đếm, chi, ca). Xem 2.6. |
| T03 | Chạy hàng đợi tự động | Cloud Function | Ghi vào `_automation/jobs/{id}` và nhịp T01 | jobs, nguồn | `_automation/cases`, `history`, `sources`, `days`, `dependents` | `queue.js` `drain`, `retryDue`; `worker.js` `processSource` | **Giữ** | Có thuê việc 2 phút, có dấu vân tay chống ghi lặp. |
| T04 | Khởi tạo và tổng hợp ngày tự động | Trong T01 | `_automation_config.enabled` | Nguồn từ `startDate`; dòng WASTE theo ngày | `_automation`, `_automation/days` | `worker.js` `tickStore`, `bootstrap`, `buildDay` | **Sửa nhẹ** | `startDate` không sớm hơn `ngayBatDau`. Tổng hợp ngày lấy từ ảnh ngày, không đọc lại sổ. |
| T05 | Nhận sự kiện Engine 2 | Cloud Function | Ghi vào `employee_shifts`, `price_history`, `_engine2`, `_engine2/requests`, `cases`, `measurements` | Nguồn, `_engine2` | `_engine2/requests`, `cases`, `decisions`, `operations`… | `index.js` `_engine2_*`; `engine2.js` `source` | **Giữ, tắt mặc định** | Kho mới chưa có dữ liệu học. Bật khi đủ điều kiện ở đợt 7. |
| T06 | Học hằng ngày và 4 lượt quét | Trong T01, một lần/ngày | Sang ngày mới | obs, cases, ca, tem mở | `_engine2/models`, `controls`, `tasks` | `engine2.js` `learn`; `unit_engine2_store_v5.js` `learnDay`, `sweepPrepReview`, `mixupSweep`, `sweepAlerts`, `sweepSubReviews` | **Giữ, tắt mặc định** | Như T05. |
| T07 | Ghi Sổ doanh thu Google Sheets | Cloud Function HTTP | `manage` gọi khi xác nhận thực nhận lần đầu hoặc ghi bù | Bill một ngày của ba quán | Sheets; `so_doanh_thu_ghi/{quán}_{ngày}` | `functions/sodoanhthu/index.js` `ghi`, `donGieo`, `ghiTab` | **Sửa phần Gieo** | **Đã làm 22/12:** không ghi đè số đang có thành 0đ khi chưa hỏi lại. Còn lại: đổi đường dẫn bill Gieo. |
| T08 | Duyệt máy | Cloud Function HTTP | Máy mới hoặc `manage` gọi | `may_duoc_duyet` | `may_duoc_duyet` | `functions/baomat/index.js` `gieoBaoMat` | **Giữ** | Dùng chung ba thương hiệu. |
| T09 | Xác nhận tiền vào | Cloud Run, ngoài repo | Mail báo có của ngân hàng | Gmail | RT `bank_confirmations/{mã}` | `processCakePayment`, mô tả ở `docs/KE_HOACH_DA_CUA_HANG.md` mục 4.1 | **Giữ nguyên** | Đã chốt. |

### 2.2. `manage.html` và `quanlygieo.html`

| Mã | Tên | Chạy ở đâu | Kích hoạt | Đọc | Ghi | File / hàm | Giữ, sửa, thay, bỏ | Lý do |
|---|---|---|---|---|---|---|---|---|
| T10 | Tính bù lãi lỗ ngày | manage | Mở Tổng quan hoặc Điểm hoà vốn | 28 bảng (bill, chi, công, giá, định mức…) | `pl_days`, `pl_book/days` | `manage.html` `plAutoFill`, `plFillMissing`; `lai_lo.v7.js` `tinh` | **Thay bằng M01** | Chỉ chạy khi có người mở, lùi tối đa 62 ngày. Có lỗi đua giờ, xem 2.4. |
| T11 | Lãi lỗ hôm nay theo từng bill | manage | Mỗi bill mới khi đang mở Tổng quan | Bill đang nghe, ngữ cảnh đã nạp | `pl_days`, `pl_book/days` | `bfStatsFlush`, `billLivePL`; `lai_lo.v7.js` `realtime` | **Sửa: chỉ hiển thị, bỏ ghi** | Mỗi bill đang tạo 2 lượt ghi FS trên từng máy mở Tổng quan. Bản mới nghe dòng bill gọn. |
| T12 | Tự bù sổ gộp lúc đọc | manage | Đọc khoảng ngày trước mốc `du` | `pl_book/days`, `pl_days` | `pl_book/days` | `readPlBook`, `readPlDays` | **Thay** | Đọc không được kéo theo ghi. M01 bảo đảm sổ đủ ngày. |
| T13 | Nghe bill trực tiếp | manage | Mở Tổng quan, kỳ có hôm nay | RT bill hôm nay từng quán | không | `watchBills`, `bfSync`; `bill_live.v1.js` `connect` | **Sửa** | Phần Gieo nghe `bill_gon` thay vì cả bill; mở chi tiết mới tải bill đủ. TC33, XOFA giữ. |
| T14 | Nghe trạng thái đóng ngày | manage | Mở Tổng quan; rà lại 60 giây | `daily_closings/{hôm nay}` | không | `gieoDaySync`, `watchGieoDayClosed` | **Giữ** | Đúng nhánh, đúng trường `status`. |
| T15 | Nghe sổ chốt tháng | manage | Mở Tổng kết tháng | `book_closings/{tháng}`, `book_closings_tc33xofa` | không | `watchClosings`, `closingRef`, `tkCard` | **Sửa phần Gieo** | Gieo cần trạng thái và phiên bản, không chỉ «có hay không có bản ghi». |
| T16 | Đánh dấu ngày bị đổi | manage | Duyệt chi, điền giờ ra, đóng bù ngày, đổi lương | bản ghi cũ | `pl_dirty/{quán}`, `pl_dirty/_all` | `reviewGieoExpense`, `closeGieoShift`, `forceCloseGieoDay`, `writeEmployee` | **Giữ, thêm nơi ghi** | Lịch, chi phí, tài sản, mục tiêu của Gieo chuyển sang manage đều phải ghi dấu. |
| T17 | Tự ghi Sổ doanh thu | manage | Xác nhận thực nhận lần đầu, ngày đã qua | `so_doanh_thu_ghi` | gọi T07 | `sdtTuGhi`, `sdtGhi`, `SDT_QUAN` | **Sửa** | Đọc danh sách quán từ `stores`, thêm cảnh báo «số đã đổi, cần ghi lại». |
| T18 | Bộ đệm trong trình duyệt | manage | Mỗi lần đọc | — | localStorage `mg_rev_cache_v4`, `mg_pl_cache_v1`, `mg_cash_cache_v3`, `lai_lo_hist_v1_*` | `revCacheSave`, `plCacheSave`, `cashCacheSave`; `lai_lo.v7.js` `_histColl` | **Sửa: đổi tên khoá** | Dọn máy chủ không xoá bộ đệm trong máy. Bảng giá cũ vẫn sống. [Đã thử] |
| T19 | Bộ đệm doanh số ngày | manage và quanlygieo | Tính ngày cũ hơn 3 ngày | bill | `daily_sales_cache/{ngày}` | `lai_lo.v7.js` `fetchSalesRange`, `writeCachedDay`; `quanlygieo.html` `invalidateSalesCache` | **Bỏ** | Bill thêm muộn vào ngày đã đệm thì tính lại vẫn ra số cũ. [Đã thử] Chỉ quanlygieo biết xoá đệm này. |
| T20 | Lưu tóm tắt lãi lỗ khi mở màn | quanlygieo | Mở Hôm nay, Sức khoẻ, Tổng kết | như T10 | `pl_days`, `pl_book/days` | `plLuuTomTat`, `plNgayTuSo`, `chainMonthSaveDays` | **Bỏ** | M01 thay. Phần tỉa sổ trên 800 ngày trong `plNgayTuSo` cũng mất theo, xem 3.4. |
| T21 | Chốt và mở lại tháng | quanlygieo | Người bấm, kèm tính lại cả tháng | như T10 | `book_closings/{tháng}`, `audit_logs` | `chotSoThang`, `moLaiThang` | **Thay bằng M03** | Đưa vào manage. Mở lại không được xoá mất bản đã chốt. |
| T22 | Dấu ngày đổi tự động | quanlygieo, POS | Kèm mọi lượt ghi qua lớp đường dẫn | bản ghi trước khi sửa | `pl_dirty` | `data_access.v9.js` `danhDau`, `ghiDau`, `plRef`, `plBatch` | **Sửa trong v10** | Hiểu đường dẫn bill có năm; thêm lịch làm việc vào `PL_DAU`. Hiện bảng này thiếu lịch, quanlygieo phải tự ghi dấu riêng. |
| T23 | Chép danh mục sang quán khác | quanlygieo | Mỗi lượt ghi nguyên liệu, bán thành phẩm | `stores` | `inventory_items__ggNN`, `prep_items__ggNN` | `data_access.v9.js` `catalogSync`, `ganDoc`, `ganBatch` | **Giữ, ghi xong thì chụp lại gói danh mục** | Lỗi chép phải hiện thành việc cần xử lý, không chỉ ghi console. |
| T24 | Nghe việc trong ngày | quanlygieo | Mở màn Hôm nay | `shift_workflows`, `daily_closings`, `employee_shifts`, bill | không | `_todayShiftInfoUnsubs`, `_bfRef` | **Bỏ** | Màn này không dựng lại; manage đã có. |
| T25 | Tự nối lại mạng, bộ đệm ngoại tuyến | quanlygieo | Quay lại tab sau 45 giây, có mạng lại | — | — | `qlAutoHeal`, `qlKickNetwork`, `enablePersistence` | **Giữ cách làm** | Đã chữa lỗi treo «Đang tải». |
| T26 | Dựng thống kê và hồ sơ khách | quanlygieo | Người bấm | bill nhiều ngày | RT `sales_assist_stats`, `customers.assist_profile` | `assistRebuildStats`, `assistRebuildProfiles` | **Bỏ phần hồ sơ khách** | Ghi đè vào `customers` dùng chung. |
| T27 | Dọn tay bill và xác nhận ngân hàng | quanlygieo | Người bấm | RT bill, `bank_confirmations` | lưu trữ, xoá mã ngân hàng | `ddArchiveDay`, `_ddDeleteKeys` | **Bỏ** | Không xoá nhánh dùng chung. |

### 2.3. POS Gieo

| Mã | Tên | Chạy ở đâu | Kích hoạt | Đọc | Ghi | File / hàm | Giữ, sửa, thay, bỏ | Lý do |
|---|---|---|---|---|---|---|---|---|
| T30 | Nghe xác nhận chuyển khoản | POS | Mở mã QR | RT `bank_confirmations/{mã}` | xoá đúng mã đó sau khi dùng | `pos_thanh_toan.v2.js` `openVietQRPopup`, `openSpBankQR`, `startBankListener`, `submitManualBankConfirm` | **Giữ nguyên** | Đã chốt. Luồng đầy đủ ở 2.8. |
| T31 | Ghi bill chống trùng | POS | Xác nhận thanh toán | RT bill theo khoá cố định | RT bill, `billCounters` | `confirmPay`, `finalizeSplitPay`; `posgieo.html` `getNextBillCode`, `_persistPendingCheckout` | **Thay cách ghi** | Bill, dòng gọn và trừ tem nằm trong một lượt ghi nguyên tử, khoá bill cố định. Bộ đếm thêm năm. |
| T32 | Giành quyền chạy việc sau bill | POS | Sau khi ghi bill | `checkout_side_effects/{bill}` | như trên | `_ueClaimCheckoutSideEffects`, `_ueMarkCheckoutSideEffectsDone` | **Giữ** | Chặn in, tích tem, mở két hai lần. |
| T33 | Trừ kho theo định mức | POS, chạy nền | Sau khi ghi bill | định mức, bao bì, tem mở | RT: cùng lượt ghi bill | `trackConsumptionPOS`, `applySalesConsumptionPOS`, `reportMissingRecipePOS`; `unit_engine.v22.js` | **Thay** | Cách cũ tốn 74 đọc + 39 ghi FS cho một bill 8 nguyên liệu + 2 bán thành phẩm. [Đã đo] Giữ B1–B16, xem 2.6. |
| T34 | Chạy nốt trừ kho dở | POS | Mở app, vào kết ca | `consumeJobs.main` trên bill | RT bill, sổ kho | `resumeMainConsumeJobsPOS` | **Thay** | Bill và trừ kho cùng thành công hoặc cùng không, nên hết trạng thái dở. Topping thêm đi cùng đường; hiện việc này lỗi thì không có chỗ chạy lại. |
| T35 | Tích tem và gửi lại | POS | Sau bill; 3 phút/lần | `customers`, `loyalty_bill_effects` | `customers`, `loyalty_bill_effects`, `loyalty_pending_retry`, `alerts` | `pos_customers.v1.js` `loyaltyAddStamps`, `loyaltyFlushPending` | **Giữ** | Có dấu theo bill nên chạy lại vô hại. |
| T36 | Nhật ký gợi ý và thói quen khách | POS | Sau bill | `customers` | `sales_assist_logs`, `customers.assist_profile`, `assist_profile_effects` | `pos_assist.v1.js` `assistFinalizeOrder`, `assistUpdateCustomerProfile` | **Giữ nhật ký, bỏ hồ sơ** | Dừng thêm dữ liệu vào `customers` dùng chung. |
| T37 | Chuyển bill cũ sang lưu trữ | POS | Mở app, một lần/ngày/máy | RT bill 3–60 ngày trước | `orders_gieogieo_archive`, xoá RT | `runArchiveIfNeeded` | **Bỏ** | Có năm trong đường dẫn thì không phải dời. Chỉ gói bill cũ khi RT gần đầy, xem 2.6. |
| T38 | Đóng ca bỏ quên | POS | Mở app 4 giây; mở màn Ca; đóng ngày | `employee_shifts`, `daily_closings` | `employee_shifts` | `pos_handover.v1.js` `closeStaleEmployeeShifts`, `autoCheckOutAllOnClose` | **Giữ, thêm M02** | Quán nghỉ một ngày thì không ai chạy. M02 chỉ báo việc, không tự đoán giờ ra. |
| T39 | Khoá bán theo ngày, theo ca | POS | Nghe tài liệu của ngày; rà 60 giây | `daily_closings`, `daily_openings` | không | `_watchDayClosedStatus`, `_watchShiftOpenedStatus` | **Giữ** | Mất mạng thì vẫn cho bán, đúng ý cũ. |
| T40 | Bộ đệm sống cấu hình | POS | Sau đăng nhập | `employees`, `employee_shifts`, `refill_rules`, `recipes`, `topping_recipes`, `packaging_*` | không | `_posLiveSubscribe`, `loadEmployeesCachePOS`, `loadRefillRulesCachePOS` | **Sửa** | Danh mục, định mức, bao bì lấy từ một gói ở RT. Nhân viên và ca vẫn nghe FS. |
| T41 | Cổng việc đầu ca, đồng hồ kết ca | POS | 3 phút; 30 giây khi đang kết ca | `shift_checklists`, `daily_openings` | `shift_workflows` | `_openingGateTick`; `pos_shift_closing.v2.js` `startShiftWorkflowPOS` | **Giữ cổng, bỏ nhịp 30 giây** | Chỉ màn T24 nghe `shift_workflows`. Ghi lúc bắt đầu và kết thúc là đủ. |
| T42 | Chuông tem hết, sắp hết hạn | POS | Nghe RT; 2 phút; 60 giây | RT `active_units`, lô bán thành phẩm | không | `_fifoRtListen`, `refreshFifoAlert`; `pos_expiry.v1.js` `expirySoonTick` | **Giữ** | |
| T43 | Gợi ý số mẻ | POS | Mở app, theo lượt bán | `prep_transactions` 14 ngày | không | `pos_prep.v2.js` `prepSugLoadHistory`, `prepDaySumFromRows` | **Sửa** | Đọc phần bán thành phẩm trong ảnh ngày; bỏ `ledger_day_summaries`. |
| T44 | Chụp số mục tiêu nhân viên | POS | Mở ca | bill từng ngày còn thiếu | `staff_target_days/{tháng}` | `stSnapshotOnOpen`, `stEnsureSnapshots` | **Bỏ** | Doanh thu ngày đọc từ ảnh tháng. Cách cũ chụp rồi không chụp lại nên bill muộn làm sai. |
| T45 | Danh sách gợi ý số điện thoại | POS | Vào thanh toán, một lần/ngày | `customers` theo đầu số | không | `fetchAllCustomersCache` | **Thay** | Gõ đủ 7 số mới hỏi, tối đa 3 kết quả. Hết việc tải khoảng 1.000 khách mỗi ngày. |
| T46 | Quy trách nhiệm, tóm tắt ngày | POS, chạy nền | Đếm, cân, đóng ngày | sổ kho, ca | `duty_cases`, `duty_tasks`, `duty_digests/{ngày}`, `alerts` | `unit_engine.v22.js` `dutyOnCount`, `dutyOnNlWeigh`, `dutyWriteDigest`, `dutyExpireTasks` | **Giữ** | |
| T47 | Phục hồi trừ trùng, xác minh dở | POS | Mở màn Ca | localStorage, `dup_recovery`, `duty_verify_undo` | RT `active_units`, hai nhánh trên | `consumeRecoverDuplicates`, `dutyRecoverVerifyUndo` | **Bỏ phần trừ trùng, giữ xác minh dở** | Lượt ghi nguyên tử không sinh trừ trùng. |
| T48 | Cầu nối Engine 2 | POS | Nghe `_engine2`; có mạng lại | `_engine2`, `tasks` | `devices`, `measurements`, `tasks` | `gieo_engine2_pos_v5.js` `init`, `flush`, `engage`, `reportFallback` | **Giữ, im khi tắt** | Không bao giờ chặn kết ca. |
| T49 | Tự báo quản lý | POS | Lỗi kho, in, tích tem | — | `alerts/pos_auto_*` | `posAutoReportManager`, `toastAutoReport` | **Giữ** | manage đọc ở Chờ xử lý Gieo. |
| T50 | Tiền bill bổ sung sau đóng ngày | POS | Bổ sung bill | — | `daily_closings.postCloseBills`, `postCloseCashPending` | `pos_orders.v1.js` `recordBackfillCashPOS` | **Sửa** | Tiền bill bổ sung suy từ chính bill, không ghi thêm lần hai. |
| T51 | Đồng bộ cấu hình bán, máy in | POS | Nghe RT; dò máy in | RT `togoSettings`, `sales_assist_config`, `sales_assist_stats`, `printer_layout` | localStorage | `syncTgSettingsFromCloud`, `syncPrinterLayoutFromCloud`, `assistInit`, `startTemConnectionWatchdog` | **Giữ; phí kênh sửa** | `saveAppFeeSettings` chỉ lưu tại máy. Phí kênh phải ở máy chủ, có ngày hiệu lực. |
| T52 | Hàng ghi ngoại tuyến của Firestore | POS | Mất mạng | — | mọi lượt `set`, `update` đang chờ | `posgieo.html` `enablePersistence` | **Giữ, xoá dữ liệu trang ở máy cũ** | Máy POS cũ có thể còn lượt ghi chờ trong trình duyệt và gửi khi mở lại. |
| T53 | Gấu Noel | POS và các app khác | Sau bill, theo mùa | `gau_noel_2026` | `gau_noel_2026`, `gau_noel_2026_kho` | `gau_noel_giangsinh.v6.js` | **Không đưa vào POS mới** | Hết mùa trước D. Dữ liệu dùng chung, để nguyên. |

### 2.4. Tác vụ mới và yêu cầu độ bền

| Mã | Tên | Kích hoạt | Đọc | Ghi |
|---|---|---|---|---|
| **M01** | Chụp số ngày, tháng (`functions/songay`, codebase `gieo-songay`) | Khi đóng ngày; mỗi 30 phút trong giờ mở cửa nếu có dấu đổi; 00:20; nút «Tính lại» | Bill một ngày ở RT; chi, ca, lịch, hao hụt của ngày ở FS | `pl_days/{ngày}`, `pl_book/{yyyy-mm}` |
| **M02** | Kiểm đủ hằng đêm | 04:40 | 7 ngày gần nhất, tem đang mở | `alerts/songay_*` |
| **M03** | Chốt, mở lại tháng | Chủ bấm ở manage | Ảnh cả tháng, chi chờ duyệt, ca thiếu lịch | `book_closings/{tháng}`, `…/phien_ban/{n}`, `audit_logs` |
| **M04** | Chụp gói danh mục | Có người lưu món, giá, định mức, nguyên liệu, bao bì | Danh mục ở FS | RT `chup/danh_muc`, `chup/ban` |

**Bộ tính lên được máy chủ.** Tôi đã chạy `lai_lo.v7.js` trong Node, không trình duyệt, ở hai múi giờ: kết quả giống nhau. [Đã thử] File này đang sinh từ `quanlygieo.html` (`tools/tao_lai_lo.js`), nên v8 phải thành file gốc sửa tay.

**Lỗ hổng của cách cũ mà bản mới phải tránh:**

1. **Đua giờ khi tính.** `plFillMissing` lấy mốc `updatedAt` sau khi tính xong, nên sửa đổi chen giữa bị bỏ qua. M01 lấy mốc **trước** khi đọc nguồn.
2. **Một ca thiếu lịch làm mất số cả quán.** Lỗi `pay/schedule-missing` khiến manage đặt `pl[quán] = null`. Cách xử lý mới ở 2.5.
3. **Bộ đệm giữ số cũ.** Bill thêm muộn vào ngày đã đệm, tính lại vẫn ra 35.000đ thay vì 75.000đ. [Đã thử] Ảnh mới luôn tính từ nguồn.
4. **Lương cứng ngày cũ đổi khi nhân viên nghỉ.** `computeActualLaborCostByDate` bỏ người đang `active: false` ở mọi ngày. v8 so ngày với `resignedAt`.
5. **Dấu ngày đổi có thể mất, và không ai xoá.** M02 tính lại 7 ngày không cần dấu; M03 tính lại cả tháng; M01 xoá dấu đã xử lý.
6. **Hàm ngừng chạy.** Nguồn vẫn còn nên M01 tự tính bù từ ngày thiếu đầu tiên. manage cảnh báo khi ảnh cũ quá 90 phút trong giờ mở cửa.

**Sửa sau khi chốt.** M01 vẫn cập nhật ảnh ngày, không đụng bản đã chốt, và ghi phần chênh vào `lechSauChot`. Mở lại là đổi trạng thái kèm lý do; bản trước giữ ở `phien_ban/{n}`.

### 2.5. Thiếu lịch làm việc: tạm tính theo check-in

| Tình huống | Giờ công tạm tính | Báo ở manage |
|---|---|---|
| Có lịch | Phần check-in nằm trong lịch, như hiện nay | Không |
| Không có lịch, đủ giờ vào và ra | Giờ vào → giờ ra | «Thiếu lịch: tên, ngày, giờ đang tạm tính» |
| Không có lịch, chưa có giờ ra, ngày đã đóng | Giờ vào → giờ đóng ngày | «Thiếu lịch và giờ ra» |
| Chưa có giờ ra, ngày chưa đóng | Chưa tính ca đó | «Ca chưa đóng» |

- Ngày có ca tạm tính vẫn hiện đủ lãi lỗ, kèm nhãn «tạm tính công» và số tiền công đang tạm.
- Thẻ báo nằm ở Tổng quan và Chờ xử lý Gieo. Bấm vào mở đúng người, đúng ngày trong Lịch làm việc.
- Quản lý bổ sung lịch xong thì ngày đó tự tính lại, thẻ tự mất.
- Chốt tháng vẫn đòi xử lý hết các ca tạm, vì số chốt là số trả lương.

Trong bộ tính, chế độ `lenient` hiện trả **0 giờ** khi thiếu lịch. v8 đổi thành giờ check-in.

### 2.6. Thuật toán chụp số để giảm chi phí Firebase

**Đo được gì ở hệ cũ.**

| Chỗ tốn | Số đo |
|---|---|
| Trừ kho một bill | 4 NL + 1 BTP: 37 đọc, 20 ghi. **8 NL + 2 BTP: 74 đọc, 39 ghi.** 12 NL + 3 BTP: 111 đọc, 58 ghi. [Đã đo, `unit_engine.v22.js`] |
| Hàm máy chủ bị gọi theo | Khoảng 36 lượt cho bill 8 NL + 2 BTP, gần như đều thoát ngay |
| Xem Tổng kết một tháng cũ | 10.679 đọc (`docs/KE_HOACH_TOI_UU_DOC.md`) |
| Quản lý | 83% lượt đọc là đọc sổ kho gốc (cùng tài liệu) |
| POS | 85% lượt đọc là tải cả danh sách khách (cùng tài liệu) |

**Nguyên tắc chọn chỗ.** FS tính tiền theo **số tài liệu**, RT tính theo **dung lượng**. Vì vậy:

| Loại dữ liệu | Đặt ở | Vì sao |
|---|---|---|
| Đổi liên tục, mỗi lần vài byte: bill, tem đang mở, số tồn | RT | Ghi nhiều lần không tính theo lượt |
| Nhiều máy đọc, ít đổi: danh mục, định mức | RT, một gói + mã phiên bản | Máy chỉ nghe mã phiên bản |
| Chứng từ ít, cần tìm và giữ lâu: nhận hàng, đổ bỏ, đếm, chi, ca, chốt | FS, từng tài liệu | Cần lọc, cần vết |
| Số để xem báo cáo | FS, một tài liệu/ngày và một tài liệu/tháng | Một lượt đọc được cả ngày hoặc cả tháng |

**Bước A. Bán hàng: một lượt ghi, không đọc FS.**

```
tem = bản sao active_units mà POS đang nghe sẵn
chia lượng cần trừ vào tem theo FIFO (B3), thiếu thì dồn nợ vào tem mở gần nhất (B4)
RT.update một lượt, cùng thành công hoặc cùng không:
   orders/{năm}/{tháng}/{ngày}/{mã}   = bill + truKho {món: {lượng, [tem, lượng]…}}
   bill_gon/{năm}/{tháng}/{ngày}/{mã} = [giờ, tổng, cách trả, số ly, tiền mặt, chuyển khoản, cờ]
   active_units/{món}/{tem}/unitBase  = increment(−lượng)
Luật RT từ chối nếu mã bill đã có, hoặc một tem vừa bị đóng
   đã có bill  → coi như xong (gửi lặp)
   tem đã đóng → lấy tem mới, chia lại, gửi lại
```

- Hai máy bán cùng lúc không ghi đè nhau vì dùng cộng dồn, không đọc rồi ghi.
- Mất mạng giữa chừng rồi bấm lại không trừ hai lần vì khoá bill cố định.
- Huỷ bill hoàn về đúng tem nhờ `truKho` trên chính bill (B7). Dấu huỷ đi cùng lượt hoàn.
- Bán khi chưa có tem mở vẫn vào Sổ lệch và được gánh khi mở tem (B16).
- Tồn = tem còn nguyên (`ton`) + tem đang mở. Không còn bước tính lại rồi ghi `currentStock` sau mỗi bill.

Tôi đã mô phỏng 500 lượt, tổng 97.244 bill, trong đó 19.160 lần gửi lặp và 7.577 lần gặp tem vừa đóng. Lượng bán, hao hụt và tồn khớp ở mọi lượt. [Đã thử, mô hình rút gọn] Đây là bằng chứng cho ý tưởng, chưa thay được bộ test B1–B16.

**Bước B. Chụp ngày và tháng: chỉ tính phần đổi, chỉ ghi khi khác.**

```
với mỗi ngày có dấu đổi, hoặc chưa có ảnh:
   mốc = giờ máy chủ                          // lấy TRƯỚC khi đọc nguồn
   đọc bill của ngày ở RT + chứng từ của ngày ở FS
   ảnh = { lãi lỗ, theo giờ, theo món, theo nguyên liệu, theo lô, công từng người, thiếu gì }
   nếu băm(ảnh) == băm đang lưu → không ghi
   ngược lại → ghi pl_days/{ngày}; ghi đúng một ô của ngày đó trong pl_book/{tháng}
   xoá dấu nếu dấu không mới hơn mốc
```

Một ảnh này thay năm chỗ đang tính lại riêng: lãi lỗ, bộ đệm doanh số, tổng hợp gợi ý mẻ, số mục tiêu nhân viên, tổng hợp ngày của phần tự động. Gợi ý đặt hàng 28 ngày cũng đọc 28 ảnh thay vì đọc sổ.

**Bước C. Gói danh mục.**

```
lưu danh mục → chờ 60 giây gom thay đổi → M04 dựng gói, sắp khoá cố định, băm
băm khác → ghi chup/danh_muc, rồi mới ghi chup/ban = băm
máy bán: nghe chup/ban (vài chục byte); trùng băm trong máy → dùng bản trong máy
         khác → tải gói, kiểm băm, thay một lần
```

Bill ghi kèm `ban` để biết đã bán theo giá và định mức nào. Ý tưởng gói sẵn dữ liệu tham khảo từ [Firestore Bundle Builder](https://github.com/firebase/firestore-bundle-builder); dự án đó phục vụ nội dung công khai, còn ở đây cần đăng nhập nên đặt trong RT.

**Bước D. Nghe ít nhất có thể.** manage nghe `bill_gon`, bấm vào mới tải bill đủ. Màn ẩn quá 5 phút thì gỡ nghe. Gợi ý số điện thoại chỉ hỏi khi đủ 7 số.

**Bước E. Giữ RT gọn.** Bill để ở RT, không dời theo lịch. Khi RT vượt 700 MB mới gói bill cũ hơn 90 ngày: mỗi ngày một tài liệu FS nén. Nhật ký kỹ thuật đặt hạn tự xoá.

**Bước F. Tự kiểm.** Mỗi đêm M02 so: tồn đầu + nhập + nấu ra − bán − dùng − hao = tồn trên tem. Lệch thì báo, không tự sửa. Đếm luôn số lượt đọc, ghi của từng tác vụ và cảnh báo khi vượt ngưỡng ở 2.7.

**Đánh đổi.** Bước A thay lõi trừ kho của Unit Engine, là phần rủi ro nhất trong kế hoạch. Bù lại nó bỏ được bốn cơ chế vá: chạy nốt trừ kho, phục hồi trừ trùng, tính lại tồn, vết trừ kho riêng.

### 2.7. Ước tính chi phí

Giả định một quán, 100 bill/ngày, mỗi bill 8 nguyên liệu + 2 bán thành phẩm, 2 máy manage đang mở. Cột «Mới» là mục tiêu thiết kế.

| Việc | Cũ, FS/ngày | Mới, FS/ngày |
|---|---|---|
| Trừ kho khi bán | 7.400 đọc + 3.900 ghi | 0 |
| Lãi lỗ hôm nay trên manage | tới 400 ghi | 0 |
| Danh sách khách | khoảng 1.000 đọc | tối đa 300 đọc |
| Mở POS, tải danh mục | vài trăm đọc mỗi lần tải lại | 0 khi gói không đổi |
| Chụp ngày, tháng | rải ở nhiều máy | dưới 500 đọc + 60 ghi |
| Xem Tổng kết một tháng cũ | 10.679 đọc | 1 đọc; mở chi tiết: 31 đọc |
| Lượt gọi hàm máy chủ | khoảng 3.600 | vài chục |

Phía RT, theo mẫu tôi dựng: bill đủ khoảng 1 KB, dòng gọn 49 byte, ảnh ngày khoảng 8 KB, gói danh mục 161 nguyên liệu + 60 món khoảng 51 KB. Một quán ghi chừng 150 KB/ngày, tức khoảng 55 MB/năm.

Hạn mức miễn phí của FS là 50.000 đọc và 20.000 ghi mỗi ngày, **chung cho cả ba thương hiệu**. Theo cách cũ, năm quán Gieo như trên dùng gần hết phần ghi chỉ để trừ kho.

**Ngưỡng nghiệm thu, mỗi quán mỗi ngày:** dưới 1.500 đọc và 400 ghi FS, gồm cả POS, manage và hàm máy chủ. Engine 2 tính riêng khi bật.

### 2.8. Luồng chuyển khoản phải giữ nguyên

1. POS tạo mã `GG` + ngày tháng giờ phút giây; quán khác gg01 chèn hai số quán sau `GG` (`genBankOrderId`).
2. POS hiện mã VietQR của tài khoản Cake hiện tại, nội dung `TTHD <mã>` (`openVietQRPopup`; tính riêng dùng `openSpBankQR`).
3. POS nghe đúng một nút `bank_confirmations/{mã}` (`startBankListener`).
4. Ngân hàng gửi mail. `processCakePayment` lấy mã theo mẫu `TTHD` + 2 chữ hoa + dãy số, rồi ghi vào nút đó.
5. POS nhận, ghi bill với `bankConfirmMethod: 'auto'`, `bankOrderId`, rồi **xoá đúng nút vừa dùng**.
6. Mail chậm: nhân viên bấm «Đã chuyển khoản xong» và nhập PIN. Bill mang `manual_staff`, `bankConfirmedBy`, `bankConfirmedById` (`submitManualBankConfirm`).

TC33 dùng chung tài khoản Cake với tiền tố `TC33`. XOFA dùng tài khoản khác. Vì vậy POS mới **không được đổi** tiền tố, mẫu nội dung, tên nút hay cách xoá.

Hai điểm yếu có sẵn, chỉ ghi nhận vì đã chốt không thiết kế lại: POS không so số tiền nhận với số tiền bill; hai máy cùng quán tạo mã trong cùng một giây sẽ trùng mã.

## 3. Bảng nhánh dữ liệu

**Cách xử lý dữ liệu cũ.** Không chuyển gì sang hệ mới. **A** = sao lưu một lần, dọn sạch, dùng lại tên. **B** = để nguyên vì dùng chung. **C** = sao lưu một lần, dọn, không dùng lại. Cột «Ai ghi / Ai đọc» lập bằng cách dò tên trong mã; QL = `quanlygieo`, UE = Unit Engine, E2 = Engine 2, TĐ = hàm tự động.

### 3.1. Nhánh Gieo mà `manage` đang đọc hoặc ghi

| Đường dẫn | RT / FS | Ai ghi | Ai đọc | Dùng chung? | Giữ hay đổi (lý do) | Dữ liệu cũ |
|---|---|---|---|---|---|---|
| `orders_gieogieo/{tháng}/{ngày}` | RT | POS, QL xoá | manage, POS, QL, T07 | Không | **Đổi**: thêm `{năm}`. Xem 3.4 | C |
| `orders_gieogieo_archive` | FS | POS, QL | manage, POS, QL, T07 | Không | **Bỏ dùng**: một bill chỉ còn một chỗ | C |
| `stores` | FS | QL | tất cả | Trong chuỗi Gieo | Giữ; thêm `ngayBatDau` | Giữ hồ sơ và mã quán |
| `daily_openings` ⚡ | FS | POS | manage, POS, QL, TĐ | Không | Giữ | A |
| `daily_closings` ⚡ | FS | POS, manage, QL | manage, POS, QL, TĐ | Không | Giữ; manage cần đúng các trường ở 3.4 | A, sau khi xác nhận hết tiền cũ |
| `shift_segments` | FS | POS | manage, QL | Không | Giữ | A |
| `employee_shifts` ⚡ | FS | POS, manage, QL | manage, POS, QL, E2 | Không | Giữ | A |
| `work_schedules` | FS | QL → manage | manage (bộ tính), QL | Không | Giữ; nơi ghi chuyển sang manage | A |
| `expenses` ⚡ | FS | POS, manage, QL | manage, QL, TĐ | Không | Giữ | A |
| `assets` | FS | QL → manage | manage, QL | Không | Giữ | A |
| `alerts` ⚡ | FS | POS, UE, E2, QL | manage, QL, TĐ | Không | Giữ | A |
| `pl_days` | FS | manage, QL → M01 | manage, QL | Không | Giữ tên; thành **ảnh ngày**, M01 là nơi ghi duy nhất | A |
| `pl_book` | FS | manage, QL → M01 | manage, QL | Không | **Đổi**: thành **ảnh tháng**, `pl_book/{yyyy-mm}`. Xem 3.4 | A |
| `pl_dirty` | FS | POS, manage, QL, E2 | manage, QL → M01 | Trong chuỗi | Giữ; M01 xoá dấu đã xử lý | A |
| `book_closings` | FS | QL → M03 | manage, QL | Không | Giữ đường dẫn, **thêm trường và phiên bản** | A |
| `config_history` | FS | QL → manage | manage, QL | Trong chuỗi | Giữ | A |
| `special_days` | FS | manage, QL | manage, QL | Trong chuỗi | Giữ | A |
| `finance/current` | FS | QL → manage | POS, manage, QL | Không | Giữ | A |
| `hr_settings` | FS | QL → manage | manage, QL | Trong chuỗi | Giữ | A |
| `expense_categories` | FS | QL → manage | POS, manage, QL | Trong chuỗi | Giữ | A |
| `cogs/togo` | FS | QL | manage, QL | Không | Giữ làm giá dự phòng | A |
| `inventory_items` ⚡, `prep_items` | FS | QL, UE | tất cả | Không | Giữ danh mục; **số tồn chuyển sang RT `ton`** | A |
| `recipes`, `topping_recipes` | FS | QL | POS, manage, QL | Trong chuỗi | Giữ | A |
| `price_history` ⚡, `recipe_history`, `prep_recipe_history` | FS | QL | manage, QL, E2 | Trong chuỗi | Giữ | A **và đổi khoá bộ đệm trong trình duyệt** (T18) |
| `packaging_bagging_rules`, `packaging_bagging_table`, `packaging_item_overrides`, `packaging_presets`, `packaging_rules`, `packaging_rules_config` | FS | QL | POS, manage, QL | Trong chuỗi | Giữ; màn mới chỉ còn một bộ quy tắc | A |
| `stock_transactions` ⚡, `prep_transactions` ⚡ | FS | UE | manage, POS, QL, TĐ, E2 | Không | Giữ cho nhận, đổ bỏ, đếm, điều chỉnh, nấu. **Dòng bán chuyển vào bill ở RT** | A |
| `prep_shortage_recons` | FS | POS, QL, E2 | manage, QL, E2 | Không | Giữ | A |
| `daily_sales_cache` | FS | manage, QL | manage, QL | Không | **Bỏ** (T19) | C |
| `audit_logs` | FS | manage, QL | QL | Trong chuỗi | Giữ | A |
| `customer_adjust_logs` | FS | manage | manage | **Có** (theo khách) | Giữ | **B** |
| `so_doanh_thu_ghi` | FS | T07 | manage | **Có**, mã `{quán}_{ngày}` | Giữ | **B** |

### 3.2. Nhánh Gieo mà `manage` không dùng

| Đường dẫn | RT / FS | Ai ghi | Ai đọc | Dùng chung? | Giữ hay đổi (lý do) | Dữ liệu cũ |
|---|---|---|---|---|---|---|
| `active_units` | RT | UE | POS, QL, E2 | Không | Giữ: nguồn thật của tem đang mở (B2) | A, cùng lượt với `stock_containers`, `prep_batches` |
| `billCounters/{tháng}/{ngày}` | RT | POS | POS | Không | **Đổi**: thêm `{năm}` | C |
| `rev_marks`, `duty_verify_fence` | RT | UE | UE | Không | Giữ | A |
| `printer_layout` | RT | POS | POS | Không | Giữ | A; cài lại nội dung in |
| `sales_assist_stats`, `sales_assist_config` | RT | QL | POS, QL | Stats: không; config: chuỗi | Giữ config; stats dựng lại khi đủ 30 ngày bán | A |
| `menu_togo`, `toppings`, `togoSettings` | RT | QL, POS | POS, QL | Trong chuỗi | Giữ | A |
| `appFeeSettings` | RT | QL | QL | Trong chuỗi | **Đổi**: đưa phí kênh vào `config_history`, có ngày hiệu lực | C |
| `menu`, `food`, `food_menu` | RT | QL | POS, QL | Trong chuỗi | **Bỏ**: chỉ bán mang đi | C |
| `stock_containers` ⚡, `prep_batches` ⚡, `stock_counts` ⚡, `purchase_orders` ⚡ | FS | UE, POS, QL | POS, QL, TĐ, E2 | Không | Giữ | A |
| `duty_cases` ⚡, `duty_tasks` ⚡ | FS | UE | POS, QL, TĐ, E2 | Không | Giữ | A |
| `duty_digests` ⚡ gồm `{ngày}`, `_fleet`, `_automation_config`, `_automation/**`, `_engine2/**` | FS | TĐ, E2, UE, QL | POS, QL, TĐ | `_fleet` của gg01 giữ tín hiệu mọi quán | Giữ | A, **phải xoá đệ quy**: xoá tài liệu cha không xoá tập con |
| `duty_config`, `duty_verify_undo`, `reversal_unit_claims`, `prep_ingredient_locks` | FS | UE | UE, POS | `duty_config` trong chuỗi | Giữ | A |
| `dup_recovery`, `order_cancel_marks` | FS | UE | UE | Không | **Bỏ**: hết trừ trùng, dấu huỷ nằm trên bill | C |
| `stock_anomalies` | FS | UE | POS, QL, E2 | Không | Giữ | A |
| `order_stock_traces` | FS | UE | POS, QL | Không | **Bỏ**: vết trừ kho nằm ngay trên bill | C |
| `receiving_records`, `stock_lost_reports`, `stock_label_reports`, `label_reprints` | FS | POS, UE | POS, QL, E2 | Không | Giữ | A |
| `refill_rules`, `storage_locations` | FS | QL | POS, QL | Không | Giữ | A |
| `prep_vessels`, `ingredient_original_packs`, `waste_reasons`, `shift_checklists`, `payment_methods` | FS | QL, POS | POS, QL, E2 | Trong chuỗi | Giữ | A |
| `handover_counts`, `handover_records`, `shift_inventory_counts`, `shift_workflows`, `checklist_activity_logs`, `cash_drawer_logs` | FS | POS | POS, QL | Không | Giữ | A |
| `checkout_side_effects`, `bill_deletions`, `sales_assist_logs` | FS | POS, QL | POS, QL | Không | Giữ; `checkout_side_effects` đặt hạn tự xoá 30 ngày | A |
| `ledger_day_summaries` | FS | POS, QL | POS, QL | Không | **Bỏ**: có trong ảnh ngày | C |
| `stamp_free_redemptions`, `loyalty_bill_effects`, `loyalty_pending_retry` | FS | POS | POS | Trong chuỗi | Giữ | A |
| `customer_ac_cache` | FS | POS | POS | Bản sao của `customers` | **Bỏ** (T45) | C |
| `staff_target_config`, `payroll_month_adjustments` | FS | QL → manage | POS, QL | Không | Giữ | A |
| `staff_target_days` | FS | POS | POS | Không | **Bỏ** (T44) | C |
| `assist_profile_effects` | FS | POS | POS | Không | **Bỏ** (T36) | C |
| `daily_ops`, `prep_forecasts`, `staff_notes`, `note_reasons`, `cashfund`, `employee_stock_deductions` | FS | QL hoặc POS | QL hoặc POS | Tuỳ nhánh | **Bỏ** theo `QUYET_DINH_QUANLY.md` hoặc tính năng đã ngừng | C |
| `recipe_suggestions` | FS | QL | QL | Trong chuỗi | Giữ cho màn Lệch định mức | A |
| `receiving_photos_gieogieo` | Storage | POS | QL | Theo mã phiếu | Giữ | C sau khi sao lưu |

### 3.3. Nhánh dùng chung, không đổi cấu trúc, không xoá

| Đường dẫn | RT / FS | Ai dùng | Xử lý |
|---|---|---|---|
| `customers` | FS (có thêm nút cùng tên ở RT) | TC33, XOFA, Gieo, app khách, nhạc quán | **B**. Giữ nguyên cả tem và ly miễn phí |
| `bank_confirmations` | RT | Cloud Run, ba POS | **B**. POS chỉ xoá mã của chính mình |
| `rewards`, `kiosk_config` | RT | TC33, XOFA, app khách, kiosk | **B**. Gieo không ghi |
| **`employees_gieogieo`** | FS | Gieo, `pos.html` (`_resolveTc33StaffPin`), `cham_cong.v4.js`, `manage.html` (`loadEmployees`) | **B, dù mang tên Gieo.** Dọn là TC33 và XOFA mất chấm công và PIN |
| `may_duoc_duyet`, `cau_hinh_bao_mat` | FS | T08, manage | **B** |
| `gau_noel_2026`, `gau_noel_2026_kho` | FS | ba thương hiệu | **B** |
| Tài khoản đăng nhập | Auth | manage, POS Gieo, PosX | **B**. Không thể chặn POS cũ bằng cách khoá tài khoản |
| Các nhánh `*_tc33xofa`, `*_tc33`, `*_xofa`, `*_xolifa`, `orders`, `order`, `orders_archive`, `menu`, `bedBookings`, `nhac_tc33` | cả hai | TC33, XOFA | Không thuộc phạm vi. Script dọn phải **từ chối** những tên này |

### 3.4. Cùng nhánh, khác cấu trúc, và nhánh mới

| Nhánh | Cấu trúc mới | `manage.html` phải sửa | Máy chủ phải sửa |
|---|---|---|---|
| Bill RT | `orders_gieogieo/{yyyy}/{mon}/{dd}/{mã}`, giống TC33; thêm `truKho`, `ban` | `billPath`, `ggFetchDay` | `sodoanhthu` `donGieo`; `lai_lo.v8` `fetchOrdersForDate`; `data_access.v10` `ngayCuaDon` |
| **`bill_gon`** (RT, mới) | `{yyyy}/{mon}/{dd}/{mã}` = dòng gọn | `watchBills`, `ggSummarize`: đọc dòng gọn | không |
| **`ton`** (RT, mới) | `{món}` = lượng tem còn nguyên | không | M01, M02 |
| **`chup`** (RT, mới) | `ban`, `danh_muc` | không | M04 |
| `billCounters` | thêm `{yyyy}` | không | không |
| `pl_days/{ngày}` | giữ các trường lãi lỗ đang có; thêm `gio`, `mon`, `kho`, `lo`, `cong`, `thieu`, `bam` | bỏ phần ghi ở `plFillMissing`, `billLivePL` | M01 |
| `pl_book/{yyyy-mm}` | `d.{ngày}` = dòng lãi lỗ của ngày | `readPlBook`, `readPlDays` | M01 |
| `book_closings/{tháng}` | thêm `trangThai`, `phienBan`, `nguoiChot`, `lyDoMoLai`, `lechSauChot`; tập con `phien_ban` | `watchClosings`, `tkCard`: xét `trangThai` | M03 |

**Vì sao tách sổ theo tháng.** Sổ gộp hiện dồn mọi ngày vào một tài liệu. Mỗi ngày khoảng 27 trường, chừng 54 mục chỉ mục, trong khi một tài liệu tối đa 40.000 mục. Theo ước tính của tôi sổ sẽ kẹt sau khoảng 740 ngày.

Ba tên mới phải đăng ký trong `GieoData.REG` (loại S), nếu không quán khác gg01 sẽ bị chặn.

**Trường manage và máy chủ đang dựa vào, POS mới phải ghi đủ:**

- Bill: `total`, `method` (đúng chuỗi `TIỀN MẶT`, `CHUYỂN KHOẢN`, `TÍNH RIÊNG`), `splitGroups[].method/total`, `addons[].method/amount`, `itemsArray[]`, `foodTotal`, `date` (`dd/mm/yyyy`), `time`, `createdAt`, `isAppSale`, `customerName`.
- Đóng ngày: `status`, `closedAt`, `finalExpectedCash`, `finalActualCash`, `handedOverAmount`, `retainedAmount`, `handoverRecipient`, `postCloseBills{}`, `postCloseCashPending`, `ownerReceipt`.
- Ca: `employeeId`, `businessDate`, `checkedInAt`, `checkedOutAt`, `payTerms`.
- Cảnh báo: `type`, `status` (`new`, `seen`, `resolved`), `title`, `createdAt`.

### 3.5. Nhiều quán

`functions/automation/stores.json`, cấu hình Sổ doanh thu và `SDT_QUAN` trong manage đều chỉ có `gg01` cho Gieo. Tạo quán bằng `storeCreate` **không** bật tác vụ máy chủ nào. M01–M04 đọc danh sách từ `stores` nên quán mới tự có số. T02 và T05 vẫn phải khai tay.

**Thêm quán `ggNN`:**

1. Tạo quán trong app, chờ `catalogReady: true`, đặt `ngayBatDau`.
2. Tạo chỉ mục: `node tools/index_quan_moi.js ggNN` và `node tools/automation/indexes.js`. Gộp, không ghi đè.
3. Thêm mã vào `stores.json`, deploy `gieo-automation`.
4. Thêm quán vào cấu hình Sổ doanh thu, deploy.
5. Thêm luật RT cho các gốc `…__ggNN`.
6. Bán thử một bill chuyển khoản: mã phải là `GGNN…`.

M02 báo lỗi nếu quán đang hoạt động mà thiếu bước 3 hoặc 4.

## 4. Kế hoạch ngày mở hệ mới

Quán không hoạt động nên không có mốc giờ. Ba việc dưới đây làm theo thứ tự, lúc nào cũng được.

### 4.1. Dọn hệ cũ, một lần

1. **Khép sổ.** Xác nhận hết tiền các ngày cũ và ghi đủ Sổ doanh thu Gieo tới ngày bán cuối. Đây là chỗ duy nhất còn cần số cũ sau khi dọn.
2. **Sao lưu một bản** FS và RT, cất đi. Không dùng cho hệ mới, chỉ phòng khi cần tra.
3. **Gỡ hàm `gieo-automation`.** Quán nghỉ mà nhịp 15 phút vẫn chạy 96 lượt mỗi ngày. Gỡ trước khi dọn, vì mỗi bản ghi bị xoá sẽ gọi một hàm và lượt lỗi được thử lại tới 24 giờ.
4. **Dọn nhóm A và C.** Script chỉ nhận tên trong danh sách trắng, từ chối cứng mọi tên ở 3.3, chạy thử trước, xoá cả tập con. Đếm nhánh dùng chung trước và sau.
5. **Máy POS cũ:** xoá dữ liệu trang rồi mới cài app mới. Trong máy có thể còn lượt ghi chờ và bộ đệm giá cũ.
6. **Bật luật RT:** con trực tiếp của `orders_gieogieo` và `billCounters_gieogieo` phải là năm 4 chữ số. Máy nào lỡ mở app cũ cũng không ghi được bill.

TC33 và XOFA vẫn đang bán. Bước 3, 4, 6 làm ngoài giờ cao điểm và kiểm hai quán ngay sau mỗi bước.

### 4.2. Dựng dữ liệu mới

Tạo điểm bán, nhân sự được phân công, nguyên liệu, mẻ, món, định mức, giá, bao bì, quy trình ca. Nhập tồn đầu kỳ bằng phiếu nhận để sinh tem, dán tem lên hàng. Đặt `ngayBatDau` là ngày bán đầu tiên.

### 4.3. Thử trước khi mở bán

1. Chuyển khoản thật 1.000–2.000đ: tự nhận, bill có `bankOrderId`, nút xác nhận đã bị xoá.
2. Không chuyển, xác nhận tay bằng PIN: bill ghi đúng tên nhân viên.
3. Tính riêng: một phần tiền mặt, một phần chuyển khoản.
4. TC33 bán một bill chuyển khoản vẫn tự nhận; XOFA tích tem, đổi ly đúng số.
5. Hai máy bán cùng nguyên liệu cùng lúc: tồn đúng.
6. Rút mạng lúc bấm xác nhận rồi bấm lại: một bill, kho trừ một lần.
7. Đóng ngày, không mở Quản lý Gieo: manage có đủ lãi lỗ của ngày.
8. Check-in một người không có lịch: hiện công tạm tính và thẻ báo; thêm lịch thì thẻ mất.
9. Đếm lượt đọc, ghi cả ngày thử: dưới ngưỡng 2.7.

### 4.4. Cách quay lại

Không quay về hệ cũ. Mỗi phần mới có đường lùi riêng:

| Phần hỏng | Lùi thế nào |
|---|---|
| Lượt ghi nguyên tử lỗi ở quầy | POS vẫn ghi bill, bỏ phần `truKho` và đánh dấu «chưa trừ». M02 liệt kê để trừ bù |
| M01 hỏng | Nguồn còn nguyên; sửa hàm, chạy lại từ ngày thiếu |
| Gói danh mục hỏng | Máy giữ gói cũ trong máy; đọc thẳng FS khi băm không khớp |
| Bản JS lỗi | Trỏ lại bản `vN` trước, vì file cũ luôn được giữ |
| Lỗi nặng trong tuần thử | Dọn nhánh Gieo, dựng lại từ 4.2. Chưa có gì để mất |

## 5. Các đợt làm

| Đợt | Việc | File chạm tới | Điều kiện qua đợt | Kiểm thử |
|---|---|---|---|---|
| **0. Khoá an toàn** | **Chặn ghi đè 0đ: xong, chờ deploy.** Lấy luật FS, RT đang chạy và cấu hình `processCakePayment`. Làm 4.1 bước 1–3. | `functions/sodoanhthu/*`, `manage.html`, `ghi_so_doanh_thu.html` | Sổ Gieo đủ ngày; có bản sao lưu mở được | `tests/so_doanh_thu.test.js`, `tools/so_doanh_thu/e2e_*.js`: đạt |
| **1. Lõi trừ kho mới** | Bước A; `ton`; huỷ bill; nợ tem; Sổ lệch | `unit_engine.v23.js`, `data_access.v10.js`, luật RT | B1–B16 đạt trên bộ giả lập thật; 0 lượt FS khi bán | Bộ test kho; hai máy; gửi lặp; tắt app; tem đóng giữa lúc bán |
| **2. Ảnh ngày, tháng** | M01, M02; vá 2.4; công tạm tính 2.5 | mới `functions/songay/*`, `lai_lo.v8.js` | Tính lại các tháng cũ **từ bản sao lưu**, khớp số đã có hoặc giải thích được | `tests/lai_lo.test.js`; bill muộn; sửa trong lúc tính; hàm nghỉ 3 ngày |
| **3. Danh mục và POS 2.0** | M04; nối T30–T52 vào vỏ POS mới | `js/posgieo/*` bản mới, POS 2.0 | 4.3 mục 1–6 đạt ở vùng thử | Nhận 2 + 2 trong đơn 4, gửi lặp vẫn là 4 |
| **4. manage** | Đọc đường mới; lịch, chi, tài sản, mục tiêu Gieo; thẻ thiếu lịch; M03 | `manage.html`, `functions/songay/*` | Kết tháng được mà không mở Quản lý Gieo; TC33 và XOFA không đổi số | `tests/manage_*.test.js`; so số hai quán trước/sau |
| **5. Quản lý Gieo 2.0** | Nối vỏ v6 vào kho mới, danh mục, đặt hàng | Quản lý Gieo 2.0 | Đặt, nhận, sửa phiếu, kiểm kê đúng tồn | Luồng ở `QUYET_DINH_QUANLY.md` |
| **6. Mở bán** | 4.1 bước 4–6, rồi 4.2, 4.3 | mới `tools/don_he_cu/*` | Đạt hết 4.3 | Script dọn từ chối tên dùng chung |
| **7. Tự động** | Bật `gieo-automation` chế độ đối chiếu, rồi chạy thật; cuối cùng mới tới Engine 2 | `functions/automation/*` | 14 ngày sạch; Engine 2 cần ít nhất 28 ngày sổ kho | `gieo_clock_cong_tin_hieu`, `gieo_automation_queue` |

Đợt 1 làm trước vì mọi phần sau đọc theo cấu trúc của nó. Engine 2 đang đọc dòng bán trong `stock_transactions`, nên phải sửa để đọc ảnh ngày trước khi bật.

## 6. Rủi ro, từ nặng tới nhẹ

| # | Rủi ro | Hậu quả | Phòng |
|---|---|---|---|
| 1 | Sổ doanh thu bị ghi 0đ khi đơn cũ đã dọn | Sai sổ thuế | **Đã có bản chặn**; phải deploy trước khi dọn |
| 2 | Đứt chuyển khoản tự nhận, của Gieo hoặc TC33 | Khách trả tiền mà bill không lên | Không đổi mã, nội dung, nút; thử tiền thật; luôn có xác nhận tay |
| 3 | Dọn nhầm nhánh dùng chung | TC33, XOFA mất nhân viên, điểm khách | Danh sách trắng, đếm trước và sau, sao lưu |
| 4 | Lõi trừ kho mới sai ở ca hiếm | Sai tồn âm thầm | Bộ test B1–B16; M02 so tồn mỗi đêm; tuần đầu đếm kho hằng ngày |
| 5 | Luật RT và lượt ghi nhiều nhánh không chạy như thiết kế | Phải đổi bước A | Thử trên bộ giả lập ngay đầu đợt 1, trước khi viết tiếp |
| 6 | Bill quá nhiều nguyên liệu làm lượt ghi nặng | Bán chậm khi mạng yếu | Đo trên 4G thật; tách phần gọn trước |
| 7 | Công tạm tính bị hiểu là công thật | Trả lương sai | Nhãn rõ; chốt tháng đòi bổ sung |
| 8 | M01 ngừng mà không ai biết | Thiếu số ngày | Cảnh báo sau 90 phút; tự tính bù |
| 9 | Gói danh mục cũ trên một máy | Bán sai giá | Bill ghi `ban`; M02 báo máy dùng bản cũ quá 10 phút |
| 10 | Sửa manage làm lệch TC33 hoặc XOFA | Sai số quán đang chạy | So số hai quán trước và sau mỗi lần phát hành |

**Phản biện điều đã chốt.** «Không dùng lại dữ liệu cũ» không áp cho `employees`: hồ sơ này đang phục vụ chấm công và PIN của TC33, XOFA. Nhân sự Gieo mới chỉ thêm hoặc sửa tại chỗ.

## 7. Câu trả lời của chủ dự án (22/12)

| # | Câu hỏi | Trả lời | Đã đưa vào |
|---|---|---|---|
| 1 | Ngày đổi hệ | Quán cũ đã nghỉ. Đây là hệ mới tối ưu lại hoàn toàn, không phải chuyển đổi | Mục 1, 4 |
| 2 | Tem khách | Giữ nguyên | 3.3 |
| 3 | Số tháng cũ | Không cần, như câu 1 | 4.1: chỉ một bản sao lưu |
| 4 | Thêm năm vào đường dẫn bill | Làm những việc nên làm | 2.6, 3.4 |
| 5 | Thời gian nghỉ để đổi | Đã nghỉ, mở lúc nào cũng được | Mục 4 |
| 6 | Thiếu lịch | Tạm tính theo check-in, vẫn báo ở manage | 2.5 |
| 7 | Bill bổ sung sau khi ghi sổ | Báo «cần ghi lại», chủ tự bấm | T17 |
| 8 | Chặn ghi đè 0đ | Làm ngay | Đã làm, đợt 0 |
| 9 | Tối ưu chi phí | Cần thuật toán chụp số vào FS và RT | 2.6, 2.7 |

**Còn hai câu:**

1. **Gỡ hàm tự động cũ ngay bây giờ không?** Đề xuất có. Quán nghỉ nên không ai dùng, và chỉ `gg01` bị ảnh hưởng.
2. **Quán mở lại vẫn dùng mã `gg01` chứ?** Đề xuất có, để giữ tên nhánh và mã chuyển khoản `GG…` như cũ.

## 8. Chưa kiểm chứng

- Luật FS đang chạy: repo không có. Luật RT chỉ có bản ở `giao_file/dot_16-12_music33/`, chưa rõ đã dán chưa.
- Một lượt ghi RT nhiều nhánh có cộng dồn kết hợp luật từ chối. Phải thử trên bộ giả lập đầu đợt 1.
- Số lượt đọc, ghi mỗi bill đo trên Firebase giả với tem đơn giản. Số thật tuỳ định mức từng món.
- Cỡ bill, ảnh ngày, gói danh mục là mẫu tôi dựng, chưa phải dữ liệu thật.
- Đơn giá FS, RT ở vùng đang dùng: chưa tra. Kế hoạch so bằng số lượt và dung lượng, không quy ra tiền.
- Mã, lịch chạy và quyền ghi của `processCakePayment`: chỉ dựa vào mô tả ngày 05/10.
- Các hàm nào đang thật sự có trên máy chủ, kể cả hàm cũ không còn trong repo.
- Bộ tính trong Node mới chạy với dữ liệu giả.
- Cột «Ai ghi / Ai đọc» lập bằng dò tên. Tên ghép lúc chạy có thể sót.

**Nguồn ngoài:** [giới hạn Firestore](https://firebase.google.com/docs/firestore/enterprise/quotas-native-mode) · [hạn mức miễn phí](https://cloud.google.com/firestore/pricing) · [gửi lại của Cloud Functions](https://firebase.google.com/docs/functions/retries) · [luật kiểm dữ liệu](https://firebase.google.com/docs/rules/data-validation)
