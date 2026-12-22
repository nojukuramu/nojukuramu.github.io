/* torrent.js — where the arena's stream comes from, and where it goes.
 *
 * A storm main runs along one corner's wall and has burst: it pours onto the
 * perch, fills a basin there, runs down the ramp as a chute and lands where
 * map.js's STREAM begins; across the arena a culvert swallows it. Every place
 * is map.js's (TORRENT, perchWet), so the picture and the splashes agree. None
 * of it is solid: the pipes hang above where anybody walks, and the rest is
 * water.
 *
 * Nothing here costs a frame any work on the CPU. The fall's pattern is laid
 * out by how long the water has been falling, not how far, so it stretches as
 * it speeds up without being told to; and every drop, wisp of mist and drip is
 * a point whose whole flight the vertex shader works out from the clock water.js
 * keeps. Five draws in all. */

import * as THREE from "three";
import { mergeGeometries } from "../vendor/jsm/utils/BufferGeometryUtils.js";
import { TORRENT, STREAM, perchWet } from "./map.js";
import { mulberry32 } from "./util.js";
import { waterTime } from "./water.js";

const G = 9.8;
const [MX, MY, MZ] = TORRENT.mouth, [FX, FY, FZ] = TORRENT.fall, P = TORRENT.perch, C = TORRENT.chute, [DX, DZ] = TORRENT.drain;
const FALL_T = Math.sqrt(2 * (MY - FY) / G);           // seconds from the pipe to the perch
const WALL = 62;                                       // the outer walls' inner face
const PIPE = 0.5, PIPE_Y = 13.4;
let iron = null, points = null, low = false, shadows = true, mats = null;

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);

/* ---------------------------------------------------------------
   Ironwork: the main, its fittings, the burst, the grate, the culvert
   --------------------------------------------------------------- */
const PAINT = 0x5c6a62, STEEL = 0x4a4d50, VALVE = 0x8c2f22, STONE = 0x6a6d70, HOLE = 0x050607, TORN = 0x7a4a2c;
function ironwork(rnd) {
  const parts = [], q = new THREE.Quaternion(), UP = V3(0, 1, 0), m = new THREE.Matrix4(), one = V3(1, 1, 1);
  const add = (geo, color) => {
    const c = new THREE.Color(color), n = geo.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    geo.setAttribute("color", new THREE.BufferAttribute(a, 3));
    geo.deleteAttribute("uv");
    parts.push(geo);
  };
  const rod = (a, b, r, color, seg) => {
    const d = b.clone().sub(a), l = d.length(), g = new THREE.CylinderGeometry(r, r, l, seg || 14);
    g.applyMatrix4(m.compose(a.clone().add(b).multiplyScalar(0.5), q.setFromUnitVectors(UP, d.normalize()), one));
    add(g, color);
  };
  const box = (sx, sy, sz, x, y, z, color, ry) => { const g = new THREE.BoxGeometry(sx, sy, sz); if (ry) g.rotateY(ry); g.translate(x, y, z); add(g, color); };
  // a joint: two plates and a ring of bolts through them
  const flange = (at, dir, r) => {
    const d = dir.clone().normalize(), R = r + 0.13;
    for (const s of [-0.055, 0.055]) rod(at.clone().addScaledVector(d, s - 0.045), at.clone().addScaledVector(d, s + 0.045), R, PAINT, 18);
    const u = Math.abs(d.y) > 0.9 ? V3(1, 0, 0) : V3(0, 1, 0), w = d.clone().cross(u).normalize(), v = w.clone().cross(d);
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2, c = at.clone().addScaledVector(w, Math.cos(a) * (R - 0.055)).addScaledVector(v, Math.sin(a) * (R - 0.055));
      rod(c.clone().addScaledVector(d, -0.15), c.clone().addScaledVector(d, 0.15), 0.028, STEEL, 6);
    }
  };

  // the main: out of the long wall, along it, round the corner post and back into the other wall past the burst
  const z = WALL - PIPE - 0.16, x = WALL - PIPE - 0.12;
  const line = new THREE.CatmullRomCurve3([
    V3(9, PIPE_Y, WALL + 0.6), V3(9.15, PIPE_Y, z + 0.35), V3(10, PIPE_Y, z), V3(16, PIPE_Y, z), V3(34, PIPE_Y, z), V3(50, PIPE_Y, z), V3(57.6, PIPE_Y, z),
    V3(59.2, PIPE_Y - 0.05, z - 0.5), V3(60.5, MY + 0.3, 59.7), V3(x, MY + 0.02, 58.4), V3(x, MY, MZ), V3(x, MY, 52), V3(x, MY, 49.6), V3(x + 0.3, MY, 48.8), V3(WALL + 0.6, MY, 48.6)
  ], false, "centripetal");
  add(new THREE.TubeGeometry(line, 110, PIPE, 14, false), PAINT);
  for (const X of [13, 21, 29, 37, 45, 53]) flange(V3(X, PIPE_Y, z), V3(1, 0, 0), PIPE);
  flange(V3(x, MY, 54.4), V3(0, 0, 1), PIPE); flange(V3(x, MY, 51), V3(0, 0, 1), PIPE);
  // hung from the wall: a strap round the pipe, a plate, and the arm between them
  const strap = (at, along) => {
    const g = new THREE.TorusGeometry(PIPE + 0.03, 0.035, 5, 20); if (along) g.rotateY(Math.PI / 2); g.translate(at.x, at.y, at.z); add(g, STEEL);
    const o = along ? V3(0, 0, 1) : V3(1, 0, 0), w = along ? V3(at.x, at.y, WALL) : V3(WALL, at.y, at.z);
    box(along ? 0.34 : 0.07, 1.5, along ? 0.07 : 0.34, w.x - o.x * 0.035, w.y - 0.2, w.z - o.z * 0.035, STEEL);
    rod(w.clone().add(V3(0, -0.85, 0)), at.clone().addScaledVector(o, -0.1).add(V3(0, -PIPE, 0)), 0.045, STEEL, 6);
    rod(w.clone().add(V3(0, -PIPE - 0.02, 0)), at.clone().addScaledVector(o, -0.15).add(V3(0, -PIPE - 0.02, 0)), 0.045, STEEL, 6);
  };
  for (const X of [17, 25, 33, 41, 49, 56]) strap(V3(X, PIPE_Y, z), true);
  strap(V3(x, MY, 52.6), false);
  // the valve somebody should have shut
  const vz = 53.5 - 0.0, wheel = new THREE.TorusGeometry(0.34, 0.035, 6, 22); wheel.rotateY(Math.PI / 2); wheel.translate(x - 1.02, MY, vz); add(wheel, VALVE);
  rod(V3(x - 0.3, MY, vz), V3(x - 0.78, MY, vz), 0.2, PAINT, 12); rod(V3(x - 0.7, MY, vz), V3(x - 1.08, MY, vz), 0.05, STEEL, 8);
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI, y = Math.sin(a) * 0.33, w = Math.cos(a) * 0.33; rod(V3(x - 1.02, MY + y, vz + w), V3(x - 1.02, MY - y, vz - w), 0.022, VALVE, 6); }

  // the burst: the pipe's side peeled open into ragged petals, bent out by what came through
  {
    const N = 40, K = 5, pos = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const a = i / N * Math.PI * 2, petal = Math.abs(((i / N * 7) % 1) - 0.5) * 2;           // 0 at a petal's tip, 1 in the tear beside it
      const jag = 0.42 + (1 - petal) * 0.55 + (i % N ? Math.sin(i * 12.9) * 0.09 : 0);
      for (let k = 0; k <= K; k++) {
        const t = k / K * jag, r = 0.4 + 0.12 * t + 0.42 * t * t * (0.55 + 0.45 * (1 - petal));
        pos.push(x - 0.36 - t * 0.62, MY + Math.sin(a) * r - 0.1 * t, MZ + Math.cos(a) * r * 1.12);
      }
    }
    for (let i = 0; i < N; i++) for (let k = 0; k < K; k++) { const o = i * (K + 1) + k, p = o + K + 1; idx.push(o, p, o + 1, p, p + 1, o + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    add(g, TORN);
    // and the dark inside of it, behind the water
    const d = new THREE.CircleGeometry(0.47, 20); d.rotateY(-Math.PI / 2); d.translate(x - PIPE - 0.02, MY, MZ); add(d, HOLE);
  }

  // the drain: bars over a sump, and the culvert's arch in the wall behind it
  {
    const s = DZ < 0 ? -1 : 1, wz = s * WALL, W = 1.25, H = 0.95;
    box(W * 2 + 0.24, 0.07, 0.12, DX, 0.055, wz - s * 1.72, STEEL); for (const e of [-1, 1]) box(0.12, 0.07, 1.7, DX + e * (W + 0.06), 0.055, wz - s * 0.86, STEEL);
    for (let i = 0; i < 13; i++) box(0.055, 0.06, 1.66, DX - W + 0.1 + i * (W * 2 - 0.2) / 12, 0.075, wz - s * 0.86, STEEL);
    box(W * 2, 0.05, 0.06, DX, 0.07, wz - s * 0.86, STEEL);
    const hole = new THREE.Shape(); hole.moveTo(-W, 0); hole.lineTo(-W, H); hole.absarc(0, H, W, Math.PI, 0, true); hole.lineTo(W, 0); hole.closePath();
    const hg = new THREE.ShapeGeometry(hole, 14); if (s > 0) hg.rotateY(Math.PI); hg.translate(DX, 0, wz - s * 0.03); add(hg, HOLE);
    const stone = (cx, cy, w, h, rot) => { const g = new THREE.BoxGeometry(w, h, 0.3 + rnd() * 0.06); g.rotateZ(rot); g.translate(DX + cx, cy, wz - s * 0.12); add(g, new THREE.Color(STONE).multiplyScalar(0.8 + rnd() * 0.35)); };
    for (const e of [-1, 1]) for (let i = 0; i < 3; i++) stone(e * (W + 0.17), 0.16 + i * 0.32, 0.34, 0.3, 0);
    for (let i = 0; i < 11; i++) { const a = (i + 0.5) / 11 * Math.PI; stone(Math.cos(a) * (W + 0.17), H + Math.sin(a) * (W + 0.17), 0.34, 0.385, a); }
    for (let i = -3; i <= 3; i++) { const X = i * 0.34, h = H + Math.sqrt(W * W - X * X); rod(V3(DX + X, 0, wz - s * 0.1), V3(DX + X, h, wz - s * 0.1), 0.032, STEEL, 6); }
    rod(V3(DX - W, H, wz - s * 0.1), V3(DX + W, H, wz - s * 0.1), 0.032, STEEL, 6);
  }
  const geo = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  return geo;
}
/* Rust, worked out where it sits: scabs through the paint, runs down the sides, and everything near the burst and
   everything underneath wet and dark. One noise texture, no maps of its own. */
function rusted(mat, waves) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.waves = { value: waves };
    sh.vertexShader = "varying vec3 vAt; varying vec3 vN;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vAt = position; vN = normal;");
    sh.fragmentShader = "uniform sampler2D waves; varying vec3 vAt; varying vec3 vN;\n" + sh.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
      vec2 tp = vec2(vAt.x + vAt.z, vAt.y);
      float big = texture2D(waves, tp * 0.13).r, mid = texture2D(waves, tp * 0.47 + 0.3).r, run = texture2D(waves, vec2(tp.x * 0.9, tp.y * 0.09)).r, fine = texture2D(waves, tp * 2.3).r;
      float isPaint = smoothstep(0.02, 0.06, diffuseColor.r);
      float scab = smoothstep(0.47, 0.57, big * 0.45 + mid * 0.3 + run * 0.25 + (fine - 0.5) * 0.2) * isPaint;
      vec3 rust = mix(vec3(0.115, 0.042, 0.016), vec3(0.24, 0.094, 0.03), smoothstep(0.35, 0.7, fine));
      diffuseColor.rgb = mix(diffuseColor.rgb * (0.7 + 0.6 * mid), rust, scab * 0.9);
      float wetK = max(smoothstep(0.1, -0.8, vN.y) * 0.8, 1.0 - smoothstep(0.8, 2.6, distance(vAt, vec3(${MX.toFixed(2)}, ${MY.toFixed(2)}, ${MZ.toFixed(2)}))));
      wetK = max(wetK, 1.0 - smoothstep(0.05, 0.7, vAt.y)) * isPaint;
      diffuseColor.rgb *= 1.0 - 0.45 * wetK;`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n roughnessFactor = mix(mix(0.55, 0.95, scab), 0.18, wetK * 0.8);")
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\n metalnessFactor *= 1.0 - scab;");
  };
  const kind = mat.type;
  mat.customProgramCacheKey = () => "rusted-" + kind;
  return mat;
}

/* ---------------------------------------------------------------
   Water, falling and running
   --------------------------------------------------------------- */
const TAIL = `
  c = mix(c, fogColor, smoothstep(fogRange.x, fogRange.y, vDist));
  gl_FragColor = vec4(c, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const shared = (o) => ({ waves: { value: o.waves }, time: waterTime, fogColor: { value: o.fog.color }, fogRange: { value: new THREE.Vector2(o.fog.near, o.fog.far) },
  skyMid: { value: o.sky.mid }, skyLow: { value: o.sky.horizon }, sunColor: { value: o.sky.sun }, sunDir: { value: o.sunDir } });

/* The fall: a skin and a core, each a bent tube. `fall` is seconds since leaving the pipe. */
function fallMesh(o) {
  const pos = [], uv = [], nor = [], idx = [], ROWS = 26, SEG = 20;
  const at = (t) => [MX + (FX - MX) * t, MY + (FY - MY) * t * t];
  for (const [scale, shell] of [[1, 0], [0.62, 1]]) {
    const base = pos.length / 3;
    for (let r = 0; r <= ROWS; r++) {
      const t = r / ROWS, [cx, cy] = at(t), dx = FX - MX, dy = 2 * (FY - MY) * t, l = Math.hypot(dx, dy), tx = dx / l, ty = dy / l;
      // it leaves the pipe round, and flattens and spreads across its path as the air gets into it
      const across = (0.4 + 0.42 * t) * scale, thick = (0.4 - 0.12 * t) * scale;
      for (let s = 0; s <= SEG; s++) {
        const a = s / SEG * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        pos.push(cx - ty * sa * thick, cy + tx * sa * thick, MZ + (FZ - MZ) * t + ca * across);
        nor.push(-ty * sa, tx * sa, ca); uv.push(s / SEG + shell * 0.37, t * FALL_T);
      }
    }
    for (let r = 0; r < ROWS; r++) for (let s = 0; s < SEG; s++) { const p = base + r * (SEG + 1) + s, q = p + SEG + 1; idx.push(p, q, p + 1, q, q + 1, p + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const mat = new THREE.ShaderMaterial({ uniforms: shared(o), transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `
      uniform sampler2D waves; uniform float time; varying vec2 vUv; varying vec3 vN, vP; varying float vDist;
      void main() { vUv = uv; vN = normal; float t = uv.y / ${FALL_T.toFixed(3)};
        vec3 p = position + normal * (texture2D(waves, vec2(uv.x * 0.5, (uv.y - time) * 0.35)).r - 0.5) * 0.55 * t;     // it billows, and the billows fall with it
        vP = p; vec4 mv = viewMatrix * vec4(p, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `
      uniform sampler2D waves; uniform float time; uniform vec3 fogColor, skyMid, skyLow, sunColor, sunDir; uniform vec2 fogRange; varying vec2 vUv; varying vec3 vN, vP; varying float vDist;
      void main() {
        float t = vUv.y / ${FALL_T.toFixed(3)}, f = vUv.y - time;                    // the same water has the same f all the way down
        float s1 = texture2D(waves, vec2(vUv.x, f * 0.42)).r, s2 = texture2D(waves, vec2(vUv.x * 3.0 + 0.4, f * 0.8)).r, s3 = texture2D(waves, vec2(vUv.x * 7.0, f * 1.7 + 0.2)).r;
        float n = s1 * 0.45 + s2 * 0.33 + s3 * 0.22;
        vec3 v = normalize(cameraPosition - vP); float rim = 1.0 - abs(dot(normalize(vN), v));
        float solid = smoothstep(0.30 + t * 0.17, 0.46 + t * 0.14, n);              // torn into strands on the way down
        float foam = clamp(smoothstep(0.47, 0.68, n) * (0.3 + 0.7 * t) + rim * rim * 0.28 + smoothstep(0.8, 1.0, t) * 0.4, 0.0, 1.0);
        vec3 body = mix(vec3(0.05, 0.085, 0.09), mix(skyMid, skyLow, 0.35) * 0.55, 0.3 + rim * 0.4);
        vec3 c = mix(body, vec3(0.62, 0.69, 0.73), foam);
        c += sunColor * pow(max(dot(reflect(-v, normalize(vN + (n - 0.5) * 1.6)), sunDir), 0.0), 24.0) * 0.35;
        float a = solid * mix(0.6, 0.9, foam) * smoothstep(0.0, 0.03, t);
        a *= 1.0 - smoothstep(0.93, 1.0, t) * 0.75;                                   // no hard line where it goes in
        if (a < 0.01) discard;` + TAIL });
  const mesh = new THREE.Mesh(g, mat); mesh.renderOrder = 4;
  return mesh;
}

/* Everything that lies on something and runs: the basin, the chute, its foot, and the swirl at the drain. Each vertex
   carries which way it goes and how fast (flow), how deep it is (wet) and how broken (foam). */
function runningMesh(o) {
  const pos = [], flow = [], wf = [], idx = [];
  const put = (x, y, z, fx, fz, wet, foam) => { pos.push(x, y, z); flow.push(fx, fz); wf.push(wet, foam); return pos.length / 3 - 1; };
  const grid = (nx, nz, at) => {
    const b = pos.length / 3;
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) at(i / nx, j / nz);
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const p = b + i * (nz + 1) + j, q = p + nz + 1;
      if (Math.max(wf[p * 2], wf[q * 2], wf[p * 2 + 2], wf[q * 2 + 2]) <= 0) continue;
      idx.push(p, p + 1, q, q, p + 1, q + 1);
    }
  };
  // the basin and its sheet to the lip: thrown outwards where the fall lands, then drawn to the ramp
  const zc = P.z, zr = P.rz + 1.7;
  grid(56, 40, (u, v) => {
    const x = C.x0 + (WALL - 0.02 - C.x0) * u, z = Math.max(zc - zr, 48.2) + (WALL - 0.02 - Math.max(zc - zr, 48.2)) * v;
    const rx = x - FX, rz = z - FZ, r = Math.hypot(rx, rz) + 0.01, out = Math.exp(-r * 0.7) * 1.6;
    const lx = C.x0 - 1 - x, lz = C.z - z, l = Math.hypot(lx, lz) || 1, pull = 0.35 + 1.5 * Math.max(0, 1 - (x - C.x0) / 7);
    const post = x > 60.4 && z > 60.4 ? 0 : 1;               // the corner post stands in it
    put(x, P.y + 0.045, z, rx / r * out + lx / l * pull, rz / r * out + lz / l * pull, perchWet(x, z) * post, Math.max(0, 1.9 - r * 0.95) + Math.max(0, 1 - (x - C.x0) / 1.6) * 0.5);
  });
  // the chute, bending over the lip and lying just off the ramp
  const len = C.x0 - C.x1, edge = (x, z) => 1 - ((z - C.z) / (C.hw * (1 + 0.1 * Math.sin(x * 1.7)))) ** 2 + Math.sin(x * 3.1 + z * 2.0) * 0.08;
  grid(48, 10, (u, v) => {
    const x = C.x0 + 0.02 - (len + 0.02) * u, z = C.z + (v * 2 - 1) * C.hw * 1.15, k = Math.max(0, (C.x0 - x) / len);
    put(x, C.y0 + (C.y1 - C.y0) * k + 0.05, z, -(2.4 + 2.6 * Math.sqrt(k)), 0, Math.max(0, edge(x, z)), 0.62 + 0.3 * k + Math.max(0, k - 0.88) * 4);
  });
  // where it lands: a churned fan, turning towards the stream's first reach
  const S0 = STREAM[0], S1 = STREAM[1], sx = S1[0] - S0[0], sz = S1[1] - S0[1], sl = Math.hypot(sx, sz);
  grid(12, 10, (u, v) => {
    const x = C.x1 + 0.25 - 3.4 * u, zm = C.z + (S0[1] - C.z) * Math.min(1, u * 1.6) * 0.6, w = v * 2 - 1, half = C.hw * (1.05 + 0.35 * Math.sin(Math.min(1, u * 1.4) * Math.PI));
    const z = Math.min(WALL - 0.02, zm + w * half);
    put(x, 0.058, z, -2.2 * (1 - u) + sx / sl * u, sz / sl * u, Math.max(0, (1 - w * w) * Math.min(1, (1 - u) * 2.2) + 0.02), 1.2 - u * 1.1);
  });
  // the swirl over the sump, cut off by the wall
  grid(10, 36, (u, v) => {
    const a = v * Math.PI * 2, r = 0.05 + u * 1.55, x = DX + Math.cos(a) * r, z0 = DZ + Math.sin(a) * r, z = Math.max(-WALL + 0.02, Math.min(WALL - 0.02, z0));
    const k = 0.5 + 0.9 * (1 - u);
    put(x, 0.052, z, (-Math.sin(a) * 1.1 - Math.cos(a) * 0.7) * k, (Math.cos(a) * 1.1 - Math.sin(a) * 0.7) * k, (1 - u) * 1.4, 0.25 * Math.sin(u * Math.PI));
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("flow", new THREE.Float32BufferAttribute(flow, 2)); g.setAttribute("wf", new THREE.Float32BufferAttribute(wf, 2)); g.setIndex(idx);
  const mat = new THREE.ShaderMaterial({ uniforms: shared(o), transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    vertexShader: "attribute vec2 flow, wf; varying vec2 vFlow, vWf; varying vec3 vP; varying float vDist;\nvoid main() { vFlow = flow; vWf = wf; vP = position; vec4 mv = viewMatrix * vec4(position, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv; }",
    fragmentShader: `
      uniform sampler2D waves; uniform float time; uniform vec3 fogColor, skyMid, skyLow, sunColor, sunDir; uniform vec2 fogRange; varying vec2 vFlow, vWf; varying vec3 vP; varying float vDist;
      // noise carried by the current: two copies, each reset while the other covers for it, drawn out along the way it runs
      float carried(vec2 p, vec2 dir, float speed, float scale, float stretch, float ph) {
        float k = fract(time * 0.9 + ph); vec2 q = p - dir * speed * (k - 0.5) / 0.9;
        // turned to the current only where it runs straight: in the basin it fans out, and turned noise would comb into hairs
        float flat0 = texture2D(waves, q * scale + ph * 3.7).r;
        return stretch < 1.05 ? flat0 : mix(flat0, texture2D(waves, vec2(dot(q, dir) / stretch, dot(q, vec2(-dir.y, dir.x))) * scale + ph * 3.7).r, smoothstep(1.0, 4.0, stretch));
      }
      float field(vec2 p, vec2 dir, float speed, float scale, float stretch) {
        float w = abs(fract(time * 0.9) * 2.0 - 1.0);
        return mix(carried(p, dir, speed, scale, stretch, 0.0), carried(p, dir, speed, scale, stretch, 0.5), w);
      }
      void main() {
        if (vWf.x <= 0.0) discard;
        float speed = length(vFlow) + 0.001; vec2 dir = vFlow / speed, at = vP.xz - vec2(${C.x0.toFixed(1)}, ${C.z.toFixed(1)}); float fast = smoothstep(1.5, 2.4, speed);
        float n1 = field(at, dir, speed, mix(0.32, 0.4, fast), 1.0 + 5.0 * fast), n2 = field(at + 7.0, dir, speed, 1.1, 1.0 + 6.0 * fast);
        float n = n1 * 0.72 + n2 * 0.28;
        // the rings the fall drives out across the basin
        float r = distance(vP, vec3(${FX.toFixed(2)}, ${(FY + 0.045).toFixed(3)}, ${FZ.toFixed(2)})), ring = sin((r + n1 * 0.9) * 10.0 - time * 11.0) * exp(-r * 0.8) * step(${(P.y - 0.3).toFixed(1)}, vP.y);
        vec3 nn = normalize(vec3((n1 - 0.5) * 1.3 + ring * 0.13, 1.0, (n2 - 0.5) * 1.3 + ring * 0.13)), v = normalize(cameraPosition - vP), rf = reflect(-v, nn);
        float fres = 0.04 + 0.96 * pow(1.0 - max(dot(v, nn), 0.0), 4.0);
        vec3 sky = mix(vec3(0.085, 0.105, 0.14), mix(skyLow, skyMid, smoothstep(0.1, 0.5, rf.y)), smoothstep(0.2, 0.5, rf.y)) * 0.8;
        float edge = smoothstep(0.0, 0.16, vWf.x);
        float lace = smoothstep(0.68 - vWf.y * 0.2, 0.8 - vWf.y * 0.2, n + ring * 0.07) * step(0.02, vWf.y);
        lace = max(lace, (1.0 - smoothstep(0.02, 0.3, vWf.x)) * smoothstep(0.48, 0.64, n) * (0.2 + 0.5 * fast));  // and along its edges
        vec3 c = mix(vec3(0.03, 0.055, 0.058), sky, clamp(fres + 0.12, 0.0, 1.0));
        c += sunColor * pow(max(dot(rf, sunDir), 0.0), 90.0) * 0.8;
        c = mix(c, vec3(0.47, 0.54, 0.58), lace);
        float a = edge * clamp(max(0.56 + fres * 0.4, lace * 0.92), 0.0, 0.95);` + TAIL });
  const mesh = new THREE.Mesh(g, mat); mesh.renderOrder = 3;
  return mesh;
}

/* ---------------------------------------------------------------
   Drops, mist and leaks
   --------------------------------------------------------------- */
/* A point is thrown from `position` with `vel`, falls by its own share of gravity, lives par.x seconds from par.y,
   is par.w metres across, and starts again. `soft` tells a wisp from a drop. */
function sprayPoints(o, rnd) {
  const list = [], R = (a, b) => a + (b - a) * rnd();
  const add = (p, v, life, grav, size, soft) => list.push([p[0], p[1], p[2], v[0], v[1], v[2], life, rnd(), grav, size, soft]);
  for (let i = 0; i < 120; i++) { const a = R(0, 6.28), s = R(0.5, 2.4); add([FX + Math.cos(a) * 0.4, FY + 0.05, FZ + Math.sin(a) * 0.5], [Math.cos(a) * s, R(1.5, 4.2), Math.sin(a) * s], R(0.35, 0.8), 1, R(0.025, 0.06), 0); }
  for (let i = 0; i < 46; i++) { const a = R(0, 6.28), s = R(0.2, 1.1); add([FX + Math.cos(a) * 0.5, FY + R(0, 0.4), FZ + Math.sin(a) * 0.6], [Math.cos(a) * s - 0.15, R(0.25, 0.9), Math.sin(a) * s], R(1.6, 3.4), 0, R(1.0, 2.2), 1); }
  // shed from the sides of the fall, keeping its speed
  for (let i = 0; i < 90; i++) { const t = R(0.1, 0.75); add([MX + (FX - MX) * t, MY + (FY - MY) * t * t, MZ + R(-0.5, 0.5)], [(FX - MX) / FALL_T + R(-0.4, 0.4), -G * t * FALL_T, R(-0.6, 0.6)], FALL_T * (1 - t) * 0.97, 1, R(0.025, 0.055), 0); }
  // the foot of the chute
  for (let i = 0; i < 60; i++) add([C.x1 + R(-0.4, 0.4), 0.06, C.z + R(-0.7, 0.7)], [R(-2.4, 0.2), R(0.8, 2.6), R(-0.9, 0.9)], R(0.25, 0.55), 1, R(0.02, 0.05), 0);
  for (let i = 0; i < 16; i++) add([C.x1 - R(0, 0.8), 0.15, C.z + R(-0.6, 0.6)], [R(-0.7, -0.1), R(0.15, 0.5), R(-0.3, 0.3)], R(1.2, 2.2), 0, R(0.6, 1.2), 1);
  // joints that have started to go: a few strings of drips down to whatever is under them
  for (const [x, z, floor, n] of [[21, WALL - PIPE - 0.2, 0.05, 7], [37, WALL - PIPE - 0.2, 0.9, 9], [53, WALL - PIPE - 0.2, 6.05, 6], [WALL - PIPE - 0.2, 54.4, 6.05, 12]]) {
    const y = PIPE_Y - PIPE - 0.12, T = Math.sqrt(2 * (y - floor) / G);
    for (let i = 0; i < n; i++) { add([x + R(-0.03, 0.03), y, z + R(-0.03, 0.03)], [0, 0, 0], T, 1, 0.045, 0); list[list.length - 1][7] = (i + R(0, 0.5)) / n; }
  }
  // shuffled, so the low tier can draw the first half and still have some of everything
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)), t = list[i]; list[i] = list[j]; list[j] = t; }
  const g = new THREE.BufferGeometry(), col = (from, n) => new THREE.Float32BufferAttribute(list.flatMap((l) => l.slice(from, from + n)), n);
  g.setAttribute("position", col(0, 3)); g.setAttribute("vel", col(3, 3)); g.setAttribute("par", col(6, 4)); g.setAttribute("soft", col(10, 1));
  const uniforms = Object.assign(shared(o), { tall: { value: 720 } });
  const mat = new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false,
    vertexShader: `
      attribute vec3 vel; attribute vec4 par; attribute float soft; uniform float time, tall; varying float vA, vSoft, vSpin, vDist;
      void main() {
        float k = fract(time / par.x + par.y), t = k * par.x;
        vec3 p = position + vel * t; p.y -= ${(G / 2).toFixed(1)} * par.z * t * t;
        vSoft = soft; vSpin = par.y * 40.0; vA = soft > 0.5 ? sin(k * 3.1416) * 0.17 : 0.8 * (1.0 - k * k * 0.5);
        vec4 mv = viewMatrix * vec4(p, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv;
        float s = par.w * (soft > 0.5 ? 0.6 + k : 1.0) * projectionMatrix[1][1] * tall * 0.5 / max(0.2, vDist);
        vA *= soft > 0.5 ? smoothstep(0.6, 2.5, vDist) : min(1.0, s / 1.5);          // a drop too small to see fades instead of flickering
        gl_PointSize = clamp(s, 1.5, 420.0);
      }`,
    fragmentShader: `
      uniform sampler2D waves; uniform float time; uniform vec3 fogColor, sunColor; uniform vec2 fogRange; varying float vA, vSoft, vSpin, vDist;
      void main() {
        vec2 q = gl_PointCoord - 0.5; float d = length(q) * 2.0;
        float a = vSoft > 0.5 ? vA * smoothstep(1.0, 0.1, d) * smoothstep(0.3, 0.75, texture2D(waves, q * 0.13 + vSpin).r) * 1.7 : vA * smoothstep(1.0, 0.5, d);
        if (a < 0.004) discard;
        vec3 c = mix(vec3(0.6, 0.68, 0.72), vec3(0.66, 0.72, 0.76), vSoft);` + TAIL });
  points = new THREE.Points(g, mat); points.renderOrder = 5; points.frustumCulled = false;
  // points are sized in pixels, and the mirror's picture is not the screen's size
  const size = new THREE.Vector2();
  points.onBeforeRender = (r) => { const t = r.getRenderTarget(); uniforms.tall.value = t ? t.height : r.getDrawingBufferSize(size).y; mat.uniformsNeedUpdate = true; };
  points.userData.all = list.length;
  return points;
}

/* What years of leaking did to the walls: multiplied over them, so sun and shade stay the wall's own. */
function stains(o) {
  const pos = [], uv = [], idx = [];
  const sheet = (a, b, y1, y0, along) => {
    const n = pos.length / 3;
    for (const [s, y] of [[a, y1], [b, y1], [a, y0], [b, y0]]) { if (along) pos.push(s, y, WALL - 0.025); else pos.push(WALL - 0.025, y, s); uv.push(s, (y1 - y) / (y1 - y0)); }
    idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
  };
  sheet(9, 60.4, PIPE_Y, 2.5, true); sheet(48.2, 60.4, MY, P.y, false);
  // the culvert's wall, wet above the arch
  const n = pos.length / 3, w = DZ < 0 ? -WALL + 0.025 : WALL - 0.025;
  for (const [s, y] of [[DX - 3, 4.6], [DX + 3, 4.6], [DX - 3, 0], [DX + 3, 0]]) { pos.push(s, y, w); uv.push(s + 40, y ? 0.9 : 0.15); }
  idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const mat = new THREE.ShaderMaterial({ uniforms: shared(o), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.MultiplyBlending, premultipliedAlpha: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    vertexShader: "varying vec2 vUv; varying vec3 vP; varying float vDist;\nvoid main() { vUv = uv; vP = position; vec4 mv = viewMatrix * vec4(position, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv; }",
    fragmentShader: `
      uniform sampler2D waves; uniform vec2 fogRange; varying vec2 vUv; varying vec3 vP; varying float vDist;
      void main() {
        // runs: noise that hardly changes on the way down, each ending at its own height
        float a = texture2D(waves, vec2(vUv.x * 0.085, vP.y * 0.006)).r, b = texture2D(waves, vec2(vUv.x * 0.31 + 0.5, vP.y * 0.012)).r, w = texture2D(waves, vec2(vUv.x * 0.07, 0.3)).r;
        float reach = w * 1.3 - 0.12 + (a - 0.5) * 0.6, fade = 1.0 - smoothstep(reach - 0.55, reach + 0.05, vUv.y);
        float run = smoothstep(0.44, 0.72, a * 0.6 + b * 0.4) * fade;
        float near = step(${(WALL - 0.1).toFixed(1)}, vP.x) * (1.0 - smoothstep(0.8, 2.6, abs(vP.z - ${MZ.toFixed(1)}) + (a - 0.5) * 2.0));     // soaked behind the burst
        float ends = smoothstep(0.0, 0.04, vUv.y);
        vec3 k = mix(vec3(1.0), vec3(0.62, 0.45, 0.33), run * 0.85 * ends) * mix(1.0, 0.6, near) * mix(1.0, 0.82, fade * 0.5 * ends);
        gl_FragColor = vec4(mix(k, vec3(1.0), smoothstep(fogRange.x, fogRange.y, vDist)), 1.0);
      }` });
  const mesh = new THREE.Mesh(g, mat); mesh.renderOrder = 1;
  return mesh;
}

/* ---------------------------------------------------------------
   Out
   --------------------------------------------------------------- */
/** o: { sky, sunDir, fog, waves } — what water.js is given; render.js calls this once the arena is built. */
export function initTorrent(scene, o) {
  if (iron) return;
  const rnd = mulberry32(620);
  mats = { full: rusted(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.35, side: THREE.DoubleSide, envMapIntensity: 0.6 }), o.waves), cheap: rusted(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), o.waves) };
  iron = new THREE.Mesh(ironwork(rnd), mats.full);
  iron.receiveShadow = true;
  scene.add(iron); scene.add(stains(o)); scene.add(runningMesh(o)); scene.add(fallMesh(o)); scene.add(sprayPoints(o, rnd));
  torrentTier(low, shadows);
}
/** The low tier's lighting and half the spray; safe to call before the arena exists. */
export function torrentTier(isLow, withShadows) {
  low = isLow; shadows = withShadows;
  if (!iron) return;
  iron.material = low ? mats.cheap : mats.full;
  iron.castShadow = shadows;
  points.geometry.setDrawRange(0, low ? points.userData.all >> 1 : points.userData.all);
}
