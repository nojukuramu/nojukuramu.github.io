/* skeleton.js — seventeen bones, where they are, and what a bullet hits.
 *
 * Every body in the game is posed from its movement state alone: where it is,
 * which way it faces and aims, how fast it is going and whether it is
 * crouched, sliding, climbing, in the air or lunging. No animation files, no
 * network traffic for limbs — every screen poses a body the same way from the
 * same few numbers, so the bones a hack reads, the limbs the renderer draws
 * and the hitboxes a shot is tested against are one set of points.
 *
 * Legs and arms are two-bone chains solved analytically (the knee or elbow
 * goes where the two lengths meet, bent the way a knee or elbow bends).
 *
 * The walk is a real one: a planted foot moves back under the body exactly as
 * fast as the body moves forward, so it stays where it landed on the ground,
 * and the stride lengthens with speed instead of the legs only going faster.
 *
 * Pure. Exported to the hack worker too, as the documented list of bones and
 * the pairs that make a stick figure — the "bone ESP" lesson draws LINKS. */

export const BONES = [
  "pelvis", "spine", "chest", "neck", "head",
  "l_shoulder", "l_elbow", "l_hand", "r_shoulder", "r_elbow", "r_hand",
  "l_hip", "l_knee", "l_foot", "r_hip", "r_knee", "r_foot"
];
export const BI = Object.fromEntries(BONES.map((b, i) => [b, i]));

/** Pairs of bones that make the stick figure. */
export const LINKS = [
  ["pelvis", "spine"], ["spine", "chest"], ["chest", "neck"], ["neck", "head"],
  ["chest", "l_shoulder"], ["l_shoulder", "l_elbow"], ["l_elbow", "l_hand"],
  ["chest", "r_shoulder"], ["r_shoulder", "r_elbow"], ["r_elbow", "r_hand"],
  ["pelvis", "l_hip"], ["l_hip", "l_knee"], ["l_knee", "l_foot"],
  ["pelvis", "r_hip"], ["r_hip", "r_knee"], ["r_knee", "r_foot"]
];

/** Hitboxes: capsules between two bones (the same bone twice is a sphere). */
export const HITBOXES = [
  { a: "head", b: "head", r: 0.15, part: "head" },
  { a: "neck", b: "neck", r: 0.09, part: "body" },
  { a: "chest", b: "pelvis", r: 0.2, part: "body" },
  { a: "l_shoulder", b: "l_elbow", r: 0.075, part: "arm" },
  { a: "l_elbow", b: "l_hand", r: 0.065, part: "arm" },
  { a: "r_shoulder", b: "r_elbow", r: 0.075, part: "arm" },
  { a: "r_elbow", b: "r_hand", r: 0.065, part: "arm" },
  { a: "l_hip", b: "l_knee", r: 0.1, part: "leg" },
  { a: "l_knee", b: "l_foot", r: 0.085, part: "leg" },
  { a: "r_hip", b: "r_knee", r: 0.1, part: "leg" },
  { a: "r_knee", b: "r_foot", r: 0.085, part: "leg" }
].map((h) => Object.assign(h, { ai: BI[h.a], bi: BI[h.b] }));

/* Between the legs: not a bone, a point a little below and in front of the hips' midpoint, small, and
   checked after the capsules — the body and thigh capsules cover it, so a ray that passes through it
   counts as "nut" when it would otherwise have been the body or a leg just in front. */
export const NUT_BOX = { r: 0.075, down: 0.1, fwd: 0.07, slack: 0.3 };

const THIGH = 0.46, SHIN = 0.46, UPPER = 0.29, FORE = 0.28;

/* ---------------------------------------------------------------
   The gait
   --------------------------------------------------------------- */
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const mix = (a, b, k) => a + (b - a) * k;
const TAU = Math.PI * 2;

/** Metres covered by one whole cycle (a step with each foot) at a speed: 1.3 at a stroll, 3 at a run, 3.8 at a sprint. */
export const strideOf = (speed) => clamp(0.7 + 0.42 * speed, 0.8, 4.4);
/* How far a leg can carry a planted foot, front to back. The foot is on the ground for as much of the
   cycle as that allows: most of it walking, a quarter of it sprinting, with flight in between. */
const REACH = 0.84;
const dutyOf = (speed) => Math.min(0.62, REACH / strideOf(speed));

/* An ankle's height when the foot is tipped by `p`: up on the ball of the foot (p < 0) or back on the heel. */
const ankle = (p) => 0.06 * Math.cos(p) + (p < 0 ? 0.13 : 0.05) * Math.sin(Math.abs(p));

/* One foot at `u` of its cycle (0 is the heel landing): how far along the way it travels, how high, and
   how it is tipped (toe up is positive). `along` is how squarely the foot points the way it goes: a
   sidestep does not roll, and a step backwards rolls from toe to heel. */
const F = [0, 0, 0];
function step(u, speed, run, along) {
  u -= Math.floor(u);
  const D = dutyOf(speed), T = strideOf(speed) * D;
  const strike = 0.38 - run * 0.2, push = 0.55 + run * 0.45;
  let s, tip, lift = 0;
  if (u < D) {
    const k = u / D;
    s = T * (0.5 - k);
    const off = clamp((k - 0.5) / 0.5, 0, 1);
    tip = strike * clamp(1 - k / 0.2, 0, 1) - push * off * off;
  } else {
    const t = (u - D) / (1 - D), t2 = t * t, t3 = t2 * t;
    // it leaves and lands already moving with the ground, so there is no snatch at either end
    const m = -0.55 * T * (1 - D) / D;
    s = T * (-0.5 + 3 * t2 - 2 * t3) + m * (2 * t3 - 3 * t2 + t);
    const k = smooth(t * 1.15);
    tip = mix(-push, strike, k);
    // the heel comes up behind first, higher the faster: a run folds the leg, a walk only clears the floor
    lift = (0.07 + run * 0.27) * Math.sin(Math.PI * Math.pow(t, 0.8));
  }
  tip *= along;
  F[0] = s; F[1] = ankle(tip) + lift; F[2] = tip;
}
/* Which way the hips face: towards the way they are going, as far as a body aiming ahead can turn them,
   and squarer going backwards. Continuous all the way round, so circling never snaps. */
function hipTurn(fwd, right, speed) {
  if (speed < 0.05) return 0;
  const c = fwd / speed, n = right / speed;
  return 0.7 * n * (0.5 + 0.55 * c) * smooth(speed / 1.6);
}
const runOf = (speed) => smooth((speed - 2.4) / 2.6);
const STANCE = 0.22;      // standing, the hips sit a little side-on: the left foot leads

/**
 * What a body's feet are doing beyond where they are, for drawing them: how
 * each is tipped, which way they point (radians, to the right), and how far
 * they hang free of the ground. `s` is as pose() takes it.
 */
export function feet(s, phase, out) {
  const cy = Math.cos(s.yaw), sy = Math.sin(s.yaw);
  const right = s.vx * cy - s.vz * sy, fwd = -(s.vx * sy + s.vz * cy), speed = Math.hypot(right, fwd);
  const w = smooth(speed / 0.9), turn = mix(STANCE, hipTurn(fwd, right, speed), w), run = runOf(speed);
  const along = speed > 0.05 ? (fwd * Math.cos(turn) + right * Math.sin(turn)) / speed : 0;
  out.yaw = turn;
  out.free = s.sliding || s.lunge === 2 ? 1 : s.climbing ? 0.6 : s.onGround ? 0 : 0.75;
  if (out.free || s.lunge) { out.l = out.r = 0; return out; }
  const u = (phase || 0) / TAU;
  step(u, speed, run, along); out.l = F[2] * w;
  step(u + 0.5, speed, run, along); out.r = F[2] * w;
  return out;
}

/* ---------------------------------------------------------------
   Posing
   --------------------------------------------------------------- */
/* The local frame: x right, y up, z back (forward is -z). Bones are worked out in it, in one buffer
   used over and over, since this runs for every body on every tick. */
const L = new Float64Array(BONES.length * 3);
const put = (i, x, y, z) => { L[i * 3] = x; L[i * 3 + 1] = y; L[i * 3 + 2] = z; };
/* The torso hangs together: a point of it is given upright, then turned (twist), leant forward and tipped to the right. */
const TO = { px: 0, py: 0, pz: 0, lean: 0, tip: 0 };
function torso(i, x, y, z, twist) {
  const ct = Math.cos(twist), st = Math.sin(twist), cl = Math.cos(TO.lean), sl = Math.sin(TO.lean), cr = Math.cos(TO.tip), sr = Math.sin(TO.tip);
  const x1 = x * ct - z * st, z1 = x * st + z * ct;
  const y2 = y * cl + z1 * sl, z2 = -y * sl + z1 * cl;
  put(i, TO.px + x1 * cr + y2 * sr, TO.py - x1 * sr + y2 * cr, TO.pz + z2);
}
/* A hand on something that follows the eye: the aim is the eye's, whatever the torso is doing. */
function aimed(i, x, y, z, pitch) {
  const c = Math.cos(pitch), s = Math.sin(pitch), a = BI.l_shoulder * 3, b = BI.r_shoulder * 3;
  put(i, (L[a] + L[b]) / 2 + x, (L[a + 1] + L[b + 1]) / 2 + y * c - z * s, (L[a + 2] + L[b + 2]) / 2 + y * s + z * c);
}
/* Two-bone IK: where the middle joint goes, bent towards the hint. An end out of reach is brought into it. */
function joint(ri, mi, ei, l1, l2, hx, hy, hz) {
  const r = ri * 3, m = mi * 3, e = ei * 3;
  let dx = L[e] - L[r], dy = L[e + 1] - L[r + 1], dz = L[e + 2] - L[r + 2];
  let d = Math.hypot(dx, dy, dz);
  const max = l1 + l2 - 0.004;
  if (d < 0.02) { L[m] = L[r] + hx * l1; L[m + 1] = L[r + 1] + hy * l1; L[m + 2] = L[r + 2] + hz * l1; return; }
  dx /= d; dy /= d; dz /= d;
  if (d > max) { d = max; L[e] = L[r] + dx * d; L[e + 1] = L[r + 1] + dy * d; L[e + 2] = L[r + 2] + dz * d; }
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const k = hx * dx + hy * dy + hz * dz;
  let bx = hx - dx * k, by = hy - dy * k, bz = hz - dz * k;
  const bl = Math.hypot(bx, by, bz) || 1;
  bx /= bl; by /= bl; bz /= bl;
  L[m] = L[r] + dx * a + bx * h; L[m + 1] = L[r + 1] + dy * a + by * h; L[m + 2] = L[r + 2] + dz * a + bz * h;
}

/**
 * Pose a body. `s` is anything with x, y, z, yaw, pitch, vx, vz, onGround,
 * crouched, sliding, climbing, lunge (0 idle, 1 charging, 2 dashing), eye,
 * an animation phase `phase` (radians, advanced by whoever owns it), and the
 * grapple's state and hook point (hook, hx, hy, hz), which the left hand follows.
 * vy, sprinting, and wallSlide with its normal (wsnx, wsnz) are used if they are there.
 * `hold` is "rifle", "pistol", "melee", "lance" or "throw". Writes 17 × 3 numbers.
 */
export function pose(s, hold, out) {
  out = out || new Float32Array(BONES.length * 3);
  const cy = Math.cos(s.yaw), sy = Math.sin(s.yaw), pitch = s.pitch || 0, vy = s.vy || 0;
  // velocity in the body's own frame
  const right = s.vx * cy - s.vz * sy, fwd = -(s.vx * sy + s.vz * cy);
  const speed = Math.hypot(right, fwd);
  const crouch = s.sliding ? 0 : clamp((PELVIS_EYE - (s.eye || PELVIS_EYE)) / 0.6, 0, 1);
  const air = !s.onGround && !s.climbing && !s.sliding && !s.lunge;
  const blade = hold === "melee" || hold === "lance";
  const u = (s.phase || 0) / TAU, w = smooth(speed / 0.9), run = runOf(speed);
  // how the hips rise, sway and turn through a step: high over the standing leg in a walk, lowest over it in a run
  const mid = dutyOf(speed) / 2, beat = Math.cos(TAU * 2 * (u - mid)), side = Math.cos(TAU * (u - mid)), reach = Math.cos(TAU * u);
  const walking = !air && !s.sliding && !s.climbing && !s.lunge ? w : 0;

  let hips = hipTurn(fwd, right, speed), chestTurn = hips * 0.3;
  TO.px = -side * 0.022 * (1 - run * 0.6) * walking;
  TO.py = mix(0.93, 0.915, run) - crouch * 0.42 + beat * mix(0.016, -0.03, run) * walking * (1 - crouch * 0.5);
  TO.lean = clamp(fwd * 0.026, -0.09, 0.2) + (s.sprinting ? 0.08 : 0) + crouch * 0.42;
  TO.tip = clamp(right * 0.016, -0.09, 0.09) + side * 0.02 * walking;
  // the leading leg takes its hip with it, and the shoulders turn the other way to pay for it
  hips = mix(STANCE, hips + reach * (0.1 + run * 0.08) * (right * hips + fwd >= 0 ? 1 : -1), Math.max(w, air || s.sliding ? 1 : 0));
  const counter = reach * (0.05 + run * 0.05 + (s.sprinting ? 0.14 : 0)) * walking;
  chestTurn += blade ? 0 : 0.26 * (s.sprinting ? 0 : 1);
  chestTurn -= counter;
  let nod = 0.35;                       // how much of the torso's lean the neck does not undo

  // against a wall being ridden: feet to it, body leaning out from it
  const wall = s.wallSlide ? (s.wsnx || 0) * cy - (s.wsnz || 0) * sy : 0;
  if (s.sliding) { TO.py = 0.4; TO.lean = -0.42; TO.tip = -0.1; hips = 0.25; chestTurn = 0.12; nod = -0.2; }
  if (s.wallSlide) { TO.tip = wall * 0.32; TO.px = wall * 0.06; }
  const over = s.climbing && fwd > 1.2;           // past the edge of a ledge, rather than going up its face
  if (s.climbing) { hips = 0; chestTurn = Math.sin((s.phase || 0) * 1.6) * 0.16; TO.lean = over ? 0.75 : 0.12; TO.tip = 0; TO.py = over ? 0.8 : 0.9; }
  if (s.lunge === 1) { TO.py = Math.min(TO.py, 0.68); TO.lean = 0.42; hips = 0.45; chestTurn = 0.6; }
  if (s.lunge === 2) { TO.py = 0.9; TO.lean = 0.72; hips = -0.1; chestTurn = -0.35; nod = 0.1; }
  // leaning puts the hips behind the feet, so the weight stays over them
  TO.pz = TO.lean > 0 ? Math.sin(TO.lean) * 0.32 : 0;

  put(0, TO.px, TO.py, TO.pz);
  torso(1, 0, 0.24, 0, 0); torso(2, 0, 0.46, 0, 0); torso(3, 0, 0.62, 0, 0);
  const na = TO.lean * nod;
  put(4, L[9] + Math.sin(TO.tip * 0.4) * 0.14 + (blade ? 0 : 0.012), L[10] + Math.cos(na) * 0.14, L[11] - Math.sin(na) * 0.14 - Math.sin(pitch) * 0.04);
  torso(BI.l_shoulder, -0.2, 0.52, 0, chestTurn); torso(BI.r_shoulder, 0.2, 0.52, 0, chestTurn);
  const ch = Math.cos(hips) * 0.11, sh = Math.sin(hips) * 0.11, drop = side * 0.012 * walking;
  put(BI.l_hip, TO.px - ch, TO.py - 0.04 + drop, TO.pz - sh); put(BI.r_hip, TO.px + ch, TO.py - 0.04 - drop, TO.pz + sh);

  // feet
  const l = BI.l_foot, r = BI.r_foot, py = TO.py;
  if (s.sliding) { put(l, -0.13 - wall * 0.12, 0.1, -0.8); put(r, 0.17 - wall * 0.12, 0.1, -0.2); }
  else if (over) { put(l, -0.14, py - 0.38, -0.3); put(r, 0.13, py - 0.78, 0.16); }
  else if (s.climbing) {
    const k = Math.sin((s.phase || 0) * 1.6);
    put(l, -0.17, py - 0.55 + k * 0.2, -0.27); put(r, 0.17, py - 0.55 - k * 0.2, -0.27);
  } else if (s.lunge === 2) { put(l, -0.12, py - 0.52, 0.66); put(r, 0.13, py - 0.62, 0.1); }
  else if (s.lunge === 1) { put(l, -0.16, 0.06, -0.3); put(r, 0.18, 0.12, 0.4); }
  else if (air) {
    // off one leg with the other knee driven up; tucked over the top; both reaching for the ground coming down
    const down = smooth(0.5 - vy / 9), tuck = Math.max(0, 1 - Math.abs(vy) / 5) * 0.12;
    const dx = clamp(right * 0.02, -0.12, 0.12) * (1 - down);
    put(l, mix(-0.12, -0.17, down) - dx - wall * 0.24, py - mix(0.56, 0.8, down) + tuck, mix(-0.24, -0.2, down) + TO.pz);
    put(r, mix(0.12, 0.17, down) - dx - wall * 0.24, py - mix(0.8, 0.75, down) + tuck, mix(0.3, 0.05, down) + TO.pz);
  } else {
    const dx = speed > 0.05 ? right / speed : 0, dz = speed > 0.05 ? -fwd / speed : -1;
    const along = -dz * Math.cos(hips) + dx * Math.sin(hips);
    const wide = mix(0.12, 0.075, run) + crouch * 0.03, split = 0.1 * Math.abs(dx);     // sidestepping, one foot passes in front
    const ix = 0.14 + crouch * 0.02, iz = 0.13 + crouch * 0.1;
    step(u, speed, run, along);
    put(l, mix(-ix, -wide + dx * F[0], w), mix(0.06, F[1], w), mix(-iz, dz * F[0] - split, w));
    step(u + 0.5, speed, run, along);
    put(r, mix(ix, wide + dx * F[0], w), mix(0.06, F[1], w), mix(iz, dz * F[0] + split, w));
  }
  const kx = Math.sin(hips), kz = -Math.cos(hips), spread = 0.12 + crouch * 0.25;
  joint(BI.l_hip, BI.l_knee, l, THIGH, SHIN, kx - spread, 0.2, kz); joint(BI.r_hip, BI.r_knee, r, THIGH, SHIN, kx + spread, 0.2, kz);

  // hands: on the gun, rotated with the aim about the shoulders
  const lh = BI.l_hand, rh = BI.r_hand;
  const bx = Math.sin(TAU * u) * 0.012 * walking * (0.4 + run), by = beat * 0.012 * run * walking;     // the gun rides the step
  if (over) { torso(lh, -0.24, 0.12, -0.3, 0); torso(rh, 0.24, 0.12, -0.3, 0); }
  else if (s.climbing) {
    const k = Math.sin((s.phase || 0) * 1.6);
    torso(lh, -0.22, 0.95 - k * 0.12, -0.3, 0); torso(rh, 0.22, 0.95 + k * 0.12, -0.3, 0);
  } else if (s.lunge === 2) { aimed(rh, 0.12, -0.02, -0.6, pitch); torso(lh, -0.36, 0.3, 0.2, 0); }
  else if (s.lunge === 1) { torso(rh, 0.3, 0.26, 0.2, 0); torso(lh, -0.16, 0.36, -0.36, 0); }
  else if (s.sprinting && s.onGround && blade) {
    // the arms pump against the legs, the blade carried low
    torso(rh, 0.27, 0.2 + Math.max(0, -reach) * 0.08, -0.12 + reach * 0.2, 0); torso(lh, -0.25, 0.24 + Math.max(0, reach) * 0.12, -0.16 - reach * 0.22, 0);
  } else if (s.sprinting && s.onGround && hold !== "throw") {
    // across the chest, muzzle up and away, swinging with the shoulders
    torso(rh, 0.15 + reach * 0.03, 0.25, -0.24, -counter); torso(lh, -0.12 + reach * 0.03, 0.42, -0.33, -counter);
  } else if (hold === "pistol") { aimed(rh, 0.05 + bx, 0.05 + by, -0.48, pitch); aimed(lh, -0.02 + bx, 0.02 + by, -0.45, pitch); }
  // a grenade held ready by the shoulder, the other hand out for balance
  else if (hold === "throw") { aimed(rh, 0.24 + bx, 0.04 + by, -0.22, pitch); aimed(lh, -0.12, -0.1 + by, -0.36, pitch); }
  else if (blade) { aimed(rh, 0.22 + bx, -0.2 + by, -0.32, pitch); aimed(lh, 0.02 + bx, -0.24 + by, -0.26, pitch); }
  // the stock in the shoulder, the sights just under the eye
  else { aimed(rh, 0.13 + bx, 0.03 + by, -0.31, pitch); aimed(lh, -0.01 + bx, 0.04 + by, -0.55, pitch); }
  if (s.hook) {
    // the grapple is in the left hand, pointing at its hook: the world offset turned into this body's frame
    const ls = BI.l_shoulder * 3, wx = s.hx - s.x, wz = s.hz - s.z;
    const dx = wx * cy - wz * sy - L[ls], dy = s.hy - s.y - L[ls + 1], dz = wx * sy + wz * cy - L[ls + 2];
    const k = 0.55 / (Math.hypot(dx, dy, dz) || 1);
    put(lh, L[ls] + dx * k, L[ls + 1] + dy * k, L[ls + 2] + dz * k);
  }
  joint(BI.l_shoulder, BI.l_elbow, lh, UPPER, FORE, -0.5, -0.85, 0.15); joint(BI.r_shoulder, BI.r_elbow, rh, UPPER, FORE, 0.6, -0.75, 0.25);

  for (let i = 0; i < BONES.length; i++) {
    const x = L[i * 3], z = L[i * 3 + 2];
    out[i * 3] = s.x + x * cy + z * sy;
    out[i * 3 + 1] = s.y + L[i * 3 + 1];
    out[i * 3 + 2] = s.z - x * sy + z * cy;
  }
  return out;
}
const PELVIS_EYE = 1.62;      // standing eye height: how far the eye is below it is how far a body is crouched

/** Advance a walk cycle by the ground covered: once round for every stride. In the air it idles over. */
export function stepPhase(phase, speed, dt, onGround) {
  return phase + (onGround ? speed / strideOf(speed) : 1) * dt * TAU;
}

/* ---------------------------------------------------------------
   What a ray hits
   --------------------------------------------------------------- */
/**
 * The first hitbox a ray from o along unit d meets within maxT, as
 * { t, part, box } or null. Closest points between the ray and each capsule's
 * axis; close enough to count, and the entry point backed off along the ray.
 */
export function rayBones(bones, ox, oy, oz, dx, dy, dz, maxT) {
  let best = null;
  for (const h of HITBOXES) {
    const ax = bones[h.ai * 3], ay = bones[h.ai * 3 + 1], az = bones[h.ai * 3 + 2];
    const ux = bones[h.bi * 3] - ax, uy = bones[h.bi * 3 + 1] - ay, uz = bones[h.bi * 3 + 2] - az;
    const wx = ox - ax, wy = oy - ay, wz = oz - az;
    const a = ux * ux + uy * uy + uz * uz;             // |u|²
    const b = ux * dx + uy * dy + uz * dz;             // u·d
    const c = wx * ux + wy * uy + wz * uz;             // w·u
    const e = wx * dx + wy * dy + wz * dz;             // w·d
    let t, sa;
    if (a < 1e-8) { sa = 0; t = -e; }
    else {
      const den = a - b * b;                          // |d|² = 1
      sa = den > 1e-8 ? (c - b * e) / den : 0;
      sa = Math.max(0, Math.min(1, sa));
      t = sa * b - e;
    }
    if (t < 0 || t > maxT) continue;
    const px = ox + dx * t - (ax + ux * sa), py = oy + dy * t - (ay + uy * sa), pz = oz + dz * t - (az + uz * sa);
    const d2 = px * px + py * py + pz * pz;
    if (d2 > h.r * h.r) continue;
    const te = Math.max(0, t - Math.sqrt(h.r * h.r - d2));
    if (!best || te < best.t) best = { t: te, part: h.part, box: h.a };
  }
  if (best && best.part !== "body" && best.part !== "leg") return best;
  const n = nutPoint(bones, NP);
  if (dx * NP[3] + dz * NP[4] > 0.25) return best;          // from behind it is the body, however low
  const wx = n[0] - ox, wy = n[1] - oy, wz = n[2] - oz;
  const t = wx * dx + wy * dy + wz * dz;
  if (t < 0 || t > maxT) return best;
  const px = wx - dx * t, py = wy - dy * t, pz = wz - dz * t, R = NUT_BOX.r;
  const d2 = px * px + py * py + pz * pz;
  if (d2 > R * R) return best;
  const te = Math.max(0, t - Math.sqrt(R * R - d2));
  if (best && te > best.t + NUT_BOX.slack) return best;
  return { t: best ? Math.min(best.t, te) : te, part: "nut", box: "nut" };
}
const NP = [0, 0, 0, 0, 0];
/** Where the nut box is: below and in front of the middle of the hips (forward is up × the hips' right). */
export function nutPoint(bones, out) {
  out = out || [0, 0, 0];
  const L = BI.l_hip * 3, Rr = BI.r_hip * 3;
  let rx = bones[Rr] - bones[L], rz = bones[Rr + 2] - bones[L + 2];
  const l = Math.hypot(rx, rz) || 1; rx /= l; rz /= l;
  // up × right = (rz·1 - 0, 0, 0 - 1·rx) for up = (0, 1, 0)
  const fx = rz, fz = -rx;
  out[0] = (bones[L] + bones[Rr]) / 2 + fx * NUT_BOX.fwd;
  out[1] = (bones[L + 1] + bones[Rr + 1]) / 2 - NUT_BOX.down;
  out[2] = (bones[L + 2] + bones[Rr + 2]) / 2 + fz * NUT_BOX.fwd;
  if (out.length > 3) { out[3] = fx; out[4] = fz; }          // and which way is forward, for rayBones
  return out;
}

/** Bones as { name: {x, y, z} }, for the hack API. */
export function bonesObject(bones) {
  const o = {};
  for (let i = 0; i < BONES.length; i++) o[BONES[i]] = { x: +bones[i * 3].toFixed(3), y: +bones[i * 3 + 1].toFixed(3), z: +bones[i * 3 + 2].toFixed(3) };
  return o;
}
