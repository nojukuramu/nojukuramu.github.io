/* geo.js — the shape of the continent: how high, how wet, whose land, how far to the road.
 *
 * Twelve kilometres across and none of it is stored: height(x, z) is a function, the same on every device,
 * and chunks, distant hills, creatures and a friend's game on another phone all ask it. What makes it a
 * place and not noise is what is laid over the noise — realms with their own land, ranges of mountains drawn by
 * hand so every horizon has something on it, hills cut into mesas, rivers cut down to the sea, ravines torn where
 * the mana ran out of the rock, roads routed over the real slopes by a path-finder (and bridged where they must
 * cross), and ground shaped, not merely flattened, where people built: a tiered hill, a bowl in a mountain, a lake
 * round an island, a chasm under a city with nothing holding it up.
 *
 * Pure: Node builds the whole map in the checks. */

import { clamp, lerp, smooth, noise, fbm, ridge, hash2, mulberry, TAU } from "../util.js";
import { REALMS, REALM_IDS, PLACES, ROADS, RIVERS, RANGES, LAKE_AT, SCAR_R, FARM_NAMES, RUIN_NAMES, CAMP_NAMES } from "./places.js";
import { VIGNETTES, RUIN_LINES, CAMP_LINES, FARM_LINES, CIRCLE_LINES, RAVINES, RAVINE_LINES, PEAKS, PEAK_LINES, LAKES, DENS, DEN_AT, DEN_WORD, SHACKS } from "./lore.js";
import { CELL, DEAL, HIGH, SHORE, TIGHT, SIZE, TITLES, OWNERS, bend, tint, stand } from "./forms.js";
import * as rail from "./railroute.js";
import * as streams from "./streams.js"; import { YARD } from "../course.js";

export const HALF = 6000, CHUNK = 64;
const SEED = 90210;
const R = REALM_IDS.map((id) => REALMS[id]);

/* ---------------------------------------------------------------
   Realms: whose land, and how much of each at a border
   --------------------------------------------------------------- */
const weights = new Float64Array(R.length); let wtX = NaN, wtZ = NaN, wtAt = 0;
function realmWeights(x, z) {
  if (x === wtX && z === wtZ) return wtAt; wtX = x; wtZ = z; // the ground asks straight after the height does
  const wx = x + noise(x / 620, z / 620, 5) * 230 + noise(x / 170, z / 170, 6) * 45, wz = z + noise(x / 620, z / 620, 7) * 230 + noise(x / 170, z / 170, 8) * 45;
  let min = Infinity, at = 0, t = 0;
  for (let i = 0; i < R.length; i++) { const dx = wx - R[i].x, dz = wz - R[i].z, d = Math.sqrt(dx * dx + dz * dz) - (i === 6 ? -1050 : 0); weights[i] = d; if (d < min) { min = d; at = i; } }
  for (let i = 0; i < R.length; i++) { const e = (weights[i] - min) / 120, w = e > 16 ? 0 : Math.exp(-e); weights[i] = w; t += w; }
  for (let i = 0; i < R.length; i++) weights[i] /= t;
  return (wtAt = at);
}
export const realmAt = (x, z) => REALM_IDS[realmWeights(x, z)];

/* ---------------------------------------------------------------
   Lines on the land: rivers and roads, found by the square they cross
   --------------------------------------------------------------- */
const BIN = 128;
function lineIndex(reach) { return { reach, bins: new Map() }; }
function addSeg(ix, a, b, tag) {
  const ex = b[0] - a[0], ez = b[1] - a[1], s = { ax: a[0], az: a[1], bx: b[0], bz: b[1], ex, ez, k: 1 / (ex * ex + ez * ez || 1), tag }, r = ix.reach;
  for (let i = Math.floor((Math.min(a[0], b[0]) - r) / BIN); i <= Math.floor((Math.max(a[0], b[0]) + r) / BIN); i++)
    for (let j = Math.floor((Math.min(a[1], b[1]) - r) / BIN); j <= Math.floor((Math.max(a[1], b[1]) + r) / BIN); j++) { const k = i * 4096 + j; let l = ix.bins.get(k); if (!l) ix.bins.set(k, (l = [])); l.push(s); }
}
const near = { d: 0, tag: null, dx: 0, dz: 0 };
function nearest(ix, x, z) {
  near.d = 1e9; near.tag = null;
  const l = ix.bins.get(Math.floor(x / BIN) * 4096 + Math.floor(z / BIN));
  if (!l) return near; let bd = 1e18, b = null;
  for (let i = 0; i < l.length; i++) {
    const s = l[i], px = x - s.ax, pz = z - s.az; let t = (px * s.ex + pz * s.ez) * s.k; t = t < 0 ? 0 : t > 1 ? 1 : t; const u = px - s.ex * t, v = pz - s.ez * t, d = u * u + v * v;
    if (d < bd) { bd = d; b = s; }
  }
  near.d = Math.sqrt(bd); near.tag = b.tag; near.dx = b.ex; near.dz = b.ez; return near;
}
const ranges = lineIndex(900); for (const r of RANGES) { const p = curve(r.pts, 90, 80, 120); r.line = p; for (let i = 1; i < p.length; i++) addSeg(ranges, p[i - 1], p[i], r); }
/* Hills cut into steps with steep faces: a terrace every few metres of rise, sharper where the realm is rockier. */
function mesa(h, step, k) { const u = h / step, f = Math.floor(u), t = u - f; return lerp(h, (f + smooth(0.62, 0.9, t)) * step, k); }
const WT_AT = [2060, 1120];
/** How deep a ravine is here. They follow the zero of a slow noise, so they wind and fork and end, as cracks do. */
export function ravine(x, z) {
  const wx = x + noise(x / 90, z / 90, 81) * 16, wz = z + noise(x / 90, z / 90, 82) * 16, m = smooth(0.02, 0.34, noise(x / 700, z / 700, 83)); if (m <= 0) return 0;
  const v = Math.abs(noise(wx / 520, wz / 520, 84)); if (v > 0.075) return 0;
  const o = smooth(560, 900, Math.hypot(x - WT_AT[0], z - WT_AT[1])); if (o <= 0) return 0; // none dares cut the World Tree's hill
  return m * o * smooth(0.07, 0.028, v) * (34 + 16 * noise(x / 260, z / 260, 85));
}

/* ---------------------------------------------------------------
   The World Tree's hill, and what is under it
   --------------------------------------------------------------- */
/* The hill is part of the raw land, so roads and rivers know about it. Inside is a pit nearly as deep as the hill is high,
   since nothing here can be lower than height(): tree.js lays the roof over it, and the roots, and the trunk. `lane` is the
   way in, a trench from the mouth on the hillside to the pit's floor, [x, y, z] every eight metres. `mouth.yaw` faces in. */
const WT = PLACES.find((p) => p.id === "worldtree"), PIT = { x: WT.x, z: WT.z, r: 78, floor: 4 }, WT_Y = 102, WT_A = 0.62, LANE_W = 4.5;
const lane = []; { const at = (t) => { const r = 440 - 372 * t, a = WT_A + 0.36 * Math.sin(t * 5.2) * (1 - t * 0.55); return [WT.x + Math.cos(a) * r, WT.z + Math.sin(a) * r]; }; let last = at(0), run = 0; lane.push([last[0], 0, last[1]]); for (let i = 1; i <= 2000; i++) { const p = at(i / 2000); run += Math.hypot(p[0] - last[0], p[1] - last[1]); last = p; if (run >= 8) { run = 0; lane.push([p[0], 0, p[1]]); } } }
export const WORLD_TREE = { x: WT.x, z: WT.z, y: WT_Y, pit: PIT, mouth: { x: lane[0][0], z: lane[0][2], y: 0, yaw: Math.atan2(-(lane[2][0] - lane[0][0]), -(lane[2][2] - lane[0][2])) }, lane };
/** The swell of the hill: seven roots under the turf. */
function swell(x, z, h) {
  const dx = x - WT.x, dz = z - WT.z, d = Math.hypot(dx, dz); if (d > 760) return h; const a = Math.atan2(dz, dx) + noise(x / 210, z / 210, 87) * 0.35, root = Math.pow(Math.max(0, Math.cos(a * 7)), 2) * 13 * smooth(170, 280, d) * smooth(740, 420, d);
  return lerp(h, WT_Y - 7 * smooth(110, 210, d), Math.pow(smooth(760, 160, d), 0.9)) + root;
}
const LB = lane.reduce((b, c) => [Math.min(b[0], c[0] - 14), Math.min(b[1], c[2] - 14), Math.max(b[2], c[0] + 14), Math.max(b[3], c[2] + 14)], [1e9, 1e9, -1e9, -1e9]), inLane = (x, z) => x > LB[0] && z > LB[1] && x < LB[2] && z < LB[3];
/** How low the hollow and the way into it bring the ground. */
function hollow(x, z, h) {
  const dx = x - WT.x, dz = z - WT.z, d = Math.hypot(dx, dz); if (d > 460) return h;
  if (d < PIT.r + 5) h = lerp(PIT.floor - 5.6 * smooth(34, 27, d), h, smooth(PIT.r - 1, PIT.r + 4, d));
  if (!inLane(x, z)) return h; let bd = 1e9, fl = 0; for (let i = 1; i < lane.length; i++) { const p = lane[i - 1], q = lane[i], ex = q[0] - p[0], ez = q[2] - p[2], t = clamp(((x - p[0]) * ex + (z - p[2]) * ez) / (ex * ex + ez * ez), 0, 1), e = Math.hypot(x - p[0] - ex * t, z - p[2] - ez * t); if (e < bd) { bd = e; fl = p[1] + (q[1] - p[1]) * t; } }
  return bd < LANE_W + 7 && d > PIT.r - 14 ? Math.min(h, lerp(fl, h, smooth(LANE_W, LANE_W + 5 + noise(x / 9, z / 9, 88) * 1.5, bd))) : h;
}

/* ---------------------------------------------------------------
   Raw land, before anybody lived on it
   --------------------------------------------------------------- */
function raw(x, z, fine) {
  realmWeights(x, z);
  let base = 0, hill = 0, mount = 0, cut = 0;
  for (let i = 0; i < R.length; i++) { const w = weights[i]; if (w < 0.002) continue; base += R[i].base * w; hill += R[i].hill * w; mount += R[i].mount * w; cut += R[i].mesa * w; }
  const edge = Math.sqrt(x * x + z * z * 1.0816) / 5500 + noise(x / 1500, z / 1500, 21) * 0.13 + noise(x / 420, z / 420, 22) * 0.045;
  const land = smooth(1.02, 0.9, edge);
  let h = base + hill * (fbm(x / 330, z / 330, fine ? 4 : 3, 11) + 0.75 * noise(x / 1150, z / 1150, 15));
  if (mount > 2) { const m = ridge(x / 980, z / 980, fine ? 5 : 3, 31); h += mount * m * m * 1.7 * smooth(-0.35, 0.35, fbm(x / 1300, z / 1300, 2, 41) + 0.12); }
  const rg = nearest(ranges, x, z);
  if (rg.d < 899) { const T = rg.tag, u = rg.d / T.w, e = Math.exp(-u * u * 1.4); if (e > 0.01) { const m = ridge(x / 430 + 9, z / 430, fine ? 5 : 3, 35); h += T.h * e * (0.28 + 1.15 * m * m); } }
  // mesas and scarps, where the land is of a mind
  const mk = cut * smooth(-0.05, 0.3, noise(x / 540, z / 540, 45)); if (mk > 0.02 && h > 6) h = 6 + mesa(h - 6 + noise(x / 60, z / 60, 46) * 2.2, 17 + 9 * noise(x / 800, z / 800, 47), mk);
  // the Scar: a bowl with a lip, struck, not worn
  const sx = x - 850, sz = z + 350, s2 = sx * sx + sz * sz, sd = s2 > 1e6 && s2 > SCAR_R * SCAR_R * 4 ? 1e4 : Math.sqrt(s2) + noise(x / 60, z / 60, 51) * 14;
  if (sd < SCAR_R * 1.7) { const k = sd / SCAR_R; h = lerp(h, k < 1 ? -4 + 48 * k * k * k + (k < 0.24 ? (0.24 - k) * 60 : 0) + 7 : 51 * Math.exp(-(k - 1) * 3.2) + 6, smooth(1.7, 1.05, k)); }
  h = swell(x, z, h);
  if (fine) h += noise(x / 23, z / 23, 12) * 0.55 + noise(x / 9, z / 9, 13) * 0.12;
  return lerp(-26, h, land);
}

{ const top = raw(lane[0][0], lane[0][2], false), n = lane.length - 1; lane.forEach((c, i) => { const t = i / n; c[1] = lerp(top - 0.3 - 7 * smooth(0, 3.5, i), PIT.floor, t); }); WORLD_TREE.mouth.y = lane[0][1]; }

const rivers = lineIndex(150), roads = lineIndex(26);
/** A line through its points, bent a little by noise and evenly cut. */
function curve(pts, wob, s, cut) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)], n = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / cut));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t, f = (a, b, c, d) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
      const x = f(p0[0], p1[0], p2[0], p3[0]), z = f(p0[1], p1[1], p2[1], p3[1]);
      out.push([x + noise(x / 90, z / 90, s) * wob, z + noise(x / 90, z / 90, s + 1) * wob]);
    }
  }
  out.push(pts[pts.length - 1].slice());
  return out;
}
export const riverLines = RIVERS.map((r, i) => ({ name: r.name, w: r.w, pts: curve(r.pts, 30, 60 + i * 2, 40) }));
for (const r of riverLines) for (let i = 1; i < r.pts.length; i++) addSeg(rivers, r.pts[i - 1], r.pts[i], r);

function withRiver(x, z, h) {
  for (const L of LAKE_AT) {
    const dx = x - L[1], dz = z - L[2], R2 = L[3] * 2.3; if (dx > R2 || dx < -R2 || dz > R2 || dz < -R2) continue; const d = Math.hypot(dx, dz); if (d > R2) continue;
    const e = d / (L[3] * (1 + noise(x / 60, z / 60, 72) * 0.22)); h = Math.min(h, lerp(-5.5, Math.max(h, 1.1), smooth(0.7, 1 + Math.min(1.1, Math.max(h, 0) / 70), e)));
    if (L[3] > 95) { const q = Math.hypot(dx - L[3] * 0.26, dz + L[3] * 0.2), r = L[3] * 0.17; if (q < r * 1.9) h = Math.max(h, 3.4 - 9 * smooth(r * 0.55, r * 1.85, q + noise(x / 11, z / 11, 90) * 4)); } // an island in every lake worth rowing on
  }
  const n = nearest(rivers, x, z);
  if (n.d > 149) return h;
  const w = n.tag.w * (1 + noise(x / 70, z / 70, 71) * 0.3), bank = 26 + clamp(h, 0, 70) * 1.35;
  if (n.d < w) return Math.min(h, -2.6 + 1.6 * smooth(w * 0.45, w, n.d));
  const t = smooth(0, 1, (n.d - w) / Math.min(149 - w, bank));
  return Math.min(h, lerp(-1, Math.max(h, 0.9), t));
}

/* ---------------------------------------------------------------
   Places levelled, and roads routed between them
   --------------------------------------------------------------- */
export const places = PLACES.map((p) => Object.assign({ realm: realmAt(p.x, p.z), y: 0 }, p));
export const placeById = Object.fromEntries(places.map((p) => [p.id, p]));
for (const p of places) p.y = p.t === "scar" ? 12 : p.form === "canals" || p.form === "stilts" ? 2 : p.form === "isle" ? 6 : p.form === "sky" ? 74 : Math.max(2.6, withRiver(p.x, p.z, raw(p.x, p.z, false)));
for (const p of places) if (p.form === "bowl") p.y = Math.min(p.y, 80);
/* What a city does to the ground it stands on, on top of its level. `a` is the way out from its middle. */
const FORM = {
  // three rings, each a bank higher than the last
  tiers: (p, d) => 8 * smooth(112, 98, d) + 9 * smooth(58, 44, d) - 3 * smooth(p.r * 1.02, p.r * 1.3, d),
  // a lagoon: the land stops, and build.js drives piles
  canals: (p, d, a, x, z) => -5.2 * smooth(p.r * 1.0, p.r * 0.9, d + noise(x / 40, z / 40, 73) * 8),
  // nothing at all, for a long way down
  sky: (p, d, a, x, z) => -80 * smooth(p.r * 0.94, p.r * 0.8, d + noise(x / 30, z / 30, 74) * 9),
  // cliffs all round, broken where the roads come in, and the floor stepping up to the back wall
  bowl: (p, d, a, x, z) => { let open = 0; for (const g of p.gates || []) { const e = Math.abs(((a - g + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * d; open = Math.max(open, smooth(34, 14, e)); } return 92 * smooth(p.r * 0.97, p.r * 1.2, d + noise(x / 24, z / 24, 75) * 7) * (1 - open) * smooth(p.r * 1.75, p.r * 1.4, d); },
  // a lake with a city in it
  isle: (p, d, a, x, z) => 5 * smooth(70, 50, d) - 11.5 * smooth(p.r * 0.94, p.r * 1.06, d + noise(x / 40, z / 40, 76) * 8) * smooth(p.r * 1.6, p.r * 1.42, d),
  // black water between the stilts
  stilts: (p, d, a, x, z) => -4 * smooth(p.r * 1.0, p.r * 0.86, d + noise(x / 26, z / 26, 77) * 9)
};
const REACH = (p) => (p.form === "bowl" || p.form === "isle" ? p.r * 1.8 : p.r * 1.65 + 14), HOLD = (p) => (p.form === "bowl" ? p.r * 1.45 : p.form === "isle" ? p.r * 1.45 : p.r * 0.96);

/* A path-finder over a coarse map: slopes are dear, water dearer, so roads go round hills and look for fords. */
const G = 80, N = Math.floor(HALF * 2 / G) + 1, coarse = new Float32Array(N * N), wet = new Uint8Array(N * N), worn = new Uint8Array(N * N);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i * G - HALF, z = j * G - HALF, h = withRiver(x, z, raw(x, z, false)) - ravine(x, z) * 0.5; coarse[j * N + i] = h; wet[j * N + i] = h < 0.4 ? 1 : 0; }
function route(a, b) {
  const ai = Math.round((a.x + HALF) / G), aj = Math.round((a.z + HALF) / G), bi = Math.round((b.x + HALF) / G), bj = Math.round((b.z + HALF) / G), start = aj * N + ai, goal = bj * N + bi;
  const cost = new Map([[start, 0]]), from = new Map(), heap = [[0, start]], done = new Set();
  const push = (e) => { let i = heap.push(e) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return t; };
  while (heap.length) {
    const [, k] = pop(); if (done.has(k)) continue; done.add(k);
    if (k === goal) break;
    const i = k % N, j = (k / N) | 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const u = i + di, v = j + dj; if (u < 0 || v < 0 || u >= N || v >= N) continue;
      const q = v * N + u, l = di && dj ? 1.414 : 1, sl = Math.abs(coarse[q] - coarse[k]) / (G * l);
      const c = cost.get(k) + l * (1 + sl * sl * 160 + (wet[q] ? 9 : 0)) * (worn[q] ? 0.55 : 1);
      if (c < (cost.get(q) ?? Infinity)) { cost.set(q, c); from.set(q, k); push([c + Math.hypot(bi - u, bj - v) * 0.6, q]); }
    }
  }
  const cells = [goal]; let k = goal; while (k !== start && from.has(k)) { k = from.get(k); cells.push(k); }
  cells.reverse(); for (const c of cells) worn[c] = 1;
  const pts = cells.map((c) => [(c % N) * G - HALF, ((c / N) | 0) * G - HALF]);
  pts[0] = [a.x, a.z]; pts[pts.length - 1] = [b.x, b.z];
  // the path-finder's staircase, averaged into a road
  for (let r = 0; r < 2; r++) for (let i = 1; i < pts.length - 1; i++) pts[i] = [(pts[i - 1][0] + pts[i][0] * 2 + pts[i + 1][0]) / 4, (pts[i - 1][1] + pts[i][1] * 2 + pts[i + 1][1]) / 4];
  return curve(pts, 9, 80, 22);
}
export const roadLines = ROADS.map(([a, b]) => ({ a, b, pts: route(placeById[a], placeById[b]) }));
/* A road comes to a town as it finds the land, and a street goes straight in. The path-finder's curve used to be carried on to the
   middle, so the road lay up to twenty metres to one side of the street that was built for it and went in under the houses. From the
   gate on, the road is the street. Two roads that arrive side by side share a gate, and a school has only the one: the others go
   round to it. Nothing here is moved outside a town's own ground, so what was dealt out along the roads lies where it lay. */
const TOWN = (p) => !p.form && (p.t === "town" || p.t === "village" || p.t === "abandoned" || p.t === "academy"), turn = (a, b) => ((a - b + Math.PI * 3) % TAU) - Math.PI;
for (const p of places) {
  if (!TOWN(p)) continue; const gates = [], on = (r, a) => [p.x + Math.cos(a) * r, p.z + Math.sin(a) * r];
  for (const r of roadLines) {
    if (r.a !== p.id && r.b !== p.id) continue; const l = r.a === p.id ? r.pts : r.pts.slice().reverse(), far = (q) => Math.hypot(q[0] - p.x, q[1] - p.z), i = l.findIndex((q) => far(q) > p.r * 0.93); if (i < 0) continue;
    const a = Math.atan2(l[i][1] - p.z, l[i][0] - p.x); let g = gates.find((b) => Math.abs(turn(a, b)) < 0.25); if (g == null && p.t === "academy" && gates.length) g = gates[0]; const own = g == null; if (own) gates.push((g = a));
    const o = [[p.x, p.z]]; for (const k of [0.22, 0.44, 0.66, 0.89]) o.push(on(p.r * k, g)); const d = turn(a, g); o.push(on(p.r * 0.985, g)); if (Math.abs(d) >= 0.25) for (let k = 1, n = Math.ceil(Math.abs(d) / 0.2); k <= n; k++) o.push(on(p.r * 0.985, g + d * k / n));
    o.push(...l.slice(i + 1)); r.pts = r.a === p.id ? o : o.reverse();
  }
}
for (const r of roadLines) for (let i = 1; i < r.pts.length; i++) addSeg(roads, r.pts[i - 1], r.pts[i], r);
for (const p of places) p.gates = roadLines.filter((r) => r.a === p.id || r.b === p.id).map((r) => { const q = (r.a === p.id ? r.pts : r.pts.slice().reverse()).find((u) => Math.hypot(u[0] - p.x, u[1] - p.z) > p.r * 0.97) || [p.x + 1, p.z]; return Math.atan2(q[1] - p.z, q[0] - p.x); }).filter((a, i, l) => l.findIndex((b) => Math.abs(((a - b + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 0.25) === i);
/* The wall of the bowl that has the Door in it: the one furthest from any gate (cities.js asks it of here). */
for (const p of places) if (p.form === "bowl") { let best = -1; for (let i = 0; i < 48; i++) { const a = i / 48 * TAU, d = Math.min(...p.gates.map((g) => Math.abs(((a - g + Math.PI * 3) % TAU) - Math.PI))); if (d > best) { best = d; p.back = a; } } }
/* Corrin's streets, as cities.js builds them: its gates, then one down the middle of each of the three widest gaps. The banks between its rings are
   turf from side to side of them, and only the ramps are paved. */
for (const p of places) if (p.form === "tiers") { const at = roadLines.filter((r) => r.a === p.id || r.b === p.id).map((r) => { const l = r.a === p.id ? r.pts : r.pts.slice().reverse(), d = (u) => Math.hypot(u[0] - p.x, u[1] - p.z), i = l.findIndex((u) => d(u) > p.r * 0.93), A = l[i - 1], B = l[i], t = (p.r * 0.93 - d(A)) / (d(B) - d(A)); return Math.atan2(lerp(A[1], B[1], t) - p.z, lerp(A[0], B[0], t) - p.x); }); /* where they cross the line of its wall, to the foot: the road runs in at the middle of the gate */
  p.spokes = at.filter((a, i) => at.findIndex((b) => Math.abs(((a - b + Math.PI * 3) % TAU) - Math.PI) < 0.25) === i).map((a) => ({ a: (a + TAU) % TAU, w: 6.4 })); for (let i = 0; i < 3; i++) { const l = p.spokes.map((q) => q.a).sort((a, b) => a - b); let g = 0, at = 0; l.forEach((a, k) => { const n = (k + 1 < l.length ? l[k + 1] : l[0] + TAU) - a; if (n > g) { g = n; at = a + n / 2; } }); p.spokes.push({ a: at % TAU, w: 5 }); } p.gates = p.spokes.slice(0, -3).map((q) => q.a); }
const bankAt = (p, x, z) => { const d = Math.hypot(x - p.x, z - p.z), k = Math.max(smooth(44.6, 45.8, d) * smooth(57.2, 56, d), smooth(98.2, 99.4, d) * smooth(111, 109.8, d)); if (k <= 0) return 0; const a = Math.atan2(z - p.z, x - p.x); let e = 1e9; for (const q of p.spokes) e = Math.min(e, Math.abs(((a - q.a + Math.PI * 5) % TAU) - Math.PI) * d - q.w / 2); return k * smooth(0.2, 1.4, e); };
/* What an academy has paved or built over, in the school's own frame (academies.js: u right, v towards its gate): [u0, v0, u1, v1, half width]. No grass there. */
const PAVED = {
  ring: [[0, 0, 0, 0, 22], [0, 20, 0, 76, 3.2], [0, -20, 0, -33, 3.2], [0, -46, 0, -46, 16.5], [-41, -46, -41, -46, 13], [41, -46, 41, -46, 13], [-19.5, 57, -19.5, 57, 10], [19.5, 57, 19.5, 57, 10], [-14, 57, 14, 57, 2.1], [-35, -38, -14.5, -15.2, 2.2], [35, -38, 14.5, -15.2, 2.2], [-26, -44, 26, -44, 2.4], ...[0.72, 1.18, 1.64, -1.64, -1.18, -0.72].flatMap((a) => { const s = Math.sin(a), c = Math.cos(a); const e = Math.abs(a) === 1.18 ? Math.sign(a) * 1.29 : a, u = Math.sin(e), v = Math.cos(e); /* between two columns, and not at one */ return [[s * 57, c * 57, s * 57, c * 57, 5.4], [u * 21, v * 21, u * 37, v * 37, 2.1], [u * 37, v * 37, s * 54, c * 54, 2.1]]; })],
  edge: [[-9, 12, 9, 12, 17], [0, 27, 0, 73, 3.8], [-14, -4, -8, -30, 2.4], [14, -4, 8, -30, 2.4], [-8, -42, 8, -42, 13.5], [33, -34, 33, -34, 6.5], [-30, -1, -30, 25, 3], [31, 0, 31, 22, 3.4], [14, -31, 28, -34, 2.2], [26, -51, 24, -35, 2.2], [-36.5, -42, -36.5, -26, 8.5], [-28, -34, -8, -31, 2.2], [36, -51.5, 36, -51.5, 10], [-36, 38, -36, 38, 10], [-28, 38, 0, 40, 2.1]],
  work: [[0, 4, 0, 4, 25], [0, 27, 0, 76, 3.8], [0, -20, 0, -34, 3.4], [-9, -44, 9, -44, 14], [36, -30, 36, -30, 10], [-37, -26, -37, -26, 10], [22, 22, 36, 11, 3.2], [20, -12, 30, -24, 2], [-20, -10, -30, -20, 2], [20, 18, 27, 40, 2], [27, 40, 27, 40, 4], [-16, 20, -27, 41, 2], [-27, 41, -27, 41, 4], [-58, -2, -58, 14, 9], [59, -3, 59, 11, 9], [-50, 6, -24, 5, 2.4], [52, 4, 24, 4, 2.4], [-24, 57.5, -24, 57.5, 10], [24, 57.5, 24, 57.5, 10], [-18, 57.5, 18, 57.5, 2.1]]
};
for (const p of places) if (p.t === "academy") { const g = p.gates[0] || 0, c = Math.sin(g), s = Math.cos(g); p.paved = PAVED[p.school].map(([a, b, d, e, w]) => [p.x + a * c + b * s, p.z - a * s + b * c, p.x + d * c + e * s, p.z - d * s + e * c, w]); }
const pavedAt = (p, x, z) => { let k = 0; for (const [a, b, c, d, w] of p.paved) { const u = c - a, v = d - b, t = clamp(((x - a) * u + (z - b) * v) / (u * u + v * v || 1), 0, 1), e = Math.hypot(x - a - u * t, z - b - v * t); if (e < w + 0.9) k = Math.max(k, smooth(w + 0.9, w - 0.5, e)); } return k; };
/* The streets of a town, a village or what is left of one: `ways` run out from the square (its gates, then two more through the
   widest gaps: { a, w, gate }), `rings` go round it (their radii), and `sq` is how far the square reaches: to the doors. build.js puts
   houses along them and ground() lays them, so what looks like a street is one, and it is worked out here because the land is
   coloured where nothing is built (worker.js). The five cities have their own (cities.js, ways). */
const RINGS = { town: [41.2, 61.2, 81.5], village: [33], abandoned: [] }, SQUARE = { town: 24, village: 16, abandoned: 0 }, BUILT = { town: 79, village: 43, abandoned: 47 };
for (const p of places) {
  if (!TOWN(p) || p.t === "academy") continue; const o = []; for (const a of p.gates) if (o.every((q) => Math.abs(turn(q.a, a)) >= 0.25)) o.push({ a: (a + TAU * 2) % TAU, w: 6, gate: true }); if (!o.length) o.push({ a: 0.4, w: 6, gate: true });
  for (let i = 0; i < 2; i++) { o.sort((u, v) => u.a - v.a); let gap = -1, at = 0; o.forEach((q, k) => { const n = k + 1 < o.length ? o[k + 1].a : o[0].a + TAU; if (n - q.a > gap) { gap = n - q.a; at = q.a + gap / 2; } }); if (gap < 0.8) break; o.push({ a: at % TAU, w: 4.6 }); }
  p.streets = { ways: o, rings: RINGS[p.t], sq: SQUARE[p.t], built: BUILT[p.t] };
}
/** How much of a town's paving lies here. `d` is how far from its middle, `n` the ragged edge of it. The land is coloured every two metres, so
    paving that stopped at the wall would leave a strip of grass along it: it goes a stride in under the house, where nobody will look. */
const laid = (p, x, z, d, n) => { const q = p.streets; let k = q.sq ? smooth(q.sq + 1.7, q.sq + 0.5, d + n) : 0; for (const r of q.rings) k = Math.max(k, smooth(4.3, 3.1, Math.abs(d - r) + n)); if (d < p.r) for (const w of q.ways) { const c = Math.cos(w.a), s = Math.sin(w.a); if ((x - p.x) * c + (z - p.z) * s > 0) k = Math.max(k, smooth(w.w / 2 + 1.8, w.w / 2 + 0.5, Math.abs((x - p.x) * s - (z - p.z) * c) + n) * smooth(p.r, p.r * 0.9, d)); } return k; };
/** How far a point is from any road that goes by a town without coming in: nobody builds on one. */
const goingBy = new Map(); export function byRoad(p, x, z) { let l = goingBy.get(p.id); if (!l) { goingBy.set(p.id, (l = [])); for (const r of roadLines) if (r.a !== p.id && r.b !== p.id) for (let i = 1; i < r.pts.length; i++) if (Math.hypot(r.pts[i][0] - p.x, r.pts[i][1] - p.z) < p.r * 1.5) l.push([...r.pts[i - 1], ...r.pts[i]]); } let e = 1e9; for (const [a, b, c, d] of l) { const u = c - a, v = d - b, t = clamp(((x - a) * u + (z - b) * v) / (u * u + v * v || 1), 0, 1); e = Math.min(e, Math.hypot(x - a - u * t, z - b - v * t)); } return e; }
export const roadDist = (x, z) => nearest(roads, x, z).d;
export const riverDist = (x, z) => { const n = nearest(rivers, x, z); return n.d - (n.tag ? n.tag.w : 0); };

/** The land without the railway and without the landforms, for planning the one round the other. */
export function landHeight(x, z) {
  let h = withRiver(x, z, raw(x, z, false)); const deep = ravine(x, z); if (deep > 0 && h > 1) h = Math.max(h - deep, Math.min(h, -1.6));
  for (const p of places) { if (p.t === "tree") continue; const R = REACH(p), d = Math.hypot(x - p.x, z - p.z); if (d < R) h = lerp(h, p.y + (p.form ? FORM[p.form](p, d, Math.atan2(z - p.z, x - p.x), x, z) : 0), smooth(R, HOLD(p), d)); } return h;
}
if (rail.planRail) rail.planRail(landHeight, places);
streams.planStreams(landHeight, places, { coarse, N, G, riverDist, roadDist, railDist: rail.railDist, realmAt, ravine });

/* ---------------------------------------------------------------
   What is scattered: farms, ruins, camps, stones, and gates on the borders
   --------------------------------------------------------------- */
export const sites = [];
/* The academies were built after everything else had been dealt out. So that what was dealt lies where it lay (a hero's map and
   opened chests go by it), the dealing does not look at them or at their roads; what they stand on is cleared at the end. */
const later = (id) => placeById[id] && placeById[id].t === "academy", settled = places.filter((p) => p.t !== "academy"), oldRoads = roadLines.filter((q) => !later(q.a) && !later(q.b)), old = lineIndex(26), oldDist = (x, z) => nearest(old, x, z).d;
for (const q of oldRoads) for (let i = 1; i < q.pts.length; i++) addSeg(old, q.pts[i - 1], q.pts[i], q);
{
  const S = 390, m = Math.floor(HALF / S), used = [...settled], deck = {}, deal = mulberry(SEED + 9);
  // the stories, shuffled once; a realm deals its own first and then from the common pile, and starts again only when both are out
  const pile = (r) => { if (!deck[r] || !deck[r].length) { deck[r] = VIGNETTES.map((v, i) => i).filter((i) => VIGNETTES[i].in === r); for (let i = deck[r].length - 1; i > 0; i--) { const j = Math.floor(deal() * (i + 1)); [deck[r][i], deck[r][j]] = [deck[r][j], deck[r][i]]; } deck[r].sort((a, b) => !!VIGNETTES[a].chain - !!VIGNETTES[b].chain); } return deck[r]; };
  const cut = {}, line = (t, l) => { if (!cut[t]) { cut[t] = l.map((v) => [deal(), v]).sort((a, b) => a[0] - b[0]).map((v) => v[1]); } return cut[t].length ? cut[t].pop() : ""; };
  const denCut = {}, denFor = (realm, lvl, R) => {
    const l = DEN_AT[realm].filter((k) => DENS[k][0] <= lvl / 8 + 0.6), k = l.length ? l[Math.floor(R() * l.length)] : "slime", D = DENS[k], c = denCut[k] || (denCut[k] = { n: 0, at: Math.floor(R() * 8) }), i = c.n++;
    return { k, cls: clamp(Math.max(D[0], Math.round((lvl - 3) / 8 + R() * 1.5 - 0.5)), 0, 5), name: `The ${D[1][(i + c.at) % D[1].length]} ${DEN_WORD[k]}`, line: D[2][(i + c.at) % D[2].length] };
  };
  const spent = new Set(), story = (r) => { for (const k of [r, ""]) { const d = pile(k); while (d.length) { const i = d.pop(); if (!spent.has(i)) { spent.add(i); return i; } } } const left = VIGNETTES.findIndex((v, i) => !spent.has(i)); if (left >= 0) { spent.add(left); return left; } let i; do { i = pile("").pop(); } while (VIGNETTES[i].chain); return i; };
  // a gate wherever a road crosses from one realm to another
  let g = 0;
  for (const r of oldRoads) for (let i = 2; i < r.pts.length - 2; i++) {
    const a = r.pts[i - 1], b = r.pts[i], ra = realmAt(a[0], a[1]), rb = realmAt(b[0], b[1]);
    if (ra === rb || ra === "scar" || rb === "scar") continue;
    const x = b[0], z = b[1];
    if (used.some((p) => Math.hypot(p.x - x, p.z - z) < (p.r || 0) + 70)) continue;
    const h = withRiver(x, z, raw(x, z, false)); if (h < 1.2) continue;
    const s = { id: "g" + g++, t: "gate", name: "Border Gate", x, z, y: h, r: 15, realm: rb, a: ra, b: rb, yaw: Math.atan2(-(b[0] - a[0]), -(b[1] - a[1])), seed: g };
    s.name = REALMS[ra].name.replace(/^The /, "") + " Gate"; s.line = `One side pays ${REALMS[ra].lord}. The other pays ${REALMS[rb].lord}.`;
    sites.push(s); used.push(s);
  }
  for (let j = -m; j <= m; j++) for (let i = -m; i <= m; i++) {
    const rnd = mulberry(Math.floor(hash2(i, j, SEED) * 1e9)), x = (i + 0.15 + rnd() * 0.7) * S, z = (j + 0.15 + rnd() * 0.7) * S;
    const h = withRiver(x, z, raw(x, z, false)), realm = realmAt(x, z), roll = rnd(), rd = oldDist(x, z);
    if (h < 2.5 || used.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + (p.t === "tree" ? 300 : p.form ? 190 : 105))) continue;
    const slope = Math.hypot(raw(x + 20, z, false) - raw(x - 20, z, false), raw(x, z + 20, false) - raw(x, z - 20, false)) / 40;
    const id = "s" + (i + m) + "_" + (j + m), name = (l) => l[Math.floor(rnd() * l.length)];
    let s = null; if (rail.railDist(x, z) < 45 || streams.streamDist(x, z) < 38) continue;
    const lair = mulberry(Math.floor(hash2(i, j, SEED + 31) * 1e9)), lvl = danger(x, z);
    const easy = slope < 0.26 && rd > 24 && realm !== "scar" && ravine(x, z) < 1 && ravine(x + 25, z) < 1 && ravine(x - 25, z) < 1;
    const den = lair() < (realm === "scar" ? 0.5 : 0.21) && slope < 0.42 && h < 210 && rd > 45 && !settled.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + 260) ? denFor(realm, lvl, lair) : null;
    if (den) s = { t: "nest", den: den.k, cls: den.cls, name: den.name, line: den.line, r: 26 + Math.round(den.cls * 3 + lair() * 5) };
    else if (!easy || roll > 0.72) { const i2 = story(realm), v = VIGNETTES[i2]; s = { t: "vista", name: v.name, line: v.text, at: v.at, story: i2, r: 7 }; }
    else if (roll < 0.24 && realm !== "dusk" && h < 90) s = { t: "farm", name: name(FARM_NAMES) + (rnd() < 0.5 ? " Farm" : " Holding"), r: 34 };
    else if (roll < 0.42) s = { t: "ruin", name: name(RUIN_NAMES), r: 26 };
    else if (roll < 0.6) s = { t: "camp", name: name(CAMP_NAMES) + " Camp", r: 22 };
    else s = { t: "stones", name: "Standing Stones", r: 16, line: "" };
    if (!s) continue;
    if (s.t !== "vista" && s.t !== "nest") s.line = line(s.t, { farm: FARM_LINES, ruin: RUIN_LINES, camp: CAMP_LINES, stones: CIRCLE_LINES }[s.t]);
    Object.assign(s, { id, x, z, y: h - (s.t === "vista" ? ravine(x, z) : 0), realm, seed: Math.floor(rnd() * 1e9), yaw: rnd() * 6.283 });
    sites.push(s); used.push(s);
  }
}
/* The worst of the dens. Chance alone left the top of the guild's list with nowhere to go, so the most dangerous land is given
   what it deserves: four of rank S and ten of rank A, far apart, each a kind that realm really has. */
{
  const nests = sites.filter((s) => s.t === "nest").map((s) => [danger(s.x, s.z) + s.cls, s]).sort((a, b) => b[0] - a[0]).map((q) => q[1]), done = [];
  const raise = (den, cls, gap) => { const s = nests.find((q) => !done.includes(q) && DEN_AT[q.realm].includes(den) && !done.some((d) => d.cls === cls && Math.hypot(d.x - q.x, d.z - q.z) < gap)); if (!s) return; if (s.den !== den) { const D = DENS[den], i = s.seed % D[1].length, free = D[1].map((n, k) => (k + i) % D[1].length).find((k) => !sites.some((q) => q.name === `The ${D[1][k]} ${DEN_WORD[den]}`)); s.den = den; s.name = `The ${D[1][free == null ? i : free]} ${DEN_WORD[den]}`; s.line = D[2][(s.seed >> 4) % D[2].length]; } s.r = Math.min(46, s.r + (cls - s.cls) * 3); s.cls = cls; done.push(s); };
  for (const k of ["drake", "slime", "undead", "orc"]) raise(k, 5, 1500);
  for (const k of ["troll", "drake", "spider", "orc", "harpy", "troll", "hornet", "undead", "goblin", "drake"]) raise(k, 4, 700);
  for (const k of ["troll", "troll", "drake"]) raise(k, 3, 500);
  { const by = new Set(); for (const s of nests) { const D = DENS[s.den], w = " " + DEN_WORD[s.den]; if (by.has(s.name)) { const f = D[1].find((n) => !nests.some((q) => q.name === "The " + n + w)); if (f) s.name = "The " + f + w; } by.add(s.name); } } // no two dens answer to one name
}
/* Shacks, in the loneliest places there are: how far every square of the coarse map is from a road, a town or anybody's
   doing (two sweeps over the grid), and in each realm the farthest first, never two within shouting distance. */
{
  const far = new Float32Array(N * N).fill(1e6), at = (x, z) => Math.round((z + HALF) / G) * N + Math.round((x + HALF) / G), rnd = mulberry(SEED + 77), got = [];
  for (const r of oldRoads) for (const p of r.pts) far[at(p[0], p[1])] = 0; for (const p of [...settled, ...sites]) { far[at(p.x, p.z)] = -p.r; }
  for (const way of [1, -1]) for (let a = 0; a < N * N; a++) { const k = way > 0 ? a : N * N - 1 - a, i = k % N, j = (k / N) | 0; for (const [u, v, l] of [[-1, 0, G], [0, -1, G], [-1, -1, G * 1.414], [1, -1, G * 1.414]]) { const p = i + u * way, q = j + v * way; if (p >= 0 && q >= 0 && p < N && q < N) far[k] = Math.min(far[k], far[q * N + p] + l); } }
  const by = {}; for (let j = 2; j < N - 2; j++) for (let i = 2; i < N - 2; i++) { const k = j * N + i, h = coarse[k]; if (far[k] < 110 || h < 4 || h > 190 || Math.max(Math.abs(coarse[k + 1] - h), Math.abs(coarse[k - 1] - h), Math.abs(coarse[k + N] - h), Math.abs(coarse[k - N] - h)) > 30) continue; const x = i * G - HALF + rnd() * 24 - 12, z = j * G - HALF + rnd() * 24 - 12, e = realmAt(x, z); (by[e] = by[e] || []).push([far[k], x, z]); }
  for (const e of REALM_IDS) { let n = 0; for (const [, x, z] of (by[e] || []).sort((a, b) => b[0] - a[0])) { if (n >= SHACKS[e].length) break; if (got.some((s) => Math.hypot(s.x - x, s.z - z) < 330) || rail.railDist(x, z) < 60 || streams.streamDist(x, z) < 30 || riverDist(x, z) < 40 || Math.hypot(x - WT.x, z - WT.z) < 560) continue; const h = withRiver(x, z, raw(x, z, false)); if (h < 3 || ravine(x, z) > 0.5 || Math.hypot(raw(x + 9, z, false) - raw(x - 9, z, false), raw(x, z + 9, false) - raw(x, z - 9, false)) > 8) continue; const [name, line] = SHACKS[e][n]; got.push({ id: "k_" + e + n, t: "shack", story: n, name, line, x, z, y: h, r: 9, a: rnd() * TAU, yaw: 0, realm: e, seed: Math.floor(rnd() * 1e9) }); n++; } }
  for (const s of got) { s.yaw = s.a; sites.push(s); }
}
for (let i = sites.length - 1; i >= 0; i--) { const s = sites[i]; if (places.some((p) => p.t === "academy" && Math.hypot(p.x - s.x, p.z - s.z) < p.r + s.r + 14) || s.t !== "vista" && s.t !== "gate" && roadDist(s.x, s.z) < 6 && oldDist(s.x, s.z) > 6) sites.splice(i, 1); }
export const siteById = Object.fromEntries(sites.map((s) => [s.id, s]));
export const everywhere = [...places, ...sites];
/* bridges: where a road goes over water */
export const bridges = [];
/** The land under a road with nothing laid over it: water, ravines and what cities do. A town with no form of its own is level ground too,
    and whatever ran there was filled in when it was levelled: a bridge over it stood on dry grass from the well to the last house. */
function under(x, z) { let h = withRiver(x, z, raw(x, z, false)), dug = ravine(x, z); for (const p of places) { if (p.t === "tree" || p.t === "vista") continue; const d = Math.hypot(x - p.x, z - p.z); if (d < REACH(p)) { const k = smooth(REACH(p), HOLD(p), d); h = lerp(h, p.y + (p.form ? FORM[p.form](p, d, Math.atan2(z - p.z, x - p.x), x, z) : 0), k); if (!p.form) dug *= 1 - k; } } return dug > 2.2 ? -1 : h; }
for (const r of roadLines) {
  // walk the road in short steps; a gap opens where the ground drops away and closes where it comes back
  const w = [], L = []; for (let i = 1; i < r.pts.length; i++) { const a = r.pts[i - 1], b = r.pts[i]; for (let k = 0; k < 4; k++) L.push([a[0] + (b[0] - a[0]) * k / 4, a[1] + (b[1] - a[1]) * k / 4]); }
  for (const [x, z] of L) { const p = places.find((q) => (q.form === "sky" || q.form === "canals" || q.form === "stilts") && Math.hypot(q.x - x, q.z - z) < q.r * 1.02); w.push(!p && under(x, z) < 0.7); }
  let from = -1; for (let i = 0; i < L.length; i++) { if (w[i] && from < 0) from = i; if (!w[i] && from >= 0) { if (w[i + 1] || w[i + 2]) continue; const a = L[Math.max(0, from - 1)], b = L[Math.min(L.length - 1, i)]; from = -1; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 260 && !bridges.some((q) => Math.hypot((q.ax + q.bx) / 2 - (a[0] + b[0]) / 2, (q.az + q.bz) / 2 - (a[1] + b[1]) / 2) < 20)) bridges.push({ ax: a[0], az: a[1], bx: b[0], bz: b[1] }); } }
}
/** Named land: the ravines, the tops of the ranges, the lakes. Found by standing in them. */
export const lands = LAKE_AT.map(([id, x, z, r]) => ({ id: "l_" + x, t: "lake", name: LAKES[id][0], line: LAKES[id][1], x, z, r: r * 1.5 }));
RANGES.forEach((q, i) => { let best = null, bh = -1; for (const p of q.line) { const h = raw(p[0], p[1], false); if (h > bh) { bh = h; best = p; } } lands.push({ id: "p_" + i, t: "peak", name: PEAKS[i % PEAKS.length], line: PEAK_LINES[i % PEAK_LINES.length] + " (" + q.name + ")", x: best[0], z: best[1], r: 90 }); });
{ let n = 0; for (let j = -13; j <= 13; j++) for (let i = -13; i <= 13; i++) { const x = i * 410 + 60, z = j * 410 - 40; if (ravine(x, z) > 14 && raw(x, z, false) > 12 && !lands.some((l) => l.t === "ravine" && Math.hypot(l.x - x, l.z - z) < 900)) { lands.push({ id: "r_" + n, t: "ravine", name: RAVINES[n % RAVINES.length], line: RAVINE_LINES[n % RAVINE_LINES.length], x, z, r: 85 }); n++; } } }
const flat = new Map(), FB = 256;
function put(p) { const r = Math.max(p.r * 1.85, REACH(p)) + 20; for (let i = Math.floor((p.x - r) / FB); i <= Math.floor((p.x + r) / FB); i++) for (let j = Math.floor((p.z - r) / FB); j <= Math.floor((p.z + r) / FB); j++) { const k = i * 4096 + j; let l = flat.get(k); if (!l) flat.set(k, (l = [])); l.push(p); } }
for (const p of everywhere) put(p);
export const nearPlaces = (x, z) => flat.get(Math.floor(x / FB) * 4096 + Math.floor(z / FB)) || [];

/* ---------------------------------------------------------------
   Landforms: something in every square of the map (forms.js)
   --------------------------------------------------------------- */
const forms = new Map(), plain = (x, z) => withRiver(x, z, raw(x, z, false));
const draw = (deal, R) => { let t = 0; for (const k in deal) t += deal[k]; t *= R(); for (const k in deal) if ((t -= deal[k]) < 0) return k; };
/** Nothing of ours within r of here: no town, no site, no road, no track. */
function clear(x, z, r) {
  for (const p of nearPlaces(x, z)) if (Math.hypot(p.x - x, p.z - z) < (p.t === "tree" ? 470 : p.form ? REACH(p) : p.t === "vista" ? 9 : p.r * 1.45 + 4) + r) return false;
  for (let i = 0; i < 9; i++) { const u = x + (i ? Math.cos(i * 0.785) * r : 0), v = z + (i ? Math.sin(i * 0.785) * r : 0); if (roadDist(u, v) < 7 || streams.streamDist(u, v) < 5 || r > 24 && rail.railDist(u, v) < 45 || rail.railDist(u, v) < 9) return false; } return true;
}
function formOf(i, j) {
  const key = i * 4096 + j; let f = forms.get(key); if (f !== undefined) return f; f = null; const R = mulberry(Math.floor(hash2(i, j, SEED + 57) * 1e9));
  for (let n = 0; n < 7 && !f; n++) {
    const m = n < 5 ? 34 : 18, x = (i + 0.5) * CELL + (R() - 0.5) * (CELL - m * 2), z = (j + 0.5) * CELL + (R() - 0.5) * (CELL - m * 2), y = plain(x, z), a = R() * 6.283, q = R(), realm = realmAt(x, z), k = draw(n > 4 ? TIGHT : y > 105 ? HIGH : y < 3.4 ? SHORE : DEAL[realm], R), S = SIZE[k], room = Math.min(x - i * CELL, (i + 1) * CELL - x, z - j * CELL, (j + 1) * CELL - z), r = Math.min(room, S[0] + (S[1] - S[0]) * q);
    if (y < S[3] || y > 230 || r < S[0] * 0.8 || !clear(x, z, r)) continue;
    let lo = y, hi = y, torn = false; for (let b = 0; b < 8; b++) { const u = x + Math.cos(b * 0.785) * r, v = z + Math.sin(b * 0.785) * r, h = plain(u, v); lo = Math.min(lo, h); hi = Math.max(hi, h); torn = torn || ravine(u, v) > 1.5; } if (hi - lo > S[2] || lo < S[3] * 0.5 || torn || ravine(x, z) > 1.5) continue;
    f = { k, x, z, r, a, q, y, realm, s: Math.floor(R() * 1e9), list: null };
  }
  forms.set(key, f); return f;
}
/** The landform this point is in, or null. */
export function formAt(x, z) { const f = formOf(Math.floor(x / CELL), Math.floor(z / CELL)); return f && Math.hypot(x - f.x, z - f.z) < f.r ? f : null; }
/** Metres to the edge of the nearest one. */
export function featNear(x, z) { let d = 1e9; const i = Math.floor(x / CELL), j = Math.floor(z / CELL); for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) { const f = formOf(i + u, j + v); if (f) d = Math.min(d, Math.max(0, Math.hypot(x - f.x, z - f.z) - f.r)); } return d; }
const fits = (x, z) => roadDist(x, z) > 4.5 && rail.railDist(x, z) > 7 && streams.streamDist(x, z) > 1.5;

/* ---------------------------------------------------------------
   The answer
   --------------------------------------------------------------- */
export function height(x, z) { const h = hollow(x, z, surface(x, z)); return rail.railHollow ? rail.railHollow(x, z, h) : h; }
// Seat the full width of each deck on the bank, including the two metres
// beyond the surveyed crossing. Fade back into the road outside the landing.
export const bridgeApron = 2;
const crossings = lineIndex(14);
// At a fork (Barrowmead), leave space between the parapets and give
// the two roads a common level where they meet the bank.
const ends = bridges.flatMap(b => ["a", "b"].map(k => ({ b, k, x: b[k + "x"], z: b[k + "z"] })));
for (const e of ends) {
  const other = ends.find(q => q.b !== e.b && Math.hypot(q.x - e.x, q.z - e.z) < 9);
  if (!other) continue;
  const dx = e.x - other.x, dz = e.z - other.z, shift = (9 / Math.hypot(dx, dz) - 1) / 2;
  e.b[e.k + "x"] += dx * shift;
  e.b[e.k + "z"] += dz * shift;
  e.shared = Math.max(1.2, naturalSurface(e.x, e.z), naturalSurface(other.x, other.z));
}
for (let i = 0; i < ends.length; i += 2) {
  const { ax, az, bx, bz } = ends[i].b;
  const length = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / length, dz = (bz - az) / length;
  const ya = ends[i].shared ?? Math.max(1.2, naturalSurface(ax - dx * bridgeApron, az - dz * bridgeApron));
  const yb = ends[i + 1].shared ?? Math.max(1.2, naturalSurface(bx + dx * bridgeApron, bz + dz * bridgeApron));
  addSeg(crossings, [ax, az], [bx, bz], { ax, az, dx, dz, length, ya, yb });
}
/* ---------------- cliffs that are not smooth ----------------
   Nothing here names a place. Wherever the land is steep, whoever made it so (a range, a ravine, a bowl a city stands in, a hole a city hangs
   over), it is broken into buttresses and gullies; and because it is asked of the one function all of the ground comes from, feet, trees, water
   and a friend's phone agree about it. The land is asked for again a few metres to one side, by a slow noise: on the level that is the same
   land, and on a cliff it is the face pushed in or out, which is what a height alone cannot say. Lumps are eight metres and more across, since
   the ground is drawn from points two metres apart and anything finer would be spikes. */
/** How far this is from anything somebody made and counts on: 0 at it, 1 well clear. Roads, rails, water, bridges, and whoever lives here. `grow`: how wide the thing to be put here is. */
export function wildAt(x, z, grow) {
  const w = grow || 0; let k = smooth(8 + w, 20 + w, nearest(roads, x, z).d); if (k <= 0) return 0;
  k = Math.min(k, smooth(12 + w, 26 + w, rail.railDist(x, z))); if (k <= 0) return 0; k = Math.min(k, smooth(3 + w, 12 + w, streams.streamDist(x, z)), smooth(1 + w, 9 + w, riverDist(x, z)), smooth(10 + w, 18 + w, nearest(crossings, x, z).d)); if (k <= 0) return 0;
  for (const p of nearPlaces(x, z)) {
    const d = Math.hypot(x - p.x, z - p.z); if (p.form === "sky") continue; // the hole under it is the wildest place there is, and its bridges are roads
    if (p.form === "bowl") { const e = Math.atan2(z - p.z, x - p.x), door = Math.abs(((e - p.back + Math.PI * 5) % TAU) - Math.PI) * d; k = Math.min(k, Math.max(smooth(p.r * 1.06 + w, p.r * 1.13 + w, d) * smooth(34 + w, 48 + w, door), smooth(p.r * 1.36, p.r * 1.45, d))); } // galleries are cut into the foot of the wall, and there is the Door
    else if (p.t === "tree") k = Math.min(k, smooth(440, 500, d)); else { const r = p.form ? REACH(p) : p.t === "vista" ? 11 : p.t === "shack" ? 15 : p.r * 1.35 + 8; k = Math.min(k, smooth(r + w, r + 14 + w, d)); }
    if (k <= 0) return 0;
  }
  return k;
}
/* Most of the land is not steep and need not be asked twice. The heights at the corners of a sixteen metre net are kept, and how steep it is
   between them; what lies among four level corners is left as it is. It fades from one square to the next, so there is no step at their edges. */
const NET = 16, tops = new Map(), steeps = new Map(), pin = (i, j) => (i + 2048) * 4096 + j + 2048;
function topAt(i, j) { const k = pin(i, j); let h = tops.get(k); if (h === undefined) { if (tops.size > 60000) tops.clear(); tops.set(k, (h = naturalSurface(i * NET, j * NET))); } return h; }
function steepAt(i, j) {
  const k = pin(i, j); let s = steeps.get(k); if (s !== undefined) return s; if (steeps.size > 60000) steeps.clear();
  const h = topAt(i, j); s = smooth(3.2, 6.4, Math.max(Math.abs(topAt(i + 1, j) - h), Math.abs(topAt(i - 1, j) - h), Math.abs(topAt(i, j + 1) - h), Math.abs(topAt(i, j - 1) - h))); steeps.set(k, s); return s;
}
/** 0 where the land is plainly not steep, 1 where it may well be. */
function maybe(x, z) { const u = x / NET, v = z / NET, i = Math.floor(u), j = Math.floor(v), a = steepAt(i, j), b = steepAt(i + 1, j), c = steepAt(i, j + 1), d = steepAt(i + 1, j + 1); return a + b + c + d === 0 ? 0 : lerp(lerp(a, b, u - i), lerp(c, d, u - i), v - j); }
const crease = (n) => 1 - Math.min(1, Math.abs(n) * 2.4);
/** The land, and where it is steep the land with its face broken. */
function broken(x, z) {
  const h = naturalSurface(x, z), may = h < -7 ? 0 : maybe(x, z); if (may <= 0) return h; const a = noise(x / 17, z / 17, 401), b = noise(x / 17, z / 17, 402), u = a * 5.0 - crease(noise(x / 26, z / 26, 403)) * 5.4 + 2.0 + noise(x / 52, z / 52, 405) * 12, v = b * 5.0 - crease(noise(x / 26, z / 26, 404)) * 5.4 + 2.0 + noise(x / 52, z / 52, 406) * 12, l = Math.hypot(u, v); if (l < 0.05) return h;
  const q = naturalSurface(x + u, z + v), k = smooth(0.42, 1.0, Math.abs(q - h) / l); if (k <= 0) return h; const w = wildAt(x, z); if (w <= 0) return h; const y = h + clamp(q - h, -24, 24) * k * w * may;
  /* And in beds: a sheer riser, a ledge, a riser. Pushed in and out alone, a mountainside was still one long slope with a straight edge against the sky. Beds are eleven metres or so, dip across the country, and are thick here and thin there. */
  const t = y / 11 + noise(x / 90, z / 90, 407) * 1.5 + noise(x / 21, z / 21, 408) * 0.3, f = t - Math.floor(t); return y + (smooth(0.3, 0.7, f) - f) * 11 * (0.5 + 0.35 * noise(x / 45, z / 45, 409)) * k * w * may;
}
/** The same with the World Tree's hollow roofed over: what is seen of it from outside. `far`: for the sheet the whole continent is on, whose points are too far apart to show a broken face. */
export function surface(x, z, far) {
  const h = far ? naturalSurface(x, z) : broken(x, z), near = nearest(crossings, x, z);
  if (near.d >= 14) return h;
  const { ax, az, dx, dz, length, ya, yb } = near.tag;
  const along = (x - ax) * dx + (z - az) * dz, across = Math.abs((z - az) * dx - (x - ax) * dz);
  const bank = Math.min(along, length - along), y = along < length / 2 ? ya : yb;
  // Cut high ground below the arch without filling in the channel.
  const ceiling = lerp(ya, yb, clamp((along + bridgeApron) / (length + 2 * bridgeApron), 0, 1)) - 0.5 * smooth(-1, 2, bank);
  const bed = Math.min(ceiling, lerp(y, h, smooth(0, 3, bank)));
  return lerp(h, bed, smooth(-11, -4, bank) * smooth(7, 4, across));
}
function naturalSurface(x, z) {
  let h = raw(x, z, true); const deep = ravine(x, z);
  const l = flat.get(Math.floor(x / FB) * 4096 + Math.floor(z / FB));
  let level = 0, y = 0;
  if (l) for (const p of l) { if (p.t === "vista" || p.t === "tree") continue; const d = Math.hypot(x - p.x, z - p.z); if (d > REACH(p)) continue; const k = smooth(REACH(p), HOLD(p), d); if (k > level) { level = k; y = p.y + noise(x / 31, z / 31, 14) * (p.t === "city" ? 0.1 : p.t === "academy" ? 0.05 : 0.35) + (p.form ? FORM[p.form](p, d, Math.atan2(z - p.z, x - p.x), x, z) : 0); } }
  const rd = nearest(roads, x, z).d;
  if (rd < 15 && level < 1) h = lerp(raw(x, z, false) - 0.12, h, smooth(3, 15, rd));
  h = withRiver(x, z, h) ; if (deep > 0 && h > 1) h = Math.max(h - deep, Math.min(h, -1.6 + noise(x / 14, z / 14, 86) * 1.2));
  if (level > 0) h = lerp(h, y, level); else { const f = formAt(x, z); if (f) h = bend(f, x, z, h); }
  return rail.railShape(x, z, streams.streamShape(x, z, h));
}

const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const ROCK = [0.47, 0.45, 0.45], SAND = [0.86, 0.78, 0.56], SNOW = [0.94, 0.96, 1.0], ROAD = [0.68, 0.58, 0.42];
/* What else grows in drifts among the grass of each land: hay, sea lavender, heather, thrift, gold broom, moss, ash-weed. */
const HEATHS = { hearth: [0.72, 0.66, 0.3], tide: [0.6, 0.66, 0.56], gale: [0.68, 0.5, 0.62], stone: [0.62, 0.54, 0.38], lumen: [0.94, 0.8, 0.4], dusk: [0.32, 0.4, 0.36], scar: [0.42, 0.33, 0.4] }, HEATH = REALM_IDS.map((id) => HEATHS[id] || HEATHS.hearth);
/**
 * What the ground is like at a point: colour, how much grass, how much wood, how well it burns.
 * `h` and `ny` (how flat) are what the caller already knows.
 */
export function ground(x, z, h, ny) {
  const at = realmWeights(x, z);
  let grass = [0, 0, 0], soil = [0, 0, 0], heath = [0, 0, 0], wood = 0, fuel = 0;
  for (let i = 0; i < R.length; i++) { const w = weights[i]; if (w < 0.004) continue; for (let k = 0; k < 3; k++) { grass[k] += R[i].grass[k] * w; soil[k] += R[i].soil[k] * w; heath[k] += HEATH[i][k] * w; } wood += R[i].wood * w; fuel += R[i].fuel * w; }
  const n = noise(x / 46, z / 46, 91), n2 = noise(x / 11, z / 11, 92), dry = fbm(x / 240, z / 240, 2, 93);
  let g = 1, c = mix3(grass, [grass[0] * 1.22, grass[1] * 1.08, grass[2] * 0.8], clamp(0.5 + n * 0.6 + dry * 0.5, 0, 1));
  const lie = noise(x / 74, z / 74, 96) + n2 * 0.22; if (lie > 0.12) c = mix3(c, heath, smooth(0.12, 0.62, lie) * 0.6); else if (lie < -0.2) { const k = 1 - 0.26 * smooth(-0.2, -0.7, lie); c = [c[0] * k * 0.94, c[1] * k, c[2] * k]; } // no hillside is one green
  c = mix3(c, soil, smooth(0.5, 0.85, n2 * 0.6 + n * 0.5) * 0.5);
  const steep = smooth(0.86, 0.7, ny); c = mix3(c, ROCK, steep); g *= 1 - steep;
  const dp = ravine(x, z), shore = smooth(1.9, 0.7, h) * (1 - smooth(1, 8, dp) * 0.8); tint: { const st = smooth(0.95, 0.6, ny); if (st > 0) c = mix3(c, [0.56, 0.49, 0.43], st * 0.35); } c = mix3(c, SAND, shore); g *= 1 - shore;
  let snow = 0;
  if (h > 118) { const s = snow = smooth(128, 158, h + n * 14) * smooth(0.6, 0.8, ny); c = mix3(c, SNOW, s); g *= 1 - smooth(118, 140, h); }
  const rd = nearest(roads, x, z).d + n2 * 0.7, road = smooth(3.4, 2.0, rd); c = mix3(c, ROAD, road * 0.92); g *= 1 - smooth(4.2, 2.6, rd);
  if (h < 0) c = mix3(c, [0.3, 0.42, 0.42], smooth(0, -5, h));
  // woods grow in masses with clearings, not evenly
  const patch = fbm(x / 210, z / 210, 3, 94);
  let tree = smooth(0.62 - wood * 1.35, 0.78 - wood * 0.9, patch * 0.5 + 0.5) * (1 - steep) * smooth(1.4, 3, h) * smooth(150, 110, h) * smooth(6, 11, rd);
  const sd = Math.hypot(x - 850, z + 350);
  if (sd < SCAR_R * 1.5) { const k = smooth(SCAR_R * 1.5, SCAR_R * 0.9, sd); c = mix3(c, [0.33, 0.27, 0.36], k); g *= 1 - k * 0.92; tree *= 1 - k; }
  const l = flat.get(Math.floor(x / FB) * 4096 + Math.floor(z / FB));
  let town = 0;
  if (l) for (const p of l) { const d = Math.hypot(x - p.x, z - p.z); if (d < p.r * 1.25) { const k = smooth(p.r * 1.25, p.r, d); tree *= 1 - k; if (p.streets || p.paved) { const u = smooth(p.r * 1.04, p.r * 0.95, d); town = Math.max(town, 0.22 * u); if (p.paved) g *= 1 - 0.3 * u; } /* what lies in the streets and the yards of these is laid below; a school has mown lawns, and its paths show on them */ else if (p.t === "city" || p.t === "town" || p.t === "village" || p.t === "abandoned" || p.t === "shrine" || p.t === "academy") { const u = smooth(p.r * 1.04, p.r * 0.9, d) * (p.t === "city" ? 0.95 : p.t === "town" ? 0.6 : p.t === "academy" ? 0.34 : 0.25) * (0.7 + 0.3 * n2 + (p.t === "city" ? 0.2 : 0)); town = Math.max(town, clamp(u, 0, 1)); c = mix3(c, p.t === "city" ? [0.7, 0.67, 0.62] : [0.62, 0.53, 0.38], clamp(u * (p.t === "city" ? 2 : 1), 0, 1) * (p.t === "city" ? 0.97 : 0.85)); g *= 1 - clamp(u * 1.3, 0, 1); } if (p.form === "canals" || p.form === "sky" || p.form === "stilts") { town = 0; } if (p.t === "shack" && d < 7.5) town = Math.max(town, 0.25); /* no boulder through the floor */ if (p.t === "camp") { const u = smooth(p.r * 0.7, p.r * 0.3, d); c = mix3(c, soil, u * 0.8); g *= 1 - u; } } }
  const o = { realm: REALM_IDS[at], c, grass: clamp(g, 0, 1), tree: clamp(tree, 0, 1), fuel: 0, town, road, rock: steep, sand: shore, snow };
  const f = town < 0.05 && formAt(x, z); if (f) tint(f, x, z, h, o);
  if (l) for (const p of l) if (p.paved && Math.hypot(x - p.x, z - p.z) < p.r * 1.1) { const k = pavedAt(p, x, z); if (k > 0) { o.grass *= 1 - k; o.tree *= 1 - k; o.fuel = k > 0.5 ? 0.001 : 0; o.town = Math.max(o.town, k * 0.95); o.c = mix3(o.c, [0.7, 0.67, 0.61], k * 0.9); } }
  if (l) for (const p of l) if (p.spokes) { const k = bankAt(p, x, z); if (k > 0) { o.town = lerp(o.town, 0.2, k); o.grass = Math.max(o.grass, 0.49 * k); o.rock *= 1 - k; o.fuel = 0.001; o.c = mix3(o.c, [grass[0] * 1.1, grass[1] * 1.04, grass[2] * 0.9], k); } }
  const wx = x - WT.x, wz = z - WT.z, wd = wx * wx + wz * wz; // the World Tree drinks what falls near it, and nothing grows on the stairs
  if (wd < 220900) { o.tree *= smooth(130, 260, Math.sqrt(wd)); if ((wd < 7000 || inLane(x, z)) && h < surface(x, z) - 1.5) { o.under = true; o.tree = o.grass = 0; o.rock = Math.max(o.rock, 0.3); o.c = mix3(o.c, [0.3, 0.25, 0.22], 0.6); } }
  if (l) for (const p of l) if (p.streets) { const d = Math.hypot(x - p.x, z - p.z); if (d < p.r) {
    // behind the houses and down the lanes the ground is only walked on: bare in a town, thin in a village, and coming back where nobody is left
    const B = p.streets.built, wear = smooth(B + 6, B - 1, d + n2 * 1.5) * (p.t === "town" ? 0.97 : p.t === "village" ? 0.55 : 0.3); if (wear > 0) { o.grass *= 1 - wear; o.c = mix3(o.c, [0.58, 0.5, 0.37], wear * 0.92); }
    const k = laid(p, x, z, d, n2 * 0.25) * (p.t === "town" ? 1 : p.t === "village" ? 0.85 : 0.5); if (k > 0) { o.grass *= 1 - k; o.fuel = k > 0.5 ? 0.001 : 0; if (p.t === "town") { o.town = Math.max(o.town, k * 0.95); o.road *= 1 - k; o.c = mix3(o.c, [0.68, 0.63, 0.55], k * 0.85); } else { o.road = Math.max(o.road, k * 0.9); o.c = mix3(o.c, ROAD, k * 0.94); } } } }
  const rl = rail.railDist(x, z, h); if (rl < 9) { o.tree = 0; const k = smooth(4.2, 2.8, rl); o.grass *= 1 - k; o.c = mix3(o.c, [0.5, 0.47, 0.44], k); o.road = Math.max(o.road, k * 0.8); o.rock *= 1 - k; }
  const sw = streams.streamDist(x, z); if (sw < 3.5) { const k = smooth(3.5, 0.6, sw + n2 * 0.8); o.tree *= 1 - k; o.grass *= 1 - k * 0.85; o.c = mix3(o.c, [0.46, 0.44, 0.38], k * 0.75); o.sand = Math.max(o.sand, k * 0.6); }
  o.fuel = o.fuel || fuel * clamp(o.grass + o.tree * 0.5, 0, 1); return o;
}
/** The most wood there could be at a point, from the realm and the drift of the woods alone: most places can be told they have no tree without being measured. */
function woods(x, z) { realmWeights(x, z); let w = 0; for (let i = 0; i < R.length; i++) w += R[i].wood * weights[i]; return smooth(0.62 - w * 1.35, 0.78 - w * 0.9, fbm(x / 210, z / 210, 3, 94) * 0.5 + 0.5); }
/** Bushes keep company: over 0 is in a thicket. */
const thicket = (x, z) => noise(x / 34, z / 34, 98) + 0.4 * noise(x / 150, z / 150, 99) - 0.12;
/** What stands on a chunk of 64 m: [kind, x, z, size, turn, tone]. The same list near and far. */
export function flora(cx, cz, big) {
  const rnd = mulberry(Math.floor(hash2(cx, cz, SEED + 3) * 1e9)), out = [], x0 = cx * CHUNK, z0 = cz * CHUNK, n = 8, step = CHUNK / n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = x0 + (i + rnd()) * step, z = z0 + (j + rnd()) * step, a = rnd(), b = rnd(), s = rnd(); if (a < 0.8 ? (big || a >= 0.3 && streams.streamDist(x, z) > 2.8) && a >= woods(x, z) * 0.8 + 0.006 : big && !(a > 0.86 && (b < 0.55 && thicket(x, z) > 0 || a > 0.93 && s > 0.55))) continue; let h = big ? 0 : height(x, z), hx, hz;
    if (big) { hx = height(x + 1, z); hz = height(x, z + 1); h = height(x, z); hx -= h; hz -= h; }
    const rl = rail.railDist(x, z); if (rl < 7 && rail.railDist(x, z, h) === rl) continue; // nothing on the track; over a tunnel it is only a hill
    if (h < 0.7) { if (h > -0.9 && a < 0.3 && !big) out.push(["reed", x, z, 0.7 + s * 0.6, b * 6.28, s, h]); continue; }
    if (!big) { hx = height(x + 1, z) - h; hz = height(x, z + 1) - h; } const ny = 1 / Math.hypot(hx, 1, hz), g = ground(x, z, h, ny), kinds = REALMS[g.realm].trees;
    const bk = streams.streamDist(x, z); if (bk < 2.8) { if (!big && bk > 0.3 && b < 0.36) out.push([bk < 1.1 ? "reed" : "fern", x, z, 0.6 + s * 0.4, b * 40, s, h]); continue; } // a green edge to every brook
    if (g.under) continue;
    if (a < g.tree * 0.8 + g.grass * 0.006) out.push([g.realm !== "dusk" && h > 105 ? "pine" : kinds[Math.floor(b * kinds.length)], x, z, 0.75 + s * 0.65, b * 40, s, h]);
    else if (a > 0.985 - g.rock * 0.12 && g.town < 0.2 && g.road < 0.1) out.push([s > 0.55 ? "boulder" : "rock", x, z, 0.6 + s * 0.9, b * 6.28, s, h]);
    else if (a > 0.86 && g.grass > 0.5) { const t = b < 0.55 ? thicket(x, z) : -1; if (!big || t > 0) out.push([t > 0 ? "bush" : g.tree > 0.3 ? "fern" : "flower", x, z, t > 0 ? 0.9 + s * 0.7 + smooth(0, 0.5, t) * 0.9 : 0.7 + s * 0.6, b * 40, s, h]); }
    else if (a > 0.8 && a < 0.836 && g.town < 0.2 && g.road < 0.1 && g.rock < 0.5) { const k = g.tree > 0.25 ? (b < 0.4 ? "stump" : b < 0.7 ? "fungi" : "log") : g.sand > 0.4 ? "bone" : b < 0.5 ? "fungi" : "pebbles", t = b * 40; out.push([k, x, z, (k === "log" ? 0.45 : 0.7) + s * 0.4, t, s, h, k === "log" ? hx * Math.cos(t) - hz * Math.sin(t) : 0]); }
  }
  for (let i = Math.floor(x0 / CELL); i <= Math.floor((x0 + CHUNK - 0.01) / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor((z0 + CHUNK - 0.01) / CELL); j++) { const f = formOf(i, j); if (f) for (const p of stand(f, surface, fits)) if (p[1] >= x0 && p[1] < x0 + CHUNK && p[2] >= z0 && p[2] < z0 + CHUNK) out.push(p); }
  crags(cx, cz, out);
  const fx = YARD.x - x0 - CHUNK / 2, fz = YARD.z - z0 - CHUNK / 2, m = CHUNK / 2 + YARD.clear; if (Math.abs(fx) > m || Math.abs(fz) > m) return out; /* the low field is mown */ return out.filter((q) => q[0] === "flower" || q[0] === "pebbles" || Math.hypot(q[1] - YARD.x, q[2] - YARD.z) > YARD.clear);
}
/* Rock standing out of a steep face (shapes.js: crag, ledge): the bigger the drop, the bigger the rock. It is dealt from a pack of its own, so that
   nothing else that stands anywhere has moved, and it is the same on every machine, because it can be climbed. */
/** How much room a rock that size takes up, from its middle: for whoever puts something down beside one. 0 for anything else that stands on a chunk. */
export const girth = (f) => (f[0] === "crag" || f[0] === "ledge" ? f[3] * 2.6 : 0);
const steepness = (x, z, h, e) => [(surface(x + e, z) - h) / e, (surface(x, z + e) - h) / e];
export function crags(cx, cz, out) {
  const rnd = mulberry(Math.floor(hash2(cx, cz, SEED + 71) * 1e9)), n = 5, step = CHUNK / n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (cx + (i + 0.1 + rnd() * 0.8) / n) * CHUNK, z = (cz + (j + 0.1 + rnd() * 0.8) / n) * CHUNK, a = rnd(), b = rnd(), s = rnd(); if (a > 0.58 || maybe(x, z) < 0.5) continue;
    const h = surface(x, z); if (h < -3) continue; let [gx, gz] = steepness(x, z, h, 5), g = Math.hypot(gx, gz); if (g < 0.8) continue; if (h > 112 && g < 1.05) continue; // snow lies on those
    const dx = -gx / g, dz = -gz / g, drop = h - surface(x + dx * 9, z + dz * 9), tall = Math.max(0, drop) + Math.max(0, surface(x - dx * 9, z - dz * 9) - h) + Math.max(0, h - surface(x + dx * 18, z + dz * 18) - drop); if (drop < 3 || tall < 9) continue;
    const size = clamp(tall / 16, 0.8, 3.1) * (0.65 + s * 0.6); if (wildAt(x, z, size * 3.2) < 0.6) continue; if (height(x, z) < h - 0.5) continue; // over a tunnel's mouth
    const crag = b < 0.62, back = Math.max(0, 1.7 - (crag ? 4.6 : 2.6) / g) * size; // the steeper the face the further into it, or the foot would hang in the air
    if (h - (crag ? 5.3 : 2.7) * size > surface(x - dx * (back - (crag ? 1.3 : 1) * size), z - dz * (back - (crag ? 1.3 : 1) * size)) + 0.5) continue; // and where the land falls away under it all the same, there is none
    out.push([crag ? "crag" : "ledge", x - dx * back, z - dz * back, size, Math.atan2(-dz, dx) + (rnd() - 0.5) * 0.5, rnd(), h]);
  }
  return out;
}
/* What comes up between the grass: spires of flowers, long grass gone to seed, broad leaves. It grows in drifts, one thing to a drift, thick in the middle of it, with open lawn between: a few plants to a
   place and a great many of each is what a meadow looks like, and an even scatter of everything is what a carpet does. And it gathers round boulders and the feet of trees, where nothing has grazed it. Dealt from a pack of its own, near
   by only and asked for only by whoever draws it (tiles.js): nothing here can be walked into, hidden behind or picked, so nothing else needs to know. */
export function undergrowth(cx, cz, plants) {
  const rnd = mulberry(Math.floor(hash2(cx, cz, SEED + 113) * 1e9)), n = 17, step = CHUNK / n, out = [];
  const put = (x, z, near, a, b, s) => {
    if (Math.floor(x / CHUNK) !== cx || Math.floor(z / CHUNK) !== cz) return; const h = height(x, z); if (h < 1.1) return; const ny = 1 / Math.hypot(height(x + 1, z) - h, 1, height(x, z + 1) - h); if (ny < 0.8) return; const g = ground(x, z, h, ny); if (g.under || g.grass < 0.62 || g.town > 0.05 || g.road > 0.05 || g.snow > 0.1 || streams.streamDist(x, z) < 2) return;
    const what = noise(x / 60, z / 60, 117) + noise(x / 19, z / 19, 118) * 0.3, kind = near && a < 0.6 ? (a < 0.34 ? "tall" : "broad") : g.tree > 0.45 ? (a < 0.45 ? "broad" : a < 0.9 ? "fern" : "spire") : what > 0.08 ? "spire" : what > -0.22 ? "tall" : a < 0.5 ? "broad" : "spire"; out.push([kind, x, z, (kind === "spire" ? 0.75 : 0.7) + s * 0.55, b * 40, a, h, g.realm]);
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (cx + (i + rnd()) / n) * CHUNK, z = (cz + (j + rnd()) / n) * CHUNK, a = rnd(), b = rnd(), s = rnd(), drift = noise(x / 23, z / 23, 115) + 0.45 * noise(x / 8, z / 8, 116); if (drift > 0.0 && s < 0.3 + drift * 1.7) { put(x, z, false, a, b, s); for (let k = 1; k < 2 + drift * 3; k++) { const q = b * 40 + k * 2.4, d = 0.75 + k * 0.28; put(x + Math.cos(q) * d, z + Math.sin(q) * d, false, a, (b * 7 + k * 0.31) % 1, (s * 5 + k * 0.37) % 1); } } }
  for (const f of plants) { const k = f[0] === "boulder" ? 1.45 : f[0] === "rock" ? 0.8 : f[0] === "log" ? 1.2 : f[0] === "snag" || f[0] === "slab" ? 2 : 0; if (!k) continue; const m = f[0] === "boulder" ? 7 : 3; for (let i = 0; i < m; i++) { const a = rnd() * 6.283, d = f[3] * k * (0.92 + rnd() * 0.45); put(f[1] + Math.cos(a) * d, f[2] + Math.sin(a) * d, true, rnd(), rnd(), rnd() * 0.8); } }
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } if (out.length > 420) out.length = 420; return out; // shuffled, so that whoever has to draw fewer loses some of each and not one end of the field
}
/** How dangerous it is here: a level. Rises away from towns and from the Hearthlands. */
export function danger(x, z) {
  realmWeights(x, z);
  let l = 0; for (let i = 0; i < R.length; i++) l += R[i].level * weights[i];
  const d = Math.hypot(x + 1500, z - 1800);
  return Math.max(1, Math.round(Math.min(l + 2, 1 + d / 170 * 0.9) * 0.55 + l * 0.45 + noise(x / 300, z / 300, 95) * 1.5));
}
/** Is anybody keeping the peace here? 1 in a town, 0 in the wild. */
export function safety(x, z) {
  let s = 0;
  for (const p of nearPlaces(x, z)) if (p.t === "city" || p.t === "town" || p.t === "village" || p.t === "gate" || p.t === "farm" || p.t === "academy") s = Math.max(s, smooth(p.r * 1.6 + 18, p.r * 1.1, Math.hypot(x - p.x, z - p.z)));
  return Math.max(s, 0.5 * smooth(YARD.r * 3, YARD.r * 2, Math.hypot(x - YARD.x, z - YARD.z))); // nothing wild comes up in the low field, and whatever is asked into it may stay
}

/* The best of the landforms have names, one to a square kilometre or so. The waterfalls with names are streams.js's: a stream cuts its own cliff to fall from, and the ravines' slopes never were one. */
{ const seen = {}; let n = 0; for (let j = -6; j < 6; j++) for (let i = -6; i < 6; i++) { let best = null; for (let q = 0; q < 6; q++) { const f = formOf(i * 7 + (q * 3 + j + 12) % 7, j * 7 + (q * 5 + i + 12) % 7); if (f && TITLES[f.k] && (!best || (seen[f.k] || 0) < (seen[best.k] || 0))) best = f; } if (!best || (seen[best.k] || 0) >= 4) continue; const c = seen[best.k] = (seen[best.k] || 0) + 1, T = TITLES[best.k]; lands.push({ id: "f_" + n, t: "form", form: best.k, name: OWNERS[(n * 7 + c) % OWNERS.length] + " " + T[0], line: T[1], x: best.x, z: best.z, r: best.r }); n++; } }
for (const f of streams.falls) if (f.name) lands.push({ id: "wf_" + f.id, t: "fall", name: f.name, line: f.line, x: f.x, z: f.z, r: 45 });
