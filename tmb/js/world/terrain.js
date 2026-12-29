/* terrain.js — the ground you see and the ground you stand on.
 *
 * Three sizes of it at once: chunks of 64 m round you, tiles of 256 m to the edge of the view, and the whole
 * continent as one coarse sheet behind them, so from any hill you see the real mountains and the real sea.
 * A smaller size punches its own square out of the larger one (paint.js, clip) only when every piece of that
 * square has arrived, so nothing flickers and nothing is ever missing. The pieces of a new ring, and all that grows on them, are kept out of the
 * picture until then too, and come into it together (cull.js, group). What the worker made of a place is kept for a while after you leave it.
 *
 * Near heights also go into a texture that wraps round the world, two metres to a pixel: the grass grows out
 * of it and the water knows its own depth from it, with nothing moved by the processor. */

import * as THREE from "three";
import { scene, renderer, Q, viewFar, send, PHONE } from "../gfx.js"; import { setGround, topIn } from "../cull.js";
import { paint, U } from "../paint.js";
import { JOBS, NEAR_N, MID, MID_N, FAR_N } from "./tiles.js";
import { CHUNK, height as trueHeight, places } from "./geo.js";
import { emit, on } from "../state.js";

/* ---------------- the helper ---------------- */
let worker = null, waiting = new Map(), jobId = 1, failed = false;
const slow = [];
function hire() {
  try {
    worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
    worker.onmessage = (e) => { const d = e.data; if (d.ready) return; const fn = waiting.get(d.id); waiting.delete(d.id); if (fn) fn.done(d.r); };
    worker.onerror = () => { failed = true; for (const [, w] of waiting) slow.push(w); waiting.clear(); };
  } catch (e) { failed = true; }
}
function ask(job, a, b, done) { const w = { job, a, b, done }; if (failed || !worker) { slow.push(w); return; } const id = jobId++; waiting.set(id, w); worker.postMessage({ id, job, a, b }); }
/** For other sums that would hold a frame up (JOBS, tiles.js): fn(result), later. */
export const errand = ask;
const pending = () => waiting.size + slow.length + come.length - early;
/* What the worker has made and nobody is standing on: country just left, and country about to be shown (fetch). Oldest out first. */
const kept = new Map(), coming = new Map(), wish = [], KEEP = PHONE ? 150 : 420; let early = 0; const keyOf = (job, i, j) => job + i + "," + j;
function keep(job, i, j, r) { const k = keyOf(job, i, j); kept.delete(k); kept.set(k, r); for (const o of kept.keys()) { if (kept.size <= KEEP) break; kept.delete(o); } }
/** A piece for whoever stands here: out of the cupboard if it is there, off the bench if it is being made already. */
function bring(job, i, j, done) { const k = keyOf(job, i, j), r = kept.get(k), c = coming.get(k); if (r) { kept.delete(k); done(r); } else if (c) { if (!c.done) early--; c.done = done; } else ask(job, i, j, done); }
/** Have the country round here made ready while the worker has nothing better to do. */
export function fetch(x, z) {
  wish.length = 0; if (failed) return; const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK), tx = Math.floor(x / MID), tz = Math.floor(z / MID), far = Math.min(midR, 3); for (let j = -radius; j <= radius; j++) for (let i = -radius; i <= radius; i++) wish.push([i * i + j * j, "near", cx + i, cz + j]); for (let j = -far; j <= far; j++) for (let i = -far; i <= far; i++) wish.push([(i * i + j * j) * 9, "mid", tx + i, tz + j]); wish.sort((a, b) => a[0] - b[0]);
}
function errands() { while (wish.length && waiting.size < 3 && !failed) { const [, job, i, j] = wish.shift(), k = keyOf(job, i, j); if ((job === "near" ? near : mid).has(nKey(i, j)) || coming.has(k)) continue; if (kept.has(k)) { keep(job, i, j, kept.get(k)); continue; } const c = { done: null }; coming.set(k, c); early++; ask(job, i, j, (r) => { coming.delete(k); if (c.done) c.done(r); else { early--; keep(job, i, j, r); } }); } }
export const fetching = () => wish.length + early;

/* ---------------- shared pieces ---------------- */
function gridIndex(m) { const ix = m * m > 65535 ? new Uint32Array((m - 1) * (m - 1) * 6) : new Uint16Array((m - 1) * (m - 1) * 6); let k = 0; for (let j = 0; j < m - 1; j++) for (let i = 0; i < m - 1; i++) { const a = j * m + i, b = a + 1, c = a + m, d = c + 1; ix[k++] = a; ix[k++] = c; ix[k++] = b; ix[k++] = b; ix[k++] = c; ix[k++] = d; } return new THREE.BufferAttribute(ix, 1); }
/** The same grid with every other row and column left out, its rim kept: a far tile for a quarter of the triangles. */
function thinIndex(m) { const at = [0]; for (let i = 1; i < m - 1; i += 2) at.push(i); if (at[at.length - 1] !== m - 2) at.push(m - 2); at.push(m - 1); const ix = []; for (let j = 0; j < at.length - 1; j++) for (let i = 0; i < at.length - 1; i++) { const a = at[j] * m + at[i], b = at[j] * m + at[i + 1], c = at[j + 1] * m + at[i], d = at[j + 1] * m + at[i + 1]; ix.push(a, c, b, b, c, d); } return new THREE.BufferAttribute(new Uint16Array(ix), 1); }
/* The surfaces, laid by how much of each the ground says there is, and traded by how high each stands: grass gives way in
   tufts, cobbles keep their joints, a road is worn at its edges. Grass is laid twice, at two sizes and turned, and the two
   traded by a slow noise, or the eye finds the tile. Cliffs take their beds from the side, never stretched, in bands of
   colour. In a town the paving is laid the way a street is: courses of setts from wall to wall, turned with the street and bent round
   with the lanes that go round, ruts along a village road, and flags in the square. `A` is across the street and `B` along it, `sp`
   where that puts a point; there is no more to look up for it, only a few sums. Past a few hundred metres it is one look from overhead: nobody can see the rest, and it is most of the screen. */
const LAND = `
  #ifdef SIMPLE
  #define FARLOOK 130.0
  #else
  #define FARLOOK 340.0
  #endif
  { vec4 q = vSplat; vec2 q2 = vSplat2; float dd = length(vWorld - cameraPosition), kk = 1.0 - smoothstep(60.0, 420.0, dd), big = vn(vWorld.xz * 0.045); vec3 upN = vec3(0.0, 1.0, 0.0), c = vec3(1.0);
  float patchy = vn(vWorld.xz * 0.011 + 3.0) * 0.6 + vn(vWorld.xz * 0.031) * 0.4;
  vec2 face = vec2(dot(vWorld.xz, vec2(0.8, 0.6)) + 0.35 * dot(vWorld.xz, vec2(-0.6, 0.8)), vWorld.y * 1.5); float weathered = q.y > 0.2 ? (0.6 + 0.46 * vn(face * 0.034 + 17.0) + 0.28 * vn(face * 0.11 + 5.0)) * (1.0 - 0.3 * smoothstep(0.52, 0.82, vn(vec2(face.x * 0.13, face.y * 0.009 + 3.0)))) * (1.0 - 0.2 * smoothstep(0.55, 0.75, vn(vec2(vWorld.y * 0.06 + face.x * 0.004, 8.0)))) : 1.0; // washes as wide as a house over bare rock, which is what the tile is not allowed to have
  if (dd > FARLOOK) { float rock = smoothstep(0.3, 0.6, q.y); c = rock > 0.5 ? mix(lay(3.0, vWorld * 0.6, tdx * 0.6, tdy * 0.6, wn, 0.0) * weathered, vec3(0.62, 0.95, 0.42), smoothstep(0.55, 0.78, wn.y) * 0.5 * (1.0 - smoothstep(104.0, 120.0, vWorld.y))) : layFar(q2.y > 0.5 ? 6.0 : q.w > 0.5 ? 5.0 : q.z > 0.5 ? 4.0 : 0.0, vWorld, tdx, tdy); }
  else {
    float fine = vn(vWorld.xz * 1.9), fray = (fine - 0.5) * 0.5 + (vn(vWorld.xz * 6.3) - 0.5) * 0.24; vec3 rp = vec3(vWorld.x * 0.8 - vWorld.z * 0.6, vWorld.y, vWorld.x * 0.6 + vWorld.z * 0.8) * 0.37, rx = vec3(tdx.x * 0.8 - tdx.z * 0.6, tdx.y, tdx.x * 0.6 + tdx.z * 0.8) * 0.37, ry = vec3(tdy.x * 0.8 - tdy.z * 0.6, tdy.y, tdy.x * 0.6 + tdy.z * 0.8) * 0.37;
    float rock = smoothstep(0.36, 0.58, q.y + fray), road = smoothstep(0.32, 0.6, q.w + fray * 1.3), sand = smoothstep(0.3, 0.7, q.z + fray), soil = smoothstep(0.35, 0.75, q.x + fray), town = smoothstep(0.4, 0.55, q2.x + fray * 0.8), snow = smoothstep(0.3, 0.7, q2.y + fray);
    /* Snow has an edge. It lay by the corners of the ground, two metres apart, and faded into the rock like breath on glass; so high up it is asked here which it is, point by point: on whatever is level enough to
       hold it, every ledge of a face included, and between them the bare rock, dark. */
    float cold = smoothstep(116.0, 134.0, vWorld.y + (big - 0.5) * 16.0); if (max(cold, q2.y) > 0.01) { float off_ = smoothstep(50.0, 260.0, dd), fr = fray * (1.0 - off_) + (big - 0.5) * 0.3 * off_, sf = 0.05 + 0.09 * off_; /* from far off the fine of it is smaller than a dot, and only glitters */ float lies = max(smoothstep(0.5 - sf, 0.5 + sf, q2.y + fr * 1.2), cold * smoothstep(0.64 - sf, 0.64 + sf, wn.y + fr * 0.35)); lies = min(lies, smoothstep(0.42, 0.52, wn.y + fr * 0.2)); snow = mix(snow, lies, max(cold, step(0.3, q2.y)));
      float bare = max(cold, smoothstep(0.02, 0.3, q2.y)); diffuseColor.rgb = mix(diffuseColor.rgb, mix(min(diffuseColor.rgb, vec3(0.23, 0.21, 0.205)), vec3(0.82, 0.87, 0.95) * mix(vec3(0.9, 0.95, 1.03), vec3(1.03, 1.02, 1.0), fine), snow), bare); }
    vec2 A = vec2(1.0, 0.0), B = vec2(0.0, 1.0), sp = vWorld.xz; float flags = -1.0;
    if (uTown.w > 0.5 && max(road, q2.x) > 0.01) { vec2 o = vWorld.xz - uTown.xy; float d = length(o); if (d + fray * 4.0 < uTown.z) {
      town = smoothstep(0.4, 0.55, q2.x + fray * 0.3); flags = 0.0; B = uTownW[0].xy; bool round_ = d > uTownR.w && uTownR.w > 0.0; if (!round_) flags = step(0.0, uTownR.w);
      else for (int i = 0; i < 6; i++) { vec4 w = uTownW[i]; if (float(i) < uTown.w && dot(o, w.xy) > 0.0 && abs(o.x * w.y - o.y * w.x) < w.z) { B = w.xy; round_ = false; break; } }
      if (round_) { A = o / d; B = vec2(-A.y, A.x); float R = d < (uTownR.x + uTownR.y) * 0.5 ? uTownR.x : d < (uTownR.y + uTownR.z) * 0.5 ? uTownR.y : uTownR.z; sp = vec2(d, atan(o.y, o.x) * floor(R / 7.95775 + 0.5) * 7.95775); } /* a turn of the ring is a whole number of tiles, or there is a seam in it */
      else { A = vec2(B.y, -B.x); sp = vec2(dot(o, A), dot(o, B)); } } }
    vec3 sw = vec3(sp.x, vWorld.y, sp.y), sx = vec3(dot(tdx.xz, A), tdx.y, dot(tdx.xz, B)), sy = vec3(dot(tdy.xz, A), tdy.y, dot(tdy.xz, B));
    #define TURN(U, V) { vec2 e_ = bump.xz - b0.xz; bump.xz = b0.xz + U * e_.x + V * e_.y; }
    rock *= 1.0 - snow * cold; rock *= 1.0 - smoothstep(0.62, 0.8, wn.y + fray * 0.3) * 0.85 * (1.0 - snow); // turf holds on where the slope lets it
    if (rock < 0.99) { float two = smoothstep(0.35, 0.65, big);
      #ifdef SIMPLE
      two = step(0.5, big);
      #endif
      if (two < 0.99) c = lay(0.0, vWorld, tdx, tdy, upN, 0.5); if (two > 0.01) OVER(lay(0.0, rp, rx, ry, upN, 0.35), two); vec3 g = c;
      if (soil > 0.01) OVER(lay(18.0, vWorld, tdx, tdy, upN, 0.6), soil); if (sand > 0.01) OVER(lay(4.0, vWorld, tdx, tdy, upN, 0.6), sand);
      if (road > 0.01) { vec4 s0 = stuff; vec3 b0 = bump, r = lay(5.0, sw.zyx, sx.zyx, sy.zyx, upN, 0.8); TURN(B, A) stuff = mix(s0, stuff, road); bump = mix(b0, bump, road); float ruts = smoothstep(0.75, 0.95, q.w) * 0.12; c = mix(c, r * (1.0 - ruts * vn(vWorld.xz * 0.7)), smoothstep(0.25, 0.75, road + (dot(r, vec3(0.33)) - dot(g, vec3(0.33))) * 0.35)); float lip = road * (1.0 - road) * 4.0;
        #ifndef SIMPLE
        if (dd < 45.0) { float verge = smoothstep(0.02, 0.12, q.w) * smoothstep(0.62, 0.3, q.w); if (verge > 0.05) for (int k = 0; k < 2; k++) { vec2 pp = (vWorld.xz + float(k) * 3.7) * (k == 0 ? 3.1 : 5.3), ci = floor(pp), cf = pp - ci - 0.5; float r1 = h21(ci), r2 = h21(ci + 31.7); if (r1 > 0.3 * verge + 0.02) continue; vec2 off = cf - (vec2(r2, fract(r1 * 57.0)) - 0.5) * 0.45; float rad = 0.13 + 0.17 * r2, sq = 1.0 + 0.5 * fract(r2 * 9.0), in_ = length(off * vec2(1.0, sq)), sh = length((off - vec2(0.05, 0.07)) * vec2(1.0, sq)); // stones that feet have put to the side
          c *= mix(0.62, 1.0, smoothstep(rad * 0.8, rad * 1.25, sh)); if (in_ < rad) c = (vec3(0.25, 0.25, 0.27) + 0.1 * r2) * (0.8 + 0.4 * smoothstep(rad * 0.5, -rad * 0.5, off.y + off.x)) / max(diffuseColor.rgb, vec3(0.02)); /* stone's own colour, and not the grass's */ } }
        #endif
        c *= mix(vec3(1.0), vec3(0.8, 0.79, 0.84), lip * lip * 0.75); } // turf stands a finger higher than a path, and its shade falls along the edge
      if (town > 0.01) { float pv = flags < -0.5 ? smoothstep(0.56, 0.6, patchy + fray * 0.15) : flags; vec4 s0 = stuff; vec3 b0 = bump; vec3 t = pv < 0.99 ? lay(7.0, sw, sx, sy, upN, 1.0) : vec3(1.0); if (pv > 0.01) { vec4 s1 = stuff; vec3 b1 = bump; t = mix(t, lay(23.0, sw, sx, sy, upN, 1.0), pv); stuff = mix(s1, stuff, pv); bump = mix(b1, bump, pv); } TURN(A, B) stuff = mix(s0, stuff, town); bump = mix(b0, bump, town); float dirt = smoothstep(0.55, 0.85, fine * 0.35 + big * 0.7); float join = pv * (1.0 - pv) * 4.0; t *= 1.0 - join * 0.35; /* a kerb between two sorts of paving */ t *= 0.93 + 0.14 * smoothstep(0.35, 0.65, vn(vWorld.xz * 0.13 + 21.0)); c = mix(c, mix(t, t * vec3(0.86, 0.82, 0.76), dirt), town); }
      if (snow > 0.01) OVER(lay(6.0, vWorld, tdx, tdy, upN, 0.5), snow); }
    if (rock > 0.01) { vec4 s0 = stuff; vec3 b0 = bump, cl = lay(3.0, vWorld, tdx, tdy, wn, 1.2) * mix(vec3(1.0), lay(2.0, vWorld * 0.31, tdx * 0.31, tdy * 0.31, wn, 0.8), 0.75); float band = vn(vec2(vWorld.y * 0.34 + big * 2.0, 3.0)) * 0.7 + vn(vec2(vWorld.y * 1.3, 9.0)) * 0.3; cl *= mix(vec3(0.8, 0.84, 0.95), vec3(1.2, 1.06, 0.9), band) * weathered; cl = mix(cl, vec3(0.5, 0.85, 0.3) * dot(cl, vec3(0.4)), smoothstep(0.45, 0.75, wn.y + fray * 0.5) * 0.55 * (1.0 - q2.y) * (1.0 - cold)); c = mix(c, cl, rock); stuff = mix(s0, stuff, rock); bump = mix(b0, bump, rock); }
  }
  diffuseColor.rgb *= mix(mix(vec3(1.0), c, 0.4), c, kk) * (0.9 + 0.2 * big); diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.84, 0.97, 1.0), vec3(1.14, 1.05, 0.84), smoothstep(0.3, 0.7, patchy)), (1.0 - q.y) * (1.0 - q2.x) * (1.0 - q2.y));
  if (uWindWave.w > 0.005 && dd < 560.0) {
    float gm = clamp(1.0 - max(max(q.x, q.y), max(max(q.z, q.w), max(q2.x, q2.y))) * 1.4, 0.0, 1.0) * smoothstep(0.62, 0.86, wn.y) * (1.0 - uWhite * 0.85) * smoothstep(8.0, 34.0, dd) * (1.0 - smoothstep(260.0, 560.0, dd));
    if (gm > 0.01) {
      vec2 wd = uWindWave.xy; float wp = dot(vWorld.xz, wd), wq = dot(vWorld.xz, vec2(-wd.y, wd.x));
      float wv = vn(vec2(wp * 0.014 - uWindWave.z * 0.012, wq * 0.018)) * 2.0 - 1.0;
      float s1 = sin(wp * 0.165 - uWindWave.z * 0.165 + wv * (2.2 + uWindStyle.x * 1.8)) * 0.5 + 0.5; s1 = s1 * s1 * (3.0 - 2.0 * s1);
      #ifdef SIMPLE
      float crest = s1;
      #else
      float s2 = vn(vec2(wp * (0.085 + 0.04 * uWindStyle.x) - uWindWave.z * 0.11, wq * (0.024 + 0.022 * uWindStyle.x) + wv * 0.45));
      float crest = smoothstep(0.28 - 0.08 * uWindStyle.x, 0.84, s1 * 0.55 + s2 * 0.55);
      #endif
      float amt = gm * clamp(min(uWindWave.w, 2.0) * 0.72, 0.0, 1.25);
      vec3 cTint = mix(vec3(1.16, 1.24, 0.94), vec3(1.26, 1.32, 1.06), smoothstep(0.4, 1.2, uWindStyle.y));
      cTint = mix(cTint, vec3(1.12, 1.18, 1.26), clamp(uNight * 0.7 + uWet * 0.25, 0.0, 0.85));
      diffuseColor.rgb *= mix(1.0 - uWindStyle.z * 0.22 * amt, 1.0, crest) * mix(vec3(1.0), cTint, crest * amt * uWindStyle.y * 0.74);
      bump.xz += wd * (crest - 0.45) * amt * uWindStyle.w * 0.22;
    }
  }
  float wet = smoothstep(0.75, 0.15, vWorld.y + (vn(vWorld.xz * 0.6 + uTime * 0.05) - 0.5) * 0.3); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.5, 0.56, 0.58), wet); vAux2 = max(wet * step(0.0, vWorld.y) * 0.5, uWet * 0.3 * (1.0 - q.x * 0.5)); }`;
let nearMat, midMat, farMat, nearIx, midIx;
const near = new Map(), mid = new Map();
const nKey = (x, z) => x * 65536 + z;
export const TEX = 512;
export let groundTex = null;
let farMesh = null, midThin = null, radius = 3, midR = 3, at = [1e9, 1e9], midAt = [1e9, 1e9];

export function init() {
  hire(); setGround(lowest, () => news);
  nearMat = paint({ detail: LAND, ground: true, rim: 0.04 }); midMat = paint({ detail: LAND, ground: true, clip: 1, rim: 0.04 }); farMat = paint({ clip: 2, rim: 0.04 });
  nearIx = gridIndex(NEAR_N + 3); midIx = gridIndex(MID_N + 3); midThin = thinIndex(MID_N + 3);
  groundTex = new THREE.DataTexture(new Float32Array(TEX * TEX * 4), TEX, TEX, THREE.RGBAFormat, THREE.FloatType);
  groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping; groundTex.needsUpdate = true; U.ground.value = groundTex; renderer.initTexture(groundTex);
  ask("far", 0, 0, farLand);
  on("quality", resize); resize();
}
/** The whole continent on one sheet, cut in thirty-six so that what is behind you is not drawn. They share their corners. */
const far = []; function farLand(r) {
  const whole = sheetGeo(r, gridIndex(FAR_N + 3)), m = FAR_N + 3, K = 6, P = r.pos; for (let b = 0; b < K; b++) for (let a = 0; a < K; a++) { const i0 = Math.floor(a * (m - 1) / K), i1 = Math.floor((a + 1) * (m - 1) / K), j0 = Math.floor(b * (m - 1) / K), j1 = Math.floor((b + 1) * (m - 1) / K), ix = new Uint16Array((i1 - i0) * (j1 - j0) * 6), box = new THREE.Box3(), v = new THREE.Vector3(); let k = 0; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const q = (j * m + i) * 3; box.expandByPoint(v.set(P[q], P[q + 1], P[q + 2])); if (i < i1 && j < j1) { const e = j * m + i; ix[k++] = e; ix[k++] = e + m; ix[k++] = e + 1; ix[k++] = e + 1; ix[k++] = e + m; ix[k++] = e + m + 1; } }
    const g = new THREE.BufferGeometry(); for (const n in whole.attributes) g.setAttribute(n, whole.attributes[n]); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); const q = new THREE.Mesh(g, farMat); q.position.y = -3; q.matrixAutoUpdate = false; q.updateMatrix(); q.renderOrder = 3; q.userData.box = box; scene.add(q); far.push(q); } farMesh = far[0]; cover(); emit("farReady"); }
/** A piece wholly under the finer ground has nothing left to show. */
function cover() { const a = U.clip0.value, b = U.clip1.value; for (const c of mid.values()) if (c.mesh) c.mesh.visible = !(c.cx * MID >= a.x && c.cz * MID >= a.y && (c.cx + 1) * MID <= a.z && (c.cz + 1) * MID <= a.w); for (const q of far) { const e = q.userData.box; q.visible = !(e.min.x >= b.x && e.min.z >= b.y && e.max.x <= b.z && e.max.z <= b.w); } }
function resize() { radius = Q.detail || 3; midR = Math.max(1, Math.ceil(viewFar() / MID)); at = [1e9, 1e9]; midAt = [1e9, 1e9]; }
function sheetGeo(r, ix) {
  const g = new THREE.BufferGeometry(), n = r.pos.length / 3;
  g.setAttribute("position", new THREE.BufferAttribute(r.pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(r.nor, 3)); g.setAttribute("color", new THREE.BufferAttribute(r.col, 3));
  g.setAttribute("aux", new THREE.BufferAttribute(new Uint8Array(n * 3), 3)); g.setAttribute("splat", new THREE.BufferAttribute(r.spl, 4, true)); g.setAttribute("splat2", new THREE.BufferAttribute(r.spl2, 2, true)); g.setIndex(ix); g.computeBoundingSphere(); return g;
}

/* ---------------- the heights everything stands on ---------------- */
const P = NEAR_N + 1, STEP = CHUNK / NEAR_N;
let lastKey = NaN, lastH = null;
export function height(x, z) {
  const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK), k = nKey(cx, cz);
  if (k !== lastKey) { const c = near.get(k); if (!c || !c.h) return trueHeight(x, z); lastKey = k; lastH = c.h; }
  // the same triangles the ground is drawn with, so feet meet what eyes see
  const u = (x - cx * CHUNK) / STEP, v = (z - cz * CHUNK) / STEP, i = Math.min(NEAR_N - 1, u | 0), j = Math.min(NEAR_N - 1, v | 0), fu = u - i, fv = v - j, a = j * P + i, h = lastH;
  return fu + fv <= 1 ? h[a] + (h[a + 1] - h[a]) * fu + (h[a + P] - h[a]) * fv : h[a + P + 1] + (h[a + P] - h[a + P + 1]) * (1 - fu) + (h[a + 1] - h[a + P + 1]) * (1 - fv);
}
export function fuel(x, z) { const c = near.get(nKey(Math.floor(x / CHUNK), Math.floor(z / CHUNK))); if (!c || !c.fuel) return 0.4; const i = Math.min(NEAR_N - 1, Math.floor((x / CHUNK - Math.floor(x / CHUNK)) * NEAR_N)), j = Math.min(NEAR_N - 1, Math.floor((z / CHUNK - Math.floor(z / CHUNK)) * NEAR_N)); return c.fuel[j * NEAR_N + i] / 255; }

/* The lowest the ground that is drawn can be at a point, for telling what is behind a hill (cull.js). Near by from the heights you stand on, further off from the corners of the tile. */
let news = 0, tileKey = NaN, tileP = null; const MS = MID / MID_N, MW = MID_N + 3;
function lowest(x, z) {
  const c = near.get(nKey(Math.floor(x / CHUNK), Math.floor(z / CHUNK))); if (c && c.shown && c.h) { const i = Math.min(NEAR_N - 1, Math.floor((x - c.cx * CHUNK) / STEP)), a = Math.min(NEAR_N - 1, Math.floor((z - c.cz * CHUNK) / STEP)) * P + i, h = c.h; return Math.min(h[a], h[a + 1], h[a + P], h[a + P + 1]) - 0.3; }
  const tx = Math.floor(x / MID), tz = Math.floor(z / MID), k = nKey(tx, tz); if (k !== tileKey) { const t = mid.get(k); tileKey = k; tileP = t && t.shown && t.r ? t.r.pos : null; } if (!tileP) return -1e9;
  const a = (Math.min(MID_N - 1, Math.floor((z - tz * MID) / MS)) + 1) * MW + Math.min(MID_N - 1, Math.floor((x - tx * MID) / MS)) + 1, p = tileP; return Math.min(p[a * 3 + 1], p[a * 3 + 4], p[(a + MW) * 3 + 1], p[(a + MW) * 3 + 4]) - 1.5;
}

/* ---------------- keeping up with you ---------------- */
/** Tell the ground whose streets it is laying (LAND): the nearest town's, or a school's, which has one direction and no rings. No two are in sight of each other. */
function streets(x, z) {
  let p = null, bd = 900; for (const q of places) if (q.streets || q.paved) { const d = Math.hypot(q.x - x, q.z - z) - q.r; if (d < bd) { bd = d; p = q; } } if (!p) return U.town.value.set(0, 0, 0, 0);
  const s = p.streets, W = s ? s.ways : [{ a: p.gates[0] || 0, w: 0 }], r = s ? s.rings : []; W.slice(0, 6).forEach((w, i) => U.townW.value[i].set(Math.cos(w.a), Math.sin(w.a), w.w / 2 + 0.3, 0)); const a = r[0] || 37;
  U.townR.value.set(a, r[1] || a, r[2] || r[1] || a, s ? s.sq || 5 : -1); U.town.value.set(p.x, p.z, p.r, Math.min(6, W.length));
}
const come = [];
/** Pieces are unpacked a little at a time, nearest first: a frame is never asked to take in a whole hillside. */
function unpack(hurry) { const t0 = performance.now(); while (come.length) { const [fn, c, r] = come.shift(); fn(c, r); if (!hurry && performance.now() - t0 > 3) break; } }
export function update(x, z, hurry) {
  unpack(hurry);
  // where workers are refused: one piece a frame, here
  if (slow.length) { const n = hurry ? 4 : 1; for (let i = 0; i < n && slow.length; i++) { const w = slow.shift(); w.done(JOBS[w.job](w.a, w.b)); } } errands();
  const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK), tx = Math.floor(x / MID), tz = Math.floor(z / MID);
  if (cx !== at[0] || cz !== at[1]) {
    at = [cx, cz]; streets(x, z);
    const want = [];
    for (let j = -radius; j <= radius; j++) for (let i = -radius; i <= radius; i++) if (!near.has(nKey(cx + i, cz + j))) want.push([i * i + j * j, cx + i, cz + j]);
    want.sort((a, b) => a[0] - b[0]);
    for (const [, i, j] of want) { const c = { cx: i, cz: j, mesh: null, h: null, flora: null }; near.set(nKey(i, j), c); bring("near", i, j, (r) => come.push([arrive, c, r])); }
    for (const c of near.values()) if (c.mesh) { if (away(c) < 2) appear(c); emit("chunkLod", c, away(c)); } ring();
  }
  if (tx !== midAt[0] || tz !== midAt[1]) {
    midAt = [tx, tz]; for (const c of mid.values()) midLook(c);
    const want = [];
    for (let j = -midR; j <= midR; j++) for (let i = -midR; i <= midR; i++) if (!mid.has(nKey(tx + i, tz + j))) want.push([i * i + j * j, tx + i, tz + j]);
    want.sort((a, b) => a[0] - b[0]);
    for (const [, i, j] of want) { const c = { cx: i, cz: j, mesh: null }; mid.set(nKey(i, j), c); bring("mid", i, j, (r) => come.push([arriveMid, c, r])); }
    for (const [k, c] of mid) if (Math.max(Math.abs(c.cx - tx), Math.abs(c.cz - tz)) > midR + 1) { drop(c, "mid"); mid.delete(k); emit("midGone", c); }
    midRing();
  }
}
/** Rings away from you: 0 is the chunk you stand on. */
export const away = (c) => Math.max(Math.abs(c.cx - at[0]), Math.abs(c.cz - at[1]));
export const awayMid = (c) => Math.max(Math.abs(c.cx - midAt[0]), Math.abs(c.cz - midAt[1]));
function midLook(c) { if (!c.mesh) return; const thin = awayMid(c) > 2; if (c.thin !== thin) { c.thin = thin; c.mesh.geometry.setIndex(thin ? midThin : midIx); } emit("midLod", c, awayMid(c)); }
function drop(c, job) { c.gone = true; news++; tileKey = NaN; if (c.r) { keep(job, c.cx, c.cz, c.r); c.r = null; } if (c.mesh) { scene.remove(c.mesh); c.mesh.geometry.dispose(); c.mesh = null; } }
/* All of a piece, sent to the card before it is wanted in a picture: what it is made of and what grows on it. */
function pack(c, then) { const l = [c.mesh, ...(c.plants || [])]; c.unsent = l.length; for (const m of l) { m.userData.group = c; if (m.userData.top == null) m.userData.top = topIn(m.geometry); send(m, () => { if (--c.unsent === 0 && !c.gone) then(); }); } }
function appear(c) { if (c.shown) return; c.shown = true; news++; tileKey = NaN; }
function arrive(c, r) {
  if (c.gone) return keep("near", c.cx, c.cz, r);
  c.mesh = new THREE.Mesh(sheetGeo(r, nearIx), nearMat); c.mesh.receiveShadow = true; c.mesh.userData.ao = r.ao || (r.ao = {}); /* whose shade is in these colours already (towns.js, soil) */ c.r = r; c.mesh.matrixAutoUpdate = false; c.mesh.still = true; c.mesh.renderOrder = 1; /* after all that stands on it: most of it is behind something */ scene.add(c.mesh);
  c.h = r.h; c.fuel = r.fuel; c.flora = r.flora; lastKey = NaN;
  const src = new THREE.DataTexture(r.tex, NEAR_N, NEAR_N, THREE.RGBAFormat, THREE.FloatType), wrap = (v) => ((v * NEAR_N) % TEX + TEX) % TEX;
  { const D = groundTex.image.data, x0 = wrap(c.cx), z0 = wrap(c.cz); for (let j = 0; j < NEAR_N; j++) D.set(r.tex.subarray(j * NEAR_N * 4, (j + 1) * NEAR_N * 4), ((z0 + j) * TEX + x0) * 4); } // and kept here too: a phone may take the card's memory away, and this is what is sent again
  renderer.state.activeTexture(renderer.getContext().TEXTURE0); /* r160 forgets to pick the unit, and the heights went nowhere */ renderer.copyTextureToTexture(new THREE.Vector2(wrap(c.cx), wrap(c.cz)), src, groundTex);
  emit("chunk", c); pack(c, ring); if (away(c) < 2) appear(c);
}
function arriveMid(c, r) { if (c.gone) return keep("mid", c.cx, c.cz, r); c.r = r; c.mesh = new THREE.Mesh(sheetGeo(r, midIx), midMat); c.mesh.receiveShadow = false; c.mesh.matrixAutoUpdate = false; c.mesh.still = true; c.mesh.renderOrder = 2; scene.add(c.mesh); c.flora = r.flora; emit("mid", c); midLook(c); pack(c, midRing); if (awayMid(c) < 1) appear(c); cover(); }
/* The square punched out of the next size moves only when all of it is here; only then does what is behind go. */
function ring() {
  for (let j = -radius; j <= radius; j++) for (let i = -radius; i <= radius; i++) { const c = near.get(nKey(at[0] + i, at[1] + j)); if (!c || !c.mesh || c.unsent) return; }
  for (const c of near.values()) if (c.mesh && !c.unsent) appear(c);
  U.clip0.value.set((at[0] - radius) * CHUNK, (at[1] - radius) * CHUNK, (at[0] + radius + 1) * CHUNK, (at[1] + radius + 1) * CHUNK);
  for (const [k, c] of near) if (Math.max(Math.abs(c.cx - at[0]), Math.abs(c.cz - at[1])) > radius) { drop(c, "near"); near.delete(k); lastKey = NaN; emit("chunkGone", c); }
  cover();
}
function midRing() {
  for (let j = -midR; j <= midR; j++) for (let i = -midR; i <= midR; i++) { const c = mid.get(nKey(midAt[0] + i, midAt[1] + j)); if (!c || !c.mesh || c.unsent) return; }
  for (const c of mid.values()) if (c.mesh && !c.unsent) appear(c);
  U.clip1.value.set((midAt[0] - midR) * MID, (midAt[1] - midR) * MID, (midAt[0] + midR + 1) * MID, (midAt[1] + midR + 1) * MID); cover();
}
/** How much of the ground round here has arrived, 0..1. */
export function readiness() { let n = 0, t = 0; for (const c of near.values()) { t++; if (c.mesh) n++; } for (const c of mid.values()) if (Math.max(Math.abs(c.cx - midAt[0]), Math.abs(c.cz - midAt[1])) <= 1) { t++; if (c.mesh) n++; } return t ? (n + (farMesh ? 1 : 0)) / (t + 1) : 0; }
export const chunkAt = (x, z) => near.get(nKey(Math.floor(x / CHUNK), Math.floor(z / CHUNK)));
export const chunks = () => near.values();
export const busy = pending;
