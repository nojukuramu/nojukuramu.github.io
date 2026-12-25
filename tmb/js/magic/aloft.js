/* aloft.js — the air as matter: what magic does to the sky (MAGIC.md, section 17).
 *
 * Five numbers and a wind. Rain, cloud and fog are not among them: they are what the air cannot hold, and are worked out. Everything that burns, steams, freezes
 * or blows gives a little of itself to the air it is in, and the rest when it ends, by substance() and by how high up it is. Nothing here has heard of a spell,
 * and nothing anywhere asks for rain. Warm the low air and it rises; what it carries up is water; put something cold up there for the water to gather on, and
 * it comes down. In that order. In the other order there is nothing up there yet for the cold to work on.
 *
 *   low   water in the air you stand in              high  water in the air overhead
 *   tilt  how unsteady it is, in degrees: warm below or cold above raises it, warm above or cold below lowers it
 *   seed  things for a drop to form on: frost, dust  volt  charge pulled apart; at 1 it lets go
 *   gust  wind that magic has added
 *
 * Two skies are kept: the one there is, and the one there would have been. What the weather shows is the day's own (sky.js, KINDS) and the difference between
 * them on top, so a day nobody has touched looks exactly as it is written there. One sky, 140 m across, over whoever last did something to it.
 *
 * Pure: S in, numbers out. sky.js reads look(); nothing here touches S.weather. */
import { S, emit } from "../state.js"; import { substance } from "./substance.js"; import { blast } from "./parcels.js"; import { conduct, covered } from "./nature.js"; import * as fields from "./fields.js"; import { shapeOf } from "./outline.js"; import { realmAt } from "../world/geo.js"; import { newTrace } from "../world/brush.js"; import { clamp, smooth } from "../util.js";

export const P = {
  LID: 4, MOIST: 6, LATENT: 8,    // tilt it takes to lift ordinary air; how much easier wet air goes up; heat a cloud gives back as it forms, which keeps a storm going
  LIFT: 0.07, NEED: 0.8,          // share of the low water that goes up in a second at full lift; cloud that must gather before it rains with nothing to form on
  DRY: 0.1, DAMP: 0.5,            // how full the low air must be before any rain lands, and before all of it does
  BELOW: 14, ABOVE: 28,           // degrees of tilt that double what the low air holds, and halve what the high air does
  SINK: 0.3, FALL: 0.015, BLOW: 0.03, // how fast a cloud comes down that nothing holds up; water a second that full rain takes out of the sky; share of a cloud a strong wind carries off
  RUB: 0.11, TAU: 90, FADE: 10,   // how fast ice and rain rubbing past each other part the charge; seconds for the day to have its way again, and for seeds to thin
  HEAT: 0.9, WET: 0.035, SEED: 0.25, DUST: 0.12, VOLT: 0.085, KETTLE: 0.012, // what one mana of it does; and what a fire on a lake boils off
  WIDE: 140, EDGE: 260, OWED: 0.035, MEND: 1440 // metres; what a second of called rain takes from the land upwind; seconds to mend
};
/** What each kind of day is made of. Rain and cloud are not in the table: they come out of it. */
export const AIRS = {
  cloudless: { low: 0.35, high: 0.2, tilt: -1 }, clear: { low: 0.6, high: 0.34, tilt: 0 }, cloudy: { low: 0.7, high: 0.5, tilt: 0 }, overcast: { low: 0.75, high: 0.78, tilt: -1 },
  mist: { low: 0.92, high: 0.39, tilt: -3 }, fog: { low: 1.05, high: 0.52, tilt: -5 }, haze: { low: 0.5, high: 0.3, tilt: -3 }, wind: { low: 0.55, high: 0.41, tilt: 0 },
  drizzle: { low: 0.95, high: 1.06, tilt: -3, seed: 0.6 }, rain: { low: 0.95, high: 1.11, tilt: -3, seed: 0.7 }, storm: { low: 1.1, high: 1.3, tilt: 5, seed: 0.8 },
  sunshower: { low: 0.9, high: 0.83, tilt: -1, seed: 1 }, snowfall: { low: 0.8, high: 1.03, tilt: -2, seed: 1 }, glimmer: { low: 0.55, high: 0.27, tilt: -2 }
};
const NUM = ["low", "high", "tilt", "seed", "volt", "gust"], fresh = (d) => Object.assign({ low: 0.6, high: 0.34, tilt: 0, seed: 0, volt: 0, gust: 0 }, d);
const holdsLow = (s) => Math.pow(2, s.tilt / P.BELOW), holdsHigh = (s) => 0.5 * Math.pow(2, -s.tilt / P.ABOVE);

/** What there is to see of an air: cloud that hangs (c), lift, rain and what of it the dry air drinks, fog, and how much of the sky is covered. */
export function read(s) {
  const c = Math.max(0, s.high - holdsHigh(s)), fog = Math.max(0, s.low - holdsLow(s)), lift = clamp((s.tilt - P.LID + P.MOIST * (s.low - 0.6) + P.LATENT * c) / 6, -0.3, 1.5), up = Math.max(0, lift);
  const need = P.NEED * (1 - 0.75 * Math.min(1, s.seed)) + 0.5 * Math.max(0, s.seed - 1.2); // too many seeds share the water out too fine to fall
  const fall = clamp(3 * (c - need) * (1 + 0.8 * up), 0, 1), lost = fall * (1 - smooth(P.DRY, P.DAMP, s.low / holdsLow(s)));
  return { c, lift, fall, lost, rain: fall - lost, fog: clamp(fog * 5, 0, 1), cloud: clamp(smooth(0.3, 1.05, s.high / holdsHigh(s)) * 0.65 + Math.min(0.35, c * 0.9), 0, 1) };
}
/* What an air does to itself in a second: it rises and carries water up, sinks when nothing holds it, rains, and is chilled by what dries on the way down. */
function tends(s, d, usual) {
  const up = Math.max(0, d.lift), F = P.LIFT * up * s.low, sink = s.high > usual ? P.SINK * Math.max(0, d.c - 0.2 - up) : 0, R = P.FALL * d.fall, L = P.FALL * d.lost, off = s.high * Math.min(1.5, s.gust) * P.BLOW;
  return [sink + L - F, F - sink - R - off, -6 * F - 28 * L]; // going up spends the tilt
}
/** Time passing in an air that `day` is trying to have back. A day is what it is because as much comes into it as goes out, so one left alone does not move.
 * Returns what read() saw, with `strike` when the charge lets go. */
export function step(s, day, dt) {
  const d = read(s), up = Math.max(0, d.lift), T = tends(s, d, day.high), N = tends(day, read(day), day.high); s.low = Math.max(0, s.low + (T[0] - N[0]) * dt); s.high = Math.max(0, s.high + (T[1] - N[1]) * dt); s.tilt += (T[2] - N[2]) * dt;
  s.volt += (P.RUB * up * Math.min(d.c, 0.35) * Math.min(1, s.seed + Math.max(0, up - 0.5)) * (0.1 + d.fall) - s.volt / (5 + 55 * Math.min(1, d.c / 0.2))) * dt; d.strike = s.volt > 1; if (d.strike) s.volt -= 0.7;
  const wet = 1 + 3 * Math.max(0, up - Math.max(0, read(day).lift)); for (const n of ["low", "high", "tilt"]) s[n] += (day[n] - s[n]) * (1 - Math.exp(-dt / P.TAU * (n === "low" ? wet : 1))); // air drawn up is made good from round about
  s.seed = Math.max(day.seed || 0, s.seed * Math.exp(-dt / P.FADE * (1 - Math.min(0.8, 3 * d.fall)))); s.gust *= Math.exp(-dt / 20); return d;
}

/* How much of a thing the air can get at. A lump keeps itself to itself, which is why one great orb is a poor way to change the weather. */
const SKIN = { mist: 1, pillar: 0.9, breath: 0.8, noose: 0.6, dome: 0.6, serpent: 0.5, wall: 0.3, figure: 0.3, edge: 0.2, orb: 0.15, lance: 0.05, wheel: 0.05, fangs: 0.1 };
/** `m` mana of a substance goes into an air, `up` metres above the ground. */
export function give(s, x, m, up, over) {
  const g = smooth(8, 28, up), soft = 1 / (1 + (s.tilt / 8) ** 2), H = (x.heat - x.cold) * m * P.HEAT;
  s.tilt += H * (1 - g) * soft; if (H > 0) { s.tilt -= H * g * soft; if (over) s.low += H * (1 - g) * P.KETTLE; }
  else { const c = -H * g, v = Math.min(c, Math.max(0, 6 - s.tilt)); s.tilt += v; s.tilt -= (c - v) * 0.35 * soft; s.gust = Math.min(3, s.gust + (c - v) * 0.05); } // cold up there tilts the air a little; more of it than that only falls, as a squall
  s.gust = Math.min(3, s.gust + x.push * m * 0.05 * g);
  const w = (x.steam + x.fog * 0.5 + 0.15 * x.wet - x.dry) * m * P.WET; s.high = Math.max(0, s.high + w * g); s.low = Math.max(0, s.low + w * (1 - g)); // water that flows falls; water in air stays
  s.seed = Math.min(3, s.seed + (x.cold * P.SEED + x.dust * P.DUST) * m * g); s.volt += x.charge * m * P.VOLT * g * Math.min(1, Math.max(0, s.high - holdsHigh(s)) / 0.2); // with no cloud there is nothing to keep it apart in
}

/* ---------------------------------------------------------------
   The one over your head
   --------------------------------------------------------------- */
let W = null, kind = "", day = fresh(), acc = 0, said = "", leader = null, owed = 0; const TR = newTrace(), FIRE = substance({ f: 1 }), BOLT = substance({ f: 1, a: 1 });
export const sky = { x: 0, z: 0, s: fresh(), was: fresh(), see: read(fresh()), saw: read(fresh()) };
export function setWorld(w) { W = w; clear(); }
export function clear() { kind = ""; sky.s = fresh(AIRS.clear); sky.was = fresh(AIRS.clear); sky.see = read(sky.s); sky.saw = read(sky.was); said = ""; leader = null; acc = 0; }
/** How dry somebody else's rain has left a land, 0..1. Kept with the journey (hero.js). */
export const parched = (realm) => (S.dry && S.dry[realm]) || 0;
function today() {
  const k = S.weather && AIRS[S.weather.kind] ? S.weather.kind : "clear", p = parched(realmAt(sky.x, sky.z)), n = fresh(AIRS[k]); n.low *= 1 - 0.35 * p; n.high *= 1 - 0.35 * p;
  if (k !== kind) { if (kind) for (const a of [sky.s, sky.was]) for (const q of ["low", "high", "tilt", "seed"]) a[q] = q === "tilt" ? a[q] + n[q] - day[q] : Math.max(0, a[q] + n[q] - day[q]); else { sky.s = fresh(n); sky.was = fresh(n); } kind = k; } day = n;
}
/** How far the sky is from what it would have been, 0 for not at all. */
export const moved = () => { const a = sky.s, b = sky.was; return Math.abs(a.low - b.low) + Math.abs(a.high - b.high) + Math.abs(a.tilt - b.tilt) / 10 + Math.abs(a.seed - b.seed) * 0.2 + Math.abs(a.gust - b.gust) * 0.1 + Math.abs(a.volt - b.volt) * 0.5; };
/* The sky is where somebody is working on it. While one is being worked on, what is done far off goes unnoticed. */
function over(x, z) {
  const d = Math.hypot(x - sky.x, z - sky.z); if (d > 200 && moved() < 0.12) { sky.x = x; sky.z = z; sky.s = Object.assign({}, sky.was); return true; } return d < P.WIDE;
}
/** A thing gives itself to the air: a tenth a second while it lasts, which is what the bill calls lasting; and `rest`, when it ends. */
export function breathe(p, dt, rest) {
  const s = p.s; if (p.late || !W) return; const wide = (SKIN[p.form] || 0.2) * (p.N.fig ? shapeOf(p.N).skin : 1), solid = s.frozen ? 0 : clamp(s.rigid, 0, 1), m = (rest == null ? p.q * 0.1 * dt : rest) * Math.min(1.4, wide) * Math.min(1.3, Math.cbrt(10 / Math.max(1, p.q))) * (1 - 0.95 * solid);
  if (!(m > 0) || !over(p.x, p.z) || covered(p)) return; const g = W.height(p.x, p.z), w = W.water ? W.water(p.x, p.z) : null; give(sky.s, s, m, p.y - Math.max(g, w == null ? g : w), w != null && w > g + 0.05);
  const k = Math.min(0.3, m * 0.03); sky.x += (p.x - sky.x) * k; sky.z += (p.z - sky.z) * k; // and it is thickest over where the work is, so whoever builds a cloud has some say in what is under it
}
/** What was kept inside somebody until its time was out, and nobody took up. */
export function vent(b, s, q) { if (q > 0.3 && W && over(b.x, b.z) && !covered(b)) give(sky.s, s, q * 0.5, b.y - W.height(b.x, b.z), false); }
/** Ground that burns warms the air like anything else: `n` patches of it. */
export function smoulder(x, z, n, t) { if (n && over(x, z)) give(sky.s, FIRE, Math.min(12, n) * 0.12 * t, 0, false); }
/** Is there charge up there to be had? And: it has been had. */
export const charged = () => sky.s.volt > 0.35; export const tap = () => { sky.s.volt = Math.max(0, sky.s.volt - 0.7); };

export function update(dt) {
  if (leader && (leader.t -= dt) <= 0) { const l = leader; leader = null; fall(l.x, l.z); }
  acc += dt; if (acc < 0.25) return; const t = Math.min(1, acc); acc = 0; if (S.me && !(moved() > 0.05)) { sky.x = S.me.x; sky.z = S.me.z; } today(); // the day's own weather is wherever you are
  sky.see = step(sky.s, day, t); sky.saw = step(sky.was, day, t); if (sky.see.strike && S.net.role !== "guest" && !leader) lead();
  if (S.dry) { for (const k in S.dry) if ((S.dry[k] -= t / P.MEND) <= 0) delete S.dry[k]; const more = sky.see.rain - sky.saw.rain; if (more > 0.05) { owed += more * t; if (owed > 1) { const u = S.weather.wind || [1, 0], l = Math.hypot(u[0], u[1]) || 1, r = realmAt(sky.x - u[0] / l * 1200, sky.z - u[1] / l * 1200); S.dry[r] = Math.min(1, (S.dry[r] || 0) + owed * P.OWED); owed = 0; } } } // it was going to fall on somebody else
  tell();
}
/* One line, once, as each thing begins. */
function tell() {
  const a = sky.see, b = sky.saw, m = moved(); let now = ""; if (m < 0.08) { said = ""; return; }
  if (sky.s.volt > 0.6 && sky.was.volt < 0.4) now = "volt"; else if (a.rain > b.rain + 0.12) now = "rain"; else if (b.rain > 0.15 && a.rain < b.rain * 0.4) now = "dry"; else if (a.cloud > b.cloud + 0.2) now = "cloud"; else if (b.cloud > 0.5 && a.cloud < b.cloud - 0.25 || b.fog > 0.3 && a.fog < b.fog * 0.4) now = "clear"; else if (a.fog > b.fog + 0.35) now = "fog";
  if (now && !said.includes(now)) { said += now + " "; if (S.me && Math.hypot(S.me.x - sky.x, S.me.z - sky.z) < P.EDGE) emit("skyTurns", now); }
}
/** The day's own weather `K`, and what has been done to it, seen from here. */
export function look(K, x, z) {
  const w = smooth(P.EDGE, P.WIDE, Math.hypot(x - sky.x, z - sky.z)) * clamp(moved() * 12 - 0.2, 0, 1), a = sky.see, b = sky.saw, on = (v, n, m) => { const to = n <= m ? v * (m > 1e-3 ? n / m : 1) : v + (n - m) * (1 - v) / Math.max(0.05, 1 - m); return clamp(v + (to - v) * w, 0, 1); };
  return { fall: on(Math.max(K.rain, K.snow || 0), a.rain, b.rain), cloud: on(K.cloud, a.cloud, b.cloud), over: on(K.over || 0, smooth(0.75, 1, a.cloud), smooth(0.75, 1, b.cloud)), fog: on(K.fog || 0, a.fog, b.fog), blow: clamp((K.blow || 0) + sky.s.gust * 0.35 * w, 0, 1), storm: clamp(Math.max(0, sky.s.volt - sky.was.volt) * 1.4, 0, 1) * w };
}

/* ---------------------------------------------------------------
   Where it strikes
   --------------------------------------------------------------- */
/* What stands highest for how near it is. A tree, a tower, a wall you raised, or you on a ridge: nobody is looked for. */
function tallest(x, z, r, more) {
  const base = W.height(x, z); let best = { x, z, y: base }, top = 0; const tall = (X, Y, Z) => { const v = 3 * (Y - base) - Math.hypot(X - x, Z - z); if (v > top) { top = v; best = { x: X, z: Z, y: Y }; } };
  for (const b of S.bodies) if (!b.dead && !b.ghost && b.kind !== "thing" && Math.hypot(b.x - x, b.z - z) < r && !covered(b)) { let c = 0; for (const v of b.virt || []) c += substance(v.mix).charge * v.q; tall(b.x, b.y + (b.h || 1.8) + Math.min(6, c * 0.15), b.z); } // a current kept in you counts as height
  for (let i = 0; i < more; i++) { const a = Math.random() * 6.283, d = r * Math.sqrt(Math.random()), X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; W.trace(X, base + 90, Z, X, base - 20, Z, 0.1, 0.1, 0.1, TR); if (TR.fraction < 1) tall(X, TR.y, Z); }
  return best;
}
/* The air says where, a moment before. */
function lead() { const a = Math.random() * 6.283, d = (moved() > 0.3 ? 35 : 170) * Math.sqrt(Math.random()), at = tallest(sky.x + Math.cos(a) * d, sky.z + Math.sin(a) * d, 40, 14); foretell(at.x, at.z, at.y); }
export function foretell(x, z, y) { leader = { x, z, t: 1.1 }; emit("leader", x, y == null ? W.height(x, z) + 1 : y, z); }
/** It comes down: charge, and as real as anybody's. It has no friends. */
export function fall(x, z) {
  const at = tallest(x, z, 5, 6), by = { x: at.x, y: at.y, z: at.z, h: 1, team: 9, kind: "wild", virt: [] }; emit("thunder", at.x, at.z, at.y);
  conduct({ s: BOLT, q: 14, team: 9, by, N: {}, out: 1, x: at.x, y: at.y, z: at.z }, at.x, at.z, null); fields.soak(at.x, at.z, 1.5, FIRE, 6, null); blast(at.x, at.y, at.z, 2.4, BOLT, 13, { by: null, out: 1, m: 3 });
}
/** The host's sky, for a guest standing under it. */
export const pack = () => [Math.round(sky.x), Math.round(sky.z), ...NUM.map((k) => Math.round(sky.s[k] * 100) / 100), ...NUM.slice(0, 5).map((k) => Math.round(sky.was[k] * 100) / 100)];
export function unpack(l) { if (!Array.isArray(l) || l.length !== 13 || !l.every((v) => typeof v === "number" && isFinite(v))) return; today(); sky.x = l[0]; sky.z = l[1]; NUM.forEach((k, i) => { sky.s[k] = clamp(l[2 + i], k === "tilt" ? -60 : 0, k === "tilt" ? 60 : 6); if (i < 5) sky.was[k] = clamp(l[8 + i], k === "tilt" ? -60 : 0, k === "tilt" ? 60 : 6); }); }
