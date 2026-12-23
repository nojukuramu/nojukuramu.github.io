/* camera.js — where you are looking from, and what the middle of the screen is on.
 *
 * It follows you on a soft lead: a little behind when you start, a little ahead once you are going, never touching which
 * way you look unless you have left the view alone for a while and are running somewhere else, and then only gently. Two
 * boxes are swept back from your shoulder, a fat one that eases it in before a wall is reached and a thin one it may
 * never pass, so it neither pops nor clips; a tree trunk between you is looked past, not jumped in front of.
 * With somebody held it frames both of you, and with somebody talking to you it stands at your shoulder, however far
 * apart your eyes are. Everything that shakes, rolls or widens goes through Camera motion in Settings. */
import { S, on } from "./state.js"; import { save } from "./save.js"; import * as gfx from "./gfx.js"; import { newTrace } from "./world/brush.js"; import { height } from "./world/terrain.js"; import { takeShake } from "./magic/magicfx.js"; import { TICK } from "./movement.js"; import { clamp, damp, lerp, smooth, wrapA } from "./util.js";

const TR = newTrace(), piv = { x: 0, y: 0, z: 0, k: 0 }, ahead = { x: 0, z: 0 }, kick = { p: 0, y: 0, vp: 0, vy: 0, f: 0 };
let W = null, lockT = null, dist = 4, roll = 0, side = 0.34, still = 0, lastYaw = 0, lastPitch = 0, talk = 0, talkYaw = 0, talkUp = 0, eye = 1.5, coarse = false;
export const init = (world) => { W = world; coarse = matchMedia("(pointer: coarse)").matches; };
export const locked = () => lockT;
export const reset = () => { piv.k = 0; lockT = null; };
/** How big somebody is drawn, against the ordinary. */
export const sizeOf = (b) => (b && b.fig && b.fig.scale) || 1;
const nearest = () => { let b = null, d = 30; for (const q of S.foes) { if (q.dead || q.asleep) continue; const x = q.x - S.me.x, z = q.z - S.me.z, e = Math.hypot(x, z), a = Math.abs(wrapA(Math.atan2(-x, -z) - S.view.yaw)); if (e * (1 + a) < d) { d = e * (1 + a); b = q; } } return b; };
export function toggleLock() { lockT = lockT ? null : S.aim.body && S.aim.body.kind === "foe" ? S.aim.body : nearest(); }
/** A blow felt in the neck: pitch, yaw, and a breath of width. It springs back. */
export function nudge(p, y, f) { const k = save.settings.shake; kick.vp += p * k; kick.vy += y * k; kick.f = Math.max(kick.f, (f || 0) * k); }
on("move", (e, b) => { if (b !== S.me) return; if (e === "lunge") kick.f = 9 * save.settings.shake; else if (e === "wings") kick.f = 12 * save.settings.shake; else if (e === "land" && b.landSpeed > 6) nudge(-Math.min(1.1, b.landSpeed * 0.055), 0, 0); });

/** Sweep a box back from the shoulder; trunks are let through. Returns how far it got, 0..1. */
function back(ax, ay, az, bx, by, bz, r) { const skip = []; let f = 1; for (let i = 0; i < 4; i++) { W.trace(ax, ay, az, bx, by, bz, r, r, r, TR); f = TR.startsolid && !TR.brush ? 1 : TR.fraction; if (TR.fraction < 1 && TR.brush && TR.brush.tree) { TR.brush.nonsolid = true; skip.push(TR.brush); } else break; } for (const b of skip) b.nonsolid = false; return f; }

export function update(dt, frac) {
  const me = S.me, c = gfx.camera, v = S.view, set = save.settings, big = sizeOf(me), near = lerp(1, big, 0.45); if (lockT && (lockT.dead || lockT.ghost || Math.hypot(lockT.x - me.x, lockT.z - me.z) > 45)) lockT = null; S.locked = lockT;
  if (lockT) { const dx = lockT.x - me.x, dz = lockT.z - me.z, d = Math.hypot(dx, dz), want = Math.atan2(-dx, -dz), wp = clamp(Math.atan2(lockT.y + lockT.h * 0.5 - me.y - 1.75 * big, d + 3) - 0.1, -0.9, 0.5), k = smooth(0.8, 3, d); v.yaw += wrapA(want - v.yaw) * (1 - Math.exp(-dt * 6.5 * k)); v.pitch = damp(v.pitch, wp, 4.5, dt); }
  const f0 = S.byHand || S.busy ? 0 : frac, x = me.x + me.vx * f0 * TICK, z = me.z + me.vz * f0 * TICK, y = me.dy != null ? me.dy : me.y, sp = Math.hypot(me.vx, me.vz), full = Math.hypot(sp, me.vy); if (Math.hypot(piv.x - x, piv.z - z) > 12 || Math.abs(piv.y - y) > 14 || !piv.k) { piv.x = x; piv.y = y; piv.z = z; piv.k = 1; ahead.x = ahead.z = 0; dist = 3; }
  // the lead: slack at first, taut when you are truly moving, so it never falls far behind
  const gap = Math.hypot(piv.x - x, piv.z - z), k = 1 - Math.exp(-dt * (11 + gap * 22 + (me.wings ? 12 : 0))); piv.x += (x - piv.x) * k; piv.z += (z - piv.z) * k; const dy = y - piv.y; piv.y += dy * (1 - Math.exp(-dt * (7 + Math.abs(dy) * 9 + (me.onGround ? 0 : 3)))); const la = lockT ? 0 : 0.085; ahead.x = damp(ahead.x, clamp(me.vx * la, -0.9, 0.9), 2.4, dt); ahead.z = damp(ahead.z, clamp(me.vz * la, -0.9, 0.9), 2.4, dt);
  // left alone and running across the view, it comes round behind you, slowly
  const moved = Math.abs(wrapA(v.yaw - lastYaw)) + Math.abs(v.pitch - lastPitch) > 0.0006; still = moved ? 0 : still + dt; if (still > 1.4 && sp > 3 && !lockT && !me.cast && !me.act && me.bow <= 0 && me.lunge === 0 && me.hook === 0 && !me.wallSlide) { const o = wrapA(Math.atan2(-me.vx, -me.vz) - v.yaw), w = smooth(1.4, 2.8, still) * Math.sin(clamp(Math.abs(o), 0, Math.PI)) * (Math.abs(o) > 2.5 ? 0 : 1); v.yaw += Math.sign(o) * Math.min(Math.abs(o), dt * w * 0.85); if (me.onGround) v.pitch = damp(v.pitch, -0.12, 0.35 * w, dt); } lastYaw = v.yaw; lastPitch = v.pitch;

  const chat = S.talkTo && S.ui && !S.talkTo.ghost && !S.talkTo.down ? S.talkTo : null; talk = damp(talk, chat ? 1 : 0, chat ? 5 : 7, dt); if (chat) { talkYaw = Math.atan2(-(chat.x - me.x), -(chat.z - me.z)); talkUp = (chat.y + 1.55 * sizeOf(chat) - me.y - 1.55 * big) * 0.5; } if (talk < 0.004) talk = 0;
  const aiming = me.cast || me.bow > 0 || me.lunge === 1, apart = lockT ? Math.hypot(lockT.x - me.x, lockT.z - me.z) : 0, base = (me.wings ? 6 : aiming ? 2.9 : me.gliding ? 5 : 4.2) * set.dist * near + (lockT ? clamp(apart * 0.12, 0, 2) + (lockT.h > 2.2 ? 0.9 : 0) : 0) + clamp((sp - 6) * 0.07, 0, 0.8);
  const yaw = v.yaw + wrapA(talkYaw + 0.42 - v.yaw) * talk, pitch = lerp(v.pitch, clamp(-0.04 + talkUp * 0.25, -0.3, 0.3), talk), cp = Math.cos(pitch), sy = Math.sin(yaw), cy = Math.cos(yaw), fx = -sy * cp, fy = Math.sin(pitch), fz = -cy * cp; side = damp(side, (chat ? 0.62 : aiming ? 0.62 : lockT ? 0.5 : 0.34) * near, 6, dt); eye = damp(eye, me.wings ? 1.0 : (me.crouched || me.sliding ? 1.05 : 1.5) * big + (me.swim ? 0.3 + (1 - big) * 1.1 : 0), 9, dt); const hy = piv.y + eye + (lockT ? 0.12 : 0) + talkUp * talk, ox = piv.x + ahead.x * (1 - talk), oz = piv.z + ahead.z * (1 - talk);
  W.trace(me.x, me.y + eye, me.z, ox + cy * side, hy, oz - sy * side, 0.17, 0.17, 0.17, TR); const hx = TR.x, h0 = TR.y, hz = TR.z, D = lerp(base, 2.1 + Math.abs(talkUp) * 0.8, talk), bx = hx - fx * D, by = h0 - fy * D + 0.12, bz = hz - fz * D, thin = back(hx, h0, hz, bx, by, bz, 0.17), fat = back(hx, h0, hz, bx, by, bz, 0.46), hard = Math.max(0.45, D * thin - 0.02), soft = Math.max(0.45, Math.min(hard, D * Math.max(fat, thin * 0.72)));
  dist = Math.min(hard, damp(dist, soft, soft < dist ? 13 : 3.2, dt)); let px = hx - fx * dist, py = h0 - fy * dist + 0.12, pz = hz - fz * dist; const g = height(px, pz); py = Math.max(py, g + 0.28); if (py < 0.18 && py > -0.6 && g < 0) py = me.y < -1.8 ? -0.6 : 0.18;

  /* what is felt. In talk the lens alone tips down, which lifts both faces clear of the page of words below them. */
  for (const [p, q] of [["p", "vp"], ["y", "vy"]]) { const s = Math.min(dt, 0.03); kick[q] += (-kick[p] * 210 - kick[q] * 21) * s; kick[p] += kick[q] * s; } kick.f = damp(kick.f, 0, 5, dt); const q = Math.min(0.5, takeShake(dt) * set.shake); let sx = 0, sz = 0; if (q > 0.004) { const t = performance.now() * 0.001; sx = (Math.sin(t * 53) + Math.sin(t * 87 + 1)) * q * 0.09; sz = (Math.sin(t * 61 + 2) + Math.sin(t * 79)) * q * 0.08; }
  roll = damp(roll, me.wallSlide ? 0.09 * Math.sign(me.wsnx * cy - me.wsnz * sy) : me.wings ? clamp(wrapA(Math.atan2(-me.vx, -me.vz) - v.yaw) * 0.45, -0.35, 0.35) : 0, 5, dt); c.position.set(px + cy * sx, py + sz, pz - sy * sx); c.rotation.set(pitch + kick.p - 0.25 * talk, yaw + kick.y, roll * set.shake, "YXZ");
  const wide = clamp((full - 7.5) * 0.72, 0, 22) * lerp(0.45, 1, clamp(set.shake, 0, 1)); c.fov = damp(c.fov, lerp(set.fov + wide + kick.f - (me.bow > 0 ? me.bow * 13 : 0), 46, talk), 6, dt); c.updateProjectionMatrix(); c.updateMatrixWorld(); S.cam.x = px; S.cam.y = py; S.cam.z = pz; S.cam.dist = dist; S.cam.talk = talk;
  aim(me, px, py, pz, fx, fy, fz);
}
/* what the middle of the screen is on */
function aim(me, px, py, pz, fx, fy, fz) {
  const reach = 90; W.trace(px + fx * dist, py + fy * dist, pz + fz * dist, px + fx * reach, py + fy * reach, pz + fz * reach, 0.02, 0.02, 0.02, TR); let far = dist + (reach - dist) * TR.fraction, body = null, best = 1e9; const lax = coarse ? 0.09 : 0.024;
  for (const b of S.bodies) { if (b === me || b.dead || b.ghost || (b.kind === "folk" && !b.hollow)) continue; const bx = b.x - px, by = b.y + b.h * 0.55 - py, bz = b.z - pz, t = bx * fx + by * fy + bz * fz; if (t < dist * 0.7 || t > far + b.r) continue; const ex = bx - fx * t, ey = by - fy * t, ez = bz - fz * t, off = Math.hypot(ex, ez), w = b.kind === "thing" ? 0.4 : 1; if (off < b.r + t * lax * w && Math.abs(ey) < b.h * 0.55 + t * lax * w && t + off * 3 + (w < 1 ? 6 : 0) < best) { best = t + off * 3 + (w < 1 ? 6 : 0); body = b; } }
  const A = S.aim; A.body = lockT || body; const o = A.body; if (o) { A.x = o.x; A.y = o.y + o.h * 0.55; A.z = o.z; } else { A.x = px + fx * far; A.y = py + fy * far; A.z = pz + fz * far; if (TR.fraction < 1) { A.x -= fx * 0.1; A.y -= fy * 0.1; A.z -= fz * 0.1; } }
}
