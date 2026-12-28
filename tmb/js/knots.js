/* knots.js — where the sealed things stand. Sums only, like strewn.js, so a tool can walk the map with it.
 *
 * One to a square of two hundred and sixty metres wherever there is level ground for it, off the road and out of everybody's yard.
 * What kind it is follows the lie of the land (hiding wants trees, a race wants a slope, a sign in the air wants a view) and how
 * hard it is follows how bad the country is. Nothing here changes: a lock you left half done is where you left it. */
import * as geo from "./world/geo.js"; import * as streams from "./world/streams.js"; import * as rail from "./world/railroute.js"; import { KINDS } from "./riddles.js"; import { mulberry, hash2, hashStr, clamp, TAU } from "./util.js";

export const SQUARE = 260;
/** Metres each needs, and whether it brings a floor of its own. */
export const ROOM = { lamps: 5.6, order: 5.6, bells: 5.4, gaze: 6, beam: 8.2, chant: 5.6, wisp: 4, race: 3.6, glyphs: 5.6, channels: 6.2, steps: 6.6, toggles: 5.2, eye: 4, pairs: 5.6, dials: 4.6, block: 7, strays: 4, lanterns: 6, plates: 6.2 }, FLOOR = { beam: 1, channels: 1, steps: 1, block: 1, pairs: 1, toggles: 1, plates: 1, chant: 1, bells: 1 };
const WANTS = { strays: (c) => c.tree > 0.12, eye: (c) => c.tree < 0.45, lanterns: (c) => c.tree < 0.6 };
const PAD = { tree: 480, city: 1.6, town: 1.4, village: 1.35, nest: 1.3 };
export function clearOf(x, z, r) { if (geo.roadDist(x, z) < 5 + r || streams.streamDist(x, z) < 3 + r || rail.railDist(x, z) < 8 + r) return false; for (const p of geo.nearPlaces(x, z)) { const q = PAD[p.t], lim = q > 9 ? q : p.r * (q || 1.1) + 6; if (Math.hypot(p.x - x, p.z - z) < lim + r) return false; } return geo.ravine(x, z) < 0.6; }
const SOFT = new Set(["flower", "fern", "reed", "pebbles", "fungi", "bone", "tuft"]), LOW = new Set(["stump", "log", "rock", "boulder", "bush"]), grown = new Map();
function plants(i, j) { const k = i * 4096 + j; let l = grown.get(k); if (!l) { if (grown.size > 160) grown.clear(); grown.set(k, (l = geo.flora(i, j))); } return l; }
/** Everything with a trunk or a face to it within r: [kind, x, z, size]. */
export function standing(x, z, r) { const C = geo.CHUNK, o = []; for (let i = Math.floor((x - r) / C); i <= Math.floor((x + r) / C); i++) for (let j = Math.floor((z - r) / C); j <= Math.floor((z + r) / C); j++) for (const f of plants(i, j)) if (!SOFT.has(f[0]) && Math.hypot(f[1] - x, f[2] - z) < r + (geo.girth(f) || (LOW.has(f[0]) ? 0.4 : 0.6 + f[3] * 0.4))) o.push(f); return o; }
const kept = new Map();
/** The sealed thing in square (i, j), or null: { id, k, h, x, z, a, seed, realm, lvl }. */
export function knotAt(i, j) {
  const key = i * 4096 + j; let s = kept.get(key); if (s !== undefined) return s; s = null; if (kept.size > 6000) kept.clear(); const R = mulberry(Math.floor(hash2(i, j, 60607) * 1e9));
  // the kind is dealt first, walking the list so that no two neighbours are alike, and then a place is looked for that suits it
  const spots = [], n0 = (((i * 5 + j * 8) % KINDS.length) + KINDS.length) % KINDS.length; for (let t = 0; t < 34; t++) {
    const x = (i + 0.1 + R() * 0.8) * SQUARE, z = (j + 0.1 + R() * 0.8) * SQUARE, u = R(), a = R() * TAU, seed = Math.floor(R() * 1e9); if (Math.hypot(x, z) > geo.HALF * 1.3) continue; const h = geo.height(x, z); if (h < 1.6 || h > 190) continue;
    let lo = h, hi = h; for (let q = 0; q < 8; q++) { const y = geo.height(x + Math.sin(q * 0.785) * 7, z + Math.cos(q * 0.785) * 7); lo = Math.min(lo, y); hi = Math.max(hi, y); } if (hi - lo > (t < 20 ? 1.7 : 2.6) || lo < 0.8 || !clearOf(x, z, 7)) continue; const g = geo.ground(x, z, h, 0.98); if (g.town > 0.1 || g.under) continue; spots.push({ x, z, u, a, seed, g, near: standing(x, z, 8.2) }); if (spots.length > 9) break;
  }
  for (let n = 0; n < KINDS.length && !s; n++) { const k = KINDS[(n0 + n * 7) % KINDS.length], w = WANTS[k], r = ROOM[k]; for (const p of spots) { if (w && !w(p.g) || p.near.some((f) => Math.hypot(f[1] - p.x, f[2] - p.z) < r + (geo.girth(f) || (LOW.has(f[0]) ? 0.4 : 0.6 + f[3] * 0.4)))) continue; const lvl = geo.danger(p.x, p.z); s = { id: "z" + i + "," + j, k, h: clamp(Math.floor(lvl / 15 + p.u * 0.9), 0, 2), x: p.x, z: p.z, a: p.a, seed: p.seed, realm: p.g.realm, lvl }; break; }
  } kept.set(key, s); return s;
}
/** The same without waiting: undefined while the worker looks (ask: terrain.js, errand). One of these is up to twenty milliseconds, and a step over a line wants three. */
const sent = new Set(); export function knotSoon(i, j, ask) { const key = i * 4096 + j, s = kept.get(key); if (s !== undefined) return s; if (!sent.has(key)) { sent.add(key); ask("knot", i, j, (r) => { sent.delete(key); if (kept.size > 6000) kept.clear(); if (!kept.has(key)) kept.set(key, r); }); } }
export const byId = (id) => { const m = /^z(-?\d+),(-?\d+)$/.exec(id); return m ? knotAt(+m[1], +m[2]) : null; };
/** Is there one within r of here? strewn.js keeps its scenes off them. */
export function knotNear(x, z, r) { const i = Math.floor(x / SQUARE), j = Math.floor(z / SQUARE); for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) { const s = knotAt(i + u, j + v); if (s && Math.hypot(s.x - x, s.z - z) < r) return s; } return null; } void hashStr;
