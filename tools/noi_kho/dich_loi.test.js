// Câu lỗi thô phải thành câu tiếng Việt, câu tiếng Việt sẵn có giữ nguyên. node tools/noi_kho/dich_loi.test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const w = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../../Posgieo 2.0/noi/noi_loi.v1.js'), 'utf8'), { window: w, clearTimeout, setTimeout });
let hong = 0;
const thu = (vao, ra) => { const s = w.dichLoi(vao), ok = ra instanceof RegExp ? ra.test(s) : s === ra; if (!ok) { hong++; console.log('HỎNG', JSON.stringify(vao), '→', JSON.stringify(s)); } };
thu('Connection failed.', /^Mất mạng/);
thu('❌ Lỗi: unavailable', /^❌ Lỗi: mất mạng/);
thu('Chưa lưu được: Failed to get document because the client is offline.', /^Chưa lưu được: mất mạng/);
thu('Chưa đóng được ngày — Missing or insufficient permissions.. Bấm lại khi có mạng', /không được phép ghi.*Bấm lại khi có mạng$/);
thu('⚠️ FirebaseError: [code=aborted]: Transaction was aborted.', /^⚠️ dữ liệu vừa đổi/);
thu("Không tải được ca: Cannot read properties of undefined (reading 'x')", /^Không tải được ca: máy gặp lỗi/);
thu('PERMISSION_DENIED: Permission denied', /^Máy không được phép ghi/);
thu('No document to update: projects/a/documents/b/c', /^Dữ liệu này không còn/);
thu('sale: không thấy bill để huỷ', 'không thấy bill để huỷ');
for (const vn of ['Đã mở ca', 'còn 2 đơn chưa gửi xong lên máy chủ', 'mất mạng hoặc máy chủ chậm', 'Quản lý đã huỷ: lô không còn', 'Lô đã nấu xong, không huỷ được']) thu(vn, vn);
console.log(hong ? hong + ' hỏng' : 'ĐẠT');
process.exit(hong ? 1 : 0);
