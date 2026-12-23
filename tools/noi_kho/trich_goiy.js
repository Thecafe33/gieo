// Sinh «Posgieo 2.0/noi/pos_goiy_goc.v1.js»: toàn bộ js/posgieo/pos_assist.v1.js (trợ lý gợi ý bán) NGUYÊN VĂN,
// bọc trong một hàm nhận các tên mà POS đang chạy có sẵn (giỏ, khách, menu…). Chạy: node tools/noi_kho/trich_goiy.js
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../..');
const src = fs.readFileSync(path.join(ROOT, 'js/posgieo/pos_assist.v1.js'), 'utf8');
const ra = `// SINH TỰ ĐỘNG bằng tools/noi_kho/trich_goiy.js từ js/posgieo/pos_assist.v1.js — không sửa tay.
window.PosGoiY = function (g) {
  with (g) {
${src}
    // Vỏ giữ giỏ theo cách riêng: thêm topping / đổi size đi qua hàm của lớp nối.
    assistApplyTopping = g.apTopping; assistApplyUpsize = g.apUpsize;
    // Chủ dự án bỏ «chiến dịch bán hàng» ở bản mới (23/12): cấu hình cũ còn trên máy chủ cũng không chạy.
    assistProviderCampaigns = function () {};
    return { assistInit, assistLoadLocalCache, assistRefresh, assistAccept, assistChip, assistSkip, assistResetSession, assistFinalizeOrder, hienTai: () => _assistCurrent };
  }
};
`;
fs.writeFileSync(path.join(ROOT, 'Posgieo 2.0/noi/pos_goiy_goc.v1.js'), ra);
console.log('pos_goiy_goc.v1.js', ra.length);
