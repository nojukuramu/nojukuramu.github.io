/* sea.js — the one great sheet of water at the height of nought: sea, lakes and the big rivers.
 *
 * The look is sky.js's own sea, moved here whole because the rivers under it already looked right: the same two noises,
 * the same shallow green and deep blue, the same foam where the bed comes up. Upgraded to move:
 *   - waves at a beach that rise as the bottom comes up, steepen, break, run up the sand as a sheet and draw back, leaving
 *     it wet with a line of foam where they gave up; no two are the same size, and the wind and a storm make them big;
 *   - a current in the rivers, so the ripples go somewhere, with foam drawn out along it;
 *   - lakes only lap.
 * A small map round you says how far the waterline is, which way the river runs and how open the water is. It is made from
 * the heights terrain.js already holds, once each time the ground round you changes; after that nothing here is moved by the
 * processor. On Potato the sheet is the old flat one, and only its foam comes ashore. */
import * as THREE from "three";
import { scene, Q, MIRROR } from "../gfx.js";
import { U, AIR, NOISE_GLSL, airUniforms } from "../paint.js";
import { groundTex, TEX, chunks } from "./terrain.js";
import { surface, riverLines, CHUNK } from "./geo.js";
import { S, on } from "../state.js";
import { clamp, damp, smooth } from "../util.js";

const F = 128, CELL = 4, SPAN = F * CELL, field = { value: null }, fieldAt = { value: new THREE.Vector4(1e9, 1e9, 1 / SPAN, 0) }, swell = { value: 0.4 };
let sea = null, plain = null, rich = null; const stat = { ms: 0, open: 0 };

/* The surf, worked out the same way for the shape and for the paint of it.
   d: metres from the waterline, out to sea; answers (height, how much it is breaking, the most it reached, how long since). */
const SURF = `
uniform highp sampler2D field; uniform vec4 fieldAt; uniform float swell;
vec4 fieldOf(vec2 w) { return texture2D(field, (w - fieldAt.xy) * fieldAt.z); }
float fieldK(vec2 w) { vec2 q = abs(w - fieldAt.xy - ${SPAN / 2}.0); return smoothstep(${SPAN / 2 - 40}.0, ${SPAN / 2 - 90}.0, max(q.x, q.y)); }
float setOf(vec2 w) { return vn(w * 0.0071) * 2.6 + vn(w * 0.031 + 5.0) * 0.34; }
float sizeOf(float id, vec2 w) { float r = h21(vec2(id, 4.7)); return (0.5 + 0.6 * r + 0.55 * step(0.78, r)) * (0.55 + 0.9 * vn(w * 0.014 + id * 3.7)); }
vec4 surf(float d, vec2 w, float open, float set) {
  float T = uTime / 7.4 + set, q = 3.1 * log(1.0 + max(d, 0.0) / 24.0) + T, id = floor(q), f = q - id, amp = swell * open;
  float shoal = smoothstep(34.0, 9.0, d), up = 0.5 - f, front = mix(0.46, 0.13, shoal), g = up > 0.0 ? 1.0 - smoothstep(0.0, front, up) : 1.0 - smoothstep(0.0, 0.46, -up); g = mix(g * g * (3.0 - 2.0 * g), g, 0.5);
  float a = amp * sizeOf(id, w) * (0.16 + 0.84 * smoothstep(80.0, 15.0, d)) * (0.3 + 0.7 * smoothstep(1.0, 11.0, d)), h = a * g - amp * 0.16 * smoothstep(1.0, 11.0, d);
  float roll = smoothstep(17.0, 10.0, d) * smoothstep(-0.5, 2.0, d) * smoothstep(0.1, 0.3, a + amp * 0.12);
  float t0 = T + 0.5, id0 = floor(t0), t = t0 - id0, s0 = sizeOf(id0 - 1.0, w), run = t < 0.26 ? sin(t / 0.26 * 1.5708) : pow(max(cos((t - 0.26) / 0.74 * 1.5708), 0.0), 1.15), reach = 0.62 * amp * s0 / (1.0 + 0.55 * amp * s0), most = reach - 0.05;
  float m = smoothstep(8.0, 0.5, d); h = mix(h, (reach + amp * 0.08) * run - 0.05 - amp * 0.08, m);
  float br = roll * (up > 0.0 ? smoothstep(front, front * 0.3, up) : pow(max(1.0 + up * 2.6, 0.0), 1.6)); br = max(br * (1.0 - m * 0.4), m * (t < 0.3 ? 0.95 * smoothstep(0.0, 0.1, t) : 0.95 * pow(max(1.0 - (t - 0.3) * 1.5, 0.0), 1.3)) * smoothstep(0.05, 0.2, amp * s0));
  return vec4(h, br, most, t);
}`;
const BED = `uniform highp sampler2D ground; float bed(vec2 w) { vec2 p = w * 0.5, b = floor(p), f = p - b; ivec2 c = ivec2(b); float a = texelFetch(ground, c & ${TEX - 1}, 0).r, x = texelFetch(ground, (c + ivec2(1, 0)) & ${TEX - 1}, 0).r, z = texelFetch(ground, (c + ivec2(0, 1)) & ${TEX - 1}, 0).r, d = texelFetch(ground, (c + 1) & ${TEX - 1}, 0).r; return mix(mix(a, x, f.x), mix(z, d, f.x), f.y); }`;
export { BED };

export function makeSea(now) {
  const blank = new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType); blank.needsUpdate = true; field.value = blank;
  plain = rings([0, 2, 4, 7, 11, 16, 23, 32, 45, 64, 95, 150, 260, 480, 900, 1800, 4200, 9000], 48); const R = [0]; for (let r = 0.8; r < 92; r += Math.max(0.8, r * 0.032)) R.push(r); rich = rings(R.concat([95, 110, 150, 260, 480, 900, 1800, 4200, 9000]), 144);
  sea = new THREE.Mesh(plain, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, uniforms: Object.assign(airUniforms(), { ground: { value: groundTex }, eye: U.eye, clip0: U.clip0, top: { value: now.top }, hor: { value: now.hor }, fancy: { value: Q.water }, uRain: U.rainy, me: U.me, field, fieldAt, swell, uWind: U.wind, was: MIRROR.tex, wasVP: MIRROR.vp, wasOn: MIRROR.on }),
    vertexShader: `varying vec3 vP; varying float vOpen; uniform vec3 eye; uniform vec4 clip0; uniform float uTime, fancy; ${NOISE_GLSL} ${BED} ${SURF} void main() { vec3 p = position + vec3(floor(eye.x), 0.0, floor(eye.z)); p.y = sin(p.x * 0.35 + uTime * 0.9) * 0.02 + cos(p.z * 0.42 + uTime * 0.7) * 0.02; vOpen = 0.0;
      float r = length(position.xz); if (fancy > 0.5 && r < 94.0 && p.x > clip0.x && p.z > clip0.y && p.x < clip0.z && p.z < clip0.w) { vec4 F = fieldOf(p.xz); float o = F.a * fieldK(p.xz) * smoothstep(92.0, 60.0, r); if (o > 0.01) { vOpen = o; vec4 s = surf(F.r, p.xz, o, setOf(p.xz)); p.y += s.x; if (F.r < 5.0) { float b = bed(p.xz); if (b < s.z + 0.12) p.y = max(p.y, b + 0.035); } } }
      vP = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `varying vec3 vP; varying float vOpen; uniform vec4 clip0; uniform vec3 top, hor, sunCol, shadeCol, me, uWind; uniform float uTime, uNight, fancy, uRain; ${AIR} ${NOISE_GLSL} ${BED} ${SURF}
      uniform highp sampler2D was; uniform mat4 wasVP; uniform float wasOn;
      /* what is across the water, found by walking the bounced look through the picture before this one */
      vec4 mirror(vec3 p, vec3 r, float dist) { float far = 0.6 + fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))) * 0.5, last = 0.0; for (int i = 0; i < 18; i++) { vec4 q = wasVP * vec4(p + r * far, 1.0); if (q.w < 0.2) break; vec2 u = q.xy / q.w * 0.5 + 0.5; if (u.x < 0.0 || u.x > 1.0 || u.y > 1.0 || u.y < 0.0) break; float d = textureLod(was, u, 0.0).a, step1 = far - last; if (d < q.w && q.w - d < step1 * 1.6 + 0.6) { float a = last, b = far; for (int k = 0; k < 4; k++) { float m = (a + b) * 0.5; vec4 g = wasVP * vec4(p + r * m, 1.0); if (textureLod(was, g.xy / g.w * 0.5 + 0.5, 0.0).a < g.w) b = m; else a = m; } q = wasVP * vec4(p + r * b, 1.0); u = q.xy / q.w * 0.5 + 0.5; vec2 e = smoothstep(vec2(0.0), vec2(0.12), u) * smoothstep(vec2(1.0), vec2(0.9), u); return vec4(textureLod(was, u, 0.0).rgb, e.x * e.y * smoothstep(260.0, 120.0, b)); } last = far; far = far * 1.36 + 0.25; } return vec4(0.0); }
      float lace(vec2 p) { p += (vec2(vn(p * 0.7), vn(p * 0.7 + 31.0)) - 0.5) * 0.8; float a = 1.0 - abs(vn(p) * 2.0 - 1.0), b = 1.0 - abs(vn(p * 2.6 + 7.0) * 2.0 - 1.0), c = 1.0 - abs(vn(p * 6.3 + 3.0) * 2.0 - 1.0); return a * 0.42 + b * 0.34 + c * 0.24; }
      void main() { vec3 ray = vP - cameraPosition; float dist = length(ray); vec3 v = -ray / dist; bool near = vP.x > clip0.x && vP.z > clip0.y && vP.x < clip0.z && vP.z < clip0.w; float bd = near ? bed(vP.xz) : -5.0, depth = near ? vP.y * step(0.01, vOpen) - bd : 5.0; if (near && depth < -0.05 && vOpen < 0.01) discard;
        vec2 w = vP.xz; float e = fancy > 0.5 ? 1.0 - smoothstep(60.0, 420.0, dist) * 0.85 : 0.25, o = 0.12, foamy = 0.0, film = 0.0; vec4 F = near ? fieldOf(w) : vec4(60.0, 0.0, 0.0, 0.0); vec2 flow = F.gb * (near ? fieldK(w) : 0.0); float run = length(flow); vec3 n;
        { vec2 q1 = w * 0.33 + uTime * vec2(0.11, 0.07), q2 = w * 0.81 - uTime * vec2(0.09, 0.13); float n0 = vn(q1) + vn(q2) * 0.5, nx = vn(q1 + vec2(o, 0.0)) + vn(q2 + vec2(o * 2.0, 0.0)) * 0.5, nz = vn(q1 + vec2(0.0, o)) + vn(q2 + vec2(0.0, o * 2.0)) * 0.5; n = normalize(vec3((n0 - nx) * e * 1.1, 1.0, (n0 - nz) * e * 1.1)); }
        if (fancy > 0.5 && run > 0.04) { // in a current the ripples are carried: two copies half a turn apart, each let go before it is torn
          float p1 = fract(uTime * 0.22), p2 = fract(p1 + 0.5), k1 = abs(p1 * 2.0 - 1.0); vec2 g = vec2(0.0); float st = 0.0; vec2 dir = flow / run;
          for (int i = 0; i < 2; i++) { float ph = i == 0 ? p1 : p2, kk = i == 0 ? 1.0 - k1 : k1; vec2 a = w - flow * (ph - 0.5) * 4.5 + float(i) * 17.3, q1 = a * 0.42, q2 = a * 1.05 + uTime * 0.05; float n0 = vn(q1) + vn(q2) * 0.6; g += kk * vec2(n0 - vn(q1 + vec2(o, 0.0)) - vn(q2 + vec2(o * 2.0, 0.0)) * 0.6, n0 - vn(q1 + vec2(0.0, o)) - vn(q2 + vec2(0.0, o * 2.0)) * 0.6); if (fancy > 1.5 && dist < 130.0) st += kk * (vn(a * 1.5) + vn((a + dir * 0.45) * 1.5) + vn((a - dir * 0.45) * 1.5) + vn((a + dir * 0.9) * 1.5)) * 0.25; }
          n = normalize(mix(n, vec3(g.x * e * (1.1 + run * 0.9), 1.0, g.y * e * (1.1 + run * 0.9)), smoothstep(0.04, 0.4, run))); float sc = smoothstep(2.6, 0.7, depth); foamy = smoothstep(0.6 - 0.06 * sc, 0.74, st) * (0.12 + 0.5 * sc) * smoothstep(0.2, 0.9, run) * smoothstep(130.0, 60.0, dist);
        }
        float roll = 0.0; if (vOpen > 0.01) { float set = setOf(w); vec4 s = surf(F.r, w, vOpen, set); vec2 gd = vec2(fieldOf(w + vec2(3.0, 0.0)).r - F.r, fieldOf(w + vec2(0.0, 3.0)).r - F.r) / 3.0; float sl = (surf(F.r + 0.4, w, vOpen, set).x - s.x) / 0.4; n = normalize(n - vec3(gd.x, 0.0, gd.y) * clamp(sl, -1.2, 1.2) * smoothstep(-1.0, 3.0, F.r));
          float lc = lace(w * 1.7 + gd * uTime * 0.35), grain = vn(w * 11.0); roll = clamp(-sl * 0.7, 0.0, 1.0); foamy = max(foamy, (0.35 + 0.65 * s.y) * smoothstep(0.9 - s.y * 0.62, 1.02 - s.y * 0.42, lc + (grain - 0.5) * 0.12) * smoothstep(0.0, 0.12, s.y));
          float rest = smoothstep(0.55, 0.85, lace(w * 0.6 + 3.0)) * 0.5 * smoothstep(26.0, 6.0, F.r) * smoothstep(0.1, 0.4, swell * vOpen); foamy = max(foamy, rest * smoothstep(0.5, 0.8, lc));
          foamy = max(foamy, smoothstep(0.75, 1.3, swell) * smoothstep(0.62, 0.8, vn(w * 0.11 + uTime * 0.18 + vn(w * 0.4))) * smoothstep(0.5, 0.75, lc) * smoothstep(12.0, 30.0, F.r)); // white horses
          float line = smoothstep(0.055, 0.0, abs(bd - s.z + 0.05 - (vn(w * 1.3) - 0.5) * 0.09)) * step(0.24, s.w) * (1.0 - s.w) * 1.5 * smoothstep(0.3, 0.6, vn(w * 4.0)); if (F.r < 6.0 && depth < 0.055 + 0.02 * vn(w * 3.0)) { film = 1.0 - smoothstep(0.55, 1.0, s.w); if (bd > s.z + 0.05) discard; } foamy = max(foamy, line); depth = max(depth, 0.02); }
        if (uRain > 0.1 && dist < 30.0) { vec2 c = floor(w * 2.0), r = fract(w * 2.0) - 0.5; float t = fract(uTime * 1.3 + h21(c)); n.xz += normalize(r + 1e-3) * sin((length(r) - t * 0.5) * 40.0) * smoothstep(0.08, 0.0, abs(length(r) - t * 0.5)) * 0.35 * (1.0 - t); }
        float fr = 0.04 + 0.96 * pow(1.0 - max(dot(n, v), 0.0), 4.0); vec3 rf = reflect(-v, n); vec3 sky = mix(hor, top, pow(clamp(rf.y, 0.0, 1.0), 0.6)); if (wasOn > 0.5 && near && dist < 160.0 && fr > 0.05) { vec3 r2 = normalize(vec3(rf.x, max(rf.y, 0.03), rf.z) + vec3(-v.x, v.y, -v.z) * 0.8); vec4 m = mirror(vP, r2, dist); sky = mix(sky, m.rgb, m.a * (1.0 - clamp(foamy, 0.0, 1.0)) * smoothstep(160.0, 90.0, dist)); } float day = 1.0 - uNight * 0.75;
        vec3 shallow = vec3(0.30, 0.74, 0.72) * day, deep = vec3(0.05, 0.27, 0.46) * day; float k = smoothstep(0.0, 4.2, depth); vec3 c = mix(shallow, deep, k); if (fancy > 1.5) { float ca = pow(1.0 - abs(vn(w * 1.7 + uTime * 0.35) - vn(w * 1.7 - uTime * 0.3 + 9.0)), 9.0); c += ca * 0.28 * (1.0 - k) * day * vec3(0.9, 1.0, 0.85) * (1.0 - film); }
        c += vec3(0.1, 0.34, 0.28) * roll * day; // the light comes through a wave as it stands up
        c *= mix(vec3(0.8), sunCol, 0.35); c = mix(c, sky, clamp(fr, 0.0, 0.88)); float sp = pow(max(dot(rf, sunDir), 0.0), 220.0); c += sunCol * smoothstep(0.25, 0.8, sp) * 1.9;
        float foam = 0.0; if (near && vOpen < 0.99) { float sh = depth + (vn(w * 0.9 + uTime * 0.2) - 0.5) * 0.35; foam = smoothstep(0.34, 0.12, sh) + smoothstep(0.07, 0.0, abs(sh - 0.62 - sin(uTime * 0.7) * 0.13)) * 0.55 * smoothstep(0.35, 0.6, vn(w * 1.6)); if (fancy < 0.5) { float b = fract(sh * 0.62 + uTime * 0.13 + vn(w * 0.045) * 1.6); foam = max(foam * (0.55 + 0.45 * sin(uTime * 0.82 + vn(w * 0.045) * 10.0)), smoothstep(0.17, 0.0, abs(b - 0.5)) * smoothstep(1.7, 0.5, sh) * smoothstep(0.25, 0.6, vn(w * 1.3 + 4.0)) * 0.95); } /* the flat sheet has no waves to break, so lines of foam walk in to the shore */ foam *= 1.0 - vOpen; } foam = max(foam, foamy); c = mix(c, vec3(0.95, 0.99, 1.0) * (day + 0.12) * mix(vec3(0.86), sunCol, 0.3), clamp(foam, 0.0, 1.0) * 0.88);
        float a = mix(0.5, 0.96, smoothstep(0.0, 2.4, depth)); a = max(a, fr); if (film > 0.0) a = mix(a, 0.16 + fr * 0.7, film); a = max(a, foam * 0.92); a *= smoothstep(-0.05, 0.06, depth); gl_FragColor = vec4(air(c, ray), near ? a : 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  sea.frustumCulled = false; sea.renderOrder = 6; scene.add(sea); on("quality", () => { sea.material.uniforms.fancy.value = Q.water; seen.set(9, 9, 9, 9); });
}
/** Rings that widen: fine water near, coarse far, one mesh that slides along with you. */
function rings(R, N) {
  const pos = [], ix = []; for (const r of R) for (let i = 0; i <= N; i++) { const a = i / N * 6.28319; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); }
  for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; if (j) ix.push(a, a + 1, b); ix.push(a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); return g;
}

/* ---------------- the map of the shore ---------------- */
const seen = new THREE.Vector4(9, 9, 9, 9); let draft = null, job = null, data = null, tex = null, H = null, D = null, shoreX = 0, shoreZ = 0, shoreD = 1e9;
/* Fifteen milliseconds of sums whenever the ground moves on a square: done a row or two at a time, and shown when it is whole. Nothing the shader reads changes until the end. */
function* survey() {
  const t0 = performance.now(), c = U.clip0.value, x0 = Math.round((c.x + c.z) / 2 / CHUNK - F * CELL / CHUNK / 2) * CHUNK, z0 = Math.round((c.y + c.w) / 2 / CHUNK - F * CELL / CHUNK / 2) * CHUNK;
  if (!data) { data = new Uint16Array(F * F * 4); H = new Float32Array(F * F); D = new Float32Array(F * F); tex = new THREE.DataTexture(data, F, F, THREE.RGBAFormat, THREE.HalfFloatType); tex.minFilter = tex.magFilter = THREE.LinearFilter; field.value = tex; }
  H.fill(NaN); const per = CHUNK / CELL; let any = false; for (const [n, k] of [...chunks()].entries()) { if (n % 8 === 7) yield; if (!k.h) continue; const i0 = (k.cx * CHUNK - x0) / CELL, j0 = (k.cz * CHUNK - z0) / CELL; if (i0 < 0 || j0 < 0 || i0 >= F || j0 >= F) continue; for (let j = 0; j < per; j++) for (let i = 0; i < per; i++) { const h = k.h[(j * 2 + 1) * 33 + i * 2 + 1]; H[(j0 + j) * F + i0 + i] = h; if (h < 0) any = true; } }
  MIRROR.want = any; if (!any) { stat.open = 0; shoreD = 1e9; fieldAt.value.set(x0, z0, 1 / SPAN, 0); data.fill(0); tex.needsUpdate = true; stat.ms = performance.now() - t0; return; } yield;
  // metres to the waterline: exact on either side of it, then counted across, then smoothed so a crest is a line and not a crinkle
  for (let j = 0; j < F; j++) { if (j % 16 === 0) yield; for (let i = 0; i < F; i++) { const k = j * F + i, h = H[k]; let d = 200; if (h === h) for (const q of [i ? k - 1 : k, i < F - 1 ? k + 1 : k, j ? k - F : k, j < F - 1 ? k + F : k]) { const g = H[q]; if (g === g && g < 0 !== h < 0) d = Math.min(d, CELL * Math.abs(h) / (Math.abs(h) + Math.abs(g) + 1e-4)); } D[k] = d; } } yield;
  const a = CELL, b = CELL * 1.414; for (let j = 0; j < F; j++) for (let i = 0; i < F; i++) { const k = j * F + i; if (i) D[k] = Math.min(D[k], D[k - 1] + a); if (j) { D[k] = Math.min(D[k], D[k - F] + a); if (i) D[k] = Math.min(D[k], D[k - F - 1] + b); if (i < F - 1) D[k] = Math.min(D[k], D[k - F + 1] + b); } }
  for (let j = F - 1; j >= 0; j--) for (let i = F - 1; i >= 0; i--) { const k = j * F + i; if (i < F - 1) D[k] = Math.min(D[k], D[k + 1] + a); if (j < F - 1) { D[k] = Math.min(D[k], D[k + F] + a); if (i) D[k] = Math.min(D[k], D[k + F - 1] + b); if (i < F - 1) D[k] = Math.min(D[k], D[k + F + 1] + b); } }
  yield; for (let k = 0; k < F * F; k++) if (H[k] >= 0) D[k] = -D[k]; for (let n = 0; n < 3; n++, yield) for (let j = 1; j < F - 1; j++) for (let i = 1; i < F - 1; i++) { const k = j * F + i; D[k] = (D[k] * 2 + D[k - 1] + D[k + 1] + D[k - F] + D[k + F]) / 6; }
  // how open: is there deep water a good way further out from the middle of the world?
  const O = new Float32Array(81); for (let j = 0; j < 9; j++) for (let i = 0; i < 9; i++) { const x = x0 + i * CHUNK, z = z0 + j * CHUNK, l = Math.hypot(x, z) || 1; if (l < 3600) continue; if (i % 3 === 0) yield; let n = 0; for (const e of [150, 260, 420]) if (surface(x + x / l * e, z + z / l * e) < -6) n++; O[j * 9 + i] = n / 3; }
  const half = THREE.DataUtils.toHalfFloat, V = new Float32Array(F * F * 2); let gx, gz;
  for (const r of riverLines) { yield; for (let i = 1; i < r.pts.length; i++) { const p = r.pts[i - 1], q = r.pts[i], R = r.w * 1.4 + 6; if (Math.max(p[0], q[0]) < x0 - R || Math.min(p[0], q[0]) > x0 + SPAN + R || Math.max(p[1], q[1]) < z0 - R || Math.min(p[1], q[1]) > z0 + SPAN + R) continue; const ex = q[0] - p[0], ez = q[1] - p[1], l = Math.hypot(ex, ez) || 1;
    for (let v = Math.max(0, Math.floor((Math.min(p[1], q[1]) - R - z0) / CELL)); v <= Math.min(F - 1, (Math.max(p[1], q[1]) + R - z0) / CELL); v++) for (let u = Math.max(0, Math.floor((Math.min(p[0], q[0]) - R - x0) / CELL)); u <= Math.min(F - 1, (Math.max(p[0], q[0]) + R - x0) / CELL); u++) { gx = x0 + (u + 0.5) * CELL - p[0]; gz = z0 + (v + 0.5) * CELL - p[1]; const t = clamp((gx * ex + gz * ez) / (l * l), 0, 1), d = Math.hypot(gx - ex * t, gz - ez * t), s = 1.25 * (1 - smooth(r.w * 0.5, R, d)), k = v * F + u; if (s * s > V[k * 2] ** 2 + V[k * 2 + 1] ** 2) { V[k * 2] = ex / l * s; V[k * 2 + 1] = ez / l * s; } } } }
  const ex = S.cam.x, ez = S.cam.z, out = draft || (draft = new Uint16Array(F * F * 4)); let open = 0, near = 1e9, nx = 0, nz = 0; for (let j = 0; j < F; j++) { if (j % 6 === 0) yield; for (let i = 0; i < F; i++) { const k = j * F + i, u = (i + 0.5) / F * 8, v = (j + 0.5) / F * 8, p = Math.min(7, u | 0), q = Math.min(7, v | 0), fu = u - p, fv = v - q; let o = (O[q * 9 + p] * (1 - fu) + O[q * 9 + p + 1] * fu) * (1 - fv) + (O[q * 9 + 9 + p] * (1 - fu) + O[q * 9 + 10 + p] * fu) * fv, still = Math.max(0, 1 - Math.hypot(V[k * 2], V[k * 2 + 1])); o *= still; const c2 = 1 - o; out[k * 4] = half(clamp(D[k], -60, 200)); out[k * 4 + 1] = half(V[k * 2] * c2); out[k * 4 + 2] = half(V[k * 2 + 1] * c2); out[k * 4 + 3] = half(o); if (o > 0.4 && Math.abs(D[k]) < 3) { const d = Math.hypot(x0 + i * CELL - ex, z0 + j * CELL - ez); open++; if (d < near) { near = d; nx = x0 + i * CELL; nz = z0 + j * CELL; } } } }
  data.set(out); fieldAt.value.set(x0, z0, 1 / SPAN, 0); stat.open = open; shoreD = near; shoreX = nx; shoreZ = nz;
  tex.needsUpdate = true; stat.ms = performance.now() - t0;
}
/** Called by sky.js after the weather is known. */
export function updateSea(dt) {
  if (!sea) return; const w = S.weather, c = U.clip0.value; swell.value = damp(swell.value, clamp(0.48 + 0.42 * w.blow + 0.75 * w.rain * (w.kind === "storm" ? 1 : 0.35) + 0.12 * Math.max(0, w.gust - 1), 0.4, 1.5), 0.25, dt);
  if (Q.water > 0 && !c.equals(seen)) { seen.copy(c); if (c.z > c.x) job = survey(); } else if (job) { const t = performance.now(); while (job && performance.now() - t < (S.hurry ? 14 : 1.2)) if (job.next().done) job = null; } const g = Q.water > 0 && stat.open > 6 ? rich : plain; if (sea.geometry !== g) sea.geometry = g;
}
/** Still working out the shore? */
export const seaBusy = () => !!job;
/** How near the breakers are, 0..1, and how big: for the ear. */
export const surfNear = () => { if (stat.open < 7 || shoreD > 900) return 0; const d = Math.hypot(S.cam.x - shoreX, S.cam.z - shoreZ, Math.max(0, S.cam.y - 6)); return smooth(190, 12, d) * clamp(0.35 + swell.value * 0.6, 0, 1); };
export const seaStats = () => ({ ms: +stat.ms.toFixed(2), open: stat.open, swell: +swell.value.toFixed(2), shoreD, shoreX, shoreZ, tris: sea.geometry.index.count / 3 });
