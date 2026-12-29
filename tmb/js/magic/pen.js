/* pen.js — the way a hand goes round a page.
 *
 * A circle is a sentence and is written like one: the sigil, the signs about it, and the ring that closes it (MAGIC.md, section 5). It used to come up whole, like a stamp, in front of somebody with an arm out. Now it is drawn, and three
 * things have to agree about where the pen is at any moment: the arm that holds it (pose.js), the light it leaves (magicfx.js) and how long it takes (hero.js). So they all ask this. Pure. */
import { laid, roundOf } from "./hand.js"; import { firstOf } from "./compile.js";
const LIFT = 0.35; /* off the page, it goes three times as fast */ const known = new WeakMap(), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Every stroke in the order it is written, each with when it begins and ends, 0..1. The ring that reaches is written whole before anything else, for nothing opens over there until it has; then the smallest rings first and the one round everything last: that is the full stop. */
export function route(page) {
  let r = known.get(page); if (r && r.n === page.marks.length) return r; const first = firstOf(page), others = page.marks.filter((m) => !first.includes(m)), rings = others.filter((m) => m.k === "ring").sort((a, b) => a.r - b.r), rest = others.filter((m) => m.k !== "ring"), sort = (m) => (m.k === "sig" ? 0 : 1), l = []; rest.sort((a, b) => sort(a) - sort(b));
  for (const m of [...first, ...rest, ...rings]) for (const s of m.k === "ring" ? [roundOf(m)] : m.pts ? [m.k === "fig" ? [...m.pts, m.pts[0]] : m.pts] : laid(m)) if (s.length > 1) l.push({ pts: s, sig: m.k === "sig" ? m.id : null, long: s.reduce((a, p, i) => a + (i ? dist(p, s[i - 1]) : 0), 0) });
  let t = 0, at = null; for (const s of l) { if (at) t += dist(at, s.pts[0]) * LIFT; s.u0 = t; t += s.long; s.u1 = t; at = s.pts[s.pts.length - 1]; } for (const s of l) { s.u0 /= t || 1; s.u1 /= t || 1; } r = { l, long: t, n: page.marks.length }; known.set(page, r); return r;
}
/** Where the pen is at u: [x, y, is it on the page], in the page's own measure, y down. */
export function penAt(r, u) {
  let was = null; for (const s of r.l) { if (u < s.u0) { const a = was ? was.pts[was.pts.length - 1] : s.pts[0], b = s.pts[0], k = was ? (u - was.u1) / Math.max(1e-6, s.u0 - was.u1) : 1; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, false]; }
    if (u <= s.u1) { let d = (u - s.u0) / Math.max(1e-6, s.u1 - s.u0) * s.long; for (let i = 1; i < s.pts.length; i++) { const a = s.pts[i - 1], b = s.pts[i], l = dist(a, b); if (d <= l) return [a[0] + (b[0] - a[0]) * d / (l || 1), a[1] + (b[1] - a[1]) * d / (l || 1), true]; d -= l; } } was = s; }
  const e = was ? was.pts[was.pts.length - 1] : [0, 0]; return [e[0], e[1], false];
}
/** How many seconds a practised hand is about it. */
export const secs = (page) => Math.max(0.5, Math.min(1.35, 0.32 + route(page).long * 0.062));
