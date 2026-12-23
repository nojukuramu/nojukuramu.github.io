/* models.js — the weapons and the body.
 *
 * The weapons are made in code (gunsmith.js): metres, the barrel along -Z, the
 * grip at the origin, anchors where the muzzle, the sight and the other hand go,
 * and a level sight line, which is what lets viewmodel.js put it exactly on the
 * camera's axis — where the shot goes — on any screen. They are made one at a
 * time behind the loading screen; one asked for sooner is made on the spot.
 *
 * The body is CC0 (assets/models/CREDITS.md) and loaded in the background.
 * Nothing waits for it: until it has arrived (or if it never does, offline
 * before the first install finished) players are drawn as mannequins.
 *
 * It is one skinned mesh, dressed as it arrives (gear.js) in a helmet,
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
import { WEAPONS, makeGun } from "./gunsmith.js";
import { begin } from "./progress.js";

const M = { guns: {}, human: null };
let started = false, loaded = 0, settled = 0;
const listeners = [];

export const modelsReady = () => loaded === WEAPONS.length + 1;
/* Arrived or given up on: what the loading screen waits for (loader.js), so a model that never comes
   (offline before the first install finished) holds nothing up — the boxes stand in, as above. */
export const modelsProgress = () => settled / (WEAPONS.length + 1);
export function onModels(fn) { listeners.push(fn); }

const gun = (id) => M.guns[id] || (WEAPONS.includes(id) ? (M.guns[id] = makeGun(id)) : null);

export function loadModels() {
  if (started) return;
  started = true;
  const done = () => { loaded++; settled++; if (modelsReady()) listeners.forEach((f) => f()); };
  const failed = () => { settled++; };
  // one a turn, so the loading bar moves and the page never hangs
  const guns = WEAPONS.map((id) => begin("building weapons", id));
  const next = (i) => { if (i >= WEAPONS.length) return; gun(WEAPONS[i]); guns[i].done(); done(); setTimeout(next, 0, i + 1); };
  setTimeout(next, 0, 0);
  const body = begin("loading models", "human.glb");
  new GLTFLoader().load("assets/models/human.glb", (g) => {
    if (g.scene.getObjectByName("Body")) { dress(g.scene); M.human = g.scene; body.done(); done(); } else { body.fail(); failed(); }
  }, undefined, () => { body.fail(); failed(); } /* keep the mannequins */);
}

export const gunTemplate = (id) => gun(id);
/** A copy of a weapon: shared geometry and materials, its own transforms. `world`: the light one, for a body to hold. */
export function gunCopy(id, o) {
  const t = gun(id);
  return t ? { obj: (o && o.world ? t.world : t.scene).clone(true), t } : null;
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
  const cloth = "#" + new THREE.Color(pick(TROUSERS)).lerp(new THREE.Color(drab(0.4, 0.3)), 0.17).getHexString();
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
