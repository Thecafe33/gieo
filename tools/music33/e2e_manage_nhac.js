// manage.html — khung «Nhạc quán» nửa dưới sidebar (nhac_quan.v8.js; docs/KE_HOACH_NHAC_TC33_16-12.md mục 5).
// Chromium thật + Firebase giả (mock chung của manage; riêng nhánh nhac_tc33 / .info là RTDB trong bộ nhớ GHI ĐƯỢC)
// + YouTube IFrame API giả có phát / dừng / hết bài / chặn tự phát. Chặn mạng ngoài, không chạm dữ liệu thật.
//   node tools/music33/e2e_manage_nhac.js [thư mục lưu ảnh]
'use strict';
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), assert = require('assert/strict');
const ROOT = path.resolve(__dirname, '../..'), ANH = process.argv[2];
let mock = fs.readFileSync(ROOT + '/tools/tet/e2e/mockfb.js', 'utf8');
mock += `
firebase.firestore.FieldPath={documentId(){return '__name__'}};
firebase.firestore.FieldValue={delete(){return null},serverTimestamp(){return null},increment(n){return n},arrayUnion(){return []}};
(function(){
 var T={}, L=[]; window.__T=T;
 function cat(p){return String(p||'').split('/').filter(Boolean)}
 function lay(p){var o=T;for(var k of cat(p)){if(o==null||typeof o!=='object')return null;o=o[k]}return o===undefined?null:o}
 function sao(v){return v==null?null:JSON.parse(JSON.stringify(v))}
 function tsv(v){if(v&&typeof v==='object'){if(v['.sv']==='timestamp')return Date.now();var o={};for(var k in v)o[k]=tsv(v[k]);return o}return v}
 function dat(p,v){var a=cat(p),o=T;for(var i=0;i<a.length-1;i++){if(typeof o[a[i]]!=='object'||o[a[i]]==null)o[a[i]]={};o=o[a[i]]}if(v==null)delete o[a[a.length-1]];else o[a[a.length-1]]=tsv(sao(v))}
 function bao(){L.slice().forEach(function(l){l.fire()})}
 window.__datRT=function(p,v){dat(p,v);bao()};window.__layRT=function(p){return sao(lay(p))};
 function snap(k,v){return{key:k,val:function(){return sao(v)},exists:function(){return v!=null}}}
 function mk(p,q){q=q||{};var r={key:cat(p).pop()||null,
  child:function(c){return mk(p+'/'+c)},
  orderByChild:function(c){return mk(p,Object.assign({},q,{by:c}))},startAt:function(v){return mk(p,Object.assign({},q,{from:v}))},
  _v:function(){if(p==='.info/serverTimeOffset')return 0;if(p==='.info/connected')return true;var v=lay(p);if(!q.by||v==null)return v;var o={};
   for(var k in v){var x=v[k]&&v[k][q.by];if(q.from!==undefined&&!(x>=q.from))continue;o[k]=v[k]}return o},
  on:function(ev,cb){var l={cb:cb,fire:function(){setTimeout(function(){if(L.indexOf(l)>=0)cb(snap(r.key,r._v()))},0)}};L.push(l);l.fire();return cb},
  off:function(ev,cb){for(var i=L.length-1;i>=0;i--)if(L[i].cb===cb)L.splice(i,1)},
  once:function(){return Promise.resolve(snap(r.key,r._v()))},
  push:function(v){var k='k'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),c=mk(p+'/'+k);if(v===undefined)return c;dat(p+'/'+k,v);bao();var pr=Promise.resolve(c);pr.key=k;return pr},
  update:function(o){for(var k in o)dat(p+'/'+k,o[k]);bao();return Promise.resolve()},
  set:function(v){dat(p,v);bao();return Promise.resolve()},
  remove:function(){dat(p,null);bao();return Promise.resolve()}};return r}
 var goc=firebase.database;
 firebase.database=Object.assign(function(){var d=goc.call(firebase);return Object.assign({},d,{ref:function(p){p=p||'';return /^(nhac_tc33|\\.info)/.test(p)?mk(p):d.ref(p)}})},{ServerValue:{TIMESTAMP:{'.sv':'timestamp'}}});
})();`;
const YT = `(function(){
 window.__ytP={};window.__ytLoad=[];window.__ytTao=0;
 function P(el,o){var s=this,id=typeof el==='string'?el:el.id,cur=null,st=-1,t0=0,base=0,tat=false,dong=false;window.__ytP[id]=s;window.__ytTao++;
  var node=document.getElementById(id),ifr=document.createElement('iframe');ifr.id=id;ifr.setAttribute('data-gia','1');node.replaceWith(ifr);
  var song=true;s.destroy=function(){song=false;window.__ytHuy=(window.__ytHuy||0)+1;ifr.remove()};
  function doi(x){st=x;if(song)o.events.onStateChange&&o.events.onStateChange({data:x})}
  s.loadVideoById=function(a){var v=typeof a==='string'?a:a.videoId,ss=(typeof a==='object'&&a.startSeconds)||0;cur=null;st=-1;
   var d=(window.__YTDB||{})[v]||{title:'Bài '+v,author:'Kênh',dur:200};window.__ytLoad.push([id,v,ss]);
   setTimeout(function(){if(d.err){o.events.onError&&o.events.onError({data:d.err});return}
    if(window.__ketTai&&window.__ketTai[v]&&id==='nqVideo'){doi(3);return}
    cur={id:v,d:d};base=ss;t0=Date.now();dong=false;tat=!!window.__tatTieng&&id==='nqVideo';if(!window.__chanTuPhat||id!=='nqVideo')doi(1)},60)};
  if(o.videoId)setTimeout(function(){var v=o.videoId,d=(window.__YTDB||{})[v]||{title:'Bài '+v,dur:200};window.__ytLoad.push([id,v,(o.playerVars||{}).start||0,'tao']);
   cur={id:v,d:d};base=(o.playerVars||{}).start||0;t0=Date.now();if(!window.__chanTuPhat)doi(1)},120);
  s.playVideo=function(){window.__chanTuPhat=false;if(cur&&st!==1){t0=Date.now();doi(1)}};
  s.pauseVideo=function(){if(st===1){base=s.getCurrentTime();doi(2)}};
  s.stopVideo=function(){st=5};s.mute=function(){tat=true};
  s.isMuted=function(){return tat};s.unMute=function(){if(!window.__khoaTieng)tat=false};s.getVolume=function(){return 100};s.setVolume=function(){};
  s.seekTo=function(t){window.__ytSeek=(window.__ytSeek||0)+1;base=t;t0=Date.now();dong=false};s.__dong=function(){base=s.getCurrentTime();dong=true};
  s.getCurrentTime=function(){return st===1&&!dong?base+(Date.now()-t0)/1000:base};
  s.getDuration=function(){return cur?cur.d.dur:0};s.getPlayerState=function(){return st};
  s.getVideoData=function(){return cur?{video_id:cur.id,title:cur.d.title,author:cur.d.author}:{}};
  s.__het=function(){doi(0)};
  setTimeout(function(){o.events.onReady&&o.events.onReady({target:s})},30)}
 window.YT={Player:P,PlayerState:{UNSTARTED:-1,ENDED:0,PLAYING:1,PAUSED:2,BUFFERING:3,CUED:5}};
 setTimeout(function(){window.onYouTubeIframeAPIReady&&window.onYouTubeIframeAPIReady()},10);
})();`;
const SEED = `(function(){var n=Date.now();
 window.__YTDB={quan0000001:{title:'Lofi chill buổi sáng',author:'Lofi',dur:3600},quan0000002:{title:'Acoustic cover',author:'Cover',dur:270},quan0000003:{title:'Jazz piano',author:'Jazz',dur:240},
  khach000001:{title:'Nàng Thơ',author:'Hoàng Dũng',dur:292},khach000002:{title:'Ngày Đầu Tiên',author:'Đức Phúc',dur:245},khach000003:{title:'Có Chắc Yêu Là Đây',author:'Vũ Cát Tường',dur:202},
  moi00000001:{title:'Bossa nova cafe',author:'Bossa',dur:3100},hong0000001:{err:150}};
 var G={
  list_quan:{l1:{vid:'quan0000001',ten:'Lofi chill buổi sáng',tacGia:'Lofi',dai:3600,thuTu:1},l2:{vid:'quan0000002',ten:'Acoustic cover',dai:270,thuTu:2},l3:{vid:'quan0000003',ten:'Jazz piano',dai:240,thuTu:3}},
  cau_hinh:{kieu:'thu_tu'},
  yeu_cau:{y0:{vid:'khach000001',ten:'Cũ đã xong',dai:292,tenKhach:'A',khoa:'k',luc:n-3600000,tt:'xong'},
   y1:{vid:'khach000001',ten:'Nàng Thơ',tacGia:'Hoàng Dũng',dai:292,tenKhach:'Lan',khoa:'k1',luc:n-60000,tt:'cho'},
   yx:{vid:'khach000002',ten:'<img src=x onerror=window.__XSS=1>',dai:245,tenKhach:'<b onclick=1>Hà</b>',khoa:'k2',luc:n-50000,tt:'cho'}},
  quang_cao:{q1:{tieuDe:'Cafe in Bed',moTa:'T2–T7',gia:'45K',bat:true,thuTu:1}}};
 for(var k in G)__datRT('nhac_tc33/'+k,G[k]);
 __datRT('nhac_tc33_sdt',{y1:'0912345678',yx:'0933111000'});
})();`;

const server = require('http').createServer((req, res) => {
  const f = path.resolve(ROOT, '.' + new URL(req.url, 'http://localhost').pathname);
  if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.setHeader('Content-Type', f.endsWith('.js') ? 'application/javascript' : 'text/html; charset=utf-8'); res.end(fs.readFileSync(f));
});

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
  const b = await chromium.launch({ args: ['--no-sandbox'] });
  let n = 0; const check = (v, m) => { assert.ok(v, m); n++; console.log('ok ' + m); };
  async function moTrang(w, h, truoc) {
    const p = await b.newPage({ viewport: { width: w, height: h }, timezoneId: 'Asia/Ho_Chi_Minh', deviceScaleFactor: ANH ? 2 : 1 }), loi = [];
    p.on('pageerror', e => loi.push(e.message)); p.on('dialog', d => d.accept());
    await p.route('**/*', r => {
      const u = r.request().url();
      if (u.includes('firebase-app-compat')) return r.fulfill({ contentType: 'application/javascript', body: mock });
      if (u.includes('firebasejs')) return r.fulfill({ contentType: 'application/javascript', body: '' });
      if (u.includes('youtube.com/iframe_api')) return r.fulfill({ contentType: 'application/javascript', body: YT });
      if (u.startsWith(base)) return r.continue(); return r.abort();
    });
    if (truoc) await p.addInitScript(truoc);
    await p.goto(base + '/manage.html');
    await p.waitForFunction(() => window.__datRT && document.querySelector('#nqTen'));
    await p.evaluate(SEED);
    await p.waitForFunction(() => /Nàng Thơ/.test(document.getElementById('nqDs').textContent));
    return { p, loi };
  }
  const T = (p, s) => p.evaluate(s => window.__layRT(s), s);
  try {
    // ===================== máy tính bảng ngang (sidebar đầy đủ) =====================
    const { p, loi } = await moTrang(1280, 800);
    const sbHop = await p.evaluate(() => { const s = document.getElementById('sidebar').getBoundingClientRect(), q = document.getElementById('nhacQuan').getBoundingClientRect(); return { s, q }; });
    check(sbHop.q.top > sbHop.s.top + sbHop.s.height * 0.3 && sbHop.q.bottom <= sbHop.s.bottom + 1, 'khung nhạc nằm nửa dưới sidebar');
    check(await p.evaluate(() => !document.getElementById('nav').contains(document.getElementById('nhacQuan')) && !document.getElementById('view').contains(document.getElementById('nhacQuan'))), 'khung nằm ngoài #nav / #view (render() không đụng)');
    check(await p.locator('#nqMay').isVisible() && /Chưa có máy nào phát nhạc/.test(await p.locator('#nqMay').innerText()) && !(await p.locator('#nqPhat').isVisible()), 'chưa máy nào phát → nút «Phát trên máy này», chưa có nút phát');
    check(/Lan · 0912 345 678/.test(await p.locator('#nqDs').innerText()), 'hàng chờ hiện tên + SĐT đầy đủ của khách');
    check(await p.evaluate(() => !window.__XSS && !document.querySelector('#nqDs img') && document.getElementById('nqDs').textContent.includes('<img')), 'tên bài / tên khách được escape');
    check(await p.evaluate(() => !document.querySelector('#nqDs .nq-x').closest('.nq-mu').querySelector('.nq-sau')), 'bài gửi đã lâu không còn đếm 5 giây');
    if (ANH) await p.screenshot({ path: path.join(ANH, 'manage_nhac_chua_phat.png') });

    // nhận phát → bài khách đã chờ đủ 5 giây phát ngay
    await p.click('#nqBatMay');
    await p.waitForFunction(() => window.__layRT('nhac_tc33/yeu_cau/y1/tt') === 'dang');
    const may = await T(p, 'nhac_tc33/may_phat');
    check(may && /^m[a-z0-9]{8,}$/.test(may.id) && may.luc > 0, 'bấm «Phát trên máy này» → ghi nhac_tc33/may_phat (mã máy + giờ)');
    const hop2 = await p.evaluate(() => { const q = document.getElementById('nhacQuan'), r = q.getBoundingClientRect(), s = document.getElementById('sidebar').getBoundingClientRect();
      return [...q.children].filter(e => getComputedStyle(e).display !== 'none' && !e.classList.contains('nq-vd') || e.id === 'nqVd').every(e => e.getBoundingClientRect().bottom <= Math.max(r.bottom, s.bottom) + 1 || q.scrollHeight > q.clientHeight) && r.bottom <= s.bottom + 1; });
    check(hop2, 'khung nhạc không tràn ra ngoài sidebar');
    let dp = await T(p, 'nhac_tc33/dang_phat');
    check(dp.nguon === 'khach' && dp.id === 'y1' && dp.vid === 'khach000001' && dp.tenKhach === 'Lan' && dp.batDau > 0, 'phát bài khách cũ nhất, ghi dang_phat (nguồn, mã, tên khách, giờ bắt đầu)');
    await p.waitForFunction(() => /Nàng Thơ — Hoàng Dũng/.test(document.getElementById('nqTen').textContent));
    check(/Lan · 0912 345 678/.test(await p.locator('#nqAi').innerText()) && /Khách chọn/.test(await p.locator('#nqChip').innerText()), 'đang phát: tên bài + khách + SĐT + nhãn «Khách chọn»');
    check(await p.locator('#nqPhat').isVisible() && await p.locator('#nqChan').isVisible() && await p.locator('#nqBo').isVisible() && await p.locator('#nqMay').isHidden(), 'máy phát: có Phát/Tạm dừng, Bỏ qua, Chặn (bài khách)');

    // bài mới gửi trong lúc bài khách đang phát → không cắt, có vòng đếm
    await p.evaluate(() => __datRT('nhac_tc33/yeu_cau/y2', { vid: 'khach000003', ten: 'Có Chắc Yêu Là Đây', dai: 202, tenKhach: 'Minh', khoa: 'k3', luc: Date.now(), tt: 'cho' }));
    await p.waitForTimeout(6500);
    check((await T(p, 'nhac_tc33/dang_phat')).id === 'y1' && (await T(p, 'nhac_tc33/yeu_cau/y2/tt')) === 'cho', 'bài khách KHÔNG cắt ngang bài khách đang phát');

    // Chặn bài đang chờ (bấm 2 lần)
    const nutYx = p.locator('#nqDs [data-chan="yx"]');
    await nutYx.click();
    check(await p.locator('#nqDs [data-chan="yx"].hoi').count() === 1 && (await T(p, 'nhac_tc33/yeu_cau/yx/tt')) === 'cho', 'Chặn lần 1 chỉ hỏi lại («Chặn?»), chưa chặn');
    await p.waitForTimeout(1200);
    check(await p.locator('#nqDs [data-chan="yx"].hoi').count() === 1, 'hàng chờ vẽ lại mỗi giây vẫn giữ trạng thái «Chặn?»');
    await p.locator('#nqDs [data-chan="yx"]').click();
    await p.waitForFunction(() => window.__layRT('nhac_tc33/yeu_cau/yx/tt') === 'chan');
    await p.waitForSelector('#nqDs [data-chan="yx"]', { state: 'detached' });
    check(true, 'Chặn lần 2 → tt «chan», bài rời hàng chờ');

    // Tạm dừng / phát tiếp
    await p.click('#nqPhat');
    await p.waitForFunction(() => typeof (window.__layRT('nhac_tc33/dang_phat') || {}).dungTai === 'number');
    check(await p.locator('#nqPhat').getAttribute('aria-label') === 'Phát', 'Tạm dừng → ghi dang_phat.dungTai, nút đổi thành Phát');
    await p.click('#nqPhat');
    await p.waitForFunction(() => (window.__layRT('nhac_tc33/dang_phat') || {}).dungTai === undefined);
    check(await p.locator('#nqPhat').getAttribute('aria-label') === 'Tạm dừng', 'Phát tiếp → bỏ dungTai');

    // Hết bài khách → bài khách kế tiếp — v8: nạp NGAY trong sự kiện ENDED (cùng lượt gọi, không chờ hẹn giờ)
    const dongBo = await p.evaluate(() => { const n = window.__ytLoad.length; window.__ytP.nqVideo.__het(); return window.__ytLoad.slice(n).filter(x => x[0] === 'nqVideo').map(x => x[1]); });
    check(dongBo.length === 1 && dongBo[0] === 'khach000003' && await p.evaluate(() => window.NhacQuan.nhatKy().some(x => /Hết bài → nạp bài kế sau \d+ ms/.test(x))), 'v8: hết bài → loadVideoById bài kế NGAY trong sự kiện ENDED (' + dongBo + '), có ghi nhật ký');
    await p.waitForFunction(() => window.__layRT('nhac_tc33/yeu_cau/y2/tt') === 'dang');
    check((await T(p, 'nhac_tc33/yeu_cau/y1/tt')) === 'xong' && (await T(p, 'nhac_tc33/dang_phat')).id === 'y2', 'hết bài khách → «xong», phát bài khách kế');

    // Chặn bài khách đang phát → bỏ qua ngay → list quán (thứ tự)
    await p.click('#nqChan'); await p.click('#nqChan');
    await p.waitForFunction(() => (window.__layRT('nhac_tc33/dang_phat') || {}).nguon === 'quan');
    dp = await T(p, 'nhac_tc33/dang_phat');
    check((await T(p, 'nhac_tc33/yeu_cau/y2/tt')) === 'chan' && dp.id === 'l1' && (await T(p, 'nhac_tc33/cau_hinh/viTri')) === 'l1', 'chặn bài đang phát → bỏ qua ngay; hết bài khách → list quán theo thứ tự (nhớ vị trí)');
    check(await p.locator('#nqChan').isHidden() && /List quán/.test(await p.locator('#nqChip').innerText()), 'bài quán: ẩn nút Chặn, nhãn «List quán»');

    // Bài khách mới cắt list quán SAU 5 giây; hết bài khách → bài quán phát tiếp từ chỗ bị cắt
    await p.waitForTimeout(1500);
    await p.evaluate(() => __datRT('nhac_tc33/yeu_cau/y3', { vid: 'khach000002', ten: 'Ngày Đầu Tiên', dai: 245, tenKhach: 'Tú', khoa: 'k4', luc: Date.now(), tt: 'cho' }));
    await p.waitForSelector('#nqDs .nq-mu.moi .nq-vong');
    check(/[1-5]s/.test(await p.locator('#nqDs .nq-mu.moi .nq-sau').innerText()), 'bài vừa gửi có vòng đếm 5 giây');
    await p.waitForTimeout(3000);
    check((await T(p, 'nhac_tc33/dang_phat')).nguon === 'quan', 'chưa đủ 5 giây → list quán vẫn phát');
    await p.waitForFunction(() => (window.__layRT('nhac_tc33/dang_phat') || {}).id === 'y3', null, { timeout: 5000 });
    const cat = await T(p, 'nhac_tc33/cau_hinh/cat');
    check(cat && cat.id === 'l1' && cat.giay >= 3 && cat.luc > 0, 'đủ 5 giây → bài khách cắt ngang list quán; chỗ cắt lưu lên cau_hinh/cat (giây ' + (cat && cat.giay) + ')');
    await p.evaluate(() => window.__ytP.nqVideo.__het());
    await p.waitForFunction(() => (window.__layRT('nhac_tc33/dang_phat') || {}).nguon === 'quan');
    const lan = await p.evaluate(() => window.__ytLoad.filter(x => x[0] === 'nqVideo').slice(-1)[0]);
    check(lan[1] === 'quan0000001' && lan[2] >= 3, 'hết bài khách → bài quán bị cắt phát tiếp từ giây ' + lan[2]);
    check(!(await T(p, 'nhac_tc33/cau_hinh/cat')), 'đã phát tiếp → xoá chỗ cắt cau_hinh/cat');

    // Bỏ qua bài quán → bài kế theo thứ tự
    await p.click('#nqBo');
    await p.waitForFunction(() => (window.__layRT('nhac_tc33/dang_phat') || {}).id === 'l2');
    check((await T(p, 'nhac_tc33/cau_hinh/viTri')) === 'l2', 'Bỏ qua bài quán → bài kế (thứ tự)');

    // Bố cục: thu nhạc / mở rộng nhạc — player không bị tạo lại
    await p.click('#nqThu');
    check(await p.evaluate(() => document.getElementById('sidebar').classList.contains('nq-menu')) && await p.locator('#nqMini').isVisible() && await p.locator('#nav').isVisible(), 'Thu nhạc → thanh nhỏ, menu đầy đủ');
    check(await p.evaluate(() => { const r = document.getElementById('nqVd').getBoundingClientRect(); return r.right < 0 && getComputedStyle(document.getElementById('nqVd')).display !== 'none'; }), 'thu nhạc: video đưa ra ngoài màn (không display:none — nhạc không ngắt)');
    if (ANH) await p.screenshot({ path: path.join(ANH, 'manage_nhac_thu.png') });
    await p.click('#nqMiniMo');
    await p.click('#nqMoNhac');
    check(await p.evaluate(() => document.getElementById('sidebar').classList.contains('nq-nhac')) && await p.locator('#nav').isHidden(), 'Mở rộng nhạc → ẩn menu, khung nhạc cao hết sidebar');
    if (ANH) await p.screenshot({ path: path.join(ANH, 'manage_nhac_mo_rong.png') });
    await p.click('#nqMoNhac');
    check(await p.evaluate(() => localStorage.getItem('nhac_quan_khung')) === 'chia', 'bố cục nhớ theo máy');
    await p.evaluate(() => navigate('chiphi')); await p.waitForTimeout(400); await p.evaluate(() => navigate('rev')); await p.waitForTimeout(400);
    check(await p.evaluate(() => window.__ytTao === 1 && document.querySelectorAll('iframe#nqVideo').length === 1), 'đổi bố cục + chuyển mục: player chỉ tạo 1 lần, không dựng lại');
    if (ANH) await p.screenshot({ path: path.join(ANH, 'manage_nhac_chia_doi.png') });

    // Hộp Nhạc quán — List quán
    await p.click('#nqCaiDat');
    await p.waitForSelector('#nqHop .nqh-tab');
    check((await p.locator('#nqHop .nqh-r').count()) === 3 && await p.locator('#nqHop .nqh-r.dang').count() === 1, 'hộp List quán: 3 bài, đánh dấu bài đang phát');
    check(await p.evaluate(() => document.getElementById('dialog').classList.contains('nqh-dlg')) && /3/.test(await p.locator('#nqHop [data-tab="list"] b').innerText()), 'v5: hộp hai cột (lớp nqh-dlg), mục List quán có số đếm');
    check((await p.locator('#nqhRay .nqh-dp').innerText()).trim().length > 0 && await p.locator('#nqhRay .nqh-dia').count() === 1, 'v5: cột trái có đĩa + tên bài đang phát');
    await p.fill('#nqhLink', 'abc'); await p.click('#nqhNutThem');
    check(/Link chưa đúng/.test(await p.locator('#nqHop .nqh-loi').innerText()), 'link sai → báo lỗi tại chỗ');
    await p.fill('#nqhLink', 'https://youtu.be/quan0000002'); await p.click('#nqhNutThem');
    check(/đã có trong list/.test(await p.locator('#nqHop .nqh-loi').innerText()), 'bài trùng → báo «đã có»');
    await p.fill('#nqhLink', 'https://youtu.be/hong0000001'); await p.click('#nqhNutThem');
    await p.waitForFunction(() => /không cho phát/.test((document.querySelector('#nqHop .nqh-loi') || {}).textContent || ''));
    check(true, 'video cấm nhúng → báo lỗi, không thêm');
    await p.fill('#nqhLink', 'https://www.youtube.com/watch?v=moi00000001&t=3'); await p.click('#nqhNutThem');
    await p.waitForFunction(() => document.querySelectorAll('#nqHop .nqh-r').length === 4);
    const moi = Object.values(await T(p, 'nhac_tc33/list_quan')).find(x => x.vid === 'moi00000001');
    check(moi && moi.ten === 'Bossa nova cafe' && moi.dai === 3100 && moi.thuTu === 4 && (await p.inputValue('#nqhLink')) === '', 'thêm link → đọc tên bài + thời lượng (dài > 8 phút vẫn được), xếp cuối, xoá ô');
    await p.click('#nqHop [data-kieu="ngau_nhien"]');
    await p.waitForFunction(() => window.__layRT('nhac_tc33/cau_hinh/kieu') === 'ngau_nhien');
    await p.waitForFunction(() => /ngẫu nhiên/.test(document.getElementById('nqCuoi').textContent));
    check(true, 'chọn Ngẫu nhiên → ghi cau_hinh.kieu, dòng cuối khung cập nhật');
    await p.locator('#nqHop .nqh-r').first().locator('[data-menu]').click();
    check(await p.locator('#nqHop .nqh-r.mo [data-xuong="0"]').count() === 1, 'v5: nút ⋯ mở lên / xuống / xoá của đúng bài');
    await p.click('#nqHop [data-xuong="0"]');
    await p.waitForFunction(() => { const l = window.__layRT('nhac_tc33/list_quan'); return l.l1.thuTu === 2 && l.l2.thuTu === 1; });
    check(true, 'nút Xuống → đổi thứ tự');
    await p.locator('#nqHop .nqh-r', { hasText: 'Bossa' }).locator('[data-menu]').click();
    const xoa = p.locator('#nqHop .nqh-r', { hasText: 'Bossa' }).locator('[data-xoa]');
    await xoa.click(); await p.locator('#nqHop .nqh-r', { hasText: 'Bossa' }).locator('[data-xoa]').click();
    await p.waitForFunction(() => Object.keys(window.__layRT('nhac_tc33/list_quan')).length === 3);
    check(true, 'Xoá (bấm 2 lần) → bỏ khỏi list quán');
    // Kéo ⠿: bài cuối lên đầu
    await p.waitForFunction(() => document.querySelectorAll('#nqHop .nqh-r').length === 3);
    const thuTuTruoc = await T(p, 'nhac_tc33/list_quan');
    const idCuoi = Object.keys(thuTuTruoc).sort((a, b) => thuTuTruoc[a].thuTu - thuTuTruoc[b].thuTu)[2];
    const k3 = await p.locator('#nqHop [data-keo="2"]').boundingBox(), k1 = await p.locator('#nqHop [data-keo="0"]').boundingBox();
    await p.mouse.move(k3.x + k3.width / 2, k3.y + k3.height / 2); await p.mouse.down();
    for (let i = 1; i <= 8; i++) await p.mouse.move(k3.x + k3.width / 2, k3.y + k3.height / 2 + (k1.y - k3.y - 12) * i / 8);
    await p.mouse.up();
    await p.waitForFunction(id => (window.__layRT('nhac_tc33/list_quan')[id] || {}).thuTu === 1, idCuoi);
    const sauKeo = await T(p, 'nhac_tc33/list_quan');
    check(Object.values(sauKeo).map(x => x.thuTu).sort().join() === '1,2,3', 'v5: kéo ⠿ bài cuối lên đầu → thuTu đánh lại 1..3');
    if (ANH) await p.screenshot({ path: path.join(ANH, 'manage_nhac_hop_list.png') });

    // Quảng cáo
    await p.click('#nqHop [data-tab="qc"]');
    check(await p.locator('#nqHop .nqh-qc').count() === 1, 'tab Quảng cáo: liệt kê chương trình');
    await p.click('#nqhQcMoi');
    await p.fill('#nqhTieuDe', 'Matcha thứ Tư'); await p.fill('#nqhMoTa', 'Giảm 20%');
    await p.evaluate(() => __datRT('nhac_tc33/list_quan/l9', { vid: 'quan0000003', ten: 'x', thuTu: 9 }));   // dữ liệu đổi giữa lúc gõ
    await p.waitForTimeout(200);
    check((await p.inputValue('#nqhTieuDe')) === 'Matcha thứ Tư', 'dữ liệu đổi giữa lúc gõ không làm mất chữ');
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==', 'base64');
    await p.setInputFiles('#nqhAnh', { name: 'qc.png', mimeType: 'image/png', buffer: png });
    await p.waitForSelector('#nqhAnhO img');
    if (ANH) await p.screenshot({ path: path.join(ANH, 'manage_nhac_hop_qc_sua.png') });
    await p.click('#nqhQcLuu');
    await p.waitForFunction(() => Object.values(window.__layRT('nhac_tc33/quang_cao') || {}).some(x => x.tieuDe === 'Matcha thứ Tư'), null, { timeout: 20000 });
    const qa = Object.values(await T(p, 'nhac_tc33/quang_cao')).find(x => x.tieuDe === 'Matcha thứ Tư');
    check(/^data:image\/jpeg;base64,/.test(qa.anh || ''), 'Storage hỏng (thư viện không nạp được) → ảnh nén lưu thẳng vào dữ liệu, chương trình vẫn lưu');
    await p.waitForFunction(() => { const o = document.querySelector('#nqhTb.hien'); return o && /Firebase Storage báo/.test(o.textContent); });
    await p.waitForTimeout(300);
    const tbThay = await p.evaluate(() => { const o = document.getElementById('nqhTb'), r = o.getBoundingClientRect(), d = document.getElementById('dialog').getBoundingClientRect();
      o.style.pointerEvents = 'auto'; const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); o.style.pointerEvents = '';   // thông báo không chặn bấm → bật tạm để dò lớp trên cùng
      return o.contains(e) && r.top >= d.top && r.bottom <= d.bottom && o.classList.contains('vang'); });
    check(tbThay, 'v5: lời báo Storage hiện TRONG hộp, nằm trên cùng (không bị lớp mờ che), kiểu cảnh báo');
    const qm = Object.values(await T(p, 'nhac_tc33/quang_cao')).find(x => x.tieuDe === 'Matcha thứ Tư');
    check(qm.bat === true && qm.thuTu === 2 && qm.moTa === 'Giảm 20%', 'thêm chương trình → bật sẵn, xếp cuối');
    await p.locator('#nqHop [data-bat="q1"]').click();
    await p.waitForFunction(() => window.__layRT('nhac_tc33/quang_cao/q1/bat') === false);
    check(true, 'công tắc → tắt chương trình');
    if (ANH) await p.screenshot({ path: path.join(ANH, 'manage_nhac_hop_qc.png') });

    // Từ cấm
    await p.click('#nqHop [data-tab="cam"]');
    await p.fill('#nqhTu', '  Sơn   Tùng '); await p.press('#nqhTu', 'Enter');
    await p.waitForFunction(() => Object.values(window.__layRT('nhac_tc33/tu_cam') || {}).includes('Sơn Tùng'));
    check(true, 'thêm từ cấm (gọn khoảng trắng, giữ nguyên dấu)');
    await p.waitForSelector('#nqHop .nqh-chip');
    check(await p.locator('#nqHop .nqh-san').count() === 7 && /Đã thêm/.test(await p.locator('#nqhTb').innerText()), 'v5: từ có sẵn hiện riêng (chỉ xem), thêm từ → báo trong hộp');
    await p.fill('#nqhTu', 'sơn tùng'); await p.press('#nqhTu', 'Enter'); await p.waitForTimeout(150);
    check(Object.keys(await T(p, 'nhac_tc33/tu_cam')).length === 1, 'từ trùng → không thêm');
    await p.click('#nqHop [data-cxoa]');
    await p.waitForFunction(() => !Object.keys(window.__layRT('nhac_tc33/tu_cam') || {}).length);
    check(true, 'bỏ từ cấm');
    if (ANH) await p.screenshot({ path: path.join(ANH, 'manage_nhac_hop_cam.png') });
    const vp = p.viewportSize(); await p.setViewportSize({ width: 600, height: 860 }); await p.waitForTimeout(200);
    const hep = await p.evaluate(() => { const t = document.querySelector('#nqhRay .nqh-tab').getBoundingClientRect(), h = document.getElementById('dialog').getBoundingClientRect(); return t.height < 60 && h.right <= innerWidth && h.left >= 0; });
    check(hep, 'v5: màn hẹp → 3 mục thành hàng ngang, hộp không tràn');
    if (ANH) await p.screenshot({ path: path.join(ANH, 'manage_nhac_hop_hep.png') });
    await p.setViewportSize(vp);
    await p.keyboard.press('Escape');
    await p.waitForTimeout(100);
    await p.evaluate(() => openDialog('Thử', '<p>x</p>'));
    check(!(await p.evaluate(() => document.getElementById('dialog').classList.contains('nqh-dlg'))), 'v5: đóng hộp nhạc rồi mở hộp khác → không dính lớp nqh-dlg');
    await p.evaluate(() => closeDialog());

    // Máy khác nhận phát → máy này thôi
    await p.evaluate(() => __datRT('nhac_tc33/may_phat', { id: 'mkhacmay0001', ten: 'Điện thoại Android', luc: Date.now() }));
    await p.waitForFunction(() => !window.NhacQuan.trangThai().laMay);
    check(/Đang phát trên Điện thoại Android/.test(await p.locator('#nqMay').innerText()) && await p.locator('#nqPhat').isHidden() && await p.evaluate(() => !localStorage.getItem('nhac_quan_bat')),
      'máy khác nhận phát → máy này thôi phát, hiện máy đang phát + nút chuyển');
    check(loi.length === 0, 'không lỗi JS (' + loi.join(' | ') + ')');
    await p.close();

    // ===================== trình duyệt chặn tự phát có tiếng → «Chạm để bật nhạc» =====================
    const c = await moTrang(1280, 800, () => { localStorage.setItem('nhac_quan_bat', '1'); window.__chanTuPhat = true; });
    await c.p.waitForFunction(() => window.NhacQuan.trangThai().laMay);
    check(true, 'máy từng phát, chưa máy nào giữ → tự nhận lại khi mở manage');
    await c.p.waitForSelector('#nqCham:not([hidden])', { timeout: 8000 });
    check(true, 'chặn tự phát → hiện «Chạm để bật nhạc»');
    if (ANH) await c.p.screenshot({ path: path.join(ANH, 'manage_nhac_cham.png') });
    await c.p.mouse.click(700, 400);
    await c.p.waitForSelector('#nqCham[hidden]', { state: 'attached' });
    check(true, 'chạm bất kỳ đâu trên trang → nhạc phát');
    check(c.loi.length === 0, 'không lỗi JS (' + c.loi.join(' | ') + ')');
    await c.p.close();

    // ===================== F5 giữa bài khách → hết bài khách vẫn phát tiếp bài quán đúng giây =====================
    const f = await moTrang(1280, 800, () => { localStorage.setItem('nhac_quan_bat', '1'); });
    await f.p.evaluate(() => { __datRT('nhac_tc33/yeu_cau/y1/tt', 'dang'); __datRT('nhac_tc33/yeu_cau/yx/tt', 'xong');
      __datRT('nhac_tc33/dang_phat', { vid: 'khach000001', ten: 'Nàng Thơ', nguon: 'khach', id: 'y1', dai: 292, tenKhach: 'Lan', batDau: Date.now() - 20000 });
      __datRT('nhac_tc33/cau_hinh/cat', { id: 'l1', giay: 1234, luc: Date.now() - 60000 }); });
    await f.p.waitForFunction(() => { const h = window.NhacQuan.trangThai().hien; return h && h.id === 'y1' && window.__ytP.nqVideo && window.__ytP.nqVideo.getPlayerState() === 1; });
    await f.p.waitForTimeout(300);
    await f.p.evaluate(() => window.__ytP.nqVideo.__het());
    await f.p.waitForFunction(() => (window.__layRT('nhac_tc33/dang_phat') || {}).nguon === 'quan', null, { timeout: 5000 });
    const lf = await f.p.evaluate(() => window.__ytLoad.filter(x => x[0] === 'nqVideo').slice(-1)[0]);
    check(lf[1] === 'quan0000001' && lf[2] === 1234 && !(await T(f.p, 'nhac_tc33/cau_hinh/cat')), 'F5 giữa bài khách → hết bài khách phát tiếp bài quán từ giây 1234 (không phát lại từ đầu)');
    check(f.loi.length === 0, 'không lỗi JS (' + f.loi.join(' | ') + ')');
    await f.p.close();

    // ===================== YouTube kẹt «đang tải» mãi + màn thấp =====================
    const k = await moTrang(1280, 600, () => { localStorage.setItem('nhac_quan_bat', '1'); window.__ketTai = { khach000001: 1 };
      window.__an = true; Object.defineProperty(Document.prototype, 'hidden', { configurable: true, get: () => window.__an === true }); });
    await k.p.waitForFunction(() => window.__ytLoad.some(x => x[1] === 'khach000001'));
    await k.p.waitForTimeout(1500);
    check(!(await T(k.p, 'nhac_tc33/dang_phat')) && (await T(k.p, 'nhac_tc33/yeu_cau/y1/tt')) === 'cho', 'đang tải chưa kêu → CHƯA ghi dang_phat, trang khách chưa báo «đang phát»');
    check(/Đang tải bài/.test(await k.p.locator('#nqAi').innerText()) && !(await k.p.locator('#nqDs [data-chan="y1"]').count()), 'đang tải → khung ghi «Đang tải bài…», bài đó không hiện lại ở «Tiếp theo»');
    const hk = await k.p.evaluate(() => { const q = document.getElementById('nhacQuan'), r = q.getBoundingClientRect(), s = document.getElementById('sidebar').getBoundingClientRect();
      const c = document.querySelector('#nhacQuan .nq-cuoi'); q.scrollTop = 9999; const rc = c.getBoundingClientRect();
      return { tran: r.bottom - s.bottom, cuon: q.scrollHeight > q.clientHeight, cuoiThay: rc.bottom <= r.bottom + 1 && rc.top >= r.top - 1 }; });
    check(hk.tran <= 1 && hk.cuon && hk.cuoiThay, 'màn thấp: khung nhạc nằm trong sidebar, cuộn bên trong tới được dòng cuối (' + JSON.stringify(hk) + ')');
    if (ANH) await k.p.screenshot({ path: path.join(ANH, 'manage_nhac_man_thap.png') });
    await k.p.waitForTimeout(9000);
    check(await k.p.evaluate(() => window.__ytTao === 1 && !window.__ytHuy), 'tab ở NỀN: kẹt quá 8 giây vẫn KHÔNG dựng lại player (player mới không được tự phát ở nền)');
    await k.p.evaluate(() => { window.__an = false; document.dispatchEvent(new Event('visibilitychange')); });
    await k.p.waitForFunction(() => (window.__layRT('nhac_tc33/dang_phat') || {}).id === 'y1', null, { timeout: 12000 });
    const dk = await T(k.p, 'nhac_tc33/dang_phat');
    check(await k.p.evaluate(() => window.__ytTao === 2 && window.__ytHuy === 1 && document.querySelectorAll('iframe#nqVideo').length === 1), 'kẹt quá 8 giây → dựng lại player cho đúng bài (như F5, không tải lại trang)');
    check((await T(k.p, 'nhac_tc33/yeu_cau/y1/tt')) === 'dang' && Math.abs(Date.now() - dk.batDau) < 3000, 'kêu thật rồi mới ghi «đang phát», giờ bắt đầu = lúc kêu (không tính thời gian kẹt)');
    await k.p.evaluate(() => window.__ytP.nqVideo.__het());
    await k.p.waitForFunction(() => window.__layRT('nhac_tc33/yeu_cau/y1/tt') === 'xong' && (window.__layRT('nhac_tc33/dang_phat') || {}).id === 'yx', null, { timeout: 5000 });
    check(true, 'player dựng lại vẫn chuyển bài bình thường (hết bài → bài khách kế)');
    await k.p.waitForFunction(() => window.__ytP.nqVideo.getPlayerState() === 1);
    await k.p.evaluate(() => { window.__an = true; window.__ytP.nqVideo.pauseVideo(); });
    await k.p.waitForTimeout(2500);
    check(await k.p.evaluate(() => window.__ytP.nqVideo.getPlayerState() === 1 && !window.NhacQuan.trangThai().dung), 'YouTube tự dừng giữa bài (tab nền) → tự phát lại, không cần mở tab bấm Phát');
    await k.p.evaluate(() => { window.__an = false; });
    await k.p.click('#nqPhat'); await k.p.waitForTimeout(2500);
    check(await k.p.evaluate(() => window.__ytP.nqVideo.getPlayerState() === 2), 'chủ quán bấm Tạm dừng → giữ dừng, không tự phát lại');
    check(k.loi.length === 0, 'không lỗi JS (' + k.loi.join(' | ') + ')');
    await k.p.close();

    // ===================== v6: YouTube phát CÂM + giây đứng yên (tab nền) + nhật ký =====================
    const m = await moTrang(1280, 800, () => { localStorage.setItem('nhac_quan_bat', '1'); window.__tatTieng = true;
      window.__an = true; Object.defineProperty(Document.prototype, 'hidden', { configurable: true, get: () => window.__an === true }); });
    await m.p.waitForFunction(() => window.__ytP.nqVideo && window.__ytP.nqVideo.getPlayerState() === 1);
    await m.p.waitForFunction(() => !window.__ytP.nqVideo.isMuted(), null, { timeout: 5000 });
    check((await m.p.evaluate(() => window.NhacQuan.nhatKy().join('\n'))).includes('CÂM'), 'v6: YouTube tự phát CÂM (tab nền) → tự bật tiếng lại, có ghi nhật ký');
    check(await m.p.evaluate(() => window.NhacQuan.trangThai().nhipWorker), 'v7: nhịp 1 giây chạy bằng Web Worker (không bị hãm ở tab nền)');
    const nap0 = await m.p.evaluate(() => { window.__tatTieng = false; const pv = window.__ytP.nqVideo; const n = window.__ytLoad.length; pv.__dong(); return { n, t: pv.getCurrentTime(), vid: window.NhacQuan.trangThai().hien.vid }; });
    await m.p.waitForFunction(() => window.NhacQuan.nhatKy().some(x => /Giây đứng yên.*gọi phát lại/.test(x)), null, { timeout: 16000 });
    check(await m.p.evaluate(n => !window.__ytLoad.slice(n.n).some(x => x[0] === 'nqVideo') && window.__ytTao === 1, nap0), 'v8: tab nền, giây đứng yên → chỉ gọi phát lại, KHÔNG nạp lại bài / dựng player mới');
    await m.p.evaluate(() => { const pv = window.__ytP.nqVideo; pv.seekTo(pv.getCurrentTime()); });
    await m.p.evaluate(() => { window.__khoaTieng = true; window.__ytP.nqVideo.mute(); window.__an = false; document.dispatchEvent(new Event('visibilitychange')); });
    await m.p.waitForFunction(() => window.NhacQuan.trangThai().choCham, null, { timeout: 8000 });
    check(await m.p.locator('#nqCham').isVisible(), 'v6: mở tab mà trình duyệt không cho bật tiếng bằng mã → hiện «Chạm để bật nhạc»');
    await m.p.evaluate(() => { window.__khoaTieng = false; document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); });
    await m.p.waitForFunction(() => !window.__ytP.nqVideo.isMuted() && !window.NhacQuan.trangThai().choCham, null, { timeout: 5000 });
    check(true, 'v6: chạm bất kỳ → bật tiếng, ẩn lời nhắc');
    await m.p.waitForTimeout(300);
    check(['running', 'suspended'].includes(await m.p.evaluate(() => window.NhacQuan.trangThai().giuThuc)), 'v7: sau lần chạm đã tạo âm nền giữ tab thức (' + await m.p.evaluate(() => window.NhacQuan.trangThai().giuThuc) + ')');
    await m.p.click('#nqCaiDat'); await m.p.click('#nqHop [data-tab="nk"]');
    const nk = await m.p.locator('#nqhNk').innerText();
    check(/Phát bài/.test(nk) && /Giây đứng yên/.test(nk) && /gọi phát lại/.test(nk) && /đang phát/.test(nk), 'v6: ⚙ → Nhật ký phát hiện các bước (phát, YouTube báo, đứng giây)');
    if (ANH) await m.p.screenshot({ path: path.join(ANH, 'manage_nhac_nhat_ky.png') });
    await m.p.reload(); await m.p.waitForFunction(() => window.NhacQuan && window.NhacQuan.nhatKy().length > 3);
    check(true, 'v6: nhật ký còn sau F5');
    check(m.loi.length === 0, 'không lỗi JS (' + m.loi.join(' | ') + ')');
    await m.p.close();

    // ===================== sidebar hẹp (761–1050) + điện thoại =====================
    const h = await moTrang(900, 800);
    check(await h.p.evaluate(() => document.getElementById('nhacQuan').classList.contains('gon')) && await h.p.locator('#nqMiniTh').isVisible(), 'sidebar hẹp: khung nhạc thu thành nút tròn');
    await h.p.click('#nqMiniTh');
    check(await h.p.evaluate(() => document.getElementById('nhacQuan').classList.contains('noi')) && await h.p.locator('#nqDs').isVisible(), 'bấm nút tròn → khung nhạc nổi đầy đủ');
    if (ANH) await h.p.screenshot({ path: path.join(ANH, 'manage_nhac_hep.png') });
    await h.p.mouse.click(600, 300);
    check(await h.p.evaluate(() => !document.getElementById('nhacQuan').classList.contains('noi')), 'bấm ra ngoài → đóng khung nổi');
    check(await h.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sidebar hẹp: không cuộn ngang');
    check(h.loi.length === 0, 'không lỗi JS (' + h.loi.join(' | ') + ')');
    await h.p.close();
    const d = await moTrang(390, 844);
    check(await d.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'điện thoại: không cuộn ngang');
    await d.p.click('#menuButton');
    await d.p.waitForTimeout(400);
    check(await d.p.locator('#nqDs').isVisible() && await d.p.locator('#nav').isVisible(), 'điện thoại: mở menu thấy cả menu + khung nhạc');
    if (ANH) await d.p.screenshot({ path: path.join(ANH, 'manage_nhac_dien_thoai.png') });
    check(d.loi.length === 0, 'không lỗi JS (' + d.loi.join(' | ') + ')');
    await d.p.close();
    console.log('ĐẠT ' + n + ' mục');
  } catch (e) { console.log('FAIL ' + (e && e.message || e)); process.exitCode = 1; }
  finally { await b.close(); server.close(); }
})();
