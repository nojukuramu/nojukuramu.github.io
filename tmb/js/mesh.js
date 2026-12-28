/* mesh.js — geometry written by hand: boxes, tubes, lofts and slabs into one buffer.
 *
 * Every house, tree, sword and person in the game is made here, in code, so there is nothing to download
 * and a coat can be let out by a centimetre. Each vertex carries a colour and `aux`: how much it glows
 * (over 1: only at night, a window), how much it shines, and which scanned surface it is dressed in
 * (surfaces.js; on()). Skinned shapes carry bones as well. */

import * as THREE from "three"; import { L } from "./surfaces.js"; import { noise, smooth, clamp, mulberry, TAU } from "./util.js";

const _c = new THREE.Color(), _v = new THREE.Vector3(), _n = new THREE.Vector3(), _m3 = new THREE.Matrix3();
const colours = new Map();
export function rgb(c) { if (Array.isArray(c)) return c; let v = colours.get(c); if (!v) { _c.set(c); colours.set(c, (v = [_c.r, _c.g, _c.b])); } return v; }
/* A colour may have a fourth number, how lit it is (dyes.js): made darker or mixed, it stays lit by its share. */
export const shade = (c, k) => { const v = rgb(c), o = [v[0] * k, v[1] * k, v[2] * k]; if (v[3]) o.push(v[3]); return o; };
export const mixc = (a, b, t) => { a = rgb(a); b = rgb(b); const o = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; if (a[3] || b[3]) o.push((a[3] || 0) * (1 - t) + (b[3] || 0) * t); return o; };

/* ---------------- stone that is not smooth ----------------
   Everything here is done once, when a thing is built, and never again: it costs the picture nothing. Points are moved by where they are and
   not by which way they face, so two that share a place stay together and no seam opens; then the shape is lit again from what it has become. */
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const n3 = (x, y, z, s) => (noise(x + z * 0.71, y - z * 0.37, s) + noise(z - x * 0.53, y * 0.9 + x * 0.31, s + 7)) * 0.62;
/** Light everything written since `mark` again from its own shape. Edges sharper than `crease` stay edges. */
export const mark = (g) => [g.p.length / 3, g.i.length];
export function relight(g, [v0, i0], crease) {
  const at = new Map(), id = [], N = []; for (let v = v0; v < g.p.length / 3; v++) { const k = Math.round(g.p[v * 3] * 800) + "," + Math.round(g.p[v * 3 + 1] * 800) + "," + Math.round(g.p[v * 3 + 2] * 800); let w = at.get(k); if (w == null) at.set(k, (w = at.size)); id[v - v0] = w; } const by = Array.from({ length: at.size }, () => []);
  for (let t = i0; t < g.i.length; t += 3) { const [a, b, c] = [g.i[t] * 3, g.i[t + 1] * 3, g.i[t + 2] * 3], P = g.p, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], l = Math.hypot(...n), e = [n[0] / (l || 1), n[1] / (l || 1), n[2] / (l || 1), l]; N.push(e); if (l > 1e-7) for (const q of [a, b, c]) by[id[q / 3 - v0]].push(e); }
  const o = { p: [], n: [], c: [], a: [], uv: g.uv ? [] : null }, seen = new Map(), ix = []; for (let t = i0; t < g.i.length; t += 3) { const e = N[(t - i0) / 3]; if (e[3] < 1e-7) continue; for (let k = 0; k < 3; k++) { const v = g.i[t + k], w = id[v - v0]; let x = 0, y = 0, z = 0; for (const f of by[w]) if (dot(f, e) > crease) { x += f[0] * f[3]; y += f[1] * f[3]; z += f[2] * f[3]; } const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; const q = w + "|" + Math.round(x * 12) + "|" + Math.round(y * 12) + "|" + Math.round(z * 12); let j = seen.get(q); if (j == null) { seen.set(q, (j = o.p.length / 3)); o.p.push(g.p[v * 3], g.p[v * 3 + 1], g.p[v * 3 + 2]); o.n.push(x, y, z); o.c.push(g.c[v * 3], g.c[v * 3 + 1], g.c[v * 3 + 2]); o.a.push(g.a[v * 3], g.a[v * 3 + 1], g.a[v * 3 + 2]); if (o.uv) o.uv.push(0, 0); } ix.push(j + v0); } }
  g.p.length = g.n.length = g.c.length = g.a.length = v0 * 3; if (g.uv) g.uv.length = v0 * 2; g.i.length = i0; for (const k of ["p", "n", "c", "a", "uv"]) if (o[k]) for (const e of o[k]) g[k].push(e); for (const e of ix) g.i.push(e); return g;
}
/** Move what was written since `m`: f(x, y, z) is how far out along its own face each point goes. */
export function push(g, [v0], f) { for (let v = v0 * 3; v < g.p.length; v += 3) { const d = f(g.p[v], g.p[v + 1], g.p[v + 2], g.n[v], g.n[v + 1], g.n[v + 2]); g.p[v] += g.n[v] * d; g.p[v + 1] += g.n[v + 1] * d; g.p[v + 2] += g.n[v + 2] * d; } return g; }
/** Knock stone about: what was written since `m` is moved up to `amp` metres, in lumps `size` across. */
export function roughen(g, m, amp, size, crease) {
  const k = 1 / size, P = g.p; for (let v = m[0] * 3; v < P.length; v += 3) { const x = P[v] * k, y = P[v + 1] * k, z = P[v + 2] * k; P[v] += n3(x, y, z, 301) * amp; P[v + 1] += n3(x, y, z, 311) * amp * 0.7; P[v + 2] += n3(x, y, z, 321) * amp; }
  return relight(g, m, crease == null ? 0.72 : crease);
}
const STONE = (l) => l === L.rock || l === L.cliff;
/**
 * The underside of an island that hangs in the air: rock torn out of the ground, in buttresses and beds, with teeth of it hanging down.
 * o: { x, y, z: the middle of its top, r: how far out its edge is, a number or a function of the angle, deep, seg, rows, seed, col, teeth, plain }.
 * The shape is worked out from the angle and the depth alone, so the sketch seen from the next valley (few of each, `plain`) and the rock under your
 * boots are one shape and nothing jumps when one takes the other's place. The rim is never moved, nor does anything reach out past it: that is
 * where people walk and where bridges are tied.
 */
function hang(g, o) {
  const { x, y, z, deep, seg, rows, seed } = o, R = typeof o.r === "function" ? o.r : () => o.r, big = Math.max(R(0), 1), m = mark(g), base = g.p.length / 3, w = seg + 1, s = seed * 7.3, lx = Math.sin(seed * 3.1) * big * 0.12, lz = Math.cos(seed * 4.7) * big * 0.12;
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= seg; i++) {
    const a = (i % seg) / seg * TAU, c = Math.cos(a), n = Math.sin(a), t = Math.pow(j / rows, 1.25), full = smooth(0.0, 0.16, t), foot = 1 - 0.5 * full * smooth(-0.5, 0.7, noise(c * 1.7 + s, n * 1.7, 331)); // some sides hang lower than others
    const taper = t < 0.5 ? 1 - 1.02 * t * t - 0.36 * t : 1.13 * Math.pow(1 - t, 1.0), u = c * 2.1 + s, v = n * 2.1 - s, d = t * deep / big * 1.7;
    const lump = n3(u, d, v, 341) * 0.34, gully = -0.3 * Math.pow(1 - Math.min(1, Math.abs(noise(c * 2.7 + s, n * 2.7 + d * 0.35, 351)) * 3.2), 2), q = d * 3.4 + n3(u * 0.5, 0, v * 0.5, 361) * 0.8 + 40, bed = (((Math.floor(q) * 0.618) % 1) - 0.5) * 0.16 * smooth(0, 0.3, q % 1) * smooth(1, 0.75, q % 1);
    const k = clamp(taper * (1 + (lump + gully + bed) * full), 0.012, 1.005) * (j === rows ? 0.02 : 1), r = R(a) * k, dn = (0.78 + 0.2 * ((Math.floor(q) * 0.382) % 1)) * (1 - 0.45 * smooth(0.12, 0.6, -gully * full)); // dark in the gullies, and the darker the further under
    g.v(x + c * r + lx * t * t, y - t * deep * foot, z + n * r + lz * t * t, c, -0.4, n, shade(o.col, dn * (1.02 - 0.42 * smooth(0, 0.85, t))));
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const p = base + j * w + i; g.i.push(p, p + 1, p + w, p + 1, p + w + 1, p + w); }
  relight(g, m, o.plain ? 0.3 : 0.62);
  const rnd = mulberry(Math.floor(seed * 1e4) + 5); for (let i = 0; i < (o.teeth || 0); i++) {
    const a = i * 2.39996 + rnd() * 0.5, f = 0.2 + 0.5 * Math.sqrt((i + 0.5) / o.teeth), d = R(a) * f, t = 1 - f * 0.9, wide = big * (0.1 + 0.08 * rnd()), long = deep * (0.24 + 0.24 * rnd()), top = y - deep * Math.max(0.08, t * 0.62 - 0.12); fang(g, x + Math.cos(a) * d, top, z + Math.sin(a) * d, wide, long, o.plain ? 5 : 8, shade(o.col, 0.72), o.plain);
  }
  return g;
}
/** One tooth of stone, hanging from (x, y, z). */
function fang(g, x, y, z, r, long, seg, col, plain) {
  const m = mark(g), H = plain ? [0, 0.45, 1] : [0, 0.2, 0.42, 0.66, 0.85, 1]; g.tube(H.map((t) => ({ p: [x + noise(x, t * 2.2, 371) * r * 0.7 * t, y - long * t, z + noise(z, t * 2.2, 372) * r * 0.7 * t], r: r * Math.max(0.02, Math.pow(1 - t, 0.8) * (1 + 0.24 * noise(x + z, t * 6, 373))), c: shade(col, 1.05 - 0.3 * t) })), seg); return roughen(g, m, r * 0.22, r * 1.3, plain ? 0.3 : 0.66);
}

/** A few numbers down a profile, and the curve through them: rows of [anything, …], n steps between each. */
export function flowing(P, n) { const o = [], q = (i) => P[Math.max(0, Math.min(P.length - 1, i))]; for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < n; k++) { const t = k / n, [a, b, c, d] = [q(i - 1), q(i), q(i + 1), q(i + 2)]; o.push(b.map((_, e) => 0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t * t + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t * t * t))); } o.push(P[P.length - 1]); return o; }

export class Geo {
  constructor(skinned) { this.p = []; this.n = []; this.c = []; this.a = []; this.i = []; this.skinned = !!skinned; this.si = []; this.sw = []; this.m = null; this.glow = 0; this.shine = 0; this.lay = 0; this.uv = null; this.bone = [0, 0, 0]; }
  /** Everything after this is placed by the matrix (null: as written). */
  at(m) { this.m = m; if (m) _m3.getNormalMatrix(m); return this; }
  place(x, y, z, ry, s, rx, rz) { return this.at(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0, "YXZ")), new THREE.Vector3(s || 1, s || 1, s || 1))); }
  /** Dress what follows in a surface: a number from surfaces.js's L. */
  on(layer) { this.lay = layer || 0; return this; }
  set(glow, shine) { this.glow = glow || 0; this.shine = shine || 0; return this; }
  v(x, y, z, nx, ny, nz, c, bone) {
    _v.set(x, y, z); _n.set(nx, ny, nz);
    if (this.m) { _v.applyMatrix4(this.m); _n.applyMatrix3(_m3).normalize(); }
    this.p.push(_v.x, _v.y, _v.z); this.n.push(_n.x, _n.y, _n.z); this.c.push(c[0], c[1], c[2]); this.a.push(c[3] > this.glow ? c[3] : this.glow, this.shine, this.lay);
    if (this.uv) this.uv.push(0, 0);
    if (this.skinned) { const b = bone || this.bone; this.si.push(b[0], b[1], 0, 0); this.sw.push(1 - b[2], b[2], 0, 0); }
    return this.p.length / 3 - 1;
  }
  tri(a, b, c) { this.i.push(a, b, c); return this; }
  /** Four corners, anticlockwise seen from outside. `n` for a bent normal; otherwise the face's own. */
  quad(a, b, c, d, col, n) {
    col = rgb(col);
    if (!n) { const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2]; /* by its diagonals: two corners may be one point */ n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; const l = Math.hypot(...n) || 1; n = n.map((q) => q / l); }
    const i = this.v(...a, ...n, col), j = this.v(...b, ...n, col), k = this.v(...c, ...n, col), l = this.v(...d, ...n, col);
    this.i.push(i, j, k, i, k, l); return this;
  }
  face(pts, col) { col = rgb(col); const a = pts[0], b = pts[1], c = pts[2], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; let n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; const l = Math.hypot(...n) || 1; n = n.map((q) => q / l); const k = pts.map((p) => this.v(...p, ...n, col)); for (let i = 1; i < k.length - 1; i++) this.i.push(k[0], k[i], k[i + 1]); return this; }
  /** A box by its corners; `t` tapers the top in. Skip: letters of faces not wanted (b bottom, t top). */
  box(x0, y0, z0, x1, y1, z1, col, t, skip) {
    t = t || 0; const X0 = x0 + t, X1 = x1 - t, Z0 = z0 + t, Z1 = z1 - t, top = Array.isArray(col) && Array.isArray(col[0]) ? col[1] : col, c = top === col ? col : col[0];
    this.quad([x0, y0, z1], [x1, y0, z1], [X1, y1, Z1], [X0, y1, Z1], c); this.quad([x1, y0, z0], [x0, y0, z0], [X0, y1, Z0], [X1, y1, Z0], c);
    this.quad([x1, y0, z1], [x1, y0, z0], [X1, y1, Z0], [X1, y1, Z1], c); this.quad([x0, y0, z0], [x0, y0, z1], [X0, y1, Z1], [X0, y1, Z0], c);
    if (!skip || !skip.includes("t")) this.quad([X0, y1, Z1], [X1, y1, Z1], [X1, y1, Z0], [X0, y1, Z0], top);
    if (skip && skip.includes("B")) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], c);
    return this;
  }
  /**
   * A tube through rings: [{ x, y, z, rx, rz, c, b (bones), t (turn), q (squareness 0..1), rf (its own outline: (cos, sin, a) => [x, z]) }, …], bottom to top,
   * each ring level. Closed at the ends unless `open`. Normals follow the outline, so it shades as a body does.
   */
  loft(rings, seg, o) {
    o = o || {}; const wide = !this.skinned && !o.inside && this.lay === L.cliff ? Math.max(...rings.map((q) => Math.min(q.rx, q.rz))) : 0, rough = wide >= 0.3 && mark(this); /* a standing stone, a crag */ const base = this.p.length / 3, rows = rings.length, a0 = o.from == null ? 0 : o.from, a1 = o.to == null ? Math.PI * 2 : o.to, full = a1 - a0 > 6.28;
    for (let r = 0; r < rows; r++) {
      const R = rings[r], P = rings[Math.max(0, r - 1)], Q = rings[Math.min(rows - 1, r + 1)], dy = (Q.y - P.y) || 1e-5, sl = -((Q.rx + Q.rz) - (P.rx + P.rz)) * 0.5 / Math.abs(dy) * Math.sign(dy), up = Math.sign(dy);
      for (let s = 0; s <= seg; s++) {
        const a = a0 + (a1 - a0) * s / seg + (R.t || 0); let cs = Math.cos(a), sn = Math.sin(a);
        let ex = cs, ez = sn; if (R.q) { const k = 1 / Math.max(Math.abs(cs), Math.abs(sn)), m = 1 + (k - 1) * R.q; ex *= m; ez *= m; }
        const nx = cs / (R.rx || 1e-4), nz = sn / (R.rz || 1e-4), l = Math.hypot(nx, nz), sgn = o.inside ? -1 : 1;
        const ny = clampSlope(sl) * up, L = Math.hypot(1, ny);
        const col = R.cf ? R.cf(cs, sn) : R.c;
        const rf = R.rf ? R.rf(cs, sn, a) : null; this.v(rf ? rf[0] : R.x + ex * R.rx, R.y, rf ? rf[1] : R.z + ez * R.rz, nx / l / L * sgn, ny / L * sgn, nz / l / L * sgn, rgb(col), R.b);
      }
    }
    const w = seg + 1;
    for (let r = 0; r < rows - 1; r++) { const up = rings[r + 1].y >= rings[r].y !== !!o.inside; for (let s = 0; s < seg; s++) { const i = base + r * w + s, j = i + 1, k = i + w, l = k + 1; if (up) this.i.push(i, k, j, j, k, l); else this.i.push(i, j, k, j, l, k); } }
    // the ends have rims of their own, facing straight up or down: shared ones would shade a floor like a barrel
    if (!o.open && full) for (const e of [0, rows - 1]) { const R = rings[e], up = (e === 0) === (rings[rows - 1].y >= rings[0].y) ? -1 : 1, c = this.v(R.x, R.y + (R.cap || 0) * up, R.z, 0, up, 0, rgb(R.cf ? R.cf(1, 0) : R.c), R.b), b = base + e * w, r0 = this.p.length / 3; for (let s = 0; s <= seg; s++) { const i = (b + s) * 3, m = this.m; this.m = null; this.v(this.p[i], this.p[i + 1], this.p[i + 2], 0, up, 0, [this.c[i], this.c[i + 1], this.c[i + 2], this.a[i]], R.b); this.m = m; } if (this.m) for (let s = 0; s <= seg; s++) { const i = (r0 + s) * 3; this.n[i] = this.n[c * 3]; this.n[i + 1] = this.n[c * 3 + 1]; this.n[i + 2] = this.n[c * 3 + 2]; } for (let s = 0; s < seg; s++) up > 0 ? this.i.push(c, r0 + s + 1, r0 + s) : this.i.push(c, r0 + s, r0 + s + 1); }
    if (rough) roughen(this, rough, wide * 0.2, wide * 1.6);
    return this;
  }
  /** A tube along any path: pts [{ p: [x,y,z], r, c, b, f (flatten 0..1) }], for horns, hair, limbs that bend, roots. */
  tube(pts, seg, o) {
    o = o || {}; const base = this.p.length / 3, up = new THREE.Vector3(...(o.up || [0, 0, 1])), T = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3();
    pts.forEach((q, r) => {
      const a = pts[Math.max(0, r - 1)].p, b = pts[Math.min(pts.length - 1, r + 1)].p; T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); X.crossVectors(up, T); if (X.lengthSq() < 1e-4) X.set(1, 0, 0); X.normalize(); Y.crossVectors(T, X);
      const f = 1 - (q.f || 0);
      for (let s = 0; s <= seg; s++) { const g = s / seg * Math.PI * 2, cs = Math.cos(g), sn = Math.sin(g), nx = X.x * cs * f + Y.x * sn, ny = X.y * cs * f + Y.y * sn, nz = X.z * cs * f + Y.z * sn, l = Math.hypot(nx, ny, nz) || 1; const ox = X.x * cs + Y.x * sn * f, oy = X.y * cs + Y.y * sn * f, oz = X.z * cs + Y.z * sn * f; this.v(q.p[0] + ox * q.r, q.p[1] + oy * q.r, q.p[2] + oz * q.r, nx / l, ny / l, nz / l, rgb(q.c), q.b); }
    });
    const w = seg + 1; for (let r = 0; r < pts.length - 1; r++) for (let s = 0; s < seg; s++) { const i = base + r * w + s; this.i.push(i, i + 1, i + w, i + 1, i + w + 1, i + w); }
    return this;
  }
  /** A ball, squashed as you like, its lower half darker if `under`. One a hand across or more that is dressed in rock is a rock: knocked about, with edges on it. */
  ball(x, y, z, rx, ry, rz, col, seg, under, wob) {
    col = rgb(col); const base = this.p.length / 3, rows = Math.max(3, Math.round((seg || 8) * 0.6)); seg = seg || 8; const lo = under ? rgb(under) : col, least = Math.min(rx, ry, rz), rough = !this.skinned && STONE(this.lay) && least >= 0.14 && mark(this); if (rough) wob = 0;
    for (let r = 0; r <= rows; r++) for (let s = 0; s <= seg; s++) { const a = r / rows * Math.PI, g = s / seg * Math.PI * 2, sy = Math.cos(a), k = Math.sin(a), cx = Math.cos(g) * k, cz = Math.sin(g) * k, w = wob ? 1 + wob * Math.sin(cx * 5.1 + sy * 7.3 + x * 3) * Math.cos(cz * 6.2 + sy * 3.1 + z * 2) : 1; this.v(x + cx * rx * w, y + sy * ry * w, z + cz * rz * w, cx / rx * rx, sy, cz, mixc(lo, col, Math.min(1, Math.max(0, sy * 0.75 + 0.5)))); }
    const w = seg + 1; for (let r = 0; r < rows; r++) for (let s = 0; s < seg; s++) { const i = base + r * w + s; this.i.push(i, i + 1, i + w, i + 1, i + w + 1, i + w); }
    if (rough) roughen(this, rough, Math.min(0.45, least * 0.36), (rx + ry + rz) * 0.36, 0.8);
    return this;
  }
  /** The rock under an island in the air: see hang(), above. */
  hang(o) { return hang(this, o); }
  /** A leaf card: a square about a point, facing `n`, showing one cell of the leaf atlas (4 × 2). */
  card(x, y, z, r, n, up, cell, col, lit) {
    if (!this.uv) this.uv = new Array(this.p.length / 3 * 2).fill(0); const N = new THREE.Vector3(...n).normalize(), X = new THREE.Vector3().crossVectors(new THREE.Vector3(...up), N); if (X.lengthSq() < 1e-4) X.set(1, 0, 0); X.normalize(); const Y = new THREE.Vector3().crossVectors(N, X), u0 = (cell % 4) / 4, v0 = (cell >> 2) / 2, keep = this.lay; this.lay = -1; col = rgb(col); const k = [];
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const px = x + (X.x * a + Y.x * b) * r, py = y + (X.y * a + Y.y * b) * r, pz = z + (X.z * a + Y.z * b) * r, m = lit ? lit(px, py, pz) : [N.x, N.y, N.z], d = b < 0 ? 0.9 : 1.06; k.push(this.v(px, py, pz, m[0], m[1], m[2], [col[0] * d, col[1] * d, col[2] * d])); this.uv.splice(-2, 2, u0 + (a * 0.5 + 0.5) * 0.2461 + 0.002, v0 + (0.5 - b * 0.5) * 0.492 + 0.004); }
    this.i.push(k[0], k[1], k[2], k[0], k[2], k[3]); this.lay = keep; return this;
  }
  cyl(x, y0, z, r0, y1, r1, col, seg, o) { return this.loft([{ x, y: y0, z, rx: r0, rz: r0, c: col }, { x, y: y1, z, rx: r1, rz: r1, c: (o && o.top) || col }], seg || 8, o); }
  /** Turn hard edges: give every triangle its own flat normal. For rocks and cut stone. */
  flat() { const p = [], n = [], c = [], a = [], ix = [], si = [], sw = []; for (let t = 0; t < this.i.length; t += 3) { const q = [this.i[t], this.i[t + 1], this.i[t + 2]].map((i) => [this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2], i]), u = [q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]], v = [q[2][0] - q[0][0], q[2][1] - q[0][1], q[2][2] - q[0][2]], m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...m) || 1; for (const e of q) { ix.push(p.length / 3); p.push(e[0], e[1], e[2]); n.push(m[0] / l, m[1] / l, m[2] / l); const i = e[3]; c.push(this.c[i * 3], this.c[i * 3 + 1], this.c[i * 3 + 2]); a.push(this.a[i * 3], this.a[i * 3 + 1], this.a[i * 3 + 2]); if (this.skinned) { si.push(...this.si.slice(i * 4, i * 4 + 4)); sw.push(...this.sw.slice(i * 4, i * 4 + 4)); } } } this.p = p; this.n = n; this.c = c; this.a = a; this.i = ix; this.si = si; this.sw = sw; return this; }
  get empty() { return !this.i.length; }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute("aux", new THREE.Float32BufferAttribute(this.a, 3));
    if (this.uv) g.setAttribute("luv", new THREE.Float32BufferAttribute(this.uv, 2));
    if (this.skinned) { g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(this.si, 4)); g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(this.sw, 4)); }
    g.setIndex(this.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere(); return g;
  }
}
const clampSlope = (v) => Math.max(-3, Math.min(3, v));
