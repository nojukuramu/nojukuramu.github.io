/* railroute.js — where the railway runs, and nothing else: pure, so the ground (geo.js, in the worker too) and the trains
 * (rail.js) lay the same line. The loop joins five cities; the sixth has a branch, and the branch has a gap in it.
 *
 * The way in plan is drawn by hand, as a surveyor's stakes: a path-finder found the first one (gentle ground, no towns, no
 * Scar) and it was then straightened by eye, so that the curves are wide and something is worth looking at out of each window.
 * The heights are worked out here from the land itself: as level as the grade allows, on a bank where the ground dips,
 * in a cutting where it swells, on arches where it falls away and in the dark where it does not get out of the way.
 *
 * planRail() is called once by geo.js; until then nothing is anywhere near a track. */
import { clamp, lerp, smooth, noise } from "../util.js";

export const LOOP = ["corrin", "dunmark", "vantry", "solenne", "merrow"], BRANCH = { from: ["merrow", "corrin"], to: "mirehold" };
export const STEP = 8, GAUGE = 1.7, TRACKS = 2.3, GRADE = 0.042; // metres between samples; rail to rail; a track's middle from the line's; the steepest climb
export const BED = 5.2, BORE = 5.4; // half the width of what is levelled for it, and of what is dug for a tunnel

/* Stakes, west about. A stake with a name is a station's middle: the two on either side of it keep the platform straight. */
const st = (id, x, z, hx, hz) => { const l = Math.hypot(hx, hz), o = []; for (const d of [-210, -120, -40, 40, 120, 210]) o.push([x + hx / l * d, z + hz / l * d]); o.id = id; o.mid = [x, z]; return o; };
const WAY = [
  st("corrin", -959, 1337, -0.67, -0.75), [-1230, 1050], [-1430, 885], [-1660, 745], [-1910, 615], [-2170, 510], [-2430, 420], [-2690, 325], [-2930, 180], [-3130, -30], [-3250, -290], [-3290, -560], [-3280, -800],
  st("dunmark", -3195, -1130, 0.42, -0.9), [-3030, -1410], [-2890, -1530], [-2700, -1630], [-2470, -1730], [-2220, -1845], [-1960, -1963], [-1690, -2090], [-1420, -2215], [-1150, -2335], [-900, -2455], [-660, -2590], [-420, -2715], [-180, -2830], [30, -2950], [200, -3060],
  st("vantry", 478, -3128, 1, 0), [830, -3110], [1050, -3050], [1270, -2985], [1480, -2900], [1680, -2760], [1840, -2580], [1990, -2370], [2170, -2200], [2390, -2070], [2630, -1950], [2860, -1805], [3050, -1640], [3180, -1450], [3245, -1260], [3275, -1080], [3330, -930], [3430, -830],
  st("solenne", 3715, -795, 1, 0.03), [4010, -735], [4075, -600], [4060, -430], [3975, -250], [3870, -80], [3790, 100], [3790, 290], [3850, 500], [3930, 740], [3990, 1000], [3985, 1260], [3900, 1500], [3740, 1720], [3500, 1925], [3265, 2115], [3085, 2335], [2970, 2560], [2860, 2760],
  st("merrow", 2595, 2925, -0.98, 0.2), [2260, 2935], [2030, 2840], [1780, 2740], [1500, 2660], [1220, 2615], [930, 2590], [660, 2550], [390, 2460], [130, 2330], [-110, 2200], [-320, 2050], [-500, 1880], [-650, 1705]
];
/* The branch shares the loop's own stakes to begin with, so the two lie on one another until the points. */
const SPUR = [[-740, 1690], [-770, 1800], [-840, 1920], [-930, 2050], [-1030, 2200], [-1150, 2370], [-1290, 2540], [-1440, 2690], [-1600, 2830], [-1770, 2975], [-1930, 3110], [-2060, 3230], [-2150, 3330], [-2190, 3395]];

/** Every sample of the line: x, z, y, how it is carried (0 ground, 1 bridge, 2 tunnel). `closed` for the loop. */
export const loop = { name: "loop", closed: true, n: 0, len: 0, x: null, z: null, y: null, g: null, k: null }, spur = { name: "spur", closed: false, n: 0, len: 0, x: null, z: null, y: null, g: null, k: null };
export const lines = [loop, spur];
/** { id, line, s, x, y, z, hx, hz, side }: s metres along; h the way the line is counted; side +1 when the town is on its right. */
export const stations = [];
/** Runs of bridge and tunnel: { line, kind, a, b } in samples. */
export const works = [];
/** Where the branch leaves off and where it takes up again: metres along the spur. */
export const BREAK = { from: 0, to: 0 };

/** A uniform cubic B-spline: it does not touch its stakes, and that is what makes it a railway and not a road. */
function bend(P, closed) {
  const o = [], n = P.length, q = (i) => (closed ? P[(i + n) % n] : P[clamp(i, 0, n - 1)]);
  for (let i = 0; i < (closed ? n : n + 1); i++) { const a = q(i - 1), b = q(i), c = q(i + 1), d = q(i + 2); for (let k = 0; k < 24; k++) { const t = k / 24, t2 = t * t, t3 = t2 * t, A = (1 - 3 * t + 3 * t2 - t3) / 6, B = (4 - 6 * t2 + 3 * t3) / 6, C = (1 + 3 * t + 3 * t2 - 3 * t3) / 6, D = t3 / 6; o.push([a[0] * A + b[0] * B + c[0] * C + d[0] * D, a[1] * A + b[1] * B + c[1] * C + d[1] * D]); } }
  if (closed) o.push(o[0].slice()); return o;
}
/** The same, cut into equal steps. */
function pace(L, p) {
  let len = 0; for (let i = 1; i < p.length; i++) len += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  const n = Math.round(len / STEP), ds = len / n, m = L.closed ? n : n + 1; L.n = m; L.len = len; L.ds = ds; for (const k of ["x", "z", "y", "g"]) L[k] = new Float64Array(m); L.k = new Uint8Array(m);
  let i = 1, at = 0, l = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]);
  for (let k = 0; k < m; k++) { const s = Math.min(k * ds, len - 1e-6); while (at + l < s && i < p.length - 1) { at += l; i++; l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); } const t = l ? (s - at) / l : 0; L.x[k] = lerp(p[i - 1][0], p[i][0], t); L.z[k] = lerp(p[i - 1][1], p[i][1], t); }
}

const FILL = 6.5, DIG = 10, LEG = 6, RISE = GRADE * STEP * LEG; // a bank higher than FILL is a bridge, a cutting deeper than DIG a tunnel
/** What it costs to lay a yard of track d above the land. Going over is a little dear, going under dearer, and both by the yard. */
const price = (d, wet) => (d > 0 ? (d < FILL && !wet ? d * 0.07 : 0.75 + Math.max(0, d - FILL) * 0.05) : d > -DIG ? -d * 0.075 : 1.25 - d * 0.004) + (wet && d < 5 ? 30 : 0);
/** The height of the rail along a line, from the land under it: the cheapest way through, a rise, a fall or a level at a time,
 *  each change of slope paid for. pins: [sample, height, half-width in samples], which it must meet. */
function grade(L, land, pins) {
  const n = L.n, y = L.y, g = L.g, w = L.closed ? (i) => (i % n + n) % n : (i) => clamp(i, 0, n - 1), fix = new Float64Array(n).fill(-1), from = L.closed ? pins[0][0] : 0;
  for (let i = 0; i < n; i++) g[i] = i & 1 ? 0 : land(L.x[i], L.z[i]); for (let i = 1; i < n; i += 2) g[i] = (g[i - 1] + g[w(i + 1)]) / 2; if (!L.closed) g[n - 1] = land(L.x[n - 1], L.z[n - 1]);
  for (const [at, h, half] of pins) for (let k = -half; k <= half; k++) if (L.closed || at + k >= 0 && at + k < n) fix[w(at + k)] = h;
  const m = Math.ceil((L.closed ? n : n - 1) / LEG) + 1, H = 64, base = fix[from] - Math.round(fix[from] / RISE - 1) * RISE, INF = 1e9; let cost = new Float64Array(H * 3).fill(INF), next = new Float64Array(H * 3); const back = new Int8Array(m * H * 3);
  cost[Math.round((fix[from] - base) / RISE) * 3 + 1] = 0;
  for (let q = 1; q < m; q++) {
    next.fill(INF);
    for (let h = 0; h < H; h++) { const Y = base + h * RISE; let c = 0; for (let k = 0; k < LEG; k++) { const i = w(from + Math.min(q * LEG - k, (L.closed ? n : n - 1))); c += price(Y - g[i], g[i] < 1); if (fix[i] >= 0) c += Math.max(0, Math.abs(Y - fix[i]) - RISE * 0.55) * 8; }
      for (let v = 0; v < 3; v++) { const p = h - (v - 1); if (p < 0 || p >= H) continue; for (let u = 0; u < 3; u++) { const t = cost[p * 3 + u] + c + Math.abs(u - v) * 0.9; if (t < next[h * 3 + v]) { next[h * 3 + v] = t; back[(q * H + h) * 3 + v] = u; } } } }
    [cost, next] = [next, cost];
  }
  const Y = new Float64Array(m); { const e = L.closed ? fix[from] : fix[n - 1]; let h = Math.round((e - base) / RISE), v = 0, b = INF; for (let u = 0; u < 3; u++) if (cost[h * 3 + u] < b) { b = cost[h * 3 + u]; v = u; } for (let q = m - 1; q >= 0; q--) { Y[q] = base + h * RISE; const u = back[(q * H + h) * 3 + v]; h -= v - 1; v = u; } }
  for (let i = 0; i < n; i++) { const f = i / LEG, q = Math.min(m - 2, Math.floor(f)); y[w(from + i)] = lerp(Y[q], Y[q + 1], f - q); }
  // eased, so that nobody's tea goes over; and what must be met is met
  const t = new Float64Array(n), slide = (R) => { let s = 0; for (let k = -R; k <= R; k++) s += y[w(k)]; for (let i = 0; i < n; i++) { t[i] = s / (2 * R + 1); s += y[w(i + R + 1)] - y[w(i - R)]; } y.set(t); };
  for (let r = 0; r < 4; r++) { slide(r < 2 ? 8 : 5); for (const [at, h, half] of pins.slice().sort((a, b) => a[2] - b[2])) { const E = half > 3 ? 40 : 22, d0 = h - y[w(at - half)], d1 = h - y[w(at + half)]; for (let k = -half - E; k <= half + E; k++) { if (!L.closed && (at + k < 0 || at + k >= n)) continue; const i = w(at + k), e = Math.max(0, Math.abs(k) - half) / E; y[i] = e ? y[i] + (k < 0 ? d0 : d1) * (1 - smooth(0, 1, e)) : h; } } }
}
function carry(L, dry, dark) {
  const n = L.n, k = L.k, w = L.closed ? (i) => (i % n + n) % n : (i) => clamp(i, 0, n - 1), end = L.closed ? n : n - 1;
  for (let i = 0; i < n; i++) { const d = L.y[i] - L.g[i]; k[i] = dry(L, i) ? 0 : d > FILL || L.g[i] < 1 ? 1 : d < -DIG ? 2 : 0; }
  if (dark) for (const i of dark) for (let q = -3; q <= 3; q++) k[w(i + q)] = 2;
  /** Runs of a kind, from somewhere that is not one. */
  const runs = (kind) => { const o = []; let s = 0; if (L.closed) while (k[s] === kind && s < n) s++; let a = -1; for (let q = 0; q <= end; q++) { const on = q < end && k[w(s + q)] === kind; if (on && a < 0) a = q; if (!on && a >= 0) { o.push([s + a, s + q - 1]); a = -1; } } return o; };
  const near = (kind, gap) => { const r = runs(kind); for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; if (i === r.length - 1 && !L.closed) break; const hole = i === r.length - 1 ? b[0] + n - a[1] - 1 : b[0] - a[1] - 1; if (hole < gap) for (let q = 1; q <= hole; q++) if (!dry(L, w(a[1] + q)) && (kind === 1 || L.g[w(a[1] + q)] - L.y[w(a[1] + q)] > 7)) k[w(a[1] + q)] = kind; } };
  near(1, 7); near(2, 9);
  for (const [a, b] of runs(2)) if (b - a < 8) for (let q = a; q <= b; q++) k[w(q)] = 0; // a cutting will do
  for (const [a, b] of runs(1)) { if (b - a < 2 && L.g[w(a)] > 1) { for (let q = a; q <= b; q++) k[w(q)] = 0; continue; } for (const q of [a - 1, b + 1]) if (!k[w(q)]) k[w(q)] = 1; }
  for (const kind of [1, 2]) for (const [a, b] of runs(kind)) works.push({ line: L, kind, a, b });
}

const BIN = 64, REACH = 40, bins = new Map();
function index(L) {
  const m = L.closed ? L.n : L.n - 1;
  for (let i = 0; i < m; i++) { const j = (i + 1) % L.n, x0 = Math.min(L.x[i], L.x[j]) - REACH, x1 = Math.max(L.x[i], L.x[j]) + REACH, z0 = Math.min(L.z[i], L.z[j]) - REACH, z1 = Math.max(L.z[i], L.z[j]) + REACH; for (let u = Math.floor(x0 / BIN); u <= Math.floor(x1 / BIN); u++) for (let v = Math.floor(z0 / BIN); v <= Math.floor(z1 / BIN); v++) { const k = u * 4096 + v; let b = bins.get(k); if (!b) bins.set(k, (b = [])); b.push(L, i); } }
}
const hit = { L: null, d: 1e9, i: 0, j: 0, t: 0, y: 0, kind: 0 };
/** The nearest piece of track to a point, within REACH or so: the same object each time, so read it at once. */
export function nearest(x, z) {
  hit.L = null; hit.d = 1e9; const b = bins.get(Math.floor(x / BIN) * 4096 + Math.floor(z / BIN)); if (!b) return hit;
  let bd = 1e18; for (let q = 0; q < b.length; q += 2) { const L = b[q], i = b[q + 1], j = i + 1 === L.n ? 0 : i + 1, ax = L.x[i], az = L.z[i], ex = L.x[j] - ax, ez = L.z[j] - az, t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez), 0, 1), dx = x - ax - ex * t, dz = z - az - ez * t, d = dx * dx + dz * dz; if (d < bd) { bd = d; hit.L = L; hit.i = i; hit.t = t; hit.j = j; } }
  hit.d = Math.sqrt(bd); const L = hit.L; hit.y = lerp(L.y[hit.i], L.y[hit.j], hit.t); hit.kind = L.k[hit.i] === L.k[hit.j] ? L.k[hit.i] : 0; return hit;
}
/** How the ground gives way to the line: h, or what h becomes at (x, z). Bridges and tunnels leave the land alone. */
export function railShape(x, z, h) {
  const q = nearest(x, z); if (q.d > REACH || q.kind === 2) return h; if (q.kind === 1) return q.d < BED + 1 ? Math.min(h, q.y - 2.2) : h;
  const L = q.L, e = q.d - BED - lerp(L.wide[q.i], L.wide[q.j], q.t), y = q.y - 0.3; if (e <= 0) return y;
  if (L.cross[q.i]) for (const c of crossings) { const r = Math.hypot(c.x - x, c.z - z); if (r < 40) { const s = lerp(0.36, 1.2, smooth(29, 40, r)); h = clamp(h, y - e * s, y + 0.12 + e * s); } } // a road is let down to it gently
  const rough = 1 + 0.35 * noise(x / 13, z / 13, 97), up = lerp(1.3, 0.42, Math.min(1, L.wide[q.i] / 9)); // and behind a station it is a slope to walk up
  return clamp(h, y - e / 1.45 * rough, y + 0.12 + e * up * rough);
}
/** And how a tunnel goes under it: for height(), not for surface(), because rail.js lays the hill back over the top. */
export function railHollow(x, z, h) { const q = nearest(x, z); if (q.d > BORE + 3 || q.kind !== 2) return h; const y = q.y - 0.3; return q.d <= BORE + 0.6 ? y : lerp(y, h, smooth(BORE + 0.6, BORE + 2.6, q.d)); }
/** Metres to the nearest rail, 1e9 when it is nowhere near: no trees on the track. Told a height, it knows the hillside over
 *  a tunnel from the floor of it, and that nothing up there need look like a railway. */
export function railDist(x, z, h) { const q = nearest(x, z); if (h !== undefined && q.kind === 1 && h < q.y - 3) return Math.max(q.d, 5); if (h !== undefined && q.kind === 2) return h > q.y + 3 ? Math.max(q.d, 5) : q.d < BORE + 1 ? Math.min(q.d, 1) : q.d; const w = q.L ? q.L.wide[q.i] : 0; return w > 1 && q.d > 5 ? Math.max(5, q.d - w * 1.2) : q.d; } // a station wants more room than a track

const atLine = (L, x, z) => { let b = 0, bd = 1e18; for (let i = 0; i < L.n; i++) { const d = (L.x[i] - x) ** 2 + (L.z[i] - z) ** 2; if (d < bd) { bd = d; b = i; } } return b; };
/* Where a road crosses on the level, with gates: the line is brought to the road and not the other way about. */
const OVER = [[3555, -800]]; // and where the road goes over the top
const CROSS = [[-921, 1379], [-907, 1395], [-1503, 843], [-3175, -1173], [1991, -2382], [3837, 1580], [2955, 2586], [2748, 2892], [2470, 2951], [1766, 2740], [-1362, 2607]];
/** { line, i, x, z, y }: sample i of the line. */
export const crossings = [];
export function planRail(land, places) {
  if (loop.n) return; const P = Object.fromEntries(places.map((p) => [p.id, p]));
  const stakes = []; for (const w of WAY) if (w.mid) stakes.push(...w); else stakes.push(w); pace(loop, bend(stakes, true));
  { // the branch: out along the loop's inner... first track, then away from it
    const c = WAY[0], p = bend([c[4], c[3], c[2], c[1], c[0], ...SPUR], false), o = []; for (let i = 1; i < p.length; i++) { const hx = p[i][0] - p[i - 1][0], hz = p[i][1] - p[i - 1][1], l = Math.hypot(hx, hz) || 1; o.push([p[i][0] - hz / l * TRACKS, p[i][1] + hx / l * TRACKS]); } pace(spur, o); }
  const pins = [], spins = [];
  for (const w of WAY) if (w.mid) { const i = atLine(loop, ...w.mid), j = (i + 1) % loop.n, hx = loop.x[j] - loop.x[i], hz = loop.z[j] - loop.z[i], l = Math.hypot(hx, hz), p = P[w.id], h = Math.max(3.4, land(loop.x[i], loop.z[i])); stations.push({ id: w.id, name: p.name, line: loop, i, s: i * loop.ds, x: loop.x[i], z: loop.z[i], y: h, hx: hx / l, hz: hz / l, side: hx * (p.z - loop.z[i]) - hz * (p.x - loop.x[i]) > 0 ? 1 : -1 }); pins.push([i, h, 9]); }
  for (const [x, z] of CROSS) { let L = loop, i = atLine(loop, x, z); const j = atLine(spur, x, z); if (Math.hypot(spur.x[j] - x, spur.z[j] - z) < Math.hypot(loop.x[i] - x, loop.z[i] - z) - 1) { L = spur; i = j; } crossings.push({ line: L, i, x, z, y: 0 }); if (L === spur || !pins.some((p) => p[2] > 3 && Math.abs(p[0] - i) < 26)) (L === loop ? pins : spins).push([i, Math.max(2.6, land(x, z)), 1]); }
  const over = OVER.map(([x, z]) => { const i = atLine(loop, x, z); pins.push([i, Math.max(3, land(x, z) - 10.5), 1]); return i; });
  grade(loop, land, pins);
  // the branch starts at whatever height the loop has there
  { let m = 0; while (m < spur.n - 1) { const i = atLine(loop, spur.x[m], spur.z[m]); if (Math.hypot(loop.x[i] - spur.x[m], loop.z[i] - spur.z[m]) > 9.5) break; spins.push([m, loop.y[i], 0]); m++; } spur.split = m; const e = spur.n - 1; spins.push([e, Math.max(3.2, land(spur.x[e], spur.z[e])), 5]); }
  grade(spur, land, spins);
  for (const L of lines) { L.wide = new Float32Array(L.n); L.cross = new Uint8Array(L.n); }
  for (const c of crossings) { c.y = c.line.y[c.i]; for (let k = -4; k <= 4; k++) c.line.cross[(c.i + k + c.line.n) % c.line.n] = 1; }
  for (const q of stations) { q.y = loop.y[q.i]; for (let k = -9; k <= 9; k++) loop.wide[(q.i + k + loop.n) % loop.n] = 13 * smooth(9, 5.5, Math.abs(k)); } { const e = spur.n - 1; for (let k = 0; k < 9; k++) spur.wide[e - k] = 9 * smooth(9, 6, k); }
  const quiet = (L, i) => pins.some((p) => L === loop && Math.min(Math.abs(p[0] - i), L.n - Math.abs(p[0] - i)) <= p[2] + 1) || spins.some((p) => L === spur && Math.abs(p[0] - i) <= p[2] + 1);
  carry(loop, quiet, over); carry(spur, quiet);
  { const w = works.filter((q) => q.line === spur && q.kind === 1).pop(); if (w) { let m = w.a + 8, best = -1; for (let i = w.a + 8; i < w.b - 4; i++) { let q = 0; for (let k = -4; k <= 4; k++) q += (spur.g[i + k] < 1 ? 20 : 0) + Math.min(14, spur.y[i + k] - spur.g[i + k]); if (q > best) { best = q; m = i; } } BREAK.from = (m - 4) * spur.ds; BREAK.to = (m + 5) * spur.ds; } } index(loop); index(spur);
}
/** Where a point s metres along a line is: { x, y, z, hx, hz, slope, kind }, written into o. */
export function along(L, s, o) {
  o = o || {}; const f = L.closed ? ((s / L.ds) % L.n + L.n) % L.n : clamp(s / L.ds, 0, L.n - 1.001), i = Math.floor(f), t = f - i, w = L.closed ? (q) => (q + L.n) % L.n : (q) => clamp(q, 0, L.n - 1), a = w(i - 1), b = w(i), c = w(i + 1), d = w(i + 2), C = (v) => 0.5 * (2 * v[b] + (v[c] - v[a]) * t + (2 * v[a] - 5 * v[b] + 4 * v[c] - v[d]) * t * t + (3 * v[b] - v[a] - 3 * v[c] + v[d]) * t * t * t), D = (v) => lerp(v[c] - v[a], v[d] - v[b], t);
  o.x = C(L.x); o.z = C(L.z); o.y = C(L.y); const hx = D(L.x), hz = D(L.z), l = Math.hypot(hx, hz) || 1; o.hx = hx / l; o.hz = hz / l; o.slope = D(L.y) / l; o.kind = L.k[b]; return o;
}
