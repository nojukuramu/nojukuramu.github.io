/* swarm.js — the sculpted creatures, drawn by the crowd: forty goblins are one draw, and so are sixty spiderlings.
 *
 * tools/bake-beasts.py cut the shapes; this unpacks them and draws every one of a kind in a single go. Three.js draws a
 * skinned figure by itself, with its own ink and its own shadow, which is right for you and hopeless for a war camp. Here
 * each figure still has real bones (pose.js moves them and never knows), but what the card gets is one row of a picture
 * per figure — its bones, twelve numbers each — and one shape drawn as many times as there are rows (the way moves.bin
 * and crowd shapes already keep people cheap, taken one step on). A flock goes further: its rows are copied out of a strip
 * of poses worked out once, so sixty bodies cost sixty copies and nothing is posed at all.
 *
 *   ready()               true when the shapes are here, false when they are not coming (beasts.js then draws the old ones)
 *   has(k)  figure(k, o)  a figure as people.js makes them: root, bones, tint, fade, scale, hold, grip(), dispose()
 *   strip(k, make)        the poses of a flock kind; flock(k, o) a figure that only plays them. With o.soft it goes between one pose
 *                         and the next and takes o.soft seconds to change its mind; past o.reach metres nobody can tell, and it is copied
 *   more(name)            a second file of shapes, fetched when somebody wants it: the wild animals
 * Figures are hung in the scene like anything else, and gathered just before each picture is taken. */
import * as THREE from "three"; import { paint, ink } from "./paint.js"; import { L } from "./surfaces.js"; import { Q, scene, camera } from "./gfx.js"; import { S } from "./state.js";

let D = null, loading = null; const url = (f) => new URL("../assets/models/" + f, import.meta.url);
export const ready = () => (loading = loading || load().catch((e) => { console.warn("[tmb] beasts", e && e.message || e); return false; }));
async function load() {
  const [j, b] = await Promise.all([fetch(url("beasts.json")).then((r) => { if (!r.ok) throw r; return r.json(); }), fetch(url("beasts.bin")).then((r) => { if (!r.ok) throw r; return r.arrayBuffer(); })]);
  let raw = b; const m = new Uint8Array(b, 0, 2); if (m[0] === 31 && m[1] === 139) raw = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(); D = { j, b: raw }; return true;
}
/** Another pair of files, laid beside the first. True when its shapes are here. */
export async function more(f) { if (!(await ready())) return false; const [j, b] = await Promise.all([fetch(url(f + ".json")).then((r) => { if (!r.ok) throw r; return r.json(); }), fetch(url(f + ".bin")).then((r) => { if (!r.ok) throw r; return r.arrayBuffer(); })]); const m = new Uint8Array(b, 0, 2), raw = m[0] === 31 && m[1] === 139 ? await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer() : b; for (const k in j.beasts) D.j.beasts[k] = Object.assign(j.beasts[k], { b: raw }); return true; }
export const has = (k) => !!(D && Object.hasOwn(D.j.beasts, k));
export const rig = (k) => D.j.beasts[k];

/* ---------------- shapes ---------------- */
const geos = new Map(), LAY = () => D.lay || (D.lay = D.j.mats.map((n) => L[n] || 0));
/* Every number is kept as its step from the last, a plane at a time (tools/bake-beasts.py, PACK); this adds them up again. */
const flat = new Map(); function unpack(k) {
  let r = flat.get(k); if (r) return r; const e = D.j.beasts[k], v = e.v, B = new Uint8Array(e.b || D.b, e.at, e.len); let o = 0; const wide = (out, n, st, co) => { for (let q = 0; q < co; q++) { let l = 0; for (let i = 0; i < n; i++) { const z = B[o + i] | B[o + n + i] << 8; l += (z >>> 1) ^ -(z & 1); out[i * st + q] = l; } o += n * 2; } return out; }, thin = (T, co, step) => { const out = new T(v * 4); for (let q = 0; q < co; q++) { let l = 0; for (let i = 0; i < v; i++) { l = step ? l + B[o + i] & 255 : B[o + i]; out[i * 4 + q] = l; } o += v; } return out; };
  r = { p: wide(new Int16Array(v * 4), v, 4, 3), nn: thin(Int8Array, 3, 1), c: thin(Uint8Array, 3, 1), a: thin(Uint8Array, 3, 1), j: thin(Uint8Array, 4, 0), w: thin(Uint8Array, 4, 0), i1: wide(new Uint16Array(e.i1), e.i1, 1, 1), i0: wide(new Uint16Array(e.i0), e.i0, 1, 1) }; flat.set(k, r); return r;
}
/** The shape of one, thinned if lo. The two share their numbers: the thin one uses the first of them. */
export function shape(k, lo) {
  const key = k + (lo ? "~" : ""); let g = geos.get(key); if (g) return g; const e = D.j.beasts[k], v = e.v, n = lo ? e.n1 : v, { p, nn, c, a, j, w, i1, i0 } = unpack(k);
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), A = new Float32Array(n * 3), lay = LAY(), sc = e.s / 8191; for (let i = 0; i < n; i++) { for (let q = 0; q < 3; q++) { P[i * 3 + q] = p[i * 4 + q] * sc; N[i * 3 + q] = nn[i * 4 + q] / 127; const u = c[i * 4 + q] / 255; C[i * 3 + q] = Math.pow(u, 2.2); } A[i * 3] = a[i * 4] / 200; A[i * 3 + 1] = a[i * 4 + 1] / 200; A[i * 3 + 2] = lay[a[i * 4 + 2]]; }
  g = new THREE.InstancedBufferGeometry(); const put = (name, arr, s, norm) => g.setAttribute(name, new THREE.BufferAttribute(arr, s, norm)); put("position", P, 3); put("normal", N, 3); put("color", C, 3); put("aux", A, 3); put("sj", j.slice(0, n * 4), 4); put("sw", w.slice(0, n * 4), 4, true); if (lo) flat.delete(k); g.setIndex(new THREE.BufferAttribute(lo ? i1 : i0, 1)); geos.set(key, g); return g;
}

/** How long each bone's flesh is and how round, measured off the skin: [x, y, z of its far end from its joint, how round]. For anatomy.js, which wants to know what a bear is made of. */
export function girth(k) {
  if (!has(k)) return null; const e = D.j.beasts[k], J = e.J, g = shape(k, true).attributes, p = g.position.array, j = g.sj.array, w = g.sw.array, n = J.length, m = J.map(() => [0, 0, 0, 0]), out = []; const of = (v) => { let b = 0; for (let c = 1; c < 4; c++) if (w[v * 4 + c] > w[v * 4 + b]) b = c; return j[v * 4 + b]; };
  for (let v = 0; v < p.length / 3; v++) { const b = of(v), q = m[b]; for (let c = 0; c < 3; c++) q[c] += p[v * 3 + c] - J[b][c]; q[3]++; }
  for (let b = 0; b < n; b++) { const q = m[b]; if (q[3] < 4) { out.push(null); continue; } const l = Math.hypot(q[0], q[1], q[2]) || 1; out.push([q[0] / l, q[1] / l, q[2] / l, 0, 0, 0]); }          // along the middle of its own flesh
  for (let v = 0; v < p.length / 3; v++) { const o = out[of(v)]; if (!o) continue; const b = of(v), x = p[v * 3] - J[b][0], y = p[v * 3 + 1] - J[b][1], z = p[v * 3 + 2] - J[b][2], a = x * o[0] + y * o[1] + z * o[2]; o[3] = Math.max(o[3], a); o[4] += Math.sqrt(Math.max(0, x * x + y * y + z * z - a * a)); o[5]++; }
  return out.map((o) => o && [o[0] * o[3], o[1] * o[3], o[2] * o[3], Math.max(0.008, o[4] / o[5])]);
}

/* ---------------- the shader's half ---------------- */
const HEAD = `
uniform highp sampler2D uRows; attribute vec4 sj, sw; attribute vec2 iRow; attribute vec4 iTint; attribute vec3 iCoat; varying vec4 vTint; varying float vFade; varying vec3 vCoat;
mat4 rowM(float b) { ivec2 q = ivec2(int(b + 0.5) * 3, int(iRow.x + 0.5)); vec4 x = texelFetch(uRows, q, 0), y = texelFetch(uRows, q + ivec2(1, 0), 0), z = texelFetch(uRows, q + ivec2(2, 0), 0); return mat4(x.x, y.x, z.x, 0.0, x.y, y.y, z.y, 0.0, x.z, y.z, z.z, 0.0, x.w, y.w, z.w, 1.0); }
mat4 herd() { mat4 m = rowM(sj.x) * sw.x; if (sw.y > 0.0) m += rowM(sj.y) * sw.y; if (sw.z > 0.0) m += rowM(sj.z) * sw.z; if (sw.w > 0.0) m += rowM(sj.w) * sw.w; return m; }
`;
function crowd(m, rows, key) {
  const was = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => {
    if (was) was(sh, r); sh.uniforms.uRows = rows;
    sh.vertexShader = sh.vertexShader.replace("void main() {", HEAD + "\nvoid main() {\nvTint = iTint; vFade = iRow.y; vCoat = iCoat; mat4 HM = herd();").replace(/#include <beginnormal_vertex>/g, "#include <beginnormal_vertex>\nobjectNormal = normalize(mat3(HM) * objectNormal);").replace("#include <skinning_vertex>", "transformed = (HM * vec4(transformed, 1.0)).xyz;")
      .replace("vec4 q = modelViewMatrix * vec4(transformed, 1.0);", "vec4 q = modelViewMatrix * instanceMatrix * vec4(transformed, 1.0);");
    sh.fragmentShader = sh.fragmentShader.replace("void main() {", "varying vec4 vTint; varying float vFade; varying vec3 vCoat;\n#define uTint vTint\n#define uFade vFade\nvoid main() {" + (key === "ink" ? "\nif (vFade < 0.6) discard;" : ""));
    if (!key) sh.fragmentShader = sh.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= vCoat;");
  }; const k = m.customProgramCacheKey ? m.customProgramCacheKey() : ""; m.customProgramCacheKey = () => k + "_herd" + (key || ""); return m;
}

/* ---------------- one kind, together ---------------- */
const herds = new Map(), arms = new Map();
class Herd {
  constructor(k, nb, o) { this.k = k; this.nb = nb; this.all = new Set(); this.cap = 0; this.rows = { value: null }; const mo = Object.assign({ local: true, rim: 0.5, fade: { value: 1 } }, o || {}); this.mat = crowd(paint(mo), this.rows); this.line = crowd(ink(0.0046), this.rows, "ink"); this.dark = crowd(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), this.rows, "dark"); this.sets = []; this.room(8); }
  room(n) {
    if (n <= this.cap) return; while (this.cap < n) this.cap = Math.max(8, this.cap * 2); if (this.rows.value) this.rows.value.dispose(); this.data = new Float32Array(this.nb * 12 * this.cap); const t = new THREE.DataTexture(this.data, this.nb * 3, this.cap, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; this.rows.value = t;
    for (const s of this.sets) { scene.remove(s.m); s.m.geometry.dispose(); s.m.dispose(); } this.sets = [[0, this.mat, 1], [0, this.line, 0], [1, this.mat, 0]].map(([lo, mat, sh]) => { const g0 = shape(this.k, !!lo), g = new THREE.InstancedBufferGeometry(); for (const a in g0.attributes) g.setAttribute(a, g0.attributes[a]); g.setIndex(g0.index); const R = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 2), 2), T = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 4), 4); R.setUsage(THREE.DynamicDrawUsage); T.setUsage(THREE.DynamicDrawUsage); g.setAttribute("iRow", R); g.setAttribute("iTint", T); const K = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 3).fill(1), 3); g.setAttribute("iCoat", K); const m = new THREE.InstancedMesh(g, mat, this.cap); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.frustumCulled = false; m.castShadow = !!sh; m.receiveShadow = mat === this.mat; m.customDepthMaterial = this.dark; m.matrixAutoUpdate = false; m.name = "herd " + this.k; scene.add(m); return { m, R, T, K, n: 0, lo, line: mat === this.line }; });
  }
}
const herd = (k) => { let h = herds.get(k); if (!h) herds.set(k, (h = new Herd(k, D.j.beasts[k].J.length))); return h; };
/* things in hands: one draw for each sort of thing */
function arm(mesh, m) { const g = mesh.children[0] && mesh.children[0].geometry; if (!g) return; let e = arms.get(g); if (!e || e.n >= e.cap) { const cap = e ? e.cap * 2 : 16, q = new THREE.InstancedMesh(g, armMat || (armMat = paint({ local: true, rim: 0.4 })), cap); q.frustumCulled = false; q.castShadow = true; q.count = 0; q.matrixAutoUpdate = false; scene.add(q); if (e) { for (let i = 0; i < e.n; i++) { e.m.getMatrixAt(i, _w); q.setMatrixAt(i, _w); } scene.remove(e.m); e.m.dispose(); } e = { m: q, cap, n: e ? e.n : 0 }; arms.set(g, e); } e.m.setMatrixAt(e.n++, m); } let armMat = null;

/* ---------------- figures ---------------- */
const _w = new THREE.Matrix4(), _m = new THREE.Matrix4(), _o = new THREE.Vector3(1, 1, 1), _v = new THREE.Vector3(), _f = new THREE.Frustum(), _pv = new THREE.Matrix4();
const base = (k, o) => { const root = new THREE.Group(); root.matrixWorldAutoUpdate = false; return { root, tint: { value: new THREE.Vector4(0, 0, 0, 0) }, fade: { value: 1 }, coat: o.coat || [1, 1, 1], kind: o.kind || k, model: k, scale: o.scale || 1, hold: { R: null, L: null }, parts: [], bones: [], anim: null, look: { build: 0, tall: 1 }, blink: 9, setMood() {} }; };
/** One of them, with its own bones. */
export function figure(k, o) {
  o = o || {}; const e = D.j.beasts[k], F = base(k, o), h = herd(k), J = e.J, P = e.P; F.sculpt = true; F.par = P; F.rest = J;
  F.bones = J.map((j, i) => { const b = new THREE.Bone(), p = P[i] < 0 ? [0, 0, 0] : J[P[i]]; b.position.set(j[0] - p[0], j[1] - p[1], j[2] - p[2]); b.userData.rest = b.position.clone(); b.matrixAutoUpdate = true; return b; }); F.bones.forEach((b, i) => (P[i] < 0 ? F.root : F.bones[P[i]]).add(b));
  F.rel = J.map(() => new THREE.Matrix4()); F.row = new Float32Array(J.length * 12); F.stale = true; F.grip = (side, mesh) => { const b = F.bones[side === "R" ? 10 : 7]; if (F.hold[side]) b.remove(F.hold[side]); F.hold[side] = mesh; if (mesh) { b.add(mesh); mesh.updateMatrix(); } };
  F.root.scale.setScalar(F.scale); h.all.add(F); F.dispose = () => { h.all.delete(F); if (F.root.parent) F.root.parent.remove(F.root); }; return F;
}
/** Bones to twelve numbers each, measured from the figure's own feet. */
export function settle(F) {
  const B = F.bones, P = F.par, J = F.rest, R = F.row; for (let i = 0; i < B.length; i++) { const b = B[i], M = F.rel[i]; b.matrix.compose(b.position, b.quaternion, b.scale); if (P[i] < 0) M.copy(b.matrix); else M.multiplyMatrices(F.rel[P[i]], b.matrix); const e = M.elements, x = J[i][0], y = J[i][1], z = J[i][2], q = i * 12; for (let r = 0; r < 3; r++) { R[q + r * 4] = e[r]; R[q + r * 4 + 1] = e[4 + r]; R[q + r * 4 + 2] = e[8 + r]; R[q + r * 4 + 3] = e[12 + r] - e[r] * x - e[4 + r] * y - e[8 + r] * z; } } return R;
}
const strips = new Map();
/** make(F, pose) is given a figure and a function to call at each pose worth keeping: pose(name), which gives back the row it kept (pose() only gives it). Kept as { name: [rows] }. */
export function strip(k, make) { let s = strips.get(k); if (!s) { s = {}; const F = figure(k); make(F, (n) => { const r = settle(F).slice(); if (n) (s[n] = s[n] || []).push(r); return r; }); F.dispose(); strips.set(k, s); } return s; }
/** One of a flock: it says which clip and how far through (0..1), and is drawn. */
export function flock(k, o) { o = o || {}; const F = base(k, o), h = herd(k); F.strip = strips.get(k); F.clip = "run"; F.u = Math.random(); F.soft = o.soft || 0; F.reach = o.reach || 1e9; F.once = false; F.row = F.was = null; F.now = ""; F.at = -9; F.grip = () => {}; F.root.scale.setScalar(F.scale); h.all.add(F); F.dispose = () => { h.all.delete(F); if (F.root.parent) F.root.parent.remove(F.root); }; return F; }

/** Bones, lent to one of a flock and set as it is posed now: a figure of its own at the same root, drawn instead while its `on` is set. keep: leave them as they were, somebody else has them. */
const _r = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _g = new THREE.Quaternion();
export function embody(F, keep) {
  if (!F.strip) return null; let q = F.body; const e = D.j.beasts[F.model], J = e.J, P = e.P; if (!q) { const bones = J.map(() => new THREE.Bone()); bones.forEach((b, i) => { const p = P[i] < 0 ? [0, 0, 0] : J[P[i]]; b.userData.rest = b.position.set(J[i][0] - p[0], J[i][1] - p[1], J[i][2] - p[2]).clone(); if (P[i] >= 0) bones[P[i]].add(b); }); q = F.body = { root: F.root, bones, scale: F.scale, model: F.model, kind: F.kind, par: P, rest: J, rel: J.map(() => new THREE.Matrix4()), row: new Float32Array(J.length * 12), turns: J.map(() => new THREE.Quaternion()), at: J.map(() => new THREE.Vector3()), on: false, fresh: true, hold: {} }; }
  if (keep && q.on) return q; const W = J.length * 12; let R; if (F.soft) R = between(F, W); else { const c = F.strip[F.clip] || F.strip.run, n = c.length; R = c[Math.min(n - 1, Math.max(0, Math.floor((F.u - Math.floor(F.u)) * n)))]; }
  for (let i = 0; i < J.length; i++) { const o = i * 12, [x, y, z] = J[i]; _r.set(R[o], R[o + 1], R[o + 2], 0, R[o + 4], R[o + 5], R[o + 6], 0, R[o + 8], R[o + 9], R[o + 10], 0, 0, 0, 0, 1); _r.decompose(_p, q.turns[i], _s); q.at[i].set(R[o] * x + R[o + 1] * y + R[o + 2] * z + R[o + 3], R[o + 4] * x + R[o + 5] * y + R[o + 6] * z + R[o + 7], R[o + 8] * x + R[o + 9] * y + R[o + 10] * z + R[o + 11]); const b = q.bones[i], p = P[i]; b.scale.copy(_s); if (p < 0) { b.quaternion.copy(q.turns[i]); b.position.copy(q.at[i]); } else { _g.copy(q.turns[p]).invert(); b.quaternion.copy(_g).multiply(q.turns[i]); b.scale.divide(q.bones[p].userData.big || ONE3); b.position.copy(b.userData.rest); } (b.userData.big || (b.userData.big = new THREE.Vector3())).copy(_s); }
  return q;
}
const ONE3 = new THREE.Vector3(1, 1, 1);

/** The pose a soft one is in: between two kept ones, and as far off that as is left of what it was doing before, with the speed it was doing it at (inertia.js, which
 * says why, for bones; here it is the numbers of the row, since a flock has no bones). F.once: a clip that ends instead of coming round, and one that goes back to its
 * beginning has begun again. Nobody drew it for a third of a second: then there is nothing to come from. */
function between(F, W) {
  const c = F.strip[F.clip] || F.strip.idle, n = c.length, x = F.once ? Math.min(0.999, Math.max(0, F.u)) * (n - 1) : (F.u - Math.floor(F.u)) * n, i = Math.floor(x), t = x - i, a = c[Math.min(i, n - 1)], b = c[F.once ? Math.min(i + 1, n - 1) : (i + 1) % n], dt = S.time - F.at, new_ = !F.row; if (new_) { F.row = new Float32Array(W); F.was = new Float32Array(W); F.off = new Float32Array(W); F.vel = new Float32Array(W); F.gap = 0; }
  if (new_ || dt > 0.35 || dt < 0) { F.left = 0; F.gap = 0; F.now = F.clip; F.at = S.time; F.lu = F.u; const R = F.row; for (let q = 0; q < W; q++) R[q] = a[q] + (b[q] - a[q]) * t; return R; } if (dt === 0) return F.row;
  const cut = F.now !== F.clip || F.once && F.u < F.lu - 0.2, P = F.row, R = F.was, O = F.off, V = F.vel; if (cut) { F.left = F.soft * 1.7; F.now = F.clip; } F.lu = F.u; F.at = S.time;
  if (!(F.left > 0)) for (let q = 0; q < W; q++) R[q] = a[q] + (b[q] - a[q]) * t; else {
    const y = 6.1 / F.soft, e = Math.exp(-y * dt), g = F.gap > 0 ? 1 / F.gap : 0; F.left -= dt;
    for (let q = 0; q < W; q++) { const v = a[q] + (b[q] - a[q]) * t; let o = O[q], s = V[q]; if (cut) { o = P[q] - v; s = Math.max(-14, Math.min(14, (P[q] - R[q]) * g)); } const j = s + y * o; O[q] = (o + j * dt) * e; V[q] = (s - j * y * dt) * e; R[q] = v + O[q]; }
  } F.gap = dt; F.was = P; F.row = R; return R;
}

/* ---------------- just before the picture ---------------- */
export const seen = { figures: 0, drawn: 0, draws: 0, ms: 0 };
function gather() {
  if (!herds.size || !camera) return; const t0 = performance.now(); seen.figures = seen.drawn = seen.draws = 0; _pv.multiplyMatrices(camera.projectionMatrix, _m.copy(camera.matrixWorld).invert()); _f.setFromProjectionMatrix(_pv); const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z, near = Q.view > 1 ? 34 : Q.view ? 24 : 12; for (const a of arms.values()) a.n = 0;
  for (const h of herds.values()) {
    if (h.all.size > h.cap) h.room(h.all.size); for (const s of h.sets) s.n = 0; let row = 0; const W = h.nb * 12;
    for (const F of h.all) {
      const r = F.root; seen.figures++; if (!r.parent || !r.visible || F.fade.value <= 0.01) continue; const p = r.position, d = Math.hypot(p.x - cx, p.y - cy, p.z - cz), big = D.j.beasts[h.k].s * F.scale; if (d > 190 + big * 14) continue; if (d > 22 + big && !_f.intersectsSphere(_sph.set(_v.set(p.x, p.y + big * 0.5, p.z), big * 1.25))) continue;
      r.updateMatrix(); r.matrixWorld.copy(r.matrix); if (F.body && F.body.on) { h.data.set(settle(F.body), row * W); } else if (F.soft && d < F.reach) { h.data.set(between(F, W), row * W); } else if (F.strip) { const c = F.strip[F.clip] || F.strip.run, n = c.length; h.data.set(c[Math.min(n - 1, Math.max(0, Math.floor((F.u - Math.floor(F.u)) * n)))], row * W); } else { if (F.stale) { settle(F); F.stale = false; } h.data.set(F.row, row * W); }
      const lo = d > near + big * 2.2, t = F.tint.value; for (const s of h.sets) { if (!!s.lo !== lo || s.line && (!Q.ink || d > 26 + big * 3)) continue; const i = s.n++; r.matrix.toArray(s.m.instanceMatrix.array, i * 16); s.R.array[i * 2] = row; s.R.array[i * 2 + 1] = F.fade.value; s.T.array[i * 4] = t.x; s.T.array[i * 4 + 1] = t.y; s.T.array[i * 4 + 2] = t.z; s.T.array[i * 4 + 3] = t.w; const c = F.coat; s.K.array[i * 3] = c[0]; s.K.array[i * 3 + 1] = c[1]; s.K.array[i * 3 + 2] = c[2]; }
      if (F.rel && d < 60 && F.fade.value > 0.4) for (const [side, bi] of HANDS) { const q = F.hold[side]; if (q && q.visible) arm(q, _w.multiplyMatrices(r.matrix, F.rel[bi]).multiply(q.matrix)); } row++; seen.drawn++;
    }
    if (row) h.rows.value.needsUpdate = true; for (const s of h.sets) { s.m.count = s.n; s.m.visible = s.n > 0; if (s.n) { seen.draws++; for (const a of [s.m.instanceMatrix, s.R, s.T, s.K]) { a.clearUpdateRanges ? (a.clearUpdateRanges(), a.addUpdateRange(0, s.n * a.itemSize)) : (a.updateRange.count = s.n * a.itemSize); a.needsUpdate = true; } } }
  }
  for (const a of arms.values()) { a.m.count = a.n; a.m.visible = a.n > 0; if (a.n) { seen.draws++; a.m.instanceMatrix.needsUpdate = true; } } seen.ms = performance.now() - t0;
}
const HANDS = [["R", 10], ["L", 7]], _sph = new THREE.Sphere(); void _o;
/** Called once: hangs itself in the scene, where it is asked for its matrices just before every picture. */
let hung = false; export function init() { if (hung || !scene) return; hung = true; const o = new THREE.Object3D(); o.name = "herds"; o.updateMatrixWorld = gather; scene.add(o); }
