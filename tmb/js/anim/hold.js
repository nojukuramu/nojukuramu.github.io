/* hold.js — hands and feet on something that is not the floor: a wall climbed, an edge pulled over, a wall or a ceiling clung to, a wall slid along, a wall kicked away from.
 *
 * step.js is given an animation and mends its feet. There is no animation of this worth mending: where a hand goes on a wall is a matter of where the wall is, how long the arm is and how fast its
 * owner goes up. So here the limbs come first. Each is one of four things:
 *   loose      whatever was posed
 *   reaching   on its way to a place found with a ray, and that place is where it will be wanted when it gets there: the body's then, by its speed, and not the body's now
 *   holding    on that very spot of the world, whatever the body does, until it is too far off or its turn is over
 *   sliding    on the surface and going along with the body
 * Then the trunk is put where those limbs can carry it (as near the wall as its own arms are long, over the foot that stands, under the hand that pulls), on springs, and only then is each limb bent,
 * shoulder, elbow and wrist or hip, knee and ankle, to be exactly where it holds. Nothing is measured in metres that belongs to a body: a long arm takes longer holds, and a child more of them.
 *
 *   S = run(F, A, S, H, dt, was)    after everything that poses, before the joints are looked over (react.js). was: how each bone was last drawn. H, what it is to do, or null:
 *     { kind: "climb", vy, left }       left: how much of the climb there is still in it, 0..1. The wall is found by itself, ahead
 *     { kind: "edge", x, z, fx, fz, top }  over a ledge: where from, which way, and how high it is, in the world. Without top, that is found too
 *     { kind: "cling", n, q, arm }      stuck to a surface with this normal, wound up q 0..1; arm: which one is free to hold on with (-1 left)
 *     { kind: "ride", n, floor }        along a wall, on the sole of one boot and the flat of a hand, at any pace. floor: on the ground meanwhile, so only a hand is for the wall
 *     { kind: "kick", n }               off a wall: the foot that does it stays while the body leaves
 *     { kind: "rope", x, y, z }         hung from a point
 *   S.limbs: [{ m: 0 loose, 1 reaching, 2 holding, 3 sliding; c: where, in the world }], arms first.
 * When H goes away so does this, a limb at a time, over a moment. When there is nothing to do it is not called, and costs nothing. */
import { rot, inv, times } from "./step.js"; import { bound, OUT } from "./anatomy.js";
const { sin, cos, sqrt, abs, min, max, hypot, acos, atan2, exp, PI } = Math, TAU = PI * 2, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, k) => a + (b - a) * k, ease = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const TR = { fraction: 1, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, startsolid: false, allsolid: false, brush: null }; let W = null; export const setWorld = (w) => { W = w; };
/** What it holds on to has moved, and it with it: m takes where a point was to where it is. */
export function carry(S, m) { if (!S) return; const e = m.elements, go = (p) => put(p, e[0] * p[0] + e[4] * p[1] + e[8] * p[2] + e[12], e[1] * p[0] + e[5] * p[1] + e[9] * p[2] + e[13], e[2] * p[0] + e[6] * p[1] + e[10] * p[2] + e[14]); for (const q of S.limbs) { go(q.c); go(q.f); go(q.g); } go(S.o); if (S.r) go(S.r); put(S.n, e[0] * S.n[0] + e[4] * S.n[1] + e[8] * S.n[2], e[1] * S.n[0] + e[5] * S.n[1] + e[9] * S.n[2], e[2] * S.n[0] + e[6] * S.n[1] + e[10] * S.n[2]); unit(S.n); }
/** How large its hands and feet are, beside those these numbers were taken from. Set by whoever knows. */
export const SIZE = { of: () => 1 };
const v3 = () => [0, 0, 0], qt = () => ({ x: 0, y: 0, z: 0, w: 1 }), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], put = (o, x, y, z) => { o[0] = x; o[1] = y; o[2] = z; return o; }, unit = (o) => { const l = hypot(o[0], o[1], o[2]) || 1; o[0] /= l; o[1] /= l; o[2] /= l; return o; }, cross = (a, b, o) => put(o, a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]), same = (q, p) => { q.x = p.x; q.y = p.y; q.z = p.z; q.w = p.w; return q; }, back = (q, o) => { o.x = -q.x; o.y = -q.y; o.z = -q.z; o.w = q.w; return o; };
const norm = (q) => { const l = 1 / (hypot(q.x, q.y, q.z, q.w) || 1); q.x *= l; q.y *= l; q.z *= l; q.w *= l; return q; };
/** The turn that takes x, y and z to these three, which are square to one another. */
function basis(X, Y, Z, o) { const a = X[0], b = Y[1], c = Z[2], t = a + b + c; if (t > 0) { const s = sqrt(t + 1) * 2; o.w = s / 4; o.x = (Y[2] - Z[1]) / s; o.y = (Z[0] - X[2]) / s; o.z = (X[1] - Y[0]) / s; } else if (a > b && a > c) { const s = sqrt(1 + a - b - c) * 2; o.w = (Y[2] - Z[1]) / s; o.x = s / 4; o.y = (Y[0] + X[1]) / s; o.z = (Z[0] + X[2]) / s; } else if (b > c) { const s = sqrt(1 + b - a - c) * 2; o.w = (Z[0] - X[2]) / s; o.x = (Y[0] + X[1]) / s; o.y = s / 4; o.z = (Z[1] + Y[2]) / s; } else { const s = sqrt(1 + c - a - b) * 2; o.w = (X[1] - Y[0]) / s; o.x = (Z[0] + X[2]) / s; o.y = (Z[1] + Y[2]) / s; o.z = s / 4; } return o; }
/* a turn as an axis as long as its angle, and back */
const spun = (x, y, z, o) => { const a = hypot(x, y, z), f = a < 1e-6 ? 0.5 : sin(a / 2) / a; o.x = x * f; o.y = y * f; o.z = z * f; o.w = cos(a / 2); return o; }, axis = (q, o) => { const g = q.w < 0 ? -1 : 1, l = hypot(q.x, q.y, q.z), f = l < 1e-7 ? 2 * g : 2 * atan2(l, q.w * g) / l * g; return put(o, q.x * f, q.y * f, q.z * f); };
const nudge = (bone, x, y, z) => { if (!x && !y && !z) return; const q = times(spun(x, y, z, q1), bone.quaternion, q2); bone.quaternion.set(q.x, q.y, q.z, q.w); };
const q1 = qt(), q2 = qt(), q3 = qt(), qB = qt(), qU = qt(), qL = qt(), qE = qt(), qR = qt(), qP = qt(), a1 = v3(), a2 = v3(), a3 = v3(), a4 = v3(), X = v3(), Y = v3(), Z = v3(), D = v3(), hip = v3(), at = v3(), wr = v3(), G = v3(), GN = v3();

/* ---------------- the limbs ---------------- */
/* Where a hand and a foot touch, from the wrist and from the ankle: the pads of the fingers; the ball of the foot, and the toe of the boot. */
const PALM = [0.028, -0.095, 0], BALL = [0, -0.083, -0.12], TOE = [0, -0.072, -0.152];
function limbsOf(A) {
  if (A.grips !== undefined) return A.grips; if (A.kind !== "biped" || A.arms.length !== 2 || A.legs.length !== 2) return (A.grips = null); const kid = (i) => A.sim.find((c) => A.P[c] === i), l = [];
  for (const i of [...A.arms, ...A.legs]) { const b = kid(i), f = b == null ? null : kid(b); if (f == null) return (A.grips = null); const up = v3().map((_, c) => A.J[b][c] - A.J[i][c]), lo = v3().map((_, c) => A.J[f][c] - A.J[b][c]), chain = []; for (let p = A.P[i]; p > 0; p = A.P[p]) chain.unshift(p); const rest = (e) => { const y = unit(e.map((v) => -v)), x = unit([1 - y[0] * y[0], -y[0] * y[1], -y[0] * y[2]]), z = cross(x, y, v3()), q = basis(x, y, z, qt()); return back(q, q); }; l.push({ arm: A.role[i] === "arm", side: A.side[i], i, b, f, chain, a: hypot(...up), c: hypot(...lo), ru: rest(up), rl: rest(lo), j: A.J[i] }); }
  const T = []; for (let p = A.P[A.arms[0]]; p > 0; p = A.P[p]) T.unshift(p); const nk = A.of("neck")[0], hd = A.of("head")[0]; for (const p of [nk, hd]) if (p != null) T.push(p); l.trunk = T; l.arm = l[0].a + l[0].c; l.leg = l[2].a + l[2].c; l.sh = l[0].j[1]; l.hp = l[2].j[1]; l.up = l.sh - A.J[0][1]; return (A.grips = l);
}
const fresh = (L) => ({ kind: "", w: 0, ph: 0, n: [0, 0, 1], o: [0, 0, 0], got: false, flat: false, v: [0, 0, 0], r: null, p: v3(), pv: v3(), t: v3(), tv: v3(), b: new Float64Array(12), bv: new Float64Array(12), P: v3(), T: v3(), pw: v3(), settled: 0, tw: v3(), bw: new Float64Array(12), B: new Float64Array(12), soft: 24, give: 0, late: 0, n_: 0, e: null, yaw: 0, limbs: L.map(() => ({ m: 0, c: v3(), f: v3(), g: v3(), u: 0, T: 0.15, lift: 0.08, hop: 0, round: 0, y: [0, 1, 0], z: [0, 0, 1], Q: qt(), tip: PALM, pole: [0, 0, 1], off: new Float64Array(9), ov: new Float64Array(9), busy: false, far: 0, up: 0, s: v3(), sure: false, past: 0, over: 0, rest: 0, wo: 50, fold: 0, tw: 0, hq: qt(), ap: v3(), n: 0, live: false, sat: false, gentle: false, calm: 0, tries: 0, sorry: 0 })) });

/* The room of the figure: where it is, which way it faces, how large it is. */
const M = { x: 0, y: 0, z: 0, s: 1, q: null }, into = (x, y, z, o) => { inv(M.q, x - M.x, y - M.y, z - M.z, o); o[0] /= M.s; o[1] /= M.s; o[2] /= M.s; return o; }, out = (x, y, z, o) => { rot(M.q, x * M.s, y * M.s, z * M.s, o); o[0] += M.x; o[1] += M.y; o[2] += M.z; return o; };
/* Where a limb hangs from (hip) and how what it hangs from is turned (qB), in that room. */
function socket(l, b) { const h = b[0]; same(qB, h.quaternion); put(hip, h.position.x, h.position.y, h.position.z); for (const c of l.chain) { const p = b[c].position; rot(qB, p.x, p.y, p.z, a1); hip[0] += a1[0]; hip[1] += a1[1]; hip[2] += a1[2]; same(qB, times(qB, b[c].quaternion, q3)); } const p = b[l.i].position; rot(qB, p.x, p.y, p.z, a1); hip[0] += a1[0]; hip[1] += a1[1]; hip[2] += a1[2]; }
/* Where a point of its hand or foot is now, in the world, and how that is turned there. */
function touch(l, b, tip, k, o, Q) { socket(l, b); times(qB, b[l.i].quaternion, qU); let p = b[l.b].position; rot(qU, p.x, p.y, p.z, a1); const x = hip[0] + a1[0], y = hip[1] + a1[1], z = hip[2] + a1[2]; times(qU, b[l.b].quaternion, qL); p = b[l.f].position; rot(qL, p.x, p.y, p.z, a2); times(qL, b[l.f].quaternion, qE); rot(qE, tip[0] * k * (l.arm ? -l.side : 1), tip[1] * k, tip[2] * k, a3); if (Q) times(M.q, qE, Q); return out(x + a2[0] + a3[0], y + a2[1] + a3[1], z + a2[2] + a3[2], o); }
/* Bend it so that point is at q.c, turned as q.Q says; or as near to that as a wrist or an ankle goes, and still there. Gives back how much too far it was, of its length. Which way the elbow or the knee points,
 * and how the hand is set on the arm, may each change only so fast: neither moves what is held, and there is always some place where the best of either is suddenly another. */
function bend(A, l, b, q, k, dt) {
  socket(l, b); into(q.c[0], q.c[1], q.c[2], at); times(back(M.q, q1), q.Q, qE); norm(qE); const a = l.a, c = l.c, tip = q.tip, tx = tip[0] * k * (l.arm ? -l.side : 1), ty = tip[1] * k, tz = tip[2] * k; let over = 0; inv(M.q, q.pole[0], q.pole[1], q.pole[2], pl); unit(pl);
  for (let i = 0; i < 8; i++) {
    rot(qE, tx, ty, tz, a1); put(wr, at[0] - a1[0], at[1] - a1[1], at[2] - a1[2]); put(D, wr[0] - hip[0], wr[1] - hip[1], wr[2] - hip[2]); const far = hypot(D[0], D[1], D[2]); let d = clamp(far, (a + c) * (l.arm ? 0.24 : q.m === 1 ? 0.44 : 0.24) /* on its way past a hip, a foot goes round it */, (a + c) * 0.996); over = far - (a + c) * 0.996; unit(D); q.up = D[1]; if (q.live) { /* nor is it straightened, or folded, any quicker than one is */ const f = acos(clamp((d * d - a * a - c * c) / (2 * a * c), -1, 1)), g = clamp(f, q.fold - 45 * dt, q.fold + 45 * dt); fold = g; if (g !== f) d = sqrt(max(0.001, a * a + c * c + 2 * a * c * cos(g))); } else fold = acos(clamp((d * d - a * a - c * c) / (2 * a * c), -1, 1));
    const x = (a * a + d * d - c * c) / (2 * d), h = sqrt(max(0, a * a - x * x));
    // which way the elbow or the knee goes: towards where it is wanted, and no further out than the shoulder or the hip will have it
    if (i) across(ap, D, a2); else { across(pl, D, a2); if (q.live) across(q.ap, D, a3); else put(a3, a2[0], a2[1], a2[2]); cross(a3, a2, X); const t = atan2(dot(X, D), dot(a3, a2)), m = q.live ? 11 * dt : 0.35; let best = 1e9, to = 0, stay = 1e9, sore = 0; for (let n = q.live ? -2 : -5, e = -n + 1; n <= e; n++) { const v = n === e ? clamp(t, -m, m) : n * (q.live ? m / 2 : m); about(a3, D, v, a2); upper(l, a2, x, h, a); times(back(qB, q1), qU, q2); const no = past(A, l.i, q2), cost = no * 8 + (q.m === 2 && q.live && !q.busy ? abs(v) * 0.5 : abs(t - v)); /* one that holds and must move moves as little as will do */ if (n === 0) stay = no; if (cost < best) { best = cost; to = v; sore = no; } } if (q.m === 2 && stay < 0.004 && abs(t) < 0.9) to = 0; else if (q.m === 2 && !q.busy && (stay < 0.004 || sore > 0.02)) to = clamp(t, -m, m); /* one that holds, and can go the way it is, goes that way: what it would rather is for when it is on its way. Asked for one and refused it by the hip, it went to and fro between the two in every picture */ to *= stay < 0.004 ? 1 - 0.93 * q.calm : 1 - 0.6 * q.calm; /* hanging there is being still: an elbow that would do as well a little otherwise gets there softly, and what it holds with does not go anywhere */ about(a3, D, to, a2); }
    put(ap, a2[0], a2[1], a2[2]); upper(l, a2, x, h, a);
    put(Y, -(D[0] * (d - x) - a2[0] * h) / c, -(D[1] * (d - x) - a2[1] * h) / c, -(D[2] * (d - x) - a2[2] * h) / c); unit(Y); cross(X, Y, Z); times(basis(X, Y, Z, q2), l.rl, qL);
    if (l.arm) { if (i < 4) { times(back(qL, q1), qE, q3); let t = 2 * atan2(q3.y, q3.w); t = t > PI ? t - TAU : t < -PI ? t + TAU : t; t = clamp(t * 0.75, -1.35, 1.35); if (q.live) t = q.tw + clamp(t - q.tw, -14 * dt, 14 * dt) * (1 - 0.9 * q.calm); tw = t; } q1.x = q1.z = 0; q1.y = sin(tw / 2); q1.w = cos(tw / 2); same(qL, times(qL, q1, q2)); } // a forearm has two bones to turn a hand over with, and a wrist has not
    if (i < 4) { times(back(qL, q1), qE, q3); if (bound(A, l.f, q3.x, q3.y, q3.z, q3.w, true)) { q3.x = OUT[0]; q3.y = OUT[1]; q3.z = OUT[2]; q3.w = OUT[3]; } if (q.live) { toward(q.hq, q3, 15 * dt); if (q.calm > 0 && l.arm) { const e = 1 - q.calm * exp(-dt * 4), p = q.hq, g = p.x * q3.x + p.y * q3.y + p.z * q3.z + p.w * q3.w < 0 ? -1 : 1; q3.x = p.x + (q3.x * g - p.x) * e; q3.y = p.y + (q3.y * g - p.y) * e; q3.z = p.z + (q3.z * g - p.z) * e; q3.w = p.w + (q3.w * g - p.w) * e; norm(q3); } } same(hand, q3); } /* how it is set on the arm is settled by now, and what is left is to get it there */ same(q3, hand); times(qL, q3, q2); const same_ = abs(q2.x * qE.x + q2.y * qE.y + q2.z * qE.z + q2.w * qE.w); same(qE, q2); if (same_ > 0.99999 && i) break;
  }
  same(q.hq, q3); q.fold = fold; q.tw = tw; put(q.ap, ap[0], ap[1], ap[2]); q.live = true;
times(back(qB, q1), qU, q2); q.past = past(A, l.i, q2); if (q.past && (q.m === 1 || q.past > 0.1)) { /* on its way it need not be anywhere to the inch, and does not go where no leg goes */ q1.x = OUT[0]; q1.y = OUT[1]; q1.z = OUT[2]; q1.w = OUT[3]; times(back(qU, qP), qL, q3); times(qB, q1, qU); same(qL, times(qU, q3, q2)); same(q3, hand); } times(qL, q3, qE); if (q.busy) { same(qU, lay(q.off, 0, qU)); same(qL, lay(q.off, 3, qL)); same(qE, lay(q.off, 6, qE)); } same(qU, set(b[l.i], qB, qU, q, l.i, dt)); same(qL, set(b[l.b], qU, qL, q, l.b, dt)); set(b[l.f], qL, qE, q, l.f, dt); return over / (a + c);
}
/* The upper bone, when the joint below it is h out towards e, x along: both bones are turned so that what is between them folds the only way it can. X is left as what it folds about. */
function upper(l, e, x, h, a) { if (l.arm) cross(e, D, X); else cross(D, e, X); put(Y, -(D[0] * x + e[0] * h) / a, -(D[1] * x + e[1] * h) / a, -(D[2] * x + e[2] * h) / a); unit(Y); cross(X, Y, Z); times(basis(X, Y, Z, q2), l.ru, qU); }
const about = (p, D, w, o) => { const c = cos(w), s = sin(w), x = D[1] * p[2] - D[2] * p[1], y = D[2] * p[0] - D[0] * p[2], z = D[0] * p[1] - D[1] * p[0]; return put(o, p[0] * c + x * s, p[1] * c + y * s, p[2] * c + z * s); };
const pl = v3(), ap = v3(); const hand = qt(); let tw = 0, fold = 0;
/* What of p is square to D. */
const across = (p, D, o) => { const m = dot(p, D); put(o, p[0] - m * D[0], p[1] - m * D[1], p[2] - m * D[2]); if (hypot(o[0], o[1], o[2]) < 1e-3) put(o, D[1], -D[0], 0.001); return unit(o); };
/* q, but no further from p than so many radians. */
function toward(p, q, most) { let d = p.x * q.x + p.y * q.y + p.z * q.z + p.w * q.w; const g = d < 0 ? -1 : 1; d *= g; const a = 2 * acos(min(1, d)); if (a <= most) return; const t = most / a, s = sin(a / 2), u = sin((1 - t) * a / 2) / s, v = sin(t * a / 2) / s * g; q.x = p.x * u + q.x * v; q.y = p.y * u + q.y * v; q.z = p.z * u + q.z * v; q.w = p.w * u + q.w * v; norm(q); }
/* How far a joint is asked past what it does. */
const past = (A, i, q) => (bound(A, i, q.x, q.y, q.z, q.w, true) ? 2 * acos(min(1, abs(q.x * OUT[0] + q.y * OUT[1] + q.z * OUT[2] + q.w * OUT[3]))) : 0);
/* What is left of how a bone was before this began, over how it is to be. Both as they are turned in the room and not against one another: an upper arm that was only wrung another way is no reason for the hand to be elsewhere. */
const lay = (off, o, q) => times(spun(off[o], off[o + 1], off[o + 2], q1), q, qP);
/* And however it is asked, a limb on its way is swung there and not switched: so far in a picture from how it was last drawn, and no further. Gives back how it is turned in the room. */
function set(bone, up, r, q, i, dt) { times(back(up, q1), r, q2); if (q.m === 1 && WAS) { const o = i * 4; q3.x = WAS[o]; q3.y = WAS[o + 1]; q3.z = WAS[o + 2]; q3.w = WAS[o + 3]; if (bound(AN, i, q2.x, q2.y, q2.z, q2.w, true)) { q2.x = OUT[0]; q2.y = OUT[1]; q2.z = OUT[2]; q2.w = OUT[3]; } toward(q3, q2, 40 * dt); } bone.quaternion.set(q2.x, q2.y, q2.z, q2.w); return times(up, q2, qP); }
let WAS = null, AN = null;
/* How far each bone was drawn from where it has just been put: that is what is to die away. held: reckoned in the room, for one that is reaching or holds; or against the bone above, for one let go. Then for this picture it is where it was. */
function catchUp(b, l, q, was, held) {
  const B3 = [l.i, l.b, l.f]; q.busy = true; if (held) { socket(l, b); times(qB, b[l.i].quaternion, TO[0]); times(TO[0], b[l.b].quaternion, TO[1]); times(TO[1], b[l.f].quaternion, TO[2]); } for (let i = 0; i < 3; i++) { const o = B3[i] * 4, p = b[B3[i]].quaternion; if (!held) same(TO[i], p); p.set(was[o], was[o + 1], was[o + 2], was[o + 3]); }
  if (held) { times(qB, b[l.i].quaternion, FR[0]); times(FR[0], b[l.b].quaternion, FR[1]); times(FR[1], b[l.f].quaternion, FR[2]); } for (let i = 0; i < 3; i++) { times(held ? FR[i] : b[B3[i]].quaternion, back(TO[i], q1), q3); axis(q3, a1); for (let c = 0; c < 3; c++) { q.off[i * 3 + c] = Number.isFinite(a1[c]) ? a1[c] : 0; q.ov[i * 3 + c] = 0; } } { let m = 0; for (const v of q.off) m = max(m, abs(v)); q.wo = 56 / (1 + 0.5 * m); }
}
/* How much further from what it holds its owner's going takes it by the next picture. */
const off_ = (S, h) => { inv(M.q, S.v[0], S.v[1], S.v[2], a1); return max(0, -dot(D, a1)) * h; };
const TO = [qt(), qt(), qt()], FR = [qt(), qt(), qt()];
/* The same after something that is itself on its way: how fast it goes is taken off first, or whatever follows a body being hauled up at eight metres a second is half a metre behind it. was: where it was to be a picture ago. */
function follow(x, v, i, to, was, w, dt) { let u = dt > 0 ? (to - was[i]) / dt : 0; if (abs(u) > 12) u = 0; v[i] -= u; x[i] += u * dt; settle(x, v, i, to, w, dt); v[i] += u; was[i] = to; }
/* Critically damped, solved exactly. */
function settle(x, v, i, to, w, dt) { const e = exp(-w * dt), d = x[i] - to, j = v[i] + w * d; x[i] = to + (d + j * dt) * e; v[i] = (v[i] - w * j * dt) * e; }

/* ---------------- finding things ---------------- */
const hit = (x0, y0, z0, x1, y1, z1) => { if (!W) return false; W.ray(x0, y0, z0, x1, y1, z1, TR); return !TR.startsolid && TR.fraction < 1; };
/* The surface at (x, y, z), looked for along n from a little outside it. Into G. */
function probe(S, x, y, z, r) { const n = S.n; if (S.flat) { const d = (x - S.o[0]) * n[0] + (y - S.o[1]) * n[1] + (z - S.o[2]) * n[2]; put(G, x - n[0] * d, y - n[1] * d, z - n[2] * d); put(GN, n[0], n[1], n[2]); return true; } if (!hit(x + n[0] * r, y + n[1] * r, z + n[2] * r, x - n[0] * r, y - n[1] * r, z - n[2] * r) || TR.nx * n[0] + TR.ny * n[1] + TR.nz * n[2] < 0.5) return false; put(G, TR.x, TR.y, TR.z); put(GN, TR.nx, TR.ny, TR.nz); return true; }
/* The same, and if there is nothing there, near there: lower first, and then to either side. */
const ABOUT = [0, 0, 0, -0.14, 0.12, 0, -0.12, 0, 0, -0.3, 0.2, -0.16, -0.2, -0.16, 0, 0.16];
function find(S, x, y, z, r) { for (let i = 0; i < ABOUT.length; i += 2) { const a = ABOUT[i] * M.s, u = ABOUT[i + 1] * M.s; if (probe(S, x + S.x[0] * a, y + S.x[1] * a + S.u[1] * u, z + S.x[2] * a, r)) return true; } return false; }
/* The wall ahead of it: along where it looked last, or where it faces. */
function wall(S, dx, dz, far) { const l = hypot(dx, dz) || 1; dx /= l; dz /= l; for (const y of [1.1, 0.55, 1.5]) if (hit(M.x, M.y + y, M.z, M.x + dx * far, M.y + y, M.z + dz * far) && abs(TR.ny) < 0.5) { put(S.n, TR.nx, TR.ny, TR.nz); put(S.o, TR.x, TR.y, TR.z); S.got = true; S.flat = false; return true; } if (!S.got) { S.got = S.flat = true; put(S.n, -dx, 0, -dz); put(S.o, M.x + dx * 0.42, M.y, M.z + dz * 0.42); } return false; }
/* What it is held to, when only that it is held is known: the nearest thing, once. */
function nearest(S, far) { let best = 2; for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]]) { const y0 = M.y + 1, d = y ? far + 0.4 : far; if (hit(M.x, y0, M.z, M.x + x * d, y0 + y * d, M.z + z * d) && TR.fraction < best) { best = TR.fraction; put(S.n, TR.nx, TR.ny, TR.nz); put(S.o, TR.x, TR.y, TR.z); } } return best < 2; }
/* Square to the wall: x along it (to the right of whoever faces it), u up it. */
function square(S) { const n = S.n; if (abs(n[1]) > 0.75) { rot(M.q, 0, 0, -1, S.u); const d = dot(S.u, n); put(S.u, S.u[0] - n[0] * d, S.u[1] - n[1] * d, S.u[2] - n[2] * d); } else put(S.u, -n[0] * n[1], 1 - n[1] * n[1], -n[2] * n[1]); unit(S.u); cross(S.u, n, S.x); return hypot(1); }
const gap = (S) => ((M.x - S.o[0]) * S.n[0] + (M.y - S.o[1]) * S.n[1] + (M.z - S.o[2]) * S.n[2]) / M.s;

/* ---------------- telling a limb what to do ---------------- */
/* Reach for G, there in T seconds. */
function reach(q, T, lift, tip) { put(q.f, q.c[0], q.c[1], q.c[2]); put(q.g, G[0], G[1], G[2]); q.m = 1; q.u = 0; q.T = max(0.04, T); q.lift = lift; q.hop = q.round = 0; q.sat = q.gentle = false; q.n++; if (tip) q.tip = tip; }
/* How it is to be turned: the way its back or its sole faces (y for a foot; for a hand, the wall's own normal) and the way its toes or fingers point, both in the world. */
function facing(l, q, n, tx, ty, tz, now) { put(a1, tx, ty, tz); const d = dot(a1, n); put(a1, tx - n[0] * d, ty - n[1] * d, tz - n[2] * d); unit(a1); if (l.arm) { put(X, n[0] * l.side, n[1] * l.side, n[2] * l.side); put(Y, -a1[0], -a1[1], -a1[2]); cross(X, Y, Z); } else { put(Y, n[0], n[1], n[2]); put(Z, -a1[0], -a1[1], -a1[2]); cross(Y, Z, X); } basis(X, Y, Z, q1); const c = q.Q; if (q1.x * c.x + q1.y * c.y + q1.z * c.z + q1.w * c.w < 0) { q1.x = -q1.x; q1.y = -q1.y; q1.z = -q1.z; q1.w = -q1.w; } c.x += (q1.x - c.x) * now; c.y += (q1.y - c.y) * now; c.z += (q1.z - c.z) * now; c.w += (q1.w - c.w) * now; norm(c); }
const pole = (S, q, x, u, n, k) => { for (let c = 0; c < 3; c++) q.pole[c] += (S.x[c] * x + S.u[c] * u + S.n[c] * n - q.pole[c]) * k; };
/* Along its way: out from the wall in the middle of it, and there softly. It goes along with its owner: from where it was, which the body takes with it, to where the body will have it when it gets there. */
function travel(S, q, dt) { q.u = min(1, q.u + dt / q.T); const k = q.u * q.u * (3 - 2 * q.u), h = (q.gentle ? sin(q.u * PI) ** 2 : sin(q.u * PI)) * q.lift * M.s, go = q.hop >= 1 ? 0 : 1 /* over an edge there is only one way, and it is not through it */, on = go * q.u * q.T * ease(0, 0.2, q.u), yet = go * (1 - q.u) * q.T; for (let c = 0; c < 3; c++) q.c[c] = (q.f[c] + S.v[c] * on) * (1 - k) + (q.g[c] - S.v[c] * yet) * k + (S.n[c] + S.u[c] * q.hop + S.x[c] * q.round) * h; if (q.hop >= 1) { const up = ease(0, 0.55, q.u) - k, in_ = ease(0.45, 1, q.u) - k; for (let c = 0; c < 3; c++) a1[c] = q.g[c] - q.f[c]; const y = dot(a1, S.u) * up, z = dot(a1, S.n) * in_; for (let c = 0; c < 3; c++) q.c[c] += S.u[c] * y + S.n[c] * z; } /* over an edge: up first, and then in */ if (q.u >= 1) { q.m = 2; put(q.c, q.g[0], q.g[1], q.g[2]); } }

/* ---------------- the movements ---------------- */
/* Everything here is in shares of its own arm and leg, so that it does for anybody. T: where the hips go, from where they were posed; r: how the whole is turned about them; B: spine, chest, neck, head. */
/* It goes up at five metres a second and for less than one: not somebody finding holds, but somebody running at a wall who gets four or five good pulls out of it. So it is a run, stood on end. An arm and the
 * leg across from it work together: the hand takes hold high up and is pulled down past the chest while the boot under the other hip pushes till that knee is straight; then for a moment nothing holds, and it is
 * thrown up to where the next hand is going. Before, all four hung on as long as they could and left together: both arms out straight, both knees out to the sides, which is what a spider does, and no climber.
 * u of a limb: 0 as it takes hold. The right hand's is ph, the left boot's a little after it, and the other two half a turn on. */
const CLIMB = { hand: 0.5, foot: 0.39, off: 0.61, late: 0.05 };   // of its turn, how long a hand and a boot may hold at most; how far off the wall its hips are, of a leg; how long after its hand a boot comes
// Both the distant pose and the close hand solver use this rhythm.
// At a stop a climber can hang, with no more hand changes until moving.
export function climbRate(v, size) {
  // A pull on each side advances about 74 cm at normal height.
  // Shorter climbers take shorter steps. Cap the rate on fast launches.
  return min(2.5, max(0, v) / (1.48 * size));
}
function climb(F, A, S, H, L, dt) {
  if (!S.got || S.n_++ % 2 === 0) { if (S.got) wall(S, -S.n[0], -S.n[2], 1.3); else { rot(M.q, 0, 0, -1, a3); wall(S, a3[0], a3[2], 1.3); } } square(S);
  const s = M.s, v = max(0, H.vy != null ? H.vy : S.v[1]), left = H.left != null ? H.left : 1, tired = 1 - ease(0, 0.32, left), rate = climbRate(v, s), d = gap(S), near = CLIMB.off * L.leg, kk = 1 - exp(-dt * 26);
  if (S.first) S.ph = 1 - 0.13 * rate; /* it jumped at it: one hand and one knee are up already, and the others come after */ S.ph = (S.ph + dt * rate) % 1; const roll = cos((S.ph - 0.45) * TAU) /* 1: the left hand is at its highest, -1: the right */, over = cos((S.ph - 0.16) * TAU) /* 1: it stands on the left boot */, heave = cos((S.ph - 0.44) * 2 * TAU) /* 1: thrown up, just after either push */, w = 1 - 0.35 * tired;
  // the body: hips near the wall and over the boot that stands, chest nearer; the shoulder of the hand that goes up goes up with it, and the hip of the knee that does
  { inv(M.q, S.n[0], 0, S.n[2], a2); S.yaw = atan2(a2[0], a2[2]); } inv(M.q, S.x[0], S.x[1], S.x[2], a3); const off = near - d; put(S.P, a2[0] * off - a3[0] * 0.032 * over, 0.04 * heave * w - 0.05 * tired, a2[2] * off - a3[2] * 0.032 * over); put(S.T, -0.39 - 0.035 * heave, S.yaw - 0.075 * roll * w, 0.085 * roll * w); S.B.fill(0);
  S.B[0] = -0.06 - 0.05 * heave; S.B[1] = -0.04 * roll; S.B[2] = -0.16 * roll * w; S.B[3] = 0.1 + 0.07 * heave; S.B[4] = -0.2 * roll; S.B[5] = -0.2 * roll * w; S.B[6] = 0.34; S.B[8] = 0.08 * roll; S.B[9] = 0.6 - 0.35 * tired; S.B[10] = 0.24 * roll; S.B[11] = 0.1 * roll;
  // Load the supporting boot before the pull. The eyes search one
  // hold ahead, then settle on the purchase as the elbow flexes.
  const effort = ease(0, 3, v) * w, load = cos((S.ph - 0.13) * 2 * TAU) * effort;
  S.P[1] -= 0.018 * load;
  S.B[0] -= 0.05 * load;
  S.B[9] += 0.055 * load;
  S.B[10] += 0.11 * sin((S.ph - 0.45) * TAU) * effort;
  for (let i = 0; i < 4; i++) {
    const l = L[i], q = S.limbs[i], u = (S.ph + (l.arm === l.side < 0 ? 0.5 : 0) + (l.arm ? 0 : 1 - CLIMB.late)) % 1, to = (1 - u) / max(0.1, rate), stands = rate < 0.1 || u < (l.arm ? CLIMB.hand : CLIMB.foot) + 0.12 * tired; if (q.m === 3) q.m = 2;
    // whose turn is over lets go: a hand that has come down to the ribs, a leg that is straight
    if (q.m === 2 && (!stands || q.far > (l.arm && q.up > 0 ? 0.06 : 0) || l.arm && q.up < -0.35) || q.m === 0) { const T = clamp(stands && S.n_ > 2 && u < (l.arm ? 0.24 : 0.12) ? 0.1 : to, 0.1, 0.82); /* a grab that missed is tried again at once */ /* one that is late for its turn as it gets there waits for the next: that leg trails, and that arm */ if (landing(S, L, l, q, T, tired)) reach(q, T, l.arm ? 0.14 * L.arm / 0.55 : 0.105 * L.leg / 0.835, l.arm ? PALM : TOE); else if (q.m === 2) loose(q); if (q.m === 1 && l.arm && S.n_ < 3 && T > 0.2) { q.lift = -0.2 * L.arm / 0.55; q.hop = 0.7; q.round = -l.side; } /* from behind it, where a running arm is, and past its own ribs: not over the back of its head */ }
    else if (q.m === 1 && q.u < 0.62 && landing(S, L, l, q, (1 - q.u) * q.T, tired)) put(q.g, G[0], G[1], G[2]);
    if (q.m === 2 && !l.arm && tired > 0.35 && !S.flat) { q.c[1] -= (tired - 0.35) * 1.7 * dt; q.m = 3; }                          // the boots begin to go
    // Open the elbow or knee on the way up to clear the wall, then
    // tuck it back under the new hold without moving the contact itself.
    const clear = q.m === 1 ? sin(PI * q.u) ** 2 : 0;
    if (l.arm) { facing(l, q, S.n, S.u[0] - S.x[0] * 0.18 * l.side, S.u[1], S.u[2] - S.x[2] * 0.18 * l.side, kk); pole(S, q, (0.4 + 0.15 * clear) * l.side, -0.95, 0.4, kk); }
    else {
      // Keep the toes under the hip sockets. With the pelvis farther back,
      // the knee can fold toward the wall without swinging around the hip.
      boot(S, l, q, 0.62 - 0.19 * clear, kk, true);
      pole(S, q, (0.1 + 0.035 * clear) * l.side, 0.76, -0.58, kk);
    }
  }
}
const pow = Math.pow, loose = (q) => { q.m = 0; };
/* Where a limb will be wanted in t seconds, on the wall. A little to one side or the other each time: nobody's hands go up a ladder where there is none. */
function landing(S, L, l, q, t, tired) { const s = M.s, w = sin(q.n * 2.4 + l.i * 1.7), y = l.arm ? l.j[1] + sqrt(max(0.01, pow((L.arm + 0.075) * (0.84 - 0.04 * ease(0.95, 0.65, s)), 2) - pow(0.38 * L.leg, 2))) * (1 - 0.06 * abs(w)) - 0.08 * tired : l.j[1] - L.leg * (0.49 + 0.09 * tired + 0.02 * w), a = l.arm ? l.side * (abs(l.j[0]) + 0.045) + 0.025 * w : l.side * 0.095 + 0.012 * w; const x = M.x + S.v[0] * t + S.x[0] * a * s - S.n[0] * gap(S) * s, z = M.z + S.v[2] * t + S.x[2] * a * s - S.n[2] * gap(S) * s; return find(S, x, M.y + S.v[1] * t + y * s, z, 0.4); }

/* Where a limb hangs from, in the room: where it did in the last picture, or near enough. Into G. */
function root_(A, S, l, q) { if (q.sure) return put(G, q.s[0], q.s[1], q.s[2]); const j = A.J[0], p = l.j; rot(spun(S.t[0], S.t[1], S.t[2], q1), p[0] - j[0], p[1] - j[1], p[2] - j[2], G); G[0] += j[0] + S.p[0]; G[1] += j[1] + S.p[1]; G[2] += j[2] + S.p[2]; return G; }
/* A whole turn of the body, asked for as a turn: the same one, whichever way round is nearer to where it has got to. */
function turned(S, q) { axis(q, S.T); const l = hypot(S.T[0], S.T[1], S.T[2]); if (l > 2 && dot(S.T, S.t) < 0) { const k = (l - TAU) / l; S.T[0] *= k; S.T[1] *= k; S.T[2] *= k; } }
/* A step or a grab: loose, or holding somewhere that will no longer do, and nobody else on their way. */
const moving = (S) => { for (const q of S.limbs) if (q.m === 1) return true; return false; };

/* ---- over an edge ---- hands on it and there they stay, while the whole of the body goes up past them: hung from it, elbows down; then over it, elbows back, pressing it down; and a foot comes up beside them and stands. */
function edge(F, A, S, H, L, dt) {
  const s = M.s; if (!S.e) { S.e = ledge(S, H, L); S.late = 0; } const E = S.e; if (!E.ok) { S.P.fill(0); S.T.fill(0); S.B.fill(0); for (const q of S.limbs) loose(q); return; } square(S); S.soft = 30;
  const e = (E.top - M.y) / s, d = gap(S), arm = L.arm + 0.06, kk = 1 - exp(-dt * 24), sN = L.sh - e /* how far its shoulders would be over the edge, if it stood up straight */, on = max(0, 0.15 - d), sW = min(sN, arm * 0.84 + on * 0.8), drop = sN - sW, a = ease(0, E.high ? 0.6 : 0.4, drop) * (E.high ? 1.15 : 1), hang = 1 - ease(-0.35, 0.25, sN);
  inv(M.q, S.n[0], 0, S.n[2], a2); S.yaw = atan2(a2[0], a2[2]) * (1 - ease(0, 0.6, -d)); { const near = (mix(0.3, 0.5, hang) - 0.12 * (1 - ease(0.25, 0.8, e / L.leg))) * L.leg /* over it, once they are higher than it is */, off = min(0, near - d); put(S.P, a2[0] * off, max(-(A.J[0][1] - 0.54 * L.leg), -max(0, drop - L.up * (1 - cos(a)))), a2[2] * off); } put(S.T, -a * 0.4 - 0.06 * hang, S.yaw, 0); S.B.fill(0); S.B[0] = -a * 0.38; S.B[3] = -a * 0.28 + 0.12 * hang; S.B[6] = a * 0.3 + 0.12 + 0.12 * hang; S.B[9] = a * 0.5 + 0.24 + 0.26 * hang; /* it looks where it is going: up at the edge, and then over it, and not at its hands */ if (E.high) { const w = (E.lead === 3 ? 1 : -1) * ease(0.1, 0.5, S.late += dt * 4) * (1 - ease(0.35, 0.9, a)); S.T[2] = 0.1 * w; S.B[2] = -0.12 * w; S.B[5] = -0.08 * w; S.B[4] = -0.12 * w; } /* a knee is brought up, and that hip with it */
  // Transfer weight from the palms to the first boot as it clears
  // the lip. Drive the shift by height so low vaults finish sooner.
  const plant = ease(0.65, 0.05, e / L.leg) * (1 - ease(0.05, 0.55, -d));
  const shift = L[E.lead].side * plant;
  inv(M.q, S.x[0], S.x[1], S.x[2], a3);
  S.P[0] += a3[0] * 0.045 * shift;
  S.P[2] += a3[2] * 0.045 * shift;
  S.B[4] += 0.095 * shift;
  S.B[9] -= 0.14 * plant;
  const a2_ = put(a4, a2[0], a2[1], a2[2]); for (let i = 0; i < 4; i++) {
    const l = L[i], q = S.limbs[i]; if (q.m === 3) q.m = 2;
    if (l.arm) {
      if (E.done[i] || !E.high && i !== E.hand) { loose(q); continue; } const k = mix(0.5, 1, ease(-0.25, 0.2, sN)), w = 1 - k * 0.999; put(a3, S.n[0] * w, k, S.n[2] * w); unit(a3); const g1 = a3[0], g2 = a3[1], g3 = a3[2];
      if (!E.set[i]) { E.set[i] = 1; const x = l.side * (abs(l.j[0]) + 0.05) * s; G[0] = M.x - S.n[0] * d * s + S.x[0] * x - S.n[0] * 0.05 * s; G[2] = M.z - S.n[2] * d * s + S.x[2] * x - S.n[2] * 0.05 * s; G[1] = E.top; if (hit(G[0], E.top + 0.3 * s, G[2], G[0], E.top - 0.3 * s, G[2])) G[1] = TR.y; reach(q, 0.14 + 0.03 * i, 0.03, PALM); q.hop = 0.9; if (e > l.j[1]) { q.lift = 0.06; q.hop = 0.5; q.round = 2.2 * l.side; } /* up from its side to over its head, and round its own shoulder on the way: a short arm went through it */ }
      else if (q.m === 1 && q.over > 0.02 && e < 0.3 * L.leg) { E.done[i] = 1; loose(q); continue; }
      else if (q.m === 1 && q.over > 0 && q.u > 0.75) q.u = max(0.7, q.u - dt / q.T); // not there yet: the arm is out for it, and the edge is coming
      else if (q.m === 2 && (d < -0.12 || q.far > 0 && sN > 0)) { E.done[i] = 1; loose(q); continue; }
      put(a2, g1, g2, g3); facing(l, q, a2, -S.n[0] * g2 + S.x[0] * 0.2 * -l.side, 0.7 * (1 - k), -S.n[2] * g2 + S.x[2] * 0.2 * -l.side, kk); pole(S, q, 0.6 * l.side, mix(0.15, -0.8, hang), mix(0.85, 0.45, hang), kk); continue;
    }
    const lead = i === E.lead, hp = l.j[1] + S.p[1];
    if (E.set[i] < 2 && (lead ? e < L.leg * 0.56 + S.p[1] * 0.3 && d + dot(S.p, a2_) < 0.75 * L.leg : d < 0.2 || e < 0.1)) { // up onto it: the first beside the hands, the other past them to where the body is going
      const x = l.side * (abs(l.j[0]) + 0.01) * s, inn = (lead ? 0.26 : clamp(E.go + 0.1, 0.3, 0.6)) * s; G[0] = S.o[0] + S.x[0] * 0 - S.n[0] * inn; G[2] = S.o[2] - S.n[2] * inn; { const t = ((M.x - S.o[0]) * S.x[0] + (M.z - S.o[2]) * S.x[2]) + x; G[0] += S.x[0] * t; G[2] += S.x[2] * t; } G[1] = E.top; if (hit(G[0], E.top + 0.35 * s, G[2], G[0], E.top - 0.35 * s, G[2])) G[1] = TR.y; E.set[i] = 2; const from_ = q.m; reach(q, 0.17, 0.05, BALL); q.hop = 1; q.m = 1; q.was = q.was || from_;
    } else if (E.set[i] === 2) { if (q.m === 2 && (q.over > 0 || q.past > 0.02)) loose(q); else if (q.m === 1 && q.over > 0 && q.u > 0.8) q.u = max(0.78, q.u - dt / q.T); }
    else if (E.high && lead && q.m === 1 && find(S, M.x - S.n[0] * d * s + S.x[0] * l.side * (abs(l.j[0]) + 0.1) * s, M.y + (hp - L.leg * 0.34) * s, M.z - S.n[2] * d * s + S.x[2] * l.side * (abs(l.j[0]) + 0.1) * s, 0.4)) { q.u = min(q.u, 0.84); put(q.g, G[0] + S.v[0] * (1 - q.u) * q.T, G[1] + S.v[1] * (1 - q.u) * q.T, G[2] + S.v[2] * (1 - q.u) * q.T); } /* and stays up, going with it, till there is a top to put it on: put down on the wall it was behind again at once, and both legs hung */
    else if (E.high && (q.m === 0 && !E.set[i] || q.m === 2 && q.far > 0)) { E.set[i] = 1; const x = l.side * (abs(l.j[0]) + (lead ? 0.1 : 0.05)), T = lead ? 0.2 : 0.09 /* one boot stamps on the wall and pushes, and the other knee is already on its way to the top */, y = min(hp - L.leg * (lead ? 0.34 : 0.5), e - 0.12); if (find(S, M.x - S.n[0] * d * s + S.x[0] * x * s, M.y + S.v[1] * T + y * s, M.z - S.n[2] * d * s + S.x[2] * x * s, 0.4)) reach(q, T, lead ? 0.16 : 0.08, TOE); else loose(q); }
    if (E.set[i] === 2) { facing(l, q, UP, -S.n[0], 0, -S.n[2], kk); pole(S, q, 0.3 * l.side, 0.5, -0.7, kk); } else boot(S, l, q, 0.65, kk);
  }
}
const UP = [0, 1, 0];
/* Where the edge is. The top is told or found; the face under it is found; and which hand and foot go first is up to the ledge. */
function ledge(S, H, L) {
  const E = { ok: false, top: 0, high: true, lead: 3, hand: 0, go: 0.7, set: [0, 0, 0, 0], done: [0, 0, 0, 0] }, s = M.s; let fx = H.fx, fz = H.fz; if (fx == null) { rot(M.q, 0, 0, -1, a3); fx = a3[0]; fz = a3[2]; } let x = H.x != null ? H.x : M.x, z = H.z != null ? H.z : M.z, top = H.top;
  if (top == null) { for (const a of [0.9, 0.6, 0.4]) if (hit(M.x + fx * a, M.y + 2.7, M.z + fz * a, M.x + fx * a, M.y - 0.3, M.z + fz * a) && TR.ny > 0.6) { top = TR.y; break; } if (top == null) return E; }
  put(S.n, -fx, 0, -fz); let got = false; for (const y of [0.07, 0.2, 0.4]) if (hit(x, top - y, z, x + fx * 1.4, top - y, z + fz * 1.4) && abs(TR.ny) < 0.7) { const h = hypot(TR.nx, TR.nz) || 1; put(S.n, TR.nx / h, 0, TR.nz / h); put(S.o, TR.x, top, TR.z); got = true; break; } if (!got) put(S.o, x + fx * 0.5, top, z + fz * 0.5); S.got = true; S.flat = false;
  E.ok = true; E.top = top; E.high = (top - M.y) / s > L.sh * 0.86; E.go = max(0.1, (1.1 - ((x - S.o[0]) * S.n[0] + (z - S.o[2]) * S.n[2])) / s); const odd = abs(Math.floor(top * 7 + x * 3)) % 2; E.lead = odd ? 3 : 2; E.hand = odd ? 0 : 1; return E;
}
/* A boot against a wall: the toe on it, and the heel out by so much. */
function boot(S, l, q, t, k, climbing = false) { const toe = climbing ? 0.1 : 0.4, cs = cos(t), sn = sin(t); put(a2, S.u[0] * cs + S.n[0] * sn, S.u[1] * cs + S.n[1] * sn, S.u[2] * cs + S.n[2] * sn); facing(l, q, a2, -S.n[0] * cs + S.u[0] * sn + S.x[0] * toe * l.side, S.u[1] * sn - S.n[1] * cs, -S.n[2] * cs + S.u[2] * sn + S.x[2] * toe * l.side, k); if (!climbing) pole(S, q, 0.55 * l.side, 0.5, -0.3, k); }

/* ---- stuck to it, and winding up ---- both feet flat on it and folded under, a hand on it to steady that, and the rest of the body turned to where it means to go. */
function cling(F, A, S, H, L, dt) {
  const s = M.s, q_ = clamp(H.q || 0, 0, 1), kk = 1 - exp(-dt * 20), lk = L.leg / 0.835; if (!S.got) { S.flat = false; if (H.n) { put(S.n, H.n[0], H.n[1], H.n[2]); unit(S.n); const y = M.y + (S.n[1] < -0.7 ? 1.2 : 0.9); if (hit(M.x, y, M.z, M.x - S.n[0] * 1.6, y - S.n[1] * 1.6, M.z - S.n[2] * 1.6)) put(S.o, TR.x, TR.y, TR.z); else { S.flat = true; put(S.o, M.x - S.n[0] * 0.4, M.y - S.n[1] * 1.8, M.z - S.n[2] * 0.4); } S.got = true; } else S.got = nearest(S, 0.85) ? true : 2; }
  if (S.got === 2 || S.n[1] > 0.7) { S.P.fill(0); S.T.fill(0); S.B.fill(0); for (const q of S.limbs) loose(q); return; } square(S); S.B.fill(0); S.soft = 17; const roof = S.n[1] < -0.7, arm = H.arm > 0 ? 1 : 0;
  const spin = S.first ? 0 : 0.3 * ease(0.4, 1.5, S.late); /* it lets itself out from the wall to turn round */ rot(M.q, 0, 0, -1, a3); const f = atan2(dot(a3, S.x), dot(a3, S.n)); let away = true, lat = 1, turn = 0, hd, lean;
  // Leave room to fold the knees during the inversion. Only plant
  // the boots once the hips are nearly aligned with the ceiling.
  if (roof) { hd = mix(0.7, 0.58, q_) * lk + S.give + spin; lean = 0.5 + 0.12 * q_; put(S.P, 0, (S.o[1] - M.y) / s - hd - A.J[0][1], 0); q3.x = q3.y = q3.w = 0; q3.z = 1; turned(S, times(q3, spun(-lean, 0, 0, q1), q2)); S.B[0] = -0.5 - 0.1 * q_; S.B[3] = -0.75 - 0.1 * q_; S.B[6] = 0.35; S.B[9] = 0.7; lat = 1; }
  else {
    if (S.out == null) S.out = abs(f) < 2; S.out = abs(f) < (S.out ? 2.25 : 1.85); away = S.out; const to = away ? clamp(f, -0.7, 0.7) : (f < 0 ? -1 : 1) * (PI - min(PI - abs(f), 0.6)); turn = to - f; lat = away ? -1 : 1;
    const space = away ? 0.06 * ease(1, 1.18, s) * (1 - ease(0.2, 0.7, q_)) : 0;
    hd = (away ? mix(0.5, 0.36, q_) : mix(0.5, 0.42, q_)) * lk + S.give + spin + space; lean = away ? 0.14 + 0.14 * q_ : 0.1 + 0.12 * q_; inv(M.q, S.n[0], S.n[1], S.n[2], a2); const off = hd - gap(S); put(S.P, a2[0] * off, -0.05 - 0.12 * q_, a2[2] * off); turned(S, times(spun(0, turn, 0, q1), spun(-lean, 0, 0, q3), q2)); const tw = clamp(-turn, -1.9, 1.9); S.B[1] = tw * 0.22; S.B[4] = tw * 0.38; S.B[7] = tw * 0.12; S.B[10] = tw * 0.28; if (away) { const o = arm ? -0.48 : 0.48; S.B[4] += o; S.B[1] += o * 0.3; S.B[10] -= o; S.B[7] -= o * 0.3; } S.B[0] = away ? 0 : -0.12 * q_; S.B[6] = lean * 0.4; S.B[9] = lean * 0.6 + 0.05;
  }
  { let m = 0; for (let i = 2; i < 4; i++) if (S.limbs[i].m > 1) m = max(m, S.limbs[i].past, -0.7 - S.limbs[i].over); S.give = clamp(S.give + (m > 0.004 ? 2 : m > -0.02 ? 0 : -0.05) * dt, 0, 0.24); } /* wound up as far as its own hips will fold, and no further */ const busy = moving(S), late = hypot(S.T[0] - S.t[0], S.T[1] - S.t[1], S.T[2] - S.t[2]); S.late = late; S.settled = late > 0.2 || S.first ? 0 : S.settled > 0.2 ? 1 : S.settled + dt; /* half way over there is nothing to take hold of */ for (let i = 0; i < 4; i++) {
    const l = L[i], q = S.limbs[i], sd = l.side * lat * (roof ? -1 : 1); if (late > 0.35 || S.first) q.tries = 0; if (q.m === 3) { q.m = 2; if (l.arm) q.sat = true; } if (q.m === 2 && q.tries > 1) q.sat = true; /* one better place may be looked for, once it has stopped turning; and after that it stays. Whoever cannot get comfortable on a wall hangs there uncomfortably, and does not go on trying */ /* it has only just got there, and the arm is not quite behind it. It used to be let go for that, and tried again, round and round, for as long as anybody hung there */ if (l.arm && i !== arm || late > (l.arm ? 0.45 : roof ? 0.26 : 0.6) && (q.m !== 2 || q.far > 0 || q.past > 0.1)) { loose(q); continue; } if (!l.arm && q.m === 2 && !q.sat && q.past > 0.12) { if (q.tries > 1 || S.settled > 0) q.sat = true; else { loose(q); q.rest = 0.1; } } if (!l.arm && q.m === 1 && q.past > 0.25) { loose(q); q.rest = 0.12; continue; } /* half way round, there is a place for it that no hip gets to, and a boot sent there was kicked up as high as its own shoulder. It hangs till there is a better one */ q.rest -= dt; if (!q.m && q.rest > 0) continue;
    // where it would like to be
    let x, y; if (l.arm) { root_(A, S, l, q); out(G[0], G[1], G[2], a3); const far = ((a3[0] - S.o[0]) * S.n[0] + (a3[1] - S.o[1]) * S.n[1] + (a3[2] - S.o[2]) * S.n[2]) / s, r = (L.arm + 0.07) * 0.8 /* with an elbow left in it */, dy = roof ? 0.12 : away ? -0.16 : 0.3, w = sqrt(max(0.004, r * r - far * far - dy * dy)); if (far * far + dy * dy > r * r * (q.m ? 1.3 : 1.05)) { loose(q); q.rest = 0.15; continue; } /* out of reach: and not in again for a hair */ x = sd * w; y = dy; const o = a3; put(G, o[0] + (S.x[0] * x + S.u[0] * y) * s, o[1] + (S.x[1] * x + S.u[1] * y) * s, o[2] + (S.x[2] * x + S.u[2] * y) * s); }
    else { const up = i === 2 ? 1 : 0; x = sd * (abs(l.j[0]) + (roof ? 0.07 : 0.1)); y = roof ? (up ? 0.2 : -0.12) * lk : l.j[1] - (away ? (up ? 0.34 : 0.5) : (up ? 0.38 : 0.6)) * lk; put(G, M.x + (S.x[0] * x + S.u[0] * y) * s, (roof ? S.o[1] : M.y) + (S.x[1] * x + S.u[1] * y) * s, M.z + (S.x[2] * x + S.u[2] * y) * s); }
    const tip = l.arm ? PALM : away || roof ? BALL : TOE, wants = q.m === 0 || q.m === 2 && (q.tip !== tip || !q.sat && (q.far > 0 || q.past > 0.2) || hypot(G[0] - q.c[0], G[1] - q.c[1], G[2] - q.c[2]) - abs((G[0] - q.c[0]) * S.n[0] + (G[1] - q.c[1]) * S.n[1] + (G[2] - q.c[2]) * S.n[2]) > (l.arm ? (q.sat ? 0.42 : 0.24) : 0.2) * s) && (!busy || !l.arm && dot(S.u, q.c) - dot(S.u, G) > 0.3 * s /* a boot left up beside its hands by the climb it came from does not wait its turn */) || l.arm && q.m === 2 && (q.sat ? q.tries < 2 && (q.over > 0.03 || q.past > 0.06) : q.far > 0.004 || q.past > 0.02);
    if (wants) { if (find(S, G[0], G[1], G[2], 0.9)) { if (q.tip !== tip) { const m = q.m; q.tip = tip; if (m) q.swap = true; } reach(q, l.arm ? 0.38 : S.settled >= 1 ? 0.36 : 0.13 + 0.03 * i, 0.08, tip); q.tries++; if (!l.arm && S.settled >= 1) q.gentle = true; /* it is hanging still, and moves a boot: in its own time */ if (l.arm) { q.round = 2.6 * sd; q.gentle = true; } /* and not through its own shoulder */ } else loose(q); }
    if (l.arm) { if (roof) { facing(l, q, S.n, S.u[0] + S.x[0] * 0.5 * sd, S.u[1], S.u[2] + S.x[2] * 0.5 * sd, kk); pole(S, q, 0.7 * sd, 0.1, 0.7, kk); } else if (away) { facing(l, q, S.n, S.x[0] * sd - S.u[0] * 0.35, S.x[1] * sd - S.u[1] * 0.35, S.x[2] * sd - S.u[2] * 0.35, kk); pole(S, q, 0.5 * sd, -0.6, 0.5, kk); } else { facing(l, q, S.n, S.u[0] + S.x[0] * 0.3 * sd, S.u[1], S.u[2] + S.x[2] * 0.3 * sd, kk); pole(S, q, 0.8 * sd, -0.6, 0.4, kk); } }
    else if (roof) { facing(l, q, S.n, S.u[0] + S.x[0] * 0.3 * sd, S.u[1], S.u[2] + S.x[2] * 0.3 * sd, kk); pole(S, q, 0.45 * sd, 0.8, 0.2, kk); }
    else if (away) { facing(l, q, S.n, S.x[0] * 0.45 * sd - S.u[0], -S.u[1], S.x[2] * 0.45 * sd - S.u[2], kk); pole(S, q, 0.55 * sd, -0.1, 0.8, kk); }
    else boot(S, l, q, 0.6, kk);
  }
}

/* ---- along a wall ---- slid along, on the sole of one boot and the flat of a hand, however fast. It was run on for a while when it was fast; but there is nothing in the movement that is a step (movement.js: crouched, and gripped), and it looked like somebody else's legs. */
function ride(F, A, S, H, L, dt) {
  const s = M.s, kk = 1 - exp(-dt * 22); if (!S.got || S.n_++ % 2 === 0) { if (H.n) put(a3, -H.n[0], 0, -H.n[2]); else if (S.got) put(a3, -S.n[0], 0, -S.n[2]); else rot(M.q, H.side || 1, 0, 0, a3); const X0 = a3[0], Z0 = a3[2]; let ok = false; for (const y of [0.9, 0.4, 1.4]) if (hit(M.x, M.y + y * min(1, s), M.z, M.x + X0 * 1.5, M.y + y * min(1, s), M.z + Z0 * 1.5) && abs(TR.ny) < 0.5) { put(S.n, TR.nx, TR.ny, TR.nz); put(S.o, TR.x, TR.y, TR.z); S.flat = false; S.got = ok = true; break; } if (!ok && !S.got) { S.got = S.flat = true; put(S.n, -X0, 0, -Z0); put(S.o, M.x + X0 * 0.4, M.y, M.z + Z0 * 0.4); } }
  square(S); S.soft = 20; const way = S.v[0] * S.x[0] + S.v[2] * S.x[2] < 0 ? -1 : 1, d = gap(S); inv(M.q, S.n[0], S.n[1], S.n[2], a2); const side = a2[0] > 0 ? -1 : 1 /* the wall is on its right */; S.B.fill(0);
  {
    const up = H.floor ? 0 : 1; if (up) { const off = 0.5 * L.leg - d; put(S.P, a2[0] * off, -0.06, a2[2] * off); put(S.T, 0.1, side * 0.3, side * 0.62); S.B[5] = -side * 0.12; S.B[4] = side * 0.2; S.B[11] = -side * 0.12; } else { S.P.fill(0); S.T.fill(0); }
    for (let i = 0; i < 4; i++) {
      const l = L[i], q = S.limbs[i]; if (l.side !== side || !l.arm && !up) { loose(q); continue; } root_(A, S, l, q); out(G[0], G[1], G[2], a3); let ok; if (l.arm) { const far = ((a3[0] - S.o[0]) * S.n[0] + (a3[2] - S.o[2]) * S.n[2]) / s, r = (L.arm + 0.07) * 0.86, w = sqrt(max(0.01, r * r - far * far)); ok = far < r && find(S, a3[0] + S.x[0] * way * w * 0.75 * s, a3[1] + w * 0.62 * s, a3[2] + S.x[2] * way * w * 0.75 * s, 0.7); } else ok = find(S, a3[0] + S.x[0] * way * 0.16 * L.leg * s, a3[1] - 0.84 * L.leg * s, a3[2] + S.x[2] * way * 0.16 * L.leg * s, 0.7);
      if (!ok) { loose(q); continue; } if (q.m === 0) reach(q, 0.13, 0.06, l.arm ? PALM : BALL); else if (q.m === 1) put(q.g, G[0] + S.v[0] * (1 - q.u) * q.T, G[1] + S.v[1] * (1 - q.u) * q.T, G[2] + S.v[2] * (1 - q.u) * q.T); else { q.m = 3; put(q.c, G[0], G[1], G[2]); }
      if (l.arm) { facing(l, q, S.n, S.u[0] + S.x[0] * way * 0.55, S.u[1], S.u[2] + S.x[2] * way * 0.55, kk); pole(S, q, -0.3 * way, -0.9, 0.5, kk); } else { put(a2, S.n[0] * 0.8 + S.u[0] * 0.6, S.n[1] * 0.8 + S.u[1] * 0.6, S.n[2] * 0.8 + S.u[2] * 0.6); unit(a2); facing(l, q, a2, S.x[0] * way, 0.1, S.x[2] * way, kk); pole(S, q, 0.8 * way, 0.2, 0.5, kk); }
    }
  }
}
/* ---- off it ---- the foot that was on it, or the nearer one, stays till the leg is straight. */
function kick(F, A, S, H, L, dt) {
  const s = M.s, kk = 1 - exp(-dt * 30); if (!S.e) { S.e = { i: -1 }; put(S.n, H.n[0], 0, H.n[2]); unit(S.n); let best = -9; for (let i = 2; i < 4; i++) { const q = S.limbs[i], v = (q.m > 1 ? 0.2 : 0) + (q.m ? 0.4 : 0) - q.over * 2 /* the one that is folded has something to push with */; if (v > best) { best = v; S.e.i = i; } } S.got = true; S.flat = false; if (hit(M.x, M.y + 0.6 * s, M.z, M.x - S.n[0] * 1.3, M.y + 0.6 * s, M.z - S.n[2] * 1.3)) put(S.o, TR.x, TR.y, TR.z); else { S.flat = true; put(S.o, M.x - S.n[0] * 0.4, M.y, M.z - S.n[2] * 0.4); } } square(S); S.soft = 26; S.P.fill(0); S.B.fill(0);
  inv(M.q, S.n[2], 0, -S.n[0], a2); put(S.T, a2[0] * 0.2, 0, a2[2] * 0.2); S.B[3] = 0.1;
  for (let i = 0; i < 4; i++) {
    const l = L[i], q = S.limbs[i]; if (i !== S.e.i || S.e.off) { loose(q); continue; } if (q.m === 3) q.m = 2; if (q.m < 2 && !S.e.go) { S.e.go = true; const d = gap(S); if (find(S, M.x - S.n[0] * d * s, M.y + (l.j[1] - 0.5 * L.leg) * s, M.z - S.n[2] * d * s, 0.6)) reach(q, 0.085, 0, BALL); else { S.e.off = true; loose(q); continue; } } else if (q.m === 2 && q.far > 0) { S.e.off = true; loose(q); continue; }
    if (q.tip === BALL) { rot(M.q, 0, 0, -1, a3); put(a2, S.n[0] * 0.8, 0.6, S.n[2] * 0.8); facing(l, q, a2, a3[0], 0.2 - 0.2, a3[2], kk); pole(S, q, a3[0] * S.x[0] + a3[2] * S.x[2], 0.2, 0.7, kk); } else boot(S, l, q, 0.5, kk);
  }
}

/* ---- from a rope ---- the arm that has it points where it goes, and the rest hangs from that. */
function rope(F, A, S, H, L, dt) {
  const s = M.s, kk = 1 - exp(-dt * 16), l = L[1], q = S.limbs[1]; S.soft = 9; S.B.fill(0); S.P.fill(0); root_(A, S, l, q); out(G[0], G[1], G[2], a3); put(D, H.x - a3[0], H.y - a3[1], H.z - a3[2]); unit(D); const x = D[0], y = D[1], z = D[2]; inv(M.q, z, 0, -x, a2); const m = acos(clamp(y, -0.2, 1)) * 0.42, h = hypot(a2[0], a2[2]) || 1; put(S.T, a2[0] / h * m, 0, a2[2] / h * m); S.B[9] = 0.12;
  rot(M.q, 0, 0, 1, S.n); square(S); const r = (L.arm + 0.09) * 0.96 * s; put(G, a3[0] + x * r, a3[1] + y * r, a3[2] + z * r); if (q.m === 0) reach(q, 0.14, 0, PALM); else if (q.m === 1) for (let c = 0; c < 3; c++) q.g[c] = G[c] + S.v[c] * (1 - q.u) * q.T; else { q.m = 3; put(q.c, G[0], G[1], G[2]); } facing(l, q, S.n, x, y, z, kk); pole(S, q, 0.7, -0.5, 0.3, kk); for (const i of [0, 2, 3]) loose(S.limbs[i]);
}

const DO = { climb, edge, cling, ride, kick, rope };
/** What is asked of the whole body for this frame, and then the body. Gives back what it remembers, or null when that is nothing. */
export function run(F, A, S, H, dt, was) {
  const L = limbsOf(A); if (!L) return null; if (H && !DO[H.kind]) H = null; if (!H && !S) return null; const r = F.root, b = F.bones; M.x = r.position.x; M.y = r.position.y; M.z = r.position.z; M.s = F.scale || 1; M.q = r.quaternion; if (!S) { S = fresh(L); S.x = [1, 0, 0]; S.u = [0, 1, 0]; } const k = SIZE.of(F), h = min(dt, 0.05);
  if (S.r && dt > 0) { const e = 1 - exp(-dt * 30), jump = hypot(M.x - S.r[0], M.y - S.r[1], M.z - S.r[2]) > 2.5; if (jump) { S.v.fill(0); for (const q of S.limbs) loose(q); } else for (let c = 0; c < 3; c++) { const w = ((c ? c > 1 ? M.z : M.y : M.x) - S.r[c]) / dt; S.v[c] += (w - S.v[c]) * (S.sure ? e : 1); } S.sure = !jump; } S.r = S.r || v3(); put(S.r, M.x, M.y, M.z);
  WAS = was; AN = A; S.first = !!H && H.kind !== S.kind; if (S.first) { S.kind = H.kind; S.n_ = 0; S.got = false; S.e = null; S.out = null; S.soft = 24; S.give = 0; } if (!H) S.kind = "";
  for (let i = 0; i < 4; i++) { const q = S.limbs[i]; q.was = q.m; }
  if (H) DO[H.kind](F, A, S, H, L, dt); else { S.P.fill(0); S.T.fill(0); S.B.fill(0); for (const q of S.limbs) loose(q); }
  // the trunk first, on its springs
  let left = 0; for (let c = 0; c < 3; c++) { follow(S.p, S.pv, c, S.P[c], S.pw, S.soft, h); follow(S.t, S.tv, c, S.T[c], S.tw, S.soft, h); left += abs(S.p[c]) + abs(S.t[c]) + (abs(S.pv[c]) + abs(S.tv[c])) * 0.02; } b[0].position.x += S.p[0]; b[0].position.y += S.p[1]; b[0].position.z += S.p[2]; nudge(b[0], S.t[0], S.t[1], S.t[2]);
  for (let i = 0; i < 12; i++) { follow(S.b, S.bv, i, S.B[i], S.bw, S.soft, h); left += abs(S.b[i]) + abs(S.bv[i]) * 0.02; } for (let i = 0; i < L.trunk.length && i < 4; i++) nudge(b[L.trunk[i]], S.b[i * 3], S.b[i * 3 + 1], S.b[i * 3 + 2]);
  for (let i = 0; i < 4; i++) {
    const l = L[i], q = S.limbs[i]; socket(l, b); put(q.s, hip[0], hip[1], hip[2]); q.sure = true; if (q.busy) { let m = 0; for (let c = 0; c < 9; c++) { settle(q.off, q.ov, c, 0, q.m ? q.wo : 20, h); m = max(m, abs(q.off[c]), abs(q.ov[c]) * 0.03); } if (m < 0.002) q.busy = false; }
    if (q.m) {
      const start = !q.was || q.swap; q.swap = false; if (start) { q.live = q.busy = false; if (was) from(b, l, was, q, k); } if (q.m === 1) travel(S, q, dt); { const o = q.over; q.over = bend(A, l, b, q, k, h); q.far = q.over + max(off_(S, h) / ((l.a + l.c) * M.s), q.was === 2 && !start ? min(0.15, q.over - o) : 0); if (q.m === 2 && q.sat) { /* an elbow folds only so fast, and may be a picture or two behind the hand it belongs to: it is let catch up, and the place is kept */ } else if (q.m === 2 && !q.busy) { touch(l, b, q.tip, k, a4); if (hypot(a4[0] - q.c[0], a4[1] - q.c[1], a4[2] - q.c[2]) > 0.012) { q.m = 3; q.far = max(q.far, 0.01); } } if (q.m === 2 && !q.sat && (q.past > 0.015 || q.over > 0.008)) q.m = 3; /* pulled off it: it slips, and the next picture lets it go or finds it somewhere better */ } q.calm = q.m === 2 && S.kind === "cling" && !start ? min(1, q.calm + dt * 4) : 0; q.sorry = q.calm > 0 ? (q.past > 0.008 || q.over > 0.004 ? 1 : max(0, q.sorry - dt * 1.2)) : 0;
      /* asked past what its hip or its shoulder does, it cannot be just where it is told, and there are two ways of not being there. It goes to one of them, softly, and does not flicker between */ if (q.calm > 0 && q.sorry > 0 && was) for (const i of [l.i, l.b, l.f]) { const o = i * 4, p = b[i].quaternion, e = 1 - min(1, q.calm * 2) * min(1, q.sorry * 2) * exp(-dt * 3.5), g = p.x * was[o] + p.y * was[o + 1] + p.z * was[o + 2] + p.w * was[o + 3] < 0 ? -1 : 1; q2.x = was[o] + (p.x * g - was[o]) * e; q2.y = was[o + 1] + (p.y * g - was[o + 1]) * e; q2.z = was[o + 2] + (p.z * g - was[o + 2]) * e; q2.w = was[o + 3] + (p.w * g - was[o + 3]) * e; norm(q2); if (bound(A, i, q2.x, q2.y, q2.z, q2.w, true)) p.set(OUT[0], OUT[1], OUT[2], OUT[3]); else p.set(q2.x, q2.y, q2.z, q2.w); }
     
      /* and will be, by the next picture */ if (start && was) { catchUp(b, l, q, was, true); }
    } else { if (q.was && was) catchUp(b, l, q, was); else if (q.busy) { let j = 0; for (const n of [l.i, l.b, l.f]) { nudge(b[n], q.off[j], q.off[j + 1], q.off[j + 2]); j += 3; const o = b[n].quaternion; if (bound(A, n, o.x, o.y, o.z, o.w, true)) o.set(OUT[0], OUT[1], OUT[2], OUT[3]); } } }
    if (q.busy) left += 1; if (q.m) left += 1;
  }
  return !H && left < 0.004 ? null : S;
}
/* Where a loose hand was when it was last drawn, and so where it reaches from. */
const KEEP = new Float64Array(12);
function from(b, l, was, q, k) { let j = 0; for (const i of [l.i, l.b, l.f]) { const p = b[i].quaternion, o = i * 4; KEEP[j++] = p.x; KEEP[j++] = p.y; KEEP[j++] = p.z; KEEP[j++] = p.w; p.set(was[o], was[o + 1], was[o + 2], was[o + 3]); } touch(l, b, q.tip, k, q.c, q.Q); /* and which way its elbow or knee pointed */ { rot(M.q, a1[0] - a2[0], a1[1] - a2[1], a1[2] - a2[2], D); if (hypot(D[0], D[1], D[2]) > 1e-4) unit(D); put(q.pole, D[0], D[1], D[2]); inv(M.q, D[0], D[1], D[2], q.ap); const o = l.f * 4; q.hq.x = was[o]; q.hq.y = was[o + 1]; q.hq.z = was[o + 2]; q.hq.w = was[o + 3]; q.tw = 0; { const p = b[l.b].position, r = b[l.f].position, c = (a1[0] * a2[0] + a1[1] * a2[1] + a1[2] * a2[2]) / (hypot(p.x, p.y, p.z) * hypot(r.x, r.y, r.z) || 1); q.fold = acos(clamp(c, -1, 1)); } q.live = true; } put(q.f, q.c[0], q.c[1], q.c[2]); j = 0; for (const i of [l.i, l.b, l.f]) { b[i].quaternion.set(KEEP[j], KEEP[j + 1], KEEP[j + 2], KEEP[j + 3]); j += 4; } }
