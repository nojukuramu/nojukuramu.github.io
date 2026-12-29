/* particles.js — what flies about, when something happens: sparks, smoke, flame, splinters, stones.
 *
 * magicfx.js has motes: a great many, each going where it was thrown and nowhere else, worked out by the graphics card and costing nothing. These are for what is near and matters. They are walked a step at a time, so they can bounce, be
 * drawn into a hole, be turned about by the wind and go out as they cool. vfx.js says what of; nothing here knows what fire is.
 *
 * What it costs is decided before anything is lit (Settings, Spell particles):
 *   memory   one row of numbers to each, no more rows than that setting may use, and no objects made while it runs. A look (its colours and sizes over its life) is written once into a small table the card reads, and not sent
 *            again for every spark in every picture: fifty-two bytes go over for each, and it was ninety-six. The two drawings are let go of here once the card has them, and are a quarter the size on a phone.
 *   paint    smoke across the whole screen costs a phone more than a thousand sparks. What everything covers is added up each picture (`cover`), and past what the setting allows, the big soft ones stop being born.
 *   distance fewer of them the further off, fewer still behind you, none at all where nobody could see.
 * First written with cel bands, stars and petals. The light on them is now the light everything else here stands in: stone is rough, ice is clear and dark with a bright edge, and a flame is mostly its own smoke. */
import * as THREE from "three"; import { S } from "./state.js"; import { scene, camera, renderer, Q, PHONE, breath } from "./gfx.js"; import { U, AIR, airUniforms, windWaveAt } from "./paint.js"; import { height, TEX } from "./world/terrain.js"; import { TAU, clamp } from "./util.js";

export const SHAPES = { soft: 0, spark: 1, flame: 2, smoke: 3, glint: 4, wave: 5, cut: 6, grit: 7, ash: 8, drop: 9, thread: 10, leaf: 11, arc: 12, dust: 13 }; export const MODES = { billboard: 0, stretched: 1, oriented: 2, vertical: 3 };
const R = Math.random, J = (k) => (R() * 2 - 1) * k, any = (v, d) => (v == null ? d : Array.isArray(v) ? v[0] + R() * (v[1] - v[0]) : v);
/* How many there may be, and how many screens' worth of paint, by Settings: Few, Some, All, More. */
export const LEVELS = [[0.25, 420, 50, 1.6], [0.5, 950, 110, 3], [1, 2000, 240, 6], [1.6, 3600, 420, 10]];
const level = () => { let l = LEVELS[0]; for (const q of LEVELS) if ((Q.motes || 0.25) >= q[0] - 0.01) l = q; const k = PHONE ? 0.7 : 1; return [Math.round(l[1] * k), Math.round(l[2] * k), l[3] * k]; };

/* ---------------- noise ---------------- */
function hash2i(ix, iy, seed) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
function tileNoise(u, v, period, seed) {
  const x = u * period, y = v * period, ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const x0 = ((ix % period) + period) % period, y0 = ((iy % period) + period) % period;
  const x1 = (x0 + 1) % period, y1 = (y0 + 1) % period;
  const a = hash2i(x0, y0, seed), b = hash2i(x1, y0, seed), c = hash2i(x0, y1, seed), d = hash2i(x1, y1, seed);
  return (a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fy;
}
function tileFbm(u, v, base, seed) {
  return tileNoise(u, v, base, seed) * 0.55 + tileNoise(u, v, base * 2, seed + 17) * 0.3 + tileNoise(u, v, base * 4, seed + 43) * 0.15;
}
function tileVoronoi(u, v, cells, seed) {
  const x = u * cells, y = v * cells, ix = Math.floor(x), iy = Math.floor(y);
  let best = 9;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const cx = (((ix + dx) % cells) + cells) % cells, cy = (((iy + dy) % cells) + cells) % cells;
    const px = ix + dx + 0.15 + 0.7 * hash2i(cx, cy, seed), py = iy + dy + 0.15 + 0.7 * hash2i(cx, cy, seed + 91);
    const d = Math.hypot(x - px, y - py);
    if (d < best) best = d;
  }
  return clamp(1 - best * 1.15, 0, 1);
}

/* A field with no sources in it, so that what is carried by it is stirred and never gathers. */
const CURL_OUT = [0, 0, 0];
function curl3(x, y, z, t) {
  const a1 = x * 1.13 + t * 0.71, b1 = y * 1.27 - t * 0.53, c1 = z * 1.07 + t * 0.61;
  const a2 = x * 2.31 - t * 1.17 + 1.7, b2 = y * 2.11 + t * 0.97 + 3.1, c2 = z * 2.43 - t * 0.89 + 5.3;
  // Psi_x = sin(b1)*cos(c1) + 0.5*sin(b2+c2)
  // Psi_y = sin(c1)*cos(a1) + 0.5*sin(c2+a2)
  // Psi_z = sin(a1)*cos(b1) + 0.5*sin(a2+b2)
  const dPz_dy = -1.27 * Math.sin(a1) * Math.sin(b1) + 1.055 * Math.cos(a2 + b2);
  const dPy_dz = 1.07 * Math.cos(c1) * Math.cos(a1) + 1.215 * Math.cos(c2 + a2);
  const dPx_dz = -1.07 * Math.sin(b1) * Math.sin(c1) + 1.215 * Math.cos(b2 + c2);
  const dPz_dx = 1.13 * Math.cos(a1) * Math.cos(b1) + 1.155 * Math.cos(a2 + b2);
  const dPy_dx = -1.13 * Math.sin(c1) * Math.sin(a1) + 1.155 * Math.cos(c2 + a2);
  const dPx_dy = 1.27 * Math.cos(b1) * Math.cos(c1) + 1.055 * Math.cos(b2 + c2);
  CURL_OUT[0] = (dPz_dy - dPy_dz) * 0.42;
  CURL_OUT[1] = (dPx_dz - dPz_dx) * 0.42;
  CURL_OUT[2] = (dPy_dx - dPx_dy) * 0.42;
  return CURL_OUT;
}


/* ---------------- a look, written down once ---------------- */
const KEYS = 16, WIDE = KEYS * 2 + 2, ROWS = 64; let table = null, rows = 0; const looks = new WeakMap(), C = new THREE.Color(), lin = (c) => (Array.isArray(c) ? c : (C.set(c), [C.r, C.g, C.b]));
const along = (spec, d, u) => { if (spec == null) return d; if (typeof spec === "number") return spec; let i = 0; while (i < spec.length - 2 && spec[i + 1][0] < u) i++; const a = spec[i], b = spec[i + 1] || a, f = clamp((u - a[0]) / Math.max(1e-5, b[0] - a[0]), 0, 1); return a[1] + (b[1] - a[1]) * f; };
function look(d) {
  let p = looks.get(d); if (p) return p; if (rows >= ROWS) throw new Error("particles: more looks than the table has rows"); if (!table) { table = new THREE.DataTexture(new Float32Array(WIDE * ROWS * 4), WIDE, ROWS, THREE.RGBAFormat, THREE.FloatType); }
  const row = rows++, T = table.image.data, at = (x) => (row * WIDE + x) * 4, col = (Array.isArray(d.color) && Array.isArray(d.color[0]) ? d.color : [[0, d.color == null ? 0xffffff : d.color], [1, d.color == null ? 0xffffff : d.color]]).map(([t, c]) => [t, lin(c)]);
  for (let i = 0; i < KEYS; i++) { const u = i / (KEYS - 1), hot = 1 + along(d.emissive, 0, u); let k = 0; while (k < col.length - 2 && col[k + 1][0] < u) k++; const a = col[k], b = col[k + 1] || a, f = clamp((u - a[0]) / Math.max(1e-5, b[0] - a[0]), 0, 1); T.set([0, 1, 2].map((c) => (a[1][c] + (b[1][c] - a[1][c]) * f) * (d.mesh ? 1 : hot)).concat(along(d.erosion, d.mode === "stretched" || !d.lit ? 0 : 0.1, u)), at(i)); T.set([along(d.grow, 1, u), along(d.alpha, 1, u), along(d.blend, 1, u), d.mesh ? hot - 1 : 0], at(KEYS + i)); }
  T.set([SHAPES[d.shape] || 0, MODES[d.mode] || 0, d.distort || 0, d.glow || 0], at(KEYS * 2)); T.set([d.lit == null ? 0 : d.lit, d.soft == null ? 0.4 : d.soft, d.core == null ? 0.3 : d.core, d.clear || 0], at(KEYS * 2 + 1)); table.needsUpdate = true;
  p = { d, row, mesh: !!d.mesh, mode: MODES[d.mode] || 0, grav: d.gravity || 0, drag: d.drag == null ? 0.6 : d.drag, wind: d.wind || 0, curl: d.curl || 0, freq: d.curlFreq || 1.1, big: !d.mesh && (Array.isArray(d.size) ? d.size[1] : d.size || 0) > 0.3 }; looks.set(d, p); return p;
}

/* ---------------- two drawings, made here ---------------- */
let noiseTex = null, atlasTex = null; const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, seg = (px, py, ax, ay, bx, by) => { const ux = bx - ax, uy = by - ay, t = clamp(((px - ax) * ux + (py - ay) * uy) / (ux * ux + uy * uy || 1), 0, 1); return Math.hypot(px - ax - ux * t, py - ay - uy * t); };
/* The card has it: what it was drawn from is let go. If the card forgets (it may, on a phone), it is drawn again. */
const drawn = (d, n, wrap) => { const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; t.onUpdate = () => { t.image = { data: null, width: n, height: n }; t.onUpdate = null; }; return t; };
/** r: cloud, g: threads, b: cells, a: slow drift. */
function noise() { const N = PHONE ? 128 : 192, d = new Uint8Array(N * N * 4); for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N, v = y / N, a = Math.abs(tileNoise(u, v * 0.5, 8, 29) * 2 - 1), b = Math.abs(tileNoise(u + 0.25, v * 0.5, 16, 53) * 2 - 1), w = clamp(1 - (a * 0.65 + b * 0.35), 0, 1); d[k++] = tileFbm(u, v, 6, 11) * 255; d[k++] = w * w * 255; d[k++] = tileVoronoi(u, v, 8, 71) * 255; d[k++] = tileFbm(u, v, 4, 109) * 255; } return drawn(d, N, true); }
const FORK = [[0, -0.9], [0.09, -0.56], [-0.1, -0.24], [0.12, 0.06], [-0.05, 0.4], [0.05, 0.7], [0, 0.92]], TWIG = [[-0.1, -0.24, -0.34, 0.04], [0.12, 0.06, 0.38, 0.32], [-0.05, 0.4, -0.26, 0.64]];
/* Torn, and not billowed: noise pushed about by noise, thinned towards the edge of it, so that no two sides of a cloud are alike and none of them is round. */
const cloud = (x, y, n0, n1, seed) => { const u = (x + 1) / 2, v = (y + 1) / 2, a = tileFbm(u, v, 3, seed) - 0.5, b = tileFbm(u, v, 3, seed + 9) - 0.5, U = u + a * 0.42, V = v + b * 0.42, f = tileFbm(U, V, n0, seed + 2) * 0.72 + tileFbm(U, V, n1, seed + 5) * 0.2 + Math.abs(tileNoise(U, V, n0, seed + 7) * 2 - 1) * 0.1, r = Math.hypot(x + a * 0.9, y + b * 0.9); return clamp((f * 1.75 - 0.14) * sstep(0.98, 0.1, r), 0, 1); };
/* Each: how much of it there is here, and how much of that is its bright middle. x across, y up, -1 to 1. */
const DRAW = [
  (x, y, r) => [clamp(1 - r, 0, 1) ** 1.9, clamp(1 - r * 1.5, 0, 1) ** 2.4],
  (x, y) => [clamp(1 - Math.hypot(x * (3.4 + Math.max(0, y) * 2.4), y * 1.04), 0, 1) ** 1.3, clamp(1 - Math.hypot(x * 5.5, y * 1.4), 0, 1) ** 1.6],
  (x, y) => { const u = (x + 1) / 2, v = (y + 1) / 2, sway = (tileNoise(u * 0.5, v, 4, 7) - 0.5) * 0.5 * sstep(-0.5, 0.9, y), X = x - sway, w = 0.6 * clamp(1.05 - (y + 0.85) * 0.5, 0.1, 1.2) ** 0.8, body = clamp(1 - Math.hypot(X / w, (y + 0.16) / 0.86), 0, 1), t = Math.abs(tileNoise(u * 1.6 + sway, v * 0.55, 8, 19) * 2 - 1); return [sstep(0.04, 0.85, body - t * 0.34 * sstep(-0.7, 0.6, y)), clamp(1 - Math.hypot(X * 2.6, (y + 0.4) * 1.7), 0, 1) ** 1.6]; },
  (x, y) => [cloud(x, y, 5, 14, 37), 0],
  (x, y, r) => { const l = clamp(1 - Math.abs(y) * (16 + 60 * Math.abs(x)), 0, 1) * clamp(1 - Math.abs(x), 0, 1) ** 1.6, h = clamp(1 - r * 5, 0, 1) ** 1.5; return [Math.max(l, h), Math.max(h, l * 0.6)]; },
  (x, y, r, a) => { const n = tileFbm((Math.cos(a) + 1) / 2, (Math.sin(a) + 1) / 2, 5, 59), d = r - 0.8 - (n - 0.5) * 0.07; return [sstep(0.05, 0, d) * sstep(-0.22, 0, d) ** 2 * (0.35 + n * 0.8), sstep(0.025, 0, Math.abs(d)) * n]; },
  (x, y) => { const w = 0.05 * (1 - x * x) ** 1.4, d = Math.abs(y - 0.1 * (1 - x * x) + 0.05); return [sstep(w * 2.4 + 0.012, 0, d) * (1 - x * x) ** 0.8, sstep(w + 0.004, 0, d)]; },
  (x, y, r, a) => { const e = 0.62 + (tileNoise((a / TAU + 0.5), 0.3, 7, 13) - 0.5) * 0.5; return [sstep(e, e - 0.18, r) * 0.9, 0]; },
  (x, y, r, a) => { const e = 0.6 + (tileNoise((a / TAU + 0.5), 0.7, 11, 23) - 0.5) * 0.75; return [sstep(e, e - 0.12, Math.hypot(x, y * 1.5)) * (0.7 + 0.3 * tileFbm((x + 1) / 2, (y + 1) / 2, 9, 3)), 0]; },
  (x, y) => { const d = Math.hypot(x / (0.56 * clamp(1.05 - (y + 0.85) * 0.5, 0.12, 1.15) ** 0.85), (y + 0.1) / 0.82); return [sstep(1, 0.3, d), sstep(0.2, 0.02, Math.hypot(x + 0.16, y + 0.08)) + sstep(0.96, 0.8, d) * sstep(0.62, 0.92, d) * 0.4]; },
  (x, y) => { let d = 9, l = 0; for (let i = 0; i < 12; i++) { const t = i / 12, q = t + 1 / 12, c = (v) => [Math.sin(v * 4.2) * 0.34 * (0.4 + v), v * 1.76 - 0.88], a = c(t), b = c(q), s = seg(x, y, a[0], a[1], b[0], b[1]); if (s < d) { d = s; l = t; } } const w = Math.sin(clamp(l, 0.02, 0.98) * Math.PI); return [sstep(0.075 * w + 0.02, 0, d) * w, sstep(0.028, 0, d) * w]; },
  (x, y) => { const X = x - Math.sin((y + 0.85) * 1.65) * 0.14, w = 0.36 * Math.sin(clamp((y + 0.86) / 1.72, 0, 1) ** 0.78 * Math.PI), e = sstep(-0.88, -0.72, y) * sstep(0.88, 0.68, y); return [sstep(-0.02, 0.1, w - Math.abs(X)) * e * (0.8 + 0.2 * sstep(0.02, 0.1, Math.abs(X))), 0]; },
  (x, y) => { let d = 9, b = 9; for (let i = 0; i < 6; i++) d = Math.min(d, seg(x, y, ...FORK[i], ...FORK[i + 1])); for (const t of TWIG) b = Math.min(b, seg(x, y, ...t)); return [Math.max(sstep(0.042, 0.004, d), sstep(0.026, 0.002, b) * 0.6), Math.max(sstep(0.02, 0, d), sstep(0.012, 0, b) * 0.6)]; },
  (x, y) => [cloud(x * 0.92, y * 1.15 + 0.1, 7, 18, 83) * sstep(-0.86, -0.4, y), 0]
];
function atlas() {
  const T = PHONE || (Q.motes || 0) < 0.4 ? 64 : 128, W = T * 4, out = new Uint8Array(W * W * 4), H = new Float32Array(T * T), K = new Float32Array(T * T);
  DRAW.forEach((f, tile) => { for (let j = 0, i = 0; j < T; j++) for (let q = 0; q < T; q++, i++) { const x = ((q + 0.5) / T * 2 - 1) * 1.07, y = ((j + 0.5) / T * 2 - 1) * 1.07, edge = sstep(1, 0.88, Math.max(Math.abs(x), Math.abs(y))), v = edge > 0 ? f(x, y, Math.hypot(x, y), Math.atan2(y, x)) : [0, 0]; H[i] = v[0] * edge; K[i] = v[1] * edge; }
    const round = [0, 3, 9, 13].includes(tile) ? 0.55 : 0.25; for (let j = 0, i = 0; j < T; j++) for (let q = 0; q < T; q++, i++) { const g = (H[j * T + Math.max(0, q - 2)] - H[j * T + Math.min(T - 1, q + 2)]) * 2.2 + ((q + 0.5) / T * 2 - 1) * round, h = (H[Math.max(0, j - 2) * T + q] - H[Math.min(T - 1, j + 2) * T + q]) * 2.2 + ((j + 0.5) / T * 2 - 1) * round, l = Math.hypot(g, h, 1), k = (((tile >> 2) * T + j) * W + (tile & 3) * T + q) * 4; out[k] = clamp(H[i], 0, 1) * 255; out[k + 1] = clamp(K[i], 0, 1) * 255; out[k + 2] = (g / l * 0.5 + 0.5) * 255; out[k + 3] = (h / l * 0.5 + 0.5) * 255; } });
  return drawn(out, W);
}

/* ---------------- shaders ---------------- */
const LOOK_GLSL = `uniform highp sampler2D uLook; vec4 lookAt(float row, float u, int from) { float f = clamp(u, 0.0, 1.0) * ${KEYS - 1}.0; int i = int(min(f, ${KEYS - 2}.0)); return mix(texelFetch(uLook, ivec2(from + i, int(row)), 0), texelFetch(uLook, ivec2(from + i + 1, int(row)), 0), f - float(i)); }`;
const SPRITE_VS = `attribute vec4 aPos, aAxis, aLife, aTint; ${LOOK_GLSL}
varying vec2 vUv; varying vec4 vCol, vStyle, vFx, vMeta; varying vec3 vWorld, vRay; varying float vDepth;
void main() {
  float row = floor(aTint.w * 255.0 + 0.5); vec4 L0 = lookAt(row, aLife.y, 0), L1 = lookAt(row, aLife.y, ${KEYS}), K0 = texelFetch(uLook, ivec2(${KEYS * 2}, int(row)), 0), K1 = texelFetch(uLook, ivec2(${KEYS * 2 + 1}, int(row)), 0);
  vec3 center = aPos.xyz; float sz = aPos.w * L1.x, rot = aLife.x, mode = K0.y;
  vec2 q = position.xy; // -1..1
  vec3 worldPos;
  if (mode > 1.5 && mode < 2.5) {
    // mode 2: oriented world-space plane (ground rings, sword slash arcs, wall shockwaves)
    vec3 n = normalize(aAxis.xyz + vec3(0.0, 1e-5, 0.0));
    vec3 ref = abs(n.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 u = normalize(cross(ref, n));
    vec3 v = cross(n, u);
    float c = cos(rot), s = sin(rot);
    vec2 rq = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
    float asp = max(0.15, aAxis.w);
    worldPos = center + (u * rq.x + v * (rq.y * asp)) * sz;
  } else if (mode > 2.5) {
    // mode 3: vertical cylindrical billboard (upright pillars, lightning bolts, rising plumes)
    vec3 toCam = cameraPosition - center;
    vec2 h = normalize(vec2(toCam.x, toCam.z) + vec2(1e-5, 0.0));
    vec3 right = vec3(h.y, 0.0, -h.x);
    float asp = max(0.15, aAxis.w);
    worldPos = center + right * (q.x * sz) + vec3(0.0, q.y * sz * asp, 0.0);
  } else if (mode > 0.5 && mode < 1.5) {
    // mode 1: velocity-stretched billboard (sparks, embers, anime impact darts)
    vec4 mv = viewMatrix * vec4(center, 1.0);
    vec3 vv = mat3(viewMatrix) * aAxis.xyz;
    float sp = length(vv.xy);
    vec2 d = sp > 1e-4 ? vv.xy / sp : vec2(0.0, 1.0);
    float len = 1.0 + min(6.5, sp * aAxis.w);
    vec2 side = vec2(-d.y, d.x);
    vec2 off = d * (q.y * sz * len) + side * (q.x * sz * 0.62);
    mv.xy += off;
    vec3 rightW = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 upW = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    worldPos = center + rightW * off.x + upW * off.y;
  } else {
    // mode 0: classic camera-facing billboard with spin
    float c = cos(rot), s = sin(rot);
    vec2 rq = vec2(q.x * c - q.y * s, q.x * s + q.y * c) * sz;
    vec3 rightW = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 upW = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    worldPos = center + rightW * rq.x + upW * rq.y;
  }
  vec4 mvPos = viewMatrix * vec4(worldPos, 1.0);
  gl_Position = projectionMatrix * mvPos;
  vUv = position.xy * 0.5 + 0.5;
  vCol = vec4(L0.rgb * aTint.rgb * aTint.rgb, aLife.w * L1.y); vStyle = vec4(rot, K0.x, mode, L1.z); vFx = vec4(L0.a, K0.z, K0.w, K1.x); vMeta = vec4(aLife.y, aLife.z, K1.y, K1.z); vWorld = worldPos; vRay = worldPos - cameraPosition; vDepth = max(0.0, -mvPos.z);
}`;
const SPRITE_FS = `uniform highp sampler2D uAtlas, uVfxNoise, uGround; uniform vec4 clip0; uniform vec3 sunCol, shadeCol; uniform float uTime, uNight, uHdr;
varying vec2 vUv; varying vec4 vCol, vStyle, vFx, vMeta; varying vec3 vWorld, vRay; varying float vDepth; ${AIR}
void main() {
  float tile = floor(vStyle.y + 0.5), age = vMeta.x, seed = vMeta.y, er = clamp(vFx.x, 0.0, 1.0), blend = clamp(vStyle.w, 0.0, 1.0), lit = vFx.w; if (vCol.a < 0.004) discard;
  vec2 at = vUv * 0.8 + vec2(seed * 0.37, seed * 0.71 - uTime * (0.12 + vFx.y * 0.9)); vec4 n1 = texture2D(uVfxNoise, at), n2 = texture2D(uVfxNoise, at * 2.7 + 0.31); vec2 uv = vUv;
  if (vFx.y > 0.001) uv = clamp(uv + (vec2(n1.a, n1.r) * 2.0 - 1.0) * vFx.y * 0.2 * (0.35 + age) * (1.0 - smoothstep(0.62, 0.98, max(abs(vUv.x * 2.0 - 1.0), abs(vUv.y * 2.0 - 1.0)))), vec2(0.015), vec2(0.985));
  vec4 sp = texture2D(uAtlas, (vec2(mod(tile, 4.0), floor(tile * 0.25)) + uv) * 0.25);
  // it thins the way smoke does, from the edges and in holes, and has no outline
  float grain = tile > 1.5 && tile < 2.5 || tile > 11.5 && tile < 12.5 ? mix(n1.g, n2.g, 0.4) : mix(n1.r, n2.r, 0.45), field = sp.r - grain * (0.02 + er * 0.82), a = smoothstep(er * 0.55 - 0.05, er * 0.55 + mix(0.5, 0.24, er), field) * vCol.a;
  if (vStyle.z < 1.5 || vStyle.z > 2.5) { if (vMeta.z > 0.001 && all(greaterThan(vWorld.xz, clip0.xy)) && all(lessThan(vWorld.xz, clip0.zw))) { float g = texelFetch(uGround, ivec2(floor(vWorld.xz * 0.5 + 0.5)) & ${TEX - 1}, 0).r; if (vWorld.y > -0.3) g = max(g, 0.0); /* under the water it is the bed that is the floor */ if (vWorld.y > g - 1.5) a *= smoothstep(-vMeta.z * 0.2, vMeta.z, vWorld.y - g); } a *= smoothstep(0.3, 1.6, vDepth); } else a *= smoothstep(0.2, 0.8, vDepth);
  if (a < 0.004) discard; vec3 c = vCol.rgb;
  if (lit > 0.01) { vec2 q = sp.ba * 2.0 - 1.0 + (vec2(n2.r, n2.a) - 0.5) * 0.7; float k = cos(vStyle.x), s = sin(vStyle.x); q = vec2(q.x * k - q.y * s, q.x * s + q.y * k); vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), v = normalize(vRay), n = normalize(r * q.x + u * q.y - v * sqrt(max(0.05, 1.0 - dot(q, q)))); float wrap = clamp(dot(n, sunDir) * 0.6 + 0.4, 0.0, 1.0), thru = pow(max(dot(v, sunDir), 0.0), 5.0) * (1.0 - sp.r * 0.7); // light goes a little way in, and out the other side where it is thin
    c = mix(c, c * (sunCol * wrap * wrap * (0.95 - 0.7 * uNight) + shadeCol * mix(0.5, 0.26, uNight) * (0.75 + 0.25 * n.y)) + glowCol * c * thru * 0.9 * (1.0 - uNight), lit * (1.0 - blend * 0.85)); }
  float peak = max(0.001, max(c.r, max(c.g, c.b))); c += mix(c / peak, vec3(1.0), 0.35) * min(peak, 1.8) * sp.g * sp.g * vMeta.w; float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); if (l > 1.5) c *= (1.5 + (l - 1.5) / (1.0 + (l - 1.5) * 0.6)) / l; c *= mix(mix(1.0, 0.68, blend), 1.0, uHdr); c = mix(air(c, vRay), c, blend * 0.9); gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - blend)); // one way of laying it on for all of them: at 1 it is added to what is behind, at 0 it covers it
}`;
/* Splinters and stones. All from one ball of twenty faces, each pulled about by its own number, so that no two are one stone; the faces are flat because that is how a thing breaks. */
const MESH_VS = `attribute vec4 aPos, aTurn, aSize, aTint; ${LOOK_GLSL} varying vec3 vRay, vLocal; varying vec4 vCol; varying vec3 vKind; vec3 spin(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() { float row = floor(aTint.w * 255.0 + 0.5), seed = aSize.w; vec4 L0 = lookAt(row, aPos.w, 0), L1 = lookAt(row, aPos.w, ${KEYS}); float clear = texelFetch(uLook, ivec2(${KEYS * 2 + 1}, int(row)), 0).w; vec3 p = position, h = fract(sin(vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))) + seed * 7.13) * 43758.5453) - 0.5; p += h * mix(0.42, 0.2, clear); p.xz *= mix(1.0, 1.0 - 0.82 * smoothstep(-0.25, 0.55, p.y), clear); // ice breaks to a point
  vec3 w = aPos.xyz + spin(aTurn, p * aSize.xyz * L1.x); vLocal = p * 3.0 + seed; vRay = w - cameraPosition; vCol = vec4(L0.rgb * aTint.rgb * aTint.rgb, L1.y); vKind = vec3(clear, L1.w, seed); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`;
const MESH_FS = `uniform vec3 sunCol, shadeCol; uniform float uNight; uniform highp sampler2D uVfxNoise; varying vec3 vRay, vLocal, vKind; varying vec4 vCol; ${AIR}
void main() { vec3 n = normalize(cross(dFdx(vRay), dFdy(vRay))), v = normalize(-vRay); if (dot(n, v) < 0.0) n = -n; vec4 g = texture2D(uVfxNoise, vLocal.xy * 0.33 + vLocal.z * 0.19), f = texture2D(uVfxNoise, vLocal.yz * 0.9 + vLocal.x * 0.4); float nl = max(dot(n, sunDir), 0.0), day = 1.0 - uNight * 0.7, rim = pow(1.0 - max(dot(n, v), 0.0), 3.0); vec3 sky = mix(shadeCol, fogColor, clamp(reflect(-v, n).y * 0.5 + 0.5, 0.0, 1.0)); float a = vCol.a;
  vec3 rock = vCol.rgb * (0.55 + 0.75 * g.r * f.r * 2.0) * (sunCol * nl * day + shadeCol * mix(0.45, 0.22, uNight) * (0.7 + 0.3 * n.y)), ice = vCol.rgb * (0.16 + 0.3 * nl * day + 0.35 * smoothstep(0.55, 0.9, f.g)) * (sunCol * 0.5 + shadeCol) + sky * (0.06 + 0.75 * rim) * day + sunCol * pow(max(dot(reflect(-sunDir, n), v), 0.0), 90.0) * 2.4 * day; // dark and clear, a crack in it here and there, the sky on its edges, and now and then the sun
  vec3 c = mix(rock, ice, vKind.x) + vCol.rgb * vKind.y * mix(smoothstep(0.42, 0.7, g.g + f.g * 0.4), 1.0, vKind.x * 0.4) * 2.2; /* what is still molten shows in the cracks */ a *= mix(1.0, 0.5 + 0.5 * rim + 0.25 * nl, vKind.x); if (a < 0.01) discard; gl_FragColor = vec4(air(c, vRay), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a); }`;

/* ---------------- the rows ----------------
 * One long run of numbers, N to a sprite; whoever goes out gives their place to the last. Splinters have a run of their own, for they have to be turned over in three ways. */
const X = 0, VX = 3, OX = 6, AGE = 9, LIFE = 10, SIZE = 11, ALPHA = 12, STR = 13, ROT = 14, SPIN = 15, SEED = 16, FLOOR = 17, N = 18, QX = 6, WX = 14, SX = 17, MN = 21;
let D = null, P = null, tint = null, M = null, MP = null, mtint = null, n = 0, m = 0, cap = 0, mcap = 0, paint = 1, cover = 0, tick = 0, sp = null, sh = null, G = null, MG = null, order = null, key = null, ready = false; const CNT = new Int32Array(256);
const inst = (g, name, size, count, byte) => { const a = new THREE.InstancedBufferAttribute(byte ? new Uint8Array(count * size) : new Float32Array(count * size), size, !!byte); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
/** Room for as many as the setting allows, and not one more. Asked again when the setting is changed; what is in the air then is let go. */
function room() {
  const [a, b, c] = level(); paint = c; if (a === cap && b === mcap) return; cap = a; mcap = b; n = m = 0; D = new Float32Array(cap * N); P = new Array(cap).fill(null); tint = new Uint8Array(cap * 3); M = new Float32Array(mcap * MN); MP = new Array(mcap).fill(null); mtint = new Uint8Array(mcap * 3); order = new Uint16Array(cap); key = new Uint8Array(cap);
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); G = { pos: inst(g, "aPos", 4, cap), axis: inst(g, "aAxis", 4, cap), life: inst(g, "aLife", 4, cap), tint: inst(g, "aTint", 4, cap, true) };
  const h = new THREE.InstancedBufferGeometry(), ball = new THREE.IcosahedronGeometry(0.5, 0); h.setAttribute("position", ball.attributes.position); MG = { pos: inst(h, "aPos", 4, mcap), turn: inst(h, "aTurn", 4, mcap), size: inst(h, "aSize", 4, mcap), tint: inst(h, "aTint", 4, mcap, true) }; for (const [o, q] of [[sp, g], [sh, h]]) { q.instanceCount = 0; q.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7); o.geometry.dispose(); o.geometry = q; o.visible = false; }
}
export function init() {
  if (ready) return; ready = true; atlasTex = atlas(); noiseTex = noise(); if (!table) { table = new THREE.DataTexture(new Float32Array(WIDE * ROWS * 4), WIDE, ROWS, THREE.RGBAFormat, THREE.FloatType); table.needsUpdate = true; } const both = { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }, look_ = { value: table }, noise_ = { value: noiseTex };
  sp = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial(Object.assign({ depthWrite: false, side: THREE.DoubleSide, uniforms: Object.assign(airUniforms(), { uAtlas: { value: atlasTex }, uVfxNoise: noise_, uLook: look_, uGround: U.ground, clip0: U.clip0, uHdr: { value: 1 } }), vertexShader: SPRITE_VS, fragmentShader: SPRITE_FS }, both))); sh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial(Object.assign({ depthWrite: true, uniforms: Object.assign(airUniforms(), { uLook: look_, uVfxNoise: noise_ }), vertexShader: MESH_VS, fragmentShader: MESH_FS }, both))); sp.renderOrder = 12; sh.renderOrder = 10; for (const o of [sh, sp]) { o.frustumCulled = false; o.visible = false; scene.add(o); } room();
  renderer.domElement.addEventListener("webglcontextrestored", () => { atlasTex.dispose(); noiseTex.dispose(); sp.material.uniforms.uAtlas.value = atlasTex = atlas(); noise_.value = noiseTex = noise(); table.needsUpdate = true; });
}
/** For wardrobe.js, to have them ready behind the curtain. */
export function materials() { init(); return [sp.material, sh.material]; }

/* ---------------- one is born ---------------- */
const O = [0, 0, 0], W = [0, 1, 0]; let ux = 1, uy = 0, uz = 0, vx_ = 0, vy_ = 0, vz_ = 1; const frame = (x, y, z) => { const rx = Math.abs(y) < 0.92 ? 0 : 1, ry = 1 - rx; ux = ry * z; uy = -rx * z; uz = rx * y - ry * x; const l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l; vx_ = y * uz - z * uy; vy_ = z * ux - x * uz; vz_ = x * uy - y * ux; };
/** Where, and which way: from a ball, half of one, a cone, a ring lying across the way it points, a column, or a line. */
function place(z, e) {
  const k = e.scale, r = (z && z.r || 0) * k, sort = z ? z.in : "ball", ax = e.ax, ay = e.ay, az = e.az; let dx, dy, dz, a = R() * TAU;
  if (sort === "cone") { frame(ax, ay, az); const c = Math.cos((z.angle || 28) * 0.01745), u = c + (1 - c) * R(), s = Math.sqrt(Math.max(0, 1 - u * u)), p = Math.cos(a), q = Math.sin(a), b = r * Math.sqrt(R()), X_ = ux * p + vx_ * q, Y_ = uy * p + vy_ * q, Z_ = uz * p + vz_ * q; W[0] = ax * u + X_ * s; W[1] = ay * u + Y_ * s; W[2] = az * u + Z_ * s; O[0] = X_ * b; O[1] = Y_ * b; O[2] = Z_ * b; }
  else if (sort === "ring") { frame(ax, ay, az); const i = (z.inner == null ? z.r : z.inner) * k, d = i + (r - i) * Math.sqrt(R()), p = Math.cos(a), q = Math.sin(a); W[0] = ux * p + vx_ * q; W[1] = uy * p + vy_ * q; W[2] = uz * p + vz_ * q; for (let c = 0; c < 3; c++) O[c] = W[c] * d; if (z.round) { W[0] = vx_ * p - ux * q; W[1] = vy_ * p - uy * q; W[2] = vz_ * p - uz * q; } else if (z.along) { W[0] = ax; W[1] = ay; W[2] = az; } }
  else if (sort === "column") { const d = r * Math.sqrt(R()); O[0] = Math.cos(a) * d; O[2] = Math.sin(a) * d; O[1] = (z.h || 2) * k * R(); W[0] = 0; W[1] = 1; W[2] = 0; }
  else { dy = sort === "half" ? R() : R() * 2 - 1; const s = Math.sqrt(Math.max(0, 1 - dy * dy)); dx = s * Math.cos(a); dz = s * Math.sin(a); const d = z && z.shell ? r : r * Math.cbrt(R()); W[0] = dx; W[1] = dy; W[2] = dz; O[0] = dx * d; O[1] = dy * d; O[2] = dz * d; }
}
const floorOf = (x, z, y) => { const g = height(x, z); return y > -0.3 ? Math.max(g, 0) : g; };
function birth(p, e) {
  const d = p.d, k = e.scale; if (p.mesh ? m >= mcap : n >= cap) return; if (p.big) { /* what it will cover, reckoned before it is born and not after: twenty at once are not twenty that each saw room for one */ const l = Math.max(0.8, Math.hypot(e.x - S.cam.x, e.y - S.cam.y, e.z - S.cam.z)), a = any(d.size, 0.3) * k * 1.5 / l, c = Math.min(1.5, a * a * 2); if (cover + c > paint || cover > paint * 0.6 && R() < 0.4) return; cover += c; } place(d.zone, e); const s = any(d.speed, 1) * Math.sqrt(k), sc = (d.scatter || 0) * Math.sqrt(k), up = any(d.up, 0) * Math.sqrt(k), x = e.x + O[0], y = e.y + O[1], z = e.z + O[2], vx = W[0] * s + J(sc) + (e.vx || 0), vy = W[1] * s + J(sc) + up + (e.vy || 0), vz = W[2] * s + J(sc) + (e.vz || 0), size = any(d.size, 0.3) * k, life = Math.max(0.03, any(d.life, 0.8)), fl = d.bounce != null ? (e.floor != null ? e.floor : floorOf(x, z, y)) : -1e9, t = e.tint;
  if (p.mesh) { const i = m++, o = i * MN, a = R(), b = R() * TAU, c = R() * TAU, q = Math.sqrt(1 - a), w = Math.sqrt(a), f = any(d.spin, 6), l = d.long || 1; M.set([x, y, z, vx, vy, vz, q * Math.sin(b), q * Math.cos(b), w * Math.sin(c), w * Math.cos(c), 0, life, fl, R() * 50, J(f), J(f), J(f), size * (0.7 + R() * 0.6), size * l * (0.7 + R() * 0.6), size * (0.7 + R() * 0.6), 0], o); MP[i] = p; for (let j = 0; j < 3; j++) mtint[i * 3 + j] = Math.sqrt(t ? t[j] : 1) * 255; return; }
  const i = n++, o = i * N; D[o] = x; D[o + 1] = y; D[o + 2] = z; if (p.mode === 2) { const q = d.normal; D[o + VX] = q ? q[0] : e.ax; D[o + VX + 1] = q ? q[1] : e.ay; D[o + VX + 2] = q ? q[2] : e.az; } else { D[o + VX] = vx; D[o + VX + 1] = vy; D[o + VX + 2] = vz; } D[o + OX] = e.x; D[o + OX + 1] = e.y; D[o + OX + 2] = e.z; D[o + AGE] = 0; D[o + LIFE] = life; D[o + SIZE] = size; D[o + ALPHA] = any(d.fade, 1) * (e.alpha == null ? 1 : e.alpha); D[o + STR] = d.stretch == null ? (p.mode === 1 ? 0.25 : 1) : d.stretch; D[o + ROT] = e.rot != null && d.turned ? e.rot : any(d.rot, p.mode === 3 ? 0 : R() * TAU); D[o + SPIN] = any(d.spin, 0); D[o + SEED] = R() * 100; D[o + FLOOR] = fl; P[i] = p; for (let j = 0; j < 3; j++) tint[i * 3 + j] = Math.sqrt(t ? Math.min(1, t[j]) : 1) * 255;
}
const drop = (i) => { const j = --n; if (i !== j) { D.copyWithin(i * N, j * N, j * N + N); P[i] = P[j]; tint.copyWithin(i * 3, j * 3, j * 3 + 3); } P[j] = null; }, lose = (i) => { const j = --m; if (i !== j) { M.copyWithin(i * MN, j * MN, j * MN + MN); MP[i] = MP[j]; mtint.copyWithin(i * 3, j * 3, j * 3 + 3); } MP[j] = null; };
/* Something coming of something: a splinter's breath of frost where it lands. Once, and never of itself. */
const SUB = { x: 0, y: 0, z: 0, ax: 0, ay: 1, az: 0, scale: 1, tint: null, floor: null }, TI = [1, 1, 1]; function after(d, x, y, z, T, i) { if (!d) return; const p = look(d); SUB.x = x; SUB.y = y; SUB.z = z; for (let j = 0; j < 3; j++) TI[j] = (T[i * 3 + j] / 255) ** 2; SUB.tint = d.own ? null : TI; for (let c = Math.round(any(d.count, 2) * Math.min(1, Q.motes || 1)); c > 0; c--) birth(p, SUB); }

/* ---------------- things that go on being born ---------------- */
const live = []; class Effect {
  constructor(list, o) { Object.assign(this, { x: 0, y: 0, z: 0, ax: 0, ay: 1, az: 0, scale: 1, n: 1, tint: null, floor: null, alpha: 1, rot: null, vx: 0, vy: 0, vz: 0, loop: false, over: false, t: 0 }, o); if (o.tint) this.tint = lin(o.tint); this.list = list; this.acc = new Float32Array(list.length); this.done = new Uint8Array(list.length); }
  move(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } stop() { this.over = true; return this; } kill() { return this.stop(); }
}
/** How many of what it would be: fewer far off, fewer behind you, none past sight. */
export function worth(x, y, z) { const dx = x - S.cam.x, dy = y - S.cam.y, dz = z - S.cam.z, d = Math.hypot(dx, dy, dz); if (d > 130) return 0; const e = camera.matrixWorld.elements, ahead = -(dx * e[8] + dy * e[9] + dz * e[10]); return Math.min(1, 24 / Math.max(d, 1)) * (ahead < -3 ? 0.25 : 1); }
/** list: looks, each with a burst (all at once, after `at` seconds) or a rate (so many a second). o: where, which way (ax, ay, az), scale, n (how much of it), tint, loop. Gives back something that can be moved and stopped. */
export function play(list, o) { if (!ready) init(); const e = new Effect(list, o || {}); if (!e.loop && !(worth(e.x, e.y, e.z) > 0.02)) return e; live.push(e); step(e, 0); return e; }
/** Is there room for the small change? The last of it is kept for what matters: a burst, a blow. */
export const roomy = () => ready && n < cap * 0.72;
/** One, now. */
export function one(d, o) { if (ready) birth(look(d), Object.assign(SUB, { ax: 0, ay: 1, az: 0, scale: 1, tint: null, floor: null, alpha: 1, vx: 0, vy: 0, vz: 0 }, o)); SUB.vx = SUB.vy = SUB.vz = 0; SUB.ax = SUB.az = 0; SUB.ay = 1; SUB.scale = 1; SUB.floor = null; }
function step(e, dt) {
  if (e.over) return false; e.t += dt; const k = worth(e.x, e.y, e.z) * e.n * Math.min(1.3, Q.motes || 1) * breath(); let more = e.loop; for (let i = 0; i < e.list.length; i++) { const d = e.list[i], p = look(d); if (d.burst) { if (e.done[i]) continue; if (e.t < (d.at || 0)) { more = true; continue; } e.done[i] = 1; const c = d.few ? d.burst : d.burst * k; for (let q = Math.floor(c) + (R() < c % 1 ? 1 : 0); q > 0; q--) birth(p, e); } if (d.rate && (e.loop || e.t < (d.secs || 0.5))) { more = true; e.acc[i] += d.rate * k * dt; while (e.acc[i] >= 1) { e.acc[i]--; birth(p, e); } } } return more;
}
export function clear() { live.length = 0; n = m = 0; cover = 0; if (sp) { sp.visible = sh.visible = false; } if (P) { P.fill(null); MP.fill(null); } }
/** What it has in hand, for tools/particles.mjs: how many, how many bytes here and on the card, and how much of the screen is painted over. */
export const stats = () => { const T = atlasTex ? atlasTex.image.width : 0, K = noiseTex ? noiseTex.image.width : 0; return { sprites: n, meshes: m, effects: live.length, cap, mcap, cover, paint, looks: rows, bytes: { here: ready ? cap * (N * 4 + 8 + 3 + 3 + 52) + mcap * (MN * 4 + 8 + 3 + 52) + WIDE * ROWS * 16 : 0, card: ready ? cap * 52 + mcap * 52 + WIDE * ROWS * 16 + T * T * 4 + K * K * 4 : 0 } }; };

/* ---------------- a step of all of them ---------------- */
function walk(dt, now) {
  const w = U.wind.value; tick++; for (let i = 0; i < n;) {
    const o = i * N, p = P[i], d = p.d; if ((D[o + AGE] += dt) >= D[o + LIFE]) { if (d.dies) after(d.dies, D[o], D[o + 1], D[o + 2], tint, i); drop(i); continue; } D[o + ROT] += D[o + SPIN] * dt; if (p.mode === 2) { i++; continue; } let x = D[o], y = D[o + 1], z = D[o + 2], vx = D[o + VX], vy = D[o + VX + 1] - p.grav * dt, vz = D[o + VX + 2];
    if (p.wind) { const g = windWaveAt(x, z), k = w.z * p.wind * (1 + g.gust * 1.4 + g.crest * 0.9) * dt * 2.2; vx += w.x * k; vz += w.y * k; } if (p.curl) { const c = curl3(x * p.freq, y * p.freq, z * p.freq, now + D[o + SEED] * 0.13), k = p.curl * dt; vx += c[0] * k; vy += c[1] * k; vz += c[2] * k; }
    if (d.draw) { const rx = D[o + OX] - x, ry = D[o + OX + 1] - y, rz = D[o + OX + 2] - z, l = Math.hypot(rx, ry, rz) + 0.05; if (l < (d.gone || 0.2) && d.draw > 0) { drop(i); continue; } const f = d.draw * dt / (0.4 + l * 0.45) / l, t = (d.swirl || 0) * dt / l; vx += rx * f + rz * t; vy += ry * f; vz += rz * f - rx * t; }
    if (p.drag) { const k = Math.exp(-p.drag * dt); vx *= k; vy *= k; vz *= k; } x += vx * dt; y += vy * dt; z += vz * dt;
    if (d.bounce != null) { if (((i + tick) & 7) === 0 && D[o + FLOOR] > -1e8 && !d.flat) D[o + FLOOR] = Math.max(D[o + FLOOR] - 0.6, floorOf(x, z, y)); const g = D[o + FLOOR] + 0.03; if (y < g && vy < 0) { if (d.lands && vy < -1.4) after(d.lands, x, g, z, tint, i); if (!d.bounce) { drop(i); continue; } y = g; vy *= -d.bounce; vx *= 0.7; vz *= 0.7; if (vy < 0.3) { vy = 0; vx *= 0.8; vz *= 0.8; } } }
    D[o] = x; D[o + 1] = y; D[o + 2] = z; D[o + VX] = vx; D[o + VX + 1] = vy; D[o + VX + 2] = vz; i++;
  }
  for (let i = 0; i < m;) {
    const o = i * MN, p = MP[i], d = p.d; if ((M[o + 10] += dt) >= M[o + 11]) { lose(i); continue; } let vy = M[o + 4] - p.grav * dt; const k = Math.exp(-p.drag * dt); vy *= k; M[o + 3] *= k; M[o + 5] *= k; const x = (M[o] += M[o + 3] * dt), z = (M[o + 2] += M[o + 5] * dt); let y = M[o + 1] + vy * dt; if (((i + tick) & 3) === 0) M[o + 12] = Math.max(M[o + 12] - 0.4, floorOf(x, z, y)); const g = M[o + 12] + M[o + SX] * 0.3;
    if (y < g && vy < 0) { y = g; if (d.lands && vy < -1.8) after(d.lands, x, g, z, mtint, i); vy = -vy * (d.bounce || 0.3); M[o + 3] *= 0.6; M[o + 5] *= 0.6; const s = vy < 0.4 ? 0.3 : 0.65; if (vy < 0.4) vy = 0; M[o + WX] *= s; M[o + WX + 1] *= s; M[o + WX + 2] *= s; } M[o + 1] = y; M[o + 4] = vy;
    const a = M[o + WX] * 0.5 * dt, b = M[o + WX + 1] * 0.5 * dt, c = M[o + WX + 2] * 0.5 * dt, qx = M[o + QX], qy = M[o + QX + 1], qz = M[o + QX + 2], qw = M[o + QX + 3], X_ = qx + a * qw + b * qz - c * qy, Y_ = qy - a * qz + b * qw + c * qx, Z_ = qz + a * qy - b * qx + c * qw, W_ = qw - a * qx - b * qy - c * qz, l = 1 / (Math.hypot(X_, Y_, Z_, W_) || 1); M[o + QX] = X_ * l; M[o + QX + 1] = Y_ * l; M[o + QX + 2] = Z_ * l; M[o + QX + 3] = W_ * l; i++;
  }
}
const sent = (A, k) => { for (const q in A) { const a = A[q]; a.clearUpdateRanges(); a.addUpdateRange(0, k * a.itemSize); a.needsUpdate = true; } };
/* The furthest first, by a count and not a sort: 256 depths are as many as anybody can tell apart in smoke. */
function send() {
  sp.visible = n > 0; sh.visible = m > 0; cover = 0; if (n) {
    const e = camera.matrixWorld.elements, fx = -e[8], fy = -e[9], fz = -e[10], c0 = e[12] * fx + e[13] * fy + e[14] * fz; let lo = 1e9, hi = -1e9; for (let i = 0; i < n; i++) { const o = i * N, z = D[o] * fx + D[o + 1] * fy + D[o + 2] * fz - c0; D[o + LIFE] === 0 || (z < lo && (lo = z), z > hi && (hi = z)); } const inv = hi > lo ? 255 / (hi - lo) : 0; CNT.fill(0);
    for (let i = 0; i < n; i++) { const o = i * N, z = D[o] * fx + D[o + 1] * fy + D[o + 2] * fz - c0, b = 255 - (((z - lo) * inv) | 0); key[i] = b; CNT[b]++; if (P[i].big && z > 0.5) { const s = D[o + SIZE] * 1.3 / z; cover += Math.min(1.5, s * s * 2); } } let sum = 0; for (let b = 0; b < 256; b++) { const c = CNT[b]; CNT[b] = sum; sum += c; } for (let i = 0; i < n; i++) order[CNT[key[i]]++] = i;
    const A = G.pos.array, B = G.axis.array, L = G.life.array, T = G.tint.array; for (let q = 0; q < n; q++) { const i = order[q], o = i * N, k = q * 4; A[k] = D[o]; A[k + 1] = D[o + 1]; A[k + 2] = D[o + 2]; A[k + 3] = D[o + SIZE]; B[k] = D[o + VX]; B[k + 1] = D[o + VX + 1]; B[k + 2] = D[o + VX + 2]; B[k + 3] = D[o + STR]; L[k] = D[o + ROT]; L[k + 1] = D[o + AGE] / D[o + LIFE]; L[k + 2] = D[o + SEED]; L[k + 3] = D[o + ALPHA]; T[k] = tint[i * 3]; T[k + 1] = tint[i * 3 + 1]; T[k + 2] = tint[i * 3 + 2]; T[k + 3] = P[i].row; } sp.geometry.instanceCount = n; sp.material.uniforms.uHdr.value = Q.post ? 1 : 0; sent(G, n);
  }
  if (m) { const A = MG.pos.array, B = MG.turn.array, L = MG.size.array, T = MG.tint.array; for (let i = 0; i < m; i++) { const o = i * MN, k = i * 4; A[k] = M[o]; A[k + 1] = M[o + 1]; A[k + 2] = M[o + 2]; A[k + 3] = M[o + 10] / M[o + 11]; for (let c = 0; c < 4; c++) B[k + c] = M[o + QX + c]; L[k] = M[o + SX]; L[k + 1] = M[o + SX + 1]; L[k + 2] = M[o + SX + 2]; L[k + 3] = M[o + 13]; T[k] = mtint[i * 3]; T[k + 1] = mtint[i * 3 + 1]; T[k + 2] = mtint[i * 3 + 2]; T[k + 3] = MP[i].row; } sh.geometry.instanceCount = m; sent(MG, m); }
}
export function update(dt) { if (!ready) return; room(); if (!live.length && !n && !m) { if (sp.visible || sh.visible) sp.visible = sh.visible = false; return; } dt = Math.min(dt, 0.05); for (let i = live.length - 1; i >= 0; i--) if (!step(live[i], dt)) live.splice(i, 1); walk(dt, S.time); send(); }
