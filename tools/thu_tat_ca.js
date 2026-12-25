// Một lệnh chạy hết bài thử, in bảng đạt / hỏng. Không chạm dữ liệu thật, không deploy.
//   node tools/thu_tat_ca.js                  chạy tất cả (khoảng 20 phút)
//   node tools/thu_tat_ca.js quay quanly      chỉ vài nhóm (goc, quay, quanly, loi, mau, manage)
//   node tools/thu_tat_ca.js -k ca            chỉ bài có «ca» trong tên
// Cần: npm i; Java + firebase-tools cho trình giả lập; playwright + Chromium.
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), net = require('net');
const { spawn, execSync } = require('child_process');
const R = path.join(__dirname, '..'), EMU = path.join(R, 'tools/loi_ghi');

const ds = (thuMuc, mau) => fs.readdirSync(path.join(R, thuMuc)).filter(f => mau.test(f)).sort().map(f => thuMuc + '/' + f);
const NHOM = {
  goc: { ten: 'Bộ gốc (không cần giả lập)', bai: () => ['tests/run_all.sh', 'tools/check_boundaries.js', 'tools/check_paths.js', ...ds('tools/noi_kho', /\.test\.js$/)] },
  loi: { ten: 'Lõi kho (engine3) + công cụ dữ liệu', emu: true, bai: () => ['tools/loi_ghi/engine3_thu.js', 'tools/trich_du_lieu/e2e_trich.js', 'tools/don_cu/e2e_don_du_lieu.js'] },
  quay: { ten: 'Quầy mới nối giả lập', emu: true, bai: () => ds('tools/noi_kho', /^e2e_noi_.*\.js$/) },
  quanly: { ten: 'Quản lý Gieo mới nối giả lập', emu: true, bai: () => ds('tools/noi_ql', /^e2e_ql_.*\.js$/) },
  mau: { ten: 'Bản dùng thử (đóng gói lại rồi bấm)', truoc: 'tools/noi_kho/ban_mau/dong_goi.js', bai: () => ds('tools/noi_kho/ban_mau', /^e2e_ban_mau.*\.js$/) },
  manage: { ten: 'manage.html (phần Gieo)', bai: () => ds('tools/ql_giao_dien', /^e2e_manage_.*\.js$/) }
};

const args = process.argv.slice(2);
const loc = args.includes('-k') ? args[args.indexOf('-k') + 1] || '' : '';
const trongEmu = args.includes('--trong-emu');
const chon = args.filter((a, i) => NHOM[a] && args[i - 1] !== '-k');
const la = args.filter((a, i) => !NHOM[a] && a !== '-k' && a !== '--trong-emu' && args[i - 1] !== '-k');
if (la.length) { console.log('Không rõ: ' + la.join(' ') + '. Nhóm có: ' + Object.keys(NHOM).join(', ') + '; lọc theo tên: -k <chữ>'); process.exit(2); }
const baiCua = g => NHOM[g].bai().filter(f => f.includes(loc));

const moiTruong = { ...process.env };
try { require.resolve('playwright'); } catch (e) {
  try { moiTruong.NODE_PATH = [process.env.NODE_PATH, execSync('npm root -g').toString().trim()].filter(Boolean).join(path.delimiter); } catch (_) {}
}
const NHAT_KY = process.env.THU_NHAT_KY || fs.mkdtempSync(path.join(os.tmpdir(), 'thu-gieo-'));

function chay(tep, hanGiay) {
  return new Promise(xong => {
    const t = Date.now(), lenh = tep.endsWith('.sh') ? 'sh' : process.execPath;
    const p = spawn(lenh, [path.join(R, tep)], { cwd: tep.startsWith('tools/loi_ghi/') ? EMU : R, env: moiTruong, detached: true });
    let ra = '', quaHan = false;
    p.stdout.on('data', d => ra += d); p.stderr.on('data', d => ra += d);
    const hen = setTimeout(() => { quaHan = true; try { process.kill(-p.pid, 'SIGKILL'); } catch (e) {} }, hanGiay * 1000);
    p.on('close', ma => {
      clearTimeout(hen);
      const tep_nk = path.join(NHAT_KY, tep.replace(/[\/\\]/g, '__') + '.txt');
      fs.writeFileSync(tep_nk, ra);
      const dong = ra.split('\n').map(s => s.trim()).filter(Boolean);
      const hong = quaHan || ma !== 0 || dong.some(s => /^(HỎNG|FAIL\b)|SOME FAIL/.test(s));
      const tomTat = quaHan ? 'quá ' + hanGiay + ' giây' : [...dong].reverse().find(s => /đạt|PASS|hỏng|SẠCH|Xong/i.test(s)) || (hong ? 'mã thoát ' + ma : '');
      xong({ tep, hong, tomTat: tomTat.slice(0, 90), giay: Math.round((Date.now() - t) / 1000),
        chiTiet: hong ? dong.filter(s => /^(HỎNG|FAIL\b|AssertionError|Error|pageerror)|Timeout/.test(s)).slice(0, 5).concat(dong.slice(-2)) : [], nhatKy: tep_nk });
    });
  });
}
const inDong = k => console.log((k.hong ? 'HỎNG ' : 'ĐẠT  ') + k.tep.padEnd(52) + String(k.giay + 's').padStart(5) + '  ' + k.tomTat);

async function chayNhom(g) {
  console.log('\n── ' + NHOM[g].ten + ' ──');
  const kq = [];
  if (NHOM[g].truoc) { const k = await chay(NHOM[g].truoc, 300); if (k.hong) { inDong(k); return [k]; } }
  for (const tep of baiCua(g)) {
    if (NHOM[g].emu) await xoaKhoGiaLap();               // mỗi bài bắt đầu từ kho trống, không ăn dữ liệu bài trước
    const k = await chay(tep, tep.endsWith('.sh') ? 900 : 400); inDong(k); kq.push(k);
  }
  return kq;
}

// Chỉ xoá trình giả lập (127.0.0.1) của dự án giả «demo-gieo».
async function xoaKhoGiaLap() {
  await fetch('http://127.0.0.1:8188/emulator/v1/projects/demo-gieo/databases/(default)/documents', { method: 'DELETE' });
  await fetch('http://127.0.0.1:9123/.json?ns=demo-gieo-default-rtdb', { method: 'DELETE', headers: { Authorization: 'Bearer owner' } });
}
const congBan = cong => new Promise(r => { const s = net.connect(cong, '127.0.0.1'); s.on('connect', () => { s.destroy(); r(true); }); s.on('error', () => r(false)); });

// Trình giả lập ghi nhật ký vào tools/loi_ghi (có file đang nằm trong git) → trả lại như cũ.
function giuNhatKyEmu() {
  const cu = {};
  for (const f of ['database-debug.log', 'firestore-debug.log', 'firebase-debug.log']) { const p = path.join(EMU, f); cu[p] = fs.existsSync(p) ? fs.readFileSync(p) : null; }
  return () => { for (const [p, v] of Object.entries(cu)) v === null ? fs.rmSync(p, { force: true }) : fs.writeFileSync(p, v); };
}

async function chayEmu(nhom) {
  for (const c of [8188, 9123]) if (await congBan(c)) throw new Error('Cổng ' + c + ' đang bận — còn trình giả lập cũ đang chạy, tắt nó rồi chạy lại.');
  const tra = giuNhatKyEmu(), tepKq = path.join(NHAT_KY, 'emu.json');
  try {
    const lenh = `"${process.execPath}" "${__filename}" --trong-emu ${nhom.join(' ')}${loc ? ' -k "' + loc.replace(/["\\$`]/g, '') + '"' : ''}`;
    await new Promise(xong => spawn('npx', ['firebase', 'emulators:exec', '--config', 'firebase_e3.json', '--only', 'database,firestore', '--project', 'demo-gieo', lenh],
      { cwd: EMU, env: { ...moiTruong, THU_KQ: tepKq, THU_NHAT_KY: NHAT_KY }, stdio: ['ignore', 'pipe', 'ignore'] })
      .on('close', xong).stdout.on('data', d => process.stdout.write(String(d).split('\n').filter(s => /^(ĐẠT  |HỎNG |── )/.test(s)).map(s => s + '\n').join(''))));
  } finally { tra(); }
  if (!fs.existsSync(tepKq)) throw new Error('Trình giả lập không chạy được (cần Java và firebase-tools).');
  return JSON.parse(fs.readFileSync(tepKq, 'utf8'));
}

(async () => {
  if (trongEmu) {                                        // đang ở trong emulators:exec
    const kq = [];
    for (const g of chon) kq.push(...await chayNhom(g));
    fs.writeFileSync(process.env.THU_KQ, JSON.stringify(kq));
    return;
  }
  const nhom = (chon.length ? chon : Object.keys(NHOM)).filter(g => baiCua(g).length);
  const t = Date.now(), kq = [];
  for (const g of nhom.filter(g => g === 'goc')) kq.push(...await chayNhom(g));
  const emu = nhom.filter(g => NHOM[g].emu);
  if (emu.length) {
    try { kq.push(...await chayEmu(emu)); }
    catch (e) { console.log('HỎNG ' + e.message); kq.push({ tep: 'trình giả lập', hong: true, tomTat: e.message, chiTiet: [], nhatKy: '' }); }
  }
  for (const g of nhom.filter(g => g !== 'goc' && !NHOM[g].emu)) kq.push(...await chayNhom(g));

  const hong = kq.filter(k => k.hong);
  console.log('\n════ ' + (kq.length - hong.length) + ' đạt · ' + hong.length + ' hỏng · ' + Math.round((Date.now() - t) / 60000) + ' phút ════');
  for (const k of hong) console.log('\nHỎNG ' + k.tep + '\n  ' + k.chiTiet.map(s => s.slice(0, 200)).join('\n  ') + (k.nhatKy ? '\n  đầy đủ: ' + k.nhatKy : ''));
  process.exit(hong.length || !kq.length ? 1 : 0);
})().catch(e => { console.log(e.message); process.exit(1); });
