/* streams.js — where the hill streams run, and nothing else: pure, so the ground (geo.js, in the worker too), the water
 * drawn on it (water.js) and a friend's phone all have the same brook in the same bed.
 *
 * Hooked into geo.js the way railroute.js is, and its lines are found by the square they cross, which is geo.js's own
 * lineIndex with the height of the water carried along it. New here: rain is let fall on the whole continent once. Every
 * square of the coarse map is asked which neighbour it drains to, starting from the sea and climbing (a priority flood), so
 * a way down exists before a stream is drawn on it, and no stream can end in a hollow. The water's own height along a line
 * may only go down. Between its falls it is cut into short level pools with a step between each, as brooks are.
 *
 * Where the ground drops steeply the drop is gathered into one place: the stream keeps its level to the lip, and the
 * hill below is cut back to the foot, so there is a cliff to fall from. The ground gives way to the water (streamShape), and
 * where a slope would leave it hanging the ground is banked up instead; tools/water-check.mjs proves both. */
import { clamp, lerp, smooth, noise, hash2, mulberry } from "../util.js";

/** { id, n, x, z, y (the water), w (half its width), d (depth in the middle), s (metres from the spring), len, realm, into } */
export const streams = [];
/** { id, stream, i (the lip's point), x, z, a (which way it goes), fx, fz (the foot), top, bot, drop, w, kind, tier, realm, name?, line? } */
export const falls = [];

/* One great fall to a realm, and one to spare. */
export const GREAT = {
  hearth: [["Widow's Kettle", "She set it to boil the morning he sailed. The steam is so he can find the house."], ["The Miller's Excuse", "Every sack that was ever short went over here, according to him."]],
  tide: [["The Pilot's Ladder", "Eels climb it in spring. On the last night of the run the harbour master takes his hat off to them."], ["Cold Baptism", "Two sisters were named under it, and neither will say which name was whose."]],
  gale: [["The Kite Let Go", "On a windy day it never reaches the bottom. The bottom has written to complain."], ["Grandfather's Beard", "It froze solid once. They shaved him, for luck, and it has been warm since."]],
  stone: [["The Sergeant", "It has been shouting at the same rock for nine thousand years. The rock is thinking about it."], ["Nail Water", "There is a sword behind it, put there wet, to see which gives in first."]],
  lumen: [["The Bride of Solenne", "She was promised to the sun. He is punctual, and every morning she wears all the colours."], ["Saint's Laundry", "It comes out whiter than it went in. So do the pilgrims, with cold."]],
  dusk: [["The Whispering Aunt", "She tells you one true thing if you put your head in. Nobody has heard it over the noise."], ["The Drowned Stair", "Forty steps go up behind it, and someone has swept them."]],
  scar: [["The Wound's Weeping", "It is only water. They tested it, and then they moved away."], ["What Is Owed", "It falls upwards, a little, when nobody is looking."]]
};

const BIN = 64, REACH = 46, bins = new Map(), hitA = { st: null, i: 0, t: 0, d: 0, u: 1e9 }, hitB = { st: null, i: 0, t: 0, d: 0, u: 1e9 };
let G = 80, N = 0, HALF = 6000;

/* ---------------- the plan ---------------- */
/** `o` is what geo.js already knows: { coarse, N, G, riverDist, roadDist, railDist, realmAt }. Without it the land is asked. */
export function planStreams(land, places, o) {
  o = o || {}; streams.length = falls.length = 0; bins.clear(); const no = () => 1e9, road = o.roadDist || no, rail = o.railDist || no, river = o.riverDist || no, realmOf = o.realmAt || (() => "hearth");
  G = o.G || 120; N = o.N || Math.floor(HALF * 2 / G) + 1; let H = o.coarse; if (!H) { H = new Float32Array(N * N); for (let k = 0; k < N * N; k++) H[k] = land((k % N) * G - HALF, ((k / N) | 0) * G - HALF); }
  const X = (k) => (k % N) * G - HALF, Z = (k) => ((k / N) | 0) * G - HALF, shut = new Uint8Array(N * N), to = new Int32Array(N * N).fill(-1), state = new Uint8Array(N * N);
  // not through a town, nor under the Tree, nor near the railway
  for (const p of places) { const r = p.t === "tree" ? 520 : (p.form ? p.r * 1.85 : p.r * 1.7 + 20) + 20, i0 = Math.max(0, Math.ceil((p.x - r + HALF) / G)), i1 = Math.min(N - 1, Math.floor((p.x + r + HALF) / G)), j0 = Math.max(0, Math.ceil((p.z - r + HALF) / G)), j1 = Math.min(N - 1, Math.floor((p.z + r + HALF) / G)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (Math.hypot(i * G - HALF - p.x, j * G - HALF - p.z) < r) shut[j * N + i] = 1; }
  for (let k = 0; k < N * N; k++) if (H[k] > 0 && rail(X(k), Z(k)) < 95) shut[k] = 1;
  // the rain: from the water up, always the lowest square next (a queue of half-metre shelves)
  const shelf = Array.from({ length: 1100 }, () => []), at = (h) => clamp(((h + 30) * 2) | 0, 0, 1099); for (let k = 0; k < N * N; k++) if (!shut[k] && (H[k] < 0.4 || river(X(k), Z(k)) < 46)) { state[k] = 1; shelf[0].push(k); }
  for (let q = 0; q < shelf.length; q++) for (let m = 0; m < shelf[q].length; m++) { const k = shelf[q][m], i = k % N, j = (k / N) | 0; for (let e = 0; e < 8; e++) { const u = i + DI[e], v = j + DJ[e]; if (u < 0 || v < 0 || u >= N || v >= N) continue; const n = v * N + u; if (state[n] || shut[n]) continue; state[n] = 2; to[n] = k; shelf[Math.max(q, at(H[n] + (e > 3 ? 1.5 : 0)))].push(n); } }
  // springs: high enough to have somewhere to go, chosen for the steepest way down first, then spread out
  const cand = []; for (let k = 0; k < N * N; k++) { if (state[k] !== 2 || H[k] < 16 || H[k] > 260) continue; let c = k, n = 0, up = 0, steep = 0, lo = H[k]; while (state[c] === 2 && n < 40) { const d = to[c]; steep = Math.max(steep, H[c] - H[d]); lo = Math.min(lo, H[c]); up = Math.max(up, H[d] - lo); c = d; n++; } if (n < 4 || n > 26 || up > 7) continue; cand.push({ k, n, steep, up, r: hash2(k % N, (k / N) | 0, 611), realm: realmOf(X(k), Z(k)) }); }
  const used = new Int32Array(N * N).fill(-1), count = {}, got = {}, starts = [];
  const take = (c, cap) => {
    if ((count[c.realm] || 0) >= cap || streams.length >= 52 || crowded(starts, c.k)) return false; let k = c.k, join = -1; const cells = [k];
    while (state[k] === 2) { k = to[k]; cells.push(k); if (used[k] >= 0) { join = used[k]; break; } } if (cells.length < 4) return false;
    for (let i = 0; i < cells.length - (join >= 0 ? 3 : 0); i++) { const q = cells[i]; if (state[q] === 1) break; for (let e = 0; e < 8; e++) { const v = q + DI[e] + DJ[e] * N; if (used[v] >= 0 && used[v] !== join) return false; } }
    const st = lay(cells.map((q) => [X(q), Z(q)]), join, c, land, river, rail, road, realmOf); if (!st) return false; streams.push(st); count[c.realm] = (count[c.realm] || 0) + 1; starts.push(c.k); for (const q of cells) if (used[q] < 0 && state[q] === 2) used[q] = st.id; index(st); return true;
  };
  cand.sort((a, b) => b.steep - a.steep || a.k - b.k); for (const c of cand) if ((got[c.realm] || 0) < 3 && c.steep > 9 && take(c, 3)) got[c.realm] = (got[c.realm] || 0) + 1;
  cand.sort((a, b) => a.r - b.r); for (const c of cand) take(c, 8);
  // names for the best of them
  const by = {}; for (const f of falls) if (f.head) (by[f.realm] || (by[f.realm] = [])).push(f); for (const r in by) { by[r].sort((a, b) => b.whole - a.whole); by[r].slice(0, 2).forEach((f, i) => { if (f.whole > (i ? 24 : 9) && GREAT[r]) { f.name = GREAT[r][i][0]; f.line = GREAT[r][i][1]; } }); }
}
const crowded = (l, k) => { const i = k % N, j = (k / N) | 0; for (let n = 0; n < l.length; n++) { const a = l[n] % N - i, b = ((l[n] / N) | 0) - j; if (a * a + b * b < 36) return true; } return false; };
const DI = [1, -1, 0, 0, 1, 1, -1, -1], DJ = [0, 0, 1, -1, 1, -1, 1, -1], CUT = 4;

/** A string of squares into a stream: bent, let slide into the hollows, given a level, falls, pools and a width. */
function lay(cells, join, c, land, river, rail, road, realmOf) {
  const R = mulberry(Math.floor(c.r * 1e9)), id = streams.length, J = join >= 0 ? streams[join] : null; let P = cells;
  if (P.length > 3) P = P.filter((p, i) => i === 0 || i >= P.length - 2 || i % 2 === 0);
  P = spline(P, 32); for (let i = 0; i < P.length - (J ? 4 : 0); i++) { near(P[i][0], P[i][1]); if (hitA.st && hitA.u < 34) return null; }
  for (let i = 1; i < P.length - 1; i++) { const p = P[i]; p[0] += noise(p[0] / 70, p[1] / 70, 301) * 17; p[1] += noise(p[0] / 70, p[1] / 70, 302) * 17; }
  // let every point slide sideways into the lowest ground within a few steps
  const hs = [land(P[0][0], P[0][1])]; for (let i = 1; i < P.length - 1; i++) { const a = P[i - 1], b = P[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l, L = land(P[i][0] + nx * 11, P[i][1] + nz * 11), Q = land(P[i][0] - nx * 11, P[i][1] - nz * 11), g = clamp((Q - L) / 3, -1, 1) * 11; P[i][0] += nx * g * 0.8; P[i][1] += nz * g * 0.8; }
  // and end where there is water to end in
  let end = -1; for (let i = J ? P.length : Math.max(3, P.length - 9); i < P.length; i++) { hs[i] = land(P[i][0], P[i][1]); if (!J && hs[i] < 0.1) { end = i; break; } } if (!J) { if (end < 0) { const p = P[P.length - 1].slice(); let h = hs[P.length - 1]; for (let n = 0; n < 9 && h > 0; n++) { let b = null, bh = h + 0.6; for (let e = 0; e < 8; e++) { const a = e * 0.785, u = p[0] + Math.cos(a) * 13, v = p[1] + Math.sin(a) * 13, g = river(u, v) < -1 ? -1 : river(u, v) > 60 ? land(u, v) : land(u, v) + river(u, v) * 0.08; if (g < bh) { bh = g; b = [u, v]; } } if (!b) return null; p[0] = b[0]; p[1] = b[1]; h = land(b[0], b[1]); P.push(b); hs.push(h); } if (h > 0) return null; } else { P.length = end + 1; hs.length = end + 1; } }
  if (P.length < 8) return null;
  const smoothed = P.map((p, i) => (i && i < P.length - 1 ? [(P[i - 1][0] + p[0] * 2 + P[i + 1][0]) / 4, (P[i - 1][1] + p[1] * 2 + P[i + 1][1]) / 4] : p)); if (J) smoothed[P.length - 1] = snap(J, P[P.length - 1]);
  let F = spline(smoothed, CUT); if (J) { // stop where it meets the other
    let e = -1; for (let i = 0; i < F.length && e < 0; i++) { near(F[i][0], F[i][1]); if (hitA.st === J && hitA.d < Math.max(1.5, half(J, hitA) * 0.6)) e = i; else if (hitA.st && hitA.st !== J && hitA.u < 16) return null; } if (e < 14) return null; F.length = e + 1; }
  const n0 = F.length; if (n0 < 24) return null; for (const p of F) if (rail(p[0], p[1]) < 34) return null;
  for (let i = 0; i < n0; i += 3) { near(F[i][0], F[i][1]); if (hitA.st && hitA.st !== J && hitA.u < 30) return null; }
  // the lie of the land along it, asked every sixteen metres and closer where it is steep
  const E = new Float64Array(n0), ask = (i) => (E[i] = land(F[i][0], F[i][1])), between = (a, b) => { if (b - a < 2) return; const m = (a + b) >> 1; if (Math.abs(E[a] - E[b]) > 2.4) { ask(m); between(a, m); between(m, b); } else for (let q = a + 1; q < b; q++) E[q] = lerp(E[a], E[b], (q - a) / (b - a)); }; ask(0); for (let i = 0; i < n0 - 1; i += 4) { const j = Math.min(n0 - 1, i + 4); ask(j); between(i, j); }
  let base = 0; if (J) { near(F[n0 - 1][0], F[n0 - 1][1]); base = level(J, hitA); } const Y = new Float64Array(n0); Y[0] = E[0] - 0.55; for (let i = 1; i < n0; i++) Y[i] = Math.min(Y[i - 1], E[i] - 0.45); for (let i = 0; i < n0; i++) { if (Y[i] < base - 1.2 && !(J == null && i > n0 - 8)) { if (J) return null; } Y[i] = Math.max(Y[i], base); }
  for (let i = 0; i < n0; i++) if (E[i] - Y[i] > 13) return null;
  // where the ground drops hard, a fall: take the best stretches, and gather each into its lip
  const lips = [], taken = new Uint8Array(n0); for (let f = 0; f < 12; f++) { let best = 0, a = -1, b = -1; for (let i = 11; i < n0 - 5; i++) if (!taken[i] && Y[i] - Y[i + 1] > 0.8) for (let l = 2; l <= 18; l += 2) { const j = i + l; if (j >= n0 - 2) break; const v = Y[i] - Y[j] - l * CUT * 0.34; if (v > best && Y[i] - Y[j] > 2.8) { let ok = true; for (let q = Math.max(0, i - 3); q <= Math.min(n0 - 1, j + 3); q++) if (taken[q]) { ok = false; break; } if (ok) { best = v; a = i; b = j; } } } if (a < 0) break; for (let q = a; q <= b; q++) taken[q] = 1; const drop = Y[a] - Y[b], k = drop > 20 && b - a > 8 && R() < 0.5 ? (drop > 34 && b - a > 12 ? 3 : 2) : 1; lips.push({ a, b, drop, tiers: k, kind: k > 1 ? "tiers" : R() < 0.45 ? "curtain" : "veil" }); }
  // pools between: level, then a step
  for (let i = 0; i < n0;) { if (taken[i]) { i++; continue; } let j = i; const step = 0.35 + R() * 0.85, long = 3 + Math.floor(R() * 4); while (j + 1 < n0 && !taken[j + 1] && j - i < long && Y[i] - Y[j + 1] < step) j++; const y = Y[j]; for (let q = i; q <= j; q++) Y[q] = y; i = j + 1; }
  for (const L of lips) { const y0 = Y[L.a], y1 = Y[L.b]; for (let q = L.a + 1; q <= L.b; q++) { const t = Math.min(L.tiers, 1 + Math.floor((q - L.a - 1) / 4)); Y[q] = lerp(y0, y1, L.tiers === 1 ? 1 : t === L.tiers ? 1 : t === 1 ? (L.tiers === 2 ? 0.55 : 0.4) : 0.68); } }
  for (let i = 1; i < n0; i++) Y[i] = Math.min(Y[i], Y[i - 1]);
  // put it down, with a second point close after every step so the step is a step
  const x = [], z = [], y = [], w = [], d = [], fall = []; for (let i = 0; i < n0; i++) { const t = i * CUT, wide = (1.25 + Math.min(1.7, t / 420) + (J ? 0 : 0.2)) * (0.86 + 0.28 * hash2(id, i >> 2, 5)), pool = i && Y[i - 1] - Y[i] > 0.12, L = lips.find((q) => i > q.a - 5 && i <= q.b); let ww = wide, dd = 0.32 + 0.1 * wide + (pool || i > 1 && Y[i - 2] - Y[i - 1] > 0.12 ? 0.3 : 0);
    if (L) { const big = L.kind === "curtain" ? 2.6 + Math.min(L.drop, 40) * 0.06 : L.kind === "tiers" ? 1.9 : 1.15; if (i <= L.a) ww = lerp(ww, Math.max(ww, ww * big * 0.8), smooth(L.a - 5, L.a, i)); }
    for (const q of lips) { const k = i - q.a; if (k > 0 && k <= Math.min(9, q.b - q.a + 3)) { const pw = clamp(3 + q.drop * 0.16, 3.4, 9.5) * (q.kind === "curtain" ? 1.25 : 1), e = Math.sin(clamp((k + (q.tiers > 1 ? 1 : 0)) / 6.5, 0, 1) * Math.PI); ww = Math.max(ww, lerp(wide, pw, Math.pow(e, 0.6))); dd = Math.max(dd, 0.6 + e * 0.35); } }
    if (i === 0) { ww = 1.7; dd = 0.5; }
    if (i) { const s = Y[i - 1] - Y[i]; if (s > 0.12) { const p = F[i - 1], q = F[i], k = Math.min(0.75, 1.1 / CUT); x.push(lerp(p[0], q[0], k)); z.push(lerp(p[1], q[1], k)); y.push(Y[i]); w.push(lerp(w[w.length - 1], ww, s > 2.5 ? 0.7 : 0.4)); d.push(dd); if (s > 2.2) fall.push(x.length - 2); } }
    x.push(F[i][0]); z.push(F[i][1]); y.push(Y[i]); w.push(ww); d.push(dd); }
  const n = x.length, s = new Float32Array(n); for (let i = 1; i < n; i++) s[i] = s[i - 1] + Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]);
  const st = { id, n, x: Float32Array.from(x), z: Float32Array.from(z), y: Float32Array.from(y), w: Float32Array.from(w), d: Float32Array.from(d), s, len: s[n - 1], realm: c.realm, into: join, seed: Math.floor(c.r * 1e9), cx: 0, cz: 0, r: 0 };
  let ax = 1e9, bx = -1e9, az = 1e9, bz = -1e9; for (let i = 0; i < n; i++) { ax = Math.min(ax, x[i]); bx = Math.max(bx, x[i]); az = Math.min(az, z[i]); bz = Math.max(bz, z[i]); } st.cx = (ax + bx) / 2; st.cz = (az + bz) / 2; st.r = Math.hypot(bx - ax, bz - az) / 2 + 12;
  let last = null; for (const i of fall) { const L = lips.find((q) => y[i] <= Y[q.a] + 0.01 && y[i + 1] >= Y[q.b] - 0.01) || { kind: "veil", drop: y[i] - y[i + 1], tiers: 1 }, k = Math.min(n - 1, i + 4), a = Math.atan2(z[k] - z[Math.max(0, i - 1)], x[k] - x[Math.max(0, i - 1)]), f = { id: id + "_" + i, stream: id, i, x: x[i], z: z[i], a, fx: x[i + 1], fz: z[i + 1], top: y[i], bot: y[i + 1], drop: y[i] - y[i + 1], w: w[i], kind: L.kind, realm: realmOf(x[i], z[i]), head: !last || last.L !== L, whole: L.drop, L }; last = f; falls.push(f); }
  return st;
}
/** A smooth line through points, cut evenly. */
function spline(P, cut) {
  const o = [[P[0][0], P[0][1]]]; let left = cut, lx = P[0][0], lz = P[0][1];
  for (let i = 0; i < P.length - 1; i++) { const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)], n = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / Math.min(cut, 3))); for (let k = 1; k <= n; k++) { const t = k / n, f = (q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t), x = f(0), z = f(1); let l = Math.hypot(x - lx, z - lz); while (l >= left) { const u = left / l; lx += (x - lx) * u; lz += (z - lz) * u; o.push([lx, lz]); l -= left; left = cut; } left -= l; lx = x; lz = z; } }
  if (left < cut * 0.7) o.push(P[P.length - 1].slice()); return o;
}
const snap = (st, p) => { let b = 1e9, q = p; for (let i = 0; i < st.n; i++) { const d = Math.hypot(st.x[i] - p[0], st.z[i] - p[1]); if (d < b) { b = d; q = [st.x[i], st.z[i]]; } } return q; };
function index(st) { for (let i = 0; i < st.n - 1; i++) { const x0 = Math.floor((Math.min(st.x[i], st.x[i + 1]) - REACH) / BIN), x1 = Math.floor((Math.max(st.x[i], st.x[i + 1]) + REACH) / BIN), z0 = Math.floor((Math.min(st.z[i], st.z[i + 1]) - REACH) / BIN), z1 = Math.floor((Math.max(st.z[i], st.z[i + 1]) + REACH) / BIN); for (let u = x0; u <= x1; u++) for (let v = z0; v <= z1; v++) { const k = u * 4096 + v; let l = bins.get(k); if (!l) bins.set(k, (l = [])); const e = l[l.length - 1]; if (e && e.st === st && e.b === i - 1) e.b = i; else l.push({ st, a: i, b: i }); } } }

/* ---------------- questions ---------------- */
/** The nearest stream into hitA, and the nearest other one into hitB: only where two meet is there a second. */
function near(x, z) {
  hitA.st = hitB.st = null; hitA.u = hitB.u = hitA.d = 1e9; const l = bins.get(Math.floor(x / BIN) * 4096 + Math.floor(z / BIN)); if (!l) return false;
  for (const e of l) { const st = e.st, X = st.x, Z = st.z, W = st.w; let bu = 1e9, bi = 0, bt = 0, bd = 0; for (let i = e.a; i <= e.b; i++) { const ex = X[i + 1] - X[i], ez = Z[i + 1] - Z[i], qx = x - X[i], qz = z - Z[i]; let t = (qx * ex + qz * ez) / (ex * ex + ez * ez); t = t < 0 ? 0 : t > 1 ? 1 : t; const dx = qx - ex * t, dz = qz - ez * t, d = Math.sqrt(dx * dx + dz * dz), u = d - W[i] - (W[i + 1] - W[i]) * t; if (u < bu) { bu = u; bi = i; bt = t; bd = d; } }
    const h = hitA.st === st ? (bu < hitA.u ? hitA : null) : bu < hitA.u ? (hitB.st = hitA.st, hitB.i = hitA.i, hitB.t = hitA.t, hitB.d = hitA.d, hitB.u = hitA.u, hitA) : bu < hitB.u ? hitB : null; if (h) { h.st = st; h.i = bi; h.t = bt; h.d = bd; h.u = bu; } }
  return true;
}
const level = (st, h) => st.y[h.i] + (st.y[h.i + 1] - st.y[h.i]) * h.t, half = (st, h) => st.w[h.i] + (st.w[h.i + 1] - st.w[h.i]) * h.t, deep = (st, h) => st.d[h.i] + (st.d[h.i + 1] - st.d[h.i]) * h.t;
/** Metres to the edge of the nearest stream, less than nothing in it, 1e9 when there is none about. */
export function streamDist(x, z) { return near(x, z) ? hitA.u : 1e9; }
const out = { y: 0, u: 0, w: 0, dx: 0, dz: 0, i: 0, t: 0, st: null };
/** The stream here, or null past `r` metres from its edge: its level, how far to its edge, which way it runs, how steeply. One object, reused. */
export function streamAt(x, z, r) { if (!near(x, z) || !(hitA.u < (r || 0))) return null; const st = hitA.st, i = hitA.i, ex = st.x[i + 1] - st.x[i], ez = st.z[i + 1] - st.z[i], l = Math.hypot(ex, ez) || 1; out.st = st; out.i = i; out.t = hitA.t; out.y = level(st, hitA); out.u = hitA.u; out.w = half(st, hitA); out.dx = ex / l; out.dz = ez / l; return out; }
/* Beside a small step the bank keeps the height of the water above it, so a cascade runs between its sides and not over them. */
const rim = (st, h) => { const y = level(st, h), i = h.i, a = st.y[i ? i - 1 : 0]; return a - y < 1.6 && a > y ? a : y; };
const bank = (st, h, wob) => { const y = rim(st, h), u = h.u + wob; return y + 0.16 - (u > 3.4 ? (u - 3.4) * 0.55 : 0); };
function cut(st, h, wob, n) {
  const y = level(st, h), u = h.u + wob; if (h.u < 0) { const w = half(st, h), q = h.d / w; return y - 0.1 - deep(st, h) * (1 - q * q * q); }
  const v = Math.max(0, u), r = y + (rim(st, h) - y) * smooth(0, 0.7, v); return v < 1.6 ? r - 0.1 + v * 0.5 : r + 0.7 + (v - 1.6) * (0.55 + 0.75 * n) + Math.max(0, v - 5) * 1.6;
}
/** How the ground gives way to the water: h, or what h becomes at (x, z). Water already there is left alone. */
export function streamShape(x, z, h) {
  if (!near(x, z) || hitA.u > 42) return h; const wob = noise(x / 5.3, z / 5.3, 303) * 0.5 * smooth(1, 4, hitA.u) + noise(x / 13, z / 13, 304) * 2 * smooth(3, 8, hitA.u), n = 0.5 + 0.5 * noise(x / 21, z / 21, 305), two = hitB.st && hitB.u < 42;
  if (hitA.u < 14 && (h > 0.2 || level(hitA.st, hitA) > 0.9)) h = Math.max(h, bank(hitA.st, hitA, wob)); if (two && hitB.u < 14 && h > 0.2) h = Math.max(h, bank(hitB.st, hitB, wob));
  h = Math.min(h, cut(hitA.st, hitA, wob, n)); if (two) h = Math.min(h, cut(hitB.st, hitB, wob, n)); return h;
}
