/* gear.js — what the players wear.
 *
 * The body (models.js's human.glb) is a person in a shirt with bare feet. This dresses it, once, as the
 * file arrives: helmet, plates, pads, belt and boots are lofted here in the bind pose, in the body's own
 * frame (metres, feet on y = 0, facing -z, arms out, Left at -x), and merged into the body's one geometry
 * with each piece fixed to one bone. So a dressed player is still a single skinned draw, and the x-ray
 * copy and your own first-person arms wear the same kit without knowing about it.
 *
 * Built rather than downloaded because it has to agree with skeleton.js: a plate that stood well outside
 * the hitboxes would be a place you can see and shoot and not hit. Everything here keeps close to them.
 *
 * Colour is an atlas column of its own (GEAR_ZONES, one band each) beside the body's, painted by
 * models.js. The player's colour is kept to the hard shell — helmet, plates, shoulder and knee caps — and
 * everything that would be cloth, webbing or rubber on a real one is. What the gear covers completely — hair, eyes, feet — is left out of the merged body. */

import * as THREE from "three";
import { toCreasedNormals, mergeVertices } from "../vendor/jsm/utils/BufferGeometryUtils.js";

export const GEAR_ZONES = ["armour", "armourDark", "rubber", "webbing", "metal", "sole", "light", "trim"];
const Z = Object.fromEntries(GEAR_ZONES.map((n, i) => [n, i]));
const HARD = new Set([Z.armour, Z.armourDark, Z.metal]);     // what chips; cloth and rubber only get dirty
const HIDDEN = new Set([1, 2, 5, 6]);     // the body's own bands (uv.y * 8): mittens, boots, hair, eyes

/* ---------------------------------------------------------------
   Lofting
   --------------------------------------------------------------- */
/* Where a ring's (along, across, up) go: the axis it is stacked on, then its two half-widths. */
const AXES = { y: (t, u, v) => [u, t, v], x: (t, u, v) => [t, u, v], z: (t, u, v) => [u, v, t] };
/**
 * A closed solid through a stack of rings [t, u, v, ru, rv]: centre (u, v) and half-widths at t along
 * `axis`. Each ring is a superellipse: n = 2 is round, 4 a soft box, 8 a chamfered one. Returns a flat list
 * of triangles' corners, [x, y, z, wear].
 *
 * Wear is how much a corner gets knocked: all of it at the two rims (and down the long corners of anything
 * boxy), none a centimetre in — so on a piece that shows it (`hard`) a ring is put in there, or the paint
 * would look worn all over.
 */
const loft = (axis, rings, n, seg) => ({ axis, rings, n: n || 2.6, seg: seg || 14 });
function skin({ axis, rings, n, seg }, hard) {
  const last = rings.length - 1, inset = (a, b) => { const k = Math.min(0.45, 0.012 / Math.abs(b[0] - a[0])); return a.map((x, i) => x + (b[i] - x) * k); };
  let rub = rings.map((_, i) => (i === 0 || i === last ? 1 : last > 2 && (i === 1 || i === last - 1) ? 0.8 : 0));
  if (hard && last > 2) {
    const m = rings.length, a = inset(rings[1], rings[2]), b = inset(rings[last - 1], rings[last - 2]);
    rings = [...rings.slice(0, 2), a, ...rings.slice(2, m - 2), b, ...rings.slice(m - 2)];
    rub = [...rub.slice(0, 2), 0, ...rub.slice(2, m - 2), 0, ...rub.slice(m - 2)];
  }
  const to = AXES[axis], out = [];
  const pw = (c) => Math.sign(c) * Math.pow(Math.abs(c), 2 / n);
  const at = rings.map(([t, u, v, ru, rv], k) => Array.from({ length: seg }, (_, i) => {
    const a = (i + 0.5) / seg * Math.PI * 2;
    const corner = n >= 4 && Math.abs(Math.sin(a * 2)) > 0.9 ? 0.7 : 0;
    return [...to(t, u + pw(Math.cos(a)) * ru, v + pw(Math.sin(a)) * rv), Math.max(rub[k], corner)];
  }));
  const mid = rings.map(([t, u, v], k) => [...to(t, u, v), rub[k] * 0.3]);
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), O = new THREE.Vector3();
  // wound to face away from `from`, so no axis or ring order can turn a piece inside out
  const tri = (a, b, c, from) => {
    A.fromArray(a); B.fromArray(b).sub(A); C.fromArray(c).sub(A); O.fromArray(from).sub(A);
    if (B.cross(C).dot(O) > 0) out.push(a, c, b); else out.push(a, b, c);
  };
  for (let k = 0; k + 1 < rings.length; k++) {
    const from = mid[k].map((x, j) => (x + mid[k + 1][j]) / 2);
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg;
      tri(at[k][i], at[k][j], at[k + 1][j], from); tri(at[k][i], at[k + 1][j], at[k + 1][i], from);
    }
  }
  const L = rings.length - 1;
  for (const [k, inner] of [[0, 1], [L, L - 1]]) for (let i = 0; i < seg; i++) tri(mid[k], at[k][i], at[k][(i + 1) % seg], mid[inner]);
  return out;
}
/** The common case: one cross-section from t0 to t1, its ends bevelled by b. */
function bar(axis, t0, t1, u, v, ru, rv, n, b, seg) {
  if (b == null) b = Math.min(0.012, ru * 0.3, rv * 0.3);
  // a strap a few millimetres thick shows no bevel, and there are dozens of them
  if (b <= 0.003) return loft(axis, [[t0, u, v, ru, rv], [t1, u, v, ru, rv]], n || 4, seg || 12);
  const s = Math.sign(t1 - t0);
  return loft(axis, [[t0, u, v, ru - b, rv - b], [t0 + b * s, u, v, ru, rv], [t1 - b * s, u, v, ru, rv], [t1, u, v, ru - b, rv - b]], n || 4, seg || 12);
}

/* ---------------------------------------------------------------
   Gloves
   --------------------------------------------------------------- */
/**
 * A closed solid along any path: rings { c, u, s, w, wear } — centre, half-height, half-width, and which bone it
 * goes with: [bone] or [bone, next, how much of next], so a finger bends at its joint instead of hinging apart.
 * Same corners as skin(), with the ring's binding on the end.
 */
function tube(rings, n, seg) {
  const out = [], pw = (c) => Math.sign(c) * Math.pow(Math.abs(c), 2 / n), UP = new THREE.Vector3(0, 1, 0);
  const c = rings.map((r) => new THREE.Vector3(...r.c)), d = new THREE.Vector3(), u = new THREE.Vector3(), s = new THREE.Vector3(), q = new THREE.Vector3();
  const at = rings.map((r, k) => {
    d.subVectors(c[Math.min(k + 1, c.length - 1)], c[Math.max(k - 1, 0)]).normalize();
    s.crossVectors(d, UP).normalize(); u.crossVectors(s, d);
    return Array.from({ length: seg }, (_, i) => {
      const a = (i + 0.5) / seg * Math.PI * 2, y = pw(Math.sin(a));
      q.copy(c[k]).addScaledVector(s, pw(Math.cos(a)) * r.s).addScaledVector(u, y * r.u);
      // only the back of a hand gets knocked
      return [q.x, q.y, q.z, (r.wear || 0) * Math.max(0, y), r.w];
    });
  });
  const mid = rings.map((r) => [...r.c, 0, r.w]);
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), O = new THREE.Vector3();
  const tri = (a, b, e, from) => { A.fromArray(a); B.fromArray(b).sub(A); C.fromArray(e).sub(A); O.fromArray(from).sub(A); if (B.cross(C).dot(O) > 0) out.push(a, e, b); else out.push(a, b, e); };
  for (let k = 0; k + 1 < rings.length; k++) {
    const from = mid[k].slice(0, 3).map((x, j) => (x + mid[k + 1][j]) / 2);
    for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; tri(at[k][i], at[k][j], at[k + 1][j], from); tri(at[k][i], at[k + 1][j], at[k + 1][i], from); }
  }
  const L = rings.length - 1;
  for (const [k, inner] of [[0, 1], [L, L - 1]]) for (let i = 0; i < seg; i++) tri(mid[k], at[k][i], at[k][(i + 1) % seg], mid[inner]);
  return out;
}
const CLOTH = 0.125, LEATHER = 0.375;      // where in the glove's band, across: grit.js tells the two apart by it
/*
 * One glove. The body has a mitten's bones — one chain for all four fingers and one for the thumb — so the
 * fingers share the chain's joints, side by side along the line they all bend about, and what makes them four
 * fingers and not a rake is built in: their lengths, a first finger that stays straighter than the rest (it is
 * the one on the trigger) and a last one that curls sooner. J: where the joints are, in the bind pose.
 */
function gloveOf(side, J) {
  const out = [], sx = side === "Left" ? -1 : 1, H = side + "Hand", I = [1, 2, 3, 4].map((i) => J[H + "Index" + i]), Th = [1, 2, 3, 4].map((i) => J[H + "Thumb" + i]);
  const B = [1, 2, 3].map((i) => H + "Index" + i), K = [1, 2, 3].map((i) => H + "Thumb" + i), wrist = J[H];
  const add = (mat, pts) => out.push([mat, pts]);
  // a digit through its joints: thick at the joints, waisted between, blended across each. bend: how far the last bone is already turned
  const digit = (p, bones, root, r, len, bend, flat) => {
    const lerp = (a, b, k) => a.map((x, j) => x + (b[j] - x) * k), rings = [], caps = [];
    const tip = lerp(p[2], p[3], len); tip[1] -= bend * Math.abs(p[3][0] - p[2][0]);
    const R = (c, k, w, wear) => ({ c, u: r * k * (flat || 0.96), s: r * k, w, wear });
    rings.push(R(lerp(p[0], root, 0.35), 0.98, [H]), R(p[0], 1.08, [H, bones[0], 0.5], 0.5), R(lerp(p[0], p[1], 0.22), 1.0, [bones[0]], 0.2), R(lerp(p[0], p[1], 0.55), 0.93, [bones[0]]), R(lerp(p[0], p[1], 0.84), 0.98, [bones[0], bones[1], 0.12], 0.2),
      R(p[1], 1.03, [bones[0], bones[1], 0.5], 1), R(lerp(p[1], p[2], 0.2), 0.95, [bones[0], bones[1], 0.92], 0.2), R(lerp(p[1], p[2], 0.42), 0.88, [bones[1]]));
    // the fingertip's own leather, standing a stitch proud of the cloth
    caps.push(R(lerp(p[1], p[2], 0.3), 0.9, [bones[1]]), R(lerp(p[1], p[2], 0.33), 1.0, [bones[1]], 0.6), R(lerp(p[1], p[2], 0.75), 0.95, [bones[1]]), R(p[2], 0.99, [bones[1], bones[2], 0.5], 0.8), R(lerp(p[2], tip, 0.3), 0.94, [bones[2]], 0.2), R(lerp(p[2], tip, 0.65), 0.9, [bones[2]], 0.3), R(lerp(p[2], tip, 0.9), 0.74, [bones[2]], 0.3), R(tip, 0.42, [bones[2]], 0.2));
    add(CLOTH, tube(rings, 2.3, 10)); add(LEATHER, tube(caps, 2.3, 10));
  };
  const mz = I[0][2], F = [[-0.0375, 0.0106, 1.15, -0.3], [-0.0125, 0.0109, 1.45, -0.06], [0.0125, 0.0105, 1.2, 0.1], [0.0362, 0.0094, 0.75, 0.3]];
  F.forEach(([dz, r, len, bend]) => {
    // the outer fingers' knuckles sit a little lower: a hand is an arch
    const drop = -Math.pow(Math.abs(dz) / 0.0375, 2) * 0.0025, p = I.map((q, k) => [q[0], q[1] + drop, mz + dz * (1 - k * 0.035) + (q[2] - mz) * 0.5]);
    digit(p, B, [wrist[0] + sx * 0.02, wrist[1], mz + dz * 0.85], r, len, bend);
  });
  digit([Th[0], Th[1], Th[2], Th[3]], K, [wrist[0], wrist[1] - 0.004, wrist[2]], 0.0122, 1.1, 0, 0.9);
  // the hand itself: cloth over the back, leather over the palm and the ball of the thumb
  const X = (t) => sx * t, y = wrist[1], ky = I[0][1], kx = Math.abs(I[0][0]);
  const slab = (list, w) => list.map(([t, yy, z, u, s, wear]) => ({ c: [X(t), yy, z], u, s, w: w || [H], wear }));
  add(CLOTH, tube(slab([[0.768, y, 0.058, 0.02, 0.028], [0.785, y + 0.001, 0.06, 0.0205, 0.032], [0.81, y + 0.003, 0.064, 0.019, 0.04], [0.84, y + 0.003, 0.068, 0.0175, 0.0465, 0.3], [kx - 0.012, ky + 0.002, mz, 0.0155, 0.048, 0.7], [kx + 0.004, ky, mz, 0.0125, 0.046, 0.4], [kx + 0.012, ky - 0.001, mz, 0.008, 0.042]]), 3, 18));
  add(LEATHER, tube(slab([[0.79, y - 0.009, 0.062, 0.012, 0.03], [0.8, y - 0.011, 0.064, 0.015, 0.036], [0.835, y - 0.01, 0.068, 0.0145, 0.044], [kx - 0.012, ky - 0.006, mz, 0.0125, 0.0465], [kx + 0.002, ky - 0.007, mz, 0.009, 0.044]]), 3, 16));
  add(LEATHER, tube([{ c: [X(0.795), y - 0.008, 0.042], u: 0.012, s: 0.013, w: [H] }, { c: [X(0.812), y - 0.009, 0.036], u: 0.0175, s: 0.018, w: [H] }, { c: Th[0].map((v, j) => v - (j === 1 ? 0.005 : 0)), u: 0.0175, s: 0.0175, w: [H, K[0], 0.5] },
    { c: Th[0].map((v, j) => v + (Th[1][j] - v) * 0.6 - (j === 1 ? 0.002 : 0)), u: 0.0145, s: 0.0145, w: [K[0]] }, { c: Th[1], u: 0.011, s: 0.0115, w: [K[0], K[1], 0.4] }], 2.3, 12));
  return out;
}

/* ---------------------------------------------------------------
   The kit: [bone, zone, shape], or [bone, null, shape, body band] for cloth
   --------------------------------------------------------------- */
function pieces() {
  const P = [];
  const add = (bone, zone, shape) => P.push([bone, Z[zone], shape]);
  // spare cloth over the body's own limbs, in the body's atlas column: what makes a leg trousers and not a tube
  const cloth = (bone, band, shape) => P.push([bone, null, shape, band]);
  const SLEEVE = 0, TROUSERS = 3;

  // --- the head: a balaclava, with only the eyes left out of it
  add("Head", "trim", loft("y", [[1.535, 0, 0.022, 0.066, 0.08], [1.555, 0, 0.014, 0.08, 0.108], [1.58, 0, 0.012, 0.09, 0.122], [1.62, 0, 0.014, 0.102, 0.131], [1.652, 0, 0.016, 0.113, 0.137], [1.67, 0, 0.018, 0.115, 0.136]], 2.2, 20));
  add("Head", "trim", loft("y", [[1.56, 0, -0.085, 0.036, 0.024], [1.572, 0, -0.092, 0.046, 0.03], [1.592, 0, -0.094, 0.042, 0.028], [1.606, 0, -0.088, 0.03, 0.02]], 2.4, 10));   // the chin
  add("Head", "trim", loft("y", [[1.618, 0, -0.108, 0.02, 0.014], [1.632, 0, -0.116, 0.019, 0.02], [1.665, 0, -0.106, 0.012, 0.018]], 2.2, 8));   // the nose
  add("Head", "trim", loft("y", [[1.65, 0, 0.066, 0.112, 0.094], [1.76, 0, 0.066, 0.122, 0.096]], 2.4, 16));
  // a high-cut helmet: level over the brow, up over the ears, down over the back of the skull
  add("Head", "armour", loft("y", [[1.724, 0, 0.02, 0.125, 0.145], [1.731, 0, 0.02, 0.131, 0.152], [1.775, 0, 0.021, 0.132, 0.152], [1.81, 0, 0.023, 0.125, 0.144], [1.838, 0, 0.026, 0.108, 0.126], [1.858, 0, 0.028, 0.08, 0.096], [1.868, 0, 0.03, 0.042, 0.052]], 2.35, 24));
  add("Head", "armour", loft("y", [[1.652, 0, 0.1, 0.098, 0.066], [1.66, 0, 0.098, 0.106, 0.074], [1.7, 0, 0.092, 0.117, 0.082], [1.74, 0, 0.088, 0.122, 0.085]], 2.8, 18));
  add("Head", "armour", loft("z", [[-0.14, 0, 1.73, 0.05, 0.004], [-0.132, 0, 1.733, 0.074, 0.007], [-0.1, 0, 1.737, 0.098, 0.009], [-0.08, 0, 1.737, 0.1, 0.005]], 3, 12));
  add("Head", "rubber", bar("y", 1.77, 1.812, 0, -0.129, 0.019, 0.009, 6));
  add("Head", "metal", bar("y", 1.78, 1.8, 0, -0.139, 0.009, 0.004, 6));
  add("Head", "webbing", loft("y", [[1.695, 0, 0.176, 0.032, 0.012], [1.702, 0, 0.178, 0.038, 0.016], [1.752, 0, 0.178, 0.038, 0.016], [1.76, 0, 0.172, 0.032, 0.012]], 5, 12));
  add("Head", "light", bar("x", -0.012, 0.012, 1.772, 0.172, 0.007, 0.005, 4, 0.002, 6));
  // goggles: the frame stands off the face, a narrow strap goes round
  add("Head", "rubber", loft("y", [[1.664, 0, -0.052, 0.098, 0.066], [1.669, 0, -0.054, 0.107, 0.074], [1.718, 0, -0.054, 0.108, 0.074], [1.723, 0, -0.052, 0.1, 0.066]], 2.6, 22));
  add("Head", "webbing", bar("y", 1.684, 1.706, 0, 0.014, 0.1225, 0.139, 2.3, 0.002, 20));
  for (const s of [-1, 1]) {
    add("Head", "rubber", loft("z", [[-0.055, s * 0.127, 1.752, 0.006, 0.007], [-0.045, s * 0.133, 1.752, 0.007, 0.01], [0.075, s * 0.133, 1.752, 0.007, 0.01], [0.085, s * 0.126, 1.752, 0.006, 0.007]], 5, 10));
    // the headset: a cup over the ear and the arm it hangs from
    add("Head", "rubber", loft("x", [[s * 0.108, 1.676, 0.032, 0.036, 0.029], [s * 0.128, 1.676, 0.032, 0.037, 0.03], [s * 0.139, 1.676, 0.032, 0.032, 0.025], [s * 0.143, 1.676, 0.032, 0.022, 0.016]], 3, 14));
    add("Head", "metal", bar("y", 1.7, 1.75, s * 0.136, 0.034, 0.004, 0.008, 4, 0.002, 8));
    // the strap: from the helmet, in front of the ear, to under the chin
    add("Head", "webbing", loft("y", [[1.735, s * 0.124, 0.0, 0.004, 0.009], [1.66, s * 0.115, -0.018, 0.004, 0.009], [1.61, s * 0.099, -0.045, 0.005, 0.01], [1.572, s * 0.066, -0.082, 0.008, 0.012], [1.556, s * 0.03, -0.1, 0.014, 0.012]], 3, 8));
  }
  add("Head", "rubber", loft("z", [[0.01, -0.136, 1.652, 0.005, 0.005], [-0.06, -0.112, 1.622, 0.004, 0.004], [-0.105, -0.07, 1.61, 0.004, 0.004]], 2, 6));
  add("Head", "rubber", bar("x", -0.076, -0.044, 1.609, -0.122, 0.007, 0.007, 2, 0.002, 8));

  // --- the neck: the balaclava gathered into the collar
  add("Neck", "trim", loft("y", [[1.455, 0, 0.034, 0.112, 0.108], [1.478, 0, 0.032, 0.103, 0.104], [1.497, 0, 0.03, 0.078, 0.084], [1.52, 0, 0.028, 0.077, 0.084], [1.56, 0, 0.022, 0.07, 0.082]], 2.3, 18));

  // --- the torso: a plate carrier. Two flat plates in their bags, a cummerbund, and what is strapped on
  const slab = (y0, y1, z, w, d, top) => loft("y", [[y0, 0, z, w - 0.007, d - 0.006], [y0 + 0.006, 0, z, w, d], [y1 - 0.085, 0, z, w, d], [y1 - 0.008, 0, z + top, w * 0.66, d * 0.95], [y1, 0, z + top, w * 0.63, d - 0.006]], 8, 12);
  add("Spine2", "webbing", slab(1.15, 1.442, -0.094, 0.138, 0.021, 0.016));
  add("Spine2", "armour", slab(1.172, 1.426, -0.107, 0.122, 0.016, 0.016));
  add("Spine2", "webbing", slab(1.15, 1.448, 0.163, 0.138, 0.02, -0.014));
  add("Spine2", "armour", slab(1.172, 1.432, 0.172, 0.122, 0.016, -0.014));
  add("Spine1", "webbing", loft("y", [[1.095, 0, 0.034, 0.186, 0.13], [1.102, 0, 0.034, 0.197, 0.141], [1.24, 0, 0.036, 0.203, 0.142], [1.247, 0, 0.036, 0.192, 0.132]], 3, 20));
  for (const y of [1.122, 1.162, 1.202]) add("Spine1", "rubber", bar("y", y, y + 0.017, 0, 0.035, 0.204, 0.144, 3, 0.002, 20));
  // three magazines across the belly, each under its flap
  for (const x of [-0.08, 0, 0.08]) {
    add("Spine1", "webbing", bar("y", 1.066, 1.2, x, -0.13, 0.034, 0.018, 7, 0.005));
    add("Spine1", "armourDark", loft("y", [[1.166, x, -0.133, 0.034, 0.018], [1.17, x, -0.133, 0.036, 0.02], [1.206, x, -0.131, 0.036, 0.02], [1.212, x, -0.128, 0.032, 0.015]], 7, 12));
    add("Spine1", "rubber", bar("y", 1.148, 1.172, x, -0.151, 0.008, 0.003, 4, 0.001, 8));
  }
  add("Spine2", "webbing", bar("y", 1.29, 1.355, 0.02, -0.124, 0.062, 0.011, 7, 0.004));
  add("Spine2", "rubber", bar("y", 1.334, 1.34, 0.02, -0.134, 0.058, 0.003, 4, 0.001, 8));
  add("Spine2", "webbing", bar("y", 1.225, 1.33, -0.158, -0.075, 0.024, 0.026, 6, 0.005));      // the radio, and its aerial behind
  add("Spine2", "rubber", bar("y", 1.32, 1.35, -0.158, -0.075, 0.018, 0.02, 6, 0.004));
  add("Spine2", "rubber", bar("y", 1.4, 1.575, -0.118, 0.172, 0.0035, 0.0035, 2, 0.001, 6));
  add("Spine2", "webbing", loft("y", [[1.165, 0, 0.19, 0.074, 0.018], [1.175, 0, 0.192, 0.084, 0.024], [1.35, 0, 0.192, 0.084, 0.024], [1.385, 0, 0.186, 0.066, 0.016]], 6, 12));
  for (const y of [1.215, 1.31]) add("Spine2", "rubber", bar("y", y, y + 0.016, 0, 0.192, 0.0855, 0.0255, 6, 0.002, 12));
  for (const s of [-1, 1]) {
    add("Spine2", "webbing", loft("z", [[-0.112, s * 0.082, 1.4, 0.024, 0.01], [-0.06, s * 0.092, 1.458, 0.026, 0.01], [0.02, s * 0.1, 1.486, 0.028, 0.011], [0.1, s * 0.098, 1.474, 0.028, 0.011], [0.165, s * 0.088, 1.415, 0.024, 0.01]], 6, 10));
    add("Spine2", "metal", bar("y", 1.405, 1.425, s * 0.083, -0.119, 0.017, 0.004, 5, 0.002, 8));
  }

  // --- the hips
  add("Hips", "rubber", loft("y", [[0.952, 0, 0.032, 0.176, 0.126], [0.957, 0, 0.032, 0.184, 0.134], [0.994, 0, 0.032, 0.184, 0.134], [0.999, 0, 0.032, 0.176, 0.126]], 2.8, 20));
  add("Hips", "metal", bar("y", 0.958, 0.993, 0, -0.104, 0.024, 0.005, 6));
  add("Hips", "webbing", bar("y", 0.915, 1.0, -0.112, -0.092, 0.03, 0.02, 6, 0.005));
  add("Hips", "webbing", bar("y", 0.925, 1.0, 0.112, -0.092, 0.024, 0.018, 6, 0.005));
  add("Hips", "webbing", loft("y", [[0.845, -0.105, 0.15, 0.05, 0.016], [0.86, -0.105, 0.155, 0.06, 0.026], [0.98, -0.105, 0.155, 0.056, 0.024], [0.995, -0.105, 0.15, 0.05, 0.016]], 4, 12));
  add("Hips", "webbing", bar("y", 0.925, 1.0, 0.09, 0.158, 0.05, 0.02, 6, 0.005));
  add("RightUpLeg", "rubber", loft("y", [[0.69, 0.178, 0.0, 0.01, 0.018], [0.7, 0.182, 0.0, 0.015, 0.024], [0.8, 0.186, 0.012, 0.016, 0.034], [0.83, 0.186, 0.016, 0.012, 0.03]], 5, 12));
  add("RightUpLeg", "metal", loft("y", [[0.82, 0.187, 0.022, 0.01, 0.02], [0.87, 0.187, 0.036, 0.011, 0.018], [0.9, 0.187, 0.044, 0.011, 0.018], [0.906, 0.187, 0.045, 0.009, 0.015]], 5, 10));
  add("RightUpLeg", "webbing", bar("y", 0.745, 0.77, 0.098, 0.022, 0.09, 0.098, 2.4, 0.003, 18));

  for (const [s, side] of [[-1, "Left"], [1, "Right"]]) {
    // --- an arm, laid out along x, its outside uppermost and its elbow behind
    const X = (t) => s * t;
    cloth(side + "Arm", SLEEVE, loft("x", [[X(0.215), 1.424, 0.043, 0.058, 0.064], [X(0.25), 1.42, 0.045, 0.067, 0.073], [X(0.3), 1.412, 0.048, 0.06, 0.066], [X(0.345), 1.404, 0.05, 0.062, 0.067], [X(0.4), 1.394, 0.052, 0.054, 0.06], [X(0.445), 1.386, 0.054, 0.057, 0.061], [X(0.48), 1.38, 0.055, 0.047, 0.05]], 2.3, 16));
    cloth(side + "ForeArm", SLEEVE, loft("x", [[X(0.475), 1.38, 0.055, 0.045, 0.049], [X(0.51), 1.374, 0.057, 0.054, 0.058], [X(0.56), 1.366, 0.057, 0.047, 0.051], [X(0.61), 1.361, 0.057, 0.05, 0.054], [X(0.68), 1.355, 0.057, 0.042, 0.047], [X(0.73), 1.35, 0.057, 0.044, 0.049], [X(0.752), 1.348, 0.057, 0.036, 0.042]], 2.3, 16));
    add(side + "Arm", "armour", loft("x", [[X(0.2), 1.468, 0.042, 0.012, 0.04], [X(0.208), 1.47, 0.042, 0.018, 0.05], [X(0.265), 1.473, 0.045, 0.02, 0.057], [X(0.318), 1.459, 0.047, 0.018, 0.048], [X(0.327), 1.455, 0.047, 0.012, 0.038]], 4.5, 14));
    add(side + "Arm", "webbing", bar("x", X(0.285), X(0.303), 1.414, 0.048, 0.063, 0.069, 2.4, 0.002, 16));
    add(side + "ForeArm", "webbing", bar("x", X(0.5), X(0.515), 1.374, 0.057, 0.056, 0.06, 2.4, 0.002, 14));
    add(side + "ForeArm", "rubber", loft("x", [[X(0.462), 1.38, 0.096, 0.024, 0.014], [X(0.472), 1.379, 0.1, 0.034, 0.02], [X(0.53), 1.371, 0.102, 0.034, 0.02], [X(0.542), 1.369, 0.098, 0.024, 0.014]], 3.5, 12));
    add(side + "ForeArm", "armourDark", loft("x", [[X(0.572), 1.412, 0.056, 0.008, 0.026], [X(0.58), 1.413, 0.056, 0.013, 0.034], [X(0.69), 1.4, 0.056, 0.012, 0.029], [X(0.7), 1.397, 0.056, 0.007, 0.021]], 5, 12));
    for (const t of [0.6, 0.665]) add(side + "ForeArm", "rubber", bar("x", X(t), X(t + 0.012), 1.36, 0.057, 0.051, 0.055, 2.4, 0.002, 14));
    // the glove's hard parts (the glove itself is gloveOf): a cuff, its strap and tab, a moulded guard over the knuckles
    add(side + "Hand", "trim", loft("x", [[X(0.742), 1.347, 0.057, 0.036, 0.042], [X(0.748), 1.347, 0.057, 0.039, 0.045], [X(0.778), 1.346, 0.058, 0.03, 0.037], [X(0.792), 1.346, 0.059, 0.0235, 0.034]], 2.5, 16));
    add(side + "Hand", "rubber", bar("x", X(0.768), X(0.786), 1.346, 0.0585, 0.0305, 0.038, 2.6, 0.002, 16));
    add(side + "Hand", "rubber", bar("x", X(0.7655), X(0.7885), 1.3765, 0.066, 0.003, 0.017, 6, 0.0015, 10));
    const g = 1.3565, k = 0.866;
    add(side + "Hand", "armourDark", loft("z", [[0.021, X(k), g - 0.004, 0.006, 0.003], [0.024, X(k), g - 0.002, 0.0105, 0.0065], [0.0325, X(k), g, 0.0125, 0.009], [0.0435, X(k), g - 0.001, 0.0105, 0.0065], [0.057, X(k + 0.002), g + 0.001, 0.013, 0.0095], [0.0695, X(k), g, 0.0105, 0.0065], [0.0815, X(k), g, 0.0125, 0.009], [0.093, X(k - 0.001), g - 0.002, 0.0105, 0.006], [0.105, X(k - 0.003), g - 0.003, 0.0115, 0.0075], [0.114, X(k - 0.004), g - 0.005, 0.0095, 0.005], [0.117, X(k - 0.004), g - 0.007, 0.005, 0.0025]], 3.2, 12));

    // --- a leg
    const thigh = s * 0.1, shin = s * 0.111, foot = s * 0.118;
    cloth(side + "UpLeg", TROUSERS, loft("y", [[0.79, thigh, 0.022, 0.078, 0.09], [0.74, thigh, 0.022, 0.087, 0.098], [0.68, s * 0.102, 0.018, 0.078, 0.088], [0.61, s * 0.106, 0.015, 0.081, 0.09], [0.545, s * 0.108, 0.01, 0.073, 0.081], [0.5, shin, 0.008, 0.074, 0.08], [0.46, shin, 0.01, 0.062, 0.068]], 2.4, 18));
    cloth(side + "UpLeg", TROUSERS, bar("y", 0.6, 0.72, s * 0.182, 0.028, 0.013, 0.046, 6, 0.005));
    cloth(side + "UpLeg", TROUSERS, bar("y", 0.695, 0.724, s * 0.184, 0.028, 0.015, 0.049, 6, 0.003));
    cloth(side + "Leg", TROUSERS, loft("y", [[0.52, shin, 0.01, 0.06, 0.066], [0.47, shin, 0.01, 0.073, 0.08], [0.41, shin, 0.016, 0.066, 0.074], [0.34, shin, 0.02, 0.071, 0.081], [0.28, shin, 0.022, 0.064, 0.074], [0.232, shin, 0.024, 0.071, 0.08], [0.21, shin, 0.026, 0.056, 0.064]], 2.3, 18));
    add(side + "Leg", "rubber", loft("y", [[0.425, shin, -0.055, 0.04, 0.02], [0.437, shin, -0.062, 0.053, 0.028], [0.535, shin, -0.064, 0.054, 0.028], [0.552, shin, -0.054, 0.042, 0.02]], 3.2, 14));
    add(side + "Leg", "armour", loft("y", [[0.448, shin, -0.083, 0.03, 0.01], [0.456, shin, -0.086, 0.04, 0.015], [0.52, shin, -0.088, 0.041, 0.015], [0.531, shin, -0.083, 0.031, 0.01]], 4, 12));
    for (const y of [0.445, 0.518]) add(side + "Leg", "webbing", bar("y", y, y + 0.016, shin, 0.008, 0.076, 0.084, 2.4, 0.002, 16));
    // the boot. Its shaft goes with the shin: the rig keeps feet flat on the ground, so a shaft on the foot
    // would stand straight up out of a leaning leg. The two meet in the round of the ankle
    add(side + "Leg", "rubber", loft("y", [[0.075, foot, 0.044, 0.038, 0.046], [0.09, foot, 0.043, 0.046, 0.055], [0.14, foot, 0.036, 0.049, 0.06], [0.2, shin, 0.028, 0.054, 0.064], [0.236, shin, 0.026, 0.056, 0.066]], 2.5, 16));
    for (const [y, z] of [[0.125, -0.027], [0.15, -0.03], [0.175, -0.034], [0.2, -0.037]]) add(side + "Leg", "webbing", bar("x", foot - 0.022, foot + 0.022, y, z, 0.0035, 0.004, 2, 0.001, 6));
    add(side + "Foot", "rubber", loft("z", [[0.106, foot, 0.052, 0.028, 0.03], [0.097, foot, 0.058, 0.04, 0.042], [0.05, foot, 0.068, 0.045, 0.056], [0.005, foot, 0.068, 0.045, 0.056], [-0.045, foot, 0.055, 0.044, 0.044], [-0.095, foot, 0.044, 0.048, 0.033], [-0.145, foot, 0.039, 0.047, 0.028], [-0.176, foot, 0.036, 0.037, 0.023], [-0.192, foot, 0.031, 0.021, 0.014]], 2.5, 16));
    for (const [y, z] of [[0.108, -0.024], [0.097, -0.05], [0.083, -0.076]]) add(side + "Foot", "webbing", bar("x", foot - 0.022, foot + 0.022, y, z, 0.0035, 0.004, 2, 0.001, 6));
    // the welt all round, then a heel and a tread with the arch cut out between them
    add(side + "Foot", "sole", loft("z", [[0.112, foot, 0.022, 0.032, 0.006], [0.1, foot, 0.022, 0.045, 0.007], [0.0, foot, 0.022, 0.045, 0.007], [-0.1, foot, 0.022, 0.053, 0.007], [-0.16, foot, 0.022, 0.049, 0.007], [-0.2, foot, 0.023, 0.026, 0.006]], 3, 14));
    add(side + "Foot", "sole", loft("z", [[0.112, foot, 0.01, 0.032, 0.01], [0.1, foot, 0.01, 0.043, 0.01], [0.035, foot, 0.01, 0.043, 0.01]], 3.5, 12));
    add(side + "Foot", "sole", loft("z", [[-0.02, foot, 0.012, 0.044, 0.007], [-0.045, foot, 0.01, 0.049, 0.01], [-0.12, foot, 0.01, 0.052, 0.01], [-0.17, foot, 0.012, 0.043, 0.01], [-0.196, foot, 0.016, 0.024, 0.008]], 3, 12));
  }
  return P;
}

/** The lens across the eyes, in the body's frame, for figures.js to hang on the head in a glowing material. */
export function visorGeometry() {
  // the goggle frame's own curve, a few millimetres further out, so the two never cross
  const seg = 20, half = 1.12, rows = [[1.673, 0.102, 0.07], [1.678, 0.109, 0.078], [1.709, 0.11, 0.078], [1.714, 0.103, 0.07]];
  const pw = (c) => Math.sign(c) * Math.pow(Math.abs(c), 2 / 2.6);
  const pos = [], idx = [];
  for (const [y, rx, rz] of rows) for (let i = 0; i <= seg; i++) { const a = (i / seg * 2 - 1) * half; pos.push(pw(Math.sin(a)) * rx, y, -0.054 - pw(Math.cos(a)) * rz); }
  // four rows round the front: a flat face with its two edges turned in
  for (let k = 0; k < 3; k++) for (let i = 0; i < seg; i++) { const a = k * (seg + 1) + i, b = a + seg + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* ---------------------------------------------------------------
   Dressing
   --------------------------------------------------------------- */
/** Replace the Body mesh's geometry with the body and its gear in one. Call once, in the bind pose, before any copy is made. */
export function dress(root) {
  let mesh = null;
  root.traverse((o) => { if (o.isSkinnedMesh && !mesh) mesh = o; });
  root.updateMatrixWorld(true);
  const src = mesh.geometry, A = src.attributes, sk = mesh.skeleton;
  const pos = [], uv = [], si = [], sw = [], rest = [], wear = [];
  const n = src.index ? src.index.count : A.position.count;
  const toRoot = root.matrixWorld.clone().invert().multiply(mesh.matrixWorld), v = new THREE.Vector3();
  const vert = (i) => (src.index ? src.index.getX(i) : i);
  for (let t = 0; t < n; t += 3) {
    const band = Math.floor(A.uv.getY(vert(t)) * 8);
    if (HIDDEN.has(band)) continue;
    // skin is only the eyes' slot: the neck and jaw are inside the balaclava, the ankles inside the boots
    if (band === 7 && [0, 1, 2].every((k) => mesh.getVertexPosition(vert(t + k), v).applyMatrix4(toRoot).y < 1.668)) continue;
    for (let k = 0; k < 3; k++) {
      const i = vert(t + k);
      pos.push(A.position.getX(i), A.position.getY(i), A.position.getZ(i));
      uv.push(0.25, A.uv.getY(i));
      si.push(A.skinIndex.getX(i), A.skinIndex.getY(i), A.skinIndex.getZ(i), A.skinIndex.getW(i));
      sw.push(A.skinWeight.getX(i), A.skinWeight.getY(i), A.skinWeight.getZ(i), A.skinWeight.getW(i));
      mesh.getVertexPosition(i, v).applyMatrix4(toRoot);
      rest.push(v.x, v.y, v.z); wear.push(0);
    }
  }
  // the file's vertices are in the skin's own units; each bone's bind matrix, undone, takes metres there
  const rootInv = root.matrixWorld.clone().invert(), back = {};
  const toSkin = (name) => {
    if (back[name]) return back[name];
    const i = sk.bones.findIndex((b) => b.name === name);
    const m = new THREE.Matrix4().multiplyMatrices(rootInv, sk.bones[i].matrixWorld).multiply(sk.boneInverses[i]).multiply(mesh.bindMatrix).invert();
    return (back[name] = { i, m });
  };
  for (const [bone, zone, shape, band] of pieces()) {
    const B = toSkin(bone);
    for (const p of skin(shape, HARD.has(zone))) {
      v.fromArray(p).applyMatrix4(B.m);
      pos.push(v.x, v.y, v.z); uv.push(zone === null ? 0.25 : 0.75, ((zone === null ? band : zone) + 0.5) / 8); si.push(B.i, 0, 0, 0); sw.push(1, 0, 0, 0);
      rest.push(p[0], p[1], p[2]); wear.push(HARD.has(zone) ? p[3] : 0);
    }
  }
  const J = {}, index = {};
  sk.bones.forEach((b, i) => { index[b.name] = i; if (/Hand/.test(b.name)) J[b.name] = v.setFromMatrixPosition(b.matrixWorld).applyMatrix4(rootInv).toArray(); });
  for (const side of ["Left", "Right"]) for (const [u, pts] of gloveOf(side, J)) for (const p of pts) {
    const [a, b, w] = p[4];
    v.fromArray(p).applyMatrix4(toSkin(a).m);
    pos.push(v.x, v.y, v.z); uv.push(u, 1.5 / 8); si.push(index[a], b ? index[b] : 0, 0, 0); sw.push(b ? 1 - w : 1, b ? w : 0, 0, 0);
    rest.push(p[0], p[1], p[2]); wear.push(p[3]);
  }
  let g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  // toCreasedNormals treats corners less than a hundredth of a unit apart as one, which at this size is a
  // whole bevel: grow the body for it, and shrink it back
  g.computeBoundingBox();
  const k = 200 / g.boundingBox.getSize(v).length();
  g.scale(k, k, k);
  g = toCreasedNormals(g, 0.75);
  g.scale(1 / k, 1 / k, 1 / k);
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(sw, 4));
  // for the shader (models.js): where each point was before the body moved, so grime and weave stay put on
  // it, and how worn it is
  g.setAttribute("rest", new THREE.Float32BufferAttribute(rest, 3));
  g.setAttribute("wear", new THREE.Float32BufferAttribute(wear, 1));
  g = mergeVertices(g, 1e-5);
  g.name = src.name;
  src.dispose();
  mesh.geometry = g;
  return mesh;
}
