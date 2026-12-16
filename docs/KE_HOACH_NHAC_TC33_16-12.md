# Kế hoạch — Nhạc quán The cafe 33 (16/12/2026)

Khách quét QR trên bàn → `nhac.html` → dán link YouTube → `manage.html` (Mi Pad 7, Cốc Cốc) phát trên loa quán.
Mẫu giao diện: `docs/mau/mau_nhac_tc33_v3.html` (v1, v2 bỏ). Nền trang khách chỉ **trắng hoặc đen**; lời nhắc ngắn, trung tính, không emoji; lỗi hiện trên ô dán link, kết quả hiện thanh trên cùng. Kỹ thuật nhúng: tài liệu «Kỹ thuật nhúng YouTube (See The Light)» — IFrame Player API, một player, đổi bài bằng `loadVideoById`.

## 1. Quyết định đã chốt (chủ dự án)

| # | Nội dung |
|---|---|
| 1 | **Không kiểm WiFi** — quét QR tại bàn là đủ. |
| 2 | Phát nền: chủ dự án đã thử, chạy được (Cốc Cốc). Không làm gì đặc biệt. |
| 3 | Bài khách **tự phát sau 5 s**; manage có nút **Chặn** (không chặn thì bài cứ phát). |
| 4 | Bài khách **cắt ngang list quán** sau 5 s. Bài khách **không bao giờ cắt ngang** bài khách khác — xếp hàng. Hết bài khách → về list quán. |
| 5 | Bài khách **< 8 phút**; list quán không giới hạn. |
| 6 | Khách nhập **SĐT**; SĐT chưa có trong `customers` → hỏi **tên**, tạo hồ sơ `customers` (cùng trường như `submitRegister` của index.html, nhưng **`total_points: 0`**, `source: 'app_nhac'`). Không hỏi gì thêm. |
| 7 | Mỗi SĐT tối đa **3 bài / 60 phút**. |
| 8 | Giới hạn 8 phút + 3 bài **chỉ kiểm ở trang khách** (có trường hợp thực tế mới thêm luật). |
| 9 | Chặn = **chỉ chặn bài**, không chặn SĐT. |
| 10 | List quán: **dán link từng bài**; chế độ **Ngẫu nhiên / Theo thứ tự** chọn ở manage. |
| 11 | Không thanh âm lượng. Không quan tâm quảng cáo YouTube. |
| 12 | Khung nhạc ở **nửa dưới sidebar** manage; mở rộng nhạc / mở rộng menu (nhạc thu thành thanh nhỏ). Video nhỏ để YouTube tự chọn chất lượng thấp. |
| 13 | Chủ dự án mở quyền **chỉ đọc** nhánh nhạc mới cho người chưa đăng nhập (+ quyền tạo yêu cầu — mục 3). |

## 2. Dữ liệu — RTDB, nhánh mới `nhac_tc33/` (không đụng cấu trúc `customers`)

```
nhac_tc33/
  yeu_cau/{pushId}  { vid, ten, dai, sdt, tenKhach, luc, tt }
                     tt: 'cho' | 'dang' | 'xong' | 'chan' | 'loi'
  dang_phat         { vid, ten, nguon: 'khach'|'quan', id, batDau }
  list_quan/{pushId}{ vid, ten, dai, thuTu }
  cau_hinh          { kieu: 'ngau_nhien'|'thu_tu', viTri }
```
- `vid` luôn qua regex `^[A-Za-z0-9_-]{11}$`. `ten` (tên bài) / `tenKhach` luôn **escape** khi chèn `innerHTML`.
- Trang khách hiện SĐT che bớt (`0912•••678`); manage hiện đủ.

## 3. Rules RTDB (chủ dự án tự dán vào console — Claude soạn sẵn)
- `nhac_tc33` : `.read: true`.
- `nhac_tc33/yeu_cau/$id` : người chưa đăng nhập chỉ được **tạo mới** (`!data.exists()`), `tt === 'cho'`, kiểm kiểu / độ dài trường; sửa (chặn, đánh dấu xong) cần đăng nhập. `.indexOn: ["sdt", "luc", "tt"]`.
- Phần còn lại của nhánh: ghi cần đăng nhập (như hiện nay).

## 4. Trang khách `nhac.html` (file mới, TC33)
1. Nhập SĐT → đọc `customers/{sđt}` (như `login()` của index.html). Có → lấy `nickname || name`. Chưa có → hỏi tên → tạo hồ sơ (mục 1.6). Nhớ SĐT ở `localStorage`.
2. Dán link → `ytId()` → player ẩn `cueVideoById` để lấy **thời lượng** + bắt lỗi 101/150/100 → kiểm < 8 phút → đếm yêu cầu của SĐT trong 60 phút → `push` vào `yeu_cau`.
3. Hiện bài đang phát + hàng chờ (realtime), bài của mình gắn «CỦA BẠN», thông báo khi bài bị chặn.

## 5. manage.html — khung nhạc (JS tách file `nhac_quan.v1.js`, nạp kèm)
- Khung nằm trong `#sidebar`, **ngoài `#nav` / `#view`** (render() không đụng tới) → chuyển mục không ngắt nhạc.
- Vòng phát:
  - đang phát list quán + có yêu cầu `cho` cũ nhất với `luc + 5s ≤ bây giờ` → phát bài khách (`tt='dang'`);
  - hết bài (ENDED) → `tt='xong'` → bài khách kế tiếp, không có thì list quán (ngẫu nhiên / thứ tự, nhớ `viTri`);
  - Chặn bài đang phát → bỏ qua ngay; chặn bài đang chờ → không phát;
  - lỗi phát → `tt='loi'`, sang bài kế.
- Trình duyệt chặn tự phát có tiếng khi vừa mở trang → nút «Chạm để bật nhạc».
- Hộp «List quán»: dán link, xoá, kéo đổi thứ tự, chọn Ngẫu nhiên / Theo thứ tự.

## 6. Kiểm tra & giao file
- Test tự động với YouTube giả lập (luồng 5 s, không cắt ngang bài khách, chặn, lỗi, xoay vòng list, giới hạn 3 bài / 8 phút ở trang khách, escape tên).
- `sh tools/sinh_lai_tat_ca.sh`; gói `giao_file/dot_16-12_nhac_tc33/` (nhac.html, nhac_quan.v1.js, manage.html) + đoạn rules + lệnh `cp`.
- QR in dán bàn: `https://the-cafe-33.web.app/nhac.html`.

## 7. Còn mở
- Duyệt mẫu v3 (v2 tạm duyệt bố cục). Chọn nền trắng hay đen. v2 thêm: **quảng cáo** (thẻ trượt trên trang khách + màn 5 giây bắt buộc sau khi bấm Gửi; quản lý ở tab «Quảng cáo» trong hộp Nhạc quán: ảnh dọc, tiêu đề, mô tả, giá, bật/tắt — dữ liệu `nhac_tc33/quang_cao`, ảnh lên Firebase Storage); chỉ hỏi SĐT khi bấm Gửi lần đầu.
- Đề xuất chờ chốt: chặn gửi trùng bài đang chờ; bài bị chặn trả lại lượt.
- Nhiều máy cùng mở manage: chỉ máy bật «Máy này phát nhạc» (lưu theo máy) mới phát; máy khác chỉ xem + chặn được. (chờ chủ dự án xác nhận)
