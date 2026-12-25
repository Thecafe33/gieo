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
| `sale.syncStock()` | Chốt lại tồn hiển thị và bản sao mã của bill hôm nay và mọi món máy này đã bán / huỷ mà chưa chốt; cắt nhật ký lô còn 30 dòng. Gọi lúc đóng ca, trước khi đặt hàng. Trả `thieuHoSo` (tem / lô còn mở mà mất hồ sơ) và `thieuHan` (lô hạn theo giờ chưa ghi hạn, vẫn bán) để nơi gọi báo Quản lý |
| `sale.hanOf(id, prep)` | Hạn của một mã / lô theo hồ sơ, cho node chưa mang `han` |
| `anomaly.log(id, dòng, { moi })` | Ghi Sổ lệch, trả `true` / `false`. Ghi lỗi thì giữ trên máy (`gieo_cho_lech_{quán}`), lần chốt tồn sau ghi lại; còn dòng chưa ghi thì lần chốt cả ngày báo lỗi. `moi`: không mở lại dòng đã xử lý |
| `sale.rows({ itemId \| prepId, day })` | Đọc bill thành dòng sổ |
| `sale.checkRules()` | `true` có luật, `false` thiếu luật, `null` chưa biết (mất mạng). Quầy gọi lúc mở ca |
| `sale.daySums(days)` | Lượng dùng theo giờ của các ngày đã qua: `{nl:[{date,q}], btp:[…]}`. Ngày của app cũ đọc từ sổ cũ. Ngày quá 3 ngày lưu lại ở `ledger_day_summaries_gieogieo/ban_{ngày}` |

Bill nằm ở `orders_gieogieo/{năm}/{tháng số}/{ngày}/{mã}` (vd `2026/12/23`). Phân công hao hụt, tóm tắt ngày, ghép pha nhầm và cân mẻ đã tự đọc thêm bill khi lõi bật.

Lỗi trả về từ `done`: lượt ghi bị từ chối hoặc hỏng. Bill vẫn còn trong hộp chờ, `flush()` gửi lại.

## Tồn quầy khi bán (23/12)

Như v22: nguyên liệu có quy tắc châm thì trừ `locationStock` ở quầy (chặn sàn 0), cộng `unrefilledConsumption`, và `done` trả `refill: [{itemName, packLabel, destLocationName}]` khi vừa vượt một kiện. Huỷ bill trả đúng số đã trừ. Ghi bằng một transaction Firestore cho cả bill, **sau** khi máy chủ nhận bill; dấu trong `checkout_side_effects_gieogieo` (`…_quay`, `…_quay_huy`) chặn trừ / hoàn đúp.

Lỗi ở bước này: bill vẫn trong hộp chờ, `flush()` làm nốt.

## Đã thử

- `tools/loi_ghi/engine3_thu.js`: 68/68 ca (6 ca huỷ lô lúc mất hồi đáp, 25/12) trên emulator (RT + Firestore), SDK thật trong Chromium. Cách chạy ghi ở đầu file.
- `tools/loi_ghi/chay_thu.js`: 23/23 ca cũ với bộ luật đã sửa.

## Dự báo bán thành phẩm — «Nên nấu» (24/12)

`GieoEngine.forecast` (khối `[E3-DỰ BÁO]`): chỉ tính, không đọc ghi gì. Quầy nối ở `tools/noi_kho/nau_du_bao.js`, ghép vào `pos_ca_goc.v1.js` bằng `node tools/noi_kho/trich_ca.js`.

**Vì sao phải làm.** Cách cũ lấy lịch sử từ `prep_transactions_gieogieo`, mà lõi bán mới không ghi sổ đó nữa. Chạy quầy mới khoảng 17 ngày thì «Nên nấu» tắt hẳn.

| | Cách cũ | Cách mới |
|---|---|---|
| Mức bán một ngày | Trung vị 14 ngày, mọi thứ như nhau | Học theo từng thứ, ngày gần nặng hơn |
| Nhịp trong ngày | Một nhịp cho mọi món | Nhịp riêng từng món, ít số thì dựa vào nhịp chung |
| Hôm nay đông / vắng | Không xét | Chỉnh theo lượng đã bán, tính bill của mọi máy |
| Phần dư ra | Cố định 10% | Theo sai số thật của chính món đó, nấu ít hơn khi hàng sắp hết hạn |
| Lý do | Không có | «thứ Bảy thường bán hơn 48%», giờ hết hàng dự kiến và sớm nhất |
| Lô khó bán kịp | Không có | Mục «Nên bán trước» trong chuông, không cộng vào số trên chuông |

**Tự chấm mỗi ngày.** Máy học trên các ngày cũ, thử trên 7 ngày gần nhất rồi so với cách cũ. Chỉ dùng cách mới khi sai ít hơn. Dưới 14 ngày có số, hoặc không hơn, thì giữ công thức cũ (vẫn đọc lịch sử từ bill).

**Đo trên quán giả lập** (`node tools/automation/engine3_du_bao.js`, 5 kiểu quán × 3 lần × 21 ngày, nhân viên làm đúng gợi ý):

| Kiểu quán | Sai số dự báo | Khách gọi mà hết | Đổ bỏ | Số mẻ |
|---|---:|---:|---:|---:|
| Cuối tuần đông gấp rưỡi | 30,8 → 22,7% | 2,4 → 1,6% | 8,1 → 6,0% | 537 → 597 |
| Quán văn phòng, cuối tuần vắng nửa | 31,4 → 23,7% | 2,4 → 1,8% | 12,7 → 6,3% | 495 → 586 |
| Bán đều | 27,2 → 23,7% | 2,7 → 1,9% | 6,9 → 5,6% | 527 → 598 |
| Khách tăng 1,5% mỗi ngày | 22,9 → 20,3% | 1,8 → 1,6% | 5,4 → 3,7% | 590 → 636 |
| Thất thường | 31,9 → 29,3% | 2,4 → 1,9% | 9,9 → 9,4% | 511 → 536 |

Đổi lại phải nấu nhiều mẻ nhỏ hơn: thêm 5–18%. **Chưa chấm trên số bán thật.** Có tệp xuất từ `kiem_toan_kho.html` thì chạy `node tools/automation/engine3_du_bao.js <tệp>`. Các ngưỡng trong `LIMITS` chọn trên quán giả lập, nên xem lại sau khi có số thật.

Kiểm: `tests/engine3_du_bao.test.js`, `tools/noi_kho/e2e_noi_du_bao.js`. Ý tưởng tham khảo, không chép mã: [Nixtla statsforecast](https://nixtlaverse.nixtla.io/statsforecast/docs/tutorials/conformalprediction.html), [demand-forecast](https://github.com/nickbitzis/demand-forecast).

## Sửa theo báo cáo độc lập (24/12)

Báo cáo `DANH_GIA_ENGINE3_843851c.md`, mục A–F, sửa đủ sáu:

- **A** Lô hạn theo giờ thiếu ngày hết hạn: lúc đóng ngày để một dòng «chưa ghi hạn dùng» cho Quản lý. (Bản đầu vẫn tự trừ vào lô này; từ review lần 8 thì **không** tự trừ — lấy lô đã rõ hạn, không đủ thì báo thiếu.)
- **B** Huỷ bill khi hồ sơ món đã mất: để một dòng Sổ lệch `mat_ho_so` với số chưa cộng lại. Không tự cộng khi hồ sơ trở lại.
- **C** Lô bán thành phẩm mất hồ sơ được báo như tem nguyên liệu. Dòng Sổ lệch ghi lỗi thì giữ trên máy và ghi lại sau; quầy chưa đóng ngày khi còn dòng chưa ghi.
- **D** Số mẻ theo đúng hạn dùng khai cho món (trước đó hạn dưới 12 giờ bị tính là 12), cả công thức cũ (`hanNganCu`). Mẻ nhỏ nhất vẫn quá sức bán thì gợi ý mẻ nhỏ nhất.
- **E** Lô quá hạn không tính là còn hàng, cũng không đẩy lô sau vào «Nên bán trước».
- **F** Việc đang có máy xử lý mà được xếp lại thì hẹn đúng lúc hết hạn giữ.

Đo món hạn ngắn (1 quán giả lập, 14 ngày, 5 món cùng hạn; 3 món còn lại giữ hạn trong ngày):

| Hạn | Khách gọi mà hết, trước → sau | Đổ bỏ, trước → sau | Số mẻ |
|---|---:|---:|---:|
| 2 giờ | 11,2 → 5,1% | 99,9 → 41,3% | 509 → 764 |
| 4 giờ | 5,9 → 3,1% | 55,2 → 23,1% | 371 → 505 |
| 8 giờ | 3,1 → 2,7% | 27,0 → 15,5% | 293 → 304 |

Đã thử thêm việc nhắc nấu trước khi lô hết hạn: hạn 2 giờ giảm hụt còn 2,7% nhưng đổ lên 92,1%, nên không dùng.

Kiểm: `tests/engine3_hang_doi.test.js`, `tests/engine3_du_bao.test.js`, `tools/loi_ghi/engine3_thu.js`, `tools/noi_kho/e2e_noi_ca.js`, `tools/noi_kho/e2e_noi_du_bao.js`.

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

## Sửa theo review lần 8 (25/12)

`REVIEW_NOI_ENGINE3_V35_LAN_8.md`, sửa đủ bảy:

1. **Bỏ lô ngay sau khi bán:** `prep.discardByLots` (lõi bán) xả hàng đợi, khoá lô ở RT (`discardPending` + `huyCho`), ghi đúng số còn thật (một dòng), trả `{ qty }`. Số RT là số thật; bỏ một phần nhiều hơn số còn thì chặn.
2. **Sổ đã ghi mà máy bán chưa trừ:** dấu `huyCho` nằm trên lô, lô đứng ngoài FIFO; `sale.huyThuLai()` (mở app, có mạng lại, đồng bộ cuối ca) trừ đúng một lần. Luật `unitBase` phải cho phép lượt trừ này — `tools/loi_ghi/rules_thu.json` đã đổi, khi đặt luật thật dùng bản mới.
3. **Lô hạn theo giờ thiếu ngày hết hạn:** không tự trừ khi bán (đổi so với mục A ở trên).
4. **Hai máy nhập ca (`manage.html`):** ghi ca Gieo qua transaction có số lượt `caLuot` trên hồ sơ nhân viên; còn ca trùng giờ (kể cả ca ở quán Gieo khác) thì không chốt được tháng.
5. **Gia hạn:** `containers.extend` / `batches.extend` so hồ sơ đang nhìn thấy, lệch thì `EXPIRY_CHANGED` → hỏi lại đúng quyền; «Đã dán» (`labelStuck`) chỉ đánh dấu đúng lần gia hạn của tem đó.
6. **Cảnh báo tự nhận bàn giao:** ghi cùng một lượt với phiếu giao và trạng thái ngày.
7. **Quét ở cổng nấu:** mỗi lần quét tra mã một lần.

### Tự soát lại 7 mục (đêm 25/12) — sửa thêm 3 chỗ
- **Huỷ nhiều lô, một lô vừa bán hết**: lô đó rời máy bán nhưng sổ vẫn ghi còn (tồn ảo). Giờ chốt sổ lô ấy theo số bán trước khi ghi huỷ.
- **Bấm huỷ lúc mất mạng**: màn treo (lỗi do bản sửa khoá lô). Giờ chờ nối tối đa 4 giây rồi báo; mạng nối mà không thông thì sau 15 giây báo, lô tự mở khoá khi nối lại.
- **In tem A, có lần gia hạn B, rồi mới «Đã dán»** ở Tem kho: từng đánh dấu B. Giờ nhớ lần gia hạn của tem vừa in.
- Kiểm: `tools/loi_ghi/engine3_thu.js` (83), `tools/noi_kho/e2e_noi_han.js`.

