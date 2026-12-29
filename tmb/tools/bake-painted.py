#!/usr/bin/env python3
"""bake-painted.py - the land, the streets and the walls, drawn: python3 tools/bake-painted.py [folder for a proof sheet]

The land used to be dressed in photographs (bake-textures.py), and next to people drawn in flat steps of colour a photograph of a cobble looks
like a hole in the picture. These are drawn instead, the way a background painter goes at it: the big shapes first, each stone or plank with one
colour of its own; then the middle ones, a lit edge above and to the left and a dark one below; then hardly any small ones at all, because the eye wants
somewhere to rest. Shade is cool and light is warm, never black and never white.

Everything tiles, takes the place in surfaces.webp that the scan of it had, and is kept as a ratio (js/surfaces.js): what is written here is
"so many times the vertex colour", and `encode` undoes the curve the shader puts on it. Beside the colour go its relief (surfaces_n) and what it is made
of (surfaces_m: how shut in, how rough, whether metal), which paint.js lights as a material and not as a picture of one. Linen, leather, beaten metal and fur stay as they were."""
import os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
S = 512; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "textures")
Y, X = np.mgrid[0:S, 0:S].astype(float) + .5
blur = lambda a, s: nd.gaussian_filter(a, s, mode="wrap")
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def noise(sx, sy=None, seed=0): a = blur(np.random.default_rng(seed).normal(size=(S, S)), (sy or sx, sx)); return (a - a.mean()) / a.std()
def tint(m, warm):
    """A value and how warm it is: light goes to honey, shade to slate."""
    return np.dstack([m * (1 + .07 * warm), m, m * (1 - .11 * warm)])
def washes(seed, big=60, small=16, amt=.07):
    """The ground a painter lays in first: two sizes of soft patch, the small one with an edge to it, as if put down with a wide flat brush."""
    a, b = noise(big, None, seed), noise(small * 1.7, small, seed + 1); return a * amt * .7 + (step(-.1, .25, b) - .5) * amt + (step(.7, 1.0, b) - .25) * amt * .7

def cells(pts, sx=1.0, sy=1.0, warp=None, join=None):
    """Which stone this is, round the edges of the tile too; how far off its border, in pixels, measured square to the line half way between two points, so that every
    joint is one width; and where in it this is. `join`: the same number for points that make one stone between them."""
    n = len(pts); g = np.arange(n) if join is None else np.asarray(join); x, y = (X, Y) if warp is None else (X + warp[0], Y + warp[1]); U, V = np.empty((n, S, S), np.float32), np.empty((n, S, S), np.float32)
    for i, (px, py) in enumerate(pts): U[i] = ((x - px + S / 2) % S - S / 2) * sx; V[i] = ((y - py + S / 2) % S - S / 2) * sy
    D = U * U + V * V; a = D.argmin(0); at = lambda A, i: np.take_along_axis(A, i[None], 0)[0]; ua, va, da = at(U, a), at(V, a), at(D, a); e = np.full((S, S), 1e9)
    for i in range(n): du, dv = ua - U[i], va - V[i]; l = np.hypot(du, dv); e = np.minimum(e, np.where(g[a] == g[i], 1e9, (D[i] - da) / (2 * np.maximum(l, 1e-3))))
    return g[a], e, ua / sx, va / sy
def pairs(p, k, seed):
    """Put k pairs of neighbours together, so that among the stones there are some twice the size."""
    j = np.arange(len(p)); r = np.random.default_rng(seed); done = set()
    for i in r.permutation(len(p)):
        if len(done) >= 2 * k: break
        if i in done: continue
        d = ((p - p[i] + S / 2) % S - S / 2) ** 2; o = [q for q in d.sum(1).argsort()[1:] if q not in done]; j[o[0]] = j[i]; done |= {i, o[0]}
    return j
def spread(n, seed, rounds=6):
    """Points put down at random and then made to stand further apart, so that no stone is a sliver."""
    r = np.random.default_rng(seed); p = r.random((n, 2)) * S; q = r.random((9000, 2)) * S
    for _ in range(rounds):
        d = (q[:, None] - p[None] + S / 2) % S - S / 2; k = (d ** 2).sum(2).argmin(1)
        for i in range(n):
            if (k == i).any(): p[i] = (p[i] + d[k == i, i].mean(0)) % S
    return p
def courses(rows, per, seed, gap=0., wob=0., vary=.3, half=.5):
    """Blocks laid in courses, each row set over by half: which one, how far from its edge, and where in it (-1..1). `vary`: how unlike in length they are."""
    r = np.random.default_rng(seed); w1, w2 = noise(30, None, seed + 5) * wob, noise(30, None, seed + 6) * wob; hs = 1 + (r.random(rows) - .5) * 1.1 * vary; hs = hs / hs.sum() * S; top = np.concatenate([[0], np.cumsum(hs)]); yy = (Y + w1) % S; row = np.clip(np.searchsorted(top, yy.ravel(), 'right').reshape(S, S) - 1, 0, rows - 1); h = hs[row]; idx, e, u = np.zeros((S, S), int), np.zeros((S, S)), np.zeros((S, S)); wd = np.ones((S, S))
    for k in range(rows):
        l = 1 + (r.random(per) - .5) * 2 * vary; l = l / l.sum() * S; cut = np.concatenate([[0], np.cumsum(l)]); x = (X + w2 + (k % 2) * half * S / per + (r.random() * 20 if vary else 0)) % S; i = np.clip(np.searchsorted(cut, x.ravel(), "right").reshape(S, S) - 1, 0, per - 1); m = row == k
        idx[m] = (k * per + i)[m]; a = x - cut[i]; b = cut[i + 1] - x; e[m] = np.minimum(a, b)[m]; u[m] = ((a - b) / (a + b))[m]; wd[m] = (a + b)[m]
    v = (yy - top[row]) / h; ey = np.minimum(v, 1 - v) * h; return idx, e - gap, ey - gap, u, v * 2 - 1, wd, h
def rounded(ex, ey, r):
    """How deep inside a block with its corners taken off, in pixels."""
    a, b = np.maximum(r - ex, 0), np.maximum(r - ey, 0); return np.where((ex < r) & (ey < r), r - np.hypot(a, b), np.minimum(ex, ey))

def stones(idx, e, seed, bevel=9, gap=3.0, vary=.13, mortar=.52, facet=0., u=None, v=None, face=.05):
    """Any set of stones, painted: a colour to each, a face that is not quite flat, a lit top-left edge and a dark bottom-right one, and cool mortar between."""
    r = np.random.default_rng(seed); n = int(idx.max()) + 1; val, wm = 1 + (r.random(n) - .5) * 2 * vary, (r.random(n) - .5) * 1.5; e = e - step(1.35, 1.6, noise(6, None, seed + 20)) * 5.5 - np.maximum(noise(3.5, None, seed + 21) - 1, 0) * .8; h = step(0, bevel, e - gap); H = blur(h, 1.1); gx, gy = np.gradient(H, axis=1), np.gradient(H, axis=0); lit = (gx + gy * 1.25) * bevel; inside = step(gap - 1, gap + 1, e)
    m = val[idx] + washes(seed + 3, 34, 11, face) + np.clip(lit, 0, 1) * .2 - np.clip(-lit, 0, 1) * .24
    if facet: q = r.random((n, 2)) - .5; m = m + (u * q[idx][..., 0] + v * q[idx][..., 1]) * facet
    c = tint(m, wm[idx] + np.clip(lit, -1, 1) * .7); mo = tint(mortar + noise(9, None, seed + 9) * .035, np.full((S, S), -.9)); return c * inside[..., None] + mo * (1 - inside[..., None]), H * 5 + washes(seed + 3, 34, 11, .3), .55
def dabs(n, seed, make, base=None):
    """Strokes of a brush, one over another, on a sheet that wraps. make(r, i) -> (points, value 0..2, warmth -1..1). Gives back value, warmth, and how lately each spot was painted."""
    K = 2; N = S * K; r = np.random.default_rng(seed); im = Image.new("RGB", (N, N), base or (128, 128, 0)); d = ImageDraw.Draw(im)
    for i in range(n):
        p, v, w = make(r, i / n); q = np.asarray(p); lo, hi = q.min(0), q.max(0); fill = (int(np.clip(v * 128, 0, 255)), int(np.clip(w * 100 + 128, 0, 255)), int(40 + 215 * i / n))
        for ox in ([0] + ([S] if lo[0] < 0 else []) + ([-S] if hi[0] > S else [])):
            for oy in ([0] + ([S] if lo[1] < 0 else []) + ([-S] if hi[1] > S else [])): d.polygon([((x + ox) * K, (y + oy) * K) for x, y in q], fill=fill)
    a = np.asarray(im.resize((S, S), Image.BOX)).astype(float); return a[..., 0] / 128, (a[..., 1] - 128) / 100, a[..., 2] / 255
def blade(x, y, a, l, w, bend=0.):
    c, s = np.cos(a), np.sin(a); mx, my = x + c * l * .5 - s * bend, y + s * l * .5 + c * bend; return [(x - s * w, y + c * w), (mx - s * w * .8, my + c * w * .8), (x + c * l, y + s * l), (mx + s * w * .8, my - c * w * .8), (x + s * w, y - c * w)]
def lump(x, y, rx, ry, a, r, n=7):
    t = np.arange(n) / n * 2 * np.pi; k = 1 + (r.random(n) - .5) * .3; u, v = np.cos(t) * rx * k, np.sin(t) * ry * k; return list(zip(x + u * np.cos(a) - v * np.sin(a), y + u * np.sin(a) + v * np.cos(a)))
def pebbles(c, h, n, seed, lo, hi, amt=1.):
    """Small stones lying about: each a flat shape with a shadow under it and a light on its shoulder, and most of them in company."""
    r = np.random.default_rng(seed); home = r.random((max(3, n // 9), 2)) * S; put = [(*(home[r.integers(len(home))] + r.normal(size=2) * 44) % S, lo + (hi - lo) * r.random() ** 2.2, r.random() * 3.1, r.random()) for _ in range(n)]
    for dx, dy, k, v, w in ((1.8, 2.4, 1.1, .62, -.9), (0, 0, 1., None, 0), (-.9, -1.1, .55, 1.3, .7)):
        q = np.random.default_rng(seed + 1); val, warm, on = dabs(n, seed + 2, lambda _, i: (lump(put[int(i * n + .5)][0] + dx, put[int(i * n + .5)][1] + dy, put[int(i * n + .5)][2] * k, put[int(i * n + .5)][2] * k * .72, put[int(i * n + .5)][3], q), v or .92 + .3 * put[int(i * n + .5)][4], w or put[int(i * n + .5)][4] - .5))
        a = (on > .1) * 1.; a = blur(a, .5) * amt; c = c * (1 - a[..., None]) + tint(val, warm) * a[..., None]; h = h + (a * .9 if v is None else 0)
    return c, h

# ---------------- the ground
def grass():
    """Laid in, not planted: the blades stand in front of it (js/world/flora.js). Patches, and short strokes that lean about together."""
    lean = noise(50, None, 3) * .5; v, w, on = dabs(2600, 4, lambda r, i: (lambda x, y: (blade(x, y, -1.57 + lean[int(y) % S, int(x) % S] + r.normal() * .35, 15 + r.random() * 17, 2.6 + r.random() * 1.6, r.normal() * 3), .86 + .2 * i + r.normal() * .06, (i - .4) * .8 + r.normal() * .2))(r.random() * S, r.random() * S))
    m = 1 + washes(5, 60, 22, .1); return tint(m * (.45 + .55 * blur(v, .6)), blur(w, .8) + noise(40, None, 6) * .3), blur(on, 1.2) * 1.6, .5
def soil():
    c, h = tint(1 + washes(10, 50, 20, .15), noise(30, None, 11) * .35), noise(18, None, 12) * .35; return *pebbles(c, h, 120, 13, 2.5, 8), .6
def hewn(n, seed, sx=1., sy=1., steep=.5, warp=3.):
    """A face of stone as frost leaves it: n flat planes, each tilted its own way, and at every point the one that stands out furthest. So the planes are really flat, they meet in
    true ridges, and nothing has an outline. Height in pixels, and which plane it is."""
    r = np.random.default_rng(seed); p = spread(n, seed, 2); a = r.random(n) * 6.283; k = steep * (.35 + .65 * r.random(n)); z = r.random(n) * S / np.sqrt(n) * .35; x, y = X + noise(14, None, seed + 1) * warp, Y + noise(14, None, seed + 2) * warp; H = np.full((S, S), -1e9); I = np.zeros((S, S), int)
    for i, (px, py) in enumerate(p):
        u, v = ((x - px + S / 2) % S - S / 2) * sx, ((y - py + S / 2) % S - S / 2) * sy; h = z[i] + (u * np.cos(a[i]) + v * np.sin(a[i])) * k[i] - np.maximum(np.hypot(u, v) - S / np.sqrt(n) * .62, 0) * 1.1; m = h > H; H[m] = h[m]; I[m] = i
    return H - H.mean(), I
def cracks(n, seed, down):
    """Where it has split: long thin wandering lines, deep at one end and gone at the other."""
    r = np.random.default_rng(seed); K = 2; im = Image.new("L", (S * K, S * K), 0); d = ImageDraw.Draw(im)
    for _ in range(n):
        x, y, a, w, L = r.random() * S, r.random() * S, (1.57 if r.random() < down else 0) + r.normal() * .35, 1.6 + r.random() * 1.6, 16 + int(r.random() * 22)
        for s in range(L):
            a += r.normal() * .22; q = (x + np.cos(a) * 7, y + np.sin(a) * 7)
            for ox in (-S, 0, S):
                for oy in (-S, 0, S): d.line([((x + ox) * K, (y + oy) * K), ((q[0] + ox) * K, (q[1] + oy) * K)], fill=int(255 * (1 - s / L * .5)), width=max(1, int(w * K * (1 - s / L))))
            x, y = q
    return np.asarray(im.resize((S, S), Image.BOX)).astype(float) / 255
def painted(H, I, seed, crack, depth=1.):
    """Stone out of its height: each plane lit by how it lies, from above and a little to the left; ridges worn pale; hollows cool and dark; a few loose strokes over it."""
    h = blur(H, 1.0); gx, gy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2; lit = np.clip((gx * .55 + gy) * 1.0, -1, 1); ridge = np.clip(h - blur(h, 5), -4, 4) / 4; r = np.random.default_rng(seed); n = int(I.max()) + 1; val, wm = (r.random(n) - .5) * .16, (r.random(n) - .5) * 1.1
    w = noise(16, 5, seed + 5) * .5 + noise(6, 3, seed + 6) * .5; m = 1 + val[I] + lit * .3 * depth + np.clip(ridge, 0, 1) * .3 - np.clip(-ridge, 0, 1) * .34 + (step(.2, .7, w) - .4) * .07; m = m * (1 - crack * .5)
    return tint(m, wm[I] + lit * .9 + ridge * .5 - crack), h * .27 * depth - crack * 1.6, .62
def rock():
    """One mass, cut by the weather into big planes that turn different ways, with smaller ones knocked off them and smaller off those. No plane has a line round it: drawn with one, a boulder
    looked paved."""
    a, I = hewn(9, 20, .8, 1.15, .6, 5); b, J = hewn(26, 24, 1.2, .7, .6, 4); c, _ = hewn(90, 27, .7, 1.2, .6, 3); return painted(a * .9 + b * .6 + c * .22, I, 23, cracks(5, 29, .6))
def planes(i, e, u, v, seed, tilt, cut, vary=.1):
    """Living rock: planes that each catch the light their own way, the edges between them picked out where they face up and lost where they do not."""
    r = np.random.default_rng(seed); n = i.max() + 1; q, t = r.random((n, 2)) - .5, r.random(n) - .5; f = (u * q[i][..., 0] + v * q[i][..., 1]) / 60 * tilt; edge = 1 - step(0, cut, e); up = step(-10, 26, -v); m = 1 + t[i] * 2 * vary + f + washes(seed + 1, 40, 15, .1) + edge * (up * .3 - .13)
    return tint(m, f * 2 + edge * up * .6 - (1 - up) * edge * .6), f * 9 + step(0, cut * 2, e) * 1.6, .6
def cliff():
    """The same stone where there is a whole hillside of it: beds, broken off at every length and no two as thick, and it has split downward more than across. Never courses with
    upright joints: that is a wall."""
    a, I = hewn(16, 30, .55, 1.5, .5, 7); b, J = hewn(60, 34, .6, 1.5, .6, 5); c, _ = hewn(210, 37, .8, 1.2, .6, 2); y = Y + noise(26, None, 38) * 9 + noise(70, None, 39) * 10; bed = np.zeros((S, S))
    for at, k in ((40, 5), (118, 9), (171, 4), (262, 10), (335, 6), (394, 4), (468, 8)): d = (y - at) % S; bed += k * (1 - step(0, 26, d)) * step(-.6, .5, noise(50, 30, 40 + at)) ; bed -= k * .8 * (1 - step(0, 5, S - d)) * step(-.6, .5, noise(50, 30, 40 + at))
    return painted(a * .7 + b * .75 + c * .5 + bed, J, 33, cracks(9, 36, .85))
def sand():
    r = np.sin((Y + noise(44, 30, 50) * 17 + noise(12, 8, 51) * 2.5) / S * 2 * np.pi * 11); m = 1 + washes(52, 60, 26, .07) + np.clip(r, -.3, 1) * .055; c, h = pebbles(tint(m, r * .4), r * .5, 34, 53, 1.6, 4, .8); return c, h, .5
def road():
    """Trodden earth: long smears where wheels and feet have gone, bare and pale in the middle of them, with small stones kicked to the side."""
    a, b = noise(64, 24, 60), noise(26, 12, 61); m = 1 + a * .06 + (step(-.2, .3, b) - .5) * .11 + (step(.8, 1.1, b) - .2) * .08; c, h = tint(m, b * .35), b * .3 + a * .3; v, w, on = dabs(190, 62, lambda r, i: (blade(r.random() * S, r.random() * S, r.normal() * .22, 26 + r.random() * 46, 2 + r.random() * 3, r.normal() * 4), .9 + .24 * r.random(), .2)); g = blur((on > .1) * .3, .8)[..., None]
    return *pebbles(c * (1 - g) + tint(v, w) * g, h, 95, 63, 2.4, 8.5), .7
def snow(): a = noise(46, 24, 70); return tint(1 + washes(71, 70, 34, .045) + (step(-.3, .8, a) - .5) * .05, a * .6), a * .7, .5
def leafy():
    c, h = tint(1 + washes(80, 50, 20, .14), noise(30, None, 81) * .4), noise(20, None, 82) * .3; v, w, on = dabs(420, 83, lambda r, i: (blade(r.random() * S, r.random() * S, r.random() * 6.283, 14 + r.random() * 13, 4 + r.random() * 3), .78 + .5 * r.random(), r.random() * 1.7 - .5)); g = blur((on > .1) * .85, .5)[..., None]; return c * (1 - g) + tint(v, w) * g, h + g[..., 0], .6

# ---------------- streets and walls
def cobble(): i, ex, ey, u, v, w, h = courses(9, 8, 100, 0, 3.4, .22); return stones(i, rounded(ex, ey, 17), 101, 11, 2.8, .13, .56)
def paving(): p = spread(30, 110, 2); i, e, u, v = cells(p, 1, 1, (noise(20, None, 111) * 3, noise(20, None, 112) * 3), pairs(p, 8, 114)); return stones(i, e, 113, 8, 2.9, .11, .58, .0014, u, v)
def rubble():
    p = spread(46, 120, 2); i, e, u, v = cells(p, .82, 1.2, (noise(16, None, 121) * 3, noise(16, None, 122) * 3), pairs(p, 12, 124)); return stones(i, e, 123, 8, 2.8, .15, .62, .0016, u, v)
def ashlar(): i, ex, ey, u, v, w, h = courses(8, 5, 130, 0, 1.4, .3); return stones(i, rounded(ex, ey, 9), 131, 8, 2.0, .1, .62, .05, u, v, .06)
def plaster():
    """A wall gone over with a wide trowel, and once, in one corner, not gone over again."""
    v, w, on = dabs(150, 141, lambda r, i: (blade(r.random() * S, r.random() * S, r.normal() * .4 + (r.random() > .5) * 3.14, 70 + r.random() * 90, 14 + r.random() * 14, r.normal() * 12), 1 + r.normal() * .04, r.normal() * .3)); m = 1 + (blur(v, 1.6) - 1) * .8 + noise(70, None, 142) * .03; return tint(m, blur(w, 2) + noise(50, None, 143) * .25), blur(on, 2) * .5, .4
def planks():
    n = 8; w = S / n; r = np.random.default_rng(150); k = np.floor(X / w).astype(int) % n; u = X / w % 1; t, wm, ph = r.random(n) - .5, r.random(n) - .5, r.random(n) * S; g = np.sin((u - .5) * 9 + np.sin((Y + ph[k]) / S * 2 * np.pi) * 1.7 + t[k] * 12 + noise(6, 90, 151) * .55); line = step(.82, .97, g); e = np.minimum(u, 1 - u) * w; m = 1 + t[k] * .3 + washes(152, 20, 9, .05) - line * .15 + (1 - step(1.5, 6, u * w)) * .2 - (1 - step(0, 7, (1 - u) * w)) * .2
    knot = np.zeros((S, S))
    for _ in range(5): cx, cy = (r.integers(n) + .5) * w, r.random() * S; dx, dy = X - cx, (Y - cy + S / 2) % S - S / 2; knot = np.maximum(knot, 1 - step(3, 9, np.hypot(dx, dy * .6)))
    gap = 1 - step(1.2, 2.8, e); m = (m - knot * .28) * (1 - gap) + .42 * gap; return tint(m, wm[k] * 1.2 - gap - line * .3), step(0, 6, e) * 2.4 - line * .3, .6
def tiles():
    """Pantiles: rounded gutters running down the slope, each tile lapping the one below it, and no two fired alike."""
    n, m = 11, 7; w, h = S / n, S / m; r = np.random.default_rng(160); k = np.floor(X / w).astype(int) % n; yy = Y + ((k % 2) * .16 + (r.random(n) - .5)[k] * .12) * h; j = np.floor(yy / h).astype(int) % m; u, v = X / w % 1 * 2 - 1, yy / h % 1; lip = v + (1 - u * u) * .0; q = r.random((n, m, 2)); round_ = np.sqrt(np.clip(1 - u * u * .92, 0, 1)); light = np.clip(-u * .75 + .12, -1, 1)
    c = 1 + (q[k, j, 0] - .5) * .34 + light * .26 - (np.abs(u) > .86) * .3 - (1 - step(0, .2, lip)) * .34 + step(.84, .93, v) * .14 + washes(161, 30, 12, .05); return blur3(tint(c, (q[k, j, 1] - .5) * 1.8 + light * .7)), round_ * 3 + v * 1.6, .7
blur3 = lambda c, s=.6: np.dstack([blur(c[..., i], s) for i in range(3)])
def slate():
    i, ex, ey, u, v, w, h = courses(11, 10, 170, 0, .8, .22); r = np.random.default_rng(171); n = i.max() + 1; t, wm, drop = r.random(n) - .5, r.random(n) - .5, r.random(n); y = (v + 1) / 2; side = 1 - step(.8, 2.6, ex); m = 1 + t[i] * .3 - (1 - step(0, .26, y)) * .36 + step(.86, .95, y) * .14 - side * .3 + washes(172, 24, 9, .06); return blur3(tint(m, wm[i] * 1.5 - side * .5)), y * 2.2 + step(0, 3, ex), .6
def bark():
    """Ridges that part and meet again, running up: three tones and a lit side."""
    x = X + noise(24, 70, 180) * 15 + noise(8, 34, 181) * 3; a = np.sin(x / S * 2 * np.pi * 12 + noise(16, 60, 182) * 1.5); cut = (1 - step(.0, .1, np.abs(noise(7, 60, 184)))) * step(-.2, .2, noise(30, 40, 185)); m = .88 + step(-.35, .05, a) * .2 - cut * .16 + washes(183, 30, 14, .06); g = np.gradient(blur(a, 1.5), axis=1); return tint(m + np.clip(g * 1.3, -.14, .14), a * .5), a * 1.6, .6
def pinebark(): 
    """Long plates standing up the trunk, their edges curling, warm on the face and dark between."""
    p = spread(44, 190, 2); i, e, u, v = cells(p, 2.5, .55, (noise(10, 40, 191) * 5, noise(20, 10, 192) * 5), pairs(p, 10, 194)); return stones(i, e, 193, 7, 2.2, .12, .6, .004, u, v)
def thatch():
    v, w, on = dabs(3000, 200, lambda r, i: (blade(r.random() * S, r.random() * S, 1.57 + r.normal() * .09, 60 + r.random() * 60, 1.8 + r.random() * 1.8, r.normal() * 3), .8 + .22 * i + r.normal() * .1, (i - .4) + r.normal() * .3)); lap = Y / S * 4 % 1; return tint(blur(v, .5) * (1 - (1 - step(0, .16, lap)) * .22), w), on * 1.6, .5
def smooth(): return tint(1 + washes(210, 40, 16, .07), noise(30, None, 211) * .3), noise(20, None, 212) * .3, .4

def material(h, rough, metal=0., wear=.14, deep=1.):
    """The rest of what a surface is, read off its height: how much sky gets into each hollow of it (R), how rough it is, worn smoother where it stands up and left rough
    where nothing touches it (G), and whether it is a metal (B)."""
    lo, hi = np.percentile(h, (2, 98)); z = np.clip((h - lo) / max(hi - lo, 1e-6), 0, 1); hollow = np.clip(blur(z, 3) - z, 0, 1) * .8 + np.clip(blur(z, 11) - z, 0, 1) * .9; ao = np.clip(1 - hollow * 1.15 * deep, .25, 1); g = np.clip(rough + (.5 - z) * 2 * wear + noise(5, None, 900) * .015 + noise(30, None, 901) * .03, .06, 1)
    return (np.dstack([ao, g, np.full_like(z, metal)]) * 255).astype("uint8")
ROUGH = {0: .84, 1: .93, 2: .7, 3: .74, 4: .88, 5: .92, 6: .5, 7: .5, 8: .86, 9: .66, 10: .72, 11: .68, 12: .46, 13: .42, 14: .84, 15: .84, 16: .92, 17: .88, 18: .78, 19: .7, 20: .46, 21: .34, 22: .88, 23: .5}
def old(i, col):
    """The four that were not painted: their height is taken from how light they are."""
    a = np.asarray(col.crop((0, i * S, S, i * S + S)).convert("L")).astype(float) / 255; return i, material(blur(a, 1), ROUGH[i], 1. if i == 21 else 0., .04, .5 if i == 21 else .18) # shallow: read any deeper, the weave of a shirt is dirt
DRAWN = {0: grass, 1: soil, 2: rock, 3: cliff, 4: sand, 5: road, 6: snow, 7: cobble, 8: plaster, 9: planks, 10: rubble, 11: ashlar, 12: tiles, 13: slate, 14: bark, 15: pinebark, 17: thatch, 18: leafy, 19: smooth, 23: paving}
_t = np.linspace(0, 1.99, 4000); _m = _t * _t * (.62 + .38 * _t)
def encode(c): return np.interp(np.clip(c, 0, 3.4), _m, _t) * .5                                        # js/surfaces.js, ratio(), the other way
def even(c):
    """No part of the tile lighter or warmer than the rest of it. A wash two metres across is lovely once; laid every eight metres over a mountain it is a chequer. What
    is as big as that is left to the ground's own colours (geo.js) and to the noise over them, which do not come round again."""
    return c / np.dstack([blur(c[..., k], S * .075) for k in range(3)]) ** .88
def one(i):
    c, h, k = DRAWN[i](); c = even(c); c = c / c.mean((0, 1)); h = h * k * 1.5; gx, gy = np.roll(h, 1, 1) - np.roll(h, -1, 1), np.roll(h, 1, 0) - np.roll(h, -1, 0); v = np.dstack([gx, -gy, np.full_like(h, 2.2)]); v /= np.linalg.norm(v, axis=2, keepdims=True); return i, (np.clip(encode(c), 0, 1) * 255).astype("uint8"), ((v * .5 + .5) * 255).astype("uint8"), material(h, ROUGH[i])
if __name__ == "__main__":
    from concurrent.futures import ProcessPoolExecutor
    col, nor, mat = Image.open(f"{OUT}/surfaces.webp").convert("RGB"), Image.open(f"{OUT}/surfaces_n.webp").convert("RGB"), Image.new("RGB", (S, S * 24))
    with ProcessPoolExecutor(3) as ex:
        for i, c, n, m in ex.map(one, DRAWN): col.paste(Image.fromarray(c), (0, i * S)); nor.paste(Image.fromarray(n), (0, i * S)); mat.paste(Image.fromarray(m), (0, i * S))
    for i in range(24):
        if i not in DRAWN: mat.paste(Image.fromarray(old(i, col)[1]), (0, i * S))
    if len(sys.argv) > 1:
        p = Image.new("RGB", (6 * 400, 4 * 400))
        for i in range(24): p.paste(col.crop((0, i * S, S, i * S + S)).resize((396, 396), Image.LANCZOS), (i % 6 * 400, i // 6 * 400))
        p.save(sys.argv[1] + "/painted-proof.png")
    col.save(f"{OUT}/surfaces.webp", quality=82, method=6); nor.save(f"{OUT}/surfaces_n.webp", quality=66, method=6); mat.save(f"{OUT}/surfaces_m.webp", quality=70, method=6); print([os.path.getsize(f"{OUT}/surfaces{x}.webp") // 1024 for x in ("", "_n", "_m")], "KB")
