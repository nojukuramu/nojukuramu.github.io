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
MAT = {"bare": 0, "leather": 1, "fur": 2, "rock": 3, "bark": 4, "metal": 5, "linen": 6, "leafy": 7, "planks": 8, "scales": 9, "hide": 10, "plume": 11, "bone": 12, "steel": 13, "gilt": 14, "weave": 15}   # the last seven are bake-crafted.py's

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
    q = np.mod(p, 12).reshape(-1, 3); d, _ = _TREE.query(q, k=2, workers=1); return d[:, 0].astype(F32), d[:, 1].astype(F32)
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
# js/magic/signs.js, stroke for stroke
_arc = lambda cx, cy, r, a0, a1, n: [(cx + math.cos(a0 + (a1 - a0) * i / n) * r, cy + math.sin(a0 + (a1 - a0) * i / n) * r) for i in range(n + 1)]
SIGIL = dict(f=[[(0, -1), (.95, .75), (-.95, .75), (0, -1)]], w=[[(-.95, -.75), (.95, -.75), (0, 1), (-.95, -.75)]], a=[[(0, -1), (.95, .75), (-.95, .75), (0, -1)], [(-.6, .12), (.6, .12)]], e=[[(-.95, -.75), (.95, -.75), (0, 1), (-.95, -.75)], [(-.6, -.12), (.6, -.12)]], l=[[(0, -1), (0, 1)], [(-.87, -.5), (.87, .5)], [(-.87, .5), (.87, -.5)]], d=[_arc(0, 0, 1, -.95, -5.33, 10) + _arc(.42, 0, .82, 1.72, 4.56, 6)[1:]])
SIGN = dict(draw=[[(-.9, -.9), (0, 0), (.9, -.9)], [(-.9, 0), (0, .9), (.9, 0)]], lance=[[(0, -1), (.4, 0), (0, 1), (-.4, 0), (0, -1)]], dome=[[(-.95, .55)] + _arc(0, .5, .95, math.pi, 2 * math.pi, 6) + [(.95, .55), (-.95, .55)]], many=[[(q, -.9), (q, .9)] for q in (-.8, 0, .8)], wall=[[(-.9, q), (.9, q)] for q in (-.8, 0, .8)], edge=[_arc(-.55, 0, 1.05, -1.2, 1.2, 6)], around=[[(-.8, -.8), (.8, -.8), (.8, .8), (-.8, .8), (-.8, -.8)]], vessel=[[(-.85, -.95), (0, .05), (0, .95)], [(.85, -.95), (0, .05)]])
class Clay:
    def __init__(s, joints, parent, vox=0.014, lods=(5200, 1500), soft=0.05):
        s.J, s.P, s.vox, s.lods, s.soft, s.prims, s.cuts, s.hard = [list(map(float, j)) for j in joints], list(parent), vox, lods, soft, [], [], []
    def _p(s, **o):
        d = dict(c=0x888888, k=0.03, m="leather", rel=None, amp=0, freq=10, glow=0, shine=0.12); d.update(o); d["c"] = hexc(d["c"]); return d
    def rc(s, a, b, ra, rb, bone, bone2=None, **o): s.prims.append(s._p(t="rc", a=V(*a), b=V(*b), ra=ra, rb=rb, bone=bone, bone2=bone if bone2 is None else bone2, **o)); return s
    def el(s, c, r, bone, /, e=None, **o): s.prims.append(s._p(t="el", a=V(*c), r=V(*r), R=rot(e) if e else None, bone=bone, bone2=bone, **o)); return s
    def bx(s, c, r, bone, /, rd=0.02, e=None, **o): s.prims.append(s._p(t="bx", a=V(*c), r=V(*r), rd=rd, R=rot(e) if e else None, bone=bone, bone2=bone, **o)); return s
    def add(s, at, parent): s.J.append(list(map(float, at))); s.P.append(parent); return len(s.J) - 1
    def path(s, pts, rs, bones, **o):
        for i in range(len(pts) - 1): s.rc(pts[i], pts[i + 1], rs[i], rs[i + 1], bones[i], bones[i + 1], **o)
        return s
    def cut(s, c, r, k=0.02, e=None, c_=0x3a1418, box=False): s.cuts.append(dict(t="bx" if box else "el", rd=0.01, a=V(*c), r=V(*r), R=rot(e) if e else None, k=k, c=hexc(c_))); return s
    # hard things: horns, claws, teeth, crowns. A bent tapering tube with a grain, or a sheet
    def horn(s, pts, r, bone, c=0xd8ccb0, tip=None, n=8, seg=4, shine=0.35, glow=0, m="bone", ridge=0.0, flat=1.0):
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
        if glow and m == "bone": m = "bare"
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
        q = -1 if c[0] < 0 else 1; s.ball((c[0] + q * r0 * 0.34, c[1] + r0 * 0.42, c[2] - r0 * 0.74), (r0 * 0.24, r0 * 0.26, r0 * 0.2), bone, 0xffffff, 0.75, 1.0, 5)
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

    def wire(s, pts, r, bone, c, glow=0.0, n=4, seg=1, m="gilt", shine=0.7): return s.horn(pts, [r, r], bone, c=c, n=n, seg=seg, glow=glow, m="bare" if glow else m, shine=shine)
    def circle(s, at, R, bone, c, what="l", signs=("draw", "lance", "dome", "many"), face=(0, 0, -1), glow=0.85, r=None, up=(0, 1, 0), lift=None):
        """The game's own grammar, standing free or laid on a skin: a ring, what is in it, and the signs round it saying how. lift(x, y): how far out each point lies."""
        r = r or R * 0.035; Z = V(*face); Z /= np.linalg.norm(Z); X = np.cross(V(*up), Z); X /= np.linalg.norm(X) + 1e-9; Y = np.cross(Z, X); lift = lift or (lambda x, y: 0)
        P = lambda x, y: tuple(V(*at) + X * x + Y * y + Z * lift(x, y)); hoop = lambda q, w, n: s.wire([P(math.cos(i / n * 2 * math.pi) * q, math.sin(i / n * 2 * math.pi) * q) for i in range(n + 1)], w, bone, c, glow, seg=2 if n < 14 else 1)
        hoop(R, r, 22); hoop(R * 0.46, r * 0.75, 12); put = lambda G, x, y, k, w: [s.wire([P(x + u * k, y - v * k) for u, v in q], w, bone, c, glow, n=3) for q in G]; put(SIGIL[what], 0, 0, R * 0.27, r * 0.7)
        for i, k in enumerate(signs): a = math.pi / 2 + i / len(signs) * 2 * math.pi; put(SIGN[k], math.cos(a) * R * 0.73, math.sin(a) * R * 0.73, R * 0.14, r * 0.6)
        return s

    # -- solid
    def _d(s, p, P):
        if p["t"] == "rc":
            a, b, ra, rb = p["a"], p["b"], p["ra"], p["rb"]; ab = b - a; L = float(ab @ ab) + 1e-9; t = np.clip(((P - a) @ ab) / L, 0, 1); return np.linalg.norm(P - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t), t
        q = P - p["a"]; q = q @ p["R"] if p["R"] is not None else q; r = p["r"]
        if p["t"] == "bx": q = np.abs(q) - (r - p["rd"]); return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - p["rd"], None
        k0 = np.linalg.norm(q / r, axis=-1); k1 = np.linalg.norm(q / (r * r), axis=-1); return k0 * (k0 - 1) / np.maximum(k1, 1e-6), None
    def _box(s, p, m):
        if p["t"] == "rc": r = max(p["ra"], p["rb"]) + m; return np.minimum(p["a"], p["b"]) - r, np.maximum(p["a"], p["b"]) + r
        r = float(np.linalg.norm(p["r"]) if p["t"] == "bx" else p["r"].max()) + m if p["R"] is not None else p["r"] + m; return p["a"] - r, p["a"] + r
    def mesh(s):
        vx = s.vox; pad = max(0.06, vx * 12); lo = np.min([s._box(p, pad)[0] for p in s.prims], 0); hi = np.max([s._box(p, pad)[1] for p in s.prims], 0); n = np.ceil((hi - lo) / vx).astype(int) + 1
        ax = [lo[i] + np.arange(n[i], dtype=F32) * vx for i in range(3)]; D = np.full(n, max(0.5, vx * 19), F32)   # room round it, or its own shade is guessed wrong at the edge
        def part(p, m):
            a, b = s._box(p, m); i0 = np.maximum(((a - lo) / vx).astype(int), 0); i1 = np.minimum(np.ceil((b - lo) / vx).astype(int) + 1, n); sl = tuple(slice(i0[i], i1[i]) for i in range(3)); return sl, np.stack(np.meshgrid(*[ax[i][sl[i]] for i in range(3)], indexing="ij"), -1)
        def lay(D, prims):
            for p in prims: k = p["k"]; sl, P = part(p, max(k + 0.05, vx * 11)); d, _ = s._d(p, P); o = D[sl]; h = np.maximum(k - np.abs(o - d), 0) / k; D[sl] = np.minimum(o, d) - h * h * h * k / 6
            return D
        low = {0, 1, 2, 11, 12, 13, 14, 15, 16}; two = len(s.J) >= 22 and s.P[:17] == HP[:17]
        if two and any(p["bone"] in low for p in s.prims) and any(p["bone"] in (6, 9) for p in s.prims):                                     # the belly and legs are cut back from whatever arm hangs against them, and joined to the chest only where there is none
            far = D; B_ = lay(far.copy(), [p for p in s.prims if p["bone"] in low]); U_ = lay(far.copy(), [p for p in s.prims if p["bone"] not in low]); A_ = lay(far.copy(), [p for p in s.prims if 5 <= p["bone"] <= 10]); rough = max(p["amp"] for p in s.prims if 5 <= p["bone"] <= 10); gap = vx * 1.6 + rough * 1.8; A_ = A_ + np.clip((ax[1][None, :, None] - (s.J[5][1] - 0.13)) / 0.05, 0, 1) * 0.5              # above the armpit they are one flesh
            B_ = np.maximum(B_, gap - A_); k = 0.06 * np.clip((A_ - gap) / 0.06, 0, 1) + 1e-4; h = np.maximum(k - np.abs(B_ - U_), 0) / k; D = np.minimum(B_, U_) - h * h * h * k / 6; del far, B_, U_, A_
        else: D = lay(D, s.prims)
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
        worn = np.clip(1 + smp(D, v - N * 4 * vx) / (4 * vx), 0, 1)                                                                          # how thin it is under the skin: ridges and edges
        v = v + lo; return v, f, N, np.clip(ao, 0.22, 1), worn
    def _weights(s, P):
        ds, ts = [], []
        for p in s.prims: d, t = s._d(p, P); ds.append(d); ts.append(t)
        d = np.stack(ds, 1); m = d.min(1, keepdims=True); w = np.exp(-(d - m) / 0.012); w /= w.sum(1, keepdims=True); return w, d - m, ts
    def bake(s, name, tone=None):
        v, f, N, ao, worn = s.mesh(); W, dm, ts = s._weights(v)
        if len(s.J) >= 22 and s.P[:17] == HP[:17]:                                                                                          # every bit of skin belongs to the arm or to the body, never to the nearer of the two
            bn = np.array([p["bone"] for p in s.prims]); arm, low = (bn >= 5) & (bn <= 10), np.isin(bn, [0, 1, 2, 11, 12, 13, 14, 15, 16])
            if arm.any() and low.any(): da = np.stack([s._d(p, v)[0] for p, a in zip(s.prims, arm) if a], 1).min(1); under_ = v[:, 1] < s.J[5][1] - 0.1; on = da < s.vox * 0.85 + max(p["amp"] for p, a in zip(s.prims, arm) if a); dm = dm.copy(); dm[np.ix_(under_ & on, low)] += 9; dm[np.ix_(under_ & ~on, arm)] += 9; dm = dm - dm.min(1, keepdims=True); W = np.exp(-dm / 0.012); W /= W.sum(1, keepdims=True)
        C = W @ np.stack([p["c"] for p in s.prims]); g = W @ np.array([p["glow"] for p in s.prims], F32); sh = W @ np.array([p["shine"] for p in s.prims], F32); mi = np.array([MAT[p["m"]] for p in s.prims])[W.argmax(1)]
        for p in s.cuts: d, _ = s._d(p, v); k = np.clip(1 - np.maximum(d, 0) / 0.014, 0, 1)[:, None]; C = C * (1 - k) + p["c"] * k; mi = np.where(k[:, 0] > 0.6, 0, mi)
        if tone: C = tone(v, N, C, ao)
        # the painter's half: blood and cold in the skin, light from above, hollows gone violet and not grey, and every ridge a little rubbed
        fq = 0.05 / s.vox; hue = (fbm(v * 1.3 * fq + 3) - 0.47)[:, None] * V(0.5, 0.06, -0.42); hi = (v[:, 1] - v[:, 1].min()) / (np.ptp(v[:, 1]) + 1e-6); C = C * (1 + hue) * (0.86 + 0.26 * fbm(v * 1.8 * fq)[:, None]) * (0.9 + 0.17 * hi[:, None]); a_ = ao[:, None]
        C = C * (V(0.46, 0.36, 0.48) * (1 - a_) + a_) * 1.05; wn = worn[:, None] * (1 - np.clip(g, 0, 1)[:, None]); C = C * (1 + 0.55 * wn) + 0.035 * wn; B = np.zeros((len(v), len(s.J)), F32); w = np.exp(-dm / s.soft)
        for i, p in enumerate(s.prims):
            t = ts[i]; t = np.zeros(len(v), F32) if t is None else np.clip((t - 0.25) / 0.5, 0, 1); B[:, p["bone"]] += w[:, i] * (1 - t); B[:, p["bone2"]] += w[:, i] * t
        if len(s.J) >= 22 and s.P[:17] == HP[:17]:                                                                                          # an arm lying against a belly is not part of it
            d = B[:, :22].argmax(1); no = lambda on, bones: B.__setitem__(np.ix_(np.isin(d, on), bones), 0); no([0, 1, 3, 4], [5, 6, 7, 8, 9, 10]); no([2], [6, 7, 9, 10]); no([5, 8], [0, 1]); no([6, 7, 9, 10], [0, 1, 2, 3, 4, 11, 12, 13, 14, 15, 16]); no([11, 12, 13, 14, 15, 16], [5, 6, 7, 8, 9, 10]); u = np.isin(d, [6, 7, 9, 10]); w_ = np.isin(d, [0, 1, 2, 11, 12, 13, 14, 15, 16]); f = f[~(u[f].any(1) & w_[f].any(1))]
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
    out = 0.022 + max(0, belly - 0.4) * 0.07 + max(0, bulk - 1.05) * 0.2
    for s, a in ((-1, 5), (1, 8)): J[a] = [s * W, 1.367 - hunch * 0.02, 0.005 - hunch * 0.03]; J[a + 1] = [s * (W + 0.03 * arm + out * 0.75), 1.108 - reach * 0.45, 0.01 - hunch * 0.02]; J[a + 2] = [s * (W + 0.045 * arm + out), 0.87 - reach, -hunch * 0.03]
    dy = J[4][1] - 1.468; J[20] = [0, 1.653 + dy, 0.108 + J[4][2]]; J[21] = [0, 1.371 + dy, 0.184 + J[4][2]]
    m = Clay(J, HP, vox, lods); S = dict(c=sk, m=o.get("m", "hide"), rel=o.get("rel", "hide"), amp=o.get("amp", 0.004), freq=o.get("freq", 14), shine=o.get("shine", 0.14)); b = bulk
    m.el((0, 0.95, 0.01), (0.128 * hip * b, 0.1, 0.1 * b), 0, k=0.05, **S).el((0, 1.07, 0), (0.115 * b, 0.12, 0.09 * b), 1, k=0.07, **S).el((0, 1.25, 0.008), (0.15 * b * chest, 0.16, 0.112 * b * chest), 2, k=0.07, **S)
    if belly: m.el((0, 1.06, -0.05 * belly), (0.14 * b + 0.09 * belly, 0.15 + 0.05 * belly, 0.11 * b + 0.13 * belly), 1, k=0.08, **S)
    else:
        for s in (-1, 1):
            for y in (1.0, 1.06, 1.12): m.el((s * 0.033 * b, y, -0.078 * b), (0.03 * b, 0.027, 0.022), 1, k=0.018, **S)
    m.rc((0, 1.33, 0.02), J[4], 0.075 * b, 0.062 * b, 2, 4, k=0.06, **S)
    for s, A, L in ((-1, 5, 11), (1, 8, 14)):
        X = lambda p: (p[0] * s, p[1], p[2]); sj, ej, hj = J[A], J[A + 1], J[A + 2]; q = 0.05 * arm * b
        m.el((s * 0.066 * b * chest, 1.288, -0.08 * b * chest), (0.082 * b, 0.062, 0.032 * b), 2, e=(0, s * 0.25, s * 0.15), k=0.045, **S)              # pectoral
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


# ================================================================ dress: what a two-legged thing puts on
HIDE, IRON, BRASS, BONE, ROPE = dict(m="leather", rel="hide", amp=0.003, freq=22, shine=0.1), dict(m="steel", rel="hide", amp=0.002, freq=18, shine=0.7), dict(m="gilt", shine=0.8), dict(m="bone", rel="hide", amp=0.002, freq=20, shine=0.25), dict(m="weave", shine=0.02)
def ring(m, c, rx, rz, r, bone, /, n=14, tilt=0.0, k=0.012, span=(0, 1), **o):
    q = [(c[0] + math.sin((span[0] + (span[1] - span[0]) * i / n) * 2 * math.pi) * rx, c[1] + math.cos((span[0] + (span[1] - span[0]) * i / n) * 2 * math.pi) * tilt, c[2] + math.cos((span[0] + (span[1] - span[0]) * i / n) * 2 * math.pi) * rz) for i in range(n + 1)]
    for a, b in zip(q, q[1:]): m.rc(a, b, r, r, bone, k=k, **o)
    return m
def kilt(m, J, b, c, c2, /, y0=0.98, y1=0.62, n=11, w=0.05, flare=1.25, side=(11, 14), at=(0, 0), **o):
    """Strips from the belt, each hung from a hip and then a thigh: a skirt that lets the knees through."""
    rnd = np.random.default_rng(n); mm = o.get("m", "leather")
    for i in range(n):
        a = i / n * 2 * math.pi; g = 0 if abs(math.sin(a)) < 0.34 else (side[0] if math.sin(a) < 0 else side[1]); y = y1 + rnd.random() * 0.07 + (0.02 if g else -0.04); h = w * 0.52 / 0.13 / b * 1.25; col = mix(c, c2, rnd.random() * 0.8); rows = []; lift = 0.006 * (i % 2)
        for u in (-1, 0, 1):
            x, z = math.sin(a + u * h * 0.5), math.cos(a + u * h * 0.5); f = lambda t: 1 + (flare - 1) * t; q = [(0, y0 + 0.008), (0.35, y0 + (y - y0) * 0.35), (0.7, y0 + (y - y0) * 0.72), (1, y + (0.035 if u else -0.012) + rnd.random() * 0.02)]; r = 1 + (0.1 if u == 0 else 0); rows.append([(at[0] + x * (0.128 * b * f(t) * r + lift), Y, at[1] + z * (0.108 * b * f(t) * r + lift)) for t, Y in q])
        m.sheet(rows, [[0, 0, g, g]] * 3, col, mix(col, 0x1a1410, 0.45), m=mm, thick=0.006, sub=1, shine=0.04 if mm != "steel" else 0.5)
    return m
def straps(m, b, c, /, z=0.1, **o):
    o = dict(HIDE, **o); q = [(-0.13, 1.4, -0.05), (-0.07, 1.31, -z - 0.02), (0.02, 1.2, -z - 0.03), (0.1, 1.08, -z + 0.01), (0.13, 1.0, -0.03)]; m.path([(x * b, y, zz * b) for x, y, zz in q], [0.017] * 5, [2, 2, 2, 1, 0], k=0.008, c=c, **o); q = [(-0.13, 1.4, 0.02), (-0.06, 1.33, z + 0.01), (0.04, 1.18, z + 0.02), (0.13, 1.02, 0.03)]; return m.path([(x * b, y, zz * b) for x, y, zz in q], [0.017] * 4, [2, 2, 2, 0], k=0.008, c=c, **o)
def bracers(m, J, arm, b, c, /, **o):
    o = dict(HIDE, **o)
    for A in (6, 9): e, h = V(*J[A]), V(*J[A + 1]); p = lambda t: tuple(e + (h - e) * t); r = 0.05 * arm * b; m.rc(p(0.42), p(0.86), r * 0.98, r * 0.8, A, c=c, k=0.006, **o); m.rc(p(0.4), p(0.46), r * 1.08, r * 1.06, A, c=mix(c, 0, 0.35), k=0.005, **o); m.rc(p(0.82), p(0.87), r * 0.92, r * 0.92, A, c=mix(c, 0, 0.35), k=0.005, **o)
    return m
def greaves(m, J, leg, b, c, /, **o):
    o = dict(HIDE, **o)
    for A in (12, 15): e, h = V(*J[A]), V(*J[A + 1]); p = lambda t: tuple(e + (h - e) * t); r = 0.068 * leg * b; m.rc(p(0.1), p(0.82), r * 1.0, r * 0.74, A, c=c, k=0.008, **o)
    return m
def pauldron(m, J, A, r, c, /, spikes=0, layers=2, **o):
    o = dict(IRON, **o); s = -1 if A == 5 else 1; x, y, z = J[A]
    for i in range(layers): m.el((x + s * r * (0.1 + 0.22 * i), y + r * (0.42 - 0.42 * i), z), (r * (1.0 - 0.06 * i), r * 0.52, r * (1.12 - 0.08 * i)), A, e=(0, 0, -s * (0.45 + 0.2 * i)), c=mix(c, 0, 0.18 * i), k=0.006, **o)
    for i in range(spikes): a = (i - (spikes - 1) / 2) * 0.7; m.horn([(x + s * r * 0.45, y + r * 0.75, z + a * r * 0.9), (x + s * r * 0.85, y + r * 1.3, z + a * r * 1.1), (x + s * r * 1.05, y + r * 1.85, z + a * r * 1.2)], r * 0.17, A, c=0xb8ac90, tip=0xe8dcc0, n=7)
    return m
def head(m, S, J, hs=1.0, jaw=1.0, nose=0.03, hook=0.0, ears=0.0, earup=0.05, brow=1.0, muzzle=0.0, eye=0xffc83a, slit=0x1a1008, tusk=0.0, fang=0.0, eyes=1.0, lips=None, tint=None, wide=1.0):
    """A goblin's, an orc's, an ogre's: skull, brow, cheek, jaw, with sockets and a mouth cut in."""
    H = J[4]; P = lambda x, y, z: (H[0] + x * hs * wide, H[1] + y * hs, H[2] + z * hs); R = lambda *r: tuple(q * hs for q in r); T = dict(S); T.update(freq=S["freq"] * 1.6, amp=S["amp"] * 0.55); dk = dict(T, c=mix(S["c"], 0x2a1a20, 0.28)); lip = dict(T, c=lips if lips else mix(S["c"], 0x6a2a2a, 0.35))
    m.el(P(0, 0.135, 0.012), R(0.082 * wide, 0.085, 0.1), 4, k=0.04 * hs, **T).el(P(0, 0.05, -0.032 - muzzle * 0.4), R(0.058 * jaw, 0.045, 0.066 + muzzle * 0.5), 4, k=0.03 * hs, **T).rc(P(-0.036 * jaw, 0.026, -0.07 - muzzle), P(0.036 * jaw, 0.026, -0.07 - muzzle), 0.026 * hs * jaw, 0.026 * hs * jaw, 4, k=0.025 * hs, **T)
    if muzzle: m.el(P(0, 0.07, -0.08 - muzzle * 0.6), R(0.04 * jaw, 0.03, 0.04 + muzzle * 0.6), 4, k=0.025 * hs, **T)
    for s in (-1, 1):
        m.el(P(s * 0.05, 0.088, -0.055), R(0.027, 0.022, 0.033), 4, k=0.02 * hs, **T).rc(P(s * 0.07, 0.15, -0.062), P(s * 0.014, 0.128, -0.098), 0.0175 * hs * brow, 0.017 * hs * brow, 4, k=0.018 * hs, **dk)
    m.rc(P(0, 0.132, -0.09), P(0, 0.082 - hook * 0.5, -0.1 - muzzle - nose), 0.013 * hs, (0.016 + nose * 0.18) * hs, 4, k=0.014 * hs, **T)
    if hook: m.rc(P(0, 0.082 - hook * 0.5, -0.1 - muzzle - nose), P(0, 0.07 - hook, -0.095 - muzzle - nose * 0.8), (0.015 + nose * 0.15) * hs, 0.01 * hs, 4, k=0.01 * hs, **T)
    for s in (-1, 1):
        m.el(P(s * 0.019, 0.078, -0.098 - muzzle), R(0.012, 0.0095, 0.013), 4, k=0.008 * hs, **T); m.cut(P(s * 0.035, 0.112, -0.103), R(0.0205, 0.0125, 0.021), k=0.012 * hs, e=(0, 0, s * 0.3), c_=mix(S["c"], 0x1a0c10, 0.7)); m.eye(P(s * 0.036, 0.1115, -0.081), R(0.0175 * eyes, 0.0165 * eyes, 0.0145), 4, eye, slit)
        if ears:
            m.path([P(s * 0.076, 0.105, 0.0), P(s * (0.085 + ears * 0.35), 0.118 + earup * 0.4, 0.016), P(s * (0.08 + ears * 0.7), 0.122 + earup * 0.8, 0.03), P(s * (0.075 + ears), 0.12 + earup * 1.3, 0.05)], [0.021 * hs, 0.031 * hs, 0.021 * hs, 0.004 * hs], [4] * 4, k=0.016 * hs, **T); m.cut(P(s * (0.085 + ears * 0.42), 0.12 + earup * 0.45, -0.012), R(0.02 + ears * 0.22, 0.013, 0.014), k=0.01 * hs, e=(0, 0, s * math.atan2(earup * 1.1, ears)), c_=mix(S["c"], 0xc06a5a, 0.55))
    m.cut(P(0, 0.044, -0.092 - muzzle), R(0.046 * jaw, 0.0085, 0.034), k=0.008 * hs, c_=0x3a1014); y = 0.052 if fang else 0.05
    if fang: teeth(m, 4, [P(x * jaw, y, -0.096 - muzzle + abs(x) * 0.7) for x in (-0.034, -0.02, -0.007, 0.007, 0.02, 0.034)], fang * hs, c=0xe0d0a0)
    if tusk:
        for s in (-1, 1): m.horn([P(s * 0.034 * jaw, 0.032, -0.088 - muzzle), P(s * 0.047 * jaw, 0.045 + tusk * 0.35, -0.108 - muzzle), P(s * 0.043 * jaw, 0.045 + tusk, -0.1 - muzzle)], 0.0115 * hs, 4, c=0xd8c898, tip=0xf4ead0, n=7)
    return P
def mane(m, bone, pts, h, r, c, c2, back=0.5, spread=0.3, m_="fur", n=2, seed=3):
    """Locks: hard wedges in a drift, laid one over the next."""
    q = np.random.default_rng(seed)
    for p in pts:
        for i in range(n): a = (q.random() - 0.5) * 2 * spread; b = back * (0.7 + 0.6 * q.random()); l = h * (0.7 + 0.6 * q.random()); o = (q.random() - 0.5) * r; m.horn([(p[0] + o, p[1], p[2]), (p[0] + o + a * l * 0.5, p[1] + l * 0.6, p[2] + b * l * 0.4), (p[0] + o + a * l, p[1] + l * (1 - b * 0.35), p[2] + b * l * 1.15)], [r, r * 0.85, r * 0.1], bone, c=c, tip=c2, n=5, seg=2, shine=0.05, m=m_, flat=0.55)
    return m

BEASTS = {}
def beast(f): BEASTS[f.__name__] = f; return f

@beast
def goblin():
    sk = 0x6f9a48; m, S, J = biped(sk, sh=0.88, bulk=0.82, arm=0.95, leg=0.92, belly=0.35, reach=0.07, hunch=0.8, hand=1.5, foot=1.3, vox=0.0115, lods=(4600, 1300), amp=0.003); P = head(m, S, J, 1.5, jaw=0.95, nose=0.045, hook=0.022, ears=0.125, earup=0.05, eye=0xffd23a, fang=0.016, eyes=1.15)
    kilt(m, J, 0.95, 0x6a4a30, 0x3e2c22, y1=0.68, n=10); ring(m, (0, 0.985, 0.0), 0.127, 0.118, 0.018, 0, c=0x3a261a, **HIDE); m.el((0.0, 0.985, -0.128), (0.024, 0.022, 0.012), 0, c=0xa88a4a, k=0.006, **BRASS); straps(m, 0.86, 0x4a3222, z=0.115); bracers(m, J, 0.95, 0.82, 0x54402e); m.el((0.115, 0.93, -0.03), (0.04, 0.05, 0.035), 0, c=0x7a5a38, k=0.01, **HIDE)
    m.path([(-0.1, 1.41, -0.1), (0, 1.36, -0.155), (0.1, 1.41, -0.1), (0.09, 1.43, 0.0), (0, 1.42, 0.05), (-0.09, 1.43, 0.0), (-0.1, 1.41, -0.1)], [0.026] * 7, [2] * 7, k=0.018, c=0x8a3a2a, **ROPE); H = J[4]; [m.wire([(-0.3 + math.cos(a) * 0.016, H[1] + 0.21 + math.sin(a) * 0.02, H[2] + 0.03 + d) for a in np.linspace(0, 6.283, 9)], 0.0035, 4, 0xe0b050, m="gilt") for d in (0, 0.02)]; m.el((-0.165, 1.385, -0.005), (0.075, 0.04, 0.072), 5, e=(0, 0, 0.5), c=0x5e4630, k=0.006, **HIDE); m.circle((0.0, 1.27, -0.152), 0.032, 2, 0xc8a050, "f", (), glow=0, r=0.0032); return m.bake("goblin", pale(0xb8b86a, 0x3f6a34))
@beast
def hobgoblin():
    sk = 0x8a7a42; m, S, J = biped(sk, sh=1.1, bulk=1.08, arm=1.15, leg=1.02, reach=0.03, hunch=0.45, hand=1.2, foot=1.12, lods=(5200, 1400)); head(m, S, J, 1.18, jaw=1.12, nose=0.02, ears=0.085, earup=0.045, brow=1.2, eye=0xffa030, fang=0.012, tusk=0.02)
    m.el((0, 1.235, -0.005), (0.176, 0.155, 0.142), 2, c=0x5a5a60, k=0.01, **IRON).el((0, 1.07, -0.004), (0.146, 0.09, 0.122), 1, c=0x4a3a2e, k=0.01, **HIDE); ring(m, (0, 1.125, -0.003), 0.155, 0.128, 0.012, 1, c=0x9a7a44, **BRASS)
    for x in (-0.09, 0, 0.09): m.el((x, 1.28, -0.142 + abs(x) * 0.12), (0.011, 0.011, 0.009), 2, c=0xb09050, k=0.004, **BRASS)
    pauldron(m, J, 5, 0.098, 0x66666e, 2, 3); pauldron(m, J, 8, 0.098, 0x66666e, 0, 3); kilt(m, J, 1.12, 0x54382a, 0x7a2e26, y1=0.6, n=12, w=0.058); ring(m, (0, 0.985, 0.0), 0.15, 0.127, 0.024, 0, c=0x33241a, **HIDE); m.el((0, 0.985, -0.142), (0.034, 0.03, 0.014), 0, c=0xb08a48, k=0.006, **BRASS); bracers(m, J, 1.15, 1.08, 0x5e5e66, **{k: v for k, v in IRON.items()}); greaves(m, J, 1.06, 1.08, 0x4a3a30)
    H = J[4]; m.el((0, H[1] + 0.205, H[2] + 0.022), (0.103, 0.075, 0.122), 4, c=0x5c5c64, k=0.006, **IRON); ring(m, (0, H[1] + 0.185, H[2] + 0.016), 0.103, 0.12, 0.011, 4, c=0x9a7a44, **BRASS); m.horn([(0, H[1] + 0.26, H[2] - 0.03), (0, H[1] + 0.34, H[2] - 0.03), (0, H[1] + 0.4, H[2] + 0.03)], 0.022, 4, c=0x8a8a92, tip=0xd0d0d8, m="steel"); return m.bake("hobgoblin", pale(0xc0a868, 0x54482a))
@beast
def goblinShaman():
    sk = 0x7f9c72; m, S, J = biped(sk, sh=0.84, bulk=0.74, arm=0.86, leg=0.86, belly=0.2, reach=0.09, hunch=1.25, hand=1.55, foot=1.3, vox=0.0115, lods=(5000, 1400), amp=0.0035); P = head(m, S, J, 1.42, jaw=0.86, nose=0.06, hook=0.03, ears=0.11, earup=0.02, eye=0x7ff0c0, slit=None, fang=0.012); H = J[4]
    # a robe of moss and rag to the shin, a ruff of feathers, a stag's skull for a hat
    kilt(m, J, 1.02, 0x4e5a3a, 0x3a3228, y0=1.0, y1=0.36, n=15, w=0.062, flare=1.4, m="weave", rel="fur", amp=0.005); m.el((0, 1.15, -0.02), (0.135, 0.2, 0.125), 1, c=0x59603c, k=0.02, m="weave", rel="fur", amp=0.005, freq=12, shine=0); ring(m, (0, 1.0, -0.005), 0.132, 0.125, 0.014, 0, c=0xb09a6a, **ROPE)
    for i in range(16): a = i / 16 * 2 * math.pi; x, z = math.sin(a), math.cos(a); m.horn([(x * 0.09, 1.4, z * 0.09 - 0.05), (x * 0.17, 1.42, z * 0.17 - 0.05), (x * 0.235, 1.36 + 0.02 * (i % 2), z * 0.235 - 0.05)], [0.026, 0.024, 0.003], 2, c=0x3a4a5a if i % 3 else 0xb8a070, tip=0x1e2430 if i % 3 else 0xf0e8d0, n=5, seg=2, m="fur", flat=0.4, shine=0.1)
    for i in range(7): x = (i - 3) * 0.032; m.el((x, 1.345 - 0.012 * (3 - abs(i - 3)), -0.152 - 0.004 * (3 - abs(i - 3))), (0.013, 0.015, 0.012), 2, c=0xe0d4b0, k=0.003, **BONE)
    q = 1.42; m.el((0, H[1] + 0.205 * q, H[2] - 0.0), (0.1 * q * 0.86, 0.05 * q, 0.105 * q), 4, c=0xe0d6bc, k=0.008, **BONE).el((0, H[1] + 0.205 * q, H[2] - 0.13 * q), (0.036 * q, 0.026 * q, 0.07 * q), 4, c=0xd8ccb0, k=0.03, **BONE)
    for s in (-1, 1):
        m.cut((s * 0.052 * q, H[1] + 0.215 * q, H[2] - 0.085 * q), (0.02 * q, 0.017 * q, 0.02 * q), k=0.008, c_=0x2a2420); A = [(s * 0.05 * q, H[1] + 0.24 * q, H[2] + 0.03), (s * 0.13 * q, H[1] + 0.33 * q, H[2] + 0.05), (s * 0.17 * q, H[1] + 0.45 * q, H[2] + 0.0), (s * 0.14 * q, H[1] + 0.56 * q, H[2] - 0.05)]; m.horn(A, [0.017, 0.014, 0.01, 0.002], 4, c=0xb8a684, tip=0xf0e4c8, n=6)
        for a, d in ((1, (s * 0.09, 0.1, -0.03)), (2, (-s * 0.07, 0.09, -0.05)), (2, (s * 0.09, 0.06, 0.02))): m.horn([A[a], tuple(A[a][i] + d[i] * 0.6 for i in range(3)), tuple(A[a][i] + d[i] * 1.25 for i in range(3))], [0.01, 0.007, 0.0015], 4, c=0xb8a684, tip=0xf0e4c8, n=5, seg=2)
    bracers(m, J, 0.86, 0.74, 0x6a5a3a, m="weave"); h = J[10]                                                                            # the staff goes where the right hand goes
    m.path([(h[0], 0.12, h[2] - 0.05), (h[0] + 0.012, 0.7, h[2] - 0.045), (h[0] - 0.01, 1.2, h[2] - 0.055), (h[0] + 0.02, 1.62, h[2] - 0.05)], [0.014, 0.016, 0.016, 0.022], [10] * 4, c=0x5a4430, k=0.006, m="bark", rel="bark", amp=0.004, freq=20, shine=0)
    for i in range(5): a = i / 5 * 2 * math.pi; m.horn([(h[0] + 0.02, 1.6, h[2] - 0.05), (h[0] + 0.02 + math.sin(a) * 0.07, 1.68, h[2] - 0.05 + math.cos(a) * 0.07), (h[0] + 0.02 + math.sin(a) * 0.035, 1.8, h[2] - 0.05 + math.cos(a) * 0.035)], [0.013, 0.011, 0.002], 10, c=0x5a4430, tip=0x8a7450, n=5, seg=2, m="bark")
    m.ball((h[0] + 0.02, 1.71, h[2] - 0.05), (0.034, 0.044, 0.034), 10, 0x7ff0c0, glow=1.0); m.circle((h[0] + 0.02, 1.71, h[2] - 0.05), 0.098, 10, 0xb09a5a, "w", (), glow=0, r=0.006); return m.bake("goblinShaman", pale(0xc4c890, 0x46603c))
@beast
def goblinKing():
    sk = 0x7a9440; m, S, J = biped(sk, sh=1.16, bulk=1.22, arm=1.12, leg=1.05, belly=1.15, reach=0.05, hunch=0.5, hand=1.45, foot=1.3, vox=0.0115, lods=(8200, 1900), amp=0.004); head(m, S, J, 1.55, jaw=1.3, nose=0.05, hook=0.012, ears=0.14, earup=0.03, brow=1.15, eye=0xffc020, fang=0.016, tusk=0.03, wide=1.06); H = J[4]; q = 1.55
    m.el((0, H[1] + 0.0, H[2] - 0.02), (0.13, 0.055, 0.1), 3, k=0.04, **S)                                                                  # chins
    ring(m, (0, H[1] + 0.205 * q, H[2] + 0.012 * q), 0.094 * q, 0.098 * q, 0.02, 4, n=18, c=0xd8a83a, **BRASS); ring(m, (0, H[1] + 0.232 * q, H[2] + 0.012 * q), 0.093 * q, 0.097 * q, 0.012, 4, n=18, c=0xb88a2c, **BRASS)
    for i in range(9): a = i / 9 * 2 * math.pi; x, z = math.sin(a) * 0.092 * q, math.cos(a) * 0.096 * q + H[2] + 0.012 * q; t = 1.35 if i % 2 == 0 else 0.8; m.horn([(x, H[1] + 0.225 * q, z), (x * 1.08, H[1] + 0.225 * q + 0.06 * t, z * 1.0), (x * 1.16, H[1] + 0.225 * q + 0.125 * t, z)], [0.024, 0.018, 0.003], 4, c=0xe0b040, tip=0xffe08a, n=6, m="gilt", shine=0.9, flat=0.6); (m.ball((x * 1.04, H[1] + 0.207 * q, H[2] + 0.012 * q + (z - H[2] - 0.012 * q) * 1.15), 0.013, 4, (0xd8384a, 0x3aa0d8, 0x58c060)[i % 3], glow=0.35) if i % 2 == 0 else None)
    # ermine that used to be a rug
    for i in range(22): a = (i / 21 * 1.5 - 0.75) * math.pi + math.pi * 0; x, z = math.sin(a), math.cos(a); m.el((x * 0.225, 1.405 - 0.02 * abs(x), z * 0.15 + 0.02), (0.052, 0.045, 0.05), 2, c=0xe8e0cc if i % 4 else 0x2a2428, k=0.018, m="fur", rel="fur", amp=0.008, freq=14, shine=0)
    m.sheet([[(x * 0.21, 1.4, 0.13), (x * 0.25, 1.12, 0.25 + 0.02 * (i % 2)), (x * 0.29, 0.75, 0.24 + 0.035 * (i % 2)), (x * 0.33, 0.34, 0.27 + 0.05 * (i % 2))] for i, x in enumerate((-1, -0.66, -0.33, 0, 0.33, 0.66, 1))], [[2, 17, 18, 19]] * 7, 0x8a2430, 0x5a1622, m="weave", thick=0.008)
    kilt(m, J, 1.5, 0x7a2c30, 0xb08a3a, y1=0.6, n=13, w=0.07, m="weave"); ring(m, (0, 0.965, -0.045), 0.212, 0.2, 0.026, 0, n=18, c=0x3a261a, **HIDE); m.el((0, 0.955, -0.25), (0.055, 0.045, 0.02), 0, c=0xe0b040, k=0.006, **BRASS); m.ball((0, 0.955, -0.268), (0.026, 0.022, 0.012), 0, 0xd8384a, glow=0.3); bracers(m, J, 1.12, 1.22, 0xc89838, **{k: v for k, v in BRASS.items()}); greaves(m, J, 1.05, 1.22, 0x5a4030)
    q = [(-0.13, 1.36, -0.12), (-0.07, 1.27, -0.18), (0, 1.235, -0.2), (0.07, 1.27, -0.18), (0.13, 1.36, -0.12)]; m.path(q, [0.014] * 5, [2] * 5, c=0xe0b040, k=0.005, **BRASS); m.el((0, 1.2, -0.205), (0.036, 0.04, 0.014), 2, c=0xe0b040, k=0.005, **BRASS); return m.bake("goblinKing", pale(0xc8c878, 0x466a2c))
def orcish(name, sk, belly, back, paint_, **k):
    big = name != "orc"; m, S, J = biped(sk, sh=1.3 if big else 1.24, bulk=1.3 if big else 1.2, arm=1.36 if big else 1.26, leg=1.14, reach=0.06, hunch=0.62, chest=1.1, hand=1.28, foot=1.12, hip=0.98, vox=0.012, lods=(7600, 1800) if big else (5600, 1500), amp=0.0042); head(m, S, J, 1.2, jaw=1.34, nose=0.012, ears=0.055, earup=0.03, brow=1.35, muzzle=0.006, eye=0xff5a2a if big else 0xffa02a, tusk=0.045 if big else 0.036, fang=0.008, eyes=0.86); H = J[4]
    # topknot, scars, war paint
    pts = [(0, H[1] + 0.245 - 0.02 * i, H[2] - 0.03 + 0.045 * i) for i in range(4)]; mane(m, 4, pts, 0.17 if big else 0.13, 0.024, 0x1e1a1c, 0x4a3a34 if not big else paint_, back=1.2, spread=0.25, n=3); m.el((0, H[1] + 0.25, H[2] + 0.02), (0.03, 0.022, 0.032), 4, c=0x7a5a38, k=0.006, **HIDE)
    kilt(m, J, 1.25, 0x5a4230, 0x3a2a22, y1=0.55, n=13, w=0.066, m="fur", rel="fur", amp=0.007, freq=12); ring(m, (0, 0.985, 0.0), 0.165, 0.138, 0.028, 0, c=0x2e2018, **HIDE); m.el((0, 0.98, -0.155), (0.045, 0.04, 0.018), 0, c=0xd8ccb0, k=0.006, **BONE)
    for s in (-1, 1): m.cut((s * 0.017, 0.985, -0.172), (0.01, 0.01, 0.012), k=0.004, c_=0x1e1614)
    straps(m, 1.24, 0x3a281c, z=0.108); bracers(m, J, 1.36 if big else 1.26, 1.24, 0x4a3426); greaves(m, J, 1.14, 1.22, 0x4e3a2a, m="fur", rel="fur", amp=0.006)
    sides = (5, 8) if big else (5,)
    for A in sides: pauldron(m, J, A, 0.125 if big else 0.112, 0x54545c if big else 0x5a4636, 3, 3, m="steel" if big else "leather")
    if big:                                                                                                                                 # a necklace of everyone who said it could not be two of them
        for i in range(9): x = (i - 4) * 0.036; y = 1.33 - 0.01 * (4 - abs(i - 4)); m.horn([(x, y, -0.166 + abs(x) * 0.28), (x, y - 0.03, -0.176 + abs(x) * 0.28), (x * 1.05, y - 0.056, -0.17 + abs(x) * 0.28)], 0.0105, 2, c=0xd8c898, tip=0xf4ead0, n=5, seg=2)
    base = pale(belly, back); W = hexc(paint_)
    def tone(v, N, C, ao):
        C = base(v, N, C, ao)
        if not big: return C
        y, x = v[:, 1] - H[1], np.abs(v[:, 0]); u = ((x > 0.012) & (x < 0.03) & (y > 0.0) & (y < 0.24) & (v[:, 2] < H[2])) | ((np.abs(np.mod(v[:, 1] * 14 + x * 5, 1) - 0.5) < 0.16) & (v[:, 1] > 1.12) & (v[:, 1] < 1.36) & (x > 0.2)) | ((np.abs(np.mod(v[:, 1] * 12 - x * 9, 1) - 0.5) < 0.13) & (v[:, 1] > 1.16) & (v[:, 1] < 1.34) & (v[:, 2] < -0.07)); g = np.abs(C[:, 1] - C[:, 0]) > 0.03; u = (u & g)[:, None] * 0.78; return C * (1 - u) + W * u
    return m.bake(name, tone)
@beast
def orc(): return orcish("orc", 0x66794c, 0xa8a878, 0x36482e, 0x8a2a22)
@beast
def twinOrc(): return orcish("twinOrc", 0x6a7a6a, 0xa0a890, 0x343e3a, 0xb82e24)
# ---------------------------------------------------------------- wings, tails
def wing_skin(m, side, S, pts, tips, tail, bones, c, c2, r=0.05, claw=0xd8ccb0, scallop=0.32, thick=0.008):
    """A bat's or a dragon's: arm, forearm, fingers, and skin between. pts: shoulder, elbow, wrist; tips: finger ends from the leading one back; tail: where the skin comes back to the body."""
    X = lambda p: (p[0] * side, p[1], p[2]); a, b, w = pts; A, B, T = bones; lerp = lambda p, q, t: tuple(p[i] + (q[i] - p[i]) * t for i in range(3))
    m.rc(X(a), X(b), r * 1.5, r * 0.95, A, B, k=r * 0.8, **S).rc(X(b), X(w), r * 0.95, r * 0.62, B, T, k=r * 0.6, **S); m.horn([X(w), X(lerp(w, tips[0], -0.07)), X((w[0] + 0.02, w[1] + r * 3.6, w[2] - r * 2.6))], r * 0.5, T, c=claw, n=6, seg=2)
    rows, bs = [], []
    for t in tips: mid = lerp(w, t, 0.5); mid = (mid[0], mid[1] + r * 1.6, mid[2]); m.path([X(w), X(mid), X(t)], [r * 0.5, r * 0.32, r * 0.1], [T, T, T], k=r * 0.3, **S); rows.append([X(w), X(lerp(w, mid, 0.66)), X(lerp(mid, t, 0.33)), X(t)]); bs.append([T] * 4)
    e = lerp(tips[-1], tail, 0.55); rows.append([X(b), X(lerp(b, e, 0.33)), X(lerp(b, e, 0.66)), X(e)]); bs.append([B, B, B, B]); rows.append([X(a), X(lerp(a, tail, 0.33)), X(lerp(a, tail, 0.66)), X(tail)]); bs.append([A, A, A, A]); m.sheet(rows, bs, c, c2, m="rock" if S.get("m") == "rock" else "hide", thick=thick, scallop=scallop, sub=4, shine=0.12); return m
def wing_feather(m, side, S, pts, tip, bones, c, c2, c3, size=1.0, n=(6, 7, 8), layers=2):
    """Coverts over long quills, laid from the body out."""
    X = lambda p: (p[0] * side, p[1], p[2]); a, b, w = map(np.array, pts); t_ = np.array(tip); seg = [(a, b, bones[0]), (b, w, bones[1]), (w, t_, bones[2])]; r = 0.034 * size
    m.path([X(a), X(b), X(w), X(t_)], [r * 1.5, r * 1.1, r * 0.8, r * 0.3], [bones[0], bones[1], bones[2], bones[2]], k=0.03 * size, **S)
    for L in range(layers):
        for s, (p, q, bone) in enumerate(seg):
            for i in range(n[s]):
                u = (i + 0.5 + L * 0.4) / n[s]; o = p + (q - p) * min(u, 1); f = (s + u) / 3; ang = 0.1 + f ** 1.6 * 1.25; ln = size * (0.42 + 0.42 * f) * (1 if L == 0 else 0.5); d = np.array([math.sin(ang), -0.1 - 0.06 * L, math.cos(ang)]); d /= np.linalg.norm(d); y = 0.012 * size * (L * 2 - (i % 2) * 0.6); wd = 0.05 * size * (1.15 if L else 1)
                m.horn([X(o + [0, y, 0]), X(o + d * ln * 0.55 + [0, y + 0.01 * size, 0]), X(o + d * ln + [0, y - 0.02 * size, 0])], [wd * 0.6, wd, wd * 0.72, wd * 0.12], bone, c=(c if L else c2), tip=(c2 if L else c3), n=6, seg=3, shine=0.14, m="plume", flat=0.16)
    return m
def tufts(m, bone, pts, l, r, c, c2, d=(0, 0.2, 1), m_="fur", seed=1, spread=0.5, flat=0.6):
    q = np.random.default_rng(seed); d = V(*d) / np.linalg.norm(d)
    for p in pts: v = d + (q.random(3) - 0.5) * spread; v /= np.linalg.norm(v); p = V(*p); L = l * (0.7 + 0.6 * q.random()); m.horn([tuple(p - v * r * 0.4), tuple(p + v * L * 0.55 + V(0, 0.08 * L, 0)), tuple(p + v * L)], [r, r * 0.75, r * 0.08], bone, c=c, tip=c2, n=5, seg=2, shine=0.04, m=m_, flat=flat)
    return m

# ---------------------------------------------------------------- the small and many
@beast
def ratling():
    sk = 0x7a6252; m, S, J = biped(sk, sh=0.86, bulk=0.78, arm=0.82, leg=0.86, belly=0.3, reach=0.05, hunch=1.5, hand=1.3, foot=1.5, vox=0.013, lods=(1900, 700), amp=0.006, rel="fur", m="fur", shine=0.03, claw=0x2a2020); H = J[4]; q = 1.35; P = lambda x, y, z: (H[0] + x * q, H[1] + y * q, H[2] + z * q); T = dict(S)
    m.el(P(0, 0.1, 0), (0.08 * q, 0.08 * q, 0.1 * q), 4, k=0.05, **T).rc(P(0, 0.075, -0.07), P(0, 0.04, -0.2), 0.05 * q, 0.02 * q, 4, k=0.04, **T).el(P(0, 0.046, -0.218), (0.014 * q, 0.012 * q, 0.012 * q), 4, k=0.004, c=0xd88a8a, m="bare", shine=0.5); m.cut(P(0, 0.026, -0.17), (0.026 * q, 0.007 * q, 0.05 * q), k=0.01)
    for s in (-1, 1):
        m.el(P(s * 0.085, 0.175, 0.03), (0.055 * q, 0.06 * q, 0.014 * q), 4, e=(0.1, s * 0.3, 0), k=0.012, **T); m.cut(P(s * 0.087, 0.176, 0.012), (0.04 * q, 0.045 * q, 0.014 * q), e=(0.1, s * 0.3, 0), k=0.008, c_=0xc88078); m.ball(P(s * 0.042, 0.115, -0.085), 0.017 * q, 4, 0xff4a3a, glow=0.9, n=8); m.horn([P(s * 0.007, 0.03, -0.205), P(s * 0.007, 0.01, -0.21), P(s * 0.006, -0.012, -0.2)], 0.008 * q, 4, c=0xf0e4b8, n=5, seg=1)
        for i in range(2): m.horn([P(s * 0.02, 0.05, -0.19), P(s * 0.07, 0.055 - i * 0.02, -0.2), P(s * 0.12, 0.045 - i * 0.04, -0.18)], 0.003 * q, 4, c=0xd8c8b0, n=3, seg=1)
    t = [(0, 0.92, 0.1), (0, 0.72, 0.36), (0, 0.55, 0.68), (0, 0.6, 1.02)]; a = m.add(t[0], 0); b = m.add(t[1], a); c = m.add(t[2], b); m.path(t, [0.036, 0.026, 0.018, 0.005], [a, b, c, c], c=0xc88a80, m="bare", k=0.02, rel="hide", amp=0.004, freq=26, shine=0.2)
    kilt(m, J, 0.86, 0x5a4a6a, 0x3a3044, y1=0.64, n=8, w=0.06, m="weave"); m.el((0, 1.2, -0.02), (0.12, 0.15, 0.11), 1, c=0x5e4e6e, k=0.012, m="weave", shine=0); tufts(m, 4, [P(x * 0.03, 0.17, 0.03 + abs(x) * 0.01) for x in (-1, 0, 1)], 0.1, 0.022, 0x5a4638, 0x3a2c26); return m.bake("ratling", pale(0xb8a088, 0x4a382e))
@beast
def sapling():
    J = [(0, 0.42, 0), (0, 0.72, 0), (-0.1, 0.34, 0), (0.1, 0.34, 0), (-0.17, 0.56, 0), (0.17, 0.56, 0)]; m = Clay(J, [-1, 0, 0, 0, 0, 0], vox=0.012, lods=(1500, 600), soft=0.03); W = dict(c=0x7a5a3a, m="bark", rel="bark", amp=0.007, freq=13, shine=0.02)
    m.el((0, 0.46, 0), (0.15, 0.17, 0.14), 0, k=0.05, **W).el((0, 0.68, -0.005), (0.14, 0.14, 0.13), 1, k=0.06, **W).el((0, 0.62, -0.09), (0.1, 0.05, 0.05), 1, k=0.03, **W)
    for s in (-1, 1):
        m.path([(s * 0.09, 0.36, 0), (s * 0.13, 0.2, -0.03), (s * 0.12, 0.05, 0.0)], [0.055, 0.04, 0.035], [2 if s < 0 else 3] * 3, k=0.03, **W); B = 2 if s < 0 else 3; A = 4 if s < 0 else 5
        for d in ((0.1, -0.13), (0.0, -0.17), (0.13, -0.02), (0.02, 0.12)): m.horn([(s * 0.12, 0.05, 0), (s * (0.12 + d[0] * 0.5), 0.045, d[1] * 0.5), (s * (0.12 + d[0]), 0.004, d[1])], [0.026, 0.017, 0.004], B, c=0x6a4c32, tip=0x4a3424, n=5, seg=1, m="bark")
        m.path([(s * 0.13, 0.55, 0), (s * 0.27, 0.5, -0.07), (s * 0.33, 0.38, -0.16)], [0.036, 0.024, 0.016], [A] * 3, k=0.02, **W)
        for d in ((0.0, -0.12, -0.06), (0.06, -0.08, -0.09), (-0.05, -0.08, -0.09)): m.horn([(s * 0.33, 0.39, -0.155), (s * (0.33 + d[0] * 0.6), 0.39 + d[1] * 0.4, -0.155 + d[2] * 0.7), (s * (0.33 + d[0]), 0.39 + d[1], -0.155 + d[2])], [0.013, 0.01, 0.001], A, c=0x5a4230, tip=0x2e2018, n=4, seg=1, m="bark")
        m.cut((s * 0.055, 0.7, -0.13), (0.036, 0.03, 0.05), e=(0, 0, -s * 0.5), k=0.015, c_=0x1a120c); m.ball((s * 0.055, 0.698, -0.1), (0.02, 0.018, 0.014), 1, 0xffd860, glow=1.0, n=8)
    m.cut((0, 0.61, -0.14), (0.06, 0.02, 0.05), k=0.012, c_=0x1a120c); teeth(m, 1, [(x, 0.625, -0.128) for x in (-0.035, -0.012, 0.012, 0.035)], 0.024, c=0xc8a878)
    for i in range(11): a = i * 2.4; r = 0.03 + 0.006 * i; m.horn([(math.sin(a) * r, 0.79, math.cos(a) * r), (math.sin(a) * (r + 0.07), 0.93, math.cos(a) * (r + 0.07)), (math.sin(a) * (r + 0.2), 0.93 + 0.03 * (i % 3), math.cos(a) * (r + 0.2))], [0.012, 0.052, 0.046, 0.004], 1, c=0x4a8a3a, tip=0x9ad05a if i % 3 else 0xf0a040, n=5, seg=2, m="bare", shine=0.15, flat=0.2)
    return m.bake("sapling", pale(0xa8804e, 0x4e6a34))
def spiderish(name, sk, back, glow, big=0):
    J = [(0, 0.55, -0.1), (0, 0.6, 0.22), (-0.06, 0.45, -0.5), (0.06, 0.45, -0.5)]; P = [-1, 0, 0, 0]; legs = []
    for s in (-1, 1):
        for i in range(4): z0 = -0.3 + i * 0.13; z1 = -0.62 + i * 0.36; z2 = -1.02 + i * 0.68; hip, knee, foot = (s * 0.17, 0.52, z0), (s * (0.56 + 0.05 * (i in (1, 2))), 0.92 + 0.03 * (i % 2), z1), (s * (0.92 + 0.12 * (i in (1, 2))), 0.0, z2); J += [hip, knee]; P += [0, len(J) - 2]; legs.append((len(J) - 2, s, hip, knee, foot))
    tiny = name == "spiderling"; m = Clay(J, P, vox=0.016 if not tiny else 0.018, lods=(1500, 560) if tiny else (8600, 2000) if big else (4600, 1200), soft=0.03); S = dict(c=sk, m="fur", rel="fur", amp=0.006, freq=16, shine=0.12); K = dict(S, m="bare", rel="hide", shine=0.45, amp=0.004)
    m.el((0, 0.55, -0.22), (0.2, 0.14, 0.27), 0, k=0.05, **K).el((0, 0.6, -0.42), (0.13, 0.11, 0.12), 0, k=0.05, **S).rc((0, 0.56, 0.0), (0, 0.6, 0.15), 0.08, 0.08, 0, 1, k=0.04, **S); a = 1.28 if big else 1.0
    m.el((0, 0.72 * (1 + 0.1 * (a - 1)), 0.56 + 0.1 * (a - 1)), (0.33 * a, 0.3 * a, 0.42 * a), 1, e=(-0.25, 0, 0), k=0.05, **S).el((0, 0.7, 0.98 * a), (0.07, 0.07, 0.1), 1, k=0.05, **S)
    # the lantern: a pattern of lit windows down the back
    cy, cz = 0.72 * (1 + 0.1 * (a - 1)), 0.56 + 0.1 * (a - 1); top = lambda x, z: cy + 0.3 * a * math.sqrt(max(0.02, 1 - (x / (0.33 * a)) ** 2 - ((z - cz) / (0.42 * a)) ** 2)) + (z - cz) * 0.2
    for x, z, r in ((0, 0.3, 0.05), (0, 0.46, 0.068), (0, 0.64, 0.052), (-0.13, 0.5, 0.05), (0.13, 0.5, 0.05), (-0.12, 0.68, 0.036), (0.12, 0.68, 0.036), (0, 0.8, 0.034)): z = cz + (z - 0.56) * a; m.ball((x * a, top(x * a, z) - 0.012, z), (r * a, r * 0.5 * a, r * 1.25 * a), 1, glow, glow=0.8, n=6 if tiny else 10)
    for A, s, h, k, f in legs:
        t = 1.0 if not big else 1.12; mid = ((h[0] + k[0]) / 2, (h[1] + k[1]) / 2 + 0.05, (h[2] + k[2]) / 2); m.path([h, mid, k], [0.045 * t, 0.055 * t, 0.034 * t], [A, A, A + 1], k=0.02, **S); q = tuple(k[i] + (f[i] - k[i]) * 0.5 + (0.05 * s if i == 0 else 0) for i in range(3)); m.path([k, q, f], [0.036 * t, 0.026 * t, 0.007], [A + 1] * 3, k=0.015, **K); m.el(k, (0.045 * t, 0.04 * t, 0.045 * t), A + 1, k=0.012, **dict(K, c=mix(sk, glow, 0.35)))
        if not tiny: tufts(m, A + 1, [tuple(k[i] + (q[i] - k[i]) * u for i in range(3)) for u in (0.0, 0.3, 0.6, 0.9)], 0.085, 0.012, back, mix(back, glow, 0.4), d=(s, 0.45, 0.2), seed=A)
    for s in (-1, 1):
        B = 2 if s < 0 else 3; m.el((s * 0.055, 0.5, -0.51), (0.05, 0.075, 0.055), B, k=0.02, **S); m.horn([(s * 0.055, 0.45, -0.54), (s * 0.075, 0.33, -0.6), (s * 0.03, 0.22, -0.55)], 0.03, B, c=0x1a1214, tip=0xd84a3a, n=6, seg=2 if tiny else 4, shine=0.9)
        for x, y, z, r in ((0.045, 0.66, -0.52, 0.034), (0.1, 0.665, -0.46, 0.024), (0.045, 0.71, -0.46, 0.02), (0.115, 0.7, -0.4, 0.016)): m.ball((s * x, y, z), r, 0, glow, glow=0.95, n=6 if tiny else 9)
        m.path([(s * 0.1, 0.5, -0.46), (s * 0.17, 0.52, -0.6), (s * 0.13, 0.4, -0.72)], [0.024, 0.022, 0.012], [0] * 3, k=0.015, **S)
    if not tiny: tufts(m, 1, [(math.sin(u * 2.4) * 0.27 * a, cy + math.cos(u * 1.7) * 0.12, cz + (u / 26 - 0.35) * 0.75 * a) for u in range(26)], 0.13, 0.02, back, mix(sk, 0xffffff, 0.15), d=(0, 0.5, 1), seed=4)
    if big:
        for i in range(9): x = (i - 4) * 0.055; m.horn([(x, 0.68 - abs(x) * 0.3, -0.3), (x * 1.6, 0.86 - abs(x) * 0.5, -0.26), (x * 2.0, 1.02 - abs(x) * 1.0, -0.12)], [0.024, 0.017, 0.002], 0, c=0x2a1c20, tip=0xe8d8b8, n=6)
        q = np.random.default_rng(5)
        for i in range(26): u = q.random() * 2 * math.pi; w = q.random() * 0.8 - 0.15; m.el((math.sin(u) * 0.36 * a, cy - 0.12 - w * 0.16, cz + math.cos(u) * 0.36 * a), (0.062, 0.06, 0.062), 1, c=0xe8dcc0, k=0.014, m="bare", shine=0.35, rel="hide", amp=0.002, freq=10)
    B_ = hexc(back)
    def tone(v, N, C, ao): u = np.clip(N[:, 1] * 1.1 - 0.2, 0, 1)[:, None] * 0.6; st = ((np.mod(v[:, 1] * 9 + np.abs(v[:, 0]) * 6, 1) < 0.35) & (np.abs(v[:, 0]) > 0.3))[:, None] * 0.55; return (C * (1 - u) + B_ * u) * (1 - st) + B_ * 0.7 * st
    return m.bake(name, tone)
@beast
def spiderling(): return spiderish("spiderling", 0x4a3a48, 0x2a2230, 0xffa040)
@beast
def spider(): return spiderish("spider", 0x584652, 0x2c2230, 0xffa040)
@beast
def broodmother(): return spiderish("broodmother", 0x4c3440, 0x241a26, 0xff6a50, 1)
def waspish(name, queen=0):
    J = [(0, 0, 0), (0, 0.03, -0.3), (0, -0.02, 0.24), (0, -0.16, 0.6), (-0.1, 0.17, -0.04), (0.1, 0.17, -0.04)]; m = Clay(J, [-1, 0, 0, 2, 0, 0], vox=0.013 if queen else 0.016, lods=(6800, 1600) if queen else (1500, 560), soft=0.03); y, k = 0xf0b030, 0x2a201c; S = dict(m="fur", rel="fur", amp=0.005, freq=18, shine=0.06); H = dict(m="bare", shine=0.6); seg = 10 if queen else 7
    m.el((0, 0.02, -0.04), (0.17, 0.165, 0.2), 0, c=0x5a4020, k=0.04, **S).el((0, 0.05, -0.31), (0.125, 0.12, 0.1), 1, c=y, k=0.02, **H).rc((0, -0.01, 0.14), (0, -0.02, 0.24), 0.05, 0.06, 0, 2, c=k, k=0.03, **H)
    for i in range(6): t = i / 5; r = 0.17 * math.sin(0.55 + t * 2.15) * (1.2 if queen else 1); m.el((0, -0.03 - 0.17 * t * t, 0.32 + 0.4 * t * (1.25 if queen else 1)), (r, r * 0.96, 0.075), 2 if i < 3 else 3, e=(0.35 * t, 0, 0), c=y if i % 2 == 0 else k, k=0.012, **H)
    zt = 0.32 + 0.4 * (1.25 if queen else 1); m.horn([(0, -0.2, zt), (0, -0.28, zt + 0.13), (0, -0.42, zt + 0.2)], 0.034, 3, c=0x2a1c18, tip=0xe8d8c0, n=6, shine=0.9)
    for s in (-1, 1):
        m.ball((s * 0.085, 0.075, -0.35), (0.05, 0.075, 0.055), 1, 0xff5a30 if not queen else 0xff3a50, glow=0.45, n=seg); m.horn([(s * 0.05, -0.03, -0.38), (s * 0.1, -0.09, -0.45), (s * 0.02, -0.14, -0.48)], 0.024, 1, c=0x3a2418, tip=0x1a100c, n=5, seg=2, shine=0.7); m.horn([(s * 0.04, 0.14, -0.37), (s * 0.1, 0.28, -0.46), (s * 0.18, 0.27, -0.62)], [0.012, 0.01, 0.007], 1, c=k, n=4, seg=2)
        B = 4 if s < 0 else 5; q = 1.35 if queen else 1
        for zz, L, a in ((-0.06, 0.78, -0.1), (0.05, 0.55, 0.5)):
            c_, s_ = math.cos(a), math.sin(a); W = lambda u, v: (s * (0.08 + (u * c_ - v * s_) * L * q), 0.17 + u * 0.05, zz + (u * s_ + v * c_) * L * q); m.sheet([[W(0, 0), W(0.35, -0.05), W(0.7, -0.05), W(1.0, 0.06)], [W(0, 0.02), W(0.35, 0.1), W(0.7, 0.13), W(1.0, 0.1)], [W(0, 0.05), W(0.32, 0.2), W(0.62, 0.27), W(0.9, 0.22)]], [[B] * 4] * 3, 0xd8c890, 0xf4ecd0, m="bare", thick=0.004, sub=2, shine=0.7, glow=0.12); m.horn([W(0, 0), W(0.5, -0.06), W(1.0, 0.06)], [0.013, 0.009, 0.004], B, c=0x4a3420, n=4, seg=2)
        for i, z in enumerate((-0.12, 0.0, 0.1)): m.horn([(s * 0.1, -0.08, z), (s * 0.24, -0.1, z + 0.02 - i * 0.01), (s * 0.22, -0.3, z + 0.08), (s * 0.16, -0.4, z + 0.16)], [0.022, 0.018, 0.012, 0.004], 0, c=0x5a4020 if queen else k, tip=0x1c1410, n=4, seg=1, shine=0.4)
    if queen:
        ring(m, (0, 0.13, -0.3), 0.07, 0.06, 0.012, 1, c=0xe8b840, **BRASS); [m.horn([(math.sin(a) * 0.07, 0.13, -0.3 + math.cos(a) * 0.06), (math.sin(a) * 0.09, 0.19, -0.3 + math.cos(a) * 0.075), (math.sin(a) * 0.1, 0.26, -0.3 + math.cos(a) * 0.08)], 0.013, 1, c=0xf0c040, tip=0xfff0a0, n=5, m="gilt", seg=2) for a in (0, 0.9, 1.8, 2.7, 3.6, 4.5, 5.4)]
        tufts(m, 0, [(math.sin(a) * 0.15, 0.04 + math.cos(a) * 0.14, -0.17) for a in np.linspace(0, 2 * math.pi, 18)], 0.12, 0.028, 0xf4e4b0, 0xffffff, d=(0, 0, 1), seed=9)
    return m.bake(name, under(0xc88020, 0x3a2818, 0.35))
@beast
def hornet(): return waspish("hornet")
@beast
def hornetQueen(): return waspish("hornetQueen", 1)

# ---------------------------------------------------------------- the large on two legs
@beast
def ogre():
    sk = 0xb08a6c; m, S, J = biped(sk, sh=1.35, bulk=1.42, arm=1.4, leg=1.16, belly=1.7, reach=0.08, hunch=0.75, hand=1.45, foot=1.3, vox=0.0125, lods=(7000, 1700), amp=0.005); P = head(m, S, J, 1.12, jaw=1.5, nose=0.016, ears=0.03, earup=0.0, brow=1.5, eye=0xffe070, tusk=0.04, eyes=0.72, wide=1.08); H = J[4]
    m.el((0, H[1] + 0.0, H[2] - 0.02), (0.12, 0.05, 0.09), 3, k=0.04, **S); kilt(m, J, 1.62, 0x7a5a3a, 0x4a3424, y1=0.52, n=12, w=0.085, m="fur"); ring(m, (0, 0.955, -0.05), 0.225, 0.215, 0.026, 0, n=18, c=0x9a8454, **ROPE)
    for s in (-1, 1): m.cut((s * 0.04, 1.06, -0.335), (0.006, 0.03, 0.03), k=0.006, c_=0x7a4a3a)
    m.cut((0, 1.03, -0.345), (0.017, 0.02, 0.03), k=0.015, c_=0x6a4030); pauldron(m, J, 8, 0.14, 0x6a5038, 0, 2, m="planks", rel="bark", amp=0.004); bracers(m, J, 1.4, 1.42, 0xa8946a, m="weave")
    m.path([(-0.19, 1.43, -0.02), (-0.08, 1.33, -0.17), (0.05, 1.22, -0.26), (0.2, 1.08, -0.2)], [0.02] * 4, [2, 2, 1, 1], c=0x4a3424, k=0.008, **HIDE); mane(m, 4, [(x * 0.03, H[1] + 0.235, H[2] + 0.03) for x in (-1, 0, 1)], 0.11, 0.022, 0x3a2820, 0x6a4a34, back=0.9)
    h = J[10]; m.path([(h[0], h[1] - 0.06, h[2] + 0.12), (h[0], h[1] - 0.06, h[2] - 0.2), (h[0], h[1] - 0.05, h[2] - 0.55), (h[0], h[1] - 0.04, h[2] - 0.92)], [0.026, 0.03, 0.055, 0.085], [10] * 4, c=0x6a4a30, k=0.02, m="bark", rel="bark", amp=0.008, freq=14, shine=0)                                                    # half a tree
    for a in range(9): u = a * 2.4; z = h[2] - 0.62 - (a % 3) * 0.12; r = 0.07; m.horn([(h[0] + math.sin(u) * r * 0.6, h[1] - 0.045 + math.cos(u) * r * 0.6, z), (h[0] + math.sin(u) * r * 1.4, h[1] - 0.045 + math.cos(u) * r * 1.4, z), (h[0] + math.sin(u) * r * 2.3, h[1] - 0.045 + math.cos(u) * r * 2.3, z - 0.02)], 0.02, 10, c=0x8a8a92, tip=0xd0d0d8, n=5, seg=1, m="steel")
    return m.bake("ogre", pale(0xd8b898, 0x7a5a48))
@beast
def troll():
    sk = 0x5e7268; m, S, J = biped(sk, sh=1.3, bulk=1.12, arm=1.36, leg=1.06, belly=0.7, reach=0.2, hunch=1.7, hand=1.7, foot=1.5, vox=0.0125, lods=(7400, 1700), amp=0.008, rel="hide", freq=10); P = head(m, S, J, 1.22, jaw=1.2, nose=0.1, hook=0.075, ears=0.09, earup=-0.03, brow=1.45, muzzle=0.01, eye=0xd8ff70, fang=0.02, eyes=0.75); H = J[4]
    q = np.random.default_rng(2); M = dict(m="leafy", rel="fur", amp=0.012, freq=9, shine=0)
    for i in range(14): m.el(((q.random() - 0.5) * 0.42, 1.3 + q.random() * 0.16, 0.1 + q.random() * 0.05), (0.07, 0.045, 0.05), 2, c=(0x5a7a34, 0x466428, 0x7a8a3a)[i % 3], k=0.02, **M)
    for i in range(7): m.el(((q.random() - 0.5) * 0.3, 1.0 + q.random() * 0.3, 0.13), (0.045, 0.04, 0.03), 1, c=0x8a8a80, k=0.02, m="rock", rel="rock", amp=0.006, freq=14)
    tufts(m, 4, [P(math.sin(a) * 0.07, 0.19 - abs(a) * 0.02, 0.05 + math.cos(a) * 0.03) for a in np.linspace(-1.6, 1.6, 11)], 0.3, 0.026, 0x3a4a34, 0x7a8a50, d=(0, -0.55, 0.8), seed=3, spread=0.8)
    for s in (-1, 1):                                                                                                                       # toadstools: it has been sitting still for a while
        for x, y, z, r in ((0.2, 1.43, 0.06, 0.034), (0.14, 1.47, 0.1, 0.024)): m.rc((s * x, y, z), (s * x, y + r * 1.4, z), r * 0.35, r * 0.3, 2, c=0xe8dcc0, k=0.006, m="bare").el((s * x, y + r * 1.6, z), (r, r * 0.55, r), 2, c=0xc8503a if s > 0 else 0xd8a050, k=0.004, m="bare", shine=0.3)
    kilt(m, J, 1.24, 0x5a4a34, 0x3a3024, y1=0.5, n=10, w=0.075, m="weave"); ring(m, (0, 0.975, -0.01), 0.165, 0.145, 0.02, 0, c=0x9a8a5a, **ROPE)
    for x, l in ((-0.1, 0.1), (0.0, 0.13), (0.09, 0.09)): m.rc((x, 0.97, -0.165), (x, 0.97 - l, -0.18), 0.006, 0.006, 0, c=0x9a8a5a, k=0.004, m="weave").el((x, 0.95 - l, -0.18), (0.022, 0.026, 0.02), 0, c=0xe0d4b8, k=0.004, **BONE)
    return m.bake("troll", pale(0xa8b098, 0x34463c))
def leaves(m, bone, c, r, n, cols, size=0.09, seed=0):
    q = np.random.default_rng(seed)
    for i in range(n): v = q.normal(size=3); v /= np.linalg.norm(v); v[1] = abs(v[1]) * 0.8 + 0.05; p = V(*c) + v * V(*r); t = np.cross(v, V(0.3, 1, 0.2)); t /= np.linalg.norm(t); d = v * 0.7 + t * (q.random() - 0.5) * 1.6 + V(0, -0.25, 0); s = size * (0.7 + 0.6 * q.random()); m.horn([tuple(p), tuple(p + d * s * 0.6), tuple(p + d * s * 1.35)], [s * 0.12, s * 0.42, s * 0.03], bone, c=cols[i % len(cols)], tip=cols[(i * 7 + 1) % len(cols)], n=4, seg=1, m="bare", shine=0.1, flat=0.18)
    return m
@beast
def treant():
    sk = 0x6a5238; m, S, J = biped(sk, sh=1.25, bulk=1.16, arm=1.2, leg=1.2, reach=0.2, hunch=0.5, hand=1.5, foot=1.5, vox=0.013, lods=(7200, 1700), m="bark", rel="bark", amp=0.014, freq=9, shine=0.0, claw=0x3a2a1c); H = J[4]; T = dict(S)
    m.el((0, H[1] + 0.1, H[2]), (0.11, 0.17, 0.11), 4, k=0.05, **T).rc((-0.08, H[1] + 0.14, H[2] - 0.08), (0.08, H[1] + 0.14, H[2] - 0.08), 0.03, 0.03, 4, k=0.03, **T).rc((0, H[1] + 0.13, H[2] - 0.09), (0, H[1] + 0.04, H[2] - 0.16), 0.02, 0.026, 4, k=0.02, **T); [tufts(m, 4, [(x, H[1] - 0.02, H[2] - 0.09 + abs(x)) for x in (-0.07, -0.035, 0, 0.035, 0.07)], 0.26, 0.024, 0x6a7a3a, 0x9aa85a, d=(0, -1, -0.15), seed=6, m_="leafy")]
    for s in (-1, 1):
        m.cut((s * 0.042, H[1] + 0.1, H[2] - 0.11), (0.028, 0.02, 0.05), e=(0, 0, s * 0.35), k=0.014, c_=0x140e0a); m.ball((s * 0.042, H[1] + 0.1, H[2] - 0.082), (0.016, 0.014, 0.012), 4, 0xffc040, glow=1.0)
        A = [(s * 0.06, H[1] + 0.22, H[2]), (s * 0.17, H[1] + 0.4, H[2] + 0.04), (s * 0.24, H[1] + 0.6, H[2]), (s * 0.36, H[1] + 0.74, H[2] + 0.05)]; m.path(A, [0.04, 0.03, 0.02, 0.008], [4] * 4, k=0.02, **T); m.path([A[1], (s * 0.32, H[1] + 0.46, H[2] - 0.06), (s * 0.42, H[1] + 0.56, H[2] - 0.08)], [0.022, 0.015, 0.006], [4] * 3, k=0.015, **T); m.path([A[2], (s * 0.16, H[1] + 0.76, H[2] + 0.03), (s * 0.12, H[1] + 0.88, H[2] + 0.02)], [0.016, 0.012, 0.005], [4] * 3, k=0.015, **T)
        for c, r, i in ((A[3], (0.14, 0.11, 0.14), 1), ((s * 0.42, H[1] + 0.57, H[2] - 0.08), (0.11, 0.09, 0.11), 2), ((s * 0.12, H[1] + 0.88, H[2] + 0.02), (0.15, 0.1, 0.14), 3)): m.el(c, (r[0] * 0.8, r[1] * 0.75, r[2] * 0.8), 4, c=0x3a5a28, k=0.02, m="leafy", rel="fur", amp=0.02, freq=8, shine=0); leaves(m, 4, c, (r[0] * 0.75, r[1] * 0.7, r[2] * 0.75), 20, (0x4a7a30, 0x6a9a3a, 0x8ab04a, 0xc89a3a), 0.09, i + (s > 0) * 5)
        sj = J[5 if s < 0 else 8]; B = 5 if s < 0 else 8; m.el((sj[0] * 1.05, sj[1] + 0.05, sj[2] + 0.02), (0.11, 0.06, 0.11), B, c=0x4a6a2c, k=0.03, m="leafy", rel="fur", amp=0.016, freq=9, shine=0); leaves(m, B, (sj[0] * 1.05, sj[1] + 0.06, sj[2] + 0.02), (0.1, 0.05, 0.1), 12, (0x4a7a30, 0x7aa040, 0x5a8a34), 0.08, 11 + s); m.path([(sj[0], sj[1], 0.05), (sj[0] * 1.5, sj[1] + 0.2, 0.12), (sj[0] * 1.75, sj[1] + 0.34, 0.1)], [0.03, 0.018, 0.005], [B] * 3, k=0.02, **T)
        L = 13 if s < 0 else 16; a = J[L]; [m.horn([(a[0], 0.06, 0.0), (a[0] + math.sin(w) * 0.13, 0.05, math.cos(w) * 0.13), (a[0] + math.sin(w) * 0.26, -0.005, math.cos(w) * 0.26)], [0.045, 0.026, 0.005], L, c=0x5a4430, tip=0x3a2a1c, n=6, seg=2, m="bark") for w in (0.2, 1.3 * s, 2.4 * s, 3.4)]
    m.cut((0, H[1] + 0.005, H[2] - 0.1), (0.05, 0.02, 0.05), k=0.012, c_=0x140e0a); m.cut((0.03, 1.22, -0.135), (0.035, 0.055, 0.05), k=0.02, c_=0x120c08); m.ball((0.03, 1.215, -0.095), (0.018, 0.024, 0.014), 2, 0xffb040, glow=0.9); return m.bake("treant", pale(0x8a7048, 0x4a5a30, 0.45))
@beast
def rootguard():
    sk = 0x8a7458; m, S, J = biped(sk, sh=1.22, bulk=1.0, arm=1.08, leg=1.08, reach=0.05, hunch=0.25, hand=1.25, foot=1.25, vox=0.012, lods=(6600, 1600), m="bark", rel="bark", amp=0.007, freq=15, shine=0.02, claw=0x3a2a1c); H = J[4]; T = dict(S); A_ = dict(c=0x5c4a38, m="bark", rel="bark", amp=0.009, freq=11, shine=0.05); G = 0xffc84a
    m.el((0, H[1] + 0.12, H[2]), (0.085, 0.12, 0.1), 4, k=0.03, **T).el((0, H[1] + 0.16, H[2] - 0.005), (0.105, 0.11, 0.118), 4, k=0.008, **A_).rc((0, H[1] + 0.2, H[2] - 0.11), (0, H[1] + 0.02, H[2] - 0.125), 0.018, 0.012, 4, k=0.01, **A_)
    for s in (-1, 1): m.cut((s * 0.042, H[1] + 0.115, H[2] - 0.115), (0.032, 0.012, 0.035), e=(0, 0, s * 0.35), k=0.006, c_=0x140e08); m.ball((s * 0.042, H[1] + 0.115, H[2] - 0.088), (0.02, 0.008, 0.01), 4, G, glow=1.0); m.horn([(s * 0.08, H[1] + 0.2, H[2]), (s * 0.17, H[1] + 0.34, H[2] + 0.06), (s * 0.13, H[1] + 0.52, H[2] + 0.04)], [0.03, 0.02, 0.003], 4, c=0x6a5440, tip=0xe0c890, n=7, m="bark"); m.horn([(s * 0.13, H[1] + 0.29, H[2] + 0.04), (s * 0.22, H[1] + 0.34, H[2] + 0.0), (s * 0.26, H[1] + 0.43, H[2] - 0.02)], [0.018, 0.012, 0.002], 4, c=0x6a5440, tip=0xe0c890, n=6, m="bark")
    m.el((0, 1.25, -0.01), (0.175, 0.165, 0.14), 2, k=0.01, **A_).el((0, 1.09, -0.01), (0.14, 0.08, 0.115), 1, k=0.01, **dict(A_, c=0x6a543e)).el((0, 1.02, 0), (0.15, 0.06, 0.125), 0, k=0.01, **A_)
    for q in ([(-0.02, 1.4, -0.12), (0.015, 1.3, -0.152), (-0.03, 1.2, -0.155), (0.02, 1.1, -0.128)], [(0.015, 1.3, -0.152), (0.09, 1.27, -0.13), (0.14, 1.32, -0.085)], [(-0.03, 1.2, -0.155), (-0.1, 1.19, -0.12), (-0.15, 1.12, -0.06)]): m.horn(q, [0.008, 0.01, 0.004], 2, c=G, tip=0xfff0b0, n=5, glow=0.95, seg=2)
    m.circle((0.005, 1.29, -0.158), 0.062, 2, G, "e", (), glow=0.95, r=0.0042); m.ball((0.005, 1.29, -0.15), (0.02, 0.024, 0.016), 2, G, glow=1.0)
    pauldron(m, J, 5, 0.115, 0x5c4a38, 0, 3, **{k: v for k, v in A_.items() if k != "c"}); pauldron(m, J, 8, 0.115, 0x5c4a38, 3, 3, **{k: v for k, v in A_.items() if k != "c"}); bracers(m, J, 1.1, 1.15, 0x5c4a38, **{k: v for k, v in A_.items() if k != "c"}); greaves(m, J, 1.12, 1.12, 0x5c4a38, **{k: v for k, v in A_.items() if k != "c"}); kilt(m, J, 1.14, 0x6a7a3a, 0x4a5a2a, y1=0.56, n=13, w=0.06, m="leafy"); leaves(m, 2, (0, 1.42, 0.05), (0.17, 0.04, 0.09), 26, (0xd8a838, 0xb8b848, 0x8a9a3a), 0.075, 3)
    e, h = J[6], J[7]; c = ((e[0] + h[0]) / 2 - 0.075, (e[1] + h[1]) / 2 - 0.03, 0.0); m.el(c, (0.032, 0.3, 0.2), 6, k=0.012, **dict(A_, amp=0.012, c=0x6e5840)); m.circle((c[0] - 0.035, c[1], 0), 0.15, 6, G, "e", ("wall", "around", "draw", "dome"), face=(1, 0, 0), glow=0.9, r=0.006, up=(0, 1, 0), lift=lambda x, y_: -0.03 * ((y_ / 0.3) ** 2 + (x / 0.2) ** 2))
    return m.bake("rootguard", pale(0xa88e68, 0x54603a, 0.4))
def boulder(name, titan=0):
    sk = 0x8a847c; J = [list(j) for j in HJ]; J[6][0], J[7][0], J[9][0], J[10][0] = -0.27, -0.33, 0.27, 0.33; m = Clay(J, HP, vox=0.0125, lods=(11000, 2200) if titan else (5200, 1300)); q = np.random.default_rng(4 + titan); R = dict(m="rock", rel="rock", amp=0.014, freq=7 if titan else 5.5, shine=0.0); D = 0x5e5a58; MO = dict(m="leafy", rel="fur", amp=0.012, freq=8, shine=0); rune = 0xff8a3a if titan else 0x7fe0ff
    def rk(c, r, b, col=None, tilt=0.35, k=0.012): m.bx(c, r, b, rd=min(r) * 0.42, e=tuple((q.random(3) - 0.5) * tilt), c=col or mix(sk, D, q.random() * 0.6), k=k, **R)
    rk((0, 0.96, 0.0), (0.13, 0.09, 0.11), 0, D); rk((0, 1.09, 0.0), (0.11, 0.085, 0.1), 1); rk((0, 1.27, 0.01), (0.23, 0.15, 0.16), 2); rk((-0.12, 1.36, -0.02), (0.13, 0.1, 0.13), 2); rk((0.13, 1.35, 0.0), (0.13, 0.11, 0.14), 2); rk((0, 1.33, 0.11), (0.2, 0.13, 0.1), 2, D); rk((0, 1.45, -0.05), (0.075, 0.06, 0.08), 3, D); rk((0, 1.55, -0.07), (0.095, 0.085, 0.1), 4); rk((0, 1.6, -0.15), (0.1, 0.028, 0.045), 4, D); rk((0, 1.49, -0.14), (0.07, 0.035, 0.05), 4)
    for s, A, L in ((-1, 5, 11), (1, 8, 14)):
        big = 1.18 if s > 0 else 1.0; rk((s * 0.27, 1.4, 0.0), (0.12 * big, 0.11 * big, 0.13 * big), A); rk((s * 0.235, 1.22, 0.0), (0.065, 0.1, 0.07), A, D); rk((s * 0.29, 1.1, 0.0), (0.07, 0.06, 0.07), A + 1); rk((s * 0.32, 0.98, -0.01), (0.09 * big, 0.12, 0.095 * big), A + 1); rk((s * 0.35, 0.8, -0.02), (0.1 * big, 0.085, 0.11 * big), A + 2)
        for i in (-1, 0, 1): rk((s * 0.34, 0.7, -0.03 + i * 0.065), (0.035, 0.05, 0.028), A + 2, D, 0.2)
        rk((s * 0.12, 0.78, 0.0), (0.08, 0.13, 0.085), L, D); rk((s * 0.115, 0.52, -0.02), (0.075, 0.07, 0.08), L + 1); rk((s * 0.115, 0.32, 0.0), (0.09, 0.14, 0.095), L + 1); rk((s * 0.12, 0.07, -0.05), (0.1, 0.065, 0.14), L + 2); [rk((s * 0.12 + i * 0.06, 0.035, -0.19), (0.028, 0.032, 0.03), L + 2, D, 0.2) for i in (-1, 0, 1)]
        m.cut((s * 0.042, 1.55, -0.175), (0.024, 0.012, 0.05), e=(0, 0, s * 0.3), k=0.008, c_=0x1a1614); m.ball((s * 0.042, 1.55, -0.148), (0.019, 0.009, 0.012), 4, rune, glow=1.0); m.el((s * 0.27, 1.5 if s < 0 else 1.525, 0.02), (0.1, 0.035, 0.1), A, c=0x5a7a34, k=0.015, **MO)
        for y0, y1, b, x in ((0.4, 0.24, L + 1, 0.2),): m.horn([(s * x, y0, -0.01), (s * (x + 0.006), (y0 + y1) / 2, -0.03), (s * x, y1, 0.0)], [0.004, 0.011, 0.004], b, c=rune, n=5, glow=0.9, seg=2)
    m.el((0, 1.5, 0.12), (0.17, 0.03, 0.07), 2, c=0x4e6e2e, k=0.02, **MO); m.cut((0, 1.27, -0.2), (0.135, 0.135, 0.05), k=0.006, c_=0x4a4440); m.cut((0, 1.27, -0.175), (0.042, 0.042, 0.06), k=0.01, c_=0x2a1c14); m.ball((0, 1.27, -0.176), (0.036, 0.036, 0.022), 2, rune, glow=1.0, m="bare")
    m.circle((0, 1.27, -0.186), 0.104, 2, rune, "e", ("wall", "draw", "vessel", "around"), glow=0.95, r=0.0048)
    for s, A in ((-1, 6), (1, 9)): m.circle((s * 0.425, 0.985, -0.01), 0.06, A, rune, "e", (), face=(-s, 0, 0), glow=0.8, r=0.0042)
    if titan:                                                                                                                               # it has been a hill for longer than there have been maps
        for x, y, z, r, b in ((-0.3, 1.52, 0.05, 0.09, 5), (0.34, 1.56, 0.04, 0.12, 8), (0.1, 1.5, 0.17, 0.1, 2), (-0.12, 1.5, 0.18, 0.08, 2), (0.36, 1.47, -0.08, 0.07, 8), (-0.34, 1.42, -0.08, 0.06, 5)): rk((x, y, z), (r, r * 1.05, r), b, None, 0.9)
        for x, y, z, h, b in ((-0.3, 1.6, 0.06, 0.16, 5), (0.36, 1.67, 0.05, 0.2, 8), (0.28, 1.64, 0.1, 0.13, 8), (0.05, 1.58, 0.18, 0.17, 2), (-0.12, 1.56, 0.2, 0.12, 2)):
            m.rc((x, y - 0.04, z), (x, y + h * 0.5, z), 0.008, 0.005, b, c=0x5a4430, k=0.006, m="bark"); [m.horn([(x, y + h * t, z), (x, y + h * t + 0.01, z), (x, y + h * (t + 0.42), z)], [h * 0.3 * (1.1 - t), h * 0.26 * (1.1 - t), 0.002], b, c=0x2e5030, tip=0x5a8a48, n=7, seg=1, m="leafy", shine=0) for t in (0.18, 0.42, 0.66)]
        m.circle((0, 1.31, 0.225), 0.15, 2, 0xff7a30, "f", ("draw", "wall", "vessel", "take") if "take" in SIGN else ("draw", "wall", "vessel", "many"), face=(0, 0, 1), glow=0.9, r=0.006)
        for i in range(10): a = i * 0.7; m.horn([(math.sin(a) * 0.07, 1.3 + math.cos(a) * 0.06, 0.2), (math.sin(a) * 0.1, 1.31 + math.cos(a) * 0.09, 0.27), (math.sin(a) * 0.15, 1.33 + math.cos(a) * 0.13, 0.36)], [0.024, 0.022, 0.003], 2, c=0xff7a30, tip=0xffe0a0, n=5, seg=1, glow=0.6, shine=0.9)
        for i in range(24): a = i * 2.4; x, z = math.sin(a) * 0.23, math.cos(a) * 0.14; m.horn([(x, 1.1, z), (x * 1.04, 1.02, z * 1.04), (x * 1.0, 0.92 - 0.02 * (i % 4), z)], [0.009, 0.012, 0.002], 0 if i % 2 else 1, c=0x4a6a2c, tip=0x7a8a40, n=3, seg=1, m="leafy", shine=0)
    return m.bake(name, lambda v, N, C, ao: C * (1 - np.clip(N[:, 1] - 0.55, 0, 1)[:, None] * 0.9) + hexc(0x9a9a78) * np.clip(N[:, 1] - 0.55, 0, 1)[:, None] * 0.9)
@beast
def golem(): return boulder("golem")
@beast
def stoneTitan(): return boulder("stoneTitan", 1)
@beast
def gargoyle():
    sk = 0x7e8088; m, S, J = biped(sk, sh=1.18, bulk=1.02, arm=1.16, leg=1.08, reach=0.1, hunch=1.1, hand=1.5, foot=1.35, vox=0.012, lods=(6400, 1600), m="rock", rel="rock", amp=0.004, freq=12, shine=0.05, claw=0x5a5c64); P = head(m, S, J, 1.24, jaw=1.1, nose=0.006, ears=0.1, earup=0.07, brow=1.6, muzzle=0.045, eye=0xff7a30, fang=0.028, tusk=0.025, eyes=0.95, lips=0x5a5c62); H = J[4]
    for s in (-1, 1):
        m.horn([P(s * 0.05, 0.2, -0.03), P(s * 0.1, 0.29, 0.03), P(s * 0.13, 0.33, 0.13), P(s * 0.11, 0.42, 0.18)], [0.032, 0.026, 0.016, 0.003], 4, c=0x6a6c74, tip=0xb0b2b8, n=8, ridge=0.12, m="rock"); a = m.add((s * 0.1, 1.38, 0.09), 2); b = m.add((s * 0.42, 1.62, 0.2), a); t = m.add((s * 0.78, 1.72, 0.12), b)
        wing_skin(m, s, S, [(0.1, 1.38, 0.09), (0.42, 1.62, 0.2), (0.78, 1.72, 0.12)], [(1.62, 1.62, 0.2), (1.42, 1.2, 0.34), (1.08, 0.92, 0.4), (0.74, 0.86, 0.38)], (0.1, 0.98, 0.14), (a, b, t), 0x6a6c76, 0x8a8c94, r=0.036, claw=0xa0a2a8)
    t = [(0, 0.95, 0.12), (0, 0.72, 0.34), (0, 0.5, 0.6), (0, 0.52, 0.9)]; a = m.add(t[0], 0); b = m.add(t[1], a); c = m.add(t[2], b); m.path(t, [0.05, 0.036, 0.026, 0.014], [a, b, c, c], k=0.03, **S); m.horn([(0, 0.52, 0.86), (0, 0.56, 1.0), (0, 0.54, 1.12)], [0.02, 0.065, 0.004], c, c=0x6a6c74, tip=0xa0a2a8, n=6, flat=0.3, m="rock")
    for i in range(7): m.horn([(0, 1.44 - i * 0.075, 0.1 + 0.02 * math.sin(i)), (0, 1.48 - i * 0.075, 0.15), (0, 1.49 - i * 0.075, 0.2)], 0.022, 2 if i < 3 else 1 if i < 5 else 0, c=0x6a6c74, tip=0xa8aab0, n=5, seg=1, m="rock")
    ring(m, (0, 0.985, 0), 0.14, 0.118, 0.018, 0, c=0x6a6458, m="rock", rel="rock", amp=0.003, freq=16); q = 0x5e7a44
    for c_, r, b in (((0.1, 1.44, 0.03), (0.08, 0.025, 0.06), 2), ((-0.06, 1.3, 0.12), (0.06, 0.05, 0.03), 2), ((0.0, H[1] + 0.27, H[2] + 0.02), (0.06, 0.02, 0.06), 4)): m.el(c_, r, b, c=q, k=0.015, m="leafy", rel="fur", amp=0.008, freq=12, shine=0)
    return m.bake("gargoyle", pale(0xa0a0a0, 0x54565e, 0.5))
@beast
def wraith():
    J = [list(j) for j in HJ]; J[4] = [0, 1.45, -0.06]; J[3] = [0, 1.41, -0.03]; m = Clay(J, HP, vox=0.012, lods=(5600, 1500)); C_ = dict(c=0x3a3650, m="weave", rel="fur", amp=0.006, freq=9, shine=0.0); G = 0x9ff0ff; H = J[4]; BN = dict(c=0xc8c4d0, m="bare", rel="hide", amp=0.002, freq=20, shine=0.25); ex = [m.add((x, 0.95, z), 0) for x, z in ((0, -0.1), (-0.14, 0.05), (0.14, 0.05), (0, 0.15))]
    m.el((0, 1.23, 0.01), (0.155, 0.19, 0.115), 2, k=0.05, **C_).el((0, 1.02, 0.0), (0.12, 0.13, 0.095), 1, k=0.05, **C_).el((0, H[1] + 0.12, H[2] + 0.02), (0.12, 0.155, 0.14), 4, k=0.04, **C_).rc((0, H[1] + 0.27, H[2] + 0.03), (0, H[1] + 0.26, H[2] + 0.17), 0.05, 0.02, 4, k=0.05, **C_); m.cut((0, H[1] + 0.095, H[2] - 0.12), (0.08, 0.115, 0.12), k=0.02, c_=0x07060c)
    m.el((0, H[1] + 0.1, H[2] - 0.035), (0.052, 0.07, 0.05), 4, k=0.004, **dict(BN, c=0x8a8898)); [(m.cut((s * 0.022, H[1] + 0.112, H[2] - 0.082), (0.016, 0.018, 0.02), k=0.004, c_=0x05040a), m.ball((s * 0.023, H[1] + 0.112, H[2] - 0.072), (0.011, 0.012, 0.009), 4, G, glow=1.0)) for s in (-1, 1)]
    for i in range(7): a = (i - 3) * 0.42; x, z = math.sin(a), -math.cos(a); m.horn([(x * 0.115, H[1] + 0.215, H[2] + 0.02 + z * 0.12), (x * 0.135, H[1] + 0.29, H[2] + 0.02 + z * 0.14), (x * 0.14, H[1] + (0.44 if i in (1, 3, 6) else 0.33), H[2] + 0.02 + z * 0.13)], [0.02, 0.014, 0.002], 4, c=0x8a7a4a, tip=0xe8d890, n=5, seg=2, m="steel", shine=0.8)
    for s, A in ((-1, 5), (1, 8)):
        a, e, h = J[A], J[A + 1], J[A + 2]; m.rc((a[0] * 0.8, a[1], 0), e, 0.075, 0.07, A, A + 1, k=0.04, **C_).rc(e, (h[0], h[1] + 0.1, h[2]), 0.066, 0.085, A + 1, k=0.03, **C_); m.cut((h[0], h[1] + 0.045, h[2]), (0.06, 0.055, 0.06), k=0.01, c_=0x0a0810); m.rc((h[0], h[1] + 0.12, h[2]), (h[0], h[1] - 0.02, h[2]), 0.02, 0.024, A + 2, k=0.01, **BN)
        for i in range(4): z = h[2] + (i - 1.5) * 0.02; m.path([(h[0], h[1] - 0.02, z), (h[0] - s * 0.012, h[1] - 0.09, z * 1.3), (h[0] - s * 0.03, h[1] - 0.14, z * 1.5 - 0.01)], [0.011, 0.009, 0.006], [A + 2] * 3, k=0.004, **BN); m.horn([(h[0] - s * 0.03, h[1] - 0.14, z * 1.5 - 0.01), (h[0] - s * 0.045, h[1] - 0.19, z * 1.6 - 0.02), (h[0] - s * 0.07, h[1] - 0.225, z * 1.6 - 0.03)], 0.008, A + 2, c=0x9a98a8, tip=0xe0e8f0, n=5, seg=1)
        for i in range(5): z = -0.07 + i * 0.035; m.sheet([[(h[0] + d * 0.012, h[1] + 0.13, z + d * 0.02), (h[0] + s * 0.02, h[1] + 0.0, z * 1.2 + d * 0.022), (h[0] + s * 0.03, h[1] - 0.12, z * 1.3 + d * 0.015), (h[0] + s * 0.035, h[1] - 0.2 - 0.05 * (i % 2), z * 1.4)] for d in (-1, 1)], [[A + 1] * 4] * 2, 0x343048, 0x5a6a8a, m="weave", sub=1)
    rnd = np.random.default_rng(3)
    for L in range(2):
        for i in range(12):
            a = (i + L * 0.5) / 12 * 2 * math.pi; x, z = math.sin(a), math.cos(a); B = ex[0] if z < -0.6 else ex[3] if z > 0.6 else ex[1] if x < 0 else ex[2]; ln = 0.72 + rnd.random() * 0.26 - L * 0.22; rows = []
            for d in (-1, 0, 1): X, Z = math.sin(a + d * 0.26), math.cos(a + d * 0.26); rows.append([(X * r_ * 1.05, y, Z * r_ * 0.9 + 0.12 * t * t) for t, r_, y in ((0, 0.118 + L * 0.01, 1.02), (0.35, 0.16 + 0.012 * (d == 0) + L * 0.012, 1.02 - ln * 0.36), (0.7, 0.215 + 0.02 * (d == 0) + L * 0.01, 1.02 - ln * 0.72), (1, 0.225 if d else 0.24, 1.02 - ln * (0.86 if d else 1.0)))])
            m.sheet(rows, [[0, B, B, B]] * 3, 0x322e46 if L else 0x3e3a56, 0x4a7a9a if i % 3 == 0 else 0x5a5a80, m="weave", sub=1, thick=0.005)
    ring(m, (0, 1.02, 0), 0.125, 0.1, 0.012, 1, c=0x8a7a4a, **BRASS); m.ball((0, 1.3, -0.118), (0.02, 0.03, 0.012), 2, G, glow=0.9); m.path([(-0.09, 1.4, -0.06), (0, 1.33, -0.12), (0.09, 1.4, -0.06)], [0.008] * 3, [2] * 3, c=0x8a7a4a, k=0.004, **BRASS); m.circle((0, H[1] + 0.25, H[2] + 0.17), 0.235, 4, 0x9ff0ff, "d", ("take", "vessel", "draw", "around") if "take" in SIGN else ("lance", "vessel", "draw", "around"), face=(0, 0.1, -1), glow=0.75, r=0.0062); return m.bake("wraith", pale(0x5a5a7a, 0x1e1a2c, 0.5))
def harpyish(name, c1, c2, c3, queen=0):
    J = [list(j) for j in HJ]; hn = 0.75; J[3] = [0, 1.417, -0.06]; J[4] = [0, 1.46, -0.1]; m = Clay(J, HP, vox=0.012, lods=(8800, 2000) if queen else (5600, 1500)); F = dict(c=c1, m="plume", rel="fur", amp=0.006, freq=10, shine=0.05); Y = dict(c=0xd8a040, m="scales", rel="scale", amp=0.003, freq=26, shine=0.3); H = J[4]; EY = 0xffd040 if not queen else 0xff7ab0
    m.el((0, 1.24, -0.02), (0.15, 0.18, 0.14), 2, k=0.05, **F).el((0, 1.06, 0.0), (0.115, 0.13, 0.11), 1, k=0.06, **F).el((0, 0.94, 0.03), (0.125, 0.1, 0.13), 0, k=0.05, **F).rc((0, 1.36, -0.02), H, 0.075, 0.062, 2, 4, k=0.05, **F)
    m.el((0, H[1] + 0.12, H[2] + 0.0), (0.09, 0.1, 0.105), 4, k=0.03, **F).el((0, H[1] + 0.105, H[2] - 0.07), (0.078, 0.08, 0.045), 4, k=0.015, **dict(F, c=c3)); m.horn([(0, H[1] + 0.12, H[2] - 0.1), (0, H[1] + 0.1, H[2] - 0.17), (0, H[1] + 0.045, H[2] - 0.195)], [0.03, 0.022, 0.002], 4, c=0xe0a840, tip=0x4a3420, n=7, shine=0.6)
    for s in (-1, 1): m.ball((s * 0.04, H[1] + 0.128, H[2] - 0.098), (0.02, 0.021, 0.014), 4, EY, glow=0.8); m.ball((s * 0.04, H[1] + 0.127, H[2] - 0.11), (0.008, 0.012, 0.006), 4, 0x140c10); m.rc((s * 0.075, H[1] + 0.175, H[2] - 0.075), (s * 0.012, H[1] + 0.142, H[2] - 0.118), 0.014, 0.011, 4, k=0.008, **dict(F, c=c2))
    n = 13 if queen else 9
    for i in range(n): a = (i - (n - 1) / 2) / n * 2.3; m.horn([(math.sin(a) * 0.06, H[1] + 0.18, H[2] + 0.02), (math.sin(a) * 0.15, H[1] + 0.31, H[2] + 0.08), (math.sin(a) * (0.24 if queen else 0.2), H[1] + 0.3 + math.cos(a) * (0.2 if queen else 0.12), H[2] + 0.2)], [0.014, 0.03, 0.022, 0.003], 4, c=c2, tip=(0xf0c050 if queen else c3), n=5, seg=2, m="fur", flat=0.25, shine=0.1)
    tufts(m, 2, [(math.sin(a) * 0.11, 1.38 - 0.02 * (i % 2), -0.04 + math.cos(a) * 0.1) for i, a in enumerate(np.linspace(0, 2 * math.pi, 17)[:-1])], 0.15, 0.034, c3, c1, d=(0, -0.8, 0.0), seed=5, spread=0.7, flat=0.35); tufts(m, 2, [((i % 5 - 2) * 0.05, 1.33 - (i // 5) * 0.07, -0.13 - 0.02 * math.cos((i % 5 - 2) * 0.7)) for i in range(15)], 0.1, 0.034, c1, c3, d=(0, -1, -0.12), seed=8, spread=0.3, flat=0.35)
    for s, L in ((-1, 11), (1, 14)):
        h, k, a = J[L], J[L + 1], J[L + 2]; m.rc((h[0], 0.92, 0.02), k, 0.085, 0.045, L, L + 1, k=0.04, **F); tufts(m, L, [(h[0] + math.sin(w) * 0.06, 0.66, math.cos(w) * 0.06) for w in np.linspace(0, 2 * math.pi, 9)[:-1]], 0.15, 0.03, c1, c2, d=(0, -1, 0.1), seed=L, flat=0.4); m.rc(k, (a[0], 0.1, 0.03), 0.032, 0.022, L + 1, k=0.02, **Y); m.el((a[0], 0.075, 0.02), (0.036, 0.034, 0.045), L + 2, k=0.015, **Y)
        for w, l in ((-0.45, 0.13), (0, 0.15), (0.45, 0.13), (3.14, 0.1)): x, z = math.sin(w), -math.cos(w); p = (a[0] + x * l, 0.03, 0.02 + z * l); m.rc((a[0], 0.06, 0.02), p, 0.02, 0.014, L + 2, k=0.01, **Y); m.horn([p, (p[0] + x * 0.05, 0.035, p[2] + z * 0.05), (p[0] + x * 0.085, -0.01, p[2] + z * 0.08)], 0.015, L + 2, c=0x2a2020, tip=0x6a5a50, n=5, seg=2, shine=0.7)
        A = m.add((s * 0.13, 1.37, 0.02), 2); B = m.add((s * 0.46, 1.5, 0.08), A); T = m.add((s * 0.86, 1.56, -0.02), B); wing_feather(m, s, F, [(0.13, 1.37, 0.02), (0.46, 1.5, 0.08), (0.86, 1.56, -0.02)], (1.12, 1.55, 0.03), (A, B, T), c1, c2, c3, size=1.0 if not queen else 1.12, n=(5, 6, 8) if queen else (4, 5, 7))
    a = m.add((0, 0.93, 0.13), 0); [m.horn([(x * 0.015, 0.93, 0.13), (x * 0.05, 0.86, 0.32), (x * 0.1, 0.78, 0.52 + (0.2 if queen else 0) - abs(x) * 0.03)], [0.02, 0.05, 0.045, 0.006], a, c=c1, tip=c2 if x % 2 else c3, n=5, seg=2, m="fur", flat=0.18, shine=0.1) for x in range(-3, 4)]
    if queen: ring(m, (0, 1.39, -0.03), 0.105, 0.1, 0.016, 2, c=0xe0b040, **BRASS); m.ball((0, 1.375, -0.14), (0.026, 0.034, 0.014), 2, 0xff7ab0, glow=0.6); [m.horn([(math.sin(a_) * 0.1, 1.385, -0.03 - math.cos(a_) * 0.1), (math.sin(a_) * 0.13, 1.35, -0.03 - math.cos(a_) * 0.13), (math.sin(a_) * 0.14, 1.3, -0.03 - math.cos(a_) * 0.14)], 0.014, 2, c=0xe0b040, tip=0xfff0b0, n=5, seg=1, m="gilt", shine=0.9) for a_ in (-1.2, -0.8, -0.4, 0.4, 0.8, 1.2)]
    return m.bake(name, pale(c3, c2, 0.4))
@beast
def harpy(): return harpyish("harpy", 0x8a7a6a, 0x4a4a68, 0xe0d0b8)
@beast
def harpyMatron(): return harpyish("harpyMatron", 0x54446a, 0x2a2240, 0xd8c8e8, 1)
@beast
def mimic():
    J = [(0, 0.3, 0), (0, 0.52, 0.27), (0, 0.42, -0.1), (0, 0.44, -0.4), (0, 0.4, -0.7), (-0.34, 0.16, -0.2), (0.34, 0.16, -0.2), (-0.34, 0.16, 0.2), (0.34, 0.16, 0.2)]; m = Clay(J, [-1, 0, 0, 2, 3, 0, 0, 0, 0], vox=0.013, lods=(5200, 1300), soft=0.012); W = dict(c=0x8a5a34, m="planks", rel="bark", amp=0.004, freq=9, shine=0.05); I = dict(c=0x6a6a72, m="steel", shine=0.6); TG = dict(c=0xc84a5a, m="bare", rel="hide", amp=0.004, freq=18, shine=0.7)
    m.bx((0, 0.3, 0), (0.42, 0.22, 0.28), 0, rd=0.025, k=0.006, **W); m.cut((0, 0.42, 0), (0.36, 0.2, 0.22), k=0.01, c_=0x2a0c12, box=True)
    m.rc((-0.17, 0.54, 0), (0.17, 0.54, 0), 0.262, 0.262, 1, k=0.006, **W); m.bx((0, 0.62, 0), (0.42, 0.1, 0.27), 1, rd=0.06, k=0.03, **W); m.cut((0, 0.36, 0), (0.6, 0.165, 0.6), k=0.004, c_=0x2a0c12, box=True) if False else None
    for x in (-0.3, 0.3): m.bx((x, 0.3, 0), (0.03, 0.232, 0.292), 0, rd=0.01, k=0.004, **I).bx((x, 0.66, 0), (0.03, 0.11, 0.283), 1, rd=0.05, k=0.004, **I)
    m.bx((0, 0.1, 0), (0.432, 0.028, 0.292), 0, rd=0.01, k=0.004, **I).bx((0, 0.565, -0.275), (0.07, 0.075, 0.02), 1, rd=0.01, k=0.004, **dict(I, c=0xc8a040))
    for i in range(9): x = -0.34 + i * 0.085; m.horn([(x, 0.5, -0.255), (x, 0.58, -0.285), (x + 0.008, 0.66, -0.262)], 0.026, 0, c=0xe8dcb8, tip=0xfff8e0, n=5, seg=2, shine=0.6); m.horn([(x + 0.042, 0.56, -0.25), (x + 0.042, 0.48, -0.28), (x + 0.036, 0.4, -0.262)], 0.026, 1, c=0xe8dcb8, tip=0xfff8e0, n=5, seg=2, shine=0.6)
    m.path([(0, 0.4, 0.1), (0, 0.46, -0.1), (0, 0.5, -0.32), (0, 0.42, -0.55), (0.03, 0.34, -0.78)], [0.09, 0.1, 0.09, 0.07, 0.03], [2, 2, 3, 4, 4], k=0.03, **TG); m.ball((-0.13, 0.52, -0.12), (0.058, 0.062, 0.05), 1, 0xffd23a, glow=0.8); m.ball((-0.13, 0.52, -0.165), (0.016, 0.044, 0.012), 1, 0x140a08); m.ball((0.13, 0.52, -0.12), (0.058, 0.062, 0.05), 1, 0xffd23a, glow=0.8); m.ball((0.13, 0.52, -0.165), (0.016, 0.044, 0.012), 1, 0x140a08)
    for B, (x, z) in ((5, (-1, -1)), (6, (1, -1)), (7, (-1, 1)), (8, (1, 1))):
        m.path([(x * 0.36, 0.17, z * 0.18), (x * 0.56, 0.32, z * 0.24), (x * 0.62, 0.06, z * 0.32)], [0.05, 0.042, 0.032], [B] * 3, k=0.02, **dict(TG, c=0x7a4a58)); [m.horn([(x * 0.62, 0.05, z * 0.32), (x * 0.62 + a * 0.06, 0.05, z * 0.32 - 0.07), (x * 0.62 + a * 0.1, 0.0, z * 0.32 - 0.13)], 0.022, B, c=0xe0d4b0, n=5, seg=1) for a in (-1, 0, 1)]
    return m.bake("mimic", None)

# ---------------------------------------------------------------- four legs: the same sixteen bones poseBeast already knows
def quadruped(name, l, h, r, neck, up, hd, snout, tail, bushy, leg, a, b, c, eye, **k):
    y, z0, lx = h, l / 2, r * 0.55; J = [(0, y, z0 * 0.7), (0, y, -z0 * 0.7), (0, y + r * 0.35, -z0 - 0.02), (0, y + r * 0.35 + up, -z0 - neck)]
    for z in (-z0 * 0.72, z0 * 0.72):
        for s in (-1, 1): J += [(s * lx, y - r * 0.2, z), (s * lx, y * 0.48, z + (0.05 if z > 0 else -0.01))]
    J += [(0, y + r * 0.4, z0 + r * 0.3), (0, y + r * 0.4, z0 + r * 0.3 + tail * 0.5)]; P = [-1, 0, 1, 2, 1, 4, 1, 6, 0, 8, 0, 10, 0, 12]; m = Clay(J, P, vox=k.get("vox", 0.012), lods=k.get("lods", (3600, 1000)), soft=0.05); S = dict(c=a, m="fur", rel="fur", amp=k.get("amp", 0.006), freq=k.get("freq", 11), shine=0.04); hx, hy, hz = J[3]; T = dict(S, amp=S["amp"] * 0.5, freq=S["freq"] * 1.5); dk = dict(T, c=mix(a, c, 0.55)); ch = k.get("chest", 1.0); mid = k.get("mid", 0.9 if k.get("hoof") else 0.78); nk = k.get("nk", 1.0)
    m.el((0, y - r * 0.06, -z0 * 0.62), (r * 0.92 * ch, r * 1.14 * ch, l * 0.27), 1, k=r * 0.4, **S).el((0, y + r * (0.02 + 0.06 * (mid > 0.8)), 0), (r * mid, r * (mid + 0.06), l * 0.34), 0, k=r * 0.5, **S).el((0, y + r * 0.08, z0 * 0.66), (r * 0.82, r * 0.94, l * 0.23), 0, k=r * 0.4, **S).el((0, y + r * 0.6, -z0 * 0.55), (r * 0.4, r * 0.4, l * 0.2), 1, k=r * 0.4, **S)
    m.rc((0, y + r * 0.2, -z0 * 0.86), (hx, hy, hz + hd * 0.3), r * 0.74 * nk, (r * 0.36 + hd * 0.34) * nk, 1, 3, k=r * 0.4, **S)
    # head: skull, brow, cheek; a muzzle with lips to it; a jaw. Kinds differ by how blunt, how wide, how deep
    w, bl, sn, es = k.get("wide", 1.0), k.get("blunt", 1.0), snout, k.get("eyes", 1.3); fz, my = hz - hd * 0.72, hy - hd * 0.12
    m.el((0, hy + hd * 0.12, hz - hd * 0.1), (hd * 0.76 * w, hd * 0.74, hd * 0.88), 3, k=hd * 0.4, **T).el((0, hy + hd * 0.4, hz - hd * 0.34), (hd * 0.5 * w, hd * 0.36, hd * 0.5), 3, k=hd * 0.3, **T)
    m.rc((0, my, fz + hd * 0.1), (0, my - hd * 0.14, fz - sn * 0.86), hd * 0.44 * w, hd * 0.27 * bl, 3, k=hd * 0.32, **T)
    for s in (-1, 1): m.el((s * hd * 0.15 * bl, my - hd * 0.2, fz - sn * 0.72), (hd * 0.17 * bl, hd * 0.18 * bl, hd * 0.12 + sn * 0.28), 3, k=hd * 0.12, **dict(T, c=mix(a, b, 0.7)))
    m.rc((0, hy - hd * 0.42, hz - hd * 0.4), (0, my - hd * 0.42, fz - sn * 0.66), hd * 0.3 * w, hd * 0.15 * bl, 3, k=hd * 0.16, **dict(T, c=b)); m.cut((0, my - hd * 0.33, fz - sn * 0.66), (hd * 0.36 * w * bl, hd * 0.035, sn * 0.46 + hd * 0.08), k=hd * 0.06, c_=0x3a1a1c)
    ny, nz = my - hd * 0.02, fz - sn * 0.86 - hd * 0.24 * bl; m.el((0, ny, nz + hd * 0.03), (hd * 0.17 * bl * w, hd * 0.115 * bl, hd * 0.1), 3, c=k.get("nose", 0x1c1618), k=hd * 0.05, m="bare", shine=0.7)
    for s in (-1, 1):
        m.cut((s * hd * 0.085 * bl * w, ny - hd * 0.015, nz - hd * 0.055), (hd * 0.045 * bl, hd * 0.035 * bl, hd * 0.05), k=hd * 0.02, c_=0x0c0808)
        m.rc((s * hd * 0.6 * w, hy + hd * 0.46, hz - hd * 0.42), (s * hd * 0.2, hy + hd * 0.34, hz - hd * 0.94), hd * 0.12, hd * 0.1, 3, k=hd * 0.13, **dk); m.el((s * hd * 0.56 * w, hy - hd * 0.1, hz - hd * 0.42), (hd * 0.3, hd * 0.3, hd * 0.36), 3, k=hd * 0.2, **T)
        ex, ey, ez = s * hd * 0.45 * w, hy + hd * 0.2, hz - hd * 0.71; m.cut((ex * 1.06, ey, ez - hd * 0.16), (hd * 0.17 * es, hd * 0.125 * es, hd * 0.16), e=(0, 0, s * 0.22), k=hd * 0.07, c_=mix(a, 0x100808, 0.86)); m.eye((ex, ey, ez), (hd * 0.135 * es, hd * 0.125 * es, hd * 0.115 * es), 3, eye, 0x120a08, glow=k.get("lit", 0.7 if k.get("fangs") or name in ("boar", "stag") else 0.28) if eye > 0x202020 else 0.0)
        if k.get("fangs"): teeth(m, 3, [(s * hd * q * bl, my - hd * 0.27, fz - sn * v) for q, v in ((0.13, 1.0), (0.21, 0.72), (0.24, 0.42))], hd * 0.13, c=0xf0e8d0); m.horn([(s * hd * 0.185 * bl, my - hd * 0.24, fz - sn * 0.9), (s * hd * 0.2 * bl, my - hd * 0.42, fz - sn * 0.92), (s * hd * 0.19 * bl, my - hd * 0.56, fz - sn * 0.88)], hd * 0.055, 3, c=0xf0e8d0, tip=0xfffaf0, n=6, seg=2, shine=0.6)
        E = k.get("ear", "point"); u = hd
        el_ = k.get("earl", 1.0)
        if E == "point": m.horn([(s * u * 0.46, hy + u * 0.5, hz + u * 0.02), (s * u * 0.64, hy + u * (0.5 + 0.6 * el_), hz + u * 0.04), (s * u * 0.7, hy + u * (0.5 + 1.15 * el_), hz + u * 0.14)], [u * 0.34, u * 0.3, 0.004], 3, c=a, tip=c, n=8, seg=3, m="fur", flat=0.5, shine=0.02); m.horn([(s * u * 0.46, hy + u * 0.62, hz - u * 0.09), (s * u * 0.62, hy + u * (0.5 + 0.55 * el_), hz - u * 0.08), (s * u * 0.68, hy + u * (0.5 + 0.98 * el_), hz + u * 0.06)], [u * 0.2, u * 0.19, 0.003], 3, c=mix(b, 0x6a4048, 0.55), tip=mix(b, 0x6a4048, 0.3), n=6, seg=2, m="bare", flat=0.35, shine=0.02)
        elif E == "round": m.el((s * u * 0.66, hy + u * 0.78, hz + u * 0.1), (u * 0.26, u * 0.28, u * 0.12), 3, k=u * 0.12, **dk); m.cut((s * u * 0.67, hy + u * 0.78, hz - u * 0.02), (u * 0.16, u * 0.17, u * 0.1), k=u * 0.06, c_=mix(c, 0x6a4a40, 0.5))
        elif E == "flop": m.horn([(s * u * 0.55, hy + u * 0.62, hz), (s * u * 0.95, hy + u * 0.75, hz - 0.01), (s * u * 1.15, hy + u * 0.3, hz - 0.03)], [u * 0.24, u * 0.32, u * 0.06], 3, c=mix(a, c, 0.6), tip=c, n=8, seg=3, m="fur", flat=0.36, shine=0.02)
        elif E == "wide": m.horn([(s * u * 0.6, hy + u * 0.45, hz), (s * u * 1.3, hy + u * 0.62, hz + 0.02), (s * u * 1.95, hy + u * 0.5, hz + 0.04)], [u * 0.18, u * 0.35, 0.006], 3, c=mix(a, c, 0.3), tip=c, n=8, seg=3, m="fur", flat=0.4, shine=0.02); m.horn([(s * u * 0.78, hy + u * 0.47, hz - u * 0.07), (s * u * 1.3, hy + u * 0.62, hz - u * 0.02), (s * u * 1.8, hy + u * 0.52, hz + 0.03)], [u * 0.09, u * 0.21, 0.004], 3, c=mix(b, 0xa86a60, 0.4), n=6, seg=2, m="bare", flat=0.3, shine=0.02)
        for i in (0, 1):                                                                                                                      # fore, hind
            A = 4 + (0 if s < 0 else 2) + i * 4; x, ay, az = J[A]; _, by, bz = J[A + 1]; g = leg
            if i == 0: m.el((x * 1.08, ay + r * 0.2, az), (r * 0.34 + g * 0.8, r * 0.62, r * 0.5 + g), A, k=r * 0.3, **S).rc((x, ay, az), (x, by, bz), g * 1.75, g * 1.1, A, A + 1, k=g, **S).rc((x, by, bz), (x, min(0.09, g * 2.0), az), g * 1.12, g * 0.82, A + 1, k=g * 0.7, **dk)
            else: hk = (x, by * 0.62, bz + g * 1.6 + 0.03); m.el((x * 1.06, ay + r * 0.05, az), (r * 0.36 + g * 0.9, r * 0.74, r * 0.62 + g), A, k=r * 0.3, **S).rc((x, ay - r * 0.2, az), (x, by + 0.02, bz - 0.02), g * 2.2, g * 1.25, A, A + 1, k=g, **S).rc((x, by, bz - 0.01), hk, g * 1.25, g * 0.82, A + 1, k=g * 0.7, **dk).rc(hk, (x, min(0.08, g * 1.8), az + 0.0), g * 0.85, g * 0.8, A + 1, k=g * 0.6, **dk)
            if k.get("hoof"): m.horn([(x, 0.13, az), (x, 0.07, az - 0.005), (x, 0.0, az - g * 0.5)], [g * 0.9, g * 1.05, g * 1.2], A + 1, c=0x2a201c, n=7, seg=1, shine=0.4)
            else:
                m.el((x, min(0.045, g * 1.0), az - g * 0.6), (g * 1.35, min(0.05, g * 1.05) + g * 0.2, g * 1.9), A + 1, k=g * 0.6, **dk)
                for q in (-1, 0, 1): m.el((x + q * g * 0.8, min(0.034, g * 0.75), az - g * 2.2), (g * 0.5, min(0.032, g * 0.7) + g * 0.1, g * 0.7), A + 1, k=g * 0.25, **dk); m.horn([(x + q * g * 0.8, min(0.045, g), az - g * 2.7), (x + q * g * 0.85, min(0.04, g * 0.9), az - g * 3.2), (x + q * g * 0.88, 0.0, az - g * 3.6)], g * k.get("claw", 0.24), A + 1, c=0x201816, tip=0x5a4a44, n=5, seg=1, shine=0.5)
    tz = z0 + r * 0.3; lk = k.get("locks", 0); mn_ = k.get("mane") or name == "fox"
    if lk:                                                                                                                                    # locks, laid back along the flank, the lower ones longer
        rn = np.random.default_rng(23); L = k.get("tuft", 0.16)
        for i in range(lk):
            t = (i + 0.5) / lk; z = -z0 * 0.98 + (i * 0.618 % 1) * l * 0.98; q = 0.75 + 2.0 * (i * 0.382 % 1); s = 1 if i % 2 else -1; f = 1.0 if z < -z0 * 0.2 else 0.84; x_, y_ = s * math.sin(q) * r * 0.74 * f, y + math.cos(q) * r * 0.8 * f
            tufts(m, 1 if z < 0 else 0, [(x_, y_, z)], L * (0.75 + 0.35 * (q > 1.9)), r * 0.15, mix(a, b, 0.12 + 0.2 * (q > 2.0)) if i % 3 else mix(a, c, 0.3), mix(a, b, 0.42 if q > 1.7 else 0.1), d=(s * 0.2, -0.28 - 0.25 * (q > 2.0), 1), seed=i, spread=0.35, flat=0.42)
        for s in (-1, 1):                                                                                                                     # cheeks, elbows, the backs of the thighs
            if mn_: tufts(m, 3, [(s * hd * 0.6 * w, hy + hd * (0.1 - 0.24 * i), hz - hd * 0.12) for i in range(4)], L * 0.7, hd * 0.3, mix(a, b, 0.2), mix(a, b, 0.6), d=(s * 0.45, -0.4, 1), seed=5, spread=0.2, flat=0.4)
            for A, zz in ((4 if s < 0 else 6, -z0 * 0.72), (8 if s < 0 else 10, z0 * 0.72)): tufts(m, A, [(s * lx * 1.05, y - r * (0.35 + 0.3 * i), zz + leg * (0.5 + (1.2 if zz > 0 else 0))) for i in range(3)], L * 0.7, r * 0.15, mix(a, c, 0.3), a, d=(0, -0.7, 1), seed=A, spread=0.3, flat=0.45)
    if bushy > 0.03: m.path([(0, y + r * 0.35, tz - 0.06), (0, y + r * 0.35, tz + tail * 0.35), (0, y + r * 0.1, tz + tail * 0.75), (0, y - r * 0.1, tz + tail)], [bushy * 0.6, bushy * 1.0, bushy * 0.95, bushy * 0.25], [0, 12, 13, 13], k=0.03, **S); tt = k.get("tailtip", c); tufts(m, 13, [(math.sin(w) * bushy * 0.6, y + r * 0.15 + math.cos(w) * bushy * 0.5, tz + tail * (0.55 + 0.05 * (i % 3))) for i, w in enumerate(np.linspace(0, 6.28, 9)[:-1])], tail * 0.42, bushy * 0.45, a, tt, d=(0, -0.35, 1), seed=2, spread=0.4); tufts(m, 12, [(math.sin(w_) * bushy * 0.7, y + r * 0.28 + math.cos(w_) * bushy * 0.6, tz + tail * 0.2) for w_ in np.linspace(0, 6.28, 8)[:-1]], tail * 0.3, bushy * 0.42, a, mix(a, tt, 0.4), d=(0, -0.2, 1), seed=6, spread=0.35)
    else: m.horn([(0, y + r * 0.35, tz - 0.05), (0, y + r * 0.45, tz + tail * 0.4), (0, y + r * 0.1, tz + tail * 0.9)], [0.03, 0.018, 0.012], 12, c=a, tip=c, n=5, m="fur"); tufts(m, 13, [(0, y + r * 0.12, tz + tail * 0.85)] * 3, 0.1, 0.02, c, c, d=(0, -1, 0.3), seed=3)
    mn = k.get("mane", 0)
    if mn:
        pts = []; rn = np.random.default_rng(9)
        for i in range(int(20 * mn)): t = i / (20 * mn); z = hz + hd * 0.4 + t * (neck + l * 0.62); yy = (hy + hd * 0.55 if z < -z0 - neck * 0.5 else y + r * 0.95 + up * max(0, (-(z + z0) / neck)) * 0.8); x = (rn.random() - 0.5) * r * 0.9; pts.append((x, yy - abs(x) * 0.6, z, 2 if z < -z0 else 1 if z < 0 else 0))
        for p in pts: tufts(m, p[3], [p[:3]], k.get("tuft", 0.16), r * 0.17, mix(a, c, 0.5), c, d=(0, 0.62, 1), seed=int(p[2] * 999) % 97, spread=0.5)
        for i in range(12): w = i / 12 * 2 * math.pi; tufts(m, 2, [(math.sin(w) * r * 0.66, y + r * 0.3 + up * 0.4 + math.cos(w) * r * 0.66, -z0 - neck * 0.35)], k.get("tuft", 0.16) * 1.05, r * 0.2, a, mix(a, b, 0.5), d=(math.sin(w) * 0.4, -0.25, 1), seed=i, spread=0.3)
    return m, S, J, (hx, hy, hz)
@beast
def wolf(): m, *_ = quadruped("wolf", 0.95, 0.72, 0.2, 0.3, 0.24, 0.168, 0.165, 0.55, 0.09, 0.05, 0x6f7480, 0xd4d6da, 0x343846, 0xffc83a, mane=1.1, locks=44, fangs=1, earl=1.05, vox=0.0105, lods=(5600, 1200)); return m.bake("wolf", under(0xd8d8da, 0x40434e, 0.75))
@beast
def boar():
    m, S, J, H = quadruped("boar", 0.95, 0.55, 0.3, 0.16, 0.02, 0.2, 0.24, 0.2, 0.02, 0.05, 0x6a4a38, 0x8a6a50, 0x2e2220, 0xff6a3a, mane=1.3, ear="flop", hoof=1, blunt=1.5, tuft=0.19, chest=1.08, locks=30, nose=0x5a3a3a, lods=(4800, 1100)); x, y, z = H; u = 0.2
    for s in (-1, 1): m.horn([(s * u * 0.36, y - u * 0.35, z - u - 0.1), (s * u * 0.8, y - u * 0.3, z - u - 0.18), (s * u * 0.9, y + 0.05, z - u - 0.2), (s * u * 0.7, y + 0.17, z - u - 0.14)], [0.028, 0.024, 0.016, 0.002], 3, c=0xd8c898, tip=0xfff4d8, n=7, shine=0.6); m.horn([(s * u * 0.3, y - u * 0.3, z - u - 0.18), (s * u * 0.55, y - u * 0.2, z - u - 0.24), (s * u * 0.55, y + 0.06, z - u - 0.25)], [0.02, 0.015, 0.002], 3, c=0xd8c898, tip=0xfff4d8, n=6, shine=0.6)
    return m.bake("boar", under(0x8a6a50, 0x2e2220, 0.6))
@beast
def bear(): m, *_ = quadruped("bear", 1.35, 0.95, 0.42, 0.26, 0.14, 0.275, 0.15, 0.1, 0.06, 0.12, 0x6a4a36, 0x9a7a58, 0x33241e, 0xff9a4a, ear="round", mane=0.6, claw=0.3, wide=1.1, blunt=1.3, amp=0.012, freq=8, vox=0.015, tuft=0.19, locks=56, fangs=1, eyes=0.85, lods=(6200, 1400)); return m.bake("bear", under(0x8a6a4c, 0x3a2820, 0.55))
@beast
def deer():
    m, S, J, (x, y, z) = quadruped("deer", 0.95, 0.98, 0.19, 0.42, 0.5, 0.1, 0.16, 0.12, 0.05, 0.03, 0xb07a4a, 0xf0dcc0, 0x6a4430, 0x1a1210, ear="wide", hoof=1, lods=(3800, 950), amp=0.003, blunt=1.1, eyes=1.7); A = [(0.04, 0.07, 0), (0.17, 0.26, 0.06), (0.25, 0.5, 0.02), (0.15, 0.72, -0.06)]
    for s in (-1, 1): m.horn([(s * a, y + b, z + c) for a, b, c in A], [0.021, 0.018, 0.013, 0.003], 3, c=0xa88a60, tip=0xf0e4c8, n=6, m="bark"); [m.horn([(s * A[i][0], y + A[i][1], z + A[i][2]), (s * (A[i][0] + dx * 0.5), y + A[i][1] + dy * 0.6, z + A[i][2] + dz * 0.7), (s * (A[i][0] + dx), y + A[i][1] + dy, z + A[i][2] + dz)], [0.014, 0.01, 0.002], 3, c=0xb8986a, tip=0xf0e4c8, n=5, seg=1, m="bark") for i, dx, dy, dz in ((1, 0.08, 0.15, -0.15), (2, 0.13, 0.15, -0.06), (2, -0.05, 0.14, -0.13))]
    base = under(0xf4e4cc, 0x7a4c30, 0.7)
    def tone(v, N, C, ao): C = base(v, N, C, ao); a, b = worley(v * 13); s = ((a < 0.27) & (v[:, 1] > 0.92) & (v[:, 2] > -0.4) & (N[:, 1] > 0.0))[:, None] * 0.75; return C * (1 - s) + hexc(0xf8ecd8) * s
    return m.bake("deer", tone)
@beast
def cow():
    m, S, J, (x, y, z) = quadruped("cow", 1.3, 0.95, 0.36, 0.32, 0.12, 0.16, 0.22, 0.6, 0.02, 0.065, 0xf0e8dc, 0xe8c8b8, 0x4a3028, 0x1a1210, ear="wide", hoof=1, blunt=1.75, wide=1.08, vox=0.0145, lods=(4000, 950), amp=0.003, nose=0x8a5a58, eyes=1.35)
    for s in (-1, 1): m.horn([(s * 0.08, y + 0.1, z), (s * 0.2, y + 0.13, z - 0.01), (s * 0.25, y + 0.26, z - 0.05)], [0.034, 0.026, 0.003], 3, c=0xe8dcc0, tip=0x4a4038, n=7, shine=0.4)
    def tone(v, N, C, ao): n = fbm(v * 1.9 + 3.1); s = np.clip((n - 0.5) * 30, 0, 1)[:, None]; return C * (1 - s) + hexc(0x7a4a34) * s
    return m.bake("cow", tone)
@beast
def dog(): m, *_ = quadruped("dog", 0.6, 0.45, 0.138, 0.13, 0.19, 0.128, 0.078, 0.32, 0.05, 0.035, 0xc88a4a, 0xf4e6cc, 0x7a4c30, 0x1a1210, ear="flop", vox=0.0085, lods=(4000, 950), amp=0.004, blunt=1.2, eyes=1.45, nk=0.84, locks=20, tuft=0.085, tailtip=0xfff4e0); return m.bake("dog", under(0xf8ecd8, 0xa86a38, 0.8))
@beast
def gaunt():
    m, S, J, (x, y, z) = quadruped("gaunt", 1.15, 1.0, 0.19, 0.44, 0.3, 0.16, 0.28, 0.9, 0.04, 0.045, 0x3a3248, 0xc8c0cc, 0x1c1826, 0x9fe8ff, ear="none", amp=0.004, chest=1.05, lods=(5200, 1150), claw=0.4, fangs=1); B = dict(BONE, c=0xd8d2dc); u = 0.16; l, h, r, z0 = 1.15, 1.0, 0.19, 0.575
    m.el((0, y + u * 0.2, z - u * 0.25), (u * 0.8, u * 0.72, u * 0.95), 3, k=0.01, **B).rc((0, y + u * 0.0, z - u * 0.7), (0, y - u * 0.16, z - u * 0.8 - 0.27), u * 0.46, u * 0.26, 3, k=0.03, **B)
    for s in (-1, 1):
        m.cut((s * u * 0.42, y + u * 0.2, z - u * 0.95), (u * 0.25, u * 0.22, u * 0.3), k=0.01, c_=0x08060c); m.ball((s * u * 0.41, y + u * 0.19, z - u * 0.82), u * 0.13, 3, 0x9fe8ff, glow=1.0); m.horn([(s * u * 0.5, y + u * 0.7, z), (s * u * 1.0, y + u * 1.4, z + 0.12), (s * u * 0.9, y + u * 1.9, z + 0.32), (s * u * 0.6, y + u * 1.8, z + 0.5)], [0.034, 0.028, 0.018, 0.003], 3, c=0x6a6070, tip=0xd8d2dc, n=7, ridge=0.1)
        for i in range(5): zz = -z0 * 0.95 + i * 0.13; m.path([(s * 0.03, h + r * 0.75, zz), (s * r * 0.98, h + r * 0.2, zz + 0.01), (s * r * 0.86, h - r * 0.7, zz + 0.02), (s * 0.03, h - r * 1.05, zz + 0.01)], [0.013, 0.015, 0.013, 0.008], [1 if zz < 0 else 0] * 4, k=0.008, **B)
    for i in range(13): t = i / 12; zz = z + 0.12 + t * (0.44 + 1.0); yy = (h + r * 0.35 + 0.3 * max(0, -(zz + z0) / 0.44) + r * 0.7) if zz < -z0 else h + r * 0.85; m.horn([(0, yy - 0.03, zz), (0, yy + 0.09, zz + 0.04), (0, yy + 0.2 * (1 - 0.4 * t), zz + 0.12)], 0.024, 2 if zz < -z0 else 1 if zz < 0 else 0, c=0xb0a8b8, tip=0xf0ecf4, n=5, seg=2)
    return m.bake("gaunt", under(0x4a4060, 0x17131f, 0.6))
# ---------------------------------------------------------------- wings alone: 0 body 1 head 2 wl 3 wl2 4 wr 5 wr2 6 tail
def flyer(name, s, a, b, c, eye, skin=0):
    J = [(0, 0, 0), (0, 0.06 * s, -0.24 * s), (-0.09 * s, 0.05 * s, -0.05 * s), (-0.5 * s, 0.05 * s, -0.05 * s), (0.09 * s, 0.05 * s, -0.05 * s), (0.5 * s, 0.05 * s, -0.05 * s), (0, 0.02 * s, 0.24 * s)]; m = Clay(J, [-1, 0, 0, 2, 0, 4, 0], vox=0.008 * s / 0.6, lods=(2200, 700), soft=0.03); S = dict(c=a, m="fur" if skin else "plume", rel="fur", amp=0.004 * s, freq=16 / s, shine=0.06)
    m.el((0, 0, 0), (0.105 * s, 0.1 * s, 0.2 * s), 0, k=0.04 * s, **S).el((0, -0.01 * s, -0.12 * s), (0.1 * s, 0.1 * s, 0.12 * s), 0, k=0.04 * s, **dict(S, c=mix(a, b, 0.5))).rc((0, 0.02 * s, -0.16 * s), J[1], 0.07 * s, 0.06 * s, 0, 1, k=0.03 * s, **S).el((0, 0.08 * s, -0.29 * s), (0.068 * s, 0.066 * s, 0.078 * s), 1, k=0.03 * s, **S)
    for q in (-1, 1): m.ball((q * 0.044 * s, 0.098 * s, -0.335 * s), 0.021 * s, 1, eye, glow=0.9 if eye > 0x222222 else 0, n=9); m.ball((q * 0.053 * s, 0.106 * s, -0.347 * s), 0.0055 * s, 1, 0xffffff, glow=0.7, n=5)
    for q, A in ((-1, 2), (1, 4)):
        if skin: wing_skin(m, q, dict(S, amp=0), [(0.08 * s, 0.05 * s, -0.05 * s), (0.3 * s, 0.09 * s, -0.12 * s), (0.5 * s, 0.05 * s, -0.08 * s)], [(1.02 * s, 0.04 * s, 0.0), (0.92 * s, 0.03 * s, 0.2 * s), (0.7 * s, 0.03 * s, 0.26 * s), (0.5 * s, 0.03 * s, 0.24 * s)], (0.06 * s, 0.02 * s, 0.2 * s), (A, A, A + 1), c, mix(c, b, 0.4), r=0.017 * s, thick=0.003 * s); m.horn([(q * 0.035 * s, 0.13 * s, -0.28 * s), (q * 0.08 * s, 0.22 * s, -0.27 * s), (q * 0.1 * s, 0.31 * s, -0.24 * s)], [0.03 * s, 0.036 * s, 0.004 * s], 1, c=a, tip=c, n=6, seg=2, flat=0.4, m="fur"); m.horn([(q * 0.012 * s, 0.045 * s, -0.365 * s), (q * 0.013 * s, 0.015 * s, -0.375 * s), (q * 0.012 * s, -0.012 * s, -0.365 * s)], 0.008 * s, 1, c=0xf4ecd8, n=4, seg=1); m.horn([(q * 0.04 * s, -0.08 * s, 0.1 * s), (q * 0.05 * s, -0.14 * s, 0.12 * s), (q * 0.05 * s, -0.17 * s, 0.08 * s)], 0.012 * s, 0, c=0x2a2020, n=4, seg=1)
        else: wing_feather(m, q, dict(S, amp=0), [(0.08 * s, 0.05 * s, -0.05 * s), (0.28 * s, 0.07 * s, -0.12 * s), (0.5 * s, 0.05 * s, -0.08 * s)], (0.78 * s, 0.05 * s, -0.03 * s), (A, A, A + 1), a, mix(a, c, 0.5), c, size=0.52 * s, n=(3, 4, 6)); m.horn([(q * 0.04 * s, -0.08 * s, 0.05 * s), (q * 0.045 * s, -0.16 * s, 0.08 * s), (q * 0.05 * s, -0.19 * s, 0.02 * s)], 0.012 * s, 0, c=0x3a3030, n=4, seg=1)
    if skin: m.el((0, 0.06 * s, -0.36 * s), (0.034 * s, 0.03 * s, 0.03 * s), 1, k=0.015 * s, **dict(S, c=b))
    else:
        m.horn([(0, 0.088 * s, -0.35 * s), (0, 0.082 * s, -0.42 * s), (0, 0.05 * s, -0.485 * s)], [0.03 * s, 0.021 * s, 0.002 * s], 1, c=0x3a3638 if name == "crow" else 0xe0a040, n=6, seg=2, shine=0.6); [m.horn([(x * 0.012 * s, 0.01 * s, 0.18 * s), (x * 0.03 * s, 0.01 * s, 0.33 * s), (x * 0.05 * s, 0.0, 0.5 * s)], [0.014 * s, 0.034 * s, 0.004 * s], 6, c=a, tip=c, n=5, seg=2, flat=0.2, m="fur") for x in (-2, -1, 0, 1, 2)]; tufts(m, 1, [(x * 0.02 * s, 0.13 * s, -0.27 * s) for x in (-1, 0, 1)], 0.1 * s, 0.018 * s, a, c, d=(0, 0.35, 1))
    return m.bake(name, under(b, c, 0.5))
@beast
def bat(): return flyer("bat", 1.1, 0x4a3850, 0x9a6a6a, 0x34243c, 0xff5a4a, 1)
@beast
def crow(): return flyer("crow", 0.6, 0x34323e, 0x4a4658, 0x1a1822, 0xffd24a)

# ---------------------------------------------------------------- scales
def wyrm(name, sk, belly, back, horn, glow, wings=1, fore=1, bulk=1.0, nk=1.0, crest=1, old=0, vox=0.024, lods=(9000, 2000)):
    N_ = [(0, 1.62, -0.98), (0, 1.62 + 0.28 * nk, -1.0 - 0.3 * nk), (0, 1.62 + 0.6 * nk, -1.0 - 0.48 * nk), (0, 1.62 + 0.86 * nk, -1.0 - 0.68 * nk)]; hd = (0, 1.62 + 0.96 * nk, -1.0 - 0.86 * nk); X, Y, Z = hd; T_ = [(0, 1.24, 1.15), (0, 1.12, 1.68), (0, 0.95, 2.2), (0, 0.78, 2.72), (0, 0.68, 3.22)]; end = (0, 0.7, 3.85)
    J = [(0, 1.25, 0.6), (0, 1.35, -0.45)] + N_ + [hd, (0, Y - 0.08, Z - 0.02)] + T_; P = [-1, 0, 1, 2, 3, 4, 5, 6, 0, 8, 9, 10, 11]
    legs = []
    for s in (-1, 1): J += [(s * 0.36, 1.22, -0.6), (s * 0.5, 0.74, -0.38), (s * 0.46, 0.22, -0.62)]; P += [1, len(J) - 3, len(J) - 2]; legs.append((len(J) - 3, s, 0))
    for s in (-1, 1): J += [(s * 0.34, 1.15, 0.62), (s * 0.52, 0.72, 0.38), (s * 0.48, 0.32, 0.86)]; P += [0, len(J) - 3, len(J) - 2]; legs.append((len(J) - 3, s, 1))
    for s in (-1, 1): J += [(s * 0.24, 1.72, -0.42), (s * 0.95, 2.2, -0.05), (s * 1.75, 2.35, -0.5)]; P += [1, len(J) - 3, len(J) - 2]
    m = Clay(J, P, vox=vox, lods=lods, soft=0.055); b = bulk; S = dict(c=sk, m="scales", rel="scale", amp=0.011, freq=5.4, shine=0.3); T = dict(S, amp=0.006, freq=9); B_ = dict(c=belly, m="hide", rel="hide", amp=0.004, freq=6, shine=0.22)
    m.el((0, 1.36, -0.45), (0.46 * b, 0.5 * b, 0.62), 1, k=0.2, **S).el((0, 1.28, 0.15), (0.38 * b, 0.4 * b, 0.6), 0, k=0.25, **S).el((0, 1.24, 0.68), (0.38 * b, 0.38 * b, 0.5), 0, k=0.2, **S)
    q = [(0, 1.5, -0.7)] + N_ + [hd]; R = [0.36 * b, 0.28 * b, 0.22 * b, 0.18 * b, 0.155 * b, 0.14 * b]; m.path(q, R, [1, 2, 3, 4, 5, 6], k=0.12, **S); m.path([(0, 1.25, 0.85)] + T_ + [end], [0.32 * b, 0.25 * b, 0.19 * b, 0.14 * b, 0.1 * b, 0.065 * b, 0.02], [0, 8, 9, 10, 11, 12, 12], k=0.1, **S)
    # plates down the throat and belly
    line = [(0, 0.88, 0.75, 0), (0, 0.87, 0.55, 0), (0, 0.86, 0.35, 0), (0, 0.86, 0.15, 0), (0, 0.86, -0.05, 1), (0, 0.86, -0.25, 1), (0, 0.87, -0.45, 1), (0, 0.93, -0.66, 1), (0, 1.05, -0.86, 1)]
    for x, y, z, bn in line: m.el((x, y + 0.05 * (1 - b), z), (0.23 * b, 0.075, 0.135), bn, e=(0.12, 0, 0), k=0.02, **B_)
    for i in range(12): t = i / 11 * 4.6; k_ = min(int(t), 4); f = t - k_; p = V(*q[k_]) * (1 - f) + V(*q[k_ + 1]) * f; d = V(*q[k_ + 1]) - V(*q[k_]); d /= np.linalg.norm(d); n = np.array([0, d[2], -d[1]]); n = n if n[2] < 0 else -n; r = R[k_] * (1 - f) + R[k_ + 1] * f; c = p + n * r * 0.72; m.el(tuple(c), (r * 0.62, 0.06, r * 0.42), [1, 2, 3, 4, 5, 6][k_], e=(math.atan2(-d[1], -d[2]) * -1 + 1.57, 0, 0), k=0.015, **B_)
    # the head: a wedge, brows like eaves, a jaw of its own
    h = 1.0 + 0.12 * old; H = lambda x, y, z: (X + x * h, Y + y * h, Z + z * h)
    m.el(H(0, 0.05, -0.02), (0.17 * h, 0.15 * h, 0.23 * h), 6, k=0.08, **T).path([H(0, 0.06, -0.12), H(0, 0.03, -0.36), H(0, -0.0, -0.6)], [0.13 * h, 0.1 * h, 0.075 * h], [6] * 3, k=0.06, **T).el(H(0, 0.015, -0.6), (0.085 * h, 0.06 * h, 0.09 * h), 6, k=0.04, **T); m.path([H(0, -0.1, -0.04), H(0, -0.135, -0.3), H(0, -0.125, -0.56)], [0.1 * h, 0.068 * h, 0.045 * h], [7] * 3, k=0.02, **dict(T, c=mix(sk, belly, 0.45))); m.cut(H(0, -0.065, -0.42), (0.13 * h, 0.022 * h, 0.27 * h), k=0.025, c_=0x4a141a)
    for s in (-1, 1):
        m.rc(H(s * 0.13, 0.17, 0.02), H(s * 0.06, 0.11, -0.3), 0.045 * h, 0.03 * h, 6, k=0.03, **dict(T, c=mix(sk, back, 0.6))); m.cut(H(s * 0.115, 0.085, -0.16), (0.045 * h, 0.032 * h, 0.06 * h), e=(0, s * 0.3, s * 0.2), k=0.02, c_=0x1a0c0c); m.eye(H(s * 0.103, 0.085, -0.16), (0.032 * h, 0.03 * h, 0.04 * h), 6, glow, None, glow=1.0); m.ball(H(s * 0.131, 0.085, -0.172), (0.006 * h, 0.022 * h, 0.01 * h), 6, 0x120808); m.el(H(s * 0.045, 0.05, -0.63), (0.026 * h, 0.022 * h, 0.03 * h), 6, k=0.015, **T); m.cut(H(s * 0.052, 0.052, -0.665), (0.012 * h, 0.01 * h, 0.02 * h), k=0.006, c_=0x1a0808)
        m.horn([H(s * 0.1, 0.14, 0.08), H(s * 0.2, 0.27, 0.28), H(s * 0.24, 0.33, 0.55), H(s * 0.18, 0.42 + 0.1 * old, 0.8 + 0.2 * old)], [0.065 * h, 0.052 * h, 0.034 * h, 0.004], 6, c=horn, tip=mix(horn, 0xffffff, 0.45), n=9, ridge=0.1, shine=0.45); m.horn([H(s * 0.15, 0.04, 0.08), H(s * 0.27, 0.06, 0.24), H(s * 0.34, 0.14, 0.42)], [0.04 * h, 0.03 * h, 0.003], 6, c=horn, tip=mix(horn, 0xffffff, 0.4), n=7, ridge=0.08)
        for i in range(3 + old): m.horn([H(s * 0.13, -0.06 - i * 0.015, 0.02 - i * 0.07), H(s * 0.2, -0.1 - i * 0.03, 0.09 - i * 0.06), H(s * 0.25, -0.14 - i * 0.04, 0.2 - i * 0.05)], 0.022 * h, 6 if i == 0 else 7, c=horn, tip=mix(horn, 0xffffff, 0.4), n=5, seg=2)
        teeth(m, 6, [H(s * (0.072 - 0.022 * i / 6), -0.04, -0.24 - i * 0.058) for i in range(7)], 0.055 * h, c=0xf0e6cc); m.horn([H(s * 0.06, -0.02, -0.6), H(s * 0.068, -0.1, -0.62), H(s * 0.062, -0.165, -0.6)], 0.02 * h, 6, c=0xf0e6cc, n=6, seg=2); teeth(m, 7, [H(s * (0.062 - 0.02 * i / 5), -0.1, -0.27 - i * 0.055) for i in range(5)], 0.05 * h, c=0xf0e6cc, up=True)
    # the ridge
    sp = [(0, 1.62 + 0.96 * nk + 0.13, -1.0 - 0.8 * nk, 6)] + [(0, y + r * 0.92, z + 0.06, bn) for (x, y, z), r, bn in zip(N_[::-1], (0.15 * b, 0.17 * b, 0.21 * b, 0.27 * b), (5, 4, 3, 2))]; dense = []
    path_ = sp + [(0, 1.84 * (0.96 + 0.04 * b), -0.55, 1), (0, 1.82 * (0.96 + 0.04 * b), -0.25, 1), (0, 1.7, 0.1, 0), (0, 1.62, 0.45, 0), (0, 1.58, 0.8, 0)] + [(0, y + r * 0.92, z, bn) for (x, y, z), r, bn in zip(T_, (0.24 * b, 0.18 * b, 0.135 * b, 0.095 * b, 0.06 * b), (8, 9, 10, 11, 12))] + [(0, 0.72, 3.6, 12)]
    for a_, b__ in zip(path_, path_[1:]): dense += [a_, tuple((a_[i] + b__[i]) / 2 for i in range(3)) + (a_[3],)]
    for i, (x, y, z, bn) in enumerate(dense): t = i / len(dense); g = (0.13 + 0.13 * math.sin(min(1, t * 2.2) * math.pi)) * crest * (1 + 0.35 * old); m.horn([(0, y - 0.03, z - 0.02), (0, y + g * 0.6, z + 0.06), (0, y + g, z + 0.17)], [0.05 * crest, 0.036 * crest, 0.003], bn, c=back, tip=horn, n=5, seg=2, flat=0.45, shine=0.3)
    if old:
        for s in (-1, 1):
            for i in range(9): z = -0.75 + i * 0.2; m.horn([(s * 0.3 * b, 1.58, z), (s * 0.42 * b, 1.72, z + 0.06), (s * 0.48 * b, 1.82, z + 0.2)], 0.045, 1 if z < -0.1 else 0, c=back, tip=horn, n=5, seg=2)
            for i in range(5): m.horn([(s * 0.03, 0.7 + 0.0 * i, 3.3 + i * 0.09), (s * (0.16 + 0.02 * i), 0.74, 3.4 + i * 0.09), (s * (0.27 + 0.03 * i), 0.8, 3.55 + i * 0.09)], 0.04, 12, c=horn, tip=0xfff4dc, n=6, seg=2)
            if s > 0: m.circle(H(0, 0.4, 0.52), 0.3, 6, 0xff8ae8, "d", face=(0, 0.35, -1), glow=0.8, r=0.0095)
            m.horn([H(s * 0.05, 0.17, 0.0), H(s * 0.09, 0.36, 0.1), H(s * 0.07, 0.56, 0.3)], [0.04, 0.03, 0.003], 6, c=horn, tip=0xfff4dc, n=7, ridge=0.1)
    else: m.horn([(0, 0.7, 3.72), (0, 0.72, 3.92), (0, 0.7, 4.15)], [0.03, 0.12, 0.005], 12, c=back, tip=horn, n=6, seg=2, flat=0.3)
    for A, s, hind in legs:
        if not hind and not fore: continue
        a_, k_, w = J[A], J[A + 1], J[A + 2]; g = (1.15 if hind else 1.0) * b; m.el((a_[0] * 1.02, a_[1] - 0.02, a_[2]), (0.17 * g, 0.3 * g, 0.26 * g), A, k=0.12, **S).rc(a_, k_, 0.17 * g, 0.105 * g, A, A + 1, k=0.08, **S).rc(k_, w, 0.11 * g, 0.075 * g, A + 1, A + 2, k=0.05, **T); fz = w[2] - (0.18 if hind else 0.08); m.rc(w, (w[0], 0.1, fz), 0.08 * g, 0.085 * g, A + 2, k=0.04, **T); m.horn([(k_[0], k_[1], k_[2] + (0.08 if not hind else -0.06)), (k_[0] * 1.06, k_[1] + 0.06, k_[2] + (0.2 if not hind else -0.02)), (k_[0] * 1.1, k_[1] + 0.12, k_[2] + (0.34 if not hind else 0.06))] if not hind else [(w[0], w[1], w[2] + 0.05), (w[0], w[1] + 0.05, w[2] + 0.16), (w[0], w[1] + 0.12, w[2] + 0.26)], 0.04, A + (2 if hind else 1), c=horn, n=6, seg=2)
        for i in (-1, 0, 1): x = w[0] + i * 0.085 * g; m.rc((w[0] + i * 0.04, 0.085, fz), (x, 0.06, fz - 0.24), 0.055 * g, 0.042 * g, A + 2, k=0.02, **T); m.horn([(x, 0.07, fz - 0.27), (x * 1.01, 0.075, fz - 0.37), (x * 1.02, -0.01, fz - 0.46)], 0.036 * g, A + 2, c=horn, tip=0x2a2020 if not old else 0xfff4dc, n=6, seg=2, shine=0.6)
    if wings: 
        for s, A in ((-1, 25), (1, 28)): w_ = wings; wing_skin(m, s, dict(T, amp=0.004), [(0.24, 1.72, -0.42), (0.24 + 0.71 * w_, 1.72 + 0.48 * w_, -0.05), (0.24 + 1.51 * w_, 1.72 + 0.63 * w_, -0.5)], [(0.24 + 3.4 * w_, 1.72 + 0.5 * w_, 0.1 * w_), (0.24 + 3.0 * w_, 1.72 + 0.2 * w_, 1.0 * w_), (0.24 + 2.3 * w_, 1.72 + 0.05 * w_, 1.5 * w_), (0.24 + 1.5 * w_, 1.72 - 0.05 * w_, 1.65 * w_)], (0.2, 1.5, 0.75), (A, A + 1, A + 2), mix(back, belly, 0.25), mix(belly, glow, 0.25), r=0.075 * (0.6 + 0.4 * w_), claw=horn, thick=0.012); J[A + 1] = m.J[A + 1] = [s * (0.24 + 0.71 * w_), 1.72 + 0.48 * w_, -0.05]; m.J[A + 2] = [s * (0.24 + 1.51 * w_), 1.72 + 0.63 * w_, -0.5]
    return m.bake(name, under(belly, back, 0.55))
@beast
def drake(): return wyrm("drake", 0xa8583a, 0xe0b070, 0x5a2a2a, 0x3a2c2a, 0xffc040, wings=0, bulk=1.02, nk=0.62, crest=1.1, lods=(6400, 1500))
@beast
def wyvern(): return wyrm("wyvern", 0x4a7a6a, 0xb8b888, 0x274048, 0xe0d0a8, 0xffb030, wings=1.05, fore=0, bulk=0.8, nk=0.95, crest=0.8, lods=(6400, 1500))
@beast
def dragon(): return wyrm("dragon", 0x9a2e2e, 0xe8b468, 0x4a161e, 0xe0ccA0, 0xffd040, wings=1.15, bulk=1.05, lods=(9600, 2200))
@beast
def dragonElder(): return wyrm("dragonElder", 0x3e3a5e, 0xc8b8d8, 0x1a1830, 0xe8dcc0, 0xff6ae0, wings=1.3, bulk=1.12, nk=1.12, crest=1.3, old=1, lods=(13000, 2800))
@beast
def gnawer():
    n = 15; J = [(0, 0, 0), (0, -0.25, -0.1)] + [(0, 0, 0.7 + 0.95 * i) for i in range(n)]; P = [-1, 0] + [-1] * n; m = Clay(J, P, vox=0.05, lods=(12000, 2600), soft=0.12); S = dict(c=0x6a5c48, m="scales", rel="scale", amp=0.05, freq=1.8, shine=0.08); B_ = dict(c=0xc8b48a, m="bare", rel="hide", amp=0.01, freq=3, shine=0.2); G = 0xffc040; rad = lambda i: 0.92 * (0.82 + 0.3 * math.sin(min(1, i / 6) * 1.57)) * (1 - max(0, (i - 5) / (n - 4)) ** 1.5 * 0.86); q = np.random.default_rng(6)
    for i in range(n - 1): m.rc(J[2 + i], J[3 + i], rad(i), rad(i + 1), 2 + i, 3 + i, k=0.2, **S)
    m.rc((0, 0, 0.0), J[2], 0.78, rad(0), 0, 2, k=0.3, **S); e = J[-1]; m.horn([e, (0, 0, e[2] + 0.9), (0, 0.1, e[2] + 2.0)], [rad(n - 1), rad(n - 1) * 0.6, 0.01], n + 1, c=0x4a4034, tip=0xe0d0a8, n=8, m="bark")
    for i in range(n * 2 - 2): t = i / 2; r = rad(t); m.el((0, -r * 0.8, 0.7 + t * 0.95), (r * 0.62, r * 0.3, 0.34), 2 + int(t + 0.5), e=(0.2, 0, 0), k=0.06, **B_)
    # a head that is mostly mouth
    m.el((0, 0.18, -0.35), (0.85, 0.55, 0.95), 0, k=0.25, **S).path([(0, 0.2, -0.7), (0, 0.12, -1.3), (0, 0.05, -1.75)], [0.55, 0.42, 0.3], [0] * 3, k=0.2, **S); m.path([(0, -0.38, -0.25), (0, -0.48, -0.9), (0, -0.44, -1.55)], [0.5, 0.36, 0.22], [1] * 3, k=0.06, **dict(S, c=0x7a6a50)); m.cut((0, -0.16, -1.15), (0.62, 0.1, 0.9), k=0.08, c_=0x5a1a1e)
    for s in (-1, 1):
        m.rc((s * 0.55, 0.55, -0.3), (s * 0.24, 0.42, -1.1), 0.17, 0.11, 0, k=0.1, **dict(S, c=0x4e4436)); m.cut((s * 0.5, 0.28, -0.8), (0.16, 0.1, 0.2), e=(0, 0, s * 0.3), k=0.06, c_=0x120a08); m.ball((s * 0.46, 0.28, -0.8), (0.11, 0.085, 0.13), 0, G, glow=1.0, n=12); m.ball((s * 0.555, 0.28, -0.83), (0.02, 0.07, 0.03), 0, 0x140a06)
        for i in range(7): z = -0.62 - i * 0.17; x = 0.42 - i * 0.032; m.horn([(s * x, -0.02, z), (s * x * 1.06, -0.24, z - 0.03), (s * x * 0.95, -0.44 - 0.04 * (i % 2), z)], 0.07, 0, c=0xe0d0a0, tip=0xfff8e0, n=6, seg=2, shine=0.5); m.horn([(s * x * 0.86, -0.36, z + 0.08), (s * x * 0.94, -0.16, z + 0.05), (s * x * 0.84, 0.02, z + 0.08)], 0.06, 1, c=0xe0d0a0, tip=0xfff8e0, n=6, seg=2, shine=0.5)
        m.horn([(s * 0.3, -0.1, -1.5), (s * 0.6, -0.3, -1.95), (s * 0.35, -0.55, -2.35), (s * 0.05, -0.5, -2.45)], [0.15, 0.13, 0.08, 0.01], 0, c=0xb8a070, tip=0xfff4d0, n=9, ridge=0.06, shine=0.5); m.horn([(s * 0.5, 0.5, 0.0), (s * 0.95, 0.95, 0.5), (s * 0.85, 1.35, 1.2)], [0.2, 0.14, 0.01], 0, c=0x5a4c3a, tip=0xd8c090, n=8, ridge=0.1, m="bark"); m.horn([(s * 0.75, 0.2, 0.0), (s * 1.2, 0.35, 0.45), (s * 1.35, 0.6, 1.0)], [0.15, 0.1, 0.01], 0, c=0x5a4c3a, tip=0xd8c090, n=8, ridge=0.1, m="bark")
    for i in range(n * 2 - 3):
        t = i / 2; r = rad(t); z = 0.7 + t * 0.95; b = 2 + int(t + 0.5); g = 0.75 * (1 - t / n * 0.6); m.horn([(0, r * 0.85, z), (0.05 * (-1) ** i, r + g * 0.55, z + 0.18), (0.12 * (-1) ** i, r + g * 0.85, z + 0.5)], [0.17, 0.12, 0.01], b, c=0x4e4232, tip=0xc8b080, n=6, m="bark")
        for s in (-1, 1): a = 0.75 + 0.35 * q.random(); m.horn([(s * math.sin(a) * r * 0.9, math.cos(a) * r * 0.9, z), (s * math.sin(a) * (r + 0.24), math.cos(a) * (r + 0.24), z + 0.16), (s * math.sin(a) * (r + 0.36), math.cos(a) * (r + 0.36), z + 0.42)], [0.12, 0.08, 0.01], b, c=0x4e4232, tip=0xa89060, n=5, seg=2, m="bark"); (m.horn([(s * r * 0.97, 0.1, z - 0.2), (s * r * 1.03, -0.05 + 0.1 * (i % 3), z + 0.1), (s * r * 0.98, 0.15, z + 0.4)], [0.02, 0.055, 0.01], b, c=G, tip=0xfff0a0, n=5, seg=2, glow=0.85) if i % 2 == 0 else None)
    return m.bake("gnawer", under(0xb09a70, 0x43492f, 0.55))
# ---------------------------------------------------------------- what a king of jelly wears, what he has swallowed, and a light that is lost
@beast
def slimeCrown():
    m = Clay([(0, 0, 0)], [-1], vox=0.02, lods=(2600, 700)); GO = {k: v for k, v in BRASS.items()}; ring(m, (0, 0.06, 0), 0.5, 0.5, 0.065, 0, n=26, k=0.02, c=0xe0b040, **GO); ring(m, (0, 0.2, 0), 0.51, 0.51, 0.035, 0, n=26, k=0.02, c=0xb88a2c, **GO); ring(m, (0, 0.13, 0), 0.495, 0.495, 0.055, 0, n=26, k=0.03, c=0x8a2430, m="weave")
    for i in range(8):
        a = i / 8 * 2 * math.pi; x, z = math.sin(a), math.cos(a); t = 1.0 if i % 2 == 0 else 0.62; m.horn([(x * 0.5, 0.18, z * 0.5), (x * 0.56, 0.18 + 0.3 * t, z * 0.56), (x * 0.62, 0.18 + 0.62 * t, z * 0.62)], [0.13, 0.085, 0.02], 0, c=0xe8b840, tip=0xffe898, n=7, m="gilt", shine=0.9, flat=0.45); m.ball((x * 0.62, 0.2 + 0.64 * t, z * 0.62), 0.05 if i % 2 == 0 else 0.036, 0, 0xfff0c0, shine=1.0, n=8)
        m.ball((x * 0.565, 0.13, z * 0.565), (0.05, 0.06, 0.05), 0, (0xe03a4a, 0x3a9ae0, 0x50c868, 0xb060e0)[i % 4], glow=0.45, n=8)
    return m.bake("slimeCrown", None)
@beast
def slimeHoard():
    m = Clay([(0, 0, 0)], [-1], vox=0.016, lods=(4200, 900)); q = np.random.default_rng(8); BN = dict(BONE, c=0xe8e0cc); c = (0.34, 0.3, 0.16)
    m.el(c, (0.12, 0.115, 0.14), 0, k=0.03, **BN).el((c[0], c[1] - 0.09, c[2] - 0.08), (0.075, 0.05, 0.075), 0, k=0.03, **BN); [m.cut((c[0] + s * 0.045, c[1] - 0.01, c[2] - 0.13), (0.034, 0.036, 0.05), k=0.01, c_=0x1a1216) for s in (-1, 1)]; m.cut((c[0], c[1] - 0.06, c[2] - 0.15), (0.014, 0.02, 0.03), k=0.006, c_=0x1a1216); teeth(m, 0, [(c[0] + x, c[1] - 0.12, c[2] - 0.14) for x in (-0.04, -0.02, 0, 0.02, 0.04)], 0.03)
    for i in range(7): a, y = q.random() * 6.28, 0.06 + q.random() * 0.5; p = V(math.sin(a) * 0.45, y, math.cos(a) * 0.45); d = (q.random(3) - 0.5); d /= np.linalg.norm(d); e = tuple(p + d * 0.24); m.rc(tuple(p), e, 0.022, 0.02, 0, k=0.01, **BN).el(tuple(p), (0.036, 0.032, 0.036), 0, k=0.02, **BN).el(e, (0.036, 0.03, 0.034), 0, k=0.02, **BN)
    m.horn([(-0.42, 0.2, 0.1), (-0.2, 0.5, 0.2), (-0.04, 0.74, 0.27)], [0.045, 0.045, 0.004], 0, c=0xb8bcc8, tip=0xe8ecf4, n=6, m="steel", shine=0.9, flat=0.2); m.rc((-0.5, 0.21, 0.02), (-0.36, 0.13, 0.17), 0.022, 0.022, 0, c=0xc89a40, **BRASS).rc((-0.43, 0.18, 0.1), (-0.52, 0.06, 0.05), 0.018, 0.022, 0, c=0x5a3a24, **HIDE)
    for i in range(26): a, r = q.random() * 6.28, 0.2 + 0.42 * q.random() ** 0.5; y = 0.04 + q.random() ** 2 * 0.45; m.ball((math.sin(a) * r, y, math.cos(a) * r), (0.042, 0.012, 0.042) if i % 2 else (0.014, 0.042, 0.042), 0, 0xf0c040, glow=0.12, n=8, m="steel")
    return m.bake("slimeHoard", None)
@beast
def wisp():
    J = [(0, 0, 0), (0, 0.1, 0.06)] + [(math.sin(i / 3 * 6.283) * 0.1, -0.1, math.cos(i / 3 * 6.283) * 0.1) for i in range(3)]; m = Clay(J, [-1, 0, 0, 0, 0], vox=0.009, lods=(2600, 800), soft=0.02); W = 0xffffff; S = dict(c=0xf2eee4, m="bare", rel="hide", amp=0.002, freq=18, shine=0.5)
    m.el((0, 0.0, -0.04), (0.115, 0.135, 0.07), 0, k=0.03, **S).el((0, -0.09, -0.07), (0.06, 0.06, 0.045), 0, k=0.04, **S); m.cut((0, 0.0, 0.045), (0.09, 0.11, 0.07), k=0.01, c_=0x9a94a0)
    for s in (-1, 1): m.cut((s * 0.045, 0.015, -0.12), (0.024, 0.04, 0.06), e=(0, 0, s * 0.35), k=0.008, c_=0x141020); m.ball((s * 0.044, 0.012, -0.075), (0.014, 0.024, 0.012), 0, W, glow=1.0); m.horn([(s * 0.085, 0.09, -0.04), (s * 0.17, 0.17, -0.0), (s * 0.16, 0.3, 0.05)], [0.026, 0.02, 0.002], 0, c=0xd8d0c0, tip=W, n=6)
    m.circle((0, 0.085, -0.108), 0.03, 0, 0xb8a8ff, "l", (), face=(0, 0.45, -1), glow=0.8, r=0.0026); m.circle((0, 0.05, 0.085), 0.2, 0, W, "l", ("above", "draw", "around", "lance") if "above" in SIGN else ("dome", "draw", "around", "lance"), glow=0.75, r=0.0052); m.horn([(0, -0.115, -0.1), (0, -0.07, -0.122), (0, 0.03, -0.112)], [0.004, 0.01, 0.004], 0, c=0xb8a8ff, glow=0.8, n=5); m.ball((0, 0.02, 0.05), (0.075, 0.085, 0.075), 0, W, glow=1.0, n=10); q = np.random.default_rng(4)
    for i in range(22): a = i * 2.4; r = 0.03 + 0.08 * q.random(); x, z = math.sin(a) * r, 0.05 + math.cos(a) * r; h = 0.26 + 0.26 * q.random(); m.horn([(x, 0.02, z), (x * 1.5, 0.02 + h * 0.45, z + 0.04), (x * 0.9 + math.sin(a) * 0.04, 0.02 + h, z + 0.12)], [0.03, 0.026, 0.002], 1, c=W, tip=0xc8c0ff, n=5, seg=3, glow=0.7)
    for i in range(3):
        for u in range(3): a = i / 3 * 6.283 + (u - 1) * 0.5; x, z = math.sin(a) * 0.08, math.cos(a) * 0.08; m.horn([(x, -0.08, z), (x * 1.5, -0.24, z * 1.4 + 0.03), (x * 0.9, -0.42 - 0.05 * (u == 1), z + 0.08)], [0.018, 0.02, 0.002], 2 + i, c=0xe8e4ff, tip=W, n=5, seg=3, glow=0.5, flat=0.5)
    return m.bake("wisp", None)

# ---------------------------------------------------------------- the ones nobody fights
@beast
def cat(): m, *_ = quadruped("cat", 0.4, 0.26, 0.082, 0.075, 0.115, 0.086, 0.018, 0.42, 0.025, 0.022, 0xd89a5a, 0xf4e6cc, 0x8a5a34, 0x9ad04a, vox=0.0058, lods=(3400, 750), amp=0.002, freq=16, blunt=0.95, wide=1.12, nk=0.8, eyes=1.5, nose=0xb87068, earl=0.8); return m.bake("cat", lambda v, N, C, ao: np.where(((np.mod(v[:, 2] * 16 + np.abs(v[:, 0]) * 9, 1) < 0.3) & (N[:, 1] > -0.1))[:, None], C * 0.62, C))
@beast
def fox(): m, *_ = quadruped("fox", 0.62, 0.36, 0.11, 0.14, 0.13, 0.11, 0.1, 0.5, 0.085, 0.028, 0xd8703a, 0xfff2e0, 0x5a3428, 0xffc04a, vox=0.0078, lods=(4200, 900), amp=0.004, freq=14, blunt=0.78, wide=1.08, nk=0.84, eyes=1.25, earl=1.25, locks=22, tuft=0.09, tailtip=0xfff4e4); return m.bake("fox", under(0xfff2e0, 0xb0562c, 0.9))
@beast
def stag():
    m, S, J, (x, y, z) = quadruped("stag", 0.95, 0.98, 0.19, 0.42, 0.5, 0.1, 0.16, 0.12, 0.05, 0.035, 0xf4f6ff, 0xffffff, 0xdfe8ff, 0x9fe0ff, ear="wide", hoof=1, lods=(5200, 1100), amp=0.004, mane=0.7, tuft=0.13, blunt=1.1, eyes=1.7); A = [(0.04, 0.07, 0), (0.19, 0.28, 0.08), (0.3, 0.55, 0.04), (0.2, 0.86, -0.08)]
    for s in (-1, 1): m.horn([(s * a, y + b, z + c) for a, b, c in A], [0.024, 0.02, 0.015, 0.003], 3, c=0xe8e0f0, tip=0xffffff, n=6, glow=0.25); [m.horn([(s * A[i][0], y + A[i][1], z + A[i][2]), (s * (A[i][0] + dx * 0.5), y + A[i][1] + dy * 0.6, z + A[i][2] + dz * 0.7), (s * (A[i][0] + dx), y + A[i][1] + dy, z + A[i][2] + dz)], [0.015, 0.011, 0.002], 3, c=0xe8e0f0, tip=0xffffff, n=5, seg=1, glow=0.3) for i, dx, dy, dz in ((1, 0.08, 0.17, -0.17), (1, 0.14, 0.08, 0.06), (2, 0.14, 0.17, -0.08), (2, -0.06, 0.18, -0.15), (3, 0.08, 0.1, 0.06))]
    m.circle((0, y + 0.52, z + 0.02), 0.155, 3, 0xbfe8ff, "l", face=(0, 0.12, -1), glow=0.95, r=0.0058); h, r = 0.98, 0.19
    for s in (-1, 1): m.circle((s * r * 0.9, h + r * 0.05, 0.3), 0.075, 0, 0xa8dcff, "l", (), face=(-s, -0.1, 0), glow=0.8, r=0.0045, lift=lambda x, y_: 0.012); [m.wire([(s * r * (0.93 - 0.04 * i), h + r * (0.35 - 0.05 * i), -0.1 + i * 0.055), (s * r * (0.99 - 0.02 * i), h - r * 0.1, -0.13 + i * 0.055), (s * r * (0.9 - 0.04 * i), h - r * 0.5, -0.09 + i * 0.055)], 0.0045, 0, 0xa8dcff, 0.7, seg=2) for i in range(3)]
    return m.bake("stag", None)
@beast
def horse():
    m, S, J, (x, y, z) = quadruped("horse", 1.35, 1.18, 0.29, 0.42, 0.46, 0.152, 0.235, 0.1, 0.02, 0.05, 0x7a4a30, 0x8a5c40, 0x2c1c16, 0x1a1210, hoof=1, blunt=1.5, vox=0.013, lods=(4800, 1150), amp=0.003, eyes=1.35, earl=0.85); h, z0 = 1.18, 0.675
    for i in range(26): t = i / 25; p = (0.012 * (1 if i % 2 else -1), y + 0.17 - t * (y + 0.12 - h - 0.27), z + 0.06 + t * 0.55); tufts(m, 3 if t < 0.2 else 2 if t < 0.8 else 1, [p], 0.3, 0.055, 0x2c1c16, 0x5a3e2e, d=(0.75 if i % 3 else -0.5, -0.12, 0.6), seed=i, spread=0.2, flat=0.42)
    m.el((0, y - 0.05, z - 0.06), (0.085, 0.1, 0.11), 3, k=0.06, **S); tufts(m, 3, [(q * 0.02, y + 0.15, z - 0.02) for q in (-1, 0, 1)], 0.2, 0.03, 0x2c1c16, 0x5a3e2e, d=(0.15, -0.35, -1), seed=8, spread=0.3, flat=0.4)
    tufts(m, 13, [((i % 3 - 1) * 0.02, h + 0.06, z0 + 0.12 + 0.02 * (i % 4)) for i in range(10)], 0.75, 0.04, 0x2c1c16, 0x4a3226, d=(0, -1, 0.22), seed=4, spread=0.22); return m.bake("horse", under(0x9a6a4c, 0x5a3222, 0.5))
@beast
def bird(): return flyer("bird", 0.55, 0x5a6a88, 0xe8e4da, 0x2e3648, 0x111111)
@beast
def gull(): return flyer("gull", 0.7, 0xf4f2ee, 0xffffff, 0x6a7280, 0x111111)
@beast
def hen():
    J = [(0, 0.24, 0), (0, 0.36, -0.12), (-0.05, 0.14, 0), (0.05, 0.14, 0)]; m = Clay(J, [-1, 0, 0, 0], vox=0.0075, lods=(2200, 700), soft=0.02); S = dict(c=0xf0e2cc, m="plume", rel="fur", amp=0.003, freq=22, shine=0.05); Y = dict(c=0xe0a040, m="bare", shine=0.3)
    m.el((0, 0.25, 0.0), (0.105, 0.105, 0.15), 0, k=0.04, **S).el((0, 0.29, 0.1), (0.07, 0.08, 0.08), 0, k=0.05, **S).rc((0, 0.29, -0.09), J[1], 0.065, 0.045, 0, 1, k=0.04, **S).el((0, 0.42, -0.15), (0.043, 0.046, 0.05), 1, k=0.02, **S)
    tufts(m, 0, [(x * 0.02, 0.33, 0.13) for x in range(-3, 4)], 0.2, 0.034, 0xd0a878, 0x7a4c30, d=(0, 0.75, 0.6), flat=0.25, spread=0.35); m.horn([(0, 0.42, -0.195), (0, 0.412, -0.225), (0, 0.4, -0.25)], [0.015, 0.01, 0.001], 1, c=0xe8a838, n=5, seg=1)
    for i in range(4): m.el((0, 0.468 + 0.008 * math.sin(i), -0.175 + i * 0.022), (0.008, 0.02, 0.013), 1, c=0xd83a34, k=0.006, m="bare", shine=0.3)
    m.el((0, 0.385, -0.2), (0.012, 0.022, 0.01), 1, c=0xd83a34, k=0.005, m="bare")
    for s in (-1, 1):
        m.ball((s * 0.037, 0.43, -0.178), 0.008, 1, 0x111111, n=6); B = 2 if s < 0 else 3; m.rc((s * 0.05, 0.17, 0.0), (s * 0.05, 0.02, 0.01), 0.013, 0.009, B, k=0.01, **Y); [m.rc((s * 0.05, 0.018, 0.01), (s * 0.05 + a * 0.035, 0.008, b), 0.009, 0.005, B, k=0.005, **Y) for a, b in ((-1, -0.05), (0, -0.065), (1, -0.05), (0, 0.045))]
        tufts(m, 0, [(s * 0.1, 0.28 - 0.012 * i, -0.05 + 0.035 * i) for i in range(5)], 0.12, 0.034, 0xe0c8a0, 0xa87848, d=(s * 0.1, -0.15, 1), flat=0.3, spread=0.2, seed=2 + s)
    return m.bake("hen", under(0xfff6e4, 0xd0a878, 0.5))

# ================================================================ thinned and packed
PACK = r'''
import fs from "fs"; import zlib from "zlib"; const [,, dir, mo, dst] = process.argv; const { MeshoptSimplifier: M } = await import(mo + "/meshopt_simplifier.js"); await M.ready; const raw = JSON.parse(fs.readFileSync(dir + "/raw.json")), out = {}, chunks = []; let off = 0;
let old = null; if (raw.keep) { old = JSON.parse(fs.readFileSync(dst + "/beasts.json")); const B = zlib.gunzipSync(fs.readFileSync(dst + "/beasts.bin")); for (const k in old.beasts) if (!raw.beasts[k]) { const e = old.beasts[k], b = B.subarray(e.at, e.at + e.len); out[k] = Object.assign({}, e, { at: off }); chunks.push(b); off += b.length; } }
for (const [name, m] of Object.entries(raw.beasts)) {
  const b = fs.readFileSync(dir + "/" + name + ".bin"), ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); let o = 0; const F = (k) => { const a = new Float32Array(ab, o, k); o += k * 4; return a; }, U = (k) => { const a = new Uint32Array(ab, o, k); o += k * 4; return a; };
  const n = m.n, P = F(n * 3), N = F(n * 3), C = F(n * 3), A = F(n * 3), J = U(n * 4), W = F(n * 4), I = U(m.t * 3), H = U(m.th * 3), at = new Float32Array(n * 6); for (let i = 0; i < n; i++) at.set([N[i * 3], N[i * 3 + 1], N[i * 3 + 2], C[i * 3], C[i * 3 + 1], C[i * 3 + 2]], i * 6);
  const thin = (I, want, w) => { want = Math.min(I.length, Math.round(want) * 3); return want >= I.length ? I : M.simplifyWithAttributes(I, P, 3, at, 6, w, null, want, 0.6, [])[0]; }, join = (a, b) => { const q = new Uint32Array(a.length + b.length); q.set(a); q.set(b, a.length); return q; };
  const hard1 = H.length / 3 > m.lods[1] * 0.45 ? M.simplifySloppy(H, P, 3, null, Math.round(m.lods[1] * 0.4) * 3, 0.3)[0] : H, hard0 = H.length / 3 > m.lods[0] * 0.3 ? M.simplify(H, P, 3, Math.round(Math.max(H.length / 3 * 0.56, m.lods[0] * 0.3)) * 3, 0.02)[0] : H, L0 = join(thin(I, m.lods[0], [0.25, 0.25, 0.25, 0.7, 0.7, 0.7]), hard0), L1 = join(thin(I, m.lods[1] - Math.min(hard1.length / 3, m.lods[1] * 0.45), [0.05, 0.05, 0.05, 0.25, 0.25, 0.25]), hard1);
  const map = new Map(), sets = [L1, L0].map((L) => Uint16Array.from(L, (i) => { let k = map.get(i); if (k === undefined) map.set(i, (k = map.size)); return k; })), n1 = new Set(sets[0]).size, u = [...map.keys()], v = u.length; let hi = 0; for (const i of u) for (let c = 0; c < 3; c++) hi = Math.max(hi, Math.abs(P[i * 3 + c]));
  const p = new Int16Array(v * 4), nn = new Int8Array(v * 4), c = new Uint8Array(v * 4), a = new Uint8Array(v * 4), j = new Uint8Array(v * 4), w = new Uint8Array(v * 4); u.forEach((i, k) => { let s = 0; for (let q = 0; q < 3; q++) { p[k * 4 + q] = Math.round(P[i * 3 + q] / hi * 32767); nn[k * 4 + q] = Math.round(N[i * 3 + q] * 127); c[k * 4 + q] = Math.round(Math.min(1, Math.max(0, C[i * 3 + q])) * 255); a[k * 4 + q] = Math.round(q === 2 ? A[i * 3 + q] : A[i * 3 + q] * 200); } for (let q = 0; q < 4; q++) { j[k * 4 + q] = J[i * 4 + q]; w[k * 4 + q] = Math.round(W[i * 4 + q] * 255); s += w[k * 4 + q]; } w[k * 4] += 255 - s; });
  /* squeezed by hand first: each number kept as its step from the one before, a plane at a time, which gzip then likes */
  const zz = (d) => ((d << 17 >> 31) ^ (d << 17 >> 16)) & 65535, wide = (arr, n, st, co) => { const o = Buffer.alloc(n * co * 2); for (let q = 0; q < co; q++) { let l = 0; for (let i = 0; i < n; i++) { const x = arr[i * st + q], z = (((x - l) << 1) ^ ((x - l) >> 31)) >>> 0; l = x; o[q * 2 * n + i] = z & 255; o[(q * 2 + 1) * n + i] = z >> 8 & 255; } } return o; }, thin8 = (arr, st, co, step) => { const o = Buffer.alloc(v * co); for (let q = 0; q < co; q++) { let l = 0; for (let i = 0; i < v; i++) { const x = arr[i * st + q] & 255; o[q * v + i] = step ? x - l & 255 : x; l = x; } } return o; }; void zz; for (let i = 0; i < v * 4; i++) p[i] >>= 2;
  const buf = Buffer.concat([wide(p, v, 4, 3), thin8(nn, 4, 3, 1), thin8(c, 4, 3, 1), thin8(a, 4, 3, 1), thin8(j, 4, 4, 0), thin8(w, 4, 4, 0), wide(sets[0], sets[0].length, 1, 1), wide(sets[1], sets[1].length, 1, 1)]); out[name] = { at: off, len: buf.length, v, n1, i1: sets[0].length, i0: sets[1].length, s: +hi.toFixed(5), J: m.J, P: m.P }; chunks.push(buf); off += buf.length; console.log(name, "v", v, "tris", sets[1].length / 3, sets[0].length / 3, (buf.length / 1024 | 0) + " KB");
}
const Z = zlib.gzipSync(Buffer.concat(chunks), { level: 9 }); fs.writeFileSync(dst + "/beasts.bin", Z); fs.writeFileSync(dst + "/beasts.json", JSON.stringify({ mats: raw.mats, beasts: out })); console.log("all", (off / 1024 | 0) + " KB,", (Z.length / 1024 | 0) + " KB squeezed");
'''
def pack(items, mo, dst, keep):
    d = tempfile.mkdtemp(); meta = {}
    for b in items:
        v, f, N, C, g, sh, mi, B = b["body"]; hs = b["hard"]; o = len(v); cat = lambda i: np.concatenate([b["body"][i]] + [h[i] for h in hs]); Hi = []
        for h in hs: Hi.append(h[1] + o); o += len(h[0])
        V_, N_, C_ = cat(0), cat(2), np.clip(cat(3), 0, 1); A = np.stack([cat(4), cat(5), cat(6)], 1); W = cat(7); W = np.pad(W, ((0, 0), (0, max(0, 4 - W.shape[1])))); W = W / (W.sum(1, keepdims=True) + 1e-9); j = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, j, 1); w[w < 0.03] = 0; w /= w.sum(1, keepdims=True) + 1e-9; Hi = np.concatenate(Hi) if Hi else np.zeros((0, 3), int)
        with open(f"{d}/{b['name']}.bin", "wb") as fh: [fh.write(np.ascontiguousarray(x).astype(t).tobytes()) for x, t in ((V_, "<f4"), (N_, "<f4"), (C_, "<f4"), (A, "<f4"), (j, "<u4"), (w, "<f4"), (f, "<u4"), (Hi, "<u4"))]
        meta[b["name"]] = dict(n=len(V_), t=len(f), th=len(Hi), lods=b["lods"], J=[[round(float(q), 4) for q in x] for x in b["J"]], P=b["P"])
    json.dump(dict(beasts=meta, mats=list(MAT), keep=keep), open(d + "/raw.json", "w")); open(d + "/pack.mjs", "w").write(PACK); subprocess.check_call(["node", d + "/pack.mjs", d, mo, dst])
def one(k): return BEASTS[k]()
def sculpt(names, f):
    """A creature to a core; they come back in the order they were asked for."""
    import multiprocessing as mp
    with mp.get_context("fork").Pool(min(len(names), os.cpu_count() or 1)) as pool: return pool.map(f, names, chunksize=1)
if __name__ == "__main__":
    mo, want = sys.argv[1], sys.argv[2:]; dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../assets/models")
    pack(sculpt(want or list(BEASTS), one), os.path.abspath(mo), dst, bool(want) and os.path.exists(dst + "/beasts.json"))
