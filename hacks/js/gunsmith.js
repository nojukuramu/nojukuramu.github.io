/* gunsmith.js — every weapon in the game, machined here.
 *
 * They used to be nine downloaded low-poly models with nothing in them that
 * could move. These are made of the parts the real things are made of —
 * receivers with a port through them and a bolt behind it, slides, cylinders on
 * a crane, pumps, box magazines with a round showing — out of a small kit:
 * chamfered extrusions, turned profiles, lofts and tubes. No files, so there is
 * nothing to wait for and nothing to be missing offline.
 *
 * Conventions, the ones viewmodel.js and rig.js have always relied on: metres,
 * the barrel along -Z, the grip at the origin, and a level sight line — `sight`
 * is a point on it, and every rear and front sight here is built to that height.
 * Anything that moves is an object of its own with its origin at its pivot, at
 * rest in a closed, loaded gun; `parts` says how far each one travels.
 *
 * The surface is the shader's (as grit.js does for bodies, whose noise this
 * borrows, upgraded for metal): each corner carries its paint, how rough and how
 * metal it is, what kind of stuff it is, and `wear`, which the kit sets on every
 * chamfer. Edges rub back to bare steel, polymer goes pale, wood shows its
 * grain, dust lies on what faces up. ART.md: nothing blue, nothing new.
 *
 * Every gun is made twice from the same drawing: whole, for your own hands, and
 * `low`, without the small stuff and in one piece, for everybody else's. */

import * as THREE from "three";
import { gritTexture } from "./grit.js";

/* ---------------------------------------------------------------
   Stuff: colour (as seen), roughness, metalness, kind
   --------------------------------------------------------------- */
const STEEL = 0, POLY = 1, WOOD = 2, BRIGHT = 3, STIPPLE = 4, CLOTH = 5, PAINT = 6;
const mat = (c, r, m, k) => ({ c: [c >> 16 & 255, c >> 8 & 255, c & 255], r, m, k });
const X = {
  park: mat(0x57544d, 0.56, 0.75, STEEL), black: mat(0x3f3d38, 0.5, 0.75, STEEL), dark: mat(0x1b1a18, 0.85, 0.2, STEEL),
  bare: mat(0x8f8b83, 0.36, 0.95, BRIGHT), worn: mat(0x6d6962, 0.42, 0.9, STEEL), hole: mat(0x080807, 1, 0, BRIGHT),
  poly: mat(0x33312d, 0.74, 0, POLY), grip: mat(0x2b2926, 0.86, 0, STIPPLE), rubber: mat(0x1d1c1a, 0.92, 0, POLY),
  tan: mat(0x6f614b, 0.76, 0, POLY), olive: mat(0x4e4f3b, 0.78, 0, POLY), wood: mat(0x5f3c22, 0.55, 0, WOOD), pale: mat(0x6b5136, 0.7, 0, WOOD),
  brass: mat(0xa8803a, 0.34, 0.95, BRIGHT), copper: mat(0x9a5a38, 0.38, 0.9, BRIGHT), lead: mat(0x56524c, 0.6, 0.5, BRIGHT),
  tape: mat(0x7d7560, 0.95, 0, CLOTH), strap: mat(0x4a4635, 0.95, 0, CLOTH), cord: mat(0x3b352b, 0.95, 0, CLOTH),
  leather: mat(0x452c1c, 0.62, 0, STIPPLE), etape: mat(0x2b2622, 0.62, 0, POLY),
  white: mat(0xb9b2a0, 0.8, 0, PAINT), yellow: mat(0xa98b35, 0.75, 0, PAINT), red: mat(0x6b2820, 0.7, 0, PAINT), iron: mat(0x4a453e, 0.68, 0.7, STEEL)
};

/* ---------------------------------------------------------------
   The kit
   --------------------------------------------------------------- */
const AX = { x: (u, v, w) => [w, v, u], y: (u, v, w) => [u, w, v], z: (u, v, w) => [u, v, w] };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** A polygon with its corners rounded: [u, v, radius]. */
function round(pts, seg) {
  const out = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i], r = p[2] || 0;
    if (!r) { out.push([p[0], p[1]]); continue; }
    const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const ua = [(a[0] - p[0]) / la, (a[1] - p[1]) / la], ub = [(b[0] - p[0]) / lb, (b[1] - p[1]) / lb];
    const half = Math.acos(Math.max(-1, Math.min(1, ua[0] * ub[0] + ua[1] * ub[1]))) / 2, t = Math.min(r / Math.tan(half), la * 0.49, lb * 0.49);
    const s = [p[0] + ua[0] * t, p[1] + ua[1] * t], e = [p[0] + ub[0] * t, p[1] + ub[1] * t];
    for (let k = 0; k <= seg; k++) { const q = k / seg, w = 1 - q; out.push([w * w * s[0] + 2 * w * q * p[0] + q * q * e[0], w * w * s[1] + 2 * w * q * p[1] + q * q * e[1]]); }
  }
  return out;
}
const slot = (z0, z1, y, r) => [[z0, y - r, r * 0.98], [z1, y - r, r * 0.98], [z1, y + r, r * 0.98], [z0, y + r, r * 0.98]];
const area = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;

class Kit {
  constructor(low) { this.low = low; this.parts = {}; this.use("body", 0, 0, 0); this.mx = null; this.m = X.park; }
  /** What follows belongs to this part, whose pivot is here. */
  use(name, x, y, z, parent) { this.cur = this.parts[name] || (this.parts[name] = { pos: [], nor: [], paint: [], works: [], at: [x || 0, y || 0, z || 0], parent }); return this; }
  of(m) { this.m = m; return this; }
  /** Small things nobody sees on somebody else's gun. */
  fine(f) { if (!this.low) f(); return this; }
  /** Everything f makes, turned (radians) about the axis through o, then moved. */
  turned(axis, a, o, f) {
    const was = this.mx, m = new THREE.Matrix4().makeTranslation(o[0], o[1], o[2]).multiply(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(axis === "x" ? 1 : 0, axis === "y" ? 1 : 0, axis === "z" ? 1 : 0), a)).multiply(new THREE.Matrix4().makeTranslation(-o[0], -o[1], -o[2]));
    this.mx = was ? was.clone().multiply(m) : m; f(); this.mx = was;
  }
  vert(p, n, w) {
    if (this.mx) { const e = this.mx.elements; p = [e[0] * p[0] + e[4] * p[1] + e[8] * p[2] + e[12], e[1] * p[0] + e[5] * p[1] + e[9] * p[2] + e[13], e[2] * p[0] + e[6] * p[1] + e[10] * p[2] + e[14]]; n = [e[0] * n[0] + e[4] * n[1] + e[8] * n[2], e[1] * n[0] + e[5] * n[1] + e[9] * n[2], e[2] * n[0] + e[6] * n[1] + e[10] * n[2]]; }
    const C = this.cur, m = this.m, at = this.low ? [0, 0, 0] : C.at;
    C.pos.push(p[0] - at[0], p[1] - at[1], p[2] - at[2]); C.nor.push(n[0] * 127, n[1] * 127, n[2] * 127, 0);
    C.paint.push(m.c[0], m.c[1], m.c[2], m.k * 25); C.works.push(m.r * 255, m.m * 255, w * 255, 0);
  }
  tri(a, b, c, na, nb, nc, wa, wb, wc) {
    const g = cross(sub(b, a), sub(c, a));
    if (g[0] * g[0] + g[1] * g[1] + g[2] * g[2] < 1e-20) return;
    const s = [na[0] + nb[0] + nc[0], na[1] + nb[1] + nc[1], na[2] + nb[2] + nc[2]];
    if (g[0] * s[0] + g[1] * s[1] + g[2] * s[2] < 0) { [b, c] = [c, b]; [nb, nc] = [nc, nb]; [wb, wc] = [wc, wb]; }
    this.vert(a, na, wa); this.vert(b, nb, wb); this.vert(c, nc, wc);
  }
  quad(a, b, c, d, na, nb, nc, nd, w) { this.tri(a, b, c, na, nb, nc, w, w, w); this.tri(a, c, d, na, nc, nd, w, w, w); }

  /**
   * A flat outline pushed through, its edges chamfered by b. axis "x" takes [z, y] outlines, "z" [x, y], "y" [x, z].
   * Corners may carry a radius; holes are outlines too, chamfered the same.
   */
  cut(axis, outline, w0, w1, b, holes) {
    const map = AX[axis], seg = this.low ? 2 : 4, loops = [outline].concat(this.low && !(holes && holes.keep) ? [] : holes || []).map((l, i) => round(l, i && !(holes && holes.keep) ? Math.min(seg, 3) : seg));
    if (this.low || b <= 0.0004) b = 0;                     // a chamfer nobody could see is two dozen triangles nobody needs
    loops.forEach((l, i) => { if ((area(l) > 0) === (i > 0)) l.reverse(); });
    const inner = [];
    for (const l of loops) {
      const n = l.length, en = l.map((p, i) => { const q = l[(i + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1], s = Math.hypot(dx, dy) || 1; return [dy / s, -dx / s]; });
      const ins = [], vn = [];
      for (let i = 0; i < n; i++) {
        const a = en[(i + n - 1) % n], c = en[i], d = a[0] * c[0] + a[1] * c[1], mx = a[0] + c[0], my = a[1] + c[1], ml = Math.hypot(mx, my) || 1, k = Math.min(2.2, 1 / Math.max(0.3, Math.sqrt((1 + d) / 2)));
        ins.push([l[i][0] - mx / ml * b * k, l[i][1] - my / ml * b * k]);
        const soft = d > 0.72; vn.push([soft ? [mx / ml, my / ml] : a, soft ? [mx / ml, my / ml] : c]);
      }
      inner.push(ins);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, p = l[i], q = l[j], np = vn[i][1], nq = vn[j][0];
        const N = (v, w) => unit(map(v[0], v[1], w));
        this.quad(map(p[0], p[1], w0 + b), map(q[0], q[1], w0 + b), map(q[0], q[1], w1 - b), map(p[0], p[1], w1 - b), N(np, 0), N(nq, 0), N(nq, 0), N(np, 0), 0);
        if (b) for (const s of [-1, 1]) {
          const we = s < 0 ? w0 : w1, wi = we - s * b;
          this.quad(map(p[0], p[1], wi), map(q[0], q[1], wi), map(ins[j][0], ins[j][1], we), map(ins[i][0], ins[i][1], we), N(np, s), N(nq, s), N(nq, s), N(np, s), 1);
        }
      }
    }
    const v2 = (l) => l.map((p) => new THREE.Vector2(p[0], p[1])), flat = [].concat(...inner);
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(v2(inner[0]), inner.slice(1).map(v2)))
      for (const s of [-1, 1]) { const N = map(0, 0, s), we = s < 0 ? w0 : w1; this.tri(...[i, j, k].map((q) => map(flat[q][0], flat[q][1], we)), N, N, N, 0, 0, 0); }
    return this;
  }
  /** A block: centre, size, chamfer all round. */
  box(x, y, z, sx, sy, sz, b) {
    b = b === undefined ? 0.0008 : b <= 0.0004 ? 0 : b;
    const c = Math.min(b, sx * 0.4, sy * 0.4), h = sx / 2, v = sy / 2;
    const p = this.low || !c ? [[-h, -v], [h, -v], [h, v], [-h, v]] : [[-h + c, -v], [h - c, -v], [h, -v + c], [h, v - c], [h - c, v], [-h + c, v], [-h, v - c], [-h, -v + c]];
    return this.cut("z", p.map((q) => [q[0] + x, q[1] + y]), z - sz / 2, z + sz / 2, c);
  }
  /** Turned on a lathe about a line along `axis`: [along, radius] pairs from its low end up, sharp corners chamfered. */
  turn(axis, prof, cu, cv, seg, cham) {
    seg = this.low ? Math.min(seg || 8, prof.length > 5 ? 6 : 8) : seg || 20; cham = this.low || cham <= 0.0003 ? 0 : cham === undefined ? 0.0006 : cham;
    const map = axis === "x" ? (t, a, b) => [t, cv + b, cu + a] : axis === "y" ? (t, a, b) => [cu + a, t, cv + b] : (t, a, b) => [cu + a, cv + b, t];
    const mapN = axis === "x" ? (t, a, b) => [t, b, a] : axis === "y" ? (t, a, b) => [a, t, b] : (t, a, b) => [a, b, t];
    const P = [], W = [];
    prof.forEach((p, i) => {
      const a = prof[i - 1], c = prof[i + 1];
      if (cham && a && c && p[1] > 0) {
        const d1 = [p[0] - a[0], p[1] - a[1]], d2 = [c[0] - p[0], c[1] - p[1]], l1 = Math.hypot(...d1), l2 = Math.hypot(...d2), turn = (d1[0] * d2[1] - d1[1] * d2[0]) / (l1 * l2);
        if (turn < -0.45) { const k = Math.min(cham, l1 * 0.4, l2 * 0.4); P.push([p[0] - d1[0] / l1 * k, p[1] - d1[1] / l1 * k]); W.push(1); P.push([p[0] + d2[0] / l2 * k, p[1] + d2[1] / l2 * k]); W.push(0); return; }
      }
      P.push(p); W.push(0);
    });
    const sn = P.slice(1).map((q, i) => { const dt = q[0] - P[i][0], dr = q[1] - P[i][1], l = Math.hypot(dt, dr) || 1; return [-dr / l, dt / l]; });
    const at = (i, side) => { const a = sn[i - 1], b = sn[i], me = side ? b : a, o = side ? a : b; if (!o || me[0] * o[0] + me[1] * o[1] < 0.86) return me; const s = Math.hypot(a[0] + b[0], a[1] + b[1]); return [(a[0] + b[0]) / s, (a[1] + b[1]) / s]; };
    for (let i = 0; i < P.length - 1; i++) {
      const n0 = at(i, 1), n1 = at(i + 1, 0), p = P[i], q = P[i + 1];
      for (let k = 0; k < seg; k++) {
        const a = k / seg * Math.PI * 2, b = (k + 1) / seg * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
        this.quad(map(p[0], ca * p[1], sa * p[1]), map(p[0], cb * p[1], sb * p[1]), map(q[0], cb * q[1], sb * q[1]), map(q[0], ca * q[1], sa * q[1]), mapN(n0[0], ca * n0[1], sa * n0[1]), mapN(n0[0], cb * n0[1], sb * n0[1]), mapN(n1[0], cb * n1[1], sb * n1[1]), mapN(n1[0], ca * n1[1], sa * n1[1]), W[i]);
      }
    }
    return this;
  }
  /** A barrel, or any tube you can see into: radius r, bore b, from z0 (the muzzle) to z1. */
  barrel(z0, z1, r, b, y, x, seg) {
    this.turn("z", [[z0 + 0.018, 0], [z0 + 0.018, b], [z0 + 0.0008, b], [z0, b + 0.0008], [z0, r], [z1, r], [z1, 0]], x || 0, y, seg);
    if (!this.low) { const m = this.m; this.of(X.hole).turn("z", [[z0 + 0.0175, 0], [z0 + 0.0175, b * 0.99], [z0 + 0.018, b * 0.99]], x || 0, y, 14, 0).of(m); }
    return this;
  }
  /** Skinned over rings, smooth: { p: centre, a: half width across x, b: half depth, d: [dy, dz] the way b points, n: squareness }. */
  loft(rings, seg) {
    seg = this.low ? 8 : seg || 20;
    const loops = rings.map((r) => { const n = r.n || 2.6, d = r.d || [0, 1], l = Math.hypot(d[0], d[1]); return Array.from({ length: seg }, (_, k) => { const t = k / seg * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), u = Math.sign(c) * Math.abs(c) ** (2 / n) * r.a, v = Math.sign(s) * Math.abs(s) ** (2 / n) * r.b; return [r.p[0] + u, r.p[1] + v * d[0] / l, r.p[2] + v * d[1] / l]; }); });
    const R = loops.length, nor = loops.map((l, i) => l.map((p, k) => unit(cross(sub(l[(k + 1) % seg], l[(k + seg - 1) % seg]), sub(loops[Math.min(R - 1, i + 1)][k], loops[Math.max(0, i - 1)][k])))));
    const mid = rings.map((r) => r.p);
    // outwards, whichever way the rings were given
    let s = 0; loops.forEach((l, i) => l.forEach((p, k) => { const o = sub(p, mid[i]), n = nor[i][k]; s += o[0] * n[0] + o[1] * n[1] + o[2] * n[2]; }));
    if (s < 0) for (const l of nor) for (const n of l) { n[0] = -n[0]; n[1] = -n[1]; n[2] = -n[2]; }
    for (let i = 0; i < R - 1; i++) for (let k = 0; k < seg; k++) { const j = (k + 1) % seg; this.quad(loops[i][k], loops[i][j], loops[i + 1][j], loops[i + 1][k], nor[i][k], nor[i][j], nor[i + 1][j], nor[i + 1][k], (rings[i].w || 0)); }
    for (const [i, o] of [[0, 1], [R - 1, R - 2]]) { const N = unit(sub(mid[i], mid[o])); for (let k = 0; k < seg; k++) this.tri(mid[i], loops[i][k], loops[i][(k + 1) % seg], N, N, N, 0, 0, 0); }
    return this;
  }
  /** Bent rod through points. */
  rod(pts, r, seg) {
    seg = this.low ? 4 : seg || 10;
    const loops = pts.map((p, i) => { const t = unit(sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)])), a = unit(Math.abs(t[0]) > 0.8 ? cross(t, [0, 1, 0]) : cross(t, [1, 0, 0])), b = cross(t, a); return { p, l: Array.from({ length: seg }, (_, k) => { const q = k / seg * Math.PI * 2, c = Math.cos(q), s = Math.sin(q); return [a[0] * c + b[0] * s, a[1] * c + b[1] * s, a[2] * c + b[2] * s]; }) }; });
    const at = (L, n) => [L.p[0] + n[0] * r, L.p[1] + n[1] * r, L.p[2] + n[2] * r];
    for (let i = 0; i < loops.length - 1; i++) for (let k = 0; k < seg; k++) {
      const A = loops[i], B = loops[i + 1], j = (k + 1) % seg;
      this.quad(at(A, A.l[k]), at(A, A.l[j]), at(B, B.l[j]), at(B, B.l[k]), A.l[k], A.l[j], B.l[j], B.l[k], 0.25);
    }
    for (const [i, o] of [[0, 1], [loops.length - 1, loops.length - 2]]) { const L = loops[i], N = unit(sub(L.p, loops[o].p)); for (let k = 0; k < seg; k++) this.tri(L.p, at(L, L.l[k]), at(L, L.l[(k + 1) % seg]), N, N, N, 0, 0, 0); }
    return this;
  }
  /* --- things every gun has --- */
  /** A screw or pin head on a side, s: +1 right, -1 left. */
  pin(x, y, z, r, s, kind) {
    return this.fine(() => {
      const m = this.m, h = kind === "screw" ? 0.0011 : 0.0006, a = Math.min(x, x + s * h), b = Math.max(x, x + s * h);
      this.of(X.worn).turn("x", [[a, 0], [a, r], [b, r], [b, 0]], z, y, 12, 0.0003);
      if (kind === "screw") { const e = s > 0 ? b : a - 0.0001; this.of(X.hole).turn("x", [[e, 0], [e, r * 0.5], [e + 0.0001, r * 0.5], [e + 0.0001, 0]], z, y, 6, 0); }
      this.of(m);
    });
  }
  /** A length of accessory rail with its top at y. */
  rail(z0, z1, y, w) {
    w = w || 0.0106;
    const base = [[-w * 0.72, y - 0.0095], [w * 0.72, y - 0.0095], [w * 0.72, y - 0.003], [-w * 0.72, y - 0.003]];
    this.cut("z", base, z0, z1, 0);
    if (this.low) return this.box(0, y - 0.0025, (z0 + z1) / 2, w * 1.9, 0.005, z1 - z0);
    const t = [[-w * 0.7, y - 0.0065], [w * 0.7, y - 0.0065], [w, y - 0.0036], [w, y - 0.0025], [w * 0.76, y], [-w * 0.76, y], [-w, y - 0.0025], [-w, y - 0.0036]], n = Math.floor((z1 - z0) / 0.01), o = (z1 - z0 - n * 0.01) / 2;
    for (let i = 0; i < n; i++) this.cut("z", t, z0 + o + i * 0.01 + 0.0024, z0 + o + (i + 1) * 0.01, 0.0004);
    return this;
  }
  /** Side plate with slots clean through it. */
  plate(axis, outline, w0, w1, b, holes) { return this.cut(axis, outline, w0, w1, b, holes); }
  guard(pts, r) {
    const n = pts.length, out = [], at = (i) => pts[Math.max(0, Math.min(n - 1, i))];
    if (this.low) return this.rod(pts, r || 0.0022);
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < 3; k++) { const t = k / 3, a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2); out.push([0, 1, 2].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t))); }
    out.push(pts[n - 1]);
    return this.rod(out, r || 0.0022, 8);
  }
  trigger(y, z, len, turn) {
    this.use("trigger", 0, y, z).of(X.worn).cut("x", [[z - 0.003, y + 0.004, 0.001], [z - 0.0005, y - len * 0.45], [z - 0.0055, y - len, 0.0012], [z - 0.0025, y - len - 0.0008, 0.001], [z + 0.0045, y - len * 0.4, 0.004], [z + 0.004, y + 0.004, 0.001]], -0.0032, 0.0032, 0.0008);
    this.travel.trigger = { turn: turn || -0.28 };
    return this.use("body");
  }
  /** A cartridge pointing forwards: rim at z. */
  round(x, y, z, len, r, bullet, tip) {
    const m = this.m, c = len - bullet, neck = tip || r;
    this.of(X.brass).turn("z", [[z - c, 0], [z - c, neck], [z - c * 0.84, neck], [z - c * 0.76, r], [z - 0.0016, r], [z - 0.0014, r * 0.84], [z - 0.0009, r * 0.84], [z - 0.0008, r], [z, r], [z, 0]], x, y, 14, 0.0002);
    this.of(X.copper).turn("z", [[z - len, 0], [z - len + bullet * 0.12, neck * 0.3], [z - len + bullet * 0.5, neck * 0.78], [z - c - bullet * 0.1, neck * 0.96], [z - c, neck * 0.96]], x, y, 12, 0);
    return this.of(m);
  }
  tapeRound(z0, z1, prof, grow) { return this.of(X.tape).cut("z", prof.map((p) => [p[0] * (1 + grow), p[1] + (p[1] - prof.cy) * grow, p[2]]), z0, z1, 0.0006); }
}
const oct = (w, y0, y1, c) => [[-w + c, y0], [w - c, y0], [w, y0 + c], [w, y1 - c], [w - c, y1], [-w + c, y1], [-w, y1 - c], [-w, y0 + c]];
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/* ---------------------------------------------------------------
   The guns. Each draws itself into K and says where its anchors are.
   --------------------------------------------------------------- */
const GUNS = {
  /* A carbine: forged upper and lower, a free-floated handguard with slots through it, a reflex sight. */
  kestrel(K) {
    const y = 0.071;
    // barrel, gas block, flash hider
    K.of(X.black).turn("z", [[-0.532, 0], [-0.532, 0.0082], [-0.415, 0.0082], [-0.415, 0.0093], [-0.18, 0.0093], [-0.18, 0]], 0, y, 20);
    K.of(X.park).barrel(-0.574, -0.53, 0.0112, 0.0042, y);
    K.fine(() => { for (let i = 0; i < 6; i++) K.turned("z", i * Math.PI / 3, [0, y, 0], () => K.of(X.hole).cut("x", slot(-0.566, -0.545, y + 0.0113, 0.0011), -0.0013, 0.0013, 0)); K.of(X.worn).turn("z", [[-0.5315, 0.0105], [-0.5275, 0.0105]], 0, y, 6, 0.0004); });
    K.of(X.black).box(0, y + 0.004, -0.412, 0.021, 0.027, 0.018, 0.002).pin(0.0105, y, -0.412, 0.0022, 1, "screw").pin(0.0105, y, -0.406, 0.0022, 1, "screw");
    // handguard: a dark core, and eight slotted skins round it
    K.of(X.dark).turn("z", [[-0.398, 0.0105], [-0.398, 0.0178], [-0.19, 0.0178], [-0.19, 0]], 0, y, 8, 0);
    const holes = [-0.372, -0.330, -0.288, -0.246].map((z) => slot(z, z + 0.030, y, 0.0036));
    K.of(X.park);
    for (let i = 0; i < 8; i++) {
      if (i === 2) continue;                                     // the top is the rail's
      const w = i % 2 ? 0.0062 : 0.0092;
      K.turned("z", i * Math.PI / 4, [0, y, 0], () => K.cut("x", [[-0.4, y - w], [-0.192, y - w], [-0.192, y + w], [-0.4, y + w]], 0.0192, 0.0222, 0.0007, i % 2 ? null : holes));
    }
    K.cut("z", [[-0.0112, y + 0.0165], [0.0112, y + 0.0165], [0.0095, y + 0.0255], [-0.0095, y + 0.0255]], -0.4, -0.188, 0.0006);
    K.of(X.black).rail(-0.4, -0.19, 0.104);
    K.fine(() => { K.of(X.park).turn("z", [[-0.4025, 0.0192], [-0.4025, 0.0215], [-0.399, 0.0225], [-0.399, 0.019]], 0, y, 8, 0.0004); for (const z of [-0.202, -0.21]) for (const s of [-1, 1]) K.pin(s * 0.0222, y + 0.0055 * s, z, 0.0021, s, "screw"); });
    // upper receiver, with the ejection port really through it and the carrier inside
    const up = (h) => [[-0.0128, 0.05], [0.0128, 0.05], [0.0142, 0.056], [0.0142, 0.079, 0.004], [0.0092, 0.0952, 0.002], [-0.0092, 0.0952, 0.002], [-0.0142, 0.079, 0.004], [-0.0142, 0.056]];
    K.of(X.park).cut("z", up(), -0.19, -0.128, 0.0008).cut("z", up(), -0.07, 0.034, 0.0008);
    K.cut("z", [[-0.0128, 0.05], [0.0128, 0.05], [0.0142, 0.0555], [0.0125, 0.0605], [0.0035, 0.0605], [0.0035, 0.0795], [0.0132, 0.0795], [0.0092, 0.0952, 0.002], [-0.0092, 0.0952, 0.002], [-0.0142, 0.079, 0.004], [-0.0142, 0.056]], -0.128, -0.07, 0);
    K.of(X.bare).turn("z", [[-0.128, 0], [-0.128, 0.0088], [-0.07, 0.0088], [-0.07, 0]], 0.0025, 0.07, 18, 0);
    K.fine(() => {
      K.of(X.dark).cut("x", slot(-0.118, -0.108, 0.0705, 0.0018), 0.0104, 0.0116, 0);
      K.of(X.black).turned("z", -0.5, [0.0142, 0.0565, 0], () => K.box(0.0152, 0.0475, -0.099, 0.0016, 0.018, 0.054, 0.0004));   // the dust cover, hanging open
      K.of(X.worn).rod([[0.0148, 0.0565, -0.13], [0.0148, 0.0565, -0.068]], 0.0011, 6);
      K.of(X.park).cut("x", [[-0.066, 0.063], [-0.052, 0.063], [-0.066, 0.084]], 0.0135, 0.0185, 0.0012);                           // brass deflector
      K.turned("y", 0.35, [0.0142, 0.072, -0.02], () => K.of(X.park).turn("z", [[-0.036, 0], [-0.036, 0.0066], [-0.012, 0.0066], [-0.012, 0]], 0.0165, 0.073, 14).of(X.black).turn("z", [[-0.012, 0.0055], [-0.006, 0.0055], [-0.006, 0.0062], [-0.002, 0.0062], [-0.002, 0]], 0.0165, 0.073, 10));   // forward assist
    });
    K.of(X.black).rail(-0.188, 0.032, 0.104);
    // lower
    const well = [[-0.17, 0.052], [-0.1725, 0.0], [-0.1, -0.006], [-0.094, 0.014, 0.003], [-0.089, 0.0235, 0.004], [-0.03, 0.0235], [-0.022, 0.012, 0.004], [0.02, 0.018, 0.006], [0.036, 0.04, 0.008], [0.044, 0.05], [0.044, 0.056], [-0.17, 0.056]];
    K.of(X.park).cut("x", well, -0.0115, 0.0115, 0.0012);
    K.cut("x", [[-0.174, 0.05], [-0.176, -0.003], [-0.1, -0.0095], [-0.094, 0.016, 0.004], [-0.094, 0.05]], -0.0142, 0.0142, 0.0016);
    K.fine(() => {
      for (const s of [-1, 1]) {
        K.of(X.park).cut("x", [[-0.166, 0.03], [-0.166, 0.004], [-0.106, 0.0], [-0.106, 0.03, 0.006]], s > 0 ? 0.0138 : -0.0152, s > 0 ? 0.0152 : -0.0138, 0.0006);
        K.pin(s * 0.0142, 0.048, -0.167, 0.003, s).pin(s * 0.0115, 0.046, 0.026, 0.003, s).pin(s * 0.0115, 0.036, -0.052, 0.0019, s).pin(s * 0.0115, 0.04, -0.034, 0.0019, s);
      }
      K.of(X.black).turn("x", [[0.0142, 0], [0.0142, 0.0045], [0.0168, 0.0045], [0.0168, 0]], -0.098, 0.034, 14);                      // magazine release
      K.of(X.black).cut("x", [[-0.106, 0.046, 0.002], [-0.088, 0.044, 0.002], [-0.09, 0.034, 0.002], [-0.1, 0.03, 0.002], [-0.106, 0.034, 0.002]], -0.0168, -0.0148, 0.0005);   // bolt catch
      for (const s of [-1, 1]) K.of(X.black).turn("x", s > 0 ? [[0.0115, 0], [0.0115, 0.0048], [0.0132, 0.0048], [0.0132, 0]] : [[-0.0132, 0], [-0.0132, 0.0048], [-0.0115, 0.0048], [-0.0115, 0]], -0.012, 0.037, 14);
      K.of(X.black).cut("x", [[-0.013, 0.0395], [-0.03, 0.0385, 0.0012], [-0.03, 0.0345, 0.0012], [-0.013, 0.0345]], -0.0148, -0.0125, 0.0006);  // selector
      K.of(X.white).box(-0.0116, 0.0445, -0.03, 0.0004, 0.0035, 0.0008, 0).of(X.red).box(-0.0116, 0.0445, -0.006, 0.0004, 0.0035, 0.0008, 0);
    });
    K.of(X.park).guard([[0, 0.012, -0.095], [0, -0.001, -0.09], [0, -0.0035, -0.082], [0, -0.0035, -0.046], [0, 0.0005, -0.036], [0, 0.012, -0.028]], 0.0026);
    K.trigger(0.026, -0.056, 0.022);
    // grip
    K.of(X.grip).loft([{ p: [0, 0.024, 0.0], a: 0.0115, b: 0.021, d: [0.1, 1] }, { p: [0, 0.008, 0.004], a: 0.0135, b: 0.0205, d: [0.2, 1] }, { p: [0, -0.012, 0.013], a: 0.0142, b: 0.0178, d: [0.36, 1] }, { p: [0, -0.034, 0.022], a: 0.0145, b: 0.0178, d: [0.38, 1] }, { p: [0, -0.058, 0.0315], a: 0.0145, b: 0.0195, d: [0.38, 1] }, { p: [0, -0.071, 0.037], a: 0.0142, b: 0.0205, d: [0.38, 1] }]);
    K.of(X.poly).loft([{ p: [0, -0.07, 0.0367], a: 0.0148, b: 0.0212, d: [0.38, 1], w: 0.6 }, { p: [0, -0.0755, 0.039], a: 0.0144, b: 0.0208, d: [0.38, 1] }]);
    // buffer tube and stock
    K.of(X.black).turn("z", [[0.034, 0], [0.034, 0.0175], [0.041, 0.0175], [0.041, 0.0145], [0.2, 0.0145], [0.2, 0]], 0, y - 0.002, 20);
    K.fine(() => K.of(X.worn).turn("z", [[0.041, 0.0145], [0.041, 0.0172], [0.0465, 0.0172], [0.0465, 0.0145]], 0, y - 0.002, 10, 0.0008));
    const butt = [[0.105, 0.09, 0.004], [0.256, 0.094, 0.003], [0.258, -0.032, 0.003], [0.232, -0.034, 0.006], [0.212, 0.012, 0.03], [0.17, 0.034, 0.02], [0.112, 0.042, 0.006], [0.1, 0.056, 0.004]];
    K.of(X.poly).cut("x", butt, -0.0105, 0.0105, 0.002, [[[0.196, 0.045, 0.006], [0.236, 0.046, 0.006], [0.24, -0.006, 0.006], [0.23, -0.004, 0.006]]]);
    K.cut("x", [[0.102, 0.092, 0.006], [0.256, 0.096, 0.004], [0.256, 0.052, 0.004], [0.104, 0.05, 0.006]], -0.0195, 0.0195, 0.004);
    K.of(X.rubber).cut("x", [[0.256, 0.097, 0.004], [0.266, 0.094, 0.004], [0.2665, -0.032, 0.004], [0.257, -0.036, 0.004]], -0.0185, 0.0185, 0.0028);
    K.fine(() => { for (let i = 0; i < 9; i++) K.of(X.rubber).box(0, 0.082 - i * 0.0125, 0.2664, 0.03, 0.005, 0.002, 0.0007); K.of(X.poly).cut("x", [[0.12, 0.046, 0.003], [0.17, 0.043, 0.003], [0.166, 0.034, 0.003], [0.126, 0.037, 0.003]], -0.006, 0.006, 0.001); });
    // what somebody did to it: spare cord wound round the stock, tape on the magazine, three marks
    K.of(X.strap); if (K.low) K.cut("x", [[0.128, 0.0945], [0.165, 0.0955], [0.165, 0.049], [0.128, 0.0475]], -0.0206, 0.0206, 0);
    K.fine(() => { for (let i = 0; i < 9; i++) { const z = 0.128 + i * 0.0042; K.rod([[-0.0165, 0.0945, z], [0.0165, 0.0948, z + 0.0008], [0.0204, 0.0905, z + 0.001], [0.0206, 0.0535, z + 0.0016], [0.0165, 0.0482, z + 0.002], [-0.0165, 0.0479, z + 0.003], [-0.0206, 0.0535, z + 0.0034], [-0.0204, 0.0905, z + 0.004], [-0.0165, 0.0945, z + 0.0042]], 0.0021, 6); } }); K.fine(() => { for (let i = 0; i < 3; i++) K.of(X.white).box(-0.01535, 0.018 + (i % 2) * 0.0006, -0.148 + i * 0.007, 0.0004, 0.016, 0.0018, 0); });
    K.fine(() => K.of(X.worn).rod([[0, y - 0.022, -0.386], [-0.007, y - 0.03, -0.386], [0, y - 0.036, -0.386], [0.007, y - 0.03, -0.386], [0, y - 0.022, -0.386]], 0.0013, 6));
    // the sight: a hood round a pane, its dot on the axis
    K.of(X.black).box(0, 0.1075, -0.042, 0.03, 0.008, 0.042, 0.0015).box(0, 0.1145, -0.042, 0.024, 0.0075, 0.036, 0.0015);
    K.cut("z", [[-0.0205, 0.115, 0.002], [0.0205, 0.115, 0.002], [0.0205, 0.1665, 0.006], [-0.0205, 0.1665, 0.006]], -0.0545, -0.031, 0.0012, Object.assign([[[-0.0172, 0.1195, 0.002], [0.0172, 0.1195, 0.002], [0.0172, 0.1635, 0.005], [-0.0172, 0.1635, 0.005]]], { keep: true }));
    K.fine(() => { K.pin(0.015, 0.108, -0.052, 0.0028, 1, "screw").pin(0.015, 0.108, -0.032, 0.0028, 1, "screw").pin(-0.015, 0.108, -0.042, 0.0034, -1, "screw"); K.of(X.worn).turn("x", [[0.0205, 0], [0.0205, 0.0042], [0.0235, 0.0042], [0.0235, 0]], -0.043, 0.128, 12); for (const z of [-0.028, 0.012]) K.of(X.black).box(0, 0.1075, z + 0.012, 0.021, 0.007, 0.012, 0.001); K.box(0, 0.108, -0.385, 0.021, 0.008, 0.016, 0.001); });
    K.pane([[-0.0174, 0.1193], [0.0174, 0.1193], [0.0174, 0.1637], [-0.0174, 0.1637]], -0.046, 0.142);
    // charging handle
    K.use("charge", 0, 0.0905, 0.036).of(X.black).box(0, 0.0905, 0.0385, 0.036, 0.0078, 0.009, 0.0012).box(0, 0.0905, 0.0, 0.0125, 0.0062, 0.075, 0.0008).box(-0.0185, 0.0905, 0.0355, 0.006, 0.0068, 0.014, 0.001);
    K.fine(() => { for (let i = 0; i < 4; i++) K.box(-0.0217, 0.0905, 0.031 + i * 0.003, 0.0012, 0.006, 0.0014, 0.0003); });
    K.travel.charge = { back: 0.07 };
    // magazine
    K.use("mag", 0, 0.02, -0.136).of(X.park);
    const c = (t) => { const a = Math.max(0, t - 0.3) * 0.48; return [-0.136 - 0.007 * t - 0.03 * Math.max(0, t - 0.25) ** 1.6, 0.036 - 0.17 * t, a]; };
    const strip = (h, o0, o1) => { const f = [], b = []; for (let i = 0; i <= 8; i++) { const [z, v, a] = c(i / 8); f.push([z - (0.0305 - o0) * Math.cos(a), v + (0.0305 - o0) * Math.sin(a) * 0.55]); b.push([z + (0.0305 - o1) * Math.cos(a), v - (0.0305 - o1) * Math.sin(a) * 0.55]); } return f.concat(b.reverse()); };
    K.cut("x", strip(0, 0, 0), -0.0102, 0.0102, 0.0018);
    K.fine(() => { for (const [a, b] of [[0.006, 0.046], [0.024, 0.026], [0.044, 0.006]]) K.cut("x", strip(0, a, b), -0.0112, 0.0112, 0.0007); });
    const e = c(1);
    K.of(X.poly).turned("x", 0.24, [0, e[1], e[0]], () => K.box(0, e[1] - 0.003, e[0] + 0.001, 0.0256, 0.011, 0.068, 0.0022));
    K.of(X.etape).cut("x", [[-0.1705, -0.058], [-0.1085, -0.052], [-0.1105, -0.075], [-0.1735, -0.082]], -0.0118, 0.0118, 0.001);
    K.of(X.park).box(-0.0088, 0.039, -0.133, 0.0022, 0.007, 0.046, 0.0004).box(0.0088, 0.039, -0.133, 0.0022, 0.007, 0.046, 0.0004);
    K.round(0.002, 0.0395, -0.109, 0.055, 0.0047, 0.017, 0.0031); K.fine(() => K.round(-0.0025, 0.0335, -0.109, 0.055, 0.0047, 0.017, 0.0031));
    K.travel.mag = { drop: [0, -0.165, 0.012] };
    K.use("shell", 0.012, 0.07, -0.075).round(0.012, 0.07, -0.075, 0.045, 0.0048, 0.0, 0.0032);
    return { muzzle: V(0, 0.071, -0.574), sight: V(0, 0.142, -0.042), support: V(0, 0.049, -0.239), at: { feed: V(0, -0.075, -0.142), charge: V(-0.02, 0.0905, 0.037), port: V(0.018, 0.071, -0.095) } };
  },

  /* A machine pistol in stamped steel and polymer, its wire stock folded along the side. */
  hornet(K) {
    const y = 0.036, body = (r) => [[-0.0145, 0.016, 0.002], [0.0145, 0.016, 0.002], [0.0165, 0.024, 0.002], [0.0165, 0.05, 0.004], [0.011, 0.0605, 0.002], [-0.011, 0.0605, 0.002], [-0.0165, 0.05, 0.004], [-0.0165, 0.024, 0.002]];
    K.of(X.park).cut("z", body(), -0.216, -0.104, 0.001).cut("z", body(), -0.058, 0.066, 0.001);
    K.cut("z", [[-0.0145, 0.016, 0.002], [0.0145, 0.016, 0.002], [0.0165, 0.024], [0.0165, 0.0275], [0.005, 0.0275], [0.005, 0.0475], [0.0165, 0.0475], [0.0165, 0.05, 0.003], [0.011, 0.0605, 0.002], [-0.011, 0.0605, 0.002], [-0.0165, 0.05, 0.004], [-0.0165, 0.024, 0.002]], -0.104, -0.058, 0);
    K.of(X.black).turn("z", [[-0.262, 0], [-0.262, 0.0088], [-0.214, 0.0088], [-0.214, 0]], 0, y, 20);
    K.of(X.park).turn("z", [[-0.244, 0.0088], [-0.244, 0.0135], [-0.215, 0.0135]], 0, y, 20, 0.0008).of(X.worn).barrel(-0.286, -0.258, 0.0074, 0.0046, y);
    K.fine(() => { for (let i = 0; i < 6; i++) K.of(X.worn).turn("z", [[-0.279 + i * 0.0026, 0.0074], [-0.2782 + i * 0.0026, 0.0081], [-0.2774 + i * 0.0026, 0.0074]], 0, y, 16, 0); for (let i = 0; i < 12; i++) K.turned("z", i * Math.PI / 6, [0, y, 0], () => K.of(X.park).box(0, y + 0.0137, -0.23, 0.0022, 0.0012, 0.022, 0.0003)); });
    K.of(X.black).rail(-0.21, 0.03, 0.0675);
    // cooling slots down both sides of the front, and rivets where the shell is folded
    K.fine(() => { for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) K.of(X.hole).cut("x", slot(-0.206 + i * 0.023, -0.19 + i * 0.023, 0.041, 0.0028), s > 0 ? 0.0165 : -0.0168, s > 0 ? 0.0168 : -0.0165, 0); for (const z of [-0.05, 0.0, 0.052]) K.pin(s * 0.0165, 0.022, z, 0.0022, s); K.of(X.park).cut("x", [[-0.05, 0.041], [0.056, 0.041], [0.056, 0.038], [-0.05, 0.038]], s > 0 ? 0.0162 : -0.0176, s > 0 ? 0.0176 : -0.0162, 0.0006); } });
    // lower: one polymer moulding from the hand stop to the grip
    K.of(X.poly).cut("x", [[-0.226, 0.026, 0.002], [-0.228, 0.004, 0.005], [-0.214, 0.001, 0.004], [-0.154, 0.004, 0.004], [-0.147, -0.022, 0.003], [-0.0795, -0.022, 0.003], [-0.076, 0.002, 0.004], [-0.022, 0.004, 0.004], [0.056, 0.012, 0.006], [0.062, 0.026, 0.002]], -0.0152, 0.0152, 0.0022);
    K.fine(() => { for (const s of [-1, 1]) for (let i = 0; i < 8; i++) K.of(X.poly).box(s * 0.0155, 0.0115, -0.218 + i * 0.008, 0.0022, 0.013, 0.0036, 0.0007); for (const s of [-1, 1]) K.pin(s * 0.0152, 0.012, -0.015, 0.0028, s).pin(s * 0.0152, 0.013, 0.044, 0.0032, s, "screw"); });
    K.of(X.poly).guard([[0, 0.002, -0.078], [0, -0.012, -0.075], [0, -0.0245, -0.068], [0, -0.0265, -0.056], [0, -0.0255, -0.03], [0, -0.019, -0.021], [0, -0.008, -0.016]], 0.0034);
    K.trigger(0.004, -0.045, 0.021);
    K.of(X.grip).loft([{ p: [0, 0.008, 0.0], a: 0.0145, b: 0.0215, d: [0.1, 1] }, { p: [0, -0.012, 0.004], a: 0.0148, b: 0.019, d: [0.24, 1] }, { p: [0, -0.04, 0.0125], a: 0.0152, b: 0.0182, d: [0.28, 1] }, { p: [0, -0.07, 0.0215], a: 0.0152, b: 0.0186, d: [0.28, 1] }, { p: [0, -0.09, 0.027], a: 0.015, b: 0.0198, d: [0.28, 1] }]);
    K.of(X.poly).loft([{ p: [0, -0.089, 0.0268], a: 0.0156, b: 0.0208, d: [0.28, 1], w: 0.6 }, { p: [0, -0.0955, 0.0288], a: 0.0152, b: 0.0204, d: [0.28, 1] }]);
    // the stock, folded up the left side
    K.of(X.black).box(-0.0175, 0.03, 0.058, 0.007, 0.03, 0.012, 0.0014).rod([[-0.0205, 0.041, 0.058], [-0.0215, 0.0425, 0.03], [-0.0215, 0.0425, -0.135], [-0.0215, 0.039, -0.15], [-0.0215, -0.002, -0.158], [-0.0215, -0.008, -0.15], [-0.0205, 0.0145, -0.05], [-0.0205, 0.019, 0.058]], 0.0026, 10);
    K.of(X.rubber).rod([[-0.022, 0.034, -0.1515], [-0.022, 0.004, -0.157]], 0.0042, 10);
    // irons: a ring behind, a post between ears in front
    K.of(X.black).box(0, 0.0655, 0.044, 0.026, 0.008, 0.016, 0.0014).cut("z", [[-0.011, 0.068], [0.011, 0.068], [0.011, 0.084, 0.007], [0.0085, 0.0905, 0.004], [-0.0085, 0.0905, 0.004], [-0.011, 0.084, 0.007]], 0.041, 0.0475, 0.0008, Object.assign([[[-0.0055, 0.0745, 0.0054], [0.0055, 0.0745, 0.0054], [0.0055, 0.0855, 0.0054], [-0.0055, 0.0855, 0.0054]]], { keep: true }));
    K.box(0, 0.0695, -0.2, 0.022, 0.008, 0.014, 0.0012).cut("x", [[-0.2035, 0.07], [-0.1965, 0.07], [-0.1985, 0.08], [-0.2015, 0.08]], -0.0011, 0.0011, 0.0002);
    for (const s of [-1, 1]) K.cut("x", [[-0.206, 0.071], [-0.194, 0.071], [-0.196, 0.086, 0.002], [-0.203, 0.086, 0.002]], s > 0 ? 0.0075 : -0.0097, s > 0 ? 0.0097 : -0.0075, 0.0005);
    K.fine(() => K.of(X.white).box(0, 0.0785, -0.1964, 0.0016, 0.0022, 0.0004, 0).pin(0.013, 0.0655, 0.044, 0.003, 1, "screw"));
    K.fine(() => { for (let i = 0; i < 2; i++) K.of(X.yellow).box(0.0166, 0.0545 - i * 0.0001, 0.02 + i * 0.012, 0.0004, 0.006, 0.006, 0); });
    // bolt and its knob, which ride together
    K.use("charge", -0.0165, 0.05, -0.09).of(X.bare).turn("z", [[-0.104, 0], [-0.104, 0.0092], [-0.01, 0.0092], [-0.01, 0]], 0.004, 0.0375, 18, 0.0008);
    K.of(X.black).box(-0.019, 0.05, -0.09, 0.007, 0.007, 0.011, 0.001).turn("x", [[-0.0345, 0], [-0.0345, 0.0052], [-0.032, 0.0062], [-0.026, 0.0062], [-0.0235, 0.0042], [-0.0225, 0.0042], [-0.0225, 0]], -0.09, 0.05, 16);
    K.use("body").of(X.hole).cut("x", slot(-0.1, -0.03, 0.05, 0.0022), -0.0168, -0.0164, 0);
    K.travel.charge = { back: 0.05, fires: true };
    K.use("mag", 0, 0.0, -0.1135).of(X.black).cut("x", [[-0.1325, 0.026, 0.001], [-0.0945, 0.026, 0.001], [-0.088, -0.136], [-0.126, -0.136]], -0.0108, 0.0108, 0.0016);
    K.fine(() => { for (const o of [0.006, 0.0165, 0.027]) K.cut("x", [[-0.1325 + o + 0.0015, -0.026], [-0.1325 + o + 0.0055, -0.026], [-0.126 + o + 0.0038, -0.132], [-0.126 + o - 0.0002, -0.132]], -0.0117, 0.0117, 0.0006); for (let i = 0; i < 5; i++) K.of(X.hole).turn("x", [[-0.0111, 0], [-0.0111, 0.0016], [-0.0109, 0.0016]], -0.096 + i * 0.0009, -0.04 - i * 0.021, 8, 0); });
    K.of(X.poly).turned("x", -0.04, [0, -0.136, -0.107], () => K.box(0, -0.1385, -0.107, 0.0256, 0.008, 0.045, 0.0018));
    K.of(X.black).box(-0.0092, 0.029, -0.113, 0.0022, 0.007, 0.03, 0.0004).box(0.0092, 0.029, -0.113, 0.0022, 0.007, 0.03, 0.0004).round(0, 0.0305, -0.0995, 0.0285, 0.0049, 0.0105);
    K.travel.mag = { drop: [0, -0.155, 0.006] };
    K.use("shell", 0.012, 0.037, -0.068).round(0.012, 0.037, -0.068, 0.019, 0.0049, 0);
    return { muzzle: V(0, 0.036, -0.286), sight: V(0, 0.08, 0.044), support: V(0, 0.021, -0.186), at: { feed: V(0, -0.085, -0.109), charge: V(-0.031, 0.05, -0.09), port: V(0.02, 0.0375, -0.08) } };
  },

  /* A service pistol, its slide worn silver at every corner. */
  wasp(K) {
    const y = 0.027;
    // frame
    K.of(X.poly).cut("x", [[-0.145, 0.0125], [-0.145, 0.003, 0.002], [-0.098, 0.0, 0.002], [-0.088, -0.003, 0.004], [-0.03, -0.003, 0.004], [0.028, 0.002], [0.04, 0.0095, 0.003], [0.041, 0.0135, 0.001], [0.034, 0.0135]], -0.0118, 0.0118, 0.0014);
    K.fine(() => { K.of(X.poly); for (let i = 0; i < 4; i++) K.box(0, 0.0022, -0.139 + i * 0.0085, 0.0205, 0.0045, 0.0052, 0.0006); for (const s of [-1, 1]) K.pin(s * 0.0118, 0.006, -0.066, 0.0019, s).pin(s * 0.0118, 0.008, -0.02, 0.0016, s); K.of(X.black).cut("x", [[-0.062, 0.0118, 0.0015], [-0.03, 0.0122, 0.0015], [-0.03, 0.0085, 0.0015], [-0.052, 0.006, 0.0015], [-0.064, 0.0072, 0.0015]], -0.0137, -0.0114, 0.0005); K.turn("x", [[-0.0136, 0], [-0.0136, 0.0036], [-0.0114, 0.0036], [-0.0114, 0]], -0.024, -0.005, 12, 0.0005); });
    K.of(X.poly).guard([[0, 0.0, -0.09], [0, -0.012, -0.0885], [0, -0.0245, -0.083], [0, -0.0275, -0.072], [0, -0.0265, -0.043], [0, -0.0195, -0.031], [0, -0.008, -0.025]], 0.0031);
    K.trigger(0.0025, -0.056, 0.019);
    K.of(X.grip).loft([{ p: [0, 0.006, 0.006], a: 0.0118, b: 0.031, d: [0.05, 1], n: 3 }, { p: [0, -0.008, 0.0065], a: 0.0132, b: 0.0255, d: [0.2, 1], n: 3 }, { p: [0, -0.026, 0.0115], a: 0.0142, b: 0.0235, d: [0.22, 1], n: 3 }, { p: [0, -0.05, 0.0175], a: 0.0145, b: 0.0238, d: [0.22, 1], n: 3 }, { p: [0, -0.074, 0.0225], a: 0.0145, b: 0.0245, d: [0.22, 1], n: 3 }, { p: [0, -0.08, 0.0238], a: 0.0142, b: 0.0242, d: [0.22, 1], n: 3 }]);
    // barrel, showing at the muzzle and through the port
    K.of(X.worn).barrel(-0.156, -0.05, 0.0066, 0.0046, y);
    K.of(X.bare).box(0, 0.0325, -0.047, 0.0165, 0.015, 0.031, 0.001);
    // slide
    K.use("slide", 0, y, 0).of(X.park);
    const s1 = [[-0.0128, 0.0135], [0.0128, 0.0135], [0.0128, 0.0335], [0.0088, 0.0415, 0.0012], [-0.0088, 0.0415, 0.0012], [-0.0128, 0.0335]], thin = s1.map((p) => [p[0] * 0.92, p[1], p[2]]), nose = [[-0.0128, 0.0135], [0.0128, 0.0135], [0.0128, 0.0335], [0.0088, 0.0415, 0.0012], [-0.0088, 0.0415, 0.0012], [-0.0128, 0.0335]];
    K.cut("z", nose, -0.151, -0.128, 0.001, Object.assign([[[-0.0072, y - 0.0072, 0.007], [0.0072, y - 0.0072, 0.007], [0.0072, y + 0.0072, 0.007], [-0.0072, y + 0.0072, 0.007]]], { keep: true }));
    K.cut("z", s1, -0.128, -0.064, 0.0006);
    K.cut("z", [[-0.0128, 0.0135], [0.0128, 0.0135], [0.0128, 0.0235], [0.0086, 0.0235], [0.0086, 0.0225], [-0.0086, 0.0225], [-0.0086, 0.0335], [-0.0128, 0.0335]], -0.064, -0.03, 0);
    K.cut("z", s1, -0.03, 0.006, 0.0006);
    if (K.low) K.cut("z", s1, 0.006, 0.039, 0);
    else { K.cut("z", thin, 0.006, 0.034, 0).cut("z", s1, 0.034, 0.0395, 0.0008); for (let i = 0; i < 7; i++) K.cut("z", s1, 0.0078 + i * 0.0037, 0.0097 + i * 0.0037, 0.0003); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) K.of(X.hole).turned("x", 0.18, [0, 0.026, -0.118], () => K.box(s * 0.0128, 0.026, -0.124 + i * 0.004, 0.0003, 0.013, 0.0014, 0)); }
    K.fine(() => { K.of(X.worn).box(0.0087, 0.034, -0.014, 0.0085, 0.005, 0.03, 0.0006); K.of(X.dark).turn("z", [[0.0393, 0], [0.0393, 0.005], [0.0399, 0.005], [0.0399, 0]], 0, 0.024, 14, 0); K.of(X.white).box(-0.01295, 0.0275, -0.1, 0.0003, 0.0016, 0.022, 0).box(-0.01295, 0.0235, -0.1, 0.0003, 0.0016, 0.022, 0); });
    // sights: three dots on one line
    K.of(X.black).cut("z", [[-0.0098, 0.0405], [0.0098, 0.0405], [0.0084, 0.0475], [0.0021, 0.0475], [0.0021, 0.0437], [-0.0021, 0.0437], [-0.0021, 0.0475], [-0.0084, 0.0475]], 0.012, 0.0205, 0.0004);
    K.cut("x", [[-0.146, 0.041], [-0.134, 0.041], [-0.1385, 0.047], [-0.1425, 0.047]], -0.0016, 0.0016, 0.0003);
    K.fine(() => { K.of(X.white); for (const x of [-0.0053, 0.0053]) K.turn("z", [[0.0205, 0.0], [0.0206, 0.0011], [0.0207, 0]], x, 0.0453, 10, 0); K.turn("z", [[-0.1376, 0], [-0.1375, 0.0011], [-0.1362, 0]], 0, 0.0452, 10, 0); });
    K.travel.slide = { back: 0.042 };
    K.use("hammer", 0, 0.013, 0.038).of(X.worn).cut("x", [[0.034, 0.01, 0.001], [0.041, 0.01, 0.001], [0.0415, 0.02], [0.047, 0.027, 0.0016], [0.043, 0.0305, 0.0016], [0.0395, 0.0285], [0.037, 0.02]], -0.0031, 0.0031, 0.0007);
    K.travel.hammer = { turn: 0.75 };
    // magazine: only its floor shows until it drops
    K.use("mag", 0, -0.04, 0.0145).of(X.worn).turned("x", -0.217, [0, -0.04, 0.0145], () => { K.box(0, -0.028, 0.0145, 0.0195, 0.098, 0.03, 0.0016); K.fine(() => { for (let i = 0; i < 5; i++) K.of(X.hole).turn("x", [[-0.0099, 0], [-0.0099, 0.0016], [-0.0097, 0.0016]], 0.021, -0.058 + i * 0.014, 8, 0); }); K.of(X.poly).box(0, -0.082, 0.012, 0.0265, 0.0085, 0.05, 0.002); K.of(X.worn).box(-0.0085, 0.0225, 0.0165, 0.0018, 0.006, 0.024, 0.0003).box(0.0085, 0.0225, 0.0165, 0.0018, 0.006, 0.024, 0.0003).round(0, 0.0245, 0.0285, 0.0285, 0.0049, 0.0105); });
    K.travel.mag = { drop: [0, -0.125, 0.028] };
    K.use("shell", 0.008, 0.031, -0.035).round(0.008, 0.031, -0.035, 0.019, 0.0049, 0);
    return { muzzle: V(0, 0.027, -0.156), sight: V(0, 0.047, 0.016), support: V(0, -0.022, 0.003), at: { feed: V(0, -0.082, 0.024), charge: V(-0.013, 0.034, 0.022), port: V(0.014, 0.034, -0.046) } };
  },

  /* A .50 revolver: six chambers, a slab of a barrel, walnut. */
  brick(K) {
    const y = 0.027, cy = 0.0118;
    // barrel with a full lug and a vented rib
    K.of(X.park).cut("z", [[-0.0115, 0.001, 0.004], [0.0115, 0.001, 0.004], [0.0132, 0.02, 0.004], [0.0125, 0.036, 0.005], [0.006, 0.0425], [-0.006, 0.0425], [-0.0125, 0.036, 0.005], [-0.0132, 0.02, 0.004]], -0.274, -0.108, 0.0014);
    K.of(X.worn).barrel(-0.278, -0.27, 0.0095, 0.0064, y).of(X.dark).turn("z", [[-0.262, 0], [-0.262, 0.0032], [-0.12, 0.0032], [-0.12, 0]], 0, 0.0055, 10, 0);
    K.of(X.park).cut("x", [[-0.274, 0.0415], [-0.036, 0.0415], [-0.036, 0.052, 0.001], [-0.27, 0.052, 0.002]], -0.0056, 0.0056, 0.0007, [0, 1, 2, 3, 4].map((i) => slot(-0.262 + i * 0.03, -0.242 + i * 0.03, 0.0455, 0.0021)));
    K.fine(() => { for (let i = 0; i < 34; i++) K.box(0, 0.0522, -0.25 + i * 0.0058, 0.0085, 0.0009, 0.0024, 0.0002); K.of(X.hole).turn("z", [[-0.2744, 0], [-0.2744, 0.0034], [-0.274, 0.0034]], 0, 0.0085, 12, 0); });
    // frame round an open window
    K.of(X.park).cut("x", [[-0.112, 0.043, 0.002], [-0.028, 0.0435, 0.004], [-0.016, 0.034, 0.006], [-0.002, 0.018, 0.008], [0.012, 0.004, 0.004], [0.018, -0.012, 0.004], [-0.006, -0.018, 0.006], [-0.034, -0.0215, 0.004], [-0.086, -0.0215, 0.006], [-0.112, -0.006, 0.004]], -0.0098, 0.0098, 0.0016, Object.assign([[[-0.1, 0.0375, 0.001], [-0.0455, 0.0375, 0.001], [-0.0455, -0.0135, 0.001], [-0.1, -0.0135, 0.001]]], { keep: true }));
    K.cut("x", [[-0.0455, 0.041, 0.002], [-0.03, 0.0415, 0.004], [-0.018, 0.03, 0.006], [-0.012, 0.004, 0.006], [-0.03, -0.014, 0.004], [-0.0455, -0.012, 0.002]], -0.0142, 0.0142, 0.0024);
    K.fine(() => { K.pin(0.0142, 0.0, -0.036, 0.0026, 1, "screw").pin(0.0142, 0.03, -0.034, 0.002, 1, "screw").pin(0.0098, -0.0165, -0.07, 0.0022, 1, "screw").pin(-0.0098, -0.0165, -0.07, 0.0022, -1, "screw"); K.of(X.worn).cut("x", [[-0.045, 0.014, 0.002], [-0.03, 0.0155, 0.002], [-0.031, 0.0075, 0.002], [-0.044, 0.006, 0.002]], -0.0172, -0.0138, 0.0008); });
    // sights: a ramp with a bead, a notch
    K.of(X.black).cut("x", [[-0.272, 0.0515], [-0.24, 0.0515], [-0.262, 0.065], [-0.268, 0.065, 0.001]], -0.0017, 0.0017, 0.0004).cut("z", [[-0.0085, 0.0515], [0.0085, 0.0515], [0.0085, 0.0655], [0.0019, 0.0655], [0.0019, 0.061], [-0.0019, 0.061], [-0.0019, 0.0655], [-0.0085, 0.0655]], -0.0465, -0.038, 0.0005);
    K.fine(() => K.of(X.brass).turn("z", [[-0.2612, 0], [-0.2608, 0.0011], [-0.258, 0]], 0, 0.0634, 10, 0));
    K.of(X.park).guard([[0, -0.018, -0.087], [0, -0.034, -0.084], [0, -0.0455, -0.073], [0, -0.047, -0.058], [0, -0.0425, -0.039], [0, -0.031, -0.0275], [0, -0.016, -0.022]], 0.0028);
    K.trigger(-0.016, -0.054, 0.022);
    // grip: walnut either side of the strap, a brass medallion
    const g = (a) => [{ p: [0, 0.004, 0.004], a: a * 0.75, b: 0.012, d: [0.5, 1] }, { p: [0, -0.014, 0.012], a, b: 0.0155, d: [0.55, 1] }, { p: [0, -0.034, 0.0225], a: a * 1.06, b: 0.0165, d: [0.45, 1] }, { p: [0, -0.058, 0.033], a: a * 1.12, b: 0.0175, d: [0.35, 1] }, { p: [0, -0.082, 0.0405], a: a * 1.2, b: 0.0195, d: [0.22, 1] }, { p: [0, -0.097, 0.0425], a: a * 1.18, b: 0.0205, d: [0.12, 1] }];
    K.of(X.wood).loft(g(0.0135), 26);
    K.of(X.park).loft(g(0.0042).map((r) => ({ ...r, b: r.b + 0.0022 })), 16);
    K.fine(() => { for (const s of [-1, 1]) { K.of(X.brass).turn("x", s > 0 ? [[0.0135, 0], [0.0135, 0.0048], [0.0151, 0.0044], [0.0151, 0]] : [[-0.0151, 0], [-0.0151, 0.0044], [-0.0135, 0.0048], [-0.0135, 0]], 0.0205, -0.03, 16, 0.0004); K.pin(s * 0.0148, -0.066, 0.036, 0.0024, s, "screw"); } });
    K.of(X.leather).loft([{ p: [0, -0.079, 0.0397], a: 0.0168, b: 0.0212, d: [0.24, 1] }, { p: [0, -0.09, 0.0417], a: 0.017, b: 0.0216, d: [0.16, 1] }]);
    K.use("hammer", 0, 0.014, -0.012).of(X.worn).cut("x", [[-0.018, 0.01, 0.002], [-0.006, 0.008, 0.002], [-0.004, 0.028], [0.008, 0.038, 0.002], [0.0065, 0.043, 0.002], [-0.006, 0.042, 0.003], [-0.014, 0.0345], [-0.022, 0.034], [-0.022, 0.029]], -0.0042, 0.0042, 0.0009);
    K.fine(() => { for (let i = 0; i < 4; i++) K.box(0, 0.0432 - i * 0.0003, -0.0035 + i * 0.0026, 0.0098, 0.0012, 0.0012, 0.0002); });
    K.travel.hammer = { turn: 0.72 };
    // the crane swings; the cylinder is on it, with six rounds
    K.use("crane", -0.0095, -0.0105, -0.073).of(X.park).turn("z", [[-0.112, 0], [-0.112, 0.0045], [-0.097, 0.0045], [-0.097, 0]], -0.0095, -0.0105, 12).cut("z", [[-0.0125, -0.0135, 0.002], [-0.006, -0.0135, 0.002], [0.003, cy - 0.004], [0.003, cy + 0.004], [-0.0035, cy + 0.004]], -0.1035, -0.0995, 0.0005).of(X.worn).turn("z", [[-0.118, 0], [-0.118, 0.0024], [-0.0405, 0.0024], [-0.0405, 0]], 0, cy, 10);
    K.travel.crane = { turn: 1.5 };
    K.use("cylinder", 0, cy, -0.0725, "crane").of(X.worn);
    const R = 0.0232, ring = [];
    for (let i = 0; i < 6; i++) { const a0 = i * Math.PI / 3; for (const [d, r] of [[-19, R], [-9.5, R], [0, R], [9.5, R], [19, R], [25, R - 0.0024], [30, R - 0.0034], [35, R - 0.0024]]) { const a = Math.PI / 2 + a0 + d * Math.PI / 180; ring.push([Math.cos(a) * r, cy + Math.sin(a) * r]); } }
    K.cut("z", ring, -0.0985, -0.062, 0.0008).turn("z", [[-0.062, 0], [-0.062, R], [-0.0475, R], [-0.0475, 0]], 0, cy, 48);
    for (let i = 0; i < 6; i++) { const a = Math.PI / 2 + i * Math.PI / 3, x = Math.cos(a) * (y - cy), v = cy + Math.sin(a) * (y - cy); K.of(X.brass).turn("z", [[-0.0476, 0], [-0.0476, 0.0066], [-0.0461, 0.0066], [-0.0461, 0]], x, v, 16, 0.0004); K.fine(() => { K.of(X.lead).turn("z", [[-0.0463, 0.0022], [-0.0458, 0.0022], [-0.0458, 0]], x, v, 10, 0); K.of(X.hole).turn("z", [[-0.0987, 0], [-0.0987, 0.0062], [-0.0984, 0.0062]], x, v, 14, 0); K.of(X.lead).turn("z", [[-0.0989, 0], [-0.0989, 0.0036], [-0.0986, 0.0056]], x, v, 12, 0); K.of(X.hole).box(Math.cos(a + 0.5) * R * 0.985, cy + Math.sin(a + 0.5) * R * 0.985, -0.0525, 0.0036, 0.0036, 0.006, 0); }); }
    K.travel.cylinder = {};
    K.use("shell", 0, 0.027, -0.047).round(0, 0.027, -0.047, 0.041, 0.0064, 0.011);
    return { muzzle: V(0, 0.027, -0.278), sight: V(0, 0.065, -0.042), support: V(0, -0.038, 0.009), at: { feed: V(-0.036, 0.002, -0.045) } };
  },

  /* A pump gun cut down to a pistol grip, shells laced to its side. */
  mauler(K) {
    const y = 0.031, ty = 0.0015;
    K.of(X.black).barrel(-0.699, -0.27, 0.0118, 0.0094, y, 0, 26).turn("z", [[-0.69, 0], [-0.69, 0.0118], [-0.27, 0.0118], [-0.27, 0]], 0, ty, 22);
    K.of(X.worn).turn("z", [[-0.7, 0], [-0.7, 0.0072], [-0.697, 0.0132], [-0.684, 0.0132], [-0.684, 0]], 0, ty, 18);
    K.of(X.park).cut("z", [[-0.0135, ty - 0.0125, 0.006], [0.0135, ty - 0.0125, 0.006], [0.0135, y + 0.0125, 0.006], [-0.0135, y + 0.0125, 0.006]], -0.68, -0.668, 0.001);
    K.fine(() => { K.pin(0.0135, 0.0165, -0.674, 0.0028, 1, "screw").of(X.worn).rod([[0, ty - 0.012, -0.674], [0, ty - 0.019, -0.681], [0, ty - 0.025, -0.674], [0, ty - 0.019, -0.667], [0, ty - 0.012, -0.674]], 0.0014, 6); });
    // heat shield: a bent plate with holes punched in it, over the barrel
    K.of(X.park);
    const sh = [[-0.425, 0], [-0.4, 0], [-0.375, 0], [-0.35, 0], [-0.325, 0], [-0.3, 0]];
    for (const [a, w] of [[Math.PI / 2, 0.0068], [Math.PI / 4, 0.0056], [3 * Math.PI / 4, 0.0056], [0, 0.0045], [Math.PI, 0.0045]]) K.turned("z", a, [0, y, 0], () => K.cut("x", [[-0.44, y - w, 0.002], [-0.278, y - w, 0.002], [-0.278, y + w, 0.002], [-0.44, y + w, 0.002]], 0.0142, 0.0156, 0.0004, sh.map(([z]) => slot(z - 0.005, z + 0.006, y, 0.0027))));
    // receiver, open on the right where the shells leave
    const r = [[-0.0132, -0.013, 0.003], [0.0132, -0.013, 0.003], [0.0152, 0.004, 0.004], [0.0152, 0.036, 0.007], [0.0085, 0.0465, 0.004], [-0.0085, 0.0465, 0.004], [-0.0152, 0.036, 0.007], [-0.0152, 0.004, 0.004]];
    K.of(X.park).cut("z", r, -0.277, -0.158, 0.0014).cut("z", r, -0.082, -0.036, 0.0014);
    K.cut("z", [[-0.0132, -0.013, 0.003], [0.0132, -0.013, 0.003], [0.0152, 0.004, 0.004], [0.0152, 0.0195], [0.0035, 0.0195], [0.0035, 0.0405], [0.0128, 0.0405], [0.0085, 0.0465, 0.002], [-0.0085, 0.0465, 0.004], [-0.0152, 0.036, 0.007], [-0.0152, 0.004, 0.004]], -0.158, -0.082, 0);
    K.of(X.hole).cut("y", [[-0.0085, -0.2, 0.003], [0.0085, -0.2, 0.003], [0.0085, -0.138, 0.003], [-0.0085, -0.138, 0.003]], -0.0136, -0.0132, 0).of(X.worn).cut("y", [[-0.0065, -0.196, 0.003], [0.0065, -0.196, 0.003], [0.0065, -0.142, 0.003], [-0.0065, -0.142, 0.003]], -0.0142, -0.0136, 0);
    K.fine(() => { for (const s of [-1, 1]) K.pin(s * 0.0145, -0.002, -0.1, 0.0032, s).pin(s * 0.0145, -0.002, -0.066, 0.0032, s); K.pin(-0.0152, 0.02, -0.205, 0.0028, -1, "screw"); for (let i = 0; i < 20; i++) K.of(X.park).box(0, 0.047, -0.262 + i * 0.011, 0.0095, 0.0012, 0.004, 0.0003); });
    // trigger group
    K.of(X.black).cut("x", [[-0.142, -0.011], [-0.052, -0.011], [-0.054, -0.0165, 0.003], [-0.14, -0.0165, 0.003]], -0.0085, 0.0085, 0.0012).guard([[0, -0.014, -0.137], [0, -0.028, -0.133], [0, -0.0365, -0.122], [0, -0.037, -0.1], [0, -0.031, -0.083], [0, -0.015, -0.074]], 0.0026);
    K.trigger(-0.013, -0.102, 0.018).fine(() => K.of(X.worn).turn("x", [[-0.0108, 0], [-0.0108, 0.0032], [0.0108, 0.0032], [0.0108, 0]], -0.13, -0.0125, 12));
    // the grip: what is left of a stock, bound in leather where it split
    K.of(X.wood).loft([{ p: [0, 0.017, -0.038], a: 0.0142, b: 0.028, d: [1, 0.02], n: 3 }, { p: [0, 0.016, -0.018], a: 0.0152, b: 0.0262, d: [1, 0.12], n: 2.8 }, { p: [0, 0.008, 0.012], a: 0.0155, b: 0.0208, d: [1, 0.42] }, { p: [0, -0.01, 0.044], a: 0.0155, b: 0.019, d: [1, 0.7] }, { p: [0, -0.036, 0.071], a: 0.0162, b: 0.0195, d: [0.85, 1] }, { p: [0, -0.066, 0.091], a: 0.0172, b: 0.021, d: [0.6, 1] }, { p: [0, -0.096, 0.104], a: 0.0178, b: 0.023, d: [0.42, 1] }, { p: [0, -0.112, 0.1085], a: 0.0165, b: 0.0225, d: [0.36, 1] }], 26);
    K.of(X.leather).loft([{ p: [0, -0.012, 0.0465], a: 0.0168, b: 0.0203, d: [1, 0.72] }, { p: [0, -0.034, 0.069], a: 0.0175, b: 0.0207, d: [0.87, 1] }, { p: [0, -0.052, 0.082], a: 0.018, b: 0.0213, d: [0.72, 1] }], 26);
    // five more on the left, in loops of webbing
    K.of(X.strap).box(-0.0162, -0.004, -0.215, 0.003, 0.03, 0.118, 0.001);
    for (let i = 0; i < 5; i++) { const z = -0.264 + i * 0.0245; K.of(X.red).turn("y", [[-0.05, 0], [-0.05, 0.0101], [0.002, 0.0101], [0.002, 0]], -0.0275, z, 16); K.of(X.brass).turn("y", [[0.002, 0], [0.002, 0.0104], [0.014, 0.0104], [0.014, 0.0114], [0.0155, 0.0114], [0.0155, 0]], -0.0275, z, 16); K.of(X.strap).turn("y", [[-0.02, 0], [-0.02, 0.0112], [-0.004, 0.0112], [-0.004, 0]], -0.0275, z, 14); }
    // sights: a ring on the receiver, a bead on a post
    K.of(X.black).box(0, 0.0475, -0.266, 0.018, 0.005, 0.02, 0.001).cut("z", [[-0.0075, 0.048], [0.0075, 0.048], [0.0085, 0.057, 0.005], [0.006, 0.0655, 0.004], [-0.006, 0.0655, 0.004], [-0.0085, 0.057, 0.005]], -0.2735, -0.2685, 0.0006, Object.assign([[[-0.0052, 0.0518, 0.005], [0.0052, 0.0518, 0.005], [0.0052, 0.0622, 0.005], [-0.0052, 0.0622, 0.005]]], { keep: true }));
    K.cut("x", [[-0.686, 0.042], [-0.662, 0.042], [-0.67, 0.0555], [-0.676, 0.0555]], -0.0014, 0.0014, 0.0003).of(X.brass).turn("z", [[-0.6765, 0], [-0.6755, 0.0014], [-0.673, 0.0017], [-0.6695, 0.0014], [-0.669, 0]], 0, 0.0565, 12, 0);
    // pump: ribbed walnut on two action bars, and the bolt they drive
    K.use("pump", 0, ty, -0.534).of(X.wood);
    const p = [[-0.632, 0.0122], [-0.632, 0.0185], [-0.626, 0.0202]];
    if (!K.low) for (let i = 0; i < 13; i++) { const z = -0.62 + i * 0.0128; p.push([z, 0.0205], [z + 0.0016, 0.018], [z + 0.0036, 0.018], [z + 0.0052, 0.0205]); }
    p.push([-0.448, 0.0202], [-0.442, 0.0185], [-0.442, 0.0122]);
    K.turn("z", p, 0, ty, 26, 0);
    K.of(X.worn).turn("z", [[-0.638, 0.0119], [-0.638, 0.0145], [-0.632, 0.0145]], 0, ty, 20).box(-0.0126, ty + 0.003, -0.35, 0.0022, 0.008, 0.19, 0.0004).box(0.0126, ty + 0.003, -0.35, 0.0022, 0.008, 0.19, 0.0004);
    K.of(X.bare).turn("z", [[-0.158, 0], [-0.158, 0.0092], [-0.088, 0.0092], [-0.088, 0]], 0.003, 0.03, 18);
    K.travel.pump = { back: 0.085 };
    K.use("shell", 0, 0, 0).of(X.red).turn("z", [[-0.03, 0], [-0.03, 0.0101], [0.018, 0.0101], [0.018, 0]], 0, 0, 16).of(X.brass).turn("z", [[0.018, 0], [0.018, 0.0104], [0.0285, 0.0104], [0.0285, 0.0114], [0.03, 0.0114], [0.03, 0]], 0, 0, 16);
    return { muzzle: V(0, 0.031, -0.699), sight: V(0, 0.057, -0.271), support: V(0, -0.015, -0.534), at: { feed: V(0, -0.02, -0.168), port: V(0.022, 0.03, -0.12) } };
  },

  /* A .338 in an olive thumbhole stock. */
  talon(K) { return rifle(K, 1); },
  /* A .50 anti-materiel rifle: everything the other one is, for a round four times the size. */
  condor(K) { return heavy(K); },

  /* A hand cannon somebody cast: it breaks open at the back, and takes a ball. */
  cannon(K) {
    const y = 0.03;
    K.of(X.iron).turn("z", [[-0.44, 0], [-0.44, 0.033], [-0.524, 0.033], [-0.528, 0.036], [-0.53, 0.044], [-0.526, 0.0505], [-0.508, 0.052], [-0.498, 0.047], [-0.488, 0.0385], [-0.34, 0.0405], [-0.334, 0.0455], [-0.32, 0.0455], [-0.314, 0.0412], [-0.16, 0.0435], [-0.154, 0.0495], [-0.126, 0.0495], [-0.12, 0.0445], [-0.012, 0.0465], [-0.012, 0]], 0, y, 40, 0.0014);
    K.of(X.hole).turn("z", [[-0.441, 0], [-0.4405, 0.0328], [-0.4395, 0.0328]], 0, y, 28, 0).turn("z", [[-0.0119, 0.0335], [-0.0117, 0.0335], [-0.0117, 0]], 0, y, 28, 0);
    for (const [a, b, r] of [[-0.476, -0.462, 0.0392], [-0.078, -0.052, 0.0466]]) K.of(X.brass).turn("z", [[a, r - 0.002], [a, r + 0.0022], [b, r + 0.0022], [b, r - 0.002]], 0, y, 40, 0.001);
    K.fine(() => { for (const [z, r, n] of [[-0.469, 0.041, 10], [-0.065, 0.0486, 12]]) for (let i = 0; i < n; i++) K.turned("z", i * Math.PI * 2 / n, [0, y, 0], () => K.of(X.worn).turn("x", [[r, 0.0032], [r + 0.0012, 0.0028], [r + 0.002, 0.0016], [r + 0.0022, 0]], z, y, 8, 0)); for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2; K.of(X.worn).turn("z", [[-0.158, 0], [-0.1565, 0.0022], [-0.154, 0.0028], [-0.1515, 0.002], [-0.151, 0]], Math.cos(a) * 0.0455, y + Math.sin(a) * 0.0455, 6, 0); } });
    // hinge and latch
    K.of(X.park).box(0, y - 0.049, -0.018, 0.034, 0.012, 0.03, 0.002).turn("x", [[-0.024, 0], [-0.024, 0.0062], [0.024, 0.0062], [0.024, 0]], -0.002, y - 0.051, 16).box(0, y + 0.049, -0.024, 0.018, 0.008, 0.026, 0.0015);
    // grips: pale wood, cord, a steel strap
    K.of(X.pale).loft([{ p: [0, -0.012, 0.002], a: 0.0165, b: 0.024, d: [0.2, 1] }, { p: [0, -0.04, 0.0105], a: 0.0162, b: 0.0205, d: [0.28, 1] }, { p: [0, -0.075, 0.0205], a: 0.0168, b: 0.0205, d: [0.28, 1] }, { p: [0, -0.108, 0.0295], a: 0.0178, b: 0.023, d: [0.25, 1] }]);
    K.of(X.cord); for (let i = 0; i < (K.low ? 2 : 9); i++) { const t = K.low ? 0.25 + i * 0.4 : 0.18 + i * 0.075, v = -0.012 - t * 0.096, z = 0.002 + t * 0.0275; K.loft([{ p: [0, v + 0.0034, z - 0.001], a: 0.0168, b: 0.0212, d: [0.28, 1] }, { p: [0, v, z], a: 0.0182, b: 0.0226, d: [0.28, 1] }, { p: [0, v - 0.0034, z + 0.001], a: 0.0168, b: 0.0212, d: [0.28, 1] }], 18); }
    K.of(X.park).box(0, -0.012, -0.012, 0.028, 0.012, 0.075, 0.002).guard([[0, -0.016, -0.046], [0, -0.034, -0.044], [0, -0.043, -0.034], [0, -0.041, -0.02], [0, -0.032, -0.01]], 0.0028);
    K.trigger(-0.016, -0.026, 0.017);
    K.of(X.park).turn("z", [[-0.292, 0.04], [-0.292, 0.045], [-0.248, 0.045], [-0.248, 0.04]], 0, y, 32, 0.001);
    K.of(X.pale).turn("y", [[-0.095, 0], [-0.095, 0.0155], [-0.088, 0.0178], [-0.05, 0.0148], [-0.022, 0.0168], [-0.012, 0.0168], [-0.012, 0]], 0, -0.27, 22);
    K.of(X.worn).turn("y", [[-0.102, 0], [-0.102, 0.006], [-0.095, 0.0085], [-0.095, 0]], 0, -0.27, 14);
    K.of(X.yellow).turn("z", [[-0.226, 0.0415], [-0.226, 0.0438], [-0.19, 0.0441], [-0.19, 0.0415]], 0, y, 36, 0.0004);
    K.fine(() => { for (let i = 0; i < 9; i++) K.turned("z", i * Math.PI * 2 / 9, [0, y, 0], () => K.of(X.dark).box(0, y + 0.0437, -0.208, 0.0125, 0.0016, 0.036, 0)); });
    K.of(X.brass).cut("z", [[-0.008, 0.076], [0.008, 0.076], [0.008, 0.0965], [0.0025, 0.0965], [0.0025, 0.0905], [-0.0025, 0.0905], [-0.0025, 0.0965], [-0.008, 0.0965]], -0.06, -0.052, 0.0006).cut("x", [[-0.476, 0.068], [-0.46, 0.068], [-0.464, 0.096], [-0.47, 0.096]], -0.002, 0.002, 0.0005);
    // the breech: a plug and a ball-ended lever, hinged underneath
    K.use("breech", 0, y - 0.051, -0.002).of(X.iron).turn("z", [[-0.012, 0], [-0.012, 0.0465], [0.02, 0.0478], [0.03, 0.045], [0.046, 0.034], [0.054, 0.018], [0.06, 0.0125], [0.068, 0.0125], [0.076, 0.0165], [0.086, 0.0165], [0.092, 0.01], [0.092, 0]], 0, y, 36, 0.0014);
    K.of(X.park).box(0, y - 0.047, 0.004, 0.02, 0.014, 0.02, 0.002).of(X.worn).cut("x", [[-0.032, y + 0.0555, 0.002], [0.014, y + 0.0555, 0.004], [0.03, y + 0.045, 0.003], [0.026, y + 0.041, 0.002], [0.006, y + 0.048], [-0.032, y + 0.052]], -0.005, 0.005, 0.0012);
    K.travel.breech = { turn: 1.25 };
    K.use("shell", 0, 0, 0).of(X.iron).turn("z", Array.from({ length: 13 }, (_, i) => [-Math.cos(i / 12 * Math.PI) * 0.031, Math.sin(i / 12 * Math.PI) * 0.031]), 0, 0, 24, 0);
    return { muzzle: V(0, 0.03, -0.53), sight: V(0, 0.096, 0), support: V(0, -0.02, -0.27), at: { feed: V(0, 0.07, 0.035) } };
  },

  /* A line-thrower: a gas bottle, a drum of cable, a claw. */
  grapple(K) {
    K.of(X.park).cut("x", [[-0.168, 0.026, 0.004], [0.022, 0.026, 0.004], [0.028, -0.006, 0.006], [0.012, -0.026, 0.004], [-0.03, -0.028, 0.003], [-0.06, -0.022, 0.006], [-0.16, -0.022, 0.006], [-0.168, -0.01, 0.003]], -0.0165, 0.0165, 0.0022, [slot(-0.1475, -0.112, 0.003, 0.0098)]);
    K.of(X.dark).box(0, 0.002, -0.13, 0.02, 0.03, 0.05, 0);
    K.fine(() => { for (const s of [-1, 1]) for (const [z, v] of [[-0.158, 0.018], [0.012, 0.016], [-0.158, -0.014], [-0.03, -0.018]]) K.pin(s * 0.0165, v, z, 0.0028, s, "screw"); });
    // the drum, on the left, wound
    K.of(X.worn).turn("x", [[-0.0335, 0], [-0.0335, 0.026], [-0.031, 0.026], [-0.031, 0.02], [-0.0195, 0.02], [-0.0195, 0.026], [-0.017, 0.026], [-0.017, 0]], -0.058, 0.002, 30, 0.0006);
    K.of(X.cord); for (let i = 0; i < (K.low ? 1 : 5); i++) K.turn("x", K.low ? [[-0.031, 0.022], [-0.0195, 0.022]] : [[-0.0308 + i * 0.0022, 0.0205], [-0.0302 + i * 0.0022, 0.0222], [-0.0292 + i * 0.0022, 0.0222], [-0.0286 + i * 0.0022, 0.0205]], -0.058, 0.002, 26, 0);
    K.fine(() => { for (let i = 0; i < 5; i++) { const a = i * Math.PI * 0.4; K.of(X.hole).turn("x", [[-0.0338, 0], [-0.0338, 0.0045], [-0.0334, 0.0045]], -0.058 + Math.cos(a) * 0.015, 0.002 + Math.sin(a) * 0.015, 12, 0); } K.pin(-0.0335, 0.002, -0.058, 0.0045, -1, "screw"); K.of(X.cord).rod([[-0.025, 0.0245, -0.058], [-0.024, 0.0235, -0.1], [-0.014, 0.012, -0.15], [-0.006, 0.0, -0.176]], 0.0011, 6); });
    // tube, collar, gas bottle
    K.of(X.black).barrel(-0.256, -0.16, 0.0185, 0.0145, 0, 0, 26).of(X.park).turn("z", [[-0.206, 0.0185], [-0.206, 0.0218], [-0.182, 0.0218], [-0.182, 0.0185]], 0, 0, 26, 0.001);
    K.of(X.brass).turn("z", [[-0.156, 0], [-0.156, 0.0045], [-0.15, 0.0045], [-0.148, 0.008], [-0.138, 0.0115], [-0.045, 0.0115], [-0.036, 0.006], [-0.034, 0]], 0.002, -0.0345, 22, 0);
    K.of(X.strap).turn("z", [[-0.122, 0.0112], [-0.122, 0.0125], [-0.108, 0.0125], [-0.108, 0.0112]], 0.002, -0.0345, 20, 0).turn("z", [[-0.072, 0.0112], [-0.072, 0.0125], [-0.058, 0.0125], [-0.058, 0.0112]], 0.002, -0.0345, 20, 0);
    K.fine(() => K.of(X.copper).rod([[0.002, -0.0345, -0.154], [0.004, -0.034, -0.164], [0.008, -0.026, -0.172], [0.01, -0.016, -0.176]], 0.0018, 8));
    K.of(X.grip).loft([{ p: [0, -0.014, 0.002], a: 0.0145, b: 0.021, d: [0.2, 1] }, { p: [0, -0.036, 0.009], a: 0.015, b: 0.0185, d: [0.28, 1] }, { p: [0, -0.072, 0.0185], a: 0.015, b: 0.0185, d: [0.28, 1] }, { p: [0, -0.106, 0.0275], a: 0.0155, b: 0.021, d: [0.26, 1] }]);
    K.of(X.poly).loft([{ p: [0, -0.105, 0.0272], a: 0.0162, b: 0.022, d: [0.26, 1], w: 0.6 }, { p: [0, -0.113, 0.0292], a: 0.0156, b: 0.0214, d: [0.26, 1] }]);
    K.of(X.park).guard([[0, -0.02, -0.056], [0, -0.038, -0.052], [0, -0.046, -0.04], [0, -0.043, -0.022], [0, -0.033, -0.012]], 0.0024); K.trigger(-0.02, -0.03, 0.017);
    K.of(X.black).box(0, 0.029, -0.07, 0.021, 0.008, 0.16, 0.0014).cut("z", [[-0.008, 0.031], [0.008, 0.031], [0.008, 0.0525], [0.0022, 0.0525], [0.0022, 0.047], [-0.0022, 0.047], [-0.0022, 0.0525], [-0.008, 0.0525]], -0.004, 0.004, 0.0005).cut("x", [[-0.146, 0.031], [-0.134, 0.031], [-0.138, 0.052], [-0.142, 0.052]], -0.0014, 0.0014, 0.0004);
    K.of(X.etape).box(0.0, 0.0, -0.012, 0.0342, 0.053, 0.022, 0.003);
    // the claw: a dart with four folded barbs
    K.use("hook", 0, 0, -0.2).of(X.worn).turn("z", [[-0.292, 0], [-0.288, 0.0022], [-0.276, 0.0062], [-0.27, 0.0062], [-0.27, 0.0085], [-0.258, 0.0085], [-0.254, 0.0055], [-0.2, 0.0055], [-0.2, 0]], 0, 0, 16);
    for (let i = 0; i < 4; i++) K.turned("z", Math.PI / 4 + i * Math.PI / 2, [0, 0, 0], () => K.of(X.bare).cut("x", [[-0.281, 0.006], [-0.2745, 0.0115, 0.002], [-0.262, 0.0165, 0.003], [-0.244, 0.0225, 0.001], [-0.256, 0.0135, 0.004], [-0.264, 0.0068]], -0.0017, 0.0017, 0.0006));
    K.travel.hook = { out: 0.3 };
    return { muzzle: V(0, 0, -0.28), sight: V(0, 0.052, 0), support: null };
  },

  /* A sword older than the building, its wrap redone in cord. */
  katana(K) {
    const line = [[0.088, 0.0795], [0.04, 0.0585], [0, 0.0405], [-0.04, 0.0245], [-0.09, 0.0105], [-0.125, 0.0015], [-0.2, -0.0125], [-0.3, -0.0245], [-0.4, -0.0305], [-0.5, -0.0315], [-0.6, -0.0275], [-0.7, -0.0185], [-0.8, -0.0045], [-0.87, 0.0085], [-0.91, 0.02]];
    const at = (z) => { let i = 1; while (i < line.length - 1 && line[i][0] > z) i++; const a = line[i - 1], b = line[i], a0 = line[Math.max(0, i - 2)], b1 = line[Math.min(line.length - 1, i + 1)], t = (z - a[0]) / (b[0] - a[0]), m0 = (b[1] - a0[1]) / (b[0] - a0[0]) * (b[0] - a[0]), m1 = (b1[1] - a[1]) / (b1[0] - a[0]) * (b[0] - a[0]), t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * b[1] + (t3 - t2) * m1; };
    const frame = (z) => { const s = (at(z - 0.004) - at(z + 0.004)) / -0.008, l = Math.hypot(1, s); return { x: at(z), z, nx: 1 / l, nz: -s / l }; };     // nx,nz: towards the spine
    // blade: spine, ridge, edge. The edge is the outside of the curve, at -x
    const N = K.low ? 8 : 46, z0 = -0.118, z1 = -0.905, rows = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N, z = z0 + (z1 - z0) * u, f = frame(z), tip = Math.max(0, (u - 0.945) / 0.055), w = 0.0162 - 0.0038 * u, th = 0.0036 - 0.0011 * u;
      const P = (across, y) => [f.x + f.nx * across, y, z + f.nz * across];
      const e = -w + (w * 1.92) * tip * tip, sp = w * 0.96, r = Math.min(sp - 0.0004, w * 0.42 + (tip > 0 ? tip * w * 0.45 : 0)), h = Math.min(r - 0.0002, -w * 0.42 + (w * 1.3) * tip * tip), k = 1 - tip * 0.75;
      rows.push([P(e, 0), P(Math.max(h, e + 0.0002), th * 0.62 * k), P(Math.max(r, e + 0.0004), th * k), P(sp, th * 0.62 * k), P(sp + 0.0012 * k, 0)]);
    }
    const edge = mat(0xb4b0a6, 0.16, 1, BRIGHT), hamon = mat(0xc9c5ba, 0.4, 0.9, BRIGHT), flat = mat(0x9c988f, 0.2, 1, BRIGHT);
    for (const s of [1, -1]) for (let i = 0; i < N; i++) for (let j = 0; j < 4; j++) {
      const m = (p) => [p[0], p[1] * s, p[2]], a = m(rows[i][j]), b = m(rows[i][j + 1]), c = m(rows[i + 1][j + 1]), d = m(rows[i + 1][j]);
      let n = unit(cross(sub(b, a), sub(d, a))); if (n[1] * s < 0) n = n.map((v) => -v);
      K.of(j === 0 ? hamon : j === 1 ? edge : flat).quad(a, b, c, d, n, n, n, n, 0);
    }
    // collar, guard, and a handle that follows the same line
    const tube = (za, zb, a, b, n, m, seg, bump) => { K.of(m); const R = []; for (let i = 0; i <= n; i++) { const z = za + (zb - za) * i / n, f = frame(z), q = bump ? bump(i / n) : 1; R.push({ f, a: a * q, b: b * q }); } const S = K.low ? 8 : seg, L = R.map(({ f, a, b }) => Array.from({ length: S }, (_, k) => { const t = k / S * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), u = Math.sign(c) * Math.abs(c) ** 0.8 * a, v = Math.sign(s) * Math.abs(s) ** 0.8 * b; return { p: [f.x + f.nx * u, v, f.z + f.nz * u], n: unit([f.nx * c / a, s / b, f.nz * c / a]) }; })); for (let i = 0; i < n; i++) for (let k = 0; k < S; k++) { const j = (k + 1) % S, A = L[i][k], B = L[i][j], C = L[i + 1][j], D = L[i + 1][k]; K.quad(A.p, B.p, C.p, D.p, A.n, B.n, C.n, D.n, 0.1); } for (const [i, d] of [[0, 1], [n, -1]]) { const f = R[i].f, N0 = [f.nz * -d * (zb < za ? 1 : -1), 0, f.nx * d * (zb < za ? 1 : -1)]; for (let k = 0; k < S; k++) K.tri([f.x, 0, f.z], L[i][k].p, L[i][(k + 1) % S].p, N0, N0, N0, 0, 0, 0); } };
    tube(-0.104, -0.128, 0.0172, 0.0052, 2, X.brass, 20);
    tube(-0.098, -0.1045, 0.0375, 0.034, 1, X.iron, 40); tube(-0.0965, -0.0982, 0.02, 0.013, 1, X.brass, 24); tube(-0.1042, -0.1058, 0.02, 0.012, 1, X.brass, 24);
    K.fine(() => { for (let i = 0; i < 8; i++) { const f = frame(-0.1), a = (i + 0.5) / 8 * Math.PI * 2; K.of(X.hole).turn("z", [[-0.1055, 0], [-0.1055, 0.0042], [-0.0968, 0.0042], [-0.0968, 0]], f.x + Math.cos(a) * 0.0275, Math.sin(a) * 0.0245, 10, 0); } });
    tube(0.084, -0.0965, 0.0158, 0.0118, 10, mat(0x8d8268, 0.9, 0, STIPPLE), 22, (u) => 1 - 0.09 * Math.sin(u * Math.PI));
    tube(0.092, 0.082, 0.0172, 0.0132, 2, X.iron, 22); tube(-0.088, -0.0965, 0.0172, 0.0132, 1, X.iron, 22);
    // the wrap: two cords crossing over and over
    const T = K.low ? 5 : 11;
    for (let i = 0; i < T; i++) for (const s of [-1, 1]) for (const side of [-1, 1]) { const za = 0.079 - i * (0.164 / T), zb = za - 0.164 / T, pts = []; for (let k = 0; k <= 6; k++) { const u = k / 6, f = frame(za + (zb - za) * u), t = (u - 0.5) * 1.9 * s, a = Math.sin(t) * 0.0166, b = Math.cos(t) * 0.0126 * side; pts.push([f.x + f.nx * a, b, f.z + f.nz * a]); } K.of(X.cord).rod(K.low ? [pts[0], pts[3], pts[6]] : pts, 0.0023, 6); }
    return { muzzle: V(0.022, 0, -0.91), sight: null, support: null };
  },

  /* A spear made out of the building: a forged leaf on a pole, bound where it splits. */
  lancer(K) {
    K.of(X.pale).turn("z", [[-0.7, 0], [-0.7, 0.0172], [-0.45, 0.018], [-0.1, 0.0172], [0.2, 0.018], [0.52, 0.0168], [0.66, 0.0155], [0.66, 0]], 0, 0, 20, 0);
    K.of(X.iron).turn("z", [[-0.76, 0], [-0.76, 0.0105], [-0.735, 0.0135], [-0.645, 0.0202], [-0.63, 0.0205], [-0.63, 0]], 0, 0, 22);
    K.of(X.worn).turn("z", [[0.65, 0], [0.65, 0.0168], [0.69, 0.0155], [0.72, 0.0045], [0.721, 0]], 0, 0, 16);
    K.fine(() => { for (const z of [-0.66, -0.69]) K.of(X.worn).turn("x", [[-0.0212, 0], [-0.0205, 0.0036], [0.0205, 0.0036], [0.0212, 0]], z, 0, 10, 0); });
    // leaf blade: a ridge down the middle, ground edges
    const N = K.low ? 6 : 30, W = (u) => 0.043 * Math.sin(Math.min(1, u * 1.35 + 0.22) * Math.PI * 0.5) * (1 - Math.max(0, (u - 0.22) / 0.78) ** 1.55) + 0.0004, rows = [];
    for (let i = 0; i <= N; i++) { const u = i / N, z = -0.752 - 0.277 * u, w = W(u), t = 0.0068 * (1 - u * 0.75); rows.push([[0, t, z], [w * 0.62, t * 0.42, z], [w, 0, z]]); }
    for (const sx of [1, -1]) for (const sy of [1, -1]) for (let i = 0; i < N; i++) for (let j = 0; j < 2; j++) { const m = (p) => [p[0] * sx, p[1] * sy, p[2]], a = m(rows[i][j]), b = m(rows[i][j + 1]), c = m(rows[i + 1][j + 1]), d = m(rows[i + 1][j]); let n = unit(cross(sub(b, a), sub(d, a))); if (n[1] * sy < 0) n = n.map((v) => -v); K.of(j ? X.bare : X.worn).quad(a, b, c, d, n, n, n, n, 0); }
    for (const s of [-1, 1]) K.of(X.iron).cut("y", [[s * 0.012, -0.712, 0.002], [s * 0.012, -0.694, 0.002], [s * 0.095, -0.7, 0.004], [s * 0.115, -0.724, 0.002], [s * 0.088, -0.714, 0.006]], -0.005, 0.005, 0.0016);
    // cord, leather and a strip of somebody's red cloth
    K.of(X.cord); for (let i = 0; i < (K.low ? 2 : 16); i++) { const z = -0.622 + i * (K.low ? 0.03 : 0.0044); K.turn("z", K.low ? [[z, 0.0195], [z + 0.026, 0.0195]] : [[z, 0.0175], [z + 0.0011, 0.0198], [z + 0.0033, 0.0198], [z + 0.0044, 0.0175]], 0, 0, 16, 0); }
    K.of(X.leather).turn("z", [[-0.09, 0.0172], [-0.09, 0.0196], [0.07, 0.0198], [0.07, 0.0175]], 0, 0, 20, 0.0008).turn("z", [[-0.46, 0.0178], [-0.46, 0.0198], [-0.34, 0.0196], [-0.34, 0.0176]], 0, 0, 20, 0.0008);
    for (const [x, l] of [[0.012, 0.11], [-0.006, 0.085]]) K.of(X.red).cut("x", [[-0.575, -0.016], [-0.548, -0.016], [-0.54, -0.05], [-0.552 + x, -0.016 - l], [-0.576 + x, -0.012 - l], [-0.57, -0.05]], x - 0.0007, x + 0.0007, 0.0002);
    return { muzzle: V(0, 0, -1.029), sight: null, support: null };
  }
};

/* A telescopic sight about the axis y, from the big glass at z0 to the eye at z1. */
function scope(K, y, z0, z1, k) {
  const L = z1 - z0, p = (t) => z0 + L * t;
  K.of(X.black).turn("z", [[p(0.03), 0.0215 * k], [p(0), 0.0232 * k], [p(0), 0.0262 * k], [p(0.16), 0.0262 * k], [p(0.27), 0.0155 * k], [p(0.43), 0.0155 * k], [p(0.435), 0.0178 * k], [p(0.57), 0.0178 * k], [p(0.575), 0.0155 * k], [p(0.75), 0.0155 * k], [p(0.8), 0.0205 * k], [p(0.97), 0.0215 * k], [p(1), 0.021 * k], [p(1), 0.0186 * k], [p(0.98), 0.0175 * k]], 0, y, 28);
  K.fine(() => {
    for (let i = 0; i < 14; i++) K.turned("z", i * Math.PI / 7, [0, y, 0], () => K.of(X.black).box(0, y + 0.0212 * k, p(0.86), 0.0026 * k, 0.0016 * k, L * 0.055, 0.0004));
    K.of(X.black).turn("z", [[p(0.17), 0.0262 * k], [p(0.17), 0.0272 * k], [p(0.19), 0.0258 * k]], 0, y, 28, 0);
  });
  const knob = (axis, s) => { const a = 0.0176 * k, h = 0.0215 * k, f = (v) => (axis === "y" ? y : 0) + s * v, pr = [[f(a), 0], [f(a), 0.0105 * k], [f(a + h * 0.28), 0.0105 * k], [f(a + h * 0.3), 0.0118 * k], [f(a + h), 0.0118 * k], [f(a + h), 0]]; if (s < 0) pr.reverse(); K.of(X.black).turn(axis, pr, axis === "y" ? 0 : p(0.503), axis === "y" ? p(0.503) : y, 24); K.fine(() => { for (let i = 0; i < 12; i++) { const q = i * Math.PI / 6, c = Math.cos(q) * 0.0118 * k, d = Math.sin(q) * 0.0118 * k; if (axis === "y") K.box(c, f(a + h * 0.65), p(0.503) + d, 0.0013, h * 0.55, 0.0013, 0.0003); else K.box(f(a + h * 0.65), y + d, p(0.503) + c, h * 0.55, 0.0013, 0.0013, 0.0003); } }); };
  knob("y", 1); knob("x", 1); K.fine(() => knob("x", -1));
  K.lens(y, p(0.028), 0.0214 * k, -1); K.lens(y, p(0.982), 0.0176 * k, 1);
}
/* Rings: a split clamp round the tube, standing on the rail at ry. */
function ring(K, y, ry, z, r) {
  K.of(X.park).turn("z", [[z - 0.009, r], [z - 0.009, r + 0.0048], [z + 0.009, r + 0.0048], [z + 0.009, r]], 0, y, 26, 0.0008).box(0, (y - r + ry) / 2 - 0.002, z, 0.025, y - r - ry + 0.007, 0.018, 0.0012);
  K.fine(() => { for (const s of [-1, 1]) { K.box(s * (r + 0.0055), y, z, 0.007, 0.0078, 0.0165, 0.0008); for (const d of [-0.0045, 0.0045]) K.of(X.worn).turn("y", [[y + 0.0036, 0], [y + 0.0036, 0.0021], [y + 0.0056, 0.0021], [y + 0.0056, 0]], s * (r + 0.0058), z + d, 8, 0.0003).of(X.park); } });
}
/* The bolt, about (0, y): its body behind the port, the handle, the shroud at the back. */
function bolt(K, y, z0, z1, r, hz, reach, drop, knob, back) {
  K.use("bolt", 0, y, hz).of(X.bare).turn("z", [[z0, 0], [z0, r], [z1, r], [z1, 0]], 0, y, 20);
  K.fine(() => { for (let i = 0; i < 5; i++) K.turned("z", i * Math.PI * 0.4, [0, y, 0], () => K.of(X.worn).box(0, y + r * 0.93, (z0 + z1) / 2, r * 0.34, r * 0.24, (z1 - z0) * 0.86, 0.0004)); });
  K.of(X.park).turn("z", [[z1 - 0.004, 0], [z1 - 0.004, r * 1.3], [z1 + 0.018, r * 1.34], [z1 + 0.026, r * 0.9], [z1 + 0.027, 0]], 0, y, 22);
  K.of(X.worn).turn("x", [[r * 0.6, 0], [r * 0.6, 0.0072 * (r / 0.0095)], [r * 1.7, 0.0058 * (r / 0.0095)], [r * 1.75, 0]], hz, y, 14);
  K.rod([[r * 1.2, y - 0.001, hz], [reach * 0.62, y - drop * 0.35, hz + 0.002], [reach, y - drop, hz + 0.007]], 0.0042 * (r / 0.0095), 12);
  K.of(X.black).turn("x", [[reach - knob * 0.9, 0], [reach - knob * 0.8, knob * 0.55], [reach - knob * 0.2, knob], [reach + knob * 0.9, knob], [reach + knob * 1.3, knob * 0.6], [reach + knob * 1.35, 0]], hz + 0.0075, y - drop, 18, 0.0008);
  K.travel.bolt = { turn: 1.0, back };
  K.use("body");
}

function rifle(K) {
  const y = 0.039;
  // barrel: fluted, a can on the end
  K.of(X.black).turn("z", [[-0.768, 0], [-0.768, 0.0088], [-0.3, 0.0112], [-0.26, 0.0142], [-0.2, 0.0142], [-0.2, 0]], 0, y, 24);
  K.fine(() => { for (let i = 0; i < 6; i++) K.turned("z", i * Math.PI / 3 + 0.5, [0, y, 0], () => K.of(X.dark).cut("x", slot(-0.7, -0.36, y + 0.0098, 0.0011), -0.0021, 0.0021, 0.0003)); });
  K.of(X.park).barrel(-0.88, -0.762, 0.0158, 0.0054, y, 0, 28);
  K.fine(() => { for (const z of [-0.868, -0.83, -0.79, -0.772]) K.of(X.black).turn("z", [[z, 0.0157], [z + 0.0008, 0.0151], [z + 0.0022, 0.0151], [z + 0.003, 0.0157]].map(([a, b]) => [a, b + 0.0008]), 0, y, 28, 0); });
  K.of(X.strap).turn("z", [[-0.825, 0.0156], [-0.825, 0.0172], [-0.795, 0.0172], [-0.795, 0.0156]], 0, y, 22, 0.0006);
  // action: closed at both ends, cut away over the port
  const a = (r) => K.turn("z", r, 0, y, 26);
  K.of(X.park); a([[-0.215, 0], [-0.215, 0.0162], [-0.158, 0.0162], [-0.158, 0]]); a([[-0.076, 0], [-0.076, 0.0162], [-0.008, 0.0162], [-0.008, 0]]);
  K.cut("z", [[-0.0162, y - 0.012], [0.0162, y - 0.012], [0.0162, y - 0.006], [0.0102, y - 0.0068, 0.004], [-0.0092, y - 0.0068, 0.004], [-0.0092, y + 0.0068], [0.0052, y + 0.0125], [0.004, y + 0.0162], [-0.0075, y + 0.0152, 0.004], [-0.0155, y + 0.005, 0.004]], -0.158, -0.076, 0);
  bolt(K, y, -0.158, -0.004, 0.0095, -0.022, 0.046, 0.013, 0.0085, 0.085);
  K.of(X.black).cut("z", [[-0.0085, y + 0.013], [0.0085, y + 0.013], [0.0085, y + 0.0195], [-0.0085, y + 0.0195]], -0.21, -0.02, 0.0006).rail(-0.21, -0.018, 0.066);
  scope(K, 0.081, -0.345, -0.017, 1); ring(K, 0.081, 0.066, -0.222 + 0.02, 0.0155); ring(K, 0.081, 0.066, -0.092, 0.0155);
  // stock
  K.of(X.olive).cut("x", [[-0.492, 0.031, 0.004], [-0.494, 0.006, 0.012], [-0.47, -0.004, 0.012], [-0.3, -0.0105, 0.02], [-0.2, -0.0145, 0.006], [-0.1, -0.0145, 0.003], [-0.098, -0.0105, 0.003], [-0.03, -0.0105, 0.01], [-0.026, -0.03, 0.01], [-0.018, -0.082, 0.008], [0.026, -0.086, 0.008], [0.056, -0.056, 0.012], [0.14, -0.05, 0.03], [0.215, -0.05, 0.01], [0.226, -0.088, 0.006], [0.302, -0.088, 0.003], [0.302, 0.048, 0.004], [0.135, 0.056, 0.01], [0.105, 0.044, 0.02], [0.03, 0.024, 0.01], [0.006, 0.03, 0.006], [-0.02, 0.031]], -0.0212, 0.0212, 0.007, Object.assign([[[0.022, 0.006, 0.014], [0.082, 0.014, 0.02], [0.094, -0.022, 0.016], [0.052, -0.034, 0.016], [0.026, -0.046, 0.014]]], { keep: true }));
  K.fine(() => {
    for (const s of [-1, 1]) { const o = (v) => (s > 0 ? [v, v + 0.0008] : [-v - 0.0008, -v]); for (let i = 0; i < 5; i++) K.of(X.hole).cut("x", slot(-0.47 + i * 0.034, -0.45 + i * 0.034, 0.015, 0.0036), ...o(0.0208), 0); K.of(X.grip).cut("x", [[-0.018, -0.022, 0.006], [0.014, -0.02, 0.006], [0.016, -0.072, 0.006], [-0.011, -0.07, 0.006]], ...o(0.0211), 0.0003); K.pin(s * 0.0212, 0.012, -0.178, 0.0036, s, "screw").pin(s * 0.0212, 0.012, -0.036, 0.0036, s, "screw").pin(s * 0.0212, -0.02, 0.27, 0.0036, s, "screw"); }
    K.of(X.worn).rod([[0, -0.004, -0.455], [0, -0.014, -0.462], [0, -0.021, -0.455], [0, -0.014, -0.448], [0, -0.004, -0.455]], 0.0015, 6);
  });
  K.of(X.rubber).cut("x", [[0.302, 0.05, 0.004], [0.314, 0.047, 0.005], [0.32, -0.02, 0.05], [0.314, -0.088, 0.005], [0.302, -0.091, 0.004]], -0.0205, 0.0205, 0.004);
  // a cheek rest somebody made out of tape and a rag
  K.of(X.tape).cut("x", [[0.152, 0.06, 0.006], [0.272, 0.0565, 0.006], [0.272, 0.01, 0.003], [0.152, 0.01, 0.003]], -0.0236, 0.0236, 0.0075);
  K.fine(() => { for (const z of [0.166, 0.206, 0.25]) K.of(X.cord).cut("x", [[z, 0.061], [z + 0.0026, 0.061], [z + 0.0046, 0.0095], [z + 0.002, 0.0095]], -0.0241, 0.0241, 0.0002); });
  K.of(X.park).guard([[0, -0.01, -0.094], [0, -0.026, -0.0915], [0, -0.0355, -0.083], [0, -0.0375, -0.066], [0, -0.034, -0.044], [0, -0.026, -0.0305]], 0.0025); K.trigger(-0.009, -0.06, 0.018);
  K.use("mag", 0, -0.02, -0.133).of(X.black).cut("x", [[-0.176, 0.014, 0.001], [-0.094, 0.014, 0.001], [-0.0945, -0.048, 0.003], [-0.174, -0.051, 0.003]], -0.0125, 0.0125, 0.0018).cut("x", [[-0.178, -0.045, 0.002], [-0.0915, -0.042, 0.002], [-0.092, -0.052, 0.003], [-0.177, -0.055, 0.003]], -0.0145, 0.0145, 0.002);
  K.fine(() => { for (const s of [-1, 1]) for (const z of [-0.162, -0.14, -0.118]) K.cut("x", [[z, -0.016, 0.002], [z + 0.012, -0.016, 0.002], [z + 0.012, -0.04, 0.002], [z, -0.041, 0.002]], s > 0 ? 0.0122 : -0.0135, s > 0 ? 0.0135 : -0.0122, 0.0006); });
  K.box(-0.0108, 0.0165, -0.13, 0.0024, 0.008, 0.06, 0.0004).box(0.0108, 0.0165, -0.13, 0.0024, 0.008, 0.06, 0.0004).round(0, 0.0205, -0.0965, 0.0765, 0.0073, 0.022, 0.0044);
  K.travel.mag = { drop: [0, -0.095, 0.004] };
  K.use("shell", 0.006, y, -0.085).round(0.006, y, -0.085, 0.07, 0.0073, 0, 0.0044);
  return { muzzle: V(0, 0.039, -0.88), sight: V(0, 0.081, -0.017), support: V(0, 0.008, -0.364), at: { feed: V(0, -0.05, -0.133), knob: V(0.05, 0.026, -0.0145), port: V(0.022, 0.044, -0.116) } };
}

function heavy(K) {
  const y = 0.0452;
  // muzzle brake: two chambers, open at the sides
  K.of(X.park).barrel(-1.021, -1.002, 0.017, 0.008, y, 0, 20);
  const wing = (z) => [[z, y - 0.019, 0.002], [z + 0.045, y - 0.019, 0.002], [z + 0.045, y + 0.019, 0.002], [z, y + 0.019, 0.002]];
  for (const z of [-1.012, -0.964]) { K.box(0, y + 0.0165, z + 0.0225, 0.044, 0.006, 0.045, 0).box(0, y - 0.0165, z + 0.0225, 0.044, 0.006, 0.045, 0).cut("z", oct(0.0245, y - 0.0195, y + 0.0195, 0.005), z + 0.037, z + 0.047, 0.0014); K.of(X.dark).turn("z", [[z, 0], [z, 0.0125], [z + 0.045, 0.0125], [z + 0.045, 0]], 0, y, 10, 0).of(X.park); }
  K.of(X.black).turn("z", [[-0.917, 0], [-0.917, 0.0185], [-0.9, 0.0185], [-0.896, 0.0138], [-0.55, 0.0162], [-0.3, 0.0188], [-0.24, 0.0188], [-0.24, 0]], 0, y, 20);
  K.fine(() => { for (let i = 0; i < 6; i++) K.turned("z", i * Math.PI / 3 + 0.39, [0, y, 0], () => K.of(X.dark).cut("x", slot(-0.87, -0.56, y + 0.0146, 0.0011), -0.0026, 0.0026, 0.0003)); });
  // handguard: tan panels, slots, a rail on top
  K.of(X.dark).cut("z", oct(0.0235, y - 0.0235, y + 0.0215, 0.009), -0.558, -0.246, 0);
  const vents = [0, 1, 2, 3, 4].map((i) => slot(-0.535 + i * 0.056, -0.499 + i * 0.056, y - 0.002, 0.0052));
  for (const s of [-1, 1]) K.of(X.tan).cut("x", [[-0.562, y - 0.0155, 0.003], [-0.244, y - 0.0155, 0.003], [-0.244, y + 0.0135, 0.003], [-0.562, y + 0.0135, 0.003]], s > 0 ? 0.0235 : -0.0272, s > 0 ? 0.0272 : -0.0235, 0.0012, vents);
  K.cut("z", [[-0.0272, y - 0.015], [-0.0165, y - 0.0285, 0.003], [0.0165, y - 0.0285, 0.003], [0.0272, y - 0.015], [0.0235, y - 0.0142], [0.015, y - 0.0238], [-0.015, y - 0.0238], [-0.0235, y - 0.0142]], -0.562, -0.244, 0.0008).cut("z", [[-0.0268, y + 0.013], [0.0268, y + 0.013], [0.016, y + 0.0245], [-0.016, y + 0.0245]], -0.562, -0.244, 0.001);
  // receiver
  const r = [[-0.0215, 0.006, 0.003], [0.0215, 0.006, 0.003], [0.0235, 0.016, 0.003], [0.0235, 0.055, 0.005], [0.0145, 0.069, 0.002], [-0.0145, 0.069, 0.002], [-0.0235, 0.055, 0.005], [-0.0235, 0.016, 0.003]];
  K.of(X.park).cut("z", r, -0.246, -0.2, 0.0015).cut("z", r, -0.086, 0.004, 0.0015);
  K.cut("z", [[-0.0215, 0.006, 0.003], [0.0215, 0.006, 0.003], [0.0235, 0.016, 0.003], [0.0235, 0.0315], [0.0135, 0.0315], [-0.0135, 0.0315], [-0.0135, 0.0585], [0.0205, 0.0585], [0.0145, 0.069, 0.002], [-0.0145, 0.069, 0.002], [-0.0235, 0.055, 0.005], [-0.0235, 0.016, 0.003]], -0.2, -0.086, 0);
  K.of(X.black).rail(-0.4, 0.002, 0.0785, 0.0112).cut("z", [[-0.0078, 0.068], [0.0078, 0.068], [0.0078, 0.0745], [-0.0078, 0.0745]], -0.56, -0.4, 0.0008);
  bolt(K, y, -0.2, 0.0, 0.0124, -0.028, 0.055, 0.0135, 0.0105, 0.1);
  scope(K, 0.094 + 0.0, -0.392, -0.02, 1.0); ring(K, 0.094, 0.0785, -0.245, 0.0155); ring(K, 0.094, 0.0785, -0.105, 0.0155);
  K.fine(() => { for (const s of [-1, 1]) { for (const [z, v] of [[-0.236, 0.014], [-0.212, 0.014], [-0.07, 0.014], [-0.012, 0.014], [-0.012, 0.05]]) K.pin(s * 0.0232, v, z, 0.0034, s, "screw"); for (const z of [-0.55, -0.256]) K.pin(s * 0.0272, y - 0.002, z, 0.003, s, "screw"); } for (let i = 0; i < 4; i++) K.of(X.white).box(-0.0238, 0.034 + (i % 2) * 0.0008, -0.18 + i * 0.008, 0.0004, 0.019, 0.002, 0); K.of(X.white).turned("x", 1.05, [0, 0.034, -0.168], () => K.box(-0.0239, 0.034, -0.168, 0.0004, 0.036, 0.002, 0)); });
  // lower, grip, guard
  K.of(X.tan).cut("x", [[-0.226, 0.01], [-0.226, -0.018, 0.004], [-0.092, -0.018, 0.004], [-0.086, -0.006, 0.004], [-0.022, -0.006, 0.004], [0.03, 0.0, 0.008], [0.03, 0.024, 0.004], [-0.02, 0.024]], -0.02, 0.02, 0.003);
  K.of(X.grip).loft([{ p: [0, 0.004, -0.002], a: 0.0155, b: 0.023, d: [0.1, 1] }, { p: [0, -0.016, 0.003], a: 0.0158, b: 0.0195, d: [0.3, 1] }, { p: [0, -0.044, 0.0125], a: 0.016, b: 0.0188, d: [0.32, 1] }, { p: [0, -0.074, 0.0225], a: 0.0162, b: 0.0198, d: [0.32, 1] }, { p: [0, -0.094, 0.029], a: 0.016, b: 0.0215, d: [0.32, 1] }]);
  K.of(X.park).guard([[0, -0.008, -0.092], [0, -0.028, -0.0895], [0, -0.0395, -0.08], [0, -0.0415, -0.062], [0, -0.037, -0.036], [0, -0.024, -0.022]], 0.003); K.trigger(-0.006, -0.054, 0.021);
  // skeleton stock: two tubes, a butt, a cheek piece, a foot
  K.of(X.black).turn("z", [[0.002, 0], [0.002, 0.0135], [0.34, 0.0135], [0.34, 0]], 0, y, 24).turn("z", [[0.02, 0], [0.02, 0.0072], [0.342, 0.0072], [0.342, 0]], 0, 0.009, 18);
  K.of(X.tan).cut("x", [[0.196, 0.0705, 0.008], [0.34, 0.0705, 0.006], [0.34, 0.038, 0.004], [0.186, 0.038, 0.006]], -0.019, 0.019, 0.006).cut("x", [[0.31, 0.06, 0.004], [0.348, 0.064, 0.004], [0.35, -0.088, 0.004], [0.324, -0.088, 0.006], [0.31, -0.01, 0.02]], -0.0165, 0.0165, 0.004, [[[0.322, 0.028, 0.004], [0.338, 0.028, 0.004], [0.339, -0.062, 0.004], [0.332, -0.062, 0.004]]]);
  K.of(X.rubber).cut("x", [[0.348, 0.066, 0.004], [0.364, 0.062, 0.006], [0.371, -0.01, 0.05], [0.364, -0.086, 0.006], [0.348, -0.09, 0.004]], -0.02, 0.02, 0.004);
  K.of(X.park).turn("y", [[-0.082, 0], [-0.082, 0.0105], [-0.074, 0.0105], [-0.072, 0.0052], [0.002, 0.0052], [0.002, 0]], 0, 0.27, 16);
  // bipod, folded forwards under the barrel
  K.of(X.park).box(0, y - 0.035, -0.54, 0.036, 0.016, 0.03, 0.002);
  for (const s of [-1, 1]) { K.of(X.black).rod([[s * 0.0165, y - 0.038, -0.545], [s * 0.0185, y - 0.036, -0.69]], 0.0062, 8).of(X.worn).rod([[s * 0.0185, y - 0.036, -0.688], [s * 0.02, y - 0.0345, -0.775]], 0.0042, 8).of(X.rubber).turn("z", [[-0.795, 0], [-0.795, 0.0062], [-0.772, 0.0075], [-0.77, 0]], s * 0.0201, y - 0.0343, 14); K.fine(() => K.of(X.park).turn("z", [[-0.698, 0.006], [-0.698, 0.0078], [-0.684, 0.0078], [-0.684, 0.006]], s * 0.0185, y - 0.036, 14)); }
  // magazine
  K.use("mag", 0, -0.02, -0.158).of(X.black).cut("x", [[-0.214, 0.024, 0.001], [-0.1, 0.024, 0.001], [-0.101, -0.068, 0.004], [-0.212, -0.072, 0.004]], -0.0152, 0.0152, 0.002).cut("x", [[-0.216, -0.062, 0.003], [-0.0975, -0.059, 0.003], [-0.0985, -0.073, 0.004], [-0.214, -0.077, 0.004]], -0.0175, 0.0175, 0.0024);
  K.fine(() => { for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const z = -0.2 + i * 0.0245; K.cut("x", [[z, -0.022, 0.002], [z + 0.013, -0.022, 0.002], [z + 0.013, -0.056, 0.002], [z, -0.057, 0.002]], s > 0 ? 0.0149 : -0.0163, s > 0 ? 0.0163 : -0.0149, 0.0007); } });
  K.box(-0.0135, 0.027, -0.152, 0.0028, 0.009, 0.08, 0.0005).box(0.0135, 0.027, -0.152, 0.0028, 0.009, 0.08, 0.0005).round(0, 0.0305, -0.1035, 0.108, 0.0102, 0.034, 0.0066);
  K.travel.mag = { drop: [0, -0.125, 0.004] };
  K.use("shell", 0.008, y, -0.095).round(0.008, y, -0.095, 0.099, 0.0102, 0, 0.0066);
  return { muzzle: V(0, 0.0452, -1.021), sight: V(0, 0.094, -0.02), support: V(0, 0.0093, -0.422), at: { feed: V(0, -0.062, -0.157), knob: V(0.06, 0.031, -0.02), port: V(0.028, 0.048, -0.14) } };
}

/* ---------------------------------------------------------------
   Glass: on its own, since it is the only thing you see through
   --------------------------------------------------------------- */
Kit.prototype.pane = function (q, z, dotY) {
  if (this.low) return this;
  const g = this.glass || (this.glass = []);
  g.push({ q, z, dotY });
  return this;
};
Kit.prototype.lens = function (y, z, r, s) {
  if (this.low) return this.of(X.dark).turn("z", s < 0 ? [[z, 0], [z, r], [z + 0.001, r]] : [[z - 0.001, r], [z, r], [z, 0]], 0, y, 8, 0);
  // a dark well behind the glass, and a shallow dome of coated glass over it
  this.of(X.hole).turn("z", s < 0 ? [[z + 0.004, 0], [z + 0.004, r], [z + 0.005, r]] : [[z - 0.005, r], [z - 0.004, r], [z - 0.004, 0]], 0, y, 28, 0);
  (this.glass || (this.glass = [])).push({ y, z, r, s });
  return this;
};
let paneMat = null, lensMat = null, dotMat = null;
function glassMats() {
  if (paneMat) return;
  paneMat = new THREE.MeshStandardMaterial({ color: 0x5a6650, roughness: 0.08, metalness: 0.0, transparent: true, opacity: 0.13, envMapIntensity: 1.2, depthWrite: false, side: THREE.DoubleSide });
  lensMat = new THREE.MeshStandardMaterial({ color: 0x3a2a24, roughness: 0.05, metalness: 0.75, transparent: true, opacity: 0.72, envMapIntensity: 1.6 });
  dotMat = new THREE.MeshBasicMaterial({ color: 0xff4a30, transparent: true, depthWrite: false, toneMapped: false });
}
function addGlass(group, list) {
  glassMats();
  for (const g of list) {
    if (g.q) {
      const s = new THREE.Shape(g.q.map((p) => new THREE.Vector2(p[0], p[1]))), m = new THREE.Mesh(new THREE.ShapeGeometry(s), paneMat);
      m.position.z = g.z; m.renderOrder = 1; group.add(m);
      const d = new THREE.Mesh(new THREE.CircleGeometry(0.00095, 16), dotMat);
      d.position.set(0, g.dotY, g.z + 0.0004); d.renderOrder = 2; d.name = "dot"; group.add(d);
    } else {
      const geo = new THREE.SphereGeometry(g.r * 2.4, 24, 6, 0, Math.PI * 2, 0, Math.asin(1 / 2.4)), m = new THREE.Mesh(geo, lensMat);
      m.rotation.x = g.s * Math.PI / 2; m.position.set(0, g.y, g.z - g.s * g.r * 2.4 * Math.cos(Math.asin(1 / 2.4))); group.add(m);
    }
  }
}

/* ---------------------------------------------------------------
   The surface
   --------------------------------------------------------------- */
const HEAD = `
uniform sampler2D grit; varying vec3 vAt; varying vec4 vPaint, vWorks; varying vec3 vUp;
vec4 gritAt(vec3 p, vec3 w) { return texture2D(grit, p.zy) * w.x + texture2D(grit, p.xz) * w.y + texture2D(grit, p.xy) * w.z; }
`;
const COLOR = `
float kind = floor(vPaint.a * 10.2 + 0.5);
float isSteel = kind < 0.5 ? 1.0 : 0.0, isPoly = kind > 0.5 && kind < 1.5 ? 1.0 : 0.0, isWood = kind > 1.5 && kind < 2.5 ? 1.0 : 0.0;
float isBright = kind > 2.5 && kind < 3.5 ? 1.0 : 0.0, isStip = kind > 3.5 && kind < 4.5 ? 1.0 : 0.0, isCloth = kind > 4.5 && kind < 5.5 ? 1.0 : 0.0, isPaint = kind > 5.5 ? 1.0 : 0.0;
vec3 gN = pow(abs(normalize(cross(dFdx(vAt), dFdy(vAt)))) + 0.02, vec3(4.0)); gN /= gN.x + gN.y + gN.z;
vec4 broad = gritAt(vAt * 7.0, gN), mid = gritAt(vAt * 23.0 + 0.3, gN), fine = gritAt(vAt * 61.0, gN);
vec3 gC = pow(vPaint.rgb, vec3(2.2)); float gR = vWorks.r, gM = vWorks.g, edge = vWorks.b, relief = 0.0;
// the finish: parkerising is a fine even grain, and it was never quite one colour
gC *= mix(1.0, 0.88 + 0.24 * broad.r, isSteel + isPoly * 0.6 + isPaint);
gC *= 0.86 + 0.28 * fine.g;
// edges: worn where a hand, a sling or a holster has rubbed, which is in places and never all the way along. Mostly
// the finish has only gone thin and grey; it is through to bright steel in a few spots
float rubbed = smoothstep(0.5, 0.74, gritAt(vAt * 3.1 + 0.17, gN).r * 0.75 + broad.r * 0.25);
float rub = smoothstep(0.55, 1.0, edge * rubbed * (0.55 + 0.9 * mid.r)), bright = rub * smoothstep(0.56, 0.72, fine.r * 0.5 + mid.r * 0.5);
gR = mix(gR, max(gR, 0.72), edge * (1.0 - rub) * isSteel);
float scr = smoothstep(0.35, 0.9, mid.b) * smoothstep(0.42, 0.66, broad.r) + smoothstep(0.55, 1.0, broad.b) * 0.7;
gC = mix(gC, vec3(0.115, 0.11, 0.1), rub * 0.75 * isSteel);
float bareK = clamp(bright + scr * 0.6, 0.0, 1.0) * isSteel;
gC = mix(gC, vec3(0.3, 0.285, 0.26), bareK * 0.75); gR = mix(gR, 0.4, bareK); gM = mix(gM, 1.0, bareK);
gC = mix(gC, gC * 2.1 + 0.018, clamp(rub + scr * 0.6, 0.0, 1.0) * (isPoly + isStip) * 0.6);
gC = mix(gC, vec3(0.11, 0.1, 0.09), smoothstep(0.5, 0.62, mid.r * 0.6 + fine.r * 0.4) * isPaint);
// rust has started where water sits
float rust = smoothstep(0.5, 0.95, fine.r * 0.5 + mid.r * 0.4 + broad.a * 0.15) * isSteel * (1.0 - bareK);
gC = mix(gC, vec3(0.07, 0.042, 0.027), rust * 0.42); gR = mix(gR, 0.9, rust * 0.6); gM *= 1.0 - rust * 0.4;
// wood: long grain down its length, darker where hands have been
float ring = texture2D(grit, vec2(vAt.z * 1.6 + vAt.y * 1.2, (vAt.x * 0.9 + vAt.y) * 15.0)).r, pore = texture2D(grit, vec2(vAt.z * 6.0, (vAt.y + vAt.x) * 74.0)).g;
gC *= mix(1.0, (0.42 + 1.1 * ring) * (0.72 + 0.5 * pore), isWood);
gR = mix(gR, gR + (0.5 - ring) * 0.3, isWood);
// moulded stipple and woven cloth
float stip = smoothstep(0.42, 0.6, gritAt(vAt * 34.0, gN).g);
gC *= mix(1.0, 0.75 + 0.45 * stip, isStip);
float wv = sin((vAt.z + vAt.x * 0.3) * 5200.0) * sin((vAt.y - vAt.x * 0.3) * 5200.0), wvK = 1.0 - smoothstep(0.2, 0.7, fwidth(vAt.z * 830.0) + fwidth(vAt.y * 830.0));
gC *= mix(1.0, (0.7 + 0.6 * mid.r) * (0.88 + 0.16 * wv * wvK), isCloth);
// dust on what faces up, thumbed off the edges; oil in the rest
float dust = smoothstep(0.35, 0.95, vUp.y) * smoothstep(0.3, 0.95, mid.r * 0.6 + broad.r * 0.45) * (1.0 - edge) * 0.24 + smoothstep(0.4, 0.95, fine.r * 0.6 + broad.a * 0.4) * 0.07;
dust *= 1.0 - isBright * 0.7;
gC = mix(gC, vec3(0.2, 0.165, 0.12), dust); gR = mix(gR, 0.95, dust); gM *= 1.0 - dust * 0.8;
diffuseColor.rgb = gC;
relief = fine.g * (isSteel * 0.00004 + isPoly * 0.00006 + isCloth * 0.0001) + stip * isStip * 0.00035 + wv * wvK * isCloth * 0.00012 + (ring * 0.0002 + pore * 0.00008) * isWood - scr * (isSteel + isPoly) * 0.00005 - rust * mid.g * 0.0001;
`;
const BUMP = `
{ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection;
  vec3 gr = sign(det) * (dFdx(relief) * r1 + dFdy(relief) * r2); normal = normalize(abs(det) * normal - gr); }
`;
let stuff = null;
/** The one material every weapon is made of. */
export function gunMaterial() {
  if (stuff) return stuff;
  stuff = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 1, envMapIntensity: 0.9 });
  stuff.name = "gun";
  stuff.onBeforeCompile = (sh) => {
    sh.uniforms.grit = { value: gritTexture() };
    sh.vertexShader = "attribute vec4 paint, works; varying vec3 vAt; varying vec4 vPaint, vWorks; varying vec3 vUp;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vAt = position; vPaint = paint; vWorks = works; vUp = normal;");
    sh.fragmentShader = HEAD + sh.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\n" + COLOR)
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nroughnessFactor = clamp(gR + (mid.r - 0.5) * 0.16, 0.06, 1.0); metalnessFactor = clamp(gM, 0.0, 1.0);")
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n" + BUMP);
  };
  stuff.customProgramCacheKey = () => "gun";
  return stuff;
}

/* ---------------------------------------------------------------
   Assembly
   --------------------------------------------------------------- */
function meshOf(p) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(p.pos), 3));
  g.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(p.nor), 4, true));
  g.setAttribute("paint", new THREE.BufferAttribute(new Uint8Array(p.paint), 4, true));
  g.setAttribute("works", new THREE.BufferAttribute(new Uint8Array(p.works), 4, true));
  const m = new THREE.Mesh(g, gunMaterial());
  m.castShadow = true;
  return m;
}
export const WEAPONS = Object.keys(GUNS);
/** A weapon, whole: { id, scene, world, muzzle, sight, support, parts, at }. */
export function makeGun(id) {
  if (!GUNS[id]) return null;
  const K = new Kit(false); K.travel = {};
  const t = GUNS[id](K);
  const scene = new THREE.Group(), made = {};
  scene.name = id;
  for (const n in K.parts) {
    const p = K.parts[n];
    if (!p.pos.length) continue;
    const m = made[n] = meshOf(p), up = p.parent && made[p.parent], o = up ? K.parts[p.parent].at : [0, 0, 0];
    m.name = n; m.position.set(p.at[0] - o[0], p.at[1] - o[1], p.at[2] - o[2]);
    if (n === "shell") m.visible = false;
    (up || scene).add(m);
  }
  if (K.glass) addGlass(scene, K.glass);
  // the same drawing without the small stuff, in one piece, for a gun in somebody else's hands
  const L = new Kit(true); L.travel = {};
  GUNS[id](L);
  const all = { pos: [], nor: [], paint: [], works: [] };
  for (const n in L.parts) if (n !== "shell") for (const k in all) for (const v of L.parts[n][k]) all[k].push(v);
  const world = new THREE.Group();
  world.name = id; world.add(meshOf(all));
  return { id, scene, world, muzzle: t.muzzle, sight: t.sight || null, support: t.support || null, parts: K.travel, at: t.at || {} };
}
