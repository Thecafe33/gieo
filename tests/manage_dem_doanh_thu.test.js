// Đệm doanh thu trên máy của manage: ngày quán Gieo có dấu thay đổi (bill muộn, huỷ, thêm topping) phải đọc lại.
const assert=require('assert/strict'),{extract}=require('./lib/extract');
const day='2026-10-01',run={gg:0,tc:0},moc={v:{}};
const stored={gg_gg01:{[day]:{revenue:1000,luuLuc:'2026-10-02T00:00:00.000Z'}},tc33:{[day]:{revenue:5}}},REV_MEM={};
const window={GieoData:{plDocDau:async()=>moc.v,plCoDau:(m,d,u)=>Object.entries(m).some(([k,at])=>{const[a,b]=k.split('_');return a<=d&&d<=b&&Date.parse(at)>(Date.parse(u||'')||0)})}};
const load=new Function('window','fstore','mcVersion','revSources','revCacheLoad','revCacheSave','pool','REV_MEM','REV_STABLE_AFTER','vnDate',
  extract('manage.html',['dkey','parseDkey','addDays','daysBetween','revLoadRange'])+';return revLoadRange')(
  window,{},()=>null,async()=>[{key:'gg_gg01',run:async()=>{run.gg++;return{revenue:2000}}},{key:'tc33',run:async()=>{run.tc++;return{revenue:5}}}],
  ()=>stored,()=>{},async(items,n,fn)=>Promise.all(items.map(fn)),REV_MEM,8,()=>new Date());
(async()=>{
  let r=await load(day,day,null);assert.equal(r.gg_gg01[day].revenue,1000);assert.equal(run.gg,0,'chưa có dấu → dùng đệm');
  moc.v={[day+'_'+day]:'2026-10-03T00:00:00.000Z'};
  r=await load(day,day,null);assert.equal(r.gg_gg01[day].revenue,2000,'dấu mới hơn bản đệm → đọc lại');assert.equal(run.gg,1);
  assert.equal(typeof r.gg_gg01[day].luuLuc,'string');assert.equal(run.tc,0,'TC33 không theo dấu của Gieo');
  r=await load(day,day,null);assert.equal(run.gg,1,'đã đọc sau dấu → lại dùng đệm');
  console.log('ok đệm doanh thu Gieo bỏ bản cũ hơn dấu thay đổi');
})().catch(e=>{console.error(e);process.exitCode=1});
