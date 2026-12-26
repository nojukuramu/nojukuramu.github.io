/* gaits.js — how the wild animals stand, eat, sleep, run and fly, worked out once each and then only played.
 *
 * beasts.js poses every creature afresh every step, which is right for something you fight and too dear for a hillside of
 * deer. swarm.js already keeps a strip of poses for its flocks; this fills one for every animal, and because each pose is
 * a plain function of how far round the stride it is, the last frame of a clip runs into its first. A new set of poses
 * rather than poseBeast's: hers are eased towards from wherever a body was, so they never come round to where they began.
 *
 *   ready(k, sp)     makes the strip of a model once. sp: { rig: "hoof" | "paw" | "hop" | "low" | "crab" | "wing", ... }
 *   stride(k, clip)  metres covered by one round of a clip at scale 1, so that feet do not slide
 * Bones: four legs as beasts.js has them (rabbits have ears 14, 15); birds and crabs as tools/bake-fauna.py lists them. */
import * as swarm from "./swarm.js"; import { hold } from "./flesh.js"; import { smooth, clamp, TAU } from "./util.js";
const sin = Math.sin, cos = Math.cos, bump = (u, a, b) => smooth(a, (a + b) / 2, u) * (1 - smooth((a + b) / 2, b, u)); const LEN = {};
export const stride = (k, clip) => (LEN[k] && LEN[k][clip]) || 1;

/* how far to bend so that the mouth comes to the ground: tried, not solved */
function reach(J, muzzle, dip) { const N = J[2], H = [J[3][1] - N[1], J[3][2] - N[2]]; let best = -0.5, bd = 9; for (let a = 0; a > -2.1; a -= 0.03) { const b = -1.05 - a * 0.25, t = clamp(b, -2, -0.6), y = N[1] - dip + H[0] * cos(a) - H[1] * sin(a) - muzzle[1] * sin(t) * -1 - muzzle[0] * cos(t), d = Math.abs(y - 0.05); if (d < bd) { bd = d; best = a; } } return best; }

function legs4(T, p, sp) { // p: [front left, front right, back left, back right] each { a: swing, k: knee }
  for (let i = 0; i < 4; i++) { const back = i > 1, q = p[i]; T(4 + i * 2, q.a); T(5 + i * 2, (back ? 1 : -1) * q.k * (sp.stiff || 1)); }
}
const step = (u, amp, lift) => { const x = (u % 1 + 1) % 1, s = x < 0.6 ? 1 - x / 0.6 * 2 : -1 + (x - 0.6) / 0.4 * 2; return { a: sin(s * Math.PI / 2) * amp, k: x > 0.6 ? sin((x - 0.6) / 0.4 * Math.PI) * lift : 0 }; };
function four(F, clip, u, T, P, sp, J) {
  const w = u * TAU, h = J[0][1], mz = sp.muzzle || [0.05, 0.25], leg = h * 0.95;
  if (clip === "idle") { P[1] = sin(w) * h * 0.004; T(2, 0.03 * sin(w), 0.16 * sin(w)); T(3, 0.05 * sin(w * 2 + 1), 0.22 * sin(w)); T(12, -0.35, bump(u, 0.2, 0.32) * 0.7 - bump(u, 0.32, 0.44) * 0.7); T(13, 0.15, 0.2 * sin(w * 2)); }
  else if (clip === "alert") { T(2, 0.16); T(3, -0.06 + 0.015 * sin(w)); T(12, 0.25 + (sp.flag || 0)); }
  else if (clip === "graze") { const dip = sp.dip || 0; T(0, -dip); for (const b of [4, 6, 8, 10]) T(b, dip + (b < 8 ? (b === 4 ? 0.14 : -0.12) : 0)); const a = reach(J, mz, dip * J[1][2] * -1) + 0.03 * sin(w), t = -1.05 - a * 0.25; T(2, a, 0.1 * sin(w)); T(3, clamp(t, -2, -0.6) - a + 0.05 * sin(w * 4), 0.05 * sin(w * 2)); T(12, -0.4, 0.4 * bump(u, 0.5, 0.7)); }
  else if (clip === "sleep") { P[1] = -(h - J[0][1] * (sp.lie || 0.34)); for (const b of [4, 6]) { T(b, 1.25); T(b + 1, -2.5); } for (const b of [8, 10]) { T(b, 1.3); T(b + 1, -2.8); } P[1] += sin(w) * h * 0.008; T(2, -0.75 * (sp.tuck || 1), 0.75); T(3, -0.35, 0.6); T(12, -0.7, 0.8); T(13, 0, 0.7); }
  else if (clip === "walk") { const A = sp.walk || 0.36, L = [0.25, 0.75, 0, 0.5].map((o) => step(u + o, A, 0.8)); legs4(T, L, sp); P[1] = sin(w * 2) * h * 0.012; T(0, 0, 0, 0.02 * sin(w)); T(2, 0.05 * sin(w * 2 + 0.6) - 0.05); T(3, -0.03 * sin(w * 2 + 0.6)); T(12, -0.4, 0.15 * sin(w)); return 4 * leg * sin(A) * 0.86; }
  else if (clip === "run" || clip === "charge") { const A = sp.run || 0.72, L = [0, 0.1, 0.52, 0.6].map((o) => step(u + o, A, 1.35)); legs4(T, L, sp); const f = cos(w - 0.6); P[1] = (0.5 + 0.5 * sin(w + 0.9)) * h * (sp.bound || 0.1); T(0, f * 0.09); T(1, -f * 0.1); T(2, clip === "charge" ? -0.5 : -0.12 - f * 0.1); T(3, clip === "charge" ? -0.35 : 0.1 + f * 0.05); T(12, clip === "charge" ? 0.3 : 0.15 + (sp.flag || 0), 0.1 * sin(w)); T(13, 0.1); return 4 * leg * sin(A) * 1.35; }
  else if (clip === "paw") { T(2, -0.45); T(3, -0.4 + 0.06 * sin(w * 2)); const q = step(u * 2, 0.5, 1.5); T(4, q.a); T(5, -q.k); T(12, 0.4); }
  else if (clip === "dead") { const d = smooth(0, 1, u); T(0, 0, 0, 1.45 * d); P[1] = -(h - J[0][1] * 0.3) * d; for (let i = 0; i < 4; i++) T(4 + i * 2, 0.3 * d * (i % 2 ? 1 : -1)); T(2, -0.3 * d); }
}
/* Rabbits and squirrels: one leap to a round. */
function hop(F, clip, u, T, P, sp, J) {
  const w = u * TAU, ears = J.length > 14, E = (a, b) => { if (ears) { T(14, a, 0, b || 0); T(15, a, 0, -(b || 0)); } }, h = J[0][1];
  if (clip === "idle") { E(0.15 + 0.5 * bump(u, 0.1, 0.22), 0); if (ears) T(15, 0.12, 0.6 * bump(u, 0.55, 0.7)); T(3, 0.05 * sin(w * 6) * bump(u, 0.3, 0.9), 0.3 * sin(w)); T(12, 0.1 * sin(w)); T(13, 0.1 * sin(w + 1)); }
  else if (clip === "alert") { const a = ears ? 0.85 : 0.75; T(0, a); for (const b of [8, 10]) T(b, -a); for (const b of [4, 6]) { T(b, -0.5 + 0.05 * sin(w)); T(b + 1, 0.9); } T(3, -a * 0.85, 0.12 * sin(w)); E(-0.12, 0.04); P[1] = h * 0.12; T(12, -a * 0.9); }
  else if (clip === "graze") { if (ears) { T(2, -0.35); T(3, -0.55 + 0.05 * sin(w * 5), 0.1 * sin(w)); E(0.45); } else { T(0, 0.7); for (const b of [8, 10]) T(b, -0.7); for (const b of [4, 6]) { T(b, 0.35 + 0.08 * sin(w * 5)); T(b + 1, 0.9); } T(3, -0.75 + 0.06 * sin(w * 5)); T(12, -0.55); P[1] = h * 0.1; } }
  else if (clip === "sleep") { P[1] = -h * 0.28 + sin(w) * h * 0.02; for (const b of [4, 6]) { T(b, 1.1); T(b + 1, -1.4); } T(8, 0.3); T(10, 0.3); T(3, -0.3); E(1.25); T(12, 0.5, 0.9); T(13, 0, 0.8); }
  else if (clip === "dead") { const d = smooth(0, 1, u); T(0, 0, 0, 1.5 * d); P[1] = -h * 0.4 * d; E(0.9 * d); }
  else { const k = clip === "run" ? 1 : 0.55, a = bump(u, 0.05, 0.75), push = bump(u, 0, 0.4), land = bump(u, 0.55, 1); P[1] = a * h * (clip === "run" ? 1.35 : 0.6); T(0, (push * 0.5 - land * 0.55) * k); T(1, (-push * 0.15 + land * 0.35) * k); for (const b of [8, 10]) { T(b, (-push * 1.5 + land * 1.0) * k); T(b + 1, push * 0.9 * k); } for (const b of [4, 6]) { T(b, (bump(u, 0.15, 0.7) * 1.2 - land * 0.7) * k + 0.1); T(b + 1, -push * 0.8 * k); } T(3, (-push * 0.35 + land * 0.3) * k); E(clip === "run" ? 1.05 : 0.45 + push * 0.3); T(12, ears ? 0 : -0.5 - push * 0.7 * k); T(13, ears ? 0 : -0.3 * push); return clip === "run" ? 1.25 * (h / 0.125) : 0.42 * (h / 0.125); }
}
/* What trundles, and shuts itself up: the badger only borrows the walk. */
function low(F, clip, u, T, P, sp, J, Z) {
  if (clip === "tuck") { const h = J[0][1]; Z(3, sp.shell ? 0.35 : 0.25); Z(2, sp.shell ? 0.6 : 0.5); for (const b of [4, 6, 8, 10]) Z(b, sp.shell ? 0.45 : 0.1); if (sp.shell) { P[1] = -h * 0.5; } else { P[1] = -h * 0.12; T(1, -0.35); } return; }
  if (clip === "idle" || clip === "alert") { T(3, 0.12 * sin(u * TAU * 3) * bump(u, 0, 0.6), 0.35 * sin(u * TAU)); return; } if (clip === "graze") { T(3, -0.35 + 0.1 * sin(u * TAU * 3), 0.2 * sin(u * TAU)); return; }
  if (clip === "walk" || clip === "run") { const A = clip === "run" ? 0.6 : 0.45, L = [0.25, 0.75, 0, 0.5].map((o) => step(u + o, A, 0.5)); if (sp.shell) L.forEach((q, i) => T(4 + i * 2, 0, (i % 2 ? 1 : -1) * q.a, (i % 2 ? 1 : -1) * q.k * 0.4)); else legs4(T, L, sp); T(0, 0, 0.05 * sin(u * TAU), 0.05 * sin(u * TAU)); T(3, 0.05 * sin(u * TAU * 2), 0.1 * sin(u * TAU)); return 4 * J[0][1] * sin(A) * (sp.shell ? 1.4 : 1); } four(F, clip, u, T, P, sp, J);
}
function crab(F, clip, u, T, P) { const w = u * TAU, go = clip === "walk" || clip === "run"; for (let i = 0; i < 6; i++) { const s = i < 3 ? -1 : 1, ph = w + (i % 2 ? Math.PI : 0) + (s > 0 ? 0.6 : 0); T(3 + i, 0, go ? 0.12 * sin(ph) : 0, go ? s * Math.max(0, cos(ph)) * 0.35 + 0.22 * sin(ph) : 0); } const up = clip === "alert" ? 0.9 : clip === "graze" ? -0.15 + 0.2 * sin(w * 2) : 0.08 * sin(w); T(1, up, 0.15 * sin(w)); T(2, clip === "graze" ? -0.15 - 0.2 * sin(w * 2) : up, -0.15 * sin(w)); P[1] = go ? 0.01 * sin(w * 2) : clip === "tuck" || clip === "sleep" ? -0.05 : 0; if (clip === "dead") { T(0, 0, 0, Math.PI * smooth(0, 1, u)); P[1] = 0.05 * u; } if (go) return 0.34; }
function wing(F, clip, u, T, P, sp, J, Z) {
  const w = u * TAU, H = J[0][1], nk = Math.hypot(J[2][1] - J[1][1], J[2][2] - J[1][2]), long = nk > 0.12, open = clip === "fly" || clip === "glide"; if (!open) { Z(3, 0.02); Z(5, 0.02); }
  const na = Math.atan2(J[2][1] - J[1][1], -(J[2][2] - J[1][2])); // how steeply the neck is held
  if (open) { const f = clip === "fly" ? sin(w) : 0.12 + 0.03 * sin(w), g = clip === "fly" ? sin(w - 0.9) : 0.1; T(3, 0, 0, -(f * (sp.beat || 0.8) + 0.08)); T(5, 0, 0, f * (sp.beat || 0.8) + 0.08); T(4, 0, 0, -g * 0.5); T(6, 0, 0, g * 0.5); P[1] = clip === "fly" ? -cos(w - 0.5) * H * 0.0 - f * 0.03 * (sp.big || 1) : 0; T(1, long ? -(na - 0.12) : -na * 0.45); T(2, long ? na - 0.12 : na * 0.45); T(0, sp.tilt || 0); for (const b of [8, 9]) { T(b, -1.35 - (sp.tilt || 0)); T(b + 2, long ? -0.12 : 0.5); } T(7, 0.05 * sin(w)); return; }
  const tuck = () => { for (const b of [8, 9]) Z(b, 0.25); P[1] = -H + J[0][1] * 0 + (sp.draft || 0.05); };
  if (clip === "float" || clip === "dabble") { tuck(); P[1] += sin(w) * 0.008; T(0, 0, 0, 0.02 * sin(w)); if (clip === "dabble") { T(0, -1.15 - 0.08 * sin(w * 2)); P[1] -= 0.02; T(1, -0.4); T(7, 0.2 * sin(w * 4)); } else { T(1, 0.04 * sin(w * 2), 0.3 * sin(w)); T(2, 0, 0.3 * sin(w)); } return; }
  if (clip === "sleep") { P[1] = long ? 0 : -H * 0.45; if (!long) for (const b of [8, 9]) Z(b, 0.5); else { T(8, 1.0); T(10, -1.9); } T(1, 0.5, 0, 0); T(2, -0.3, 2.6); return; }
  if (clip === "graze") { const dn = smooth(0, 0.18, u) * (1 - smooth(0.72, 0.92, u)), pk = 1 + 0.12 * sin(w * 6) * dn, b = (sp.bow || 0.55) * dn; T(0, -b * pk); for (const q of [8, 9]) T(q, b * pk); T(1, -(sp.bend || 0.7) * dn * pk); T(2, (sp.nod || -0.4) * dn, (1 - dn) * 0.5 * sin(w * 2)); return; }
  if (clip === "alert") { T(0, 0.1); T(8, -0.1); T(9, -0.1); T(1, long ? 0.12 : 0.2, 0.05 * sin(w)); T(2, -0.2, 0.2 * sin(w)); return; }
  if (clip === "dead") { const d = smooth(0, 1, u); T(0, 0, 0, 1.6 * d); P[1] = -H * 0.6 * d; T(1, -0.6 * d); return; }
  if (clip === "walk" || clip === "run") { const A = clip === "run" ? 0.75 : 0.45; for (const [b, o] of [[8, 0], [9, 0.5]]) { const q = step(u + o, A, 1.1); T(b, q.a); T(b + 2, -q.k); } const bob = sin(w * 2); T(1, -0.08 + bob * 0.09); T(2, 0.08 - bob * 0.09); T(0, clip === "run" ? -0.12 : 0, 0, 0.03 * sin(w)); P[1] = Math.abs(sin(w)) * H * 0.03; return 4 * H * 0.85 * sin(A) * (clip === "run" ? 1.15 : 0.85); }
  T(1, 0.05 * sin(w), 0.35 * sin(w)); T(2, 0, 0.5 * sin(w + 0.5) + 0.3 * bump(u, 0.3, 0.45)); T(7, 0.1 * bump(u, 0.6, 0.75)); P[1] = 0.002 * sin(w * 2);
}
const RIG = { hoof: four, paw: four, hop, low, crab, wing }, LAND = { idle: 24, alert: 8, graze: 24, sleep: 8, walk: 18, run: 16, dead: 10 }, EXTRA = { hoof: { charge: 16, paw: 16 }, paw: {}, hop: {}, low: { tuck: 2 }, crab: { tuck: 2 }, wing: { fly: 14, glide: 8, float: 10, dabble: 12 } };
/** Makes the strip of a model, once. False if its shape is not here. */
export function ready(k, sp) {
  if (LEN[k]) return true; if (!swarm.has(k)) return false; const L = (LEN[k] = {}), J = swarm.rig(k).J, fn = RIG[sp.rig];
  swarm.strip(k, (F, keep) => { const C = Object.assign({}, LAND, EXTRA[sp.rig]); for (const clip in C) for (let i = 0, n = C[clip]; i < n; i++) { const A = F.bones.map(() => [0, 0, 0]), P = [0, 0, 0], Zs = F.bones.map(() => 1); const l = fn(F, clip, clip === "dead" ? i / (n - 1) : i / n, (b, x, y, z) => { const q = A[b]; if (q) { q[0] += x || 0; q[1] += y || 0; q[2] += z || 0; } }, P, sp, J, (b, s) => { Zs[b] = s; }); if (l) L[clip] = l; F.bones.forEach((b, j) => { b.rotation.set(A[j][0], A[j][1], A[j][2]); b.scale.setScalar(Zs[j]); b.position.copy(b.userData.rest); if (!j) { b.position.x += P[0]; b.position.y += P[1]; b.position.z += P[2]; } }); hold(F); keep(clip); } }); return true;
}
