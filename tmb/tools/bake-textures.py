#!/usr/bin/env python3
"""Bake the scans into the two sheets the game loads. Not shipped to players; kept so the sheets can be made again.

    python3 tools/bake-textures.py <folder with ph/ and acg/>

ph/ holds Poly Haven 1k diffuse (name.jpg) and OpenGL normals (name_n.jpg); acg/ holds ambientCG leaf sets as the
zips they come in. assets/textures/CREDITS.md lists every one. Two things are done to each surface: it is evened to a
common brightness and kept as a ratio (0.5 = "as the vertex colour says"), which is Hacks' trick for letting one scan
be a dozen colours; and it is run through a small median, which turns a photograph's grit into brushwork."""
import glob, io, math, os, random, sys, zipfile
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd

SRC, OUT = sys.argv[1], os.path.join(os.path.dirname(__file__), "..", "assets", "textures")
S = 512
# order is the layer number in js/surfaces.js
SURF = ["leafy_grass", "forest_ground_04", "rock_face_03", "cliff_side", "coast_sand_01", "grass_path_2", "snow_02", "cobblestone_floor_08", "plastered_wall_04", "weathered_planks",
        "medieval_blocks_05", "white_sandstone_bricks", "clay_roof_tiles_02", "roof_slates_02", "bark_brown_02", "pine_bark", "rough_linen", "thatch_roof_angled", "brown_mud_leaves_01", "bark_platanus"]
HUE = {"leafy_grass": .75, "clay_roof_tiles_02": .4, "forest_ground_04": .6, "cobblestone_floor_08": .7, "rough_linen": 0, "bark_brown_02": .6, "brown_mud_leaves_01": .8}
PUNCH = {"plastered_wall_04": 2.6, "leafy_grass": 1.15, "snow_02": .8, "rough_linen": 1.8, "coast_sand_01": 1.4}

def blur_wrap(a, s): return np.stack([nd.gaussian_filter(a[..., i], s, mode="wrap") for i in range(a.shape[2])], 2)
def surfaces():
    col, nor = Image.new("RGB", (S, S * len(SURF))), Image.new("RGB", (S, S * len(SURF)))
    for i, n in enumerate(SURF):
        im = Image.open(f"{SRC}/ph/{n}.jpg").convert("RGB").filter(ImageFilter.MedianFilter(5)).resize((S, S), Image.LANCZOS)
        a = np.asarray(im).astype(float) / 255
        a = a / (blur_wrap(a, 90) + 1e-3)                      # even out the big light and dark so tiles do not show
        l = a.mean(2, keepdims=True); a = l + (a - l) * HUE.get(n, .5)
        a = 1 + (a - 1) * PUNCH.get(n, 1)
        col.paste(Image.fromarray((np.clip(a * .5, 0, 1) * 255).astype("uint8")), (0, i * S))
        nor.paste(Image.open(f"{SRC}/ph/{n}_n.jpg").convert("RGB").resize((S, S), Image.LANCZOS), (0, i * S))
    col.save(f"{OUT}/surfaces.webp", quality=74, method=6); nor.save(f"{OUT}/surfaces_n.webp", quality=66, method=6)

def leaves_of(z):
    zf = zipfile.ZipFile(f"{SRC}/acg/{z}.zip"); n = zf.namelist(); g = lambda k, m: Image.open(io.BytesIO(zf.read([x for x in n if k in x and x.endswith("jpg")][0]))).convert(m)
    c, o = np.asarray(g("Color", "RGB")), np.asarray(g("Opacity", "L")); lab, k = nd.label(o > 90); out = []
    for s in nd.find_objects(lab):
        h, w = s[0].stop - s[0].start, s[1].stop - s[1].start
        if h * w < 5000: continue
        out.append(Image.fromarray(np.dstack([c[s], o[s]]).astype("uint8"), "RGBA"))
    return out

C = 512
def cluster(sets, n, size, how, seed, up=0, flip=False):
    """A handful of leaves as one card: the ones behind darker and drawn first, each pointing away from the twig."""
    rnd = random.Random(seed); pool = [l for z in sets for l in leaves_of(z)]; cell = Image.new("RGBA", (C, C)); put = []
    for i in range(n):
        t = i / n
        if how == "round": a, r = rnd.random() * 6.283, (1 - t) ** .55 * C * .36; x, y, turn = C / 2 + math.cos(a) * r, C / 2 + math.sin(a) * r, a + rnd.uniform(-.7, .7)
        elif how == "hang": k = i % 7; x = C * (.1 + .8 * k / 6) + rnd.uniform(-12, 12); y = C * (.03 + .88 * (i // 7) / (n // 7)); turn = math.pi / 2 + rnd.uniform(-.55, .55)
        else: k = i / n; side = 1 if i % 2 else -1; x = C / 2 + side * 6; y = C * (.96 - .86 * k); turn = -math.pi / 2 + side * (1.0 - .35 * k) + rnd.uniform(-.12, .12)
        put.append((x, y, turn, t))
    for x, y, turn, t in put:
        l = rnd.choice(pool); w, h = l.size; k = size * rnd.uniform(.75, 1.15) / max(w, h); l = l.resize((max(2, int(w * k)), max(2, int(h * k))), Image.LANCZOS)
        if w > h * 1.25: l = l.rotate(90 if not flip else -90, expand=True)        # stems down
        l = l.rotate(-math.degrees(turn) - 90, expand=True, resample=Image.BICUBIC); b = (.5 + .62 * t) if how == "round" else rnd.uniform(.7, 1.1)
        r, g, bl, al = l.split(); l = Image.merge("RGBA", [q.point(lambda v, b=b: min(255, int(v * b))) for q in (r, g, bl)] + [al])
        cell.alpha_composite(l, (max(0, min(C - l.width, int(x - l.width / 2))), max(0, min(C - l.height, int(y - l.height / 2)))) if l.width < C and l.height < C else (0, 0))
    return cell
def needles(seed):
    rnd = random.Random(seed); from PIL import ImageDraw; im = Image.new("RGBA", (C * 2, C * 2)); d = ImageDraw.Draw(im)
    for tw in range(9):
        a = -math.pi / 2 + (tw - 4) * .3; L = C * (1.05 - abs(tw - 4) * .07); x0, y0 = C, C * 1.95
        for i in range(130):
            t = i / 130; x, y = x0 + math.cos(a) * L * t * 1.55, y0 + math.sin(a) * L * t * 1.55; s = 1 if i % 2 else -1; b = a + s * (.75 - .3 * t) + rnd.uniform(-.15, .15); l = 74 * (1 - .55 * t); v = rnd.uniform(.55, 1.15)
            d.line([(x, y), (x + math.cos(b) * l, y + math.sin(b) * l)], fill=(int(92 * v), int(136 * v), int(96 * v), 255), width=7)
        d.line([(x0, y0), (x0 + math.cos(a) * L * 1.5, y0 + math.sin(a) * L * 1.5)], fill=(96, 78, 58, 255), width=9)
    return im.resize((C, C), Image.LANCZOS)
def leaves():
    cells = [cluster(["LeafSet016"], 58, 150, "round", 1), cluster(["LeafSet024", "LeafSet022"], 70, 118, "round", 2), cluster(["LeafSet009"], 80, 92, "round", 3), cluster(["LeafSet013"], 84, 150, "hang", 4),
             needles(5), cluster(["LeafSet021"], 62, 150, "round", 6), cluster(["LeafSet017"], 56, 140, "round", 7), cluster(["LeafSet002"], 26, 230, "round", 8)]
    out = Image.new("RGBA", (C * 4, C * 2))
    for i, c in enumerate(cells):
        a = np.asarray(c).astype(float); al = a[..., 3] / 255; m = al > .5; rgb = a[..., :3] / 255
        mean = rgb[m].mean(0); rat = rgb / mean; l = rat.mean(2, keepdims=True); rat = l + (rat - l) * .7
        idx = nd.distance_transform_edt(~m, return_distances=False, return_indices=True); rat = rat[idx[0], idx[1]]          # colour bled outwards: no dark rims in the mipmaps
        out.paste(Image.fromarray((np.dstack([np.clip(rat * .5, 0, 1), al]) * 255).astype("uint8"), "RGBA"), (i % 4 * C, i // 4 * C))
    out.save(f"{OUT}/leaves.webp", quality=80, alpha_quality=90, exact=True, method=6)
os.makedirs(OUT, exist_ok=True); surfaces(); leaves()
