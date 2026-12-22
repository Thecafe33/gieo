# Gieo Gieo 2.0 · Kế hoạch tác vụ nền [A]

## 1. Tóm tắt

- **Giao máy chủ tính sổ ngày, công, lương và chuẩn bị kết tháng.** Chủ duyệt tại Manage. Không cần mở Quản lý Gieo để có số.
- Giữ đường dẫn Manage dùng, thay nơi ghi và kiểm soát phiên dữ liệu. Mỗi việc chỉ có một nơi ghi kết quả chính thức.
- Đổi hệ vào đầu tháng sau khi đóng ngày. Lưu bản cũ ngoài hệ đang chạy. Khởi tạo mới, không nhập lịch sử, số dư, cấu hình hay kết quả học.
- Giữ nguyên ngân hàng và dữ liệu chung. Không dọn cả nhánh chung. Tách quyền lợi phát sinh mới của Gieo.
- Quầy vẫn lập bill khi bộ xử lý nền chậm. Bill có mã duy nhất, còn việc chưa hoàn tất thì phải hiện rõ. Không mặc định đã thu nếu chưa có bằng chứng.
- Không mở bán nếu máy cũ còn ghi được vào dữ liệu Gieo, thử thu tiền thất bại hoặc tồn chưa khớp tem.
- Nguồn là nhánh [Phan-tach-unit-engine tại c24d04b](https://github.com/Thecafe33/gieo/tree/c24d04b33c95c3ab9460973fd3df40a07d739a12) ngày 22/12/2026. Đây là kế hoạch, chưa thay đổi hệ thống.

## 2. Bảng tác vụ nền

### Cách tra cứu

“Đọc”, “Ghi” và “Kích hoạt” mô tả **mã hiện có**. Cột cuối nêu nơi dùng kết quả và quyết định cho 2.0. Tên nhánh viết gọn được khai triển ở mục 3. Các dòng ghi “mới” là đề xuất. Số thứ tự gom các bước cùng nghiệp vụ. Tác vụ gồm cả việc phát sinh sau một nút bấm, không gồm hoạt ảnh và đồng hồ chỉ trang trí.

| Ký hiệu trong cột nguồn | File |
|---|---|
| P, Q, M | `posgieo.html`, `quanlygieo.html`, `manage.html` |
| D, U, L, B | `data_access.v9.js`, `unit_engine.v22.js`, `lai_lo.v7.js`, `bill_live.v1.js` |
| POS/tên | `js/posgieo/pos_tên.v1.js`. Riêng `thanh_toan`, `cart`, `receive`, `prep`, `kho`, `shift_closing` dùng `v2` theo thẻ script của P. |
| A/tên | `functions/automation/tên.js`. A/quy tắc là `functions/automation/shared/gieo_automation.v3.js`. A/index chọn quán từ `functions/automation/stores.json`. |
| E, C, V | `unit_engine2_store_v5.js` (trên máy chủ là `functions/automation/shared/unit_engine2_store_v5.js`), `gieo_engine2_pos_v5.js`, `gieo_automation_pos.v3.js` |
| S/tên, X/tên | `functions/sodoanhthu/tên.js`, `functions/baomat/tên.js`. Cấu hình mỗi nhóm ở `cau_hinh.json` cùng thư mục. |
| H, N | `gau_noel_giangsinh.v6.js`, `nhac_quan.v8.js` |
| RT, F, máy | Realtime Database, Firestore, dữ liệu tạm hoặc bộ nhớ trên thiết bị. NL là nguyên liệu, BTP là bán thành phẩm. CK là chuyển khoản, POS là quầy, Q là Quản lý Gieo, M là Manage. |
| O, K, A, E2 | O là một bill, K là một mã đang mở. A và E2 là hai tài liệu gốc dưới `duty_digests`. Mục 3 ghi đường dẫn và các nhánh con. |

### Mở máy, nhận đơn và thu tiền

| Mã | Tên | Chạy ở đâu | Kích hoạt | Đọc | Ghi | File / hàm | Giữ, sửa, thay, bỏ | Lý do và bên dùng |
|---|---|---|---|---|---|---|---|---|
| T01 | Chọn đúng điểm | POS, Q | Mở, đổi máy hoặc tab hiện lại | máy gieo_store_v1, stores | máy, xoá đệm theo điểm | `P posKiemDoiCuaHang, posStoreRefreshInfo, POS_LS_THEO_QUAN` · `D install, lamTen` | Sửa | Quầy phải nhận đúng điểm và phiên, không xoá đơn còn treo khi đổi quán. |
| T02 | Khởi động sau đăng nhập | POS | auth báo có người dùng | mô-đun, Auth, menu, menu_togo, toppings, food | chặn nếu thiếu mô-đun, bộ nhớ món | `P POS_MODS_THIET_YEU, auth.onAuthStateChanged, initMenu` | Sửa | Nạp danh mục To Go mới theo phiên. Không bán bằng dữ liệu còn trên máy cũ. |
| T03 | Giá, ưu đãi và phí | POS, Q | Sau đăng nhập, đổi cấu hình | togoSettings, appFeeSettings và máy | đệm máy, Q ghi togoSettings | `P syncTgSettingsFromCloud` · `POS/thanh_toan loadAppFeeSettings` · `Q syncAppFeeFromCloud, saveAppFeeSettings, saveTogoSettingsLocal` | Sửa | POS lấy đúng mức có hiệu lực. Nút phí Q chỉ lưu máy, cần công bố một mức cho quầy và sổ. |
| T04 | Công thức đang dùng | POS | Lúc cần tính trừ, dữ liệu đổi | recipes, topping_recipes, sáu nhánh packaging, refill_rules | bản đồ trong máy | `P _posLiveSubscribe, ensureRecipesLoadedPOS, ensureToppingRecipesLoadedPOS, ensurePackagingRulesLoadedPOS, ensurePackagingBaggingTableLoadedPOS` | Sửa | Chốt phiên công thức cùng bill. Gỡ bộ nghe khi đổi quán, không tính lại bill cũ bằng phiên mới. |
| T05 | Gợi ý tại quầy | POS | Đăng nhập, thay giỏ, đổi cấu hình | sales_assist_config, sales_assist_stats, hồ sơ khách | đệm máy, gợi ý | `POS/assist assistInit, assistRefresh` | Sửa | Giữ cặp món khai mới và gợi ý trong giỏ, không dùng hồ sơ học cũ. |
| T06 | Nhận đơn gần đây | POS | Mở, đổi ngày, có đơn mới | O ba ngày, orders_archive Gieo khi tra xa | bộ nhớ đơn | `P loadRecentOrders, _attachRtListener, _refreshRtListeners, loadArchiveDates` | Sửa | Quầy tra cứu, khôi phục việc dở. Gỡ ngày ngoài cửa sổ, nhận cả sửa và huỷ. |
| T07 | Giữ mã thanh toán dở | POS | Bắt đầu, mở lại, hoàn tất | giỏ, pos_pending_checkout_v1 | khoá bill và chữ ký giỏ trên máy | `P _persistPendingCheckout, _clearPersistedPendingCheckout` · `POS/cart onCheckoutClick` | Sửa | Mốc cũ 12 giờ không đủ bảo đảm hoàn tất. Lưu theo điểm, phiên và lần bán, đối soát trước khi bỏ. |
| T08 | QR thường, tính riêng | POS | Chọn chuyển khoản | giỏ hoặc nhóm, thời gian VN, mã quán | hình VietQR, mã chờ trên máy | `POS/thanh_toan genBankOrderId, openVietQRPopup, openSpBankQR` · `D ckCode` | Giữ | Khách dùng đúng tài khoản và nội dung, xem quy trình dưới bảng. |
| T09 | Báo tiền vào | Dịch vụ ngoài | Ngân hàng báo giao dịch | giao dịch, nội dung CK | bank_confirmations/{orderId} | `D REG.rt.bank_confirmations` · `POS/thanh_toan startBankListener (phía nhận)` | Giữ | Dịch vụ ngoài repo, chưa kiểm chứng hàm ghi. POS nhận đúng nút đang chờ. |
| T10 | Nhận tự động và dọn xác nhận | POS | Sự kiện value có bản ghi | bank_confirmations/{orderId} | gọi xử lý đơn hoặc nhóm rồi xoá chính nút đó | `POS/thanh_toan startBankListener, stopBankListener, closeVietQRPopup` | Giữ | Gỡ nghe không đồng nghĩa xoá. Đối chiếu riêng nếu đã thu mà chưa thấy bill. |
| T11 | Nhân viên xác nhận | POS | Đã kiểm tra tiền nhưng chưa tự nhận | PIN, trạng thái vào ca | thông tin người xác nhận trên O hoặc nhóm | `POS/thanh_toan submitManualBankConfirm, _bankConfirmMetaFromCallbackData, markSpSelectedPaid` · `POS/shift resolveStaffPinAndCheckin` | Giữ | Truy người xác nhận, không đổi PIN sang mã quản lý. |
| T12 | Lưu đơn và cấp số | POS | Hoàn tất thường hoặc đủ nhóm | O theo khoá cũ, billCounters | billCounters, O gồm consumeJobs/main nếu không ghi bù | `P getNextBillCode` · `POS/thanh_toan confirmPay, finalizeSplitPay` | Sửa | Giữ mã hiển thị, chống tạo hai bill khi chưa nhận phản hồi. Chỉ xử lý tiếp sau khi có O bền. |
| T13 | Tác vụ sau thu | POS | Sau khi thấy hoặc ghi được bill | checkout_side_effects/{bill} | processing, done, gọi in, trợ lý và tích tem | `P _ueClaimCheckoutSideEffects, _ueMarkCheckoutSideEffectsDone` · `POS/thanh_toan confirmPay, finalizeSplitPay` | Thay | Khoá cũ 45 giây gộp nhiều việc. Tách kết quả theo việc, không tự in lại khi chưa rõ đã in. |
| T14 | Trừ bill chính | POS | Sau ghi bill, mở lại hoặc rà kết ca | O/consumeJobs/main, công thức, K | O/consumeJobs/main, hai sổ kho, order_stock_traces, alerts | `P trackConsumptionPOS, applySalesConsumptionPOS, _applySalesConsumptionCorePOS, _mainConsumeJobMarkPOS, _resumeMainConsumeJobsImplPOS, reportMissingRecipePOS` | Thay | Chuyển quyền chạy sang máy chủ. Hiện quét ngày đang xét, ngưỡng 2 phút, tối đa 3 lần. Việc chưa xong phải tồn tại qua ngày. |
| T15 | Bán thêm sau đơn | POS | Gắn topping, thu thêm | O, chênh định lượng | O gồm phần thêm và việc trừ, K, giao dịch, in | `POS/orders _submitAddonImpl, _addonJobStartPOS, _addonJobUpdatePOS, applyAddonConsumptionPOS, printAddonReceipt` | Sửa | Mã riêng từng lần thêm, chỉ trừ phần tăng, cộng đúng kênh tiền. |
| T16 | Ghi bù | POS | Thu hoặc ghi lại bill ngày đã đóng | daily_closings, ngày bán, cách xử lý kho | O, daily_closings.postCloseBills, order_stock_traces, sổ | `POS/orders startBackfillBill, recordBackfillCashPOS` · `P applyBackfillConsumptionNoStockEffect` · `U consumeBackfillNoStock` | Sửa | Tách bù có trừ và chỉ ghi dấu. Báo lại Manage về ngày và tiền sau chốt. |
| T17 | Huỷ, hoàn, dọn bản phụ | POS, Q | Xác nhận huỷ | O, dấu huỷ, trace, archive, chốt ngày | order_cancel_marks, K, sổ, O, archive, postCloseBills, bill_deletions bên Q | `POS/orders delOrderConfirm, removeBillSideRecordsPOS` · `Q qlDoDeleteBill` · `U reverseOrder, consumeMarkOrderCancelled` | Sửa | Chỉ POS phát lệnh. Giữ dấu huỷ và việc bù quyền lợi, ngăn việc trừ đến muộn. |
| T18 | Lưu trữ tự chạy | POS | Mở app, tối đa lần/ngày/máy | O từ ngày thứ 3, mặc định tới 7, bù tối đa 60 và danh sách lỗi | orders_archive Gieo, bỏ khoá RT đã chép, pendingArchiveDays_pos | `P runArchiveIfNeeded` | Thay | Máy chủ kiểm tra bản sửa trước khi dọn từng bill. Không để nhiều máy đua nhau. |
| T19 | Gợi ý tên khách | POS | Tra khách, đệm hết hạn | customers, customer_ac_cache/current | đệm máy và tài liệu đệm dùng chung Gieo | `POS/customers fetchAllCustomersCache, _custAcSave` | Thay | Chỉ tra đúng khách khi cần. Không quét toàn bộ danh bạ sang hệ mới. |
| T20 | Tích điểm, tem, đổi ly | POS | Sau thu | customers, mã bill, giá từng ly | customers, loyalty_bill_effects, stamp_free_redemptions, alerts | `POS/customers loyaltyProcessAfterPay, loyaltyAddPoints, loyaltyAddStamps, _finalizeStampFreeAfterPay` | Sửa | Giữ quyền lợi hai quán khác. Sổ Gieo mới khởi đầu trắng, đánh dấu từng hiệu ứng. |
| T21 | Gửi lại quyền lợi | POS | Gặp lỗi, đăng nhập, mỗi 3 phút | pos_loyalty_pending_v1, dấu theo bill | máy, loyalty_pending_retry, alerts, quyền lợi | `POS/customers _loyaltyGhiNo, loyaltyFlushPending, _loyaltyPendingWrite` | Thay | Máy cũ giữ tối đa 50 dòng. Dùng việc bền theo bill, không phát lại nợ hệ trước. |
| T22 | Đo gợi ý sau bán | POS, Q | Chốt đơn hoặc yêu cầu tính lại | O, dữ liệu trợ lý | sales_assist_logs, assist_profile_effects, customers.assist_profile, sales_assist_stats | `POS/assist assistFinalizeOrder, assistUpdateCustomerProfile` · `Q assistRebuildStats, assistRebuildProfiles` | Bỏ | Bỏ quét và ghi hồ sơ chung. Nếu đếm hiệu quả chỉ dùng số tổng từ bill mới. |
| T23 | Tự in, nối lại máy | POS | Khởi động, sau thu, trở về app | printer_layout, cấu hình máy, O | đệm, thiết bị in, label_reprints khi in lại | `P syncPrinterLayoutFromCloud, POSPrinter.autoPrintIfEnabled` · `POS/printer startTemConnectionWatchdog, temEnsureConnected` · `POS/print_ui logReprint` | Sửa | Giữ kết nối và in tại quầy, tách lịch sử lệnh khỏi trạng thái nhận tiền. |

### Kho, ca và hoạt động tại quầy

| Mã | Tên | Chạy ở đâu | Kích hoạt | Đọc | Ghi | File / hàm | Giữ, sửa, thay, bỏ | Lý do và bên dùng |
|---|---|---|---|---|---|---|---|---|
| T24 | Làm mới người và ca | POS | Đăng nhập, 3 phút, kiểm tra trước bán | employees, employee_shifts | đệm PIN, ca đã vào | `P auth.onAuthStateChanged` · `POS/shift loadEmployeesCachePOS, loadEmployeeShiftsTodayCache, resolveStaffPinAndCheckin` | Sửa | Dùng phân công mới tại điểm, không lấy ca cũ làm quyền. |
| T25 | Cổng mở và đóng | POS | Đăng nhập, đổi ngày, thay trạng thái | daily_openings, daily_closings | trạng thái cho phép bán | `P _watchDayClosedStatus, _watchShiftOpenedStatus` | Giữ | Giữ kiểm tra ngày mỗi phút và đổi bộ nghe, không mở bán nhầm ca. |
| T26 | Ca treo | POS | Sau khởi động 4 giây, mở màn ca | employee_shifts còn mở, daily_closings | giờ ra tự động theo closedAt hoặc 23:59 | `P runArchiveIfNeeded và bộ hẹn cạnh đó` · `POS/shift openCaLamViecScreen` · `POS/handover closeStaleEmployeeShifts` | Thay | Máy chủ rà sau đóng ngày. Thiếu mốc tin cậy thì chờ chủ xác minh, không chốt lương theo giờ giả. |
| T27 | Checklist tự kiểm | POS | Mở ca, thao tác liên quan, mỗi 3 phút và lúc đóng | shift_checklists, kiểm kê, mẻ, refill, bàn giao | daily_openings, daily_closings, checklist_activity_logs | `POS/shift _openingGateTick, computeOpeningChecklistPOS, clEnsureStarted, clLogComplete, logAutoChecklistResolved` · `POS/handover computeClosingChecklistPOS` | Sửa | Tính điều kiện từ trạng thái hiện tại. Khi tải lỗi không tự đánh dấu xong. |
| T28 | Mục tiêu nhân viên | POS | Mở ca và xem tiến độ | staff_target_config, staff_target_days, O, archive | staff_target_days/{tháng}.days | `POS/shift _submitShiftOpenImpl` · `P stSnapshotOnOpen, stRevenueForDate, stLoad` | Thay | Dùng số ngày mới, sửa bill phải sửa cả tiến độ. Tách KPI quản trị. |
| T29 | Bổ sung hàng theo vị trí | POS | Nạp, nhịp 5 phút, bán, chuyển hàng, kết ca | refill_rules, inventory_items, giao dịch | đệm, tồn vị trí, stock_transactions, trạng thái ca | `P loadRefillRulesCachePOS` · `U applyStockTransferPOS` · `POS/shift_closing computeRefillChecklistPOS, computeBlockingRefillItemsPOS` | Sửa | Gỡ đọc lặp khi đã có bộ nghe. Không chuyển hai lần hoặc bỏ qua thiếu hàng. |
| T30 | Nhận, tạo mã, cập nhật đơn | POS, Q | Nhận từng phần hoặc sửa nhận | purchase_orders, inventory_items, phiếu, mã cũ | receiving_records, stock_containers, stock_transactions, tồn, đơn, ảnh, alerts | `POS/receive _submitPoReceiveImpl, poReceiveUpdatePODoc, poReceiveMergeRecord, poReceiveUploadPhotos` · `U createContainersForReceipt` · `Q fixRecWizApply` | Sửa | Mỗi dòng nhận có mã thao tác. Khôi phục đủ phần còn thiếu, chỉ ghi một khoản mua theo phiếu. |
| T31 | Cảnh báo tem, thứ tự dùng | POS | Đăng nhập, RT đổi, nhịp 2 phút, mở màn | active_units, stock_containers | đệm FIFO, huy hiệu tem | `POS/stock_units _fifoRtListen, refreshFifoAlert, refreshStockLabelBadge` · `U fifoPendingFromRt` | Sửa | Quầy thấy tem cần xử lý. Giới hạn lượt tải lại và phạm vi đúng điểm. |
| T32 | Mở, hết, gánh nợ | POS, U | Quét mở hoặc hết | stock_containers, K, stock_anomalies | K, tem, giao dịch, bất thường, tồn | `POS/stock_units submitOpenContainer, submitFinishContainer` · `U lifecycleOpenSealed, unitEngineOnOpen, unitEngineFinishOpenUnit, _ueSettleAnomCarry` | Giữ | Bảo toàn nợ, phần dư và thứ tự dùng. Mã cái rời đi theo U writeAtomicContainerFinish. |
| T33 | Phân bổ, suy tồn và sửa lệch RT | POS, Q, U | Tiêu hao, hoàn, đếm, sửa lượng | K, tem còn kín, lô, đồng hồ máy chủ | K, inventory_items, prep_items, prep_batches, stock_anomalies, alerts | `U unitEngineAllocateConsumption, _ueRecomputeCurrentStock, _ueSyncPrepLot, _ueClockReady` | Sửa | Giữ B1–B16, bổ sung đối soát bền khi một trong hai nơi ghi lỗi. |
| T34 | Chống hoàn hai lần | POS, U | Huỷ hoặc phát hiện trừ trùng, mở khối chấm công | trace, order_cancel_marks, K, dup_recovery và máy | reversal_unit_claims, rev_marks, K, dup_recovery, alerts | `U _ueClaimedReverseAllocations, unitEngineReverseAllocations, consumeCompensateDuplicate, consumeRecoverDuplicates` · `POS/shift renderCheckinBlock` | Sửa | Đưa việc thử lại lên máy chủ. Không hoàn về mã khác khi thiếu căn cứ. |
| T35 | Kiểm kê, mất và tìm lại | POS, Q | Gửi phiếu, duyệt, báo mất, cấp lại | stock_counts, tem, stock_lost_reports | phiếu, báo mất, stock_label_reports, tem, sổ, alerts, đối chiếu employee_stock_deductions | `POS/count _doSubmitStockCount, missingLabelSubmitAnomalyLog, submitFoundLostContainer` · `Q approveStockCount, rejectStockCount` · `U codesReprint, lifecycleMarkFound, approvePendingLostReportsForItem` | Sửa | Tránh coi mất giấy là mất hàng, không tự trừ lương. |
| T36 | Gợi ý nấu, hạn và ảnh bì | POS, Q | Mở kho, bán, hẹn giờ | prep_items, prep_batches, sổ mẻ, ledger_day_summaries, dụng cụ | đệm, gợi ý, nhắc hạn, cập nhật lô khi xác nhận | `POS/prep prepSugLoadHistory, prepSugRefreshThrottled, startPrepCountdownTicker` · `POS/expiry expirySoonTick, prepDiscardExpiredLotPOS` · `POS/kho preloadVesselImagesPOS` | Sửa | Tách đồng hồ máy khỏi ghi kho. Kiểm hạn mỗi phút không đồng nghĩa tự huỷ. |
| T37 | Nấu, khoá và phục hồi mẻ | POS, U | Bắt đầu, cân, hoàn tất, huỷ, mở lại | công thức mẻ, K, tem, bán trong lúc cân, bì | prep_ingredient_locks, prep_batches, giao dịch, tem, tồn, alerts, đệm quét | `POS/prep startPrepBatch, prepReconRetryUncommitted, resumePrepFinish, retryPrepCancelSettle, refreshPrepYieldStatsPOS` · `U prepReconAcquire, prepReconCommit, prepFinishBatch, prepCancelSettleRecon` | Sửa | Chỉ chốt lượng có căn cứ. Phục hồi theo mẻ, xử lý khoá bỏ dở trước khi cho cân mới. |
| T38 | Hao hụt kèm trừ kho | POS | Báo đổ ly, hỏng NL hoặc BTP | công thức, waste_reasons, K, dwPending_pos | stock_transactions, prep_transactions, lô, tồn, đệm | `POS/kho _submitDrinkWasteImpl, _submitNoTemWasteImpl, _submitKhoTxImpl` · `POS/prep _submitPrepWasteImpl` | Sửa | Gộp theo mã sự kiện khi tính tiền, không cộng từng dòng lặp. |
| T39 | Quỹ và chi tại quầy | POS | Mở két, nhập quỹ, gửi chi | cashfund, expense_categories, payment_methods, người và ca | cash_drawer_logs, cashfund, expenses chờ duyệt | `POS/cashfund confirmCashDrawerOpenPOS, cfSubmitForm, cfSubmitExpense` · `P _submitExpensePOSImpl` | Sửa | Tách dòng tiền ra khỏi ghi nhận chi phí, chủ duyệt ở Manage. |
| T40 | Tiến độ giao và kết ca | POS, Q | Bắt đầu, mỗi 30 giây, dừng, tải lại | daily_closings, shift_workflows, ca | shift_workflows/{ngày}, trạng thái bước | `POS/shift_closing startShiftWorkflowPOS, _queueShiftWorkflowWritePOS, stopShiftWorkflowPOS, resumeClosePipelinePOS` · `Q renderTodayShiftInfo` | Sửa | Giữ mốc đổi bước, chỉ phát nhịp khi đang làm. Không cho máy cũ ghi đè phiên mới. |
| T41 | Giao tiền và đếm | POS | Hai người bàn giao, đầu và cuối ca | finance, O, expenses, đếm trước | shift_segments, handover_records, handover_counts, shift_inventory_counts, mở/đóng, alerts | `POS/handover _finishHandoverPOS` · `POS/shift_closing _submitHandoverCloseImpl, _finalizeHandoverOpen, submitShiftInventoryCountPOS, _submitShiftHandoverImpl` | Sửa | Kế toán cần số mỗi đoạn và số giữ lại. Cố định mã đoạn và người ký. |
| T42 | Cân dở và BTP âm | POS, Q | Rà bước cân, đếm BTP và trả lời loại bù | K, tồn, lô, danh mục thay thế, daily_closings | prep_shortage_recons, prep_transactions, daily_closings, alerts, K | `POS/shift_closing shiftWeighHealRecentPOS, _submitPrepCountImpl, prepShortageSubmitAnswers` · `U shiftWeighHealPendingPOS` · `Q _btpAmApplySubstitution` | Sửa | Cùng mã đối chiếu cho quầy và chủ, tránh vừa tính thiếu vừa tính món bù. |
| T43 | Rà bill chen giữa lúc đếm | POS | Trước khi đóng, có bán thêm | O, order_stock_traces, daily_closings | trạng thái đếm, bàn giao, đoạn ca, alerts | `P recheckCloseAfterSalesPOS, _recheckCloseAfterSalesImplPOS, forceRecountAfterNewOrdersPOS` | Giữ | Buộc đếm lại phần bị ảnh hưởng, không bỏ sót tiền mặt. |
| T44 | Đóng ngày và tổng hợp ca | POS | Đóng thành công | ca, kiểm tra bắt buộc, vụ lệch | daily_closings, employee_shifts, duty_digests/{ngày}, alerts | `POS/handover _submitDailyCloseImpl, autoCheckOutAllOnClose` · `U dutyWriteDigest` | Sửa | Quầy ký đóng, máy chủ kiểm tra giờ ra, hoàn thành bản tóm tắt dù quầy tắt. |
| T45 | Xác minh và quy trách nhiệm | POS, Q, U | Cân lệch, phản đối, mở màn ca, xác minh lại | ca, sổ, duty_config, vụ và việc, K | duty_cases, duty_tasks, duty_verify_undo, duty_verify_fence, K, alerts | `U dutyOnCount, dutyOnNlWeigh, dutyVerifyCommit, dutyRecoverVerifyUndo, dutyReassign` · `POS/shift_closing dutyTasksHTMLPOS, _submitPrepVerifyImpl` | Sửa | Giữ quyền phản đối, chống hai máy xác minh. Người báo không mặc định chịu thiệt. |

### Quản lý, số liệu và công việc dùng chung

| Mã | Tên | Chạy ở đâu | Kích hoạt | Đọc | Ghi | File / hàm | Giữ, sửa, thay, bỏ | Lý do và bên dùng |
|---|---|---|---|---|---|---|---|---|
| T46 | Theo dõi tại quán | Q | Mở Hôm nay, đổi điểm, mạng trở lại | O, shift_workflows, daily_closings, employee_shifts | giao diện bill và ca | `Q attachBillFeed, detachBillFeed, renderTodayShiftInfo, qlAutoHeal` · `B listen` | Bỏ | Bỏ bộ nghe Hôm nay của Q. Manage nhận phần theo dõi, Q chỉ xem hồ sơ kho cần thiết. |
| T47 | Nhân bản danh mục | Q | Tạo quán, sửa NL hoặc mẻ | stores, inventory_items, prep_items, refill_rules, storage_locations | danh mục của các điểm, cờ catalogReady | `D catalogSync, seedNewStore, catalogDiff` · `Q storeCatalogAfterReopen` | Sửa | Chỉ dùng khai báo mới trong cùng phiên, không sao chép trạng thái tem và tồn. |
| T48 | Cập nhật giá và định lượng | Q | Lưu giá, công thức, áp đề xuất | giá và công thức trước đổi, recipe_suggestions | price_history, recipe_history, prep_recipe_history, recipes, prep_items, topping_recipes, xoá đệm liên quan | `Q submitInventoryItem, saveRecipe, thApDungDeXuat, recalcPrepCostsUsingItem, invalidateSalesCache` | Sửa | POS và lãi dùng phiên hiệu lực. Không tự sửa định mức khi chỉ có một lần đếm. |
| T49 | Tổng hợp kho và gợi ý đặt | Q, POS | Xem kỳ, gợi ý nấu hoặc đặt | stock_transactions, prep_transactions, tồn, đơn, E2, lịch | ledger_day_summaries, đệm gợi ý | `Q _ledgerRangeRowsImpl, ledgerConsumptionStats, prepDaySummaries, gydNap, gydTinh` · `POS/prep prepSugLoadHistory` | Sửa | Đặt hàng vẫn dùng được khi chưa đủ lịch sử. Tái tính ngày bị sửa. |
| T50 | Ghi sẵn và dọn ngầm | Q | Mở màn nhắc, xem nhật ký ca, yêu cầu dọn | note_reasons, checklist_activity_logs, O, bank_confirmations | lý do mặc định, xoá log, archive, có đường xoá xác nhận | `Q loadNoteReasons, renderEntryNhacNho, cleanupOldChecklistLogs, ddArchiveDay, _ddDeleteKeys` | Bỏ | Không dọn chung, ngừng tạo mặc định cũ. Thời hạn lưu do chủ chốt. |
| T51 | Dữ liệu bán theo ngày | Q, M qua L | Đọc báo cáo hoặc tính bù | O, archive, danh mục, chi phí định mức | daily_sales_cache/{ngày} | `Q và L fetchSalesRange, readCachedDays, writeCachedDay` | Thay | Một bản tính trên máy chủ có phiên. Mở trang không được ghi số cũ ngược vào hệ mới. |
| T52 | Dấu tính lại | P, Q, M | Sửa đơn, chi, vốn, giờ, giá, cấu hình hoặc lịch | trước và sau thay đổi, ngày hoặc kỳ | pl_dirty/{điểm hoặc _all}.m | `D PL_DAU, plRef, plDoc, plBatch, danhDau, xaDau` · `Q schedulePayDirty` · `M reviewGieoExpense, closeGieoShift, writeEmployee` | Thay | Gắn dấu ở nơi ghi và có rà soát máy chủ. Không chỉ dựa vào các hàm bọc trên máy. |
| T53 | Lãi ngày và vốn bên Q | Q | Xem hôm nay, tài chính, tháng, nhiều điểm | nguồn L, dấu sửa, tài sản, sổ | pl_days, pl_book/days, finance/current, cache | `Q plLuuTomTat, renderToday, renderHealth, renderThangKet, chainMonthSaveDays, thvGhiMoc` | Thay | Chuyển cả mốc thu hồi vốn lên máy chủ, Q không còn ghi sổ. |
| T54 | Doanh thu đa quán | M | Chọn kỳ, so kỳ, đổi phạm vi | stores, O, archive, config_history, special_days, dữ liệu hai quán | mg_rev_cache_v4 và bộ nhớ | `M readRevenue, ggFetchDay, ggSummarize, revCacheSave, readOffDays` | Sửa | Chọn đúng điểm và ngày, giữ cách tính hai quán, tách đệm Gieo theo phiên. |
| T55 | Bill trực tiếp và trạng thái | M | Mở Tổng quan, bill thay đổi, qua ngày | O, daily_closings, đơn hai quán | bộ nhớ, cập nhật giao diện | `B listen` · `M bfSync, watchBills, gieoDaySync, watchGieoDayClosed, billLiveSummary` | Sửa | Hiện bill mới ngay, bỏ nghe khi đổi phạm vi. Chưa có sổ thì hiện tạm tính. |
| T56 | Tự tính và ghi bù lãi tại M | M | Tổng quan, Hoà vốn, Chi phí, thay đổi bill | pl_dirty, pl_days, pl_book, toàn bộ nguồn L | pl_days, pl_book/days, mg_pl_cache_v1, daily_sales_cache | `M readPlBook, readPlDays, plAutoFill, plFillMissing, billLivePL` · `D plNgayCanTinh` · `L tinh, realtime` | Thay | Tắt cả ghi bù sổ gộp lúc đọc và ghi trực tiếp theo bill. M chỉ nhận số và yêu cầu tính lại. |
| T57 | Chi phí, tài sản hai quán | M | Đổi khoản chi, xem tổng, mở cấu hình | expenses_tc33, expenses_xofa, expense_config_tc33xofa | expense_sums_tc33xofa, đệm | `M expMutate, rebuildExpenseSum, readExpenseSums, readCosts, loadAssets` | Giữ | Tách riêng phép tính Gieo, không dùng bảng tổng này để ghi Gieo. |
| T58 | Thực nhận và sổ muộn | M, Q | Mở Tiền mặt, xác nhận, đổi thời điểm tiền về | daily_closings, shift_segments, ngày đã nhận | ownerReceipt, postCloseCashPending, mg_cash_cache_v3, cấu hình cash lúc khởi tạo | `M readCash, loadCashCfg, readCashSegments, writeCashReceipt` · `Q setPostCloseTiming, saveOwnerReceipt` | Sửa | Chỉ M xác nhận. Bill sau đóng phải báo lại cả sổ lãi và sổ doanh thu. |
| T59 | Ghi Sổ doanh thu | M và HTTP | Lần đầu xác nhận ngày trước hôm nay, ghi bù hoặc thử lại | O, archive, cấu hình quán, Sheets, trạng thái | tab quán theo năm, tab chung nếu cấu hình, so_doanh_thu_ghi | `M sdtTuGhi, sdtGhi, soDoanhThuTrangThai` · `S/index gieoSoDoanhThu, donGieo, ghi, ghiTab` · `S/core gopDon, tinhGieo` | Sửa | Giữ thao tác chủ. Sửa thực nhận không tự ghi lại. Chống gửi hai lần và đối chiếu khi báo lỗi sau ghi. |
| T60 | Công thực tế và lương | M, Q | Mở bảng lương, sửa lịch hoặc ca | employees, employee_shifts, work_schedules, hr_settings, vụ lệch | bảng tạm, payroll_month_adjustments và dấu khi sửa | `M readPayroll, gieoHoursByEmployee` · `Q computeActualLaborCostByDate, thangKetSaveAdjust, saveScheduleEntry` | Thay | M hiện chỉ tham khảo giờ Gieo. Tính theo ngày, người và điểm trên máy chủ, phê duyệt tại M. |
| T61 | Theo dõi ngày treo và cảnh báo | M | Mở mục Chờ xử lý, chỉnh ca hoặc đóng hành chính | alerts, employee_shifts, daily_openings, daily_closings | alerts, ca, closing, audit_logs, pl_dirty | `M readGieoInbox, markGieoAlert, forceCloseGieoDay, closeGieoShift` | Sửa | Giữ hành động có lý do. Đã xem không giải quyết vụ kho. |
| T62 | Kết tháng | M, Q | Mở tháng, chốt hoặc mở lại | lãi, công, chi, kho, điều chỉnh, book_closings | Q ghi hoặc xoá book_closings, M nghe, M chốt hai quán | `Q chotSoThang, moLaiThang` · `M readMonthClose, watchClosings, tkCard, closeMonthTcx` | Thay | Chuyển lệnh Gieo sang M, máy chủ kiểm tra và lưu phiên. Giữ chốt hai quán độc lập. |
| T63 | Điểm và nhật ký chung | M | Tra, sửa hoặc dọn theo nhóm khách | customers, customer_adjust_logs | customers, customer_adjust_logs | `M writeCustomerCounts, expireCustomers, readCustomerLogs` | Giữ | Giữ cho hai quán, không dùng dọn hàng loạt để đặt Gieo về 0. |
| T64 | Duyệt máy và mã | M và HTTP | Xin, nhận, chuyển, duyệt, thu hồi máy, sửa mã | Auth, may_duoc_duyet, cau_hinh_bao_mat | yêu cầu, trạng thái máy, token, mã, dọn yêu cầu hết hạn | `M readBaoMat, writeMaQuanLy` · `X/index gieoBaoMat` · `X/core xinDuyet, nhanQuyen, tuChuyen, quanLy` | Giữ | Không xoá tài khoản chung. Không xem một máy đã đăng nhập là đủ để ghi dữ liệu mới. |
| T65 | Phần thưởng theo mùa | POS, M | Nếu bật, cấu hình đổi, bill đủ điều kiện, mở, đổi, huỷ | đồng hồ, khách, kho sự kiện | gau_noel_2026, gau_noel_2026_kho, hiển thị kiosk theo quán | `H init, ngheCfg, boc, mo, doi, huyBill` · `M navList` | Giữ | Bảo toàn các bên đang dùng, mặc định không nối sự kiện cũ với bill Gieo mới. |
| T66 | Bed và nhạc | M | Theo ngày hoặc có yêu cầu bài hát | bedBookings, nhac_tc33 | bộ nhớ bed, trạng thái và yêu cầu nhạc | `M watchBeds, bedSync` · `N ref, ngheYeuCau, khiMayPhatDoi` | Giữ | Chỉ The cafe 33. Không tắt bộ nghe hay đổi dữ liệu này khi đổi Gieo. |

### Máy chủ, cảnh báo tự động và giao cân

| Mã | Tên | Chạy ở đâu | Kích hoạt | Đọc | Ghi | File / hàm | Giữ, sửa, thay, bỏ | Lý do và bên dùng |
|---|---|---|---|---|---|---|---|---|
| T67 | Cấu hình và trạng thái | Q | Lưu thiết lập, mở chuông | A, E2, người phụ trách | _automation_config, A, E2.settingsRevision | `Q autoSettings, autoSummary, autoUsable, Engine2QL.save` | Sửa | Tách bật theo điểm, chạy đối chiếu trước. Cờ tắt không thay được chặn ghi khi chuyển hệ. |
| T68 | Nhận thay đổi nguồn | Máy chủ | Tạo, sửa, xoá một trong 13 nguồn bên dưới | trước/sau, cấu hình, lỗi | A/jobs, A/errors, _fleet và E2/requests khi phù hợp | `A/index vòng A.kinds` · `A/queue enqueue, recordEnqueueError` · `A/engine2 source` | Sửa | Lọc phiên và thay đổi thực chất trước khi xếp việc. Không biến một bill thành nhiều quyết định trùng. |
| T69 | Chạy hàng đợi | Máy chủ | Ghi A/jobs còn việc, đã tới hẹn | job, cấu hình, nguồn, phiên | khoá 120 giây, revision, dirty, A/days, errors | `A/index *_automation_job` · `A/queue drain, retryDue, retrySourceErrors` · `A/errors writeError` | Giữ | Giữ khoá có hạn, bỏ kết quả của lượt mất khoá. Thất bại hẹn lại sau 60 giây, rà tối đa 30 việc mỗi truy vấn T73. |
| T70 | Hợp nhất hồ sơ | Máy chủ | Nhận việc hợp lệ hoặc phụ thuộc đổi | nguồn, vụ liên quan, kết quả E2, cấu hình | A/sources, dependents, cases, history, bộ đếm A, cờ ngày | `A/worker processSource, markDay` · `A/quy tắc task` | Sửa | Q và POS thấy một vụ cho một sự kiện. Giữ duyệt chi cho chủ. |
| T71 | Việc quá hạn, tranh chấp | Máy chủ | Có hạn tới hoặc nguồn đổi trong chế độ thật | duty_tasks, duty_cases, cấu hình, phiên | việc, vụ, lịch sử và cảnh báo | `A/worker processSource, tickStore` · `A/engine createEngine` · `U dutyExpireTask, dutyClosePolicy` | Sửa | Chỉ áp chính sách đúng phiên. Không chuyển kết luận máy thành khấu trừ lương tự động. |
| T72 | Khởi tạo, sửa lỗi và tổng hợp | Máy chủ | Nhịp được chọn | nguồn từ ngày áp dụng, A/jobs, errors, cases, sổ hao hụt, vụ | A/bootstrap dạng trường, A/days, A/errors, đếm, heartbeatAt | `A/worker bootstrap, tickStore, buildDay, reconcileCounts, migrateErrors` | Sửa | Rà tối đa 5 ngày bẩn/lượt. Chỉ khởi tạo ngày mới. Bỏ chuyển lỗi cũ. Đây là tổng hợp vận hành, không phải sổ lãi. |
| T73 | Đồng hồ và quán mở | Máy chủ | 15 phút giờ VN, ghi ca | _fleet, lịch hẹn, trạng thái lỗi, employee_shifts | _fleet.stores, nhịp A và E2, yêu cầu đến hạn | `A/index gieoAutomationClock, *_engine2_shift` · `A/clock run, reason, shiftSignal, poke` | Sửa | Giữ lượt an toàn 6 giờ, cửa sổ mở 18 giờ, nghỉ vẫn phát nhịp. Theo dõi riêng lần hoàn tất thành công. |
| T74 | Hộp thư tự động | Q, POS | Mở ca, kết ca, mở chuông | A, A/cases, history, days, duty_tasks hoặc alerts | hiển thị, chuyển đến nguồn | `V install, loadRows, open` · `Q renderAlertInbox, autoLoadCases, autoDayReport` | Sửa | Không có tín hiệu thì đọc việc gốc. Manage nhận chi và ngày treo. Kho giữ vụ chi tiết. |
| T75 | Ca pha chế, giá, cấu hình E2 | Máy chủ | Ghi ca, giá, đổi settingsRevision khi bật | employee_shifts, price_history, E2 | _fleet, E2/requests, tasks, tra liên kết | `A/index *_engine2_shift, *_engine2_price, *_engine2_settings` · `A/engine2 source` · `E handover, bootstrap, dependencies, discoverShift` | Sửa | Theo dõi giá chung một lần rồi giao đúng điểm. Không để điểm mới bỏ lỡ lần đổi giá. |
| T76 | Xử lý lệnh E2 | Máy chủ | Ghi requests đến hạn, nhịp rà | E2, requests, phiên, nguồn | khoá, lần thử, lịch, _fleet, kết quả theo loại | `A/index *_engine2_request` · `E enqueue, drain, retryDue, nextDue` | Sửa | Giữ chống xử lý trùng và đánh thức bộ xử lý trước measurement, finish. Chặn lệnh nhận từ phiên trước cả khi đã được chấp thuận. |
| T77 | Báo hết, mở và định giá | Máy chủ | Mở mã, báo hết dư, sửa giá hay ca | tem, giao dịch, ca, giá, bàn giao, bằng chứng | E2/cases, decisions, controls, tasks, obs, audits, item_links, shift_links | `A/engine2 source` · `E opened, finish, prices, dependencies` | Sửa | Theo dõi cùng khoản hao hụt qua các lần sửa. Thiếu giá phải báo chưa định giá. |
| T78 | Xét mẻ, nhầm món và bù âm | Máy chủ | Lệch mẻ, vụ mới, cảnh báo, đổi trạng thái | sổ, lô, ca, vụ, cảnh báo, phiếu bù | E2/prep_reviews, prep_track, models/prep_policy, mixups, mixup_watch, alert_reviews, sub_reviews, tasks và nguồn khi chạy thật | `E prepReview, mixupDay, mixupEvidence, alertReview, subReview` · `U dutyMarkMixup` | Sửa | Phân biệt nhập sai và mất thật. Khi bù đổi giá vốn phải đánh dấu ngày, kể cả hôm nay. |
| T79 | Theo dõi máy và nhận cân | POS | Khởi động, E2 đổi, đầu hoặc cuối ca | E2, tasks, ca, mở/đóng, bì | E2/devices, tasks, đệm người đóng | `C init, ack, wanted, extendOpenLines, extendCloseLines, previousCloser, vessels` · `E ensureCloseTasks` | Sửa | Nhận khi đúng phiên, chế độ và nhịp đủ mới. Mất tín hiệu không chuyển nhầm trách nhiệm cho ca sau. |
| T80 | Nộp cân và phục hồi | POS, máy chủ | Gửi, mất phản hồi, online, tạo measurement có acceptedProtocol=1 | việc, K, bì, máy, phiên, operationId | E2/measurements, measurement_locks, requests, operations, bằng chứng, hộp gửi máy | `C engage, adopt, flush, reportFallback` · `E requestMeasurementEx, withdraw, posFallback, submitEvidence` · `A/index *_engine2_measurement` | Sửa | Giữ một chủ ghi cho lượt cân. Gửi lại cùng mã, chỉ cho POS tự xử lý khi máy chủ đã nhả quyền. |
| T81 | Áp cân và phản hồi hồ sơ | Máy chủ | Chạy measurement hoặc đổi case báo hết | measurement, tasks, mốc, ca, K, giao dịch | K, tồn, sổ, E2/operations, checkpoints, unit_checkpoints, cases, decisions, obs, A/cases | `E measure` · `U shiftWeighApplyLinePOS` · `A/index *_engine2_case` · `A/worker processSource` | Sửa | Đọc biên nhận trước khi ghi lại. Chỉ case nguồn finish kích hoạt rà container về A. |
| T82 | Học và hiệu chỉnh | Máy chủ | Ngày VN mới, thử lại khi lỗi | E2/obs, obs_weeks, evidence, thiết bị, cấu hình, việc tồn | models, model_versions, obs_weeks, controls, tasks, kế hoạch trên E2 | `A/clock run` · `A/engine2 learn, tick` · `E learnDay, sweepStaleTasks, loadObsWindow, saveObsWindow, publishPlan` | Sửa | Chưa bật lúc chuyển. Giữ học tăng dần từ dữ liệu 2.0, không nạp tham số đã học cũ. |
| T83 | Sổ ngày độc lập (mới) | Máy chủ | Đơn, ca, chi, giá, kho, ngày đóng hoặc tới hạn | nguồn mới theo điểm và ngày | pl_dirty, pl_days, pl_book, staff_target_days | `Đề xuất functions/automation/so_ngay.js, thay M plFillMissing và Q plLuuTomTat` | Thay | Chủ thấy số cả khi không có trình duyệt mở. |
| T84 | Công và kết tháng (mới) | Máy chủ và M | Ca hoặc mức lương đổi, hết tháng, lệnh duyệt | lịch, ca, sổ ngày, điều chỉnh, kiểm tra đầy đủ | công và lương theo người, book_closings và lịch sử | `Đề xuất functions/automation/ket_thang.js, M readPayroll và readMonthClose` | Thay | Máy chuẩn bị, chủ xác nhận. Không tự mở lại hay sửa số đã công bố. |

### Thanh toán ngân hàng được giữ nguyên

Theo `js/posgieo/pos_thanh_toan.v2.js`, các hàm ở T08–T12 và `data_access.v9.js/ckCode`.

1. Dùng nguyên Cake (VPBank), tài khoản `0977570035`, tên `NGUYEN HUYNH LONG`. `genBankOrderId` lấy giờ VN. gg01 là `GGddMMHHmmss`, gg02 là `GG02ddMMHHmmss`. Nội dung luôn là `TTHD ` rồi mã, có một dấu cách. Không thêm năm, mã phiên hay tiền tố khác.
2. `openVietQRPopup` dùng tổng phải trả, `openSpBankQR` dùng số tiền nhóm. Mẫu `https://img.vietqr.io/image/cake-{CAKE_ACCOUNT_NO}-compact2.png?amount={số tiền}&addInfo={nội dung đã mã hoá URL}&accountName={tên đã mã hoá URL}`. Không thay nhà cung cấp.
3. Dịch vụ ngoài ghi RT `bank_confirmations/{orderId}`. `startBankListener` bỏ bộ nghe trước, nghe `value` tại đúng mã. Có bản ghi thì ngừng nghe, ẩn QR, lấy rồi xoá tham chiếu hàm xử lý, gọi hàm, sau đó yêu cầu xoá **đúng bản ghi vừa dùng**. `stopBankListener` chỉ gỡ nghe. Không quét dọn cả nhánh, kể cả ngày đổi hệ.
4. `submitManualBankConfirm` gọi `resolveStaffPinAndCheckin` để kiểm PIN nhân viên và ca. Hợp lệ mới dừng nghe và chuyển tên, mã nhân viên vào cùng đường xử lý. Ghi `bankConfirmMethod=manual_staff`, `bankConfirmedBy`, `bankConfirmedById`. Tự nhận ghi `auto`. Bill thường có `bankOrderId`, gọi `confirmPay`. Tính riêng lưu vào đúng phần của `splitGroups` qua `markSpSelectedPaid`, đủ nhóm mới `finalizeSplitPay`. Thao tác tay không giả lập bản xác nhận ngân hàng.
5. Hai giới hạn cần vận hành biết. Mã chỉ đến giây. Đoạn nghe kiểm tra bản ghi tồn tại, dùng `amount` để hiển thị, không thấy bước so số tiền tại đây. Lệnh xoá không đợi đơn lưu xong. Nếu xác nhận tới muộn, bấm tay cùng lúc, trùng mã hoặc mất phản hồi, tra sao kê và từng nhóm trước khi ghi bù, **không thu lại chỉ vì thiếu bill**. Đây là kiểm soát đối soát, không đổi luồng CK.

## 3. Bảng nhánh dữ liệu

### Cách đọc và chính sách đổi hệ

- Quy tắc lấy từ `data_access.v9.js`, `REG`, `lamTen`, `doiGoc`, `STATE_FIELDS` và `manage.html/ggName`. **{q}** là rỗng với gg01, là `__gg02` với gg02 và tương tự. Ví dụ `orders_gieogieo__gg02/dec/22/{bill}`. Gốc chung Gieo không có hậu tố. Hai danh mục có bản theo điểm, chỉ đồng bộ thuộc tính. `d` là YYYY-MM-DD giờ Việt Nam, `ym` là YYYY-MM, `mon` là jan…dec, `dd` đủ hai chữ số. `{id}` chỉ mã tài liệu, không giả định luôn được sinh tự động.
- Các mã T dẫn tới file và hàm ở mục 2. **M** là Manage trực tiếp, **L** là Manage đọc hoặc ghi gián tiếp qua `lai_lo.v7.js`. **A13** là nhóm nguồn của T68. **Chung** phân biệt chung toàn Gieo với chung thương hiệu. Cột người đọc, ghi là phía hiện tại trừ nơi ghi “mới”.
- **Trắng** = sao lưu kiểm chứng, chặn ghi và xử lý cũ, dọn riêng phạm vi Gieo gồm nhánh con rồi khai mới. **Tạo lại** = cũng dọn sau sao lưu, chỉ tính lại từ nguồn 2.0. **Nghỉ** = lưu riêng và ngắt mọi đường đọc, ghi, thử lại, không tạo lại. **Chung** = giữ nguyên tại chỗ, không dọn, không sao chép, không xem bản ghi cũ là dữ liệu khởi tạo Gieo. **Tách** = giữ phần chung, ngăn đọc dòng cũ bằng phạm vi quyền riêng và dấu phiên. Chi tiết mục 4.
- “Giữ” là giữ địa chỉ, không giữ giá trị. `O` = `orders_gieogieo{q}/{mon}/{dd}/{bill}`. `K` = `active_units_gieogieo{q}/{itemId}/{unitId}`. `A` và `E2` lần lượt là `duty_digests_gieogieo{q}/_automation` và `…/_engine2`. Không đặt một gốc 2.0 song song.

### Realtime Database

| Đường dẫn | RT hay Firestore | Ai ghi | Ai đọc | Dùng chung? | Giữ hay đổi và lý do | Xử lý dữ liệu cũ |
|---|---|---|---|---|---|---|
| `orders_gieogieo{q}/{mon}/{dd}/{bill}` | RT | P, Q huỷ, T12–18 | P Q M L S | điểm | Giữ O, thêm phiên, lần sửa và ngày nghiệp vụ cho từng bill kể cả nhóm và bán thêm | Trắng |
| `billCounters_gieogieo{q}/{mon}/{dd}` | RT | P T12 | P | điểm | Giữ số in, tách mã duy nhất của bill, kiểm tra năm khi cấp | Trắng |
| `active_units_gieogieo{q}/{itemId}/{unitId}` | RT | U T32–34, E T81 | U P Q | điểm | Giữ K là lượng mở, thêm mã thao tác để đối chiếu | Trắng |
| `rev_marks_gieogieo{q}/{itemId}/{khoá}` | RT | U T34 | U | điểm | Giữ chống hoàn lặp trong phiên mới | Trắng |
| `duty_verify_fence_gieogieo{q}/{prepId}` | RT | U T45 | U | điểm | Giữ thế hệ xác minh, đổi phiên phải bác việc cũ | Trắng |
| `printer_layout_gieogieo{q}` | RT | P T23 | P | điểm | Giữ mẫu theo điểm, cài mới | Trắng |
| `sales_assist_stats_gieogieo{q}` | RT | Q T22 | P T05 | điểm | Bỏ số tính từ hồ sơ cũ | Nghỉ |
| `menu_gieogieo/{id}` | RT | Q và POS/catalog_admin saveMenuItem | P Q | Gieo | Bỏ tại quán, chỉ bán To Go | Nghỉ |
| `menu_togo_gieogieo/{id}` | RT | Q saveMenuItem, POS/catalog_admin saveMenuItem | P Q | Gieo | Giữ danh mục, thêm phiên giá và size, chỉ Q công bố | Trắng |
| `toppings_gieogieo/{id}` | RT | Q saveTopping, POS/catalog_admin saveTopping | P Q | Gieo | Giữ mã liên kết công thức, dừng ghi trùng từ quầy | Trắng |
| `food_gieogieo/{id}`<br>`food_menu_gieogieo/{id}` | RT | Q saveFoodItem, POS/catalog_admin saveFoodItem ghi food | P initMenu, Q loadMenuForManager | Gieo | Bỏ hai gốc khác tên của đồ ăn ẩn. Chưa kiểm chứng nơi ghi food_menu | Nghỉ |
| `togoSettings_gieogieo` | RT | Q T03 | P Q | Gieo | Giữ điều kiện tặng và giảm, công bố có hiệu lực | Trắng |
| `sales_assist_config_gieogieo` | RT | Q saveAssistCfg | P T05 | Gieo | Gọn thành cặp gợi ý, không lấy hồ sơ cũ | Trắng |
| `appFeeSettings_gieogieo` | RT | chưa thấy nút lưu lên RT | Q syncAppFeeFromCloud, P đọc máy | Gieo | Đổi thành appFeeSettings_gieogieo/{phiên}, Q công bố và chụp phí trên O | Trắng |

### Firestore · doanh thu, ca, nhân sự, sổ

| Đường dẫn | RT hay Firestore | Ai ghi | Ai đọc | Dùng chung? | Giữ hay đổi và lý do | Xử lý dữ liệu cũ |
|---|---|---|---|---|---|---|
| `orders_gieogieo_archive{q}/{mon}_{dd}_{yyyy}.orders` | Firestore | P Q T17–18 | P Q M L S | điểm | Giữ tên và mã bill. Chỉ máy chủ lưu, kiểm tra dung lượng tài liệu | Trắng |
| `stores_gieogieo/{điểm}` | Firestore | Q renderEntryStores, D seedNewStore | P Q M, kiem_toan_kho.html/loadStores | Gieo | Giữ mã điểm, tên, active, catalogReady, thêm trạng thái phiên | Trắng |
| `employees_gieogieo/{người}` | Firestore | M writeEmployee, Q addEmployee | P Q M L, pos.html/_resolveTc33StaffPin | liên quán | Giữ hồ sơ chung. Tách điều khoản và phân công Gieo mới bên dưới, không đổi trạng thái toàn cục | Tách |
| `employee_shifts_gieogieo{q}/{ca}` | Firestore | P M Q T24–26,44,61 | P Q M L E | điểm | Giữ businessDate, employeeId, checkedInAt, checkedOutAt. Ghi nguồn sửa | Trắng |
| `work_schedules_gieogieo{q}/{người}_{d}` | Firestore | Q saveScheduleEntry | Q L T60 | điểm | Giữ, M ghi thay Q, đổi lịch tính lại ca | Trắng |
| `hr_settings_gieogieo/current` | Firestore | Q saveHrSettings | Q L T60 | Gieo | Giữ ngưỡng trễ và chế độ tính công, tách hai quán | Trắng |
| `payroll_month_adjustments_gieogieo{q}/{người}_{ym}` | Firestore | Q T60 | Q thangKetLoadAdjustments | điểm | Đổi sang payroll_months_gieogieo{q}/{ym}/people/{người}, gom điều chỉnh và duyệt | Nghỉ |
| `daily_openings_gieogieo{q}/{d}`<br>`daily_closings_gieogieo{q}/{d}` | Firestore | P M Q T25–27,41–44,58,61 | P Q M A13 E | điểm | Giữ cặp mở, đóng. Đóng chứa ownerReceipt, postCloseBills và cờ chờ hậu kiểm | Trắng |
| `shift_segments_gieogieo{q}/{d}_{seq}` | Firestore | P T41,43 | M Q P | điểm | Giữ, đối chiếu tiền từng đoạn | Trắng |
| `shift_workflows_gieogieo{q}/{d}` | Firestore | P T40 | Q T46 | điểm | Thay nhịp lặp bằng phiên bước có hạn dùng, giữ địa chỉ | Trắng |
| `handover_counts_gieogieo{q}/{d}_{open hoặc close}`<br>`shift_inventory_counts_gieogieo{q}/{d}_{open hoặc close}` | Firestore | P T41,43 | P Q | điểm | Giữ hai loại đếm, chốt phiên đếm và thời điểm | Trắng |
| `handover_records_gieogieo{q}/{d}` | Firestore | P T41,43 | P Q | điểm | Giữ biên nhận bàn giao, bổ sung liên kết đoạn | Trắng |
| `cashfund_gieogieo{q}/{d}`<br>`cash_drawer_logs_gieogieo{q}/{id}` | Firestore | P T39 | P Q | điểm | Giữ quỹ và nhật ký mở két riêng, thêm người và mã việc | Trắng |
| `expenses_gieogieo{q}/{id}` | Firestore | P Q M T39,52,61, Q submitPoPayment | P Q M L A13 | điểm | Giữ status, amount, kỳ và paidDate. Chi nhập gắn mã phiếu riêng | Trắng |
| `expense_categories_gieogieo/{id}`<br>`payment_methods_gieogieo/{id}` | Firestore | Q addExpenseCategory, addPaymentMethod | P Q, L đọc loại chi | Gieo | Giữ hai danh mục, M cấu hình cho POS, có mã ổn định | Trắng |
| `assets_gieogieo{q}/{id}` | Firestore | Q addAsset | Q L T53 | điểm | Giữ, M tiếp quản tài sản, thời gian khấu hao | Trắng |
| `finance_gieogieo{q}/current` | Firestore | Q saveFinance, thvGhiMoc | P Q L T41,53 | điểm | Giữ, tách phần ngưỡng dùng tại quầy và vốn chủ quản lý | Trắng |
| `config_history_gieogieo/{id}` | Firestore | Q pushConfigVersion | M Q L T54 | Gieo | Giữ effectiveFrom, targets, labor. M tạo phiên mới | Trắng |
| `special_days_gieogieo/{d}` | Firestore | M writeOffDays, Q saveSpecialDay | M Q | Gieo | Giữ offStores độc lập loại sự kiện, thay phiên làm lịch mới | Trắng |
| `staff_target_config_gieogieo{q}/{ym}`<br>`staff_target_days_gieogieo{q}/{ym}` | Firestore | Q stQlSave, P stSnapshotOnOpen | P Q T28 | điểm | Giữ cấu hình mới, thay người ghi số ngày bằng máy chủ | Trắng, tạo lại số ngày |
| `pl_dirty_gieogieo/{điểm hoặc _all}` | Firestore | D P Q M E T52,78 | Q M | Gieo | Giữ, thêm các ngày có phiên, tránh bỏ dấu đến muộn | Tạo lại |
| `pl_days_gieogieo{q}/{d}`<br>`pl_book_gieogieo{q}/days` | Firestore | Q M T53,56 | Q M | điểm | Giữ từng ngày và bản gộp d, du, at. Máy chủ ghi cùng lượt | Tạo lại |
| `book_closings_gieogieo{q}/{ym}` | Firestore | Q T62 | M Q | điểm | Giữ số tháng, thêm lịch sử revisions/{phiên} và quyền mở lại ở M | Trắng |
| `daily_sales_cache_gieogieo{q}/{d}` | Firestore | Q L T51 | Q L | điểm | Bỏ đệm ghi từ máy xem, thay bằng phần doanh số của pl_days | Nghỉ |
| `cogs_gieogieo{q}/togo` | Firestore | Q saveCogsMap | Q L loadCogsMaps | điểm | Giữ giá dự phòng có cờ ước tính, không thay định lượng | Trắng |
| `audit_logs_gieogieo/{id}` | Firestore | M forceCloseGieoDay, Q logAudit | Q loadAuditLogsRecent | Gieo | Giữ nhật ký thêm mới có điểm, người, mã việc | Trắng sau khi lưu bản chỉ đọc |
| `bill_deletions_gieogieo{q}/{id}` | Firestore | Q T17 | bên đọc chưa kiểm chứng | điểm | Gộp lý do vào order_cancel_marks và audit_logs | Nghỉ |
| `daily_ops_gieogieo{q}/{d}` | Firestore | Q saveDailyOps ngoài menu | Q renderReport | điểm | Bỏ ghi chú ẩn, không suy chỉ số thiếu thành 0 | Nghỉ |
| `staff_notes_gieogieo{q}/{id}`<br>`note_reasons_gieogieo/{id}` | Firestore | Q renderEntryNhacNho, loadNoteReasons | Q loadStaffNotes | riêng điểm, lý do chung Gieo | Bỏ sổ nhắc riêng như quyết định quản lý | Nghỉ |

### Firestore · tem, mẻ, danh mục và thanh toán

| Đường dẫn | RT hay Firestore | Ai ghi | Ai đọc | Dùng chung? | Giữ hay đổi và lý do | Xử lý dữ liệu cũ |
|---|---|---|---|---|---|---|
| `inventory_items_gieogieo{q}/{id}`<br>`prep_items_gieogieo{q}/{id}` | Firestore | Q D U T30–37,47–48 | P Q L U A13 (NL) | điểm và thuộc tính chung | Giữ bản từng điểm. Thêm phiên danh mục, cấm sao chép tồn, nợ và khoá | Trắng |
| `stock_containers_gieogieo{q}/{mã}`<br>`prep_batches_gieogieo{q}/{lô}` | Firestore | P Q U T30–38 | P Q U A13 E | điểm | Giữ tem và lô, thêm mã giao dịch gốc, kiểm tra phiên trước chuyển trạng thái | Trắng, kiểm đếm và phát tem mới |
| `stock_transactions_gieogieo{q}/{txId}`<br>`prep_transactions_gieogieo{q}/{txId}` | Firestore | P Q U T14–17,29–45 | P Q L U A13 E | điểm | Giữ sổ, chỉ phát sinh dòng mới hoặc đảo có tham chiếu, tránh ghi lặp | Trắng |
| `stock_anomalies_gieogieo{q}/{id}` | Firestore | U T32–33 | U P Q | điểm | Giữ nợ chưa gắn tem, kiểm tra khi mở mã | Trắng |
| `stock_counts_gieogieo{q}/{id}`<br>`stock_lost_reports_gieogieo{q}/{id}`<br>`stock_label_reports_gieogieo{q}/{id}` | Firestore | P Q U T35 | P Q U A13 (phiếu đếm) | điểm | Giữ phiếu, phân biệt mất hàng, mất tem, tìm lại. Liên kết mã cũ và mới trong phiên | Trắng |
| `employee_stock_deductions_gieogieo{q}/{id}` | Firestore | chưa kiểm chứng | POS/count submitFoundLostContainer | điểm | Bỏ đường khấu trừ riêng, chỉ đề nghị có chứng cứ trong lương | Nghỉ |
| `order_stock_traces_gieogieo{q}/{bill}`<br>`order_cancel_marks_gieogieo{q}/{bill}` | Firestore | P Q U T14–17 | P Q U | điểm | Giữ truy vết theo lần thêm, dấu huỷ kèm lý do tồn tại lâu hơn mọi lần gửi lại | Trắng |
| `reversal_unit_claims_gieogieo{q}/{id}`<br>`dup_recovery_gieogieo{q}/{id}` | Firestore | U T34 | U P | điểm | Giữ quyền hoàn theo mã và việc phục hồi trên máy chủ | Trắng |
| `purchase_orders_gieogieo{q}/{id}`<br>`receiving_records_gieogieo{q}/{id}` | Firestore | Q và P T30 | Q P A13 (đơn) | điểm | Giữ đơn, từng lần giao và dòng liên kết nợ, chi, tem. Theo dõi giao thiếu | Trắng |
| `storage_locations_gieogieo{q}/{id}`<br>`refill_rules_gieogieo{q}/{id}` | Firestore | Q D T47 | Q P T29 | điểm | Giữ cấu hình kệ, mức tối thiểu và nơi cấp theo điểm | Trắng |
| `prep_ingredient_locks_gieogieo{q}/{itemId}`<br>`prep_shortage_recons_gieogieo{q}/{id}` | Firestore | U P Q T37,42 | U P Q E, L fetchSalesRange đọc bù | điểm | Giữ khoá cân và vụ bù, thêm mốc tiếp tục theo mẻ | Trắng |
| `label_reprints_gieogieo{q}/{id}`<br>`checklist_activity_logs_gieogieo{q}/{id}` | Firestore | P T23,27 | P Q T50 | điểm | Giữ nhật ký, chuyển dọn theo hạn lưu đã duyệt về máy chủ | Trắng |
| `ledger_day_summaries_gieogieo{q}/{stock hoặc prep hoặc met}_{d}` | Firestore | Q T49 | P Q | điểm | Giữ, tạo từ sổ mới theo ngày có sửa, không chờ mở kho | Tạo lại |
| `prep_forecasts_gieogieo{q}/{d}_{prepId}` | Firestore | Q savePrepForecast | Q loadPrepForecasts | điểm | Đổi thành kết quả có ngày lập và phiên đầu vào, chỉ tính khi đủ mẫu | Tạo lại |
| `recipes_gieogieo/{id}`<br>`topping_recipes_gieogieo/{id}`<br>`recipe_history_gieogieo/{id}`<br>`prep_recipe_history_gieogieo/{id}` | Firestore | Q T48 | P Q L theo loại | Gieo | Giữ công thức và lịch sử mới. Ban hành đồng bộ với mã bán, có hiệu lực theo thời gian | Trắng |
| `price_history_gieogieo/{id}` | Firestore | Q T48 | Q L A E T75 | Gieo | Giữ một lịch giá, phát thông báo cho từng quán, lưu hiệu lực và đơn vị | Trắng |
| `recipe_suggestions_gieogieo/{id}` | Firestore | Q addRecipeSuggestion | Q thApDungDeXuat | Gieo | Bỏ tự đề xuất khi chưa có mẫu. Sau này lập đề nghị kèm mẫu mới và chủ duyệt | Nghỉ |
| `packaging_presets_gieogieo/{size}`<br>`packaging_item_overrides_gieogieo/{món}`<br>`packaging_rules_gieogieo/{id}` | Firestore | Q savePackagingPreset, savePackagingItemOverride, savePackagingRule | P Q L T04 | Gieo | Giữ quy cách, ngoại lệ, luật. Chốt phiên dùng chung khi tính giá và trừ thật | Trắng |
| `packaging_rules_config_gieogieo/current`<br>`packaging_bagging_rules_gieogieo/current`<br>`packaging_bagging_table_gieogieo/current` | Firestore | Q savePackagingRulesConfig, savePackagingBaggingRules, savePackagingBaggingTable | P Q L T04 | Gieo | Giữ địa chỉ. Chốt thứ tự ưu tiên, không cùng trừ túi theo hai luật | Trắng |
| `prep_vessels_gieogieo/{id}`<br>`ingredient_original_packs_gieogieo/{id}` | Firestore | Q submitVessel, originalPackSave | P Q C E T36,79 | Gieo | Giữ bì và quy cách, nhập và cân lại trước giao việc tự động | Trắng |
| `waste_reasons_gieogieo/{id}`<br>`shift_checklists_gieogieo/{id}` | Firestore | Q addWasteReason, addShiftChecklist | P T27,38 | Gieo | Giữ lý do và mẫu công việc mở, đóng, có phiên áp dụng | Trắng |
| `checkout_side_effects_gieogieo{q}/{bill}` | Firestore | P T13 | P | điểm | Đổi thành tài liệu cha và jobs/{việc} có trạng thái, người nhận, hiệu lực, lần thử, kết quả | Tạo lại |
| `loyalty_bill_effects_gieogieo/{bill}`<br>`stamp_free_redemptions_gieogieo/{bill}` | Firestore | P T20 | P | Gieo | Giữ dấu riêng từng tác động theo điểm, phiên, bill, lần đổi. Liên kết sổ mới | Trắng |
| `loyalty_pending_retry_gieogieo/{bill hoặc nobill}_{kind}` | Firestore | P T21 | P, bên nhận khác chưa rõ | Gieo | Gộp vào jobs của bill để biết việc nào chưa trả | Nghỉ |
| `customer_ac_cache_gieogieo/current`<br>`assist_profile_effects_gieogieo{q}/{id}`<br>`sales_assist_logs_gieogieo{q}/{id}` | Firestore | P T19,22 | P Q | đệm chung Gieo, hai nhánh sau theo điểm | Ngừng đệm toàn bộ và học từ danh bạ | Nghỉ |

### Firestore · cảnh báo và máy chủ

| Đường dẫn | RT hay Firestore | Ai ghi | Ai đọc | Dùng chung? | Giữ hay đổi và lý do | Xử lý dữ liệu cũ |
|---|---|---|---|---|---|---|
| `alerts_gieogieo{q}/{id}` | Firestore | P Q U M T35,45,61 | M Q P A13 E | điểm | Giữ status và liên kết sự kiện, tách đã đọc với đã xử lý | Trắng |
| `duty_config_gieogieo/current` | Firestore | Q U T45 | U Q | Gieo | Giữ chính sách chung. Trạng thái sẵn sàng của máy kiểm riêng mỗi quán | Trắng |
| `duty_cases_gieogieo{q}/{id}`<br>`duty_tasks_gieogieo{q}/{id}`<br>`duty_verify_undo_gieogieo{q}/{id}` | Firestore | U P Q A T45,71 | P Q U A13 (vụ, việc) | điểm | Giữ vụ, hạn, quyền phản đối và bản hoàn có thế hệ | Trắng |
| `duty_digests_gieogieo{q}/{d}`<br>`duty_digests_gieogieo{q}/_automation_config` | Firestore | U T44, Q T67 | Q P A | điểm | Giữ báo cáo ngày và cài đặt. Cho phép chạy thật sau khi kiểm máy | Trắng |
| `duty_digests_gieogieo/_fleet` | Firestore | A T68,73,76 | A/clock run | Gieo | Giữ một lịch thức toàn hệ, dựng từ danh sách điểm mới | Tạo lại |
| `A`<br>`A/jobs/{id}`<br>`A/errors/{id}`<br>`A/sources/{id}`<br>`A/days/{d}` | Firestore | A T68–73 | A Q V | điểm | Giữ nhịp, hàng đợi, lỗi, chỉ mục nguồn và tóm tắt vận hành. Thêm phiên và ngày chạy thành công | Tạo lại |
| `A/cases/{id}`<br>`A/cases/{id}/history/{revision}`<br>`A/dependents/{khoá}/alerts/{id}` | Firestore | A T70–71 | A Q V | điểm | Giữ lịch sử từng vụ và quan hệ cảnh báo | Tạo lại |
| `E2`<br>`E2/requests/{id}`<br>`E2/tasks/{id}`<br>`E2/devices/{id}` | Firestore | Q C E A T67,75–80 | C E Q A | điểm | Giữ trong chế độ quan sát, máy phải nhận cấu hình mới | Trắng |
| `E2/measurements/{id}`<br>`E2/measurement_locks/{id}`<br>`E2/operations/{id}`<br>`E2/unit_checkpoints/{id}`<br>`E2/checkpoints/{id}`<br>`E2/evidence/{id}` | Firestore | C E T80–81 | E C Q | điểm | Giữ chống áp cân hai lần. Chỉ lệnh có người nhận hợp lệ mới được tác động kho | Trắng |
| `E2/cases/{id}`<br>`E2/controls/{id}`<br>`E2/decisions/{id}`<br>`E2/audits/{id}`<br>`E2/shift_links/{id}/cases/{caseId}`<br>`E2/item_links/{id}/cases/{caseId}` | Firestore | E T77–81 | E Q A | điểm | Giữ nguồn quyết định và liên kết cần đánh giá lại | Tạo lại |
| `E2/prep_reviews/{id}`<br>`E2/prep_track/{id}`<br>`E2/models/prep_policy`<br>`E2/mixups/{id}`<br>`E2/mixup_watch/{id}`<br>`E2/alert_reviews/{id}`<br>`E2/sub_reviews/{id}` | Firestore | E T78 | E Q | điểm | Giữ rà soát, chưa cho tự sửa tới khi kiểm đủ dữ kiện | Tạo lại |
| `E2/obs/{id}`<br>`E2/obs_weeks/{id}`<br>`E2/model_versions/{id}`<br>`E2/models/current`<br>`E2/models/params`<br>`E2/models/obs_sync` | Firestore | E T82 | E Q | điểm | Giữ nơi lưu, bỏ toàn bộ học cũ kể cả mốc đồng bộ và tham số | Tạo lại |

### Chung và ngoài phạm vi dọn

| Đường dẫn | RT hay Firestore | Ai ghi | Ai đọc | Dùng chung? | Giữ hay đổi và lý do | Xử lý dữ liệu cũ |
|---|---|---|---|---|---|---|
| `customers/{sđt}`<br>`customer_adjust_logs_gieogieo/{id}` | Firestore | P T20,22 và M T63 ghi khách, M ghi log | M P và quán khác | liên quán, log của M | Giữ nguyên cả trường, cấu trúc và lịch sử. Gieo mới chỉ nhận diện khi cần, không đưa số cũ vào tính, không quét đặt lại | Chung |
| `rewards/{id}` | Firestore | quản trị thưởng chưa kiểm chứng | pos.html syncRewardsToRT, PosX.html loadDiscountCodes | liên quán | Giữ nguyên, không chép chương trình cũ vào cấu hình Gieo | Chung |
| `rewards_mirror` | RT | pos.html syncRewardsToRT | index.html loadRewards | ngoài Gieo riêng | Giữ phản chiếu cho kênh khách | Chung |
| `bank_confirmations/{orderId}` | RT | dịch vụ ngoài T09, POS xoá T10, Q dọn T50 | POS theo mã, Q T50 | liên quán | Giữ nguyên tuyệt đối, không đưa vào công cụ dọn hay khôi phục hàng loạt | Chung |
| `kiosk_config` | RT | PosX.html kcSaveAndApply | PosX.html kcLoadFromFirebase, kiosk.html startListeners | liên quán | Giữ nguyên. Không tạo mặc định từ Gieo | Chung |
| `may_duoc_duyet/{id}`<br>`cau_hinh_bao_mat/ma_quan_ly` | Firestore | X và M T64 | M X | quản trị dùng chung | Giữ vòng đời máy và mã. Không chuyển sang PIN nhân viên | Chung |
| `gau_noel_2026/{sđt}`<br>`gau_noel_2026_kho/{quán}`<br>`gau_noel_2026_kho/_cfg` | Firestore | H T65 | H M | liên quán | Giữ sự kiện đang có. Cấm chạy H xoaHet để khởi tạo | Chung |
| `gau_noel_2026_kiosk/xofa`<br>`session_display_xolifa/state` | RT | H và POS XOFA | H màn hình phụ | XOFA | Giữ đồng bộ hiển thị riêng | Chung |
| `so_doanh_thu_ghi/{quán}_{d}` | Firestore | S/index ghi | M soDoanhThuTrangThai, trang ghi bù | liên quán | Giữ xác nhận theo ngày. Với Gieo chặn ngày trước mốc ở cả HTTP và giao diện | Tách |
| `order`<br>`orders/{yyyy}/{mon}/{dd}`<br>`menu` | RT | POS The Cafe 33 | M tcLegacyOrders, tcFetchDay, mcReadEditor, S/index donTC33 và doanhThuNgay | TC33 | Giữ nguồn riêng và cách tính cũ | Chung |
| `orders_archive/{yyyy}/{mon}/{dd}` | Firestore | hệ TC33 | M tcFetchDay, S/index donTC33 | TC33 | Giữ lưu trữ | Chung |
| `orders_xolifa/{mon}/{dd}`<br>`menu_xolifa`<br>`menu_togo_xolifa`<br>`toppings_xolifa` | RT | hệ XOFA | M xoFetchDay, mcReadEditor, S/index donXofa đọc bill | XOFA | Giữ doanh thu và giá vốn riêng | Chung |
| `orders_xolifa_archive/{mon}_{dd}_{yyyy}` | Firestore | hệ XOFA | M xoFetchDay, S/index donXofa | XOFA | Giữ lưu trữ | Chung |
| `bedBookings/{yyyy}/{MM}/{dd}`<br>`nhac_tc33` | RT | hệ TC33 và N T66 | M N T66 | TC33 | Giữ lịch bed và nhạc | Chung |
| `employee_shifts_tc33/{id}`<br>`employee_shifts_xofa/{id}`<br>`work_schedules_tc33/{id}`<br>`work_schedules_xofa/{id}`<br>`hr_settings_tc33xofa/current` | Firestore | M writeShift, writeSchedule và phần nhân sự | M STORES, readPayroll | TC33 hoặc XOFA | Giữ giờ và quy tắc hai quán | Chung |
| `off_days_tc33xofa/{d}`<br>`revenue_targets_tc33xofa/months`<br>`revenue_targets_tc33xofa/breakeven` | Firestore | M writeOffDays, cấu hình, mcSave | M readOffDays, TARGET_DOC, BE_DOC | TC33 và XOFA | Giữ nghỉ, mục tiêu, hoà vốn và giá vốn riêng | Chung |
| `expenses_tc33/{id}`<br>`expenses_xofa/{id}`<br>`expense_sums_tc33xofa/{quán}_{ym}` | Firestore | M T57 | M T57 | TC33 và XOFA | Giữ chi và tổng | Chung |
| `expense_config_tc33xofa/categories`<br>`expense_config_tc33xofa/assets`<br>`expense_config_tc33xofa/cash`<br>`cash_receipts_tc33xofa/{quán}_{d}` | Firestore | M T57–58 | M T57–58 | hai quán, mốc tiền cần chú ý | Giữ, M readCash lọc riêng Gieo từ ngày kích hoạt từng điểm, không đẩy mốc chung | Chung |
| `book_closings_tc33xofa/{quán}_{ym}`<br>`month_inputs_tc33xofa/{quán}_{ym}` | Firestore | M closeMonthTcx và màn nhập tháng | M readMonthClose, watchClosings | TC33 và XOFA | Giữ cách chốt và khoản nhập tay | Chung |
| `.info/serverTimeOffset`<br>`.info/connected` | RT | Firebase | U _ueClockReady, D REG.rt | hệ thống | Giữ giờ máy chủ, không dùng đồng hồ máy để quyết định ghi đè | Chung |

### Ngoài hai cơ sở dữ liệu

| Đường dẫn | RT hay Firestore | Ai ghi | Ai đọc | Dùng chung? | Giữ hay đổi và lý do | Xử lý dữ liệu cũ |
|---|---|---|---|---|---|---|
| `Firebase Auth` | Ngoài | dịch vụ đăng nhập | P Q M X T02,64 | liên quán | Giữ tài khoản. Thêm quyền ghi riêng Gieo phía máy chủ | Chung |
| `Google Sheets theo cấu hình so và chung` | Ngoài | S/index ghiTab | chủ và tab tổng | liên quán | Giữ file, dòng, công thức và tab cũ. Cấm ghi bù đè thời kỳ trước | Tách |
| `receiving_photos_gieogieo/{phiếu}/{ảnh}`<br>`prep_vessels/{id}/{ảnh}`<br>`ingredient_original_packs/{id}/{ảnh}` | Ngoài | POS/receive poReceiveUploadPhotos, Q vesselHandleImageFile, originalPackPickImage | Q P | Storage, hai gốc sau không có hậu tố | Đổi khoá ảnh mới để chứa điểm khi cần, phiên và mã ảnh. Không ghi đè URL, không xoá cả thư mục | Tách |
| `gieo_ls_store_v1`<br>`pos_printer_layout_cache`<br>`prepSugHist_v1`<br>`prepSugLead_v1`<br>`salesAssistStats_gieogieo`<br>`appFeeSettings_gieogieo` | Ngoài | P POS_LS_THEO_QUAN, Q syncAppFeeFromCloud | P Q | máy | Xoá riêng đệm Gieo khi đổi phiên kể cả giữ nguyên gg01, kiểm lại cài đặt máy in | Nghỉ |
| `gieo_store_v1`<br>`pos_pending_checkout_v1`<br>`pendingArchiveDays_pos`<br>`lastArchiveRun_pos`<br>`lastCleanup_pos`<br>`pos_loyalty_pending_v1`<br>`dwPending_pos`<br>`gieo_prepStartScanState_v1` | Ngoài | P T01,07,18,21,37,38 | P | máy | Chốt hết việc thật, lưu bằng chứng, chặn phát lại. Đặt khoá mới theo điểm và phiên | Nghỉ |
| `ue_dup_recovery_gieogieo__…`<br>`ue_verify_undo_gieogieo__…`<br>`gieo_engine2_device_…` | Ngoài | U C T34,45,79–80 | U P C | máy | Kiểm cả hộp gửi dở, cấp lại nhận diện Gieo, không dùng kết quả cũ | Nghỉ |
| `lai_lo_hist_v1_…` | Ngoài | L _histColl | L ensurePriceHistory, ensureRecipeHistory, ensurePrepRecipeHistory | máy | Bỏ lịch sử đệm khi chuyển phần tính về máy chủ, cấm tự khôi phục từ máy | Nghỉ |
| `mg_rev_cache_v4`<br>`mg_cash_cache_v3`<br>`mg_pl_cache_v1` | Ngoài | M T54,56,58 | M | máy nhiều quán | Đổi khoá phần Gieo và kết quả gộp. Giữ phiên đăng nhập và số của hai quán | Tách |

### Phần mới đề xuất, cùng phạm vi Gieo

| Đường dẫn | RT hay Firestore | Ai ghi | Ai đọc | Dùng chung? | Giữ hay đổi và lý do | Xử lý dữ liệu cũ |
|---|---|---|---|---|---|---|
| `stores_gieogieo/{điểm}/runs/{phiên}` | Firestore | chủ qua máy chủ | P Q M A S | điểm | Đợt vận hành, ngày bắt đầu, trạng thái khoá, mã bản được phép. Con trỏ nằm trên stores | Chỉ tạo mới |
| `employees_gieogieo/{người}/assignments/{điểm}_{từ ngày}` | Firestore | M qua máy chủ | P M T24,60,84 | mới riêng Gieo | Chỉ tham chiếu mã người, phân công, quyền, đơn giá và hiệu lực khai mới. Không sửa cấu trúc hồ sơ chung | Chỉ tạo mới |
| `quyen_loi_gieogieo/{sđt}` | Firestore | T20 qua máy chủ | P M phần Gieo | Gieo | Một số dư mới, phát sinh cùng dấu từng bill trong một giao dịch. Không cộng với customers | Chỉ tạo mới |
| `pl_dirty_gieogieo/{điểm}/days/{d}` | Firestore | nơi ghi và T83 | T83, M | điểm | Ghi phiên nguồn, ngày, hạn, lỗi, số lần thử, đã tính đến đâu. Không xoá dấu mới bằng kết quả cũ | Chỉ tạo mới |
| `payroll_months_gieogieo{q}/{ym}/people/{người}`<br>`payroll_months_gieogieo{q}/{ym}/people/{người}/days/{d}` | Firestore | T84 và chủ duyệt ở M | T83 T84 M | điểm | Công ngày, căn cứ tính, điều chỉnh và trạng thái duyệt. Tách ghi chú nội bộ khỏi bản phát nhân viên | Chỉ tạo mới |
| `book_closings_gieogieo{q}/{ym}/revisions/{lần}` | Firestore | T84 | M chủ | điểm | Bản chốt bất biến từng lần. Tài liệu tháng trỏ lần đã duyệt | Chỉ tạo mới |

### Những chỗ phải đổi cùng lần

1. **Đơn và tiền.** Theo M `ggFetchDay`, `ggAddOrder`, S/index `donGieo` và S/core `gopDon`, `tinhGieo`, RT không có năm trong đường dẫn. Khi gộp trùng khoá, RT thắng, đơn thiếu `date` vẫn có thể lọt. S cộng `total`. Giữ `date` dạng dd/mm/yyyy, `time`, `total` đã gồm bán thêm, `method`, `items`, `splitGroups`, `addons`, thông tin CK. Thêm `storeId, runId, businessDate, revision, status, recipeVersion, priceVersion`. Cùng sửa P, M, B, L và S cho Gieo để chỉ tính đơn đủ phiên, đúng ngày, đã thanh toán, chưa huỷ. Trùng mã lấy phiên sửa cao nhất kể cả dấu huỷ, xung đột cùng phiên phải báo. Không tự hiểu đơn thiếu ngày là hôm nay. Chỉ một tập bill được tính, RT và archive là hai giai đoạn lưu của cùng dữ liệu. Ví dụ nhóm tiền mặt 30 nghìn, CK 20 nghìn, thêm CK 5 nghìn cho ra doanh thu 55 nghìn, tiền mặt 30 nghìn, CK 25 nghìn, huỷ toàn bộ thì cả ba về 0.
2. **Tiền mặt và Sheets.** Giữ `ownerReceipt, postCloseBills, postCloseCashPending`, thêm mã bill và lần sửa trên từng khoản bù. M `readCash, writeCashReceipt, sdtTuGhi, sdtGhi` tách ngày bán khỏi lúc nhận. Giữ tự ghi khi chủ xác nhận lần đầu cho ngày đã qua. Nếu xác nhận hôm nay thì lập việc chờ sang ngày sau, chỉ sau xác nhận của chủ. S/index `ghi, ghiTab` đọc đúng phiên, tra dòng ngày trước khi ghi lại, kiểm tra kết quả sau ghi, chỉ đánh dấu thành công khi khớp. Nếu đã ghi rồi có sửa, M hiện chênh để chủ duyệt ghi lại. Tách mã yêu cầu theo quán, ngày, lần sửa ngay trong `so_doanh_thu_ghi`. Khoá ghi bù trước ngày D ở cả M, `ghi_so_doanh_thu.html` và S, giới hạn hiện tại theo `cau_hinh.json/toiDaNgay` là 400 ngày. Không ghi đè dòng hai thương hiệu khác.
3. **Sổ ngày.** Giữ trường `L plTomTatNgay` gồm `date, doanhThu, giaVon, phiKenh, haoHut, bienPhiKhac, luong, chiPhiCoDinh, khauHao, tongChiPhi, lai, laiTruocKhauHao, hoaVon, bienDongGop, mucTinCay` và các dấu kiểm lương, đá, cờ ước tính. Thêm phiên, lần tính, nguồn còn thiếu, giờ hoàn tất. Tính từ bill, giá và công thức tại lúc bán, hao hụt đã đối chiếu, công thực, chi được duyệt, phân bổ và khấu hao. Chi mua hàng ra tiền không tự cộng lần nữa vào giá vốn, đá không tính hai lần. Không dùng giá mặc định cũ khi thiếu kỳ đầu. Lỗi đọc khác số 0. `pl_book/days` là bản gộp có thể dựng lại, giới hạn cửa sổ theo dung lượng, kỳ cũ đọc `pl_days` qua M `readPlBook, readPlDays`. Tắt T51, T53, T56 phía trình duyệt, kể cả `billLivePL`. Khi có bill mới, M hiển thị doanh thu trực tiếp và giờ số lãi gần nhất. Một nút yêu cầu tính lại, không có nút ghi số do máy xem tính.
4. **Công và tháng.** M `STORES, HR_STORE_IDS, readPayroll, gieoHoursByEmployee` cần nhánh xử lý riêng cho danh sách điểm Gieo. Xếp lịch tại M theo `Q scheduleDocId`, tính công theo ca thực và điều khoản mới ở ngày có hiệu lực. Thiếu lịch, trùng ca, thiếu giờ ra hoặc đơn giá thì hiện người cần xử lý. Tách công vào lãi, thưởng, phạt đã duyệt, quán chịu và thực nhận. Chênh có ảnh hưởng lãi quay về đúng ngày hoặc kỳ một lần. M `readMonthClose, watchClosings, tkCard` giữ các trường `monthKey, closedAt, closedBy, lai, laiTruocKhauHao, doanhThu, giaVon, haoHut, bienPhiKhac, luong, chiPhiCoDinh, khauHao, tongChiPhi, soNgay, soNgayLo`. Thêm phiên sổ, trạng thái, số ngày thiếu, số lương duyệt và liên kết chi tiết. Chốt Gieo gọi T84, cách chốt `closeMonthTcx` giữ riêng.
5. **Khách và người dùng chung.** T20 và T63 chạm số dư chung. Đặt lại trên `customers` sẽ hại quán khác. Giữ định danh chung, hoạt động Gieo mới chỉ dùng `quyen_loi_gieogieo`. POS/customers và M `readCustomer, writeCustomerCounts, expireCustomers` phải có phạm vi rõ, không cộng chéo hay cho thao tác hàng loạt chung chạm sổ Gieo. Không dùng điểm cũ để đổi ly mới. Trước mở bán phải chốt cách thông báo và xử lý cam kết cũ riêng. Tương tự, một người làm hai nơi giữ danh tính, không mặc nhiên có quyền Gieo hoặc lấy mức lương cũ. T64 và tài khoản chung vẫn nguyên.
6. **Nhánh ít người xem.** Bỏ hoặc thay các bộ đệm và sổ trùng trong bảng. Với K, tem, khoá, dấu đảo và lô, thay nội dung, quyền ghi, cách chống lặp nhưng giữ địa chỉ vì U và các hàm máy chủ phải cùng thấy một tem. Đổi tên riêng từng đầu dễ khiến một lần trừ bị áp hai lần. Không mở đường đọc dự phòng về hệ cũ.

### Quán thứ hai trở đi

- `functions/automation/stores.json` chỉ có `gg01`. A/index đăng ký theo từng điểm 13 nguồn của `A/quy tắc kinds` gồm `alerts, duty_cases, stock_transactions, prep_transactions, stock_containers, prep_batches, inventory_items, stock_counts, purchase_orders, expenses, daily_openings, daily_closings, duty_tasks`. Còn 7 đường nghe cho việc, ca, giá, yêu cầu, hồ sơ, cân và cấu hình, dùng chung đồng hồ T73. Chưa có nguồn trực tiếp cho RT O trong danh sách trên. M `gieoStores` thấy điểm mới không có nghĩa là máy chủ đang phục vụ nó. M `SDT_QUAN` và S/index `ghi` theo `functions/sodoanhthu/cau_hinh.json/so` mới có tc33, xofa, gg01.
- **Lỗi tiềm ẩn trước gg02.** `A/quy tắc collection` ghép hậu tố theo điểm và `A/engine createEngine` có phép đổi chuỗi kết thúc bằng `_gieogieo`. Trong khi đó D `FS_G` để giá chung. T75 sẽ nghe nhầm `price_history_gieogieo__gg02` nếu chỉ thêm tên quán. Dùng cùng quy tắc D trên máy chủ, nghe giá chung một lần rồi giao việc theo các điểm liên quan. Kiểm cả bì, nhân viên, chính sách, đánh dấu lãi, ảnh, quy tắc nguyên liệu và đường dẫn lồng. P nạp `unit_engine2_store_v5.js` còn Q nạp `unit_engine2_store_v1.js` theo thẻ script. Đưa về cùng hợp đồng đã kiểm thử trước khi bật ghi.
- **Mỗi lần mở điểm** khai báo mã duy nhất khi chưa hoạt động, tạo phiên trắng, bổ sung danh sách máy chủ, quyền, chỉ mục, lịch, đường nghe RT, đích Sheets và M. Chủ triển khai rồi thử nội dung QR theo `D ckCode`, nhận tem, công, lãi, ghi sổ và cảnh báo ở hai điểm cùng lúc. Dùng cùng mã bill giả và mã hàng để bắt lỗi lẫn điểm. Chỉ bật điểm sau khi thấy nhịp máy chủ và số đúng. `D seedNewStore, catalogSync, STATE_FIELDS` chỉ được chia sẻ thuộc tính danh mục do hệ mới công bố. Không sao chép tồn, tem, học máy hoặc thiết lập từ hệ cũ.

## 4. Kế hoạch ngày đổi hệ

**D là ngày đầu tháng theo giờ Việt Nam sau một kỳ đã đối soát.** Dùng cùng mốc cho các điểm Gieo đang chạy vì menu, giá và chính sách dùng chung. Chủ dự án quyết định đi tiếp và tự triển khai. Các bước dưới đây là hướng dẫn cho đợt sau.

| Thời điểm | Việc theo thứ tự | Chỉ đi tiếp khi |
|---|---|---|
| Trước D ít nhất một tuần | Liệt kê mọi máy, tab, phiên bản, người ghi, lịch chạy và dịch vụ ngoài. Thử bằng dữ liệu giả trong môi trường tách biệt. Lập danh sách cho phép dọn theo mục 3, in trước số bản ghi từng điểm, nhánh con và ảnh. Tập khôi phục. | Có người chịu trách nhiệm đối chiếu tiền, kho và quyền. Không một nhánh chung nào lọt danh sách. |
| Trước D | Chủ đưa lên trước các kiểm tra quyền, chốt chặn máy chủ, công cụ dọn, chỉ mục, M và S hiểu mốc đổi, phiên bản mới ở trạng thái khoá. Giữ đường đang chạy tới lúc đóng. Tắt mọi công cụ cũ có thể tự dọn dữ liệu chung. | Hai thương hiệu kia chạy bình thường. Đã thử cả bản cũ còn mở và thiết bị ngoại tuyến. |
| Ca cuối D−1 | Ngưng nhận đơn mới, giải quyết QR và nhóm còn chờ, đối chiếu tiền thực với bill, gửi hết hàng đợi, xử lý nhận hàng, mẻ, kiểm đếm, đóng ca, chốt sổ cũ riêng. Ghi mốc giờ và người ký. | Không còn tiền đã thu chưa rõ bill, giao dịch chưa gửi, khoản cần hoàn hay ca dở. Nếu còn thì hoãn. |
| Đóng ghi | Khoá máy khách Gieo cũ, dừng lịch và bộ xử lý cũ riêng Gieo, chờ lượt còn chạy kết thúc. Chặn cả hàng đợi, lệnh HTTP Gieo, tác vụ lưu trữ và quá trình học. Giữ nguyên dịch vụ CK và các quán khác. | Thử ghi, xoá, ghi nhiều đường cùng lúc và phát lại từ máy cũ đều bị bác tại máy chủ. Không còn lượt máy chủ cũ có thể ghi muộn. |
| Sao lưu cuối | Lưu ra nơi riêng chỉ đọc có phân quyền. Gồm RT, tài liệu và nhánh con Firestore, ảnh liên quan, danh sách phiên bản ứng dụng, quyền, cấu hình cũ để phục hồi riêng. Ghi số lượng, tổng kiểm, tiền theo kênh, số tem từng trạng thái. Thử đọc và phục hồi vào nơi thử. | Chủ ký bản kê và phép thử phục hồi. Không dùng bản sao này để khởi tạo 2.0. |
| Dọn một lần | Dùng công cụ chỉ cho phép đúng đường theo bản kê và kiểm tra mốc khoá mỗi lô. Dọn đệ quy cả tài liệu con, kể cả con không còn cha. Giữ chốt điều khiển ngoài tập bị dọn. Ghi tiến độ, kiểm lại sau từng lô. | Không còn tài liệu cũ có thể được đọc trên nhánh dùng lại, kể cả dấu thử lại. Số và quyền hai quán khác không đổi do thao tác dọn. |
| Khởi tạo | Chủ kích hoạt bản máy chủ mới ở chế độ chuẩn bị, công bố M, Q và POS đồng bộ. Khai mới điểm, giá, định lượng, lịch, quyền, quy tắc, cấu hình in, quỹ thực kiểm. Kiểm hàng tại quầy, lập phiếu đầu có căn cứ và cấp tem mới. | Không nhập số tồn từ sổ cũ. Quét lại từng loại tem, đối chiếu số thực, không tính phiếu kiểm đầu thành chi mua mới. Máy nhận đúng phiên, không đọc đệm cũ. |
| Mở bán | Mở bộ xử lý bắt buộc, chạy rà đầu kỳ, thử quyền và kết nối. Kiểm mã QR, bộ nghe và PIN ở môi trường thử trước. Chủ mở bán, giám sát giao dịch thật đầu tiên theo từng kênh. E2 chỉ quan sát. | Tiền, đơn, kho, quyền lợi, ca và số M khớp. Không tạo xác nhận giả hay bill thử trên dữ liệu thật. |
| D, D+1 và cuối tháng đầu | So bill thường, tách nhóm, thêm, huỷ với sao kê, két, tem, chi phí, giờ, Sheets. Kiểm tra ngày tự lên khi Q đóng hẳn, đối chiếu phiếu lương và chốt tháng tại M. | Mỗi khoản chưa khớp có mã, người nhận và hạn xử lý. Chưa bật tự điều chỉnh nếu còn lỗi. |

### Chặn máy cũ và sự kiện đến trễ

- Bản mới dùng dịch vụ ghi Gieo kiểm quyền, máy đã cấp phép và phiên còn mở. Cấm máy khách ghi trực tiếp các nhánh nghiệp vụ Gieo cũ, gồm xoá và ghi gộp từ nút cha. Kiểm tra quyền RT từ gốc và mọi quy tắc Firestore có thể cấp quyền rộng. Dịch vụ kiểm lại phiên khi nhận và ngay trước ghi. Không tin trường phiên do trình duyệt tự khai, không dựa vào tải lại trang, thay tên file hay xoá bộ nhớ. Giữ luồng CK trực tiếp đúng T08–11, không thay tài khoản đăng nhập chung.
- Cấp phép phiên mới qua máy chủ sau khi đối chiếu máy. Gỡ ứng dụng cũ khỏi máy được dùng lại sau khi chốt hết việc. Nếu máy cũ vẫn có thể ghi phần chung bằng cùng quyền, phải cách ly máy đó và kiểm lại đường ghi trước D. Không khoá hàng loạt tài khoản hoặc thay quyền của hai quán để xử lý riêng Gieo.
- Ghi và xoá hàng loạt **có thể phát sự kiện** T68, T75–81. Khi khoá, người xử lý phải bỏ qua có ghi nhận, không ném lỗi khiến việc dọn chạy lại vô hạn. Kiểm tra cả dữ liệu trước xoá và sau ghi, phiên, mốc sự kiện, nguồn dọn và trạng thái quán. Sự kiện không có phiên hợp lệ không được tính kể cả khi đến sau mở lại. Lượt máy chủ đặc quyền phải có chốt riêng vì chặn máy khách không dừng nó. Khi mở, phát duy nhất danh sách việc khởi tạo từ dữ liệu mới. Không quét lịch sử cũ.

### Quay lại

- **Trước khi dọn** giữ quầy đóng, huỷ chuyển, kiểm trạng thái quán, nối lại đúng phiên cũ và bộ xử lý cũ sau khi hết lệnh treo.
- **Đã dọn nhưng chưa có nghiệp vụ thật mới** khoá cả hai, giữ bản lỗi để kiểm tra, phục hồi đúng phần Gieo từ bản kê cuối, đối chiếu từng tổng, trả về đồng bộ phiên bản máy và máy chủ cũ. Không đè nhánh chung hoặc phát lại xác nhận CK.
- **Đã nhận tiền hoặc phát sinh giao dịch thật mới** dừng bán ở điểm lỗi, giữ bằng chứng từng khoản, khoá tự sửa, giữ nguyên số đã thu. Ưu tiên lùi bản ứng dụng tương thích cùng phiên dữ liệu hoặc sửa tiến về trước rồi chạy bù theo mã. Không khôi phục đè bản trước D. Nếu buộc phải quay lại hệ cũ, chủ ký đối chiếu từng giao dịch phát sinh, lập bút toán bù đúng một lần ở hệ được chọn, đối chiếu lại tiền, tem, công và quyền lợi trước khi mở. Tuyệt đối không chạy hai hệ bán cùng lúc.

## 5. Các đợt làm

Đây là thứ tự phát triển trên môi trường thử. **Không sửa file JS đã phát hành.** Các tên mới dưới đây là đề xuất cho đợt triển khai sau. Khi làm phải lấy số tiếp theo của phiên bản mới nhất, cập nhật đồng bộ thẻ nạp, đường nạp lại khi lỗi và bản dùng trên máy chủ. Giữ nguyên ứng dụng cũ tới ngày chuyển.

| Đợt | Việc và file dự kiến chạm tới | Thử và điều kiện qua đợt |
|---|---|---|
| 1 · Vỏ và mẫu đối chiếu | Trong `Posgieo 2.0/chay_thu/`, dùng `thu_quanlygieo_moi_v1.html` làm tham chiếu, tạo mẫu kế tiếp. Dựng Đặt hàng, Kho, Món và ưu đãi, Cài đặt. Mẫu riêng cho Manage gồm Lịch, Ngày thiếu, Bảng lương, Tổng kết tháng và tình trạng tác vụ. | Dùng dữ liệu giả trên màn hẹp và rộng. Từ tháng thiếu công mở đúng ca, sửa, trở về đúng điểm và tháng. Hiện rõ số tạm, số chốt, lần chạy cuối và việc lỗi. |
| 2 · Đường dẫn, quyền, phiên | `data_access.v10.js`, cấu hình quyền RT và Firestore, `functions/automation/index.js`, `stores.json`, mô-đun kiểm phiên mới, ứng dụng POS và Quản lý mới. Chốt hợp đồng mục 3 trước khi nối quầy. | Tạo gg01 và gg02 trắng. Thử máy cũ ghi, xoá, phát lại, sửa trường phiên. Giao dịch phải bị từ chối. Không chạm khách, tài khoản, QR, kiosk và quán khác. |
| 3 · Đơn, tiền và tem | POS mới, bản kế của `js/posgieo/pos_thanh_toan.v2.js` và các mô-đun ở T01–45, `unit_engine.v23.js` và bản máy chủ đồng bộ, dịch vụ tiếp nhận đơn và xử lý kho. Làm nhận, nấu, quét, bán, thêm, hoàn, quyền lợi, bàn giao và lưu trữ. | Đặt 4, nhận 2 rồi 2, gửi trùng vẫn đúng 4. Thử huỷ khi trừ dở, QR thường và nhóm, PIN sai hoặc chưa vào ca, mất mạng giữa hai lần ghi, in lỗi, hết ngày, lệnh cũ tới muộn. Phải qua toàn bộ B1–B16. |
| 4 · Số ngày và tháng | `functions/automation/so_ngay.js`, `ket_thang.js` mới, bản tính kế `lai_lo.v8.js` tách khỏi trình duyệt, `bill_live.v2.js`, `manage.html`, `functions/sodoanhthu/index.js`, `core.js`, `cau_hinh.json`, `ghi_so_doanh_thu.html`. Nối đồng thời các đường ghi ở T51–62. | Chạy giả lập đủ tháng, đóng cả Q và M suốt lúc máy chủ tính. Mở M kiểm mỗi ngày, giờ công, lương, lãi, tiền, số sau khấu hao. Thử nghỉ, thiếu ca, mua đá, bill bù, sửa chi qua kỳ, mất phản hồi Sheets, cuối năm. Chốt hai lần đồng thời chỉ có một bản. Số TC33, XOFA không thay đổi với cùng đầu vào. |
| 5 · Cảnh báo, giao cân | `functions/automation/{index,clock,queue,worker,engine,engine2,errors}.js` là vị trí hiện tại. Tạo bản kế cho mã đã phát hành, đồng bộ `shared/`, `gieo_automation.v4.js`, `gieo_automation_pos.v4.js`, `unit_engine2_store_v6.js`, `gieo_engine2_pos_v6.js`. Đổi cơ chế nghe giá và kiểm mọi quán. | Dừng hàm giữa chừng, để hết khoá, gửi lại cùng mã, đổi ca, tranh quyền cân hai máy, sửa giá chung. Khi tắt tự động vẫn có việc gốc, không áp cân hai lần. Chạy quan sát qua đủ tình huống trước khi chủ bật từng điểm. |
| 6 · Diễn tập và chuyển | Bản kê, công cụ sao lưu, kiểm, dọn và phục hồi riêng Gieo, theo mục 4. Kiểm tra phiên thực tế của từng ứng dụng, quyền, máy chủ và đích ghi sổ. | Diễn tập cả ba mốc quay lại. Chỉ chủ triển khai. Giữ theo dõi độc lập tối thiểu qua lần chốt tháng đầu. |

### Kiểm thử kho bắt buộc

Theo `docs/UNIT_ENGINE.md` mục B1–B16 và U ở T32–45, T81. Dùng cùng bộ thử trên máy chủ và POS.

| Nhóm | Kết quả phải giữ |
|---|---|
| B1–B2 | Tồn NL bằng tổng `baseQty` tem kín cộng `unitBase` đang mở trên RT. Không sửa số tổng cho vừa. Khoản chưa gắn được tem nằm riêng. |
| B3–B7 | Ưu tiên tiêu tem mở sớm nhất, nợ dồn tem mở gần nhất. Mở mới gánh nợ. Báo hết dương ghi hao hụt, âm giữ `finishedDebt`. Hoàn đúng tem đã trừ kể cả sau khi mở tem khác. |
| B8–B9 | Mã giao dịch cố định, chỉ một lượt giành quyền hoàn. Không xác minh được thì dừng. Kết quả tính tồn cũ không đè kết quả mới, so mốc `_ueLastRecomputeStart` theo giờ máy chủ. |
| B10–B11 | Cắt mạng sau từng lần ghi RT và Firestore, chạy bù phải khớp lại. BTP chỉ đưa phần dương vào tồn, phần âm vào `pendingShortage`. |
| B12–B15 | Khoá NL khi cân mẻ, không ghi số tuyệt đối đè lượt bán xen giữa, thử trùng mã 8 ký tự, kiểm tem cái rời và hoàn từng cái. |
| B16 | Bán khi chưa có tem mở sinh khoản `no_open_tem`. Mở tem mới gánh đúng một lần kể cả khi thử lại. |

### Vận hành bền khi không có ai mở app

- **Một lần bán, nhiều kết quả độc lập.** Mã ổn định theo phiên, điểm, bill, loại việc và lần thêm hoặc sửa. Tạo O cùng danh sách việc còn thiếu trong một lần ghi RT. Máy chủ nhận cả tạo, sửa, huỷ và rà danh sách chưa xong. Không kích hoạt lại việc bán vì chỉ đổi cờ tiến độ. Kho, quyền lợi, in và sổ có biên nhận riêng. Mất phản hồi phải tra mã cũ. Đã in chưa rõ thì cho người quyết định in lại có ghi vết. Không tự thu hoặc hoàn tiền lần hai.
- **Mất mạng.** Giữ giỏ, mã đơn, từng nhóm, trạng thái đã thu và lệnh chưa gửi trên máy theo điểm và phiên. Báo rõ “đã thu, chờ lưu” nếu có căn cứ. Không tạo đơn thứ hai để thử lại, không tự đánh dấu CK. Không có căn cứ để kiểm PIN, cấp quyền hay khoá cân thì dừng đúng việc đó. Lúc nối lại tra biên nhận trước khi gửi, không tự bỏ vì quá hạn. Máy hỏng trước khi đồng bộ cần đối soát sao kê, két và chứng từ. Không chốt ngày còn giao dịch chưa rõ.
- **Không có một lần ghi chung RT và Firestore.** Ghi ý định cùng nguồn, nhận khoá có hạn, ghi từng bước với mã cố định, ghi dấu hoàn tất sau đối chiếu. Rà từ cả hai phía để tìm đơn thiếu việc hoặc việc thiếu kết quả. Lượt hết khoá không được chốt. Kiểm dấu huỷ trước khi trừ và sau khi trừ, nếu đã trừ mới tạo việc đảo theo đúng phân bổ. Chỉ dọn RT khi archive đúng mã, phiên, số dòng và tổng, không còn việc dở, đọc lại phiên không đổi. Nếu tài liệu ngày quá lớn thì dừng dọn và cảnh báo, thử chia phần dưới chính tài liệu ngày và cập nhật đủ P, M, S, L trước khi cho dùng.
- **Tính lại đúng phạm vi.** Ghi dấu các ngày cũ lẫn mới khi đổi ngày, điểm, ca, lịch, lương, giá, phí, chi, tài sản, đơn, bù âm, hao hụt hoặc ngày nghỉ. Cấu hình chung đánh dấu từ ngày hiệu lực tới trước phiên kế tiếp, tách ra từng điểm, gồm hôm nay. T83 đọc phiên nguồn, T84 tính công người/ngày trước phần lãi, T83 ghi sổ ngày và bản gộp cùng lượt nếu phiên vẫn khớp. Nếu đổi giữa chừng thì xếp lại. T84 dùng sổ đã hoàn tất cho tháng, không quay vòng vì ghi tổng. Ngày nghỉ có bản ghi lý do và số chi còn phát sinh. Ngày không có bill lẫn trạng thái nghỉ cần xác minh.
- **Chốt tháng.** Khi hết tháng, T84 kiểm đủ ngày từ mốc mở, không có chi ảnh hưởng lãi đang chờ, thiếu giờ, thiếu giá hoặc số dự đoán. Hiện riêng lệch két, vụ chưa rõ và khoản quán chịu. Khoản còn làm thay đổi kết quả chặn chốt. Đối chiếu bán hàng, kho, công, kế toán, dòng tiền và thu hồi vốn. Xuất phiếu lương và báo cáo. Chủ duyệt lương rồi chốt riêng từng điểm với số phiên nguồn. Đóng POS, xác nhận tiền, duyệt lương và chốt tháng là bốn quyền riêng. Sửa sau chốt tính lại số tạm, hiện chênh cạnh bản đã ký, chủ mở lại có lý do và chốt lần mới. Điểm chưa chốt không được cộng vào tổng đã chốt.
- **Lỗi và mất nhịp.** Với việc mới, thử lại sau 1, 5, 15, 60 phút, sau đó cách giờ, luôn giữ việc. Sau 3 lần hoặc ngay khi liên quan tiền hay tồn không rõ, báo M kèm điểm, ngày, mã và hành động an toàn. Chạy lại bằng cùng mã. Đặt giám sát riêng ngoài bộ xử lý, báo khi mất hai nhịp liên tiếp hoặc quá hạn sổ, kể cả khi không mở M. Khi A hoặc E2 ngừng, quay về xem cảnh báo và công việc gốc, không tự giao lại lượt cân chưa biết đã áp hay chưa.

### Nhịp chạy và chi phí dự kiến

Các số sau là ví dụ tính khối lượng, **chưa phải số đo hoặc hoá đơn**. Tách số lần hàm chạy, lượt tài liệu Firestore, dung lượng truyền RT, ảnh và dịch vụ ngoài.

| Việc | Nhịp đề xuất và cách kiểm chi phí |
|---|---|
| Quầy | T24 mỗi 3 phút trong 12 giờ là 240 lượt mỗi bộ nạp nếu máy luôn mở. Ví dụ mỗi lượt trả 10 người và 4 ca, hai truy vấn tốn khoảng 3.360 lượt đọc mỗi máy/ngày, chưa tính lần đầu. Dùng bộ nghe giới hạn theo điểm, ngày, đổi khi qua ngày và huỷ khi rời. Theo dõi chi phí nối lại và số máy. |
| Dịch vụ nền | T73 hiện 15 phút/lần, tức 96 lần gọi lịch/ngày toàn hệ. Giữ lịch chung, chọn điểm có việc, rà an toàn 6 giờ/lần. Đừng để T83–84 bị bỏ qua vì điểm đóng hay E2 tắt. Kích hoạt ngay theo sự kiện, rà việc tồn mỗi nhịp, tổng kiểm ngày vào lúc 00 giờ 15 và kiểm lại lúc 06 giờ VN, xử lý ngay nếu đóng muộn. Thử học tối đa một lần thành công mỗi ngày khi đã bật. |
| Sau bán | Ví dụ 200 đơn/ngày, mỗi đơn phát sinh 3 việc, mỗi việc 1 lần đọc trạng thái và 2 lần ghi (nhận và hoàn tất) thì riêng phần theo dõi là 600 đọc và 1.200 ghi/ngày/điểm. Chưa tính tem, dòng sổ, khoá, truy vấn, thử lại, thêm món hay kiểm quyền. Đo riêng số lượt cho từng bill và mỗi NL. Không ghi toàn bộ danh mục mỗi lần bán. |
| Tính lãi và lương | Gộp thay đổi cùng ngày theo nhịp 15 phút khi đang bán, lập tức khi đóng hoặc yêu cầu. Nếu 12 giờ có thay đổi liên tục, 48 lần tạm cộng 1 lần đóng, giả sử 40 tài liệu đọc và 3 ghi/lần là 1.960 đọc, 147 ghi/điểm/ngày. Dùng tổng ngày và phiên công thức, chỉ nạp lại phần thay đổi. 10 người × 26 ngày là 260 bản công tháng nếu mỗi người một bản/ngày, sửa một ca chỉ tính lại người và kỳ liên quan. |
| Lưu trữ và chống quét rộng | Rà archive một lần mỗi đêm cho ngày đủ 3 ngày và danh sách lỗi, không cho mỗi máy quét lùi. 200 bill × 5 KB giả định đã xấp xỉ 1 MB chưa tính dữ liệu phụ, phải thử dung lượng trước khi chọn kích cỡ lô. Giới hạn lịch sử trực tiếp, chỉ lấy ảnh khi mở, bỏ quét toàn bộ khách. |
| Đo trước khi mở | Ghi nhận số đọc, ghi, xoá, byte truyền, số sự kiện, thời gian hàm, số việc phát sinh lại, độ trễ và lỗi theo điểm. So một ngày thường, ngày đông, ngày sửa nhiều và đợt dọn riêng. Báo khi tăng gấp đôi nền cùng loại ngày. Giảm tính tạm và học trước, không cắt kiểm tiền, tem, ca hay chốt. |

## 6. Rủi ro

| Ưu tiên | Hậu quả | Cách kiểm soát |
|---|---|---|
| 1 | Đã nhận tiền nhưng thiếu bill, thu hai lần, nhầm mã CK | Giữ T08–11, tra sao kê và từng nhóm, giữ cùng mã bán, khoá chốt khi chưa rõ. |
| 2 | Lệch tồn do trừ hoặc hoàn hai lần, hai máy áp cùng lượt cân | B1–B16, biên nhận từng bước, kiểm tem thực, dừng tự sửa khi thiếu bằng chứng. |
| 3 | Dọn nhầm dữ liệu chung hoặc máy cũ ghi lại sau dọn | Danh sách cho phép, kiểm lô, chặn ghi tận máy chủ, thử khôi phục. Không qua kiểm thì lùi D. |
| 4 | Mất hoặc trừ nhầm điểm, thay quyền và lương người làm nhiều quán | Tách quyền lợi và phân công mới khỏi hồ sơ chung, kiểm quyền chéo, chủ chốt cam kết trước D. |
| 5 | Sai lãi, công, sổ doanh thu hoặc làm đổi tháng đã ký | Một nơi ghi, ngày đủ nguồn mới được duyệt. Kiểm cả khi Q tắt và M vừa mở lại, giữ phiên cũ đã ký. |
| 6 | Quán mới bán được nhưng thiếu việc, sai giá hoặc không ghi Sheets | Danh sách triển khai từng điểm, đối chiếu tên chung và tên riêng, kiểm nhịp trước mở. |
| 7 | Hệ tự động mất tín hiệu hoặc học từ lượng mẫu quá ít | Giám sát độc lập, hiện hạn và việc gốc, quan sát trước khi áp dụng. |
| 8 | Sổ quá lớn, đọc lặp, trả phí cao hoặc tải chậm | Đo dung lượng và số lượt thực, chia theo ngày có thay đổi, giới hạn đọc và kiểm tần suất. |

## 7. Câu hỏi cho chủ dự án

| Câu hỏi | Phương án đề xuất |
|---|---|
| 1. Chọn mốc nào để dừng hệ cũ? | Đầu tháng sau một lần diễn tập đạt và chốt hết tiền, hàng, công cũ. Nếu còn khoản chưa rõ thì hoãn sang kỳ sạch. |
| 2. Xử lý cam kết điểm và tem Gieo cũ thế nào khi khách dùng chung? | Thông báo và giải quyết riêng trước D, giữ hồ sơ và quyền lợi chung của hai quán. Gieo mới bắt đầu từ 0, không tự xoá hay chuyển số. |
| 3. Những máy nào và ai được bán, xác nhận tay, sửa kho, duyệt lương và mở lại tháng? | Kiểm kê máy thật. Nhân viên đã vào ca xác nhận theo PIN hiện hành, quản lý được phân công xử lý kho, chủ duyệt tiền, lương và mở lại tháng. |
| 4. Tồn đầu và quỹ đầu lấy căn cứ nào? | Đếm, cân, đối chiếu tiền thực tại D, lập chứng từ mới có hai người xác nhận, khai đơn giá mới. Không lấy số cuối kỳ cũ. |
| 5. Ca thiếu lịch hoặc thiếu giờ ra tính thế nào? | Hiện thiếu dữ kiện, cho chủ xác minh có lý do. Chưa tự chốt lương hoặc khấu trừ vì chênh lệch. |
| 6. Nếu nhận tiền hôm nay hoặc sửa bill sau khi đã ghi Sheets thì sao? | Đã xác nhận hôm nay thì chờ qua ngày mới ghi. Số đã ghi mà thay đổi cần chủ xem chênh trước khi ghi lại. |
| 7. Ai nhận báo lỗi khi mọi app đều đóng? | Chủ nhận qua kênh cảnh báo riêng đã thử trước D. Chỉ gửi mã việc, quán và mức độ, không gửi PIN hay thông tin khách. |
| 8. Khi nào cho phép tự giao cân và tự điều chỉnh? | Sau khi đủ mẫu mới, mọi máy đã xác nhận và đối chiếu thử qua các tình huống lệch. Chủ bật từng điểm, có cách ngừng ngay. |

## 8. Chưa kiểm chứng

- Đã đối chiếu mã tại bản ghi ở mục 1, không kiểm tra hệ đang chạy. `docs/TRANG_THAI.md` ghi mục 21/12 về Sổ doanh thu và mục 19/11 về gợi ý đặt hàng chưa triển khai tại lúc ghi. Chưa kiểm chứng phiên bản dịch vụ, trang, quy tắc truy cập, chỉ mục, quyền Sheets và lịch đang hoạt động thật.
- D `REG.rt.bank_confirmations` và T09–11 xác định giao kèo phía POS. Chưa kiểm chứng mã dịch vụ ngân hàng bên ngoài, thời gian ghi lại, độ trễ, cách xử lý trùng hoặc mã quán mới tại dịch vụ. Không thử chuyển tiền thật.
- Chưa kiểm chứng đầy đủ bên ngoài repo có ai ghi `food_menu_gieogieo`, `appFeeSettings_gieogieo`, `employee_stock_deductions_gieogieo`, `rewards` hoặc dùng chung ảnh. Trước D phải kiểm mọi bên ghi và người đang dùng. Đường dẫn do người dùng tự cấu hình hoặc phần mềm ngoài repo có thể không xuất hiện trong bảng.
- Chưa kiểm chứng máy còn cài bản cũ, hàng đợi cục bộ, quyền từng người, thiết bị dùng mỗi ca, điểm đang mở, dung lượng tài liệu, mức chi, tốc độ thực tế, kết quả phục hồi và khả năng chặn ghi của quyền hiện hành. Các bài thử mục 5 là điều kiện nghiệm thu tương lai, chưa chạy.
- Chưa có kết quả vận hành 2.0 để chốt số mẫu học, mức cảnh báo chi phí và thời hạn lưu nhật ký. Các mốc đề xuất phải được thử trước khi dùng thật. Phiên này chỉ tạo bản kế hoạch [A].
