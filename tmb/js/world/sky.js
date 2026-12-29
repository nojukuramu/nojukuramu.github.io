/* sky.js — the hour, the weather, the dome over it all. (The water that shows it back is sea.js.)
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
import { scene, sun, hemi, Q, viewFar, followSun, GRADE, VEIL, SKY } from "../gfx.js";
import { U, AIR, MIST_GLSL, NOISE_TEX, airUniforms } from "../paint.js";
import * as air from "./air.js"; import { makeSea, updateSea } from "./sea.js";
import { S, on, emit } from "../state.js"; import { shows } from "../limit.js";
import { height } from "./terrain.js";
import { clamp, damp, smooth } from "../util.js";
import { realmAt } from "./geo.js"; import * as aloft from "../magic/aloft.js";

export const DAY = 24 * 60;            // seconds in a day
/* hour, sky top, horizon, sunlight, its strength, shade, its strength, the glow round the sun */
const HOURS = [
  [0, 0x0b1a44, 0x2b4a80, 0x9dbcff, 1.25, 0x4a68b0, 0.95, 0x5a80c4], [4.6, 0x182a5a, 0x4e5c94, 0x9cb4f4, 0.95, 0x5662a0, 1.0, 0x8a6aa0], [5.8, 0x5570bc, 0xffb99c, 0xffb27a, 1.8, 0x9a90cc, 1.3, 0xffa070], [6.6, 0x4f86d6, 0xffd9b8, 0xffcf96, 2.4, 0xa0a8dc, 1.4, 0xffc088],
  [7.5, 0x4a90dc, 0xacd0f2, 0xffe2b0, 2.7, 0xa4bfe8, 1.5, 0xffd9a0], [12, 0x2f7cd6, 0x9ccaf2, 0xfff3dc, 3.2, 0xadc8f0, 1.65, 0xfff0d0], [16.5, 0x397ccc, 0xc0d6ee, 0xffe6b4, 2.9, 0xa8bde6, 1.5, 0xffe0a4],
  [17.6, 0x4a7acc, 0xffcdb0, 0xffc890, 2.5, 0xa09cd4, 1.4, 0xffb482], [18.6, 0x4c62b4, 0xffa878, 0xff9e5c, 2.1, 0x7e90d0, 1.35, 0xff8a4c], [19.6, 0x33408a, 0xd07a94, 0x9c8cd8, 0.9, 0x5a78b8, 1.15, 0xd07a80], [21.2, 0x0f2050, 0x34508c, 0x9dbcff, 1.15, 0x4c68ae, 0.95, 0x5a7cc0], [24, 0x0b1a44, 0x2b4a80, 0x9dbcff, 1.25, 0x4a68b0, 0.95, 0x5a80c4]
].map((r) => r.map((v, i) => (i === 0 || i === 4 || i === 6 ? v : new THREE.Color(v))));
const now = { top: new THREE.Color(), hor: new THREE.Color(), sun: new THREE.Color(), shade: new THREE.Color(), glow: new THREE.Color(), k: 1, s: 1 };
S.clock = 9; S.day = 1; S.weather = { kind: "clear", rain: 0, cloud: 0.35, wind: [0.5, 0.25], gust: 1, want: 0, wantCloud: 0.35, left: 200, flash: 0, fog: 0, blow: 0, over: 0, haze: 0, snow: 0, glim: 0 };

/* halo, streaming cirrus, low lid, torn sky | towards the wound in the sky | aurora, rainbow, how sharp the stars are | lightning a long way off: where, how bright */
const way = new THREE.Vector4(), eyeDir = new THREE.Vector3(0, 1, 0), more = new THREE.Vector3(0, 0, 1), farF = new THREE.Vector3(1, 0, 0);
const over = new THREE.Vector3(); /* how far a rain sky has closed over, how heavy it hangs, and how deep in fog you stand */ let dome, rainMesh; const sunVec = new THREE.Vector3(), grey = new THREE.Color(0x8f9bab);
export function init() {
  dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: true, uniforms: Object.assign(airUniforms(), { top: { value: now.top }, hor: { value: now.hor }, cloud: { value: 0.4 }, moon: { value: new THREE.Vector3() }, way: { value: way }, eyeDir: { value: eyeDir }, more: { value: more }, farF: { value: farF }, flash: { value: 0 }, sunUp: { value: 1 }, over: { value: over } }),
    vertexShader: "varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }",
    fragmentShader: `varying vec3 vD; uniform vec3 top, hor, sunCol, sunDir, glowCol, moon, shadeCol; uniform float cloud, uTime, uNight, flash, sunUp; uniform vec4 way; uniform vec3 eyeDir, more, farF; uniform vec3 over; ${MIST_GLSL} ${NOISE_TEX}
      float f4(vec2 p) { return vn(p) * 0.5 + vn(p * 2.03 + 7.1) * 0.26 + vn(p * 4.1 + 3.7) * 0.14 + vn(p * 8.3) * 0.1; }
      /* The drifting field: a few slow swells say where there is cloud at all, and folded noise (its creases point inward, so what lies between
         them is round) heaps up the edge. Every octave is turned from the last, or the grid the noise is made on shows as corners overhead. */
      const mat2 TURN = mat2(0.8, 0.6, -0.6, 0.8);
      float field(vec2 p, float t) { vec2 o = p; p += (vec2(vn(p * 1.3 + 3.1), vn(p * 1.3 + 41.7)) - 0.5) * 0.45; vec2 q = TURN * p; float n = vn(p) * 0.6 + vn(q * 2.1 + 7.3) * 0.4; if (n < t - 0.13) return n - 0.13;
        q = TURN * o * 7.6; float e = abs(vn(q) * 2.0 - 1.0) * 0.5; q = TURN * q * 2.1 + 5.0; e += abs(vn(q) * 2.0 - 1.0) * 0.3; q = TURN * q * 2.2 + 9.0; e += abs(vn(q) * 2.0 - 1.0) * 0.2; return n + (e - 0.42) * 0.17; }
      /* The underside of a rain cloud: rounds hanging side by side, small ones on the large. */
      float bellies(vec2 p) { float e = abs(vn(p) * 2.0 - 1.0) * 0.55; p = TURN * p * 2.1 + 4.0; e += abs(vn(p) * 2.0 - 1.0) * 0.3; p = TURN * p * 2.2 + 8.0; return e + abs(vn(p) * 2.0 - 1.0) * 0.15; }
      /* Noise round the horizon that meets itself: over the last step before the join it turns into what the first one starts with. */
      float ring(vec2 p, float N, float f, float o) { float a = vn(p * f + o); return p.x > N - 1.0 ? mix(a, vn((p - vec2(N, 0.0)) * f + o), p.x - N + 1.0) : a; }
      /* A heap of cumulus, built the way it is drawn: a pile of round puffs, big at the foot and small at the crown, each
         lit as a ball and run together where they touch. p.x counts heaps round the horizon (N of them, so it meets itself), p.y is
         height, and none stands higher than cap: they belong to the horizon, not over your head. No heap is wider than the cells looked in.
         Gives back the light on it (-1..1), how solid, and how high up its own heap. */
      vec3 pile(vec2 p, float N, float sd, float full, float cap, vec3 L) {
        vec2 w = (vec2(ring(p, N, 5.0, sd), ring(p, N, 5.0, sd + 40.0)) - 0.5) * 0.13 + (vec2(ring(p, N, 13.0, sd), ring(p, N, 13.0, sd + 9.0)) - 0.5) * 0.06 + (vec2(ring(p, N, 31.0, sd), ring(p, N, 31.0, sd + 21.0)) - 0.5) * 0.025; float c0 = floor(p.x), foot = p.y + (ring(p, N, 3.0, sd + 60.0) - 0.5) * 0.08; p += w; float cov = 0.0, up = 0.0, sum = 0.0; vec3 nn = vec3(0.0);
        for (int c = -1; c <= 1; c++) { float id = mod(c0 + float(c), N) + sd; float has = h21(vec2(id, 3.7)); if (has > full) continue; float big = 0.34 + 0.36 * h21(vec2(id, 9.1)), tall = big * (0.7 + 2.2 * h21(vec2(id, 5.3)) * h21(vec2(id, 1.9))), cx = c0 + float(c) + 0.5 + (h21(vec2(id, 7.7)) - 0.5) * 0.4; tall = cap * (1.0 - exp(-tall / cap));
          if (abs(p.x - cx) > big * 1.7 || p.y > tall + big * 0.7) continue;
          for (int i = 0; i < PUFFS; i++) { float t = float(i) / float(PUFFS - 1), a = h21(vec2(id * 1.7, float(i) + 0.5)), b = h21(vec2(id * 2.3, float(i) + 8.5)); vec2 q = vec2(cx + (fract(float(i) * 0.618 + a * 0.35) - 0.5) * 2.0 * big * (1.05 - t * 0.85), t * tall * (0.8 + 0.2 * b)); float r = big * (0.52 - 0.3 * t) * (0.75 + 0.5 * b); vec2 d = p - q; float e = r * r - dot(d, d); if (e <= 0.0) continue; float z = sqrt(e), hz = z + (b - 0.3) * r * 0.5 + (1.0 - t) * 0.05, k = exp2(hz * 26.0); cov = max(cov, 1.0 - length(d) / r); nn += vec3(d, z) / r * k; sum += k; up += p.y / max(tall, 0.1) * k; } }
        if (sum <= 0.0) return vec3(0.0); return vec3(dot(normalize(nn), L), smoothstep(0.0, 0.06, cov) * smoothstep(-0.02, 0.1, foot), up / sum); }
      void main() { vec3 d = normalize(vD); float y = max(d.y, 0.0); vec3 c = mix(hor, top, pow(smoothstep(0.0, 0.6, y), 0.6)); float s = max(dot(d, sunDir), 0.0);
        c = mix(c, glowCol * 1.05, sunUp * (pow(s, 3.0) * 0.22 + 0.18 * pow(max(dot(normalize(d.xz + 1e-4), normalize(sunDir.xz)), 0.0), 2.0)) * smoothstep(0.45, 0.0, y)); c += glowCol * (pow(s, 9.0) * 0.12 + pow(s, 70.0) * 0.35) * sunUp; c += vec3(1.0, 0.93, 0.8) * smoothstep(0.9991, 0.9995, s) * 7.0 * sunUp;
        float mo = dot(d, moon); c += (vec3(0.86, 0.9, 1.0) * smoothstep(0.9988, 0.9991, mo) * (0.75 + 0.3 * vn(d.xy * 60.0)) + vec3(0.3, 0.4, 0.8) * pow(max(mo, 0.0), 80.0) * 0.4) * uNight * 1.4;
        if (uNight > 0.05 && d.y > 0.0) { vec3 q = floor(d * 170.0), r = fract(d * 170.0) - 0.5; float n = h21(q.xy + q.z * 17.3); float st = step(0.993, n) * smoothstep(0.24 + 0.2 * fract(n * 311.0), 0.0, length(r)); float mw = smoothstep(0.35, 0.0, abs(dot(d, normalize(vec3(0.6, 0.25, -0.75))) + (vn(d.xz * 6.0) - 0.5) * 0.15)); c += (vec3(0.9, 0.95, 1.0) * st * (0.6 + 0.6 * sin(uTime * 2.0 + n * 900.0)) * 2.4 + vec3(0.22, 0.3, 0.5) * mw * (0.4 + 0.7 * vn(d.xz * 14.0))) * uNight * smoothstep(0.0, 0.25, y) * more.z; }
        if (more.x > 0.01 && d.y > 0.04) { vec2 p = d.xz / (d.y + 0.3); float n = vn(vec2(p.x * 1.1 + uTime * 0.02, p.y * 0.5 + 4.0)) * 0.7 + vn(vec2(p.x * 2.7 - uTime * 0.03, p.y * 1.2)) * 0.3, li = pow(1.0 - abs(2.0 * n - 1.0), 7.0) * (0.55 + 0.45 * vn(vec2(p.x * 21.0 + p.y * 3.0, uTime * 0.35))); c += mix(vec3(0.1, 0.85, 0.5), vec3(0.5, 0.25, 0.95), smoothstep(0.25, 0.75, d.y + n * 0.2)) * li * more.x * smoothstep(0.04, 0.3, d.y) * 0.75; }
        if (way.x > 0.01 && sunUp > 0.05) { float cs = dot(d, sunDir), ring = smoothstep(0.016, 0.0, abs(cs - 0.925)) + smoothstep(0.012, 0.0, abs(cs - 0.72)) * 0.3; vec2 hz = normalize(d.xz + 1e-4), sz = normalize(sunDir.xz + 1e-4); float shaft = smoothstep(0.045, 0.0, abs(hz.x * sz.y - hz.y * sz.x)) * step(0.0, dot(hz, sz)) * smoothstep(0.75, 0.0, d.y); c += glowCol * (ring * 0.4 + shaft * 0.16) * way.x * sunUp * smoothstep(-0.02, 0.1, d.y); }
        vec3 lit = mix(sunCol, vec3(1.0, 0.99, 0.98), (0.36 + 0.32 * smoothstep(0.25, 0.6, sunDir.y)) * sunUp) * mix(1.16, 0.3, uNight), mid = mix(lit, mix(shadeCol, hor, 0.5), 0.6) * mix(0.96, 0.8, uNight), dim = mix(shadeCol * vec3(0.8, 0.9, 0.98), mix(hor, top, 0.3), 0.45) * mix(0.84, 0.7, uNight); /* the shaded side of a cloud is lit by the sky, and is a paler piece of it */ float gold = pow(s, 5.0) * sunUp;
        if (cloud > 0.01 && d.y > 0.02) {
          float hi = f4(vec2(d.x * 0.55 + d.z * 0.2, d.z * 2.6 - d.x) / (d.y + 0.3) * 1.5 + uTime * vec2(0.002, 0.004)); c = mix(c, lit, smoothstep(0.5, 0.95, hi) * 0.42 * smoothstep(0.08, 0.4, d.y)); // combed ice, very high
          // light comes from where the sun stands on the same sheet, so a cloud overhead has a bright side too
          vec2 w = d.xz / (d.y + 0.16), to = sunDir.xz / (max(sunDir.y, 0.0) + 0.16) - w; to *= 0.11 / max(length(to), 0.35); float cover = 0.77 - cloud * 0.44, thin = smoothstep(0.04, 0.2, d.y); vec2 dr = uTime * vec2(0.0042, 0.0022);
          for (int k = 0; k < FIELD; k++) { float far = float(FIELD - 1 - k), t = cover + far * 0.05; vec2 p = w * (1.55 + far * 1.1) + dr * (1.6 - far * 0.7) + far * 13.7; float n = field(p, t), a = smoothstep(t, t + 0.06, n); if (a < 0.01) continue;
            float body = smoothstep(t, t + 0.24, n), sh = (n - field(p + to, t - 0.3)) * 1.5 + 0.1 - body * 0.2; vec3 cc = mix(dim, mid, smoothstep(-0.24, 0.0, sh)); cc = mix(cc, lit, smoothstep(-0.05, 0.14, sh)); cc += glowCol * gold * (1.0 - body) * 0.9; cc = mix(cc, dim * 0.8, max(0.0, cloud - 0.6) * body); cc = mix(cc, mix(hor, cc, 0.35), (1.0 - thin) * 0.8); c = mix(c, cc, a * thin * (0.97 - far * 0.25)); } }
        #if HEAPS > 0
        if (d.y > -0.02 && d.y < 0.7) { float az = atan(d.z, d.x) / 6.2831853, el = asin(d.y); float sa = atan(sunDir.z, sunDir.x) / 6.2831853, da = fract(sa - az + 0.5) - 0.5; /* sin, not da itself: that jumps from one end to the other straight across from the sun, and drew a line down the clouds there */ vec3 L = normalize(vec3(sin(da * 6.2831853) * 1.114, (asin(sunDir.y) - el) * 1.1 + 0.25, 0.5 + 0.35 * s));
          for (int k = 0; k < HEAPS; k++) { float fk = float(k), near = float(k) / max(1.0, float(HEAPS - 1)), N = floor(15.0 - fk * 2.5), high = N * 0.21 * (1.0 - 0.1 * fk); vec2 p = vec2(fract(az + uTime * (0.00002 + 0.00005 * fk) + fk * 0.13) * N, (el - 0.012 + fk * 0.004) * high); vec3 q = pile(p, N, fk * 31.0 + 2.0, 0.62 + cloud * 0.4 - fk * 0.12, high * 0.42, L); if (q.y < 0.01) continue;
            float l = q.x * 0.8 + q.z * 0.24 - 0.02; vec3 cc = mix(dim, mid, smoothstep(-0.2, 0.14, l)); cc = mix(cc, lit, smoothstep(0.3, 0.56, l)); cc += lit * 0.12 * smoothstep(0.72, 0.8, l); cc += glowCol * gold * (1.0 - smoothstep(0.0, 0.4, q.x)) * 0.35; cc = mix(cc, dim * 0.85, clamp(cloud - 0.55, 0.0, 0.45)); float haze = mix(0.38, 0.06, near) + (1.0 - smoothstep(0.0, 0.17, el)) * 0.42; cc = mix(cc, mix(hor, glowCol, 0.5 * gold), clamp(haze, 0.0, 0.92)); c = mix(c, cc, q.y * smoothstep(-0.02, 0.05, d.y)); } }
        #endif
        if (way.y > 0.01 && d.y > 0.02) { vec2 w = d.xz / (d.y + 0.16); w = vec2(w.x * 0.86 + w.y * 0.5, w.y * 0.86 - w.x * 0.5); float n = f4(vec2(w.x * 0.5 - uTime * 0.035, w.y * 3.4 + vn(w * 0.7) * 1.2)); c = mix(c, lit, smoothstep(0.47, 0.72, n) * 0.75 * way.y * smoothstep(0.02, 0.25, d.y)); }
        /* A rain sky. What stands over fair weather is white and has blue behind it, and none of that belongs over rain: this closes under all of it. A low slate
           ceiling in two sheets, the nearer one torn and going faster; heavy bellies with a paler seam where one folds behind the next, and a strip of light left
           along the horizon, which is what says the cloud has an edge somewhere and it is raining here. */
        if (over.x > 0.01 && d.y > -0.03) { float up = max(d.y, 0.0); vec2 w = d.xz / (up + 0.17), dr = uTime * vec2(0.014, 0.008), p = w * 0.95 + dr; p += (vec2(vn(p * 1.2 + 3.0), vn(p * 1.2 + 37.0)) - 0.5) * 0.42;
          vec3 pale = hor * mix(vec3(1.02, 1.03, 1.06), vec3(0.84, 0.88, 0.96), over.y), mids = hor * mix(vec3(0.8, 0.84, 0.92), vec3(0.52, 0.57, 0.68), over.y), slate = hor * mix(vec3(0.6, 0.65, 0.77), vec3(0.28, 0.32, 0.43), over.y);
          float h = bellies(p), far = bellies(p + normalize(w + 1e-4) * 0.13), lee = (h - far) * 2.4, big = vn(p * 0.55 + 9.0); /* lee: which side of a belly this is, the one turned to the light along the horizon or the one turned away */
          vec3 cc = mix(slate, mids, smoothstep(-0.1, 0.16, lee + (big - 0.5) * 0.7)); cc = mix(cc, pale, smoothstep(0.2, 0.42, lee + (big - 0.5) * 0.55) * 0.8); cc = mix(cc, slate * 0.9, smoothstep(0.55, 0.8, big) * 0.35);
          vec2 q = w * 1.5 + dr * 2.8 + 5.0; float rag = field(q, 0.6); cc = mix(cc, slate * 0.82, smoothstep(0.6, 0.7, rag) * 0.75 * smoothstep(0.06, 0.25, d.y)); // scud: torn, near, and in a hurry
          cc += glowCol * pow(s, 6.0) * 0.1 * (1.0 - over.y) * sunUp; cc = mix(cc, hor, smoothstep(0.24, 0.07, up)); /* all of it: the hills far off are this colour, and must not stand paler than what is behind them */ c = mix(c, cc, over.x * (0.35 + 0.65 * smoothstep(-0.03, 0.05, d.y))); }
        if (way.z > 0.01) { vec2 w = d.xz / (max(d.y, 0.0) + 0.22); float n = f4(w * 0.8 + uTime * vec2(0.012, 0.007)); c = mix(c, mix(dim * 0.62, mix(dim, hor, 0.6), n * 1.2) , way.z * 0.9 * smoothstep(-0.02, 0.2, d.y)); }
        if (way.w > 0.01) { vec3 tu = normalize(cross(eyeDir, vec3(0.0, 0.0, 1.0))), tv = cross(tu, eyeDir); vec2 q = vec2(dot(d, tu), dot(d, tv)) / max(dot(d, eyeDir) + 0.45, 0.06); float r = length(q), a = atan(q.y, q.x) + 2.4 * log(r + 0.09) - uTime * 0.022; vec2 k = vec2(cos(a), sin(a)); float n = f4(k * 1.5 + log(r + 0.09) * 1.4 + 9.0), v = pow(1.0 - abs(vn(k * 2.6 + r * 3.0) * 2.0 - 1.0), 16.0); float day = 1.0 - uNight * 0.6;
          vec3 t = mix(vec3(0.05, 0.028, 0.075), vec3(0.21, 0.095, 0.17), smoothstep(0.3, 0.78, n)) * day; t += vec3(1.0, 0.42, 0.8) * (v * 0.2 * smoothstep(1.8, 0.2, r) + smoothstep(0.24, 0.03, r) * 1.3); c = mix(c, t, way.w * smoothstep(2.8, 0.5, r) * smoothstep(-0.04, 0.16, d.y) * 0.93); }
        if (more.y > 0.01) { float t = (acos(clamp(dot(d, -sunDir), -1.0, 1.0)) * 57.296 - 40.2) / 2.8; if (t > 0.0 && t < 1.0) c += clamp(abs(mod(mix(0.78, 0.0, t) * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0) * sin(t * 3.1416) * 0.34 * more.y * smoothstep(-0.02, 0.08, d.y); }
        if (farF.z > 0.01) c += vec3(0.75, 0.78, 1.0) * farF.z * smoothstep(0.86, 1.0, dot(normalize(d.xz + 1e-4), farF.xy)) * smoothstep(0.4, 0.02, d.y) * (0.5 + 0.8 * vn(d.xz * 9.0 + d.y * 14.0));
        c = mix(c, mix(hor, glowCol, 0.55 * s * s * s), smoothstep(0.1, -0.02, d.y)); c = mix(c, mix(uMistCol, glowCol, 0.4 * s * s * s * sunUp), over.z * mix(0.94, 0.5, smoothstep(0.05, 0.9, y))); /* from inside a fog there is a brighter place where the sun is, and no clouds to speak of */ c = mix(c, uMistCol, mistK(d * 2500.0)); c += flash * vec3(0.5, 0.55, 0.8);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  const heaps = () => { const m = dome.material, q = Q.clouds; m.defines = { HEAPS: q > 2 ? 3 : q > 1 ? 2 : 0, PUFFS: q > 2 ? 13 : 9, FIELD: q > 1 ? 2 : 1 }; m.needsUpdate = true; }; heaps();
  dome.frustumCulled = false; dome.renderOrder = 5; scene.add(dome); SKY.dome = dome;
  makeSea(now); makeRain(); air.init(); on("quality", () => { heaps(); });
}

const DROPS = 1400;
function makeRain() {
  const g = new THREE.BufferGeometry(), p = new Float32Array(DROPS * 6), e = new Float32Array(DROPS * 2); for (let i = 0; i < DROPS; i++) { const x = Math.random() * 30, y = Math.random() * 18, z = Math.random() * 30; p.set([x, y, z, x, y, z], i * 6); e[i * 2 + 1] = 1; }
  g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("e", new THREE.BufferAttribute(e, 1));
  rainMesh = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.time, eye: U.eye, amt: { value: 0 }, uWind: U.wind, hor: { value: now.hor }, snow: { value: 0 } },
    vertexShader: "attribute float e; uniform float uTime, snow; uniform vec3 eye, uWind; varying float vA; void main() { float sp = mix(19.0, 2.4, snow); vec3 w = vec3(uWind.x * 3.0, -sp, uWind.y * 3.0) * uTime; w.xz += snow * vec2(sin(uTime + position.y * 3.0), cos(uTime * 0.8 + position.x * 3.0)) * 0.6; vec3 p = mod(position + w - eye, vec3(30.0, 18.0, 30.0)) - vec3(15.0, 8.0, 15.0) + eye; p -= vec3(uWind.x * 0.06, mix(-0.62, -0.05, snow), uWind.y * 0.06) * e; vA = 1.0 - e * 0.6; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }",
    fragmentShader: "varying float vA; uniform float amt; uniform vec3 hor; void main() { gl_FragColor = vec4(mix(hor, vec3(1.0), 0.5), vA * (0.12 + amt * 0.42)); }" }));
  rainMesh.frustumCulled = false; rainMesh.renderOrder = 8; rainMesh.visible = false; scene.add(rainMesh);
}

/** The weather and the light for this frame. `fixed`: a cutscene holding the hour still. */
let fen = 0;
export function update(dt, x, y, z, fixed) {
  if (!fixed) { S.clock += dt * 24 / DAY; if (S.clock >= 24) { S.clock -= 24; S.day++; emit("dawnless", S.day); } }
  const w = S.weather, M = S.mood; w.left -= dt; place(dt, x, z, fixed);
  if (w.left < 0 && S.net.role !== "guest") roll(x, z);
  { // the day's own weather, and on top of it whatever anybody has done to the air (magic/aloft.js). What falls where it is cold is snow
    const K = KINDS[w.kind] || KINDS.clear, L = aloft.look(K, x, z), cold = K.snow || L.fall > K.rain + 0.02 && Math.max(M.snow, M.high - 0.35) > 0.35, to = { over: L.over, fog: L.fog, blow: L.blow, haze: K.haze || 0, snow: cold ? L.fall : 0, glim: K.glim || 0 };
    w.want = cold ? 0 : L.fall; w.wantCloud = L.cloud; w.storm = Math.max(w.kind === "storm" ? 1 : 0, L.storm); w.rain = damp(w.rain, w.want, w.want > w.rain ? 0.25 : 0.12, dt); w.cloud = damp(w.cloud, w.wantCloud, 0.2, dt); for (const k in SLOW) w[k] = damp(w[k], to[k], SLOW[k], dt); }
  w.gust = 0.7 + 0.5 * Math.sin(S.time * 0.21) * Math.sin(S.time * 0.13 + 2) + w.rain * 0.8 + w.blow * 0.7 + M.high * 0.35 - w.fog * 0.35; w.flash = Math.max(0, w.flash - dt * 4);
  U.wet.value = clamp(Math.max(U.wet.value, w.rain * 1.25) - (w.rain > 0.1 ? 0 : dt / 90), 0, 1); U.white.value = clamp(U.white.value + (w.snow > 0.3 ? w.snow * dt / 55 : -dt / 70 * (1 + 2 * w.rain)), 0, 1); // the road stays wet a minute and a half after the rain has gone
  const h = S.clock; let i = 0; while (HOURS[i + 1][0] <= h && i < HOURS.length - 2) i++;
  const a = HOURS[i], b = HOURS[i + 1], t = clamp((h - a[0]) / (b[0] - a[0]), 0, 1), cl = clamp(w.rain * 0.8 * (0.3 + 0.7 * w.over) + Math.max(0, w.cloud - 0.6) * 0.8 * (0.3 + 0.7 * w.over) + 0.32 * w.over * (1 - clamp(w.rain * 1.7, 0, 1)), 0, 0.85);
  now.top.copy(a[1]).lerp(b[1], t); now.hor.copy(a[2]).lerp(b[2], t); now.sun.copy(a[3]).lerp(b[3], t); now.k = a[4] + (b[4] - a[4]) * t; now.shade.copy(a[5]).lerp(b[5], t); now.s = a[6] + (b[6] - a[6]) * t; now.glow.copy(a[7]).lerp(b[7], t);
  const night = 1 - smooth(5.0, 6.6, h) * (1 - smooth(18.9, 20.4, h)); grey.setRGB(0.52, 0.58, 0.66).multiplyScalar(1 - night * 0.8);
  // whose land, and what sort of ground: laid over the hour while the sun is up, and less at its gold ends, which belong to everybody
  const gold = Math.max(M.dawn, M.dusk), lum = 1 - night * 0.8, own = 1 - gold * 0.45; const mix2 = (to, c, k) => to.lerp(C1.copy(c).multiplyScalar(lum), clamp(k * own, 0, 1));
  mix2(now.hor, land.hor, land.kh); mix2(now.top, land.top, land.kt); mix2(now.glow, land.hor, land.kh * 0.5); mix2(now.shade, land.shade, land.ks); if (land.kh > 0.01) now.sun.lerp(C1.copy(land.hor).lerp(WHITE, 0.45), land.kh * 0.4 * own * (1 - night));
  mix2(now.shade, WOODS, M.wood * 0.3 * (1 - way.w)); mix2(now.top, HIGH, M.high * 0.4 * (1 - way.w) * (1 - way.z)); mix2(now.hor, COLD, M.snow * 0.3); grey.lerp(C1.copy(land.hor).multiplyScalar(lum * 0.8), 0.35 * land.kh); grey.multiplyScalar(1 - 0.12 * w.rain - 0.34 * w.rain * w.rain);
  { // the air of a golden haze, and of the hour when the magic in the ground comes up for a look round
    const hz = w.haze * (1 - night), gm = w.glim; now.hor.lerp(C1.copy(HAZE).multiplyScalar(lum), hz * 0.62); now.top.lerp(C1.copy(HAZE_T).multiplyScalar(lum), hz * 0.45); now.glow.lerp(C1.copy(HAZE), hz * 0.4); now.sun.lerp(HAZE, hz * 0.3); now.hor.lerp(C1.copy(GLIM).multiplyScalar(1 - night * 0.62), gm * 0.5); now.top.lerp(C1.copy(GLIM_T).multiplyScalar(1 - night * 0.6), gm * 0.5); now.shade.lerp(C1.copy(GLIM).multiplyScalar(1 - night * 0.45), gm * 0.4); now.hor.lerp(C1.copy(COLD).multiplyScalar(lum * 0.86), w.snow * 0.4); }
  const m = cl; now.top.lerp(grey, m * 0.8); now.hor.lerp(grey, m * 0.72); now.glow.lerp(grey, m * 0.8); const lift = M.wonder * (1 - M.fight);
  // the sun by day and the moon by night, each kept high enough to throw a shadow worth having
  const ang = (h - 6) / 12 * Math.PI, day = night < 0.5; const e = day ? Math.sin(clamp(ang, 0.09, Math.PI - 0.09)) : 0.7; const az = day ? Math.cos(ang) : 0.45;
  sunVec.set(az * 0.92, Math.max(0.2, e) * 0.95, 0.42).normalize(); U.sunDir.value.copy(sunVec); dome.material.uniforms.moon.value.set(0.45 * 0.92, 0.665, 0.42).normalize(); dome.material.uniforms.sunUp.value = 1 - smooth(0.2, 0.55, night);
  const dip = 1 - 0.85 * smooth(0.25, 0.5, night) * (1 - smooth(0.5, 0.75, night));
  sun.color.copy(now.sun); sun.intensity = now.k * (1 - m * 0.62 - 0.2 * w.rain * w.over) * (1 - 0.3 * smooth(0.6, 1, w.fog)) * dip * land.sun * (1 - 0.18 * M.deep) * (1 + 0.16 * lift) * (1 - 0.08 * M.fight); hemi.color.copy(now.shade).lerp(now.hor, 0.25); hemi.groundColor.copy(now.shade).lerp(GROUND, 0.55); hemi.intensity = now.s * 1.25 * (1 + m * 0.12 - w.rain * w.over * 0.46) * (1 + 0.85 * night * (fen = damp(fen, M.realm === "dusk" ? 1 : 0, 0.5, dt))) + w.flash * 3; // the fen at night is dark, but never too dark to find your own hands
  /* How dark it is, by the light there is and not by the clock: a storm at noon lights the windows, and so do dusk and the fen. Lightning is left out, or every lamp would blink with it. */
  { const lum1 = (c) => c.r * 0.3 + c.g * 0.6 + c.b * 0.1, light = sun.intensity * lum1(sun.color) + (hemi.intensity - w.flash * 3) * lum1(hemi.color), want = Math.max(night, 1 - smooth(DIM[0], DIM[1], light)); U.dark.value = fixed || Math.abs(want - U.dark.value) > 0.9 ? want : damp(U.dark.value, want, 1.2, dt); }
  over.set(w.over * (Q.clouds ? 1 : 0.85) * (1 - way.w * 0.7), smooth(0.1, 0.95, w.rain), clamp(w.fog, 0, 1)); U.night.value = night; U.sunCol.value.copy(now.sun).multiplyScalar(0.35 + now.k * 0.2); U.shadeCol.value.copy(now.shade); U.fogColor.value.copy(now.hor); U.glowCol.value.copy(now.glow); U.fogFar.value = Math.max(viewFar(), S.mode !== "play" ? 2400 : 0, Math.min(2600, (y - Math.max(0, height(x, z)) - 14) * 14)) * (1.35 - 0.75 * w.rain) * land.far * (1 - 0.76 * w.fog) * (1 - 0.3 * w.haze) * (1 - 0.4 * w.snow) * (1 - 0.18 * M.wood * (1 - M.high)) * (1 - 0.15 * M.deep) * (1 + 0.12 * M.high + 0.12 * lift) * (Q.view === 4 ? 1.2 : 1);
  U.cloudy.value.set(clamp(w.cloud, 0, 1), Q.clouds ? 0.5 * (1 - way.z * 0.6) * (1 - night) * (1 - 0.75 * smooth(0.6, 0.95, w.cloud)) : 0);
  U.wind.value.set(w.wind[0], w.wind[1], w.gust); U.rainy.value = w.rain; U.time.value = S.time; mist(dt, x, z, night, w, M, lum); gusts(dt, w, M, fixed); signs(dt, x, y, z, night, w, M);
  dome.material.uniforms.cloud.value = Q.clouds ? clamp(w.cloud + w.rain * 0.4, 0, 1) * (1 - way.w * 0.75) : 0; dome.material.uniforms.flash.value = w.flash; const fall = Math.max(w.rain, w.snow * 0.95); rainMesh.visible = fall > 0.04; rainMesh.material.uniforms.amt.value = fall; rainMesh.material.uniforms.snow.value = y > 118 || w.snow > w.rain ? 1 : 0; rainMesh.geometry.setDrawRange(0, Math.floor(DROPS * clamp(0.25 + fall, 0, 1)) * 2);
  followSun(x, y, z, sunVec, Q.shadow > 3000 ? 70 : Q.shadow > 1024 ? 48 : 34); scene.background = null;
  grade(fixed ? 9 : dt, x, z, h, night, w.rain * w.over);
  { // what there is in the air for light to show up in: a little always, more under trees and low sun, a great deal in fog; none of the sun's when a lid is on
    const gold2 = Math.max(M.dawn, M.dusk), wash = U.wet.value * (1 - clamp(w.rain * 2, 0, 1)); VEIL.sun = clamp(0.13 + 1.0 * w.fog + 0.55 * w.haze + 0.5 * w.glim + 0.32 * M.wood * (1 - M.high) + 0.3 * gold2 + 0.3 * wash + 0.25 * night + 0.25 * way.x, 0, 1.5) * (1 - 0.88 * w.over) * (1 - M.under); VEIL.lamp = 0.03 + 0.1 * w.fog + 0.05 * w.rain + 0.03 * w.haze + 0.04 * w.glim + 0.025 * M.dawn + 0.05 * way.z + 0.03 * w.snow; }
  air.update(dt); updateSea(dt);
  // a storm shows itself before it arrives: light with no sound, low down, always from the same side
  farF.z = Math.max(0, farF.z - dt * 3.5); if (w.kind === "storm" && w.rain < 0.8 || w.storm > 0.3 && w.storm < 1 || M.scar > 0.5) { if (Math.random() < dt * 0.22) { const a = Math.atan2(-w.wind[1], -w.wind[0]) + (Math.random() - 0.5) * 0.9; farF.set(Math.cos(a), Math.sin(a), 0.7 + Math.random() * 0.6); if (w.rain > 0.35) emit("thunder", x + farF.x * 380, z + farF.y * 380); } }
  if (fixed && w.rain > 0.75 && Math.random() < dt * 0.05) { w.flash = 1; emit("thunder", x + (Math.random() - 0.5) * 400, z + (Math.random() - 0.5) * 400); } // in a scene. Out in the world the cloud has to earn it: aloft.js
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
  GRADE.bloom = 1 + 0.5 * lift + 0.2 * M.calm * gold + 0.35 * M.holy + 0.25 * w.fog + (M.realm === "lumen" ? 0.2 : 0); const L_ = shows(S.me), beat = L_ && L_ * (0.8 + 0.2 * Math.sin(S.time * (3 + 4 * L_))); GRADE.bloom += 0.5 * beat; GRADE.sat += 0.14 * beat; GRADE.con += 0.05 * beat; GRADE.rays = land.rays * (1 + 0.6 * M.wood + 0.5 * M.holy + 0.6 * lift + 0.5 * w.fog); const c = EL[M.el] || EL[""], b = M.boss * (0.75 + 0.25 * Math.sin(S.time * 1.7)); GRADE.edge.set(c[0] * b, c[1] * b, c[2] * b, clamp(0.55 * M.fight + 0.5 * M.boss + 0.2 * M.danger * M.night + 0.4 * M.hurt - 0.3 * lift, 0, 1.4));
}

/* ---------------------------------------------------------------
   Whose air it is
   --------------------------------------------------------------- */
/* The haze and how much of it, the sky overhead and how much, the shade and how much | how far you see, how strong the sun is, its shafts |
   mist: how deep, how thick, its colour | the dome's own: halo, streaming, lid, torn. */
const P = (hor, kh, top, kt, shade, ks, far, sunK, rays, md, mk, mc, halo, stream, lid, torn) => ({ hor: new THREE.Color(hor), kh, top: new THREE.Color(top), kt, shade: new THREE.Color(shade), ks, far, sun: sunK, rays, md, mk, mc: new THREE.Color(mc), way: [halo, stream, lid, torn] });
const LAND = {
  hearth: P(0xffe6c0, 0.08, 0x3f8fe6, 0.0, 0xb8b4d8, 0.1, 1, 1, 1, 9, 0.0004, 0xf2e6d8, 0, 0, 0, 0), tide: P(0xc4ece6, 0.5, 0x3aa6cc, 0.35, 0x9cc8d0, 0.3, 0.82, 0.98, 0.9, 24, 0.0016, 0xd4efec, 0, 0, 0, 0),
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
  const g = Math.max(0, height(x, z)), jump = Math.abs(g - low.y) > 40; low.y = jump ? g : damp(low.y, g * (1 - M.water), 0.7, dt); const early = Math.max(M.dawn, M.night * 0.45), sum = land.mk * (1 + M.dawn * 0.8) + 0.006 * M.deep * (0.5 + early) + 0.009 * M.water * early + 0.0035 * M.dawn * (1 - M.high) + 0.0085 * w.fog + 0.0012 * w.haze + 0.0016 * w.glim + 0.0035 * w.blow * dusty(M) + 0.002 * U.wet.value * (1 - w.rain) * (1 - night);
  const want = sum * (1 - 0.9 * M.high) * (1 - 0.55 * M.town) * (1 - 0.4 * M.wonder); low.k = jump ? want : damp(low.k, want, 0.5, dt); U.mist.value.set(low.y - 0.5, land.md + 7 * M.deep + 22 * w.fog, low.k, 0.92); C1.copy(land.mc).multiplyScalar(lum * (1 - 0.35 * w.rain)); U.mistCol.value.copy(C1).lerp(now.hor, 0.35);
}
/* The gusts go where the wind goes; when it turns they die down first, or the whole field would spin.
   When Grass wind waves is on, also advance the weather-shaped meadow wave field (dir, travel phase, strength)
   and its character (chop, sunlit crest sheen, shadow trough, blade tilt). */
function gusts(dt, w, M, fixed) {
  const g = U.gust.value, l = Math.hypot(w.wind[0], w.wind[1]) || 1, a = w.wind[0] / l, b = w.wind[1] / l, same = g.x * a + g.y * b > 0.995, ddt = fixed ? 9 : dt;
  if (!same && g.z < 0.03) { g.x = a; g.y = b; }
  g.z = damp(g.z, same ? clamp((w.gust - 0.45) * 0.8, 0, 1.3) : 0, 0.8, ddt);
  const ww = U.windWave.value, ws = U.windStyle.value;
  if (!Q.grassWind) { ww.w = 0; return; }
  if (ww.x * a + ww.y * b <= 0.995 && (ww.w < 0.04 || fixed)) { ww.x = a; ww.y = b; }
  const aligned = ww.x * a + ww.y * b > 0.995;
  const high = M ? M.high : 0, blow = w.blow || 0, rain = w.rain || 0, storm = w.storm || 0, fog = w.fog || 0, over = w.over || 0, haze = w.haze || 0, snow = w.snow || 0, glim = w.glim || 0, cloud = w.cloud || 0;
  const speed = clamp(6.5 + cloud * 3.0 + rain * 5.5 + blow * 11.5 + storm * 5.0 + high * 3.0 - fog * 4.5 - haze * 1.5 - snow * 1.8, 2.4, 26);
  ww.z += speed * dt; if (ww.z > 1e5) ww.z -= 1e5;
  const wantStr = aligned ? clamp(0.62 + (w.gust - 0.7) * 0.42 + blow * 0.72 + rain * 0.32 + storm * 0.35 + high * 0.22 - fog * 0.55 - snow * 0.22, 0.14, 2.0) : 0;
  ww.w = damp(ww.w, wantStr, 1.4, ddt);
  const sunlit = (1 - over * 0.75) * (1 - fog * 0.7), sunRain = rain > 0.1 && over < 0.5 ? 0.35 : 0;
  ws.x = damp(ws.x, clamp(0.18 + blow * 0.38 + rain * 0.32 + storm * 0.48 - fog * 0.15 - haze * 0.12 - glim * 0.12, 0.05, 1.0), 1.2, ddt);
  ws.y = damp(ws.y, clamp(0.55 + sunlit * 0.55 + haze * 0.25 + glim * 0.35 + sunRain + blow * 0.25 - fog * 0.45 - over * 0.2, 0.15, 1.4), 1.2, ddt);
  ws.z = damp(ws.z, clamp(0.38 + over * 0.28 + blow * 0.32 + rain * 0.25 + storm * 0.25 - fog * 0.32, 0.1, 1.15), 1.2, ddt);
  ws.w = damp(ws.w, clamp(0.55 + blow * 0.65 + rain * 0.45 + storm * 0.45 + high * 0.2 - fog * 0.4 - snow * 0.15, 0.15, 1.75), 1.2, ddt);
}
/* What the sky does now and then: the northern lights over a cold clear height, and a bow when the sun gets in under the rain. */
function signs(dt, x, y, z, night, w, M) {
  const clear = 1 - smooth(0.4, 0.7, w.cloud); more.x = damp(more.x, night * clear * (S.day % 3 === 1 || M.snow > 0.3 ? 1 : 0) * Math.max(M.high, M.snow) * (1 - M.scar) + w.glim * (0.35 + 0.65 * night), 0.3, dt); const bow = w.want < 0.3 && w.rain < 0.4 || w.kind === "sunshower" ? smooth(0.25, 0.6, U.wet.value) * (1 - night) * smooth(0.95, 0.72, sunVec.y) * (1 - way.z) * (1 - way.w) * (1 - w.fog) * (1 - w.over) : 0; more.y = damp(more.y, bow, 0.25, dt); more.z = (1 + 0.5 * M.high) * (1 - way.z * 0.9) * (1 - clamp(land.mk * 60, 0, 0.6));
}
const DIM = [2, 3.2]; /* sun and sky together: about 4.5 on a clear noon, 2.5 in rain, 1.5 in a storm, under 1.5 by night */
const C1 = new THREE.Color(), GROUND = new THREE.Color(0x9a8a6a);
/* Every kind of weather, at any hour of the day or night: rain, cloud | the lid of a rain sky, fog, wind, golden haze, snow, and glimmer. A name travels between two players
   (net.js) and everything else is read from here, so both stand under the same sky. Ten letters at most. */
export const KINDS = {
  cloudless: { rain: 0, cloud: 0.03 }, clear: { rain: 0, cloud: 0.32 }, cloudy: { rain: 0, cloud: 0.64 }, overcast: { rain: 0, cloud: 0.9, over: 1 },
  mist: { rain: 0, cloud: 0.4, fog: 0.5 }, fog: { rain: 0, cloud: 0.6, fog: 1 }, haze: { rain: 0, cloud: 0.18, haze: 1, fog: 0.08 }, wind: { rain: 0, cloud: 0.5, blow: 1 },
  drizzle: { rain: 0.24, cloud: 0.74, over: 0.92, fog: 0.12 }, rain: { rain: 0.58, cloud: 0.88, over: 1 }, storm: { rain: 1, cloud: 0.95, over: 1, blow: 0.7 },
  sunshower: { rain: 0.34, cloud: 0.42 }, snowfall: { rain: 0, cloud: 0.85, over: 0.9, snow: 1, fog: 0.1 }, glimmer: { rain: 0, cloud: 0.12, glim: 1, fog: 0.14 }
};
/* and how fast each of them comes and goes. */
const SLOW = { over: 0.22, fog: 0.15, blow: 0.3, haze: 0.15, snow: 0.2, glim: 0.15 };
const HAZE = new THREE.Color(0xffd9a0), HAZE_T = new THREE.Color(0x9ab8cc), GLIM = new THREE.Color(0xb4d4f0), GLIM_T = new THREE.Color(0x6a78d0);
/* How often each comes to each land, out of a hundred; what is left over is clear. */
const ODDS = {
  hearth: { cloudless: 9, cloudy: 15, overcast: 6, mist: 6, fog: 4, haze: 7, wind: 6, drizzle: 6, rain: 8, storm: 4, sunshower: 6, glimmer: 3 }, tide: { cloudless: 6, cloudy: 13, overcast: 8, mist: 8, fog: 8, haze: 2, wind: 8, drizzle: 10, rain: 11, storm: 8, sunshower: 8, glimmer: 2 },
  gale: { cloudless: 9, cloudy: 11, overcast: 5, mist: 3, fog: 5, wind: 24, drizzle: 3, rain: 6, storm: 7, sunshower: 5, snowfall: 10, glimmer: 3 }, stone: { cloudless: 9, cloudy: 11, overcast: 8, mist: 3, fog: 4, haze: 14, wind: 20, drizzle: 4, rain: 6, storm: 5, snowfall: 6, glimmer: 2 },
  lumen: { cloudless: 14, cloudy: 11, overcast: 2, mist: 8, fog: 3, haze: 20, wind: 4, drizzle: 3, rain: 3, storm: 2, sunshower: 7, glimmer: 6 }, dusk: { cloudy: 8, overcast: 16, mist: 13, fog: 18, wind: 2, drizzle: 12, rain: 12, storm: 7, glimmer: 4 },
  scar: { cloudy: 12, overcast: 16, mist: 5, fog: 8, haze: 6, wind: 26, storm: 3, glimmer: 9 }
};
function roll(x, z) {
  const w = S.weather, o = ODDS[realmAt(x, z)] || ODDS.hearth, M = S.mood, was = w.kind; const dry = 1 - 0.8 * aloft.parched(realmAt(x, z)); let r = Math.random() * 100, kind = "clear"; for (const k in o) if ((r -= o[k] * (KINDS[k].rain || KINDS[k].snow ? dry : 1)) < 0) { kind = k; break; }
  if (KINDS[was] && KINDS[was].rain > 0.2 && Math.random() < 0.3) kind = Math.random() < 0.5 ? "mist" : "sunshower"; // it seldom just stops
  if (M.fight > 0.3 && KINDS[kind].fog > 0.3) kind = "cloudy"; if (KINDS[kind].rain && Math.max(M.snow, M.high - 0.35) > 0.3) kind = "snowfall";
  w.left = (kind === "glimmer" ? 110 : 140) + Math.random() * 260; set(kind); const a = Math.random() * 6.28; w.wind = [Math.cos(a) * 0.6, Math.sin(a) * 0.6];
}
export function set(kind) { const w = S.weather, q = KINDS[kind] || KINDS.clear; w.kind = KINDS[kind] ? kind : "clear"; w.want = q.rain; w.wantCloud = q.cloud; }
on("thunder", (x, z, y) => { if (y != null) { const d = Math.hypot(x - S.cam.x, z - S.cam.z); S.weather.flash = Math.max(S.weather.flash, clamp(1.2 - d / 500, 0, 1)); } });
/** All of it at once, for a scene, a test or a photograph. */
export function force(kind) { set(kind); const w = S.weather, q = KINDS[w.kind]; w.rain = q.rain; w.cloud = q.cloud; for (const k in SLOW) w[k] = q[k] || 0; U.white.value = w.snow; w.left = 1e9; }
export const hourName = () => { const h = S.clock; return h < 5 ? "Deep night" : h < 7 ? "Dawn" : h < 11 ? "Morning" : h < 14 ? "Noon" : h < 18 ? "Afternoon" : h < 20 ? "Dusk" : "Night"; };
export const isNight = () => S.clock < 5.6 || S.clock > 20;
