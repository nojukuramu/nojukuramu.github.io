#!/usr/bin/env python3
"""Draw the leaves the trees are made of. Not shipped to players; kept so the sheet can be made again.

    python3 tools/bake-leaves.py

It used to be composed from scans of fallen leaves (bake-textures.py): forty centimetres long on the tree, with their
brown spots, their insect holes and a pale rim, so that a crown looked like a cabbage. An animator draws foliage the other
way about: many small plain leaves, two tones to a leaf, thrown in tufts that are light on top and dark beneath, with
sky showing between them at the edge. That is what this does, from nothing. The sheet is laid out as it was (4 x 2: oak,
round, birch, willow | pine, maple, ivy, shrub) and kept as a ratio (0.5 = "as the vertex colour says")."""
import math, os, random
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

OUT = os.path.join(os.path.dirname(__file__), "..", "assets", "textures", "leaves.webp")
C, K = 512, 3                                                    # a cell, and how much larger it is drawn

# half the outline of a leaf, stem to tip: (how far along, how wide), and the points of a lobed one all round
def bow(w, tip=1.0, n=9): return [(i / n, w * math.sin(math.pi * (i / n) ** tip) ** 0.85) for i in range(n + 1)]
OAK = [(0, .02), (.12, .1), (.24, .2), (.3, .12), (.44, .27), (.52, .17), (.68, .29), (.76, .19), (.9, .17), (1, 0)]
STAR = [(0, .02), (.1, .06), (.08, .3), (.24, .24), (.34, .5), (.44, .34), (.52, .4), (.56, .18), (.74, .22), (.8, .1), (1, 0)]
IVY = [(0, .02), (.04, .24), (.22, .42), (.42, .24), (.62, .22), (.8, .12), (1, 0)]
SHAPE = {"oak": OAK, "round": bow(.25, .85), "birch": bow(.3, .7), "willow": bow(.085, .9), "maple": STAR, "ivy": IVY, "shrub": bow(.19, .95)}

def tone(v):
    """What is light leans warm and what is dark leans cool, a little: the shade of a leaf is another colour, not less of the same one."""
    k = max(-1.0, min(1.0, (v - 1) * 2)); return tuple(int(max(0, min(255, 127 * v * m))) for m in (1 + .07 * k, 1 + .02 * k, 1 - .12 * k)) + (255,)

REL = {}
def relief(d, pts, nx, ny, v):
    """The same leaf on a second sheet: which way this half of it leans (R, G), and how it shines (B: waxier on top of the heap than under it)."""
    if id(d) not in REL: im = Image.new("RGB", (C * K, C * K), (128, 128, 150)); REL[id(d)] = (im, ImageDraw.Draw(im), d)
    REL[id(d)][1].polygon(pts, fill=(int(128 + 118 * nx), int(128 + 118 * ny), int(max(70, min(230, 150 - (v - 1) * 160)))))
def leaf(d, shape, x, y, a, size, v):
    """One leaf from its stem, pointing along a: the half of it that faces up is lighter."""
    c, s = math.cos(a), math.sin(a); at = lambda t, w: ((x + (c * t - s * w) * size) * K, (y + (s * t + c * w) * size) * K)
    up = -1 if c > 0 else 1                                                                       # which side of the rib is the sky's
    for side, k in ((-up, .86), (up, 1.1)):
        pts = [at(t, 0) for t, _ in shape[::len(shape) - 1]] + [at(t, w * side) for t, w in reversed(shape)]; d.polygon(pts, fill=tone(v * k)); relief(d, pts, -s * side * .7 + c * .25, -(c * side * .7 + s * .25), v)

def tufts(kind, seed, n, each, size, reach=.33, droop=0.0):
    """A bough's worth: tufts from the back to the front, each a fan of leaves opening outward and a little upward."""
    rnd = random.Random(seed); im = Image.new("RGBA", (C * K, C * K)); d = ImageDraw.Draw(im); put = []
    for i in range(n):                                          # laid like seeds in a sunflower, so that they cover without a grid, then put out of step
        a, r = i * 2.39996 + seed, math.sqrt((i + .5) / n) * reach * C * rnd.uniform(.86, 1.14); put.append((C / 2 + math.cos(a) * r, C / 2 + math.sin(a) * r * .94, r))
    put.sort(key=lambda p: p[1] * -1 + rnd.uniform(-60, 60))    # the lower ones first: a tuft hangs over what is under it
    for j, (cx, cy, r) in enumerate(put):
        back = j / max(1, n - 1); R = size * rnd.uniform(1.0, 1.45); l = []
        for i in range(each): q = rnd.random() ** .6; a = rnd.random() * math.tau; l.append((math.cos(a) * q * R, math.sin(a) * q * R * .8))
        l.sort(key=lambda p: -p[1])
        for px, py in l:
            h = -py / R; a = math.atan2(py - size * .35 + droop * size, px) + rnd.uniform(-.55, .55); v = .74 + .2 * back + .27 * h + rnd.uniform(-.07, .07); s = size * rnd.uniform(.72, 1.12)
            X, Y = cx + px, cy + py; X2, Y2 = X + math.cos(a) * s, Y + math.sin(a) * s
            if min(X, Y, X2, Y2) < 10 or max(X, Y, X2, Y2) > C - 10: continue            # nothing reaches into the next cell
            leaf(d, SHAPE[kind], X, Y, a, s, v)
    return im

def hang(kind, seed, strands, size):
    """Willow: strings of leaves let down from the top, some shorter than others."""
    rnd = random.Random(seed); im = Image.new("RGBA", (C * K, C * K)); d = ImageDraw.Draw(im)
    for k in sorted(range(strands), key=lambda _: rnd.random()):
        x0 = C * (.09 + .82 * k / (strands - 1)); L = C * rnd.uniform(.62, .93); y, i, w, b = 8.0, 0, rnd.uniform(0, 6), rnd.uniform(.8, 1.12)
        while y < L:
            t = y / L; x = x0 + math.sin(y * .012 + w) * 9; side = 1 if i % 2 else -1; s = size * (1.05 - .45 * t) * rnd.uniform(.85, 1.1); a = math.pi / 2 - side * rnd.uniform(.28, .62); X2 = x + math.cos(a) * s
            if 8 < X2 < C - 8 and y + s < C - 8: leaf(d, SHAPE[kind], x, y, a, s, b * (1.08 - .3 * t) + rnd.uniform(-.07, .07))
            y += size * .2; i += 1
    return im

def bough(seed):
    """Pine: a fan of twigs from the foot of the cell, each a brush of needles, light along its upper side."""
    rnd = random.Random(seed); im = Image.new("RGBA", (C * K, C * K)); d = ImageDraw.Draw(im); x0, y0 = C / 2, C * .975; twigs = [(-math.pi / 2 + (i - 5) * .245, C * (.93 - abs(i - 5) * .055)) for i in range(11)]
    for tw, (a, L) in sorted(enumerate(twigs), key=lambda q: -abs(q[1][0] + math.pi / 2)):
        n = 74; b = .84 + .06 * (tw % 3)
        for i in range(n):
            t = (i + .5) / n; x, y = x0 + math.cos(a) * L * t, y0 + math.sin(a) * L * t
            for side in (-1, 1):
                q = a + side * (.82 - .42 * t) + rnd.uniform(-.13, .13); l = 46 * (1 - .5 * t) * min(1, .35 + t * 3) * rnd.uniform(.85, 1.1); X, Y = x + math.cos(q) * l, y + math.sin(q) * l
                if not (6 < X < C - 6 and 6 < Y < C - 6): continue
                w = 2.6; nx, ny = -math.sin(q) * w, math.cos(q) * w; pts = [((x + nx) * K, (y + ny) * K), ((x - nx) * K, (y - ny) * K), (X * K, Y * K)]; relief(d, pts, math.cos(q) * .6, -math.sin(q) * .6, b); d.polygon(pts, fill=tone(b * (.78 + .42 * t) + rnd.uniform(-.1, .1) + (.09 if side * math.cos(a) < 0 else -.04)))
    return im

def main():
    # small: a crown is read by its masses, and leaves a hand long told the eye how small the tree was
    cells = [tufts("oak", 1, 44, 24, 32, .37), tufts("round", 2, 46, 25, 27, .37), tufts("birch", 3, 48, 17, 23, .38, .5), hang("willow", 4, 17, 52),
             bough(5), tufts("maple", 6, 42, 19, 34, .37), tufts("ivy", 7, 38, 19, 33, .36), tufts("shrub", 8, 40, 25, 29, .36)]
    out, rel = Image.new("RGBA", (C * 4, C * 2)), Image.new("RGB", (C * 4, C * 2), (128, 128, 150))
    for i, (im, _, _) in enumerate(REL.values()): rel.paste(im.resize((C, C), Image.BOX), (i % 4 * C, i // 4 * C))
    for i, c in enumerate(cells):
        a = np.asarray(c.resize((C, C), Image.BOX)).astype(float); al = a[..., 3] / 255; m = al > .5; rgb = a[..., :3] / 255
        solid = al > .97; rat = rgb / rgb[solid].mean(); idx = nd.distance_transform_edt(~solid, return_distances=False, return_indices=True); rat = rat[idx[0], idx[1]]      # colour bled outwards: no dark rims in the mipmaps
        print(["oak", "round", "birch", "willow", "pine", "maple", "ivy", "shrub"][i], "covers", round(float(m.mean()), 2))
        out.paste(Image.fromarray((np.dstack([np.clip(rat * .5, 0, 1), al]) * 255).astype("uint8"), "RGBA"), (i % 4 * C, i // 4 * C))
    rel.save(OUT.replace(".webp", "_n.webp"), quality=70, method=6); out.save(OUT, quality=84, alpha_quality=92, exact=True, method=6)
if __name__ == "__main__": main()
