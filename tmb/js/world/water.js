/* water.js — the hill streams and the falls, drawn and heard: brooks that hurry and rest, curtains that fray, spray that catches a bow.
 *
 * Where they run is streams.js. The look is the sea's (sea.js: its shallows, its light, its rain rings), upgraded to
 * run downhill: the ripples are laid along each stream's own length, quicker where it is steep, white over the steps, laced below
 * them and torn into a V behind every stone. The curtain began as towns.js's fallMat, the scrolling sheet of the ravine falls;
 * here water speeds up as it drops, comes away from a wall of wet rock in tongues, and has a bottom: spray, a boiling
 * pool, and a rainbow when the sun is behind you, which is sky.js's bow with its own arithmetic.
 *
 * A stream is raised when you come near it: one mesh for its water, one for its falls and spray, one for its stones. All of
 * the movement is in the shaders. The great falls stand as cheap cards from as far as you can see, in one draw.
 *
 *   waterAt(x, z)     the height of whatever water is here, stream or sea, or null
 *   currentAt(x, z)   which way a stream pushes here [x, z], or null
 *   hear()            how near the brook and the fall are, 0..1, for ambience.js
 *   me.wade           how deep you are standing in a stream, in metres, for the legs and the feet */
import * as THREE from "three";
import { scene, Q, viewFar } from "../gfx.js";
import { U, AIR, NOISE_GLSL, airUniforms, paint } from "../paint.js";
import { Geo, rgb, mixc } from "../mesh.js";
import { L } from "../surfaces.js";
import { groundTex, height } from "./terrain.js";
import { riverLines, bridges } from "./geo.js";
import { streams, falls, streamAt } from "./streams.js";
import { box } from "./brush.js";
import { BED } from "./sea.js";
import { mote } from "../magic/magicfx.js";
import { S, on, emit, turn as myTurn } from "../state.js";
import { clamp, lerp, smooth, noise, mulberry } from "../util.js";

let world = null, runMat = null, fallMat = null, stoneMat = null, farMesh = null, rings = null, leaves = null, tick = 0, ear = { brook: 0, fall: 0 }; const up = new Map(), stat = { ms: 0, build: 0 };
const upU = { value: new Float32Array(64) }, sky2 = { top: { value: new THREE.Color(0x4d95e6) }, hor: U.fogColor }, fancy = { value: 2 };

/* ---------------------------------------------------------------
   Shaders
   --------------------------------------------------------------- */
const CUTIN = "(p.x > clip0.x && p.z > clip0.y && p.x < clip0.z && p.z < clip0.w)";
function shaders() {
  runMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, uniforms: Object.assign(airUniforms(), { ground: { value: groundTex }, clip0: U.clip0, top: sky2.top, hor: sky2.hor, uRain: U.rainy, fancy }),
    vertexShader: `attribute vec4 run; attribute vec4 way; varying vec3 vP; varying vec4 vR, vW; uniform vec4 clip0; void main() { vec3 p = position; vR = run; vW = way; float d = length(p - cameraPosition); if (!${CUTIN}) p.y += 0.5 + d * 0.0035; vP = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `varying vec3 vP; varying vec4 vR, vW; uniform vec4 clip0; uniform vec3 top, hor, sunCol; uniform float uTime, uNight, uRain, fancy; ${AIR} ${NOISE_GLSL} ${BED}
      float rid(vec2 p) { return 1.0 - abs(vn(p) * 2.0 - 1.0); }
      void main() { vec3 ray = vP - cameraPosition; float dist = length(ray); vec3 v = -ray / dist, p = vP; bool near = ${CUTIN}; float depth = near ? vP.y - bed(vP.xz) : 0.45; if (depth < 0.0) discard;
        // vR: seconds down the stream (so the pattern goes by at one rate and is drawn out where the water hurries), metres across it, how broken, how fast. vW: which way (x, z), how far out to the edge, 1 for the wake of a stone
        float s = vR.x, a = vR.y, k = vR.z, sp = vR.w, day = 1.0 - uNight * 0.75, t = uTime, e = 1.0 - smoothstep(25.0, 160.0, dist) * 0.8; vec2 dir = vW.xy;
        float hold = 1.0 - 0.45 * vW.z * vW.z, m = t; vec2 q1 = vec2(a * 0.9 + vn(vec2(s * 0.3, a)) * 0.8, s * 0.5 - m * 0.5 * 1.0), q2 = vec2(a * 2.3 - 3.0, s * 1.25 - m * 1.25 * 1.12), q3 = vec2(a * 5.5, s * 2.2 - m * 2.2 * 0.92); float o = 0.14;
        float n0 = vn(q1) + vn(q2) * 0.55, na = vn(q1 + vec2(o, 0.0)) + vn(q2 + vec2(o * 2.0, 0.0)) * 0.55, ns = vn(q1 + vec2(0.0, o)) + vn(q2 + vec2(0.0, o * 2.0)) * 0.55, gk = (0.9 + k * 1.5 + sp * 0.2) * e; vec2 g = vec2(n0 - na, n0 - ns) * gk; vec3 n = normalize(vec3(-dir.y * g.x + dir.x * g.y, 1.0, dir.x * g.x + dir.y * g.y));
        float foam = 0.0, f1 = rid(vec2(a * 2.1, s * 0.9 - m * 0.9) + 2.0) * 0.4 + rid(vec2(a * 5.2, s * 2.3 - m * 2.3)) * 0.33 + rid(vec2(a * 12.0, s * 5.6 - m * 5.6)) * 0.27 * e + 0.13 * (1.0 - e);
        if (vW.w > 0.5) { // behind a stone: two lines that open, a slick between, and a curl that turns
          float x = vW.z, y = abs(vR.y), open = 0.16 + x * 0.62, line = smoothstep(0.17, 0.02, abs(y - open)) * (1.0 - x), head = smoothstep(0.24, 0.0, x) * smoothstep(0.75, 0.3, y), swirl = smoothstep(0.62, 0.9, rid(vec2(atan(vR.y, x - 0.35) * 0.8 + t * 1.6, length(vec2(vR.y, x - 0.35)) * 4.0 - t * 0.4))) * smoothstep(0.7, 0.3, y) * (1.0 - x);
          foam = max(line * smoothstep(0.35, 0.65, vn(vec2(vR.y * 5.0, x * 7.0 - t * 3.0))) , max(head * 0.8 * smoothstep(0.3, 0.6, vn(vec2(vR.y * 6.0, x * 9.0 - t * 4.0))), swirl * 0.35)); if (foam < 0.03) discard; gl_FragColor = vec4(air(vec3(0.94, 0.98, 1.0) * (day + 0.08) * mix(vec3(0.85), sunCol, 0.3), ray), foam * 0.85 * smoothstep(120.0, 60.0, dist));
        } else {
          float kk = k * (0.3 + 1.15 * vn(vec2(a * 0.7 + 4.0, s * 0.42 - m * 0.42))); kk = mix(kk, k, k * k * k); foam = smoothstep(0.92 - kk * 0.5, 1.08 - kk * 0.34, f1 + k * k * 0.1) * smoothstep(0.02, 0.2, k) * (0.55 + 0.45 * k); float edge = depth + (vn(vec2(s * 1.4 - m * 0.4, a * 2.0)) - 0.5) * 0.12; foam = max(foam, smoothstep(0.13, 0.03, edge) * 0.55 * smoothstep(0.35, 0.65, vn(vec2(s * 2.5 - m * 1.2, a * 3.0))));
          foam = max(foam, smoothstep(0.74, 0.9, vn(vec2(a * 1.6, s * 0.35 - m * 0.35)) * 0.6 + f1 * 0.42) * 0.35 * hold); // lines of bubbles going down
          if (uRain > 0.1 && dist < 24.0) { vec2 w2 = vP.xz * 2.2, c = floor(w2), r = fract(w2) - 0.5; float u = fract(t * 1.4 + h21(c)); n.xz += normalize(r + 1e-3) * sin((length(r) - u * 0.5) * 40.0) * smoothstep(0.08, 0.0, abs(length(r) - u * 0.5)) * 0.4 * (1.0 - u); }
          float fr = 0.04 + 0.96 * pow(1.0 - max(dot(n, v), 0.0), 4.0); vec3 rf = reflect(-v, n), sky = mix(hor, top, pow(clamp(rf.y, 0.0, 1.0), 0.6)) * 0.92;
          vec3 c = mix(vec3(0.36, 0.66, 0.60), vec3(0.07, 0.33, 0.40), smoothstep(0.1, 1.15, depth)) * day; if (fancy > 1.5) { float ca = pow(1.0 - abs(vn(q1 * 2.3 + t * 0.2) - vn(q1 * 2.3 - t * 0.17 + 9.0)), 8.0); c += ca * 0.2 * day * vec3(0.95, 1.0, 0.8); } c += (vn(q3) - 0.5) * 0.1 * day;
          c *= mix(vec3(0.8), sunCol, 0.35); c = mix(c, sky, clamp(fr, 0.0, 0.85)); float gl = pow(max(dot(rf, sunDir), 0.0), 150.0); c += sunCol * smoothstep(0.2, 0.75, gl) * 1.7;
          c = mix(c, vec3(0.95, 0.99, 1.0) * (day + 0.1) * mix(vec3(0.86), sunCol, 0.3), clamp(foam, 0.0, 1.0) * 0.9); float al = mix(0.34, 0.86, smoothstep(0.0, 0.9, depth)); al = max(max(al, fr), foam * 0.95) * smoothstep(0.0, 0.07, depth); al *= near ? smoothstep(1.0, 0.9 - k * 0.22, vW.z + (vn(vec2(s * 6.0 - m * 2.0, a)) - 0.5) * 0.2 * k) : smoothstep(0.75, 0.4, vW.z); gl_FragColor = vec4(air(c, ray), al); }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  /* uvw: across 0..1, down 0..1, width | kind 0 a curtain, 1 spray, 2 a far card; drop; seed; which stream | mid: a card's own middle */
  const fall = (far) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: Object.assign(airUniforms(), { upU, hor: sky2.hor, uRain: U.rainy }),
    vertexShader: `attribute vec3 uvw; attribute vec4 fk; varying vec3 vP, vU; varying vec4 vK; uniform float uTime, upU[64]; uniform vec3 uWind; void main() { vU = uvw; vK = fk; vec3 p = position; ${far ? "if (upU[int(fk.w + 0.5)] > 0.5) p = vec3(0.0, -9999.0, 0.0);" : ""}
      if (fk.x > 0.5 && fk.x < 1.5 || fk.x > 2.5) { vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), Up = vec3(0.0, 1.0, 0.0); vec2 c = uvw.xy * 2.0 - 1.0; float br = 1.0 + 0.09 * sin(uTime * 0.9 + fk.z * 7.0); p.xz += uWind.xy * uWind.z * 0.35 * uvw.y * uvw.z; p += (R * c.x * 1.1 + Up * c.y) * uvw.z * br; p += normalize(cameraPosition - p) * min(uvw.z * 0.5, 3.0); }
      vP = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `varying vec3 vP, vU; varying vec4 vK; uniform float uTime, uNight, uRain; uniform vec3 sunCol, hor, shadeCol; ${AIR} ${NOISE_GLSL}
      void main() { vec3 ray = vP - cameraPosition; float day = 1.0 - uNight * 0.72, dist = length(ray); vec3 white = vec3(0.95, 0.985, 1.0) * mix(shadeCol * 0.55 + 0.42, sunCol, 0.42) * day; vec4 o;
        if (vK.x > 0.5 && vK.x < 1.5 || vK.x > 2.5) { vec2 c = vU.xy * 2.0 - 1.0; float r = length(c); vec2 q = c * 1.35 + vK.z; float n = vn(q * 1.3 + vec2(0.0, -uTime * 0.33)) * 0.6 + vn(q * 3.1 + vec2(uTime * 0.12, -uTime * 0.7)) * 0.4; float a = smoothstep(1.0, 0.15, r) * smoothstep(0.2, 0.8, n) * (0.5 - 0.22 * c.y); a *= vK.x > 2.5 ? 0.0 : 0.95 * smoothstep(1.0, 6.0, dist); vec3 col = mix(white, hor * day, 0.25);
          float t = (acos(clamp(dot(normalize(ray), -sunDir), -1.0, 1.0)) * 57.296 - 40.0) / 3.2; if (t > 0.0 && t < 1.0) { float bow = sin(t * 3.1416) * (1.0 - uNight) * (1.0 - uRain * 0.7) * smoothstep(1.0, 0.3, r) * smoothstep(6.0, 14.0, vK.y); vec3 b = clamp(abs(mod(mix(0.78, 0.0, t) * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); col = mix(col, col * 0.6 + b * 0.62, bow * 0.62); a = max(a, bow * (vK.x > 2.5 ? 0.34 * (0.6 + 0.6 * n) : 0.3)); } o = vec4(col, a); }
        else { // falling faster the further it has come: the pattern is laid by how long it has been in the air
          float air_ = sqrt(max(vU.y, 0.0) * vK.y * 0.204), m = vU.x * vU.z, tt = air_ - uTime * 0.85, fray = vn(vec2(m * 0.9 + vK.z, tt * 1.1)); float n = vn(vec2(m * 2.6 + vK.z * 5.0, tt * 3.4)) * 0.45 + vn(vec2(m * 7.5, tt * 6.5 + vK.z)) * 0.35 + vn(vec2(m * 17.0, tt * 11.0)) * 0.2, tongue = smoothstep(0.25, 0.75, fray);
          float e = min(vU.x, 1.0 - vU.x) * vU.z, ed = smoothstep(0.0, 0.25 + vU.y * 0.9, e + (n - 0.5) * 0.9 * (0.3 + vU.y)); float thin = smoothstep(0.0, 1.0, vU.y) * 0.62, a = smoothstep(thin * 0.8, thin * 0.8 + 0.3, n * 0.72 + tongue * 0.42); a = mix(0.72, a, smoothstep(0.0, 0.1, vU.y)) * ed; a = max(a, 0.55 * ed * smoothstep(0.86, 1.0, vU.y) * n * 1.5); ${far ? "a = ed * (0.6 + 0.4 * n);" : ""}
          float w = smoothstep(0.12, 0.85, air_) * 0.62 + (n - 0.5) * 1.15 + tongue * 0.3; vec3 glass = vec3(0.24, 0.55, 0.60) * day * mix(vec3(0.8), sunCol, 0.35), c = mix(glass, white, clamp(w, 0.0, 1.0)); c *= 0.62 + 0.42 * n + 0.2 * tongue; c += sunCol * smoothstep(0.72, 0.86, n) * 0.18 * day; o = vec4(c, a * 0.93); }
        o.rgb = air(o.rgb, ray); if (o.a < 0.004) discard; gl_FragColor = o;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  fallMat = fall(false); fallMat.far = fall(true); stoneMat = paint({ rim: 0.12 });
}

/* ---------------------------------------------------------------
   Raising a stream
   --------------------------------------------------------------- */
class Buf { constructor(n) { this.p = []; this.a = n.map(() => []); this.n = n; this.i = []; } v(x, y, z, ...at) { this.p.push(x, y, z); at.forEach((l, i) => this.a[i].push(...l)); return this.p.length / 3 - 1; } build(names) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); names.forEach((n, i) => g.setAttribute(n, new THREE.Float32BufferAttribute(this.a[i], this.n[i]))); g.setIndex(this.i); g.computeBoundingSphere(); return g; } }
const BIG = 2.2, SILL = 2.3, ACROSS = [-1.0, -0.72, -0.4, 0, 0.4, 0.72, 1.0], THIN = [-1, -0.5, 0, 0.5, 1];
const dirAt = (st, i) => { const a = Math.max(0, i - 1), b = Math.min(st.n - 1, i + 1), x = st.x[b] - st.x[a], z = st.z[b] - st.z[a], l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
/** The water of it: a ribbon wider than its bed, whose edge is wherever the ground comes up through it. */
function ribbon(st, rocks) {
  const B = new Buf([4, 4]), cols = Q.water ? ACROSS : THIN, m = cols.length; let k = 0, last = -1, hard = 3.4, time = 0, ls = 0, ly = st.y[0];
  const row = (x, y, z, i, s, kk, sp, joined, D, edge = 0) => { time += Math.hypot(Math.max(0, s - ls), ly - y) / Math.max(0.4, sp); ls = Math.max(ls, s); ly = y; const e = st.w[i] + (kk > 0.25 && y > st.y[i] + 0.02 || kk > 0.4 && !joined ? 0.5 : 1.25), d = D || dirAt(st, i), base = B.p.length / 3; for (const c of cols) { const o = c * e, bow = edge * c * c * c * c; B.v(x - d[1] * o, y + bow, z + d[0] * o, [time, o, kk, sp], [d[0], d[1], Math.abs(c), 0]); } if (joined && last >= 0) for (let c = 0; c < m - 1; c++) B.i.push(last + c, last + c + 1, base + c, last + c + 1, base + c + 1, base + c); last = base; };
  for (let i = 0; i < st.n; i++) {
    const y = st.y[i], drop = i < st.n - 1 ? y - st.y[i + 1] : 0, was = i ? st.y[i - 1] - y : 0, d = dirAt(st, i), ds = i ? st.s[i] - st.s[i - 1] : 0; k *= Math.exp(-ds / hard * (hard > 3.5 ? 1 : 1.5)); if (k < 0.1) hard = 3.4; const calm = 0.55 + 0.45 * clamp(2.4 / st.w[i] - 0.5, 0, 1.2), sp = calm * 0.8 + 0.5 * k;
    if (was > 0.12) { k = clamp(was > BIG ? 1 : 0.2 + was * 0.34, 0, 1); if (was > BIG) { last = -1; hard = 3.4 + Math.min(7, was * 0.22); for (const u of [-0.6, 1.6, 3.8]) row(st.x[i] + d[0] * u, y, st.z[i] + d[1] * u, i, st.s[i] + u, 1, 0.8, u > 0, d); }  else row(st.x[i] + d[0] * 1.15, y, st.z[i] + d[1] * 1.15, i, st.s[i] + 1.15, k, 1.3, true, d); continue; }
    row(st.x[i], y, st.z[i], i, st.s[i], Math.max(k, drop > 0.12 ? 0.12 : 0), sp, i > 0, d);
    if (drop > BIG) { row(st.x[i] + d[0] * SILL * 0.6, y - 0.03, st.z[i] + d[1] * SILL * 0.6, i, st.s[i] + SILL * 0.6, 0.18, sp + 0.5, true, d); row(st.x[i] + d[0] * (SILL + 0.2), y - 0.12, st.z[i] + d[1] * (SILL + 0.2), i, st.s[i] + SILL, 0.3, sp + 1, true, d); }
    if (drop > 0.12 && drop <= BIG) row(st.x[i] + d[0] * 0.75, y - drop * 0.24, st.z[i] + d[1] * 0.75, i, st.s[i] + 0.75, clamp(0.3 + drop * 0.35, 0, 1), 1.9, true, d, -drop * 0.3);
  }
  if (Q.water) wakes(B, rocks);
  return B.build(["run", "way"]);
}
/** Its stones: in the bed, at the sides of every step, and a wall of wet rock behind every fall. */
function stones(st, rocks, solids) {
  const G = new Geo(), R = mulberry(st.seed), dark = 0x5d5a57, pale = 0x8d8882, green = 0x46583a;
  const rock = (x, z, r, inWater, y, d) => { if (Q.water < 1 && r < 0.55) return; if (Math.abs(height(x + 1, z) - height(x - 1, z)) + Math.abs(height(x, z + 1) - height(x, z - 1)) > 2.6) return; const h = height(x, z), q = 0.7 + R() * 0.5, top = h + r * 0.5 * q; G.place(x, h + r * 0.12, z, R() * 6.3, 1, (R() - 0.5) * 0.5, (R() - 0.5) * 0.5).on(L.rock).set(0, inWater ? 0.4 : 0.1).ball(0, 0, 0, r * (0.85 + R() * 0.4), r * 0.72 * q, r * (0.75 + R() * 0.4), mixc(inWater ? dark : pale, green, R() * (inWater ? 0.2 : 0.55)), Q.water < 1 ? 5 : Q.detail > 3 ? 9 : 7, inWater ? 0x33342f : 0x4c4f42, 0.24); if (inWater && y != null && top > y + 0.02 && r > 0.28) rocks.push({ x, z, y, r, d }); if (r > 0.62 && world) { const e = r * 0.58; solids.push(box(x - e, h - 0.4, z - e, x + e, h + r * 0.62 * q, z + e, { kind: "stone" })); } };
  for (let i = 2; i < st.n - 2; i++) {
    const d = dirAt(st, i), drop = st.y[i] - st.y[i + 1], at = (u, o) => [st.x[i] + d[0] * u - d[1] * o, st.z[i] + d[1] * u + d[0] * o], w = st.w[i], bend = 1 - Math.min(1, w / 9);
    if (drop > 0.12 && drop <= BIG) { for (const s of [-1, 1]) { const p = at(0.4 + R() * 0.7, s * (w * 0.82 + R() * 0.7)); rock(p[0], p[1], 0.45 + R() * 0.5 + drop * 0.2, true); } if (R() < 0.75) { const p = at(1.5 + R(), (R() - 0.5) * w * 1.3); rock(p[0], p[1], 0.3 + R() * 0.45, true, st.y[i + 1], d); } }
    else if (R() < 0.34 && drop < 0.12) { const p = at(R() * 3 - 1.5, (R() - 0.5) * w * 1.5); rock(p[0], p[1], 0.34 + R() * R() * 0.8, true, st.y[i], d); }
    if (R() < 0.3 + bend * 0.1) { const s = R() < 0.5 ? -1 : 1, p = at(R() * 3, s * (w + 0.35 + R() * 1.6)); rock(p[0], p[1], 0.3 + R() * 0.6, false); }
  }
  for (const f of falls) if (f.stream === st.id) { wall(G, f, R); const n = Math.round(4 + Math.min(9, f.drop * 0.35)), c = Math.cos(f.a), s = Math.sin(f.a), w = st.w[Math.min(st.n - 1, f.i + 2)]; for (let j = 0; j < n; j++) { const b = (j / n + R() * 0.08) * 6.283, r = Math.max(w, f.w) * (0.72 + R() * 0.45) + 0.4, x = f.fx + c * (w * 0.75 + 1.4) + Math.cos(b) * r, z = f.fz + s * (w * 0.75 + 1.4) + Math.sin(b) * r; if ((x - f.x) * c + (z - f.z) * s < SILL + 0.5) continue; if (Math.cos(b - f.a) > 0.75 && Math.hypot(x - f.fx, z - f.fz) > w) continue; rock(x, z, 0.5 + R() * (0.5 + Math.min(1.3, f.drop * 0.045)), true, f.bot, [c, s]); } }
  return G.empty ? null : G.build();
}
/* A piece of one of the great rivers, as if it were a stream, so leaves ride it and stones part it. Its water is the sea's. */
const reaches = []; for (const r of riverLines) for (let a = 0; a < r.pts.length - 1; a += 9) { const l = r.pts.slice(a, a + 10), x = [], z = [], s = []; for (let i = 0; i < l.length - 1; i++) for (let k = 0; k < 5; k++) { x.push(lerp(l[i][0], l[i + 1][0], k / 5)); z.push(lerp(l[i][1], l[i + 1][1], k / 5)); } if (x.length < 6) continue; for (let i = 0; i < x.length; i++) s.push(i ? s[i - 1] + Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]) : 0); const cx = x[x.length >> 1], cz = z[z.length >> 1]; reaches.push({ id: "r" + reaches.length, river: true, n: x.length, x, z, s, y: new Array(x.length).fill(0), w: new Array(x.length).fill(r.w * 0.85), cx, cz, r: Math.max(...x.map((q, i) => Math.hypot(q - cx, z[i] - cz))) + 10, seed: Math.floor(cx * 7 + cz) }); }
function riverStones(st, rocks, solids) {
  const G = new Geo(), R = mulberry(st.seed); for (let i = 1; i < st.n - 1; i++) { if (R() > 0.42) continue; const d = dirAt(st, i), side = R() < 0.5 ? -1 : 1, m = 1 + Math.floor(R() * 3), o0 = side * st.w[i] * (0.45 + R() * 0.75); for (let j = 0; j < m; j++) { const o = o0 + (R() - 0.5) * 3.4, u = (R() - 0.5) * 5, x = st.x[i] + d[0] * u - d[1] * o, z = st.z[i] + d[1] * u + d[0] * o, h = height(x, z); if (h < -1.8 || h > 0.25) continue; const r = clamp((0.2 + R() * 0.5 - h) / 0.85, 0.4, 2.1) * (j ? 0.8 : 1); G.place(x, h + r * 0.12, z, R() * 6.3, 1, (R() - 0.5) * 0.4, (R() - 0.5) * 0.4).on(L.rock).set(0, 0.35).ball(0, 0, 0, r * (0.8 + R() * 0.4), r * 0.76, r * (0.75 + R() * 0.4), mixc(0x7b7771, 0x46583a, R() * 0.4), 9, 0x33342f, 0.24); if (h + r * 0.8 > 0.03) rocks.push({ x, z, y: 0.02, r: r * 0.8, d }); if (r > 0.7) solids.push(box(x - r * 0.55, h - 0.4, z - r * 0.55, x + r * 0.55, h + r * 0.75, z + r * 0.55, { kind: "stone" })); } }
  // and the piers of a bridge, where build.js stands them
  for (const b of bridges) { const mx = (b.ax + b.bx) / 2, mz = (b.az + b.bz) / 2; let bi = -1, bd = 24; for (let i = 0; i < st.n; i++) { const e = Math.hypot(st.x[i] - mx, st.z[i] - mz); if (e < bd) { bd = e; bi = i; } } if (bi < 0) continue; const l = Math.hypot(b.bx - b.ax, b.bz - b.az), n = Math.max(3, Math.round(l / 7)), d = dirAt(st, bi); for (let i = 1; i < n; i++) { const x = lerp(b.ax, b.bx, i / n), z = lerp(b.az, b.bz, i / n); if (height(x, z) < -0.3) rocks.push({ x: x + d[0] * 1.6, z: z + d[1] * 1.6, y: 0.02, r: 1.5, d }); } }
  return G.empty ? null : G.build();
}
function wakes(B, rocks) { for (const r of rocks) { const l = 1.5 + r.r * 3.6, w = r.r * 1.5 + 0.3, b = B.p.length / 3; for (const [u, v] of [[0, -1], [0, 1], [1, -1], [1, 1]]) B.v(r.x + r.d[0] * (u * l - r.r * 0.5) - r.d[1] * v * w, r.y + 0.03, r.z + r.d[1] * (u * l - r.r * 0.5) + r.d[0] * v * w, [0, v, 0, 1], [r.d[0], r.d[1], u, 1]); B.i.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } }
const mix3 = (a, b, t) => mixc(a, b, clamp(t, 0, 1));
/** Rock with ledges, standing where the hill was cut; black where the water has it wet. */
function wall(G, f, R) {
  const c = Math.cos(f.a), s = Math.sin(f.a), W = f.w * 1.25 + 2.2 + Math.min(6, f.drop * 0.16), nu = Q.detail > 3 ? 18 : 12, nv = Math.max(5, Math.min(Q.detail > 3 ? 26 : 16, Math.round(f.drop / 1.1) + 4)), sd = R() * 90, P = [];
  const at = (u, v) => { const o = u * W, rough = noise(o * 0.55 + sd, v * f.drop * 0.5, 71) * 0.7 + noise(o * 1.7, v * f.drop * 1.5 + sd, 72) * 0.28, led = Math.pow(Math.abs(Math.sin(v * f.drop * 0.42 + noise(o * 0.3, sd, 73) * 2)), 3) * 0.55, side = u * u * u * u; const out = v < 1e-6 ? -0.9 : SILL - 0.25 + 1.1 * Math.pow(v, 0.8) + (rough + led) * Math.min(1, v * 4) * (1 - side * 0.4) - side * 1.6 - (1 - v) * side * 0.6; return [f.x + c * out - s * o, f.top - 0.2 - v * (f.drop + 0.9) + side * 0.5, f.z + s * out + c * o]; };
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(at(i / nu * 2 - 1, j ? 0.004 + 0.996 * (j - 1) / (nv - 1) : 0));
  G.at(null).on(L.cliff).set(0, 0.35); const base = G.p.length / 3, w = nu + 1; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = P[j * w + Math.max(0, i - 1)], b = P[j * w + Math.min(nu, i + 1)], e = P[Math.max(0, j - 1) * w + i], g = P[Math.min(nv, j + 1) * w + i], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = g[0] - e[0], vy = g[1] - e[1], vz = g[2] - e[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1, q = nx * c + nz * s < 0 ? -1 : 1, p = P[j * w + i], u = Math.abs(i / nu * 2 - 1), wet = smooth(1, 0.35, u * W / (f.w + 1.6)); G.set(0, 0.12 + 0.35 * wet); G.v(p[0], p[1], p[2], nx / l * q, ny / l * q, nz / l * q, rgb(mix3(mix3(0x8a847c, 0x4c6238, smooth(0.1, 0.5, noise(p[0] * 0.4, p[1] * 0.4, 74)) * 0.7), 0x35383a, wet * 0.8))); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * w + i; G.i.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); } G.set(0);
}
/** The falls of one stream: sheets, one behind another, and what they throw up. `far`: the cheap card. */
function curtain(B, f, far) {
  const c = Math.cos(f.a), s = Math.sin(f.a), sheets = far ? 1 : Q.water < 1 ? 1 : f.kind === "veil" ? 2 : 3, R = mulberry((f.i + 1) * 977 + f.stream), nu = far ? 2 : 8, nv = far ? 5 : Math.min(16, 6 + Math.round(f.drop / 4)), v0 = 2.1;
  for (let q = 0; q < sheets; q++) {
    const w0 = f.w * (q ? 0.72 : 0.94) * 2, off = q ? (R() - 0.5) * f.w * 0.22 : 0, sd = R() * 20, base = B.p.length / 3;
    for (let j = 0; j <= nv; j++) { const v = j / nv, t = Math.sqrt(2 * v * f.drop / 9.8), w = w0 * (1 + (f.kind === "veil" ? 0.55 : 0.16) * Math.sqrt(v) * Math.min(1.4, f.drop / 14)); for (let i = 0; i <= nu; i++) { const u = i / nu, o = (u - 0.5) * w + off, bulge = noise(o * 0.7 + sd, v * 2.2, 75) * 0.45 * Math.min(1, v * 5), out = (far ? 4 : SILL + Math.min(1, v * 14) * 0.3) + v0 * Math.min(t, 2.1) + q * 0.32 * Math.min(1, v * 6) + bulge - (u - 0.5) ** 2 * 0.8; B.v(f.x + c * out - s * o, f.top + 0.03 - Math.max(0, v - 0.0) * (f.drop + 0.15) - q * 0.02, f.z + s * out + c * o, [u, v, w], [far ? 2 : 0, f.drop, sd, f.stream]); } }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i; B.i.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1); }
  }
}
function spray(B, f, far) {
  if (!far && Q.water < 1 && f.drop < 12) return; const c = Math.cos(f.a), s = Math.sin(f.a), R = mulberry((f.i + 1) * 131 + f.stream), out = SILL + 0.6 + 2.1 * Math.min(2.1, Math.sqrt(2 * f.drop / 9.8)), n = far ? 1 : Q.water < 1 ? 1 : f.drop < 5 ? 2 : Math.min(9, 4 + Math.round(f.w * 0.35 + f.drop * 0.07)), big = clamp(1.2 + f.drop * 0.2 + f.w * 0.25, 1.4, 14);
  for (let j = 0; j <= n; j++) { const arc = j === n; if (arc && (far || Q.water < 1 || f.whole < 12)) break; const o = (R() - 0.5) * f.w * 1.9, u = out + (arc ? 4 : R() * big * 0.5), r = arc ? 9 + Math.min(f.drop, 40) * 0.45 : big * (0.55 + R() * 0.6) * (far ? 1.4 : 1), base = B.p.length / 3, sd = R() * 40; for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) B.v(f.x + c * u - s * o, f.bot + r * 0.55, f.z + s * u + c * o, [a, b, r], [arc ? 3 : 1, f.whole, sd, f.stream]); B.i.push(base, base + 1, base + 2, base, base + 2, base + 3); }
}
function raise(st) {
  const t0 = performance.now(), rocks = [], solids = [], t = { st, solids, meshes: [] }, add = (g, m, o) => { const q = new THREE.Mesh(g, m); q.matrixAutoUpdate = false; q.renderOrder = o; scene.add(q); t.meshes.push(q); return q; };
  if (st.river) { const g = riverStones(st, rocks, solids); if (g) add(g, stoneMat, 0).receiveShadow = true; if (Q.water && rocks.length) { const B = new Buf([4, 4]); wakes(B, rocks); add(B.build(["run", "way"]), runMat, 6.25); } for (const b of solids) world.add(b); up.set(st.id, t); stat.build = performance.now() - t0; return; }
  const g = stones(st, rocks, solids); if (g) { const m = add(g, stoneMat, 0); m.receiveShadow = true; m.castShadow = Q.shadow > 1024; } for (const b of solids) world.add(b); add(ribbon(st, rocks), runMat, 6.2); const B = new Buf([3, 4]); for (const f of falls) if (f.stream === st.id) curtain(B, f); for (const f of falls) if (f.stream === st.id) spray(B, f); if (B.i.length) add(B.build(["uvw", "fk"]), fallMat, 6.4);
  up.set(st.id, t); upU.value[st.id] = 1; stat.build = performance.now() - t0;
}
function lower(t) { for (const m of t.meshes) { scene.remove(m); m.geometry.dispose(); } for (const b of t.solids) world.remove(b); up.delete(t.st.id); if (!t.st.river) upU.value[t.st.id] = 0; }

/* ---------------------------------------------------------------
   Rings, and leaves that go down with it
   --------------------------------------------------------------- */
const RINGS = 40, LEAVES = 26, M4 = new THREE.Matrix4(), QT = new THREE.Quaternion(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), boats = []; let ringI = 0;
function small() {
  const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); g.setAttribute("rk", new THREE.InstancedBufferAttribute(new Float32Array(RINGS * 3).fill(-99), 3));
  rings = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { uTime: U.time, uNight: U.night }, vertexShader: "attribute vec3 rk; varying vec2 vU; varying float vA; uniform float uTime; void main() { float t = (uTime - rk.x) / rk.y; vU = uv * 2.0 - 1.0; vA = t < 0.0 || t > 1.0 ? 0.0 : (1.0 - t) * rk.z; vec3 p = position * (0.25 + t * 0.9); gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(vA > 0.0 ? p : vec3(0.0), 1.0); }", fragmentShader: "varying vec2 vU; varying float vA; uniform float uNight; void main() { float r = length(vU), a = smoothstep(0.16, 0.0, abs(r - 0.84)) + smoothstep(0.12, 0.0, abs(r - 0.52)) * 0.5; if (a * vA < 0.01) discard; gl_FragColor = vec4(vec3(0.93, 0.98, 1.0) * (1.0 - uNight * 0.6), a * vA * 0.6); }" }), RINGS); rings.frustumCulled = false; rings.renderOrder = 6.3; scene.add(rings);
  const l = new Geo(); l.on(0).tube([{ p: [0, 0.01, -0.11], r: 0.004, c: 0xffffff, f: 0.9 }, { p: [0, 0.0, 0], r: 0.055, c: 0xffffff, f: 0.9 }, { p: [0, 0.02, 0.1], r: 0.006, c: 0xffffff, f: 0.9 }], 5); leaves = new THREE.InstancedMesh(l.build(), paint({ rim: 0.1 }), LEAVES); leaves.frustumCulled = false; leaves.renderOrder = 0; const c = new THREE.Color(); for (let i = 0; i < LEAVES; i++) { leaves.setMatrixAt(i, M4.makeScale(0, 0, 0)); leaves.setColorAt(i, c.set([0xc8862e, 0x9c5a24, 0x7c8a34, 0xd8a63c, 0x5f7a2e][i % 5])); } scene.add(leaves);
}
/** A ring on whatever water is at (x, z). */
export function ring(x, y, z, size, secs, k) { if (!rings) return; const i = ringI++ % RINGS, A = rings.geometry.attributes.rk; rings.setMatrixAt(i, M4.compose(V1.set(x, y + 0.04, z), QT.identity(), V2.set(size, 1, size))); rings.instanceMatrix.needsUpdate = true; A.setXYZ(i, U.time.value, secs, k); A.needsUpdate = true; }
function drift(dt, x, z) {
  let any = false; for (let i = 0; i < LEAVES; i++) { const b = boats[i] || (boats[i] = { st: null, i: 0, t: 0, o: 0, a: Math.random() * 6, s: 1, k: 0 });
    if (!b.st) { if (Math.random() > dt * 2 || !up.size) continue; const l = [...up.values()], st = l[Math.floor(Math.random() * l.length)].st, j = Math.floor(Math.random() * (st.n - 2)); if (Math.hypot(st.x[j] - x, st.z[j] - z) > 38) continue; b.st = st; b.i = j; b.t = 0; b.o = (Math.random() - 0.5) * 1.3; if (height(st.x[j], st.z[j]) > st.y[j]) { b.st = null; continue; } b.k = 0; b.s = 0.7 + Math.random() * 0.8; }
    const st = b.st, l = Math.max(0.3, st.s[b.i + 1] - st.s[b.i]), drop = st.y[b.i] - st.y[b.i + 1], v = (0.55 + 0.45 * clamp(2.4 / st.w[b.i] - 0.5, 0, 1.2)) * (1 - 0.4 * b.o * b.o) + (drop > 0.12 ? 1.6 : 0); b.t += v * dt / l; b.k = Math.min(1, b.k + dt); b.a += dt * (0.3 + 0.7 * Math.sin(b.i + b.s * 9)); any = true;
    if (b.t >= 1) { b.t = 0; b.i++; if (b.i >= st.n - 2 || drop > BIG || Math.hypot(st.x[b.i] - x, st.z[b.i] - z) > 46) { b.st = null; leaves.setMatrixAt(i, M4.makeScale(0, 0, 0)); continue; } }
    const j = b.i, w = lerp(st.w[j], st.w[j + 1], b.t) * 0.7 * b.o, d = dirAt(st, j); leaves.setMatrixAt(i, M4.compose(V1.set(lerp(st.x[j], st.x[j + 1], b.t) - d[1] * w, lerp(st.y[j], st.y[j + 1], b.t) + 0.03, lerp(st.z[j], st.z[j + 1], b.t) + d[0] * w), QT.setFromAxisAngle(UP, b.a), V2.setScalar(b.s * b.k)));
  } if (any) leaves.instanceMatrix.needsUpdate = true;
}

/* ---------------------------------------------------------------
   Questions
   --------------------------------------------------------------- */
export function waterAt(x, z) { const h = height(x, z), s = streamAt(x, z, 1.4); if (s && s.y > h && s.y > 0) return s.y; return h < 0 ? 0 : null; }
export function currentAt(x, z) { const s = streamAt(x, z, 0); return s ? [s.dx, s.dz] : null; }
export const hear = () => ear;
/** Is something at (x, y, z) in the way of falling water? */
export function underFall(x, y, z) { for (const f of falls) { if (Math.abs(f.x - x) > 16 || Math.abs(f.z - z) > 16 || y > f.top + 0.5 || y < f.bot - 1.5) continue; const c = Math.cos(f.a), s = Math.sin(f.a), u = (x - f.x) * c + (z - f.z) * s, o = -(x - f.x) * s + (z - f.z) * c, at = SILL + 0.3 + 2.1 * Math.min(2.1, Math.sqrt(2 * Math.max(0, f.top - y) / 9.8)); if (Math.abs(u - at) < 1.1 && Math.abs(o) < f.w * 1.1) return f; } return null; }

/* ---------------------------------------------------------------
   Every step, and every frame
   --------------------------------------------------------------- */
export function init(w) { world = w; w.water = waterAt; shaders(); small(); farCards(); on("quality", () => { fancy.value = Q.water; for (const t of [...up.values()]) lower(t); }); fancy.value = Q.water; }
function farCards() { const B = new Buf([3, 4]); for (const f of falls) if (f.drop > 9 && f.whole > 14) { curtain(B, f, true); if (f.drop > 14) spray(B, f, true); } if (!B.i.length) return; farMesh = new THREE.Mesh(B.build(["uvw", "fk"]), fallMat.far); farMesh.frustumCulled = false; farMesh.matrixAutoUpdate = false; farMesh.renderOrder = 6.1; scene.add(farMesh); }
const feet = new WeakMap(); let wetT = 0;
/** Legs in a stream: drops, rings, a sound, and how deep. */
function wade(b, dt, mine) {
  if (b.dead || b.asleep) return 0; const s = streamAt(b.x, b.z, 0.8); if (!s) return 0; const deep = s.y - b.y, y = s.y; if (deep < 0.04 || deep > 2.2 || y <= 0) return 0; let q = feet.get(b); if (!q) feet.set(b, (q = { x: b.x, z: b.z, t: 0 })); const v = Math.hypot(b.vx || 0, b.vz || 0), go = Math.hypot(b.x - q.x, b.z - q.z); q.t -= dt;
  if (go > 0.75 || q.t < 0) { const push = clamp(v / 7, 0, 1); if (go > 0.75) for (let i = 0; i < 2 + push * 7; i++) { const a = Math.random() * 6.283, k = 0.5 + push * 1.6; mote(b.x, y + 0.05, b.z, Math.cos(a) * k * 0.6 + (b.vx || 0) * 0.3, 1 + Math.random() * 2 * k, Math.sin(a) * k * 0.6 + (b.vz || 0) * 0.3, 0.45 + Math.random() * 0.3, 0.05, 0.015, 8, 0, 0xffffff, 0xbfe4ff, 0.8); } ring(b.x, y, b.z, 1.1 + push * 1.2, 1.1, 0.35 + push * 0.6); if (go > 0.75 && mine) emit("wade", b.x, y, b.z, push); q.x = b.x; q.z = b.z; q.t = 0.8; }
  return deep;
}
export function update(dt, me) {
  const t0 = performance.now(); me.wade = wade(me, dt, true); if (me.wade > 0.3 && me.st) me.st.wet = Math.max(me.st.wet || 0, 0.6); let n = 0; for (const l of [S.foes, S.folk]) if (l && l.length) for (const b of l) if (n < 12 && Math.abs(b.x - me.x) < 40 && Math.abs(b.z - me.z) < 40) { n++; wade(b, dt); }
  wetT -= dt; if (wetT < 0) { wetT = 0.1; const f = underFall(me.x, me.y + 1.2, me.z); if (f && me.st) { me.st.wet = Math.max(me.st.wet || 0, 1); if (me.st.burn) me.st.burn = 0; for (let i = 0; i < 9; i++) { const a = Math.random() * 6.283; mote(me.x + Math.cos(a) * 0.25, me.y + 1.75, me.z + Math.sin(a) * 0.25, Math.cos(a) * 1.7, 0.8 + Math.random(), Math.sin(a) * 1.7, 0.5, 0.06, 0.02, 9, 0, 0xffffff, 0xbfe4ff, 0.8); } } }
  stat.step = performance.now() - t0;
}
const near = (st, x, z) => { let b = 1e9; for (let i = 0; i < st.n; i += 3) { const d = (st.x[i] - x) ** 2 + (st.z[i] - z) ** 2; if (d < b) b = d; } return Math.sqrt(b); };
let more = 0; export const busy = () => more;
export function far(dt) {
  if (!runMat) return; const t0 = performance.now(), c = S.cam, me = S.mode === "play" ? S.me : null, x = me ? me.x : c.x, z = me ? me.z : c.z; tick -= S.hurry ? 1 : dt;
  if (tick < 0) { tick = 0.25; const R = clamp(viewFar() * 0.6, 200, 480); let best = null, bd = R; for (const l of [streams, reaches]) for (const st of l) { const t = up.get(st.id), rough = Math.hypot(st.cx - x, st.cz - z) - st.r; if (rough > R * 1.3) { if (t) lower(t); continue; } const d = near(st, x, z); if (t) { if (d > R * 1.25) lower(t); } else if (d < bd) { bd = d; best = st; } } more = best ? 1 : 0; if (best) { myTurn("brook", () => raise(best)); tick = 0.06; } listen(c); sky2.top.value.copy(U.fogColor.value).lerp(DEEP, 0.55 * (1 - U.night.value * 0.8)); }
  if (dt && Q.water) drift(dt, x, z); stat.ms = stat.ms * 0.95 + (performance.now() - t0) * 0.05;
}
const DEEP = new THREE.Color(0x3f86d6);
/** What of it can be heard from the camera: a brook to thirty metres, a tall fall to three hundred. */
function listen(c) {
  let b = 0, f = 0; for (const t of up.values()) { const st = t.st; let d2 = 1e9, k = 0; for (let i = 0; i < st.n; i += 2) { const d = (st.x[i] - c.x) ** 2 + (st.y[i] - c.y) ** 2 + (st.z[i] - c.z) ** 2; if (d < d2) { d2 = d; k = i; } } b = Math.max(b, Math.pow(smooth(34, 2, Math.sqrt(d2)), 1.4) * (0.6 + 0.4 * smooth(0, 0.6, st.y[Math.max(0, k - 2)] - st.y[Math.min(st.n - 1, k + 2)]))); }
  for (const q of falls) { const reach = 26 + Math.min(300, q.drop * 5 + q.w * 6); if (Math.abs(q.fx - c.x) > reach || Math.abs(q.fz - c.z) > reach) continue; const d = Math.hypot(q.fx - c.x, clamp(c.y, q.bot, q.top) - c.y, q.fz - c.z); f = Math.max(f, Math.pow(clamp(1 - d / reach, 0, 1), 1.7) * clamp(0.3 + q.drop * 0.03 + q.w * 0.03, 0, 1)); } ear.brook = b; ear.fall = f;
}
export function clear() { for (const t of [...up.values()]) lower(t); for (const b of boats) if (b) b.st = null; ear.brook = ear.fall = 0; }
export const stats = () => ({ up: [...up.keys()], ms: +stat.ms.toFixed(3), step: +(stat.step || 0).toFixed(3), build: +stat.build.toFixed(1), tris: [...up.values()].map((t) => t.meshes.map((m) => m.geometry.index.count / 3)), far: farMesh ? farMesh.geometry.index.count / 3 : 0, ear });
/** For the checks: everything here on or off. */
export function show(v) { for (const t of up.values()) for (const m of t.meshes) m.visible = v; for (const m of [farMesh, rings, leaves]) if (m) m.visible = v; }
