#!/usr/bin/env python3
"""score.py — what the trailer sounds like: python3 tools/trailer/score.py <folder the shots are in> <out.wav>

The music is the game's: the same single notes js/music.js plays (assets/music, CC0), and the same lullaby, TUNE, that runs under
every land of it. There it is dealt out live by where you are; here it is written down, at 120 to the minute, so that a bar is two
seconds and every cut falls on a beat (edit.json). Under it is each shot's own sound, as the game made it (trailer.mjs)."""
import json, os, subprocess, sys
import numpy as np
SR = 48000; HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, "..", ".."); SHOTS, OUT = sys.argv[1], sys.argv[2]
E = json.load(open(os.path.join(HERE, "edit.json"))); LEN = E["length"]; N = int((LEN + 4) * SR); rng = np.random.default_rng(5)
AT = {}; t = 0
for c in E["cut"]: AT[c[0]] = t; t += c[2]
cache = {}
def load(name, d="music"):
    k = d + "/" + name
    if k not in cache: raw = subprocess.run(["ffmpeg", "-v", "error", "-i", os.path.join(ROOT, "assets", d, name + ".mp3"), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"], capture_output=True, check=True).stdout; cache[k] = np.frombuffer(raw, "<f4").astype(np.float64)
    return cache[k]
# the notes there are, how loud, how long to speak, how long to let go, and where they sit: js/music.js's table
P = {"harp": ([41, 48, 55, 62, 69, 76, 83], .5, 0, .9, -.35), "flute": ([60, 64, 69, 72, 76, 81], .42, .05, .25, .15), "violins": ([55, 62, 66, 69, 76, 83], .3, .3, .8, -.25), "bass": ([36, 42, 49], .5, .12, .5, .1), "cello": ([43, 50, 53, 57, 60], .4, .15, .6, .3), "horn": ([50, 57, 60], .46, .05, .4, .2), "oboe": ([62, 65, 70, 74], .32, .05, .25, .05),
     "spic": ([36, 43, 50, 57, 64], .5, 0, .12, .25), "vspic": ([62, 69, 76], .34, 0, .1, -.3), "pizz": ([57, 62, 69, 76], .42, 0, .3, -.2), "bpizz": ([28, 34, 40], .6, 0, .4, .15), "glock": ([79, 84, 91], .24, 0, .8, .3), "organ": ([42, 51, 60, 69, 78], .3, .25, .8, 0), "piano": ([49, 57, 65, 73, 81], .5, 0, .9, 0)}
DRY, WET = np.zeros((N, 2)), np.zeros((N, 2)) # what is heard, and how much of it goes to the hall
def lay(x, at, g, pan=0, wet=.35):
    i = int(at * SR)
    if i < 0: x = x[-i:]; i = 0
    x = x[:max(0, N - i)]; a = (pan + 1) * np.pi / 4; s = np.stack([x * np.cos(a), x * np.sin(a)], 1) * g * 1.3; DRY[i:i + len(x)] += s; WET[i:i + len(x)] += s * wet
def speed(x, r): n = int(len(x) / r); return np.interp(np.arange(n) * r, np.arange(len(x)), x)
def note(who, m, at, dur, v=1.0, wet=.4):
    l, g, a, rel, pan = P[who]
    while m < l[0] - 7: m += 12
    while m > l[-1] + 8: m -= 12
    n = min(l, key=lambda q: abs(q - m)); x = speed(load(f"{who}_{n}"), 2 ** ((m - n) / 12)); L = min(len(x), int((dur + rel) * SR)); x = x[:L].copy(); A = max(1, int(min(a, dur * .4) * SR)); R = min(L, int(rel * SR)); x[:A] *= np.linspace(0, 1, A) if a else 1; x[L - R:] *= np.linspace(1, 0, R) ** 1.5
    lay(x, at + rng.uniform(-.006, .006), g * v * rng.uniform(.94, 1.06), pan, wet)
def hit(name, at, v=1.0, r=1.0, pan=0, wet=.35, d="music"): lay(speed(load(name, d), r), at, v, pan, wet)
def into(name, at, v=1.0, r=1.0, d="music", cut=None):
    """Played so that it ends, or comes to its height, at a moment."""
    x = speed(load(name, d), r); e = np.convolve(np.abs(x), np.ones(2400) / 2400, "same"); k = int(np.argmax(e)); x = x[:k + int(.05 * SR)].copy(); f = int(.05 * SR); x[-f:] *= np.linspace(1, 0, f); lay(x, at - k / SR, v, 0, .3)

# ---------------- what is written ----------------
B = .5; DM, C, BB, F, A, GM = (50, 53, 57), (48, 52, 55), (46, 50, 53), (53, 57, 60), (45, 49, 52), (43, 46, 50)
ROAD = [DM, C, BB, F, DM, C, BB, A]                                         # a bar each
TUNE = [(69, 1.5), (65, .5), (69, 1), (70, 1.5), (69, .5), (64, 3)]          # the lullaby, in D minor: "4:1.5 2:.5 4:1 5:1.5 4:.5 1:3"
HIGH = [(74, 1.5), (69, .5), (74, 1), (76, 1.5), (74, .5), (69, 3)]          # and as it goes on
LAST = [(74, 1.5), (69, .5), (74, 1), (77, 1.5), (76, .5), (73, 3)]
def tune(notes, at, who, v, up=0, beat=B, leg=.98):
    for m, b in notes: note(who, m + up, at, b * beat * leg, v); at += b * beat
def pad(ch, at, dur, v, who="violins", up=12):
    for m in ch: note(who, m + up, at, dur, v)
def arp(ch, at, v, who="harp", up=12, step=.25, n=8):
    p = [ch[0], ch[1], ch[2], ch[0] + 12, ch[1] + 12, ch[0] + 12, ch[2], ch[1]]
    for i in range(n): note(who, p[i % 8] + up, at + i * step, .8, v * (1 if i % 4 == 0 else .72))
def drive(ch, at, v, fine=2, top=True):
    """The bows bouncing: eight or sixteen to the bar, leaning on three, three and two."""
    n = 4 * fine
    for i in range(n):
        k = i * 8 // n; lean = i % (n // 8) == 0 and k in (0, 3, 6); note("spic", ch[0] - 12 + (0 if lean else (7 if i % 2 else 0)), at + i * 2 / n, .2, v * (1 if lean else .55), .25)
        if top: note("vspic", ch[[0, 2, 1, 2][i % 4]] + 24, at + i * 2 / n, .15, v * (.8 if lean else .4), .3)
def beat(at, v, how="war"):
    if how == "war": hit("bigdrum", at, .9 * v); hit("timp1", at, .45 * v); hit("hand1", at + .75, .4 * v, pan=-.3); hit("bigdrum", at + .75, .4 * v); hit("hand2", at + 1, .45 * v, pan=.3); hit("bigdrum", at + 1.5, .65 * v); hit("hand1", at + 1.25, .25 * v, pan=-.3); hit("hand2", at + 1.75, .4 * v, pan=.3); [hit("shake", at + i * .25, .1 * v, pan=.4) for i in range(8)]
    elif how == "walk": hit("bigdrum", at, .6 * v); hit("hand1", at + 1, .4 * v, pan=-.2); [hit("tamb", at + i * .5, .16 * v, pan=.35) for i in range(1, 4)]
    elif how == "dance": hit("hand1", at, .5 * v, pan=-.2); hit("hand2", at + .75, .32 * v, pan=.2); hit("hand1", at + 1, .4 * v, pan=-.2); hit("hand2", at + 1.75, .3 * v, pan=.2); [hit("tamb", at + i * .5, .2 * v, pan=.35) for i in range(1, 4)]
def low(ch, at, dur, v): note("bass", ch[0] - 12, at, dur, v); note("cello", ch[0], at, dur, v * .7)
def crash(at, v, big=False): hit("bigdrum", at, 1.1 * v); hit("timp2", at, .8 * v); hit("gong", at, (.55 if big else .3) * v, .9 if big else 1.1); hit("explode", at, (.6 if big else .28) * v, .7, d="sounds")

# one: a sentence. A note for each thing that is drawn
for m in (26, 38): note("bass", m + 12, .2, 5.4, .55); note("cello", 50, 2.0, 3.8, .3)
for s, m in ((.3, 62), (2.0, 65), (3.4, 69), (3.75, 72), (4.1, 74), (4.45, 76), (4.8, 81)): note("harp", m, s, 1.8, .9, .6); note("glock", m + 12, s + .02, 1.6, .5, .7)
for i in range(6): note("piano", (50, 57, 62, 57, 65, 64)[i], .3 + i * .9, 1.4, .35, .6)
into("swell", 6.0, .5); crash(6.0, .45); hit("timp2", 7.35, .7); hit("swbig2", 7.3, .5, .7, d="sounds"); pad(DM, 6.0, 2.4, .7); note("bass", 38, 6, 2.3, .7); arp(DM, 6, .6, step=.125, n=16)
crash(8.5, .8); pad(BB, 8.5, 1.9, .9); low(BB, 8.5, 1.9, .8); pad(A, 10.5, 1.45, 1.0); low(A, 10.5, 1.45, .8); tune([(74, 1), (76, 1), (77, 1), (76, 4)], 8.5, "horn", .7, -12); [hit("timp1", 10.5 + i * .125, .2 + i * .035) for i in range(12)]; into("timproll", 11.95, .6); into("swell", 12.0, .6)
# two: the country, and the tune with everybody
b0 = 12.0
for i in range(11):
    at, ch = b0 + i * 2, ROAD[i % 8]; late = i >= 3; pad(ch, at, 2, .85 if i < 10 else .5); low(ch, at, 2, .8); arp(ch, at, .62)
    if late and i < 10: beat(at, .6 + .03 * i, "walk")
    if i in (0, 4, 8): v = .95; tune(TUNE, at, "horn", v, -12); tune(TUNE, at, "violins", v * .9, 12 if i else 0)
    if i in (2, 6): tune(HIGH if i == 2 else LAST, at, "horn", .9, -12); tune(HIGH if i == 2 else LAST, at, "violins", .95, 0); tune(HIGH if i == 2 else LAST, at, "flute", .5, 0)
crash(12, .8, True)
for k in ("corrin", "merrow", "vantry", "dunmark", "solenne", "mirehold", "caernod"): hit("timp2", AT[k], .5); hit("glock_84", AT[k], .16); hit("triangle", AT[k], .16); hit("swbig1", AT[k] - .08, .3, .7, d="sounds")
hit("chimes", AT["caernod"], .22); pad((57, 62, 65), 32, 1.4, .8, up=12); into("timproll", 33.45, .5); into("swell", 33.5, .45) # and half a second of nothing
# three: what you do in it
b1 = 34.0
def full(at, i, v, war=True, fine=2, lead=None):
    ch = ROAD[i % 8]; drive(ch, at, v, fine); low(ch, at, 1.95, .75 * v); beat(at, v, "war" if war else "walk")
    if lead: tune(lead[0], at, lead[1], lead[2], lead[3])
crash(34, .9)
full(34, 0, .85, lead=(TUNE, "violins", .95, 12)); full(36, 1, .85); full(38, 2, .9, lead=(HIGH, "violins", 1.0, 12)); full(40, 3, .9); full(42, 4, .8); tune(HIGH, 38, "horn", .8, -12); tune(TUNE[:4], 42, "horn", .8, -12); pad(DM, 38, 3.8, .5)
# the book is opened, and it is quiet enough to hear the pen
for i in range(12): note("pizz", (62, 65, 69, 65, 62, 64, 67, 64, 58, 62, 65, 69)[i], 43.5 + i * .25, .3, .7)
for i, m in enumerate((69, 74, 77)): note("glock", m + 12, 43.6 + i, 1.5, .7, .6); note("harp", m, 43.6 + i, 1.5, .8, .6)
note("bass", 38, 43.5, 2.8, .5); into("swell", 46.5, .55); [hit("hand1", 45.5 + i * .125, .12 + i * .05) for i in range(8)]
crash(46.5, .9)
for i in range(6): at = 46.5 + i * 2; ch = [DM, BB, F, C, DM, BB][i]; drive(ch, at, .9 + .02 * i, 2 if i < 3 else 4); low(ch, at, 1.95, .8); beat(at, .95); pad(ch, at, 1.95, .6 + .05 * i)
tune(TUNE, 46.5, "horn", 1.0, -12); tune(HIGH, 50.5, "horn", 1.0, -12); tune(HIGH, 50.5, "violins", .9, 12); tune(LAST[:4] + [(76, 2)], 54.5, "horn", 1.0, -12); tune(LAST[:4] + [(76, 2)], 54.5, "violins", 1.0, 12)
for k in ("frost", "lava", "thunder", "wall", "meteor", "hole"): hit("bigdrum", AT[k], .9); hit("timp2", AT[k], .5); hit("manvil", AT[k], .2)
into("timproll", 58.9, .4); hit("timp1", 58.5, .6); hit("timp2", 58.75, .6)
# and it need not all be fighting: the same tune in the sun
for i, m in enumerate((65, 69, 72, 77, 65, 69, 72, 77)): hit("hand1", 59 + i * .5, .5, pan=-.2); note("pizz", m, 59 + i * .5, .3, .95); note("pizz", m - 5, 59.25 + i * .5, .2, .5); note("glock", m + 12, 59 + i * .5, .8, .5); note("bpizz", (29, 34, 36, 29)[i // 2], 59 + i * .5, .4, .6)
SUN = [(72, 1.5), (69, .5), (72, 1), (74, 1.5), (72, .5), (67, 3)]
for i in range(4): at = 63 + i * 2 if i < 3 else 69; ch = [F, C, BB, C][i]; n = 8 if i < 3 else 4; [note("pizz", ch[[0, 2, 1, 2][k % 4]] + 12, at + k * .25, .25, .8) for k in range(n)]; note("bpizz", ch[0] - 12, at, .5, .8); (beat(at, .8, "dance") if i < 3 else [hit("hand1", at + k * .125, .2 + k * .06) for k in range(8)]); pad(ch, at, 1.9 if i < 3 else .9, .4)
tune(SUN, 63, "flute", 1.1); tune([(77, 1.5), (72, .5), (77, 1), (79, 1.5), (77, .5), (76, 1)], 67, "flute", 1.1); tune([(77, 1.5), (72, .5), (77, 1), (79, 1.5), (77, .5), (76, 1)], 67, "oboe", .7, -12); into("swell", 70, .6)
crash(70, 1.0)
for i in range(9): at = 70 + i * 2; ch = ROAD[i % 8]; drive(ch, at, 1.0, 4 if i > 2 else 2); low(ch, at, 1.95, .9); beat(at, 1.05); pad(ch, at, 1.95, .7); (note("organ", ch[0] - 12, at, 1.95, .8) if i > 4 else None); (hit("bigdrum", at + .5, .5) if i > 4 else None)
tune(TUNE, 70, "horn", 1.1, -12); tune(HIGH, 74, "horn", 1.1, -12); tune(HIGH, 74, "violins", 1.0, 12); tune(TUNE, 78, "violins", 1.0, 12); tune(TUNE, 78, "horn", 1.1, -12); tune(LAST, 82, "horn", 1.15, -12); tune(LAST, 82, "violins", 1.1, 12)
for i in range(6): hit("bigdrum", 79.5 + i * .5, 1.0); hit("timp1", 79.5 + i * .5, .6); note("horn", (50, 53, 57, 58, 57, 62)[i], 79.5 + i * .5, .35, .8)
into("timproll", 87.9, .8); [hit("timp2", 87 + i * .125, .4 + i * .06) for i in range(8)]
# four: what comes. One stroke, and nearly nothing
hit("tubular", 88, .7, .5, wet=.9); hit("gong", 88, .4, .6, wet=.8); hit("bigdrum", 88, 1.1, .8)
note("bass", 38, 88, 6.4, .55); note("cello", 45, 88.5, 5.5, .3); note("bass", 37, 91.5, 3, .45)
for m, s in ((69, 88.8), (65, 89.55), (69, 89.8), (70, 90.3), (69, 91.2), (64, 91.5)): note("piano", m, s, 2.4, .75, .9)
for i in range(6): hit("bigdrum", 91.5 + i * .5, .35 + .05 * (i % 2 == 0), .7); 
hit("tubular", 91.5, .5, .5, wet=.9); pad((50, 51, 57), 92.5, 2.0, .5, up=12); into("timproll", 94.45, .6)
crash(94.5, 1.0, True); note("organ", 38, 94.5, 3.4, 1.0); note("horn", 50, 94.5, 1.6, 1.0); note("horn", 51, 96.2, 1.7, 1.0); pad((50, 57, 63), 94.5, 1.7, .8, up=0); pad((51, 58, 63), 96.2, 1.7, .8, up=0); note("bass", 38, 94.5, 1.7, .9); note("bass", 39, 96.2, 1.7, .9)
for i in range(7): hit("bigdrum", 94.5 + i * .5, .9); hit("timp1", 94.75 + i * .5, .4)
SIX = 98 + 1.72; note("bass", 45, 98, 1.6, .7); pad(A, 98, 1.6, .8); into("swell", SIX, .8); [hit("timp1", 98 + i * .108, .1 + i * .035) for i in range(16)]
crash(SIX, 1.35, True); hit("tubular", SIX, .7, .75, wet=.9); note("organ", 38, SIX, 2.2, 1.0); note("organ", 50, SIX, 2.2, .8); pad(DM, SIX, 2.2, 1.0); note("bass", 38, SIX, 2.2, 1.0); arp(DM, SIX + .4, .8, step=.125, n=14)
# a page on the sky: a note higher for each ring, and the bows under it
END = AT["swords"] + 3.47 # when the last of them lands: seen in the shot, not chosen
for i in range(4): at = 102 + i * 2; ch = [DM, BB, GM, A][i]; drive(ch, at, .55 + .15 * i, 4); low(ch, at, 1.95, .7 + .08 * i); pad(ch, at, 1.95, .65 + .12 * i); note("organ", ch[0] - 12, at, 1.95, .6 + .15 * i)
for i in range(18): hit("bigdrum", 102 + i * .5, .35 + i * .045)
for i in range(11): note("spic", 45 + (7 if i % 2 else 0), 110 + i * .125, .15, 1.15, .25); note("vspic", (69, 73, 76, 81)[i % 4], 110 + i * .125, .12, .9 + i * .03, .3) # and held there, a bar longer than anybody expects
pad(A, 110, 1.35, 1.15); low(A, 110, 1.35, 1.0); note("organ", 45, 110, 1.35, 1.1); note("horn", 57, 110, 1.35, 1.1)
for s, m in ((102, 69), (102.7, 74), (103.3, 77), (103.95, 81), (104.55, 84), (105.05, 86)): note("glock", m, s, 2, 1.0, .7); note("harp", m - 12, s, 2, 1.0, .6); hit("chimes", s, .12)
tune(TUNE, 104, "horn", 1.0, -12); tune(LAST, 106, "horn", 1.1, -12); tune(LAST, 106, "violins", 1.0, 12); into("timproll", END - .06, .9); into("swell", END, .9); [hit("timp2", END - 1 + i * .0625, .2 + i * .03) for i in range(10)]
crash(END, 1.7, True); hit("gong", END, .9, .6, wet=.9); note("bass", 38, END, 2.0, 1.0); note("organ", 38, END, 1.8, 1.0)
# five: the name
L = E["logo"]; D = (50, 54, 57)
hit("tubular", L + .6, .5, 1.12, wet=.9); crash(L + .6, .55); pad(D, L + .6, 4.4, .95); pad(D, L + .6, 4.4, .6, "cello", 0); note("bass", 38, L + .6, 4.4, .9); note("horn", 50, L + .6, 4.2, .7); arp(D, L + .6, .8, step=.125, n=24)
for m, s in ((69, 1.6), (66, 2.35), (69, 2.6), (71, 3.1), (69, 3.85), (64, 4.1), (66, 5.4)): note("glock", m + 12, L + s, 2.4, .9, .8); note("harp", m, L + s, 2.4, .9, .7); note("flute", m, L + s, .9 if s < 4 else 1.4, .5)
pad((52, 57, 61), L + 4.6, 1.2, .5); pad(D, L + 5.4, 3.0, .7); note("bass", 38, L + 5.4, 3.0, .7); note("harp", 38 + 12, L + 5.4, 3, .8); hit("bell", L + 6.6, .22, .9, wet=.8, d="sounds")

# ---------------- the hall ----------------
def hall(x, sec, k, seed):
    r = np.random.default_rng(seed); n = int(SR * sec); ir = r.standard_normal((n, 2)) * (np.linspace(1, 0, n)[:, None] ** k); ir[:int(.012 * SR)] *= .2; f = 1 << int(np.ceil(np.log2(len(x) + n)))
    q = np.fft.rfftfreq(f, 1 / SR); tone = 1 / (1 + (q / 5200) ** 2) * (q / (q + 140)); y = np.stack([np.fft.irfft(np.fft.rfft(x[:, c], f) * np.fft.rfft(ir[:, c], f) * tone, f)[:len(x)] for c in (0, 1)], 1); return y / np.sqrt(n) * 3.2
music = DRY + hall(WET, 3.0, 2.6, 3) * .55
# ---------------- and what was going on ----------------
own = np.zeros((N, 2)); t = 0
for id_, a, d, g, *_ in E["cut"]:
    f = os.path.join(SHOTS, id_, "sound.s16")
    if g and os.path.exists(f):
        x = np.frombuffer(open(f, "rb").read(), "<i2").reshape(-1, 2) / 32768; i = int(a * SR); tail = .45; x = x[i:i + int((d + tail) * SR)].copy(); e = min(len(x), int(.02 * SR)); x[:e] *= np.linspace(0, 1, e)[:, None]; k = int(d * SR); r = len(x) - k
        if r > 0: x[k:] *= np.linspace(1, 0, r)[:, None] ** 1.6
        j = int(t * SR); x = x[:N - j]; own[j:j + len(x)] += x * g
    elif g: print("no sound for", id_)
    t += d
def loud(x, w): e = np.convolve((x ** 2).sum(1), np.ones(w) / w, "same"); return np.sqrt(np.maximum(e, 0))
print("music %.3f, its own %.3f" % (np.sqrt((music[:int(LEN * SR)] ** 2).mean()), np.sqrt((own[:int(LEN * SR)] ** 2).mean())))
music *= .16 / np.sqrt((music[:int(LEN * SR)] ** 2).mean()); lvl = loud(own, 4800); own *= float(os.environ.get("OWN", "1.5"))
music *= (1 / (1 + 2.2 * np.clip(lvl * 1.5 - .03, 0, .5)))[:, None]                                                                                # the music gives a little to a blow
T = np.arange(N) / SR; music *= np.interp(T, [0, 88.3, 89.2, 93.2, 94.4, LEN], [1, 1, .5, .5, 1, 1])[:, None]                                       # quiet, so that what comes after it is not
mix = music + own; n = int(LEN * SR); mix = mix[:n]; f = int(1.6 * SR); mix[-f:] *= np.linspace(1, 0, f)[:, None] ** 1.3
e = np.maximum(np.abs(mix).max(1), 1e-6); w = 960; pk = np.array([e[i:i + w].max() for i in range(0, n, w)]); pk = np.maximum.reduce([pk, np.roll(pk, 1), np.roll(pk, -1)]); g = np.minimum(1, .8 / pk); s = np.interp(np.arange(n), np.arange(len(g)) * w + w / 2, np.convolve(np.pad(g, 4, mode="edge"), np.ones(9) / 9, "valid")); mix = np.tanh(mix * s[:, None] * 1.12) * .95
import wave
with wave.open(OUT, "wb") as o: o.setnchannels(2); o.setsampwidth(2); o.setframerate(SR); o.writeframes((np.clip(mix, -1, 1) * 32767).astype("<i2").tobytes())
print("%.1f s, peak %.2f" % (n / SR, np.abs(mix).max()))
