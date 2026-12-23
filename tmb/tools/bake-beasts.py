#!/usr/bin/env python3
"""bake-beasts.py - the monsters, sculpted: python3 tools/bake-beasts.py <folder with meshoptimizer> [name ...]

Not assembled out of balls and tubes in the game, but cut here out of one solid: each beast is a signed distance field,
muscle blended into muscle, mouths and eye sockets carved away, scales, bark or stone pressed into the skin; then
turned to a mesh, shaded by how much of the open it sees, bound to bones and thinned (meshoptimizer, MIT, bake time only).
The game reads assets/models/beasts.json and beasts.bin (js/monsters.js). Two-legged ones use people's 22 bones, so
everything a person can be made to do, they can. Needs numpy, scipy, scikit-image and node.

Every shape in here was made for this game. The only things from elsewhere are named in CREDITS-beasts.md."""
import json, math, os, subprocess, sys, tempfile
import numpy as np
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes

F32 = np.float32
V = lambda *a: np.array(a, F32)
def hexc(c): return np.array([(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255], F32)
MAT = {"bare": 0, "leather": 1, "fur": 2, "rock": 3, "bark": 4, "metal": 5, "linen": 6, "leafy": 7, "planks": 8}

# ---------------------------------------------------------------- noise
_rng = np.random.default_rng(7); _LAT = _rng.random((32, 32, 32)).astype(F32)
def vnoise(p):
    return map_coordinates(_LAT, (np.mod(p, 32)).reshape(-1, 3).T, order=1, mode="grid-wrap").reshape(p.shape[:-1])
def fbm(p, o=4):
    s = 0; a = 0.5
    for i in range(o): s = s + a * vnoise(p * 2 ** i + i * 7.3); a *= 0.5
    return s
_CELLS = (np.stack(np.meshgrid(*[np.arange(-1, 13)] * 3, indexing="ij"), -1).reshape(-1, 3) + _rng.random((14 ** 3, 3))).astype(F32); _TREE = cKDTree(_CELLS)
def worley(p):
    q = np.mod(p, 12).reshape(-1, 3); d, _ = _TREE.query(q, k=2, workers=-1); return d[:, 0].astype(F32), d[:, 1].astype(F32)
# what is pressed into a skin: returns height, about -1..1
def relief(kind, p, f):
    q = p * f
    if kind == "scale":
        a, b = worley(q * V(1, 1.15, 0.8)); return np.clip((b - a) * 2.4, 0, 1) - 0.55
    if kind == "rock":
        a, b = worley(q); return np.clip((b - a) * 3, 0, 1) * 0.7 + fbm(q * 1.7) * 0.9 - 0.9
    if kind == "bark":
        w = fbm(q * V(1, 0.35, 1) * 0.8) * 3; r = np.abs(np.sin((q[..., 0] + q[..., 2] * 0.7 + w) * 3.1)); return r * 1.1 - 0.7 + fbm(q * V(3, 0.7, 3)) * 0.4
    if kind == "hide":
        a, b = worley(q * 1.6); return (fbm(q) - 0.47) * 1.5 + np.clip((b - a) * 2, 0, 0.5) - 0.3
    if kind == "fur":
        return (fbm(q * V(2.2, 0.5, 2.2)) - 0.47) * 2.2
    return np.zeros(p.shape[:-1], F32)

# ---------------------------------------------------------------- the clay
def rot(e):
    x, y, z = e; cx, sx, cy, sy, cz, sz = math.cos(x), math.sin(x), math.cos(y), math.sin(y), math.cos(z), math.sin(z)
    return (np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]) @ np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])).astype(F32)
class Clay:
    def __init__(s, joints, parent, vox=0.014, lods=(5200, 1500), soft=0.05):
        s.J, s.P, s.vox, s.lods, s.soft, s.prims, s.cuts, s.hard = [list(map(float, j)) for j in joints], parent, vox, lods, soft, [], [], []
    def _p(s, **o):
        d = dict(c=0x888888, k=0.03, m="leather", rel=None, amp=0, freq=10, glow=0, shine=0.12); d.update(o); d["c"] = hexc(d["c"]); return d
    def rc(s, a, b, ra, rb, bone, bone2=None, **o): s.prims.append(s._p(t="rc", a=V(*a), b=V(*b), ra=ra, rb=rb, bone=bone, bone2=bone if bone2 is None else bone2, **o)); return s
    def el(s, c, r, bone, e=None, **o): s.prims.append(s._p(t="el", a=V(*c), r=V(*r), R=rot(e) if e else None, bone=bone, bone2=bone, **o)); return s
    def path(s, pts, rs, bones, **o):
        for i in range(len(pts) - 1): s.rc(pts[i], pts[i + 1], rs[i], rs[i + 1], bones[i], bones[i + 1], **o)
        return s
    def cut(s, c, r, k=0.02, e=None, c_=0x3a1418): s.cuts.append(dict(t="el", a=V(*c), r=V(*r), R=rot(e) if e else None, k=k, c=hexc(c_))); return s
    # hard things: horns, claws, teeth, crowns. A bent tapering tube with a grain, or a sheet
    def horn(s, pts, r, bone, c=0xd8ccb0, tip=None, n=8, seg=4, shine=0.35, glow=0, m="bare", ridge=0.0, flat=1.0):
        P = np.array(pts, F32); t = np.linspace(0, 1, seg * (len(P) - 1) + 1); q = []
        for u in t:
            x = u * (len(P) - 1); i = min(int(x), len(P) - 2); f = x - i; a, b, d, e = P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]
            q.append(0.5 * (2 * b + (d - a) * f + (2 * a - 5 * b + 4 * d - e) * f * f + (3 * b - a - 3 * d + e) * f ** 3))
        q = np.array(q); vs, cs, up = [], [], V(0.13, 0.97, 0.2); c0, c1 = hexc(c), hexc(tip if tip is not None else c)
        rs = r if isinstance(r, (list, tuple)) else [r, r * 0.06]
        for i, p in enumerate(q):
            T = q[min(i + 1, len(q) - 1)] - q[max(i - 1, 0)]; T /= np.linalg.norm(T) + 1e-9; X = np.cross(up, T); X /= np.linalg.norm(X) + 1e-9; Y = np.cross(T, X); rr = np.interp(t[i], np.linspace(0, 1, len(rs)), rs) * (1 + ridge * (i % 2))
            for k in range(n): a = k / n * 2 * math.pi; vs.append(p + (X * math.cos(a) + Y * math.sin(a) * flat) * rr); cs.append(c0 + (c1 - c0) * t[i])
        I = [];
        for i in range(len(q) - 1):
            for k in range(n): a, b = i * n + k, i * n + (k + 1) % n; I += [[a, b, a + n], [b, b + n, a + n]]
        e = len(vs); vs.append(q[-1]); cs.append(c1); I += [[(len(q) - 1) * n + k, (len(q) - 1) * n + (k + 1) % n, e] for k in range(n)]
        s.hard.append(dict(v=np.array(vs, F32), i=np.array(I), c=np.array(cs, F32), bone=bone, m=m, glow=glow, shine=shine, w=None)); return s
    def ball(s, c, r, bone, col, glow=0, shine=0.9, n=10, m="bare"):
        r = np.array(r if isinstance(r, (list, tuple)) else (r, r, r), F32); vs, I = [], []
        for j in range(n // 2 + 1):
            for k in range(n): a, b = j / (n // 2) * math.pi, k / n * 2 * math.pi; vs.append(V(*c) + r * V(math.sin(b) * math.sin(a), math.cos(a), math.cos(b) * math.sin(a)))
        for j in range(n // 2):
            for k in range(n): a, b = j * n + k, j * n + (k + 1) % n; I += [[a, a + n, b], [b, a + n, b + n]]
        s.hard.append(dict(v=np.array(vs, F32), i=np.array(I), c=np.tile(hexc(col), (len(vs), 1)), bone=bone, m=m, glow=glow, shine=shine, w=None)); return s
    def eye(s, c, r, bone, col, slit=None, glow=0.85):
        s.ball(c, r, bone, col, glow); r0 = r[0] if isinstance(r, (list, tuple)) else r
        if slit is not None: s.ball((c[0] * 1.0, c[1], c[2] - r0 * 0.62), (r0 * 0.24, r0 * 0.72, r0 * 0.5), bone, slit, 0, 1.0, 8)
        return s
    def sheet(s, rows, bones, c, c2, m="leather", thick=0.006, scallop=0.0, shine=0.1, sub=3, glow=0):
        """A skin stretched over ribs. rows: ribs, each a list of points from root to tip; bones: a bone for each point."""
        nr, np_ = len(rows), len(rows[0]); R = np.array(rows, F32); vs, cs, bs = [], [], []; N, M = (nr - 1) * sub + 1, (np_ - 1) * 3 + 1
        for i in range(N):
            x = i / sub; a = min(int(x), nr - 2); f = x - a
            for j in range(M):
                y = j / 3; b = min(int(y), np_ - 2); g = y - b; L = lambda r_: r_[b] * (1 - g) + r_[b + 1] * g; p = L(R[a]) * (1 - f) + L(R[a + 1]) * f; sag = math.sin(f * math.pi) * scallop * (y / (np_ - 1)) ** 1.5
                p = p + (R[a][0] + R[a + 1][0]) * 0.5 * sag - p * sag; vs.append(p); cs.append(hexc(c) * (1 - y / (np_ - 1)) + hexc(c2) * y / (np_ - 1)); bs.append((bones[a if f < 0.5 else a + 1][b if g < 0.5 else b + 1]))
        I = [[i * M + j, i * M + j + 1, (i + 1) * M + j] for i in range(N - 1) for j in range(M - 1)] + [[i * M + j + 1, (i + 1) * M + j + 1, (i + 1) * M + j] for i in range(N - 1) for j in range(M - 1)]
        vs, I = np.array(vs, F32), np.array(I); n = len(vs); fn = np.zeros_like(vs); T = vs[I]; q = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); [np.add.at(fn, I[:, k], q) for k in range(3)]; fn /= np.linalg.norm(fn, axis=1, keepdims=True) + 1e-9
        s.hard.append(dict(v=np.concatenate([vs + fn * thick, vs - fn * thick]), i=np.concatenate([I, I[:, ::-1] + n]), c=np.array(cs * 2, F32), bone=None, bones=bs * 2, m=m, glow=glow, shine=shine, w=None)); return s

    # -- solid
    def _d(s, p, P):
        if p["t"] == "rc":
            a, b, ra, rb = p["a"], p["b"], p["ra"], p["rb"]; ab = b - a; L = float(ab @ ab) + 1e-9; t = np.clip(((P - a) @ ab) / L, 0, 1); return np.linalg.norm(P - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t), t
        q = P - p["a"]; q = q @ p["R"] if p["R"] is not None else q; r = p["r"]; k0 = np.linalg.norm(q / r, axis=-1); k1 = np.linalg.norm(q / (r * r), axis=-1); return k0 * (k0 - 1) / np.maximum(k1, 1e-6), None
    def _box(s, p, m):
        if p["t"] == "rc": r = max(p["ra"], p["rb"]) + m; return np.minimum(p["a"], p["b"]) - r, np.maximum(p["a"], p["b"]) + r
        r = float(p["r"].max()) + m if p["R"] is not None else p["r"] + m; return p["a"] - r, p["a"] + r
    def mesh(s):
        vx = s.vox; lo = np.min([s._box(p, 0.06)[0] for p in s.prims], 0); hi = np.max([s._box(p, 0.06)[1] for p in s.prims], 0); n = np.ceil((hi - lo) / vx).astype(int) + 1
        ax = [lo[i] + np.arange(n[i], dtype=F32) * vx for i in range(3)]; D = np.full(n, 0.5, F32)
        def part(p, m):
            a, b = s._box(p, m); i0 = np.maximum(((a - lo) / vx).astype(int), 0); i1 = np.minimum(np.ceil((b - lo) / vx).astype(int) + 1, n); sl = tuple(slice(i0[i], i1[i]) for i in range(3)); return sl, np.stack(np.meshgrid(*[ax[i][sl[i]] for i in range(3)], indexing="ij"), -1)
        for p in s.prims:
            k = p["k"]; sl, P = part(p, k + 0.05); d, _ = s._d(p, P); o = D[sl]; h = np.maximum(k - np.abs(o - d), 0) / k; D[sl] = np.minimum(o, d) - h * h * h * k / 6
        for p in s.cuts:
            k = p["k"]; sl, P = part(p, k + 0.04); d, _ = s._d(p, P); o, d = D[sl], -d; h = np.maximum(k - np.abs(o - d), 0) / k; D[sl] = np.maximum(o, d) + h * h * h * k / 6
        kinds = {(p["rel"], p["freq"]) for p in s.prims if p["rel"]}
        if kinds:
            idx = np.argwhere(np.abs(D) < vx * 4); P = lo + idx.astype(F32) * vx; W = s._weights(P)[0]; add = np.zeros(len(P), F32)
            for kd, fr in kinds: amp = sum(W[:, i] * (p["amp"] if (p["rel"], p["freq"]) == (kd, fr) else 0) for i, p in enumerate(s.prims)); on = amp > 1e-5; add[on] += relief(kd, P[on], fr) * amp[on]
            D[tuple(idx.T)] -= add
        v, f, _, _ = marching_cubes(D, 0, spacing=(vx,) * 3); f = f[:, ::-1] if False else f; v = v.astype(F32); g = np.stack(np.gradient(D, vx), -1); smp = lambda A, q: map_coordinates(A, (q / vx).T, order=1, mode="nearest")
        N = np.stack([smp(g[..., i], v) for i in range(3)], -1); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
        T = v[f]; fn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); f = f if (np.einsum("ij,ij->i", fn, N[f[:, 0]]).mean() > 0) else f[:, ::-1]
        ao = np.ones(len(v), F32)
        for h, w in ((2, 0.34), (5, 0.3), (10, 0.24), (18, 0.2)): d = smp(D, v + N * h * vx); ao -= w * np.clip(1 - d / (h * vx), 0, 1.0) * 0.95
        v = v + lo; return v, f, N, np.clip(ao, 0.22, 1)
    def _weights(s, P):
        ds, ts = [], []
        for p in s.prims: d, t = s._d(p, P); ds.append(d); ts.append(t)
        d = np.stack(ds, 1); m = d.min(1, keepdims=True); w = np.exp(-(d - m) / 0.012); w /= w.sum(1, keepdims=True); return w, d - m, ts
    def bake(s, name, tone=None):
        v, f, N, ao = s.mesh(); W, dm, ts = s._weights(v); C = W @ np.stack([p["c"] for p in s.prims]); g = W @ np.array([p["glow"] for p in s.prims], F32); sh = W @ np.array([p["shine"] for p in s.prims], F32); mi = np.array([MAT[p["m"]] for p in s.prims])[W.argmax(1)]
        for p in s.cuts: d, _ = s._d(p, v); k = np.clip(1 - np.maximum(d, 0) / 0.014, 0, 1)[:, None]; C = C * (1 - k) + p["c"] * k; mi = np.where(k[:, 0] > 0.6, 0, mi)
        if tone: C = tone(v, N, C, ao)
        C = C * (0.9 + 0.2 * fbm(v * 5)[:, None]) * (0.34 + 0.66 * ao[:, None]) ; B = np.zeros((len(v), len(s.J)), F32); w = np.exp(-dm / s.soft)
        for i, p in enumerate(s.prims):
            t = ts[i]; t = np.zeros(len(v), F32) if t is None else np.clip((t - 0.25) / 0.5, 0, 1); B[:, p["bone"]] += w[:, i] * (1 - t); B[:, p["bone2"]] += w[:, i] * t
        parts = [(v, f, N, C, g, sh, mi, B)]
        for h in s.hard:
            hv, hi = h["v"], h["i"]; T = hv[hi]; fn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); hn = np.zeros_like(hv); [np.add.at(hn, hi[:, k], fn) for k in range(3)]; hn /= np.linalg.norm(hn, axis=1, keepdims=True) + 1e-9
            if h["bone"] is not None and np.einsum("ij,ij->i", hn, hv - hv.mean(0)).mean() < 0: hi, hn = hi[:, ::-1], -hn
            b = np.zeros((len(hv), len(s.J)), F32)
            if h["bone"] is not None: b[:, h["bone"]] = 1
            else: b[np.arange(len(hv)), h["bones"]] = 1
            k = len(hv); parts.append((hv, hi, hn, h["c"], np.full(k, h["glow"], F32), np.full(k, h["shine"], F32), np.full(k, MAT[h["m"]]), b))
        return dict(name=name, body=parts[0], hard=parts[1:], J=s.J, P=s.P, lods=s.lods)

# ---------------------------------------------------------------- people's bones
HJ = [[0,.944,0],[0,1.054,0],[0,1.193,0],[0,1.417,.005],[0,1.468,0],[-.182,1.367,.005],[-.201,1.108,.01],[-.211,.87,0],[.182,1.367,.005],[.201,1.108,.01],[.211,.87,0],[-.093,.915,0],[-.099,.502,-.004],[-.099,.085,.012],[.093,.915,0],[.099,.502,-.004],[.099,.085,.012],[0,1.382,.089],[0,.994,.129],[0,.616,.149],[0,1.653,.108],[0,1.371,.184]]
HP = [-1,0,1,2,3,2,5,6,2,8,9,0,11,12,0,14,15,2,17,18,4,20]
def mix(a, b, t): a, b = hexc(a), hexc(b); c = (a + (b - a) * t) * 255; return int(c[0]) << 16 | int(c[1]) << 8 | int(c[2])
def biped(sk, sh=1.0, bulk=1.0, arm=1.0, leg=1.0, belly=0.0, reach=0.0, hunch=0.0, chest=1.0, hand=1.0, foot=1.0, hip=1.0, vox=0.0125, lods=(5200, 1500), claw=0x3a3028, toes=3, **o):
    """A body to hang a race on: ribcage, belly, muscle by muscle. Feet and knees stay where people's are, so it walks the same walk."""
    J = [list(j) for j in HJ]; W = 0.182 * sh; J[2][2] += 0.0; J[3] = [0, 1.417 - hunch * 0.05, -hunch * 0.09]; J[4] = [0, 1.468 - hunch * 0.07, -hunch * 0.15]
    for s, a in ((-1, 5), (1, 8)): J[a] = [s * W, 1.367 - hunch * 0.02, 0.005 - hunch * 0.03]; J[a + 1] = [s * (W + 0.03 * arm), 1.108 - reach * 0.45, 0.01 - hunch * 0.02]; J[a + 2] = [s * (W + 0.045 * arm), 0.87 - reach, -hunch * 0.03]
    dy = J[4][1] - 1.468; J[20] = [0, 1.653 + dy, 0.108 + J[4][2]]; J[21] = [0, 1.371 + dy, 0.184 + J[4][2]]
    m = Clay(J, HP, vox, lods); S = dict(c=sk, m=o.get("m", "leather"), rel=o.get("rel", "hide"), amp=o.get("amp", 0.004), freq=o.get("freq", 14), shine=o.get("shine", 0.14)); b = bulk
    m.el((0, 0.95, 0.01), (0.128 * hip * b, 0.1, 0.1 * b), 0, k=0.05, **S).el((0, 1.07, 0), (0.115 * b, 0.12, 0.09 * b), 1, k=0.07, **S).el((0, 1.25, 0.008), (0.15 * b * chest, 0.16, 0.112 * b * chest), 2, k=0.07, **S)
    if belly: m.el((0, 1.06, -0.05 * belly), (0.14 * b + 0.09 * belly, 0.15 + 0.05 * belly, 0.11 * b + 0.13 * belly), 1, k=0.08, **S)
    else:
        for s in (-1, 1):
            for y in (1.0, 1.06, 1.12): m.el((s * 0.033 * b, y, -0.078 * b), (0.03 * b, 0.027, 0.022), 1, k=0.018, **S)
    m.rc((0, 1.33, 0.02), J[4], 0.075 * b, 0.062 * b, 2, 4, k=0.06, **S)
    for s, A, L in ((-1, 5, 11), (1, 8, 14)):
        X = lambda p: (p[0] * s, p[1], p[2]); sj, ej, hj = J[A], J[A + 1], J[A + 2]; q = 0.05 * arm * b
        m.el((s * 0.07 * b * chest, 1.285, -0.088 * b * chest), (0.078 * b, 0.056, 0.034 * b), 2, e=(0, s * 0.25, s * 0.15), k=0.026, **S)              # pectoral
        m.rc((s * 0.04, 1.38, 0.045), (sj[0] * 0.86, sj[1] + 0.02, 0.025), 0.05 * b, 0.05 * b, 2, k=0.05, **S).el((s * 0.1 * b, 1.2, 0.05), (0.055 * b, 0.11, 0.05 * b), 2, k=0.05, **S)   # trapezius, lat
        m.el((sj[0], sj[1] - 0.012, sj[2]), (q * 1.5, q * 1.55, q * 1.5), A, k=0.035, **S)                                                                            # shoulder
        mid = [(sj[i] + ej[i]) / 2 for i in range(3)]; m.rc(sj, ej, q * 1.02, q * 0.8, A, A + 1, k=0.03, **S).el((mid[0], mid[1], mid[2] - q * 0.45), (q * 0.82, 0.075 + reach * 0.15, q * 0.8), A, k=0.025, **S).el((mid[0], mid[1] + 0.02, mid[2] + q * 0.55), (q * 0.75, 0.08 + reach * 0.15, q * 0.62), A, k=0.025, **S)
        fm = [ej[i] + (hj[i] - ej[i]) * 0.3 for i in range(3)]; m.rc(ej, hj, q * 0.82, q * 0.62, A + 1, A + 2, k=0.03, **S).el(fm, (q * 1.02, 0.07 + reach * 0.15, q * 0.98), A + 1, k=0.03, **S)
        h = 0.034 * hand * (0.7 + arm * 0.3); hx, hy, hz = hj; m.el((hx, hy - h * 1.25, hz - 0.002), (h * 0.72, h * 1.35, h * 1.12), A + 2, k=0.02, **S)
        for i in range(3 if toes < 4 else 4):                                                                                                                                 # fingers, half closed, round whatever is held
            z = hz + (i - 1) * h * 0.72; y = hy - h * 2.3; m.rc((hx, y + h * 0.35, z), (hx - s * h * 0.1, y - h * 0.65, z - h * 0.1), h * 0.36, h * 0.32, A + 2, k=0.009, **S).rc((hx - s * h * 0.1, y - h * 0.65, z - h * 0.1), (hx - s * h * 0.75, y - h * 0.95, z - h * 0.2), h * 0.32, h * 0.25, A + 2, k=0.009, **S)
            if claw: m.horn([(hx - s * h * 0.7, y - h * 0.95, z - h * 0.2), (hx - s * h * 1.35, y - h * 1.05, z - h * 0.24), (hx - s * h * 1.75, y - h * 0.8, z - h * 0.26)], h * 0.2, A + 2, c=claw, n=5, seg=2)
        m.rc((hx, hy - h * 0.8, hz - h * 0.95), (hx - s * h * 0.6, hy - h * 1.9, hz - h * 1.7), h * 0.4, h * 0.3, A + 2, k=0.012, **S)
        hp_, kn, an = J[L], J[L + 1], J[L + 2]; g = 0.068 * leg * b
        m.rc((hp_[0] * 1.05, 0.9, 0.005), kn, g * 1.22, g * 0.82, L, L + 1, k=0.05, **S).el((s * 0.105 * hip, 0.75, -0.022), (g * 0.95, 0.13, g * 0.85), L, k=0.03, **S).el((s * 0.075 * b * hip, 0.9, 0.06), (0.075 * b, 0.075, 0.062 * b), 0, k=0.04, **S)
        m.rc(kn, an, g * 0.8, g * 0.52, L + 1, L + 2, k=0.03, **S).el((kn[0], 0.38, 0.028), (g * 0.78, 0.1, g * 0.78), L + 1, k=0.03, **S).el((kn[0], 0.505, -g * 0.55), (g * 0.52, 0.045, g * 0.42), L + 1, k=0.02, **S)
        ft = 0.04 * foot; m.rc((an[0], 0.055, 0.045), (an[0] * 1.1, 0.036, -0.1 * foot), ft * 1.15, ft * 0.95, L + 2, k=0.03, **S)
        for i in range(toes):
            u = (i - (toes - 1) / 2) * ft * 1.05; x = an[0] * 1.12 + u; m.rc((x, 0.034, -0.1 * foot), (x * 1.04, 0.024, -0.1 * foot - ft * 1.35), ft * 0.55, ft * 0.45, L + 2, k=0.01, **S)
            if claw: m.horn([(x * 1.04, 0.026, -0.1 * foot - ft * 1.5), (x * 1.05, 0.026, -0.1 * foot - ft * 2.2), (x * 1.06, 0.004, -0.1 * foot - ft * 2.7)], ft * 0.32, L + 2, c=claw, n=5, seg=2)
    return m, S, J
def pale(belly, back, k=0.6):
    B, K = hexc(belly), hexc(back)
    def f(v, N, C, ao):
        t = np.clip(-N[:, 2] * 0.55 - N[:, 1] * 0.45 - 0.12, 0, 1)[:, None] * k; C = C * (1 - t) + B * t; u = np.clip(N[:, 2] * 0.6 + N[:, 1] * 0.55 - 0.25, 0, 1)[:, None] * k; return C * (1 - u) + K * u
    return f
def under(belly, back, k=0.7):
    B, K = hexc(belly), hexc(back)
    def f(v, N, C, ao): t = np.clip(-N[:, 1] * 1.4 - 0.25, 0, 1)[:, None] * k; C = C * (1 - t) + B * t; u = np.clip(N[:, 1] * 1.2 - 0.35, 0, 1)[:, None] * k; return C * (1 - u) + K * u
    return f
def teeth(m, bone, pts, h, c=0xe8dcb8, r=0.28, up=False):
    for p in pts: m.horn([p, (p[0], p[1] + (h if up else -h) * 0.6, p[2] - h * 0.06), (p[0], p[1] + (h if up else -h), p[2])], h * r, bone, c=c, n=5, seg=1, shine=0.6)

