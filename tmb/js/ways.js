/* ways.js — where a townsperson can stand, and how they get from here to there on their own feet.
 *
 * Lifted from The Last Flame (lastflame/js/nav.js): its grid, its A* with the string pulled tight, its straight-walk test and
 * its heap. Upgraded from one flat house to a continent with stairs on it:
 *   - a cell has floors, not a floor: up to three, one over another, so a bridge and what goes under it are both ways. Which
 *     is meant is always said by a height, and a step from cell to cell is a step only if a leg could take it;
 *   - it is read off the very brushes and hills everybody else collides with, eight metres square at a time and only where
 *     somebody is walking, and read again when one of those brushes comes or goes (a wall somebody cast, a bridge);
 *   - a way keeps to the middle of the street where there is a middle, and off the furniture.
 *
 * What is dear is a search, so a crowd shares them: crowd.js asks once for each stretch of street and everybody who ever walks
 * it is given the same answer. Nobody searches for themselves unless they have been knocked off it.
 *
 * Pure: no DOM, no three.js. `node tools/ways.mjs` walks every street of every town on it. */
export const RES = 0.5, STEP = 0.5;                  // a cell; the most one cell may stand above the next
const N = 16, SIDE = N * RES, K = 3, BODY = 0.28, HEAD = 1.65, KNEE = 0.55, SPAN = 4096;       // cells to a tile; metres to a tile, which is brush.js's too; floors to a cell
let W = null; const tiles = new Map(); export const seen = { tiles: 0, paths: 0 };
export function setWorld(w) { W = w; tiles.clear(); W.stir = stir; }
export const clear = () => tiles.clear();
/** A brush has come or gone: what was known about the ground under it is not known any more. */
function stir(b) { if (!tiles.size) return; const f = (v) => Math.floor(v / SIDE); for (let i = f(b.min[0] - 0.4); i <= f(b.max[0] + 0.4); i++) for (let j = f(b.min[2] - 0.4); j <= f(b.max[2] + 0.4); j++) tiles.delete(i * SPAN + j); }

/* ---------------- the floors of a cell ---------------- */
let lo = 0, hi = 0, ny = 0;
/** What of a brush stands over a point: from lo to hi, with the slope of its top. `m`: as if the point were a box that wide. */
function over(b, x, z, m) {
  if (b.nonsolid || x < b.min[0] - m || x > b.max[0] + m || z < b.min[2] - m || z > b.max[2] + m) return false; lo = -1e9; hi = 1e9; ny = 1; const P = b.planes;
  for (let i = 0, o = 0; i < b.np; i++, o += 4) { const a = P[o], n = P[o + 1], c = P[o + 2], r = P[o + 3] + (Math.abs(a) + Math.abs(c)) * m - a * x - c * z; if (n > 1e-4) { const y = r / n; if (y < hi) { hi = y; ny = n; } } else if (n < -1e-4) { const y = r / n; if (y > lo) lo = y; } else if (r < 0) return false; }
  return hi > lo;
}
/* A bench, a barrel or a flowerpot is something to go round. Nobody's street goes over one, however low it is. */
const stuff = (b) => b.max[0] - b.min[0] < 1.6 && b.max[2] - b.min[2] < 1.6;
const F = [], byHeight = (a, b) => b - a;
function read(ti, tj) {
  const t = new Float32Array(N * N * K).fill(NaN), x0 = ti * SIDE, z0 = tj * SIDE, l = new Set(); seen.tiles++;
  for (let i = ti - 1; i <= ti + 1; i++) for (let j = tj - 1; j <= tj + 1; j++) for (const b of W.grid.get(i * SPAN + j) || []) if (!b.nonsolid && b.min[0] < x0 + SIDE + 0.3 && b.max[0] > x0 - 0.3 && b.min[2] < z0 + SIDE + 0.3 && b.max[2] > z0 - 0.3) l.add(b);
  const L = [...l]; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = x0 + (i + 0.5) * RES, z = z0 + (j + 0.5) * RES, h = W.height(x, z); F.length = 0; if (h > 0.12) F.push(h);
    for (const b of L) if (!stuff(b) && over(b, x, z, 0) && ny > 0.68 && hi > h - 0.05 && hi > 0.12) F.push(hi);
    F.sort(byHeight); let n = 0, last = 1e9; for (const y of F) { if (last - y < KNEE) continue; let ok = true; for (const b of L) if (b.max[1] > y + (stuff(b) ? 0.2 : KNEE) && b.min[1] < y + HEAD && over(b, x, z, BODY) && hi > y + (stuff(b) ? 0.2 : KNEE) && lo < y + HEAD) { ok = false; break; } last = y; if (!ok) continue; t[(j * N + i) * K + n] = y; if (++n === K) break; }
  }
  return t;
}
const tile = (ti, tj) => { const k = ti * SPAN + tj; let t = tiles.get(k); if (!t) { if (tiles.size > 700) tiles.clear(); tiles.set(k, (t = read(ti, tj))); } return t; };
/** The floor of a cell that is within `most` of a height, or NaN. */
function at(i, j, y, most) { const ti = Math.floor(i / N), tj = Math.floor(j / N), t = tile(ti, tj), o = ((j - tj * N) * N + i - ti * N) * K; let g = NaN, d = most; for (let k = 0; k < K; k++) { const e = Math.abs(t[o + k] - y); if (e <= d) { d = e; g = t[o + k]; } } return g; }
const cell = (v) => Math.floor(v / RES), mid = (i) => (i + 0.5) * RES;
/** Could somebody stand here, at about this height? */
export const open = (x, y, z) => at(cell(x), cell(z), y, KNEE) === at(cell(x), cell(z), y, KNEE);
/** Exactly how high the ground is under a foot: the step itself and not the slope of the stair. */
export function floor(x, y, z) { let g = W.height(x, z), l = W.grid.get(Math.floor(x / SIDE) * SPAN + Math.floor(z / SIDE)); if (g > y + 0.9) g = -1e9; if (l) for (const b of l) if (b.max[1] > g && b.min[1] < y + KNEE && !stuff(b) && over(b, x, z, 0) && hi > g && hi < y + KNEE) g = hi;
  if (g < y - KNEE) { const c = at(cell(x), cell(z), y, 0.9); if (c === c) return c; } /* a crack between two planks is not a way down */ return g > -1e8 ? g : W.height(x, z); }
/** The nearest place to stand to a point, as [x, y, z], or null. */
export function nearest(x, y, z, r) { const I = cell(x), J = cell(z), n = Math.ceil((r || 4) / RES); for (let q = 0; q <= n; q++) { let best = null, d = 1e9; for (let i = -q; i <= q; i++) for (let j = -q; j <= q; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== q) continue; const g = at(I + i, J + j, y, 1.6); if (g !== g) continue; const e = Math.hypot(mid(I + i) - x, mid(J + j) - z) + Math.abs(g - y); if (e < d) { d = e; best = q ? [mid(I + i), g, mid(J + j)] : [x, g, z]; } } if (best) return best; } return null; }
/* Against a wall, or on the edge of something. */
const edge = (i, j, y) => { for (let k = 0; k < 4; k++) { const g = at(i + DI[k], j + DJ[k], y, STEP); if (g !== g) return true; } return false; };
/** Straight from one place to another on foot: the height you arrive at, or NaN. `wide`: and not brushing past anything on the way. */
export function straight(x, y, z, X, Z, wide) {
  const l = Math.hypot(X - x, Z - z), n = Math.ceil(l / (RES * 0.4)); let I = cell(x), J = cell(z), g = at(I, J, y, 1); if (g !== g) return NaN;
  for (let k = 1; k <= n; k++) { const i = cell(x + (X - x) * k / n), j = cell(z + (Z - z) * k / n); if (i === I && j === J) continue; const h = at(i, j, g, STEP); if (h !== h || wide && k < n && edge(i, j, h)) return NaN; if (i !== I && j !== J) { const p = at(i, J, g, STEP), q = at(I, j, g, STEP); if (p !== p && q !== q) return NaN; } I = i; J = j; g = h; } return g;
}
/** One step of a body that would go to (X, Z): there, or along whatever is in the way. False if it cannot move at all. */
export function step(b, X, Z) {
  const y = b.y, ok = (x, z) => { const g = at(cell(x), cell(z), y, 0.8); return g === g; }; if (ok(X, Z) || !ok(b.x, b.z) && !tight(b)) { b.x = X; b.z = Z; return true; }
  if (Math.abs(X - b.x) >= Math.abs(Z - b.z)) { if (ok(X, b.z)) { b.x = X; return true; } if (ok(b.x, Z)) { b.z = Z; return true; } } else { if (ok(b.x, Z)) { b.z = Z; return true; } if (ok(X, b.z)) { b.x = X; return true; } } return false;
}
/* Somehow in a wall: eased out of it, to the nearest place there is, and not left there. True while there is one. */
function tight(b) { const q = nearest(b.x, b.y, b.z, 3); if (!q) return false; const x = q[0] - b.x, z = q[2] - b.z, l = Math.hypot(x, z) || 1, s = Math.min(l, 0.06); b.x += x / l * s; b.z += z / l * s; return true; }

/* ---------------- a search ---------------- */
const DI = [1, -1, 0, 0, 1, 1, -1, -1], DJ = [0, 0, 1, -1, 1, -1, 1, -1], BIG = 112, SZ = BIG * BIG * K;
let G = null, H = null, From = null, Stamp = null, Shut = null, stamp = 0; const A = [], P = [];
export function push(v, p) { let i = A.length; A.push(v); P.push(p); while (i > 0) { const q = (i - 1) >> 1; if (P[q] <= p) break; A[i] = A[q]; P[i] = P[q]; i = q; } A[i] = v; P[i] = p; }
export function pop() { const top = A[0], v = A.pop(), p = P.pop(), n = A.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && P[c + 1] < P[c]) c++; if (P[c] >= p) break; A[i] = A[c]; P[i] = P[c]; i = c; } A[i] = v; P[i] = p; } return top; }
export const empty = () => { A.length = P.length = 0; }, left = () => A.length;
/** The way on foot from one place to another, both [x, y, z]: the places to turn at, the last being the end; or null. No further round than `out` metres outside the two. */
export function path(a, b, out) {
  const s = nearest(a[0], a[1], a[2], 2.5), e = nearest(b[0], b[1], b[2], 2.5); if (!s || !e) return null; seen.paths++; if (!G) { G = new Float32Array(SZ); H = new Float32Array(SZ); From = new Int32Array(SZ); Stamp = new Uint32Array(SZ); Shut = new Uint32Array(SZ); }
  const m = Math.ceil((out || 7) / RES), i0 = Math.min(cell(s[0]), cell(e[0])) - m, j0 = Math.min(cell(s[2]), cell(e[2])) - m, w = Math.max(cell(s[0]), cell(e[0])) + m + 1 - i0, d = Math.max(cell(s[2]), cell(e[2])) + m + 1 - j0; if (w > BIG || d > BIG) return null;
  const ei = cell(e[0]) - i0, ej = cell(e[2]) - j0, guess = (i, j) => { const x = Math.abs(i - ei), z = Math.abs(j - ej); return (Math.max(x, z) + 0.4142 * Math.min(x, z)) * RES; }; stamp++; empty();
  /* a floor's place in the arrays: its cell, and which of that cell's three it is, by the heights already found there */
  const id = (i, j, y) => { const o = (j * w + i) * K; for (let k = 0; k < K; k++) { if (Stamp[o + k] !== stamp) { H[o + k] = y; return o + k; } if (Math.abs(H[o + k] - y) < 0.01) return o + k; } return -1; };
  const c0 = id(cell(s[0]) - i0, cell(s[2]) - j0, s[1]); Stamp[c0] = stamp; G[c0] = 0; From[c0] = -1; H[c0] = at(cell(s[0]), cell(s[2]), s[1], 1); push(c0, 0); let end = -1;
  while (A.length) {
    const c = pop(); if (Shut[c] === stamp) continue; Shut[c] = stamp; const q = (c / K) | 0, i = q % w, j = (q / w) | 0, y = H[c]; if (i === ei && j === ej && Math.abs(y - e[1]) < 1) { end = c; break; }
    let near = 0; for (let k = 0; k < 8; k++) { const I = i + DI[k], J = j + DJ[k]; if (I < 0 || J < 0 || I >= w || J >= d) continue; const h = at(I + i0, J + j0, y, STEP); if (h !== h) continue; if (k < 4) near |= 1 << k; else if (!(near & (DI[k] > 0 ? 1 : 2)) || !(near & (DJ[k] > 0 ? 4 : 8))) continue;
      const n = id(I, J, h); if (n < 0 || Shut[n] === stamp) continue; const g = G[c] + (k < 4 ? 1 : 1.4142) * RES * (edge(I + i0, J + j0, h) ? 1.7 : 1) + Math.abs(h - y) * 0.4; if (Stamp[n] === stamp && g >= G[n]) continue; Stamp[n] = stamp; G[n] = g; From[n] = c; H[n] = h; push(n, g + guess(I, J)); }
  }
  if (end < 0) return null; const l = []; for (let c = end; c >= 0; c = From[c]) { const q = (c / K) | 0; l.push([mid(q % w + i0), H[c], mid(((q / w) | 0) + j0)]); } l.reverse(); l[0] = s; if (l.length < 2) return [e]; l[l.length - 1] = e;
  /* the string pulled tight: well clear of everything where there is the room, and only as far as the next few cells where there is not */
  const r = []; for (let i = 0; i < l.length - 1;) { let k = i + 1; while (k < l.length - 1 && straight(...l[i], l[k + 1][0], l[k + 1][2], k + 1 - i > 4) === l[k + 1][1]) k++; r.push(l[k]); i = k; } return r;
}

/* ---------------- going there ---------------- */
/* One search a frame, whoever wants it: the rest wait a frame, and nobody sees them do it. */
let left_ = 1; export const frame = () => { left_ = 1; }, may = () => left_ > 0 && left_-- > 0;
/** Where to put the next foot, to get to a place: at it, if there is nothing between, or round what there is. In TO, as x and z. For anybody with a place in the world;
 *  what is remembered from one step to the next is kept on them (way, see, lost). False while they do not know, and b.lost counts how often they found that there was no way at all. */
export const TO = [0, 0];
export function steer(b, x, y, z, dt) {
  if (b.see == null) { b.see = 0; b.lost = 0; b.way = null; } let w = b.way; if (w && Math.hypot(w.x - x, w.z - z) > 1.5) w = b.way = null; b.see -= dt; TO[0] = x; TO[1] = z;
  if (b.see <= 0) {
    b.see = 0.25 + Math.random() * 0.2; const l = Math.hypot(x - b.x, z - b.z), k = l > 9 ? 9 / l : 1, g = l < 0.6 ? y : straight(b.x, b.y, b.z, b.x + (x - b.x) * k, b.z + (z - b.z) * k);
    if (g === g && (k < 1 || Math.abs(g - y) < 1.2)) { w = b.way = null; b.lost = Math.max(0, b.lost - 0.25); }
    else if (!w) { if (!may()) { b.see = 0; return false; } const q = path([b.x, b.y, b.z], [x, y, z]); if (!q) { b.lost++; b.see = 0.8; return false; } w = b.way = { l: q, i: 0, x, z }; }
  }
  if (!w) return b.lost < 1 || b.see < 0.5; while (w.i < w.l.length - 1 && Math.hypot(w.l[w.i][0] - b.x, w.l[w.i][2] - b.z) < 0.4) w.i++; TO[0] = w.l[w.i][0]; TO[1] = w.l[w.i][2]; return true;
}
