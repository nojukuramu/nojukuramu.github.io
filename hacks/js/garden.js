/* garden.js — where the plants stand. plants.js draws them.
 *
 * Pure arithmetic over map.js's brushes: no three.js, so tools/validate.js can
 * grow the same garden in Node and check every plant in it. How damp each spot
 * is (its distance from the stream, the pools and the main) decides what lives
 * there; a fixed seed makes it the same garden for everybody.
 *
 * Nothing is put down on trust. Each plant is placed as the very corners its
 * cards will have, and those are tried against the brushes: a root needs ground
 * under it, a patch needs its whole self on one face, a vine needs a slab behind
 * its root, and no leaf may be inside anything, counting the four centimetres
 * structures.js may stand its relief off a face. What does not fit is tried
 * smaller, and then left out. */

import { mulberry32 } from "./util.js";
import { HALF, POOLS, STREAM, TORRENT, wetAt, streamAt, perchWet } from "./map.js";

export const AW = 2048, AH = 1024;
/** Taller than this and somebody could be noticed, or not, behind it: drawn on every quality tier. */
export const TALL = 0.3;
const cell = (x, y, w, h) => [x / AW, 1 - (y + h) / AH, w / AW, h / AH];
export const CELL = {
  lush: cell(0, 2, 512, 510), dry: cell(514, 2, 508, 510), reed: cell(1026, 2, 508, 510), weed: cell(1536, 2, 512, 510),
  ivy: cell(2, 514, 508, 508), vineA: cell(570, 514, 146, 508), vineB: cell(800, 514, 200, 508), shrub: cell(1026, 514, 508, 508),
  fern: cell(1538, 516, 508, 250), moss: cell(1538, 770, 250, 252), litter: cell(1796, 770, 250, 252),
  leaf: [cell(512, 512, 56, 56), cell(512, 568, 56, 56), cell(512, 624, 56, 56)]
};
/** A tuft's three cards: where a point (u -0.5..0.5, v 0..1) of card k is, before it is turned and scaled. plants.js draws exactly this. */
export function tuftPoint(k, u, v) {
  const a = k * Math.PI / 3 + 0.2, c = Math.cos(a), s = Math.sin(a), out = (k % 2 ? 1 : -1) * (0.05 + v * v * 0.2);
  return [c * u - s * out, v, s * u + c * out];
}
const TUFT = [0, 1, 2].flatMap((k) => [-0.5, 0.5].flatMap((u) => [0.3, 0.5, 0.75, 1].map((v) => tuftPoint(k, u, v))));
const RELIEF = 0.045;      // how far structures.js may stand off a brush, and a little

const G = 512, C = HALF * 2 / G, DG = 128;
const inBrush = (b, x, y, z, e) => { const p = b.planes; for (let k = 0; k < b.np; k++) if (p[k * 4] * x + p[k * 4 + 1] * y + p[k * 4 + 2] * z > p[k * 4 + 3] + e) return false; return true; };
function plan(W) {
  const solid = new Uint8Array(G * G), keep = new Uint8Array(G * G);
  const cellOf = (v) => Math.max(0, Math.min(G - 1, Math.floor((v + HALF) / C)));
  const mark = (a, x0, z0, x1, z1, test) => { for (let j = cellOf(z0); j <= cellOf(z1); j++) for (let i = cellOf(x0); i <= cellOf(x1); i++) if (!test || test((i + 0.5) * C - HALF, (j + 0.5) * C - HALF)) a[j * G + i] = 1; };
  // a box fills its bounds: most brushes are one, and need no asking point by point
  const square = (b) => { if (b.np !== 6) return false; for (let k = 0; k < 6; k++) if (Math.max(Math.abs(b.planes[k * 4]), Math.abs(b.planes[k * 4 + 1]), Math.abs(b.planes[k * 4 + 2])) < 0.9999) return false; return true; };
  // moving things need clear ground: nothing grows close to what you slide, surf, ride or jump on, or where you appear
  const CLEAR = { pad: 1.3, surf: 0.7, ride: 1.2, bank: 0.7, slope: 0.5 };
  for (const b of W.brushes) {
    if (b.kind === "floor" || b.kind === "clip" || b.min[1] > 0.3) continue;
    mark(solid, b.min[0], b.min[2], b.max[0], b.max[2], square(b) ? null : (x, z) => inBrush(b, x, Math.max(0.1, b.min[1] + 0.01), z, 0));
    const c = CLEAR[b.kind];
    if (c) mark(keep, b.min[0] - c, b.min[2] - c, b.max[0] + c, b.max[2] + c);
  }
  for (const s of W.spawns) mark(keep, s.x - 1.1, s.z - 1.1, s.x + 1.1, s.z + 1.1);
  mark(keep, TORRENT.drain[0] - 1.6, TORRENT.drain[1] - 1.6, TORRENT.drain[0] + 1.6, TORRENT.drain[1] + 1.6);      // the grate
  const at = (a, x, z) => a[cellOf(z) * G + cellOf(x)] === 1;
  // brushes by four-metre square: what is near a point, without asking all of them
  const near = Array.from({ length: 1156 }, () => []), sq = (v) => Math.max(0, Math.min(33, Math.floor((v + HALF) / 4) + 1));
  for (const b of W.brushes) {
    if (b.kind === "clip" || b.kind === "floor") continue;
    for (let j = sq(b.min[2] - 0.1); j <= sq(b.max[2] + 0.1); j++) for (let i = sq(b.min[0] - 0.1); i <= sq(b.max[0] + 0.1); i++) near[j * 34 + i].push(b);
  }
  /** Is a point inside something, or within `e` of it? `not` is left out of it. */
  const full = (x, y, z, e, not) => {
    e = e || 0;
    if (y < e) return true;
    for (const b of near[sq(z) * 34 + sq(x)]) if (b !== not && x > b.min[0] - e && x < b.max[0] + e && y > b.min[1] - e && y < b.max[1] + e && z > b.min[2] - e && z < b.max[2] + e && inBrush(b, x, y, z, e)) return true;
    return false;
  };
  // how damp the air and the ground are: 1 at the water, a third of that five metres off, nothing across the hall
  const wet = [];
  for (const p of POOLS) for (let q = 0, x = p.x, z = p.z; q < 4; q++) { wet.push([x, z, Math.min(p.rx, p.rz)]); const t = x; x = -z; z = t; }
  for (const p of STREAM) wet.push(p);
  wet.push([TORRENT.perch.x, TORRENT.perch.z, 5], [TORRENT.chute.x1 + 6, TORRENT.chute.z, 4]);
  const damp = new Float32Array(DG * DG);
  for (let j = 0; j < DG; j++) for (let i = 0; i < DG; i++) { let d = 99; const x = i + 0.5 - HALF, z = j + 0.5 - HALF; for (const w of wet) d = Math.min(d, Math.hypot(x - w[0], z - w[1]) - w[2]); damp[j * DG + i] = Math.exp(-Math.max(0, d) / 4.5); }
  const dc = (v) => Math.max(0, Math.min(DG - 1, Math.floor(v + HALF)));
  return { solid: (x, z) => at(solid, x, z), keep: (x, z) => at(keep, x, z), full, damp: (x, z) => damp[dc(z) * DG + dc(x)] };
}

/* What the outer walls' faces really look like, off structures.js's own triangles: how far each quarter-metre
   square stands off the wall, and where a window is open on a room, which ivy must leave to be seen. */
function facades(buckets) {
  const NU = 512, NY = 72, off = new Float32Array(4 * NU * NY), room = new Uint8Array(4 * NU * NY), face = 62;
  for (const m in buckets) {
    const p = buckets[m].pos;
    for (let i = 0; i < p.length; i += 9) for (const k of [0, 2]) {
      const c = p[i + k], a = Math.abs(c), d = face - a;
      if (d < 0.0005 || d > 0.08 || Math.abs(p[i + 3 + k] - c) > 0.002 || Math.abs(p[i + 6 + k] - c) > 0.002) continue;
      const j = 2 - k, side = k + (c > 0 ? 1 : 0), u0 = Math.min(p[i + j], p[i + 3 + j], p[i + 6 + j]), u1 = Math.max(p[i + j], p[i + 3 + j], p[i + 6 + j]), y0 = Math.min(p[i + 1], p[i + 4], p[i + 7]), y1 = Math.max(p[i + 1], p[i + 4], p[i + 7]);
      for (let y = Math.max(0, Math.floor(y0 * 4)); y <= Math.min(NY - 1, Math.floor(y1 * 4 - 0.01)); y++) for (let u = Math.max(0, Math.floor((u0 + 64) * 4)); u <= Math.min(NU - 1, Math.floor((u1 + 64) * 4 - 0.01)); u++) {
        const o = (side * NY + y) * NU + u;
        if (off[o] < d) off[o] = d;
        if (m === "room") room[o] = 1;
      }
    }
  }
  /** How far out ivy must lie to clear everything under it here; -1 where it may not. */
  return (n, x, y, z, r) => {
    const k = Math.abs(n[0]) > 0.5 ? 0 : 2, c = k ? z : x, side = k + (c > 0 ? 1 : 0), u = k ? x : z;
    let d = 0;
    for (let i = Math.max(0, Math.floor((y - r) * 4)); i <= Math.min(NY - 1, Math.floor((y + r) * 4)); i++) for (let j = Math.floor((u - r + 64) * 4); j <= Math.floor((u + r + 64) * 4); j++) {
      const o = (side * NY + i) * NU + j;
      if (room[o]) return -1;
      if (off[o] > d) d = off[o];
    }
    return d;
  };
}

/** The whole garden: lists of instances by shape and by quarter of the map. `hang` lists [x, y, z, length] for vines
    from things overhead; `buckets` is what structures.js built, for the ivy to lie on. */
export function grow(W, hang, buckets) {
  const rnd = mulberry32(60417), A = plan(W), out = { tuft: [[], [], [], []], patch: [[], [], [], []], vine: [[], [], [], []] };
  const relief = buckets ? facades(buckets) : () => 0.04;
  const r = (a, b) => a + rnd() * (b - a), clamp = (v) => Math.max(0, Math.min(1, v));
  // 0..1: where growth has caught on, in stands a few metres across with clear ground between
  const stand = (x, z) => clamp(0.5 + 0.75 * Math.sin(x * 0.42 + Math.sin(z * 0.31) * 2) * Math.sin(z * 0.37 + Math.sin(x * 0.27 + 1) * 2) + 0.18 * Math.sin(x * 1.7 + z * 1.1));
  // a green for the wet, a straw for the dry, and everything between; never two alike
  const tint = (green) => { const l = r(0.55, 0.86), g = clamp(green + r(-0.2, 0.2)); return [l * (1.12 - 0.3 * g), l * (0.98 - 0.02 * g), l * (0.82 + 0.1 * g)]; };
  /** An instance from its three axes (already scaled) and its origin. */
  const put = (kind, X, Y, Zz, x, y, z, c, t, look, tall, extra) =>
    out[kind][(x > 0 ? 1 : 0) + (z > 0 ? 2 : 0)].push(Object.assign({ m: [X[0], X[1], X[2], 0, Y[0], Y[1], Y[2], 0, Zz[0], Zz[1], Zz[2], 0, x, y, z, 1], c, tint: t, look, tall: tall ? 1 : 0, o: rnd() }, extra));

  /** Something that stands: w wide, h high, rooted at x, y, z. */
  function plant(x, y, z, c, w, h, green, far) {
    if (!A.full(x, y - 0.015, z) || A.full(x, y + 0.03, z)) return false;
    for (let go = 0; go < 3; go++, w *= 0.74) {
      const a = r(0, 6.283), cs = Math.cos(a) * w, sn = Math.sin(a) * w;
      // the floor's own top is no obstacle, so what is low is asked just above the relief
      if (TUFT.some((p) => A.full(x + cs * p[0] + sn * p[2], Math.max(y + 0.05, y + p[1] * h), z - sn * p[0] + cs * p[2], RELIEF))) continue;
      put("tuft", [cs, 0, -sn], [0, h, 0], [sn, 0, cs], x, y - 0.008, z, c, tint(green), [h * 0.28, r(0, 6.283), far || (h > TALL ? 400 : 28 + h * 120), h], h > TALL);
      return true;
    }
    return false;
  }
  /** Something that lies on the ground, or on a ramp that climbs along x at `tilt`: all of it on the one surface, or smaller, or not at all. */
  function lay(x, y, z, c, size, far, tilt, wide) {
    const ct = Math.cos(tilt || 0), st = Math.sin(tilt || 0), n = [-st, ct, 0], along = [ct, st, 0], leaf = c === CELL.litter;
    let sx = size, sz = wide || size * r(0.8, 1.2);
    for (let go = 0; go < 3; go++, sx *= 0.72, sz *= 0.72) {
      // turned freely on the flat; on a ramp's narrow edge it lies along it
      const a = wide ? 0 : r(0, 6.283), ca = Math.cos(a), sa = Math.sin(a);
      const X = [along[0] * ca * sx, along[1] * ca * sx, sa * sx], Y = [along[0] * sa * sz, along[1] * sa * sz, -ca * sz];
      let ok = true;
      for (let i = 0; i < 9 && ok; i++) {
        const u = (i % 3 - 1) / 2, v = (Math.floor(i / 3) - 1) / 2, px = x + X[0] * u + Y[0] * v, py = y + X[1] * u + Y[1] * v, pz = z + X[2] * u + Y[2] * v;
        ok = A.full(px - n[0] * 0.015, py - n[1] * 0.015, pz) && !A.full(px + n[0] * 0.06, py + n[1] * 0.06, pz, RELIEF);
        if (ok && leaf && y < 0.1) ok = wetAt(px, pz) <= 0;
      }
      if (!ok) continue;
      const t = c === CELL.moss ? tint(1).map((v) => v * 1.1) : tint(0.8), up = leaf ? r(0.008, 0.013) : r(0.009, 0.012), dome = 0.006;
      put("patch", X, Y, [n[0] * dome, n[1] * dome, 0], x + n[0] * up, y + n[1] * up, z, c, t, [0, 0, far, c === CELL.moss ? -2 : 0], false, { litter: leaf });
      return true;
    }
    return false;
  }

  /* the water's edge: a coarse look for shores first, then closely where there is one */
  for (let cz = -HALF; cz < HALF; cz += 1.5) for (let cx = -HALF; cx < HALF; cx += 1.5) {
    if (wetAt(cx + 0.75, cz + 0.75) <= -0.98) continue;
    for (let k = 0; k < 54; k++) {
      const x = cx + rnd() * 1.5, z = cz + rnd() * 1.5, lush = stand(x * 1.25 + 9, z * 1.25);
      if (rnd() > lush * 1.6 + 0.06 || A.solid(x, z) || A.keep(x, z)) continue;
      const w = wetAt(x, z);
      if (w < -0.9 || w > 0.3) continue;
      const near = 1 - clamp(Math.abs(w + 0.12) / 0.75);
      if (w > 0.02) {
        // in the shallows only reeds, out of the current, in stands with gaps you can see and walk through
        if (lush > 0.72 && w < 0.26 && rnd() < 0.05 && streamAt(x, z)[0] < 0.1) plant(x, 0, z, CELL.reed, r(0.42, 0.58), r(0.5, 0.78), 0.75);
      } else if (rnd() < near * lush * 1.15) {
        const h = r(0.13, 0.3) * (0.55 + 0.45 * lush);
        plant(x, 0, z, CELL.lush, r(1.15, 1.7) * h + 0.08, h, 0.45 + 0.5 * near);
      } else if (lush > 0.6 && rnd() < 0.014 * near) plant(x, 0, z, CELL.weed, r(0.3, 0.42), r(0.3, 0.43), 0.8);
      else if (rnd() < 0.055 * near) lay(x, 0, z, CELL.moss, r(0.5, 1.2), 45);
    }
  }
  /* the feet of walls: green where the water is near, nearly bare where it is not; and what the wind leaves in corners */
  for (let j = 1; j < G - 1; j++) for (let i = 1; i < G - 1; i++) {
    const x = (i + 0.5) * C - HALF, z = (j + 0.5) * C - HALF;
    if (A.solid(x, z)) continue;
    const a = A.solid(x - C, z), b = A.solid(x + C, z), c = A.solid(x, z - C), d = A.solid(x, z + C);
    if (!(a || b || c || d) || A.keep(x, z) || wetAt(x, z) > 0) continue;
    const m = A.damp(x, z), g = stand(x, z) * (0.16 + 0.95 * m), corner = (a || b) && (c || d);
    // out from the wall by half its own width, so that it leans on the wall and does not grow through it
    const dx = a ? 1 : b ? -1 : 0, dz = c ? 1 : d ? -1 : 0;
    const foot = (cellAt, w, h, green) => { const o = w * 0.56 + 0.05 - C / 2; plant(x + dx * o + (dx ? r(0, 0.05) : r(-0.12, 0.12)), 0, z + dz * o + (dz ? r(0, 0.05) : r(-0.12, 0.12)), cellAt, w, h, green); };
    if (corner) {
      if (m > 0.2 && rnd() < 0.7) foot(rnd() < 0.5 ? CELL.shrub : CELL.weed, r(0.4, 0.55), r(0.34, 0.45), 0.35 + 0.4 * m);
      if (rnd() < 0.8) for (let k = 0; k < 5; k++) { const s = r(0.5, 1.0), o = s * 0.62; lay(x + dx * (o + r(0, 0.3)), 0, z + dz * (o + r(0, 0.3)), CELL.litter, s, 60); }
    }
    if (rnd() < g * 0.6) { const h = r(0.09, 0.27) * (0.6 + 0.5 * m); foot(rnd() < m + 0.1 ? CELL.lush : CELL.dry, h * 1.2 + 0.05, h, 0.15 + 0.6 * m); }
    else if (m > 0.25 && rnd() < g * 0.12) foot(rnd() < 0.3 ? CELL.fern : CELL.weed, r(0.3, 0.44), r(0.2, 0.36), 0.3 + 0.5 * m);
    if (m > 0.3 && rnd() < 0.13 * m) { const s = r(0.4, 1.0); lay(x + dx * s * 0.6, 0, z + dz * s * 0.6, CELL.moss, s, 50); }
  }
  /* the joints of the slabs: pioneers, ankle high at most, thinning out away from the water */
  for (let line = -HALF + 4; line < HALF; line += 4) for (let s = -HALF + 1; s < HALF - 1; s += 0.17) for (const flip of [0, 1]) {
    const x = flip ? s : line, z = flip ? line : s, m = A.damp(x, z);
    if (m < 0.05 && rnd() > 0.2) continue;
    const g = stand(x * 1.4 + 4, z * 1.4 - 7) * (0.06 + 0.9 * m);
    if (rnd() > g - 0.1 || A.solid(x, z) || A.keep(x, z) || wetAt(x, z) > 0) continue;
    const h = r(0.035, 0.11);
    plant(x + (flip ? 0 : r(-0.03, 0.03)), 0, z + (flip ? r(-0.03, 0.03) : 0), rnd() < 0.25 + m ? CELL.lush : CELL.dry, h * 1.7 + 0.03, h, 0.2 + 0.6 * m);
  }

  /* ivy: up out of damp corners, and down from the broken tops of the outer walls, in a few big colonies */
  const clearOf = (x, y, z) => {
    // the sector letters stay readable, the main keeps its rust and the culvert its mouth (all as painted by render.js and torrent.js)
    for (let q = 0, X = x, Zz = z; q < 4; q++) {
      if (Math.abs(X - 24) < 5.6 && Zz > 61 && y > 2.4 && y < 12.6) return false;
      if (Math.abs(Zz - 14) < 5.6 && X > 61 && y > 4.4 && y < 14.6) return false;
      const t = X; X = Zz; Zz = -t;
    }
    const T = TORRENT;
    // the pipe itself runs a hand off these two walls: nothing may be between them
    if (Math.abs(y - T.mouth[1] - 0.6) < 1.75 && ((z > 61 && x > 12) || (x > 61 && z > 45))) return false;
    if (Math.hypot(x - T.mouth[0], z - T.mouth[2]) < 3.6 && y > 6) return false;
    return !(Math.hypot(x - T.drain[0], z - T.drain[1]) < 2.4 && y < 3.6);
  };
  function leafOn(f, ux, uz, x, y, z, size, top, outer) {
    if (!clearOf(x, y, z)) return false;
    const n = f.n, flip = rnd() < 0.5 ? -1 : 1;
    for (let go = 0; go < 3; go++, size *= 0.78) {
      const a = r(-0.3, 0.3), ca = Math.cos(a) * size, sa = Math.sin(a) * size, off = outer ? relief(n, x, y, z, size * 0.6) : 0.04;
      if (off < 0) continue;
      let ok = true;
      for (let i = 0; i < 9 && ok; i++) {
        const u = (i % 3 - 1) / 2, v = (Math.floor(i / 3) - 1) / 2, s = u * ca - v * sa, Y = y + u * sa + v * ca, X = x + ux * s, Zz = z + uz * s;
        ok = Y < top && Y > 0.02 && A.full(X - n[0] * 0.03, Y, Zz - n[2] * 0.03) && !A.full(X + n[0] * 0.1, Y, Zz + n[2] * 0.1, RELIEF);
      }
      if (!ok) continue;
      // its rim lies on whatever the wall stands out by just here, its middle a hand's breadth proud of that
      const d = off + r(0.004, 0.012);
      put("patch", [ux * ca * flip, sa * flip, uz * ca * flip], [-ux * sa, ca, -uz * sa], [n[0] * 0.035, 0, n[2] * 0.035], x + n[0] * d, y, z + n[2] * d, CELL.ivy, tint(0.75), [0.02, r(0, 6.283), 400, 0], false);
      return true;
    }
    return false;
  }
  for (const b of W.brushes) {
    if (!(b.kind === "wall" || b.kind === "block" || b.kind === "core")) continue;
    const outer = b.max[1] > 17 && b.kind === "wall";
    for (const f of b.faces) {
      if (Math.abs(f.n[1]) > 0.05) continue;
      const vs = f.idx.map((i) => b.verts[i]), ux = -f.n[2], uz = f.n[0];
      const us = vs.map((v) => v[0] * ux + v[2] * uz), u0 = Math.min(...us), u1 = Math.max(...us), y1 = Math.max(...vs.map((v) => v[1])), y0 = Math.min(...vs.map((v) => v[1]));
      const c = f.n[0] * vs[0][0] + f.n[2] * vs[0][2], cx = f.n[0] * c, cz = f.n[2] * c;
      const top = outer ? y1 - 0.06 : y1 - 0.4, inner = Math.abs(c) < 62.5;
      if (outer && !inner) continue;
      const dampAt = (u) => A.damp(cx + ux * u + f.n[0], cz + uz * u + f.n[2]);
      const colony = (mid, wide, high, down) => {
        // it starts where the wall comes out of whatever stands against it, be that the floor or the top of the perch
        let foot = y0;
        if (!down) while (foot < top - 1 && A.full(cx + ux * mid + f.n[0] * 0.3, foot + 0.1, cz + uz * mid + f.n[2] * 0.3)) foot += 0.5;
        const step = 0.7;
        for (let u = mid - wide / 2; u <= mid + wide / 2; u += step) {
          // a colony is ragged: a few runners go far, the rest stay close to where it started
          const e = 1 - Math.abs((u - mid) / (wide / 2 + 0.01)) ** 1.5, reach = high * e * (rnd() < 0.25 ? r(0.9, 1.35) : r(0.4, 0.85));
          for (let h = 0; h < reach; h += step) {
            const k = h / Math.max(reach, 0.1);
            if (rnd() < 0.04 + k * 0.4) continue;
            const U = u + r(-0.25, 0.25), size = r(1.1, 1.7) * (1 - k * 0.35);
            // a runner that meets something it cannot cross ends there: nothing grows on from the far side of a pipe
            const held = leafOn(f, ux, uz, cx + ux * U, (down ? y1 - 0.1 - size * 0.6 - h : foot + 0.05 + size * 0.6 + h) + r(0, 0.15) * (down ? -1 : 1), cz + uz * U, size, top, outer);
            if (!held && h > 0) break;
          }
        }
      };
      if (outer) {
        for (let u = u0 + r(3, 14); u < u1; u += r(14, 30)) colony(u, r(5, 11), r(3, 9), true);
        for (let u = u0 + r(0, 3); u < u1; u += r(4, 9)) { const m = dampAt(u); if (rnd() < m * 1.6) colony(u, r(4, 9), 3 + 8 * m * r(0.6, 1.1), false); }
      } else for (let u = u0 + r(0, 2.5); u < u1; u += r(3, 7)) { const m = dampAt(u); if (y0 < 0.1 && u1 - u0 > 0.9 && rnd() < m * 1.25) colony(u, Math.min(u1 - u0, r(2, 5.5)), y1 * r(0.6, 1.1), false); }
    }
    /* and along the tops of the outer walls, against the sky, dry grass and the odd shrub, in runs */
    if (outer) {
      const lx = b.max[0] - b.min[0], lz = b.max[2] - b.min[2], alongX = lx > lz, inner = alongX ? (b.min[2] > 0 ? b.min[2] : b.max[2]) : (b.min[0] > 0 ? b.min[0] : b.max[0]), back = Math.sign(inner);
      for (let s = 0.3; s < Math.max(lx, lz); s += r(0.16, 0.6)) {
        const along = (alongX ? b.min[0] : b.min[2]) + s, o = inner + back * r(0.1, 0.6), x = alongX ? along : o, z = alongX ? o : along;
        if (stand(x * 0.8, z * 0.8 + 20) < 0.55) continue;
        const bush = rnd() < 0.05, h = bush ? r(0.7, 1.4) : r(0.2, 0.55);
        plant(x, b.max[1], z, bush ? CELL.shrub : rnd() < 0.7 ? CELL.dry : CELL.lush, h * 1.15, h, bush ? 0.55 : 0.25, 400);
      }
    }
  }
  /* vines: over the sides of whatever hangs in the air, below its lip and well above anybody's head. The root is
     against the slab's face, outside its relief; the rest hangs free, clear of columns, decks and ramps */
  function trail(x, y, z, nx, nz, h, own, free) {
    for (let go = 0; go < 3; go++, h *= 0.7) {
      const w = r(0.32, 0.6) * (1 - go * 0.2), deep = 0.13;
      let ok = true;
      for (const s of [-0.5, 0.5]) for (const o of [0, 1]) for (let t = 0; t < 1.01 && ok; t += 0.125) ok = !A.full(x - nz * w * s + nx * deep * o, y - h * t, z + nx * w * s + nz * deep * o, RELIEF + 0.1 * t, own);
      if (!ok) continue;
      put("vine", [nz * w, 0, -nx * w], [0, h, 0], [nx * deep, 0, nz * deep], x, y, z, rnd() < 0.5 ? CELL.vineA : CELL.vineB, tint(0.75), [h * 0.05, r(0, 6.283), 400, -1], true, { z0: 0, free });
      return;
    }
  }
  for (const b of W.brushes) {
    if (!["canopy", "bridge", "halo", "kite"].includes(b.kind) || b.max[1] - b.min[1] > 0.9 || b.min[1] < 5) continue;
    for (const f of b.faces) {
      if (Math.abs(f.n[1]) > 0.05) continue;
      const vs = f.idx.map((i) => b.verts[i]), a = vs[0], e = vs.find((v) => Math.abs(v[0] - a[0]) + Math.abs(v[2] - a[2]) > 0.3);
      if (!e) continue;
      const L = Math.hypot(e[0] - a[0], e[2] - a[2]), dx = (e[0] - a[0]) / L, dz = (e[2] - a[2]) / L, y = b.max[1] - 0.13, n = f.n;
      for (let s = r(0.3, 0.6); s < L - 0.3; s += r(0.16, 0.4)) {
        const x = a[0] + dx * s + n[0] * RELIEF, z = a[2] + dz * s + n[2] * RELIEF, g = stand(x * 1.6 + b.max[1], z * 1.6) + (b.kind === "bridge" ? 0.5 * A.damp(x, z) - 0.35 : b.kind === "halo" ? 0.05 : 0);
        if (g < 0.55) continue;
        const h = Math.min(r(0.7, 2.4) * (0.2 + g), y - 4.2);
        // nothing in front of a face: not on a ramp beside it, not on a deck under it
        if ([0.4, 1.2, 2.4].some((k) => A.full(x + n[0] * 0.3, y - h * 0.5 - k, z + n[2] * 0.3))) continue;
        trail(x, y, z, n[0], n[2], h, b, false);
      }
    }
  }
  // and from anything else overhead that whoever built it says will bear them
  for (const p of hang || []) { const h = p[3] || r(1.5, 4), a = p[0] * 9 + p[2] * 7; if (p[1] - h > 20) trail(p[0], p[1], p[2], Math.sin(a), Math.cos(a), h, null, true); }

  /* round the burst main it is always wet: ferns and moss about the basin, down both sides of the chute, and at the drain */
  const B = TORRENT.perch, H = TORRENT.chute, slope = Math.atan2(H.y0 - H.y1, H.x0 - H.x1);
  for (let k = 0; k < 2600; k++) {
    const x = r(H.x0 + 0.4, 61.8), z = r(52, 61.8), w = perchWet(x, z);
    if (w > 0.12 || A.full(x, B.y + 0.2, z)) continue;
    if (!(perchWet(x + (B.x - x) * 0.22, z + (B.z - z) * 0.22) > 0)) continue;
    const wall = Math.max(x, z) > 60.4;
    if (rnd() < 0.07) lay(x, B.y, z, CELL.moss, r(0.5, 1.3), 70);
    else if (w > 0) continue;
    else if (rnd() < (wall ? 0.09 : 0.012)) plant(x, B.y, z, CELL.fern, r(0.55, 0.8), r(0.28, 0.4), 0.8);
    else if (rnd() < (wall ? 0.4 : 0.14)) { const h = r(0.08, 0.24); plant(x, B.y, z, CELL.lush, h * 1.4 + 0.06, h, 0.85); }
  }
  // beside the chute: a fringe that starts under the water's own edge and keeps to the slab
  for (let x = H.x1 + 0.6; x < H.x0 - 0.4; x += 0.5) for (const s of [-1, 1]) {
    if (rnd() < 0.12) continue;
    const wide = s > 0 ? r(0.3, 0.42) : r(0.4, 0.75), edge = H.z + s * (H.hw - 0.08), z = edge + s * wide / 2, y = (x - H.x1) / (H.x0 - H.x1) * H.y0;
    lay(x, y, z, CELL.moss, r(0.6, 0.95), 70, slope, wide);
  }
  for (const [cx, cz, R] of [[STREAM[0][0], STREAM[0][1], 2.2], [TORRENT.drain[0], TORRENT.drain[1] + 0.9, 2.8]]) for (let k = 0; k < 90; k++) {
    const x = cx + r(-R, R), z = cz + r(-R, R), w = wetAt(x, z);
    if (w > 0 || w < -0.95 || Math.abs(z) > 61.8 || A.solid(x, z) || A.keep(x, z)) continue;
    if (rnd() < 0.3) plant(x, 0, z, CELL.fern, r(0.5, 0.75), r(0.25, 0.38), 0.8); else if (rnd() < 0.4) lay(x, 0, z, CELL.moss, r(0.5, 1), 70);
  }
  return out;
}
