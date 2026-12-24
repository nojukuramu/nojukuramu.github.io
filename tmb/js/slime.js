/* slime.js — jelly: every slime in sight, from a slimelet to the one that ate a town's well, in one draw.
 *
 * The old slime was a ball with a face painted on. This is a body of water with a skin: it hangs over its own foot, shivers
 * when it lands, and you can see into it. What makes it look wet is worked out for each point of the skin: how much jelly
 * the eye looks through (thin at the edge, deep in the middle), the heart hanging inside (a ray meets a ball, and is bent a
 * little on the way in), bubbles going up, the light that comes out on the side away from the sun, and a hard white shine.
 * It really is see-through as well, so what a king has swallowed can be read in him. Nothing here knows about foes. */
import * as THREE from "three"; import { U, AIR, NOISE_GLSL } from "./paint.js"; import { scene, camera } from "./gfx.js"; import { clamp, damp } from "./util.js"; import { rgb } from "./mesh.js"; import * as swarm from "./swarm.js";

const all = new Set(); let M = null, cap = 0; const N_ = 5;
const VS = `
attribute vec4 iA, iB, iC, iT, iE; varying vec3 vP, vN, vW, vCol; varying vec4 vT, vE; varying float vS; uniform float uTime;
vec3 form(vec3 d, float ph, vec4 b, float big) { // d: a direction; out: the skin. Flat underneath, wide low down, and never still
  float y = d.y, r = 1.0 + 0.10 * smoothstep(0.5, -0.5, y) - 0.05 * smoothstep(0.2, 1.0, y); vec3 p = d * r; p.y = p.y < -0.52 ? -0.52 + (p.y + 0.52) * 0.12 : p.y; p.y = (p.y + 0.58) * 0.86;
  float w = 0.018 + b.w * 0.07; p += d * w * (sin(uTime * 3.1 + d.x * 4.0 + ph) * sin(uTime * 2.3 + d.z * 5.0 + ph * 1.7) + 0.6 * sin(uTime * 5.3 + y * 7.0 + ph)) * smoothstep(-0.5, 0.2, y);
  float skirt = smoothstep(0.34, 0.0, p.y); p.xz *= 1.0 + skirt * (0.10 + 0.05 * sin(atan(d.z, d.x) * 7.0 + ph + uTime * 0.7) + 0.03 * sin(atan(d.z, d.x) * 13.0 - ph)) * (1.0 + big * 0.4);
  p.y *= 1.0 + b.x; p.xz *= 1.0 - b.x * 0.45; p.xz += b.yz * p.y * p.y; return p; }
void main() {
  vec3 d = normalize(position), t1 = normalize(abs(d.y) < 0.95 ? cross(d, vec3(0.0, 1.0, 0.0)) : vec3(1.0, 0.0, 0.0)), t2 = cross(d, t1); float e = 0.05, ph = iE.x; vec3 p = form(d, ph, iB, iE.y), a = form(normalize(d + t1 * e), ph, iB, iE.y), b = form(normalize(d + t2 * e), ph, iB, iE.y); vec3 n = normalize(cross(a - p, b - p)); if (dot(n, d) < 0.0) n = -n;
  float c = cos(iC.w), s = sin(iC.w); mat3 R = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); vP = p; vN = n; vS = iA.w; vCol = iC.rgb; vT = iT; vE = iE; vec3 w = R * p * iA.w + iA.xyz; vW = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); vN = R * n; vP = p; }`;
const FS = `
precision highp float; varying vec3 vP, vN, vW, vCol; varying vec4 vT, vE; varying float vS; uniform float uTime, uNight; uniform vec3 sunCol, uSky; uniform mat4 viewMatrix_;
${AIR.replace("uniform vec3 fogColor, sunDir, glowCol;", "uniform vec3 fogColor, sunDir, glowCol;")} ${NOISE_GLSL}
void main() {
  if (vE.z < 0.999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > vE.z) discard;
  vec3 V = normalize(cameraPosition - vW), N = normalize(vN); float nv = max(dot(N, V), 0.0), rim = pow(1.0 - nv, 2.4), day = 1.0 - uNight * 0.75, wrap = dot(N, sunDir) * 0.5 + 0.5, back = pow(max(dot(-V, normalize(sunDir + N * 0.35)), 0.0), 2.0), y = clamp(vP.y / 1.3, 0.0, 1.0);
  vec3 deep = vCol * vCol * 0.62, mid = vCol, lit = mix(vCol, vec3(1.0), 0.42); vec3 amb = mix(uSky, vec3(0.8), 0.4) * (0.35 + 0.65 * day); float ns = smoothstep(0.35, 0.6, wrap) * 0.6 + smoothstep(0.75, 0.9, wrap) * 0.4;
  // looking into it: the ray bends at the skin and goes on in the body's own measure
  float c = cos(vE.w), s = sin(vE.w); vec3 rd = refract(-V, N, 0.86); rd = vec3(rd.x * c - rd.z * s, rd.y, rd.x * s + rd.z * c); vec3 ro = vP; float thick = 2.0 * nv;
  vec3 col = mix(lit, mix(mid, deep, smoothstep(0.4, 1.7, thick) * 0.75), smoothstep(0.0, 0.8, nv)) * (amb * 0.75 + sunCol * day * (0.30 + 0.45 * ns)); col += lit * sunCol * day * (1.0 - y) * (1.0 - y) * 0.34 * (0.4 + 0.6 * nv) + lit * back * sunCol * day * 0.5;
  float a = mix(0.62, 0.97, rim) ;
  // bubbles, going up
  for (int i = 0; i < 7; i++) { float f = float(i), k = fract(uTime * (0.09 + 0.03 * h21(vec2(f, 3.1))) + h21(vec2(f, vE.x))); vec3 o = vec3((h21(vec2(f, 1.7)) - 0.5) * 0.95, 0.1 + k * 0.95, (h21(vec2(f, 9.3)) - 0.5) * 0.95) - ro; float r = 0.022 + 0.034 * h21(vec2(f, 5.5)), t = dot(o, rd); if (t > 0.0) { float d = length(o - rd * t) / r; col += lit * (smoothstep(1.0, 0.82, d) * smoothstep(0.55, 0.95, d) * 0.55 + smoothstep(0.35, 0.0, length((o - rd * t) / r + vec3(0.3, -0.4, 0.0))) * 0.6) * day * smoothstep(1.0, 0.8, k); } }
  // the heart
  { vec3 q = vec3(0.05 * sin(uTime * 1.1 + vE.x), 0.5 + 0.05 * sin(uTime * 1.7 + vE.x), 0.05 * cos(uTime * 0.9)) - ro; float t = max(dot(q, rd), 0.0), d = length(q - rd * t), beat = 1.0 + 0.10 * pow(max(sin(uTime * 2.6 + vE.x), 0.0), 6.0), r = 0.21 * beat; vec3 hot = mix(vCol, vec3(1.0, 0.98, 0.9), 0.55); float g = smoothstep(r * 3.1, 0.0, d); col += vCol * g * g * 0.85; float in_ = smoothstep(r, r * 0.86, d); col = mix(col, hot * (0.75 + 0.6 * smoothstep(r, 0.0, d)) * (0.9 + 0.25 * vn(vec2(atan(q.x, q.z) * 2.0 + uTime * 0.6, q.y * 9.0))), in_ * 0.82); a = max(a, in_ * 0.95); }
  // two eyes, a little under the skin, that look where it is going
  if (vE.y < 1.5) for (int i = 0; i < 2; i++) { float sx = i == 0 ? -1.0 : 1.0; vec3 q = vec3(sx * 0.27, 0.66, -0.86) - ro; float t = dot(q, rd); vec3 m = q - rd * t; float d = length(m * vec3(1.0, 0.62, 1.0)), blink = step(0.035, fract(uTime * 0.21 + vE.x)); d = blink > 0.5 ? d : length(m * vec3(0.7, 5.0, 0.7)); if (q.z < 0.45 && ro.z < 0.1) { float e = smoothstep(0.105, 0.09, d); col = mix(col, vec3(0.05, 0.03, 0.09), e * 0.94); col += vec3(1.0) * smoothstep(0.036, 0.026, length(m + vec3(0.025, -0.045, 0.0) * 1.0)) * blink * 0.95; col += vCol * smoothstep(0.075, 0.05, length(m - vec3(0.0, -0.06, 0.0))) * e * 0.8; a = max(a, e); } }
  // the shine of something wet: the sun, a window of sky, and a line round the edge
  vec3 H = normalize(V + sunDir); float sp = max(dot(N, H), 0.0); col += sunCol * day * (smoothstep(0.985, 0.991, sp) * 1.5 + smoothstep(0.90, 0.97, sp) * 0.22); vec3 R = reflect(-V, N); float win = smoothstep(0.55, 0.62, R.y) * smoothstep(0.98, 0.9, R.y) * smoothstep(0.25, 0.32, abs(fract(atan(R.x, R.z) * 0.6366 + 0.25) - 0.5) + 0.12); col += mix(uSky, vec3(1.0), 0.6) * win * 0.26 * (0.3 + 0.7 * day) * smoothstep(0.35, 0.8, y); col += lit * smoothstep(0.62, 0.8, 1.0 - nv) * 0.42 * (amb + sunCol * day * 0.35); a = max(a, smoothstep(0.985, 0.991, sp));
  col *= 0.86 + 0.14 * smoothstep(0.0, 0.12, vP.y); col += vCol * uNight * 0.28; col = mix(col, vT.rgb, vT.a); col = air(col, vW - cameraPosition); gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const T3 = (n) => new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n).setUsage(THREE.DynamicDrawUsage);
function room(n) {
  while (cap < n) cap = Math.max(16, cap * 2); const ball = new THREE.IcosahedronGeometry(1, 11); const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", ball.getAttribute("position")); const at = {}; for (const k of ["iA", "iB", "iC", "iT", "iE"]) g.setAttribute(k, (at[k] = T3(4))); if (M) { scene.remove(M.m, M.sh); M.m.geometry.dispose(); }
  const un = { uTime: U.time, uNight: U.night, sunDir: U.sunDir, sunCol: U.sunCol, fogColor: U.fogColor, uSky: U.fogColor, glowCol: U.glowCol, fogFar: U.fogFar, uMist: U.mist, uMistCol: U.mistCol }, mat = M ? M.mat : new THREE.ShaderMaterial({ uniforms: un, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: true });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.name = "slimes"; m.renderOrder = -1; scene.add(m);
  /* its shadow: soft, coloured, and lit in the middle, the way light comes through a glass of something */
  const q = new THREE.InstancedBufferGeometry(); q.setAttribute("position", new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2).getAttribute("position")); q.setIndex([0, 2, 1, 2, 3, 1]); q.setAttribute("iA", at.iA); q.setAttribute("iC", at.iC); q.setAttribute("iE", at.iE); q.setAttribute("iB", at.iB);
  const sm = M ? M.sh.material : new THREE.ShaderMaterial({ uniforms: un, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: "attribute vec4 iA, iB, iC, iE; varying vec2 vQ; varying vec3 vCol; varying float vF; void main() { vQ = position.xz; vCol = iC.rgb; float h = max(iA.y - iB.w * 0.0 - iE.w, 0.0); vF = iE.z / (1.0 + h * 0.0); gl_Position = projectionMatrix * viewMatrix * vec4(iA.xyz + vec3(position.x, 0.03, position.z) * iA.w * 1.5, 1.0); }", fragmentShader: "varying vec2 vQ; varying vec3 vCol; varying float vF; uniform float uNight; void main() { float d = length(vQ); float a = smoothstep(1.0, 0.45, d); vec3 c = mix(vCol * vCol * 0.12, vCol * 0.55, smoothstep(0.62, 0.0, d) * (1.0 - uNight)); gl_FragColor = vec4(c, a * 0.6 * vF); }" });
  const sh = new THREE.Mesh(q, sm); sh.frustumCulled = false; sh.renderOrder = -2; scene.add(sh); M = { m, sh, mat, at, g, q };
}
/** A slime as beasts.js wants one. o: { col, scale, crown (0..2) } */
export function figure(kind, o) {
  o = o || {}; const root = new THREE.Group(); root.matrixWorldAutoUpdate = true; const F = { root, jelly: true, beast: true, kind: "slime", model: kind, tint: { value: new THREE.Vector4(0, 0, 0, 0) }, fade: { value: 1 }, scale: o.scale || 1, col: rgb(o.col || 0x5ab8e8).slice(), bones: [], parts: [], hold: {}, anim: null, seed: Math.random() * 20, sq: 0, sqv: 0, lean: [0, 0], lv: [0, 0], shake: 0, extras: [], crown: o.crown || 0, setMood() {}, grip() {} };
  if (F.crown && swarm.has("slimeCrown")) for (const k of ["slimeCrown", "slimeHoard"]) if (swarm.has(k)) { const q = swarm.figure(k, { scale: 1 }); scene.add(q.root); F.extras.push(q); }
  all.add(F); F.dispose = () => { all.delete(F); for (const q of F.extras) q.dispose(); if (root.parent) root.parent.remove(root); }; return F;
}
/** Squashing, stretching, leaning after itself, and the shiver when it comes down. */
export function pose(F, st, dt) {
  if (dt > 0.034) { const n = Math.min(4, Math.ceil(dt / 0.034)); for (let i = 0; i < n; i++) pose(F, st, Math.min(0.034, dt / n)); return; } // springs want short steps, and one seen from far off is asked for seldom
  const h = dt, act = st.act, u = act ? act.t : 0; if (st.frozen) return; const want = st.dead != null ? -0.9 * clamp(st.dead * 2.2, 0, 1) : act ? (u < 0.4 ? -0.36 * clamp(u * 3.5, 0, 1) : 0.3 * (1 - (u - 0.4))) : clamp((st.vy || 0) * 0.05, -0.16, 0.3) + (st.ground ? Math.sin(F.seed + (F.t = (F.t || F.seed) + h) * 2.6) * 0.03 : (F.t += h, 0));
  const k = 150 / Math.sqrt(F.scale), c = 7.5 / Math.sqrt(F.scale); F.sqv += ((want - F.sq) * k - F.sqv * c) * h; F.sq = clamp(F.sq + F.sqv * h, -0.93, 0.6); if (st.ground && !F.gr) { F.sqv -= 2.2; F.shake = 1; } F.gr = !!st.ground; F.shake = Math.max(damp(F.shake, 0, 2.2, h), Math.min(1, Math.abs(F.sqv) * 0.12), st.stagger || 0);
  const sp = Math.min(0.32, (st.speed || 0) * 0.035), a = F.root.rotation.y, wx = Math.sin(a) * sp * (st.fwd || 1), wz = Math.cos(a) * sp * (st.fwd || 1); F.lv[0] += ((wx - F.lean[0]) * 60 - F.lv[0] * 5) * h; F.lv[1] += ((wz - F.lean[1]) * 60 - F.lv[1] * 5) * h; F.lean[0] += F.lv[0] * h; F.lean[1] += F.lv[1] * h;
}
const order = [];
function gather() {
  if (!all.size || !camera) { if (M) M.m.visible = M.sh.visible = false; return; } const c = camera.position; order.length = 0; for (const F of all) { const p = F.root.position, d = Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z), on = !!F.root.parent && F.root.visible && d < 170 + F.scale * 30; F.d = d; if (on) order.push(F); for (const q of F.extras) q.root.visible = on; } order.sort((a, b) => b.d - a.d); if (!M || order.length > cap) room(Math.max(order.length, 16)); const A = M.at; let i = 0;
  for (const F of order) {
    const p = F.root.position, o = i++ * 4, s = F.scale * 0.56, a = F.root.rotation.y, t = F.tint.value, C = Math.cos(a), Z = Math.sin(a), lx = F.lean[0] * C - F.lean[1] * Z, lz = F.lean[0] * Z + F.lean[1] * C; A.iA.array.set([p.x, p.y, p.z, s], o); A.iB.array.set([F.sq, lx, lz, F.shake], o); A.iC.array.set([F.col[0], F.col[1], F.col[2], a], o); A.iT.array.set([t.x, t.y, t.z, t.w], o); A.iE.array.set([F.seed, F.crown > 1 ? 1 : F.scale > 3 ? 0.8 : 0, F.fade.value, a], o);
    const e = F.extras; if (e.length) { const top = 1.27 * (1 + F.sq) * s; const k = s * (F.crown > 1 ? 0.62 : 0.56) * (1 - F.sq * 0.4); e[0].root.scale.setScalar(k); e[0].root.position.set(p.x + F.lean[0] * 1.6 * s, p.y + top - k * 0.12, p.z + F.lean[1] * 1.6 * s); e[0].root.rotation.set(F.lean[1] * 1.2, a, -F.lean[0] * 1.2 + Math.sin((F.t || 0) * 1.3) * 0.04); if (e[1]) { e[1].root.scale.setScalar(s * 0.95); e[1].root.position.set(p.x, p.y + s * 0.06, p.z); e[1].root.rotation.y = a + Math.sin((F.t || 0) * 0.3) * 0.5; } for (const q of e) q.fade.value = F.fade.value; }
  }
  M.g.instanceCount = M.q.instanceCount = order.length; M.m.visible = M.sh.visible = order.length > 0; for (const k in A) A[k].needsUpdate = true; void N_;
}
let hung = false; export function init() { if (hung || !scene) return; hung = true; const o = new THREE.Object3D(); o.name = "slime gather"; o.updateMatrixWorld = gather; scene.children.unshift(o); o.parent = scene; }
