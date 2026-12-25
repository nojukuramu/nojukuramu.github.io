/* marks.js — the game's own writing, laid on a surface: a stroke, a ring, a whole circle.
 *
 * Swords, shields, coats, cloaks and chests are all written on, and what is written is signs.js's own strokes, so that
 * anybody who has read the grimoire can read the world. One drawing for all of them: the caller says where on the surface
 * a point (u, v) lies, u to the right and v up as you look at it, and everything here is thin quads through that. */
import { SIGILS, SIGNS } from "./magic/signs.js";
const TAU = Math.PI * 2, ELEM = ["f", "w", "a", "e", "l", "d"];
export const strokesOf = (id) => (SIGILS[id] || SIGNS[id]).strokes;
/** The element nearest a colour, so that what is written agrees with the stone that is set beside it. */
export const elemOf = (c) => { const [r, g, b] = [c >> 16 & 255, c >> 8 & 255, c & 255]; return ELEM.map((k) => { const q = parseInt(SIGILS[k].color.slice(1), 16); return [Math.hypot(r - (q >> 16 & 255), g - (q >> 8 & 255), b - (q & 255)), k]; }).sort((a, b_) => a[0] - b_[0])[0][1]; };
/** A flat shape on the surface; s says which way that surface looks (1: u, v and out make a right hand). */
export function face(g, map, q, c, s) { const p = q.map(([x, y]) => map(x, y)); let a = 0; q.forEach((e, i) => { const f = q[(i + 1) % q.length]; a += e[0] * f[1] - f[0] * e[1]; }); g.face(a * s > 0 ? p : p.reverse(), c); }
/** Strokes about (cx, cy), r to the edge of their box, w wide. */
export function marks(g, map, strokes, cx, cy, r, w, c, s) {
  for (const p of strokes) for (let i = 0; i < p.length - 1; i++) { const [ax, ay] = p[i], [bx, by] = p[i + 1], dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy); if (l < 0.02) continue; const e = w / r / 2, X = -dy / l * e, Y = dx / l * e, U = dx / l * e * 0.8, V = dy / l * e * 0.8, P = (x, y) => [cx + x * r, cy - y * r]; face(g, map, [P(ax + X - U, ay + Y - V), P(bx + X + U, by + Y + V), P(bx - X + U, by - Y + V), P(ax - X - U, ay - Y - V)], c, s); }
}
export function hoop(g, map, cx, cy, r, w, c, s, n) { n = n || 24; for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, C = Math.cos, S = Math.sin; face(g, map, [[cx + C(a) * (r - w), cy + S(a) * (r - w)], [cx + C(a) * (r + w), cy + S(a) * (r + w)], [cx + C(b) * (r + w), cy + S(b) * (r + w)], [cx + C(b) * (r - w), cy + S(b) * (r - w)]], c, s); } }
/** A whole circle: ring, inner ring, what, and the signs saying how. o: { n, signs, w (how heavy a hand) } */
export function circle(g, map, cx, cy, r, el, c, s, o) {
  o = o || {}; const n = o.n || 28, w = o.w || 1; hoop(g, map, cx, cy, r, r * 0.035 * w, c, s, n); hoop(g, map, cx, cy, r * 0.87, r * 0.012 * w, c, s, n); hoop(g, map, cx, cy, r * 0.44, r * 0.02 * w, c, s, 18); if (el) marks(g, map, strokesOf(el), cx, cy, r * 0.27, r * 0.05 * w, c, s);
  (o.signs || ["draw", "lance", "edge", "dome"]).forEach((k, i, l) => { const a = i / l.length * TAU + Math.PI / 2; marks(g, map, strokesOf(k), cx + Math.cos(a) * r * 0.66, cy + Math.sin(a) * r * 0.66, r * 0.13, r * 0.035 * w, c, s); });
}
