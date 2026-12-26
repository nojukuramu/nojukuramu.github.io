/* brush.js — the world as convex brushes standing on a hillside, and a box swept through both.
 *
 * Lifted from Hacks (hacks/js/brush.js): Quake III's CM_TraceThroughBrush with the axial and edge bevels,
 * which is the one question Source's movement code asks of a level. Upgraded for a continent:
 *   - the world changes while you are in it: chunks bring their brushes and take them away, and a stone
 *     wall somebody casts is a brush for as long as it stands, so brushes are added and removed;
 *   - there is ground. A heightfield is not convex, so it is traced on its own terms — the middle of the
 *     box's foot against the hill, walked in steps and closed in on by halving — and the nearer of the two
 *     answers wins. Feet sink a hand's breadth into a steep bank rather than standing on their own corner,
 *     which on a round hill is what looks right.
 * The hack worker's export of the map is gone; nothing here needs it.
 *
 * Pure: no three.js, no DOM. */

export const EPS = 0.001;             // Quake's DIST_EPSILON, in metres

/* ---------------------------------------------------------------
   Building brushes
   --------------------------------------------------------------- */
function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function norm(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }

/**
 * A brush from its corners and faces. Faces are lists of vertex indices;
 * their winding does not matter — each is turned to face away from the
 * brush's centre, which is always right for a convex solid.
 * `props` travel with the brush: kind (floor, wall, surf, climb, pad …),
 * and for a jump pad its push.
 */
export function makeBrush(verts, faces, props) {
  const c = [0, 0, 0];
  for (const v of verts) { c[0] += v[0]; c[1] += v[1]; c[2] += v[2]; }
  c[0] /= verts.length; c[1] /= verts.length; c[2] /= verts.length;
  const planes = [], outFaces = [];
  for (const f0 of faces) {
    let f = f0.slice();
    // Newell's normal: robust for any planar polygon, whatever its first corner
    let n = [0, 0, 0];
    for (let i = 0; i < f.length; i++) {
      const a = verts[f[i]], b = verts[f[(i + 1) % f.length]];
      n[0] += (a[1] - b[1]) * (a[2] + b[2]);
      n[1] += (a[2] - b[2]) * (a[0] + b[0]);
      n[2] += (a[0] - b[0]) * (a[1] + b[1]);
    }
    n = norm(n);
    const fc = [0, 0, 0];
    for (const i of f) { fc[0] += verts[i][0]; fc[1] += verts[i][1]; fc[2] += verts[i][2]; }
    fc[0] /= f.length; fc[1] /= f.length; fc[2] /= f.length;
    if (dot(n, sub(fc, c)) < 0) { n = [-n[0], -n[1], -n[2]]; f = f.reverse(); }
    planes.push([n[0], n[1], n[2], dot(n, verts[f[0]])]);
    outFaces.push({ idx: f, n });
  }
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const v of verts) for (let k = 0; k < 3; k++) { if (v[k] < min[k]) min[k] = v[k]; if (v[k] > max[k]) max[k] = v[k]; }
  // Axial bevels: without them a box sweeping past a slanted edge is stopped
  // by the edge's plane pushed out into empty air.
  const axial = [[1, 0, 0, max[0]], [-1, 0, 0, -min[0]], [0, 1, 0, max[1]], [0, -1, 0, -min[1]], [0, 0, 1, max[2]], [0, 0, -1, -min[2]]];
  for (const a of axial) if (!planes.some((p) => p[0] * a[0] + p[1] * a[1] + p[2] * a[2] > 0.9999)) planes.push(a);
  // Edge bevels, as q3map's AddBrushBevels adds them: for every slanted edge, each plane through it
  // that is square to an axis and has the whole brush behind it. A box and a convex solid are apart
  // exactly when one of the faces, an axis, or an edge-cross-axis plane separates them, so with these
  // the pushed-out planes are exact. Without them a plane pushed out past a slanted edge reaches into
  // the air beyond it, and where two pieces of a curve meet — the banks — a body sliding along one was
  // stopped dead by the end face of the next, which it was nowhere near.
  for (const f of outFaces) {
    for (let i = 0; i < f.idx.length; i++) {
      const a = verts[f.idx[i]], e = norm(sub(verts[f.idx[(i + 1) % f.idx.length]], a));
      if (Math.abs(e[0]) > 0.9999 || Math.abs(e[1]) > 0.9999 || Math.abs(e[2]) > 0.9999) continue;
      for (let k = 0; k < 3; k++) for (const s of [1, -1]) {
        const ax = [0, 0, 0]; ax[k] = s;
        let n = [e[1] * ax[2] - e[2] * ax[1], e[2] * ax[0] - e[0] * ax[2], e[0] * ax[1] - e[1] * ax[0]];
        const l = Math.hypot(n[0], n[1], n[2]);
        if (l < 0.5) continue;
        n = [n[0] / l, n[1] / l, n[2] / l];
        if (planes.some((p) => p[0] * n[0] + p[1] * n[1] + p[2] * n[2] > 0.9999)) continue;
        const d = dot(n, a);
        if (verts.every((v) => dot(n, v) - d < 0.01)) planes.push([n[0], n[1], n[2], d]);
      }
    }
  }
  const P = new Float64Array(planes.length * 4);
  planes.forEach((p, i) => P.set(p, i * 4));
  return Object.assign({ kind: "wall" }, props || {}, { planes: P, np: planes.length, min, max, verts, faces: outFaces });
}

/** An axis-aligned box. */
export function box(x0, y0, z0, x1, y1, z1, props) {
  const a = [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)], b = [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)];
  const v = [
    [a[0], a[1], a[2]], [b[0], a[1], a[2]], [b[0], a[1], b[2]], [a[0], a[1], b[2]],
    [a[0], b[1], a[2]], [b[0], b[1], a[2]], [b[0], b[1], b[2]], [a[0], b[1], b[2]]
  ];
  return makeBrush(v, [[0, 1, 2, 3], [4, 7, 6, 5], [0, 4, 5, 1], [3, 2, 6, 7], [0, 3, 7, 4], [1, 5, 6, 2]], props);
}

/**
 * A convex polygon extruded along an axis. `pts` are [u, v] pairs:
 *   axis "y": u = x, v = z   (a floor plan, extruded upwards from a0 to a1)
 *   axis "x": u = z, v = y   (a cross-section, extruded along x)
 *   axis "z": u = x, v = y   (a cross-section, extruded along z)
 * Ramps, surf ramps, wedges and walls at an angle are all this.
 */
export function prism(pts, axis, a0, a1, props) {
  const at = (u, v, a) => axis === "y" ? [u, a, v] : axis === "x" ? [a, v, u] : [u, v, a];
  const n = pts.length, verts = [];
  for (const p of pts) verts.push(at(p[0], p[1], a0));
  for (const p of pts) verts.push(at(p[0], p[1], a1));
  const faces = [[...Array(n).keys()], [...Array(n).keys()].map((i) => i + n)];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; faces.push([i, j, j + n, i + n]); }
  return makeBrush(verts, faces, props);
}

/** Move a brush (a copy) by a rotation of quarter turns about the vertical axis through the origin, then an offset. */
export function turned(b, quarter, dx, dz) {
  const q = ((quarter % 4) + 4) % 4;
  const rot = (v) => {
    let x = v[0], z = v[2];
    for (let i = 0; i < q; i++) { const t = x; x = -z; z = t; }
    return [x + (dx || 0), v[1], z + (dz || 0)];
  };
  const props = {};
  for (const k in b) if (!["planes", "np", "min", "max", "verts", "faces"].includes(k)) props[k] = b[k];
  if (props.push) { let x = props.push[0], z = props.push[2]; for (let i = 0; i < q; i++) { const t = x; x = -z; z = t; } props.push = [x, props.push[1], z]; }
  return makeBrush(b.verts.map(rot), b.faces.map((f) => f.idx), props);
}

/* ---------------------------------------------------------------
   A world: brushes in a coarse grid, on a ground
   --------------------------------------------------------------- */
const CELL = 8, SPAN = 4096;
const each = (b, fn) => { for (let cx = Math.floor(b.min[0] / CELL); cx <= Math.floor(b.max[0] / CELL); cx++) for (let cz = Math.floor(b.min[2] / CELL); cz <= Math.floor(b.max[2] / CELL); cz++) fn(cx * SPAN + cz); };

/** height(x, z) is the ground; every body, spell and arrow uses the same one the hills are drawn from. */
export function makeWorld(height) {
  const W = { grid: new Map(), stamp: 0, height, count: 0 };
  W.add = (b) => { b.seen = 0; each(b, (k) => { let l = W.grid.get(k); if (!l) W.grid.set(k, (l = [])); l.push(b); }); W.count++; if (W.stir) W.stir(b); return b; };
  W.remove = (b) => { each(b, (k) => { const l = W.grid.get(k); if (!l) return; const i = l.indexOf(b); if (i >= 0) { l[i] = l[l.length - 1]; l.pop(); } if (!l.length) W.grid.delete(k); }); W.count--; if (W.stir) W.stir(b); };   // W.stir: ways.js, which has to look again
  W.trace = (sx, sy, sz, ex, ey, ez, hx, hy, hz, tr) => trace(W, sx, sy, sz, ex, ey, ez, hx, hy, hz, tr);
  return W;
}

export function newTrace() {
  return { fraction: 1, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, startsolid: false, allsolid: false, brush: null };
}

/**
 * Sweep a box with half-extents (hx, hy, hz), centred at (sx, sy, sz), to
 * (ex, ey, ez). A ray is a box with no extent. Writes into `tr` and returns
 * it: fraction of the way it got, where its centre stopped, the normal of
 * what it hit, and whether it started (or stayed) inside something.
 */
export function trace(W, sx, sy, sz, ex, ey, ez, hx, hy, hz, tr) {
  tr = tr || newTrace();
  tr.fraction = 1; tr.startsolid = false; tr.allsolid = false; tr.brush = null;
  tr.nx = 0; tr.ny = 0; tr.nz = 0;
  const bx0 = Math.min(sx, ex) - hx - EPS, bx1 = Math.max(sx, ex) + hx + EPS;
  const by0 = Math.min(sy, ey) - hy - EPS, by1 = Math.max(sy, ey) + hy + EPS;
  const bz0 = Math.min(sz, ez) - hz - EPS, bz1 = Math.max(sz, ez) + hz + EPS;
  const cx0 = Math.floor(bx0 / CELL), cx1 = Math.floor(bx1 / CELL), cz0 = Math.floor(bz0 / CELL), cz1 = Math.floor(bz1 / CELL);
  const stamp = ++W.stamp;
  const test = (b) => {
    if (b.seen === stamp) return;
    b.seen = stamp;
    if (b.nonsolid || b.max[0] < bx0 || b.min[0] > bx1 || b.max[1] < by0 || b.min[1] > by1 || b.max[2] < bz0 || b.min[2] > bz1) return;
    clip(b, sx, sy, sz, ex, ey, ez, hx, hy, hz, tr);
  };
  const cellAt = (cx, cz) => { const l = W.grid.get(cx * SPAN + cz); if (l) for (let i = 0; i < l.length; i++) test(l[i]); };
  if ((cx1 - cx0 + 1) * (cz1 - cz0 + 1) > 24 && hx < 1) {
    // a long ray: only the cells along the line, not the rectangle round it
    const n = Math.ceil(Math.hypot(ex - sx, ez - sz) / (CELL * 0.5)), done = new Set();
    for (let i = 0; i <= n; i++) {
      const x = sx + (ex - sx) * i / n, z = sz + (ez - sz) * i / n;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const cx = Math.floor(x / CELL) + a, cz = Math.floor(z / CELL) + b, k = cx * SPAN + cz; if (!done.has(k)) { done.add(k); cellAt(cx, cz); } }
      if (tr.fraction < i / n) break;
    }
  } else for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) cellAt(cx, cz);
  if (W.feel && W.mounts) for (const b of W.mounts) test(b);   // a giant, to whoever is allowed to climb it (giants.js)
  if (W.height) ground(W, sx, sy - hy, sz, ex, ey - hy, ez, tr);
  if (tr.allsolid) tr.fraction = 0;
  const f = tr.fraction;
  tr.x = sx + (ex - sx) * f; tr.y = sy + (ey - sy) * f; tr.z = sz + (ez - sz) * f;
  return tr;
}

/* The hill. `sy` and `ey` are the foot of the box. A foot a little under the grass is standing on it — hills
   are round and boxes are not — and only one well under it is inside the ground. */
const SUNK = 0.35;
function ground(W, sx, sy, sz, ex, ey, ez, tr) {
  const H = W.height, f0 = sy - H(sx, sz), f1 = ey - H(ex, ez);
  if (f0 < -SUNK) { tr.startsolid = true; if (f1 < -SUNK && f1 <= f0 + 0.001) tr.allsolid = true; return; }
  if (f0 <= EPS) { if (f1 < f0 - 1e-7) hit(W, sx, sz, 0, tr); return; }
  const flat = Math.hypot(ex - sx, ez - sz), n = Math.max(1, Math.ceil(flat / 1.5));
  let a = 0, fa = f0;
  for (let i = 1; i <= n; i++) {
    const t = i / n, f = i === n ? f1 : sy + (ey - sy) * t - H(sx + (ex - sx) * t, sz + (ez - sz) * t);
    if (f < EPS) {
      let lo = a, hi = t, fl = fa, fh = f;
      for (let k = 0; k < 7; k++) { let m = lo + (hi - lo) * (fl / (fl - fh)); m = Math.min(hi - (hi - lo) * 0.02, Math.max(lo + (hi - lo) * 0.02, m)); const v = sy + (ey - sy) * m - H(sx + (ex - sx) * m, sz + (ez - sz) * m); if (v < EPS) { hi = m; fh = v; } else { lo = m; fl = v; } }
      if (lo < tr.fraction) hit(W, sx + (ex - sx) * lo, sz + (ez - sz) * lo, lo, tr);
      return;
    }
    a = t; fa = f;
    if (a > tr.fraction) return;
  }
}
export const GROUND = { kind: "ground" };
function hit(W, x, z, at, tr) {
  if (at >= tr.fraction) return;
  const H = W.height, d = 0.5, nx = H(x - d, z) - H(x + d, z), nz = H(x, z - d) - H(x, z + d), l = Math.hypot(nx, 2 * d, nz);
  tr.fraction = at; tr.nx = nx / l; tr.ny = 2 * d / l; tr.nz = nz / l; tr.brush = GROUND;
}

function clip(b, sx, sy, sz, ex, ey, ez, hx, hy, hz, tr) {
  let enter = -1, leave = 1, hit = -1, getout = false, startout = false;
  const P = b.planes;
  for (let i = 0; i < b.np; i++) {
    const o = i * 4, nx = P[o], ny = P[o + 1], nz = P[o + 2];
    const d = P[o + 3] + (nx < 0 ? -nx : nx) * hx + (ny < 0 ? -ny : ny) * hy + (nz < 0 ? -nz : nz) * hz;
    const d1 = nx * sx + ny * sy + nz * sz - d;
    const d2 = nx * ex + ny * ey + nz * ez - d;
    if (d2 > 0) getout = true;
    if (d1 > 0) startout = true;
    // wholly in front of this face: the sweep never enters the brush
    if (d1 > 0 && (d2 >= EPS || d2 >= d1)) return;
    if (d1 <= 0 && d2 <= 0) continue;
    if (d1 > d2) {
      let f = (d1 - EPS) / (d1 - d2);
      if (f < 0) f = 0;
      if (f > enter) { enter = f; hit = i; }
    } else {
      let f = (d1 + EPS) / (d1 - d2);
      if (f > 1) f = 1;
      if (f < leave) leave = f;
    }
  }
  if (!startout) {
    // Started inside. Moving out again is allowed, so a box that ends up
    // wedged by a rounding error can always walk free.
    tr.startsolid = true;
    if (!getout) { tr.allsolid = true; tr.fraction = 0; tr.brush = b; }
    return;
  }
  if (enter < leave && enter > -1 && enter < tr.fraction) {
    tr.fraction = enter < 0 ? 0 : enter;
    tr.brush = b;
    tr.nx = P[hit * 4]; tr.ny = P[hit * 4 + 1]; tr.nz = P[hit * 4 + 2];
  }
}

/** Is a box at this centre inside anything? */
export function solidAt(W, x, y, z, hx, hy, hz, tr) {
  tr = trace(W, x, y, z, x, y, z, hx, hy, hz, tr);
  return tr.startsolid;
}

/** A ray: the same sweep with no extent. */
export function ray(W, sx, sy, sz, ex, ey, ez, tr) {
  return trace(W, sx, sy, sz, ex, ey, ez, 0, 0, 0, tr);
}
