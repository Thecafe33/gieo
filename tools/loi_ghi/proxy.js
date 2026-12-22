// Proxy TCP trước emulator: cắt mạng, mất hồi đáp, mạng chậm, đếm byte.
const net = require('net');
module.exports = function proxy(congDich) {
  const conn = new Set();
  const p = { cat: false, chanVe: false, tre: 0, toc: 0, len: 0, xuong: 0 };
  const sv = net.createServer(c => {
    if (p.cat) return c.destroy();
    const s = net.connect(congDich, '127.0.0.1'); const cap = [c, s]; conn.add(cap);
    const ong = (tu, den, chieu) => {
      let ranh = 0;
      tu.on('data', d => {
        if (chieu === 'xuong' && p.chanVe) return;
        p[chieu] += d.length;
        if (!p.tre && !p.toc) return den.write(d);
        ranh = Math.max(ranh, Date.now()) + (p.toc ? d.length / p.toc * 1000 : 0);
        setTimeout(() => { if (!den.destroyed) den.write(d); }, ranh - Date.now() + p.tre);
      });
      tu.on('close', () => { den.destroy(); conn.delete(cap); }); tu.on('error', () => {});
    };
    ong(c, s, 'len'); ong(s, c, 'xuong');
  });
  p.nghe = () => new Promise(r => sv.listen(0, '127.0.0.1', () => r(p.port = sv.address().port)));
  p.ngat = () => { p.cat = true; conn.forEach(([c, s]) => { c.destroy(); s.destroy(); }); conn.clear(); };
  p.noi = () => { p.cat = false; p.chanVe = false; };
  p.dong = () => { p.ngat(); sv.close(); };
  return p;
};
