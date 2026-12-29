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
import { climbRate } from "./anim/hold.js";
import { B } from "./people.js"; import { flow } from "./cape.js"; import { flow as drape } from "./drape.js"; import { going, blowing, swing as hairSwing } from "./hair.js"; import * as manner from "./manner.js"; import { mannerOf, HAND as REACH } from "./manner.js";
import { load as loadMoves, clip, sample } from "./moves.js"; import { Settle } from "./inertia.js"; import * as flesh from "./flesh.js"; import * as guard from "./guard.js"; import { string as stringOf, isShot } from "./archery.js"; import { clamp, damp, lerp, smooth, TAU } from "./util.js"; import { FEET, BLOWS } from "./combos.js"; import { STYLES, SPECIAL } from "./styles.js";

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
  /* a bow's quick ones (archery.js): only the back, the hips and the feet are here. Both arms are archer()'s, which puts one hand on the bow and the other on the string */
  snap: [{ chest: [0.04, -0.7, 0], spine: [0.02, -0.2], head: [0, 0.8], feet: [[0.2, 0.08], [-0.18, 0.1]] }, { chest: [-0.02, -0.85, 0], spine: [0, -0.24], head: [0, 0.95], feet: [[0.26, 0.06], [-0.22, 0.1]] }, { chest: [0.06, -0.62, 0], spine: [0.04, -0.16], head: [0.02, 0.7], feet: [[0.24, 0.07], [-0.2, 0.1]] }],
  snap2: [{ chest: [0.08, -0.5, 0.08], spine: [0.04, -0.1, 0.05], head: [-0.04, 0.55], feet: [[-0.14, 0.1], [0.2, 0.08]] }, { chest: [0, -0.72, 0.12], spine: [0, -0.18, 0.06], head: [0, 0.8, -0.1], feet: [[-0.2, 0.1], [0.28, 0.07]] }, { chest: [0.06, -0.5, 0.06], spine: [0.02, -0.1], head: [0, 0.55], feet: [[-0.18, 0.1], [0.24, 0.08]] }],
  twin: [{ chest: [0.1, -0.8, -0.1], spine: [0.08, -0.24], head: [-0.06, 0.9], feet: [[0.24, 0.1], [-0.26, 0.12]] }, { chest: [-0.08, -0.95, -0.14], spine: [-0.06, -0.28], head: [0.08, 1.08, 0.1], feet: [[0.34, 0.08], [-0.3, 0.12]] }, { chest: [0.12, -0.6, 0], spine: [0.08, -0.14], head: [0, 0.65], feet: [[0.3, 0.09], [-0.26, 0.12]] }],
  volley: [{ hips: [0, -0.2], chest: [0.24, -0.7, -0.2], spine: [0.18, -0.24, -0.1], head: [-0.2, 0.95], feet: [[0.26, 0.14], [-0.34, 0.14]] }, { hips: [0, -0.24], chest: [-0.06, -0.95, -0.28], spine: [-0.08, -0.3, -0.12], head: [0.08, 1.2, 0.2], feet: [[0.44, 0.12], [-0.38, 0.14]] }, { chest: [0.2, -0.45, 0], spine: [0.12, -0.12], head: [-0.06, 0.5], feet: [[0.38, 0.12], [-0.32, 0.14]] }],
  pin: [{ chest: [0.12, -0.92, 0], spine: [0.06, -0.3], head: [-0.06, 1.12], feet: [[0.3, 0.05], [-0.3, 0.1]] }, { chest: [0.02, -1.0, 0], spine: [0, -0.32], head: [0.02, 1.2], feet: [[0.34, 0.04], [-0.34, 0.1]] }, { chest: [0.1, -0.78, 0], spine: [0.08, -0.22], head: [0, 0.9], feet: [[0.32, 0.05], [-0.32, 0.1]] }],
  passing: [{ hips: [-0.12, -0.5], chest: [-0.1, -0.7, 0.2], spine: [-0.14, -0.3, 0.1], head: [0.14, 1.2], feet: [[0.34, 0.16], [-0.34, 0.16]] }, { hips: [-0.08, -0.35], chest: [-0.12, -0.85, 0.24], spine: [-0.12, -0.3, 0.12], head: [0.14, 1.2, -0.16], feet: [[0.42, 0.16], [-0.4, 0.16]] }, { chest: [0.04, -0.6, 0.08], spine: [0, -0.16], head: [0.02, 0.7], feet: [[0.34, 0.12], [-0.3, 0.14]] }],
  low: [{ chest: [-0.12, -0.6, 0], spine: [-0.1, -0.2], head: [0.14, 0.7] }, { chest: [-0.2, -0.75, 0], spine: [-0.14, -0.24], head: [0.24, 0.85] }, { chest: [-0.06, -0.5, 0], spine: [-0.06, -0.14], head: [0.1, 0.55] }],
  running: [{ chest: [0.02, -0.6, 0.06], spine: [-0.04, -0.22], head: [0.04, 0.75] }, { chest: [-0.04, -0.82, 0.08], spine: [-0.08, -0.26], head: [0.1, 0.98] }, { chest: [0.02, -0.5, 0], spine: [-0.02, -0.14], head: [0.04, 0.55] }],
  rising: [{ chest: [-0.24, -0.6, 0], spine: [-0.34, -0.2], head: [0.42, 0.75], feet: [[0.24, 0.1], [-0.28, 0.12]] }, { chest: [0.26, -0.8, 0], spine: [0.16, -0.22], head: [0.1, 0.95], feet: [[0.28, 0.08], [-0.24, 0.12]] }, { chest: [0.3, -0.5, 0], spine: [0.16, -0.14], head: [0.06, 0.6], feet: [[0.24, 0.08], [-0.2, 0.12]] }],
  hail: [{ chest: [0.12, -0.6, 0.1], spine: [0.1, -0.2], head: [-0.06, 0.75], legL: [0.95, 0, -0.1], shinL: [-1.4], legR: [0.2, 0, 0.14], shinR: [-1.1] }, { chest: [-0.12, -0.82, 0.14], spine: [-0.1, -0.24], head: [0.16, 0.95], legL: [0.6, 0, -0.12], shinL: [-0.8], legR: [-0.35, 0, 0.16], shinR: [-0.9] }, { chest: [0.02, -0.5, 0], spine: [0, -0.14], head: [0.04, 0.6], legL: [0.5, 0, -0.1], shinL: [-0.9], legR: [0, 0, 0.14], shinR: [-0.7] }],
  stoop: [{ hips: [-0.5], chest: [-0.35, -0.4, 0], spine: [-0.35], head: [0.3, 0.45], legL: [1.5, 0, -0.2], shinL: [-1.9], legR: [1.3, 0, 0.2], shinR: [-1.9] }, { hips: [-0.75], chest: [-0.5, -0.5, 0], spine: [-0.45], head: [0.35, 0.5], legL: [0.7, 0, -0.35], shinL: [-1.0], legR: [0.4, 0, 0.35], shinR: [-1.2] }, { hips: [0.1], chest: [0.2, -0.3, 0], spine: [0.12], head: [-0.1, 0.35], legL: [0.8, 0, -0.2], shinL: [-1.4], legR: [0.2, 0, 0.2], shinR: [-1.1] }],
  claw: [{ armR: [2.2, 0, 0.9], foreR: [0.9], chest: [0.12, -0.6, 0], armL: [0.9, 0, -0.5], foreL: [0.9], ...S1 }, { armR: [1.3, 0, -0.1], foreR: [0.25], chest: [-0.28, 0.4, 0], armL: [0.2, 0, -0.6], foreL: [0.7], ...S2 }, { armR: [0.4, 0, -0.5], foreR: [0.4], chest: [-0.34, 0.7, 0], armL: [0, 0, -0.6], foreL: [0.6], ...S3 }],
  slam: [{ armR: [2.9, 0, 0.5], foreR: [0.6], armL: [2.9, 0, -0.5], foreL: [0.6], chest: [0.35], spine: [0.2], ...S1 }, { armR: [1.2, 0, 0.1], foreR: [0.1], armL: [1.2, 0, -0.1], foreL: [0.1], chest: [-0.5], spine: [-0.4], ...S2 }, { armR: [0.8, 0, 0.1], foreR: [0.2], armL: [0.8, 0, -0.1], foreL: [0.2], chest: [-0.5], spine: [-0.4], ...S2 }]
};
/* and the specials, which are their own whatever is in the hand */
for (const k in SPECIAL) if (!SWINGS[k]) SWINGS[k] = SPECIAL[k];
const styled = (st) => STYLES[st.arm || st.hold || (st.bare ? "fists" : "")] || null, cutsOf = (st, k) => { const s = styled(st); return (s && s[k]) || SWINGS[k]; /* these, for whoever has nothing in the hand and is no person */ }, carryOf = (st) => { const s = styled(st); return (st.hold && s && s.carry) || CARRY[st.hold]; }, stanceOf = (st) => { const s = styled(st); return (s && s.stance) || STANCE[st.hold]; };
const KEYS = {};
/* f: how the feet go under it (FEET), how many metres of step there is in it, by this body's measure, and how fast it is still going. The body's travel is the game's; the foot that pushes stands where it is
   while the body leaves it, the other lands where the body will be, and then the first is brought up. */
function tread(W, u, f, k) {
  const a = W[0].feet, b = W[1].feet, c = W[2].feet, { F, m } = f, lead = b[0][0] > b[1][0] ? 0 : 1, to = F.to || 0.44, q = (u - (F.to ? F.from : 0.2)) / (to - (F.to ? F.from : 0.2)), s = clamp(q, 0, 1), left = m * (0.5 + 0.5 * Math.cos(Math.PI * s)), skid = clamp(f.v * 0.05, 0, 0.26) * (1 - smooth(0.2, 0.7, u)), big = Math.min(1, m), P = [null, null];
  // A plant changes which leg bears the weight without swapping the
  // feet under a stationary body. The rear heel is free to pivot.
  if (F === FEET.plant || F === FEET.root) {
    const drive = smooth(0.18, LAND, u) * (1 - smooth(0.54, 0.92, u));
    const heel = drive * (F === FEET.root ? 0.08 : 0.21);
    for (let i = 0; i < 2; i++) {
      const tip = i === lead ? 0 : heel;
      P[i] = [b[i][0] * 0.78, b[i][1], 0.14 * tip, -tip];
    }
    footMix(P[0], P[1], k);
    HP[0] += (lead ? 1 : -1) * (drive - 0.45) * 0.105 * k;
    HP[1] -= 0.045 * drive * k;
    return lead;
  }
  { const g = smooth(0, 0.6, s), i = lead; P[i] = [lerp(a[i][0] + skid, Math.min(0.64, c[i][0] + left), g), lerp(a[i][1], c[i][1], g), Math.sin(Math.PI * clamp(s / 0.6, 0, 1)) * (0.06 + 0.06 * big), 0.25 * big * Math.sin(Math.PI * clamp(s / 0.6, 0, 1))]; }
  { const g = smooth(0.42, 1.1, q), i = 1 - lead; P[i] = [lerp(Math.max(-0.6, a[i][0] - (m - left)), c[i][0], g), lerp(a[i][1], c[i][1], g), Math.sin(Math.PI * clamp((q - 0.42) / 0.68, 0, 1)) * (0.03 + 0.05 * big), -0.4 * big * smooth(0.1, 0.5, q) * (1 - smooth(0.7, 1.1, q))]; }
  const transfer = smooth(0.08, 0.63, s) - 0.5;
  HP[0] += (lead ? 1 : -1) * transfer * 0.09 * k;
  footMix(P[0], P[1], k); const deep = Math.sin(Math.PI * clamp((u - 0.12) / (F.free + 0.1), 0, 1)); HP[1] -= (0.04 + 0.09 * big) * deep * k; HP[2] -= 0.06 * big * deep * k; return lead;
}
/* One clock for all of a blow, by shares of it and never by seconds, so it is the same blow at half the pace and at twice. -1 is gathered, 0 has landed, 1 has gone through. a: when this part of the body sets off; c: when it gets
 * there. The hips go first and land first, then the back, the shoulders, the arm, and what is in the hand last of all, and all of it is there at LAND. While it is gathered it goes on gathering, a little: held still, a slow blow is a statue. */
export const LAND = 0.42;
function from_(u, a, c, power = 2) {
  if (u < a) return -1 - 0.1 * smooth(a - 0.14, a, u);
  if (u < c) return -1.1 * (1 - Math.pow((u - a) / (c - a), power));
  // Carry the incoming angular speed through contact, then coast past
  // the end pose and settle before the arm is borrowed by the next cut.
  const t = clamp((u - c) / 0.24, 0, 1), slope = 1.1 * power * 0.24 / (c - a);
  return t * (t * (3 - 2 * t) + slope * (1 - t) ** 2)
    + 0.055 * smooth(0.35, 0.86, t) * (1 - smooth(c + 0.21, c + 0.38, u));
}
const WHEN = { hips: [0.21, 0.37], spine: [0.23, 0.385], chest: [0.245, 0.4], neck: [0.25, 0.4], head: [0.25, 0.4], armR: [0.28, 0.415], armL: [0.27, 0.42], foreR: [0.295, 0.42], foreL: [0.28, 0.43], handR: [0.31, 0.425], handL: [0.3, 0.44] }, ANY = [0.28, 0.42];
/** o: { g how much of the gathering is done, w how much of all this there is, was: the pose the last blow left, if this one follows straight on it }. */
function swing(W, u, still, f, o) {
  const g = o.g, out = o.out; if (o.was) for (let i = 0; i < 33; i++) T[i] = lerp(o.was[i], T[i], g); // out of the end of the last one, and not by way of standing on guard
  for (const b in KEYS) delete KEYS[b]; for (const b in Object.assign(KEYS, W[0], W[1], W[2])) { if (b === "feet") continue; const p = W[0][b] || W[1][b] || W[2][b], q = W[1][b] || p, r = W[2][b] || q, c = WHEN[b] || ANY, s = from_(u, c[0], c[1]), e = s < 0 ? p : r, m = Math.abs(s); KEYS[b] = [0, 1, 2].map((i) => (q[i] || 0) + ((e[i] || 0) - (q[i] || 0)) * m); }
  mixTo(KEYS, u < 0.33 ? g : out); const w = u < 0.33 ? g : out;
  if (f && W[0].feet) { const s = smooth(0.2, 0.42, u), k = w * f.w; tread(W, u, f, (u < 0.33 ? smooth(0, 0.12, u) /* sooner than the arms: a foot has to be down before it can push */ : out) * f.w); HP[2] += (0.07 * g * (1 - s) - 0.15 * s) * k; HP[1] -= (0.05 * g + 0.07 * s) * k; } else if (still && W[0].feet) { const a = W[0].feet, b = W[1].feet, c = W[2].feet, k = w, s = smooth(0.2, 0.42, u), over = clamp(from_(u, 0.28, LAND), 0, 1), m = (i) => [0, 1].map((j) => lerp(lerp(a[i][j] || 0, b[i][j] || 0, s), c[i][j] || 0, over)), lift = Math.sin(Math.PI * clamp((u - 0.2) / 0.22, 0, 1)) * 0.07, lead = b[0][0] > b[1][0] ? 0 : 1, l = m(0), r = m(1); footMix([l[0], l[1], lead ? 0 : lift, 0], [r[0], r[1], lead ? lift : 0, 0], k); HP[2] += (0.07 * g * (1 - s) - 0.15 * s) * k; HP[1] -= (0.05 * g + 0.07 * s) * k; }
  if (W.low) HP[1] -= W.low * w * (1 + 0.6 * clamp(from_(u, 0.24, 0.42) + 1, 0, 1));
}
/* All the way round (degrees at shares of the blow): the back is turned to them early, and it is brought round on to them at the moment it lands, not half a turn before or after. */
// Let the blade pass the target on each damage beat. The hands stay
// extended through the middle turns instead of finishing on the first one.
const spinPath = (beats) => {
  const end = beats.length * 360, last = beats[beats.length - 1];
  return [[0.045, 0], ...beats.map((u, i) => [u, 360 * (i + 1) - 12]),
    [last + 0.13, end + 24], [last + 0.18, end + 24], [1, end]];
};
const ROUND = { spin: [[0.04, 0], [0.42, 345], [0.6, 382], [0.7, 382], [1, 360]], sweep: [[0.04, 0], [0.42, 345], [0.6, 380], [0.7, 380], [1, 360]], whirl: spinPath(BLOWS.whirl.beats), moulinet: spinPath(BLOWS.moulinet.beats) };
/** Through all of the points, and no corners. */
function through(K, u) { const n = K.length - 1; if (u <= K[0][0]) return K[0][1]; if (u >= K[n][0]) return K[n][1]; let i = 0; while (u > K[i + 1][0]) i++; const at = (j) => { const a = K[j - 1], b = K[j], c = K[j + 1]; if (!a || !c) return 0; const p = (b[1] - a[1]) / (b[0] - a[0]), q = (c[1] - b[1]) / (c[0] - b[0]); return p * q <= 0 ? 0 : 2 * p * q / (p + q); }, h = K[i + 1][0] - K[i][0], x = (u - K[i][0]) / h, y = 1 - x; return K[i][1] * (1 + 2 * x) * y * y + K[i + 1][1] * x * x * (3 - 2 * x) + at(i) * h * x * y * y - at(i + 1) * h * x * x * y; }

/* What is in the hand goes along a line that was drawn for it (styles.js: cut and line), and the arm is worked out from that, not the other way about: it is how a point stays on what it is aimed at, and an edge leads. */
const HOLD = { R: { in: 0, yaw: 0, g: 1, v: [0, 0, 0], q: new THREE.Quaternion(), w: 0 }, L: { in: 0, yaw: 0, g: 1, v: [0, 0, 0], q: new THREE.Quaternion(), w: 0 } }, gA = new THREE.Vector3(), gB = new THREE.Vector3(), gC = new THREE.Vector3(), gM = new THREE.Matrix4(), gQ = new THREE.Quaternion(), UPW = new THREE.Vector3(0, 1, 0), RAD = Math.PI / 180;
/** Where along its path p it is: hand and blade each at a place of their own. into: { v: the hand from the shoulder, in arms, q: how what is in it lies }. */
function along_(p, u, m, yaw, into) {
  const v = into.v;
  if (p.arc) {
    const h = from_(u, 0.265, 0.415, 2), b = from_(u, p.drag ? 0.3 : 0.28, LAND, p.drag ? 2.1 : 1.9), a = p.pitch * RAD, r = p.roll * RAD; gC.set(0, -Math.sin(a), -Math.cos(a)); gA.set(-Math.cos(r), -Math.sin(r), 0); gA.addScaledVector(gC, -gA.dot(gC)).normalize();
    const turn = (s) => (s < 0 ? s * p.a : p.stop ? -p.stop * Math.sin(Math.PI * clamp((u - LAND) / 0.2, 0, 1)) * (1 - 0.6 * clamp((u - LAND) / 0.2, 0, 1)) /* the ground has it, and throws it back a hand's breadth */ : s * p.b) * RAD, th = turn(h) * p.k, tb = turn(b), q = Math.abs(h), R = lerp(p.r[1], h < 0 ? p.r[0] : p.r[2], Math.min(1, q)); gB.copy(gC).multiplyScalar(Math.cos(th)).addScaledVector(gA, Math.sin(th)).multiplyScalar(R); v[0] = gB.x + p.off[0]; v[1] = gB.y + p.off[1]; v[2] = gB.z + p.off[2];
    gB.copy(gC).multiplyScalar(Math.cos(tb)).addScaledVector(gA, Math.sin(tb)); gA.multiplyScalar(Math.cos(tb)).addScaledVector(gC, -Math.sin(tb));
  } else {
    // the point is on the line before the arm begins to go out along it
    const h = u < LAND ? from_(u, 0.25, LAND, 1.45) : smooth(0.45, 0.68, u) /* out there for a breath, and back on guard */, b = u < 0.38 ? from_(u, 0.16, 0.36, 1.2) : smooth(0.45, 0.68, u), q = Math.min(1.1, Math.abs(h)), e = h < 0 ? p.h[0] : p.h[2], z = Math.min(1, Math.abs(b)), f = b < 0 ? p.way[0] : p.way[2]; for (let i = 0; i < 3; i++) v[i] = lerp(p.h[1][i], e[i], q); gB.set(lerp(p.way[1][0], f[0], z), lerp(p.way[1][1], f[1], z), lerp(p.way[1][2], f[2], z));
    if (p.round) { const c = Math.PI * 2 * smooth(0.1, 0.36, u), s = p.round * Math.sin(Math.PI * clamp((u - 0.1) / 0.26, 0, 1)); gB.x += s * Math.sin(c); gB.y += s * (Math.cos(c) - 1); } gB.normalize(); gA.set(p.edge[0], p.edge[1], p.edge[2]); gA.addScaledVector(gB, -gA.dot(gB)).normalize();
  }
  if (m < 0) { v[0] = -v[0]; gA.x = -gA.x; gB.x = -gB.x; } if (yaw) { const c = Math.cos(yaw), s = Math.sin(yaw), x = v[0], z = v[2]; v[0] = x * c + z * s; v[2] = z * c - x * s; gA.applyAxisAngle(UPW, yaw); gB.applyAxisAngle(UPW, yaw); }
  gB.negate(); gA.negate(); gC.crossVectors(gA, gB).normalize(); gA.crossVectors(gB, gC); into.q.setFromRotationMatrix(gM.makeBasis(gC, gA, gB)); return into;
}
/** Both hands for this moment of a blow. Whichever follows straight on another sets out from where that one left the hand and how it left the wrist, and otherwise from how it is carried (guide). in: how much is the path's, and the rest the carry's. */
function handle(Z, W, u, yaw, o) {
  for (const s of ["R", "L"]) {
    const p = W[s], H = HOLD[s], K = Z["left" + s] || (Z["left" + s] = { v: [0, 0, 0], h: new THREE.Quaternion(), r: 0, w: 0, v0: [0, 0, 0], h0: new THREE.Quaternion(), r0: 0, on: false, q: new THREE.Quaternion() }); if (!p) { H.w = K.w = 0; continue; }
    const beats = o.beats;
    let pass = u;
    if (beats) {
      const first = beats[0], last = beats[beats.length - 1];
      if (u <= first) pass = u * LAND / first;
      else if (u >= last) pass = LAND + (u - last) * 1.6;
      else {
        const d = (u - first) / (beats[1] - first);
        pass = LAND + 0.015 * Math.sin(TAU * d);
      }
    }
    along_(p, pass, s === "R" ? 1 : -1, yaw, H); if (o.fresh) { K.on = !!o.was && K.w > 0.3; for (let i = 0; i < 3; i++) K.v0[i] = K.v[i]; K.h0.copy(K.h); K.r0 = K.r; K.new = true; } K.q.copy(H.q); H.yaw = yaw; H.g = K.on ? o.g : 1; H.in = K.on ? o.out : Math.min(o.g, o.out); H.w = 1; H.mine = K; K.w = o.out;
  }
}

/* ---------------------------------------------------------------
   How each weapon is carried: [guard at rest, on the move]
   --------------------------------------------------------------- */
const CARRY = {
  sword: [{ armR: [0.5, 0, 0.34], foreR: [1.0], handR: [-0.95, -0.42], armL: [-0.1, 0, -0.42], foreL: [1.15], spine: [-0.06], chest: [-0.03, 0.1, 0], head: [0.06, -0.1] }, { armR: [-0.95, 0, 0.36], foreR: [0.45], handR: [-2.0] } /* low and behind, clear of the legs */],
  greatsword: [{ armR: [0.55, 0, -0.2], foreR: [0.95], handR: [-0.7, 0.32], spine: [-0.07], chest: [-0.03, -0.22, 0], head: [0.07, 0.1] }, { armR: [-0.1, 0, 0.6], foreR: [2.2], handR: [0.7, -0.25, -0.6], chest: [0, -0.1, 0] }],
  /* both hands on it, which is a matter of how near the right one is to you */ spear: [{ armR: [-0.22, 0, 0.3], foreR: [1.52], handR: [-0.96, 0.55], spine: [-0.06], chest: [-0.03, -0.3, 0], head: [0.06, 0.25] }, { armR: [-0.1, 0, 0.3], foreR: [1.36], handR: [-1.0, 0.3], chest: [0, -0.3, 0], head: [0, 0.25] }],
  daggers: [{ armR: [0.35, 0, 0.45], foreR: [1.45], handR: [-1.35], armL: [0.6, 0, -0.35], foreL: [1.35], handL: [-1.4], chest: [-0.08, -0.25, 0], head: [0.05, 0.2] }, { armR: [-0.1, 0, 0.3], foreR: [1.35], handR: [-1.45], armL: [-0.1, 0, -0.3], foreL: [1.35], handL: [-1.45] }],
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
/* A stride turns the hips, and the legs hang from them. A leg solved from the hips goes round with that turn: the foot in front comes down over the line, the one behind is kicked out to the side, and a bent knee points away.
   So going anywhere (GO 0..1), a leg is solved facing the way the body goes, thigh, knee and foot, and only then hung from hips that are turned. Only the gait's own turn (GAIT) is taken out: whoever writes a stance with
   the hips turned has put the feet where they want them. And the hips it is hung from are those there are (NOW), which come after what is asked of them: worked out from what was asked, the turn was taken out a moment
   before it was there, and every foot went outwards on its way back, in a V. */
const NOW = { x: 0, y: 0, z: 0, px: 0, pz: 0 }, HIP = 0.09, EG = new THREE.Euler(), QG = new THREE.Quaternion(), QI = new THREE.Quaternion(); let GAIT = 0, GO = 0;
/** Solve a leg for a foot. The knee's answer is taken on the side a knee has. */
function leg(th, sh, ft, F, side) {
  const y = 0.92 + HP[1] - ANK - F[2], w = NOW.y, f = F[0] + lerp(HP[2], NOW.pz - side * HIP * Math.sin(w), GO), o = F[1] * side - lerp(HP[0], NOW.px, GO), D = clamp(Math.hypot(y, f, o), 0.34, LA + LB - 0.004), k = Math.PI - Math.acos(clamp((LA * LA + LB * LB - D * D) / (2 * LA * LB), -1, 1)), a = Math.atan2(f, Math.max(0.05, y)) + Math.acos(clamp((LA * LA + D * D - LB * LB) / (2 * LA * D), -1, 1));
  const hip = T[B.hips * 3], roll = T[B.hips * 3 + 2]; let out = Math.atan2(o, y), x = a - hip, turn = side * -0.06, z = out - roll;
  if (GO > 0) { // how far out it goes is a matter of where it stands. A leg folded under you is no nearer the ground, and is not to be flung out for it
    out = lerp(out, Math.atan2(o, Math.max(y, 0.74)), GO); QI.setFromEuler(EG.set(NOW.x, w, NOW.z)).invert(); QG.setFromEuler(EG.set(a, side * -0.06, out)).premultiply(QI); EG.setFromQuaternion(QG); x = lerp(x, EG.x, GO); turn = lerp(turn, EG.y, GO); z = lerp(z, EG.z, GO); }
  T[th * 3] = x; T[th * 3 + 1] = turn; T[th * 3 + 2] = z; T[sh * 3] = -Math.max(0.02, k); T[sh * 3 + 1] = T[sh * 3 + 2] = 0; T[ft * 3] = clamp(-(a - k) + F[3], -1.1, 0.9); T[ft * 3 + 1] = (side < 0 ? FT.tl : FT.tr) || 0; T[ft * 3 + 2] = -out * 0.7;
}
const V = () => new THREE.Vector3(), Qn = () => new THREE.Quaternion(), M1x = new THREE.Matrix4(), vT = V(), vS = V(), vD = V(), vE = V(), vP = V(), vU = V(), vL = V(), q5 = Qn(), q6 = Qn(), qi = Qn(), r6 = V(), r7 = V();
/** The left hand round what the right hand holds, `along` it from there. If an arm will not go so far, it takes hold nearer: a hand in the air beside a spear is not holding it. The wrist is turned
 *  so that the haft lies across the palm with the thumb towards the head of it, and then the arm is put where that wrist has to be. */
function secondHand(F, along, w) {
  const b = F.bones; M1x.identity(); for (const i of [8, 9, 10]) { b[i].updateMatrix(); M1x.multiply(b[i].matrix); } const e = M1x.elements; vP.set(0, -0.07, 0).applyMatrix4(M1x); vU.set(e[8], e[9], e[10]).normalize(); vS.copy(b[5].position);
  { const R = b[6].position.length() + b[7].position.length() - 0.01, m = vD.subVectors(vS, vP).dot(vU), out = Math.sqrt(Math.max(0, vD.lengthSq() - m * m)), q = out < R ? Math.sqrt(R * R - out * out) : 0, s = Math.sign(along) || 1; along = clamp(along, m - q, m + q); if (along * s < 0.115) along = 0.115 * s; }
  hP.copy(vP).addScaledVector(vU, along); hU.copy(vU).negate(); arm(b, 5, hP, SECOND, w, 0.06); qW.copy(b[5].quaternion).multiply(b[6].quaternion); vL.set(0, 0, -1).applyQuaternion(qW); const k = smooth(-0.55, 0.25, vL.dot(hU)); hQ.setFromUnitVectors(vL, hU).multiply(qW); if (k < 1) hQ.slerp(qW, 1 - k); /* where the haft goes by the other way round, as it does in the middle of a blow, a wrist does not follow it: it snapped over, and everything waited for it */ arm(b, 5, hP.sub(vL.set(0, -0.07, 0).applyQuaternion(hQ)), SECOND, w, 0); qW.copy(b[5].quaternion).multiply(b[6].quaternion); roll(b, 6, qX.copy(qW).invert().multiply(hQ), w);
}
const SECOND = [-0.6, -1, 0.25], hP = V(), hU = V(), hQ = Qn();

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
/* Writing on the air: the point of what is held goes to a place, and the arm does what it must. The hand keeps close and low and the wrist does the small of it, as anybody's does who has written much; with nothing in it, it is two fingers, and the hand goes itself. */
const PEN = { p: [0, 0, 0], way: [0, 0, -1], w: 0 };
function write(g, st, mixTo) { const sx = 0.17, sy = 1.34, x = g.p[0] - sx, y = g.p[1] - sy, z = g.p[2], l = Math.hypot(x, y, z) || 1, h = clamp(l - g.long, 0.3, 0.56), k = clamp(1.08 - g.long * 0.6, 0.55, 1); PEN.p[0] = sx + x / l * h * k + (1 - k) * 0.05; PEN.p[1] = sy + y / l * h * k - (1 - k) * 0.16; PEN.p[2] = -Math.max(0.24, Math.sqrt(Math.max(0.05, h * h - (PEN.p[0] - sx) ** 2 - (PEN.p[1] - sy) ** 2))); PEN.way = g.long > 0.1 ? [g.p[0] - PEN.p[0], g.p[1] - PEN.p[1], g.p[2] - PEN.p[2]] : [x * 0.4, 0.35, -1]; PEN.w = g.w; WIELD.R = PEN; const t = clamp(x, -0.8, 0.8); mixTo({ chest: [-0.05 + y * 0.12, -t * 0.34, 0], spine: [-0.03, -t * 0.14, 0], head: [clamp(y * 0.35, -0.25, 0.3), -t * 0.3, 0] }, g.w * 0.85); }
function wield(F, o, g) {
  if (!g || !(g.w > 0.01)) return; const b = F.bones, s = o === 8 ? 1 : -1, H = b[0], sink = H.position.y - H.userData.rest.y; for (const i of [0, 1, 2]) b[i].updateMatrix(); hM.multiplyMatrices(b[0].matrix, b[1].matrix).multiply(b[2].matrix); vW.set(...g.p); vW.y = vW.y * (H.userData.rest.y / 0.95) + sink * 0.7; vW.applyMatrix4(hI.copy(hM).invert()); arm(b, o, vW, [0.7 * s, -0.75, 0.35], g.w, 0.02); if (!g.way) return;
  qW.copy(b[0].quaternion).multiply(b[1].quaternion).multiply(b[2].quaternion).multiply(b[o].quaternion).multiply(b[o + 1].quaternion); vL.set(0, 0, -1).applyQuaternion(qW); vD.set(...g.way).normalize(); q5.setFromUnitVectors(vL, vD).multiply(qW); qX.copy(qW).invert().multiply(q5);
  // reckoned from the forearm and not from where the hand was, so that the wrist bends and does not wring; and what roll is left is the forearm's to do, which is what it has two bones for
  roll(b, o + 1, qX, g.w);
}
/** The same for a blow: the hand so many arms from its own shoulder, wherever the back has taken that, and what it holds turned so.
 *  arm() goes the shortest way round from an arm hanging down, and for an arm straight up there is no shortest way: overhead it spun like a drill. So here an elbow is a hinge, with a pin through it (PIN, in the chest's room), and bends about that. */
/* How far round itself an arm may go in this frame. There are places where which way an elbow points, or how an arm is turned, could be anything; it is not to be something else there all at once. The wrist makes up the difference, so the point is still where it was drawn */
let RATE = 1; const PIN = [1, 0.5, -0.3], gX = V(), gY = V(), gZ = V(), gT = Qn(), gU = Qn(), DOWN_ = new THREE.Vector3(0, -1, 0), frame = (x, l, q) => { gY.copy(l).negate(); gZ.crossVectors(x, gY); return q.setFromRotationMatrix(gM.makeBasis(x, gY, gZ)); }, twist_ = (q, r) => q.set(0, Math.sin(r / 2), 0, Math.cos(r / 2));
function guide(F, o, H) {
  if (!(H.w > 0)) return; const b = F.bones, K = H.mine, m = o === 8 ? 1 : -1, long = b[o + 1].position.length() + b[o + 2].position.length(); gU.copy(b[0].quaternion).multiply(b[1].quaternion).multiply(b[2].quaternion); let r = 0, v = H.v; const was = H.in < 0.999;
  // how it is carried, in the same terms. One way of holding goes over into another by the turn of the arm and the bend of the wrist, each by itself: half way between two things a wrist can do is another, and half way between two ways a blade can point need not be
  if (was) { gT.copy(gU).multiply(b[o].quaternion); vE.copy(b[o + 1].position).applyQuaternion(gT); gT.multiply(b[o + 1].quaternion); vE.add(vL.copy(b[o + 2].position).applyQuaternion(gT)).divideScalar(long); gT.multiply(b[o + 2].quaternion); K.vb = K.vb || [0, 0, 0]; vE.toArray(K.vb); elbow(b, o, K.vb, m, K.xb || (K.xb = [0, 0, 0]), K.new ? null : K.xb); K.rb = grip(gT, K.new ? 0 : K.rb || 0, K.new); (K.hb || (K.hb = Qn())).copy(qX); }
  if (H.g < 1) { const c = Math.cos(H.yaw), n = Math.sin(H.yaw), [x, y, z] = K.v0; v[0] = lerp(x * c + z * n, v[0], H.g); v[1] = lerp(y, v[1], H.g); v[2] = lerp(z * c - x * n, v[2], H.g); /* it turns with you */ } if (was) for (let i = 0; i < 3; i++) v[i] = lerp(K.vb[i], v[i], H.in); if (H.floor) stopAt(F, o, v, long, H.q); elbow(b, o, v, m, K.x || (K.x = [0, 0, 0]), K.new && !K.on ? null : K.x); r = K.rp = grip(H.q, K.new ? 0 : K.rp || 0, K.new);
  if (K.new) { K.new = false; if (was) K.rb -= TAU * Math.round((K.rb - r) / TAU); K.r0 -= TAU * Math.round((K.r0 - r) / TAU); }
  if (H.g < 1) { r = lerp(K.r0, r, H.g); qX.copy(gT.copy(K.h0).slerp(qX, H.g)); } if (was) { r = lerp(K.rb, r, H.in); qX.copy(gT.copy(K.hb).slerp(qX, H.in)); } for (let i = 0; i < 3; i++) K.v[i] = v[i]; K.h.copy(qX); K.r = r;
  // how the edge lies is a turn of the whole arm and not of the wrist, which has none to speak of: some from the shoulder, most from the forearm, and the hand is left with only the bend
  const up = 0.8 * Math.sin(r); qi.multiply(twist_(q6, r)); q5.multiply(twist_(q6, up)); qi.premultiply(q6.copy(q5).invert()); b[o].quaternion.copy(q5); b[o + 1].quaternion.copy(qi); b[o + 2].quaternion.copy(qX);
}
/** The ground is there for what is in the hand as well: a cut that would go on down through it runs along it instead. */
function stopAt(F, o, v, long, q) {
  const h = F.hold && F.hold[o === 8 ? "R" : "L"]; if (!h || h.userData.string) return; let L = h.userData.far; if (L == null) { L = 0; h.traverse((c) => { if (c.geometry && c.geometry.attributes.position) { c.geometry.boundingBox || c.geometry.computeBoundingBox(); L = Math.max(L, -c.geometry.boundingBox.min.z); } }); h.userData.far = L; } if (L < 0.1) return; L *= h.scale.z;
  const b = F.bones; for (const i of [0, 1, 2]) b[i].updateMatrix(); hM.multiplyMatrices(b[0].matrix, b[1].matrix).multiply(b[2].matrix); vW.copy(b[o].position).applyMatrix4(hM); const y = vW.y + v[1] * long, low = clamp((0.05 - y) / L, -0.98, 0.5); vL.set(0, 0, -1).applyQuaternion(q); if (vL.y >= low) return;
  vP.set(vL.x, 0, vL.z - 0.12); vP.normalize(); vP.multiplyScalar(Math.sqrt(1 - low * low)); vP.y = low; q.premultiply(q6.setFromUnitVectors(vL, vP));
}
/** Shoulder and elbow for a hand at v: the upper arm in q5, the forearm in qi (that against the hips, and neither of them turned about itself yet). */
function elbow(b, o, v, m, pin, was) {
  const a = b[o + 1].position.length(), c = b[o + 2].position.length(); vD.set(v[0], v[1], v[2]).applyQuaternion(q6.copy(gU).invert()); let d = vD.length(); if (d < 0.45) { const k = 0.45 * Math.pow(1 - d / 0.45, 1.3); vD.x += 0.4 * m * k; vD.y -= 0.85 * k; d = vD.length(); } /* a hand cannot be in its own armpit */ vD.divideScalar(d || 1); d = clamp(d * (a + c), Math.abs(a - c) + 0.09, a + c - 0.004);
  gX.set(PIN[0], PIN[1] * m, PIN[2] * m); vP.crossVectors(vD, gX).normalize(); gX.crossVectors(vP, vD).normalize();
  if (was) { gY.fromArray(was); gY.addScaledVector(vD, -gY.dot(vD)); if (gY.lengthSq() > 0.02) { gY.normalize(); const t = Math.acos(clamp(gY.dot(gX), -1, 1)); if (t > RATE) { const n = gZ.crossVectors(gY, gX).dot(vD) < 0 ? -RATE : RATE; gX.copy(gY).applyAxisAngle(vD, n); vP.crossVectors(vD, gX).normalize(); } } } gX.toArray(pin);
  const x = (a * a + d * d - c * c) / (2 * d), h = Math.sqrt(Math.max(0, a * a - x * x)); vE.copy(vD).multiplyScalar(x).addScaledVector(vP, h); vL.copy(vD).multiplyScalar(d).sub(vE).normalize(); vE.normalize();
  frame(gX, vE, q5).multiply(q6.setFromUnitVectors(r6.copy(b[o + 1].position).normalize(), DOWN_)); frame(gX, vL, qi).multiply(q6.setFromUnitVectors(r7.copy(b[o + 2].position).normalize(), DOWN_)); qB.copy(gU).multiply(qi);
}
/** What a hand turned to q is, on that forearm: the turn of the arm, given back, and the bend of the wrist, in qX. Across the forearm a blade can be tipped only so far, and there it is the edge that gives way and never where the point is. */
function grip(q, near, fresh) {
  qX.copy(qB).invert().multiply(q); const r = Math.hypot(qX.y, qX.w) < 0.08 ? near : 2 * Math.atan2(qX.y, qX.w), t = r - TAU * Math.round((r - near) / TAU), s = fresh ? t : near + clamp(t - near, -RATE, RATE); qX.premultiply(twist_(q6, -s)); let z = 2 * Math.atan2(qX.z, qX.w); z -= TAU * Math.round(z / TAU); const l = Math.abs(z), tip = l > 0.8 ? Math.sign(z) * 0.8 * (Math.PI - l) / (Math.PI - 0.8) - z : 0; if (tip) qX.multiply(q6.set(0, 0, Math.sin(tip / 2), Math.cos(tip / 2))); return s;
}
/* Which way a quick one is held: [pitch as it is drawn, pitch as it goes, how far over the bow lies, not aimed]. */
const SHOT = { snap: [-0.25, 0, 0.5], snap2: [0.2, 0, -0.35], twin: [-0.15, 0, 0.9], volley: [-0.5, 0, 1.45], pin: [0.12, 0, 0.1], passing: [-0.1, 0, 1.2], low: [0.1, 0.02, 1.3], running: [-0.2, 0, 0.45], rising: [-0.7, 0.1, 0.25], hail: [0.25, 0, 1.0], stoop: [-0.9, -1.35, 0.3, 1] };
const BOW = { w: 0, pitch: 0, yaw: 0, cant: 0, pull: 0, rec: 0 }, qB = Qn(), vN = V(), vR = V(), mC = new THREE.Matrix4();
/** Both hands to a bow. The one is put out along the arrow with the grip upright in it, or lying over by so much; the other goes to wherever that has put the string, which is why it is always on it, whoever's arms they are; and when the
 *  string has gone, flies back past the ear. */
function archer(F) {
  if (!(BOW.w > 0.01) || !F.hold.L || !F.hold.L.userData.string) return; const b = F.bones, w = BOW.w, cp = Math.cos(BOW.pitch), sp = Math.sin(BOW.pitch); for (const i of [0, 1, 2]) b[i].updateMatrix(); hM.multiplyMatrices(b[0].matrix, b[1].matrix).multiply(b[2].matrix); hI.copy(hM).invert(); qi.setFromRotationMatrix(hM);
  vN.set(0, sp, -cp); vR.copy(b[5].position).applyMatrix4(hM); const reach = b[6].position.length() + b[7].position.length() - 0.02; vW.copy(vR).addScaledVector(vN, reach * (0.97 - 0.05 * BOW.rec)); vW.y -= 0.03; vW.x += 0.05; vW.applyMatrix4(hI); arm(b, 5, vW, [-0.5, -0.8, 0.1], w, 0);
  // the grip: -z along the arrow, y up the limb
  vD.copy(vN).negate(); vU.set(Math.sin(BOW.cant), Math.cos(BOW.cant), 0); vP.crossVectors(vU, vD).normalize(); vU.crossVectors(vD, vP).normalize(); qB.setFromRotationMatrix(mC.makeBasis(vP, vU, vD)); if (BOW.rec > 0) qB.multiply(q5.setFromAxisAngle(vS.set(1, 0, 0), -0.5 * BOW.rec)); qW.setFromRotationMatrix(hM).multiply(b[5].quaternion).multiply(b[6].quaternion); roll(b, 6, qX.copy(qW).invert().multiply(qB), w);
  toString_(F, w);
}
/** The other hand to where the string is now. Asked twice: with the pose, and once more when what was left of the last movement has been let die away over it, since a string is where it is however you came to it. */
function toString_(F, w) {
  const b = F.bones, cp = Math.cos(BOW.pitch), sp = Math.sin(BOW.pitch); for (const i of [0, 1, 2]) b[i].updateMatrix(); hM.multiplyMatrices(b[0].matrix, b[1].matrix).multiply(b[2].matrix); vN.set(0, sp, -cp);
  for (const i of [5, 6, 7]) b[i].updateMatrix(); mC.multiplyMatrices(b[5].matrix, b[6].matrix).multiply(b[7].matrix); vT.set(0.02, 0, 0.13 + 0.42 * BOW.pull + 0.3 * BOW.rec).applyMatrix4(mC); if (BOW.rec > 0) vT.addScaledVector(vS.set(0.35, 0.1, 0.1), BOW.rec); arm(b, 8, vT, [0.9, 0.1 + 0.3 * BOW.pull, 0.6], w, 0.06);
  // two fingers on it: the hand goes on in the line of the arrow
  qW.setFromRotationMatrix(hM).multiply(b[8].quaternion).multiply(b[9].quaternion); vL.set(0, -1, 0).applyQuaternion(qW); q5.setFromUnitVectors(vL, vS.copy(vN).lerp(vL, 0.5).normalize()); qX.copy(qW).invert().multiply(q5.multiply(qW)); b[10].quaternion.slerp(qX, w * 0.8);
}
/** Turn a hand to q (against its forearm), the forearm taking most of whatever roll there is in that: it has two bones for it, and a wrist has not. */
function roll(b, o, q, w) { const l = Math.hypot(q.y, q.w) || 1, t = 2 * Math.atan2(q.y / l, q.w / l), r = clamp(t > Math.PI ? t - TAU : t < -Math.PI ? t + TAU : t, -1.5, 1.5) * 0.7; q6.set(0, Math.sin(r / 2), 0, Math.cos(r / 2)); qB.copy(b[o].quaternion).multiply(q6); b[o].quaternion.slerp(qB, w); q.premultiply(q6.invert()); b[o + 1].quaternion.slerp(q, w); }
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
const FISTS = { slashR: ["cross"], slashL: ["jab"], over: ["hook"], thrust: ["cross"] };
const beat = (c, u) => (u < 0.44 ? c.hit * Math.pow(u / 0.44, 1.25) : c.hit + (1 - c.hit) * (1 - Math.pow(1 - (u - 0.44) / 0.56, 1.35)));
function choose(F, st, Z, v, walk, run, P, dt) {
  WANT.k = ""; WANT.legs = WANT.core = WANT.L = WANT.R = 0; WANT.quick = 0.2; const t = Z.t, ho = F.kind === "hollow" || F.kind === "gaunt", still = 1 - walk, C = st.hold, a = st.act, busy = st.charge > 0 || st.dash || st.aiming || st.bow != null || st.guard;
  if (st.dead != null) { if (Z.fall === 0) ask("death", 0.06 + st.dead / 1.55, 1, 1, 1, 1, 0.1); return; } if (st.climb || st.mantle || st.wings != null || st.glide || st.slide || st.hang || st.dash) return;
  if (st.swim) {
    // Keep both strokes moving through the transition. Repeatedly
    // crossing a speed threshold shouldn't restart either performance.
    const c = clip("swim"), go = Z.stroke = damp(Z.stroke || 0, smooth(0.6, 2.2, v), 8, dt);
    Z.sw = ((Z.sw || 0) + dt / (c ? c.secs : 1) * lerp(0.75, 1.25, smooth(2, 5, v))) % 1;
    ask("tread", t / 2.6, 1, 1);
    if (go > 0.005) { WANT.k2 = "swim"; WANT.u2 = Z.sw; WANT.m = go; }
    return;
  }
  Z.stroke = 0;
  if (a && (styled(st) && styled(st)[a.k] || SPECIAL[a.k])) return; /* its own, and not a performer's sword */ if (a) { const list = a.k === "claw" ? (ho ? ["scratch"] : null) : !C ? FISTS[a.k] : null, on = a.t < 0.72 ? smooth(0, 0.1, a.t) : 1 - smooth(0.78, 1, a.t); if (list) { const c = clip(list[0]); if (c) ask(list[0], beat(c, a.t), v < 2.4 && st.ground !== false && !(a.m > 0.2) /* it was acted on the spot; a step is ours */ ? on : 0, on, on, on, 0.07); } else if (a.k === "cast" && C !== "staff") { const c = clip("shoot"); if (c) ask("shoot", beat(c, a.t), 0, on * 0.8, on * 0.8, on, 0.07); } return; }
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
  const mine = 1 - 0.65 * smooth(7, 8.6, v); /* flat out, the arms are pose()'s own: they have to be in the same hurry as the legs */ ask(k, Z.ph + (c.left || 0), 0, back * own * (1 - 0.4 * (1 - mine)), back * arm * own * mine, back * r * own * mine); if (m > 0.02 && d && !ho) { WANT.k2 = k2; WANT.u2 = Z.ph + (d.left || 0); WANT.m = m; }
}
function perform(F, st, Z, dt) {
  const got = WANT.k && sample(WANT.k, WANT.u, A1), W = Z.w || (Z.w = [0, 0, 0, 0]); if (got && WANT.k2 && sample(WANT.k2, WANT.u2, A2)) {
    for (let i = 0; i < 17; i++) qa.fromArray(A1.q, i * 4).slerp(qb.fromArray(A2.q, i * 4), WANT.m).toArray(A1.q, i * 4);
    for (let j = 0; j < 3; j++) A1.h[j] = lerp(A1.h[j], A2.h[j], WANT.m);
  }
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
/** How high an ankle is. */
function ankle(F, th, sh, ft) { const b = F.bones, H = b[0]; vS.copy(b[th].position).applyQuaternion(H.quaternion).add(H.position); qa.copy(H.quaternion).multiply(b[th].quaternion); vE.copy(b[sh].position).applyQuaternion(qa).add(vS); return vT.copy(b[ft].position).applyQuaternion(qa.multiply(b[sh].quaternion)).add(vE).y; }
/** Put an ankle `dy` higher than it is and tilt the sole to the slope, bending only where a leg bends. */
function plant(F, th, sh, ft, dy, tilt) {
  const b = F.bones, H = b[0]; vS.copy(b[th].position).applyQuaternion(H.quaternion).add(H.position); qa.copy(H.quaternion).multiply(b[th].quaternion); vE.copy(b[sh].position).applyQuaternion(qa).add(vS); qb.copy(qa).multiply(b[sh].quaternion); vT.copy(b[ft].position).applyQuaternion(qb).add(vE); qc.copy(qb).multiply(b[ft].quaternion);
  const l1 = b[sh].position.length(), l2 = b[ft].position.length(), was = vT.distanceTo(vS); vL.copy(vT); vL.y += dy; const d = clamp(vL.distanceTo(vS), 0.3, l1 + l2 - 0.003), bend = (x) => Math.PI - Math.acos(clamp((l1 * l1 + l2 * l2 - x * x) / (2 * l1 * l2), -1, 1)); q5.setFromEuler(eu.set(-(bend(d) - bend(Math.min(was, l1 + l2 - 0.003))), 0, 0)); b[sh].quaternion.multiply(q5);
  qb.copy(qa).multiply(b[sh].quaternion); vD.copy(b[ft].position).applyQuaternion(qb).add(vE).sub(vS).normalize(); vL.sub(vS).normalize(); q6.setFromUnitVectors(vD, vL); qi.copy(H.quaternion).invert().multiply(q6).multiply(qa); b[th].quaternion.copy(qi);
  qb.copy(H.quaternion).multiply(b[th].quaternion).multiply(b[sh].quaternion).invert(); q5.setFromEuler(eu.set(tilt || 0, 0, 0)); b[ft].quaternion.copy(qb).multiply(q5).multiply(qc);
}

/* Is it stuck to something in the air? Somebody else's machine does not say to what, and it is found (hold.js). */
const clings = (st) => st.charge > 0 && !st.ground && (st.stuck || st.left == null) && !st.act;
/* What there is besides a floor to hold on to, for anim/hold.js: null nearly always. */
function holds(st, Z) {
  if (st.dead != null || st.frozen) return null; const g = Z.grip || (Z.grip = { kind: "" });
  // Release the old holds for the push-off. Only plant palms on a real rim.
  const pull = st.ledge;
  if (pull?.out && pull.t < pull.out) return null;
  if (pull?.out && !pull.rim) {
    g.kind = "climb"; g.vy = st.vy; g.left = st.left; return g;
  }
  if (st.mantle) { const m = st.ledge; g.kind = "edge"; g.x = m ? m.x0 - m.fx * (m.back || 0) : null; g.z = m ? m.z0 - m.fz * (m.back || 0) : null; g.fx = m ? m.fx : null; g.fz = m ? m.fz : null; g.top = m ? m.y1 : null; return g; }
  if (st.climb) { g.kind = "climb"; g.vy = st.vy; g.left = st.left; return g; }
  if (clings(st)) { g.kind = "cling"; g.n = st.stuck; g.q = st.charge; g.arm = st.hold === "bow" ? 1 : -1; return g; }
  if (st.ride && !st.act && !st.charge) { g.kind = "ride"; g.n = st.wall; g.side = st.ride; g.floor = !!st.slide; return g; }
  if (st.kick && !st.ground && !st.act && !st.charge && !st.dash) { g.kind = "kick"; g.n = st.kick; return g; }
  if (st.hang && st.rope && !st.act && !st.over) { g.kind = "rope"; g.x = st.rope[0]; g.y = st.rope[1]; g.z = st.rope[2]; return g; }
  return null;
}

/* How fast the legs are to think they are going. Under a blow with its feet set, the burst of a step is not a sprint: what is left of the run dies out of them, and it comes back when the feet are given back. */
function tame(Z, st, F, dt) { const sp = st.speed || 0; if (!F || F === FEET.drift || st.act.t < F.on - 0.06) { if (Z.cap == null) return sp; Z.cap = damp(Z.cap, sp, 16, dt); if (Math.abs(Z.cap - sp) < 0.2) { Z.cap = null; return sp; } return Math.min(sp, Z.cap); } if (Z.cap == null) Z.cap = sp; Z.cap = st.act.t > F.free ? damp(Z.cap, sp, 12, dt) : damp(Z.cap, Math.min(sp, 0.8), 18, dt); return Math.min(sp, Z.cap); }

/**
 * Pose figure F for this frame.
 *  st: { speed, fwd, side (its velocity along and across where it faces), ground, vy, crouch, slide, climb, mantle, swim, dive, glide, wings (pitch),
 *        ride (-1|1: which side the wall is), charge 0..1, dash, steady 0..1 (a drawn bow, held still), hook, hang, act {k (swing), t 0..1}, aim (pitch), aiming, bow 0..1, guard, hold, ready, talk, sit,
 *        pose ("lean" and the rest of POSES), stagger 0..1, frozen, dead (seconds), lookY, lookX, wind, turn }
 *        step { u 0..1, x, z } the short dash, and which way it goes from where you face; dodge 0..1 turning out of the way; roll 0..1 out of a landing; parry 0..1 and turned 1 falling to 0: a blade put in the way, and what that felt like;
 *        skid 1 falling to 0, braced and stopping; near 0..1 the ground is about to be there; over { k, t 0..1, at } a small thing done meanwhile: "drink" | "throw" | "take" | "draw" | "stow", at "hip" or "back",
 *        and, for whoever is worth it: gl, gr (how much higher the ground is under each foot than under the middle), tilt (its slope ahead),
 *        gale ([x, z], the wind a train makes for whoever is outside on it), loose (in the air and not by choice), cold, wary, tired, limp, wonder, shade (0..1 each), sigh (1 falling to 0), fidget { k, t } (a clip and how far through) }
 * F.footfall is set to -1 or 1 on the frame a foot comes down; whoever kicks up dust clears it. F.hitA is where the last blow came from.
 */
export function pose(F, st, dt) {
  const Z = F.anim || (F.anim = { ph: Math.random(), t: Math.random() * 9, cur: new Float64Array(N * 3), hp: [0, 0, 0], lean: 0, acc: 0, sp: 0, cape: [0.1, 0.1, 0.05], capeV: [0, 0, 0], sq: 0, sqV: 0, air: 0, vy: 0, two: 0, idle: Math.random() * 7, turn: 0, tired: 0, br: 0, sway: 0, swayV: 0, land: 0 });
  if (st.frozen) { Z.ice = true; return; }
  Z.drop = st.ground ? 0 : smooth(9, 17, -(st.vy || 0)); Z.t += dt; const t = Z.t, man = mannerOf(F), FE = st.act && st.ground !== false && !st.slide && FEET[st.act.foot], sp = tame(Z, st, FE, dt), short = Math.min(1, F.scale || 1), v = sp / Math.max(1, F.scale || 1), mid = sp / Math.sqrt(Math.max(1, F.scale || 1)), great = smooth(1.4, 3.5, F.scale || 1) * (1 - 0.85 * (F.burden || 0)), walk = lerp(smooth(0.12, 1.0, v), smooth(0.04, 0.24, v), great) /* a giant at a stroll goes nowhere by its own measure, and still picks up its feet */, run = smooth(2.4, 5.2, mid), fast = smooth(6.2, 8.2, mid), still = v < 2.4; T.fill(0); E.fill(0); Z.tired = damp(Z.tired, Math.max(st.tired || 0, fast * 0.9, run * 0.45), 0.25, dt); Z.br += dt * (1.6 + Z.tired * 3.4); const br = Math.sin(Z.br); HP[0] = HP[1] = HP[2] = 0; let k = 13, kl = 16; FT.fk = false; FT.tl = FT.tr = 0; REACH.length = 0;
  Z.acc = damp(Z.acc, clamp((sp - Z.sp) / Math.max(dt, 0.004), -40, 40), 9, dt); Z.sp = sp; Z.turn = damp(Z.turn, clamp(st.turn || 0, -2, 2), 8, dt);
  // the gait: a stride's time, how long of it a foot is down, how far that carries it
  /* Somebody short goes as fast as anybody, and used to be animated as whoever goes that fast by their own measure: a child at a stroll had the legs of a sprint. So they take the steps of somebody of ordinary height, in
     the same time and as long for their size (v and mid ask no more of them), and a foot is down for as much less of it as they are shorter. The ground it stands on is then left behind at the speed they really go, so it does
     not slide, and what the legs cannot reach they cover in the air: a small hop between one foot and the next. */
  const turn = smooth(0.25, 0.8, Math.abs(Z.turn)), pace = Math.max(v, 0.9 * turn);
  // As in hacks/js/skeleton.js, a stride measures distance. Keep time going
  // forward even backing up. Only the direction of travel changes.
  const side = clamp(st.side || 0, -1, 1), lateral = Math.abs(side);
  const dir = (st.fwd < 0 ? -1 : 1) * Math.sqrt(Math.max(0, 1 - side * side));
  const shuffle = lateral * lateral, backpedal = Math.max(0, -dir);
  const full = lerp(0.62, 0.35, run) - 0.05 * fast;
  const grade = smooth(0.12, 0.95, flesh.grade(F)) * walk;
  const reach = lerp(0.8, 1.02, run) * (1 - 0.18 * backpedal) * (1 - 0.35 * grade);
  const length = (0.63 + 0.43 * pace) * (1 + 0.35 * great) /* few steps, and long */ * (1 - 0.3 * grade)
    * (1 - (man ? 0.06 * man.f * (1 - fast) : 0) /* quicker steps, and shorter, until everybody is going as fast as they can */) * (1 - 0.14 * shuffle - (st.crouch ? 0.12 : 0) - 0.08 * backpedal);
  const cadence = Math.min(3, pace / length);
  const stride = v / Math.max(0.55, cadence), duty = short * Math.min(full, reach / Math.max(0.01, stride), 0.49 / Math.max(0.01, stride * lateral));
  const half = stride * duty / (2 * short), hop = (1 - short) * lerp(0.17, 0.22, run) * walk * (st.crouch ? 0.3 : 1);
  const walking = st.ground && !st.slide && !st.sit && !st.swim && !st.climb && !st.mantle && !st.dash && !st.step && st.roll == null && st.dodge == null && st.dead == null;
  const landing = walking && Z.air > 0.12 && v > 1 && !st.act;
  const p0 = landing ? (Z.rightLead ? 0.5 : 0) : Z.ph;
  GAIT = GO = 0;
  const advance = cadence * dt, ph = Z.ph = (p0 + advance) % 1;
  const up = hop && smooth(-0.35, 1, -Math.cos((ph - duty / 2) * TAU * 2)), c1 = Math.cos(ph * TAU), s1 = Math.sin(ph * TAU);
  if (walking && pace > 0.3 && !(st.skid > 0) && (!FE || FE === FEET.drift || st.act.t < FE.on || st.act.t > FE.free)) {
    if (landing || Math.floor((p0 + advance) * 2) !== Math.floor(p0 * 2)) F.footfall = ph < 0.5 ? -1 : 1;
  }
  if (st.ground) Z.rightLead = c1 < 0;
  // coming down: the legs take it, and give it back
  if (st.ground && Z.air > 0.12) { Z.sqV -= clamp(-Z.vy * 0.17, 0.25, 2.6); if (Z.vy < -8 && v < 2) Z.land = 1; } Z.land = Math.max(0, Z.land - dt / 0.75); Z.air = st.ground ? 0 : Z.air + dt; Z.off = st.climb ? 0 : st.ground || st.mantle ? 9 : (Z.off == null ? 9 : Z.off) + dt; Z.vy = st.vy || 0; { // Damped landing spring integrated analytically, including slow frames.
    const a = 8.5, b = Math.sqrt(190 - a * a), c = Math.cos(b * dt), d = Math.sin(b * dt) / b, e = Math.exp(-a * dt);
    const y = Z.sq, dy = Z.sqV;
    Z.sq = clamp(e * (y * c + (dy + a * y) * d), -0.34, 0.06);
    Z.sqV = e * (dy * c - (190 * y + a * dy) * d); }
  // Match ground speed at both ends of the swing. The shorter the
  // contact, the more of the return the heel spends folded behind us.
  const step = (u, foot, sign) => {
    u %= 1;
    const w = Math.max(walk, turn), strike = 0.22 * (1 - run) * dir, push = -(0.36 + 0.36 * run + 0.22 * fast) * dir;
    let along, tip, lift = 0;
    if (u < duty) {
      const a = u / duty;
      along = half * (1 - 2 * a);
      tip = strike * (1 - smooth(0, 0.19, a)) + push * smooth(0.62, 1, a);
    } else {
      const a = (u - duty) / (1 - duty), m = Math.min(0.85, stride * (1 - duty) / short) * (1 - 0.8 * grade);
      along = half * (2 * smooth(0, 1, a) - 1) - m * a * (1 - a) * (1 - 2 * a);
      tip = lerp(push, strike, smooth(0.08, 0.85, a));
      const arc = a + (0.16 + 0.5 * run) * a * (1 - a);
      lift = Math.sin(Math.PI * arc) ** 1.15 * (0.085 + 0.23 * run + 0.12 * fast + 0.06 * grade) * (1 - 0.38 * shuffle - 0.3 * backpedal);
    }
    const roll = (tip < 0 ? 0.15 : 0.055) * Math.sin(Math.abs(tip)) + ANK * (Math.cos(tip) - 1);
    along -= 0.098 * fast * (1 - shuffle);
    foot[0] = along * dir + (sign < 0 ? 0.03 : -0.05) * (1 - w);
    foot[1] = lerp(0.03, -0.022 * run, w) + along * side * sign + Math.max(0, half * lateral - 0.015) * w;
    foot[2] = (lift + roll) * w + (u < duty ? 0 : hop * up);
    foot[3] = tip * w;
  };

  const C0 = carryOf(st), P = !st.act && !st.charge && !st.dash && st.dead == null && st.ground !== false && POSES[st.pose]; Z.pt = P && P === Z.pose ? Z.pt + dt : 0; if (man) man.gape = false;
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
  else if (st.climb || st.mantle) { // near enough for whoever is a long way off. Where the hands and feet go, and what the back does about it, is anim/hold.js's
    FT.fk = true;
    const rate = climbRate(Math.max(0, st.vy == null ? 5 : st.vy), F.scale || 1);
    if (!(Z.mode & 128)) Z.pull = 1 - 0.13 * rate;
    Z.pull = (Z.pull + rate * dt) % 1;
    const lip = st.ledge?.out ? st.ledge : null;
    const phase = lip ? (lip.t - lip.out) / (lip.up + lip.over - lip.out) : st.mantle;
    const m = st.climb || (lip && !lip.rim) ? 0 : smooth(0.05, 0.76, phase);
    const a = st.climb ? Math.cos(TAU * Z.pull) : Math.sin(Math.PI * m) * 0.55;
    if (!st.climb) {
      const over = Math.sin(Math.PI * m);
      add(B.spine, -0.32 * over); add(B.head, 0.24 * over);
    }
    set(B.armR, 2.3 - m * 1.2 + a * 0.5, 0, 0.3); set(B.armL, 2.3 - m * 1.2 - a * 0.5, 0, -0.3); set(B.foreR, 1.1 - a * 0.7); set(B.foreL, 1.1 + a * 0.7); set(B.legL, 0.75 + m * 0.45 + a * 0.5, 0, st.climb ? -0.06 : -0.25); set(B.legR, 0.75 + m * 0.2 - a * 0.5, 0, st.climb ? 0.06 : 0.25); set(B.shinL, -1.1 - m * 0.5 - a * 0.5); set(B.shinR, -1.1 - m * 0.3 + a * 0.5); set(B.footL, 0.3); set(B.footR, 0.3);
    if (lip) {
      const tuck = smooth(0, lip.out, lip.t) * (1 - smooth(0, 0.58, phase));
      add(B.spine, -0.24 * tuck); add(B.head, 0.25 * tuck);
      add(B.legL, 0.8 * tuck); add(B.shinL, -0.75 * tuck);
      add(B.legR, 0.36 * tuck); add(B.shinR, -0.52 * tuck);
    }
    k = 20; }
  else if (st.wings != null) { FT.fk = true; const b = clamp(Z.turn, -1.4, 1.4), fl = Math.sin(t * 6) * 0.03; set(B.hips, -1.5 + st.wings * 0.9, 0, b * 0.6); set(B.head, 0.95 - st.wings * 0.3, -b * 0.4); set(B.chest, 0.14 + fl); set(B.armR, -0.35 + fl, 0, 0.42 + Math.max(0, b) * 0.5); set(B.armL, -0.35 + fl, 0, -0.42 + Math.min(0, b) * 0.5); set(B.foreR, 0.12); set(B.foreL, 0.12); set(B.legL, -0.12 + fl * 2, 0, -0.03); set(B.legR, -0.12 - fl * 2, 0, 0.03); set(B.shinL, -0.1); set(B.shinR, -0.16); set(B.footL, -0.8); set(B.footR, -0.8); k = 9; }
  else if (st.glide) { FT.fk = true; const s = Math.sin(t * 1.3), b = clamp(Z.turn, -1, 1); set(B.hips, -0.45 - run * 0.2, 0, b * 0.35 + s * 0.04); set(B.chest, 0, b * 0.12, -b * 0.08);
    set(B.head, 0.4 + run * 0.1, b * 0.24, -b * 0.2);
    set(B.armR, 0.25 - b * 0.14, 0, 1.95 + s * 0.05 - b * 0.16);
    set(B.armL, 0.25 + b * 0.14, 0, -1.95 + s * 0.05 - b * 0.16);
    set(B.foreR, 0.35 + 0.16 * b); set(B.foreL, 0.35 - 0.16 * b); set(B.legL, 0.05 + s * 0.1, 0, -0.06); set(B.legR, 0.25 - s * 0.1, 0, 0.06); set(B.shinL, -0.45 + s * 0.08); set(B.shinR, -0.95 - s * 0.08); set(B.footL, -0.5); set(B.footR, -0.4); k = 7; }
  else if (st.slide) { FT.fk = true;
    // Ground chatter travels with the slide and fades with its speed.
    Z.skate = ((Z.skate || 0) + dt * Math.min(44, sp * 4.5)) % TAU;
    const j = (Math.sin(Z.skate) + 0.35 * Math.sin(2 * Z.skate)) * 0.009 * run; HP[1] = -0.64 + j; set(B.hips, 0.7, st.ride ? -st.ride * 0.3 : 0.1, st.ride ? -st.ride * 0.45 : 0.08); set(B.spine, -0.08); set(B.chest, -0.18, 0.28); set(B.head, -0.15, -0.3); set(B.legR, 0.5, 0, 0.05); set(B.shinR, -0.16); set(B.footR, 0.25); set(B.legL, 0.95, 0, -0.6); set(B.shinL, -1.75); set(B.footL, -0.5); set(B.armL, -1.0 + j * 4, 0, -0.6); set(B.foreL, 0.2); set(B.armR, 0.95, 0, 0.55); set(B.foreR, 0.9); k = 15;
    { const b = clamp(Z.turn, -1.4, 1.4), n = Math.sin(t * 2.3) * 0.04; add(B.hips, 0.06 * run + n, b * 0.2, b * 0.2); add(B.chest, 0, -b * 0.25, b * 0.12 + n); add(B.head, -0.05, 0, -b * 0.25); add(B.armL, -0.15 * run, 0, -0.12 - Math.max(0, b) * 0.3); add(B.legR, n * 1.5, 0, 0); add(B.shinR, -Math.abs(j) * 6); if (st.ride) { const s = st.ride > 0 ? B.armR : B.armL; set(s, 0.9 + n, 0, st.ride * 1.25); set(st.ride > 0 ? B.foreR : B.foreL, 0.3); } } }
  else if (!st.ground) {
    FT.fk = true; const up = clamp((st.vy || 0) / 6, -1, 1), tuck = Math.max(0, up), fall = Math.max(0, -(st.vy || 0) - 9) / 14, f = Math.min(1, fall), fly = Math.sin(t * 11) * f; set(B.hips, -0.05 * run); set(B.spine, -0.14 - tuck * 0.1); set(B.legL, 0.6 + tuck * 0.55, 0, -0.06 - f * 0.15); set(B.shinL, -0.85 - tuck * 0.55); set(B.legR, 0.0 - tuck * 0.3 + f * 0.3, 0, 0.08 + f * 0.15); set(B.shinR, -0.5); set(B.footL, -0.35); set(B.footR, -0.5); set(B.armL, 0.3 - up * 0.6 + fly * 0.4, 0, -0.95 + up * 0.35 - f * 0.4); set(B.armR, 0.2 + up * 0.5 - fly * 0.4, 0, 0.95 - up * 0.35 + f * 0.4); set(B.foreL, 0.6); set(B.foreR, 0.65); set(B.head, 0.1 - f * 0.4); k = 11;
    if (st.ride) { // along a wall. How the body leans from it, and both feet and the hand that are on it, are anim/hold.js's; here are the arms, held out as anybody's are who is sliding, at any pace
      const q = st.ride, R = q > 0, j = Math.sin(t * 27) * 0.012, [aI, fI, aO, fO] = R ? [B.armR, B.foreR, B.armL, B.foreL] : [B.armL, B.foreL, B.armR, B.foreR]; set(B.hips, 0); set(B.spine, -0.06); set(B.chest, j); set(B.head, 0.06);
      set(aI, 1.6, 0, q * 0.5); set(fI, 0.6); set(aO, 0.35 + j, 0, -q * 1.2); set(fO, 0.45); set(R ? B.legR : B.legL, 0.35, 0, q * 0.05); set(R ? B.shinR : B.shinL, -0.5); set(R ? B.legL : B.legR, 1.15, 0, -q * 0.12); set(R ? B.shinL : B.shinR, -1.7); set(B.footL, -0.1); set(B.footR, -0.1); k = 17;
    } else {
      // the top of a jump is a held breath; a long way down, the arms find the air and the legs hang back; and the ground is reached for before it comes
      const top = (1 - Math.abs(up)) * (1 - f), long = smooth(0.35, 1, f), n = st.near || 0, sw = Math.sin(t * 7.3) * f, sv = Math.sin(t * 5.1 + 1) * f; add(B.chest, 0.08 * top - 0.05 * f, 0, sv * 0.05); add(B.armL, -0.1 * top, 0, -0.25 * top); add(B.armR, -0.1 * top, 0, 0.25 * top);
      if (f > 0.01) mixTo({ hips: [-0.42 * long - 0.08 * f, 0, sv * 0.06], armL: [0.5 + sw * 0.5, 0, -1.75 + sv * 0.3], armR: [0.5 - sw * 0.5, 0, 1.75 + sv * 0.3], foreL: [0.55], foreR: [0.6], legL: [0.25 + sw * 0.4 - 0.3 * long, 0, -0.16], legR: [0.05 - sw * 0.4 - 0.2 * long, 0, 0.16], shinL: [-0.75 - sv * 0.25], shinR: [-0.6 + sv * 0.25], head: [0.05 + 0.3 * long] }, f * 0.85);
      /* it has only just let go of a wall: its hands are still up in front of it, and one knee. Arms straight out to the sides at once was somebody else, falling somewhere else */
      if (st.kick || (st.vy || 0) > 2.5) Z.off = 9; if (Z.off < 0.9) { const w = (1 - smooth(0.3, 0.9, Z.off)) * 0.92 * (1 - n); mixTo({ hips: [0.1], spine: [-0.1], chest: [0.06], head: [-0.12], armL: [1.35, 0, -0.42], armR: [1.05, 0, 0.42], foreL: [1.2], foreR: [1.6], legL: [0.75, 0, -0.14], shinL: [-1.15], legR: [0.18, 0, 0.12], shinR: [-0.55] }, w); }
      if (n > 0.01) mixTo({ hips: [0.08 - 0.2 * run, 0, 0], spine: [-0.16], legL: [0.42 + 0.3 * run, 0, -0.1], shinL: [-0.38], legR: [0.12 - 0.15 * run, 0, 0.1], shinR: [-0.42], footL: [0.22], footR: [0.16], armL: [0.45, 0, -1.05], armR: [0.45, 0, 1.05], foreL: [0.55], foreR: [0.55], head: [-0.28] }, smooth(0, 0.8, n) * 0.92);
    }
    // Keep the knee that was ahead at takeoff leading all the way to contact.
    if (Z.rightLead && !st.ride && !st.kick && !st.hang && !st.climb && Z.off > 0.9) {
      for (let i = B.legL * 3; i < B.legR * 3; i++) {
        const a = T[i], m = i % 3 === 0 ? 1 : -1;
        T[i] = T[i + 9] * m; T[i + 9] = a * m;
      }
    }
    if (st.hang) { set(B.armR, 2.95, 0, 0.1); set(B.foreR, 0.1); set(B.legL, 0.35 + s1 * 0.1); set(B.legR, -0.2); }
  } else {
    const cr = st.crouch ? 1 : 0, w = walk, back = dir < 0; step(ph, FT.L, -1); step(ph + 0.5, FT.R, 1); kl = lerp(16, 46, w);
    // up over a planted foot when walking, down onto it when running
    /* The one used to be faded into the other, and they are opposites: at a jog there was next to nothing left of either, and the body went along as if on rails. It is the moment it is lowest that moves now,
       from the footfall (walking) to half way over the foot (running), and there is always some of it. */
    Z.low = ((ph - duty / 2) * 2 + 0.5 * (1 - smooth(0.05, 0.75, run)) + 2) % 1;
    /* down quicker than up, and never twice quite as far (torso.js has how hard each step is) */ const beat = F.flesh && F.flesh.torso ? F.flesh.torso.hard : 1;
    HP[1] = -Math.cos((Z.low - 0.035 * Math.sin(Z.low * TAU)) * TAU) * (lerp(0.0185, 0.031, run) + 0.02 * fast) * beat * w - 0.012 - 0.05 * w - run * 0.035 - cr * 0.3 + br * 0.004 * (1 - w) + hop * (up - 0.18); HP[0] = -Math.sin((ph - 0.03) * TAU) * lerp(0.025, 0.021, run) * w;
    const lean = clamp(-Z.acc * 0.014, -0.4, 0.2) * (1 - cr * 0.5); set(B.hips, -cr * 0.15 - run * 0.07 - fast * 0.13 + lean * 0.35, -c1 * (lerp(0.1, 0.2, run) + 0.1 * fast) * w * dir, -s1 * lerp(0.07, 0.05, run) * w); set(B.spine, -0.05 * run - fast * 0.17 - cr * 0.22 + (back ? 0.1 : 0) + lean * 0.5, c1 * 0.1 * w * dir, s1 * 0.03 * w); set(B.chest, -0.03 * w - fast * 0.07 + 0.022 * br * (1 - w), c1 * (lerp(0.12, 0.2, run) + 0.14 * fast) * w * dir, s1 * 0.02 * w); set(B.neck, fast * 0.08); set(B.head, fast * 0.24 + cr * 0.3 + 0.05 * run - lean * 0.5, -c1 * lerp(0.03, 0.14, run) * w * dir, 0);
    const amp = (lerp(0.38, 0.95, run) + 0.3 * fast) * w; set(B.armL, -c1 * amp * dir - 0.08 * run, 0, -0.13 - run * 0.1); set(B.armR, c1 * amp * dir - 0.08 * run, 0, 0.13 + run * 0.1); set(B.foreL, 0.18 + run * 1.2 + 0.1 * fast + Math.max(0, -c1 * dir) * lerp(0.3, 0.45, run) * w - Math.max(0, c1 * dir) * 0.35 * fast); set(B.foreR, 0.18 + run * 1.2 + 0.1 * fast + Math.max(0, c1 * dir) * lerp(0.3, 0.45, run) * w - Math.max(0, -c1 * dir) * 0.35 * fast);
    if (man && w > 0.02 && !cr) manner.gait(man, { w, run, fast, c: c1, s: s1, ph, dir, t }); GAIT = T[B.hips * 3 + 1]; GO = w;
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
  let two = 0; const hands = !st.swim && !st.climb && !st.mantle && st.dead == null, C = carryOf(st);
  if (C && hands && !P && st.bow == null) { const w = smooth(1.2, 4.6, v), g = st.ground !== false ? 1 : st.ride ? 0.25 : 0.6 * (1 - Z.drop); if (st.wings == null && !st.glide && !st.slide) { mixTo(C[0], (1 - w) * g * 0.95); mixTo(C[1], w * g * 0.88); if (C[1].handR && C[1].handR[0] < -1.5) { const m = w * (1 - w) * 2.8 * g; add(B.foreR, m); if (C[1].handL) add(B.foreL, m); } /* from in front of you to behind you the point goes by way of the ground, unless it is lifted over */ if (w > 0.1) { const q = { greatsword: 0.1, spear: 0.12, staff: 0.18 }[st.hold] || (st.arm === "axe" || st.arm === "sceptre" ? 0.16 : st.hold === "daggers" && st.arm !== "pair" ? 0.5 : 0.24); add(B.armR, c1 * q * w * dir); if (st.hold === "daggers") add(B.armL, -c1 * q * w * dir); } /* an arm with something in it swings as well, the less the more there is to swing */ two = (TWO[st.hold] != null ? 1 : 0) * (st.hold === "greatsword" ? 1 - w * 0.9 : 1); if (still && !st.crouch && (st.ready !== false) && w < 0.2 && st.ground !== false && !FT.fk && walk < 0.4) { const q = stanceOf(st), on = 1 - walk, a = t * q.pace + F.scale * 7, b = Math.sin(a), e = Math.sin(a * 0.47 + 1); footMix(q.L, q.R, on); HP[1] -= (q.low + 0.012 * Math.sin(a * 2)) * on; HP[2] += 0.022 * b * on; HP[0] += 0.014 * e * on;
      add(B.hips, 0, q.turn * on, 0); add(B.head, 0, -q.turn * 0.75 * on, 0); add(B.neck, 0, -q.turn * 0.25 * on, 0); add(B.chest, 0.012 * b * on, 0.03 * e * on, 0); add(B.armR, 0.035 * b * on, 0, 0.03 * e * on); add(B.handR, -0.05 * Math.sin(a - 0.6) * on, 0, 0); if (!two) add(B.armL, -0.05 * b * on, 0, 0.03 * e * on); } } else set(B.handR, -0.5); if (st.slide || !g) two = 0; }
  /* The faster, the further forward, and there is no end to it: a sprint used to be leant as far as anything ever was, and twice the pace looked no quicker. It is the hips that tip, and the back goes with them in one line; bent at the
     waist, with the hips upright under it, it was somebody looking for a coin. The legs are solved from the hips and so stay under what they carry. The performer's back is told where to face whatever the hips do (perform), so it is told of this
     as well. The arms are left to swing. In the air a leap keeps some of it; a blow, a skid and a slide have a back of their own to think about. */
  { const on = st.dead == null && !st.swim && !st.climb && !st.mantle && !st.slide && !st.crouch && !st.glide && !st.ride && !st.hang && !st.dash && !st.sit && st.wings == null && st.dodge == null && st.roll == null ? clamp((st.fwd == null ? 1 : st.fwd) * 1.6 - 0.35, 0, 1) * (st.act ? 0.25 : 1) * (st.step ? smooth(0.2, 0.65, st.step.u) : 1) /* the dash lets go of the lean and the run takes it up */ * (st.ground === false ? 0.55 * (1 - Z.drop) * (1 - (st.near || 0) * 0.6) : 1) * (1 - Math.min(1, (st.skid || 0) * 2)) * (st.aiming || st.bow != null || st.charge > 0 || st.guard || st.parry != null ? 0.3 : 1) : 0;
    Z.rush = damp(Z.rush || 0, v * on > 2 ? v * on : 0, on ? 5 : 9, dt); const l = 0.5 * (1 - Math.exp(-Math.pow(Math.max(0, Z.rush - 3) / 5.2, 1.5))), tip = l + 0.2 * smooth(4.6, 8.4, Z.rush); /* the hips have what the back had already to catch up with as well */ if (l > 0.002) {
      add(B.hips, -tip); also(B.spine, tip * (1 - (Z.w ? Z.w[1] : 0)) - l * 0.9); also(B.chest, -l * 0.1); also(B.neck, l * 0.36); also(B.head, l * 0.62); if (!FT.fk && st.ground !== false) { HP[2] += tip * 0.1; HP[1] -= tip * 0.04; FT.L[1] += tip * 0.06; FT.R[1] += tip * 0.06; }
      if (hands && st.hold && !st.act) add(B.handR, l * ({ greatsword: 1.7, spear: 1.1, staff: 0.9 }[st.hold] || (st.arm === "axe" || st.arm === "sceptre" ? 1.2 : 0.25))); /* and what lies on a shoulder goes on lying there, and what was level is level */ } }
  // a rest in a string: wound up, low, and waiting for the word
  Z.beat = damp(Z.beat || 0, st.beat && !st.act && C ? 1 : 0, 13, dt); if (Z.beat > 0.02 && !FT.fk && st.ground !== false && st.bow == null) { const w = Z.beat * 0.8; mixTo({ hips: [-0.06, -0.22, 0], spine: [-0.12, -0.2, 0], chest: [-0.06, -0.4, 0], head: [0.14, 0.75, 0], armR: [0.3, 0, 0.95], foreR: [1.15], handR: [-0.75], armL: [0.75, 0, -0.3], foreL: [0.95] }, w); HP[1] -= 0.07 * w; if (still) footMix([0.26, 0.06], [-0.28, 0.08], w * (1 - walk)); }
  // a parry: the blade goes up across you to meet it; and if something was there, the shock of that runs back down the arm
  const met = st.turned > 0 && !st.act ? st.turned : 0, up_ = st.parry != null && !st.act; WIELD.R = WIELD.L = null; if (st.write && !up_ && !met) write(st.write, st, mixTo);
  if (up_ || met) { const sh = F.hold.L && /shield|buckler|tower/.test(F.hold.L.userData && F.hold.L.userData.kind || ""); if (up_ && !Z.parrying || !Z.parryK) Z.parryK = guard.choose(st.hold, sh, F.threat, Z.parryK); const q = guard.parry(Z.parryK, up_ ? st.parry : 1, up_ ? 0 : met, st.hold, still && !FT.fk && st.ground !== false); WIELD.R = q.R; WIELD.L = q.L; if (q.L) two = 0; k = up_ ? 34 : 30; } Z.parrying = up_;
  if (st.guard) { mixTo({ armR: [0.95, 0, -0.35], foreR: [1.1], handR: [-0.4], armL: [1.05, 0, 0.25], foreL: [1.2], chest: [-0.05, -0.2, 0] }, 0.9); two = 0; }
  if (st.aiming && st.hold !== "bow") { mixTo({ armL: [1.5 + st.aim * 0.8, 0, -0.1], foreL: [0.15], handL: [0.6], chest: [0.1 * st.aim, -0.3, 0], armR: [0.25, 0, 0.45], foreR: [1.3] }, 0.88); if (still && !FT.fk) footMix([0.24, 0.03], [-0.2, 0.06], 0.9); two = 0; }
  // the bow: the back and the feet of it; the hands are archer()'s. Down to it when it steadies, and a breath held
  const quick_ = st.act && isShot(st.act.k); BOW.w = 0; if (st.bow != null && !quick_) { const a = st.aim || 0, d = st.bow, z = st.steady || 0, j = d > 0.96 ? Math.sin(t * 24) * 0.012 * (1 - z) : 0, rec = Z.loosed > 0 ? Z.loosed : 0; mixTo({ chest: [a * 0.25 + d * 0.05 + rec * 0.1, -0.85, 0], spine: [0.04 * d + a * 0.1, -0.2 - 0.06 * d], head: [a * 0.42 - 0.04 * z, 0.92 + 0.06 * d, 0.1 * d] }, 0.95); if (still && !FT.fk) { footMix([0.26 + 0.06 * z, 0.05], [-0.22 - 0.08 * z, 0.09], 0.95); HP[1] -= 0.04 * d + 0.06 * z; } BOW.w = 1; BOW.pitch = a + j; BOW.yaw = 0; BOW.cant = 0.12 + 0.1 * d; BOW.pull = d; BOW.rec = rec; k = 19; }
  if (Z.bowWas > 0.2 && !(st.bow > 0.05)) Z.loosed = 1; Z.bowWas = st.bow || 0; Z.loosed = Math.max(0, (Z.loosed || 0) - dt / 0.3);
  if (quick_) { const u = st.act.t, q = SHOT[st.act.k] || SHOT.snap, f = u < 0.42 ? 0 : 1 - smooth(0.42, 0.85, u); BOW.w = smooth(0, 0.14, u) * (1 - smooth(0.86, 1, u) * 0.6); BOW.pitch = (st.aim || 0) * (q[3] == null ? 1 : 0) + lerp(q[0], q[1], smooth(0.05, 0.36, u)); BOW.yaw = 0; BOW.cant = q[2]; BOW.pull = stringOf(st.act, 0); BOW.rec = f; }
  // stuck to a wall or under a roof: the back, the feet and one hand are anim/hold.js's, and the other hand has the blade back and ready
  if (clings(st)) { const w = smooth(0, 0.16, st.charge), q = st.charge, j = Math.sin(t * 38) * 0.012 * q; set(B.spine, j); set(B.chest, j * 0.6); set(B.head, 0); set(B.hips, 0); mixTo({ armR: [0.35 - q * 0.2, 0, 0.6], foreR: [1.9], handR: [-0.85 + j], armL: [0.35, 0, -0.6], foreL: [1.8], legL: [1.2, 0, -0.2], shinL: [-1.5], legR: [0.8, 0, 0.2], shinR: [-1.6] }, w); if (st.stuck && st.stuck[1] < -0.7) mixTo({ armR: [2.2, 0, 0.55], foreR: [0.5], handR: [-1.1] }, w); /* head down, and the blade kept out of the roof */ two = 0; k = 18; }
  else if (st.charge > 0) { const w = smooth(0, 0.22, st.charge), q = st.charge, j = Math.sin(t * 38) * 0.014 * q; mixTo({ armR: [-0.7 - q * 0.3, 0, 0.75], foreR: [1.15], handR: [-1.0 + j], armL: [1.35, 0, -0.05], foreL: [0.3], chest: [-0.12 + j, -0.75, 0], spine: [-0.3, -0.28], head: [0.35, 0.75] }, w); two = 0; if (st.ground) { FT.fk = false; footMix([0.42, 0.05], [-0.4, 0.08], w); HP[1] -= (0.24 + q * 0.17) * w; /* down, and further down: that is where a leap comes from */ HP[2] += 0.06 * w; } else mixTo({ legL: [1.25, 0, -0.1], shinL: [-1.5], legR: [0.5, 0, 0.12], shinR: [-1.6] }, w); HP[0] += j * 0.5; k = 18; }
  if (st.dash) { FT.fk = true; mixTo({ hips: [-0.8, 0, 0], armR: [2.35, 0, 0.1], foreR: [0.05], handR: [-1.5], armL: [-0.85, 0, -0.5], foreL: [0.25], legL: [0.55], shinL: [-1.1], legR: [-0.5], shinR: [-0.25], footR: [-0.7], footL: [-0.4], head: [0.6], chest: [0, 0.45] }, 0.97); two = 0; k = 26; }
  /* the short dash; and if something was coming, what got you out of its way (guard.js) */
  if (st.step) {
    /* Three things and not one: driven off the back foot, open in the air, and a foot reached out for what comes next. push, open, reach are how much of each, and they run into one another */
    const { u, x, z } = st.step, w = smooth(0, 0.1, u) * (1 - smooth(0.74, 1.12, u)), push = 1 - smooth(0.08, 0.34, u), reach = smooth(0.46, 0.92, u), open = Math.max(0, 1 - push - reach), back = Math.max(0, -z), on = Math.max(0, z), ax = Math.abs(x), R = Math.max(0, x), L = Math.max(0, -x); FT.fk = true;
    mixTo({ hips: [on * (-0.78 * push - 0.62 * open - 0.24 * reach) + back * (0.12 * push + 0.42 * open + 0.1 * reach), -x * 0.35, -x * (0.62 * push + 0.56 * open - 0.12 * reach)], spine: [on * (-0.3 * push - 0.06 * open - 0.12 * reach) + back * (-0.18 * push + 0.12 * open - 0.12 * reach), x * 0.18, x * (0.04 * push + 0.12 * open + 0.16 * reach)], chest: [on * (-0.2 * push + 0.08 * open) - 0.06, x * 0.22, x * (0.1 + 0.08 * reach)], neck: [0.14 * on], head: [on * (0.62 * push + 0.42 * open + 0.2 * reach) - 0.2 * back * open, x * 0.12, x * (0.36 * push + 0.3 * open - 0.05 * reach)],
      armL: [on * (0.9 * push - 0.9 * open - 0.5 * reach) + back * (-0.5 * push + 0.95 * open + 0.6 * reach) + 0.2 * ax, 0, -0.32 - 0.8 * R * (0.4 + 0.6 * open) - 0.3 * L * reach - 0.25 * open * on], armR: [on * (-1.0 * push - 1.2 * open + 0.55 * reach) + back * (-0.7 * push + 0.75 * open + 0.4 * reach) + 0.2 * ax, 0, 0.32 + 0.8 * L * (0.4 + 0.6 * open) + 0.3 * R * reach + 0.25 * open * on], foreL: [0.9 * push + 0.45 * open + 1.0 * reach], foreR: [0.8 * push + 0.35 * open + 1.0 * reach], handR: [-0.7],
      // forward: the left knee drives, the right is what it was driven from. Sideways: the near leg reaches and the far one trails. Back: off both, and down on the right
      legL: [on * (1.5 * push + 1.2 * open + 0.75 * reach) + back * (0.55 * push - 0.3 * open - 0.5 * reach) + ax * (0.5 * push + 0.3 * open + 0.25 * reach), 0, -0.1 - L * (0.3 * push + 0.75 * open + 0.45 * reach) + R * (0.55 * push + 0.3 * open - 0.05 * reach)], shinL: [on * (-1.75 * push - 0.95 * open - 0.25 * reach) + back * (-0.95 * push - 0.5 * open - 0.35 * reach) - ax * (0.85 * push + (L ? 0.35 : 0.95) * open + 0.45 * reach)],
      legR: [on * (-0.55 * push - 0.95 * open - 0.2 * reach) + back * (0.5 * push + 0.75 * open + 0.1 * reach) + ax * (0.5 * push + 0.3 * open + 0.25 * reach), 0, 0.1 + R * (0.3 * push + 0.75 * open + 0.45 * reach) - L * (0.55 * push + 0.3 * open - 0.05 * reach)], shinR: [on * (-0.2 * push - 0.55 * open - 1.35 * reach) + back * (-0.9 * push - 0.85 * open - 0.2 * reach) - ax * (0.85 * push + (R ? 0.35 : 0.95) * open + 0.45 * reach)], footL: [-0.35 * open * on + 0.15 * reach], footR: [-0.75 * on * (push + open) + 0.1 * reach] }, w);
    HP[1] -= (st.ground ? 0.24 * push + 0.12 * open + 0.15 * reach : 0.02) * w; two *= 1 - w; k = 34; Z.ph = back > 0.5 ? 0.42 : R > 0.5 ? 0.42 : 0.92; Z.leapt = 1; // and the run goes on from the foot that is about to come down, not from wherever it was
  }
  // and the way it is got out of: a hint of one in every dash, the whole of it when there was something to get out of (guard.js)
  if (st.step && !Z.dashing) Z.dashK = guard.evade(null, st.step, Z.dashK, false); Z.dashing = !!st.step; if (st.dodge != null && !Z.dodging) Z.dodgeK = guard.evade(F.threat, st.step, Z.dodgeK, true); Z.dodging = st.dodge != null; const wayX = st.step ? (Z.wayX = st.step.x) : Z.wayX || 0;
  if (st.dodge != null) { FT.fk = FT.fk || Z.dodgeK === "whirl" || Z.dodgeK === "hop"; guard.dodge(Z.dodgeK, st.dodge, 1, wayX); two *= 1 - smooth(0, 0.1, st.dodge) * (1 - smooth(0.72, 1, st.dodge)); k = 34; } else if (st.step) { const on = guard.dash(st.step.u, st.act || st.aiming ? 0.4 : 1, st.step.x, st.step.z); if (on > 0.05 && !st.act && !st.aiming) FT.fk = true; two *= 1 - on * 0.8; k = Math.max(k, 30); }
  if (st.skid > 0 && !FT.fk && !st.step) { const w = smooth(0, 0.55, st.skid); mixTo({ hips: [0.24, -0.32, 0], spine: [-0.18, 0.12], chest: [-0.06, 0.18], head: [-0.02, 0.05], armL: [0.95, 0, -0.85], foreL: [0.5], armR: [-0.35, 0, 0.85], foreR: [0.55] }, w); footMix([0.4, 0.09, 0, 0.3], [-0.16, 0.12], w); HP[1] -= 0.15 * w; HP[2] += 0.07 * w; k = 22; }
  st.bare = !!man && !st.hold; HOLD.R.w = HOLD.L.w = 0; if (!st.act) { Z.both = null; if (Z.ak && Z.settle) for (let i = 5; i < 11; i++) Z.settle.far[i] = i < 8 ? 0.75 : 1.3; }
  if (st.act && SWINGS[st.act.k]) {
    const K_ = st.act.k, u = st.act.t, fresh = Z.ak !== K_ || u < Z.at - 0.02 || Z.beatK == null, on = fresh && (Z.ak || Z.link) && t - (Z.struck || 0) < 0.08;
    /* The same word twice in a string is not the same picture twice: each time it comes round, the next of those there are. Only looks: what a blow is worth goes by its name, and friends and foes send the same names */
    if (fresh) { if (t - (Z.struck || -9) > 0.95) Z.nth = {}; const n = Z.nth || (Z.nth = {}); Z.beatK = n[K_] = (n[K_] == null ? -1 : n[K_]) + 1; Z.u0 = Math.min(u, 0.2); Z.trod = -1;
      // Keep the handoff immutable while the next pose is being sampled.
      Z.was = on && Z.was_ ? (Z.exit || (Z.exit = new Float64Array(33))) : null;
      if (Z.was) Z.was.set(Z.was_.subarray(0, 33)); } Z.struck = t;
    let W = cutsOf(st, K_); if (W.more) W = [W, ...W.more][Z.beatK % (W.more.length + 1)]; const secs = Z.secs = st.act.time || (fresh || !(u > Z.at) || !(dt > 0) ? Z.secs || 0.7 : clamp(lerp(Z.secs || 0.7, dt / (u - Z.at), 0.3), 0.25, 1.4)) /* a foe does not say how long it will be, and goes slower in the winding up: by how it is getting on */, set = FE && !FT.fk && FE !== FEET.drift ? (FE.on ? smooth(FE.on - 0.12, FE.on + 0.06, u) : 1) : 0, ground = (still || set > 0.5) && !FT.fk;
    const O = Z.o || (Z.o = {}); O.g = smooth(Z.u0, Math.max(0.25, Z.u0 + 0.1), u); O.beats = BLOWS[K_] && BLOWS[K_].beats;
    Z.link = !!(st.chain || st.act.then && st.act.then.length);
    const recovery = O.beats ? 0.78 : 0.68;
    O.out = 1 - smooth(recovery, 1, u) * (Z.link ? 0.24 : 1);
    O.was = Z.was; O.fresh = fresh; swing(W, u, ground, set > 0 ? { F: FE, m: (st.act.m || 0) / (F.scale || 1), v: st.speed || 0, w: set } : null, O); if (set > 0 && FE !== FEET.plant && FE !== FEET.root && W[1].feet) { const at = FE.to ? lerp(FE.from, FE.to, 0.6) : FE.on || 0.42; if (Z.trod < at && u >= at) F.footfall = W[1].feet[0][0] > W[1].feet[1][0] ? -1 : 1; } Z.trod = u;
    (Z.was_ || (Z.was_ = new Float64Array(N * 3))).set(T); const yaw = ROUND[K_] ? through(ROUND[K_], u) * RAD : 0; add(B.hips, 0, yaw, 0); handle(Z, W, u, yaw, O); RATE = dt * 15 / secs; HOLD.R.floor = HOLD.L.floor = st.ground !== false && !FT.fk;
    if (K_ === "sweep" && ground) HP[1] -= 0.3 * smooth(0, 0.25, u) * (1 - smooth(0.7, 1, u)); if (K_ === "plunge") { if (!st.ground) mixTo({ legL: [0.95, 0, -0.15], shinL: [-1.5], legR: [0.35, 0, 0.15], shinR: [-1.65], footL: [-0.4], footR: [-0.4] }, smooth(0, 0.28, u)); else HP[1] -= 0.26 * smooth(0.4, 0.47, u) * (1 - smooth(0.7, 1, u)); }
    Z.both = W.both && !(F.hold && F.hold.L) ? through([[0, W.both[0]], [0.26, W.both[0]], [0.42, W.both[1]], [0.64, W.both[2]], [1, W.both[2]]], u) : null; two = Z.both != null ? O.g * O.out : TWO[st.hold] != null && K_ !== "cast" && !W.one ? 1 : 0; if (TWO[st.hold] != null && Z.both != null) two = 1;
    if (Z.settle) { const q = 1.3 * clamp(0.45 / secs, 1, 2); for (let i = 5; i < 11; i++) Z.settle.far[i] = i > 7 || W.L ? q : Z.two > 0.3 && !fresh && u > 0.2 ? 1.1 : 0.75; /* and the left goes as quick as what it has hold of */ } // what is quick because it is meant to be is not a jump
    k = Math.max(16, (u < 0.24 ? 12 : u < 0.6 ? 34 : 14) / secs); /* by the blow's own length: in seconds, a quick one had landed before the back had heard of it */ kl = ground ? Math.max(st.act.m > 0.2 ? 55 : 24, k * 0.7) : kl;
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
  if (GO > 0) { const h = B.hips * 3, e = 1 - Math.exp(-k * dt), at = (i) => Z.cur[h + i] + (T[h + i] - Z.cur[h + i]) * e, share = Math.abs(GAIT) < 0.01 ? 1 : clamp(T[h + 1] / GAIT, 0, 1), own = T[h + 1] - GAIT * share; Z.own = Z.own == null ? own : Z.own + (own - Z.own) * e; NOW.x = at(0); NOW.y = at(1) - Z.own; NOW.z = at(2); NOW.px = Z.hp[0] + (HP[0] - Z.hp[0]) * e; NOW.pz = Z.hp[2] + (HP[2] - Z.hp[2]) * e; } else Z.own = null;
  if (!FT.fk) { HP[1] += Z.sq; if (Z.sq < -0.02) { add(B.spine, Z.sq * 1.1); add(B.head, -Z.sq * 0.65); add(B.armL, 0, 0, Z.sq * 1.6); add(B.armR, 0, 0, -Z.sq * 1.6); } leg(B.legL, B.shinL, B.footL, FT.L, -1); leg(B.legR, B.shinR, B.footR, FT.R, 1); }

  /* is this another thing than it was doing a frame ago? Then the body is put where the new one wants it, and what was left of the old is left to Settle */
  const mode = (st.act ? 1 : 0) | (st.aiming ? 2 : 0) | (st.bow != null ? 4 : 0) | (st.charge > 0 ? 8 : 0) | (st.dash ? 16 : 0) | (st.slide ? 32 : 0) | (st.ground ? 64 : 0) | (st.climb ? 128 : 0) | (st.mantle ? 256 : 0) | (st.swim ? 512 : 0) | (st.sit ? 1024 : 0) | (st.wings != null ? 2048 : 0) | (st.glide ? 4096 : 0) | (st.hang ? 8192 : 0) | (st.crouch ? 16384 : 0) | (st.dead != null ? 32768 : 0) | (st.guard ? 65536 : 0) | (st.work ? 131072 : 0) | (st.step ? 262144 : 0) | (st.dodge != null ? 524288 : 0) | (st.ride ? 1048576 : 0) | (st.parry != null ? 4194304 : 0) | (st.turned > 0.9 && !st.act ? 8388608 : 0) | (st.roll != null ? 2097152 : 0), ak = st.act ? st.act.k : "", at = st.act ? st.act.t : 0;
  const other = Z.mode != null && (mode !== Z.mode || ak !== Z.ak || at < Z.at - 0.02 || st.hold !== Z.held || (st.arm || null) !== Z.armed || (P || null) !== Z.pose || (st.bow || 0) < (Z.bowAt || 0) - 0.2 /* a string let down, or drawn again from the beginning */); Z.bowAt = st.bow || 0; Z.mode = mode; Z.ak = ak; Z.at = at; Z.held = st.hold; Z.armed = st.arm || null; Z.pose = P || null;
  if (other) { for (let i = 0; i < 51; i++) Z.cur[i] = T[i]; for (let c = 0; c < 3; c++) Z.hp[c] = HP[c]; }
  /* chase it */
  const e = 1 - Math.exp(-k * dt), el = 1 - Math.exp(-(FT.fk ? k : Math.max(kl, k)) * dt), spin = st.act && !!ROUND[st.act.k] || st.dodge != null && guard.spins(Z.dodgeK);
  for (let i = 0; i < 17; i++) { const o = i * 3, b = F.bones[i].rotation, q = i > 10 ? el : e; for (let c = 0; c < 3; c++) Z.cur[o + c] = spin && i === 0 && c === 1 ? T[1] : Z.cur[o + c] + (T[o + c] - Z.cur[o + c]) * q; if (i === 12 || i === 15) Z.cur[o] = Math.min(-0.01, Z.cur[o]); b.set(Z.cur[o], Z.cur[o + 1], Z.cur[o + 2]); }
  if (!spin && Math.abs(Z.cur[1]) > 3.2) Z.cur[1] -= Math.sign(Z.cur[1]) * TAU;
  for (let c = 0; c < 3; c++) Z.hp[c] += (HP[c] - Z.hp[c]) * (c === 1 ? el : e); const r = F.bones[0].userData.rest; F.bones[0].position.set(r.x + Z.hp[0], r.y + Z.hp[1], r.z + Z.hp[2]);
  /* perform it, then stand on what is there */
  choose(F, st, Z, v, walk, run, P, dt); WANT.L *= 1 - HAND.L; WANT.R *= 1 - HAND.R; if (st.shade) WANT.L *= 1 - clamp(st.shade * 1.4, 0, 1) * (1 - run); if (Z.poised) WANT.legs = 0; const cut = perform(F, st, Z, dt) || other || Z.ice; Z.ice = false;
  { const on = st.ground !== false && !st.swim && !st.climb && !st.mantle && !st.slide && st.dead == null && !st.sit && st.gl != null && !flesh.walks(F) ? 1 : 0, g = 1 - Math.exp(-16 * dt); Z.gl = (Z.gl || 0) + ((on ? clamp(st.gl, -0.34, 0.34) : 0) - (Z.gl || 0)) * g; Z.gr = (Z.gr || 0) + ((on ? clamp(st.gr, -0.34, 0.34) : 0) - (Z.gr || 0)) * g; Z.tilt = damp(Z.tilt || 0, on ? clamp(st.tilt || 0, -0.5, 0.5) : 0, 10, dt); const low = Math.min(Z.gl, Z.gr, 0); if (Math.abs(Z.gl) + Math.abs(Z.gr) + Math.abs(Z.tilt) > 0.012) { F.bones[0].position.y += low; plant(F, B.legL, B.shinL, B.footL, Z.gl - low, Z.tilt); plant(F, B.legR, B.shinR, B.footR, Z.gr - low, Z.tilt); } }
  /* along on your backside: the body lies to the slope, and both heels are on it, whatever the slope and whoever's legs they are */
  { Z.rise = damp(Z.rise || 0, st.slide ? clamp(st.rise || 0, -0.6, 0.6) : 0, 12, dt); Z.seat = damp(Z.seat || 0, st.slide ? 1 : 0, 18, dt); if (Z.seat > 0.02 && FT.fk && st.slide) { q5.setFromEuler(eu.set(Math.atan(Z.rise), 0, 0)); F.bones[0].quaternion.premultiply(q5); seat(F, B.legR, B.shinR, B.footR, 0.085, Z.rise, Z.seat); seat(F, B.legL, B.shinL, B.footL, 0.13, Z.rise, Z.seat); } }
  reachFor(F); wield(F, 8, WIELD.R); wield(F, 5, WIELD.L); if (st.act) { guide(F, 8, HOLD.R); guide(F, 5, HOLD.L); } archer(F);
  { const rest = TWO[st.hold], to = Z.both != null ? Z.both : rest == null ? Z.along : st.act ? Math.max(rest, -0.14) : rest; Z.two = damp(Z.two, two, st.act ? Math.max(14, 6 / (Z.secs || 0.45)) : 14, dt); if (Z.two > 0.02 && to != null) { Z.along = Z.along == null || Z.two < 0.05 ? to : damp(Z.along, to, st.act ? Math.max(24, 16 / (Z.secs || 0.45)) : 16, dt); secondHand(F, Z.along, Z.two); } const c = Z.two > 0.45 && !F.hold.L; if (F.clasp && c !== !!Z.clasped) F.clasp("L", Z.clasped = c); }
  { const p = F.bones[0].position, S = Z.settle || (Z.settle = new Settle(17, { far: 0.75, each: { 0: 3, 8: 1.3, 9: 1.3, 10: 1.3 } })), h = Z.hq || (Z.hq = { x: p.x, y: p.y, z: p.z, ox: 0, oy: 0, oz: 0 }); if (dt > 0.25 || !S.live) h.ox = h.oy = h.oz = 0; else if (cut) { h.ox = h.x - p.x; h.oy = h.y - p.y; h.oz = h.z - p.z; } const secs = st.act ? clamp((Z.secs || 0.45) * 0.3, 0.075, 0.15) : st.dash || st.step || st.dodge != null || st.stagger > 0.6 ? 0.13 : other ? (P && manner.LAST[st.pose] || Z.idled ? 0.5 : Z.leapt && !st.step ? 0.34 : 0.24) : Math.max(0.13, WANT.quick * 1.6), q = Math.exp(-dt * 6 / secs); S.run(F.bones, dt, cut, secs); if (other && !st.step) Z.leapt = 0; Z.idled = !!P && !!manner.LAST[st.pose]; h.ox *= q; h.oy *= q; h.oz *= q; h.x = p.x += h.ox; h.y = p.y += h.oy; h.z = p.z += h.oz; }
  /* The hand is put on the string itself, over whatever is left of the last movement, and may go only so far from where it was last drawn: on the string exactly once it has got there, and never there at a jump. (Going part of the way instead does not do: with the arm nearly opposite, part of the way is one way round in this frame and the other in the next.) */
  if (F.hold.L && F.hold.L.userData.string) { const b = F.bones, on = BOW.w > 0.01 && BOW.pull > 0.08, X = Z.str || (Z.str = { q: [b[8].quaternion.clone(), b[9].quaternion.clone(), b[10].quaternion.clone()], late: false }); if (on) toString_(F, BOW.w); let late = false; for (let i = 0; i < 3; i++) { const q = b[8 + i].quaternion; if ((on || X.late) && X.q[i].angleTo(q) > 42 * dt) { q6.copy(q); q.copy(X.q[i]).rotateTowards(q6, 42 * dt); late = true; } X.q[i].copy(q); if (on || X.late) { q.toArray(Z.settle.out, 32 + i * 4); Z.settle.rate.fill(0, 24 + i * 3, 27 + i * 3); } /* and Settle is told where that arm really is, or whatever cuts in next would begin from where it was not */ } X.late = late; } else Z.str = null;
  // a dash along the ground is over it and not through it: the legs there are swung and not placed, so it is the hips that see to it
  if (Z.leapt && st.ground !== false && FT.fk && st.step) F.bones[0].position.y += Math.max(0, 0.075 - Math.min(ankle(F, B.legL, B.shinL, B.footL), ankle(F, B.legR, B.shinR, B.footR)));
  /* and then it is a body. Whoever has a tail or wings to put on after this (beasts.js) has it done when they are on */
  st.off = FT.fk; if (!st.grip) st.grip = holds(st, Z); if (!F.sculpt) flesh.run(F, st, dt);
  /* which way is down, for whatever hangs from the back and the head */
  vU.set(0, 1, 0); qa.copy(F.bones[0].quaternion).multiply(F.bones[1].quaternion).multiply(F.bones[2].quaternion); vU.applyQuaternion(qa); let lay = clamp(Math.atan2(vU.z, vU.y), -1.25, 0.7), roll = clamp(-Math.atan2(vU.x, vU.y), -0.8, 0.8); vU.set(0, 1, 0); qa.multiply(F.bones[3].quaternion).multiply(F.bones[4].quaternion); vU.applyQuaternion(qa); let nod = clamp(Math.atan2(vU.z, vU.y), -1.2, 0.9); if (st.dead != null || flesh.fallen(F)) { lay = Z.lay = damp(Z.lay || 0, lay, 10, dt); roll = Z.rolled = damp(Z.rolled || 0, roll, 10, dt); nod = Z.nod = damp(Z.nod || 0, nod, 10, dt); } else { Z.lay = lay; Z.rolled = roll; Z.nod = nod; } // head over heels, down goes from one side to the other all at once
  { const h = Math.min(dt, 0.03), want = clamp(-Z.turn * 0.3 * (0.4 + run) - (st.side || 0) * 0.12 * walk, -0.6, 0.6) + Math.sin(t * 1.7) * 0.02 * (1 + (st.wind || 0)); Z.swayV += ((want - Z.sway) * 60 - Z.swayV * 7) * h; Z.sway += Z.swayV * h; }
  /* cloth and hair: three pendulums that want to hang, pushed by going fast and by the wind */
  // Integrate the flutter so a change of pace never jumps its phase.
  Z.flutter = ((Z.flutter || 0) + dt * (4 + sp * 0.8)) % TAU;
  const push = clamp(sp * 0.1 + Z.acc * 0.012 + (st.ground ? 0 : -(st.vy || 0) * 0.09) + (st.glide ? 0.55 : 0), -0.1, st.glide ? 1.5 : 1.25) + 0.05 + (st.wind || 0) * 0.07 * (1 + Math.sin(t * 2.1)); for (let i = 0; i < 3; i++) { const want = push * [0.85, 0.35, 0.22][i] + Math.sin(Z.flutter - i * 1.1) * (0.02 + sp * 0.006); Z.capeV[i] += ((want - Z.cape[i]) * 70 - Z.capeV[i] * 9) * Math.min(dt, 0.033); Z.cape[i] += Z.capeV[i] * Math.min(dt, 0.033); F.bones[17 + i].rotation.set(-Math.max(-0.05, Z.cape[i]) - (i === 0 ? lay * 0.85 : 0), 0, (i === 0 ? -roll * 0.8 : 0) + Z.sway * [0.5, 0.45, 0.35][i]); }
  // the cloak opened: stiff, wide, swept back, beating a little at the tips
  { const w = Z.wing = damp(Z.wing || 0, st.wings != null ? 1 : st.glide ? 0.55 : 0, 9, dt); for (let i = 0; i < 3; i++) { const b = F.bones[17 + i], q = i === 0 ? 1 + w * 2.1 : 1 + w * 0.22; b.scale.set(q, 1, 1); if (w > 0.02 && st.wings != null) b.rotation.x += ((i ? 0.06 : -0.12) + Math.sin(t * 9 - i) * 0.03 - b.rotation.x) * w; } }
  const G_ = going(F, st, dt), W_ = blowing(F, st, dt); if (F.drape) drape(F, st, dt, G_, W_); if (F.cape) flow(F, st, dt, Z.wing, G_, W_);
  if (F.root.visible && !F.coarse && F.hairy) hairSwing(F, st, dt, G_, W_); else { if (F.hair) F.hair.live = false; F.bones[20].rotation.set(-Z.cape[0] * 0.55 - nod * 0.75, 0, -s1 * 0.07 * walk + Z.lean + Z.sway * 0.6); F.bones[21].rotation.set(-Z.cape[1] * 0.8, 0, -s1 * 0.12 * walk + Z.sway * 0.8); }
  /* the face lives */
  F.blink -= dt; if (F.blink < 0) F.blink = 2 + Math.random() * 4; const mood = st.dead != null ? 1 : st.stagger > 0.3 || st.limp > 0.75 && Math.sin(t * 0.8) > 0.4 ? 4 : F.blink < 0.11 ? 1 : st.talk && Math.sin(t * 11) > 0 || man && man.gape ? 5 : st.act || st.charge > 0 || st.dash ? 3 : st.happy || st.wonder > 0.35 || P && manner.GLAD[st.pose] ? 2 : 0; if (st.feel && F.feel) F.feel(st.feel, dt, st.dead == null && F.blink < 0.11, man && man.gape ? 0.75 : st.talk ? 0.25 + 0.5 * Math.max(0, Math.sin(t * 11)) * (0.6 + 0.4 * Math.sin(t * 3.7)) : 0); else F.setMood(mood);
}
const NOBODY = { f: 0, m: 1, k: 0, beat: 0 };
export const POSE_NAMES = Object.keys(POSES);
