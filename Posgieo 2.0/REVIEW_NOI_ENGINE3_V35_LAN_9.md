# Review lần 9 — POS v35 · nghiệp vụ quầy dùng hằng ngày

26/12/2026 (giờ Việt Nam) · nhánh `Phan-tach-unit-engine` · HEAD được kiểm tra [453c3f3](https://github.com/Thecafe33/gieo/commit/453c3f3164952fd4d26e0e4833fc5e75c23a3c85) (tra 4 số cuối bắt đầu bằng 0).

**Kết luận: bán bình thường và FIFO trong kịch bản cơ bản đã ổn. Chưa nên để nhân viên tự vận hành không đối chiếu ở các nghiệp vụ tiền có nhiều bước.** Ưu tiên sửa 4 nhóm P1 về thu/trả tiền; 3 nhóm P2 về đổi tem và dấu vết kiểm soát. Không thay đổi nghiệp vụ đã chốt, không yêu cầu sửa Function xác nhận ngân hàng, không deploy. Không lấy dữ liệu của quán thật.

Đã đọc CLAUDE.md, docs/TRANG_THAI.md, LICH_DEM_26-12.md, DIEM_NOI.md và review 8 trước khi kiểm. Lần này ưu tiên những luồng dùng liên tục ở quầy, không lặp các phát hiện review 8 đã có bản sửa. Số tiền dưới đây là ví dụ kiểm thử, không phải số liệu thất thoát thực tế.

## Kiểm theo ca điển hình

Mô hình: quản lý từ xa; Minh fulltime pha chế, An/Bình part-time nhận đơn luân phiên, Chi part-time pha chế và đứng một mình cuối ngày. Két đầu ngày giả định 500.000đ; mỗi ly ví dụ 30.000đ. Chỉ cần một điện thoại tại quầy để tái hiện các lỗi 1–5 và 7; riêng 6 có thể xảy ra khi hồ sơ thành viên cũ hoặc hai máy/quán dùng chung khách.

| Luồng | Kết quả lần này |
| --- | --- |
| Bán tiền mặt đủ tiền, tính tiền theo đoạn két | ĐẠT kiểm hàm tính: đoạn 2 nhận 30.000đ, số phải có từ 530.000 thành 560.000. |
| Tính riêng TM + CK hoàn tất | ĐẠT kiểm tổng: hai nhóm 30.000đ, thu TM 30.000 và CK 30.000; nhưng quá trình đang thu có lỗi 1. |
| CK tự động | Lỗi 2 ở phía quầy sau khi nhận xác nhận hợp lệ; không kết luận lỗi Function hoặc thiếu đối chiếu số tiền ở backend. |
| Topping bổ sung, xoá bill, giao két | Lỗi 3–4: sai thời điểm ghi nhận tiền, trạng thái hoàn tiền chưa bền vững. |
| Chi phí tiền mặt | `node tools/noi_kho/chi_ket.test.js`: 11/11 đạt (khoản chưa trả, trả khác ngày, trả sau giao két, phương thức khác...). |
| FIFO NL + BTP, huỷ bill, bán tiếp | ĐẠT kiểm engine trực tiếp: qua hai tem/lô, trả về đúng mã, bán tiếp; lô có hạn đã hết không bị lấy; chi tiết phía dưới. |
| Thành viên 4 số cuối / đá từng ly | ĐẠT hàm lọc 0123 khớp đuôi (2 khách giả), 01234 khớp đầu. Chọn đá riêng/không đá trước rồi “còn lại đá chung” giữ nguyên hai ly đã chọn. |
| Đổi ly tem, bill 0đ | Lỗi 5–6. |
| Chấm công, phân công, kết ca | Kiểm hàm staffing: chỉ Minh và Chi đủ vai trò pha chế, M3 có thể phân người khác khi cả hai đang mở ca, không phân cho chính Chi khi chỉ còn Chi. Chưa chạy lại worker/ca 5 người trọn trên emulator trong phiên này. |
| Kiểm kho, nấu, quét tem, máy in | Đọc điểm nối và các bài thử đã có; không có phát hiện mới đủ bằng chứng để mở lỗi riêng. Không có kiểm phần cứng. |
| Quản lý từ xa | Lỗi 7: lý do xoá bill không tới máy chủ, và cần trạng thái hoàn tiền/hoàn kho đang chờ rõ ràng. |

## P1 — sửa trước khi cho quầy tự vận hành

### 1. Đã thu một phần Tính riêng nhưng bấm X rồi mở lại thì thu lại cả đơn

**Tái hiện:** hai ly × 30.000đ → Tách bill → chọn ly 1 → tiền mặt. Quầy báo đã thu 30.000đ. Bấm X (về thanh toán), mở Tách bill lại. Danh sách thu bị reset, còn thu 60.000đ. Tắt/mở app ở giữa các nhóm cũng mất phần đã thu; trường hợp thu CK đầu tiên còn có biên nhận phía ngân hàng.

**Bằng chứng:** chạy trực tiếp `moTach` và `thuTach` của v35 với hai ly mẫu: `tachLan.length` 1 → 0 sau mở lại; số lần gọi lưu bill = 0. 
- `chay_thu/thu_posgieo_moi_v35.html:1129,1800–1813`: nút X không kiểm tiền đã thu; `moTach` reset `tachDa/tachLan`, chỉ gọi `xongDon` khi nhóm cuối xong.
- `noi/noi_vo.v1.js:75–79` chỉ cho phép tiếp tục thu khi còn `tachLan`, không giữ bản ghi khi rời màn.

**Đề nghị:** lưu mã đơn dự thảo + biên nhận mỗi nhóm bền vững trước toast đã thu; khoá việc đổi giỏ sau lần thu đầu hoặc có quy trình xử lý rõ; khôi phục đúng phần còn phải thu khi mở app. Đừng ép khách chuyển tiền lại. Nhóm đã thu không tính thành nhiều bill độc lập, kho/tem chỉ trừ đúng một lần khi chốt đơn. Nút quay lại phải hỏi nếu đã thu tiền.

**Đạt khi:** TM trước/CK trước; bấm X, reload, Android bị tắt; mất mạng ngay sau nhóm đầu; hai nhóm hết tiền; không thu lại, tổng 60.000đ, mỗi ly trừ một lần, báo quản lý khoản nhóm đã thu mà chưa chốt.

### 2. Quầy xoá biên nhận CK trước khi biết bill đã lưu bền vững

- `noi/noi_vo.v1.js:189–203`: nhận event hợp lệ từ `bank_confirmations/{ma}`, gọi `ckHoanTat({})` rồi `ref.remove()` ngay. `v35:1782` gọi callback mà không trả promise; `noi_vo:28–65` phải đợi `N.banHang` / hộp chờ IndexedDB mới được coi là đã lưu.
- Mô phỏng callback lưu còn treo: listener gọi xử lý và remove biên nhận khi promise chưa giải quyết. Nếu app bị tắt trong khoảng này hoặc lỗi lưu xuống máy, xác nhận đã tiêu thụ nhưng bill không có bản bền vững để khôi phục. Vòng thử lại trong bộ nhớ chỉ bảo vệ khi app còn mở.

**Đề nghị:** lưu biên nhận đã nhận (mã CK, mã dự thảo/nhóm, tiền, trạng thái) bền vững trước khi giải phóng event từ Function; ACK sau ghi bill/nhóm thành công; cùng mã xử lý idempotent và mở lại phải phục hồi. Nếu không lưu được, báo “đã nhận tiền, chờ lưu”, không mời chuyển lại. Không thay code Function ngân hàng hoặc giao thức xác nhận nếu không cần.

**Đạt khi:** làm lỗi IndexedDB đúng lúc nhận CK rồi reload; mất ACK sau khi bill đã lưu; nhận event lại; có đúng một bill hoặc một khoản chờ đối soát theo mã CK, không bao giờ mất cả hai dấu vết.

### 3. Hoàn tiền bill đã giao két: báo đã trừ trước khi ghi xong, không có đường gửi bù bền vững

- `noi/noi_ca.v1.js:573–584`: `N.traKet` trả callback ghi `shift_segments_gieogieo.hoanBill`. Callback chạy `.set(...).catch(...)` nhưng không await, toast “Đã trừ …” ngay. 
- `noi/noi_vo.v1.js:223–239`: xoá bill và hộp hỏi hoàn tiền chạy độc lập; `tra.then(ghi => ghi && ghi())` không được await, kể cả khi huỷ còn chờ. Sau PIN, vỏ đã xoá khỏi lịch sử trước khi kết quả xác nhận.
- Tiêm lỗi ghi `permission-denied`: đã thấy toast “Đã trừ 40000…” khi ghi còn pending; callback đã return. Sau đó mới xuất hiện “Chưa ghi được…”. Không có công việc lưu bền vững để retry. Nếu nhân viên thực tế đã trả khách 40.000đ, số phải có có thể cao hơn thực tế 40.000đ và người đang giữ két chịu chênh lệch sai.

**Đề nghị:** giữ quyết định hoàn/not refund gắn mã giao dịch đầy đủ và thời điểm thực trả + đoạn két, trước khi xoá dấu vết ở giao diện; ghi idempotent và báo riêng “đã huỷ / chờ ghi hoàn”; chỉ báo đã ghi khi nhận ACK. Khi lỗi, hàng đợi có thể đọc được sau restart và quản lý thấy việc chờ. Không khoá bán chỉ vì còn hoàn tiền ở bill khác; không cho chốt đối soát như thể đã xong trong khi còn khoản liên quan chưa ghi. Không tự dời refund sang đoạn mới khi két đổi trong lúc chờ.

**Đạt khi:** lỗi ghi trước/sau commit, reload, bấm lại, giao két ngay khi trả; hoàn đúng một lần vào đúng đoạn. Không lấy tiền trả khách thì không trừ két theo luật đã chốt.

### 4. Thu topping bổ sung sau giao két tính tiền theo giờ bill gốc; khi huỷ bill có topping qua hai đoạn cũng sai

**Ví dụ:** An bán bill 30.000đ lúc 11:55. Bàn giao Bình lúc 12:00, két 530.000đ. Lúc 12:05 thu topping tiền mặt 10.000đ. Két đang có 540.000đ. Hàm tính đoạn 2 trả 530.000đ (dư 10.000đ giả). Tổng cả ngày vẫn đúng 40.000đ nên chỉ nhìn tổng không bắt được.

Nếu lúc 12:10 huỷ cả bill và trả 40.000đ: thực tế Bình có 500.000đ, hàm hiện tại (bill đã xoá, hoàn 40.000đ toàn bộ) kỳ vọng 490.000đ. Vẫn lệch 10.000đ dù thu và trả đúng.

- `noi/pos_ca_goc.v1.js:155–167,188–195,626–633`: gộp addon vào tiền bill rồi áp một `createdAt` cho toàn bộ; `noi_ca.v1.js:561–589`: hoàn gộp cả addon, không tách phần đã nằm trong đoạn trước với tiền thu ở đoạn hiện tại.
- `noi/noi_don.v1.js:123–130` đã có `bs.at` của addon và `noi/noi_kho.v1.js:480–481` ghi bền vững → có đủ dữ liệu để sửa, không cần đẻ schema lớn.

**Đề nghị:** tách từng sự kiện thu (gốc, nhóm Tính riêng nếu có mốc thu, addon) theo giờ thực nhận; số hoàn dùng đúng logic: huỷ bill làm mất lượt thu ở đoạn hiện tại nên chỉ bổ sung phần hoàn đã chốt ở đoạn trước, hoặc dùng ledger thu/trả từng event một cách nhất quán. Giữ snapshot đoạn đã giao; tổng ngày, tổng từng đoạn và khoản hoàn cùng khớp. Không trừ tiền hai lần.

**Đạt khi:** các tổ hợp TM/CK gốc, TM/CK addon trước/sau giao két, huỷ có/không trả tiền. Kịch bản trên phải cho 540.000đ trước huỷ, 500.000đ sau huỷ, lệch bằng 0.

## P2 — đổi tem và dấu vết cho quản lý

### 5. Đơn chỉ còn ly đổi tem 0đ không thể bấm Xác nhận tiền mặt

`v35:1763` từ chối CK 0đ và mời Tiền mặt (đúng). Nhưng `1788–1797`: khách đưa mặc định 0, `veThua` đặt `tm-ok.disabled = !khachDua || thua < 0`. Chạy đúng hàm với total=0/given=0 cho disabled=true. Tách bill cũng không khả dụng. Có thể lách bằng nhập tiền đưa giả nhưng tạo dữ liệu tiền đưa/thối không đúng.

**Đề nghị:** khi giỏ có ly hợp lệ, tổng đúng 0đ, cho xác nhận không thu tiền (luật phải được xác nhận nếu quán yêu cầu mua kèm khi đổi tem). Không tạo giao dịch CK 0đ, không tự mở két, vẫn in tem, vẫn trừ kho và trừ đúng quyền lợi một lần. Thử cả bill 0đ thật và giỏ trống (giỏ trống vẫn chặn).

### 6. Hồ sơ đổi tem cũ có thể cho hai ly miễn phí khi chỉ còn một quyền

`noi/noi_vo.v1.js:115–123` xử lý đổi tem nền sau khi bill đã chốt. `noi/pos_tem_goc.v1.js:20–51` giao dịch trừ ly có sẵn, nhưng nếu khi đọc lại `curFree=0, curStamp<6` vẫn ghi marker không có trạng thái từ chối.

**Kiểm trực tiếp PosTem với Firestore giả lập:** hồ sơ có 1 ly miễn phí; hai bill mang hai mã khác nhau đều được gọi finalize (mô phỏng UI quyết định trên hồ sơ cũ). Còn 0 quyền, nhưng cả bill1 và bill2 đều có marker bình thường, không có phân biệt bill thứ hai chưa trừ. Gieo dùng chung khách với nhiều điểm bán nên không chỉ là rủi ro hai máy tại một cửa hàng.

**Đề nghị:** kiểm/giữ quyền đổi theo mã lượt trước xác nhận ly miễn phí, hoặc ghi rõ từ chối/đang chờ đối soát với quản lý nếu tại thời điểm chốt không còn quyền; không chặn các bill trả tiền bình thường chỉ vì hồ sơ tem đang lỗi. Quy tắc xử lý khi offline cần chủ quán chốt. Các marker phải nói rõ đã trừ hay chưa. Thử 2 bill, 1 quyền, retry cùng mã và đóng app đúng sau giao dịch.

### 7. Quản lý không nhận được lý do huỷ bill đã nhập và có thể hiểu nhầm kho đã hoàn đủ

Phát hiện từ luồng mã (chưa test màn quản lý trọn): `v35:2053` lưu lý do trong mảng RAM `DA_XOA`, toast “Quản lý sẽ thấy lý do”; `noi_vo:217,223–239` chỉ đưa `d` và tên cứng “quản lý” vào lệnh huỷ, không truyền `ly`. `noi_kho:347–370` và `engine3.v1.js:7148–7156,7013–7014` chỉ ghi người/lượt/giờ; lý do không nằm trong bản ghi huỷ. POS có thể mất lý do khi đóng app. `noi/ql_tra.v1.js:218` còn ghi “đã huỷ, kho đã hoàn lại” chỉ từ cờ huỷ, trong khi `noi_kho:357–366` có đường báo “chờ hoàn kho” (đơn đã huỷ, phần hoàn còn chờ). Không dùng câu này để khẳng định đã hoàn đủ nếu chưa có biên nhận.

**Đề nghị:** truyền lý do đã xác nhận xuống bản ghi audit gắn đúng bill/mã lượt (giữ tương thích dữ liệu cũ), phân biệt huỷ do ghi nhầm hay khách đổi ý, đã trả/chưa trả/chờ ghi, hoàn kho đủ/chờ/không rõ. Quản lý từ xa tra được sau reload. Không tự suy đoán người chịu trách nhiệm.

## FIFO và hoạt động đã kiểm được

Chạy Engine3 thực tại commit trên bằng Firebase giả lập trong bộ `tests/lib/fakefb.js` (adapter mô phỏng phép increment RT, không mô phỏng rules):

- Trà A=15g/B=85g; BTP U=35g/V=165g; mỗi bill dùng 10g trà, 20g BTP.
- Bill 1 và 2 → A=0, B=80, U=0, V=160. Bill 2 lấy A5 + B5; U15 + V5.
- Huỷ bill 2 → A5, B85, U15, V165; bán tiếp → A0, B80, U0, V160, hộp chờ còn 0.
- Đặt A còn 15g, U 35g nhưng đều hết hạn; bill sau lấy B10 và V20, A/U giữ nguyên. Không làm gián đoạn luồng bán bình thường.

Các kiểm thử trên không thay cho thử giao dịch đồng thời có RT rules thật. `functions/automation/engine3.json` chưa bật điểm bán nào theo tài liệu hiện hành; không khẳng định worker thật đã chuyển. Nhật ký đêm ghi 76/76 bộ đạt trước loạt thay đổi sáng; đó là kết quả tác giả ghi, **không phải** kết quả mình chạy lại.

## Bài chẩn đoán và thứ tự sửa

- `node tools/noi_kho/review_lan_9.js`: bài chẩn đoán độc lập chạy tại commit 453c3f3, sử dụng hàm nguồn thật, VM/UI stub, Firestore/RTDB giả và dữ liệu bịa. Các dòng FAIL là tái hiện sai hành vi (assert xác nhận lỗi tồn tại), không phải bộ acceptance; sửa xong thì viết assertion mong muốn tương ứng và tích hợp vào E2E. 9 tình huống tốt kiểm trực tiếp đạt (gồm tiền đoạn, tổng Tính riêng, thao tác mới, staffing predicate, FIFO và hoàn), 8 dòng chẩn đoán lỗi/chờ ghi thuộc 6 nhóm ở mục 1–6 (mục 7 đọc luồng mã). 
- `node tools/noi_kho/chi_ket.test.js` (11/11), `node tools/noi_kho/dich_loi.test.js` (đạt).
- Bổ sung các bài E2E ưu tiên: `e2e_noi_hoan.js` (hoàn tiền lỗi ghi, addon qua giao két), `e2e_noi_quay.js` (tính riêng đang thu, CK mất lưu), `e2e_noi_khach.js` (đổi tem 0đ, tranh quyền), và ca 5 người `e2e_noi_ca5.js` với thu/hoàn sau giao két. Thử trên Android, hai máy, emulator có rules, và máy in trước deploy.
- Thứ tự: 1–2 trước (không thu lại / mất đơn đã thu), 3–4 kế (không quy sai tiền cho nhân viên), 5–7 (khách và khả năng kiểm tra của quản lý).

Giới hạn: không chạy full suite Firebase emulator/Playwright trên môi trường phiên này, không kiểm hardware, ngân hàng thật, Auth/rules thật, chưa chạy `manage.html` và worker nguyên ca. Chỉ commit tài liệu và bài chẩn đoán, không chỉnh mã đang bán, không tự deploy.
