# Sổ doanh thu 3 quán ghi từ tab Tiền mặt `manage.html` (21/12) — CHƯA deploy

Chủ dự án yêu cầu đích danh (21/12). Thay cơ chế cũ: `pos.html` mỗi sáng tự ghi doanh thu TC33 lên Google Sheet bằng khoá service account **nằm trong mã trang** (lộ khoá; chỉ đọc `B1:C200` nên từ khi sổ quá 200 dòng (~10/10) chèn sai chỗ + lặp dòng, mỗi máy POS một lần).

## Đã chốt
- Ba quán ghi từ tab **Tiền mặt** của `manage.html`, lúc bấm **Xác nhận** thực nhận (lần đầu). Sửa thực nhận → KHÔNG ghi lại (thực nhận chỉ là tiền mặt, doanh thu gồm cả CK). Ngày hôm nay không tự ghi (ngày chưa hết) — bấm chip «Ghi sổ» sau khi đóng cửa.
- Quán nghỉ → ghi 0.
- Cách tính: TC33 giữ nguyên cách cũ (chỉ đồ uống: bỏ loại ăn vặt / đồ ăn / snack + dòng «khác»); XOFA bỏ món `isFood`; Gieo Gieo = Σ total (chỉ bán nước).
- Khoá KHÔNG nằm trong mã: Cloud Function `gieoSoDoanhThu` (codebase riêng `gieo-sodoanhthu`, `functions/sodoanhthu/`) chạy bằng service account mặc định của Functions. App gọi bằng `fetch` + ID token, chỉ email trong `quanLyEmails` (`cau_hinh.json`).
- Sổ: TC33 và Gieo Gieo cùng một hộ kinh doanh → file Sổ The cafe 33 có 3 tab: `The cafe 33` (riêng), `Gieo Gieo` (riêng), `S1a-HKD` (chung = công thức `SUMIFS` hai tab riêng theo ngày; hàm chèn dòng mới kèm công thức theo locale — `vi_VN` dùng `;`). XOFA (hộ XOLIFA) ghi file riêng, tab `S1a-HKD`, không gộp.
- `pos.html`: gỡ hẳn `SHEETS_CONFIG` / `checkAndSyncDailyRevenue` / `createServiceAccountJWT` / `getAccessToken` / `writeToGoogleSheets` / `showSyncToast` (ghi chú `[SỔ DOANH THU 21/12]`). `syncDataFromSheet` giữ nguyên.

## Cách ghi (`functions/sodoanhthu/core.js`)
- Đọc cả cột B theo **số serial ngày** (không theo chữ), tìm dòng tiêu đề và dòng «Tổng cộng».
- Ngày đã có → ghi đè cột D (dòng lặp cũ cũng được ghi cùng số). Chưa có → chèn trước ngày lớn hơn kế tiếp, hoặc ngay trên «Tổng cộng»; ghi đủ định dạng (viền, Times New Roman, tiền `#,##0 đ`).
- `maxInstances:1, concurrency:1` → các lượt ghi xếp hàng, không chèn chồng.
- Trạng thái Firestore `so_doanh_thu_ghi/{quan}_{yyyy-mm-dd}` `{soTien, tab, cach, luc, ok}` → chip trong tab Tiền mặt hiện «Đã ghi sổ …».
- Lỗi 403/404 → `sheet_chua_chia_se` kèm email service account cần chia sẻ.

## Giao diện
- `manage.html`: chip `sdtChip` dưới khối thực nhận mỗi ngày đã nhập (`<style id="manage-so-doanh-thu">`, class `sdt*`); nút «Ghi Sổ doanh thu» trên thanh công cụ tab → hộp ghi bù theo khoảng ngày (`sdtMo` / `sdtGhiKhoang`). Gọi qua `backend.soDoanhThuGoi` / `backend.soDoanhThuTrangThai`.
- Trang độc lập **`ghi_so_doanh_thu.html`**: ghi bù dài (mặc định Gieo Gieo từ 01/06 tới hôm qua, bỏ các ngày 0đ trước ngày bán đầu tiên), chia từng tháng, có nhật ký. Không có khoá / mật khẩu trong trang.

## Dọn Sổ 21/12 (đã làm trực tiếp trên Sheet)
- `S1a-HKD` (file TC33): xoá 4 dòng lặp, xếp 19/12 + 20/12 đúng chỗ, sửa diễn giải dòng 26/06; Tổng cộng 222.877.000 → 219.725.000.
- Tạo tab `The cafe 33` (bản sao giá trị) và `Gieo Gieo` (rỗng, Tổng cộng bằng công thức INDIRECT). Đầu trang tab Gieo vẫn mang tên / địa chỉ / MST TC33 (cùng hộ).
- `S1a-HKD` D11:D364 → công thức SUMIFS hai tab riêng (tổng không đổi).
- Sổ XOLIFA: thứ tự sạch, thiếu 18–20/12 → ghi bù sau deploy.

## Deploy (chủ dự án)
1. `~/MyCafeWeb/firebase.json` thêm codebase `{"source":"functions/sodoanhthu","codebase":"gieo-sodoanhthu"}`, chép thư mục, `firebase deploy --only functions:gieo-sodoanhthu`.
2. Chia sẻ 2 file Sổ (Người chỉnh sửa) cho service account mặc định của Functions (email hiện trong lỗi nếu chưa chia sẻ).
3. Hosting: `pos.html` (GẤP — pos cũ còn ghi vào `S1a-HKD` mỗi sáng, giờ là tab công thức), `manage.html`, `ghi_so_doanh_thu.html`.
4. Ghi bù: Gieo từ 01/06; TC33 19–20/12; XOFA 18–20/12.
5. Nên tạo khoá mới / xoá khoá cũ của `bot-sheet@…` (đã lộ trong pos cũ và file XOLIFA).

## Mỗi năm một bộ tab (21/12, chủ dự án yêu cầu)
- Tên tab = «<tên gốc> <năm>»: Sổ TC33 `The cafe 33 2026` / `Gieo Gieo 2026` / `S1a-HKD 2026`; Sổ XOLIFA `S1a-HKD 2026` (đã đổi tên 21/12 — công thức tab chung tự đổi theo, tổng không đổi). `cau_hinh.json` giữ TÊN GỐC.
- Tab 2027 đã tạo sẵn 21/12 (rỗng, «Kỳ kê khai: 2027», Tổng cộng = `IF(ROW()>11;SUM(INDIRECT(…)))`). Năm sau nữa: hàm tự tạo khi ghi ngày đầu tiên của năm (`damBaoTab`: nhân bản tab năm gần nhất trước đó → `C.lenhDonTabNam` xoá số liệu, đặt công thức Tổng cộng + định dạng tiền, đổi «Kỳ kê khai»). Không có tab năm nào để chép → lỗi `sheet_thieu_tab`.
- Khoảng ngày vắt qua năm → `C.chiaNam` tách, mỗi năm ghi tab của năm đó; tab chung năm N cộng `The cafe 33 N` + `Gieo Gieo N`.
- Hàm cũ (trước bản này) tìm tab không có năm → sau khi đổi tên sẽ báo thiếu tab cho tới khi deploy bản mới.

## Kiểm
`tests/so_doanh_thu.test.js` (25), `tools/so_doanh_thu/e2e_manage_so_doanh_thu.js` (32, khổ 1366 + 390), `tools/so_doanh_thu/e2e_trang_ghi_bu.js` (12), `tools/so_doanh_thu/thu_tab_nam.js` (12 — chạy cả index.js với Firebase + Sheets giả: khoảng 30/12/2026 → 02/01/2027 tự tạo tab 2027).
