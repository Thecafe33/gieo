// Dịch lỗi thô (mã Firebase, câu tiếng Anh, lỗi chạy mã) thành câu nhân viên đọc được và biết làm gì tiếp.
// Bọc toast nên áp cho mọi màn của quầy, khung Kho (khung gọi toast của trang) và Quản lý.
// Chỉ đổi phần chữ hiện ra: nhật ký và chỗ bắt lỗi trong mã vẫn đọc lỗi gốc.
(function () {
  'use strict';
  const DUOI = '[^.—()]*\\.?';                 // hết câu tiếng Anh, không ăn sang phần tiếng Việt phía sau
  const luat = (mau, cau) => [new RegExp(mau, 'gi'), cau];
  const LUAT = [
    luat('(?:Connection failed|Failed to get documents? from (?:server|cache)|Failed to get document because the client is offline|Could not reach Cloud Firestore backend|The operation could not be completed|Failed to fetch|NetworkError when attempting to fetch resource|Load failed|Network ?Error|client is offline)' + DUOI, 'mất mạng hoặc mạng yếu — kiểm wifi rồi bấm lại'),
    luat('Firebase: Error \\(auth/network-request-failed\\)\\.?|\\bauth/network-request-failed\\b|\\bunavailable\\b\\.?|\\bdisconnect(?:ed)?\\b\\.?', 'mất mạng hoặc mạng yếu — kiểm wifi rồi bấm lại'),
    luat('Missing or insufficient permissions\\.?|PERMISSION_DENIED(?::\\s*Permission denied)?\\.?|\\bpermission[_-]denied\\b\\.?', 'máy không được phép ghi — báo quản lý'),
    luat('\\bdeadline[- ]exceeded\\b\\.?|Request timed out\\.?', 'máy chủ trả lời chậm — chờ một chút rồi bấm lại'),
    luat('Quota exceeded\\.?|\\bresource[- ]exhausted\\b\\.?|QuotaExceededError|The quota has been exceeded\\.?', 'đã đầy hạn mức của máy chủ hoặc bộ nhớ máy — báo quản lý'),
    luat('Transaction (?:failed|was aborted)' + DUOI + '|too much contention' + DUOI + '|\\bmaxretry\\b|\\baborted\\b\\.?|\\bfailed-precondition\\b\\.?', 'dữ liệu vừa đổi ở máy khác — mở lại màn này rồi bấm lại'),
    luat('No document to update[^—()]*|\\bNOT_FOUND\\b|\\bnot-found\\b', 'dữ liệu này không còn — đóng rồi mở lại màn này'),
    luat('Firebase: [^—()]*\\(auth/[\\w-]+\\)\\.?|\\bauth/[\\w-]+\\b', 'đăng nhập có vấn đề — báo quản lý'),
    luat('(?:(?:TypeError|ReferenceError|SyntaxError|RangeError):\\s*)?(?:Cannot (?:read|set) propert(?:y|ies) of (?:undefined|null)|[\\w.$]+ is not (?:a function|defined|iterable)|Unexpected (?:token|end of))[^—]*', 'máy gặp lỗi — tải lại app; vẫn lỗi thì chụp màn hình gửi quản lý')
  ];
  function dichLoi(m) {
    if (typeof m !== 'string') return m;
    let s = m.replace(/FirebaseError:\s*|\[code=[\w-]+\]:\s*|\bsale:\s*/g, '');
    for (const [mau, cau] of LUAT) s = s.replace(mau, (khop, cho) => (cho === 0 ? cau[0].toUpperCase() + cau.slice(1) : cau));
    return s;
  }
  window.dichLoi = dichLoi;
  const goc = window.toast;
  if (typeof goc !== 'function') return;
  window.toast = function (m, ...a) {
    const s = dichLoi(m), kq = goc.call(this, s, ...a);
    // Câu đã dịch dài hơn câu thường: để lâu hơn cho kịp đọc.
    if (s !== m) try { clearTimeout(_tt); _tt = setTimeout(() => document.getElementById('toast').classList.add('an'), 5000); } catch (e) {}
    return kq;
  };
})();
