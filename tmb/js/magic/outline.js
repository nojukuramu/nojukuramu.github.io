/* outline.js — what a drawn outline is once it is in the world: where it is solid, what stands there, what touches it (MAGIC.md, section 18).
 *
 * The figure is a noun and the form sign beside it says how it stands: by itself it lies flat and flies; with Wall it is seen from the front, and stands on its
 * lowest edge; with Pillar it is a plan seen from above, and is raised; with Mist it is a plan the cloud keeps to.
 *
 * An outline drawn by hand is concave, crosses itself, and is never quite shut, and sums on the line itself have a special case for each of those. A grid of
 * sixteen squares has none: a square is covered or it is not. It is worked out once for each outline, and after that touching it is one lookup.
 *
 * SHUT OR OPEN. Ends that nearly meet were meant to meet, and it is a body: what it goes round is solid. Ends left well apart were left apart, and it is a
 * fence: only the line is solid, and the gap is the way in. By itself a figure is thrown, and is always shut. A line that crosses itself has a hole, by even and
 * odd, which is what the eye expects. A body is a few boxes; a fence is straight bits, because a slanting line made of boxes is a staircase with holes in it.
 *
 * Pure. */

export const GAP = 0.22, MOST = 12;
const N_ = 16, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
/** The form signs that say how a figure stands. */
export const STANCE = { wall: 1, pillar: 1, mist: 1 };
const span = (l) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, y] of l) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return [a, b, c, d]; };
/** Was this line left open on purpose? */
export function isOpen(l) { if (l.length < 3) return true; const [a, b, c, d] = span(l), e = l[l.length - 1]; return Math.hypot(e[0] - l[0][0], e[1] - l[0][1]) > GAP * Math.max(c - a, d - b); }
const off = (x, y, s) => { const ux = s[2] - s[0], uy = s[3] - s[1], t = clamp(((x - s[0]) * ux + (y - s[1]) * uy) / (ux * ux + uy * uy || 1), 0, 1); return Math.hypot(x - s[0] - ux * t, y - s[1] - uy * t); };
/* A line in at most MOST straight bits: the corner that matters most is put back first. */
function straightened(l) {
  const keep = [0, l.length - 1]; while (keep.length <= MOST) { let far = 0, at = -1, k0 = 0; for (let k = 1; k < keep.length; k++) for (let i = keep[k - 1] + 1; i < keep[k]; i++) { const d = off(l[i][0], l[i][1], [...l[keep[k - 1]], ...l[keep[k]]]); if (d > far) { far = d; at = i; k0 = k; } } if (at < 0 || far < 0.02) break; keep.splice(k0, 0, at); }
  const o = []; for (let k = 1; k < keep.length; k++) { const s = [...l[keep[k - 1]], ...l[keep[k]]]; if (Math.hypot(s[2] - s[0], s[3] - s[1]) > 1e-6) o.push(s); } return o;
}
/* The largest box of full squares, then the largest in what is left. */
function boxed(cells, nx, ny) {
  const left = cells.slice(), out = [];
  while (out.length < MOST) {
    let best = null, area = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let wide = nx - i; for (let h = 0; j + h < ny; h++) { let w = 0; while (w < wide && left[(j + h) * nx + i + w]) w++; if (!w) break; wide = w; if (w * (h + 1) > area) { area = w * (h + 1); best = [i, j, w, h + 1]; } } }
    if (!best) break; out.push(best); for (let b = 0; b < best[3]; b++) for (let a = 0; a < best[2]; a++) left[(best[1] + b) * nx + best[0] + a] = 0;
  }
  return out;
}
/** An outline (y down, longest side 2) in squares: { cells, nx, ny, x0, y0, cell, boxes, segs, half }. fence: only the line itself. */
export function raster(l, fence) {
  let [x0, y0, x1, y1] = span(l); const half = 0.075, pad = fence ? half : 0; x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
  const cell = Math.max(x1 - x0, y1 - y0, 1e-3) / N_, nx = Math.max(1, Math.ceil((x1 - x0) / cell - 1e-6)), ny = Math.max(1, Math.ceil((y1 - y0) / cell - 1e-6)), cells = new Uint8Array(nx * ny), segs = fence ? straightened(l) : [];
  const mid = (i, j) => [x0 + (i + 0.5) * cell, y0 + (j + 0.5) * cell]; let n = 0;
  if (!fence) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const [x, y] = mid(i, j); let odd = 0; for (let a = 0, b = l.length - 1; a < l.length; b = a++) { const p = l[a], q = l[b]; if (p[1] > y !== q[1] > y && x < (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]) + p[0]) odd ^= 1; } if (odd) { cells[j * nx + i] = 1; n++; } }
  // a fence, or a needle too thin to have the middle of a square in it anywhere
  if (!n) { const S = fence ? segs : l.map((p, i) => [...p, ...l[(i + 1) % l.length]]); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (S.some((s) => off(...mid(i, j), s) <= Math.max(fence ? half : 0, cell * 0.55))) cells[j * nx + i] = 1; }
  return { cells, nx, ny, x0, y0, cell, half, segs, boxes: fence ? [] : boxed(cells, nx, ny).map(([i, j, w, h]) => [x0 + i * cell, y0 + j * cell, x0 + (i + w) * cell, y0 + (j + h) * cell]) };
}
/** Is the shape within `r` of this point? In the outline's own units. */
export function touches(R, x, y, r) {
  const i0 = Math.max(0, Math.floor((x - r - R.x0) / R.cell)), i1 = Math.min(R.nx - 1, Math.floor((x + r - R.x0) / R.cell)), j0 = Math.max(0, Math.floor((y - r - R.y0) / R.cell)), j1 = Math.min(R.ny - 1, Math.floor((y + r - R.y0) / R.cell));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { if (!R.cells[j * R.nx + i]) continue; const a = R.x0 + i * R.cell, b = R.y0 + j * R.cell, dx = Math.max(a - x, 0, x - a - R.cell), dy = Math.max(b - y, 0, y - b - R.cell); if (dx * dx + dy * dy <= r * r + 1e-12) return true; }
  return false;
}
/** Stood up as a wall: is there a way through at the bottom, `w` wide and `h` high, with some of it on both sides? */
export function doorway(R, w, h) {
  const up = Math.ceil(h / R.cell - 1e-6), wide = Math.ceil(w / R.cell - 1e-6); if (up > R.ny) return false; let run = 0, was = false;
  for (let i = 0; i < R.nx; i++) { let clear = true; for (let j = R.ny - up; j < R.ny; j++) if (R.cells[j * R.nx + i]) clear = false; if (clear) run++; else { if (was && run >= wide) return true; was = true; run = 0; } } return false;
}

const known = new WeakMap();
/**
 * What a node's figure comes to, or null if it has none:
 *   R      its squares                  k     how many times N.size one unit of the outline is: what is thin goes further on the same mana, up to a point
 *   high   Pillar: how tall, in sizes   skin  how much edge it has for what it is, 1 (a disc) .. 2.4 (a star): how fast weather gets at it, and it at the air
 */
export function shapeOf(N) {
  if (!N.fig) return null; const had = known.get(N.fig); if (had && had.form === N.form) return had;
  const fence = !!N.open && !!STANCE[N.form], R = raster(N.fig, fence); let edge = 0; for (let i = fence ? 1 : 0; i < N.fig.length; i++) { const p = N.fig[i], q = N.fig[(i + N.fig.length - 1) % N.fig.length]; edge += Math.hypot(p[0] - q[0], p[1] - q[1]); } let area = 0; for (const c of R.cells) area += c * R.cell * R.cell; if (fence) area = Math.max(0.02, edge * R.half * 2); area = Math.max(0.02, area);
  const k = N.form === "wall" ? Math.min(1.7, Math.sqrt(2.3 / area)) : N.form === "pillar" ? Math.min(2.8, Math.sqrt(2.56 / area) * (fence ? 1.6 : 1)) : N.form === "mist" ? Math.min(2.4, Math.sqrt(Math.PI / area) * (fence ? 1.4 : 1)) : 1;
  const s = { form: N.form, R, k, fence, high: clamp(8.2 / (area * k * k), 1.2, 3.2), skin: clamp((fence ? edge * 2 : edge) / Math.sqrt(4 * Math.PI * area), 1, 2.4) }; known.set(N.fig, s); return s;
}
