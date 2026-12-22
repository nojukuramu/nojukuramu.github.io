/* structures.js — what the arena's brushes are made to look like.
 *
 * map.js says where the arena is solid; this says what the solid things are,
 * after hacks/ART.md: a flooded atrium in an abandoned building. The outer
 * walls are its storeyed facade, the Core its lift core left standing alone,
 * the Skyway what remains of the first-floor gallery, the slopes floor slabs
 * lying where they fell; the crates are what the people who came back left.
 * Each thing is drawn as it was built, then as time left it, then as it was
 * patched, in that order.
 *
 * The brush stays the truth. Everything here is laid on a brush's own faces,
 * and stands off them by four centimetres at the most (one, where feet go), so
 * what you see is what you hit, bump into and climb. The one exception is out
 * of reach of a head: the trusses hanging under the Skyway. Depth beyond that
 * is painted, as shade.
 *
 * Some of it can be seen through — glass in the Halo, grating in the kites and
 * in a bay of the Skyway here and there, the lift cage — and still stops a
 * bullet, so those have frames and joists as deep as their brush, one sheet to
 * look through, and nothing hidden behind it.
 *
 * Things are laid on a face in whatever order they are easiest to describe, and
 * settled once the face is finished (finish()): what is covered is cut away,
 * what runs into another brush is trimmed, and no two surfaces share a plane.
 *
 * Joints, window bays and planks sit on one-, two- and four-metre modules on
 * purpose: the grid the arena used to wear was how you judged a jump, and these
 * are that grid, wearing clothes.
 *
 * One quarter is built and turned four ways, like the map; each copy gets its
 * own fading. Shade in corners, under slabs and along the foot of walls is
 * worked out once per corner of every tile and baked into the colour, and so is
 * the green that creeps up masonry from a wet floor.
 *
 * deckAt() says what a deck is made of at a point, for the sound of a step on it.
 *
 * Pure arithmetic, no three.js: buildStructures(W) returns plain arrays by
 * material name. UVs are in metres, colours are linear and multiply the
 * photographs in materials.js. */

import { buildMap } from "./map.js";

const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const lin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const T = (hex) => [lin((hex >> 16) / 255), lin(((hex >> 8) & 255) / 255), lin((hex & 255) / 255)];
const by = (t, k) => [t[0] * k, t[1] * k, t[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/* Coats over the photographs, linear: 1 is as photographed, and most of the place is near it. Shade is
   baked on top of these, so they sit a little high; ART.md's rule is that shade is dim and never black. */
const C = {
  concrete: [1.3, 1.26, 1.16], floor: [0.94, 0.9, 0.81], stone: [1.5, 1.44, 1.32], plaster: [1.12, 1.08, 1.0], brick: [1.25, 1.12, 1.02], broken: [1.15, 1.1, 1.0], ramp: [1.02, 0.98, 0.89], terrazzo: [0.7, 0.66, 0.58],
  soot: [0.4, 0.38, 0.34], crack: [0.3, 0.28, 0.25], void: [0.075, 0.075, 0.07],
  iron: [0.42, 0.4, 0.37], beam: [0.62, 0.57, 0.5], ring: [0.62, 0.58, 0.5], deck: [0.95, 0.89, 0.79], door: [0.72, 0.71, 0.66], shutter: [0.72, 0.7, 0.62], glass: [0.5, 0.58, 0.55],
  rust: [1.05, 0.98, 0.92], bar: [0.8, 0.7, 0.62], tread: [1.25, 1.25, 1.2], roof: [0.62, 0.72, 0.6], grating: [1, 0.96, 0.9], mesh: [1, 0.96, 0.9],
  teal: [0.5, 0.72, 0.66], cream: [1.0, 0.96, 0.82], oxide: [0.52, 0.27, 0.2], hazard: [1.5, 1.08, 0.3],
  wood: [1.7, 1.66, 1.55], batten: [1.45, 1.4, 1.3], board: [1.1, 1.1, 1.08], stencil: [0.16, 0.16, 0.16], tarp: [0.32, 0.37, 0.24], rope: [1.5, 1.45, 1.2]
};

/* Where a deck's top is not slab, as buildStructures laid it: written down as it is laid, so what is heard
   underfoot cannot disagree with what is drawn. One quarter's worth: kind, plate or grating, x0, z0, x1, z1. */
let patches = null;
/**
 * What a point on top of a "bridge", "canopy" or "kite" brush is made of: "grating", "tread" or "slab". The same
 * answer for the same point always, in every quarter. If nothing has been built yet it builds the map's own layout, once.
 */
export function deckAt(kind, x, z) {
  if (kind === "kite") return "grating";      // to its rim: the frame rings with the rest
  if (!patches) buildStructures(buildMap());
  for (let q = 0; q < 4; q++) {
    for (let i = 0; i < patches.length; i++) { const p = patches[i]; if (p.kind === kind && x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1) return p.is; }
    const t = x; x = z; z = -t;            // the same point, seen from the next quarter
  }
  return "slab";
}

export function buildStructures(W) {
  let noting = false;
  const laid = [], note = (kind, is, p, q) => { if (noting) laid.push({ kind, is, x0: Math.min(p[0], q[0]), z0: Math.min(p[2], q[2]), x1: Math.max(p[0], q[0]), z1: Math.max(p[2], q[2]) }); };
  /* ---------------------------------------------------------------
     What is solid, looked up quickly
     --------------------------------------------------------------- */
  const cells = new Map(), CELL = 4;
  // what can be seen through hides nothing behind it, and shades next to nothing
  const clear = new Set(W.brushes.filter((b) => b.kind === "halo" || b.kind === "kite" || (b.kind === "shaft" && b.max[1] < 8)));
  const solids = W.brushes.filter((b) => b.kind !== "clip" && !clear.has(b));
  for (const b of solids) {
    if (b.kind === "floor") continue;
    for (let i = Math.floor(b.min[0] / CELL); i <= Math.floor(b.max[0] / CELL); i++) for (let j = Math.floor(b.min[2] / CELL); j <= Math.floor(b.max[2] / CELL); j++) {
      const k = i * 1024 + j;
      if (cells.has(k)) cells.get(k).push(b); else cells.set(k, [b]);
    }
  }
  function solid(x, y, z, not) {
    if (y < 0) return true;
    const L = cells.get(Math.floor(x / CELL) * 1024 + Math.floor(z / CELL));
    if (L) for (const b of L) {
      if (b === not || x < b.min[0] || x > b.max[0] || y < b.min[1] || y > b.max[1] || z < b.min[2] || z > b.max[2]) continue;
      let k = 0;
      for (; k < b.np; k++) if (b.planes[k * 4] * x + b.planes[k * 4 + 1] * y + b.planes[k * 4 + 2] * z > b.planes[k * 4 + 3]) break;
      if (k === b.np) return true;
    }
    return false;
  }
  /* How open the air is over a point of a face: eleven feelers, near ones counting for more. */
  function open(F, a, b) {
    let s = 0;
    for (let i = 0; i < 5; i++) {
      const x = i === 1 ? 1 : i === 2 ? -1 : 0, y = i === 3 ? 1 : i === 4 ? -1 : 0, k = i ? 0.72 : 1;
      for (const [d, w] of FEEL) {
        const da = a + x * d * 0.72, db = b + y * d * 0.72, dc = F.c + 0.03 + d * k;
        if (solid(F.u[0] * da + F.v[0] * db + F.n[0] * dc, F.u[1] * da + F.v[1] * db + F.n[1] * dc, F.u[2] * da + F.v[2] * db + F.n[2] * dc, F.brush)) s += w;
      }
    }
    return 1 - Math.min(0.5, s * 0.15);
  }
  const FEEL = [[0.3, 1], [1.1, 0.7]];

  /* ---------------------------------------------------------------
     Laying things down
     --------------------------------------------------------------- */
  const out = {};
  let S = null, obj = 0, variants = [];
  const begin = () => { S = {}; variants = []; obj = 0; };
  /** A new thing: everything laid after it fades together. `paints` gives each of the four copies its own. */
  const thing = (paints) => { obj = variants.length; variants.push(paints || null); };
  const FLAT = { flat: true };
  const buck = (m) => (S[m] = S[m] || { pos: [], nor: [], uv: [], col: [], obj: [], mossy: !!MOSSY[m] });
  /* Masonry standing on a wet floor goes green from the bottom. A piece taller than the damp reaches is left
     alone: it has no corner halfway up to stop the green at. */
  let damp = true;
  const MOSSY = { concrete: 1, plaster: 1, peeled: 1, brick: 1, slabedge: 1, tiles: 1 }, COAT = { plaster: C.plaster, peeled: C.plaster, brick: C.brick, tiles: C.terrazzo, concrete: C.concrete };
  function vert(B, p, n, u, v, c, k) {
    if (B.mossy && damp && p[1] < 1.1) { const g = (1 - Math.max(0, p[1]) / 1.1) * 0.75; c = [c[0] * (1 - g * 0.44), c[1] * (1 - g * 0.32), c[2] * (1 - g * 0.55)]; }
    B.pos.push(p[0], p[1], p[2]); B.nor.push(n[0], n[1], n[2]); B.uv.push(u, v); B.col.push(c[0] * k, c[1] * k, c[2] * k); B.obj.push(obj);
  }

  let faces = [];
  /** A face as a flat sheet with its own axes: u along, v up (or up the slope), n out. Points are (a, b, off the face). */
  function sheet(b, f) {
    const n = f.n;
    let v = Math.abs(n[1]) > 0.999 ? [0, 0, n[1] > 0 ? -1 : 1] : unit([-n[0] * n[1], 1 - n[1] * n[1], -n[2] * n[1]]);
    const u = cross(v, n), vs = f.idx.map((i) => b.verts[i]);
    const poly = vs.map((p) => [dot(p, u), dot(p, v)]), F = { brush: b, n, u, v, c: dot(vs[0], n), poly, tiles: [], items: [] };
    faces.push(F);
    F.a0 = Math.min(...poly.map((p) => p[0])); F.a1 = Math.max(...poly.map((p) => p[0]));
    F.b0 = Math.min(...poly.map((p) => p[1])); F.b1 = Math.max(...poly.map((p) => p[1]));
    F.w = F.a1 - F.a0; F.h = F.b1 - F.b0;
    F.rect = poly.length === 4 && poly.every(([a, c]) => (Math.abs(a - F.a0) < 1e-3 || Math.abs(a - F.a1) < 1e-3) && (Math.abs(c - F.b0) < 1e-3 || Math.abs(c - F.b1) < 1e-3));
    let ar = 0; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; ar += p[0] * q[1] - q[0] * p[1]; }
    if (ar < 0) poly.reverse();
    F.role = n[1] > 0.7 ? "top" : n[1] < -0.7 ? "under" : "side";
    F.seen = (a, c) => { const p = at(F, a, c, 0.02); return p[1] > 0.005 && Math.abs(p[0]) < 63.9 && Math.abs(p[2]) < 63.9 && !solid(p[0], p[1], p[2], b); };
    return F;
  }
  const at = (F, a, b, d) => { const c = F.c + (d || 0); return [F.u[0] * a + F.v[0] * b + F.n[0] * c, F.u[1] * a + F.v[1] * b + F.n[1] * c, F.u[2] * a + F.v[2] * b + F.n[2] * c]; };
  const cut = (poly, k, lim, sign) => {
    const o = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length], dp = (p[k] - lim) * sign, dq = (q[k] - lim) * sign;
      if (dp >= 0) o.push(p);
      if ((dp > 0 && dq < 0) || (dp < 0 && dq > 0)) { const t = dp / (dp - dq); o.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    }
    return o;
  };
  /* ---------------------------------------------------------------
     Who covers whom. Things are laid on a face in any order and at any height, so nothing is drawn until the
     face is finished; then whatever is hidden is cut away, and no two surfaces are ever left in one plane.
     --------------------------------------------------------------- */
  const LAYER = 0.008, RIDE = { flat: true, ride: true };      // the least two layers may differ by: nearer, and they flicker across the arena
  const area = (P) => { let s = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; s += p[0] * q[1] - q[0] * p[1]; } return s / 2; };
  const bounds = (P) => { const b = [1e9, 1e9, -1e9, -1e9]; for (const p of P) { b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]); b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]); } return b; };
  const apart = (a, b) => a[2] <= b[0] + 1e-4 || b[2] <= a[0] + 1e-4 || a[3] <= b[1] + 1e-4 || b[3] <= a[1] + 1e-4;
  const inside = (P, a, b) => { for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; if ((q[0] - p[0]) * (b - p[1]) - (q[1] - p[1]) * (a - p[0]) < 0) return false; } return true; };
  /** Is a point inside any other brush, the see-through ones too? */
  const taken = (p, me) => { if (solid(p[0], p[1], p[2], me)) return true; for (const b of clear) if (b !== me && p[0] > b.min[0] && p[0] < b.max[0] && p[1] > b.min[1] && p[1] < b.max[1] && p[2] > b.min[2] && p[2] < b.max[2]) return true; return false; };
  /** The part of a polygon on the inner (sign 1) or outer (-1) side of the edge p→q moved in by `eps`. */
  function half(P, p, q, sign, eps) {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = -(q[1] - p[1]) / l, ny = (q[0] - p[0]) / l, c = nx * p[0] + ny * p[1] + eps, o = [];
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length], da = (nx * a[0] + ny * a[1] - c) * sign, db = (nx * b[0] + ny * b[1] - c) * sign;
      if (da >= -1e-7) o.push(a);
      if ((da > 1e-7 && db < -1e-7) || (da < -1e-7 && db > 1e-7)) { const t = da / (da - db); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
    return o;
  }
  /** Convex pieces less a convex hole. */
  function minus(list, H, eps) {
    const o = [], hb = bounds(H);
    for (let P of list) {
      if (apart(bounds(P), hb)) { o.push(P); continue; }
      const keep = [], was = P;
      for (let i = 0; i < H.length && P.length > 2; i++) { const p = H[i], q = H[(i + 1) % H.length]; if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-6) continue; const x = half(P, p, q, -1, eps); if (x.length > 2 && area(x) > 1e-5) keep.push(x); P = half(P, p, q, 1, eps); }
      if (P.length > 2 && area(P) > 1e-6) o.push(...keep); else o.push(was);
    }
    return o;
  }
  /** Where another brush passes through this face's plane `d` off it, as a polygon on the face. */
  function section(F, b, d) {
    let P = [[F.a0 - 1, F.b0 - 1], [F.a1 + 1, F.b0 - 1], [F.a1 + 1, F.b1 + 1], [F.a0 - 1, F.b1 + 1]];
    for (let k = 0; k < b.np && P.length > 2; k++) {
      const n = [b.planes[k * 4], b.planes[k * 4 + 1], b.planes[k * 4 + 2]], A = dot(n, F.u), B = dot(n, F.v), C0 = b.planes[k * 4 + 3] - dot(n, F.n) * (F.c + d), o = [];
      if (Math.abs(A) + Math.abs(B) < 1e-6) { if (C0 < 0) return null; continue; }
      for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], dp = C0 - A * p[0] - B * p[1], dq = C0 - A * q[0] - B * q[1]; if (dp >= 0) o.push(p); if ((dp > 0 && dq < 0) || (dp < 0 && dq > 0)) { const t = dp / (dp - dq); o.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } }
      P = o;
    }
    return P.length > 2 && area(P) > 1e-4 ? P : null;
  }
  /** Everything standing against this face, and any earlier brush whose own face lies in the same plane. */
  function against(F) {
    const o = [], me = F.brush, i0 = W.brushes.indexOf(me), lo = [0, 1, 2].map((k) => me.min[k] - 0.05), hi = [0, 1, 2].map((k) => me.max[k] + 0.05);
    for (let i = 0; i < W.brushes.length; i++) {
      const b = W.brushes[i];
      if (b.kind === "clip" || (F.role === "side" && clear.has(b) && !clear.has(me))) continue;      // a wall behind mesh is still seen
      if (b === me || b.kind === "floor" || b.min[0] > hi[0] || b.max[0] < lo[0] || b.min[1] > hi[1] || b.max[1] < lo[1] || b.min[2] > hi[2] || b.max[2] < lo[2]) continue;
      const P = section(F, b, 0.02); if (P) o.push(P);
      if (i < i0 && b.faces.some((f) => dot(f.n, F.n) > 0.9999 && Math.abs(dot(b.verts[f.idx[0]], F.n) - F.c) < 0.003)) { const Q = section(F, b, -0.01); if (Q) o.push(Q); }
    }
    return o;
  }
  function finish() {
    for (const F of faces) {
      if (!F.tiles.length && !F.items.length) continue;
      const walls = against(F).map((P) => ({ P, box: bounds(P) })), I = F.items.map((it, i) => (it.i = i, it));
      const order = I.slice().sort((p, q) => p.box[0] - q.box[0]);
      let wide = 0; for (const it of I) wide = Math.max(wide, it.box[2] - it.box[0]);
      const over = (box, test, each) => { let l = 0, h = order.length; const x = box[0] - wide - 0.001; while (l < h) { const m = (l + h) >> 1; if (order[m].box[0] < x) l = m + 1; else h = m; } for (; l < order.length && order[l].box[0] < box[2]; l++) { const it = order[l]; if (!apart(box, it.box) && test(it)) each(it); } };
      for (const it of I) {
        let list = [it.P];
        for (const w of walls) if (!apart(it.box, w.box)) list = minus(list, w.P, 0);
        // cut by what is higher, or as high and laid later. Where the higher one stands well clear, the cut is only
        // to save drawing what it hides, so it is made only if it does not leave more pieces than it found
        over(it.box, (j) => j !== it && (j.d > it.d + 1e-5 || (Math.abs(j.d - it.d) <= 1e-5 && j.i > it.i)), (j) => { if (!list.length) return; const x = minus(list, j.P, 0); if (j.d - it.d < LAYER - 1e-4 || x.length <= list.length) list = x; });
        for (const P of list) piece(F, it, P);
      }
      for (const t of F.tiles) {
        let list = [t.P];
        const take = (P, eps, all) => { const x = minus(list, P, eps); if (all || x.length <= list.length) list = x; };
        for (const w of walls) if (!apart(t.box, w.box)) take(w.P, 0, true);
        // a centimetre of the base stays under the edge of whatever covers it, so no daylight shows at the joint
        over(t.box, (j) => j.size > 0.12, (j) => { if (list.length) take(j.P, 0.01, false); });
        for (const P of list) tile(F, t, P);
      }
    }
    faces = [];
  }
  /** Draw what is left of a tile, its corners' shade spread across it. */
  function tile(F, t, P) {
    if (area(P) < 2e-4) return;
    const B = buck(t.mat), [x0, y0, x1, y1] = t.box, S4 = t.shade, was = obj; obj = t.obj;
    const V = P.map((p) => { const x = (p[0] - x0) / (x1 - x0), y = (p[1] - y0) / (y1 - y0); return [at(F, p[0], p[1], 0), p, (S4[0] * (1 - x) + S4[1] * x) * (1 - y) + (S4[3] * (1 - x) + S4[2] * x) * y]; });
    // the quad is split along its darker diagonal, so a shaded corner stays round
    const s = V.length === 4 && V[0][2] + V[2][2] < V[1][2] + V[3][2] ? 1 : 0;
    for (let k = 1; k < V.length - 1; k++) for (const q of [V[s], V[(k + s) % V.length], V[(k + 1 + s) % V.length]]) vert(B, q[0], F.n, t.turn ? q[1][1] : q[1][0], t.turn ? q[1][0] : q[1][1], t.tint, q[2]);
    obj = was;
  }
  /** Draw what is left of a fixed thing: its face, and its edges where they are still its own. */
  function piece(F, it, P) {
    const { d, tint, o, off } = it, B = buck(it.mat), k = it.shade, turn = o.turn, from = o.from || [0, 0], was = obj; obj = it.obj;
    const top = P.map((p) => at(F, p[0], p[1], d));
    damp = Math.max(...top.map((p) => p[1])) - Math.min(...top.map((p) => p[1])) < 1.6;
    for (let i = 1; i < P.length - 1; i++) for (const q of [0, i, i + 1]) vert(B, top[q], F.n, (turn ? P[q][1] : P[q][0]) + off - from[0], (turn ? P[q][0] : P[q][1]) - from[1], tint, k);
    if (!o.flat && d > 0.0085) for (let i = 0; i < P.length; i++) {
      const p = P[i], q = P[(i + 1) % P.length], da = q[0] - p[0], db = q[1] - p[1], l = Math.hypot(da, db);
      if (l < 1e-3) continue;
      const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
      let own = false; for (let j = 0; j < it.P.length && !own; j++) { const a = it.P[j], b = it.P[(j + 1) % it.P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; own = Math.abs((b[0] - a[0]) * (my - a[1]) - (b[1] - a[1]) * (mx - a[0])) / L < 1e-4; }
      if (!own) continue;
      const n = [0, 1, 2].map((e) => (F.u[e] * db - F.v[e] * da) / l), e = k * 0.62, f0 = at(F, p[0], p[1], 0), f1 = at(F, q[0], q[1], 0), t0 = top[i], t1 = top[(i + 1) % P.length];
      for (const [x, u, v] of [[f0, 0, 0], [f1, l, 0], [t1, l, d], [f0, 0, 0], [t1, l, d], [t0, 0, d]]) vert(B, x, n, u, v, tint, v ? k * 0.9 : e);
    }
    damp = true; obj = was;
  }

  /**
   * Cover a face in tiles about `step` metres across, leaving out the ones buried in something else. `o.tone(i, j)`
   * fades single tiles, `o.mat(i, j)` makes them of something else; `o.turn` runs the material the other way (planks across instead of along).
   */
  function cover(F, mat, tint, step, o) {
    o = o || {};
    // `o.bays` lines the tiles up with that many bays along the face's length, so an opening can take whole ones
    const fit = (l, long) => (o.bays && long ? o.bays * Math.max(1, Math.round(l / o.bays / step)) : Math.max(1, Math.round(l / step)));
    const na = fit(F.w, F.w >= F.h), nb = fit(F.h, F.h > F.w), sa = F.w / na, sb = F.h / nb;
    const seen = new Map(), shade = (a, b) => { const k = Math.round(a * 200) * 100003 + Math.round(b * 200); let s = seen.get(k); if (s === undefined) seen.set(k, (s = open(F, a, b))); return s; };
    for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) {
      const x0 = F.a0 + i * sa, x1 = x0 + sa, y0 = F.b0 + j * sb, y1 = y0 + sb;
      let P = F.rect ? [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] : cut(cut(cut(cut(F.poly, 0, x0, 1), 0, x1, -1), 1, y0, 1), 1, y1, -1);
      if (P.length < 3) continue;
      let ma = 0, mb = 0; for (const p of P) { ma += p[0] / P.length; mb += p[1] / P.length; }
      if (F.hole && F.hole(ma, mb)) continue;
      if (!F.seen(ma, mb) && !P.some((p) => F.seen(ma + (p[0] - ma) * 0.9, mb + (p[1] - mb) * 0.9))) continue;
      const m = o.mat ? o.mat(i, j) : mat, c = by(o.mat && m !== mat && COAT[m] ? COAT[m] : tint, o.tone ? o.tone(i, j) : 1);
      F.tiles.push({ P, mat: m, tint: c, turn: o.turn, obj, box: [x0, y0, x1, y1], shade: [shade(x0, y0), shade(x1, y0), shade(x1, y1), shade(x0, y1)] });
    }
  }
  /** Something flat fixed to a face: any convex outline (a, b), standing `d` off it. Shaded once, as a piece.
      `o.flat` leaves its edges out: right for bolts and the like, too small for anyone to see round. */
  function fix(F, pts, d, mat, tint, o) {
    o = o || {};
    let ma = 0, mb = 0; for (const p of pts) { ma += p[0] / pts.length; mb += p[1] / pts.length; }
    const mid = at(F, ma, mb, 0.02);
    if (mid[1] < 0.005 || Math.abs(mid[0]) > 63.9 || Math.abs(mid[2]) > 63.9 || (F.hole && !o.over && F.hole(ma, mb))) return;
    // a chip or a bar belongs on whatever is already there, not under it
    let on = 0; if (o.ride) for (const it of F.items) if (!it.ride && it.d > on && inside(it.P, ma, mb)) on = it.d;
    // four layers and no more, 8 mm each: `d` is asked for in centimetres-or-so and lands on the nearest
    d = o.ride ? on + LAYER : Math.max(1, Math.min(4, Math.round(d * 100 + 1e-6))) * LAYER;
    // trimmed to the face. Past an upright's own corner it may go by its thickness, to close the corner, but only
    // on the faces looking along x (or the two sides' pieces would share the corner), and only if nothing is there
    const lap = (e, k) => (F.role === "side" && F.rect && Math.abs(F.n[0]) > 0.5 && d > LAYER && !taken(at(F, e + k * 0.02, mb, -0.01), F.brush) && !taken(at(F, e + k * 0.02, mb, 0.01), F.brush) ? d : 0);
    let P = area(pts) < 0 ? pts.slice().reverse() : pts;
    if (F.rect) P = cut(cut(cut(cut(P, 0, F.a0 - lap(F.a0, -1), 1), 0, F.a1 + lap(F.a1, 1), -1), 1, F.b0, 1), 1, F.b1, -1);
    else for (let i = 0; i < F.poly.length && P.length; i++) P = half(P, F.poly[i], F.poly[(i + 1) % F.poly.length], 1, 0);
    if (P.length < 3 || area(P) < 1e-5) return;
    F.items.push({ P, d, mat, tint, o, obj, ride: o.ride, size: area(P), box: bounds(P), shade: open(F, ma, mb), off: o.from ? 0 : hash(Math.round(ma * 10) + Math.round(mb * 10) * 31) * 3 });
  }
  const strip = (F, a0, b0, a1, b1, d, mat, tint, o) => fix(F, [[a0, b0], [a1, b0], [a1, b1], [a0, b1]], d, mat, tint, o);
  /** A straight bar laid across a face from one point to another. */
  const brace = (F, a0, b0, a1, b1, w, d, mat, tint, o) => { const l = Math.hypot(a1 - a0, b1 - b0), x = -(b1 - b0) / l * w / 2, y = (a1 - a0) / l * w / 2; fix(F, [[a0 - x, b0 - y], [a1 - x, b1 - y], [a1 + x, b1 + y], [a0 + x, b0 + y]], d, mat, tint, Object.assign({ turn: Math.abs(b1 - b0) > Math.abs(a1 - a0) }, o)); };
  /** A frame round a rectangle of a face. It overlaps past the edge by its own thickness, which closes the corner of a box. */
  function frame(F, a0, b0, a1, b1, w, d, mat, tint, lap) {
    const e = lap ? d : 0;
    strip(F, a0 - e, b0, a1 + e, b0 + w, d, mat, tint); strip(F, a0 - e, b1 - w, a1 + e, b1, d, mat, tint);
    strip(F, a0 - e, b0 + w, a0 + w, b1 - w, d, mat, tint, { turn: true }); strip(F, a1 - w, b0 + w, a1 + e, b1 - w, d, mat, tint, { turn: true });
  }
  /** A square bar through the air, for trusses: four sides, no ends. */
  function bar(p, q, w, mat, tint) {
    const B = buck(mat), d = unit([q[0] - p[0], q[1] - p[1], q[2] - p[2]]), s = unit(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), t = cross(s, d), l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), h = w / 2;
    for (const [n, m] of [[s, t], [t, by(s, -1)], [by(s, -1), by(t, -1)], [by(t, -1), s]]) {
      const c = (o, k) => [0, 1, 2].map((i) => o[i] + n[i] * h + m[i] * h * k);
      const k = n[1] < -0.5 ? 0.55 : n[1] > 0.5 ? 1 : 0.8;
      for (const [P, u, v] of [[c(p, -1), 0, 0], [c(q, -1), l, 0], [c(q, 1), l, w], [c(p, -1), 0, 0], [c(q, 1), l, w], [c(p, 1), 0, w]]) vert(B, P, n, u, v, tint, k);
    }
  }
  const sides = (b) => b.faces.map((f) => sheet(b, f)).filter((F) => !(F.n[1] < -0.999 && b.min[1] <= 0.01));
  const mods = (len, size) => Math.max(1, Math.round(len / size));

  /* ---------------------------------------------------------------
     Ruin: what time did to it, laid on any face
     --------------------------------------------------------------- */
  const rnd = (a, b, c) => hash(a * 12.9 + b * 4.7 + (c || 0) * 1.31);
  /** A crack: a dark line that cannot keep straight. */
  function crack(F, a, b, ang, len) {
    for (let i = 0, n = Math.max(4, Math.round(len / 0.24)); i < n; i++) {
      const g = ang + Math.sin(i * 0.9 + a) * 0.35 + (rnd(a, b, i) - 0.5) * 1.7, l = 0.12 + rnd(b, a, i) * 0.22, x = a + Math.cos(g) * l, y = b + Math.sin(g) * l;
      brace(F, a, b, x, y, 0.011 * (1 - i / n) + 0.004, 0.002, "concrete", C.void);
      if (i === (n >> 1)) brace(F, x, y, x + Math.cos(g + 1.1) * 0.3, y + Math.sin(g + 1.1) * 0.3, 0.007, 0.002, "concrete", C.void);
      a = x; b = y;
    }
  }
  /** A chip out of the surface: the aggregate behind it, and sometimes the steel. */
  function spall(F, a, b, r, bars) {
    const pts = []; for (let i = 0; i < 7; i++) { const t = i / 7 * Math.PI * 2, k = r * (0.62 + rnd(a, b, i) * 0.5); pts.push([Math.max(F.a0, Math.min(F.a1, a + Math.cos(t) * k)), Math.max(F.b0, Math.min(F.b1, b + Math.sin(t) * k * 1.25))]); }
    fix(F, pts, 0, "slabedge", C.broken, RIDE);
    if (bars) for (const s of [-0.35, 0.3]) brace(F, a + s * r, b - r * 0.8, a + s * r + 0.02, b + r * 0.8, 0.028, 0, "rust", C.bar, RIDE);
  }
  /** An edge that broke instead of ending: teeth of raw concrete along b = `b`, reaching `dir` × up to `deep` into the face. */
  function ragged(F, a0, a1, b, dir, deep, seed, along) {
    const n = Math.max(2, Math.round((a1 - a0) / 0.55)), k = (i) => deep * (0.2 + 0.8 * rnd(i, seed, 3)), P = (x, y) => (along ? [y, x] : [x, y]);
    for (let i = 0; i < n; i++) {
      const x0 = a0 + (a1 - a0) * i / n, x1 = a0 + (a1 - a0) * (i + 1) / n;
      let q = [P(x0, b), P(x1, b), P(x1, b + dir * k(i + 1)), P(x0, b + dir * k(i))];
      if ((dir < 0) !== !!along) q = q.reverse();
      fix(F, q, 0.003, "slabedge", C.broken, FLAT);
    }
  }
  /** The end grain of a slab: broken concrete, with its reinforcement showing here and there. */
  function brokenEdge(F, b0, b1, d) {
    strip(F, F.a0 - d, b0, F.a1 + d, b1, d, "slabedge", C.broken);
    for (let a = F.a0 + 0.3, i = 0; a < F.a1 - 0.2; a += 0.45, i++) if (rnd(i, F.c, 5) > 0.6) { const w = 0.05; strip(F, a - w / 2, b0 + (b1 - b0) * 0.3, a + w / 2, b0 + (b1 - b0) * 0.3 + w, 0, "rust", C.bar, RIDE); }
  }
  /** Stain under a ledge: the same wall, darker, in runs of uneven length. */
  function runs(F, a0, a1, top, mat, tint, seed) {
    // each run is a wide faint one with a narrow darker one inside it, both tapering to nothing
    for (let a = a0, i = 0; a < a1; i++) {
      const w = 0.18 + rnd(i, seed, 1) * 0.4, l = 0.5 + rnd(i, seed, 4) * 1.6;
      if (rnd(i, seed, 2) > 0.45 && a + w < a1) for (const [e, k, t, d] of [[0, 1, 0.84, 0.0015], [0.3, 0.7, 0.72, 0.02]]) fix(F, [[a + w * (0.5 - (0.5 - e) * 0.16), top - l * k], [a + w * (0.5 + (0.5 - e) * 0.16), top - l * k], [a + w * (1 - e), top], [a + w * e, top]], d, mat, by(tint, t), FLAT);
      a += w + 0.1 + rnd(i, seed, 6) * 0.4;
    }
  }
  /** A window, dead one way or another: "brick"ed up, "board"ed over, left "open" with what is left of its frame, or barred with a "room" behind. */
  function opening(F, a, b, w, h, kind) {
    const x0 = a - w / 2, x1 = a + w / 2, y1 = b + h;
    if (!F.seen(a, b + h / 2)) return;
    if (kind === "room") {
      // somewhere beyond the wall, seen through bars: the only depth in the building nobody can get to
      strip(F, x0, b, x1, y1, 0.004, "room", [1, 1, 1], { flat: true, from: [x0, b] });
      for (let x = x0 + 0.17; x < x1; x += 0.17) strip(F, x - 0.014, b, x + 0.014, y1, 0.03, "steel", C.iron, { turn: true });
      for (const k of [0.3, 0.66]) strip(F, x0, b + h * k - 0.03, x1, b + h * k + 0.03, 0.026, "steel", C.iron);
    } else strip(F, x0, b, x1, y1, 0.004, kind === "brick" ? "brick" : "concrete", kind === "brick" ? by(C.brick, 0.82) : C.void, FLAT);
    for (const x of [x0 - 0.12, x1]) strip(F, x, b, x + 0.12, y1, 0.02, "concrete", by(C.stone, 0.94), { turn: true });
    // the head and one side stand in their own shadow, which is what makes it a hole and not a poster
    if (kind === "brick") { strip(F, x0, y1 - 0.2, x1, y1, 0.02, "brick", by(C.brick, 0.38), FLAT); strip(F, x0, b, x0 + 0.1, y1 - 0.2, 0.02, "brick", by(C.brick, 0.45), FLAT); }
    else if (kind !== "room") {
      for (let k = 1; k < 3; k++) strip(F, x0 + w * k / 3 - 0.025, b, x0 + w * k / 3 + 0.025, y1, 0.02, "steel", C.iron, { turn: true });
      for (const k of [0.34, 0.67]) strip(F, x0, b + h * k - 0.025, x1, b + h * k + 0.025, 0.02, "steel", C.iron);
      // a pane or two that never fell
      if (kind === "open") for (let i = 0; i < 9; i++) if (rnd(i, a, b) > 0.74) { const px = x0 + w * (i % 3) / 3, py = b + h * Math.floor(i / 3) / 3; fix(F, [[px + 0.03, py + 0.03], [px + w / 3 - 0.03, py + 0.03], [px + w / 3 - 0.03, py + h * 0.2], [px + 0.03, py + h / 3 - 0.04]], 0.008, "steel", C.glass, FLAT); }
      if (kind === "board") for (let i = 0, y = b + 0.05; y < y1 - 0.3; i++) { const t = 0.24 + rnd(i, a, 1) * 0.08, sk = (rnd(i, a, 2) - 0.5) * 0.14, e = 0.05 + rnd(i, a, 3) * 0.12; if (rnd(i, a, 4) > 0.14) fix(F, [[x0 - e, y + sk], [x1 + e, y - sk], [x1 + e, y - sk + t], [x0 - e, y + sk + t]], 0.03 + (i & 1) * 0.01, "boards", by(C.board, 0.85 + rnd(i, a, 5) * 0.3)); y += t + 0.02 + rnd(i, a, 6) * 0.07; }
    }
    strip(F, x0 - 0.16, b - 0.16, x1 + 0.16, b, 0.04, "concrete", C.stone);
    strip(F, x0 - 0.16, y1, x1 + 0.16, y1 + 0.24, 0.035, "concrete", C.stone);
  }
  /** A pair of lift doors that stopped for good, a hand's width open. */
  function liftDoors(F, a, b, h) {
    const w = 1.1;
    if (!F.seen(a, b + h / 2)) return;
    strip(F, a - w - 0.35, b, a + w + 0.35, b + h + 0.45, 0.02, "tiles", C.teal);
    strip(F, a - w, b, a + w, b + h, 0.02, "concrete", C.void, FLAT);
    for (const s of [-1, 1]) { const x0 = s < 0 ? a - w : a + 0.07, x1 = s < 0 ? a - 0.05 : a + w; strip(F, x0, b + 0.03, x1, b + h - 0.02, 0.028, "steel", C.door, { turn: true }); for (const y of [0.32, 0.7]) strip(F, x0 + 0.12, b + h * y - 0.012, x1 - 0.12, b + h * y + 0.012, 0, "steel", by(C.door, 0.55), RIDE); }
    strip(F, a - w - 0.12, b, a - w, b + h, 0.036, "steel", C.iron, { turn: true }); strip(F, a + w, b, a + w + 0.12, b + h, 0.036, "steel", C.iron, { turn: true }); strip(F, a - w - 0.12, b + h, a + w + 0.12, b + h + 0.13, 0.036, "steel", C.iron);
    strip(F, a - 0.3, b + h + 0.2, a + 0.3, b + h + 0.36, 0.034, "concrete", C.void);           // where the floor number lit up
    strip(F, a + w + 0.17, b + 1.0, a + w + 0.29, b + 1.3, 0.034, "steel", C.door);
  }
  function louvre(F, a0, b0, a1, b1) {
    strip(F, a0, b0, a1, b1, 0.004, "steel", C.void, FLAT);
    const n = Math.max(3, Math.round((b1 - b0) / 0.13));
    for (let i = 0; i < n; i++) if (rnd(i, a0, b0) > 0.12) { const y = b0 + (b1 - b0) * (i + 0.25) / n; strip(F, a0, y, a1, y + (b1 - b0) / n * 0.55, 0.026, "steel", C.iron); }
    frame(F, a0 - 0.07, b0 - 0.07, a1 + 0.07, b1 + 0.07, 0.07, 0.035, "rust", C.rust);
  }
  /** A roller shutter, down for good. */
  function shutter(F, a, w, b, h) {
    strip(F, a - w, b, a + w, b + h, 0.012, "roof", C.shutter, { turn: true });
    frame(F, a - w - 0.12, b, a + w + 0.12, b + h + 0.12, 0.12, 0.035, "steel", C.iron);
    strip(F, a - w - 0.18, b + h + 0.12, a + w + 0.18, b + h + 0.42, 0.04, "steel", by(C.iron, 1.1));
  }

  /* ---------------------------------------------------------------
     What you can see through (ART.md says where, and why)
     --------------------------------------------------------------- */
  /** A free-standing quad, wound to face the way its corners say. */
  function quad(a, b, c, d, mat, tint, w, h) {
    const n = unit(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - a[0], d[1] - a[1], d[2] - a[2]])), B = buck(mat);
    for (const [p, u, v] of [[a, 0, 0], [b, w, 0], [c, w, h], [a, 0, 0], [c, w, h], [d, 0, h]]) vert(B, p, n, u, v, tint, 1);
  }
  /**
   * An opening right through a deck, between two places along it: one sheet of `mat` at the top, the inside faces of
   * the beams round it, and joists under it every `gap` metres. One layer is all there is to look through, and the
   * beams' own depth is what says it would stop a bullet.
   */
  function well(b, k, t0, t1, mat, tint, rim, gap, beam) {
    const j = 2 - k, y0 = b.min[1], y1 = b.max[1], s0 = b.min[j] + rim, s1 = b.max[j] - rim, a0 = b.min[k] + t0, a1 = b.min[k] + t1;
    const P = (a, s, y) => { const p = [0, y, 0]; p[k] = a; p[j] = s; return p; };
    if (mat === "grating") note(b.kind, "grating", P(a0, s0, y1), P(a1, s1, y1));
    // which way round a quad goes depends on which axis is along
    const Q = (p, q, u, v, m, t, w, h) => (k === 0 ? quad(p, q, u, v, m, t, w, h) : quad(q, p, v, u, m, t, w, h));
    Q(P(a0, s1, y1 - 0.012), P(a1, s1, y1 - 0.012), P(a1, s0, y1 - 0.012), P(a0, s0, y1 - 0.012), mat, tint, a1 - a0, s1 - s0);
    Q(P(a0, s0, y0), P(a1, s0, y0), P(a1, s0, y1), P(a0, s0, y1), "steel", beam, a1 - a0, y1 - y0);
    Q(P(a1, s1, y0), P(a0, s1, y0), P(a0, s1, y1), P(a1, s1, y1), "steel", beam, a1 - a0, y1 - y0);
    Q(P(a0, s1, y0), P(a0, s0, y0), P(a0, s0, y1), P(a0, s1, y1), "steel", beam, s1 - s0, y1 - y0);
    Q(P(a1, s0, y0), P(a1, s1, y0), P(a1, s1, y1), P(a1, s0, y1), "steel", beam, s1 - s0, y1 - y0);
    for (let i = 1, n = mods(a1 - a0, gap); i < n; i++) { const a = a0 + (a1 - a0) * i / n, big = i % 2 === 0; bar(P(a, s0, y1 - (big ? 0.16 : 0.09)), P(a, s1, y1 - (big ? 0.16 : 0.09)), big ? 0.12 : 0.07, "steel", beam); }
    bar(P(a0, (s0 + s1) / 2, y1 - 0.1), P(a1, (s0 + s1) / 2, y1 - 0.1), 0.08, "steel", beam);
  }
  /** Tell a deck's top and underside where its wells are, so nothing is laid across them. */
  function pierce(b, F, k, list, rim) {
    if (F.role === "side" || !list.length) return;
    const alongA = Math.abs(F.u[k]) > 0.5, s = alongA ? F.u[k] : F.v[k];
    F.hole = (a, c) => { const t = (alongA ? a : c) * s - b.min[k], q = alongA ? c - F.b0 : a - F.a0, wide = alongA ? F.h : F.w; return q > rim * 0.6 && q < wide - rim * 0.6 && list.some(([x, y]) => t > x && t < y); };
    const L = b.max[k] - b.min[k];
    // the solid rim either side of each opening
    for (const [x, y] of list) {
      const u0 = Math.min((b.min[k] + x) * s, (b.min[k] + y) * s), u1 = Math.max((b.min[k] + x) * s, (b.min[k] + y) * s);
      for (const e of [0, 1]) { const o = Object.assign({ sure: true, over: true }, FLAT); if (alongA) strip(F, u0, e ? F.b1 - rim : F.b0, u1, e ? F.b1 : F.b0 + rim, 0.001, "steel", C.beam, o); else strip(F, e ? F.a1 - rim : F.a0, u0, e ? F.a1 : F.a0 + rim, u1, 0.001, "steel", C.beam, o); }
      if (F.role === "top") for (const e of [x, y]) { const m = (b.min[k] + e) * s; if (alongA) strip(F, m - 0.07, F.b0, m + 0.07, F.b1, 0.008, "steel", C.iron, { over: true }); else strip(F, F.a0, m - 0.07, F.a1, m + 0.07, 0.008, "steel", C.iron, { over: true }); }
    }
    return L;
  }

  /* ---------------------------------------------------------------
     The building
     --------------------------------------------------------------- */
  /** A plastered wall, coming off its brick from the bottom up. `o.floors` are the heights ledges run at. */
  function plastered(F, seed, o) {
    const step = o.step || 2, foot = o.foot === undefined ? 1 : o.foot;
    cover(F, "plaster", C.plaster, step, { mat: (i, j) => { const y = j * F.h / mods(F.h, step); return y < foot * step || rnd(Math.floor(i / 2), Math.floor(y / 3), seed) > (o.keep || 0.72) ? "peeled" : "plaster"; }, tone: (i, j) => 0.92 + rnd(i, j, seed) * 0.14 });
  }

  /** The atrium's inner face: three storeys of four-metre bays. Nothing stands out where the letters and bands are painted. */
  function facade(b) {
    const alongX = b.max[0] - b.min[0] > b.max[2] - b.min[2];
    thing();
    for (const F of sides(b)) {
      if (F.role === "top") { cover(F, "concrete", C.concrete, 8); continue; }
      if (F.role !== "side" || (alongX ? F.n[2] : F.n[0]) > -0.5) continue;
      const s = alongX ? F.u[0] : F.u[2], letter = alongX ? [19.2, 28.8] : [9.2, 18.8], seed = alongX ? 3 : 8, clear = (x, r) => x + r > letter[0] && x - r < letter[1];
      const S2 = (x0, y0, x1, y1, d, m, t, o) => strip(F, Math.min(x0 * s, x1 * s), y0, Math.max(x0 * s, x1 * s), y1, d, m, t, o);
      // each bay of each storey keeps its plaster, or does not
      cover(F, "plaster", C.plaster, 2, { mat: (i, j) => { const x = Math.abs(F.a0 + (i + 0.5) * F.w / mods(F.w, 2)), y = j * 2; if (y >= 14 || (y > 3 && clear(x, 0.5))) return "plaster"; const r = rnd(Math.floor(x / 4), Math.floor(y / 6), seed); return y < 2 ? "peeled" : r > 0.62 ? "peeled" : r < 0.1 ? "brick" : "plaster"; }, tone: (i, j) => 0.93 + rnd(i, j, seed) * 0.12 });
      const drain = (x) => alongX && Math.abs(x - 31.5) < 2.4;
      for (let x = 4; x < 62; x += 4) {
        if (clear(x, 0.5)) continue;
        const great = x % 8 === 0;
        S2(x - (great ? 0.42 : 0.24), drain(x) ? 3 : 0, x + (great ? 0.42 : 0.24), 14.4, 0.04, great ? "concrete" : "plaster", great ? C.stone : by(C.plaster, 1.06), { turn: true });
        if (great) { S2(x - 0.55, 0, x + 0.55, drain(x) ? 0.02 : 0.7, 0.04, "concrete", by(C.stone, 0.85)); for (const y of [5.6, 11.6, 14]) S2(x - 0.55, y, x + 0.55, y + 0.4, 0.04, "concrete", C.stone); }
      }
      for (const [y, h] of [[6, 0.34], [12, 0.34]]) for (const [p, q] of [[0.1, letter[0]], [letter[1], 61.9]]) { S2(p, y, q, y + h, 0.04, "concrete", C.stone); S2(p, y - 0.13, q, y, 0.004, "concrete", C.soot, FLAT); runs(F, Math.min(p * s, q * s), Math.max(p * s, q * s), y - 0.13, "plaster", C.plaster, y + seed); }
      S2(0, 14.42, 62, 14.72, 0.04, "concrete", C.stone); S2(0, 16.2, 62, 16.34, 0.04, "concrete", C.stone);
      S2(0, 17.3, 62, 18, 0.04, "concrete", C.concrete); ragged(F, F.a0, F.a1, 18, -1, 0.7, seed, false);
      for (let i = 0; i < 15; i++) {
        const x = 2 + i * 4; if (x > 60 || clear(x, 1.4)) continue;
        for (const y of [1.5, 7.4, 12.72]) {
          if (y > 12.5) continue;
          if (drain(x) && y < 6) continue;
          const r = rnd(i, y, seed + 2), kind = y > 6 && (alongX ? x === 14 || x === 34 : x === 30) ? "room" : r < 0.55 ? "brick" : "board";
          opening(F, x * s, y, 1.7, 3.1, kind);
        }
      }
    }
  }

  /** The launch deck: the piece of the first floor that stayed up. Brick under plaster, a kiosk with its shutter down. */
  function firstFloor(b) {
    thing();
    for (const F of sides(b)) {
      if (F.role === "top") { flooring(F, "tiles", C.terrazzo); continue; }
      if (F.role !== "side") continue;
      const m = (F.a0 + F.a1) / 2, long = F.w > 8, seed = F.c;
      plastered(F, seed, { step: 1.2, foot: 1, keep: 0.66 });
      for (const a of long ? [F.a0, F.a0 + F.w / 3 - 0.25, F.a0 + F.w * 2 / 3 - 0.25, F.a1 - 0.5] : [F.a0, F.a1 - 0.5]) { strip(F, a - (a === F.a0 ? 0.04 : 0), F.b0, a + 0.5 + (a > F.a1 - 0.6 ? 0.04 : 0), 6.5, 0.04, "concrete", C.stone, { turn: true }); spall(F, a + 0.3, F.b0 + 1 + rnd(a, 1) * 3, 0.24, true); }
      strip(F, F.a0 - 0.04, 3.7, F.a1 + 0.04, 3.95, 0.04, "concrete", C.stone); strip(F, F.a0, 3.56, F.a1, 3.7, 0.004, "concrete", C.soot, FLAT); runs(F, F.a0, F.a1, 3.56, "plaster", C.plaster, seed);
      brokenEdge(F, 6.5, 7.2, 0.04);
      if (long && F.n[2] < 0) { shutter(F, m, 1.3, 0.95, 1.9); strip(F, m - 1.45, 0.8, m + 1.45, 0.95, 0.04, "planks", C.wood); strip(F, m - 1.42, 0.1, m + 1.42, 0.8, 0.02, "tiles", C.teal); }
      else if (long) opening(F, m, 1, 1.8, 2.1, "board");
      if (long) for (const k of [-1, 1]) { opening(F, m + k * F.w / 3, 1, 1.7, 2.1, k < 0 ? "brick" : "board"); opening(F, m + k * F.w / 3, 4.25, 1.5, 1.7, k < 0 ? "board" : "brick"); }
      else { doorway(F, m, 1.1, 2.3); opening(F, m, 4.25, 1.7, 1.7, "board"); }
      if (long) opening(F, m, 4.25, 1.5, 1.7, "brick");
    }
  }
  /** A door that was locked by the last one out. */
  function doorway(F, a, w, h) {
    if (!F.seen(a, 1.2)) return;
    strip(F, a - w / 2, F.b0, a + w / 2, F.b0 + h, 0.012, "steel", C.oxide, { turn: true });
    frame(F, a - w / 2 - 0.1, F.b0, a + w / 2 + 0.1, F.b0 + h + 0.1, 0.1, 0.035, "steel", C.iron);
    strip(F, a - w / 2, F.b0 + 0.02, a + w / 2, F.b0 + 0.3, 0.018, "rust", C.rust); strip(F, a + w / 2 - 0.2, F.b0 + 1, a + w / 2 - 0.08, F.b0 + 1.18, 0.03, "steel", C.iron);
  }

  /** A walked floor: cast slab in two-metre bays, worn, cracked, with here and there a plate laid over a hole. */
  function flooring(F, mat, tint, o) {
    o = o || {};
    const bays = mods(Math.max(F.w, F.h), 2);
    const step = Math.min(F.w, F.h) < 3.5 ? 1 : 2;
    cover(F, "concrete", C.floor, step, { bays, mat: (i, j) => (mat !== "concrete" && rnd(i, j, F.c) > 0.55 ? mat : "concrete"), tone: (i, j) => 0.9 + rnd(i, j, F.c + 1) * 0.16 });
    const lenA = F.w >= F.h, L = lenA ? F.w : F.h, n = mods(L, 2), P = (p, q) => (lenA ? [F.a0 + p, F.b0 + q] : [F.a0 + q, F.b0 + p]), wide = lenA ? F.h : F.w;
    const line = (p0, q0, p1, q1, d, m, t, op) => { const A = P(p0, q0), B = P(p1, q1); strip(F, A[0], A[1], B[0], B[1], d, m, t, op); };
    for (let i = 1; i < n; i++) line(L * i / n - 0.012, 0, L * i / n + 0.012, wide, 0.002, "concrete", C.crack, FLAT);
    if (o.ragged !== false) { ragged(F, F.a0, F.a1, F.b0, 1, 0.3, F.c); ragged(F, F.a0, F.a1, F.b1, -1, 0.3, F.c + 2); if (F.h > 1.5) { ragged(F, F.b0, F.b1, F.a0, 1, 0.3, F.c + 4, true); ragged(F, F.b0, F.b1, F.a1, -1, 0.3, F.c + 6, true); } }
    for (let i = 0; i < Math.ceil(F.w * F.h / 45); i++) crack(F, F.a0 + F.w * (0.15 + 0.7 * rnd(i, F.c, 21)), F.b0 + F.h * (0.15 + 0.7 * rnd(i, F.c, 22)), rnd(i, F.c, 23) * 6.28, 1.2 + rnd(i, F.c, 24) * 2);
    // last, because they were: laid over the cracks and the broken edge
    if (o.plates) for (let i = 0; i < n; i++) if (rnd(i, F.c, 9) < o.plates && !(o.open && o.open(i))) {
      // sheet steel over a hole, bolted down at its corners
      const p = L * i / n + 0.15, q = rnd(i, 2) > 0.5 ? 0.12 : wide - 1.62; line(p, q, p + 1.7, q + 1.5, 0.0095, "tread", C.tread);
      { const A = P(p, q), B = P(p + 1.7, q + 1.5), a = at(F, A[0], A[1], 0), c = at(F, B[0], B[1], 0); if (F.seen((A[0] + B[0]) / 2, (A[1] + B[1]) / 2)) note(F.brush.kind, "tread", a, c); }
      for (const [x, y] of [[0.1, 0.1], [1.54, 0.1], [0.1, 1.34], [1.54, 1.34]]) line(p + x, q + y, p + x + 0.06, q + y + 0.06, 0, "steel", C.iron, RIDE);
    }
  }
  /** The underside of a floor: ribbed decking the concrete was poured on, and the beams that carried it. */
  function soffit(F, o) {
    o = o || {};
    const lenA = F.w >= F.h, L = lenA ? F.w : F.h, n = mods(L, 2);
    cover(F, "roof", C.deck, 1.5, { bays: n, turn: lenA, tone: (i, j) => 0.88 + rnd(i, j, F.c) * 0.2 });
    for (let i = 0; i <= n; i++) { const p = 0.1 + (L - 0.2) * i / n; if (lenA) strip(F, F.a0 + p - 0.1, F.b0, F.a0 + p + 0.1, F.b1, 0.04, "steel", C.beam, { turn: true }); else strip(F, F.a0, F.b0 + p - 0.1, F.a1, F.b0 + p + 0.1, 0.04, "steel", C.beam); }
    for (const s of [0, 1]) if (lenA) strip(F, F.a0, s ? F.b1 - 0.22 : F.b0, F.a1, s ? F.b1 : F.b0 + 0.22, 0.036, "steel", C.beam); else strip(F, s ? F.a1 - 0.22 : F.a0, F.b0, s ? F.a1 : F.a0 + 0.22, F.b1, 0.036, "steel", C.beam, { turn: true });
  }
  /** Light trusses hung below a deck that is far over anybody's head. */
  function trusses(b, tint) {
    const k = b.max[0] - b.min[0] >= b.max[2] - b.min[2] ? 0 : 2, j = 2 - k, L = b.max[k] - b.min[k], n = mods(L, 1.5), y0 = b.min[1], y1 = y0 - 0.31;
    const P = (t, s, y) => { const p = [0, y, 0]; p[k] = b.min[k] + t; p[j] = s; return p; };
    const hidden = (p) => solid(p[0], p[1] - 0.05, p[2], b);
    for (const s of [b.min[j] + 0.3, b.max[j] - 0.3]) for (let i = 0; i < n; i++) {
      const a = L * i / n + (i ? 0 : 0.2), c = L * (i + 1) / n - (i === n - 1 ? 0.2 : 0), m = (a + c) / 2;
      if (hidden(P(m, s, y1))) continue;
      bar(P(a, s, y1), P(c, s, y1), 0.08, "steel", tint); bar(P(a, s, y0), P(m, s, y1), 0.05, "steel", tint); bar(P(m, s, y1), P(c, s, y0), 0.05, "steel", tint);
    }
  }
  /** Is anything standing on this stretch of a deck? A crate over a grating would show its missing underside. */
  const crated = (b, k, t0, t1) => { for (let t = t0 + 0.1; t < t1; t += 0.3) for (let s = 0.2; s < 3; s += 0.4) { const p = [0, b.max[1] + 0.3, 0]; p[k] = b.min[k] + t; p[2 - k] = b.min[2 - k] + s; if (solid(p[0], p[1], p[2], b) || solid(p[0], b.min[1] - 0.2, p[2], b)) return true; } return false; };
  /** The Skyway: the first-floor gallery. Slab over a rolled beam, plated where it went through. */
  function gallery(b) {
    thing();
    const k = b.max[0] - b.min[0] >= b.max[2] - b.min[2] ? 0 : 2, L = b.max[k] - b.min[k], n = mods(L, 2), level = b.min[1] > 11, open = (i) => level && L > 6 && i % 4 === 2 && !crated(b, k, L * i / n, L * (i + 1) / n), wells = [];
    for (let i = 0; i < n; i++) if (open(i)) { wells.push([L * i / n, L * (i + 1) / n]); well(b, k, L * i / n, L * (i + 1) / n, "grating", C.grating, 0.2, 0.5, C.beam); }
    for (const F of sides(b)) {
      pierce(b, F, k, wells, 0.2);
      if (F.role === "top") flooring(F, "concrete", C.concrete, { plates: 0.3, open: (i) => wells.some(([x]) => Math.abs(x - L * i / n) < 0.1 || Math.abs(x - L * (n - 1 - i) / n) < 0.1) });
      else if (F.role === "under") soffit(F);
      else if (!F.rect) {
        // the fallen span's flank: broken concrete above, the beam below, both following the climb
        cover(F, "slabedge", C.broken, 1.5);
        const P = F.poly, L = P.map((p, i) => [p, P[(i + 1) % P.length]]).filter(([p, q]) => Math.hypot(p[0] - q[0], p[1] - q[1]) > 5), top = L.reduce((x, y) => (x[0][1] + x[1][1] > y[0][1] + y[1][1] ? x : y));
        for (const e of L) if (e !== top) { brace(F, e[0][0], e[0][1] + 0.12, e[1][0], e[1][1] + 0.12, 0.2, 0.03, "steel", C.beam); brace(F, e[0][0], e[0][1] + 0.05, e[1][0], e[1][1] + 0.05, 0.07, 0.04, "rust", C.rust); }
      } else {
        const m = (F.b0 + F.b1) / 2;
        cover(F, "steel", by(C.beam, 0.7), 2);
        brokenEdge(F, m, F.b1, 0.036);
        strip(F, F.a0 - 0.04, F.b0, F.a1 + 0.04, F.b0 + 0.07, 0.04, "rust", C.rust); strip(F, F.a0 - 0.04, m - 0.05, F.a1 + 0.04, m + 0.01, 0.04, "steel", C.beam);
        const n = mods(F.w, 2); for (let i = 0; i <= n; i++) { const a = F.a0 + 0.04 + (F.w - 0.08) * i / n; strip(F, a - 0.04, F.b0 + 0.07, a + 0.04, m - 0.05, 0.03, "steel", C.beam, { turn: true }); }
        // stubs of the balustrade, sheared off at the slab
        for (let i = 0; i < n; i++) if (rnd(i, F.c, 31) > 0.35) { const a = F.a0 + F.w * (i + 0.5) / n; strip(F, a - 0.09, m + 0.06, a + 0.09, F.b1 - 0.04, 0, "rust", C.rust, RIDE); }
      }
    }
    if (b.min[1] > 11) trusses(b, C.beam);
  }
  /** The canopies: gallery floor on its columns, its edges long gone. */
  function balcony(b) {
    thing();
    for (const F of sides(b)) {
      if (F.role === "top") flooring(F, "tiles", C.terrazzo, { plates: 0.18 });
      else if (F.role === "under") soffit(F);
      else { cover(F, "slabedge", C.broken, 1.5); strip(F, F.a0 - 0.04, F.b0, F.a1 + 0.04, F.b0 + 0.1, 0.04, "rust", C.rust); brokenEdge(F, F.b0 + 0.2, F.b1, 0.025); }
    }
  }
  /** The Halo: the skylight's ring, its wired glass still in it. All steel round the edge, riveted, and dirty to look down through. */
  function ring(b) {
    thing();
    const k = b.max[0] - b.min[0] >= b.max[2] - b.min[2] ? 0 : 2, L = b.max[k] - b.min[k], n = mods(L, 4), rim = 0.32, wells = [];
    for (let i = 0; i < n; i++) { const x = L * i / n + 0.1, y = L * (i + 1) / n - 0.1; wells.push([x, y]); well(b, k, x, y, "glass", [1, 1, 1], rim, 1, C.ring); }
    for (const F of sides(b)) {
      if (F.role !== "side") {
        // the ring itself: a rim round every pane, and rivets along it
        const lenA = Math.abs(F.u[k]) > 0.5, s = lenA ? F.u[k] : F.v[k], wide = lenA ? F.h : F.w, o = { flat: true, sure: true };
        const line = (t0, q0, t1, q1, d, m, t) => { const u0 = Math.min((b.min[k] + t0) * s, (b.min[k] + t1) * s), u1 = Math.max((b.min[k] + t0) * s, (b.min[k] + t1) * s); if (lenA) strip(F, u0, F.b0 + q0, u1, F.b0 + q1, d, m, t, o); else strip(F, F.a0 + q0, u0, F.a0 + q1, u1, d, m, t, o); };
        for (const q of [0, wide - rim]) line(0, q, L, q + rim, 0, "steel", C.ring);
        for (let i = 0; i <= n; i++) line(Math.max(0, L * i / n - 0.1), rim, Math.min(L, L * i / n + 0.1), wide - rim, 0, "steel", C.ring);
        for (let i = 0; i < n * 4; i++) for (const q of [0.12, wide - 0.18]) { const t = L * (i + 0.5) / (n * 4); line(t - 0.03, q, t + 0.03, q + 0.06, 0.006, "steel", by(C.ring, 1.35)); }
        // glazing bars, a metre apart, proud of the glass by their own thickness
        if (F.role === "top") { for (let t = 1; t < L; t++) line(t - 0.025, rim, t + 0.025, wide - rim, 0.002, "rust", C.rust); line(0, wide / 2 - 0.03, L, wide / 2 + 0.03, 0.003, "rust", C.rust); }
        continue;
      }
      cover(F, "steel", C.ring, 2);
      strip(F, F.a0 - 0.04, F.b1 - 0.1, F.a1 + 0.04, F.b1, 0.04, "steel", by(C.ring, 1.1)); strip(F, F.a0 - 0.04, F.b0, F.a1 + 0.04, F.b0 + 0.1, 0.04, "rust", C.rust);
      const m = mods(F.w, 1); for (let i = 0; i <= m; i++) { const a = F.a0 + 0.05 + (F.w - 0.1) * i / m; strip(F, a - 0.05, F.b0 + 0.1, a + 0.05, F.b1 - 0.1, 0.03, "steel", by(C.ring, 0.85), { turn: true }); }
    }
  }
  /** Kites: maintenance decks of the old roof, still on their cables. Open grating in a frame, and the sky under it. */
  function hanging(b) {
    thing();
    const L = b.max[0] - b.min[0], rim = 0.22;
    well(b, 0, rim, L - rim, "grating", C.grating, rim, 0.5, C.beam);
    for (const F of sides(b)) {
      if (F.role !== "side") {
        frame(F, F.a0, F.b0, F.a1, F.b1, rim, 0.004, "steel", C.beam);
        if (F.role === "top") for (const x of [F.a0, F.a1 - 0.35]) for (const y of [F.b0, F.b1 - 0.35]) strip(F, x, y, x + 0.35, y + 0.35, 0.01, "rust", C.rust);   // where the cables come down
        continue;
      }
      cover(F, "steel", C.beam, 2);
      strip(F, F.a0 - 0.04, F.b1 - 0.09, F.a1 + 0.04, F.b1, 0.04, "steel", by(C.beam, 1.15)); strip(F, F.a0 - 0.04, F.b0, F.a1 + 0.04, F.b0 + 0.09, 0.04, "rust", C.rust);
      for (let i = 0; i <= 4; i++) { const a = F.a0 + 0.05 + (F.w - 0.1) * i / 4; strip(F, a - 0.04, F.b0 + 0.09, a + 0.04, F.b1 - 0.09, 0.03, "steel", C.beam, { turn: true }); }
    }
  }

  /** The Core: the lift and stair core, on its own since the floors let go of it. */
  function liftCore(b) {
    const lower = b.min[1] < 1;
    thing();
    for (const F of sides(b)) {
      if (F.role === "top") { flooring(F, lower ? "tiles" : "concrete", C.terrazzo, { plates: lower ? 0 : 0.2 }); continue; }
      if (F.role !== "side") continue;
      const m = (F.a0 + F.a1) / 2;
      cover(F, "concrete", C.concrete, 1.5, { tone: (i, j) => 0.92 + rnd(i, j, F.c) * 0.14 });
      for (let y = F.b0 + 1.5; y < F.b1 - 0.6; y += 1.5) strip(F, F.a0, y - 0.012, F.a1, y + 0.012, 0.002, "concrete", C.crack, FLAT);
      for (const a of [F.a0 - 0.04, F.a1 - 0.6]) strip(F, a, F.b0, a + 0.64, F.b1 - 0.5, 0.04, "concrete", C.stone, { turn: true });
      if (lower) {
        for (const k of [-1, 1]) if (Math.abs(F.n[0]) > 0.5) liftDoors(F, m + k * 3.6, F.b0 + 0.02, 2.5); else if (k < 0) { doorway(F, m - 3.6, 1.2, 2.3); strip(F, m - 4.1, 2.9, m - 3.1, 3.4, 0.014, "steel", C.oxide); } else { louvre(F, m + 2.9, 2.4, m + 4.3, 3.3); }
        strip(F, F.a0 - 0.04, F.b0, F.a1 + 0.04, F.b0 + 0.3, 0.03, "concrete", by(C.stone, 0.8));
      } else {
        if (Math.abs(F.n[0]) > 0.5) liftDoors(F, m, F.b0 + 0.02, 2.4); else opening(F, m, F.b0 + 1.2, 1.5, 1.9, F.n[2] > 0 ? "board" : "brick");
      }
      // where a floor was torn away: raw edge, and the bars that tied it in
      brokenEdge(F, F.b1 - 0.5, F.b1, 0.036);
      for (let a = F.a0 + 0.25, i = 0; a < F.a1; a += 0.5, i++) if (rnd(i, F.c, 41) > 0.35) brace(F, a, F.b1 - 0.46, a + (rnd(i, F.c, 42) - 0.5) * 0.22, F.b1 - 0.02 - rnd(i, F.c, 43) * 0.12, 0.028, 0, "rust", C.bar, RIDE);
      spall(F, F.a0 + 0.35, F.b0 + 1.3 + rnd(F.c, 5) * 1.4, 0.3, true); runs(F, F.a0 + 0.7, F.a1 - 0.7, F.b1 - 0.5, "concrete", C.concrete, F.c); crack(F, m + 1.9, F.b1 - 0.6, -1.4, 1.8);
    }
  }

  /** The perch: the plant room, where the main came in. */
  function plant(b) {
    thing();
    for (const F of sides(b)) {
      if (F.role === "top") { flooring(F, "concrete", C.concrete, { ragged: false }); continue; }
      if (F.role !== "side") continue;
      const door = Math.abs(F.n[0]) > 0.5, s = door ? F.u[2] : F.u[0];
      cover(F, "concrete", C.concrete, 1.5, { tone: (i, j) => 0.92 + rnd(i, j, F.c) * 0.14 });
      for (const y of [1.5, 3, 4.5]) strip(F, F.a0, y - 0.012, F.a1, y + 0.012, 0.002, "concrete", C.crack, FLAT);
      for (const p of door ? [48.35, 53.75] : [48.35, 51.6, 54.4, 57.6, 60.8]) { strip(F, p * s - 0.3, F.b0, p * s + 0.3, F.b1 - 0.55, 0.04, "concrete", C.stone, { turn: true }); spall(F, p * s + 0.15, 1 + rnd(p, 3) * 3, 0.26, true); }
      brokenEdge(F, F.b1 - 0.55, F.b1, 0.04);
      if (door) {
        shutter(F, 51.05 * s, 1.15, F.b0, 2.6); louvre(F, 51.05 * s - 0.75, 3.75, 51.05 * s + 0.75, 4.7);
        for (let i = 0; i < 3; i++) strip(F, 53.1 * s - 0.05 - i * 0.14, F.b0, 53.1 * s + 0.05 - i * 0.14, 5.4, 0.04, i === 1 ? "steel" : "rust", i === 1 ? C.iron : C.rust, { turn: true });
      } else for (const x of [50, 53]) louvre(F, x * s - 0.5, 4.2, x * s + 0.5, 4.9);
      runs(F, F.a0, F.a1, F.b1 - 0.55, "concrete", C.concrete, F.c + 1);
    }
  }

  /** What is left of rooms: a partition wall, brick under plaster, its top broken off. */
  function partition(b) {
    thing();
    for (const F of sides(b)) {
      if (F.role === "top") { cover(F, "slabedge", C.broken, 1); continue; }
      plastered(F, F.c, { step: 1, foot: 1, keep: 0.6 });
      ragged(F, F.a0, F.a1, F.b1, -1, 0.75, F.c);
      strip(F, F.a0 - 0.03, F.b0, F.a1 + 0.03, F.b0 + 0.28, 0.03, "concrete", by(C.stone, 0.8));
      if (F.w < 5) continue;
      const n = mods(F.w, 4), h = Math.min(1.5, F.h - 1.5);
      for (let i = 0; i < n; i++) opening(F, F.a0 + F.w * (i + 0.5) / n, 0.95, 1.3, h, rnd(i, F.c, 51) > 0.45 ? "brick" : "board");
      for (let i = 1; i < n; i++) strip(F, F.a0 + F.w * i / n - 0.2, F.b0 + 0.28, F.a0 + F.w * i / n + 0.2, F.b1 - 0.75, 0.03, "plaster", by(C.plaster, 1.05), { turn: true });
    }
  }
  /** Low walls of all sorts: balustrades and planters, cast in two-metre bays under a worn coping. */
  function balustrade(b) {
    thing();
    for (const F of sides(b)) {
      if (F.role === "top") { cover(F, "concrete", C.floor, 1); if (F.w > 2 || F.h > 2) ragged(F, F.a0, F.a1, F.b0, 1, 0.16, F.c); continue; }
      cover(F, "concrete", by(C.concrete, 0.95), 1);
      strip(F, F.a0 - 0.04, F.b1 - 0.16, F.a1 + 0.04, F.b1, 0.04, "concrete", C.stone); strip(F, F.a0 - 0.04, F.b0, F.a1 + 0.04, F.b0 + 0.16, 0.04, "concrete", by(C.stone, 0.85));
      if (F.w < 1.5) continue;
      const n = mods(F.w, 2), w = F.w / n;
      for (let i = 0; i < n; i++) {
        const a = F.a0 + i * w;
        for (const x of [a, a + w - 0.16]) strip(F, x, F.b0 + 0.16, x + 0.16, F.b1 - 0.16, 0.03, "concrete", C.stone, { turn: true });
        strip(F, a + 0.16, F.b1 - 0.24, a + w - 0.16, F.b1 - 0.16, 0.003, "concrete", C.soot, FLAT);
        if (rnd(i, F.c, 61) > 0.7) spall(F, a + w * 0.5, F.b1 - 0.35, 0.28, true);
      }
    }
  }
  /** Corner piers and the Skyway's towers: cast concrete, panelled, stained, with a steel collar where the gallery bears. */
  function pier(b) {
    thing();
    for (const F of sides(b)) {
      if (F.role !== "side") { cover(F, "concrete", C.concrete, 2); continue; }
      cover(F, "concrete", C.concrete, 1.5, { tone: (i, j) => 0.92 + rnd(i, j, F.c) * 0.13 });
      if (F.w < 2) { for (let y = 3; y < F.h; y += 3) strip(F, F.a0 - 0.03, F.b0 + y, F.a1 + 0.03, F.b0 + y + 0.3, 0.03, "concrete", C.stone); continue; }
      for (const a of [F.a0 - 0.04, F.a1 - 0.5]) strip(F, a, F.b0, a + 0.54, F.b1, 0.04, "concrete", C.stone, { turn: true });
      for (const y of [0, 3.7, 7.4]) { strip(F, F.a0 + 0.5, F.b0 + y, F.a1 - 0.5, F.b0 + y + 0.5, 0.036, "concrete", C.stone); strip(F, F.a0 + 0.5, F.b0 + y - 0.12, F.a1 - 0.5, F.b0 + y, 0.003, "concrete", C.soot, FLAT); if (y) runs(F, F.a0 + 0.5, F.a1 - 0.5, F.b0 + y - 0.12, "concrete", C.concrete, F.c + y); }
      strip(F, F.a0 - 0.04, F.b1 - 0.45, F.a1 + 0.04, F.b1, 0.04, "steel", C.beam); for (let i = 0; i < 6; i++) strip(F, F.a0 + F.w * (i + 0.5) / 6 - 0.04, F.b1 - 0.26, F.a0 + F.w * (i + 0.5) / 6 + 0.04, F.b1 - 0.18, 0, "steel", by(C.beam, 1.5), RIDE);
      if (F.n[0] < -0.5) opening(F, (F.a0 + F.a1) / 2, 4.7, 1.1, 1.9, "brick");
      spall(F, F.a0 + 0.2, F.b0 + 1.6 + rnd(F.c, 2) * 2, 0.34, true); crack(F, (F.a0 + F.a1) / 2 + 0.4, 2.9, -1.7, 1.6);
    }
  }
  /** The gallery's columns: concrete with a capital, chipped back to the steel at boot and shoulder height. */
  function column(b) {
    thing();
    for (const F of sides(b)) {
      if (F.role !== "side") { cover(F, "concrete", C.concrete, 2); continue; }
      cover(F, "concrete", C.concrete, 1.2, { tone: (i, j) => 0.94 + rnd(i, j, F.c) * 0.12 });
      strip(F, F.a0 - 0.04, F.b0, F.a1 + 0.04, F.b0 + 0.35, 0.04, "concrete", by(C.stone, 0.85)); strip(F, F.a0 - 0.04, F.b1 - 0.4, F.a1 + 0.04, F.b1, 0.04, "concrete", C.stone); strip(F, F.a0 - 0.02, F.b1 - 0.56, F.a1 + 0.02, F.b1 - 0.4, 0.02, "concrete", C.stone);
      const m = (F.a0 + F.a1) / 2; strip(F, m - F.w * 0.22, F.b0 + 0.6, m + F.w * 0.22, F.b1 - 0.8, 0.002, "concrete", by(C.concrete, 0.82), FLAT);
      if (rnd(F.c, F.n[0] + 2, 7) > 0.35) spall(F, F.a0 + F.w * 0.25, F.b0 + 0.9 + rnd(F.c, 3) * 1.2, 0.3, true);
      if (rnd(F.c, F.n[2] + 2, 8) > 0.5) spall(F, F.a1 - F.w * 0.2, F.b0 + 3 + rnd(F.c, 4) * 1.5, 0.24, true);
      // the shelter's paint: a band you could find in the dark
      strip(F, F.a0, F.b0 + 1.55, F.a1, F.b0 + 1.75, 0.003, "concrete", C.hazard, FLAT);
    }
  }

  /** The lift shaft's two standing walls: brick, the guide rails still bolted up the inside. */
  function shaftWall(b) {
    if (clear.has(b)) return cage(b);
    thing();
    for (const F of sides(b)) {
      if (F.role === "top") { cover(F, "slabedge", C.broken, 1); continue; }
      if (F.w < 2) { cover(F, "brick", C.brick, 1); ragged(F, F.a0, F.a1, F.b1, -1, 0.6, F.c); continue; }
      const inner = b.min[0] < 54 ? F.n[0] > 0 : F.n[0] < 0;
      cover(F, "brick", C.brick, 1.4, { mat: (i, j) => (rnd(Math.floor(i / 2), Math.floor(j / 2), F.c) > 0.6 ? "peeled" : "brick"), tone: (i, j) => 0.92 + rnd(i, j, F.c) * 0.14 });
      for (const y of [3.6, 7.2]) if (y < F.h - 0.5) { strip(F, F.a0 - 0.03, y - 0.2, F.a1 + 0.03, y + 0.2, 0.035, "concrete", C.stone); strip(F, F.a0, y - 0.32, F.a1, y - 0.2, 0.003, "brick", by(C.brick, 0.4), FLAT); }
      ragged(F, F.a0, F.a1, F.b1, -1, 0.9, F.c);
      const n = 3;
      if (inner) {
        for (let i = 0; i < n; i++) for (const k of [-0.75, 0.75]) { const a = F.a0 + F.w * (i + 0.5) / n + k; strip(F, a - 0.05, F.b0, a + 0.05, F.b1 - 0.7, 0.034, "steel", C.iron, { turn: true }); for (let y = 1.2; y < F.h - 1; y += 2.4) strip(F, a - 0.16, y, a + 0.16, y + 0.12, 0.028, "rust", C.rust); }
      } else for (let i = 0; i < n; i++) opening(F, F.a0 + F.w * (i + 0.5) / n, i === 1 ? 4.2 : 0.6, 1.5, 2.3, i === 1 ? "board" : "brick");
    }
  }

  /** The shaft's other wall: the lift cage. Mesh on both faces of a steel frame, so it has the thickness it stops things with. */
  function cage(b) {
    thing();
    const y0 = b.min[1], y1 = b.max[1], z0 = b.min[2], z1 = b.max[2], x0 = b.min[0], x1 = b.max[0], n = 6, st = C.iron;
    for (const F of sides(b)) {
      if (Math.abs(F.n[0]) < 0.5) {
        if (F.role === "side") { cover(F, "steel", st, 2); strip(F, F.a0, F.b0, F.a1, F.b0 + 0.3, 0.01, "rust", C.rust); }
        else cover(F, "steel", st, 2);
        continue;
      }
      // the mesh, a hand's breadth at a time where the tiled wall behind it lets it be seen
      cover(F, "mesh", C.mesh, 1.2);
      for (let i = 0; i <= n; i++) { const a = F.a0 + 0.08 + (F.w - 0.16) * i / n; strip(F, a - 0.08, F.b0, a + 0.08, F.b1, 0.03, "steel", st, { turn: true }); }
      for (const y of [0, 2.4, 4.9, F.h - 0.18]) strip(F, F.a0 - 0.03, y, F.a1 + 0.03, y + 0.18, 0.036, y ? "steel" : "rust", y ? by(st, 1.1) : C.rust);
      for (let i = 0; i < n; i++) for (const [p, q] of [[0.18, 2.4], [2.58, 4.9]]) if (rnd(i, p, 77) > 0.5) brace(F, F.a0 + F.w * i / n + 0.16, p, F.a0 + F.w * (i + 1) / n, q, 0.05, 0.02, "steel", st);
    }
    // the posts and rails run through from face to face
    for (let i = 0; i <= n; i++) { const z = z0 + 0.08 + (z1 - z0 - 0.16) * i / n; for (const s of [-1, 1]) { if ((i === 0 && s < 0) || (i === n && s > 0)) continue; const Z = z + s * 0.08; if (s < 0) quad([x1, y0, Z], [x0, y0, Z], [x0, y1, Z], [x1, y1, Z], "steel", by(st, 0.85), x1 - x0, y1); else quad([x0, y0, Z], [x1, y0, Z], [x1, y1, Z], [x0, y1, Z], "steel", by(st, 0.85), x1 - x0, y1); } }
    for (const y of [0.18, 2.4, 2.58, 4.9, 5.08]) { const up = y === 0.18 || y === 2.58 || y === 5.08; if (up) quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], "steel", st, x1 - x0, z1 - z0); else quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], "steel", by(st, 0.7), x1 - x0, z1 - z0); }
  }

  /** The surf ridge: a length of the metal roof that came down in one piece. Its laps run the way you slide, and lie flat. */
  function fallenRoof(b) {
    thing();
    for (const F of sides(b)) {
      if (Math.abs(F.n[2]) > 0.9) {
        // the gable: sheeting gone, the truss inside it standing against the dark
        cover(F, "steel", by(C.beam, 0.32), 1);
        const top = F.poly.reduce((p, q) => (q[1] > p[1] ? q : p)), feet = F.poly.filter((q) => q !== top).map((q) => { const t = Math.max(0, -q[1] / (top[1] - q[1])); return [q[0] + (top[0] - q[0]) * t, 0]; }).sort((p, q) => p[0] - q[0]), h = top[1], mid = (k, y) => [feet[k][0] + (top[0] - feet[k][0]) * y / h, y];
        for (const q of feet) { const s = Math.sign(top[0] - q[0]); brace(F, q[0] + s * 0.14, 0, top[0] - s * 0.02, h - 0.18, 0.24, 0.035, "steel", C.beam); }
        strip(F, feet[0][0] + 0.2, 0.02, feet[1][0] - 0.2, 0.22, 0.03, "rust", C.rust);
        strip(F, top[0] - 0.07, 0.2, top[0] + 0.07, h - 0.3, 0.024, "steel", C.beam, { turn: true });
        for (const y of [h * 0.36, h * 0.66]) { const p = mid(0, y), q = mid(1, y); strip(F, p[0] + 0.15, y - 0.06, q[0] - 0.15, y + 0.06, 0.024, "steel", C.beam); brace(F, top[0], y - h * 0.3, p[0] + 0.2, y, 0.1, 0.02, "steel", C.beam); brace(F, top[0], y - h * 0.3, q[0] - 0.2, y, 0.1, 0.02, "steel", C.beam); }
        continue;
      }
      if (F.n[1] < 0.2) continue;
      cover(F, "roof", C.roof, 2, { tone: (i, j) => 0.88 + rnd(i, j, F.n[0]) * 0.2, turn: true });
      const P = F.poly, half = (F.b0 + F.b1) / 2, lo = P.filter((p) => p[1] < half).sort((p, q) => p[0] - q[0]), hi = P.filter((p) => p[1] >= half).sort((p, q) => p[0] - q[0]);
      if (lo.length !== 2 || hi.length !== 2) continue;
      const line = (t) => [[lo[0][0] + (hi[0][0] - lo[0][0]) * t, lo[0][1] + (hi[0][1] - lo[0][1]) * t], [lo[1][0] + (hi[1][0] - lo[1][0]) * t, lo[1][1] + (hi[1][1] - lo[1][1]) * t]];
      for (const t of [0.34, 0.56, 0.78]) { const [p, q] = line(t); brace(F, p[0], p[1], q[0], q[1], 0.05, 0.005, "steel", by(C.roof, 0.55)); }
      const [p, q] = line(0.985); brace(F, p[0], p[1], q[0], q[1], 0.28, 0.015, "steel", by(C.roof, 0.9));
      // two sheets that were replaced with whatever there was
      for (const [u, t] of F.n[0] > 0 ? [[0.3, 0.45]] : [[0.62, 0.42]]) { const A = line(t), B = line(t + 0.2), at2 = (L, k) => [L[0][0] + (L[1][0] - L[0][0]) * k, L[0][1] + (L[1][1] - L[0][1]) * k]; const Q = [at2(A, u), at2(A, u + 0.07), at2(B, u + 0.07), at2(B, u)]; fix(F, Q, 0.004, "rust", C.rust, FLAT); }
    }
  }

  /** Ride panels: the old corridor's glazed tile. Pieces have come off, but nothing stands out to catch a hand. */
  function corridor(b) {
    thing();
    for (const F of sides(b)) {
      if (F.role === "top") { cover(F, "slabedge", C.broken, 1); continue; }
      cover(F, "tiles", C.teal, 1, { tone: (i, j) => 0.93 + rnd(i, j, F.c) * 0.1 });
      if (F.w < 1.5) continue;
      strip(F, F.a0, 2.02, F.a1, 2.22, 0.003, "tiles", C.cream, FLAT); strip(F, F.a0, F.b0, F.a1, F.b0 + 0.2, 0.01, "concrete", by(C.stone, 0.8));
      for (let i = 0; i < F.w / 2; i++) { const a = F.a0 + 1 + i * 2; if (rnd(i, F.c, 71) > 0.55) for (let k = 0; k < 4; k++) { const w = 0.127 * (2 + Math.floor(rnd(i, k, 72) * 5)), h = 0.141 * (1 + Math.floor(rnd(i, k, 73) * 4)), x = a + (rnd(i, k, 74) - 0.5) * 1.0, y = 0.3 + rnd(i, 1, 75) * 2.8 + k * 0.2; if (y + h < F.b1) strip(F, x, y, x + w, y + h, 0.002 + k * 0.0004, "concrete", by(C.concrete, 0.85), FLAT); } }
      ragged(F, F.a0, F.a1, F.b1, -1, 0.3, F.c);
    }
  }

  /** Slopes: floor slabs lying where they fell, on what they fell on. */
  function fallenSlab(b) {
    thing();
    for (const F of sides(b)) {
      if (F.role === "top") {
        cover(F, "concrete", C.ramp, 1, { tone: (i, j) => 0.9 + rnd(i, Math.floor(j / 2), F.c) * 0.14 });
        if (!F.rect) continue;
        const flat = F.n[1] > 0.999, along = !flat || F.h > F.w;
        if (along) for (let y = F.b0 + 2; y < F.b1 - 0.5; y += 2) strip(F, F.a0, y - 0.012, F.a1, y + 0.012, 0.002, "concrete", C.crack, FLAT); else for (let a = F.a0 + 2; a < F.a1 - 0.5; a += 2) strip(F, a - 0.012, F.b0, a + 0.012, F.b1, 0.002, "concrete", C.crack, FLAT);
        ragged(F, F.b0, F.b1, F.a0, 1, 0.42, F.c + 1, true); ragged(F, F.b0, F.b1, F.a1, -1, 0.42, F.c + 3, true);
        if (F.h > 3) { crack(F, F.a0 + F.w * 0.3, F.b0 + F.h * 0.35, 0.9, 3); crack(F, F.a0 + F.w * 0.7, F.b0 + F.h * 0.7, 3.6, 2.4); }
        continue;
      }
      if (F.role === "under") { cover(F, "slabedge", C.broken, 2); continue; }
      cover(F, "slabedge", by(C.broken, 0.9), 1.2, { tone: (i, j) => 0.85 + rnd(i, j, F.c) * 0.3 });
      // the slab itself, along the top of the heap it lies on, with its bars showing at the break
      let e = null; for (let i = 0; i < F.poly.length; i++) { const p = F.poly[i], q = F.poly[(i + 1) % F.poly.length]; if (Math.abs(p[0] - q[0]) > 0.4 && p[1] + q[1] > F.b0 + F.b1 - 1e-6 && (!e || p[1] + q[1] > e[0][1] + e[1][1])) e = [p, q]; }
      if (!e || F.h < 0.4) continue;
      const [p, q] = e[0][0] < e[1][0] ? e : [e[1], e[0]], T0 = 0.42, dx = q[0] - p[0], yAt = (a) => p[1] + (q[1] - p[1]) * (a - p[0]) / dx;
      const band = cut([[p[0], p[1] - T0], [q[0], q[1] - T0], [q[0], q[1]], [p[0], p[1]]], 1, 0.0, 1);
      if (band.length > 2) fix(F, band, 0.03, "concrete", C.stone);
      for (let a = p[0] + 0.5, i = 0; a < q[0] - 0.3; a += 0.6, i++) { const y = yAt(a) - T0 * 0.55; if (y > 0.15 && rnd(i, F.c, 81) > 0.5) { strip(F, a, y - 0.02, a + 0.04, y + 0.02, 0, "rust", C.bar, RIDE); if (rnd(i, F.c, 82) > 0.6) brace(F, a, y, a + 0.12, y - 0.34, 0.026, 0, "rust", C.bar, RIDE); } }
    }
  }
  /** Banks: the drainage channel's curve, poured in one piece. Shaded round, so eight flats read as the arc they stand for. */
  function banks(list) {
    thing();
    const B0 = S.concrete ? S.concrete.pos.length / 3 : 0;
    for (const b of list) for (const F of sides(b)) cover(F, "concrete", C.ramp, F.role === "under" || F.n[1] > 0.9995 ? 1.5 : 1);
    finish();
    const B = S.concrete, sum = new Map(), key = (i) => Math.round(B.pos[i * 3] * 50) + "," + Math.round(B.pos[i * 3 + 1] * 50) + "," + Math.round(B.pos[i * 3 + 2] * 50), n0 = B.nor.slice(B0 * 3);
    const N = (i) => [n0[(i - B0) * 3], n0[(i - B0) * 3 + 1], n0[(i - B0) * 3 + 2]];
    for (let i = B0; i < B.pos.length / 3; i++) { const k = key(i); if (sum.has(k)) sum.get(k).push(N(i)); else sum.set(k, [N(i)]); }
    for (let i = B0; i < B.pos.length / 3; i++) {
      const n = N(i), s = [0, 0, 0];
      for (const m of sum.get(key(i))) if (dot(m, n) > 0.86) { s[0] += m[0]; s[1] += m[1]; s[2] += m[2]; }
      const u = unit(s); B.nor[i * 3] = u[0]; B.nor[i * 3 + 1] = u[1]; B.nor[i * 3 + 2] = u[2];
    }
  }

  /** Crates about 1.25 m a side, stacked to fill the brush: the survivors' stores, some still under tarpaulin. */
  function crates(b) {
    thing();
    const covered = Math.max(b.max[0] - b.min[0], b.max[2] - b.min[2]) < 3 && rnd(b.min[0], b.min[2], 91) > 0.72;
    for (const F of sides(b)) {
      const top = F.role !== "side", na = mods(F.w, 1.3), nb = mods(F.h, 1.25), sa = F.w / na, sb = F.h / nb, w = 0.11, d = top ? 0.01 : 0.03;
      if (covered && F.role !== "under") {
        // sheeted over and roped down, all but a hand's breadth at the bottom
        cover(F, "planks", C.wood, 1.25);
        strip(F, F.a0 - (top ? 0 : 0.02), F.b0 + (top ? 0 : 0.22), F.a1 + (top ? 0 : 0.02), F.b1, top ? 0.006 : 0.02, "steel", C.tarp);
        for (let i = 0; i < 2; i++) { const a = F.a0 + F.w * (0.28 + i * 0.44); strip(F, a - 0.018, F.b0, a + 0.018, F.b1, top ? 0.01 : 0.032, "planks", C.rope); }
        if (!top) for (let i = 0; i < 5; i++) { const a = F.a0 + F.w * (i + 0.5) / 5; fix(F, [[a - 0.06, F.b0 + 0.24], [a + 0.05, F.b0 + 0.24], [a + 0.02, F.b1 - 0.1]], 0.022, "steel", by(C.tarp, 0.72), FLAT); }
        continue;
      }
      cover(F, "planks", C.wood, 1.25, { tone: (i, j) => 0.86 + rnd(i, j, F.c) * 0.28 });
      for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) {
        const x = F.a0 + i * sa, y = F.b0 + j * sb, g = 0.012, x0 = x + g, x1 = x + sa - g, y0 = y + g, y1 = y + sb - g, tone = by(C.batten, 0.88 + rnd(i, j, F.c + 1) * 0.24);
        if (!F.seen(x + sa / 2, y + sb / 2)) continue;
        if (i) strip(F, x - g, y, x + g, y + sb, 0.004, "planks", C.void, FLAT); if (j) strip(F, x, y - g, x + sa, y + g, 0.004, "planks", C.void, FLAT);
        frame(F, x0, y0, x1, y1, w, d, "planks", tone, !top);
        if (top) continue;
        const kind = rnd(i, j, F.c * 1.7);
        if (kind < 0.55) brace(F, x0 + w, kind < 0.28 ? y0 + w : y1 - w, x1 - w, kind < 0.28 ? y1 - w : y0 + w, 0.1, d * 0.8, "planks", by(tone, 0.92));
        else if (kind < 0.8) strip(F, x0 + w, (y0 + y1) / 2 - 0.05, x1 - w, (y0 + y1) / 2 + 0.05, d * 0.8, "planks", by(tone, 0.92));
        else { strip(F, x0 + 0.34, y0 + 0.42, x0 + 0.42, y1 - 0.4, 0.003, "planks", C.stencil, FLAT); fix(F, [[x0 + 0.28, y1 - 0.42], [x0 + 0.48, y1 - 0.42], [x0 + 0.38, y1 - 0.28]], 0.003, "planks", C.stencil, FLAT); strip(F, x0 + 0.6, y0 + 0.46, x1 - 0.24, y0 + 0.54, 0.003, "planks", C.stencil, FLAT); }
        for (const [cx, cy] of [[x0, y0], [x1 - 0.1, y0], [x0, y1 - 0.1], [x1 - 0.1, y1 - 0.1]]) strip(F, cx, cy, cx + 0.1, cy + 0.1, 0, "rust", C.rust, RIDE);
      }
    }
  }

  /* ---------------------------------------------------------------
     Which brush is which
     --------------------------------------------------------------- */
  const dress = (b) => { lay(b); finish(); };
  function lay(b) {
    const w = b.max[0] - b.min[0], h = b.max[1] - b.min[1], d = b.max[2] - b.min[2], thin = Math.min(w, d), long = Math.max(w, d);
    switch (b.kind) {
      case "crate": return crates(b);
      case "block": return long > 13 ? plant(b) : firstFloor(b);
      case "wall": return h > 15 ? facade(b) : partition(b);
      case "trim": return h > 15 || thin > 2 ? pier(b) : h > 5 ? column(b) : balustrade(b);
      case "core": return liftCore(b);
      case "shaft": return shaftWall(b);
      case "canopy": return balcony(b);
      case "surf": return fallenRoof(b);
      case "slope": return fallenSlab(b);
      case "ride": return corridor(b);
      case "bridge": return gallery(b);
      case "halo": return ring(b);
      case "kite": return hanging(b);
      default: return partition(b);
    }
  }
  /** Turn what was laid `q` quarters and add it to the pile, each thing in this copy's own shade. */
  function stamp(q) {
    const tone = variants.map((paints, i) => { const k = 0.93 + hash(i * 3.7 + q * 19.1) * 0.14, warm = (hash(i * 1.9 + q * 7.3) - 0.5) * 0.06, p = paints ? paints[q % paints.length] : [1, 1, 1]; return [p[0] * k * (1 + warm), p[1] * k, p[2] * k * (1 - warm)]; });
    const cs = [1, 0, -1, 0][q], sn = [0, 1, 0, -1][q];
    for (const m in S) {
      const s = S[m], o = (out[m] = out[m] || []), n = s.obj.length, r = { pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), uv: new Float32Array(s.uv), col: new Float32Array(n * 3) };
      for (let i = 0; i < n; i++) {
        const k = i * 3, t = tone[s.obj[i]];
        for (const a of ["pos", "nor"]) { const x = s[a][k], z = s[a][k + 2]; r[a][k] = x * cs - z * sn; r[a][k + 1] = s[a][k + 1]; r[a][k + 2] = x * sn + z * cs; }
        for (let c = 0; c < 3; c++) r.col[k + c] = s.col[k + c] * t[c];
      }
      o.push(r);
    }
  }

  // map.js lays the floor, then one quarter turned four ways, then the Core with its ramp turned four ways, then the lid
  const first = W.brushes.findIndex((b) => b.kind === "core"), per = (first - 1) / 4, core = W.brushes.slice(first).filter((b) => b.kind !== "clip");
  begin();
  noting = true;
  const quarter = W.brushes.slice(1, 1 + per);
  for (const b of quarter) if (b.kind !== "pad" && b.kind !== "floor" && b.kind !== "bank" && b.kind !== "clip") dress(b);
  banks(quarter.filter((b) => b.kind === "bank"));
  dress(core.find((b) => b.kind === "slope"));
  noting = false;
  patches = laid;
  for (let q = 0; q < 4; q++) stamp(q);
  begin();
  for (const b of core) if (b.kind === "core") dress(b);
  stamp(0);

  const buckets = {};
  let triangles = 0;
  for (const m in out) {
    const B = (buckets[m] = {});
    for (const [a] of [["pos"], ["nor"], ["uv"], ["col"]]) { const L = out[m].map((r) => r[a]), A = new Float32Array(L.reduce((t, x) => t + x.length, 0)); let i = 0; for (const x of L) { A.set(x, i); i += x.length; } B[a] = A; }
    triangles += B.pos.length / 9;
  }
  return { buckets, triangles };
}
