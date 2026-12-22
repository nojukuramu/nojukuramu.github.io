/* models.js — the guns, the blades and the body, loaded once from assets/models.
 *
 * Everything there is CC0 (assets/models/CREDITS.md), converted for this game
 * so that nothing has to be fitted at runtime: metres, the barrel along -Z,
 * the grip at the origin, and empty nodes where the muzzle, the sight and
 * the other hand go. The sight line is level by construction, which is what
 * lets viewmodel.js put it exactly on the camera's axis — where the shot goes —
 * on any screen.
 *
 * Loading is in the background and nothing waits for it: until a model has
 * arrived (or if it never does, offline before the first install finished)
 * the renderer keeps drawing the box-built versions it always had.
 *
 * The body is one skinned mesh, dressed as it arrives (gear.js) in a helmet,
 * plates, pads and boots that are part of the same mesh. Its atlas is two
 * columns of eight flat bands, the body's and the gear's; paint() makes each
 * player's own, so the armour is a team or a player colour and skin, trousers
 * and webbing vary from one player to the next. */

import * as THREE from "three";
import { GLTFLoader } from "../vendor/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "../vendor/jsm/utils/SkeletonUtils.js";
import { mulberry32 } from "./util.js";
import { dress, GEAR_ZONES } from "./gear.js";
import { gritty } from "./grit.js";

const GUN_FILES = ["kestrel", "hornet", "wasp", "brick", "mauler", "talon", "katana", "lancer"];
/* Guns with no file of their own: another model, bigger and in a darker finish. The Condor is the Talon's
   rifle grown to a .50 — its anchors scale with it, so its scope still sits on the axis when aimed. */
const DERIVED = { condor: { from: "talon", scale: 1.16, tint: 0x5a5e52 } };
const M = { guns: {}, human: null };
let started = false, loaded = 0, settled = 0;
const listeners = [];

export const modelsReady = () => loaded === GUN_FILES.length + 1;
/* Arrived or given up on: what the loading screen waits for (loader.js), so a model that never comes
   (offline before the first install finished) holds nothing up — the boxes stand in, as above. */
export const modelsProgress = () => settled / (GUN_FILES.length + 1);
export function onModels(fn) { listeners.push(fn); }

const HSL = {};
/** One template per file: the scene, and the anchors as plain vectors. */
function template(id, scene) {
  const anchor = (n) => { const o = scene.getObjectByName(n); return o ? o.position.clone() : null; };
  scene.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    for (const m of [].concat(o.material)) {
      // the pack's gunmetal is navy; this place has no blue steel in it (ART.md)
      if (m.color) { m.color.getHSL(HSL); if (HSL.h > 0.48 && HSL.h < 0.75) m.color.setHSL(0.09, HSL.s * 0.14, HSL.l * 0.92); }
      m.envMapIntensity = 0.7; if (m.name === "Blade") m.envMapIntensity = 1.3; }
  });
  return { id, scene, muzzle: anchor("muzzle") || new THREE.Vector3(0, 0, -0.5), sight: anchor("sight"), support: anchor("support") };
}

export function loadModels() {
  if (started) return;
  started = true;
  const loader = new GLTFLoader();
  const done = () => { loaded++; settled++; if (modelsReady()) listeners.forEach((f) => f()); };
  const failed = () => { settled++; };
  for (const id of GUN_FILES) {
    loader.load("assets/models/" + id + ".glb", (g) => { M.guns[id] = template(id, g.scene); derive(id); done(); }, undefined, failed /* keep the boxes */);
  }
  loader.load("assets/models/human.glb", (g) => {
    const body = g.scene.getObjectByName("Body");
    if (body) { dress(g.scene); M.human = g.scene; done(); } else failed();
  }, undefined, failed /* keep the mannequins */);
}

function derive(from) {
  for (const id in DERIVED) {
    const d = DERIVED[id], t = M.guns[from];
    if (d.from !== from || !t) continue;
    const inner = t.scene.clone(true);
    const tint = new THREE.Color(d.tint);
    const tinted = (m) => { const c = m.clone(); if (c.color) c.color.multiply(tint).multiplyScalar(1.6); return c; };
    inner.traverse((o) => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(tinted) : tinted(o.material); });
    const scene = new THREE.Group();
    inner.scale.setScalar(d.scale);
    scene.add(inner);
    const k = (v) => (v ? v.clone().multiplyScalar(d.scale) : null);
    M.guns[id] = { id, scene, muzzle: k(t.muzzle), sight: k(t.sight), support: k(t.support) };
  }
}

/* Things with no file at all, built here: the cannon and the grappling gun. Same conventions as the
   files — metres, the barrel along -Z, the grip at the origin, a level sight line — so the viewmodel
   aims them and a body holds them exactly as it does the others. */
const PROC = {
  cannon() {
    const g = new THREE.Group();
    const iron = new THREE.MeshStandardMaterial({ color: 0x2b2f35, roughness: 0.42, metalness: 0.75 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xb58a3c, roughness: 0.35, metalness: 0.85 });
    const grip = new THREE.MeshStandardMaterial({ color: 0x3a2a1e, roughness: 0.8 });
    const cyl = (r0, r1, l, mat, z, y) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, l, 18), mat); m.rotation.x = Math.PI / 2; m.position.set(0, y || 0.03, z); g.add(m); return m; };
    cyl(0.036, 0.046, 0.56, iron, -0.24);
    cyl(0.05, 0.05, 0.035, brass, -0.505);
    cyl(0.049, 0.049, 0.025, brass, -0.08);
    const breech = new THREE.Mesh(new THREE.SphereGeometry(0.052, 16, 12), iron); breech.position.set(0, 0.03, 0.04); g.add(breech);
    const box = (sx, sy, sz, mat, x, y, z, rx) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat); m.position.set(x, y, z); if (rx) m.rotation.x = rx; g.add(m); return m; };
    box(0.034, 0.1, 0.045, grip, 0, -0.06, 0.02, 0.25);
    box(0.03, 0.08, 0.04, grip, 0, -0.05, -0.27, -0.1);
    box(0.012, 0.02, 0.012, brass, 0, 0.087, 0.0);
    box(0.008, 0.018, 0.008, brass, 0, 0.087, -0.46);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    return { id: "cannon", scene: g, muzzle: new THREE.Vector3(0, 0.03, -0.53), sight: new THREE.Vector3(0, 0.096, 0.0), support: new THREE.Vector3(0, -0.02, -0.27) };
  },
  grapple() {
    const g = new THREE.Group();
    const body = new THREE.MeshStandardMaterial({ color: 0x252a31, roughness: 0.5, metalness: 0.5 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x9aa4b2, roughness: 0.3, metalness: 0.85 });
    const glow = new THREE.MeshStandardMaterial({ color: 0x39c6e8, emissive: 0x1a7f99, emissiveIntensity: 0.8 });
    const box = (sx, sy, sz, mat, x, y, z, rx) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat); m.position.set(x, y, z); if (rx) m.rotation.x = rx; g.add(m); return m; };
    box(0.05, 0.06, 0.2, body, 0, 0, -0.07);
    box(0.052, 0.012, 0.14, glow, 0, 0.032, -0.07);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.09, 12), steel); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0, -0.21); g.add(barrel);
    for (let i = 0; i < 3; i++) { const t = box(0.008, 0.008, 0.05, steel, 0, 0, -0.27); t.rotation.z = i * Math.PI * 2 / 3; t.position.set(Math.cos(i * 2.1) * 0.02, Math.sin(i * 2.1) * 0.02, -0.265); }
    box(0.032, 0.095, 0.045, body, 0, -0.07, 0.01, 0.25);
    box(0.01, 0.014, 0.01, steel, 0, 0.045, 0.0);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    return { id: "grapple", scene: g, muzzle: new THREE.Vector3(0, 0, -0.28), sight: new THREE.Vector3(0, 0.052, 0.0), support: null };
  }
};

export const gunTemplate = (id) => M.guns[id] || null;
/** A copy of a gun or blade: shared geometry and materials, its own transform. */
export function gunCopy(id) {
  if (!M.guns[id] && PROC[id]) M.guns[id] = PROC[id]();
  const t = M.guns[id];
  if (!t) return null;
  const g = t.scene.clone(true);
  return { obj: g, t };
}

/* ---------------------------------------------------------------
   The body
   --------------------------------------------------------------- */
export const hasHuman = () => !!M.human;
/** A posable copy of the body: its root, the skinned mesh, and its bones by name. */
export function humanCopy() {
  if (!M.human) return null;
  const root = cloneSkinned(M.human);
  let mesh = null;
  const bones = {};
  root.traverse((o) => { if (o.isSkinnedMesh) mesh = o; if (o.isBone) bones[o.name] = o; });
  mesh.frustumCulled = false;     // the bind pose's bounds say nothing about a slide or a lunge
  return { root, mesh, bones };
}

/* The atlas. Left column: eight horizontal bands, top to bottom, that the converted body's UVs point into.
   Right column: gear.js's zones, bottom to top, the way its UVs count them. */
const BANDS = ["skin", "eyes", "hair", "top", "trousers", "boots", "gloves", "spare"];   // spare: the sleeves
const SKINS = ["#f1c7a0", "#e0ac83", "#c68a62", "#a86f4c", "#7f5238", "#5c3b28"];
const WEBBING = ["#34373a", "#46463a", "#4e4638", "#3a3f36"];
const TROUSERS = ["#4b4d42", "#575042", "#474b4f", "#3b4038"];

/** A player's own texture: their colour on the armour, the suit under it a dark shade of the same, and a skin,
    trousers and webbing picked from their id. */
export function paint(color, seed) {
  const rnd = mulberry32((seed | 0) * 2654435761);
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  // field paint, not toy plastic: the same hue with most of the colour and the light taken out. Who somebody
  // is still reads at a distance, off the helmet, the plates and the glowing lens
  const c0 = new THREE.Color(color), hsl = c0.getHSL({}, THREE.SRGBColorSpace);
  // (a violet looks stronger than a green at the same numbers, so it gives up a little more)
  const drab = (s, l) => "#" + new THREE.Color().setHSL(hsl.h, Math.min(hsl.s, 0.9) * s * (hsl.h > 0.62 && hsl.h < 0.95 ? 0.75 : 1), l, THREE.SRGBColorSpace).getHexString();
  const cloth = "#" + new THREE.Color(pick(TROUSERS)).lerp(new THREE.Color(drab(0.5, 0.3)), 0.3).getHexString();
  const mix = (to, k) => "#" + new THREE.Color(color).lerp(new THREE.Color(to), k).getHexString();
  const fill = { skin: pick(SKINS), eyes: "#15171a", hair: "#1d1a17", top: cloth, trousers: pick(TROUSERS), boots: "#15171b", gloves: "#20242b", spare: cloth };
  const gear = { armour: drab(0.42, 0.27), armourDark: drab(0.2, 0.19), rubber: "#202226", webbing: pick(WEBBING), metal: "#5b6067", sole: "#0d0f12", light: mix(0xffffff, 0.45), trim: "#2b2d2c" };
  const c = document.createElement("canvas");
  c.width = 8; c.height = 32;
  const g = c.getContext("2d");
  BANDS.forEach((b, i) => { g.fillStyle = fill[b]; g.fillRect(0, i * 4, 4, 4); });
  GEAR_ZONES.forEach((z, i) => { g.fillStyle = gear[z]; g.fillRect(4, 28 - i * 4, 4, 4); });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  return t;
}

/* How each band takes the light — cloth dull, painted plates with a sheen, metal metal. The same for
   everybody, so one small texture is shared by every body: green is roughness, blue is metalness. */
const FINISH = { armour: [0.68, 0], armourDark: [0.72, 0], rubber: [0.78, 0], webbing: [0.92, 0], metal: [0.45, 0.7], sole: [0.9, 0], light: [0.4, 0], trim: [0.95, 0] };       // trim: the balaclava's knit
let finishTex = null;
function finish() {
  if (finishTex) return finishTex;
  const d = new Uint8Array(2 * 8 * 4);
  for (let i = 0; i < 8; i++) {
    const skin = i === 7, [r, m] = FINISH[GEAR_ZONES[i]];
    d.set([255, (skin ? 0.6 : 0.88) * 255, 0, 255], i * 8);
    d.set([255, r * 255, m * 255, 255], i * 8 + 4);
  }
  finishTex = new THREE.DataTexture(d, 2, 8);
  finishTex.needsUpdate = true;
  return finishTex;
}
/** The material a body is drawn with, in a player's own paint; `cheap` is the low tier's. */
export function bodyMaterial(color, seed, cheap) {
  const map = paint(color, seed);
  if (cheap) return gritty(new THREE.MeshLambertMaterial({ map }), seed);
  return gritty(new THREE.MeshStandardMaterial({ map, roughnessMap: finish(), metalnessMap: finish(), roughness: 1, metalness: 1, envMapIntensity: 0.5 }), seed);
}
