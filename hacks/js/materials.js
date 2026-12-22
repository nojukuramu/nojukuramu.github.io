/* materials.js — what the arena is built of: photographed surfaces, by name.
 *
 * Every one is a CC0 scan (assets/textures/CREDITS.md) in three small files: its
 * colour, its relief, and one that packs shade, roughness and metal. They are
 * scaled to life: UVs are metres, and each surface knows how many metres its
 * photograph covers, so a brick is a brick on a wall of any size. Vertex colour
 * is a coat of paint over it; the paintable ones were bleached to grey first, and
 * white means as photographed.
 *
 * Nothing waits for them. A material exists at once in the average colour of its
 * photograph and turns into the photograph when it arrives; one that never
 * arrives (offline, before the first install finished) stays plain. The low
 * tier's materials ask for the colour alone, so a weak phone never downloads or
 * keeps the rest. */

import * as THREE from "three";

/* tile: metres the photograph covers. flat: its average colour. */
const KIT = {
  concrete:  { tile: 2.2, flat: 0x9c9789 },
  panels:    { tile: 2.4, flat: 0x9e9a95 },
  brick:     { tile: 1.5, flat: 0x827060 },
  container: { tile: 2.0, flat: 0x999998, bump: 1.3 },
  steel:     { tile: 2.0, flat: 0x8e918c },
  galv:      { tile: 2.6, flat: 0x979288, metal: 0.45 },
  rust:      { tile: 2.2, flat: 0x6c4d39 },
  grating:   { tile: 0.6, flat: 0x6b6354, metal: 0.4, rough: 0.6, open: true },
  tread:     { tile: 0.8, flat: 0x6f695d },
  planks:    { tile: 1.8, flat: 0x7a6d62 },
  roof:      { tile: 1.8, flat: 0x969594, metal: 0.25 },
  tiles:     { tile: 1.27, flat: 0xc2bcaf },
  ramp:      { tile: 3.0, flat: 0x8f908d },
  plaster:   { tile: 2.6, flat: 0xb3a691 },
  peeled:    { tile: 2.6, flat: 0x9e9285 },
  boards:    { tile: 1.5, flat: 0x67645e },
  slabedge:  { tile: 1.2, flat: 0x8c867e, bump: 1.4 }
};
export const MATERIALS = Object.keys(KIT);

const made = new Map(), tex = new Map();
let gl = null, asked = 0, settled = 0, loader = null;
const waiting = [];

/** 0..1 over everything asked for so far; a file that failed counts as settled. */
export const materialsProgress = () => (asked ? settled / asked : 1);
function finished() {
  if (settled < asked) return;
  for (const f of waiting.splice(0)) { try { f(); } catch (e) { /* the listener's own trouble */ } }
}
function fetchTexture(file, srgb, tile, ready) {
  let T = tex.get(file);
  if (T) { if (T.t) ready(T.t); else if (!T.lost) T.then.push(ready); return; }
  T = { t: null, lost: false, then: [ready] };
  tex.set(file, T);
  asked++;
  loader = loader || new THREE.TextureLoader();
  loader.load("assets/textures/" + file + ".webp", (t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1 / tile, 1 / tile);
    t.anisotropy = gl ? Math.min(8, gl.capabilities.getMaxAnisotropy()) : 4;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    T.t = t; settled++;
    for (const f of T.then.splice(0)) f(t);
    finished();
  }, undefined, () => { T.lost = true; settled++; finished(); });
}
function dress(name, mat, low) {
  const K = KIT[name];
  fetchTexture(name, true, K.tile, (t) => { mat.map = t; mat.color.set(0xffffff); if (K.open) mat.alphaTest = 0.34; mat.needsUpdate = true; });
  if (low) return;
  fetchTexture(name + "_n", false, K.tile, (t) => { mat.normalMap = t; mat.needsUpdate = true; });
  if (K.open) return;
  fetchTexture(name + "_arm", false, K.tile, (t) => {
    mat.aoMap = mat.roughnessMap = t; mat.roughness = 1;
    // where a scan was of paint, or of dirt over metal, how much metal shows is ours to say
    if (K.metal === undefined) { mat.metalnessMap = t; mat.metalness = 1; }
    mat.needsUpdate = true;
  });
}

/**
 * The material of that name, the same one every time. `low` is the weak tier's, lit the cheap way. `extend(mat)`,
 * if given, is called once, when the material is made: render.js hangs its own shader additions there.
 */
export function arenaMaterial(name, low, extend) {
  const K = KIT[name] || KIT.concrete, key = (KIT[name] ? name : "concrete") + (low ? ":low" : "");
  let mat = made.get(key);
  if (mat) return mat;
  const b = K.bump || 1, side = K.open ? THREE.DoubleSide : THREE.FrontSide;
  mat = low ? new THREE.MeshLambertMaterial({ color: K.flat, vertexColors: true, side })
    : new THREE.MeshStandardMaterial({ color: K.flat, vertexColors: true, side, roughness: K.rough || 0.85, metalness: K.metal || 0, normalScale: new THREE.Vector2(b, b), envMapIntensity: 0.5 });
  mat.name = "arena:" + key;
  made.set(key, mat);
  if (extend) extend(mat);
  dress(key.replace(":low", ""), mat, low);
  return mat;
}

/** Tell the kit about the renderer (for how finely it may filter), and hear when all that was asked for has settled. */
export function loadMaterials(renderer, onDone) {
  gl = renderer || gl;
  if (gl) for (const T of tex.values()) if (T.t) { T.t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy()); T.t.needsUpdate = true; }
  if (onDone) waiting.push(onDone);
  // on a later turn, so materials asked for in the same breath are counted
  setTimeout(finished, 0);
}
