/* ambience.js — the air of a place: long recordings laid over one another, and the small lives in between.
 *
 * Longlight's idea (a few wind recordings with their loudness moved by the weather), upgraded to every kind of country:
 * a bed is fetched the first time it is wanted and let go a minute after it is not; S.mood says how much of each; gusts
 * move the leaves and the wind together. On top, single sounds with a place in the world: a cock, a hammer, a wolf two
 * hills off. And the oldest trick there is: when something is near and has not shown itself, the birds stop. */
import { S, on } from "./state.js"; import { clamp, smooth } from "./util.js"; import { nearPlaces } from "./world/geo.js"; import { height } from "./world/terrain.js"; import { up as townsUp } from "./world/towns.js"; import { hear } from "./world/water.js"; import { surfNear } from "./world/sea.js";

let K = null; const R = Math.random, any = (l) => l[Math.floor(R() * l.length)];
/* name: [seconds in one turn of the loop (tools/bake-sound.py: kept less two), how loud at 1, how much of it, another bed's recording to use, how fast to turn it].
   A brook, a fall and the breakers are heard from where they are (water.js, sea.js). A fall is the rain's recording turned slowly: the same hiss, an octave of weight under it. */
const land = (m) => (1 - m.scar) * (1 - m.snow * 0.8), dry = (m) => 1 - clamp(m.wet * 1.3, 0, 0.92), day = (m) => 1 - m.night;
const BEDS = {
  bed_wood: [24, 0.5, (m) => m.wood * day(m) * dry(m) * land(m) * (m.realm === "dusk" ? 0.12 : 1) * (1 - m.town * 0.6) + m.dawn * 0.3 * dry(m) * land(m)], bed_night_wood: [22, 0.42, (m) => (m.realm === "hearth" || m.realm === "lumen" ? 1 : 0) * Math.max(m.night, m.dusk * 0.6) * Math.max(m.wood, 0.25) * dry(m) * (1 - m.town * 0.8) * land(m)],
  bed_meadow: [22, 0.34, (m) => day(m) * dry(m) * (1 - m.wood * 0.6) * (1 - m.high) * (1 - m.town * 0.75) * land(m) * (m.realm === "dusk" ? 0.3 : 1)], bed_crickets: [22, 0.42, (m) => m.night * dry(m) * (1 - m.high) * (1 - m.town * 0.55) * land(m)],
  bed_marsh: [24, 0.4, (m) => (m.realm === "tide" ? Math.max(m.water, 0.3) : m.water * 0.4) * day(m) * dry(m) * land(m) * (1 - m.town * 0.7)], bed_frogs: [24, 0.38, (m) => (m.realm === "dusk" ? 0.35 + 0.65 * Math.max(m.water, m.night) : m.water * m.night * 0.8) * (1 - m.high) * land(m) * (1 - m.town * 0.6)], bed_peepers: [18, 0.24, (m) => (m.realm === "dusk" || m.realm === "tide" ? 1 : 0) * Math.max(m.night, m.dusk) * dry(m) * (1 - m.town * 0.7)],
  bed_leaves: [22, 0.62, (m) => m.wood * (0.25 + 0.75 * m.wind) * (1 - m.snow * 0.6)], bed_wind: [24, 0.6, (m) => 0.16 + 0.5 * m.wind * (1 - m.under * 0.8) + m.snow * 0.2], bed_gale: [26, 0.8, (m) => Math.max(smooth(0.35, 1, m.high) * (0.5 + 0.5 * m.wind), m.storm * 0.4)], bed_whistle: [18, 0.42, (m) => Math.max(m.deep * 0.7, m.high * m.wind * 0.6, m.ruin * 0.35 * m.wind)],
  bed_brook: [20, 0.5, (m) => Math.max((m.zone === "shore" ? 0.12 : 1) * m.water * (1 - m.under * 0.4) * (1 - Math.min(1, surfNear() * 2)), hear().brook * (1 - hear().fall * 0.5))], bed_fall: [22, 0.95, () => hear().fall, "bed_rain", 0.56], bed_roar: [26, 0.55, () => hear().fall * hear().fall, "bed_storm", 0.7], bed_sea: [30, 0.8, (m) => Math.max((m.zone === "shore" ? m.water * 0.6 : sea), surfNear())], bed_cave: [22, 0.5, (m) => Math.max(m.zone === "cave" ? 1 : 0, m.deep * m.water * 0.5)],
  bed_market: [26, 0.5, (m) => m.town * day(m) * (m.zone === "city" ? 1 : 0.35) * (1 - m.wet * 0.6)], bed_crowd: [22, 0.36, (m) => m.town * (m.zone === "city" ? 0.8 : 0.55) * (1 - m.night * (S.clock > 22.5 || S.clock < 5 ? 0.95 : 0.4)) * (1 - m.wet * 0.4)],
  bed_rain: [22, 0.72, (m) => m.wet * (1 - m.under * 0.75) * (1 - m.snow)], bed_roof: [22, 0.5, (m) => m.wet * Math.max(m.under, m.town * 0.45) * (1 - m.snow)], bed_storm: [24, 0.75, (m) => m.storm], bed_drone: [15.5, 0.5, (m) => Math.max(m.scar, m.holy * 0.25, m.ruin * m.night * 0.4)], bed_fire: [9, 0.75, () => fireAt],
};
/* Creatures fall quiet; weather and water do not. */
const SHY = { bed_wood: 1, bed_night_wood: 1, bed_meadow: 0.8, bed_crickets: 0.9, bed_marsh: 1, bed_frogs: 1, bed_peepers: 1 };
const live = {}; let sea = 0, fireAt = 0, look = 0, tick = 0, hour = -1, out = null, veil = null, hush = 1;

/* What may be heard now and then. names, times a minute, [nearest, furthest], how high up, loudness, how far it carries. */
const wild = (m) => (1 - m.town) * land(m), farm = (m) => m.zone === "town" || m.realm === "hearth" && m.road > 0.3 && m.town > 0.05 ? 1 : 0;
const SMALL = [
  [["pecker"], (m) => 2.2 * m.wood * day(m) * wild(m) * dry(m), [18, 45], 9, 0.5, 80], [["crow1", "crow2", "crow3"], (m) => (1.2 + (m.realm === "dusk" || m.ruin > 0.3 || m.scar > 0.3 ? 4 : 0)) * day(m) * (1 - m.wet * 0.6), [22, 60], 14, 0.55, 110], [["owl1", "owl2"], (m) => 2.6 * m.night * Math.max(m.wood, m.ruin, 0.15) * dry(m) * wild(m), [20, 55], 9, 0.55, 110],
  [["wolves1", "wolves2", "wolves3"], (m) => 0.9 * m.night * wild(m) * (0.3 + m.danger), [90, 170], 4, 0.9, 330], [["howl"], (m) => 0.5 * m.night * Math.max(m.town, m.road * 0.4), [60, 120], 2, 0.5, 260], [["rooster1", "rooster2"], (m) => farm(m) * (0.4 + 7 * m.dawn) * day(m), [18, 60], 1, 0.6, 130], [["sheep1", "sheep2", "sheep3"], (m) => (farm(m) * 2.4 + (m.zone === "meadow" && m.realm !== "dusk" ? 0.5 : 0)) * day(m), [16, 60], 1, 0.45, 110], [["bark1", "bark2"], (m) => (m.zone === "town" || m.zone === "city" ? 0.9 : 0), [20, 60], 1, 0.4, 120],
  [["anvil1", "anvil2", "anvil3"], (m) => (S.clock > 7 && S.clock < 19 ? 1 : 0) * m.town * (m.realm === "stone" ? 5 : 1.8), [22, 50], 1, 0.4, 100, 6], [["forge"], (m) => (S.clock > 7 && S.clock < 19 ? 1 : 0) * m.town * (m.realm === "stone" ? 1.6 : 0.5), [24, 50], 1, 0.35, 100], [["creak1", "creak2", "creak3"], (m) => 2.4 * m.wind * Math.max(m.zone === "town" || m.zone === "city" ? (m.realm === "tide" || m.realm === "gale" || m.realm === "dusk" ? 1 : 0.25) : 0, m.ruin * 0.8), [8, 30], 3, 0.32, 60], [["flag"], (m) => 3 * m.wind * m.town, [8, 26], 7, 0.28, 50],
  [["drip1", "drip2", "drip3"], (m) => (m.zone === "cave" ? 26 : 0) + m.deep * 9 + m.under * m.wet * 12 + (m.realm === "dusk" ? 5 : 0), [3, 16], 3, 0.36, 40], [["whisper1", "whisper2"], (m) => 3 * m.scar + 1.2 * m.ruin * m.night, [4, 14], 1.6, 0.3, 40], [["wail1", "wail2"], (m) => 1.1 * m.scar + 0.5 * m.night * (m.realm === "dusk" ? 1 : 0), [70, 150], 8, 0.5, 300], [["pebbles"], (m) => 2.4 * Math.max(m.deep, m.high * 0.5), [8, 28], 9, 0.3, 60],
];
export function init(kit) { K = kit; const c = K.ctx; out = c.createBiquadFilter(); out.type = "lowpass"; out.frequency.value = 16000; veil = c.createGain(); out.connect(veil); veil.connect(K.amb); }

function bed(k, v, m) {
  let b = live[k]; const Z = BEDS[k], q = K.need(Z[3] || k); if (!q) return; const c = K.ctx, t = c.currentTime;
  if (!b) { const s = c.createBufferSource(), g = c.createGain(), L = BEDS[k][0], from = 0.12; s.buffer = q; s.loop = true; s.loopStart = from; s.loopEnd = Math.min(q.duration, from + L); s.playbackRate.value = Z[4] || 1; g.gain.value = 0; s.connect(g); g.connect(k === "bed_rain" || k === "bed_storm" || k === "bed_roof" ? veil : out); s.start(t, from + R() * L * 0.9); b = live[k] = { s, g, idle: 0 }; }
  b.g.gain.setTargetAtTime(v * BEDS[k][1], t, k === "bed_leaves" || k === "bed_wind" || k === "bed_fire" ? 0.5 : v < 0.02 ? 0.7 : 1.6); if (v < 0.012) { b.idle += 0.25; if (b.idle > 8) { b.s.stop(); b.g.disconnect(); delete live[k]; const file = Z[3] || k; if (!Object.keys(live).some((o) => (BEDS[o][3] || o) === file)) K.drop(file); } } else b.idle = 0;
}
const around = (r, h) => { const a = R() * 6.283, d = r[0] + R() * (r[1] - r[0]), c = S.cam, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d; return { x, y: Math.max(c.y - 20, height(x, z)) + h, z }; };
/** A bell counts the hour in any town: once, and three, six or more times at the quarters of the day. */
function clock(m) {
  const h = Math.floor(S.clock); if (h === hour) return; const first = hour < 0; hour = h; if (first || S.mode !== "play") return; for (const p of nearPlaces(S.cam.x, S.cam.z)) if ((p.t === "city" || p.t === "town") && Math.hypot(p.x - S.cam.x, p.z - S.cam.z) < p.r * 2.2) { const n = h % 3 ? 1 : Math.min(6, h % 12 || 6), big = p.t === "city"; for (let i = 0; i < n; i++) K.play("bell", { x: p.x, y: height(p.x, p.z) + 24, z: p.z, vol: big ? 1.1 : 0.7, reach: p.r * 3, rate: big ? (p.realm === "stone" ? 0.62 : 0.8) : 1.12, exact: 1, delay: i * 2.3 }); return; }
}
export function update(dt) {
  if (!K) return; const m = S.mood, c = S.cam; look -= dt; tick -= dt;
  if (look < 0) { look = 0.6; let far = 0; for (let i = 0; i < 8; i++) if (height(c.x + Math.cos(i * 0.785) * 130, c.z + Math.sin(i * 0.785) * 130) < -3) far += 0.125; sea = clamp(far * 1.6, 0, 1) * clamp(1 - (c.y - 4) / 80, 0, 1) * 0.6; let d = 14; for (const t of townsUp.values()) for (const f of t.fires || []) d = Math.min(d, Math.hypot(f.x - c.x, (f.y || c.y) - c.y, f.z - c.z)); fireAt = d < 14 ? Math.pow(1 - d / 14, 1.5) : 0; clock(m); }
  if (tick > 0) return; tick = 0.25; const t = K.ctx.currentTime, gust = 0.75 + 0.45 * Math.sin(S.time * 0.37) * Math.sin(S.time * 0.23 + 1.3), title = S.mode === "title", under = c.y < -0.15 && height(c.x, c.z) < c.y;
  // held breath: nearer and more dangerous, quieter
  hush = clamp(1 - m.near * (0.45 + 0.6 * m.danger) - m.fight * 0.55 - m.boss * 0.4, 0.03, 1); out.frequency.setTargetAtTime(under ? 420 : 16000 - 12200 * m.under, t, 0.25); veil.gain.setTargetAtTime(under ? 0.5 : 1 - 0.25 * m.under, t, 0.3);
  const loud = [], shyK = (k) => 1 - (SHY[k] || 0) * (1 - hush); for (const k in BEDS) { let v = clamp(BEDS[k][2](m), 0, 1) * shyK(k) * (title ? 0.55 : 1); if (k === "bed_leaves" || k === "bed_wind" || k === "bed_whistle" || k === "bed_gale") v *= gust; if (v > 0.02 || live[k]) loud.push([k, v]); }
  // eight at once is a landscape; more is a waterfall, and a phone
  loud.sort((a, b) => b[1] * BEDS[b[0]][1] - a[1] * BEDS[a[0]][1]); loud.forEach(([k, v], i) => { if (i < 8 || live[k]) bed(k, i < 8 ? v : 0, m); });
  if (title) return; for (const [names, rate, r, h, vol, reach, times] of SMALL) { const n = rate(m) * hush; if (n > 0 && R() < n / 60 * 0.25) { const p = around(r, h), k = any(names), c_ = times ? 2 + Math.floor(R() * times) : 1; for (let i = 0; i < c_; i++) K.play(times ? any(names) : k, Object.assign({ vol: vol * (times ? 0.7 + R() * 0.4 : 1), reach, delay: i * 0.62 }, p)); } }
}
on("noticed", () => { hush = 0.03; });
export const now = () => Object.fromEntries(Object.entries(live).map(([k, b]) => [k, +b.g.gain.value.toFixed(3)]));
