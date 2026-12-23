/* pose.js — how a body holds itself: every movement as angles worked out on the spot.
 *
 * There are no animation files. A stride is two sine waves that know how fast you are going; a cut is three poses and
 * the ease between them; and every bone chases its target instead of snapping to it, so any movement runs into any
 * other without a table of transitions. movement.js says what the body is doing, and this makes it look meant.
 *
 * Positive x swings a hanging limb forward and leans a spine back. Right arm out is +z, left arm out is -z. */
import { B } from "./people.js";
import { clamp, damp, lerp, smooth, TAU } from "./util.js";

const N = 22, T = new Float64Array(N * 3), HP = [0, 0, 0];
const set = (b, x, y, z) => { T[b * 3] = x; T[b * 3 + 1] = y || 0; T[b * 3 + 2] = z || 0; }, add = (b, x, y, z) => { T[b * 3] += x; T[b * 3 + 1] += y || 0; T[b * 3 + 2] += z || 0; };
const mixTo = (P, k) => { for (const b in P) { const i = B[b] * 3, v = P[b]; for (let c = 0; c < 3; c++) T[i + c] = lerp(T[i + c], v[c] || 0, k); } };

/* A swing is [windup, contact, follow-through]; what is not named stays as the legs and the breath have it. */
export const SWINGS = {
  slashR: [{ armR: [0.6, 0, 1.9], foreR: [1.2], handR: [-0.6], chest: [0.02, -0.75, 0], spine: [0, -0.3], armL: [0.5, 0, -0.4], foreL: [0.8] }, { armR: [1.45, 0, 0.35], foreR: [0.2], handR: [-1.35], chest: [-0.1, 0.35, 0], spine: [-0.05, 0.15], armL: [-0.4, 0, -0.6], foreL: [0.6] }, { armR: [1.1, 0, -0.95], foreR: [0.5], handR: [-1.3], chest: [-0.12, 0.85, 0], spine: [-0.05, 0.35], armL: [-0.7, 0, -0.5], foreL: [0.5] }],
  slashL: [{ armR: [1.2, 0, -1.0], foreR: [1.3], handR: [-0.9], chest: [0, 0.8, 0], spine: [0, 0.3], armL: [0.2, 0, -0.6], foreL: [0.9] }, { armR: [1.45, 0, 0.2], foreR: [0.2], handR: [-1.4], chest: [-0.08, -0.2, 0], spine: [-0.05, -0.1], armL: [0.3, 0, -0.7], foreL: [0.8] }, { armR: [0.9, 0, 1.45], foreR: [0.25], handR: [-1.2], chest: [-0.05, -0.75, 0], spine: [0, -0.3], armL: [0.6, 0, -0.5], foreL: [1.0] }],
  over: [{ armR: [3.0, 0, 0.25], foreR: [1.0], handR: [-0.3], armL: [2.9, 0, -0.3], foreL: [1.0], chest: [0.3, -0.1, 0], spine: [0.18] }, { armR: [1.6, 0, 0.0], foreR: [0.15], handR: [-1.35], armL: [1.55, 0, 0.2], foreL: [0.3], chest: [-0.25, 0.1, 0], spine: [-0.2] }, { armR: [0.55, 0, -0.1], foreR: [0.2], handR: [-1.2], armL: [0.6, 0, 0.2], foreL: [0.4], chest: [-0.45, 0.1, 0], spine: [-0.35] }],
  thrust: [{ armR: [0.2, 0, 0.5], foreR: [2.0], handR: [-1.75], chest: [0, -0.8, 0], spine: [0, -0.3], armL: [1.1, 0, -0.1], foreL: [0.4] }, { armR: [1.55, 0, 0.0], foreR: [0.05], handR: [-1.6], chest: [-0.12, 0.65, 0], spine: [-0.1, 0.25], armL: [-0.5, 0, -0.5], foreL: [0.7] }, { armR: [1.4, 0, 0.05], foreR: [0.3], handR: [-1.6], chest: [-0.05, 0.35, 0], spine: [-0.05, 0.1], armL: [-0.2, 0, -0.4], foreL: [0.8] }],
  spin: [{ armR: [1.2, 0, 1.6], foreR: [0.4], handR: [-1.2], armL: [1.0, 0, -1.4], foreL: [0.4], chest: [0, -0.9, 0] }, { armR: [1.4, 0, 0.6], foreR: [0.1], handR: [-1.4], armL: [1.2, 0, -1.0], foreL: [0.3], chest: [-0.05, 0.3, 0] }, { armR: [1.2, 0, -0.6], foreR: [0.3], handR: [-1.3], armL: [0.2, 0, -1.2], foreL: [0.4], chest: [0, 0.9, 0] }],
  cast: [{ armR: [0.8, 0, 0.5], foreR: [2.1], handR: [0.3], chest: [0.08, -0.4, 0], armL: [1.2, 0, -0.2], foreL: [0.7] }, { armR: [1.65, 0, 0.0], foreR: [0.05], handR: [0.9], chest: [-0.12, 0.45, 0], armL: [0.1, 0, -0.5], foreL: [0.9] }, { armR: [1.5, 0, 0.1], foreR: [0.25], handR: [0.6], chest: [-0.05, 0.25, 0], armL: [0.1, 0, -0.4], foreL: [0.8] }],
  inward: [{ armR: [1.3, 0, 0.7], foreR: [0.9], armL: [1.3, 0, -0.7], foreL: [0.9], chest: [0.1], head: [0.1] }, { armR: [0.95, 0, -0.55], foreR: [1.75], armL: [0.95, 0, 0.55], foreL: [1.75], chest: [-0.12], head: [-0.25] }, { armR: [0.4, 0, 0.6], foreR: [0.9], armL: [0.4, 0, -0.6], foreL: [0.9], chest: [0.16], head: [0.2] }],
  claw: [{ armR: [2.2, 0, 0.9], foreR: [0.9], chest: [0.1, -0.6, 0], armL: [0.9, 0, -0.5], foreL: [0.9] }, { armR: [1.3, 0, -0.1], foreR: [0.25], chest: [-0.25, 0.4, 0], armL: [0.2, 0, -0.6], foreL: [0.7] }, { armR: [0.4, 0, -0.5], foreR: [0.4], chest: [-0.3, 0.7, 0], armL: [0, 0, -0.6], foreL: [0.6] }],
  slam: [{ armR: [2.9, 0, 0.5], foreR: [0.6], armL: [2.9, 0, -0.5], foreL: [0.6], chest: [0.35], spine: [0.2] }, { armR: [1.2, 0, 0.1], foreR: [0.1], armL: [1.2, 0, -0.1], foreL: [0.1], chest: [-0.5], spine: [-0.4] }, { armR: [0.8, 0, 0.1], foreR: [0.2], armL: [0.8, 0, -0.1], foreL: [0.2], chest: [-0.5], spine: [-0.4] }]
};

/**
 * Pose figure F for this frame.
 *  st: { speed, fwd, side (its velocity along and across where it faces), ground, vy, crouch, slide, climb, mantle, swim, dive, glide,
 *        ride (-1|1: which side the wall is), charge 0..1, dash, hook, hang, act {k (swing), t 0..1}, aim (pitch), aiming, bow 0..1, guard, hold, talk, sit,
 *        stagger 0..1, frozen, dead (seconds), lookY, lookX, wind, turn }
 */
export function pose(F, st, dt) {
  const Z = F.anim || (F.anim = { ph: Math.random() * 6, air: 0, move: 0, t: Math.random() * 9, cur: new Float64Array(N * 3), hp: [0, 0, 0], lean: 0, cape: [0.1, 0.1, 0.05], capeV: [0, 0, 0], roll: 0 });
  if (st.frozen) return;
  Z.t += dt; const t = Z.t, sp = st.speed || 0, run = smooth(2.2, 5.4, sp), walk = smooth(0.15, 1.2, sp), fast = smooth(6.2, 8.4, sp); T.fill(0); HP[0] = HP[1] = HP[2] = 0; let k = 14;
  Z.ph += dt * (sp < 0.15 ? 0 : 2.6 + sp * (1.62 - fast * 0.22)) * (st.fwd < -0.5 ? -1 : 1);
  const p = Z.ph, S = Math.sin(p), C = Math.cos(p), br = Math.sin(t * 1.7);

  if (st.dead != null) {
    const u = smooth(0, 0.8, st.dead); HP[1] = -0.78 * u; set(B.hips, 1.45 * u, 0, 0.12 * u); set(B.spine, 0.12); set(B.head, 0.3, 0.5); set(B.armL, 0.4, 0, -1.2); set(B.armR, 0.2, 0, 1.4); set(B.foreL, 0.6); set(B.foreR, 0.4); set(B.legL, 0.25, 0, -0.15); set(B.shinL, -0.6); set(B.legR, 0.05, 0, 0.2); set(B.shinR, -0.2); k = 9;
  } else if (st.sit) { HP[1] = -0.42; set(B.legL, 1.5, 0, -0.12); set(B.legR, 1.5, 0, 0.12); set(B.shinL, -1.5); set(B.shinR, -1.5); set(B.armL, 0.6, 0, -0.1); set(B.armR, 0.6, 0, 0.1); set(B.foreL, 0.7); set(B.foreR, 0.7); set(B.chest, 0.03 * br); }
  else if (st.swim) { const s2 = Math.sin(t * 5.4), c2 = Math.cos(t * 5.4), go = walk; set(B.hips, -lerp(0.35, 1.2 - (st.dive || 0) * 0.5, go)); set(B.head, 0.25 + 0.7 * go); set(B.armR, 1.4 + s2 * (0.4 + go * 1.2), 0, 0.5 + c2 * 0.3); set(B.armL, 1.4 - s2 * (0.4 + go * 1.2), 0, -0.5 + c2 * 0.3); set(B.foreL, 0.5); set(B.foreR, 0.5); set(B.legL, 0.1 + s2 * 0.35, 0, -0.08); set(B.legR, 0.1 - s2 * 0.35, 0, 0.08); set(B.shinL, -0.35 - s2 * 0.25); set(B.shinR, -0.35 + s2 * 0.25); set(B.footL, -0.6); set(B.footR, -0.6); HP[1] = -0.05; k = 9; }
  else if (st.climb || st.mantle) { const s2 = Math.sin(t * 9), m = st.mantle || 0; set(B.spine, -0.1 - m * 0.5); set(B.armR, 2.5 + s2 * 0.45 - m * 1.6, 0, 0.3); set(B.armL, 2.5 - s2 * 0.45 - m * 1.6, 0, -0.3); set(B.foreR, 0.7 - s2 * 0.4); set(B.foreL, 0.7 + s2 * 0.4); set(B.legR, 1.0 - s2 * 0.6 + m * 0.6, 0, 0.25); set(B.legL, 1.0 + s2 * 0.6, 0, -0.25); set(B.shinR, -1.5 + s2 * 0.4); set(B.shinL, -1.5 - s2 * 0.4); set(B.head, 0.35); k = 18; }
  else if (st.wings != null) { set(B.hips, -1.5 + st.wings * 0.9, 0, clamp(st.turn || 0, -1, 1) * 0.5); set(B.head, 0.95); set(B.chest, 0.12); set(B.armR, -0.35, 0, 0.42); set(B.armL, -0.35, 0, -0.42); set(B.foreR, 0.12); set(B.foreL, 0.12); set(B.legL, -0.12, 0, -0.03); set(B.legR, -0.12, 0, 0.03); set(B.shinL, -0.08); set(B.shinR, -0.12); set(B.footL, -0.8); set(B.footR, -0.8); k = 10; }
  else if (st.glide) { set(B.hips, -0.55); set(B.head, 0.45); set(B.armR, 0.2, 0, 1.75 + br * 0.05); set(B.armL, 0.2, 0, -1.75 - br * 0.05); set(B.foreR, 0.15); set(B.foreL, 0.15); set(B.legL, -0.1, 0, -0.06); set(B.legR, 0.15, 0, 0.06); set(B.shinL, -0.35); set(B.shinR, -0.7); k = 8; }
  else if (st.slide) { HP[1] = -0.56; set(B.hips, 0.62, st.ride ? -st.ride * 0.3 : 0, st.ride ? -st.ride * 0.45 : 0.05); set(B.spine, -0.2); set(B.chest, -0.15, 0.25); set(B.head, -0.2); set(B.legR, 0.95, 0, 0.05); set(B.shinR, -0.15); set(B.legL, 1.3, 0, -0.25); set(B.shinL, -1.75); set(B.armL, -0.7, 0, -0.7); set(B.foreL, 0.5); set(B.armR, 0.9, 0, 0.5); set(B.foreR, 0.9); k = 13; }
  else if (!st.ground) {
    const up = clamp((st.vy || 0) / 6, -1, 1), tuck = Math.max(0, up); set(B.spine, -0.12); set(B.legL, 0.55 + tuck * 0.5, 0, -0.06); set(B.shinL, -0.8 - tuck * 0.5); set(B.legR, 0.05 - tuck * 0.2, 0, 0.08); set(B.shinR, -0.55); set(B.armL, 0.3 - up * 0.5, 0, -0.85 + up * 0.25); set(B.armR, 0.2 + up * 0.3, 0, 0.85 - up * 0.25); set(B.foreL, 0.55); set(B.foreR, 0.6); if (st.ride) { set(B.hips, 0, 0, st.ride * 0.42); set(st.ride > 0 ? B.armR : B.armL, 0.2, 0, st.ride * 1.6); } k = 10;
    if (st.hang) { set(B.armR, 2.95, 0, 0.1); set(B.foreR, 0.1); set(B.legL, 0.35 + S * 0.1); set(B.legR, -0.2); }
  } else {
    const back = st.fwd < -0.5, amp = lerp(0.42, 0.88, run) * walk, bend = lerp(0.65, 1.35, run) * walk, cr = st.crouch ? 1 : 0;
    // legs: the thigh swings, the knee folds as it comes through
    for (const [leg, shin, foot, s, q] of [[B.legL, B.shinL, B.footL, S, Math.sin(p + 0.9)], [B.legR, B.shinR, B.footR, -S, Math.sin(p + 0.9 + Math.PI)]]) { set(leg, s * amp + 0.1 * walk + run * 0.16 + cr * 0.95, 0, leg === B.legL ? -0.045 : 0.045); set(shin, -(0.1 + Math.max(0, -q * -1) * bend * 0.0 + Math.max(0, Math.cos(p + (s === S ? 0.55 : 0.55 + Math.PI))) * bend) - cr * 1.45); set(foot, cr * 0.5 - s * 0.28 * walk + 0.05); }
    HP[1] = -Math.abs(C) * lerp(0.018, 0.0, run) - run * 0.04 + Math.abs(S) * -0.045 * run - cr * 0.3 + br * 0.003 * (1 - walk); HP[0] = C * 0.012 * walk;
    set(B.hips, -cr * 0.15 - run * 0.05, S * 0.11 * walk * lerp(1, 1.4, run), C * 0.035 * walk); set(B.spine, -0.07 * run - fast * 0.16 - cr * 0.22 + (back ? 0.1 : 0), -S * 0.08 * walk); set(B.chest, -0.03 * walk - fast * 0.08 + 0.02 * br, -S * lerp(0.1, 0.24, run) * walk); set(B.head, fast * 0.2 + cr * 0.3 + 0.03 * run, S * 0.04 * walk);
    const armA = lerp(0.36, 0.85, run) * walk * (1 - fast * 0.15); set(B.armL, -S * armA - 0.05 * run + 0.03 * br, 0, -0.13 - run * 0.1); set(B.armR, S * armA - 0.05 * run + 0.03 * br, 0, 0.13 + run * 0.1); set(B.foreL, 0.16 + run * 1.15 + Math.max(0, -S) * 0.3 * walk); set(B.foreR, 0.16 + run * 1.15 + Math.max(0, S) * 0.3 * walk);
    if (!walk) { set(B.legL, 0.04, 0, -0.07); set(B.legR, -0.05, 0, 0.09); set(B.shinL, -0.06); set(B.shinR, -0.03); set(B.hips, 0, 0.1, 0.015 * Math.sin(t * 0.6)); set(B.chest, 0.02 * br, -0.06); set(B.head, 0.02 * Math.sin(t * 0.8), 0.12 * Math.sin(t * 0.37)); }
    if (st.talk) { add(B.armR, 0.55 + 0.25 * Math.sin(t * 2.3), 0, 0.1); add(B.foreR, 0.9 + 0.35 * Math.sin(t * 3.1)); add(B.head, 0.06 * Math.sin(t * 2.9), 0.08 * Math.sin(t * 1.3)); }
    if (st.work) { const w = Math.sin(t * 5); set(B.armR, 1.5 + w * 0.8, 0, 0.1); set(B.foreR, 0.9 + w * 0.3); set(B.armL, 0.9, 0, 0.05); set(B.foreL, 0.6); add(B.spine, -0.2 - w * 0.08); }
  }
  /* what the hands are doing over what the legs are doing */
  if (st.hold === "staff" && !st.act && !st.swim) { set(B.armR, lerp(0.35, T[B.armR * 3], 0.3), 0, 0.28); set(B.foreR, 0.9); set(B.handR, -0.9 - run * 0.3); } else if (st.hold && st.hold !== "bow" && !st.act && !st.swim && !st.climb) set(B.handR, run > 0.5 ? -0.2 : -0.35);
  if (st.guard) mixTo({ armR: [0.95, 0, -0.35], foreR: [1.1], handR: [-0.4], armL: [1.05, 0, 0.25], foreL: [1.2], chest: [-0.05, -0.2, 0] }, 0.9);
  if (st.aiming && st.hold !== "bow") mixTo({ armL: [1.5 + st.aim * 0.8, 0, -0.1], foreL: [0.15], chest: [0.1 * st.aim, -0.25, 0] }, 0.85);
  if (st.bow != null) { const a = st.aim || 0, d = st.bow; mixTo({ armL: [1.55 + a, 0, -0.75], foreL: [0.06], handL: [0], armR: [1.5 + a, 0, 0.75 + d * 0.35], foreR: [1.5 + d * 0.75], chest: [a * 0.25, -0.85, 0], head: [a * 0.45, 0.75, 0], spine: [0, -0.2] }, 0.95); k = 18; }
  if (st.charge > 0) mixTo({ armR: [-0.7 - st.charge * 0.25, 0, 0.75], foreR: [1.15], handR: [-1.0], armL: [1.35, 0, -0.05], foreL: [0.3], chest: [-0.1, -0.7, 0], spine: [-0.25, -0.25], legL: [1.05, 0, -0.1], shinL: [-1.15], legR: [-0.35, 0, 0.12], shinR: [-0.8] }, smooth(0, 0.25, st.charge)), HP[1] -= 0.3 * smooth(0, 0.35, st.charge) * (st.ground ? 1 : 0.2), k = 16;
  if (st.dash) mixTo({ hips: [-0.75], armR: [1.75, 0, 0.1], foreR: [0.05], handR: [-1.5], armL: [-0.7, 0, -0.5], foreL: [0.4], legL: [0.5], shinL: [-0.9], legR: [-0.45], shinR: [-0.3], head: [0.55], chest: [0, 0.4] }, 0.95), k = 22;
  if (st.act && SWINGS[st.act.k]) { const W = SWINGS[st.act.k], u = st.act.t; if (u < 0.32) mixTo(W[0], smooth(0, 0.2, u)); else if (u < 0.56) { mixTo(W[0], 1); mixTo(W[1], smooth(0.32, 0.5, u)); if (u > 0.46) mixTo(W[2], smooth(0.46, 0.56, u)); } else mixTo(W[2], 1 - smooth(0.66, 1, u)); if (st.act.k === "spin") HP[2] = 0, add(B.hips, 0, smooth(0.25, 0.65, u) * TAU, 0); k = u < 0.32 ? 18 : 34; }
  if (st.stagger > 0) { add(B.chest, 0.4 * st.stagger, 0.3 * st.stagger); add(B.head, 0.3 * st.stagger); add(B.armL, 0, 0, -0.5 * st.stagger); add(B.armR, 0, 0, 0.5 * st.stagger); }
  if (st.lookY && st.dead == null) { add(B.head, (st.lookX || 0) * 0.5, clamp(st.lookY, -1.1, 1.1) * 0.6); add(B.chest, 0, clamp(st.lookY, -1.1, 1.1) * 0.22); }
  Z.lean = damp(Z.lean, clamp(st.turn || 0, -1, 1) * run * 0.22, 6, dt); T[2] += Z.lean;

  /* chase it */
  const e = 1 - Math.exp(-k * dt), spin = st.act && st.act.k === "spin";
  for (let i = 0; i < 17; i++) { const o = i * 3, b = F.bones[i].rotation; for (let c = 0; c < 3; c++) Z.cur[o + c] = spin && i === 0 && c === 1 ? T[1] : Z.cur[o + c] + (T[o + c] - Z.cur[o + c]) * e; b.set(Z.cur[o], Z.cur[o + 1], Z.cur[o + 2]); }
  if (!spin && Math.abs(Z.cur[1]) > 3.2) Z.cur[1] -= Math.sign(Z.cur[1]) * TAU;
  for (let c = 0; c < 3; c++) Z.hp[c] += (HP[c] - Z.hp[c]) * e; const r = F.bones[0].userData.rest; F.bones[0].position.set(r.x + Z.hp[0], r.y + Z.hp[1], r.z + Z.hp[2]);
  /* cloth and hair: three pendulums that want to hang, pushed by going fast and by the wind */
  const push = clamp(sp * 0.1 + (st.ground ? 0 : -(st.vy || 0) * 0.09) + (st.glide ? 0.55 : 0), -0.1, st.glide ? 1.5 : 1.25) + 0.05 + (st.wind || 0) * 0.07 * (1 + Math.sin(t * 2.1)); for (let i = 0; i < 3; i++) { const want = (push * [0.85, 0.35, 0.22][i] - (i === 0 ? T[B.hips * 3] + T[B.spine * 3] + T[B.chest * 3] : 0) * 0.0) + Math.sin(t * (4 + sp * 0.8) - i * 1.1) * (0.02 + sp * 0.006); Z.capeV[i] += ((want - Z.cape[i]) * 70 - Z.capeV[i] * 9) * Math.min(dt, 0.033); Z.cape[i] += Z.capeV[i] * Math.min(dt, 0.033); F.bones[17 + i].rotation.set(-Math.max(-0.05, Z.cape[i]) - (i === 0 ? Z.cur[3] + Z.cur[6] + Math.min(0, Z.cur[0]) * 0.7 : 0), 0, 0); }
  // the cloak opened: stiff, wide, swept back, beating a little at the tips
  { const w = Z.wing = damp(Z.wing || 0, st.wings != null ? 1 : st.glide ? 0.55 : 0, 9, dt); for (let i = 0; i < 3; i++) { const b = F.bones[17 + i], q = i === 0 ? 1 + w * 2.1 : 1 + w * 0.22; b.scale.set(q, 1, 1); if (w > 0.02 && st.wings != null) b.rotation.x += ((i ? 0.06 : -0.12) + Math.sin(t * 9 - i) * 0.03 - b.rotation.x) * w; } }
  F.bones[20].rotation.set(-Z.cape[0] * 0.55 - Z.cur[12] * 0.7, 0, S * 0.05 * walk); F.bones[21].rotation.set(-Z.cape[1] * 0.8, 0, S * 0.09 * walk);
  /* the face lives */
  F.blink -= dt; if (F.blink < 0) F.blink = 2 + Math.random() * 4; const mood = st.dead != null ? 1 : st.stagger > 0.3 ? 4 : F.blink < 0.11 ? 1 : st.talk && Math.sin(t * 11) > 0 ? 5 : st.act || st.charge > 0 || st.dash ? 3 : st.happy ? 2 : 0; F.setMood(mood);
}
