# Kỹ thuật nhúng YouTube (từ web See The Light)

Ghi lại cách web See The Light phát video YouTube ngay trong trang (đồng bộ lời, tự sang bài, khung vuông chế độ iPod) để dùng lại cho web khác. Không cần khoá API, không cần backend — HTML tĩnh là đủ.

---

## 1. Nguyên tắc

- Dùng **YouTube IFrame Player API chính thức** (`https://www.youtube.com/iframe_api`). Không tải video về, không lấy luồng âm thanh riêng — video luôn hiện trên trang (đúng chính sách YouTube).
- Chỉ lưu **mã video 11 ký tự** (vd `AWkpVTf_iS8`), không lưu nguyên link.
- Chỉ chạy khi trang nằm trên web `https://…` (Vercel, Firebase Hosting, GitHub Pages…). Mở file trực tiếp (`file://`) thì YouTube từ chối phát → hiện ghi chú cho người dùng.
- Quảng cáo (nếu có) do YouTube quyết định theo từng video; trang không chặn gì.

---

## 2. Tách mã video từ mọi kiểu link

Chấp nhận: mã trần, `youtu.be/…`, `youtube.com/watch?v=…`, `/shorts/…`, `/embed/…`, `/live/…`, `m.youtube.com`, `music.youtube.com`, `youtube-nocookie.com`.

```js
const YT_ID = /^[A-Za-z0-9_-]{11}$/;
function ytId(raw){
  const t = String(raw || '').trim(); if (YT_ID.test(t)) return t;
  try {
    const u = new URL(t), h = u.hostname.replace(/^(www|m|music)\./, '');
    if (h === 'youtu.be') { const id = u.pathname.slice(1, 12); return YT_ID.test(id) ? id : ''; }
    if (/(^|\.)youtube(-nocookie)?\.com$/.test(h)) {
      let id = u.searchParams.get('v') || '';
      if (!id) { const m = u.pathname.match(/\/(?:embed|shorts|live|v)\/([A-Za-z0-9_-]{11})/); id = m ? m[1] : ''; }
      return YT_ID.test(id) ? id : '';
    }
  } catch (e) {}
  return '';
}
```

Luôn kiểm bằng regex trước khi dùng — link người dùng dán là dữ liệu không tin cậy.

---

## 3. Nạp API một lần (Promise)

```js
let ytApi = null;
function loadYtApi(){
  if (ytApi) return ytApi;
  ytApi = new Promise((res, rej) => {
    if (window.YT && window.YT.Player) return res();
    const prev = window.onYouTubeIframeAPIReady;              // giữ callback cũ nếu trang khác cũng dùng
    window.onYouTubeIframeAPIReady = () => { if (prev) try { prev(); } catch (e) {} res(); };
    const sc = document.createElement('script');
    sc.src = 'https://www.youtube.com/iframe_api';
    sc.onerror = () => { ytApi = null; rej(new Error('Không tải được YouTube — kiểm tra mạng')); };
    document.head.appendChild(sc);
  });
  return ytApi;
}
```

Chỉ nạp khi người dùng thật sự mở video (trang mở nhanh hơn).

---

## 4. Tạo player — **tạo một lần, đổi bài bằng `loadVideoById`**

Điểm quan trọng nhất: KHÔNG xoá / tạo lại iframe mỗi lần đổi bài (chậm, mất quyền tự phát). Tạo 1 player, sau đó chỉ đổi video.

```html
<div class="yt-khung"><div id="yt-player"></div></div>
```

```js
const yt = { player: null, ready: false, vid: '', cho: false };

async function ytShow(vid, tuPhat){
  if (location.protocol === 'file:') { /* hiện ghi chú: cần mở trên https */ return; }
  await loadYtApi();
  if (yt.player) {                                   // đã có player → chỉ đổi video
    if (yt.vid !== vid) { yt.vid = vid;
      if (yt.ready) tuPhat ? yt.player.loadVideoById(vid)   // đổi + phát ngay
                           : yt.player.cueVideoById(vid);   // đổi, chờ bấm ▶
    }
    return;
  }
  yt.vid = vid; yt.cho = !!tuPhat;                   // bấm phát lúc player chưa sẵn sàng → nhớ lại
  yt.player = new YT.Player('yt-player', {
    videoId: vid, width: '100%', height: '100%',
    playerVars: { playsinline: 1, rel: 0, modestbranding: 1 },   // playsinline: iPhone không bung toàn màn hình
    events: {
      onReady: () => {
        yt.ready = true;
        if (yt.player.getVideoData().video_id !== yt.vid) yt.player.cueVideoById(yt.vid); // đổi bài trong lúc đang nạp
        if (yt.cho) { yt.cho = false; yt.player.playVideo(); }
      },
      onStateChange: e => {
        const P = YT.PlayerState;
        if (e.data === P.ENDED) { /* tự sang bài kế */ }
      },
      onError: e => alert('Video không cho phát nhúng (mã ' + e.data + ') — thử link khác')
      // mã 101 / 150: chủ video tắt nhúng; 100: video bị xoá / riêng tư
    }
  });
}
```

Lỗi "phải bấm vài lần mới chạy" trước đây chính là do bấm ▶ khi player chưa `onReady` — cờ `yt.cho` sửa việc đó.

---

## 5. Điều khiển & đồng bộ

```js
yt.player.playVideo(); yt.player.pauseVideo();
yt.player.seekTo(giay, true);            // tua (chạm vào dòng lời → nhảy tới đó)
yt.player.getCurrentTime();              // đọc ~4 lần/giây để tô dòng lời đang hát
yt.player.getDuration();                 // vẽ thanh tiến trình
yt.player.setPlaybackRate(1.25);         // đổi tốc độ
```

Đồng bộ lời (LRC): mỗi 250 ms lấy `getCurrentTime() + doLech`, tìm dòng có mốc giờ lớn nhất ≤ thời điểm đó, tô sáng. `doLech` (± giây) lưu theo từng bài vì mỗi bản video có đoạn intro dài ngắn khác nhau. Luôn bọc trong `try {}` vì player có thể chưa sẵn sàng.

Tự phát khi chạm thẻ (Setlist): `playerVars: { autoplay: 1, ... }` + gọi `e.target.playVideo()` trong `onReady`. Trình duyệt có thể chặn phát có tiếng nếu người dùng chưa chạm trang → `mute()` rồi `playVideo()` và báo "chạm để bật tiếng".

---

## 6. Gắn link cố định cho mọi người + link tự dán trên máy

```js
const YT_LINKS = { 'ten-bai-1': 'AWkpVTf_iS8', 'ten-bai-2': 'Wto23eiBRe4' };   // khoá = mã bài
// link người dùng tự dán lưu localStorage, được ưu tiên; '' = đã bỏ trên máy đó
const ytOf = id => { const m = meta[id] || {}; const v = 'yt' in m ? m.yt : (YT_LINKS[id] || ''); return YT_ID.test(v) ? v : ''; };
```

---

## 7. Giữ nguyên iframe khi đổi bố cục (không nạp lại video)

Muốn đưa video sang ô khác (vd khung vuông ở chế độ iPod) mà không ngắt tiếng: **đừng di chuyển iframe trong DOM** (di chuyển = nạp lại). Thay vào đó đo ô đích rồi đặt khung player bằng `position:absolute` lên đúng vị trí đó:

```js
function datKhung(){
  const o = cha.getBoundingClientRect(), r = oDich.getBoundingClientRect();
  khung.style.cssText += `position:absolute;left:${r.left-o.left}px;top:${r.top-o.top}px;width:${r.width}px;height:${r.height}px`;
}
addEventListener('resize', datKhung);
```

### Cắt video 16:9 thành ô vuông

Player phải lớn đủ 16:9 (YouTube không cho méo), rồi cắt hai bên bằng `clip-path`:

```js
const w = Math.max(r.width, r.height * 16 / 9), du = (w - r.width) / 2;
khung.style.left  = (r.left - o.left - du) + 'px';
khung.style.width = w + 'px';
khung.style.clipPath = `inset(0 ${du}px round 12px)`;
```

Lưu ý: phần cắt mất nội dung hai bên video; nút / logo YouTube ở góc có thể bị che — chấp nhận được khi chủ trang đồng ý.

---

## 8. CSS khung tối thiểu

```css
.yt-khung{position:relative;aspect-ratio:16/9;border-radius:12px;overflow:hidden;background:#000}
.yt-khung iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
```

---

## 9. Ví dụ chạy độc lập (dán vào `index.html`, đưa lên https)

```html
<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{font:16px system-ui;background:#111;color:#eee;max-width:720px;margin:auto;padding:16px}
.yt-khung{position:relative;aspect-ratio:16/9;border-radius:12px;overflow:hidden;background:#000}
.yt-khung iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
input{width:70%;padding:8px}</style>
<input id="link" placeholder="Dán link YouTube"><button id="mo">Phát</button>
<div class="yt-khung" style="margin-top:12px"><div id="yt-player"></div></div>
<p id="tg">0:00</p>
<script>
/* dán ytId, loadYtApi, yt, ytShow ở mục 2–4 vào đây */
document.getElementById('mo').onclick = () => {
  const id = ytId(document.getElementById('link').value);
  if (!id) return alert('Link chưa đúng'); ytShow(id, true);
};
setInterval(() => { try { const t = yt.player.getCurrentTime() | 0;
  document.getElementById('tg').textContent = (t/60|0) + ':' + String(t%60).padStart(2,'0'); } catch (e) {} }, 250);
</script>
```

---

## 10. Hay gặp

| Hiện tượng | Nguyên nhân / cách xử lý |
|---|---|
| Không phát khi mở file trên máy | Cần `https://`; báo người dùng |
| Lỗi 101 / 150 | Chủ video tắt nhúng → dùng bản upload khác |
| Phải bấm nhiều lần mới chạy | Bấm trước `onReady` → cờ chờ phát (mục 4) |
| iPhone bung toàn màn hình | Thiếu `playsinline: 1` |
| Đổi bài bị khựng / mất tự phát | Đang tạo lại player → dùng `loadVideoById` |
| Tự phát không có tiếng / bị chặn | Chính sách autoplay của trình duyệt → `mute()` + nhắc chạm |
