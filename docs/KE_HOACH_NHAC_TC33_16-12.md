# Kế hoạch — Nhạc quán The cafe 33 (16/12/2026)

Khách quét QR trên bàn → **`music33.html`** → dán link YouTube → `manage.html` (Mi Pad 7, Cốc Cốc) phát trên loa quán.
Mẫu giao diện: `docs/mau/mau_nhac_tc33_v3.html` (v1, v2 bỏ). Kỹ thuật nhúng: tài liệu «Kỹ thuật nhúng YouTube (See The Light)» — IFrame Player API, một player, đổi bài bằng `loadVideoById`.

**Trạng thái:** bước 1 (trang khách `music33.html`) XONG 16/12, chưa deploy. Bước 2 (khung nhạc + List quán + Quảng cáo + Từ cấm trong `manage.html`) CHƯA làm.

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
| 16 | **Từ cấm** (16/12): dán link → hiện tên bài → lọc tên bài + tên kênh theo từ cấm, **so đúng dấu** (Unicode NFC, không bỏ dấu, nguyên từ). Danh sách khởi đầu do chủ dự án đưa: rap, drill, remix, đám cưới, mày, tao + Claude thêm các từ thô tục / thể loại không hợp quán chill (xem `TU_CAM` trong `music33.html`). |

## 2. Dữ liệu — RTDB (không đụng cấu trúc `customers`)

```
nhac_tc33/                      (đọc công khai)
  yeu_cau/{pushId}  { vid, ten, tacGia, dai, tenKhach, sdtAn, khoa, luc, tt }
                     tt: 'cho' | 'dang' | 'xong' | 'chan' | 'loi'    khoa = sha256('music33|' + sđt) 32 ký tự (đếm lượt, không lộ số)
  dang_phat         { vid, ten, tacGia, nguon: 'khach'|'quan', id, tenKhach, dai, batDau, dungTai }
                     batDau = giờ máy chủ (ms) ứng với giây 0 của bài; dungTai = giây đang dừng (null khi đang phát)
  list_quan/{pushId}{ vid, ten, tacGia, dai, thuTu }
  cau_hinh          { kieu: 'ngau_nhien'|'thu_tu', viTri }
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

## 5. manage.html — khung nhạc (BƯỚC 2, chưa làm; JS tách file `nhac_quan.v1.js`, nạp kèm)
- Khung nằm trong `#sidebar`, **ngoài `#nav` / `#view`** (render() không đụng tới) → chuyển mục không ngắt nhạc.
- Vòng phát:
  - đang phát list quán + có yêu cầu `cho` cũ nhất với `luc + 5s ≤ bây giờ` → phát bài khách (`tt='dang'`, ghi `dang_phat`);
  - hết bài (ENDED) → `tt='xong'` → bài khách kế tiếp, không có thì list quán (ngẫu nhiên / thứ tự, nhớ `viTri`);
  - Chặn bài đang phát → bỏ qua ngay; chặn bài đang chờ → không phát;
  - lỗi phát → `tt='loi'`, sang bài kế. Tạm dừng → ghi `dang_phat.dungTai`.
- Trình duyệt chặn tự phát có tiếng khi vừa mở trang → nút «Chạm để bật nhạc».
- Hộp «Nhạc quán»: tab List quán (dán link, xoá, kéo đổi thứ tự, Ngẫu nhiên / Thứ tự), tab Quảng cáo (ảnh lên Storage, tiêu đề, mô tả, giá, nhãn, bật / tắt), danh sách **từ cấm thêm** (`tu_cam`).

## 6. Giao file
- Gói `giao_file/dot_16-12_music33/` (bước 1): `public/music33.html` + `HUONG_DAN.txt` (lệnh `cp`, rules).
- QR in dán bàn: `https://the-cafe-33.web.app/music33.html`.

## 7. Còn mở
- Đề xuất chưa chốt: chặn gửi trùng bài đang chờ; bài bị chặn trả lại lượt. (chưa làm)
- Nhiều máy cùng mở manage: chỉ máy bật «Máy này phát nhạc» (lưu theo máy) mới phát; máy khác chỉ xem + chặn được. (chờ chủ dự án xác nhận)
- Duyệt danh sách từ cấm Claude thêm.
