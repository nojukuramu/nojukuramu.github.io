/* hand.js — what a hand drew, and the tools that help it.
 *
 * The recogniser (recognize.js) says what a drawing was meant to be. It used to be swapped for a perfect one, and there was a stamp that
 * skipped the drawing altogether, so nobody's page was ever theirs. Now what you drew is what is on the page, tidied: its corners
 * found, its shake gone, and half of its lean taken out, and no more. How near it came is its trueness, `q`, and that is what a page wastes or loses by.
 *
 * What makes a line truer than a hand can is a thing to draw against: a ruler, or a compass. They are laid down and the pen is run along
 * them. They hold the pen; they do not move it.
 *
 * Pure, and the same for the book and for the air. */
import { SIGILS, SIGNS } from "./signs.js"; import { bounds } from "./recognize.js"; import { clamp, TAU } from "../util.js";

/** How much of where your line went is kept, and how near a tool the pen has to be to be held by it. */
export const KEEP = 0.45, GRIP = 0.075;
const defOf = (k, id) => (k === "sig" ? SIGILS : SIGNS)[id], r3 = (v) => Math.round(v * 1000) / 1000;
/** The lines of a mark, in its own box: your own, or the book's for what nobody drew by hand. */
export const strokesOf = (m) => m.ink || defOf(m.k, m.id).strokes;
/** The same, on the page. */
export const laid = (m) => strokesOf(m).map((s) => s.map((p) => [m.x + p[0] * m.s, m.y + p[1] * m.s]));
/** A ring as a line round it. */
export const roundOf = (m, k) => { const o = []; if (m.ink) for (const p of m.ink) o.push([m.x + p[0] * m.r * (k || 1), m.y + p[1] * m.r * (k || 1)]); else for (let i = 0; i <= 64; i++) { const a = i / 64 * TAU - TAU / 4; o.push([m.x + Math.cos(a) * m.r * (k || 1), m.y + Math.sin(a) * m.r * (k || 1)]); } return o; };

function nearest(p, strokes) {
  let b = null, bd = Infinity; for (const s of strokes) for (let i = 1; i < s.length; i++) { const a = s[i - 1], c = s[i], ux = c[0] - a[0], uy = c[1] - a[1], l = ux * ux + uy * uy || 1e-9, t = clamp(((p[0] - a[0]) * ux + (p[1] - a[1]) * uy) / l, 0, 1), x = a[0] + ux * t, y = a[1] + uy * t, d = Math.hypot(p[0] - x, p[1] - y); if (d < bd) { bd = d; b = [x, y]; } } return [b, bd];
}
const spread = (s, n) => { const o = []; let l = 0; for (let i = 1; i < s.length; i++) l += Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]); const step = l / n || 1; let left = 0; for (let i = 1; i < s.length; i++) { const a = s[i - 1], b = s[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let t = left; t < d; t += step) o.push([a[0] + (b[0] - a[0]) * t / d, a[1] + (b[1] - a[1]) * t / d]); left = Math.max(0, left + Math.ceil(Math.max(0, d - left) / step) * step - d); } o.push(s[s.length - 1]); return o; };
/* The best stretch, tilt and shift that lays the points `P` on the points `Q`, by least squares: x' = a·x + b·y + c, twice over. */
function lean(P, Q) {
  let n = 0, x = 0, y = 0, u = 0, v = 0; for (let i = 0; i < P.length; i++) { n++; x += P[i][0]; y += P[i][1]; u += Q[i][0]; v += Q[i][1]; } x /= n; y /= n; u /= n; v /= n; let xx = 1e-3, xy = 0, yy = 1e-3, xu = 1e-3, yu = 0, xv = 0, yv = 1e-3;
  for (let i = 0; i < P.length; i++) { const a = P[i][0] - x, b = P[i][1] - y, c = Q[i][0] - u, d = Q[i][1] - v; xx += a * a; xy += a * b; yy += b * b; xu += a * c; yu += b * c; xv += a * d; yv += b * d; } const D = xx * yy - xy * xy || 1e-9; return [(xu * yy - yu * xy) / D, (yu * xx - xu * xy) / D, u, (xv * yy - yv * xy) / D, (yv * xx - xv * xy) / D, v, x, y];
}
const bend = (M, p) => [M[0] * (p[0] - M[6]) + M[1] * (p[1] - M[7]) + M[2], M[3] * (p[0] - M[6]) + M[4] * (p[1] - M[7]) + M[5]];
/* The book's curves are written down in a few straight bits. Where a line only turns a little it was meant to be round, and where it turns a lot, a corner. */
function rounded(l) {
  if (l.length < 5 || l.length > 13) return l; const o = [l[0]]; for (let i = 1; i < l.length - 1; i++) { const a = l[i - 1], b = l[i], c = l[i + 1]; let t = Math.abs(Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0])); if (t > Math.PI) t = TAU - t; if (t > 1.15) o.push(b); else for (const k of [[a, 0.27], [a, 0.1], [c, 0.1], [c, 0.27]]) { const m = k[1] < 0.2 ? [b[0] + (a[0] + c[0] - 2 * b[0]) * 0.07 + (k[0][0] - b[0]) * k[1], b[1] + (a[1] + c[1] - 2 * b[1]) * 0.07 + (k[0][1] - b[1]) * k[1]] : [b[0] + (k[0][0] - b[0]) * k[1], b[1] + (k[0][1] - b[1]) * k[1]]; o.push(m); } } o.push(l[l.length - 1]); return o;
}
/** The corners of a shape and enough between them to bend it by. */
function joints(l) { l = rounded(l); if (l.length > 18) return l; let len = 0; for (let i = 1; i < l.length; i++) len += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); const step = Math.max(0.2, len / (34 - l.length)), o = [l[0]]; for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i], n = Math.max(1, Math.floor(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = 1; k <= n; k++) o.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } return o; }
/**
 * Strokes on the page that were read as { k, id }: the mark they make. { k, id, x, y, s, q, ink }.
 *
 * Nudging your line towards the nearest bit of the shape was tried first, and made it worse: near a corner the nearest bit is on the wrong
 * side of it, and a third of the way there is a kink. So it goes the other way about. The shape is laid over what you drew, leaning and
 * stretching as you did; half of that lean is taken out; and then it is bent, smoothly, some of the way out to where your line went. It has
 * the corners it ought to have, none of the shake, and it is still recognisably yours.
 *
 * q, 0..1, is how true it is. How you leaned costs little. A shake as wide as a pen is nothing at all.
 */
export function refine(k, id, strokes) {
  const b = bounds(strokes), s = Math.max(b.size / 2, 1e-4), t0 = defOf(k, id).strokes, tb = bounds(t0), ts = tb.size / 2, T = t0.map((l) => l.map((p) => [(p[0] - tb.cx) / ts, (p[1] - tb.cy) / ts])), U = strokes.map((l) => l.map((p) => [(p[0] - b.cx) / s, (p[1] - b.cy) / s])), P = T.flatMap((l) => spread(l, 28)), D = U.flatMap((l) => spread(l, 30));
  let M = [1, 0, 0, 0, 1, 0, 0, 0]; for (let i = 0; i < 6; i++) { const L = T.map((l) => l.map((p) => bend(M, p))), A = [], B = []; for (const p of P) { A.push(p); B.push(nearest(bend(M, p), U)[0]); } const back = invert(M); for (const p of D) { A.push(back(nearest(p, L)[0])); B.push(p); } M = lean(A, B); const det = M[0] * M[4] - M[1] * M[3]; if (!(det > 0.35 && det < 2.4) || Math.abs(M[1]) + Math.abs(M[3]) > 0.9) { M = [1, 0, 0, 0, 1, 0, 0, 0]; break; } }
  const L = T.map((l) => l.map((p) => bend(M, p))); let err = 0, miss = 0; for (const p of D) err += Math.min(0.6, nearest(p, L)[1]); for (const p of P) miss += Math.min(0.6, nearest(bend(M, p), U)[1]); err = err / D.length * 0.5 + miss / P.length * 0.5; const skew = Math.abs(M[0] - 1) + Math.abs(M[4] - 1) + Math.abs(M[1]) + Math.abs(M[3]);
  const ink = T.map((l) => { const J = joints(l), at = J.map((p) => bend(M, p)), off = at.map((p) => { const [q, d] = nearest(p, U), c = d > 0.3 ? 0.3 / d : 1; return [(q[0] - p[0]) * c, (q[1] - p[1]) * c]; }), W = J.length > 6 ? 2 : 1; return J.map((p, i) => { let x = 0, y = 0, n = 0; for (let j = Math.max(0, i - W); j <= Math.min(J.length - 1, i + W); j++) { const w = 1 / (1 + Math.abs(i - j)); x += off[j][0] * w; y += off[j][1] * w; n += w; } return [r3((p[0] + at[i][0]) / 2 + x / n * KEEP), r3((p[1] + at[i][1]) / 2 + y / n * KEEP)]; }); });
  return { k, id, x: b.cx, y: b.cy, s: clamp(s, 0.02, 0.8), q: r3(clamp(1.03 - Math.max(0, err - 0.02) * 6.5 - skew * 0.17, 0.1, 1)), ink, w: 2 };
}
const invert = (M) => { const D = M[0] * M[4] - M[1] * M[3] || 1e-9; return (p) => { const x = p[0] - M[2], y = p[1] - M[5]; return [(M[4] * x - M[1] * y) / D + M[6], (M[0] * y - M[3] * x) / D + M[7]]; }; };
/** A closed stroke that ringOf() called a ring: the same, with the shake gone and half the wobble, and shut. */
export function refineRing(ring, stroke) {
  const N = 64, R = new Array(N).fill(0), C = new Array(N).fill(0); for (const p of spread(stroke, 160)) { const x = p[0] - ring.x, y = p[1] - ring.y, i = ((Math.round(Math.atan2(y, x) / TAU * N) % N) + N) % N; R[i] += Math.hypot(x, y) / ring.r; C[i]++; }
  const has = R.map((v, i) => (C[i] ? v / C[i] : null)); let lost = 0, dev = 0; for (const v of has) if (v == null) lost++; else dev += Math.abs(v - 1); dev /= Math.max(1, N - lost); const out = has.map((_, i) => { let v = 0, n = 0; for (let j = -4; j <= 4; j++) { const q = has[(i + j + N) % N], w = 5 - Math.abs(j); if (q != null) { v += (q - 1) * w; n += w; } } return n ? v / n : 0; }), ink = []; for (let i = 0; i <= N; i++) { const a = (i % N) / N * TAU, d = 1 + clamp(out[i % N], -0.2, 0.2) * 0.5; ink.push([r3(Math.cos(a) * d), r3(Math.sin(a) * d)]); }
  return { k: "ring", x: ring.x, y: ring.y, r: clamp(ring.r, 0.05, 1.1), q: r3(clamp(1.02 - Math.max(0, dev - 0.012) * 5.5 - Math.max(0, lost / N - 0.1) * 0.5, 0.15, 0.97)), ink, w: 2 };
}
/**
 * A page as somebody of such a hand would have drawn it: `true_` 0..1, and always the same for the same seed. Every mark leans and wanders by as
 * much as refine() would have marked it down for. For the pages other people wrote (scribes.js), who had good days and bad ones too.
 */
export function inHandOf(page, true_, seed) {
  let z = seed % 2147483646 + 1; const r = () => (z = z * 16807 % 2147483647) / 2147483647, g = () => r() + r() + r() - 1.5, day = (1 - true_) * 0.35, aim = () => clamp(true_ + g() * day, 0.08, 1);
  return Object.assign({}, page, { marks: page.marks.map((m) => {
    if (m.pts) return m; const ring = m.k === "ring", q = ring && m.q < 0.9 ? m.q : aim(), e = q > 0.995 ? 0 : (1 - q) * 0.2, f = r() * TAU, h = r() * TAU, u = 2 + Math.floor(r() * 2);
    if (ring) { const ink = []; for (let i = 0; i <= 64; i++) { const a = (i % 64) / 64 * TAU, d = 1 + e * (0.7 * Math.sin(a * u + f) + 0.4 * Math.sin(a * 5 + h)); ink.push([r3(Math.cos(a) * d), r3(Math.sin(a) * d)]); } return Object.assign({}, m, { q: r3(q), ink, w: 2 }); }
    const a = g() * e * 1.4, c = Math.cos(a), s = Math.sin(a), sx = 1 + g() * e, sy = 1 + g() * e; let n = 0; const ink = defOf(m.k, m.id).strokes.map((l) => { const ox = g() * e * 0.8, oy = g() * e * 0.8; return joints(l).map(([x, y]) => { n++; const X = x * sx + ox + Math.sin(n * 0.55 + f) * e * 0.75, Y = y * sy + oy + Math.cos(n * 0.47 + h) * e * 0.75; return [r3(X * c - Y * s), r3(X * s + Y * c)]; }); }); return Object.assign({}, m, { q: r3(q), ink, w: 2 });
  }) });
}
/** A page drawn before that was put right: its marks are read again out of their own lines. */
export function renew(page) { if (page && page.marks) page.marks = page.marks.map((m) => { if (!m.ink || m.w === 2) return m; const n = m.k === "ring" ? refineRing(m, roundOf(m)) : refine(m.k, m.id, laid(m)); n.q = Math.max(n.q, m.q || 0); return n; }); return page; }
/** In a word. */
export const trueness = (q) => (q > 0.9 ? "True." : q > 0.75 ? "A good hand." : q > 0.55 ? "It will do." : q > 0.42 ? "Shaky. It may slip." : "Badly drawn. It is not safe.");

/* ---------------------------------------------------------------
   Tools. { k: "ruler", a: [x, y], b: [x, y] } or { k: "compass", x, y, r }
   --------------------------------------------------------------- */
const SQUARE = Math.PI / 12, NEAR = 0.045;
/** Laid from p0 to p1. pins: points worth starting from (the middle of the page, the middles of rings). The compass finds those, and the ruler every fifteenth degree, if it is close. */
export function lay(k, p0, p1, pins) {
  if (k === "compass") { let c = p0; for (const q of pins || []) if (Math.hypot(q[0] - p0[0], q[1] - p0[1]) < NEAR) c = q; return { k, x: c[0], y: c[1], r: clamp(Math.hypot(p1[0] - c[0], p1[1] - c[1]), 0.03, 1.1) }; }
  let a = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]); const to = Math.round(a / SQUARE) * SQUARE, l = Math.max(0.05, Math.hypot(p1[0] - p0[0], p1[1] - p0[1])); if (Math.abs(a - to) < 0.045) a = to; return { k, a: p0, b: [p0[0] + Math.cos(a) * l, p0[1] + Math.sin(a) * l] };
}
/** Where a tool holds the pen, or null where it does not. `on`: this line is already being drawn along it. */
export function hold(G, p, on, near) {
  if (!G) return null; const g = GRIP / Math.max(1, Math.sqrt(near || 1)); /* near: how close the page is being looked at */ if (G.k === "compass") { const dx = p[0] - G.x, dy = p[1] - G.y, d = Math.hypot(dx, dy); if (d < 1e-3 || !on && Math.abs(d - G.r) > g) return null; return [G.x + dx / d * G.r, G.y + dy / d * G.r]; }
  const ux = G.b[0] - G.a[0], uy = G.b[1] - G.a[1], l = Math.hypot(ux, uy) || 1e-6, t = ((p[0] - G.a[0]) * ux + (p[1] - G.a[1]) * uy) / l, off = Math.abs((p[0] - G.a[0]) * uy - (p[1] - G.a[1]) * ux) / l; if (!on && (off > g || t < -g || t > l + g)) return null; const u = clamp(t, 0, l) / l; return [G.a[0] + ux * u, G.a[1] + uy * u];
}
/** A line along the compass: has it been all the way round, this time and the times before it? The ring, if so: as true as a pencil on a pin, which is very nearly. */
export function swung(G, line) {
  if (!G || G.k !== "compass" || line.length < 2) return null; const N = 72, did = G.did || (G.did = new Set()), at = (p) => Math.atan2(p[1] - G.y, p[0] - G.x); let was = at(line[0]);
  for (const p of line) { let d = at(p) - was; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; const n = Math.max(1, Math.ceil(Math.abs(d) / TAU * N * 2)); for (let i = 0; i <= n; i++) did.add(((Math.floor((was + d * i / n) / TAU * N) % N) + N) % N); was += d; } if (did.size < N - 2) return null; G.did = null; return { k: "ring", x: G.x, y: G.y, r: G.r, q: 0.98 };
}
/** What a tool reads. */
export function reads(G) { if (G.k === "compass") return `Radius ${Math.round(G.r * 100)}. A ring that size pours ${Math.round(10 * (G.r / 0.5) ** 2 * 10) / 10}.`; const a = Math.round(-Math.atan2(G.b[1] - G.a[1], G.b[0] - G.a[0]) * 180 / Math.PI), d = ((a % 180) + 180) % 180; return `${Math.round(Math.hypot(G.b[0] - G.a[0], G.b[1] - G.a[1]) * 100)} long, at ${d}°.`; }
/** Drawn on a canvas. pt: page to pixels; k: pixels to a page; col: its colour. */
export function drawTool(x, G, pt, k, col) {
  x.save(); x.strokeStyle = x.fillStyle = col; x.lineWidth = Math.max(1, k * 0.004); x.setLineDash([]);
  if (G.k === "compass") {
    const [cx, cy] = pt([G.x, G.y]), R = G.r * k; x.globalAlpha = 0.4; x.setLineDash([k * 0.016, k * 0.016]); x.beginPath(); x.arc(cx, cy, R, 0, TAU); x.stroke(); x.setLineDash([]); for (let i = 0; i < 24; i++) { const a = i * TAU / 24, l = i % 6 ? (i % 3 ? 0.014 : 0.026) : 0.045; x.beginPath(); x.moveTo(cx + Math.cos(a) * (R + k * 0.012), cy + Math.sin(a) * (R + k * 0.012)); x.lineTo(cx + Math.cos(a) * (R + k * (0.012 + l)), cy + Math.sin(a) * (R + k * (0.012 + l))); x.stroke(); }
    const a = G.at == null ? -0.9 : G.at, px = cx + Math.cos(a) * R, py = cy + Math.sin(a) * R, hx = (cx + px) / 2 + Math.sin(a) * R * 0.45, hy = (cy + py) / 2 - Math.cos(a) * R * 0.45; x.globalAlpha = 0.75; x.lineWidth = Math.max(1.5, k * 0.012); x.lineCap = "round"; x.beginPath(); x.moveTo(cx, cy); x.lineTo(hx, hy); x.lineTo(px, py); x.stroke(); for (const [u, v, r] of [[hx, hy, 0.02], [cx, cy, 0.009], [px, py, 0.012]]) { x.beginPath(); x.arc(u, v, k * r, 0, TAU); x.fill(); }
  } else {
    const [ax, ay] = pt(G.a), [bx, by] = pt(G.b), l = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / l, uy = (by - ay) / l, w = k * 0.085, nx = uy, ny = -ux; x.globalAlpha = 0.16; x.beginPath(); x.moveTo(ax, ay); x.lineTo(bx, by); x.lineTo(bx - nx * w, by - ny * w); x.lineTo(ax - nx * w, ay - ny * w); x.closePath(); x.fill(); x.globalAlpha = 0.6; x.stroke(); x.lineWidth *= 2; x.beginPath(); x.moveTo(ax, ay); x.lineTo(bx, by); x.stroke(); x.lineWidth /= 2;
    for (let d = 0, i = 0; d <= l; d += k * 0.05, i++) { const h = w * (i % 10 ? (i % 2 ? 0.2 : 0.34) : 0.6); x.beginPath(); x.moveTo(ax + ux * d, ay + uy * d); x.lineTo(ax + ux * d - nx * h, ay + uy * d - ny * h); x.stroke(); }
  } x.restore();
}
