# Bước thử lõi ghi khi bán (kế hoạch 4.2)

Thử trên **Firebase Realtime Database emulator**, không đụng dữ liệu thật. Kết quả: `Posgieo 2.0/KET_QUA_BUOC_THU_LOI_GHI.md`.

- `loi_ghi.js` — lõi ghi mẫu chạy trong trình duyệt (chưa dùng trong app)
- `rules_thu.json` — luật RT thử · `proxy.js` — cắt mạng / mạng chậm · `chay_thu.js` — 23 ca thử

Chạy lại (cần Java 21, Chromium của Playwright):

```bash
npm i --no-save firebase-tools@14 firebase@10.13.2 playwright
```

```bash
cd tools/loi_ghi && npx firebase emulators:exec --only database --project demo-gieo "node chay_thu.js"
```
