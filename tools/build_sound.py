"""Synthesises original impact sounds (no recordings used). Run: python3 tools/build_sound.py"""
import numpy as np, os, subprocess, wave
OUT = os.path.join(os.path.dirname(__file__), "../games/spl-t20-cricket/assets"); R = 44100; g = np.random.default_rng(5)
def modes(fs, n): t = np.arange(int(R * n)) / R; return sum(a * np.sin(2 * np.pi * f * t + p) * np.exp(-t / d) for f, a, d, p in fs), t
def band(x, lo, hi): F = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / R); return np.fft.irfft(F * np.exp(-(np.maximum(0, lo - f) / (lo * .3)) ** 2) * np.exp(-(np.maximum(0, f - hi) / (hi * .3)) ** 2), len(x))
def room(x, wet=.16): n = int(R * .55); t = np.arange(n) / R; ir = g.normal(size=n) * np.exp(-t / .12) * (t > .018); y = np.fft.irfft(np.fft.rfft(x, len(x) + n) * np.fft.rfft(band(ir, 300, 3500), len(x) + n), len(x) + n); y = y / (np.abs(y).max() + 1e-9); z = np.zeros(len(x) + n); z[:len(x)] = x / np.abs(x).max(); return z + wet * y
def save(k, x):
    x = x / np.abs(x).max() * .92; w = wave.open(f"/tmp/{k}.wav", "wb"); w.setparams((1, 2, R, 0, "NONE", "")); w.writeframes((x * 32767).astype("<i2").tobytes()); w.close(); subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", f"/tmp/{k}.wav", "-b:a", "96k", f"{OUT}/{k}.mp3"], check=True)
def hit(fs, n, lo, hi, dec, amt): x, t = modes(fs, n); return x + amt * band(g.normal(size=len(t)), lo, hi) * 12 * np.exp(-t / dec) * np.minimum(1, t / .0004)
save("bat", room(hit([(205, .9, .035, 0), (468, 1, .028, 1), (1120, .75, .016, 2), (1890, .5, .010, .4), (3100, .35, .006, 1)], .3, 500, 5200, .006, .16)))
save("edge", room(hit([(1450, .5, .012, 0), (2600, .7, .009, 1), (4200, .4, .005, 0)], .2, 1800, 8000, .004, .10), .1))
save("bounce", room(hit([(92, 1, .05, 0), (170, .5, .03, 1)], .3, 120, 1400, .02, .05), .08))
x = np.zeros(int(R * 1.1))
for k, (at, s) in enumerate([(0, 1), (.012, .7), (.09, .35), (.21, .3), (.34, .2), (.47, .14)]): y = hit([(720 * (1 + .07 * k), 1, .03, 0), (1630 * (1 + .05 * k), .7, .02, 1), (2900, .5, .012, 0)], .3, 900, 6000, .008, .12); i = int(at * R); x[i:i + len(y)] += s * y
save("stumps", room(x)); save("catch", room(hit([(150, 1, .03, 0), (320, .5, .02, 1)], .25, 200, 2600, .012, .12), .08))
