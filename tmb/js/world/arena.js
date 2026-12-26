/* arena.js — the ground a great thing is fought on.
 *
 * A Blade used to stand in a flat ring and a den's leader in a yard, and a flat yard has one way to fight in it. So round each there are stones now, and each kind of stone is somebody's:
 *   perch   steps up the back, a floor three and a half metres up and a wall to the waist: for whoever throws things. Nobody need jump to get there
 *   cleft   two slabs with a gap that legs can cross: kick up between them, stick to either, launch off
 *   run     a long wall, for riding, and for putting between you and a breath
 *   needle  ten metres of stone that goes up in steps too tall to walk, with an arm out of the top: something to climb, to throw a line round, and to come down from
 *   hump    a back to slide off, whichever side you are on
 *   cover   two low blocks, for getting behind in a hurry
 * What can be used that way has a line of light in it (the lessons' rule: what is lit is for you, memory.js).
 *
 * At a Blade they are the ground's own. The swords were driven in, and the ground stood up; it has not sat down since. In a den they were there first, and that is why somebody that size chose it.
 *
 * They keep out of the way: of the middle, of the road in, of anything a place already has. In a den that has no room for one, there is not one. tools/arenas.mjs walks, kicks and climbs every kind, and looks at every place that has them. */
import { L } from "../surfaces.js"; import { shade } from "../mesh.js"; import { makeBrush } from "./brush.js"; import { TAU } from "../util.js";

/** How far each reaches, as circles in its own metres: [across, towards the middle, radius]. */
export const REACH = { perch: [[0.6, -0.8, 3.7]], cleft: [[0, 0, 3.7]], run: [[-3.8, 0, 2], [0, 0, 2], [3.8, 0, 2]], needle: [[0.6, 0.2, 3.4]], hump: [[0, -2.6, 3], [0, 2.6, 3]], cover: [[0, 0, 2.6]] };
const DEEP = -2.6, makeWedge = (v) => makeBrush(v, [[0, 1, 2, 3], [0, 1, 5, 4], [3, 2, 5, 4], [0, 3, 4], [1, 2, 5]], { kind: "stone" });
/* A block of the place's own rock: square where you touch it, chipped where you do not, and paler towards the top. */
function rock(S, o, x0, y1, z0, x1, z1, rnd, y0) { const c = shade(o.col, 0.88 + rnd() * 0.2), b = y0 == null ? DEEP : y0; S.box(x0, b, z0, x1, y1, z1, c, o.lay, true, 0.09); if (y0 != null) return; const g = S.g, n = 1 + Math.floor(rnd() * 3);
  for (let i = 0; i < n; i++) { const e = rnd() * 4 | 0, t = rnd(), u = e < 2 ? x0 + (x1 - x0) * t : e === 2 ? Math.min(x0, x1) : Math.max(x0, x1), v = e === 0 ? z0 : e === 1 ? z1 : z0 + (z1 - z0) * t, s = 0.18 + rnd() * 0.34; g.on(L.rock).ball(u, 0.03, v, s, s * 0.6, s * 0.75, shade(c, 0.8 + rnd() * 0.15), 7); } // what came off it, lying where it fell
  if (o.moss !== false && y1 > 1) for (let i = 0; i < 2; i++) { const u = x0 + (x1 - x0) * (0.15 + rnd() * 0.7), v = rnd() < 0.5 ? z0 : z1, w = 0.3 + rnd() * 0.5; g.on(L.grass).ball(u, y1 - 0.02, v, Math.min(w, Math.abs(x1 - x0) * 0.45), 0.07, 0.2, o.moss || [0.2, 0.3, 0.11], 8); } }
const lit = (S, o, x0, y0, z0, x1, y1, z1) => S.g.on(0).set(0.8).box(x0, y0, z0, x1, y1, z1, o.glow).set(0);
export const MAKE = {
  perch(S, o, rnd) {
    const h = 3.6; rock(S, o, -1.9, h, -1.6, 1.9, 1.6, rnd); for (let i = 0; i < 8; i++) rock(S, o, 3.05 - i * 0.55 - 0.55, 0.4 * (i + 1), -3.1, 3.05 - i * 0.55 + (i ? 0.02 : 0), -1.6, rnd, DEEP + 0.01 * i); rock(S, o, -1.9, h, -3.1, 3.05 - 4.4, -1.6, rnd);
    rock(S, o, -1.9, h + 0.85, 1.3, -0.35, 1.6, rnd, h - 0.2); rock(S, o, 0.35, h + 0.85, 1.3, 1.9, 1.6, rnd, h - 0.2); lit(S, o, -1.9, h - 0.34, 1.6, 1.9, h - 0.28, 1.63);
  },
  cleft(S, o, rnd) {
    for (const s of [-1, 1]) { rock(S, o, s * 1.3, 8.4 - (s > 0 ? 1.3 : 0), -2.5, s * 2.2, 2.5, rnd); for (let i = 0; i < 3; i++) lit(S, o, s * 1.3 - s * 0.02, 1.5 + i * 2, -1.5 + (i % 2) * 1.6, s * 1.3, 1.58 + i * 2, 0 + (i % 2) * 1.6); }
    rock(S, o, -1.35, 5.2, -2.5, 1.35, -1.5, rnd, 4.7); // half way there is something to stand on, for whoever ran out of legs
  },
  run(S, o, rnd) { for (let i = 0; i < 4; i++) rock(S, o, -5.6 + i * 2.8, 4.1 + (i % 2) * 0.35, -0.42, -2.8 + i * 2.8 + 0.02, 0.42, rnd); for (const s of [-1, 1]) lit(S, o, -5.2, 2.0, s * 0.42, 5.2, 2.07, s * 0.445); },
  needle(S, o, rnd) {
    rock(S, o, -1.15, 10.4, -1.15, 1.15, 1.15, rnd); rock(S, o, 1.1, 3.8, -1.15, 2.5, 1.15, rnd); rock(S, o, -1.15, 7.3, -2.5, 2.5, -1.13, rnd); rock(S, o, -0.5, 10.4, 1.1, 0.5, 3.3, rnd, 9.9); // round it, each step a climb from the last, and none hangs over another
    lit(S, o, 1.15, 3.68, 1.15, 2.5, 3.74, 1.17); lit(S, o, 2.5, 7.18, -2.5, 2.52, 7.24, -1.15); lit(S, o, -0.5, 10.1, 3.3, 0.5, 10.2, 3.32); S.lamp(0, 9.6, 3, 9);
  },
  hump(S, o, rnd) {
    const w = 2.3, l = 4.9, h = 1.75, c = shade(o.col, 0.95 + rnd() * 0.1), g = S.g.on(o.lay); g.quad([-w, 0, l], [w, 0, l], [w, h, 0], [-w, h, 0], c); g.quad([w, 0, -l], [-w, 0, -l], [-w, h, 0], [w, h, 0], c); g.quad([-w, 0, l], [-w, h, 0], [-w, DEEP, 0], [-w, DEEP, l], shade(c, 0.8)).quad([-w, h, 0], [-w, 0, -l], [-w, DEEP, -l], [-w, DEEP, 0], shade(c, 0.8)).quad([w, h, 0], [w, 0, l], [w, DEEP, l], [w, DEEP, 0], shade(c, 0.8)).quad([w, 0, -l], [w, h, 0], [w, DEEP, 0], [w, DEEP, -l], shade(c, 0.8));
    lit(S, o, -w, h - 0.02, -0.05, w, h + 0.015, 0.05); const C = Math.cos(S.a), s = Math.sin(S.a), W = (x, y, z) => [S.x + x * C + z * s, S.y + y, S.z - x * s + z * C]; S.solids.push(makeWedge([W(-w, 0, -l), W(w, 0, -l), W(w, 0, l), W(-w, 0, l), W(-w, h, 0), W(w, h, 0)]));
  },
  cover(S, o, rnd) { rock(S, o, -2, 1.15, -0.45, -0.4, 0.45, rnd); rock(S, o, 0.5, 1.3, -1.2, 2.1, -0.4, rnd); }
};

/* ---------------- where ---------------- */
const seg = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
/**
 * Stand what there is room for about (c.x, c.z). want: kinds, the most wanted first. o: { col, lay, glow, from, to: how far out, keep: [[x, z, r]], ways: [[[x, z], [x, z], half width]], tip: how uneven the ground may be }.
 * What stood is kept in S.ground: [{ k, x, z, a, y }].
 */
export function ground(S, c, want, o, rnd) {
  const had = S.solids.slice(), out = S.ground || (S.ground = []), circles = (k, x, z, a) => { const C = Math.cos(a), s = Math.sin(a); return REACH[k].map(([u, v, r]) => [x + u * C + v * s, z - u * s + v * C, r]); };
  const free = (q) => {
    for (const [x, z, r] of q) { if (Math.hypot(x - c.x, z - c.z) < o.from - 1 + r * 0.6) return false; for (const b of had) if (b.max[1] > S.H(x, z) + 0.45 && x + r + 0.9 > b.min[0] && x - r - 0.9 < b.max[0] && z + r + 0.9 > b.min[2] && z - r - 0.9 < b.max[2]) return false; for (const s of S.spots) if (Math.hypot(s.x - x, s.z - z) < r + 1.5) return false;
      for (const [X, Z, R] of o.keep || []) if (Math.hypot(X - x, Z - z) < R + r) return false; for (const [A, B, w] of o.ways || []) if (seg(x, z, A, B) < w + r) return false; for (const g of out) for (const [X, Z, R] of circles(g.k, g.x, g.z, g.a)) if (Math.hypot(X - x, Z - z) < R + r + 2.4) return false; // two metres between any two: somebody large has to get through
      let lo = 1e9, hi = -1e9; for (let i = 0; i < 6; i++) { const y = S.H(x + Math.cos(i * 1.047) * r, z + Math.sin(i * 1.047) * r); lo = Math.min(lo, y); hi = Math.max(hi, y); } if (hi - lo > (o.tip || 1.1) || lo < 0.3) return false; } return true; };
  const a0 = rnd() * TAU; want.forEach((k, i) => { for (let t = 0; t < 60; t++) { const a = a0 + i / want.length * TAU + (t % 2 ? -1 : 1) * Math.ceil(t / 2) * 0.21, d = o.from + (o.to - o.from) * ((i * 0.37 + t * 0.29) % 1), x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d, f = Math.atan2(c.x - x, c.z - z) + (k === "hump" ? Math.PI / 2 : 0); if (!free(circles(k, x, z, f))) continue;
    let y = 1e9; for (const [X, Z, r] of circles(k, x, z, f)) for (let j = 0; j < 5; j++) y = Math.min(y, S.H(X + Math.cos(j * 1.26) * r * 0.6, Z + Math.sin(j * 1.26) * r * 0.6)); S.go(x, z, f, y + 0.02); MAKE[k](S, o, rnd); out.push({ k, x, z, a: f, y: y + 0.02 }); break; } }); return out;
}
