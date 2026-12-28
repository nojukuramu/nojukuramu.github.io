/* react.js — the last hand on every pose: what a body does about what is done to it.
 *
 * Whatever poses a figure (sums, clips, a bake, a hand) says what it means to do. This is the body it means to do it with. In order, on whatever has been posed:
 *   struck     a blow goes in where it landed and which way it was going, and each bone gives by how near it is, how it hangs and how loose it is; the muscles
 *              there go slack for a moment and come back (Zordan and Hodgins, "Motion capture-driven simulations that hit and react", 2002)
 *   thrown     what is loose is left behind by a start and carried on by a stop: arms, heads, tails, wings
 *   poised     (asked for by pose.js before it places the feet) a push has to be stood up to. The body is a weight on a stick; where it would have to put a foot to
 *              stop is x + v·√(h/g) (Pratt's capture point), and if that is not between its feet, a foot goes there
 *   stepped    where the next foot goes, and where the last one stays (step.js)
 *   holding    hands and feet on a wall, an edge, a ceiling: whatever is not the floor (hold.js), when st.grip says so
 *   held       no joint past what it can do (anatomy.js)
 *   fallen     and when it is dead, or in the air and not by choice, ragdoll.js has it until it is not
 * The first four are for everybody, always, and cost a few millionths of a second. The last can be turned off (ENV.ragdoll): then they fall the way they are drawn falling.
 *
 *   run(F, st, dt)        after posing; st is pose()'s, and { loose: thrown through the air and not by choice }
 *   poise(F, st, dt, on)  { x, z: how far the body has gone, L, R: [across, ahead, up] for each foot } or null
 *   F.hitN, hitP, hitA, hitY: whoever strikes it counts the blow, how hard 0..1, from which side (0 ahead of it), how high up. st.stagger going up is taken for one too.
 * Looks only: nothing here moves anybody in the game's own reckoning, so a friend's machine need not agree about how an arm fell. */
import { anatomy, fit } from "./anatomy.js"; import * as rag from "./ragdoll.js"; import * as walk from "./step.js"; import * as stairs from "./stairs.js"; import { carry } from "./torso.js"; import * as hold_ from "./hold.js";
/* What it needs to know of wherever it is, set by whoever has it (js/flesh.js, for this game). A figure is { root, bones, scale }: anything with position and quaternion will do, three.js or not. */
export const ENV = { now: () => performance.now() / 1000, eye: { x: 0, y: 0, z: 0 }, far: 46 /* metres past which nobody can see an arm give */, always: () => false, ragdoll: () => true, most: () => 8, steps: () => 4, feet: () => 22 /* metres within which feet look for the ground */, girth: () => null, key: (F) => F.model || null };
export const setWorld = (w) => { rag.setWorld(w); walk.setWorld(w); stairs.setWorld(w); hold_.setWorld(w); }; const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const { sin, cos, exp, hypot, min, max, abs, sqrt } = Math;

/* ---------------- whose body ---------------- */
const kinds = new Map();
export function bodyOf(F) {
  if (F.anatomy !== undefined) return F.anatomy; const b = F.bones; if (!b || b.length < 4) return (F.anatomy = null); const key = ENV.key(F); if (key && kinds.has(key)) return (F.anatomy = kinds.get(key));
  const n = b.length, P = b.map((q) => b.indexOf(q.parent)), J = []; for (let i = 0; i < n; i++) { const r = b[i].userData.rest || b[i].position, p = P[i] < 0 ? [0, 0, 0] : J[P[i]]; J.push([p[0] + r.x, p[1] + r.y, p[2] + r.z]); }
  const A = anatomy(P, J, ENV.girth(F)); if (key) kinds.set(key, A); return (F.anatomy = A);
}
const made = (F, A) => (F.flesh = { off: new Float64Array(A.n * 3), vel: new Float64Array(A.n * 3), was: new Float64Array(A.n * 4), fix: new Float64Array(A.n * 3), wasDt: 0, n: F.hitN || 0, hurt: 0, slack: 0, t: 0, live: false, at: -9, px: 0, py: 0, pz: 0, vx: 0, vy: 0, vz: 0, blow: null, toBalance: 0, toSprings: 0, bal: null, sx: 0, sz: 0, su: 0, sw: 0, rag: null, dead: null, from: null, fromT: 0, fromAt: null, calm: 0, clutch: 9 });

export const begin = (F) => { const A = bodyOf(F); return A ? F.flesh || made(F, A) : null; };
/** Has it been hit since it was last asked? */
function sense(F, L, st) {
  let p = 0; const n = F.hitN || 0, s = st.stagger || 0; if (n !== L.n) p = clamp(F.hitP || 0.2, 0.08, 1); else if (s > L.hurt + 0.12) p = min(1, s); L.n = n; L.hurt = s; if (!p) return;
  const a = F.hitA || 0, A = F.anatomy, y = F.hitY != null ? clamp(F.hitY / (F.scale || 1), 0.1, A.tall) : A.tall * (A.kind === "biped" ? 0.78 : 0.7); L.blow = { a, p, y, x: sin(a), z: cos(a), t: ENV.now() }; L.toBalance = L.toSprings = p; L.slack = max(L.slack, p); if (p > 0.22) L.clutch = 0;
}

/* ---------------- standing up to it ---------------- */
const WO = sqrt(9.81 / 0.95), HX = 0.17, HZ = 0.14;
export function poise(F, st, dt, on) {
  const A = bodyOf(F); if (!A || A.kind !== "biped") return null; const L = F.flesh || made(F, A); sense(F, L, st); let B = L.bal; const p = L.toBalance; L.toBalance = 0; if (!B) { if (!p || !on) return null; B = L.bal = { x: 0, z: 0, vx: 0, vz: 0, L: [0, 0, 0], R: [0, 0, 0], f: -1, u: 0, a: [0, 0], b: [0, 0], secs: 0.2, up: 0.09 }; }
  if (!on) { const e = exp(-dt * 10); B.x *= e; B.z *= e; B.vx = B.vz = 0; B.f = -1; for (const f of [B.L, B.R]) for (let c = 0; c < 3; c++) f[c] *= e; if (abs(B.x) + abs(B.z) + abs(B.L[0]) + abs(B.L[1]) + abs(B.R[0]) + abs(B.R[1]) < 0.01) L.bal = null; return B; }
  if (p) { const k = p * 1.55 / max(1, sqrt(F.scale || 1)); B.vx += L.blow.x * k; B.vz += L.blow.z * k; } const h = min(dt, 0.05) / 2;
  for (let i = 0; i < 2; i++) {
    const qx = B.x + B.vx / WO, qz = B.z + B.vz / WO, mx = (B.L[0] + B.R[0]) / 2, mz = (B.L[1] + B.R[1]) / 2, px = clamp(qx * 2.1, mx - HX, mx + HX), pz = clamp(qz * 2.1, mz - HZ, mz + HZ); B.vx += (WO * WO * (B.x - px) - B.vx * 1.2) * h; B.vz += (WO * WO * (B.z - pz) - B.vz * 1.2) * h; B.x = clamp(B.x + B.vx * h, -0.45, 0.45); B.z = clamp(B.z + B.vz * h, -0.5, 0.5);
    if (B.f < 0) {
      const far = hypot((qx - mx) / HX, (qz - mz) / HZ), l = hypot(B.L[0] - qx, B.L[1] - qz) + (qx > mx ? 0 : 0.02), r = hypot(B.R[0] - qx, B.R[1] - qz) + (qx > mx ? 0.02 : 0); let go = -1, tx = 0, tz = 0;
      if (far > 1.1) { go = l > r ? 0 : 1; tx = clamp(qx * 1.25, -0.5, 0.5); tz = clamp(qz * 1.25, -0.55, 0.55); const o = go ? B.L : B.R, d = go ? 1 : -1; if ((tx - o[0]) * d < -0.12) tx = o[0] - 0.12 * d; B.secs = 0.23; B.up = 0.09; }         // and never across the other one
      else if (hypot(qx, qz) < 0.07) { const a = hypot(B.L[0], B.L[1]), b = hypot(B.R[0], B.R[1]); if (max(a, b) > 0.035) { go = a > b ? 0 : 1; B.secs = 0.3; B.up = 0.05; } }          // it is over: back to how you stand, a foot at a time
      if (go >= 0) { const f = go ? B.R : B.L; B.f = go; B.u = 0; B.a[0] = f[0]; B.a[1] = f[1]; B.b[0] = tx; B.b[1] = tz; }
    } else { const f = B.f ? B.R : B.L; B.u = min(1, B.u + h / B.secs); const e = smooth(0, 1, B.u); f[0] = B.a[0] + (B.b[0] - B.a[0]) * e; f[1] = B.a[1] + (B.b[1] - B.a[1]) * e; f[2] = sin(B.u * Math.PI) * B.up; if (B.u >= 1) { f[2] = 0; B.f = -1; } }
  }
  if (B.f < 0 && abs(B.x) + abs(B.z) < 0.006 && abs(B.vx) + abs(B.vz) < 0.02 && hypot(B.L[0], B.L[1]) + hypot(B.R[0], B.R[1]) < 0.075) L.bal = null; return B;
}
/** A hand goes to where it hurts, for as long as a second: [which hand, where from the chest, how much] or null. */
export function clutch(F, dt, left, idle) {
  const L = F.flesh; if (!L || !L.blow) return null; L.clutch += dt; const b = L.blow, c = cos(b.a), want = idle && c > -0.1 && L.clutch < 1.15 ? smooth(0.05, 0.25, L.clutch) * (1 - smooth(0.6, 1.15, L.clutch)) * min(1, b.p * 1.6) * smooth(-0.1, 0.35, c) : 0; L.held = (L.held || 0) + (want - (L.held || 0)) * (1 - exp(-dt * 9)); if (L.held < 0.01) return null; // however it is broken off, the hand comes away and does not vanish from there
  return { s: left ? -1 : -b.x > 0 ? 1 : -1, y: clamp(b.y - F.anatomy.J[2][1], -0.24, 0.16), x: -b.x * 0.13, z: -0.13 * max(0.4, c) - 0.03, w: L.held * 0.9 };
}

/* ---------------- the springs ---------------- */
/* What is planted, or on a haft, or taking aim, does not flap. */
const LEGS = /leg|shin|foot|paw|coxa|tibia|stub/;
function spring(F, A, L, st, dt, near) {
  const { off, vel } = L, h = min(dt, 0.04), b = F.bones, r = F.root.position, y = F.root.rotation.y, s = F.scale || 1; let on = L.live; const jump = !(dt > 0) || ENV.now() - L.at > 0.3 || hypot(r.x - L.px, r.z - L.pz) > 3 + 40 * dt;
  let gx = 0, gy = 0, gz = 0; if (!jump) { const e = 1 - exp(-dt * 30), k = 1 / dt, vx = (r.x - L.px) * k, vy = (r.y - L.py) * k, vz = (r.z - L.pz) * k, ox = L.vx, oy = L.vy, oz = L.vz; L.vx += (vx - ox) * e; L.vy += (vy - oy) * e; L.vz += (vz - oz) * e; const dx = L.vx - ox, dy = clamp(L.vy - oy, -3, 3), dz = L.vz - oz, c = cos(y), n = sin(y), l = hypot(dx, dz), m = l > 3 ? 3 / l : 1; gx = -(dx * c - dz * n) * m / s; gz = -(dx * n + dz * c) * m / s; gy = -dy / s; } else L.vx = L.vy = L.vz = 0; L.px = r.x; L.py = r.y; L.pz = r.z; L.at = ENV.now();
  if (jump && !L.toSprings) { if (on) { off.fill(0); vel.fill(0); L.live = false; } return; } const p = L.toSprings, B = L.blow; L.toSprings = 0; if (!near) { L.live = false; off.fill(0); vel.fill(0); return; }
  const busy = st.act || st.aiming || st.bow != null || st.charge > 0 || st.dash || st.climb || st.mantle || st.parry != null, two = F.anim && F.anim.two > 0.3, ground = st.ground !== false, shift = abs(gx) + abs(gy) + abs(gz) > 0.02; if (!on && !p && !shift) return; on = false; L.slack *= exp(-h * 4.5);
  for (const i of A.sim) {
    const o = i * 3, loose = A.loose[i]; if (!loose) continue; const role = A.role[i], arm = role === "arm" || role === "fore" || role === "hand"; if (arm && two || ground && A.kind !== "bird" && LEGS.test(role)) { if (off[o] || off[o + 1] || off[o + 2]) { const e = exp(-h * 14); for (let c = 0; c < 3; c++) { off[o + c] *= e; vel[o + c] *= e; } on = true; } continue; }
    const len = A.len[i], tx = A.tip[o] / len, ty = A.tip[o + 1] / len, tz = A.tip[o + 2] / len, tight = arm && busy ? 0.2 : 1;
    if (p) { // it turns the way its far end is pushed; a shoulder more than the other shoulder, and what is off to one side is spun
      const at = A.J[i][1] + A.tip[o + 1] * 0.5, d = (at - B.y) / (A.tall * 0.3), k = p * loose * tight * (0.3 + 0.9 * exp(-d * d)) * 3.7; vel[o] += (ty * B.z) * k; vel[o + 1] += (tz * B.x - tx * B.z) * k; vel[o + 2] += -(ty * B.x) * k; if (A.axis[i] === 1 && ty > 0) vel[o + 1] += B.x * B.z * k * 0.5 + (B.x > 0 ? 1 : B.x < 0 ? -1 : 0) * abs(B.x) * k * 0.45; }
    if (shift) { const k = loose * tight * (arm ? 0.5 : ty > 0 ? 0.16 : 0.42); vel[o] += (ty * gz - tz * gy) * k; vel[o + 1] += (tz * gx - tx * gz) * k; vel[o + 2] += (tx * gy - ty * gx) * k; }
    const w = A.quick[i] * (1 - 0.4 * L.slack), z = 0.42 + 0.25 * (1 - min(1, loose)), e = exp(-2 * z * w * h); let x = 0; for (let c = 0; c < 3; c++) { let v = (vel[o + c] - w * w * off[o + c] * h) * e; if (v > 13) v = 13; else if (v < -13) v = -13; vel[o + c] = v; off[o + c] = clamp(off[o + c] + v * h, -0.95, 0.95); x += abs(off[o + c]) + abs(v) * 0.05; }
    if (x < 0.004) { off[o] = off[o + 1] = off[o + 2] = vel[o] = vel[o + 1] = vel[o + 2] = 0; continue; } on = true; before(b[i].quaternion, off[o], off[o + 1], off[o + 2]);
  }
  // four feet stay where they are and the rest of it goes over them
  if (A.kind === "quad" || A.kind === "wyrm" || A.kind === "spider") { if (p && ground) { L.su += B.x * p * 1.5 * A.tall; L.sw += B.z * p * 1.5 * A.tall; } if (L.sx || L.sz || L.su || L.sw) { const w = 9, e = exp(-2 * 0.5 * w * h); L.su = (L.su - w * w * L.sx * h) * e; L.sw = (L.sw - w * w * L.sz * h) * e; L.sx += L.su * h; L.sz += L.sw * h; if (abs(L.sx) + abs(L.sz) + abs(L.su) * 0.05 + abs(L.sw) * 0.05 < 0.001) L.sx = L.sz = L.su = L.sw = 0; else { on = true; b[0].position.x += L.sx; b[0].position.z += L.sz; if (ground) for (const i of A.legs) { const y = max(0.1, A.J[i][1]); before(b[i].quaternion, L.sz / y, 0, -L.sx / y); } } } }
  L.live = on;
}
/* Turn a bone by a small turn, reckoned the way whoever it hangs from faces. */
function before(q, x, y, z) { const a = hypot(x, y, z); if (a < 1e-5) return; const s = sin(a / 2) / a, X = x * s, Y = y * s, Z = z * s, W = cos(a / 2), { x: bx, y: by, z: bz, w: bw } = q; q.set(W * bx + X * bw + Y * bz - Z * by, W * by - X * bz + Y * bw + Z * bx, W * bz + X * by - Y * bx + Z * bw, W * bw - X * bx - Y * by - Z * bz); }

/* ---------------- falling ---------------- */
function fall(F, A, L) {
  const r = F.root, s = F.scale || 1, B = L.blow && ENV.now() - L.blow.t < 0.5 ? L.blow : null, y = r.rotation.y, c = cos(y), n = sin(y), at = { dead: L.dead != null, vx: L.vx, vy: clamp(L.vy, -20, 12), vz: L.vz, was: L.wasDt ? L.was : null, wasDt: L.wasDt };
  if (B) { const R = 0.14, lx = -B.x * R, lz = -B.z * R, dx = B.x * c + B.z * n, dz = -B.x * n + B.z * c; at.hit = { x: r.position.x + (lx * c + lz * n) * s, y: r.position.y + B.y * s, z: r.position.z + (-lx * n + lz * c) * s, dx, dy: 0.12, dz, p: (0.7 + 1.9 * B.p) / max(1, sqrt(s)), lx, ly: B.y, lz }; }
  rag.LIMIT.most = ENV.most(); rag.LIMIT.steps = ENV.steps(); if (!rag.room()) return null; return new rag.Ragdoll(F, A, at);
}
function letGo(F, L) { const b = F.bones; if (L.rag) L.rag.drop(); L.rag = null; if (!L.from) { L.from = new Float64Array(b.length * 4); L.fromAt = [0, 0, 0]; } }
/** Where a fallen body lies, [x, y, z], or null: its owner may have been left standing somewhere else. */
export const lies = (F) => { const R = F && F.flesh && F.flesh.rag; return R ? R.X : null; };
/** Is it out of its owner's hands just now? */
/** For whoever puts something more on a figure after run(): called when they have done, so that a fall begins from what was seen and not from what was under it. */
export function drawn(F) { const L = F.flesh; if (L && !L.rag && L.wasDt) { keep(F.bones, L, L.wasDt); L.drawn = true; } }
export const fallen = (F) => !!(F.flesh && F.flesh.rag);
export function drop(F) { const L = F.flesh; if (L) { if (L.rag) L.rag.drop(); L.rag = null; L.from = null; L.wasDt = 0; } }

/** The whole of it. */
export function run(F, st, dt) {
  const A = bodyOf(F); if (!A || !(dt >= 0)) return false; const L = F.flesh || made(F, A), r = F.root, b = F.bones, d = hypot(r.position.x - ENV.eye.x, r.position.y - ENV.eye.y, r.position.z - ENV.eye.z) - (F.scale || 1) * A.tall, near = d < ENV.far || ENV.always(); sense(F, L, st);
  const was = L.dead, dead = st.dead != null ? st.dead : null, rising = dead != null && (was == null ? dead < 0.3 : dead >= was); L.dead = dead; if (st.frozen && dead == null) { if (near && L.drawn) keep(b, L, L.wasDt || 1 / 60); /* as it was when the ice took it: it goes on from there */ return L.live; }
  if (L.rag) {
    const R = L.rag; if (dead != null && !R.dead) { R.dead = true; R.hold = 0; R.t = 0.3; } if (dead == null && !R.dead) L.calm = st.loose ? 0 : L.calm + dt; else L.calm = 0;
    const up = R.dead ? !rising : L.calm > 0.22 || st.act || st.step || st.dash || st.swim || st.wings != null || st.climb || st.mantle; if (up || !near || !ENV.ragdoll()) { letGo(F, L); if (near) { L.from.set(L.was); L.fromAt[0] = L.hx; L.fromAt[1] = L.hy; L.fromAt[2] = L.hz; L.fromT = 0; L.fromSecs = R.dead ? 0.75 : 0.32; } else L.from = null; L.off.fill(0); L.vel.fill(0); }
  } else if (near && ENV.ragdoll() && dt > 0 && (rising && was == null || st.loose && dead == null)) { L.calm = 0; if (L.drawn && L.wasDt) { for (const i of A.sim) { const o = i * 4; b[i].quaternion.set(L.was[o], L.was[o + 1], L.was[o + 2], L.was[o + 3]); } b[0].position.set(L.hx, L.hy, L.hz); L.wasDt = 0; L.from = L.feet = null; } else spring(F, A, L, st, dt, near); fit(A, b, L.fix, dt); back(A, L, b, dt); L.from = null; if (L.feet && L.feet.w > 0 && L.wasDt) { for (const l of walk.legsOf(A)) for (const i of [l.i, l.b, l.f]) if (i != null) { const o = i * 4; b[i].quaternion.set(L.was[o], L.was[o + 1], L.was[o + 2], L.was[o + 3]); } b[0].position.set(L.hx, L.hy, L.hz); L.feet = null; } /* it begins from what was on the screen, springs and footing and all */ L.rag = fall(F, A, L); if (L.rag) { L.off.fill(0); L.vel.fill(0); L.live = false; } }
  if (L.rag && L.grip) { L.grip = null; L.letgo = 0.4; }
  if (L.rag) { const R = L.rag; if (L.toSprings && R.t > 0.05) { const B = L.blow, y = r.rotation.y, c = cos(y), n = sin(y); R.knock({ x: R.X[0], y: r.position.y + B.y * 0.5, z: R.X[2], dx: B.x * c + B.z * n, dy: 0.3, dz: -B.x * n + B.z * c, p: 1.5 * B.p }); if (R.asleep) rag.live.add(R); } L.toSprings = L.toBalance = 0; if (R.hold) R.tether(); if (dt > 0) R.step(min(dt, 0.1)); R.write(dt); if (L.letgo > 0) { /* off a wall: what the hands and boots were doing there is let go of, and not switched off */ L.letgo -= dt; within(A, b, L.was, 34 * min(dt, 0.05)); } L.px = r.position.x; L.py = r.position.y; L.pz = r.position.z; L.at = ENV.now(); L.vx = L.vy = L.vz = 0; keep(b, L, dt); return true; }
  spring(F, A, L, st, dt, near);
  const feel = near && WALKS[A.kind] && A.legs.length > 1 ? ENV.feet() : 0, close = d < feel; if (close || feel && L.feet && L.feet.w > 0) { const p = L.push || (L.push = [0, 0]), q = exp(-dt * 2.6), y = r.rotation.y; p[0] *= q; p[1] *= q; if (L.stepped !== L.n) { L.stepped = L.n; if (L.blow && S_(L) > 0.6) { const c = cos(y), n = sin(y), k = L.blow.p * 2.2; p[0] += (L.blow.x * c + L.blow.z * n) * k; p[1] += (-L.blow.x * n + L.blow.z * c) * k; } }
    const on = close && st.ground !== false && !st.off && !st.fly && dead == null && !st.sit && !st.swim && !st.climb && !st.mantle && !st.slide && !st.dash && !st.step && st.roll == null && st.dodge == null && st.wings == null && !st.grip && b[0].position.y > (b[0].userData.rest || b[0].position).y * 0.55; G_.vx = L.vx; G_.vz = L.vz; G_.fx = p[0]; G_.fz = p[1]; L.feet = walk.step(F, A, L.feet, on && !(L.stair && L.stair.live && L.stair.w > 0.02), G_, dt, close);
    if (A.kind === "biped" && dt > 0) { const Z = F.anim && F.anim.hp ? F.anim : null, T = L.stair = stairs.climb(F, A, L.stair, on && !st.act && !(st.fwd < -0.2), G_, dt, { body: !!Z && !F.sculpt, crouch: !!st.crouch, f: F.man ? F.man.f : 0, hold: !!st.hold, back: st.aiming || st.bow != null || st.guard ? 0.3 : 0.92, arms: st.aiming || st.bow != null || st.guard || st.over || st.parry != null || st.charge > 0 || Z && Z.two > 0.3 ? 0 : st.hold ? 0.6 : 0.95 /* nobody shades their eyes on a stair */ }); if (T.w > 0 && T.w < 1) L.stepping = 0.12; if (T.w > 0.5 && T.live) { F.footfall = T.hit; if (Z) { Z.ph = T.phase; Z.low = T.low; } }
      if (Z && Z.low != null && !F.sculpt) L.torso = carry(F, L.torso, { on, v: S_(L) / Math.sqrt(Math.max(1, F.scale || 1)), ph: Z.ph, low: Z.low, back: st.fwd < 0, f: F.man ? F.man.f : 0, k: F.man ? F.man.k : 0, free: st.act ? 0.25 : st.aiming || st.bow != null || st.guard || st.parry != null ? 0.35 : 1, arms: st.act || st.aiming || st.bow != null || st.guard || st.over || Z.two > 0.3 ? 0 : st.hold ? 0.5 : 1 }, r.position.y + b[0].position.y * (F.scale || 1), dt); } }
  if (st.grip || L.grip) L.grip = d < 60 && (dead == null || L.grip) && dt > 0 ? hold_.run(F, A, L.grip, st.grip, dt, L.wasDt ? L.was : null) : dt > 0 ? null : L.grip;
  if (d < 70) fit(A, b, L.fix, dt);
  back(A, L, b, dt);
  /* Whatever a hand or a boot is doing on a wall, or has just stopped doing, it is no further from where it was drawn than it could have swung to: a friend's ledge is sometimes not there to be found, and ice is let go of all at once. Last, so that nothing is added to it. */ if (L.grip) L.held = 0.3; if (L.held > 0 && dt > 0 && near) { L.held -= dt; if (L.wasDt) within(A, b, L.was, 43 * min(dt, 0.05)); }
  if (L.stepping > 0 && dt > 0 && near) { L.stepping -= dt; if (L.wasDt) within(A, b, L.was, 31 / max(0.6, min(1, F.scale || 1)) * min(dt, 0.05)); } /* onto a stair and off it: whatever the legs were in the middle of, they swing out of it */
  if (L.stair && (L.stair.w > 0 || L.stair.seen)) for (let i = 0; i < 4 && fit(A, b); i++); /* brought back in from a long way out, a joint wants asking more than once */
  if (near) keep(b, L, dt); else L.wasDt = 0; return L.live || !!L.from;
}
/* On its feet again: from how it lay to what it is doing, over a moment. What is kept is how far off each bone was when it was given back, as a turn, and that dies away (Bollo's way with one clip
 * after another). Going half way between the two instead changes its mind about which half, when they are near enough opposite, and an arm goes round in a frame. */
function back(A, L, b, dt) {
  if (!L.from) return; const f = L.from, p = b[0].position; if (!L.fromT) { L.fromAt[0] -= p.x; L.fromAt[1] -= p.y; L.fromAt[2] -= p.z; for (const i of A.sim) { const q = b[i].quaternion, o = i * 4, X = f[o], Y = f[o + 1], Z = f[o + 2], V = f[o + 3]; let x = X * q.w - V * q.x - Y * q.z + Z * q.y, y = Y * q.w - V * q.y - Z * q.x + X * q.z, z = Z * q.w - V * q.z - X * q.y + Y * q.x, w = V * q.w + X * q.x + Y * q.y + Z * q.z; if (w < 0) { x = -x; y = -y; z = -z; w = -w; } const m = hypot(x, y, z), g = m < 1e-7 ? 0 : 2 * Math.atan2(m, w) / m; f[o] = x * g; f[o + 1] = y * g; f[o + 2] = z * g; } }
  L.fromT += dt; const w = 1 - smooth(0, 1, L.fromT / L.fromSecs); if (w <= 0) { L.from = null; return; } for (const i of A.sim) { const o = i * 4; before(b[i].quaternion, f[o] * w, f[o + 1] * w, f[o + 2] * w); } p.x += L.fromAt[0] * w; p.y += L.fromAt[1] * w; p.z += L.fromAt[2] * w;
}
const WALKS = { biped: 1, quad: 1, wyrm: 1 }, G_ = { vx: 0, vz: 0, fx: 0, fz: 0 }, S_ = (L) => hypot(L.vx, L.vz);
/* Each bone, no more than so many radians from how it was. */
function within(A, b, w, m) { for (const i of A.sim) { const o = i * 4, q = b[i].quaternion, g = q.x * w[o] + q.y * w[o + 1] + q.z * w[o + 2] + q.w * w[o + 3], a = 2 * Math.acos(min(1, Math.abs(g))); if (!(a > m)) continue; const k = m / a, sa = Math.sin(a / 2), u = Math.sin((1 - k) * a / 2) / sa, v = Math.sin(k * a / 2) / sa * (g < 0 ? -1 : 1); q.set(w[o] * u + q.x * v, w[o + 1] * u + q.y * v, w[o + 2] * u + q.z * v, w[o + 3] * u + q.w * v); } }
function keep(b, L, dt) { const w = L.was, n = w.length / 4; for (let i = 0; i < n; i++) { const q = b[i].quaternion, o = i * 4; w[o] = q.x; w[o + 1] = q.y; w[o + 2] = q.z; w[o + 3] = q.w; } L.wasDt = dt; const p = b[0].position; L.hx = p.x; L.hy = p.y; L.hz = p.z; }
/** For whoever bakes poses instead of playing them. */
export function hold(F) { const A = bodyOf(F); return A ? fit(A, F.bones) : 0; }
