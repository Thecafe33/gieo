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
  cau_hinh          { kieu: 'ngau_nhien'|'thu_tu', viTri: id bài quán vừa phát, cat: {id, giay, luc} chỗ bài quán bị cắt (v2) }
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

## 6b. Sửa sau chạy thật — `nhac_quan.v2.js` (16/12, CHƯA deploy; v1 đã deploy nên không sửa v1)
Chủ dự án báo (Mi Pad, Chrome): (1) khung nhạc tràn khỏi sidebar; (2) chuyển bài xoay «đang tải» mãi, đồng hồ vẫn chạy, F5 thì phát ở giây đã đếm; (3) bài khách chen vào cũng kẹt như vậy, trang khách báo «đang phát» khi chưa có tiếng.
- `dang_phat` + `yeu_cau/{id}/tt = 'dang'` chỉ ghi khi YouTube báo PLAYING (`khiDangKeu`); `batDau` lấy theo giây thật của player → trang khách / F5 không chạy trước. Lúc chờ: khung ghi «Đang tải bài…», bài đó không hiện lại ở «Tiếp theo».
- Canh kẹt (`canhKet` trong `nhip`): 8 s sau lệnh phát mà chưa PLAYING → `dungLaiPlayer` (huỷ iframe, tạo player mới mở thẳng bài + giây — như F5, không tải lại trang), tối đa 2 lần; vẫn xoay → coi là lỗi bài, sang bài kế; nếu là bị chặn tự phát → «Chạm để bật nhạc».
- Hết bài → sang bài kế sau 250 ms (không gọi `loadVideoById` ngay trong sự kiện ENDED).
- Chỗ bài quán bị cắt (`S.quanCat`, trước chỉ trong bộ nhớ → F5 là mất, list quán phát lại từ đầu) lưu thêm lên **`nhac_tc33/cau_hinh/cat` {id, giay, luc}** (`datQuanCat`); hết bài khách → phát tiếp đúng giây kể cả sau F5 / đổi máy; phát tiếp hoặc Bỏ qua bài quán → xoá; chỗ cắt quá 12 giờ → bỏ. Rules không đổi (manage đã đăng nhập ghi được).
- Trang khách `music33.html` (cùng đợt, chủ dự án yêu cầu): từ cấm chỉ báo «Bài hát không hợp với quán — Bạn chọn bài khác nhé.», KHÔNG nêu từ; link bị từ chối (sai dạng, cấm nhúng, đã xoá, dài > 8 phút, từ cấm) tự xoá khỏi ô nhập (lỗi mạng thì giữ để gửi lại); đĩa xoay phóng ảnh `hqdefault` (4:3 có sẵn 2 dải đen) `auto 136%` cho hình 16:9 phủ kín đĩa.
- CSS: `.nq` cuộn bên trong (`overflow-y:auto`, ẩn thanh cuộn), các phần không co lại → không tràn khỏi sidebar khi màn thấp / chữ to.
- Không kiểm được YouTube thật ở đây (mạng chặn) — e2e dùng player giả có chế độ «kẹt tải» (`window.__ketTai`): 69 mục; trang khách 41 mục.
- Gói `giao_file/dot_16-12_music33_sua/`: `manage.html` + `nhac_quan.v2.js` + `music33.html` (giữ `nhac_quan.v1.js` trên host, vô hại).

## 6c. Nhạc đứng khi tab manage ở nền — `nhac_quan.v3.js` (17/12, CHƯA deploy)
Chủ dự án báo: YouTube thường phát nền mượt, còn qua manage thì sang bài mới 5–10 s là đứng «đang tải», phải mở lại tab bấm Phát.
- Nghi 1 (v2): canh kẹt 8 s phá iframe, dựng player mới — Chrome không cho player MỚI tự phát ở tab nền → đứng. v3: tab ẩn (`document.hidden`) thì không bao giờ dựng lại, chỉ `playVideo()` lại player cũ (3 s / lần, `thuPhatLai`); mở lại tab → 3 s rồi mới canh kẹt.
- Nghi 2 (cả v1/v2): YouTube tự PAUSED giữa bài, không ai phát lại. v3: `khiTuDung` (PAUSED mà chủ quán không bấm Tạm dừng → 0,8 s phát lại) + `giuNhacChay` mỗi nhịp + `visibilitychange` (mở lại tab → phát lại ngay).
- Chưa thử được trên YouTube thật (mạng ở đây chặn) — e2e giả lập tab ẩn: 72 mục. Nếu vẫn đứng: báo lại kèm việc tab manage đang ở nền hay màn hình tắt.
- Gói `giao_file/dot_17-12_music33_nen/`: `manage.html` + `nhac_quan.v3.js` + `music33.html` (gồm luôn bản sửa 16/12 — deploy gói này là đủ, dù đã hay chưa deploy gói `dot_16-12_music33_sua`).

## 6d. Ảnh quảng cáo không tải lên được — `nhac_quan.v4.js` (17/12, CHƯA deploy)
Chủ dự án báo: hộp Quảng cáo không tải ảnh lên, chỉ báo «Không lưu được (ảnh hoặc mạng)». Lời báo cũ không nói mã lỗi. Nghi Storage rules chặn thư mục mới `nhac_tc33/qc/` (dự án đã gặp Storage bị chặn ở ảnh dụng cụ quanlygieo → có «tầng 3» nhúng ảnh vào Firestore).
- v4: `taiStorage` (hạn 15 s) → hỏng thì `anhNhung` (≤ 640px, JPEG 0,72, ~40–90 KB) lưu `data:image/jpeg;base64` thẳng vào `quang_cao/{id}/anh`; lời báo ghi mã lỗi Storage (`maLoiKho`). `NQT.urlAnh` + `urlAnhHopLe` (music33) nhận thêm `data:image/(jpeg|png|webp);base64` (ký tự base64 thuần — không phá CSS / HTML).
- Không đổi rules RTDB. Storage rules tuỳ chọn: `docs/nhac_tc33_rules_storage.txt`.
- Gói `giao_file/dot_17-12_music33_anh_qc/` (manage.html + nhac_quan.v4.js + music33.html) — gộp luôn các gói 16/12 sửa và 17/12 nền.

## 6e. Banner mặc định «Cafe in bed» + popup chi tiết — `music33.html` (17/12, CHƯA deploy)
- Chủ dự án duyệt mẫu `docs/mau/mau_music33_banner_cafe_in_bed_v4.html`. Banner mặc định luôn đứng đầu băng chuyền (cứng trong trang, không có công tắc ở manage): «Cafe in bed» · «Đặt trước» · «15K/1h», nền ảnh mờ trắng hoà viền đen, khung kính lỏng viền cầu vồng, chữ «The cafe 33» Cal Sans hiệu ứng kính nổi (KHÔNG dùng ảnh logo).
- Bấm bất kỳ banner → popup GIỮA màn (không bottom sheet), bấm ngoài / ✕ / Esc để đóng. Banner mặc định có nút «Đặt ngay · 15K/1h» → https://the-cafe-33.web.app; banner quán (manage) chỉ hiện chi tiết.
- Banner mặc định KHÔNG vào quảng cáo 5 giây (`xemQc` vẫn chỉ dùng quảng cáo của manage).
- Kiểm: `tools/music33/e2e_music33.js` (49 mục). Gói `giao_file/dot_17-12_music33_banner/` (gộp mọi gói nhạc chưa deploy).

## 6f. Hộp cấu hình nhạc làm lại — `nhac_quan.v5.js` (17/12, CHƯA deploy; v4 + banner đã deploy 17/12)
- Mẫu duyệt `docs/mau/mau_manage_nhac_cau_hinh_v1.html`. `openDialog(..., 'nqh-dlg')`: cột trái tối (đĩa xoay theo ảnh bài, tên bài đang phát, 3 mục có số đếm), cột phải theo mục. Gỡ lớp `nqh-dlg` khi đóng (openDialog chỉ gỡ các lớp nó biết).
- List quán: ảnh bài, tổng thời lượng, kéo ⠿ đổi thứ tự (Pointer Events — chuột + cảm ứng; đánh lại thuTu 1..n một lần update), nút ⋯ mở Lên / Xuống / Xoá (Xoá vẫn bấm 2 lần).
- Quảng cáo: thẻ xem trước (thẻ «Cafe in bed» mặc định chỉ để xem), bấm ảnh = sửa, ⋯ = Lên / Sửa / Xoá. Từ cấm: «Của quán» + «Có sẵn ở trang khách» (chỉ xem).
- Thông báo: `<dialog>` showModal nằm ở top-layer nên `#toast` của manage luôn bị lớp mờ che → khi hộp mở, `bao()` hiện thông báo `#nqhTb` TRONG hộp (xanh = xong, vàng = cảnh báo, ví dụ Storage hỏng). Vòng phát nhạc không đổi.
- Kiểm: `tools/music33/e2e_manage_nhac.js` (81 mục). Gói `giao_file/dot_17-12_music33_hop_cau_hinh/`.

## 6g. Tab nền + khách gọi bài → đồng hồ chạy mà không có tiếng — `nhac_quan.v6.js` (17/12, CHƯA deploy)
- Chẩn đoán: YouTube nhúng bị trình duyệt chặn tự phát CÓ TIẾNG (hay gặp khi tab ở nền nạp bài mới) thì tự phát CÂM — vẫn báo PLAYING, giây vẫn tăng → v2–v5 tưởng đang phát bình thường. Chưa đo được trên máy thật (sandbox không có YouTube).
- `giuTieng()` mỗi nhịp + lúc kêu: `isMuted()` / `getVolume()` → `unMute()` + `setVolume(100)`; vẫn câm 3 nhịp khi tab mở → «Chạm để bật nhạc» (chạm bất kỳ → unMute + playVideo).
- `canhDungGiay()`: đã kêu mà giây đứng yên > 10 s → tab nền: `seekTo` + `playVideo`; tab mở: dựng lại player tại giây đó.
- Nhật ký phát (80 dòng, `localStorage nhac_quan_nk`, còn sau F5): ⚙ → «Nhật ký phát» → Chép. Còn lỗi → chủ dự án gửi nhật ký.
- Kiểm: `tools/music33/e2e_manage_nhac.js` (88 mục). Gói `giao_file/dot_17-12_music33_tieng_nen/` (manage.html + nhac_quan.v6.js, thay gói hộp cấu hình v5 chưa deploy).

## 6h. Nhật ký chạy thật 17/12 → `nhac_quan.v7.js` (CHƯA deploy)
- Máy phát: Chrome 156 trên Linux (máy tính). Nhật ký: KHÔNG có dòng «CÂM» → giả thuyết v6 sai. Thật: tab nền, bài mới nạp vẫn phát ~14–30 giây (phần tải sẵn) rồi «đang tải» mãi; tua lại không ăn; mở tab là chạy. Nhịp của trang lặng 12 phút (bị hãm / đóng băng).
- v7: nhịp 1 giây bằng Web Worker; giây đứng yên > 4 s ở nền → NẠP LẠI bài tại đúng giây (cách nạp bài mới ở nền đã chạy được); chưa kêu sau 25 s ở nền → nạp lại; âm nền 40 Hz biên độ 0,001 (Web Audio, từ lần chạm đầu) giữ tab «có tiếng».
- Đây là chữa cháy (vẫn có thể ngắt vài giây mỗi ~15–30 giây khi tab ở nền). Cách gốc chưa làm, chờ chủ dự án chọn: (a) mở manage ở CỬA SỔ riêng, không thu nhỏ (Chrome Linux không coi cửa sổ bị che là ẩn) — không cần code; (b) cửa sổ phát nhạc nổi (Document Picture-in-Picture, Chrome ≥ 116) chứa player — cần mẫu duyệt.
- Kiểm: `tools/music33/e2e_manage_nhac.js` (90 mục). Gói `giao_file/dot_17-12_music33_nen_v7/` (thay gói tieng_nen v6 chưa deploy).

## 6i. Chuyển bài ở nền → bài kế đứng «chưa chạy» — `nhac_quan.v8.js` (18/12, CHƯA deploy)
- Máy phát thật: **máy tính bảng Android, trình duyệt Cốc Cốc** (cho phát nền; UA bản máy tính nên trước tưởng Linux). Nhật ký 14:18: bài đang phát ở nền chạy tới hết; hết bài → nạp bài kế → YouTube «chưa chạy» (-1) → «đang tải» → «chưa chạy» mãi, gọi phát lại không ăn; mở tab → chạy ngay.
- Trang iPod của chủ dự án (chuyển bài ở nền mượt): ENDED → `ipBuoc(1)` → `loadVideoById` NGAY trong sự kiện. v2–v7 thì chờ 250 ms + nhịp kế (ở nền còn bị hãm) → trình phát nằm yên giữa hai bài. Giả thuyết: trình phát nằm yên ở nền thì trình duyệt cho «ngủ», bài mới không được bắt đầu.
- v8: hết bài → tính bài kế + `loadVideoById` ngay trong sự kiện ENDED (nhật ký «Hết bài → nạp bài kế sau N ms»); tab nền KHÔNG tự nạp lại bài nữa (bỏ hai đường nạp lại của v7), chỉ gọi phát lại; tab mở giữ nguyên (dựng lại player khi kẹt). Thứ tự bài / 5 giây / ghi `dang_phat` không đổi.
- Chạy thật 18/12 (v8): chuyển bài ngay đã đúng (nhật ký «nạp bài kế sau 10 ms»), nhưng trên **Cốc Cốc** tab manage ở phía sau (tab khác đang mở, màn hình vẫn sáng) thì YouTube chỉ phát phần tải sẵn (4–19 giây) rồi «đang tải» mãi — Cốc Cốc không cho khung YouTube ở tab sau tải tiếp. Chuyển sang **Chrome** trên máy tính bảng: tự phát, không đứng. → Máy phát nhạc dùng Chrome. PWA không cho thêm quyền chạy nền trên Android (cùng engine Chrome) → không làm.
- Kiểm: `tools/music33/e2e_manage_nhac.js` (91 mục). Gói `giao_file/dot_18-12_music33_chuyen_bai_v8/` (thay gói nen_v7 nếu chưa deploy).

## 7. Còn mở
- Đề xuất chưa chốt: chặn gửi trùng bài đang chờ; bài bị chặn trả lại lượt. (chưa làm)
- Duyệt danh sách từ cấm Claude thêm.
