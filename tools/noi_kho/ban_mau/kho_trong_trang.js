// Chỉ cho bản bấm thử: khung xem trước (vd app Claude) mở tệp trong hộp cát không cho trang chính chạm vào iframe con, nên màn Kho
// chỉ còn nền xám. Khi đó dựng Kho ngay trong trang: giao diện nằm trong shadow root, mã Kho chạy với «cửa sổ» và «document» riêng.
// Mã Kho giữ nguyên; `sua` (dong_goi.js tính sẵn) chỉ đổi khai báo ở tầng ngoài cùng thành gán vào cửa sổ riêng đó.
// Trình duyệt thường (mở bằng Chrome, bản nối thật) không dùng tới: iframe như cũ.
(function () {
  'use strict';
  const GOC_TEN = new Set();                           // tên có sẵn của trình duyệt — ghi trước khi mã quầy chạy
  for (let o = window; o; o = Object.getPrototypeOf(o)) Object.getOwnPropertyNames(o).forEach(t => GOC_TEN.add(t));
  const chan = () => { const f = document.createElement('iframe'); f.hidden = true; document.body.append(f); let d = null; try { d = f.contentDocument; } catch (e) {} f.remove(); return !d; };

  window.addEventListener('DOMContentLoaded', () => { if (chan()) thay(); });

  function thay() {
    const cu = document.getElementById('warehouse'), hop = document.createElement('div');
    hop.id = 'warehouse'; hop.style.cssText = 'display:block;position:relative;width:100%;height:100%;overflow:hidden;transform:translateZ(0);container-type:size';
    cu.replaceWith(hop);
    const goc = hop.attachShadow({ mode: 'open' }), SUA = JSON.parse(document.getElementById('mau-sua').textContent);
    const dau = document.createElement('div'), cuon = document.createElement('div'), than = document.createElement('div');
    cuon.style.cssText = 'width:100%;height:100%;overflow:auto;-webkit-overflow-scrolling:touch'; than.className = 'k-than';
    // Trong iframe, cuộn của <body> là cuộn của cả khung. Ở đây body chỉ là khối thường: để nó tự nhận cuộn thì ngón tay vuốt không tới được `cuon`.
    than.style.cssText = 'overflow:visible!important;overscroll-behavior:auto!important'; cuon.style.overscrollBehavior = 'none'; cuon.append(than); goc.append(dau, cuon);

    // ── Cửa sổ và document riêng ──
    const tui = Object.create(null), buoc = new Map(), RIENG = new Set(['eval', '__K', '__s']);      // tên của chính lớp bọc
    const K = new Proxy(tui, {
      has: (t, k) => typeof k === 'string' && !RIENG.has(k) && (k in t || !GOC_TEN.has(k)),
      get: (t, k) => {
        if (k in t) return t[k];
        if (typeof k !== 'string' || !GOC_TEN.has(k)) return undefined;
        const v = window[k];
        if (typeof v !== 'function' || v.prototype) return v;
        if (!buoc.has(k)) buoc.set(k, v.bind(window));
        return buoc.get(k);
      }
    });
    const taoMa = () => {                                // <script src> của Kho: chạy mã đã gói trong cửa sổ riêng
      const m = document.createElement('div'); let ten = '';
      Object.defineProperty(m, 'src', { get: () => ten, set: u => { ten = String(u); } });
      m.chayMa = () => { const f = ten.split('/').pop(); if (!/firebasejs\//.test(ten)) nap(f); setTimeout(() => m.dispatchEvent(new Event('load')), 0); };
      return m;
    };
    const gan = (...ds) => ds.forEach(x => x.chayMa ? x.chayMa() : Node.prototype.appendChild.call(dau, x));
    dau.append = gan; dau.appendChild = x => { gan(x); return x; };
    const rieng = {
      body: than, head: dau, documentElement: hop, defaultView: K, currentScript: { src: 'https://mau/a/b/kho.js' },
      getElementById: id => goc.getElementById(id), querySelector: s => goc.querySelector(s), querySelectorAll: s => goc.querySelectorAll(s),
      addEventListener: (...a) => goc.addEventListener(...a), removeEventListener: (...a) => goc.removeEventListener(...a),
      createElement: (t, ...a) => /^script$/i.test(t) ? taoMa() : document.createElement(t, ...a)
    };
    const taiLieu = new Proxy(rieng, { get: (t, k) => { if (k in t) return t[k]; if (k === 'activeElement') return goc.activeElement; if (Object.hasOwn(document, k)) return undefined; const v = document[k]; return typeof v === 'function' ? v.bind(document) : v; } });
    Object.assign(tui, { window: K, self: K, globalThis: K, parent: window, top: window, document: taiLieu, localStorage: window.localStorage,
      scrollTo: (x, y) => cuon.scrollTo(typeof x === 'object' ? x : { left: x, top: y }), eval: s => new Function('__K', '__s', 'with(__K){return eval(__s)}')(K, s) });

    function chay(ma, sua, noi) {
      sua.t.forEach(t => { if (!(t in tui)) tui[t] = undefined; });
      let ham = '', con = '', i = 0;
      for (const [a, b, moi, h] of sua.e) { con += ma.slice(i, a) + moi; if (h) ham += h[0] + '=' + ma.slice(a, h[1]) + ma.slice(h[2], b) + ';\n'; i = b; }
      new Function('__K', 'with(__K){(function(){' + ham + con + ma.slice(i) + '\n}).call(__K)}\n//# sourceURL=kho/' + noi)(K);
    }
    const MA = JSON.parse(document.getElementById('mau-ma').textContent);
    function nap(f) { if (!(f in MA)) throw new Error('Bản mẫu thiếu mã ' + f); rieng.currentScript = { src: 'https://mau/a/b/' + f }; chay(MA[f], SUA.tep[f], f); }
    tui.MAU_NAP = nap; tui.Date = window.Date;

    // Nút viết kiểu onclick="…": gọi hàm trong cửa sổ riêng thay vì trang chính.
    const SU = ['onclick', 'oninput', 'onchange', 'onerror', 'onkeydown', 'onsubmit', 'onfocus', 'onblur'];
    const noiNut = n => { if (n.nodeType !== 1) return; [n, ...n.querySelectorAll('*')].forEach(x => SU.forEach(s => { const m = x.getAttribute(s); if (m !== null) x[s] = new Function('__K', 'with(__K){return function(event){' + m + '\n}}')(K); })); };
    new MutationObserver(ds => ds.forEach(d => d.type === 'attributes' ? noiNut(d.target) : d.addedNodes.forEach(noiNut))).observe(goc, { childList: true, subtree: true, attributes: true, attributeFilter: SU });

    const kieu = s => s.replace(/:root\b/g, ':host').replace(/(^|[},]|\*\/)(\s*)html(?=[\s,{])/g, '$1$2:host').replace(/(^|[},]|\*\/)(\s*)body(?=[\s,{])/g, '$1$2.k-than').replace(/(\d)[sdl]?vh\b/g, '$1cqh').replace(/(\d)[sdl]?vw\b/g, '$1cqw');
    let nguon = '';
    Object.defineProperties(hop, {
      contentWindow: { value: K }, contentDocument: { value: taiLieu },
      srcdoc: { get: () => nguon, set: v => {
        nguon = v;
        const d = new DOMParser().parseFromString(v, 'text/html'), ma = [...d.querySelectorAll('script')].map(x => x.textContent);
        d.querySelectorAll('script').forEach(x => x.remove());
        d.querySelectorAll('style').forEach(x => { const t = document.createElement('style'); t.textContent = kieu(x.textContent); Node.prototype.appendChild.call(dau, t); x.remove(); });
        d.querySelectorAll('[style]').forEach(x => x.setAttribute('style', kieu(x.getAttribute('style'))));
        than.append(...[...d.body.childNodes].map(x => document.importNode(x, true)));
        noiNut(than);
        ma.forEach((m, i) => { if (m.length !== SUA.trong[i].dai) throw new Error('Mã Kho lệch bản sửa ' + i); chay(m, SUA.trong[i], 'trong' + i); });
        setTimeout(() => hop.dispatchEvent(new Event('load')), 0);
      } }
    });
  }
})();
