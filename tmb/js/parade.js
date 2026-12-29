/* parade.js — everybody in sight, drawn a few times and not a few times each.
 *
 * A person is up to six things to draw: what they wear, its ink, the face, its ink, the tailor's work and its ink. A square was a hundred and more, and no two alike, since each has their own
 * clothes, dyes, pose and look: swarm.js, which draws one shape many times over, has nothing to take hold of. What is shared is the paint. So everything that made one
 * person's paint theirs is written in a table on the card, and the shapes, all different, are drawn together by our three.js (tools/three/arena.js, drawList), which tells each corner whose it is.
 *
 *   the table   one float picture. First a list: draw number so-and-so belongs to the block that begins here. Then the blocks, one for each set of bones: sixteen for the person
 *               (size and fade; tint; twelve dyes; how far the face is pulled) and three for each bone.
 *   the paints  the same ones people.js wears, made once more and taught to read the table (taught). So the look cannot drift from that of a portrait, which is still drawn the old way.
 *   the lists   filled just before the picture is taken: who is in sight, which of the three lists of triangles for how far off they are (lod.js), ink only near by, and a second lot for the shadows.
 *
 * Bones are measured from a point near the eye and not from the middle of the world: six kilometres out a float is half a millimetre. */
import * as THREE from "three"; import { scene, renderer, Q } from "./gfx.js"; import { paint, ink } from "./paint.js"; import { dyed, dyedInk } from "./body.js"; import { people } from "./lod.js"; import { shadeOnly } from "./cull.js";

const W = 512, LIST = 1024, HEAD = 16, GRID = 32; let tex = null, data = null, lots = null;
const table = { value: null }, none = () => ({ value: Array.from({ length: 12 }, () => new THREE.Vector3(1, 1, 1)) });
const LOOK = "uniform highp sampler2D crowd; vec4 row(int i) { return texelFetch(crowd, ivec2(i & 511, i >> 9), 0); }";
/** A paint that finds out whose it is. */
function taught(m, face) {
  const was = m.onBeforeCompile, key = m.customProgramCacheKey, many = renderer.extensions.has("WEBGL_multi_draw"); m.defines = Object.assign(m.defines || {}, { USE_SKINNING: "" });
  m.onBeforeCompile = (sh, r) => {
    was.call(m, sh, r); sh.uniforms.crowd = table; const swap = (s, l) => { for (const [a, b] of l) s = s.split(a).join(b); return s; };
    sh.vertexShader = swap(sh.vertexShader, [["#include <skinning_pars_vertex>", `${LOOK} uniform int uFrom; ${face ? "attribute vec3 m0, m1, m2, m3, m4, m5;" : ""} flat varying int vWho; flat varying vec4 vTint; flat varying float vFade;`],
      ["#include <skinbase_vertex>", `int who = int(row(uFrom + ${many ? "gl_DrawID" : "0"}).x); vWho = who; vec4 self = row(who), b0 = vec4(0.0), b1 = vec4(0.0), b2 = vec4(0.0); vFade = self.y; vTint = row(who + 1); for (int k = 0; k < 4; k++) { float w = skinWeight[k]; if (w <= 0.0) continue; int b = who + ${HEAD} + int(skinIndex[k]) * 3; b0 += w * row(b); b1 += w * row(b + 1); b2 += w * row(b + 2); }`],
      ["#include <skinnormal_vertex>", "objectNormal = vec3(dot(b0.xyz, objectNormal), dot(b1.xyz, objectNormal), dot(b2.xyz, objectNormal));"],
      ["#include <morphtarget_vertex>", face ? `{ vec4 a = row(who + 14), b = row(who + 15); transformed += m0 * a.x + m1 * a.y + m2 * a.z + m3 * a.w + m4 * b.x + m5 * b.y; }` : ""],
      ["#include <skinning_vertex>", "{ vec4 p = vec4(transformed, 1.0); transformed = vec3(dot(b0, p), dot(b1, p), dot(b2, p)); }"], ["* uWide *", "* uWide * self.x *"]]);
    sh.fragmentShader = swap(sh.fragmentShader, [["uniform vec3 uDye[12];", LOOK], ["uDye[di]", "row(vWho + 2 + di).rgb"], ["uDye[int(vDye + 0.5)]", "row(vWho + 2 + int(vDye + 0.5)).rgb"], [", uFade;", ";"], [", uTint;", ";"], ["uFade", "vFade"], ["uTint", "vTint"], ["#include <common>", "#include <common>\nflat varying int vWho; flat varying vec4 vTint; flat varying float vFade;\n"]]);
  }; m.customProgramCacheKey = () => (key ? key.call(m) : "") + "_crowd" + (face ? "f" : "") + (many ? "" : "1"); return m;
}
function make() {
  table.value = tex = new THREE.DataTexture(data = new Float32Array(W * 64 * 4), W, 64, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
  const t = { tint: { value: new THREE.Vector4() }, fade: { value: 1 } }, shade = taught(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })), lot = (material, dark) => {
    const o = new THREE.Mesh(new THREE.BufferGeometry(), material); o.name = "parade"; o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false; o.boundingSphere = new THREE.Sphere(new THREE.Vector3(), GRID); o.visible = false; o.crowd = []; o.pool = []; o.receiveShadow = !dark; o.frustumCulled = !!dark; o.castShadow = !!dark; if (dark) { o.customDepthMaterial = shade; shadeOnly.add(o); } scene.add(o); return o; };
  const flesh = taught(dyed({ rim: 0.5, tint: t.tint, fade: t.fade }, none())), mat = taught(paint({ local: true, worn: true, rim: 0.55, tint: t.tint, fade: t.fade })); lots = { flesh: lot(flesh), face: lot(taught(dyed({ rim: 0.5, tint: t.tint, fade: t.fade }, none()), true)), mat: lot(mat), line: lot(taught(dyedInk(none()))), ink: lot(taught(ink(0.0042))), fleshShade: lot(flesh, true), matShade: lot(mat, true) }; lots.line.receiveShadow = lots.ink.receiveShadow = false;
  const before = scene.onBeforeRender; scene.onBeforeRender = function (r, s, c, t2) { before.call(this, r, s, c, t2); gather(c); };
}
/** Called with every new person: this is where theirs are drawn from now on. */
export function join(F) { if (!renderer.arena) return; /* a stock three.js (tools/engine.mjs) */ F.joined = true; if (!lots) make(); }

/* The face's six pulls, as numbers each corner carries. */
const twins = new WeakMap(); function twin(g) { let t = twins.get(g); if (!t) { t = new THREE.BufferGeometry(); for (const k in g.attributes) t.setAttribute(k, g.attributes[k]); for (let i = 0; i < 6; i++) { const a = g.morphAttributes.position[i]; const b = a ? a : new THREE.BufferAttribute(new Float32Array(g.attributes.position.array.length), 3); b.half = true; t.setAttribute("m" + i, b); } twins.set(g, t); const q = t; g.addEventListener("dispose", () => q.dispose()); } if (t.index !== g.index) t.setIndex(g.index); return t; }
function add(lot, geometry, first, count, who) { const l = lot.crowd, n = l.length, e = lot.pool[n] || (lot.pool[n] = { geometry: null, first: 0, count: 0, who: 0 }); e.geometry = geometry; e.first = first; e.count = count; e.who = who; l.push(e); }

/* ---------------- one person's block ---------------- */
const blocks = new WeakMap(), A = new THREE.Vector3(1e9, 0, 0); let stamp = 0;
function block(F, sk, end) {
  let k = blocks.get(sk); const n = sk.bones.length, size = HEAD + n * 3; if (!k || k.d.length !== size * 4) blocks.set(sk, (k = { d: new Float32Array(size * 4), asOf: -1, stamp: -1, at: 0, seen: -1 })); if (k.seen === round) return [k.at, end]; const d = k.d;
  d[0] = F.root.scale.x; d[1] = F.fade.value; const t = F.tint.value; d[4] = t.x; d[5] = t.y; d[6] = t.z; d[7] = t.w; const y = F.dyes; for (let i = 0; i < 12; i++) { const c = y[i]; d[8 + i * 4] = c.x; d[9 + i * 4] = c.y; d[10 + i * 4] = c.z; } const m = F.face && F.face.morphTargetInfluences; if (m) for (let i = 0; i < 6; i++) d[56 + i] = m[i] || 0;
  let last = 0; for (let i = 0; i < n; i++) if (sk.bones[i].movedAt > last) last = sk.bones[i].movedAt; // who has not moved is written already
  if (k.asOf !== last || k.stamp !== stamp) { k.asOf = last; k.stamp = stamp; for (let i = 0, o = HEAD * 4; i < n; i++, o += 12) { const a = sk.bones[i].matrixWorld.elements, b = sk.boneInverses[i].elements; for (let r = 0; r < 3; r++) { const x = a[r], y2 = a[4 + r], z = a[8 + r], q = o + r * 4; d[q] = x * b[0] + y2 * b[1] + z * b[2]; d[q + 1] = x * b[4] + y2 * b[5] + z * b[6]; d[q + 2] = x * b[8] + y2 * b[9] + z * b[10]; d[q + 3] = x * b[12] + y2 * b[13] + z * b[14] + a[12 + r] - (r === 0 ? A.x : r === 1 ? A.y : A.z); } } }
  if ((end + size) * 4 > data.length) grow(end + size); data.set(d, end * 4); k.at = end; k.seen = round; return [end, end + size];
}
function grow(n) { const h = Math.max(tex.image.height * 2, Math.ceil(n / W)), was = data; data = new Float32Array(W * h * 4); data.set(was); tex.dispose(); table.value = tex = new THREE.DataTexture(data, W, h, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true; }

/* ---------------- just before the picture ---------------- */
let round = 0; export const seen = { people: 0, pieces: 0, calls: 0, ms: 0 }; const fr = new THREE.Frustum(), M = new THREE.Matrix4(), ball = new THREE.Sphere();
const near = (a, b) => renderer.arena.pageOf(a.geometry) - renderer.arena.pageOf(b.geometry);
function gather(camera) {
  const t0 = performance.now(), E = camera.matrixWorld.elements, ax = Math.round(E[12] / GRID) * GRID, ay = Math.round(E[13] / GRID) * GRID, az = Math.round(E[14] / GRID) * GRID; if (A.x !== ax || A.y !== ay || A.z !== az) { A.set(ax, ay, az); stamp++; } round++;
  for (const k in lots) lots[k].crowd.length = 0; fr.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); let end = LIST; seen.people = 0;
  for (const F of people()) {
    if (!F.joined) continue; let up = F.root, there = true; while (up && up !== scene) { if (!up.visible) { there = false; break; } up = up.parent; } there = there && up === scene; for (const m of F.parts) m.drawnBy = there; if (!there) continue; // somebody at the plinth, or nowhere, is drawn as three.js draws people
    const R = F.bones[0].matrixWorld.elements, s = F.scale || 1; ball.center.set(R[12], R[13], R[14]); /* the hips and not the root: whoever has been thrown (js/anim/ragdoll.js) lies metres from where they stood */ ball.radius = 2.1 * s; const inSight = fr.intersectsSphere(ball); let any = false;
    for (const m of F.parts) {
      if (!m.visible || !(inSight || m.castShadow)) continue; const u = m.geometry.userData, G = m.geometry, all = u.thin ? u.full : G.index.count, inked = m.userData.ink, dy = m.userData.flesh; const g = m === F.face ? twin(G) : G, [at, e] = block(F, m.skeleton, end); end = e;
      if (inSight) { any = true; const lot = inked ? (dy ? lots.line : lots.ink) : !dy ? lots.mat : m === F.face ? lots.face : lots.flesh; if (u.thin && F.rough) add(lot, g, u.far[0], u.far[1], at); else if (u.thin && F.coarse) add(lot, g, u.full, u.thin, at); else add(lot, g, 0, all, at); }
      if (m.castShadow && Q.shadow) { const lot = dy ? lots.fleshShade : lots.matShade; if (!u.thin || F.close) add(lot, g, 0, all, at); else if (F.coarse) add(lot, g, u.far[0], u.far[1], at); else add(lot, g, u.full, u.thin, at); }
    } if (any) seen.people++;
  }
  let n = 0; for (const k in lots) { const o = lots[k], l = o.crowd; o.visible = l.length > 0; if (!l.length) continue; if (l.length > 1) l.sort(near); if (n + l.length > LIST) l.length = LIST - n; o.crowd.from = n; for (const e of l) data[n++ * 4] = e.who; o.geometry = l[0].geometry; o.matrixWorld.makeTranslation(ax, ay, az); }
  seen.pieces = n; if (n) send(Math.ceil(end / W)); seen.ms = performance.now() - t0;
}
function send(rows) {
  let t = renderer.properties.get(tex).__webglTexture; if (!t || tex.version > (renderer.properties.get(tex).__version || 0)) { renderer.initTexture(tex); t = renderer.properties.get(tex).__webglTexture; return; }
  const gl = renderer.getContext(); renderer.state.activeTexture(gl.TEXTURE0); renderer.state.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W, rows, gl.RGBA, gl.FLOAT, data, 0);
}
/** For the checks (tools/engine.mjs): draw them all the old way, or not. */
export function apart(v) { if (!lots) return; for (const F of people()) if (v) { F.joined = false; for (const m of F.parts) m.drawnBy = false; } else if (F.dyes && !F.alone) F.joined = true; }
