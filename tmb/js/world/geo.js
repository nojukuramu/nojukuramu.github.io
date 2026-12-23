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

import { clamp, lerp, smooth, noise, fbm, ridge, hash2, mulberry } from "../util.js";
import { REALMS, REALM_IDS, PLACES, ROADS, RIVERS, RANGES, LAKE_AT, SCAR_R, FARM_NAMES, RUIN_NAMES, CAMP_NAMES } from "./places.js";
import { VIGNETTES, RUIN_LINES, CAMP_LINES, FARM_LINES, CIRCLE_LINES, RAVINES, RAVINE_LINES, PEAKS, PEAK_LINES, LAKES } from "./lore.js";

export const HALF = 6000, CHUNK = 64;
const SEED = 90210;
const R = REALM_IDS.map((id) => REALMS[id]);

/* ---------------------------------------------------------------
   Realms: whose land, and how much of each at a border
   --------------------------------------------------------------- */
const weights = new Float64Array(R.length);
function realmWeights(x, z) {
  const wx = x + noise(x / 620, z / 620, 5) * 230 + noise(x / 170, z / 170, 6) * 45, wz = z + noise(x / 620, z / 620, 7) * 230 + noise(x / 170, z / 170, 8) * 45;
  let min = Infinity, at = 0, t = 0;
  for (let i = 0; i < R.length; i++) { const d = Math.hypot(wx - R[i].x, wz - R[i].z) - (i === 6 ? -1050 : 0); weights[i] = d; if (d < min) { min = d; at = i; } }
  for (let i = 0; i < R.length; i++) { const w = Math.exp(-(weights[i] - min) / 120); weights[i] = w; t += w; }
  for (let i = 0; i < R.length; i++) weights[i] /= t;
  return at;
}
export const realmAt = (x, z) => REALM_IDS[realmWeights(x, z)];

/* ---------------------------------------------------------------
   Lines on the land: rivers and roads, found by the square they cross
   --------------------------------------------------------------- */
const BIN = 128;
function lineIndex(reach) { return { reach, bins: new Map() }; }
function addSeg(ix, a, b, tag) {
  const s = { ax: a[0], az: a[1], bx: b[0], bz: b[1], tag }, r = ix.reach;
  for (let i = Math.floor((Math.min(a[0], b[0]) - r) / BIN); i <= Math.floor((Math.max(a[0], b[0]) + r) / BIN); i++)
    for (let j = Math.floor((Math.min(a[1], b[1]) - r) / BIN); j <= Math.floor((Math.max(a[1], b[1]) + r) / BIN); j++) { const k = i * 4096 + j; let l = ix.bins.get(k); if (!l) ix.bins.set(k, (l = [])); l.push(s); }
}
const near = { d: 0, tag: null, dx: 0, dz: 0 };
function nearest(ix, x, z) {
  near.d = 1e9; near.tag = null;
  const l = ix.bins.get(Math.floor(x / BIN) * 4096 + Math.floor(z / BIN));
  if (l) for (const s of l) {
    const ex = s.bx - s.ax, ez = s.bz - s.az, t = clamp(((x - s.ax) * ex + (z - s.az) * ez) / (ex * ex + ez * ez || 1), 0, 1), d = Math.hypot(x - s.ax - ex * t, z - s.az - ez * t);
    if (d < near.d) { near.d = d; near.tag = s.tag; near.dx = ex; near.dz = ez; }
  }
  return near;
}
const ranges = lineIndex(900); for (const r of RANGES) { const p = curve(r.pts, 90, 80, 120); r.line = p; for (let i = 1; i < p.length; i++) addSeg(ranges, p[i - 1], p[i], r); }
/* Hills cut into steps with steep faces: a terrace every few metres of rise, sharper where the realm is rockier. */
function mesa(h, step, k) { const u = h / step, f = Math.floor(u), t = u - f; return lerp(h, (f + smooth(0.62, 0.9, t)) * step, k); }
/** How deep a ravine is here. They follow the zero of a slow noise, so they wind and fork and end, as cracks do. */
export function ravine(x, z) {
  const wx = x + noise(x / 90, z / 90, 81) * 16, wz = z + noise(x / 90, z / 90, 82) * 16, m = smooth(0.02, 0.34, noise(x / 700, z / 700, 83)); if (m <= 0) return 0;
  const v = Math.abs(noise(wx / 520, wz / 520, 84)); if (v > 0.075) return 0;
  return m * smooth(0.07, 0.028, v) * (34 + 16 * noise(x / 260, z / 260, 85));
}

/* ---------------------------------------------------------------
   Raw land, before anybody lived on it
   --------------------------------------------------------------- */
function raw(x, z, fine) {
  realmWeights(x, z);
  let base = 0, hill = 0, mount = 0, cut = 0;
  for (let i = 0; i < R.length; i++) { const w = weights[i]; if (w < 0.002) continue; base += R[i].base * w; hill += R[i].hill * w; mount += R[i].mount * w; cut += R[i].mesa * w; }
  const edge = Math.hypot(x, z * 1.04) / 5500 + noise(x / 1500, z / 1500, 21) * 0.13 + noise(x / 420, z / 420, 22) * 0.045;
  const land = smooth(1.02, 0.9, edge);
  let h = base + hill * (fbm(x / 330, z / 330, fine ? 4 : 3, 11) + 0.75 * noise(x / 1150, z / 1150, 15));
  if (mount > 2) { const m = ridge(x / 980, z / 980, fine ? 5 : 3, 31); h += mount * m * m * 1.7 * smooth(-0.35, 0.35, fbm(x / 1300, z / 1300, 2, 41) + 0.12); }
  const rg = nearest(ranges, x, z);
  if (rg.d < 899) { const T = rg.tag, u = rg.d / T.w, e = Math.exp(-u * u * 1.4); if (e > 0.01) { const m = ridge(x / 430 + 9, z / 430, fine ? 5 : 3, 35); h += T.h * e * (0.28 + 1.15 * m * m); } }
  // mesas and scarps, where the land is of a mind
  const mk = cut * smooth(-0.05, 0.3, noise(x / 540, z / 540, 45)); if (mk > 0.02 && h > 6) h = 6 + mesa(h - 6 + noise(x / 60, z / 60, 46) * 2.2, 17 + 9 * noise(x / 800, z / 800, 47), mk);
  // the Scar: a bowl with a lip, struck, not worn
  const sd = Math.hypot(x - 850, z + 350) + noise(x / 60, z / 60, 51) * 14;
  if (sd < SCAR_R * 1.7) { const k = sd / SCAR_R; h = lerp(h, k < 1 ? -4 + 48 * k * k * k + (k < 0.24 ? (0.24 - k) * 60 : 0) + 7 : 51 * Math.exp(-(k - 1) * 3.2) + 6, smooth(1.7, 1.05, k)); }
  if (fine) h += noise(x / 23, z / 23, 12) * 0.55 + noise(x / 9, z / 9, 13) * 0.12;
  return lerp(-26, h, land);
}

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
  for (const L of LAKE_AT) { const d = Math.hypot(x - L[1], z - L[2]); if (d < L[3] * 2.3) { const e = d / (L[3] * (1 + noise(x / 60, z / 60, 72) * 0.22)); h = Math.min(h, lerp(-5.5, Math.max(h, 1.1), smooth(0.7, 1 + Math.min(1.1, Math.max(h, 0) / 70), e))); } }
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
for (const r of roadLines) for (let i = 1; i < r.pts.length; i++) addSeg(roads, r.pts[i - 1], r.pts[i], r);
for (const p of places) p.gates = roadLines.filter((r) => r.a === p.id || r.b === p.id).map((r) => { const q = (r.a === p.id ? r.pts : r.pts.slice().reverse()).find((u) => Math.hypot(u[0] - p.x, u[1] - p.z) > p.r * 0.97) || [p.x + 1, p.z]; return Math.atan2(q[1] - p.z, q[0] - p.x); }).filter((a, i, l) => l.findIndex((b) => Math.abs(((a - b + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 0.25) === i);
export const roadDist = (x, z) => nearest(roads, x, z).d;
export const riverDist = (x, z) => { const n = nearest(rivers, x, z); return n.d - (n.tag ? n.tag.w : 0); };

/* ---------------------------------------------------------------
   What is scattered: farms, ruins, camps, stones, and gates on the borders
   --------------------------------------------------------------- */
export const sites = [];
{
  const S = 390, m = Math.floor(HALF / S), used = [...places], deck = {}, deal = mulberry(SEED + 9);
  // the stories, shuffled once; a realm deals its own first and then from the common pile, and starts again only when both are out
  const pile = (r) => { if (!deck[r] || !deck[r].length) { deck[r] = VIGNETTES.map((v, i) => i).filter((i) => VIGNETTES[i].in === r); for (let i = deck[r].length - 1; i > 0; i--) { const j = Math.floor(deal() * (i + 1)); [deck[r][i], deck[r][j]] = [deck[r][j], deck[r][i]]; } deck[r].sort((a, b) => !!VIGNETTES[a].chain - !!VIGNETTES[b].chain); } return deck[r]; };
  const cut = {}, line = (t, l) => { if (!cut[t]) { cut[t] = l.map((v) => [deal(), v]).sort((a, b) => a[0] - b[0]).map((v) => v[1]); } return cut[t].length ? cut[t].pop() : ""; };
  const spent = new Set(), story = (r) => { for (const k of [r, ""]) { const d = pile(k); while (d.length) { const i = d.pop(); if (!spent.has(i)) { spent.add(i); return i; } } } const left = VIGNETTES.findIndex((v, i) => !spent.has(i)); if (left >= 0) { spent.add(left); return left; } let i; do { i = pile("").pop(); } while (VIGNETTES[i].chain); return i; };
  // a gate wherever a road crosses from one realm to another
  let g = 0;
  for (const r of roadLines) for (let i = 2; i < r.pts.length - 2; i++) {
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
    const h = withRiver(x, z, raw(x, z, false)), realm = realmAt(x, z), roll = rnd(), rd = roadDist(x, z);
    if (h < 2.5 || used.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + (p.form ? 190 : 105))) continue;
    const slope = Math.hypot(raw(x + 20, z, false) - raw(x - 20, z, false), raw(x, z + 20, false) - raw(x, z - 20, false)) / 40;
    const id = "s" + (i + m) + "_" + (j + m), name = (l) => l[Math.floor(rnd() * l.length)];
    let s = null;
    const easy = slope < 0.26 && rd > 24 && realm !== "scar" && ravine(x, z) < 1 && ravine(x + 25, z) < 1 && ravine(x - 25, z) < 1;
    if (!easy || roll > 0.72) { const i2 = story(realm), v = VIGNETTES[i2]; s = { t: "vista", name: v.name, line: v.text, at: v.at, story: i2, r: 7 }; }
    else if (roll < 0.24 && realm !== "dusk" && h < 90) s = { t: "farm", name: name(FARM_NAMES) + (rnd() < 0.5 ? " Farm" : " Holding"), r: 34 };
    else if (roll < 0.42) s = { t: "ruin", name: name(RUIN_NAMES), r: 26 };
    else if (roll < 0.6) s = { t: "camp", name: name(CAMP_NAMES) + " Camp", r: 22 };
    else s = { t: "stones", name: "Standing Stones", r: 16, line: "" };
    if (!s) continue;
    if (s.t !== "vista") s.line = line(s.t, { farm: FARM_LINES, ruin: RUIN_LINES, camp: CAMP_LINES, stones: CIRCLE_LINES }[s.t]);
    Object.assign(s, { id, x, z, y: h - (s.t === "vista" ? ravine(x, z) : 0), realm, seed: Math.floor(rnd() * 1e9), yaw: rnd() * 6.283 });
    sites.push(s); used.push(s);
  }
}
export const siteById = Object.fromEntries(sites.map((s) => [s.id, s]));
export const everywhere = [...places, ...sites];
/* bridges: where a road goes over water */
export const bridges = [];
/** The land under a road with nothing laid over it: water, ravines and what cities do. */
function under(x, z) { let h = withRiver(x, z, raw(x, z, false)); for (const p of places) if (p.form) { const d = Math.hypot(x - p.x, z - p.z); if (d < REACH(p)) h = lerp(h, p.y + FORM[p.form](p, d, Math.atan2(z - p.z, x - p.x), x, z), smooth(REACH(p), HOLD(p), d)); } return h; }
for (const r of roadLines) {
  // walk the road in short steps; a gap opens where the ground drops away and closes where it comes back
  const w = [], L = []; for (let i = 1; i < r.pts.length; i++) { const a = r.pts[i - 1], b = r.pts[i]; for (let k = 0; k < 4; k++) L.push([a[0] + (b[0] - a[0]) * k / 4, a[1] + (b[1] - a[1]) * k / 4]); }
  for (const [x, z] of L) { const p = places.find((q) => (q.form === "sky" || q.form === "canals" || q.form === "stilts") && Math.hypot(q.x - x, q.z - z) < q.r * 1.02); w.push(!p && (under(x, z) < 0.7 || ravine(x, z) > 2.2)); }
  let from = -1; for (let i = 0; i < L.length; i++) { if (w[i] && from < 0) from = i; if (!w[i] && from >= 0) { if (w[i + 1] || w[i + 2]) continue; const a = L[Math.max(0, from - 1)], b = L[Math.min(L.length - 1, i)]; from = -1; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 260 && !bridges.some((q) => Math.hypot((q.ax + q.bx) / 2 - (a[0] + b[0]) / 2, (q.az + q.bz) / 2 - (a[1] + b[1]) / 2) < 20)) bridges.push({ ax: a[0], az: a[1], bx: b[0], bz: b[1] }); } }
}
/** Named land: the ravines, the tops of the ranges, the lakes. Found by standing in them. */
export const lands = LAKE_AT.map(([id, x, z, r]) => ({ id: "l_" + x, t: "lake", name: LAKES[id][0], line: LAKES[id][1], x, z, r: r * 1.5 }));
RANGES.forEach((q, i) => { let best = null, bh = -1; for (const p of q.line) { const h = raw(p[0], p[1], false); if (h > bh) { bh = h; best = p; } } lands.push({ id: "p_" + i, t: "peak", name: PEAKS[i % PEAKS.length], line: PEAK_LINES[i % PEAK_LINES.length] + " (" + q.name + ")", x: best[0], z: best[1], r: 90 }); });
{ let n = 0; for (let j = -13; j <= 13; j++) for (let i = -13; i <= 13; i++) { const x = i * 410 + 60, z = j * 410 - 40; if (ravine(x, z) > 14 && raw(x, z, false) > 12 && !lands.some((l) => l.t === "ravine" && Math.hypot(l.x - x, l.z - z) < 900)) { lands.push({ id: "r_" + n, t: "ravine", name: RAVINES[n % RAVINES.length], line: RAVINE_LINES[n % RAVINE_LINES.length], x, z, r: 85 }); n++; } } }
const flat = new Map(), FB = 256;
for (const p of everywhere) { const r = Math.max(p.r * 1.85, REACH(p)) + 20; for (let i = Math.floor((p.x - r) / FB); i <= Math.floor((p.x + r) / FB); i++) for (let j = Math.floor((p.z - r) / FB); j <= Math.floor((p.z + r) / FB); j++) { const k = i * 4096 + j; let l = flat.get(k); if (!l) flat.set(k, (l = [])); l.push(p); } }
export const nearPlaces = (x, z) => flat.get(Math.floor(x / FB) * 4096 + Math.floor(z / FB)) || [];

/* ---------------------------------------------------------------
   The answer
   --------------------------------------------------------------- */
export function height(x, z) {
  let h = raw(x, z, true); const deep = ravine(x, z);
  const l = flat.get(Math.floor(x / FB) * 4096 + Math.floor(z / FB));
  let level = 0, y = 0;
  if (l) for (const p of l) { if (p.t === "vista") continue; const d = Math.hypot(x - p.x, z - p.z); if (d > REACH(p)) continue; const k = smooth(REACH(p), HOLD(p), d); if (k > level) { level = k; y = p.y + noise(x / 31, z / 31, 14) * (p.t === "city" ? 0.1 : 0.35) + (p.form ? FORM[p.form](p, d, Math.atan2(z - p.z, x - p.x), x, z) : 0); } }
  const rd = nearest(roads, x, z).d;
  if (rd < 15 && level < 1) h = lerp(raw(x, z, false) - 0.12, h, smooth(3, 15, rd));
  h = withRiver(x, z, h) ; if (deep > 0 && h > 1) h = Math.max(h - deep, Math.min(h, -1.6 + noise(x / 14, z / 14, 86) * 1.2));
  return level > 0 ? lerp(h, y, level) : h;
}

const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const ROCK = [0.47, 0.45, 0.45], SAND = [0.86, 0.78, 0.56], SNOW = [0.94, 0.96, 1.0], ROAD = [0.68, 0.58, 0.42];
/**
 * What the ground is like at a point: colour, how much grass, how much wood, how well it burns.
 * `h` and `ny` (how flat) are what the caller already knows.
 */
export function ground(x, z, h, ny) {
  const at = realmWeights(x, z);
  let grass = [0, 0, 0], soil = [0, 0, 0], wood = 0, fuel = 0;
  for (let i = 0; i < R.length; i++) { const w = weights[i]; if (w < 0.004) continue; for (let k = 0; k < 3; k++) { grass[k] += R[i].grass[k] * w; soil[k] += R[i].soil[k] * w; } wood += R[i].wood * w; fuel += R[i].fuel * w; }
  const n = noise(x / 46, z / 46, 91), n2 = noise(x / 11, z / 11, 92), dry = fbm(x / 240, z / 240, 2, 93);
  let g = 1, c = mix3(grass, [grass[0] * 1.22, grass[1] * 1.08, grass[2] * 0.8], clamp(0.5 + n * 0.6 + dry * 0.5, 0, 1));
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
  if (l) for (const p of l) { const d = Math.hypot(x - p.x, z - p.z); if (d < p.r * 1.25) { const k = smooth(p.r * 1.25, p.r, d); tree *= 1 - k; if (p.t === "city" || p.t === "town" || p.t === "village" || p.t === "abandoned" || p.t === "shrine") { const u = smooth(p.r * 1.04, p.r * 0.9, d) * (p.t === "city" ? 0.95 : p.t === "town" ? 0.6 : 0.25) * (0.7 + 0.3 * n2 + (p.t === "city" ? 0.2 : 0)); town = Math.max(town, clamp(u, 0, 1)); c = mix3(c, p.t === "city" ? [0.7, 0.67, 0.62] : [0.62, 0.53, 0.38], clamp(u * (p.t === "city" ? 2 : 1), 0, 1) * (p.t === "city" ? 0.97 : 0.85)); g *= 1 - clamp(u * 1.3, 0, 1); } if (p.form === "canals" || p.form === "sky" || p.form === "stilts") { town = 0; } if (p.t === "camp") { const u = smooth(p.r * 0.7, p.r * 0.3, d); c = mix3(c, soil, u * 0.8); g *= 1 - u; } } }
  return { realm: REALM_IDS[at], c, grass: clamp(g, 0, 1), tree: clamp(tree, 0, 1), fuel: fuel * clamp(g + tree * 0.5, 0, 1), town, road, rock: steep, sand: shore, snow };
}
/** What stands on a chunk of 64 m: [kind, x, z, size, turn, tone]. The same list near and far. */
export function flora(cx, cz) {
  const rnd = mulberry(Math.floor(hash2(cx, cz, SEED + 3) * 1e9)), out = [], x0 = cx * CHUNK, z0 = cz * CHUNK, n = 8, step = CHUNK / n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = x0 + (i + rnd()) * step, z = z0 + (j + rnd()) * step, a = rnd(), b = rnd(), s = rnd(), h = height(x, z);
    if (h < 0.7) { if (h > -0.9 && a < 0.3) out.push(["reed", x, z, 0.7 + s * 0.6, b * 6.28, s, h]); continue; }
    const hx = height(x + 1, z) - h, hz = height(x, z + 1) - h, ny = 1 / Math.hypot(hx, 1, hz), g = ground(x, z, h, ny), kinds = REALMS[g.realm].trees;
    if (a < g.tree * 0.8 + g.grass * 0.006) out.push([g.realm !== "dusk" && h > 105 ? "pine" : kinds[Math.floor(b * kinds.length)], x, z, 0.75 + s * 0.65, b * 40, s, h]);
    else if (a > 0.985 - g.rock * 0.12 && g.town < 0.2 && g.road < 0.1) out.push([s > 0.55 ? "boulder" : "rock", x, z, 0.6 + s * 0.9, b * 6.28, s, h]);
    else if (a > 0.86 && g.grass > 0.5) out.push([b < 0.45 ? "bush" : g.tree > 0.3 ? "fern" : "flower", x, z, 0.7 + s * 0.6, b * 40, s, h]);
  }
  return out;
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
  for (const p of nearPlaces(x, z)) if (p.t === "city" || p.t === "town" || p.t === "village" || p.t === "gate" || p.t === "farm") s = Math.max(s, smooth(p.r * 1.6 + 18, p.r * 1.1, Math.hypot(x - p.x, z - p.z)));
  return s;
}
