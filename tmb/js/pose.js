/* pose.js — how a body holds itself: every movement as angles worked out on the spot.
 *
 * Two halves. What has to be exact is worked out here, and on the ground that is the feet, which come first: each has a place it is planted, moves back under the
 * body exactly as fast as the body goes forward, and lifts to the next, and the knee and hip are solved from that — so
 * feet do not skate and a knee cannot bend the wrong way. A cut is three poses, eased the way a body spends itself: slow
 * to gather, a held breath, gone, a little too far, back. Every bone chases its target instead of snapping, so any
 * movement runs into any other without a table of transitions.
 * Nothing is faded from one thing to the next: the new one is right from its first frame, and what the body was still doing when it was cut short dies
 * away on a spring (inertia.js), however many things cut in on each other. A small thing done over a big one (a drink on the run, a line thrown in the
 * middle of a fight) has a channel of its own, and borrows only the limbs it needs (`over`).
 * What has to be acted is acted: perform() lays the clips in moves.js over that, bone group by bone group, so the arms and
 * back of a walk are a performer's while the feet stay where they were put. Over both go the small things that never stop:
 * breath, where the eyes are, how cold it is, what hurts (`mind`), and last the legs find the ground they are really on.
 *
 * What is done to them (struck, shoved, killed) is not acted at all: flesh.js has the last hand on the bones, and is asked before the feet are placed where they had better go.
 *
 * Whose body it is (a woman's, a man's, a child's) is manner.js, which writes on the same sheet.
 *
 * Positive x swings a hanging limb forward and leans a spine back. Right arm out is +z, left arm out is -z. What a hand
 * holds points forward from it, so the sum of the x's down an arm is how far the point is raised. */
import * as THREE from "three";
import { B } from "./people.js"; import { flow } from "./cape.js"; import * as manner from "./manner.js"; import { mannerOf, HAND as REACH } from "./manner.js";
import { load as loadMoves, clip, sample } from "./moves.js"; import { Settle } from "./inertia.js"; import * as flesh from "./flesh.js"; import * as guard from "./guard.js"; import { FEET } from "./combos.js"; import { clamp, damp, lerp, smooth, TAU } from "./util.js";

const N = 22, T = new Float64Array(N * 3), HP = [0, 0, 0], FT = { L: [0, 0, 0, 0], R: [0, 0, 0, 0] };       // foot: ahead, out, up, toe
const set = (b, x, y, z) => { T[b * 3] = x; T[b * 3 + 1] = y || 0; T[b * 3 + 2] = z || 0; }, add = (b, x, y, z) => { T[b * 3] += x; T[b * 3 + 1] += y || 0; T[b * 3 + 2] += z || 0; };
const feet = (l, r) => { for (let i = 0; i < 4; i++) { FT.L[i] = l[i] || 0; FT.R[i] = r[i] || 0; } }, footMix = (l, r, k) => { for (let i = 0; i < 4; i++) { FT.L[i] = lerp(FT.L[i], l[i] || 0, k); FT.R[i] = lerp(FT.R[i], r[i] || 0, k); } };
const mixTo = (P, k) => { for (const b in P) { if (B[b] == null) continue; const i = B[b] * 3, v = P[b]; for (let c = 0; c < 3; c++) T[i + c] = lerp(T[i + c], v[c] || 0, k); } };

manner.borrowTools({ set, add, mixTo, HP, FT, footMix }); guard.borrow({ add, mixTo, HP, FT, footMix });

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
  /* the ones that come out of a movement (combos.js) */
  rush: [{ armR: [-0.35, 0, 0.5], foreR: [2.0], handR: [-1.65], chest: [-0.12, -0.95, 0], spine: [-0.24, -0.4], hips: [-0.12, -0.3], armL: [1.35, 0, -0.05], foreL: [0.25], head: [0.25, 1.25], feet: [[0.34, 0.05], [-0.42, 0.07]] }, { armR: [2.4, 0, 0.02], foreR: [0.0], handR: [-1.5], chest: [-0.32, 0.8, 0], spine: [-0.4, 0.35], hips: [-0.2, 0.3], armL: [-1.25, 0, -0.55], foreL: [0.3], head: [0.6, -1.1], feet: [[-0.46, 0.07], [0.52, 0.04]] }, { armR: [2.22, 0, 0.05], foreR: [0.08], handR: [-1.5], chest: [-0.26, 0.68, 0], spine: [-0.32, 0.28], hips: [-0.14, 0.24], armL: [-1.0, 0, -0.6], foreL: [0.5], head: [0.5, -0.95], feet: [[-0.42, 0.07], [0.48, 0.04]] }],
  reap: [{ armR: [0.35, 0, 1.75], foreR: [0.7], handR: [-0.3], chest: [-0.05, -1.15, 0], spine: [-0.1, -0.55], hips: [0.04, -0.5], armL: [1.0, 0, 0.35], foreL: [0.9], head: [0.05, 1.5], feet: [[0.26, 0.08], [-0.4, 0.1]] }, { armR: [1.42, 0, 0.2], foreR: [0.12], handR: [-1.4], chest: [-0.24, 0.35, 0], spine: [-0.26, 0.2], hips: [-0.08, 0.2], armL: [0.2, 0, -0.9], foreL: [0.5], head: [0.25, -0.4], feet: [[-0.3, 0.09], [0.44, 0.06]] }, { armR: [1.25, 0, -1.15], foreR: [0.55], handR: [-1.0], chest: [-0.22, 1.2, 0], spine: [-0.24, 0.6], hips: [-0.06, 0.6], armL: [-0.9, 0, -0.8], foreL: [0.4], head: [0.2, -1.4], feet: [[-0.42, 0.1], [0.5, 0.06]] }],
  rise: [{ armR: [-0.35, 0, 0.55], foreR: [0.35], handR: [-0.7], chest: [-0.42, -0.6, 0], spine: [-0.5, -0.25], armL: [0.8, 0, -0.5], foreL: [0.9], head: [0.75, 0.6], feet: [[0.24, 0.08], [-0.24, 0.1]] }, { armR: [1.7, 0, 0.1], foreR: [0.15], handR: [-0.9], chest: [0.04, 0.3, 0], spine: [0.02, 0.12], armL: [-0.5, 0, -0.6], foreL: [0.6], head: [0.05, -0.3], feet: [[-0.14, 0.07], [0.22, 0.05]] }, { armR: [3.0, 0, 0.1], foreR: [0.25], handR: [-0.2], chest: [0.36, 0.5, 0], spine: [0.26, 0.2], armL: [-0.8, 0, -0.75], foreL: [0.4], head: [-0.1, -0.5], feet: [[-0.1, 0.07], [0.14, 0.05]] }],
  sweep: [{ armR: [0.55, 0, 1.5], foreR: [0.4], handR: [-0.75], chest: [-0.2, -0.9, 0], spine: [-0.45, -0.3], armL: [0.9, 0, -0.5], foreL: [0.6], head: [0.5, 0.9] }, { armR: [0.95, 0, 0.7], foreR: [0.1], handR: [-1.0], chest: [-0.2, 0.2, 0], spine: [-0.45, 0.1], armL: [0.5, 0, -1.2], foreL: [0.3], head: [0.5, -0.2] }, { armR: [0.95, 0, -0.55], foreR: [0.3], handR: [-1.0], chest: [-0.2, 0.9, 0], spine: [-0.4, 0.3], armL: [0.2, 0, -1.2], foreL: [0.3], head: [0.45, -0.8] }],
  plunge: [{ armR: [3.0, 0, 0.12], foreR: [0.95], handR: [-0.1], armL: [2.9, 0, -0.12], foreL: [1.05], chest: [0.38], spine: [0.3], hips: [0.12], head: [-0.35], feet: [[0.1, 0.1], [-0.2, 0.12]] }, { armR: [1.35, 0, 0.0], foreR: [0.1], handR: [-1.55], armL: [1.3, 0, 0.15], foreL: [0.25], chest: [-0.42], spine: [-0.5], hips: [-0.15], head: [0.7], feet: [[0.34, 0.12], [-0.36, 0.14]] }, { armR: [0.7, 0, -0.05], foreR: [0.15], handR: [-0.95], armL: [0.75, 0, 0.15], foreL: [0.35], chest: [-0.5], spine: [-0.55], hips: [-0.2], head: [0.8], feet: [[0.36, 0.12], [-0.38, 0.14]] }],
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
/* f: how the feet go under it (FEET), how many metres of step there is in it, by this body's measure, and how fast it is still going. The body's travel is the game's; the foot that pushes stands where it is
   while the body leaves it, the other lands where the body will be, and then the first is brought up. */
function tread(W, u, f, k) {
  const a = W[0].feet, b = W[1].feet, c = W[2].feet, { F, m } = f, lead = b[0][0] > b[1][0] ? 0 : 1, to = F.to || 0.44, q = (u - (F.to ? F.from : 0.2)) / (to - (F.to ? F.from : 0.2)), s = clamp(q, 0, 1), left = m * (0.5 + 0.5 * Math.cos(Math.PI * s)), skid = clamp(f.v * 0.05, 0, 0.26) * (1 - smooth(0.2, 0.7, u)), big = Math.min(1, m), P = [null, null];
  { const g = smooth(0, 0.6, s), i = lead; P[i] = [lerp(a[i][0] + skid, Math.min(0.64, c[i][0] + left), g), lerp(a[i][1], c[i][1], g), Math.sin(Math.PI * clamp(s / 0.6, 0, 1)) * (0.06 + 0.06 * big), 0.25 * big * Math.sin(Math.PI * clamp(s / 0.6, 0, 1))]; }
  { const g = smooth(0.42, 1.1, q), i = 1 - lead; P[i] = [lerp(Math.max(-0.6, a[i][0] - (m - left)), c[i][0], g), lerp(a[i][1], c[i][1], g), Math.sin(Math.PI * clamp((q - 0.42) / 0.68, 0, 1)) * (0.03 + 0.05 * big), -0.4 * big * smooth(0.1, 0.5, q) * (1 - smooth(0.7, 1.1, q))]; }
  footMix(P[0], P[1], k); const deep = Math.sin(Math.PI * clamp((u - 0.12) / (F.free + 0.1), 0, 1)); HP[1] -= (0.04 + 0.09 * big) * deep * k; HP[2] -= 0.06 * big * deep * k; return lead;
}
function swing(W, u, still, f) {
  const g = smooth(0, 0.27, u), over = u < 0.44 ? 0 : u < 0.56 ? smooth(0.44, 0.56, u) * 1.14 : 1.14 - 0.14 * smooth(0.56, 0.7, u), x = clamp((u - 0.33) / 0.11, 0, 1), hit = x * x, out = 1 - smooth(0.7, 1, u); let P = W[0], w = g;
  if (u > 0.33) { for (const b in KEYS) delete KEYS[b]; for (const b in Object.assign(KEYS, W[0], W[1], W[2])) { if (b === "feet") continue; const p = W[0][b] || W[1][b] || W[2][b], q = W[1][b] || p, r = W[2][b] || q; KEYS[b] = [0, 1, 2].map((i) => { const m = (p[i] || 0) + ((q[i] || 0) - (p[i] || 0)) * hit; return m + ((r[i] || 0) - (q[i] || 0)) * over; }); } P = KEYS; w = out; }
  mixTo(P, w); if (f && W[0].feet) { const s = smooth(0.24, 0.46, u), k = (u < 0.33 ? w : out) * f.w; tread(W, u, f, (u < 0.33 ? smooth(0, 0.12, u) /* sooner than the arms: a foot has to be down before it can push */ : out) * f.w); HP[2] += (0.07 * g * (1 - s) - 0.15 * s) * k; HP[1] -= (0.05 * g + 0.07 * s) * k; } else if (still && W[0].feet) { const a = W[0].feet, b = W[1].feet, c = W[2].feet, k = u < 0.33 ? w : out, s = smooth(0.24, 0.46, u), m = (i) => [0, 1].map((j) => lerp(lerp(a[i][j] || 0, b[i][j] || 0, s), c[i][j] || 0, clamp(over, 0, 1))), lift = Math.sin(Math.PI * clamp((u - 0.24) / 0.22, 0, 1)) * 0.07, lead = b[0][0] > b[1][0] ? 0 : 1, l = m(0), r = m(1); footMix([l[0], l[1], lead ? 0 : lift, 0], [r[0], r[1], lead ? lift : 0, 0], k); HP[2] += (0.07 * g * (1 - s) - 0.15 * s) * k; HP[1] -= (0.05 * g + 0.07 * s) * k; }
}

/* ---------------------------------------------------------------
   How each weapon is carried: [guard at rest, on the move]
   --------------------------------------------------------------- */
const CARRY = {
  sword: [{ armR: [0.5, 0, 0.34], foreR: [1.0], handR: [-0.95, -0.42], armL: [-0.1, 0, -0.42], foreL: [1.15], spine: [-0.06], chest: [-0.03, 0.1, 0], head: [0.06, -0.1] }, { armR: [-0.45, 0, 0.5], foreR: [0.55], handR: [-1.0] }],
  greatsword: [{ armR: [0.55, 0, -0.2], foreR: [0.95], handR: [-0.7, 0.32], spine: [-0.07], chest: [-0.03, -0.22, 0], head: [0.07, 0.1] }, { armR: [0.35, 0, 0.35], foreR: [1.95], handR: [-0.1], chest: [0, -0.1, 0] }],
  spear: [{ armR: [-0.1, 0, 0.3], foreR: [1.3], handR: [-0.95, 0.55], spine: [-0.06], chest: [-0.03, -0.3, 0], head: [0.06, 0.25] }, { armR: [-0.1, 0, 0.35], foreR: [1.2], handR: [-1.0], chest: [0, -0.3, 0], head: [0, 0.25] }],
  daggers: [{ armR: [0.35, 0, 0.45], foreR: [1.45], handR: [-1.35], armL: [0.6, 0, -0.35], foreL: [1.35], handL: [-1.4], chest: [-0.08, -0.25, 0], head: [0.05, 0.2] }, { armR: [-0.8, 0, 0.45], foreR: [0.5], handR: [-0.9], armL: [-0.8, 0, -0.45], foreL: [0.5], handL: [-0.9] }],
  staff: [{ armR: [0.45, 0, 0.3], foreR: [0.85], handR: [0.15] }, { armR: [0.3, 0, 0.4], foreR: [1.1], handR: [-0.6] }],
  bow: [{ armL: [0.25, 0, -0.25], foreL: [0.6], chest: [0, 0.1, 0] }, { armL: [-0.2, 0, -0.45], foreL: [0.7] }]
};
/* How each weapon is stood behind: where the feet are (ahead, out), how far the knees give, which way the hips are turned (+ puts the right side first),
 * and how quickly it all shifts. The weapon is between you and whatever it is, the eyes are on it, and nothing is ever quite still: a performer's sword idle
 * used to do this, bent over sideways with its back half turned, which is a fine thing on a stage and a strange one to look at from behind for an hour. */
const STANCE = {
  sword: { L: [-0.2, 0.15], R: [0.2, 0.13], low: 0.075, turn: 0.38, pace: 1.9 }, greatsword: { L: [0.21, 0.14], R: [-0.21, 0.15], low: 0.085, turn: -0.28, pace: 1.5 },
  spear: { L: [0.24, 0.14], R: [-0.23, 0.15], low: 0.085, turn: -0.35, pace: 1.7 }, daggers: { L: [0.16, 0.15], R: [-0.16, 0.15], low: 0.12, turn: -0.2, pace: 2.7 },
  staff: { L: [0.12, 0.09], R: [-0.12, 0.1], low: 0.035, turn: -0.18, pace: 1.3 }, bow: { L: [0.15, 0.11], R: [-0.15, 0.12], low: 0.045, turn: -0.35, pace: 1.4 }
};
const TWO = { greatsword: 0.17, spear: -0.34 };          // where along the haft the other hand goes

/* ---------------------------------------------------------------
   Things people do when nobody is hitting them
   --------------------------------------------------------------- */
const POSES = {
  lean(t) { HP[1] = -0.03; HP[2] = 0.1; feet([0.3, 0.02], [0.02, -0.03, 0.0]); set(B.hips, 0.17); set(B.chest, -0.06 + 0.015 * Math.sin(t * 1.6)); mixTo({ armR: [0.5, 0, 0.12], foreR: [1.0, 0, -1.2], armL: [0.62, 0, -0.12], foreL: [1.05, 0, 1.2] }, 1); set(B.head, -0.1, Math.sin(t * 0.35) * 0.45); },
  armsCrossed(t) { feet([0.02, 0.05], [0.0, 0.05]); mixTo({ armR: [0.5, 0, 0.12], foreR: [1.0, 0, -1.2], armL: [0.62, 0, -0.12], foreL: [1.05, 0, 1.2] }, 1); set(B.chest, 0.04 + 0.02 * Math.sin(t * 1.5)); set(B.head, 0.04 * Math.sin(t * 0.7), Math.sin(t * 0.31) * 0.4); set(B.hips, 0, 0, 0.03 * Math.sin(t * 0.4)); },
  sweep(t) { const s = Math.sin(t * 2.6); feet([0.16, 0.05], [-0.14, 0.05]); set(B.spine, -0.2, s * 0.12); set(B.chest, -0.12, s * 0.3); mixTo({ armR: [0.85, 0, 0.1 + s * 0.35], foreR: [0.7], handR: [-0.9], armL: [0.75, 0, 0.35 + s * 0.3], foreL: [1.15] }, 1); set(B.head, -0.3, -s * 0.2); HP[1] = -0.03; },
  carry(t) { mixTo({ armR: [1.0, 0, -0.12], foreR: [0.95], armL: [1.0, 0, 0.12], foreL: [0.95] }, 1); add(B.spine, 0.1); add(B.chest, 0.02 * Math.sin(t * 1.7)); },
  sitGround(t) { HP[1] = -0.74; feet([0, 0], [0, 0]); FT.fk = true; set(B.hips, 0.1); set(B.legL, 2.52, 0.79, -1.21); set(B.legR, 2.66, -0.82, 1.31); set(B.shinL, -2.38); set(B.shinR, -2.14); set(B.footL, -0.3); set(B.footR, -0.3); set(B.armL, 0.6, 0, -0.35); set(B.armR, 0.6, 0, 0.35); set(B.foreL, 0.55); set(B.foreR, 0.55); set(B.spine, -0.18); set(B.chest, 0.03 * Math.sin(t * 1.5)); set(B.head, 0.12, Math.sin(t * 0.4) * 0.35); },
  cheer(t) { const s = Math.abs(Math.sin(t * 4.2)); HP[1] = s * 0.09 - 0.05; feet([0.02, 0.04, Math.max(0, s * 0.09 - 0.05)], [0, 0.04, Math.max(0, s * 0.09 - 0.05)]); mixTo({ armR: [2.75, 0, 0.4], foreR: [0.35 + s * 0.4], armL: [2.75, 0, -0.4], foreL: [0.35 + (1 - s) * 0.4], chest: [0.15], head: [0.15] }, 1); },
  drink(t) { const u = smooth(0.35, 0.6, Math.sin(t * 0.9)); feet([0.05, 0.03], [-0.05, 0.03]); mixTo({ armR: [lerp(0.55, 1.25, u), 0, lerp(0.1, -0.15, u)], foreR: [lerp(1.3, 2.05, u)], handR: [lerp(-0.2, 0.35, u)] }, 1); set(B.head, u * 0.3, Math.sin(t * 0.33) * 0.3 * (1 - u)); set(B.chest, u * 0.1); },
  wave(t) { mixTo({ armR: [2.6, 0, 0.55], foreR: [0.35], handR: [0, 0, Math.sin(t * 9) * 0.5] }, 1); T[B.foreR * 3 + 2] = Math.sin(t * 9) * 0.45; set(B.chest, 0.05, 0.12); set(B.head, 0.05, 0, 0.08); },
  kneel(t) { HP[1] = -0.42; feet([0.3, 0.0], [-0.26, 0.02, 0.0, -1.0]); mixTo({ armR: [0.7, 0, 0.1], foreR: [0.8], armL: [0.75, 0, -0.1], foreL: [0.7] }, 1); set(B.spine, -0.15 + 0.015 * Math.sin(t * 1.4)); set(B.head, -0.3); },
  dance(t) { const s = Math.sin(t * 4.4), c = Math.cos(t * 4.4), h = Math.sin(t * 2.2); HP[1] = -0.05 - Math.abs(c) * 0.05; HP[0] = s * 0.07; feet([h * 0.12, 0.05, Math.max(0, s) * 0.1], [-h * 0.12, 0.05, Math.max(0, -s) * 0.1]); set(B.hips, 0, h * 0.4, s * 0.12); set(B.chest, 0, -h * 0.45, -s * 0.12); mixTo({ armR: [1.6 + s * 0.6, 0, 0.7], foreR: [1.1 - s * 0.4], armL: [1.6 - s * 0.6, 0, -0.7], foreL: [1.1 + s * 0.4] }, 1); set(B.head, 0.05, h * 0.3, s * 0.1); },
  read(t) { feet([0.03, 0.02], [-0.06, 0.03]); mixTo({ armR: [0.8, 0, -0.18], foreR: [1.35], armL: [0.8, 0, 0.18], foreL: [1.35] }, 1); if (Math.sin(t * 0.5) > 0.97) add(B.foreR, 0.2, 0, 0.4); set(B.spine, -0.06); set(B.head, -0.42, Math.sin(t * 0.7) * 0.12); },
  ...manner.POSES,
  point(t) { feet([0.12, 0.03], [-0.1, 0.03]); mixTo({ armR: [1.5 + 0.05 * Math.sin(t * 3), 0, 0.25], foreR: [0.08], handR: [0.1], armL: [0.15, 0, -0.55], foreL: [1.45], chest: [0, 0.25, 0] }, 1); set(B.head, 0.02, 0.15); }
};

/* ---------------------------------------------------------------
   Legs from feet; the second hand from the haft
   --------------------------------------------------------------- */
const LA = 0.415, LB = 0.42, ANK = 0.085;
/** Solve a leg for a foot. The knee's answer is taken on the side a knee has. */
function leg(th, sh, ft, F, side) {
  const y = 0.92 + HP[1] - ANK - F[2], f = F[0] + HP[2], o = F[1] * side - HP[0] , D = clamp(Math.hypot(y, f, o), 0.34, LA + LB - 0.004), k = Math.PI - Math.acos(clamp((LA * LA + LB * LB - D * D) / (2 * LA * LB), -1, 1)), a = Math.atan2(f, Math.max(0.05, y)) + Math.acos(clamp((LA * LA + D * D - LB * LB) / (2 * LA * D), -1, 1));
  const hip = T[B.hips * 3], roll = T[B.hips * 3 + 2]; T[th * 3] = a - hip; T[th * 3 + 1] = side * -0.06; T[th * 3 + 2] = Math.atan2(o, y) - roll; T[sh * 3] = -Math.max(0.02, k); T[sh * 3 + 1] = T[sh * 3 + 2] = 0; T[ft * 3] = clamp(-(a - k) + F[3], -1.1, 0.9); T[ft * 3 + 1] = (side < 0 ? FT.tl : FT.tr) || 0; T[ft * 3 + 2] = -Math.atan2(o, y) * 0.7;
}
const V = () => new THREE.Vector3(), Qn = () => new THREE.Quaternion(), M1x = new THREE.Matrix4(), vT = V(), vS = V(), vD = V(), vE = V(), vP = V(), vU = V(), vL = V(), q5 = Qn(), q6 = Qn(), qi = Qn(), r6 = V(), r7 = V();
/** Bring the left hand to a point on what the right hand holds. */
function secondHand(F, along, w) {
  const b = F.bones; M1x.identity(); for (const i of [8, 9, 10]) { b[i].updateMatrix(); M1x.multiply(b[i].matrix); } vT.set(0, -0.07, along).applyMatrix4(M1x); vS.copy(b[5].position); vD.subVectors(vT, vS); const a = b[6].position.length(), c = b[7].position.length() + 0.05, d = clamp(vD.length(), 0.1, a + c - 0.01); vD.normalize();
  const x = (a * a + d * d - c * c) / (2 * d), h = Math.sqrt(Math.max(0, a * a - x * x)); vP.set(-0.6, -1, 0.25); vP.addScaledVector(vD, -vP.dot(vD)).normalize(); vE.copy(vS).addScaledVector(vD, x).addScaledVector(vP, h); vU.subVectors(vE, vS).normalize(); vL.copy(vS).addScaledVector(vD, d).sub(vE).normalize();
  q5.setFromUnitVectors(r6.copy(b[6].position).normalize(), vU); qi.copy(q5).invert(); q6.setFromUnitVectors(r7.copy(b[7].position).normalize(), vL.applyQuaternion(qi)); b[5].quaternion.slerp(q5, w); b[6].quaternion.slerp(q6, w);
}

/** Bring a hand to where manner.js wants it: by some bone (let out to fit whoever it is), or by the ground between the feet. */
const RB = [], hM = new THREE.Matrix4(), hI = new THREE.Matrix4();
function reachFor(F) {
  if (!REACH.length) return; const b = F.bones, S = F.fit, of = (i) => { const M = RB[i] || (RB[i] = new THREE.Matrix4()); b[i].updateMatrix(); const p = PAR[i]; if (p < 0) M.copy(b[i].matrix); else M.multiplyMatrices(of(p), b[i].matrix); return M; };
  for (const h of REACH) {
    const o = h.s > 0 ? 8 : 5; if (h.b < 0) vT.set(...h.p).divideScalar(F.scale || 1); else { const s = S && S[h.b]; vT.set(h.p[0] * (s ? s[0] : 1), h.p[1] * (s ? s[1] : 1), h.p[2] * (s ? s[2] : 1)).applyMatrix4(of(h.b)); } hM.copy(of(2)); vT.applyMatrix4(hI.copy(hM).invert());
    arm(b, o, vT, h.pole, h.w, 0.045);
  }
}
/** An arm (o: its first bone) to a point, both in the chest's room. past: how far beyond the wrist is meant. */
function arm(b, o, to, pole, w, past) {
  vS.copy(b[o].position); vD.subVectors(to, vS); const a = b[o + 1].position.length(), c = b[o + 2].position.length() + past, d = clamp(vD.length(), 0.1, a + c - 0.008); vD.normalize(); const x = (a * a + d * d - c * c) / (2 * d), H = Math.sqrt(Math.max(0, a * a - x * x)); vP.set(...pole); vP.addScaledVector(vD, -vP.dot(vD)).normalize(); vE.copy(vS).addScaledVector(vD, x).addScaledVector(vP, H); vU.subVectors(vE, vS).normalize(); vL.copy(vS).addScaledVector(vD, d).sub(vE).normalize();
  q5.setFromUnitVectors(r6.copy(b[o + 1].position).normalize(), vU); qi.copy(q5).invert(); q6.setFromUnitVectors(r7.copy(b[o + 2].position).normalize(), vL.applyQuaternion(qi)); b[o].quaternion.slerp(q5, w); b[o + 1].quaternion.slerp(q6, w);
}
/** Put what a hand holds where guard.js wants it: the hand to a place, reckoned from the ground the figure stands on, and the blade along a line. */
const WIELD = { R: null, L: null }, vW = V(), qW = Qn(), qX = Qn();
function wield(F, o, g) {
  if (!g || !(g.w > 0.01)) return; const b = F.bones, s = o === 8 ? 1 : -1, H = b[0], sink = H.position.y - H.userData.rest.y; for (const i of [0, 1, 2]) b[i].updateMatrix(); hM.multiplyMatrices(b[0].matrix, b[1].matrix).multiply(b[2].matrix); vW.set(...g.p); vW.y = vW.y * (H.userData.rest.y / 0.95) + sink * 0.7; vW.applyMatrix4(hI.copy(hM).invert()); arm(b, o, vW, [0.7 * s, -0.75, 0.35], g.w, 0.02); if (!g.way) return;
  qW.copy(b[0].quaternion).multiply(b[1].quaternion).multiply(b[2].quaternion).multiply(b[o].quaternion).multiply(b[o + 1].quaternion); vL.set(0, 0, -1).applyQuaternion(qW); vD.set(...g.way).normalize(); q5.setFromUnitVectors(vL, vD).multiply(qW); qX.copy(qW).invert().multiply(q5);
  // reckoned from the forearm and not from where the hand was, so that the wrist bends and does not wring; and what roll is left is the forearm's to do, which is what it has two bones for
  { const l = Math.hypot(qX.y, qX.w) || 1, t = 2 * Math.atan2(qX.y / l, qX.w / l), r = clamp(t > Math.PI ? t - TAU : t < -Math.PI ? t + TAU : t, -1.5, 1.5) * 0.7; q6.set(0, Math.sin(r / 2), 0, Math.cos(r / 2)); qi.copy(b[o + 1].quaternion).multiply(q6); b[o + 1].quaternion.slerp(qi, g.w); qX.premultiply(q6.invert()); } b[o + 2].quaternion.slerp(qX, g.w);
}
const PAR = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15];

/* ---------------------------------------------------------------
   The performances over it. Groups: legs (hips too), core (spine to head), and an arm each, since a hand may be busy.
   --------------------------------------------------------------- */
const tiltOf = (st) => st.tilt || 0;
/* A small thing done over whatever else is going on: [which arm, the pose at 0..1 of it, how much of the rest of the body it borrows]. */
const reach = (u, a, b, c) => smooth(0, a, u) * (1 - smooth(b, c || 1, u));
const OVER = {
  drink: ["L", (u) => { const s = smooth(0.12, 0.34, u); return { armL: [lerp(0.5, 1.28, s), 0, lerp(-0.4, 0.12, s)], foreL: [lerp(1.0, 2.35, s)], handL: [0.25 * s], head: [0.34 * smooth(0.3, 0.45, u) * (1 - smooth(0.72, 0.86, u)), 0.06], chest: [0.05 * s] }; }, 0.45],
  throw: ["L", (u) => { const s = smooth(0.18, 0.5, u); return { armL: [lerp(-0.75, 1.62, s), 0, lerp(-0.55, 0.05, s)], foreL: [lerp(1.5, 0.08, s)], handL: [-0.3], chest: [lerp(0.1, -0.12, s), lerp(0.4, -0.5, s)], spine: [0, lerp(0.12, -0.18, s)] }; }, 0.7],
  take: ["L", (u) => { const s = reach(u, 0.4, 0.55); return { armL: [0.5 + 0.7 * s, 0, -0.1], foreL: [0.9 - 0.7 * s], chest: [-0.16 * s, -0.25 * s], spine: [-0.42 * s], head: [-0.1 * s] }; }, 0.9],
  draw: ["R", (u, hip) => (hip ? { armR: [0.42, 0, lerp(-0.62, 0.3, smooth(0.45, 1, u))], foreR: [1.35], handR: [-0.6], chest: [0, lerp(0.3, -0.05, u)] } : { armR: [lerp(2.65, 1.1, smooth(0.45, 1, u)), 0, 0.42], foreR: [lerp(2.25, 1.0, smooth(0.45, 1, u))], handR: [-0.2], chest: [0.06, -0.12] }), 0.5],
  stow: ["R", (u, hip) => (hip ? { armR: [0.42, 0, lerp(0.2, -0.62, smooth(0, 0.4, u))], foreR: [1.35], handR: [-0.5], chest: [0, lerp(0, 0.28, smooth(0, 0.4, u))], head: [-0.16, 0.2] } : { armR: [lerp(1.3, 2.65, smooth(0, 0.4, u)), 0, 0.42], foreR: [lerp(1.2, 2.25, smooth(0, 0.4, u))], handR: [-0.2], chest: [0.06, -0.12] }), 0.5]
};
const ARM = { armL: 1, foreL: 1, handL: 1, armR: 1, foreR: 1, handR: 1 }, HAND = { L: 0, R: 0 }, PART = {};
/** Lay st.over on the pose. Gives back how far the hand it uses has left what it was at. */
function borrow(st) {
  HAND.L = HAND.R = 0; const o = st.over, d = o && OVER[o.k]; if (!d || st.dead != null || st.climb || st.mantle || st.swim || st.wings != null || (d[0] === "R" && st.act)) return 0; const u = clamp(o.t, 0, 1), w = reach(u, 0.16, 0.74), P = d[1](u, o.at === "hip");
  for (const b in P) { for (const k in PART) delete PART[k]; PART[b] = P[b]; if (ARM[b]) mixTo(PART, w); else if (!st.act) { const v = P[b], i = d[2] * w; add(B[b], (v[0] || 0) * i, (v[1] || 0) * i, (v[2] || 0) * i); } } HAND[d[0]] = w; return w;
}
export const ready = loadMoves; const E = new Float64Array(51), also = (b, x, y, z) => { E[b * 3] += x; E[b * 3 + 1] += y || 0; E[b * 3 + 2] += z || 0; };     // what is added after everything
const A1 = { q: new Float32Array(68), h: [0, 0, 0] }, A2 = { q: new Float32Array(68), h: [0, 0, 0] }, qa = Qn(), qb = Qn(), qc = Qn(), qh = Qn(), eu = new THREE.Euler(), WANT = { k: "", u: 0, k2: "", u2: 0, m: 0, legs: 0, core: 0, L: 0, R: 0, quick: 0.2 }, SIDE = [0, 1, 1, 1, 1, 2, 2, 2, 3, 3, 3, 0, 0, 0, 0, 0, 0];
const ask = (k, u, legs, core, L, R, quick) => { WANT.k = k; WANT.u = u; WANT.k2 = ""; WANT.legs = legs; WANT.core = core; WANT.L = L == null ? core : L; WANT.R = R == null ? core : R; WANT.quick = quick || 0.2; };
/* A cut's clip against the game's clock: the blade is where the clip hits at the instant the game does (u = 0.44). */
const CUTS = { slashR: ["cutA", "cutArec"], slashL: ["cutB", "cutBrec"], over: ["cutD"] }, FISTS = { slashR: ["cross"], slashL: ["jab"], over: ["hook"], thrust: ["cross"] };
const beat = (c, u) => (u < 0.44 ? c.hit * Math.pow(u / 0.44, 1.25) : c.hit + (1 - c.hit) * (1 - Math.pow(1 - (u - 0.44) / 0.56, 1.35)));
function choose(F, st, Z, v, walk, run, P, dt) {
  WANT.k = ""; WANT.legs = WANT.core = WANT.L = WANT.R = 0; WANT.quick = 0.2; const t = Z.t, ho = F.kind === "hollow" || F.kind === "gaunt", still = 1 - walk, C = st.hold, a = st.act, sword = C === "sword", busy = st.charge > 0 || st.dash || st.aiming || st.bow != null || st.guard;
  if (st.dead != null) { if (Z.fall === 0) ask("death", 0.06 + st.dead / 1.55, 1, 1, 1, 1, 0.1); return; } if (st.climb || st.mantle || st.wings != null || st.glide || st.slide || st.hang || st.dash) return;
  if (st.swim) { const go = smooth(0.6, 2.2, v), c = clip("swim"); if (go > 0.5) ask("swim", (Z.sw = (Z.sw || 0) + dt / (c ? c.secs : 1) * lerp(0.75, 1.25, smooth(2, 5, v))) /* added up: worked out from the hour, any change of speed spun the stroke right round */, 1, 1); else ask("tread", t / 2.6, 1, 1); return; }
  if (a) { const list = a.k === "claw" ? (ho ? ["scratch"] : null) : sword || C === "daggers" && a.k === "over" ? CUTS[a.k] : !C ? FISTS[a.k] : null, on = a.t < 0.72 ? smooth(0, 0.1, a.t) : 1 - smooth(0.78, 1, a.t); if (list) { const c = clip(list[0]), r = list[1]; if (c) { const legs = v < 2.4 && st.ground !== false && !(a.m > 0.2) /* it was acted on the spot; a step is ours */ ? on : 0; if (r && a.t > 0.66) ask(r, (a.t - 0.66) / 0.34 * 0.55, legs, on, on, on, 0.07); else ask(list[0], r ? Math.min(1, a.t < 0.44 ? c.hit * Math.pow(a.t / 0.44, 1.25) : c.hit + (1 - c.hit) * (a.t - 0.44) / 0.22) : beat(c, a.t), legs, on, on, on, 0.07); } } else if (a.k === "cast" && C !== "staff") { const c = clip("shoot"); if (c) ask("shoot", beat(c, a.t), 0, on * 0.8, on * 0.8, on, 0.07); } return; }
  if (st.roll != null && !st.step) { ask("roll", 0.27 + st.roll * 0.68, 1, 1, 1, 1, 0.07); return; } if (st.step || st.dodge != null || st.skid > 0.15 || st.parry != null || st.turned > 0) return;
  if (busy) return;
  if (st.sit) { ask(st.talk ? "sitTalk" : "sit", t / (st.talk ? 3 : 1.9) + F.scale * 9, 1, 1); return; }
  if (st.ground === false) { if (st.ride) return; const w = smooth(0.12, 0.4, Z.air) * 0.55 * (1 - Z.drop) * (1 - (st.near || 0)); ask("air", t / 2.4, w, w, w, C ? 0 : w, 0.15); return; }
  if (Z.land > 0 && v < 1.2 && !st.crouch) { ask("land", 0.06 + (1 - Z.land) * 0.8, Z.land, Z.land, Z.land, C ? 0 : Z.land, 0.05); return; }
  if (P) { const s = st.pose; if (v < 0.3) { if (s === "armsCrossed") ask("folded", t / 2.8 + F.scale * 7, 1, 1); else if (s === "dance") ask("dance", t * 1.02, 1, 1); else if (s === "drink") ask("drink", clamp(((t * 0.18 + F.scale * 5) % 1) * 2.4, 0, 1), 0.6, 1); else if (s === "carry") ask("carry", 0.02, 0, 1); } else if (s === "carry") ask("carry", Z.ph, 0, 1); return; }
  if (st.work) { ask("chop", t * 0.95, 1, 1); return; }
  if (st.crouch) { if (v < 0.6) ask("crouch", t / 3, 1, 1, 1, C ? 0 : 1); else ask("sneak", Z.ph, 0, 0.9, 0.9, C ? 0 : 0.9); return; }
  if (still > 0.5) {
    const f = st.fidget; if (st.talk) ask("talk", t / 3 + F.scale * 5, 1, 1, 1, C ? 0 : 1, 0.35); else if (f && clip(f.k)) ask(f.k, f.t, 1, 1, 1, C ? 0 : 1, 0.3); else if (st.cold > 0.55 && !C) ask("folded", t / 2.2, 1, 1, 1, 1, 0.5); else if (F.man) return; /* whoever is a person stands as they stand */ else if (ho) ask("hollowIdle", t / 1.7 + F.scale * 3, 1, 1, 1, C ? 0 : 1); else ask("idle", t / 2.7 + F.scale * 9, C ? 0.0 : 1, C ? 0 : 1, C ? 0 : 1, C ? 0 : 1, 0.3); return; }
  // going: the arms and back of whoever walks, jogs or sprints like this, in time with our own feet
  const arm = C === "spear" || C === "greatsword" || C === "daggers" ? 0 : 1, r = C ? 0 : 1, back = st.fwd < -0.3 ? 0.45 : Math.abs(st.fwd == null ? 1 : st.fwd) < 0.5 ? 0.7 : 1; const own = manner.actor(F.man, run); let k = ho ? "hollowWalk" : F.man && F.man.f > 0.5 ? "stroll" : "walk", k2 = "jog", m = run; if (run > 0.98) { k = "jog"; k2 = "sprint"; m = smooth(6.4, 8.6, v); } const c = clip(k), d = clip(k2); if (!c) return;
  ask(k, Z.ph + (c.left || 0), 0, back * own, back * arm * own, back * r * own); if (m > 0.02 && d && !ho) { WANT.k2 = k2; WANT.u2 = Z.ph + (d.left || 0); WANT.m = m; }
}
function perform(F, st, Z, dt) {
  const got = WANT.k && sample(WANT.k, WANT.u, A1), W = Z.w || (Z.w = [0, 0, 0, 0]); if (got && WANT.k2 && sample(WANT.k2, WANT.u2, A2)) { for (let i = 0; i < 17; i++) { qa.fromArray(A1.q, i * 4).slerp(qb.fromArray(A2.q, i * 4), WANT.m).toArray(A1.q, i * 4); } }
  if (!Z.pq) { Z.pq = new Float32Array(68); Z.ph0 = [0, 0, 0]; Z.pk = ""; Z.pu = 0; } let cut = false; const rate = 1 - Math.exp(-dt * (got && WANT.quick < 0.1 ? 34 : 9)); for (let i = 0; i < 4; i++) { const w = got ? [WANT.legs, WANT.core, WANT.L, WANT.R][i] : 0; W[i] += (w - W[i]) * rate; if (W[i] < 0.004) W[i] = 0; }
  // another clip, or the same one begun again before it was over: either way a cut, and Settle takes it from there
  if (got) { const go = WANT.k === "walk" || WANT.k === "stroll" || WANT.k === "jog", k = go ? "go" : WANT.k, c = clip(WANT.k); if (k !== Z.pk || (c && !c.loop && WANT.u < Z.pu - 0.06)) { cut = true; Z.pk = k; } Z.pu = WANT.u; Z.pq.set(A1.q); for (let j = 0; j < 3; j++) Z.ph0[j] = A1.h[j]; } else if (!(W[0] + W[1] + W[2] + W[3])) Z.pk = "";
  const b = F.bones; if (W[0] + W[1] + W[2] + W[3] > 0) {
    for (let i = 0; i < 17; i++) { const w = W[SIDE[i]]; if (i === 1) continue; if (w > 0) b[i].quaternion.slerp(qb.fromArray(Z.pq, i * 4), w); if (i === 0) { b[0].position.set(lerp(b[0].position.x, b[0].userData.rest.x + Z.ph0[0], w), lerp(b[0].position.y, b[0].userData.rest.y + Z.ph0[1], w), lerp(b[0].position.z, b[0].userData.rest.z + Z.ph0[2], w)); qh.copy(b[0].quaternion).invert(); qa.fromArray(Z.pq, 0); qc.fromArray(Z.pq, 4); qh.multiply(qa).multiply(qc); b[1].quaternion.slerp(qh, W[1]); } }   // whatever the hips are doing, the back faces where the performer's did
  }
  const e = 1 - Math.exp(-14 * dt), X = Z.also || (Z.also = new Float64Array(51)); for (let i = 0; i < 17; i++) { const o = i * 3; let any = 0; for (let c = 0; c < 3; c++) { X[o + c] += (E[o + c] - X[o + c]) * (st.stagger > 0.2 ? Math.min(1, e * 2) : e); any += Math.abs(X[o + c]); } if (any > 0.002) b[i].quaternion.multiply(qa.setFromEuler(eu.set(X[o], X[o + 1], X[o + 2]))); }
  return cut;
}
/** An ankle brought to `up` above ground that rises `rise` for every metre ahead (ahead is -z). */
function seat(F, th, sh, ft, up, rise, w) {
  const b = F.bones, H = b[0]; vS.copy(b[th].position).applyQuaternion(H.quaternion).add(H.position); qa.copy(H.quaternion).multiply(b[th].quaternion); vE.copy(b[sh].position).applyQuaternion(qa).add(vS); qb.copy(qa).multiply(b[sh].quaternion); vT.copy(b[ft].position).applyQuaternion(qb).add(vE);
  plant(F, th, sh, ft, clamp(up - vT.z * rise - vT.y, -0.5, 0.4) * w, 0);
}
/** Put an ankle `dy` higher than it is and tilt the sole to the slope, bending only where a leg bends. */
function plant(F, th, sh, ft, dy, tilt) {
  const b = F.bones, H = b[0]; vS.copy(b[th].position).applyQuaternion(H.quaternion).add(H.position); qa.copy(H.quaternion).multiply(b[th].quaternion); vE.copy(b[sh].position).applyQuaternion(qa).add(vS); qb.copy(qa).multiply(b[sh].quaternion); vT.copy(b[ft].position).applyQuaternion(qb).add(vE); qc.copy(qb).multiply(b[ft].quaternion);
  const l1 = b[sh].position.length(), l2 = b[ft].position.length(), was = vT.distanceTo(vS); vL.copy(vT); vL.y += dy; const d = clamp(vL.distanceTo(vS), 0.3, l1 + l2 - 0.003), bend = (x) => Math.PI - Math.acos(clamp((l1 * l1 + l2 * l2 - x * x) / (2 * l1 * l2), -1, 1)); q5.setFromEuler(eu.set(-(bend(d) - bend(Math.min(was, l1 + l2 - 0.003))), 0, 0)); b[sh].quaternion.multiply(q5);
  qb.copy(qa).multiply(b[sh].quaternion); vD.copy(b[ft].position).applyQuaternion(qb).add(vE).sub(vS).normalize(); vL.sub(vS).normalize(); q6.setFromUnitVectors(vD, vL); qi.copy(H.quaternion).invert().multiply(q6).multiply(qa); b[th].quaternion.copy(qi);
  qb.copy(H.quaternion).multiply(b[th].quaternion).multiply(b[sh].quaternion).invert(); q5.setFromEuler(eu.set(tilt || 0, 0, 0)); b[ft].quaternion.copy(qb).multiply(q5).multiply(qc);
}

/* How fast the legs are to think they are going. Under a blow with its feet set, the burst of a step is not a sprint: what is left of the run dies out of them, and it comes back when the feet are given back. */
function tame(Z, st, F, dt) { const sp = st.speed || 0; if (!F || F === FEET.drift || st.act.t < F.on - 0.06) { if (Z.cap == null) return sp; Z.cap = damp(Z.cap, sp, 16, dt); if (Math.abs(Z.cap - sp) < 0.2) { Z.cap = null; return sp; } return Math.min(sp, Z.cap); } if (Z.cap == null) Z.cap = sp; Z.cap = st.act.t > F.free ? damp(Z.cap, sp, 12, dt) : damp(Z.cap, Math.min(sp, 0.8), 18, dt); return Math.min(sp, Z.cap); }

/**
 * Pose figure F for this frame.
 *  st: { speed, fwd, side (its velocity along and across where it faces), ground, vy, crouch, slide, climb, mantle, swim, dive, glide, wings (pitch),
 *        ride (-1|1: which side the wall is), charge 0..1, dash, hook, hang, act {k (swing), t 0..1}, aim (pitch), aiming, bow 0..1, guard, hold, ready, talk, sit,
 *        pose ("lean" and the rest of POSES), stagger 0..1, frozen, dead (seconds), lookY, lookX, wind, turn }
 *        step { u 0..1, x, z } the short dash, and which way it goes from where you face; dodge 0..1 turning out of the way; roll 0..1 out of a landing; parry 0..1 and turned 1 falling to 0: a blade put in the way, and what that felt like;
 *        skid 1 falling to 0, braced and stopping; near 0..1 the ground is about to be there; over { k, t 0..1, at } a small thing done meanwhile: "drink" | "throw" | "take" | "draw" | "stow", at "hip" or "back",
 *        and, for whoever is worth it: gl, gr (how much higher the ground is under each foot than under the middle), tilt (its slope ahead),
 *        loose (in the air and not by choice), cold, wary, tired, limp, wonder, shade (0..1 each), sigh (1 falling to 0), fidget { k, t } (a clip and how far through) }
 * F.footfall is set to -1 or 1 on the frame a foot comes down; whoever kicks up dust clears it. F.hitA is where the last blow came from.
 */
export function pose(F, st, dt) {
  const Z = F.anim || (F.anim = { ph: Math.random(), t: Math.random() * 9, cur: new Float64Array(N * 3), hp: [0, 0, 0], lean: 0, acc: 0, sp: 0, cape: [0.1, 0.1, 0.05], capeV: [0, 0, 0], sq: 0, sqV: 0, air: 0, vy: 0, two: 0, idle: Math.random() * 7, turn: 0, tired: 0, br: 0, sway: 0, swayV: 0, land: 0 });
  if (st.frozen) { Z.ice = true; return; }
  Z.drop = st.ground ? 0 : smooth(9, 17, -(st.vy || 0)); Z.t += dt; const t = Z.t, man = mannerOf(F), FE = st.act && st.ground !== false && !st.slide && FEET[st.act.foot], sp = tame(Z, st, FE, dt), v = sp / (F.scale || 1), mid = sp / Math.sqrt(F.scale || 1), walk = smooth(0.12, 1.0, v), run = smooth(2.4, 5.2, mid), fast = smooth(6.2, 8.2, mid), still = v < 2.4; T.fill(0); E.fill(0); Z.tired = damp(Z.tired, Math.max(st.tired || 0, fast * 0.9, run * 0.45), 0.25, dt); Z.br += dt * (1.6 + Z.tired * 3.4); const br = Math.sin(Z.br); HP[0] = HP[1] = HP[2] = 0; let k = 13, kl = 16; FT.fk = false; FT.tl = FT.tr = 0; REACH.length = 0;
  Z.acc = damp(Z.acc, clamp((sp - Z.sp) / Math.max(dt, 0.004), -40, 40), 9, dt); Z.sp = sp; Z.turn = damp(Z.turn, clamp(st.turn || 0, -2, 2), 8, dt);
  // the gait: a stride's time, how long of it a foot is down, how far that carries it
  const pace = Math.max(v, Math.abs(Z.turn) > 0.25 && v < 0.4 ? 0.9 : 0), duty = lerp(0.62, 0.35, run), T0 = Math.min(v < 5.4 ? lerp(1.08, 0.66, smooth(0.8, 5.4, v)) : lerp(0.66, 0.54, smooth(5.4, 9, v)), 1.12 / Math.max(0.5, v * duty)), dir = st.fwd < -0.5 ? -1 : 1; const p0 = Z.ph; Z.ph = (Z.ph + dt / T0 * smooth(0.05, 0.5, pace) * dir + 1) % 1; const half = Math.min(0.56, v * T0 * duty / 2), ph = Z.ph, c1 = Math.cos(ph * TAU), s1 = Math.sin(ph * TAU);
  if (pace > 0.3 && st.ground !== false) { if ((p0 > 0.8 && ph < 0.2) || (p0 < 0.2 && ph > 0.8)) F.footfall = -1; else if ((p0 < 0.5) !== (ph < 0.5) && Math.abs(ph - 0.5) < 0.2) F.footfall = 1; }
  // coming down: the legs take it, and give it back
  if (st.ground && Z.air > 0.12) { Z.sqV -= clamp(-Z.vy * 0.17, 0.25, 2.6); if (Z.vy < -8 && v < 2) Z.land = 1; } Z.land = Math.max(0, Z.land - dt / 0.75); Z.air = st.ground ? 0 : Z.air + dt; Z.vy = st.vy || 0; { const h = Math.min(dt, 0.03); Z.sqV += (-Z.sq * 190 - Z.sqV * 17) * h; Z.sq = clamp(Z.sq + Z.sqV * h, -0.34, 0.06); }
  const step = (u, F_, side) => { u = ((u % 1) + 1) % 1; let f, h = 0, toe = 0; if (u < duty) { const s = u / duty; f = half * (1 - 2 * s); const off = smooth(0.62, 1, s); h = off * lerp(0.05, 0.08, run); toe = -off * lerp(0.35, 0.7, run) + (1 - smooth(0, 0.18, s)) * 0.2 * (1 - run); } else { const s = (u - duty) / (1 - duty); f = -half + 2 * half * (s * s * (3 - 2 * s)) * 1.0; h = Math.sin(Math.PI * Math.pow(s, lerp(1, 0.72, run))) * lerp(0.085, 0.3, run) * Math.max(walk, Z.turn ? 0.6 : 0) + (1 - smooth(0, 0.3, s)) * lerp(0.05, 0.08, run); toe = lerp(-lerp(0.35, 0.7, run), 0.22, smooth(0.1, 0.9, s)); } const w = Math.max(walk, smooth(0.25, 0.8, Math.abs(Z.turn))); F_[0] = f * clamp(st.fwd == null ? 1 : Math.abs(st.fwd) > 0.3 ? 1 : 0.3, 0, 1) + (side < 0 ? 0.03 : -0.05) * (1 - w); F_[1] = lerp(0.03, -0.035 * run, w) + (st.side ? f * st.side * side : 0); F_[2] = h * w; F_[3] = toe * w; };

  const C0 = CARRY[st.hold], P = !st.act && !st.charge && !st.dash && st.dead == null && st.ground !== false && POSES[st.pose]; Z.pt = P && P === Z.pose ? Z.pt + dt : 0; if (man) man.gape = false;
  if (st.dead == null) Z.fall = null; else if (Z.fall == null) Z.fall = F.hitA == null || Math.abs(F.hitA) < 1.2 ? (Math.random() < 0.72 ? 0 : 2) : Math.abs(F.hitA) > 2 ? 1 : 2;
  if (st.dead != null) {
    // three ways down: thrown back (the performer's), folded forward over the knees, or turned round by it and laid on a side
    const u = smooth(0.1, 0.8, st.dead) ** 1.4, knee = smooth(0, 0.3, st.dead) * (1 - u), tip = Math.sin(clamp((st.dead - 0.8) / 0.3, 0, 1) * Math.PI) * 0.06, sd = (F.hitA || 0) < 0 ? -1 : 1; FT.fk = true; k = 11; HP[1] = -0.79 * u - 0.34 * knee + tip * 0.5;
    if (Z.fall === 1) { set(B.hips, -1.5 * u - 0.25 * knee + tip); set(B.spine, -0.3 * knee); set(B.head, 0.5 * u - 0.4 * knee, 0.9 * u); set(B.armL, 0.5 * knee + 2.5 * u, 0, -0.5 * u); set(B.armR, 0.3 * knee + 1.2 * u, 0, 1.0 * u); set(B.foreL, 0.5 + 0.5 * u); set(B.foreR, 0.9); set(B.legL, 0.9 * knee + 0.06, 0, -0.12); set(B.shinL, -1.7 * knee - 0.1); set(B.legR, 0.7 * knee, 0, 0.2); set(B.shinR, -1.5 * knee - 0.6 * u); set(B.footL, -0.8 * u); set(B.footR, -0.8 * u); }
    else { set(B.hips, 0.35 * knee, sd * 0.9 * u, sd * 1.42 * u + tip); set(B.spine, -0.25 * u, 0, sd * 0.12 * u); set(B.head, -0.2 - knee * 0.4, sd * 0.4 * u, sd * 0.2 * u); set(B.armL, 1.1 * u, 0, -0.3); set(B.armR, 0.7 * u, 0, 0.4); set(B.foreL, 0.9); set(B.foreR, 1.2); set(B.legL, 0.8 * knee + 0.7 * u, 0, -0.05); set(B.shinL, -1.4 * knee - 1.0 * u); set(B.legR, 0.6 * knee + 0.3 * u, 0, 0.05); set(B.shinR, -1.2 * knee - 0.5 * u); }
  } else if (st.sit) { FT.fk = true; HP[1] = -0.42; set(B.legL, 1.5, 0, -0.12); set(B.legR, 1.5, 0, 0.12); set(B.shinL, -1.5); set(B.shinR, -1.5); set(B.armL, 0.6, 0, -0.1); set(B.armR, 0.6, 0, 0.1); set(B.foreL, 0.7); set(B.foreR, 0.7); set(B.head, 0, Math.sin(t * 0.4) * 0.3); }
  else if (st.swim) {
    // a crawl when going, treading when not: one arm reaches as the other pulls, and the body rolls with it
    FT.fk = true; const go = walk, w = Z.crawl = (Z.crawl || 0) + dt * lerp(2.6, 4.6, smooth(2, 5, sp)), a = Math.sin(w), c = Math.cos(w), kick = Math.sin(Z.kick = (Z.kick || 0) + dt * lerp(4, 11, go)); set(B.hips, -lerp(0.3, 1.25 - (st.dive || 0) * 0.6, go), 0, a * 0.18 * go); set(B.chest, 0.1 * go, a * 0.3 * go); set(B.head, 0.2 + 0.75 * go, -a * 0.35 * go);
    set(B.armR, lerp(1.2 + a * 0.35, 1.7 + a * 1.45, go), 0, lerp(0.8 + c * 0.4, 0.25 + Math.max(0, c) * 0.7, go)); set(B.armL, lerp(1.2 - a * 0.35, 1.7 - a * 1.45, go), 0, -lerp(0.8 - c * 0.4, 0.25 + Math.max(0, -c) * 0.7, go)); set(B.foreR, lerp(0.7, 0.35 + Math.max(0, -a) * 0.9, go)); set(B.foreL, lerp(0.7, 0.35 + Math.max(0, a) * 0.9, go)); set(B.legL, 0.08 + kick * 0.32 + 0.35 * (1 - go), 0, -0.08 - 0.2 * (1 - go)); set(B.legR, 0.08 - kick * 0.32 + 0.35 * (1 - go), 0, 0.08 + 0.2 * (1 - go)); set(B.shinL, -0.3 - Math.max(0, kick) * 0.35 - 0.6 * (1 - go)); set(B.shinR, -0.3 - Math.max(0, -kick) * 0.35 - 0.6 * (1 - go)); set(B.footL, -0.7); set(B.footR, -0.7); HP[1] = -0.05 + 0.03 * Math.sin(w * 2); k = 11; }
  else if (st.climb || st.mantle) {
    FT.fk = true; const w = t * 8.2, a = Math.sin(w), m = st.mantle || 0, R = Math.max(0, a), l = Math.max(0, -a); set(B.hips, 0, 0, a * 0.12 * (1 - m)); set(B.spine, -0.08 - m * 0.55, a * 0.15 * (1 - m)); set(B.armR, 1.85 + R * 1.05 - m * 1.6, 0, 0.32 - R * 0.15); set(B.armL, 1.85 + l * 1.05 - m * 1.6, 0, -0.32 + l * 0.15); set(B.foreR, 1.25 - R * 1.0 + m * 0.2); set(B.foreL, 1.25 - l * 1.0 + m * 0.2); set(B.legR, 0.5 + l * 1.15 + m * 0.9, 0, 0.3); set(B.legL, 0.5 + R * 1.15, 0, -0.3); set(B.shinR, -0.7 - l * 1.05 - m * 0.4); set(B.shinL, -0.7 - R * 1.05); set(B.footL, 0.4); set(B.footR, 0.4); set(B.head, 0.45 - m * 0.3); HP[1] = 0.04 * Math.abs(a); k = 20; }
  else if (st.wings != null) { FT.fk = true; const b = clamp(Z.turn, -1.4, 1.4), fl = Math.sin(t * 6) * 0.03; set(B.hips, -1.5 + st.wings * 0.9, 0, b * 0.6); set(B.head, 0.95 - st.wings * 0.3, -b * 0.4); set(B.chest, 0.14 + fl); set(B.armR, -0.35 + fl, 0, 0.42 + Math.max(0, b) * 0.5); set(B.armL, -0.35 + fl, 0, -0.42 + Math.min(0, b) * 0.5); set(B.foreR, 0.12); set(B.foreL, 0.12); set(B.legL, -0.12 + fl * 2, 0, -0.03); set(B.legR, -0.12 - fl * 2, 0, 0.03); set(B.shinL, -0.1); set(B.shinR, -0.16); set(B.footL, -0.8); set(B.footR, -0.8); k = 9; }
  else if (st.glide) { FT.fk = true; const s = Math.sin(t * 1.3), b = clamp(Z.turn, -1, 1); set(B.hips, -0.45 - run * 0.2, 0, b * 0.35 + s * 0.04); set(B.head, 0.4 + run * 0.1); set(B.armR, 0.25, 0, 1.95 + s * 0.05); set(B.armL, 0.25, 0, -1.95 + s * 0.05); set(B.foreR, 0.35); set(B.foreL, 0.35); set(B.legL, 0.05 + s * 0.1, 0, -0.06); set(B.legR, 0.25 - s * 0.1, 0, 0.06); set(B.shinL, -0.45 + s * 0.08); set(B.shinR, -0.95 - s * 0.08); set(B.footL, -0.5); set(B.footR, -0.4); k = 7; }
  else if (st.slide) { FT.fk = true; const j = Math.sin(t * 31) * 0.012 * run; HP[1] = -0.64 + j; set(B.hips, 0.7, st.ride ? -st.ride * 0.3 : 0.1, st.ride ? -st.ride * 0.45 : 0.08); set(B.spine, -0.08); set(B.chest, -0.18, 0.28); set(B.head, -0.15, -0.3); set(B.legR, 0.5, 0, 0.05); set(B.shinR, -0.16); set(B.footR, 0.25); set(B.legL, 0.95, 0, -0.6); set(B.shinL, -1.75); set(B.footL, -0.5); set(B.armL, -1.0 + j * 4, 0, -0.6); set(B.foreL, 0.2); set(B.armR, 0.95, 0, 0.55); set(B.foreR, 0.9); k = 15;
    { const b = clamp(Z.turn, -1.4, 1.4), n = Math.sin(t * 2.3) * 0.04; add(B.hips, 0.06 * run + n, b * 0.2, b * 0.2); add(B.chest, 0, -b * 0.25, b * 0.12 + n); add(B.head, -0.05, 0, -b * 0.25); add(B.armL, -0.15 * run, 0, -0.12 - Math.max(0, b) * 0.3); add(B.legR, n * 1.5, 0, 0); add(B.shinR, -Math.abs(j) * 6); if (st.ride) { const s = st.ride > 0 ? B.armR : B.armL; set(s, 0.9 + n, 0, st.ride * 1.25); set(st.ride > 0 ? B.foreR : B.foreL, 0.3); } } }
  else if (!st.ground) {
    FT.fk = true; const up = clamp((st.vy || 0) / 6, -1, 1), tuck = Math.max(0, up), fall = Math.max(0, -(st.vy || 0) - 9) / 14, f = Math.min(1, fall), fly = Math.sin(t * 11) * f; set(B.hips, -0.05 * run); set(B.spine, -0.14 - tuck * 0.1); set(B.legL, 0.6 + tuck * 0.55, 0, -0.06 - f * 0.15); set(B.shinL, -0.85 - tuck * 0.55); set(B.legR, 0.0 - tuck * 0.3 + f * 0.3, 0, 0.08 + f * 0.15); set(B.shinR, -0.5); set(B.footL, -0.35); set(B.footR, -0.5); set(B.armL, 0.3 - up * 0.6 + fly * 0.4, 0, -0.95 + up * 0.35 - f * 0.4); set(B.armR, 0.2 + up * 0.5 - fly * 0.4, 0, 0.95 - up * 0.35 + f * 0.4); set(B.foreL, 0.6); set(B.foreR, 0.65); set(B.head, 0.1 - f * 0.4); k = 11;
    if (st.ride) { // along a wall: fast, it is run on; slow, you go down it on the sole of one boot and the flat of a hand
      const q = st.ride, go = smooth(6, 10, v), R = q > 0, w = t * lerp(9, 15, smooth(8, 16, v)), a = Math.sin(w), c = Math.cos(w), [aI, fI, aO, fO] = R ? [B.armR, B.foreR, B.armL, B.foreL] : [B.armL, B.foreL, B.armR, B.foreR], [lI, sI, lO, sO] = R ? [B.legR, B.shinR, B.legL, B.shinL] : [B.legL, B.shinL, B.legR, B.shinR], j = Math.sin(t * 27) * 0.02 * (1 - go);
      set(B.hips, -0.16 * go + 0.12 * (1 - go), 0, q * lerp(0.34, 0.5, go) + j); set(B.spine, -0.12, 0, -q * 0.14); set(B.chest, -0.05, q * lerp(0.35, 0.1, go) + a * 0.12 * go, -q * 0.12); set(B.head, 0.1, -q * 0.12, -q * 0.24);
      set(aI, lerp(2.15, 1.25, go) + c * 0.08 + j, 0, q * lerp(0.62, 1.0, go)); set(fI, lerp(0.35, 0.2, go)); set(aO, lerp(0.35, -0.2, go) - a * 0.5 * go, 0, -q * lerp(1.25, 0.95, go)); set(fO, 0.5);
      set(lI, lerp(0.2, 0.45 + a * 0.85, go), 0, q * 0.05); set(sI, lerp(-0.28, -0.7 - Math.max(0, -c) * 0.7, go)); set(lO, lerp(1.15, 0.45 - a * 0.85, go), 0, -q * lerp(0.22, 0.04, go)); set(sO, lerp(-1.55, -0.7 - Math.max(0, c) * 0.7, go)); set(B.footL, 0.1); set(B.footR, 0.1); HP[0] = q * 0.12; k = 17;
    } else {
      // the top of a jump is a held breath; a long way down, the arms find the air and the legs hang back; and the ground is reached for before it comes
      const top = (1 - Math.abs(up)) * (1 - f), long = smooth(0.35, 1, f), n = st.near || 0, sw = Math.sin(t * 7.3) * f, sv = Math.sin(t * 5.1 + 1) * f; add(B.chest, 0.08 * top - 0.05 * f, 0, sv * 0.05); add(B.armL, -0.1 * top, 0, -0.25 * top); add(B.armR, -0.1 * top, 0, 0.25 * top);
      if (f > 0.01) mixTo({ hips: [-0.42 * long - 0.08 * f, 0, sv * 0.06], armL: [0.5 + sw * 0.5, 0, -1.75 + sv * 0.3], armR: [0.5 - sw * 0.5, 0, 1.75 + sv * 0.3], foreL: [0.55], foreR: [0.6], legL: [0.25 + sw * 0.4 - 0.3 * long, 0, -0.16], legR: [0.05 - sw * 0.4 - 0.2 * long, 0, 0.16], shinL: [-0.75 - sv * 0.25], shinR: [-0.6 + sv * 0.25], head: [0.05 + 0.3 * long] }, f * 0.85);
      if (n > 0.01) mixTo({ hips: [0.08 - 0.2 * run, 0, 0], spine: [-0.16], legL: [0.42 + 0.3 * run, 0, -0.1], shinL: [-0.38], legR: [0.12 - 0.15 * run, 0, 0.1], shinR: [-0.42], footL: [0.22], footR: [0.16], armL: [0.45, 0, -1.05], armR: [0.45, 0, 1.05], foreL: [0.55], foreR: [0.55], head: [-0.28] }, smooth(0, 0.8, n) * 0.92);
    }
    if (st.hang) { set(B.armR, 2.95, 0, 0.1); set(B.foreR, 0.1); set(B.legL, 0.35 + s1 * 0.1); set(B.legR, -0.2); }
  } else {
    const cr = st.crouch ? 1 : 0, w = walk, back = dir < 0; step(ph, FT.L, -1); step(ph + 0.5, FT.R, 1); kl = lerp(16, 46, w);
    // up over a planted foot when walking, down onto it when running
    HP[1] = Math.cos((ph - duty / 2) * TAU * 2) * lerp(0.014, -0.034, run) * w - 0.012 - 0.05 * w - run * 0.035 - cr * 0.3 + br * 0.004 * (1 - w); HP[0] = -s1 * lerp(0.022, 0.01, run) * w;
    const lean = clamp(-Z.acc * 0.011, -0.24, 0.2) * (1 - cr * 0.5); set(B.hips, -cr * 0.15 - run * 0.07 - fast * 0.06 + lean * 0.35, -c1 * lerp(0.1, 0.2, run) * w * dir, -s1 * lerp(0.055, 0.035, run) * w); set(B.spine, -0.05 * run - fast * 0.17 - cr * 0.22 + (back ? 0.1 : 0) + lean * 0.5, c1 * 0.1 * w * dir, s1 * 0.03 * w); set(B.chest, -0.03 * w - fast * 0.07 + 0.022 * br * (1 - w), c1 * lerp(0.12, 0.3, run) * w * dir, s1 * 0.02 * w); set(B.neck, fast * 0.08); set(B.head, fast * 0.24 + cr * 0.3 + 0.05 * run - lean * 0.5, -c1 * lerp(0.03, 0.14, run) * w * dir, 0);
    const amp = lerp(0.38, 0.95, run) * w; set(B.armL, -c1 * amp * dir - 0.08 * run, 0, -0.13 - run * 0.1); set(B.armR, c1 * amp * dir - 0.08 * run, 0, 0.13 + run * 0.1); set(B.foreL, 0.18 + run * 1.2 + Math.max(0, -c1 * dir) * lerp(0.3, 0.45, run) * w); set(B.foreR, 0.18 + run * 1.2 + Math.max(0, c1 * dir) * lerp(0.3, 0.45, run) * w);
    if (man && w > 0.02 && !cr) manner.gait(man, { w, run, fast, c: c1, s: s1, ph, dir, t });
    if (man && w < 0.5 && !cr && !P && !st.talk) { manner.rest(man, t, (1 - w * 2) * (C0 ? 0.35 : 1), br); if (st.happy || st.wonder > 0.3) add(B.chest, 0.03); }
    else if (w < 0.5 && !cr) {
      // standing is not stillness: the weight goes from hip to hip, and now and then a body remembers it has shoulders
      const i = 1 - w * 2, sh = Math.sin(t * 0.42 + F.scale * 9), m = (Z.idle + t * 0.11) % 7; HP[0] += sh * 0.03 * i; add(B.hips, 0, 0.08 * i, -sh * 0.06 * i); add(B.spine, 0, 0, sh * 0.05 * i); add(B.chest, 0.02 * br * i, -0.05 * i, sh * 0.02 * i); add(B.head, 0.02 * Math.sin(t * 0.8) * i, 0.14 * Math.sin(t * 0.37) * i, -sh * 0.03 * i); add(B.armL, 0.03 * br * i, 0, -0.03 * i); add(B.armR, 0.03 * br * i, 0, 0.03 * i);
      if (!st.hold && !st.talk && !P) { const q = (a) => { const x = m - a; return x > 0 && x < 1 ? Math.sin(x * Math.PI) ** 0.6 * i : 0; }, a = q(1), b = q(3), c = q(5); if (a > 0.01) mixTo({ armR: [0.35, 0, 0.55], foreR: [1.75], armL: [0.35, 0, -0.55], foreL: [1.75] }, a * 0.9); if (b > 0.01) { mixTo({ armR: [2.1, 0, 0.75], foreR: [2.25] }, b * 0.9); add(B.head, 0.1 * b, -0.25 * b); } if (c > 0.01) { add(B.chest, 0.22 * c); mixTo({ armR: [2.6, 0, 0.7], foreR: [1.2], armL: [2.6, 0, -0.7], foreL: [1.2] }, c * 0.85); add(B.head, 0.2 * c); } }
    }
    if (st.talk && !P) { const a = Math.sin(t * 1.9), b = Math.sin(t * 1.23 + 1), one = smooth(-0.2, 0.5, Math.sin(t * 0.5)); mixTo({ armR: [0.62 + a * 0.22, 0, 0.12 + b * 0.18], foreR: [1.15 + Math.sin(t * 3.1) * 0.35], handR: [0.2 * b] }, 0.85); mixTo({ armL: [0.6 - b * 0.2, 0, -0.14 + a * 0.15], foreL: [1.1 - a * 0.3] }, 0.8 * one); add(B.head, 0.06 * Math.sin(t * 2.9), 0.09 * Math.sin(t * 1.3), 0.05 * b); add(B.chest, 0.02 * a, 0.08 * b); }
    if (st.work) { const u = (t * 1.05) % 1, up = u < 0.6 ? smooth(0, 0.6, u) : 1 - smooth(0.6, 0.72, u); mixTo({ armR: [0.8 + up * 1.7, 0, 0.12], foreR: [0.5 + up * 0.9], armL: [0.9, 0, 0.05], foreL: [0.6] }, 1); add(B.spine, -0.28 + up * 0.22); footMix([0.2, 0.04], [-0.14, 0.05], 1); HP[1] -= 0.05; }
    if (P) { if (v < 0.3) { P(t, Z.pt, man || NOBODY, br); if (man && manner.LEAN[st.pose]) manner.LEAN[st.pose](man, t); } else if (st.pose === "carry") POSES.carry(t); }
  }
  /* what the hands are doing over what the legs are doing */
  let two = 0; const hands = !st.swim && !st.climb && !st.mantle && st.dead == null, C = CARRY[st.hold];
  if (C && hands && !P && st.bow == null) { const w = smooth(1.2, 4.6, v), g = st.ground !== false ? 1 : st.ride ? 0.25 : 0.6 * (1 - Z.drop); if (st.wings == null && !st.glide && !st.slide) { mixTo(C[0], (1 - w) * g * 0.95); mixTo(C[1], w * g * 0.88); if (w > 0.1) { add(B.armR, c1 * 0.16 * w); if (st.hold === "daggers") add(B.armL, -c1 * 0.16 * w); } two = (TWO[st.hold] != null ? 1 : 0) * (st.hold === "greatsword" ? 1 - w * 0.9 : 1); if (still && !st.crouch && (st.ready !== false) && w < 0.2 && st.ground !== false && !FT.fk && walk < 0.4) { const q = STANCE[st.hold], on = 1 - walk, a = t * q.pace + F.scale * 7, b = Math.sin(a), e = Math.sin(a * 0.47 + 1); footMix(q.L, q.R, on); HP[1] -= (q.low + 0.012 * Math.sin(a * 2)) * on; HP[2] += 0.022 * b * on; HP[0] += 0.014 * e * on;
      add(B.hips, 0, q.turn * on, 0); add(B.head, 0, -q.turn * 0.75 * on, 0); add(B.neck, 0, -q.turn * 0.25 * on, 0); add(B.chest, 0.012 * b * on, 0.03 * e * on, 0); add(B.armR, 0.035 * b * on, 0, 0.03 * e * on); add(B.handR, -0.05 * Math.sin(a - 0.6) * on, 0, 0); if (!two) add(B.armL, -0.05 * b * on, 0, 0.03 * e * on); } } else set(B.handR, -0.5); if (st.slide || !g) two = 0; }
  // a rest in a string: wound up, low, and waiting for the word
  Z.beat = damp(Z.beat || 0, st.beat && !st.act && C ? 1 : 0, 13, dt); if (Z.beat > 0.02 && !FT.fk && st.ground !== false && st.bow == null) { const w = Z.beat * 0.8; mixTo({ hips: [-0.06, -0.22, 0], spine: [-0.12, -0.2, 0], chest: [-0.06, -0.4, 0], head: [0.14, 0.75, 0], armR: [0.3, 0, 0.95], foreR: [1.15], handR: [-0.75], armL: [0.75, 0, -0.3], foreL: [0.95] }, w); HP[1] -= 0.07 * w; if (still) footMix([0.26, 0.06], [-0.28, 0.08], w * (1 - walk)); }
  // a parry: the blade goes up across you to meet it; and if something was there, the shock of that runs back down the arm
  const met = st.turned > 0 && !st.act ? st.turned : 0, up_ = st.parry != null && !st.act; WIELD.R = WIELD.L = null;
  if (up_ || met) { const sh = F.hold.L && /shield|buckler|tower/.test(F.hold.L.userData && F.hold.L.userData.kind || ""); if (up_ && !Z.parrying || !Z.parryK) Z.parryK = guard.choose(st.hold, sh, F.threat, Z.parryK); const q = guard.parry(Z.parryK, up_ ? st.parry : 1, up_ ? 0 : met, st.hold, still && !FT.fk && st.ground !== false); WIELD.R = q.R; WIELD.L = q.L; if (q.L) two = 0; k = up_ ? 34 : 30; } Z.parrying = up_;
  if (st.guard) { mixTo({ armR: [0.95, 0, -0.35], foreR: [1.1], handR: [-0.4], armL: [1.05, 0, 0.25], foreL: [1.2], chest: [-0.05, -0.2, 0] }, 0.9); two = 0; }
  if (st.aiming && st.hold !== "bow") { mixTo({ armL: [1.5 + st.aim * 0.8, 0, -0.1], foreL: [0.15], handL: [0.6], chest: [0.1 * st.aim, -0.3, 0], armR: [0.25, 0, 0.45], foreR: [1.3] }, 0.88); if (still && !FT.fk) footMix([0.24, 0.03], [-0.2, 0.06], 0.9); two = 0; }
  if (st.bow != null) { const a = st.aim || 0, d = st.bow, j = d > 0.96 ? Math.sin(t * 24) * 0.012 : 0; mixTo({ armL: [1.55 + a + j, 0, -0.75], foreL: [0.06], handL: [0], armR: [1.5 + a, 0, 0.75 + d * 0.35], foreR: [1.5 + d * 0.75], chest: [a * 0.25 + d * 0.05, -0.85, 0], head: [a * 0.45, 0.75, 0], spine: [0.04 * d, -0.2] }, 0.95); if (still && !FT.fk) { footMix([0.26, 0.05], [-0.22, 0.09], 0.95); HP[1] -= 0.04 * d; } k = 19; }
  if (st.charge > 0) { const w = smooth(0, 0.22, st.charge), q = st.charge, j = Math.sin(t * 38) * 0.014 * q; mixTo({ armR: [-0.7 - q * 0.3, 0, 0.75], foreR: [1.15], handR: [-1.0 + j], armL: [1.35, 0, -0.05], foreL: [0.3], chest: [-0.12 + j, -0.75, 0], spine: [-0.3, -0.28], head: [0.35, 0.75] }, w); two = 0; if (st.ground) { FT.fk = false; footMix([0.42, 0.05], [-0.4, 0.08], w); HP[1] -= (0.24 + q * 0.1) * w; HP[2] += 0.06 * w; } else mixTo({ legL: [1.25, 0, -0.1], shinL: [-1.5], legR: [0.5, 0, 0.12], shinR: [-1.6] }, w); HP[0] += j * 0.5; k = 18; }
  if (st.dash) { FT.fk = true; mixTo({ hips: [-0.8, 0, 0], armR: [2.35, 0, 0.1], foreR: [0.05], handR: [-1.5], armL: [-0.85, 0, -0.5], foreL: [0.25], legL: [0.55], shinL: [-1.1], legR: [-0.5], shinR: [-0.25], footR: [-0.7], footL: [-0.4], head: [0.6], chest: [0, 0.45] }, 0.97); two = 0; k = 26; }
  /* the short dash: thrown the way it goes, everything else left behind for a moment; and if something was coming, turned round what was coming */
  if (st.step) {
    const { u, x, z } = st.step, w = smooth(0, 0.14, u) * (1 - smooth(0.62, 1, u)), s = 1 - smooth(0, 0.5, u) * 0.5, L = x < 0 ? 1 : 0.35, R = x > 0 ? 1 : 0.35, back = Math.max(0, -z), on = Math.max(0, z), ax = Math.abs(x); FT.fk = true;
    mixTo({ hips: [-0.62 * on * s + 0.42 * back, -x * 0.35, -x * 0.68 * s], spine: [-0.16 * on + 0.08 * back, x * 0.18, x * 0.1], chest: [-0.08, x * 0.22, x * 0.14], neck: [0.12 * on], head: [0.4 * on - 0.22 * back, x * 0.1, x * 0.32],
      armL: [-1.0 * on + 0.9 * back + 0.2 * ax, 0, -0.42 - 0.7 * Math.max(0, x)], armR: [-1.15 * on + 0.75 * back + 0.2 * ax, 0, 0.42 + 0.7 * Math.max(0, -x)], foreL: [0.5], foreR: [0.4], handR: [-0.7],
      legL: [1.05 * on * (ax > 0.5 ? L : 1) - 0.55 * back + 0.35 * ax, 0, -0.1 - 0.62 * Math.max(0, -x) + 0.25 * Math.max(0, x)], shinL: [-1.15 * on - 0.35 * back - 0.6 * ax * (1.35 - L)], legR: [-0.72 * on * (ax > 0.5 ? R : 1) + 0.6 * back + 0.35 * ax, 0, 0.1 + 0.62 * Math.max(0, x) - 0.25 * Math.max(0, -x)], shinR: [-0.45 * on - 0.7 * back - 0.6 * ax * (1.35 - R)], footL: [-0.15], footR: [-0.55 * on] }, w); HP[1] -= (st.ground ? 0.2 : 0.02) * w; two *= 1 - w; k = 30;
  }
  // and the way it is got out of: a hint of one in every dash, the whole of it when there was something to get out of (guard.js)
  if (st.step && !Z.dashing) Z.dashK = guard.evade(null, st.step, Z.dashK, false); Z.dashing = !!st.step; if (st.dodge != null && !Z.dodging) Z.dodgeK = guard.evade(F.threat, st.step, Z.dodgeK, true); Z.dodging = st.dodge != null; const wayX = st.step ? (Z.wayX = st.step.x) : Z.wayX || 0;
  if (st.dodge != null) { FT.fk = FT.fk || Z.dodgeK === "whirl" || Z.dodgeK === "hop"; guard.dodge(Z.dodgeK, st.dodge, 1, wayX); two *= 1 - smooth(0, 0.1, st.dodge) * (1 - smooth(0.72, 1, st.dodge)); k = 34; } else if (st.step && !guard.spins(Z.dashK)) guard.dodge(Z.dashK, st.step.u, 0.55, wayX);
  if (st.skid > 0 && !FT.fk && !st.step) { const w = smooth(0, 0.55, st.skid); mixTo({ hips: [0.24, -0.32, 0], spine: [-0.18, 0.12], chest: [-0.06, 0.18], head: [-0.02, 0.05], armL: [0.95, 0, -0.85], foreL: [0.5], armR: [-0.35, 0, 0.85], foreR: [0.55] }, w); footMix([0.4, 0.09, 0, 0.3], [-0.16, 0.12], w); HP[1] -= 0.15 * w; HP[2] += 0.07 * w; k = 22; }
  if (st.act && SWINGS[st.act.k]) {
    const W = (OWN[st.hold] && OWN[st.hold][st.act.k]) || SWINGS[st.act.k], u = st.act.t, set = FE && !FT.fk && FE !== FEET.drift ? (FE.on ? smooth(FE.on - 0.12, FE.on + 0.06, u) : 1) : 0, ground = (still || set > 0.5) && !FT.fk; swing(W, u, ground, set > 0 ? { F: FE, m: (st.act.m || 0) / (F.scale || 1), v: st.speed || 0, w: set } : null); if (set > 0) { const at = FE.to ? lerp(FE.from, FE.to, 0.6) : FE.on || 0.42; if (Z.trod < at && u >= at) F.footfall = W[1].feet && W[1].feet[0][0] > W[1].feet[1][0] ? -1 : 1; } Z.trod = u; if (st.act.k === "spin" || st.act.k === "sweep") add(B.hips, 0, smooth(0.22, 0.62, u) * TAU, 0); if (st.act.k === "sweep" && ground) HP[1] -= 0.3 * smooth(0, 0.25, u) * (1 - smooth(0.7, 1, u)); if (st.act.k === "plunge") { if (!st.ground) mixTo({ legL: [0.95, 0, -0.15], shinL: [-1.5], legR: [0.35, 0, 0.15], shinR: [-1.65], footL: [-0.4], footR: [-0.4] }, smooth(0, 0.28, u)); else HP[1] -= 0.26 * smooth(0.4, 0.47, u) * (1 - smooth(0.7, 1, u)); } else if (st.act.k !== "cast" && st.act.k !== "inward" && ground) add(B.hips, 0, 0, 0); two = TWO[st.hold] != null && st.act.k !== "cast" ? 1 : 0; k = u < 0.33 ? 20 : u < 0.6 ? 48 : 22; kl = ground ? (st.act.m > 0.2 ? 55 : 24) : kl;
  } else if (!C && !st.hold) two = 0;
  if (man) manner.lend(man, st, { t, run, walk, fk: FT.fk });
  { const w = borrow(st); if (w > 0) { for (const h of REACH) if (h.s < 0 === (HAND.L > 0)) h.w *= 1 - w; } if (w > 0) { two *= 1 - w; k = Math.max(k, 17); } }
  /* hit: the back and the arms are flesh.js's, from which way and where it came; here the knees give, a hand goes to the place, and the feet go wherever will stop the fall */
  { const up = st.dead == null && st.ground !== false, feet_ = up && still && !FT.fk && !st.sit && !st.slide && !st.swim, q = up ? st.stagger || 0 : 0; if (q > 0 && !FT.fk) { HP[1] -= 0.07 * q; k = Math.max(k, 24); }
    const p = flesh.poise(F, st, dt, feet_); Z.poised = p ? 1 : 0; if (p && !FT.fk) { HP[0] += p.x; HP[2] += p.z; HP[1] -= Math.min(0.1, Math.hypot(p.x - (p.L[0] + p.R[0]) / 2, p.z - (p.L[1] + p.R[1]) / 2) * 0.22); add(B.hips, p.z * 0.35, 0, -p.x * 0.35); FT.L[0] -= p.L[1]; FT.L[1] -= p.L[0]; FT.L[2] += p.L[2]; FT.R[0] -= p.R[1]; FT.R[1] += p.R[0]; FT.R[2] += p.R[2]; k = Math.max(k, 24); kl = Math.max(kl, 40); }
    if (up && !st.act && !st.climb && !st.swim && !st.guard && st.bow == null && !st.aiming) { const c = flesh.clutch(F, dt, !!C, !P && !st.talk); if (c && !(c.s < 0 && two > 0.3)) REACH.push({ s: c.s, b: 2, p: [c.x, c.y, c.z], pole: [0.8 * c.s, -0.6, 0.45], w: c.w }); } }
  /* The mind: what goes on whatever the body is busy with, added after everything else. */
  if (st.dead == null) {
    const calm = 1 - walk * 0.6, ti = Z.tired, up = 0.014 + ti * 0.05, cold = st.cold || 0, wary = st.wary || 0, won = st.wonder || 0, shade = (st.shade || 0) * (1 - run), limp = (st.limp || 0) * walk, sg = st.sigh ? Math.sin((1 - st.sigh) * Math.PI) : 0;
    also(B.chest, br * up); also(B.neck, -br * up * 0.5); also(B.armL, 0, 0, -br * up * 0.7); also(B.armR, 0, 0, br * up * 0.7); if (ti > 0.35 && still && !st.act) also(B.spine, -0.16 * (ti - 0.35));
    if (cold > 0.02) { const sh = (Math.sin(t * 41) + Math.sin(t * 57 + 1)) * 0.009 * cold; also(B.spine, -0.1 * cold); also(B.chest, -0.08 * cold + sh, sh); also(B.head, -0.05 * cold, sh * 2); also(B.armL, sh * 2, 0, 0.08 * cold); also(B.armR, -sh * 2, 0, -0.08 * cold); }
    if (wary > 0.02) { also(B.spine, -0.09 * wary); also(B.chest, -0.05 * wary); also(B.head, 0.1 * wary, still ? Math.sin(t * 0.85) * Math.sin(t * 0.31) * (C ? 0.16 : 0.55) * wary : 0); HP[1] -= 0.035 * wary * calm; }
    if (won > 0.02 && !st.act) { also(B.chest, 0.09 * won); also(B.neck, 0.1 * won); also(B.head, 0.24 * won); } if (sg > 0) { also(B.chest, 0.13 * Math.sin((1 - st.sigh) * TAU)); also(B.head, -0.16 * sg); also(B.spine, -0.05 * sg); }
    if (limp > 0.02) { const d = Math.max(0, -c1) * limp; HP[1] -= 0.045 * d; also(B.spine, -0.12 * limp, 0, 0.13 * d); also(B.chest, -0.06 * limp); also(B.head, 0.1 * limp); } if (shade > 0.02) { mixTo({ armL: [2.15, 0, -0.35], foreL: [2.15], handL: [0, 0, 0.3] }, shade); also(B.head, -0.06 * shade); }
    if (st.lookY || st.lookX) { const y = clamp(st.lookY || 0, -1.25, 1.25); Z.ly = damp(Z.ly || 0, y, 7, dt); Z.lx = damp(Z.lx || 0, clamp(st.lookX || 0, -0.9, 0.9), 7, dt); } else { Z.ly = damp(Z.ly || 0, 0, 5, dt); Z.lx = damp(Z.lx || 0, 0, 5, dt); } also(B.head, Z.lx * 0.45, Z.ly * 0.5); also(B.neck, Z.lx * 0.15, Z.ly * 0.16); also(B.chest, 0, Z.ly * 0.16);
    also(B.head, 0.012 * Math.sin(t * 0.83) * calm, 0.05 * Math.sin(t * 0.37 + F.scale * 5) * calm, 0.015 * Math.sin(t * 0.53) * calm);
  }
  Z.lean = damp(Z.lean, clamp(Z.turn, -1, 1) * run * 0.26, 6, dt); T[2] += Z.lean; also(B.chest, 0, 0, -Z.lean * 0.3); also(B.head, 0, -Z.turn * 0.12 * walk, -Z.lean * 0.4);
  // thick arms hang off a thick body, not through it
  { const w = Math.max(0, (F.look && F.look.build) || 0) * 0.13 * (st.act || Z.two > 0.3 ? 0.35 : 1); also(B.armL, 0, 0, -w); also(B.armR, 0, 0, w); }
  if (!FT.fk) { HP[1] += Z.sq; if (Z.sq < -0.02) { add(B.spine, Z.sq * 1.1); add(B.armL, 0, 0, Z.sq * 1.6); add(B.armR, 0, 0, -Z.sq * 1.6); } leg(B.legL, B.shinL, B.footL, FT.L, -1); leg(B.legR, B.shinR, B.footR, FT.R, 1); }

  /* is this another thing than it was doing a frame ago? Then the body is put where the new one wants it, and what was left of the old is left to Settle */
  const mode = (st.act ? 1 : 0) | (st.aiming ? 2 : 0) | (st.bow != null ? 4 : 0) | (st.charge > 0 ? 8 : 0) | (st.dash ? 16 : 0) | (st.slide ? 32 : 0) | (st.ground ? 64 : 0) | (st.climb ? 128 : 0) | (st.mantle ? 256 : 0) | (st.swim ? 512 : 0) | (st.sit ? 1024 : 0) | (st.wings != null ? 2048 : 0) | (st.glide ? 4096 : 0) | (st.hang ? 8192 : 0) | (st.crouch ? 16384 : 0) | (st.dead != null ? 32768 : 0) | (st.guard ? 65536 : 0) | (st.work ? 131072 : 0) | (st.step ? 262144 : 0) | (st.dodge != null ? 524288 : 0) | (st.ride ? 1048576 : 0) | (st.parry != null ? 4194304 : 0) | (st.turned > 0.9 && !st.act ? 8388608 : 0) | (st.roll != null ? 2097152 : 0), ak = st.act ? st.act.k : "", at = st.act ? st.act.t : 0;
  const other = Z.mode != null && (mode !== Z.mode || ak !== Z.ak || at < Z.at - 0.02 || st.hold !== Z.held || (P || null) !== Z.pose); Z.mode = mode; Z.ak = ak; Z.at = at; Z.held = st.hold; Z.pose = P || null;
  if (other) { for (let i = 0; i < 51; i++) Z.cur[i] = T[i]; for (let c = 0; c < 3; c++) Z.hp[c] = HP[c]; }
  /* chase it */
  const e = 1 - Math.exp(-k * dt), el = 1 - Math.exp(-(FT.fk ? k : Math.max(kl, k)) * dt), spin = st.act && (st.act.k === "spin" || st.act.k === "sweep") || st.dodge != null && guard.spins(Z.dodgeK);
  for (let i = 0; i < 17; i++) { const o = i * 3, b = F.bones[i].rotation, q = i > 10 ? el : e; for (let c = 0; c < 3; c++) Z.cur[o + c] = spin && i === 0 && c === 1 ? T[1] : Z.cur[o + c] + (T[o + c] - Z.cur[o + c]) * q; if (i === 12 || i === 15) Z.cur[o] = Math.min(-0.01, Z.cur[o]); b.set(Z.cur[o], Z.cur[o + 1], Z.cur[o + 2]); }
  if (!spin && Math.abs(Z.cur[1]) > 3.2) Z.cur[1] -= Math.sign(Z.cur[1]) * TAU;
  for (let c = 0; c < 3; c++) Z.hp[c] += (HP[c] - Z.hp[c]) * (c === 1 ? el : e); const r = F.bones[0].userData.rest; F.bones[0].position.set(r.x + Z.hp[0], r.y + Z.hp[1], r.z + Z.hp[2]);
  /* perform it, then stand on what is there */
  choose(F, st, Z, v, walk, run, P, dt); WANT.L *= 1 - HAND.L; WANT.R *= 1 - HAND.R; if (st.shade) WANT.L *= 1 - clamp(st.shade * 1.4, 0, 1) * (1 - run); if (Z.poised) WANT.legs = 0; const cut = perform(F, st, Z, dt) || other || Z.ice; Z.ice = false;
  { const on = st.ground !== false && !st.swim && !st.climb && !st.mantle && !st.slide && st.dead == null && !st.sit && st.gl != null && !flesh.walks(F) ? 1 : 0, g = 1 - Math.exp(-16 * dt); Z.gl = (Z.gl || 0) + ((on ? clamp(st.gl, -0.34, 0.34) : 0) - (Z.gl || 0)) * g; Z.gr = (Z.gr || 0) + ((on ? clamp(st.gr, -0.34, 0.34) : 0) - (Z.gr || 0)) * g; Z.tilt = damp(Z.tilt || 0, on ? clamp(st.tilt || 0, -0.5, 0.5) : 0, 10, dt); const low = Math.min(Z.gl, Z.gr, 0); if (Math.abs(Z.gl) + Math.abs(Z.gr) + Math.abs(Z.tilt) > 0.012) { F.bones[0].position.y += low; plant(F, B.legL, B.shinL, B.footL, Z.gl - low, Z.tilt); plant(F, B.legR, B.shinR, B.footR, Z.gr - low, Z.tilt); } }
  /* along on your backside: the body lies to the slope, and both heels are on it, whatever the slope and whoever's legs they are */
  { Z.rise = damp(Z.rise || 0, st.slide ? clamp(st.rise || 0, -0.6, 0.6) : 0, 12, dt); Z.seat = damp(Z.seat || 0, st.slide ? 1 : 0, 18, dt); if (Z.seat > 0.02 && FT.fk && st.slide) { q5.setFromEuler(eu.set(Math.atan(Z.rise), 0, 0)); F.bones[0].quaternion.premultiply(q5); seat(F, B.legR, B.shinR, B.footR, 0.085, Z.rise, Z.seat); seat(F, B.legL, B.shinL, B.footL, 0.13, Z.rise, Z.seat); } }
  reachFor(F); wield(F, 8, WIELD.R); wield(F, 5, WIELD.L);
  Z.two = damp(Z.two, two, 14, dt); if (Z.two > 0.02 && TWO[st.hold] != null) { Z.along = damp(Z.along == null ? TWO[st.hold] : Z.along, st.act ? Math.max(TWO[st.hold], -0.14) : TWO[st.hold], 16, dt); secondHand(F, Z.along, Z.two); }
  { const p = F.bones[0].position, S = Z.settle || (Z.settle = new Settle(17, { far: 0.75, each: { 0: 3, 8: 1.3, 9: 1.3, 10: 1.3 } })), h = Z.hq || (Z.hq = { x: p.x, y: p.y, z: p.z, ox: 0, oy: 0, oz: 0 }); if (dt > 0.25 || !S.live) h.ox = h.oy = h.oz = 0; else if (cut) { h.ox = h.x - p.x; h.oy = h.y - p.y; h.oz = h.z - p.z; } const secs = st.act || st.dash || st.step || st.dodge != null || st.stagger > 0.6 ? 0.13 : other ? (P && manner.LAST[st.pose] || Z.idled ? 0.5 : 0.24) : Math.max(0.13, WANT.quick * 1.6), q = Math.exp(-dt * 6 / secs); S.run(F.bones, dt, cut, secs); Z.idled = !!P && !!manner.LAST[st.pose]; h.ox *= q; h.oy *= q; h.oz *= q; h.x = p.x += h.ox; h.y = p.y += h.oy; h.z = p.z += h.oz; }
  /* and then it is a body. Whoever has a tail or wings to put on after this (beasts.js) has it done when they are on */
  st.off = FT.fk; if (!F.sculpt) flesh.run(F, st, dt);
  /* which way is down, for whatever hangs from the back and the head */
  vU.set(0, 1, 0); qa.copy(F.bones[0].quaternion).multiply(F.bones[1].quaternion).multiply(F.bones[2].quaternion); vU.applyQuaternion(qa); let lay = clamp(Math.atan2(vU.z, vU.y), -1.25, 0.7), roll = clamp(-Math.atan2(vU.x, vU.y), -0.8, 0.8); vU.set(0, 1, 0); qa.multiply(F.bones[3].quaternion).multiply(F.bones[4].quaternion); vU.applyQuaternion(qa); let nod = clamp(Math.atan2(vU.z, vU.y), -1.2, 0.9); if (st.dead != null || flesh.fallen(F)) { lay = Z.lay = damp(Z.lay || 0, lay, 10, dt); roll = Z.rolled = damp(Z.rolled || 0, roll, 10, dt); nod = Z.nod = damp(Z.nod || 0, nod, 10, dt); } else { Z.lay = lay; Z.rolled = roll; Z.nod = nod; } // head over heels, down goes from one side to the other all at once
  { const h = Math.min(dt, 0.03), want = clamp(-Z.turn * 0.3 * (0.4 + run) - (st.side || 0) * 0.12 * walk, -0.6, 0.6) + Math.sin(t * 1.7) * 0.02 * (1 + (st.wind || 0)); Z.swayV += ((want - Z.sway) * 60 - Z.swayV * 7) * h; Z.sway += Z.swayV * h; }
  /* cloth and hair: three pendulums that want to hang, pushed by going fast and by the wind */
  const push = clamp(sp * 0.1 + Z.acc * 0.012 + (st.ground ? 0 : -(st.vy || 0) * 0.09) + (st.glide ? 0.55 : 0), -0.1, st.glide ? 1.5 : 1.25) + 0.05 + (st.wind || 0) * 0.07 * (1 + Math.sin(t * 2.1)); for (let i = 0; i < 3; i++) { const want = push * [0.85, 0.35, 0.22][i] + Math.sin(t * (4 + sp * 0.8) - i * 1.1) * (0.02 + sp * 0.006); Z.capeV[i] += ((want - Z.cape[i]) * 70 - Z.capeV[i] * 9) * Math.min(dt, 0.033); Z.cape[i] += Z.capeV[i] * Math.min(dt, 0.033); F.bones[17 + i].rotation.set(-Math.max(-0.05, Z.cape[i]) - (i === 0 ? lay * 0.85 : 0), 0, (i === 0 ? -roll * 0.8 : 0) + Z.sway * [0.5, 0.45, 0.35][i]); }
  // the cloak opened: stiff, wide, swept back, beating a little at the tips
  { const w = Z.wing = damp(Z.wing || 0, st.wings != null ? 1 : st.glide ? 0.55 : 0, 9, dt); for (let i = 0; i < 3; i++) { const b = F.bones[17 + i], q = i === 0 ? 1 + w * 2.1 : 1 + w * 0.22; b.scale.set(q, 1, 1); if (w > 0.02 && st.wings != null) b.rotation.x += ((i ? 0.06 : -0.12) + Math.sin(t * 9 - i) * 0.03 - b.rotation.x) * w; } }
  if (F.cape) flow(F, st, dt, Z.wing);
  F.bones[20].rotation.set(-Z.cape[0] * 0.55 - nod * 0.75, 0, -s1 * 0.07 * walk + Z.lean + Z.sway * 0.6); F.bones[21].rotation.set(-Z.cape[1] * 0.8, 0, -s1 * 0.12 * walk + Z.sway * 0.8);
  /* the face lives */
  F.blink -= dt; if (F.blink < 0) F.blink = 2 + Math.random() * 4; const mood = st.dead != null ? 1 : st.stagger > 0.3 || st.limp > 0.75 && Math.sin(t * 0.8) > 0.4 ? 4 : F.blink < 0.11 ? 1 : st.talk && Math.sin(t * 11) > 0 || man && man.gape ? 5 : st.act || st.charge > 0 || st.dash ? 3 : st.happy || st.wonder > 0.35 || P && manner.GLAD[st.pose] ? 2 : 0; F.setMood(mood);
}
const NOBODY = { f: 0, m: 1, k: 0, beat: 0 };
export const POSE_NAMES = Object.keys(POSES);
