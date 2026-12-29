/* giants.js — a thing that size is not a creature you stand next to. It is somewhere you can go.
 *
 * Whatever is as big as a house (KIND by its height and its girth) is solid to you: you can stand on its foot, climb its leg, hang off its side with a lunge held, throw a line round it and walk about on its back.
 * Each has a box to every bone that is worth one, measured off its own skin (swarm.js) and carried on that bone, so what you hold is what you see: when the arm goes up you go up with it.
 *
 * Only you feel them. They are given to the world while your body takes its tick and taken away again (brush.js, W.mounts), because an arrow, a spell and another creature already know what a giant is, and would be
 * stopped a hand short of it by a box. A friend's body is moved on the friend's own machine, which does the same.
 *
 * They are moved once a picture, after they have been drawn, and whoever is on them goes with them (hero.js, carried): a train is the same thing and is done the same way.
 *
 * What it does about it: something that has had you on it for a while shivers, and then throws you. Hold on (a lunge, held) and you are still there afterwards. */
import * as THREE from "three"; import { S, emit, on } from "./state.js"; import * as H from "./hero.js"; import * as swarm from "./swarm.js"; import { wrapA, TAU } from "./util.js";

let W = null; export const init = (w) => { W = w; W.mounts = null; W.loosen = loosen; };
export const isGiant = (b) => !!b && !b.dead && !b.ghost && b.kind === "foe" && !b.swarm && (b.h >= 3 || b.r >= 1.8);
const M = new THREE.Matrix4(), I = new THREE.Matrix4(), V = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();

/* ---------------- what one is made of ---------------- */
const kinds = new Map();
/** The boxes of a kind, in the metres of its own drawing: { bone, m: where the middle of the box is and which way round, h: half its size }. A box lies along the flesh or square to the body, whichever is the closer fit. */
export function partsOf(k, scale) {
  if (kinds.has(k)) return kinds.get(k); const out = []; if (!swarm.has(k)) return out; const J = swarm.rig(k).J, g = swarm.shape(k, true).attributes, p = g.position.array, j = g.sj.array, w = g.sw.array, lie = swarm.girth(k), of = J.map(() => []);
  for (let v = 0; v < p.length / 3; v++) { let b = 0; for (let c = 1; c < 4; c++) if (w[v * 4 + c] > w[v * 4 + b]) b = c; of[j[v * 4 + b]].push(v); }
  const fit = (b, m) => { const l = [[], [], []]; I.copy(m).invert(); for (const v of of[b]) { V.set(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]).applyMatrix4(I); l[0].push(V.x); l[1].push(V.y); l[2].push(V.z); } const lo = [], hi = []; for (const q of l) { q.sort((a, c) => a - c); lo.push(q[Math.floor(q.length * 0.06)]); hi.push(q[Math.ceil(q.length * 0.94) - 1]); } return { lo, hi, v: (hi[0] - lo[0]) * (hi[1] - lo[1]) * (hi[2] - lo[2]) }; };
  J.forEach((o, b) => {
    if (of[b].length < 8) return; const A = new THREE.Matrix4().makeTranslation(...o); let best = fit(b, A), at = A; const d = lie[b]; if (d && Math.hypot(d[0], d[1], d[2]) > 0.05) { Y.set(d[0], d[1], d[2]).normalize(); X.set(1, 0, 0); if (Math.abs(Y.x) > 0.8) X.set(0, 0, 1); Z.crossVectors(X, Y).normalize(); X.crossVectors(Y, Z); const B = new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(...o), q = fit(b, B); if (q.v < best.v * 0.85) { best = q; at = B; } }
    const h = [0, 1, 2].map((i) => (best.hi[i] - best.lo[i]) / 2), s = h.slice().sort((a, c) => a - c); if (s[0] * scale < 0.12 || s[1] * scale < 0.17 || s[2] * scale < 0.3) return; // a finger, a quill, the skin of a wing: nothing to put a foot on
    const m = at.clone().multiply(M.makeTranslation((best.lo[0] + best.hi[0]) / 2, (best.lo[1] + best.hi[1]) / 2, (best.lo[2] + best.hi[2]) / 2)); m.premultiply(M.makeTranslation(-o[0], -o[1], -o[2])); out.push({ bone: b, m: m.clone(), h });
  });
  out.sort((a, b) => b.h[0] * b.h[1] * b.h[2] - a.h[0] * a.h[1] * a.h[2]); out.length = Math.min(out.length, 18); kinds.set(k, out); return out;
}
/* A slime has no bones. It is a drum, and it gives. */
const drum = (b) => [{ round: true, r: b.r * 0.92, y: b.h * 0.86 }];

/* ---------------- standing them up ---------------- */
const up = new Map(); export const near = up;
function brush(b, q) { return { kind: "giant", giant: b, part: q, planes: new Float64Array(48), np: 12, min: [0, 0, 0], max: [0, 0, 0], verts: [], faces: [], m: new THREE.Matrix4(), was: new THREE.Matrix4(), seen: 0, fresh: true }; }
function set(k) {
  const P = k.planes, e = k.m.elements, q = k.part, plane = (i, x, y, z, d) => { P[i * 4] = x; P[i * 4 + 1] = y; P[i * 4 + 2] = z; P[i * 4 + 3] = d; };
  if (q.round) { const x = e[12], y = e[13], z = e[14]; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, c = Math.cos(a), s = Math.sin(a); plane(i, c, 0, s, c * x + s * z + q.r); } k.min = [x - q.r * 1.09, y - 0.4, z - q.r * 1.09]; k.max = [x + q.r * 1.09, y + q.y, z + q.r * 1.09]; plane(8, 0, 1, 0, k.max[1]); plane(9, 0, -1, 0, -k.min[1]); plane(10, 0, 1, 0, k.max[1]); plane(11, 0, -1, 0, -k.min[1]); return; }
  const r = [0, 0, 0]; for (let a = 0; a < 3; a++) { const x = e[a * 4], y = e[a * 4 + 1], z = e[a * 4 + 2], l = Math.hypot(x, y, z) || 1, h = q.h[a] * l, d = (x * e[12] + y * e[13] + z * e[14]) / l; plane(a * 2, x / l, y / l, z / l, d + h); plane(a * 2 + 1, -x / l, -y / l, -z / l, h - d); for (let i = 0; i < 3; i++) r[i] += Math.abs(e[a * 4 + i]) * q.h[a]; }
  for (let i = 0; i < 3; i++) { k.min[i] = e[12 + i] - r[i]; k.max[i] = e[12 + i] + r[i]; plane(6 + i * 2, i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0, k.max[i]); plane(7 + i * 2, i === 0 ? -1 : 0, i === 1 ? -1 : 0, i === 2 ? -1 : 0, -k.min[i]); }
}
/** What of them you have hold of, if anything: { giant, part }. */
export function under(me) { const k = me.lungeStuck ? me.stuckOn : me.mantle || me.climbing ? me.climbOn : me.onGround ? me.groundBrush : null; return k && k.giant ? k : null; }
/** Whose back you are on. */
export const mount = (me) => { const k = me && under(me); return k ? k.giant : null; };

let whose = null, since = -9, on_ = 0, shiver = 0, last = null, vel = [0, 0, 0], told = false; const list = [];
export function update(dt, me) {
  if (!W || S.mode !== "play") return; list.length = 0;
  for (const b of S.foes) {
    if (!isGiant(b) || !b.fig || Math.hypot(b.x - me.x, b.z - me.z) > b.r + 16 || Math.abs(b.y - me.y) > b.h + 14) continue; let g = up.get(b); if (!g) up.set(b, (g = { k: (b.fig.bones.length ? partsOf(b.fig.model, b.fig.scale) : drum(b)).map((q) => brush(b, q)) })); const f = b.fig; g.t = S.time; if (f.bones.length) f.root.updateMatrixWorld(true);
    for (const k of g.k) { k.was.copy(k.m); if (k.part.round) k.m.makeRotationY(b.face).setPosition(f.root.position); else k.m.multiplyMatrices(f.bones[k.part.bone].matrixWorld, k.part.m); if (k.fresh || Math.hypot(k.m.elements[12] - k.was.elements[12], k.m.elements[14] - k.was.elements[14]) > 6) { k.was.copy(k.m); k.fresh = false; } set(k); list.push(k); }
  }
  for (const [b, g] of up) if (g.t !== S.time) up.delete(b); W.mounts = list.length ? list : null;
  const held = under(me) || foot(me); S.mounted = held && !me.dead ? held.giant : null;
  if (held && list.includes(held) && dt > 0) ride(held, me, dt); else { if (last && !me.onGround && !me.dead && S.time - since > 0.15) { thrown(me); last = null; } else if (last && S.time - since > 0.15) last = null; on_ = Math.max(0, on_ - dt * 0.5); shiver = 0; }
  if (!me.dead) for (const k of list) if (k !== held) out(k, me, held && held.giant === k.giant);
  for (const b of up.keys()) b.was_ = b.face;
  for (const b of up.keys()) b.was_ = b.face;
}
/* A back is never still, and falls away under the feet by a finger at a time. Whoever was stood on it, and has not jumped, still is. */
const F = { fraction: 1 }; function foot(me) {
  if (!last || me.onGround || me.vy > 1 || me.climbing || me.mantle || me.swim || me.lunge || me.hook || me.dead || S.time - since > 0.15) return null; const h = me.crouched ? 0.6 : 0.9; W.feel = true; W.trace(me.x, me.y + h + 0.12, me.z, me.x, me.y + h - 0.5, me.z, 0.4, h, 0.4, F); W.feel = false; if (F.fraction >= 1 || F.startsolid || !F.brush || F.brush.giant !== last.giant || F.ny < 0.4) return null;
  me.y = F.y - h; me.vy = 0; me.onGround = true; me.gnx = F.nx; me.gny = F.ny; me.gnz = F.nz; me.groundBrush = F.brush; me.groundKind = "giant"; return F.brush;
}
function ride(k, me, dt) {
  const b = k.giant, was = [me.x, me.y, me.z], a = b.was_ == null ? 0 : wrapA(b.face - b.was_); M.copy(k.was).invert().premultiply(k.m); /* rounding, and a scale in the bones, are not to turn anybody inside out */ if (!M.elements.every(Number.isFinite)) return; H.carried(M, Math.abs(a) < 0.5 ? a : 0, false); const v = [(me.x - was[0]) / dt, (me.y - was[1]) / dt, (me.z - was[2]) / dt];
  const e = M.elements, turn = (x, y, z) => { V.set(e[0] * x + e[4] * y + e[8] * z, e[1] * x + e[5] * y + e[9] * z, e[2] * x + e[6] * y + e[10] * z).normalize(); return V; }; if (me.lungeStuck) { turn(me.lnx, me.lny, me.lnz); me.lnx = V.x; me.lny = V.y; me.lnz = V.z; } if (me.mantle) { const q = me.mantle; V.set(q.x0, q.y0, q.z0).applyMatrix4(M); q.x0 = V.x; q.y0 = V.y; q.z0 = V.z; V.set(q.x1, q.y1, q.z1).applyMatrix4(M); q.x1 = V.x; q.y1 = V.y; q.z1 = V.z; }
  /* it got up, or was put somewhere else, between two pictures: that is not a pace anybody could be thrown at */ if (Math.hypot(...v) < 40) for (let i = 0; i < 3; i++) vel[i] += (v[i] - vel[i]) * Math.min(1, dt * 14); last = k; since = S.time;
  // stood on a fist that is being swung: it is not a place to stand. Held on to, it is
  if (me.onGround && !me.lungeStuck && Math.hypot(...vel) > 12) { me.onGround = false; me.groundTicks = -1; thrown(me); last = null; return; }
  buck(b, me, dt);
}
/* Off it, however that came about: you leave at the pace of what you left. */
function thrown(me) { const s = Math.hypot(...vel), k = s > 11 ? 11 / s : 1; me.vx += vel[0] * k; me.vy += Math.max(0, vel[1] * k); me.vz += vel[2] * k; vel = [0, 0, 0]; }
/* It has had enough of you. A shiver first, long enough to take hold in. */
function buck(b, me, dt) {
  const calm = b.asleep || b.still || b.st.frozen > 0 || b.st.stun > 0 || b.st.root > 3; if (b !== whose) { whose = b; on_ = shiver = 0; } /* what one of them has put up with is nothing to the next */ on_ += calm ? 0 : dt; if (!told) { told = true; emit("say", "It is solid. Climb it. Hold a lunge when it shivers."); }
  if (on_ > 5.5 && !shiver) { shiver = 0.95; emit("howl", b); emit("shake", 0.25); }
  if (shiver > 0) { b.shiver = shiver; shiver -= dt; if (shiver <= 0) { shiver = 0; on_ = me.lungeStuck ? 1.5 : 0; b.shiver = 0; emit("shake", 0.5); if (!me.lungeStuck) { const x = me.x - b.x, z = me.z - b.z, l = Math.hypot(x, z) || 1; me.climbing = false; me.mantle = null; me.shove(x / l * 8, 8.5, z / l * 8); last = null; vel = [0, 0, 0]; emit("bucked", b); } else emit("heldOn", b); } }
}
/* What you are already inside of does not hold you: you go out of it as you like, and out() helps. Else two of them, a head and a shoulder, are a trap, and the way out of a trap is a metre straight up (movement.js, unstick). */
function loosen(me) { const h = me.crouched ? 0.6 : 0.9, y = me.y + h, held = under(me); for (const k of list) { const P = k.planes; let in_ = 1e9; for (let i = 0; i < k.np && in_ > 0; i++) in_ = Math.min(in_, P[i * 4 + 3] + Math.abs(P[i * 4]) * 0.4 + Math.abs(P[i * 4 + 1]) * h + Math.abs(P[i * 4 + 2]) * 0.4 - P[i * 4] * me.x - P[i * 4 + 1] * y - P[i * 4 + 2] * me.z); k.nonsolid = in_ > (k === held ? 0.25 : 0.015); } }
export const shivering = () => shiver;
/* It has put a foot where you were. You are moved out by the shortest way, and never through a wall. */
const T = { fraction: 1 }; function out(k, me, same) {
  const P = k.planes, h = me.crouched ? 0.6 : 0.9, w = 0.4, y = me.y + h; let best = -1e9, at = -1; if (me.x + w < k.min[0] || me.x - w > k.max[0] || me.y + 2 * h < k.min[1] || me.y > k.max[1] || me.z + w < k.min[2] || me.z - w > k.max[2]) return;
  for (let i = 0; i < k.np; i++) { const x = P[i * 4], n = P[i * 4 + 1], z = P[i * 4 + 2], d = x * me.x + n * y + z * me.z - P[i * 4 + 3] - Math.abs(x) * w - Math.abs(n) * h - Math.abs(z) * w; if (d > 0) return; if (n < (same ? 0.4 : -0.5)) continue; /* not into the ground; and a shoulder that comes up beside the head you are on lifts you, and does not push you off */ if (d > best) { best = d; at = i; } }
  if (at < 0 || best > -0.004) return; const go = Math.min(same ? 0.12 : 0.5, -best + 0.004), x = P[at * 4], n = P[at * 4 + 1], z = P[at * 4 + 2], m = W.mounts; W.mounts = null; W.trace(me.x, y + 0.05, me.z, me.x + x * go, y + 0.05 + n * go, me.z + z * go, w * 0.95, h * 0.95, w * 0.95, T); W.mounts = m; if (T.startsolid) return; me.x = T.x; me.y = Math.max(me.y, T.y - h - 0.05); me.z = T.z; const v = me.vx * x + me.vz * z; if (v < 0) { me.vx -= v * x; me.vz -= v * z; }
}

export function clear() { up.clear(); list.length = 0; if (W) W.mounts = null; last = whose = null; on_ = shiver = 0; }
on("slain", (b) => { up.delete(b); if (last && last.giant === b) last = null; });
