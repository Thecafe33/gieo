# Kết quả bước thử lõi ghi (kế hoạch 4.2) — 22/12

**Đạt cả năm điều kiện → dùng lõi ghi mới.** Kèm ba chỗ phải sửa so với kế hoạch 4.1, thiếu một là hỏng.

Thử trên Firebase Realtime Database **emulator**, trình duyệt Chromium. 23/23 ca đạt, chạy hai lần. Mã và cách chạy lại: `tools/loi_ghi/`.

## Ba chỗ phải sửa

| # | Kế hoạch ghi | Thử thấy | Sửa thành |
|---|---|---|---|
| 1 | Hộp chờ ở `localStorage` | Bán khi mất mạng rồi app bị tắt ngang sau 0 hoặc 1 giây: **mất 8/8 bill** | IndexedDB ghi chắc (`durability: 'strict'`): mất 0/8 |
| 2 | Trừ tem bằng `increment`, không chặn gì thêm | Hai máy cùng trừ: tổng đúng nhưng tem cũ âm 120 g trong khi tem mới còn nguyên (sai B3, B4) | Luật RT chỉ cho xuống âm khi lượt ghi khai là ghi nợ (`noOk`). Máy tính theo số cũ bị từ chối, đọc lại rồi chia lại |
| 3 | Khoá bill cố định | Hai máy trùng mã: bill sau bị coi là «đã gửi rồi» và **mất** | Mỗi bill có dấu gửi ngẫu nhiên `gui`. Trùng mã mà khác dấu thì lưu sang `mã~2`. Mã chuyển khoản `GG…` không được làm khoá duy nhất |

## Năm điều kiện

| Điều kiện | Kết quả |
|---|---|
| 1. Mã bill đã có → từ chối trọn lượt | Đạt. Huỷ (đánh dấu) bill vẫn ghi được |
| 2. Tem vừa đóng → từ chối trọn lượt | Đạt. Không sinh tem ma, tự trừ sang tem còn mở |
| 3. Hai máy bán cùng lúc | Đạt khi có sửa số 2. 60 bill, tồn và từng tem đều đúng. Bị từ chối rồi gửi lại 18–19 lần khi bán dồn dập |
| 4. Tắt app lúc mất mạng | Đạt khi có sửa số 1. Mất hồi đáp rồi gửi lại cũng không trừ hai lần |
| 5. Bill 30 nguyên liệu trên mạng yếu | Đạt. Máy bán không chờ mạng. Gửi 2,7 KB; máy chủ nhận sau 0,8 s (3G yếu) và 3,1 s (rất yếu) |

Thêm: hết hàng thì ghi nợ đúng tem; món chưa mở tem ghi vào bill; lô bán thành phẩm giữ đúng `unitBase = chgBase + Σ chg`; bị từ chối 8 lần liền thì vẫn lưu bill, đánh dấu «chưa trừ».

## Việc kéo theo cho đợt 1

- Luật áp cho **mọi** nơi ghi `active_units`, không riêng lúc bán: mở tem, cân, huỷ, kiểm, hoàn kho đều phải đi qua `unit_engine.v23.js` (tem giữ `openedAt`; xuống âm phải đổi `noOk`). Ghi kiểu v22 sẽ bị từ chối.
- Nhật ký lô bán thành phẩm `chg` đổi từ mảng sang khoá theo bill; v23 phải đọc được dạng mới.
- Chưa thử: **huỷ bill hoàn kho** (B7, B8), bán trong lúc khoá cân (`saleHeld`, B12).
- Ca hiếm còn lại: máy đang ghi nợ mà máy khác vừa mở tem mới, máy này chưa thấy → nợ nằm trên tem cũ hơn.

## Chưa kiểm chứng

- Máy Android thật, app bọc APK (IndexedDB trên WebView đó, tụt pin đột ngột).
- Firebase thật và luật đang chạy (`tools/loi_ghi/rules_thu.json` chỉ là luật thử, **chưa dán lên**).
