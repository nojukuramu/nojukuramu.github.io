/* strewn.js — where things were left. Sums only: no drawing, so a tool can walk the whole map with it (tools/caches.mjs).
 *
 * The map is cut in squares of a hundred and ninety metres and each gets one scene: a few spots in the square are looked at, each
 * is asked what could have happened there (water, a cliff, a road, a wood, the railway), and the best told of them stands. A place
 * with a history of its own, a ruin or a camp, may have one more beside it. About one square in nine has a long one instead:
 * three scenes on one string. Which scene it is depends on how often you have emptied it, so a square refills with another story. */
import * as geo from "./world/geo.js"; import * as streams from "./world/streams.js"; import * as rail from "./world/railroute.js"; import { SCENES, TRAILS } from "./scenes.js"; import { knotNear } from "./knots.js"; import { mulberry, hash2, hashStr, TAU } from "./util.js";

export const SQUARE = 190; const KINDS = Object.keys(SCENES), LONG = Object.keys(TRAILS), RING = Array.from({ length: 8 }, (_, i) => [Math.sin(i * TAU / 8), Math.cos(i * TAU / 8), i * TAU / 8]);
const PAD = { tree: 475, city: 1.55, town: 1.35, village: 1.3, nest: 1.25, abandoned: 1.05 };
/** Not in anybody's yard, not on the road, not in a brook, not on the line. */
export function free(x, z, r, own) { if (geo.roadDist(x, z) < 4.6 + r * 0.6 || streams.streamDist(x, z) < 2.6 + r || rail.railDist(x, z) < 4.5 + r) return false; for (const p of geo.nearPlaces(x, z)) { if (p === own) continue; const q = PAD[p.t], lim = q > 9 ? q : p.r * (q || 1.1) + 5; if (Math.hypot(p.x - x, p.z - z) < lim + r) return false; } return geo.ravine(x, z) < 1 && !knotNear(x, z, 20 + r); }
/** What a spot is like, in the words scenes.js uses. Null if nobody would stop there. */
export function lie(x, z) {
  const H = geo.height, h = H(x, z); if (h < 0.5) return null; const hx = H(x + 1.5, z) - H(x - 1.5, z), hz = H(x, z + 1.5) - H(x, z - 1.5), slope = Math.hypot(hx, hz) / 3; if (slope > 0.42) return null;
  const g = geo.ground(x, z, h, 1 / Math.hypot(1, slope)); if (g.town > 0.1 || g.under) return null; const c = { h, slope, realm: g.realm, tree: g.tree, grass: g.grass, sand: g.sand, snow: g.snow, rock: g.rock, road: geo.roadDist(x, z), rail: rail.railDist(x, z), wet: 99, brook: streams.streamDist(x, z), drop: 0, lvl: geo.danger(x, z), high: h > 100, dir: {} };
  c.dir.down = Math.atan2(-hx, -hz); let rd = 99, ld = 99; for (const [s, k, a] of RING) { const n = H(x + s * 4.6, z + k * 4.6), d = h - n; if (d > c.drop && d > 3.2) { c.drop = d; c.dir.drop = a; } if (h < 7) for (const r of [4.6, 8]) if (c.wet > r && (r < 5 ? n : H(x + s * r, z + k * r)) < -0.15) { c.wet = r; c.dir.wet = a; } if (c.road < 20) { const q = geo.roadDist(x + s * 3, z + k * 3); if (q < rd) { rd = q; c.dir.road = a; } } if (c.rail < 20) { const q = rail.railDist(x + s * 3, z + k * 3); if (q < ld) { ld = q; c.dir.rail = a; } } }
  if (c.wet > 9 && c.brook < 8) { let b = 99; for (const [s, k, a] of RING) { const q = streams.streamDist(x + s * 3, z + k * 3); if (q < b) { b = q; c.dir.wet = a; } } } return c;
}
const HARD = new Set(["stump", "log", "rock", "boulder", "bush", "pine"]), SOFT = new Set(["flower", "fern", "reed", "pebbles", "fungi", "bone", "tuft"]);
/** Nothing with a trunk within r. */
export function bare(x, z, r) { const C = geo.CHUNK; for (let i = Math.floor((x - r) / C); i <= Math.floor((x + r) / C); i++) for (let j = Math.floor((z - r) / C); j <= Math.floor((z + r) / C); j++) for (const f of plants(i, j)) if (!SOFT.has(f[0]) && Math.hypot(f[1] - x, f[2] - z) < r + (geo.girth(f) || (HARD.has(f[0]) ? 0.4 : 0.8 + f[3] * 0.6))) return false; return true; }
const grown = new Map(); function plants(i, j) { const k = i * 4096 + j; let l = grown.get(k); if (!l) { if (grown.size > 160) grown.clear(); grown.set(k, (l = geo.flora(i, j))); } return l; }

function* choose(id, gen, spots, rnd) {
  const S0 = hashStr(id) + gen * 7919, best = []; for (const [x, z, site] of spots) { yield; const c = lie(x, z); if (!c) continue; if (site) c.site = site.t; for (let n = 0; n < KINDS.length; n++) { const k = KINDS[n], w = SCENES[k].at(c); if (w <= 0) continue; best.push([w * (0.12 + hash2(n * 31, S0, 5) ** 2 * 2), k, x, z, c]); } }
  best.sort((a, b) => b[0] - a[0]); for (let i = 0; i < Math.min(best.length, 7); i++) { const [, k, x, z, c] = best[i]; yield; if (!bare(x, z, 2.3)) continue; const D = SCENES[k], a = D.to && c.dir[D.to] != null ? c.dir[D.to] + (rnd() - 0.5) * 0.3 : rnd() * TAU; return { id, gen, k, x, z, a, c, realm: c.realm, lvl: c.lvl, seed: Math.floor(rnd() * 1e9), r: 7 }; } return null;
}
function* long(id, gen, i, j, rnd) {
  const good = (x, z) => free(x, z, 3) && geo.height(x, z) > 1 && geo.height(x, z) < 160, go = (x, z, a0, w) => { for (let n = 0; n < 7; n++) { const a = a0 + (rnd() - 0.5) * w, l = 42 + rnd() * 26, X = x + Math.sin(a) * l, Z = z + Math.cos(a) * l; if (!good(X, Z)) continue; let ok = true, h = geo.height(x, z); for (let t = 0.1; t <= 1 && ok; t += 0.1) { const y = geo.height(x + (X - x) * t, z + (Z - z) * t); if (y < 0.6 || Math.abs(y - h) > l * 0.05 + 1.4) ok = false; h = y; } if (ok && bare(X, Z, 2)) return [X, Z, a]; } return null; };
  for (let n = 0; n < 5; n++) { yield; const x = (i + 0.3 + rnd() * 0.4) * SQUARE, z = (j + 0.3 + rnd() * 0.4) * SQUARE; if (!good(x, z) || !bare(x, z, 2.2)) continue; const b = go(x, z, rnd() * TAU, 6); if (!b) continue; const e = go(b[0], b[1], b[2], 1.8); if (!e) continue; const c = lie(e[0], e[1]); if (!c) continue; return { id, gen, k: LONG[Math.floor(rnd() * LONG.length)], trail: [[x, z], [b[0], b[1]], [e[0], e[1]]], x: b[0], z: b[1], a: 0, c, realm: c.realm, lvl: c.lvl + 3, seed: Math.floor(rnd() * 1e9), r: 78 }; } return null;
}
/* Written to stop between one spot and the next: caches.js takes a few steps of it a frame, and `whole` takes them all. */
const whole = (it) => { let r; do r = it.next(); while (!r.done); return r.value; };
/** The scene in square (i, j), the gen-th time it has been filled, or null. */
export const inSquare = (i, j, gen) => whole(look(i, j, gen));
export function* look(i, j, gen) {
  const id = i + "," + j, rnd = mulberry(Math.floor(hash2(i, j, 9001 + gen * 13) * 1e9)); if (rnd() < 0.11) { const t = yield* long(id, gen, i, j, rnd); if (t) return t; }
  const spots = []; for (let n = 0; n < 30 && spots.length < 7; n++) { yield; const x = (i + 0.1 + rnd() * 0.8) * SQUARE, z = (j + 0.1 + rnd() * 0.8) * SQUARE; if (Math.hypot(x, z) < geo.HALF * 1.35 && free(x, z, 1.5)) spots.push([x, z]); } return yield* choose(id, gen, spots, rnd);
}
/** One beside a ruin or a camp, if it is that sort of ruin. */
export const HAUNTS = { ruin: 0.7, camp: 0.6, abandoned: 1, tower: 0.7, stones: 0.4, farm: 0.3, vista: 0.4 };
export const bySite = (p, gen) => whole(lookBy(p, gen));
export function* lookBy(p, gen) { const rnd = mulberry(hashStr(p.id) + 41 + gen * 977); if (!HAUNTS[p.t] || rnd() > HAUNTS[p.t]) return null; const spots = []; for (let n = 0; n < 16 && spots.length < 4; n++) { const a = rnd() * TAU, d = p.r * (1.08 + rnd() * 0.5) + 4, x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d; yield; if (free(x, z, 1.5, p)) spots.push([x, z, p]); } return yield* choose("s:" + p.id, gen, spots, rnd); }
