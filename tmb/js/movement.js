/* movement.js — how a body moves: Source's player movement, and Apex's on top.
 *
 * The core is a port of the released Source SDK's gamemovement.cpp (which is
 * Quake's pmove grown up): Friction, Accelerate, AirAccelerate with its 30
 * unit cap, TryPlayerMove's clip-and-slide against up to five planes,
 * StepMove, StayOnGround and CategorizePosition, in that order, once per tick.
 * Nothing in here says "bunny hop" or "air strafe" or "surf". They are what
 * that code does when somebody plays it well:
 *
 *   - Bunny hop.   Friction only runs on a tick that starts on the ground.
 *                  Jump on the tick you land and it never runs at all.
 *   - Air strafe.  In the air, acceleration is capped along the direction
 *                  you are asking for, not along the one you are going. Ask
 *                  for a direction almost at right angles to your velocity —
 *                  hold A or D and turn with the mouse — and every tick adds
 *                  a sliver of speed that the cap never sees.
 *   - Surf.        A slope steeper than 45 degrees is not ground. You are in
 *                  the air on it, the slope clips your fall into sideways
 *                  speed, and there is no friction to take it away.
 *
 * Two small mercies over Source, both so the techniques are learnable on a
 * phone and a 60 Hz screen without being automatic: a jump pressed on the
 * tick before landing is remembered for that one tick, and the first tick on
 * the ground has no friction either. Holding jump never hops — Source's
 * "fresh press" rule is kept, which is exactly what a bhop hack is for.
 *
 * On top of Source, the Apex-style moves: sprint, crouch-slide (downhill
 * speeds it up), wall climb (jump into a wall, then keep pushing forward; a
 * ledge within reach is grabbed and climbed over by itself — the mantle),
 * wall jump (tap jump beside a wall; your speed along the wall is kept), the
 * wall ride (slide fast along a wall and you ride it, on the ground or off it —
 * in the air it holds you up, the faster the more; jump to kick away), the melee lunge
 * (hold to stick to whatever surface you touch, release to launch where you
 * look — harder the more squarely you face away from the surface), and the
 * grapple's rope (hold to be reeled in, steer to swing; it lets go when the
 * pull is complete).
 *
 * Lifted from Hacks (hacks/js/movement.js), numbers and all, so what your hands know there works here.
 * Upgraded for a third-person game on a continent:
 *   - look and go are two directions. The body turns to face where it is going (`yaw`), so running
 *     sideways climbs the wall beside you, while the lunge and the rope still go where you look
 *     (`look`). The acceleration sees the same wished-for direction either way, so strafing is intact;
 *   - the lunge can be told its legs and its magic apart (o.melee.legs, .full): a launch with nothing behind it is only a good jump;
 *   - water: past the chest you swim, up and down with your look, and climb out over a ledge;
 *   - the sail: hold jump on the way down and the cloak holds the air (o.glide 1);
 *   - the wings: a better cloak (o.glide 2), and sprint while sailing, opens it. This is Minecraft's elytra to the
 *     letter — its per-tick sums, paid out at our tick — so a dive buys speed, pulling up spends it on height, and
 *     a push from behind (a gust of your own) is a rocket. Crouch, water or the ground folds them.
 *
 * Units are metres and seconds. One Source unit is an inch; where a constant
 * below is Source's, its original value is in the comment.
 *
 * Pure: bodies, commands and a brush world in, bodies out. The game, the
 * bots, the hack worker's movement prediction and tools/validate.js all run
 * this same file. */

import { trace, newTrace, GROUND } from "./world/brush.js"; import { pace } from "./anim/stairs.js";

export const TICK = 1 / 64;

/** Buttons in a command, one bit each. Players, bots and hacks all make these. */
export const B = { JUMP: 1, CROUCH: 2, SPRINT: 4, FIRE: 8, ADS: 16, RELOAD: 32, MELEE: 64, LUNGE: 128, HOOK: 256, ZOOM: 512, DASH: 1024, PARRY: 2048 };

export const PM = {
  gravity: 19,            // sv_gravity 800 u/s²
  jump: 6.4,              // ~1.08 m, a touch under Source's 45 units
  run: 5.4,               // cl_forwardspeed, scaled to Apex's jog
  sprint: 7.4,            // Apex's sprint
  crouch: 2.6,
  accelerate: 10,         // sv_accelerate 10 (HL2)
  airaccelerate: 12,      // sv_airaccelerate 12 (CS:GO)
  aircap: 0.76,           // the 30 u/s cap in AirAccelerate
  friction: 6,            // sv_friction 4–5.2
  stopspeed: 2.5,         // sv_stopspeed 100 u/s
  maxvelocity: 60,        // sv_maxvelocity 3500 u/s
  stepsize: 0.45,         // 18 units
  walkable: 0.7,          // a surface flatter than this is ground; steeper is a ramp to surf
  standHeight: 1.8,
  crouchHeight: 1.2,
  halfWidth: 0.4,
  eyeStand: 1.62,
  eyeCrouch: 1.02,
  jumpBuffer: 1.5 / 64,   // the one-tick mercy before landing
  slideStart: 5.8,        // slower than this and crouch is only crouch
  slideBoost: 2.0,
  slideBoostCap: 10,
  slideCooldown: 1.8,
  slideNudge: 1.0,        // every other slide still gets a push, so a slide always feels like one
  slideNudgeCap: 12,      // but never past this, and not more often than slideNudgeCooldown: tapping crouch builds nothing
  slideNudgeCooldown: 0.6,
  slideFriction: 0.35,    // proportional, per second: on the flat a boosted slide lasts about two seconds
  slideDrag: 1.0,         // m/s² on top, so a slide on the flat ends; on a slope of ~13° it holds ~9 m/s
  slideEnd: 3.2,
  climbApproach: Math.cos(25 * Math.PI / 180), // horizontal approach from straight into the wall
  climbTilt: Math.sin(12 * Math.PI / 180),     // deviation from vertical on ordinary walls
  climbSpeed: 2.35,
  climbTime: 2.4,
  climbArm: 0.55,         // a jump press makes a climb possible for this long: no press, no climb
  mantle: 4.8,
  ledgeReach: 2.45,       // how far above your feet a ledge can be caught and climbed over
  wallSlideMin: 4.6,      // a slide at least this fast beside a wall rides it. It was 7.2, which a slide is under half a second after it starts, so most of them went along the wall and never took it
  wallSlideEnd: 3.4,      // and it is ridden down to here
  wallJoin: 0.4,          // a slide that comes at a wall is turned along it, unless it comes straighter in than this (the share of it that is along the wall; about 66°)
  wallJoinKeep: 0.8,      // and keeps this much of what running into it would have cost
  slideCarry: 1,          // for this long after a slide leaves the ground, or a wall, it is still a slide to the next wall
  wallSlideFriction: 0.07,
  wallSlideDrag: 0.3,
  wallSlideStick: 3,      // m/s² into the wall, so a ride along a slightly curving run keeps its contact
  wallSlideKick: 6.5,     // the jump off a ridden wall: out from it, on top of the speed along it
  wallAirMin: 5.5,        // in the air, crouched along a wall at least this fast grips it
  wallAirFull: 15,        // and by this speed the grip is all it will ever be
  wallAirHold: 0.45,      // the share of gravity a slow ride cancels while falling …
  wallAirHoldFull: 0.88,  // … and a fast one
  wallAirFall: 7,         // the fastest a slow ride lets you sink, m/s …
  wallAirFallFull: 1.2,   // … and a fast one
  wallAirStick: 9,        // m/s² into the wall, three times the ground's: in the air nothing else holds you there
  wallPush: 5.5,
  wallUp: 6.0,
  wallCooldown: 0.18,
  wallReach: 0.35,
  lungeTap: 0.18,         // released sooner than this, a lunge is a swing
  lungeStick: 0.3,        // how near a surface must be to stick to it
  lungeMaxHold: 4,
  lungeCooldown: 0.5,
  slideSlope: 0.978,      // ground steeper than ~12° lets a crouch slide from a standstill: gravity carries it
  hookSpeed: 120,         // the grapple's hook in flight, m/s
  hookRange: 55,
  hookPull: 30,           // m/s² along the rope while it reels you in
  hookMax: 24,            // the reel never pulls you along the rope faster than this
  hookSteer: 10,          // m/s² of swing your move keys add across the rope
  hookReel: 6,            // m/s the rope shortens by itself, so a swing always closes in
  hookLift: 4.2,          // a hook fired from the ground hops you off it
  hookSwing: 22,          // how fast a swing may go round the hook (or the speed you hooked at, if more)
  hookGravity: 0.45,      // on a rope you are held up as well as pulled in: less of gravity reaches you
  hookDone: 2.0,          // this close to the hook, the pull is complete and it lets go
  hookCooldown: 0.45,
  swimDeep: 1.05,         // water past here on the body and it swims
  swim: 3.6, swimFast: 5.4, swimFriction: 2.4,
  stepSpeed: 17,          // a dash: short, level, the way your keys point, and over before you have thought about it
  stepTime: 0.19,
  stepCooldown: 0.4,
  stepLeave: 13,          // what you come out of it with. It used to be cut to a run at once, like hitting a wall nobody could see
  stepShed: 2.6,          // and that is shed a share at a time, per second, down to the pace you are asking for: carried, and not stopped
  stepStop: 5.5,          // the same with nothing asked for: feet dug in, and still a skid of a metre and more
  stepCoast: 1.2,         // the longest it can take
  wingCrashSpeed: 8, glideFall: 2.3, glideRun: 11, glideTurn: 7
};

const L_IDLE = 0, L_CHARGE = 1, L_DASH = 2;
export const LUNGE = { IDLE: L_IDLE, CHARGE: L_CHARGE, DASH: L_DASH };
/* The grapple: idle, its hook flying (game.js moves it, since it can hit people), or holding fast. */
const H_IDLE = 0, H_FLY = 1, H_ON = 2;
export const HOOK = { IDLE: H_IDLE, FLY: H_FLY, ON: H_ON };

export function newBody(x, y, z, yaw) {
  return {
    x: x || 0, y: y || 0, z: z || 0, vx: 0, vy: 0, vz: 0,
    yaw: yaw || 0, look: yaw || 0, pitch: 0, swim: false, gliding: false, wings: false, wingRecovery: 0, wingLocked: false,
    onGround: false, gnx: 0, gny: 1, gnz: 0, groundKind: "", groundTicks: -1,
    crouched: false, eye: PM.eyeStand, sprinting: false,
    sliding: false, slideCd: 0, slideNudgeCd: 0,
    climbing: false, climbYaw: yaw || 0, climbBudget: PM.climbTime, climbArm: 0,
    mantle: null,           // timed pull onto a ledge, optionally pushing out around its lip
    wallSlide: false, wsnx: 0, wsnz: 0, slidT: 0,
    wallCd: 0, lastWall: null, climbKickT: 0,
    jumpHeld: false, jumpBuf: 0, crouchHeld: false,
    lunge: L_IDLE, lungeT: 0, lungeCharge: 0, lungeStuck: false, lnx: 0, lny: 0, lnz: 0, lungeHeld: false, lungeCd: 0, lungePower: 0,
    lungeDir: [0, 0, 0], stuckOn: null, climbOn: null,   // the brush a lunge has hold of, and the one being climbed: giants.js moves you with it
    coastT: 0, stepT: 0, stepX: 0, stepZ: 0, stepCd: 0, airStep: true,      // a dash under way, and whether there is one left before you touch something again
    brace: 1, push: 0, pushX: 0, pushZ: 0,   // feet set under a blow: how much harder the ground stops you, and a step (m/s, and which way) taken on it. Set afresh each tick by whoever moves the body
    // the grapple: where its hook is, which way it flies, how long the rope is, and whom it holds (-1: the world)
    hook: H_IDLE, hx: 0, hy: 0, hz: 0, hdx: 0, hdy: 0, hdz: 0, hLen: 0, hStart: 0, hFrom: 0, hTarget: -1, hookT: 0, hookCd: 0, hookHeld: false,
    yank: null,             // set by game.js for a tick while somebody's hook holds this body: where it is pulled to
    // what a hack may change about its own body (see hackapi.js)
    gravityScale: 1, speedScale: 1, jumpScale: 1,
    ev: []
  };
}

/* ---------------------------------------------------------------
   Small helpers
   --------------------------------------------------------------- */
const TR = newTrace();
const halfH = (p) => (p.crouched ? PM.crouchHeight : PM.standHeight) / 2;
/** Sweep the body's box from feet position a to b. TR.x/y/z come back as the box centre. */
function sweep(W, p, x0, y0, z0, x1, y1, z1) {
  const h = halfH(p);
  return trace(W, x0, y0 + h, z0, x1, y1 + h, z1, PM.halfWidth, h, PM.halfWidth, TR);
}
// Horizontal capsule along local Z. Keep sideways motion and let the world
// stop the correction if a passing animal pins the player against a wall.
export function crowdContact(W, p, x, y, z, width, height, yaw = 0, length = 0) {
  const radius = PM.halfWidth + width;
  let dx = p.x - x, dz = p.z - z;
  if (Math.abs(dx) >= radius + length || Math.abs(dz) >= radius + length ||
      p.y >= y + height || p.y + 2 * halfH(p) <= y) return;
  const s = Math.sin(yaw), c = Math.cos(yaw);
  const along = Math.max(-length, Math.min(length, dx * s + dz * c));
  dx -= along * s; dz -= along * c;
  const d = Math.hypot(dx, dz);
  if (d >= radius) return;
  const nx = d > 1e-6 ? dx / d : c, nz = d > 1e-6 ? dz / d : -s;
  const out = Math.min(radius - d, 0.2);
  const x1 = p.x + nx * out, z1 = p.z + nz * out;
  const hit = sweep(W, p, p.x, p.y, p.z, x1, p.y, z1);
  // An uphill correction can hit the ground immediately. Follow its rise,
  // sweeping again so walls and low ceilings still stop the player.
  if (!hit.startsolid && hit.fraction < 1 && hit.ny >= PM.walkable) {
    const rise = hit.brush !== GROUND ? -(nx * hit.nx + nz * hit.nz) * out / hit.ny
      : W.height(x1, z1) - W.height(p.x, p.z);
    if (rise > 0 && rise <= out * 1.03)
      sweep(W, p, p.x, p.y, p.z, x1, p.y + rise + 0.001, z1);
  }
  if (!hit.startsolid) { p.x = hit.x; p.y = hit.y - halfH(p); p.z = hit.z; }
  const inward = Math.min(0, nx * p.vx + nz * p.vz);
  p.vx -= nx * inward; p.vz -= nz * inward;
}
function sweepH(W, h, x0, y0, z0, x1, y1, z1) {
  return trace(W, x0, y0 + h, z0, x1, y1 + h, z1, PM.halfWidth, h, PM.halfWidth, TR);
}
export function forward(yaw) { return [-Math.sin(yaw), 0, -Math.cos(yaw)]; }
export function right(yaw) { return [Math.cos(yaw), 0, -Math.sin(yaw)]; }
export function lookDir(yaw, pitch) { const c = Math.cos(pitch); return [-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c]; }
export const hspeed = (p) => Math.hypot(p.vx, p.vz);
export const eyeY = (p) => p.y + p.eye;

/* Source's ClipVelocity, in place on the body. */
const STOP_EPS = 0.0025;
function clipVel(p, nx, ny, nz, over) {
  const back = (p.vx * nx + p.vy * ny + p.vz * nz) * over;
  p.vx -= nx * back; p.vy -= ny * back; p.vz -= nz * back;
  const adj = p.vx * nx + p.vy * ny + p.vz * nz;
  if (adj < 0) { p.vx -= nx * adj; p.vy -= ny * adj; p.vz -= nz * adj; }
  if (p.vx > -STOP_EPS && p.vx < STOP_EPS) p.vx = 0;
  if (p.vy > -STOP_EPS && p.vy < STOP_EPS) p.vy = 0;
  if (p.vz > -STOP_EPS && p.vz < STOP_EPS) p.vz = 0;
}

/* ---------------------------------------------------------------
   TryPlayerMove: move, and where blocked, slide along what blocked you
   --------------------------------------------------------------- */
const planes = new Float64Array(15);
function slideMove(W, p, dt, flight) {
  let np = 0, tl = dt;
  const px = p.vx, py = p.vy, pz = p.vz;               // primal velocity
  let ox = p.vx, oy = p.vy, oz = p.vz;                  // original velocity
  let blocked = 0;
  const h = halfH(p);
  for (let bump = 0; bump < 4; bump++) {
    if (p.vx === 0 && p.vy === 0 && p.vz === 0) break;
    sweep(W, p, p.x, p.y, p.z, p.x + p.vx * tl, p.y + p.vy * tl, p.z + p.vz * tl);
    if (TR.allsolid) { p.vx = p.vy = p.vz = 0; return 3; }
    if (TR.fraction > 0) { p.x = TR.x; p.y = TR.y - h; p.z = TR.z; ox = p.vx; oy = p.vy; oz = p.vz; np = 0; }
    if (TR.fraction === 1) break;
    if (flight) {
      // Only velocity into this face counts. A corner may clip several faces in one tick.
      const speed = -(p.vx * TR.nx + p.vy * TR.ny + p.vz * TR.nz);
      flight.impact = Math.max(flight.impact, speed);
      if (TR.ny < even(TR) && speed > 0) {
        const bounce = Math.min(4, speed * 0.2);
        flight.x += TR.nx * bounce;
        flight.y += Math.min(0, TR.ny) * bounce;
        flight.z += TR.nz * bounce;
        flight.wall = true;
      }
    }
    if (TR.ny > even(TR)) blocked |= 1;
    if (TR.ny === 0) blocked |= 2;
    tl -= tl * TR.fraction;
    // The same plane again: a rounding error against a slanted face, not a corner. Counted twice, the
    // crease between a plane and itself has no direction and the body stopped dead halfway down every
    // steep slope. Nudge off it and carry on, as Quake III's PM_SlideMove does.
    let again = false;
    for (let i = 0; i < np; i++) if (TR.nx * planes[i * 3] + TR.ny * planes[i * 3 + 1] + TR.nz * planes[i * 3 + 2] > 0.99) { again = true; break; }
    if (again) { p.vx += TR.nx * 0.02; p.vy += TR.ny * 0.02; p.vz += TR.nz * 0.02; continue; }
    if (np >= 5) { p.vx = p.vy = p.vz = 0; break; }
    planes[np * 3] = TR.nx; planes[np * 3 + 1] = TR.ny; planes[np * 3 + 2] = TR.nz; np++;
    if (np === 1 && !p.onGround) {
      p.vx = ox; p.vy = oy; p.vz = oz;
      clipVel(p, TR.nx, TR.ny, TR.nz, 1);
      ox = p.vx; oy = p.vy; oz = p.vz;
    } else {
      let i;
      for (i = 0; i < np; i++) {
        p.vx = ox; p.vy = oy; p.vz = oz;
        clipVel(p, planes[i * 3], planes[i * 3 + 1], planes[i * 3 + 2], 1);
        let j;
        for (j = 0; j < np; j++) if (j !== i && p.vx * planes[j * 3] + p.vy * planes[j * 3 + 1] + p.vz * planes[j * 3 + 2] < 0) break;
        if (j === np) break;
      }
      if (i === np) {
        // wedged between two planes: go along the crease
        if (np !== 2) { p.vx = p.vy = p.vz = 0; break; }
        let cx = planes[1] * planes[5] - planes[2] * planes[4];
        let cy = planes[2] * planes[3] - planes[0] * planes[5];
        let cz = planes[0] * planes[4] - planes[1] * planes[3];
        const l = Math.hypot(cx, cy, cz) || 1; cx /= l; cy /= l; cz /= l;
        const d = cx * p.vx + cy * p.vy + cz * p.vz;
        p.vx = cx * d; p.vy = cy * d; p.vz = cz * d;
      }
      // turned back on ourselves: stop dead, rather than jitter in a corner
      if (p.vx * px + p.vy * py + p.vz * pz <= 0) { p.vx = p.vy = p.vz = 0; break; }
    }
  }
  return blocked;
}

/* StepMove: slide along the ground, or step up and over, whichever goes further. */
function stepMove(W, p, dt) {
  const x0 = p.x, y0 = p.y, z0 = p.z, vx0 = p.vx, vy0 = p.vy, vz0 = p.vz;
  const h = halfH(p);
  slideMove(W, p, dt);
  const dx = p.x, dy = p.y, dz = p.z, dvx = p.vx, dvy = p.vy, dvz = p.vz;
  p.x = x0; p.y = y0; p.z = z0; p.vx = vx0; p.vy = vy0; p.vz = vz0;
  sweep(W, p, x0, y0, z0, x0, y0 + PM.stepsize, z0);
  if (!TR.startsolid && !TR.allsolid) p.y = TR.y - h;
  slideMove(W, p, dt);
  sweep(W, p, p.x, p.y, p.z, p.x, p.y - PM.stepsize - 0.001, p.z);
  if (!TR.startsolid && !TR.allsolid) p.y = TR.y - h;
  if (TR.fraction < 1 && TR.ny < even(TR)) {
    p.x = dx; p.y = dy; p.z = dz; p.vx = dvx; p.vy = dvy; p.vz = dvz;
    return;
  }
  const up = (p.x - x0) ** 2 + (p.z - z0) ** 2, down = (dx - x0) ** 2 + (dz - z0) ** 2;
  if (down > up) { p.x = dx; p.y = dy; p.z = dz; p.vx = dvx; p.vy = dvy; p.vz = dvz; }
  else p.vy = dvy;
}

/* StayOnGround: walking down a slope or a step keeps your feet on it. */
function stayOnGround(W, p) {
  const h = halfH(p);
  sweep(W, p, p.x, p.y, p.z, p.x, p.y + 0.05, p.z);
  const sy = TR.y - h;
  sweep(W, p, p.x, sy, p.z, p.x, p.y - PM.stepsize, p.z);
  if (TR.fraction > 0 && TR.fraction < 1 && !TR.startsolid && TR.ny >= even(TR)) {
    const ny = TR.y - h;
    if (Math.abs(p.y - ny) > 0.0005) p.y = ny;
  }
}

/* ---------------------------------------------------------------
   Friction, acceleration
   --------------------------------------------------------------- */
function friction(p, dt) {
  const speed = Math.hypot(p.vx, p.vy, p.vz);
  if (speed < 0.01) return;
  // out of a dash: only what is over your own pace is shed, and slowly. Feet set for a blow (brace) stop you as they always do
  if (p.coastT > 0 && !(p.brace > 1)) {
    const top = p.asks || 0; if (speed > Math.max(top, 2)) { const ns = (top + (speed - top) * Math.exp(-(top > 1 ? PM.stepShed : PM.stepStop) * (p.brace || 1) * dt)) / speed; p.vx *= ns; p.vz *= ns; if (speed * ns - top > 0.25) return; }
    p.coastT = 0; return;
  }
  const control = speed < PM.stopspeed ? PM.stopspeed : speed;
  const drop = control * PM.friction * (p.brace || 1) * (p.slick ? 0.09 : 1) * dt; // p.slick: whoever moves this body says it stands on ice
  const ns = Math.max(0, speed - drop) / speed;
  p.vx *= ns; p.vy *= ns; p.vz *= ns;
}
function accelerate(p, wx, wz, wishspeed, accel, dt) {
  const cur = p.vx * wx + p.vz * wz;
  const add = wishspeed - cur;
  if (add <= 0) return;
  let a = accel * (p.slick ? 0.22 : 1) * dt * wishspeed;
  if (a > add) a = add;
  p.vx += a * wx; p.vz += a * wz;
}
function airAccelerate(p, wx, wz, wishspeed, accel, dt) {
  const capped = wishspeed > PM.aircap ? PM.aircap : wishspeed;
  const cur = p.vx * wx + p.vz * wz;
  const add = capped - cur;
  if (add <= 0) return;
  let a = accel * wishspeed * dt;       // the uncapped speed, as Source has it
  if (a > add) a = add;
  p.vx += a * wx; p.vz += a * wz;
}

/* What is left of a dash goes where you point it, a little at a time and at no gain. Asked for less than sideways, it is braking, and shedding does that. */
function steer(p, w, dt) {
  const s = Math.hypot(p.vx, p.vz); if (!(w[2] > 0) || s < 1) return; const x = p.vx / s, z = p.vz / s; if (x * w[0] + z * w[1] < 0.1) { p.asks = 0; return; }
  const k = 1 - Math.exp(-5 * dt), nx = x + (w[0] - x) * k, nz = z + (w[1] - z) * k, l = Math.hypot(nx, nz) || 1; p.vx = nx / l * s; p.vz = nz / l * s;
}
/** The direction and speed a command asks for, flat on the ground. */
function wish(p, cmd, maxspeed) {
  const f = forward(p.yaw), r = right(p.yaw);
  const fm = clamp1(cmd.fwd), sm = clamp1(cmd.side);
  let wx = f[0] * fm + r[0] * sm, wz = f[2] * fm + r[2] * sm;
  const l = Math.hypot(wx, wz);
  if (l < 1e-6) return [0, 0, 0];
  const speed = Math.min(1, l) * maxspeed;
  return [wx / l, wz / l, speed];
}
/* On a flight of stairs you go as fast as your legs can take it: so many treads to a stride (one at a walk, two at a run, three at a sprint, on an ordinary stair), and strides as fast as strides go. Across it, as on any floor. Only
   what is asked for is changed, so what you bring to the stair is shed by friction like any other pace, and jumps, slides, dashes and ropes know nothing of it. */
function onStair(p, w) {
  const f = p.onGround && p.groundBrush && p.groundBrush.stair; if (!f || !(w[2] > 0)) return w;
  const up = w[0] * f.dx + w[1] * f.dz, a = Math.abs(up); if (a > 0.2) w[2] = Math.min(w[2], pace(f, w[2], up) / a); return w;
}
const clamp1 = (v) => (typeof v === "number" && isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);

export function maxSpeed(p, o) {
  const base = p.sprinting ? PM.sprint : p.crouched ? PM.crouch : PM.run;
  return base * (o && o.speedMul ? o.speedMul : 1) * p.speedScale;
}

/* ---------------------------------------------------------------
   Ducking, sliding
   --------------------------------------------------------------- */
/* In Hacks, as in Source, a crouch in the air pulls the feet up 0.6 m at once and lets them down again at once. Through your own eyes nobody
   sees it; from behind, hopping from slide to slide, the whole body and the view with it jumped half a metre twice a hop. Here the head comes
   down instead and the feet stay on their arc. */
function duck(W, p, want) {
  if (want) { p.crouched = true; return; }
  if (p.crouched && !sweepH(W, PM.standHeight / 2, p.x, p.y, p.z, p.x, p.y, p.z).startsolid) { p.crouched = false; p.sliding = false; }
}
/* Ground steep enough that gravity along it beats a slide's friction: a crouch there slides from a
   standstill, and a slide there never runs out — before, crouching on a ramp to slide down it froze you. */
const downhill = (p) => p.onGround && p.gny < PM.slideSlope;
function startSlide(p, boost) {
  const s = hspeed(p);
  if (s < PM.slideStart) {
    if (!downhill(p)) return false;
    p.sliding = true;
    p.ev.push("slide");
    return true;
  }
  p.sliding = true;
  // the full boost on a fresh crouch, once per cooldown; otherwise — on its cooldown, or a slide out of a
  // landing — a smaller push, so no slide starts dead
  let add = 0;
  if (boost && p.slideCd <= 0 && s < PM.slideBoostCap) { add = PM.slideBoost; p.slideCd = PM.slideCooldown; }
  else if (p.slideNudgeCd <= 0 && s < PM.slideNudgeCap) add = Math.min(PM.slideNudge, PM.slideNudgeCap - s);
  if (add > 0) {
    const k = (s + add) / s;
    p.vx *= k; p.vz *= k;
    p.slideNudgeCd = PM.slideNudgeCooldown;
  }
  p.ev.push("slide");
  return true;
}
function slideTick(p, cmd, dt) {
  const s = hspeed(p);
  // gravity along the slope: nothing on the flat, a push down any hill
  const g = PM.gravity * p.gravityScale;
  p.vx += g * p.gnx * p.gny * dt;
  p.vz += g * p.gnz * p.gny * dt;
  if (s > 0.01) {
    const fr = p.wallSlide ? PM.wallSlideFriction : PM.slideFriction, dr = p.wallSlide ? PM.wallSlideDrag : PM.slideDrag;
    const ns = Math.max(0, s - (s * fr + dr) * dt) / s;
    p.vx *= ns; p.vz *= ns;
  }
  // leaning into a ridden wall keeps you on it
  if (p.wallSlide) { p.vx -= p.wsnx * PM.wallSlideStick * dt; p.vz -= p.wsnz * PM.wallSlideStick * dt; }
  const w = wish(p, cmd, 1.2);
  if (w[2] > 0) accelerate(p, w[0], w[1], w[2], 6, dt);
  if (hspeed(p) < PM.slideEnd && !downhill(p)) p.sliding = false;
}

/* ---------------------------------------------------------------
   Walls: what is in front, what is beside
   --------------------------------------------------------------- */
const wallN = [0, 0, 0];
/* What is flat enough to stand on, and steep enough to climb. A giant has no floors and no walls, only a back and a leg, so on one both are taken more kindly. */
const hide = (t) => !!(t.brush && t.brush.giant), even = (t) => (hide(t) ? 0.52 : PM.walkable), sheer = (t) => (hide(t) ? 0.62 : 0.35);
function wallAhead(W, p, at) {
  const f = forward(p.climbing ? p.climbYaw : p.yaw);
  const y = p.y + (at != null ? at : p.crouched ? 0.8 : 1.1);
  trace(W, p.x, y, p.z, p.x + f[0] * (PM.halfWidth + 0.45), y, p.z + f[2] * (PM.halfWidth + 0.45), 0.15, 0.15, 0.15, TR);
  if (TR.fraction === 1 || TR.startsolid) return null;
  // Be strict on entry, then tolerate seams and changes of slope on a climb.
  // Judge approach in plan so wall tilt doesn't narrow the input cone twice.
  const into = -(f[0] * TR.nx + f[2] * TR.nz);
  const tilt = p.climbing || hide(TR) ? sheer(TR) : PM.climbTilt;
  const approach = p.climbing ? (hide(TR) ? 0.4 : 0.55) : PM.climbApproach * Math.hypot(TR.nx, TR.nz);
  if (Math.abs(TR.ny) < tilt && into >= approach) {
    p.climbYaw = Math.atan2(TR.nx, TR.nz);
    p.climbOn = TR.brush; wallN[0] = TR.nx; wallN[1] = TR.ny; wallN[2] = TR.nz;
    return wallN;
  }
  return null;
}
const DIRS8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7071, 0.7071], [0.7071, -0.7071], [-0.7071, 0.7071], [-0.7071, -0.7071]];
function wallBeside(W, p) {
  let best = 2, bn = null;
  const r = PM.wallReach;
  for (const d of DIRS8) {
    sweep(W, p, p.x, p.y, p.z, p.x + d[0] * r, p.y, p.z + d[1] * r);
    if (TR.fraction < best && TR.fraction < 1 && !TR.startsolid && Math.abs(TR.ny) < sheer(TR)) { best = TR.fraction; bn = [TR.nx, TR.ny, TR.nz]; }
  }
  return bn;
}
function tryWallJump(W, p) {
  if (p.wallCd > 0 || p.lunge !== L_IDLE) return false;
  const n = wallBeside(W, p);
  if (!n) return false;
  const hl = Math.hypot(n[0], n[2]) || 1, nx = n[0] / hl, nz = n[2] / hl;
  const plane = p.x * nx + p.z * nz;
  // the same wall twice in a row is a ladder, not a technique
  if (p.lastWall && p.lastWall[0] * nx + p.lastWall[1] * nz > 0.95 && Math.abs(plane - p.lastWall[2]) < 0.8) return false;
  const vn = p.vx * nx + p.vz * nz;
  const tx = p.vx - vn * nx, tz = p.vz - vn * nz;
  const out = Math.max(vn, 0) + PM.wallPush;
  p.vx = tx + nx * out; p.vz = tz + nz * out;
  p.vy = Math.max(p.vy, PM.wallUp * p.jumpScale);
  p.wallCd = PM.wallCooldown;
  p.lastWall = [nx, nz, plane];
  p.climbing = false;
  p.ev.push("walljump");
  return true;
}
// Use the grip already established, even when the chest has cleared the lip.
function climbKick(p) {
  const m = p.mantle;
  const nx = m ? -m.fx : Math.sin(p.climbYaw), nz = m ? -m.fz : Math.cos(p.climbYaw);
  p.climbing = false;
  p.climbOn = p.mantle = null;
  // This press belongs to the kick. It must not also arm a new climb.
  p.climbArm = p.jumpBuf = 0;
  p.vx = nx * PM.wallPush; p.vz = nz * PM.wallPush;
  p.vy = m ? PM.wallUp * p.jumpScale : Math.max(p.vy, PM.wallUp * 0.85 * p.jumpScale);
  p.climbKickT = p.wallCd = PM.wallCooldown;
  p.lastWall = [nx, nz, p.x * nx + p.z * nz];
  p.ev.push("walljump");
}

/* ---------------------------------------------------------------
   Ledges: the mantle
   --------------------------------------------------------------- */
/*
 * Apex's mantle: climbing (or jumping) into a wall whose top is within your
 * reach, the hands catch the edge and the body is pulled up and over onto it,
 * by itself, whatever you do. Found by dropping a small box onto the space in
 * front of you from a little above your reach: if it lands on ground there,
 * and a body fits on top, and nothing is in the way going up then over, that
 * is a ledge. Pure geometry, so a bot, a hack's physics.simulate and the
 * validator all mantle the same way.
 */
const LTR = newTrace();
function startMantle(W, p) {
  const f = forward(p.swim ? p.yaw : p.climbYaw);
  const ahead = PM.halfWidth + 0.5;
  const fx = p.x + f[0] * ahead, fz = p.z + f[2] * ahead;
  trace(W, fx, p.y + PM.ledgeReach + 0.15, fz, fx, p.y + 0.3, fz, 0.12, 0.05, 0.12, LTR);
  if (LTR.startsolid || LTR.allsolid || LTR.fraction >= 1 || LTR.ny < even(LTR)) return false;
  const top = LTR.y - 0.05 + 0.03;
  if (top < p.y + 0.55) return false;                 // a step, not a ledge: walking deals with it
  const on = PM.halfWidth * 2 + 0.3;
  const lx = p.x + f[0] * on, lz = p.z + f[2] * on;
  // standing on it if a body fits there, crouched if only a crouch does
  const crouch = !fits(W, lx, top, lz, false);
  if (crouch && !fits(W, lx, top, lz, true)) return false;
  const was = p.crouched;
  p.crouched = crouch;
  // up the face, then over the edge: both must be clear
  sweep(W, p, p.x, p.y, p.z, p.x, top, p.z);
  const upOk = TR.fraction === 1 && !TR.startsolid;
  sweep(W, p, p.x, top, p.z, lx, top, lz);
  const overOk = TR.fraction === 1 && !TR.startsolid;
  if (!upOk || !overOk) { p.crouched = was; return false; }
  p.climbOn = LTR.brush;
  if (crouch) p.eye = Math.min(p.eye, PM.eyeCrouch + 0.3);
  const rise = top - p.y;
  // up the face, then over: a little longer the higher the ledge, never a slow crawl
  p.mantle = { t: 0, up: 0.16 + rise * 0.12, over: 0.17, x0: p.x, y0: p.y, z0: p.z, x1: lx, y1: top, z1: lz, fx: f[0], fz: f[2], rise };
  return beginPull(p);
}

// An eave blocks the vertical sweep. Find its outside face with the whole
// body just above contact, then check the retreat, lift and return separately.
function roundLip(W, p) {
  if (p.climbOn?.giant) return false;
  sweep(W, p, p.x, p.y, p.z, p.x, p.y + 0.28, p.z);
  if (TR.fraction === 1 || TR.startsolid || TR.ny > -0.5 || hide(TR)) return false;
  const [fx, , fz] = forward(p.climbYaw), reach = 1.15, h = halfH(p);
  const low = TR.y - h + 0.06, bx = p.x - fx * reach, bz = p.z - fz * reach;
  sweep(W, p, bx, low, bz, p.x, low, p.z);
  if (TR.startsolid || TR.fraction === 1 || -(TR.nx * fx + TR.nz * fz) < 0.65) return false;
  const back = reach * (1 - TR.fraction) + 0.055;
  const x = p.x - fx * back, z = p.z - fz * back;
  sweep(W, p, p.x, p.y, p.z, x, p.y, z);
  if (TR.startsolid || TR.fraction < 1) return false;

  // Probe just inside the rim. A thin trim may have another wall behind
  // it, so stop the return at that wall and continue climbing in one move.
  const inset = PM.halfWidth * (Math.abs(fx) + Math.abs(fz)) + 0.11;
  const sx = x + fx * inset, sz = z + fz * inset;
  trace(W, sx, p.y + 3.25, sz, sx, low + h - 0.08, sz, 0.025, 0.025, 0.025, LTR);
  const rim = !LTR.startsolid && LTR.fraction < 1 && LTR.ny >= even(LTR);
  const top = rim ? LTR.y + 0.012 : low + 1.15;
  sweep(W, p, x, p.y, z, x, top, z);
  if (TR.startsolid || TR.fraction < 1) return false;
  sweep(W, p, x, top, z, p.x + fx, top, p.z + fz);
  if (TR.startsolid || hide(TR)) return false;
  const lx = TR.x, lz = TR.z, caught = TR.fraction < 1 && -(fx * TR.nx + fz * TR.nz) > 0.65;
  if ((!rim && !caught) || (TR.fraction < 1 && !caught)) return false;
  if (caught) {
    trace(W, lx, top + 1.1, lz, lx + fx * 0.85, top + 1.1, lz + fz * 0.85, 0.15, 0.15, 0.15, TR);
    if (TR.fraction === 1 || TR.startsolid || Math.abs(TR.ny) >= sheer(TR)) return false;
  } else {
    sweep(W, p, lx, top, lz, lx, top - 0.06, lz);
    if (TR.fraction === 1 || TR.ny < even(TR)) return false;
  }
  const out = 0.1 + back * 0.09, rise = top - p.y;
  p.mantle = { t: 0, out, back, up: out + 0.15 + rise * 0.09, over: 0.12 + Math.hypot(lx - x, lz - z) * 0.07,
    x0: p.x, y0: p.y, z0: p.z, x1: lx, y1: top, z1: lz, fx, fz, rise, caught, rim };
  return beginPull(p);
}

function beginPull(p) {
  p.climbing = false; p.sliding = false; p.wallSlide = false; p.climbArm = 0;
  p.vx = p.vy = p.vz = 0;
  p.ev.push("mantle");
  return true;
}
const smooth = (k) => k * k * (3 - 2 * k);
/** How far through a mantle a body is, 0..1, for the camera and the arms. */
export const mantleOf = (p) => (p.mantle ? Math.min(1, p.mantle.t / (p.mantle.up + p.mantle.over)) : 0);
function mantleTick(W, p, dt) {
  const m = p.mantle;
  m.t += dt;
  // straight up the face until the feet clear the top, then forward onto it: one after the other, so the
  // body never drags against the edge it is climbing over
  const out = m.out || 0, back = out ? m.back * smooth(Math.min(1, m.t / out)) : 0;
  const up = smooth(Math.max(0, Math.min(1, (m.t - out) / (m.up - out)))), over = smooth(Math.max(0, Math.min(1, (m.t - m.up) / m.over)));
  const x = m.x0 + (m.x1 - m.x0) * over - m.fx * back * (1 - over), y = m.y0 + (m.y1 - m.y0) * up, z = m.z0 + (m.z1 - m.z0) * over - m.fz * back * (1 - over);
  const px = p.x, py = p.y, pz = p.z, h = halfH(p);
  // A tick straddling the launch must finish moving out before rising.
  if (out && m.t - dt < out && m.t >= out) {
    sweep(W, p, px, py, pz, x, py, z);
    if (!TR.startsolid) { p.x = TR.x; p.z = TR.z; }
  }
  sweep(W, p, p.x, p.y, p.z, p.x, y, p.z);
  if (!TR.startsolid) p.y = TR.y - h;
  sweep(W, p, p.x, p.y, p.z, x, p.y, z);
  if (!TR.startsolid) { p.x = TR.x; p.z = TR.z; }
  // the velocity is the movement, so drawing between ticks and anything reading speed sees it
  p.vx = (p.x - px) / dt; p.vy = (p.y - py) / dt; p.vz = (p.z - pz) / dt;
  if (m.t < m.up + m.over) return;
  p.mantle = null;
  if (Math.hypot(p.x - m.x1, p.y - m.y1, p.z - m.z1) > 0.06) {
    p.vx = p.vy = p.vz = 0;
    categorize(W, p);
    return;
  }
  if (m.caught) {
    p.climbBudget = Math.max(0, p.climbBudget - m.up - m.over);
    p.vx = p.vz = 0;
    p.vy = PM.climbSpeed;
    p.climbing = true;
    return;
  }
  p.vx = m.fx * 3; p.vz = m.fz * 3; p.vy = 0;
  categorize(W, p);
  if (p.onGround) p.ev.push("ledgeup");
}

/* ---------------------------------------------------------------
   The wall ride: a fast slide along a wall
   --------------------------------------------------------------- */
/* A slide and the ride after it are one movement. Coming at a wall aslant, a slide used to be clipped against it like a run: at 45° three tenths of the speed was gone, and
   what was left was too slow to ride. So the wall is seen coming, and the slide is turned along it, for a fifth of that price. Not a kerb (it is tried again from
   a step up), not straight in (that is only a wall), and never faster than it came. */
function wallMet(W, p, dt, far) {
  const s = hspeed(p); if (s < PM.wallSlideMin) return null;
  const r = ((far || 0.12) + s * dt) / s, dx = p.vx * r, dz = p.vz * r;
  sweep(W, p, p.x, p.y, p.z, p.x + dx, p.y, p.z + dz);
  if (TR.fraction === 1 || TR.startsolid || Math.abs(TR.ny) >= sheer(TR)) return null;
  const l = Math.hypot(TR.nx, TR.nz) || 1, nx = TR.nx / l, nz = TR.nz / l, vn = p.vx * nx + p.vz * nz;
  if (vn >= 0 || Math.sqrt(Math.max(0, s * s - vn * vn)) < s * PM.wallJoin) return null;
  if (p.onGround) { sweep(W, p, p.x, p.y + PM.stepsize, p.z, p.x + dx, p.y + PM.stepsize, p.z + dz); if (TR.fraction === 1) return null; }
  return [nx, nz, vn, s];
}
function joinWall(W, p, dt) {
  const m = wallMet(W, p, dt); if (!m) return;
  const [nx, nz, vn, s] = m, tx = p.vx - vn * nx, tz = p.vz - vn * nz, along = Math.hypot(tx, tz), k = (along + (s - along) * PM.wallJoinKeep) / along;
  p.vx = tx * k - nx * 0.5; p.vz = tz * k - nz * 0.5;   // and a little into it, so that contact is made
}
/* Riding: sliding on the ground, fast, with a wall at your side and your speed along it rather
   than into it or away from it. A ridden wall takes almost nothing off the slide (the wall
   carries you, not the floor), and jump kicks you off it, keeping the speed along it. */
function wallRide(W, p, dt) {
  joinWall(W, p, dt);
  const s = hspeed(p);
  if (!p.sliding || !p.onGround || s < (p.wallSlide ? PM.wallSlideEnd : PM.wallSlideMin)) return endRide(p);
  const n = wallBeside(W, p);
  if (!n) return endRide(p);
  const hl = Math.hypot(n[0], n[2]) || 1, nx = n[0] / hl, nz = n[2] / hl;
  const vn = p.vx * nx + p.vz * nz;
  if (Math.abs(vn) > s * 0.5) return endRide(p);
  if (!p.wallSlide) { p.wallSlide = true; p.ev.push("wallslide"); }
  p.wsnx = nx; p.wsnz = nz;
  return true;
}
/* Off the ground the ride goes on, and can start: crouched, fast, along a wall. Nothing under you
   carries you any more, so the wall has to — it pulls you in harder than on the ground, and it
   holds you up, more the faster you go along it: at a jog you sink, at a sprint-slide you barely
   do. Only the fall is held up; a ride going up still slows as any jump does, so it is never a
   way to climb. Kept to a crouch so a wall jump, a climb or a swing past a wall is not caught. */
function airRide(W, p, crouch, dt) {
  // out of a slide, or off another wall, it is met as a slide meets it; any other crouch in the air still has to come along the wall by itself
  if (crouch && p.slidT > 0 && !p.wallSlide && !p.climbing && p.lunge === L_IDLE && p.hook !== H_ON) joinWall(W, p, dt);
  const s = hspeed(p);
  if (!crouch || p.climbing || p.lunge !== L_IDLE || p.hook === H_ON || s < (p.wallSlide ? PM.wallAirMin - 1.5 : PM.wallAirMin)) return endRide(p);
  const n = wallBeside(W, p);
  if (!n) return endRide(p);
  const hl = Math.hypot(n[0], n[2]) || 1, nx = n[0] / hl, nz = n[2] / hl;
  const vn = p.vx * nx + p.vz * nz;
  if (Math.abs(vn) > s * 0.5) return endRide(p);
  if (!p.wallSlide) { p.wallSlide = true; p.ev.push("wallslide"); }
  p.wsnx = nx; p.wsnz = nz;
  // the wall's light touch, as on the ground: it barely slows you
  const ns = Math.max(0, s - (s * PM.wallSlideFriction + PM.wallSlideDrag) * dt) / s;
  p.vx *= ns; p.vz *= ns;
  // stuck to it: drifting away from the wall is damped, and you are drawn in
  const out = Math.max(0, p.vx * nx + p.vz * nz) * Math.min(1, dt * 10) + PM.wallAirStick * dt;
  p.vx -= nx * out; p.vz -= nz * out;
  // and a fall already faster than this ride allows is caught, over a few ticks rather than at once
  if (p.vy < 0) {
    const cap = PM.wallAirFall + (PM.wallAirFallFull - PM.wallAirFall) * rideGrip(p);
    if (p.vy < -cap) p.vy += (-cap - p.vy) * Math.min(1, dt * 8);
  }
  return true;
}
/** How hard a ride in the air holds on, 0..1, by the speed along the wall. */
function rideGrip(p) { return Math.max(0, Math.min(1, (hspeed(p) - PM.wallAirMin) / (PM.wallAirFull - PM.wallAirMin))); }
/** The share of gravity that reaches a body: all of it, except falling on a ridden wall. */
function rideFall(p) {
  if (!p.wallSlide || p.onGround || p.vy > 0) return 1;
  return 1 - (PM.wallAirHold + (PM.wallAirHoldFull - PM.wallAirHold) * rideGrip(p));
}
function endRide(p) { if (p.wallSlide) { p.wallSlide = false; p.ev.push("wallslideend"); } return false; }
function rideKick(p) {
  const nx = p.wsnx, nz = p.wsnz, vn = p.vx * nx + p.vz * nz;
  const tx = p.vx - vn * nx, tz = p.vz - vn * nz, out = Math.max(vn, 0) + PM.wallSlideKick;
  p.vx = tx + nx * out; p.vz = tz + nz * out;
  p.vy = PM.wallUp * p.jumpScale;
  p.onGround = false; p.groundTicks = -1; p.sliding = false; p.wallSlide = false;
  p.wallCd = PM.wallCooldown;
  p.lastWall = [nx, nz, p.x * nx + p.z * nz];
  p.ev.push("walljump");
}

/* ---------------------------------------------------------------
   The lunge
   --------------------------------------------------------------- */
const STICK_DIRS = [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]];
function stick(W, p) {
  if (p.onGround) { p.stuckOn = p.groundBrush; return setStuck(p, p.gnx, p.gny, p.gnz); }
  const h = halfH(p);
  let best = 2, bx = 0, by = 0, bz = 0, n = null;
  const dirs = STICK_DIRS.slice();
  const s = Math.hypot(p.vx, p.vy, p.vz);
  if (s > 0.5) dirs.push([p.vx / s, p.vy / s, p.vz / s]);
  for (const d of dirs) {
    sweep(W, p, p.x, p.y, p.z, p.x + d[0] * PM.lungeStick, p.y + d[1] * PM.lungeStick, p.z + d[2] * PM.lungeStick);
    if (TR.fraction < 1 && !TR.startsolid && TR.fraction < best) { best = TR.fraction; p.stuckOn = TR.brush; n = [TR.nx, TR.ny, TR.nz]; bx = TR.x; by = TR.y - h; bz = TR.z; }
  }
  if (!n) return false;
  p.x = bx; p.y = by; p.z = bz;
  return setStuck(p, n[0], n[1], n[2]);
}
function setStuck(p, nx, ny, nz) {
  p.lungeStuck = true; p.lnx = nx; p.lny = ny; p.lnz = nz;
  p.vx = p.vy = p.vz = 0;
  p.sliding = false; p.climbing = false;
  p.ev.push("stick");
  return true;
}
/**
 * How hard a lunge launches, 0..1, before the weapon's own speed: the charge,
 * and how squarely you look away from the surface you are stuck to. Looking
 * into the surface skims along it, weakly. Exported for the HUD, the hack API
 * and the checks, so all three agree with the launch itself.
 */
export function lungeFactor(charge, stuck, nx, ny, nz, dir) {
  const c = 0.35 + 0.65 * Math.max(0, Math.min(1, charge));
  if (!stuck) return c * 0.45;
  const perp = dir[0] * nx + dir[1] * ny + dir[2] * nz;
  return c * (perp <= 0 ? 0.3 : 0.3 + 0.7 * perp);
}
function release(W, p, m) {
  const tap = p.lungeT < PM.lungeTap;
  const stuck = p.lungeStuck;
  p.lungeStuck = false;
  if (tap) { p.lunge = L_IDLE; p.ev.push("swing"); return; }
  let dir = lookDir(p.look, p.pitch);
  const f = lungeFactor(p.lungeCharge, stuck, p.lnx, p.lny, p.lnz, dir);
  if (stuck) {
    const perp = dir[0] * p.lnx + dir[1] * p.lny + dir[2] * p.lnz;
    if (perp < 0) {
      // looking into the surface: skim along it instead of through it
      const d = [dir[0] - p.lnx * perp, dir[1] - p.lny * perp, dir[2] - p.lnz * perp];
      const l = Math.hypot(d[0], d[1], d[2]) || 1;
      dir = [d[0] / l, d[1] / l, d[2] / l];
    }
  }
  const spd = m.speed * f, c = 0.35 + 0.65 * p.lungeCharge;
  if (m.legs) {
    // legs push off whatever you are stood on as well as the way you look; the stronger the magic, the less they have to say about it
    const l = m.legs * c * (stuck ? 1 : 0.6), hop = stuck ? l * 0.4 * Math.max(0, 1 - spd / m.full) : 0, k = spd + l * 0.65, o = stuck ? 0 : 0.5;
    p.vx = p.vx * o + dir[0] * k + p.lnx * hop; p.vy = p.vy * o + dir[1] * k + p.lny * hop; p.vz = p.vz * o + dir[2] * k + p.lnz * hop;
  } else if (stuck) { p.vx = dir[0] * spd; p.vy = dir[1] * spd; p.vz = dir[2] * spd; }
  else { p.vx = p.vx * 0.5 + dir[0] * spd; p.vy = p.vy * 0.5 + dir[1] * spd; p.vz = p.vz * 0.5 + dir[2] * spd; }
  p.lunge = L_DASH; p.lungeT = m.dash; p.lungePower = m.full ? Math.min(1.35, Math.hypot(p.vx, p.vy, p.vz) / m.full) : f;
  p.lungeDir = dir;
  if (p.vy > 0.5) p.onGround = false;
  p.ev.push("lunge");
}
function lungeInput(W, p, held, dt, m) {
  if (p.lunge === L_IDLE) {
    if (held && !p.lungeHeld && p.lungeCd <= 0 && m) {
      p.lunge = L_CHARGE; p.lungeT = 0; p.lungeCharge = 0; p.lungeStuck = false;
      stick(W, p);
    }
  } else if (p.lunge === L_CHARGE && !m) {
    // the blade was put away mid-charge: nothing to launch with, so the charge is dropped
    p.lunge = L_IDLE; p.lungeStuck = false;
  } else if (p.lunge === L_CHARGE) {
    p.lungeT += dt;
    p.lungeCharge = Math.min(1, p.lungeT / m.charge);
    if (!p.lungeStuck) stick(W, p);
    if (!held || p.lungeT > (m.hold || PM.lungeMaxHold)) release(W, p, m);
  } else if (p.lunge === L_DASH) {
    p.lungeT -= dt;
    if (p.lungeT <= 0) { p.lunge = L_IDLE; p.lungeCd = PM.lungeCooldown; }
  }
  p.lungeHeld = held;
}

/* ---------------------------------------------------------------
   The dash
   --------------------------------------------------------------- */
/** May it dash now? Once in the air; the ground, a wall, a climb or a rope gives it back. */
export const canStep = (p) => p.stepT <= 0 && p.stepCd <= 0 && p.lunge === L_IDLE && !p.mantle && !p.climbing && !p.swim && !p.wings && (p.onGround || p.airStep);
export function step(p, dx, dz) {
  const l = Math.hypot(dx, dz) || 1; p.stepT = PM.stepTime; p.stepX = dx / l; p.stepZ = dz / l; p.stepCd = PM.stepTime + PM.stepCooldown; p.stepV = Math.max(0, p.vx * p.stepX + p.vz * p.stepZ); /* somebody already going faster than a dash is not slowed by one */ if (!p.onGround) p.airStep = false; p.sliding = p.gliding = false; endRide(p); p.ev.push("step");
}
/* True while it has hold of you. Anything that takes a body somewhere of its own ends it. */
function stepTick(p, dt) {
  p.stepCd = Math.max(0, p.stepCd - dt); if (p.stepT <= 0) { if (p.onGround || p.wallSlide || p.climbing || p.mantle || p.hook === H_ON) p.airStep = true; return false; }
  if (p.lunge !== L_IDLE || p.climbing || p.mantle || p.swim || p.hook === H_ON || p.yank) { p.stepT = 0; return false; }
  p.stepT -= dt; const u = 1 - Math.max(0, p.stepT) / PM.stepTime, s = Math.max(PM.stepSpeed + (PM.stepLeave - PM.stepSpeed) * u * u, p.stepV || 0); p.coastT = PM.stepCoast; p.vx = p.stepX * s; p.vz = p.stepZ * s; p.vy = p.stepT > 0 ? 0 : Math.min(p.vy, 0); return p.stepT > 0;
}

/* ---------------------------------------------------------------
   The grapple
   --------------------------------------------------------------- */
/*
 * Hold fire on the grapple and its hook flies (game.js, since it can catch a
 * person); once it holds, this is the rope. Three things act on you, and
 * gravity and your momentum do the rest:
 *   - the reel: a pull along the rope, which never adds speed along it past
 *     hookMax — so it brings you in, but a fast swing is yours to keep;
 *   - the rope: never longer than it has been, and shortening a little by
 *     itself. Moving away from the hook is turned into going round it, which
 *     is a swing;
 *   - your move keys, across the rope: steer the swing, or circle the hook.
 * Close enough to the hook, the pull is complete and it lets go by itself.
 * A hook in somebody pulls them too (yank): the two of you meet in the middle.
 */
function hookPull(W, p, cmd, dt) {
  const c = p.y + halfH(p);
  const dx = p.hx - p.x, dy = p.hy - c, dz = p.hz - p.z;
  const d = Math.hypot(dx, dy, dz);
  if (d < PM.hookDone) { p.hook = H_IDLE; p.hookCd = PM.hookCooldown; p.ev.push("hookdone"); return; }
  const nx = dx / d, ny = dy / d, nz = dz / d;
  if (p.onGround && ny > -0.5) { p.vy = Math.max(p.vy, PM.hookLift); p.onGround = false; p.groundTicks = -1; }
  p.climbing = false; p.sliding = false;
  let along = p.vx * nx + p.vy * ny + p.vz * nz;
  if (along < PM.hookMax) {
    const a = Math.min(PM.hookPull * dt, PM.hookMax - along);
    p.vx += nx * a; p.vy += ny * a; p.vz += nz * a;
  }
  // steering: the move keys, with the part along the rope taken out, so they only ever swing you
  const f = forward(p.yaw), r = right(p.yaw);
  const fm = clamp1(cmd.fwd), sm = clamp1(cmd.side);
  let wx = f[0] * fm + r[0] * sm, wy = 0, wz = f[2] * fm + r[2] * sm;
  if (fm > 0.3) { const l = lookDir(p.look, p.pitch); wx = l[0] * fm + r[0] * sm; wy = l[1] * fm; wz = l[2] * fm + r[2] * sm; }
  const wn = wx * nx + wy * ny + wz * nz;
  wx -= nx * wn; wy -= ny * wn; wz -= nz * wn;
  const wl = Math.hypot(wx, wy, wz);
  if (wl > 1e-4) { const k = PM.hookSteer * dt / wl; p.vx += wx * k; p.vy += wy * k; p.vz += wz * k; }
  // the rope: never longer than it was, a little shorter each tick, so you move in along it at least as
  // fast as it shortens — whatever else you are doing, which turns moving away into going round
  p.hLen = Math.max(PM.hookDone * 0.5, Math.min(p.hLen, d) - PM.hookReel * dt);
  along = p.vx * nx + p.vy * ny + p.vz * nz;
  const need = Math.min(PM.hookMax, (d - p.hLen) / dt);
  if (along < need) { const k = need - along; p.vx += nx * k; p.vy += ny * k; p.vz += nz * k; along = need; }
  // a shortening rope spins a swing up the way a skater pulling their arms in does; past what you
  // brought to it (or hookSwing), the spin is shed rather than flinging you round the hook at 60 m/s,
  // and more of it the last few metres in, so the pull ends at the hook instead of circling it
  const tx = p.vx - nx * along, ty = p.vy - ny * along, tz = p.vz - nz * along;
  const ts = Math.hypot(tx, ty, tz), cap = Math.max(PM.hookSwing, p.hFrom) * Math.min(1, d / 6);
  if (ts > cap) { const k = cap / ts; p.vx = nx * along + tx * k; p.vy = ny * along + ty * k; p.vz = nz * along + tz * k; }
}
/** Somebody's hook is in this body: it is pulled towards them, and cannot stand its ground. */
function yankPull(p, dt) {
  const q = p.yank, c = p.y + halfH(p);
  const dx = q[0] - p.x, dy = q[1] - c, dz = q[2] - p.z;
  const d = Math.hypot(dx, dy, dz);
  if (d < PM.hookDone) return;
  const nx = dx / d, ny = dy / d, nz = dz / d;
  if (p.onGround && ny > -0.5) { p.vy = Math.max(p.vy, PM.hookLift); p.onGround = false; p.groundTicks = -1; }
  p.climbing = false; p.sliding = false;
  const along = p.vx * nx + p.vy * ny + p.vz * nz;
  if (along < PM.hookMax) { const a = Math.min(PM.hookPull * dt, PM.hookMax - along); p.vx += nx * a; p.vy += ny * a; p.vz += nz * a; }
}

/* ---------------------------------------------------------------
   CategorizePosition
   --------------------------------------------------------------- */
function categorize(W, p) {
  const was = p.onGround;
  const h = halfH(p);
  if (p.vy > 3.5 || p.climbing && p.vy > 0) p.onGround = false;               // A slow first pull must clear the floor before ground snapping resumes.
  else {
    sweep(W, p, p.x, p.y, p.z, p.x, p.y - 0.06, p.z);
    if (TR.fraction < 1 && TR.ny >= even(TR) && !TR.allsolid) {
      p.onGround = true;
      p.gnx = TR.nx; p.gny = TR.ny; p.gnz = TR.nz;
      p.groundKind = TR.brush ? TR.brush.kind : "";
      p.groundBrush = TR.brush;
      if (!TR.startsolid) p.y = TR.y - h;
    } else p.onGround = false;
  }
  if (p.onGround && !was) {
    if (p.wings) {
      // A downward ground snap can land just before the next flight sweep.
      const speed = -(p.vx * p.gnx + p.vy * p.gny + p.vz * p.gnz);
      if (speed > PM.wingCrashSpeed) { p.crash = speed; p.ev.push("crash"); }
      else p.ev.push("wingsend");
    }
    p.wingRecovery = 0; p.wingLocked = false;
    p.gliding = p.wings = false;
    p.landSpeed = -p.vy;
    if (p.vy < 0) p.vy = 0;
    p.groundTicks = 0;
    p.climbBudget = PM.climbTime;
    p.lastWall = null; p.climbKickT = 0;
    p.climbing = false;
    p.ev.push("land");
  } else if (p.onGround) p.groundTicks++;
  else p.groundTicks = -1;
}

/* ---------------------------------------------------------------
   Water, and air held in a cloak
   --------------------------------------------------------------- */
/* The world's water is one surface at y = 0. Deep enough to float in, a body swims: it is held up, it goes
   where you look when you push forward, and jumping at a bank climbs it as any other ledge. */
function swimTick(W, p, cmd, dt, o, jump, crouch) {
  const deep = W.height(p.x, p.z) < -PM.swimDeep, was = p.swim;
  p.swim = p.y < -PM.swimDeep + (was ? 0.25 : 0) && deep && p.hook !== H_ON;
  if (!p.swim) { if (was) p.ev.push("swimend"); return false; }
  if (!was) { p.ev.push("splash"); p.vy *= 0.35; }
  p.sliding = false; p.climbing = false; p.crouched = false; p.onGround = false; p.gliding = p.wings = false; p.lastWall = null; p.climbBudget = PM.climbTime;
  p.sprinting = !!(cmd.buttons & B.SPRINT) && cmd.fwd > 0.3;
  const w = wish(p, cmd, (p.sprinting ? PM.swimFast : PM.swim) * (o.speedMul || 1) * p.speedScale), k = Math.exp(-PM.swimFriction * dt);
  p.vx *= k; p.vy *= k; p.vz *= k;
  p.vx += w[0] * w[2] * PM.swimFriction * dt * 1.05; p.vz += w[1] * w[2] * PM.swimFriction * dt * 1.05;
  // float with the chin out, unless diving
  const float = -PM.swimDeep - 0.28, dive = crouch ? -1 : cmd.fwd > 0.3 && p.pitch < -0.6 ? Math.sin(p.pitch) : 0;
  p.vy += (dive ? dive * 9 : jump ? 9 : Math.max(-6, Math.min(7, (float - p.y) * 9))) * dt;
  if (jump && p.climbArm > 0 && cmd.fwd > 0.3 && p.y > -1.9 && startMantle(W, p)) { p.swim = false; return true; }
  if (jump && p.y > float - 0.1 && p.jumpBuf > 0) { p.vy = PM.jump * 0.72; p.jumpBuf = 0; p.y = Math.max(p.y, -PM.swimDeep + 0.3); p.swim = false; }
  p.jumpBuf = Math.max(0, p.jumpBuf - dt);
  slideMove(W, p, dt);
  return true;
}
/* The sail: the fall is held to a drift, and what you lose in height you get in distance. */
function flyMove(W, p, dt) {
  const hit = { impact: 0, x: 0, y: 0, z: 0, wall: false };
  slideMove(W, p, dt, hit);
  const crash = hit.impact > PM.wingCrashSpeed;
  // Skim along a glancing hit. Fold on a stall, even below damaging speed.
  if (!crash && !(hit.wall && hspeed(p) < 3)) return;
  p.vx += hit.x; p.vy += hit.y; p.vz += hit.z;
  p.wings = p.gliding = false;
  p.wingRecovery = crash ? 0.32 : 0.16;
  p.wingLocked = true;
  if (crash) { p.crash = hit.impact; p.ev.push("crash"); }
  else p.ev.push("wingsend");
}
function glideTick(p, w, dt, o, jump, sprint, crouch) {
  if (p.wingRecovery > 0) return;
  if (p.wings) { if (crouch || !(o.glide > 1) || p.hook === H_ON) { p.wings = false; p.gliding = false; p.ev.push("wingsend"); } else { wingTick(p, dt); return; } }
  const can = !crouch && o.glide && jump && p.vy < -1.2 && !p.wallSlide && p.lunge === L_IDLE && p.hook !== H_ON;
  if (can && !p.gliding) { p.gliding = true; p.ev.push("glide"); } else if (!can && p.gliding && (!jump || p.vy > 0)) p.gliding = false;
  if (!p.gliding) return;
  if (o.glide > 1 && sprint && !p.wingLocked) { p.climbArm = p.jumpBuf = 0; p.wings = true; const l = lookDir(p.look, 0), s = Math.max(9, hspeed(p)); p.vx = l[0] * s; p.vz = l[2] * s; p.ev.push("wings"); return; }
  if (p.vy < -PM.glideFall) p.vy += (-PM.glideFall - p.vy) * Math.min(1, dt * 7);
  if (w[2] > 0) { const k = Math.min(1, dt * PM.glideTurn * 0.22); p.vx += (w[0] * PM.glideRun - p.vx) * k; p.vz += (w[1] * PM.glideRun - p.vz) * k; }
}
/* LivingEntity.travel's fall-flying branch: blocks and twentieths of a second, `k` of a tick at a time. */
function wingTick(p, dt) {
  const k = dt * 20, l = lookDir(p.look, p.pitch), flat = Math.cos(p.pitch), sq = flat * flat; let x = p.vx / 20, y = p.vy / 20, z = p.vz / 20; const h = Math.hypot(x, z);
  y += (-0.08 + sq * 0.06) * k;
  if (y < 0 && flat > 0.01) { const a = y * -0.1 * sq * k; y += a; x += l[0] * a / flat; z += l[2] * a / flat; }
  if (p.pitch > 0 && flat > 0.01) { const a = h * Math.sin(p.pitch) * 0.04 * k; y += a * 3.2; x -= l[0] * a / flat; z -= l[2] * a / flat; }
  if (flat > 0.01) { const t = 1 - Math.pow(0.9, k); x += (l[0] / flat * h - x) * t; z += (l[2] / flat * h - z) * t; }
  const d = Math.pow(0.99, k); x *= d; z *= d; y *= Math.pow(0.98, k);
  const s = Math.hypot(x, y, z) * 20, c = s > PM.maxvelocity ? PM.maxvelocity / s : 1; p.vx = x * 20 * c; p.vy = y * 20 * c; p.vz = z * 20 * c;
}

/* ---------------------------------------------------------------
   One tick
   --------------------------------------------------------------- */
/**
 * Move a body by one command.
 *   cmd: { fwd, side (-1..1), yaw, pitch (radians), buttons (B bits) }
 *   o:   { melee: { charge, speed, dash } | null, speedMul, noSprint }
 */
export function pmove(W, p, cmd, dt, o) {
  o = o || {};
  const btn = cmd.buttons | 0;
  p.yaw = isFinite(cmd.yaw) ? cmd.yaw : p.yaw;
  p.look = isFinite(cmd.look) ? cmd.look : p.yaw;
  p.pitch = isFinite(cmd.pitch) ? Math.max(-1.55, Math.min(1.55, cmd.pitch)) : p.pitch;
  const jump = !!(btn & B.JUMP);
  // a fresh press: a jump, and the only thing that can start a climb
  p.wingRecovery = Math.max(0, p.wingRecovery - dt);
  if (!jump || !(btn & B.SPRINT) || p.onGround) p.wingLocked = false;
  if (jump && !p.jumpHeld && !p.wings) { p.jumpBuf = PM.jumpBuffer; p.climbArm = PM.climbArm; }
  else p.climbArm = Math.max(0, p.climbArm - dt);
  p.jumpHeld = jump;
  const crouch = !!(btn & B.CROUCH);
  const crouchEdge = crouch && !p.crouchHeld;
  p.crouchHeld = crouch;
  p.slideCd = Math.max(0, p.slideCd - dt);
  p.slideNudgeCd = Math.max(0, (p.slideNudgeCd || 0) - dt);
  p.wallCd = Math.max(0, p.wallCd - dt);
  p.climbKickT = Math.max(0, p.climbKickT - dt);
  p.coastT = Math.max(0, (p.coastT || 0) - (p.onGround && !p.sliding ? dt : 0));   // in the air there is nothing to shed it on
  p.slidT = p.sliding || p.wallSlide ? PM.slideCarry : Math.max(0, (p.slidT || 0) - dt);
  p.lungeCd = Math.max(0, p.lungeCd - dt);
  const g = PM.gravity * p.gravityScale;

  // The eye follows a crouch smoothly.
  const eyeT = p.crouched ? PM.eyeCrouch : PM.eyeStand;
  p.eye += (eyeT - p.eye) * Math.min(1, dt * 14);

  if (sweep(W, p, p.x, p.y, p.z, p.x, p.y, p.z).startsolid) unstick(W, p);
  lungeInput(W, p, !!(btn & B.LUNGE), dt, o.melee);
  if (p.stepT > 0 && (p.lunge !== L_IDLE || p.mantle || p.climbing || p.swim)) p.stepT = 0;   // some of what follows leaves early, and a dash must not wait for it
  // a rope, yours or somebody else's, pulls you off whatever you were stuck to
  if ((p.hook === H_ON || p.yank) && p.lunge === L_CHARGE && p.lungeStuck) p.lungeStuck = false;
  if (p.lunge === L_CHARGE && p.lungeStuck) {
    p.yank = null;
    // Stuck to a surface: nothing moves until you let go.
    p.vx = p.vy = p.vz = 0; p.jumpBuf = 0; p.sprinting = false;
    return;
  }
  // Over a ledge: the mantle carries you, unless a rope pulls you off it
  if (p.mantle && (p.hook === H_ON || p.yank)) p.mantle = null;
  // Jump can break the upward pull until the feet have cleared the edge.
  if (p.mantle && p.mantle.t < p.mantle.up && p.jumpBuf === PM.jumpBuffer) climbKick(p);
  if (p.mantle) { p.yank = null; p.jumpBuf = 0; p.sprinting = false; mantleTick(W, p, dt); return; }

  if (W.height && swimTick(W, p, cmd, dt, o, jump, crouch)) return;
  duck(W, p, crouch && !p.wings);
  if (p.onGround && crouchEdge && !p.sliding && p.crouched) startSlide(p, true);
  // crouched onto a steep enough slope: it takes you down
  else if (crouch && !p.sliding && p.crouched && downhill(p) && p.groundTicks > 0) startSlide(p, false);
  if (!crouch) p.sliding = false;
  p.sprinting = !!(btn & B.SPRINT) && !o.noSprint && cmd.fwd > 0.3 && !p.crouched && p.lunge === L_IDLE;

  const stepping = stepTick(p, dt); if (stepping) p.sliding = false;
  if (p.hook === H_ON) hookPull(W, p, cmd, dt);
  if (p.yank) yankPull(p, dt);
  p.yank = null;

  const dash = p.lunge === L_DASH;
  const gk = p.wings || stepping ? 0 : dash ? 0.3 : p.hook === H_ON ? PM.hookGravity : 1;
  if (!p.onGround && !p.climbing) p.vy -= g * gk * rideFall(p) * 0.5 * dt;

  // Jump: off the ground, off a wall, or held for a landing one tick away.
  if (p.jumpBuf > 0 && p.lunge !== L_CHARGE) {
    if (p.wallSlide && (p.onGround || p.jumpBuf === PM.jumpBuffer)) { rideKick(p); p.jumpBuf = 0; }
    else if (p.onGround) {
      if (p.stepT > 0) p.stepT = 0;   // jumped out of: the height is the jump's, and the pace is what the dash had got to
      p.vy = PM.jump * p.jumpScale;
      p.onGround = false; p.groundTicks = -1;
      p.sliding = false;
      p.jumpBuf = 0;
      p.ev.push("jump");
    } else if (p.climbing && p.jumpBuf === PM.jumpBuffer) { climbKick(p); }
    else if (!p.climbing && p.jumpBuf === PM.jumpBuffer && !(cmd.fwd > 0.5 && wallAhead(W, p)) && tryWallJump(W, p)) p.jumpBuf = 0;
    // (facing a wall and pushing into it is the start of a climb, not a kick off it)
  }
  p.jumpBuf = Math.max(0, p.jumpBuf - dt);

  // Wall climb: only after a jump press, in the air, into a wall, pushing forward. Forward keeps it
  // going (jump need not be held); letting go of forward lets go of the wall. A ledge in reach is
  // climbed over instead.
  if (!p.onGround && !p.climbing && p.climbArm > 0 && cmd.fwd > 0.5 && p.climbBudget > 0.05 && p.vy > -8 && p.lunge === L_IDLE && p.hook !== H_ON && !(crouch && (p.wallSlide || p.slidT > 0 && wallMet(W, p, dt, 0.7))) /* a slide jumped at a wall rides it */ && (wallAhead(W, p) || wallAhead(W, p, 0.55))) {
    p.climbArm = 0;
    if (!startMantle(W, p)) { p.climbing = true; p.ev.push("climb"); }
    else return;
  }
  if (p.climbing) {
    const n = wallAhead(W, p) || wallAhead(W, p, 0.55);
    if (cmd.fwd <= 0.3 || p.climbBudget <= 0 || p.onGround) {
      p.climbing = false;
      if (p.vy > 2) p.vy = 2;
    } else if (startMantle(W, p) || (n && roundLip(W, p))) return;
    else if (!n) {
      // over the top: pop up and forward onto the ledge
      const f = forward(p.climbYaw);
      p.climbing = false;
      p.vy = PM.mantle;
      p.vx = f[0] * 3.2; p.vz = f[2] * 3.2;
      p.ev.push("mantle");
    } else {
      const k = Math.min(1, p.climbBudget / (PM.climbTime * 0.3));
      p.vy = PM.climbSpeed * (0.4 + 0.6 * k);
      const vn = p.vx * n[0] + p.vz * n[2];
      p.vx = (p.vx - vn * n[0]) * 0.8 - n[0];
      p.vz = (p.vz - vn * n[2]) * 0.8 - n[2];
      // a leg goes in under a hip: out round it, and not up into it with your head
      if (p.climbOn && p.climbOn.giant) { sweep(W, p, p.x, p.y, p.z, p.x, p.y + 0.2, p.z); if (TR.fraction < 1 && hide(TR)) { p.vx = n[0] * 3.4; p.vz = n[2] * 3.4; p.climbArm = PM.climbArm; } }
      p.climbBudget -= p.climbOn && p.climbOn.giant ? dt * 0.4 : dt;   // hide has handholds in it
    }
  }

  if (p.onGround) {
    p.vy = 0;
    if (p.sliding) { wallRide(W, p, dt); slideTick(p, cmd, dt); }
    else { endRide(p); if (!dash && !stepping && p.groundTicks > 0) { if (p.coastT > 0) { const w = onStair(p, wish(p, cmd, maxSpeed(p, o))); p.asks = w[2]; steer(p, w, dt); } friction(p, dt); } }
    walkMove(W, p, cmd, dt, o);
  } else {
    airRide(W, p, crouch, dt);
    if (!p.climbing) {
      const w = wish(p, cmd, maxSpeed(p, o)), pvx = p.vx, pvz = p.vz;
      if (w[2] > 0 && p.wingRecovery <= 0) {
        airAccelerate(p, w[0], w[1], w[2], PM.airaccelerate, dt);
        // During push-off discard only acceleration back into the wall.
        if (p.climbKickT > 0 && p.lastWall) {
          const [nx, nz] = p.lastWall;
          const inward = Math.min(0, (p.vx - pvx) * nx + (p.vz - pvz) * nz);
          p.vx -= inward * nx; p.vz -= inward * nz;
        }
      }
      if (p.wings) p.vx = pvx, p.vz = pvz;
      glideTick(p, w, dt, o, jump, !!(btn & B.SPRINT), crouch);
    }
    if (p.wings) flyMove(W, p, dt);
    else slideMove(W, p, dt);
  }

  const wasGround = p.onGround;
  categorize(W, p);
  if (!p.onGround && !p.climbing) p.vy -= g * gk * rideFall(p) * 0.5 * dt;
  if (p.onGround && !wasGround && crouch && !p.sliding) { if (!p.crouched) duck(W, p, true); startSlide(p, false); }
  if (!p.onGround && p.sliding) p.sliding = false;

  // Jump pads push whatever lands on them.
  if (p.onGround && p.groundKind === "pad" && p.groundBrush && p.groundBrush.push) {
    const q = p.groundBrush.push;
    p.vx = p.vx * 0.5 + q[0]; p.vy = q[1]; p.vz = p.vz * 0.5 + q[2];
    p.onGround = false; p.groundTicks = -1;
    p.ev.push("pad");
  }

  const s = Math.hypot(p.vx, p.vy, p.vz);
  if (s > PM.maxvelocity) { const k = PM.maxvelocity / s; p.vx *= k; p.vy *= k; p.vz *= k; }
}

function walkMove(W, p, cmd, dt, o) {
  if (!p.sliding) {
    const w = onStair(p, wish(p, cmd, maxSpeed(p, o)));
    if (w[2] > 0) accelerate(p, w[0], w[1], w[2], PM.accelerate * (p.groundBrush && p.groundBrush.stair ? Math.max(1, 2.8 / w[2]) : 1) /* a slow foot on a stair has still to be stronger than friction's grip on slow things */, dt);
  }
  // a step taken under a blow: at least this fast that way, and nothing much across it. What you were already doing that way is not taken off you; friction has seen to that
  if (p.push > 0 && !p.sliding && p.stepT <= 0) { const on = p.vx * p.pushX + p.vz * p.pushZ, k = Math.exp(-14 * dt), to = Math.max(on, p.push * (p.slick ? 0.5 : 1)); p.vx = (p.vx - on * p.pushX) * k + to * p.pushX; p.vz = (p.vz - on * p.pushZ) * k + to * p.pushZ; }
  p.vy = 0;
  const s = hspeed(p);
  if (s < 0.02) { p.vx = p.vz = 0; return; }
  const h = halfH(p);
  sweep(W, p, p.x, p.y, p.z, p.x + p.vx * dt, p.y, p.z + p.vz * dt);
  if (TR.fraction === 1) { p.x = TR.x; p.y = TR.y - h; p.z = TR.z; stayOnGround(W, p); return; }
  stepMove(W, p, dt);
  stayOnGround(W, p);
}

/* Source's CheckStuck, simplified: a body found inside something (a rounding
   error, a teleport from a hack, a door of a crouch) is moved to the nearest
   free spot within a metre, upwards first. */
const NUDGE = [[0, 0.1, 0], [0, 0.3, 0], [0, 0.6, 0], [0.3, 0, 0], [-0.3, 0, 0], [0, 0, 0.3], [0, 0, -0.3], [0, 1, 0], [0.6, 0.3, 0], [-0.6, 0.3, 0], [0, 0.3, 0.6], [0, 0.3, -0.6], [0, -0.3, 0]];
function unstick(W, p) {
  for (const d of NUDGE) {
    if (!sweep(W, p, p.x + d[0], p.y + d[1], p.z + d[2], p.x + d[0], p.y + d[1], p.z + d[2]).startsolid) { p.x += d[0]; p.y += d[1]; p.z += d[2]; return true; }
  }
  return false;
}

/** Put a body somewhere without it being inside anything; false if it would be. */
export function placeBody(W, p, x, y, z) {
  if (sweep(W, p, x, y, z, x, y, z).startsolid) return false;
  p.x = x; p.y = y; p.z = z;
  return true;
}

/** Does a body of this posture fit here? */
export function fits(W, x, y, z, crouched) {
  const h = (crouched ? PM.crouchHeight : PM.standHeight) / 2;
  return !sweepH(W, h, x, y, z, x, y, z).startsolid;
}
