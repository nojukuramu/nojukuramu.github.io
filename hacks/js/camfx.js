/* camfx.js — what your body does to your view.
 *
 * render.js puts the camera at your eye; this says how that eye is carried:
 * the run in it, the lean into a strafe, a slide's rumble, the weight of a
 * shot, a reload you glance down at, the stagger as your shield goes.
 *
 * One rule makes all of it safe in a shooter: THE MIDDLE OF THE SCREEN IS
 * WHERE THE SHOT GOES. So whenever you could fire, this only ever rolls the
 * view about its own axis, shifts the eye a few centimetres (a shot lands
 * those few centimetres off, at any range) or changes the field of view.
 * Turning the view, which would put the crosshair metres off at a distance,
 * is allowed only with the hands busy — a reload, a draw, a swing — when no
 * trigger works. It never touches S.view. tools/validate.js holds it to this.
 *
 * What the hands do comes from viewmodel.js's own keys (`hands6`), so the head
 * follows the magazine home on the very beat the gun does and there is no
 * second set of timings to drift. The footfall is counted here and the gun's
 * walk reads it (`feel.gait`), so the two land together.
 *
 * Aimed, nearly all of it goes quiet. Settings, Controls, Camera motion scales
 * it, to nothing if wanted. No three.js in here: it is played in Node. */

import { clamp, damp, wrapAngle, bank, spring } from "./util.js";
import { LUNGE, HOOK } from "./movement.js";

/** The answer, each frame: metres right, up and back; radians; degrees of view; how much the lens tears (0..1). */
export const feel = { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, fov: 0, warp: 0, gait: 0, step: 0 };

/* Jolts: right, up, back, roll, field of view. Under-damped, so each rings past level once and settles. */
const JOLT = bank([210, 230, 230, 150, 120], [17, 17, 20, 13, 13]);
/* The head following the hands: pitch, yaw, roll. A heavy head: it trails them a little. */
const HEAD = bank([190, 190, 170], [23, 23, 20]);
const st = { run: 0, air: 0, lean: 0, turn: 0, slide: 0, slideSide: 1, charge: 0, hook: 0, climb: 0, crouch: 0, lastYaw: null, t: 0 };

export function reset() {
  for (const B of [JOLT, HEAD]) { B.x.fill(0); B.v.fill(0); B.to.fill(0); }
  Object.assign(st, { run: 0, air: 0, lean: 0, turn: 0, slide: 0, charge: 0, hook: 0, climb: 0, crouch: 0, lastYaw: null });
  Object.assign(feel, { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, fov: 0, warp: 0, step: 0 });
}

/* ---------------------------------------------------------------
   Things that happen
   --------------------------------------------------------------- */
function jolt(x, y, z, roll, fov) { const v = JOLT.v; v[0] += x; v[1] += y; v[2] += z; v[3] += roll; v[4] += fov; }
/** The lens tears for an instant: colours part at the edges (post.js, on the high tier). */
export function tear(k) { feel.warp = Math.max(feel.warp, Math.min(1, k)); }
let side = 1;
/** A shot: `weight` is how hard the gun shoves (a rifle about 1, the Condor over 3). Your view's climb is recoil, and game.js's. */
export function shot(weight) { side = Math.random() < 0.65 ? -side : side; jolt(0, 0, 0.22 * weight, side * 0.11 * weight, -9 * weight); }
/** Something hit you, from `right` and `ahead` of you (a unit direction): you are knocked the other way. */
export function hurt(dmg, right, ahead) {
  const k = clamp(dmg / 45, 0.25, 1.4);
  jolt(-right * 0.7 * k, -0.25 * k, ahead * 0.6 * k, (Math.abs(right) > 0.2 ? right : side * 0.5) * 0.75 * k, 0);
}
/** Your shield goes: a stagger, and the view sucked in and let go. */
export function shieldBroke() { side = -side; jolt(0, -0.7, 0.8, side * 1.5, -95); tear(1); }
/** Your shield evolves: a breath in, and out. */
export function shieldUp() { jolt(0, 0.35, 0, 0, -60); tear(0.45); }
/** A kill: the view closes on it for a moment. */
export function kill() { jolt(0, 0, -0.18, 0, -30); }
/** What your legs did (movement.js's events). */
export function moved(ev, b) {
  if (ev === "jump") jolt(0, -0.32, 0, 0, 14);
  else if (ev === "land") { const k = clamp((b.landSpeed || 0) / 14, 0, 1); side = -side; jolt(0, 0, -0.25 * k, side * 0.75 * k, -40 * k); }
  else if (ev === "walljump") jolt(0, -0.3, 0, (st.lean >= 0 ? 1 : -1) * 0.9, 40);
  else if (ev === "slide") { st.slideSide = sideways(b) > 0.5 ? -1 : 1; jolt(0, -0.35, -0.3, st.slideSide * 0.35, 0); }
  else if (ev === "lunge") { jolt(0, 0, -0.7, 0, 130); tear(0.3); }
  else if (ev === "pad") { jolt(0, -0.8, 0, 0, 120); tear(0.25); }
  else if (ev === "mantle") jolt(0, -0.35, -0.3, 0.45, 0);
  else if (ev === "ledgeup") jolt(0, 0.25, 0, -0.35, 0);
  else if (ev === "hookdone") jolt(0, 0.2, 0.3, 0, -40);
}
const sideways = (b) => b.vx * Math.cos(b.yaw) - b.vz * Math.sin(b.yaw);

/* ---------------------------------------------------------------
   Every frame
   --------------------------------------------------------------- */
/**
 * b: your body. ads: 0..1. h: how far a keyed reload, draw or swing has carried the gun from rest (six offsets,
 * metres then radians); busy: they have the hands, and no trigger works. yaw: where you look. m: the setting, 0..1.5.
 */
export function stepFeel(dt, b, ads, h, busy, yaw, m) {
  const hip = 1 - ads, still = m <= 0;
  st.t += dt;
  const hs = Math.hypot(b.vx, b.vz), vr = sideways(b);
  const walking = b.onGround && !b.sliding ? 1 : 0;
  // half a turn a footfall; audio.js puts one every 2.1 m
  feel.gait = (feel.gait + dt * walking * hs * Math.PI / 2.1) % (Math.PI * 2);
  feel.step = damp(feel.step, walking * Math.min(1, hs / 7), 9, dt);
  st.run = damp(st.run, b.sprinting && walking ? 1 : 0, b.sprinting ? 7 : 12, dt);
  st.crouch = damp(st.crouch, b.crouched && walking ? 1 : 0, 9, dt);

  // the walk: a figure of eight, dipping on the footfall; run, it is wider and the body is down in it
  const s1 = Math.sin(feel.gait), c2 = Math.cos(feel.gait * 2), run = st.run, k = feel.step * (1 - 0.45 * st.crouch);
  let x = s1 * (0.007 + 0.019 * run) * k, y = -(0.5 + 0.5 * c2) * (0.01 + 0.03 * run) * k - 0.02 * run * k, z = 0, roll = -s1 * (0.0022 + 0.0085 * run) * k;
  // standing still, you breathe
  const calm = 1 - Math.min(1, feel.step * 3);
  y += Math.sin(st.t * 1.5) * 0.0035 * calm; roll += Math.sin(st.t * 0.75) * 0.0014 * calm;

  // you lean the way you go, and bank into a turn taken at speed
  const rate = st.lastYaw === null || dt <= 0 ? 0 : clamp(wrapAngle(yaw - st.lastYaw) / dt, -6, 6);
  st.lastYaw = yaw;
  st.lean = damp(st.lean, clamp(-vr * 0.0036, -0.036, 0.036), 7, dt);
  st.turn = damp(st.turn, rate * 0.0075 * clamp((hs - 3) / 7, 0, 1), 6, dt);
  roll += st.lean + st.turn;

  // a slide: laid over onto one hip, and the floor going by underneath
  st.slide = damp(st.slide, b.sliding ? 1 : 0, b.sliding ? 12 : 6, dt);
  if (st.slide > 0.002) {
    const r = st.slide * clamp((hs - 2) / 10, 0, 1);
    roll += st.slideSide * st.slide * 0.075;
    x += (Math.sin(st.t * 61) + Math.sin(st.t * 43)) * 0.0016 * r; y += (Math.sin(st.t * 71 + 1) + Math.sin(st.t * 37)) * 0.0026 * r - 0.03 * st.slide;
  }
  // a long fall: the wind gets hold of you
  st.air = damp(st.air, !b.onGround && b.vy < -9 ? clamp((-b.vy - 9) / 14, 0, 1) : 0, 4, dt);
  if (st.air > 0.002) { x += Math.sin(st.t * 33) * 0.007 * st.air; y += Math.sin(st.t * 39 + 2) * 0.007 * st.air; roll += Math.sin(st.t * 27 + 1) * 0.006 * st.air; }
  // a lunge being wound up: drawn back and in, trembling harder the fuller it is
  st.charge = damp(st.charge, b.lunge === LUNGE.CHARGE ? 0.25 + 0.75 * b.lungeCharge : 0, 11, dt);
  if (st.charge > 0.002) { z += 0.06 * st.charge; const q = st.charge * st.charge; x += Math.sin(st.t * 57) * 0.0028 * q; y += Math.sin(st.t * 63 + 1) * 0.0028 * q; roll += Math.sin(st.t * 49) * 0.0022 * q; }
  // on the rope: hung from the side the hook is on
  let pull = 0;
  if (b.hook === HOOK.ON) { const dx = b.hx - b.x, dz = b.hz - b.z, d = Math.hypot(dx, dz, b.hy - b.y) || 1; pull = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / d; }
  st.hook = damp(st.hook, pull, 5, dt);
  roll -= st.hook * 0.11;
  // up a wall, hand over hand
  st.climb = damp(st.climb, b.climbing ? 1 : 0, 9, dt);
  if (st.climb > 0.002) { const p = st.t * 6.25; roll += Math.sin(p) * 0.026 * st.climb; x += Math.sin(p) * 0.03 * st.climb; y += Math.abs(Math.cos(p)) * 0.025 * st.climb; }

  // the head goes with the hands: down and over to the magazine, round with a swing, back as they finish
  HEAD.to[0] = !busy ? 0 : clamp(-h[1] * 0.42 + h[3] * 0.035, -0.09, 0.09); HEAD.to[1] = !busy ? 0 : clamp(-h[0] * 0.3 + h[4] * 0.03, -0.09, 0.09); HEAD.to[2] = clamp(-h[5] * 0.085, -0.11, 0.11);
  spring(HEAD, dt, 1); spring(JOLT, dt, 1);
  // the trigger works again: what is left of a turned head goes at once, faster than you could fire
  if (!busy) { const q = Math.exp(-dt * 40); for (const j of [0, 1]) { HEAD.x[j] *= q; HEAD.v[j] *= q; if (Math.abs(HEAD.x[j]) < 2e-4) HEAD.x[j] = 0; } }

  const J = JOLT.x, quiet = m * hip, firm = m * (0.25 + 0.75 * hip);
  feel.x = clamp((x + J[0]) * quiet, -0.09, 0.09); feel.y = clamp((y + J[1]) * quiet, -0.12, 0.07); feel.z = clamp((z + J[2]) * quiet, -0.1, 0.1);
  feel.roll = clamp((roll + HEAD.x[2]) * quiet + J[3] * firm, -0.24, 0.24);
  feel.pitch = still ? 0 : HEAD.x[0] * quiet; feel.yaw = still ? 0 : HEAD.x[1] * quiet;
  // the wound-up lunge narrows the view so that letting go can throw it wide
  feel.fov = clamp((J[4] - 9 * st.charge + 3 * st.air) * firm, -12, 14);
  feel.warp = Math.max(0, feel.warp - dt * 2.6);
  return feel;
}
