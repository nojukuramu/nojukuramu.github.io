/* post.js — the high tier's air: light shafts, mist, haze round the sun,
 * bloom, and the dark where things touch.
 *
 * The world is drawn into a picture with its depth kept, and then, at half
 * size, every pixel's line of sight is walked through the sun's own shadow
 * maps (light.js). Where the air it crosses is lit it glows and where it is in
 * shade it does not, which is what a shaft of light is; the mist is the same
 * walk through drifting noise, thick at the floor and thicker over water. The
 * same pass looks at the depth round each pixel for corners. Both are blurred
 * without crossing an edge, and laid over the full-size picture.
 *
 * The gun is not in any of it: render.js draws it afterwards, straight to the
 * screen, sharp and unfogged and through the same film curve (light.js).
 *
 * Needs WebGL2 and pictures brighter than white. Without them make() says no
 * and the high tier draws straight to the screen, as the others always do. */

import * as THREE from "three";
import { SUN_DIR, AIR_GLSL } from "./light.js";
import { noise, texture } from "./ground.js";
import { mulberry32 } from "./util.js";

const tri = new THREE.BufferGeometry();
tri.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const quad = new THREE.Mesh(tri); quad.frustumCulled = false;
const stage = new THREE.Scene(); stage.add(quad);
const VERT = "varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }";
const pass = (uniforms, frag, extra) => new THREE.ShaderMaterial(Object.assign({ uniforms, vertexShader: VERT, fragmentShader: "varying vec2 vUv;\n" + frag, depthTest: false, depthWrite: false, toneMapped: false }, extra));
const val = (value) => ({ value });

const AIR = `
#include <packing>
uniform sampler2D tDepth, near0, far0, drift, wetMap; uniform mat4 projInv, camWorld, nearM, farM; uniform vec3 eye; uniform vec2 px; uniform float time, hasWet;
const vec3 SUN = vec3(${SUN_DIR.toArray().map((x) => x.toFixed(5)).join(", ")});
vec3 viewAt(vec2 uv, float d) { vec4 p = projInv * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
float lit(vec3 p) {
  vec3 c = (nearM * vec4(p, 1.0)).xyz;
  if (all(lessThan(abs(c.xy - 0.5), vec2(0.48)))) return step(c.z - 0.0006, unpackRGBAToDepth(texture2D(near0, c.xy)));
  c = (farM * vec4(p, 1.0)).xyz;
  if (any(greaterThan(abs(c.xy - 0.5), vec2(0.5)))) return 1.0;
  return step(c.z - 0.0006, unpackRGBAToDepth(texture2D(far0, c.xy)));
}
/* The roof's ribs cut the sun into shafts (they are in the shadow maps); what is left of its dirty panes, and the
   cloud, vary them: a slow pattern square to the light. */
float gaps(vec3 p) {
  vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), SUN)), u = cross(SUN, r); vec2 q = vec2(dot(p, r), dot(p, u));
  float n = texture2D(drift, q * 0.0125 + time * 0.0011).r * 0.6 + texture2D(drift, q * 0.041 - time * 0.0016).r * 0.4;
  return 0.3 + 0.85 * smoothstep(0.42, 0.62, n);
}
float mistAt(vec3 p) {
  if (p.y > 9.0) return 0.0;
  float n = texture2D(drift, p.xz * 0.021 + vec2(time * 0.0042, time * 0.0026) + p.y * 0.013).r * 0.65 + texture2D(drift, p.zx * 0.057 - vec2(time * 0.0068, -time * 0.0037) - p.y * 0.03).r * 0.35;
  float wet = hasWet > 0.5 ? smoothstep(0.3, 0.75, texture2D(wetMap, p.xz / 128.0 + 0.5).r) : 0.0;
  return smoothstep(0.36, 0.74, n) * exp(-max(p.y, 0.0) * mix(0.55, 0.95, wet)) * (1.0 + 2.2 * wet);
}
void main() {
  float d = texture2D(tDepth, vUv).r;
  vec3 v = viewAt(vUv, d); float dist = length(v); vec3 dir = mat3(camWorld) * (v / dist);
  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  // corners: how much nearer than this surface's own plane its neighbours stand
  float ao = 0.0;
  if (d < 1.0 && dist < 60.0) {
    vec3 a1 = viewAt(vUv + vec2(px.x, 0.0), texture2D(tDepth, vUv + vec2(px.x, 0.0)).r) - v, a2 = v - viewAt(vUv - vec2(px.x, 0.0), texture2D(tDepth, vUv - vec2(px.x, 0.0)).r);
    vec3 b1 = viewAt(vUv + vec2(0.0, px.y), texture2D(tDepth, vUv + vec2(0.0, px.y)).r) - v, b2 = v - viewAt(vUv - vec2(0.0, px.y), texture2D(tDepth, vUv - vec2(0.0, px.y)).r);
    vec3 n = normalize(cross(abs(a1.z) < abs(a2.z) ? a1 : a2, abs(b1.z) < abs(b2.z) ? b1 : b2));
    float R = 0.7, sc = min(R / -v.z / projInv[1][1] * 0.5, 0.18);
    for (int i = 0; i < 10; i++) {
      float f = (float(i) + jit) / 10.0, a = float(i) * 2.39996 + jit * 6.2832; vec2 o = vec2(cos(a) * px.x / px.y, sin(a)) * sc * sqrt(f);
      vec3 s = viewAt(vUv + o, texture2D(tDepth, vUv + o).r) - v; float l = length(s);
      ao += max(0.0, dot(s / (l + 1e-4), n) - 0.09) * smoothstep(R * 1.6, R * 0.5, l);
    }
    ao = min(1.0, ao * 0.2) * smoothstep(60.0, 35.0, dist);
  }
  // the walk. Steps lengthen with distance, since what is near is what is seen in detail
  float end = min(dist, 95.0), shaft = 0.0, fog = 0.0, glow = 0.0, t0 = 0.0;
  for (int i = 0; i < 16; i++) {
    float k = (float(i) + jit) / 16.0, t1 = end * (float(i + 1) / 16.0) * (float(i + 1) / 16.0), t = end * k * k, dt = t1 - t0; t0 = t1;
    vec3 p = eye + dir * t; float L = lit(p) * gaps(p), m = mistAt(p);
    // dust everywhere, thinner with height: this is what a shaft shows up in
    shaft += L * dt * (0.35 + 0.65 * exp(-max(p.y, 0.0) * 0.09));
    fog += m * dt; glow += m * dt * L;
  }
  gl_FragColor = vec4(ao, shaft * 0.01, 1.0 - exp(-fog * 0.021), fog > 0.0 ? glow / fog : 0.0);
}`;
const BLUR = `
uniform sampler2D t, tDepth; uniform vec2 step1; uniform vec2 nf;
float z(vec2 u) { float d = texture2D(tDepth, u).r; return nf.x * nf.y / (nf.y - d * (nf.y - nf.x)); }
void main() {
  float z0 = z(vUv), sum = 1.0; vec4 c = texture2D(t, vUv);
  for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec2 u = vUv + step1 * float(i); float w = exp(-float(i * i) * 0.12) * max(0.0, 1.0 - abs(z(u) - z0) / (0.04 * z0 + 0.05)); c += texture2D(t, u) * w; sum += w; }
  gl_FragColor = c / sum;
}`;
const BRIGHT = `
uniform sampler2D t; uniform vec2 px;
vec3 b(vec2 o) { vec3 c = min(texture2D(t, vUv + o * px).rgb, vec3(12.0)); float l = max(c.r, max(c.g, c.b)); return c * smoothstep(1.0, 2.2, l) / (1.0 + l * 0.25); }
void main() { gl_FragColor = vec4((b(vec2(-1.0, -1.0)) + b(vec2(1.0, -1.0)) + b(vec2(-1.0, 1.0)) + b(vec2(1.0, 1.0))) * 0.25, 1.0); }`;
const SOFT = `
uniform sampler2D t; uniform vec2 step1;
void main() { vec3 c = texture2D(t, vUv).rgb * 0.227; 
  c += (texture2D(t, vUv + step1 * 1.385).rgb + texture2D(t, vUv - step1 * 1.385).rgb) * 0.316; c += (texture2D(t, vUv + step1 * 3.231).rgb + texture2D(t, vUv - step1 * 3.231).rgb) * 0.0703; gl_FragColor = vec4(c, 1.0); }`;
/* Rays across the lens: the bright sky near the sun, dragged outwards from it. Whatever stands in front cuts them. */
const RAYS = `
uniform sampler2D t, tDepth; uniform vec2 sunAt; uniform float aspect;
void main() {
  vec2 go = (sunAt - vUv) / 20.0; float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), w = 1.0; vec3 c = vec3(0.0); vec2 u = vUv + go * jit;
  for (int i = 0; i < 20; i++) {
    vec2 o = (u - sunAt) * vec2(aspect, 1.0);
    if (u.x > 0.0 && u.x < 1.0 && u.y > 0.0 && u.y < 1.0) c += step(0.99999, texture2D(tDepth, u).r) * min(texture2D(t, u).rgb, vec3(3.0)) * exp(-dot(o, o) * 5.0) * w;
    w *= 0.95; u += go;
  }
  gl_FragColor = vec4(c / 20.0, 1.0);
}`;
const FINAL = `
uniform sampler2D t, tDepth, tAir, bloom0, bloom1, rays; uniform mat4 projInv, camWorld; uniform vec2 half1, nf; uniform float rayK, eyeY, warp;
${AIR_GLSL}
float z(float d) { return nf.x * nf.y / (nf.y - d * (nf.y - nf.x)); }
void main() {
  vec3 c = texture2D(t, vUv).rgb; float d = texture2D(tDepth, vUv).r, z0 = z(d);
  // a blow tears the lens: red and blue part, more towards the edges (camfx.js says when)
  if (warp > 0.001) { vec2 e = vUv - 0.5, o = e * dot(e, e) * warp * 0.16; c.r = texture2D(t, vUv - o).r; c.b = texture2D(t, vUv + o).b; }
  // the four half-size pixels round this one, the ones on another surface left out
  vec4 air = vec4(0.0); float sum = 1e-4; vec2 g = vUv / half1 - 0.5, f = fract(g), b = (floor(g) + 0.5) * half1;
  for (int i = 0; i < 4; i++) { vec2 o = vec2(mod(float(i), 2.0), floor(float(i) * 0.5)), u = b + o * half1;
    float w = mix(1.0 - f.x, f.x, o.x) * mix(1.0 - f.y, f.y, o.y) * exp(-abs(z(texture2D(tDepth, u).r) - z0) / (0.05 * z0 + 0.05) * 4.0) + 1e-4; air += texture2D(tAir, u) * w; sum += w; }
  air /= sum;
  vec4 p = projInv * vec4(vec3(vUv, d) * 2.0 - 1.0, 1.0); vec3 dir = mat3(camWorld) * normalize(p.xyz);
  float s = max(dot(dir, vec3(${SUN_DIR.toArray().map((x) => x.toFixed(5)).join(", ")})), 0.0);
  c *= mix(vec3(1.0), vec3(0.30, 0.33, 0.40), air.r);
  // mist: grey where it lies in shade, gold where the sun is in it. Never so thick it hides anybody
  c = mix(c, mix(vec3(0.26, 0.31, 0.37), vec3(0.98, 0.78, 0.58) * (0.75 + 0.7 * s * s), air.a), min(air.b, 0.18));
  // the lit air itself, far brighter looking towards the sun than away from it
  c += vec3(1.0, 0.66, 0.36) * air.g * (0.07 + 0.6 * s * s + 0.6 * pow(s, 8.0));
  c += texture2D(bloom0, vUv).rgb * 0.16 + texture2D(bloom1, vUv).rgb * 0.22 + texture2D(rays, vUv).rgb * vec3(1.0, 0.82, 0.6) * rayK;
  vec2 q = vUv - 0.5; c *= 1.0 - dot(q, q) * 0.38;
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
}`;

/* Dust: a box of motes that goes with you and wraps, so they are always where they were in the room. Each looks
   itself up in the sun's shadow map and only shows when it is standing in a shaft. */
const MOTES = 700, BOX = 22;
function motes() {
  const rnd = mulberry32(5), p = new Float32Array(MOTES * 3), k = new Float32Array(MOTES);
  for (let i = 0; i < MOTES * 3; i++) p[i] = rnd() * BOX;
  for (let i = 0; i < MOTES; i++) k[i] = rnd();
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("k", new THREE.BufferAttribute(k, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { near0: val(null), nearM: val(new THREE.Matrix4()), eye: val(new THREE.Vector3()), time: val(0), tall: val(1) },
    vertexShader: `#include <packing>
      attribute float k; uniform sampler2D near0; uniform mat4 nearM; uniform vec3 eye; uniform float time, tall; varying float vA;
      void main() {
        vec3 d = vec3(sin(time * 0.13 + k * 40.0), sin(time * 0.17 + k * 71.0) * 0.6 - time * 0.03, cos(time * 0.11 + k * 23.0)) * 0.7;
        vec3 p = eye + mod(position + d - eye, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)};
        vec3 c = (nearM * vec4(p, 1.0)).xyz; float lit = step(c.z - 0.0008, unpackRGBAToDepth(texture2D(near0, c.xy)));
        vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; float z = -mv.z;
        float s = (0.005 + 0.007 * k) * projectionMatrix[1][1] * tall * 0.5 / max(z, 0.4);
        gl_PointSize = clamp(s, 1.0, 5.0);
        vA = lit * smoothstep(0.5, 1.6, z) * smoothstep(${(BOX / 2).toFixed(1)}, 4.0, length(p - eye)) * min(1.0, s) * (0.55 + 0.45 * sin(time * (0.7 + k) + k * 90.0));
      }`,
    fragmentShader: "varying float vA; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float a = vA * (1.0 - smoothstep(0.2, 1.0, dot(q, q))); if (a < 0.01) discard; gl_FragColor = vec4(vec3(1.0, 0.80, 0.56) * 1.5 * a, 1.0); }" });
  const o = new THREE.Points(g, m); o.frustumCulled = false;
  const sc = new THREE.Scene(); sc.add(o);
  return { scene: sc, u: m.uniforms, dispose() { g.dispose(); m.dispose(); } };
}

let driftTex = null;
function drift() {
  if (driftTex) return driftTex;
  const N = 128, rnd = mulberry32(77), f = noise(noise(noise(new Float32Array(N * N), N, 4, 4, 0.5, rnd), N, 9, 9, 0.3, rnd), N, 23, 23, 0.2, rnd), d = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) { d[i * 4] = Math.max(0, Math.min(255, 127.5 + f[i] * 230)); d[i * 4 + 3] = 255; }
  return (driftTex = texture(d, N, false, 1));
}

/** Can this device do it at all? */
export const canPost = (renderer) => renderer.capabilities.isWebGL2 && renderer.extensions.has("EXT_color_buffer_float");

/** Build the pipeline: { render(scene, camera, lamps, time, warp), setSize(w, h), dispose() }. Sizes are real pixels. */
export function makePost(renderer) {
  const target = (o) => { const r = new THREE.WebGLRenderTarget(4, 4, Object.assign({ type: THREE.HalfFloatType, depthBuffer: false }, o)); r.texture.generateMipmaps = false; return r; };
  const main = target({ depthBuffer: true, samples: 4 });
  main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  const airA = target(), airB = target(), b0 = target(), b1 = target(), c0 = target(), c1 = target(), ray = target();
  const all = [main, airA, airB, b0, b1, c0, c1, ray];
  const depth = val(main.depthTexture), pi = val(new THREE.Matrix4()), cw = val(new THREE.Matrix4()), nf = val(new THREE.Vector2(0.05, 600)), half = val(new THREE.Vector2());
  const step1 = val(new THREE.Vector2()), src = val(null);
  const mAir = pass({ tDepth: depth, near0: val(null), far0: val(null), drift: val(drift()), wetMap: val(null), hasWet: val(0), projInv: pi, camWorld: cw, nearM: val(null), farM: val(null), eye: val(new THREE.Vector3()), px: half, time: val(0) }, AIR);
  const mBlur = pass({ t: src, tDepth: depth, step1, nf }, BLUR), mBright = pass({ t: val(main.texture), px: half }, BRIGHT), mSoft = pass({ t: src, step1 }, SOFT);
  const mRays = pass({ t: val(main.texture), tDepth: depth, sunAt: val(new THREE.Vector2()), aspect: val(1) }, RAYS);
  const mFinal = pass({ t: val(main.texture), tDepth: depth, tAir: val(airA.texture), bloom0: val(b0.texture), bloom1: val(c0.texture), rays: val(ray.texture), projInv: pi, camWorld: cw, half1: half, nf, rayK: val(0), eyeY: val(0), warp: val(0) }, FINAL, { toneMapped: true });
  const mats = [mAir, mBlur, mBright, mSoft, mRays, mFinal];
  const draw = (m, to) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(stage, flat); };
  const soften = (a, b) => {
    src.value = a.texture; step1.value.set(1 / a.width, 0); draw(mSoft, b);
    src.value = b.texture; step1.value.set(0, 1 / a.height); draw(mSoft, a);
  };
  const dust = motes();
  const s4 = new THREE.Vector4();
  let looked = false;
  return {
    setSize(w, h) {
      const at = (r, k) => r.setSize(Math.max(2, Math.ceil(w / k)), Math.max(2, Math.ceil(h / k)));
      dust.u.tall.value = h; at(main, 1); at(airA, 2); at(airB, 2); at(b0, 4); at(b1, 4); at(ray, 4); at(c0, 12); at(c1, 12);
      half.value.set(1 / airA.width, 1 / airA.height); mRays.uniforms.aspect.value = w / h;
    },
    render(scene, camera, lamps, time, warp) {
      mFinal.uniforms.warp.value = warp || 0;
      // the water knows where it is wet (water.js); its picture of that is borrowed the first time round
      if (!looked) { looked = true; scene.traverse((o) => { const u = o.material && o.material.uniforms; if (u && u.wetMap) { mAir.uniforms.wetMap.value = u.wetMap.value; mAir.uniforms.hasWet.value = 1; } }); }
      renderer.setRenderTarget(main); renderer.clear(); renderer.render(scene, camera);
      if (lamps.sun.shadow.map) {
        dust.u.near0.value = lamps.sun.shadow.map.texture; dust.u.nearM.value.copy(lamps.sun.shadow.matrix); dust.u.eye.value.copy(camera.position); dust.u.time.value = time;
        renderer.render(dust.scene, camera);
      }
      const U = mAir.uniforms, near = lamps.sun.shadow, far = lamps.far.shadow;
      pi.value.copy(camera.projectionMatrixInverse); cw.value.copy(camera.matrixWorld); nf.value.set(camera.near, camera.far);
      U.eye.value.copy(camera.position); U.time.value = time;
      const shadowed = near.map && far.map;
      if (shadowed) {
        U.near0.value = near.map.texture; U.far0.value = far.map.texture; U.nearM.value = near.matrix; U.farM.value = far.matrix;
        draw(mAir, airA);
        src.value = airA.texture; step1.value.set(half.value.x, 0); draw(mBlur, airB);
        src.value = airB.texture; step1.value.set(0, half.value.y); draw(mBlur, airA);
      }
      draw(mBright, b0); soften(b0, b1);
      src.value = b0.texture; step1.value.set(0.5 / b0.width, 0); draw(mSoft, c0); soften(c0, c1);
      s4.set(SUN_DIR.x, SUN_DIR.y, SUN_DIR.z, 0).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
      const x = s4.x / s4.w * 0.5 + 0.5, y = s4.y / s4.w * 0.5 + 0.5, away = Math.max(Math.abs(x - 0.5), Math.abs(y - 0.5)) - 0.5;
      const k = s4.w > 0 ? Math.max(0, 1 - Math.max(0, away) / 0.45) : 0;
      mFinal.uniforms.rayK.value = k * 0.7;
      if (k > 0) { mRays.uniforms.sunAt.value.set(x, y); draw(mRays, ray); soften(ray, b1); }
      renderer.setRenderTarget(null); renderer.clear();
      draw(mFinal, null);
    },
    dispose() { dust.dispose(); main.depthTexture.dispose(); for (const r of all) r.dispose(); for (const m of mats) m.dispose(); }
  };
}
