/* stairs.js — every flight of steps in the world, built one way.
 *
 * There were eight ways: boxes knee high behind the arenas' perches, four slabs at a church door, planks at a shack, and at Caer Nod a ramp with steps drawn on it. Now a flight is said in one line (from where, to
 * where, how wide) and comes out with treads somebody could climb: a hand's breadth and a half up and a boot's length on, a lip over each riser, worn in the middle where people walk, and a kerb down either side.
 *
 * What is walked on is one smooth brush over the lips of the treads, so that nothing jolts and a slide goes on being a slide; and it carries the flight itself (brush.stair), from which feet know where each tread
 * really is (anim/stairs.js), and movement.js how fast it can be taken. */
import { L } from "../surfaces.js"; import { shade } from "../mesh.js"; import { makeBrush } from "./brush.js"; import { hash2 } from "../util.js";
const RISE = 0.172;
/** How many risers a height wants. `most`: the steepest of them. */
export const risers = (h, most) => Math.max(1, Math.round(h / (most || RISE)));
/**
 * A flight from the floor at `a` [x, y, z] up to the edge of the landing at `b`, both in the world. S: a Site.
 *  o: { w: width, c: colour, lay, n: risers (or as many as the height wants), wood: planks on two strings and nothing between, kerb: how wide (0: none), deep: how far it goes down under its foot, hung: its underside
 *  follows it, kind }. Gives back the flight.
 */
export function flight(S, a, b, o) {
  const ex = b[0] - a[0], ez = b[2] - a[2], len = Math.hypot(ex, ez) || 1, dx = ex / len, dz = ez / len, n = Math.max(2, o.n || risers(b[1] - a[1])), rise = (b[1] - a[1]) / n, run = len / (n - 1), w = o.w / 2, f = { x: a[0], z: a[2], dx, dz, y0: a[1], rise, run, n, w }, deep = o.deep == null ? 1.2 : o.deep, wood = !!o.wood, kind = o.kind || (wood ? "wood" : "stone"), lay = o.lay == null ? wood ? L.planks : L.ashlar : o.lay, c = o.c, H = b[1] - a[1];
  const P = (s, u, y) => [a[0] + dx * s - dz * u, a[1] + y, a[2] + dz * s + dx * u], prism = (u0, u1, up, props) => { /* from a tread before the first riser to the edge of the landing, and a little into it */ const s0 = -run, s1 = len, end = len + 0.12, low = (s) => (o.hung ? (s + run) / run * rise - deep : -deep), v = [P(s0, u0, low(s0)), P(end, u0, low(s1)), P(end, u1, low(s1)), P(s0, u1, low(s0)), P(s0, u0, up), P(s1, u0, H + up), P(end, u0, H + up), P(s0, u1, up), P(s1, u1, H + up), P(end, u1, H + up)]; S.solids.push(makeBrush(v, [[0, 1, 2, 3], [4, 5, 8, 7], [5, 6, 9, 8], [0, 4, 7, 3], [0, 1, 6, 5, 4], [3, 2, 9, 8, 7], [1, 2, 9, 6]], Object.assign({ kind }, props))); };
  prism(-w, w, 0, { stair: f });
  const yaw = Math.atan2(-dx, -dz), k = o.kerb == null ? wood ? 0.09 : Math.min(0.3, o.w * 0.09) : o.kerb, lip = wood ? 0.035 : 0.04, thick = wood ? 0.055 : 0.07;
  /* the site's own room, laid along the flight: u is to the right going up, and v is -s */
  const room = (s) => { const p = P(s, 0, 0); S.go(p[0], p[2], yaw, a[1]); return S.g.on(lay); };
  for (let i = 0; i < n; i++) {
    const last = i === n - 1, y = (i + 1) * rise + (last ? 0.004 : 0), g = room(i * run), tone = 0.94 + hash2(i, Math.round(a[0] * 7 + a[2]), 77) * 0.12, col = shade(c, tone), d = last ? 0.12 : run, low = o.hung ? y - deep : -deep, W = w - (wood ? 0.02 : 0), worn = Math.min(0.42 * W, 0.7);
    // the tread: paler and a finger lower where everybody has trodden
    const dip = wood ? 0.006 : 0.014, base = y - thick - dip, cuts = [-W, -worn - 0.16, -worn * 0.6, worn * 0.6, worn + 0.16, W], h = [y, y, y - dip, y - dip, y, y];
    for (let q = 0; q < 5; q++) { const mid = q === 2, t = mid ? shade(col, 1.07) : q === 0 || q === 4 ? shade(col, 0.95) : col; g.quad([cuts[q], h[q], lip], [cuts[q + 1], h[q + 1], lip], [cuts[q + 1], h[q + 1], -d - 0.01], [cuts[q], h[q], -d - 0.01], t); g.quad([cuts[q], base, lip], [cuts[q + 1], base, lip], [cuts[q + 1], h[q + 1], lip], [cuts[q], h[q], lip], shade(t, 0.9)); }
    g.quad([-W, base, -0.02], [W, base, -0.02], [W, base, lip], [-W, base, lip], shade(col, 0.55)); // under the lip
    if (wood) { g.quad([W, base, lip], [-W, base, lip], [-W, base, -d], [W, base, -d], shade(col, 0.6)); if (o.shut) g.quad([-W, y - rise, 0], [W, y - rise, 0], [W, base, 0], [-W, base, 0], shade(col, 0.62)); continue; }
    g.quad([-W, y - rise - (i ? 0 : 0.3), 0], [W, y - rise - (i ? 0 : 0.3), 0], [W, base, 0], [-W, base, 0], shade(col, 0.74));
    if (!k) for (const e of [-1, 1]) { const A = [e * w, low, 0], B = [e * w, low, -d], C = [e * w, y, -d], D = [e * w, y, 0]; if (e > 0) g.quad(A, B, C, D, shade(col, 0.86)); else g.quad(B, A, D, C, shade(col, 0.86)); }
    if (o.hung) g.quad([W, low, 0], [-W, low, 0], [-W, low, -d], [W, low, -d], shade(col, 0.6));
  }
  // the kerbs, or the two planks it is all let into
  if (k) { const up = wood ? 0.03 : 0.13, steps = Math.max(1, Math.ceil(len / 6)), kc = shade(c, wood ? 0.72 : 1.05); for (const e of [-1, 1]) { const u0 = e > 0 ? w : -w - k, u1 = u0 + k; if (!wood) prism(e > 0 ? w : -w - k, e > 0 ? w + k : -w, up, {});
    for (let i = 0; i < steps; i++) { const s0 = -run + (len + run + 0.12) * i / steps, s1 = -run + (len + run + 0.12) * (i + 1) / steps, y0 = Math.min(H, (s0 + run) / run * rise) + up, y1 = Math.min(H, (s1 + run) / run * rise) + up, b0 = o.hung ? y0 - deep - up : wood ? y0 - 0.3 : -deep, b1 = o.hung ? y1 - deep - up : wood ? y1 - 0.3 : -deep, g = room((s0 + s1) / 2), z0 = (s1 - s0) / 2, z1 = -z0; g.quad([u0, y0, z0], [u1, y0, z0], [u1, y1, z1], [u0, y1, z1], kc); g.quad([u1, b0, z0], [u1, b1, z1], [u1, y1, z1], [u1, y0, z0], shade(kc, 0.86)); g.quad([u0, b1, z1], [u0, b0, z0], [u0, y0, z0], [u0, y1, z1], shade(kc, 0.86)); if (!i) g.quad([u0, b0, z0], [u1, b0, z0], [u1, y0, z0], [u0, y0, z0], shade(kc, 0.92)); if (i === steps - 1) g.quad([u1, b1, z1], [u0, b1, z1], [u0, y1, z1], [u1, y1, z1], shade(kc, 0.92)); if (o.hung) g.quad([u1, b0, z0], [u0, b0, z0], [u0, b1, z1], [u1, b1, z1], shade(kc, 0.6)); } } }
  return f;
}
/** The same in the site's own room as it stands (S.go): from the ground at (u0, v0) up to the edge of a floor `y` over it at (u1, v1). The site is left as it was. How high the ground is at the foot is asked, unless o.y0 says. */
export function up(S, u0, v0, u1, v1, y, o) {
  const x = S.x, z = S.z, a = S.a, h = S.y, p = S.world(u0, v0), q = S.world(u1, v1), y0 = o.y0 == null ? S.H(p[0], p[1]) : h + o.y0; const f = h + y - y0 > 0.1 ? flight(S, [p[0], y0, p[1]], [q[0], h + y, q[1]], o) : null; S.go(x, z, a, h); return f;
}
