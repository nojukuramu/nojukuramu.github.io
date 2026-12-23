/* pose.js — how a body holds itself: every movement as angles worked out on the spot.
 *
 * There are no animation files. On the ground the feet come first: each has a place it is planted, moves back under the
 * body exactly as fast as the body goes forward, and lifts to the next, and the knee and hip are solved from that — so
 * feet do not skate and a knee cannot bend the wrong way. A cut is three poses, eased the way a body spends itself: slow
 * to gather, a held breath, gone, a little too far, back. Every bone chases its target instead of snapping, so any
 * movement runs into any other without a table of transitions.
 *
 * Positive x swings a hanging limb forward and leans a spine back. Right arm out is +z, left arm out is -z. What a hand
 * holds points forward from it, so the sum of the x's down an arm is how far the point is raised. */
import * as THREE from "three";
import { B } from "./people.js";
import { clamp, damp, lerp, smooth, TAU } from "./util.js";

const N = 22, T = new Float64Array(N * 3), HP = [0, 0, 0], FT = { L: [0, 0, 0, 0], R: [0, 0, 0, 0] };       // foot: ahead, out, up, toe
const set = (b, x, y, z) => { T[b * 3] = x; T[b * 3 + 1] = y || 0; T[b * 3 + 2] = z || 0; }, add = (b, x, y, z) => { T[b * 3] += x; T[b * 3 + 1] += y || 0; T[b * 3 + 2] += z || 0; };
const feet = (l, r) => { for (let i = 0; i < 4; i++) { FT.L[i] = l[i] || 0; FT.R[i] = r[i] || 0; } }, footMix = (l, r, k) => { for (let i = 0; i < 4; i++) { FT.L[i] = lerp(FT.L[i], l[i] || 0, k); FT.R[i] = lerp(FT.R[i], r[i] || 0, k); } };
const mixTo = (P, k) => { for (const b in P) { if (B[b] == null) continue; const i = B[b] * 3, v = P[b]; for (let c = 0; c < 3; c++) T[i + c] = lerp(T[i + c], v[c] || 0, k); } };

/* ---------------------------------------------------------------
   Swings: [gather, contact, follow-through]. sway: the hips' travel, back then in. step: where the feet go.
   --------------------------------------------------------------- */
const S1 = { feet: [[0.1, 0.02], [-0.24, 0.04]] }, S2 = { feet: [[-0.2, 0.04], [0.3, 0.03]] }, S3 = { feet: [[-0.26, 0.05], [0.32, 0.03]] };
const M1 = { feet: [[-0.1, 0.04], [0.16, 0.03]] }, M2 = { feet: [[0.32, 0.03], [-0.22, 0.05]] }, M3 = { feet: [[0.34, 0.03], [-0.26, 0.05]] };
export const SWINGS = {
  slashR: [{ armR: [0.75, 0, 1.95], foreR: [1.25], handR: [-0.7], chest: [0.08, -0.8, 0], spine: [0.05, -0.35], armL: [0.7, 0, -0.35], foreL: [0.9], head: [0, 0.8], ...S1 }, { armR: [1.45, 0, 0.35], foreR: [0.2], handR: [-1.35], chest: [-0.12, 0.35, 0], spine: [-0.1, 0.15], armL: [-0.4, 0, -0.6], foreL: [0.6], head: [0.1, -0.3], ...S2 }, { armR: [1.05, 0, -1.0], foreR: [0.5], handR: [-1.25], chest: [-0.16, 0.9, 0], spine: [-0.12, 0.38], armL: [-0.8, 0, -0.5], foreL: [0.5], head: [0.12, -0.8], ...S3 }],
  slashL: [{ armR: [1.2, 0, -1.05], foreR: [1.35], handR: [-0.9], chest: [0.05, 0.85, 0], spine: [0.03, 0.35], armL: [0.2, 0, -0.6], foreL: [0.9], head: [0, -0.8], ...M1 }, { armR: [1.45, 0, 0.2], foreR: [0.2], handR: [-1.4], chest: [-0.1, -0.2, 0], spine: [-0.08, -0.1], armL: [0.3, 0, -0.7], foreL: [0.8], head: [0.1, 0.2], ...M2 }, { armR: [0.85, 0, 1.5], foreR: [0.25], handR: [-1.15], chest: [-0.08, -0.8, 0], spine: [-0.05, -0.35], armL: [0.6, 0, -0.5], foreL: [1.0], head: [0.1, 0.75], ...M3 }],
  over: [{ armR: [3.0, 0, 0.25], foreR: [1.0], handR: [-0.3], armL: [2.9, 0, -0.3], foreL: [1.0], chest: [0.32, -0.1, 0], spine: [0.22], head: [-0.25], ...S1 }, { armR: [1.6, 0, 0.0], foreR: [0.15], handR: [-1.35], armL: [1.55, 0, 0.2], foreL: [0.3], chest: [-0.28, 0.1, 0], spine: [-0.25], head: [0.35], ...S2 }, { armR: [0.55, 0, -0.1], foreR: [0.2], handR: [-0.35], armL: [0.6, 0, 0.2], foreL: [0.4], chest: [-0.5, 0.1, 0], spine: [-0.42], head: [0.6], ...S3 }],
  thrust: [{ armR: [0.15, 0, 0.5], foreR: [2.05], handR: [-1.85], chest: [0.05, -0.85, 0], spine: [0.05, -0.35], armL: [1.15, 0, -0.1], foreL: [0.4], head: [0, 0.95], ...S1 }, { armR: [1.55, 0, 0.0], foreR: [0.05], handR: [-1.5], chest: [-0.16, 0.65, 0], spine: [-0.18, 0.28], armL: [-0.6, 0, -0.55], foreL: [0.6], head: [0.25, -0.75], ...S3 }, { armR: [1.45, 0, 0.04], foreR: [0.14], handR: [-1.5], chest: [-0.12, 0.5, 0], spine: [-0.14, 0.2], armL: [-0.4, 0, -0.5], foreL: [0.7], head: [0.2, -0.55], ...S3 }],
  spin: [{ armR: [1.2, 0, 1.6], foreR: [0.4], handR: [-1.2], armL: [1.0, 0, -1.4], foreL: [0.4], chest: [0, -0.9, 0] }, { armR: [1.4, 0, 0.6], foreR: [0.1], handR: [-1.4], armL: [1.2, 0, -1.0], foreL: [0.3], chest: [-0.05, 0.3, 0] }, { armR: [1.2, 0, -0.6], foreR: [0.3], handR: [-1.3], armL: [0.2, 0, -1.2], foreL: [0.4], chest: [0, 0.9, 0] }],
  cast: [{ armR: [0.8, 0, 0.5], foreR: [2.1], handR: [0.3], chest: [0.1, -0.45, 0], armL: [1.2, 0, -0.2], foreL: [0.7], ...S1 }, { armR: [1.65, 0, 0.0], foreR: [0.05], handR: [0.9], chest: [-0.16, 0.45, 0], spine: [-0.08], armL: [0.1, 0, -0.5], foreL: [0.9], ...S2 }, { armR: [1.5, 0, 0.1], foreR: [0.25], handR: [0.6], chest: [-0.08, 0.25, 0], armL: [0.1, 0, -0.4], foreL: [0.8], ...S2 }],
  inward: [{ armR: [1.3, 0, 0.7], foreR: [0.9], armL: [1.3, 0, -0.7], foreL: [0.9], chest: [0.1], head: [0.1] }, { armR: [0.95, 0, -0.55], foreR: [1.75], armL: [0.95, 0, 0.55], foreL: [1.75], chest: [-0.16], head: [-0.3] }, { armR: [0.4, 0, 0.6], foreR: [0.9], armL: [0.4, 0, -0.6], foreL: [0.9], chest: [0.2], head: [0.25] }],
  claw: [{ armR: [2.2, 0, 0.9], foreR: [0.9], chest: [0.12, -0.6, 0], armL: [0.9, 0, -0.5], foreL: [0.9], ...S1 }, { armR: [1.3, 0, -0.1], foreR: [0.25], chest: [-0.28, 0.4, 0], armL: [0.2, 0, -0.6], foreL: [0.7], ...S2 }, { armR: [0.4, 0, -0.5], foreR: [0.4], chest: [-0.34, 0.7, 0], armL: [0, 0, -0.6], foreL: [0.6], ...S3 }],
  slam: [{ armR: [2.9, 0, 0.5], foreR: [0.6], armL: [2.9, 0, -0.5], foreL: [0.6], chest: [0.35], spine: [0.2], ...S1 }, { armR: [1.2, 0, 0.1], foreR: [0.1], armL: [1.2, 0, -0.1], foreL: [0.1], chest: [-0.5], spine: [-0.4], ...S2 }, { armR: [0.8, 0, 0.1], foreR: [0.2], armL: [0.8, 0, -0.1], foreL: [0.2], chest: [-0.5], spine: [-0.4], ...S2 }]
};
/* The same cut is another cut with another weapon in it. Where a weapon has its own, it is here. */
const OWN = {
  greatsword: {
    slashR: [{ armR: [0.9, 0, 1.75], foreR: [1.0], handR: [-0.2], chest: [0.1, -1.05, 0], spine: [0.08, -0.5], hips: [0, -0.3], head: [0, 1.2], feet: [[0.18, 0.06], [-0.34, 0.08]] }, { armR: [1.4, 0, 0.15], foreR: [0.25], handR: [-1.4], chest: [-0.15, 0.25, 0], spine: [-0.14, 0.15], hips: [0, 0.1], head: [0.1, -0.2], feet: [[-0.24, 0.07], [0.34, 0.05]] }, { armR: [1.35, 0, -0.95], foreR: [0.8], handR: [-0.7], chest: [-0.12, 1.05, 0], spine: [-0.14, 0.5], hips: [0, 0.35], head: [0.1, -1.1], feet: [[-0.34, 0.08], [0.38, 0.05]] }],
    slashL: [{ armR: [1.5, 0, -0.95], foreR: [1.2], handR: [-0.4], chest: [0.08, 1.05, 0], spine: [0.05, 0.5], hips: [0, 0.3], head: [0, -1.2], feet: [[-0.2, 0.07], [0.2, 0.06]] }, { armR: [1.35, 0, 0.25], foreR: [0.25], handR: [-1.4], chest: [-0.14, -0.2, 0], spine: [-0.12, -0.12], head: [0.1, 0.2], feet: [[0.36, 0.05], [-0.26, 0.07]] }, { armR: [0.9, 0, 1.35], foreR: [0.4], handR: [-0.9], chest: [-0.1, -0.95, 0], spine: [-0.1, -0.45], hips: [0, -0.3], head: [0.1, 1.0], feet: [[0.38, 0.05], [-0.36, 0.08]] }],
    over: [{ armR: [2.85, 0, 0.1], foreR: [1.35], handR: [-0.1], chest: [0.42, -0.15, 0], spine: [0.3], head: [-0.4], feet: [[0.14, 0.05], [-0.34, 0.07]] }, { armR: [1.45, 0, -0.1], foreR: [0.2], handR: [-1.25], chest: [-0.35, 0.05, 0], spine: [-0.34], head: [0.45], feet: [[-0.26, 0.07], [0.4, 0.05]] }, { armR: [0.85, 0, -0.1], foreR: [0.2], handR: [-0.1], chest: [-0.6, 0.05, 0], spine: [-0.55], head: [0.85], feet: [[-0.34, 0.08], [0.44, 0.05]] }]
  },
  spear: {
    thrust: [{ armR: [-0.55, 0, 0.45], foreR: [1.75], handR: [-1.2], chest: [0.05, -1.0, 0], spine: [0.05, -0.4], head: [0, 1.15], feet: [[0.26, 0.04], [-0.34, 0.06]] }, { armR: [1.35, 0, 0.1], foreR: [0.15], handR: [-1.08], chest: [-0.2, 0.35, 0], spine: [-0.22, 0.2], head: [0.3, -0.45], feet: [[0.46, 0.03], [-0.38, 0.06]] }, { armR: [1.15, 0, 0.12], foreR: [0.4], handR: [-1.15], chest: [-0.15, 0.15, 0], spine: [-0.18, 0.1], head: [0.25, -0.2], feet: [[0.44, 0.03], [-0.36, 0.06]] }],
    slashL: [{ armR: [0.9, 0, -0.8], foreR: [1.5], handR: [-1.7], chest: [0.05, 0.95, 0], spine: [0.03, 0.4], head: [0, -1.1], ...M1 }, { armR: [1.25, 0, 0.35], foreR: [0.35], handR: [-1.5], chest: [-0.12, -0.2, 0], spine: [-0.12, -0.1], head: [0.1, 0.2], ...M2 }, { armR: [0.6, 0, 1.2], foreR: [0.6], handR: [-1.2], chest: [-0.08, -0.95, 0], spine: [-0.08, -0.4], head: [0.1, 0.95], ...M3 }]
  },
  daggers: {
    slashR: [{ armR: [1.1, 0, 1.4], foreR: [1.6], handR: [-1.2], armL: [0.7, 0, -0.2], foreL: [1.7], handL: [-1.6], chest: [0, -0.7, 0], head: [0, 0.6], ...S1 }, { armR: [1.5, 0, 0.0], foreR: [0.35], handR: [-1.5], armL: [0.3, 0, -0.4], foreL: [1.6], handL: [-1.5], chest: [-0.2, 0.45, 0], spine: [-0.15, 0.2], head: [0.2, -0.45], ...S2 }, { armR: [1.2, 0, -0.9], foreR: [0.9], handR: [-1.4], armL: [-0.2, 0, -0.7], foreL: [1.4], handL: [-1.2], chest: [-0.22, 0.9, 0], spine: [-0.18, 0.3], head: [0.2, -0.85], ...S3 }],
    slashL: [{ armL: [1.1, 0, -1.4], foreL: [1.6], handL: [-1.2], armR: [0.6, 0, 0.1], foreR: [1.7], handR: [-1.6], chest: [0, 0.75, 0], head: [0, -0.6], ...M1 }, { armL: [1.5, 0, 0.0], foreL: [0.35], handL: [-1.5], armR: [0.2, 0, 0.5], foreR: [1.6], handR: [-1.5], chest: [-0.2, -0.45, 0], spine: [-0.15, -0.2], head: [0.2, 0.45], ...M2 }, { armL: [1.2, 0, 0.9], foreL: [0.9], handL: [-1.4], armR: [-0.2, 0, 0.8], foreR: [1.4], handR: [-1.2], chest: [-0.22, -0.9, 0], spine: [-0.18, -0.3], head: [0.2, 0.85], ...M3 }],
    thrust: [{ armR: [0.2, 0, 0.6], foreR: [2.0], handR: [-1.9], armL: [0.2, 0, -0.6], foreL: [2.0], handL: [-1.9], chest: [0.15], spine: [0.1], ...S1 }, { armR: [1.5, 0, -0.1], foreR: [0.1], handR: [-1.45], armL: [1.5, 0, 0.1], foreL: [0.1], handL: [-1.45], chest: [-0.3], spine: [-0.25], head: [0.45], ...S3 }, { armR: [1.2, 0, 0.6], foreR: [0.3], handR: [-1.3], armL: [1.2, 0, -0.6], foreL: [0.3], handL: [-1.3], chest: [-0.25], spine: [-0.2], head: [0.4], ...S3 }]
  },
  staff: {
    cast: [{ armR: [0.2, 0, 0.7], foreR: [1.9], handR: [-0.6], armL: [1.4, 0, -0.1], foreL: [0.5], chest: [0.12, -0.7, 0], head: [0, 0.6], ...S1 }, { armR: [1.45, 0, 0.0], foreR: [0.15], handR: [-1.2], armL: [0.3, 0, -0.8], foreL: [0.8], chest: [-0.18, 0.5, 0], spine: [-0.12, 0.15], head: [0.2, -0.5], ...S2 }, { armR: [1.35, 0, 0.1], foreR: [0.4], handR: [-0.9], armL: [0.1, 0, -0.9], foreL: [0.6], chest: [-0.1, 0.35, 0], spine: [-0.08, 0.1], head: [0.1, -0.35], ...S2 }]
  }
};
/* Weight on the clock: gather to a third, hold it, spend it, overshoot, settle. */
const KEYS = {};
function swing(W, u, still) {
  const g = smooth(0, 0.27, u), over = u < 0.44 ? 0 : u < 0.56 ? smooth(0.44, 0.56, u) * 1.14 : 1.14 - 0.14 * smooth(0.56, 0.7, u), x = clamp((u - 0.33) / 0.11, 0, 1), hit = x * x, out = 1 - smooth(0.7, 1, u); let P = W[0], w = g;
  if (u > 0.33) { for (const b in KEYS) delete KEYS[b]; for (const b in Object.assign(KEYS, W[0], W[1], W[2])) { if (b === "feet") continue; const p = W[0][b] || W[1][b] || W[2][b], q = W[1][b] || p, r = W[2][b] || q; KEYS[b] = [0, 1, 2].map((i) => { const m = (p[i] || 0) + ((q[i] || 0) - (p[i] || 0)) * hit; return m + ((r[i] || 0) - (q[i] || 0)) * over; }); } P = KEYS; w = out; }
  mixTo(P, w); if (still && W[0].feet) { const a = W[0].feet, b = W[1].feet, c = W[2].feet, k = u < 0.33 ? w : out, s = smooth(0.24, 0.46, u), m = (i) => [0, 1].map((j) => lerp(lerp(a[i][j] || 0, b[i][j] || 0, s), c[i][j] || 0, clamp(over, 0, 1))), lift = Math.sin(Math.PI * clamp((u - 0.24) / 0.22, 0, 1)) * 0.07, lead = b[0][0] > b[1][0] ? 0 : 1, l = m(0), r = m(1); footMix([l[0], l[1], lead ? 0 : lift, 0], [r[0], r[1], lead ? lift : 0, 0], k); HP[2] += (0.07 * g * (1 - s) - 0.15 * s) * k; HP[1] -= (0.05 * g + 0.07 * s) * k; }
}

/* ---------------------------------------------------------------
   How each weapon is carried: [guard at rest, on the move]
   --------------------------------------------------------------- */
const CARRY = {
  sword: [{ armR: [0.35, 0, 0.42], foreR: [0.95], handR: [-0.85], armL: [0.3, 0, -0.35], foreL: [0.75], chest: [0, -0.3, 0], head: [0, 0.25] }, { armR: [-0.45, 0, 0.5], foreR: [0.55], handR: [-1.0] }],
  greatsword: [{ armR: [0.55, 0, 0.05], foreR: [0.95], handR: [-0.75], chest: [0, -0.35, 0], head: [0, 0.3] }, { armR: [0.35, 0, 0.35], foreR: [1.95], handR: [-0.1], chest: [0, -0.1, 0] }],
  spear: [{ armR: [-0.25, 0, 0.45], foreR: [1.35], handR: [-1.0], chest: [0, -0.55, 0], head: [0, 0.5] }, { armR: [-0.1, 0, 0.35], foreR: [1.2], handR: [-1.0], chest: [0, -0.3, 0], head: [0, 0.25] }],
  daggers: [{ armR: [0.35, 0, 0.45], foreR: [1.45], handR: [-1.35], armL: [0.6, 0, -0.35], foreL: [1.35], handL: [-1.4], chest: [-0.08, -0.25, 0], head: [0.05, 0.2] }, { armR: [-0.8, 0, 0.45], foreR: [0.5], handR: [-0.9], armL: [-0.8, 0, -0.45], foreL: [0.5], handL: [-0.9] }],
  staff: [{ armR: [0.45, 0, 0.3], foreR: [0.85], handR: [0.15] }, { armR: [0.3, 0, 0.4], foreR: [1.1], handR: [-0.6] }],
  bow: [{ armL: [0.25, 0, -0.25], foreL: [0.6], chest: [0, 0.1, 0] }, { armL: [-0.2, 0, -0.45], foreL: [0.7] }]
};
const TWO = { greatsword: 0.17, spear: -0.5 };          // where along the haft the other hand goes

/* ---------------------------------------------------------------
   Things people do when nobody is hitting them
   --------------------------------------------------------------- */
const POSES = {
  lean(t) { HP[1] = -0.03; HP[2] = 0.1; feet([0.3, 0.02], [0.02, -0.03, 0.0]); set(B.hips, 0.17); set(B.chest, -0.06 + 0.015 * Math.sin(t * 1.6)); mixTo({ armR: [0.5, 0, 0.12], foreR: [1.0, 0, -1.2], armL: [0.62, 0, -0.12], foreL: [1.05, 0, 1.2] }, 1); set(B.head, -0.1, Math.sin(t * 0.35) * 0.45); },
  armsCrossed(t) { feet([0.02, 0.05], [0.0, 0.05]); mixTo({ armR: [0.5, 0, 0.12], foreR: [1.0, 0, -1.2], armL: [0.62, 0, -0.12], foreL: [1.05, 0, 1.2] }, 1); set(B.chest, 0.04 + 0.02 * Math.sin(t * 1.5)); set(B.head, 0.04 * Math.sin(t * 0.7), Math.sin(t * 0.31) * 0.4); set(B.hips, 0, 0, 0.03 * Math.sin(t * 0.4)); },
  sweep(t) { const s = Math.sin(t * 2.6); feet([0.16, 0.05], [-0.14, 0.05]); set(B.spine, -0.2, s * 0.12); set(B.chest, -0.12, s * 0.3); mixTo({ armR: [0.85, 0, 0.1 + s * 0.35], foreR: [0.7], handR: [-0.9], armL: [0.75, 0, 0.35 + s * 0.3], foreL: [1.15] }, 1); set(B.head, -0.3, -s * 0.2); HP[1] = -0.03; },
  carry(t) { mixTo({ armR: [1.0, 0, -0.12], foreR: [0.95], armL: [1.0, 0, 0.12], foreL: [0.95] }, 1); add(B.spine, 0.1); add(B.chest, 0.02 * Math.sin(t * 1.7)); },
  sitGround(t) { HP[1] = -0.8; feet([0, 0], [0, 0]); FT.fk = true; set(B.hips, 0.1); set(B.legL, 1.75, -0.5, -0.5); set(B.legR, 1.75, 0.5, 0.5); set(B.shinL, -2.2); set(B.shinR, -2.2); set(B.armL, 0.6, 0, -0.35); set(B.armR, 0.6, 0, 0.35); set(B.foreL, 0.55); set(B.foreR, 0.55); set(B.spine, -0.18); set(B.chest, 0.03 * Math.sin(t * 1.5)); set(B.head, 0.12, Math.sin(t * 0.4) * 0.35); },
  cheer(t) { const s = Math.abs(Math.sin(t * 4.2)); HP[1] = s * 0.09 - 0.05; feet([0.02, 0.04, Math.max(0, s * 0.09 - 0.05)], [0, 0.04, Math.max(0, s * 0.09 - 0.05)]); mixTo({ armR: [2.75, 0, 0.4], foreR: [0.35 + s * 0.4], armL: [2.75, 0, -0.4], foreL: [0.35 + (1 - s) * 0.4], chest: [0.15], head: [0.15] }, 1); },
  drink(t) { const u = smooth(0.35, 0.6, Math.sin(t * 0.9)); feet([0.05, 0.03], [-0.05, 0.03]); mixTo({ armR: [lerp(0.55, 1.25, u), 0, lerp(0.1, -0.15, u)], foreR: [lerp(1.3, 2.05, u)], handR: [lerp(-0.2, 0.35, u)] }, 1); set(B.head, u * 0.3, Math.sin(t * 0.33) * 0.3 * (1 - u)); set(B.chest, u * 0.1); },
  wave(t) { mixTo({ armR: [2.6, 0, 0.55], foreR: [0.35], handR: [0, 0, Math.sin(t * 9) * 0.5] }, 1); T[B.foreR * 3 + 2] = Math.sin(t * 9) * 0.45; set(B.chest, 0.05, 0.12); set(B.head, 0.05, 0, 0.08); },
  kneel(t) { HP[1] = -0.42; feet([0.3, 0.0], [-0.26, 0.02, 0.0, -1.0]); mixTo({ armR: [0.7, 0, 0.1], foreR: [0.8], armL: [0.75, 0, -0.1], foreL: [0.7] }, 1); set(B.spine, -0.15 + 0.015 * Math.sin(t * 1.4)); set(B.head, -0.3); },
  dance(t) { const s = Math.sin(t * 4.4), c = Math.cos(t * 4.4), h = Math.sin(t * 2.2); HP[1] = -0.05 - Math.abs(c) * 0.05; HP[0] = s * 0.07; feet([h * 0.12, 0.05, Math.max(0, s) * 0.1], [-h * 0.12, 0.05, Math.max(0, -s) * 0.1]); set(B.hips, 0, h * 0.4, s * 0.12); set(B.chest, 0, -h * 0.45, -s * 0.12); mixTo({ armR: [1.6 + s * 0.6, 0, 0.7], foreR: [1.1 - s * 0.4], armL: [1.6 - s * 0.6, 0, -0.7], foreL: [1.1 + s * 0.4] }, 1); set(B.head, 0.05, h * 0.3, s * 0.1); },
  read(t) { feet([0.03, 0.02], [-0.06, 0.03]); mixTo({ armR: [0.8, 0, -0.18], foreR: [1.35], armL: [0.8, 0, 0.18], foreL: [1.35] }, 1); if (Math.sin(t * 0.5) > 0.97) add(B.foreR, 0.2, 0, 0.4); set(B.spine, -0.06); set(B.head, -0.42, Math.sin(t * 0.7) * 0.12); },
  point(t) { feet([0.12, 0.03], [-0.1, 0.03]); mixTo({ armR: [1.5 + 0.05 * Math.sin(t * 3), 0, 0.25], foreR: [0.08], handR: [0.1], armL: [0.15, 0, -0.55], foreL: [1.45], chest: [0, 0.25, 0] }, 1); set(B.head, 0.02, 0.15); }
};

/* ---------------------------------------------------------------
   Legs from feet; the second hand from the haft
   --------------------------------------------------------------- */
const LA = 0.415, LB = 0.42, ANK = 0.085;
/** Solve a leg for a foot. The knee's answer is taken on the side a knee has. */
function leg(th, sh, ft, F, side) {
  const y = 0.92 + HP[1] - ANK - F[2], f = F[0] + HP[2], o = F[1] * side - HP[0] , D = clamp(Math.hypot(y, f, o), 0.34, LA + LB - 0.004), k = Math.PI - Math.acos(clamp((LA * LA + LB * LB - D * D) / (2 * LA * LB), -1, 1)), a = Math.atan2(f, Math.max(0.05, y)) + Math.acos(clamp((LA * LA + D * D - LB * LB) / (2 * LA * D), -1, 1));
  const hip = T[B.hips * 3], roll = T[B.hips * 3 + 2]; T[th * 3] = a - hip; T[th * 3 + 1] = side * -0.06; T[th * 3 + 2] = Math.atan2(o, y) - roll; T[sh * 3] = -Math.max(0.02, k); T[sh * 3 + 1] = T[sh * 3 + 2] = 0; T[ft * 3] = clamp(-(a - k) + F[3], -1.1, 0.9); T[ft * 3 + 1] = 0; T[ft * 3 + 2] = -Math.atan2(o, y) * 0.7;
}
const V = () => new THREE.Vector3(), Qn = () => new THREE.Quaternion(), M1x = new THREE.Matrix4(), vT = V(), vS = V(), vD = V(), vE = V(), vP = V(), vU = V(), vL = V(), q5 = Qn(), q6 = Qn(), qi = Qn(), r6 = V(), r7 = V();
/** Bring the left hand to a point on what the right hand holds. */
function secondHand(F, along, w) {
  const b = F.bones; M1x.identity(); for (const i of [8, 9, 10]) { b[i].updateMatrix(); M1x.multiply(b[i].matrix); } vT.set(0, -0.07, along).applyMatrix4(M1x); vS.copy(b[5].position); vD.subVectors(vT, vS); const a = b[6].position.length(), c = b[7].position.length() + 0.05, d = clamp(vD.length(), 0.1, a + c - 0.01); vD.normalize();
  const x = (a * a + d * d - c * c) / (2 * d), h = Math.sqrt(Math.max(0, a * a - x * x)); vP.set(-0.6, -1, 0.25); vP.addScaledVector(vD, -vP.dot(vD)).normalize(); vE.copy(vS).addScaledVector(vD, x).addScaledVector(vP, h); vU.subVectors(vE, vS).normalize(); vL.copy(vS).addScaledVector(vD, d).sub(vE).normalize();
  q5.setFromUnitVectors(r6.copy(b[6].position).normalize(), vU); qi.copy(q5).invert(); q6.setFromUnitVectors(r7.copy(b[7].position).normalize(), vL.applyQuaternion(qi)); b[5].quaternion.slerp(q5, w); b[6].quaternion.slerp(q6, w);
}

/**
 * Pose figure F for this frame.
 *  st: { speed, fwd, side (its velocity along and across where it faces), ground, vy, crouch, slide, climb, mantle, swim, dive, glide, wings (pitch),
 *        ride (-1|1: which side the wall is), charge 0..1, dash, hook, hang, act {k (swing), t 0..1}, aim (pitch), aiming, bow 0..1, guard, hold, ready, talk, sit,
 *        pose ("lean" and the rest of POSES), stagger 0..1, frozen, dead (seconds), lookY, lookX, wind, turn }
 * F.footfall is set to -1 or 1 on the frame a foot comes down; whoever kicks up dust clears it. F.hitA is where the last blow came from.
 */
export function pose(F, st, dt) {
  const Z = F.anim || (F.anim = { ph: Math.random(), t: Math.random() * 9, cur: new Float64Array(N * 3), hp: [0, 0, 0], lean: 0, acc: 0, sp: 0, cape: [0.1, 0.1, 0.05], capeV: [0, 0, 0], sq: 0, sqV: 0, air: 0, vy: 0, two: 0, idle: Math.random() * 7, turn: 0 });
  if (st.frozen) return;
  Z.t += dt; const t = Z.t, sp = st.speed || 0, v = sp / (F.scale || 1), mid = sp / Math.sqrt(F.scale || 1), walk = smooth(0.12, 1.0, v), run = smooth(2.4, 5.2, mid), fast = smooth(6.2, 8.2, mid), br = Math.sin(t * 1.7), still = v < 2.4; T.fill(0); HP[0] = HP[1] = HP[2] = 0; let k = 13, kl = 16; FT.fk = false;
  Z.acc = damp(Z.acc, clamp((sp - Z.sp) / Math.max(dt, 0.004), -40, 40), 9, dt); Z.sp = sp; Z.turn = damp(Z.turn, clamp(st.turn || 0, -2, 2), 8, dt);
  // the gait: a stride's time, how long of it a foot is down, how far that carries it
  const pace = Math.max(v, Math.abs(Z.turn) > 0.25 && v < 0.4 ? 0.9 : 0), duty = lerp(0.62, 0.35, run), T0 = Math.min(v < 5.4 ? lerp(1.08, 0.66, smooth(0.8, 5.4, v)) : lerp(0.66, 0.54, smooth(5.4, 9, v)), 1.12 / Math.max(0.5, v * duty)), dir = st.fwd < -0.5 ? -1 : 1; const p0 = Z.ph; Z.ph = (Z.ph + dt / T0 * smooth(0.05, 0.5, pace) * dir + 1) % 1; const half = Math.min(0.56, v * T0 * duty / 2), ph = Z.ph, c1 = Math.cos(ph * TAU), s1 = Math.sin(ph * TAU);
  if (pace > 0.3 && st.ground !== false) { if ((p0 > 0.8 && ph < 0.2) || (p0 < 0.2 && ph > 0.8)) F.footfall = -1; else if ((p0 < 0.5) !== (ph < 0.5) && Math.abs(ph - 0.5) < 0.2) F.footfall = 1; }
  // coming down: the legs take it, and give it back
  if (st.ground && Z.air > 0.12) Z.sqV -= clamp(-Z.vy * 0.17, 0.25, 2.6); Z.air = st.ground ? 0 : Z.air + dt; Z.vy = st.vy || 0; { const h = Math.min(dt, 0.03); Z.sqV += (-Z.sq * 190 - Z.sqV * 17) * h; Z.sq = clamp(Z.sq + Z.sqV * h, -0.34, 0.06); }
  const step = (u, F_, side) => { u = ((u % 1) + 1) % 1; let f, h = 0, toe = 0; if (u < duty) { const s = u / duty; f = half * (1 - 2 * s); const off = smooth(0.62, 1, s); h = off * lerp(0.05, 0.08, run); toe = -off * lerp(0.35, 0.7, run) + (1 - smooth(0, 0.18, s)) * 0.2 * (1 - run); } else { const s = (u - duty) / (1 - duty); f = -half + 2 * half * (s * s * (3 - 2 * s)) * 1.0; h = Math.sin(Math.PI * Math.pow(s, lerp(1, 0.72, run))) * lerp(0.085, 0.3, run) * Math.max(walk, Z.turn ? 0.6 : 0) + (1 - smooth(0, 0.3, s)) * lerp(0.05, 0.08, run); toe = lerp(-lerp(0.35, 0.7, run), 0.22, smooth(0.1, 0.9, s)); } const w = Math.max(walk, smooth(0.25, 0.8, Math.abs(Z.turn))); F_[0] = f * clamp(st.fwd == null ? 1 : Math.abs(st.fwd) > 0.3 ? 1 : 0.3, 0, 1) + (side < 0 ? 0.03 : -0.05) * (1 - w); F_[1] = lerp(0.03, -0.035 * run, w) + (st.side ? f * st.side * side : 0); F_[2] = h * w; F_[3] = toe * w; };

  const P = !st.act && !st.charge && !st.dash && st.dead == null && st.ground !== false && POSES[st.pose];
  if (st.dead != null) {
    const u = smooth(0, 0.75, st.dead), knee = smooth(0, 0.28, st.dead) * (1 - u); FT.fk = true; HP[1] = -0.79 * u - 0.3 * knee; set(B.hips, 1.47 * u - 0.2 * knee, 0, 0.12 * u); set(B.spine, 0.12 - knee * 0.3); set(B.head, 0.3 - knee * 0.4, 0.5 * u); set(B.armL, 0.4, 0, -1.2 * u); set(B.armR, 0.2, 0, 1.4 * u); set(B.foreL, 0.6); set(B.foreR, 0.4); set(B.legL, 0.25 + knee * 0.7, 0, -0.15); set(B.shinL, -0.6 - knee * 1.1); set(B.legR, 0.05 + knee * 0.7, 0, 0.2); set(B.shinR, -0.2 - knee * 1.4); k = 11;
  } else if (st.sit) { FT.fk = true; HP[1] = -0.42; set(B.legL, 1.5, 0, -0.12); set(B.legR, 1.5, 0, 0.12); set(B.shinL, -1.5); set(B.shinR, -1.5); set(B.armL, 0.6, 0, -0.1); set(B.armR, 0.6, 0, 0.1); set(B.foreL, 0.7); set(B.foreR, 0.7); set(B.chest, 0.03 * br); set(B.head, 0.02 * br, Math.sin(t * 0.4) * 0.3); }
  else if (st.swim) {
    // a crawl when going, treading when not: one arm reaches as the other pulls, and the body rolls with it
    FT.fk = true; const w = t * lerp(2.6, 4.6, smooth(2, 5, sp)), a = Math.sin(w), c = Math.cos(w), go = walk, kick = Math.sin(t * lerp(4, 11, go)); set(B.hips, -lerp(0.3, 1.25 - (st.dive || 0) * 0.6, go), 0, a * 0.18 * go); set(B.chest, 0.1 * go, a * 0.3 * go); set(B.head, 0.2 + 0.75 * go, -a * 0.35 * go);
    set(B.armR, lerp(1.2 + a * 0.35, 1.7 + a * 1.45, go), 0, lerp(0.8 + c * 0.4, 0.25 + Math.max(0, c) * 0.7, go)); set(B.armL, lerp(1.2 - a * 0.35, 1.7 - a * 1.45, go), 0, -lerp(0.8 - c * 0.4, 0.25 + Math.max(0, -c) * 0.7, go)); set(B.foreR, lerp(0.7, 0.35 + Math.max(0, -a) * 0.9, go)); set(B.foreL, lerp(0.7, 0.35 + Math.max(0, a) * 0.9, go)); set(B.legL, 0.08 + kick * 0.32 + 0.35 * (1 - go), 0, -0.08 - 0.2 * (1 - go)); set(B.legR, 0.08 - kick * 0.32 + 0.35 * (1 - go), 0, 0.08 + 0.2 * (1 - go)); set(B.shinL, -0.3 - Math.max(0, kick) * 0.35 - 0.6 * (1 - go)); set(B.shinR, -0.3 - Math.max(0, -kick) * 0.35 - 0.6 * (1 - go)); set(B.footL, -0.7); set(B.footR, -0.7); HP[1] = -0.05 + 0.03 * Math.sin(w * 2); k = 11; }
  else if (st.climb || st.mantle) {
    FT.fk = true; const w = t * 8.2, a = Math.sin(w), m = st.mantle || 0, R = Math.max(0, a), l = Math.max(0, -a); set(B.hips, 0, 0, a * 0.12 * (1 - m)); set(B.spine, -0.08 - m * 0.55, a * 0.15 * (1 - m)); set(B.armR, 1.85 + R * 1.05 - m * 1.6, 0, 0.32 - R * 0.15); set(B.armL, 1.85 + l * 1.05 - m * 1.6, 0, -0.32 + l * 0.15); set(B.foreR, 1.25 - R * 1.0 + m * 0.2); set(B.foreL, 1.25 - l * 1.0 + m * 0.2); set(B.legR, 0.5 + l * 1.15 + m * 0.9, 0, 0.3); set(B.legL, 0.5 + R * 1.15, 0, -0.3); set(B.shinR, -0.7 - l * 1.05 - m * 0.4); set(B.shinL, -0.7 - R * 1.05); set(B.footL, 0.4); set(B.footR, 0.4); set(B.head, 0.45 - m * 0.3); HP[1] = 0.04 * Math.abs(a); k = 20; }
  else if (st.wings != null) { FT.fk = true; const b = clamp(Z.turn, -1.4, 1.4), fl = Math.sin(t * 6) * 0.03; set(B.hips, -1.5 + st.wings * 0.9, 0, b * 0.6); set(B.head, 0.95 - st.wings * 0.3, -b * 0.4); set(B.chest, 0.14 + fl); set(B.armR, -0.35 + fl, 0, 0.42 + Math.max(0, b) * 0.5); set(B.armL, -0.35 + fl, 0, -0.42 + Math.min(0, b) * 0.5); set(B.foreR, 0.12); set(B.foreL, 0.12); set(B.legL, -0.12 + fl * 2, 0, -0.03); set(B.legR, -0.12 - fl * 2, 0, 0.03); set(B.shinL, -0.1); set(B.shinR, -0.16); set(B.footL, -0.8); set(B.footR, -0.8); k = 9; }
  else if (st.glide) { FT.fk = true; const s = Math.sin(t * 1.3), b = clamp(Z.turn, -1, 1); set(B.hips, -0.45 - run * 0.2, 0, b * 0.35 + s * 0.04); set(B.head, 0.4 + run * 0.1); set(B.armR, 0.25, 0, 1.95 + s * 0.05); set(B.armL, 0.25, 0, -1.95 + s * 0.05); set(B.foreR, 0.35); set(B.foreL, 0.35); set(B.legL, 0.05 + s * 0.1, 0, -0.06); set(B.legR, 0.25 - s * 0.1, 0, 0.06); set(B.shinL, -0.45 + s * 0.08); set(B.shinR, -0.95 - s * 0.08); set(B.footL, -0.5); set(B.footR, -0.4); k = 7; }
  else if (st.slide) { FT.fk = true; const j = Math.sin(t * 31) * 0.012 * run; HP[1] = -0.56 + j; set(B.hips, 0.62, st.ride ? -st.ride * 0.3 : 0.1, st.ride ? -st.ride * 0.45 : 0.08); set(B.spine, -0.25); set(B.chest, -0.18, 0.28); set(B.head, -0.15, -0.3); set(B.legR, 0.95, 0, 0.05); set(B.shinR, -0.12); set(B.footR, 0.3); set(B.legL, 1.3, 0, -0.3); set(B.shinL, -1.8); set(B.armL, -0.85 + j * 4, 0, -0.75); set(B.foreL, 0.35); set(B.armR, 0.95, 0, 0.55); set(B.foreR, 0.9); k = 15; }
  else if (!st.ground) {
    FT.fk = true; const up = clamp((st.vy || 0) / 6, -1, 1), tuck = Math.max(0, up), fall = Math.max(0, -(st.vy || 0) - 9) / 14, f = Math.min(1, fall), fly = Math.sin(t * 11) * f; set(B.hips, -0.05 * run); set(B.spine, -0.14 - tuck * 0.1); set(B.legL, 0.6 + tuck * 0.55, 0, -0.06 - f * 0.15); set(B.shinL, -0.85 - tuck * 0.55); set(B.legR, 0.0 - tuck * 0.3 + f * 0.3, 0, 0.08 + f * 0.15); set(B.shinR, -0.5); set(B.footL, -0.35); set(B.footR, -0.5); set(B.armL, 0.3 - up * 0.6 + fly * 0.4, 0, -0.95 + up * 0.35 - f * 0.4); set(B.armR, 0.2 + up * 0.5 - fly * 0.4, 0, 0.95 - up * 0.35 + f * 0.4); set(B.foreL, 0.6); set(B.foreR, 0.65); set(B.head, 0.1 - f * 0.4); if (st.ride) { set(B.hips, 0, 0, st.ride * 0.42); set(st.ride > 0 ? B.armR : B.armL, 0.2, 0, st.ride * 1.6); } k = 11;
    if (st.hang) { set(B.armR, 2.95, 0, 0.1); set(B.foreR, 0.1); set(B.legL, 0.35 + s1 * 0.1); set(B.legR, -0.2); }
  } else {
    const cr = st.crouch ? 1 : 0, w = walk, back = dir < 0; step(ph, FT.L, -1); step(ph + 0.5, FT.R, 1); kl = lerp(16, 46, w);
    // up over a planted foot when walking, down onto it when running
    HP[1] = Math.cos((ph - duty / 2) * TAU * 2) * lerp(0.014, -0.034, run) * w - 0.012 - 0.05 * w - run * 0.035 - cr * 0.3 + br * 0.004 * (1 - w); HP[0] = -s1 * lerp(0.022, 0.01, run) * w;
    const lean = clamp(-Z.acc * 0.011, -0.24, 0.2) * (1 - cr * 0.5); set(B.hips, -cr * 0.15 - run * 0.07 - fast * 0.06 + lean * 0.35, -c1 * lerp(0.1, 0.2, run) * w * dir, -s1 * lerp(0.055, 0.035, run) * w); set(B.spine, -0.05 * run - fast * 0.17 - cr * 0.22 + (back ? 0.1 : 0) + lean * 0.5, c1 * 0.1 * w * dir, s1 * 0.03 * w); set(B.chest, -0.03 * w - fast * 0.07 + 0.022 * br * (1 - w), c1 * lerp(0.12, 0.3, run) * w * dir, s1 * 0.02 * w); set(B.neck, fast * 0.08); set(B.head, fast * 0.24 + cr * 0.3 + 0.05 * run - lean * 0.5, -c1 * lerp(0.03, 0.14, run) * w * dir, 0);
    const amp = lerp(0.38, 0.95, run) * w; set(B.armL, -c1 * amp * dir - 0.08 * run, 0, -0.13 - run * 0.1); set(B.armR, c1 * amp * dir - 0.08 * run, 0, 0.13 + run * 0.1); set(B.foreL, 0.18 + run * 1.2 + Math.max(0, -c1 * dir) * lerp(0.3, 0.45, run) * w); set(B.foreR, 0.18 + run * 1.2 + Math.max(0, c1 * dir) * lerp(0.3, 0.45, run) * w);
    if (w < 0.5 && !cr) {
      // standing is not stillness: the weight goes from hip to hip, and now and then a body remembers it has shoulders
      const i = 1 - w * 2, sh = Math.sin(t * 0.42 + F.scale * 9), m = (Z.idle + t * 0.11) % 7; HP[0] += sh * 0.03 * i; add(B.hips, 0, 0.08 * i, -sh * 0.06 * i); add(B.spine, 0, 0, sh * 0.05 * i); add(B.chest, 0.02 * br * i, -0.05 * i, sh * 0.02 * i); add(B.head, 0.02 * Math.sin(t * 0.8) * i, 0.14 * Math.sin(t * 0.37) * i, -sh * 0.03 * i); add(B.armL, 0.03 * br * i, 0, -0.03 * i); add(B.armR, 0.03 * br * i, 0, 0.03 * i);
      if (!st.hold && !st.talk && !P) { const q = (a) => { const x = m - a; return x > 0 && x < 1 ? Math.sin(x * Math.PI) ** 0.6 * i : 0; }, a = q(1), b = q(3), c = q(5); if (a > 0.01) mixTo({ armR: [0.35, 0, 0.55], foreR: [1.75], armL: [0.35, 0, -0.55], foreL: [1.75] }, a * 0.9); if (b > 0.01) { mixTo({ armR: [2.1, 0, 0.75], foreR: [2.25] }, b * 0.9); add(B.head, 0.1 * b, -0.25 * b); } if (c > 0.01) { add(B.chest, 0.22 * c); mixTo({ armR: [2.6, 0, 0.7], foreR: [1.2], armL: [2.6, 0, -0.7], foreL: [1.2] }, c * 0.85); add(B.head, 0.2 * c); } }
    }
    if (st.talk && !P) { const a = Math.sin(t * 1.9), b = Math.sin(t * 1.23 + 1), one = smooth(-0.2, 0.5, Math.sin(t * 0.5)); mixTo({ armR: [0.62 + a * 0.22, 0, 0.12 + b * 0.18], foreR: [1.15 + Math.sin(t * 3.1) * 0.35], handR: [0.2 * b] }, 0.85); mixTo({ armL: [0.6 - b * 0.2, 0, -0.14 + a * 0.15], foreL: [1.1 - a * 0.3] }, 0.8 * one); add(B.head, 0.06 * Math.sin(t * 2.9), 0.09 * Math.sin(t * 1.3), 0.05 * b); add(B.chest, 0.02 * a, 0.08 * b); }
    if (st.work) { const u = (t * 1.05) % 1, up = u < 0.6 ? smooth(0, 0.6, u) : 1 - smooth(0.6, 0.72, u); mixTo({ armR: [0.8 + up * 1.7, 0, 0.12], foreR: [0.5 + up * 0.9], armL: [0.9, 0, 0.05], foreL: [0.6] }, 1); add(B.spine, -0.28 + up * 0.22); footMix([0.2, 0.04], [-0.14, 0.05], 1); HP[1] -= 0.05; }
    if (P) { if (v < 0.3) P(t); else if (st.pose === "carry") POSES.carry(t); }
  }
  /* what the hands are doing over what the legs are doing */
  let two = 0; const hands = !st.swim && !st.climb && !st.mantle && st.dead == null, C = CARRY[st.hold];
  if (C && hands && !P && st.bow == null) { const w = smooth(1.2, 4.6, v), g = st.ground !== false ? 1 : 0.6; if (st.wings == null && !st.glide && !st.slide) { mixTo(C[0], (1 - w) * g * 0.95); mixTo(C[1], w * g * 0.88); if (w > 0.1) { add(B.armR, c1 * 0.16 * w); if (st.hold === "daggers") add(B.armL, -c1 * 0.16 * w); } two = (TWO[st.hold] != null ? 1 : 0) * (st.hold === "greatsword" ? 1 - w * 0.9 : 1); if (still && !st.crouch && (st.ready !== false) && w < 0.2 && st.ground !== false && !FT.fk && walk < 0.4) { footMix([0.16, 0.05], [-0.2, 0.07], 1 - walk); HP[1] -= 0.045 * (1 - walk); add(B.chest, 0, 0, 0); } } else set(B.handR, -0.5); if (st.slide || !g) two = 0; }
  if (st.guard) { mixTo({ armR: [0.95, 0, -0.35], foreR: [1.1], handR: [-0.4], armL: [1.05, 0, 0.25], foreL: [1.2], chest: [-0.05, -0.2, 0] }, 0.9); two = 0; }
  if (st.aiming && st.hold !== "bow") { mixTo({ armL: [1.5 + st.aim * 0.8, 0, -0.1], foreL: [0.15], handL: [0.6], chest: [0.1 * st.aim, -0.3, 0], armR: [0.25, 0, 0.45], foreR: [1.3] }, 0.88); if (still && !FT.fk) footMix([0.24, 0.03], [-0.2, 0.06], 0.9); two = 0; }
  if (st.bow != null) { const a = st.aim || 0, d = st.bow, j = d > 0.96 ? Math.sin(t * 24) * 0.012 : 0; mixTo({ armL: [1.55 + a + j, 0, -0.75], foreL: [0.06], handL: [0], armR: [1.5 + a, 0, 0.75 + d * 0.35], foreR: [1.5 + d * 0.75], chest: [a * 0.25 + d * 0.05, -0.85, 0], head: [a * 0.45, 0.75, 0], spine: [0.04 * d, -0.2] }, 0.95); if (still && !FT.fk) { footMix([0.26, 0.05], [-0.22, 0.09], 0.95); HP[1] -= 0.04 * d; } k = 19; }
  if (st.charge > 0) { const w = smooth(0, 0.22, st.charge), q = st.charge, j = Math.sin(t * 38) * 0.014 * q; mixTo({ armR: [-0.7 - q * 0.3, 0, 0.75], foreR: [1.15], handR: [-1.0 + j], armL: [1.35, 0, -0.05], foreL: [0.3], chest: [-0.12 + j, -0.75, 0], spine: [-0.3, -0.28], head: [0.35, 0.75] }, w); two = 0; if (st.ground) { FT.fk = false; footMix([0.42, 0.05], [-0.4, 0.08], w); HP[1] -= (0.24 + q * 0.1) * w; HP[2] += 0.06 * w; } else mixTo({ legL: [1.25, 0, -0.1], shinL: [-1.5], legR: [0.5, 0, 0.12], shinR: [-1.6] }, w); HP[0] += j * 0.5; k = 18; }
  if (st.dash) { FT.fk = true; mixTo({ hips: [-0.8, 0, 0], armR: [2.35, 0, 0.1], foreR: [0.05], handR: [-1.5], armL: [-0.85, 0, -0.5], foreL: [0.25], legL: [0.55], shinL: [-1.1], legR: [-0.5], shinR: [-0.25], footR: [-0.7], footL: [-0.4], head: [0.6], chest: [0, 0.45] }, 0.97); two = 0; k = 26; }
  if (st.act && SWINGS[st.act.k]) {
    const W = (OWN[st.hold] && OWN[st.hold][st.act.k]) || SWINGS[st.act.k], u = st.act.t, ground = still && !FT.fk; swing(W, u, ground); if (st.act.k === "spin") add(B.hips, 0, smooth(0.22, 0.62, u) * TAU, 0); else if (st.act.k !== "cast" && st.act.k !== "inward" && ground) add(B.hips, 0, 0, 0); two = TWO[st.hold] != null && st.act.k !== "cast" ? 1 : 0; k = u < 0.33 ? 20 : u < 0.6 ? 48 : 22; kl = ground ? 24 : kl;
  } else if (!C && !st.hold) two = 0;
  if (st.stagger > 0) { const a = F.hitA || 0, q = st.stagger, f = Math.cos(a), s = Math.sin(a); add(B.spine, 0.3 * q * f, 0, 0.3 * q * s); add(B.chest, 0.35 * q * f, 0.35 * q * s, 0.2 * q * s); add(B.head, -0.25 * q * f, -0.3 * q * s, 0.2 * q * s); add(B.armL, 0.3 * q * f, 0, -0.6 * q); add(B.armR, 0.3 * q * f, 0, 0.6 * q); if (still && !FT.fk) { footMix([-0.16 * f, 0.08], [0.14 * f, 0.1], q); HP[1] -= 0.07 * q; HP[2] += 0.08 * q * f; } k = 24; }
  if (st.lookY && st.dead == null) { const y = clamp(st.lookY, -1.1, 1.1); add(B.head, (st.lookX || 0) * 0.5, y * 0.6); add(B.chest, 0, y * 0.22); }
  Z.lean = damp(Z.lean, clamp(Z.turn, -1, 1) * run * 0.26, 6, dt); T[2] += Z.lean; add(B.chest, 0, 0, -Z.lean * 0.4); add(B.head, 0, 0, -Z.lean * 0.4);
  // thick arms hang off a thick body, not through it
  { const w = Math.max(0, (F.look && F.look.build) || 0) * 0.13 * (st.act || Z.two > 0.3 ? 0.35 : 1); add(B.armL, 0, 0, -w); add(B.armR, 0, 0, w); }
  if (!FT.fk) { HP[1] += Z.sq; if (Z.sq < -0.02) { add(B.spine, Z.sq * 1.1); add(B.armL, 0, 0, Z.sq * 1.6); add(B.armR, 0, 0, -Z.sq * 1.6); } leg(B.legL, B.shinL, B.footL, FT.L, -1); leg(B.legR, B.shinR, B.footR, FT.R, 1); }

  /* chase it */
  const e = 1 - Math.exp(-k * dt), el = 1 - Math.exp(-(FT.fk ? k : Math.max(kl, k)) * dt), spin = st.act && st.act.k === "spin";
  for (let i = 0; i < 17; i++) { const o = i * 3, b = F.bones[i].rotation, q = i > 10 ? el : e; for (let c = 0; c < 3; c++) Z.cur[o + c] = spin && i === 0 && c === 1 ? T[1] : Z.cur[o + c] + (T[o + c] - Z.cur[o + c]) * q; if (i === 12 || i === 15) Z.cur[o] = Math.min(-0.01, Z.cur[o]); b.set(Z.cur[o], Z.cur[o + 1], Z.cur[o + 2]); }
  if (!spin && Math.abs(Z.cur[1]) > 3.2) Z.cur[1] -= Math.sign(Z.cur[1]) * TAU;
  for (let c = 0; c < 3; c++) Z.hp[c] += (HP[c] - Z.hp[c]) * (c === 1 ? el : e); const r = F.bones[0].userData.rest; F.bones[0].position.set(r.x + Z.hp[0], r.y + Z.hp[1], r.z + Z.hp[2]);
  Z.two = damp(Z.two, two, 14, dt); if (Z.two > 0.02 && TWO[st.hold] != null) { Z.along = damp(Z.along == null ? TWO[st.hold] : Z.along, st.act ? Math.max(TWO[st.hold], -0.14) : TWO[st.hold], 16, dt); secondHand(F, Z.along, Z.two); }
  /* cloth and hair: three pendulums that want to hang, pushed by going fast and by the wind */
  const push = clamp(sp * 0.1 + Z.acc * 0.012 + (st.ground ? 0 : -(st.vy || 0) * 0.09) + (st.glide ? 0.55 : 0), -0.1, st.glide ? 1.5 : 1.25) + 0.05 + (st.wind || 0) * 0.07 * (1 + Math.sin(t * 2.1)); for (let i = 0; i < 3; i++) { const want = push * [0.85, 0.35, 0.22][i] + Math.sin(t * (4 + sp * 0.8) - i * 1.1) * (0.02 + sp * 0.006); Z.capeV[i] += ((want - Z.cape[i]) * 70 - Z.capeV[i] * 9) * Math.min(dt, 0.033); Z.cape[i] += Z.capeV[i] * Math.min(dt, 0.033); F.bones[17 + i].rotation.set(-Math.max(-0.05, Z.cape[i]) - (i === 0 ? Z.cur[3] + Z.cur[6] + Math.min(0, Z.cur[0]) * 0.7 : 0), 0, 0); }
  // the cloak opened: stiff, wide, swept back, beating a little at the tips
  { const w = Z.wing = damp(Z.wing || 0, st.wings != null ? 1 : st.glide ? 0.55 : 0, 9, dt); for (let i = 0; i < 3; i++) { const b = F.bones[17 + i], q = i === 0 ? 1 + w * 2.1 : 1 + w * 0.22; b.scale.set(q, 1, 1); if (w > 0.02 && st.wings != null) b.rotation.x += ((i ? 0.06 : -0.12) + Math.sin(t * 9 - i) * 0.03 - b.rotation.x) * w; } }
  F.bones[20].rotation.set(-Z.cape[0] * 0.55 - Z.cur[12] * 0.7, 0, -s1 * 0.07 * walk + Z.lean); F.bones[21].rotation.set(-Z.cape[1] * 0.8, 0, -s1 * 0.12 * walk);
  /* the face lives */
  F.blink -= dt; if (F.blink < 0) F.blink = 2 + Math.random() * 4; const mood = st.dead != null ? 1 : st.stagger > 0.3 ? 4 : F.blink < 0.11 ? 1 : st.talk && Math.sin(t * 11) > 0 ? 5 : st.act || st.charge > 0 || st.dash ? 3 : st.happy || st.pose === "cheer" || st.pose === "dance" ? 2 : 0; F.setMood(mood);
}
export const POSE_NAMES = Object.keys(POSES);
