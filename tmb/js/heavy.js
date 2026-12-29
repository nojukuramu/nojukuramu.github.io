/* heavy.js — how the great ones carry themselves.
 *
 * A dragon used to be a stiff body with four legs swinging under it: the feet went where the legs happened to take them, all of it moved in the same instant, and a blow was a neck that bent. What makes a thing look
 * as if it weighs ten tons is none of its size. It is these, and everything here is one of them:
 *   the feet are put down first     where each is, is worked out from the ground that is going by under it, sideways and turning as well, and the leg is bent to reach it. So the body can crouch, lunge and rear over feet that stay
 *   slowly, and by its own size     a stride covers more ground and there are fewer of them (`beat`)
 *   nothing moves all at once       a neck, a tail and a wing get it joint by joint, each a little after the one before
 *   a blow has a before and after   it gathers away from you, is thrown past its feet, and has to pick itself up again. The moment it lands is foes.js's, at 0.4 of the way, and is not moved by any of this
 *   the head is held level          whatever the back and the neck under it are doing, unless it means to look somewhere
 *
 * The knee is solved the plain way, two bones and a pole; step.js does it by swinging what is already there, which wants a pose to start from, and this is that pose. step.js still has the last word on uneven ground.
 * beasts.js calls these; the angles are chased there (`chase`), as everybody's are. */
import * as THREE from "three"; import { clamp, damp, lerp, smooth } from "./util.js";
const sin = Math.sin, cos = Math.cos, TAU = Math.PI * 2, V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
/** Along a line of moments: [when, how much, when, how much...], eased from each to the next. */
const at = (u, k) => { if (u <= k[0]) return k[1]; for (let i = 2; i < k.length; i += 2) if (u < k[i]) return k[i - 1] + (k[i + 1] - k[i - 1]) * smooth(k[i - 2], k[i], u); return k[k.length - 1]; };

/* ---------------- a leg, bent to where its foot is ---------------- */
const m1 = new THREE.Matrix4(), X = V(), Y = V(), Z = V(), a_ = V(), t_ = V(), k_ = V(), p_ = V(), s_ = V(), n_ = V(), qA = Q(), qB = Q(), qC = Q(), qP = Q(), qU = Q(), qK = Q(), qF = Q(), e_ = new THREE.Euler();
const facing = (d, n, q) => { X.copy(d).normalize(); Z.crossVectors(X, n).normalize(); Y.crossVectors(Z, X); return q.setFromRotationMatrix(m1.makeBasis(X, Y, Z)); };
/* What a leg is at rest, once for each figure: how long, which way it lies, which way its knee goes. */
function legs(F, first) { const r = (i) => F.bones[i].userData.rest, L = []; for (const i of first) { const up = r(i + 1).clone(), end = r(i + 2).clone(), n = V().crossVectors(up, end).normalize(), whole = up.clone().add(end), d = whole.clone().normalize(), pole = up.clone().addScaledVector(d, -up.dot(d)).normalize(); let p = F.par[i]; const foot = whole.clone(), par = p; for (let c = i; c >= 0; c = F.par[c]) foot.add(r(c)); L.push({ i, par, up, end, a: up.length(), b: end.length(), pole, foot, iu: facing(up, n, Q()).invert(), ie: facing(end, n, Q()).invert() }); } return L; }
/** Leg l to the point t_ in the figure's own room, its foot turned `toe` about the way across; w: how much of it. */
function reach(F, l, toe, w) {
  const B = F.bones, h = B[0]; qP.copy(h.quaternion); s_.copy(h.position); if (l.par === 1) { s_.add(a_.copy(B[1].position).applyQuaternion(qP)); qP.multiply(B[1].quaternion); } s_.add(a_.copy(B[l.i].position).applyQuaternion(qP)); qA.copy(qP).invert(); t_.sub(s_).applyQuaternion(qA);
  const all = l.a + l.b, d = clamp(t_.length(), all * 0.42, all * 0.985); X.copy(t_).normalize(); t_.copy(X).multiplyScalar(d); p_.copy(l.pole).addScaledVector(X, -l.pole.dot(X)).normalize(); const f = (l.a * l.a + d * d - l.b * l.b) / (2 * d), o = Math.sqrt(Math.max(0, l.a * l.a - f * f)); k_.copy(X).multiplyScalar(f).addScaledVector(p_, o); a_.copy(t_).sub(k_); const n = n_.crossVectors(k_, a_).normalize();
  facing(k_, n, qU).multiply(l.iu); facing(a_, n, qK).multiply(l.ie); qB.copy(qU).invert().multiply(qK); qC.copy(qP).multiply(qK).invert().multiply(qF.setFromEuler(e_.set(toe, 0, 0))); B[l.i].quaternion.slerp(qU, w); B[l.i + 1].quaternion.slerp(qB, w); B[l.i + 2].quaternion.slerp(qC, w);
}

/* ---------------- dragons ----------------
 * 0 hips 1 chest 2-5 neck 6 head 7 jaw 8-12 tail 13-15 fl 16-18 fr 19-21 bl 22-24 br 25-27 wing l 28-30 wing r. Up is +x for the front of it, -z is ahead. */
const FEET = [13, 16, 19, 22], WALK = [0.25, 0.75, 0, 0.5], TROT = [0.5, 1, 0, 0.5]; // which moment of the stride each comes down in: one after another at a walk, corner with corner when it hurries
const BITE = { z: [0, 0, 0.34, 0.3, 0.4, 0.33, 0.47, -0.62, 0.62, -0.55, 1, 0], y: [0, 0, 0.36, -0.17, 0.47, -0.24, 0.65, -0.16, 1, 0], p: [0, 0, 0.36, 0.12, 0.47, -0.13, 0.62, -0.1, 1, 0], n: [[0, 0, 0.36, 0.5, 0.47, -0.72, 0.62, -0.62, 1, 0], [0, 0, 0.37, 0.42, 0.48, -0.42, 0.63, -0.36, 1, 0], [0, 0, 0.38, -0.3, 0.49, -0.04, 0.64, -0.06, 1, 0], [0, 0, 0.39, -0.62, 0.5, 0.2, 0.65, 0.14, 1, 0]], jaw: [0, 0.05, 0.34, 0.85, 0.44, 0.9, 0.48, 0, 0.75, 0.05, 1, 0.05], h: [0, 0, 0.36, 0.12, 0.47, -0.3, 0.7, -0.2, 1, 0] };
const SLAM = { p: [0, 0, 0.1, -0.1, 0.34, 0.76, 0.41, 0.82, 0.48, -0.16, 0.64, -0.09, 1, 0], y: [0, 0, 0.1, -0.24, 0.36, 0.2, 0.41, 0.24, 0.48, -0.36, 0.72, -0.14, 1, 0], z: [0, 0, 0.36, 0.3, 0.48, -0.2, 1, 0], up: [0.09, 0, 0.2, 1, 0.42, 1, 0.475, 0], w: [0, 0, 0.12, 0.1, 0.34, 1, 0.75, 0.8, 1, 0], beat: [0.1, 0, 0.36, 0.9, 0.41, 1, 0.5, -0.75, 0.75, -0.2, 1, 0] };
const BREATH = { z: [0, 0, 0.36, 0.3, 0.44, -0.22, 0.92, -0.18, 1, 0], y: [0, 0, 0.36, 0.05, 0.44, -0.2, 0.92, -0.18, 1, 0], p: [0, 0, 0.36, 0.17, 0.44, -0.05, 1, 0], n: [[0, 0, 0.36, 0.5, 0.45, -0.42, 0.92, -0.4, 1, 0], [0, 0, 0.37, 0.36, 0.46, -0.3, 0.92, -0.3, 1, 0], [0, 0, 0.38, -0.22, 0.47, 0.06, 1, 0], [0, 0, 0.39, -0.45, 0.48, 0.16, 1, 0]], jaw: [0, 0.05, 0.34, 0.22, 0.41, 0.35, 0.45, 0.72, 0.92, 0.66, 1, 0.05], w: [0, 0, 0.36, 0.3, 0.5, 0.45, 0.9, 0.4, 1, 0] };
const ROAR = { z: [0, 0, 0.32, 0.26, 0.5, -0.1, 1, 0], y: [0, 0, 0.32, -0.26, 0.48, 0.06, 0.85, 0.02, 1, 0], p: [0, 0, 0.32, -0.06, 0.48, 0.2, 0.85, 0.15, 1, 0], n: [[0, 0, 0.32, 0.42, 0.48, 0.02, 1, 0], [0, 0, 0.34, 0.2, 0.5, 0.1, 1, 0], [0, 0, 0.36, -0.42, 0.52, 0.12, 1, 0], [0, 0, 0.38, -0.55, 0.54, 0.1, 1, 0]], h: [0, 0, 0.32, -0.35, 0.5, 0.5, 0.85, 0.42, 1, 0], jaw: [0, 0.05, 0.34, 0.1, 0.44, 0.85, 0.85, 0.75, 1, 0.05], w: [0, 0, 0.3, 0.25, 0.48, 1, 0.8, 0.95, 1, 0.3] };
const TAIL = { yaw: [0, 0, 0.34, 0.42, 0.4, 0.45, 0.49, -0.62, 0.62, -0.5, 1, 0], whip: [0, 0, 0.32, -0.5, 0.38, -0.52, 0.48, 0.72, 0.6, 0.55, 1, 0] };
const LEAP = { y: [0, 0, 0.36, -0.42, 0.44, 0.3, 1, 0], p: [0, 0, 0.36, -0.02, 0.44, 0.5, 1, 0.2], w: [0, 0, 0.3, 1, 1, 1], beat: [0, 0, 0.36, 1, 0.5, -1, 1, 0] };
const TA = new Float64Array(5);

export function wyrm(F, st, dt, chase) {
  const act = st.act, u = act ? act.t : 0, k = act ? act.k : "", dead = st.dead, big = Math.sqrt(F.scale), v = (st.speed || 0) / F.scale, noFore = F.model === "wyvern", C = F.carry || (F.carry = { legs: legs(F, FEET), ph: Math.random(), wp: 0, air: 0, op: 0, gl: 0, w: 1, tail: new Float64Array(5), lift: new Float64Array(5), nk: 0, y: 0, vy: 0, down: 0, tick: Math.random() * 9 });
  C.air = st.ground === false && !st.fly ? C.air + dt : 0; const fly = dead == null && (!!st.fly || C.air > 0.1), dive = k === "stoop" || !st.fly && fly; if (!fly && C.flew && dead == null) { C.vy -= 2.6; C.thud = 1; } C.flew = fly;
  /* it lands in its own knees, and gets up out of them */ { const h = Math.min(dt, 0.04), f = 9 / big; C.vy += (-C.y * f * f - C.vy * f * 1.1) * h; C.y = clamp(C.y + C.vy * h, -0.42, 0.2); }
  // the ground, as it goes by under it: along, across, and round
  const turn = clamp(st.turn || 0, -1.2, 1.2), om = clamp(turn / 0.16, -2.4, 2.4), sx = clamp(st.side || 0, -1, 1), sz = -(st.fwd == null ? 1 : clamp(st.fwd, -1, 1)), pace = v + Math.abs(om) * 0.75, go = fly || dead != null ? 0 : smooth(0.12, 0.7, pace), run = smooth(1.6, 4.6, pace), duty = lerp(0.68, 0.42, run), long = lerp(0.72, 1.24, smooth(0.6, 4, pace)), beat = Math.min(2.7 / big, pace * duty / long), was = C.ph; C.ph = (C.ph + dt * beat) % 1; C.go = damp(C.go || 0, go, 7, dt); const g = C.go, ph = C.ph, s1 = sin(ph * TAU), c1 = cos(ph * TAU), s2 = sin(ph * 2 * TAU), c2 = cos((ph * 2 - 0.18) * TAU);
  for (let j = 0; j < 4; j++) { const o = lerp(WALK[j], TROT[j], run), a = (was - o + 2) % 1, b = (ph - o + 2) % 1; if (b < a && g > 0.4 && !noFore) F.footfall = j % 2 ? 1 : -1; }
  C.op = damp(C.op, fly ? 1 : dead != null ? 0.7 : noFore ? 0.25 : 0, fly ? 6 : 3 / big, dt); C.gl = damp(C.gl, dive ? 1 : fly && !act && v > 3 && (st.vy || 0) < 1.5 && sin(C.tick * 0.45) > 0.15 ? 1 : 0, 2, dt); C.tick += dt; C.wp += dt * (3.6 / big + 1.1) * (k === "takeoff" ? 1.5 : 1);
  // each joint of the tail follows the one before it: it swings out of a turn, and goes on swinging
  { let to = -turn * 0.16, e = 1 - Math.exp(-dt * 9 / big), up = -C.vy * 0.05 + (fly ? clamp((st.vy || 0) * -0.02, -0.12, 0.12) : 0); for (let i = 0; i < 5; i++) { to = C.tail[i] += (to - C.tail[i]) * e; up = C.lift[i] += (up - C.lift[i]) * e; } C.nk = damp(C.nk, turn * 0.13, 5, dt); }
  let up = 0, ry = 0; const hit = act && u > 0.36 && u < 0.62;
  chase(F, dt, hit ? 34 : act ? 16 : 13, (A, S, P) => {
    const t = A.t, br = sin(t * 1.35 / big), ay = clamp(st.lookY || 0, -1.2, 1.2), ax = clamp(st.lookX || 0, -0.8, 0.5), calm = 1 - g;
    if (dead != null) { const d = smooth(0, 1.1, dead); P[1] = -0.72 * d; S(0, 0, 0, 0.35 * d); for (let i = 2; i < 6; i++) S(i, -0.42 * d, 0.16 * d); S(6, 0.5 * d); S(7, -0.35 * d); for (const l of FEET) { S(l, l < 19 ? 0.7 * d : -0.7 * d, 0, (l === 13 || l === 19 ? -1 : 1) * 0.5 * d); S(l + 1, l < 19 ? -1.2 * d : 1.2 * d); } for (let i = 0; i < 2; i++) { const s = i ? 1 : -1, f = 0.3 * (1 - d); S(25 + i * 3, 0, -s * (0.4 * d + 1.12 * f), -s * 0.75 * d); S(26 + i * 3, 0, s * 2.35 * f); S(27 + i * 3, 0, -s * 2.5 * f); } return; }
    let hp = 0, hy = 0, hr = 0, cp = 0, cy = 0, cr = 0, n0 = 0, n1 = 0, n2 = 0, n3 = 0, ny = ay * 0.17, look = ax * 0.75, jaw = 0.05 + Math.max(0, sin(t * 0.9)) * 0.05, op = C.op, wb = 0;
    // at a walk its hips and its shoulders go opposite ways and roll over whichever foot is under them; hurrying, the whole back works
    hr = c1 * 0.075 * g; hy = s1 * 0.085 * g; hp = s2 * lerp(0.018, 0.05, run) * g; cr = -s1 * 0.085 * g; cy = -s1 * 0.12 * g; cp = -s2 * lerp(0.02, 0.06, run) * g; P[1] = -0.05 - 0.13 * g - c2 * lerp(0.028, 0.05, run) * g + C.y; P[0] = -c1 * 0.045 * g;
    // standing: a slow bellows, and the weight let down on one side and then the other
    { const q = calm * (fly ? 0 : 1), w = sin(t * 0.5 / big); P[1] += br * 0.022 * q; cp += br * 0.028 * q; hp += 0.01 * br * q; P[0] += w * 0.075 * q; hr -= w * 0.035 * q; cr += w * 0.02 * q; n0 += -br * 0.03 * q + sin(t * 0.6) * 0.05 * q; n1 += sin(t * 0.6 - 0.7) * 0.04 * q; n2 += -sin(t * 0.6 - 1.3) * 0.05 * q; ny += sin(t * 0.43) * 0.045 * q * (st.alert ? 0.6 : 1.6); }
    n0 += 0.08 * calm - 0.12 * run * g; n1 += -0.05 * run * g; n2 -= 0.05 * calm; ny += C.nk; hy += turn * 0.05; cy += turn * 0.13; cr -= turn * 0.05; if (F.burden > 0.01) { const q = 1 - 0.7 * F.burden; hr *= q; cr *= q; hy *= q; cy *= q; hp *= q; cp *= q; P[1] = -0.05 + (P[1] + 0.05) * q; P[0] *= q; }
    if (fly) {
      const wp = C.wp, q = 1 - C.gl * 0.9, b = sin(wp + 0.35 * cos(wp)), hover = 1 - smooth(1.5, 5, v), vy = clamp((st.vy || 0) * 0.035, -0.4, 0.35); wb = b * q; P[1] = -sin(wp - 0.5) * 0.2 * q; hp = lerp(0.04, 0.42, hover) + vy + cos(wp - 0.4) * 0.05 * q; cp = cos(wp - 0.9) * 0.05 * q; hr = turn * 0.42; hy = 0; cr = cy = 0; n0 = -0.24 - hp * 0.35 + sin(wp + 1.4) * 0.05 * q; n1 = -0.12 + sin(wp + 0.8) * 0.04 * q; n2 = 0.02; n3 = 0.06; if (dive && C.air > 0.1) { hp = lerp(-0.35, 0.35, smooth(0.25, 0.5, C.air)); }
    }
    if (k === "bite" || k === "breath" || k === "roar") { const K = k === "bite" ? BITE : k === "breath" ? BREATH : ROAR, e = fly ? 0.35 : 1; P[2] += at(u, K.z) * e; P[1] += at(u, K.y) * e; hp += at(u, K.p) * e; n0 += at(u, K.n[0]); n1 += at(u, K.n[1]); n2 += at(u, K.n[2]); n3 += at(u, K.n[3]); jaw = at(u, K.jaw); if (K.h) look = look * (k === "roar" ? 0.2 : 1) + at(u, K.h); if (K.w && !fly) op = Math.max(op, at(u, K.w)); }
    if (k === "bite" && u > 0.47) ny += sin((u - 0.47) * 38) * 0.07 * (1 - smooth(0.5, 0.85, u)); // it has hold of something, and shakes it
    if (k === "breath") { const f = smooth(0.4, 0.46, u) * (1 - smooth(0.92, 1, u)); ny = lerp(ny, 0, f) - (st.sweep || 0) * 0.13 * Math.max(f, 0.5); cy -= (st.sweep || 0) * 0.1 * f; look += sin(t * 41) * 0.012 * f; cp += sin(t * 37) * 0.007 * f; } // the head goes with the fire. It used to go the other way
    if (k === "roar") { const f = smooth(0.42, 0.5, u) * (1 - smooth(0.85, 1, u)); look += sin(t * 29) * 0.03 * f; ny += sin(t * 7) * 0.05 * f; wb += sin(t * 8) * 0.06 * f; }
    if (k === "slam") { const p = at(u, SLAM.p); hp += p; P[1] += at(u, SLAM.y); P[2] += at(u, SLAM.z); up = at(u, SLAM.up); op = Math.max(op, at(u, SLAM.w)); wb = at(u, SLAM.beat); n0 += p > 0 ? -p * 0.35 : 0.25 * smooth(0.46, 0.5, u) * (1 - smooth(0.6, 1, u)); n2 -= p > 0 ? p * 0.3 : 0; n3 -= p > 0 ? p * 0.25 : 0; jaw = 0.7 * smooth(0.12, 0.34, u) * (1 - smooth(0.6, 0.9, u)); look -= p > 0 ? 0.2 * p : 0; }
    if (k === "tail") { ry = at(u, TAIL.yaw); hy += ry; cy += -ry * 0.25; ny -= ry * 0.16; P[1] -= 0.13 * smooth(0.1, 0.36, u) * (1 - smooth(0.6, 1, u)); }
    if (k === "takeoff") { P[1] += at(u, LEAP.y); hp += at(u, LEAP.p); op = Math.max(op, at(u, LEAP.w)); wb = at(u, LEAP.beat); }
    S(0, hp, hy, hr); S(1, cp, cy, cr); S(2, n0, ny); S(3, n1, ny); S(4, n2, ny); S(5, n3, ny); S(6, look - (hp + cp + n0 + n1 + n2 + n3) * 0.92, ay * 0.2 - hy - cy, -(hr + cr) * 0.8 + sin(t * 0.8) * 0.03); S(7, -jaw);
    for (let i = 0; i < 5; i++) { TA[i] = k === "tail" ? at(clamp(u - i * 0.022, 0, 1), TAIL.whip) * (0.55 + i * 0.13) : 0; const wave = fly ? sin(C.wp - 1.2 - i * 0.7) * 0.05 * (1 - C.gl * 0.7) : sin(t * 1.0 - i * 0.7) * 0.03; S(8 + i, wave + C.lift[i] - (fly ? hp * 0.12 : hp * 0.24) + (k === "tail" ? -0.03 : 0) + s2 * 0.012 * g, sin(t * 0.85 / big - i * 0.7) * (0.09 + (i > 2 ? 0.05 : 0)) * calm - sin(ph * TAU - i * 0.75) * 0.1 * g + C.tail[i] * (1 + i * 0.25) + TA[i] - hy * 0.12); }
    const hov = 1 - smooth(1.5, 5, v); for (let i = 0; i < 4; i++) { const b = FEET[i], hind = i > 1, s = i % 2 ? 1 : -1, sw = sin(C.wp - 1.5 + i) * 0.06; if (fly) { const land = dive && C.air > 0.1 ? 1 : 0; S(b, (hind ? lerp(-1.05, -0.3, hov) : lerp(-0.75, -0.2, hov)) + sw + land * 0.7, 0, s * 0.12); S(b + 1, hind ? lerp(0.7, 0.75, hov) : lerp(1.25, 0.8, hov)); S(b + 2, hind ? lerp(-1, -0.6, hov) : lerp(-0.7, -0.45, hov)); } else S(b, 0); }
    // wings: open and long going down, drawn in at the wrist coming up. Folded, they ride on the ribs and are shaken out now and then
    const f = 1 - op, d = Math.min(1, op * 1.1), rise = fly && dive === false ? smooth(-0.2, 0.9, cos(C.wp)) * (1 - C.gl) : 0, shrug = fly || act ? 0 : Math.max(0, sin(t * 0.37)) ** 24 * 0.35 * (1 - (F.burden || 0)), tuck = dive ? 0.45 : 0;
    for (let i = 0; i < 2; i++) { const s = i ? 1 : -1, b = 25 + i * 3; S(b, 0.2 * f - wb * 0.1 * d, -s * (1.12 * f + 0.1 * wb * d + rise * 0.16 + tuck * 0.7) + s * shrug * 0.5, s * (wb * 0.72 * d + 0.2 * op - 0.5 * f + shrug + br * 0.03 * f + C.gl * 0.08)); S(b + 1, 0.1 * f, s * (2.35 * f + rise * 0.55 + tuck * 1.1) - s * shrug * 0.6, s * ((fly ? sin(C.wp - 0.85) * 0.36 * (1 - C.gl) : wb * 0.3) * d - 0.1 * f)); S(b + 2, 0, -s * (2.5 * f + rise * 0.75 + tuck * 1.2) + s * shrug * 0.5, s * (fly ? sin(C.wp - 1.6) * 0.38 * (1 - C.gl) : wb * 0.2) * d); }
  }, st);
  C.w = damp(C.w, fly || dead != null ? 0 : 1, fly ? 8 : 14, dt); if (C.w < 0.01) return;
  // the feet, last, under whatever the body has decided to do
  const time = duty / Math.max(beat, 0.25); C.ry = damp(C.ry || 0, ry, 14, dt); const cy = cos(C.ry * 0.7), sy = sin(C.ry * 0.7); C.up = damp(C.up || 0, up, 30, dt);
  for (let j = 0; j < 4; j++) {
    const l = C.legs[j], f = l.foot, hind = j > 1, q = (ph - lerp(WALK[j], TROT[j], run) + 2) % 1, sw = q < duty ? 0 : (q - duty) / (1 - duty), s = q < duty ? 0.5 - q / duty : -0.5 + smooth(0, 1, sw), off = smooth(0.72, 1, q / duty) * (q < duty ? 1 : 1 - smooth(0, 0.35, sw)), lift = sin(Math.PI * Math.pow(sw, 0.8)) * lerp(0.2, 0.34, run) * g; let mx = (sx * v + om * f.z) * time, mz = (sz * v - om * f.x) * time; const m = Math.hypot(mx, mz), most = long * 1.05; if (m > most) { mx *= most / m; mz *= most / m; }
    const x = f.x * 1.06 + mx * s * g, z = f.z + (hind ? 0.02 : -0.05) + mz * s * g; t_.set(x * cy + z * sy, f.y + lift + off * 0.1 * g + Math.abs(C.ry - ry) * 0.25 * (j % 2 ? 1 : 0.4), -x * sy + z * cy);
    let toe = -(off * 0.5 + sin(Math.PI * Math.min(1, sw * 1.25)) * 0.75) * g + smooth(0.75, 1, sw) * (sw < 1 ? 0.18 : 0) * g;
    if (!hind && C.up > 0.01) { /* up on the hind ones: these come with the chest, folded, and pawing */ const B = F.bones; a_.copy(B[l.i].userData.rest); k_.copy(a_).add(X.set(0, -0.62, -0.42 + sin(C.tick * 7 + j * 2) * 0.1)); qA.copy(B[0].quaternion).multiply(B[1].quaternion); k_.applyQuaternion(qA).add(X.copy(B[1].position).applyQuaternion(B[0].quaternion)).add(B[0].position); t_.lerp(k_, C.up); toe = lerp(toe, -0.5, C.up); }
    reach(F, l, toe, C.w);
  }
}

/* ---------------- on two legs ----------------
 * People's bones and people's movements, and nobody so large moves like a person. Laid over what pose() has done, on the back and the arms alone, for the legs have been solved from the hips and are not to be asked again:
 * it goes over whichever foot it is on, every step comes up through it a moment later, the arms hang and are late, and a blow takes the shoulders down with it. */
const qT = Q(), eT = new THREE.Euler(), tip = (F, b, x, y, z) => F.bones[b].quaternion.multiply(qT.setFromEuler(eT.set(x, y || 0, z || 0)));
export function lumber(F, st, dt) {
  const k = clamp((F.scale - 1.25) / 0.9, 0, 1) * (1 - 0.9 * (F.burden || 0)), Z = F.anim; if (!(k > 0) || !Z || Z.ph == null || st.frozen || st.still) return; const G = F.carry || (F.carry = { w: 0, y: 0, v: 0, ph: Z.ph, t: Math.random() * 9, a: 0, arm: [0, 0], av: [0, 0], turn: 0, on: 1 }), big = Math.sqrt(F.scale), h = Math.min(dt, 0.04); G.t += dt;
  const act = st.act, u = act ? act.t : 0, mid = (st.speed || 0) / big; G.on = damp(G.on, st.dead != null || st.sit || st.pose ? 0 : 1, 6, dt); G.w = damp(G.w, act ? 0 : smooth(0.15, 1.1, mid), 6, dt); G.a = damp(G.a, act ? 1 : 0, 9, dt); G.turn = damp(G.turn, clamp(st.turn || 0, -1.2, 1.2), 4, dt);
  // a foot has come down: it goes up through the back, and the head has it last
  if (G.w > 0.2 && (Z.ph < G.ph - 0.5 || G.ph < 0.5 && Z.ph >= 0.5)) G.v -= 1.5 * G.w; G.ph = Z.ph; { const f = 11 / Math.sqrt(big); G.v += (-G.y * f * f - G.v * f * 0.75) * h; G.y = clamp(G.y + G.v * h, -0.25, 0.25); }
  const e = k * G.on, w = G.w * e, r = (1 - G.w) * (1 - G.a) * e, s = sin(Z.ph * TAU), c = cos(Z.ph * TAU), br = sin(G.t * 1.5 / big), sway = sin(G.t * 0.62 / big), nod = G.y * e;
  const back = act ? at(u, [0, 0, 0.36, 0.13, 0.41, 0.14, 0.48, -0.16, 0.7, -0.13, 1, 0]) * k : 0, shake = act ? smooth(0.44, 0.48, u) * (1 - smooth(0.5, 0.75, u)) * sin(G.t * 46) * 0.018 * k : 0;
  tip(F, 1, -0.05 * w + nod * 0.5 + br * 0.018 * r + back * 0.5, G.turn * 0.1 * e, s * 0.085 * w + sway * 0.045 * r); tip(F, 2, -0.05 * w + nod * 0.6 + br * 0.05 * r + back + shake, c * 0.1 * w + G.turn * 0.16 * e, s * 0.055 * w + sway * 0.02 * r);
  tip(F, 4, 0.08 * w + nod * 0.9 - br * 0.04 * r - back * 0.8, -c * 0.12 * w + G.turn * 0.22 * e + sin(G.t * 0.41) * 0.16 * r, -s * 0.11 * w - sway * 0.05 * r + shake);
  for (let i = 0; i < 2; i++) { const o = i ? 1 : -1, b = i ? 8 : 5; /* two pendulums, hung from shoulders that move */ const to = o * cos((Z.ph - 0.09) * TAU) * 0.26 * G.w; G.av[i] += ((to - G.arm[i]) * 34 / big - G.av[i] * 5.5) * h; G.arm[i] += G.av[i] * h; const q = (1 - G.a) * e; tip(F, b, G.arm[i] * q + nod * 0.5 * q, 0, o * (0.05 + br * 0.03 - nod * 0.4) * q); tip(F, b + 1, (Math.max(0, G.arm[i] * 0.9 - G.av[i] * 0.08) + 0.06 - nod * 0.7) * q); }
}
