/* air.js — what is in the air: pollen, fireflies, petals, leaves, dust, snow, embers, ash, spray, wisps, candle motes,
 * and on better machines the mist itself, standing about in sheets.
 *
 * One layer and one draw, in a box that goes along with you. Every speck has a rank; the mood of the place (mood.js)
 * says how much of each kind there is, the ranks are dealt out in that order, and a speck whose number is not called is
 * folded away. So a wood turns to fen by degrees, and nothing is ever loaded or thrown out. The box and the way it wraps
 * are the rain's (sky.js), upgraded to stand on the real ground, read out of the grass's own texture. */
import * as THREE from "three";
import { scene, Q } from "../gfx.js"; import { U, MIST_GLSL, NOISE_GLSL, airUniforms } from "../paint.js"; import { S, on } from "../state.js"; import { clamp } from "../util.js";
import { TEX } from "./terrain.js";

/* up per second, how much the wind has it, how it wanders, how big | shape (0 speck 1 leaf 2 streak 3 wisp), its own light, box height | colour */
const KINDS = {
  pollen: [[0.05, 0.25, 0.35, 0.018], [0, 0.55, 7], 0xfff0b0], firefly: [[0.03, 0.05, 1.1, 0.034], [0, 1, 3], 0xd8ff70], petal: [[-0.55, 0.9, 0.7, 0.05], [1, 0, 9], 0xffb3cb], leaf: [[-0.8, 1, 0.9, 0.075], [1, 0, 10], 0xc9a24a],
  dust: [[0.02, 2.6, 0.4, 0.03], [2, 0.1, 5], 0xd9bd90], snow: [[-1.1, 2.0, 0.5, 0.026], [0, 0.25, 12], 0xffffff], ember: [[0.7, 0.7, 0.6, 0.02], [0, 1, 9], 0xff8a4a], ash: [[-0.22, 0.45, 0.8, 0.036], [1, 0, 11], 0x9c86ac],
  spray: [[-0.5, 1.6, 0.3, 0.016], [0, 0.3, 4], 0xf2ffff], wisp: [[0.05, 0.1, 1.6, 0.17], [3, 1, 3.2], 0x86ffd8], mote: [[0.13, 0.1, 0.5, 0.026], [0, 1, 8], 0xffc860]
};
const IDS = Object.keys(KINDS), K = IDS.length, MOST = 900, LEAF = { hearth: 0xc99a3c, tide: 0xa9b860, gale: 0xc7c28a, stone: 0x9c6a3c, lumen: 0xffcf4a, dusk: 0x6a6048, scar: 0x57485e }, PETAL = { hearth: 0xffb3cb, tide: 0xffffff, gale: 0xe9dcff, stone: 0xf0d8c0, lumen: 0xfff0b8, dusk: 0xb9a8d0, scar: 0x8f7aa6 };
const cum = new Float32Array(K), n = {}; let specks = null, sheets = null; const drift = new THREE.Vector2(), light = new THREE.Color(), leafC = new THREE.Color(LEAF.hearth), petalC = new THREE.Color(PETAL.hearth), T = new THREE.Color();
const GROUND = `uniform highp sampler2D ground; uniform vec4 clip0; float floorAt(vec2 w, float other) { if (w.x < clip0.x || w.y < clip0.y || w.x > clip0.z || w.y > clip0.w) return other; return texelFetch(ground, ivec2(floor(w * 0.5 + 0.5)) & ${TEX - 1}, 0).r; }`;

export function init() { build(); on("quality", build); }
function build() {
  for (const m of [specks, sheets]) if (m) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); } specks = sheets = null; const num = Math.round(MOST * Q.air); if (!num) return;
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const s = new Float32Array(num * 4); for (let i = 0; i < num * 4; i++) s[i] = i % 4 === 3 ? ((i >> 2) + 0.5) / num : Math.random(); g.setAttribute("s", new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = num;
  const A = [], B = [], C = []; for (const k of IDS) { const [a, b, c] = KINDS[k]; A.push(new THREE.Vector4(...a)); B.push(new THREE.Vector3(...b)); C.push(k === "leaf" ? leafC : k === "petal" ? petalC : new THREE.Color(c)); }
  specks = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { A: { value: A }, B: { value: B }, C: { value: C }, cum: { value: cum }, drift: { value: drift }, light: { value: light }, uTime: U.time, eye: U.eye, pixel: U.pixel, ground: U.ground, clip0: U.clip0, uWind: U.wind },
    vertexShader: `attribute vec4 s; uniform vec4 A[${K}]; uniform vec3 B[${K}], C[${K}], eye, light, uWind; uniform float cum[${K}], uTime, pixel; uniform vec2 drift; varying vec2 vU; varying vec4 vC; varying float vS, vG; ${GROUND}
      void main() { vU = position.xy; int k = -1; for (int i = 0; i < ${K}; i++) if (s.w < cum[i]) { k = i; break; } if (k < 0) { gl_Position = vec4(0.0, 0.0, 9.0, 1.0); return; }
        vec4 a = A[k]; vec3 b = B[k]; float ph = s.x * 40.0 + s.z * 23.0, W = 28.0; vec2 q = s.xz * W + drift * a.y; q = mod(q - eye.xz, W) - W * 0.5 + eye.xz; q += vec2(sin(uTime * 0.7 + ph), cos(uTime * 0.6 + ph * 1.3)) * a.z * 0.6;
        float f = fract(s.y + a.x * uTime / b.z), low = max(floorAt(q, eye.y - 2.0), eye.y - b.z * 0.6); vec3 p = vec3(q.x, low + 0.12 + f * b.z + sin(uTime * 0.9 + ph) * a.z * 0.2, q.y);
        vec4 mv = viewMatrix * vec4(p, 1.0); float d = max(-mv.z, 0.05), size = a.w * (0.65 + 0.7 * fract(ph)), px = d * 1.25 / pixel, al = min(1.0, size / px); size = max(size, px); vec2 o = position.xy * size;
        if (b.x > 0.5 && b.x < 1.5) { float t = uTime * (1.2 + fract(ph)) + ph, c = cos(t), sn = sin(t); o.x *= 0.25 + 0.75 * abs(sin(t * 1.7)); o.y *= 0.62; o = vec2(o.x * c - o.y * sn, o.x * sn + o.y * c); }
        else if (b.x > 1.5 && b.x < 2.5) { vec2 w = (viewMatrix * vec4(uWind.x, 0.0, uWind.y, 0.0)).xy; w = normalize(w + 1e-3); o = w * position.x * size * 7.0 + vec2(-w.y, w.x) * position.y * size * 0.6; al *= 0.3; }
        float r = length(q - eye.xz) / W; al *= (1.0 - smoothstep(0.36, 0.5, r)) * smoothstep(0.5, 1.6, d) * smoothstep(0.0, 0.08, f) * smoothstep(1.0, 0.88, f);
        if (k == 1) al *= pow(max(0.0, sin(uTime * (0.9 + fract(ph)) + ph)), 3.0); if (k == 9) al *= 0.35 + 0.3 * sin(uTime * 0.6 + ph); if (k == 0) al *= 0.75;
        vS = b.x; vG = b.y; vC = vec4(C[k] * mix(light, vec3(1.0), b.y), al); mv.xy += o; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec2 vU; varying vec4 vC; varying float vS, vG; void main() { float r = length(vU), a; if (vS > 2.5) a = pow(max(0.0, 1.0 - r), 2.2) + smoothstep(0.16, 0.05, r) * 0.8; else if (vS > 0.5 && vS < 1.5) a = smoothstep(1.0, 0.86, abs(vU.x) + vU.y * vU.y * 0.9 + 0.12 * vU.x); else a = pow(max(0.0, 1.0 - r), 1.0 + vG * 0.6); a *= vC.a; if (a < 0.01) discard; vec3 c = vC.rgb * (1.0 + vG * 1.3 * step(0.9, vG)); gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - vG * 0.75)); }` }));
  specks.frustumCulled = false; specks.renderOrder = 9; scene.add(specks);
  // sheets of mist: only where there is a picture to blend them into and room for the overdraw
  if (!Q.post) return; const h = new THREE.InstancedBufferGeometry(), N = Q.post > 1 ? 18 : 10; h.setAttribute("position", g.attributes.position.clone()); h.setIndex([0, 1, 2, 0, 2, 3]); const e = new Float32Array(N * 3); for (let i = 0; i < N * 3; i++) e[i] = Math.random(); h.setAttribute("s", new THREE.InstancedBufferAttribute(e, 3)); h.instanceCount = N;
  sheets = new THREE.Mesh(h, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: Object.assign(airUniforms(), { eye: U.eye, ground: U.ground, clip0: U.clip0, drift: { value: drift }, amt: { value: 0 } }),
    vertexShader: `attribute vec3 s; uniform vec3 eye; uniform vec2 drift; varying vec2 vU; varying vec3 vR; varying float vA; varying float vI; ${GROUND} void main() { vU = position.xy; vI = s.y * 60.0; float W = 96.0; vec2 q = mod(s.xz * W + drift * 0.35 - eye.xz, W) - W * 0.5 + eye.xz; vec2 to = normalize(q - eye.xz + 1e-3), side = vec2(-to.y, to.x); float y = floorAt(q, -900.0), d = length(q - eye.xz);
      vA = smoothstep(7.0, 18.0, d) * (1.0 - smoothstep(36.0, 48.0, d)) * step(-90.0, y); vec3 p = vec3(q.x, max(y, 0.0) + 1.1, q.y) + vec3(side.x, 0.0, side.y) * position.x * (11.0 + 7.0 * s.y) + vec3(0.0, position.y * (2.2 + 1.8 * s.x), 0.0); vR = p - cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `varying vec2 vU; varying vec3 vR; varying float vA, vI; uniform float amt, uTime; uniform vec3 sunDir, glowCol; ${MIST_GLSL} ${NOISE_GLSL} void main() { float n = vn(vU * vec2(3.0, 1.6) + vI + uTime * 0.05) * 0.65 + vn(vU * vec2(8.0, 4.0) - vI + uTime * 0.08) * 0.35; float a = smoothstep(0.25, 0.8, n) * (1.0 - vU.x * vU.x) * (1.0 - vU.y * vU.y) * vA * amt; if (a < 0.004) discard; float s = max(dot(normalize(vR), sunDir), 0.0); gl_FragColor = vec4(mix(uMistCol, glowCol * 1.15, 0.7 * s * s * s), a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }));
  sheets.frustumCulled = false; sheets.renderOrder = 8; scene.add(sheets);
}
export function update(dt) {
  if (!specks) return; const m = S.mood, w = S.weather, day = 1 - m.night, dry = 1 - clamp(w.rain * 2.5, 0, 1), g = w.gust * (1 + (w.blow || 0)), open = 1 - m.under * 0.8, wild = 1 - m.town * 0.7, is = (r) => (m.realm === r ? 1 : 0), living = 1 - m.scar;
  drift.x += w.wind[0] * g * 1.7 * dt; drift.y += w.wind[1] * g * 1.7 * dt; if (Math.abs(drift.x) + Math.abs(drift.y) > 2.8e4) drift.set(0, 0);
  const gusty = clamp(g - 0.8, 0, 1.5), meadow = clamp(1 - m.wood - m.water - m.high, 0, 1) * living * wild;
  n.pollen = (0.16 * m.wood + 0.12 * meadow) * day * dry * living * (1 - m.snow) * (1 + m.wonder); n.firefly = (0.2 * m.wood + 0.12 * meadow + 0.2 * m.water) * Math.max(m.night, m.dusk * 0.6) * dry * living * (1 - m.high); n.petal = (0.05 * meadow + 0.05 * m.holy + 0.03 * m.town) * (0.4 + gusty) * dry * open * living * (is("dusk") ? 0.3 : 1) + 0.12 * m.wonder * living * open;
  n.leaf = 0.09 * m.wood * (0.35 + gusty * 1.3) * open * living; n.dust = (0.3 * is("stone") * (1 - m.wood) + 0.1 * m.road + 0.12 * m.ruin) * (0.15 + gusty) * dry * (1 - m.snow) * living + 0.5 * (w.blow || 0) * is("stone") * (1 - m.snow); n.snow = Math.max(m.snow * (0.18 + 0.5 * clamp(g - 0.7, 0, 1) + w.rain * 0.4), (w.snow || 0) * 0.6) * open;
  n.ember = 0.1 * m.scar + 0.1 * m.boss * (m.el === "f" ? 1 : 0); n.ash = 0.42 * m.scar; n.spray = m.water * is("tide") * 0.12 * (0.4 + gusty) + m.water * w.rain * 0.12; n.wisp = 0.035 * is("dusk") * wild * Math.max(m.night, 0.25) + 0.04 * m.holy * m.night + 0.07 * (w.glim || 0) * open; n.mote = is("lumen") * (0.07 + 0.12 * m.town + 0.08 * m.night) + 0.1 * m.holy * (1 - 0.5 * m.night) + (0.16 * (w.glim || 0) + 0.05 * (w.haze || 0)) * open;
  let sum = 0; for (const k of IDS) sum += n[k]; const s = sum > 1 ? 1 / sum : 1; let c = 0; IDS.forEach((k, i) => { c += n[k] * s; cum[i] = c; }); specks.visible = c > 0.005 && !(m.under > 0.95 && m.zone === "cave");
  light.copy(U.sunCol.value).multiplyScalar(0.5).add(T.copy(U.shadeCol.value).multiplyScalar(0.45)); leafC.lerp(T.set(LEAF[m.realm]), Math.min(1, dt)); petalC.lerp(T.set(PETAL[m.realm]), Math.min(1, dt));
  if (sheets) { const a = clamp(U.mist.value.z * 26, 0, 0.42) * (1 - m.town * 0.75) * (1 - m.under); sheets.material.uniforms.amt.value = a; sheets.visible = a > 0.015; }
}
