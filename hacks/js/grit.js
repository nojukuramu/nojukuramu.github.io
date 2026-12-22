/* grit.js — what stops a body looking like plastic: weave, camouflage, webbing,
 * chipped paint, scratches and dirt.
 *
 * The body's atlas is flat bands (models.js), and unwrapping it properly would
 * mean an artist and a few megabytes. Instead the shader paints the detail from
 * where each point sits on the body as it stands at rest (gear.js's `rest`, in
 * metres), so it is sharp at any distance, stays put when a limb bends, and
 * costs one small texture shared by everybody. What a point is made of comes
 * from the band its UV is in; where paint chips comes from gear.js's `wear`.
 *
 * Dirt climbs from the boots, and `seed` shifts every pattern, so no two
 * players are worn the same way. */

import * as THREE from "three";
import { mulberry32 } from "./util.js";
import { noise, texture } from "./ground.js";

const N = 256;
let tex = null;
/* red: broad stains. green: fine grain. blue: scratches. alpha: camouflage. */
export function gritTexture() {
  if (tex) return tex;
  const rnd = mulberry32(1207), field = () => new Float32Array(N * N), d = new Uint8Array(N * N * 4);
  const stain = noise(noise(noise(field(), N, 4, 4, 0.5, rnd), N, 11, 11, 0.32, rnd), N, 31, 31, 0.18, rnd);
  const fine = noise(noise(field(), N, 128, 128, 0.65, rnd), N, 64, 64, 0.35, rnd);
  const camo = noise(noise(field(), N, 7, 5, 0.7, rnd), N, 19, 15, 0.3, rnd);
  const scratch = field();
  for (let i = 0; i < 90; i++) {
    let x = rnd() * N, y = rnd() * N;
    const a = rnd() * Math.PI * 2, len = 8 + rnd() * rnd() * 90, k = 0.3 + rnd() * 0.7;
    for (let t = 0; t < len; t++) { const o = ((y + N) % N | 0) * N + ((x + N) % N | 0); scratch[o] = Math.max(scratch[o], k * Math.sin(Math.PI * (t + 1) / (len + 1))); x = (x + Math.cos(a) + N) % N; y = (y + Math.sin(a) + N) % N; }
  }
  const b = (v) => Math.max(0, Math.min(255, v));
  for (let i = 0; i < N * N; i++) {
    d[i * 4] = b(127.5 + stain[i] * 210); d[i * 4 + 1] = b(127.5 + fine[i] * 160);
    d[i * 4 + 2] = b(scratch[i] * 255); d[i * 4 + 3] = b(127.5 + camo[i] * 210);
  }
  return (tex = texture(d, N, false, 4));
}

const HEAD = `
uniform sampler2D grit; uniform float gritSeed;
varying vec3 vRest; varying float vWear;
// the three flat projections, blended by which way the surface faces at rest
vec4 gritAt(vec3 p, vec3 w) { return texture2D(grit, p.zy) * w.x + texture2D(grit, p.xz) * w.y + texture2D(grit, p.xy) * w.z; }
`;
const COLOR = `
float gBand = floor(vMapUv.y * 8.0);
bool gGear = vMapUv.x > 0.5;
float isPaint = gGear && gBand < 1.5 ? 1.0 : 0.0;
float isMetal = gGear && gBand > 3.5 && gBand < 4.5 ? 1.0 : 0.0;
float isWeb = gGear && gBand > 2.5 && gBand < 3.5 ? 1.0 : 0.0;
float isSkin = !gGear && gBand > 6.5 ? 1.0 : 0.0;
float isLamp = gGear && gBand > 5.5 && gBand < 6.5 ? 1.0 : 0.0;
float isCamo = !gGear && (gBand < 0.5 || (gBand > 2.5 && gBand < 4.5)) ? 1.0 : 0.0;
float isGlove = !gGear && gBand > 0.5 && gBand < 1.5 ? 1.0 : 0.0;
float isHide = isGlove * step(0.25, vMapUv.x);            // the leather of it; the rest is cloth (gear.js, gloveOf)
float isCloth = max(max(isCamo, isWeb), max(isGlove - isHide, gGear && gBand > 6.5 ? 1.0 : 0.0));
vec3 gN = pow(abs(normalize(cross(dFdx(vRest), dFdy(vRest)))) + 0.02, vec3(4.0));
gN /= gN.x + gN.y + gN.z;
vec3 gP = vRest + gritSeed;
vec4 broad = gritAt(gP * 1.9, gN), close = gritAt(gP * 9.0, gN);
float grain = gritAt(gP * 5.3, gN).g * 0.4 + texture2D(grit, vec2(vRest.x + vRest.z, vRest.y) * 14.0).g * 0.6;
vec3 gC = diffuseColor.rgb;
gC = mix(gC, mix(vec3(0.05, 0.052, 0.04), vec3(0.048, 0.036, 0.026), isHide), isGlove);
// leather: creased, darkened by sweat, rubbed pale where it knocks on things
gC *= 1.0 - isHide * 0.25 * smoothstep(0.45, 0.62, close.g) * (0.4 + 0.6 * broad.r);
gC = mix(gC, gC * 1.6 + 0.01, isGlove * smoothstep(0.55, 1.1, vWear * 0.8 + close.r * 0.45) * 0.6);
gC *= 1.0 - isGlove * 0.38 * smoothstep(0.93, 0.985, abs(vRest.x)) * (0.5 + broad.r);
// camouflage: two shades cut out of the cloth's own colour, one towards earth
gC = mix(gC, gC * vec3(0.5, 0.52, 0.5), isCamo * smoothstep(0.55, 0.59, broad.a));
gC = mix(gC, gC * 1.35 + vec3(0.018, 0.012, 0.004), isCamo * smoothstep(0.55, 0.59, 1.0 - gritAt(gP.zxy * 2.6, gN.zxy).a));
// webbing: a row of tape every 38 mm with stitching, gone before it could shimmer
float row = fract(vRest.y / 0.038), rowFade = 1.0 - smoothstep(0.15, 0.45, fwidth(vRest.y / 0.038));
float tape = smoothstep(0.0, 0.08, row) * (1.0 - smoothstep(0.58, 0.66, row));
gC *= mix(1.0, 0.86 + 0.2 * tape, isWeb * rowFade);
gC *= mix(1.0, 0.62 + 0.76 * grain, max(isCloth, 0.45));
// paint: faded unevenly, scratched, and chipped back to primer where edges knock on things
float chip = max(smoothstep(0.8, 0.88, vWear * 0.55 + close.r * 0.55), close.b * smoothstep(0.42, 0.6, broad.r) * 0.75) * isPaint;
gC *= mix(1.0, 0.72 + 0.56 * broad.r, isPaint);
gC = mix(gC, vec3(0.085, 0.083, 0.08), chip * 0.85);
gC = mix(gC, gC * 1.6, isMetal * smoothstep(0.4, 0.9, vWear));
// dirt: thick on the boots, thinning to the waist, and smeared in patches everywhere else
float low = 1.0 - smoothstep(0.0, 0.8, vRest.y);
float dirt = smoothstep(0.42, 0.8, close.r * 0.45 + broad.r * 0.4 + low * 0.34) * (0.32 + low * 0.42);
dirt *= (1.0 - isSkin * 0.55) * (1.0 - isLamp);
gC = mix(gC, vec3(0.082, 0.066, 0.049) * (0.7 + 0.6 * grain), dirt);
gC = mix(gC, gC * vec3(0.8, 0.66, 0.6), isSkin * smoothstep(0.45, 0.7, close.r));
gC *= 1.0 - isSkin * 0.34;
diffuseColor.rgb = gC;
float gHeight = grain * (isCloth * 0.0016 + (1.0 - isCloth) * 0.0004) + tape * isWeb * rowFade * 0.0009 - chip * 0.0006 + dirt * close.g * 0.0006;
`;
const ROUGH = `
roughnessFactor = clamp(roughnessFactor + (broad.r - 0.5) * 0.25 + dirt * 0.4 - chip * 0.1, 0.05, 1.0);
metalnessFactor *= 1.0 - dirt * 0.8;
`;
/* three.js's own bump-map arithmetic, on the height worked out above instead of on a texture */
const BUMP = `
{ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection;
  vec3 gr = sign(det) * (dFdx(gHeight) * r1 + dFdy(gHeight) * r2);
  normal = normalize(abs(det) * normal - gr); }
`;

/** Make a body's material worn. Works on both tiers' materials; the cheap one gets the colour and not the relief. */
export function gritty(mat, seed) {
  const std = !!mat.isMeshStandardMaterial;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.grit = { value: gritTexture() };
    sh.uniforms.gritSeed = { value: ((seed | 0) * 0.377) % 7 };
    sh.vertexShader = "attribute vec3 rest; attribute float wear; varying vec3 vRest; varying float vWear;\n" +
      sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vRest = rest; vWear = wear;");
    let f = HEAD + sh.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\n" + COLOR);
    if (std) f = f.replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\n" + ROUGH)
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n" + BUMP);
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => (std ? "grit" : "grit-cheap");
  return mat;
}
