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
import * as THREE from "three"; import { paint, ink } from "./paint.js"; import { Q } from "./gfx.js"; import { bendAll } from "./looks.js"; import { hangOn } from "./drape.js";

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
/* The sculptor let only the long tails hang from a bone of their own, and everybody else's hair was a helmet. The ends of the rest are given to the same two (hair.js): [where it begins to be loose, where it is as loose as it gets, and how loose that is]. */
const LOOSE = { hairTousled: [0.13, -0.03, 0.6], hairSpiky: [0.11, -0.03, 0.42], hairShort: [0.12, -0.03, 0.5], hairBob: [0.1, -0.08, 0.7], hairLong: [0.1, -0.12, 0.92], hairSideTail: [0.1, -0.12, 0.92], hairTwinTails: [0.13, -0.05, 0.9] };
/** Several parts as plain arrays. list: [name, { dye, keep(x, y, z), bend(p), tint(x, y, z), tag }]; hair and caps are kept about the head's own joint. */
function gather(list, body, lo) {
  const B = D.j.bodies[body], SC = D.j.scale / 32767, vs = list.map(([n, o]) => ({ o: o || {}, n, q: view(D.j.parts[n], lo) })), V = vs.reduce((s, e) => s + e.q.v, 0), R = { p: new Float32Array(V * 3), n: new Float32Array(V * 3), t: new Float32Array(V * 2), j: new Uint8Array(V * 4), w: new Float32Array(V * 4), dye: new Float32Array(V), aux: new Float32Array(V * 3), i: [], tg: null, skin: 0, loose: [] }; let b = 0;
  for (const { o, n, q } of vs) {
    const hd = /^(hair|cap)/.test(n), g = hd ? B.g : 1, O = hd ? B.J[4] : [0, 0, 0]; for (let k = 0; k < q.v; k++) { const K = b + k; for (let c = 0; c < 3; c++) { R.p[K * 3 + c] = q.p[k * 3 + c] * SC * g + O[c]; R.n[K * 3 + c] = q.n[k * 4 + c] / 127; } R.t[K * 2] = q.t[k * 2] / 65535; R.t[K * 2 + 1] = q.t[k * 2 + 1] / 65535; for (let c = 0; c < 4; c++) { R.j[K * 4 + c] = q.j[k * 4 + c]; R.w[K * 4 + c] = q.w[k * 4 + c] / 255; } R.dye[K] = o.dye == null ? q.d[k * 2] : o.dye; R.aux[K * 3 + 1] = q.d[k * 2 + 1] / 200; }
    if (o.tint) { R.c = R.c || new Float32Array(V * 3).fill(1); for (let k = b; k < b + q.v; k++) { const c = o.tint(R.p[k * 3] - O[0], R.p[k * 3 + 1] - O[1], R.p[k * 3 + 2] - O[2]); R.c[k * 3] = c[0]; R.c[k * 3 + 1] = c[1]; R.c[k * 3 + 2] = c[2]; } }
    if (o.bend || o.limb) bendAll(R.p, R.n, b, b + q.v, hd ? (p) => { for (let c = 0; c < 3; c++) p[c] -= O[c]; o.bend(p); for (let c = 0; c < 3; c++) p[c] += O[c]; } : (p, i) => {
      if (o.bend) o.bend(p, i);
      if (o.limb) o.limb(p, i, R.j, R.w);
    }); // what has been done to this one body (looks.js)
    /* a skirt is carried by the thigh nearest it. The sculptor gave it mostly to the hips, and at a run your knee came out through the front of it */
    if (/^(frock|dress)/.test(n)) { const y0 = B.J[0][1] + 0.02; for (let k = 0; k < q.v; k++) { const K = b + k, y = R.p[K * 3 + 1]; if (y >= y0) continue; const leg = 0.88 * Math.min(1, (y0 - y) / 0.2), r = Math.max(0, Math.min(1, 0.5 + R.p[K * 3] / 0.12)); R.j.set([0, 11, 14, 0], K * 4); R.w.set([1 - leg, leg * (1 - r), leg * r, 0], K * 4); } }
    if (HEMS.test(n)) R.loose.push([b, b + q.v]);
    if (LOOSE[n]) { const [y0, y1, most] = LOOSE[n]; for (let k = 0; k < q.v; k++) { // how much of a lock is the wind's: none at the crown, the most at its ends, and little of what lies on the face
      const K = (b + k) * 4, y = q.p[k * 3 + 1] * SC, z = q.p[k * 3 + 2] * SC; let on = 0, tip = 0; for (let c = 0; c < 4; c++) { if (R.j[K + c] === 20) on += R.w[K + c]; else if (R.j[K + c] === 21) tip += R.w[K + c]; } const had = on + tip, u = Math.max(0, Math.min(1, (y0 - y) / (y0 - y1))), f = Math.max(0, Math.min(1, (z + 0.1) / 0.12)), s = Math.max(had, u * u * (3 - 2 * u) * most * (0.25 + 0.75 * f)); if (s < 0.01) continue; const r = had ? tip / had : 0; R.j.set([4, 20, 21, 0], K); R.w.set([1 - s, s * (1 - r), s * r, 0], K); } }
    for (let k = 0; k < q.i.length; k += 3) { const x = q.i[k], y = q.i[k + 1], z = q.i[k + 2]; if (o.keep) { let X = 0, Y = 0, Z = 0; for (const e of [x, y, z]) { X += q.p[e * 3]; Y += q.p[e * 3 + 1]; Z += q.p[e * 3 + 2]; } const s = SC / 3; if (!o.keep(X * s, Y * s, Z * s)) continue; } R.i.push(b + x, b + y, b + z); }
    if (q.tg) { R.tg = q.tg.map((g2) => { const a = new Float32Array(V * 3); for (let k = 0; k < q.v * 3; k++) a[b * 3 + k] = g2[k] / 32767 * 0.1; return a; }); R.skin = q.skin; } b += q.v;
  }
  return R;
}
/* What hangs (drape.js): the rest is cut close. How a sculpt is asked where it is on the body everything is cut for. */
const HEMS = /^(shirt|frock|dress)[FMC]$/, plain = (body) => ({ S: Array.from({ length: 22 }, () => [1, 1, 1]), J: D.j.bodies[body].R }), flat = (R, body) => { const f = plain(body), V = R.p.length / 3, p = new Float32Array(V * 3), n = new Float32Array(V * 3); settle(R, V, fitTo(body, f).inv.map((m) => m.elements), f, p, n); return p; };
const hems = new Map(), named = (list, body) => body + "|" + list.map(([n, o]) => n + (o && o.dye != null ? "~" + o.dye : "") + (o && o.tag ? "~" + o.tag : "")).join();
/** Whatever hangs in a list of parts: { p, j, w }, or null. */
export function hemsOf(list, body) { const l = list.filter(([n]) => HEMS.test(n)); if (!l.length) return null; const key = named(l, body); let e = hems.get(key); if (!e) { const R = gather(l, body, true); e = { p: flat(R, body), j: R.j, w: R.w }; if (hems.size > 60) hems.clear(); hems.set(key, e); } return e; }
/** Give the net what is loose. */
const net = (R, T, j, w, spec, base) => { for (const [a, b] of R.loose) for (let k = a; k < b; k++) hangOn(j, w, k * 4, T[k * 3], T[k * 3 + 1], T[k * 3 + 2], spec, base); };
const cache = new Map(); // shapes are shared: whoever wears the same things has the same one
function shape(key, make) { let e = cache.get(key); if (!e) { if (cache.size > 70) for (const [k, q] of cache) if (!q.n) { q.g.dispose(); if (q.line && q.line !== q.g) q.line.dispose(); cache.delete(k); if (cache.size < 50) break; } e = make(); e.n = 0; cache.set(key, e); } e.n++; return e; }
export const release = (e) => { e.n--; };
const F32 = (a, n) => new THREE.BufferAttribute(a, n);
function geometry(R) { const g = new THREE.BufferGeometry(); g.setAttribute("position", F32(R.p, 3)); g.setAttribute("normal", F32(R.n, 3)); g.setAttribute("uv", F32(R.t, 2)); g.setAttribute("color", F32(R.c || new Float32Array(R.p.length).fill(1), 3)); g.setAttribute("aux", F32(R.aux, 3)); g.setAttribute("dye", F32(R.dye, 1)); g.setAttribute("skinIndex", new THREE.BufferAttribute(R.j, 4)); g.setAttribute("skinWeight", F32(R.w, 4)); g.setIndex(R.i.length && R.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(R.i, 1) : new THREE.Uint16BufferAttribute(R.i, 1)); return g; }
/** The body and what it has on. */
export function clothed(list, body, spec) { const key = named(list, body) + (spec ? "|" + spec.key : ""); return shape(key, () => { const R = gather(list, body, false); if (!spec || !R.loose.length) return { g: geometry(R) }; const was = { j: R.j.slice(), w: R.w.slice() }; net(R, flat(R, body), R.j, R.w, spec, 28); const g = geometry(R); g.userData.was = was; return { g }; }); }
/** A face, able to blink, smile, scowl, wince and talk; its ink goes round the skin and not round the lashes. */
export function face(which, bend, tag) { return shape("face" + which + (bend ? "~" + tag : ""), () => { const R = gather([["face" + which]], which, false); if (bend) { // the pulls are bent as well: where a lid goes when it shuts is on the new eye and not on the old one
    const at = (p, i) => bend(p, R.dye[i], R.dye[i] === 0 && R.t[i * 2 + 1] > GLINT[1] && R.t[i * 2 + 1] < GLINT[3] && R.t[i * 2] < GLINT[2]), was = R.p.slice(), q = [0, 0, 0], n = was.length / 3; bendAll(R.p, R.n, 0, n, at); for (const g of R.tg) for (let i = 0; i < n; i++) { const o = i * 3; if (!g[o] && !g[o + 1] && !g[o + 2]) continue; for (let c = 0; c < 3; c++) q[c] = was[o + c] + g[o + c]; at(q, i); for (let c = 0; c < 3; c++) g[o + c] = q[c] - R.p[o + c]; } }
  const g = geometry(R); g.morphTargetsRelative = true; g.morphAttributes.position = R.tg.map((a) => F32(a, 3)); const line = new THREE.BufferGeometry(); for (const k of ["position", "normal", "color", "dye", "skinIndex", "skinWeight"]) line.setAttribute(k, g.getAttribute(k)); line.setIndex(R.i.slice(0, R.skin)); return { g, line }; }); }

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
/* On the sheet: the two spots of light that lie before the irises. */
const GLINT = [1550 / 2048, 1682 / 2048, 1770 / 2048, 1772 / 2048];
/** Close a hand on something, or let it hang. side -1 left, 1 right; k 0..1. */
export function close(F, side, k) { const o = side < 0 ? 0 : 3, f = F.fingers; if (!f) return; f[o].rotation.z = -side * 1.15 * k; f[o + 1].rotation.z = -side * 1.35 * k; f[o + 2].rotation.set(-0.8 * k, side * 0.05 * k, side * 0.2 * k); /* the thumb goes down over the fingers: it used to stick out of every fist there was */ }

/* ---------------- a body for a crowd ---------------- */
const DOT = [1984 / 2048, 1728 / 2048];
/** Corners of a sculpt (R: p, n, j, w) where they are when it stands at rest in our stance; E is fitTo's matrices. j and w, if given, are told which of our own bones they hang on. */
function settle(R, V, E, fit, p, n, j, w) {
  for (let k = 0; k < V; k++) { const x = R.p[k * 3], y = R.p[k * 3 + 1], z = R.p[k * 3 + 2], a = R.n[k * 3], b = R.n[k * 3 + 1], d = R.n[k * 3 + 2]; for (let q = 0; q < 4; q++) { const W = R.w[k * 4 + q]; if (!W) continue; const i = R.j[k * 4 + q], h = i < 22 ? i : EXTRA[i - 22], e = E[h], J = fit.J[h]; for (let r = 0; r < 3; r++) { p[k * 3 + r] += W * (e[r] * x + e[4 + r] * y + e[8 + r] * z + e[12 + r] + J[r]); n[k * 3 + r] += W * (e[r] * a + e[4 + r] * b + e[8 + r] * d); } if (j) { j[k * 4 + q] = h; w[k * 4 + q] = W; } } const l = Math.hypot(n[k * 3], n[k * 3 + 1], n[k * 3 + 2]) || 1; for (let r = 0; r < 3; r++) n[k * 3 + r] /= l; }
}
/** The same for a shape already made (clothed), for whoever wants to know where on a body it is (coat.js). */
export function atRest(g, body, fit) { const A = g.attributes, V = A.position.count, p = new Float32Array(V * 3), n = new Float32Array(V * 3), o = g.userData.was; settle({ p: A.position.array, n: A.normal.array, j: o ? o.j : A.skinIndex.array, w: o ? o.w : A.skinWeight.array }, V, fitTo(body, fit).inv.map((m) => m.elements), fit, p, n); return { p, n }; }
/** Thinned parts and the tailor's work (g, already let out) in one shape at rest in our stance: one draw for one person. */
export function crowdShape(list, body, fit, g, spec) {
  const R = gather(list, body, true), { inv } = fitTo(body, fit), V = R.p.length / 3, G = g.p.length / 3, N = V + G, p = new Float32Array(N * 3), n = new Float32Array(N * 3), t = new Float32Array(N * 2), c = new Float32Array(N * 3).fill(1), aux = new Float32Array(N * 3), dye = new Float32Array(N), j = new Uint8Array(N * 4), w = new Float32Array(N * 4), E = inv.map((m) => m.elements);
  settle(R, V, E, fit, p, n, j, w); if (spec && R.loose.length) net(R, flat(R, body), j, w, spec, 22);
  t.set(R.t); aux.set(R.aux); dye.set(R.dye); p.set(g.p, V * 3); n.set(g.n, V * 3); c.set(g.c, V * 3); aux.set(g.a, V * 3); j.set(g.si, V * 4); w.set(g.sw, V * 4); for (let k = V; k < N; k++) { t[k * 2] = DOT[0]; t[k * 2 + 1] = DOT[1]; }
  const i = R.i; for (const q of g.i) i.push(q + V); const o = geometry({ p, n, t, aux, dye, j, w, i }); o.getAttribute("color").array.set(c); return o;
}

/* ---------------- paint ---------------- */
/* Plain cloth is finished: a dark band at the hem and the cuffs with a line of thread over it, out of the cloth's own dye. By where it is on the sheet, which is where it was sewn: so it sits at the hem of
   a frock and the cuff of a shirt on a child, a smith or somebody seven feet tall, and nothing here knows how long an arm is. */
const TRIM = `
      if ((di == 6 || di == 8 || di == 9) && k < 0.5) { vec2 at = vMapUv * 2048.0; float to = 1e4; /* how far it is to where the cloth ends, on the sheet */
        if (at.x < 768.0 && at.y > 410.0 && at.y < 735.0) to = 730.0 - at.y; else if (at.x < 768.0 && at.y > 200.0 && at.y < 400.0 && (at.x < 198.0 || at.x > 570.0)) to = (396.0 - at.y) * 1.4; else if (at.x < 512.0 && at.y > 768.0 && at.y < 992.0 && (at.x < 158.0 || at.x > 354.0)) to = (988.0 - at.y) * 1.5; else if (at.x < 512.0 && at.y > 1150.0 && at.y < 1258.0) to = 1256.0 - at.y;
        float fw = max(fwidth(at.y), 0.75), dark = dot(uDye[di], vec3(0.3, 0.6, 0.1)); vec3 band = dark < 0.07 ? uDye[di] * 2.4 + 0.05 : uDye[di] * uDye[di] * vec3(0.55, 0.45, 0.6) + uDye[di] * 0.12; float sh = dot(diffuseColor.rgb, vec3(0.33)) / max(dot(uDye[di], vec3(0.33)), 0.01);
        diffuseColor.rgb = mix(diffuseColor.rgb, band * sh, smoothstep(44.0 + fw, 44.0 - fw, to)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.6, 0.45, 0.22) * sh, smoothstep(4.0 + fw, 4.0, abs(to - 55.0)) * 0.85); }
      if (di == 2) diffuseColor.rgb *= 0.86 + 0.26 * vn(vec2(vMapUv.x * 210.0, vMapUv.y * 5.0));`;
/* What light does on each, laid over the steps everything here is painted in. Hair is strands: it shines in a ring round the head, square to the way it is combed, broken from lock to lock, with a second and
   warmer one under it, and is darker beneath. In cloth the shade is a deeper dye and never a greyer one. All of it by which way the surface faces and not by where on a body it is. */
const STUFF = `{ int dj = int(vDye + 0.5); vec3 up3 = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); float sunny = clamp(dot(reflectedLight.directDiffuse, vec3(0.33)) / max(dot(diffuseColor.rgb, vec3(0.33)), 0.01), 0.0, 1.0);
        if (dj == 2) { vec3 T = up3 - Nn * dot(up3, Nn); T /= max(length(T), 0.05); float lock = vn(vec2(vMapUv.x * 95.0, 3.0)) - 0.5, fine = vn(vec2(vMapUv.x * 420.0, 7.0)) - 0.5, th = dot(T, normalize(L * 0.55 + V + up3 * 0.35)); float a = th + lock * 0.2 + fine * 0.07, face = smoothstep(0.1, 0.5, dot(Nn, V));
          float ring = smoothstep(0.115, 0.07, abs(a - 0.02)), under = smoothstep(0.2, 0.06, abs(a + 0.24)); vec3 hue = diffuseColor.rgb / max(max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), 0.04);
          outgoingLight *= mix(vec3(0.74, 0.72, 0.82), vec3(1.0), smoothstep(-0.55, 0.35, dot(Nn, up3))); outgoingLight += (ring * (hue * 0.34 + diffuseColor.rgb * 0.9 + 0.05) + under * (diffuseColor.rgb * 0.5 + hue * 0.03)) * face * (0.3 + 0.7 * sunny) * (1.0 - uNight * 0.7); }
        else if (dj > 5) { vec3 hue = diffuseColor.rgb / max(max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), 0.04); outgoingLight *= mix(vec3(1.0), mix(vec3(1.0), hue, 0.5) * 1.12, (1.0 - sunny) * 0.8); outgoingLight *= mix(vec3(0.84, 0.83, 0.9), vec3(1.0), smoothstep(-0.7, 0.2, dot(Nn, up3))); } }`;
/** dyes: twelve colours, by slot: 0 none, 1 skin, 2 hair, 3 iris, 4 lash, 5 brow, 6 top, 7 legs, 8 sleeves, 9 frock and 10 boots (only where the cloth is grey), 11 gloves. */
export function dyed(o, dyes, eye) {
  const m = paint(Object.assign({ local: true, map: atlas, double: true }, o)), was = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = (sh, r) => {
    was(sh, r); sh.uniforms.uDye = dyes; sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float dye; varying float vDye;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvDye = dye;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 uDye[12]; varying float vDye;").replace("#include <map_fragment>", `#include <map_fragment>
      { int di = int(vDye + 0.5); float k = 0.0;
        /* What lies on the skull under the locks was painted at half their light, and lashes nearly black: a parting in fair hair showed a grey patch, and no lash was ever the colour it was given. Both are brought up to the light of the locks, most of the drawing in them kept. */
        if (di == 2 && vMapUv.x > 0.5 && vMapUv.x < 0.625 && vMapUv.y > 0.75 && vMapUv.y < 0.875) diffuseColor.rgb = mix(vec3(0.62), diffuseColor.rgb * 2.2, 0.35); else if (di == 4) diffuseColor.rgb = min(diffuseColor.rgb * 3.6 + 0.16, vec3(1.0));
        if (di == 9 || di == 10) { vec3 q = diffuseColor.rgb; float hi = max(q.r, max(q.g, q.b)), lo = min(q.r, min(q.g, q.b)); k = smoothstep(0.07, 0.16, (hi - lo) / (hi + 1e-4)); } if (di > 5 && di < 10) diffuseColor.rgb *= mix(vec3(1.0), diffuseColor.rgb, 0.75 * (1.0 - k)); /* the folds the sculptor drew were for a paler light than ours */ diffuseColor.rgb *= mix(uDye[di], vec3(1.0), k); ${TRIM} }`);
    sh.fragmentShader = sh.fragmentShader.replace("outgoingLight = mix(outgoingLight, uTint.rgb, uTint.a);", STUFF + "\n      outgoingLight = mix(outgoingLight, uTint.rgb, uTint.a);");
    if (eye) {
      sh.fragmentShader = "#define TMB_PORTRAIT\n" + sh.fragmentShader;
      Object.assign(sh.uniforms, eye); sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\n" + EYE_PARS).replace("#include <map_fragment>", `#include <map_fragment>\n${EYE}`).replace("#include <alphatest_fragment>", ""); }
  };
  m.customProgramCacheKey = () => key() + "_dye" + (eye ? "_eye" : ""); return m;
}
/** What an eye of your own is told: uEye: right, left, inner ring, pupil, lips, blush, white. uEyeK: [inner ring, pupil size, its shape, glint], [outer ring, lips, blush, freckles], [light, lip fullness, whose face, 0]. */
export const eyesOwn = () => ({ uEye: { value: Array.from({ length: 7 }, () => new THREE.Vector3(1, 1, 1)) }, uEyeK: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] } });
/* The painted eye was fifty-seven dots across, for everybody. Yours is worked out for every dot it is drawn with, however near the camera comes: the shade of the lid, threads, a ring inside and a ring
   outside, light lying in the bowl of it, and a pupil of one shape or another. It is laid where the painted one was, on the same sheet, so blinking and looking about are none of its business.
   Lips, a blush and freckles go on the same way. This stands before the dyes and gives the plain colour, since what is on the sheet has been multiplied by them already. */
const EYE_PARS = "uniform vec3 uEye[7]; uniform vec4 uEyeK[3]; float eh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }";
const EYE = `{ int ei = int(vDye + 0.5); vec2 at = vMapUv * 2048.0; float fw = max(fwidth(at.x), fwidth(at.y)) / 29.0; /* asked here, where every dot of four asks it */
  if (ei == 3) { float left = step(1664.0, at.x); vec2 q = (at - vec2(mix(1600.4, 1727.6, left), 1600.5)) / vec2(28.8, 32.2); float r = length(q); if (r > 1.0) discard; vec3 E = uEye[left > 0.5 ? 0 : 1];
    float an = atan(q.y, q.x), th = 0.5 + 0.5 * sin(an * 23.0 + sin(an * 7.0) * 2.4) * sin(an * 11.0 + 1.3); vec3 c = E * mix(0.62, 1.3, smoothstep(-0.35, 0.9, q.y)); c *= 1.0 + (th - 0.5) * 0.34 * smoothstep(0.3, 0.55, r) * smoothstep(1.0, 0.8, r);
    c = mix(c, uEye[2] * mix(0.8, 1.35, smoothstep(-0.4, 0.5, q.y)), uEyeK[0].x * smoothstep(0.7, 0.4, r + (th - 0.5) * 0.12));
    vec2 b = (q - vec2(0.0, 0.6)) * vec2(1.25, 2.1); c += (E * 0.75 + 0.2) * uEyeK[2].x * smoothstep(1.0, 0.25, length(b)) * smoothstep(1.0, 0.86, r);
    c = mix(c, E * 0.1 + 0.012, 0.9 * smoothstep(-0.12, -0.62, q.y + q.x * q.x * 0.35)); c *= 1.0 - (0.35 + 0.6 * uEyeK[1].x) * smoothstep(0.76 - fw, 0.95, r);
    vec2 p = q / (1.0 + uEyeK[0].y * 0.55), a = abs(p); int k = int(uEyeK[0].z + 0.5); float d = k == 0 ? length(p / vec2(0.29, 0.4)) : k == 1 ? length(p / vec2(0.36, 0.33)) : k == 2 ? a.x / (0.17 * max(1.0 - p.y * p.y / 0.4, 0.001)) + step(0.4, p.y * p.y) * 9.0 : k == 3 ? pow(a.x / 0.44, 0.62) + pow(a.y / 0.46, 0.62) : 0.0;
    if (k == 4) { vec2 h = vec2(a.x, 0.1 - p.y) * 2.9; float w = h.x * h.x + h.y * h.y - 0.55; d = 1.0 + (w * w * w - h.x * h.x * h.y * h.y * h.y) * 3.0; }
    else if (k == 5) d = a.x / 0.34 + a.y / 0.48;
    else if (k == 6) d = abs(length(p) - 0.32) / 0.105;
    else if (k == 7) d = max(min(a.x,a.y) / 0.13, max(a.x,a.y) / 0.43);
    else if (k == 8) d = length(p / vec2(0.53,0.15));
    else if (k == 9) d = max(a.x, dot(a,vec2(0.5,0.866))) / 0.35;
    else if (k == 10) d = max(length(p) / 0.42, 2.0 - length(p-vec2(0.19,-0.09)) / 0.33);
    else if (k == 11) d = length(p) / (0.35 + 0.095*cos(5.0*an));
    else if (k == 12) d = length(p) / (0.37 + 0.11*cos(8.0*an));
    else if (k == 13) d = max(p.y, 0.866*a.x - 0.5*p.y) / 0.26;
    else if (k == 14) d = max(a.y / 0.41, a.x / (0.095 + 0.68*a.y));
    float e = min(0.5, fw * 3.0) + 0.03; c = mix(uEye[3], c, smoothstep(1.0 - e, 1.0 + e, d));
    // A reflected arc along the lower iris, broken at the pupil.
    float arc = (1.0 - smoothstep(0.035, 0.105 + min(fw, 0.1), abs(r - 0.71))) * smoothstep(0.36, 0.68, q.y);
    c += (0.3 + E) * arc * uEyeK[0].w * 0.75;
    c += vec3(0.85) * uEyeK[0].w * (1.0 - smoothstep(0.055, 0.095 + min(fw, 0.1), length(q - vec2(-0.39, 0.37))));
    c = mix(c, vec3(1.25), smoothstep(1.0, 0.7, length((q - vec2(0.3, 0.5)) / vec2(0.13, 0.12))) * smoothstep(0.0, 0.3, uEyeK[0].w)); diffuseColor = vec4(c, 1.0); }
  else if (ei == 0 && at.y > 1682.0 && at.y < 1772.0 && at.x < 1770.0) { float left = step(1664.0, at.x); vec2 q = at - vec2(mix(1576.5, 1704.8, left) + 7.0, 1718.0); q = vec2(q.x * 0.83 + q.y * 0.56, q.y * 0.83 - q.x * 0.56) / vec2(9.5, 6.4) / (0.45 + uEyeK[0].w * 1.1); if (uEyeK[0].w < 0.02 || dot(q, q) > 1.0) discard; diffuseColor = vec4(1.3, 1.3, 1.3, 1.0); }
  else { if (diffuseColor.a < 0.5) discard; if (ei == 0 && at.x > 1790.0 && at.y > 1550.0 && at.y < 1656.0) diffuseColor.rgb *= uEye[6];
    if (ei == 1 && at.x > 1024.0 && at.y > 1024.0 && at.y < 1536.0) { float man = uEyeK[2].z; vec2 q = at - vec2(mix(1280.4, 1791.6, man), mix(1411.0, 1411.5, man)); float bow = q.y < 0.0 ? 1.0 + 0.35 * smoothstep(5.0, 0.0, abs(q.x)) : 0.85; vec2 l = q / vec2(mix(22.0, 25.0, man), (4.6 + 3.2 * uEyeK[2].y) / bow); float lp = smoothstep(1.0, 0.62, length(l) + l.x * l.x * 0.25), seam = smoothstep(1.6, 0.4, abs(q.y)) * smoothstep(21.0, 12.0, abs(q.x));
      diffuseColor.rgb = mix(diffuseColor.rgb, uEye[4] / max(uDye[1], vec3(0.02)) * (1.0 - 0.45 * seam), lp * uEyeK[1].y * 0.85);
      // Painted planes of the face. The atlas follows the expression mesh.
      vec2 cheek = (vec2(abs(q.x), q.y) - vec2(85.0, -51.0)) / vec2(51.0, 28.0);
      diffuseColor.rgb *= mix(vec3(1.0), vec3(1.045, 0.83, 0.79), exp(-dot(cheek, cheek)));
      vec2 lipShade = (q - vec2(0.0, 6.0)) / vec2(15.0, 3.8);
      diffuseColor.rgb *= 1.0 - vec3(0.09, 0.18, 0.17) * exp(-dot(lipShade, lipShade));
      vec2 b = (vec2(abs(q.x), q.y) - vec2(92.0, -54.0)) / vec2(44.0, 30.0); diffuseColor.rgb = mix(diffuseColor.rgb, uEye[5] / max(uDye[1], vec3(0.02)), uEyeK[1].z * 0.6 * exp(-dot(b, b) * 1.6));
      if (uEyeK[1].w > 0.01) { vec2 g = q / 8.5, i = floor(g), j = vec2(eh(i), eh(i + 7.0)) * 0.6 + 0.2; float fz = exp(-pow((abs(q.x) - 58.0) / 46.0, 2.0) - pow((q.y + 56.0) / 22.0, 2.0)), on = step(1.0 - fz * uEyeK[1].w, eh(i + 3.0)); diffuseColor.rgb *= 1.0 - vec3(0.2, 0.42, 0.5) * on * smoothstep(0.24, 0.1, length(fract(g) - j)); } } } }`;
/** The ink round a dyed figure, in a dark of its own colour: brown round skin, near-black round dark hair. */
export function dyedInk(dyes) {
  const m = ink(0.003), was = m.onBeforeCompile; /* half that round hair: every lock has its own, and drawn as thick as an arm's they were a scribble */ m.onBeforeCompile = (sh, r) => {
    was(sh, r); sh.uniforms.uDye = dyes; sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float dye; varying float vDye;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvDye = dye;").replace("* uWide *", "* uWide * (abs(dye - 2.0) < 0.5 ? 0.5 : 1.0) *");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 uDye[12]; varying float vDye;").replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= uDye[int(vDye + 0.5)] * 0.9 + 0.03;");
  }; m.customProgramCacheKey = () => "ink_dye"; return m;
}
