/* seals.js — a seal hung in the air over every door that is open to you, seen from the gate and over the roofs.
 *
 * The lamp at the door (build.js, hangSign) is for the street you are in; this is for the one you are not. It is the badge the
 * map prints (ui/seal.js), on one sheet, and every one in sight is a single instanced draw. A seal grows a little with distance
 * so that a bed is still a bed from the far wall, and it lights itself after dark. It stands in the world and not on the glass:
 * a tower in front of one hides it.
 *
 * Also here, being the same errand: the way to one of them. S.way is what the map was asked to show; it goes on the compass
 * and both maps (quests.js marks()), its seal beats, and it is dropped when you get there. */
import * as THREE from "three"; import { scene } from "../gfx.js"; import { airUniforms, NOISE_GLSL, AIR } from "../paint.js"; import { S, emit, on } from "../state.js"; import { save } from "../save.js"; import { up } from "./towns.js"; import { stationTarget } from "./railstops.js"; import { stations } from "./railroute.js"; import { KINDS, facsOf } from "../facilities.js"; import { seal } from "../ui/seal.js";
const MAX = 96, SEE = 230, COLS = 4, ROWS = Math.ceil(KINDS.length / COLS), CELL = 160; let mesh = null, stale = true, list = [], wait = 0;
function sheet() { const c = document.createElement("canvas"); c.width = CELL * COLS; c.height = CELL * ROWS; const x = c.getContext("2d"); KINDS.forEach((k, i) => seal(x, k, (i % COLS + 0.5) * CELL, (Math.floor(i / COLS) + 1) * CELL - 5, 57, { point: true })); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function make() {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute("at", new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3)); g.setAttribute("k", new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3)); g.instanceCount = 0;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: Object.assign(airUniforms(), { uMap: { value: sheet() } }), vertexShader: `attribute vec3 at, k; varying vec2 vU; varying vec3 vP; varying float vA; uniform float uTime;
  void main() {
    float d = distance(at, cameraPosition), s = 1.25 * clamp(d / 18.0, 1.0, 5.2) * (1.0 + k.z * (0.18 + 0.1 * sin(uTime * 4.0))); vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vP = at + vec3(0.0, sin(uTime * 0.9 + k.y) * 0.14, 0.0) + r * position.x * s + vec3(0.0, position.y * s, 0.0); vA = smoothstep(${SEE}.0, ${SEE - 45}.0, d); vU = (vec2(mod(k.x, ${COLS}.0), ${ROWS - 1}.0 - floor(k.x / ${COLS}.0)) + vec2(position.x + 0.5, position.y)) / vec2(${COLS}.0, ${ROWS}.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`, fragmentShader: `varying vec2 vU; varying vec3 vP; varying float vA; uniform mediump sampler2D uMap; uniform float uNight; ${NOISE_GLSL} ${AIR}
  void main() { vec4 t = texture2D(uMap, vU); if (t.a * vA < 0.02) discard; vec3 c = t.rgb * mix(0.95, 1.15, uNight); gl_FragColor = vec4(mix(c, air(c, vP - cameraPosition), 0.5), t.a * vA);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }` });
  mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 8; scene.add(mesh);
}
export function init() { make(); stale = true; }
on("placeUp", () => { stale = true; }); on("placeDown", () => { stale = true; });
/** Over the roof of whatever stands behind a door: the highest wall there, and a bit. */
function over(t, s) {
  const y0 = s.y || 0; let top = y0 + 3.2; const sn = Math.sin(s.yaw || 0), cs = Math.cos(s.yaw || 0), P = [0, 2.4, 4.6].map((q) => [s.x - sn * q, s.z - cs * q]);
  for (const b of t.solids) { if (b.max[1] <= top || b.max[1] > y0 + 22 || b.min[1] > y0 + 18) continue; for (const [x, z] of P) if (x > b.min[0] && x < b.max[0] && z > b.min[2] && z < b.max[2]) { top = b.max[1]; break; } } return [P[1][0], top + 0.7, P[1][1]];
}
function gather() {
  stale = false; list = []; for (const t of up.values()) if (t.spots && t.p.id) for (const { k, s } of facsOf(t.spots)) { const [x, y, z] = k === "stone" ? [s.x, (s.y || 0) + 4.4, s.z] : over(t, s); list.push({ k, x, y, z, at: s }); }
  for (const q of stations) { const at = stationTarget(q); list.push({ k: "station", ...at, y: q.y + 13, at }); }
}
export const wayTo = (o) => { S.way = o; emit("way", o); };
export function update(dt, me) { const w = S.way; if (w && Math.hypot(w.x - me.x, w.z - me.z) < (w.fac === "station" ? 14 : 5)) { S.way = null; emit("say", "Here it is: " + w.name + "."); } void dt; }
/** Which are near enough to print, a few times a second; the shader does the rest. */
export function far(dt) {
  if (!mesh) return; const show = save.settings.seals !== false && S.mode === "play"; mesh.visible = show; if (!show) return; if (stale) { gather(); wait = 0; } wait -= dt; if (wait > 0) return; wait = 0.3;
  const g = mesh.geometry, A = g.attributes.at, K = g.attributes.k, w = S.way; let l = list.map((q) => [Math.hypot(q.x - S.cam.x, q.z - S.cam.z), q]).filter(([d]) => d < SEE).sort((a, b) => b[0] - a[0]); if (l.length > MAX) l = l.slice(-MAX);
  l.forEach(([, q], i) => { A.setXYZ(i, q.x, q.y, q.z); K.setXYZ(i, KINDS.indexOf(q.k), (q.x * 1.7 + q.z) % 6.28, w && w.fac === q.k && Math.hypot(w.x - q.at.x, w.z - q.at.z) < 6 ? 1 : 0); }); g.instanceCount = l.length; A.needsUpdate = K.needsUpdate = true;
}
export function marks() { return S.way ? [Object.assign({ kind: "way" }, S.way)] : []; }
export function clear() { S.way = null; }
