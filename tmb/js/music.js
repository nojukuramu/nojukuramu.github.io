/* music.js — the score, played live from single notes.
 *
 * The way of working is longlight's (js/audio.js there): real notes from VSCO 2 CE, each pitched a little to the note
 * wanted, scheduled a moment ahead, never the same twice. Upgraded from a few piano notes to a small orchestra that
 * knows where it is and what is happening: every land has a tune, a metre, a mode and its own players; the cities have
 * their own arrangements; S.mood decides who plays; and changes wait for the bar line.
 *
 * One tune runs under everything: the lullaby (TUNE). Each land's melody opens by bending it — turned over in the
 * Tidewold, stretched in the Stonemarch, with holes in it at the Scar — so the six Blades hum something you know.
 *
 * Silence is part of it. Out in the wild it plays a few phrases and then leaves you alone for a minute or more, but for the odd three notes from
 * the one player who belongs to that land and is heard nowhere else (voices.js). By night the same tune is dealt to other hands; a town is heard before it is
 * reached, its harmony first and its tune not until you are in among the houses; and rain and snow have a few notes of their own. */
import { S, on } from "./state.js"; import { clamp } from "./util.js"; import { nearPlaces } from "./world/geo.js"; import { VOICES, voice } from "./voices.js";

let K = null; const M = () => S.mood, R = Math.random, any = (l) => l[Math.floor(R() * l.length)];
/* The lullaby: scale degrees and beats. */
export const TUNE = [[4, 1.5], [2, 0.5], [4, 1], [5, 1.5], [4, 0.5], [1, 3]];

/* ---------------- the players ----------------
 * the notes there are recordings of, loudness, seconds to speak, seconds to let go */
const P = {
  harp: [[41, 48, 55, 62, 69, 76, 83], 0.5, 0, 0.9], flute: [[60, 64, 69, 72, 76, 81], 0.42, 0.05, 0.25], violins: [[55, 62, 66, 69, 76, 83], 0.3, 0.5, 0.9], bass: [[36, 42, 49], 0.46, 0.25, 0.6], cello: [[43, 50, 53, 57, 60], 0.4, 0.3, 0.7], horn: [[50, 57, 60], 0.42, 0.08, 0.4], oboe: [[62, 65, 70, 74], 0.32, 0.05, 0.25],
  spic: [[36, 43, 50, 57, 64], 0.44, 0, 0.12], vspic: [[62, 69, 76], 0.3, 0, 0.1], pizz: [[57, 62, 69, 76], 0.42, 0, 0.3], bpizz: [[28, 34, 40], 0.6, 0, 0.4], glock: [[79, 84, 91], 0.22, 0, 0.8], organ: [[42, 51, 60, 69, 78], 0.26, 0.4, 0.8], piano: [[49, 57, 65, 73, 81], 0.46, 0, 0.9], ...VOICES
};
const near = (l, m) => { let b = l[0]; for (const n of l) if (Math.abs(n - m) < Math.abs(b - m)) b = n; return b; };
/** One note. */
function note(who, m, t, dur, vol, to) {
  const p = P[who], l = p[0]; while (m < l[0] - 6) m += 12; while (m > l[l.length - 1] + 7) m -= 12;   // out of reach: the same note where they can play it
  const n = near(l, m), b = VOICES[who] ? voice(K.ctx, who, n) : K.need(who + "_" + n, "music"); if (!b || vol < 0.01) return; const c = K.ctx, s = c.createBufferSource(), g = c.createGain(), v = vol * p[1] * (0.9 + R() * 0.2), at = Math.max(c.currentTime, t + (R() - 0.5) * 0.014), rate = Math.pow(2, (m - n) / 12), end = Math.min(dur + p[3], b.duration / rate - 0.03);
  s.buffer = b; s.playbackRate.value = rate; if (p[4] && R() < 0.5) { s.playbackRate.setValueAtTime(rate * Math.pow(2, -p[4] / 12), at); s.playbackRate.linearRampToValueAtTime(rate, at + 0.09); } if (p[2]) { g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + Math.min(p[2], end * 0.4)); } else g.gain.setValueAtTime(v, at); const hold = Math.max(at + (p[2] || 0.01) + 0.01, at + end - p[3]); g.gain.setValueAtTime(v, hold); g.gain.linearRampToValueAtTime(0, Math.max(hold + 0.05, at + end)); s.connect(g); g.connect(to || out); s.start(at); s.stop(Math.max(hold + 0.06, at + end + 0.02)); K.count(s);
}
/** One stroke. */
function hit(name, t, vol, rate) { const b = K.need(name, "music"); if (!b || vol < 0.01) return; const c = K.ctx, s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = (rate || 1) * (0.985 + R() * 0.03); g.gain.value = vol * (0.88 + R() * 0.24); s.connect(g); g.connect(out); s.start(Math.max(c.currentTime, t)); K.count(s); }

/* ---------------- the tunes ----------------
 * root (MIDI), mode, beats to a bar, beats a minute; ch: a chord for each of eight bars, as a degree;
 * a, b: two eight-bar melodies, "degree:beats", "-" for a rest; and who plays what. */
const ION = [0, 2, 4, 5, 7, 9, 11], MIX = [0, 2, 4, 5, 7, 9, 10], DOR = [0, 2, 3, 5, 7, 9, 10], LYD = [0, 2, 4, 6, 7, 9, 11], AEO = [0, 2, 3, 5, 7, 8, 10], PHR = [0, 1, 3, 5, 7, 8, 10], LOC = [0, 1, 3, 5, 6, 8, 10];
const T = {
  title: { root: 60, m: ION, bar: 4, bpm: 66, ch: [0, 5, 3, 4, 0, 2, 3, 0], a: "4:1.5 2:.5 4:2 5:1.5 4:.5 1:2 2:1.5 1:.5 0:2 1:4 4:1.5 2:.5 4:2 7:1.5 6:.5 4:2 5:1 4:1 2:1 1:1 0:4", b: "7:1.5 6:.5 4:2 5:1.5 4:.5 2:2 3:1.5 2:.5 1:2 4:4 7:1.5 6:.5 4:2 5:1.5 7:.5 9:2 8:1 7:1 5:1 6:1 7:4", lead: ["glock", "flute"], second: "violins", pluck: "harp", bed: "violins", low: "cello", perc: "" },
  hearth: { own: "lute", night: { lead: ["oboe", "piano"], bed: "cello" }, root: 62, m: MIX, bar: 3, bpm: 96, ch: [0, 3, 4, 0, 0, 6, 3, 0], a: "4:1.5 2:.5 4:1 5:1.5 4:.5 1:1 2:1 3:1 4:1 1:3 4:1.5 2:.5 4:1 5:1 6:1 7:1 6:1.5 5:.5 4:1 4:3", b: "7:2 6:1 5:1.5 4:.5 5:1 4:1 2:1 1:1 2:3 4:1 5:1 6:1 7:2 5:1 4:1 3:1 1:1 0:3", lead: ["flute", "oboe"], second: "cello", pluck: "harp", bed: "violins", low: "cello", perc: "folk" },
  tide: { own: "whistle", night: { lead: ["whistle", "piano"], bed: "violins" }, root: 57, m: DOR, bar: 6, bpm: 138, ch: [0, 6, 3, 0, 2, 6, 3, 4], a: "4:3 5:3 4:2 2:1 1:3 3:3 2:2 1:1 0:6 7:3 8:3 7:2 5:1 4:3 5:2 3:1 1:3 4:6", b: "2:2 3:1 4:3 5:2 4:1 7:3 6:3 4:2 5:1 4:6 -:3 2:2 3:1 4:2 3:1 1:3 2:2 1:1 -1:3 0:6", lead: ["oboe", "flute"], second: "violins", pluck: "harp", bed: "cello", low: "bass", perc: "", roll: true },
  gale: { own: "zither", night: { lead: ["zither", "glock"], bed: "violins" }, root: 64, m: LYD, bar: 4, bpm: 104, ch: [0, 1, 0, 4, 5, 1, 0, 0], a: "4:1.5 2:.5 4:1 7:1 8:3 7:1 5:1.5 4:.5 5:1 3:1 4:4 7:1.5 5:.5 7:1 9:1 8:3 7:1 5:1 4:1 3:1 1:1 0:4", b: "7:3 8:1 9:2 8:2 7:1 5:1 4:2 3:4 4:3 5:1 7:2 8:2 9:1 8:1 7:1 5:1 4:4", lead: ["flute"], second: "violins", pluck: "harp", bed: "violins", low: "cello", perc: "air" },
  stone: { own: "bowl", night: { lead: ["cello", "piano"], bed: "bass" }, root: 50, m: AEO, bar: 4, bpm: 72, ch: [0, 5, 2, 6, 0, 3, 4, 0], a: "4:3 2:1 4:2 5:2 4:3 2:1 1:4 2:3 3:1 4:2 2:2 1:2 -1:2 0:4", b: "7:4 6:2 4:2 5:3 4:1 2:4 3:2 4:2 5:2 3:2 4:2 2:1 1:1 0:4", lead: ["horn"], second: "cello", pluck: "harp", bed: "cello", low: "bass", perc: "forge" },
  lumen: { own: "glass", night: { lead: ["glass", "piano"], bed: "violins" }, root: 65, m: ION, bar: 4, bpm: 70, ch: [0, 4, 5, 2, 3, 0, 1, 4], a: "4:2 2:1 4:1 5:2 4:2 1:3 2:1 4:4 5:2 4:1 5:1 7:2 4:2 3:2 2:1 1:1 1:4", b: "7:2 8:1 9:1 8:2 7:2 5:3 6:1 4:4 5:1 6:1 7:2 4:2 2:2 3:1 2:1 1:2 4:4", lead: ["violins", "flute"], second: "glock", pluck: "harp", bed: "organ", low: "organ", perc: "bells" },
  dusk: { own: "thumb", night: { lead: ["thumb", "oboe"], bed: "bass" }, root: 55, m: PHR, bar: 5, bpm: 76, ch: [0, 1, 0, 5, 0, 6, 1, 0], a: "4:2 2:1 4:2 5:3 4:2 1:5 -:5 4:2 2:1 3:2 1:3 2:2 1:3 -1:2 0:5", b: "7:3 5:2 4:5 3:2 4:1 1:2 -:5 2:3 1:2 0:3 -1:2 1:5 0:5", lead: ["oboe", "piano"], second: "cello", pluck: "piano", bed: "cello", low: "bass", perc: "", sparse: true },
  scar: { own: "moan", night: { lead: ["piano"], bed: "moan" }, root: 49, m: LOC, bar: 4, bpm: 54, ch: [0, 0, 4, 0, 1, 1, 0, 0], a: "4:1.5 2:.5 -:2 -:4 5:1.5 4:.5 -:2 1:4 -:4 4:1.5 -:2.5 5:1.5 1:2.5 -:4", b: "-:4 7:2 4:2 -:4 5:4 -:4 4:1 1:3 -:4 0:4", lead: ["piano", "glock"], second: "violins", pluck: "", bed: "bass", low: "bass", perc: "", sparse: true },
};
/* own: the player of this land alone. night: who has the tune and the chords after dark. */
/* The cities and the one bad town: the land's tune, dressed for company. */
const C = {
  corrin: { of: "hearth", bpm: 126, pluck: "pizz", low: "bpizz", perc: "dance", lead: ["oboe", "flute"], b: "4:.5 5:.5 6:1 4:1 7:1.5 6:.5 5:1 4:.5 3:.5 2:1 1:1 2:3 4:.5 5:.5 6:1 7:1 8:1 7:1 5:1 4:1 3:1 1:1 0:3" }, merrow: { of: "tide", bpm: 156, pluck: "pizz", second: "flute", perc: "sway" },
  vantry: { of: "gale", bpm: 112, pluck: "pizz", lead: ["glock", "flute"], perc: "dance" }, dunmark: { of: "stone", bpm: 88, pluck: "bpizz", low: "bpizz", perc: "work", lead: ["horn", "cello"] }, solenne: { of: "lumen", bpm: 76, second: "violins", lead: ["organ", "violins"], perc: "bells" }, mirehold: { of: "dusk", bpm: 92, sparse: false, pluck: "harp", low: "bpizz", perc: "sway", lead: ["oboe"] },
};
for (const k in C) T[k] = Object.assign({}, T[C[k].of], C[k]);
const parse = (s) => s.split(" ").map((q) => { const [d, b] = q.split(":"); return [d === "-" ? null : +d, +b]; }); for (const k in T) { T[k].id = k; T[k].A = parse(T[k].a); T[k].B = parse(T[k].b); }
/* The five notes of a mode that agree with everything: what is put in by chance is put in from these, since nobody is there to resolve a wrong one. */
const FIVE = (h) => (h.m[2] === 4 ? [0, 1, 2, 4, 5] : [0, 2, 3, 4, 6]), safe = (h, d) => { const o = Math.floor(d / 7), x = ((d % 7) + 7) % 7; let b = 0; for (const f of FIVE(h)) if (Math.abs(f - x) < Math.abs(b - x)) b = f; return b + o * 7; };
const deg = (t, d) => t.root + t.m[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);

/* ---------------- who is playing ---------------- */
let out = null, cur = null, want = "title", bar = 0, nextBar = 0, phrase = 0, parts = {}, rest = 0, heat = 0, wasFight = false, place = 0, hum = 0, odd = 9, come = 0, deadAt = -99, cue = null;
export function init(kit) { K = kit; out = K.ctx.createGain(); out.connect(K.music); }
/** Something happened that the music should remark on. Played on the next beat, in whatever key it is in. */
const sting = (k, v) => { if (K && (!cue || (v || 1) >= cue.v)) cue = { k, v: v || 1 }; };
on("found", (p) => sting(p && (p.t === "city" || p.t === "shrine") ? "city" : "found", p && p.t === "city" ? 3 : 1)); on("vista", () => sting("vista", 2)); on("levelled", () => sting("level", 3)); on("ranked", () => sting("rank", 4)); on("bladeTaken", () => sting("blade", 6)); on("chain", () => sting("blade", 2)); on("meDied", () => { deadAt = K ? K.ctx.currentTime : 0; sting("dead", 9); }); on("deed", () => sting("level", 2));
on("zone", (z, was) => { if (rest > 0 && z !== was && R() < 0.4) rest = Math.min(rest, 6); });

const STING = {
  found(t, h) { [0, 2, 4, 7, 9].forEach((d, i) => note("harp", deg(h, d) + up(h, 62), t + i * 0.07, 1.6, 0.8)); note("glock", deg(h, 11) + up(h, 62), t + 0.42, 2, 0.8); hit("triangle", t + 0.42, 0.18); },
  city(t, h) { STING.found(t, h); for (const d of [0, 2, 4]) note("violins", deg(h, d) + up(h, 60), t, 3.6, 0.9); note("horn", deg(h, 4) + up(h, 50), t + 0.3, 1.1, 0.8); note("horn", deg(h, 7) + up(h, 50), t + 1.4, 2.4, 0.9); hit("timp2", t, 0.4); },
  vista(t, h) { hit("swell", t, 0.22); for (const d of [0, 4, 7, 9]) note("violins", deg(h, d) + up(h, 58), t + 1.2, 5, 0.85); note("bass", deg(h, 0) + up(h, 36), t + 1.2, 5, 0.8); tune(t + 1.6, h, "flute", 0.5, 0.9, up(h, 66)); },
  level(t, h) { [0, 2, 4, 7].forEach((d, i) => { note("harp", deg(h, d) + up(h, 60), t + i * 0.09, 1.8, 0.9); note("horn", deg(h, d) + up(h, 50), t + i * 0.09, 1.6, 0.35); }); note("glock", deg(h, 9) + up(h, 60), t + 0.45, 2, 0.9); for (const d of [0, 2, 4]) note("violins", deg(h, d) + up(h, 60), t + 0.36, 2.4, 0.8); hit("timp2", t + 0.36, 0.35); },
  rank(t, h) { hit("timproll", t, 0.3); hit("swell", t, 0.25); STING.level(t + 1.1, h); tune(t + 1.7, h, "horn", 0.42, 0.9, up(h, 50)); },
  blade(t, h) { for (const d of [0, 2, 4, 7]) note("violins", deg(h, d) + up(h, 57), t, 6, 0.7); note("bass", deg(h, 0) + up(h, 36), t, 6, 0.8); tune(t + 0.8, h, "glock", 0.75, 1.1, up(h, 72)); tune(t + 0.8, h, "harp", 0.75, 0.9, up(h, 60)); hit("tubular", t, 0.3); hit("gong", t, 0.22, 0.8); },
  dead(t) { [57, 53, 52, 45].forEach((m, i) => note("cello", m, t + 0.2 + i * 1.15, i === 3 ? 4 : 1.3, 0.9)); [69, 65, 64, 57].forEach((m, i) => note("piano", m, t + 0.2 + i * 1.15, 2.4, 0.6)); note("bass", 45, t + 3.6, 4, 0.7); hit("tubular", t, 0.3, 0.75); },
  peace(t, h) { for (const d of [0, 2, 4]) note("violins", deg(h, d) + up(h, 57), t, 3.2, 0.6); note("harp", deg(h, 0) + up(h, 50), t, 2, 0.7); note("harp", deg(h, 4) + up(h, 57), t + 0.25, 2, 0.6); },
};
const up = (h, floor) => 12 * Math.ceil((floor - h.root) / 12);
/** The lullaby itself, in this land's mode. */
function tune(t, h, who, beat, vol, lift) { for (const [d, b] of TUNE) { note(who, deg(h, d) + lift, t, b * beat, vol); t += b * beat; } return t; }

function where() {
  if (S.mode !== "play") return "title"; const c = S.cam; if (M().town > 0.4) for (const p of nearPlaces(c.x, c.z)) if (C[p.id] && (come = Math.hypot(p.x - c.x, p.z - c.z) / p.r) < 1.3) return p.id; come = 0; return M().zone === "scar" ? "scar" : T[M().realm] ? M().realm : "hearth";
}
/** Who sits out this phrase. */
function seat(h) {
  const m = M(), town = m.town > 0.5, night = m.night > 0.5, r = R(), r2 = R(), title = h.id === "title"; parts = { bed: title || r < 0.75 || m.wonder > 0.3, pluck: !!h.pluck && (title || town || r > 0.3), lead: title || (h.sparse ? r > 0.45 : r > 0.22), low: title || town || r < 0.6, second: town ? r > 0.5 : r > 0.75, perc: town && !night && !!h.perc, own: !!h.own && r2 < (town ? 0.5 : 0.72), bedWho: night && h.night && !title ? h.night.bed : h.bed, who: any(night && h.night && !title ? h.night.lead : h.lead), mel: phrase % 2 ? h.B : h.A };
  if (night && !title) { parts.pluck = r > 0.4; } if (come > 0.8 && !title) { parts.lead = parts.perc = false; parts.bed = parts.pluck = true; } // still outside the walls if (!parts.lead && !parts.pluck) parts.bed = true;
}
const PERC = {
  folk(t, b, h, i) { hit("hand1", t, 0.24); hit("shake", t + b, 0.08); hit("shake", t + 2 * b, 0.09); if (i % 2) hit("hand2", t + 2.5 * b, 0.14); }, dance(t, b, h, i) { hit("hand1", t, 0.32); for (let k = 1; k < h.bar; k++) hit("tamb", t + k * b, 0.13); hit("hand2", t + (h.bar - 0.5) * b, 0.2); if (i % 4 === 3) { hit("hand2", t + b, 0.2); hit("hand2", t + 1.5 * b, 0.17); } }, sway(t, b, h) { hit("hand1", t, 0.24, 0.85); hit("shake", t + (h.bar >> 1) * b, 0.12); },
  forge(t, b) { hit("bigdrum", t, 0.22); hit("log", t + 2 * b, 0.16, 0.8); }, work(t, b, h, i) { hit("bigdrum", t, 0.4); hit("manvil", t + b, 0.14); hit("bigdrum", t + 2 * b, 0.26); hit("manvil", t + 3 * b, 0.17); hit("log", t + 1.5 * b, 0.2); hit("log", t + (i % 2 ? 3.5 : 2.5) * b, 0.2); }, bells(t, b, h, i) { if (i % 4 === 0) hit("tubular", t, 0.14); hit("triangle", t + 2 * b, 0.07); }, air(t, b) { hit("triangle", t, 0.07); hit("shake", t + 2 * b, 0.06); },
};
/* a bar of whatever it is */
function play(h, t, b, i) {
  const m = M(), ch = h.ch[i % 8], len = h.bar * b, v = (1 - 0.3 * m.night) * (h.id === "title" ? 1 : 0.86), f = heat, tri = [ch, ch + 2, ch + 4], calm = 1 - f;
  if (f > 0.12) return fight(h, t, b, i, ch, f);
  if (parts.bed) { const w = parts.bedWho; if (w !== "moan" || i % 2 === 0) for (const d of w === "moan" ? [ch] : tri) note(w, deg(h, d) + up(h, w === "bass" || w === "moan" ? 36 : w === "cello" ? 48 : 55), t, len * 1.02, (0.5 + 0.35 * m.wonder) * v * calm); }
  if (parts.low) { const lo = deg(h, ch) + up(h, h.low === "bpizz" ? 28 : 36); if (h.low === "bpizz") { note("bpizz", lo, t, b, 0.8 * v); if (h.bar > 3) note("bpizz", lo + 7, t + (h.bar >> 1) * b, b, 0.6 * v); } else note(h.low, lo, t, len, 0.6 * v); }
  if (parts.pluck) { const lift = up(h, h.pluck === "bpizz" ? 40 : 57), run = h.bar === 6 ? [0, 2, 4, 7, 4, 2] : h.bar === 3 ? [0, 4, 2] : h.bar === 5 ? [0, 4, 7, 4, 2] : [0, 4, 7, 4]; run.forEach((d, k) => { if (h.sparse ? R() < 0.45 : k === 0 || R() < 0.8) note(h.pluck, deg(h, ch + d) + lift, t + k * b, b * 1.6, (k ? 0.5 : 0.68) * v); if (!h.roll && !h.sparse && R() < 0.16 + 0.2 * m.town) note(h.pluck, deg(h, safe(h, ch + any([2, 4, 9]))) + lift, t + (k + 0.5) * b, b, 0.36 * v); }); }
  if (parts.lead) { let at = 0; for (const [d, n] of parts.mel) { if (at >= (i + 1) * h.bar) break; if (at >= i * h.bar && d != null) { const x = t + (at - i * h.bar) * b, hi = up(h, parts.who === "horn" || parts.who === "cello" ? 48 : parts.who === "glock" || parts.who === "glass" ? 72 : 60) - (m.night > 0.5 && /whistle|zither/.test(parts.who) ? 12 : 0); note(parts.who, deg(h, d) + hi, x, n * b * 0.97, 0.82 * v); if (parts.second && phrase % 2) note(h.second, deg(h, d - 2) + hi - (h.second === "cello" ? 12 : 0), x, n * b * 0.97, 0.4 * v); } at += n; } }
  if (parts.own) { // one of the land's own: long notes for those who have breath, a few plucked ones between the tune's for those who have not
    const w = h.own, lift = up(h, w === "bowl" || w === "moan" ? 45 : w === "glass" || w === "whistle" ? 67 : 57); if (w === "bowl" || w === "moan" || w === "glass") { if (i % 2 === 0) note(w, deg(h, ch + (w === "glass" ? 4 : 0)) + lift, t, len * 1.9, 0.62 * v); }
    else if (w === "whistle") { if (i % 4 === 3) [4, 5, 4, 2].forEach((d, k) => note(w, deg(h, safe(h, ch + d)) + lift, t + k * b * 0.75, b * 0.8, 0.5 * v)); } else for (let k = 0; k < h.bar; k++) if (R() < (h.sparse ? 0.3 : 0.55)) { note(w, deg(h, safe(h, ch + any([0, 2, 4, 5, 7]))) + lift, t + (k + 0.5) * b, b * 1.5, 0.52 * v); if (R() < 0.25) note(w, deg(h, safe(h, ch + any([2, 4, 7]))) + lift, t + (k + 0.75) * b, b, 0.36 * v); } }
  const w8 = S.weather || {}; if (m.wet > 0.2 && m.wet < 0.85 || w8.snow > 0.3) for (let k = 0; k < h.bar; k++) if (R() < 0.2) note(w8.snow > 0.3 ? "glock" : any(["pizz", "piano"]), deg(h, safe(h, ch + any([7, 9, 11, 12]))) + up(h, 62), t + (k + any([0, 0.5])) * b, b, 0.26 * v); // drops off the eaves; snow
  if (parts.perc && PERC[h.perc]) PERC[h.perc](t, b, h, i);
}
/* Being fought: the same mode and the same chords, with the bows bouncing. Who joins depends on how bad it is. */
function fight(h, t, b, i, ch, f) {
  const n = h.bar * 2, lo = up(h, 36), boss = M().boss > 0.4, acc = h.bar === 3 || h.bar === 6 ? 3 : i % 2 ? 3 : 4; for (let k = 0; k < n; k++) { const on_ = k % acc === 0, x = t + k * b / 2; note("spic", deg(h, ch + (on_ ? 0 : k % 2 ? 4 : 0)) + lo, x, 0.3, (on_ ? 1 : 0.55) * f); if (f > 0.6) note("vspic", deg(h, ch + [0, 2, 4, 2][k % 4]) + up(h, 60), x, 0.2, (on_ ? 0.8 : 0.4) * f); }
  hit("bigdrum", t, 0.6 * f); hit(i % 2 ? "timp2" : "timp1", t, 0.4 * f); for (let k = 1; k < h.bar; k++) { hit(k % 2 ? "hand2" : "hand1", t + k * b, 0.34 * f); if (f > 0.5) hit("hand1", t + (k + 0.5) * b, 0.2 * f); } if (i % 4 === 3) { hit("timp1", t + (h.bar - 1) * b, 0.4 * f); hit("timp2", t + (h.bar - 0.5) * b, 0.4 * f); }
  note("bass", deg(h, ch) + lo, t, h.bar * b, 0.7 * f); if (f > 0.7 || boss) { const l = i % 4 < 3 ? TUNE[i % 6][0] : 4; note("horn", deg(h, l) + up(h, 50), t, h.bar * b * 0.9, 0.75 * f); } if (boss) { note("organ", deg(h, ch) + up(h, 42), t, h.bar * b, 0.9); for (const d of [0, 4]) note("violins", deg(h, ch + d) + up(h, 60), t, h.bar * b, 0.7); if (i % 8 === 0) { hit("gong", t, 0.4); hit("swell", t + h.bar * b * 0.2, 0.2); } hit("bigdrum", t + (h.bar - 0.5) * b, 0.5); }
}

export function update(dt) {
  if (!K) return; const m = M(), now = K.ctx.currentTime, target = S.mode === "play" ? Math.max(m.fight > 0.25 ? clamp(m.fight, 0.45, 0.85) : 0, m.boss > 0.3 ? 1 : 0) : 0; place -= dt; if (place < 0) { place = 0.5; want = where(); }
  if (S.me && S.me.dead && now - deadAt < 14) { if (cue && cue.k === "dead") { nextBar = now + 9; bar = 0; heat = 0; STING.dead(now + 0.1); cue = null; } return; }
  if (nextBar < now - 1) nextBar = now + 0.25; const h0 = cur || T[want] || T.title;
  // a shrine hums the tune to itself when nothing else is playing
  if (m.holy > 0.3 && heat < 0.1 && now > hum) hum = tune(now + 0.5, h0, "cello", 1.1, 0.5 * m.holy, up(h0, 43)) + 14 + R() * 10;
  if (target > 0.3 && !wasFight) { wasFight = true; rest = 0; hit("timproll", now + 0.02, 0.35); nextBar = Math.min(nextBar, now + 0.7); }
  if (rest > 0) { rest -= dt; if (m.wonder > 0.6) rest = Math.min(rest, 9); if (want !== (cur && cur.id) && C[want]) rest = Math.min(rest, 3); if (cue) { STING[cue.k](now + 0.06, h0); cue = null; } if (rest > 0 && target < 0.3) { odd -= dt; if (odd < 0 && rest > 5) { odd = 11 + R() * 16; const h = T[want] || h0, q = any([[4, 2, 1], [4, 5, 7], [2, 4], [7, 5, 4, 2], [1, 0]]), slow = h.own === "bowl" || h.own === "glass" || h.own === "moan"; if (h.own) (slow ? [any([0, 4])] : q).forEach((d, i) => note(h.own, deg(h, safe(h, d)) + up(h, slow ? 50 : 60), now + 0.1 + i * 60 / h.bpm * any([1, 1, 1.5]), slow ? 4 : 1.2, 0.36 * (1 - 0.5 * m.near))); } return; } odd = 9 + R() * 8; nextBar = now + 0.3; bar = 0; seat(h0); }
  if (nextBar > now + 0.3) return;
  /* the bar line: everything that wants to change does it here */
  if (!cur || want !== cur.id && (bar % 2 === 0 || target > 0.3)) { const first = !cur; cur = T[want] || T.hearth; bar = 0; phrase = 0; seat(cur); if (!first) nextBar += 60 / cur.bpm; for (const w of new Set([...cur.lead, cur.bed, cur.low, cur.pluck, cur.second, ...(cur.night ? [...cur.night.lead, cur.night.bed] : [])])) if (w && !VOICES[w]) for (const n of P[w][0]) K.need(w + "_" + n, "music"); }
  const h = cur; heat = target > heat ? target : Math.max(target, heat - 0.3); if (wasFight && target < 0.1 && heat <= 0.12) { wasFight = false; heat = 0; if (!(S.me && S.me.dead)) STING.peace(nextBar, h); bar = 0; rest = 14 + R() * 20; return; }
  const b = 60 / (h.bpm * (heat > 0.12 ? clamp(132 / h.bpm, 1, h.bar === 6 ? 1.35 : 1.8) * (1 + 0.08 * m.boss) : m.night > 0.5 && h.id !== "title" ? 0.86 : 1));
  if (cue) { STING[cue.k](nextBar, h); if (cue.v >= 2 && heat < 0.12) { nextBar += h.bar * b * (cue.k === "blade" ? 4 : 2); cue = null; return; } cue = null; }
  play(h, nextBar, b, bar); nextBar += h.bar * b; bar++;
  if (bar >= 8) { bar = 0; phrase++; seat(h); if (heat < 0.12 && h.id !== "title") { const stay = m.town > 0.5 ? 4 : h.sparse ? 1 : 2; if (phrase >= stay && R() < 0.75) { phrase = 0; rest = (m.town > 0.5 ? 14 : 30) + R() * (m.town > 0.5 ? 20 : 50) * (0.6 + 0.6 * m.calm); } } }
}
/** For the tools: what is playing. */
export const now = () => ({ theme: cur && cur.id, bar, rest: +rest.toFixed(1), heat: +heat.toFixed(2) });
export { T as THEMES };
