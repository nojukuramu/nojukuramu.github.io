/* figures.js — everybody else's body, as you see it.
 *
 * Each player is the CC0 body from models.js, posed every frame by rig.js
 * from the seventeen bones skeleton.js computed — the same points the
 * hitboxes and the hack API use, so a head you can see is a head you can
 * hit. Their armour is their colour, the lens across the eyes glows in it,
 * and the gun or blade in their hand is the one they are holding.
 *
 * What a body does between and on top of those bones is drawn here only, and
 * kept small, because the bones are what gets hit: a change of pose is eased
 * instead of jumped, a gun kicks, a chest breathes, a landing gives, a hit
 * makes them flinch, a magazine is changed by hand. The dead are the
 * exception — nothing can hit them, so they fall properly: knees first, then
 * the way they were going or were pushed, down to whatever ground is there.
 *
 * Until the models have loaded (or if they never do) a player is the
 * mannequin this game always drew: limbs as cylinders stretched between two
 * bones. Both kinds carry an x-ray copy that a hack's highlight() shows
 * through walls. */

import * as THREE from "three";
import { S, on } from "./state.js";
import { BI, feet } from "./skeleton.js";
import { owns, renderPos, world } from "./game.js";
import { ray, newTrace } from "./brush.js";
import { clamp, damp } from "./util.js";
import { GUNS, gunOf, grappleOut, utilOut } from "./weapons.js";
import { utilModel } from "./worldfx.js";
import { LUNGE } from "./movement.js";
import { humanCopy, gunCopy, paint, bodyMaterial, hasHuman, onModels } from "./models.js";
import { visorGeometry } from "./gear.js";
import { makeRig, poseRig, rigPoint } from "./rig.js";

let scene = null, shadows = false, cheap = false;
const figs = new Map();
const xrayMat = new Map();
const DIE_T = 2.8;

export function initFigures(sc) {
  scene = sc;
  // the models arrive after the first match may have started: rebuild everyone as a body
  onModels(() => { for (const id of [...figs.keys()]) dropFigure(id); });
  on("hit", (a, b) => { const f = b && figs.get(b.id); if (f) { f.flash = 0.16; flinch(f, a, b); } });
  on("died", (b, byId, info) => { const f = b && figs.get(b.id); if (f) { f.killer = byId; f.headshot = !!info && info.part === "head"; } });
  on("arms", (a, e) => { const f = e.type === "throw" && figs.get(a.id); if (f) f.throwT = 0.4; });
  on("fired", (a, e) => { const f = figs.get(a.id); if (f) { f.muzzleT = 0.06; f.kick = Math.min(1, (f.kick || 0) + (KICKS[e.gun] || 0.45)); } });
}
/* A flash at the muzzle of whatever somebody is holding, the frame they fire. */
const flashTex = (() => {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,250,230,1)"); r.addColorStop(0.3, "rgba(255,200,110,0.85)"); r.addColorStop(1, "rgba(255,140,40,0)");
  g.fillStyle = r; g.beginPath();
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, rr = i % 2 ? 13 : 32; g.lineTo(32 + Math.cos(a) * rr, 32 + Math.sin(a) * rr); }
  g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
const flashMat = new THREE.SpriteMaterial({ map: flashTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
function muzzleFlash(f, dt) {
  const H = f.held;
  if (!f.flashSprite) { f.flashSprite = new THREE.Sprite(flashMat); f.flashSprite.visible = false; }
  f.muzzleT = Math.max(0, (f.muzzleT || 0) - dt);
  const on = f.muzzleT > 0 && H && H.obj && !!GUNS[H.key];
  if (on && f.flashSprite.parent !== H.obj) H.obj.add(f.flashSprite);
  f.flashSprite.visible = !!on;
  if (on) { f.flashSprite.position.copy(H.t.muzzle); f.flashSprite.scale.setScalar(0.32 + Math.random() * 0.18); f.flashSprite.material.rotation = Math.random() * 6.28; }
}
const mzTmp = new THREE.Vector3();
/** Where somebody's muzzle is in the world, if their body is drawn with a gun in its hand. */
export function muzzleOf(id, out) {
  const f = figs.get(id);
  if (!f || f.kind !== "human" || !f.g.visible || !f.held.obj || !GUNS[f.held.key]) return null;
  f.held.obj.updateWorldMatrix(true, false);
  return out.copy(f.held.t.muzzle).applyMatrix4(f.held.obj.matrixWorld);
}
/** Shadows on or off; and on the low tier, bodies lit the cheap way (rebuilt, since the material changes). */
export function figureQuality(on, low) {
  shadows = on;
  if (low !== cheap) { cheap = low; for (const id of [...figs.keys()]) dropFigure(id); return; }
  for (const f of figs.values()) f.g.traverse((o) => { if (o.isMesh && !o.userData.xray && !o.userData.glow) o.castShadow = on; });
}
function xray(hl) {
  let mat = xrayMat.get(hl);
  if (!mat) { mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(hl), transparent: true, opacity: 0.5, depthTest: false, depthWrite: false }); xrayMat.set(hl, mat); }
  return mat;
}

/* ---------------------------------------------------------------
   The body
   --------------------------------------------------------------- */
let visorGeo = null;
function makeHuman(a) {
  const c = humanCopy();
  const rig = makeRig(c);
  const mat = bodyMaterial(a.color, a.id, cheap);
  c.mesh.material = mat;
  c.mesh.castShadow = shadows;
  // the lens across the eyes, glowing in the player's colour: it reads at any distance
  const visorMat = new THREE.MeshStandardMaterial({ color: 0x0c1016, emissive: a.color, emissiveIntensity: 0.3, roughness: 0.12, metalness: 0.3, side: THREE.DoubleSide });
  if (!visorGeo) visorGeo = visorGeometry();
  const visor = new THREE.Mesh(visorGeo, visorMat);
  const B = rig.bind;
  const headInv = B.wq.Head.clone().invert();
  visor.position.copy(B.wp.Head).negate().applyQuaternion(headInv);
  visor.quaternion.copy(headInv);
  visor.castShadow = false; visor.userData.glow = true;
  c.bones.Head.add(visor);
  // the x-ray copy: the same skin, on the same skeleton, drawn over everything
  const xm = new THREE.SkinnedMesh(c.mesh.geometry, xray("#ffffff"));
  xm.bind(c.mesh.skeleton, c.mesh.bindMatrix);
  xm.position.copy(c.mesh.position); xm.quaternion.copy(c.mesh.quaternion); xm.scale.copy(c.mesh.scale);
  xm.frustumCulled = false; xm.renderOrder = 10; xm.visible = false; xm.userData.xray = true;
  c.mesh.parent.add(xm);
  const g = new THREE.Group();
  g.add(c.root);
  scene.add(g);
  return { kind: "human", g, rig, mat, visorMat, xm, color: a.color, seed: a.id, held: { key: "", obj: null, t: null }, flash: 0, dieT: -1, wasAlive: a.alive, anim: newAnim() };
}

/* Pose targets in the body's frame, made from the game's bones. */
const JOINTS = [["pelvis", "pelvis"], ["spine", "spine"], ["chest", "chest"], ["neck", "neck"], ["head", "head"], ["lHand", "l_hand"], ["rHand", "r_hand"],
  ["lElbow", "l_elbow"], ["rElbow", "r_elbow"], ["lFoot", "l_foot"], ["rFoot", "r_foot"], ["lKnee", "l_knee"], ["rKnee", "r_knee"]].map(([k, n]) => [k, BI[n]]);
const KEYS = JOINTS.map((j) => j[0]).concat("hipR", "shR");
const UPPER = ["spine", "chest", "neck", "head", "lHand", "rHand", "lElbow", "rElbow"];
const T = { pitch: 0, lTip: 0, rTip: 0, footYaw: 0, footFree: 0, limp: 0 };
for (const k of KEYS) T[k] = new THREE.Vector3();
const KICKS = { wasp: 0.5, brick: 1, hornet: 0.35, kestrel: 0.45, mauler: 1, talon: 1, condor: 1, cannon: 1 };
/* What is remembered about a body from one frame to the next: where each joint was asked to be, how far it is
   still drawn from there, and where it was last drawn (which is where a fall starts). */
function newAnim() {
  const A = { fresh: true, was: {}, off: {}, drawn: {}, tips: { l: 0, r: 0, yaw: 0, free: 0 }, l: 0, r: 0, yaw: 0, free: 0,
    t: Math.random() * 20, ground: true, vx: 0, vy: 0, vz: 0, dip: 0, dipV: 0, sprint: 0, swap: 0, reload: 0, fx: 0, fz: 0, hit: 0, fall: null };
  for (const k of KEYS) { A.was[k] = new THREE.Vector3(); A.off[k] = new THREE.Vector3(); A.drawn[k] = new THREE.Vector3(); }
  return A;
}
const gq = new THREE.Quaternion(), gp = new THREE.Vector3(), tmp = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0);
function localBone(a, i, out) {
  const bn = a.bones, b = a.body, cy = Math.cos(b.yaw), sy = Math.sin(b.yaw);
  const dx = bn[i * 3] - b.x, dz = bn[i * 3 + 2] - b.z;
  return out.set(dx * cy - dz * sy, bn[i * 3 + 1] - b.y, dx * sy + dz * cy);
}
/* Where a wrist sits relative to the point the hand closes on, in the held thing's own frame. */
const GRIP_WRIST = new THREE.Vector3(0, -0.04, 0.075), SUPPORT_WRIST = new THREE.Vector3(-0.03, -0.055, 0.045);
function holdFor(f, a) {
  const A = a.arms, g = gunOf(A);
  // a grenade or a mine is held in the fingers: the model that flies, with no anchors to speak of
  const key = g ? g.id : grappleOut(A) ? "grapple" : utilOut(A) ? "u:" + A.util : A.melee;
  const H = f.held;
  if (H.key !== key) {
    if (H.obj) H.obj.removeFromParent();
    const c = key.startsWith("u:") ? { obj: utilModel(A.util).g, t: { muzzle: new THREE.Vector3(), support: null } } : gunCopy(key, { world: true });
    H.key = key; H.obj = c ? c.obj : null; H.t = c ? c.t : null;
    if (H.obj) { H.obj.traverse((o) => { if (o.isMesh) o.castShadow = shadows; }); f.g.children[0].add(H.obj); }
  }
  return g;
}
/* How far a joint may be drawn from its bone while it catches up: little where a shot is aimed, more at the feet. */
const CAP = { hipR: 1.5, shR: 1.5, pelvis: 0.08, spine: 0.08, chest: 0.08, neck: 0.08, head: 0.08, rHand: 0.05, lHand: 0.15, lElbow: 0.18, rElbow: 0.18, lFoot: 0.18, rFoot: 0.18, lKnee: 0.18, rKnee: 0.18 };
const EUL = new THREE.Euler(0, 0, 0, "YXZ"), jump = new THREE.Vector3(), vR = new THREE.Vector3();
/* A pose that jumps — a jump leaves the ground, a slide starts — is drawn from where it was and carried
   over in a tenth of a second. Ordinary motion is left alone, so a walking foot never lags its bone. */
function ease(A, dt) {
  const most = 0.035 + dt * 7, keep = Math.exp(-dt * 15);
  for (const k of KEYS) {
    const v = T[k], o = A.off[k];
    if (A.fresh) o.set(0, 0, 0);
    else {
      jump.subVectors(A.was[k], v);
      if (jump.lengthSq() > most * most) o.add(jump);
      o.multiplyScalar(keep);
      const l = o.length(), cap = CAP[k];
      if (l > cap) o.multiplyScalar(cap / l);
    }
    A.was[k].copy(v);
    v.add(o);
  }
  T.hipR.normalize(); T.shR.normalize();
  A.fresh = false;
}
/** Somebody was hit: they give the way the shot was going. */
function flinch(f, by, b) {
  if (!f.anim || !b.alive) return;
  const dx = by ? b.body.x - by.body.x : 0, dz = by ? b.body.z - by.body.z : 0, l = Math.hypot(dx, dz) || 1;
  const c = Math.cos(b.body.yaw), s = Math.sin(b.body.yaw);
  f.anim.hit = 1; f.anim.fx = (dx * c - dz * s) / l; f.anim.fz = (dx * s + dz * c) / l;
}
const shift = (x, y, z) => { for (const k of UPPER) { const v = T[k]; v.x += x; v.y += y; v.z += z; } };
/* On top of the pose: breath, weight, landings and hits. A few centimetres at most. */
function layers(f, a, dt) {
  const A = f.anim, b = a.body, speed = Math.hypot(b.vx, b.vz), still = b.onGround && !b.sliding ? Math.max(0, 1 - speed / 1.2) : 0;
  A.t += dt;
  const breath = Math.sin(A.t * 1.9), sway = Math.sin(A.t * 0.63 + (a.id | 0)) * 0.012 * still;
  if (b.onGround && !A.ground && !b.sliding) A.dipV += clamp(-A.vy * 0.11, 0, 1.1);
  A.ground = b.onGround;
  // a stiff spring, in steps small enough for a slow frame
  for (let left = Math.min(dt, 0.1); left > 0; left -= 0.016) { const h = Math.min(left, 0.016); A.dipV += (-A.dip * 170 - A.dipV * 17) * h; A.dip = clamp(A.dip + A.dipV * h, -0.01, 0.06); }
  A.hit = Math.max(0, A.hit - dt * 4.5);
  const h = A.hit * A.hit;
  T.pelvis.x += sway; T.pelvis.y -= A.dip;
  shift(sway * 0.8 + A.fx * h * 0.02, breath * 0.003 - A.dip, A.fz * h * 0.02);
  T.chest.x += A.fx * h * 0.02; T.chest.z += A.fz * h * 0.02 - A.dip * 0.4;
  T.neck.x += A.fx * h * 0.03; T.neck.z += A.fz * h * 0.03 - A.dip * 0.5;
  T.head.x += A.fx * h * 0.01; T.head.z += A.fz * h * 0.01 - A.dip * 0.5;
  T.shR.applyAxisAngle(UP, -A.fx * h * 0.35);
  T.pitch += breath * 0.008 * still - A.dip * 1.5 - h * 0.12;
}
/* The support hand through a reload: to the magazine, down to a pouch with it, back up, home, and to the handguard. */
const POUCH = new THREE.Vector3(-0.1, 0.12, -0.17), mag = new THREE.Vector3(), pouch = new THREE.Vector3();
function reloadHand(p, support) {
  mag.set(0, -0.12, support.z * 0.4).add(SUPPORT_WRIST).applyQuaternion(gq).add(gp);
  pouch.copy(T.pelvis).add(POUCH);
  const e = (a, b) => { const k = clamp((p - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  T.lHand.lerp(mag, e(0, 0.14)).lerp(pouch, e(0.18, 0.34)).lerp(mag, e(0.42, 0.62));
  tmp.copy(support).add(SUPPORT_WRIST).applyQuaternion(gq).add(gp);
  T.lHand.lerp(tmp, e(0.74, 0.95));
}
function poseHuman(f, a, dt) {
  const A = f.anim, body = a.body;
  for (const [k, i] of JOINTS) localBone(a, i, T[k]);
  T.hipR.subVectors(localBone(a, BI.r_hip, vR), localBone(a, BI.l_hip, tmp)).normalize();
  T.shR.subVectors(localBone(a, BI.r_shoulder, vR), localBone(a, BI.l_shoulder, tmp)).normalize();
  T.pitch = body.pitch || 0; T.limp = 0;
  ease(A, dt);
  feet(body, a.phase, A.tips);
  A.l = damp(A.l, A.tips.l, 45, dt); A.r = damp(A.r, A.tips.r, 45, dt); A.yaw = damp(A.yaw, A.tips.yaw, 12, dt); A.free = damp(A.free, A.tips.free, 14, dt);
  T.lTip = A.l; T.rTip = A.r; T.footYaw = A.yaw; T.footFree = A.free < 0.01 ? 0 : A.free;
  layers(f, a, dt);
  const pitch = body.pitch || 0;
  const had = f.held.key, g = holdFor(f, a);
  if (had && had !== f.held.key) A.swap = 1;
  const H = f.held;
  A.swap = Math.max(0, A.swap - dt * 3.2);
  f.kick = Math.max(0, (f.kick || 0) - dt * 7);
  f.throwT = Math.max(0, (f.throwT || 0) - dt);
  A.sprint = damp(A.sprint, body.sprinting && body.onGround && (g || H.key === "grapple") ? 1 : 0, 12, dt);
  const rl = g && a.arms.reloadT > 0 ? clamp(1 - a.arms.reloadT / g.reload, 0, 1) : -1;
  A.reload = damp(A.reload, rl >= 0 && rl < 0.85 ? 1 : 0, 10, dt);
  const swing = a.arms.swingT > 0 && !g ? 1 - a.arms.swingT / 0.25 : -1;
  if (swing >= 0) T.shR.applyAxisAngle(UP, Math.cos(swing * Math.PI) * -0.55);      // wound up to the right, through to the left
  if (f.throwT > 0) { const k = Math.sin((1 - f.throwT / 0.4) * Math.PI); T.shR.applyAxisAngle(UP, k * 0.5); T.rHand.y += k * 0.06; T.rHand.z -= k * 0.1; }
  if (H.obj) {
    // the gun lies along the aim with its grip in the right hand; a blade is held up, or swung
    let tilt = 0, turn = 0, roll = 0;
    if (!g && H.key !== "grapple") {
      tilt = a.arms.melee === "lancer" ? -0.15 : 0.95;
      if (swing >= 0) { tilt -= Math.sin(swing * Math.PI) * 1.5; turn = Math.cos(swing * Math.PI) * -0.7; }
      if (body.lunge === LUNGE.DASH) tilt = 0;
      if (body.lunge === LUNGE.CHARGE) tilt = 0.4;
    } else {
      // carried across the chest at a sprint, dropped and brought up again when it changes, tipped over to reload
      const w = A.swap * A.swap, sp = A.sprint;
      tilt = (0.42 - pitch) * sp - w * 0.8 + A.reload * 0.22 + f.kick * 0.07;
      turn = sp * 1.05 + w * 0.2; roll = -A.reload * 0.35 + sp * 0.25;
    }
    EUL.set(pitch + tilt, turn, roll);
    if (body.climbing) EUL.set(-1.2, 0, 0);
    gq.setFromEuler(EUL);
    if (f.kick > 0 && g) { T.rHand.add(tmp.set(0, 0.006, 0.035).multiplyScalar(f.kick).applyQuaternion(gq)); T.shR.applyAxisAngle(UP, -f.kick * 0.09); }
    gp.copy(T.rHand);
    gp.y -= A.swap * A.swap * 0.035;
    H.obj.position.copy(gp); H.obj.quaternion.copy(gq);
    T.rHand.copy(GRIP_WRIST).applyQuaternion(gq).add(gp);
    if (H.t.support && !body.climbing && !body.hook) {
      if (rl >= 0) reloadHand(rl, H.t.support);
      else T.lHand.copy(H.t.support).add(SUPPORT_WRIST).applyQuaternion(gq).add(gp);
    }
    H.obj.visible = true;
  }
  for (const k of KEYS) A.drawn[k].copy(T[k]);
  A.vx = body.vx; A.vy = body.vy; A.vz = body.vz;
  poseRig(f.rig, T);
  // a standing body's legs are a few centimetres shorter than the game's: let it settle onto its feet
  const lf = rigPoint(f.rig, "LeftFoot"), rf = rigPoint(f.rig, "RightFoot");
  const drop = Math.max(0, Math.min(lf.y - T.lFoot.y, rf.y - T.rFoot.y));
  f.g.children[0].position.y = a.body.y - Math.min(0.06, drop);
}

/* ---------------------------------------------------------------
   The dead
   --------------------------------------------------------------- */
/* A fall is three pictures: how they stood, halfway down, and lying. The middle one is what makes it a fall
   and not a plank going over — the legs give first. Joints in KEYS' order, in the body's frame, feet at y = 0. */
const POSES = {
  // down on both knees, folding forward
  kneel: [[0, 0.48, 0.1], [0, 0.71, 0.05], [0, 0.92, -0.03], [0, 1.06, -0.1], [0, 1.16, -0.2], [-0.3, 0.5, -0.16], [0.3, 0.48, -0.12], [-0.3, 0.7, 0.03], [0.3, 0.7, 0.05],
    [-0.14, 0.1, 0.48], [0.17, 0.1, 0.44], [-0.16, 0.07, 0], [0.18, 0.07, -0.04], [1, 0, 0], [0.98, 0.1, 0.1]],
  // sitting down backwards, arms thrown up
  sit: [[0, 0.44, 0.16], [0, 0.65, 0.25], [0.01, 0.83, 0.36], [0.02, 0.95, 0.45], [0.03, 1.06, 0.48], [-0.42, 0.86, -0.12], [0.42, 0.74, -0.1], [-0.38, 0.72, 0.12], [0.4, 0.66, 0.16],
    [-0.16, 0.07, -0.34], [0.18, 0.09, -0.24], [-0.2, 0.48, -0.2], [0.22, 0.46, -0.16], [1, 0, 0], [0.97, 0, 0.2]],
  front: [[0, 0.13, -0.1], [0, 0.14, -0.34], [0.01, 0.14, -0.56], [0.02, 0.13, -0.72], [0.05, 0.12, -0.86], [-0.36, 0.05, -1.02], [0.36, 0.05, -0.3], [-0.42, 0.07, -0.74], [0.46, 0.09, -0.5],
    [-0.13, 0.1, 0.78], [0.3, 0.1, 0.62], [-0.12, 0.09, 0.34], [0.36, 0.09, 0.22], [0.99, 0.08, 0], [0.98, -0.1, 0]],
  back: [[0, 0.12, 0.2], [0, 0.13, 0.44], [0.01, 0.14, 0.66], [0.03, 0.13, 0.82], [0.07, 0.12, 0.96], [-0.62, 0.05, 0.86], [0.5, 0.05, 0.34], [-0.42, 0.07, 0.72], [0.42, 0.07, 0.56],
    [-0.24, 0.07, -0.42], [0.22, 0.08, -0.68], [-0.28, 0.36, -0.14], [0.2, 0.12, -0.22], [0.99, -0.06, 0], [0.99, 0.06, 0]],
  // on the left side, curled; the right side is its mirror image
  side: [[-0.12, 0.17, 0.02], [-0.35, 0.16, 0], [-0.57, 0.17, -0.02], [-0.72, 0.16, -0.05], [-0.86, 0.13, -0.1], [-0.84, 0.05, -0.48], [-0.52, 0.07, -0.46], [-0.72, 0.06, -0.24], [-0.5, 0.22, -0.26],
    [0.52, 0.08, -0.1], [0.68, 0.1, 0.12], [0.22, 0.09, -0.32], [0.3, 0.2, -0.14], [0, 0.94, 0.3], [0, 0.97, -0.2]]
};
const MIRROR = { lHand: "rHand", rHand: "lHand", lElbow: "rElbow", rElbow: "lElbow", lFoot: "rFoot", rFoot: "lFoot", lKnee: "rKnee", rKnee: "lKnee" };
/** One of the pictures as vectors by joint, turned over for the other side if `flip`. */
function picture(name, flip) {
  const P = {};
  KEYS.forEach((k, i) => {
    const v = POSES[name][i], to = flip ? MIRROR[k] || k : k, axis = k === "hipR" || k === "shR";
    // mirrored, a joint swaps sides; a direction "to my right" swaps sides and turns round
    P[to] = !flip ? new THREE.Vector3(v[0], v[1], v[2]) : axis ? new THREE.Vector3(v[0], -v[1], -v[2]) : new THREE.Vector3(-v[0], v[1], v[2]);
  });
  return P;
}
const PICTURES = { kneel: picture("kneel"), sit: picture("sit"), front: picture("front"), back: picture("back"), left: picture("side"), right: picture("side", true) };
const TR = newTrace();
/** Decide a fall, once, as it starts: which way, how fast, and what there is to land on. */
function startFall(f, a) {
  const A = f.anim, b = a.body, c = Math.cos(b.yaw), s = Math.sin(b.yaw);
  const k = S.actors.find((x) => x.id === f.killer);
  let px = A.vx * 0.22, pz = A.vz * 0.22;
  if (k && k !== a) { const dx = b.x - k.body.x, dz = b.z - k.body.z, l = Math.hypot(dx, dz) || 1; px += dx / l * 0.8; pz += dz / l * 0.8; }
  const x = px * c - pz * s, z = px * s + pz * c;
  let end = Math.abs(x) > Math.abs(z) * 1.15 ? (x < 0 ? "left" : "right") : z > 0 ? "back" : "front";
  // through the head there is no stagger: straight down, mostly forward
  if (f.headshot && end === "back" && (a.deaths || 0) % 3) end = "front";
  // carried on a little by the speed they had, but not into a wall
  const v = Math.hypot(A.vx, A.vz), far = Math.min(0.9, v * 0.11);
  let dx = 0, dz = 0;
  if (far > 0.02) {
    const ux = A.vx / v, uz = A.vz / v;
    ray(world(), b.x, b.y + 0.4, b.z, b.x + ux * (far + 0.9), b.y + 0.4, b.z + uz * (far + 0.9), TR);
    const m = Math.min(far, Math.max(0, TR.fraction * (far + 0.9) - 0.9)); dx = ux * m; dz = uz * m;
  }
  ray(world(), b.x + dx, b.y + 0.5, b.z + dz, b.x + dx, b.y - 30, b.z + dz, TR);
  const floor = TR.fraction < 1 ? TR.y : b.y;
  A.fall = { mid: end === "back" ? PICTURES.sit : PICTURES.kneel, end: PICTURES[end], t1: f.headshot ? 0.26 : 0.34, t2: f.headshot ? 0.66 : 0.78,
    dx, dz, y: b.y, vy: Math.min(4, A.vy), floor, spin: ((((a.id | 0) * 7 + (a.deaths || 0) * 3) % 9) / 8 - 0.5) * 0.7, seen: false,
    gx: 0, gy: 0, gz: 0, gq: new THREE.Quaternion(), drop: new THREE.Quaternion() };
  if (f.held.obj) {
    const o = f.held.obj, Q = A.fall;
    Q.gx = o.position.x; Q.gy = o.position.y; Q.gz = o.position.z; Q.gq.copy(o.quaternion);
    Q.drop.setFromEuler(EUL.set(0, 0.5 + Q.spin * 2, Math.PI / 2));      // flat on its side
  }
  f.killer = null; f.headshot = false;
}
function poseDead(f, a, dt) {
  const A = f.anim, Q = A.fall, root = f.g.children[0], t = f.dieT;
  // off a ledge or out of the air, they come down first
  Q.vy -= 19 * dt; Q.y += Q.vy * dt;
  if (Q.y < Q.floor) { Q.y = Q.floor; Q.vy = 0; }
  const go = 1 - Math.exp(-t * 4);
  for (const k of KEYS) {
    // hands and the head arrive after the body they hang from
    const late = k === "lHand" || k === "rHand" ? 0.07 : k === "head" || k === "lElbow" || k === "rElbow" ? 0.035 : 0, tt = Math.max(0, t - late);
    let k1 = Math.min(1, tt / Q.t1); k1 = k1 * k1 * (3 - 2 * k1);
    let k2 = clamp((tt - Q.t1 * 0.75) / (Q.t2 - Q.t1 * 0.75), 0, 1); k2 *= k2;             // faster and faster, as falling is
    T[k].copy(A.drawn[k]).lerp(Q.mid[k], k1).lerp(Q.end[k], k2);
  }
  // it gives once as it lands
  const s = t - Q.t2;
  if (s > 0 && s < 0.5) { const b = Math.sin(s / 0.24 * Math.PI) * Math.exp(-s * 9) * 0.05; if (b > 0) { T.chest.y += b; T.neck.y += b * 1.3; T.head.y += b * 1.6; T.lHand.y += b; T.rHand.y += b; } }
  const down = clamp(t / Q.t1, 0, 1);
  T.hipR.normalize(); T.shR.normalize();
  T.limp = down; T.footFree = Math.max(A.free, down); T.lTip = A.l; T.rTip = A.r; T.footYaw = A.yaw;
  poseRig(f.rig, T);
  root.rotation.set(0, a.body.yaw + Q.spin * go, 0, "YXZ");
  root.position.set(a.body.x + Q.dx * go, Q.y - Math.max(0, t - (DIE_T - 0.7)) * 0.6, a.body.z + Q.dz * go);
  if (f.held.obj) {
    const o = f.held.obj, g = Math.min(1, t / 0.42);
    o.position.set(Q.gx + g * 0.18, Math.max(0.035, Q.gy - 9.5 * t * t), Q.gz - g * 0.12);
    o.quaternion.copy(Q.gq).slerp(Q.drop, g);
  }
}

/* ---------------------------------------------------------------
   The mannequin, for before the models arrive
   --------------------------------------------------------------- */
const UP = new THREE.Vector3(0, 1, 0);
const cyl = new THREE.CylinderGeometry(1, 1, 1, 8, 1);
const boxG = new THREE.BoxGeometry(1, 1, 1);
const sph = new THREE.SphereGeometry(1, 10, 8);
const bodyMat = new THREE.MeshStandardMaterial({ color: 0xc9cfd9, roughness: 0.7 });
const darkMat = new THREE.MeshStandardMaterial({ color: 0x2a303b, roughness: 0.6 });
const LIMBS = [
  ["l_shoulder", "l_elbow", 0.07], ["l_elbow", "l_hand", 0.058], ["r_shoulder", "r_elbow", 0.07], ["r_elbow", "r_hand", 0.058],
  ["l_hip", "l_knee", 0.095], ["l_knee", "l_foot", 0.078], ["r_hip", "r_knee", 0.095], ["r_knee", "r_foot", 0.078],
  ["chest", "neck", 0.06]
];
function makeMannequin(a) {
  const g = new THREE.Group();
  const accent = new THREE.MeshStandardMaterial({ color: a.color, emissive: a.color, emissiveIntensity: 0.35, roughness: 0.6 });
  const parts = [];
  const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.matrixAutoUpdate = false; m.castShadow = shadows; g.add(m); parts.push(m); return m; };
  const limbs = LIMBS.map(([p, q, r]) => ({ m: add(cyl, bodyMat), a: BI[p], b: BI[q], r }));
  const torso = add(boxG, bodyMat), belt = add(boxG, accent), head = add(boxG, bodyMat), visor = add(boxG, accent);
  const hands = [add(sph, darkMat), add(sph, darkMat)];
  const feet = [add(boxG, darkMat), add(boxG, darkMat)];
  const pads = [add(boxG, accent), add(boxG, accent)];
  const gun = add(boxG, darkMat);
  const xg = new THREE.Group();
  xg.visible = false;
  const xparts = parts.map((p) => { const m = new THREE.Mesh(p.geometry, null); m.matrixAutoUpdate = false; m.renderOrder = 10; m.userData.xray = true; xg.add(m); return m; });
  scene.add(g); scene.add(xg);
  return { kind: "box", g, accent, limbs, torso, belt, head, visor, hands, feet, pads, gun, parts, xg, xparts, color: a.color, flash: 0, dieT: -1, wasAlive: a.alive };
}
const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vD = new THREE.Vector3(), mTmp = new THREE.Matrix4(), qTmp = new THREE.Quaternion(), sTmp = new THREE.Vector3();
const bx = new THREE.Vector3(), by = new THREE.Vector3(), bz = new THREE.Vector3();
function bone(bones, i, v) { return v.set(bones[i * 3], bones[i * 3 + 1], bones[i * 3 + 2]); }
function segment(m, a, b, r) {
  vD.subVectors(b, a);
  const len = vD.length() || 0.001;
  qTmp.setFromUnitVectors(UP, vD.multiplyScalar(1 / len));
  sTmp.set(r, len, r);
  vA.addVectors(a, b).multiplyScalar(0.5);
  m.matrix.compose(vA, qTmp, sTmp);
}
function oriented(m, c, yAxis, fwd, sx, sy, sz) {
  by.copy(yAxis).normalize();
  bz.copy(fwd).addScaledVector(by, -fwd.dot(by)).normalize().negate();
  bx.crossVectors(by, bz);
  mTmp.makeBasis(bx, by, bz);
  mTmp.scale(sTmp.set(sx, sy, sz));
  mTmp.setPosition(c);
  m.matrix.copy(mTmp);
}
const P = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
function poseMannequin(f, a) {
  const bn = a.bones;
  for (const L of f.limbs) segment(L.m, bone(bn, L.a, P[0]), bone(bn, L.b, P[1]), L.r);
  const yaw = a.body.yaw, fwd = P[5].set(-Math.sin(yaw), 0, -Math.cos(yaw));
  const chest = bone(bn, BI.chest, P[0]), pelvis = bone(bn, BI.pelvis, P[1]);
  const up = P[2].subVectors(chest, pelvis);
  const mid = P[3].addVectors(chest, pelvis).multiplyScalar(0.5);
  oriented(f.torso, mid, up, fwd, 0.4, up.length() + 0.18, 0.24);
  oriented(f.belt, pelvis, up, fwd, 0.42, 0.08, 0.26);
  const head = bone(bn, BI.head, P[3]);
  const neck = bone(bn, BI.neck, P[4]);
  const hup = P[2].subVectors(head, neck);
  const look = P[4].set(-Math.sin(yaw) * Math.cos(a.body.pitch), Math.sin(a.body.pitch), -Math.cos(yaw) * Math.cos(a.body.pitch));
  oriented(f.head, head, hup, look, 0.25, 0.28, 0.27);
  vA.copy(head).addScaledVector(look, 0.12);
  oriented(f.visor, vA, hup, look, 0.2, 0.07, 0.05);
  for (const [i, side] of [[0, "l"], [1, "r"]]) {
    const h = bone(bn, BI[side + "_hand"], P[0]);
    f.hands[i].matrix.compose(h, qTmp.identity(), sTmp.set(0.06, 0.06, 0.06));
    const ft = bone(bn, BI[side + "_foot"], P[1]);
    vA.copy(ft).addScaledVector(fwd, 0.06); vA.y = Math.max(vA.y, ft.y);
    oriented(f.feet[i], vA, UP, fwd, 0.11, 0.08, 0.26);
    const sh = bone(bn, BI[side + "_shoulder"], P[2]);
    oriented(f.pads[i], sh, up, fwd, 0.14, 0.08, 0.2);
  }
  const rh = bone(bn, BI.r_hand, P[0]);
  const g = gunOf(a.arms);
  const grapple = grappleOut(a.arms);
  const long = g ? (g.hold === "pistol" ? 0.22 : g.id === "talon" ? 0.95 : g.id === "mauler" ? 0.7 : 0.6) : grapple ? 0.26 : a.arms.melee === "lancer" ? 1.7 : 0.95;
  const thick = g ? (g.hold === "pistol" ? 0.05 : 0.07) : grapple ? 0.06 : 0.025;
  vA.copy(rh).addScaledVector(look, long * 0.4);
  const side = P[1].crossVectors(look, UP).normalize();
  oriented(f.gun, vA, look, side.lengthSq() > 0 ? P[2].crossVectors(side, look) : UP, thick, long, thick * 1.6);
}

/* ---------------------------------------------------------------
   Every frame
   --------------------------------------------------------------- */
function makeFigure(a) { const f = hasHuman() ? makeHuman(a) : makeMannequin(a); figs.set(a.id, f); return f; }
function dropFigure(id) {
  const f = figs.get(id);
  if (!f) return;
  f.g.removeFromParent();
  if (f.xg) f.xg.removeFromParent();
  if (f.kind === "box") f.accent.dispose();
  else { f.mat.map.dispose(); f.mat.dispose(); f.visorMat.dispose(); }
  figs.delete(id);
}
function setColor(f, c) {
  f.color = c;
  if (f.kind === "box") { f.accent.color.setHex(c); f.accent.emissive.setHex(c); return; }
  f.mat.map.dispose();
  f.mat.map = paint(c, f.seed);
  f.visorMat.emissive.setHex(c);
}

/** `list`: whose bodies to draw. The match's, or the one behind the menus (stage.js). */
export function syncFigures(alpha, dt, list) {
  const seen = new Set();
  const third = S.hackView && S.hackView.thirdPerson;
  for (const a of list || S.actors) {
    seen.add(a.id);
    let f = figs.get(a.id);
    if (!f) f = makeFigure(a);
    if (f.color !== a.color) setColor(f, a.color);
    const mine = a === S.me && !third && !(S.me && !S.me.alive);
    // a death leaves the body for a moment, falling, before it goes
    if (f.wasAlive && !a.alive) f.dieT = 0;
    if (a.alive) { if (f.anim && !f.wasAlive) f.anim.fresh = true; f.dieT = -1; }
    f.wasAlive = a.alive;
    const dying = !a.alive && f.dieT >= 0 && f.dieT < DIE_T && a !== S.me;
    const vis = (a.alive || dying) && a.heard && !mine;
    f.g.visible = vis;
    if (!vis) { if (f.xg) f.xg.visible = false; if (f.xm) f.xm.visible = false; continue; }
    if (owns(a) && a.alive) {
      const p = renderPos(a, alpha);
      f.g.position.set(p[0] - a.body.x, p[1] - a.body.y, p[2] - a.body.z);
    } else if (a.alive) f.g.position.set(0, 0, 0);
    if (f.kind === "human") {
      if (a.alive) {
        f.g.children[0].position.set(a.body.x, a.body.y, a.body.z);
        f.g.children[0].rotation.set(0, a.body.yaw, 0, "YXZ");
        f.anim.fall = null;
        poseHuman(f, a, dt);
      } else {
        if (!f.anim.fall) startFall(f, a);
        f.dieT += dt;
        f.g.position.set(0, 0, 0);
        poseDead(f, a, dt);
      }
      muzzleFlash(f, dt);
      f.flash = Math.max(0, f.flash - dt);
      f.mat.emissive.setRGB(1, 0.25, 0.2);
      f.mat.emissiveIntensity = f.flash > 0 ? f.flash * 7 : 0;
      const hl = S.highlights && S.highlights.get(a.id);
      f.xm.visible = !!hl && a.alive;
      if (hl) f.xm.material = xray(hl);
    } else {
      if (!a.alive) { f.g.visible = false; continue; }
      poseMannequin(f, a);
      for (const m of f.parts) m.matrixWorldNeedsUpdate = true;
      const hl = S.highlights && S.highlights.get(a.id);
      if (hl) {
        f.xg.visible = true;
        f.xg.position.copy(f.g.position);
        f.parts.forEach((p, i) => { f.xparts[i].matrix.copy(p.matrix); f.xparts[i].material = xray(hl); });
      } else f.xg.visible = false;
    }
  }
  for (const id of [...figs.keys()]) if (!seen.has(id)) dropFigure(id);
}
export function hideFigures() { for (const f of figs.values()) { f.g.visible = false; if (f.xg) f.xg.visible = false; } }
export const figureCount = () => figs.size;
export const figureKinds = () => [...figs.values()].map((f) => f.kind);
/** One player's figure, for tools/e2e.js to check a body stands where its bones are. */
export const figureOf = (id) => figs.get(id) || null;
