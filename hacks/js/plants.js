/* plants.js — what has grown back.
 *
 * Nobody planted anything in the atrium (ART.md): the roof came down, light
 * and rain got in, a main burst, and plants followed the water. So nothing here
 * is placed by hand. How damp each spot is (its distance from the stream, the
 * pools and the main, off map.js) decides what lives there: reeds in the
 * shallows, rank grass on the banks, ferns and moss by the main, pioneer weeds
 * in the joints nearby, and dry floor left nearly bare but for the leaves the
 * wind has put in its corners. Ivy climbs out of damp corners and falls from the
 * broken tops of the walls; vines trail from whatever hangs overhead. It grows
 * in stands with bare ground between them, once, from a fixed seed, so everybody
 * sees the same garden.
 *
 * It must never matter in a fight. Nothing here is solid, so nothing may look
 * it: what grows on the floor stays below the knee, the few taller reeds stand
 * apart in the shallows, ivy lies flat on its wall and stops short of any edge
 * you could climb, and vines hang only above heads. Whatever is tall enough to
 * notice somebody behind (TALL) is drawn on every quality tier; only the small
 * stuff is thinned, so turning the graphics down shows you nobody new.
 *
 * The cards are one atlas of scanned plants (assets/plants). Three shapes — a
 * tuft, a patch, a hanging vine — instanced per quarter of the map, so all of it
 * is a dozen draws. The wind is longlight's flapping cloth taken further: a
 * gust that crosses the map, fixed at the root and freest at the tip, and tufts
 * that lean away from the feet that go through them. */

import * as THREE from "three";
import { S } from "./state.js";
import { mulberry32 } from "./util.js";
import { HALF, POOLS, STREAM, TORRENT, wetAt, perchWet } from "./map.js";
import { waterTime } from "./water.js";

const FEET = 8, TALL = 0.3, AW = 2048, AH = 1024;
const cell = (x, y, w, h) => [x / AW, 1 - (y + h) / AH, w / AW, h / AH];
const CELL = {
  lush: cell(0, 2, 512, 510), dry: cell(514, 2, 508, 510), reed: cell(1026, 2, 508, 510), weed: cell(1536, 2, 512, 510),
  ivy: cell(2, 514, 508, 508), vineA: cell(570, 514, 146, 508), vineB: cell(800, 514, 200, 508), shrub: cell(1026, 514, 508, 508),
  fern: cell(1538, 516, 508, 250), moss: cell(1538, 770, 250, 252), litter: cell(1796, 770, 250, 252),
  leaf: [cell(512, 512, 56, 56), cell(512, 568, 56, 56), cell(512, 624, 56, 56)]
};
// how much of the thinnable is drawn. Patches lie flat and are cheap, and a wall with a twelfth of its ivy looks diseased
const FRACTION = { low: 0.08, medium: 0.34, high: 1 }, FLAT = { low: 0.5, medium: 0.8, high: 1 };

/* ---------------------------------------------------------------
   The three shapes
   --------------------------------------------------------------- */
function shape(quads) {
  const pos = [], uv = [], nor = [], idx = [];
  for (const { at, normal, nx, ny } of quads) {
    const o = pos.length / 3;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const u = i / nx, v = j / ny; pos.push(...at(u, v)); nor.push(...normal(u, v)); uv.push(u, v); }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = o + j * (nx + 1) + i, b = a + nx + 1; idx.push(a, a + 1, b + 1, a, b + 1, b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
/* A tuft: three cards round a middle, each leaning out as it rises. Its normals point mostly up, so a clump is
   lit like the ground it stands on instead of like three boards. */
const tuft = () => shape([0, 1, 2].map((k) => {
  const a = k * Math.PI / 3 + 0.2, c = Math.cos(a), s = Math.sin(a), side = k % 2 ? 1 : -1;
  return { nx: 1, ny: 2, at: (u, v) => { const x = u - 0.5, out = side * (0.05 + v * v * 0.2); return [c * x - s * out, v, s * x + c * out]; }, normal: (u) => { const x = (u - 0.5) * 0.8; return [c * x - s * side * 0.3, 1, s * x + c * side * 0.3]; } };
}));
/* A patch: one card, barely domed, its middle standing off the surface and its rim on it. */
const patch = () => shape([{ nx: 2, ny: 2, at: (u, v) => [u - 0.5, v - 0.5, (1 - (2 * u - 1) ** 2) * (1 - (2 * v - 1) ** 2)], normal: (u, v) => [(u - 0.5) * 0.9, (v - 0.5) * 0.9 + 0.25, 1] }]);
/* A vine: two crossed cards hanging from the origin. */
const vine = () => shape([0, 1].map((k) => ({ nx: 1, ny: 3, at: (u, v) => (k ? [0, v - 1, u - 0.5] : [u - 0.5, v - 1, 0]), normal: () => [0, 0.45, 1] })));

/* ---------------------------------------------------------------
   The material
   --------------------------------------------------------------- */
const uniforms = { plantTime: waterTime, feet: { value: Array.from({ length: FEET }, () => new THREE.Vector4(0, -99, 0, 0)) }, sunAt: { value: new THREE.Vector3(0, 1, 0) } };
const VERT_HEAD = `
attribute vec4 aCell; attribute vec4 aLook;   // aLook: how freely it moves, its phase, how far it is drawn, how far it is pushed
uniform float plantTime; uniform vec4 feet[${FEET}]; varying vec2 vPlant;
`;
const VERT_BEGIN = `
#include <begin_vertex>
vec4 root = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
transformed *= 1.0 - smoothstep(aLook.z * 0.7, aLook.z, distance(root.xyz, cameraPosition));
`;
/* The bending is done in the world, after the instance has been placed: wind and boots do not care which way a tuft was turned. */
const VERT_PROJECT = `
vec4 plantAt = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
{
  float free = aLook.w < 0.0 ? 1.0 - uv.y : uv.y; free *= free;
  float gust = 0.5 + 0.5 * sin(plantTime * 0.55 - root.x * 0.09 - root.z * 0.06);
  float a = plantTime * 1.7 + aLook.y - root.x * 0.25, b = plantTime * 4.1 + aLook.y * 2.3 + uv.x * 1.5;
  float push = (sin(a) * 0.6 + 0.4) * (0.35 + gust) + sin(b) * 0.16;
  plantAt.xz += vec2(0.83, 0.55) * push * aLook.x * free;
  if (aLook.w > 0.0) for (int i = 0; i < ${FEET}; i++) {
    vec2 off = root.xz - feet[i].xz; float d = length(off);
    float k = feet[i].w * (1.0 - smoothstep(0.12, 0.75, d)) * step(abs(root.y - feet[i].y), 0.7) * free;
    plantAt.xz += off / max(d, 0.05) * k * aLook.w; plantAt.y -= k * aLook.w * 0.7;
  }
}
vPlant = aCell.xy + uv * aCell.zw;
vec4 mvPosition = viewMatrix * plantAt;
gl_Position = projectionMatrix * mvPosition;
`;
const FRAG_MAP = `
vec4 plantTex = texture2D(map, vPlant);
// far away the mipmaps average the gaps in: give back the leaf they took, then cut a clean edge one pixel wide
vec2 texel = max(abs(dFdx(vPlant)), abs(dFdy(vPlant))) * vec2(${AW}.0, ${AH}.0);
plantTex.a *= 1.0 + max(0.0, log2(max(max(texel.x, texel.y), 1.0))) * 0.2;
plantTex.a = clamp((plantTex.a - 0.45) / max(fwidth(plantTex.a), 0.0001) + 0.5, 0.0, 1.0);
diffuseColor *= plantTex;
`;
/* Against the sun a leaf glows: what the sun already gives it (shadow and all) is multiplied, and turned towards yellow. */
const FRAG_LIGHT = `
#include <lights_fragment_end>
{ vec3 sunV = normalize((viewMatrix * vec4(sunAt, 0.0)).xyz);
  float through = pow(max(dot(-normalize(vViewPosition), sunV), 0.0), 3.0);
  reflectedLight.directDiffuse *= mix(vec3(1.0), vec3(1.9, 1.9, 1.1), through); }
`;
function growing(mat, depth) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = VERT_HEAD + sh.vertexShader.replace("#include <begin_vertex>", VERT_BEGIN).replace("#include <project_vertex>", VERT_PROJECT)
      .replace("#include <worldpos_vertex>", "vec4 worldPosition = plantAt;");
    sh.fragmentShader = "varying vec2 vPlant; uniform vec3 sunAt;\n" + sh.fragmentShader.replace("#include <map_fragment>", FRAG_MAP)
      // both sides of a leaf are lit from above: never flip the normal for the back
      .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n" + (depth ? "" : "normal = normalize(vNormal);"))
      .replace("#include <lights_fragment_end>", FRAG_LIGHT);
  };
  mat.customProgramCacheKey = () => "plants";
  return mat;
}

/* ---------------------------------------------------------------
   Where things grow
   --------------------------------------------------------------- */
const G = 512, C = HALF * 2 / G, DG = 128;
function plan(W) {
  const solid = new Uint8Array(G * G), keep = new Uint8Array(G * G);
  const cellOf = (v) => Math.max(0, Math.min(G - 1, Math.floor((v + HALF) / C)));
  const mark = (a, x0, z0, x1, z1, test) => { for (let j = cellOf(z0); j <= cellOf(z1); j++) for (let i = cellOf(x0); i <= cellOf(x1); i++) if (!test || test((i + 0.5) * C - HALF, (j + 0.5) * C - HALF)) a[j * G + i] = 1; };
  const inBrush = (b, x, y, z) => { const p = b.planes; for (let k = 0; k < b.np; k++) if (p[k * 4] * x + p[k * 4 + 1] * y + p[k * 4 + 2] * z > p[k * 4 + 3]) return false; return true; };
  // a box fills its bounds: most brushes are one, and need no asking point by point
  const square = (b) => { if (b.np !== 6) return false; for (let k = 0; k < 6; k++) if (Math.max(Math.abs(b.planes[k * 4]), Math.abs(b.planes[k * 4 + 1]), Math.abs(b.planes[k * 4 + 2])) < 0.9999) return false; return true; };
  // moving things need clear ground: nothing grows close to what you slide, surf, ride or jump on, or where you appear
  const CLEAR = { pad: 1.3, surf: 0.7, ride: 1.2, bank: 0.7, slope: 0.5 };
  for (const b of W.brushes) {
    if (b.kind === "floor" || b.kind === "clip" || b.min[1] > 0.3) continue;
    mark(solid, b.min[0], b.min[2], b.max[0], b.max[2], square(b) ? null : (x, z) => inBrush(b, x, Math.max(0.1, b.min[1] + 0.01), z));
    const c = CLEAR[b.kind];
    if (c) mark(keep, b.min[0] - c, b.min[2] - c, b.max[0] + c, b.max[2] + c);
  }
  for (const s of W.spawns) mark(keep, s.x - 1.1, s.z - 1.1, s.x + 1.1, s.z + 1.1);
  const at = (a, x, z) => a[cellOf(z) * G + cellOf(x)] === 1;
  const list = W.brushes.filter((b) => b.kind !== "clip"), box = new Float32Array(list.length * 6);
  list.forEach((b, i) => box.set([...b.min, ...b.max], i * 6));
  const full = (x, y, z) => { for (let i = 0, o = 0; i < list.length; i++, o += 6) if (x > box[o] && x < box[o + 3] && y > box[o + 1] && y < box[o + 4] && z > box[o + 2] && z < box[o + 5] && inBrush(list[i], x, y, z)) return true; return false; };
  // how damp the air and the ground are: 1 at the water, a third of that five metres off, nothing across the hall
  const wet = [];
  for (const p of POOLS) for (let q = 0, x = p.x, z = p.z; q < 4; q++) { wet.push([x, z, Math.min(p.rx, p.rz)]); const t = x; x = -z; z = t; }
  for (const p of STREAM) wet.push(p);
  wet.push([TORRENT.perch.x, TORRENT.perch.z, 5], [TORRENT.chute.x1 + 6, TORRENT.chute.z, 4]);
  const damp = new Float32Array(DG * DG);
  for (let j = 0; j < DG; j++) for (let i = 0; i < DG; i++) { let d = 99; const x = i + 0.5 - HALF, z = j + 0.5 - HALF; for (const w of wet) d = Math.min(d, Math.hypot(x - w[0], z - w[1]) - w[2]); damp[j * DG + i] = Math.exp(-Math.max(0, d) / 4.5); }
  const dc = (v) => Math.max(0, Math.min(DG - 1, Math.floor(v + HALF)));
  return { solid: (x, z) => at(solid, x, z), keep: (x, z) => at(keep, x, z), full, damp: (x, z) => damp[dc(z) * DG + dc(x)] };
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), P = new THREE.Vector3(), V = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), N = new THREE.Vector3();
export function grow(W, hang) {
  const rnd = mulberry32(60417), A = plan(W), out = { tuft: [[], [], [], []], patch: [[], [], [], []], vine: [[], [], [], []] };
  const r = (a, b) => a + rnd() * (b - a), clamp = (v) => Math.max(0, Math.min(1, v));
  // 0..1: where growth has caught on, in stands a few metres across with clear ground between
  const stand = (x, z) => clamp(0.5 + 0.75 * Math.sin(x * 0.42 + Math.sin(z * 0.31) * 2) * Math.sin(z * 0.37 + Math.sin(x * 0.27 + 1) * 2) + 0.18 * Math.sin(x * 1.7 + z * 1.1));
  const add = (kind, x, y, z, q, sx, sy, sz, c, tint, look, tall) => {
    P.set(x, y, z); V.set(sx, sy, sz); M.compose(P, q, V);
    out[kind][(x > 0 ? 1 : 0) + (z > 0 ? 2 : 0)].push({ m: M.toArray(), c, tint, look, tall: tall ? 1 : 0, o: rnd() });
  };
  // a green for the wet, a straw for the dry, and everything between; never two alike
  const tint = (green) => { const l = r(0.55, 0.86), g = clamp(green + r(-0.2, 0.2)); return [l * (1.12 - 0.3 * g), l * (0.98 - 0.02 * g), l * (0.82 + 0.1 * g)]; };
  const plant = (x, y, z, c, w, h, green, far) => add("tuft", x, y - 0.01, z, Q.setFromAxisAngle(UP, r(0, 6.283)), w, h, w, c, tint(green), [h * 0.28, r(0, 6.283), far || (h > TALL ? 400 : 28 + h * 120), h], h > TALL);
  const lay = (x, y, z, c, size, far, tilt) => { Q.setFromAxisAngle(V.set(1, 0, 0), -Math.PI / 2); Q2.setFromAxisAngle(UP, r(0, 6.283)); Q.premultiply(Q2); if (tilt) Q.premultiply(Q2.setFromAxisAngle(Z, tilt)); add("patch", x, y, z, Q, size, size * r(0.8, 1.2), 0.012, c, c === CELL.moss ? tint(1).map((v) => v * 0.68) : tint(0.8), [0, 0, far, 0], false); };

  /* the water's edge: a coarse look for shores first, then closely where there is one */
  for (let cz = -HALF; cz < HALF; cz += 1.5) for (let cx = -HALF; cx < HALF; cx += 1.5) {
    if (wetAt(cx + 0.75, cz + 0.75) <= -0.98) continue;
    for (let k = 0; k < 54; k++) {
      const x = cx + rnd() * 1.5, z = cz + rnd() * 1.5, lush = stand(x * 1.25 + 9, z * 1.25);
      if (rnd() > lush * 1.6 + 0.06 || A.solid(x, z) || A.keep(x, z)) continue;
      const w = wetAt(x, z);
      if (w < -0.9 || w > 0.3) continue;
      const near = 1 - clamp(Math.abs(w + 0.12) / 0.75);
      if (w > 0.02) {
        // in the shallows only reeds, in stands with gaps you can see and walk through
        if (lush > 0.72 && w < 0.26 && rnd() < 0.05) plant(x, 0, z, CELL.reed, r(0.42, 0.58), r(0.5, 0.78), 0.75);
      } else if (rnd() < near * lush * 1.15) {
        const h = r(0.13, 0.3) * (0.55 + 0.45 * lush);
        plant(x, 0, z, CELL.lush, r(1.15, 1.7) * h + 0.08, h, 0.45 + 0.5 * near);
      } else if (lush > 0.6 && rnd() < 0.014 * near) plant(x, 0, z, CELL.weed, r(0.3, 0.42), r(0.3, 0.43), 0.8);
      else if (rnd() < 0.055 * near) lay(x, 0.014, z, CELL.moss, r(0.5, 1.2), 45);
    }
  }
  /* the feet of walls: green where the water is near, nearly bare where it is not; and what the wind leaves in corners */
  for (let j = 1; j < G - 1; j++) for (let i = 1; i < G - 1; i++) {
    const x = (i + 0.5) * C - HALF, z = (j + 0.5) * C - HALF;
    if (A.solid(x, z)) continue;
    const a = A.solid(x - C, z), b = A.solid(x + C, z), c = A.solid(x, z - C), d = A.solid(x, z + C);
    if (!(a || b || c || d) || A.keep(x, z) || wetAt(x, z) > 0) continue;
    const m = A.damp(x, z), g = stand(x, z) * (0.16 + 0.95 * m), corner = (a || b) && (c || d), px = x + r(-0.1, 0.1), pz = z + r(-0.1, 0.1);
    if (corner) {
      if (m > 0.2 && rnd() < 0.7) plant(px, 0, pz, rnd() < 0.5 ? CELL.shrub : CELL.weed, r(0.45, 0.6), r(0.34, 0.45), 0.35 + 0.4 * m);
      if (rnd() < 0.6) for (let k = 0; k < 3; k++) lay(x + (a ? 1 : -1) * r(0.1, 0.7), 0.015 + k * 0.004, z + (c ? 1 : -1) * r(0.1, 0.7), CELL.litter, r(0.6, 1.2), 60);
    }
    if (rnd() < g * 0.6) { const h = r(0.09, 0.27) * (0.6 + 0.5 * m); plant(px, 0, pz, rnd() < m + 0.1 ? CELL.lush : CELL.dry, h * 1.3 + 0.06, h, 0.15 + 0.6 * m); }
    else if (m > 0.25 && rnd() < g * 0.12) plant(px, 0, pz, rnd() < 0.3 ? CELL.fern : CELL.weed, r(0.3, 0.44), r(0.2, 0.36), 0.3 + 0.5 * m);
    if (m > 0.3 && rnd() < 0.13 * m) lay(px, 0.014, pz, CELL.moss, r(0.5, 1.2), 50);
  }
  /* the joints of the slabs: pioneers, ankle high at most, thinning out away from the water */
  for (let line = -HALF + 4; line < HALF; line += 4) for (let s = -HALF + 1; s < HALF - 1; s += 0.17) for (const flip of [0, 1]) {
    const x = flip ? s : line, z = flip ? line : s, m = A.damp(x, z);
    if (m < 0.05 && rnd() > 0.2) continue;
    const g = stand(x * 1.4 + 4, z * 1.4 - 7) * (0.06 + 0.9 * m);
    if (rnd() > g - 0.1 || A.solid(x, z) || A.keep(x, z) || wetAt(x, z) > 0) continue;
    const h = r(0.035, 0.11);
    plant(x + (flip ? 0 : r(-0.03, 0.03)), 0, z + (flip ? r(-0.03, 0.03) : 0), rnd() < 0.25 + m ? CELL.lush : CELL.dry, h * 1.7 + 0.03, h, 0.2 + 0.6 * m);
  }

  /* ivy: up out of damp corners, and down from the broken tops of the outer walls, in a few big colonies */
  const clearOf = (x, y, z) => {
    // the sector letters stay readable, the main keeps its rust and the culvert its mouth (all as painted by render.js and torrent.js)
    for (let q = 0, X = x, Zz = z; q < 4; q++) {
      if (Math.abs(X - 24) < 5.6 && Zz > 61 && y > 2.4 && y < 12.6) return false;
      if (Math.abs(Zz - 14) < 5.6 && X > 61 && y > 4.4 && y < 14.6) return false;
      const t = X; X = Zz; Zz = -t;
    }
    const T = TORRENT;
    if (Math.hypot(x - T.mouth[0], z - T.mouth[2]) < 3.6 && y > 6) return false;
    return !(Math.hypot(x - T.drain[0], z - T.drain[1]) < 2.4 && y < 3.6);
  };
  const leafOn = (f, ux, uz, x, y, z, size, top) => {
    const s = size * 0.42, n = f.n;
    for (const [du, dy] of [[-s, -s], [s, -s], [-s, s], [s, s]]) {
      const X = x + ux * du, Y = y + dy, Zz = z + uz * du;
      if (Y > top || (Y > 0.05 && A.full(X + n[0] * 0.12, Y, Zz + n[2] * 0.12)) || !A.full(X - n[0] * 0.1, Math.max(0.05, Y), Zz - n[2] * 0.1)) return;
    }
    if (!clearOf(x, y, z)) return;
    Q.setFromUnitVectors(Z, N.set(n[0], 0, n[2]).normalize()); Q.multiply(Q2.setFromAxisAngle(Z, r(-0.5, 0.5)));
    // structures.js stands its relief up to four centimetres off a face; the leaves lie on that
    const d = r(0.03, 0.045);
    add("patch", x + n[0] * d, y, z + n[2] * d, Q, size * (rnd() < 0.5 ? -1 : 1), size * r(0.9, 1.15), 0.04, CELL.ivy, tint(0.75), [0.022, r(0, 6.283), 400, 0], false);
  };
  for (const b of W.brushes) {
    const tallTrim = b.kind === "trim" && b.max[1] - b.min[1] > 8;
    if (!(b.kind === "wall" || b.kind === "block" || b.kind === "core" || tallTrim)) continue;
    const outer = b.max[1] > 17 && b.kind === "wall";
    for (const f of b.faces) {
      if (Math.abs(f.n[1]) > 0.05) continue;
      const vs = f.idx.map((i) => b.verts[i]), ux = -f.n[2], uz = f.n[0];
      const us = vs.map((v) => v[0] * ux + v[2] * uz), u0 = Math.min(...us), u1 = Math.max(...us), y1 = Math.max(...vs.map((v) => v[1])), y0 = Math.min(...vs.map((v) => v[1]));
      const off = f.n[0] * vs[0][0] + f.n[2] * vs[0][2], cx = f.n[0] * off, cz = f.n[2] * off;
      const top = outer ? y1 : y1 - 0.4;
      const dampAt = (u) => A.damp(cx + ux * u + f.n[0], cz + uz * u + f.n[2]);
      const colony = (mid, wide, high, down) => {
        // it starts where the wall comes out of whatever stands against it, be that the floor or the top of the perch
        let foot = y0;
        if (!down) while (foot < top - 1 && A.full(cx + ux * mid + f.n[0] * 0.3, foot + 0.1, cz + uz * mid + f.n[2] * 0.3)) foot += 0.5;
        const step = 0.7;
        for (let u = mid - wide / 2; u <= mid + wide / 2; u += step) {
          // a colony is ragged: a few runners go far, the rest stay close to where it started
          const e = 1 - Math.abs((u - mid) / (wide / 2 + 0.01)) ** 1.5, reach = high * e * (rnd() < 0.25 ? r(0.9, 1.35) : r(0.4, 0.85));
          for (let h = 0; h < reach; h += step) {
            const k = h / Math.max(reach, 0.1);
            if (rnd() < 0.04 + k * 0.4) continue;
            const U = u + r(-0.25, 0.25);
            leafOn(f, ux, uz, cx + ux * U, (down ? y1 - 0.5 - h : foot + 0.45 + h) + r(-0.2, 0.2), cz + uz * U, r(1.1, 1.7) * (1 - k * 0.35), top);
          }
        }
      };
      if (outer) {
        for (let u = u0 + r(3, 14); u < u1; u += r(14, 30)) colony(u, r(5, 11), r(3, 9), true);
        for (let u = u0 + r(0, 3); u < u1; u += r(4, 9)) { const m = dampAt(u); if (rnd() < m * 1.6) colony(u, r(4, 9), 3 + 8 * m * r(0.6, 1.1), false); }
      } else for (let u = u0 + r(0, 2.5); u < u1; u += r(3, 7)) { const m = dampAt(u); if (y0 < 0.1 && u1 - u0 > 0.9 && rnd() < m * 1.25) colony(u, Math.min(u1 - u0, r(2, 5.5)), y1 * r(0.6, 1.1), false); }
    }
    /* and along the tops of the outer walls, against the sky, dry grass and the odd shrub, in runs */
    if (outer) {
      const lx = b.max[0] - b.min[0], lz = b.max[2] - b.min[2], alongX = lx > lz, inner = alongX ? (b.min[2] > 0 ? b.min[2] : b.max[2]) : (b.min[0] > 0 ? b.min[0] : b.max[0]), back = Math.sign(inner);
      for (let s = 0.3; s < Math.max(lx, lz); s += r(0.16, 0.6)) {
        const along = (alongX ? b.min[0] : b.min[2]) + s, off = inner + back * r(0.1, 0.6), x = alongX ? along : off, z = alongX ? off : along;
        if (stand(x * 0.8, z * 0.8 + 20) < 0.55) continue;
        const bush = rnd() < 0.05, h = bush ? r(0.7, 1.4) : r(0.2, 0.55);
        plant(x, b.max[1], z, bush ? CELL.shrub : rnd() < 0.7 ? CELL.dry : CELL.lush, h * 1.15, h, bush ? 0.55 : 0.25, 400);
      }
    }
  }
  /* vines: over the sides of whatever hangs in the air, below its lip and well above anybody's head */
  const trail = (x, y, z, nx, nz, h) => {
    Q.setFromUnitVectors(Z, N.set(nx, 0, nz).normalize());
    add("vine", x, y, z, Q, r(0.32, 0.6), h, 0.18, rnd() < 0.5 ? CELL.vineA : CELL.vineB, tint(0.75), [h * 0.07, r(0, 6.283), 400, -1], true);
  };
  for (const b of W.brushes) {
    if (!["canopy", "bridge", "halo", "kite"].includes(b.kind) || b.max[1] - b.min[1] > 0.9 || b.min[1] < 5) continue;
    for (const f of b.faces) {
      if (Math.abs(f.n[1]) > 0.05) continue;
      const vs = f.idx.map((i) => b.verts[i]), a = vs[0], e = vs.find((v) => Math.abs(v[0] - a[0]) + Math.abs(v[2] - a[2]) > 0.3);
      if (!e) continue;
      const L = Math.hypot(e[0] - a[0], e[2] - a[2]), dx = (e[0] - a[0]) / L, dz = (e[2] - a[2]) / L, y = b.max[1] - 0.13;
      for (let s = r(0.1, 0.4); s < L - 0.15; s += r(0.16, 0.4)) {
        const x = a[0] + dx * s + f.n[0] * 0.06, z = a[2] + dz * s + f.n[2] * 0.06, g = stand(x * 1.6 + b.max[1], z * 1.6) + (b.kind === "bridge" ? 0.5 * A.damp(x, z) - 0.35 : b.kind === "halo" ? 0.05 : 0);
        if (g < 0.55) continue;
        const h = Math.min(r(0.7, 2.4) * (0.2 + g), y - 4.2);
        // nothing in front of a face: not on a ramp beside it, not on a deck under it
        if ([0.4, 1.2, 2.4].some((k) => A.full(x + f.n[0] * 0.3, y - h * 0.5 - k, z + f.n[2] * 0.3)) || A.full(x + f.n[0] * 0.15, y - 0.2, z + f.n[2] * 0.15)) continue;
        trail(x, y, z, f.n[0], f.n[2], h);
      }
    }
  }
  // and from anything else overhead that whoever built it says will bear them
  for (const p of hang || []) if (p[1] - (p[3] || 2) > 20) trail(p[0], p[1], p[2], Math.sin(p[0] * 9), Math.cos(p[2] * 7), p[3] || r(1.5, 4));

  /* round the burst main it is always wet: ferns and moss about the basin, down both sides of the chute, and at the drain */
  const B = TORRENT.perch, H = TORRENT.chute, slope = Math.atan2(H.y0 - H.y1, H.x0 - H.x1);
  for (let k = 0; k < 2600; k++) {
    const x = r(H.x0 + 0.4, 61.8), z = r(52, 61.8), w = perchWet(x, z);
    if (w > 0.12 || A.full(x, B.y + 0.2, z)) continue;
    if (!(perchWet(x + (B.x - x) * 0.22, z + (B.z - z) * 0.22) > 0)) continue;
    const wall = Math.max(x, z) > 60.4;
    if (rnd() < 0.07) lay(x, B.y + 0.015, z, CELL.moss, r(0.5, 1.3), 70);
    else if (rnd() < (wall ? 0.09 : 0.012)) plant(x, B.y, z, CELL.fern, r(0.55, 0.8), r(0.28, 0.4), 0.8);
    else if (rnd() < (wall ? 0.4 : 0.14)) { const h = r(0.08, 0.24); plant(x, B.y, z, CELL.lush, h * 1.4 + 0.06, h, 0.85); }
  }
  for (let x = H.x1 + 0.5; x < H.x0; x += 0.42) for (const s of [-1, 1]) {
    const z = H.z + s * (H.hw + r(0.12, 0.32)), y = (x - H.x1) / (H.x0 - H.x1) * H.y0;
    if (z < 61.7 && rnd() < 0.8) lay(x, y + 0.02, z, CELL.moss, r(0.4, 0.8), 70, slope);
  }
  for (const [cx, cz, R] of [[STREAM[0][0], STREAM[0][1], 2.2], [TORRENT.drain[0], TORRENT.drain[1] + 0.9, 2.8]]) for (let k = 0; k < 90; k++) {
    const x = cx + r(-R, R), z = cz + r(-R, R), w = wetAt(x, z);
    if (w > 0 || w < -0.95 || Math.abs(z) > 61.8 || A.solid(x, z) || A.keep(x, z)) continue;
    if (rnd() < 0.3) plant(x, 0, z, CELL.fern, r(0.5, 0.75), r(0.25, 0.38), 0.8); else if (rnd() < 0.4) lay(x, 0.015, z, CELL.moss, r(0.5, 1), 70);
  }
  return out;
}

/* ---------------------------------------------------------------
   Building, and every frame
   --------------------------------------------------------------- */
const meshes = [];
let tier = "high", shadow = false, mats = null, drift = null, group = null;
function build(scene, W, map, hang) {
  const lists = grow(W, hang), shapes = { tuft: tuft(), patch: patch(), vine: vine() };
  const common = { map, side: THREE.DoubleSide, alphaTest: 0.5 };
  mats = {
    full: growing(new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.86, metalness: 0, envMapIntensity: 0.35 }, common))),
    cheap: growing(new THREE.MeshLambertMaterial(common)),
    depth: growing(new THREE.MeshDepthMaterial(Object.assign({ depthPacking: THREE.RGBADepthPacking }, common)), true)
  };
  group = new THREE.Group();
  const color = new THREE.Color();
  for (const kind in lists) lists[kind].forEach((list) => {
    if (!list.length) return;
    // the ones that may never be thinned out come first; the rest in no order, so that any share of them is an even one
    list.sort((a, b) => b.tall - a.tall || a.o - b.o);
    const n = list.length, g = shapes[kind].clone(), cells = new Float32Array(n * 4), looks = new Float32Array(n * 4);
    const mesh = new THREE.InstancedMesh(g, mats.full, n);
    list.forEach((it, i) => { mesh.instanceMatrix.array.set(it.m, i * 16); cells.set(it.c, i * 4); looks.set(it.look, i * 4); mesh.setColorAt(i, color.setRGB(it.tint[0], it.tint[1], it.tint[2])); });
    g.setAttribute("aCell", new THREE.InstancedBufferAttribute(cells, 4));
    g.setAttribute("aLook", new THREE.InstancedBufferAttribute(looks, 4));
    mesh.computeBoundingSphere();
    mesh.receiveShadow = true;
    // only the vines cast: their shadows move on the floor under a slab, and there are few of them
    mesh.customDepthMaterial = kind === "vine" ? mats.depth : undefined;
    mesh.userData = { kind, tall: list.reduce((t, it) => t + it.tall, 0), all: n };
    group.add(mesh); meshes.push(mesh);
  });
  // leaves riding the stream: a handful, moved from here because there are only ever a handful
  const D = 34, g = shapes.patch.clone(), cells = new Float32Array(D * 4), looks = new Float32Array(D * 4), rnd = mulberry32(5);
  const mesh = new THREE.InstancedMesh(g, mats.full, D);
  for (let i = 0; i < D; i++) { cells.set(CELL.leaf[i % 3], i * 4); looks.set([0, 0, 40, 0], i * 4); const l = 0.7 + rnd() * 0.4; mesh.setColorAt(i, color.setRGB(l, l, l)); }
  g.setAttribute("aCell", new THREE.InstancedBufferAttribute(cells, 4)); g.setAttribute("aLook", new THREE.InstancedBufferAttribute(looks, 4));
  mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.renderOrder = 3; mesh.userData = { kind: "drift", tall: 0, all: D };
  const run = [0];
  for (let i = 1; i < STREAM.length; i++) run.push(run[i - 1] + Math.hypot(STREAM[i][0] - STREAM[i - 1][0], STREAM[i][1] - STREAM[i - 1][1]));
  drift = { mesh, run, leaves: Array.from({ length: D }, () => ({ s: rnd() * run[run.length - 1], v: 0.55 + rnd() * 0.5, off: (rnd() - 0.5) * 1.1, spin: (rnd() - 0.5) * 0.9, size: 0.09 + rnd() * 0.07 })) };
  group.add(mesh); meshes.push(mesh);
  scene.add(group);
  apply();
}
function apply() {
  if (!mats) return;
  for (const m of meshes) {
    const u = m.userData;
    m.material = tier === "low" ? mats.cheap : mats.full;
    m.castShadow = shadow && u.kind === "vine";
    m.count = u.kind === "drift" ? (tier === "low" ? 0 : u.all) : u.tall + Math.round((u.all - u.tall) * (u.kind === "patch" ? FLAT : FRACTION)[tier]);
    m.visible = m.count > 0;
  }
}

/** Start the garden: it grows in the background once its one picture has arrived, or not at all if it never does.
    o.sunDir is where the sun is; o.hang, if there is one, lists [x, y, z, length] for vines from things overhead. */
export function initPlants(scene, W, o) {
  o = o || {};
  if (o.sunDir) uniforms.sunAt.value.copy(o.sunDir);
  if (group || typeof document === "undefined") return;
  new THREE.TextureLoader().load("assets/plants/plants.webp", (t) => {
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const t0 = performance.now();
    try { build(scene, W, t, o.hang); buildMs = performance.now() - t0; } catch (e) { console.warn("plants:", e); }
  }, undefined, () => { /* offline before the first install finished: a bare hall, as it was */ });
}
export function plantsTier(t, shadows) { tier = FRACTION[t] ? t : "high"; shadow = !!shadows; apply(); }
/** What is drawn, for tests: instances, and triangles if every quarter were in view. */
export const plantCount = () => meshes.reduce((t, m) => { if (m.visible) { t.instances += m.count; t.triangles += m.count * m.geometry.index.count / 3; t.draws++; t[m.userData.kind] = (t[m.userData.kind] || 0) + m.count; } return t; }, { instances: 0, triangles: 0, draws: 0 });

let seg = 0, buildMs = 0;
export const plantBuildMs = () => buildMs;
export function updatePlants(dt, camera) {
  if (!mats) return;
  // whose boots are in the grass: players near the camera, eight at most
  const feet = uniforms.feet.value;
  let n = 0;
  if (S.mode === "play") for (const a of S.actors) {
    if (n >= FEET) break;
    const b = a.body, dx = b.x - camera.position.x, dz = b.z - camera.position.z;
    if (!a.alive || dx * dx + dz * dz > 900) continue;
    feet[n++].set(b.x, b.y, b.z, b.onGround ? 1 : 0);
  }
  while (n < FEET) feet[n++].w = 0;
  if (!drift.mesh.visible) return;
  const R = drift.run, end = R[R.length - 1];
  for (let i = 0; i < drift.leaves.length; i++) {
    const l = drift.leaves[i];
    l.s += l.v * dt; if (l.s >= end) l.s -= end;
    while (seg > 0 && R[seg] > l.s) seg--;
    while (seg < R.length - 2 && R[seg + 1] <= l.s) seg++;
    const a = STREAM[seg], b = STREAM[seg + 1], k = (l.s - R[seg]) / (R[seg + 1] - R[seg]), dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
    const w = (a[2] + (b[2] - a[2]) * k) * 0.55 * (l.off + 0.35 * Math.sin(l.s * 0.7 + i)), size = l.size * Math.min(1, l.s, end - l.s);
    Q.setFromAxisAngle(V.set(1, 0, 0), -Math.PI / 2); Q.premultiply(Q2.setFromAxisAngle(UP, i + l.s * l.spin));
    P.set(a[0] + dx * k - dz / L * w, 0.056, a[1] + dz * k + dx / L * w);
    drift.mesh.setMatrixAt(i, M.compose(P, Q, V.set(size, size, 0.008)));
  }
  drift.mesh.instanceMatrix.needsUpdate = true;
}
