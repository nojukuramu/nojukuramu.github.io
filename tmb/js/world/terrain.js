/* terrain.js — the ground you see and the ground you stand on.
 *
 * Three sizes of it at once: chunks of 64 m round you, tiles of 256 m to the edge of the view, and the whole
 * continent as one coarse sheet behind them, so from any hill you see the real mountains and the real sea.
 * A smaller size punches its own square out of the larger one (paint.js, clip) only when every piece of that
 * square has arrived, so nothing flickers and nothing is ever missing.
 *
 * Near heights also go into a texture that wraps round the world, two metres to a pixel: the grass grows out
 * of it and the water knows its own depth from it, with nothing moved by the processor. */

import * as THREE from "three";
import { scene, renderer, Q, viewFar } from "../gfx.js";
import { paint, U } from "../paint.js";
import { JOBS, NEAR_N, MID, MID_N, FAR_N } from "./tiles.js";
import { CHUNK, height as trueHeight } from "./geo.js";
import { emit, on } from "../state.js";

/* ---------------- the helper ---------------- */
let worker = null, waiting = new Map(), jobId = 1, failed = false;
const slow = [];
function hire() {
  try {
    worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
    worker.onmessage = (e) => { const d = e.data; if (d.ready) return; const fn = waiting.get(d.id); waiting.delete(d.id); if (fn) fn.done(d.r); };
    worker.onerror = () => { failed = true; for (const [, w] of waiting) slow.push(w); waiting.clear(); };
  } catch (e) { failed = true; }
}
function ask(job, a, b, done) { const w = { job, a, b, done }; if (failed || !worker) { slow.push(w); return; } const id = jobId++; waiting.set(id, w); worker.postMessage({ id, job, a, b }); }
const pending = () => waiting.size + slow.length;

/* ---------------- shared pieces ---------------- */
function gridIndex(m) { const ix = m * m > 65535 ? new Uint32Array((m - 1) * (m - 1) * 6) : new Uint16Array((m - 1) * (m - 1) * 6); let k = 0; for (let j = 0; j < m - 1; j++) for (let i = 0; i < m - 1; i++) { const a = j * m + i, b = a + 1, c = a + m, d = c + 1; ix[k++] = a; ix[k++] = c; ix[k++] = b; ix[k++] = b; ix[k++] = c; ix[k++] = d; } return new THREE.BufferAttribute(ix, 1); }
/* The scans, laid by how much of each the ground says there is. Grass is laid twice, at two sizes and turned, and the
   two traded by a slow noise, or the eye finds the tile. Cliffs take their beds from the side, never stretched. */
const LAND = `{ vec4 q = vSplat; vec2 q2 = vSplat2; float dd = length(vWorld - cameraPosition), kk = 1.0 - smoothstep(60.0, 420.0, dd), big = vn(vWorld.xz * 0.045), fray = (vn(vWorld.xz * 1.9) - 0.5) * 0.5; vec3 upN = vec3(0.0, 1.0, 0.0); vec3 c = vec3(1.0), rp = vec3(vWorld.x * 0.8 - vWorld.z * 0.6, vWorld.y, vWorld.x * 0.6 + vWorld.z * 0.8) * 0.37, rx = vec3(tdx.x * 0.8 - tdx.z * 0.6, tdx.y, tdx.x * 0.6 + tdx.z * 0.8) * 0.37, ry = vec3(tdy.x * 0.8 - tdy.z * 0.6, tdy.y, tdy.x * 0.6 + tdy.z * 0.8) * 0.37;
  float rock = smoothstep(0.3, 0.62, q.y + fray), road = smoothstep(0.35, 0.65, q.w + fray), sand = smoothstep(0.3, 0.7, q.z + fray), soil = smoothstep(0.35, 0.75, q.x + fray), town = smoothstep(0.4, 0.6, q2.x + fray * 0.8), snow = smoothstep(0.3, 0.7, q2.y + fray);
  if (rock < 0.99) { c = mix(lay(0.0, vWorld, tdx, tdy, upN, 0.5), lay(0.0, rp, rx, ry, upN, 0.35), smoothstep(0.35, 0.65, big));
    if (soil > 0.01) c = mix(c, lay(18.0, vWorld, tdx, tdy, upN, 0.6), soil); if (sand > 0.01) c = mix(c, lay(4.0, vWorld, tdx, tdy, upN, 0.6), sand); if (road > 0.01) c = mix(c, lay(5.0, vWorld, tdx, tdy, upN, 0.8), road);
    if (town > 0.01) c = mix(c, lay(7.0, vWorld, tdx, tdy, upN, 1.0), town); if (snow > 0.01) c = mix(c, lay(6.0, vWorld, tdx, tdy, upN, 0.5), snow); }
  if (rock > 0.01) { vec3 cl = lay(3.0, vWorld, tdx, tdy, wn, 1.0) * mix(vec3(1.0), lay(2.0, vWorld * 0.31, tdx * 0.31, tdy * 0.31, wn, 0.7), 0.7); c = mix(c, cl, rock); }
  diffuseColor.rgb *= mix(mix(vec3(1.0), c, 0.35), c, kk) * (0.9 + 0.2 * big); diffuseColor.rgb *= 1.0 - uRain * 0.28; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.64, 0.66), smoothstep(0.5, -0.1, vWorld.y)); }`;
let nearMat, midMat, farMat, nearIx, midIx;
const near = new Map(), mid = new Map();
const nKey = (x, z) => x * 65536 + z;
export const TEX = 512;
export let groundTex = null;
let farMesh = null, radius = 3, midR = 3, at = [1e9, 1e9], midAt = [1e9, 1e9];

export function init() {
  hire();
  nearMat = paint({ detail: LAND, ground: true, rim: 0.04 }); midMat = paint({ detail: LAND, ground: true, clip: 1, rim: 0.04 }); farMat = paint({ clip: 2, rim: 0.04 });
  nearIx = gridIndex(NEAR_N + 3); midIx = gridIndex(MID_N + 3);
  groundTex = new THREE.DataTexture(new Float32Array(TEX * TEX * 4), TEX, TEX, THREE.RGBAFormat, THREE.FloatType);
  groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping; groundTex.needsUpdate = true; renderer.initTexture(groundTex);
  ask("far", 0, 0, (r) => { farMesh = new THREE.Mesh(sheetGeo(r, gridIndex(FAR_N + 3)), farMat); farMesh.position.y = -3; farMesh.frustumCulled = false; farMesh.matrixAutoUpdate = false; farMesh.updateMatrix(); scene.add(farMesh); emit("farReady"); });
  on("quality", resize); resize();
}
function resize() { radius = Q.detail || 3; midR = Math.max(1, Math.ceil(viewFar() / MID)); at = [1e9, 1e9]; midAt = [1e9, 1e9]; }
function sheetGeo(r, ix) {
  const g = new THREE.BufferGeometry(), n = r.pos.length / 3;
  g.setAttribute("position", new THREE.BufferAttribute(r.pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(r.nor, 3)); g.setAttribute("color", new THREE.BufferAttribute(r.col, 3));
  g.setAttribute("aux", new THREE.BufferAttribute(new Uint8Array(n * 3), 3)); g.setAttribute("splat", new THREE.BufferAttribute(r.spl, 4, true)); g.setAttribute("splat2", new THREE.BufferAttribute(r.spl2, 2, true)); g.setIndex(ix); g.computeBoundingSphere(); return g;
}

/* ---------------- the heights everything stands on ---------------- */
const P = NEAR_N + 1, STEP = CHUNK / NEAR_N;
let lastKey = NaN, lastH = null;
export function height(x, z) {
  const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK), k = nKey(cx, cz);
  if (k !== lastKey) { const c = near.get(k); if (!c || !c.h) return trueHeight(x, z); lastKey = k; lastH = c.h; }
  // the same triangles the ground is drawn with, so feet meet what eyes see
  const u = (x - cx * CHUNK) / STEP, v = (z - cz * CHUNK) / STEP, i = Math.min(NEAR_N - 1, u | 0), j = Math.min(NEAR_N - 1, v | 0), fu = u - i, fv = v - j, a = j * P + i, h = lastH;
  return fu + fv <= 1 ? h[a] + (h[a + 1] - h[a]) * fu + (h[a + P] - h[a]) * fv : h[a + P + 1] + (h[a + P] - h[a + P + 1]) * (1 - fu) + (h[a + 1] - h[a + P + 1]) * (1 - fv);
}
export function fuel(x, z) { const c = near.get(nKey(Math.floor(x / CHUNK), Math.floor(z / CHUNK))); if (!c || !c.fuel) return 0.4; const i = Math.min(NEAR_N - 1, Math.floor((x / CHUNK - Math.floor(x / CHUNK)) * NEAR_N)), j = Math.min(NEAR_N - 1, Math.floor((z / CHUNK - Math.floor(z / CHUNK)) * NEAR_N)); return c.fuel[j * NEAR_N + i] / 255; }

/* ---------------- keeping up with you ---------------- */
export function update(x, z, hurry) {
  // where workers are refused: one piece a frame, here
  if (slow.length) { const n = hurry ? 4 : 1; for (let i = 0; i < n && slow.length; i++) { const w = slow.shift(); w.done(JOBS[w.job](w.a, w.b)); } }
  const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK), tx = Math.floor(x / MID), tz = Math.floor(z / MID);
  if (cx !== at[0] || cz !== at[1]) {
    at = [cx, cz];
    const want = [];
    for (let j = -radius; j <= radius; j++) for (let i = -radius; i <= radius; i++) if (!near.has(nKey(cx + i, cz + j))) want.push([i * i + j * j, cx + i, cz + j]);
    want.sort((a, b) => a[0] - b[0]);
    for (const [, i, j] of want) { const c = { cx: i, cz: j, mesh: null, h: null, flora: null }; near.set(nKey(i, j), c); ask("near", i, j, (r) => arrive(c, r)); }
    ring();
  }
  if (tx !== midAt[0] || tz !== midAt[1]) {
    midAt = [tx, tz];
    const want = [];
    for (let j = -midR; j <= midR; j++) for (let i = -midR; i <= midR; i++) if (!mid.has(nKey(tx + i, tz + j))) want.push([i * i + j * j, tx + i, tz + j]);
    want.sort((a, b) => a[0] - b[0]);
    for (const [, i, j] of want) { const c = { cx: i, cz: j, mesh: null }; mid.set(nKey(i, j), c); ask("mid", i, j, (r) => arriveMid(c, r)); }
    for (const [k, c] of mid) if (Math.max(Math.abs(c.cx - tx), Math.abs(c.cz - tz)) > midR + 1) { drop(c); mid.delete(k); emit("midGone", c); }
    midRing();
  }
}
function drop(c) { c.gone = true; if (c.mesh) { scene.remove(c.mesh); c.mesh.geometry.dispose(); c.mesh = null; } }
function arrive(c, r) {
  if (c.gone) return;
  c.mesh = new THREE.Mesh(sheetGeo(r, nearIx), nearMat); c.mesh.receiveShadow = true; c.mesh.matrixAutoUpdate = false; scene.add(c.mesh);
  c.h = r.h; c.fuel = r.fuel; c.flora = r.flora; lastKey = NaN;
  const src = new THREE.DataTexture(r.tex, NEAR_N, NEAR_N, THREE.RGBAFormat, THREE.FloatType), wrap = (v) => ((v * NEAR_N) % TEX + TEX) % TEX;
  renderer.copyTextureToTexture(new THREE.Vector2(wrap(c.cx), wrap(c.cz)), src, groundTex);
  emit("chunk", c); ring();
}
function arriveMid(c, r) { if (c.gone) return; c.mesh = new THREE.Mesh(sheetGeo(r, midIx), midMat); c.mesh.receiveShadow = false; c.mesh.matrixAutoUpdate = false; scene.add(c.mesh); c.flora = r.flora; emit("mid", c); midRing(); }
/* The square punched out of the next size moves only when all of it is here; only then does what is behind go. */
function ring() {
  for (let j = -radius; j <= radius; j++) for (let i = -radius; i <= radius; i++) { const c = near.get(nKey(at[0] + i, at[1] + j)); if (!c || !c.mesh) return; }
  U.clip0.value.set((at[0] - radius) * CHUNK, (at[1] - radius) * CHUNK, (at[0] + radius + 1) * CHUNK, (at[1] + radius + 1) * CHUNK);
  for (const [k, c] of near) if (Math.max(Math.abs(c.cx - at[0]), Math.abs(c.cz - at[1])) > radius) { drop(c); near.delete(k); lastKey = NaN; emit("chunkGone", c); }
}
function midRing() {
  for (let j = -midR; j <= midR; j++) for (let i = -midR; i <= midR; i++) { const c = mid.get(nKey(midAt[0] + i, midAt[1] + j)); if (!c || !c.mesh) return; }
  U.clip1.value.set((midAt[0] - midR) * MID, (midAt[1] - midR) * MID, (midAt[0] + midR + 1) * MID, (midAt[1] + midR + 1) * MID);
}
/** How much of the ground round here has arrived, 0..1. */
export function readiness() { let n = 0, t = 0; for (const c of near.values()) { t++; if (c.mesh) n++; } for (const c of mid.values()) if (Math.max(Math.abs(c.cx - midAt[0]), Math.abs(c.cz - midAt[1])) <= 1) { t++; if (c.mesh) n++; } return t ? (n + (farMesh ? 1 : 0)) / (t + 1) : 0; }
export const chunkAt = (x, z) => near.get(nKey(Math.floor(x / CHUNK), Math.floor(z / CHUNK)));
export const chunks = () => near.values();
export const busy = pending;
