/* particles.js — modular real-time 3D particle system for special effects.
 *
 * Designed after modern game VFX engines (Niagara / Shuriken / three.quarks) and tuned to The Magic Blades'
 * painted anime pipeline:
 *   - Multi-emitter Effects: a single effect layers timed emitters (bursts, rate/s, rate/distance, prewarm,
 *     world or anchored transforms) plus birth/death/collision sub-emitters.
 *   - Lifetime Curves: pre-baked LUTs for non-linear size, multi-stop HDR color, opacity, emissive bloom,
 *     additive-to-alpha blend transition, and noise-driven alpha erosion.
 *   - Forces & Collisions: gravity/buoyancy, drag, live world wind & gusts (paint.js), 3D divergence-free
 *     curl turbulence, vortex swirl, point attractors/repulsors, and real terrain/water bounce collisions.
 *   - Stylized Rendering: one draw call for all sprites via InstancedBufferGeometry with premultiplied
 *     dual-blend (One, OneMinusSrcAlpha) and O(N) back-to-front radix sort so incandescent fire, lit smoke,
 *     dark void ink and sparks composite cleanly together. Backed by a procedural 16-shape painterly atlas
 *     (heightfield + hot core + volumetric normal map), seamless 4-channel VFX noise (fBm, wispy tendrils,
 *     Voronoi, flow warp), directional cel/sun + backlit rim lighting, and heightmap soft-particle fade.
 *   - 3D Mesh Pool: instanced cel-lit faceted shards/debris with full 3D tumbling and ground bounce.
 *
 * Compared with earlier particle clouds in this repo (magic_sandbox/js/fx.js, 3dtd/js/fx.js, magicfx.js),
 * which used fire-and-forget points or analytical-only billboards, this system runs zero-GC Structure-of-Arrays
 * simulation on typed arrays so particles can curve, swirl, collide, shatter, and layer like real VFX. */

import * as THREE from "three";
import { S } from "./state.js";
import { scene, camera, Q, breath } from "./gfx.js";
import { U, AIR, airUniforms, windWaveAt } from "./paint.js";
import { height, TEX } from "./world/terrain.js";
import { TAU, clamp } from "./util.js";

/* ---------------- shape & mode tables ---------------- */
export const SHAPES = {
  soft: 0, spark: 1, flame: 2, smoke: 3,
  star: 4, ring: 5, slash: 6, shard: 7,
  petal: 8, drop: 9, wisp: 10, leaf: 11,
  bolt: 12, plume: 13, flare: 14, orb: 15
};
export const MODES = { billboard: 0, stretched: 1, oriented: 2, vertical: 3 };

const MAX_SPRITES = 5500;
const MAX_MESH = 640;
const LUT_N = 17;
const BUCKETS = 256;

const R = () => Math.random();
const J = (k) => (Math.random() * 2 - 1) * k;
const range = (v, def) => {
  const x = v == null ? def : v;
  return Array.isArray(x) ? x[0] + Math.random() * (x[1] - x[0]) : x;
};

/* ---------------- curve & gradient LUT baking ---------------- */
const TMP_COL = new THREE.Color();
function hexToLin(c) {
  if (Array.isArray(c)) return c;
  TMP_COL.set(c);
  return [TMP_COL.r, TMP_COL.g, TMP_COL.b];
}

function bakeScalar(spec, def) {
  const out = new Float32Array(LUT_N);
  if (spec == null) { out.fill(def); return out; }
  if (typeof spec === "number") { out.fill(spec); return out; }
  if (typeof spec === "function") {
    for (let i = 0; i < LUT_N; i++) out[i] = spec(i / (LUT_N - 1));
    return out;
  }
  // [[t, v], ...] or [v0, v1, ...]
  const pts = Array.isArray(spec[0]) ? spec : spec.map((v, i) => [spec.length > 1 ? i / (spec.length - 1) : 0, v]);
  for (let i = 0; i < LUT_N; i++) {
    const t = i / (LUT_N - 1);
    if (t <= pts[0][0]) { out[i] = pts[0][1]; continue; }
    const last = pts[pts.length - 1];
    if (t >= last[0]) { out[i] = last[1]; continue; }
    let j = 0;
    while (j < pts.length - 2 && pts[j + 1][0] < t) j++;
    const a = pts[j], b = pts[j + 1], f = (t - a[0]) / Math.max(1e-5, b[0] - a[0]);
    out[i] = a[1] + (b[1] - a[1]) * f;
  }
  return out;
}

function bakeColor(spec, def) {
  const cr = new Float32Array(LUT_N), cg = new Float32Array(LUT_N), cb = new Float32Array(LUT_N);
  if (spec == null) {
    const c = hexToLin(def == null ? 0xffffff : def);
    cr.fill(c[0]); cg.fill(c[1]); cb.fill(c[2]);
    return { r: cr, g: cg, b: cb };
  }
  if (!Array.isArray(spec) || (typeof spec[0] === "number" && spec.length === 3 && spec[0] <= 1 && spec[1] <= 1 && spec[2] <= 1)) {
    const c = hexToLin(spec);
    cr.fill(c[0]); cg.fill(c[1]); cb.fill(c[2]);
    return { r: cr, g: cg, b: cb };
  }
  const pts = Array.isArray(spec[0]) && spec[0].length === 2
    ? spec.map(([t, c]) => [t, hexToLin(c)])
    : spec.map((c, i) => [spec.length > 1 ? i / (spec.length - 1) : 0, hexToLin(c)]);
  for (let i = 0; i < LUT_N; i++) {
    const t = i / (LUT_N - 1);
    if (t <= pts[0][0]) { cr[i] = pts[0][1][0]; cg[i] = pts[0][1][1]; cb[i] = pts[0][1][2]; continue; }
    const last = pts[pts.length - 1];
    if (t >= last[0]) { cr[i] = last[1][0]; cg[i] = last[1][1]; cb[i] = last[1][2]; continue; }
    let j = 0;
    while (j < pts.length - 2 && pts[j + 1][0] < t) j++;
    const a = pts[j], b = pts[j + 1], f = (t - a[0]) / Math.max(1e-5, b[0] - a[0]);
    cr[i] = a[1][0] + (b[1][0] - a[1][0]) * f;
    cg[i] = a[1][1] + (b[1][1] - a[1][1]) * f;
    cb[i] = a[1][2] + (b[1][2] - a[1][2]) * f;
  }
  return { r: cr, g: cg, b: cb };
}

function sampleLUT(lut, u) {
  const f = clamp(u, 0, 1) * (LUT_N - 1), i = Math.min(LUT_N - 2, f | 0), t = f - i;
  return lut[i] + (lut[i + 1] - lut[i]) * t;
}

/* ---------------- fast 3D divergence-free curl noise ---------------- */
/* Analytic curl of a smooth 3-component trigonometric vector potential Psi(x,y,z,t):
 *   curl(Psi) = (dPsi_z/dy - dPsi_y/dz, dPsi_x/dz - dPsi_z/dx, dPsi_y/dx - dPsi_x/dy)
 * Exactly divergence-free (div = 0) everywhere, fast enough for thousands of particles on mobile,
 * and layered across two irrational frequencies so trajectories never repeat. */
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

/* ---------------- procedural seamless noise & 4x4 stylized VFX atlas ---------------- */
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

let noiseTex = null, atlasTex = null;
function buildNoiseTex() {
  if (noiseTex) return noiseTex;
  const N = 256, d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) {
    const v = y / N;
    for (let x = 0; x < N; x++) {
      const u = x / N, k = (y * N + x) * 4;
      const cloud = tileFbm(u, v, 6, 11);
      // R: billowing cloud fBm; G: stretched wispy ridges for anime flames/energy; B: Voronoi crystal/foam; A: low-freq flow
      const w1 = Math.abs(tileNoise(u * 1.0, v * 0.5, 8, 29) * 2 - 1);
      const w2 = Math.abs(tileNoise(u * 1.0 + 0.25, v * 0.5, 16, 53) * 2 - 1);
      const wisp = clamp(1 - (w1 * 0.65 + w2 * 0.35), 0, 1);
      const vor = tileVoronoi(u, v, 8, 71);
      const flow = tileFbm(u, v, 4, 109);
      d[k] = Math.round(clamp(cloud, 0, 1) * 255);
      d[k + 1] = Math.round(wisp * wisp * 255);
      d[k + 2] = Math.round(vor * 255);
      d[k + 3] = Math.round(clamp(flow, 0, 1) * 255);
    }
  }
  noiseTex = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping;
  noiseTex.minFilter = noiseTex.magFilter = THREE.LinearFilter;
  noiseTex.needsUpdate = true;
  return noiseTex;
}

const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const segDist = (px, py, ax, ay, bx, by) => {
  const ux = bx - ax, uy = by - ay, l2 = ux * ux + uy * uy || 1;
  const t = clamp(((px - ax) * ux + (py - ay) * uy) / l2, 0, 1);
  return Math.hypot(px - ax - ux * t, py - ay - uy * t);
};

/* 4x4 atlas of 128x128 painterly VFX tiles (512x512 RGBA):
 *   R = shape / erosion heightfield (0 at tile border, smooth interior gradient for noise dissolve)
 *   G = inner hot core / specular highlight / vein detail
 *   B = volumetric surface normal X (0.5 = flat)
 *   A = volumetric surface normal Y (0.5 = flat)
 * Normals are derived from each tile's heightfield gradient blended with spherical puff curvature
 * so smoke, plumes, crystals and petals catch sun light and cool anime shadow naturally. */
function buildAtlasTex() {
  if (atlasTex) return atlasTex;
  const T = 128, G = 4, W = T * G, data = new Uint8Array(W * W * 4);
  const H = new Float32Array(T * T), C = new Float32Array(T * T);
  const SMOKE_LOBES = [[0, 0.04, 0.56], [-0.34, -0.06, 0.42], [0.35, -0.03, 0.40], [-0.22, 0.30, 0.36], [0.24, 0.28, 0.35], [0.02, -0.30, 0.38], [-0.04, 0.38, 0.30]];
  const PLUME_LOBES = [[0, -0.08, 0.58], [-0.40, -0.20, 0.40], [0.40, -0.18, 0.42], [-0.26, 0.16, 0.38], [0.24, 0.20, 0.36], [0.0, 0.34, 0.34], [-0.52, -0.28, 0.26], [0.50, -0.26, 0.28]];
  const SHARD_V = [[0, 0.86], [0.46, 0.32], [0.58, -0.26], [0.16, -0.82], [-0.36, -0.68], [-0.58, -0.08], [-0.38, 0.50]];
  const BOLT_P = [[0, -0.88], [0.10, -0.52], [-0.14, -0.20], [0.16, 0.10], [-0.08, 0.42], [0.06, 0.72], [0.0, 0.90]];
  const BOLT_B = [[[-0.14, -0.20], [-0.42, 0.08]], [[0.16, 0.10], [0.46, 0.36]], [[-0.08, 0.42], [-0.32, 0.68]]];

  const polyDist = (x, y, vs) => {
    let inside = false, d = 9;
    for (let i = 0, j = vs.length - 1; i < vs.length; j = i++) {
      const a = vs[j], b = vs[i];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1] + 1e-6) + a[0]) inside = !inside;
      d = Math.min(d, segDist(x, y, a[0], a[1], b[0], b[1]));
    }
    return inside ? d : -d;
  };

  for (let tile = 0; tile < 16; tile++) {
    const tx = tile % G, ty = (tile / G) | 0;
    H.fill(0); C.fill(0);
    for (let py = 0; py < T; py++) {
      // Leave 3px safety padding on every tile border to eliminate bilinear seam bleed
      const y = ((py + 0.5) / T * 2 - 1) * 1.07;
      for (let px = 0; px < T; px++) {
        const x = ((px + 0.5) / T * 2 - 1) * 1.07, idx = py * T + px;
        const r = Math.hypot(x, y), ang = Math.atan2(y, x);
        const border = sstep(1.0, 0.88, Math.max(Math.abs(x), Math.abs(y)));
        let h = 0, core = 0;
        if (border > 0) {
          switch (tile) {
            case 0: // soft
              h = Math.pow(clamp(1 - r, 0, 1), 1.85);
              core = Math.pow(clamp(1 - r * 1.45, 0, 1), 2.2);
              break;
            case 1: { // spark — needle-tapered ember streak
              const nx = x * (2.6 + Math.max(0, y) * 1.8), ny = y * 1.05;
              const d = Math.hypot(nx, ny);
              h = Math.pow(clamp(1 - d, 0, 1), 1.35);
              core = Math.pow(clamp(1 - Math.hypot(x * 4.2, y * 1.4), 0, 1), 1.5);
              break;
            }
            case 2: { // flame — painterly anime flame tongue with curling tip & side licks
              const bend = Math.sin((y + 0.6) * 3.1) * 0.14 * sstep(-0.3, 0.8, y);
              const u = (x - bend) / (0.62 * Math.pow(clamp(1.06 - (y + 0.85) * 0.52, 0.12, 1.25), 0.78));
              const v = (y + 0.14) / 0.84;
              const main = clamp(1 - Math.hypot(u, v * 0.96), 0, 1);
              const lickL = clamp(1 - Math.hypot((x + 0.34 - y * 0.12) / 0.25, (y + 0.08) / 0.52), 0, 1) * 0.72;
              const lickR = clamp(1 - Math.hypot((x - 0.32 + y * 0.10) / 0.23, (y - 0.02) / 0.48), 0, 1) * 0.68;
              const n = tileFbm((x + 1) * 0.5, (y + 1) * 0.5, 4, 19) * 0.18;
              h = sstep(0.06, 0.92, Math.max(main, lickL, lickR) - n * sstep(0.2, 0.9, (y + 1) * 0.5));
              core = Math.pow(clamp(1 - Math.hypot((x - bend * 0.5) * 2.1, (y + 0.28) * 1.65), 0, 1), 1.7);
              break;
            }
            case 3: { // smoke — billowy clustered anime cumulus
              let m = 0;
              for (const [lx, ly, lr] of SMOKE_LOBES) {
                const d = clamp(1 - Math.hypot(x - lx, y - ly) / lr, 0, 1);
                m = Math.max(m, d * d * (3 - 2 * d));
              }
              const n = tileFbm((x + 1) * 0.5, (y + 1) * 0.5, 5, 37);
              h = clamp(m * (0.76 + 0.34 * n), 0, 1);
              core = sstep(0.35, 0.95, h) * 0.45;
              break;
            }
            case 4: { // star — 4-point crisp anime glint
              const ax = Math.abs(x), ay = Math.abs(y);
              const cross = Math.max(
                clamp(1 - ax * (6.5 + 14 * ay), 0, 1) * clamp(1 - ay * 1.05, 0, 1),
                clamp(1 - ay * (6.5 + 14 * ax), 0, 1) * clamp(1 - ax * 1.05, 0, 1)
              );
              const d1 = Math.abs(x + y) * 0.707, d2 = Math.abs(x - y) * 0.707;
              const diag = Math.max(
                clamp(1 - d1 * (10 + 18 * d2), 0, 1) * clamp(1 - d2 * 2.0, 0, 1),
                clamp(1 - d2 * (10 + 18 * d1), 0, 1) * clamp(1 - d1 * 2.0, 0, 1)
              ) * 0.55;
              const hub = Math.pow(clamp(1 - r * 2.4, 0, 1), 2.0);
              h = clamp(Math.max(cross, diag, hub), 0, 1);
              core = clamp(hub * 1.2 + cross * 0.7, 0, 1);
              break;
            }
            case 5: { // ring — stylized shockwave ring with organic thickness & wake
              const n = tileFbm((Math.cos(ang) + 1) * 0.5, (Math.sin(ang) + 1) * 0.5, 4, 59);
              const rad = 0.78 + (n - 0.5) * 0.06;
              const dr = r - rad;
              const outer = sstep(0.11, 0.0, dr);
              const inner = sstep(-0.34, 0.0, dr);
              const rim = sstep(0.09, 0.0, Math.abs(dr));
              h = clamp(outer * inner * (0.75 + 0.35 * n), 0, 1);
              core = rim * (0.8 + 0.25 * n);
              break;
            }
            case 6: { // slash — tapered crescent anime sword arc
              // Sweeps across top/right arc (ang from -1.45 to +1.45)
              const span = clamp(1 - Math.abs(ang) / 1.55, 0, 1);
              const taper = Math.pow(Math.sin(span * Math.PI * 0.5), 0.75);
              const rad = 0.76;
              const dr = r - rad;
              const thick = 0.07 + 0.34 * taper;
              const outer = sstep(0.055 * taper + 0.015, -0.01, dr);
              const inner = sstep(-thick, 0.0, dr);
              const streak = 0.72 + 0.28 * Math.sin(r * 34 + ang * 4);
              h = clamp(outer * inner * taper * streak, 0, 1);
              core = sstep(0.055, 0.0, Math.abs(dr + 0.015)) * taper;
              break;
            }
            case 7: { // shard — angular faceted crystal fragment
              const sd = polyDist(x, y, SHARD_V);
              h = sstep(-0.02, 0.14, sd) * (0.55 + 0.45 * clamp(sd * 2.2, 0, 1));
              core = sstep(-0.01, 0.05, sd) * sstep(0.32, 0.0, Math.abs(x * 0.85 - y * 0.35 - 0.06));
              break;
            }
            case 8: { // petal — graceful notched blossom petal
              const w = 0.44 * Math.sin(clamp((y + 0.82) / 1.64, 0, 1) * Math.PI);
              const notch = y > 0.45 ? Math.exp(-x * x * 45) * 0.18 * (y - 0.45) : 0;
              const edge = w - Math.abs(x) - notch;
              const ends = sstep(-0.84, -0.68, y) * sstep(0.84 - notch, 0.66 - notch, y);
              h = sstep(-0.04, 0.14, edge) * ends * (0.6 + 0.4 * clamp(1 - Math.abs(x) / (w + 0.05), 0, 1));
              core = sstep(0.14, 0.0, Math.abs(x)) * ends * 0.55;
              break;
            }
            case 9: { // drop — glossy liquid droplet
              const ux = x / (0.58 * Math.pow(clamp(1.05 - (y + 0.85) * 0.48, 0.14, 1.15), 0.85));
              const d = Math.hypot(ux, (y + 0.10) / 0.82);
              h = sstep(1.0, 0.15, d);
              core = sstep(0.28, 0.02, Math.hypot(x + 0.18, y + 0.02)) * 0.95 + sstep(0.96, 0.72, d) * sstep(0.55, 0.92, d) * 0.4;
              break;
            }
            case 10: { // wisp — calligraphic S-curve brush flourish
              let d = 9, along = 0;
              for (let i = 0; i < 16; i++) {
                const t0 = i / 16, t1 = (i + 1) / 16;
                const a0 = t0 * 4.4 - 2.2, a1 = t1 * 4.4 - 2.2;
                const r0 = 0.25 + 0.56 * t0, r1 = 0.25 + 0.56 * t1;
                const sd = segDist(x, y, Math.cos(a0) * r0, Math.sin(a0) * r0, Math.cos(a1) * r1, Math.sin(a1) * r1);
                if (sd < d) { d = sd; along = (t0 + t1) * 0.5; }
              }
              const wid = 0.22 * Math.sin(along * Math.PI);
              h = sstep(wid + 0.06, 0.0, d) * Math.sin(along * Math.PI);
              core = sstep(wid * 0.45 + 0.02, 0.0, d) * Math.sin(along * Math.PI);
              break;
            }
            case 11: { // leaf — curved veined foliage blade (wind gusts, growth magic)
              const curve = Math.sin((y + 0.85) * 1.65) * 0.14;
              const lx = x - curve;
              const span = clamp((y + 0.86) / 1.72, 0, 1);
              const w = 0.42 * Math.sin(Math.pow(span, 0.78) * Math.PI);
              const edge = w - Math.abs(lx);
              const ends = sstep(-0.88, -0.72, y) * sstep(0.88, 0.68, y);
              const vein = sstep(0.055, 0.008, Math.abs(lx)) * ends;
              const rib = sstep(0.04, 0.0, Math.abs(Math.sin((y - Math.abs(lx) * 1.4) * 11))) * 0.28 * ends;
              h = sstep(-0.03, 0.12, edge) * ends * (0.72 + 0.28 * clamp(1 - Math.abs(lx) / (w + 0.05), 0, 1));
              core = clamp((vein * 0.65 + rib) * sstep(-0.01, 0.06, edge), 0, 1);
              break;
            }
            case 12: { // bolt — jagged forked lightning arc
              let d = 9;
              for (let i = 0; i < BOLT_P.length - 1; i++) d = Math.min(d, segDist(x, y, BOLT_P[i][0], BOLT_P[i][1], BOLT_P[i + 1][0], BOLT_P[i + 1][1]));
              let bd = 9;
              for (const [a, b] of BOLT_B) bd = Math.min(bd, segDist(x, y, a[0], a[1], b[0], b[1]));
              const mainB = sstep(0.16, 0.015, d);
              const subB = sstep(0.09, 0.01, bd) * 0.75;
              h = clamp(Math.max(mainB, subB), 0, 1);
              core = clamp(Math.max(sstep(0.055, 0.0, d), sstep(0.032, 0.0, bd) * 0.8), 0, 1);
              break;
            }
            case 13: { // plume — broad billowing ground dust cloud
              let m = 0;
              for (const [lx, ly, lr] of PLUME_LOBES) {
                const d = clamp(1 - Math.hypot(x - lx, y - ly) / lr, 0, 1);
                m = Math.max(m, d * d * (3 - 2 * d));
              }
              const n = tileFbm((x + 1) * 0.5, (y + 1) * 0.5, 6, 83);
              h = clamp(m * (0.78 + 0.30 * n) * sstep(-0.78, -0.35, y), 0, 1);
              core = sstep(0.4, 0.95, h) * 0.35;
              break;
            }
            case 14: { // flare — radiant 8-ray impact starburst
              const s4 = Math.pow(Math.abs(Math.cos(ang * 2)), 14);
              const s8 = Math.pow(Math.abs(Math.cos((ang + Math.PI / 4) * 2)), 18) * 0.68;
              const rays = Math.max(s4, s8) * Math.pow(clamp(1 - r, 0, 1), 0.75);
              const hub = Math.pow(clamp(1 - r * 2.1, 0, 1), 1.8);
              h = clamp(Math.max(rays, hub), 0, 1);
              core = clamp(hub * 1.2 + rays * 0.65, 0, 1);
              break;
            }
            case 15: { // orb — Fresnel rimmed mana bubble
              const inside = sstep(0.95, 0.80, r);
              const rim = Math.pow(clamp(r / 0.92, 0, 1), 2.4) * inside;
              const spec = sstep(0.24, 0.02, Math.hypot(x + 0.30, y - 0.32));
              h = clamp((0.28 + 0.72 * rim) * inside, 0, 1);
              core = clamp(rim * 0.8 + spec, 0, 1);
              break;
            }
          }
        }
        H[idx] = h * border;
        C[idx] = core * border;
      }
    }
    // Derive smooth volumetric normals (nx, ny) from heightfield gradient + spherical puff bias
    const puffBias = (tile === 3 || tile === 13 || tile === 0 || tile === 9 || tile === 15) ? 0.55 : 0.25;
    for (let py = 0; py < T; py++) {
      const ym = Math.max(0, py - 2), yp = Math.min(T - 1, py + 2);
      const y = (py + 0.5) / T * 2 - 1;
      for (let px = 0; px < T; px++) {
        const xm = Math.max(0, px - 2), xp = Math.min(T - 1, px + 2);
        const x = (px + 0.5) / T * 2 - 1, idx = py * T + px;
        const gx = (H[py * T + xm] - H[py * T + xp]) * 2.2;
        const gy = (H[ym * T + px] - H[yp * T + px]) * 2.2;
        let nx = gx + x * puffBias, ny = gy + y * puffBias;
        const nz = 1.0, inv = 1 / Math.hypot(nx, ny, nz);
        nx *= inv; ny *= inv;
        const ox = tx * T + px, oy = ty * T + py, k = (oy * W + ox) * 4;
        data[k] = Math.round(clamp(H[idx], 0, 1) * 255);
        data[k + 1] = Math.round(clamp(C[idx], 0, 1) * 255);
        data[k + 2] = Math.round(clamp(nx * 0.5 + 0.5, 0, 1) * 255);
        data[k + 3] = Math.round(clamp(ny * 0.5 + 0.5, 0, 1) * 255);
      }
    }
  }
  atlasTex = new THREE.DataTexture(data, W, W, THREE.RGBAFormat);
  atlasTex.minFilter = atlasTex.magFilter = THREE.LinearFilter;
  atlasTex.needsUpdate = true;
  return atlasTex;
}

/* ---------------- shaders ---------------- */
const GROUND_GLSL = `uniform highp sampler2D uGround; uniform vec4 clip0;
float floorAt(vec2 w, float other) {
  if (w.x < clip0.x || w.y < clip0.y || w.x > clip0.z || w.y > clip0.w) return other;
  return texelFetch(uGround, ivec2(floor(w * 0.5 + 0.5)) & ${TEX - 1}, 0).r;
}`;

const SPRITE_VS = `
attribute vec4 aPos, aAxis, aCol, aStyle, aFx, aMeta;
varying vec2 vUv;
varying vec4 vCol, vStyle, vFx, vMeta;
varying vec3 vWorld, vRay;
varying float vDepth;
void main() {
  vec3 center = aPos.xyz;
  float sz = aPos.w;
  float rot = aStyle.x, mode = aStyle.z;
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
  vCol = aCol;
  vStyle = aStyle;
  vFx = aFx;
  vMeta = aMeta;
  vWorld = worldPos;
  vRay = worldPos - cameraPosition;
  vDepth = max(0.0, -mvPos.z);
}`;

const SPRITE_FS = `
uniform highp sampler2D uAtlas, uVfxNoise;
uniform vec3 sunCol, shadeCol;
uniform float uTime, uNight, uHdr;
varying vec2 vUv;
varying vec4 vCol, vStyle, vFx, vMeta;
varying vec3 vWorld, vRay;
varying float vDepth;
${AIR}
${GROUND_GLSL}
void main() {
  float tile = floor(vStyle.y + 0.5);
  float tx = mod(tile, 4.0), ty = floor(tile * 0.25);
  float age = vMeta.x, seed = vMeta.y, softR = vMeta.z, coreB = vMeta.w;
  float erosion = vFx.x, distort = vFx.y, edgeGlow = vFx.z, lit = vFx.w;
  float blend = clamp(vStyle.w, 0.0, 1.0);

  // Seamless scrolling UV distortion (flames lick upward; wisps & magic drift organically)
  vec2 nUv = vUv * 1.35 + vec2(seed * 0.37, -uTime * (0.55 + distort * 1.6) - age * 0.6 + seed * 0.71);
  vec4 ns = texture2D(uVfxNoise, nUv);
  vec2 uv = vUv;
  if (distort > 0.001) {
    vec2 flow = (vec2(ns.a, ns.r) * 2.0 - 1.0) * distort * 0.18 * (0.35 + age * 0.85);
    // Keep distortion tame near the tile edges so it never crosses into a neighbour tile
    float edgeMask = 1.0 - smoothstep(0.62, 0.98, max(abs(vUv.x * 2.0 - 1.0), abs(vUv.y * 2.0 - 1.0)));
    uv = clamp(uv + flow * edgeMask, vec2(0.015), vec2(0.985));
  }
  vec2 atlasUv = (vec2(tx, ty) + uv) * 0.25;
  vec4 sp = texture2D(uAtlas, atlasUv);

  // Stylized noise-driven alpha erosion (keeps volumetric clouds full at low erosion, ragged wisps at high erosion)
  float shape = sp.r;
  float core = sp.g;
  // Choose noise channel by tile family: wispy tendrils for fire/bolt/slash, Voronoi for ring/shard, cloud fBm for smoke/plume
  float nVal = (tile > 1.5 && tile < 2.5 || tile > 5.5 && tile < 6.5 || tile > 11.5 && tile < 12.5)
    ? mix(ns.g, ns.r, 0.35)
    : (tile > 4.5 && tile < 5.5 || tile > 6.5 && tile < 7.5)
      ? mix(ns.b, ns.r, 0.45)
      : ns.r;
  float er = clamp(erosion, 0.0, 1.0);
  float field = shape - nVal * (0.14 + er * 0.62);
  float cut = er * 0.72 - 0.06;
  float softness = mix(0.30, 0.09, clamp(edgeGlow * 0.65 + er * 0.45, 0.0, 1.0));
  float a = smoothstep(cut, cut + softness, field);
  // Glowing burn rim strictly along the eroding edge (only when edgeGlow > 0)
  float rimBurn = smoothstep(cut + softness * 2.0, cut + softness * 0.45, field)
                * smoothstep(cut, cut + softness * 0.55, field)
                * edgeGlow * (0.18 + er * 0.85);

  a *= vCol.a;
  // Soft particle fade: gentle terrain/water heightmap fade + camera near fade (skipped for oriented planes)
  if (vStyle.z < 1.5 || vStyle.z > 2.5) {
    float gY = floorAt(vWorld.xz, -9999.0);
    if (gY > -9000.0 && softR > 0.001) {
      float surf = max(gY, 0.0);
      a *= smoothstep(-softR * 0.15, softR * 0.55, vWorld.y - surf);
    }
    a *= smoothstep(0.25, 1.1, vDepth);
  } else {
    a *= smoothstep(0.2, 0.7, vDepth);
  }
  if (a < 0.005) discard;

  vec3 c = vCol.rgb;
  // Directional volumetric cel-painterly lighting for smoke, plumes, dust, petals, leaves, ice
  if (lit > 0.01) {
    vec2 n2 = sp.ba * 2.0 - 1.0;
    float rot = vStyle.x, cr = cos(rot), sr = sin(rot);
    vec2 rn = vec2(n2.x * cr - n2.y * sr, n2.x * sr + n2.y * cr);
    vec3 rightW = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 upW = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec3 fwdW = -normalize(vRay);
    vec3 nW = normalize(rightW * rn.x + upW * rn.y + fwdW * sqrt(max(0.05, 1.0 - dot(rn, rn))));
    float nl = dot(nW, sunDir);
    // Painterly stepped cel shading + cool sky shade + forward-scattered sun silver-lining
    float band = smoothstep(-0.30, 0.18, nl) * 0.70 + smoothstep(0.30, 0.76, nl) * 0.30;
    float back = pow(max(dot(normalize(vRay), sunDir), 0.0), 4.0) * (1.0 - shape * 0.65) * (1.0 - uNight * 0.85);
    vec3 direct = sunCol * (0.20 + 0.88 * band) * (1.0 - uNight * 0.65);
    vec3 ambient = shadeCol * mix(0.58, 0.30, uNight) * (0.68 + 0.32 * (nW.y * 0.5 + 0.5));
    vec3 litCol = c * (direct + ambient) + glowCol * back * 0.42;
    c = mix(c, litCol, lit * (1.0 - blend * 0.85));
  }

  // Hue-preserving hot core & glowing erosion rim (keeps rich outer color while blooming cleanly at center)
  float cPeak = max(0.001, max(c.r, max(c.g, c.b)));
  vec3 hueDir = c / cPeak;
  vec3 rimCol = mix(hueDir, vec3(1.0, 0.90, 0.68), 0.28) * min(cPeak, 1.65);
  vec3 coreCol = mix(hueDir, vec3(1.0, 0.96, 0.86), 0.48) * min(cPeak, 1.85);
  c += coreCol * (core * core * coreB * 0.72) + rimCol * (rimBurn * 0.42);

  // Soft HDR shoulder so dense additive stacks trigger crisp bloom without clipping hue to flat white
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  if (luma > 1.55) {
    float target = 1.55 + (luma - 1.55) / (1.0 + (luma - 1.55) * 0.58);
    c *= target / luma;
  }

  // Gentle rolloff when post-processing bloom is off (Potato/Low) so additive sprites keep hue
  float hdrScale = mix(mix(1.0, 0.68, blend), 1.0, uHdr);
  c *= hdrScale;

  // Atmospheric perspective on non-additive dust/smoke; glowing sparks stay vivid
  c = mix(air(c, vRay), c, blend * 0.92);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  // Premultiplied dual-blend: blend=1 -> pure additive (a_out=0), blend=0 -> opaque alpha (a_out=a)
  gl_FragColor = vec4(gl_FragColor.rgb * a, clamp(a, 0.0, 1.0) * (1.0 - blend));
}`;

const MESH_VS = `
attribute vec4 mPos, mScale, mQuat, mCol;
varying vec3 vN, vRay;
varying vec4 vCol, vScale;
vec3 qrot(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  vec3 s = vec3(mPos.w, mScale.x, mScale.y);
  vec3 lp = qrot(mQuat, position * s);
  vec3 wp = mPos.xyz + lp;
  vN = normalize(qrot(mQuat, normal));
  vRay = wp - cameraPosition;
  vCol = mCol;
  vScale = mScale;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

const MESH_FS = `
uniform vec3 sunCol, shadeCol;
uniform float uNight;
varying vec3 vN, vRay;
varying vec4 vCol, vScale;
${AIR}
void main() {
  vec3 n = normalize(vN), v = normalize(-vRay);
  float nl = dot(n, sunDir);
  // Crisp stepped anime cel lighting so every crystal / stone facet reads sharply
  float cel = smoothstep(-0.08, 0.10, nl) * 0.72 + smoothstep(0.42, 0.60, nl) * 0.28;
  float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  vec3 h = normalize(sunDir + v);
  float spec = pow(max(dot(n, h), 0.0), 36.0) * (0.22 + vScale.w * 0.85);
  vec3 lit = vCol.rgb * (sunCol * (0.14 + 0.86 * cel) * (1.0 - uNight * 0.65) + shadeCol * mix(0.46, 0.24, uNight));
  lit += glowCol * rim * (0.26 + vScale.w * 0.34) * (1.0 - uNight * 0.5);
  lit += sunCol * spec * (1.0 - uNight * 0.7);
  lit += vCol.rgb * (vScale.z * 0.75); // Controlled emissive glow for molten basalt / mana crystals
  float luma = dot(lit, vec3(0.2126, 0.7152, 0.0722));
  if (luma > 1.65) {
    float target = 1.65 + (luma - 1.65) / (1.0 + (luma - 1.65) * 0.65);
    lit *= target / luma;
  }
  vec3 c = air(lit, vRay);
  float a = vCol.a;
  if (a < 0.01) discard;
  gl_FragColor = vec4(c, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}`;

/* ---------------- profile compiler ---------------- */
const profiles = new WeakMap();
function compileProfile(def) {
  let p = profiles.get(def);
  if (p) return p;
  const shape = typeof def.shape === "string" ? (SHAPES[def.shape] ?? 0) : (def.shape || 0);
  const mode = typeof def.mode === "string" ? (MODES[def.mode] ?? 0) : (def.mode || 0);
  const col = bakeColor(def.colorOverLife || def.color, 0xffffff);
  p = {
    mesh: !!def.mesh,
    shape, mode,
    sizeLUT: bakeScalar(def.sizeOverLife, 1),
    alphaLUT: bakeScalar(def.alphaOverLife ?? [[0, 0], [0.12, 1], [0.75, 0.85], [1, 0]], 1),
    emissiveLUT: bakeScalar(def.emissiveOverLife ?? def.emissive, 0),
    blendLUT: bakeScalar(def.blendOverLife ?? (def.blend != null ? def.blend : 1), 1),
    erosionLUT: bakeScalar(def.erosionOverLife ?? def.erosion, 0),
    colR: col.r, colG: col.g, colB: col.b,
    distort: def.distort || 0,
    edgeGlow: def.edgeGlow || 0,
    lit: def.lit != null ? def.lit : (def.blend === 0 ? 0.85 : 0),
    softRange: def.softRange != null ? def.softRange : 0.45,
    coreBoost: def.coreBoost != null ? def.coreBoost : 0.35,
    metallic: def.metallic || 0,
    vortex: def.vortex || null,
    attract: def.attract || null,
    collide: def.collide || null,
    onDeath: def.onDeath || null,
    onCollide: def.onCollide || null
  };
  profiles.set(def, p);
  return p;
}

/* ---------------- SoA pools ---------------- */
let spMesh = null, mshMesh = null, spMat = null, mshMat = null, ready = false;
let spN = 0, mshN = 0;

// Sprite SoA
const S_px = new Float32Array(MAX_SPRITES), S_py = new Float32Array(MAX_SPRITES), S_pz = new Float32Array(MAX_SPRITES);
const S_vx = new Float32Array(MAX_SPRITES), S_vy = new Float32Array(MAX_SPRITES), S_vz = new Float32Array(MAX_SPRITES);
const S_nx = new Float32Array(MAX_SPRITES), S_ny = new Float32Array(MAX_SPRITES), S_nz = new Float32Array(MAX_SPRITES);
const S_ox = new Float32Array(MAX_SPRITES), S_oy = new Float32Array(MAX_SPRITES), S_oz = new Float32Array(MAX_SPRITES); // origin for vortex/attractor
const S_age = new Float32Array(MAX_SPRITES), S_life = new Float32Array(MAX_SPRITES);
const S_sz = new Float32Array(MAX_SPRITES), S_al = new Float32Array(MAX_SPRITES), S_str = new Float32Array(MAX_SPRITES);
const S_rot = new Float32Array(MAX_SPRITES), S_spin = new Float32Array(MAX_SPRITES);
const S_grav = new Float32Array(MAX_SPRITES), S_drag = new Float32Array(MAX_SPRITES), S_wind = new Float32Array(MAX_SPRITES);
const S_curl = new Float32Array(MAX_SPRITES), S_cfreq = new Float32Array(MAX_SPRITES);
const S_tr = new Float32Array(MAX_SPRITES), S_tg = new Float32Array(MAX_SPRITES), S_tb = new Float32Array(MAX_SPRITES);
const S_seed = new Float32Array(MAX_SPRITES), S_depth = new Uint8Array(MAX_SPRITES);
const S_prof = new Array(MAX_SPRITES);
// GPU instance buffers (sprites)
let GA = null;
// Radix sort workspace
const Z_VAL = new Float32Array(MAX_SPRITES), B_KEY = new Uint8Array(MAX_SPRITES);
const B_CNT = new Int32Array(BUCKETS), B_OFF = new Int32Array(BUCKETS), ORDER = new Int32Array(MAX_SPRITES);

// 3D Mesh Shard SoA
const M_px = new Float32Array(MAX_MESH), M_py = new Float32Array(MAX_MESH), M_pz = new Float32Array(MAX_MESH);
const M_vx = new Float32Array(MAX_MESH), M_vy = new Float32Array(MAX_MESH), M_vz = new Float32Array(MAX_MESH);
const M_qx = new Float32Array(MAX_MESH), M_qy = new Float32Array(MAX_MESH), M_qz = new Float32Array(MAX_MESH), M_qw = new Float32Array(MAX_MESH);
const M_wx = new Float32Array(MAX_MESH), M_wy = new Float32Array(MAX_MESH), M_wz = new Float32Array(MAX_MESH);
const M_sx = new Float32Array(MAX_MESH), M_sy = new Float32Array(MAX_MESH), M_sz = new Float32Array(MAX_MESH);
const M_age = new Float32Array(MAX_MESH), M_life = new Float32Array(MAX_MESH);
const M_grav = new Float32Array(MAX_MESH), M_drag = new Float32Array(MAX_MESH), M_al = new Float32Array(MAX_MESH);
const M_tr = new Float32Array(MAX_MESH), M_tg = new Float32Array(MAX_MESH), M_tb = new Float32Array(MAX_MESH);
const M_depth = new Uint8Array(MAX_MESH), M_prof = new Array(MAX_MESH);
let MG = null;

function swapSprite(i, j) {
  S_px[i] = S_px[j]; S_py[i] = S_py[j]; S_pz[i] = S_pz[j];
  S_vx[i] = S_vx[j]; S_vy[i] = S_vy[j]; S_vz[i] = S_vz[j];
  S_nx[i] = S_nx[j]; S_ny[i] = S_ny[j]; S_nz[i] = S_nz[j];
  S_ox[i] = S_ox[j]; S_oy[i] = S_oy[j]; S_oz[i] = S_oz[j];
  S_age[i] = S_age[j]; S_life[i] = S_life[j];
  S_sz[i] = S_sz[j]; S_al[i] = S_al[j]; S_str[i] = S_str[j];
  S_rot[i] = S_rot[j]; S_spin[i] = S_spin[j];
  S_grav[i] = S_grav[j]; S_drag[i] = S_drag[j]; S_wind[i] = S_wind[j];
  S_curl[i] = S_curl[j]; S_cfreq[i] = S_cfreq[j];
  S_tr[i] = S_tr[j]; S_tg[i] = S_tg[j]; S_tb[i] = S_tb[j];
  S_seed[i] = S_seed[j]; S_depth[i] = S_depth[j]; S_prof[i] = S_prof[j];
}

function swapMesh(i, j) {
  M_px[i] = M_px[j]; M_py[i] = M_py[j]; M_pz[i] = M_pz[j];
  M_vx[i] = M_vx[j]; M_vy[i] = M_vy[j]; M_vz[i] = M_vz[j];
  M_qx[i] = M_qx[j]; M_qy[i] = M_qy[j]; M_qz[i] = M_qz[j]; M_qw[i] = M_qw[j];
  M_wx[i] = M_wx[j]; M_wy[i] = M_wy[j]; M_wz[i] = M_wz[j];
  M_sx[i] = M_sx[j]; M_sy[i] = M_sy[j]; M_sz[i] = M_sz[j];
  M_age[i] = M_age[j]; M_life[i] = M_life[j];
  M_grav[i] = M_grav[j]; M_drag[i] = M_drag[j]; M_al[i] = M_al[j];
  M_tr[i] = M_tr[j]; M_tg[i] = M_tg[j]; M_tb[i] = M_tb[j];
  M_depth[i] = M_depth[j]; M_prof[i] = M_prof[j];
}

/* ---------------- initialization ---------------- */
export function init() {
  if (ready) return;
  ready = true;
  const atlas = buildAtlasTex(), noise = buildNoiseTex();
  // Sprite instanced quad mesh
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  GA = {};
  for (const k of ["aPos", "aAxis", "aCol", "aStyle", "aFx", "aMeta"]) {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SPRITES * 4), 4);
    a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute(k, a);
    GA[k] = a;
  }
  g.instanceCount = 0;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
  spMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: Object.assign(airUniforms(), {
      uAtlas: { value: atlas }, uVfxNoise: { value: noise },
      uGround: U.ground, clip0: U.clip0, uHdr: { value: 1 }
    }),
    vertexShader: SPRITE_VS, fragmentShader: SPRITE_FS
  });
  spMesh = new THREE.Mesh(g, spMat);
  spMesh.frustumCulled = false;
  spMesh.renderOrder = 12;
  spMesh.visible = false;
  scene.add(spMesh);

  // 3D faceted crystal/debris instanced mesh
  const base = new THREE.IcosahedronGeometry(0.5, 0);
  const pos = base.attributes.position;
  // Slightly sharpen into a tapered crystal/rock shard silhouette & recompute crisp flat normals
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const pinch = y > 0 ? 0.85 : 0.95;
    pos.setXYZ(i, x * pinch, y * 1.28, z * pinch);
  }
  base.computeVertexNormals();
  const mg = new THREE.InstancedBufferGeometry();
  mg.setAttribute("position", base.attributes.position);
  mg.setAttribute("normal", base.attributes.normal);
  MG = {};
  for (const k of ["mPos", "mScale", "mQuat", "mCol"]) {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX_MESH * 4), 4);
    a.setUsage(THREE.DynamicDrawUsage);
    mg.setAttribute(k, a);
    MG[k] = a;
  }
  mg.instanceCount = 0;
  mg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
  mshMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: true, side: THREE.FrontSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: airUniforms(), vertexShader: MESH_VS, fragmentShader: MESH_FS
  });
  mshMesh = new THREE.Mesh(mg, mshMat);
  mshMesh.frustumCulled = false;
  mshMesh.renderOrder = 10;
  mshMesh.visible = false;
  scene.add(mshMesh);
}

/** Materials to warm behind the curtain in wardrobe.js so the first burst never hitches. */
export function materials() {
  init();
  return [spMat, mshMat];
}

/* ---------------- spawn shape sampling ---------------- */
const POS_OUT = [0, 0, 0], DIR_OUT = [0, 1, 0];
function sampleZone(z, em) {
  const type = (z && z.type) || "point";
  const r = (z && z.radius != null ? z.radius : 0) * em.scale;
  const ax = z && z.axis ? z.axis[0] : em.ax, ay = z && z.axis ? z.axis[1] : em.ay, az = z && z.axis ? z.axis[2] : em.az;
  let ox = 0, oy = 0, oz = 0, dx = 0, dy = 1, dz = 0;
  if (type === "sphere" || type === "hemisphere") {
    const a = R() * TAU;
    const cy = type === "hemisphere" ? R() : R() * 2 - 1;
    const sy = Math.sqrt(Math.max(0, 1 - cy * cy));
    dx = sy * Math.cos(a); dy = cy; dz = sy * Math.sin(a);
    const d = z.shell ? r : r * Math.cbrt(R());
    ox = dx * d; oy = dy * d; oz = dz * d;
  } else if (type === "cone") {
    const half = ((z.angle != null ? z.angle : 28) * Math.PI) / 180;
    const a = R() * TAU, u = Math.cos(half) + (1 - Math.cos(half)) * R(), s = Math.sqrt(Math.max(0, 1 - u * u));
    // Local cone along emitter axis
    let rx = Math.abs(ay) < 0.92 ? 0 : 1, ry = Math.abs(ay) < 0.92 ? 1 : 0, rz = 0;
    let ux = ry * az - rz * ay, uy = rz * ax - rx * az, uz = rx * ay - ry * ax;
    const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
    const vx = ay * uz - az * uy, vy = az * ux - ax * uz, vz = ax * uy - ay * ux;
    const c = Math.cos(a), sn = Math.sin(a);
    dx = ax * u + (ux * c + vx * sn) * s;
    dy = ay * u + (uy * c + vy * sn) * s;
    dz = az * u + (uz * c + vz * sn) * s;
    const br = r * Math.sqrt(R()), h = (z.height || 0) * em.scale * R();
    ox = (ux * c + vx * sn) * br + ax * h;
    oy = (uy * c + vy * sn) * br + ay * h;
    oz = (uz * c + vz * sn) * br + az * h;
  } else if (type === "ring" || type === "disc") {
    const a = R() * TAU;
    const inner = (z.innerRadius || 0) * em.scale;
    const d = type === "ring" ? inner + (r - inner) * (z.thickness ? R() : 1) : Math.sqrt(inner * inner + R() * (r * r - inner * inner));
    let rx = Math.abs(ay) < 0.92 ? 0 : 1, ry = Math.abs(ay) < 0.92 ? 1 : 0, rz = 0;
    let ux = ry * az - rz * ay, uy = rz * ax - rx * az, uz = rx * ay - ry * ax;
    const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
    const vx = ay * uz - az * uy, vy = az * ux - ax * uz, vz = ax * uy - ay * ux;
    const c = Math.cos(a), sn = Math.sin(a);
    const rxv = ux * c + vx * sn, ryv = uy * c + vy * sn, rzv = uz * c + vz * sn;
    ox = rxv * d; oy = ryv * d; oz = rzv * d;
    if (z.radial) { dx = rxv; dy = ryv; dz = rzv; }
    else if (z.tangent) { dx = -ux * sn + vx * c; dy = -uy * sn + vy * c; dz = -uz * sn + vz * c; }
    else { dx = ax; dy = ay; dz = az; }
  } else if (type === "cylinder") {
    const a = R() * TAU, d = z.shell ? r : r * Math.sqrt(R()), h = ((z.height || 2) * em.scale) * R();
    ox = Math.cos(a) * d; oy = h; oz = Math.sin(a) * d;
    if (z.radial) { dx = Math.cos(a); dy = 0.2; dz = Math.sin(a); }
    else { dx = 0; dy = 1; dz = 0; }
  } else if (type === "box") {
    const s = z.size || [1, 1, 1];
    ox = J(s[0] * 0.5) * em.scale; oy = J(s[1] * 0.5) * em.scale; oz = J(s[2] * 0.5) * em.scale;
    dx = em.ax; dy = em.ay; dz = em.az;
  } else if (type === "line") {
    const a = em.lineA || z.a || [0, 0, 0], b = em.lineB || z.b || [0, 1, 0], t = R();
    ox = a[0] + (b[0] - a[0]) * t; oy = a[1] + (b[1] - a[1]) * t; oz = a[2] + (b[2] - a[2]) * t;
    dx = em.ax; dy = em.ay; dz = em.az;
  } else {
    const a = R() * TAU, cy = R() * 2 - 1, sy = Math.sqrt(Math.max(0, 1 - cy * cy));
    dx = sy * Math.cos(a); dy = cy; dz = sy * Math.sin(a);
  }
  POS_OUT[0] = em.x + ox; POS_OUT[1] = em.y + oy; POS_OUT[2] = em.z + oz;
  DIR_OUT[0] = dx; DIR_OUT[1] = dy; DIR_OUT[2] = dz;
}

/* ---------------- particle birth ---------------- */
const MAX_SUB_DEPTH = 2;
const budgetSprites = () => Math.max(300, Math.min(MAX_SPRITES, Math.floor(MAX_SPRITES * clamp(Q.motes || 1, 0.25, 1.4) * breath())));
const budgetMeshes = () => Math.max(40, Math.min(MAX_MESH, Math.floor(MAX_MESH * clamp(Q.motes || 1, 0.25, 1.4) * breath())));

function birthParticle(def, prof, em, subDepth, overridePos, overrideVel) {
  const sc = em.scale;
  let px, py, pz, dx, dy, dz;
  if (overridePos) {
    px = overridePos[0]; py = overridePos[1]; pz = overridePos[2];
    const a = R() * TAU, cy = R() * 2 - 1, sy = Math.sqrt(Math.max(0, 1 - cy * cy));
    dx = sy * Math.cos(a); dy = Math.abs(cy) * 0.7 + 0.3; dz = sy * Math.sin(a);
  } else {
    sampleZone(def.zone, em);
    px = POS_OUT[0]; py = POS_OUT[1]; pz = POS_OUT[2];
    dx = DIR_OUT[0]; dy = DIR_OUT[1]; dz = DIR_OUT[2];
  }
  const sp = range(def.speed, 1) * sc;
  const spread = def.spread || 0;
  let vx = dx * sp + (def.vel ? range(def.vel[0], 0) * sc : 0) + (spread ? J(spread) * sc : 0);
  let vy = dy * sp + (def.vel ? range(def.vel[1], 0) * sc : 0) + (spread ? J(spread) * sc : 0);
  let vz = dz * sp + (def.vel ? range(def.vel[2], 0) * sc : 0) + (spread ? J(spread) * sc : 0);
  if (def.inherit && em.vx != null) {
    vx += em.vx * def.inherit; vy += em.vy * def.inherit; vz += em.vz * def.inherit;
  }
  if (overrideVel && def.inherit) {
    vx += overrideVel[0] * def.inherit; vy += overrideVel[1] * def.inherit; vz += overrideVel[2] * def.inherit;
  }
  const life = Math.max(0.03, range(def.life, 0.8));
  const tr = em.tint ? em.tint[0] : 1, tg = em.tint ? em.tint[1] : 1, tb = em.tint ? em.tint[2] : 1;

  if (prof.mesh) {
    if (mshN >= budgetMeshes()) return;
    const i = mshN++;
    M_px[i] = px; M_py[i] = py; M_pz[i] = pz;
    M_vx[i] = vx; M_vy[i] = vy; M_vz[i] = vz;
    // Uniform random unit quaternion
    const u1 = R(), u2 = R() * TAU, u3 = R() * TAU, s1 = Math.sqrt(1 - u1), s2 = Math.sqrt(u1);
    M_qx[i] = s1 * Math.sin(u2); M_qy[i] = s1 * Math.cos(u2); M_qz[i] = s2 * Math.sin(u3); M_qw[i] = s2 * Math.cos(u3);
    const spin = range(def.spin, 5);
    M_wx[i] = J(spin); M_wy[i] = J(spin); M_wz[i] = J(spin);
    const sz = range(def.size, 0.16) * sc;
    const asp = def.aspect || [1, 1, 1];
    M_sx[i] = sz * range(asp[0], 1); M_sy[i] = sz * range(asp[1], 1); M_sz[i] = sz * range(asp[2], 1);
    M_age[i] = 0; M_life[i] = life;
    M_grav[i] = def.gravity != null ? def.gravity : 14;
    M_drag[i] = def.drag != null ? def.drag : 0.4;
    M_al[i] = range(def.alpha, 1);
    M_tr[i] = tr; M_tg[i] = tg; M_tb[i] = tb;
    M_depth[i] = subDepth; M_prof[i] = prof;
    return;
  }

  if (spN >= budgetSprites()) return;
  const i = spN++;
  S_px[i] = px; S_py[i] = py; S_pz[i] = pz;
  S_vx[i] = vx; S_vy[i] = vy; S_vz[i] = vz;
  // Oriented plane normal defaults to emitter axis (e.g. [0,1,0] for ground rings)
  const nn = def.normal || [em.ax, em.ay, em.az];
  S_nx[i] = nn[0]; S_ny[i] = nn[1]; S_nz[i] = nn[2];
  S_ox[i] = em.x; S_oy[i] = em.y; S_oz[i] = em.z;
  S_age[i] = 0; S_life[i] = life;
  S_sz[i] = range(def.size, 0.35) * sc;
  S_al[i] = range(def.alpha, 1);
  S_str[i] = range(def.stretch != null ? def.stretch : (prof.mode === 1 ? 0.25 : 1), 1);
  S_rot[i] = range(def.rot, prof.mode === 2 ? 0 : [0, TAU]);
  S_spin[i] = range(def.spin, 0);
  S_grav[i] = def.gravity != null ? def.gravity : 0;
  S_drag[i] = def.drag != null ? def.drag : 0.6;
  S_wind[i] = def.wind != null ? def.wind : 0;
  S_curl[i] = range(def.curl, 0) * sc;
  S_cfreq[i] = def.curlFreq != null ? def.curlFreq : 1.1;
  S_tr[i] = tr; S_tg[i] = tg; S_tb[i] = tb;
  S_seed[i] = R() * 100;
  S_depth[i] = subDepth;
  S_prof[i] = prof;
}

/* ---------------- active effects & emitters ---------------- */
const effects = [];

function spawnSub(subDef, x, y, z, vx, vy, vz, subDepth) {
  if (!subDef || subDepth >= MAX_SUB_DEPTH) return;
  const list = Array.isArray(subDef) ? subDef : [subDef];
  for (const d of list) {
    const prof = compileProfile(d);
    const n = Math.max(1, Math.round(range(d.count, 4) * clamp(Q.motes || 1, 0.35, 1.2)));
    const fakeEm = { x, y, z, ax: 0, ay: 1, az: 0, scale: d.scale || 1, tint: null, vx: 0, vy: 0, vz: 0 };
    const pos = [x, y, z], vel = [vx, vy, vz];
    for (let k = 0; k < n; k++) birthParticle(d, prof, fakeEm, subDepth + 1, pos, vel);
  }
}

/**
 * Play a multi-emitter effect (array of emitter specs, or { emitters, duration, loop }).
 * opts: { x, y, z, ax, ay, az, scale, tint, anchor, loop, prewarm, lineA, lineB }
 * Returns a live handle with .move(), .orient(), .line(), .scale(), .tint(), .stop(), .kill().
 */
export function play(spec, opts) {
  init();
  opts = opts || {};
  const list = Array.isArray(spec) ? spec : (spec.emitters || [spec]);
  const defAxis = spec.axis || [0, 1, 0];
  const topLoop = opts.loop != null ? !!opts.loop : !!spec.loop;
  const fx = {
    x: opts.x || 0, y: opts.y || 0, z: opts.z || 0,
    px: opts.x || 0, py: opts.y || 0, pz: opts.z || 0,
    vx: 0, vy: 0, vz: 0,
    ax: opts.ax != null ? opts.ax : defAxis[0], ay: opts.ay != null ? opts.ay : defAxis[1], az: opts.az != null ? opts.az : defAxis[2],
    scale: opts.scale != null ? opts.scale : 1,
    tint: opts.tint ? hexToLin(opts.tint) : null,
    anchor: opts.anchor || null,
    lineA: opts.lineA || null, lineB: opts.lineB || null,
    loop: topLoop,
    stopping: false, alive: true, age: 0,
    emitters: list.map((def) => {
      const emLoop = def.loop != null ? !!def.loop : topLoop;
      const bursts = (def.bursts || (def.burst ? [{ at: 0, count: def.burst }] : [])).map((b) => ({
        at: b.at || 0, count: b.count || 10, cycles: b.cycles || 1, interval: b.interval || 0.2, done: 0
      }));
      let maxBurst = 0;
      for (const b of bursts) maxBurst = Math.max(maxBurst, b.at + (b.cycles - 1) * b.interval);
      return {
        def, prof: compileProfile(def),
        delay: def.delay || 0,
        duration: def.duration != null ? def.duration : (def.rate || def.rateOverDistance ? (emLoop ? 1e9 : Math.max(spec.duration || 1.1, maxBurst + 0.05)) : Math.max(0.05, maxBurst + 0.05)),
        loop: emLoop,
        t: 0, acc: 0, distAcc: 0,
        bursts
      };
    }),
    move(x, y, z) { this.x = x; this.y = y; this.z = z; return this; },
    orient(ax, ay, az) { const l = Math.hypot(ax, ay, az) || 1; this.ax = ax / l; this.ay = ay / l; this.az = az / l; return this; },
    line(a, b) { this.lineA = a; this.lineB = b; return this; },
    setScale(s) { this.scale = s; return this; },
    setTint(c) { this.tint = c ? hexToLin(c) : null; return this; },
    stop() { this.stopping = true; this.loop = false; return this; },
    kill() { this.stopping = true; this.alive = false; return this; }
  };
  effects.push(fx);
  // Prewarm continuous effects (e.g. campfires, auras, wells) so they look full on frame 1
  const warm = opts.prewarm != null ? opts.prewarm : (spec.prewarm || 0);
  if (warm > 0) {
    const steps = Math.min(45, Math.ceil(warm / 0.05)), dt = warm / steps;
    for (let i = 0; i < steps; i++) {
      stepEffect(fx, dt, 0);
      stepParticles(dt, S.time - warm + i * dt, false);
    }
  }
  return fx;
}

/** Emit a single bespoke sprite or 3D shard immediately (convenience API for quick one-offs). */
export function emitOne(def, opts) {
  init();
  opts = opts || {};
  const prof = compileProfile(def);
  const em = {
    x: opts.x || 0, y: opts.y || 0, z: opts.z || 0,
    ax: opts.ax != null ? opts.ax : 0, ay: opts.ay != null ? opts.ay : 1, az: opts.az != null ? opts.az : 0,
    scale: opts.scale != null ? opts.scale : 1,
    tint: opts.tint ? hexToLin(opts.tint) : null,
    vx: 0, vy: 0, vz: 0
  };
  birthParticle(def, prof, em, 0);
}

export function clear() {
  effects.length = 0;
  spN = 0; mshN = 0;
  if (spMesh) { spMesh.visible = false; spMesh.geometry.instanceCount = 0; }
  if (mshMesh) { mshMesh.visible = false; mshMesh.geometry.instanceCount = 0; }
}

export function stats() {
  return { sprites: spN, meshes: mshN, effects: effects.length };
}

/* ---------------- simulation step ---------------- */
function stepEffect(fx, dt, distMoved) {
  if (fx.stopping) return false;
  let anyActive = false;
  const qScale = clamp(Q.motes || 1, 0.25, 1.5) * breath();
  for (const em of fx.emitters) {
    em.t += dt;
    if (em.t < em.delay) { anyActive = true; continue; }
    let localT = em.t - em.delay;
    const d = em.def;
    if (localT > em.duration) {
      if (em.loop) {
        em.t = em.delay + (localT % em.duration);
        localT = em.t - em.delay;
        for (const b of em.bursts) b.done = 0;
      } else {
        // Flush any remaining scheduled bursts that fell inside duration before retiring
        for (const b of em.bursts) {
          while (b.done < b.cycles && b.at + b.done * b.interval <= em.duration) {
            const cnt = Math.max(1, Math.round(range(b.count, 10) * qScale));
            for (let k = 0; k < cnt; k++) birthParticle(d, em.prof, fx, 0);
            b.done++;
          }
        }
        continue;
      }
    }
    anyActive = true;
    // Scheduled bursts
    for (const b of em.bursts) {
      while (b.done < b.cycles && localT >= b.at + b.done * b.interval) {
        const cnt = Math.max(1, Math.round(range(b.count, 10) * qScale));
        for (let k = 0; k < cnt; k++) birthParticle(d, em.prof, fx, 0);
        b.done++;
      }
    }
    // Rate over time
    if (d.rate > 0) {
      em.acc += d.rate * qScale * dt;
      const n = Math.floor(em.acc);
      em.acc -= n;
      for (let k = 0; k < n; k++) birthParticle(d, em.prof, fx, 0);
    }
    // Rate over distance (smooth trails on fast-moving anchors)
    if (d.rateOverDistance > 0 && distMoved > 1e-4) {
      em.distAcc += d.rateOverDistance * qScale * distMoved;
      const n = Math.floor(em.distAcc);
      em.distAcc -= n;
      for (let k = 0; k < n; k++) {
        const f = (k + R()) / Math.max(1, n);
        const saveX = fx.x, saveY = fx.y, saveZ = fx.z;
        fx.x = fx.px + (saveX - fx.px) * f;
        fx.y = fx.py + (saveY - fx.py) * f;
        fx.z = fx.pz + (saveZ - fx.pz) * f;
        birthParticle(d, em.prof, fx, 0);
        fx.x = saveX; fx.y = saveY; fx.z = saveZ;
      }
    }
  }
  return anyActive;
}

function stepParticles(dt, now, allowSub) {
  const wind = U.wind.value;
  // 1. Sprite pool physics
  let i = 0;
  while (i < spN) {
    const age = S_age[i] + dt;
    if (age >= S_life[i]) {
      const prof = S_prof[i];
      if (allowSub && prof.onDeath) spawnSub(prof.onDeath, S_px[i], S_py[i], S_pz[i], S_vx[i], S_vy[i], S_vz[i], S_depth[i]);
      const j = --spN;
      if (i !== j) swapSprite(i, j);
      continue;
    }
    S_age[i] = age;
    const prof = S_prof[i];
    let vx = S_vx[i], vy = S_vy[i], vz = S_vz[i];
    let px = S_px[i], py = S_py[i], pz = S_pz[i];

    // Gravity / buoyancy
    vy -= S_grav[i] * dt;
    // Live world wind & travelling gust waves
    const wk = S_wind[i];
    if (wk > 0.001) {
      const g = windWaveAt(px, pz);
      const boost = 1 + g.gust * 1.4 + g.crest * 0.9;
      vx += wind.x * wind.z * wk * boost * dt * 2.2;
      vz += wind.y * wind.z * wk * boost * dt * 2.2;
    }
    // 3D divergence-free curl turbulence
    const ck = S_curl[i];
    if (ck > 0.001) {
      const cf = S_cfreq[i], c = curl3(px * cf, py * cf, pz * cf, now + S_seed[i] * 0.13);
      vx += c[0] * ck * dt; vy += c[1] * ck * dt; vz += c[2] * ck * dt;
    }
    // Vortex swirl around emitter origin
    const vox = prof.vortex;
    if (vox) {
      const rx = px - S_ox[i], ry = py - S_oy[i], rz = pz - S_oz[i];
      const ax = vox.ax || 0, ay = vox.ay != null ? vox.ay : 1, az = vox.az || 0;
      const dot = rx * ax + ry * ay + rz * az;
      const px0 = rx - ax * dot, py0 = ry - ay * dot, pz0 = rz - az * dot;
      const rl = Math.hypot(px0, py0, pz0) + 0.08;
      // Tangent = axis x radial
      const tx = (ay * pz0 - az * py0) / rl, ty = (az * px0 - ax * pz0) / rl, tz = (ax * py0 - ay * px0) / rl;
      const st = vox.strength || 6, pull = vox.pull || 0;
      vx += (tx * st - (px0 / rl) * pull) * dt;
      vy += (ty * st - (py0 / rl) * pull) * dt;
      vz += (tz * st - (pz0 / rl) * pull) * dt;
    }
    // Point attractor / repulsor
    const att = prof.attract;
    if (att) {
      const dx = (att.x != null ? att.x : S_ox[i]) - px;
      const dy = (att.y != null ? att.y : S_oy[i]) - py;
      const dz = (att.z != null ? att.z : S_oz[i]) - pz;
      const d = Math.hypot(dx, dy, dz) + 0.05;
      if (att.killRadius && d < att.killRadius) {
        const j = --spN; if (i !== j) swapSprite(i, j); continue;
      }
      const fall = att.radius ? Math.max(0, 1 - d / att.radius) : 1 / (0.4 + d * 0.45);
      const f = att.strength * fall * dt / d;
      vx += dx * f; vy += dy * f; vz += dz * f;
    }
    // Frame-rate independent air drag
    const dr = S_drag[i];
    if (dr > 0.001) { const k = Math.exp(-dr * dt); vx *= k; vy *= k; vz *= k; }
    px += vx * dt; py += vy * dt; pz += vz * dt;
    S_rot[i] += S_spin[i] * dt;

    // Terrain & water surface collision
    const col = prof.collide;
    if (col) {
      const gY = Math.max(height(px, pz), 0) + (col.offset || 0.04);
      if (py < gY && vy < 0) {
        py = gY;
        const impact = -vy;
        if (allowSub && prof.onCollide && impact > 1.2) {
          spawnSub(prof.onCollide, px, gY + 0.03, pz, vx, Math.abs(vy) * 0.4, vz, S_depth[i]);
        }
        if (col.die) {
          const j = --spN; if (i !== j) swapSprite(i, j); continue;
        }
        const bounce = col.bounce != null ? col.bounce : 0.42;
        const fric = col.friction != null ? col.friction : 0.72;
        vy = Math.abs(vy) * bounce;
        vx *= fric; vz *= fric;
        if (vy < 0.25) { vy = 0; vx *= 0.85; vz *= 0.85; }
      }
    }
    S_px[i] = px; S_py[i] = py; S_pz[i] = pz;
    S_vx[i] = vx; S_vy[i] = vy; S_vz[i] = vz;
    i++;
  }

  // 2. 3D Mesh Shard pool physics
  i = 0;
  while (i < mshN) {
    const age = M_age[i] + dt;
    if (age >= M_life[i]) {
      const prof = M_prof[i];
      if (allowSub && prof.onDeath) spawnSub(prof.onDeath, M_px[i], M_py[i], M_pz[i], M_vx[i], M_vy[i], M_vz[i], M_depth[i]);
      const j = --mshN; if (i !== j) swapMesh(i, j); continue;
    }
    M_age[i] = age;
    const prof = M_prof[i];
    let vx = M_vx[i], vy = M_vy[i] - M_grav[i] * dt, vz = M_vz[i];
    const dr = M_drag[i];
    if (dr > 0.001) { const k = Math.exp(-dr * dt); vx *= k; vy *= k; vz *= k; }
    let px = M_px[i] + vx * dt, py = M_py[i] + vy * dt, pz = M_pz[i] + vz * dt;
    // Integrate quaternion angular velocity: q' = normalize(q + 0.5*dt*(w*q))
    const wx = M_wx[i] * 0.5 * dt, wy = M_wy[i] * 0.5 * dt, wz = M_wz[i] * 0.5 * dt;
    let qx = M_qx[i], qy = M_qy[i], qz = M_qz[i], qw = M_qw[i];
    const nqx = qx + wx * qw + wy * qz - wz * qy;
    const nqy = qy - wx * qz + wy * qw + wz * qx;
    const nqz = qz + wx * qy - wy * qx + wz * qw;
    const nqw = qw - wx * qx - wy * qy - wz * qz;
    const ql = 1 / (Math.hypot(nqx, nqy, nqz, nqw) || 1);
    M_qx[i] = nqx * ql; M_qy[i] = nqy * ql; M_qz[i] = nqz * ql; M_qw[i] = nqw * ql;

    const col = prof.collide;
    if (col) {
      const gY = Math.max(height(px, pz), 0) + (col.offset || 0.06);
      if (py < gY && vy < 0) {
        py = gY;
        if (allowSub && prof.onCollide && -vy > 1.6) {
          spawnSub(prof.onCollide, px, gY + 0.04, pz, vx, -vy * 0.35, vz, M_depth[i]);
        }
        if (col.die) { const j = --mshN; if (i !== j) swapMesh(i, j); continue; }
        vy = -vy * (col.bounce != null ? col.bounce : 0.36);
        const fr = col.friction != null ? col.friction : 0.62;
        vx *= fr; vz *= fr; M_wx[i] *= 0.65; M_wy[i] *= 0.65; M_wz[i] *= 0.65;
        if (vy < 0.35) { vy = 0; M_wx[i] *= 0.4; M_wy[i] *= 0.4; M_wz[i] *= 0.4; }
      }
    }
    M_px[i] = px; M_py[i] = py; M_pz[i] = pz;
    M_vx[i] = vx; M_vy[i] = vy; M_vz[i] = vz;
    i++;
  }
}

/* ---------------- GPU upload with O(N) back-to-front radix sort ---------------- */
function upload() {
  // 1. Sprites
  if (spMesh) {
    spMat.uniforms.uHdr.value = Q.post ? 1 : 0;
    const n = spN;
    spMesh.visible = n > 0;
    if (n > 0) {
      // Camera forward vector in world space for view-depth sorting
      const ce = camera.matrixWorld.elements;
      const cx = ce[12], cy = ce[13], cz = ce[14];
      const fx = -ce[8], fy = -ce[9], fz = -ce[10];
      let zMin = 1e9, zMax = -1e9;
      for (let i = 0; i < n; i++) {
        const z = (S_px[i] - cx) * fx + (S_py[i] - cy) * fy + (S_pz[i] - cz) * fz;
        Z_VAL[i] = z;
        if (z < zMin) zMin = z;
        if (z > zMax) zMax = z;
      }
      const invSpan = zMax > zMin + 1e-4 ? 255 / (zMax - zMin) : 0;
      B_CNT.fill(0);
      // Reverse key so farthest (highest z) gets bucket 0 (drawn first -> back-to-front)
      for (let i = 0; i < n; i++) {
        const b = 255 - clamp(((Z_VAL[i] - zMin) * invSpan) | 0, 0, 255);
        B_KEY[i] = b;
        B_CNT[b]++;
      }
      let sum = 0;
      for (let b = 0; b < BUCKETS; b++) { B_OFF[b] = sum; sum += B_CNT[b]; }
      for (let i = 0; i < n; i++) ORDER[B_OFF[B_KEY[i]]++] = i;

      const aPos = GA.aPos.array, aAxis = GA.aAxis.array, aCol = GA.aCol.array;
      const aStyle = GA.aStyle.array, aFx = GA.aFx.array, aMeta = GA.aMeta.array;
      for (let dst = 0; dst < n; dst++) {
        const i = ORDER[dst], k = dst * 4, p = S_prof[i], u = S_age[i] / S_life[i];
        const sz = S_sz[i] * sampleLUT(p.sizeLUT, u);
        const al = S_al[i] * sampleLUT(p.alphaLUT, u);
        const em = 1 + sampleLUT(p.emissiveLUT, u);
        const bl = sampleLUT(p.blendLUT, u);
        const er = sampleLUT(p.erosionLUT, u);
        const r = sampleLUT(p.colR, u) * S_tr[i] * em;
        const g = sampleLUT(p.colG, u) * S_tg[i] * em;
        const b = sampleLUT(p.colB, u) * S_tb[i] * em;
        aPos[k] = S_px[i]; aPos[k + 1] = S_py[i]; aPos[k + 2] = S_pz[i]; aPos[k + 3] = sz;
        if (p.mode === 2) {
          aAxis[k] = S_nx[i]; aAxis[k + 1] = S_ny[i]; aAxis[k + 2] = S_nz[i]; aAxis[k + 3] = S_str[i];
        } else {
          aAxis[k] = S_vx[i]; aAxis[k + 1] = S_vy[i]; aAxis[k + 2] = S_vz[i]; aAxis[k + 3] = S_str[i];
        }
        aCol[k] = r; aCol[k + 1] = g; aCol[k + 2] = b; aCol[k + 3] = al;
        aStyle[k] = S_rot[i]; aStyle[k + 1] = p.shape; aStyle[k + 2] = p.mode; aStyle[k + 3] = bl;
        aFx[k] = er; aFx[k + 1] = p.distort; aFx[k + 2] = p.edgeGlow; aFx[k + 3] = p.lit;
        aMeta[k] = u; aMeta[k + 1] = S_seed[i]; aMeta[k + 2] = p.softRange; aMeta[k + 3] = p.coreBoost;
      }
      spMesh.geometry.instanceCount = n;
      for (const k in GA) {
        const a = GA[k];
        a.clearUpdateRanges();
        a.addUpdateRange(0, n * 4);
        a.needsUpdate = true;
      }
    }
  }

  // 2. 3D Mesh Shards
  if (mshMesh) {
    const n = mshN;
    mshMesh.visible = n > 0;
    if (n > 0) {
      const mPos = MG.mPos.array, mScale = MG.mScale.array, mQuat = MG.mQuat.array, mCol = MG.mCol.array;
      for (let i = 0; i < n; i++) {
        const k = i * 4, p = M_prof[i], u = M_age[i] / M_life[i];
        const sMul = sampleLUT(p.sizeLUT, u);
        const al = M_al[i] * sampleLUT(p.alphaLUT, u);
        const em = sampleLUT(p.emissiveLUT, u);
        mPos[k] = M_px[i]; mPos[k + 1] = M_py[i]; mPos[k + 2] = M_pz[i]; mPos[k + 3] = M_sx[i] * sMul;
        mScale[k] = M_sy[i] * sMul; mScale[k + 1] = M_sz[i] * sMul; mScale[k + 2] = em; mScale[k + 3] = p.metallic;
        mQuat[k] = M_qx[i]; mQuat[k + 1] = M_qy[i]; mQuat[k + 2] = M_qz[i]; mQuat[k + 3] = M_qw[i];
        mCol[k] = sampleLUT(p.colR, u) * M_tr[i]; mCol[k + 1] = sampleLUT(p.colG, u) * M_tg[i]; mCol[k + 2] = sampleLUT(p.colB, u) * M_tb[i]; mCol[k + 3] = al;
      }
      mshMesh.geometry.instanceCount = n;
      for (const k in MG) {
        const a = MG[k];
        a.clearUpdateRanges();
        a.addUpdateRange(0, n * 4);
        a.needsUpdate = true;
      }
    }
  }
}

/* ---------------- per-frame update ---------------- */
export function update(dt) {
  if (!ready) return;
  const stepDt = Math.min(dt, 0.05);
  for (let i = effects.length - 1; i >= 0; i--) {
    const fx = effects[i];
    if (!fx.alive) { effects.splice(i, 1); continue; }
    // Sync anchored transform if bound to a body, object, or callback
    if (fx.anchor) {
      if (typeof fx.anchor === "function") fx.anchor(fx);
      else if (fx.anchor.x != null) { fx.x = fx.anchor.x; fx.y = fx.anchor.y; fx.z = fx.anchor.z; }
    }
    const dx = fx.x - fx.px, dy = fx.y - fx.py, dz = fx.z - fx.pz;
    const dist = Math.hypot(dx, dy, dz);
    if (stepDt > 1e-5) { fx.vx = dx / stepDt; fx.vy = dy / stepDt; fx.vz = dz / stepDt; }
    // Distance cull continuous emitters far from camera
    const camD = Math.hypot(fx.x - S.cam.x, fx.z - S.cam.z);
    const keep = camD < 140 ? stepEffect(fx, stepDt, dist) : (fx.loop && !fx.stopping);
    fx.px = fx.x; fx.py = fx.y; fx.pz = fx.z;
    fx.age += stepDt;
    if (!keep) { fx.alive = false; effects.splice(i, 1); }
  }
  stepParticles(stepDt, S.time, true);
  upload();
}
