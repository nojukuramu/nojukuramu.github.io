/* nature.js — what happens to magic after it is made (MAGIC.md, section 8).
 *
 * The page works out what a mixture is on the day it is drawn. Out in the world it goes on being matter: it has a
 * temperature that is its own, which the air, the rain, the snow, a fire and other magic all pull at, and when that
 * crosses a line the stuff changes. Lava crusts into stone, an ice wall slumps into water, water thrown on a mountain
 * arrives as ice. And two magics that touch are poured together: the mixture is worked out by substance(), the same
 * sum the page does, so whatever can be drawn in one circle can be made out of two.
 *
 * `p.warm` is how many degrees a parcel is from what its mixture alone would be. Nothing here names a spell.
 *
 * Pure: parcels in, parcels changed. It and parcels.js hold hands: each only calls the other while the game runs. */
import { S, emit } from "../state.js"; import { substance, blend } from "./substance.js"; import { drop, raise, spawnCloud, blast, parcels, lost } from "./parcels.js"; import { shapeOf } from "./outline.js"; import { touch } from "./react.js"; import * as fields from "./fields.js"; import { newTrace } from "../world/brush.js"; import { clamp } from "../util.js";

const TURN = 0.2, RAIN = { w: 1 }, TR = newTrace();
let W = null; export const setWorld = (w) => { W = w; };
/** How warm the air is, in degrees. The world says; a flat test world is a mild afternoon. */
export const clime = (x, z) => (W && W.clime ? W.clime(x, z) : 18);
/** Is there anything over this spot, within a house's height? */
export const roofed = (x, y, z) => { if (!W || !W.trace) return false; W.trace(x, y + 0.6, z, x, y + 13, z, 0.05, 0.05, 0.05, TR); return TR.fraction < 1; };
/** How hard it rains on a thing: none under a roof, and it is asked of the thing and not of whoever is looking. */
function rainOn(p) { const v = S.weather ? S.weather.rain : 0; return v > 0.05 && !covered(p) ? v : 0; }
/** Is this thing, or this person, under a roof? Remembered most of a second. What stands is asked from its own top. */
export function covered(p) { if (!(p.roofT > S.time)) { p.roofT = S.time + 0.7; let y = p.y; if (p.brushes) for (const b of p.brushes) y = Math.max(y, b.max[1]); p.roof = roofed(p.x, y, p.z); } return p.roof; }
/** What a parcel weighs against a change: much of a dense thing is slow to warm and slow to cool. */
const holds = (p) => Math.max(1.5, p.q * Math.max(0.3, Math.sqrt(p.s.dens)));
const matter = (m) => Math.max(0, m.f) + Math.max(0, m.w) + Math.max(0, m.a) + Math.max(0, m.e) + Math.max(0, -m.f);

/** Heat (or cold) goes into a parcel: `q` mana of a substance at work on it. */
export function warmBy(p, s, q) { if (s.heat > 0.02 || s.cold > 0.02) p.warm = clamp((p.warm || 0) + (s.heat * 150 - s.cold * 110) * q / holds(p), -1300, 1300); }

/** A little time out of doors. Called for every living parcel; most of it is done five times a second. */
export function weather(p, dt) {
  const s = p.s, N = p.N, w = S.weather;
  if (p.late) return; // what has not arrived yet is held apart by mana, and nothing gets in
  // a cloud goes where the wind goes, when there is a wind to speak of
  if (w && w.blow > 0.05 && N.form === "mist" && !p.follow && !N.path && !N.orbit && s.dens < 0.7) { const k = 1.9 * w.blow * (w.gust || 1) * (1 - s.dens) * dt; p.x += w.wind[0] * k; p.z += w.wind[1] * k; }
  p.turn = (p.turn || 0) + dt; if (p.turn < TURN) return; const t = p.turn; p.turn = 0;
  const m = matter(s.mix); if (m < 0.15) return;
  const rain = rainOn(p), air = clime(p.x, p.z), hot = s.T > air; let warm = p.warm || 0;
  // mana keeps a thing at its own heat fairly well; hard weather gets in
  const rate = 4.5 * (1 + (hot ? 8 * rain + Math.max(0, -air) / 2.5 : Math.max(0, air - 30) / 3)) * (1 + Math.hypot(p.vx, p.vy, p.vz) / 12) * m * (p.N.fig ? shapeOf(p.N).skin : 1) / clamp(Math.cbrt(p.q / 10), 0.6, 3), d = air - s.T + Math.round(warm / 10) * 10 - warm; // substance() counts in tens; this must not
  warm += clamp(d, -rate * t, rate * t);
  if (s.T < 500 && !s.molten && s.heat < 0.3) { const c = fields.at(p.x, p.z); if (c && (c.burn > 0 || c.hot > 0) && p.y - c.y < p.r + 1.6) warm += 150 * t / Math.max(0.6, Math.cbrt(p.q / 10)); }
  p.warm = clamp(warm, -1300, 1300);
  if (dusty(p)) { const c = fields.at(p.x, p.z); if (c && (c.burn > 0 || c.hot > 0) && p.y - c.y < p.r + 2) { flashover(p, null); return; } }
  if (rain) {
    if (s.heat > 0.1) p.q *= Math.exp(-0.16 * rain * s.heat * t);
    else if (s.wet > 0.3) p.q = Math.min(p.q0 * 1.5, p.q * (1 + 0.05 * rain * t));
    if (s.heat < 0.1 && s.dust > 0.25 && p.mix.w < 0.34) p.mix = blend(p.mix, 1, RAIN, 0.12 * rain * t); // rain lays the dust, and what it lays is mud
  }
  settle(p);
}
/** Work out what a parcel is now. If that is something else than it was, it behaves as something else from here on. */
export function settle(p) {
  const was = p.s, s = substance(p.mix, p.warm); if (s === was) return;
  p.s = s; p.m = Math.max(0.2, p.q * s.dens);
  if (s.name === was.name && s.rigid > 0.32 === was.rigid > 0.32) return;
  emit("turned", p, was);
  if (p.form !== "wall" && p.form !== "pillar") { if (was.molten && s.rigid > 0.32 && p.form === "mist") p.life = Math.min(p.life, p.age + 1.5); return; }
  if (s.rigid > 0.32) { if (!p.brushes) raise(p); return; }
  if (was.rigid <= 0.32) return;
  // what stood up because it was hard lies down when it is not
  drop(p); fields.soak(p.x, p.z, p.r, s, p.q * 0.5, p.by, p.y);
  p.form = "mist"; p.N = Object.assign({}, p.N, { form: "mist", hold: true }); p.hold = true; p.y += 0.3; p.life = Math.min(p.life, p.age + (s.molten ? 6 : 2.5));
}

/* ---------------------------------------------------------------
   Two magics, poured together
   --------------------------------------------------------------- */
const loose = (p) => !p.late && p.form !== "dome" && !p.follow && !p.brushes && !p.N.orbit && !p.N.absorb && !p.N.bare && !["breath", "noose", "fangs"].includes(p.form);
/** Would these two make a third thing? Its substance if so. Two that only make more of one of themselves stay apart. */
export function brew(a, b) {
  if (!loose(a) || !loose(b)) return null;
  const c = substance(blend(a.mix, a.q, b.mix, b.q), ((a.warm || 0) * a.q + (b.warm || 0) * b.q) / (a.q + b.q));
  return c.name === a.s.name || c.name === b.s.name || c.nul > 0.2 ? null : c;
}
/** What is flying keeps its flight if it is heavy enough to carry the other off, and is caught in it if it is not (a bolt
 * in a rain cloud); of two that hang, the larger keeps its place. Whoever put in more owns it. */
export function fuse(a, b, s) {
  const fly = (p) => !p.hold && Math.hypot(p.vx, p.vy, p.vz) > 1, fa = fly(a), fb = fly(b), k = fa !== fb ? ((fa ? a.m > b.m * 0.6 : b.m <= a.m * 0.6) ? a : b) : a.q >= b.q ? a : b, o = k === a ? b : a, was = k.s, q = k.q + o.q * 0.9, lead = o.q > k.q ? o : k;
  const m = q * s.dens, mk = Math.max(0.2, k.m), mo = Math.max(0.2, o.m);
  if (fly(k)) { const g = 1 / (mk + mo); for (const v of ["vx", "vy", "vz"]) k[v] = (k[v] * mk + (o.hold ? 0 : o[v]) * mo) * g; }
  else { const f = o.q / (k.q + o.q); k.x += (o.x - k.x) * f; k.z += (o.z - k.z) * f; }
  k.warm = ((k.warm || 0) * k.q + (o.warm || 0) * o.q) / (k.q + o.q); k.mix = s.mix; k.s = s; k.r *= Math.min(1.8, Math.cbrt(q / Math.max(0.5, k.q))); k.q = q; k.q0 = Math.max(k.q0, q); k.m = Math.max(0.2, m);
  k.life = Math.max(k.life, k.age + Math.min(12, o.life - o.age)); k.hits.clear(); k.by = lead.by; k.team = lead.team; k.out = (k.out * k.q + o.out * o.q) / (k.q + o.q);
  k.N = Object.assign({}, k.N, { kids: [...k.N.kids, ...o.N.kids], burst: Math.max(k.N.burst || 0, o.N.burst || 0), mercy: k.N.mercy && o.N.mercy });
  o.state = "gone"; drop(o); emit("turned", k, was); emit("fused", k, was, o.s);
}

/* ---------------------------------------------------------------
   Air that burns, and air that rises
   --------------------------------------------------------------- */
/** A hanging cloud of dry dust. */
export const dusty = (p) => p.form === "mist" && p.s.dust > 0.3 && p.s.wet < 0.12 && p.s.T < 200 && p.q > 1.5;
const FLASH = { f: 0.8, a: 0.2 };
/** All of a dust cloud, at once. by: whoever's fire it was answers for it; a fire in the grass is whoever made the dust's. */
export function flashover(p, spark) {
  const q = p.q * 1.3 + (spark ? spark.q * 0.4 : 0), who = spark || p; lost(p); emit("ended", p, false); emit("flashover", p.x, p.y, p.z, p.r);
  blast(p.x, p.y, p.z, Math.max(p.r * 1.15, 1.5 + Math.cbrt(q)), substance(FLASH), q, { by: who.by, out: who.out, mercy: p.N.mercy && who.N.mercy, m: 14 });
}
/** How hard the air rises here, m/s²: over burning ground, over lava, through anything hot that hangs. For whoever has a sail. */
export function updraught(x, y, z) {
  let v = 0; for (const c of fields.cells.values()) if (c.burn > 0 || c.hot > 0) { const d = Math.hypot(c.x - x, c.z - z), h = y - c.y; if (d < 5 && h > -1 && h < 26) v += (c.hot > 0 ? 1.1 : 0.7) * (1 - d / 5) * (1 - h / 26); }
  for (const p of parcels) if (p.state === "live" && p.s.heat > 0.15 && (p.hold || p.form === "mist" || p.form === "pillar")) { const d = Math.hypot(p.x - x, p.z - z), h = y - p.y, R = p.r + 3; if (d < R && h > -1 && h < 24) v += p.s.heat * Math.min(p.q, 40) * 0.3 * (1 - d / R) * (1 - h / 24); }
  return Math.min(16, v * 2.2);
}

/* ---------------------------------------------------------------
   Magic and the ground, the water and what stands in it
   --------------------------------------------------------------- */
/** Charge that comes down somewhere wet goes through all of it, and into whoever is standing there. */
export function conduct(p, x, z, skip) {
  const pool = fields.wetFrom(x, z); if (!pool) return;
  const n = pool.length, q = p.q * 0.75 / Math.max(1, Math.sqrt(n / 6)); emit("charged", pool, p.s);
  for (const b of S.bodies) {
    if (b.dead || b.ghost || b === skip || (b.team === p.team && b !== p.by && b.kind !== "thing")) continue;
    const c = pool.find((k) => Math.abs(b.x - k.x) < fields.CELL / 2 + 0.2 && Math.abs(b.z - k.z) < fields.CELL / 2 + 0.2); if (!c || c.ice || b.y - Math.max(c.y, c.w == null ? -99 : c.w) > 0.7) continue;
    if (b === p.by && p.N.mercy) continue;
    b.st.wet = Math.max(b.st.wet, 0.6); touch(b, p.s, q * (b === p.by ? 0.35 : 1), { from: p.by, mult: b === p.by ? 1 : p.out, mercy: p.N.mercy, magic: true });
  }
}
/** Something came down in deep water, or on wet or burning ground. */
export function plunge(p) {
  const s = p.s, c = fields.at(p.x, p.z), deep = c && !c.ice && fields.deep(c), wet = deep || (c && c.wet > 0.35);
  if (s.charge > 0.3) conduct(p, p.x, p.z, null);
  if (s.heat * p.q > 2.5 && wet) steamAt(p.x, Math.max(p.y, deep ? (c.w || 0) + 0.5 : p.y), p.z, Math.min(16, s.heat * p.q * (deep ? 0.8 : 0.5)), p);
  else if (s.wet * p.q > 2.5 && c && (c.burn > 0 || c.hot > 0)) steamAt(p.x, p.y + 0.4, p.z, Math.min(14, s.wet * p.q * 0.6), p);
}
export const steamAt = (x, y, z, q, p) => spawnCloud({ f: 0.4, w: 0.6 }, x, y, z, q, p, 4);
