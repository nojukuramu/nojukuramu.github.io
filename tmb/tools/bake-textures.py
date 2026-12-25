#!/usr/bin/env python3
"""Bake the scans into the two sheets the game loads. Not shipped to players; kept so the sheets can be made again.

    python3 tools/bake-textures.py <folder with ph/>

ph/ holds Poly Haven 1k diffuse (name.jpg) and OpenGL normals (name_n.jpg). assets/textures/CREDITS.md lists every one. Two things are done to each surface: it is evened to a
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
        "medieval_blocks_05", "white_sandstone_bricks", "clay_roof_tiles_02", "roof_slates_02", "bark_brown_02", "pine_bark", "rough_linen", "thatch_roof_angled", "brown_mud_leaves_01", "bark_platanus",
        "fabric_leather_01", "#metal", "#fur", "grey_stone_path"]
HUE = {"leafy_grass": .75, "clay_roof_tiles_02": .4, "forest_ground_04": .6, "cobblestone_floor_08": .7, "rough_linen": 0, "bark_brown_02": .6, "brown_mud_leaves_01": .8}
PUNCH = {"plastered_wall_04": 2.6, "leafy_grass": 1.15, "snow_02": .8, "rough_linen": 1.8, "coast_sand_01": 1.4, "fabric_leather_01": 1.5, "grey_stone_path": 1.15}
CROP = {"fabric_leather_01": (330, 40, 1010, 720)}              # clear of the seam; mirrored so it still tiles

def blur_wrap(a, s): return np.stack([nd.gaussian_filter(a[..., i], s, mode="wrap") for i in range(a.shape[2])], 2)
def load(n):
    c, m = Image.open(f"{SRC}/ph/{n}.jpg").convert("RGB"), Image.open(f"{SRC}/ph/{n}_n.jpg").convert("RGB")
    if n in CROP:
        c, m = c.resize((1024, 1024)).crop(CROP[n]).resize((512, 512)), np.asarray(m.resize((1024, 1024)).crop(CROP[n]).resize((512, 512))).astype(float); m[..., :2] += 128 - m[..., :2].mean((0, 1)); m = np.clip(m, 0, 255).astype("uint8"); a = np.asarray(c)
        fx, fy = m[:, ::-1].copy(), m[::-1].copy(); fx[..., 0] = 255 - fx[..., 0]; fy[..., 1] = 255 - fy[..., 1]; fxy = fx[::-1].copy(); fxy[..., 1] = 255 - fxy[..., 1]
        c = Image.fromarray(np.vstack([np.hstack([a, a[:, ::-1]]), np.hstack([a[::-1], a[::-1, ::-1]])])); m = Image.fromarray(np.vstack([np.hstack([m, fx]), np.hstack([fy, fxy])]))
    return c, m
def drawn(n):
    """Two surfaces no scan has cleanly: beaten metal, and fur. Heights first; the relief is read off them."""
    r = np.random.default_rng(7); y, x = np.mgrid[0:S, 0:S]; h = np.zeros((S, S))
    if n == "#metal":
        for _ in range(420):                                  # hammer marks, wrapping
            cx, cy, k = r.random() * S, r.random() * S, 16 + r.random() * 22; dx, dy = (x - cx + S / 2) % S - S / 2, (y - cy + S / 2) % S - S / 2; d = np.hypot(dx, dy) / k; h -= np.where(d < 1, (1 - d * d) * .22, 0)
        g = nd.gaussian_filter(r.normal(size=(S, S)), (0.6, 14), mode="wrap") * 1.6; col = .5 + (h - h.mean()) * .16 + g * .16; h = h + g * .1
    else:
        im = np.full((S, S), .32); hh = np.zeros((S, S))
        for i in range(15000):                                # hairs, each a short stroke lying downwards, later ones on top
            t = i / 15000; cx, cy, a, l = r.random() * S, r.random() * S, r.normal(0, .3), 16 + r.random() * 20; u = np.arange(int(l)); px, py = (cx + np.sin(a) * u + np.sin(u * .15) * 1.2).astype(int), (cy + np.cos(a) * u).astype(int); v = .3 + .36 * t + r.normal(0, .05) + .16 * u / l
            for o in (0, 1): im[py % S, (px + o) % S] = v * (1 - o * .12); hh[py % S, (px + o) % S] = t + u / l * .3
        col, h = nd.gaussian_filter(im, .5, mode="wrap"), nd.gaussian_filter(hh, 1.1, mode="wrap") * 2.2
    k = 5 if n == "#metal" else 1.2; gx, gy = np.roll(h, 1, 1) - np.roll(h, -1, 1), np.roll(h, 1, 0) - np.roll(h, -1, 0); v = np.dstack([gx * k, -gy * k, np.ones_like(h)]); v /= np.linalg.norm(v, axis=2, keepdims=True)
    return Image.fromarray((np.clip(np.dstack([col] * 3), 0, 1) * 255).astype("uint8")), Image.fromarray(((v * .5 + .5) * 255).astype("uint8"))
def surfaces():
    col, nor = Image.new("RGB", (S, S * len(SURF))), Image.new("RGB", (S, S * len(SURF)))
    for i, n in enumerate(SURF):
        src, rel = drawn(n) if n[0] == "#" else load(n)
        im = src.filter(ImageFilter.MedianFilter(5)).resize((S, S), Image.LANCZOS)
        a = np.asarray(im).astype(float) / 255
        a = a / (blur_wrap(a, 90) + 1e-3)                      # even out the big light and dark so tiles do not show
        l = a.mean(2, keepdims=True); a = l + (a - l) * HUE.get(n, .5)
        a = 1 + (a - 1) * PUNCH.get(n, 1)
        col.paste(Image.fromarray((np.clip(a * .5, 0, 1) * 255).astype("uint8")), (0, i * S))
        nor.paste(rel.resize((S, S), Image.LANCZOS), (0, i * S))
    col.save(f"{OUT}/surfaces.webp", quality=72, method=6); nor.save(f"{OUT}/surfaces_n.webp", quality=60, method=6)

# The leaves are drawn, by bake-leaves.py.
os.makedirs(OUT, exist_ok=True); surfaces()
