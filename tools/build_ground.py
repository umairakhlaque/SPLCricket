"""Paints the original turf and pitch textures. Run: python3 tools/build_ground.py"""
import numpy as np, cv2, os
OUT = os.path.join(os.path.dirname(__file__), "../games/spl-t20-cricket/assets"); r = np.random.default_rng(3)
def normal(hgt, k):
    gx = (np.roll(hgt, -1, 1) - np.roll(hgt, 1, 1)) * k; gy = (np.roll(hgt, -1, 0) - np.roll(hgt, 1, 0)) * k; n = np.dstack([-gx, gy, np.ones_like(hgt)]); n /= np.linalg.norm(n, axis=2, keepdims=True); return ((n * .5 + .5) * 255).astype(np.uint8)
def noise(h, w, cells, seed, wrap=True):
    g = np.random.default_rng(seed); out = np.zeros((h, w), np.float32); a = 1
    for k in range(5):
        cy, cx = max(1, int(cells * h / w) * 2 ** k), cells * 2 ** k; s = g.random((cy, cx)).astype(np.float32); s = np.pad(s, 2, mode="wrap"); fy, fx = h / cy, w / cx
        M = np.float32([[1 / fx, 0, 2], [0, 1 / fy, 2]]); out += a * cv2.warpAffine(s, M, (w, h), flags=cv2.INTER_CUBIC | cv2.WARP_INVERSE_MAP); a *= .5
    out -= out.min(); return out / out.max()
S = 1024; img = np.zeros((S, S, 3), np.uint8); img[:] = (22, 44, 30); hgt = np.zeros((S, S), np.uint8); tone = noise(S, S, 5, 1)
N = 62000; X, Y = r.random(N) * S, r.random(N) * S; A = r.normal(-1.57, .75, N); L = r.uniform(12, 34, N)
for i in range(N):   # thousands of overlapping blades, wrapped at the edges
    d = i / N; x, y, a, l = X[i], Y[i], A[i], L[i]; t = tone[int(y), int(x)]; b = .35 + .65 * d; dry = r.random() < .05
    c = np.array([38, 118, 72]) * b * (.8 + .4 * t) + np.array([4, 22, 26]) * r.random() * d if not dry else np.array([70, 140, 150]) * b * .8
    p1 = (x + np.cos(a) * l * .5 + r.normal(0, 2), y + np.sin(a) * l * .5); p2 = (p1[0] + np.cos(a + r.normal(0, .5)) * l * .5, p1[1] + np.sin(a) * l * .5)
    for ox in (0, -S, S) if x < 40 or x > S - 40 else (0,):
        for oy in (0, -S, S) if y < 40 or y > S - 40 else (0,):
            q = (np.array([[x + ox, y + oy], [p1[0] + ox, p1[1] + oy], [p2[0] + ox, p2[1] + oy]]) * 16).astype(np.int32); cv2.polylines(img, [q[:2]], False, c.tolist(), 3, cv2.LINE_AA, 4); cv2.polylines(img, [q[1:]], False, (c * 1.12).clip(0, 255).tolist(), 2, cv2.LINE_AA, 4); cv2.polylines(hgt, [q], False, int(40 + 200 * d), 2, cv2.LINE_AA, 4)
cv2.imwrite(OUT + "/turf.webp", img, [cv2.IMWRITE_WEBP_QUALITY, 80]); cv2.imwrite(OUT + "/turf_n.webp", normal(cv2.GaussianBlur(hgt.astype(np.float32) / 255, (0, 0), 1.1), 2.2)[..., ::-1], [cv2.IMWRITE_WEBP_QUALITY, 82])
# pitch 3.05 x 22.56 m
W, H = 512, 3584; g1, g2, g3 = noise(H, W, 3, 5), noise(H, W, 24, 6), noise(H, W, 90, 7); y = np.linspace(-11.28, 11.28, H)[:, None]; x = np.linspace(-1.525, 1.525, W)[None]
base = np.ones((H, W, 3), np.float32) * [118, 164, 194]; base *= (1 + (g1 - .5) * .20 + (g2 - .5) * .12 + (g3 - .5) * .14)[..., None]; h2 = (g2 * .5 + g3 * .8).astype(np.float32)
roller = 1 + .025 * np.sin(x * 9 + g1 * 2); base *= roller[..., None]
cr = noise(H, W, 9, 8); cr2 = noise(H, W, 21, 9); crack = np.exp(-(np.abs(cr - .5) / .0045) ** 2) * (cr2 > .47) + .7 * np.exp(-(np.abs(cr2 - .52) / .006) ** 2) * (cr > .52); crack = cv2.GaussianBlur(crack.astype(np.float32), (0, 0), .8); base *= (1 - .33 * crack.clip(0, 1))[..., None]; h2 -= crack * .7
gr = ((noise(H, W, 60, 10) > .60) & (g1 > .40)).astype(np.float32); gr = cv2.GaussianBlur(gr, (3, 9), 0) * .42 * np.clip(1.25 - 1.0 * np.exp(-((np.abs(y) - 7) / 3.5) ** 2) * np.exp(-(x / .7) ** 2), 0, 1); base = base * (1 - gr[..., None]) + np.array([62, 122, 112]) * gr[..., None]
def marks(cx, cy, sx, sy, n, dark):
    global base, h2
    for _ in range(n):
        px, py = r.normal(cx, sx), r.normal(cy, sy); u, v = int((px + 1.525) / 3.05 * W), int((py + 11.28) / 22.56 * H); a = r.uniform(-25, 25); s = r.uniform(.5, 1)
        m = np.zeros((90, 60), np.float32); cv2.ellipse(m, (30, 45), (int(6 * s), int(17 * s)), a, 0, 360, 1, -1, cv2.LINE_AA); m = cv2.GaussianBlur(m, (0, 0), 2.2) * dark * r.uniform(.4, 1); y0, x0 = v - 45, u - 30
        if y0 < 0 or x0 < 0 or y0 + 90 > H or x0 + 60 > W: continue
        base[y0:y0 + 90, x0:x0 + 60] *= 1 - m[..., None] * np.array([.75, .62, .5]); h2[y0:y0 + 90, x0:x0 + 60] -= m * .8
for e in (-1, 1): marks(-.42 * e, 8.2 * e, .16, .5, 90, .36); marks(.42 * e, 8.2 * e, .16, .5, 60, .3); marks(-.3 * e, 6.9 * e, .15, .5, 45, .28); marks(-.25, 8.95 * e, .22, .18, 110, .34); marks(.1, 4 * e, .4, 1.4, 34, .15)
edge = np.clip((1.525 - np.abs(x)) / .16 + (g2 - .5) * 1.4, 0, 1) * np.clip((11.28 - np.abs(y)) / .3 + (g2 - .5) * 1.4, 0, 1); a = (edge * 255).astype(np.uint8)
cv2.imwrite(OUT + "/pitch.webp", np.dstack([base.clip(0, 255).astype(np.uint8), a]), [cv2.IMWRITE_WEBP_QUALITY, 80]); cv2.imwrite(OUT + "/pitch_n.webp", normal(cv2.GaussianBlur(h2, (0, 0), 1), 2.0)[..., ::-1], [cv2.IMWRITE_WEBP_QUALITY, 78])
# bat blade: original willow grain and stickers
B = np.ones((1024, 256, 3), np.float32) * [138, 186, 220]; gx = np.linspace(0, 1, 256)[None]; wob = noise(1024, 256, 2, 12); grain = .5 + .5 * np.sin((gx * 11 + wob * .5) * 2 * np.pi); B *= (1 - .10 * grain ** 6 - .06 * (noise(1024, 256, 30, 13) - .5))[..., None]
B = np.ascontiguousarray(B.clip(0, 255).astype(np.uint8))
def text(s, y, sc, c, th): (w, _), _ = cv2.getTextSize(s, cv2.FONT_HERSHEY_DUPLEX, sc, th); cv2.putText(B, s, (int(128 - w / 2), y), cv2.FONT_HERSHEY_DUPLEX, sc, c, th, cv2.LINE_AA)
cv2.fillPoly(B, [np.array([[0, 60], [256, 20], [256, 300], [0, 380]])], (92, 66, 8), cv2.LINE_AA); cv2.fillPoly(B, [np.array([[0, 380], [256, 300], [256, 330], [0, 410]])], (34, 110, 255), cv2.LINE_AA); text("SPL", 200, 2.6, (255, 255, 255), 5); text("STALLION", 252, 1.2, (220, 255, 120), 2)
for _ in range(26): cv2.ellipse(B, (int(r.normal(128, 42)), int(r.normal(770, 90))), (int(r.uniform(7, 13)),) * 2, 0, 0, 360, (150, 150, 215), -1, cv2.LINE_AA) if r.random() < .0 else cv2.ellipse(B, (int(r.normal(128, 42)), int(r.normal(770, 90))), (int(r.uniform(6, 12)), int(r.uniform(6, 12))), 0, 0, 360, (112, 158, 196), -1, cv2.LINE_AA)
cv2.imwrite(OUT + "/bat.webp", cv2.GaussianBlur(B, (0, 0), .7).clip(0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 84])
