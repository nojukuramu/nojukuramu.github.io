/* hand.js — what a hand drew, and the tools that help it.
 *
 * The recogniser (recognize.js) says what a drawing was meant to be. It used to be swapped for a perfect one, and there was a stamp that
 * skipped the drawing altogether, so nobody's page was ever theirs. Now what you drew is what is on the page: a little straighter, a third
 * of the way to what it was meant for, and no more. How near it came is its trueness, `q`, and that is what a page wastes or loses by.
 *
 * What makes a line truer than a hand can is a thing to draw against: a ruler, or a compass. They are laid down and the pen is run along
 * them. They hold the pen; they do not move it.
 *
 * Pure, and the same for the book and for the air. */
import { SIGILS, SIGNS } from "./signs.js"; import { bounds, simplify } from "./recognize.js"; import { clamp, TAU } from "../util.js";

/** How far towards the shape it was meant to be a line is helped, and how near a tool the pen has to be to be held by it. */
export const HELP = 0.35, GRIP = 0.075;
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
/**
 * Strokes on the page that were read as { k, id }: the mark they make. { k, id, x, y, s, q, ink }.
 * q, 0..1, is how true it is after it has been helped: how far your line is from the shape, and how much of the shape you left out.
 */
export function refine(k, id, strokes) {
  const b = bounds(strokes), s = Math.max(b.size / 2, 1e-4), t0 = defOf(k, id).strokes, tb = bounds(t0), ts = tb.size / 2, T = t0.map((l) => l.map((p) => [(p[0] - tb.cx) / ts, (p[1] - tb.cy) / ts])), U = strokes.map((l) => l.map((p) => [(p[0] - b.cx) / s, (p[1] - b.cy) / s]));
  let err = 0, n = 0, miss = 0, m = 0; const ink = U.slice(0, 7).map((l) => simplify(l, 26).map((p) => { const [q] = nearest(p, T); return [r3(p[0] + (q[0] - p[0]) * HELP), r3(p[1] + (q[1] - p[1]) * HELP)]; }));
  for (const l of ink) for (const p of spread(l, 24)) { err += nearest(p, T)[1]; n++; } for (const l of T) for (const p of spread(l, 16)) { miss += nearest(p, ink)[1]; m++; }
  return { k, id, x: b.cx, y: b.cy, s: clamp(s, 0.02, 0.8), q: r3(clamp(1.1 - (err / n * 0.6 + miss / m * 0.4) * 7, 0.1, 1)), ink };
}
/** A closed stroke that ringOf() called a ring: the same, a third rounder, and with your own line kept. */
export function refineRing(ring, stroke) {
  const o = simplify(stroke, 40), R = (p) => Math.hypot(p[0] - ring.x, p[1] - ring.y); let dev = 0; const ink = o.map((p) => { const d = R(p) || 1e-6, to = d + (ring.r - d) * HELP; dev += Math.abs(to - ring.r); return [r3((p[0] - ring.x) / d * to / ring.r), r3((p[1] - ring.y) / d * to / ring.r)]; });
  const e = ink[ink.length - 1], gap = Math.hypot(e[0] - ink[0][0], e[1] - ink[0][1]); ink.push(ink[0].slice()); return { k: "ring", x: ring.x, y: ring.y, r: clamp(ring.r, 0.05, 1.1), q: r3(clamp(1.1 - dev / o.length / ring.r * 8 - Math.max(0, gap - 0.15) * 0.5, 0.15, 0.97)), ink };
}
/** In a word. */
export const trueness = (q) => (q > 0.93 ? "True." : q > 0.8 ? "A good hand." : q > 0.62 ? "It will do." : q > 0.45 ? "Shaky. It may slip." : "Badly drawn. It is not safe.");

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
