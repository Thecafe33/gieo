// Giờ Việt Nam cho quầy mới (A7): bill, lịch sử, doanh thu tính theo giờ VN dù máy đặt sai múi giờ.
// Chép y vnDate của posgieo.html. Nạp ĐẦU TIÊN ở vỏ và ở khung Kho.
window.vnDate = function vnDate(...args){
  if(!vnDate.Type){
    const NativeDate=Date,offset=7*3600000;
    class VNDate extends NativeDate{
      constructor(...a){
        if(a.length>1)super(NativeDate.UTC(...a)-offset);
        else if(a.length===1 && typeof a[0]==='string' && /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)?$/.test(a[0]))
          super(a[0].length===10?a[0]+'T00:00:00+07:00':a[0].replace(' ','T')+'+07:00');
        else super(...a);
      }
      getTimezoneOffset(){return -420;}
    }
    for(const part of ['FullYear','Month','Date','Day','Hours','Minutes','Seconds','Milliseconds'])
      VNDate.prototype['get'+part]=function(){return new NativeDate(+this+offset)['getUTC'+part]();};
    for(const part of ['FullYear','Month','Date','Hours','Minutes','Seconds','Milliseconds'])
      VNDate.prototype['set'+part]=function(...a){const d=new NativeDate(+this+offset);return this.setTime(d['setUTC'+part](...a)-offset);};
    for(const method of ['toLocaleString','toLocaleDateString','toLocaleTimeString'])
      VNDate.prototype[method]=function(locales,options){return NativeDate.prototype[method].call(this,locales,{timeZone:'Asia/Ho_Chi_Minh',...options});};
    vnDate.Type=VNDate;
  }
  return new vnDate.Type(...args);
};
