'use strict';
// Chạy khung / kịch bản của tests/engine2_pos_v5.test.js trên engine3.v1.js (kho, store, cầu nối đều lấy từ engine3).
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const DIR=path.join(__dirname,'..'),GOC=path.join(__dirname,'../..');
function cauNoi(){
  const src=fs.readFileSync(path.join(GOC,'engine3.v1.js'),'utf8'),cat=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b);if(i<0||j<0)throw Error('engine3 đổi cấu trúc: '+a);return src.slice(i,j);};
  return '(function(){'+cat('function stateOf(','// Chỉ hợp nhất lời gọi')+'const storeAPI=globalThis.UnitEngine2Store;'+cat('function makeBridge(window) {','const api=Object.freeze(')
    +';const b=makeBridge(window);window.GieoEngine2POS=b;const goc=window.UnitEngine.shift.applyLine;window.UnitEngine.shift.applyLine=(...a)=>b.applyLine(goc,...a);b.install();})()';
}
module.exports=function chay(kichBan){
  let s=fs.readFileSync(path.join(DIR,'engine2_pos_v5.test.js'),'utf8');
  const doi=(a,b)=>{if(!s.includes(a))throw Error('khung test v5 đã đổi: '+a);s=s.replace(a,b);};
  doi("require('../unit_engine2_v1')","require('../engine3.v1.js').policy");
  doi("require('../unit_engine2_store_v5')","require('../engine3.v1.js').store");
  doi("require('../functions/automation/engine')","require('../engine3.v1.js')");
  doi("require('../unit_engine2_staffing_v1')","require('../engine3.v1.js').staffing");
  doi("SRC=fs.readFileSync(path.join(__dirname,'../gieo_engine2_pos_v5.js'),'utf8')","SRC=require('./lib/engine3_tu_test_v5').cauNoi()");
  if(kichBan)s=s.slice(0,s.indexOf('\n(async()=>{'))+'\n'+kichBan;
  const f=path.join(DIR,'_engine3_ao.js'),m=new Module(f,module);
  m.filename=f;m.paths=Module._nodeModulePaths(DIR);m._compile(s,f);
};
module.exports.cauNoi=cauNoi;
