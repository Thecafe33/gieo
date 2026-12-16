# Kế hoạch — Nhạc quán The cafe 33 (16/12/2026)

Khách quét QR trên bàn → **`music33.html`** → dán link YouTube → `manage.html` (Mi Pad 7, Cốc Cốc) phát trên loa quán.
Mẫu giao diện: `docs/mau/mau_nhac_tc33_v3.html` (v1, v2 bỏ). Kỹ thuật nhúng: tài liệu «Kỹ thuật nhúng YouTube (See The Light)» — IFrame Player API, một player, đổi bài bằng `loadVideoById`.

**Trạng thái (16/12):** bước 1 (trang khách `music33.html`) + bước 2 (khung nhạc + List quán + Quảng cáo + Từ cấm trong `manage.html`, `nhac_quan.v1.js`) XONG, chưa deploy — gói `giao_file/dot_16-12_music33/`.

## 1. Quyết định đã chốt (chủ dự án)

| # | Nội dung |
|---|---|
| 1 | **Không kiểm WiFi** — quét QR tại bàn là đủ. |
| 2 | Phát nền: chủ dự án đã thử, chạy được (Cốc Cốc). Không làm gì đặc biệt. |
| 3 | Bài khách **tự phát sau 5 s**; manage có nút **Chặn** (không chặn thì bài cứ phát). |
| 4 | Bài khách **cắt ngang list quán** sau 5 s. Bài khách **không bao giờ cắt ngang** bài khách khác — xếp hàng. Hết bài khách → về list quán. |
| 5 | Bài khách **≤ 8 phút**; list quán không giới hạn. |
| 6 | Khách nhập **SĐT**; SĐT chưa có tên trong `customers` → hỏi **tên**, tạo hồ sơ `customers` (cùng trường như `submitRegister` của index.html, nhưng **`total_points: 0`** — chủ dự án chốt «không tặng điểm», `source: 'app_music33'`). Không hỏi gì thêm. |
| 7 | Mỗi SĐT tối đa **3 bài / 60 phút**. |
| 8 | Giới hạn 8 phút + 3 bài + **từ cấm** **chỉ kiểm ở trang khách** — manage không duyệt lại. |
| 9 | Chặn = **chỉ chặn bài**, không chặn SĐT. |
| 10 | List quán: **dán link từng bài**; chế độ **Ngẫu nhiên / Theo thứ tự** chọn ở manage. |
| 11 | Không thanh âm lượng. Không quan tâm quảng cáo YouTube. |
| 12 | Khung nhạc ở **nửa dưới sidebar** manage; mở rộng nhạc / mở rộng menu (nhạc thu thành thanh nhỏ). Video nhỏ để YouTube tự chọn chất lượng thấp. |
| 13 | Chủ dự án mở quyền **chỉ đọc** nhánh nhạc mới cho người chưa đăng nhập (+ quyền tạo yêu cầu — mục 3). |
| 14 | Trang khách nền **trắng hoặc đen** (làm: theo chế độ sáng / tối của máy khách). Giao diện đơn sắc, thẻ nổi mềm, đĩa CD nhô khỏi thẻ «đang phát», hàng chờ kiểu Playlist (ảnh mẫu chủ dự án gửi 16/12); **phông Cal Sans cho toàn trang** (có bộ chữ tiếng Việt trên Google Fonts). Lời nhắc ngắn, trung tính, không emoji; lỗi trên ô dán link, kết quả ở thanh trên cùng. |
| 15 | **Quảng cáo**: thẻ trượt trên trang + màn 5 giây không bỏ qua được sau khi bấm Gửi (bài vào hàng chờ sau màn này). Không có quảng cáo nào bật → gửi thẳng. |
| 17 | 16/12 (duyệt giao diện khách): bỏ logo «33» cạnh tên quán; **bỏ thanh thời gian** ở trang khách (khỏi đồng bộ với manage — `batDau` chỉ còn dùng ước lượng phút chờ). **`music33.html` không có bất kỳ ghi chú nào** (khách xem được mã nguồn — không lộ tên file / cơ chế hệ thống); giải thích nằm ở tài liệu này; `tests/music33.test.js` báo nếu có ghi chú. manage giữ ngôn ngữ giao diện của manage (phông, màu, biến sáng / tối). |
| 16 | **Từ cấm** (16/12): dán link → hiện tên bài → lọc tên bài + tên kênh theo từ cấm, **so đúng dấu** (Unicode NFC, không bỏ dấu, nguyên từ). Danh sách khởi đầu do chủ dự án đưa: rap, drill, remix, đám cưới, mày, tao + Claude thêm các từ thô tục / thể loại không hợp quán chill (xem `TU_CAM` trong `music33.html`). |

## 2. Dữ liệu — RTDB (không đụng cấu trúc `customers`)

```
nhac_tc33/                      (đọc công khai)
  yeu_cau/{pushId}  { vid, ten, tacGia, dai, tenKhach, sdtAn, khoa, luc, tt }
                     tt: 'cho' | 'dang' | 'xong' | 'chan' | 'loi'    khoa = sha256('music33|' + sđt) 32 ký tự (đếm lượt, không lộ số)
  dang_phat         { vid, ten, tacGia, nguon: 'khach'|'quan', id, tenKhach, dai, batDau, dungTai }   (chỉ máy phát ghi)
  may_phat          { id, ten, luc }   ← máy đang giữ quyền phát (mã máy lưu localStorage nhac_quan_may_id)
                     batDau = giờ máy chủ (ms) ứng với giây 0 của bài; dungTai = giây đang dừng (null khi đang phát)
  list_quan/{pushId}{ vid, ten, tacGia, dai, thuTu }
  cau_hinh          { kieu: 'ngau_nhien'|'thu_tu', viTri: id bài quán vừa phát }
  quang_cao/{id}    { tieuDe, moTa, gia, nhan, anh (https), bat, thuTu }
  tu_cam/{id}       "chuỗi"   ← từ cấm manage thêm (vd tên nghệ sĩ khó bản quyền), so đúng dấu như danh sách có sẵn
nhac_tc33_sdt/{pushId}  "0912345678"   (CHỈ máy đã đăng nhập đọc được — SĐT đầy đủ cho manage)
```
- Ghi yêu cầu = MỘT lần `update` 2 đường (`nhac_tc33/yeu_cau/{id}` + `nhac_tc33_sdt/{id}`).
- `vid` luôn qua regex `^[A-Za-z0-9_-]{11}$`; mọi chuỗi khách nhập / tên bài từ YouTube đều **escape**.

## 3. Rules RTDB — `docs/nhac_tc33_rules_rtdb.json` (chủ dự án dán vào console)
- `nhac_tc33`: đọc công khai, ghi cần đăng nhập; `yeu_cau/$id`: người chưa đăng nhập chỉ **tạo mới**, `tt = 'cho'`, `luc = now`, `dai ≤ 480`, kiểm kiểu / độ dài; `.indexOn: ["luc", "khoa"]`.
- `nhac_tc33_sdt`: chỉ máy đã đăng nhập đọc; khách chỉ tạo mới, đúng dạng SĐT.
- Firestore `customers`: trang dùng đúng quyền index.html đang dùng (đọc + tạo hồ sơ) — không cần đổi.

## 4. Trang khách `music33.html` — XONG
1. Vào là thấy bài đang phát (đĩa than dùng ảnh bìa video), quảng cáo trượt, phiếu «Tiếp theo» (ước lượng phút chờ).
2. Dán link → `M33.ytId()` → **player ẩn duy nhất** phát tắt tiếng vài giây để đọc tên bài / kênh / thời lượng, bắt lỗi 100 / 101 / 150 → hiện tên bài → lọc 8 phút + từ cấm.
3. Bấm Gửi: lần đầu hỏi SĐT (bảng dưới), số chưa có tên → hỏi tên (tên thô tục bị từ chối) → đếm lượt theo `khoa` trên máy chủ → màn quảng cáo 5 giây → ghi yêu cầu → thanh «Đã thêm … · Vị trí n · khoảng m phút».
4. Theo dõi bài của mình: «Đến lượt bài của bạn», «Quán đã bỏ qua …»; mất mạng → thanh giữ tới khi nối lại.
- Logic thuần giữa mốc `[M33-THUAN-BAT-DAU]` / `[M33-THUAN-KET-THUC]`. Kiểm: `tests/music33.test.js` (từ cấm đúng dấu, link, lượt, hàng chờ) + `node tools/music33/e2e_music33.js [thư mục ảnh]` (40 mục, Chromium + Firebase / YouTube giả).
- **Cần thử trên máy thật**: player ẩn phát tắt tiếng để đọc thông tin — trình duyệt chặn tự phát kể cả tắt tiếng (vd iPhone chế độ tiết kiệm pin) thì sau 15 giây báo «Chưa đọc được bài này».

## 5. manage.html — khung nhạc — XONG 16/12 (`nhac_quan.v1.js` + `<style id="manage-nhac-quan">` + `<section id="nhacQuan">` trong `#sidebar`)
- Khung nằm trong `#sidebar`, **ngoài `#nav` / `#view`** → chuyển mục không ngắt nhạc. Khung dựng MỘT lần; video (`#nqVideo`) không bao giờ bị dựng lại / `display:none` (khi thu thì đưa ra ngoài màn).
- Bố cục (nhớ theo máy, `localStorage nhac_quan_khung`): chia đôi · mở rộng nhạc (`#sidebar.nq-nhac`, ẩn menu) · thu nhạc (`.nq-menu`, thanh nhỏ). Sidebar hẹp 761–1050px: nút tròn, bấm → khung nổi. Điện thoại: trong ngăn menu.
- **Một máy phát** (`nhac_tc33/may_phat`): «Phát trên máy này» → máy đó phát; máy khác bấm thì nhận phát, máy cũ tự thôi; máy từng phát tự nhận lại khi chưa máy nào giữ. Máy không phát chỉ xem + Chặn + cài đặt. *(Claude làm thêm để tránh 2 máy cùng phát — báo chủ dự án 16/12.)*
- Vòng phát (logic thuần `NQT.quyetDinh` / `quanKeTiep`, giữa mốc `[NQ-THUAN-*]`): bài quán + bài khách `cho` cũ nhất đã ≥ 5 s → phát bài khách (`tt='dang'`, bài quán bị cắt nhớ giây); bài khách không cắt nhau; hết bài → `xong` → bài khách kế / bài quán bị cắt (phát tiếp đúng giây) / bài quán kế (thứ tự hoặc ngẫu nhiên khác bài vừa phát, nhớ `cau_hinh/viTri`); lỗi → `loi`, sang bài kế (cả list quán lỗi → dừng, báo). Mở lại manage giữa bài → phát tiếp đúng bài trong `dang_phat`.
- Chặn (bấm 2 lần — lần đầu nút đổi «Chặn?»): bài đang chờ / đang phát (đang phát → bỏ qua ngay, cả khi chặn từ máy khác). Bỏ qua: bài khách → `xong`. Tạm dừng → `dang_phat.dungTai`.
- Chặn tự phát có tiếng → «Chạm để bật nhạc» (chạm bất kỳ đâu trên trang là phát).
- Hàng chờ: chữ đầu tên khách, tên + **SĐT đầy đủ** (`nhac_tc33_sdt`, đọc một lần mỗi bài), vòng đếm 5 giây cho bài vừa gửi.
- Hộp ⚙ (`openDialog` của manage): **List quán** (dán link → player ẩn tắt tiếng đọc tên + thời lượng; trùng / sai / cấm nhúng báo tại chỗ; Ngẫu nhiên / Thứ tự; lên / xuống; xoá bấm 2 lần) · **Quảng cáo** (tiêu đề, mô tả, giá, nhãn, ảnh — thu ≤ 900px JPEG rồi lên Storage `nhac_tc33/qc/`; bật / tắt; lên; sửa; xoá) · **Từ cấm** (thêm từ riêng, so đúng dấu, không trùng). Dữ liệu đổi giữa lúc gõ không mất chữ.
- Kiểm: `tests/nhac_quan.test.js` (logic) + `node tools/music33/e2e_manage_nhac.js [thư mục ảnh]` (58 mục — manage.html thật, Firebase / YouTube giả: 1280×800, chặn tự phát, 900×800 sidebar hẹp, 390 điện thoại).

## 6. Giao file
- Gói `giao_file/dot_16-12_music33/`: `public/{music33.html, manage.html, nhac_quan.v1.js}` (từ `ban_deploy/giangsinh/`) + rules + `HUONG_DAN.txt`. `manage.html` so với bản đã deploy 04/12 (gói Gấu Noel v6) chỉ khác phần nhạc.
- Xem thử trang khách không cần deploy: `docs/mau/music33_xem_thu.html` (sinh bằng `node tools/music33/tao_xem_thu.js`).
- QR in dán bàn: `https://the-cafe-33.web.app/music33.html`.

## 7. Còn mở
- Đề xuất chưa chốt: chặn gửi trùng bài đang chờ; bài bị chặn trả lại lượt. (chưa làm)
- Duyệt danh sách từ cấm Claude thêm.
