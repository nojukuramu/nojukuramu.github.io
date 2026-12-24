#!/usr/bin/env python3
"""Bake the materials the interface is made of. Not shipped to players; kept so they can be made again.

    python3 tools/bake-ui.py <folder with ph/ and ui/>

The flat stuffs (paper, leather, wood, velvet) are CC0 scans, listed in assets/ui/CREDITS.md. What is wrought from them is
worked out as a height and lit: gold is a relief under one lamp, tinted by a brushed-metal scan, so a corner, a ring and a
bar's frame all look cast by the same hand."""
import io, math, os, sys, zipfile
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd
SRC, OUT = sys.argv[1], os.path.join(os.path.dirname(__file__), "..", "assets", "ui"); os.makedirs(OUT, exist_ok=True); R = np.random.default_rng(4)
def scan(n, s):
    if os.path.exists(f"{SRC}/ui/{n}.zip"): z = zipfile.ZipFile(f"{SRC}/ui/{n}.zip"); im = Image.open(io.BytesIO(z.read([q for q in z.namelist() if "Color" in q][0])))
    else: im = Image.open(f"{SRC}/ui/{n}.jpg")
    return np.asarray(im.convert("RGB").resize((s, s), Image.LANCZOS)).astype(float) / 255
def flat(a, s=60): b = np.stack([nd.gaussian_filter(a[..., i], s, mode="wrap") for i in range(a.shape[2])], 2); return a / (b + 1e-3)
def grey(a): return a.mean(2, keepdims=True)
def save(a, n, q=80, **k): Image.fromarray((np.clip(a, 0, 1) * 255).astype("uint8")).save(f"{OUT}/{n}.webp", quality=q, method=6, **k); print(n, os.path.getsize(f"{OUT}/{n}.webp"))
def noise(s, o, seed): r = np.random.default_rng(seed); a = np.zeros((s, s)); [a.__iadd__(nd.gaussian_filter(r.standard_normal((s, s)), g, mode="wrap") * g * w) for g, w in o]; return a / np.abs(a).max()
S = 512
def paper(s):
    c = 1 + (flat(grey(scan("Paper003", s)), 40) - 1) * 1.5; f = 1 + (flat(grey(scan("Paper004", s)), 30) - 1) * .8; st = nd.gaussian_filter(grey(scan("Metal007", s))[..., 0], 1.5); st = (st - st.mean()) / st.std()
    base = np.array([.925, .872, .765]) * c * (1 + (f - 1) * .55); age = np.clip(-st * .04 + .02, 0, .15)[..., None]; return base * (1 - age * np.array([.55, 1.05, 1.9]))
PAPER = paper(S); save(PAPER, "paper", 72)
def leather(s, tint, src="fabric_leather_02"): a = scan(src, s); a = np.roll(a, s // 4, 1) if src == "fabric_leather_02" else a; g = 1 + (flat(grey(a), 24) - 1) * 1.25; return np.array(tint) * g
LEATHER = leather(S, [.235, .135, .092], "leather_white"); g2 = 1 + (flat(grey(scan("Metal007", S)), 40) - 1) * .5; LEATHER = LEATHER * (1 + (LEATHER / LEATHER.mean((0, 1)) - 1) * 2.8) * g2; save(LEATHER, "leather", 82)
w = scan("dark_wooden_planks", S); save(np.clip((w * np.array([1.05, .84, .64])) ** 1.12, 0, 1), "wood", 58)

"""---- relief ----"""
METAL = 1 + (flat(grey(scan("Metal007", 1024)), 30)[..., 0] - 1) * .35 + (flat(grey(scan("Metal042A", 1024)), 30)[..., 0] - 1) * .8
def lit(h, k, base=(.80, .57, .24)):
    gy, gx = np.gradient(h * k); n = np.dstack([-gx, -gy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True); L = np.array([-.45, -.68, .58]); d = np.clip(n @ (L / np.linalg.norm(L)), 0, 1); H = L / np.linalg.norm(L) + [0, 0, 1]; sp = np.clip(n @ (H / np.linalg.norm(H)), 0, 1) ** 26; env = np.clip(n[..., 1] * .5 + .5, 0, 1)
    m = METAL[:h.shape[0], :h.shape[1]]; c = np.array(base) * (.16 + .98 * d + .2 * (1 - env))[..., None] * m[..., None]; return np.clip(c + sp[..., None] * np.array([1, .9, .62]) * .8, 0, 1)
def rnd(mask, r): d = nd.distance_transform_edt(mask); t = np.clip(d / r, 0, 1); return np.sqrt(1 - (1 - t) ** 2) * r
def sd(img, s=2): return np.asarray(img).astype(float) / 255 > .5
def down(a, k=2): h, w = a.shape[:2]; return a.reshape(h // k, k, w // k, k, -1).mean((1, 3))
def over(dst, rgb, al): al = al[..., None]; a0 = dst[..., 3:]; o = al + a0 * (1 - al); dst[..., :3] = np.where(o > 1e-4, (rgb * al + dst[..., :3] * a0 * (1 - al)) / np.maximum(o, 1e-4), 0); dst[..., 3:] = o
def shadow(dst, mask, blur, k, dy): over(dst, np.zeros(3), np.roll(nd.gaussian_filter(mask.astype(float), blur), dy, 0) * k)
def scroll(d, x, y, r, a, turns, w, sgn=1):
    p = []
    for i in range(70): t = i / 69; q = a + sgn * t * turns * 2 * math.pi; rr = r * (1 - t * .86); p.append((x + math.cos(q) * rr, y + math.sin(q) * rr, w * (1 - t * .45)))
    for px, py, pw in p: d.ellipse([px - pw, py - pw, px + pw, py + pw], fill=255)
    e = p[-1]; d.ellipse([e[0] - w * 1.5, e[1] - w * 1.5, e[0] + w * 1.5, e[1] + w * 1.5], fill=255)
def corner(n):
    """One corner's gilding: a plate, two scrolls running out along the edges, a leaf between them."""
    im = Image.new("L", (n, n)); d = ImageDraw.Draw(im); u = n / 100
    d.polygon([(0, 0), (62 * u, 0), (54 * u, 9 * u), (9 * u, 54 * u), (0, 62 * u)], fill=255); d.polygon([(60 * u, 0), (99 * u, 0), (90 * u, 6 * u), (60 * u, 7 * u)], fill=255); d.polygon([(0, 60 * u), (0, 99 * u), (6 * u, 90 * u), (7 * u, 60 * u)], fill=255)
    scroll(d, 55 * u, 17 * u, 12 * u, -2.2, 1.25, 2.3 * u); scroll(d, 17 * u, 55 * u, 12 * u, 3.77, 1.25, 2.3 * u, -1)
    for a, l in ((.785, 33), (.42, 25), (1.15, 25)):
        x, y = 22 * u, 22 * u; ex, ey = x + math.cos(a) * l * u, y + math.sin(a) * l * u; nx, ny = -math.sin(a) * 5 * u, math.cos(a) * 5 * u; mx, my = (x + ex) / 2, (y + ey) / 2; d.polygon([(x, y), (mx + nx, my + ny), (ex, ey), (mx - nx, my - ny)], fill=255)
    return sd(im)
def frame():
    """The cover seen round the page: tooled leather, a line of stitches, gilt corners, and the page's edge sunk into it."""
    K, n = 2, 420; N = n * K; B = 30 * K; lea = np.tile(LEATHER, (2, 2, 1))[:N, :N]; out = np.zeros((N, N, 4)); yy, xx = np.mgrid[:N, :N]; e = np.minimum.reduce([xx, yy, N - 1 - xx, N - 1 - yy]).astype(float); r = 9 * K; cx = np.clip(xx, r, N - 1 - r); cy = np.clip(yy, r, N - 1 - r); inside = np.hypot(xx - cx, yy - cy) <= r; band = inside & (e < B)
    sh = np.clip(.55 + .62 * np.sin(np.clip(e / B, 0, 1) * math.pi) ** .6, 0, 2); tool = 1 - .5 * (np.abs(e - 23 * K) < .9 * K); over(out, lea * 1.25 * sh[..., None] * tool[..., None], band.astype(float))
    st = np.zeros((N, N), bool); p = 9 * K; ln = 6 * K; hw = 1.15 * K; m = 13 * K
    for a in range(m, N - m, p):
        for q in (m, N - 1 - m): st |= (np.abs(yy - q) < hw) & (xx >= a) & (xx < a + ln) & (xx < N - m); st |= (np.abs(xx - q) < hw) & (yy >= a) & (yy < a + ln) & (yy < N - m)
    shadow(out, st, 1.6 * K, .8, K); over(out, lit(rnd(st, hw), 1.4, (.78, .66, .42)), nd.gaussian_filter(st.astype(float), .6))
    rim = (e >= B - 4 * K) & (e < B); over(out, lit(rnd(rim, 2 * K), 1.1), rim.astype(float))
    c = corner(116 * K); C = np.zeros((N, N), bool); q = c.shape[0]; C[:q, :q] |= c; C[:q, -q:] |= c[:, ::-1]; C[-q:, :q] |= c[::-1]; C[-q:, -q:] |= c[::-1, ::-1]; C &= inside; shadow(out, C, 3 * K, .85, 2 * K); h = rnd(C, 3.2 * K); jew = np.zeros((N, N), bool)
    for x, y in ((21, 21), (n - 21, 21), (21, n - 21), (n - 21, n - 21)): D = np.hypot(xx - x * K, yy - y * K); h += np.where(D < 9 * K, 0, 0) - np.where((D > 7 * K) & (D < 8.4 * K), 2 * K, 0); jew |= D < 6 * K
    over(out, lit(h, 1.0), nd.gaussian_filter(C.astype(float), .7)); over(out, lit(rnd(jew, 6 * K), .8, (.62, .07, .09)), jew.astype(float))
    # the page sinks away under the cover: shade falling on it
    ins = (e >= B); over2 = np.exp(-(e - B) / (7 * K)) * .55 * ins; o2 = np.zeros_like(out); over(o2, np.array([.16, .09, .03]), over2); over(o2, out[..., :3], out[..., 3]); save(o2, "frame", 80, alpha_quality=80)
def note():
    """A loose sheet: deckled, browned at the edge, lying on whatever it is on."""
    K, n = 2, 300; N = n * K; yy, xx = np.mgrid[:N, :N]; e = np.minimum.reduce([xx, yy, N - 1 - xx, N - 1 - yy]).astype(float) - 9 * K; w = noise(N, [(3, 1), (9, 1.2), (24, 1.3)], 7) * 7 * K; d = e + w; m = d > 0; out = np.zeros((N, N, 4)); shadow(out, m, 5 * K, .62, 3 * K); p = np.tile(PAPER, (2, 2, 1))[:N, :N]; burn = np.exp(-np.clip(d, 0, None) / (6.5 * K))[..., None]; p = p * (1 - burn * np.array([.42, .6, .78])) * (1 + .1 * np.exp(-((d - 2.4 * K) / (1.2 * K)) ** 2))[..., None]; over(out, p, np.clip(d / K, 0, 1)); save(out, "note", 74, alpha_quality=80)
def bar():
    """A 9-slice trough for a gauge: gilt lips, finials at the ends."""
    K, W, H = 4, 150, 34; N, M = W * K, H * K; im = Image.new("L", (N, M)); d = ImageDraw.Draw(im); d.rounded_rectangle([12 * K, 5 * K, N - 12 * K, M - 5 * K], 9 * K, fill=255); d.polygon([(0, M / 2), (17 * K, 2 * K), (25 * K, M / 2), (17 * K, M - 2 * K)], fill=255); d.polygon([(N, M / 2), (N - 17 * K, 2 * K), (N - 25 * K, M / 2), (N - 17 * K, M - 2 * K)], fill=255); m = sd(im); im = Image.new("L", (N, M)); d = ImageDraw.Draw(im); d.rounded_rectangle([20 * K, 9 * K, N - 20 * K, M - 9 * K], 6 * K, fill=255); hole = sd(im); m &= ~hole; out = np.zeros((M, N, 4)); o3 = nd.gaussian_filter((~hole).astype(float), 2 * K) * hole; over(out, np.zeros(3), np.clip(o3 * .95, 0, .8)); shadow(out, m, 1.5 * K, .5, K); h = rnd(m, 3.4 * K); jew = np.zeros((M, N), bool); yy, xx = np.mgrid[:M, :N]
    for x in (13, W - 13): jew |= np.hypot((xx - x * K) * 1.25, yy - M / 2) < 4.6 * K
    over(out, lit(h, 1.05), nd.gaussian_filter(m.astype(float), .8)); over(out, lit(rnd(jew, 5 * K), .8, (.66, .1, .1)), jew.astype(float)); save(down(out, 2), "bar", 88, alpha_quality=92)
def ring(name, n, rad, wid, eng, enamel, pins=0):
    K = 2; N = n * K; yy, xx = np.mgrid[:N, :N]; c = N / 2 - .5; D = np.hypot(xx - c, yy - c); A = np.arctan2(yy - c, xx - c); ro = rad * K; ri = (rad - wid) * K; m = (D <= ro) & (D >= ri); out = np.zeros((N, N, 4)); lea = np.tile(LEATHER, (2, 2, 1))[:N, :N]
    sm = nd.gaussian_filter((D <= ro).astype(float), 3 * K); over(out, np.zeros(3), np.roll(sm, 2 * K, 0) * .7 * ((D > ri) if not enamel else 1)); ish = nd.gaussian_filter((D > ri).astype(float), 5 * K) * (D < ri); over(out, np.zeros(3), np.clip(ish * 1.2, 0, .75))
    if enamel: v = np.clip(D / ri, 0, 1); over(out, (np.array([.10, .085, .15]) * (1.35 - v)[..., None] + (lea - LEATHER.mean((0, 1))) * .4), (D < ri) * .93); over(out, np.zeros(3), np.exp(-(ri - D).clip(0) / (3.2 * K)) * (D < ri) * .8)
    h = rnd(m, wid * K * .42); mid = (ro + ri) / 2; h -= np.where(np.abs(D - mid) < wid * K * .17, 1, 0) * (np.cos(A * eng) > -.2) * 1.5 * K; h += np.where(np.abs(D - mid) < wid * K * .2, 1, 0) * 0
    over(out, lit(h, 1.1), nd.gaussian_filter(m.astype(float), .7))
    for i in range(pins):
        a = -math.pi / 2 + i * 2 * math.pi / pins; x, y = c + math.cos(a) * mid, c + math.sin(a) * mid; q = np.hypot(xx - x, yy - y); s = wid * K * .62; over(out, lit(rnd(q < s, s), 1.0), (q < s).astype(float)); over(out, lit(rnd(q < s * .62, s * .62), .8, (.6, .08, .1) if i == 0 else (.12, .3, .6)), (q < s * .62).astype(float))
    save(out, name, 82, alpha_quality=92)
def seal():
    K, n = 4, 96; N = n * K; yy, xx = np.mgrid[:N, :N]; c = N / 2; A = np.arctan2(yy - c, xx - c); D = np.hypot(xx - c, yy - c); edge = (40 + 2.6 * np.sin(A * 5 + 1) + 2 * np.sin(A * 9) + 1.5 * np.sin(A * 3 + 2)) * K; m = D < edge; h = rnd(m, 7 * K) - np.where(D < 28 * K, 3.5 * K * np.clip((28 * K - D) / (2 * K), 0, 1), 0); im = Image.new("L", (N, N)); d = ImageDraw.Draw(im); u = K
    d.ellipse([c - 21 * u, c - 21 * u, c + 21 * u, c + 21 * u], outline=255, width=2 * u); p = [(c, c - 17 * u), (c + 14.7 * u, c + 8.5 * u), (c - 14.7 * u, c + 8.5 * u)]; d.line(p + [p[0], p[1]], fill=255, width=2 * u + 1); d.line([(c, c + 17 * u), (c, c - 8 * u)], fill=255, width=2 * u); g = nd.gaussian_filter(np.asarray(im).astype(float) / 255, K * .7); h = nd.gaussian_filter(h + g * 3.4 * K, K * .7); out = np.zeros((N, N, 4)); shadow(out, m, 3 * K, .55, 2 * K); over(out, np.clip(lit(h, .8, (.66, .085, .075)), 0, 1) * np.array([1, .8, .75]), np.clip((edge - D) / K, 0, 1)); save(down(out, 2), "seal", 86, alpha_quality=92)
def ribbon():
    K, W, H = 2, 60, 220; N, M = W * K, H * K; v = scan("velour_velvet", M)[:, :N]; f = 1 + (flat(grey(np.asarray(scan("velour_velvet", M))), 12)[:, :N] - 1) * 1.6; yy, xx = np.mgrid[:M, :N]; t = xx / N; fold = 1 + .22 * np.sin(t * 9 + yy / 90) + .12 * np.sin(yy / 34 + t * 3); cut = (H - 26 + 26 * np.abs(t - .5) * 2) * K; m = (yy < cut) & (t > .06) & (t < .94); c = np.array([.60, .10, .10]) * f * fold[..., None]; gold = (np.abs(t - .16) < .022) | (np.abs(t - .84) < .022) | (np.abs(yy - cut + 7 * K) < 1.6 * K); c = np.where(gold[..., None], np.array([.85, .64, .3]) * fold[..., None], c); out = np.zeros((M, N, 4)); shadow(out, m, 3 * K, .5, K); over(out, c, m.astype(float)); save(out, "ribbon", 76, alpha_quality=88)
def slot():
    """Where a thing lies in the bag: a padded well with a gilt lip. Its middle is grey so rarity can tint it."""
    K, n = 4, 96; N = n * K; yy, xx = np.mgrid[:N, :N]; e = np.minimum.reduce([xx, yy, N - 1 - xx, N - 1 - yy]).astype(float); lea = np.tile(LEATHER, (2, 2, 1))[:N, :N]; out = np.zeros((N, N, 4)); r = 7 * K; cx = np.clip(xx, r, N - 1 - r); cy = np.clip(yy, r, N - 1 - r); q = r - np.hypot(xx - cx, yy - cy); q = np.where(q < r - .5, q, e); ins = q > 0; dist = np.where(np.hypot(xx - cx, yy - cy) > 0, np.minimum(e, q), e); lip = ins & (dist < 4.5 * K); c = np.hypot(xx - N / 2, yy - N / 2) / N; over(out, lea * 1.5 * (1.25 - c * 1.1)[..., None], ins.astype(float)); over(out, np.zeros(3), np.exp(-np.clip(dist - 4.5 * K, 0, None) / (4 * K)) * ins * .75); over(out, lit(rnd(lip, 2.2 * K), 1.0), nd.gaussian_filter(lip.astype(float), .8)); save(down(out, 2), "slot", 82, alpha_quality=90)
frame(); note(); bar(); ring("socket", 128, 60, 8, 24, True); ring("ring", 300, 146, 15, 36, False, 4); seal(); ribbon(); slot()
