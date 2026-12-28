/* stairs.js — a flight of stairs as a body knows it: where the treads are, how many go in a stride, and the whole of a body going up or down them.
 *
 * step.js puts the feet of any movement on whatever ground there is, and on stairs that made a run with its feet corrected. A stair is not rough ground. It is the one floor that says where every foot
 * goes, so here it is the treads that come first and the body is hung on them:
 *   feet     each step is from one tread to another, one, two, three or four on, and is where it is because of how far the body has come and not of how long it has been. So whatever the speed, a foot that is
 *            down is down on its tread and does not slide. It goes up over the lip in front of it before it goes on. Going up the ball of the foot lands and the heel follows; going down the toes reach first
 *   hips     as high as the leg that stands can push them and no higher; low enough, going down, for the leg that reaches; over the foot that has the weight, and lower on the side that has none
 *   back     into the climb, the more the longer the stride; upright going down. The shoulders turn against the hips, and the head against both, so that the eyes go straight on
 *   arms     each with the other side's leg: hardly at all a tread at a time, driven from the shoulder three at a time, and held out from the sides for balance going down
 * All of it is measured in legs, so a child, a man and a troll each do it as somebody that size would. anatomy.js has the last word on every joint, as it has on everything.
 *
 * A flight: { x, z: the middle of the foot of its first riser; dx, dz: which way is up it; y0; rise, run; n: how many risers; w: half its width }. world/stairs.js builds them and hangs one on each brush
 * (brush.stair). What is walked on is the straight line over the lips of the treads, so nobody is jolted; what is stood on is the tread, a little under it, and treadAt says where that is.
 *
 * Pure: no three.js. Its share of the bones is taken and given back by degrees (S.w), so whatever comes before a stair or after it, or in the middle of one, runs into it and out of it. */
import { rot, inv, times, legsOf } from "./step.js"; const { sqrt, abs, min, max, hypot, sin, cos, exp, floor, round, PI } = Math, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** How far up a flight a point is, in metres along the ground from its first riser. */
export const along = (f, x, z) => (x - f.x) * f.dx + (z - f.z) * f.dz;
/** The height of the tread at a point: NaN when it is not on the flight. */
export function treadAt(f, x, z) { const s = along(f, x, z), a = (z - f.z) * f.dx - (x - f.x) * f.dz; if (abs(a) > f.w + 0.06 || s < -0.001 || s > (f.n - 1) * f.run + 0.001) return NaN; return f.y0 + min(f.n, floor(s / f.run + 1e-6) + 1) * f.rise; }
/** How many treads a stride takes for somebody who wants to go that fast: every one at a walk; two at a time at a run and three at a sprint, on stairs of an ordinary size; on steep ones fewer. */
export function skips(f, ask) { const [far, high] = ask < 3 ? [0.62, 0.21] : ask < 6.3 ? [1.25, 0.41] : [1.95, 0.6]; return max(1, min(floor(far / f.run + 0.02), floor(high / f.rise + 0.02))); }
/** And so how fast they go: treads in a stride, times how long a tread is, times how fast legs can do it. up: over 0 is up. */
export function pace(f, ask, up) { return min(ask, skips(f, ask) * f.run * (ask < 3 ? 3.1 : ask < 6.3 ? 4.2 : 4.5) * (up < 0 ? 1.14 : 1)); }

/* ---------------- the body ---------------- */
const Q = () => ({ x: 0, y: 0, z: 0, w: 1 }), V = () => [0, 0, 0], qa = Q(), qb = Q(), qh = Q(), qk = Q(), TR = { fraction: 1, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, startsolid: false, allsolid: false, brush: null }, u = V(), h = V(), k = V();
let W = null; export const setWorld = (w) => { W = w; };
const HIPS = 0, SPINE = 1, CHEST = 2, NECK = 3, HEAD = 4, ARM = [5, 8], FORE = [6, 9]; /* pose.js's bones (people.js, B); legs 0 is the left */
const foot = () => ({ s0: 0, a0: 0, y0: 0, s1: 0, a1: 0, y1: 0, i: 0, lift: 0, land: 0, down: true, heel: 0, s: 0, a: 0, y: 0, load: 0 });
/** The flight under a point, or a little way on from it. */
function find(x, y, z, vx, vz) { if (!W) return null; for (const e of [0, 0.4, 0.8, 1.3]) { W.ray(x + vx * e, y + 0.75, z + vz * e, x + vx * e, y - 1.1, z + vz * e, TR); if (!TR.startsolid && TR.fraction < 1 && TR.brush && TR.brush.stair) return TR.brush.stair; } return null; }
/* Where the foot of step i is put: how far up, and how high. A tread's own height where there is one, and before the first and after the last the floor there is. */
function spot(f, i, dir, a, len, o) {
  const deep = f.run, s = (i + clamp(dir > 0 ? 0.36 : 0.52, len * 0.42 / deep, 1 - len * 0.2 / deep || 0.5)) * deep; o.s = s; if (i >= 0 && i < f.n - 1) { o.y = f.y0 + (i + 1) * f.rise; return o; }
  o.y = i < 0 ? f.y0 : f.y0 + f.n * f.rise; if (W) { const x = f.x + f.dx * s - f.dz * a, z = f.z + f.dz * s + f.dx * a; W.ray(x, o.y + 0.5, z, x, o.y - 0.7, z, TR); if (!TR.startsolid && TR.fraction < 1) o.y = TR.brush && TR.brush.stair === f ? o.y : TR.y; } return o;
}
const at = { s: 0, y: 0 };
/* The least number of treads that does not want faster legs than it has, and no more than it can reach. */
function count(f, v, leg, was) { const most = max(1, min(3, floor(0.95 * leg / f.rise), floor(2.3 * leg / f.run))), quick = 1 / sqrt(max(0.4, min(1.6, leg / 0.86))); let n = 1; while (n < most && v / (n * f.run) > (n === 1 ? 3.75 : n === 2 ? 4.95 : 9) * quick * (n < was ? 0.965 : 1)) n++; return n; }

/**
 * After step.js, before the joints are held to what they can do.
 *  want: is it on its feet and going somewhere?  B: { vx, vz }, how fast it goes over the ground.  o: { arms: how much of the arms is free (0..1), crouch, f: how much of it is a woman's (manner.js), body: is this one of pose.js's? }
 *  S is what it remembers, made at the first asking. Gives back S.
 */
export function climb(F, A, S, want, B, dt, o) {
  if (!S) S = { w: 0, f: null, dir: 1, n: 1, p: 0, off: 0, feet: [foot(), foot()], live: false, look: 0, m: 0, hit: 0, last: 0, count: 0, lean: 0 };
  const L = legsOf(A), r = F.root, scale = F.scale || 1, leg = (L[0].l1 + L[0].l2) * scale, speed = hypot(B.vx, B.vz), R = r.quaternion; S.hit = 0;
  // is there a stair, and is it being gone up or down and not across?
  let on = false; if (want && speed > 0.4 && dt > 0) {
    const X = B.vx / speed, Z = B.vz / speed; if (!S.live || !S.f) S.f = find(r.position.x, r.position.y, r.position.z, X, Z); const f = S.f;
    if (f) { const s = along(f, r.position.x, r.position.z), a = (r.position.z - f.z) * f.dx - (r.position.x - f.x) * f.dz, up = X * f.dx + Z * f.dz, dir = up < 0 ? -1 : 1, top = (f.n - 1) * f.run, line = f.y0 + clamp(s / f.run + 1, 0, f.n) * f.rise; rot(R, 0, 0, -1, u); const faces = u[0] * X + u[2] * Z;
      const D = max(1, S.live ? S.n : count(f, speed, leg, 0)) * f.run, near = clamp(D * 1.15 + 0.1, 0.5, 1.4) /* a stride before the first of them it is already measured for them */, before = dir > 0 ? -s : s - top, after = dir > 0 ? s - top : -s; on = abs(up) > 0.66 && faces > 0.55 && abs(a) < f.w + 0.35 && before < near && after < (dir > 0 ? 0 : 0.12 * D) && abs(r.position.y - line) < 0.95 * max(1, scale); if (S.live && dir !== S.dir) S.live = false; if (!S.live) S.dir = dir; }
  }
  S.seen = !!S.f; if (!on && S.w < 0.01) { S.w = 0; S.live = false; S.f = null; return S; } S.w += ((on ? 1 : 0) - S.w) * (1 - exp(-dt * (on ? 13 : 11))); if (on && S.w > 0.985) S.w = 1;
  const f = S.f; if (!f) { S.w = 0; return S; } const dir = S.dir, p = along(f, r.position.x, r.position.z) * dir, across = (r.position.z - f.z) * f.dx - (r.position.x - f.x) * f.dz, v = max(0.2, abs(B.vx * f.dx + B.vz * f.dz)), drift = clamp((B.vz * f.dx - B.vx * f.dz) / v, -0.8, 0.8); /* sideways for every metre up */
  const bf = L[0].f != null ? 0.115 * leg : 0, ankle = max(0.02, L[0].rest[1]) * scale, len = 0.29 * leg, wide = max(abs(L[0].rest[0]), abs(L[1].rest[0])) * scale * 0.86 * (1 - 0.28 * (o.f || 0)), H0 = F.bones[0], rest = H0.userData && H0.userData.rest || H0.position;
  /* to the figure's own room and back */
  rot(R, 1, 0, 0, u); const rs = u[0] * f.dx + u[2] * f.dz, ra = u[0] * -f.dz + u[2] * f.dx, right = ra > 0 ? 1 : -1; // which way across the stair its right hand is
  const local = (s, a, y, out) => { const x = f.x + f.dx * s - f.dz * a - r.position.x, z = f.z + f.dz * s + f.dx * a - r.position.z; inv(R, x, y - r.position.y, z, out); out[0] /= scale; out[1] /= scale; out[2] /= scale; return out; };
  const n = count(f, v, leg, S.live ? S.n : 0), D = n * f.run, duty = n === 1 ? (v / f.run < 3.3 ? 0.62 : 0.54) : n === 2 ? 0.46 : 0.37;
  /* How far in front of the hips a foot comes down and how far behind them it leaves. Going up, what is behind is below as well, and soon out of reach, so most of a stride is in front, where the knee is bent for it; going down it is what is in front that is far. */
  const back = dir > 0 ? min(duty * D, 0.3 * leg) : min(duty * D * 1.1, 0.46 * leg), lead = dir > 0 ? min(2 * duty * D - back, (0.34 + 0.06 * n) * leg) : min(duty * D * 0.9, 0.27 * leg), stand = lead + back;
  const place = (q, j, i) => { spot(f, dir > 0 ? i : -i - 1, dir, across, len, at); q.i = i; q.s1 = at.s * dir; q.y1 = at.y + ankle; q.land = q.s1 - lead; q.a1 = beside(q, j); }, beside = (q, j) => across + clamp(drift * (max(0, q.land - p) + lead), -0.7 * leg, 0.7 * leg) /* in front of it the way it is going, and not the way the stair is */ + (j ? 1 : -1) * right * wide * (n > 2 ? 0.7 : 0.88);
  /* i counts steps the way it is going, so that both ways are up: going down, tread i is tread -i - 1 */
  if (!S.live) { // from wherever its feet are: the one in front goes on to the first tread it can, and the other after it
    S.live = true; S.n = n; S.off = S.offV = 0; S.fresh = true; const W0 = [V(), V()]; for (let j = 0; j < 2; j++) { ankleOf(F, L[j], H0, W0[j]); rot(R, W0[j][0] * scale, W0[j][1] * scale, W0[j][2] * scale, u); const x = r.position.x + u[0], z = r.position.z + u[2], q = S.feet[j]; q.s0 = q.s = along(f, x, z) * dir; q.a0 = q.a = (z - f.z) * f.dx - (x - f.x) * f.dz; q.y0 = q.y = r.position.y + u[1]; q.heel = 0; q.down = true; }
    const j = S.feet[0].s > S.feet[1].s ? 0 : 1, q = S.feet[j], e = S.feet[1 - j]; let i = floor((p + lead + 0.3 * D) / f.run); if (dir > 0 && i < 0 && i > -n) i = max(i, p + lead + 0.75 * D > 0 ? 0 : i); place(q, j, i); if (q.land < p + 0.24 * D) place(q, j, i + max(1, round(n / 2))); q.lift = p; q.down = false; place(e, 1 - j, q.i + n); e.lift = clamp(e.s0 + back, p, max(p, e.land - 0.5 * D)); S.last = p; }
  /* each foot: down until the body has gone as far past it as a leg goes, then over to the next */
  for (let j = 0; j < 2; j++) { const q = S.feet[j], e = S.feet[1 - j];
    for (let g = 0; g < 4 && p >= q.land; g++) { q.s0 = q.s1; q.a0 = q.a1; q.y0 = q.y1; q.down = true; S.hit = j ? 1 : -1; S.last = q.land; S.which = j; S.count++; S.n = n; place(q, j, max(e.i, q.i) + n); q.stood = stand; q.lift = min(q.s0 + back, q.land - 0.3 * D); }
    if (p < q.lift && abs((q.s0 - p) * dir * rs + (q.a0 - across) * ra) > wide + 0.2 * leg) { q.lift = p; q.land = max(q.land, p + 0.4 * D); } // left standing out to the side by a turn: it is picked up at once
    if (p < q.lift) { // down
      if (!q.down) q.down = true; const late = 1 - clamp((q.lift - p) / max(0.01, q.stood || stand), 0, 1); q.t = late;
      const up = (0.34 + 0.1 * n) * smooth(0.52, 1, late), first = dir < 0 ? 0.36 * (1 - smooth(0, 0.24, late)) : 0.1 * (1 - smooth(0, 0.2, late)); q.heel = max(up, first); q.s = q.s0; q.a = q.a0; q.y = q.y0; q.load = smooth(0, 0.22, late) * (1 - smooth(0.72, 1, late));
    } else { q.down = false; const t = clamp((p - q.lift) / max(0.01, q.land - q.lift), 0, 1); q.t = t; q.load = 0;
      // up first and then along when the next is higher; along first and then down when it is lower: never through the lip that is between
      const go = dir > 0 ? smooth(0.06, 0.97, t) : 1 - pow(1 - smooth(0, 1, t), 1.25), high = dir > 0 ? 1 - pow(1 - t, 2.1) : pow(t, 1.9), clear = (0.045 + 0.022 * n) * leg + 0.02; q.s = q.s0 + (q.s1 - q.s0) * go; q.a1 += (beside(q, j) - q.a1) * (1 - smooth(0.55, 0.9, t)); /* a body that is turning has gone somewhere else by then: until it is nearly down, a foot goes on being put under it */ q.a = q.a0 + (q.a1 - q.a0) * smooth(0, 1, t); q.y = q.y0 + (q.y1 - q.y0) * high + 4 * clear * t * (1 - t) * (1 - 0.35 * t);
      { const lip = f.y0 + (clamp(floor((q.s * dir + (dir > 0 ? len * 0.62 : len * 0.12)) / f.run) + 1, 0, f.n)) * f.rise + ankle + 0.012 * leg; const m = smooth(0, 0.16, t) * (1 - smooth(0.9, 1, t)); if (q.y < lip && lip - q.y < (n + 0.6) * f.rise) q.y += (lip - q.y) * m; } // whatever is under the toes is gone over
      const off = 0.34 + 0.1 * n, to = dir < 0 ? 0.36 : 0.1; q.heel = off * (1 - smooth(0, 0.34, t)) - 0.16 * sin(PI * clamp((t - 0.2) / 0.7, 0, 1)) + to * smooth(0.72, 1, t); } }
  // for the ears, and for the run that comes after: which foot is down, and how long since
  { const b = S.feet[1 - (S.which || 0)], t = clamp((p - S.last) / max(0.05, b.land - S.last), 0, 0.98); S.phase = ((S.which ? 0.5 : 0) + t * 0.5) % 1; S.low = (t + 0.03) % 1; /* and since the hips were lowest */ }

  /* ---------------- hips ---------------- */
  const [l, m] = S.feet, reach = leg * 0.985, s = p * dir, line = f.y0 + clamp((s / f.run + 0.5), 0, f.n) * f.rise, tall = rest.y * scale; let hipY = line + tall * (o.crouch ? 0.76 : 1) - leg * (dir > 0 ? 0.035 + 0.015 * n : 0.04 + 0.02 * n);
  for (const q of S.feet) { const weigh = q.down ? 1 : q.t > 0.5 ? smooth(0.55, 1, q.t) : 1 - smooth(0, 0.3, q.t); if (weigh < 0.001) continue; const a = q.heel, back = bf * (1 - cos(a)) + ankle * sin(a), lift = bf * sin(a) + ankle * (cos(a) - 1), gap = q.s - p + back, y = q.y + lift + sqrt(max(0.04 * reach * reach, reach * reach - gap * gap)) + (tall - hipOver(L[0]) * scale); if (y < hipY) hipY += (y - hipY) * weigh; }
  { const ph = S.phase * 2 % 1; hipY += (n > 1 ? 0.022 * n : 0.01) * leg * sin((ph - 0.22) * 2 * PI) * (o.crouch ? 0.4 : 1); }
  { const to = hipY - line; if (S.fresh) { S.off = H0.position.y * scale + r.position.y - line; S.fresh = false; } /* a weight on two springs, and not a lift: what it is told to do it begins to do, and it leaves off by degrees */ const e = exp(-dt * 25), d = S.off - to, c = ((S.offV || 0) + 25 * d) * dt; S.offV = ((S.offV || 0) - 25 * c) * e; S.off = to + (d + c) * e; }
  const w = S.w, side = clamp((m.load - l.load), -1, 1); S.m += (clamp((m.s - l.s) / max(0.2, 1.15 * D), -1, 1) - S.m) * (1 - exp(-dt * 26)); S.sway = (S.sway || 0) + (side - (S.sway || 0)) * (1 - exp(-dt * 12)); S.long = (S.long || n) + (n - (S.long || n)) * (1 - exp(-dt * 7)); const N = S.long - 1, M = S.m, sway = S.sway;
  { const y = (line + S.off - r.position.y) / scale, x = rest.x + sway * 0.026 * (1 + 0.45 * (o.f || 0)) * A.tall, z = rest.z - (dir > 0 ? 0.012 + 0.012 * N : -0.008) * A.tall; H0.position.x += (x - H0.position.x) * w; H0.position.y += (y - H0.position.y) * w; H0.position.z += (z - H0.position.z) * w; }
  const lean = (dir > 0 ? 0.13 + 0.085 * N : 0.03 - 0.02 * N) + (o.crouch ? 0.3 : 0), turn = (0.075 + 0.045 * N) * (1 + 0.35 * (o.f || 0)), list = (0.05 + 0.012 * N) * (1 + 0.9 * (o.f || 0)), b = F.bones;
  turnTo(b[HIPS], -lean * 0.42, M * turn, sway * list, w);
  if (o.body) {
    turnTo(b[SPINE], -lean * 0.4, -M * turn * 0.75, -sway * list * 0.65, w * o.back); turnTo(b[CHEST], -lean * 0.34, -M * turn * 1.15, -sway * list * 0.45, w * o.back);
    S.look += ((dir > 0 ? -0.05 : -0.2) - S.look) * (1 - exp(-dt * 5)); addTo(b[NECK], (lean * 0.42 + S.look * 0.4) * w * o.back, M * turn * 0.35 * w * o.back, 0); addTo(b[HEAD], (lean * 0.5 + S.look * 0.6) * w * o.back, M * turn * 0.4 * w * o.back, sway * list * 0.1 * w * o.back); // the eyes are on the treads that are coming
    if (o.arms > 0.01) for (let j = 0; j < 2; j++) { const x = (j ? -M : M), g = j ? 1 : -1, swing = dir > 0 ? 0.34 + 0.24 * min(2, N) : 0.24 + 0.15 * min(2, N), bent = dir > 0 ? 0.42 + 0.62 * min(1.6, N) : 0.42 + 0.34 * min(2, N), out = (dir > 0 ? 0.13 : 0.2) + 0.05 * min(2, N) - 0.05 * (o.f || 0) + max(0, (F.look && F.look.build) || 0) * 0.1, back = o.hold ? 0.55 : 1;
      turnTo(b[ARM[j]], (dir > 0 ? 0.05 + 0.05 * N : 0.02) + x * swing * back, 0, g * out, w * o.arms); turnTo(b[FORE[j]], bent + (x > 0 ? 0.45 : 0.15) * x * back, 0, 0, w * o.arms); }
  }
  /* ---------------- legs: from the hip there is now to the foot there has to be ---------------- */
  const out = (wide + 0.17 * leg) / scale;
  for (let j = 0; j < 2; j++) { const q = S.feet[j], e = L[j], ah = max(0.02, e.rest[1]), d = bf / scale, all = e.l1 + e.l2; local(q.s * dir, q.a, q.y, u); const X = q.down ? u[0] : j ? clamp(u[0], -0.02, out) : clamp(u[0], -out, 0.02) /* on its own side, and under it */, Y = u[1], Z = u[2]; let a = q.heel, ux = 0, uy = -1, uz = 0, D1 = all;
    hipOf(e, H0, b, h); qa.x = H0.quaternion.x; qa.y = H0.quaternion.y; qa.z = H0.quaternion.z; qa.w = H0.quaternion.w;
    for (let g = 0; g < 3; g++) { // the heel turns the foot about its ball; and an ankle gives only so much either way, so a shin that leans further than that takes the heel up with it
      const dx = X - h[0], dy = Y + d * sin(a) + ah * (cos(a) - 1) - h[1], dz = Z - d * (1 - cos(a)) - ah * sin(a) - h[2], far = hypot(dx, dy, dz) || 1; D1 = clamp(far, all * 0.34, all * 0.992); ux = dx / far; uy = dy / far; uz = dz / far; const c2 = clamp((e.l2 * e.l2 + D1 * D1 - e.l1 * e.l1) / (2 * e.l2 * D1), -1, 1), shin = Math.acos(c2) + Math.asin(clamp(uz, -1, 1)) /* how far the knee is in front of the ankle */, to = clamp(a, shin - GIVE[0], shin + GIVE[1]); if (abs(to - a) < 0.004) break; a = to; }
    // the knee goes before it, and a little out: about the line from the hip to the ankle there is one side that is forward
    const c = (e.l1 * e.l1 + D1 * D1 - e.l2 * e.l2) / (2 * e.l1 * D1), g = sqrt(max(0, 1 - c * c)); let fx = (j ? 1 : -1) * 0.1, fy = 0.25, fz = -1; const dot = fx * ux + fy * uy + fz * uz; fx -= dot * ux; fy -= dot * uy; fz -= dot * uz; const fl = hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
    k[0] = ux * c + fx * g; k[1] = uy * c + fy * g; k[2] = uz * c + fz * g; /* which way the thigh points */ const nx = uy * fz - uz * fy, ny = uz * fx - ux * fz, nz = ux * fy - uy * fx; /* and what it folds about: the right hand's side */
    frame(e.up, k[0], k[1], k[2], nx, ny, nz, qh); const sx = ux * D1 - k[0] * e.l1, sy = uy * D1 - k[1] * e.l1, sz = uz * D1 - k[2] * e.l1, sl = hypot(sx, sy, sz) || 1; frame(e.end, sx / sl, sy / sl, sz / sl, nx, ny, nz, qk);
    give(b[e.i], qa, qh, w); give(b[e.b], qh, qk, w); /* each as it is to the one above it where that is going, and not where it has got to: half way there a knee is still a knee */ if (e.f != null) { const t = -a / 2, yaw = (j ? -1 : 1) * 0.05; qb.x = sin(t) * cos(yaw); qb.z = -sin(t) * sin(yaw); qb.y = cos(t) * sin(yaw); qb.w = cos(t) * cos(yaw); give(b[e.f], qk, qb, w); } }
  return S;
}
const pow = Math.pow, GIVE = [0.42, 0.72]; /* an ankle: how far the shin comes down over the foot, and how far the toes point away from it */
/* How high the hip joint is, as it stands; and where it is now, in the figure's own room; and the ankle. */
const hipOver = (l) => l.rest[1] - l.end[1] - l.up[1];
function hipOf(l, H0, b, o) { const p = b[l.i].position; rot(H0.quaternion, p.x, p.y, p.z, o); o[0] += H0.position.x; o[1] += H0.position.y; o[2] += H0.position.z; return o; }
function ankleOf(F, l, H0, o) { const b = F.bones; hipOf(l, H0, b, o); times(H0.quaternion, b[l.i].quaternion, qh); rot(qh, l.up[0], l.up[1], l.up[2], u); o[0] += u[0]; o[1] += u[1]; o[2] += u[2]; times(qh, b[l.b].quaternion, qk); rot(qk, l.end[0], l.end[1], l.end[2], u); o[0] += u[0]; o[1] += u[1]; o[2] += u[2]; return o; }
/* The turn that lays a bone, which at rest runs along r and folds about x, along d and folding about n. */
function frame(r, dx, dy, dz, nx, ny, nz, o) {
  const l = hypot(r[0], r[1], r[2]) || 1, a = r[0] / l, b = r[1] / l, c = r[2] / l; let x = 1 - a * a, y = -a * b, z = -a * c; const m = hypot(x, y, z) || 1; x /= m; y /= m; z /= m; const X = y * c - z * b, Y = z * a - x * c, Z = x * b - y * a, P = ny * dz - nz * dy, S = nz * dx - nx * dz, T = nx * dy - ny * dx; // x, r and what is square to both; n, d and what is square to those
  const m00 = nx * x + dx * a + P * X, m01 = nx * y + dx * b + P * Y, m02 = nx * z + dx * c + P * Z, m10 = ny * x + dy * a + S * X, m11 = ny * y + dy * b + S * Y, m12 = ny * z + dy * c + S * Z, m20 = nz * x + dz * a + T * X, m21 = nz * y + dz * b + T * Y, m22 = nz * z + dz * c + T * Z, t = m00 + m11 + m22;
  if (t > 0) { const s = 0.5 / sqrt(t + 1); o.w = 0.25 / s; o.x = (m21 - m12) * s; o.y = (m02 - m20) * s; o.z = (m10 - m01) * s; } else if (m00 > m11 && m00 > m22) { const s = 2 * sqrt(1 + m00 - m11 - m22); o.w = (m21 - m12) / s; o.x = 0.25 * s; o.y = (m01 + m10) / s; o.z = (m02 + m20) / s; } else if (m11 > m22) { const s = 2 * sqrt(1 + m11 - m00 - m22); o.w = (m02 - m20) / s; o.x = (m01 + m10) / s; o.y = 0.25 * s; o.z = (m12 + m21) / s; } else { const s = 2 * sqrt(1 + m22 - m00 - m11); o.w = (m10 - m01) / s; o.x = (m02 + m20) / s; o.y = (m12 + m21) / s; o.z = 0.25 * s; }
  return o;
}
/* A bone some of the way to a turn: of its own (from angles, as pose.js has them), or in the figure's room, given what it hangs from. */
const E = Q(); function euler(x, y, z, o) { const a = cos(x / 2), b = cos(y / 2), c = cos(z / 2), d = sin(x / 2), e = sin(y / 2), g = sin(z / 2); o.x = d * b * c + a * e * g; o.y = a * e * c - d * b * g; o.z = a * b * g + d * e * c; o.w = a * b * c - d * e * g; return o; }
function toward(bone, q, w) { const a = bone.quaternion; let s = a.x * q.x + a.y * q.y + a.z * q.z + a.w * q.w < 0 ? -w : w; const e = 1 - w, x = a.x * e + q.x * s, y = a.y * e + q.y * s, z = a.z * e + q.z * s, W = a.w * e + q.w * s, l = 1 / (hypot(x, y, z, W) || 1); a.set(x * l, y * l, z * l, W * l); }
const turnTo = (bone, x, y, z, w) => { if (bone && w > 0) toward(bone, euler(x, y, z, E), w); }, addTo = (bone, x, y, z) => { if (!bone) return; const a = times(bone.quaternion, euler(x, y, z, E), E); bone.quaternion.set(a.x, a.y, a.z, a.w); }, I = Q(), give = (bone, p, q, w) => { I.x = -p.x; I.y = -p.y; I.z = -p.z; I.w = p.w; toward(bone, times(I, q, E), w); };
