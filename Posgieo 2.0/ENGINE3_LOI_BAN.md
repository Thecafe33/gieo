# `engine3.v1.js` — lõi ghi một lượt khi bán

Thêm ngày 22/12. **Mặc định tắt**, chưa app nào nạp `engine3`. Kế hoạch: [mục 4](KE_HOACH_TAC_VU_NEN_CHOT.md).

## Bật

```js
UnitEngine.init({ app: 'pos', storeId: 'gg01', fstore, db, saleCore: true /* … như cũ */ });
UnitEngine.sale.flush();          // gọi khi mở app và khi có mạng lại
```

Phải dùng luật RT theo `tools/loi_ghi/rules_thu.json` (mới là luật thử, chưa dán lên Firebase; khi dán phải gộp vào luật đang chạy).

## Điều kiện trước khi dùng thật — mọi app phải đổi CÙNG một lượt

Còn bất kỳ app nào chạy `unit_engine.v22.js` (POS cũ, `quanlygieo.html`, `manage.html`) hoặc `engine3` không bật `saleCore` mà ghi vào kho thì:

- **Dán luật mới:** máy đó bị từ chối mọi lượt trừ làm mã xuống âm (đổ ly, bán khi mã gần cạn) vì không ghi `noOk`.
- **Lô bán thành phẩm:** lõi mới ghi nhật ký `chg` dạng đối tượng, v22 chỉ đọc dạng mảng → coi là rỗng và ghi đè, sổ tại mốc mất tính chính xác.

## Gọi

| Lệnh | Việc |
|---|---|
| `sale.sell({ id, total, need, needPrep, data, staff })` | `need` = `{nguyênLiệu: lượng}`, `needPrep` = `{bánThànhPhẩm: lượng}`, `data` = các trường bill. Trả `{path, gui, done}` ngay khi bill đã nằm trên máy (in được). `done` xong khi máy chủ nhận |
| `sale.cancel({ path, gui })` hoặc `({ businessDate, id })` | Đánh dấu huỷ và hoàn về đúng mã. Đang cân mẻ thì từ chối |
| `sale.pending()` | Số việc còn trong hộp chờ |
| `sale.syncStock()` | Chốt lại tồn hiển thị và bản sao mã của bill hôm nay và mọi món máy này đã bán / huỷ mà chưa chốt; cắt nhật ký lô còn 30 dòng. Gọi lúc đóng ca, trước khi đặt hàng |
| `sale.rows({ itemId \| prepId, day })` | Đọc bill thành dòng sổ |

Bill nằm ở `orders_gieogieo/{năm}/{tháng số}/{ngày}/{mã}` (vd `2026/12/23`). Phân công hao hụt, tóm tắt ngày, ghép pha nhầm và cân mẻ đã tự đọc thêm bill khi lõi bật.

Lỗi trả về từ `done`: lượt ghi bị từ chối hoặc hỏng. Bill vẫn còn trong hộp chờ, `flush()` gửi lại.

## Tồn quầy khi bán (23/12)

Như v22: nguyên liệu có quy tắc châm thì trừ `locationStock` ở quầy (chặn sàn 0), cộng `unrefilledConsumption`, và `done` trả `refill: [{itemName, packLabel, destLocationName}]` khi vừa vượt một kiện. Huỷ bill trả đúng số đã trừ. Ghi bằng một transaction Firestore cho cả bill, **sau** khi máy chủ nhận bill; dấu trong `checkout_side_effects_gieogieo` (`…_quay`, `…_quay_huy`) chặn trừ / hoàn đúp.

Lỗi ở bước này: bill vẫn trong hộp chờ, `flush()` làm nốt.

## Đã thử

- `tools/loi_ghi/engine3_thu.js`: 33/33 ca trên emulator (RT + Firestore), SDK thật trong Chromium. Cách chạy ghi ở đầu file.
- `tools/loi_ghi/chay_thu.js`: 23/23 ca cũ với bộ luật đã sửa.

## Máy chủ dùng `engine3` (24/12)

- `functions/automation/engine3.json` = `{"stores": []}`. Thêm `"gg01"` rồi deploy Functions (`firebase deploy --only functions:gieo-automation`) thì quán đó dùng `engine3` cho cả bộ xử lý Engine 2 và công việc tự động.
- **Chỉ bật khi đã ngừng POS cũ (`posgieo.html`) và `quanlygieo` cũ**: chúng không đọc được nhật ký lô kiểu mới. `manage.html` không ghi dữ liệu lô (chỉ ghi chú lên dòng sổ kho) nên không vướng.
- Deploy lần đầu cần đủ: `engine.js`, `engine2.js`, `engine3.json`, `shared/engine3.v1.js`.
- `shared/engine3.v1.js` là bản chép do `tools/automation/sync.js` sinh — không sửa tay.
- Kiểm: `tests/engine3_may_chu.test.js`; `tools/noi_kho/e2e_noi_e2.js` (cần `ADMIN_SDK_DIR`, chạy cả `MAY_CU=1`).

## Chưa có — đừng coi là xong

| Việc | Hệ quả nếu dùng ngay |
|---|---|
| `currentStock` chỉ đúng sau `syncStock()` | Cảnh báo tồn thấp và gợi ý đặt hàng đi sau trong ngày |
| `quanlygieo` cũ đọc bill ở đường không năm | Không thấy bill của lõi mới. `manage` đã đọc được (`bill_live.v2.js`, `lai_lo.v8.js`): giá vốn tính từ bill × định mức, sổ kho chỉ dùng cho hao hụt |
| Sửa bill (thêm, bớt topping) | Chỉ có huỷ rồi bán lại |
| Huỷ kiểu cũ `consume.reverseSales` | Không hoàn được bill của lõi mới. Dùng `sale.cancel` |
| Quán khác `gg01` | Cần `data_access.v10` hoặc truyền `rootRef` |
| Máy chủ (`functions/automation`) | Có công tắc (24/12): quán ghi trong `engine3.json` chạy bằng `engine3`. Đang để trống |
| Máy Android thật, APK | Chưa thử IndexedDB, tụt pin đột ngột |
