/* trails.js — the moving half of what magic looks like: the ribbon a spell drags behind it, and the light, rings, discs and stains
 * that stand still for a moment and are gone.
 *
 * Two meshes, written over each frame. A strip follows where a parcel has been and is torn by noise as it ages, so fire leaves
 * tongues, water a rope, light a clean line and the dark something like smoke; what flies with a purpose has two thin strands
 * wound round it. A card is one flat square with a picture drawn by its shader. Both are laid with premultiplied colour, so that
 * one draw can hold what glows and what covers. magicfx.js says what and when; this only knows how. */
import * as THREE from "three"; import { S } from "../state.js"; import { scene, camera, Q } from "../gfx.js"; import { AIR, NOISE_GLSL, airUniforms } from "../paint.js"; import { rgb } from "../mesh.js"; import { clamp } from "../util.js";

const STRIPS = 90, PTS = 16, CARDS = 150, BLEND = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
let ribbon = null, cards = null, nv = 0, ni = 0, nc = 0; const V = new THREE.Vector3(), T = new THREE.Vector3(), W = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3();
const batch = (n, sizes, idx, vs, fs, order) => {
  const g = new THREE.BufferGeometry(), A = {}; for (const k in sizes) { const a = A[k] = new THREE.BufferAttribute(new Float32Array(n * sizes[k]), sizes[k]); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial(Object.assign({ uniforms: airUniforms(), vertexShader: vs, fragmentShader: fs }, BLEND))); m.frustumCulled = false; m.renderOrder = order; m.visible = false; scene.add(m); return { m, g, A };
};
export function init() {
  { const ix = []; for (let s = 0; s < STRIPS; s++) for (let i = 0; i < PTS - 1; i++) { const v = (s * PTS + i) * 2; ix.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); }
    ribbon = batch(STRIPS * PTS * 2, { position: 3, uvs: 4, ca: 4, cb: 4 }, ix, `attribute vec4 uvs, ca, cb; varying vec4 vU, vA, vB; varying vec3 vR; void main() { vU = uvs; vA = ca; vB = cb; vR = position - cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      `varying vec4 vU, vA, vB; varying vec3 vR; uniform float uTime; ${AIR} ${NOISE_GLSL} void main() { float x = vU.x, e = 1.0 - abs(vU.y), rag = vB.a, s = vU.z, t = uTime;
        float n = vn(vec2(x * 5.0 - t * 5.5 + s, vU.y * 1.6 + s)) * 0.62 + vn(vec2(x * 13.0 - t * 9.0, vU.y * 3.4 - s)) * 0.38;
        float cut = mix(0.0, x * 1.05 + (n - 0.5) * 1.5 * (0.25 + x), rag), a = smoothstep(cut, cut + mix(0.75, 0.3, rag), e) * pow(1.0 - x, 0.75) * smoothstep(0.0, 0.05, x) * vA.a;
        vec3 c = mix(vA.rgb, vB.rgb, clamp(x * 1.25 + (1.0 - e) * 0.5 - 0.15 + (n - 0.5) * 0.5, 0.0, 1.0)); c += vA.rgb * pow(e, 3.0) * (1.0 - x) * 0.9 * vU.w; if (a < 0.004) discard; c = mix(air(c, vR), c, vU.w); gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - vU.w * 0.88)); }`, 10); }
  { const ix = []; for (let i = 0; i < CARDS; i++) { const v = i * 4; ix.push(v, v + 1, v + 2, v, v + 2, v + 3); }
    // kind: 0 halo, 1 disc that turns in on itself, 2 ring, 3 star, 4 scorch, 5 frost, 6 ripple, 7 petals of a blast
    cards = batch(CARDS * 4, { position: 3, uvs: 4, ca: 4, cb: 4 }, ix, `attribute vec4 uvs, ca, cb; varying vec4 vU, vA, vB; varying vec3 vR; void main() { vU = uvs; vA = ca; vB = cb; vR = position - cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      `varying vec4 vU, vA, vB; varying vec3 vR; uniform float uTime, uNight; ${AIR} ${NOISE_GLSL} void main() { vec2 p = vU.xy; float r = length(p), k = vU.z, h = vU.w, g = atan(p.y, p.x), t = uTime, a = 0.0, add = vB.a; vec3 c = vA.rgb; if (r > 1.0) discard;
        if (k < 0.5) { a = pow(1.0 - r, 2.6); c = mix(vB.rgb, vA.rgb, pow(1.0 - r, 1.5)); }
        else if (k < 1.5) { float s = g * 2.0 + 9.0 * pow(r, -0.35) + t * 5.0, n = vn(vec2(cos(s) * 1.6 + r * 7.0, sin(s) * 1.6 - t)) * 0.6 + vn(vec2(cos(s * 2.0) * 3.0, sin(s * 2.0) * 3.0 + r * 9.0)) * 0.4; a = smoothstep(1.0, 0.45, r + (1.0 - n) * 0.32) * smoothstep(0.24, 0.36, r); c = mix(vB.rgb, vA.rgb * 2.2, smoothstep(0.75, 0.34, r) * n); }
        else if (k < 2.5) { float w = 0.05 + 0.2 * (1.0 - h), n = vn(vec2(g * 2.5, h * 3.0)) * 0.5; a = smoothstep(w, 0.0, abs(r - 0.92 + w * 0.6 + n * 0.06)) * (1.0 - h * h); c = mix(vA.rgb * 1.6, vB.rgb, h); }
        else if (k < 3.5) { float s = max(0.0, 1.0 - abs(p.x) * (9.0 + 22.0 * abs(p.y))) * (1.0 - abs(p.y)) + max(0.0, 1.0 - abs(p.y) * (9.0 + 22.0 * abs(p.x))) * (1.0 - abs(p.x)); a = clamp(s + pow(1.0 - r, 5.0) * 1.6, 0.0, 1.5); c = vA.rgb * 1.8; }
        else if (k < 4.5) { float n = vn(p * 3.2 + vA.rg * 9.0) * 0.6 + vn(p * 9.0) * 0.4; a = smoothstep(1.0, 0.25, r + n * 0.55 - 0.12) * 0.8 * (1.0 - h); float em = smoothstep(0.62, 0.78, vn(p * 6.0 + 3.0) + (1.0 - r) * 0.15) * smoothstep(0.55, 0.0, h); c = mix(vec3(0.03, 0.022, 0.02), vA.rgb * 2.4, em); add = em * 0.6; }
        else if (k < 5.5) { float s = abs(sin(g * 3.0 + vn(p * 4.0) * 1.6)), f = vn(vec2(g * 9.0, r * 5.0)); a = smoothstep(1.0, 0.15, r + (1.0 - s) * 0.42 + f * 0.25) * 0.85 * (1.0 - h); c = mix(vB.rgb, vec3(0.93, 0.98, 1.0), s * 0.6 + f * 0.4) * (1.0 - uNight * 0.6); }
        else if (k < 6.5) { a = smoothstep(0.5, 1.0, sin((r - h * 1.1) * 26.0)) * (1.0 - r) * (1.0 - h) * 0.8; c = vA.rgb; }
        else { float n = vn(vec2(g * 3.0 + vA.r * 7.0, 1.0)) * 0.6 + vn(vec2(g * 8.0, 4.0)) * 0.4, l = 0.35 + n * 0.75; a = smoothstep(l, l * 0.35, r) * smoothstep(h * 0.95 - 0.05, h * 0.95 + 0.35, r + 0.28) * (1.0 - h); c = mix(vB.rgb, vA.rgb * 2.4, smoothstep(l, 0.0, r) * (1.0 - h * 0.6)); }
        a *= vA.a; if (a < 0.004) discard; c = mix(air(c, vR), c, add); gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * a, clamp(a, 0.0, 1.0) * (1.0 - add)); }`, 9); }
}

/* ---------------- ribbons ---------------- */
/** pts: [[x, y, z], …] newest first. o: { w, a, b (colours), alpha, add 0..1, rag 0..1, seed }. */
export function strip(pts, o) {
  const n = Math.min(PTS, pts.length); if (!ribbon || n < 2 || nv >= STRIPS * PTS * 2) return; const A = ribbon.A, deep = !Q.post && (o.add == null || o.add > 0.3), a = deep ? dim(rgb(o.a)) : rgb(o.a), b = deep ? dim(rgb(o.b)) : rgb(o.b), al = (o.alpha == null ? 1 : o.alpha) * (Q.post ? 1 : 0.75), step = (pts.length - 1) / (PTS - 1);
  for (let i = 0; i < PTS; i++) {
    const f = i * step, j = Math.min(pts.length - 2, Math.floor(f)), t = f - j, p = pts[j], q = pts[j + 1], x = p[0] + (q[0] - p[0]) * t, y = p[1] + (q[1] - p[1]) * t, z = p[2] + (q[2] - p[2]) * t, u = i / (PTS - 1);
    T.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]); V.set(x - camera.position.x, y - camera.position.y, z - camera.position.z); W.crossVectors(T, V); const l = W.length() || 1, w = o.w * (o.taper ? 1 - u * o.taper : 1 + u * 0.35) * (u < 0.08 ? 0.6 + u * 5 : 1) / l;
    for (const s of [-1, 1]) { const k = nv++; A.position.setXYZ(k, x + W.x * w * s, y + W.y * w * s, z + W.z * w * s); A.uvs.setXYZW(k, u, s, o.seed || 0, o.add == null ? 1 : o.add); A.ca.setXYZW(k, a[0], a[1], a[2], al); A.cb.setXYZW(k, b[0], b[1], b[2], o.rag == null ? 0.6 : o.rag); }
  }
}
/** Two or more thin strands wound about a path. */
export function strands(pts, n, rad, turn, o) {
  if (pts.length < 3) return; for (let s = 0; s < n; s++) { const out = []; for (let i = 0; i < PTS; i++) { const u = i / (PTS - 1), f = u * (pts.length - 1), j = Math.min(pts.length - 2, Math.floor(f)), t = f - j, p = pts[j], q = pts[j + 1]; T.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize(); X.set(0, 1, 0).cross(T); if (X.lengthSq() < 1e-3) X.set(1, 0, 0); X.normalize(); Y.crossVectors(T, X); const a = s / n * 6.283 + u * turn - S.time * 13, r = rad * (0.35 + Math.sin(Math.min(1, u * 1.4) * 2.6) * 0.8), c = Math.cos(a) * r, d = Math.sin(a) * r; out.push([p[0] + (q[0] - p[0]) * t + X.x * c + Y.x * d, p[1] + (q[1] - p[1]) * t + X.y * c + Y.y * d, p[2] + (q[2] - p[2]) * t + X.z * c + Y.z * d]); } strip(out, Object.assign({}, o, { seed: (o.seed || 0) + s * 3.7 })); }
}

/* ---------------- cards ---------------- */
/** A square facing you, or lying in the plane of `x` and `y` (two vectors). h: how far through its life, 0..1. */
export function card(px, py, pz, r, kind, h, a, b, alpha, add, x, y, spin) {
  if (!cards || nc >= CARDS) return; const e = camera.matrixWorld.elements; if (x) { X.set(...x); Y.set(...y); } else { X.set(e[0], e[1], e[2]); Y.set(e[4], e[5], e[6]); } if (spin) { const c = Math.cos(spin), s = Math.sin(spin); V.copy(X); X.multiplyScalar(c).addScaledVector(Y, s); Y.multiplyScalar(c).addScaledVector(V, -s); }
  a = rgb(a); b = rgb(b); if (!Q.post && add > 0.3) { a = dim(a); b = dim(b); alpha *= 0.75; } const A = cards.A; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const k = ni++; A.position.setXYZ(k, px + (X.x * u + Y.x * v) * r, py + (X.y * u + Y.y * v) * r, pz + (X.z * u + Y.z * v) * r); A.uvs.setXYZW(k, u, v, kind, h); A.ca.setXYZW(k, a[0], a[1], a[2], alpha); A.cb.setXYZW(k, b[0], b[1], b[2], add); } nc++;
}
const lasting = [];
/** A card that lives by itself. o: { r0, r1, life, kind, a, b, alpha, add, x, y (plane), ease } */
export function leave(x, y, z, o) { if (lasting.length > 70) lasting.shift(); lasting.push(Object.assign({ x0: x, y0: y, z0: z, t: 0, spin: Math.random() * 6.28 }, o)); }
/** The plane the ground lies in at a point, for whatever is left lying on it. */
export function lie(H, x, z) { const d = 0.6, hx = (H(x + d, z) - H(x - d, z)) / (2 * d), hz = (H(x, z + d) - H(x, z - d)) / (2 * d), a = Math.hypot(1, hx), b = Math.hypot(1, hz); return [[1 / a, hx / a, 0], [0, hz / b, 1 / b]]; }

/** With nothing to roll the brightness off afterwards (Potato), light laid on light is only white: so it starts deeper. */
const dim = (c) => [c[0] * 0.6, c[1] * 0.5, c[2] * 0.5];
export function begin() { nv = ni = nc = 0; }
export function finish(dt) {
  for (let i = lasting.length - 1; i >= 0; i--) { const q = lasting[i]; q.t += dt; const h = q.t / q.life; if (h >= 1) { lasting.splice(i, 1); continue; } const e = 1 - Math.pow(1 - h, q.ease || 2.5); card(q.x0, q.y0, q.z0, q.r0 + (q.r1 - q.r0) * e, q.kind, h, q.a, q.b, q.alpha == null ? 1 : q.alpha, q.add == null ? 1 : q.add, q.x, q.y, q.kind === 4 || q.kind === 5 || q.kind === 7 ? q.spin : 0); }
  for (const [B, n, idx] of [[ribbon, nv, nv / (PTS * 2) * (PTS - 1) * 6], [cards, ni, nc * 6]]) { if (!B) continue; B.m.visible = n > 0; if (!n) continue; B.g.setDrawRange(0, idx); for (const k in B.A) { const a = B.A[k]; a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } }
}
export const rich = () => Q.motes > 0.3; void clamp;
