"""Shared loader for the CC0 MakeHuman base mesh (makehumancommunity/mpfb2, data/ folder).
Units: metres. Y up. Players face -Z, so index 0 (left hand) is -X and 1 (right hand) is +X."""
import json, gzip, os
import numpy as np
D = os.environ.get("MPFB_DATA", "/home/claude/assets/mpfb2/src/mpfb/data")
RACES = ("african", "asian", "caucasian")
def load_obj():
    g, V, VT, F = None, [], [], {}
    for l in open(D + "/3dobjs/base.obj"):
        p = l.split()
        if not p: continue
        if p[0] == "v": V.append([float(x) for x in p[1:4]])
        elif p[0] == "vt": VT.append([float(x) for x in p[1:3]])
        elif p[0] == "g": g = p[1]
        elif p[0] == "f": F.setdefault(g, []).append([[int(a) - 1 for a in x.split("/")[:2]] for x in p[1:]])
    return np.array(V), np.array(VT), F
V0, VT, FACES = load_obj()
_cache = {}
def target(path):
    if path not in _cache:
        d = np.zeros_like(V0)
        for l in gzip.open(f"{D}/targets/{path}.target.gz", "rt"):
            p = l.split()
            if len(p) == 4 and p[0][0] != "#": d[int(p[0])] = [float(x) for x in p[1:]]
        _cache[path] = d
    return _cache[path]
GROUPS = json.load(open(D + "/mesh_metadata/basemesh_vertex_groups.json"))
def group(name):
    out = []
    for a in GROUPS[name]:
        out += range(a[0], a[1] + 1) if isinstance(a, list) else [a]
    return np.array(out)
def shape(race=(.2, .2, .6), muscle=.45, details=None):
    v = V0.copy()
    for n, w in zip(RACES, race): v += w * target(f"macrodetails/{n}-male-young")
    for m, w in (("averagemuscle", 1 - muscle), ("maxmuscle", muscle)):
        v += w * target(f"macrodetails/universal-male-young-{m}-averageweight")
        v += w * .5 * target(f"macrodetails/proportions/male-young-{m}-averageweight-idealproportions")
        v += w * .12 * target(f"macrodetails/height/male-young-{m}-averageweight-maxheight")
    for k, w in (details or {}).items():
        if "/l-" in k:
            v += w * target(k) + w * target(k.replace("/l-", "/r-"))
        else: v += w * target(k)
    return v
def metres(v, floor):
    return np.stack([-v[:, 0], v[:, 1] - floor, -v[:, 2]], 1) * .1
RIG = json.load(open(D + "/rigs/standard/rig.game_engine.json"))
RIG = RIG.get("bones", RIG)
def order():
    out = []
    def go(p):
        for k, b in RIG.items():
            if (b.get("parent") or "") == p: out.append(k); go(k)
    go("")
    return out
BONES = order()
def joints(v):
    def pos(e):
        if e["strategy"] == "CUBE": return v[group(e["cube_name"])].mean(0)
        if e["strategy"] == "VERTEX": return v[e["vertex_index"]]
        if e["strategy"] == "MEAN": return v[np.array(e["vertex_indices"])].mean(0)
        return np.array(e["default_position"])
    return {k: (pos(RIG[k]["head"]), pos(RIG[k]["tail"])) for k in BONES}
def weights():
    w = np.zeros((len(V0), len(BONES)))
    data = json.load(open(D + "/rigs/standard/weights.game_engine.json"))["weights"]
    for k, l in data.items():
        for i, x in l: w[i, BONES.index(k)] = x
    s = w.sum(1, keepdims=True)
    return w / np.where(s > 0, s, 1)
