#!/usr/bin/env python3
"""bake-fauna.py - the wild animals, sculpted: python3 tools/bake-fauna.py <folder with meshoptimizer> [name ...]

The clay, the four-legged maker, the feathered wings and the packing are bake-beasts.py's, loaded from beside this file and
used as they are. What is new for the animals: birds that carry both a folded wing and an open one (the open pair is shrunk to
nothing on the ground, so a sitting duck has a duck's outline and a flying one a duck's wings), small round bodies with ears
and tails of their own bones, and a pack of their own, assets/models/fauna.json and fauna.bin, so the monsters' file is not
written again for a rabbit. js/quarry.js says who they are, js/gaits.js how they move.

Every shape in here was made for this game; CREDITS-beasts.md says what was looked at. Needs what bake-beasts.py needs."""
import importlib.util, math, os, shutil, subprocess, sys, tempfile, time
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); _s = importlib.util.spec_from_file_location("bake_beasts", os.path.join(HERE, "bake-beasts.py")); K = importlib.util.module_from_spec(_s); _s.loader.exec_module(K)
Clay, mix, hexc, V, under, tufts, wing_feather, quadruped, fbm, worley = K.Clay, K.mix, K.hexc, K.V, K.under, K.tufts, K.wing_feather, K.quadruped, K.fbm, K.worley
FAUNA = {}
def animal(f): FAUNA[f.__name__] = f; return f
def eye(m, c, r, bone, col=0x140e0c):
    """Dark, with the sky in it: without the speck a small animal is a toy."""
    m.ball(c, r, bone, col, 0, 1.0, 8); s = 1 if c[0] > 0 else -1; m.ball((c[0] + s * r * 0.45, c[1] + r * 0.45, c[2] - r * 0.62), r * 0.3, bone, 0xffffff, 0.6, 1.0, 4)
def over(base, *fs):
    def f(v, N, C, ao):
        if base: C = base(v, N, C, ao)
        for g, col, k in fs: q = np.clip(g(v, N), 0, 1)[:, None] * k; C = C * (1 - q) + hexc(col) * q
        return C
    return f
step = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1)

# ---------------------------------------------------------------- on hooves
@animal
def doe(): m, *_ = quadruped("doe", 0.92, 0.94, 0.18, 0.4, 0.46, 0.098, 0.15, 0.1, 0.05, 0.029, 0xa8764a, 0xf0dcc0, 0x6a4430, 0x140e0c, ear="wide", hoof=1, lods=(2400, 750), amp=0.003); return m.bake("doe", over(under(0xf0dcc0, 0x7e5236, 0.7), (lambda v, N: step(0.42, 0.5, v[:, 2]) * step(0.78, 0.86, v[:, 1]) * step(0.1, 0.06, np.abs(v[:, 0])), 0xf8f0e0, 0.8)))
@animal
def fawn():
    m, *_ = quadruped("fawn", 0.5, 0.56, 0.115, 0.2, 0.24, 0.08, 0.085, 0.07, 0.034, 0.022, 0xb87c48, 0xf4e4cc, 0x7a4c30, 0x140e0c, ear="wide", hoof=1, vox=0.0085, lods=(1900, 650), amp=0.002); b = under(0xf4e4cc, 0x8a5634, 0.6)
    def tone(v, N, C, ao): C = b(v, N, C, ao); a, _ = worley(v * 21); s = ((a < 0.33) & (v[:, 1] > 0.53) & (v[:, 2] > -0.26) & (N[:, 1] > -0.2))[:, None] * 0.85; return C * (1 - s) + hexc(0xfff6e6) * s
    return m.bake("fawn", tone)
@animal
def ibex():
    m, S, J, (x, y, z) = quadruped("ibex", 0.92, 0.74, 0.225, 0.24, 0.3, 0.108, 0.13, 0.08, 0.035, 0.042, 0x94785a, 0xe0d0b4, 0x4a382c, 0x140e0c, ear="wide", hoof=1, lods=(3000, 900), amp=0.005, blunt=1.25, chest=1.08)
    for s in (-1, 1): m.horn([(s * 0.036, y + 0.07, z - 0.02), (s * 0.06, y + 0.26, z + 0.02), (s * 0.1, y + 0.42, z + 0.16), (s * 0.13, y + 0.45, z + 0.34), (s * 0.13, y + 0.36, z + 0.48)], [0.036, 0.034, 0.028, 0.019, 0.004], 3, c=0x7a6650, tip=0x3a3028, n=7, seg=6, ridge=0.22, shine=0.25)
    tufts(m, 3, [(q * 0.012, y - 0.075, z - 0.16) for q in (-1, 0, 1)], 0.15, 0.022, 0x5a4434, 0x3a2c24, d=(0, -1, 0.15), seed=3, spread=0.2); return m.bake("ibex", over(under(0xe6d8be, 0x5e4836, 0.75), (lambda v, N: step(0.4, 0.3, v[:, 1]), 0x3a2e28, 0.5)))
def woolly(name, ram):
    m, S, J, (x, y, z) = quadruped(name, 0.8, 0.6, 0.19, 0.2, 0.13, 0.1, 0.12, 0.09, 0.05, 0.034, 0x5a4a42, 0x8a7868, 0x3a302c, 0x140e0c, ear="flop", hoof=1, lods=(2700, 850), amp=0.003, blunt=1.2); W = dict(c=0xe6dcc6, m="fur", rel="rock", amp=0.02, freq=13, shine=0.02)
    # the fleece is a second animal round the first
    m.el((0, 0.64, 0.02), (0.245, 0.225, 0.4), 0, k=0.03, **W).el((0, 0.66, -0.24), (0.22, 0.22, 0.2), 1, k=0.06, **W).el((0, 0.65, 0.27), (0.225, 0.215, 0.19), 0, k=0.06, **W).rc((0, 0.7, -0.36), (0, y - 0.03, z + 0.09), 0.16, 0.115, 1, 2, k=0.06, **W); m.el((0, y + 0.08, z + 0.02), (0.075, 0.05, 0.075), 3, k=0.02, **dict(W, amp=0.01))
    for s in (-1, 1):
        for zz in (-0.27, 0.28): m.rc((s * 0.11, 0.56, zz), (s * 0.105, 0.4, zz), 0.1, 0.06, (4 if s < 0 else 6) + (4 if zz > 0 else 0), k=0.05, **W)
        if ram: m.horn([(s * 0.05, y + 0.085, z - 0.01), (s * 0.12, y + 0.15, z + 0.06), (s * 0.2, y + 0.09, z + 0.14), (s * 0.225, y - 0.05, z + 0.12), (s * 0.215, y - 0.13, z + 0.0), (s * 0.22, y - 0.09, z - 0.1), (s * 0.25, y - 0.0, z - 0.1)], [0.042, 0.044, 0.04, 0.034, 0.027, 0.018, 0.004], 3, c=0xc0a478, tip=0x7a6448, n=7, seg=4, ridge=0.16, shine=0.25)
    return m.bake(name, None)
@animal
def ewe(): return woolly("ewe", 0)
@animal
def ram(): return woolly("ram", 1)
@animal
def bison():
    m, S, J, (x, y, z) = quadruped("bison", 1.62, 0.98, 0.4, 0.34, -0.26, 0.2, 0.22, 0.45, 0.025, 0.075, 0x9a6c48, 0xa07850, 0x3a2820, 0x140e0c, ear="flop", hoof=1, lods=(3800, 1100), amp=0.008, freq=8, vox=0.016, blunt=1.5, wide=1.15, chest=1.0); D = dict(S, c=0x68462e, amp=0.02, freq=7)
    m.el((0, 0.99, 0.12), (0.33, 0.37, 0.52), 0, k=0.16, **S).el((0, 1.34, -0.42), (0.27, 0.36, 0.5), 1, k=0.16, **D).el((0, 1.02, -0.62), (0.4, 0.46, 0.36), 1, k=0.12, **D).rc((0, 1.12, -0.75), (0, y + 0.08, z + 0.1), 0.34, 0.24, 1, 3, k=0.1, **D)
    for s in (-1, 1): m.rc((s * 0.23, 0.9, -0.58), (s * 0.23, 0.52, -0.6), 0.17, 0.11, 4 if s < 0 else 6, k=0.06, **D); m.horn([(s * 0.19, y + 0.13, z - 0.02), (s * 0.4, y + 0.16, z - 0.05), (s * 0.47, y + 0.32, z - 0.07), (s * 0.38, y + 0.48, z - 0.08)], [0.062, 0.056, 0.036, 0.004], 3, c=0xa89878, tip=0x3a3028, n=7, seg=3, shine=0.5)
    tufts(m, 3, [(q * 0.05, y - 0.17, z - 0.1 - 0.02 * abs(q)) for q in (-2, -1, 0, 1, 2)], 0.26, 0.06, 0x4a3222, 0x33231a, d=(0, -1, 0.1), seed=5, spread=0.25); tufts(m, 3, [(q * 0.055, y + 0.19, z - 0.02 + 0.04 * (r_ % 2)) for r_ in range(2) for q in (-2, -1, 0, 1, 2)], 0.13, 0.06, 0x54392a, 0x3a281c, d=(0, 0.5, -0.8), seed=6, spread=0.5); return m.bake("bison", under(0x7a5840, 0x6a4830, 0.3))
@animal
def badger():
    m, S, J, (x, y, z) = quadruped("badger", 0.5, 0.21, 0.135, 0.12, 0.0, 0.088, 0.095, 0.12, 0.045, 0.036, 0x8a8884, 0x2a2624, 0x2a2624, 0x140e0c, ear="round", vox=0.0085, lods=(2300, 750), amp=0.007, freq=12, claw=0.42, wide=1.0)
    tufts(m, 0, [((i % 5 - 2) * 0.045, 0.32 - abs(i % 5 - 2) * 0.022, -0.16 + 0.07 * (i // 5)) for i in range(30)], 0.12, 0.022, 0xa8a6a0, 0x5e5a56, d=(0, 0.12, 1), seed=2, spread=0.4)
    f = lambda v: step(z + 0.1, z + 0.06, v[:, 2]); return m.bake("badger", over(None, (lambda v, N: step(0.17, 0.11, v[:, 1]), 0x221e1c, 0.95), (lambda v, N: f(v), 0xf4f0e6, 1.0), (lambda v, N: f(v) * step(0.02, 0.028, np.abs(v[:, 0])) * step(0.068, 0.058, np.abs(v[:, 0])) * step(y - 0.045, y - 0.025, v[:, 1]), 0x1a1614, 1.0)))

# ---------------------------------------------------------------- small, on the same fourteen bones and a pair of ears
PQ = [-1, 0, 1, 2, 1, 4, 1, 6, 0, 8, 0, 10, 0, 12]
@animal
def rabbit():
    J = [(0, .125, .07), (0, .115, -.06), (0, .15, -.11), (0, .2, -.145), (-.036, .09, -.075), (-.036, .045, -.08), (.036, .09, -.075), (.036, .045, -.08), (-.062, .1, .085), (-.066, .035, .12), (.062, .1, .085), (.066, .035, .12), (0, .15, .16), (0, .17, .185), (-.022, .245, -.13), (.022, .245, -.13)]
    m = Clay(J, PQ + [3, 3], vox=0.0058, lods=(2100, 700), soft=0.022); F = dict(c=0xb09474, m="fur", rel="fur", amp=0.0025, freq=26, shine=0.03); P = dict(F, c=0xf6eee0)
    m.el((0, .135, .065), (.082, .092, .115), 0, k=.04, **F).el((0, .12, -.045), (.062, .068, .085), 1, k=.05, **F).el((0, .1, -.1), (.046, .05, .04), 1, k=.03, **P).rc((0, .14, -.09), (0, .185, -.13), .048, .042, 1, 3, k=.03, **F)
    m.el((0, .2, -.155), (.046, .046, .06), 3, k=.02, **F).el((0, .185, -.2), (.03, .026, .03), 3, k=.018, **dict(F, c=0xcab498)).el((0, .166, -.185), (.026, .016, .03), 3, k=.012, **P); m.el((0, .196, -.23), (.0085, .006, .006), 3, k=.004, c=0xc87a78, m="bare", shine=.4)
    for s in (-1, 1):
        A, B, E = (4, 8, 14) if s < 0 else (6, 10, 15); eye(m, (s * .042, .212, -.172), .0115, 3)
        m.rc((s * .022, .24, -.135), (s * .03, .31, -.115), .013, .021, E, k=.012, **F).rc((s * .03, .31, -.115), (s * .036, .385, -.095), .021, .008, E, k=.012, **F); m.cut((s * .031, .32, -.136), (.011, .05, .012), k=.006, e=(-.24, 0, -s * .06), c_=0xd8a898)
        m.rc((s * .036, .1, -.075), (s * .036, .02, -.09), .026, .015, A, A + 1, k=.02, **F).el((s * .036, .014, -.1), (.015, .013, .026), A + 1, k=.01, **P)
        m.el((s * .062, .1, .085), (.04, .068, .075), B, k=.03, **F).rc((s * .068, .022, .13), (s * .068, .018, .03), .02, .017, B + 1, k=.02, **P)
    m.el((0, .16, .185), (.034, .036, .03), 13, k=.012, **dict(P, c=0xffffff, amp=.004)); return m.bake("rabbit", over(None, (lambda v, N: step(-.2, -.7, N[:, 1]) * step(.12, .08, v[:, 1]), 0xf6eee0, .9), (lambda v, N: step(.35, .8, N[:, 1]) * step(.0, .03, v[:, 2] + .12), 0x7a6248, .45)))
@animal
def squirrel():
    J = [(0, .085, .05), (0, .1, -.035), (0, .13, -.07), (0, .165, -.09), (-.024, .09, -.05), (-.026, .05, -.065), (.024, .09, -.05), (.026, .05, -.065), (-.036, .07, .05), (-.04, .025, .06), (.036, .07, .05), (.04, .025, .06), (0, .08, .11), (0, .19, .16)]
    m = Clay(J, PQ, vox=0.0045, lods=(1900, 650), soft=0.018); F = dict(c=0xb8602e, m="fur", rel="fur", amp=0.002, freq=30, shine=0.04); P = dict(F, c=0xfbf0de); T = dict(F, c=0xc06a34, amp=.006, freq=22)
    m.el((0, .085, .045), (.05, .056, .07), 0, k=.025, **F).el((0, .1, -.03), (.038, .046, .055), 1, k=.03, **F).el((0, .088, -.055), (.027, .034, .03), 1, k=.015, **P).rc((0, .115, -.05), (0, .155, -.08), .032, .028, 1, 3, k=.02, **F).el((0, .165, -.095), (.031, .031, .038), 3, k=.012, **F).el((0, .155, -.128), (.017, .015, .018), 3, k=.012, **P); m.el((0, .16, -.147), (.006, .005, .005), 3, k=.003, c=0x2a1c1a, m="bare", shine=.5)
    m.path([(0, .07, .1), (0, .12, .165), (0, .22, .175), (0, .3, .13), (0, .315, .085)], [.024, .044, .052, .042, .012], [12, 12, 13, 13, 13], k=.03, **T)
    for s in (-1, 1):
        A, B = (4, 8) if s < 0 else (6, 10); eye(m, (s * .026, .173, -.11), .008, 3); m.horn([(s * .017, .185, -.085), (s * .022, .208, -.082), (s * .025, .236, -.076)], [.011, .01, .001], 3, c=0x9a4a24, tip=0x4a2418, n=5, seg=2, m="fur", flat=.5)
        m.rc((s * .026, .09, -.052), (s * .024, .035, -.085), .014, .009, A, A + 1, k=.012, **F).el((s * .024, .026, -.092), (.009, .008, .014), A + 1, k=.006, **F); m.el((s * .038, .06, .05), (.022, .04, .044), B, k=.018, **F).rc((s * .042, .013, .08), (s * .042, .011, .01), .011, .01, B + 1, k=.01, **F)
    return m.bake("squirrel", over(None, (lambda v, N: step(-.1, -.6, N[:, 1]) * step(.1, .07, v[:, 1]) * step(.09, .06, v[:, 2]), 0xfbf0de, .9)))
@animal
def hedgehog():
    J = [(0, .07, .04), (0, .07, -.04), (0, .07, -.075), (0, .065, -.1), (-.035, .04, -.05), (-.035, .02, -.055), (.035, .04, -.05), (.035, .02, -.055), (-.035, .04, .06), (-.035, .02, .06), (.035, .04, .06), (.035, .02, .06), (0, .05, .13), (0, .05, .14)]
    m = Clay(J, PQ, vox=0.005, lods=(1900, 700), soft=0.02); F = dict(c=0xd0b088, m="fur", rel="fur", amp=.002, freq=30, shine=.03); m.el((0, .08, .015), (.082, .072, .115), 0, k=.03, c=0x5a4636, m="fur", shine=.02).el((0, .06, -.085), (.042, .038, .045), 3, k=.02, **F).rc((0, .058, -.115), (0, .058, -.155), .022, .01, 3, k=.012, **F); m.ball((0, .061, -.168), .009, 3, 0x1a1412, 0, .9, 6); rn = np.random.default_rng(4)
    for i in range(130):
        u = i * 2.39996; h = 1 - (i + .5) / 130 * .93; r = math.sqrt(max(0, 1 - h * h)); d = np.array([math.cos(u) * r, h, math.sin(u) * r]); p = V(0, .078, .018) + d * V(.076, .066, .108)
        if p[2] < -.085 and p[1] < .1: continue
        q = d + V(0, .1, .75) + (rn.random(3) - .5) * .5; q /= np.linalg.norm(q); m.horn([tuple(p - q * .006), tuple(p + q * .042)], [.0065, .001], 0 if p[2] > -.03 else 1, c=0x4a3a2e, tip=0xf0e0c0, n=3, seg=1, shine=.2, m="fur")
    for s in (-1, 1):
        eye(m, (s * .024, .075, -.118), .0065, 3); m.el((s * .03, .092, -.09), (.012, .013, .006), 3, k=.004, **dict(F, c=0xa88462))
        for A, zz in ((4 if s < 0 else 6, -.05), (8 if s < 0 else 10, .06)): m.rc((s * .037, .045, zz), (s * .038, .01, zz - .006), .014, .01, A, A + 1, k=.01, **dict(F, c=0x8a6c50))
    return m.bake("hedgehog", None)
@animal
def turtle():
    J = [(0, .14, .05), (0, .14, -.1), (0, .13, -.2), (0, .14, -.27), (-.14, .09, -.14), (-.19, .05, -.17), (.14, .09, -.14), (.19, .05, -.17), (-.13, .09, .16), (-.17, .05, .19), (.13, .09, .16), (.17, .05, .19), (0, .09, .24), (0, .08, .28)]
    m = Clay(J, PQ, vox=0.0085, lods=(2200, 700), soft=0.03); K_ = dict(c=0x7a9a5a, m="leather", rel="scale", amp=.003, freq=34, shine=.15); m.el((0, .135, .01), (.2, .13, .25), 0, k=.01, c=0x6a5430, m="bare", rel="scale", amp=.012, freq=9, shine=.45).el((0, .1, .01), (.215, .035, .265), 0, k=.015, c=0xb89a58, m="bare", shine=.35).el((0, .085, .01), (.17, .05, .22), 0, k=.02, c=0xe0cc8a, m="bare", shine=.2)
    m.rc((0, .125, -.18), (0, .15, -.29), .036, .032, 2, 3, k=.02, **K_).el((0, .16, -.32), (.038, .036, .05), 3, k=.015, **K_); m.cut((0, .148, -.36), (.03, .004, .03), k=.004, c_=0x3a4a2a); m.horn([(0, .1, .25), (0, .075, .29), (0, .05, .33)], [.018, .012, .001], 12, c=0x7a9a5a, n=5, seg=1, m="leather")
    for s in (-1, 1):
        eye(m, (s * .031, .172, -.338), .0085, 3)
        for A, a, b in ((4 if s < 0 else 6, (.13, .09, -.14), (.23, .03, -.2)), (8 if s < 0 else 10, (.12, .09, .16), (.2, .03, .22))): m.rc((s * a[0], a[1], a[2]), (s * b[0], b[1], b[2]), .045, .036, A, A + 1, k=.02, **K_); [m.horn([(s * (b[0] + .02), .025, b[2] + q * .02), (s * (b[0] + .045), .012, b[2] + q * .03 - .01)], [.009, .001], A + 1, c=0x3a3a2a, n=4, seg=1) for q in (-1, 0, 1)]
    def tone(v, N, C, ao): a, b = worley(v * V(1, 1.15, .8) * 9); s = ((v[:, 1] > .125) & (np.hypot(v[:, 0] / .2, v[:, 2] / .25) < 1.0) & (N[:, 1] > .05)); t = step(.03, .2, b - a)[:, None]; return np.where(s[:, None], hexc(0xd8b868) * (1 - t) + hexc(0x5a5a2c) * t, C)
    return m.bake("turtle", tone)
@animal
def crab():
    J = [(0, .09, 0), (-.13, .09, -.09), (.13, .09, -.09)] + [(s * .13, .09, z) for s in (-1, 1) for z in (-.03, .035, .095)]; m = Clay(J, [-1] + [0] * 8, vox=0.006, lods=(2300, 750), soft=.012); C_ = dict(c=0xd8603a, m="bare", rel="hide", amp=.002, freq=26, shine=.5); m.el((0, .1, .01), (.15, .052, .105), 0, k=.02, **C_).el((0, .085, -.02), (.125, .04, .1), 0, k=.02, **dict(C_, c=0xf0c090))
    for s in (-1, 1):
        A = 1 if s < 0 else 2; m.path([(s * .12, .09, -.08), (s * .2, .11, -.13), (s * .19, .12, -.2)], [.022, .026, .03], [A] * 3, k=.015, **C_).el((s * .175, .125, -.235), (.046, .034, .058), A, k=.015, **C_); m.horn([(s * .2, .13, -.27), (s * .185, .135, -.33), (s * .15, .13, -.36)], [.024, .017, .002], A, c=0xe07a4a, tip=0x3a1c18, n=6, seg=2, shine=.5); m.horn([(s * .15, .118, -.265), (s * .13, .12, -.31), (s * .135, .125, -.345)], [.017, .012, .002], A, c=0xe07a4a, tip=0x3a1c18, n=6, seg=2, shine=.5)
        m.rc((s * .035, .13, -.085), (s * .04, .175, -.1), .007, .008, 0, k=.004, **C_); eye(m, (s * .041, .184, -.102), .0125, 0)
        for i, z in enumerate((-.03, .035, .095)): B = 3 + (0 if s < 0 else 3) + i; m.path([(s * .12, .09, z), (s * .235, .15 - i * .008, z + (i - 1) * .04), (s * .3, .012, z + (i - 1) * .075)], [.016, .0135, .004], [B] * 3, k=.008, **C_)
    return m.bake("crab", over(None, (lambda v, N: step(.5, .9, N[:, 1]) * step(.12, .13, v[:, 1]) * fbm(v * 22), 0x8a3020, .9)))

# ---------------------------------------------------------------- birds: 0 body 1 neck 2 head 3 wl 4 wl2 5 wr 6 wr2 7 tail 8 leg l 9 leg r 10 shank l 11 shank r
def bird(name, L, R, H, neck, hr, bill, tail, span, col, o=None, tone=None):
    """L, R: half the body's length, and its girth. H: how high it stands. neck: points from chest to skull. bill: length, girth, colour, hook. tail: feathers, length, width, lift. span: a wing, shoulder to tip."""
    o = o or {}; back, belly, wing, tip, headc, leg = col; hd = neck[-1]; J = [(0, H, 0), neck[0], hd] + [(s * q, H + R * .45, -L * .3) for s, q in ((-1, R * .7), (-1, R * .7 + span * .48), (1, R * .7), (1, R * .7 + span * .48))] + [(0, H + R * .15, L * .8)]; hip = L * o.get("hip", .1); J += [(-R * .42, H - R * .5, hip), (R * .42, H - R * .5, hip), (-R * .42, H * .45, hip + H * .06), (R * .42, H * .45, hip + H * .06)]
    m = Clay(J, [-1, 0, 1, 0, 3, 0, 5, 0, 0, 0, 8, 9], vox=o.get("vox", max(.005, R * .075)), lods=o.get("lods", (2300, 720)), soft=R * .28); F = dict(c=back, m="fur", rel="scale", amp=R * .05, freq=2.6 / R, shine=.07); B = dict(F, c=belly); T = dict(F, amp=R * .02, freq=4 / R, c=headc)
    m.el((0, H, 0), (R * .86, R * .9, L * .82), 0, k=R * .4, **F).el((0, H - R * .06, -L * .34), (R * .88, R * .96, L * .5), 0, k=R * .4, **B).el((0, H + R * .06, L * .6), (R * .5, R * .5, L * .45), 0, k=R * .4, **F)
    rs = np.linspace(o.get("nr", .62) * R, hr * .82, len(neck)); pts = [(0, H + R * .2, -L * .5)] + list(neck); m.path(pts, [R * .7] + list(rs), [0] + [1] * (len(neck) - 1) + [2], k=R * .3, **T); m.el((0, hd[1] + hr * .15, hd[2] - hr * .15), (hr * .92, hr * .95, hr * 1.12), 2, k=hr * .5, **T)
    bl, br, bc, hook = bill; m.horn([(0, hd[1] + hr * .12, hd[2] - hr * .95), (0, hd[1] + hr * .1, hd[2] - hr - bl * .6), (0, hd[1] - hook * bl, hd[2] - hr - bl)], [br, br * (.95 if o.get("spoon") else .72), br * (.6 if o.get("spoon") else .08)], 2, c=bc, tip=o.get("billtip", mix(bc, 0, .25)), n=7, seg=2, shine=.5, flat=.5 if o.get("spoon") else .9)
    for s in (-1, 1):
        a = 0 if s < 0 else 1; eye(m, (s * hr * .74, hd[1] + hr * .32, hd[2] - hr * .5), hr * .17, 2, o.get("eye", 0x140e0c))
        # the wing as it is carried, shut
        m.el((s * R * .74, H + R * .22, L * .06), (R * .26, R * .56, L * .74), 0, e=(-.1, -s * .1, 0), k=R * .12, **dict(F, c=wing)); [m.horn([(s * R * (.66 - .05 * i), H + R * (.36 - .17 * i), L * .3), (s * R * (.6 - .06 * i), H + R * (.32 - .13 * i), L * .8), (s * R * .32, H + R * (.3 - .1 * i), L * (1.24 - .06 * i))], [R * .15, R * .15, R * .02], 0, c=mix(wing, tip, .3 + .2 * i), tip=tip, n=5, seg=2, m="fur", flat=.35, shine=.08) for i in range(4)]
        A = 3 + a * 2; x0 = R * .66; y0 = H + R * .45; z0 = -L * .3; ch = o.get("chord", .5) * span; wing_feather(m, s, dict(F, c=wing, amp=0), [(x0, y0, z0), (x0 + span * .24, y0 + span * .03, z0 - span * .08), (x0 + span * .5, y0, z0 - span * .05)], (x0 + span * .82, y0, z0 + span * .02), (A, A, A + 1), wing, mix(wing, tip, .45), tip, size=ch, n=o.get("quills", (3, 4, 5)))
        k = 8 + a; z = hip; m.el((s * R * .42, H - R * .62, z), (R * .3, R * .42, R * .36), k, k=R * .2, **dict(F, c=o.get("thigh", belly))); lr = o.get("legr", R * .1); m.rc((s * R * .42, H - R * .7, z), J[k + 2], lr * 1.25, lr, k, k + 2, k=lr, c=leg, m="bare", shine=.25).rc(J[k + 2], (s * R * .42, .014, z), lr, lr * .85, k + 2, k=lr, c=leg, m="bare", shine=.25)
        f = o.get("foot", R * .6); [m.rc((s * R * .42, .013, z), (s * R * .42 + math.sin(q) * f, .007, z - math.cos(q) * f), lr * .85, lr * .45, k + 2, k=lr * .6, c=leg, m="bare", shine=.25) for q in (-.55, 0, .55, 3.14)]
        if o.get("web"): m.el((s * R * .42, .008, z - f * .5), (f * .42, .006, f * .5), k + 2, k=.004, c=leg, m="bare", shine=.3)
    tn, tl, tw, lift = tail
    for i in range(tn): q = (i - (tn - 1) / 2) / max(1, tn - 1) * 2; l = tl * (1 - o.get("round", .15) * q * q); a = q * o.get("fan", .3); y = H + R * .2 + .003 * (i % 2); m.horn([(q * R * .22, y, L * .72), (q * R * .3 + math.sin(a) * l * .5, y + lift * l * .5, L * .9 + math.cos(a) * l * .5), (q * R * .3 + math.sin(a) * l, y + lift * l, L * .9 + math.cos(a) * l)], [tw * .8, tw, tw * .12], 7, c=mix(back, tip, .4) if o.get("tailc") is None else o["tailc"], tip=o.get("tailt", tip), n=5, seg=2, flat=.2, m="fur", shine=.08)
    if o.get("more"): o["more"](m, J)
    return m.bake(name, over(under(belly, back, o.get("shade", .45)), *(tone or [])))
@animal
def pheasant():
    def more(m, J):
        x, y, z = J[2]
        for s in (-1, 1): m.el((s * .024, y + .012, z - .016), (.012, .022, .022), 2, k=.004, c=0xd82a24, m="bare", shine=.3); m.horn([(s * .012, y + .03, z + .012), (s * .02, y + .05, z + .03)], [.008, .001], 2, c=0x1f5a4a, n=4, seg=1)
    return bird("pheasant", .18, .092, .2, [(0, .27, -.13), (0, .335, -.155), (0, .375, -.17)], .034, (.034, .012, 0xd8c890, .35), (7, .5, .028, .22), .36, (0xb8662c, 0x8e3f22, 0xc89a5c, 0x5a3a24, 0x1c5a4a, 0x7a6a58), dict(more=more, round=.72, fan=.1, tailc=0xc89a5a, tailt=0x6a4224, lods=(2600, 780)), [(lambda v, N: step(.283, .29, v[:, 1]) * step(.312, .304, v[:, 1]) * step(-.09, -.1, v[:, 2]), 0xfffaf0, 1.0), (lambda v, N: ((worley(v * 38)[0] < .3) & (v[:, 1] < .28) & (v[:, 2] < .24) & (v[:, 1] > .11)) * 1.0, 0x3a1c18, .7)])
@animal
def partridge(): return bird("partridge", .135, .095, .14, [(0, .2, -.09), (0, .235, -.108)], .034, (.022, .011, 0x8a7a68, .3), (6, .075, .02, -.1), .25, (0x94785a, 0xb8aa94, 0x8a6a4a, 0x4a3828, 0xa89478, 0x9a7a60), dict(fan=.6, lods=(2000, 650)), [(lambda v, N: step(.2, .22, v[:, 1]) * step(-.108, -.12, v[:, 2]), 0xc86a34, .9), (lambda v, N: ((np.mod(v[:, 2] * 24, 1) < .3) & (v[:, 2] > -.06) & (np.abs(v[:, 0]) > .05)) * step(.09, .11, v[:, 1]), 0x5a3824, .6)])
@animal
def duck(): return bird("duck", .2, .098, .135, [(0, .2, -.15), (0, .255, -.175)], .042, (.062, .02, 0xe8b838, .22), (6, .09, .03, .15), .36, (0xa8a49c, 0xd8d4c8, 0x8a7a6a, 0x4a4038, 0x1c6a48, 0xe8903a), dict(spoon=1, web=1, foot=.05, legr=.011, hip=-.05, fan=.5, tailc=0xf0ece2, tailt=0xffffff, nr=.5), [(lambda v, N: step(.19, .196, v[:, 1]) * step(.216, .208, v[:, 1]) * step(-.1, -.12, v[:, 2]), 0xffffff, 1.0), (lambda v, N: step(-.1, -.14, v[:, 2]) * step(.196, .188, v[:, 1]), 0x6a3a26, .95), (lambda v, N: step(.05, .07, v[:, 2]) * step(.04, .07, np.abs(v[:, 0])) * step(.17, .16, v[:, 1]) * step(.125, .135, v[:, 1]) * step(.12, .1, v[:, 2]), 0x3a6ac0, .8)])
@animal
def goose(): return bird("goose", .29, .14, .27, [(0, .38, -.23), (0, .5, -.27), (0, .62, -.27), (0, .68, -.3)], .046, (.065, .023, 0x2a2626, .25), (7, .12, .04, .05), .62, (0x8a7a68, 0xd8ccb8, 0x7a6a5a, 0x3a322c, 0x201c1c, 0x2e2826), dict(web=1, foot=.075, legr=.015, hip=.0, fan=.5, nr=.42, lods=(2300, 720)), [(lambda v, N: step(.44, .4, v[:, 1]) * step(-.2, -.24, v[:, 2]), 0xb8a890, .9), (lambda v, N: step(.6, .625, v[:, 1]) * step(.69, .67, v[:, 1]) * step(.018, .026, np.abs(v[:, 0])) * step(-.262, -.28, v[:, 2]) * step(-.345, -.33, v[:, 2]), 0xffffff, 1.0)])
@animal
def crane():
    return bird("crane", .3, .145, .78, [(0, .9, -.25), (0, 1.05, -.33), (0, 1.22, -.31), (0, 1.36, -.34)], .044, (.15, .017, 0xb8a880, .05), (8, .22, .045, -.55), .85, (0xf2f0ec, 0xffffff, 0xf0eeea, 0x2a2830, 0xf4f2ee, 0x3a3634), dict(legr=.0145, foot=.1, hip=.12, fan=.35, nr=.36, tailc=0x3a3640, tailt=0x1c1a20, thigh=0xf4f2ee, lods=(2500, 750), chord=.44), [(lambda v, N: step(.98, 1.04, v[:, 1]) * step(1.31, 1.27, v[:, 1]) * step(-.36, -.3, v[:, 2] - .03), 0x2a2830, .92), (lambda v, N: step(1.385, 1.4, v[:, 1]), 0xd8342c, 1.0)])
@animal
def pigeon(): return bird("pigeon", .15, .075, .115, [(0, .18, -.1), (0, .22, -.115)], .031, (.026, .009, 0xe0a070, .3), (7, .12, .026, 0), .31, (0x8e9ab0, 0xb8a4ac, 0x9aa6ba, 0x3a3e4c, 0x7e8aa4, 0xc86a5a), dict(fan=.35, lods=(1700, 560)), [(lambda v, N: step(.02, .024, np.abs(v[:, 0])) * step(.165, .175, v[:, 1]) * step(.2, .19, v[:, 1]) * step(-.06, -.09, v[:, 2]), 0xf4f8f4, .8)])
@animal
def eagle():
    def more(m, J): tufts(m, 1, [(math.sin(a) * .06, .43 + .012 * (i % 3), -.2 + math.cos(a) * .05) for i, a in enumerate(np.linspace(0, 6.28, 13)[:-1])], .1, .024, 0xc89a50, 0x8a5c2c, d=(0, -.8, .5), seed=4, spread=.3)
    return bird("eagle", .3, .14, .3, [(0, .42, -.2), (0, .47, -.25)], .062, (.075, .03, 0xf0c040, .75), (8, .26, .05, 0), 1.02, (0x6a4a30, 0x5a3e2a, 0x5e4028, 0x2a1c14, 0xc8984c, 0xf0c040), dict(billtip=0x2a2420, foot=.1, legr=.022, fan=.55, eye=0xffc030, more=more, thigh=0x6a4a30, tailc=0xd8c8a8, tailt=0x2a1c14, lods=(2900, 850), quills=(4, 5, 7), chord=.52), None)

if __name__ == "__main__":
    mo, want = os.path.abspath(sys.argv[1]), sys.argv[2:]; dst = os.path.join(HERE, "../assets/models"); tmp = tempfile.mkdtemp(); keep = bool(want) and os.path.exists(dst + "/fauna.json"); out = []
    for k in want or FAUNA: t = time.time(); out.append(FAUNA[k]()); print(k, len(out[-1]["body"][0]), "raw", round(time.time() - t, 1), "s", flush=True)
    for x in ("json", "bin") if keep else (): shutil.copy(f"{dst}/fauna.{x}", f"{tmp}/beasts.{x}")
    K.pack(out, mo, tmp, keep); [shutil.copy(f"{tmp}/beasts.{x}", f"{dst}/fauna.{x}") for x in ("json", "bin")]
