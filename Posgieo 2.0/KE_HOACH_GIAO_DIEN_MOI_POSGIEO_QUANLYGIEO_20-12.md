# Kế hoạch — posgieo & quanlygieo giao diện mới theo thiết kế `index_giangsinh.html` (20/12/2026)

> **ĐỔI HƯỚNG 20/12 (chủ dự án):** hệ thống cũ sẽ ngừng, app mới chạy dữ liệu + nghiệp vụ hoàn toàn mới → **VIẾT MỚI**, không đắp giao diện lên app cũ. Mục 2–5 bên dưới (bộ da + giữ id cũ) KHÔNG còn áp dụng.
> Thứ tự chủ dự án chốt: **làm VỎ trước** (dựng lại đủ các màn của app cũ theo thiết kế index Giáng sinh, duyệt từng đợt), **ruột sau** (nối nghiệp vụ mới khi đã đủ màn, tránh chắp vá).
> - Đợt vỏ 1 — posgieo: header, sidebar, màn bán, popup size, giỏ, thanh toán, tiền mặt, chuyển khoản, tách bill, thanh toán xong, hộp hỏi lại + toast → mẫu `Posgieo 2.0/mau/mau_posgieo_moi_vo_v1.html` (CHỜ DUYỆT; có nút đổi màu hồng / xanh băng và bật / tắt Giáng sinh).
> - **Quy tắc giao diện app mới (chủ dự án chốt 20/12)**: màu chính **xanh navy `#0c3f79`** như index Giáng sinh; **KHÔNG hiệu ứng Giáng sinh**; **KHÔNG đổ bóng** ở bất kỳ đâu (trừ khi chủ dự án yêu cầu) và không kính mờ `backdrop-filter` — để app chạy mượt; chỉ dùng viền mảnh không mờ. Chữ, bo góc, thẻ sương, khối tối, popup chép đúng CSS của index (Cal Sans một độ đậm 400). v1 bị loại (tự chế bóng + Giáng sinh) → mẫu hiện hành `Posgieo 2.0/mau/mau_posgieo_moi_vo_v8.html`; **bản chạy thử bấm được** (nối mọi màn đợt 1, dữ liệu giả, không Firebase) `Posgieo 2.0/chay_thu/thu_posgieo_moi_v1.html` — CSS chép nguyên v8. **v2 (góp ý 20/12)** `Posgieo 2.0/chay_thu/thu_posgieo_moi_v2.html`: số tổng TO NẰM GIỮA (`.tong2`, như bản gốc) ở màn Thanh toán + Tiền mặt; giỏ mini gọn (mỗi món một dòng cắt «…», tối đa 3 dòng + «N món khác», dòng đá gộp vào đáy giỏ mini «Sửa đá»); bỏ ô vuông khi chạm (`-webkit-tap-highlight-color:transparent`); chuyển động liền mạch CHỈ bằng transform / opacity (popup nổi / tấm trượt lên + trượt xuống khi đóng, màn trượt ngang tới / lui, sidebar trượt, số tiền chạy, số ly trên món nảy); chạm giỏ mini ở màn Thanh toán → giỏ mở CHỒNG tại chỗ (nút «Xong»; đổi số ly → hỏi lại đá). **v3 (góp ý 20/12)** `Posgieo 2.0/chay_thu/thu_posgieo_moi_v3.html`: giỏ BỎ nút «+ Topping» (làm giỏ phình cao) — CHẠM TÊN MÓN để thêm topping (dấu + nhỏ cạnh size), topping đã chọn gộp một dòng chữ nhỏ; màn Tiền mặt: tổng + khối «Khách đưa» nằm GIỮA màn, TIỀN THỪA là số TO NHẤT (64px, xanh lá, nằm giữa ngay trên nút Xác nhận; thiếu tiền → đỏ «Khách đưa còn thiếu»). **v4 (góp ý 20/12)** `Posgieo 2.0/chay_thu/thu_posgieo_moi_v4.html`: bấm thanh toán xong → nền CHUYỂN NGAY về màn order (giỏ trống), popup «Thanh toán xong» nằm GIỮA màn (tổng to, «Thối khách …» khi tiền mặt, số bill, tem), KHÔNG nút, tự đóng sau 1,8 giây (thanh đếm lùi), chạm để đóng sớm (`xongDon` / `dongXong`, `XONG_MS`). In lại bill chuyển về Lịch sử. **v5 (góp ý 20/12)** `Posgieo 2.0/chay_thu/thu_posgieo_moi_v5.html`: vào Tiền mặt là ĐIỀN SẴN khách đưa = tổng (chip «Đủ tiền» đứng đầu và được chọn, nút Xác nhận bật ngay, tiền thừa 0đ; chạm ô nhập thì chọn hết để gõ đè); chạm giỏ mini ở màn Thanh toán → TỰ VỀ MÀN ORDER + tấm giỏ hiện lên (thay cho giỏ chồng trên màn Thanh toán của v2), bấm Thanh toán trong giỏ chạy lại luồng (tự chọn topping → hỏi đá), giữ SĐT khách. **v6 (góp ý 20/12)** `Posgieo 2.0/chay_thu/thu_posgieo_moi_v6.html`: ô SĐT theo đúng luồng cũ `onPhoneInput` / `lookupCustomer` / `openAddMemberPopup` (`pos_customers.v1.js`) — chỉ giữ chữ số, 84… → 0…; cảnh báo dưới ô «Còn thiếu N số» / «Số điện thoại phải bắt đầu bằng 0» (bấm Tìm khi chưa đủ → viền đỏ + rung); gõ ≥ 3 số → danh sách gợi ý (tối đa 5, tô phần khớp, tên + tem), chạm để chọn; đủ 10 số → TỰ TRA; không có → thẻ «Không tìm thấy thành viên» + nút «+ Tạo mới» → popup giữa màn «Thêm thành viên mới» (SĐT + tên, nút khoá khi chưa có tên; 0 tem) → tạo xong vào khách luôn (vẫn được tặng topping); khách đã chọn có nút «✕ Bỏ»; xoá số còn < 6 hoặc đổi số khi đơn có topping tặng → popup «Bỏ khách khỏi đơn?» (Giữ khách / Bỏ khách — bỏ thì gỡ topping tặng, như `requestClearCustomer`). Tên khách luôn escape. **ĐỢT VỎ 2 (20/12)** `Posgieo 2.0/chay_thu/thu_posgieo_moi_v7.html` — nối tiếp bản chạy thử, giữ luồng posgieo cũ, chỉ thay giao diện: **Doanh thu** (mã quản lý như `openRevenueScreen`; tab Hôm nay / Tuần / Tháng / Năm, lọc ngày, tổng to giữa, TM / CK, biểu đồ cột không gồm Food, Food tách riêng, Đơn ship; nút sao → **Doanh thu theo món**); **Lịch sử** (như `renderH`: không gõ = chỉ đơn trong 60 phút, đơn cũ chỉ ra khi gõ ĐÚNG mã bill / ĐỦ SĐT; nhãn SHIP / APP / BỔ SUNG / CK THỦ CÔNG / BILL LÙI, màu theo loại thanh toán) → **Chi tiết đơn** (như `showDet`: bill, nhóm Tính riêng, «+ Thêm topping cho 1 ly» trong 10 phút: chọn ly → topping → thu tiền, phần đã bổ sung, Xoá đơn cần PIN quản lý, In lại bill, In lại tem chọn ly); **Chi phí** (danh mục, số tiền, hình thức, ghi chú, PIN nhân viên → chờ Quản lý duyệt); **Ca làm việc** (check-in / check-out bằng PIN, tối đa 2 lượt; Mở ca → đếm quỹ theo mệnh giá; Kết ca chỉ khi đã check-out hết → đối soát: khoản chi TM hôm nay + đếm két, lệch → đếm lại, lần cuối ghi chú → Bàn giao tiền → Đã đóng ngày); **Máy in** (Bill: kết nối, tự in, cấu hình trang in, nội dung cuối bill; Tem: bật in tem, quét LAN, TSPL / ESC-POS, đảo màu, DPI, gap, offset); **Mở két tiền**; **Bổ sung bill thiếu** (mã → chọn cách trừ NL → tiền → dải tím «ĐANG BỔ SUNG BILL…» + Thoát chế độ trên màn order). Đơn bán trong bản thử chảy vào Lịch sử / Doanh thu hôm nay / đối soát kết ca. Mã thử: quản lý 3337, nhân viên 1111 / 2222 / 3333. Chưa vẽ: Kho (đợt 3), nhiệm vụ / trách nhiệm ca, bàn giao giữa người với người khi check-out. **ĐÃ CHỐT (chủ dự án 20/12, gửi ảnh)**: phần dưới màn Thanh toán = khối tối «Khách tích tem» (ô SĐT trắng + nút Tìm, tên + số tem + chấm tem) → hai ô `.o-tat2` Tiền mặt / Chuyển khoản → hàng Tách bill → hàng Bán qua App, nằm liền nhau trong màn (KHÔNG ghim đáy) — giữ nguyên khi làm thật. **KHÔNG tự đổi thành phần chủ dự án không yêu cầu sửa** (v6 tự đổi ô SĐT + ô Tiền mặt / Chuyển khoản → bị trả lại; v7 dùng lại đúng kiểu v2: khối tối «Khách tích tem» + hai ô `.o-tat2`, chỉ dời hai ô thanh toán xuống ghim đáy). Mỗi vòng chỉ sửa đúng chỗ được góp ý. **Thao tác nằm thấp (chủ dự án 20/12)**: nút thao tác chính GHIM ở đáy màn (Thanh toán: Tiền mặt / Chuyển khoản; Tiền mặt: Xác nhận thanh toán + tiền thừa), popup đặt thấp và để nút ở đáy hộp; phần chỉ để xem (tổng, giỏ mini) ở trên. v6 thêm 2 luồng topping: khách tự chọn topping (`pickTopping`, trước hỏi đá) và tặng topping thành viên (nhắc vàng → tra SĐT → 1 topping / ly → dòng xanh). **Nguyên tắc chủ dự án chốt: GIỮ NGUYÊN LUỒNG và CÁCH HIỆN của posgieo cũ (popup / tấm trượt / màn nào ở đâu), CHỈ THAY GIAO DIỆN** — không thêm thanh bước, không đổi popup thành màn hay ngược lại. v3: không tiêu đề, menu 3 cột; size CHỈ M / L, popup giữa màn; giỏ có topping từng ly. v5: hỏi đá = tấm trượt chồng trên tấm giỏ như `#ice-ask` (cả đơn / từng ly trong cùng tấm); màn Thanh toán chỉ một dòng tổng, dòng đá «Sửa» + giỏ mini «Chạm để sửa».

| | `index_giangsinh.html` (mẫu thiết kế) | `posgieo.html` | `quanlygieo.html` |
|---|---|---|---|
| Kích thước | 7.693 dòng — **file SINH** từ `index.html` bằng `tools/tao_ban_giangsinh.js` | 7.125 dòng + ~22 module `js/posgieo/*.vN.js` + engine | 32.819 dòng (một file gốc, đã gộp quanlygieo2) |
| Khung | Màn đăng nhập «kính» (`<style id="dang-nhap-2">` + `login-xmas`: tuyết, đồi tuyết, «Merry Christmas»); app: **thanh điều hướng nổi đáy** bo `2.5rem`, nền trắng mờ `backdrop-blur`; tab nội dung đầy màn | Điện thoại `max-width:430px`, tab ngang `.tbb`, nút viên `.bch` / `.bco` | PC: sidebar kính bo 34px; điện thoại: `#bottomNav` nổi (Hôm nay · Vận hành · Báo cáo · Thêm) — **đã gần với ngôn ngữ index** |
| Màu | Xanh băng `#0c3f79` (đổi từ xanh lá `#006241` bằng `doiMauToanBo`), chữ `#2f3d4f`, nền `#f8f9fa`, thẻ `card-gradient` | **Hồng `#E23A5D`** (`--gd/--gm/--gl`), nền kem `#FFFCF0` | **Hồng `#E23A5D`**, nền hồng `#F8EFF2` (`docs/GIAO_DIEN_QUANLY.md`: *đổi màu = hỏi trước*) |
| Font | `-apple-system, 'SF Pro Text', 'Cal Sans'`; League Spartan cho số/tiêu đề lớn | Google Sans / Google Sans Display | Inter nhúng sẵn (`Inter Local`) |
| CSS | Tailwind CDN + CSS riêng | CSS thuần | CSS thuần (khối MANAGE-SKIN, widget `.wdg`) |
| Mùa | Tuyết rơi trong app (`#app-snow`), Gấu Noel | Gấu Noel (`gau_noel_giangsinh.v6.js`) | — |

Ràng buộc đã có, kế hoạch phải giữ:
- **JS đã phát hành không sửa** (`tools/js_da_phat_hanh.json`): giao diện mới phải giữ nguyên mọi `id` / class / tên hàm mà `js/posgieo/*.js`, `unit_engine.v22.js`, `gieo_engine2_pos_v5.js`, `data_access.v9.js`… đang gọi. Đổi gì trong JS = lên `vN+1`.
- **Không đổi nghiệp vụ** (tiền, luồng bán, khoá, tem = sự thật, B1–B16). Đây là việc **chỉ giao diện**.
- Luồng bán phải trơn: **không thêm Tailwind CDN** vào posgieo (nặng, phụ thuộc mạng lúc mở APK) — chép ngôn ngữ thiết kế sang CSS thuần bằng biến (token).
- Không thêm lượt đọc Firebase; dữ liệu người ngoài vẫn escape.
- Test e2e hiện có khoá nhiều id (`tools/tach_posgieo/e2e_*.js`, `tools/ql_giao_dien/e2e_*.js`) → dùng chính chúng để chứng minh không vỡ.

## 2. Hướng làm đề xuất

**Không viết lại từ đầu** (posgieo + 22 module + 32k dòng quanlygieo: viết lại = rủi ro nghiệp vụ rất lớn). Làm **«bộ da + khung mới»**:

1. Trích **hệ thiết kế** từ index Giáng sinh thành token CSS: màu, nền, bo góc (`2.5rem` / `2rem` / `1.5rem`), kính mờ, bóng `0 10px 40px rgba(0,0,0,.1)`, thẻ gradient, nút viên, pill luân phiên, popup giữa màn, font stack, tuyết.
2. File mới **chạy song song**, app thật không đổi cho tới khi chủ dự án duyệt:
   - `posgieo_moi.html`, `quanlygieo_moi.html` — **SINH tự động** từ file gốc bằng `tools/tao_ban_moi.js` (cùng cách `tao_ban_giangsinh.js`): chèn `<style id="da-moi">` + thay khung (header, điều hướng) bằng các điểm neo bắt buộc «đúng 1 chỗ» — sửa nghiệp vụ ở file gốc thì bản mới tự theo, **không có hai nguồn**.
   - Đăng ký vào `tools/sinh_lai_tat_ca.sh`, `tao_ban_thu.js` (bản `_thu`), `tao_bo_deploy.js`.
3. Khi chủ dự án dùng thử ổn → **gộp vào file gốc** (bỏ bước sinh), APK vẫn trỏ `posgieo.html` — không phải phát hành APK mới.

## 3. Các đợt

### Đợt 0 — Hệ thiết kế (0,5 ngày)
- `docs/mau/he_thiet_ke_index_gs_v1.html`: bảng token + các thành phần mẫu (thẻ, nút, chip, ô nhập, popup, thanh nổi đáy, bảng, widget) vẽ bằng CSS thuần, chụp ở 390 / 1366.
- Kiểm kê **selector bắt buộc giữ**: công cụ `tools/giao_dien_moi/selector_giu.js` quét `js/posgieo/*.js` + inline lấy mọi `getElementById` / `querySelector` / `classList` → danh sách khoá (test sẽ đối chiếu bản mới).

### Đợt 1 — Mẫu render cho chủ dự án duyệt (quy tắc 4, BẮT BUỘC trước khi sửa file thật)
- `docs/mau/mau_posgieo_moi_v1.html` (390px): Đăng nhập / chọn ca · **Bán hàng** (menu lưới, lọc nhóm, giỏ, topping, thanh toán tiền mặt / VietQR, bill xong) · Khách & tem · Đơn trong ngày · Ca / chốt ca / quỹ · Kho (nhận hàng, kiểm kê, BTP, HSD) · Quản lý.
- `docs/mau/mau_quanlygieo_moi_v1.html` (1366 + 390): khung sidebar / thanh nổi đáy · Hôm nay (widget bill, kho, BTP, lãi/lỗ) · một màn Báo cáo · Kho ▸ Đặt hàng · Nhân sự · popup / form.
- Chủ dự án góp ý → v2, v3… tới khi chốt.

### Đợt 2 — Hạ tầng sinh bản mới
- `tools/tao_ban_moi.js` + test `tests/ban_moi.test.js` (điểm neo đúng 1 chỗ, selector khoá còn đủ, không chèn CDN, không có `che_do_thu`).
- Nối vào `sinh_lai_tat_ca.sh` / bộ deploy; mốc test giữ nguyên (6 FAIL sẵn ở `tools/tach_posgieo` test 8, 11).

### Đợt 3 — posgieo mới (theo nhóm màn, mỗi nhóm chạy e2e rồi mới sang nhóm sau)
1. Khung: header, thanh điều hướng nổi đáy kiểu index (tab chính của POS), nền, font, tuyết (nếu chọn).
2. Bán hàng + thanh toán (ưu tiên số 1 — chạy `tools/tach_posgieo/e2e_ban.js`, `e2e_0d.js`).
3. Khách / tem / ly miễn phí.
4. Ca, giao ca, chốt ca, quỹ tiền mặt.
5. Kho: nhận hàng, kiểm kê, BTP, HSD, refill (`e2e_kho.js`).
6. Quản lý / cài đặt / máy in / Gấu Noel (chỉ đổi khung chứa, không đụng `gau_noel_giangsinh.v6.js`).

### Đợt 4 — quanlygieo mới
1. Khung: sidebar kính + thanh nổi đáy điện thoại theo đúng dáng index (`e2e_khung.js`).
2. Hôm nay + widget (`e2e_bill_realtime.js`, `e2e_widgets_toan_app.js`, `e2e_thong_bao.js`).
3. Báo cáo (`e2e_bao_cao*.js`), Vận hành (Chi phí / Tiền mặt / Bill), Kho (`e2e_kiem_toan_kho.js`, `e2e_goi_y_dat_hang.js`), Nhân sự (`e2e_nhan_su.js`), Menu / KM (`e2e_menu_cogs.js`), Tự động & Engine 2.

### Đợt 5 — Kiểm toàn bộ + giao
- Toàn bộ e2e chạy trên **cả bản cũ lẫn bản mới**; ảnh 390 / 853 / 1366 so cạnh nhau; `check_boundaries` «RANH GIỚI SẠCH», `check_paths` «ĐƯỜNG DẪN SẠCH».
- Gói `giao_file/dot_xx_giao_dien_moi/`: chỉ thêm `posgieo_moi.html`, `quanlygieo_moi.html` (bản `ban_deploy/giangsinh/`) — chạy song song, không đè app thật.
- Sau khi dùng thật ổn → đợt gộp vào gốc, cập nhật `CLAUDE.md`, `docs/TRANG_THAI.md`, `docs/GIAO_DIEN_QUANLY.md`.

## 4. Không làm (ngoài phạm vi)
- Không đổi chức năng, không thêm / bớt màn, không đổi dữ liệu, không sửa JS đã phát hành, không đụng `index.html` / file TC33–XOFA.

## 5. Rủi ro & cách chặn
| Rủi ro | Chặn |
|---|---|
| Đổi khung làm JS module không tìm thấy phần tử | Danh sách selector khoá (Đợt 0) + test đối chiếu |
| Bản mới lệch file gốc khi sửa nghiệp vụ | Bản mới là file SINH, điểm neo «đúng 1 chỗ» báo lỗi ngay |
| Chậm luồng bán | Không CDN mới; hiệu ứng (kính, tuyết) tắt được và có `prefers-reduced-motion` |
| Màn quanlygieo quá nhiều (51 mục) | Làm theo cụm, mỗi cụm duyệt ảnh trước khi sang cụm sau |

## 6. Cần chủ dự án quyết định trước khi bắt đầu
1. **Màu**: (a) giữ hồng Gieo `#E23A5D`, chỉ lấy *dáng* của index (kính, thẻ, nav nổi, font, bo góc) — đề xuất; hay (b) dùng luôn xanh băng `#0c3f79` của bản Giáng sinh?
2. **Yếu tố Giáng sinh** (tuyết, chữ Merry Christmas): có đưa vào bản mới không, hay làm bản thường + bản Giáng sinh sinh tự động như index?
3. **Cách triển khai**: file mới chạy song song `posgieo_moi.html` / `quanlygieo_moi.html` (đề xuất) hay sửa thẳng file gốc?
4. **Thứ tự**: posgieo trước (đề xuất — nhỏ hơn, ảnh hưởng nhân viên bán hằng ngày) hay quanlygieo trước?
