#!/usr/bin/env python3
"""bake-foley.py: feet, cloth, steel, throats, animals and magic, laid together from CC0 recordings.

  python3 -I tools/bake-foley.py <sources> [only-a-name ...]

bake-sound.py makes the beds and the music; this makes everything a body or a spell does. <sources> holds the packs listed
in assets/sounds/CREDITS.md, each unzipped into a folder of its own called d_<archive>, and single files beside them.
A sound here is seldom one recording. A blade through the air is a swish for its weight and hiss for its edge; a foot in
grass is a heel and the stems it bends. Each layer is (file, from, seconds, decibels, {at, rate, f, rev}): at is when it
comes in, rate its pitch and speed, f an ffmpeg filter, rev plays it backwards, which is what a gathering sounds like.
Needs ffmpeg (or $FFMPEG) and numpy. The downloads are only ever decoded, never run."""
import glob, os, subprocess, sys
import numpy as np
from concurrent.futures import ThreadPoolExecutor
SR = 32000; FF = os.environ.get("FFMPEG", "ffmpeg"); HERE = os.path.dirname(os.path.abspath(__file__)); SRC = os.path.abspath(sys.argv[1]); ONLY = set(sys.argv[2:]); SND = os.path.join(os.path.dirname(HERE), "assets/sounds")
FALL = os.path.join(os.path.dirname(HERE), "../idle_falling/assets/sounds")
def find(k):
    if k.startswith("="): return f"{SND}/{k[1:]}.mp3"
    if k.startswith("+"): return f"{FALL}/{k[1:]}.mp3"
    f = [p for p in sorted(glob.glob(f"{SRC}/{k}", recursive=True)) if "__MACOSX" not in p]
    if not f: raise SystemExit("no " + k)
    return f[0]
RPG, WAT, SF2, KEN, ART = "d_80-CC0-RPG-SFX_0/", "d_water-splash-slime-sfx/", "d_sfx_100_v2/sfx100v2_", "d_RPGsounds_Kenney/OGG/", "d_rpg_sound_pack/RPG Sound Pack/"
FAN, SWI, NIN, ARM, VF, VM = "d_Fantozzi-footsteps/**/flac/Fantozzi-", "d_swishes/swishes/swish-", "d_sword_-_starninjas_1/*/sword.", "d_footsteps/footsteps/step_", "d_voiceF/*/", "d_voiceM/slightscream-"
SIX = ["L1", "R1", "L2", "R2", "L3", "R3"]
L = lambda k, ss=0, t=9, vol=0, **o: (k, ss, t, vol, o)

S = {}  # name: (layers, loudness, peak, fade out)
def put(n, *layers, rms=-19, peak=-3, out=0.08, fin=0.003): S[n] = (layers, rms, peak, out, fin)
# feet
for i, k in enumerate(SIX):
    put(f"grass{i + 1}", L(f"{FAN}Sand{k}.flac", 0, 0.34, 0, rate=0.86, f="highpass=f=140,lowpass=f=4200"), L(f"=leaf{i % 4 + 1}", 0.04, 0.24, -9, rate=1.12, f="highpass=f=900,lowpass=f=7000"), L(f"{KEN}footstep0{[5, 6, 9][i % 3]}.ogg", 0, 0.2, -10, f="lowpass=f=420"), rms=-21, out=0.12)
    put(f"stone{i + 1}", L(f"{FAN}Stone{k}.flac", 0, 0.32, 0, f="highpass=f=70"), L(f"{KEN}footstep0{[0, 1, 2, 3, 7, 8][i]}.ogg", 0, 0.24, -6), rms=-20, out=0.1)
for i, (a, b) in enumerate([("01", 5), ("02", 9), ("01", 6), ("02", 4)]): put(f"dirt{i + 1}", L(f"{SF2}footstep_{a}.ogg", 0.05, 0.3, -2, rate=[1, 1, 0.88, 0.9][i], f="lowpass=f=5200"), L(f"{KEN}footstep0{b}.ogg", 0, 0.28, 0, at=0.04), rms=-20)
for i in range(3): put(f"puddle{i + 1}", L(f"{SF2}footstep_wet_0{i + 1}.ogg", 0, 0.4, 0), L(f"{WAT}splash_{['09', '10', '09'][i]}.ogg", 0, 0.3, -9, at=0.05), rms=-20)
for i in range(2): put(f"board{i + 1}", L(f"{SF2}footstep_wood_0{i + 3}.ogg", 0, 0.36, 0), rms=-19)
put("sand1", rms=-22); put("sand2", rms=-22); put("sand3", rms=-22); put("sand4", rms=-22)  # cut out of a walk, below
# what is worn
for i, k in enumerate(["step_metal", "step_metal (2)", "step_metal (3)", "step_metal (4)"]): put(f"plate{i + 1}", L(f"d_footsteps/footsteps/{k}.ogg", 0, 0.26, 0, f="highpass=f=420"), L(f"{ART}inventory/metal-small{i % 3 + 1}.wav", 0, 0.3, -12, rate=0.8, at=0.02), rms=-23)
put("mail1", L(f"{ART}inventory/chainmail1.wav", 0, 0.5, 0, f="highpass=f=500"), rms=-23); put("mail2", L(f"{ART}inventory/chainmail2.wav", 0, 0.5, 0, f="highpass=f=500"), rms=-23)
for i in range(4): put(f"cloth{i + 1}", L(f"{KEN}cloth{i + 1}.ogg", 0, 0.6, 0, f="highpass=f=150"), rms=-22)
put("cloak1", L(f"{ART}inventory/cloth-heavy.wav", 0, 0.45, 0, f="highpass=f=120"), L(f"{KEN}cloth1.ogg", 0.1, 0.5, -5, at=0.08, f="highpass=f=150"), rms=-21); put("cloak2", L(f"{ART}inventory/cloth.wav", 0, 0.45, 0, rate=0.85), rms=-21)
# through the air: weight, edge, and for the big ones a second breath
for i, (s, h) in enumerate([(10, "03"), (11, "03"), (12, "03")]): put(f"swlight{i + 1}", L(f"{SWI}{s}.wav", 0, 0.2, 0, rate=0.95), L(f"{SF2}air_{h}.ogg", 0, 0.16, -13, rate=1.25, f="lowpass=f=9000"), rms=-18, out=0.04)
for i, (s, n) in enumerate([(1, 3), (4, 4), (5, 10), (9, 1)]): put(f"swmid{i + 1}", L(f"{SWI}{s}.wav", 0, 0.3, 0, rate=0.85), L(f"{ART}battle/swing{['', 2, 3, ''][i]}.wav", 0, 0.3, -4), L(f"{SF2}air_03.ogg", 0, 0.24, -13, at=0.02, rate=[0.9, 1, 1.1, 0.8][i], f="highpass=f=900,lowpass=f=6500"), rms=-18, out=0.06)
for i, (s, t) in enumerate([(3, 7), (7, 8), (8, 3)]): put(f"swbig{i + 1}", L(f"{SWI}{s}.wav", 0, 0.4, 0, rate=0.55), L(f"{ART}battle/swing.wav", 0, 0.4, -2, rate=0.55, at=0.03), L(f"{SF2}air_02.ogg", 0, 0.5, -16, rate=0.8, f="highpass=f=300,lowpass=f=2600"), rms=-17, out=0.12)
for i, k in enumerate([3, 4, 6]): put(f"swring{i + 1}", L(f"{NIN}{k}.ogg", 0, 0.7, 0, f="highpass=f=1500"), rms=-23, peak=-6, out=0.2)
for i in range(3): put(f"unsheath{i + 1}", L(f"{ART}battle/sword-unsheathe{['', 2, 3][i]}.wav", 0, 0.55, 0), rms=-20, peak=-5)
put("sheath1", L(f"{ART}battle/sword-unsheathe5.wav", 0, 0.42, 0, rev=1, f="lowpass=f=7000"), L(f"{KEN}metalLatch.ogg", 0, 0.3, -8, at=0.36), rms=-21)
# throats. Three women lent theirs, and one man fifteen of his
for i in range(3):
    for k, n in (("attack", "effort"), ("jump", "hup"), ("damaged", "ow")): put(f"f_{n}{i + 1}", L(f"{VF}@{k}{i + 1}.wav", 0, 0.5, 0), rms=-19, peak=-4, out=0.05)
for n, ks in (("effort", ("02", "07", "12")), ("hup", ("08", "11", "01")), ("ow", ("04", "09", "13"))):
    for i, k in enumerate(ks): put(f"m_{n}{i + 1}", L(f"{VM}{k}.flac", 0.06, 0.5, 0, rate=0.9), rms=-19, peak=-4, out=0.08)
# company
put("mew1", L("cat_softmew.wav", 0.5, 0.9, 0, f="highpass=f=250"), rms=-20); put("mew2", L("cat_mewpurr.wav", 0, 0.7, 0, f="highpass=f=250"), rms=-20); put("purr", L("cat_purractive_loop.wav", 0.2, 5.6, 0, f="bass=g=-14:f=90,highpass=f=45"), rms=-20, out=0.9, fin=0.4)
put("whine1", L("d_dog/**/Sad Dog.wav", 0, 1.6, 0, f="highpass=f=260"), rms=-22, out=0.3); put("woof1", L("d_dog/**/Dog Bark 1.wav", 0, 0.3, 0), rms=-20); put("woof2", L("d_dog/**/Dog Bark 3.wav", 0, 0.32, 0), rms=-20)
put("coin1", L(f"{ART}inventory/coin.wav", 0, 0.6, 0), rms=-22, peak=-6); put("coin2", L(f"{ART}inventory/coin2.wav", 0, 0.9, 0), rms=-22, peak=-6); put("gulp", L(f"{ART}inventory/bottle.wav", 0, 0.5, -3), L(f"{WAT}bubble_02.ogg", 0, 0.4, 0, at=0.22), L(f"{WAT}bubble_02.ogg", 0, 0.4, -2, at=0.5, rate=1.12), rms=-20)
# magic: x_gather is what draws in while you hold it, x_cast is it leaving, x_hit is it arriving
def spell(k, g, c, h): put(f"{k}_gather", *g, rms=-22, peak=-6, out=0.12, fin=0.15); put(f"{k}_cast", *c, rms=-18, out=0.35); put(f"{k}_hit", *h, rms=-17, peak=-2, out=0.4)
spell("fire", [L("fire_sound_effect_0.mp3", 0, 1.4, -4, rev=1), L("=bed_fire", 1, 1.4, -3)],
  [L(f"{RPG}spell_fire_04.ogg", 0, 1.5, 0), L(f"{RPG}spell_fire_07.ogg", 0, 0.7, -4, rate=0.7), L(f"{SWI}3.wav", 0, 0.4, -6, rate=0.5, at=0.08)], [L("fire_sound_effect_0.mp3", 0, 2.0, 0), L(f"{RPG}spell_fire_06.ogg", 0, 1, -5), L("d_100-CC0-SFX_0/explosion.ogg", 0, 1.4, -8, f="lowpass=f=900")])
spell("water", [L(f"{WAT}loop_bubbles_1.ogg", 0, 1.3, 0), L("d_sfx_loops/water_flowing.ogg", 0, 1.3, -6)],
  [L(f"{WAT}splash_13.ogg", 0, 0.9, 0), L(f"{SWI}7.wav", 0, 0.5, -3, rate=0.45), L(f"{WAT}splash_07.ogg", 0.3, 0.9, -8, at=0.1)], [L(f"{WAT}splash_01.ogg", 0, 1.4, 0), L(f"{WAT}splash_04.ogg", 0.2, 0.9, 0), L(f"{WAT}splash_11.ogg", 0, 1.1, -6, at=0.12)])
spell("ice", [L("freeze.wav", 0, 1.3, 0, f="highpass=f=500"), L(f"{SF2}glass_03.ogg", 0, 0.6, -12, rev=1, at=0.6)],
  [L("freeze.wav", 0.75, 1.3, 0), L(f"{SF2}glass_05.ogg", 0, 0.5, -10, rate=1.3, at=0.05), L(f"{SWI}9.wav", 0, 0.4, -6, rate=0.7)], [L("+ice_break", 0, 1.3, 0), L(f"{SF2}glass_02.ogg", 0, 0.7, -5, rate=0.85), L("+crystal", 0, 0.8, -9, at=0.1)])
spell("charge", [L("snaploop.wav", 0.2, 1.3, -4), L("crackleelectricityloop.wav", 0, 0.5, 18), L("crackleelectricityloop.wav", 0, 0.5, 20, at=0.45), L("crackleelectricityloop.wav", 0, 0.5, 22, at=0.9)],
  [L("snaploop.wav", 2.6, 0.7, 0), L("electricspell.ogg", 11.5, 1.1, 8), L("=zap", 0, 0.5, -8, rate=0.7)], [L("snaploop.wav", 2.7, 1.1, 0), L(f"{SF2}thunder_01.ogg", 0.8, 1.8, -2), L("electricspell.ogg", 14.2, 0.9, 6, at=0.05)])
spell("earth", [L(f"{RPG}stones_03.ogg", 0, 1.2, -4, rate=0.7), L("d_sfx_loops/rolling.ogg", 0, 1.06, 3, rate=0.7)],
  [L("Earth_Element_Magic_Spell_0.flac", 0, 1.8, 0), L(f"{RPG}stones_01.ogg", 0, 0.7, -7, rate=0.75, at=0.15)], [L("=debris1", 0, 1.4, 0, rate=0.85), L(f"{RPG}item_stone_01.ogg", 0.2, 0.6, 0, rate=0.6), L(f"{RPG}stones_02.ogg", 0, 0.8, -6, rate=0.7, at=0.1), L("d_100-CC0-SFX_0/slam_02.ogg", 0, 0.8, -3, rate=0.6, f="lowpass=f=700")])
spell("air", [L("wind_woosh_loop.ogg", 0.6, 1.4, 6), L(f"{SF2}air_01.ogg", 0, 1.3, -14, rev=1, f="lowpass=f=3200")],
  [L("whoosh2_0.wav", 0.0, 1.0, 4), L(f"{SWI}7.wav", 0, 0.5, 0, rate=0.5), L(f"{SF2}air_02.ogg", 0, 0.9, -14, f="lowpass=f=4000")], [L("whoosh2_0.wav", 2.0, 1.1, 6, rate=0.8), L("=flag", 0.3, 0.7, -8), L(f"{SWI}3.wav", 0, 0.5, -3, rate=0.4)])
spell("light", [L("magical_3.ogg", 0, 1.6, 0, rev=1), L("d_curemagic/Cure8.wav", 0, 1.3, -10)], [L("d_curemagic/Cure5.wav", 0, 1.6, 0), L("magical_1_0.ogg", 0.1, 1.3, -3)], [L("d_curemagic/Cure1.wav", 0, 1.6, 0), L("magical_3.ogg", 0, 1.8, -4, rate=0.8), L("=shield_hit", 0, 0.5, -8, rate=0.7)])
spell("dark", [L("d_qubodup-PowerDrain/**/ogg/qubodup-PowerDrain.ogg", 0, 1.6, 0, rev=1, rate=0.9), L("=whisper1", 0.3, 1.5, -10)], [L("magic_words.wav", 0, 1.5, 0, f="bass=g=-6:f=80"), L("=whisper2", 0.4, 1.3, -5), L(f"{ART}battle/magic1.wav", 0, 0.9, -8, rate=0.6)], [L("d_qubodup-PowerDrain/**/ogg/qubodup-PowerDrain.ogg", 0, 2.2, 0, rate=0.75), L(f"{ART}battle/spell.wav", 0, 1.8, -4, rate=0.6), L("=wail2", 0.5, 1.4, -14)])
spell("growth", [L("=creak1", 0, 0.9, -4, rate=0.7), L("=leaf2", 0, 0.3, 0, rate=0.6), L("=leaf4", 0, 0.3, -2, rate=0.55, at=0.5)], [L("=leaf1", 0, 0.35, 0, rate=0.55), L(f"{KEN}creak2.ogg", 0, 0.8, -8, rate=0.6), L("d_curemagic/Cure4.wav", 0, 1, -11), L(f"{SWI}9.wav", 0, 0.4, -4, rate=0.6)], [L(f"{RPG}wood_04.ogg", 0, 0.8, 0, rate=0.7), L("=leaf3", 0, 0.35, 0, rate=0.5), L("=creak2", 0, 0.9, -6, rate=0.8, at=0.1)])
spell("mana", [L("magical_4.ogg", 0, 1.8, 0, rev=1), L("magical_6_0.ogg", 0, 1.1, 4, at=0.3)], [L("magical_2.ogg", 0, 1.3, 0), L(f"{ART}battle/magic1.wav", 0, 0.9, -4)], [L("magical_5.ogg", 0, 1.4, 0), L("=shield_break", 0, 0.7, -10, rate=0.8), L(f"{RPG}spell_01.ogg", 0, 0.6, -8, rate=0.7)])
put("fizzle", L(f"{RPG}spell_fire_01.ogg", 0, 1, 0, f="highpass=f=900"), L("magical_7_0.ogg", 0.2, 1.2, -5, rate=0.8), rms=-22, out=0.4); put("boil", L("d_sfx_loops/water_boiling.ogg", 0, 2.2, 0), L(f"{SF2}air_01.ogg", 0, 2.2, -12), rms=-21, out=0.8); put("goo1", L(f"{WAT}slime_09.ogg", 0, 0.7, 0, rate=0.85), rms=-19); put("goo2", L(f"{WAT}slime_10.ogg", 0, 0.6, 0, rate=0.85), rms=-19)

def decode(k, ss, t, o):
    f = f"asetrate=44100*{o.get('rate', 1)}," if o.get("rate", 1) != 1 else ""; f += (o["f"] + "," if "f" in o else "") + f"aresample={SR}"
    r = subprocess.run([FF, "-v", "error", "-ss", str(ss), "-t", str(t), "-i", find(k), "-ac", "1", "-af", "aresample=44100," + f, "-f", "f32le", "-"], capture_output=True); x = np.frombuffer(r.stdout, np.float32).copy()
    if len(x) < SR * 0.03: raise SystemExit("nothing in " + k + r.stderr.decode()[:200])
    return x[::-1] if o.get("rev") else x
def finish(x, rms, peak, out, fin):
    a = max(1, int(fin * SR)); b = min(len(x) // 2, int(out * SR)); x[:a] *= np.linspace(0, 1, a); x[-b:] *= np.linspace(1, 0, b) ** 1.5
    w = SR // 50; c = np.concatenate([[0], np.cumsum(x * x, dtype=np.float64)]); e = np.sqrt((c[w:] - c[:-w]) / w) if len(x) > w else np.array([1.0]); x = x * 10 ** (rms / 20) / max(1e-6, np.sqrt((np.sort(e)[-max(1, len(e) // 3):] ** 2).mean())); p = 10 ** (peak / 20)
    return np.where(np.abs(x) > p * 0.7, np.sign(x) * (p * 0.7 + p * 0.3 * np.tanh((np.abs(x) - p * 0.7) / (p * 0.3))), x)
def save(n, x): subprocess.run([FF, "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-c:a", "libmp3lame", "-b:a", "56k", "-map_metadata", "-1", f"{SND}/{n}.mp3"], input=x.astype(np.float32).tobytes(), check=True)
def voices():  # the pack has a folder for each of three women
    return sorted(d for d in glob.glob(f"{SRC}/d_voiceF/**/attack1.wav", recursive=True) if "__MACOSX" not in d)
def make(n):
    layers, rms, peak, out, fin = S[n]
    if not layers: return
    xs = []
    for k, ss, t, vol, o in layers:
        if "@" in k: d = os.path.dirname(voices()[int(n[-1]) - 1]); k = os.path.relpath(d + "/" + k.split("@")[1], SRC)
        x = decode(k, ss, t, o); m = np.sqrt(np.sort(x * x)[-max(1, len(x) // 5):].mean()) or 1; xs.append((int(o.get("at", 0) * SR), x / m * 10 ** (min(vol, 6) / 20)))   # every layer to one loudness first, so the decibels mean what they say
    y = np.zeros(max(i + len(x) for i, x in xs))
    for i, x in xs: y[i:i + len(x)] += x
    save(n, finish(y, rms, peak, out, fin))
def sand():
    x = decode("sand_footsteps_0.mp3", 0, 8.2, {"f": "highpass=f=200,lowpass=f=6500"}); w = SR // 50; c = np.concatenate([[0], np.cumsum(x * x, dtype=np.float64)]); e = (c[w:] - c[:-w]) / w; got = []
    for i in np.argsort(-e):
        if all(abs(i - j) > SR * 0.45 for j in got) and SR * 0.12 < i < len(x) - SR * 0.4: got.append(int(i))
        if len(got) == 4: break
    for k, i in enumerate(got): save(f"sand{k + 1}", finish(x[i - int(0.08 * SR):i + int(0.28 * SR)].copy(), -22, -5, 0.14, 0.02))
todo = [n for n in S if not ONLY or n in ONLY]
with ThreadPoolExecutor(8) as ex: list(ex.map(make, todo))
if not ONLY or "sand1" in ONLY: sand()
print(len(todo), "sounds")
