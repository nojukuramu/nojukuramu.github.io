/* sky.js — the hour, the weather, the dome over it all, and the water that shows it back.
 *
 * A day is 24 minutes. The colours are chosen by eye at nine hours and mixed between; the sun, the shade, the
 * haze and the fog are all read from the same row, so a dusk is dusk everywhere at once. Clouds are drawn on the
 * dome in layers that slide at different speeds: combed ice very high, a drifting field, and the great white heaps
 * that stand on the horizon of every summer anybody remembers, each piled out of puffs lit as balls. Their shade goes
 * over the land (paint.js, cloudShade).
 *
 * Over the hour lies the place: LAND gives every realm an air of its own, and the kind of ground you stand on (mood.js) bends
 * that again, so the fen is close, grey and wet about the knees and the peaks are not. It is all in the light, the haze and
 * the dome, so it holds on a machine with no picture passes at all; the grade only leans the same way. */

import * as THREE from "three";
import { scene, sun, hemi, Q, viewFar, followSun, GRADE } from "../gfx.js";
import { U, AIR, MIST_GLSL, NOISE_GLSL, airUniforms } from "../paint.js";
import * as air from "./air.js";
import { S, on, emit } from "../state.js";
import { groundTex, TEX, height } from "./terrain.js";
import { clamp, damp, smooth } from "../util.js";
import { realmAt } from "./geo.js";

export const DAY = 24 * 60;            // seconds in a day
/* hour, sky top, horizon, sunlight, its strength, shade, its strength, the glow round the sun */
const HOURS = [
  [0, 0x0d1638, 0x27376b, 0x8fa8ff, 0.85, 0x4a5a9c, 0.95, 0x5468b0], [4.6, 0x18244f, 0x4a4f84, 0x98a8f0, 0.7, 0x5662a0, 1.0, 0x8a6aa0], [5.8, 0x5570bc, 0xffb99c, 0xffb27a, 1.8, 0x9a90cc, 1.3, 0xffa070], [6.6, 0x4f86d6, 0xffd9b8, 0xffcf96, 2.4, 0xa0a8dc, 1.4, 0xffc088],
  [7.5, 0x4d95e6, 0xc9e4f6, 0xffe2b0, 2.7, 0xa4bfe8, 1.5, 0xffd9a0], [12, 0x2f86ea, 0xb4dcf8, 0xfff3dc, 3.2, 0xadc8f0, 1.65, 0xfff0d0], [16.5, 0x3a86de, 0xd6e2ee, 0xffe6b4, 2.9, 0xa8bde6, 1.5, 0xffe0a4],
  [17.6, 0x4a7fcc, 0xffd8a4, 0xffcc88, 2.6, 0xa09cd0, 1.4, 0xffc070], [18.6, 0x4c62b4, 0xffa878, 0xff9e5c, 2.1, 0x9a86c4, 1.3, 0xff8a4c], [19.6, 0x33408a, 0xd07a94, 0xb08ad0, 0.9, 0x6a68ac, 1.05, 0xd07a80], [21.2, 0x101b44, 0x2f3f78, 0x8fa8ff, 0.8, 0x4a5a9c, 0.95, 0x5468b0], [24, 0x0d1638, 0x27376b, 0x8fa8ff, 0.85, 0x4a5a9c, 0.95, 0x5468b0]
].map((r) => r.map((v, i) => (i === 0 || i === 4 || i === 6 ? v : new THREE.Color(v))));
const now = { top: new THREE.Color(), hor: new THREE.Color(), sun: new THREE.Color(), shade: new THREE.Color(), glow: new THREE.Color(), k: 1, s: 1 };
S.clock = 9; S.day = 1; S.weather = { kind: "clear", rain: 0, cloud: 0.35, wind: [0.5, 0.25], gust: 1, want: 0, wantCloud: 0.35, left: 200, flash: 0, fog: 0, blow: 0 };

/* halo, streaming cirrus, low lid, torn sky | towards the wound in the sky | aurora, rainbow, how sharp the stars are | lightning a long way off: where, how bright */
const way = new THREE.Vector4(), eyeDir = new THREE.Vector3(0, 1, 0), more = new THREE.Vector3(0, 0, 1), farF = new THREE.Vector3(1, 0, 0);
let dome, sea, rainMesh; const sunVec = new THREE.Vector3(), grey = new THREE.Color(0x8f9bab);
export function init() {
  dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: true, uniforms: Object.assign(airUniforms(), { top: { value: now.top }, hor: { value: now.hor }, cloud: { value: 0.4 }, moon: { value: new THREE.Vector3() }, way: { value: way }, eyeDir: { value: eyeDir }, more: { value: more }, farF: { value: farF }, flash: { value: 0 }, sunUp: { value: 1 } }),
    vertexShader: "varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }",
    fragmentShader: `varying vec3 vD; uniform vec3 top, hor, sunCol, sunDir, glowCol, moon, shadeCol; uniform float cloud, uTime, uNight, flash, sunUp; uniform vec4 way; uniform vec3 eyeDir, more, farF; ${MIST_GLSL} ${NOISE_GLSL}
      float f4(vec2 p) { return vn(p) * 0.5 + vn(p * 2.03 + 7.1) * 0.26 + vn(p * 4.1 + 3.7) * 0.14 + vn(p * 8.3) * 0.1; }
      /* A heap of cumulus, built the way it is drawn: a pile of round puffs, big at the foot and small at the crown, each
         lit as a ball. p.x counts heaps round the horizon (N of them, so it meets itself), p.y is height.
         Gives back the light on it (-1..1), how solid, and how high up its own heap. */
      vec3 pile(vec2 p, float N, float sd, float full, vec3 L) {
        p += (vec2(vn(p * 7.0 + sd), vn(p * 7.0 + sd + 40.0)) - 0.5) * 0.15 + (vec2(vn(p * 19.0), vn(p * 19.0 + 9.0)) - 0.5) * 0.05; float best = -1.0, cov = 0.0, up = 0.0; vec3 nn = vec3(0.0, 0.0, 1.0); float c0 = floor(p.x);
        for (int c = -1; c <= 1; c++) { float id = mod(c0 + float(c), N) + sd; float has = h21(vec2(id, 3.7)); if (has > full) continue; float big = 0.42 + 0.5 * h21(vec2(id, 9.1)), tall = big * (0.7 + 1.5 * h21(vec2(id, 5.3)) * h21(vec2(id, 1.9)) * 1.5), cx = c0 + float(c) + 0.5 + (h21(vec2(id, 7.7)) - 0.5) * 0.4;
          if (abs(p.x - cx) > big * 1.7 || p.y > tall + big) continue;
          for (int i = 0; i < PUFFS; i++) { float t = float(i) / float(PUFFS - 1), a = h21(vec2(id * 1.7, float(i) + 0.5)), b = h21(vec2(id * 2.3, float(i) + 8.5)); vec2 q = vec2(cx + (fract(float(i) * 0.618 + a * 0.35) - 0.5) * 2.0 * big * (1.05 - t * 0.85), t * tall * (0.8 + 0.2 * b)); float r = big * (0.52 - 0.3 * t) * (0.75 + 0.5 * b); vec2 d = p - q; float e = r * r - dot(d, d); if (e <= 0.0) continue; float z = sqrt(e), hz = z + (b - 0.3) * r * 0.5 + (1.0 - t) * 0.05; cov = max(cov, 1.0 - length(d) / r); if (hz > best) { best = hz; nn = vec3(d, z) / r; up = p.y / max(tall, 0.1); } } }
        return vec3(dot(nn, L), smoothstep(0.0, 0.07, cov) * smoothstep(-0.02, 0.1, p.y + (vn(p * vec2(6.0, 2.0)) - 0.5) * 0.08), up); }
      void main() { vec3 d = normalize(vD); float y = max(d.y, 0.0); vec3 c = mix(hor, top, pow(smoothstep(0.0, 0.6, y), 0.6)); float s = max(dot(d, sunDir), 0.0);
        c = mix(c, glowCol * 1.05, sunUp * (pow(s, 3.0) * 0.28 + 0.2 * pow(max(dot(normalize(d.xz + 1e-4), normalize(sunDir.xz)), 0.0), 2.0)) * smoothstep(0.45, 0.0, y)); c += glowCol * (pow(s, 9.0) * 0.2 + pow(s, 70.0) * 0.45) * sunUp; c += vec3(1.0, 0.93, 0.8) * smoothstep(0.9991, 0.9995, s) * 7.0 * sunUp;
        float mo = dot(d, moon); c += (vec3(0.86, 0.9, 1.0) * smoothstep(0.9988, 0.9991, mo) * (0.75 + 0.3 * vn(d.xy * 60.0)) + vec3(0.3, 0.4, 0.8) * pow(max(mo, 0.0), 80.0) * 0.4) * uNight * 1.4;
        if (uNight > 0.05 && d.y > 0.0) { vec3 q = floor(d * 170.0), r = fract(d * 170.0) - 0.5; float n = h21(q.xy + q.z * 17.3); float st = step(0.9955, n) * smoothstep(0.32, 0.0, length(r)); float mw = smoothstep(0.35, 0.0, abs(dot(d, normalize(vec3(0.6, 0.25, -0.75))) + (vn(d.xz * 6.0) - 0.5) * 0.15)); c += (vec3(0.9, 0.95, 1.0) * st * (0.6 + 0.6 * sin(uTime * 2.0 + n * 900.0)) * 2.4 + vec3(0.2, 0.24, 0.42) * mw * (0.4 + 0.7 * vn(d.xz * 14.0))) * uNight * smoothstep(0.0, 0.25, y) * more.z; }
        if (more.x > 0.01 && d.y > 0.04) { vec2 p = d.xz / (d.y + 0.3); float n = vn(vec2(p.x * 1.1 + uTime * 0.02, p.y * 0.5 + 4.0)) * 0.7 + vn(vec2(p.x * 2.7 - uTime * 0.03, p.y * 1.2)) * 0.3, li = pow(1.0 - abs(2.0 * n - 1.0), 7.0) * (0.55 + 0.45 * vn(vec2(p.x * 21.0 + p.y * 3.0, uTime * 0.35))); c += mix(vec3(0.1, 0.85, 0.5), vec3(0.5, 0.25, 0.95), smoothstep(0.25, 0.75, d.y + n * 0.2)) * li * more.x * smoothstep(0.04, 0.3, d.y) * 0.75; }
        if (way.x > 0.01 && sunUp > 0.05) { float cs = dot(d, sunDir), ring = smoothstep(0.016, 0.0, abs(cs - 0.925)) + smoothstep(0.012, 0.0, abs(cs - 0.72)) * 0.3; vec2 hz = normalize(d.xz + 1e-4), sz = normalize(sunDir.xz + 1e-4); float shaft = smoothstep(0.045, 0.0, abs(hz.x * sz.y - hz.y * sz.x)) * step(0.0, dot(hz, sz)) * smoothstep(0.75, 0.0, d.y); c += glowCol * (ring * 0.4 + shaft * 0.16) * way.x * sunUp * smoothstep(-0.02, 0.1, d.y); }
        vec3 lit = mix(sunCol, vec3(1.0, 0.98, 0.95), 0.4 * sunUp) * mix(1.16, 0.3, uNight), mid = mix(lit, mix(shadeCol, hor, 0.4), 0.5) * mix(1.02, 0.8, uNight), dim = mix(shadeCol * 0.92, hor, 0.32) * mix(0.96, 0.7, uNight); float gold = pow(s, 5.0) * sunUp;
        if (cloud > 0.01 && d.y > 0.02) {
          float hi = f4(vec2(d.x * 0.55 + d.z * 0.2, d.z * 2.6 - d.x) / (d.y + 0.3) * 1.5 + uTime * vec2(0.002, 0.004)); c = mix(c, lit, smoothstep(0.5, 0.95, hi) * 0.42 * smoothstep(0.08, 0.4, d.y)); // combed ice, very high
          vec2 w = d.xz / (d.y + 0.14); float t = 0.74 - cloud * 0.4; vec2 dr = uTime * vec2(0.0042, 0.0022);
          for (int k = 0; k < FIELD; k++) { float fk = float(k); vec2 p = w * (0.92 + fk * 0.24) + dr * (1.0 + fk * 0.5) + fk * 13.7; float n = f4(p * 1.25); float a = smoothstep(t, t + 0.05, n); if (a < 0.01) continue; float body = smoothstep(t, t + 0.3, n), n2 = f4((p + sunDir.xz * 0.16) * 1.25); float sh = n - n2 + 0.05 - body * 0.13 * (1.0 - cloud * 0.3); vec3 cc = mix(dim, mid, smoothstep(-0.13, -0.08, sh)); cc = mix(cc, lit, smoothstep(-0.02, 0.03, sh)); cc += glowCol * gold * (1.0 - body) * 0.9; cc = mix(cc, dim * 0.8, max(0.0, cloud - 0.6) * body); c = mix(c, cc, a * smoothstep(0.03, 0.2, d.y) * 0.96); } }
        #if HEAPS > 0
        if (d.y > -0.02 && d.y < 0.72) { float az = atan(d.z, d.x) / 6.2831853, el = asin(d.y); float sa = atan(sunDir.z, sunDir.x) / 6.2831853, da = fract(sa - az + 0.5) - 0.5; vec3 L = normalize(vec3(da * 7.0, (asin(sunDir.y) - el) * 1.1 + 0.25, 0.5 + 0.35 * s));
          for (int k = 0; k < HEAPS; k++) { float fk = float(k), near = float(k) / max(1.0, float(HEAPS - 1)), N = floor(15.0 - fk * 4.0); vec2 p = vec2(fract(az + uTime * (0.00002 + 0.00005 * fk) + fk * 0.13) * N, (el - 0.012 + fk * 0.004) * N * 0.21 * (1.0 - 0.1 * fk)); vec3 q = pile(p, N, fk * 31.0 + 2.0, 0.62 + cloud * 0.4, L); if (q.y < 0.01) continue;
            float l = q.x * 0.8 + q.z * 0.24 - 0.02; vec3 cc = mix(dim, mid, smoothstep(-0.12, -0.04, l)); cc = mix(cc, lit, smoothstep(0.26, 0.36, l)); cc += lit * 0.12 * smoothstep(0.72, 0.8, l); cc += glowCol * gold * (1.0 - smoothstep(0.0, 0.4, q.x)) * 0.35; cc = mix(cc, dim * 0.85, clamp(cloud - 0.55, 0.0, 0.45)); float haze = mix(0.5, 0.1, near) + (1.0 - smoothstep(0.0, 0.2, el)) * 0.4; cc = mix(cc, mix(hor, glowCol, 0.5 * gold), clamp(haze, 0.0, 0.92)); c = mix(c, cc, q.y * smoothstep(-0.02, 0.05, d.y)); } }
        #endif
        if (way.y > 0.01 && d.y > 0.02) { vec2 w = d.xz / (d.y + 0.16); w = vec2(w.x * 0.86 + w.y * 0.5, w.y * 0.86 - w.x * 0.5); float n = f4(vec2(w.x * 0.5 - uTime * 0.035, w.y * 3.4 + vn(w * 0.7) * 1.2)); c = mix(c, lit, smoothstep(0.47, 0.72, n) * 0.75 * way.y * smoothstep(0.02, 0.25, d.y)); }
        if (way.z > 0.01) { vec2 w = d.xz / (max(d.y, 0.0) + 0.22); float n = f4(w * 0.8 + uTime * vec2(0.012, 0.007)); c = mix(c, mix(dim * 0.62, mix(dim, hor, 0.6), n * 1.2) , way.z * 0.9 * smoothstep(-0.02, 0.2, d.y)); }
        if (way.w > 0.01) { vec3 tu = normalize(cross(eyeDir, vec3(0.0, 0.0, 1.0))), tv = cross(tu, eyeDir); vec2 q = vec2(dot(d, tu), dot(d, tv)) / max(dot(d, eyeDir) + 0.45, 0.06); float r = length(q), a = atan(q.y, q.x) + 2.4 * log(r + 0.09) - uTime * 0.022; vec2 k = vec2(cos(a), sin(a)); float n = f4(k * 1.5 + log(r + 0.09) * 1.4 + 9.0), v = pow(1.0 - abs(vn(k * 2.6 + r * 3.0) * 2.0 - 1.0), 16.0); float day = 1.0 - uNight * 0.6;
          vec3 t = mix(vec3(0.05, 0.028, 0.075), vec3(0.21, 0.095, 0.17), smoothstep(0.3, 0.78, n)) * day; t += vec3(1.0, 0.42, 0.8) * (v * 0.2 * smoothstep(1.8, 0.2, r) + smoothstep(0.24, 0.03, r) * 1.3); c = mix(c, t, way.w * smoothstep(2.8, 0.5, r) * smoothstep(-0.04, 0.16, d.y) * 0.93); }
        if (more.y > 0.01) { float t = (acos(clamp(dot(d, -sunDir), -1.0, 1.0)) * 57.296 - 40.2) / 2.8; if (t > 0.0 && t < 1.0) c += clamp(abs(mod(mix(0.78, 0.0, t) * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0) * sin(t * 3.1416) * 0.34 * more.y * smoothstep(-0.02, 0.08, d.y); }
        if (farF.z > 0.01) c += vec3(0.75, 0.78, 1.0) * farF.z * smoothstep(0.86, 1.0, dot(normalize(d.xz + 1e-4), farF.xy)) * smoothstep(0.4, 0.02, d.y) * (0.5 + 0.8 * vn(d.xz * 9.0 + d.y * 14.0));
        c = mix(c, mix(hor, glowCol, 0.55 * s * s * s), smoothstep(0.1, -0.02, d.y)); c = mix(c, uMistCol, mistK(d * 2500.0)); c += flash * vec3(0.5, 0.55, 0.8);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  const heaps = () => { const m = dome.material, q = Q.clouds; m.defines = { HEAPS: q > 2 ? 3 : q > 1 ? 2 : 0, PUFFS: q > 2 ? 13 : 9, FIELD: q > 1 ? 2 : 1 }; m.needsUpdate = true; }; heaps();
  dome.frustumCulled = false; dome.renderOrder = 5; scene.add(dome);
  makeSea(); makeRain(); air.init(); on("quality", () => { heaps(); sea.material.uniforms.fancy.value = Q.water; });
}

function makeSea() {
  // rings that widen: fine water near, coarse far, one mesh that slides along with you
  const pos = [], ix = [], R = [0, 2, 4, 7, 11, 16, 23, 32, 45, 64, 95, 150, 260, 480, 900, 1800, 4200, 9000], N = 48; for (const r of R) for (let i = 0; i <= N; i++) { const a = i / N * 6.28319; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); }
  for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix);
  sea = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: Object.assign(airUniforms(), { ground: { value: groundTex }, eye: U.eye, clip0: U.clip0, top: { value: now.top }, hor: { value: now.hor }, fancy: { value: Q.water }, uRain: U.rainy, me: U.me }),
    vertexShader: `varying vec3 vP; uniform vec3 eye; uniform float uTime; void main() { vec3 p = position + vec3(floor(eye.x), 0.0, floor(eye.z)); p.y = sin(p.x * 0.35 + uTime * 0.9) * 0.02 + cos(p.z * 0.42 + uTime * 0.7) * 0.02; vP = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `varying vec3 vP; uniform sampler2D ground; uniform vec4 clip0; uniform vec3 top, hor, sunCol, shadeCol, me; uniform float uTime, uNight, fancy, uRain; ${AIR} ${NOISE_GLSL}
      float bed(vec2 w) { vec2 p = w * 0.5, b = floor(p), f = p - b; ivec2 c = ivec2(b); float a = texelFetch(ground, c & ${TEX - 1}, 0).r, x = texelFetch(ground, (c + ivec2(1, 0)) & ${TEX - 1}, 0).r, z = texelFetch(ground, (c + ivec2(0, 1)) & ${TEX - 1}, 0).r, d = texelFetch(ground, (c + 1) & ${TEX - 1}, 0).r; return mix(mix(a, x, f.x), mix(z, d, f.x), f.y); }
      void main() { vec3 ray = vP - cameraPosition; float dist = length(ray); vec3 v = -ray / dist; bool near = vP.x > clip0.x && vP.z > clip0.y && vP.x < clip0.z && vP.z < clip0.w; float depth = near ? -bed(vP.xz) : 5.0; if (near && depth < -0.05) discard;
        vec2 w = vP.xz; float e = fancy > 0.5 ? 1.0 - smoothstep(60.0, 420.0, dist) * 0.85 : 0.25; vec2 q1 = w * 0.33 + uTime * vec2(0.11, 0.07), q2 = w * 0.81 - uTime * vec2(0.09, 0.13); float o = 0.12;
        float n0 = vn(q1) + vn(q2) * 0.5, nx = vn(q1 + vec2(o, 0.0)) + vn(q2 + vec2(o * 2.0, 0.0)) * 0.5, nz = vn(q1 + vec2(0.0, o)) + vn(q2 + vec2(0.0, o * 2.0)) * 0.5; vec3 n = normalize(vec3((n0 - nx) * e * 1.1, 1.0, (n0 - nz) * e * 1.1));
        if (uRain > 0.1 && dist < 30.0) { vec2 c = floor(w * 2.0), r = fract(w * 2.0) - 0.5; float t = fract(uTime * 1.3 + h21(c)); n.xz += normalize(r + 1e-3) * sin((length(r) - t * 0.5) * 40.0) * smoothstep(0.08, 0.0, abs(length(r) - t * 0.5)) * 0.35 * (1.0 - t); }
        float fr = 0.04 + 0.96 * pow(1.0 - max(dot(n, v), 0.0), 4.0); vec3 rf = reflect(-v, n); vec3 sky = mix(hor, top, pow(clamp(rf.y, 0.0, 1.0), 0.6)); float day = 1.0 - uNight * 0.75;
        vec3 shallow = vec3(0.30, 0.74, 0.72) * day, deep = vec3(0.05, 0.27, 0.46) * day; float k = smoothstep(0.0, 4.2, depth); vec3 c = mix(shallow, deep, k); if (fancy > 1.5) { float ca = pow(1.0 - abs(vn(w * 1.7 + uTime * 0.35) - vn(w * 1.7 - uTime * 0.3 + 9.0)), 9.0); c += ca * 0.28 * (1.0 - k) * day * vec3(0.9, 1.0, 0.85); }
        c *= mix(vec3(0.8), sunCol, 0.35); c = mix(c, sky, clamp(fr, 0.0, 0.88)); float sp = pow(max(dot(rf, sunDir), 0.0), 220.0); c += sunCol * smoothstep(0.25, 0.8, sp) * 1.9;
        float foam = 0.0; if (near) { float sh = depth + (vn(w * 0.9 + uTime * 0.2) - 0.5) * 0.35; foam = smoothstep(0.34, 0.12, sh) + smoothstep(0.07, 0.0, abs(sh - 0.62 - sin(uTime * 0.7) * 0.13)) * 0.55 * smoothstep(0.35, 0.6, vn(w * 1.6)); } c = mix(c, vec3(0.95, 0.99, 1.0) * (day + 0.12), clamp(foam, 0.0, 1.0) * 0.85);
        float a = mix(0.5, 0.96, smoothstep(0.0, 2.4, depth)); a = max(a, fr); a = max(a, foam * 0.9); a *= smoothstep(-0.05, 0.06, depth); gl_FragColor = vec4(air(c, ray), near ? a : 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  sea.frustumCulled = false; sea.renderOrder = 6; scene.add(sea);
}
const DROPS = 1400;
function makeRain() {
  const g = new THREE.BufferGeometry(), p = new Float32Array(DROPS * 6), e = new Float32Array(DROPS * 2); for (let i = 0; i < DROPS; i++) { const x = Math.random() * 30, y = Math.random() * 18, z = Math.random() * 30; p.set([x, y, z, x, y, z], i * 6); e[i * 2 + 1] = 1; }
  g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("e", new THREE.BufferAttribute(e, 1));
  rainMesh = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.time, eye: U.eye, amt: U.rainy, uWind: U.wind, hor: { value: now.hor }, snow: { value: 0 } },
    vertexShader: "attribute float e; uniform float uTime, snow; uniform vec3 eye, uWind; varying float vA; void main() { float sp = mix(19.0, 2.4, snow); vec3 w = vec3(uWind.x * 3.0, -sp, uWind.y * 3.0) * uTime; w.xz += snow * vec2(sin(uTime + position.y * 3.0), cos(uTime * 0.8 + position.x * 3.0)) * 0.6; vec3 p = mod(position + w - eye, vec3(30.0, 18.0, 30.0)) - vec3(15.0, 8.0, 15.0) + eye; p -= vec3(uWind.x * 0.06, mix(-0.62, -0.05, snow), uWind.y * 0.06) * e; vA = 1.0 - e * 0.6; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }",
    fragmentShader: "varying float vA; uniform float amt; uniform vec3 hor; void main() { gl_FragColor = vec4(mix(hor, vec3(1.0), 0.5), vA * amt * 0.42); }" }));
  rainMesh.frustumCulled = false; rainMesh.renderOrder = 8; rainMesh.visible = false; scene.add(rainMesh);
}

/** The weather and the light for this frame. `fixed`: a cutscene holding the hour still. */
let fen = 0;
export function update(dt, x, y, z, fixed) {
  if (!fixed) { S.clock += dt * 24 / DAY; if (S.clock >= 24) { S.clock -= 24; S.day++; emit("dawnless", S.day); } }
  const w = S.weather, M = S.mood; w.left -= dt; place(dt, x, z, fixed);
  if (w.left < 0 && S.net.role !== "guest") roll(x, z);
  w.rain = damp(w.rain, w.want, w.want > w.rain ? 0.25 : 0.12, dt); w.cloud = damp(w.cloud, w.wantCloud, 0.2, dt); w.fog = damp(w.fog, w.kind === "mist" ? 1 : 0, 0.15, dt); w.blow = damp(w.blow, w.kind === "wind" ? 1 : w.kind === "storm" ? 0.7 : 0, 0.3, dt);
  w.gust = 0.7 + 0.5 * Math.sin(S.time * 0.21) * Math.sin(S.time * 0.13 + 2) + w.rain * 0.8 + w.blow * 0.7 + M.high * 0.35 - w.fog * 0.35; w.flash = Math.max(0, w.flash - dt * 4);
  U.wet.value = clamp(Math.max(U.wet.value, w.rain * 1.25) - (w.rain > 0.1 ? 0 : dt / 90), 0, 1); // the road stays wet a minute and a half after the rain has gone
  const h = S.clock; let i = 0; while (HOURS[i + 1][0] <= h && i < HOURS.length - 2) i++;
  const a = HOURS[i], b = HOURS[i + 1], t = clamp((h - a[0]) / (b[0] - a[0]), 0, 1), cl = clamp(w.rain * 0.8 + Math.max(0, w.cloud - 0.6) * 0.8, 0, 0.85);
  now.top.copy(a[1]).lerp(b[1], t); now.hor.copy(a[2]).lerp(b[2], t); now.sun.copy(a[3]).lerp(b[3], t); now.k = a[4] + (b[4] - a[4]) * t; now.shade.copy(a[5]).lerp(b[5], t); now.s = a[6] + (b[6] - a[6]) * t; now.glow.copy(a[7]).lerp(b[7], t);
  const night = 1 - smooth(5.0, 6.6, h) * (1 - smooth(18.9, 20.4, h)); grey.setRGB(0.52, 0.58, 0.66).multiplyScalar(1 - night * 0.8);
  // whose land, and what sort of ground: laid over the hour while the sun is up, and less at its gold ends, which belong to everybody
  const gold = Math.max(M.dawn, M.dusk), lum = 1 - night * 0.8, own = 1 - gold * 0.45; const mix2 = (to, c, k) => to.lerp(C1.copy(c).multiplyScalar(lum), clamp(k * own, 0, 1));
  mix2(now.hor, land.hor, land.kh); mix2(now.top, land.top, land.kt); mix2(now.glow, land.hor, land.kh * 0.5); mix2(now.shade, land.shade, land.ks); if (land.kh > 0.01) now.sun.lerp(C1.copy(land.hor).lerp(WHITE, 0.45), land.kh * 0.4 * own * (1 - night));
  mix2(now.shade, WOODS, M.wood * 0.3 * (1 - way.w)); mix2(now.top, HIGH, M.high * 0.4 * (1 - way.w) * (1 - way.z)); mix2(now.hor, COLD, M.snow * 0.3); grey.lerp(C1.copy(land.hor).multiplyScalar(lum * 0.8), 0.35 * land.kh); grey.multiplyScalar(1 - 0.42 * w.rain * w.rain);
  const m = cl; now.top.lerp(grey, m * 0.8); now.hor.lerp(grey, m * 0.72); now.glow.lerp(grey, m * 0.8); const lift = M.wonder * (1 - M.fight);
  // the sun by day and the moon by night, each kept high enough to throw a shadow worth having
  const ang = (h - 6) / 12 * Math.PI, day = night < 0.5; const e = day ? Math.sin(clamp(ang, 0.09, Math.PI - 0.09)) : 0.7; const az = day ? Math.cos(ang) : 0.45;
  sunVec.set(az * 0.92, Math.max(0.2, e) * 0.95, 0.42).normalize(); U.sunDir.value.copy(sunVec); dome.material.uniforms.moon.value.set(0.45 * 0.92, 0.665, 0.42).normalize(); dome.material.uniforms.sunUp.value = 1 - smooth(0.2, 0.55, night);
  const dip = 1 - 0.85 * smooth(0.25, 0.5, night) * (1 - smooth(0.5, 0.75, night));
  sun.color.copy(now.sun); sun.intensity = now.k * (1 - m * 0.62 - 0.2 * w.rain) * dip * land.sun * (1 - 0.18 * M.deep) * (1 + 0.16 * lift) * (1 - 0.08 * M.fight); hemi.color.copy(now.shade).lerp(now.hor, 0.25); hemi.groundColor.copy(now.shade).lerp(GROUND, 0.55); hemi.intensity = now.s * 1.25 * (1 + m * 0.12 - w.rain * 0.3) * (1 + 0.85 * night * (fen = damp(fen, M.realm === "dusk" ? 1 : 0, 0.5, dt))) + w.flash * 3; // the fen at night is dark, but never too dark to find your own hands
  U.night.value = night; U.sunCol.value.copy(now.sun).multiplyScalar(0.35 + now.k * 0.2); U.shadeCol.value.copy(now.shade); U.fogColor.value.copy(now.hor); U.glowCol.value.copy(now.glow); U.fogFar.value = Math.max(viewFar(), S.mode !== "play" ? 2400 : 0, Math.min(2600, (y - Math.max(0, height(x, z)) - 14) * 14)) * (1.35 - 0.75 * w.rain) * land.far * (1 - 0.55 * w.fog) * (1 - 0.18 * M.wood * (1 - M.high)) * (1 - 0.15 * M.deep) * (1 + 0.12 * M.high + 0.12 * lift) * (Q.view === 4 ? 1.2 : 1);
  U.cloudy.value.set(clamp(w.cloud, 0, 1), Q.clouds ? 0.5 * (1 - way.z * 0.6) * (1 - night) * (1 - 0.75 * smooth(0.6, 0.95, w.cloud)) : 0);
  U.wind.value.set(w.wind[0], w.wind[1], w.gust); U.rainy.value = w.rain; U.time.value = S.time; mist(dt, x, z, night, w, M, lum); gusts(dt, w); signs(dt, x, y, z, night, w, M);
  dome.material.uniforms.cloud.value = Q.clouds ? clamp(w.cloud + w.rain * 0.4, 0, 1) * (1 - way.w * 0.75) : 0; dome.material.uniforms.flash.value = w.flash; rainMesh.visible = w.rain > 0.04; rainMesh.material.uniforms.snow.value = y > 118 ? 1 : 0; rainMesh.geometry.setDrawRange(0, Math.floor(DROPS * clamp(0.25 + w.rain, 0, 1)) * 2);
  followSun(x, y, z, sunVec, Q.shadow > 3000 ? 70 : Q.shadow > 1024 ? 48 : 34); scene.background = null;
  grade(fixed ? 9 : dt, x, z, h, night, w.rain);
  air.update(dt);
  // a storm shows itself before it arrives: light with no sound, low down, always from the same side
  farF.z = Math.max(0, farF.z - dt * 3.5); if (w.kind === "storm" && w.rain < 0.8 || M.scar > 0.5) { if (Math.random() < dt * 0.22) { const a = Math.atan2(-w.wind[1], -w.wind[0]) + (Math.random() - 0.5) * 0.9; farF.set(Math.cos(a), Math.sin(a), 0.7 + Math.random() * 0.6); if (w.rain > 0.35) emit("thunder", x + farF.x * 380, z + farF.y * 380); } }
  if (w.rain > 0.75 && Math.random() < dt * 0.05) { w.flash = 1; emit("thunder", x + (Math.random() - 0.5) * 400, z + (Math.random() - 0.5) * 400); }
}
/* The grade, by the hour and by whose land it is: [gain r g b, lift r g b, saturation, contrast]. */
const BY_REALM = { hearth: [1.03, 1.0, 0.96, 0.004, 0.0, 0.004, 1.04, 0.05], tide: [0.97, 1.02, 1.04, 0, 0.006, 0.012, 1.03, 0.03], gale: [1.0, 1.02, 1.03, 0.004, 0.006, 0.012, 0.98, 0.0], stone: [1.02, 0.99, 0.95, 0.006, 0.003, 0.002, 0.93, 0.12], lumen: [1.07, 1.02, 0.92, 0.014, 0.008, 0, 1.08, 0.0], dusk: [0.9, 0.95, 1.03, 0.004, 0.004, 0.02, 0.8, 0.16], scar: [1.0, 0.92, 1.07, 0.014, 0.0, 0.026, 0.86, 0.2] };
const g8 = new Float64Array(8).fill(1); g8.set([1, 1, 1, 0, 0, 0, 1, 0]);
/* and by the ground, laid over it by how much of each there is: [red green blue, saturation, contrast] */
const BY_GROUND = { wood: [0.98, 1.02, 0.96, 0.05, 0.03], water: [0.98, 1.0, 1.03, 0.03, -0.02], high: [0.98, 1.0, 1.05, -0.04, 0.06], deep: [0.95, 0.98, 1.04, -0.05, 0.08], town: [1.02, 1.0, 0.98, 0.03, 0], holy: [1.04, 1.02, 0.98, 0.04, -0.04], ruin: [1.0, 0.99, 0.95, -0.12, 0.05], snow: [0.98, 1.0, 1.04, -0.06, 0.02] };
const EL = { f: [1, 0.25, 0.05], w: [0.1, 0.5, 1], a: [0.5, 1, 0.85], e: [0.8, 0.5, 0.2], l: [1, 0.85, 0.45], d: [0.5, 0.2, 0.9], "": [0.8, 0.3, 0.9] };
function grade(dt, x, z, h, night, wet) {
  const M = S.mood, w = S.weather, R = BY_REALM[M.realm] || BY_REALM.hearth, gold = Math.max(0, 1 - Math.abs(h - 18.4) / 1.5, 1 - Math.abs(h - 6.2) / 1.3), lift = M.wonder * (1 - M.fight), T = [1 + 0.07 * gold - 0.1 * night - 0.05 * wet, 1 - 0.01 * gold - 0.03 * night, 1 - 0.09 * gold + 0.09 * night + 0.03 * wet, 0.012 * gold, 0.002 * night, 0.012 * gold + 0.02 * night, 1 + 0.1 * gold - 0.14 * night - 0.2 * wet - 0.12 * w.fog, 0.06 * gold + 0.08 * night - 0.06 * w.fog];
  for (const k in BY_GROUND) { const g = BY_GROUND[k], v = M[k]; for (let i = 0; i < 3; i++) T[i] *= 1 + (g[i] - 1) * v; T[6] += g[3] * v; T[7] += g[4] * v; }
  // and by what is happening to you
  for (let i = 0; i < 3; i++) T[i] *= 1 + 0.07 * lift - 0.03 * M.fight; T[6] += 0.16 * lift + 0.08 * M.joy - 0.05 * M.fight - 0.3 * M.grief; T[6] *= 1 - 0.55 * M.hurt; T[7] += 0.09 * M.fight + 0.05 * M.boss - 0.03 * M.calm - 0.04 * lift;
  for (let i = 0; i < 8; i++) g8[i] = damp(g8[i], i < 3 || i === 6 ? R[i] * T[i] : R[i] + T[i], 0.8 + 2 * M.fight, dt);
  GRADE.gain.set(g8[0], g8[1], g8[2]); GRADE.lift.set(g8[3], g8[4], g8[5]); GRADE.sat = g8[6]; GRADE.con = g8[7];
  GRADE.bloom = 1 + 0.5 * lift + 0.2 * M.calm * gold + 0.35 * M.holy + 0.25 * w.fog + (M.realm === "lumen" ? 0.2 : 0); GRADE.rays = land.rays * (1 + 0.6 * M.wood + 0.5 * M.holy + 0.6 * lift + 0.5 * w.fog); const c = EL[M.el] || EL[""], b = M.boss * (0.75 + 0.25 * Math.sin(S.time * 1.7)); GRADE.edge.set(c[0] * b, c[1] * b, c[2] * b, clamp(0.55 * M.fight + 0.5 * M.boss + 0.2 * M.danger * M.night + 0.4 * M.hurt - 0.3 * lift, 0, 1.4));
}

/* ---------------------------------------------------------------
   Whose air it is
   --------------------------------------------------------------- */
/* The haze and how much of it, the sky overhead and how much, the shade and how much | how far you see, how strong the sun is, its shafts |
   mist: how deep, how thick, its colour | the dome's own: halo, streaming, lid, torn. */
const P = (hor, kh, top, kt, shade, ks, far, sunK, rays, md, mk, mc, halo, stream, lid, torn) => ({ hor: new THREE.Color(hor), kh, top: new THREE.Color(top), kt, shade: new THREE.Color(shade), ks, far, sun: sunK, rays, md, mk, mc: new THREE.Color(mc), way: [halo, stream, lid, torn] });
const LAND = {
  hearth: P(0xffe6c0, 0.18, 0x3f8fe6, 0.0, 0xb8b4d8, 0.1, 1, 1, 1, 9, 0.0004, 0xf2e6d8, 0, 0, 0, 0), tide: P(0xc4ece6, 0.5, 0x3aa6cc, 0.35, 0x9cc8d0, 0.3, 0.82, 0.98, 0.9, 24, 0.0016, 0xd4efec, 0, 0, 0, 0),
  gale: P(0xdceeff, 0.35, 0x1c62d8, 0.5, 0xa4b8f0, 0.25, 1.15, 1.04, 0.9, 12, 0.0002, 0xe6f0fc, 0, 1, 0, 0), stone: P(0xe0bb88, 0.72, 0x7088a0, 0.55, 0xb8a48e, 0.45, 0.8, 1, 1, 45, 0.0013, 0xd8b98c, 0, 0.15, 0, 0),
  lumen: P(0xffdc92, 0.65, 0x7eaed8, 0.4, 0xd6c0a0, 0.4, 0.78, 1.1, 1.8, 55, 0.0011, 0xffe2a4, 1, 0, 0, 0), dusk: P(0x86958c, 0.78, 0x59655f, 0.85, 0x7c8c86, 0.5, 0.5, 0.52, 0.5, 6, 0.0085, 0x9fb0a4, 0, 0, 1, 0),
  scar: P(0x553850, 0.9, 0x1d1229, 0.92, 0x6c5684, 0.6, 0.62, 0.55, 0.7, 26, 0.0026, 0x4e3a50, 0, 0, 0, 1)
};
const NUMS = ["kh", "kt", "ks", "far", "sun", "rays", "md", "mk"], COLS = ["hor", "top", "shade", "mc"], land = P(0xffe6c0, 0, 0x3f8fe6, 0, 0xb8b4d8, 0, 1, 1, 1, 9, 0, 0xf2e6d8, 0, 0, 0, 0), was = { x: 1e9, z: 1e9 };
const WOODS = new THREE.Color(0x8fae80), HIGH = new THREE.Color(0x1a52b8), COLD = new THREE.Color(0xe4f0ff), WHITE = new THREE.Color(1, 1, 1);
/** Ease towards the air of wherever this is: about six seconds of walking, or at once if you were carried. */
function place(dt, x, z, fixed) {
  const far = Math.hypot(x - was.x, z - was.z) > 150; was.x = x; was.z = z; const id = far || fixed ? realmAt(x, z) : S.mood.realm, L = LAND[id] || LAND.hearth, k = far ? 1 : 1 - Math.exp(-dt * 0.45);
  for (const n of NUMS) land[n] += (L[n] - land[n]) * k; for (const n of COLS) land[n].lerp(L[n], k); land.way.forEach((v, i) => { land.way[i] += (L.way[i] - v) * k; });
  // the wound over the Scar is seen from a long way off
  const sx = 850 - x, sz = -350 - z, d = Math.hypot(sx, sz); eyeDir.set(sx, Math.max(500, d * 0.42), sz).normalize(); way.set(land.way[0], land.way[1], land.way[2], Math.max(land.way[3], smooth(2600, 900, d) * 0.75));
}
const dusty = (M) => (M.realm === "stone" ? 1 - M.snow : M.realm === "scar" ? 0.7 : 0);
const low = { y: 0, k: 0 };
function mist(dt, x, z, night, w, M, lum) {
  const g = Math.max(0, height(x, z)), jump = Math.abs(g - low.y) > 40; low.y = jump ? g : damp(low.y, g * (1 - M.water), 0.7, dt); const early = Math.max(M.dawn, M.night * 0.45), sum = land.mk * (1 + M.dawn * 0.8) + 0.006 * M.deep * (0.5 + early) + 0.009 * M.water * early + 0.0035 * M.dawn * (1 - M.high) + 0.0045 * w.fog + 0.0035 * w.blow * dusty(M) + 0.002 * U.wet.value * (1 - w.rain) * (1 - night);
  const want = sum * (1 - 0.9 * M.high) * (1 - 0.55 * M.town) * (1 - 0.4 * M.wonder); low.k = jump ? want : damp(low.k, want, 0.5, dt); U.mist.value.set(low.y - 0.5, land.md + 7 * M.deep + 22 * w.fog, low.k, 0.92); C1.copy(land.mc).multiplyScalar(lum * (1 - 0.35 * w.rain)); U.mistCol.value.copy(C1).lerp(now.hor, 0.35);
}
/* The gusts go where the wind goes; when it turns they die down first, or the whole field would spin. */
function gusts(dt, w) { const g = U.gust.value, l = Math.hypot(w.wind[0], w.wind[1]) || 1, a = w.wind[0] / l, b = w.wind[1] / l, same = g.x * a + g.y * b > 0.995; if (!same && g.z < 0.03) { g.x = a; g.y = b; } g.z = damp(g.z, same ? clamp((w.gust - 0.45) * 0.8, 0, 1.3) : 0, 0.8, dt); }
/* What the sky does now and then: the northern lights over a cold clear height, and a bow when the sun gets in under the rain. */
function signs(dt, x, y, z, night, w, M) {
  const clear = 1 - smooth(0.4, 0.7, w.cloud); more.x = damp(more.x, night * clear * (S.day % 3 === 1 || M.snow > 0.3 ? 1 : 0) * Math.max(M.high, M.snow) * (1 - M.scar), 0.3, dt); const bow = w.want < 0.3 && w.rain < 0.4 ? smooth(0.25, 0.6, U.wet.value) * (1 - night) * smooth(0.95, 0.72, sunVec.y) * (1 - way.z) * (1 - way.w) * (1 - w.fog) : 0; more.y = damp(more.y, bow, 0.25, dt); more.z = (1 + 0.5 * M.high) * (1 - way.z * 0.9) * (1 - clamp(land.mk * 60, 0, 0.6));
}
const C1 = new THREE.Color(), GROUND = new THREE.Color(0x9a8a6a);
/* How often each kind of weather comes to each land: storm, rain, drizzle, mist, wind, cloudy; the rest of the time it is clear. */
const ODDS = { hearth: [0.05, 0.09, 0.08, 0.07, 0.08, 0.22], tide: [0.1, 0.14, 0.16, 0.12, 0.1, 0.2], gale: [0.08, 0.1, 0.06, 0.05, 0.3, 0.16], stone: [0.06, 0.08, 0.06, 0.05, 0.28, 0.2], lumen: [0.02, 0.04, 0.05, 0.1, 0.05, 0.15], dusk: [0.1, 0.16, 0.2, 0.3, 0.02, 0.16], scar: [0.02, 0.02, 0, 0.1, 0.3, 0.3] }, KIND = ["storm", "rain", "drizzle", "mist", "wind", "cloudy"];
const WANT = { storm: [1, 0.95], rain: [0.58, 0.88], drizzle: [0.24, 0.74], mist: [0, 0.6], wind: [0, 0.5], cloudy: [0, 0.68], clear: [0, 0.32] };
function roll(x, z) { const w = S.weather, o = ODDS[realmAt(x, z)] || ODDS.hearth; let r = Math.random(), i = 0; while (i < 6 && (r -= o[i]) > 0) i++; if (S.mood.fight > 0.3 && i === 3) i = 5; w.left = 140 + Math.random() * 260; set(KIND[i] || "clear"); const a = Math.random() * 6.28; w.wind = [Math.cos(a) * 0.6, Math.sin(a) * 0.6]; }
export function set(kind) { const w = S.weather, q = WANT[kind] || WANT.clear; w.kind = kind; w.want = q[0]; w.wantCloud = q[1]; }
export const hourName = () => { const h = S.clock; return h < 5 ? "Deep night" : h < 7 ? "Dawn" : h < 11 ? "Morning" : h < 14 ? "Noon" : h < 18 ? "Afternoon" : h < 20 ? "Dusk" : "Night"; };
export const isNight = () => S.clock < 5.6 || S.clock > 20;
