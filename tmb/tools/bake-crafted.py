#!/usr/bin/env python3
"""bake-crafted.py - the surfaces people and beasts are made of, drawn: python3 tools/bake-crafted.py [folder for a proof sheet]

bake-textures.py packs scans of the land: rock, planks, thatch. A scan of steel or of a dragon does not exist at this
size and in this style, so these nine are drawn here from nothing, tile in both directions, and are kept the same way a
scan is: a ratio about its own average (0.5 = "as the vertex colour says"), with its relief beside it. They go in a sheet
of their own, assets/textures/crafted.webp, laid after the scans in the same array (js/surfaces.js).

The gilding is the theme: what is engraved in it is the game's own grammar, a ring, what is inside it, and the signs round it."""
import math, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
S, K = 512, 3; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "textures"); R = np.random.default_rng(11)
Y, X = np.mgrid[0:S, 0:S].astype(float)
blur = lambda a, s: nd.gaussian_filter(a, s, mode="wrap")
norm = lambda a: (a - a.min()) / (np.ptp(a) + 1e-9)
def noise(sx, sy=None, seed=0): a = blur(np.random.default_rng(seed).normal(size=(S, S)), (sy or sx, sx)); return (a - a.mean()) / a.std()
def drawn(f):
    """Lines drawn large, on a sheet that wraps, and brought down: f(line, dot, ring) in units of the tile, 0..1."""
    N = S * K; im = Image.new("L", (N * 3, N * 3), 0); d = ImageDraw.Draw(im)
    def line(p, w, v=255):
        for i in (0, 1, 2):
            for j in (0, 1, 2):
                q = [((x + i) * N, (y + j) * N) for x, y in p]; d.line(q, fill=v, width=max(1, int(w * N)), joint="curve"); r = w * N / 2
                for x, y in (q[0], q[-1]): d.ellipse([x - r, y - r, x + r, y + r], fill=v)
    ring = lambda x, y, r, w, a=0, b=1, v=255: line([(x + math.cos((a + (b - a) * i / 48) * 2 * math.pi) * r, y + math.sin((a + (b - a) * i / 48) * 2 * math.pi) * r) for i in range(49)], w, v)
    dot = lambda x, y, r, v=255: line([(x, y), (x + 1e-5, y)], r * 2, v)
    f(line, dot, ring); return np.asarray(im.crop((N, N, 2 * N, 2 * N)).resize((S, S), Image.LANCZOS)).astype(float) / 255

def steel():
    """Folded and ground: water in the pattern, a grain along the length, and a few honest scratches."""
    a = noise(16, 60, 1) * 1.2 + noise(6, 26, 2) * .5; w = np.sin(a * 5.2 + np.sin(Y / S * 4 * math.pi) * 1.1)
    g = noise(.7, 26, 3); s = drawn(lambda line, dot, ring: [line([(x, y), (x + dx, y + l)], .0011, int(90 + 120 * q)) for x, y, dx, l, q in [(R.random(), R.random(), (R.random() - .5) * .12, .05 + R.random() * .2, R.random()) for _ in range(60)]])
    return .5 + w * .022 + g * .022 + s * .1 + noise(70, None, 4) * .02, w * .1 + g * .1 - s * .8, 1.4
def gilt():
    def f(line, dot, ring):
        A = lambda cx, cy, r, a0, a1, n: [(cx + math.cos(a0 + (a1 - a0) * i / n) * r, cy + math.sin(a0 + (a1 - a0) * i / n) * r) for i in range(n + 1)]
        # js/magic/signs.js, stroke for stroke: Air, Light, Earth and Dark in the middle; Draw, Lance, Dome and Edge at the rim
        SIG = [[[(0, -1), (.95, .75), (-.95, .75), (0, -1)], [(-.6, .12), (.6, .12)]], [[(0, -1), (0, 1)], [(-.87, -.5), (.87, .5)], [(-.87, .5), (.87, -.5)]], [A(0, 0, 1, -.95, -5.33, 20) + A(.42, 0, .82, 1.72, 4.56, 12)[1:]], [[(-.95, -.75), (.95, -.75), (0, 1), (-.95, -.75)], [(-.6, -.12), (.6, -.12)]]]
        SGN = [[[(-.9, -.9), (0, 0), (.9, -.9)], [(-.9, 0), (0, .9), (.9, 0)]], [[(0, -1), (.4, 0), (0, 1), (-.4, 0), (0, -1)]], [[(-.95, .55)] + A(0, .5, .95, math.pi, 2 * math.pi, 14) + [(.95, .55), (-.95, .55)]], [A(-.55, 0, 1.05, -1.2, 1.2, 14)]]
        for i in range(2):
            for j in range(2):
                x, y = .25 + i * .5, .25 + j * .5; k = i + 2 * j; ring(x, y, .205, .016); ring(x, y, .168, .006); ring(x, y, .082, .009); put = lambda G, cx, cy, r, w: [line([(cx + u * r, cy + v * r) for u, v in p], w) for p in G]; put(SIG[k], x, y + (.006 if k == 3 else 0), .05, .01)
                for a in range(4): t = a * math.pi / 2 + (.785 if k in (1, 2) else 0); put(SGN[(a + k) % 4], x + math.cos(t) * .125, y + math.sin(t) * .125, .024, .008); dot(x + math.cos(t + .785) * .125, y + math.sin(t + .785) * .125, .009)
        for i in range(2):                                                # a vine where four rings leave room for one
            for j in range(2):
                x, y = i * .5, j * .5; dot(x, y, .02)
                for q in range(4):
                    t = q * math.pi / 2 + math.pi / 4 * 0; c, s = math.cos(t), math.sin(t); line([(x + c * r - s * .018 * math.sin(r * 42), y + s * r + c * .018 * math.sin(r * 42)) for r in np.linspace(.03, .12, 9)], .008); dot(x + c * .125, y + s * .125, .011)
    e = drawn(f); d = blur(e, 2.2); return .55 - e * .3 + (np.roll(d, 3, 0) - d) * .5 + noise(1.0, 9, 5) * .012 + noise(50, None, 6) * .02, -blur(e, .9) * 1.6 + noise(1, 8, 5) * .03, 1.5
def mail():
    """Rings, each through four others. Two layers, the second half a step along and lying the other way."""
    n = 10; c = S / n; h = np.zeros((S, S)) - .6; sh = np.zeros((S, S))
    for lay in (0, 1):
        ox, oy = lay * c / 2, lay * c / 2
        for m in (-1, 0, 1):
            for p in (-1, 0, 1):
                cx, cy = (np.floor((X - ox) / c) + .5 + m) * c + ox, (np.floor((Y - oy) / c) + .5 + p) * c + oy; dx, dy = X - cx, Y - cy; r = np.hypot(dx, dy * 1.12); t = np.abs(r - c * .53) / (c * .15); lean = (dy / c) * (1 if lay else -1) * .9 + (dx / c) * .25; z = np.where(t < 1, np.sqrt(np.clip(1 - t * t, 0, 1)) * .9 + lean, -9); on = z > h; h = np.where(on, z, h); sh = np.where(on, np.sqrt(np.clip(1 - t * t, 0, 1)), sh)
    return .5 + np.where(h > -.5, sh * .3 - .05 + h * .1, -.3), h * 2.4, 1.1
def scales():
    """Rows laid like slates, tips down: a keel down each, a dark root under the one above, a rim that catches."""
    n, m = 8, 10; cw, ch = S / n, S / m; h = np.zeros((S, S)) - 9; col = np.zeros((S, S))
    for row in range(-3, m + 3):                                        # upper rows last, so that they lie over the ones below
        k = m - 1 - row; oy = k * ch; ox = (k % 2) * cw / 2; i = np.floor((X - ox) / cw); u = ((X - ox) / cw - i - .5) * 2; v = (Y - oy) / ch; dy = v / 1.9; on = (dy > 0) & (dy < 1) & (np.abs(u) < 1.02 * np.sqrt(np.clip(1 - np.clip((dy - .42) / .58, 0, 1) ** 2.1, 0, 1)))
        edge = np.clip(1 - np.clip((dy - .42) / .58, 0, 1) ** 2.1, 0, 1) ** .5 - np.abs(u); t = ((i * 7 + (k % m) * 13) * .618) % 1; t2 = (((i % n) * 7 + (k % m) * 13) * .618) % 1; z = .55 * (dy) + np.sqrt(np.clip(1 - u * u * .8, 0, 1)) * .5 + np.exp(-(u / .1) ** 2) * .12
        val = -.16 * np.clip(1 - (dy - .3) / .25, 0, 1) + .1 * dy + np.exp(-(u / .1) ** 2) * .05 * (dy > .3) + np.where(edge < .13, .1, 0) + (t2 - .5) * .1 + np.sin(u * 17) * .012 * dy; h = np.where(on, z, h); col = np.where(on, val, col); void = t
    return .5 + blur(col, .7) + noise(1.4, None, 8) * .01, np.clip(blur(h, .8), -1, 3) * 3.2, 1.0
def cells(n, seed, k=2):
    q = np.random.default_rng(seed).random((n, 2)) * S; q = np.concatenate([q + [i * S, j * S] for i in (-1, 0, 1) for j in (-1, 0, 1)]); from scipy.spatial import cKDTree; d, i = cKDTree(q).query(np.stack([X.ravel(), Y.ravel()], 1), k=k); return [d[:, a].reshape(S, S) for a in range(k)], (i[:, 0] % n).reshape(S, S)
def hide():
    (a, b), _ = cells(420, 5); (c, d), _ = cells(46, 9); e, f = np.clip((b - a) / 9, 0, 1), np.clip((d - c) / 12, 0, 1); w = noise(16, None, 10)
    h = e ** .6 * .55 + f ** .5 * .5 + w * .05; return .49 + (e ** .6 - .6) * .085 + (f - .8) * .05 + w * .03, h * 1.7, 1.0
def plume():
    n, m = 6, 8; cw, ch = S / n, S / m; h = np.zeros((S, S)) - 9; col = np.zeros((S, S))
    for row in range(-4, m + 3):
        k = m - 1 - row; ox = (k % 2) * cw / 2; i = np.floor((X - ox) / cw); u = ((X - ox) / cw - i - .5) * 2; dy = (Y - k * ch) / ch / 2.3; t = (((i % n) * 5 + (k % m) * 11) * .618) % 1; half = 1.06 * np.sqrt(np.clip(1 - np.clip((dy - .5) / .5, 0, 1) ** 2.6, 0, 1)); nick = .1 * (np.sin(dy * 40 + t * 30) > .93) * np.clip(dy, 0, 1); on = (dy > 0) & (dy < 1) & (np.abs(u) < half - nick)
        barb = np.sin((dy * 9 + np.abs(u) * 1.15) * 2 * math.pi * 1.7); sh = np.exp(-(u / .055) ** 2); val = -.17 * np.clip(1 - (dy - .3) / .3, 0, 1) + .08 * dy + barb * .035 + sh * .13 + np.where(half - np.abs(u) < .16, .05, 0) + (t - .5) * .09 - .05 * np.sign(u) * (np.abs(u) > .05); z = .5 * dy + .3 * np.sqrt(np.clip(1 - u * u * .8, 0, 1)) + sh * .16 + barb * .025; h = np.where(on, z, h); col = np.where(on, val, col)
    return .5 + blur(col, .6), np.clip(blur(h, .7), -1, 3) * 3.0, 1.0
def weave():
    """A twill, and worked into it, tone on tone, a small ring and four signs."""
    n = 64; c = S / n; i, j = np.floor(X / c), np.floor(Y / c); u, v = X / c % 1 - .5, Y / c % 1 - .5; warp = ((i + j) % 4) < 2; t = np.where(warp, np.cos(u * math.pi), np.cos(v * math.pi)); slub = np.random.default_rng(3).random((n, n)); s = np.where(warp, slub[0][i.astype(int) % n], slub[1][j.astype(int) % n])
    def f(line, dot, ring):
        for x, y in ((.25, .25), (.75, .75)):
            ring(x, y, .13, .012); ring(x, y, .05, .01)
            for q in range(4): a = q * math.pi / 2; e, g = math.cos(a), math.sin(a); line([(x + e * .065, y + g * .065), (x + e * .115, y + g * .115)], .012); dot(x + e * .165, y + g * .165, .013)
        for x, y in ((.75, .25), (.25, .75)): line([(x - .06, y), (x, y - .06), (x + .06, y), (x, y + .06), (x - .06, y)], .011); dot(x, y, .014)
    e = drawn(f); return .47 + (t - .6) * .13 + (s - .5) * .07 + e * .085, t * 1.0 + e * .5, .9
def bone():
    g, w = noise(1.6, 70, 21), noise(12, 60, 22); pits = np.clip(noise(2.2, 4, 25) - 2.1, 0, 1); return .5 + g * .035 + w * .035 - pits * .22, g * .22 - pits * 1.2, 1.2
def facet():
    """What is inside a cut stone: planes, each its own brightness, with bright seams."""
    (a, b), i = cells(26, 14); t = np.random.default_rng(15).random(26)[i]; q = np.random.default_rng(16).random((26, 2))[i] - .5; seam = np.clip(1 - (b - a) / 5, 0, 1); g = (X / S * q[..., 0] + Y / S * q[..., 1]); g = g * 3 % 1; return .44 + (t - .5) * .34 + (g - .5) * .1 + seam * .2, t * 1.0 + g * .5, .5

def material(h, rough, metal=0., wear=.14, deep=1.):
    """The rest of what a surface is, read off its height: how much sky gets into each hollow of it (R), how rough it is, worn smoother where it stands up and left rough
    where nothing touches it (G), and whether it is a metal (B)."""
    lo, hi = np.percentile(h, (2, 98)); z = np.clip((h - lo) / max(hi - lo, 1e-6), 0, 1); hollow = np.clip(blur(z, 3) - z, 0, 1) * .8 + np.clip(blur(z, 11) - z, 0, 1) * .9; ao = np.clip(1 - hollow * 1.15 * deep, .25, 1); g = np.clip(rough + (.5 - z) * 2 * wear + noise(5, None, 900) * .015 + noise(30, None, 901) * .03, .06, 1)
    return (np.dstack([ao, g, np.full_like(z, metal)]) * 255).astype("uint8")
MADE = [(.27, 1.), (.22, 1.), (.32, 1.), (.34, 0.), (.6, 0.), (.55, 0.), (.72, 0.), (.4, 0.), (.1, 0.)]                             # how rough, whether metal
LAYERS = [steel, gilt, mail, scales, hide, plume, weave, bone, facet]
if __name__ == "__main__":
    col, nor, mat = (Image.new("RGB", (S, S * len(LAYERS))) for _ in range(3))
    for i, f in enumerate(LAYERS):
        c, h, k = f(); mat.paste(Image.fromarray(material(h, *MADE[i])), (0, i * S)); c = c - c.mean() + .497; k *= 1.6; gx, gy = np.roll(h, 1, 1) - np.roll(h, -1, 1), np.roll(h, 1, 0) - np.roll(h, -1, 0); v = np.dstack([gx * k, -gy * k, np.ones_like(h)]); v /= np.linalg.norm(v, axis=2, keepdims=True)
        col.paste(Image.fromarray((np.clip(np.dstack([c] * 3), 0, 1) * 255).astype("uint8")), (0, i * S)); nor.paste(Image.fromarray(((v * .5 + .5) * 255).astype("uint8")), (0, i * S))
    col.save(f"{OUT}/crafted.webp", quality=80, method=6); nor.save(f"{OUT}/crafted_n.webp", quality=66, method=6); mat.save(f"{OUT}/crafted_m.webp", quality=70, method=6); print([os.path.getsize(f"{OUT}/crafted{x}.webp") // 1024 for x in ("", "_n", "_m")], "KB")
    if len(sys.argv) > 1:
        p = Image.new("RGB", (S * 5, S * 4))
        for i in range(len(LAYERS)): b = (0, i * S, S, i * S + S); p.paste(col.crop(b), (i % 5 * S, i // 5 * 2 * S)); p.paste(nor.crop(b), (i % 5 * S, (i // 5 * 2 + 1) * S))
        p.resize((S * 4, S * 16 // 5)).save(sys.argv[1] + "/crafted-proof.png")
