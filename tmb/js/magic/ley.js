/* ley.js — the lie of the land: how much mana a place has, and which way it leans (MAGIC.md, section 9).
 *
 * Nobody drew a map of it. It is read off what the place already is, from the one reading of here and now that the sky
 * and the music use (mood.js): water leans to water, a height to air, night to dark. A circle of what the place leans to
 * costs less, its opposite costs more, and casting draws the place down until it has had time to fill.
 *
 * Pure: S.mood in, numbers out. */
import { S } from "../state.js"; import { ELEMENTS } from "./signs.js"; import { clamp } from "../util.js"; import { WORLD_TREE, placeById } from "../world/geo.js"; import { hotNear } from "./fields.js";

export const FAR = { f: "w", w: "f", a: "e", e: "a", l: "d", d: "l" }, LESS = 0.3, MORE = 0.15;
const lean = { f: 0, w: 0, a: 0, e: 0, l: 0, d: 0 }, CELL = 48, FILL = 45, drawn = new Map(); let rich = 1, wait = 0, most = "";
/* What was cast somewhere stays about it a while, and leans it: the third fire in a place is cheaper than the first, and water there dearer. */
const echo = new Map(), ECHO = 0.75; let here = null;
const spot = (x, z) => Math.floor(x / CELL) * 65536 + Math.floor(z / CELL), kiln = placeById.b_f;
/** How the place `me` stands in leans, 0..1 for each element. Asked twice a second. */
export function read(x, z) {
  const M = S.mood || {}, v = (k) => M[k] || 0, h = (e) => (M.el === e ? 0.35 : 0), noon = clamp(1 - Math.abs((S.clock || 12) - 12.5) / 4, 0, 1), day = 1 - v("night"), c = clamp;
  lean.f = c(h("f") * 0.7 + v("scar") * 0.6 + v("storm") * 0.45 + (hotNear(x, z, 14) ? 0.5 : 0) + c(1 - Math.hypot(x - kiln.x, z - kiln.z) / 160, 0, 1) - v("wet") * 0.3, 0, 1);
  lean.w = c(h("w") + v("water") * 0.6 + v("wet") * 0.5 + v("snow") * 0.3, 0, 1);
  lean.a = c(h("a") + v("high") * 0.55 + v("storm") * 0.45 + v("wind") * 0.25 - v("under") * 0.4, 0, 1);
  lean.e = c(h("e") + v("deep") * 0.6 + v("under") * (1 - v("town")) * 0.55 + v("high") * 0.2, 0, 1);
  lean.l = c(h("l") + v("holy") * 0.35 + day * (v("dawn") * 0.5 + noon * 0.45) * (1 - v("under") * 0.7) - v("scar") * 0.5 - v("wet") * 0.2, 0, 1);
  lean.d = c(h("d") + v("night") * 0.5 + v("scar") * 0.45 + v("under") * 0.2 + v("ruin") * 0.25, 0, 1);
  const t = Math.hypot(x - WORLD_TREE.x, z - WORLD_TREE.z);
  rich = 0.85 + 0.2 * v("wood") + 0.2 * v("holy") + 0.35 * v("scar") + 0.8 * c(1 - (t - 120) / 700, 0, 1) - 0.15 * v("town");
  most = ELEMENTS.reduce((a, b) => (lean[b] > lean[a] ? b : a), "f"); if (lean[most] < 0.3) most = ""; return lean;
}
/** 0 full .. 1 empty. */
export const spent = (x, z) => { const d = drawn.get(spot(x, z)); return d || 0; };
export function update(dt, x, z) { wait -= dt; if (wait > 0) return; const t = 0.5 - wait; wait = 0.5; read(x, z); for (const [k, v] of drawn) { const n = v * Math.exp(-t / FILL); if (n < 0.02) drawn.delete(k); else drawn.set(k, n); } for (const [k, e] of echo) { let t0 = 0; for (const q of ELEMENTS) t0 += (e[q] *= Math.exp(-t / FILL)); if (t0 < 0.02) echo.delete(k); } here = echo.get(spot(x, z)) || null; }
/** What `mana` spent here does to the place: a hundred or two leaves it thin. */
export function draw(x, z, mana, mix) { const k = spot(x, z); if (mix) { let e = echo.get(k); if (!e) echo.set(k, (e = { f: 0, w: 0, a: 0, e: 0, l: 0, d: 0 })); let t = 0; for (const q of ELEMENTS) t += Math.abs(mix[q] || 0); if (t) for (const q of ELEMENTS) { const v = (mix[q] || 0) / t, at = v < 0 ? FAR[q] : q; const n = Math.abs(v) * Math.min(0.4, mana / 90); if (n > 0) { e[at] = Math.min(ECHO, e[at] + n); e[FAR[at]] = Math.max(0, e[FAR[at]] - n); } } here = e; } drawn.set(k, clamp((drawn.get(k) || 0) + mana / (220 * rich), 0, 1)); }
const at = (k) => Math.min(1, lean[k] + (here ? here[k] : 0));
/** What the last few castings have left about: "" or an element. */
export const echoing = () => { if (!here) return ""; const e = ELEMENTS.reduce((a, b) => (here[b] > here[a] ? b : a), "f"); return here[e] > 0.25 ? e : ""; };
/** What a mixture costs here, against what the page says: 0.7 at the kindest, 1.15 at the worst. */
export function price(mix) { let p = 1, t = 0; for (const e of ELEMENTS) t += Math.abs(mix[e] || 0); if (!t) return 1; for (const e of ELEMENTS) { const v = (mix[e] || 0) / t, k = v < 0 ? FAR[e] : e, a = Math.abs(v); p -= a * at(k) * LESS; p += a * at(FAR[k]) * MORE; } return clamp(p, 1 - LESS, 1 + MORE); }
/** How quickly mana comes back to somebody standing here. */
export const flow = (x, z) => rich * (1 - 0.65 * spent(x, z));
export const strongest = () => most; export const leaning = () => lean; export const richness = () => rich;
export function clear() { drawn.clear(); echo.clear(); here = null; wait = 0; }
