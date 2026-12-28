/* build.js — what people put up: houses, walls, mills, halls, ruins, and the six places the Blades stand.
 *
 * Every building is written as boxes and roofs into one buffer per place and dressed in the same scans as the hills
 * (surfaces.js), in its realm's colours. Beside each shape goes the brush you bump into, so what you see is what you
 * can climb: a roof is a roof in a chase. What a place is for travels with it — where the smith stands, which wall
 * the guild's board hangs on, where the lamps are — and people.js and life.js fill those in. */

import { rgb, Geo, shade, mixc, flowing } from "../mesh.js"; import * as W from "../marks.js";
import { L } from "../surfaces.js";
import { prism, makeWorld, newTrace, solidAt } from "./brush.js";
import { REALMS } from "./places.js";
import { height, roadLines, byRoad, bridgeApron } from "./geo.js";
import { mulberry, hashStr, TAU, smooth } from "../util.js";
import { SIGILS } from "../magic/signs.js"; import { FAC, facsOf, strokesOf as penOf } from "../facilities.js";
import { CITY } from "./cities.js";
import { district, crowd, board } from "./cities.js";
import { VISTA } from "./vista.js";
import { buildDen } from "./dens.js"; import { ground } from "./arena.js"; import { buildShack } from "./shacks.js"; import { SCHOOL } from "./academies.js";

export const STONE = 0x9c948a, DARK = 0x6f6a68, WARM = 0xffcf7a;

/* Geo for places: a city is a third of a million vertices, all of them only turned and moved, so the sums are written out and
 * they go straight into the arrays the card will want. Round things are made by Geo itself, on the side, and copied over. */
const side = new Geo();
class Quick extends Geo {
  constructor() { super(); this.count = this.ni = 0; this.cap = this.icap = 0; this.p = this.n = this.c = this.a = new Float32Array(0); this.i = new Uint32Array(0); }
  get empty() { return !this.ni; }
  at(m) { this.m = m; this.e = m ? m.elements : null; return this; }
  room() { this.cap = Math.max(1024, this.cap * 2); for (const k of ["p", "n", "c", "a"]) { const o = new Float32Array(this.cap * 3); o.set(this[k]); this[k] = o; } if (this.uv) { const o = new Float32Array(this.cap * 2); o.set(this.uv); this.uv = o; } }
  more() { this.icap = Math.max(1536, this.icap * 2); const o = new Uint32Array(this.icap); o.set(this.i); this.i = o; }
  v(x, y, z, nx, ny, nz, c) {
    const e = this.e; if (e) { const X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13]; z = e[2] * x + e[6] * y + e[10] * z + e[14]; x = X; y = Y; const A = e[0] * nx + e[4] * ny + e[8] * nz, B = e[1] * nx + e[5] * ny + e[9] * nz; nz = e[2] * nx + e[6] * ny + e[10] * nz; nx = A; ny = B; }
    if (this.count >= this.cap) this.room(); const k = this.count++, i = k * 3, p = this.p, n = this.n, q = this.c, a = this.a; p[i] = x; p[i + 1] = y; p[i + 2] = z; n[i] = nx; n[i + 1] = ny; n[i + 2] = nz; q[i] = c[0]; q[i + 1] = c[1]; q[i + 2] = c[2]; a[i] = this.glow; a[i + 1] = this.shine; a[i + 2] = this.lay; return k;
  }
  tri(a, b, c) { if (this.ni + 3 > this.icap) this.more(); const o = this.i; o[this.ni++] = a; o[this.ni++] = b; o[this.ni++] = c; return this; }
  quad(a, b, c, d, col, n) {
    col = tint(col); let x, y, z; if (n) { x = n[0]; y = n[1]; z = n[2]; } else { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; x = uy * vz - uz * vy; y = uz * vx - ux * vz; z = ux * vy - uy * vx; const l = Math.sqrt(x * x + y * y + z * z) || 1; x /= l; y /= l; z /= l; }
    const i = this.v(a[0], a[1], a[2], x, y, z, col); this.v(b[0], b[1], b[2], x, y, z, col); this.v(c[0], c[1], c[2], x, y, z, col); this.v(d[0], d[1], d[2], x, y, z, col); return this.tri(i, i + 1, i + 2).tri(i, i + 2, i + 3);
  }
  face(q, col) { col = tint(col); const a = q[0], b = q[1], c = q[2], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.sqrt(x * x + y * y + z * z) || 1; x /= l; y /= l; z /= l; const k = this.count; for (const p of q) this.v(p[0], p[1], p[2], x, y, z, col); for (let i = 1; i < q.length - 1; i++) this.tri(k, k + i, k + i + 1); return this; }
  /** Let Geo make it, unturned, and take it from there. */
  take(k, A) {
    const s = side; s.p.length = s.n.length = s.c.length = s.a.length = s.i.length = 0; s.uv = null; s.m = null; s.glow = this.glow; s.shine = this.shine; s.lay = this.lay; Geo.prototype[k].apply(s, A); const b = this.count, n = s.p.length / 3, lay = this.lay;
    if (s.uv && !this.uv) this.uv = new Float32Array(this.cap * 2); for (let i = 0; i < n; i++) { const j = i * 3; this.lay = s.a[j + 2]; this.v(s.p[j], s.p[j + 1], s.p[j + 2], s.n[j], s.n[j + 1], s.n[j + 2], [s.c[j], s.c[j + 1], s.c[j + 2]]); if (s.uv) { this.uv[(b + i) * 2] = s.uv[i * 2]; this.uv[(b + i) * 2 + 1] = s.uv[i * 2 + 1]; } } this.lay = lay; for (let i = 0; i < s.i.length; i += 3) this.tri(b + s.i[i], b + s.i[i + 1], b + s.i[i + 2]); return this;
  }
  loft(...a) { return this.take("loft", a); } tube(...a) { return this.take("tube", a); } ball(...a) { return this.take("ball", a); } card(...a) { return this.take("card", a); } hang(...a) { return this.take("hang", a); }
  /** The same shape Geo.build gives, without a copy through plain arrays. */
  build() { const g = new BufferGeometry(), n = this.count, A = (k, a, s) => g.setAttribute(k, new BufferAttribute(a.slice(0, n * s), s)); A("position", this.p, 3); A("normal", this.n, 3); A("color", this.c, 3); A("aux", this.a, 3); if (this.uv) A("luv", this.uv, 2); g.setIndex(new BufferAttribute(n < 65536 ? Uint16Array.from(this.i.subarray(0, this.ni)) : this.i.slice(0, this.ni), 1)); g.computeBoundingSphere(); return g; }
}
const tints = new Map(), tint = (c) => { if (typeof c !== "number") return rgb(c); let v = tints.get(c); if (!v) { if (tints.size > 4000) tints.clear(); tints.set(c, (v = rgb(c))); } return v; };
const SECTOR = 54;
/** The thing being built: shapes in `g`, brushes in `solids`, and what it is for. A big place is written in sectors, whichever
    one it is standing in (`parts`), so that what is behind you need not be drawn; `g` is always the one in hand. */
export class Site {
  constructor(p, H) {
    this.p = p; this.solids = []; this.spots = []; this.lamps = []; this.things = []; this.smokes = []; this.walks = { nodes: [], links: [] }; this.H = H || height; this.fires = []; this.R = REALMS[p.realm] || REALMS.hearth; this.T = THEME[p.realm] || THEME.hearth; this.x = this.y = this.z = this.a = 0;
    this.big = p.t === "city" || p.t === "town" || p.t === "academy"; this.map = new Map(); this.one = this.big ? null : new Quick(); this.here(p.x || 0, p.z || 0);
  }
  get g() { return this.one; }
  /** Write in the sector round a point, in the world's own coordinates. */
  here(x, z) { if (this.big) { const i = Math.floor(x / SECTOR), j = Math.floor(z / SECTOR), k = i * 8192 + j; let q = this.map.get(k); if (!q) { this.map.set(k, (q = new Quick())); q.sx = i; q.sz = j; } q.on(0).set(0); this.one = q; } return this.one.at(null); }
  /** Everything after this is written about here, turned. */
  go(x, z, a, y) { this.x = x; this.z = z; this.a = a || 0; this.y = y == null ? this.H(x, z) : y; this.here(x, z); this.g.place(x, this.y, z, this.a); return this; }
  // A bank can dip under a corner or midway along a wall.
  footing(hw, hd) {
    let low = 0;
    for (const side of [-1, 1]) {
      for (const t of [-1, 0, 1]) low = Math.min(low, this.H(...this.world(side * hw, t * hd)) - this.y);
      low = Math.min(low, this.H(...this.world(0, side * hd)) - this.y);
    }
    return low;
  }
  world(u, v) { const c = Math.cos(this.a), s = Math.sin(this.a); return [this.x + u * c + v * s, this.z - u * s + v * c]; }
  /** A turned box as a brush. Its planes are known, so they are written down rather than found (brush.js would search for bevels it cannot need). */
  solid(x0, y0, z0, x1, y1, z1, kind) {
    if (x0 > x1) [x0, x1] = [x1, x0]; if (z0 > z1) [z0, z1] = [z1, z0]; const c = Math.cos(this.a), s = Math.sin(this.a), q = [this.world(x0, z0), this.world(x1, z0), this.world(x1, z1), this.world(x0, z1)], X = q.map((v) => v[0]), Z = q.map((v) => v[1]), Y0 = this.y + y0, Y1 = this.y + y1, min = [Math.min(...X), Y0, Math.min(...Z)], max = [Math.max(...X), Y1, Math.max(...Z)], du = this.x * c - this.z * s, dv = this.x * s + this.z * c;
    this.solids.push({ kind: kind || "stone", planes: Float64Array.of(c, 0, -s, du + x1, -c, 0, s, -du - x0, s, 0, c, dv + z1, -s, 0, -c, -dv - z0, 0, 1, 0, Y1, 0, -1, 0, -Y0, 1, 0, 0, max[0], -1, 0, 0, -min[0], 0, 0, 1, max[2], 0, 0, -1, -min[2]), np: 10, min, max, verts: [], faces: [] }); return this;
  }
  /** Two roof slopes as one wedge you can run up. */
  ridge(x0, x1, z0, z1, y0, y1) { const c = Math.cos(this.a), s = Math.sin(this.a), W = (x, y, z) => [this.x + x * c + z * s, this.y + y, this.z - x * s + z * c], m = (z0 + z1) / 2; this.solids.push(makeWedge([W(x0, y0, z0), W(x1, y0, z0), W(x1, y0, z1), W(x0, y0, z1), W(x0, y1, m), W(x1, y1, m)])); return this; }
  box(x0, y0, z0, x1, y1, z1, col, layer, solid, t, skip) {
    this.g.on(layer || 0).box(x0, y0, z0, x1, y1, z1, col, t, skip);
    if (!solid) return this;
    const kind = solid === true ? (layer === L.planks ? "wood" : "stone") : solid;
    if (!t) return this.solid(x0, y0, z0, x1, y1, z1, kind);
    // Geo.box insets all four upper corners by t.
    const ring = (y, d) => [[x0 + d, y, z0 + d], [x1 - d, y, z0 + d], [x1 - d, y, z1 - d], [x0 + d, y, z1 - d]];
    return this.block([...ring(y0, 0), ...ring(y1, t)], kind);
  }
  block(corners, kind) {
    const verts = corners.map(([x, y, z]) => { const [u, v] = this.world(x, z); return [u, this.y + y, v]; });
    this.solids.push(makeBrush(verts, [[0,1,2,3], [4,5,6,7], [0,1,5,4], [1,2,6,5], [2,3,7,6], [3,0,4,7]], { kind }));
    return this;
  }
  // The gable fills the walls only. The roof beyond them is two thin boards.
  roof(x0, x1, z0, z1, y, peak, ox, oz, thick, closed) {
    if (closed) this.ridge(x0, x1, z0, z1, y, peak);
    const mid = (z0 + z1) / 2, edge = y - oz * (peak - y) / (mid - z0);
    for (const z of [z0 - oz, z1 + oz]) {
      const face = d => [[x0 - ox, edge - d, z], [x1 + ox, edge - d, z], [x1 + ox, peak - d, mid], [x0 - ox, peak - d, mid]];
      this.block([...face(thick), ...face(0)], "wood");
    }
  }
  spot(role, u, v, turn, more) { const [x, z] = this.world(u, v); this.spots.push(Object.assign({ role, x, z, y: Math.abs(this.H(x, z) - this.y) > 3 ? this.y : this.H(x, z), yaw: this.a + (turn || 0) }, more)); return this; }
  lamp(u, y, v, r) { const [x, z] = this.world(u, v); this.lamps.push({ x, y: this.y + y, z, r: r || 9 }); return this; }
  smoke(u, y, v) { const [x, z] = this.world(u, v); this.smokes.push({ x, y: this.y + y, z }); return this; }
  /** A place on the pavement, and a way between two of them. */
  node(x, z) { this.walks.nodes.push([x, this.H(x, z), z]); return this.walks.nodes.length - 1; }
  link(i, j) { if (i >= 0 && j >= 0 && i !== j) this.walks.links.push([i, j]); return this; }
  /** Take out the ways a wall or a stall has since been put across. */
  prune() {
    const C = 8, map = new Map(), key = (i, j) => i * 65536 + j; for (const b of this.solids) for (let i = Math.floor((b.min[0] - 0.3) / C); i <= Math.floor((b.max[0] + 0.3) / C); i++) for (let j = Math.floor((b.min[2] - 0.3) / C); j <= Math.floor((b.max[2] + 0.3) / C); j++) { const k = key(i, j), l = map.get(k); if (l) l.push(b); else map.set(k, [b]); }
    const hit = (x, y, z) => { const l = map.get(key(Math.floor(x / C), Math.floor(z / C))); if (l) for (const b of l) { if (y < b.min[1] || y > b.max[1]) continue; let k = 0; const p = b.planes; for (; k < b.np; k++) if (p[k * 4] * x + p[k * 4 + 1] * y + p[k * 4 + 2] * z - p[k * 4 + 3] > 0.3) break; if (k === b.np) return true; } return false; }, N = this.walks.nodes;
    this.walks.links = this.walks.links.filter(([a, b]) => { const A = N[a], B = N[b], n = Math.ceil(Math.hypot(B[0] - A[0], B[2] - A[2]) / 0.5); for (let i = 0; i <= n; i++) { const t = n ? i / n : 0; if (hit(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t + 1.3, A[2] + (B[2] - A[2]) * t)) return false; } return true; });
  }
  done() {
    if (!this.big) { this.one.at(null); this.prune(); return this; } this.parts = [];
    for (const g of this.map.values()) { if (g.empty) continue; g.at(null); this.parts.push({ g, x: (g.sx + 0.5) * SECTOR, z: (g.sz + 0.5) * SECTOR, r: SECTOR * 0.95 }); }
    this.prune(); // for anything that still wants it whole
    const parts = this.parts; let whole = null; Object.defineProperty(this, "g", { get() { if (whole) return whole; whole = new Quick(); for (const { g } of parts) { const b = whole.count; if (g.uv && !whole.uv) whole.uv = new Float32Array(whole.cap * 2); while (whole.cap < b + g.count) whole.room(); for (const k of ["p", "n", "c", "a"]) whole[k].set(g[k].subarray(0, g.count * 3), b * 3); if (g.uv) whole.uv.set(g.uv.subarray(0, g.count * 2), b * 2); whole.count += g.count; for (let i = 0; i < g.ni; i += 3) whole.tri(g.i[i] + b, g.i[i + 1] + b, g.i[i + 2] + b); } return whole; } });
    return this;
  }
}
/* What each realm builds with: walls to choose from, how much timber shows, how tall it goes. */
const THEME = {
  hearth: { walls: [0xf0e2c4, 0xe8cfa0, 0xe2b98a, 0xd9a58c, 0xf4ead6, 0xc9b48a], ground: 0.45, timber: 1, tall: [2, 4], roof: L.tiles, awn: [0xc8483c, 0xd8a03a, 0x5a9a58] }, tide: { walls: [0xe6ecea, 0xbfd8de, 0xf0cfb4, 0xe8b8a8, 0xf0e2a8, 0xbcd4c0], ground: 0.3, timber: 0.45, tall: [2, 4], roof: L.tiles, awn: [0x3f7fb8, 0xe07a5a, 0x5ab0a0], balcony: 0.4 },
  gale: { walls: [0xf3efe2, 0xe4e4ee, 0xd4deea, 0xf0e4cc, 0xe8d8d8], ground: 0.35, timber: 0.8, tall: [2, 3], roof: L.slate, awn: [0x6a7fb0, 0xe0b45a, 0x86c8b0], flags: 1 }, stone: { walls: [0xb8ad9c, 0xa89c8c, 0xc4b8a4, 0x9a9290, 0xb0a08a], ground: 1, timber: 0.25, tall: [2, 3], roof: L.slate, awn: [0x5d6672, 0xb8873c, 0x8a4a34], masonry: 1 },
  lumen: { walls: [0xfaf6ea, 0xf6efe0, 0xfffaf0, 0xf0e6d0], ground: 0.5, timber: 0.15, tall: [3, 4], roof: L.tiles, awn: [0xe0b45a, 0xf4ead2, 0x86a8d8], balcony: 0.25, turret: 0.3 }, dusk: { walls: [0xa9a2a8, 0x8a8290, 0x9a9484, 0x7a7484], ground: 0.2, timber: 1, tall: [1, 3], roof: L.slate, awn: [0x6a4a8a, 0x4a5a6a, 0x8a5a4a], lamps: 0.7 }
};
import { makeBrush } from "./brush.js";
const makeWedge = (v) => makeBrush(v, [[0, 1, 2, 3], [0, 1, 5, 4], [3, 2, 5, 4], [0, 3, 4], [1, 2, 5]], { kind: "wood" });

/* ---------------------------------------------------------------
   Parts
   --------------------------------------------------------------- */
export function gable(S, x0, x1, z0, z1, y, h, over, col, layer, wall) {
  const g = S.g, m = (z0 + z1) / 2, X0 = x0 - over, X1 = x1 + over, k = h / ((z1 - z0) / 2), Z0 = z0 - over, Z1 = z1 + over, yo = y - over * k, t = 0.16;
  g.on(layer); g.quad([X0, yo, Z1], [X1, yo, Z1], [X1, y + h, m], [X0, y + h, m], col); g.quad([X1, yo, Z0], [X0, yo, Z0], [X0, y + h, m], [X1, y + h, m], col);
  g.on(L.planks); const w = S.R.wood2; g.quad([X1, yo - t, Z1], [X0, yo - t, Z1], [X0, y + h - t, m], [X1, y + h - t, m], shade(w, 0.6)); g.quad([X0, yo - t, Z0], [X1, yo - t, Z0], [X1, y + h - t, m], [X0, y + h - t, m], shade(w, 0.6));
  for (const [x, s] of [[X1, 1], [X0, -1]]) { const q = (a, b, c, d) => (s > 0 ? g.quad(a, b, c, d, w) : g.quad(b, a, d, c, w)); q([x, yo - t - 0.05, Z1], [x, yo + 0.03, Z1], [x, y + h + 0.03, m], [x, y + h - t - 0.05, m]); q([x, yo + 0.03, Z0], [x, yo - t - 0.05, Z0], [x, y + h - t - 0.05, m], [x, y + h + 0.03, m]); }
  g.quad([X0, yo - t, Z1], [X1, yo - t, Z1], [X1, yo, Z1], [X0, yo, Z1], w); g.quad([X1, yo - t, Z0], [X0, yo - t, Z0], [X0, yo, Z0], [X1, yo, Z0], w);
  g.box(X0, y + h - 0.05, m - 0.13, X1, y + h + 0.12, m + 0.13, shade(col, 0.8));
  if (wall != null) { g.on(L.plaster); g.face([[x1, y, z1], [x1, y, z0], [x1, y + h, m]], wall); g.face([[x0, y, z0], [x0, y, z1], [x0, y + h, m]], wall); }
  S.roof(x0, x1, z0, z1, y, y + h, over, over, t, wall != null);
}
/* side: a wall given by its middle, which way it faces (0: +z, 1: +x, 2: -z, 3: -x) */
export function onWall(S, side, u, y, off, fn) { const g = S.g, m = g.m.clone(), a = side * Math.PI / 2; const keep = g.m; S.g.at(m.multiply(rot(a)).multiply(mov(u, y, off))); fn(g); S.g.at(keep); }
import { Matrix4, BufferGeometry, BufferAttribute } from "three";
export const rot = (a) => new Matrix4().makeRotationY(a), mov_ = 0; export const mov = (x, y, z) => new Matrix4().makeTranslation(x, y, z);
export function window_(S, side, u, y, off, w, h, shut) {
  onWall(S, side, u, y, off, (g) => {
    const wd = S.R.wood2; g.on(0).set(1.75); g.box(-w / 2, 0, -0.04, w / 2, h, 0.03, WARM); g.set(0).on(L.planks);
    g.box(-w / 2 - 0.08, -0.09, 0, w / 2 + 0.08, 0, 0.12, wd); g.box(-w / 2 - 0.08, h, 0, w / 2 + 0.08, h + 0.09, 0.09, wd); g.box(-w / 2 - 0.08, 0, 0, -w / 2, h, 0.09, wd); g.box(w / 2, 0, 0, w / 2 + 0.08, h, 0.09, wd); g.box(-0.025, 0, 0, 0.025, h, 0.06, wd); g.box(-w / 2, h * 0.55, 0, w / 2, h * 0.55 + 0.045, 0.06, wd);
    if (shut) { const c = shade(S.R.roof, 0.85); g.box(-w / 2 - 0.09 - w * 0.48, 0, 0, -w / 2 - 0.09, h, 0.05, c); g.box(w / 2 + 0.09, 0, 0, w / 2 + 0.09 + w * 0.48, h, 0.05, c); g.box(-w / 2, -0.28, 0.05, w / 2, -0.09, 0.27, shade(wd, 1.2)); for (let i = 0; i < 5; i++) g.on(0).ball(-w / 2 + 0.1 + i * (w - 0.2) / 4, -0.03, 0.17, 0.1, 0.1, 0.1, [0xff7d9c, 0xffe07a, 0xffffff, 0xc79bff, 0x6fbf52][(i * 3 + Math.round(u * 5) + 50) % 5], 5); }
  });
}
export function door(S, side, u, off, w, h, col) { onWall(S, side, u, 0, off, (g) => { const wd = S.R.wood2; g.on(L.planks); g.box(-w / 2, 0, -0.03, w / 2, h, 0.05, col || shade(wd, 1.35)); g.box(-w / 2 - 0.14, 0, 0, -w / 2, h + 0.14, 0.13, wd); g.box(w / 2, 0, 0, w / 2 + 0.14, h + 0.14, 0.13, wd); g.box(-w / 2, h, 0, w / 2, h + 0.14, 0.13, wd); g.on(0).set(0, 1).ball(w * 0.32, h * 0.48, 0.09, 0.05, 0.05, 0.05, 0xc9a24a, 5).set(0); g.on(L.rubble).box(-w / 2 - 0.2, -0.3, 0, w / 2 + 0.2, 0.08, 0.6, STONE); }); }

/** A house. It stands on a footing of field stone, its upper floor leans out over the street, and its beams show. */
export function house(S, x, z, a, w, d, floors, rnd, o) {
  o = o || {}; S.go(x, z, a); const g = S.g, R = S.R, wd = R.wood2, wall = shade(R.wall, 0.86 + rnd() * 0.18), roof = mixc(shade(R.roof, 0.8 + rnd() * 0.4), 0x8a7a60, rnd() * 0.22), hw = w / 2, hd = d / 2, fh = 2.75, poor = o.poor, dark = o.dead;
  const low = S.footing(hw + 0.12, hd + 0.12);
  S.box(-hw - 0.12, low - 0.5, -hd - 0.12, hw + 0.12, 0.62, hd + 0.12, STONE, L.rubble, true);
  let y = 0.62; const jut = floors > 1 && !poor ? 0.34 : 0;
  for (let f = 0; f < floors; f++) {
    const j = f ? jut : 0, X = hw + j, Z = hd + j, top = y + (f ? fh - 0.25 : fh - 0.5), ground = !f && o.stone; g.on(ground ? L.rubble : L.plaster).box(-X, y, -Z, X, top, Z, ground ? mixc(STONE, R.wall, 0.4) : wall, 0, "t");
    g.on(L.planks); const b = 0.17, e = 0.05;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(sx * X - b / 2 - e * (sx > 0 ? 0 : 1), y, sz * Z - b / 2 - e * (sz > 0 ? 0 : 1), sx * X + b / 2 + e * (sx > 0 ? 1 : 0), top, sz * Z + b / 2 + e * (sz > 0 ? 1 : 0), wd);
    if (!ground) { for (const yy of [y - 0.02, top - 0.18]) { g.box(-X, yy, Z - 0.02, X, yy + 0.18, Z + e, wd); g.box(-X, yy, -Z - e, X, yy + 0.18, -Z + 0.02, wd); g.box(X - 0.02, yy, -Z, X + e, yy + 0.18, Z, wd); g.box(-X - e, yy, -Z, -X + 0.02, yy + 0.18, Z, wd); }
      for (const side of [0, 2]) { const n = Math.max(2, Math.round(X * 2 / 1.7)); for (let i = 1; i < n; i++) { const u = -X + X * 2 * i / n; onWall(S, side, u, y, Z, (q) => { q.on(L.planks).box(-0.07, 0, -0.02, 0.07, top - y, e, wd); if ((i + f) % 2 === 0 && n > 2) { const L2 = X * 2 / n; q.quad([0.07, 0.1, e], [0.22, 0.1, e], [L2 - 0.06, top - y - 0.2, e], [L2 - 0.22, top - y - 0.2, e], wd); } }); } } }
    if (f) { g.on(L.planks); for (let i = 0; i <= 4; i++) { const u = -X + 0.2 + i * (X * 2 - 0.4) / 4; g.box(u - 0.07, y - 0.24, hd - 0.1, u + 0.07, y - 0.04, Z + 0.06, wd); } g.quad([-X, y, Z], [-X, y, hd - 0.05], [X, y, hd - 0.05], [X, y, Z], shade(wd, 0.6)); }
    y = top + (f < floors - 1 ? 0.22 : 0);
    if (f < floors - 1) g.on(L.planks).box(-hw - jut, top, -hd - jut, hw + jut, y, hd + jut, shade(wd, 0.9));
  }
  const J = jut, H = (hd + J) * (0.95 + rnd() * 0.3); gable(S, -hw - J, hw + J, -hd - J, hd + J, y, H, 0.42, dark ? shade(roof, 0.6) : roof, poor ? L.thatch : R.el === "e" || R.el === "a" || R.el === "d" ? L.slate : L.tiles, wall);
  const upper = 0.62 + fh - 0.5;
  S.solid(-hw, low - 0.5, -hd, hw, J ? upper : y, hd, "wood");
  if (J) S.solid(-hw - J, upper, -hd - J, hw + J, y, hd + J, "wood");
  if (!dark) { const lit = rnd; door(S, 0, w > 6 ? -w * 0.18 : 0, hd + 0.02, 1.05, 2.1, o.door); const n = Math.max(1, Math.floor(w / 2.3)); for (let f = 0; f < floors; f++) { const yy = 0.62 + f * (fh - 0.02) + 0.75, Z = hd + (f ? J : 0) + 0.02; for (let i = 0; i < n; i++) { const u = -w / 2 + w * (i + 0.5) / n; if (f || Math.abs(u - (w > 6 ? -w * 0.18 : 0)) > 1.1) window_(S, 0, u, yy, Z, 0.78, 1.0, lit() < 0.6); if (lit() < 0.7) window_(S, 2, u, yy, Z, 0.7, 0.9, false); } for (const side of [1, 3]) if (lit() < 0.75) window_(S, side, (lit() - 0.5) * d * 0.3, yy, hw + (f ? J : 0) + 0.02, 0.7, 0.95, false); }
    g.on(L.rubble).box(hw * 0.35, y, -hd * 0.45, hw * 0.35 + 0.8, y + H + 0.9, -hd * 0.45 + 0.7, STONE); g.box(hw * 0.35 - 0.08, y + H + 0.9, -hd * 0.45 - 0.08, hw * 0.35 + 0.88, y + H + 1.05, -hd * 0.45 + 0.78, DARK); }
  else { onWall(S, 0, 0, 0, hd + 0.03, (q) => { q.on(L.planks).box(-0.55, 0, -0.02, 0.55, 2.1, 0.03, shade(wd, 0.7)); for (let i = 0; i < 3; i++) q.box(-0.8, 0.5 + i * 0.6, 0.04, 0.8, 0.68 + i * 0.6, 0.09, shade(wd, 1.1)); }); }
  if (o.sign) hangSign(S, o.sign, w * 0.32, 3.3, hd + J, 0.42);
  if (o.lamp && !dark) { lantern(S, -w * 0.18 + 0.95, 2.3, hd + 0.3); S.lamp(-w * 0.18 + 0.95, 2.2, hd + 0.6, 8); }
  return { y, H };
}
/* A shop's trade, hung over the door as a shape. */
/* What hangs outside a house that sells something but serves nobody: a loaf, a boot, a jug, a fish, in plain wood. These used
   to be the inn's sign or the smith's, picked out of a hat, and a street where three signs in four are lies teaches you not to
   read signs. */
export const TRADES = ["loaf", "boot", "jug", "fish"];
export function emblem(g, k, x, y, z, s) {
  const C = 0xd8c49a, D = 0x8a6a44; for (const d of [1, -1]) { const at = (u, v) => [x * d, y + v * s, z - u * s * d], f = (q, c) => W.face(g, at, q, c || C, 1);
    if (k === "loaf") { f([[-0.9, -0.35], [0.9, -0.35], [0.95, 0.05], [0.6, 0.42], [0, 0.55], [-0.6, 0.42], [-0.95, 0.05]]); W.marks(g, (u, v) => { const p = at(u, v); p[0] += 0.012 * d; return p; }, [[[-0.5, 0.05], [-0.35, -0.3]], [[0, 0.05], [0.15, -0.35]], [[0.5, 0.05], [0.62, -0.25]]], 0, 0, 1, 0.12, D, 1); }
    else if (k === "boot") { f([[-0.5, -0.8], [0.85, -0.8], [0.85, -0.45], [0.2, -0.2], [-0.5, -0.2]]); f([[-0.5, -0.22], [0.2, -0.22], [0.15, 0.85], [-0.5, 0.85]]); }
    else if (k === "jug") { f([[-0.4, -0.8], [0.4, -0.8], [0.62, -0.2], [0.25, 0.4], [-0.25, 0.4], [-0.62, -0.2]]); f([[-0.25, 0.38], [0.25, 0.38], [0.36, 0.8], [-0.36, 0.8]]); }
    else { f([[-0.95, 0], [-0.3, -0.4], [0.35, -0.26], [0.55, 0], [0.35, 0.26], [-0.3, 0.4]]); f([[0.5, 0], [0.95, -0.42], [0.95, 0.42]]); } }
}
/** A facility's picture on a flat pane: its colour, and the same icon the map prints. It gives its own light always, by day hardly seen: glow over 1 is a window, which by day is dark glass. `at(u, v, d)` is a point u to
 *  the right, v up and d out of the board. */
export function plaque(g, k, at, r) {
  const F = FAC[k], on = (d) => (u, v) => at(u, v, d); g.on(0).set(0.3, 0.3); W.face(g, on(0), [[-r, -r], [r, -r], [r, r], [-r, r]], F.c, 1);
  g.set(0.85).on(0); W.marks(g, on(0.014), penOf(F.icon), 0, 0, r * 0.8, r * 0.14, 0xfff3d6, 1); g.set(0).on(0);
}
/** The lamp a facility hangs out: four panes with its picture on each, under a little roof, so it reads from up the street,
 *  down the street and across it. (u, y, v) is its middle; r half its width. */
export function signLamp(S, k, u, y, v, r) {
  const g = S.g, G = 0xd8a94e, e = r * 1.0; for (let i = 0; i < 4; i++) { const c = Math.round(Math.cos(i * Math.PI / 2)), s = Math.round(Math.sin(i * Math.PI / 2)); plaque(g, k, (a, b, d) => [u + a * c + (e + d) * s, y + b, v - a * s + (e + d) * c], r * 0.94); }
  g.on(L.gilt).set(0, 0.9); const t = r * 0.09; for (const a of [-1, 1]) for (const b of [-1, 1]) g.box(u + a * e - t, y - e, v + b * e - t, u + a * e + t, y + e, v + b * e + t, G);
  for (const h of [-1, 1]) for (const a of [-1, 1]) { g.box(u - e - t, y + h * e - t, v + a * e - t, u + e + t, y + h * e + t, v + a * e + t, G); g.box(u + a * e - t, y + h * e - t, v - e, u + a * e + t, y + h * e + t, v + e, G); }
  g.set(0).on(L.metal).box(u - e, y - e - t * 0.4, v - e, u + e, y - e, v + e, 0x2e2a2a).box(u - e * 1.22, y + e + t, v - e * 1.22, u + e * 1.22, y + e * 1.75, v + e * 1.22, 0x3a3434, e * 1.12).set(0, 0.9).on(L.gilt).ball(u, y + e * 1.9, v, r * 0.17, r * 0.2, r * 0.17, G, 8).set(0).on(0);
}
/** The same, on a beam out of a wall at (u, v): the bottom of it is over anybody's head. */
export function hangSign(S, k, u, y, v, r) { const g = S.g, wd = S.R.wood2, z = v + r * 1.7; g.on(L.planks).box(u - 0.07, y + r * 2.15, v - 0.15, u + 0.07, y + r * 2.15 + 0.15, z + 0.22, wd).box(u - 0.045, y + r * 1.0, v, u + 0.045, y + r * 2.15, v + 0.09, wd); g.on(L.metal).box(u - 0.02, y + r * 1.9, z - 0.02, u + 0.02, y + r * 2.2, z + 0.02, 0x2e2a2a); signLamp(S, k, u, y, z, r); }
/** A post in the square with an arm for each thing the town has, pointing at its door. It stands by the waystone, which is where
 *  you arrive, on the first bit of ground there that nothing and nobody is using. */
export function fingerpost(S) {
  const all = facsOf(S.spots), w = all.find((f) => f.k === "stone"); if (!w || all.length < 3) return; const { x, z, y } = w.s, seen = new Set(["stone"]), arms = all.map((f) => [Math.hypot(f.s.x - x, f.s.z - z), f]).sort((a, b) => a[0] - b[0]).filter(([, f]) => !seen.has(f.k) && seen.add(f.k)).slice(0, 8);
  const over = (X, Z, m, lo, hi) => S.solids.some((b) => b.max[1] > lo && b.min[1] < hi && X > b.min[0] - m && X < b.max[0] + m && Z > b.min[2] - m && Z < b.max[2] + m);
  for (let i = 0; i < 48; i++) { const a = i * 2.4, r = 3.1 + (i >> 3) * 0.5, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r, h = S.H(X, Z), Y = Math.abs(h - y) < 0.6 ? h : y; if (over(X, Z, 1.15, Y + 0.45, Y + 5) || S.spots.some((q) => Math.hypot(q.x - X, q.z - Z) < 1.5) || S.walks.nodes.some((q) => Math.hypot(q[0] - X, q[2] - Z) < 1) || S.p.streets && S.p.streets.ways.some((q) => { const u = X - S.p.x, v = Z - S.p.z, c = Math.cos(q.a), s = Math.sin(q.a); return u * c + v * s > 0 && Math.abs(u * s - v * c) < q.w / 2 + 0.2; }) || Y !== h && !over(X, Z, -0.4, Y - 0.6, Y + 0.12)) continue;
    const n = arms.length, top = 2.2 + n * 0.4, wd = S.R.wood2; S.go(X, Z, 0, Y); S.g.on(L.planks).cyl(0, -0.4, 0, 0.12, top, 0.085, wd, 8).on(L.rubble).cyl(0, -0.3, 0, 0.42, 0.18, 0.34, STONE, 9).on(L.gilt).set(0, 0.9).ball(0, top + 0.1, 0, 0.13, 0.16, 0.13, 0xd8a94e, 9).set(0); S.solid(-0.16, 0, -0.16, 0.16, top, 0.16, "wood");
    arms.forEach(([, f], j) => { const q = f.s, H = 2.3 + j * 0.4, e = 0.17, T = 0.035; S.go(X, Z, Math.atan2(-(q.z - Z), q.x - X), Y); const g = S.g.on(L.planks), c = shade(FAC[f.k].c, 1.05); g.box(-0.32, H - e, -T, 1.25, H + e, T, c); for (const s of [1, -1]) W.face(g, (u, v) => [u, v, s * T], [[1.25, H - e], [1.25, H + e], [1.52, H]], c, s); g.quad([1.25, H + e, T], [1.52, H, T], [1.52, H, -T], [1.25, H + e, -T], c).quad([1.52, H, T], [1.25, H - e, T], [1.25, H - e, -T], [1.52, H, -T], c);
      for (const s of [1, -1]) { const at = (d) => (u, v) => [0.62 + u * s, H + v, s * (T + d)]; g.on(0).set(0.7); W.marks(g, at(0.012), penOf(FAC[f.k].icon), 0, 0, 0.145, 0.026, 0xfff3d6, 1); g.on(L.gilt).set(0, 0.9); W.face(g, at(0.008), [[-0.5, 0.125], [0.5, 0.125], [0.5, 0.15], [-0.5, 0.15]], 0xe0b45a, 1); W.face(g, at(0.008), [[-0.5, -0.15], [0.5, -0.15], [0.5, -0.125], [-0.5, -0.125]], 0xe0b45a, 1); g.set(0); } });
    S.go(X, Z, 0, Y); S.lamp(0, top, 0, 6); return; }
}
export function lantern(S, x, y, z) {
  const g = S.g, I = 0x2e2a2a; g.on(0).box(x - 0.025, y + 0.44, z - 0.3, x + 0.025, y + 0.48, z + 0.03, I).box(x - 0.012, y + 0.36, z - 0.012, x + 0.012, y + 0.45, z + 0.012, I); g.set(2.6).box(x - 0.075, y + 0.01, z - 0.075, x + 0.075, y + 0.23, z + 0.075, 0xffc060, 0.012).set(0, 0.5);
  for (const a of [-1, 1]) for (const b of [-1, 1]) g.box(x + a * 0.088 - 0.011, y, z + b * 0.088 - 0.011, x + a * 0.088 + 0.011, y + 0.24, z + b * 0.088 + 0.011, I); g.box(x - 0.125, y + 0.24, z - 0.125, x + 0.125, y + 0.275, z + 0.125, I).box(x - 0.115, y + 0.275, z - 0.115, x + 0.115, y + 0.365, z + 0.115, 0x3a3434, 0.085).box(x - 0.11, y - 0.035, z - 0.11, x + 0.11, y, z + 0.11, I).set(0);
}
export function lampPost(S, x, z) { S.go(x, z, 0); S.g.on(L.planks).cyl(0, -0.3, 0, 0.09, 2.7, 0.06, S.R.wood2, 6).box(-0.04, 2.6, -0.04, 0.04, 2.68, 0.55, S.R.wood2); lantern(S, 0, 2.2, 0.5); S.solid(-0.12, 0, -0.12, 0.12, 2.6, 0.12, "wood").lamp(0, 2.2, 0.5, 10); }
export function barrel(S, u, v, y) {
  y = y || 0; const R = (h) => 0.265 + 0.075 * Math.sin(h / 0.84 * Math.PI), at = (h, k, c) => ({ x: u, y: y + h, z: v, rx: R(h) * (k || 1), rz: R(h) * (k || 1), c }); S.g.on(L.planks).loft([0, 0.14, 0.3, 0.42, 0.54, 0.7, 0.84].map((h, i) => at(h, 1, [0x7a5432, 0x8a6038, 0x946840, 0x9a6c40, 0x946840, 0x8a6038, 0x7a5432][i])), 14, { open: true }); S.g.loft([at(0.84, 1, 0x6a4a2c), at(0.84, 0.88, 0x6a4a2c), at(0.79, 0.87, 0x5a3e26)], 14); // the head sits below the rim
  S.g.on(L.metal).set(0, 0.55); for (const h of [0.05, 0.22, 0.56, 0.73]) S.g.loft([at(h, 1.035, 0x5a5a62), at(h + 0.055, 1.035, 0x6a6a72)], 14, { open: true }); S.g.set(0);
}
export function crate(S, u, v, s, y) {
  y = y || 0; const c = 0xa87f4c, d = shade(c, 0.72), t = s * 0.09, w = s * 0.24; S.box(u - s, y, v - s, u + s, y + s * 2, v + s, c, L.planks); const g = S.g, H = y + s * 2; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.box(u + a * (s - w / 2 + t) - w / 2, y, v + b * (s - w / 2 + t) - w / 2, u + a * (s - w / 2 + t) + w / 2, H + t * 0.6, v + b * (s - w / 2 + t) + w / 2, d);
  for (const h of [y + 0.01, H - w]) for (const b of [-1, 1]) { g.box(u - s + w * 0.6, h, v + b * s - (b < 0 ? t : 0), u + s - w * 0.6, h + w, v + b * s + (b > 0 ? t : 0), shade(c, 0.85)); g.box(u + b * s - (b < 0 ? t : 0), h, v - s + w * 0.6, u + b * s + (b > 0 ? t : 0), h + w, v + s - w * 0.6, shade(c, 0.85)); }
  for (const b of [-1, 1]) { const z = v + b * (s + t * 0.6), q = [[u - s + w, y + w, z], [u - s + w * 1.7, y + w, z], [u + s - w, H - w, z], [u + s - w * 1.7, H - w, z]]; g.quad(...(b > 0 ? q : q.reverse()), shade(c, 0.78)); }
}
/** Something loose in the world, that magic and shoulders can move. */
export const thing = (S, kind, u, v) => { const [x, z] = S.world(u, v); S.things.push({ kind, x, z }); };
export function stall(S, x, z, a, role, col, rnd) {
  S.go(x, z, a); const g = S.g, wd = S.R.wood2; for (const [u, v] of [[-1.4, -0.9], [1.4, -0.9], [-1.4, 0.9], [1.4, 0.9]]) g.on(L.planks).box(u - 0.06, -0.2, v - 0.06, u + 0.06, v < 0 ? 2.7 : 2.25, v + 0.06, wd);
  S.box(-1.5, 0, 0.45, 1.5, 0.95, 1.0, shade(wd, 1.4), L.planks, "wood"); g.box(-1.6, 0.95, 0.38, 1.6, 1.02, 1.1, shade(wd, 1.7)); g.on(L.linen); const n = 8; for (let i = 0; i < n; i++) { const u0 = -1.7 + i * 3.4 / n, u1 = u0 + 3.4 / n, c = i % 2 ? 0xf4ead2 : col; g.quad([u0, 2.2, 1.35], [u1, 2.2, 1.35], [u1, 2.85, -1.1], [u0, 2.85, -1.1], c); g.quad([u1, 2.18, 1.35], [u0, 2.18, 1.35], [u0, 2.83, -1.1], [u1, 2.83, -1.1], shade(c, 0.6)); g.quad([u0, 1.98, 1.36], [u1, 1.98, 1.36], [u1, 2.2, 1.35], [u0, 2.2, 1.35], shade(c, 0.9)); }
  g.on(0); for (let i = 0; i < 9; i++) g.ball(-1.3 + i * 0.32, 1.1, 0.62 + (i % 2) * 0.2, 0.11, 0.1, 0.11, [0xd64f3a, 0xe8a33a, 0x7fae3c, 0x9a5fb0, 0xe8d060][(i + Math.floor(rnd() * 5)) % 5], 6); barrel(S, -1.9, -0.4); crate(S, 1.95, 0.1, 0.3); lantern(S, 0, 1.74, 0.9); S.lamp(0, 2, 1.2, 7);
  if (role) S.spot(role, 0, -0.15, Math.PI);
  if (role === "shop") { g.on(L.planks).box(-0.05, 2.5, -0.6, 0.05, 3.2, -0.5, wd); signLamp(S, "shop", 0, 3.6, -0.55, 0.4); }
}
export function fence(S, pts) { for (let i = 1; i < pts.length; i++) { const [ax, az] = pts[i - 1], [bx, bz] = pts[i], l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(l / 2.2)); for (let k = 0; k < n; k++) { const x = ax + (bx - ax) * (k + 0.5) / n, z = az + (bz - az) * (k + 0.5) / n, h = l / n / 2; S.go(x, z, Math.atan2(-(bz - az), bx - ax)); S.g.on(L.planks).box(-h - 0.06, -0.4, -0.06, -h + 0.06, 1.05, 0.06, 0x7a5c3e).box(-h, 0.38, -0.03, h, 0.5, 0.03, 0x8a6a48).box(-h, 0.74, -0.03, h, 0.86, 0.03, 0x8a6a48); S.solid(-h, -0.4, -0.08, h, 1.0, 0.08, "wood"); } } }
export function waystone(S, x, z) {
  S.go(x, z, 0); const g = S.g, C = 0x9fdcff; g.on(L.ashlar).cyl(0, -0.4, 0, 1.75, 0.12, 1.7, 0xaca69c, 20).cyl(0, 0.12, 0, 1.62, 0.18, 1.55, 0xc4beb4, 20).cyl(0, 0.18, 0, 1.15, 0.34, 1.08, 0xb8b2a8, 16); g.box(-0.5, 0.34, -0.37, 0.5, 0.5, 0.37, 0x9a96a0, 0.03).box(-0.42, 0.5, -0.3, 0.42, 3.05, 0.3, 0x8d8a92, 0.1).box(-0.36, 3.05, -0.24, 0.36, 3.13, 0.24, 0x9a96a0).box(-0.31, 3.13, -0.19, 0.31, 3.42, 0.19, 0x8d8a92, 0.16);
  // the way itself, written out: a ring, light in the middle of it, and round it afar, take, vessel, around; and below, how it is done
  g.on(0).set(1.0); for (const d of [1, -1]) { const m = (u, v) => [d * u, v, d * (0.3 - 0.1 * (v - 0.5) / 2.55 + 0.012)]; W.circle(g, m, 0, 2.2, 0.27, "l", C, 1, { n: 32, w: 1.25, signs: ["afar", "take", "vessel", "around"] }); ["above", "draw", "lance"].forEach((k, i) => W.marks(g, m, W.strokesOf(k), 0, 1.62 - i * 0.27, 0.075, 0.024, C, 1)); }
  W.hoop(g, (u, v) => [u, 0.352, -v], 0, 0, 0.92, 0.02, C, 1, 36); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; W.marks(g, (u, v) => [u, 0.352, -v], W.strokesOf(["f", "w", "a", "e", "l", "d"][i]), Math.cos(a) * 0.76, Math.sin(a) * 0.76, 0.08, 0.02, C, 1); }
  g.set(0); S.solid(-0.5, 0, -0.35, 0.5, 3.2, 0.35).lamp(0, 2.1, 0, 7); S.spots.push({ role: "waystone", x: S.x, z: S.z, y: S.y, yaw: 0 });
}
export function well(S, x, z) { S.go(x, z, 0.4); S.g.on(L.rubble).loft([{ x: 0, y: -0.3, z: 0, rx: 1.05, rz: 1.05, c: STONE }, { x: 0, y: 0.85, z: 0, rx: 1.0, rz: 1.0, c: STONE }, { x: 0, y: 0.85, z: 0, rx: 0.72, rz: 0.72, c: DARK }, { x: 0, y: 0.1, z: 0, rx: 0.72, rz: 0.72, c: 0x1d3a4a }], 12); S.g.on(L.planks); for (const s of [-1, 1]) S.g.box(s * 0.95 - 0.08, 0.7, -0.08, s * 0.95 + 0.08, 2.4, 0.08, S.R.wood2); gable(S, -1.1, 1.1, -0.7, 0.7, 2.4, 0.6, 0.15, S.R.roof, L.tiles); S.solid(-0.9, 0, -0.9, 0.9, 0.85, 0.9); }
export function fountain(S, x, z, el) {
  S.go(x, z, 0); const g = S.g.on(L.ashlar), c = 0xd0c8ba; g.loft([{ x: 0, y: -0.4, z: 0, rx: 3.9, rz: 3.9, c }, { x: 0, y: 0.6, z: 0, rx: 3.8, rz: 3.8, c }, { x: 0, y: 0.6, z: 0, rx: 3.3, rz: 3.3, c }, { x: 0, y: 0.1, z: 0, rx: 3.3, rz: 3.3, c: shade(c, 0.7) }], 20); g.on(0).set(0.12, 0.8).cyl(0, 0.3, 0, 3.32, 0.42, 3.32, 0x4fb0d0, 20).set(0); g.on(L.ashlar).loft([{ x: 0, y: 0.2, z: 0, rx: 0.8, rz: 0.8, c }, { x: 0, y: 1.6, z: 0, rx: 0.42, rz: 0.42, c }, { x: 0, y: 1.9, z: 0, rx: 1.5, rz: 1.5, c }, { x: 0, y: 2.1, z: 0, rx: 1.55, rz: 1.55, c }], 14);
  g.on(0).set(0.25, 1); blade(g, 0, 2.0, 0, 2.6, SIGILS[el] ? SIGILS[el].color : 0xffffff); g.set(0); S.solid(-3.2, 0, -3.2, 3.2, 0.6, 3.2).solid(-0.6, 0, -0.6, 0.6, 3.5, 0.6); }
/** A sword standing point down: the fountain's, and the six the world hangs on. */
export function blade(g, x, y, z, h, col) {
  const w = h * 0.075, e = mixc(col, 0xffffff, 0.5), f = shade(col, 0.72), th = w * 0.3, K = [[0, 0.004], [0.05, 0.42], [0.1, 0.78], [0.16, 0.96], [0.4, 1.0], [0.6, 1.1], [0.66, 0.95], [0.7, 0.95]], P = (i, u, s, q) => [x + u * w * K[i][1], y + h * K[i][0], z + s * q * th * Math.min(1, K[i][1] * 1.4)], lay = g.lay;
  for (const s of [1, -1]) for (let i = 0; i < K.length - 1; i++) for (const [a, b, qa, qb, c] of [[-1, -0.62, 0, 0.7, e], [-0.62, -0.24, 0.7, 1, shade(col, 0.95)], [-0.24, 0.24, i > 1 ? 0.62 : 1, i > 1 ? 0.62 : 1, i > 1 ? f : col], [0.24, 0.62, 1, 0.7, shade(col, 0.85)], [0.62, 1, 0.7, 0, e]]) { const A = P(i, a, s, qa), B = P(i, b, s, qb), C = P(i + 1, b, s, qb), D = P(i + 1, a, s, qa); s > 0 ? g.quad(A, B, C, D, c) : g.quad(B, A, D, C, c); }
  const G = 0xc8a24c, Y = y + h * 0.7; for (const s of [-1, 1]) W.circle(g, (u, v) => [x + s * u, v, z + s * (th * 0.64)], 0, y + h * 0.6, w * 0.2, null, 0xffffff, 1, { n: 14, signs: [] }); g.on(L.metal); for (const s of [-1, 1]) g.tube(flowing([[0, 0, 0.62], [0.09, -0.012, 0.5], [0.15, 0.004, 0.46], [0.195, 0.045, 0.08]], 3).map(([a, b, r]) => ({ p: [x + s * a * h, Y + h * 0.018 + b * h, z], r: r * w, c: G, f: 0.25 })), 7);
  g.loft([[0, 0.7], [0.012, 0.95], [0.03, 0.95], [0.045, 0.6]].map(([b, r]) => ({ x, y: Y + b * h, z, rx: r * w, rz: r * w * 0.8, c: G })), 10); g.on(L.leather).loft(Array.from({ length: 9 }, (_, i) => ({ x, y: Y + h * (0.045 + i * 0.02), z, rx: w * (i % 2 ? 0.34 : 0.4), rz: w * (i % 2 ? 0.34 : 0.4), c: i % 2 ? 0x3a2632 : 0x5a3e4e })), 9, { open: true }); g.on(L.metal).loft([[0.2, 0.36], [0.206, 0.56], [0.216, 0.4]].map(([b, r]) => ({ x, y: Y + b * h, z, rx: r * w, rz: r * w, c: G })), 10); g.on(0).ball(x, Y + h * 0.248, z, w * 0.62, w * 0.72, w * 0.62, col, 12); g.on(lay);
}

/* ---------------------------------------------------------------
   Big things
   --------------------------------------------------------------- */
export function crenel(S, x0, x1, y, z0, z1, c) { const n = Math.max(1, Math.round((x1 - x0) / 1.5)), s = (x1 - x0) / n; for (let i = 0; i < n; i++) S.g.on(L.ashlar).box(x0 + i * s + s * 0.2, y, z0, x0 + i * s + s * 0.8, y + 0.85, z1, c); }
export function tower(S, x, z, r, h, roof, c) {
  S.go(x, z, 0); c = c || mixc(S.R.wall, STONE, 0.5); const g = S.g.on(L.ashlar); g.loft([{ x: 0, y: -3, z: 0, rx: r * 1.12, rz: r * 1.12, c: shade(c, 0.85) }, { x: 0, y: 1, z: 0, rx: r * 1.03, rz: r * 1.03, c }, { x: 0, y: h, z: 0, rx: r, rz: r, c }, { x: 0, y: h + 0.5, z: 0, rx: r * 1.16, rz: r * 1.16, c }, { x: 0, y: h + 1.4, z: 0, rx: r * 1.16, rz: r * 1.16, c }], 14);
  const n = 9; for (let i = 0; i < n; i++) { const a = i / n * TAU; g.box(Math.cos(a) * r * 1.05 - 0.35, h + 1.4, Math.sin(a) * r * 1.05 - 0.35, Math.cos(a) * r * 1.05 + 0.35, h + 2.1, Math.sin(a) * r * 1.05 + 0.35, c); }
  for (let i = 0; i < 4; i++) for (let k = 0; k < Math.floor(h / 5); k++) window_(S, i, 0, 2.4 + k * 4.6 + i * 0.7, r + 0.02, 0.5, 1.2, false);
  if (roof) { g.on(L.slate).loft([{ x: 0, y: h + 1.3, z: 0, rx: r * 1.3, rz: r * 1.3, c: roof }, { x: 0, y: h + 1.3 + r * 1.3, z: 0, rx: r * 0.62, rz: r * 0.62, c: roof }, { x: 0, y: h + 1.3 + r * 3.1, z: 0, rx: 0.04, rz: 0.04, c: shade(roof, 1.2) }], 14); flag(S, 0, h + 1.2 + r * 3.1, 0, 2.2, S.R.roof); }
  S.solid(-r * 0.8, -3, -r * 0.8, r * 0.8, h + 1.4, r * 0.8);
}
export function flag(S, x, y, z, h, col) { S.g.on(0).cyl(x, y, z, 0.05, y + h, 0.04, 0x5a4a3a, 5); S.g.on(L.linen); const p = (i) => [x + 0.05 + i * 0.4, y + h - 0.1 - i * 0.08, z + Math.sin(i * 1.5) * 0.18]; for (let i = 0; i < 4; i++) { const a = p(i), b = p(i + 1), H = 0.95 - i * 0.16, K = 0.95 - (i + 1) * 0.16, m = (q, k) => [q[0], q[1] - k, q[2]]; S.g.quad(m(a, H), m(b, K), b, a, col); S.g.quad(m(b, K), m(a, H), a, b, col); } }
export function banner(S, x, y, z, w, h, col, el, back) { const g = S.g.on(L.linen), q = back ? (a, b, c, d, k) => g.quad(b, a, d, c, k) : (a, b, c, d, k) => g.quad(a, b, c, d, k), o = back ? -0.04 : 0.04; q([x - w / 2, y - h * 0.86, z + o], [x + w / 2, y - h * 0.86, z + o], [x + w / 2, y, z + o], [x - w / 2, y, z + o], col); g.face(back ? [[x + w / 2, y - h * 0.86, z + o], [x, y - h, z + o], [x - w / 2, y - h * 0.86, z + o]].reverse() : [[x - w / 2, y - h * 0.86, z + o], [x, y - h, z + o], [x + w / 2, y - h * 0.86, z + o]], col); const s = SIGILS[el]; if (s) { g.on(0); const k = w * 0.28, oo = back ? -0.06 : 0.06; for (const st of s.strokes) for (let i = 1; i < st.length; i++) { const a = st[i - 1], b = st[i], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l * 0.12, ny = dx / l * 0.12, P = (p, m) => [x + (p[0] + nx * m) * k * (back ? -1 : 1), y - h * 0.42 - (p[1] + ny * m) * k, z + oo], f = [P(a, 1), P(b, 1), P(b, -1), P(a, -1)]; g.quad(...f, 0xfff2cc); g.quad(...f.reverse(), 0xfff2cc); } } }
/** The Adventurers' Guild: the same long red-roofed hall in every town of the continent, open at the front. */
export function guild(S, x, z, a) {
  S.go(x, z, a); const g = S.g, wd = S.R.wood2, w = 8, d = 5.5, h = 4.6; S.box(-w - 0.3, -1.2, -d - 0.3, w + 0.3, 0.22, d + 0.3, STONE, L.rubble, true); S.box(-w, 0.22, -d, w, h, -d + 0.35, S.R.wall, L.plaster, true); for (const s of [-1, 1]) S.box(s * w - (s > 0 ? 0.35 : 0), 0.22, -d, s * w + (s > 0 ? 0 : 0.35), h, d * 0.4, S.R.wall, L.plaster, true);
  for (let i = 0; i <= 4; i++) { const u = -w + 0.3 + i * (w * 2 - 0.6) / 4; S.box(u - 0.18, 0.2, d - 0.5, u + 0.18, h, d - 0.14, wd, L.planks, "wood"); g.box(u - 0.14, 0.22, -d + 0.35, u + 0.14, h, -d + 0.55, wd); } g.on(L.planks).box(-w, h - 0.35, d - 0.5, w, h, d - 0.1, wd); g.quad([-w, 0.225, d], [w, 0.225, d], [w, 0.225, -d], [-w, 0.225, -d], shade(wd, 1.6));
  gable(S, -w, w, -d, d, h, 4.6, 0.8, 0xa83c34, L.tiles, S.R.wall); S.box(-3.4, 0.22, -d + 1.9, 3.4, 1.25, -d + 2.6, shade(wd, 1.2), L.planks, "wood"); g.box(-3.6, 1.25, -d + 1.8, 3.6, 1.35, -d + 2.75, shade(wd, 1.6));
  S.spot("clerk", 0, -d + 1.2, 0); banner(S, -5.2, 4.1, -d + 0.4, 1.7, 2.9, 0xa83c34, "f"); banner(S, 5.2, 4.1, -d + 0.4, 1.7, 2.9, 0xa83c34, "f"); for (const u of [-4, 0, 4]) { lantern(S, u, 3.4, 0.2); S.lamp(u, 3.4, 0.2, 9); }
  for (const s of [-1, 1]) hangSign(S, "guild", s * (w - 0.3), 3.1, d - 0.14, 0.52);
  // the board, and the paper on it
  onWall(S, 1, 1.4, 1.0, w - 0.4, () => {}); g.on(L.planks).box(-w + 0.4, 1.0, -2.6, -w + 0.55, 2.7, 1.2, shade(wd, 1.3)); g.on(L.linen); for (let i = 0; i < 9; i++) { const z0 = -2.3 + (i % 5) * 0.68, y0 = 1.2 + Math.floor(i / 5) * 0.75; g.quad([-w + 0.57, y0, z0 + 0.46], [-w + 0.57, y0, z0], [-w + 0.57, y0 + 0.6, z0], [-w + 0.57, y0 + 0.6, z0 + 0.46], 0xf2e6c4); } S.spot("board", -w + 1.5, -0.7, Math.PI / 2);
  for (const [u, v] of [[3.6, 1.6], [-2.6, 2.4]]) { S.box(u - 1, 0.85, v - 0.5, u + 1, 0.95, v + 0.5, shade(wd, 1.5), L.planks, "wood"); g.box(u - 0.1, 0.2, v - 0.1, u + 0.1, 0.86, v + 0.1, wd); g.box(u - 1, 0.55, v + 0.75, u + 1, 0.64, v + 1.05, shade(wd, 1.3)); } S.spot("idler", 3.6, 2.6, Math.PI).spot("idler", -2.6, 3.4, Math.PI); flag(S, 0, h + 4.6, 0, 2.6, 0xa83c34);
}
export function keep(S, x, z, a, kind) {
  S.go(x, z, a); const c = mixc(S.R.wall, STONE, 0.35), r = S.R.roof, w = 11, d = 8, h = 11; S.box(-w - 1, -3, -d - 1, w + 1, 1.0, d + 1, STONE, L.ashlar, true); for (let i = 0; i < 4; i++) S.box(-3.4, -0.4, d + 1 + i * 0.5, 3.4, 1.0 - i * 0.25, d + 1.5 + i * 0.5, STONE, L.ashlar, true);
  S.box(-w, 1, -d, w, h, d, c, L.ashlar, true); for (let i = 0; i <= 5; i++) { const u = -w + i * w * 2 / 5; for (const s of [-1, 1]) S.g.on(L.ashlar).box(u - 0.45, 1, s * d - (s < 0 ? 0.6 : 0), u + 0.45, h - 1, s * d + (s > 0 ? 0.6 : 0), shade(c, 0.92), 0); }
  for (let i = 0; i < 5; i++) { if (i !== 2) window_(S, 0, -w + (i + 0.5) * w * 2 / 5, 3.4, d + 0.02, 1.3, 4.6, false); window_(S, 2, -w + (i + 0.5) * w * 2 / 5, 3.4, d + 0.02, 1.3, 4.6, false); } door(S, 0, 0, d + 0.02, 2.6, 4.4, shade(r, 0.7)); S.g.at(S.g.m);
  S.go(x, z, a); gable(S, -w, w, -d, d, h, kind === "church" ? 9 : 5.5, 0.6, r, L.slate, c); banner(S, -3.4, 8.8, d + 0.6, 1.8, 5, r, S.R.el); banner(S, 3.4, 8.8, d + 0.6, 1.8, 5, r, S.R.el);
  const t = kind === "church" ? [[0, -d - 2, 3.6, 25]] : [[-w, -d, 3.2, 15], [w, -d, 3.2, 17], [-w, d, 3, 13.5], [w, d, 3, 13.5]]; for (const [u, v, q, hh] of t) { S.go(x, z, a); const [px, pz] = S.world(u, v); tower(S, px, pz, q, hh, r, c); }
  S.go(x, z, a); S.spot(kind === "church" ? "healer" : "lord", 0, d + 4, 0).spot("guard", -3, d + 3.4, 0).spot("guard", 3, d + 3.4, 0);
}
export function mill(S, x, z, a) { S.go(x, z, a); const c = S.R.wall, g = S.g; g.on(L.rubble).cyl(0, -1.5, 0, 3.3, 1.6, 3.0, STONE, 14); g.on(L.plaster).loft([{ x: 0, y: 1.6, z: 0, rx: 2.9, rz: 2.9, c }, { x: 0, y: 8.4, z: 0, rx: 2.1, rz: 2.1, c }], 14); g.on(L.thatch).loft([{ x: 0, y: 8.2, z: 0, rx: 2.6, rz: 2.6, c: S.R.roof }, { x: 0, y: 10.6, z: 0, rx: 0.1, rz: 0.1, c: S.R.roof }], 14); door(S, 0, 0, 3.05, 1, 2); window_(S, 0, 0, 4.4, 2.6, 0.7, 0.9); S.solid(-2.4, -1.5, -2.4, 2.4, 8.4, 2.4, "wood"); const [hx, hz] = S.world(0, 2.7); S.sails = (S.sails || []).concat({ x: hx, y: S.y + 7.6, z: hz, a: S.a }); }
export function sails(R) { const g = new Geo(); g.on(L.planks).cyl(0, -0.2, 0, 0.3, 0.2, 0.3, R.wood2, 8); for (let i = 0; i < 4; i++) { g.at(new Matrix4().makeRotationZ(i * Math.PI / 2)); g.on(L.planks).box(-0.07, 0, 0, 0.07, 5.2, 0.12, R.wood2); g.on(L.linen).quad([0.08, 0.9, 0.05], [1.15, 0.9, 0.18], [1.15, 5.0, 0.18], [0.08, 5.0, 0.05], 0xf2ead6).quad([1.15, 0.9, 0.17], [0.08, 0.9, 0.04], [0.08, 5.0, 0.04], [1.15, 5.0, 0.17], 0xd8cfb8); } return g.at(null).build(); }
function tent(S, x, z, a, col) { S.go(x, z, a); const g = S.g.on(L.linen), A = [-1.3, -0.1, 1.5], B = [1.3, -0.1, 1.5], C = [0, 1.9, 1.5], D = [-1.3, -0.1, -1.5], E = [1.3, -0.1, -1.5], F = [0, 1.9, -1.5]; g.quad(D, A, C, F, col).quad(B, E, F, C, col).face([E, D, F], shade(col, 0.8)); g.quad(A, D, F, C, shade(col, 0.5)).quad(E, B, C, F, shade(col, 0.5)); g.on(L.planks).cyl(0, 0, 1.52, 0.04, 2.1, 0.03, 0x6a5038, 5); S.solid(-0.9, 0, -1.4, 0.9, 1.1, 1.4, "wood"); }
export function fire(S, x, z) { S.go(x, z, 0); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; S.g.on(L.rock).ball(Math.cos(a) * 0.62, 0.05, Math.sin(a) * 0.62, 0.17 + (i % 3) * 0.03, 0.14, 0.17, shade(DARK, 0.9 + (i % 3) * 0.12), 8, shade(DARK, 0.5), 0.2); } S.g.on(L.bark); for (let i = 0; i < 4; i++) { const a = i * 1.6; S.g.tube([{ p: [Math.cos(a) * 0.45, 0.02, Math.sin(a) * 0.45], r: 0.07, c: 0x4a3426 }, { p: [-Math.cos(a) * 0.1, 0.42, -Math.sin(a) * 0.1], r: 0.06, c: 0x2e2220 }], 5); } S.fires.push({ x, y: S.y + 0.2, z }); S.lamp(0, 0.8, 0, 10); }
export function cart(S, x, z, a) { S.go(x, z, a); S.box(-0.8, 0.6, -1.3, 0.8, 0.72, 1.3, 0x8a6440, L.planks, "wood"); for (const s of [-1, 1]) { S.g.box(s * 0.8 - 0.05, 0.7, -1.3, s * 0.8 + 0.05, 1.15, 1.3, 0x8a6440); S.g.at(S.g.m.clone().multiply(mov(s * 0.95, 0.55, -0.2)).multiply(new Matrix4().makeRotationZ(Math.PI / 2))); S.g.on(L.planks); for (const k of [0.56, 0.45]) S.g.loft([{ x: 0, y: -0.045, z: 0, rx: k, rz: k, c: 0x5a4230 }, { x: 0, y: 0.045, z: 0, rx: k, rz: k, c: 0x5a4230 }], 18, { open: true, inside: k < 0.5 }); for (const y of [-0.045, 0.045]) for (let i = 0; i < 18; i++) { const p = i / 18 * TAU, q = (i + 1) / 18 * TAU, V = (a, k) => [Math.cos(a) * k, y, Math.sin(a) * k], f = [V(p, 0.45), V(p, 0.56), V(q, 0.56), V(q, 0.45)]; S.g.quad(...(y < 0 ? f : f.reverse()), 0x6a4e38); } for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI, c = Math.cos(a), e = Math.sin(a); S.g.tube([{ p: [c * -0.46, 0, e * -0.46], r: 0.032, c: 0x7a5a40 }, { p: [c * 0.46, 0, e * 0.46], r: 0.032, c: 0x7a5a40 }], 5, { up: [0, 1, 0] }); } S.g.cyl(0, -0.09, 0, 0.1, 0.09, 0.085, 0x4a3628, 10); S.g.on(L.metal).set(0, 0.5).loft([{ x: 0, y: -0.05, z: 0, rx: 0.572, rz: 0.572, c: 0x4a4a52 }, { x: 0, y: 0.05, z: 0, rx: 0.572, rz: 0.572, c: 0x4a4a52 }], 18, { open: true }).set(0); S.g.place(S.x, S.y, S.z, S.a); } S.g.on(L.thatch).ball(0, 0.95, -0.2, 0.65, 0.4, 0.95, 0xd8b24e, 8); }
export function stones(S, x, z, r, n, h, rnd, glow) { for (let i = 0; i < n; i++) { const a = i / n * TAU + rnd() * 0.2, hh = h * (0.7 + rnd() * 0.5), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; S.go(px, pz, -a + Math.PI / 2 + (rnd() - 0.5) * 0.4); S.g.on(L.cliff).loft([{ x: 0, y: -1, z: 0, rx: 0.8, rz: 0.42, c: STONE, q: 0.6 }, { x: 0.05, y: hh * 0.55, z: 0.03, rx: 0.68, rz: 0.36, c: STONE, q: 0.6 }, { x: rnd() * 0.3 - 0.15, y: hh, z: 0, rx: 0.42, rz: 0.24, c: shade(STONE, 1.08), q: 0.5 }], 11); if (glow) { const M = (u, v) => [-u, v, -0.44 + 0.09 * smooth(hh * 0.4, hh, v) + u * u * 0.35]; S.g.on(0).set(1); W.circle(S.g, M, 0, hh * 0.6, 0.23, ["f", "w", "a", "e", "l", "d"][i % 6], glow, 1, { n: 24, w: 1.4, signs: [] }); W.marks(S.g, M, W.strokesOf(["draw", "wall", "dome", "many", "lance"][i % 5]), 0, hh * 0.32, 0.1, 0.032, glow, 1); S.g.set(0); } S.solid(-0.6, -1, -0.35, 0.6, hh, 0.35); } }
export function column(S, u, v, h, r, broken) {
  const c = 0xc4bcae, lean = broken ? 0.08 : 0, g = S.g, fl = (R, X) => (cs, sn, a) => { const k = R * (0.955 + 0.045 * Math.cos(a * 12)); return [X + cs * k, v + sn * k]; }, ring = (y, k) => ({ x: u, y, z: v, rx: r * k, rz: r * k, c }); g.on(L.ashlar).box(u - r * 1.4, -0.5, v - r * 1.4, u + r * 1.4, 0.16, v + r * 1.4, c); g.on(L.plaster).loft([ring(0.16, 1.3), ring(0.2, 1.36), ring(0.26, 1.3), ring(0.29, 1.08), ring(0.34, 1.14), ring(0.38, 1.02)], 16);
  g.loft([[0.38, 1, 0], [h * 0.5, 0.96, lean * 0.4], [h, 0.86, lean]].map(([y, k, x]) => ({ x: u + x, y, z: v, rx: r * k, rz: r * k, c, rf: fl(r * k, u + x) })), 24); if (!broken) { g.loft([ring(h - 0.12, 0.88), ring(h - 0.08, 0.98), ring(h - 0.03, 0.9), ring(h + 0.12, 1.22), ring(h + 0.14, 1.28)], 16); g.on(L.ashlar).box(u - r * 1.3, h + 0.14, v - r * 1.3, u + r * 1.3, h + 0.35, v + r * 1.3, c); } S.solid(u - r, 0, v - r, u + r, h + (broken ? 0 : 0.35), v + r);
}
export function brokenWall(S, x, z, a, l, h, rnd) { S.go(x, z, a); const n = Math.ceil(l / 1.4), c = shade(STONE, 1.05); let H = h; for (let i = 0; i < n; i++) { H = Math.max(0.4, Math.min(h, H + (rnd() - 0.52) * 2)); const u = -l / 2 + i * l / n; if (rnd() < 0.1) continue; S.box(u, -1, -0.35, u + l / n + 0.01, H, 0.35, c, L.rubble, true); if (rnd() < 0.3) S.g.on(0).set(0).ball(u + 0.4, H, 0, 0.5, 0.14, 0.42, 0x5d8a3c, 6); } }
/** Where the Blade stands. Six of them; the pillars and the ground are the realm's, the sword is the world's. */
function shrine(S, p, rnd) {
  const col = SIGILS[p.el].color, c = mixc(0xcfc7ba, col, 0.12); S.go(p.x, p.z, 0, p.y); const g = S.g; for (let i = 0; i < 4; i++) { const r = 17 - i * 3.2, y0 = -1.5 + i * 0.45; g.on(L.ashlar).cyl(0, y0 - 1, 0, r, y0 + 1.95, r, shade(c, 0.85 + i * 0.06), 28); const q = []; for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; q.push([p.x + Math.cos(a) * r, p.z + Math.sin(a) * r]); } S.solids.push(prism(q, "y", p.y - 2, p.y + y0 + 1.95, { kind: "stone" })); }
  g.on(0).set(0.85); for (const [r, w] of [[6.6, 0.16], [5.2, 0.08], [9.8, 0.1]]) for (let i = 0; i < 48; i++) { const a = i / 48 * TAU, b = (i + 1) / 48 * TAU, y = r > 7 ? 1.37 : 1.83; g.quad([Math.cos(a) * r, y, Math.sin(a) * r], [Math.cos(b) * r, y, Math.sin(b) * r], [Math.cos(b) * (r + w), y, Math.sin(b) * (r + w)], [Math.cos(a) * (r + w), y, Math.sin(a) * (r + w)].map((v) => v), col, [0, 1, 0]); }
  g.set(0); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.39; S.go(p.x, p.z, 0, p.y + 0.4); column(S, Math.cos(a) * 14, Math.sin(a) * 14, 5 + rnd() * 5, 0.75, rnd() < 0.55); }
  S.go(p.x, p.z, 0, p.y + 1.8); g.on(L.rock).ball(0, 0.1, 0, 1.9, 0.9, 1.7, STONE, 9, DARK, 0.2); S.solid(-1, 0, -1, 1, 1, 1); g.on(0).set(0.5, 1); blade(g, 0, 0.4, 0, 6.5, col); g.set(0); S.lamp(0, 4, 0, 18); S.spots.push({ role: "blade", x: p.x, z: p.z + 2.6, y: p.y + 1.8, yaw: 0, el: p.el }); S.spots.push({ role: "warden", x: p.x, z: p.z + 7, y: p.y + 1.4, yaw: 0, el: p.el });
}

/* ---------------------------------------------------------------
   Whole places
   --------------------------------------------------------------- */
/** Where the roads come into a place, as angles about its middle. */
export function gatesOf(p) { const out = []; for (const r of roadLines) { if (r.a !== p.id && r.b !== p.id) continue; const pts = r.a === p.id ? r.pts : r.pts.slice().reverse(); for (const q of pts) if (Math.hypot(q[0] - p.x, q[1] - p.z) > p.r * 0.93) { const a = Math.atan2(q[1] - p.z, q[0] - p.x); if (!out.some((b) => Math.abs(((a - b + Math.PI * 3) % TAU) - Math.PI) < 0.25)) out.push(a); break; } } return out; }
export const SHOPS = [{ role: "inn", sign: "inn" }, { role: "smith", sign: "smith" }, { role: "ink", sign: "ink" }, { role: "coach", sign: "coach" }, { role: "dye", sign: "dye" }];
export const ring = (n, f) => { for (let i = 0; i < n; i++) f(i / n * TAU, i); };

/* ---------------- where things stand in a square ----------------
 * A well in the middle, and round it whatever the place has: each asks for the side it would like and is given the nearest that is
 * out of every street's way and clear of its neighbours. They used to be put at fixed angles from the first gate, and a second road
 * came in through the guild, or behind the waystone, or under a mill. */
const off = (a, b) => ((a - b + Math.PI * 3) % TAU) - Math.PI, facing = (a) => Math.PI * 1.5 - a;
function plots(p) {
  const W = p.streets.ways, got = [], at = (r, a) => [p.x + Math.cos(a) * r, p.z + Math.sin(a) * r];
  /** Clear of the streets: `r` is how far out its front is and `half` half its width, so its near corner is what counts. */
  const clear = (a, r, half) => W.every((q) => { const d = Math.abs(off(a, q.a)); return d > Math.PI / 2 || r * Math.sin(d) - half * Math.cos(d) > q.w / 2 + 0.35; });
  const free = (a, r, half) => got.every((q) => Math.abs(q.r - r) > (q.deep || 3.6) || Math.abs(off(a, q.a)) > Math.atan(half / r) + Math.atan(q.half / q.r) + 0.8 / Math.max(r, q.r));
  return { W, at, free, clear, take(want, r, half, deep) { for (const f of [free, () => true]) for (let i = 0; i < 126; i++) { const a = want + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.05; if (clear(a, r, half) && f(a, r, half)) { got.push({ a, r, half, deep }); return a; } } return want; } };
}
/** Lamps where the streets leave the square, one each side, so that you can see from the well which way is out. */
const mouths = (S, P, r) => { for (const q of P.W) for (const s of [-1, 1]) { const a = q.a + s * Math.asin((q.w / 2 + 0.55) / r); if (P.free(a, r, 0.4) && P.clear(a, r, 0)) lampPost(S, ...P.at(r, a)); } };
/** People are scattered before anybody knows what will stand there. Whoever ended up inside something steps out of it. */
function stepOut(S) {
  // Use the same standing clearance as the layout check, including rotated walls.
  const W = makeWorld(), tr = newTrace();
  for (const b of S.solids) W.add(b);
  const inside = (x, y, z) => solidAt(W, x, y + 1.25, z, 0.35, 0.85, 0.35, tr);
  for (const s of S.spots) { if ((s.role !== "villager" && s.role !== "animal" && s.role !== "foe") || s.sit || !inside(s.x, s.y, s.z)) continue; for (let i = 1; i < 60; i++) { const r = 0.35 + i * 0.09, x = s.x + Math.cos(i * 2.4) * r, z = s.z + Math.sin(i * 2.4) * r, y = S.H(x, z); if (y > 0.5 && !inside(x, y, z)) { s.x = x; s.z = z; s.y = y; break; } } }
}
/** A room carried over a lane rests on the houses either side. Where one of them was never built, it gets a pair of posts to stand on. */
function shore(S) {
  const rooms = S.solids.filter((b) => b.np === 10 && b.kind === "wood" && Math.abs(b.max[1] - b.min[1] - 2.55) < 0.01 && b.min[1] > S.H((b.min[0] + b.max[0]) / 2, (b.min[2] + b.max[2]) / 2) + 2.5), walls = S.solids.filter((b) => b.max[1] - b.min[1] > 2.6);
  for (const b of rooms) { const q = b.planes, c = q[0], s = -q[2], hw = (q[3] + q[7]) / 2, hd = (q[11] + q[15]) / 2, U = (q[3] - q[7]) / 2, V = (q[11] - q[15]) / 2, x = U * c + V * s, z = V * c - U * s; for (const e of [-1, 1]) { const X = x + e * (hw + 0.4) * c, Z = z - e * (hw + 0.4) * s, y = b.min[1] - 1; if (walls.some((w) => { for (let k = 0; k < w.np; k++) if (w.planes[k * 4] * X + w.planes[k * 4 + 1] * y + w.planes[k * 4 + 2] * Z - w.planes[k * 4 + 3] > 0.3) return false; return true; })) continue; S.go(x, z, Math.atan2(s, c), b.min[1]); for (const v of [-1, 1]) { const u = e * (hw - 0.16), w = v * (hd - 0.2), [px, pz] = S.world(u, w); S.box(u - 0.13, S.H(px, pz) - S.y - 0.3, w - 0.13, u + 0.13, 0, w + 0.13, S.R.wood2, L.planks, "wood"); } } }
}
/* Streets as the houses see them: a hand wider than they are, because a house is square and the back corner of it leans in. */
const between = (p) => p.streets.ways.map((q) => ({ a: q.a, w: q.w + (p.t === "town" ? 0.7 : 1.5) })), dry = (S, p) => (x, z) => S.H(x, z) > 1 && byRoad(p, x, z) > 6.4;

const MAKE = {
  *town(S, p, rnd) {
    // the hall looks down the road you came in by, if there is room for it there
    const P = plots(p), { at } = P, main = p.gates[0] || 0, a = P.take(main + Math.PI, 15.5, 8.3, 14), [gx, gz] = at(21, a); guild(S, gx, gz, facing(a)); well(S, p.x, p.z); waystone(S, ...at(10.5, P.take(main + 0.5, 10.5, 1.8)));
    const stalls = [0, 1, 2, 3].map((i) => P.take(a + 2.5 + i * 0.42, 14, 2.3)), notice = P.take(a - 0.9, 13, 1.2);
    yield* district(S, p, rnd, { ways: between(p), ok: dry(S, p), rows: [[24, -1], [38.5, 1], [44, -1], [58.5, 1], [64, -1], [78.5, 1]], streets: [20, 41.2, 61.2, 81.5], keep: [[gx, gz, 11.5]], jobs: SHOPS.slice(), top: 3, poor: 0.12, gap: (r) => (r > 60 ? 0.26 : 0.05) });
    stalls.forEach((b, i) => stall(S, ...at(14, b), facing(b), i ? (i < 3 ? "vendor" : null) : "shop", [0xc8483c, 0x3f7fb8, 0xd8a03a, 0x5a9a58][i], rnd)); mouths(S, P, 18.5); board(S, ...at(13, notice), facing(notice));
    if (p.id === "aldermill" || p.id === "windlass") for (let i = 0; i < 3; i++) { const b = P.take(a + 2.6 + i * 0.35, 88, 4.4); mill(S, ...at(88, b), facing(b)); } crowd(S, p.x, p.z, 5, 16, 12, rnd); shore(S); stepOut(S);
  },
  *village(S, p, rnd) {
    const P = plots(p), { at } = P, R = p.r * 0.9, stone = P.take(0.52, 8.1, 1.8), wagon = P.take(2.85, 10.4, 1.7), notice = P.take(-1.35, 9.2, 1.2); well(S, p.x, p.z); waystone(S, ...at(8.1, stone));
    yield* district(S, p, rnd, { ways: between(p), ok: dry(S, p), rows: [[16, -1], [30, 1], [36, -1]], streets: [13, 33, 47], jobs: [{ role: "inn", sign: "inn" }, { role: "shop", sign: "shop" }], top: 2, low: 1, poor: 0.6, gap: (r) => (r > 31 ? 0.42 : 0.14), depth: 6.4 });
    if (p.id !== "lanternrow") mouths(S, P, 12.4); else for (const q of P.W) if (q.gate) for (let r = 12.4; r < p.r; r += 4.6) for (const s of [-1, 1]) lampPost(S, ...at(r, q.a + s * Math.asin((q.w / 2 + 0.2) / r))); // one street, forty lamps: places.js says so, and it had five
    if (p.realm === "hearth" || p.realm === "gale") { const b = P.take(2.98, R, 4.4); mill(S, ...at(R, b), facing(b)); } cart(S, ...at(10.4, wagon), 1.1); board(S, ...at(9.2, notice), facing(notice)); crowd(S, p.x, p.z, 4, 11, 7, rnd); S.go(p.x, p.z, 0); for (let i = 0; i < 5; i++) S.spot("animal", -10 + rnd() * 6, 7 + rnd() * 5, rnd() * 6, { beast: "hen" }); shore(S); stepOut(S);
  },
  *abandoned(S, p, rnd) {
    const P = plots(p), { at } = P; well(S, p.x, p.z); waystone(S, ...at(7.8, P.take(-2.447, 7.8, 1.8)));
    yield* district(S, p, rnd, { ways: between(p), ok: dry(S, p), rows: [[20, -1], [34, 1], [39.6, -1]], streets: [], keep: [[p.x - 20, p.z + 10, 3]], dead: true, jobs: [], top: 2, low: 1, poor: 0.5, gap: (r) => (r > 35 ? 0.45 : 0.2), depth: 6.4 });
    cart(S, ...at(9.4, P.take(0.559, 9.4, 1.7)), 2.1); for (let i = 0; i < 6; i++) { const a = P.take(rnd() * TAU, p.r * 0.88, 2.9); brokenWall(S, ...at(p.r * 0.88, a), rnd() * 3, 5, 2, rnd); } S.go(p.x, p.z, 0); ring(7, (a, i) => S.spot("foe", Math.cos(a) * (i % 2 ? 36.8 : 13.5), Math.sin(a) * (i % 2 ? 36.8 : 13.5), rnd() * 6, { foe: "hollow" })); S.spot("chest", -20, 10, 0); stepOut(S);
  },
  shrine(S, p, rnd) { shrine(S, p, rnd); waystone(S, p.x + 30, p.z + 6); around(S, p, ["perch", "cleft", "needle", "run", "perch", "hump", "cleft", "cover", "run", "cover"], SIGILS[p.el].color, 21, 31, mixc(mixc(S.R.wall, STONE, 0.6), SIGILS[p.el].color, 0.1)); },
  scar(S, p, rnd) { stones(S, p.x, p.z, 26, 6, 9, rnd, 0xc9a2ff); S.go(p.x, p.z, 0, p.y + 0.2); S.g.on(L.ashlar).cyl(0, -2, 0, 14, 0.3, 14, 0x6a6070, 24); S.spots.push({ role: "warden", x: p.x, z: p.z, y: p.y + 0.5, yaw: 0, el: "x" }); waystone(S, p.x + 60, p.z + 40); around(S, p, ["perch", "cleft", "needle", "run", "perch", "hump", "cleft", "needle", "cover", "run", "perch", "cover"], 0xc9a2ff, 19, 34, 0x6a6476); },
  tower(S, p, rnd) { tower(S, p.x, p.z, 4.4, 19, S.R.roof); S.go(p.x, p.z, 0); S.spot("book", 0, 7, 0, { lore: p.id }).spot("chest", 6, 3, 0); fire(S, p.x + 9, p.z + 6); },
  *academy(S, p, rnd) { yield* SCHOOL[p.school](S, p, rnd); },
  farm(S, p, rnd) { house(S, p.x, p.z, p.yaw, 7.5, 6, 1 + (rnd() < 0.4), rnd, { poor: rnd() < 0.6, lamp: true }); S.spot("villager", 0, 6, 0); S.spot("dog", 3, 6, 0); const c = Math.cos(p.yaw), s = Math.sin(p.yaw), at = (u, v) => [p.x + u * c + v * s, p.z - u * s + v * c]; const b = at(-13, -2); house(S, b[0], b[1], p.yaw + 1.57, 8, 6, 1, rnd, { poor: true, stone: true });
    for (let r = 0; r < 7; r++) for (let k = 0; k < 9; k++) { const q = at(-8 + k * 2.1, 13 + r * 1.9), h = S.H(q[0], q[1]); if (h < 1) continue; S.go(q[0], q[1], p.yaw, h); const gold = p.seed % 2; for (let i = 0; i < 4; i++) S.g.on(0).tube([{ p: [i * 0.42 - 0.6, -0.1, (i % 2) * 0.3], r: 0.05, c: gold ? 0xb8923a : 0x4f8a38 }, { p: [i * 0.42 - 0.55, 0.62, (i % 2) * 0.3 + 0.05], r: 0.09, c: gold ? 0xf0cc62 : 0x86c050 }, { p: [i * 0.42 - 0.5, 0.95, (i % 2) * 0.3 + 0.1], r: 0.02, c: gold ? 0xffe08a : 0xa8d868 }], 4); }
    fence(S, [at(-10, 11), at(11, 11), at(11, 27), at(-10, 27), at(-10, 13.5)]); cart(S, ...at(6, 6), p.yaw + 0.5); S.go(p.x, p.z, p.yaw); for (let i = 0; i < 3; i++) S.spot("animal", 12 + rnd() * 7, -6 + rnd() * 9, rnd() * 6, { beast: rnd() < 0.5 ? "cow" : "hen" }); thing(S, "barrel", 4.6, 2); thing(S, "crate", -4.8, 3); thing(S, "hay", 9, 3); },
  ruin(S, p, rnd) { const t = p.seed % 3; if (t === 0) { S.go(p.x, p.z, p.yaw); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) column(S, -8 + i * 4, s * 4.5, 3 + rnd() * 3.5, 0.5, rnd() < 0.6); S.g.on(L.ashlar).box(-10, -1.5, -6, 10, 0.12, 6, STONE); } else if (t === 1) { for (const [u, v, a, l] of [[0, -7, 0, 14], [-7, 0, 1.57, 14], [7, -2, 1.57, 9]]) { S.go(p.x, p.z, p.yaw); const [x, z] = S.world(u, v); brokenWall(S, x, z, p.yaw + a, l, 5, rnd); } S.go(p.x, p.z, p.yaw); } else { tower(S, p.x, p.z, 3.6, 6 + rnd() * 5, null, STONE); for (let i = 0; i < 3; i++) brokenWall(S, p.x + Math.cos(i * 2) * 11, p.z + Math.sin(i * 2) * 11, i, 7, 3, rnd); S.go(p.x, p.z, p.yaw); }
    S.spot("chest", 2.5, 5.5, 0); if (p.seed % 4 === 0) S.spot("book", -4, 5, 0, { lore: p.id }); const n = 2 + p.seed % 3; for (let i = 0; i < n; i++) S.spot("foe", Math.cos(i * 2.2) * 9, Math.sin(i * 2.2) * 9, i, { foe: "ruin" }); for (let i = 0; i < 3; i++) thing(S, "stone", Math.cos(i * 2.1 + 1) * 8, Math.sin(i * 2.1 + 1) * 8); },
  camp(S, p, rnd) { fire(S, p.x, p.z); const n = 3 + p.seed % 2, c = [0x9a6a48, 0x7a7a58, 0x8a5048, 0x6a6878][p.seed % 4]; for (let i = 0; i < n; i++) { const a = i / n * TAU + p.yaw; tent(S, p.x + Math.cos(a) * 7, p.z + Math.sin(a) * 7, Math.PI / 2 - a + Math.PI, c); } S.go(p.x, p.z, p.yaw); S.spot("chest", 3, -9, 0); for (let i = 0; i < n + 1; i++) S.spot("foe", Math.cos(i * 1.9) * 4, Math.sin(i * 1.9) * 4, i, { foe: "bandit" }); for (let i = 0; i < 4; i++) thing(S, i % 2 ? "crate" : "barrel", Math.cos(i * 1.3 + 0.6) * 10, Math.sin(i * 1.3 + 0.6) * 10); flag(S, 5, 0, 5, 4, 0x7a2a2a); },
  stones(S, p, rnd) { stones(S, p.x, p.z, 7.5, 7, 3.4, rnd, 0x8fd8ff); S.go(p.x, p.z, 0); S.spot("book", 0, 0, 0, { lore: "stones", line: p.line }); S.g.on(L.rubble).cyl(0, -0.3, 0, 0.9, 0.5, 0.75, STONE, 9); thing(S, "stone", 5, 4); thing(S, "stone", -4, 5); },
  gate(S, p, rnd) { S.go(p.x, p.z, p.yaw); const c = mixc(S.R.wall, STONE, 0.6); for (const s of [-1, 1]) { S.go(p.x, p.z, p.yaw); const [x, z] = S.world(s * 6.4, 0); tower(S, x, z, 2.3, 7.5, S.R.roof, c); S.go(p.x, p.z, p.yaw); S.box(s * 12 - 4, -2.5, -0.8, s * 12 + 4, 4.4, 0.8, c, L.ashlar, true); crenel(S, s * 12 - 4, s * 12 + 4, 4.4, 0.3, 0.8, c); } S.box(-4.6, 5.4, -1, 4.6, 7.4, 1, c, L.ashlar, true, 0, "B"); banner(S, 0, 7, 1.02, 1.5, 2.8, REALMS[p.a].roof, REALMS[p.a].el); banner(S, 0, 7, -1.02, 1.5, 2.8, REALMS[p.b].roof, REALMS[p.b].el, true); S.spot("toll", 2.6, 2.6, 0, { a: p.a, b: p.b }).spot("guard", -3, -2.4, Math.PI); lampPost(S, p.x + Math.cos(p.yaw) * 4 + 1, p.z + 5); fire(S, S.world(9, 5)[0], S.world(9, 5)[1]); },
  nest: buildDen_, shack: (S, p, rnd) => buildShack(S, p, rnd),
};
/* What stood up when the sword went in (arena.js). Its own dice, so that nothing else in the place is thrown differently for it; and it leaves the road alone. */
function around(S, p, want, glow, from, to, col) { ground(S, p, want, { col, lay: L.cliff, glow, from, to, moss: p.t === "scar" || p.el === "f" ? false : undefined, keep: [[p.x + 30, p.z + 6, 4]], ways: gatesOf(p).map((a) => [[p.x, p.z], [p.x + Math.cos(a) * p.r, p.z + Math.sin(a) * p.r], 3]) }, mulberry(hashStr(p.id) + 901)); }
function buildDen_(S, p, rnd) { return buildDen(S, p, rnd); } // dens.js and this file lean on each other, so it is asked for late
const NOTHING = () => {}; // put up elsewhere: the World Tree is tree.js
/** A place, a house at a time: a city is fifty milliseconds of sums on a good machine and a third of a second on a phone, and nobody may stand still for that.
 *  Whoever walks up to one takes a few steps of this each frame (towns.js); every step comes in the same order, so it is the same town. */
export function* raising(p, H) { const S = new Site(p, H), it = (CITY[p.form] || (p.t === "vista" ? VISTA : MAKE[p.t] || NOTHING))(S, p, mulberry(p.seed || hashStr(p.id)), H); if (it && it.next) yield* it; fingerpost(S); yield; return S.done(); }
/** The same, all at once: for the tools. */
export function buildPlace(p, H) { const it = raising(p, H); let r; do r = it.next(); while (!r.done); return r.value; }

/** A bridge: a stone back over the water, wide enough for a cart and an argument. */
export function buildBridge(b, H) {
  const S = new Site({ realm: "hearth", id: "br" }, H), l = Math.hypot(b.bx - b.ax, b.bz - b.az), a = Math.atan2(-(b.bz - b.az), b.bx - b.ax), dx = Math.cos(a) * bridgeApron, dz = -Math.sin(a) * bridgeApron;
  const ya = Math.max(1.2, H(b.ax - dx, b.az - dz)), yb = Math.max(1.2, H(b.bx + dx, b.bz + dz)), n = Math.max(3, Math.round(l / 7)), at = (t) => ya + (yb - ya) * t + Math.sin(t * Math.PI) * Math.min(4, l * 0.045) + 0.12, c = 0xb0a595;
  S.go((b.ax + b.bx) / 2, (b.az + b.bz) / 2, a, 0); const cs = Math.cos(a), sn = Math.sin(a), W = (u, y, v) => [S.x + u * cs + v * sn, y, S.z - u * sn + v * cs];
  // Close the exposed ends of the parapets and the lip above the road.
  const stone = S.g.on(L.ashlar);
  for (const side of [-1, 1]) {
    const u = side * (l / 2 + bridgeApron), y = at(side < 0 ? 0 : 1);
    const cap = (v, w, bottom, top) => stone.quad([u, bottom, side * w], [u, bottom, side * v], [u, top, side * v], [u, top, side * w], c);
    cap(-2.9, 2.9, y - 1.1, y);
    cap(-2.9, -2.5, y, y + 0.85);
    cap(2.5, 2.9, y, y + 0.85);
  }
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n, u0 = -l / 2 + l * t0 - (i ? 0 : bridgeApron), u1 = -l / 2 + l * t1 + (i < n - 1 ? 0 : bridgeApron), y0 = at(t0), y1 = at(t1), g = S.g.on(L.cobble); g.quad([u0, y0, 2.6], [u1, y1, 2.6], [u1, y1, -2.6], [u0, y0, -2.6], c); g.on(L.ashlar); for (const s of [-1, 1]) { const q = (p) => (s > 0 ? g.quad(...p, c) : g.quad(...p.reverse(), c)); q([[u0, y0 - 1.1, 2.9 * s], [u1, y1 - 1.1, 2.9 * s], [u1, y1 + 0.85, 2.9 * s], [u0, y0 + 0.85, 2.9 * s]]); q([[u0, y0 + 0.85, 2.5 * s], [u1, y1 + 0.85, 2.5 * s], [u1, y1 - 0.1, 2.5 * s], [u0, y0 - 0.1, 2.5 * s]]); g.quad(...(s > 0 ? [[u0, y0 + 0.85, 2.9], [u1, y1 + 0.85, 2.9], [u1, y1 + 0.85, 2.5], [u0, y0 + 0.85, 2.5]] : [[u0, y0 + 0.85, -2.5], [u1, y1 + 0.85, -2.5], [u1, y1 + 0.85, -2.9], [u0, y0 + 0.85, -2.9]]), shade(c, 1.1)); S.solids.push(makeBrush([W(u0, y0 - 1.1, 2.5 * s), W(u1, y1 - 1.1, 2.5 * s), W(u1, y1 - 1.1, 2.9 * s), W(u0, y0 - 1.1, 2.9 * s), W(u0, y0 + 0.85, 2.5 * s), W(u1, y1 + 0.85, 2.5 * s), W(u1, y1 + 0.85, 2.9 * s), W(u0, y0 + 0.85, 2.9 * s)], [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [3, 2, 6, 7], [0, 3, 7, 4], [1, 2, 6, 5]], { kind: "stone" })); } g.quad([u1, y1 - 1.1, 2.9], [u0, y0 - 1.1, 2.9], [u0, y0 - 1.1, -2.9], [u1, y1 - 1.1, -2.9], shade(c, 0.6));
    S.solids.push(makeBrush([W(u0, y0 - 1.1, -2.9), W(u1, y1 - 1.1, -2.9), W(u1, y1 - 1.1, 2.9), W(u0, y0 - 1.1, 2.9), W(u0, y0, -2.9), W(u1, y1, -2.9), W(u1, y1, 2.9), W(u0, y0, 2.9)], [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [3, 2, 6, 7], [0, 3, 7, 4], [1, 2, 6, 5]], { kind: "stone" }));
    const deep = H(...S.world(u0, 0)); if (i && deep < y0 - 2.5 && (y0 - deep < 26 || i % 2 === 0)) S.box(u0 - 1, deep - 3, -2.7, u0 + 1, y0 - 1, 2.7, shade(c, 0.85), L.ashlar, true, 0);
  }
  return S.done();
}
