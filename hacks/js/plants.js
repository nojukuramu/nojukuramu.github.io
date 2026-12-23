/* plants.js — what has grown back.
 *
 * Nobody planted anything in the atrium (ART.md): the roof came down, light
 * and rain got in, a main burst, and plants followed the water. Where each one
 * stands is garden.js's, worked out from the map by how damp a spot is; this
 * draws them.
 *
 * It must never matter in a fight. Nothing here is solid, so nothing may look
 * it: what grows on the floor stays below the knee, the few taller reeds stand
 * apart in the shallows, ivy lies flat on its wall and stops short of any edge
 * you could climb, and vines hang only above heads. Whatever is tall enough to
 * notice somebody behind (garden.js: TALL) is drawn on every quality tier; only the small
 * stuff is thinned, so turning the graphics down shows you nobody new.
 *
 * The cards are one atlas of scanned plants (assets/plants). Three shapes — a
 * tuft, a patch, a hanging vine — instanced per quarter of the map, so all of it
 * is a dozen draws. The wind is longlight's flapping cloth taken further: a
 * gust that crosses the map, fixed at the root and freest at the tip, and tufts
 * that lean away from the feet that go through them. */

import * as THREE from "three";
import { begin } from "./progress.js";
import { S } from "./state.js";
import { mulberry32 } from "./util.js";
import { STREAM } from "./map.js";
import { grow, tuftPoint, CELL, AW, AH } from "./garden.js";
import { waterTime } from "./water.js";

const FEET = 8;
// how much of the thinnable is drawn. Patches lie flat and are cheap, and a wall with half its ivy looks diseased
const FRACTION = { low: 0.08, medium: 0.34, high: 1 }, FLAT = { low: 0.75, medium: 1, high: 1 };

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
  return { nx: 1, ny: 2, at: (u, v) => tuftPoint(k, u - 0.5, v), normal: (u) => { const x = (u - 0.5) * 0.8; return [c * x - s * side * 0.3, 1, s * x + c * side * 0.3]; } };
}));
/* A patch: one card, barely domed, its middle standing off the surface and its rim on it. */
const patch = () => shape([{ nx: 2, ny: 2, at: (u, v) => [u - 0.5, v - 0.5, (1 - (2 * u - 1) ** 2) * (1 - (2 * v - 1) ** 2)], normal: (u, v) => [(u - 0.5) * 0.9, (v - 0.5) * 0.9 + 0.25, 1] }]);
/* A vine: two crossed cards hanging from the origin, all of it on the outer side of what it hangs from. */
const vine = () => shape([0, 1].map((k) => ({ nx: 1, ny: 3, at: (u, v) => (k ? [0, v - 1, u] : [u - 0.5, v - 1, 0.35]), normal: () => [0, 0.45, 1] })));

/* ---------------------------------------------------------------
   The material
   --------------------------------------------------------------- */
const uniforms = { plantTime: waterTime, feet: { value: Array.from({ length: FEET }, () => new THREE.Vector4(0, -99, 0, 0)) }, sunAt: { value: new THREE.Vector3(0, 1, 0) } };
const VERT_HEAD = `
attribute vec4 aCell; attribute vec4 aLook;   // aLook: how freely it moves, its phase, how far it is drawn, how far it is pushed
uniform float plantTime; uniform vec4 feet[${FEET}]; varying vec2 vPlant; varying float vSoft;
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
  float free = aLook.w < -0.5 ? 1.0 - uv.y : uv.y; free *= free;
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
vPlant = aCell.xy + uv * aCell.zw; vSoft = step(aLook.w, -1.5);
vec4 mvPosition = viewMatrix * plantAt;
gl_Position = projectionMatrix * mvPosition;
`;
const FRAG_MAP = `
vec4 plantTex = texture2D(map, vPlant);
// far away the mipmaps average the gaps in: give back the leaf they took, then cut a clean edge one pixel wide
vec2 texel = max(abs(dFdx(vPlant)), abs(dFdy(vPlant))) * vec2(${AW}.0, ${AH}.0);
plantTex.a *= 1.0 + max(0.0, log2(max(max(texel.x, texel.y), 1.0))) * 0.2;
float leafA = clamp((plantTex.a - 0.45) / max(fwidth(plantTex.a), 0.0001) + 0.5, 0.0, 1.0);
// moss has no edge to cut: it thins out in a stipple instead
float stipple = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
plantTex.a = vSoft > 0.5 ? step(stipple * 0.94 + 0.03, plantTex.a) : leafA;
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
    sh.fragmentShader = "varying vec2 vPlant; varying float vSoft; uniform vec3 sunAt;\n" + sh.fragmentShader.replace("#include <map_fragment>", FRAG_MAP)
      // both sides of a leaf are lit from above: never flip the normal for the back
      .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n" + (depth ? "" : "normal = normalize(vNormal);"))
      .replace("#include <lights_fragment_end>", FRAG_LIGHT);
  };
  mat.customProgramCacheKey = () => "plants";
  return mat;
}

/* ---------------------------------------------------------------
   Building, and every frame
   --------------------------------------------------------------- */
const meshes = [];
let tier = "high", shadow = false, mats = null, drift = null, group = null;
function build(scene, W, map, o) {
  const lists = grow(W, o.hang, o.buckets), shapes = { tuft: tuft(), patch: patch(), vine: vine() };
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
    o.sunDir is where the sun is; o.hang, if there is one, lists [x, y, z, length] for vines from things
    overhead; o.buckets is what structures.js built, which the ivy lies on. */
export function initPlants(scene, W, o) {
  o = o || {};
  if (o.sunDir) uniforms.sunAt.value.copy(o.sunDir);
  if (group || typeof document === "undefined") return;
  const job = begin("loading plants", "plants.webp");
  new THREE.TextureLoader().load("assets/plants/plants.webp", (t) => {
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const t0 = performance.now();
    try { build(scene, W, t, o); buildMs = performance.now() - t0; } catch (e) { console.warn("plants:", e); }
    job.done();
  }, undefined, () => { job.fail(); /* offline before the first install finished: a bare hall, as it was */ });
}
export function plantsTier(t, shadows) { tier = FRACTION[t] ? t : "high"; shadow = !!shadows; apply(); }
/** What is drawn, for tests: instances, and triangles if every quarter were in view. */
export const plantCount = () => meshes.reduce((t, m) => { if (m.visible) { t.instances += m.count; t.triangles += m.count * m.geometry.index.count / 3; t.draws++; t[m.userData.kind] = (t[m.userData.kind] || 0) + m.count; } return t; }, { instances: 0, triangles: 0, draws: 0 });

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), P = new THREE.Vector3(), V = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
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
