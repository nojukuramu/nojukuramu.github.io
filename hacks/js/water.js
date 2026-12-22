/* water.js — the stream and the pools on the arena's floor, and what disturbs
 * them. (Where the stream comes from, and where it goes, is torrent.js.)
 *
 * Where it is wet is map.js's (wetAt), one function that the picture here, the
 * footsteps in audio.js and tools/validate.js all ask, so nobody splashes on dry
 * ground. It is ankle deep at most: a sheet just above the floor, with nothing
 * to swim in and no effect on how anybody moves.
 *
 * The mirror is 3dtd/js/water.js's: the arena drawn once more from below the
 * surface, at a fixed small size, and looked up where the ripples bend it.
 * Upgraded here: it is drawn only while a pool is near and in front of you, it
 * reuses the frame's shadows, it keeps the sun brighter than white, and feet,
 * falls and bullets ring the surface. It is the high tier's only; the others
 * reflect the walls and the sky, darkened where something hangs overhead.
 *
 * The current is in the same small texture as the wet: which way, and how hard.
 * The ripples are carried along it in two overlapping halves, each fading out
 * before it has been stretched too far, which is what lets one drawing of noise
 * run downstream for ever.
 *
 * Rings spread from feet, landings, bullets and blasts. They are arithmetic in
 * the shader, a dozen at a time, the oldest forgotten first. */

import * as THREE from "three";
import { S, on, emit } from "./state.js";
import { POOLS, HALF, wetAt, streamAt, waterAt } from "./map.js";

const LEVEL = 0.045, RINGS = 12, SIZE = 512;
let mesh = null, uniforms = null, fx = null, target = null, ringI = 0, mirror = false, time = 0;
const mirrorCam = new THREE.PerspectiveCamera();
const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
/* Two-metre squares with any water in them: what the sheet is cut from, and what the mirror looks out for. */
const wetCells = new Set();
/** Shared with the floor's shader, for the light that plays on the bottom. */
export const waterTime = { value: 0 };

/** wetAt as a picture, for the shaders. Red: 0.5 is the waterline, so the damp around it is in there too.
    Green and blue: which way the water runs. Alpha: how hard, dying away into the still of a pool. */
export function wetTexture() {
  const N = 512, d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const v = wetAt(((x + 0.5) / N - 0.5) * HALF * 2, ((y + 0.5) / N - 0.5) * HALF * 2), o = (y * N + x) * 4;
    d[o] = Math.max(0, Math.min(255, (v * 0.5 + 0.5) * 255));
    const s = v > -0.5 ? streamAt(((x + 0.5) / N - 0.5) * HALF * 2, ((y + 0.5) / N - 0.5) * HALF * 2) : null;
    d[o + 1] = s ? (s[1] * 0.5 + 0.5) * 255 : 128; d[o + 2] = s ? (s[2] * 0.5 + 0.5) * 255 : 128;
    d[o + 3] = s ? Math.max(0, Math.min(1, (s[0] + 2.2) / 2.2)) * 255 : 0;
    if (v > 0) wetCells.add((y >> 3) * 64 + (x >> 3));
  }
  const t = new THREE.DataTexture(d, N, N);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

/** Added to the floor's colour: damp, darker concrete round a pool, and moving light on the bottom of it. */
export const WET_FLOOR = [
  "float wetV = texture2D(wetMap, vAt.xz / " + (HALF * 2).toFixed(1) + " + 0.5).r * 2.0 - 1.0;",
  "float damp = smoothstep(-0.34, 0.02, wetV + (texture2D(detail, vAt.xz * 0.21).r - 0.5) * 0.5);",
  "diffuseColor.rgb *= mix(vec3(1.0), vec3(0.5, 0.53, 0.55), damp);",
  "if (wetV > 0.0) {",
  "  float ca = texture2D(detail, vAt.xz * 0.11 + vec2(waterTime * 0.021, waterTime * 0.013)).r;",
  "  float cb = texture2D(detail, vAt.zx * 0.13 - vec2(waterTime * 0.017, waterTime * 0.019)).r;",
  "  diffuseColor.rgb *= 1.0 + pow(1.0 - abs(ca - cb) * 1.6, 9.0) * 0.55 * smoothstep(0.0, 0.5, wetV);",
  "}"].join("\n");

const VERT = `
uniform mat4 mirrorMatrix; varying vec3 vP; varying vec4 vMirror; varying float vDist;
void main() { vP = position; vMirror = mirrorMatrix * vec4(position, 1.0); vec4 mv = viewMatrix * vec4(position, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv; }`;
const FRAG = `
uniform sampler2D wetMap, plan, waves, mirrorTex; uniform float time, useMirror; uniform vec4 rings[${RINGS}];
uniform vec3 skyTop, skyMid, skyLow, sunColor, sunDir, fogColor; uniform vec2 fogRange;
varying vec3 vP; varying vec4 vMirror; varying float vDist;
void main() {
  vec2 at = vP.xz / ${(HALF * 2).toFixed(1)} + 0.5;
  vec4 wm = texture2D(wetMap, at);
  float d = wm.r * 2.0 - 1.0;
  if (d < 0.0) discard;
  vec2 run = (wm.gb * 2.0 - 1.0) * wm.a;
  // the surface's slope: two drifting sheets of ripple, fading with distance, then every ring still spreading
  float e = 0.004, calm = 1.0 / (1.0 + vDist * 0.05);
  vec2 u1 = vP.xz * 0.075 + vec2(time * 0.011, time * 0.008), u2 = vP.zx * 0.12 - vec2(time * 0.013, time * 0.016);
  vec2 slope = vec2(texture2D(waves, u1 + vec2(e, 0.0)).r - texture2D(waves, u1 - vec2(e, 0.0)).r, texture2D(waves, u1 + vec2(0.0, e)).r - texture2D(waves, u1 - vec2(0.0, e)).r)
    + vec2(texture2D(waves, u2 + vec2(0.0, e)).r - texture2D(waves, u2 - vec2(0.0, e)).r, texture2D(waves, u2 + vec2(e, 0.0)).r - texture2D(waves, u2 - vec2(e, 0.0)).r);
  slope *= 0.24 * calm;
  // the current: the same noise carried downstream, in two halves that hand over to each other
  float ph = fract(time * 0.55), ph2 = fract(time * 0.55 + 0.5), mixK = abs(ph * 2.0 - 1.0);
  vec2 c1 = (vP.xz - run * ph * 2.6) * 0.23, c2 = (vP.xz - run * ph2 * 2.6) * 0.23 + 0.37;
  vec2 cs = mix(vec2(texture2D(waves, c1 + vec2(e, 0.0)).r - texture2D(waves, c1 - vec2(e, 0.0)).r, texture2D(waves, c1 + vec2(0.0, e)).r - texture2D(waves, c1 - vec2(0.0, e)).r),
    vec2(texture2D(waves, c2 + vec2(e, 0.0)).r - texture2D(waves, c2 - vec2(e, 0.0)).r, texture2D(waves, c2 + vec2(0.0, e)).r - texture2D(waves, c2 - vec2(0.0, e)).r), mixK);
  slope += cs * 0.4 * wm.a * calm;
  // froth: the noise smeared along the current, so it lies in streaks, thickest where the water rubs a bank
  float froth = 0.0;
  for (int i = 0; i < 5; i++) { vec2 back = run * float(i) * 0.034; froth += mix(texture2D(waves, c1 * 0.8 - back).r, texture2D(waves, c2 * 0.8 - back).r, mixK); }
  float foam = smoothstep(0.55, 0.78, froth * 0.2 + (1.0 - smoothstep(0.0, 0.35, d)) * 0.09) * smoothstep(0.5, 0.95, wm.a) * calm;
  float crest = 0.0;
  for (int i = 0; i < ${RINGS}; i++) {
    float age = time - rings[i].z;
    if (rings[i].w <= 0.0 || age > 1.8) continue;
    vec2 off = vP.xz - rings[i].xy; float r = length(off) + 0.001, x = r - age * 1.7;
    float env = exp(-x * x * 22.0) * (1.0 - age / 1.8) * rings[i].w * smoothstep(0.0, 0.08, age);
    slope += off / r * cos(x * 24.0) * env * 0.5;
    crest += max(0.0, sin(x * 24.0)) * env;
  }
  vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y)), v = normalize(cameraPosition - vP), r = reflect(-v, n);
  float fres = 0.03 + 0.97 * pow(1.0 - max(dot(v, n), 0.0), 4.0);
  float open = 1.0 - texture2D(plan, at).r;
  vec3 sky = mix(skyLow, skyMid, smoothstep(0.0, 0.42, r.y)); sky = mix(sky, skyTop, smoothstep(0.35, 1.0, r.y));
  // low reflections meet the arena's walls before they meet any sky
  sky = mix(vec3(0.075, 0.095, 0.13), sky, smoothstep(0.16, 0.34, r.y));
  sky *= 0.35 + 0.65 * open;
  if (useMirror > 0.5) sky = texture2D(mirrorTex, clamp(vMirror.xy / vMirror.w + n.xz * 0.16, 0.002, 0.998)).rgb;
  float glint = pow(max(dot(r, sunDir), 0.0), 420.0) * 5.0 * smoothstep(0.6, 0.95, open);
  vec3 c = mix(vec3(0.035, 0.06, 0.062), sky, clamp(fres * 1.15 + 0.1, 0.0, 1.0)) + sunColor * glint + crest * 0.12;
  c = mix(c, vec3(0.6, 0.66, 0.68) * (0.45 + 0.55 * open), foam * 0.5);
  float edge = smoothstep(0.0, 0.1, d);
  float alpha = edge * clamp(0.24 + 0.2 * d + fres * 0.75 + glint + crest * 0.25 + foam * 0.35, 0.0, 0.96);
  c = mix(c, fogColor, smoothstep(fogRange.x, fogRange.y, vDist));
  gl_FragColor = vec4(c, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** o: { wet, plan, waves, sky, sunDir, fog, burst, puff } from render.js. */
export function initWater(scene, o) {
  fx = o;
  uniforms = {
    wetMap: { value: o.wet }, plan: { value: o.plan }, waves: { value: o.waves }, mirrorTex: { value: null }, mirrorMatrix: { value: new THREE.Matrix4() },
    time: waterTime, useMirror: { value: 0 }, rings: { value: Array.from({ length: RINGS }, () => new THREE.Vector4(0, 0, -9, 0)) },
    skyTop: { value: o.sky.top }, skyMid: { value: o.sky.mid }, skyLow: { value: o.sky.horizon }, sunColor: { value: o.sky.sun }, sunDir: { value: o.sunDir },
    fogColor: { value: o.fog.color }, fogRange: { value: new THREE.Vector2(o.fog.near, o.fog.far) }
  };
  // one flat sheet, cut from the squares that have water in them: the shader finds the shore, and nothing is
  // blended twice where the stream runs through a pool. A square's neighbours come too, for the shore's soft edge
  const pos = [], cells = new Set();
  for (const c of wetCells) for (const n of [0, 1, -1, 64, -64]) cells.add(c + n);
  for (const c of cells) {
    const x = (c % 64) * 2 - HALF, z = Math.floor(c / 64) * 2 - HALF, q = [[x, z], [x, z + 2], [x + 2, z + 2], [x + 2, z]];
    for (const k of [0, 1, 2, 0, 2, 3]) pos.push(q[k][0], LEVEL, q[k][1]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false }));
  mesh.renderOrder = 2;
  scene.add(mesh);
}

/* ---------------------------------------------------------------
   The mirror
   --------------------------------------------------------------- */
export function waterMirror(want) {
  mirror = want;
  if (!want && target) { target.dispose(); target = null; }
  if (uniforms) uniforms.useMirror.value = 0;
}
const fwd = new THREE.Vector3();
function poolAhead(cam) {
  cam.getWorldDirection(fwd);
  for (const c of wetCells) {
    const dx = (c % 64) * 2 - HALF + 1 - cam.position.x, dz = Math.floor(c / 64) * 2 - HALF + 1 - cam.position.z, d2 = dx * dx + dz * dz;
    if (d2 < 25 || (d2 < 1600 && dx * fwd.x + dz * fwd.z > Math.sqrt(d2) * 0.35)) return true;
  }
  return false;
}
/** Before the frame: the arena as the water sees it. `camera` must already be placed. */
export function renderMirror(renderer, scene, camera) {
  if (!mesh) return;
  const go = mirror && camera.position.y > LEVEL && poolAhead(camera);
  uniforms.useMirror.value = go ? 1 : 0;
  if (!go) return;
  // half floats: the pass is before tone mapping, and the sun in it is far brighter than one
  if (!target) target = new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType });
  uniforms.mirrorTex.value = null;              // never read the texture being drawn
  mirrorCam.position.set(camera.position.x, 2 * LEVEL - camera.position.y, camera.position.z);
  mirrorCam.rotation.set(-camera.rotation.x, camera.rotation.y, -camera.rotation.z, "YXZ");
  mirrorCam.projectionMatrix.copy(camera.projectionMatrix); mirrorCam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
  mirrorCam.updateMatrixWorld();
  uniforms.mirrorMatrix.value.copy(BIAS).multiply(mirrorCam.projectionMatrix).multiply(mirrorCam.matrixWorldInverse);
  // the floor has no underside, so from below it is not there; the shadows are the ones already drawn
  const auto = renderer.shadowMap.autoUpdate;
  mesh.visible = false; renderer.shadowMap.autoUpdate = false;
  renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, mirrorCam); renderer.setRenderTarget(null);
  renderer.shadowMap.autoUpdate = auto; mesh.visible = true;
  uniforms.mirrorTex.value = target.texture;
}

/* ---------------------------------------------------------------
   What disturbs it
   --------------------------------------------------------------- */
/** Is this point in the water? For anything that hits the floor. */
export const inWater = (x, y, z) => waterAt(x, y, z) > 0.05;
/** A splash at x, z: k is how big, about 0.3 for a step and 1.5 for a blast. y, when it is not on the floor. */
export function splash(x, z, k, y) {
  if (!uniforms) return;
  const up = y > 0.3 ? y : 0;             // the rings are the floor's sheet's; up on the perch and the ramp it is spray alone
  if (!up) uniforms.rings.value[ringI++ % RINGS].set(x, z, time, Math.min(1.4, 0.35 + k * 0.7));
  fx.burst(x, up + LEVEL + 0.02, z, Math.round(4 + k * 16), 0x6f828c, 1.4 + k * 2.6);
  if (k > 0.35) fx.puff(x, up + LEVEL + 0.12, z, 0xc6d3da, 0.35 + k * 0.7, 0.4);
}
const gone = new Map();                          // metres each player has waded since their last splash
on("actorGone", (a) => gone.delete(a.id));
on("move", (a, ev) => {
  const b = a.body;
  if (ev === "land" && inWater(b.x, b.y, b.z)) { const k = Math.min(1.2, 0.35 + (b.landSpeed || 0) * 0.07); splash(b.x, b.z, k, b.y); emit("splash", a, k); }
});
/* Under each canopy the slab still drips: a ring on the pool, and the sound of it, now and then while you are near. */
let nextDrip = 1;
const drop = { body: { x: 0, y: 0.05, z: 0 } };
function drips(dt) {
  if ((nextDrip -= dt) > 0) return;
  nextDrip = 0.35 + Math.random() * 1.1;
  const P = POOLS[0], q = Math.floor(Math.random() * 4);
  let x = P.x + (Math.random() - 0.5) * 9, z = P.z + (Math.random() - 0.9) * 6;
  for (let i = 0; i < q; i++) { const t = x; x = -z; z = t; }
  if (wetAt(x, z) < 0.1 || Math.hypot(x - S.cam.x, z - S.cam.z) > 24) return;
  uniforms.rings.value[ringI++ % RINGS].set(x, z, time, 0.3);
  fx.burst(x, LEVEL + 0.02, z, 3, 0x6f828c, 1.2);
  drop.body.x = x; drop.body.z = z;
  emit("drip", drop);
}
export function updateWater(dt) {
  time += dt; waterTime.value = time;
  if (S.mode !== "play" || !uniforms) return;
  drips(dt);
  for (const a of S.actors) {
    const b = a.body;
    if (!a.alive || !b.onGround || !inWater(b.x, b.y, b.z)) continue;
    const v = Math.hypot(b.vx, b.vz);
    if (v < 0.6) continue;
    const m = (gone.get(a.id) || 0) + v * dt, stride = b.sliding ? 1 : 1.7;
    if (m < stride) { gone.set(a.id, m); continue; }
    gone.set(a.id, 0);
    a.wadeFoot = !a.wadeFoot;
    // from the foot that is down, or from the whole of you in a slide
    const i = (a.wadeFoot ? 13 : 16) * 3, foot = !b.sliding && a.bones;
    const k = b.sliding ? 0.75 : Math.min(0.55, 0.12 + v * 0.05) * (b.crouched ? 0.5 : 1);
    splash(foot ? a.bones[i] : b.x, foot ? a.bones[i + 2] : b.z, k, b.y);
    emit("splash", a, k);
  }
}
