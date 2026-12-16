// Sinh docs/mau/music33_xem_thu.html — bản XEM THỬ của music33.html mở được ngay (kể cả mở file trên máy):
// Firebase giả trong bộ nhớ + YouTube giả + «máy phát» giả (bài khách chen list quán sau 5 giây, hết bài sang bài kế).
// KHÔNG deploy file này. Sửa music33.html → chạy lại:  node tools/music33/tao_xem_thu.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..');
let h = fs.readFileSync(path.join(ROOT, 'music33.html'), 'utf8');

const GIA = `<script>
/* ===== BẢN XEM THỬ — dữ liệu giả, không nối Firebase / YouTube thật ===== */
(function(){
 ['music33_khach','music33_cua_toi','music33_qc_i'].forEach(function(k){try{localStorage.removeItem(k)}catch(e){}});
 var T={}, L=[], FS={customers:{'0987654321':{name:'Bảo Anh',nickname:'Bảo',phone:'0987654321',total_points:500}}};
 function cat(p){return String(p||'').split('/').filter(Boolean)}
 function lay(p){var o=T;for(var k of cat(p)){if(o==null||typeof o!=='object')return null;o=o[k]}return o===undefined?null:o}
 function sao(v){return v==null?null:JSON.parse(JSON.stringify(v))}
 function tsv(v){if(v&&typeof v==='object'){if(v['.sv']==='timestamp')return Date.now();var o={};for(var k in v)o[k]=tsv(v[k]);return o}return v}
 function dat(p,v){var a=cat(p),o=T;for(var i=0;i<a.length-1;i++){if(typeof o[a[i]]!=='object'||o[a[i]]==null)o[a[i]]={};o=o[a[i]]}if(v==null)delete o[a[a.length-1]];else o[a[a.length-1]]=tsv(v)}
 function bao(){L.forEach(function(l){l.fire()})}
 function snap(k,v){return{key:k,val:function(){return sao(v)},exists:function(){return v!=null}}}
 function mk(p,q){q=q||{};var r={key:cat(p).pop()||null,
  orderByChild:function(c){return mk(p,Object.assign({},q,{by:c}))},startAt:function(v){return mk(p,Object.assign({},q,{from:v}))},equalTo:function(v){return mk(p,Object.assign({},q,{eq:v}))},
  _v:function(){if(p==='.info/serverTimeOffset')return 0;if(p==='.info/connected')return true;var v=lay(p);if(!q.by||v==null)return v;var o={};
   for(var k in v){var x=v[k]&&v[k][q.by];if(q.eq!==undefined&&x!==q.eq)continue;if(q.from!==undefined&&!(x>=q.from))continue;o[k]=v[k]}return o},
  on:function(ev,cb){var l={fire:function(){setTimeout(function(){cb(snap(r.key,r._v()))},0)}};L.push(l);l.fire();return cb},
  once:function(){return Promise.resolve(snap(r.key,r._v()))},
  push:function(){return mk(p+'/k'+Date.now().toString(36)+Math.random().toString(36).slice(2,6))},
  update:function(o){for(var k in o)dat(p+'/'+k,o[k]);bao();return Promise.resolve()}};return r}
 window.firebase={initializeApp:function(){},database:Object.assign(function(){return{ref:function(p){return mk(p||'')}}},{ServerValue:{TIMESTAMP:{'.sv':'timestamp'}}}),
  firestore:function(){return{collection:function(c){return{doc:function(id){return{
   get:function(){var d=(FS[c]||{})[id];return new Promise(function(ok){setTimeout(function(){ok({exists:!!d,data:function(){return sao(d)}})},350)})},
   set:function(d,o){FS[c]=FS[c]||{};FS[c][id]=o&&o.merge?Object.assign({},FS[c][id],sao(d)):sao(d);return Promise.resolve()}}}}}}}};

 // YouTube giả: link thử có sẵn; link khác → «Bài hát thử», 3:20
 var DB={dQw4w9WgXcQ:{title:'Never Gonna Give You Up',author:'Rick Astley',dur:213},
  remix001AAA:{title:'Lạc Trôi (Remix)',author:'Kênh nhạc',dur:210},
  rapviet01AA:{title:'Rap Việt — Tập 1',author:'Vie Channel',dur:300},
  damcuoi01AA:{title:'Nhạc đám cưới hay nhất',author:'Kênh cưới',dur:240},
  damcuoi02AA:{title:'Đám cười vui vẻ',author:'Kênh vui',dur:200},
  dai00001AAA:{title:'Lofi chill buổi sáng — mix 1 giờ',author:'Lofi',dur:3730},
  nhung001AAA:{err:150}};
 window.YT={PlayerState:{ENDED:0,PLAYING:1},Player:function(el,o){var s=this,cur=null;
  s.loadVideoById=function(v){cur=null;var d=DB[v]||{title:'Bài hát thử',author:'youtu.be/'+v,dur:200};setTimeout(function(){if(d.err){o.events.onError&&o.events.onError({data:d.err});return}cur={id:v,d:d}},700)};
  s.getVideoData=function(){return cur?{video_id:cur.id,title:cur.d.title,author:cur.d.author}:{}};
  s.getDuration=function(){return cur?cur.d.dur:0};s.mute=s.stopVideo=s.playVideo=function(){};
  setTimeout(function(){o.events.onReady&&o.events.onReady({target:s})},30)}};

 var n=Date.now(),p=60000;
 dat('nhac_tc33',{
  dang_phat:{vid:'dQw4w9WgXcQ',ten:'Never Gonna Give You Up',tacGia:'Rick Astley',nguon:'khach',id:'y0',tenKhach:'Minh',dai:213,batDau:n-80000},
  yeu_cau:{y0:{vid:'dQw4w9WgXcQ',ten:'Never Gonna Give You Up',dai:213,tenKhach:'Minh',luc:n-5*p,tt:'dang'},
   y1:{vid:'aaaaaaaaaa1',ten:'Có Chắc Yêu Là Đây',dai:202,tenKhach:'Tuấn',luc:n-3*p,tt:'cho'},
   y2:{vid:'aaaaaaaaaa2',ten:'Ngày Đầu Tiên',dai:245,tenKhach:'Hà',luc:n-2*p,tt:'cho'}},
  quang_cao:{q1:{tieuDe:'Cafe in Bed buổi sáng',moTa:'T2–T7 · 8:30–12:30',gia:'45K',nhan:'Chỉ buổi sáng',bat:true,thuTu:1},
   q2:{tieuDe:'Matcha thứ Tư',moTa:'Giảm 20% mỗi thứ Tư',nhan:'Mỗi tuần',bat:true,thuTu:2}},
  tu_cam:{a:'Sơn Tùng'}});

 // «Máy phát» giả — làm việc của manage.html: bài khách chen list quán sau 5 giây, bài khách không cắt nhau, hết bài sang bài kế.
 var LIST=[{vid:'quan0000001',ten:'Lofi chill buổi sáng',tacGia:'List quán',dai:150},{vid:'quan0000002',ten:'Acoustic cover tiếng Việt',tacGia:'List quán',dai:180}],iq=0;
 setInterval(function(){
  var d=lay('nhac_tc33/dang_phat'),yc=lay('nhac_tc33/yeu_cau')||{},bay=Date.now();
  var cho=Object.keys(yc).filter(function(k){return yc[k].tt==='cho'}).sort(function(a,b){return yc[a].luc-yc[b].luc});
  var het=!d||(bay-d.batDau)/1000>=d.dai, chen=d&&d.nguon==='quan'&&cho.length&&bay-yc[cho[0]].luc>=5000;
  if(!het&&!chen)return;
  if(d&&d.nguon==='khach'&&yc[d.id])dat('nhac_tc33/yeu_cau/'+d.id+'/tt','xong');
  if(cho.length&&(het||chen)){var k=cho[0],v=yc[k];dat('nhac_tc33/yeu_cau/'+k+'/tt','dang');
   dat('nhac_tc33/dang_phat',{vid:v.vid,ten:v.ten,tacGia:v.tacGia||'',nguon:'khach',id:k,tenKhach:v.tenKhach,dai:v.dai,batDau:bay})}
  else{var b=LIST[iq++%LIST.length];dat('nhac_tc33/dang_phat',Object.assign({nguon:'quan',batDau:bay},b))}
  bao();
 },1000);
})();
</script>`;

// bỏ 3 thẻ Firebase CDN, chèn bản giả ngay sau <head>
h = h.replace(/<script src="https:\/\/www\.gstatic\.com\/firebasejs\/[^"]+"><\/script>\n?/g, '');
h = h.replace('<head>', '<head>\n' + GIA);
h = h.replace('<title>Nhạc · The cafe 33</title>', '<title>XEM THỬ — Nhạc · The cafe 33</title>');
if (/firebasejs/.test(h) || !/BẢN XEM THỬ/.test(h)) throw new Error('sinh bản xem thử lỗi');
fs.writeFileSync(path.join(ROOT, 'docs/mau/music33_xem_thu.html'), h);
console.log('→ docs/mau/music33_xem_thu.html');
