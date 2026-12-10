# Tổng hợp hiệu ứng âm thanh + nhạc nền cho video (không dùng file ngoài, không bản quyền).
# Chạy: python3 tools/tao_am_thanh.py   (từ thư mục video/huong_dan_dat_bed)
import numpy as np, wave, os
SR = 44100
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'sfx')
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(33)

def t(d): return np.arange(int(SR * d)) / SR
def env(n, a=0.002, d=0.1):
    x = np.arange(n) / SR
    e = np.minimum(1, x / max(a, 1e-4)) * np.exp(-x / d)
    return e
def save(name, y, peak=0.8):
    y = np.asarray(y, dtype=np.float64)
    m = np.max(np.abs(y)) or 1
    y = y / m * peak
    st = np.stack([y, y], 1)
    with wave.open(os.path.join(OUT, name), 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((st * 32767).astype('<i2').tobytes())
def lp(x, a):  # low-pass 1 cực
    y = np.zeros_like(x); s = 0.0
    for i, v in enumerate(x): s += a * (v - s); y[i] = s
    return y

# 1. Chạm màn hình: "tock" gỗ mềm
def tap():
    n = int(SR * 0.09); x = t(0.09)
    y = np.sin(2*np.pi*(1500*np.exp(-x*40)+380)*x) * env(n, 0.001, 0.018)
    y += lp(rng.standard_normal(n), 0.25) * env(n, 0.0005, 0.006) * 0.5
    return y
save('cham.wav', tap(), 0.7)

# 2. Gõ phím: tiếng tick nhỏ, mỗi phím hơi khác cao độ
def key(i):
    n = int(SR * 0.05); x = t(0.05)
    f = 2600 + (i % 4) * 180
    y = lp(rng.standard_normal(n), 0.5) * env(n, 0.0003, 0.007)
    y += np.sin(2*np.pi*f*x) * env(n, 0.0005, 0.004) * 0.4
    return y
def typing(count, step, name):
    L = int(SR * (count * step + 0.15)); y = np.zeros(L)
    for i in range(count):
        k = key(i) * (0.8 + 0.2 * ((i * 7) % 3) / 2); s = int(SR * i * step)
        y[s:s+len(k)] += k
    save(name, y, 0.5)
typing(3, 0.2, 'go_3.wav')     # "Bed"
typing(10, 0.16, 'go_10.wav')  # số điện thoại
typing(8, 0.13, 'go_8.wav')    # tên người đi cùng

# 3. Gửi tin: whoosh ngắn
def whoosh(d=0.38):
    n = int(SR * d); x = t(d)
    nz = rng.standard_normal(n)
    cut = np.linspace(0.05, 0.6, n)
    y = np.zeros(n); s = 0.0
    for i in range(n): s += cut[i] * (nz[i] - s); y[i] = s
    e = np.sin(np.pi * np.clip(x / d, 0, 1)) ** 2
    return y * e
save('gui.wav', whoosh(), 0.45)

# 4. Tin nhắn tới: "ting" hai nốt êm
def bell(f, d=0.7, a=0.002):
    n = int(SR * d); x = t(d)
    return (np.sin(2*np.pi*f*x) + 0.35*np.sin(2*np.pi*2*f*x)*np.exp(-x*8) + 0.12*np.sin(2*np.pi*3.01*f*x)*np.exp(-x*12)) * env(n, a, d/4)
def seq(notes):
    L = int(SR * max(s + d for s, _, d in notes)) + 10; y = np.zeros(L)
    for s, f, d in notes:
        b = bell(f, d); i = int(SR * s); y[i:i+len(b)] += b
    return y
save('ting.wav', seq([(0, 987.77, 0.5), (0.09, 1318.5, 0.8)]), 0.55)

# 5. Pop (bong bóng / thẻ hiện ra)
def pop():
    d = 0.12; n = int(SR * d); x = t(d)
    f = 300 + 900 * (1 - np.exp(-x * 60))
    return np.sin(2*np.pi*np.cumsum(f)/SR) * env(n, 0.001, 0.03)
save('pop.wav', pop(), 0.6)

# 6. Tick ô đồng ý: hai click sáng
def tick():
    a = tap(); b = bell(1760, 0.3) * 0.5
    y = np.zeros(int(SR * 0.5)); y[:len(a)] += a; y[int(SR*0.05):int(SR*0.05)+len(b)] += b
    return y
save('tick.wav', tick(), 0.6)

# 7. Thành công: hợp âm rải C – E – G – C
save('thanh_cong.wav', seq([(0, 523.25, 1.2), (0.09, 659.25, 1.2), (0.18, 783.99, 1.3), (0.30, 1046.5, 1.8)]), 0.6)

# 8. Chuyển cảnh: swoosh mềm hơn
save('chuyen.wav', whoosh(0.55), 0.3)

# 9. Nhạc nền: piano điện nhẹ + bass, 96 BPM, vòng Fmaj7 – Em7 – Dm7 – Cmaj7 (+ G sus)
def ep(f, d):
    n = int(SR * d); x = t(d)
    trem = 1 + 0.06 * np.sin(2*np.pi*4.5*x)
    y = (np.sin(2*np.pi*f*x) + 0.25*np.sin(2*np.pi*2*f*x)*np.exp(-x*3) + 0.08*np.sin(2*np.pi*3*f*x)*np.exp(-x*6))
    return y * env(n, 0.006, d/2.2) * trem
def midi(m): return 440 * 2 ** ((m - 69) / 12)
BPM = 104; beat = 60 / BPM; bar = 4 * beat
chords = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]]
bass = [41, 40, 38, 36]
DUR = 40.0
L = int(SR * (DUR + 3)); mus = np.zeros(L)
nbars = int(DUR / bar) + 1
for b in range(nbars):
    c = chords[b % 4]; t0 = b * bar
    # hợp âm rải nhẹ trên phách 1 và "và" của phách 3
    for k, m in enumerate(c):
        for st in (0, 2.5 * beat):
            s = int(SR * (t0 + st + k * 0.035))
            v = ep(midi(m + 12), 1.6) * (0.16 if st == 0 else 0.10)
            mus[s:s+len(v)] += v[:max(0, L - s)]
    # giai điệu nhỏ phách 2 / 4
    mel = [c[3] + 12, c[2] + 12, c[1] + 24, c[3] + 12]
    for j, st in enumerate((1 * beat, 3 * beat, 3.5 * beat)):
        s = int(SR * (t0 + st)); v = ep(midi(mel[j]), 0.9) * 0.07
        mus[s:s+len(v)] += v[:max(0, L - s)]
    # bass
    s = int(SR * t0); v = np.sin(2*np.pi*midi(bass[b % 4])*t(bar)) * env(int(SR*bar), 0.01, bar/1.5) * 0.28
    mus[s:s+len(v)] += v[:max(0, L - s)]
    # shaker nhẹ mỗi nửa phách
    for h in range(8):
        s = int(SR * (t0 + h * beat / 2)); nn = int(SR * 0.05)
        v = lp(rng.standard_normal(nn), 0.9) * env(nn, 0.002, 0.012) * (0.035 if h % 2 else 0.02)
        mus[s:s+nn] += v
mus = mus[:int(SR * DUR)]
fade = int(SR * 2.5); mus[-fade:] *= np.linspace(1, 0, fade); mus[:int(SR*0.5)] *= np.linspace(0, 1, int(SR*0.5))
# vang giả (delay đôi) cho êm
dl = int(SR * 0.23); wet = np.zeros_like(mus); wet[dl:] = mus[:-dl] * 0.22; wet[2*dl:] += mus[:-2*dl] * 0.1
save('nhac_nen.wav', lp(mus + wet, 0.35), 0.5)
print('ok', sorted(os.listdir(OUT)))
