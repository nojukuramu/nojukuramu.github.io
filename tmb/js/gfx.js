/* gfx.js — the canvas, the sun, and every step between a potato and a palace.
 *
 * Presets set all the dials; any dial moved by hand makes it "custom". The dials are read here and by the
 * terrain, the grass, the water and the spells through `Q`, and changed ones take effect at once.
 *
 * The bright-parts-and-rays pipeline follows Hacks' post.js in outline (an antialiased half-float picture,
 * a bright pass, softening down a chain, rays dragged from the sun) and is smaller: no air pass — paint.js
 * mixes the air into every surface — and three octaves of glow, because magic should bloom. */

import * as THREE from "three";
import { U, retune } from "./paint.js"; import * as lod from "./lod.js"; import * as cull from "./cull.js";
import { S, emit } from "./state.js";
import { save } from "./save.js";
import { clamp } from "./util.js"; import { EASU, RCAS, CAS, RATIO } from "./fsr.js"; import { TAA, JITTER, BODIES } from "./taa.js"; import { TEXU } from "./surfaces.js";

/* id, label, choices [value, label], and the value in each preset: Potato, Low, Medium, High, Ultra */
export const DIALS = [
  { id: "steady", label: "Steady frame rate", kind: "flag", at: [1, 1, 1, 1, 0] },
  { id: "vsync", label: "V-Sync (even pacing)", kind: "flag", at: [1, 1, 1, 1, 1] },
  { id: "scale", label: "Render scale", kind: "range", min: 0.35, max: 2, step: 0.05, at: [0.6, 0.85, 1, 1, 1.25] },
  { id: "fsr", label: "Upscaling", kind: "pick", opts: [[0, "Off"], [5, "Full size, sharpened"], [1, "Finest"], [2, "Quality"], [3, "Balanced"], [4, "Performance"]], at: [0, 0, 0, 0, 0] },
  { id: "upby", label: "Upscaling by", kind: "pick", opts: [[0, "FSR 1"], [1, "CAS"]], at: [0, 0, 0, 0, 0] },
  { id: "sharp", label: "Upscaling sharpness", kind: "range", min: 0, max: 1, step: 0.1, at: [0.5, 0.5, 0.5, 0.5, 0.5] },
  { id: "self", label: "Your figure", kind: "pick", opts: [[0, "As the world"], [1, "Sharper"], [2, "Finest"]], at: [0, 1, 1, 2, 2] },
  { id: "view", label: "View distance", kind: "pick", opts: [[0, "Near"], [1, "Short"], [2, "Medium"], [3, "Far"], [4, "To the sea"]], at: [0, 1, 2, 3, 4] },
  { id: "detail", label: "Near detail", kind: "pick", opts: [[2, "Low"], [3, "Medium"], [4, "High"], [5, "Highest"]], at: [2, 2, 3, 3, 4] },
  { id: "shadow", label: "Shadows", kind: "pick", opts: [[0, "Off"], [1024, "Low"], [2048, "Medium"], [3072, "High"], [4096, "Highest"]], at: [0, 1024, 2048, 2048, 4096] },
  { id: "tex", label: "Surfaces", kind: "pick", opts: [[256, "Small"], [512, "Full"]], at: [256, 256, 512, 512, 512] },
  { id: "paint", label: "Paint", kind: "pick", opts: [[0, "Simple"], [1, "Full"]], at: [0, 0, 1, 1, 1] },
  { id: "relief", label: "Surface relief", kind: "flag", at: [0, 0, 1, 1, 1] },
  { id: "pbr", label: "Materials (PBR)", kind: "flag", at: [0, 0, 1, 1, 1] },
  { id: "grass", label: "Grass", kind: "pick", opts: [[0, "Off"], [0.12, "Tufts"], [0.3, "Sparse"], [0.6, "Medium"], [1, "Thick"], [1.7, "Meadow"], [2.4, "Sea of grass"]], at: [0.12, 0.3, 0.6, 1, 1.7] },
  { id: "grassWind", label: "Grass wind waves", kind: "flag", at: [0, 1, 1, 1, 1] },
  { id: "post", label: "Glow and film", kind: "pick", opts: [[0, "Off"], [1, "Glow"], [2, "Glow and sun rays"]], at: [0, 0, 1, 2, 2] },
  { id: "vignette", label: "Vignette", kind: "flag", at: [0, 1, 1, 1, 1] },
  { id: "grade", label: "Colour grade", kind: "pick", opts: [[7, "Open sky"], [4, "Fantasy"], [5, "Faded legend"], [6, "Vivid"], [1, "Living"], [2, "Storybook"], [3, "Dramatic"], [0, "Plain film"]], at: [7, 7, 7, 7, 7] },
  { id: "edges", label: "Ink edges in the world", kind: "flag", at: [0, 0, 0, 0, 0] },
  { id: "brush", label: "Painted look", kind: "pick", opts: [[0, "Off"], [1, "Light"], [2, "Heavy"]], at: [0, 0, 0, 0, 0] },
  { id: "aa", label: "Smooth edges", kind: "pick", opts: [[0, "Off"], [1, "Quick"], [2, "2x"], [4, "4x"], [8, "8x"], [3, "Over time (TAA)"]], at: [0, 1, 2, 4, 4] },
  { id: "nook", label: "Soft corners", kind: "pick", opts: [[0, "Off"], [1, "On"], [2, "Fine"]], at: [0, 0, 0, 1, 2] },
  { id: "shafts", label: "Light in the air", kind: "pick", opts: [[0, "Off"], [1, "On"], [2, "Fine"]], at: [0, 0, 1, 1, 2] },
  { id: "water", label: "Water", kind: "pick", opts: [[0, "Plain"], [1, "Waves"], [2, "Waves and depth"], [3, "Mirror"]], at: [0, 1, 2, 3, 3] },
  { id: "folk", label: "People and beasts", kind: "pick", opts: [[0, "Simple"], [1, "Medium"], [2, "Fine"], [3, "Finest"]], at: [0, 0, 1, 2, 3] },
  { id: "ink", label: "Ink outlines", kind: "flag", at: [0, 1, 1, 1, 1] },
  { id: "motes", label: "Spell particles", kind: "pick", opts: [[0.25, "Few"], [0.5, "Some"], [1, "All"], [1.6, "More"]], at: [0.25, 0.5, 1, 1, 1.6] },
  { id: "lamps", label: "Spell lights", kind: "pick", opts: [[0, "Off"], [2, "Two"], [4, "Four"], [6, "Six"]], at: [0, 0, 2, 4, 6] },
  { id: "air", label: "Things in the air", kind: "pick", opts: [[0, "Off"], [0.2, "Few"], [0.5, "Some"], [1, "Plenty"], [1.6, "Thick"]], at: [0.2, 0.5, 1, 1, 1.6] },
  { id: "life", label: "Birds and beasts", kind: "pick", opts: [[0.4, "Few"], [0.7, "Some"], [1, "All"]], at: [0.4, 0.7, 1, 1, 1] },
  { id: "clouds", label: "Clouds", kind: "pick", opts: [[0, "Off"], [1, "Plain"], [2, "Towering"], [3, "Mountains"]], at: [0, 1, 2, 2, 3] },
  { id: "fps", label: "Frame cap", kind: "pick", opts: [[30, "30"], [60, "60"], [120, "120"], [0, "None"]], at: [30, 60, 0, 0, 0] }
];
/** A small screen in a hand: what is far off is smaller there, and can be simpler sooner. */
export const PHONE = matchMedia("(pointer: coarse)").matches;
export const PRESETS = ["Potato", "Low", "Medium", "High", "Ultra"];
export const Q = {};
export const presetOf = (i) => Object.fromEntries(DIALS.map((d) => [d.id, d.at[i]]));
const VIEW = [260, 480, 850, 1500, 2700];
export const viewFar = () => VIEW[Q.view];

/* The grade that moves: slope, lift and colour, eased between the hour and the realm by sky.js. It is laid on after the
   film, in the last pass, so it needs that pass; without it the film's own grade stands. */
export const GRADE = { gain: new THREE.Vector3(1, 1, 1), lift: new THREE.Vector3(0, 0, 0), sat: 1, con: 0, bloom: 1, rays: 1, edge: new THREE.Vector4(0, 0, 0, 0) };   // edge: a colour for the rim of the picture, and how far it closes in
/** What hangs in the air for light to show up in: for the sun or the moon, and for lamps (sky.js); and the nearest lamps, spells first (magicfx.js): where, how bright, what colour. */
export const VEIL = { sun: 0, lamp: 0 }, HALOS = Array.from({ length: 10 }, () => ({ at: new THREE.Vector4(), c: new THREE.Color() }));
/* How much of it, extra colour, extra contrast | and the look over it (paint.js, LOOK): shade's tint, light's tint, [leaf green, hush, lifted black], and
   how much of the softening glow a cel is given under the camera (the diffusion filter), and, for the one that has it, that it wants the other film (paint.js, clearFilm). */
const STYLE = [[0, 1, 0], [1, 1, 0], [1.1, 1.16, -0.04], [1.25, 0.92, 0.24],
  [1, 0.99, 0.12, [0.84, 0.98, 1.28, 0.6], [1.01, 1.0, 1.04, 0.7], [0.88, 0.5, 0.014], 0.24],
  [1, 0.76, 0.1, [0.86, 1.0, 1.22, 0.75], [1.03, 1.0, 0.95, 0.7], [1, 0.6, 0.045], 0.34],
  [1.05, 1.12, 0.1, [0.84, 0.95, 1.3, 0.5], [1.01, 1.0, 1.03, 0.6], [0.45, 0.12, 0.008], 0.22],
  [0.8, 1.12, 0.07, [0.86, 1.0, 1.1, 0.8], [0.985, 1.0, 1.02, 0.8], [1, 0.3, 0.016], 0.12, 2]];
/** The grade of the moment, handed to whoever lays it on: gain (vec3), lift (vec3), colour, contrast. */
function lay(gain, lift) {
  const [m, st, cn, A, B, C, , film] = STYLE[Q.grade] || STYLE[0]; gain.set(1, 1, 1).lerp(GRADE.gain, m); lift.copy(GRADE.lift).multiplyScalar(m);
  U.lookA.value.set(...(A || [1, 1, 1, 0])); U.lookB.value.set(...(B || [1, 1, 1, 0])); U.lookC.value.set(...(C || [0, 0, 0]), film || (C ? 1 : 0)); return [(1 + (GRADE.sat - 1) * m) * st, Math.max(0, GRADE.con * m + cn)];
}
const V3 = new THREE.Vector3(), G3 = new THREE.Vector3(), L3 = new THREE.Vector3();

export let renderer = null, scene = null, camera = null, sun = null, hemi = null;
export const lamps = [];
let lost = 0, times = 0; /** Since when there has been no picture, or 0. */ export const lostAt = () => lost;
let post = null, W = 0, H = 0, ease = 1, beat = 0;

/** Guess once, from what the machine says about itself; the player's own choice outranks it for ever. */
export function guessPreset() {
  const coarse = matchMedia("(pointer: coarse)").matches, mem = navigator.deviceMemory || 4, cores = navigator.hardwareConcurrency || 4;
  let gpu = ""; try { const gl = renderer.getContext(), e = gl.getExtension("WEBGL_debug_renderer_info"); gpu = e ? String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL)) : ""; } catch (e) { /* hidden by the browser */ }
  if (/swiftshader|llvmpipe|software/i.test(gpu)) return 0;
  if (coarse) return mem >= 8 && cores >= 8 ? 2 : mem >= 4 ? 1 : 0;
  if (/RTX|RX [67]\d|M[1-9] (Pro|Max|Ultra)|Arc/i.test(gpu)) return 3;
  if (/Intel|UHD|Iris/i.test(gpu)) return 1;
  return 2;
}

export function init(canvas) {
  // the page must never show through: a blade that writes its alpha for a later pass would otherwise be mixed with whatever is behind the canvas
  const context = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: true, stencil: false, powerPreference: "high-performance" });
  renderer = new THREE.WebGLRenderer({ canvas, context: context || undefined, antialias: false, powerPreference: "high-performance", stencil: false });
  if (!renderer.capabilities.isWebGL2) throw new Error("webgl2");
  renderer.debug.checkShaderErrors = /^(localhost|127\.|\[?::1)/.test(location.hostname); // asking a card what it thinks of each shader is a round trip apiece, and only whoever writes them wants to know
  renderer.toneMapping = THREE.CustomToneMapping; renderer.toneMappingExposure = 1.0; renderer.info.autoReset = false;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  renderer.setOpaqueSort(nearFirst); scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(55, 1, 0.12, 9000);
  sun = new THREE.DirectionalLight(0xffffff, 3); hemi = new THREE.HemisphereLight(0xbfd8ff, 0x9a8a78, 1.6);
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; sun.shadow.camera.near = 1; sun.shadow.camera.far = 420;
  scene.add(sun, sun.target, hemi); cull.shadowBy(sun.shadow.getFrustum());
  if (save.settings.preset == null) { save.settings.preset = guessPreset(); Object.assign(save.settings.gfx, presetOf(save.settings.preset)); }
  else if (save.settings.preset < 5) save.settings.gfx = presetOf(save.settings.preset); // a named setting is whatever that name means today, new dials and all
  // A phone short of memory takes the graphics away, mostly while the game is in the background: the canvas goes blank, white on some. Three.js builds everything
  // again when they are given back; what is here says so meanwhile, and asks for less if it happens in front of you more than once.
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); lost = performance.now() || 1; if (!document.hidden) times++; emit("picture", "lost"); });
  canvas.addEventListener("webglcontextrestored", () => { lost = 0; mean = 16; slowFor = fastFor = 0; tried = null; beat = 0; const less = times > 1 && save.settings.preset > 0; if (less) { times = 0; save.settings.preset = Math.min(4, save.settings.preset) - 1; save.settings.gfx = presetOf(save.settings.preset); apply(); } else size(true); emit("picture", less ? "less" : "back"); });
  apply(); addEventListener("resize", size); size();
}
const LIGHT_DIALS = new Set(["vignette", "grassWind"]);
function syncVignette() {
  if (post && post.setVignette) post.setVignette(Q.vignette ? 1 : 0);
  const el = typeof document !== "undefined" && document.getElementById("vignette");
  if (el) el.hidden = !Q.vignette || !!post;
}
export function apply() {
  const prev = Object.assign({}, Q), had = Object.keys(prev).length > 0;
  Object.assign(Q, presetOf(2), save.settings.gfx); if (!Q.steady) { ease = 1; strain = 0; }
  const changed = Object.keys(Q).filter((k) => Q[k] !== prev[k]);
  if (!changed.length) return;
  if (!Q.grassWind && U.windWave) U.windWave.value.w = 0;
  if (had && changed.every((k) => LIGHT_DIALS.has(k))) { syncVignette(); return; }
  renderer.shadowMap.enabled = Q.shadow > 0; sun.castShadow = Q.shadow > 0;
  if (Q.shadow && sun.shadow.mapSize.x !== Q.shadow) { sun.shadow.mapSize.set(Q.shadow, Q.shadow); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  while (lamps.length > Q.lamps) { const l = lamps.pop(); scene.remove(l); l.dispose(); }
  while (lamps.length < Q.lamps) { const l = new THREE.PointLight(0xffffff, 0, 16, 1.6); lamps.push(l); scene.add(l); }
  if (post) { post.dispose(); post = null; }
  retune(!Q.paint); if (Q.post || Q.aa || Q.edges || Q.brush || Q.nook || Q.shafts || Q.fsr || Q.self) { if (renderer.extensions.has("EXT_color_buffer_float") || renderer.extensions.has("EXT_color_buffer_half_float")) post = makePost(); }
  syncVignette();
  camera.far = Math.max(1200, viewFar() * 3.4); camera.updateProjectionMatrix();
  size(true); emit("quality");
}
export function size(force) {
  const app = document.getElementById("app"), w = app.clientWidth || innerWidth, h = app.clientHeight || innerHeight, dpr = Math.min(devicePixelRatio || 1, 2);
  if (!force && w === W && h === H) return;
  W = w; H = h; const up = post && Q.fsr ? clamp((dpr > 1.3 ? 1.7 : 1) * Q.scale, 0.5, dpr * 1.5) : 0, k = up ? Math.max(0.3, up * RATIO[Q.fsr] * ease) : clamp((dpr > 1.3 ? 1.35 : 1) * Q.scale * ease, 0.3, dpr * 1.5); // with FSR the scale is that of what comes out, and what goes in is a share of it
  // the canvas keeps its size while the picture behind it gives ground: the last pass stretches it and puts the edge back
  const own = post && Q.self ? dpr * Math.min(1, Math.max(0.75, Q.scale)) : 0; /* and it is as fine as the glass if you are to be drawn finer than the world (glass_) */ const out = Math.max(own, up || post ? up || clamp((dpr > 1.3 ? 1.35 : 1) * Math.max(1, Q.scale), k, Math.max(k, dpr)) : k); renderer.setPixelRatio(out); renderer.setSize(w, h, false); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix();
  TEXU.fine.value = post && Q.aa === 3 ? 0.6 * (up ? RATIO[Q.fsr] : 1) : 1; /* only with time to smooth it: alone, it sparkles */ U.pixel.value = h * k; if (post) post.size(Math.round(w * k), Math.round(h * k));
}
export const shape = () => ({ w: W, h: H });

/* The shadow map follows you, a whole texel at a time so its edges never crawl. */
const right = new THREE.Vector3(), up = new THREE.Vector3(), mid = new THREE.Vector3();
export function followSun(x, y, z, dir, r) {
  if (Q.shadow) {
    const c = sun.shadow.camera; if (c.right !== r) { c.left = c.bottom = -r; c.right = c.top = r; c.updateProjectionMatrix(); }
    right.crossVectors(up.set(0, 1, 0), dir).normalize(); up.crossVectors(dir, right); mid.set(x, y, z);
    const t = r * 2 / Q.shadow, a = Math.round(mid.dot(right) / t) * t, b = Math.round(mid.dot(up) / t) * t, d = mid.dot(dir);
    sun.target.position.set(0, 0, 0).addScaledVector(right, a).addScaledVector(up, b).addScaledVector(dir, d);
  } else sun.target.position.set(x, y, z);
  sun.position.copy(sun.target.position).addScaledVector(dir, 190); sun.target.updateMatrixWorld();
}

/* Near things first, so that what they hide is never painted. Three.js sorts by material and then by where a mesh's own middle is, and most of this world is
   baked in place with its middle at nought: here it goes by the ball round it. Four rings by distance, and inside a ring by material, since changing that costs too. */
const BALL = new THREE.Vector3(); let round = 0;
function ringOf(it) {
  const o = it.object; if (o._at === round) return o._ring; o._at = round; const b = o.boundingSphere || it.geometry.boundingSphere;
  if (o.still) o._off = Math.max(0, b.center.distanceTo(camera.position) - b.radius); else if (b && b.radius < 1e5) { BALL.copy(b.center).applyMatrix4(o.matrixWorld); o._off = Math.max(0, BALL.distanceTo(camera.position) - b.radius * o.matrixWorld.getMaxScaleOnAxis()); } else o._off = Math.max(0, it.z || 0);
  const d = o._off; return (o._ring = d < 12 ? 0 : d < 40 ? 1 : d < 130 ? 2 : 3);
}
function nearFirst(a, b) {
  if (a.groupOrder !== b.groupOrder) return a.groupOrder - b.groupOrder; if (a.renderOrder !== b.renderOrder) return a.renderOrder - b.renderOrder;
  const p = ringOf(a), q = ringOf(b); if (p !== q) return p - q; if (a.material.id !== b.material.id) return a.material.id - b.material.id; return a.object._off - b.object._off || a.id - b.id;
}

/* Steady frame rate: watch how long frames take, and give up sharpness, a step at a time, rather than smoothness. It
   climbs back more slowly than it falls, and never flickers between two steps. If a smaller picture did not help, the picture was not what was slow: it is given
   back, and there is less grass and a slower shadow instead (strain). */
const EASE = [1, 0.86, 0.74, 0.62, 0.52]; let seen = 0, slowFor = 0, fastFor = 0, mean = 16, strain = 0, tried = null, vain = false; export const breath = () => [1, 0.65, 0.4][strain];
function steady() {
  const now = performance.now(), dt = now - seen; seen = now; if (!Q.steady || dt > 400 || dt < 1) return; mean += (dt - mean) * 0.06; const goal = 1000 / Math.min(60, Q.fps || 60), i = EASE.indexOf(ease);
  if (mean > goal * 1.22) { slowFor += dt; fastFor = 0; } else if (mean < goal * 1.06) { fastFor += dt; slowFor = 0; } else slowFor = fastFor = 0;
  if (tried && (tried.t += dt) > 1600) { if (mean > goal * 1.22 && mean > tried.was * 0.95) { vain = true; ease = tried.ease; size(true); } tried = null; }
  if (slowFor > 900 && !tried) {
    if (i < EASE.length - 1 && !vain) { tried = { t: 0, was: mean, ease }; ease = EASE[i + 1]; size(true); mean = goal * 1.1; } else if (strain < 2) { strain++; vain = false; mean = goal * 1.1; } else vain = false; slowFor = 0;
  } else if (fastFor > 9000) { fastFor = 0; vain = false; if (strain) strain--; else if (i > 0) { ease = EASE[i - 1]; size(true); } }
}
export const sharpness = () => ease;

/** What goes on being put right between pictures, when there are none. */
export const tidy = () => { lod.update(camera.position.x, camera.position.y, camera.position.z); ship(); return lod.busy() || load.length > 0; };
/* A shape is sent to the card when it is first drawn, so whatever was made while you looked the other way is paid for in the middle of turning round, and a whole town that is to
   appear at once would be paid for all at once. So it is sent beforehand, some of it each picture: three.js sends whatever it finds in a scene, and only then asks whether its
   material can be seen. This one cannot, so nothing is drawn and no shader is made. */
const bay = new THREE.Scene(), glass = new THREE.MeshBasicMaterial({ visible: false }), load = [], aboard = new WeakSet(); bay.matrixAutoUpdate = bay.matrixWorldAutoUpdate = false; let dock = null, door = null;
/** Send a mesh ahead of its first picture; then() when it is there. Forgotten if its group has gone meanwhile. */
export function send(m, then) { load.push([m, then]); }
const weigh = (m) => { let n = m.isInstancedMesh ? m.instanceMatrix.array.byteLength : 0; const g = m.geometry; if (!aboard.has(g)) { aboard.add(g); for (const k in g.attributes) n += g.attributes[k].array.byteLength; } return n; };
/** Some of what is waiting to be sent. Called with every picture, and in place of one when nobody is looking. */
export function ship() {
  if (!load.length || lost) return; let room = S.hurry ? 2e7 : PHONE ? 4e5 : 1.5e6; const said = []; bay.children.length = 0;
  while (load.length && room > 0) { const [m, then] = load.shift(), g = m.userData.group; if (g && g.gone) continue; room -= weigh(m); const q = new THREE.Mesh(m.geometry, glass); q.frustumCulled = false; q.still = m.still; if (m.isInstancedMesh) { q.isInstancedMesh = true; q.instanceMatrix = m.instanceMatrix; q.instanceColor = m.instanceColor; } bay.children.push(q); said.push(then); }
  if (bay.children.length) { dock = dock || new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }); door = door || new THREE.OrthographicCamera(); const was = renderer.getRenderTarget(); renderer.setRenderTarget(dock); renderer.render(bay, door); renderer.setRenderTarget(was); for (const q of bay.children) if (q.isInstancedMesh) { q.instanceMatrix = q.instanceColor = null; } bay.children.length = 0; } for (const f of said) if (f) f();
}
/** The dome (sky.js), which has no place in a window that only looks ten metres. */ export const SKY = { dome: null };
/** Is there a last pass, that can darken the picture? */ export const veils = () => !!post;
/** The world itself, less what is not worth it (cull.js). */
function world(tall) { cull.begin(camera, tall || U.pixel.value, viewFar() * 1.2); try { renderer.render(scene, camera); } finally { cull.end(); } }
/** The last while was not play, and says nothing about how fast this machine is. */
export const forgive = () => { seen = 0; slowFor = 0; mean = Math.min(mean, 16); };
/** Other settings want other shaders. They are made on the side while the last picture stays where it is, and not all at once in the middle of the next. */
let changing = false; export function change() { if (changing) return; changing = true; warm(5000).finally(() => { changing = false; forgive(); }); }
const stirring = () => { const m = S.me; return S.mode === "play" && !!m && (Math.hypot(m.vx, m.vy, m.vz) > 0.4 || !!m.act || S.riding || S.time - (S.lastFight || -99) < 4); };
/** How far round you the sun's picture goes. */
export const shadowReach = () => (Q.shadow > 3000 ? 62 : Q.shadow > 1024 ? 42 : 30) * [1, 0.76, 0.6][strain];
export function render(fx) {
  if (lost || changing) return;
  steady(); ship();
  // The sun moves slowly, so on lesser machines its picture of the world is taken every other frame, or third: but only while you stand about. Taken so while you run, your own shadow is where you
  // were a picture or two ago, falls across your back, and is gone again in the next: sixty times a second. When it is all too much, it reaches less far instead (shadowReach).
  beat++; if (Q.shadow) renderer.shadowMap.needsUpdate = stirring() || beat % ((Q.shadow <= 1024 ? 3 : Q.shadow <= 2048 && Q.steady ? 2 : 1) + strain) === 0 || beat < 4 || !!S.hurry;
  renderer.info.reset(); round++;
  { const e = camera.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1, t = Math.tan(camera.fov * Math.PI / 360), half = Math.atan(t * Math.max(camera.aspect, 1) * 1.05); U.fwd.value.set(-e[8] / l, -e[10] / l, l < 0.72 ? -1 : Math.cos(Math.min(3, half / Math.max(0.3, l)))); } // which way you look along the ground, and how wide
  lod.update(camera.position.x, camera.position.y, camera.position.z); if (round % 40 === 0) settleDown();
  U.lawnA.value = post && Q.nook ? 0.2 : 1;
  if (post) post.render(fx); else { const [sat, con] = lay(G3, L3); U.gradeA.value.set(G3.x, G3.y, G3.z, Q.grade ? sat : 0); U.gradeB.value.set(L3.x, L3.y, L3.z, con); renderer.setRenderTarget(null); world(); }
  hold();
}
/* Most of what is in the scene was built where it stands and never moves, and three.js asks every piece of it, every picture, whether it has. What says that it does not work out
   its own place, has nothing hung on it and stands at nought is taken off that round, once it has been round once. */
const NOUGHT = new THREE.Matrix4(); function settleDown() { for (const o of scene.children) if (o.matrixWorldAutoUpdate && !o.matrixAutoUpdate && !o.children.length && !o.matrixWorldNeedsUpdate && o.isMesh && !o.isSkinnedMesh && o.matrix.equals(NOUGHT) && o.matrixWorld.equals(NOUGHT)) o.matrixWorldAutoUpdate = false; }
/* Three.js throws a shader away with the last thing that wore it, and the next wolf to come over the hill pays for it all over again: a tenth of a second, on a phone. Everything ever made is kept. */
/** One thing's shaders begun, and not waited for. */
export function begin(o) { if (lost) return; const was = renderer.getRenderTarget(); renderer.setRenderTarget(post ? post.main : null); renderer.compile(o, camera, scene); renderer.setRenderTarget(was); hold(); }
let held = null, many = 0; function hold() { const l = renderer.info.programs; if (!l || l === held && l.length === many) return; held = l; many = l.length; for (const p of l) if (!p.held) { p.held = true; p.usedTimes++; } }
/** Make the shaders for whatever is in the scene, seen or not, where the card can do it on the side (KHR_parallel_shader_compile), and wait for them. The target matters: it is part of which shader it is. */
export async function warm(ms) {
  if (lost) return; const t0 = performance.now(); renderer.setRenderTarget(post ? post.main : null); renderer.compile(scene, camera); renderer.setRenderTarget(null); hold();
  const l = renderer.info.programs.slice(); while (!lost && performance.now() - t0 < (ms || 6000) && !l.every((p) => p.isReady())) await new Promise((r) => setTimeout(r, 12));
}
export const stats = () => renderer.info.render;

/** The picture before this one, for things that reflect. want: whether any of them is in sight. */
export const MIRROR = { tex: { value: null }, vp: { value: new THREE.Matrix4() }, on: { value: 0 }, want: true };

/* ---------------------------------------------------------------
   Glow, rays, film
   --------------------------------------------------------------- */
/* You, finer than the world. The picture is mostly country, and a machine that has to draw it small draws you small with it, face and all. So round you, and only there, it is taken again
   through a window: the same camera with the same everything in it, spells and rain and water in front of you and the hill behind, at more dots than the glass has. You were not cut out and laid
   on top: that leaves a rim of the coarse you round the fine one, and puts you in front of your own fire. The last pass lets the window into the picture with a soft edge.
   Only what is within some ten metres of you is in it: the hills behind were half of what it cost, and nobody was looking at them. It costs what is in the window, so it has a most it may be (PANE), and gives way before anything else does when the machine is out of breath. */
const PANE = [null, [768, 960], [1280, 1536]], FINE = [0, 1.5, 2], win = { on: false, x: 0, y: 0, w: 1, h: 1, cx: 0, cy: 0, rx: 1, ry: 1, k: 1 };
/** Where the window is, in dots of the glass (w, h of them). False: there is nobody to look at, or it would be no finer than what is there. */
function frameYou(w, h, had) {
  const me = S.me, f = me && me.fig, r = f && f.root; win.on = false; if (!Q.self || S.mode !== "play" || !r || !r.visible || strain > 1 || S.blind) return false;
  const s = f.scale || 1; V3.copy(r.position); V3.y += 1 * s; if (me.dead && f.bones) f.bones[0].getWorldPosition(V3); V3.applyMatrix4(camera.matrixWorldInverse); const d = -V3.z - 0.35 * s; if (d < 0.25) return false; const e = camera.projectionMatrix.elements;
  win.rx = 1.25 * s * e[0] / d / 2; win.ry = 1.45 * s * e[5] / d / 2; win.cx = V3.x * e[0] / -V3.z / 2 + 0.5; win.cy = V3.y * e[5] / -V3.z / 2 + 0.5; // shares of the picture, from its bottom left
  const x0 = Math.max(0, Math.floor((win.cx - win.rx) * w)), x1 = Math.min(w, Math.ceil((win.cx + win.rx) * w)), y0 = Math.max(0, Math.floor((win.cy - win.ry) * h)), y1 = Math.min(h, Math.ceil((win.cy + win.ry) * h)); if (x1 - x0 < 8 || y1 - y0 < 8) return false;
  win.far = d + 0.35 * s + 10; win.x = x0; win.y = y0; win.w = x1 - x0; win.h = y1 - y0; const most = PANE[Q.self]; win.k = Math.min(FINE[Q.self] * (strain || ease < 0.7 ? 0.7 : 1), most[0] / win.w, most[1] / win.h); return (win.on = win.k > had / h * 1.12);
}
/** For the checks (tools/pane.mjs): what the window is doing. */
export const pane = () => win;
const VS = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
/* One point that is not a number becomes a white square the size of a house once the glow has softened it, so none gets that far. Asked this way round
   because a card may take it that nobody would write isnan and mean it. */
const SOUND = "vec3 sound(vec3 c) { float l = c.r + c.g + c.b; return l >= 0.0 && l < 200000.0 ? c : vec3(0.0); }";
function makePost() {
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), stage = new THREE.Scene(); quad.frustumCulled = false; stage.add(quad);
  const val = (v) => ({ value: v });
  const target = (o) => new THREE.WebGLRenderTarget(4, 4, Object.assign({ type: THREE.HalfFloatType, depthBuffer: false }, o));
  const main = target({ depthBuffer: true, samples: Q.aa > 1 && Q.aa !== 3 ? Q.aa : 0 }); main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  const glass_ = Q.self ? target({ depthBuffer: true, samples: 4 }) : null; if (glass_) { glass_.setSize(...PANE[Q.self]); glass_.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); } else win.on = false;
  const lv = Q.post ? [target(), target(), target()] : [], lw = lv.map(() => target()), ray = Q.post > 1 ? target() : null, ray2 = ray ? target() : null, dif = Q.post && (STYLE[Q.grade] || [])[6] ? target() : null, dif2 = dif ? target() : null;
  const pass = (u, fs, tm) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: "varying vec2 vUv;\n" + fs, depthTest: false, depthWrite: false, toneMapped: !!tm });
  /* Smoothing over time (taa.js): the last two results, by turns, and where the camera was for the last of them. */
  const old = Q.aa === 3 ? [target(), target()] : null, mTime = old && pass({ t: val(main.texture), z: val(main.depthTexture), was: val(null), px: val(new THREE.Vector2()), jit: val(new THREE.Vector2()), nf: val(new THREE.Vector2()), back: val(new THREE.Matrix4()), then: val(new THREE.Matrix4()), moved: val(new THREE.Vector3()), who: val(Array.from({ length: BODIES }, () => new THREE.Vector4())), went: val(Array.from({ length: BODIES }, () => new THREE.Vector4())), fresh: val(1) }, TAA), eye = new THREE.Vector3(), seenBy = new THREE.Matrix4(), turnM = new THREE.Matrix4(), P0 = new THREE.Matrix4(); let step = 0, fresh = true; const stood = new Map();
  /* Whoever is near and has a figure: where they are, and how far they have gone since the last picture. */
  const name = (u, C) => { const l = []; for (const b of S.bodies || []) { const r = b.fig && b.fig.root, q = r && r.position; if (!q || r.visible === false) continue; const d = Math.hypot(q.x - C[12], q.z - C[14]); if (d > 40) { stood.delete(b); continue; } l.push([d, b, q]); } l.sort((x, y) => x[0] - y[0]); if (stood.size > 200) stood.clear();
    for (let i = 0; i < BODIES; i++) { const e = l[i], w = u.who.value[i], m = u.went.value[i]; if (!e) { w.w = 0; continue; } const [, b, q] = e, p = stood.get(b) || q, far = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) > 4; w.set(q.x - C[12], q.y - C[13], q.z - C[14], (b.r || 0.4) + 0.95); m.set(far ? 0 : q.x - p.x, far ? 0 : q.y - p.y, far ? 0 : q.z - p.z, (b.h || 1.8) + 1); } for (const [, b, q] of l) { const p = stood.get(b); if (p) p.copy(q); else stood.set(b, q.clone()); } };
  const mBright = pass({ t: val(null), px: val(new THREE.Vector2()) }, `${SOUND} uniform highp sampler2D t; uniform vec2 px; vec3 b(vec2 o) { vec3 c = sound(min(texture2D(t, vUv + o * px).rgb, vec3(10.0))); float l = max(c.r, max(c.g, c.b)); return c * smoothstep(0.95, 1.9, l) / (1.0 + l * 0.2); }
    void main() { gl_FragColor = vec4((b(vec2(-1.0)) + b(vec2(1.0, -1.0)) + b(vec2(-1.0, 1.0)) + b(vec2(1.0))) * 0.25, 1.0); }`);
  const mSoft = pass({ t: val(null), d: val(new THREE.Vector2()) }, `uniform highp sampler2D t; uniform vec2 d; void main() { vec3 c = texture2D(t, vUv).rgb * 0.227; c += (texture2D(t, vUv + d * 1.385).rgb + texture2D(t, vUv - d * 1.385).rgb) * 0.316; c += (texture2D(t, vUv + d * 3.231).rgb + texture2D(t, vUv - d * 3.231).rgb) * 0.0703; gl_FragColor = vec4(c, 1.0); }`);
  /* The diffusion filter: anime has been shot through a softening glass since there was film in the camera, and it is still laid on by hand. The whole picture
     softened, and let through only where it is lighter than what is there, so the sky spills over the edge of a wood and no line goes grey. */
  const mWhole = dif && pass({ t: val(null), px: val(new THREE.Vector2()) }, `${SOUND} uniform highp sampler2D t; uniform vec2 px; vec3 a(vec2 o) { return sound(min(texture2D(t, vUv + o * px).rgb, vec3(1.6))); } void main() { gl_FragColor = vec4((a(vec2(-1.0)) + a(vec2(1.0, -1.0)) + a(vec2(-1.0, 1.0)) + a(vec2(1.0))) * 0.25, 1.0); }`);
  const mRay = pass({ t: val(main.texture), z: val(main.depthTexture), at: val(new THREE.Vector2()), asp: val(1) }, `uniform highp sampler2D t, z; uniform vec2 at; uniform float asp;
    void main() { vec2 go = (at - vUv) / 18.0, u = vUv + go * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))); vec3 c = vec3(0.0); float w = 1.0;
      for (int i = 0; i < 18; i++) { vec2 o = (u - at) * vec2(asp, 1.0); if (u.x > 0.0 && u.x < 1.0 && u.y > 0.0 && u.y < 1.0) c += step(0.99999, texture2D(z, u).r) * min(texture2D(t, u).rgb, vec3(2.5)) * exp(-dot(o, o) * 7.0) * w; w *= 0.94; u += go; } gl_FragColor = vec4(c / 18.0, 1.0); }`);
  /* Soft corners: how much of the half-sphere over a point is taken up by what stands near it, from the depth of the picture. Half size, eight
     looks (twelve when fine) turned by a pattern that a small blur then hides. Scenery has its large shade baked in (world/shade.js); this is for
     the small: under a boot, behind a barrel, between stones. */
  const nook = Q.nook ? target() : null, nook2 = nook ? target() : null, mNook = nook && pass({ z: val(main.depthTexture), px: val(new THREE.Vector2()), pj: val(new THREE.Vector4()), nf: val(new THREE.Vector2()) }, `uniform highp sampler2D z; uniform vec2 px, nf; uniform vec4 pj;
    /* A point is worked out from the middle of the very pixel its depth was read from. At half size every look falls on the line between two pixels, and which of them answers is a matter of
       rounding: read by place alone, whole rows came from the wrong one, and level ground had shade lying across it in stripes, worst on a phone with the picture made small. */
    vec3 dot_(ivec2 t) { ivec2 n = textureSize(z, 0); t = clamp(t, ivec2(0), n - 1); float d = nf.x * nf.y / (nf.y - texelFetch(z, t, 0).r * (nf.y - nf.x)); return vec3(((vec2(t) + 0.5) / vec2(n) * 2.0 - 1.0) * pj.xy * d, d); } vec3 at(vec2 u) { return dot_(ivec2(floor(u * vec2(textureSize(z, 0))))); }
    void main() { ivec2 c = ivec2(floor(vUv / px + 0.25)); vec3 p = dot_(c); if (p.z > 70.0) { gl_FragColor = vec4(1.0, p.z, 0.0, 1.0); return; } vec3 a = dot_(c + ivec2(1, 0)) - p, a2 = p - dot_(c - ivec2(1, 0)), b = dot_(c + ivec2(0, 1)) - p, b2 = p - dot_(c - ivec2(0, 1)); if (abs(a2.z) < abs(a.z)) a = a2; if (abs(b2.z) < abs(b.z)) b = b2; vec3 n = normalize(cross(b, a));
      float R = 0.8 + p.z * 0.015, r = min(R / (p.z * pj.y) * 0.5, 0.14), turn = 6.2832 * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))), o = 0.0; const int N = ${Q.nook > 1 ? 12 : 8};
      for (int i = 0; i < N; i++) { float t = (float(i) + 0.5) / float(N), g = turn + float(i) * 2.39996; vec3 v = at(vUv + vec2(cos(g) * pj.y / pj.x, sin(g)) * r * sqrt(t)) - p; float l = dot(v, v); o += max(dot(v, n) - 0.018 - p.z * 0.0026, 0.0) / (l + 0.012) * smoothstep(R * R, R * R * 0.25, l) * sqrt(l); }
      gl_FragColor = vec4(1.0 - clamp(o / float(N) * 5.2, 0.0, 0.85) * smoothstep(70.0, 40.0, p.z), p.z, 0.0, 1.0); }`), mEven = nook && pass({ t: val(null), d: val(new THREE.Vector2()) }, `uniform highp sampler2D t; uniform vec2 d; void main() { vec4 c = texture2D(t, vUv); float s = c.r * 2.0, w = 2.0; for (int i = -2; i <= 2; i++) { if (i == 0) continue; vec4 q = texture2D(t, vUv + d * float(i)); float k = max(0.0, 1.0 - abs(q.g - c.g) / (0.06 + c.g * 0.03)); s += q.r * k; w += k; } gl_FragColor = vec4(s / w, c.g, 0.0, 1.0); }`);
  /* Light in the air. From the eye out to whatever is there, a dozen stops along the way, and at each the shadow map is asked whether the sun can see this bit of air:
     so a beam comes down between two trees, or past the corner of a house, whether or not the sun itself is in the picture (the rays above only know what is on the
     screen), and by night it is the moon's. Lamps have no shadow map, and need none for this: what a lamp puts into a ray of air has an exact answer, and it stops at whatever the
     ray stops at, so a post or a person in front of a lantern stands dark against its glow. Half size, and the speckle of so few stops is evened out after, never across an edge. */
  const vol = Q.shafts ? target() : null, vol2 = vol ? target() : null, SUNNY = Q.shadow > 0, mVeil = vol && pass({ z: val(main.depthTexture), sh: val(null), toSun: val(new THREE.Matrix4()), sunV: val(new THREE.Vector3()), sunC: val(new THREE.Vector3()), pj: val(new THREE.Vector2()), nf: val(new THREE.Vector2()), reach: val(60), lampK: val(0), at: val(HALOS.map(() => new THREE.Vector4())), col: val(HALOS.map(() => new THREE.Vector3())) }, `
    #include <packing>
    uniform highp sampler2D z, sh; uniform mat4 toSun; uniform vec3 sunV, sunC; uniform vec2 pj, nf; uniform float reach, lampK; uniform vec4 at[${HALOS.length}]; uniform vec3 col[${HALOS.length}];
    void main() { ivec2 n = textureSize(z, 0), c0 = min(ivec2(floor(vUv * vec2(n) + 0.25)), n - 1); float d = nf.x * nf.y / (nf.y - texelFetch(z, c0, 0).r * (nf.y - nf.x)); vec3 v = vec3(((vec2(c0) + 0.5) / vec2(n) * 2.0 - 1.0) * pj, -1.0); /* the middle of a pixel, as for the soft corners */ float len = length(v); v /= len; len *= d; vec3 c = vec3(0.0);
      ${SUNNY ? `if (sunC.r + sunC.g + sunC.b > 0.002) { float T = min(len, reach), dt = T / ${Q.shafts > 1 ? "24.0" : "13.0"}, t = dt * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))), sum = 0.0; vec3 a = (toSun * vec4(0.0, 0.0, 0.0, 1.0)).xyz, b = (toSun * vec4(v, 0.0)).xyz;
        for (int i = 0; i < ${Q.shafts > 1 ? 24 : 13}; i++) { vec3 q = a + b * t; vec2 e = abs(q.xy * 2.0 - 1.0); float inside = 1.0 - smoothstep(0.82, 0.98, max(e.x, e.y)); float l = 0.45; if (inside > 0.0) l = mix(l, step(q.z - 0.002, unpackRGBAToDepth(textureLod(sh, q.xy, 0.0))), inside); sum += l * exp(-t * 0.022); t += dt; }
        float s = max(dot(v, sunV), 0.0); c += sunC * sum * dt * (0.3 + 0.35 * s * s + 1.1 * pow(s, 7.0)); }` : ""}
      if (lampK > 0.01) for (int i = 0; i < ${HALOS.length}; i++) { float k = at[i].w; if (k <= 0.0) break; vec3 p = at[i].xyz; float b = dot(p, v), h = sqrt(max(dot(p, p) - b * b, 0.0) + 0.05); c += col[i] * k * lampK * (atan((len - b) / h) + atan(b / h)) / h * (1.0 - smoothstep(3.0, 13.0, h)); }
      gl_FragColor = vec4(min(c, vec3(4.0)), d); }`), mCalm = vol && pass({ t: val(null), d: val(new THREE.Vector2()) }, `uniform highp sampler2D t; uniform vec2 d; void main() { vec4 c = texture2D(t, vUv); vec3 s = c.rgb; float w = 1.0; for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec4 q = texture2D(t, vUv + d * float(i)); float k = max(0.0, 1.0 - abs(q.a - c.a) / (0.15 + c.a * 0.08)); s += q.rgb * k; w += k; } gl_FragColor = vec4(s / w, c.a); }`);
  /* The last picture, kept small with how far off each part of it was, for water to look into (sea.js). */
  const keep = Q.water > 2 ? target({ minFilter: THREE.LinearFilter }) : null, mKeep = keep && pass({ t: val(main.texture), z: val(main.depthTexture), nf: val(new THREE.Vector2()) }, `uniform highp sampler2D t, z; uniform vec2 nf; void main() { float d = texture2D(z, vUv).r; gl_FragColor = vec4(min(texture2D(t, vUv).rgb, vec3(4.0)), d > 0.99999 ? 60000.0 : nf.x * nf.y / (nf.y - d * (nf.y - nf.x))); }`); MIRROR.tex.value = keep ? keep.texture : null; MIRROR.on.value = 0;
  const mEnd = pass({ ao: val(nook && nook.texture), raw: val(main.texture), t: val(main.texture), b0: val(lv[0] && lv[0].texture), b1: val(lv[1] && lv[1].texture), b2: val(lv[2] && lv[2].texture), r: val(ray && ray.texture), rk: val(0), vol: val(vol && vol.texture), dif: val(dif && dif.texture), dk: val(dif ? STYLE[Q.grade][6] : 0), uLookA: U.lookA, uLookB: U.lookB, uLookC: U.lookC, crisp: val(0), glow: val(Q.post ? 1 : 0), vig: val(Q.vignette ? 1 : 0), hurt: val(0), warp: val(0), veil: val(new THREE.Vector4(0, 0, 0, 0)), edge: val(GRADE.edge), bk: val(1), gGain: val(new THREE.Vector3(1, 1, 1)), gLift: val(new THREE.Vector3()), gSC: val(new THREE.Vector2(1, 0)), z: val(main.depthTexture), px: val(new THREE.Vector2()), nf: val(new THREE.Vector2(0.1, 1000)), fogC: val(new THREE.Color()), fov: val(glass_ && glass_.texture), fz: val(glass_ && glass_.depthTexture), fAt: val(new THREE.Vector4(0, 0, 1, 1)), fEye: val(new THREE.Vector4(0, 0, 1, 1)), fPx: val(new THREE.Vector4()), fOn: val(0) }, `
    ${Q.fsr ? "#include <tonemapping_pars_fragment>" : ""}
    uniform highp sampler2D z; uniform vec2 px, nf; uniform vec3 fogC; float far1(vec2 u) { return nf.x * nf.y / (nf.y - texture2D(z, u).r * (nf.y - nf.x)); }
    uniform float crisp, dk; uniform highp sampler2D t, b0, b1, b2, r, dif, vol; uniform float rk, glow, vig, hurt, warp, bk; uniform vec4 edge; uniform vec4 veil; uniform vec3 gGain, gLift; uniform vec2 gSC;
    ${Q.nook ? "uniform highp sampler2D ao, raw;" : ""}
    float lum(vec3 c) { float l = dot(c, vec3(0.3, 0.6, 0.1)); return l / (1.0 + l); }
    /* the picture at a point, its stairs smoothed if nothing else has done it, and its edge put back if it was drawn small */
    ${SOUND}
    ${glass_ ? `uniform highp sampler2D fov; uniform vec4 fAt, fEye, fPx; uniform float fOn; uniform highp sampler2D fz; /* the window round you: four looks to a dot, since there are more dots in it than here; and only where there is something in it, which its depth says */
    vec4 pane(vec2 o) { vec2 u = clamp(((vUv + o * fPx.xy) - fAt.xy) * fAt.zw, vec2(0.0), fPx.zw); vec4 v = min(texture2D(fov, u), vec4(12.0)); return vec4(sound(v.rgb) / clamp(v.a, 0.3, 1.0), 1.0) * step(texture2D(fz, u).r, 0.99999); }
    /* What is behind the edge of you. In the coarse picture a dot on that edge is half you already, and left there it would be a rim; so it is taken from beside, from whichever neighbour is furthest off. */
    vec3 behind(vec3 c) { float d0 = far1(vUv), best = d0; vec2 go = vec2(0.0); for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854; vec2 o = vec2(cos(a), sin(a)) * px * 1.6; float d = far1(vUv + o); if (d > best) { best = d; go = o; } } return best > d0 * 1.25 + 2.0 ? sound(texture2D(t, vUv + go).rgb) : c; }` : ""}
    vec3 look(vec2 u) { vec3 c = sound(texture2D(t, u).rgb);
      #if ${Q.aa === 1 || Q.aa === 0 ? 1 : 0} == 1
      vec3 a = texture2D(t, u + vec2(-px.x, -px.y) * 0.75).rgb, b = texture2D(t, u + vec2(px.x, -px.y) * 0.75).rgb, d = texture2D(t, u + vec2(-px.x, px.y) * 0.75).rgb, e = texture2D(t, u + px * 0.75).rgb; float la = lum(a), lb = lum(b), ld = lum(d), le = lum(e), lc = lum(c), mn = min(lc, min(min(la, lb), min(ld, le))), mx = max(lc, max(max(la, lb), max(ld, le)));
      if (mx - mn > max(0.02, mx * 0.09)) { vec2 g = vec2(-((la + lb) - (ld + le)), (la + ld) - (lb + le)); float m = 1.0 / (min(abs(g.x), abs(g.y)) + max((la + lb + ld + le) * 0.03, 0.008)); g = clamp(g * m, -6.0, 6.0) * px; vec3 h = 0.5 * (texture2D(t, u + g * -0.1667).rgb + texture2D(t, u + g * 0.1667).rgb), k = h * 0.5 + 0.25 * (texture2D(t, u - g * 0.5).rgb + texture2D(t, u + g * 0.5).rgb); float lk = lum(k); c = lk < mn || lk > mx ? h : k; }
      ${Q.fsr ? "" : "else { vec3 s = (a + b + d + e) * 0.25; c = max(c + (c - s) * 0.5, 0.0); }"}
      #else
      if (crisp > 0.0) { vec3 s = (texture2D(t, u + vec2(px.x, 0.0)).rgb + texture2D(t, u - vec2(px.x, 0.0)).rgb + texture2D(t, u + vec2(0.0, px.y)).rgb + texture2D(t, u - vec2(0.0, px.y)).rgb) * 0.25; c = clamp(c + (c - s) * crisp, c * 0.6, c * 1.5 + 0.02); }
      #endif
      return sound(c); }
    vec3 dab(vec2 u) { return min(texture2D(t, u).rgb, vec3(6.0)); }
    void main() { vec2 q = vUv - 0.5; float e = dot(q, q); ${glass_ ? "vec2 fq = (vUv - fEye.xy) / fEye.zw; fq *= fq; float fm = fOn * (1.0 - smoothstep(0.5, 1.0, dot(fq * fq, vec2(1.0)))); if (fOn > 1.5) { fm *= 0.5; if (fm <= 0.0) discard; }" : ""} vec3 c = look(vUv); ${glass_ ? "if (fm > 0.0) { vec4 f4 = pane(vec2(-0.25)) + pane(vec2(0.25, -0.25)) + pane(vec2(-0.25, 0.25)) + pane(vec2(0.25)); vec3 near4 = f4.rgb / max(f4.a, 1.0); float k4 = f4.a * 0.25; if (fOn > 1.5) { fm *= k4; if (fm <= 0.0) discard; c = near4; } else c = mix(c, mix(k4 < 1.0 ? behind(c) : c, near4, k4), fm); }" : ""} if (warp > 0.001) { vec2 o = q * e * warp; c = vec3(texture2D(t, vUv - o).r, c.g, texture2D(t, vUv + o).b); }
      ${Q.nook ? "{ float k = mix(1.0, texture2D(ao, vUv).r, clamp(texture2D(raw, vUv).a, 0.0, 1.0)); c *= mix(mix(uLookC.w > 1.5 ? vec3(0.26, 0.31, 0.38) : vec3(0.34, 0.28, 0.42), vec3(1.0), k), vec3(1.0), smoothstep(1.2, 2.4, max(c.r, max(c.g, c.b)))); }" : ""}
      ${Q.brush ? `{ // a painter's brush: of the four corners round this point take the calmest, and lay its colour down flat
        vec3 bc = c; float bv = 1e9; for (int k = 0; k < 4; k++) { vec2 s = vec2(k < 2 ? -1.0 : 1.0, mod(float(k), 2.0) < 0.5 ? -1.0 : 1.0) * px * ${Q.brush > 1 ? "1.9" : "1.15"}; vec3 m = vec3(0.0), q2 = vec3(0.0); for (int i = 0; i < 3; i++) for (int j = 0; j < 3; j++) { vec3 d = dab(vUv + s * vec2(float(i), float(j))); m += d; q2 += d * d; } m /= 9.0; vec3 v = q2 / 9.0 - m * m; float w = (v.r + v.g + v.b) / (0.02 + dot(m, m)); if (w < bv) { bv = w; bc = m; } } c = mix(c, bc, ${Q.brush > 1 ? "0.95" : "0.7"} * smoothstep(3.0, 11.0, far1(vUv))); } /* not across a face: its features are smaller than the brush */` : ""}
      ${Q.edges ? `{ // ink where one thing stands in front of another, or a surface turns sharply
        float d0 = far1(vUv); vec2 w = px * 1.1; float a1 = far1(vUv + vec2(w.x, 0.0)), a2 = far1(vUv - vec2(w.x, 0.0)), a3 = far1(vUv + vec2(0.0, w.y)), a4 = far1(vUv - vec2(0.0, w.y)); float lap = abs(a1 + a2 - 2.0 * d0) + abs(a3 + a4 - 2.0 * d0); float k = smoothstep(0.035, 0.11, lap / d0) * smoothstep(0.7, 2.4, lap) * (1.0 - smoothstep(35.0, 140.0, d0)); c = mix(c, c * vec3(0.24, 0.18, 0.26), k * 0.8); }` : ""}
      ${vol ? "c += texture2D(vol, vUv).rgb;" : ""}
      ${dif ? "c = mix(c, max(c, texture2D(dif, vUv).rgb), dk);" : ""}
      if (glow > 0.5) c += (texture2D(b0, vUv).rgb * 0.22 + texture2D(b1, vUv).rgb * 0.26 + texture2D(b2, vUv).rgb * 0.3) * bk; if (rk > 0.0) c += texture2D(r, vUv).rgb * rk;
      c *= (1.0 - smoothstep(0.14, 0.58, e) * (uLookC.w > 1.5 ? 0.26 : 0.58) * vig) * (1.0 - e * edge.a * 1.05); c += edge.rgb * e * e * edge.a; c = mix(c, vec3(0.75, 0.04, 0.03), clamp(hurt * e * 2.4, 0.0, 0.75)); c = mix(c, veil.rgb, veil.a);
      gl_FragColor = vec4(c, 1.0);
      ${Q.fsr ? "gl_FragColor.rgb = CustomToneMapping(gl_FragColor.rgb);" : "#include <tonemapping_fragment>"}
      { vec3 k = gl_FragColor.rgb; k = k * gGain + gLift * (1.0 - k) * (1.0 - k); float l = dot(k, vec3(0.2126, 0.7152, 0.0722)); k = mix(vec3(l), k, gSC.x); k = clamp(k, 0.0, 1.0); vec3 s = pow(k, vec3(0.4545)); s = mix(s, s * s * (3.0 - 2.0 * s), gSC.y); gl_FragColor.rgb = lookOf(pow(s, vec3(2.2))); }
      ${Q.fsr ? "{ vec3 v = max(gl_FragColor.rgb, 0.0); gl_FragColor.rgb = mix(pow(v, vec3(0.41666)) * 1.055 - 0.055, v * 12.92, vec3(lessThanEqual(v, vec3(0.0031308)))); }" : "#include <colorspace_fragment>\n      gl_FragColor.rgb += (fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))) - 0.5) / 255.0;"} ${glass_ ? "if (fOn > 1.5) gl_FragColor.a = fm;" : ""} }`, true);
  /* Enlarged afterwards, what is fine would only be made coarse again: there the window is laid over the enlarged picture, by the same pass and with the same colours. */
  const mOver = glass_ && Q.fsr ? new THREE.ShaderMaterial({ uniforms: Object.assign({}, mEnd.uniforms, { fOn: val(2) }), vertexShader: mEnd.vertexShader, fragmentShader: mEnd.fragmentShader, depthTest: false, depthWrite: false, toneMapped: false /* it does the film itself, and must not be given it twice */, transparent: true }) : null;
  /* three.js puts the film and the screen's curve on only for what goes to the screen, and with FSR (fsr.js) the last pass does not: it does them itself, above. */
  const flat8 = () => new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), low = Q.fsr ? flat8() : null, cas = low && Q.upby === 1, high = low && !cas ? flat8() : null, mUp = low && pass({ t: val(low.texture), small: val(new THREE.Vector2()), big: val(new THREE.Vector2()), sharp: val(0.5) }, cas ? CAS : EASU), mKeen = high && pass({ t: val(high.texture), sharp: val(0.5) }, RCAS);
  const draw = (m, to) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(stage, flat); };
  const soften = (a, b) => { mSoft.uniforms.t.value = a.texture; mSoft.uniforms.d.value.set(1 / a.width, 0); draw(mSoft, b); mSoft.uniforms.t.value = b.texture; mSoft.uniforms.d.value.set(0, 1 / a.height); draw(mSoft, a); };
  const s4 = new THREE.Vector4(), D2 = new THREE.Vector2(), CC = new THREE.Color(), all = [main, ...(glass_ ? [glass_] : []), ...lv, ...lw, ...(ray ? [ray, ray2] : []), ...(dif ? [dif, dif2] : []), ...(vol ? [vol, vol2] : []), ...(nook ? [nook, nook2] : []), ...(keep ? [keep] : []), ...(old || []), ...(low ? [low] : []), ...(high ? [high] : [])];
  return {
    main, setVignette(v) { mEnd.uniforms.vig.value = v; }, size(w, h) { const at = (r, k) => r.setSize(Math.max(2, w / k | 0), Math.max(2, h / k | 0)); at(main, 1); if (old) { at(old[0], 1); at(old[1], 1); fresh = true; } lv.forEach((r, i) => { at(r, 4 << i); at(lw[i], 4 << i); }); if (ray) { at(ray, 4); at(ray2, 4); mRay.uniforms.asp.value = w / h; } if (dif) { at(dif, 4); at(dif2, 4); } if (vol) { at(vol, 2); at(vol2, 2); } if (nook) { at(nook, 2); at(nook2, 2); } if (keep) at(keep, 2); const r = renderer.getPixelRatio() * H / Math.max(1, h); if (low) { at(low, 1); renderer.getDrawingBufferSize(mUp.uniforms.big.value); const b = mUp.uniforms.big.value; if (high) { high.setSize(b.x, b.y); mKeen.uniforms.sharp.value = Q.sharp; } mUp.uniforms.sharp.value = Q.sharp; mUp.uniforms.small.value.set(low.width, low.height); } mEnd.uniforms.crisp.value = low ? 0 : Math.max(old ? 0.3 : 0, r > 1.04 ? Math.min(0.6, (r - 1) * 1.2) : 0); },
    render(fx) {
      let pic = main.texture; const you = glass_ && frameYou(renderer.getDrawingBufferSize(D2).x, D2.y, main.height); if (old) { P0.copy(camera.projectionMatrix); const [jx, jy] = JITTER[step++ % JITTER.length], e = camera.projectionMatrix.elements; e[8] += jx * 2 / main.width; e[9] += jy * 2 / main.height; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); mTime.uniforms.jit.value.set(-jx / main.width, -jy / main.height); }
      renderer.setRenderTarget(main); renderer.clear(); world();
      if (old) {
        camera.projectionMatrix.copy(P0); camera.projectionMatrixInverse.copy(P0).invert(); const u = mTime.uniforms, to = old[step % 2], C = camera.matrixWorld.elements; turnM.copy(camera.matrixWorldInverse).setPosition(0, 0, 0).premultiply(P0); u.back.value.copy(turnM).invert(); u.then.value.copy(seenBy); u.moved.value.set(C[12] - eye.x, C[13] - eye.y, C[14] - eye.z); if (u.moved.value.length() > 6) fresh = true; // put somewhere else: there is no last picture of it
        u.px.value.set(1 / main.width, 1 / main.height); u.nf.value.set(camera.near, camera.far); u.was.value = old[(step + 1) % 2].texture; u.fresh.value = fresh ? 1 : 0; name(u, C); draw(mTime, to); fresh = false; seenBy.copy(turnM); eye.set(C[12], C[13], C[14]); pic = to.texture; mEnd.uniforms.t.value = pic; if (ray) mRay.uniforms.t.value = pic;
      }
      if (you) { // the window: the same camera, looking through a part of itself
        const w = Math.round(win.w * win.k), h = Math.round(win.h * win.k), auto = scene.matrixWorldAutoUpdate, px = U.pixel.value, u = mEnd.uniforms; glass_.viewport.set(0, 0, w, h); glass_.scissor.set(0, 0, w, h); glass_.scissorTest = true;
        const farWas = camera.far; camera.far = win.far; camera.setViewOffset(D2.x, D2.y, win.x, D2.y - win.y - win.h, win.w, win.h); scene.matrixWorldAutoUpdate = false; U.pixel.value = D2.y * win.k; const lawn = U.lawnA.value, clear = renderer.getClearAlpha(), bg = scene.background; renderer.getClearColor(CC); scene.background = null; const sky = SKY.dome; if (sky) sky.visible = false; U.lawnA.value = 1; renderer.setClearColor(0, 0); /* nothing, and black, or its colour would be in every edge */ try { renderer.setRenderTarget(glass_); renderer.clear(); world(U.pixel.value); } finally { camera.far = farWas; camera.clearViewOffset(); scene.matrixWorldAutoUpdate = auto; U.pixel.value = px; U.lawnA.value = lawn; renderer.setClearColor(CC, clear); scene.background = bg; if (sky) sky.visible = true; }
        u.fAt.value.set(win.x / D2.x, win.y / D2.y, D2.x / win.w * w / glass_.width, D2.y / win.h * h / glass_.height); u.fEye.value.set(win.cx, win.cy, win.rx, win.ry); u.fPx.value.set(1 / D2.x, 1 / D2.y, (w - 0.5) / glass_.width, (h - 0.5) / glass_.height);
      } if (glass_) mEnd.uniforms.fOn.value = you && !low ? 1 : 0;
      if (Q.post) { mBright.uniforms.t.value = pic; mBright.uniforms.px.value.set(1.5 / main.width, 1.5 / main.height); draw(mBright, lv[0]); soften(lv[0], lw[0]); for (let i = 1; i < 3; i++) { mSoft.uniforms.t.value = lv[i - 1].texture; mSoft.uniforms.d.value.set(1 / lv[i - 1].width, 0); draw(mSoft, lv[i]); soften(lv[i], lw[i]); } }
      if (vol) {
        const u = mVeil.uniforms, e = camera.projectionMatrix.elements, map = sun.shadow.map; u.pj.value.set(1 / e[0], 1 / e[5]); u.nf.value.set(camera.near, camera.far); u.lampK.value = VEIL.lamp; const k = SUNNY && map && sun.castShadow ? VEIL.sun * 0.0065 * sun.intensity : 0; u.sunC.value.set(sun.color.r * k, sun.color.g * k, sun.color.b * k);
        if (k) { u.sh.value = map.texture; u.toSun.value.multiplyMatrices(sun.shadow.matrix, camera.matrixWorld); u.sunV.value.copy(U.sunDir.value).transformDirection(camera.matrixWorldInverse); u.reach.value = sun.shadow.camera.right * 1.5; }
        HALOS.forEach((h, i) => { const w = u.at.value[i]; w.w = h.at.w; if (h.at.w > 0) { V3.set(h.at.x, h.at.y, h.at.z).applyMatrix4(camera.matrixWorldInverse); w.x = V3.x; w.y = V3.y; w.z = V3.z; u.col.value[i].set(h.c.r, h.c.g, h.c.b); } });
        draw(mVeil, vol); mCalm.uniforms.t.value = vol.texture; mCalm.uniforms.d.value.set(1 / vol.width, 0); draw(mCalm, vol2); mCalm.uniforms.t.value = vol2.texture; mCalm.uniforms.d.value.set(0, 1 / vol.height); draw(mCalm, vol);
      }
      if (dif) { mWhole.uniforms.t.value = pic; mWhole.uniforms.px.value.set(1 / main.width, 1 / main.height); draw(mWhole, dif); soften(dif, dif2); soften(dif, dif2); }
      if (nook) { const u = mNook.uniforms, e = camera.projectionMatrix.elements; u.px.value.set(1 / main.width, 1 / main.height); u.pj.value.set(1 / e[0], 1 / e[5], 0, 0); u.nf.value.set(camera.near, camera.far); draw(mNook, nook); mEven.uniforms.t.value = nook.texture; mEven.uniforms.d.value.set(1 / nook.width, 0); draw(mEven, nook2); mEven.uniforms.t.value = nook2.texture; mEven.uniforms.d.value.set(0, 1 / nook.height); draw(mEven, nook); }
      if (keep && MIRROR.want) { mKeep.uniforms.nf.value.set(camera.near, camera.far); draw(mKeep, keep); MIRROR.vp.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); MIRROR.on.value = 1; } else MIRROR.on.value = 0;
      const E = mEnd.uniforms; E.rk.value = 0; E.px.value.set(1 / main.width, 1 / main.height); E.nf.value.set(camera.near, camera.far);
      if (ray) { const d = U.sunDir.value; s4.set(d.x, d.y, d.z, 0).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix); const x = s4.x / s4.w * 0.5 + 0.5, y = s4.y / s4.w * 0.5 + 0.5, off = Math.max(Math.abs(x - 0.5), Math.abs(y - 0.5)) - 0.5, k = s4.w > 0 && d.y > -0.05 ? clamp(1 - off / 0.4, 0, 1) * (1 - U.night.value) : 0; if (k > 0.01) { mRay.uniforms.at.value.set(x, y); draw(mRay, ray); soften(ray, ray2); E.rk.value = k * (vol ? 0.34 : 0.55) * GRADE.rays; } }
      E.gSC.value.set(...lay(E.gGain.value, E.gLift.value));
      fx = fx || {}; E.bk.value = GRADE.bloom; E.hurt.value = fx.hurt || 0; E.warp.value = (fx.warp || 0) * 0.12; E.veil.value.set(...(fx.veil || [0, 0, 0, 0]));
      if (low) { draw(mEnd, low); draw(mUp, high); if (high) draw(mKeen, null); if (you) { const auto = renderer.autoClear; renderer.autoClear = false; draw(mOver, null); renderer.autoClear = auto; } } else draw(mEnd, null);
    },
    dispose() { main.depthTexture.dispose(); if (glass_) glass_.depthTexture.dispose(); for (const r of all) r.dispose(); }
  };
}
