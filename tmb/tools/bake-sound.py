#!/usr/bin/env python3
"""bake-sound.py: cut, clean, level and encode every recording in assets/sounds and assets/music that is new to tmb.

  python3 -I tools/bake-sound.py <sources> [only-a-name ...]

<sources> holds what was downloaded (assets/*/CREDITS.md says from where):
  ap/<item>.mp3               field recordings from archive.org, radio aporee maps, Public Domain Mark
  vs/<Instrument>/SampleData  VSCO 2 Community Edition, CC0, unzipped from its .xrni files
Two shelves come from this repository instead: ../longlight/assets/sounds and ../lastflame/assets/sounds.

A bed is made to loop by fading its last two seconds into its first two, at equal power; an mp3 decoder adds a little
silence at each end, so ambience.js loops inside the file and not from edge to edge. Notes are named by MIDI number, as
longlight's are. Needs ffmpeg and numpy. The downloads are only ever decoded, never run."""
import glob, os, re, subprocess, sys
import numpy as np
SR = 32000
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE); SRC = os.path.abspath(sys.argv[1]); ONLY = set(sys.argv[2:])
SND = os.path.join(ROOT, "assets/sounds"); MUS = os.path.join(ROOT, "assets/music"); os.makedirs(MUS, exist_ok=True)
AP = lambda i: f"{SRC}/ap/aporee_{i}.mp3"
LL = lambda n: f"{ROOT}/../longlight/assets/sounds/{n}.mp3"
LF = lambda n: f"{ROOT}/../lastflame/assets/sounds/{n}.mp3"

# name: (source, start, seconds kept, filters)
SPARSE = {"bed_wood", "bed_night_wood", "bed_marsh"}  # single birds in a quiet place: evening these out would only pump the hiss between them
BEDS = {
  "bed_wood": (AP("49854_56860"), 8, 26, "highpass=f=420,afftdn=nr=8"), "bed_night_wood": (AP("27821_32063"), 4, 24, "highpass=f=1300,afftdn=nr=12"),
  "bed_meadow": (AP("65244_75344"), 28, 24, "highpass=f=1500"), "bed_crickets": (AP("54442_62367"), 98, 24, "highpass=f=1700"),
  "bed_marsh": (AP("66869_77367"), 66, 26, "highpass=f=480"), "bed_frogs": (LF("frogs"), 0, 26, "highpass=f=260"), "bed_peepers": (AP("32068_36832"), 112, 20, "highpass=f=900"),
  "bed_leaves": (AP("36005_41292"), 104, 24, "highpass=f=240"), "bed_wind": (LL("wind_calm"), 2, 26, "highpass=f=70"), "bed_gale": (LL("wind_howl"), 4, 28, "highpass=f=60"), "bed_whistle": (LL("wind_whistle"), 8, 20, "highpass=f=180"),
  "bed_brook": (AP("73999_86560"), 98, 22, "highpass=f=160"), "bed_sea": (AP("60138_69074"), 60, 32, "highpass=f=110"), "bed_cave": (AP("71837_83898"), 122, 24, "highpass=f=70,lowpass=f=5200"),
  "bed_rain": (AP("43527_49569"), 128, 24, "highpass=f=260"), "bed_roof": (LF("rain"), 3, 24, "highpass=f=90"), "bed_storm": (LL("wind_strong"), 6, 26, "highpass=f=50"), "bed_drone": (LF("drone1"), 1, 17.5, "highpass=f=45"), "bed_fire": (LF("fire"), 0.3, 11, "highpass=f=90"),
}
CUTS = {
  "rooster1": (AP("55884_63857"), 17.2, 1.9, "highpass=f=380"), "rooster2": (AP("55884_63857"), 33.8, 2.0, "highpass=f=380"), "sheep1": (AP("28756_33123"), 18.5, 1.2, "highpass=f=280"), "sheep2": (AP("28756_33123"), 25.4, 1.3, "highpass=f=280"), "sheep3": (AP("28756_33123"), 41.9, 1.0, "highpass=f=280"),
  "owl1": (AP("52802_60322"), 67.3, 2.0, "highpass=f=560,afftdn=nr=10"), "owl2": (AP("52802_60322"), 78.1, 1.8, "highpass=f=560,afftdn=nr=10"), "crow1": (AP("60439_69423"), 28.0, 0.9, "highpass=f=620,afftdn=nr=10"), "crow2": (AP("60439_69423"), 35.2, 0.9, "highpass=f=620,afftdn=nr=10"), "crow3": (AP("60439_69423"), 22.9, 0.8, "highpass=f=620,afftdn=nr=10"),
  "wolves1": (AP("54063_61795"), 3.0, 8.4, "highpass=f=430,highpass=f=430,lowpass=f=1500,afftdn=nr=26:nf=-34"), "wolves2": (AP("54063_61795"), 22.2, 6.6, "highpass=f=430,highpass=f=430,lowpass=f=1500,afftdn=nr=26:nf=-34"), "wolves3": (AP("54063_61795"), 32.2, 7.2, "highpass=f=430,highpass=f=430,lowpass=f=1500,afftdn=nr=26:nf=-34"),
  "bell": (AP("45983_52251"), 72.1, 9.0, "highpass=f=230,afftdn=nr=10"), "pecker": (AP("15427_17969"), 122.4, 0.8, "highpass=f=520,afftdn=nr=10"), "bark1": (AP("14386_16740"), 13.6, 0.5, "highpass=f=330"), "bark2": (AP("14386_16740"), 3.4, 1.0, "highpass=f=330"),
  "creak1": (AP("64136_73985"), 142.6, 1.0, "highpass=f=180"), "creak2": (AP("64136_73985"), 147.2, 1.1, "highpass=f=180"), "creak3": (AP("64136_73985"), 159.3, 2.0, "highpass=f=180"),
  "howl": (LF("howl"), 0, 7.6, "highpass=f=220"), "heart": (LF("heart"), 0, 0.78, "anull"), "pant": (LF("pant"), 0, 6.4, "highpass=f=180"), "exhale": (LF("exhale"), 0, 2.2, "highpass=f=160,volume=-3dB"), "paper": (LL("paper"), 0, 0.77, "anull"), "leather": (LL("zip"), 0, 0.5, "lowpass=f=2600"), "flag": (LL("flag"), 3, 2.4, "highpass=f=80"),
  "thunder1": (LF("thunder1"), 0, 9, "anull"), "thunder2": (LF("thunder2"), 0, 9, "anull"), "drip1": (LF("drip1"), 0, 1, "anull"), "drip2": (LF("drip2"), 0, 1, "anull"), "drip3": (LF("drip3"), 0, 1, "anull"), "whisper1": (LF("whisper3"), 0, 3, "highpass=f=200,areverse"), "whisper2": (LF("whisper4"), 0, 3, "highpass=f=200,areverse"), "wail1": (LF("wail1"), 0, 5, "anull"), "wail2": (LF("wail3"), 0, 5, "anull"),
  "growl1": (LF("growl1"), 0, 1, "anull"), "growl2": (LF("growl3"), 0, 1, "anull"), "growl3": (LF("growl6"), 0, 1.9, "anull"),
  **{f"snow{i}": (LL(f"step{i}"), 0, 0.7, "anull") for i in (1, 2, 3, 4)}, "pebbles": (LL("pebbles"), 0, 0.5, "anull"),
}
# towns: nobody's real voice. Recordings of markets have people in them who never agreed to be here, talking plainly.
def babble(sec, voices, seed):  # a crowd with no words in it: buzzes given two wandering vowels each, and a syllable's rise and fall
    r = np.random.default_rng(seed); n = int(sec * SR); t = np.arange(n) / SR; out = np.zeros(n); fr = np.fft.rfftfreq(1024, 1 / SR); w = np.hanning(1024)
    for _ in range(voices):
        k = r.choice([1.0, 1.75]); f0 = r.uniform(95, 135) * k; g = np.interp(t, np.arange(0, sec + 0.4, 0.31), r.uniform(0.86, 1.16, len(np.arange(0, sec + 0.4, 0.31)))); buzz = 2 * (np.cumsum(f0 * g) / SR % 1) - 1 + 0.25 * r.standard_normal(n)
        y = np.zeros(n + 1024); F1, F2 = 450.0, 1300.0; amp = 0; left = 0; gap = False
        for i in range(0, n - 1024, 256):
            if left <= 0: gap = r.random() < (0.5 if gap else 0.16); left = r.uniform(0.25, 1.6) if gap else r.uniform(0.09, 0.26); a1, a2 = r.uniform(300, 760), r.uniform(850, 1900); aim = 0 if gap else r.uniform(0.35, 1)
            left -= 256 / SR; F1 += (a1 - F1) * 0.16; F2 += (a2 - F2) * 0.16; amp += (aim - amp) * 0.2
            y[i:i + 1024] += np.fft.irfft(np.fft.rfft(buzz[i:i + 1024] * w) * (np.exp(-((fr - F1) / 130) ** 2) + 0.4 * np.exp(-((fr - F2) / 190) ** 2)) * amp) * w
        out += y[:n] * r.uniform(0.3, 1)
    ir = r.standard_normal(int(0.7 * SR)) * np.exp(-np.arange(int(0.7 * SR)) / SR * 7); wet = np.fft.irfft(np.fft.rfft(out, n + len(ir)) * np.fft.rfft(ir, n + len(ir)))[:n]; return wet / np.abs(wet).max() + 0.25 * out / np.abs(out).max()
def town(sec, voices, pieces, seed):
    r = np.random.default_rng(seed); n = int(sec * SR); x = babble(sec, voices, seed) * 0.5
    for f, per, vol, lo in pieces:
        q = load(f, 0, 3, f"lowpass=f={lo}"); q /= np.abs(q).max()
        for _ in range(int(sec * per)): i = int(r.uniform(0, n - 1)); m = min(len(q), n - i); x[i:i + m] += q[:m] * vol * r.uniform(0.3, 1)
    return x
OLD = lambda n: f"{SND}/{n}.mp3"; ANV = sorted(glob.glob(f"{SRC}/vs/GM-StylePerc/SampleData/*(anvil*.flac"))
TOWN = {"bed_market": (28, 22, [(OLD("step1"), 2.4, 0.16, 3500), (OLD("step3"), 2.4, 0.16, 3500), (OLD("swood1"), 0.7, 0.2, 3000), (OLD("hwood1"), 0.3, 0.22, 2600), (OLD("hwood2"), 0.3, 0.2, 2600), (OLD("hglass1"), 0.14, 0.08, 5000), (OLD("grab"), 0.5, 0.2, 3000), (OLD("rooster1"), 0.04, 0.05, 2600), (OLD("sheep2"), 0.07, 0.06, 2400), (ANV[-1], 0.22, 0.07, 4200)], 5),
        "bed_crowd": (24, 12, [(OLD("step2"), 1.6, 0.14, 3000), (OLD("step4"), 1.6, 0.14, 3000), (OLD("swood3"), 0.4, 0.16, 2600), (OLD("hwood2"), 0.16, 0.14, 2400)], 9)}
      # footfalls: the loudest separate onsets in a stretch of walking
STEPS = {"leaf": (AP("29321_33742"), 49, 18, "highpass=f=130", 4)}

def load(p, ss, t, f):
    r = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(ss), "-t", str(t), "-i", p, "-ac", "1", "-af", f"{f},aresample={SR}", "-f", "f32le", "-"], capture_output=True)
    x = np.frombuffer(r.stdout, np.float32).copy()
    if len(x) < SR * 0.05: raise SystemExit("nothing in " + p + r.stderr.decode()[:200])
    return x
def save(x, out, kbps):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-c:a", "libmp3lame", "-b:a", f"{kbps}k", "-map_metadata", "-1", out], input=x.astype(np.float32).tobytes(), check=True)
def over(x, w):  # mean of x over a window, by running sum: np.convolve would take the afternoon
    c = np.concatenate([[0], np.cumsum(x, dtype=np.float64)]); i = np.arange(len(x)); a = np.clip(i - w // 2, 0, len(x)); b = np.clip(i + w - w // 2, 0, len(x)); return (c[b] - c[a]) / np.maximum(1, b - a)
db = lambda v: 10 ** (v / 20)
def level(x, rms, peak):  # to an even loudness over its loud half, with a soft ceiling
    w = SR // 10; e = np.sqrt(over(x * x, w) + 1e-12); x = x * db(rms) / max(1e-6, np.sqrt((e[e >= np.median(e)] ** 2).mean())); c = db(peak); return np.where(np.abs(x) > c * 0.7, np.sign(x) * (c * 0.7 + c * 0.3 * np.tanh((np.abs(x) - c * 0.7) / (c * 0.3))), x)
def fades(x, a, b):
    a = max(1, int(a * SR)); b = min(len(x) // 2, max(1, int(b * SR))); x[:a] *= np.linspace(0, 1, a); x[-b:] *= np.linspace(1, 0, b) ** 1.5; return x
def even(x):  # a bed must not lurch: divide out most of its slow swells, so that wind and crowds are moved by the game
    w = SR * 3; e = np.sqrt(over(x * x, w) + 1e-10); return x * (np.median(e) / e) ** 0.7
def loop(x):  # the last two seconds faded into the first two, and a quarter second of the turn again at each end
    k = 2 * SR; m = np.linspace(0, np.pi / 2, k); y = x[:-k].copy(); y[:k] = y[:k] * np.sin(m) + x[-k:] * np.cos(m); pad = SR // 4; return np.concatenate([y[-pad:], y, y[:pad]])
want = lambda n: not ONLY or n in ONLY
for n, (p, ss, t, f) in BEDS.items():
    if not want(n): continue
    x = load(p, ss, t, f); x = x if n in SPARSE else even(x); save(level(loop(x), -24, -3), f"{SND}/{n}.mp3", 48)
for n, (p, ss, t, f) in CUTS.items():
    if want(n): x = fades(load(p, ss, t, f), 0.004, min(0.5, t * 0.3)); save(level(x * db(-6) / np.abs(x).max(), -17, -2), f"{SND}/{n}.mp3", 56)
for n, (t, v, q, seed) in TOWN.items():
    if want(n): x = loop(even(town(t, v, q, seed))); save(level(x, -24, -6), OLD(n), 48)
for i, p in enumerate(ANV[-3:]):
    if want(f"anvil{i + 1}"): save(level(fades(load(p, 0, 0.9, "highpass=f=200"), 0.002, 0.4), -17, -4), OLD(f"anvil{i + 1}"), 56)
if want("forge"):  # a smith's phrase: one, two, and a tap to rest the arm
    x = np.zeros(int(3.2 * SR))
    for k, (at, vol) in enumerate([(0.02, 1), (0.62, 0.9), (1.0, 0.35), (1.62, 1), (2.22, 0.85)]): q = load(ANV[-1 - k % 3], 0, 0.9, "highpass=f=160") * vol; i = int(at * SR); m = min(len(q), len(x) - i); x[i:i + m] += q[:m]
    save(level(fades(x, 0.002, 0.6), -18, -4), OLD("forge"), 56)
for n, (p, ss, t, f, c) in STEPS.items():
    if not want(n): continue
    x = load(p, ss, t, f); w = SR // 50; e = np.sqrt(over(x * x, w)); got = []
    for i in np.argsort(-e):
        if all(abs(i - j) > SR * 0.45 for j in got) and SR * 0.2 < i < len(x) - SR * 0.5: got.append(i)
        if len(got) == c: break
    for k, i in enumerate(got): save(level(fades(x[i - int(0.07 * SR):i + int(0.3 * SR)].copy(), 0.01, 0.15), -19, -3), f"{SND}/{n}{k + 1}.mp3", 56)

# notes: instrument, folder, octave the library calls middle C, then name:seconds
PC = {"c": 0, "d": 2, "e": 4, "f": 5, "g": 7, "a": 9, "b": 11}
NOTES = [("harp", "Harp", 4, "mf", "f2 c3 g3 d4 a4 e5 b5".split(), 4.2), ("flute", "FluteSusVib", 3, "v1_1", "c3 e3 a3 c4 e4 a4".split(), 5), ("violins", "ViolinEnsSusVib-Quiet", 3, "v1", "g2 d3 f#3 a3 e4 b4".split(), 6.5), ("bass", "ContrabassSusVB-Quiet", 3, "v1_rr1", "c1 f#1 c#2".split(), 6), ("horn", "FHornSus", 3, "v2_1", "d2 a2 c3".split(), 5), ("oboe", "OboeSusVib", 3, "v1_main", "d3 f3 a#3 d4".split(), 4.5),
  ("spic", "CelloEnsSpic", 3, "v2_rr1", "c1 g1 d2 a2 e3".split(), 0.8), ("vspic", "ViolinEnsSpic", 3, "v2_rr1", "d3 a3 e4".split(), 0.6), ("pizz", "ViolinEnsPizz", 3, "v2_rr1", "a2 d3 a3 e4".split(), 1), ("bpizz", "ContrabassPizz", 3, "v3_rr1", "e0 a#0 e1".split(), 1.8), ("glock", "Glockenspiel", 3, "medium", "g4 c5 g5".split(), 3.2)]
def cut(p, t):  # from where it speaks, not from where the tape started
    x = load(p, 0, t + 2, "anull"); th = np.abs(x).max() * 0.03; i = int(np.argmax(np.abs(x) > th)); return x[max(0, i - SR // 200):][: int(t * SR)].copy()
for n, d, mid, mark, notes, t in NOTES:
    if not want(n): continue
    for q in notes:
        m = 60 + PC[q[0]] + ("#" in q) + 12 * (int(q[-1]) - mid); f = [p for p in glob.glob(f"{SRC}/vs/{d}/SampleData/*.flac") if re.search(rf"_{re.escape(q)}_{mark}|_{mark}_{re.escape(q)}\)", p)]
        if not f: raise SystemExit(f"no {n} {q}")
        x = cut(sorted(f)[0], t); save(level(fades(x, 0.003, t * 0.35), -19, -3), f"{MUS}/{n}_{m}.mp3", 56)
for i, m in ((128, 42), (137, 51), (146, 60), (155, 69), (164, 78)):
    if want("organ"): save(level(fades(cut(glob.glob(f"{SRC}/vs/OrganQuiet/SampleData/*_{i}_rr1*")[0], 6), 0.05, 1.6), -21, -4), f"{MUS}/organ_{m}.mp3", 56)
HITS = {"timp1": ("Timpani", "timpani1_hit_v3_rr1", 2.4), "timp2": ("Timpani", "timpani3_hit_v3_rr1", 2.2), "timproll": ("TimpaniRolls", "timpani2_roll_v3_rr1", 5), "bigdrum": ("GM-StylePerc", "bdrumnewhit_v4_rr1", 2.2), "hand1": ("GM-StylePerc", "tumba-hitn_v3_rr2", 0.8), "hand2": ("GM-StylePerc", "quinto-hitn_v3", 0.6), "log": ("GM-StylePerc", "logdrumlo", 0.7), "tamb": ("GM-StylePerc", "tamb1-hit", 0.7), "shake": ("GM-StylePerc", "tamb1-shake", 1.0), "manvil": ("GM-StylePerc", "anvil", 1.6), "gong": ("GM-StylePerc", "gonghit", 6), "swell": ("GM-StylePerc", "suscymb1-cresc-median", 5), "triangle": ("GM-StylePerc", "triangle6-hit", 2), "chimes": ("GM-StylePerc", "belltree", 3), "tubular": ("TubularBells", "tb_hit_c4", 7)}
for n, (d, k, t) in HITS.items():
    if not want(n): continue
    f = sorted(p for p in glob.glob(f"{SRC}/vs/{d}/SampleData/*.flac") if "(" + k in p)
    if not f: raise SystemExit("no " + k)
    x = cut(f[-1], t); save(level(fades(x * db(-5) / np.abs(x).max(), 0.002, t * 0.4), -18, -5.5), f"{MUS}/{n}.mp3", 56)
if not ONLY or ONLY & {"piano", "cello"}:
    for f in glob.glob(f"{ROOT}/../longlight/assets/music/*.mp3"):
        n = os.path.basename(f)[:-4]; k, m = n.split("_")
        if k == "cello" or int(m) in (49, 57, 65, 73, 81): t = 6 if k == "cello" else 4.5; save(level(fades(cut(f, t), 0.003, t * 0.35), -19, -3), f"{MUS}/{n}.mp3", 56)
