"""Builds players.glb: rigged cricketers from the CC0 MakeHuman base mesh, with cloth-simulated kit.
Run:  python3 tools/build_players.py   (needs numpy, scipy, opencv and Blender's bpy module)"""
import json, struct, sys, os
import numpy as np, cv2, bpy
from mathutils.bvhtree import BVHTree
from mathutils import Vector
from scipy.spatial import cKDTree, ConvexHull
import human as h
OUT = os.path.join(os.path.dirname(__file__), "../games/spl-t20-cricket/assets")
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(7)
NB = 13380
raw = h.shape(); floor = raw[:NB, 1].min()
V = h.metres(raw, floor); J = h.joints(V); W = h.weights(); B = h.BONES; bi = B.index
dom = W.argmax(1)
QUADS = np.array([[c[0] for c in f] for f in h.FACES["body"]]); QUV = np.array([[c[1] for c in f] for f in h.FACES["body"]])

def normals(v, f):
    n = np.zeros_like(v)
    fn = np.cross(v[f[:, 2]] - v[f[:, 0]], v[f[:, -1]] - v[f[:, 1]]) if f.shape[1] == 4 else np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    for k in range(f.shape[1]): np.add.at(n, f[:, k], fn)
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)
BN = normals(V[:NB], QUADS)
class Mesh:
    """v, weights, faces (tri or quad), per-corner uv, per-vertex colour"""
    def __init__(s, v, w, f, uv=None, c=None): s.v, s.w, s.f, s.uv, s.c = np.asarray(v, float), np.asarray(w, float), np.asarray(f, int), uv, c
def sub(keep_faces):
    q = QUADS[keep_faces]; used = np.unique(q); m = -np.ones(NB, int); m[used] = np.arange(len(used))
    return V[used].copy(), W[used].copy(), m[q], used
def subdivide(v, w, f):
    e = np.sort(np.stack([f, np.roll(f, -1, 1)], 2).reshape(-1, 2), 1); u, inv = np.unique(e, axis=0, return_inverse=True)
    n = len(v); ev = v[u].mean(1); fv = v[f].mean(1); ei = inv.reshape(-1, 4) + n; ci = np.arange(len(f)) + n + len(u)
    nv = np.concatenate([v, ev, fv]); nw = np.concatenate([w, w[u].mean(1), w[f].mean(1)])
    return nv, nw, np.concatenate([np.stack([f[:, k], ei[:, k], ci, ei[:, k - 1]], 1) for k in range(4)])
def adjacency(n, f):
    from scipy.sparse import coo_matrix, diags
    a, b = f.ravel(), np.roll(f, -1, 1).ravel()
    A = coo_matrix((np.ones(2 * len(a)), (np.r_[a, b], np.r_[b, a])), (n, n)).tocsr(); A.data[:] = 1
    return diags(1 / np.asarray(A.sum(1)).ravel()) @ A
def boundary(f):
    e = np.sort(np.stack([f, np.roll(f, -1, 1)], 2).reshape(-1, 2), 1); u, c = np.unique(e, axis=0, return_counts=True)
    return np.unique(u[c == 1])
def obj(name, v, f):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(p) for p in v], [], [tuple(map(int, q)) for q in f]); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o
def sim(v, f, pin, frames=36, shrink=-.03, stiff=8):
    """Y-up cloth drape over the body"""
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.gravity = (0, -9.81, 0)
    body = obj("body", V[:NB], QUADS); m = body.modifiers.new("c", "COLLISION"); body.collision.thickness_outer = .004; body.collision.cloth_friction = 12
    o = obj("cloth", v, f); g = o.vertex_groups.new(name="pin")
    for i, x in enumerate(pin):
        if x > 0: g.add([i], float(x), "REPLACE")
    c = o.modifiers.new("cloth", "CLOTH"); q = c.settings
    q.quality = 10; q.mass = .18; q.tension_stiffness = q.compression_stiffness = 18; q.shear_stiffness = 8; q.bending_stiffness = stiff * .02; q.air_damping = 1.5
    q.vertex_group_mass = "pin"; q.shrink_min = shrink; c.collision_settings.distance_min = .004; c.collision_settings.collision_quality = 4
    c.point_cache.frame_end = frames
    for k in range(1, frames + 1): s.frame_set(k)
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); out = np.array([p.co[:] for p in e.vertices]); return out
def pushout(v, d):
    t = BVHTree.FromPolygons([Vector(p) for p in V[:NB]], [tuple(map(int, q)) for q in QUADS])
    for i, p in enumerate(v):
        c, n, _, dist = t.find_nearest(Vector(p))
        if c is not None:
            s = (Vector(p) - c).dot(n)
            if s < d: v[i] = np.array(c + n * d)
    return v
def even(v, f, axes):
    """Levels cut edges: smooths only the coordinate along each opening's axis"""
    e = np.sort(np.stack([f, np.roll(f, -1, 1)], 2).reshape(-1, 2), 1); u, c = np.unique(e, axis=0, return_counts=True); u = u[c == 1]; nb = {}
    for a, b in u: nb.setdefault(a, []).append(b); nb.setdefault(b, []).append(a)
    ids = np.array(list(nb)); at = {i: k for k, i in enumerate(ids)}; L = np.array([[at[nb[i][0]], at[nb[i][-1]]] for i in ids]); ax = axes(v[ids]); t = (v[ids] * ax).sum(1); t0 = t.copy()
    for _ in range(60): t = .5 * t + .5 * t[L].mean(1)
    v[ids] += ax * (t - t0)[:, None]; return v
def garment(faces, offset, pinfn, axes, smooth=6, **k):
    v, w, f, used = sub(faces); v = even(v, f, axes); n = normals(v, f); v = v + n * offset(v)[:, None]
    A = adjacency(len(v), f); bd = boundary(f); keep = np.ones(len(v), bool); keep[bd] = False
    for _ in range(smooth): v[keep] = .4 * v[keep] + .6 * (A @ v)[keep]
    v, w, f = subdivide(v, w, f); A = adjacency(len(v), f)
    v = pushout(v, .008); out = sim(v, f, pinfn(v, w), **k)
    if not np.isfinite(out).all() or np.abs(out).max() > 3: print("cloth failed; using rest shape"); out = v
    out = pushout(out, .006); out = .6 * out + .4 * (A @ out); return out, w, f
def shirt_axes(p):
    a = np.tile([0., 1, 0], (len(p), 1))
    for x, s in (("l", -1), ("r", 1)):
        d = J["lowerarm_" + x][0] - J["upperarm_" + x][0]; a[(p[:, 0] * s > .24) & (p[:, 1] < 1.45) & (p[:, 1] > 1.1)] = d / np.linalg.norm(d)
    n = p[:, 1] > 1.47; t = np.array([0, 1, -.42]); a[n] = t / np.linalg.norm(t); return a
def limbw(side): s = "_l" if side == 0 else "_r"; return s
Fc = V[QUADS].mean(1); Fw = W[QUADS].mean(1)
def frac(p, a, b): d = b - a; return (p - a) @ d / (d @ d)
arm = np.zeros(len(QUADS), int) - 1; armt = np.zeros(len(QUADS))
for s, x in enumerate("lr"):
    inarm = Fw[:, [bi(n + "_" + x) for n in ("upperarm", "lowerarm", "hand", "index_01", "index_02", "index_03", "middle_01", "middle_02", "middle_03", "ring_01", "ring_02", "ring_03", "pinky_01", "pinky_02", "pinky_03", "thumb_01", "thumb_02", "thumb_03")]].sum(1) > .5
    a, b = J["upperarm_" + x][0], J["lowerarm_" + x][0]; t = frac(Fc, a, b); arm[inarm] = s; armt[inarm] = t[inarm]
forearm = np.isin(dom[QUADS[:, 0]], [bi(b) for b in B if any(k in b for k in ("lowerarm", "hand", "index", "middle", "ring", "pinky", "thumb"))])
collar = 1.553 + .42 * (Fc[:, 2] + .02)      # higher at the nape
isneck = Fc[:, 1] > collar
torso = (arm < 0) & ~isneck & (Fc[:, 1] > .93) & (np.abs(Fc[:, 0]) < .3)
sleeve = (arm >= 0) & (armt < .74) & ~forearm
print("cloth: shirt")
sv, sw, sf = garment(torso | sleeve, lambda v: .016 + .026 * np.clip((1.3 - v[:, 1]) / .3, 0, 1) + .012 * (np.abs(v[:, 0]) > .22), lambda v, w: np.clip((v[:, 1] - 1.5) * 30, 0, 1) * (np.abs(v[:, 0]) < .13), shirt_axes, frames=34)
legs = (arm < 0) & (Fc[:, 1] < 1.06) & (Fc[:, 1] > .058)
print("cloth: trousers")
tv, tw, tf = garment(legs, lambda v: .010 + .020 * np.clip((.98 - v[:, 1]) / .5, 0, 1) + .020 * np.clip((.2 - v[:, 1]) / .15, 0, 1), lambda v, w: np.clip((v[:, 1] - .98) * 20, 0, 1), lambda p: np.tile([0., 1, 0], (len(p), 1)), frames=30)

# ---- UVs. Front and back panels, then two sleeves, on one square
def shirt_uv(v, f):
    uv = np.zeros((len(f), 4, 2)); n = normals(v, f)
    cz = v[f].mean(1); fw = sw[f].mean(1)
    for x, s in (("l", 0), ("r", 1)):
        a, b = J["upperarm_" + x][0], J["lowerarm_" + x][0]; d = (b - a) / np.linalg.norm(b - a); up = np.cross(d, [0, 0, 1]); up /= np.linalg.norm(up); up *= np.sign(up[1]); sd = np.cross(d, up)
        t = (cz - a) @ d; m = (fw[:, bi("upperarm_" + x)] > .5) & (t > .02); q = v[f[m]] - a
        ang = np.arctan2(q @ sd, q @ up); ref = np.arctan2((cz[m] - a) @ sd, (cz[m] - a) @ up)[:, None]; ang = ref + (ang - ref + np.pi) % (2 * np.pi) - np.pi
        uv[m] = np.stack([s * .5 + .25 + ang / (2 * np.pi) * .48, .275 - np.clip((q @ d) / .3, -.05, 1) * .26], 2); done = m if s == 0 else done | m
    fn = np.cross(v[f[:, 2]] - v[f[:, 0]], v[f[:, 3]] - v[f[:, 1]]); back = fn[:, 2] > 0
    rest = ~done; q = v[f]
    X = np.where(back[:, None], .75 + q[:, :, 0] * .74, .25 - q[:, :, 0] * .74); Y = .3 + (q[:, :, 1] - .84) * .98
    uv[rest] = np.stack([X, Y], 2)[rest]; return np.clip(uv, .002, .998)
def leg_uv(v, f):
    c = v[f].mean(1); s = (c[:, 0] > 0).astype(int); q = v[f]; ax = np.where(s, 1, -1)[:, None] * (.115 + .1 * np.clip((.98 - q[:, :, 1]) / .9, 0, 1)); ac = np.where(s, 1, -1) * (.115 + .1 * np.clip((.98 - c[:, 1]) / .9, 0, 1))
    ang = np.arctan2((q[:, :, 0] - ax) * np.where(s, 1, -1)[:, None], -(q[:, :, 2] + .005)); ref = np.arctan2((c[:, 0] - ac) * np.where(s, 1, -1), -(c[:, 2] + .005))[:, None]
    ang = ref + (ang - ref + np.pi) % (2 * np.pi) - np.pi
    return np.stack([s[:, None] * .5 + .25 + ang / (2 * np.pi) * .5, q[:, :, 1] / 1.1], 2)
def ao(v, f, extra=()):
    """Cavity shading baked to vertices"""
    P = [Vector(p) for p in v]; t = BVHTree.FromPolygons(P, [tuple(map(int, q)) for q in f]); n = normals(v, f); g = np.random.default_rng(1).normal(size=(40, 3)); g /= np.linalg.norm(g, axis=1, keepdims=True); o = np.zeros(len(v))
    for i, p in enumerate(P):
        nn = Vector(n[i]); hit = tot = 0
        for d in g:
            d = Vector(d); k = d.dot(nn)
            if k < 0: d, k = -d, -k
            tot += k; r = t.ray_cast(p + nn * .0015, d, .16)
            if r[0] is not None: hit += k * (1 - r[3] / .16)
        o[i] = 1 - hit / tot
    A = adjacency(len(v), f); return .5 * o + .5 * (A @ o)
parts = {}; mats = {}
def grey(a): return np.repeat(a[:, None], 3, 1)
parts["shirt"] = (Mesh(sv, sw, sf, shirt_uv(sv, sf), grey(np.clip(.35 + .65 * ao(sv, sf) ** 1.2, 0, 1))), "shirt")
parts["trousers"] = (Mesh(tv, tw, tf, leg_uv(tv, tf), grey(np.clip(.35 + .65 * ao(tv, tf) ** 1.2, 0, 1))), "trousers")
av, aw, af, au = sub((arm >= 0) & (armt > .5)); aa = ao(av, af)
nails = np.isin(au, h.group("fingernails")) if "fingernails" in h.GROUPS else np.zeros(len(au), bool)
ac = np.ones((len(av), 3)) * np.clip(.55 + .45 * aa, 0, 1)[:, None]
knuck = sum(aw[:, bi(b)] for b in B if "_01_" in b or "_02_" in b); ac *= 1 - knuck[:, None] * np.array([.02, .07, .09])
parts["arms"] = (Mesh(av, aw, af, np.zeros((len(af), 4, 2)), ac), "arms")

# ---- primitive helpers for equipment
def one(b): w = np.zeros(len(B)); w[bi(b)] = 1; return w
def tube(path, r, n=7, closed=False):
    path = np.asarray(path, float); m = len(path); T = np.gradient(path, axis=0) if not closed else np.roll(path, -1, 0) - np.roll(path, 1, 0); T /= np.linalg.norm(T, axis=1, keepdims=True)
    ref = np.array([0, 1, .13]); U = np.cross(T, ref); U /= np.linalg.norm(U, axis=1, keepdims=True); N = np.cross(U, T); a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    r = np.broadcast_to(np.asarray(r, float), (m,)); v = (path[:, None] + r[:, None, None] * (np.cos(a)[None, :, None] * U[:, None] + np.sin(a)[None, :, None] * N[:, None])).reshape(-1, 3)
    f = [[i * n + j, i * n + (j + 1) % n, ((i + 1) % m) * n + (j + 1) % n, ((i + 1) % m) * n + j] for i in range(m if closed else m - 1) for j in range(n)]
    f = np.array(f)[:, ::-1]
    if not closed:
        k = len(v); v = np.r_[v, path[[0, -1]]]; f = np.r_[f, [[k, (j + 1) % n, j, j] for j in range(n)], [[k + 1, (m - 1) * n + j, (m - 1) * n + (j + 1) % n, (m - 1) * n + (j + 1) % n] for j in range(n)]] if 0 else np.r_[f, [[k, j, (j + 1) % n, k] for j in range(n)], [[k + 1, (m - 1) * n + (j + 1) % n, (m - 1) * n + j, k + 1] for j in range(n)]]
    return v, f
def grid(P):
    """P: (rows, cols, 3) sheet"""
    r, c, _ = P.shape; i = np.arange(r * c).reshape(r, c)
    return P.reshape(-1, 3), np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], 2).reshape(-1, 4)
def sphere(c, r, nu=14, nv=9):
    a = np.linspace(0, 2 * np.pi, nu + 1); b = np.linspace(-np.pi / 2, np.pi / 2, nv); p = np.stack([np.cos(b)[:, None] * np.cos(a)[None], np.repeat(np.sin(b)[:, None], nu + 1, 1), np.cos(b)[:, None] * np.sin(a)[None]], 2)
    v, f = grid(p * r + c); return v, f
def outward(v, f):
    c = v.mean(0); fn = np.cross(v[f[:, 2]] - v[f[:, 0]], v[f[:, 3]] - v[f[:, 1]]); return f if ((v[f].mean(1) - c) * fn).sum() > 0 else f[:, ::-1]
def join(items):
    vs, ws, fs, cs, k = [], [], [], [], 0
    for v, f, w, c in items:
        v = np.asarray(v, float); w = np.broadcast_to(w, (len(v), len(B))); c = np.broadcast_to(np.asarray(c, float), (len(v), 3)); vs.append(v); ws.append(w); cs.append(c); fs.append(np.asarray(f) + k); k += len(v)
    f = np.concatenate(fs); return Mesh(np.concatenate(vs), np.concatenate(ws), f, np.zeros((len(f), 4, 2)), np.concatenate(cs))
def neckring(y0, lean, grow):
    a = np.linspace(0, 2 * np.pi, 49); c = np.array([0, 0, -.012]); P = []; nk = V[:NB][(np.abs(V[:NB, 0]) < .13) & (V[:NB, 1] > 1.49) & (V[:NB, 1] < 1.63) & (arm_v < 0)]
    for t in a:
        d = np.array([np.sin(t), 0, -np.cos(t)]); y = y0 - lean * np.cos(t); k = nk[np.abs(nk[:, 1] - y) < .016] - c; k[:, 1] = 0; rad = np.linalg.norm(k, axis=1); k = rad[(k @ d) / (rad + 1e-9) > .96]; P.append([y, k.max() if len(k) else .07])
    P = np.array(P); 
    for _ in range(6): P[:-1, 1] = (np.roll(P[:-1, 1], 1) + P[:-1, 1] * 2 + np.roll(P[:-1, 1], -1)) / 4
    P[-1] = P[0]; return np.stack([np.sin(a) * (P[:, 1] + grow), P[:, 0], c[2] - np.cos(a) * (P[:, 1] + grow)], 1)
arm_v = np.zeros(NB) - 1; arm_v[np.unique(QUADS[arm >= 0])] = 0
RR = np.array([neckring(1.545, .042, .012), neckring(1.560, .040, .009), neckring(1.578, .036, .008), neckring(1.584, .035, .010), neckring(1.576, .040, .017), neckring(1.558, .048, .023), neckring(1.546, .052, .026)]); cv_, cf_ = grid(RR); fn = np.cross(cv_[cf_[:, 2]] - cv_[cf_[:, 0]], cv_[cf_[:, 3]] - cv_[cf_[:, 1]]); outer = cv_[cf_].mean(1)[:, [0, 2]] - [0, -.012]; rows = np.repeat(np.arange(6), 48)
if ((fn[:, [0, 2]] * outer).sum(1)[rows == 5]).sum() < 0: cf_ = cf_[:, ::-1]
parts["collar"] = (join([(cv_, cf_, .75 * one("spine_03") + .25 * one("neck_01"), np.repeat(np.array([.45, .5, .6, 1, 1, 1, .95])[:, None], 49, 0).ravel()[:, None] * np.ones(3))]), "tint")
# ---- shoes: smoothed hull of the bare foot on a moulded sole
def shoe(x, s):
    m = (W[:NB, bi("foot_" + x)] + W[:NB, bi("ball_" + x)] > .4) & (V[:NB, 1] < .125); p = V[:NB][m]; c = np.array([p[:, 0].mean(), 0, 0]); items = []
    zs = np.linspace(p[:, 2].min() - .018, p[:, 2].max() + .012, 26); rings = []; sole = []; bone = []
    for z in zs:
        k = p[np.abs(p[:, 2] - z) < .022]
        if len(k) < 4: k = p[np.argsort(np.abs(p[:, 2] - z))[:30]]
        t = (z - zs[0]) / (zs[-1] - zs[0]); taper = np.sqrt(np.clip(1 - np.clip((.13 - t) / .13, 0, 1) ** 2, .0, 1)) * np.sqrt(np.clip(1 - np.clip((t - .9) / .1, 0, 1) ** 2 * .75, 0, 1))
        x0, x1 = k[:, 0].min() - .007, k[:, 0].max() + .007; top = min(k[:, 1].max() + .01, .118) if t < .55 else .088; mid = (x0 + x1) / 2; wd = (x1 - x0) / 2 * max(taper, .12); ht = max(.03, top * (.55 + .45 * taper))
        a = np.linspace(0, np.pi, 13); rings.append(np.stack([mid + wd * np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .75, .022 + (ht - .022) * np.sin(a) ** .8, np.full(13, z)], 1))
        sole.append((mid, wd + .004, z)); bone.append(t)
    P = np.array([np.tile(rings[0].mean(0) * [1, .8, 1], (13, 1))] + rings + [np.tile(rings[-1].mean(0) * [1, .8, 1], (13, 1))]); v, f = grid(P); f = outward(v, f); t = np.repeat([0] + bone + [1], 13); wt = np.zeros((len(v), len(B))); k = np.clip((.42 - t) / .16, 0, 1); wt[:, bi("ball_" + x)] = k; wt[:, bi("foot_" + x)] = 1 - k
    col = np.ones((len(v), 3)) * [.93, .94, .95]; yy = v[:, 1]; stripe = (np.abs((t * 9 + yy * 22) % 1.6 - .8) < .17) & (t > .38) & (t < .75) & (yy < .085) & (yy > .03); col[stripe] = [.05, .10, .2]; col[(t < .16) & (yy < .06)] = [.8, .82, .84]; items.append((v, f, wt, col))
    Q = np.array([[[m0 + w0 * c0, y, z] for c0, y in ((1.02, .026), (1.06, .012), (1.0, .0), (-1.0, .0), (-1.06, .012), (-1.02, .026))] for m0, w0, z in [(sole[0][0], .001, sole[0][2])] + sole + [(sole[-1][0], .001, sole[-1][2])]]); v2, f2 = grid(Q); t2 = np.repeat([0] + bone + [1], 6); w2 = np.zeros((len(v2), len(B))); k = np.clip((.42 - t2) / .16, 0, 1); w2[:, bi("ball_" + x)] = k; w2[:, bi("foot_" + x)] = 1 - k
    items.append((v2, outward(v2, f2), w2, [.85, .3, .12])); return items
parts["shoes"] = (join(shoe("l", 0) + shoe("r", 1)), "gear")
# ---- pads
WHITE, NAVY, GREY = np.array([.88, .89, .9]), np.array([.035, .06, .13]), np.array([.5, .54, .58])
def pad(x, s):
    k, a = J["calf_" + x]; items = []; d = (a - k); rows = 40; cols = 57; P = np.zeros((rows, cols, 3)); C = np.zeros((rows, cols, 3)); th = np.linspace(-1.78, 1.78, cols)
    for i, t in enumerate(np.linspace(-.33, 1.0, rows)):
        c = k + d * t; r0 = np.interp(t, [-.42, -.2, 0, .3, .7, 1], [.088, .090, .083, .077, .062, .058]); knee = .013 * np.exp(-((t + .02) / .1) ** 2) + .010 * np.exp(-((t - .15) / .05) ** 2) + .010 * np.exp(-((t + .19) / .05) ** 2)
        rib = .0075 * np.abs(np.cos(th * 3.9)) ** .55 * (1 if t > .2 or t < -.22 else .25); instep = .03 * np.clip((t - .9) / .1, 0, 1) * np.cos(th).clip(0)
        r = r0 + .016 + rib + knee * np.cos(th * .8).clip(0) + instep; edge = np.clip((np.abs(th) - 1.6) / .18, 0, 1); r = r - .014 * edge
        top = 1 - .5 * np.clip((-.26 - t) / .07, 0, 1) ** 2 * (np.abs(th) / 1.78) ** 2; P[i] = c + np.stack([np.sin(th * top) * r * 1.0, np.zeros(cols), -np.cos(th * top) * r * 1.08], 1)
        groove = .55 + .45 * np.abs(np.cos(th * 3.9)) ** .35 if (t > .2 or t < -.22) else np.ones(cols); C[i] = WHITE * np.asarray(groove)[:, None]
    P[0] = P[1] - (P[1] - (k + d * -.33)) * .15; P[-1] = P[-2] * .9 + (a) * .1
    v, f = grid(P); f = f if ((v[f].mean(1) - (k + a) / 2) * np.cross(v[f[:, 2]] - v[f[:, 0]], v[f[:, 3]] - v[f[:, 1]])).sum() > 0 else f[:, ::-1]; w = one("calf_" + x); items.append((v, f, w, C.reshape(-1, 3)))
    inner = v - np.repeat((k + d * np.linspace(-.33, 1, rows)[:, None])[:, None], cols, 1).reshape(-1, 3); items.append((v - inner * .1, f[:, ::-1], w, NAVY * 1.6))
    for t in (-.1, .3, .72):
        c = k + d * t; a2 = np.linspace(1.3, 2 * np.pi - 1.3, 16); r = np.interp(t, [-.1, .3, .72], [.097, .094, .074]); path = c + np.stack([np.sin(a2) * r, np.zeros(16), -np.cos(a2) * r * 1.03], 1)
        q = np.stack([path + [0, .017, 0], path - [0, .017, 0]], 0); v, f = grid(q); fn = np.cross(v[f[:, 2]] - v[f[:, 0]], v[f[:, 3]] - v[f[:, 1]]); f = f if ((v[f].mean(1) - c) * fn).sum() > 0 else f[:, ::-1]; items.append((v, f, w, NAVY))
    return items
parts["pads"] = (join(pad("l", 0) + pad("r", 1)), "gear")
# ---- gloves
def glove(x, keeper=False):
    items = []; m = np.isin(QUADS, np.where(np.isin(dom[:NB], [bi(b) for b in B if b.endswith("_" + x) and any(k in b for k in ("hand", "index", "middle", "ring", "pinky", "thumb"))]))[0]).all(1); v, w, f, _ = sub(m); n = normals(v, f); A = adjacency(len(v), f)
    g = v + n * (.013 if keeper else .0065); 
    for _ in range(3): g = .5 * g + .5 * (A @ g)
    items.append((g, f, w, [.10, .55, .5] if keeper else WHITE * .93)); hand, mid = J["hand_" + x][0], J["middle_01_" + x][0]; ax = (mid - hand) / np.linalg.norm(mid - hand); ix, pk = J["index_01_" + x][0], J["pinky_01_" + x][0]; side = (pk - ix) - ((pk - ix) @ ax) * ax; side /= np.linalg.norm(side); nrm = np.cross(ax, side)
    # The back of the hand faces away from the thumb-side palm; pick the direction by the curl of the fingers
    tip = J["middle_03_" + x][1]; bend = (tip - mid) - ((tip - mid) @ ax) * ax; nrm *= -np.sign(nrm @ bend) or 1
    if not keeper:
        for fi in ("index", "middle", "ring", "pinky", "thumb"):
            for j in (1, 2, 3):
                b = f"{fi}_0{j}_{x}"; a0, a1 = J[b]
                if j == 3: a1 = a0 + (a0 - J[f"{fi}_02_{x}"][0]) * .8
                d = a1 - a0; l = np.linalg.norm(d); d /= l; nn = nrm - (nrm @ d) * d; nn /= np.linalg.norm(nn); u = np.cross(d, nn); q, qf = sphere(np.zeros(3), 1, 10, 7); q = np.sign(q) * np.abs(q) ** .62
                c = (a0 + a1) / 2 + nn * .0125; items.append((c + q[:, :1] * u * .0105 + q[:, 1:2] * d * l * .47 + q[:, 2:] * nn * .0085, outward(q, qf) if np.dot(np.cross(u, d), nn) > 0 else outward(q, qf)[:, ::-1], one(b), WHITE))
        for r in range(3):
            q, qf = sphere(np.zeros(3), 1, 12, 7); q = np.sign(q) * np.abs(q) ** .6; c = hand + ax * (.028 + r * .023) + nrm * .019; items.append((c + q[:, :1] * side * .036 + q[:, 1:2] * ax * .0105 + q[:, 2:] * nrm * .009, outward(q, qf) if np.dot(np.cross(side, ax), nrm) > 0 else outward(q, qf)[:, ::-1], one("hand_" + x), WHITE if r != 1 else [.06, .42, .4]))
    fore = (hand - J["lowerarm_" + x][0]); fore /= np.linalg.norm(fore); u = np.cross(fore, [0, 1, 0]); u /= np.linalg.norm(u); o = np.cross(u, fore); a = np.linspace(0, 2 * np.pi, 19); L = np.linspace(-.075, .012, 6); rr = np.interp(L, [-.075, -.05, .012], [.046, .043, .036])
    P = np.array([hand + fore * l + r * (np.cos(a)[:, None] * u + np.sin(a)[:, None] * o * .85) for l, r in zip(L, rr)]); q, qf = grid(P); cw = np.repeat(np.array([NAVY, NAVY, [.06, .42, .4], WHITE * .9, WHITE * .9, WHITE * .9]), 19, 0); items.append((q, outward(q, qf), .55 * one("lowerarm_" + x) + .45 * one("hand_" + x), cw)); return items
parts["gloves"] = (join(glove("l") + glove("r")), "gear"); parts["keepergloves"] = (join(glove("l", 1) + glove("r", 1)), "gear")
def mix(seed, race, muscle, det): r = np.random.default_rng(seed); return dict(race=race, muscle=muscle, det=det, seed=seed)
LOOKS = [  # skin tone (sRGB), beard 0..1, hair colour, eye colour
 dict(race=(.12, .16, .72), det={"eyes/l-eye-height2-incr": .45, "eyes/l-eye-scale-incr": .3, "eyes/l-eye-epicanthus-out": 0.8, "nose/nose-scale-depth-incr": 0.7, "eyebrows/eyebrows-trans-forward": 0.6, "nose/nose-hump-incr": .5, "chin/chin-width-incr": .45, "chin/chin-prominent-incr": .3, "head/head-rectangular": .35, "cheek/l-cheek-bones-incr": .5, "eyebrows/eyebrows-trans-down": .6, "mouth/mouth-lowerlip-volume-incr": .4}, tone=(166, 112, 80), beard=.95, hair=(22, 16, 14), eye=(62, 36, 20)),
 dict(race=(.05, .05, .90), det={"eyes/l-eye-height2-incr": .45, "eyes/l-eye-scale-incr": .3, "eyes/l-eye-epicanthus-out": 0.9, "nose/nose-scale-depth-incr": 0.6, "eyebrows/eyebrows-trans-forward": 0.8, "nose/nose-point-up": .3, "chin/chin-jaw-drop-incr": .3, "head/head-oval": .5, "cheek/l-cheek-inner-decr": .4, "mouth/mouth-upperlip-volume-decr": .4}, tone=(222, 172, 146), beard=.28, hair=(92, 60, 36), eye=(70, 105, 130)),
 dict(race=(.90, .05, .05), det={"eyes/l-eye-height2-incr": .45, "eyes/l-eye-scale-incr": .3, "eyes/l-eye-epicanthus-out": 0.5, "nose/nose-scale-depth-incr": 0.1, "eyebrows/eyebrows-trans-forward": 0.3, "head/head-oval": .3, "chin/chin-width-incr": .3, "cheek/l-cheek-bones-incr": .4, "nose/nose-nostrils-width-incr": .2}, tone=(96, 62, 46), beard=.45, hair=(16, 13, 12), eye=(44, 26, 16)),
 dict(race=(.25, .25, .50), det={"eyes/l-eye-height2-incr": .45, "eyes/l-eye-scale-incr": .3, "eyes/l-eye-epicanthus-out": 0.5, "nose/nose-scale-depth-incr": 0.4, "eyebrows/eyebrows-trans-forward": 0.3, "head/head-round": .4, "nose/nose-hump-decr": .3, "cheek/l-cheek-volume-incr": .3, "mouth/mouth-scale-horiz-incr": .3}, tone=(142, 92, 64), beard=.0, hair=(20, 15, 13), eye=(50, 30, 18)),
 dict(race=(.20, .10, .70), det={"eyes/l-eye-height2-incr": .45, "eyes/l-eye-scale-incr": .3, "eyes/l-eye-epicanthus-out": 0.8, "nose/nose-scale-depth-incr": 0.8, "eyebrows/eyebrows-trans-forward": 0.5, "head/head-invertedtriangular": .4, "nose/nose-hump-incr": .8, "chin/chin-triangle": .3, "forehead/forehead-scale-vert-incr": .3, "eyebrows/eyebrows-angle-down": .4}, tone=(186, 132, 98), beard=.6, hair=(30, 21, 17), eye=(74, 50, 26)),
 dict(race=(.1, .7, .2), det={"eyes/l-eye-height2-incr": .45, "eyes/l-eye-scale-incr": .3, "eyes/l-eye-epicanthus-out": 0, "nose/nose-scale-depth-incr": 0.1, "eyebrows/eyebrows-trans-forward": 0.1, "head/head-square": .2, "chin/chin-width-incr": .3}, tone=(204, 156, 120), beard=.08, hair=(18, 15, 15), eye=(48, 30, 20)),
]
# ---- headwear, sized from the skull
hd = np.array([i for i in range(NB) if W[i, bi("head")] > .6]); H = V[hd]; crown = H[:, 1].max(); skull = H[(H[:, 1] > crown - .1)]; sc = np.array([0, crown - .105, (skull[:, 2].min() + skull[:, 2].max()) / 2]); sr = np.array([np.abs(skull[:, 0]).max(), .105, (skull[:, 2].max() - skull[:, 2].min()) / 2]); print("skull", sc, sr)
def dome(rx, ry, rz, low, c=sc, nu=48, nv=16, cut=None):
    a = np.linspace(0, 2 * np.pi, nu + 1); P = []
    for t in np.linspace(0, 1, nv):
        el = np.pi / 2 * (1 - t) + 0 * t; lowa = low(a) if callable(low) else np.full(nu + 1, low); e2 = np.pi / 2 + (lowa - np.pi / 2) * t
        P.append(np.stack([c[0] + rx * np.cos(e2) * np.sin(a), c[1] + ry * np.sin(e2), c[2] - rz * np.cos(e2) * np.cos(a)], 1))
    v, f = grid(np.array(P)); return v, outward(v, f), a
HW = one("head"); T = np.array([1., 1, 1])
allhead = np.concatenate([h.metres(h.shape(l["race"], .45, l["det"]), floor)[hd] - (h.joints(h.metres(h.shape(l["race"], .45, l["det"]), floor))["head"][0] - J["head"][0]) for l in LOOKS]); allhead = allhead[allhead[:, 1] > sc[1] - .03]
def fit(v, gap):
    d = v - sc; r = np.linalg.norm(d, axis=1); d /= r[:, None]; k = allhead - sc; kr = np.linalg.norm(k, axis=1); kd = k / kr[:, None]; need = np.array([(kr[(kd @ x) > .985] if ((kd @ x) > .985).any() else np.zeros(1)).max() for x in d]); return sc + d * np.maximum(r, need + gap)[:, None]
v, f, a = dome(sr[0] + .012, sr[1] + .018, sr[2] + .012, lambda a: -.10 - .10 * (1 - np.cos(a)) / 2); v = fit(v, .010); q = v.reshape(16, 49, 3)
for _ in range(4): q[1:-1, 1:-1] = (q[:-2, 1:-1] + q[2:, 1:-1] + q[1:-1, :-2] + q[1:-1, 2:]) / 4; m_ = (q[1:-1, 0] + q[1:-1, -1]) / 2; q[1:-1, 0] = q[1:-1, -1] = m_
cap = [(v, f, HW, T)]
seam = [sc + np.array([(sr[0] + .013) * np.cos(e) * np.sin(t), (sr[1] + .019) * np.sin(e), -(sr[2] + .013) * np.cos(e) * np.cos(t)]) for t in [0] for e in np.linspace(-.05, np.pi / 2, 14)]
def brim(front, width, drop, depth, y, curve, thick, col):
    s = np.linspace(-1.12, 1.12, 25); P = []
    for t in np.linspace(0, 1, 7):
        r = np.stack([(sr[0] + .020) * np.sin(s) * (1 + .02 * t), np.full(25, y) - drop * t - curve * np.sin(s) ** 2 * (.5 + .5 * t), -(sr[2] + .020) * np.cos(s) - t * depth * np.cos(s * 1.15).clip(0) ** .6], 1); P.append(sc * [0, 1, 1] + r)
    v, f = grid(np.array(P)); fn = np.cross(v[f[:, 2]] - v[f[:, 0]], v[f[:, 3]] - v[f[:, 1]]); f = f if fn[:, 1].sum() > 0 else f[:, ::-1]; return [(v, f, HW, col), (v - [0, thick, 0], f[:, ::-1], HW, np.array(col) * .55)]
cap += brim(0, 0, .018, .072, -.008, .022, .004, T); q, qf = sphere(sc + [0, sr[1] + .024, 0], .007, 10, 6); cap.append((q, outward(q, qf), HW, T)); parts["cap"] = (join(cap), "tint")
R = sr + [.026, .033, .028]
def hlow(a): c = np.cos(a); return np.where(c > .35, .06, -.42 + .25 * np.clip((c + .2) / .55, 0, 1) * 1.6)
v, f, a = dome(R[0], R[1], R[2], hlow, nv=20); y = (v[:, 1] - sc[1]) / R[1]; col = np.ones((len(v), 3)); col[np.abs(v[:, 0]) < .012] = 1.0
helm = [(v, f, HW, col)]; v2 = sc + (v - sc) * .955; helm.append((v2, f[:, ::-1], HW, [.25, .25, .25]))
helm += [(p[0] * 1.0, p[1], p[2], p[3]) for p in brim(0, 0, .012, .058, .012, .006, .006, T)]
for i, (v, f, w, c) in enumerate(helm[2:4]): helm[2 + i] = (sc + (v - sc) * [1.08, 1, 1.08], f, w, c)
for s in (-1, 1): q, qf = sphere(np.zeros(3), 1, 12, 8); q = q * [.012, .046, .034] + sc + [s * (sr[0] + .012), -.075, .0]; helm.append((q, outward(q, qf), HW, [.8, .8, .8]))
parts["helmet"] = (join(helm), "tint"); grille = []; e = np.linspace(-1.36, 1.36, 27)
for yb, rx, rz in ((-.030, .082, .152), (-.062, .080, .160), (-.092, .076, .161), (-.122, .068, .156), (-.147, .054, .145)):
    k = np.stack([(sr[0] + rx - .06) * np.sin(e), np.full(27, yb) + .012 * (1 - np.cos(e)), -rz * np.cos(e) + .0], 1) + sc; grille.append((*tube(k, .0024), HW, [.62, .65, .68]))
for s in (-1, 1):
    for xo in (.022, .070): grille.append((*tube(sc + np.array([[s * xo, .01, -(.152 if xo < .05 else .118)], [s * xo, -.06, -(.158 if xo < .05 else .126)], [s * xo * .95, -.12, -(.152 if xo < .05 else .116)], [s * xo * .8, -.149, -(.140 if xo < .05 else .104)]]), .0024), HW, [.62, .65, .68]))
    grille.append((*tube(sc + np.array([[s * (sr[0] + .02), -.03, .0], [s * (sr[0] + .008), -.1, -.02], [s * .045, -.158, -.055], [0, -.168, -.06]]), .0045), HW, NAVY))
parts["grille"] = (join(grille), "gear")
# ---- faces
neckface = (Fc[:, 1] > 1.505) & (arm < 0) & (np.abs(Fc[:, 0]) < .17)
HF = np.where(neckface)[0]; TS = 1024
uvh = h.VT[QUV[HF]]; lo, hi = uvh.min((0, 1)), uvh.max((0, 1)); print("head uv", lo, hi)
tris = np.concatenate([QUADS[HF][:, [0, 1, 2]], QUADS[HF][:, [0, 2, 3]]]); 
def vmask(paths, scale):
    d = sum(np.linalg.norm(h.target(p)[:NB], axis=1) for p in paths); return np.clip(d / (d.max() * scale), 0, 1)
LIP = vmask(["mouth/mouth-upperlip-volume-incr", "mouth/mouth-lowerlip-volume-incr"], .5)
hn = np.unique(QUADS[HF]); remap = -np.ones(NB, int); remap[hn] = np.arange(len(hn))
def fbm(p, f, o=4, s=0):
    """cheap 3D value noise"""
    out = np.zeros(p.shape[:-1]); amp = 1; tot = 0
    for k in range(o):
        q = p * f * 2 ** k + s * 17.3; i = np.floor(q); u = q - i; u = u * u * (3 - 2 * u)
        def hsh(a, b, c): x = np.sin((i[..., 0] + a) * 127.1 + (i[..., 1] + b) * 311.7 + (i[..., 2] + c) * 74.7) * 43758.5453; return x - np.floor(x)
        r = 0
        for a in (0, 1):
            for b in (0, 1):
                for c in (0, 1): r = r + hsh(a, b, c) * (u[..., 0] if a else 1 - u[..., 0]) * (u[..., 1] if b else 1 - u[..., 1]) * (u[..., 2] if c else 1 - u[..., 2])
        out += amp * r; tot += amp; amp *= .5
    return out / tot
def sm(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def raster(vals, uvc):
    """vals: per-corner attributes (tri,3,k); uvc: (tri,3,2) pixels"""
    k = vals.shape[2]; img = np.zeros((TS, TS, k), np.float32); m = np.zeros((TS, TS), bool)
    for t in range(len(uvc)):
        a, b, c = uvc[t]; x0, y0 = np.floor(uvc[t].min(0)).astype(int).clip(0, TS - 1); x1, y1 = np.ceil(uvc[t].max(0)).astype(int).clip(0, TS - 1); X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-9: continue
        u = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / d; w = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / d; q = (u >= -.02) & (w >= -.02) & (u + w <= 1.02)
        img[Y[q], X[q]] = (1 - u[q] - w[q])[:, None] * vals[t, 0] + u[q][:, None] * vals[t, 1] + w[q][:, None] * vals[t, 2]; m[Y[q], X[q]] = 1
    return img, m
EYE = 140  # px square kept for the eyeball
uvn = (uvh - lo) / (hi - lo); 
corners = np.concatenate([uvn[:, [0, 1, 2]], uvn[:, [0, 2, 3]]])
def face(ix, L):
    r2 = h.metres(h.shape(L["race"], .45, L["det"]), floor); d = r2 - V; neckblend = sm(1.52, 1.60, V[:, 1]); shift = d[hd].mean(0) * 0
    ref = h.joints(r2)["head"][0] - J["head"][0]; vv = V + (d - ref) * neckblend[:, None]; hv = vv[hn].copy(); f = remap[QUADS[HF]]; n = normals(hv, f); occ = ao(hv, f)
    ey = [vv[h.group(f"helper-{s}-eye")] for s in "lr"]; ec = [(e.min(0) + e.max(0)) / 2 for e in ey]; er = [(e[:, 0].max() - e[:, 0].min()) / 2 for e in ey]
    lipc = (hv * LIP[hn][:, None]).sum(0) / LIP[hn].sum(); lipc[0] = 0; nose = hv[np.argmin(np.where(np.abs(hv[:, 0]) < .02, hv[:, 2], 9))]; eyey = (ec[0][1] + ec[1][1]) / 2; top = hv[:, 1].max(); chin = hv[(hv[:, 2] < lipc[2] + .03) & (np.abs(hv[:, 0]) < .02) & (hv[:, 1] < lipc[1] - .02)][:, 1].min(); chin = max(chin, lipc[1] - .062)
    def beardmask(p):
        ax = np.abs(p[..., 0]); line = lipc[1] + .012 + sm(.022, .070, ax) * .046; m = sm(line + .008, line - .008, p[..., 1]) * sm(chin - .022, chin + .002, p[..., 1] + .35 * np.maximum(0, p[..., 2] - lipc[2] - .03)) * sm(sc[2] + .012, sc[2] - .012, p[..., 2])
        lipz = np.exp(-(((p[..., 1] - lipc[1]) / .0125) ** 2 + (ax / .028) ** 2) ** 2); gap = np.exp(-(((p[..., 1] - lipc[1] + .02) / .007) ** 2 + ((ax - .017) / .007) ** 2)) * .5; nosez = np.exp(-(((p[..., 1] - lipc[1] - .026) / .010) ** 2 + (ax / .024) ** 2) ** 2); front = sm(.0, 1., np.ones_like(ax)); return np.clip(m * (1 - lipz) * (1 - gap) * (1 - .9 * nosez), 0, 1) * front
    def hairmask(p):
        ax = np.abs(p[..., 0]); front = eyey + .068 - .02 * sm(.03, .06, ax); y0 = np.where(p[..., 2] < sc[2] - .03, front, np.where(p[..., 2] < sc[2] + .015, eyey - .005, eyey - .045)); return sm(y0 - .004, y0 + .008, p[..., 1]) * (1 - np.exp(-(((ax - sr[0] - .008) / .016) ** 2 + ((p[..., 1] - eyey + .012) / .035) ** 2 + ((p[..., 2] - sc[2] - .012) / .026) ** 2) ** 2))
    bm = beardmask(hv); hm = hairmask(hv); disp = bm * L["beard"] * .0065 * (.7 + .6 * fbm(hv, 260, 2)) + hm * .006; hv2 = hv + n * disp[:, None]
    q = np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]]); att = np.concatenate([hv, n, occ[:, None], LIP[hn][:, None]], 1); px = np.stack([corners[..., 0] * (TS - 9) + 4, (1 - corners[..., 1]) * (TS - 9) + 4], 2)
    img, m = raster(att[q], px); P, N, O, lip = img[..., :3], img[..., 3:6], img[..., 6], img[..., 7]
    tone = np.array(L["tone"], float) / 255; lin = tone ** 2.2; C = np.ones((TS, TS, 3)) * lin; mott = fbm(P, 45, 4, ix)[..., None] - .5; fine = fbm(P, 700, 2, ix)[..., None] - .5; C *= 1 + mott * np.array([.22, .34, .38]) + fine * .16
    red = np.exp(-((np.abs(P[..., 0]) - .043) / .02) ** 2 - ((P[..., 1] - eyey + .042) / .022) ** 2) * .55 + np.exp(-(np.linalg.norm(P - nose, axis=-1) / .02) ** 2) * .6 + sm(sr[0] + .001, sr[0] + .012, np.abs(P[..., 0])) * .5; C *= 1 + red[..., None] * np.array([.10, -.16, -.17])
    socket = sum(np.exp(-(((P[..., 0] - e[0]) / .023) ** 2 + ((P[..., 1] - e[1] + .003) / .014) ** 2) ** 1.5) for e in ec); C *= 1 - .30 * socket[..., None] * np.array([.8, 1, .95]); lc = lin * np.array([.86, .52, .52]); C = C * (1 - .8 * lip[..., None]) + lc * .8 * lip[..., None] * (1 + mott * .3)
    seamy = np.exp(-((P[..., 1] - lipc[1]) / .0016) ** 2) * (np.abs(P[..., 0]) < .024) * (P[..., 2] < lipc[2] + .022); C *= 1 - .55 * seamy[..., None]
    hc = (np.array(L["hair"]) / 255) ** 2.2; strand = fbm(P * np.array([1, .28, 1]), 1500, 2, 3); clump = fbm(P * np.array([1, .4, 1]), 320, 2, 5)
    bmask = beardmask(P + (fbm(P, 160, 2, 9)[..., None] - .5) * .004); a = np.clip(bmask * (L["beard"] * 1.05) * (.45 + 1.0 * strand) * (.75 + .5 * clump), 0, .93 if L["beard"] > .5 else .5); a = np.maximum(a, bmask * .12 * (lin.mean() > .15)); C = C * (1 - a[..., None]) + (hc * (1.5 + 3 * (strand[..., None] - .4)) + lin * .05) * a[..., None]
    brow = 0
    for e in ec:
        u = (np.abs(P[..., 0]) - abs(e[0])) / .024; yb = e[1] + .0235 + .0035 * (1 - (u - .25) ** 2) - .004 * np.maximum(0, u); th = .0042 * (1 - .45 * np.clip(u, -1, 1)); brow = np.maximum(brow, np.exp(-((P[..., 1] - yb) / th) ** 2) * sm(-1.12, -.8, u) * sm(1.2, .7, u) * (np.sign(P[..., 0]) == np.sign(e[0])) * (P[..., 2] < sc[2] - .03))
    ba = np.clip(brow * (.55 + .8 * strand), 0, .92)[..., None]; C = C * (1 - ba) + hc * .7 * ba; hmk = np.clip(hairmask(P + (fbm(P, 180, 2, 4)[..., None] - .5) * .003) * (.75 + .5 * strand), 0, .98)[..., None]; C = C * (1 - hmk) + hc * (.8 + 1.4 * (strand[..., None] - .4)) * hmk
    C *= (np.clip(.30 + .70 * O ** 1.3, 0, 1))[..., None] ** np.array([.8, 1.1, 1.15])
    for e, r_ in zip(ec, er): dd = np.linalg.norm(P - e, axis=-1) / r_; C *= 1 - .72 * (sm(1.12, 1.03, dd) * (.55 + .45 * (P[..., 1] > e[1])))[..., None]
    out = np.clip(C, 0, 1) ** (1 / 2.2); out[~m] = tone; mm = m.astype(np.uint8); fill = out.copy()
    for _ in range(6):
        dil = cv2.dilate(mm, np.ones((3, 3), np.uint8)); bl = cv2.blur(fill * mm[..., None], (3, 3)) / (cv2.blur(mm.astype(np.float64), (3, 3))[..., None] + 1e-6); new = (dil > 0) & (mm == 0); fill[new] = bl[new]; mm = dil
    # eyeball disc goes into the largest empty corner
    free = cv2.distanceTransform((1 - mm).astype(np.uint8), cv2.DIST_L2, 5); yy, xx = np.mgrid[0:EYE, 0:EYE]; rr = np.hypot(xx - EYE / 2, yy - EYE / 2) / (EYE / 2); th = np.arctan2(yy - EYE / 2, xx - EYE / 2); ec2 = np.array(L["eye"]) / 255
    eye = np.ones((EYE, EYE, 3)) * [.86, .82, .79]; eye = eye * (1 - .25 * sm(.45, 1, rr))[..., None] * np.array([1, .94, .92]); iris = ec2 * (.75 + .7 * (np.sin(th * 41) * .5 + .5) * .5)[..., None] * (1.35 - .8 * sm(.1, .32, rr))[..., None]; k = sm(.355, .325, rr)[..., None]; eye = eye * (1 - k) + iris * k; ring = np.exp(-((rr - .34) / .02) ** 2)[..., None]; eye *= 1 - .6 * ring; k = sm(.145, .12, rr)[..., None]; eye = eye * (1 - k) + .012 * k
    cy, cx = SLOT; fill[cy:cy + EYE, cx:cx + EYE] = eye; cv2.imwrite(f"{OUT}/face{ix}.webp", (fill[..., ::-1] * 255).clip(0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 88])
    uvq = np.stack([(uvn[..., 0] * (TS - 9) + 4.5) / TS, ((1 - uvn[..., 1]) * (TS - 9) + 4.5) / TS], 2); vs, fs, us, ws = [hv2], [f], [uvq], [W[hn]]; k = len(hv2)
    for e, r in zip(ec, er):
        a = np.linspace(0, 2 * np.pi, 21); P2 = np.array([[[np.sin(b) * np.cos(t), np.sin(b) * np.sin(t), -np.cos(b)] for t in a] for b in np.linspace(0, 1.75, 11)]); v, ff = grid(P2); rr = np.arccos((-v[:, 2]).clip(-1, 1)) / 1.75; cu = np.stack([(cx + EYE / 2 * (1 + .97 * rr * np.repeat([np.cos(a)], 11, 0).ravel())) / TS, (cy + EYE / 2 * (1 + .97 * rr * np.repeat([np.sin(a)], 11, 0).ravel())) / TS], 1); vw = v * r * .985 + e; fn = np.cross(v[ff[:, 2]] - v[ff[:, 0]], v[ff[:, 3]] - v[ff[:, 1]]); ff = ff if (fn * v[ff].mean(1)).sum() > 0 else ff[:, ::-1]; vs.append(vw); fs.append(ff + k); us.append(cu[ff]); ws.append(np.repeat(one("head")[None], len(vw), 0)); k += len(vw)
    v = np.concatenate(vs); return Mesh(v, np.concatenate(ws), np.concatenate(fs), np.concatenate(us), np.ones((len(v), 3)))
_t = np.stack([corners[..., 0] * (TS - 9) + 4, (1 - corners[..., 1]) * (TS - 9) + 4], 2); occ = np.zeros((TS, TS), np.uint8)
for t in _t: cv2.fillConvexPoly(occ, t.round().astype(np.int32), 1)
box = cv2.boxFilter(cv2.dilate(occ, np.ones((13, 13))).astype(np.float32), -1, (EYE + 8, EYE + 8), normalize=False, anchor=(0, 0), borderType=cv2.BORDER_CONSTANT); valid = np.argwhere(box[:TS - EYE - 8, :TS - EYE - 8] < .5); print("eye slots", len(valid)); SLOT = tuple(valid[len(valid) // 2])
for i, L in enumerate(LOOKS): parts[f"head{i}"] = (face(i, L), "face"); print("face", i)

# ---- level of detail and export
def tri(m):
    f, uv = m.f, m.uv
    if f.shape[1] == 4: F = np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]]); U = np.concatenate([uv[:, [0, 1, 2]], uv[:, [0, 2, 3]]])
    else: F, U = f, uv
    p = m.v[F]; ok = np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1) > 1e-10; return F[ok], U[ok]
def decimate(m, ratio):
    bpy.ops.wm.read_factory_settings(use_empty=True); F, U = tri(m); o = obj("d", m.v, F); me = o.data; l = me.uv_layers.new(name="uv")
    if len(me.polygons) != len(F): raise SystemExit("polygon mismatch")
    l.data.foreach_set("uv", U.reshape(-1)); d = o.modifiers.new("d", "DECIMATE"); d.ratio = ratio; e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); v = np.array([p.co[:] for p in e.vertices]); f = np.array([p.vertices[:] for p in e.polygons]); uv = np.zeros(len(e.loops) * 2); e.uv_layers[0].data.foreach_get("uv", uv); _, i = cKDTree(m.v).query(v); return Mesh(v, m.w[i], f, uv.reshape(-1, 3, 2), m.c[i])
FAR = dict(collar=.4, shirt=.14, trousers=.12, arms=.12, shoes=.35, cap=.35, helmet=.3, grille=.45, pads=.18, gloves=.2, keepergloves=.2)
for k, (m, mat) in list(parts.items()): parts[k + "_far"] = (decimate(m, FAR.get(k, .10)), mat)
blob = bytearray(); views, acc, meshes, nodes = [], [], [], []
def add(a, typ, ct, target=None, norm=False, mm=False):
    while len(blob) % 4: blob.append(0)
    o = len(blob); b = a.tobytes(); blob.extend(b); views.append({"buffer": 0, "byteOffset": o, "byteLength": len(b), **({"target": target} if target else {})}); d = {"bufferView": len(views) - 1, "componentType": ct, "count": len(a), "type": typ}
    if norm: d["normalized"] = True
    if mm: d["min"] = a.min(0).tolist(); d["max"] = a.max(0).tolist()
    acc.append(d); return len(acc) - 1
matnames = ["face", "arms", "shirt", "trousers", "gear", "tint"]
for i, b in enumerate(B): p = h.RIG[b].get("parent") or ""; o = J[p][0] if p else np.zeros(3); nodes.append({"name": b, "translation": (J[b][0] - o).tolist(), "children": [j for j, c in enumerate(B) if (h.RIG[c].get("parent") or "") == b]})
for n in nodes:
    if not n["children"]: del n["children"]
ibm = np.tile(np.eye(4, dtype=np.float32), (len(B), 1, 1)); ibm[:, 3, :3] = [-J[b][0] for b in B]; ia = add(ibm.reshape(-1, 16), "MAT4", 5126); total = {}
for name, (m, mat) in parts.items():
    F, U = tri(m); n = normals(m.v, F) if name.startswith(("head", "arms")) else normals(m.v, m.f if len(m.f[0]) == 4 else F); key = np.concatenate([F.reshape(-1, 1), np.round(U.reshape(-1, 2) * 8192)], 1); u, inv = np.unique(key, axis=0, return_inverse=True); vi = u[:, 0].astype(int); uv = np.zeros((len(u), 2)); uv[inv.ravel()] = U.reshape(-1, 2)
    if name.startswith(("shirt", "trousers")): uv[:, 1] = 1 - uv[:, 1]
    top = np.argsort(-m.w[vi], 1)[:, :4]; ww = np.take_along_axis(m.w[vi], top, 1); ww /= ww.sum(1, keepdims=True); wb = np.round(ww * 255).astype(int); wb[:, 0] += 255 - wb.sum(1); nn = np.zeros((len(u), 4), np.int8); nn[:, :3] = np.round(n[vi] * 127); cc = np.full((len(u), 4), 255, np.uint8); cc[:, :3] = np.round(np.clip(m.c[vi], 0, 1) * 255); idx = inv.ravel().astype(np.uint16 if len(u) < 65536 else np.uint32)
    at = {"POSITION": add(m.v[vi].astype(np.float32), "VEC3", 5126, 34962, mm=True), "NORMAL": None, "TEXCOORD_0": add(np.round(uv.clip(0, 1) * 65535).astype(np.uint16), "VEC2", 5123, 34962, True), "COLOR_0": add(cc, "VEC4", 5121, 34962, True), "JOINTS_0": add(top.astype(np.uint8), "VEC4", 5121, 34962), "WEIGHTS_0": add(wb.astype(np.uint8), "VEC4", 5121, 34962, True)}
    a = add(nn, "VEC3", 5120, 34962, True); views[acc[a]["bufferView"]]["byteStride"] = 4; at["NORMAL"] = a
    meshes.append({"name": name, "primitives": [{"attributes": at, "indices": add(idx, "SCALAR", 5123 if idx.dtype == np.uint16 else 5125, 34963), "material": matnames.index(mat)}]}); nodes.append({"name": name, "mesh": len(meshes) - 1, "skin": 0}); total[name] = (len(u), len(F))
while len(blob) % 4: blob.append(0)
js = json.dumps({"asset": {"version": "2.0", "generator": "SPL build_players.py", "copyright": "Base human: MakeHuman team, CC0. Kit and equipment: SPL"}, "extensionsUsed": ["KHR_mesh_quantization"], "extensionsRequired": ["KHR_mesh_quantization"], "scene": 0, "scenes": [{"nodes": [0] + list(range(len(B), len(nodes)))}], "nodes": nodes, "skins": [{"joints": list(range(len(B))), "inverseBindMatrices": ia, "skeleton": 0}], "meshes": meshes, "materials": [{"name": n} for n in matnames], "accessors": acc, "bufferViews": views, "buffers": [{"byteLength": len(blob)}]}, separators=(",", ":")).encode(); js += b" " * (-len(js) % 4)
open(OUT + "/players.glb", "wb").write(struct.pack("<4sII", b"glTF", 2, 28 + len(js) + len(blob)) + struct.pack("<I4s", len(js), b"JSON") + js + struct.pack("<I4s", len(blob), b"BIN\0") + blob); print(total, len(blob) / 1e6, "MB")
