// music33.html — trang khách chọn nhạc TC33 (docs/KE_HOACH_NHAC_TC33_16-12.md). Chromium thật + Firebase RTDB / Firestore giả
// trong bộ nhớ + YouTube IFrame API giả; chặn mọi mạng ngoài. Không chạm dữ liệu thật.
//   node tools/music33/e2e_music33.js [thư mục lưu ảnh]
'use strict';
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), crypto = require('crypto'), assert = require('assert/strict');
const ROOT = path.resolve(__dirname, '../..'), ANH = process.argv[2];
const SDT_CU = '0987654321', SDT_MOI = '0912345678';
const khoa = s => crypto.createHash('sha256').update('music33|' + s).digest('hex').slice(0, 32);

// ---------- Firebase giả ----------
const FB = `(function(){
 var T={}, L=[], FS=window.__FS={customers:{}}; window.__T=T;
 function cat(p){return String(p||'').split('/').filter(Boolean)}
 function lay(p){var o=T;for(var k of cat(p)){if(o==null||typeof o!=='object')return null;o=o[k]}return o===undefined?null:o}
 function sao(v){return v==null?null:JSON.parse(JSON.stringify(v))}
 function tsv(v){if(v&&typeof v==='object'){if(v['.sv']==='timestamp')return Date.now();var o={};for(var k in v)o[k]=tsv(v[k]);return o}return v}
 function dat(p,v){var a=cat(p),o=T;for(var i=0;i<a.length-1;i++){if(typeof o[a[i]]!=='object'||o[a[i]]==null)o[a[i]]={};o=o[a[i]]}if(v==null)delete o[a[a.length-1]];else o[a[a.length-1]]=tsv(v)}
 function bao(){L.forEach(function(l){l.fire()})}
 window.__datRT=function(p,v){dat(p,v);bao()};
 function snap(k,v){return{key:k,val:function(){return sao(v)},exists:function(){return v!=null}}}
 function mk(p,q){q=q||{};var r={key:cat(p).pop()||null,
  child:function(c){return mk(p+'/'+c)},
  orderByChild:function(c){return mk(p,Object.assign({},q,{by:c}))},
  startAt:function(v){return mk(p,Object.assign({},q,{from:v}))},
  equalTo:function(v){return mk(p,Object.assign({},q,{eq:v}))},
  _v:function(){var v=lay(p);if(p==='.info/serverTimeOffset')return 0;if(p==='.info/connected')return true;if(!q.by||v==null)return v;var o={};
   for(var k in v){var x=v[k]&&v[k][q.by];if(q.eq!==undefined&&x!==q.eq)continue;if(q.from!==undefined&&!(x>=q.from))continue;o[k]=v[k]}return o},
  on:function(ev,cb){var l={fire:function(){setTimeout(function(){cb(snap(r.key,r._v()))},0)}};L.push(l);l.fire();return cb},
  once:function(){return Promise.resolve(snap(r.key,r._v()))},
  push:function(){return mk(p+'/k'+Date.now().toString(36)+Math.random().toString(36).slice(2,6))},
  update:function(o){window.__GHI=(window.__GHI||[]).concat([sao(o)]);for(var k in o)dat(p+'/'+k,o[k]);bao();return Promise.resolve()},
  set:function(v){dat(p,v);bao();return Promise.resolve()}};return r}
 function doc(c,id){return{get:function(){var d=(FS[c]||{})[id];return Promise.resolve({exists:!!d,data:function(){return sao(d)}})},
  set:function(d,o){FS[c]=FS[c]||{};FS[c][id]=o&&o.merge?Object.assign({},FS[c][id],sao(d)):sao(d);return Promise.resolve()}}}
 var db={ref:function(p){return mk(p||'')}};
 window.firebase={apps:[],initializeApp:function(){this.apps.push(1)},database:Object.assign(function(){return db},{ServerValue:{TIMESTAMP:{'.sv':'timestamp'}}}),
  firestore:function(){return{collection:function(c){return{doc:function(id){return doc(c,id)}}}}}};
})();`;
// ---------- YouTube IFrame API giả: window.__YTDB[vid] = {title, author, dur, err} ----------
const YT = `(function(){
 window.__YTDB=window.__YTDB||{};window.__YT_NAP=0;
 function P(el,o){var s=this,cur=null;window.__YT_NAP++;
  s.loadVideoById=function(v){cur=null;var d=window.__YTDB[v];setTimeout(function(){if(!d||d.err){if(o.events.onError)o.events.onError({data:d?d.err:100});return}cur={id:v,d:d}},120)};
  s.getVideoData=function(){return cur?{video_id:cur.id,title:cur.d.title,author:cur.d.author}:{}};
  s.getDuration=function(){return cur?cur.d.dur:0};s.mute=s.stopVideo=s.playVideo=function(){};
  setTimeout(function(){o.events.onReady&&o.events.onReady({target:s})},30)}
 window.YT={Player:P,PlayerState:{ENDED:0,PLAYING:1}};setTimeout(function(){window.onYouTubeIframeAPIReady&&window.onYouTubeIframeAPIReady()},10);
})();`;

const server = require('http').createServer((req, res) => {
  const f = path.resolve(ROOT, '.' + new URL(req.url, 'http://localhost').pathname);
  if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(fs.readFileSync(f));
});

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
  const b = await chromium.launch({ args: ['--no-sandbox'] });
  let n = 0; const check = (v, m) => { assert.ok(v, m); n++; console.log('ok ' + m); };
  const now = Date.now(), ph = 60e3;
  const seed = (cuaToi) => `(function(){var n=${now},p=60000;
   window.__YTDB={
    good0001AAA:{title:'See Tình',author:'Hoàng Thuỳ Linh',dur:185},
    good0002BBB:{title:'Nàng Thơ',author:'Hoàng Dũng',dur:292},
    good0003CCC:{title:'Ngày Đầu Tiên',author:'Đức Phúc',dur:245},
    good0004DDD:{title:'Có Chắc Yêu Là Đây',author:'Vũ Cát Tường',dur:202},
    remix001AAA:{title:'Lạc Trôi (Remix)',author:'Kênh nhạc',dur:210},
    sontung1AAA:{title:'Chúng Ta Của Hiện Tại',author:'Sơn Tùng M-TP Official',dur:300},
    tuc00001AAA:{title:'Mày là ai',author:'X',dur:200},
    dai00001AAA:{title:'Lofi chill buổi sáng — mix 1 giờ',author:'Lofi',dur:3730},
    nhung001AAA:{err:150}};
   __datRT('nhac_tc33',{
    dang_phat:{vid:'good0002BBB',ten:'Nàng Thơ',tacGia:'Hoàng Dũng',nguon:'khach',id:'y0',tenKhach:'Minh',dai:292,batDau:n-128000},
    yeu_cau:{y0:{vid:'good0002BBB',ten:'Nàng Thơ',dai:292,tenKhach:'Minh',sdtAn:'0901•••333',khoa:'x',luc:n-5*p,tt:'dang'},
     y1:{vid:'good0004DDD',ten:'Có Chắc Yêu Là Đây',dai:202,tenKhach:'Tuấn',sdtAn:'0901•••222',khoa:'y',luc:n-3*p,tt:'cho'},
     y2:{vid:'good0003CCC',ten:'<img src=x onerror=window.__XSS=1>',dai:245,tenKhach:'<b onclick=1>Hà</b>',sdtAn:'0933•••000',khoa:'z',luc:n-2*p,tt:'cho'},
     ycu:{vid:'good0001AAA',ten:'Cũ',dai:100,tenKhach:'A',khoa:'${khoa(SDT_CU)}',luc:n-30*p,tt:'xong'},
     ycu2:{vid:'good0001AAA',ten:'Cũ 2',dai:100,tenKhach:'A',khoa:'${khoa(SDT_CU)}',luc:n-90*p,tt:'xong'}},
    quang_cao:{q1:{tieuDe:'Cafe in Bed buổi sáng',moTa:'T2–T7 · 8:30–12:30',gia:'45K',nhan:'Chỉ buổi sáng',bat:true,thuTu:1},
     q2:{tieuDe:'Matcha thứ Tư',moTa:'Giảm 20% mỗi thứ Tư',bat:true,thuTu:2},q3:{tieuDe:'Đã tắt',bat:false}},
    tu_cam:{a:'Sơn Tùng'}});
   window.__FS.customers['${SDT_CU}']={name:'Bảo Anh',nickname:'Bảo',phone:'${SDT_CU}',total_points:500};
   ${cuaToi || ''}
  })();`;
  async function moTrang(opt) {
    const ctx = await b.newContext(Object.assign({ viewport: { width: 390, height: 844 }, deviceScaleFactor: ANH ? 2 : 1 }, opt || {}));
    const p = await ctx.newPage(), errors = [];
    p.on('pageerror', e => errors.push(e.message));
    await p.route('**/*', r => {
      const u = r.request().url();
      if (u.includes('firebase-app-compat')) return r.fulfill({ contentType: 'application/javascript', body: FB });
      if (u.includes('firebasejs')) return r.fulfill({ contentType: 'application/javascript', body: '' });
      if (u.includes('youtube.com/iframe_api')) return r.fulfill({ contentType: 'application/javascript', body: YT });
      if (u.startsWith(base)) return r.continue();
      // chụp ảnh (có thư mục ảnh) thì tải phông thật Cal Sans; chạy kiểm thường vẫn chặn mọi mạng ngoài
      if (ANH && /^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(u)) return r.continue();
      return r.abort();
    });
    await p.goto(base + '/music33.html');
    await p.evaluate(seed());
    await p.waitForFunction(() => document.getElementById('dpTen').textContent === 'Nàng Thơ');
    return { p, ctx, errors };
  }
  const chup = async (p, ten) => { if (ANH) { fs.mkdirSync(ANH, { recursive: true }); await p.screenshot({ path: path.join(ANH, ten + '.png') }); } };
  const dan = async (p, link) => { await p.fill('#link', link); await p.waitForTimeout(600); };
  const loiChu = p => p.$eval('#loi', e => e.classList.contains('an') ? '' : e.textContent);

  try {
    // ===== 1. Hiển thị =====
    let { p, ctx, errors } = await moTrang();
    check(/Minh/.test(await p.textContent('#dpPhu')), 'đang phát: tên bài + người chọn');
    check(await p.$$eval('#hc .dong', d => d.length) === 2, 'hàng chờ chỉ có 2 bài «cho» (bỏ bài đang phát / đã xong)');
    check(await p.$$eval('#qcRay .qc-the', d => d.length) === 2, 'quảng cáo: 2 chương trình đang bật (bỏ chương trình tắt)');
    check(!(await p.evaluate(() => window.__XSS)) && /&lt;img|<img src=x/.test(await p.textContent('#hc')), 'tên khách / tên bài được escape');
    await chup(p, '1_trang_chinh');
    check(await p.$eval('#qcRay > :first-child', e => e.classList.contains('bn-the') && /Cafe in bed/.test(e.textContent) && /15K\/1h/.test(e.textContent) && /Thecafe33/.test(e.textContent.replace(/\s+/g, ''))),
      'banner mặc định «Cafe in bed» (15K/1h, chữ The cafe 33) đứng đầu dãy');
    check(await p.$$eval('#qcCham i', d => d.length) === 3, 'chấm trượt tính cả banner mặc định (1 + 2)');
    check(!(await p.$('#qcRay img[src*="logo"]')), 'không dùng ảnh logo');
    await p.click('#qcRay .bn-the');
    await p.waitForSelector('#bnPop:not(.an)');
    const pr = await p.evaluate(() => { const r = document.getElementById('bnPop').getBoundingClientRect(); return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: innerWidth, h: innerHeight }; });
    await p.waitForTimeout(350);
    const pr2 = await p.evaluate(() => { const r = document.getElementById('bnPop').getBoundingClientRect(); return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: innerWidth, h: innerHeight }; });
    check(Math.abs(pr2.cx - pr2.w / 2) < 2 && Math.abs(pr2.cy - pr2.h / 2) < 2, 'bấm banner mặc định → popup mở GIỮA màn hình');
    check(await p.$eval('#bnPop .bn-nut', a => a.getAttribute('href')) === 'https://the-cafe-33.web.app' && /Đặt ngay · 15K\/1h/.test(await p.textContent('#bnPop .bn-nut')),
      'popup mặc định: nút «Đặt ngay · 15K/1h» dẫn tới https://the-cafe-33.web.app');
    await chup(p, '1b_popup_cafe_in_bed');
    await p.click('#bnDong');
    check(await p.$eval('#bnPop', e => e.classList.contains('an')) && await p.$eval('#bnMan', e => e.classList.contains('an')), 'nút ✕ đóng popup');
    await p.click('#qcRay .qc-the');
    await p.waitForSelector('#bnPop:not(.an)');
    check(!(await p.$('#bnPop .bn-nut')) && (await p.$$eval('#bnPop h2', d => d.length)) === 1, 'banner thường của quán → popup chi tiết, không có nút chuyển trang');
    await chup(p, '1c_popup_quan');
    await p.mouse.click(8, 8);
    check(await p.$eval('#bnPop', e => e.classList.contains('an')), 'chạm ra ngoài → đóng popup');

    // ===== 2. Kiểm tra link =====
    await p.fill('#link', 'xin chào'); await p.click('#nutGui'); await p.waitForTimeout(200);
    check(/Không nhận ra link YouTube/.test(await loiChu(p)) && (await p.inputValue('#link')) === '', 'link sai → báo trên ô nhập, xoá link khỏi ô');
    await dan(p, 'https://youtu.be/remix001AAA'); await p.waitForFunction(() => !document.getElementById('loi').classList.contains('an'));
    check(/Lạc Trôi \(Remix\)/.test(await p.textContent('#xem')) && /Bài hát không hợp với quán/.test(await loiChu(p)) && !/remix|«/i.test(await loiChu(p)), 'hiện tên bài + chặn «remix», chỉ báo «không hợp với quán», KHÔNG nêu từ cấm');
    check(await p.$('#xem .bi-chan') && !(await p.$('#xem .ok:not(.bi-chan)')), 'bài bị chặn: dấu cấm đỏ, không có dấu ✓');
    check((await p.inputValue('#link')) === '', 'bài bị từ chối → tự xoá link khỏi ô (vẫn giữ thẻ bài + lời báo)');
    await chup(p, '2_tu_cam');
    await dan(p, 'https://www.youtube.com/watch?v=sontung1AAA'); await p.waitForFunction(() => /Chúng Ta Của Hiện Tại/.test(document.getElementById('xem').textContent) && /không hợp với quán/.test(document.getElementById('loi').textContent) && !document.getElementById('loi').classList.contains('an'));
    check(!/sơn tùng|«/i.test(await loiChu(p)), 'chặn theo tên kênh với từ manage thêm (Sơn Tùng), không nêu từ');
    await dan(p, 'youtu.be/tuc00001AAA'); await p.waitForFunction(() => /không hợp với quán/.test(document.getElementById('loi').textContent) && !document.getElementById('loi').classList.contains('an'));
    check(!/mày/.test(await loiChu(p)), 'từ thô tục: báo chung, không nhắc lại từ');
    await dan(p, 'youtu.be/dai00001AAA'); await p.waitForFunction(() => /Bài dài/.test(document.getElementById('loi').textContent));
    check(/1:02:10/.test(await loiChu(p)), 'bài quá 8 phút → báo thời lượng');
    await dan(p, 'youtu.be/nhung001AAA'); await p.waitForFunction(() => /không phát được ở đây/.test(document.getElementById('loi').textContent));
    check(true, 'video chặn phát nhúng (150) → báo');
    check(await p.evaluate(() => window.__YT_NAP) === 1, 'chỉ tạo MỘT player ẩn cho mọi lần kiểm tra');

    // ===== 3. Gửi lần đầu: SĐT mới → hỏi tên → quảng cáo 5 giây → vào hàng chờ =====
    await dan(p, 'https://youtu.be/good0001AAA'); await p.waitForFunction(() => /See Tình/.test(document.getElementById('xem').textContent) && document.querySelector('#xem .ok'));
    check(await loiChu(p) === '', 'bài hợp lệ: hiện tên bài, không báo lỗi');
    await p.click('#nutGui'); await p.waitForSelector('#sheet.hien');
    check(/See Tình/.test(await p.textContent('#shXem')), 'bảng SĐT hiện bài sắp gửi');
    await p.fill('#shSdt', '0912'); await p.click('#shNut');
    check(/chưa đúng/.test(await p.textContent('#shLoi')), 'SĐT sai → báo trong bảng');
    await p.fill('#shSdt', '0912 345 678'); await p.click('#shNut'); await p.waitForSelector('#shTenO:not(.an)');
    check(true, 'SĐT mới → hỏi tên');
    await chup(p, '3_hoi_ten');
    await p.fill('#shTen', 'đồ chó'); await p.click('#shNut');
    check(/không phù hợp/.test(await p.textContent('#shLoi')), 'tên thô tục bị từ chối');
    await p.fill('#shTen', 'Lan'); await p.click('#shNut');
    await p.waitForSelector('#qcf:not(.an)');
    check(/Cafe in Bed/.test(await p.textContent('#qcf')) && /Đang gửi «See Tình»/.test(await p.textContent('#qcf')), 'màn quảng cáo hiện kèm bài đang gửi');
    await p.waitForTimeout(2000); await chup(p, '4_quang_cao');
    check(await p.evaluate(() => Object.values(__T.nhac_tc33.yeu_cau).every(v => v.tenKhach !== 'Lan')), 'chưa ghi bài khi đang xem quảng cáo');
    await p.waitForSelector('#qcf.an', { state: 'attached', timeout: 6000 });
    await p.waitForSelector('#bao.hien');
    const moi = await p.evaluate(() => Object.entries(__T.nhac_tc33.yeu_cau).find(([k, v]) => v.tenKhach === 'Lan'));
    check(moi && moi[1].tt === 'cho' && moi[1].vid === 'good0001AAA' && moi[1].dai === 185 && moi[1].sdtAn === '0912•••678' && typeof moi[1].luc === 'number', 'ghi yêu cầu đúng trường (SĐT che)');
    check(moi[1].khoa === khoa(SDT_MOI) && !JSON.stringify(moi[1]).includes(SDT_MOI), 'nhánh công khai KHÔNG chứa SĐT đầy đủ');
    check(await p.evaluate(id => __T.nhac_tc33_sdt[id], moi[0]) === SDT_MOI, 'SĐT đầy đủ ở nhac_tc33_sdt (nhánh riêng)');
    check(await p.evaluate(() => __GHI.length === 1 && Object.keys(__GHI[0]).length === 2), 'ghi một lần, 2 đường cùng lúc');
    const kh = await p.evaluate(s => __FS.customers[s], SDT_MOI);
    check(kh && kh.name === 'Lan' && kh.total_points === 0 && kh.source === 'app_music33' && kh.stamp_count === 0, 'tạo hồ sơ customers 0 điểm');
    check(/Đã thêm «See Tình» vào hàng chờ/.test(await p.textContent('#bao')) && /Vị trí 3/.test(await p.textContent('#bao')), 'thanh trên cùng: đã thêm + vị trí');
    check(await p.$$eval('#hc .dong.minh', d => d.length) === 1, 'bài của mình nổi bật trên phiếu');
    check(/Còn 2 lượt/.test(await p.textContent('#ghi')), 'còn 2 lượt');
    await chup(p, '5_da_gui');

    // ===== 4. Quán chặn bài / tới lượt =====
    await p.waitForTimeout(4300);
    await p.evaluate(id => __datRT('nhac_tc33/yeu_cau/' + id + '/tt', 'chan'), moi[0]);
    await p.waitForFunction(() => /Quán đã bỏ qua «See Tình»/.test(document.getElementById('bao').textContent));
    check(true, 'quán chặn bài → báo khách');
    check(errors.length === 0, 'không lỗi JS (trang 1): ' + errors.join(' | '));
    await ctx.close();

    // ===== 5. Khách cũ, hết lượt, tới lượt =====
    ({ p, ctx, errors } = await moTrang());
    await dan(p, 'https://youtu.be/good0003CCC'); await p.waitForSelector('#xem .ok');
    await p.click('#nutGui'); await p.waitForSelector('#sheet.hien');
    await p.fill('#shSdt', SDT_CU); await p.click('#shNut');
    await p.waitForSelector('#qcf:not(.an)');
    check(await p.$eval('#shTenO', e => e.classList.contains('an')), 'SĐT đã có tên → không hỏi tên, đi thẳng');
    check((await p.evaluate(s => __FS.customers[s].total_points, SDT_CU)) === 500, 'hồ sơ cũ giữ nguyên điểm');
    await p.waitForSelector('#qcf.an', { state: 'attached', timeout: 7000 }); await p.waitForSelector('#bao.hien');
    // đã có 1 bài trong 60 phút (ycu) + bài vừa gửi = 2 → gửi thêm 1 được, bài kế tiếp hết lượt
    await dan(p, 'https://youtu.be/good0004DDD'); await p.waitForSelector('#xem .ok'); await p.click('#nutGui');
    await p.waitForSelector('#qcf:not(.an)'); await p.waitForSelector('#qcf.an', { state: 'attached', timeout: 7000 });
    await dan(p, 'https://youtu.be/good0002BBB'); await p.waitForSelector('#xem .ok'); await p.click('#nutGui');
    await p.waitForFunction(() => /Đã dùng hết 3 lượt/.test(document.getElementById('loi').textContent));
    check(/Gửi tiếp được từ \d\d:\d\d/.test(await loiChu(p)) && await p.$eval('#qcf', e => e.classList.contains('an')), 'bài thứ 4 trong 60 phút → hết lượt, không hiện quảng cáo');
    check(/Đã dùng hết 3 lượt/.test(await p.textContent('#ghi')), 'dòng dưới ô nhập khớp: đã hết lượt');
    check(await p.evaluate(() => { const g = document.getElementById('gui').getBoundingClientRect().top, m = document.querySelector('.trang'); return m.scrollHeight - parseFloat(m.style.paddingBottom) <= m.scrollHeight - (innerHeight - g) + 1; }), 'khoảng trống cuối trang đủ cho thanh gửi bài');
    await chup(p, '6_het_luot');
    const cua = await p.evaluate(() => JSON.parse(localStorage.getItem('music33_cua_toi')));
    await p.evaluate(id => __datRT('nhac_tc33/dang_phat', { vid: 'good0003CCC', ten: 'Ngày Đầu Tiên', nguon: 'khach', id, tenKhach: 'Bảo', dai: 245, batDau: Date.now() }), cua[0].id);
    await p.waitForFunction(() => /Đến lượt bài của bạn/.test(document.getElementById('bao').textContent));
    check(true, 'bài của mình bắt đầu phát → báo');
    check(errors.length === 0, 'không lỗi JS (trang 2): ' + errors.join(' | '));

    // ===== 6. Nền đen + không có quảng cáo / chưa phát =====
    await ctx.close();
    ({ p, ctx, errors } = await moTrang({ colorScheme: 'dark' }));
    check(await p.evaluate(() => getComputedStyle(document.body).backgroundColor) === 'rgb(0, 0, 0)', 'máy để chế độ tối → nền đen');
    await chup(p, '7_nen_den');
    await p.evaluate(() => { __datRT('nhac_tc33/quang_cao', null); __datRT('nhac_tc33/dang_phat', null); });
    await p.waitForFunction(() => document.getElementById('dpTen').textContent === 'Quán chưa bật nhạc');
    await p.waitForFunction(() => !document.querySelector('#qcRay .qc-the'));
    check(!(await p.$eval('#qc', e => e.classList.contains('an'))) && (await p.$$eval('#qcRay > *', d => d.length)) === 1 && await p.$('#qcRay .bn-the'),
      'manage không có chương trình nào → vẫn hiện banner mặc định «Cafe in bed»');
    await p.evaluate(() => localStorage.setItem('music33_khach', JSON.stringify({ sdt: '0911111111', ten: 'Hà' })));
    await p.reload(); await p.evaluate(seed()); await p.evaluate(() => __datRT('nhac_tc33/quang_cao', null));
    await dan(p, 'https://youtu.be/good0001AAA'); await p.waitForSelector('#xem .ok'); await p.click('#nutGui');
    await p.waitForSelector('#bao.hien', { timeout: 3000 });
    check(await p.$eval('#qcf', e => e.classList.contains('an')), 'không có quảng cáo bật → gửi thẳng, không chờ 5 giây');
    check(errors.length === 0, 'không lỗi JS (trang 3): ' + errors.join(' | '));
    await ctx.close();
    console.log('\nĐẠT ' + n + ' mục');
  } finally { await b.close(); server.close(); }
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
