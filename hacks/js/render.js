/* render.js — everything you see: the arena, the sky, the light, the
 * effects, and the camera they are seen from.
 *
 * The arena is an old industrial yard: every brush is dressed as a real thing
 * (structures.js) in a photographed material (materials.js), merged into one
 * mesh for each material. Joints, plates and planks fall on metres on purpose,
 * because a grid is how you judge a jump before you make it. A low evening sun casts real shadows across it, and the sky it
 * comes from is also what the metal reflects. Contact shade is baked from the
 * map at build (planShade), and each quarter wears its own letter and stripe
 * (paintSectors), because four identical quarters are easy to get lost in.
 *
 * Bodies are figures.js's, your own gun and arms viewmodel.js's (a second
 * scene, drawn after this one with the depth cleared, so the gun never sinks
 * into a wall).
 *
 * The canvas is measured, never assumed: the size it is drawn at, the size
 * the HUD centres its crosshair in and the size hacks project into are one
 * number (`view`), read off the canvas itself. On a phone the window's
 * inner height and CSS's 100vh disagree by the address bar, and a canvas
 * sized by one and centred by the other puts the crosshair above the point
 * the shot goes.
 *
 * The sun, its two shadow maps and the air are light.js; the high tier's shafts,
 * mist and bloom are post.js.
 *
 * Three quality tiers, chosen the way Magic Sandbox's gfx.js does it: "auto"
 * starts at high on computers and medium on phones, and steps down once if
 * the frame rate cannot keep up. Low drops the shadows. */

import * as THREE from "three";
import { RoomEnvironment } from "../vendor/jsm/environments/RoomEnvironment.js";
import { S, on, emit } from "./state.js";
import { KINDS, HALF } from "./map.js";
import { world, renderPos } from "./game.js";
import { gunOf, zoomOf, boltOf } from "./weapons.js";
import { ray, newTrace } from "./brush.js";
import { LUNGE, PM, HOOK, mantleOf } from "./movement.js";
import { save } from "./save.js";
import { clamp, damp, mulberry32 } from "./util.js";
import { loadModels, hasHuman } from "./models.js";
import { initArmory, stepArmory } from "./armory.js";
import * as stage from "./stage.js";
import { initFigures, syncFigures, hideFigures, figureQuality, muzzleOf } from "./figures.js";
import { vScene, vCam, updateViewmodel, vmVisible, vmScoped, muzzleWorld, hookHandWorld, hands6, kickOf } from "./viewmodel.js";
import * as camfx from "./camfx.js";
import { initWorldFx, updateWorldFx, smokeTexture } from "./worldfx.js";
import { shieldHit } from "./shieldfx.js";
import { groundSurface, GROUND_GLSL, hazardFrames } from "./ground.js";
import { initWater, updateWater, renderMirror, waterMirror, wetTexture, waterTime, WET_FLOOR, inWater, splash } from "./water.js";
import { initTorrent, torrentTier } from "./torrent.js";
import { SUN_DIR, makeSun } from "./light.js";
import { canPost, makePost } from "./post.js";
import { arenaMaterial, loadMaterials, openShadow } from "./materials.js";
import { initRuin, ruinTier } from "./ruin.js";
import { buildStructures } from "./structures.js";
import { initPlants, plantsTier, updatePlants } from "./plants.js";
import * as screenfx from "./fx.js";
export { vmFire, vmSwing, vmThrow, vmHitStop, vmJump } from "./viewmodel.js";

export const IS_TOUCH = typeof window !== "undefined" && (("ontouchstart" in window) || navigator.maxTouchPoints > 0);

const canvas = document.getElementById("gl");
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: (window.devicePixelRatio || 1) < 2, powerPreference: "high-performance" });
renderer.autoClear = false;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.CustomToneMapping;     // ACES and a grade: light.js
renderer.toneMappingExposure = 0.9;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 600);
camera.rotation.order = "YXZ";

/** The drawing size in CSS pixels: the canvas's own box, which is the HUD's box too. */
export const view = { w: window.innerWidth, h: window.innerHeight };

/* ---------------------------------------------------------------
   Sky and light
   --------------------------------------------------------------- */
// late afternoon under broken cloud: a washed-out sky, warm where the sun is getting through
const SKY = { top: new THREE.Color(0x46607c), mid: new THREE.Color(0x93a5b0), horizon: new THREE.Color(0xecc398), ground: new THREE.Color(0x62635f), sun: new THREE.Color(0xffd2a0), ridge: new THREE.Color(0x4c545c) };
const FOG = 0xc3c0c0;
/* Over the walls: a dead city in three depths, each fainter than the one before it — towers with their tops
   sheared off, floors you can see through, a crane or two that never came down straight — under heavy, broken
   cloud. All of it is arithmetic on the view direction, so it is one draw and nothing to download. */
function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: SKY.top }, mid: { value: SKY.mid }, horizon: { value: SKY.horizon }, ground: { value: SKY.ground }, sunColor: { value: SKY.sun }, ridge: { value: SKY.ridge }, sunDir: { value: SUN_DIR }, time: { value: 0 } },
    vertexShader: "varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }",
    fragmentShader: [
      "uniform vec3 top, mid, horizon, ground, sunColor, ridge, sunDir; uniform float time; varying vec3 vDir;",
      "float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }",
      "float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);",
      "  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }",
      "float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 17.0; a *= 0.5; } return v; }",
      // one depth of towers. x is round the horizon in plots, h is height: how solid it is there, and how it is lit
      "vec2 towers(float az, float h, float k) {",
      "  float n = 34.0 + k * 9.0, x = az / 6.2831853 * n + k * 5.3, id = mod(floor(x), n) + k * 61.0, f = fract(x);",
      "  float r = hash(vec2(id, 1.7)), r2 = hash(vec2(id, 5.1)), r3 = hash(vec2(id, 9.4));",
      "  float H = (0.34 - k * 0.075) * (0.32 + 0.68 * r * r) + 0.03, w = 0.2 + 0.25 * r2;",
      "  f += (r3 - 0.5) * step(0.8, r2) * h * 0.9;",                                  // some have begun to go over
      "  float u = (f - 0.5) / w, px = max(fwidth(h), 0.0008);",
      "  H += u * (r3 - 0.5) * 0.05 - hash(vec2(id, floor(u * 5.0))) * 0.028 - hash(vec2(id, floor(u * 13.0) + 40.0)) * 0.005;",   // torn off, not cut off
      "  if (r > 0.45 && h > H * 0.72) w *= 0.62;",
      "  float side = smoothstep(0.0, fwidth(x) + 0.004, w - abs(f - 0.5)), body = side * (1.0 - smoothstep(H - px, H + px, h));",
      "  float fl = floor(h * 210.0 / (1.0 + k * 0.25)), bay = floor(u * 7.0), top = smoothstep(H - 0.09, H, h), gone = step(1.0 - 0.3 * top * step(0.35, r3), hash(vec2(fl + id, bay)));",
      "  float slab = step(0.72, fract(h * 210.0 / (1.0 + k * 0.25)));",
      "  return vec2(body * (1.0 - gone * (1.0 - slab) * 0.8), 0.9 + 0.2 * step(0.0, u + r3 - 0.5) - 0.07 * slab); }",
      "float bar(vec2 p, vec2 a, vec2 b, float w) { vec2 q = p - a, e = b - a; float d = length(q - e * clamp(dot(q, e) / dot(e, e), 0.0, 1.0)), px = max(fwidth(p.y), 0.0006); return 1.0 - smoothstep(w, w + px * 1.5, d); }",
      "float crane(vec2 p, float lean) { p.x -= p.y * lean; vec2 t = vec2(0.0, 0.25);",
      "  return max(max(bar(p, vec2(0.0), t + vec2(0.0, 0.03), 0.0036), bar(p, t + vec2(-0.05, 0.004), t + vec2(0.15, -0.012 + lean * 0.12), 0.0026)), max(bar(p, t + vec2(0.0, 0.03), t + vec2(0.11, -0.008), 0.0009), bar(p, t + vec2(-0.045, -0.008), t + vec2(-0.045, 0.004), 0.004))); }",
      "void main() {",
      "  vec3 d = normalize(vDir); float h = d.y;",
      "  float s = max(dot(d, sunDir), 0.0);",
      "  vec3 c = mix(horizon, mid, smoothstep(0.0, 0.42, h));",
      "  c = mix(c, top, smoothstep(0.35, 1.0, h));",
      "  if (h > 0.02) {",
      "    vec2 q = d.xz / (h + 0.18) * vec2(1.1, 1.9) + time * 0.004;",
      "    float w = fbm(q * 0.7) * 0.8, n = fbm(q + w), below = fbm(q + w - sunDir.xz * 0.35);",
      "    float cover = smoothstep(0.36, 0.62, n) * smoothstep(0.0, 0.2, h);",
      // a cloud is bright where there is less of it between here and the sun
      "    vec3 cl = mix(vec3(0.36, 0.39, 0.43), sunColor * vec3(1.05, 1.0, 0.96), clamp((n - below) * 2.4 + 0.42 + 0.35 * s, 0.0, 1.0));",
      "    c = mix(c, cl, cover * 0.88);",
      "  }",
      "  c += sunColor * (pow(s, 900.0) * 6.0 + pow(s, 40.0) * 0.3 + pow(s, 6.0) * 0.1);",
      "  float az = atan(d.z, d.x);",
      "  vec3 haze = mix(vec3(0.44, 0.49, 0.53), sunColor * 0.92, 0.25 + 0.6 * s * s);",
      "  if (h > -0.2 && h < 0.42) for (int i = 0; i < 3; i++) {",
      "    float k = float(i); vec2 t = towers(az, h, k); float far = 0.72 - k * 0.2;",
      // the ground haze has the feet of all of them
      "    vec3 wall = mix(ridge * t.y, haze, min(0.96, far + 0.5 * (1.0 - smoothstep(0.0, 0.2, h))));",
      "    if (i == 1) t.x = max(t.x, max(crane(vec2(az - 2.02, h), 0.16), max(crane(vec2(-az - 0.62, h * 1.25), -0.05), crane(vec2(az + 2.35, h * 1.1), 0.3))));",
      "    c = mix(c, wall, t.x * smoothstep(-0.2, -0.03, h));",
      "  }",
      // and below that there is only haze, between them as well as over them
      "  c = mix(c, haze, 0.96 * (1.0 - smoothstep(-0.06, 0.1, h)));",
      "  c = mix(c, ground, smoothstep(0.0, -0.18, h));",
      "  gl_FragColor = vec4(c, 1.0);",
      "  #include <tonemapping_fragment>",
      "  #include <colorspace_fragment>",
      "}"].join("\n")
  });
}
const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), skyMaterial());
sky.frustumCulled = false;
sky.renderOrder = 1;         // drawn after the arena, at the far plane: only the sky you can see is paid for
scene.add(sky);
// what turns the air on (light.js draws it); its numbers are for the water's own shaders, which mix it themselves
scene.fog = new THREE.Fog(FOG, 6, 420);
// the sky's light, and the warm floor's bounce: what lights the shade under an 18-metre wall
const hemi = new THREE.HemisphereLight(0xc6d0da, 0xad9a84, 2.95);
scene.add(hemi);
// two shadow maps: a sharp one that follows you and the whole arena's, drawn once (light.js)
const lamps = makeSun(scene, 5.4);
// your own shots light the walls around you, for a frame or two
const muzzleLight = new THREE.PointLight(0xffc477, 0, 9, 2);
scene.add(muzzleLight);

/* What metal reflects: the same sky, blurred. The gun's scene gets a studio, so it reads from any angle. */
function environments() {
  const pm = new THREE.PMREMGenerator(renderer);
  const s = new THREE.Scene();
  const m = skyMaterial(); m.side = THREE.BackSide;
  s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), m));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial({ color: 0x3a3f47 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -2;
  s.add(floor);
  scene.environment = pm.fromScene(s, 0.04).texture;
  // the gun in your hands sees a soft studio, so its shape reads from any angle
  vScene.environment = pm.fromScene(new RoomEnvironment(renderer), 0.04).texture;
  pm.dispose();
}

/* ---------------------------------------------------------------
   Quality
   --------------------------------------------------------------- */
const TIERS = { low: { dpr: 0.75, shadow: 0 }, medium: { dpr: 1.25, shadow: 1024 }, high: { dpr: 2, shadow: 2048 } };
let post = null;
let tier = "high", wanted = "auto", slowFrames = 0, stepped = false, shadowsOn = null;
export function setQuality(q) {
  wanted = q || "auto";
  tier = wanted === "auto" ? (IS_TOUCH ? "medium" : "high") : wanted;
  stepped = false;
  applyTier();
}
export const currentTier = () => tier;
function applyTier() {
  const sz = TIERS[tier].shadow;
  const want = sz > 0;
  figureQuality(want, tier === "low");
  if (want !== shadowsOn) {
    shadowsOn = want;
    renderer.shadowMap.enabled = want;
    // the shadow switch changes every lit material's shader
    scene.traverse((o) => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });
  }
  lamps.setSize(sz);
  // the high tier's shafts, mist and bloom (post.js). Their pictures are freed the moment the tier drops
  if (tier === "high" && canPost(renderer)) { if (!post) post = makePost(renderer); } else if (post) { post.dispose(); post = null; }
  waterMirror(tier === "high");
  torrentTier(tier === "low", want);
  if (mapGroup) ruinTier(tier === "low", want);
  plantsTier(tier, want);
  renderer.shadowMap.type = tier === "high" ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  if (mapGroup) for (const m of mapGroup.children) if (m.userData.mats) m.material = tier === "low" ? m.userData.mats.cheap() : m.userData.mats.full();
  resize();
}
function watchFrameRate(dt) {
  if (wanted !== "auto" || stepped) return;
  slowFrames = dt > 1 / 40 ? slowFrames + 1 : Math.max(0, slowFrames - 0.5);
  if (slowFrames > 90) { stepped = true; tier = tier === "high" ? "medium" : "low"; applyTier(); }
}
const bufSize = new THREE.Vector2();
export function resize() {
  const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
  view.w = w; view.h = h;
  // the high tier works on every pixel several times over: past about 1440p, more of them is only slower
  const most = post ? Math.sqrt(3.7e6 / Math.max(1, w * h)) : 9;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, TIERS[tier].dpr, Math.max(1, most)));
  renderer.setSize(w, h, false);
  if (post) { renderer.getDrawingBufferSize(bufSize); post.setSize(bufSize.x, bufSize.y); }
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
// an address bar sliding away changes the canvas without always firing a window resize
if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => { if (canvas.clientWidth !== view.w || canvas.clientHeight !== view.h) resize(); }).observe(canvas);

/* ---------------------------------------------------------------
   The arena
   --------------------------------------------------------------- */
/* Where things meet the floor, it darkens. The floor's part is a plan of the arena — every brush's
   footprint, blurred, the low ones tight and dark and the high ones wide and faint — and a wall's part is
   its height off the ground. Baked once at build; screen-space occlusion would cost a phone a pass a frame. */
const PLAN = 512;
function planShade(W) {
  const low = new Float32Array(PLAN * PLAN), high = new Float32Array(PLAN * PLAN);
  const c = document.createElement("canvas"); c.width = c.height = PLAN;
  const g = c.getContext("2d", { willReadFrequently: true });
  const px = (v) => (v / (HALF * 2) + 0.5) * PLAN;
  for (const [out, want] of [[low, (y) => y < 1], [high, (y) => y >= 1]]) {
    g.fillStyle = "#000"; g.fillRect(0, 0, PLAN, PLAN); g.fillStyle = "#fff";
    for (const b of W.brushes) {
      if (b.kind === "floor" || b.kind === "pad" || (KINDS[b.kind] || KINDS.wall).invisible || !want(b.min[1])) continue;
      for (const f of b.faces) {
        if (f.n[1] > -0.5) continue;      // its underside is its footprint
        g.beginPath();
        f.idx.forEach((i, k) => { const v = b.verts[i]; if (k) g.lineTo(px(v[0]), px(v[2])); else g.moveTo(px(v[0]), px(v[2])); });
        g.fill();
      }
    }
    const d = g.getImageData(0, 0, PLAN, PLAN).data;
    for (let i = 0; i < out.length; i++) out[i] = d[i * 4] / 255;
  }
  // three box blurs are a Gaussian near enough, at a cost that does not grow with the radius
  const blur = (a, r) => {
    const t = new Float32Array(a.length), at = (i) => (i < 0 ? 0 : i >= PLAN ? PLAN - 1 : i);
    for (let p = 0; p < 3; p++) for (const [src, dst, s, l] of [[a, t, 1, PLAN], [t, a, PLAN, 1]]) for (let y = 0; y < PLAN; y++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += src[y * l + at(k) * s];
      for (let x = 0; x < PLAN; x++) { dst[y * l + x * s] = sum / (2 * r + 1); sum += src[y * l + at(x + r + 1) * s] - src[y * l + at(x - r) * s]; }
    }
  };
  blur(low, 2); blur(high, 6);
  const out = new Uint8Array(PLAN * PLAN * 4);
  for (let i = 0; i < low.length; i++) { out[i * 4] = Math.min(1, low[i] * 0.8 + high[i] * 0.3) * 255; out[i * 4 + 3] = 255; }
  const tex = new THREE.DataTexture(out, PLAN, PLAN);
  tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  return tex;
}
/* Added to both tiers' materials: the grounding above, and slow stains tens of metres wide, so a tile that
   repeats every four metres does not look like one. The arena never moves, so its position is the world's. */
function grounded(mat, plan, detail, wet) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.plan = { value: plan };
    if (detail) { sh.uniforms.detail = { value: detail }; sh.uniforms.wetMap = { value: wet }; sh.uniforms.waterTime = waterTime; }
    sh.vertexShader = "varying vec3 vAt; varying float vUp;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vAt = position; vUp = normal.y;");
    sh.fragmentShader = (detail ? "uniform sampler2D detail, wetMap; uniform float waterTime;\n" : "") + "uniform sampler2D plan; varying vec3 vAt; varying float vUp;\n" + sh.fragmentShader
      .replace("#include <color_fragment>", [
        "#include <color_fragment>",
        "float stain = sin(vAt.x * 0.21 + sin(vAt.z * 0.17) * 2.0) * sin(vAt.z * 0.19 + sin(vAt.y * 0.23 + vAt.x * 0.11) * 2.0);",
        "diffuseColor.rgb *= 1.0 + stain * 0.06;", detail ? GROUND_GLSL + "\n" + WET_FLOOR : ""].join("\n"))
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>" + (detail ? "\nroughnessFactor = mix(roughnessFactor, 0.22, damp * 0.85);" : ""))
      .replace("#include <aomap_fragment>", [
        "#include <aomap_fragment>",
        "float flatK = smoothstep(0.5, 0.9, vUp) * (1.0 - smoothstep(0.1, 0.6, vAt.y));",
        "float wallK = (1.0 - smoothstep(0.3, 0.7, abs(vUp))) * exp(-max(vAt.y, 0.0) * 0.9) * 0.5;",
        "float shade = 1.0 - max(texture2D(plan, vAt.xz / " + (HALF * 2).toFixed(1) + " + 0.5).r * flatK * 0.95, wallK);",
        "reflectedLight.indirectDiffuse *= shade; reflectedLight.directDiffuse *= mix(1.0, shade, 0.45);"].join("\n"));
  };
  // two programs under one function: without a key three.js would hand the floor the walls' shader
  mat.customProgramCacheKey = () => (detail ? "ground" : "wall");
  return mat;
}

/* Every quarter of the map is the same quarter turned, so the outer walls say which one you are looking at:
   a letter and a stripe in its own colour. Paint, not geometry — nothing to collide with, and the hack API's
   map is unchanged. */
const SECTORS = [["A", 0xa8623a], ["B", 0x4f8a8c], ["C", 0xb39a4e], ["D", 0x9a4a42]];
/* Decades of rain on paint: runs down it, flakes off it. */
function weather(g, seed) {
  const rnd = mulberry32(seed * 7919);
  for (let i = 0; i < 900; i++) { g.globalAlpha = 0.25 + rnd() * 0.75; const r = rnd() * rnd() * 7; g.beginPath(); g.ellipse(rnd() * 256, rnd() * 256, r + 0.6, r * (0.5 + rnd()) + 0.6, rnd() * 3, 0, 7); g.fill(); }
  for (let i = 0; i < 26; i++) { g.globalAlpha = 0.1 + rnd() * 0.35; g.fillRect(rnd() * 256, rnd() * 120, 1 + rnd() * 5, 60 + rnd() * 190); }
  g.globalAlpha = 1;
}
function stripeTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, 256, 256);
  g.globalCompositeOperation = "destination-out"; weather(g, 5);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.set(9, 1); t.anisotropy = 4;
  return t;
}
function letterTexture(ch) {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#fff"; g.font = "900 250px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "alphabetic";
  g.fillText(ch, 128, 218);
  // a stencil's bridges
  g.globalCompositeOperation = "destination-out"; g.fillRect(122, 0, 12, 256);
  weather(g, ch.charCodeAt(0));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function paintSectors() {
  const paint = (o) => new THREE.MeshLambertMaterial(Object.assign({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, o));
  const worn = stripeTexture();
  SECTORS.forEach(([ch, color], q) => {
    const g = new THREE.Group();
    const letter = paint({ color, map: letterTexture(ch), opacity: 0.8 }), stripe = paint({ color, map: worn, opacity: 0.7 });
    const put = (w, h, m, x, y, z, ry) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); p.position.set(x, y, z); p.rotation.y = ry; p.receiveShadow = true; g.add(p); };
    // the quarter's two walls, seen from inside
    put(60.4, 0.7, stripe, 30.2, 15.6, 61.98, Math.PI); put(60.4, 0.7, stripe, 61.98, 15.6, 30.2, -Math.PI / 2);
    put(60.4, 0.18, stripe, 30.2, 14.9, 61.98, Math.PI); put(60.4, 0.18, stripe, 61.98, 14.9, 30.2, -Math.PI / 2);
    put(9, 9, letter, 24, 7.6, 61.98, Math.PI); put(9, 9, letter, 61.98, 9.6, 14, -Math.PI / 2);
    g.rotation.y = -q * Math.PI / 2;
    scene.add(g);
  });
}
/* Safety paint round the lip of everything that hangs in the air, so from above you see where your footing
   ends. Yellow once; by now there are gaps in it. */
const inside = (b, p) => [0, 1, 2].every((k) => p[k] >= b.min[k] && p[k] <= b.max[k]) &&
  b.faces.every((f) => { const v = b.verts[f.idx[0]]; return f.n[0] * (p[0] - v[0]) + f.n[1] * (p[1] - v[1]) + f.n[2] * (p[2] - v[2]) <= 0; });
const LIT = { bridge: 0xa98a35, halo: 0xb0903a, kite: 0xa98a35, canopy: 0x9c8440 };
function paintEdges(W) {
  const pos = [], col = [], c = new THREE.Color();
  for (const b of W.brushes) {
    if (!LIT[b.kind]) continue;
    c.setHex(LIT[b.kind]);
    for (const f of b.faces) {
      if (f.n[1] < 0.6) continue;
      const vs = f.idx.map((i) => b.verts[i]), mid = [0, 1, 2].map((k) => vs.reduce((t, v) => t + v[k], 0) / vs.length);
      vs.forEach((a, i) => {
        const e = vs[(i + 1) % vs.length], o = 0.012;
        const d = [e[0] - a[0], e[1] - a[1], e[2] - a[2]], L = Math.hypot(...d);
        // inwards along the face: the normal crossed with the edge, turned to the middle
        let n = [f.n[1] * d[2] - f.n[2] * d[1], f.n[2] * d[0] - f.n[0] * d[2], f.n[0] * d[1] - f.n[1] * d[0]].map((v) => v / L);
        if (n[0] * (mid[0] - a[0]) + n[1] * (mid[1] - a[1]) + n[2] * (mid[2] - a[2]) < 0) n = n.map((v) => -v);
        const at = (p, k) => [0, 1, 2].map((j) => p[j] + n[j] * k + f.n[j] * o);
        // half a metre at a time, leaving out what butts against another slab: that is a seam, not a lip
        const N = Math.max(1, Math.round(L * 2)), on = (k) => [0, 1, 2].map((j) => a[j] + d[j] * k / N);
        for (let i0 = 0; i0 < N; i0++) {
          if (Math.abs(Math.sin(a[0] * 12.9 + a[2] * 78.2 + a[1] + i * 37.7 + i0 * 4.1) * 43758.5) % 1 < 0.22) continue;      // worn away here
          const m = on(i0 + 0.5), out = [0, 1, 2].map((j) => m[j] - n[j] * 0.05 - f.n[j] * 0.05);
          if (W.brushes.some((o2) => o2 !== b && inside(o2, out))) continue;
          const q = [at(on(i0), 0.05), at(on(i0 + 1), 0.05), at(on(i0 + 1), 0.13), at(on(i0), 0.13)];
          for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...q[k]); col.push(c.r, c.g, c.b); }
        }
      });
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const lip = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  lip.receiveShadow = true;
  scene.add(lip);
}

let mapGroup = null;
const pads = [];
const geometry = (B) => {
  const g = new THREE.BufferGeometry();
  for (const [name, k, n] of [["position", "pos", 3], ["normal", "nor", 3], ["uv", "uv", 2], ["color", "col", 3]]) if (B[k]) g.setAttribute(name, new THREE.BufferAttribute(B[k] instanceof Float32Array ? B[k] : new Float32Array(B[k]), n));
  return g;
};
/* The face of a jump pad: a dark steel plate with the way up painted on it in light. */
function padTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#000"; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = "#fff"; g.lineWidth = 9; g.lineJoin = "round";
  g.strokeRect(16, 16, 224, 224);
  g.lineWidth = 7; g.beginPath(); g.arc(128, 128, 84, 0, 7); g.stroke();
  g.lineWidth = 15;
  for (const y of [98, 132, 166]) { g.beginPath(); g.moveTo(92, y + 18); g.lineTo(128, y - 14); g.lineTo(164, y + 18); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
/* The floor and the pads are drawn from their brushes; everything else is a real thing (structures.js) made of
   something (materials.js), standing exactly where its brush does. */
let plan = null;
const CLEAR = new Set(["glass", "grating", "mesh", "room"]);
const outfit = (name, low) => arenaMaterial(name, low, (mat) => grounded(mat, plan));
export function buildArena() {
  if (mapGroup) return;
  const W = world();
  mapGroup = new THREE.Group();
  plan = planShade(W);
  const add = (geo, full, cheap, casts) => {
    const mesh = new THREE.Mesh(geo, tier === "low" ? cheap() : full());
    mesh.userData.mats = { full, cheap };       // made when a tier first wants them, so a phone never loads both
    mesh.receiveShadow = true; mesh.castShadow = casts;
    mapGroup.add(mesh);
    return mesh;
  };
  const floor = { pos: [], nor: [], uv: [], col: [] }, pad = { pos: [], nor: [], uv: [] };
  const tint = new THREE.Color(KINDS.floor.color);
  for (const b of W.brushes) {
    if (b.kind !== "floor" && b.kind !== "pad") continue;
    if (b.kind === "pad") pads.push(new THREE.Vector3((b.min[0] + b.max[0]) / 2, b.max[1], (b.min[2] + b.max[2]) / 2));
    for (const f of b.faces) {
      if (f.n[1] < -0.9 || (b.kind === "floor" && f.n[1] < 0.9)) continue;            // sides and undersides nobody sees
      const vs = f.idx.map((i) => b.verts[i]);
      for (let i = 1; i < vs.length - 1; i++) for (const v of [vs[0], vs[i], vs[i + 1]]) {
        const B = b.kind === "pad" ? pad : floor;
        B.pos.push(v[0], v[1], v[2]); B.nor.push(f.n[0], f.n[1], f.n[2]);
        if (B === floor) { B.uv.push(v[0] / 4, v[2] / 4); B.col.push(tint.r, tint.g, tint.b); }
        else B.uv.push(...(f.n[1] > 0.9 ? [(v[0] - b.min[0]) / (b.max[0] - b.min[0]), (v[2] - b.min[2]) / (b.max[2] - b.min[2])] : [0.02, 0.02]));
      }
    }
  }
  const wet = wetTexture(), s = groundSurface(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  let full = null, cheap = null;
  add(geometry(floor),
    () => full || (full = grounded(new THREE.MeshStandardMaterial({ map: s.map, normalMap: s.normalMap, normalScale: new THREE.Vector2(0.8, 0.8), roughnessMap: s.roughnessMap, vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 0.25 }), plan, s.detail, wet)),
    () => cheap || (cheap = grounded(new THREE.MeshLambertMaterial({ map: s.map, vertexColors: true }), plan, s.detail, wet)), false);
  initWater(scene, { wet, plan, waves: s.detail, sky: SKY, sunDir: SUN_DIR, fog: scene.fog, burst, puff });
  initTorrent(scene, { sky: SKY, sunDir: SUN_DIR, fog: scene.fog, waves: s.detail });
  const { buckets } = buildStructures(W);
  // what you can see through lets the light through too; its frames are in the steel, and those do cast
  for (const k in buckets) {
    const mesh = add(geometry(buckets[k]), () => outfit(k, false), () => outfit(k, true), !CLEAR.has(k));
    if (k === "grating" || k === "mesh") openShadow(mesh);           // bars of light, too coarse to crawl
    if (CLEAR.has(k) && k !== "room") mesh.renderOrder = 3;           // after the water, which can be seen through them
  }
  initRuin(scene, { material: (n) => outfit(n, tier === "low"), sunDir: SUN_DIR });
  ruinTier(tier === "low", tier !== "low");
  initPlants(scene, W, { sunDir: SUN_DIR, buckets });
  loadMaterials(renderer);
  const lit = padTexture();
  mapGroup.add(new THREE.Mesh(geometry(pad), new THREE.MeshStandardMaterial({ color: 0x2b3233, emissive: 0x3dff8e, emissiveMap: lit, emissiveIntensity: 1.1, roughness: 0.55, metalness: 0.5 })));
  scene.add(mapGroup);
  paintSectors();
  paintEdges(W);
  scene.add(hazardFrames(W.brushes));
  // a ring of light rising off every jump pad, so they read from across the map
  for (const p of pads) {
    for (let k = 0; k < 2; k++) {
      const r = new THREE.Mesh(ringGeo, ringMat.clone());
      r.rotation.x = -Math.PI / 2; r.position.copy(p); r.userData.k = k * 0.5; r.userData.y0 = p.y;
      scene.add(r); padRings.push(r);
    }
  }
}
const ringGeo = new THREE.RingGeometry(1.15, 1.45, 40);
const ringMat = new THREE.MeshBasicMaterial({ color: 0x5dffa0, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true });
const padRings = [];
function updatePads(t) {
  for (const r of padRings) {
    const k = ((t * 0.7 + r.userData.k) % 1);
    r.position.y = r.userData.y0 + 0.05 + k * 2.4;
    r.scale.setScalar(1 - k * 0.35);
    r.material.opacity = (1 - k) * 0.55;
  }
}

/* ---------------------------------------------------------------
   Tracers, sparks, holes, rounds in flight
   --------------------------------------------------------------- */
const cyl = new THREE.CylinderGeometry(1, 1, 1, 6, 1);
const UP = new THREE.Vector3(0, 1, 0);
const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3(), vD = new THREE.Vector3(), qTmp = new THREE.Quaternion(), sTmp = new THREE.Vector3();
function segment(m, a, b, r) {
  vD.subVectors(b, a);
  const len = vD.length() || 0.001;
  qTmp.setFromUnitVectors(UP, vD.multiplyScalar(1 / len));
  sTmp.set(r, len, r);
  vA.addVectors(a, b).multiplyScalar(0.5);
  m.matrix.compose(vA, qTmp, sTmp);
}
const TRACERS = [];
const tracerMat = new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
for (let i = 0; i < 40; i++) { const m = new THREE.Mesh(cyl, tracerMat.clone()); m.visible = false; m.matrixAutoUpdate = false; m.frustumCulled = false; scene.add(m); TRACERS.push({ m, t: 0 }); }
let tracerI = 0;
const muzzleTmp = new THREE.Vector3();
/** A tracer from `from` to `to`. Yours start at your gun's muzzle as your screen shows it; anybody else's at theirs. */
export function tracer(from, to, color, mine, who) {
  const T = TRACERS[tracerI++ % TRACERS.length];
  if (mine && muzzleWorld(camera, muzzleTmp)) vB.copy(muzzleTmp);
  else if (!mine && who != null && muzzleOf(who, muzzleTmp)) vB.copy(muzzleTmp);
  else vB.set(from[0], from[1], from[2]);
  segment(T.m, vB, vC.set(to[0], to[1], to[2]), 0.01);
  T.m.material.color.setHex(color || 0xffd98a);
  T.m.visible = true; T.t = 0.08;
  if (mine) { muzzleLight.position.copy(camera.position); muzzleLight.intensity = 14; }
}
/* Sparks: each a streak, drawn as long as it is fast, so a burst reads as something thrown and not as confetti. One
   draw for all of them: a square per spark, stretched on the screen along the way it is going. */
const SPARKS = 520;
const sparkGeo = new THREE.InstancedBufferGeometry();
sparkGeo.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
sparkGeo.setIndex([0, 1, 2, 0, 2, 3]); sparkGeo.instanceCount = SPARKS;
const sparkPos = new Float32Array(SPARKS * 3), sparkCol = new Float32Array(SPARKS * 3), sparkVel = new Float32Array(SPARKS * 3);
const sparkLife = new Float32Array(SPARKS), sparkFull = new Float32Array(SPARKS).fill(1), sparkK = new Float32Array(SPARKS);
for (const [n, d, k] of [["at", sparkPos, 3], ["vel", sparkVel, 3], ["col", sparkCol, 3], ["k", sparkK, 1]]) sparkGeo.setAttribute(n, new THREE.InstancedBufferAttribute(d, k).setUsage(THREE.DynamicDrawUsage));
const sparks = new THREE.Mesh(sparkGeo, new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `attribute vec3 at, vel, col; attribute float k; varying vec3 vC; varying vec2 q;
    void main() {
      if (k <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      vec4 a = viewMatrix * vec4(at, 1.0), b = viewMatrix * vec4(at - vel * 0.026, 1.0);
      vec2 d = a.xy - b.xy; float l = length(d); d = l > 1e-4 ? d / l : vec2(0.0, 1.0);
      float w = max(0.011 * (0.35 + 0.65 * k), -a.z * 0.0011);
      vec4 p = position.y > 0.5 ? a : b; p.xy += (vec2(-d.y, d.x) * position.x + d * (position.y * 2.0 - 1.0)) * w;
      vC = col * min(1.0, k * 2.2); q = vec2(position.x, position.y); gl_Position = projectionMatrix * p;
    }`,
  fragmentShader: `varying vec3 vC; varying vec2 q;
    void main() { float a = (1.0 - q.x * q.x) * q.y; gl_FragColor = vec4((vC + a * a * 0.35) * 2.4, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.rgb *= a;
    }`
}));
sparks.frustumCulled = false; sparks.renderOrder = 4;
scene.add(sparks);
let sparkI = 0;
const sparkC = new THREE.Color();
/** n sparks at up to `speed`. Give a direction and they leave that way in a cone; `life` stretches how long they last. */
export function burst(x, y, z, n, color, speed, nx, ny, nz, life) {
  const c = sparkC.set(color || 0xffd070), aimed = !!(nx || ny || nz);
  for (let k = 0; k < n; k++) {
    const i = sparkI++ % SPARKS, r = Math.random;
    const s = (speed || 4) * (0.3 + r());
    let vx = (r() - 0.5) * s, vy = r() * s, vz = (r() - 0.5) * s;
    if (aimed) { vx = vx * 1.1 + nx * s * 0.65; vy = (vy - s * 0.5) * 1.1 + ny * s * 0.65; vz = vz * 1.1 + nz * s * 0.65; }
    sparkPos[i * 3] = x; sparkPos[i * 3 + 1] = y; sparkPos[i * 3 + 2] = z;
    sparkVel[i * 3] = vx; sparkVel[i * 3 + 1] = vy; sparkVel[i * 3 + 2] = vz;
    const v = 0.7 + r() * 0.5;
    sparkCol[i * 3] = c.r * v; sparkCol[i * 3 + 1] = c.g * v; sparkCol[i * 3 + 2] = c.b * v;
    sparkLife[i] = sparkFull[i] = (0.25 + r() * 0.35) * (life || 1);
  }
}
/* Puffs: dust off a wall, a red mist off a body. Soft sprites that grow and fade. */
const puffTex = smokeTexture();
const PUFFS = [];
for (let i = 0; i < 96; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; scene.add(s); PUFFS.push({ s, t: 0, life: 1, grow: 1, vy: 0 }); }
let puffI = 0;
/** A puff of dust or smoke; (vx, vz) blows it along the ground, slowing. */
export function puff(x, y, z, color, size, life, vx, vz) {
  const P = PUFFS[puffI++ % PUFFS.length];
  P.s.position.set(x, y, z); P.s.material.color.setHex(color); P.s.visible = true;
  P.t = 0; P.life = life || 0.5; P.size = size || 0.4; P.vy = 0.4; P.vx = vx || 0; P.vz = vz || 0; P.spin = (Math.random() - 0.5) * 1.6;
  P.s.material.rotation = Math.random() * 6.28;
}
/* Holes where shots meet walls: a pool of small dark discs laid on the surface. */
const holeTex = (() => {
  const c = document.createElement("canvas"); c.width = c.height = 32;
  const g = c.getContext("2d"), r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, "rgba(8,8,10,1)"); r.addColorStop(0.35, "rgba(20,20,24,0.95)"); r.addColorStop(0.55, "rgba(40,40,46,0.5)"); r.addColorStop(1, "rgba(60,60,66,0)");
  g.fillStyle = r; g.fillRect(0, 0, 32, 32);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
const HOLES = [];
const holeMat = new THREE.MeshBasicMaterial({ map: holeTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
const holeGeo = new THREE.PlaneGeometry(0.11, 0.11);
for (let i = 0; i < 90; i++) { const m = new THREE.Mesh(holeGeo, holeMat.clone()); m.visible = false; scene.add(m); HOLES.push({ m, t: 0 }); }
let holeI = 0;
const nTmp = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
export function hole(x, y, z, nx, ny, nz) {
  if (!(nx || ny || nz)) return;
  const H = HOLES[holeI++ % HOLES.length];
  nTmp.set(nx, ny, nz).normalize();
  H.m.position.set(x, y, z).addScaledVector(nTmp, 0.005);
  H.m.quaternion.setFromUnitVectors(Z, nTmp);
  H.m.rotateZ(Math.random() * 6.28);
  H.m.scale.setScalar(0.7 + Math.random() * 0.6);
  H.m.visible = true; H.t = 12; H.m.material.opacity = 1;
}
function updateEffects(dt) {
  for (const T of TRACERS) if (T.m.visible) { T.t -= dt; T.m.material.opacity = Math.max(0, T.t / 0.08) * 0.85; if (T.t <= 0) T.m.visible = false; }
  for (let i = 0; i < SPARKS; i++) {
    if (sparkLife[i] <= 0) { sparkK[i] = 0; continue; }
    sparkLife[i] -= dt; sparkK[i] = Math.max(0, sparkLife[i] / sparkFull[i]);
    sparkVel[i * 3 + 1] -= 12 * dt;
    sparkPos[i * 3] += sparkVel[i * 3] * dt; sparkPos[i * 3 + 1] += sparkVel[i * 3 + 1] * dt; sparkPos[i * 3 + 2] += sparkVel[i * 3 + 2] * dt;
  }
  for (const n of ["at", "vel", "col", "k"]) sparkGeo.attributes[n].needsUpdate = true;
  for (const P of PUFFS) {
    if (!P.s.visible) continue;
    P.t += dt;
    const k = P.t / P.life;
    if (k >= 1) { P.s.visible = false; continue; }
    P.s.scale.setScalar(P.size * (0.5 + k * 1.2));
    const slow = Math.exp(-3.5 * dt);
    P.vx *= slow; P.vz *= slow;
    P.s.position.x += P.vx * dt; P.s.position.y += P.vy * dt; P.s.position.z += P.vz * dt;
    P.s.material.rotation += P.spin * dt;
    P.s.material.opacity = (1 - k) * 0.7;
  }
  for (const H of HOLES) if (H.m.visible) { H.t -= dt; if (H.t < 2) H.m.material.opacity = Math.max(0, H.t / 2); if (H.t <= 0) H.m.visible = false; }
  muzzleLight.intensity = Math.max(0, muzzleLight.intensity - dt * 220);
}
const rounds = [];
const roundMat = new THREE.MeshBasicMaterial({ color: 0xfff1c0, fog: false });
// a cannonball: dark iron with a hot glow at its fuse, trailing smoke
const ballMat = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.45, metalness: 0.7, emissive: 0xff5a1a, emissiveIntensity: 0.25 });
const sph = new THREE.SphereGeometry(1, 8, 6);
let trailAcc = 0;
/* Ropes: a grapple's line from the hand to its hook, and the hook. Yours leaves your gun hand's launcher
   as your screen shows it; anybody else's, their left hand. */
const ropeMat = new THREE.MeshBasicMaterial({ color: 0x1b1f26, fog: true });
const hookMat = new THREE.MeshStandardMaterial({ color: 0x9aa4b2, roughness: 0.35, metalness: 0.8 });
const hookGeo = new THREE.ConeGeometry(0.07, 0.2, 6);
const ropes = [];
const ropeA = new THREE.Vector3(), ropeB = new THREE.Vector3();
function updateRopes() {
  let n = 0;
  for (const a of S.actors) {
    const b = a.body;
    if (!a.alive || b.hook === HOOK.IDLE || !a.heard) continue;
    const mine = a === S.me && !(S.hackView && S.hackView.thirdPerson);
    if (!(mine && hookHandWorld(camera, ropeA))) {
      const i = 7 * 3;           // l_hand
      ropeA.set(a.bones[i], a.bones[i + 1], a.bones[i + 2]);
    }
    ropeB.set(b.hx, b.hy, b.hz);
    if (ropes.length <= n) {
      const line = new THREE.Mesh(cyl, ropeMat); line.matrixAutoUpdate = false; line.frustumCulled = false;
      const head = new THREE.Mesh(hookGeo, hookMat);
      scene.add(line); scene.add(head);
      ropes.push({ line, head });
    }
    const R = ropes[n++];
    segment(R.line, ropeA, ropeB, mine ? 0.008 : 0.012);
    R.line.visible = true; R.head.visible = true;
    R.head.position.copy(ropeB);
    R.head.quaternion.setFromUnitVectors(UP, vD.subVectors(ropeB, ropeA).normalize());
  }
  for (let i = n; i < ropes.length; i++) { ropes[i].line.visible = false; ropes[i].head.visible = false; }
}
function updateRounds(dt) {
  while (rounds.length < S.projectiles.length) { const m = new THREE.Mesh(sph, roundMat); m.scale.setScalar(0.05); scene.add(m); rounds.push(m); }
  trailAcc += dt;
  const trail = trailAcc > 0.03;
  if (trail) trailAcc = 0;
  rounds.forEach((m, i) => {
    const p = S.projectiles[i];
    m.visible = !!p;
    if (!p) return;
    m.position.set(p.x, p.y, p.z);
    const ball = p.gun === "cannon";
    m.material = ball ? ballMat : roundMat;
    m.scale.setScalar(ball ? 0.16 : 0.05);
    if (ball && trail) puff(p.x, p.y, p.z, 0x6c6660, 0.35, 0.7);
  });
}

/* ---------------------------------------------------------------
   The camera
   --------------------------------------------------------------- */
const cam = { punch: 0, dip: 0, dipV: 0, fovAdd: 0, slide: 0, slideKick: 0, spec: null, specYaw: 0, specPitch: 0, shakeX: 0, shakeY: 0, trauma: 0, roll: 0, ride: 0 };
/* A landing: the eye drops and springs back, overshooting a little, the harder the landing the deeper. */
export function landDip(v) { cam.dipV += Math.min(3.2, v * 0.16); }
export function punch(p) { cam.punch += p; }
/** Shake the view, 0..1: a blast near you, a heavy hit. It adds up and dies away by itself. */
export function shake(k) { cam.trauma = Math.min(1, cam.trauma + k); }
/** A horizontal field of view, as Source measures it, for this screen's shape. */
function vfov(hdeg) {
  const aspect = Math.max(1.25, camera.aspect);
  return 2 * Math.atan(Math.tan(hdeg * Math.PI / 360) / aspect) * 180 / Math.PI;
}
/*
 * Dead, the camera is a spectator's and nothing of the life just lost: no
 * scope, no zoom, no lean from a slide, no widening — it sits behind
 * whoever got you (or above where you fell), level-ish whatever their own
 * aim is doing, and eases there rather than snapping.
 */
function placeCamera(alpha, dt) {
  const a = S.me;
  if (!a) return;
  const hv = S.hackView || {};
  if (!a.alive) { spectate(a, alpha, dt); return; }
  cam.spec = null;
  const p = renderPos(a, alpha);
  const b = a.body, A = a.arms, g = gunOf(A);
  // how the eye is carried: the run, the lean, the jolts, the glance down at a reload (camfx.js)
  const motion = save.settings.camMotion, F = camfx.stepFeel(dt, b, A.ads, hands6.v, hands6.busy, S.view.yaw, motion);
  // the landing spring: pushed down, pulled back up past level, settling
  cam.dipV += (-cam.dip * 160 - cam.dipV * 14) * dt;
  cam.dip = clamp(cam.dip + cam.dipV * dt, -0.08, 0.3);
  cam.punch = damp(cam.punch, 0, 12, dt);
  // trauma shake: squared, so a small knock barely moves and a blast at your feet rattles
  cam.trauma = Math.max(0, cam.trauma - dt * 1.4);
  const tr = cam.trauma * cam.trauma * Math.min(1, motion), tt = performance.now() / 1000;
  const tx = tr * (Math.sin(tt * 47) * 0.6 + Math.sin(tt * 31.7) * 0.4) * 0.05, ty = tr * (Math.sin(tt * 41.3 + 2) * 0.6 + Math.sin(tt * 27.1) * 0.4) * 0.05, trz = tr * Math.sin(tt * 37.9 + 4) * 0.06;
  // over a ledge: the head ducks towards the hands as you pull up, and comes back as you roll over
  const mk = mantleOf(b), mantleDip = mk > 0 ? Math.sin(mk * Math.PI) : 0;
  const eye = p[1] + b.eye - cam.dip * Math.min(1, motion) - mantleDip * 0.12;
  const hs = Math.hypot(b.vx, b.vz);
  const yaw = S.view.yaw, pitch = S.view.pitch;
  // a scope shakes while its bolt is worked: seen, never aimed — S.view, where the next shot goes, is untouched
  const bolt = boltOf(A);
  const shake = bolt > 0 && g && g.bolt ? (bolt < 0.12 ? 1 - bolt / 0.12 * 0.4 : Math.sin(Math.min(1, (bolt - 0.12) / 0.8) * Math.PI) * 0.6) * g.bolt * A.ads : 0;
  const t = performance.now() / 1000;
  cam.shakeX = shake * (Math.sin(t * 37) * 0.006 + Math.sin(t * 23) * 0.004);
  cam.shakeY = shake * (Math.sin(t * 31 + 1) * 0.006 + 0.004);
  // a wall ride leans you away from the wall it rides, the way a body against it would sit
  const r = [Math.cos(yaw), -Math.sin(yaw)];
  const rideSide = b.wallSlide ? (b.wsnx * r[0] + b.wsnz * r[1] < 0 ? 1 : -1) : 0;
  cam.ride = damp(cam.ride, rideSide, rideSide ? 9 : 5, dt);
  cam.roll = damp(cam.roll, mantleDip * 0.05, 8, dt);
  camera.rotation.set(pitch + cam.punch + cam.shakeY + ty - mantleDip * 0.16 + F.pitch, yaw + cam.shakeX + tx + F.yaw, cam.roll + cam.ride * 0.17 + trz + F.roll);
  if (hv.thirdPerson) {
    const f = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
    const T = camTrace(world(), p[0], eye, p[2], p[0] - f[0] * 3.2, eye - f[1] * 3.2 + 0.4, p[2] - f[2] * 3.2);
    camera.position.set(p[0] + (T.x - p[0]) * 0.92, eye + (T.y - eye) * 0.92, p[2] + (T.z - p[2]) * 0.92);
  } else camera.position.set(p[0] + r[0] * F.x + Math.sin(yaw) * F.z, eye + F.y, p[2] + r[1] * F.x + Math.cos(yaw) * F.z);
  const base = hv.fov || save.settings.fov;
  const zoom = zoomOf(A);
  cam.fovAdd = damp(cam.fovAdd, (b.sprinting ? 4 : 0) + clamp((hs - 8) * 0.7, 0, 12) + (b.lunge === LUNGE.DASH ? 6 : 0) + (b.wallSlide ? 4 : 0), 5, dt);
  // a slide widens the view by how fast it is going: quickly in, slowly back out, with a kick as it starts
  const slideWant = b.sliding ? clamp(3 + (hs - PM.slideStart) * 1.2, 3, 16) : 0;
  cam.slide = damp(cam.slide, slideWant, slideWant > cam.slide ? 10 : 3, dt);
  cam.slideKick = Math.max(0, cam.slideKick - dt * 3);
  const widen = save.settings.fovFx ? Math.min(24, cam.fovAdd + cam.slide + cam.slideKick * 5) + F.fov : 0;
  camera.fov = vfov((base + widen * (1 - A.ads)) / zoom);
  camera.updateProjectionMatrix();
  S.cam.x = camera.position.x; S.cam.y = camera.position.y; S.cam.z = camera.position.z;
  S.cam.yaw = yaw; S.cam.pitch = pitch; S.cam.fov = camera.fov;
  S.cam.zoom = zoom;
}
function spectate(a, alpha, dt) {
  const target = S.spectate && S.spectate.alive ? S.spectate : a;
  const p = renderPos(target, alpha), b = target.body;
  const fresh = cam.spec !== target;
  if (fresh) { cam.spec = target; cam.specYaw = target === a ? S.view.yaw : b.yaw; cam.specPitch = -0.25; cam.fovAdd = 0; cam.slide = 0; cam.slideKick = 0; cam.punch = 0; cam.dip = 0; cam.dipV = 0; cam.ride = 0; cam.roll = 0; camfx.reset(); }
  // their facing, softened, and a gentle look down at them: never their scope, never upside down
  if (target !== a) cam.specYaw += wrapA(b.yaw - cam.specYaw) * Math.min(1, dt * 3);
  cam.specPitch = damp(cam.specPitch, clamp(-0.22 - (b.pitch || 0) * 0.15, -0.45, -0.05), 3, dt);
  const yaw = cam.specYaw, pitch = cam.specPitch;
  const eye = p[1] + (target === a ? 1.2 : b.eye);
  const f = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
  const dist = target === a ? 4.5 : 3.6;
  const T = camTrace(world(), p[0], eye, p[2], p[0] - f[0] * dist, eye - f[1] * dist + 0.5, p[2] - f[2] * dist);
  const want = [p[0] + (T.x - p[0]) * 0.92, eye + (T.y - eye) * 0.92, p[2] + (T.z - p[2]) * 0.92];
  if (fresh) camera.position.set(want[0], want[1], want[2]);
  else camera.position.set(damp(camera.position.x, want[0], 10, dt), damp(camera.position.y, want[1], 10, dt), damp(camera.position.z, want[2], 10, dt));
  camera.rotation.set(pitch, yaw, 0);
  camera.fov = vfov(save.settings.fov);
  camera.updateProjectionMatrix();
  S.cam.x = camera.position.x; S.cam.y = camera.position.y; S.cam.z = camera.position.z;
  S.cam.yaw = yaw; S.cam.pitch = pitch; S.cam.fov = camera.fov;
  S.cam.zoom = 1;
}
const wrapA = (x) => Math.atan2(Math.sin(x), Math.cos(x));
const TT = newTrace();
function camTrace(W, x0, y0, z0, x1, y1, z1) { ray(W, x0, y0, z0, x1, y1, z1, TT); return TT; }

/* ---------------------------------------------------------------
   Projection, for tags, the hack overlay and the hack API
   --------------------------------------------------------------- */
const pv = new THREE.Vector3();
const vpm = new THREE.Matrix4();
export function worldToScreen(x, y, z, out) {
  out = out || {};
  pv.set(x, y, z).project(camera);
  const w = view.w, h = view.h;
  out.x = (pv.x * 0.5 + 0.5) * w; out.y = (-pv.y * 0.5 + 0.5) * h;
  out.behind = pv.z > 1 || pv.z < -1;
  out.visible = !out.behind && out.x >= 0 && out.x <= w && out.y >= 0 && out.y <= h;
  return out;
}
/** The view-projection matrix (column-major, as three.js stores it). */
export function viewProjection() {
  camera.updateMatrixWorld();
  vpm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  return Array.from(vpm.elements);
}

/* ---------------------------------------------------------------
   A frame
   --------------------------------------------------------------- */
let booted = false, clockT = 0, drawnAt = 1;
function boot() {
  booted = true;
  initFigures(scene);
  environments();
  loadModels();
  initArmory(renderer, vScene.environment);
  // a round that meets water throws it up, and leaves no hole to see
  const wet = (h) => { if (!h.world || !inWater(h.x, h.y, h.z)) return false; splash(h.x, h.z, 0.45, h.y); emit("splash", { body: h }, 0.4); return true; };
  on("tracer", (a, o, h) => { if (wet(h)) return; if (h.world && h.nx !== undefined) { hole(h.x, h.y, h.z, h.nx, h.ny, h.nz); puff(h.x + h.nx * 0.05, h.y + h.ny * 0.05, h.z + h.nz * 0.05, 0xb9b2a6, 0.35, 0.45); } else if (h.actor) bleed(h, o, 0.3, 0.35, 6); if (h.world && h.nx !== undefined) burst(h.x, h.y, h.z, 7, 0xffd070, 5, h.nx, h.ny, h.nz); });
  on("move", (a, ev) => { if (a === S.me && ev === "slide") cam.slideKick = 1; });
  on("impact", (p, h) => { if (wet(h)) return; if (h.world && h.nx !== undefined) hole(h.x, h.y, h.z, h.nx, h.ny, h.nz); if (h.actor) bleed(h, [h.x - p.vx, h.y - p.vy, h.z - p.vz], 0.6, 0.6, 10); else { puff(h.x, h.y, h.z, 0xb9b2a6, 0.6, 0.6); burst(h.x, h.y, h.z, 14, 0xffe0a0, 7, h.nx, h.ny, h.nz); } });
  initWorldFx(scene, { burst, puff, wet: inWater, posOf: (a) => renderPos(a, drawnAt) });
  // a blast shakes you the more the nearer it is; your own cannon kicks
  on("explosion", (e) => { if (e.y < 2 && inWater(e.x, 0, e.z)) splash(e.x, e.z, 1.5); const d = Math.hypot(e.x - camera.position.x, e.y - camera.position.y, e.z - camera.position.z); shake(clamp(1.15 - d / (e.r * 3.2), 0, 1) * 0.95); camfx.tear(1 - d / (e.r * 2.5)); });
  on("fired", (a, e) => { if (a !== S.me) return; camfx.shot(kickOf(e.gun)); if (e.gun === "cannon") shake(0.28); });
  on("move", (a, ev) => { if (a === S.me) camfx.moved(ev, a.body); });
  on("hurt", (b, dmg, by) => {
    if (b !== S.me) return;
    const src = S.actors.find((x) => x.id === by), dx = src ? src.body.x - b.body.x : 0, dz = src ? src.body.z - b.body.z : 0, l = Math.hypot(dx, dz) || 1, c = Math.cos(S.view.yaw), s = Math.sin(S.view.yaw);
    camfx.hurt(dmg, (dx * c - dz * s) / l, (-dx * s - dz * c) / l);
  });
  on("shieldBreak", (b) => { if (b === S.me) { camfx.shieldBroke(); shake(0.55); } });
  on("shieldUp", (a) => { if (a === S.me) camfx.shieldUp(); });
  on("medals", camfx.kill);
  on("spawn", (a) => { if (a === S.me) camfx.reset(); });
}
/* A round meets a body: its shield lights and nothing is spilt, or it goes in, and out the far side. */
function bleed(h, from, size, life, n) {
  const dx = h.x - from[0], dy = h.y - from[1], dz = h.z - from[2], l = Math.hypot(dx, dy, dz) || 1;
  if (shieldHit(h.actor, h.x, h.y, h.z, dx / l, dy / l, dz / l)) return;
  puff(h.x, h.y, h.z, 0xb3202a, size, life);
  burst(h.x, h.y, h.z, n, 0xff3a3a, 4, dx / l, dy / l + 0.2, dz / l);
}
/* The world, onto the screen: the water's mirror first, then the arena, through the high tier's air if it is on.
   A frame that draws the whole arena's shadows leaves the bodies out: they move, and that map does not. */
function drawWorld() {
  if (shadowsOn) {
    lamps.follow(camera);
    if (lamps.baking()) hideFigures();
  }
  renderMirror(renderer, scene, camera);
  if (post) { post.render(scene, camera, lamps, clockT, S.mode === "play" ? camfx.feel.warp * Math.min(1, save.settings.camMotion) : 0); return; }
  renderer.clear();
  renderer.render(scene, camera);
}
/** Something solid was added to the arena after it was built: draw its shadows in with the rest. */
export function rebakeShadows() { lamps.bake(); }
export function frame(alpha, dt) {
  if (!booted) boot();
  watchFrameRate(dt);
  clockT += dt;
  if (!mapGroup) buildArena();
  drawnAt = alpha;
  stepArmory();
  placeCamera(alpha, dt);
  syncFigures(alpha, dt);
  updateViewmodel(dt, camera.aspect, S.cam.zoom || 1);
  updateEffects(dt);
  updateRounds(dt);
  updateRopes();
  updateWorldFx(dt, alpha, camera);
  updatePads(clockT);
  updateWater(dt);
  updatePlants(dt, camera);
  sky.position.copy(camera.position);
  sky.material.uniforms.time.value = clockT;
  drawWorld();
  if (vmVisible) {
    renderer.clearDepth();
    renderer.render(vScene, vCam);
  }
  S.cam.scoped = vmScoped;
  // the picture, while it is still in the drawing buffer: a flashbang burns it into your eyes (fx.js)
  screenfx.afterRender(canvas, dt, camera);
}
/** Behind the menus: the fighter in the arena (stage.js), or a slow orbit over it if their body never came. */
export function idle(t, dt, screen) {
  if (!booted) boot();
  if (!mapGroup) buildArena();
  clockT += dt;
  stepArmory();
  if (hasHuman()) {
    stage.shoot(camera, screen, t, dt);
    syncFigures(1, dt, [stage.fighter()]);
  } else {
    const r = 54;            // inside the gutted storeys, under what is left of the roof
    camera.position.set(Math.sin(t * 0.05) * r, 22, Math.cos(t * 0.05) * r);
    camera.rotation.set(-0.2, t * 0.05, 0);
    camera.fov = vfov(90); camera.updateProjectionMatrix();
    hideFigures();
  }
  for (const R of ropes) { R.line.visible = false; R.head.visible = false; }
  updateEffects(dt);
  updateWorldFx(dt, 1, camera);
  updatePads(clockT);
  updateWater(dt);
  updatePlants(dt, camera);
  sky.position.copy(camera.position);
  sky.material.uniforms.time.value = clockT;
  drawWorld();
}
