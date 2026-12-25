/* body.js — the sculpted people: heads, hands, hair and clothes, put on our bones.
 *
 * The shapes are the VRoid Project's sample models, which it gave to everybody (CC0; assets/models/CREDITS.md). What was
 * a dozen separate figures is taken apart by tools/bake-body.py into parts that all fit the same three bodies, thinned
 * twice, and packed with one sheet of paint. Here a figure is put together from those parts.
 *
 * Upgraded for this game: every part is dyed as it is drawn (an attribute says which dye, the figure holds the colours),
 * so one shape serves everybody who wears it; the sculpt keeps the arms-out stance it was made in and is brought to ours by
 * its bones, which keeps armpits whole; tall, small, thin and broad are done there too; and people.js cuts belts, plates
 * and skirts from the sculpt's own measurements. If the files do not come, people.js draws the old figures instead. */
import * as THREE from "three"; import { paint, ink } from "./paint.js"; import { Q } from "./gfx.js";

let D = null, atlas = null; const url = (f) => new URL("../assets/models/" + f, import.meta.url);
/** Resolves true when the sculpts are here, false when they are not coming. Never throws. */
export const ready = () => (loading = loading || load().catch(() => false)); let loading = null;
async function load() {
  const [j, b] = await Promise.all([fetch(url("people.json")).then((r) => { if (!r.ok) throw r; return r.json(); }), fetch(url("people.bin")).then((r) => { if (!r.ok) throw r; return r.arrayBuffer(); })]);
  const img = new Image(); img.src = url("people.webp"); await img.decode(); let sheet = img; if (Q.tex && Q.tex <= 256) { sheet = document.createElement("canvas"); sheet.width = sheet.height = 1024; sheet.getContext("2d").drawImage(img, 0, 0, 1024, 1024); } atlas = new THREE.Texture(sheet); atlas.colorSpace = THREE.SRGBColorSpace; atlas.flipY = false; atlas.anisotropy = 4; atlas.generateMipmaps = true; atlas.minFilter = THREE.LinearMipmapLinearFilter; atlas.needsUpdate = true;
  for (const k in j.bodies) { const B = j.bodies[k]; let lo = 9; const p = j.parts["boots" + (k === "M" ? "M" : "F")], v = new Int16Array(b, p.p, p.v * 3); for (let i = 1; i < v.length; i += 3) lo = Math.min(lo, v[i] / 32767 * j.scale); B.sole = B.J[13][1] - lo; } D = { j, b }; return true;
}
export const has = () => !!D;
export const bodyOf = (k) => D.j.bodies[k];

/* ---------------- measures ---------------- */
const TAU = Math.PI * 2;
/** How far out `t` (one of a body's tables) is at height y, angle a; out[0] the radius, out[1] how far back its middle is. */
export function girth(t, y, a, out) { const n = t.r.length; let v = Math.max(0, Math.min(n - 1.001, (y - t.y0) / t.dy)), i = v | 0, f = v - i; let u = ((a / TAU % 1) + 1) % 1 * 32 - 0.5; if (u < 0) u += 32; const p = (u | 0) % 32, q = (p + 1) % 32, g = u - (u | 0), A = t.r[i], B = t.r[i + 1]; out[0] = ((A[p] * (1 - g) + A[q] * g) * (1 - f) + (B[p] * (1 - g) + B[q] * g) * f) / 2000; out[1] = (t.z[i] * (1 - f) + t.z[i + 1] * f) / 2000; return out; }

/* ---------------- parts ---------------- */
const view = (e, lo) => { const b = D.b, v = e.v; return { v: lo ? e.n1 : v, p: new Int16Array(b, e.p, v * 3), n: new Int8Array(b, e.n, v * 4), t: new Uint16Array(b, e.t, v * 2), j: new Uint8Array(b, e.j, v * 4), w: new Uint8Array(b, e.w, v * 4), d: new Uint8Array(b, e.d, v * 2), i: lo ? new Uint16Array(b, e.l1, e.i1) : new Uint16Array(b, e.l0, e.i0), tg: e.tg && e.tg.map((o) => new Int16Array(b, o, v * 3)), skin: e.skin }; };
/** Several parts as plain arrays. list: [name, { dye, keep(x, y, z) }]; hair and caps are kept about the head's own joint. */
function gather(list, body, lo) {
  const B = D.j.bodies[body], SC = D.j.scale / 32767, vs = list.map(([n, o]) => ({ o: o || {}, n, q: view(D.j.parts[n], lo) })), V = vs.reduce((s, e) => s + e.q.v, 0), R = { p: new Float32Array(V * 3), n: new Float32Array(V * 3), t: new Float32Array(V * 2), j: new Uint8Array(V * 4), w: new Float32Array(V * 4), dye: new Float32Array(V), aux: new Float32Array(V * 3), i: [], tg: null, skin: 0 }; let b = 0;
  for (const { o, n, q } of vs) {
    const hd = /^(hair|cap)/.test(n), g = hd ? B.g : 1, O = hd ? B.J[4] : [0, 0, 0]; for (let k = 0; k < q.v; k++) { const K = b + k; for (let c = 0; c < 3; c++) { R.p[K * 3 + c] = q.p[k * 3 + c] * SC * g + O[c]; R.n[K * 3 + c] = q.n[k * 4 + c] / 127; } R.t[K * 2] = q.t[k * 2] / 65535; R.t[K * 2 + 1] = q.t[k * 2 + 1] / 65535; for (let c = 0; c < 4; c++) { R.j[K * 4 + c] = q.j[k * 4 + c]; R.w[K * 4 + c] = q.w[k * 4 + c] / 255; } R.dye[K] = o.dye == null ? q.d[k * 2] : o.dye; R.aux[K * 3 + 1] = q.d[k * 2 + 1] / 200; }
    /* a skirt is carried by the thigh nearest it. The sculptor gave it mostly to the hips, and at a run your knee came out through the front of it */
    if (/^(frock|dress)/.test(n)) { const y0 = B.J[0][1] + 0.02; for (let k = 0; k < q.v; k++) { const K = b + k, y = R.p[K * 3 + 1]; if (y >= y0) continue; const leg = 0.88 * Math.min(1, (y0 - y) / 0.2), r = Math.max(0, Math.min(1, 0.5 + R.p[K * 3] / 0.12)); R.j.set([0, 11, 14, 0], K * 4); R.w.set([1 - leg, leg * (1 - r), leg * r, 0], K * 4); } }
    for (let k = 0; k < q.i.length; k += 3) { const x = q.i[k], y = q.i[k + 1], z = q.i[k + 2]; if (o.keep) { let X = 0, Y = 0, Z = 0; for (const e of [x, y, z]) { X += q.p[e * 3]; Y += q.p[e * 3 + 1]; Z += q.p[e * 3 + 2]; } const s = SC / 3; if (!o.keep(X * s, Y * s, Z * s)) continue; } R.i.push(b + x, b + y, b + z); }
    if (q.tg) { R.tg = q.tg.map((g2) => { const a = new Float32Array(V * 3); for (let k = 0; k < q.v * 3; k++) a[b * 3 + k] = g2[k] / 32767 * 0.1; return a; }); R.skin = q.skin; } b += q.v;
  }
  return R;
}
const cache = new Map(); // shapes are shared: whoever wears the same things has the same one
function shape(key, make) { let e = cache.get(key); if (!e) { if (cache.size > 70) for (const [k, q] of cache) if (!q.n) { q.g.dispose(); if (q.line && q.line !== q.g) q.line.dispose(); cache.delete(k); if (cache.size < 50) break; } e = make(); e.n = 0; cache.set(key, e); } e.n++; return e; }
export const release = (e) => { e.n--; };
const F32 = (a, n) => new THREE.BufferAttribute(a, n);
function geometry(R) { const g = new THREE.BufferGeometry(); g.setAttribute("position", F32(R.p, 3)); g.setAttribute("normal", F32(R.n, 3)); g.setAttribute("uv", F32(R.t, 2)); g.setAttribute("color", F32(new Float32Array(R.p.length).fill(1), 3)); g.setAttribute("aux", F32(R.aux, 3)); g.setAttribute("dye", F32(R.dye, 1)); g.setAttribute("skinIndex", new THREE.BufferAttribute(R.j, 4)); g.setAttribute("skinWeight", F32(R.w, 4)); g.setIndex(R.i.length && R.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(R.i, 1) : new THREE.Uint16BufferAttribute(R.i, 1)); return g; }
/** The body and what it has on. */
export function clothed(list, body) { const key = body + "|" + list.map(([n, o]) => n + (o && o.dye != null ? "~" + o.dye : "") + (o && o.keep ? "~" + o.tag : "")).join(); return shape(key, () => ({ g: geometry(gather(list, body, false)) })); }
/** A face, able to blink, smile, scowl, wince and talk; its ink goes round the skin and not round the lashes. */
export function face(which) { return shape("face" + which, () => { const R = gather([["face" + which]], which, false), g = geometry(R); g.morphTargetsRelative = true; g.morphAttributes.position = R.tg.map((a) => F32(a, 3)); const line = new THREE.BufferGeometry(); for (const k of ["position", "normal", "color", "dye", "skinIndex", "skinWeight"]) line.setAttribute(k, g.getAttribute(k)); line.setIndex(R.i.slice(0, R.skin)); return { g, line }; }); }

/* ---------------- on our bones ---------------- */
const EXTRA = [7, 7, 7, 10, 10, 10], HEAD = { F: 1.1, M: 1.05, C: 1.08 };
/** Each bone's own turn and stretch from the sculptor's stance to ours, let out to fit: matrices from sculpt to bone. */
export function fitTo(body, fit) {
  const B = D.j.bodies[body], out = [], at = [], lin = []; for (let i = 0; i < 22; i++) {
    const s = fit.S[i].slice(), b = B.S[i], q = B.Q[i]; if (i === 4) { const h = HEAD[body]; for (let c = 0; c < 3; c++) s[c] *= h; } if (i === 13 || i === 16) { s[0] *= 1.04; s[1] *= 0.083 / B.sole; s[2] *= 1.02; } if (i > 16) s.fill(1);
    const L = i > 19 ? lin[4] : [0, 1, 2].map((r) => [0, 1, 2].map((c) => q[r * 3 + c] * s[r] * b[r])); lin.push(L); const J = i > 19 ? B.J[4] : B.J[i], M = new THREE.Matrix4().set(...L[0], 0, ...L[1], 0, ...L[2], 0, 0, 0, 0, 1), o = i > 19 ? fit.J[4].map((v, c) => v - fit.J[i][c]) : [0, 0, 0]; M.multiply(new THREE.Matrix4().makeTranslation(-J[0], -J[1], -J[2])); M.premultiply(new THREE.Matrix4().makeTranslation(...o)); out.push(M);
  }
  EXTRA.forEach((h, i) => { const L = lin[h], J = B.J[22 + i], d = J.map((v, c) => v - B.J[h][c]); at.push(L.map((r) => r[0] * d[0] + r[1] * d[1] + r[2] * d[2])); out.push(new THREE.Matrix4().set(...L[0], 0, ...L[1], 0, ...L[2], 0, 0, 0, 0, 1).multiply(new THREE.Matrix4().makeTranslation(-J[0], -J[1], -J[2]))); });
  return { inv: out, at };
}
export const fingers = (bones, at) => EXTRA.map((h, i) => { const b = new THREE.Bone(); b.position.set(...at[i]); bones[h].add(b); return b; });
/** Close a hand on something, or let it hang. side -1 left, 1 right; k 0..1. */
export function close(F, side, k) { const o = side < 0 ? 0 : 3, f = F.fingers; if (!f) return; f[o].rotation.z = -side * 1.15 * k; f[o + 1].rotation.z = -side * 1.35 * k; f[o + 2].rotation.set(0.25 * k, side * 0.5 * k, -side * 0.55 * k); }

/* ---------------- a body for a crowd ---------------- */
const DOT = [1984 / 2048, 1728 / 2048];
/** Thinned parts and the tailor's work (g, already let out) in one shape at rest in our stance: one draw for one person. */
export function crowdShape(list, body, fit, g) {
  const R = gather(list, body, true), { inv } = fitTo(body, fit), V = R.p.length / 3, G = g.p.length / 3, N = V + G, p = new Float32Array(N * 3), n = new Float32Array(N * 3), t = new Float32Array(N * 2), c = new Float32Array(N * 3).fill(1), aux = new Float32Array(N * 3), dye = new Float32Array(N), j = new Uint8Array(N * 4), w = new Float32Array(N * 4), E = inv.map((m) => m.elements);
  for (let k = 0; k < V; k++) { const x = R.p[k * 3], y = R.p[k * 3 + 1], z = R.p[k * 3 + 2], a = R.n[k * 3], b = R.n[k * 3 + 1], d = R.n[k * 3 + 2]; for (let q = 0; q < 4; q++) { const W = R.w[k * 4 + q]; if (!W) continue; const i = R.j[k * 4 + q], h = i < 22 ? i : EXTRA[i - 22], e = E[h], J = fit.J[h]; for (let r = 0; r < 3; r++) { p[k * 3 + r] += W * (e[r] * x + e[4 + r] * y + e[8 + r] * z + e[12 + r] + J[r]); n[k * 3 + r] += W * (e[r] * a + e[4 + r] * b + e[8 + r] * d); } j[k * 4 + q] = h; w[k * 4 + q] = W; } const l = Math.hypot(n[k * 3], n[k * 3 + 1], n[k * 3 + 2]) || 1; for (let r = 0; r < 3; r++) n[k * 3 + r] /= l; }
  t.set(R.t); aux.set(R.aux); dye.set(R.dye); p.set(g.p, V * 3); n.set(g.n, V * 3); c.set(g.c, V * 3); aux.set(g.a, V * 3); j.set(g.si, V * 4); w.set(g.sw, V * 4); for (let k = V; k < N; k++) { t[k * 2] = DOT[0]; t[k * 2 + 1] = DOT[1]; }
  const i = R.i; for (const q of g.i) i.push(q + V); const o = geometry({ p, n, t, aux, dye, j, w, i }); o.getAttribute("color").array.set(c); return o;
}

/* ---------------- paint ---------------- */
/** dyes: twelve colours, by slot: 0 none, 1 skin, 2 hair, 3 iris, 4 lash, 5 brow, 6 top, 7 legs, 8 sleeves, 9 frock and 10 boots (only where the cloth is grey), 11 gloves. */
export function dyed(o, dyes) {
  const m = paint(Object.assign({ local: true, map: atlas, double: true }, o)), was = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = (sh, r) => {
    was(sh, r); sh.uniforms.uDye = dyes; sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float dye; varying float vDye;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvDye = dye;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 uDye[12]; varying float vDye;").replace("#include <map_fragment>", `#include <map_fragment>
      { int di = int(vDye + 0.5); float k = 0.0; if (di == 9 || di == 10) { vec3 q = diffuseColor.rgb; float hi = max(q.r, max(q.g, q.b)), lo = min(q.r, min(q.g, q.b)); k = smoothstep(0.07, 0.16, (hi - lo) / (hi + 1e-4)); } diffuseColor.rgb *= mix(uDye[di], vec3(1.0), k); }`);
  };
  m.customProgramCacheKey = () => key() + "_dye"; return m;
}
/** The ink round a dyed figure, in a dark of its own colour: brown round skin, near-black round dark hair. */
export function dyedInk(dyes) {
  const m = ink(0.0034), was = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => {
    was(sh, r); sh.uniforms.uDye = dyes; sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float dye; varying float vDye;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvDye = dye;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 uDye[12]; varying float vDye;").replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= uDye[int(vDye + 0.5)] * 0.9 + 0.03;");
  }; m.customProgramCacheKey = () => "ink_dye"; return m;
}
