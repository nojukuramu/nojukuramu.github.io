/* surfaces.js — the scans everything is dressed in, and the shader that lays them on.
 *
 * Twenty surfaces in one array texture and their relief in another (assets/textures, baked by
 * tools/bake-textures.py from CC0 scans). Nothing in the game has texture coordinates except leaves: a surface is
 * laid on from the three axes by where the point is, so a wall built in code, a boulder and a sleeve all take
 * stone, moss or linen without being unwrapped. A scan is kept as a ratio about its own average, so the vertex
 * colour still says what colour a thing is, and one tile scan roofs six realms. */
import * as THREE from "three";
export const LAYERS = ["grass", "soil", "rock", "cliff", "sand", "road", "snow", "cobble", "plaster", "planks", "rubble", "ashlar", "tiles", "slate", "bark", "pinebark", "linen", "thatch", "leafy", "smooth"];
/** Repeats per metre. */
const SCALE = [0.34, 0.4, 0.2, 0.13, 0.4, 0.36, 0.25, 0.42, 0.35, 0.55, 0.42, 0.42, 0.62, 0.5, 0.55, 0.6, 2.2, 0.8, 0.36, 0.7];
/** A surface's number for Geo.on(): 0 is bare paint. */
export const L = Object.fromEntries(LAYERS.map((n, i) => [n, i + 1])); L.none = 0; L.leaf = -1;
const val = (v) => ({ value: v }), blank = () => { const t = new THREE.DataArrayTexture(new Uint8Array(4 * LAYERS.length).fill(128), 1, 1, LAYERS.length); t.needsUpdate = true; return t; };
export const TEXU = { surf: val(null), surfN: val(null), leafTex: val(null), surfK: val(new Float32Array(SCALE)), relief: val(1) };
async function sheet(url, size) {
  const img = await createImageBitmap(await (await fetch(url)).blob()), n = LAYERS.length, c = document.createElement("canvas"); c.width = size; c.height = size; const x = c.getContext("2d", { willReadFrequently: true }), out = new Uint8Array(size * size * 4 * n), s = img.width;
  for (let i = 0; i < n; i++) { x.drawImage(img, 0, i * s, s, s, 0, 0, size, size); out.set(x.getImageData(0, 0, size, size).data, size * size * 4 * i); }
  img.close(); const t = new THREE.DataArrayTexture(out, size, size, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
/** Load them; until they come, and if they never do, everything is plain paint. */
export async function load(size, relief) {
  TEXU.surf.value = TEXU.surf.value || blank(); TEXU.surfN.value = TEXU.surfN.value || blank(); if (!TEXU.leafTex.value) { const t = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); t.needsUpdate = true; TEXU.leafTex.value = t; }
  const at = (n) => new URL("../assets/textures/" + n, import.meta.url), jobs = [sheet(at("surfaces.webp"), size).then((t) => { TEXU.surf.value.dispose(); TEXU.surf.value = t; })];
  jobs.push(new THREE.TextureLoader().loadAsync(at("leaves.webp").href).then((t) => { t.flipY = false; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; TEXU.leafTex.value = t; }));
  if (relief) jobs.push(sheet(at("surfaces_n.webp"), size).then((t) => { TEXU.surfN.value.dispose(); TEXU.surfN.value = t; }));
  await Promise.allSettled(jobs);
}
export const SURF_GLSL = `
precision highp sampler2DArray; uniform sampler2DArray surf, surfN; uniform sampler2D leafTex; uniform float surfK[${LAYERS.length}], relief; vec3 bump = vec3(0.0);
vec3 ratio(vec3 t) { t *= 2.0; return t * t * (0.62 + 0.38 * t); }
/* one layer, laid on from the axis or two that face it; adds its relief to bump, in world space */
vec3 lay(float l, vec3 p, vec3 dx, vec3 dy, vec3 n, float k) {
  float s = surfK[int(l)]; p *= s; dx *= s; dy *= s; vec3 w = pow(abs(n), vec3(5.0)); w /= w.x + w.y + w.z; vec3 c = vec3(0.0);
  if (w.x > 0.06) { vec2 u = vec2(p.z, -p.y); c += textureGrad(surf, vec3(u, l), vec2(dx.z, -dx.y), vec2(dy.z, -dy.y)).rgb * w.x; if (relief > 0.5) { vec2 b = textureGrad(surfN, vec3(u, l), vec2(dx.z, -dx.y), vec2(dy.z, -dy.y)).xy * 2.0 - 1.0; bump += vec3(0.0, b.y, b.x) * w.x * k; } }
  if (w.y > 0.06) { vec2 u = p.xz; c += textureGrad(surf, vec3(u, l), dx.xz, dy.xz).rgb * w.y; if (relief > 0.5) { vec2 b = textureGrad(surfN, vec3(u, l), dx.xz, dy.xz).xy * 2.0 - 1.0; bump += vec3(b.x, 0.0, -b.y) * w.y * k; } }
  if (w.z > 0.06) { vec2 u = vec2(p.x, -p.y); c += textureGrad(surf, vec3(u, l), vec2(dx.x, -dx.y), vec2(dy.x, -dy.y)).rgb * w.z; if (relief > 0.5) { vec2 b = textureGrad(surfN, vec3(u, l), vec2(dx.x, -dx.y), vec2(dy.x, -dy.y)).xy * 2.0 - 1.0; bump += vec3(b.x, b.y, 0.0) * w.z * k; } }
  return ratio(c / (step(0.06, w.x) * w.x + step(0.06, w.y) * w.y + step(0.06, w.z) * w.z));
}`;
