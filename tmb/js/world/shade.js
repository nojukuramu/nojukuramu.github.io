/* shade.js — ambient occlusion that costs nothing to look at.
 *
 * No screen-space pass: that is paid for again every frame, and paid most by the phones that can least afford it. Here the
 * dark in a corner is worked out once, when the corner is built, and kept in its colours: walls and streets by how much of
 * the sky the houses round them hide, trees by how deep in the crown a leaf sits. The ground under trunks is done the same
 * way by the worker (tiles.js). What moves cannot be baked, so people and beasts get a soft dark spot under them instead,
 * all of them in one draw; on Potato, where there are no shadows, it is what keeps their feet on the floor.
 *
 * Written new: Hacks bakes light into fixed rooms through a lightmap, which a continent that builds itself as you walk
 * has no texture to keep in. */
import * as THREE from "three"; import { S } from "../state.js"; import { scene } from "../gfx.js"; import { height } from "./terrain.js"; import { lies } from "../flesh.js"; import { clamp, smooth } from "../util.js"; import { airUniforms } from "../paint.js";

/* Eight ways to look, three steps each: near enough for a doorway, far enough for a street. */
const DIR = []; for (let i = 0; i < 8; i++) DIR.push([Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]); const STEP = [0.8, 2.1, 4.6];
/** How high the solids of a place stand, on a grid of a metre: { x0, z0, w, d, top, low }. */
export function relief(solids) {
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; const l = solids.filter((b) => b.min && b.max && !b.stair /* its treads are inside it */ && b.max[1] - b.min[1] > 0.5 && b.max[0] - b.min[0] < 60 && b.max[2] - b.min[2] < 60); if (!l.length) return null;
  for (const b of l) { x0 = Math.min(x0, b.min[0]); z0 = Math.min(z0, b.min[2]); x1 = Math.max(x1, b.max[0]); z1 = Math.max(z1, b.max[2]); } x0 = Math.floor(x0) - 6; z0 = Math.floor(z0) - 6; const w = Math.ceil(x1) + 7 - x0, d = Math.ceil(z1) + 7 - z0; if (w * d > 6e5) return null;
  const top = new Float32Array(w * d).fill(-1e4), low = new Float32Array(w * d).fill(1e4);
  for (const b of l) for (let j = Math.floor(b.min[2] + 0.35 - z0); j <= b.max[2] - 0.35 - z0; j++) for (let i = Math.floor(b.min[0] + 0.35 - x0); i <= b.max[0] - 0.35 - x0; i++) { const k = j * w + i; if (b.max[1] > top[k]) top[k] = b.max[1]; if (b.min[1] < low[k]) low[k] = b.min[1]; }
  return { x0, z0, w, d, top, low };
}
/** How open the sky is from here, 0.54 shut in .. 1 clear. (nx, nz): which way the surface faces, 0 0 for the ground. */
export function open(R, x, y, z, nx, nz) {
  const flat = nx * nx + nz * nz < 0.2, w = R.w, d = R.d, top = R.top; let sum = 0, n = 0; if (!flat) { x += nx * 0.7; z += nz * 0.7; } x -= R.x0; z -= R.z0;
  for (let q = 0; q < 8; q++) { const a = DIR[q][0], b = DIR[q][1]; if (!flat && a * nx + b * nz < 0.1) continue; let up = 0; for (let e = 0; e < 3; e++) { const s = STEP[e], i = (x + a * s) | 0, j = (z + b * s) | 0; if (i < 0 || j < 0 || i >= w || j >= d) continue; const k = j * w + i, h = top[k] - y; if (h > 0.3) { const t = h / Math.sqrt(h * h + s * s) * (R.low[k] > y + 2.2 ? 0.55 : 1); if (t > up) up = t; } } sum += up; n++; }
  return n ? 1 - 0.46 * Math.pow(sum / n, 1.3) : 1;
}
/** Into a part's own colours, before it is sent to the card, for `ms` at most: false while there is more to do. Lamps and lit
 *  windows (aux.x) keep their light. Points a hand apart that face the same way share an answer: a window frame is forty of them. */
export function bake(g, R, ms) {
  if (!R) return true; const p = g.attributes.position.array, n = g.attributes.normal.array, c = g.attributes.color.array, a = g.attributes.aux.array, end = performance.now() + (ms || 1e9), B = g.userData; let i = B.ao || 0, X = 1e9, Y = 0, Z = 0, U = 0, V = 0, k = 1;
  for (; i < p.length; i += 3) {
    if (i % 1536 === 0 && performance.now() > end) { B.ao = i; return false; } if (a[i] > 0.05) continue;
    const x = p[i], y = p[i + 1], z = p[i + 2], ny = n[i + 1], up = ny > 0.75 || ny < -0.75, u = up ? 0 : n[i], v = up ? 0 : n[i + 2];
    if (Math.abs(x - X) + Math.abs(z - Z) > 0.7 || Math.abs(y - Y) > 0.8 || Math.abs(u - U) + Math.abs(v - V) > 0.35) { X = x; Y = y; Z = z; U = u; V = v; k = open(R, x, y + 0.1, z, u, v); }
    const f = ny < -0.6 ? k * 0.78 : k; if (f < 0.995) { c[i] *= f; c[i + 1] *= f * 0.99; c[i + 2] *= Math.min(1, f * 1.03); }
  } B.ao = i; return true;
}
/** The same for a square of ground, a chunk that a place stands on. */
export function bakeGround(mesh, R) {
  const g = mesh.geometry, p = g.attributes.position.array, C = g.attributes.color, c = C.array; let any = false;
  for (let i = 0; i < p.length; i += 3) { const x = p[i] - R.x0, z = p[i + 2] - R.z0; if (x < 0 || z < 0 || x >= R.w || z >= R.d) continue; const k = open(R, p[i], p[i + 1] + 0.1, p[i + 2], 0, 0); if (k < 0.995) { any = true; c[i] *= k; c[i + 1] *= k; c[i + 2] *= Math.min(1, k * 1.03); } } if (any) C.needsUpdate = true;
}
/** A tree, once: leaves deep in the crown and under it are darker than the ones the sky can see. Shared by every tree of its kind. */
export function bakeTree(g) {
  const P = g.attributes.position, A = g.attributes.aux, C = g.attributes.color; if (!P || !A || !C) return g; let y0 = 1e9, y1 = -1e9, r = 0; for (let i = 0; i < P.count; i++) if (A.getZ(i) < -0.5) { y0 = Math.min(y0, P.getY(i)); y1 = Math.max(y1, P.getY(i)); r = Math.max(r, Math.hypot(P.getX(i), P.getZ(i))); } if (y1 < y0) return g; const m = (y0 + y1) / 2, h = Math.max(0.2, (y1 - y0) / 2);
  for (let i = 0; i < P.count; i++) { const y = P.getY(i), q = Math.hypot(P.getX(i), P.getZ(i)); let k; if (A.getZ(i) < -0.5) k = 0.56 + 0.44 * clamp(smooth(0.3, 1, Math.hypot(q / r, (y - m) / h)) * 0.6 + smooth(-0.9, 0.7, (y - m) / h) * 0.5, 0, 1); else k = 1 - 0.38 * smooth(y0 - h * 0.35, y0 + h * 0.3, y); C.setXYZ(i, C.getX(i) * k, C.getY(i) * k, C.getZ(i) * k); } return g;
}

/* ---------------- a dark spot under everybody ---------------- */
const MAX = 96, M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(); let spots = null;
function make() {
  const g = new THREE.PlaneGeometry(2, 2); g.rotateX(-Math.PI / 2); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, uniforms: airUniforms(),
    vertexShader: "attribute float dark; varying vec2 vU; varying float vD; uniform float fogFar; void main() { vU = uv * 2.0 - 1.0; vec4 w = instanceMatrix * vec4(position, 1.0); vD = dark * (1.0 - smoothstep(28.0, 60.0, distance(w.xyz, cameraPosition))); gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: "varying vec2 vU; varying float vD; void main() { float k = 1.0 - dot(vU, vU); if (k <= 0.0) discard; gl_FragColor = vec4(0.03, 0.025, 0.06, k * k * vD); }" });
  spots = new THREE.InstancedMesh(g, m, MAX); spots.geometry.setAttribute("dark", new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1)); spots.frustumCulled = false; spots.renderOrder = 1; scene.add(spots);
}
export function update() {
  if (!spots) make(); const d = spots.geometry.attributes.dark; let n = 0; const at = { x: 0, y: 0, z: 0 }, put = (q) => {
    let b = q; const f = q && q.dead && q.fig, X_ = f && lies(f.body || f); if (X_) { at.x = X_[0]; at.y = height(X_[0], X_[2]); at.z = X_[2]; at.r = q.r; at.fig = q.fig; at.onGround = true; b = at; } // whoever fell is where they fell
    if (n >= MAX || !b || b.gone || b.y == null || Math.hypot(b.x - S.cam.x, b.z - S.cam.z) > 60 || b.fig && b.fig.root && !b.fig.root.visible) return; const g = height(b.x, b.z), y = b.onGround || Math.abs(b.y - g) < 0.3 ? b.y : b.y > g ? g : b.y, up = b.y - y; if (up > 7 || g < -0.1 && y <= g + 0.2) return;
    const r = (b.r || 0.35) * 1.75 * (1 + up * 0.12), e = 0.5, on = Math.abs(y - g) < 0.35; Y.set(on ? height(b.x - e, b.z) - height(b.x + e, b.z) : 0, 2 * e, on ? height(b.x, b.z - e) - height(b.x, b.z + e) : 0).normalize(); X.set(1, 0, 0).addScaledVector(Y, -Y.x).normalize(); Z.crossVectors(X, Y); M.makeBasis(X.multiplyScalar(r), Y, Z.multiplyScalar(r)); M.setPosition(b.x, y + 0.035, b.z); spots.setMatrixAt(n, M); d.array[n++] = 0.62 * (1 - up / 7); };
  if (S.mode !== "title") { put(S.me); for (const b of S.foes) put(b); for (const b of S.folk) put(b); } spots.count = n; spots.visible = n > 0; if (n) { spots.instanceMatrix.needsUpdate = true; d.needsUpdate = true; }
}
