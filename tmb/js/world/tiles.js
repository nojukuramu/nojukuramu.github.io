/* tiles.js — a piece of the continent as arrays: heights, a mesh's vertices, what grows there.
 *
 * Asked for by terrain.js and answered in a worker (worker.js), so walking never waits for a hill to be
 * worked out; where workers are refused, terrain.js calls these itself, a piece at a time. Pure. */

import { height, surface, ground, flora, undergrowth, CHUNK, HALF } from "./geo.js"; import { knotAt } from "../knots.js";

export const NEAR_N = 32, MID = 256, MID_N = 32;

/** A square of ground: (n+1)² vertices and a skirt round the edge, hung down to hide the seam with the next size. */
function sheet(x0, z0, size, n, skirt, rich) {
  const m = n + 3, step = size / n, H = new Float32Array(m * m);
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) H[j * m + i] = (rich ? height : surface)(x0 + (i - 1) * step, z0 + (j - 1) * step, size > 1000);
  const pos = new Float32Array(m * m * 3), nor = new Float32Array(m * m * 3), col = new Float32Array(m * m * 3), spl = new Uint8Array(m * m * 4), spl2 = new Uint8Array(m * m * 2), tex = rich ? new Float32Array(n * n * 4) : null, fuel = rich ? new Uint8Array(n * n) : null;
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    const ci = Math.max(1, Math.min(m - 2, i)), cj = Math.max(1, Math.min(m - 2, j)), k = j * m + i, c = cj * m + ci, x = x0 + (ci - 1) * step, z = z0 + (cj - 1) * step, h = H[c];
    const nx = H[c - 1] - H[c + 1], nz = H[c - m] - H[c + m], l = Math.hypot(nx, step * 2, nz), ny = step * 2 / l;
    pos[k * 3] = x; pos[k * 3 + 1] = ci === i && cj === j ? h : h - skirt; pos[k * 3 + 2] = z;
    nor[k * 3] = nx / l; nor[k * 3 + 1] = ny; nor[k * 3 + 2] = nz / l;
    const g = ground(x, z, h, ny);
    // from far off a wood is its colour
    const t = rich ? 0 : g.tree * (size > 1000 ? 0.6 : 0.25);
    col[k * 3] = Math.pow(g.c[0] * (1 - t * 0.6), 2.1); col[k * 3 + 1] = Math.pow(g.c[1] * (1 - t * 0.42), 2.1); col[k * 3 + 2] = Math.pow(g.c[2] * (1 - t * 0.5), 2.1);
    // which scans lie here: bare soil and leaf litter, rock, sand, road; cobbles, snow
    spl[k * 4] = 255 * Math.max(0, Math.min(1, (1 - g.grass) * (1 - g.rock) * (1 - g.sand) + g.tree * 0.45)); spl[k * 4 + 1] = 255 * g.rock; spl[k * 4 + 2] = 255 * g.sand; spl[k * 4 + 3] = 255 * g.road; spl2[k * 2] = 255 * g.town; spl2[k * 2 + 1] = 255 * g.snow;
    if (rich && i >= 1 && j >= 1 && i <= n && j <= n) {
      const q = ((j - 1) * n + i - 1) * 4;
      tex[q] = h; tex[q + 1] = Math.max(Math.abs(H[c + 1] - h), Math.abs(H[c + m] - h), Math.abs(H[c - 1] - h), Math.abs(H[c - m] - h)) > 1.9 ? 0 : g.grass * (1 - g.town * 0.7); tex[q + 2] = Math.floor(g.c[0] * 63) * 4096 + Math.floor(g.c[1] * 63) * 64 + Math.floor(g.c[2] * 63); tex[q + 3] = g.realm === "dusk" ? 0.7 : 1;
      fuel[(j - 1) * n + i - 1] = g.fuel * 255;
    }
  }
  return { pos, nor, col, spl, spl2, tex, fuel, H, m };
}
/** The dark at the foot of trees and boulders, into the ground's own colour (see shade.js). It fades out at the edge of the square, so neighbours that know nothing of each other's trees still meet. */
function trunks(s, cx, cz) {
  const l = flora(cx, cz), m = s.m, k = new Float32Array(m * m).fill(1);
  for (const f of l) { const big = TREES.has(f[0]) ? 3.4 * f[3] : f[0] === "boulder" ? 2.6 * f[3] : f[0] === "bush" ? 1.9 * f[3] : (FOOT[f[0]] || 0) * f[3]; if (!big) continue; const u = (f[1] - cx * CHUNK) / 2 + 1, v = (f[2] - cz * CHUNK) / 2 + 1, r = big / 2; for (let j = Math.max(2, Math.ceil(v - r)); j <= Math.min(m - 3, v + r); j++) for (let i = Math.max(2, Math.ceil(u - r)); i <= Math.min(m - 3, u + r); i++) { const d = Math.hypot(i - u, j - v) / r; if (d < 1) k[j * m + i] *= 1 - 0.34 * (1 - d); } }
  const n = NEAR_N; for (let j = 2; j < m - 2; j++) for (let i = 2; i < m - 2; i++) { const a = Math.max(0.5, k[j * m + i]); if (a > 0.995) continue; const q = (j * m + i) * 3; s.col[q] *= a; s.col[q + 1] *= a; s.col[q + 2] *= a; if (i <= n && j <= n) { const w = ((j - 1) * n + i - 1) * 4 + 2, e = s.tex[w], b = Math.pow(a, 0.476); s.tex[w] = Math.floor(Math.floor(e / 4096) * b) * 4096 + Math.floor(Math.floor(e / 64) % 64 * b) * 64 + Math.floor(e % 64 * b); } }
  return l;
}
const grown = (l, cx, cz) => l.concat(undergrowth(cx, cz, l));
/** One near chunk. `h` is its (n+1)² heights, which the game stands on. */
export function nearTile(cx, cz) {
  const s = sheet(cx * CHUNK, cz * CHUNK, CHUNK, NEAR_N, 1.2, true), n = NEAR_N + 1, h = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = s.H[(j + 1) * s.m + i + 1];
  return { pos: s.pos, nor: s.nor, col: s.col, spl: s.spl, spl2: s.spl2, tex: s.tex, fuel: s.fuel, h, flora: grown(trunks(s, cx, cz), cx, cz) };
}
export function midTile(tx, tz) {
  const s = sheet(tx * MID, tz * MID, MID, MID_N, 9, false), k = MID / CHUNK, out = [];
  for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) for (const f of flora(tx * k + i, tz * k + j, true)) if (TREES.has(f[0]) || BIG.has(f[0])) out.push(f);
  return { pos: s.pos, nor: s.nor, col: s.col, spl: s.spl, spl2: s.spl2, flora: out };
}
export const FAR_N = 150;
export function farTile() { const s = sheet(-HALF * 1.06, -HALF * 1.06, HALF * 2.12, FAR_N, 0, false); return { pos: s.pos, nor: s.nor, col: s.col, spl: s.spl, spl2: s.spl2 }; }
/** Landform pieces big enough to see from the next hill. */
export const BIG = new Set(["crag", "ledge", "boulder", "bush", "pool", "hoodoo", "arch", "column", "crystal", "shroom", "snag", "log", "hedge", "wall", "slab", "rib", "skull", "cane", "cairn", "rubble"]);
/* How wide the dark is at the foot of a landform's pieces. */
const FOOT = { crag: 5.5, ledge: 5, hoodoo: 3.6, column: 3.4, crystal: 3, shroom: 4.4, snag: 3, slab: 4.2, cairn: 2.2, hedge: 3, wall: 2.8, cane: 2.6, stook: 2, rubble: 2.4, skull: 4, stump: 2 };
export const TREES = new Set(["oak", "round", "birch", "willow", "pine", "gold", "dead", "dark"]);

export const JOBS = { near: nearTile, mid: midTile, far: farTile, knot: knotAt };
