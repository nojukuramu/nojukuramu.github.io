/* camera.js — where you are looking from, and what the middle of the screen is on.
 *
 * It follows you on a soft lead: a little behind when you start, a little ahead once you are going, never touching which
 * way you look unless you have left the view alone for a while and are running somewhere else, and then only gently. Two
 * boxes are swept back from your shoulder, a fat one that eases it in before a wall is reached and a thin one it may
 * never pass, so it neither pops nor clips; a tree trunk between you is looked past, not jumped in front of.
 * Over that lies a second, smaller layer that is never still: breath, feet, wind, water, the lean of a turn, all a few
 * thousandths, all read from what you are doing and what the place is like (mood.js), and none of it moves your aim.
 * Winding up a launch turns the view to where that will go (launching): off the wall you are stuck to, a little up off the ground, down and straight on from under a roof.
 * With somebody held it frames both of you, and with somebody talking to you it stands at your shoulder, however far
 * apart your eyes are. Somebody enormous is measured, wings and all, and stood far enough back from that both of you are in the picture whole, whether they are held or have only come for you (bulk, frame). A tap of Hold a target looks at them; held down, the view is taken out of your hands and kept between
 * you and all of them until it is tapped again (`duel`). Everything that shakes, rolls or widens goes through Camera motion in Settings. */
import { S, on, emit } from "./state.js"; import { save, saveSettings } from "./save.js"; import * as gfx from "./gfx.js"; import { newTrace } from "./world/brush.js"; import { height } from "./world/terrain.js"; import { takeShake } from "./magic/magicfx.js"; import { clamp, damp, lerp, smooth, wrapA } from "./util.js"; import * as target from "./target.js"; import { device } from "./device.js"; import * as giants from "./giants.js";

/* What shook this lens last, for one that has been taken somewhere else (show.js): there is only so much shaking, and it is taken here. */
let shook = 0; export const felt = () => shook;
const TR = newTrace(), piv = { x: 0, y: 0, z: 0, k: 0 }, ahead = { x: 0, z: 0 }, kick = { p: 0, y: 0, vp: 0, vy: 0, f: 0 };
let W = null, lockT = null, dist = 4, roll = 0, side = 0.34, still = 0, lastYaw = 0, lastPitch = 0, talk = 0, talkYaw = 0, talkUp = 0, eye = 1.5, coarse = false, calmer = null;
/* The small layer's own memory. vista, intro: seconds left of a framing nobody asked for, which any look of yours ends. */
const rig = { pen: 0, vast: 0, wide: 0, tall: 0, deep: 0, of: null, over: 0, low: 0, floor: 0, py: 0, turn: 0, dip: 0, dv: 0, whip: 0, wv: 0, crowd: 0, vista: 0, vw: 0, intro: 0, who: null, iw: 0, idle: 0, close: 0, zone: 0, zoom: 0, far: 0, beatAt: -99 }, last = { x: 0, y: 0, z: 0 };
const hum = (t, a, b, c) => Math.sin(t * a) * 0.5 + Math.sin(t * b + 1.3) * 0.3 + Math.sin(t * c + 4) * 0.2, strength = () => save.settings.shake * (calmer && calmer.matches ? 0.2 : 1);
export const init = (world) => { W = world; coarse = matchMedia("(pointer: coarse)").matches; calmer = matchMedia("(prefers-reduced-motion: reduce)"); };
export const locked = () => lockT;
/** Ride along with a floor that moves (a train), without the lag. */
export const carry = (x, y, z) => { for (const p of [piv, last]) { p.x += x; p.y += y; p.z += z; } };
S.carryCam = carry; export const reset = () => { piv.k = 0; lockT = null; duel = false; press = null; };
/** How big somebody is drawn, against the ordinary. */
export const sizeOf = (b) => (b && b.fig && b.fig.scale) || 1;
const nearest = () => { let b = null, d = 30; for (const q of S.foes) { if (q.dead || q.asleep) continue; const x = q.x - S.me.x, z = q.z - S.me.z, e = Math.hypot(x, z), a = Math.abs(wrapA(Math.atan2(-x, -z) - S.view.yaw)); if (e * (1 + a) < d) { d = e * (1 + a); b = q; } } return b; };
/* Whoever is in the middle of the picture; or whoever comes first of those in front of you, by what you have asked for. */
const choose = () => { if (S.aim.body && S.aim.body.kind === "foe" && !S.aim.body.dead) return S.aim.body; const k = target.order(), b = k === "low" || k === "share" ? target.best(S.me, 26, { cone: 0.9, up: 14 }) : null; return b && b.kind === "foe" ? b : nearest(); };
/* A blow may take hold of whoever it was meant for (Settings). It holds as a tap does, and is let go of the same way. */
on("struckAt", (b) => { if (save.settings.strikeLocks && !lockT && b.kind === "foe") lockT = b; });
export function toggleLock() { duel = false; lockT = lockT ? null : choose(); }
/* One button, two uses. A press looks at somebody at once, for in a fight nobody waits to be asked whether they meant it; kept down for HOLD it becomes a duel, and stays one when the thumb goes back to
 * the sword, since that thumb cannot be in two places. The next tap ends either. With nobody there it says so. */
const HOLD = 0.34; let duel = false, press = null; export const duelling = () => duel;
on("focus", (down) => {
  if (down === null) { press = null; return; } if (S.mode !== "play" || S.busy || !S.me || S.me.dead) { press = null; return; }
  if (down) { press = { t: 0, had: !!lockT, done: false }; if (!lockT) { lockT = choose(); duel = false; } return; }
  if (press && !press.done && press.had) { lockT = null; duel = false; } press = null;
});
function pressing(dt) {
  if (press && !press.done && (press.t += dt) >= HOLD) { press.done = true; if (!lockT) lockT = choose(); if (lockT) duel = true; else emit("say", "Nobody to hold."); }
  /* the one you had is down, and the others are still coming: the next of them */
  if (duel && !lockT) { lockT = choose(); if (!lockT || lockT.kind !== "foe" || lockT.aggro !== S.me) { lockT = null; if ((alone += dt) > 1.2) duel = false; } } else alone = 0;
}
let alone = 0;
/** Everybody in it: the one you are held on, and whoever else is after you near by. Where the middle of them is, how far round they reach, and the top of the tallest. */
function party(me, lockT) {
  const D = { x: lockT.x, z: lockT.z, w: 1, top: lockT.y + lockT.h, wide: 0, half: 0, deep: 0, great: great(lockT) }; if (duel) for (const q of S.foes) { if (q === lockT || q.dead || q.aggro !== me || Math.hypot(q.x - me.x, q.z - me.z) > 12) continue; const w = 0.3; D.x += (q.x - D.x) * w / (D.w += w); D.z += (q.z - D.z) * w / D.w; }
  const yaw = Math.atan2(-(D.x - me.x), -(D.z - me.z)); if (duel) for (const q of S.foes) { const d = Math.hypot(q.x - me.x, q.z - me.z); if (q.dead || q.aggro !== me || d > 12 || d < 1.5) continue; const a = Math.abs(wrapA(Math.atan2(-(q.x - me.x), -(q.z - me.z)) - yaw)); if (a < 1.3) { D.wide = Math.max(D.wide, a); if (d > 3) D.top = Math.max(D.top, q.y + q.h); } } D.yaw = yaw; if (D.great) { bulk(lockT, yaw); D.top = lockT.y + rig.tall; D.half = rig.wide; D.deep = rig.deep; } return D;
}
/* Too big for the ordinary picture. A drake is no taller than you and is four strides long. */
const great = (b) => !b.swarm && (b.h > 2.6 || b.r >= 1);
/* How far it really reaches, seen from where you stand: by its bones, because what KIND says of a dragon is its ribs, and it has wings. It grows as fast as a wing opens and is let shrink slowly, so that the lens does not breathe with it. */
function bulk(b, yaw) {
  const f = b.fig, s = f.scale || 1, c = Math.cos(yaw), n = Math.sin(yaw), p = 0.26 * s; let w = b.r, h = b.h, d = b.r; if (f.bones && f.bones.length && f.root.visible) { f.root.updateMatrixWorld(true); for (const q of f.bones) { const e = q.matrixWorld.elements, x = e[12] - b.x, y = e[13] - b.y, z = e[14] - b.z; if (Math.abs(x) + Math.abs(z) > 14 * s || y < -1) continue; w = Math.max(w, Math.abs(x * c - z * n) + p); d = Math.max(d, x * n + z * c + p); h = Math.max(h, y + p); } }
  const new_ = rig.of !== b, k = (a, v) => (new_ ? v : damp(a, v, v > a ? 5 : 0.7, rig.dt || 0.016)); rig.wide = k(rig.wide, Math.min(w, 9)); rig.tall = k(rig.tall, Math.min(h, 14)); rig.deep = k(rig.deep, Math.min(d, 7)); rig.of = b;
}
/** Back far enough, and tipped so, that your boots and the top of its head are both in the picture with the point between you in the middle of it. A dragon does not fit from four metres, however it is looked at. */
function frame(me, D, apart, near, aspect, fov) {
  const half = fov * Math.PI / 360, room = half * 2 * (D.great ? 0.74 : 0.8), low = D.great ? half * 0.17 : 0 /* the top of the picture is its name and its health, and its head is not to be behind them */, side = Math.atan(Math.tan(half) * aspect) * 0.8, most = D.great ? 24 : 14, ahead_ = Math.max(1, apart - D.deep * 0.6), broad = D.half * (aspect < 1 ? 0.7 : 1), /* held upright, a phone has no room for wings, and you would be a speck */ foot = piv.y, top = Math.max(D.top, foot + 1.6), hip = piv.y + eye; let B = (D.great ? 6 : 4.2) * near, p = -0.1;
  for (; B < most; B += 0.6) { for (let i = 0; i < 3; i++) { const cy = Math.max(hip - Math.sin(p) * B, foot + 0.35), b = Math.cos(p) * B, lo = Math.atan2(foot - cy, b), hi = Math.atan2(top - cy, b + ahead_); p = clamp((lo + hi) / 2 + low, -0.75, 0.5); B0.span = hi - lo; } if (B0.span < room && Math.atan2(Math.sin(D.wide) * apart, B + Math.cos(D.wide) * apart) < side && Math.atan2(broad, B + ahead_) < side) break; }
  return [Math.min(B, most), p];
}
const B0 = { span: 0 };
/* As near as that will go with the two of them still in it, which is a matter of how wide the lens is opened and not of how far off it stands: [how far back, how it is tipped, how wide]. Past WIDE a face at the edge of it is a yard across, and it stands further back instead. */
const WIDE = 86; function close(me, D, apart, near, aspect, fov, far) {
  const foot = piv.y, top = Math.max(D.top, foot + 1.6), hip = piv.y + eye, ahead_ = Math.max(1, apart - D.deep * 0.6), broad = D.half * (aspect < 1 ? 0.7 : 1); let p = -0.05, need = fov; for (let B = Math.max(2.9 * near, far * 0.5); ; B += 0.4) { let lo = 0, hi = 0; for (let i = 0; i < 4; i++) { const cy = Math.max(hip - Math.sin(p) * B, foot + 0.35), b = Math.cos(p) * B; lo = Math.atan2(foot - cy, b); hi = Math.atan2(top - cy, b + ahead_); p = clamp((lo + hi) / 2 + (hi - lo) * 0.075, -0.75, 0.6); } /* its head is to clear its own name (frame, low) */
    const up = Math.max((hi - p) / 0.58, (p - lo) / 0.84), side = Math.atan(Math.tan(Math.atan2(broad, B + ahead_) / 0.85) / aspect); need = Math.max(fov, Math.max(up, side) * 360 / Math.PI); if (need <= WIDE || B >= far) return [Math.min(B, far), p, Math.min(need, WIDE)]; }
}
/** Two fingers, or a trackpad's two: nearer and further, kept in Settings as Camera distance is. */
export const ZOOM = [0.55, 2]; export function zoom(k) { const s = save.settings; s.dist = clamp(s.dist * k, ZOOM[0], ZOOM[1]); rig.zoom = 0.6; saveSettings(); }
/** A blow felt in the neck: pitch, yaw, and a breath of width. It springs back. */
export function nudge(p, y, f) { const k = strength(); kick.vp += p * k; kick.vy += y * k; kick.f = Math.max(kick.f, (f || 0) * k); }
on("move", (e, b) => { if (b !== S.me) return; if (e === "lunge") { kick.f = 9 * strength(); rig.wv = 9; } else if (e === "step") { kick.f = 3.5 * strength(); rig.wv = 3.5; } else if (e === "roll") nudge(-0.5, 0, 0); else if (e === "wings") { kick.f = 12 * strength(); rig.wv = 6; } else if (e === "land" && b.landSpeed > 6) nudge(-Math.min(1.1, b.landSpeed * 0.055), 0, 0); });

on("move", (e, b) => { if (b === S.me && e === "land") rig.dv -= clamp((b.landSpeed || 0) * 0.13, 0, 2.6) * (b.sliding || b.crouched ? 0.3 : 1); });
on("vista", () => { if (strength() > 0.2 && !lockT && !S.ui) rig.vista = 5; });
on("wardenWake", (b) => { rig.who = b; rig.intro = 2.8; });
/* The last of them, or a great one, goes down slowly. Alone only: a friend's clock is not ours to stop. */
on("slain", (b, from) => { if (from !== S.me || S.net.role !== "solo" || strength() < 0.15 || S.time - rig.beatAt < 7 || calmer && calmer.matches) return; const left = S.foes.some((q) => q !== b && !q.dead && q.aggro === S.me); if ((b.boss || b.lord) || b.elite || !left && rig.crowd > 1.4) { rig.beatAt = S.time; S.beat = (b.boss || b.lord) ? 1.1 : 0.55; } });

/** Sweep a box back from the shoulder; trunks are let through. Returns how far it got, 0..1. */
function back(ax, ay, az, bx, by, bz, r) { const skip = []; let f = 1; for (let i = 0; i < 4; i++) { W.trace(ax, ay, az, bx, by, bz, r, r, r, TR); f = TR.startsolid && !TR.brush ? 1 : TR.fraction; if (TR.fraction < 1 && TR.brush && TR.brush.tree) { TR.brush.nonsolid = true; skip.push(TR.brush); } else break; } for (const b of skip) b.nonsolid = false; return f; }

/** A hill rising behind you would push the lens into your back. How far to swing it up instead, so that it looks over the hill:
 * the steepest the ground gets along the whole boom, answered quickly and let go of slowly. */
function over(x, y, z, yaw, pitch, D, dt) {
  const s = Math.sin(yaw), c = Math.cos(yaw), e = -pitch; let need = e; for (let i = 1; i <= 6; i++) { const u = D * i / 6, q = Math.cos(e) * u; need = Math.max(need, Math.atan2(height(x + s * q, z + c * q) + 0.42 - y, q)); }
  const want = clamp(Math.min(need, 1.2) - e, 0, 1.4); rig.over = damp(rig.over, want, want > rig.over ? 11 : 2.2, dt); return rig.over;
}

/* ---------------- where a launch will go ----------------
 * A launch goes where you look, and somebody who has just jumped at a wall is looking into it. So once it is plain that this is a launch and no parry, the view goes round by itself:
 *   a wall     to straight out from it, unless you are looking out from it already
 *   the floor  a little further up than it was, and no other way
 *   a roof     down, and which way round you face is held where it was: it takes a good pull, and not a thumb that shook, to turn from there
 * It is a spring and not a switch, so it sets off and arrives softly, and the moment you look for yourself it is yours. When you have gone, the tilt it put on goes back the same way. With somebody held, they are what is looked at.
 * And it has to see you. Behind somebody with their back to a wall is the inside of the wall: the lens stands there all the same, and nothing is drawn nearer to it than the wall's own face (through, below).
 * Under a roof the lens keeps under it too. */
const LA = { kind: "", mine: false, yaw: 0, pitch: 0, was: 0, vy: 0, vp: 0, pull: 0, round: 0, n: [0, 0, 0], k: 0, since: 9, thru: 0, roof: 0 }, KNOWN = 0.13; /* seconds held before it cannot have been a parry */
function launching(me, v, dt) {
  const own = Math.abs(wrapA(v.yaw - lastYaw)) + Math.abs(v.pitch - lastPitch), wound = me.lunge === 1 && me.lungeStuck && me.lungeT > KNOWN && !lockT && !S.ui && !me.dead; LA.since += dt;
  if (wound && (LA.kind === "" || LA.since < 9 && LA.since > 0)) {
    const n = LA.n; n[0] = me.lnx; n[1] = me.lny; n[2] = me.lnz; const again = LA.kind !== "" && LA.mine; if (!again) LA.was = v.pitch; LA.kind = n[1] > 0.7 ? "floor" : n[1] < -0.7 ? "roof" : "wall"; LA.mine = true; LA.pull = 0; LA.since = -1e9; LA.yaw = v.yaw; LA.vy = LA.vp = 0;
    const y = me.y + (LA.kind === "roof" ? 1.2 : 0.9); W.trace(me.x, y, me.z, me.x - n[0] * 1.6, y - n[1] * 1.6, me.z - n[2] * 1.6, 0, 0, 0, TR); LA.k = TR.x * n[0] + TR.y * n[1] + TR.z * n[2];
    if (LA.kind === "wall") { const out = Math.atan2(-n[0], -n[2]), d = wrapA(out - v.yaw); LA.pitch = clamp(v.pitch, 0.1, 0.5); if (Math.abs(d) > 0.45) { LA.yaw = out; LA.round = Math.abs(d) > 2.4 ? Math.sign(wrapA(v.yaw - rig.py)) || Math.sign(d) || 1 : 0; } } else { LA.round = 0; LA.pitch = LA.kind === "roof" ? Math.min(v.pitch, -0.4) : Math.max(v.pitch, Math.min(0.34, v.pitch + 0.28)); }
  }
  if (LA.kind === "") return; if (LA.since < 0 && !wound) { LA.since = 0; LA.vy = 0; }
  LA.pull = LA.pull * Math.exp(-dt * 1.2) + own; if (LA.pull > (LA.kind === "roof" && LA.since < 0 ? 0.4 : 0.05) || lockT || S.ui) LA.mine = false;
  const going = LA.since < 0; if (LA.mine && dt > 0) {
    // on the way there; or, once it has let go and the flight is under way, back to how it was held
    const late = going ? 7.5 : 4.5, to = going ? LA.pitch : LA.kind === "floor" ? LA.was : clamp(LA.was, -0.25, 0.05), h = Math.min(dt, 0.05), one = (x, s, w) => { const e = Math.exp(-w * h), j = s + w * x; return [(x + j * h) * e, (s - w * j * h) * e]; };
    if (going) { let d = wrapA(v.yaw - LA.yaw); if (LA.round && d * LA.round > 0 && Math.abs(d) > 0.9) d -= LA.round * 2 * Math.PI; if (Math.abs(d) < 1.6) LA.round = 0; const [x, s] = one(d, LA.vy, late); v.yaw = LA.yaw + x; LA.vy = s; lastYaw = v.yaw; }
    if (going || LA.since > 0.28) { const [x, s] = one(v.pitch - to, LA.vp, late); v.pitch = to + x; LA.vp = s; lastPitch = v.pitch; if (!going && Math.abs(x) < 0.004) LA.mine = false; }
  }
  if (!going && (!LA.mine && LA.since > 0.5 || LA.since > 3 || me.wings || me.bow > 0)) { LA.kind = ""; LA.since = 9; }
}

export function update(dt) {
  const me = S.me, c = gfx.camera, v = S.view, set = save.settings, big = sizeOf(me), near = lerp(1, big, 0.45); if (lockT && (lockT.dead || lockT.ghost || Math.hypot(lockT.x - me.x, lockT.z - me.z) > 45)) lockT = null; pressing(dt); S.locked = lockT; S.duel = duel && !!lockT;
  /* somebody big is framed this way whether or not you hold the button */ const P = lockT && (duel || great(lockT)) && giants.mount(me) !== lockT ? party(me, lockT) : null, apart = lockT ? Math.hypot((P || lockT).x - me.x, (P || lockT).z - me.z) : 0, fit = P ? frame(me, P, apart, near, c.aspect, set.fov) : null; rig.far = damp(rig.far, fit ? fit[0] : 4.2 * near, fit ? 3 : 2, dt); rig.dt = dt;
  /* not held, but come for you: the lens stands back for that too, and which way it looks is still yours. On the back of one, it stands back a little from the back */ { let g = null, gd = 1e9, back_ = 0; const on_ = giants.mount(me); if (on_) back_ = clamp(on_.h * 0.7, 2, 6); else if (!lockT && !S.ui && !(me.bow > 0)) { for (const b of S.foes) if (!b.dead && b.aggro === me && great(b) && b.h > 2.2) { const e = Math.hypot(b.x - me.x, b.z - me.z) - b.r; if (e < 22 && e < gd) { gd = e; g = b; } } if (g) { const D = party(me, g), e = Math.hypot(g.x - me.x, g.z - me.z); back_ = Math.max(0, frame(me, D, e, near, c.aspect, set.fov)[0] - 4.2 * near) * 0.8 * smooth(1.7, 0.8, Math.abs(wrapA(D.yaw - v.yaw))) * smooth(24, 15, gd); } } rig.vast = damp(rig.vast, back_, back_ > rig.vast ? 1.8 : 0.9, dt); }
  if (fit && rig.pen > 0.01 && P.great) { const q = close(me, P, apart, near, c.aspect, set.fov, rig.far); rig.back = q[0]; rig.open = damp(rig.open || set.fov, q[2], 9, dt); fit[1] = lerp(fit[1], q[1], rig.pen); } else { rig.back = rig.far * 0.62; rig.open = damp(rig.open || set.fov, set.fov, 5, dt); }
  if (fit) { const k = smooth(lockT.r * 0.6 + 0.4, lockT.r + 2.4, apart); v.yaw += wrapA(P.yaw - v.yaw) * (1 - Math.exp(-dt * 6 * k)); v.pitch = damp(v.pitch, fit[1], 4 + rig.pen * 6, dt); }
  else if (lockT) { const dx = lockT.x - me.x, dz = lockT.z - me.z, d = Math.hypot(dx, dz), want = Math.atan2(-dx, -dz), wp = clamp(Math.atan2(lockT.y + lockT.h * 0.5 - me.y - 1.75 * big, d + 3) - 0.1, -0.9, 0.5), k = smooth(0.8, 3, d); v.yaw += wrapA(want - v.yaw) * (1 - Math.exp(-dt * 6.5 * k)); v.pitch = damp(v.pitch, wp, 4.5, dt); }
  launching(me, v, dt);
  const at = me.at || me, x = at.x, y = at.y, z = at.z, sp = Math.hypot(me.vx, me.vz), full = me.wings || me.gliding ? Math.hypot(sp, me.vy) : Math.hypot(sp, Math.max(0, Math.abs(me.vy) - 7)); if (Math.hypot(piv.x - x, piv.z - z) > 12 || Math.abs(piv.y - y) > 14 || !piv.k) { piv.x = last.x = x; piv.y = last.y = y; piv.z = last.z = z; piv.k = 1; ahead.x = ahead.z = 0; dist = 3; }
  // the lead: slack at first, taut when you are truly moving, so it never falls far behind
  if (me.onGround) rig.floor = y; const hop = !me.onGround && !me.wings && !me.gliding && !me.climbing && me.hook !== 2 && y > rig.floor - 0.4 && y < rig.floor + 1.5; // a hop is the body's, not the view's
  /* You did not jump to where you are, you ran there, and the lens has to be told so. Pulled once a picture towards the end of the run, it hangs back by an amount that depends on how long the picture took,
   * and with pictures of 16 and 25 thousandths by turns you shook on the screen by an inch while running dead straight. So the run is walked again here in short even steps, each solved exactly. */
  { const n = Math.min(40, Math.max(1, Math.ceil(dt * 250))), h = dt / n, e = (p, t0, vt, k) => { const l = vt / k, g = Math.exp(-k * h); return t0 + vt * h + (p - t0 + l) * g - l; }; if (h > 0) for (let i = 0; i < n; i++) { const u = i / n, tx = lerp(last.x, x, u), ty = lerp(last.y, y, u), tz = lerp(last.z, z, u), k = 11 + Math.hypot(piv.x - tx, piv.z - tz) * 22 + (me.wings ? 12 : 0), q = Math.abs(ty - piv.y), ky = hop ? 4 + q * 5 : 7 + q * 9 + (me.onGround ? 0 : 3);
    piv.x = e(piv.x, tx, (x - last.x) / dt, k); piv.y = e(piv.y, ty, (y - last.y) / dt, ky); piv.z = e(piv.z, tz, (z - last.z) / dt, k); } last.x = x; last.y = y; last.z = z; }
  // down for a slide, and down it stays through a string of them
  rig.low = me.sliding ? 0.45 : me.crouched && me.onGround ? 0.12 : rig.low - (me.onGround ? dt : dt * 0.5); const la = lockT ? 0 : 0.085; ahead.x = damp(ahead.x, clamp(me.vx * la, -0.9, 0.9), 2.4, dt); ahead.z = damp(ahead.z, clamp(me.vz * la, -0.9, 0.9), 2.4, dt);
  // left alone and running across the view, it comes round behind you, slowly
  const looked = Math.abs(wrapA(v.yaw - lastYaw)) + Math.abs(v.pitch - lastPitch), moved = looked > 0.0006; still = moved ? 0 : still + dt; if (still > 1.4 && sp > 3 && !lockT && !me.cast && !me.act && me.bow <= 0 && me.lunge === 0 && me.hook === 0 && !me.wallSlide) { const o = wrapA(Math.atan2(-me.vx, -me.vz) - v.yaw), w = smooth(1.4, 2.8, still) * Math.sin(clamp(Math.abs(o), 0, Math.PI)) * (Math.abs(o) > 2.5 ? 0 : 1); v.yaw += Math.sign(o) * Math.min(Math.abs(o), dt * w * 0.85); if (me.onGround) v.pitch = damp(v.pitch, -0.12, 0.35 * w, dt); } lastYaw = v.yaw; lastPitch = v.pitch;
  // framings nobody asked for: a view worth stopping at, a Warden getting up
  const M = S.mood || {}, m_ = (k) => M[k] || 0, K = strength(); if (looked > 0.004 || me.act || me.cast || lockT || m_("fight") > 0.25 || S.ui) rig.vista = Math.min(rig.vista, 0.4); rig.vista = Math.max(0, rig.vista - dt); rig.vw = damp(rig.vw, rig.vista > 0.4 ? 1 : 0, rig.vista > 0.4 ? 0.9 : 1.6, dt);
  if (rig.intro > 0) { const b = rig.who; rig.intro -= dt; if (looked > 0.03 || !b || b.dead || b.ghost) rig.intro = 0; else { const dx = b.x - me.x, dz = b.z - me.z; v.yaw += wrapA(Math.atan2(-dx, -dz) - v.yaw) * (1 - Math.exp(-dt * 3.2)); v.pitch = damp(v.pitch, clamp(Math.atan2(b.y + b.h * 0.6 - me.y - 1.6, Math.hypot(dx, dz) + 3), -0.3, 0.45), 2.5, dt); lastYaw = v.yaw; lastPitch = v.pitch; } } rig.iw = damp(rig.iw, rig.intro > 0 ? 1 : 0, 3, dt);
  let n = 0; for (const q of S.foes) if (!q.dead && q.aggro === me && Math.hypot(q.x - me.x, q.z - me.z) < 16) n++; rig.crowd = damp(rig.crowd, n, n > rig.crowd ? 2 : 0.5, dt); rig.idle = sp < 0.3 && !moved && !lockT && !S.ui ? rig.idle + dt : 0;
  rig.close = damp(rig.close, clamp(m_("under") * 0.8 + m_("deep") * 0.35 + (M.realm === "dusk" ? 0.4 : 0) + m_("scar") * 0.2 + m_("town") * 0.2, 0, 1), 0.8, dt); rig.zone = damp(rig.zone, clamp(m_("high") - m_("under"), 0, 1), 0.6, dt);

  const chat = S.talkTo && S.ui && !S.talkTo.ghost && !S.talkTo.down ? S.talkTo : null; talk = damp(talk, chat ? 1 : 0, chat ? 5 : 7, dt); if (chat) { talkYaw = Math.atan2(-(chat.x - me.x), -(chat.z - me.z)); talkUp = (chat.y + 1.55 * sizeOf(chat) - me.y - 1.55 * big) * 0.5; } if (talk < 0.004) talk = 0;
  { /* close by while there is a circle open in front of you, whoever drew it: it is the one thing worth looking at. In quickly and out slowly, so that three in a row are one look and not three. It looks where it was looking: at whoever is held, or where you aim; and somebody enormous is kept in by opening the lens (close) */ const w = (S.pen || me.cast) && !(me.bow > 0) && !me.wings && !me.gliding ? 1 : 0; rig.pen = damp(rig.pen, w, w ? 9 : 2.4, dt * (S.pen && S.slow < 1 ? 1 / Math.max(0.2, S.slow) : 1)); }
  const aiming = me.cast || S.pen || me.bow > 0 || me.lunge === 1, base = fit ? lerp(rig.far * lerp(1, P.great ? Math.max(1, set.dist) : set.dist, 0.5), rig.back, rig.pen) + clamp((sp - 6) * 0.07, 0, 0.8) + rig.whip * K : lerp(me.wings ? 6 : aiming ? 2.9 : me.gliding ? 5 : 4.2, 2.1, rig.pen) * set.dist * near + (lockT ? clamp(apart * 0.12, 0, 2) + (lockT.h > 2.2 ? 0.9 : 0) : 0) + clamp((sp - 6) * 0.07, 0, 0.8) + (lockT ? 0 : clamp((rig.crowd - 1) * 0.45, 0, 1.6) * (1 - rig.pen)) + rig.vast * (1 - rig.pen) + rig.vw * 3.4 + rig.iw * 1.4 + rig.whip * K + rig.zone * 0.7 - rig.close * 0.75 * (me.wings || me.gliding ? 0 : 1);
  { const near_ = LA.since < 0.4, look = near_ && LA.kind === "wall" ? (-Math.sin(v.yaw) * LA.n[0] - Math.cos(v.yaw) * LA.n[2]) * Math.cos(v.pitch) : 0; LA.thru = damp(LA.thru, smooth(0.1, 0.45, look), near_ ? 16 : 5, dt); LA.roof = damp(LA.roof, near_ && LA.kind === "roof" ? 1 : 0, 7, dt); }
  const yaw = v.yaw + wrapA(talkYaw + 0.42 - v.yaw) * talk, pitch = lerp(v.pitch, clamp(-0.04 + talkUp * 0.25, -0.3, 0.3), talk), sy = Math.sin(yaw), cy = Math.cos(yaw); side = damp(side, (chat ? 0.62 : aiming ? 0.62 : fit ? 0.75 + (P.great ? clamp((dist - 6) * 0.12, 0, 1) : 0) /* so that you are not stood in front of it */ : lockT ? 0.5 : 0.34) * near, 6, dt); eye = damp(eye, me.wings ? 1.0 : (rig.low > 0 ? 1.05 : 1.5) * big + (me.swim ? 0.3 + (1 - big) * 1.1 : 0) - rig.close * 0.1 * big + rig.zone * 0.12 + rig.vw * 0.75 + clamp(rig.crowd - 1, 0, 2) * 0.12, me.wings || me.swim ? 9 : 6, dt); const hy = piv.y + eye + (lockT ? 0.12 : 0) + talkUp * talk, ox = piv.x + ahead.x * (1 - talk), oz = piv.z + ahead.z * (1 - talk);
  W.trace(x, y + eye, z, ox + cy * side, hy, oz - sy * side, 0.17, 0.17, 0.17, TR); const hx = TR.x, h0 = TR.y, hz = TR.z, D = lerp(base, 2.1 + Math.abs(talkUp) * 0.8, talk), climb = over(hx, h0, hz, yaw, pitch, D, dt), under = LA.roof > 0.01 ? -Math.asin(clamp((LA.k * LA.n[1] - 0.52 - h0) / D, -0.3, 1)) : -9, bp = LA.roof > 0.01 ? lerp(pitch - climb, Math.max(pitch - climb, under), LA.roof) : pitch - climb, bc = Math.cos(bp), gx = -sy * bc, gy = Math.sin(bp), gz = -cy * bc, bx = hx - gx * D, by = h0 - gy * D + 0.12, bz = hz - gz * D, open = LA.thru < 0.01 ? 0 : LA.thru * (height(bx, bz) < by - 0.3 ? 1 : 0), thin = lerp(back(hx, h0, hz, bx, by, bz, 0.17), 1, open), fat = lerp(back(hx, h0, hz, bx, by, bz, 0.46), 1, Math.max(open, LA.roof)), hard = Math.max(0.45, D * thin - 0.02), soft = Math.max(0.45, Math.min(hard, D * Math.max(fat, thin * 0.72)));
  rig.zoom = Math.max(0, rig.zoom - dt); dist = Math.min(hard, damp(dist, soft, soft < dist || rig.zoom > 0 ? 13 : 3.2 + 9 * open, dt)); let px = hx - gx * dist, py = h0 - gy * dist + 0.12, pz = hz - gz * dist; const g = height(px, pz); py = Math.max(py, g + 0.28); if (py < 0.18 && py > -0.6 && g < 0) py = me.y < -1.8 ? -0.6 : 0.18;

  /* what is felt. In talk the lens alone tips down, which lifts both faces clear of the page of words below them. */
  for (const [p, q] of [["p", "vp"], ["y", "vy"]]) { const s = Math.min(dt, 0.03); kick[q] += (-kick[p] * 210 - kick[q] * 21) * s; kick[p] += kick[q] * s; } kick.f = damp(kick.f, 0, 5, dt); const q = shook = Math.min(0.5, takeShake(dt) * K); let sx = 0, sz = 0; if (q > 0.004) { const t = performance.now() * 0.001; sx = (Math.sin(t * 53) + Math.sin(t * 87 + 1)) * q * 0.09; sz = (Math.sin(t * 61 + 2) + Math.sin(t * 79)) * q * 0.08; }
  // swung over a hill, it looks down enough to keep you in the picture, and the aim goes with it
  const tip = pitch - climb * 0.86 * smooth(0.4, -0.1, pitch), tc = Math.cos(tip);
  /* the small layer */
  const h = Math.min(dt, 0.03), now = performance.now() * 0.001; rig.dv += (-rig.dip * 150 - rig.dv * 17) * h; rig.dip += rig.dv * h; rig.wv += (-rig.whip * 60 - rig.wv * 13) * h; rig.whip += rig.wv * h; rig.turn = damp(rig.turn, clamp(looked && dt ? wrapA(v.yaw - rig.py) / dt : 0, -4, 4), 6, dt); rig.py = v.yaw;
  const An = me.fig && me.fig.anim, ph = An ? An.ph * 6.2832 : 0, go = me.onGround && !me.sliding ? smooth(0.6, 5, sp) : 0, steady = (aiming ? 0.25 : 1) * K, rest = 1 - smooth(0.3, 2.5, sp), gale = clamp(m_("storm") * 0.8 + m_("wind") * 0.25, 0, 1) * (1 - m_("under")), air = me.wings || me.gliding ? clamp((full - 10) / 26, 0, 1) : 0, sea = me.swim && py < 0.1 ? 1 : 0, hurt = m_("hurt"), beatH = Math.pow(Math.max(0, Math.sin(now * 6.6)), 8) * hurt;
  let aP = hum(now, 0.61, 1.07, 0.29) * 0.0042 * rest * (1 + hurt * 2) - beatH * 0.006, aY = hum(now, 0.43, 0.83, 0.21) * 0.0048 * rest, aR = hum(now, 0.37, 0.71, 0.19) * 0.003 * rest, aV = beatH * 0.8, oy = rig.dip * 0.22, oxx = 0;
  oy += -Math.cos(ph * 2 - 1.2) * lerp(0.007, 0.02, smooth(3, 8, sp)) * go * big; oxx += Math.sin(ph) * 0.012 * go * big; aR += Math.sin(ph) * 0.0032 * go; aP += Math.cos(ph * 2) * 0.0016 * go;
  aR += clamp(rig.turn * 0.0085, -0.03, 0.03) * smooth(1, 6, sp); aP += hum(now, 5.1, 8.3, 3.7) * (0.0035 * gale + 0.006 * air); aY += hum(now, 4.3, 7.1, 2.9) * (0.0035 * gale + 0.005 * air); aR += hum(now, 3.1, 6.3, 1.9) * (0.005 * gale + 0.011 * air) + sea * Math.sin(now * 0.8) * 0.022; aP += sea * Math.sin(now * 0.63 + 1) * 0.012;
  if (talk > 0) { aP += hum(now, 0.9, 1.7, 0.47) * 0.005 * talk; aY += hum(now, 0.7, 1.3, 0.39) * 0.006 * talk; } if (rig.idle > 7) { const w = smooth(7, 13, rig.idle); aY += Math.sin((rig.idle - 7) * 0.16) * 0.09 * w * Math.min(1, K); aP += Math.sin((rig.idle - 7) * 0.11) * 0.025 * w * Math.min(1, K); } if (me.lunge === 1) aV -= 6 * (me.lungeCharge || 0) * (1 - LA.roof); aV += 7 * LA.roof; aV += rig.vw * 6 - rig.iw * 7 - (S.beat > 0 ? 5 : 0) - rig.close * 1.5;
  aP *= steady; aY *= steady; aR *= steady; oy *= steady; oxx *= steady; aP += rig.vw * 0.035;
  roll = damp(roll, me.wallSlide ? 0.09 * Math.sign(me.wsnx * cy - me.wsnz * sy) : me.wings ? clamp(wrapA(Math.atan2(-me.vx, -me.vz) - v.yaw) * 0.45, -0.35, 0.35) : 0, 5, dt); c.position.set(px + cy * (sx + oxx), Math.max(py + sz + oy, g + 0.2), pz - sy * (sx + oxx)); c.rotation.set(tip + kick.p + aP - 0.25 * talk, yaw + kick.y + aY, roll * Math.min(1, K) + aR, "YXZ");
  const wide = clamp((full - 7.5) * 0.72, 0, 22) * lerp(0.45, 1, clamp(set.shake, 0, 1)); c.fov = damp(c.fov, lerp(set.fov + (fit && P.great ? ((rig.open || set.fov) - set.fov) * rig.pen : 0) + wide + kick.f + aV * Math.min(1, K) - (me.bow > 0 ? me.bow * 13 + (me.steady || 0) * 14 : 0), 46, talk), 6 + rig.pen * 8, dt); through(c, px, py, pz, -sy * tc, Math.sin(tip), -cy * tc); c.updateProjectionMatrix(); c.updateMatrixWorld(); S.cam.x = px; S.cam.y = py; S.cam.z = pz; S.cam.dist = dist; S.cam.talk = talk;
  aim(me, px, py, pz, -sy * tc, Math.sin(tip), -cy * tc);
}
/* Stood behind the wall you hang from, the lens sees nothing nearer than that wall's face: as near as the face comes anywhere in the picture, so that you are never cut into yourself. What is left of a wall at the edge is its back, and backs are not drawn. */
const NEAR = 0.12; function through(c, x, y, z, fx, fy, fz) { const n = LA.n, deep = LA.thru > 0.01 ? LA.k - (x * n[0] + y * n[1] + z * n[2]) : -1; if (deep < -0.05) { c.near = NEAR; return; } const f = fx * n[0] + fy * n[1] + fz * n[2], u = Math.tan(c.fov * Math.PI / 360) * Math.max(1, c.aspect); c.near = clamp((deep + 0.04) / (f + Math.sqrt(Math.max(0, 1 - f * f)) * u), NEAR, Math.max(NEAR, dist * 0.8)); }
/* what the middle of the screen is on */
function aim(me, px, py, pz, fx, fy, fz) {
  const reach = me.bow > 0.9 ? 190 : 90; /* an eye down an arrow sees further than one looking for a door */ W.trace(px + fx * dist, py + fy * dist, pz + fz * dist, px + fx * reach, py + fy * reach, pz + fz * reach, 0.02, 0.02, 0.02, TR); let far = dist + (reach - dist) * TR.fraction, body = null, best = 1e9; const lax = coarse ? 0.09 : 0.024;
  for (const b of S.bodies) { if (b === me || b.dead || b.ghost || (b.kind === "folk" && !b.hollow)) continue; const bx = b.x - px, by = b.y + b.h * 0.55 - py, bz = b.z - pz, t = bx * fx + by * fy + bz * fz; if (t < dist * 0.7 || t > far + b.r) continue; const ex = bx - fx * t, ey = by - fy * t, ez = bz - fz * t, off = Math.hypot(ex, ez), w = b.kind === "thing" ? 0.4 : 1; if (off < b.r + t * lax * w && Math.abs(ey) < b.h * 0.55 + t * lax * w && t + off * 3 + (w < 1 ? 6 : 0) < best) { best = t + off * 3 + (w < 1 ? 6 : 0); body = b; } }
  /* A thumb cannot point and strike at once. With nobody in the middle of the picture, what is cast from a touch screen or a pad goes to whoever comes first ahead of you; a mouse is taken at its word, and so is a bow somebody is looking down. */
  if (!body && !lockT && !S.aiming && (me.cast || me.act && me.act.spark) && device() !== "keys") body = target.best(me, 26, { cone: 0.5, up: 12, turn: 14 });
  const A = S.aim; A.body = lockT || body; const o = A.body; if (o) { A.x = o.x; A.y = o.y + o.h * 0.55; A.z = o.z; } else { A.x = px + fx * far; A.y = py + fy * far; A.z = pz + fz * far; if (TR.fraction < 1) { A.x -= fx * 0.1; A.y -= fy * 0.1; A.z -= fz * 0.1; } }
}
