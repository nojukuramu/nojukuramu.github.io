/* recognize.js — ink into marks.
 *
 * The $P point-cloud recogniser (Vatavu, Anthony and Wobbrock, 2012), written from the paper: a drawing
 * is a cloud of 32 points, and it is whichever template's cloud it can be matched to most cheaply. A
 * cloud has no stroke order and no direction, so an arrow may be drawn in one line or three, from either
 * end, and is still an arrow. Magic Circles and Magic Sandbox snap a finger to a ring of twelve dots;
 * that cannot say thirty different things, which is why this one is new.
 *
 * Rings are not matched but measured: a closed stroke whose points are all about as far from their
 * middle is a ring, and how nearly equal those distances are is how truly it was drawn.
 *
 * Pure. */

import { SIGILS, SIGNS } from "./signs.js"; import { refine } from "./hand.js";

const N = 32, FIT = 0.9;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const strokeLen = (s) => { let l = 0; for (let i = 1; i < s.length; i++) l += dist(s[i - 1], s[i]); return l; };

/** Spread 32 points along the strokes, evenly by length, the gaps between strokes not counted. */
function resample(strokes) {
  const total = strokes.reduce((a, s) => a + strokeLen(s), 0) || 1e-6, step = total / (N - 1), out = [];
  let acc = 0;
  for (const s of strokes) {
    if (!s.length) continue;
    let prev = s[0];
    if (!out.length) out.push([prev[0], prev[1]]);
    for (let i = 1; i < s.length; i++) {
      let d = dist(prev, s[i]);
      while (acc + d >= step && out.length < N) {
        const t = (step - acc) / d, q = [prev[0] + (s[i][0] - prev[0]) * t, prev[1] + (s[i][1] - prev[1]) * t];
        out.push(q); prev = q; d = dist(prev, s[i]); acc = 0;
      }
      acc += d; prev = s[i];
    }
  }
  const last = strokes[strokes.length - 1], end = last[last.length - 1];
  while (out.length < N) out.push([end[0], end[1]]);
  return out;
}
export function bounds(strokes) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of strokes) for (const p of s) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, size: Math.max(x1 - x0, y1 - y0) };
}
function cloud(strokes) {
  const p = resample(strokes), b = bounds([p]), k = 1 / Math.max(b.size, 1e-6);
  let mx = 0, my = 0;
  for (const q of p) { mx += q[0]; my += q[1]; }
  mx /= N; my /= N;
  return p.map((q) => [(q[0] - mx) * k, (q[1] - my) * k]);
}
function match(a, b, start, best) {
  const used = new Uint8Array(N);
  let sum = 0, i = start;
  do {
    let min = Infinity, at = -1;
    for (let j = 0; j < N; j++) if (!used[j]) { const dx = a[i][0] - b[j][0], dy = a[i][1] - b[j][1], d = dx * dx + dy * dy; if (d < min) { min = d; at = j; } }
    used[at] = 1;
    sum += (1 - ((i - start + N) % N) / N) * Math.sqrt(min);
    if (sum >= best) return best;
    i = (i + 1) % N;
  } while (i !== start);
  return sum;
}
function greedy(a, b) {
  let best = Infinity;
  for (let i = 0; i < N; i += 5) best = Math.min(best, match(a, b, i, best), match(b, a, i, best));
  return best;
}

const TEMPLATES = [];
for (const e in SIGILS) TEMPLATES.push({ k: "sig", id: e, c: cloud(SIGILS[e].strokes), n: SIGILS[e].strokes.length });
for (const s in SIGNS) TEMPLATES.push({ k: "sign", id: s, c: cloud(SIGNS[s].strokes), n: SIGNS[s].strokes.length });

/**
 * What do these strokes say? { k: "sig"|"sign", id, score 0..1, x, y, s } or null.
 * `s` is half the drawing's larger side, the same measure a mark on the page keeps.
 */
export function recognize(strokes, only, fast) {
  const good = strokes.filter((s) => s.length > 1);
  if (!good.length) return null;
  const c = cloud(good), rank = [];
  for (const t of TEMPLATES) { if (only && only !== t.k) continue; rank.push([greedy(c, t.c), t]); }
  rank.sort((a, b) => a[0] - b[0]);
  // a cloud does not know that a leaning triangle is a triangle. Of the likeliest few, the one that fits best once it has been leaned to suit (hand.js) is what was meant
  if (!fast && rank.length > 1) { const l = rank.slice(0, 5).filter((q) => q[0] < rank[0][0] * 1.7 + 0.2); if (l.length > 1) { for (const q of l) q[2] = q[0] / 3.6 + (1 - refine(q[1].k, q[1].id, good).q) * FIT; l.sort((a, b) => a[2] - b[2]); rank.splice(0, l.length, ...l); } }
  const [d, t] = rank[0], score = Math.max(0, 1 - d / 3.6);
  if (score < 0.28) return null; // a rough one is still read: what it costs to be rough is the page's business (hand.js)
  const b = bounds(good);
  return { k: t.k, id: t.id, score, next: rank[1] && rank[1][1].id, x: b.cx, y: b.cy, s: b.size / 2 };
}

/** One line with nothing to it: the shaft of an arrow, the bar of a wall. Never a mark by itself, always the start of one. */
export function lone(strokes) { if (strokes.length !== 1) return false; const s = strokes[0], a = s[0], b = s[s.length - 1], d = dist(a, b); let off = 0; for (const p of s) off = Math.max(off, Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / (d || 1)); return d > strokeLen(s) * 0.86 && off < d * 0.14; }
/**
 * People draw a star and an arrow in one breath. Where do the marks begin and end? Every way of cutting the strokes, in the
 * order they were made, is tried, and the one that reads best by the length of its ink is kept: [[stroke, ...], ...].
 */
export function split(strokes) {
  const n = strokes.length; if (n < 2 || n > 9) return [strokes];
  const L = strokes.map(strokeLen), all = L.reduce((a, b) => a + b, 0) || 1, best = [{ v: 0, g: [] }];
  for (let j = 1; j <= n; j++) {
    for (let i = Math.max(0, j - 5); i < j; i++) {
      if (!best[i]) continue; const g = strokes.slice(i, j); if (lone(g)) continue;
      const r = recognize(g, null, true), len = L.slice(i, j).reduce((a, b) => a + b, 0), v = best[i].v + (r ? r.score : 0.1) * len / all - (i ? 0.07 : 0);
      if (!best[j] || v > best[j].v) best[j] = { v, g: [...best[i].g, g] };
    }
  }
  return best[n] ? best[n].g : [strokes];
}

/** Is one stroke a ring? { x, y, r, q } with q its trueness 0..1, or null. `gap` tells how open an almost-ring is. */
export function ringOf(stroke, minR) {
  if (stroke.length < 6) return null; // a quick finger leaves few points
  const p = resample([stroke]), b = bounds([p]);
  if (b.size / 2 < (minR || 0) || Math.min(b.w, b.h) < b.size * 0.62) return null;
  // the best centre is the middle of the box nudged to the mean: a hand slows down on one side
  let r = 0; const cx = b.cx, cy = b.cy;
  for (const q of p) r += Math.hypot(q[0] - cx, q[1] - cy);
  r /= N;
  let dev = 0, turn = 0, corner = 0;
  for (const q of p) dev += Math.abs(Math.hypot(q[0] - cx, q[1] - cy) - r);
  dev /= N * r;
  for (let i = 1; i < N; i++) { let d = Math.atan2(p[i][1] - cy, p[i][0] - cx) - Math.atan2(p[i - 1][1] - cy, p[i - 1][0] - cx); if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; turn += d; }
  for (let i = 2; i < N - 2; i++) { const a = Math.atan2(p[i][1] - p[i - 2][1], p[i][0] - p[i - 2][0]), c = Math.atan2(p[i + 2][1] - p[i][1], p[i + 2][0] - p[i][0]); let d = Math.abs(a - c); if (d > Math.PI) d = TAU - d; corner = Math.max(corner, d); }
  const gap = dist(p[0], p[N - 1]) / r;
  if (dev > 0.18 || Math.abs(turn) < 4.9 || corner > 1.35) return null;
  return { x: cx, y: cy, r, q: Math.max(0.15, Math.min(1, 1.12 - dev * 6 - Math.max(0, gap - 0.15) * 0.5)), gap, closed: gap < 0.75 };
}
const TAU = Math.PI * 2;

/** A freehand line made light enough to keep: evenly spaced points, at most `n`. */
export function simplify(stroke, n) {
  const total = strokeLen(stroke), step = total / (n - 1), out = [stroke[0].slice()];
  let acc = 0;
  for (let i = 1; i < stroke.length; i++) { acc += dist(stroke[i - 1], stroke[i]); if (acc >= step) { out.push(stroke[i].slice()); acc = 0; } }
  const e = stroke[stroke.length - 1];
  if (dist(out[out.length - 1], e) > step * 0.3) out.push(e.slice());
  return out.map((p) => [Math.round(p[0] * 1000) / 1000, Math.round(p[1] * 1000) / 1000]);
}
