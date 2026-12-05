/* audio.js — what the fall sounds like.
 *
 * The shape is Ballzooka's audio.js (ballzooka/js/audio.js), which is
 * Bloomworks': one context made on the first tap, a master gain the settings
 * turn, rate limits so a hundred boxes breaking at once never become a
 * hundred voices. The loading is Longlight's (longlight/js/audio.js):
 * recordings are fetched and decoded in the background, and until one has
 * arrived — or if it never does — a synthesised stand-in plays instead, so
 * the game is never silent and never waits.
 *
 *   - every box sounds like what it is made of: wood knocks and splinters,
 *     stone cracks and scatters, iron clanks, ice crackles, crystal rings;
 *   - TNT and the Seals are real explosions and a burst of glass;
 *   - the music is generated, never the same twice, from Longlight's
 *     sampled upright piano and cello section (VSCO 2, CC0): a drone that
 *     drops a step with every biome, and the piano wandering a minor
 *     pentatonic over it, faster and higher in Fever.
 *
 * Recordings are CC0, credited in assets/sounds/CREDITS.md and
 * assets/music/CREDITS.md. */

export const SOUNDS = ["beep", "bounce", "burst", "buy", "clank", "coin", "crack1", "crunch", "crystal", "deny", "dink", "explode", "ice_break", "knock", "pebbles", "plate",
  "shield_break", "stone1", "stone2", "stone3", "stone_break", "whoosh", "wood_break", "wood_hit", "wood_hit2", "zap"];
export const PIANO = [45, 49, 53, 57, 61, 65, 69, 73, 77, 81, 85];
export const CELLO = [43, 50, 53, 57, 60];
export const SOUND_FILES = SOUNDS.map((s) => "assets/sounds/" + s + ".mp3");
export const MUSIC_FILES = PIANO.map((n) => "assets/music/piano_" + n + ".mp3").concat(CELLO.map((n) => "assets/music/cello_" + n + ".mp3"));

let ac = null, master, sfxBus, musBus, verb, verbIn;
let sfxVol = 0.8, musVol = 0.5, playing = false, fever = false, biome = 0;
const buf = {}, last = {};

export function unlock() {
  if (ac) { if (ac.state === "suspended") ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ac = new AC();
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -12; comp.ratio.value = 3; comp.attack.value = 0.005; comp.release.value = 0.2;
  master = ac.createGain(); master.gain.value = 1;
  master.connect(comp); comp.connect(ac.destination);
  sfxBus = ac.createGain(); sfxBus.gain.value = sfxVol; sfxBus.connect(master);
  musBus = ac.createGain(); musBus.gain.value = musVol * 0.6; musBus.connect(master);
  // a long, dark room: the shaft. The music lives in it; the hits get a little.
  verb = ac.createConvolver(); verb.buffer = tail(3.2, 2.4);
  verbIn = ac.createGain(); verbIn.gain.value = 0.5;
  const verbOut = ac.createGain(); verbOut.gain.value = 0.55;
  verbIn.connect(verb); verb.connect(verbOut); verbOut.connect(master);
  loadAll();
}
function tail(sec, decay) {
  const len = Math.floor(ac.sampleRate * sec), b = ac.createBuffer(2, len, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
  return b;
}
function get(name, url) {
  fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject())).then((a) => new Promise((ok, no) => ac.decodeAudioData(a, ok, no))).then((b) => { buf[name] = b; }).catch(() => { /* the synthesised stand-in stays */ });
}
function loadAll() {
  for (const s of SOUNDS) get(s, "assets/sounds/" + s + ".mp3");
  for (const n of PIANO) get("p" + n, "assets/music/piano_" + n + ".mp3");
  for (const n of CELLO) get("c" + n, "assets/music/cello_" + n + ".mp3");
}
export function setVolume(s, m) {
  sfxVol = s; musVol = m;
  if (sfxBus) sfxBus.gain.value = sfxVol;
  if (musBus) musBus.gain.value = musVol * 0.6;
}
export function setPlaying(v) { playing = !!v; }
export function setFever(v) { fever = !!v; }
export function setBiome(b) { biome = b | 0; }
export const loaded = () => Object.keys(buf).length;

function gate(name, gap) {
  if (!ac || sfxVol <= 0) return false;
  const now = ac.currentTime;
  if (last[name] && now - last[name] < gap) return false;
  last[name] = now;
  return true;
}
/** Play a recording if it has arrived; otherwise `fallback()` synthesises one. */
function play(name, vol, rate, fallback, wet) {
  if (!ac) return;
  const b = buf[name];
  if (!b) { if (fallback) fallback(); return; }
  const s = ac.createBufferSource(); s.buffer = b;
  s.playbackRate.value = rate || 1;
  const g = ac.createGain(); g.gain.value = vol == null ? 0.7 : vol;
  s.connect(g); g.connect(sfxBus);
  if (wet) { const w = ac.createGain(); w.gain.value = wet; g.connect(w); w.connect(verbIn); }
  s.start();
}
const freq = (semi) => 440 * Math.pow(2, semi / 12);
function tone(f, dur, type, vol, when, slide, dest) {
  if (!ac) return;
  const t = when || ac.currentTime;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type || "sine"; o.frequency.setValueAtTime(f, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f * slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol || 0.2, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(dest || sfxBus);
  o.start(t); o.stop(t + dur + 0.05);
}
let noiseBuf = null;
function noise(dur, vol, cutoff) {
  if (!ac) return;
  if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const t = ac.currentTime, n = ac.createBufferSource(); n.buffer = noiseBuf;
  const f = ac.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = cutoff || 1200;
  const g = ac.createGain(); g.gain.setValueAtTime(vol || 0.2, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  n.connect(f); f.connect(g); g.connect(sfxBus); n.start(t, Math.random() * 0.5); n.stop(t + dur + 0.05);
}
const rnd = (a, b) => a + Math.random() * (b - a);
const pickOf = (l) => l[Math.floor(Math.random() * l.length)];

/* Each surface: what a hit sounds like and what a break sounds like. */
const HIT = {
  wood: () => play(pickOf(["wood_hit", "wood_hit2", "knock"]), 0.35, rnd(0.9, 1.15), () => tone(rnd(180, 240), 0.06, "triangle", 0.12)),
  stone: () => play(pickOf(["stone1", "stone2", "stone3"]), 0.3, rnd(1.1, 1.4), () => noise(0.06, 0.15, 900)),
  metal: () => play(pickOf(["clank", "dink", "bounce"]), 0.22, rnd(0.9, 1.1), () => tone(rnd(700, 900), 0.08, "square", 0.04)),
  ice: () => play("crack1", 0.3, rnd(1.2, 1.6), () => tone(rnd(1400, 1800), 0.05, "sine", 0.06)),
  glass: () => play("dink", 0.3, rnd(1.4, 1.8), () => tone(rnd(1800, 2400), 0.12, "sine", 0.06))
};
const BREAK = {
  wood: () => play("wood_break", 0.5, rnd(0.9, 1.15), () => noise(0.2, 0.25, 1500), 0.15),
  stone: () => { play("stone_break", 0.55, rnd(0.85, 1.1), () => noise(0.22, 0.3, 700), 0.15); play("pebbles", 0.2, rnd(1, 1.3)); },
  metal: () => play("crunch", 0.45, rnd(0.9, 1.1), () => tone(140, 0.25, "sawtooth", 0.1, null, 0.5), 0.15),
  ice: () => play("ice_break", 0.5, rnd(1, 1.25), () => noise(0.3, 0.2, 3000), 0.2),
  glass: () => play("crystal", 0.6, rnd(0.95, 1.1), () => [0, 7, 12].forEach((s, i) => tone(freq(24 + s), 0.3, "sine", 0.06, ac.currentTime + i * 0.04)), 0.4)
};

export const sfx = {
  hit(surface) { if (gate("hit", 0.045)) (HIT[surface] || HIT.stone)(); },
  break(surface) { if (gate("break:" + surface, 0.06)) (BREAK[surface] || BREAK.stone)(); },
  coin() { if (gate("coin", 0.12)) play("coin", 0.18, rnd(1.1, 1.4), () => { tone(freq(19), 0.05, "square", 0.025); tone(freq(24), 0.1, "square", 0.025, ac.currentTime + 0.05); }); },
  wall() { if (gate("wall", 0.12)) play("knock", 0.12, rnd(0.6, 0.7), () => tone(90, 0.05, "sine", 0.06)); },
  tnt() { if (gate("tnt", 0.08)) play("explode", 0.8, rnd(0.9, 1.05), () => { noise(0.5, 0.4, 600); tone(70, 0.4, "sine", 0.3, null, 0.4); }, 0.35); },
  boss() { if (!ac) return; tone(55, 1.6, "sawtooth", 0.12, null, 0.8); tone(58, 1.6, "sawtooth", 0.08, null, 0.8); play("clank", 0.5, 0.5, null, 0.5); },
  bossDown() { if (!ac) return; play("burst", 0.9, 0.8, () => noise(1, 0.35, 900), 0.5); play("explode", 0.8, 0.7, null, 0.5); [0, 3, 7, 12, 15, 19, 24].forEach((s, i) => tone(freq(s), 0.5, "triangle", 0.07, ac.currentTime + 0.3 + i * 0.08)); },
  relic() { if (!ac) return; play("crystal", 0.8, 1, null, 0.6); [0, 4, 7, 11, 14].forEach((s, i) => tone(freq(12 + s), 0.4, "sine", 0.05, ac.currentTime + 0.1 + i * 0.06, null, verbIn)); },
  level() { if (!ac || !gate("level", 0.3)) return; [0, 7, 12, 16].forEach((s, i) => tone(freq(7 + s), 0.25, "triangle", 0.07, ac.currentTime + i * 0.07)); play("beep", 0.3, 1.3); },
  fever() { if (!ac) return; [0, 4, 7, 11, 14, 19, 24].forEach((s, i) => tone(freq(s), 0.18, "square", 0.04, ac.currentTime + i * 0.04)); },
  cast(id) {
    if (!ac) return;
    if (id === "meteor") play("whoosh", 0.7, 0.8, () => noise(0.4, 0.25, 2000), 0.3);
    else if (id === "chain") play("zap", 0.6, 0.9, () => tone(1200, 0.2, "sawtooth", 0.06, null, 0.3), 0.3);
    else if (id === "shock") play("explode", 0.5, 1.4, () => noise(0.3, 0.3, 900), 0.3);
    else if (id === "laser") { play("zap", 0.5, 0.55); tone(220, 2, "sawtooth", 0.035, null, 0.5); }
    else if (id === "split") [0, 5, 12].forEach((s, i) => tone(freq(12 + s), 0.12, "triangle", 0.07, ac.currentTime + i * 0.04));
    else if (id === "over") { tone(freq(0), 0.6, "sawtooth", 0.05, null, 4); play("shield_break", 0.25, 1.6); }
  },
  buy() { play("buy", 0.5, rnd(0.95, 1.1), () => tone(freq(19), 0.08, "square", 0.04)); },
  deny() { play("deny", 0.4, 1, () => tone(150, 0.12, "square", 0.05, null, 0.7)); },
  click() { play("beep", 0.3, 1, () => tone(freq(14), 0.04, "triangle", 0.05)); },
  rebirth() { if (!ac) return; play("burst", 0.6, 0.6, null, 0.8); [0, 7, 12, 19, 24, 31].forEach((s, i) => tone(freq(s - 12), 1.2, "sine", 0.06, ac.currentTime + i * 0.12, null, verbIn)); }
};

/* ---------- the music ----------
   A drone and a wandering piano. Each biome is a step further down: the
   root falls a whole tone per biome and comes back round. The piano plays
   phrases of three to seven notes from a minor pentatonic over the root,
   then rests; Fever makes the phrases quicker and an octave higher. */
const SCALE = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22];
let nextNote = 0, phraseLeft = 0, droneAt = 0, droneRoot = -1, deg = 4;
function note(midi, when, vol, dest, len) {
  const isC = dest === "cello";
  const list = isC ? CELLO : PIANO;
  let best = list[0];
  for (const n of list) if (Math.abs(n - midi) < Math.abs(best - midi)) best = n;
  const b = buf[(isC ? "c" : "p") + best];
  if (!b) { tone(440 * Math.pow(2, (midi - 69) / 12), isC ? 4 : 1.5, isC ? "sawtooth" : "triangle", vol * (isC ? 0.05 : 0.15), when, null, musBus); return; }
  const s = ac.createBufferSource(); s.buffer = b;
  s.playbackRate.value = Math.pow(2, (midi - best) / 12);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(vol, when + (isC ? 0.8 : 0.01));
  g.gain.setValueAtTime(vol, when + (len || 3));
  g.gain.exponentialRampToValueAtTime(0.0001, when + (len || 3) + (isC ? 1.5 : 1));
  s.connect(g); g.connect(musBus);
  const w = ac.createGain(); w.gain.value = 0.6; g.connect(w); w.connect(verbIn);
  s.start(when); s.stop(when + (len || 3) + 1.6);
}
export function musicTick() {
  if (!ac || musVol <= 0 || !playing) return;
  const now = ac.currentTime;
  const root = 50 - ((biome % 6) * 2) % 12;
  if (now >= droneAt || root !== droneRoot) {
    droneRoot = root;
    droneAt = now + 7;
    note(root - 7, now + 0.05, 0.35, "cello", 6);
    note(root, now + 0.6, 0.22, "cello", 5.4);
  }
  if (nextNote < now) nextNote = now + 0.1;
  while (nextNote < now + 0.3) {
    const t = nextNote;
    if (phraseLeft <= 0) { phraseLeft = 3 + Math.floor(Math.random() * 5); nextNote += fever ? 0.6 : 1.8 + Math.random() * 2.5; continue; }
    deg = Math.max(0, Math.min(SCALE.length - 1, deg + Math.round((Math.random() - 0.5) * 4)));
    const m = root + 12 + SCALE[deg] + (fever ? 12 : 0);
    note(m, t, 0.18 + Math.random() * 0.12, "piano", fever ? 0.5 : 1.2);
    if (Math.random() < 0.2) note(m - 12, t, 0.1, "piano", 1.2);
    phraseLeft--;
    nextNote += fever ? 0.16 : pickOf([0.36, 0.48, 0.72]);
  }
}
