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
 * keeps the rest.
 *
 * Some can be seen through (ART.md says which, and why there). How much is a
 * matter of fairness, so it is worked out in one piece of shader that every tier
 * runs, and never by the texture filter: near, the holes in a grating are crisp
 * holes; once they are finer than the screen can draw they become an even tone
 * that covers just as much. Nothing sparkles, and nobody sees more or less by
 * changing their settings.
 *
 * "room" is not a photograph at all but a dim room worked out per pixel behind a
 * flat face, for windows nobody can climb through. */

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
  // open: how much of it is metal, and how fine the pattern is in metres
  grating:   { tile: 0.6, flat: 0x6b6354, metal: 0.4, rough: 0.6, open: [0.52, 0.03], relief: true },
  mesh:      { tile: 0.48, flat: 0x7a766c, metal: 0.4, rough: 0.6, open: [0.42, 0.085], relief: true },
  glass:     { tile: 2.0, flat: 0x4a5041, rough: 0.22, glass: true, relief: true },
  room:      { tile: 1, flat: 0xffffff, room: true },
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
  if (K.room) return;
  fetchTexture(name, true, K.tile, (t) => { mat.map = t; mat.color.set(0xffffff); mat.needsUpdate = true; });
  if (low) return;
  fetchTexture(name + "_n", false, K.tile, (t) => { mat.normalMap = t; mat.needsUpdate = true; });
  if (K.relief) return;                        // two files, not three: it says its own roughness
  fetchTexture(name + "_arm", false, K.tile, (t) => {
    mat.aoMap = mat.roughnessMap = t; mat.roughness = 1;
    // where a scan was of paint, or of dirt over metal, how much metal shows is ours to say
    if (K.metal === undefined) { mat.metalnessMap = t; mat.metalness = 1; }
    mat.needsUpdate = true;
  });
}

/* ---------------------------------------------------------------
   Seeing through
   --------------------------------------------------------------- */
/* The sheet is flat, but what it stands for is not: bars have depth, so they close up as you look along them, and
   from underneath you see their shaded sides against the light. Both are what make it look like it would stop a round. */
const HOLES = (cover, fine) => `
{ vec2 fp = max(abs(dFdx(vMetre)), abs(dFdy(vMetre)));
  float away = smoothstep(0.16, 0.42, max(fp.x, fp.y) / ${fine.toFixed(4)}), a = ${cover.toFixed(3)};
  vec3 flatN = normalize(cross(dFdx(vPlace), dFdy(vPlace)));
  float along = 1.0 - abs(dot(flatN, normalize(cameraPosition - vPlace))), closed = smoothstep(0.35, 0.95, along) * 0.8;
  #ifdef USE_MAP
  float ta = diffuseColor.a; a = clamp((ta - 0.4) / max(fwidth(ta), 0.02) + 0.5, 0.0, 1.0);
  #endif
  diffuseColor.a = mix(mix(a, ${cover.toFixed(3)}, away), 1.0, closed);
  if (cameraPosition.y < vPlace.y && abs(flatN.y) > 0.5) diffuseColor.rgb *= 0.38;
  if (diffuseColor.a < 0.03) discard; }
`;
const PANE = `
#ifndef USE_MAP
diffuseColor.a = 0.4;
#endif
`;
/* Along the glass it is a mirror for the haze outside, and hard to see into; straight on it is only dirty. */
const SHEEN = `
{ float rim = pow(1.0 - clamp(abs(dot(normalize(vViewPosition), normal)), 0.0, 1.0), 4.0);
  outgoingLight = mix(outgoingLight, vec3(0.62, 0.57, 0.5), rim * 0.75); diffuseColor.a = mix(diffuseColor.a, 0.92, rim * 0.8); }
`;
/* The room: the ray from the eye goes on through the face into a box 4 m wide, 3.2 high and 4.5 deep, and is coloured
   by where in the box it lands: plaster gone at the bottom, a doorway, silt on the floor, daylight only near the window. */
const ROOM = `
{ vec3 px = dFdx(vPlace), py = dFdy(vPlace); vec2 ux = dFdx(vMetre), uy = dFdy(vMetre);
  float dt = ux.x * uy.y - ux.y * uy.x; dt = abs(dt) < 1e-9 ? 1e-9 : dt;
  vec3 tu = normalize((px * uy.y - py * ux.y) / dt), tv = normalize((py * ux.x - px * uy.x) / dt), ray = normalize(vPlace - cameraPosition), into = normalize(cross(tu, tv));
  if (dot(ray, into) < 0.0) into = -into;
  vec3 size = vec3(4.0, 3.2, 4.5), d = vec3(dot(ray, tu), dot(ray, tv), max(dot(ray, into), 1e-3));
  vec2 cell = floor(vMetre / size.xy); vec3 p = vec3(fract(vMetre / size.xy) * size.xy, 0.0);
  float h = fract(sin(dot(cell, vec2(41.3, 289.1))) * 9871.3), h2 = fract(h * 57.3);
  vec3 t3 = (step(0.0, d) * size - p) / (d + step(abs(d), vec3(1e-4)) * 2e-4); float t = min(min(t3.x, t3.y), t3.z);
  p += d * t; float back = step(t3.z, min(t3.x, t3.y)), side = (1.0 - back) * step(t3.x, t3.y), flatly = 1.0 - back - side;
  vec2 w = back > 0.5 ? p.xy : side > 0.5 ? p.zy : p.xz;
  float n = fract(sin(dot(floor(w * 7.0), vec2(12.99, 78.23)) + h * 40.0) * 4375.5), n2 = sin(w.x * 3.1 + h * 9.0) * sin(w.y * 2.3 + h * 5.0) + sin(w.x * 7.3) * sin(w.y * 6.1 + h) * 0.5;
  vec3 c = mix(vec3(0.5, 0.46, 0.38), vec3(0.4, 0.44, 0.41), step(0.6, h2)) * (0.9 + 0.1 * n);
  c = mix(c, vec3(0.36, 0.23, 0.17) * (0.8 + 0.3 * step(0.12, fract(w.y / 0.09))), (1.0 - flatly) * smoothstep(0.1, 0.3, n2 - w.y * 0.35 + 0.4));
  c = mix(c, vec3(0.3, 0.26, 0.19) * (0.85 + 0.15 * n), flatly * step(d.y, 0.0));
  float door = back * step(abs(p.x - mix(0.9, 3.1, h)), 0.5) * step(p.y, 2.1); c *= 1.0 - door * 0.93;
  float day = exp(-p.z * 0.55) * (0.75 + 0.25 * (1.0 - p.y / 3.2)) + 0.09;
  day += back * smoothstep(0.55, 0.0, abs(p.x - 2.0 - (h2 - 0.5) * 1.6)) * smoothstep(0.7, 0.0, abs(p.y - 1.1)) * 0.3 * step(0.4, h2);
  vec2 g = fract(vMetre / vec2(0.7, 0.9)); vec2 gi = floor(vMetre / vec2(0.7, 0.9)); float gh = fract(sin(dot(gi, vec2(19.7, 7.31))) * 971.7);
  // what is left in the frame: a triangle or two of glass in the corners, by two straight breaks
  float g2 = fract(gh * 91.7), cutA = g.x * (0.6 + gh) + g.y * (1.5 - gh), cutB = (1.0 - g.x) * (0.5 + g2) + (1.0 - g.y) * (1.4 - g2);
  float shard = step(0.3, g2) * max(step(cutA, 0.25 + 0.6 * gh), step(cutB, 0.2 + 0.55 * g2));
  outgoingLight = c * day * 0.6 * diffuseColor.rgb;
  outgoingLight = mix(outgoingLight, vec3(0.23, 0.225, 0.19), shard * (0.3 + 0.2 * gh)); }
`;
/* Hung on after whatever the caller hangs on, and run after it, so render.js's additions work here as anywhere. */
function open(mat, K) {
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey(), kind = K.room ? "room" : K.glass ? "glass" : "open" + K.open;
  mat.onBeforeCompile = (sh, r) => {
    if (before) before.call(mat, sh, r);
    sh.vertexShader = "varying vec2 vMetre; varying vec3 vPlace;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vMetre = uv; vPlace = (modelMatrix * vec4(position, 1.0)).xyz;");
    let f = "varying vec2 vMetre; varying vec3 vPlace;\n" + sh.fragmentShader;
    if (K.open) f = f.replace("#include <map_fragment>", "#include <map_fragment>\n" + HOLES(K.open[0], K.open[1]));
    if (K.glass) f = f.replace("#include <map_fragment>", "#include <map_fragment>\n" + PANE).replace("#include <opaque_fragment>", SHEEN + "#include <opaque_fragment>");
    if (K.room) f = f.replace("#include <opaque_fragment>", ROOM + "#include <opaque_fragment>");
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => key + ":" + kind;
}
/**
 * Give a grating or a cage a shadow: bars half a metre apart, whatever its own pattern. The real one is finer than a
 * texel of the sun's map and would only crawl; this has the same share of light in it, and lies still.
 */
export function openShadow(mesh) {
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  d.onBeforeCompile = (sh) => {
    sh.vertexShader = "varying vec2 vMetre;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vMetre = uv;");
    sh.fragmentShader = "varying vec2 vMetre;\n" + sh.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\n if (fract(vMetre.x / 0.5) > 0.36) discard;");
  };
  mesh.customDepthMaterial = d; mesh.castShadow = true;
}

/**
 * The material of that name, the same one every time. `low` is the weak tier's, lit the cheap way. `extend(mat)`,
 * if given, is called once, when the material is made: render.js hangs its own shader additions there.
 */
export function arenaMaterial(name, low, extend) {
  const K = KIT[name] || KIT.concrete, key = (KIT[name] ? name : "concrete") + (low ? ":low" : "");
  let mat = made.get(key);
  if (mat) return mat;
  const b = K.bump || 1, side = K.open || K.glass ? THREE.DoubleSide : THREE.FrontSide;
  mat = low ? new THREE.MeshLambertMaterial({ color: K.flat, vertexColors: true, side })
    : new THREE.MeshStandardMaterial({ color: K.flat, vertexColors: true, side, roughness: K.rough || 0.85, metalness: K.metal || 0, normalScale: new THREE.Vector2(b, b), envMapIntensity: 0.5 });
  mat.name = "arena:" + key;
  made.set(key, mat);
  // both kinds are blended; steel still writes its depth, so what is behind a bar stays behind it. Glass does not
  if (K.open || K.glass) { mat.transparent = true; mat.depthWrite = !K.glass; mat.forceSinglePass = true; }
  if (extend) extend(mat);
  if (K.open || K.glass || K.room) open(mat, K);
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
