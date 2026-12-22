/* viewmodel.js — your own gun and arms, drawn over the world.
 *
 * They are a second scene with their own camera, drawn after the world with
 * the depth cleared, so a gun never sinks into a wall. That camera is at the
 * eye looking straight ahead, which is what makes aiming down the sights
 * exact: every model's sight line is level (models.js), so putting the sight
 * on this camera's axis puts it in the middle of the screen — where the
 * world camera's axis is, and where the shot goes — whatever the screen's
 * shape and whatever the two fields of view are. The old pose put the sights
 * a few centimetres under the axis; on a wide screen they looked nearly
 * right, on a tall one they pointed at the floor.
 *
 * Kick and sway turn the gun about its sight while aimed, so the front post
 * jumps and settles back onto the target rather than the whole gun sliding
 * off it. The arms are the same body every player has (rig.js), their hands
 * placed on the grip and the handguard. Until the models load, the old box
 * guns stand in, given sights of their own.
 *
 * What moves it comes in layers, each its own small thing:
 *
 *   - springs, for what has weight: the gun lags behind a quick turn and a
 *     change of direction, every shot shoves it back and up by its own weight
 *     and it rings past level and settles, a landing drops it (LAG, SPR);
 *   - the walk: a figure of eight in step with the footfalls, wider at a
 *     sprint, where the gun is carried canted across the body;
 *   - moves, keyframed the way an animator keys them — putting one thing away
 *     and drawing the next, two cuts that answer each other, a butt jabbed, a
 *     throw with the pin pulled first (MOVES);
 *   - reloads and bolts, keyed on the game's own clocks so they always finish
 *     when the gun does, with the hands on a track of their own (HANDS): to
 *     the magazine, to the pouch, home, and to the charging handle — and
 *     every key that makes a noise sits where audio.js makes it.
 *
 * Aimed, all of it goes quiet. What is left turns about the line of sight or
 * runs along it, neither of which can take the sights off the target. */

import * as THREE from "three";
import { S } from "./state.js";
import { GUNS, gunOf, grappleOut, utilOut } from "./weapons.js";
import { LUNGE, HOOK, mantleOf } from "./movement.js";
import { utilModel } from "./worldfx.js";
import { clamp, damp, wrapAngle, bank, spring } from "./util.js";
import { feel } from "./camfx.js";
import { gunCopy, humanCopy, paint, bodyMaterial, hasHuman, onModels } from "./models.js";
import { makeRig, poseRig } from "./rig.js";

export const vScene = new THREE.Scene();
export const vCam = new THREE.PerspectiveCamera(60, 1, 0.01, 10);
vScene.add(new THREE.HemisphereLight(0xe2e0d8, 0x5a4c3c, 1.25));
const vsun = new THREE.DirectionalLight(0xffdcae, 2.2);
vsun.position.set(0.4, 1, 0.5);
vScene.add(vsun);
const fireLight = new THREE.PointLight(0xffc477, 0, 1.6, 2);
vScene.add(fireLight);

const holder = new THREE.Group();          // where the held thing is; its children are drawn
vScene.add(holder);
const items = {};                          // key -> { obj, muzzle, sight, support, box }

/* ---------------------------------------------------------------
   The old box guns, with sights, for before the models arrive
   --------------------------------------------------------------- */
const boxG = new THREE.BoxGeometry(1, 1, 1);
const metal = new THREE.MeshStandardMaterial({ color: 0x3a4250, roughness: 0.5, metalness: 0.4 });
const dark = new THREE.MeshStandardMaterial({ color: 0x1b2029, roughness: 0.6, metalness: 0.2 });
const glove = new THREE.MeshStandardMaterial({ color: 0x2e3542, roughness: 0.8 });
const sleeve = new THREE.MeshStandardMaterial({ color: 0x4b5668, roughness: 0.8 });
const accentVm = new THREE.MeshStandardMaterial({ color: 0x39c6e8, emissive: 0x1a7f99, emissiveIntensity: 0.6 });
const bladeMat = new THREE.MeshStandardMaterial({ color: 0xe6edf5, roughness: 0.2, metalness: 0.9 });
function part(g, mat, sx, sy, sz, x, y, z, rx) {
  const m = new THREE.Mesh(boxG, mat);
  m.scale.set(sx, sy, sz); m.position.set(x, y, z);
  if (rx) m.rotation.x = rx;
  g.add(m);
  return m;
}
function boxItem(id) {
  const inner = new THREE.Group(), g = new THREE.Group();
  inner.scale.setScalar(0.72);
  g.add(inner);
  const G = GUNS[id];
  let muzzle, sight = null, support = null;
  part(inner, glove, 0.045, 0.075, 0.065, 0, -0.07, 0.02, -0.3);
  part(inner, sleeve, 0.065, 0.065, 0.3, 0.015, -0.1, 0.19);
  if (G && G.hold === "pistol") {
    const L = id === "brick" ? 0.24 : 0.18;
    part(inner, metal, 0.036, 0.05, L, 0, 0, -L / 2 + 0.03);
    part(inner, dark, 0.032, 0.095, 0.045, 0, -0.06, 0.012, 0.25);
    part(inner, accentVm, 0.037, 0.006, L * 0.7, 0, -0.012, -L / 2 + 0.03);
    part(inner, dark, 0.008, 0.012, 0.012, 0, 0.031, -L + 0.05);
    if (id === "brick") part(inner, metal, 0.052, 0.052, 0.06, 0, -0.004, -0.03);
    muzzle = [0, 0.005, -L + 0.02]; sight = [0, 0.031, 0.02];
  } else if (G) {
    const L = id === "condor" ? 0.86 : id === "talon" ? 0.72 : id === "mauler" ? 0.54 : id === "hornet" ? 0.36 : 0.5;
    part(inner, metal, 0.042, 0.06, L * 0.62, 0, 0, -L * 0.25);
    part(inner, dark, 0.022, 0.022, L * 0.45, 0, 0.008, -L * 0.72);
    part(inner, accentVm, 0.043, 0.006, L * 0.5, 0, -0.016, -L * 0.25);
    part(inner, dark, 0.036, 0.1, 0.045, 0, -0.07, 0.02, 0.2);
    part(inner, dark, 0.034, 0.07, 0.14, 0, -0.005, 0.12);
    part(inner, glove, 0.045, 0.06, 0.07, -0.028, -0.045, -L * 0.42);
    part(inner, sleeve, 0.06, 0.06, 0.32, -0.06, -0.09, -L * 0.1);
    if (G.scope) { part(inner, dark, 0.04, 0.04, 0.24, 0, 0.058, -0.14); part(inner, accentVm, 0.042, 0.042, 0.01, 0, 0.058, -0.02); sight = [0, 0.058, -0.02]; }
    else { part(inner, dark, 0.012, 0.022, 0.03, 0, 0.04, -L * 0.05); part(inner, dark, 0.008, 0.02, 0.01, 0, 0.04, -L * 0.85); sight = [0, 0.051, -L * 0.05]; }
    if (id === "mauler") part(inner, dark, 0.05, 0.04, 0.18, 0, -0.035, -L * 0.62);
    if (id === "hornet") part(inner, dark, 0.026, 0.13, 0.036, 0, -0.1, -0.07);
    if (id === "kestrel") part(inner, dark, 0.03, 0.12, 0.05, 0, -0.09, -0.1, 0.25);
    if (id === "condor") { part(inner, dark, 0.05, 0.05, 0.1, 0, 0.008, -L * 0.98); part(inner, dark, 0.012, 0.11, 0.012, 0.03, -0.06, -L * 0.7, 0.4); part(inner, dark, 0.012, 0.11, 0.012, -0.03, -0.06, -L * 0.7, 0.4); }
    muzzle = [0, 0.008, -L * 0.95];
  } else if (id === "grapple") {
    // the grappling gun: a stubby launcher with the hook sitting in its mouth
    part(inner, dark, 0.05, 0.06, 0.2, 0, 0, -0.07);
    part(inner, accentVm, 0.052, 0.012, 0.14, 0, 0.032, -0.07);
    part(inner, metal, 0.034, 0.034, 0.08, 0, 0, -0.2);
    part(inner, metal, 0.07, 0.012, 0.012, 0, 0, -0.245);
    part(inner, dark, 0.032, 0.095, 0.045, 0, -0.07, 0.01, 0.25);
    muzzle = [0, 0, -0.25]; sight = [0, 0.04, 0.02];
  } else if (id === "katana") {
    part(inner, dark, 0.03, 0.03, 0.2, 0, -0.03, 0.02);
    part(inner, accentVm, 0.08, 0.012, 0.03, 0, -0.03, -0.09);
    part(inner, bladeMat, 0.012, 0.035, 0.7, 0, -0.02, -0.45);
    muzzle = [0, 0, -0.8];
  } else {
    part(inner, dark, 0.03, 0.03, 0.9, 0, -0.03, -0.2);
    part(inner, accentVm, 0.05, 0.05, 0.05, 0, -0.03, -0.66);
    part(inner, bladeMat, 0.02, 0.06, 0.28, 0, -0.03, -0.82);
    muzzle = [0, 0, -0.95];
  }
  const v = (a) => (a ? new THREE.Vector3(a[0], a[1], a[2]).multiplyScalar(0.72) : null);
  return { obj: g, muzzle: v(muzzle), sight: v(sight), support: v(support), box: true };
}
function itemFor(key) {
  let it = items[key];
  if (key.startsWith("u:")) {
    // a grenade or a mine in the hand: the same model that flies, held in the fingers
    if (it) return it;
    const m = utilModel(key.slice(2));
    m.g.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    // a grenade sits big in the fingers; a mine's case would fill the screen at that size
    m.g.scale.setScalar(key === "u:frag" || key === "u:flash" ? 1.15 : 0.7);
    it = { obj: m.g, muzzle: new THREE.Vector3(0, 0.05, -0.05), sight: null, support: null, box: false, util: true };
    it.obj.visible = false; holder.add(it.obj); items[key] = it;
    return it;
  }
  const want = !!gunCopy(key) ? "model" : "box";
  if (it && (it.box ? "box" : "model") === want) return it;
  if (it) it.obj.removeFromParent();
  if (want === "model") {
    const c = gunCopy(key);
    c.obj.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    it = { obj: c.obj, muzzle: c.t.muzzle, sight: c.t.sight, support: c.t.support, box: false, parts: partsOf(c.obj, c.t.parts), at: c.t.at || {} };
  } else it = boxItem(key);
  it.obj.visible = false;
  holder.add(it.obj);
  items[key] = it;
  return it;
}

/* ---------------------------------------------------------------
   Arms
   --------------------------------------------------------------- */
/*
 * The body's hands are open mittens: one chain for the four fingers, one for the thumb. Closing them is this
 * file's business (rig.js stops at the wrist): round a grip, round a handguard, half open on the way between.
 */
const CURL = [["Index1", 1.0], ["Index2", 1.3], ["Index3", 0.95], ["Thumb2", 0.35], ["Thumb3", 0.45]];
function fingersOf(c, side) { return { at: -1, w: 0, q: new THREE.Quaternion(), f: CURL.map(([n, k]) => { const b = c.bones[side + "Hand" + n]; return b ? { b, k, rest: b.quaternion.clone() } : null; }).filter(Boolean) }; }
const cq = new THREE.Quaternion(), CX = new THREE.Vector3(1, 0, 0);
function closeHand(h, k, dt) {
  h.at = h.at < 0 ? k : damp(h.at, k, 16, dt);
  for (const f of h.f) f.b.quaternion.copy(f.rest).multiply(cq.setFromAxisAngle(CX, f.k * h.at));
}
/*
 * Which way a hand is turned. rig.js carries it straight on from the forearm, palm down, which holds nothing; so
 * for each way of holding, this says where the fingers point and where the palm faces, in the gun's own frame.
 * Places with no entry here leave the hand as the arm brings it.
 */
const HOLDS = {
  grip: [-0.15, 0.12, -1, -1, 0.05, 0.1], knob: [-0.45, 0.1, -0.85, -0.25, -1, 0], ball: [-0.35, 0.55, -0.75, -0.8, 0.25, -0.5],
  support: [0.5, 0.3, -0.8, 0.7, 0.7, 0], cup: [0.35, 0.12, -0.92, 1, 0.1, 0.3], shaft: [0.6, 0.2, -0.75, 0.6, 0.75, 0.2],
  mag: [0.45, 0.35, -0.8, 1, -0.15, 0.4], over: [0.7, 0.3, -0.6, 0.25, -1, -0.2], pin: [0.75, 0.3, -0.55, 0.45, -0.4, -0.8]
};
const HOLD_AT = { grip: "grip", bolt: "knob", boltBack: "knob", support: "support", racked: "support", mag: "mag", under: "mag", tugged: "mag", behind: "over", low: "mag", handle: "over", handleBack: "over", pin: "pin", yank: "pin" };
const holdCache = {};
const L3 = new THREE.Vector3(), P3 = new THREE.Vector3(), C3 = new THREE.Vector3(), M4 = new THREE.Matrix4(), M5 = new THREE.Matrix4();
/** The turn that takes a hand from the bind pose (arms out, palms down) to a hold. */
function holdTurn(side, name) {
  const id = side + name;
  if (!holdCache[id]) {
    const h = HOLDS[name];
    L3.set(side === "Right" ? 1 : -1, 0, 0); P3.set(0, -1, 0); M4.makeBasis(L3, P3, C3.crossVectors(L3, P3));
    L3.set(h[0], h[1], h[2]).normalize(); P3.set(h[3], h[4], h[5]); P3.addScaledVector(L3, -P3.dot(L3)).normalize();
    M5.makeBasis(L3, P3, C3.crossVectors(L3, P3));
    holdCache[id] = new THREE.Quaternion().setFromRotationMatrix(M5.multiply(M4.transpose()));
  }
  return holdCache[id];
}
const LONG = new THREE.Vector3(0, 1, 0), wq = new THREE.Quaternion(), fq = new THREE.Quaternion();
/** Turn a posed hand to a hold (or, with none, leave it), easing from the last; the forearm takes part of the roll. */
function turnHand(rig, side, h, name, w, dt) {
  h.w = damp(h.w, name ? w : 0, 14, dt);
  if (name) { if (h.w < 0.02) h.q.copy(holdTurn(side, name)); else h.q.slerp(holdTurn(side, name), 1 - Math.exp(-16 * dt)); }
  if (h.w < 0.01) return;
  const F = rig.b[side + "ForeArm"], H = rig.b[side + "Hand"];
  cq.setFromAxisAngle(LONG, (side === "Right" ? -0.6 : -0.7) * h.w);
  F.quaternion.multiply(cq);
  fq.copy(rig.W[side + "ForeArm"]).multiply(cq).invert();
  wq.copy(q).multiply(h.q).multiply(rig.bind.wq[side + "Hand"]).premultiply(fq);
  H.quaternion.slerp(wq, h.w);
}
let arms = null;                           // { rig, mat, color, seed }
const EYE = new THREE.Vector3(0, 1.68, -0.09);  // the body's eye, in its own frame
function armsFor(a) {
  if (!hasHuman()) return null;
  if (!arms) {
    const c = humanCopy();
    const rig = makeRig(c);
    const mat = bodyMaterial(a.color, a.id, false);
    c.mesh.material = mat;
    c.root.position.copy(EYE).negate();
    // the camera is inside this head: fold the head and neck away to nothing
    c.bones.Neck.scale.setScalar(0.0001);
    // and your own hands a touch smaller than life: this close they would fill the screen
    c.bones.LeftHand.scale.setScalar(0.82); c.bones.RightHand.scale.setScalar(0.82);
    vScene.add(c.root);
    arms = { rig, mat, color: a.color, seed: a.id, root: c.root, left: fingersOf(c, "Left"), right: fingersOf(c, "Right") };
  }
  if (arms.color !== a.color || arms.seed !== a.id) { arms.mat.map.dispose(); arms.mat.map = paint(a.color, a.id); arms.color = a.color; arms.seed = a.id; }
  return arms;
}
onModels(() => { for (const k in items) { if (items[k].util) continue; items[k].obj.removeFromParent(); delete items[k]; } V.key = ""; });
const T = { pelvis: new THREE.Vector3(0, 0.955, 0), spine: new THREE.Vector3(0, 1.19, 0.01), chest: new THREE.Vector3(0, 1.41, 0.02), neck: new THREE.Vector3(0, 1.5, 0.02), head: new THREE.Vector3(0, 1.62, 0),
  lHand: new THREE.Vector3(), rHand: new THREE.Vector3(), lElbow: new THREE.Vector3(-0.55, 1.0, 0.25), rElbow: new THREE.Vector3(0.55, 1.0, 0.25), pitch: 0 };
const GRIP_WRIST = new THREE.Vector3(0.028, -0.05, 0.075), SUPPORT_WRIST = new THREE.Vector3(-0.03, -0.06, 0.045);
// a pistol's hands sit low on the grip, under the slide, so the sights stay clear
const GRIP_WRIST_P = new THREE.Vector3(0.026, -0.06, 0.075), SUPPORT_WRIST_P = new THREE.Vector3(-0.04, -0.085, 0.05);
// a grenade sits in the fingers, not the palm
const GRIP_WRIST_U = new THREE.Vector3(0.01, -0.05, 0.06);
const LEFT_DOWN = new THREE.Vector3(-0.32, -0.6, 0.0);

/* ---------------------------------------------------------------
   Moves: keyframes
   --------------------------------------------------------------- */
/*
 * A move is a track of keys [t, x, y, z, rx, ry, rz, ease] on a 0..1 timeline:
 * offsets from the held pose, in metres and radians. Between two keys the
 * second key's ease shapes the way there: "s" smooth, "o" a fast start that
 * slows (a strike), "i" a slow start that speeds up (a wind-up), "b" past it
 * and back (an overshoot). This is the part that makes it feel like a hit
 * rather than a slide: anticipation, a quick strike, follow-through, settle.
 */
const EASE = {
  s: (k) => k * k * (3 - 2 * k),
  o: (k) => 1 - Math.pow(1 - k, 3),
  i: (k) => k * k * k,
  b: (k) => { const c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); }
};
const MOVES = {
  // up from the hip, a touch past where it settles, and back; a pistol comes quicker and flatter, out of a holster
  drawLong: { dur: 0.5, keys: [[0, 0.06, -0.32, 0.12, -0.95, 0.5, 0.75], [0.5, -0.004, 0.014, -0.016, 0.1, -0.04, -0.07, "o"], [0.76, 0, -0.006, 0.006, -0.025, 0.012, 0.02, "s"], [1, 0, 0, 0, 0, 0, 0, "s"]] },
  drawPistol: { dur: 0.36, keys: [[0, 0.07, -0.26, 0.16, -1.25, 0.1, 0.25], [0.35, 0.03, -0.06, 0.09, 0.35, 0.05, 0.12, "o"], [0.7, 0, 0.006, -0.03, -0.03, 0, -0.02, "o"], [1, 0, 0, 0, 0, 0, 0, "s"]] },
  drawBlade: { dur: 0.46, keys: [[0, -0.34, -0.26, 0.06, -0.5, 1.3, 1.5], [0.55, 0.03, 0.03, -0.03, 0.14, -0.22, -0.2, "o"], [1, 0, 0, 0, 0, 0, 0, "s"]] },
  // a grenade is brought to the middle, where the other hand takes its pin (HANDS.pin), and cocked back
  drawUtil: { dur: 0.72, keys: [[0, 0.03, -0.26, 0.08, -0.5, 0.2, 0.3], [0.32, -0.09, 0.02, 0.02, 0.1, 0.3, 0.25, "o"], [0.52, -0.09, 0.015, 0.02, 0.1, 0.3, 0.28, "s"], [0.6, -0.07, 0.02, 0.0, 0.0, 0.2, 0.1, "o"], [1, 0, 0, 0, 0, 0, 0, "s"]] },
  // whatever was in hand, on its way out: down and rolled away
  holster: { dur: 0.12, keys: [[0, 0, 0, 0, 0, 0, 0], [1, 0.05, -0.3, 0.1, -0.8, 0.3, 0.55, "i"]] },
  // the katana: wound up to the right, whipped through down and across, carried on, recovered
  katana: { dur: 0.46, keys: [[0, 0, 0, 0, 0, 0, 0], [0.2, 0.05, 0.09, 0.05, 0.7, -0.35, -0.5, "o"], [0.4, -0.14, 0.0, -0.05, -0.7, 0.85, 0.8, "o"], [0.6, -0.24, -0.08, -0.02, -1.0, 1.25, 1.1, "s"], [1, 0, 0, 0, 0, 0, 0, "s"]] },
  // and its answer: back from the left, rising
  katana2: { dur: 0.46, keys: [[0, 0, 0, 0, 0, 0, 0], [0.22, -0.26, -0.03, -0.02, -0.7, 1.15, 1.2, "o"], [0.42, 0.0, 0.05, -0.06, -0.25, -0.25, -1.2, "o"], [0.6, 0.08, 0.13, -0.08, 0.35, -0.8, -1.1, "s"], [1, 0, 0, 0, 0, 0, 0, "s"]] },
  // the lance: drawn back, driven straight in, held a breath, withdrawn; the second goes over the top, rolled
  lancer: { dur: 0.52, keys: [[0, 0, 0, 0, 0, 0, 0], [0.24, 0.02, -0.02, 0.15, 0.12, 0.08, 0, "o"], [0.42, -0.03, 0.02, -0.34, -0.06, 0.02, 0.1, "o"], [0.6, -0.03, 0.015, -0.29, -0.04, 0.02, 0.08, "s"], [1, 0, 0, 0, 0, 0, 0, "s"]] },
  lancer2: { dur: 0.52, keys: [[0, 0, 0, 0, 0, 0, 0], [0.26, 0.03, 0.12, 0.14, -0.22, 0.05, -0.6, "o"], [0.44, -0.05, 0.06, -0.33, -0.2, 0.04, -0.9, "o"], [0.62, -0.05, 0.03, -0.27, -0.22, 0.04, -0.8, "s"], [1, 0, 0, 0, 0, 0, 0, "s"]] },
  // a gun's quick melee: the butt jabbed across, then the muzzle punched back
  bash: { dur: 0.46, keys: [[0, 0, 0, 0, 0, 0, 0], [0.22, 0.05, 0.03, 0.1, -0.25, 0.25, 0.3, "o"], [0.4, -0.09, 0.03, -0.17, 0.3, 0.75, -0.55, "o"], [0.58, -0.08, 0.01, -0.13, 0.25, 0.7, -0.5, "s"], [1, 0, 0, 0, 0, 0, 0, "s"]] },
  bash2: { dur: 0.46, keys: [[0, 0, 0, 0, 0, 0, 0], [0.24, -0.04, -0.02, 0.12, 0.12, 0.35, 0.45, "o"], [0.42, -0.05, 0.05, -0.2, -0.05, 0.1, 0.9, "o"], [0.6, -0.05, 0.04, -0.15, -0.04, 0.1, 0.8, "s"], [1, 0, 0, 0, 0, 0, 0, "s"]] },
  // a grenade: reached back over the shoulder, thrown through, the empty hand coming down
  throw: { dur: 0.46, keys: [[0, 0, 0, 0, 0, 0, 0], [0.28, 0.07, 0.12, 0.09, 0.9, 0.2, -0.35, "o"], [0.5, -0.05, 0.0, -0.24, -0.6, 0.15, 0.2, "o"], [0.72, -0.08, -0.16, -0.14, -1.0, 0.2, 0.3, "s"], [1, 0.03, -0.32, 0.08, 0.4, 0, 0, "s"]] },
  // a quick throw with a gun in hand: the gun is held in against the body while the other arm throws
  quick: { dur: 0.6, keys: [[0, 0, 0, 0, 0, 0, 0], [0.2, 0.05, -0.05, 0.09, 0.4, -0.25, -0.3, "o"], [0.45, 0.07, -0.07, 0.12, 0.3, -0.35, -0.4, "s"], [0.7, 0.04, -0.05, 0.07, 0.25, -0.2, -0.25, "s"], [1, 0, 0, 0, 0, 0, 0, "b"]] }
};
/* Reloads, in stages, on the reload's own clock. The gun is rolled so its magazine well faces the hand that
   feeds it, and it answers what that hand does: tugged as the magazine goes, knocked as the next one seats. */
const RELOADS = {
  // out at 0.11, home at 0.66, slapped at 0.77, the handle let go at 0.81
  rifle: [[0, 0, 0, 0, 0, 0, 0], [0.09, -0.03, 0.068, -0.038, 0.22, -0.1, -0.3, "s"], [0.13, -0.03, 0.062, -0.055, 0.17, -0.11, -0.36, "o"], [0.24, -0.045, 0.095, -0.04, 0.34, -0.14, -0.46, "s"], [0.52, -0.045, 0.085, -0.04, 0.3, -0.12, -0.42, "s"],
    [0.62, -0.045, 0.08, -0.045, 0.28, -0.12, -0.42, "s"], [0.66, -0.04, 0.108, -0.05, 0.34, -0.12, -0.4, "o"], [0.73, -0.035, 0.08, -0.055, 0.24, -0.08, -0.28, "s"], [0.765, -0.03, 0.07, -0.035, 0.2, -0.02, -0.12, "o"], [0.81, -0.02, 0.065, -0.085, 0.1, 0.0, -0.08, "o"], [0.87, -0.01, 0.045, -0.061, 0.05, 0, -0.03, "s"], [1, 0, 0, 0, 0, 0, 0, "s"]],
  // the submachine gun and the pistol: shaken empty with a flick, home at 0.68, the bolt run at 0.9
  smg: [[0, 0, 0, 0, 0, 0, 0], [0.12, -0.02, 0.09, -0.06, 0.35, -0.1, -0.35, "s"], [0.2, -0.02, 0.07, -0.05, 0.22, -0.2, 0.15, "o"], [0.34, -0.04, 0.095, -0.045, 0.38, -0.12, -0.45, "s"], [0.62, -0.04, 0.085, -0.045, 0.34, -0.1, -0.42, "s"],
    [0.68, -0.035, 0.115, -0.055, 0.42, -0.1, -0.4, "o"], [0.78, -0.02, 0.08, -0.06, 0.2, 0.0, 0.2, "s"], [0.87, -0.015, 0.061, -0.013, 0.18, 0.0, 0.25, "o"], [0.92, -0.01, 0.035, -0.045, 0.06, 0, 0.12, "o"], [1, 0, 0, 0, 0, 0, 0, "s"]],
  pistol: [[0, 0, 0, 0, 0, 0, 0], [0.14, -0.03, 0.095, -0.02, 0.55, -0.05, -0.2, "s"], [0.2, -0.02, 0.075, -0.01, 0.4, -0.1, 0.1, "o"], [0.34, -0.05, 0.105, 0.0, 0.6, 0.1, -0.35, "s"], [0.62, -0.05, 0.095, 0.0, 0.55, 0.1, -0.32, "s"],
    [0.68, -0.045, 0.125, -0.01, 0.66, 0.1, -0.3, "o"], [0.78, -0.03, 0.085, -0.01, 0.25, 0.1, -0.15, "s"], [0.86, -0.02, 0.069, 0.024, 0.3, 0.05, -0.1, "o"], [0.9, -0.01, 0.043, -0.024, 0.08, 0.0, -0.04, "o"], [1, 0, 0, 0, 0, 0, 0, "s"]],
  // the revolver: tipped up to drop its brass, down to be fed, and flicked shut at 0.88
  revolver: [[0, 0, 0, 0, 0, 0, 0], [0.12, -0.04, 0.06, 0.0, 0.3, 0.1, -0.55, "s"], [0.22, -0.05, 0.11, 0.03, 1.1, 0.1, -0.5, "o"], [0.27, -0.05, 0.095, 0.03, 0.98, 0.1, -0.5, "o"], [0.32, -0.05, 0.11, 0.03, 1.1, 0.1, -0.5, "b"], [0.46, -0.05, 0.06, 0.0, -0.25, 0.15, -0.45, "s"],
    [0.62, -0.05, 0.052, 0.0, -0.28, 0.15, -0.45, "s"], [0.66, -0.05, 0.065, 0.005, -0.2, 0.15, -0.45, "o"], [0.8, -0.03, 0.06, 0.01, 0.2, 0.15, -0.75, "s"], [0.88, -0.01, 0.037, -0.008, 0.08, -0.05, 0.22, "o"], [1, 0, 0, 0, 0, 0, 0, "b"]],
  // four shells, pushed home at 0.22, 0.38, 0.53 and 0.69, then the slide at 0.82 and 0.9
  pump: [[0, 0, 0, 0, 0, 0, 0], [0.12, -0.02, 0.08, -0.03, 0.28, -0.1, -0.6, "s"], [0.19, -0.02, 0.075, -0.03, 0.26, -0.1, -0.6, "s"], [0.22, -0.02, 0.088, -0.045, 0.3, -0.1, -0.62, "o"], [0.35, -0.02, 0.075, -0.03, 0.26, -0.1, -0.6, "s"], [0.38, -0.02, 0.088, -0.045, 0.3, -0.1, -0.62, "o"],
    [0.5, -0.02, 0.075, -0.03, 0.26, -0.1, -0.6, "s"], [0.53, -0.02, 0.088, -0.045, 0.3, -0.1, -0.62, "o"], [0.66, -0.02, 0.075, -0.03, 0.26, -0.1, -0.6, "s"], [0.69, -0.02, 0.088, -0.045, 0.3, -0.1, -0.62, "o"],
    [0.79, 0, 0.045, -0.06, 0.1, 0.02, -0.1, "s"], [0.83, 0, 0.03, -0.025, 0.14, 0.02, -0.14, "o"], [0.9, 0, 0.031, -0.062, 0.03, 0, -0.05, "o"], [1, 0, 0, 0, 0, 0, 0, "s"]],
  // the bolt lifted and drawn, the magazine home at 0.58, the bolt run forward and locked down
  bolt: [[0, 0, 0, 0, 0, 0, 0], [0.06, 0, 0.005, -0.015, 0.03, 0, 0.16, "s"], [0.14, -0.01, 0.03, -0.04, 0.05, 0, 0.22, "s"], [0.26, -0.01, 0.03, -0.01, 0.09, 0, 0.18, "o"], [0.36, -0.03, 0.07, -0.01, 0.2, -0.1, -0.4, "s"], [0.54, -0.03, 0.06, -0.01, 0.18, -0.1, -0.4, "s"], [0.58, -0.03, 0.085, -0.015, 0.23, -0.1, -0.38, "o"],
    [0.72, -0.01, 0.04, -0.015, 0.08, 0, 0.15, "s"], [0.8, -0.01, 0.03, -0.02, 0.06, 0, 0.18, "s"], [0.88, -0.01, 0.022, -0.046, 0.03, 0, 0.16, "o"], [0.94, 0, -0.001, -0.019, 0.0, 0, -0.04, "o"], [1, 0, 0, 0, 0, 0, 0, "s"]],
  // the cannon stood on its tail, a ball dropped in at 0.45, tamped at 0.62, the breech slammed at 0.92
  cannon: [[0, 0, 0, 0, 0, 0, 0], [0.18, -0.06, 0.08, -0.08, 0.6, 0.1, -0.2, "s"], [0.4, -0.06, 0.09, -0.07, 0.68, 0.1, -0.22, "s"], [0.46, -0.06, 0.07, -0.06, 0.6, 0.1, -0.2, "o"], [0.58, -0.06, 0.09, -0.07, 0.66, 0.1, -0.2, "s"], [0.63, -0.06, 0.06, -0.05, 0.56, 0.1, -0.18, "o"],
    [0.82, -0.03, 0.08, -0.08, 0.35, 0.05, -0.1, "s"], [0.92, 0, 0.005, -0.06, -0.06, 0, 0.04, "o"], [1, 0, 0, 0, 0, 0, 0, "s"]]
};
/* Working the action between shots, on the shot's own clock: the Mauler's slide and the snipers' bolts. */
const CYCLES = {
  pump: [[0, 0, 0, 0, 0, 0, 0], [0.4, 0, 0, 0, 0, 0, 0], [0.53, 0, -0.012, 0.05, 0.1, 0.02, -0.14, "o"], [0.7, 0, 0.006, -0.014, -0.02, 0, -0.04, "o"], [1, 0, 0, 0, 0, 0, 0, "s"]],
  bolt: [[0, 0, 0, 0, 0, 0, 0], [0.16, 0, 0, 0, 0, 0, 0], [0.26, -0.01, -0.012, 0.012, 0.05, 0, 0.2, "s"], [0.42, -0.01, -0.008, 0.045, 0.1, 0, 0.22, "o"], [0.6, -0.01, -0.012, -0.008, 0.03, 0, 0.2, "s"], [0.7, 0, -0.018, 0, -0.01, 0, -0.05, "o"], [1, 0, 0, 0, 0, 0, 0, "s"]]
};
/*
 * Where a hand goes meanwhile: [t, place, ease]. A place is a spot on the gun, which moves with the gun, or a
 * spot on you (place() below), so a hand on its way from one to the other lands on it whatever the gun is doing.
 * `prop` is what it carries between two times: the new magazine, a shell. The models are each one piece, so the
 * old magazine cannot leave the gun; the hand covers it instead, and brings the next from out of sight.
 */
const HANDS = {
  rifle: { left: [[0, "support"], [0.09, "mag"], [0.13, "mag"], [0.24, "tugged", "o"], [0.38, "pouch"], [0.44, "pouch"], [0.58, "under"], [0.66, "mag", "o"], [0.7, "tugged"], [0.73, "handle"], [0.765, "handleBack", "o"], [0.8, "handleBack"], [0.92, "support"]], prop: [0.41, 0.665] },
  smg: { left: [[0, "support"], [0.12, "mag"], [0.2, "tugged", "o"], [0.38, "pouch"], [0.44, "pouch"], [0.6, "under"], [0.68, "mag", "o"], [0.71, "mag"], [0.8, "handle"], [0.87, "handleBack", "o"], [0.9, "handleBack"], [1, "support"]], prop: [0.41, 0.685] },
  pistol: { left: [[0, "support"], [0.12, "under"], [0.34, "pouch"], [0.42, "pouch"], [0.6, "under"], [0.68, "mag", "o"], [0.71, "mag"], [0.8, "handle"], [0.86, "handleBack", "o"], [0.89, "handleBack"], [1, "support"]], prop: [0.38, 0.685] },
  revolver: { left: [[0, "support"], [0.12, "mag"], [0.32, "mag"], [0.42, "pouch"], [0.46, "pouch"], [0.6, "behind"], [0.66, "mag", "o"], [0.76, "mag"], [0.88, "support", "o"], [1, "support"]], prop: [0.44, 0.67] },
  pump: { left: [[0, "support"], [0.1, "pouch"], [0.17, "under"], [0.22, "mag", "o"], [0.28, "low"], [0.33, "under"], [0.38, "mag", "o"], [0.43, "low"], [0.48, "under"], [0.53, "mag", "o"], [0.59, "low"], [0.64, "under"], [0.69, "mag", "o"], [0.78, "support"], [0.83, "racked", "o"], [0.9, "support", "o"], [1, "support"]], prop: [0.08, 0.69] },
  bolt: { left: [[0, "support"], [0.28, "support"], [0.36, "mag"], [0.39, "tugged", "o"], [0.45, "pouch"], [0.54, "under"], [0.58, "mag", "o"], [0.62, "mag"], [0.74, "support"], [1, "support"]], prop: [0.45, 0.585],
    right: [[0, "grip"], [0.06, "bolt"], [0.14, "bolt"], [0.26, "boltBack", "o"], [0.36, "grip"], [0.68, "grip"], [0.76, "boltBack"], [0.8, "boltBack"], [0.88, "bolt", "o"], [0.94, "bolt"], [1, "grip"]] },
  cannon: { left: [[0, "support"], [0.16, "pouch"], [0.24, "pouch"], [0.4, "behind"], [0.46, "mag", "o"], [0.56, "behind"], [0.63, "mag", "o"], [0.7, "mag"], [0.86, "support"], [1, "support"]], prop: [0.2, 0.47] },
  // between shots
  pumpCycle: { left: [[0, "support"], [0.4, "support"], [0.53, "racked", "o"], [0.58, "racked"], [0.7, "support", "o"], [1, "support"]] },
  boltCycle: { right: [[0, "grip"], [0.14, "grip"], [0.25, "bolt"], [0.42, "boltBack", "o"], [0.47, "boltBack"], [0.6, "bolt"], [0.7, "bolt"], [0.84, "grip"], [1, "grip"]] },
  // the pin of a grenade, pulled as it is drawn; and the off-hand throw
  pin: { left: [[0, "down"], [0.32, "pin"], [0.5, "pin"], [0.6, "yank", "o"], [0.72, "yank"], [1, "down"]] },
  quick: { left: [[0, "support"], [0.22, "cocked", "o"], [0.3, "cocked"], [0.5, "thrown", "o"], [0.62, "thrown"], [0.8, "down"], [1, "support"]], prop: [0.12, 0.42] }
};
/*
 * What the gun does meanwhile. Its moving parts are its own (gunsmith.js names them and says how far each
 * goes); these say when, 0 at rest to 1 all the way, on the same clock as the hands, so a part moves while
 * a hand is on it. A part a gun has not got is simply not there to move. `mag` past 1 is out of the gun.
 */
const WORKS = {
  rifle: { mag: [[0.13, 0], [0.22, 1.01], [0.655, 1.01], [0.66, 0]], charge: [[0.73, 0], [0.765, 1], [0.8, 1], [0.825, 0]] },
  smg: { mag: [[0.12, 0], [0.2, 1.01], [0.675, 1.01], [0.68, 0]], charge: [[0.8, 0], [0.87, 1], [0.9, 1], [0.925, 0]] },
  pistol: { mag: [[0.06, 0], [0.13, 1.01], [0.675, 1.01], [0.68, 0]], slide: [[0.8, 0], [0.86, 1], [0.89, 1], [0.905, 0]] },
  revolver: { crane: [[0.08, 0], [0.16, 1], [0.76, 1], [0.84, 0]], cylinder: [[0.6, 0], [0.8, 1]] },
  pump: { pump: [[0.84, 0], [0.89, 1], [0.92, 1], [0.96, 0]] },
  bolt: { turn: [[0.09, 0], [0.14, 1], [0.88, 1], [0.94, 0]], back: [[0.14, 0], [0.26, 1], [0.8, 1], [0.88, 0]], mag: [[0.36, 0], [0.39, 1.01], [0.575, 1.01], [0.58, 0]] },
  cannon: { breech: [[0.1, 0], [0.22, 1], [0.8, 1], [0.91, 0]] },
  pumpCycle: { pump: [[0.4, 0], [0.53, 1], [0.58, 1], [0.7, 0]] },
  boltCycle: { turn: [[0.25, 0], [0.32, 1], [0.6, 1], [0.69, 0]], back: [[0.32, 0], [0.42, 1], [0.47, 1], [0.6, 0]] }
};
const PART_NAMES = ["mag", "slide", "charge", "bolt", "pump", "cylinder", "crane", "trigger", "hammer", "breech"];
function partsOf(obj, travel) {
  if (!travel) return null;
  const P = { travel };
  for (const n of PART_NAMES) { const o = obj.getObjectByName(n); if (o) P[n] = { o, p: o.position.clone(), q: o.quaternion.clone() }; }
  return P;
}
/** A track of [t, v] keys at k: held before the first and after the last. */
function worked(track, k) {
  if (!track || k <= track[0][0]) return track ? track[0][1] : 0;
  for (let i = 1; i < track.length; i++) if (k < track[i][0]) { const a = track[i - 1], b = track[i]; return a[1] + (b[1] - a[1]) * EASE.s((k - a[0]) / (b[0] - a[0])); }
  return track[track.length - 1][1];
}
const pq = new THREE.Quaternion(), PZ = new THREE.Vector3(0, 0, 1), PX = new THREE.Vector3(1, 0, 0);
const slid = (P, n, k, d) => { const s = P[n]; if (s) { s.o.position.copy(s.p); s.o.position.z += k * d; } };
const spun = (P, n, axis, a) => { const s = P[n]; if (s) s.o.quaternion.copy(s.q).multiply(pq.setFromAxisAngle(axis, a)); };
/**
 * Every part where it should be this frame. W: the works in progress and k its clock (or null); shot: seconds
 * since your last one; empty: nothing left in it.
 */
function workParts(P, W, k, shot, empty) {
  if (!P) return;
  const T = P.travel, w = (n) => (W ? worked(W[n], k) : 0);
  // a self-loader's own stroke: back in a blink, home a little slower
  const stroke = shot < 0.025 ? shot / 0.025 : shot < 0.085 ? 1 - (shot - 0.025) / 0.06 : 0;
  // the slide stays back on an empty magazine, until the new one is in and it is let go
  const locked = empty && (!W || k < 0.86) ? 0.86 : 0;
  if (T.slide) slid(P, "slide", Math.max(w("slide"), stroke, W && k > 0.9 ? 0 : locked), T.slide.back);
  if (T.charge) slid(P, "charge", Math.max(w("charge"), T.charge.fires ? stroke : 0), T.charge.back);
  if (T.pump) slid(P, "pump", w("pump"), T.pump.back);
  if (T.bolt && P.bolt) { slid(P, "bolt", w("back"), T.bolt.back); spun(P, "bolt", PZ, w("turn") * T.bolt.turn); }
  if (T.crane) spun(P, "crane", PZ, w("crane") * T.crane.turn);
  if (T.cylinder) spun(P, "cylinder", PZ, w("cylinder") * Math.PI * 2 + V.chamber * Math.PI / 3);
  if (T.breech) spun(P, "breech", PX, w("breech") * T.breech.turn);
  if (T.trigger) spun(P, "trigger", PX, shot < 0.09 ? T.trigger.turn : 0);
  if (T.hammer) spun(P, "hammer", PX, (shot < 0.05 ? 0 : 1) * T.hammer.turn);
  if (T.mag && P.mag) {
    const m = w("mag"), d = T.mag.drop;
    P.mag.o.visible = m <= 1;
    P.mag.o.position.set(P.mag.p.x + d[0] * m, P.mag.p.y + d[1] * m, P.mag.p.z + d[2] * m);
  }
}
/* Spent brass, thrown out to the right and over your shoulder: a small pool, each forgotten as it leaves the picture. */
const brass = [];
const brassMat = new THREE.MeshStandardMaterial({ color: 0xa8843c, roughness: 0.38, metalness: 0.85 }), hullMat = new THREE.MeshStandardMaterial({ color: 0x7a2a22, roughness: 0.6 });
const brassGeo = new THREE.CylinderGeometry(1, 1, 1, 8).rotateX(Math.PI / 2);
for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(brassGeo, brassMat); m.visible = false; vScene.add(m); brass.push({ m, v: new THREE.Vector3(), w: new THREE.Vector3(), t: 0 }); }
let brassI = 0;
/* length and radius of a case, and where the gun's port is, in its own frame */
const CASES = { wasp: [0.019, 0.005, 0.02, 0.045, -0.04], hornet: [0.019, 0.005, 0.025, 0.05, -0.08], kestrel: [0.045, 0.0048, 0.028, 0.055, -0.07], mauler: [0.06, 0.0098, 0.028, 0.03, -0.09], talon: [0.07, 0.007, 0.03, 0.045, -0.08], condor: [0.099, 0.0102, 0.034, 0.05, -0.09] };
function eject(id) {
  const c = CASES[id];
  if (!c) return;
  const b = brass[brassI++ % brass.length], r = Math.random;
  b.m.material = id === "mauler" ? hullMat : brassMat;
  b.m.scale.set(c[1], c[1], c[0]);
  const port = held.at && held.at.port;
  onGun(port ? b.m.position.copy(port) : b.m.position.set(c[2], c[3], c[4])); b.m.quaternion.copy(q);
  b.v.set(1.5 + r() * 0.7, 1.0 + r() * 0.6, 0.35 + r() * 0.5).applyQuaternion(q);
  b.w.set(r() * 18 - 9, r() * 24 - 6, r() * 14 - 7);
  b.t = 0.7; b.m.visible = true;
}
function flyBrass(dt) {
  for (const b of brass) {
    if (b.t <= 0) continue;
    if ((b.t -= dt) <= 0) { b.m.visible = false; continue; }
    b.v.y -= 7.5 * dt; b.m.position.addScaledVector(b.v, dt);
    b.m.rotateX(b.w.x * dt); b.m.rotateY(b.w.y * dt); b.m.rotateZ(b.w.z * dt);
  }
}
const OUT = [0, 0, 0, 0, 0, 0];
/** Where a track is at k (0..1): eased between the two keys either side. */
function sample(keys, k, out) {
  out = out || OUT;
  let i = 1;
  while (i < keys.length - 1 && keys[i][0] < k) i++;
  const a = keys[i - 1], b = keys[i];
  const span = b[0] - a[0];
  const u = span > 0 ? Math.max(0, Math.min(1, (k - a[0]) / span)) : 1;
  const e = (EASE[b[7] || "s"] || EASE.s)(u);
  for (let j = 0; j < 6; j++) out[j] = a[j + 1] + (b[j + 1] - a[j + 1]) * e;
  return out;
}
const NOW = [0, 0, 0, 0, 0, 0], RL = [0, 0, 0, 0, 0, 0];
/* The move being played: one object, reused. */
const MV = { name: "", t: 0, dur: 1 };
let move = null;
function play(name, dur) { MV.name = name; MV.t = 0; MV.dur = dur || MOVES[name].dur; move = MV; }

/* ---------------------------------------------------------------
   Springs: what has weight
   --------------------------------------------------------------- */
/* Banks of six springs, the same six offsets as a key (util.js; camfx.js shakes the view with the same ones). */
// a shot, a landing: stiff and a little under-damped, so it rings back past level once and settles
const SPR = bank([300, 340, 380, 420, 300, 300], [20, 22, 22, 21, 18, 18]);
// the gun's own inertia: it trails a turn and a change of direction, softly, barely overshooting as you stop
const LAG = bank([120, 120, 110, 130, 130, 90], [17, 17, 17, 18, 18, 15]);
// a long burst or a big shot pushes you off the line, slowly given and slowly taken back
const PUSH = bank([60, 60, 60, 60, 60, 60], [15, 15, 15, 15, 15, 15]);
/* Per gun: how hard a shot shoves back (m/s), flips up (rad/s) and twists; which way it likes to roll; how quickly
   it comes back (1 is a rifle's: a light pistol snaps, a .50 takes its time); and how much of it pushes you. */
const KICK = {
  wasp: [0.9, 10, 2, 1.5, 1.5, 0.05], brick: [1.8, 21, 4, 4, 0.75, 0.25], hornet: [0.6, 4, 2.5, 0.8, 1.35, 0.06], kestrel: [0.9, 6, 2.2, 1.2, 1, 0.08],
  mauler: [2.4, 15, 4, 3, 0.65, 0.4], talon: [2.5, 14, 3, 2.5, 0.55, 0.45], condor: [3.3, 19, 5, 4, 0.4, 0.7], cannon: [3.6, 22, 6, -4, 0.45, 0.8]
};
/** How hard a gun shoves, a rifle being about 1: the view takes its share (camfx.js). */
export const kickOf = (gun) => (KICK[gun] || [1])[0];
/* How far the keys have carried what you hold from its rest, all of them together, and whether the hands are too
   busy with it for the trigger to work: the head follows them (camfx.js). */
export const hands6 = { v: [0, 0, 0, 0, 0, 0], busy: false };
const carry6 = (m, w, busy) => { hands6.busy = hands6.busy || busy; for (let j = 0; j < 6; j++) hands6.v[j] += m[j] * w; };
const restHands = () => { hands6.busy = false; hands6.v.fill(0); };
/* How heavy each thing is to swing about: scales how far it trails. */
const HEFT = { wasp: 0.7, brick: 0.9, hornet: 0.85, mauler: 1.15, talon: 1.3, condor: 1.55, cannon: 1.4, lancer: 1.2, grapple: 0.8 };

/* ---------------------------------------------------------------
   Every frame
   --------------------------------------------------------------- */
const V = { lastYaw: 0, lastPitch: 0, flashT: 0, swing: 0, swapT: 0, key: "", sprint: 0, air: 0, slide: 0, rush: 0, rushT: 0, hook: 0, stop: 0, wasGround: true, ride: 0, climb: 0, mantle: 0,
  crouch: 0, wasCrouch: false, wasSlide: false, wasHook: 0, breath: 0, stiff: 1, away: 0, awayDur: 0, awayKey: "", combo: 0, comboT: 0, drawn: true, shot: 9, chamber: 0, brassOut: true };
export function vmFire(e) {
  const k = KICK[e.gun] || [1, 8, 2, 1, 1, 0.1], ads = S.me ? S.me.arms.ads : 0;
  V.stiff = k[4];
  SPR.v[2] += k[0]; SPR.v[3] += k[1] * (1 - ads * 0.45);
  SPR.v[4] += (Math.random() - 0.5) * k[2]; SPR.v[5] += k[3] * (0.5 + Math.random() * 0.7) + (Math.random() - 0.5) * k[2];
  SPR.v[1] += k[0] * 0.15;
  PUSH.v[2] += k[5] * 1.6; PUSH.v[3] += k[5] * 4;
  V.flashT = 0.055;
  V.shot = 0; V.chamber++; V.brassOut = false;
}
/* A cut: the keyed swing for the blade in hand, or a jab with a gun's butt. A second soon after the first answers it from the other side. */
export function vmSwing() {
  V.swing = 1;
  const A = S.me && S.me.arms;
  if (!A) return;
  V.combo = V.comboT > 0 ? 1 - V.combo : 0; V.comboT = 1.1;
  play((A.cur === 2 ? (A.melee === "lancer" ? "lancer" : "katana") : "bash") + (V.combo ? "2" : ""));
}
/** A cut that landed at speed: everything stops for an instant, then carries on harder. */
export function vmHitStop(k) { V.stop = 0.05 + 0.04 * (k || 1); SPR.v[3] -= 4; SPR.v[2] -= 0.8; }
export function vmThrow(quick) { play(quick ? "quick" : "throw"); }
export function vmLand(v) { SPR.v[1] -= Math.min(1.6, v * 0.09); SPR.v[3] -= Math.min(4, v * 0.25); SPR.v[5] += Math.min(2, v * 0.1); }
export function vmJump() { SPR.v[1] -= 0.45; SPR.v[3] += 1.5; }
/* The grapple in the left hand: a stubby launcher, drawn only while its rope is out. */
const launcher = new THREE.Group();
part(launcher, dark, 0.05, 0.05, 0.16, 0, 0, -0.04);
part(launcher, accentVm, 0.052, 0.012, 0.1, 0, 0.026, -0.04);
part(launcher, metal, 0.03, 0.03, 0.05, 0, 0, -0.14);
launcher.visible = false;
vScene.add(launcher);
/* What a hand brings to the gun: a magazine, a shell, a loader, a ball — and the grenade of an off-hand throw. */
const props = new THREE.Group();
vScene.add(props);
const PROPS = {};
function prop(name, geo, color, rough) { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.35 })); m.visible = false; props.add(m); PROPS[name] = m; }
prop("mag", new THREE.BoxGeometry(0.022, 0.13, 0.05), 0x23272d, 0.55);
prop("smallMag", new THREE.BoxGeometry(0.018, 0.09, 0.028), 0x23272d, 0.55);
prop("shell", new THREE.CylinderGeometry(0.0095, 0.0095, 0.06, 10).rotateX(Math.PI / 2), 0x8c2a22, 0.6);
prop("loader", new THREE.CylinderGeometry(0.018, 0.018, 0.035, 12).rotateX(Math.PI / 2), 0x9a7a3e, 0.4);
prop("ball", new THREE.SphereGeometry(0.036, 16, 12), 0x24272c, 0.5);
const RELOAD_PROP = { rifle: "mag", smg: "mag", pistol: "smallMag", revolver: "loader", pump: "shell", bolt: "smallMag", cannon: "ball" };
let shownProp = null;
/* The magazine in the hand is the gun's own, when it has one that comes out. */
function magOf(it, name) {
  if (!it.parts || !it.parts.mag || !/mag/i.test(name)) return null;
  if (!it.magProp) {
    const m = it.parts.mag.o.clone(true), box = new THREE.Box3().setFromObject(m), g = new THREE.Group();
    m.visible = true; m.quaternion.copy(it.parts.mag.q);
    m.position.set(0, 0, 0); box.setFromObject(m); m.position.sub(box.getCenter(new THREE.Vector3()));
    g.add(m); g.visible = false; props.add(g); it.magProp = g;
  }
  return it.magProp;
}
function propFor(name) {
  if (name.startsWith("u:") && !PROPS[name]) {
    const m = utilModel(name.slice(2)).g;
    m.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    m.scale.setScalar(name === "u:frag" || name === "u:flash" ? 1.05 : 0.65); m.visible = false; props.add(m); PROPS[name] = m;
  }
  return PROPS[name];
}
const HOOK_HAND = new THREE.Vector3(-0.17, -0.13, -0.42);   // where the launcher's mouth sits, in the eye's frame
const flashTex = (() => {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,250,230,1)"); r.addColorStop(0.25, "rgba(255,210,120,0.9)"); r.addColorStop(1, "rgba(255,140,40,0)");
  g.fillStyle = r; g.beginPath();
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, rr = i % 2 ? 12 : 32; g.lineTo(32 + Math.cos(a) * rr, 32 + Math.sin(a) * rr); }
  g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
vScene.add(flash);

const pivot = new THREE.Vector3(), q = new THREE.Quaternion(), e3 = new THREE.Euler(0, 0, 0, "YXZ"), tmp = new THREE.Vector3();
const mz = new THREE.Vector3();

/* ---------------------------------------------------------------
   Where a hand can go
   --------------------------------------------------------------- */
/* On each gun, in its own frame: where the feeding hand meets it, what it pulls to charge it, and the bolt's knob. */
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const FEED = { kestrel: v3(0, -0.085, -0.1), hornet: v3(0, -0.095, -0.085), wasp: v3(0, -0.075, 0.022), brick: v3(-0.022, 0.018, -0.05), mauler: v3(0, -0.012, -0.17), talon: v3(0, -0.045, -0.13), condor: v3(0, -0.055, -0.15), cannon: v3(0, 0.07, 0.035) };
const CHARGE = { kestrel: v3(-0.02, 0.085, 0.03), hornet: v3(-0.024, 0.05, -0.09), wasp: v3(-0.012, 0.045, 0.02) };
const KNOB = { talon: v3(0.05, 0.035, -0.02), condor: v3(0.058, 0.04, -0.025) };
const NOWHERE = v3(0, 0, 0);
/* From what the fingers touch back to the wrist, which is what the rig is given. */
const FEED_WRIST = v3(-0.045, -0.075, 0.05), CHARGE_WRIST = v3(-0.075, -0.03, 0.05), KNOB_WRIST = v3(0.035, -0.045, 0.075);
const POMMEL = v3(-0.03, -0.055, 0.135);      // the katana's other hand, behind the first
const held = { id: "", support: null, at: null, pistol: false, util: false };
function onGun(out) { return out.applyQuaternion(q).add(holder.position); }
/*
 * An arm is shorter than some of these guns. A point further along the gun than the left hand can go is brought
 * back along it to where it can, so the hand holds the gun there instead of hovering beside it, short of the mark.
 */
const L_SHOULDER = v3(-0.2, -0.25, 0.12), REACH = 0.57, axis = new THREE.Vector3(), rel = new THREE.Vector3();
function withinReach(out) {
  rel.subVectors(out, L_SHOULDER);
  const far = rel.lengthSq() - REACH * REACH;
  if (far <= 0) return out;
  axis.set(0, 0, 1).applyQuaternion(q);
  const b = rel.dot(axis), d = b * b - far;
  return out.addScaledVector(axis, d > 0 ? -b - Math.sqrt(d) : -b);
}
/** A place by name, from the eye. */
function place(name, out) {
  const at = held.at || NOWHERE, feed = at.feed || FEED[held.id] || NOWHERE, charge = at.charge || CHARGE[held.id] || feed, knob = at.knob || KNOB[held.id] || NOWHERE;
  switch (name) {
    case "support": return held.support ? withinReach(onGun(out.copy(held.support).add(held.pistol ? SUPPORT_WRIST_P : SUPPORT_WRIST))) : held.id === "katana" ? onGun(out.copy(POMMEL)) : out.copy(LEFT_DOWN);
    case "racked": return withinReach(onGun(out.copy(held.support || NOWHERE).add(SUPPORT_WRIST))).add(tmp.set(0, 0, 0.085).applyQuaternion(q));
    case "mag": return onGun(out.copy(feed).add(FEED_WRIST));
    case "under": return onGun(out.copy(feed).add(FEED_WRIST).add(tmp.set(-0.005, -0.075, 0.02)));
    case "tugged": return onGun(out.copy(feed).add(FEED_WRIST).add(tmp.set(-0.03, -0.13, 0.04)));
    case "behind": return onGun(out.copy(feed).add(FEED_WRIST).add(tmp.set(-0.03, 0.02, 0.1)));
    case "low": return onGun(out.copy(feed).add(FEED_WRIST).add(tmp.set(-0.05, -0.2, 0.06)));
    case "handle": return onGun(out.copy(charge).add(CHARGE_WRIST));
    case "handleBack": return onGun(out.copy(charge).add(CHARGE_WRIST).add(tmp.set(-0.006, 0, held.pistol ? 0.035 : 0.075)));
    case "bolt": return onGun(out.copy(knob).add(KNOB_WRIST));
    case "boltBack": return onGun(out.copy(knob).add(KNOB_WRIST).add(tmp.set(-0.005, 0.02, 0.085)));
    case "grip": return onGun(out.copy(held.util ? GRIP_WRIST_U : held.pistol ? GRIP_WRIST_P : GRIP_WRIST));
    case "pin": return onGun(out.set(-0.055, 0.035, 0.05));
    case "yank": return onGun(out.set(-0.25, -0.03, 0.08));
    case "pouch": return out.set(-0.17, -0.42, -0.2);
    case "cocked": return out.set(-0.3, -0.05, -0.3);
    case "thrown": return out.set(-0.1, -0.05, -0.52);
    default: return out.copy(LEFT_DOWN);
  }
}
const hA = new THREE.Vector3(), hB = new THREE.Vector3();
/** The place a track is on its way to at k. */
function headed(track, k) {
  let i = 1;
  while (i < track.length - 1 && track[i][0] < k) i++;
  return track[i][1];
}
function travelling(track, k) {
  let i = 1;
  while (i < track.length - 1 && track[i][0] < k) i++;
  return track[i - 1][1] !== track[i][1];
}
/** Where a hand's track has it at k, in the body's frame. */
function follow(track, k, out) {
  let i = 1;
  while (i < track.length - 1 && track[i][0] < k) i++;
  const a = track[i - 1], b = track[i], span = b[0] - a[0];
  const u = EASE[b[2] || "s"](span > 0 ? clamp((k - a[0]) / span, 0, 1) : 1);
  place(a[1], hA);
  if (a[1] !== b[1]) hA.lerp(place(b[1], hB), u);
  return out.copy(hA).add(EYE);
}
export let vmVisible = false, vmScoped = false;
let current = null;

/* The gun's own field of view: a fixed vertical one on a screen wider than 5:4, so the gun is the
   same size on any monitor, and a fixed horizontal one on anything narrower, so a phone held upright
   still has the gun in frame instead of off its right edge. */
const VM_FOV = 62;
function vmFov(aspect) {
  if (aspect >= 1.25) return VM_FOV;
  return 2 * Math.atan(Math.tan(VM_FOV * Math.PI / 360) * 1.25 / aspect) * 180 / Math.PI;
}

const reloadKind = (g) => (g.id === "cannon" ? "cannon" : g.pump ? "pump" : g.bolt ? "bolt" : g.id === "brick" ? "revolver" : g.hold === "pistol" ? "pistol" : g.id === "hornet" ? "smg" : "rifle");
const drawFor = (g, grapple, util) => (util ? "drawUtil" : g || grapple ? ((g && g.hold !== "pistol") ? "drawLong" : "drawPistol") : "drawBlade");

export function updateViewmodel(dt, aspect, zoom) {
  const a = S.me;
  const third = S.hackView && S.hackView.thirdPerson;
  if (!a || !a.alive || third) { restHands(); holder.visible = false; launcher.visible = false; if (shownProp) { shownProp.visible = false; shownProp = null; } if (arms) arms.root.visible = false; flash.material.opacity = 0; fireLight.intensity = 0; vmVisible = false; vmScoped = false; move = null; V.key = ""; V.away = 0; return; }
  const A = a.arms, body = a.body;
  const wanted = gunOf(A) ? gunOf(A).id : grappleOut(A) ? "grapple" : utilOut(A) ? "u:" + A.util : A.melee;
  // what was in hand goes down before the next comes up: the first part of the swap, while no trigger works anyway
  if (wanted !== V.key) {
    V.awayDur = V.key ? Math.min(0.13, A.swapT * 0.4) : 0; V.away = V.awayDur; V.awayKey = V.key; V.key = wanted; V.swapT = 1;
    if (V.away > 0) play("holster", V.awayDur); else move = null;
    if (V.away <= 0) V.awayKey = "";
    V.drawn = false;
  }
  V.away = Math.max(0, V.away - dt);
  const key = V.away > 0 ? V.awayKey : wanted;
  const g = GUNS[key] || null, grapple = key === "grapple", util = key.startsWith("u:"), lance = key === "lancer", blade = !g && !grapple && !util;
  const pistol = (g && g.hold === "pistol") || grapple;
  if (V.away <= 0 && !V.drawn) { V.drawn = true; const d = drawFor(g, grapple, util); play(d, util ? 0 : MOVES[d].dur * (g ? clamp(g.swap / 0.35, 0.8, 1.5) : 1)); }
  const it = itemFor(key);
  if (current !== it || !it.obj.visible) { for (const k in items) items[k].obj.visible = false; it.obj.visible = true; }
  current = it;
  holder.visible = true;
  held.id = key; held.support = it.support; held.at = it.at || null; held.pistol = pistol; held.util = util;

  // hit-stop: a cut that lands at speed freezes the hands for an instant
  V.stop = Math.max(0, V.stop - dt);
  const adt = V.stop > 0 ? dt * 0.08 : dt;
  // how you are moving, along your own right and forward
  const cy = Math.cos(body.yaw), sy = Math.sin(body.yaw);
  const vr = body.vx * cy - body.vz * sy, vf = -body.vx * sy - body.vz * cy;
  V.breath = (V.breath + dt * 1.5) % (Math.PI * 2);
  const inv = dt > 0 ? 1 / dt : 0;
  const dy = clamp(wrapAngle(S.view.yaw - V.lastYaw) * inv, -7, 7), dp = clamp((S.view.pitch - V.lastPitch) * inv, -7, 7);
  V.lastYaw = S.view.yaw; V.lastPitch = S.view.pitch;
  V.swing = Math.max(0, V.swing - adt * 3.2);
  V.comboT = Math.max(0, V.comboT - dt);
  V.swapT = Math.max(0, V.swapT - dt * 4);
  const ads = V.away > 0 ? 0 : A.ads, hip = 1 - ads;
  V.sprint = damp(V.sprint, body.sprinting && !ads && A.reloadT <= 0 && !(move && !move.name.startsWith("draw")) ? 1 : 0, 9, dt);
  V.air = damp(V.air, body.onGround ? 0 : clamp(-body.vy * 0.04, -0.6, 0.6), 8, dt);
  V.crouch = damp(V.crouch, body.crouched && !body.sliding ? 1 : 0, 9, dt);
  // what jolts the hands: landing or taking off, going down or coming up, the hook leaving and biting
  if (body.onGround && !V.wasGround) vmLand(Math.max(0, body.landSpeed || 0));
  V.wasGround = body.onGround;
  if (!!body.crouched !== V.wasCrouch) { V.wasCrouch = !!body.crouched; SPR.v[1] += V.wasCrouch ? -0.35 : 0.25; SPR.v[3] += V.wasCrouch ? -1 : 0.8; }
  if (!!body.sliding !== V.wasSlide) { V.wasSlide = !!body.sliding; if (V.wasSlide) { SPR.v[1] -= 0.5; SPR.v[2] += 0.5; SPR.v[5] += 2; } }
  if (body.hook !== V.wasHook) {
    if (body.hook === HOOK.FLY) { SPR.v[2] += 1; SPR.v[3] += 5; } else if (body.hook === HOOK.ON) { SPR.v[2] -= 1.1; SPR.v[3] -= 3; }
    V.wasHook = body.hook;
  }
  // the gun trails a turn, and leans against the way you are going
  const heft = HEFT[key] || 1;
  LAG.to[0] = (dy * 0.0065 - vr * 0.0016) * heft; LAG.to[1] = -dp * 0.0055 * heft; LAG.to[2] = vf * 0.0016 * heft;
  LAG.to[3] = -dp * 0.02 * heft; LAG.to[4] = -dy * 0.02 * heft; LAG.to[5] = (dy * 0.014 - vr * 0.011) * heft;
  spring(LAG, dt, 1); spring(SPR, adt, V.stiff); spring(PUSH, adt, 1);
  // a blade carried at speed: low, back and pointed ahead, the faster the more (and it is a lunge too)
  const speed3 = Math.hypot(body.vx, body.vy, body.vz);
  V.rush = damp(V.rush, blade && (speed3 > 8 || body.lunge === LUNGE.DASH) ? clamp((speed3 - 8) / 8, body.lunge === LUNGE.DASH ? 0.7 : 0, 1) : 0, 8, dt);
  V.rushT += dt * (8 + speed3);
  // the off-hand launcher: the grapple in your hands draws its own rope, so this is only for a rope that outlives the swap by a tick
  V.hook = damp(V.hook, body.hook !== HOOK.IDLE && !grapple ? 1 : 0, 14, dt);

  // where the grip is, hip and aimed; aimed puts the sight on the axis at a little distance from the eye
  let hx, hy, hz;
  if (blade) { hx = lance ? 0.2 : 0.24; hy = lance ? -0.24 : -0.3; hz = lance ? -0.2 : -0.42; }
  else if (util) { hx = 0.2; hy = -0.2; hz = -0.36; }
  else if (pistol) { hx = 0.16; hy = -0.17; hz = -0.42; }
  else if (g.id === "cannon") { hx = 0.19; hy = -0.2; hz = -0.36; }
  else { hx = 0.15; hy = -0.17; hz = -0.33; }
  // everything that wanders is gathered as an offset, so that aiming can take all of it away at once
  let x = 0, y = 0, z = 0, rx = 0, ry = 0.04, rz = 0;
  x += LAG.x[0]; y += LAG.x[1]; z += LAG.x[2]; rx += LAG.x[3]; ry += LAG.x[4]; rz += LAG.x[5];
  // the walk: side to side once for two steps, up and down once a step — a figure of eight, dipping on the footfall
  const run = V.sprint, st = feel.step, s1 = Math.sin(feel.gait), c2 = Math.cos(feel.gait * 2);
  x += s1 * (0.008 + 0.014 * run) * st; y -= (0.5 + 0.5 * c2) * (0.008 + 0.012 * run) * st;
  rx -= c2 * (0.006 + 0.03 * run) * st; ry += s1 * (0.008 + 0.06 * run) * st; rz -= s1 * (0.014 + 0.05 * run) * st;
  // breathing, when there is nothing else to see
  const calm = 1 - st, br = Math.sin(V.breath);
  y += br * 0.0022 * calm; rx += Math.sin(V.breath - 0.6) * 0.006 * calm; rz += Math.sin(V.breath * 0.5) * 0.004 * calm;
  // rising the gun is left behind, falling it floats
  y += V.air * 0.05; rx += V.air * 0.12; z += Math.abs(V.air) * 0.02;
  // crouched: drawn in and leaned over a little
  x -= 0.012 * V.crouch; y += 0.006 * V.crouch; z += 0.022 * V.crouch; rz += 0.07 * V.crouch;
  // sprinting: a long gun low and across the body, a pistol up by the shoulder, anything else just out of the way
  if (run > 0.001) {
    if (g && !pistol) { x -= 0.03 * run; y -= 0.025 * run; z += 0.01 * run; rx -= 0.16 * run; ry += 0.68 * run; rz += 0.34 * run; }
    else if (pistol) { x -= 0.02 * run; y -= 0.01 * run; z += 0.06 * run; rx += 0.55 * run; ry += 0.2 * run; rz += 0.22 * run; }
    else { x += 0.03 * run; y -= 0.05 * run; rz += 0.3 * run; rx -= 0.12 * run; ry += 0.25 * run; }
  }
  // sliding, the gun drops and leans in
  V.slide = damp(V.slide, body.sliding ? 1 : 0, 10, dt);
  if (V.slide > 0.001) { x -= 0.04 * V.slide; y -= 0.03 * V.slide; z += 0.03 * V.slide; ry += 0.08 * V.slide; rz += 0.42 * V.slide; }
  x *= hip; y *= hip; rx *= hip; ry *= hip;
  // aimed, only what cannot take the sights off the target is left: along the line, and turning about it
  z *= 1 - ads * 0.7; rz *= 1 - ads * 0.85;
  if (g && it.sight) {
    const relief = pistol ? 0.46 : g.scope ? 0.11 : g.id === "cannon" ? 0.3 : 0.22;
    // brought up in a shallow arc, under the eye and rolled a little, not along a ruler
    const e = EASE.s(ads), arc = 4 * ads * hip;
    x += hx + (-it.sight.x - hx) * e + 0.006 * arc; y += hy + (-it.sight.y - hy) * e - 0.014 * arc; z += hz + (-relief - it.sight.z - hz) * e + 0.012 * arc;
    rz += 0.05 * arc; rx += 0.03 * arc;
  } else { x += hx; y += hy; z += hz; }
  // the springs: a shot's kick, a landing's drop
  x += SPR.x[0] * 0.3; y += SPR.x[1] * 0.5 * (1 - ads * 0.6); z += SPR.x[2] * (0.3 + 0.25 * hip) + PUSH.x[2] * 0.3;
  rx += SPR.x[3] * (0.075 + 0.19 * hip) + PUSH.x[3] * 0.12 * hip; ry += SPR.x[4] * 0.3 * (1 - ads * 0.5); rz += SPR.x[5] * 0.3;
  // the move being played, keyed
  restHands();
  const keyed = move, mk1 = move ? Math.min(1, (move.t += adt) / move.dur) : 0;
  if (move) {
    const m = sample(MOVES[move.name].keys, mk1, NOW), w = move.name.startsWith("draw") ? hip : 1;
    x += m[0] * w; y += m[1] * w; z += m[2] * w; rx += m[3] * w; ry += m[4] * w; rz += m[5] * w;
    // a draw settles a little after the gun can fire, and a gun can fire out of a jab with its own butt
    carry6(m, w, A.swapT > 0 || (!g && !move.name.startsWith("draw")));
  }
  // a reload, or the action worked between shots: the gun's part, and which track the hands are on
  let hands = null, hk01 = 0, carry = "";
  const kind = g ? reloadKind(g) : "";
  if (A.reloadT > 0 && g && V.away <= 0) {
    hands = HANDS[kind]; hk01 = clamp(1 - A.reloadT / g.reload, 0, 1); carry = RELOAD_PROP[kind];
    const m = sample(RELOADS[kind], hk01, RL);
    x += m[0]; y += m[1]; z += m[2]; rx += m[3]; ry += m[4]; rz += m[5];
    carry6(m, 1, true);
  } else if (g && V.away <= 0 && A.cool > 0 && A.cycle > 0 && (g.pump || g.bolt)) {
    hk01 = clamp(1 - A.cool / A.cycle, 0, 1);
    hands = g.pump ? HANDS.pumpCycle : HANDS.boltCycle;
    const m = sample(g.pump ? CYCLES.pump : CYCLES.bolt, hk01, RL);
    x += m[0] * hip; y += m[1] * hip; z += m[2]; rx += m[3] * hip; ry += m[4] * hip; rz += m[5];
    carry6(m, hip, A.cool > 0.08);
  } else if (keyed && keyed.name === "quick") { hands = HANDS.quick; hk01 = mk1; carry = "u:" + A.util; }
  else if (keyed && keyed.name === "drawUtil" && (key === "u:frag" || key === "u:flash")) { hands = HANDS.pin; hk01 = mk1; }
  // riding a wall: the gun leans off it and shivers with the scrape
  const side = body.wallSlide ? (body.wsnx * cy - body.wsnz * sy < 0 ? 1 : -1) : 0;
  V.ride = damp(V.ride, side, 10, dt);
  if (Math.abs(V.ride) > 0.01) {
    const jit = Math.sin(performance.now() / 17) * 0.0025 * Math.abs(V.ride);
    x -= 0.03 * V.ride; rz += 0.22 * V.ride; y += jit; x += jit;
  }
  // climbing: the gun put away down the side while the hands go hand over hand up the wall
  V.climb = damp(V.climb, body.climbing ? 1 : 0, 12, dt);
  const mk = mantleOf(body);
  V.mantle = damp(V.mantle, body.mantle ? 1 : 0, body.mantle ? 18 : 8, dt);
  const away = Math.max(V.climb, V.mantle);
  if (away > 0.01) { x += 0.04 * away; y -= 0.36 * away; z += 0.1 * away; rx -= 0.9 * away; ry += 0.3 * away; rz += 0.6 * away; }
  if (blade) {
    // blades: held up; a charge draws back; a lunge thrusts (a swing is the keyed move above)
    if (lance) { rx += -0.08; ry += -0.06; }
    else { rx += 0.62; ry += -0.18; rz += 0.42; }
    if (body.lunge === LUNGE.CHARGE) { z += 0.08 + 0.1 * body.lungeCharge; rx += 0.3 * body.lungeCharge; x += 0.03; x += Math.sin(performance.now() / 23) * 0.002 * body.lungeCharge; }
    if (body.lunge === LUNGE.DASH) { z -= 0.2; rx = lance ? 0 : 0.2; }
    if (V.rush > 0.01) {
      // the charge: the katana drawn back along the side, edge forward; the lance couched and levelled
      const s = V.swing > 0 ? Math.sin((1 - V.swing) * Math.PI) : 0;
      const j = Math.sin(V.rushT) * 0.012 * V.rush, r = V.rush * (1 - s);
      if (lance) { y -= 0.04 * r; z -= 0.08 * r; rx -= 0.1 * r; x -= 0.05 * r; }
      else { x += 0.04 * r; y -= 0.07 * r; z += 0.05 * r; rx -= 0.55 * r; ry -= 0.25 * r; rz -= 0.35 * r; }
      x += j; y += j * 0.6;
    }
  }
  // turn about the sight while aimed, about the grip otherwise
  if (it.sight) pivot.copy(it.sight).multiplyScalar(ads); else pivot.set(0, 0, 0);
  e3.set(rx, ry, rz);
  q.setFromEuler(e3);
  holder.quaternion.copy(q);
  holder.position.set(x, y, z).add(pivot).sub(tmp.copy(pivot).applyQuaternion(q));
  // the gun's own parts, and what it throws out: at once from a self-loader, as the action is worked from the others
  V.shot += adt;
  if (g) {
    const cyc = hands === HANDS.pumpCycle ? "pumpCycle" : hands === HANDS.boltCycle ? "boltCycle" : hands ? kind : "";
    workParts(it.parts, cyc ? WORKS[cyc] : null, hk01, V.shot, A.ammo[A.cur] === 0);
    if (!V.brassOut && (cyc === "pumpCycle" ? hk01 > 0.5 : cyc === "boltCycle" ? hk01 > 0.41 : !g.pump && !g.bolt)) { V.brassOut = true; eject(g.id); }
  }
  flyBrass(adt);
  // a grenade just thrown leaves an empty hand until the next comes up, its own pin still in it
  if (it.util) it.obj.visible = V.away > 0 || (A.utilN > 0 && !(keyed && keyed.name === "throw" && mk1 > 0.48));
  if (keyed && mk1 >= 1 && move === keyed) { const was = move.name; if (was !== "holster") move = null; if (was === "throw" && util) play("drawUtil"); }

  // the field of view: a little narrower aimed, and never letting a tall screen crop the gun
  vCam.aspect = aspect;
  vCam.fov = vmFov(aspect) / Math.max(1, zoom * 0.25 + 0.75);
  vCam.updateProjectionMatrix();

  // the grapple: the launcher comes up in the left hand while the rope is out
  launcher.visible = V.hook > 0.05;
  if (launcher.visible) {
    launcher.position.copy(HOOK_HAND).add(tmp.set(-0.08, -0.18, 0.12).multiplyScalar(1 - V.hook));
    launcher.rotation.set(0.05, 0.08, 0.2 * (1 - V.hook));
  }

  // the arms: hands on the grip and the handguard (or the magazine, mid-reload)
  const R = armsFor(a);
  if (R) {
    R.root.visible = true;
    if (hands && hands.right) follow(hands.right, hk01, T.rHand); else place("grip", T.rHand).add(EYE);
    if (hands && hands.left) follow(hands.left, hk01, T.lHand);
    else if (lance) onGun(T.lHand.set(-0.05, -0.06, -0.31)).add(EYE);
    else if (grapple) onGun(T.lHand.set(-0.04, -0.1, 0.05)).add(EYE);
    else place("support", T.lHand).add(EYE);
    // the left hand leaves whatever it held for the grapple
    if (V.hook > 0.05) T.lHand.lerp(tmp.copy(launcher.position).add(SUPPORT_WRIST).add(EYE), V.hook);
    if (away > 0.01) {
      // climbing, the hands go hand over hand; over a ledge, both are planted on it and push down as you rise
      const ph = performance.now() / 160;
      const cl = V.climb * (1 - V.mantle);
      const reach = mk > 0 ? -0.05 - 0.55 * Math.min(1, mk * 1.4) : 0;
      const lh = hA.set(-0.24, 0.05 + reach + Math.sin(ph) * 0.12 * cl, -0.46).add(EYE);
      const rh = hB.set(0.24, 0.05 + reach - Math.sin(ph) * 0.12 * cl, -0.46).add(EYE);
      T.lHand.lerp(lh, away); T.rHand.lerp(rh, away);
    }
    // a tall screen sees far more below the gun: there the elbows tuck in and drop, or a forearm would lie across it
    const tall = Math.max(0, Math.min(1, (1.25 - aspect) / 0.7));
    T.lElbow.set(-0.55 + 0.75 * tall, 1.0 - 0.7 * tall, 0.25 + 0.1 * tall); T.rElbow.set(0.55 - 0.3 * tall, 1.0 - 0.5 * tall, 0.25);
    poseRig(R.rig, T);
    const still = 1 - away;
    const lp = hands && hands.left ? HOLD_AT[headed(hands.left, hk01)] : it.support ? "support" : lance ? "shaft" : grapple || key === "katana" ? "cup" : null;
    turnHand(R.rig, "Right", R.right, hands && hands.right ? HOLD_AT[headed(hands.right, hk01)] : util ? "ball" : "grip", still, dt);
    turnHand(R.rig, "Left", R.left, V.hook > 0.5 ? null : lp === "support" && pistol ? "cup" : lp, still, dt);
    // a hand on its way somewhere opens; one that is carrying, pulling or holding is shut
    const busy = away > 0.3;
    closeHand(R.left, busy ? 0.25 : V.hook > 0.5 ? 0.9 : hands && hands.left && travelling(hands.left, hk01) ? 0.45 : 0.85, dt);
    closeHand(R.right, busy ? 0.25 : util ? 0.55 : hands && hands.right && travelling(hands.right, hk01) ? 0.4 : 1, dt);
    // the box guns bring their own glove and sleeve
    R.root.visible = !it.box;
    // what the left hand is carrying, in its fingers
    const P = hands && hands.prop && !it.box && hk01 >= hands.prop[0] && hk01 < hands.prop[1] ? magOf(it, carry) || propFor(carry) : null;
    if (shownProp && shownProp !== P) shownProp.visible = false;
    if ((shownProp = P)) {
      P.visible = true;
      P.position.copy(T.lHand).sub(EYE).sub(tmp.copy(FEED_WRIST).applyQuaternion(q));
      P.quaternion.copy(q);
    }
  }

  // the flash, and a little light on the gun
  V.flashT -= dt;
  if (V.flashT > 0 && g) {
    holder.updateMatrixWorld(true);
    flash.position.copy(it.muzzle).applyMatrix4(it.obj.matrixWorld);
    flash.material.rotation = Math.random() * 6.28;
    flash.material.opacity = 1;
    flash.scale.setScalar((g.id === "condor" || g.id === "cannon" ? 0.27 : g.scope || g.id === "mauler" ? 0.2 : pistol ? 0.1 : 0.13) * (0.85 + Math.random() * 0.4));
    fireLight.position.copy(flash.position);
    fireLight.intensity = 1.6;
  } else { flash.material.opacity = 0; fireLight.intensity = 0; }
  vmScoped = !!(g && g.scope && ads > 0.9);
  vmVisible = !vmScoped;
}

/** Where the grapple's rope leaves your hand, as a point in the world, for drawing the rope from it. */
const hk = new THREE.Vector3();
export function hookHandWorld(camera, out) {
  // the grappling gun in your hands: the rope leaves its muzzle
  if (S.me && grappleOut(S.me.arms)) return muzzleWorld(camera, out);
  if (!vmVisible || !launcher.visible) return null;
  hk.set(HOOK_HAND.x, HOOK_HAND.y, HOOK_HAND.z - 0.12).project(vCam);
  hk.z = tmp.set(0, 0, -0.6).applyMatrix4(camera.projectionMatrix).z;
  return out.copy(hk).unproject(camera);
}

/** Where your muzzle is on screen, as a point in the world half a metre out, for your own tracers. */
export function muzzleWorld(camera, out) {
  if (!current || !vmVisible) return null;
  holder.updateMatrixWorld(true);
  mz.copy(current.muzzle).applyMatrix4(current.obj.matrixWorld).project(vCam);
  const d = tmp.set(0, 0, -0.6).applyMatrix4(camera.projectionMatrix).z;
  mz.z = d;
  return out.copy(mz).unproject(camera);
}

/** Where the held gun's sight is on screen, in -1..1 (0, 0 is the centre), for tools/e2e.js. */
export function sightOnScreen() {
  if (!current || !current.sight || !holder.visible) return null;
  holder.updateMatrixWorld(true);
  const p = mz.copy(current.sight).applyMatrix4(current.obj.matrixWorld).project(vCam);
  return { x: p.x, y: p.y };
}
