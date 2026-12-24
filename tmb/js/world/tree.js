/* tree.js — the World Tree, and the other one.
 *
 * Seen from anywhere on the continent there is one tree. It stands on a hill of its own roots and goes up six hundred
 * metres. One of those roots is hollow: a cleft in the hillside leads down inside it, and at the bottom is a cavern with a second
 * tree hanging from the roof, growing down, made of light. It is the only lamp there: while you are under the hill the
 * sun, the sky and the air are all put aside and what is left comes from it, so everybody's face is lit from the tree's side.
 *
 * geo.js digs the hill, the pit and the lane (WORLD_TREE); nothing can stand lower than height(), so the pit is open to
 * the sky until this file lays a roof over it. Everything is written about (x, 0, z) of the trunk. The haze, the
 * telescope for looking from another country, the light that streams and the shared shapes are giant.js, written with the castle;
 * upgraded here with a sheet() that bends any surface and a rootway() that can be walked on. Plugged in by js/wilds.js. */
import * as THREE from "three"; import { S, on, emit } from "../state.js"; import { scene, Q, sun, hemi, followSun } from "../gfx.js"; import { U, paint } from "../paint.js"; import { Geo, shade, mixc } from "../mesh.js"; import { L } from "../surfaces.js"; import { makeBrush, prism } from "./brush.js"; import { WORLD_TREE as W0, surface, ground } from "./geo.js"; import { giantPaint, stand, hazeAt, streamMat, column, gon } from "./giant.js";
import { mulberry, clamp, damp, lerp, smooth, noise, TAU } from "../util.js"; import { hero, give, giveMat, giveXp, giveCoin, moveTo } from "../hero.js"; import * as I from "../items.js"; import * as foes from "../foes.js"; import * as mood from "../mood.js"; import * as menus from "../ui/menus.js"; import * as input from "../input.js"; import * as cam from "../camera.js"; import { banner } from "../ui/hud.js"; import { mote, puff } from "../magic/magicfx.js"; import { substance } from "../magic/substance.js"; import { shock } from "../feel.js";

const X = W0.x, Z = W0.z, TOP = W0.y, FLOOR = W0.pit.floor, PR = W0.pit.r, LVL = 42, WAIT = 7;
const BARK = 0x7a6248, DEEP = 0x4a3826, MOSS = 0x5d7a35, GOLD = 0xf0b648, PALE = 0xffe6a0;
let W = null, farM = null, farMat = null, near = null, steps = null, mats = null; export function init(world) { W = world; }

/* ---------------- the way in, every four metres ---------------- */
const LANE = []; { const l = W0.lane; for (let i = 0; i < l.length - 1; i++) for (const t of [0, 0.5]) LANE.push([lerp(l[i][0], l[i + 1][0], t) - X, lerp(l[i][1], l[i + 1][1], t), lerp(l[i][2], l[i + 1][2], t) - Z]); const e = l[l.length - 1], q = [e[0] - X, e[1], e[2] - Z], d = Math.hypot(q[0], q[2]); LANE.push(q, [q[0] * (1 - 4 / d), q[1], q[2] * (1 - 4 / d)]); }
const MOUTH = 6, DOOR = LANE.findIndex((p) => Math.hypot(p[0], p[2]) < PR + 1), DA = Math.atan2(LANE[DOOR][2], LANE[DOOR][0]);
const along = (i) => { const a = LANE[Math.max(0, i - 1)], b = LANE[Math.min(LANE.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1; return [(b[0] - a[0]) / l, (b[2] - a[2]) / l]; };

/* ---------------- shapes ---------------- */
/** Any surface at all: at(u, v) -> [x, y, z], u and v 0..1; its normals are found from its own slope. flip turns it inside out. */
function sheet(g, at, nu, nv, col, o) {
  o = o || {}; const P = [], ix = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(at(i / nu, j / nv)); const w = nu + 1, q = (i, j) => P[Math.min(nv, Math.max(0, j)) * w + (o.round ? (i + nu) % nu : Math.min(nu, Math.max(0, i)))];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = q(i - 1, j), b = q(i + 1, j), c = q(i, j - 1), d = q(i, j + 1), ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2], s = o.flip ? -1 : 1; let n = [(uy * vz - uz * vy) * s, (uz * vx - ux * vz) * s, (ux * vy - uy * vx) * s]; const l = Math.hypot(...n) || 1; n = n.map((e) => e / l); const p = P[j * w + i], k = col(p, n, i / nu, j / nv); ix.push(g.v(p[0], p[1], p[2], n[0], n[1], n[2], k)); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { if (o.skip && o.skip(P[j * w + i], P[(j + 1) * w + i + 1])) continue; const a = ix[j * w + i], b = ix[j * w + i + 1], c = ix[(j + 1) * w + i], d = ix[(j + 1) * w + i + 1]; o.flip ? g.i.push(a, c, b, b, c, d) : g.i.push(a, b, c, b, d, c); }
}
/** A stretch of root you can stand on, as a brush: eight-sided, flat along the top. */
function limb(a, b, ra, rb) {
  const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l, v = []; for (const [p, r] of [[a, ra], [b, rb]]) for (const [s, y] of [[-0.95, -0.1], [-0.74, 0.64], [-0.3, 0.95], [0.3, 0.95], [0.74, 0.64], [0.95, -0.1], [0.5, -0.85], [-0.5, -0.85]]) v.push([p[0] + X + nx * s * r, p[1] + y * r, p[2] + Z + nz * s * r]);
  return makeBrush(v, [[0, 1, 2, 3, 4, 5, 6, 7], [8, 9, 10, 11, 12, 13, 14, 15], ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i, (i + 1) % 8, 8 + (i + 1) % 8, 8 + i])], { kind: "wood" });
}
/** A root along a path of [x, y, z, r]: drawn round, knotted and mossy; a brush for each stretch if solids is given. */
function rootway(g, pts, seg, o) {
  o = o || {}; const tint = o.c || BARK; g.on(o.lay == null ? L.bark : o.lay); g.tube(pts.map((p, i) => ({ p: [p[0], p[1], p[2]], r: p[3] * (1 + 0.09 * Math.sin(i * 2.3)), c: o.cf ? o.cf(p, i) : shade(mixc(tint, MOSS, o.moss ? 0.35 + 0.25 * Math.sin(i * 1.7) : 0), 0.82 + 0.22 * (i % 2)) })), seg);
  if (o.solids) for (let i = 1; i < pts.length; i++) o.solids.push(limb(pts[i - 1], pts[i], pts[i - 1][3], pts[i][3])); g.on(0);
}

/* ---------------- the tree everybody knows ---------------- */
const TRUNK = [[-8, 44, 0.5], [0, 38, 0.46], [10, 31, 0.36], [26, 26.5, 0.24], [60, 23.5, 0.16], [120, 21.5, 0.12], [190, 20.5, 0.1], [260, 19.5, 0.1], [330, 16.5, 0.1], [400, 12.5, 0.08], [470, 7.5, 0.05], [540, 2.5, 0]];
const flute = (a, y, k) => 1 + k * (0.6 * Math.cos(7 * (a - DA) + y * 0.006) + 0.25 * Math.cos(16 * a + 1 + y * 0.012) + 0.15 * Math.cos(29 * a + 2));
/* Boughs: [height on the trunk, which way, how long, how thick]. The first is the one the wind sets you down on. */
const BOUGH = [[186, DA + 2.5, 290, 11], [206, DA + 4.4, 330, 12], [226, DA + 0.7, 320, 12], [246, DA + 3.4, 340, 12], [264, DA + 5.4, 320, 11], [284, DA + 1.6, 325, 11], [306, DA + 4.0, 290, 10], [328, DA + 0.1, 280, 10], [352, DA + 2.5, 250, 9], [380, DA + 4.8, 215, 8], [410, DA + 1.1, 175, 6.5], [444, DA + 3.3, 130, 5]];
const boughAt = ([y, a, l, r], t) => { const w = a + 0.35 * Math.sin(t * 3 + y) * t, d = 12 + l * t; return [Math.cos(w) * d, TOP + y + l * (0.3 * t - 0.12 * t * t) + (t < 0.4 ? 0 : 3 * Math.sin(t * 9)), Math.sin(w) * d, r * (1.12 - 0.9 * t)]; };
const twigs = () => { const l = []; BOUGH.forEach((b, i) => { for (const [t, side, len] of [[0.42, 1, 0.42], [0.58, -1, 0.4], [0.76, 1, 0.3]]) { const p = boughAt(b, t), a = b[1] + side * 0.95, d = b[2] * len; l.push([p, [p[0] + Math.cos(a) * d * 0.55, p[1] + d * 0.24, p[2] + Math.sin(a) * d * 0.55, p[3] * 0.5], [p[0] + Math.cos(a) * d, p[1] + d * 0.42, p[2] + Math.sin(a) * d, p[3] * 0.18], i]); } }); return l; };
function clumps() {
  const o = [], T = twigs(); BOUGH.forEach((b, i) => { for (const [t, k] of !i ? [[1.06, 0.8]] : /* the first is kept clear, to look out from */ [[0.52, 0.8], [0.78, 1], [1.02, 0.85]]) { const p = boughAt(b, t); o.push([p[0], p[1] + 14, p[2], (44 + b[2] * 0.07) * k]); } }); for (const t of T) { if (!t[3]) continue; o.push([t[2][0], t[2][1] + 6, t[2][2], 38 + (t[3] * 7) % 16], [t[1][0], t[1][1] + 16, t[1][2], 30 + (t[3] * 5) % 14]); } for (let i = 0; i < 15; i++) { const a = i * 2.4, d = 22 + (i % 5) * 26; o.push([Math.cos(a) * d, TOP + 535 - d * 0.62 + (i * 17) % 34, Math.sin(a) * d, 50 - (i % 4) * 4]); } o.push([0, TOP + 566, 0, 40]); return o;
}
/** All of it in one drawing, near or far: some twenty thousand triangles. */
function crown() {
  const g = new Geo(), rnd = mulberry(311); g.on(L.bark).loft(TRUNK.map(([y, r, k]) => ({ x: 0, y: TOP + y, z: 0, rx: r, rz: r, cf: (cs, sn) => { const a = Math.atan2(sn, cs), f = flute(a, y, 1); return shade(mixc(BARK, MOSS, 0.3 * smooth(90, 0, y)), 0.5 + 0.42 * f); }, rf: (cs, sn, a) => { const q = r * flute(a, y, k); return [cs * q, sn * q]; } })), 84, { open: true });
  BOUGH.forEach((b) => g.tube(Array.from({ length: 9 }, (_, i) => { const p = boughAt(b, i / 8); return { p: [p[0], p[1], p[2]], r: p[3], c: shade(BARK, 0.72 + 0.2 * (i % 2)) }; }), 9)); for (const [a, b, c, i] of twigs()) if (i) g.tube([a, b, c].map((p) => ({ p: [p[0], p[1], p[2]], r: p[3], c: shade(BARK, 0.75) })), 6); g.on(0);
  for (const [x, y, z, r] of clumps()) {
    const high = smooth(TOP + 170, TOP + 580, y), out = Math.hypot(x, z) / 240, lo = mixc(0x2c4a26, 0x4a5a26, high), hi = mixc(0x7f9a3a, 0xe0b848, clamp(high * 0.75 + rnd() * 0.3, 0, 1)); g.on(L.leafy).ball(x, y, z, r * 0.92, r * 0.44, r * 0.92, mixc(lo, hi, 0.3), 9, shade(lo, 0.55), 0.24); g.on(0);
    const n = Math.round(26 + r * 0.45); for (let i = 0; i < n; i++) { const u = 1 - 2 * (i + 0.5) / n, a = i * 2.39996 + x, k = Math.sqrt(1 - u * u), nx = Math.cos(a) * k, nz = Math.sin(a) * k, j = 0.86 + rnd() * 0.34, px = x + nx * r * j, py = y + u * r * 0.5 * j - (1 - u) * r * 0.05, pz = z + nz * r * j, up = clamp(u * 0.5 + 0.5, 0, 1); g.card(px, py, pz, r * (0.24 + rnd() * 0.2), [nx + rnd() * 0.5 - 0.25, u + 0.35, nz + rnd() * 0.5 - 0.25], [rnd() - 0.5, 1, rnd() - 0.5], [0, 5, 1][i % 3], mixc(lo, hi, clamp(up * 0.95 + rnd() * 0.18 - 0.08 + out * 0.05, 0, 1)), () => { const l = Math.hypot(nx, u + 0.3, nz) || 1; return [nx / l, (u + 0.3) / l, nz / l]; }); }
    for (let i = 0; i < 3; i++) { const a = rnd() * TAU; g.set(1.95).ball(x + Math.cos(a) * r * 0.8, y - r * (0.45 + rnd() * 0.3), z + Math.sin(a) * r * 0.8, 1.7, 2.3, 1.7, PALE, 5).set(0); }
  } return g.build();
}

/* ---------------- what stands on the hill ---------------- */
const UP = { a: DA + 2.5, r: 66, w: 6.5 }; UP.x = Math.cos(UP.a) * UP.r - Math.sin(UP.a) * 14; UP.z = Math.sin(UP.a) * UP.r + Math.cos(UP.a) * 14;
const outer = () => {
  const g = new Geo(), so = [], hue = (x, z, h) => { const o = ground(x + X, z + Z, h, 1); return o.c; };
  // the lid: turf, and under it a stone's worth of earth to stand on
  g.on(L.grass); sheet(g, (u, v) => { const r = 20 + v * 68, a = u * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r, s = surface(x + X, z + Z); return [x, lerp(TOP + 0.03 + noise(x / 9, z / 9, 5) * 0.12, s + 0.07, smooth(76, 85, r)), z]; }, 60, 12, (p) => shade(hue(p[0], p[2], TOP), 0.95 + 0.1 * noise(p[0] / 7, p[2] / 7, 6)), { round: true, flip: true }); g.on(0);
  so.push(prism(gon(X, Z, 83, 24), "y", TOP - 5, TOP, { kind: "grass" }), prism(gon(X, Z, 31, 14), "y", TOP - 1, TOP + 12, { kind: "wood" }), prism(gon(X, Z, 24, 14), "y", TOP + 12, TOP + 190, { kind: "wood" }), prism(gon(X, Z, 20, 12), "y", TOP + 190, TOP + 420, { kind: "wood" }));
  for (let i = 0; i < 9; i++) so.push(limb(boughAt(BOUGH[0], 0.04 + i * 0.1), boughAt(BOUGH[0], 0.14 + i * 0.1), boughAt(BOUGH[0], 0.04 + i * 0.1)[3], boughAt(BOUGH[0], 0.14 + i * 0.1)[3])); // the one bough you can walk out on
  // six roots over the hill; the seventh is the one with the way in it
  for (let i = 1; i < 7; i++) { const a = DA + i * TAU / 7, n = 11, len = 118 + (i * 37) % 50, pts = []; for (let k = 0; k <= n; k++) { const t = k / n, w = a + 0.3 * Math.sin(t * 4 + i) * t, d = 31 + len * t, x = Math.cos(w) * d, z = Math.sin(w) * d; pts.push([x, lerp(TOP + 5, surface(x + X, z + Z) - 0.4 - 1.4 * t, smooth(0, 0.35, t)) + Math.sin(t * 8 + i) * 1.3 * (1 - t), z, 7.6 * (1 - t) * (1 - t * 0.35) + 1.1]); } rootway(g, pts, 10, { moss: true, solids: so }); const m = pts[5]; for (const s of [-1, 1]) { const q = []; for (let k = 0; k < 5; k++) { const d = k * 9, w = a + s * 0.75, x = m[0] + Math.cos(w) * d, z = m[2] + Math.sin(w) * d; q.push([x, k ? surface(x + X, z + Z) + 0.6 - k * 0.45 : m[1], z, 2.7 - k * 0.56]); } rootway(g, q, 7, { moss: true, solids: so }); } }
  // the seventh: a hill of bark laid along the lane, thicker as it nears home
  const top = (i) => 5.2 + 5 * i / DOOR, wide = (i) => 11.6 + 3.4 * i / DOOR, sur = LANE.map((p, i) => { const [tx, tz] = along(i); return Math.max(surface(p[0] + X, p[2] + Z), surface(p[0] - tz * 9 + X, p[2] + tx * 9 + Z) - 1, surface(p[0] + tz * 9 + X, p[2] - tx * 9 + Z) - 1); });
  const last = LANE.length - 1, arch = (i, a, k) => { const p = LANE[i], [tx, tz] = along(i), w = wide(i) * k * (1 + 0.05 * Math.sin(a * 9 + i * 0.7)), y0 = sur[i] - 2.6, c = Math.cos(a) * w, h = Math.sin(a) * (top(i) + 2.6) * (0.94 + 0.08 * Math.sin(i * 1.3 + a * 5)); return [p[0] - tz * c, y0 + h, p[2] + tx * c]; };
  g.on(L.bark); sheet(g, (u, v) => arch(Math.min(last, MOUTH - 1 + Math.round(v * (last - MOUTH + 1))), Math.PI * (1.12 - u * 1.24), 1), 14, last - MOUTH + 1, (p, n, u) => { const f = 0.62 + 0.3 * Math.abs(Math.sin(u * 23 + p[0] * 0.05)); return shade(mixc(BARK, MOSS, clamp(n[1] * 0.9 - 0.25, 0, 0.6)), f); }); g.on(0);
  for (let i = MOUTH; i < last; i++) { const [a, b] = [i, i + 1].map((j) => { const p = LANE[j], [tx, tz] = along(j), c = p[1] + 7.3, s = Math.max(sur[j] - 5, c + 0.4), t = Math.max(sur[j] + top(j) - 0.2, c + 3); return [[-wide(j), s], [-wide(j) * 0.86, lerp(s, t, 0.62)], [-wide(j) * 0.45, t], [wide(j) * 0.45, t], [wide(j) * 0.86, lerp(s, t, 0.62)], [wide(j), s], [5.5, c], [-5.5, c]].map(([u, y]) => [p[0] - tz * u + X, y, p[2] + tx * u + Z]); }); so.push(makeBrush([...a, ...b], [[0, 1, 2, 3, 4, 5, 6, 7], [8, 9, 10, 11, 12, 13, 14, 15], ...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => [k, (k + 1) % 8, 8 + (k + 1) % 8, 8 + k])], { kind: "wood" })); }
  // the lips of the cleft, and what has grown across it
  const M0 = MOUTH - 1, mp = LANE[M0], [tx, tz] = along(M0), at = (u, y, f) => [mp[0] - tz * u + tx * (f || 0), y, mp[2] + tx * u + tz * (f || 0)]; g.on(L.bark); for (let k = 0; k < 14; k++) { const a = Math.PI * (1.12 - k / 14 * 1.24), b = Math.PI * (1.12 - (k + 1) / 14 * 1.24), i0 = inner(M0, a), i1 = inner(M0, b); g.quad(i0, i1, arch(M0, b, 1), arch(M0, a, 1), shade(DEEP, 1.1)); g.quad(arch(M0, a, 1), arch(M0, b, 1), i1, i0, shade(DEEP, 1.1)); }
  for (const s of [-1, 1]) rootway(g, [[...at(s * 8.6, mp[1] - 2, -5), 1.5], [...at(s * 6.6, mp[1] + 3, -2.5), 1.4], [...at(s * 5, mp[1] + 7.4, -1), 1.2], [...at(s * 1.5, mp[1] + 9.4, 0), 1.1], [...at(-s * 4, mp[1] + 10.4, 1), 0.7]], 8, { moss: true });
  const rnd = mulberry(5); for (let i = 0; i < 74; i++) { const u = (rnd() * 2 - 1) * 5.6, drop = rnd() * (3.4 + Math.abs(u) * 0.55), f = -1.6 - rnd() * 1.2, p = at(u, mp[1] + 8.3 - drop, f); g.card(p[0], p[1], p[2], 0.75 + rnd() * 0.6, [-tx + rnd() * 0.5 - 0.25, 0.2, -tz + rnd() * 0.5 - 0.25], [0, 1, 0], rnd() < 0.7 ? 6 : 3, mixc(0x3a5a2a, 0x7a9a44, rnd())); }
  return { g, so, leaf: true };
};

/* ---------------- inside the root ---------------- */
/** The hollow of it at lane step i, a turned from one foot (just past pi) over the top to the other (just under 0). */
function inner(i, a) { const p = LANE[i], [tx, tz] = along(i), open_ = smooth(DOOR - 8, DOOR, i), w = 5.6 + open_ * 1.6 + 0.35 * Math.sin(i * 1.9) + 0.4 * noise(i * 0.7, a * 2, 3), h = 7.5 + open_ * 1.6 + 0.5 * noise(i * 0.5, a * 1.6, 4), c = Math.cos(a) * w, y = Math.sin(a) * h; return [p[0] - tz * c, p[1] - 0.1 + y, p[2] + tx * c]; }
const passage = () => {
  const g = new Geo(), n = DOOR - MOUTH + 1; g.on(L.pinebark); sheet(g, (u, v) => inner(MOUTH - 1 + Math.round(v * n), Math.PI * (1.09 - u * 1.18)), 26, n, (p, m, u, v) => { const warm = smooth(0.72, 1, v), k = 0.55 + 0.35 * Math.abs(Math.sin(u * 19 + v * 40)); return shade(mixc(mixc(DEEP, 0x5a4a3c, 0.5), 0xc08a3c, warm * 0.55), k); }, { flip: true }); g.on(0);
  const rnd = mulberry(91); // hoops of old wood, threads hanging, and small lights that are only mushrooms
  for (let i = MOUTH + 3; i < DOOR - 1; i += 5) rootway(g, Array.from({ length: 8 }, (_, k) => { const q = inner(i, Math.PI * (1.08 - k / 7 * 1.16)), p = LANE[i]; return [lerp(q[0], p[0], 0.05), q[1] - 0.1, lerp(q[2], p[2], 0.05), 0.36 + 0.14 * Math.sin(k + i)]; }), 6, { c: DEEP });
  for (let i = MOUTH + 1; i < DOOR; i++) for (let k = 0; k < 2; k++) { const q = inner(i, Math.PI * (0.25 + rnd() * 0.5)), l = 0.5 + rnd() * 2; g.on(L.bark).tube([{ p: q, r: 0.07, c: DEEP }, { p: [q[0] + 0.1, q[1] - l * 0.6, q[2]], r: 0.05, c: DEEP }, { p: [q[0], q[1] - l, q[2] + 0.15], r: 0.01, c: BARK }], 4).on(0); }
  for (let i = MOUTH + 4; i < DOOR; i += 2) { const t = (i - MOUTH) / n, s = rnd() < 0.5 ? 1 : 0, col = mixc(0x5fd8d0, 0xffc860, smooth(0.35, 0.9, t)); for (let k = 0; k < 6; k++) { const q = inner(i, Math.PI * (s ? 0.02 + rnd() * 0.05 : 0.93 + rnd() * 0.05)), p = LANE[i], x = lerp(q[0], p[0], 0.24 + rnd() * 0.14), z = lerp(q[2], p[2], 0.24 + rnd() * 0.14), y = p[1], h = 0.18 + rnd() * rnd() * 1.3; g.set(0.15).cyl(x, y, z, 0.05, y + h, 0.035, 0xd8d0b8, 5).set(0.85).loft([[h - 0.04, 0.24], [h + 0.06, 0.22], [h + 0.16, 0.1], [h + 0.19, 0.01]].map(([y1, r]) => ({ x, y: y + y1, z, rx: r * (0.5 + h), rz: r * (0.5 + h), c: col })), 7).set(0); } }
  return { g, so: [] };
};

/* ---------------- the cavern ---------------- */
const bowl = [[-1.6, 78.4], [FLOOR + 3, 77.6], [18, 76.4], [36, 76], [56, 74.6], [70, 69.5], [80, 60], [88, 45], [93, 28], [95.5, 12], [96.2, 1]], bowlR = (y) => { for (let i = 1; i < bowl.length; i++) if (y <= bowl[i][0]) return lerp(bowl[i - 1][1], bowl[i][1], (y - bowl[i - 1][0]) / (bowl[i][0] - bowl[i - 1][0])); return 1; };
const lit = (p, n, base, k) => { const dx = -p[0], dy = 48 - p[1], dz = -p[2], d = Math.hypot(dx, dy, dz), f = Math.max(0, (n[0] * dx + n[1] * dy + n[2] * dz) / d); return mixc(shade(base, 0.62), mixc(base, GOLD, 0.55), clamp(f * (k || 0.8) * smooth(110, 30, d), 0, 1)); };
const cavern = () => {
  const g = new Geo(), so = [], rnd = mulberry(404), dq = Math.hypot(LANE[DOOR][0], LANE[DOOR][2]); g.on(L.cliff);
  sheet(g, (u, v) => { const f = v * (bowl.length - 1), i = Math.min(bowl.length - 2, Math.floor(f)), t = f - i, y = lerp(bowl[i][0], bowl[i + 1][0], t), a = u * TAU, r0 = lerp(bowl[i][1], bowl[i + 1][1], t), k = smooth(0, 12, r0), n = (noise(Math.cos(a) * 5 + 9, y / 13 + Math.sin(a) * 5, 7) * 3.4 + noise(Math.cos(a) * 14, y / 5 + Math.sin(a) * 14, 8) * 1.3 + 1.1 * Math.sin(a * 21 + y * 0.06)) * k, r = r0 - Math.max(-0.6, n); return [Math.cos(a) * r, y - 0.6 * n * smooth(60, 90, y), Math.sin(a) * r]; }, 120, 40, (p, n) => lit(p, n, shade(0x7a6a5c, 0.72 + 0.3 * noise(p[0] / 6, p[1] / 6 + p[2] / 6, 9)), 0.75), { round: true, flip: false, skip: (p) => { const a = Math.atan2(p[2], p[0]) - DA, d = Math.atan2(Math.sin(a), Math.cos(a)) * dq; return Math.abs(d) < 8 && p[1] < LANE[DOOR][1] + 9; } }); g.on(0);
  // the shoulder of the dome, to bump your head on
  for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, b = (i + 1) / 16 * TAU, q = [[74, 60], [90, 60], [90, 97], [34, 97]], v = []; for (const e of [a, b]) for (const [r, y] of q) v.push([X + Math.cos(e) * r, y, Z + Math.sin(e) * r]); so.push(makeBrush(v, [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], { kind: "stone" })); }
  // a lip of root round the door
  { const p = LANE[DOOR], [tx, tz] = along(DOOR); for (const [k, r] of [[1.08, 1.3], [1.24, 0.9]]) rootway(g, Array.from({ length: 25 }, (_, i) => { const a = Math.PI * (1.08 - i / 24 * 1.16), w = 7.4 * k, h = 9.2 * k; return [p[0] - tz * Math.cos(a) * w + tx * (k - 1) * 9, p[1] - 0.3 + Math.sin(a) * h, p[2] + tx * Math.cos(a) * w + tz * (k - 1) * 9, r * (1 + 0.2 * Math.sin(i * 0.8 + k))]; }), 8, { cf: (q) => lit(q, [tx, 0.2, tz], BARK, 1) }); }
  // old roots down the walls and out over the floor, and the great one that goes round and up
  for (let i = 0; i < 15; i++) { const a = DA + 0.32 + i / 15 * (TAU - 0.4), h = 34 + rnd() * 42, w = rnd() * 0.5 - 0.25, pts = []; for (let k = 0; k <= 18; k++) { const t = k / 18, y = t < 0.62 ? h * (1 - Math.pow(t / 0.62, 1.6)) + FLOOR + 2.6 * (t / 0.62) : FLOOR + 2.6 * (1 - (t - 0.62) / 0.38) - 0.8 * (t - 0.62), r = t < 0.62 ? bowlR(y) - 1.6 - 3 * t : 70 - (t - 0.62) / 0.38 * (16 + (i * 7) % 15), b = a + w * t + 0.04 * Math.sin(t * 13 + i); pts.push([Math.cos(b) * r, y, Math.sin(b) * r, (2.5 - 1.7 * t) * (0.8 + (i % 3) * 0.2)]); } rootway(g, pts, 8, { cf: (p) => lit(p, [-p[0] / 80, 0.3, -p[2] / 80], shade(BARK, 0.95), 1.1) }); for (let k = 12; k < 18; k++) if (pts[k][3] > 0.7) so.push(limb(pts[k], pts[k + 1], pts[k][3], pts[k + 1][3])); }
  rootway(g, SPIRAL, 10, { solids: so, cf: (p, i) => shade(lit(p, [-p[0] / 70, 0.5, -p[2] / 70], mixc(BARK, MOSS, 0.12 + 0.12 * Math.sin(i)), 1.2), 0.92 + 0.12 * (i % 2)) }); for (let i = 4; i < SPIRAL.length - 6; i += 4) { const p = SPIRAL[i], a = Math.atan2(p[2], p[0]), r = bowlR(p[1]); rootway(g, [[p[0], p[1] - 1, p[2], 1.5], [Math.cos(a) * (r + p[3]) * 0.94, p[1] + 1.5, Math.sin(a) * (r + p[3]) * 0.94, 1.1], [Math.cos(a) * (r + 1), p[1] + 7, Math.sin(a) * (r + 1), 1.4]], 6, { cf: (q) => lit(q, [0, 1, 0], BARK, 0.8) }); }
  // the shore: stones, moss that has learned to glow, and the leaves that came down before they learned to go up
  for (let i = 0; i < 60; i++) { const a = rnd() * TAU, d = 33 + rnd() * 38, x = Math.cos(a) * d, z = Math.sin(a) * d, s = 0.3 + rnd() * rnd() * 2.6; if (Math.abs(Math.atan2(Math.sin(a - DA), Math.cos(a - DA))) * d < 9) continue; g.on(L.rock).ball(x, FLOOR + s * 0.15, z, s, s * 0.7, s * 0.85, lit([x, FLOOR + 1, z], [-x / d * 0.6, 0.7, -z / d * 0.6], 0x7f766c, 0.9), 7, shade(0x5a5048, 0.7), 0.18).on(0); if (s > 1) so.push(prism(gon(x + X, z + Z, s * 0.85, 7, a), "y", FLOOR - 1, FLOOR + s * 0.75, { kind: "stone" })); }
  for (let i = 0; i < 250; i++) { const a = rnd() * TAU, d = 31 + rnd() * rnd() * 44, x = Math.cos(a) * d, z = Math.sin(a) * d; g.set(0.32).card(x, FLOOR + 0.07 + (i % 5) * 0.012, z, 0.3 + rnd() * 0.4, [rnd() * 0.3 - 0.15, 1, rnd() * 0.3 - 0.15], [Math.cos(i), 0, Math.sin(i)], 5, mixc(0xd89a30, 0xffe28a, rnd())).set(0); }
  for (let i = 0; i < 46; i++) { const a = rnd() * TAU, d = 34 + rnd() * 40, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.3 + rnd() * 1.1; g.set(0.12).cyl(x, FLOOR - 0.1, z, 0.09, FLOOR + h, 0.06, 0xe0d4b8, 5).set(0.8).loft([[h - 0.1, 0.55], [h + 0.08, 0.5], [h + 0.32, 0.26], [h + 0.4, 0.01]].map(([y, r]) => ({ x, y: FLOOR + y, z, rx: r * (0.4 + h * 0.6), rz: r * (0.4 + h * 0.6), c: i % 4 ? 0xffc860 : 0x7fe8d8 })), 8).set(0); }
  // six stones, each with the shape of a sword cut out of it, and a seventh with nothing cut
  for (let i = 0; i < 7; i++) { const [x, z, a] = SLAB(i); g.place(x, FLOOR - 0.3, z, Math.PI / 2 - a + Math.PI, 1, -0.06).on(L.ashlar).box(-1.15, 0, -0.45, 1.15, 4.6 + (i % 3) * 0.3, 0.45, lit([x, 6, z], [-Math.cos(a), 0, -Math.sin(a)], 0x9a9084, 1), 0.12); if (i < 6) { g.on(0).set(0.9); const c = [0xff8a4a, 0x5ab8ff, 0x8af0c8, 0xd8a860, 0xfff0b0, 0xa884f0][i]; g.box(-0.13, 0.9, 0.42, 0.13, 3.3, 0.47, c).box(-0.5, 3.1, 0.42, 0.5, 3.26, 0.47, c).box(-0.07, 3.26, 0.42, 0.07, 3.95, 0.47, c).set(0); } g.at(null).on(0); so.push(prism(gon(x + X, z + Z, 1.1, 6), "y", FLOOR - 1, FLOOR + 4.5, { kind: "stone" })); }
  return { g, so, leaf: true };
};
const SLAB = (i) => { const a = DA + Math.PI + (i - 3) * 0.24, r = i === 3 ? 40 : 38; return [Math.cos(a) * r, Math.sin(a) * r, a]; };
/* The way up: from beside the door, once and a quarter round, and in along a bough to the place where the branches start. */
const SPIRAL = []; { const n = 50; for (let i = 0; i <= n; i++) { const t = i / n, a = DA + 0.34 + t * TAU * 1.22, r = 69 - 3 * smooth(0, 0.2, t) - 8 * smooth(0.6, 1, t); SPIRAL.push([Math.cos(a) * r, FLOOR - 2.7 + 46 * Math.pow(t, 1.06), Math.sin(a) * r, 3.1]); } const e = SPIRAL[n], a = Math.atan2(e[2], e[0]); for (let i = 1; i <= 7; i++) { const t = i / 7, r = lerp(58, 11, t), b = a + 0.16 * Math.sin(t * Math.PI); SPIRAL.push([Math.cos(b) * r, e[1] + 3 * Math.sin(t * Math.PI) - 1.4 * t, Math.sin(b) * r, 3.1 - 0.3 * t]); } }
const NEST = SPIRAL[SPIRAL.length - 1], NESTY = NEST[1] + NEST[3] * 0.95;

/* ---------------- the tree that grows down ---------------- */
const golden = () => {
  const g = new Geo(), so = [], rnd = mulberry(77), skin = (k) => (cs, sn) => { const f = Math.cos(9 * Math.atan2(sn, cs) + k); return mixc(0xa86a1c, 0xffd878, clamp(f * 0.5 + 0.5, 0, 1)); };
  const T = [[97, 19], [93, 12.5], [86, 9.4], [74, 8.2], [62, 7.6], [52, 7], [43, 5.8], [34, 4.2], [26, 2.4], [19, 0.9], [14.5, 0.1]].reverse(); g.on(L.bark).set(0.2).loft(T.map(([y, r]) => ({ x: Math.sin(y * 0.09) * 1.5, y, z: Math.cos(y * 0.07) * 1.5, rx: r, rz: r, cf: skin(y * 0.09), rf: (cs, sn, a) => { const q = r * (1 + 0.16 * Math.cos(9 * a + y * 0.09) + 0.05 * Math.cos(20 * a)); return [Math.sin(y * 0.09) * 1.5 + cs * q, Math.cos(y * 0.07) * 1.5 + sn * q]; } })), 46, { open: true });
  so.push(prism(gon(X, Z, 7.8, 12), "y", 44, 97, { kind: "wood" }), prism(gon(X, Z, 5, 8), "y", 30, 44, { kind: "wood" }), prism(gon(X, Z, 13, 14), "y", NESTY - 2.4, NESTY, { kind: "wood" }));
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, pts = []; for (let k = 0; k < 8; k++) { const r = 8 + k * (6 + (i % 3)), y = 95.6 - 0.004 * r * r - (r > 28 ? (r - 28) * 0.42 : 0) - 1.2; pts.push({ p: [Math.cos(a + 0.05 * Math.sin(k * 1.4 + i) * k) * r, y, Math.sin(a + 0.05 * Math.sin(k * 1.4 + i) * k) * r], r: 3 - k * 0.38, c: k % 2 ? 0xd89a38 : 0xb87a24 }); } g.set(0.3 - 0.02 * i % 0.1).tube(pts, 7); }
  // a shelf of knotted wood round the trunk where the great root arrives
  g.set(0.2).loft([[NESTY - 4.5, 7.5], [NESTY - 1.6, 12.6], [NESTY - 0.3, 13.6], [NESTY, 13.2], [NESTY + 0.02, 5]].map(([y, r], j) => ({ x: 0, y, z: 0, rx: r, rz: r, c: j > 2 ? 0xc8903c : 0x9a6424, rf: (cs, sn, a) => { const q = r * (j > 3 ? 1 : 1 + 0.05 * Math.sin(a * 13)); return [cs * q, sn * q]; } })), 40, { open: true });
  const tips = []; for (let i = 0; i < 24; i++) { const y0 = 68 - i * 1.75, a = i * 2.39996 + 0.4, len = 36 - i * 0.95, sag = 13 + (i % 4) * 3.4, P = (t) => [Math.cos(a + 0.3 * t) * (5 + len * t), y0 + 3 * Math.sin(t * 2.4) - sag * t * t, Math.sin(a + 0.3 * t) * (5 + len * t)]; if (y0 > NESTY - 7 && y0 < NESTY + 9) continue; g.on(L.bark).set(0.2).tube(Array.from({ length: 7 }, (_, k) => ({ p: P(k / 6), r: (2.1 - i * 0.045) * (1.05 - 0.95 * k / 6), c: k % 2 ? 0xe8b048 : 0xc08028 })), 7); tips.push([P(1), 4.4], [P(0.84), 4], [P(0.66), 3.6], [P(0.48), 3]); for (const s of [-1, 1]) { const p = P(0.55), b = a + s * 0.8, l = len * 0.36, q = [p[0] + Math.cos(b) * l, p[1] - 4 - l * 0.25, p[2] + Math.sin(b) * l]; g.tube([{ p, r: 0.8, c: 0xd89a38 }, { p: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 1.4, (p[2] + q[2]) / 2], r: 0.5, c: 0xe8b048 }, { p: q, r: 0.12, c: PALE }], 5); tips.push([q, 3.8]); } } tips.push([[0, 17, 0], 5], [[1, 24, 1], 5.5]);
  // leaves along the last half of every bough, and long hanging tresses at the ends: a crown, upside down
  const leafC = () => mixc(0xc87a18, 0xffd870, Math.pow(rnd(), 1.3)); g.on(0); for (const [p, r] of tips) { for (let i = 0; i < 15; i++) { const a = rnd() * TAU, u = rnd() * 2 - 1, k = r * (0.35 + 0.75 * rnd()), n = [Math.cos(a) * Math.sqrt(1 - u * u), u, Math.sin(a) * Math.sqrt(1 - u * u)]; g.set(0.1 + rnd() * rnd() * 0.5).card(p[0] + n[0] * k, p[1] + n[1] * k * 0.5, p[2] + n[2] * k, 0.75 + rnd() * 0.95, [n[0], n[1] * 0.6 + 0.3, n[2]], [rnd() - 0.5, -1, rnd() - 0.5], [5, 5, 0, 1][i % 4], leafC()); }
    for (let i = 0; i < 5; i++) { const a = rnd() * TAU, k = r * 0.7 * rnd(), x = p[0] + Math.cos(a) * k, z = p[2] + Math.sin(a) * k, l = 1 + Math.floor(rnd() * 3); for (let q = 0; q < l; q++) g.set(0.2 + 0.18 * q).card(x + Math.sin(q + a) * 0.2, p[1] - 1.6 - q * 2.1, z, 1.35 - q * 0.22, [Math.cos(a), 0, Math.sin(a)], [0, 1, 0], 3, mixc(0xe09a28, PALE, 0.2 + q * 0.3)); } }
  for (let i = 0; i < 34; i++) { const [p] = tips[Math.floor(rnd() * tips.length)], l = 2 + rnd() * 7; g.set(0.95).tube([{ p: [p[0] + rnd() * 3, p[1] - 3, p[2]], r: 0.05, c: PALE }, { p: [p[0] + rnd(), p[1] - 3 - l, p[2]], r: 0.02, c: PALE }], 4).ball(p[0] + 0.5, p[1] - 3.3 - l, p[2], 0.3, 0.42, 0.3, 0xfff6d0, 6); } g.set(0);
  return { g, so, leaf: true, gold: true };
};

/* ---------------- light itself ---------------- */
let glow = null, bloom = 1, pulse = 0; const halo = () => { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d"), q = x.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, "rgba(255,255,255,1)"); q.addColorStop(0.25, "rgba(255,255,255,.42)"); q.addColorStop(0.6, "rgba(255,255,255,.1)"); q.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = q; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); };
function shine() {
  glow = new THREE.Group(); const t = halo(), sp = (y, s, col, o) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, color: col, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: o, fog: false })); m.position.set(0, y, 0); m.scale.set(s, s, 1); m.renderOrder = 8; m.userData.o = o; glow.add(m); return m; }; glow.lights = [sp(50, 150, 0xff9a30, 0.24), sp(40, 70, 0xffc050, 0.16)];
  const d = new THREE.Mesh(new THREE.CircleGeometry(33, 40), new THREE.MeshBasicMaterial({ map: t, color: 0xffb850, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.5, fog: false })); d.rotation.x = -Math.PI / 2; d.position.y = 0.09; d.renderOrder = 8; d.userData.o = 0.5; glow.add(d); glow.lights.push(d);
  glow.beams = [[20, 34, 74, 0, 0.13], [3, 8, 40, 0, 0.3]].map(([r0, r1, h, y, k]) => { const m = new THREE.Mesh(column(r0, r1, h, 26), streamMat(0xffc45a, -0.12, k, true)); m.position.y = y; m.renderOrder = 9; glow.add(m); m.userData.o = 1; return m; });
  glow.position.set(X, 0, Z); glow.visible = false; scene.add(glow);
}
let lift = null; const wind = () => { lift = new THREE.Mesh(column(UP.w, UP.w * 0.8, 200, 18), streamMat(0xffe08a, -0.5, 0.4, true)); lift.position.set(X + UP.x, TOP - 1, Z + UP.z); lift.renderOrder = 9; lift.visible = false; scene.add(lift); };

/* ---------------- building it, a piece at a time ---------------- */
const mat = (q) => { mats = mats || {}; const k = q.out ? "out" : q.gold ? "gold" : "in"; return mats[k] || (mats[k] = q.out ? giantPaint({ rim: 0.2, leaf: true, double: true }) : paint({ rim: q.gold ? 0.35 : 0.22, leaf: true, double: true })); };
function build() {
  if (!steps) { steps = [["out", outer], ["root", passage], ["cave", cavern], ["gold", golden]]; near = { m: {}, so: [], up: false }; }
  const s = steps.shift(); if (!s) return; const q = s[1](); q.out = s[0] === "out"; const geo = q.g.build(), m = new THREE.Mesh(geo, mat(q)); m.position.set(X, 0, Z); m.matrixAutoUpdate = false; m.updateMatrix(); m.updateMatrixWorld(true); m.receiveShadow = q.out; m.visible = false; scene.add(m); near.m[s[0]] = m; for (const b of q.so) near.so.push(W.add(b)); if (!steps.length) { shine(); wind(); near.up = true; }
}

/* ---------------- where you are ---------------- */
/** How far under the hill a point is: [0..1 out of the daylight, 0..1 into the tree's own light]. */
const D = [0, 0]; function depth(x, y, z) {
  x -= X; z -= Z; const d = Math.hypot(x, z); D[0] = D[1] = 0; if (d > 470) return D; if (d < PR && y < 97) { D[0] = D[1] = 1; return D; } if (y > TOP) return D;
  let b = 0, bd = 1e9; for (let i = 0; i < LANE.length; i++) { const p = LANE[i], q = (p[0] - x) ** 2 + (p[2] - z) ** 2; if (q < bd) { bd = q; b = i; } } if (bd > 110 || y > LANE[b][1] + 10) return D; D[0] = smooth(MOUTH - 1, MOUTH + 9, b); D[1] = smooth(DOOR - 34, DOOR + 1, b) * 0.85; return D;
}
let dark = 0, warm = 0, inside = 0; const col = new THREE.Color(), dir = new THREE.Vector3(), dim = 1;
/** Put out the sun. sky.js has just set the hour's light; under the hill this writes over it, and next frame it is the hour's again. */
function light(dt) {
  const c = S.cam, q = depth(c.x, c.y, c.z); dark = Math.abs(dark - q[0]) > 0.7 ? q[0] : damp(dark, q[0], 3, dt); warm = Math.abs(warm - q[1]) > 0.7 ? q[1] : damp(warm, q[1], 2.4, dt); if (dark < 0.005) return; const k = dark, w = warm * bloom * dim, set = (u, r, g, b) => u.lerp(col.setRGB(r, g, b), k);
  set(sun.color, 1, 0.7, 0.32); sun.intensity = lerp(sun.intensity, 0.25 + 3.9 * w, k); set(hemi.color, 0.34 + 0.5 * w, 0.4 + 0.22 * w, 0.62 - 0.22 * w); set(hemi.groundColor, 0.2 + 0.42 * w, 0.17 + 0.2 * w, 0.2 - 0.06 * w); hemi.intensity = lerp(hemi.intensity, 1.15 + 0.75 * w, k);
  set(U.fogColor.value, 0.028 + 0.2 * w, 0.03 + 0.105 * w, 0.05 - 0.012 * w); set(U.glowCol.value, 1, 0.66, 0.26); set(U.sunCol.value, 1.2 * w + 0.1, 0.8 * w + 0.1, 0.34 * w + 0.12); set(U.shadeCol.value, 0.2 + 0.2 * w, 0.18 + 0.1 * w, 0.24); U.fogFar.value = lerp(U.fogFar.value, 70 + 190 * warm, k); U.mist.value.z *= 1 - k; U.cloudy.value.multiplyScalar(1 - k);
  if (warm > 0.02) { dir.set(X - c.x, 46 - c.y * 0.6, Z - c.z); dir.y = Math.max(dir.y, 26); dir.normalize(); U.sunDir.value.lerp(dir, k).normalize(); followSun(c.x, S.me ? S.me.y : c.y, c.z, U.sunDir.value, 30); } S.mood.under = Math.max(S.mood.under, k); S.mood.holy = Math.max(S.mood.holy, warm * 0.9); S.mood.deep = Math.max(S.mood.deep, k * 0.6);
}
export function far(dt) {
  if (!farM) { farMat = giantPaint({ rim: 0.35, leaf: true, double: true }); farM = new THREE.Mesh(crown(), farMat); farM.matrixAutoUpdate = false; farM.frustumCulled = false; farM.renderOrder = -1; scene.add(farM); }
  const c = S.cam, d = Math.hypot(c.x - X, c.z - Z); if (S.mode === "play" && d < 760) build(); inside = d < PR && c.y < 97 ? 1 : 0; const real = !!(near && near.m.out); const E = stand(farM, X, 0, Z, 700); farM.visible = !inside; farMat.haze.value = hazeAt(E, farM.scale.x); light(dt || 0.016); if (!near) return;
  const show = (k, v) => { if (near.m[k]) near.m[k].visible = v; }; if (real) mats.out.haze.value = Math.max(hazeAt(d), 2600) * (1 - 0.97 * dark) + 90 * dark; show("out", !inside && d < 1500); if (near.m.out) near.m.out.castShadow = Q.shadow > 0 && d < 150 && dark < 0.1; const by = dark > 0.02 || Math.hypot(c.x - X - LANE[MOUTH][0], c.z - Z - LANE[MOUTH][2]) < 130; show("root", by); const deep = warm > 0.02; show("cave", deep); show("gold", deep);
  if (!near.up) return; lift.visible = d < 700 && !inside; glow.visible = deep; if (deep) { pulse += dt || 0; const b = bloom * (0.93 + 0.07 * Math.sin(pulse * 1.1)); mats.gold.color.setScalar(0.35 + 0.65 * bloom); for (const m of glow.lights) m.material.opacity = m.userData.o * b * (0.3 + 0.7 * warm); for (const m of glow.beams) m.material.uniforms.amt.value = b * warm; }
}

/* ---------------- who keeps it ---------------- */
const have = (...k) => k.find((q) => foes.KIND[q]) || "golem", quiet = () => hero && hero.flags.treeWon && S.day - hero.flags.treeWon < WAIT, done = {}; let boss = null, phase = 0, dusk = 0, strikes = [], strikeT = 0, spikes = [], left = 0, seen = false;
const at = (i, side) => { const p = LANE[i], [tx, tz] = along(i); return [X + p[0] - tz * (side || 0), p[1] + 0.2, Z + p[2] + tx * (side || 0)]; };
const HALL = [[Math.round(DOOR * 0.36), 2], [Math.round(DOOR * 0.62), 1], [Math.round(DOOR * 0.86), 2]];
const mine = (l) => { for (const b of [].concat(l)) if (b) b.tree = 1; return l; };
function garrison(me) {
  if (S.net.role === "guest" || S.noDens) return; const x = me.x - X, z = me.z - Z, d = Math.hypot(x, z);
  if (!quiet()) HALL.forEach(([i, n], k) => { if (done["h" + k] === S.day) return; const p = LANE[i]; if (Math.hypot(p[0] - x, p[2] - z) > 34 || me.y > p[1] + 14) return; done["h" + k] = S.day; for (let j = 0; j < n; j++) { const q = at(i, n > 1 ? (j ? 2.4 : -2.4) : 0); mine(foes.spawn(have("rootguard", "golem"), q[0], q[2], LVL - 6 + k * 2, { y: q[1], site: "tree_hall" + k })); } });
  if (d > PR || me.y > 90) return;
  if (!quiet() && !done.brood && d < 70) { done.brood = 1; const a = DA + 0.9; for (const s of [-1, 1]) mine(foes.spawnGroup(have("sapling", "slime"), Q.life < 0.5 ? 9 : 15, X + Math.cos(a * s + DA * (1 - s)) * 50, Z + Math.sin(a * s + DA * (1 - s)) * 50, LVL - 10, { site: "tree_brood", spread: 7 })); for (const s of [-1, 1]) { const b = DA + Math.PI + s * 0.9; mine(foes.spawn(have("rootguard", "golem"), X + Math.cos(b) * 44, Z + Math.sin(b) * 44, LVL, { site: "tree_brood" })); } }
  if (!boss && !quiet() && !me.dead && d < 41 && me.y < 14) wake_(me);
}
function wake_(me) {
  const a = Math.atan2(me.z - Z, me.x - X) + (Math.random() < 0.5 ? 1 : -1) * 0.95, k = have("gnawer", "wyvern"); boss = mine(foes.spawn(k, X + Math.cos(a) * 45, Z + Math.sin(a) * 45, LVL + 6, { site: "tree_boss", y: FLOOR + 0.3, named: true, name: "Hollowtooth, the Gnawer", elite: k !== "gnawer", tough: k === "gnawer" ? 1 : 4 })); boss.gnaw = 1; boss.leash = 170; boss.home = [X, Z]; boss.aggro = me; phase = 0; emit("bossName", "Hollowtooth, the Gnawer", "It is not evil. It is hungry, and this is the only thing that has ever been enough."); emit("shake", 0.8); mood.pulse("wonder"); dusk = 6;
}
/* Its body is foes.js's business. The tree's side: each time it bites deep the light goes, and roots come up under whoever is standing there, because in the dark the tree cannot tell who is who. */
function duel(dt, me) {
  if (!boss && S.net.role === "guest") { const b = S.foes.find((q) => q.site === "tree_boss" && q.nid && q.lord && !q.dead); if (b && Math.hypot(me.x - X, me.z - Z) < PR + 30) { boss = b; b.gnaw = 1; phase = 0; left = 0; emit("bossName", "Hollowtooth, the Gnawer", "It is not evil. It is hungry, and this is the only thing that has ever been enough."); } }
  if (!boss) return; if (boss.dead || !S.foes.includes(boss)) { if (!boss.dead) boss = null; dusk = 0; return; } const f = boss.hp / boss.maxHp, dx = boss.x - X, dz = boss.z - Z, r = Math.hypot(dx, dz); if (r > 66) { boss.x = X + dx / r * 66; boss.z = Z + dz / r * 66; }
  if (Math.hypot(me.x - X, me.z - Z) > PR + 30 || me.dead) { left += dt; if (left > 6) { if (S.net.role !== "guest") foes.remove(boss); boss = null; left = 0; dusk = 0; return; } } else { left = 0; if (!boss.aggro) boss.aggro = me; }
  if (phase < 3 && f < [0.7, 0.4, 0.15][phase]) { phase++; dusk = 11 + phase * 2; emit("shake", 0.7); emit("say", ["It has the taproot in its teeth. The light is going.", "The tree is singing. It is six notes, and it is not singing to you.", "Nearly out. Nearly. Hold on."][phase - 1]); }
  if (dusk > 0) { dusk -= dt; strikeT -= dt; if (strikeT < 0 && phase) { strikeT = 1.9 - phase * 0.3; for (let i = 0; i < phase; i++) { const a = Math.random() * TAU, q = i ? 4 + Math.random() * 7 : 0; strikes.push({ x: me.x + (me.vx || 0) * 0.5 + Math.cos(a) * q, z: me.z + (me.vz || 0) * 0.5 + Math.sin(a) * q, t: 1.05 }); const s = strikes[strikes.length - 1]; shock(s.x, FLOOR + 0.12, s.z, 0, 1, 0, 2.6, 0xffc850, 1.05); } } }
}
let spikeG = null; function strike(dt, me) {
  for (let i = strikes.length - 1; i >= 0; i--) { const s = strikes[i]; s.t -= dt; if (Math.random() < 0.4) mote(s.x + Math.random() * 3 - 1.5, FLOOR + 0.2, s.z + Math.random() * 3 - 1.5, 0, 1.4, 0, 0.6, 0.08, 0.02, 0, 1, 0xffd060, 0xffffff, 0.9); if (s.t > 0) continue; strikes.splice(i, 1);
    if (!spikeG) { const g = new Geo(); for (let k = 0; k < 7; k++) { const a = k * 0.9, r = k ? 1.3 : 0, l = k ? 2.1 : 3.4; g.on(L.bark).tube([{ p: [Math.cos(a) * r, -1, Math.sin(a) * r], r: 0.42, c: BARK }, { p: [Math.cos(a) * r * 1.2, l * 0.45, Math.sin(a) * r * 1.2], r: 0.3, c: 0x9a7444 }, { p: [Math.cos(a) * r * 0.9, l, Math.sin(a) * r * 0.9], r: 0.02, c: GOLD }], 6); } spikeG = g.build(); }
    const m = new THREE.Mesh(spikeG, mat({})); m.position.set(s.x, FLOOR, s.z); scene.add(m); spikes.push({ m, t: 0 }); puff(substance({ e: 1 }), s.x, FLOOR + 0.4, s.z, 0.8, 3, 14, 1); emit("thud", s.x, FLOOR, s.z, 1); for (const b of [me, ...S.foes]) if (!b.dead && Math.hypot(b.x - s.x, b.z - s.z) < 2.6 + (b.gnaw ? 1.5 : 0) && b.y < FLOOR + 2.6) { if (b === me || b.gnaw) { b.hurt(b.maxHp * (b === me ? 0.13 : 0.012), "blow", b === me ? boss : me, { tick: b !== me }); if (b === me && !b.dead) { b.vy = Math.max(b.vy, 7); b.onGround = false; } } } }
  for (let i = spikes.length - 1; i >= 0; i--) { const s = spikes[i]; s.t += dt; s.m.scale.y = s.t < 0.12 ? s.t / 0.12 : s.t > 1.1 ? Math.max(0.01, 1 - (s.t - 1.1) * 2.5) : 1; if (s.t > 1.5) { scene.remove(s.m); spikes.splice(i, 1); } }
}
on("slain", (b) => {
  if (!b.gnaw || !hero) return; boss = null; dusk = 0; strikes.length = 0; bloom = 1.35; const first = !hero.flags.treeWon; hero.flags.treeWon = S.day; for (const q of S.foes.slice()) if (q.tree && !q.dead && q !== b) q.hurt(1e9, "blow", null, { tick: true }); giveMat("goldsap", 3); giveMat("crownshard", 1); giveMat("heartwood", 8); giveCoin(3600); giveXp(26000); give(first ? I.make("staff", 4, 4, { nm: "The Seventh Branch", up: 6, extra: { arcane: 3, grace: 3 } }) : I.roll(LVL + 6, Math.random, 2)); mood.pulse("joy"); mood.pulse("wonder"); emit("wonder", "worldtree", "won");
  setTimeout(() => emit("say", first ? "The light comes back all at once, like somebody opening a curtain on you." : "It will be back. So will the light."), 1800);
});

/* ---------------- things to find ---------------- */
const TELL = [
  { at: () => { const p = at(MOUTH + 9, 3.2); return [p[0], p[1], p[2]]; }, label: "Read the knife marks", title: "In the wall of the root", text: "'Down we go. O. says it hums because it is hollow. I say it hums because it knows the tune. We have a bet on, and the loser carries the hammer.'", lore: "There are two sets of initials. One of them is an O." },
  { at: () => { const p = at(Math.round(DOOR * 0.74), -3.4); return [p[0], p[1], p[2]]; }, label: "Read the scratches", title: "Lower down", text: "'It IS the tune. I am carrying the hammer.'", lore: "" },
  { at: () => { const [x, z] = SLAB(3); return [X + x * 0.95, FLOOR, Z + z * 0.95]; }, label: "Read the middle stone", title: "Six cut, and one not", text: "'She asked it for six branches and it gave them, and did not ask what for. They were good swords. They only ever did what they were asked. We should have asked them for something else.'", lore: "The seventh stone was made ready, and dressed, and never cut. - Orsolay" },
  { at: () => [X + Math.cos(DA + 0.5) * 36, FLOOR, Z + Math.sin(DA + 0.5) * 36], label: "Look into the water", title: "The pool", text: "In the water the tree is the right way up. There is somebody small asleep in the branches. You look up, and there is only the light, and the place in it where somebody small would fit.", lore: "" },
  { at: () => [X + NEST[0] * 1.05, NESTY, Z + NEST[2] * 1.05], label: "Put your hand on it", title: "What it remembers", text: "Something fell out of the sky, and it was little. The tree reached up for it. It had never moved before and it was slow. It missed by about the width of a hand.\n\nSo it turned round, and began to reach the other way, in case she comes out underneath.", lore: "It is still reaching. It has got a long way." }
];
const LOOT = { label: "Open the hollow", at: () => [X + NEST[0] - NEST[2] * 0.45, NESTY, Z + NEST[2] + NEST[0] * 0.45] };
const near_ = (me, p, r) => { const d = Math.hypot(me.x - p[0], me.z - p[2]); return d < r && Math.abs(me.y - p[1]) < 3 ? Math.max(0.01, d) : 0; };
export function handy(me) {
  if (!near || !near.up || Math.hypot(me.x - X, me.z - Z) > 480) return null; let b = null; const put = (d, label, go) => { if (d && (!b || d < b.d)) b = { d, label, go }; };
  for (const t of TELL) { const p = t.at(); put(near_(me, p, 3), t.label, () => { hero.flags.treeTold = (hero.flags.treeTold || 0) | 1 << TELL.indexOf(t); input.unlock(); menus.open("story", { title: t.title, text: t.text, lore: t.lore }); }); }
  if (!(hero.flags.treeLoot && S.day - hero.flags.treeLoot < 12)) put(near_(me, LOOT.at(), 3), LOOT.label, () => { hero.flags.treeLoot = S.day; give(I.roll(LVL + 4, Math.random, 1.6)); giveMat("goldsap", 1); giveMat("amber", 3); giveCoin(900); const p = LOOT.at(); puff(substance({ l: 1 }), p[0], p[1] + 1, p[2], 0.5, 3, 24, 1); });
  if (quiet() && !boss) { const d = Math.hypot(me.x - X, me.z - Z); if (d < 37 && d > 24 && me.y < 9) put(1.5, "Step into the light", rise); } return b;
}
/** The short way home, for somebody it owes: up through the wood, and out on the first bough with the country laid out below. */
function rise() { emit("say", "The light is going up. It does not mind company."); mood.pulse("wonder"); const p = boughAt(BOUGH[0], 0.3); for (let i = 0; i < 40; i++) mote(S.me.x + Math.random() * 2 - 1, S.me.y + Math.random() * 2, S.me.z + Math.random() * 2 - 1, 0, 3 + Math.random() * 3, 0, 1.4, 0.12, 0.02, 0, 1, 0xffd060, 0xffffff, 1); setTimeout(() => { if (!S.me || S.me.dead) return; moveTo(X + p[0], Z + p[2], BOUGH[0][1] - Math.PI / 2, p[1] + p[3] + 0.4); cam.reset(); }, 700); }

export function update(dt, me) {
  if (!near || !near.up) return; const x = me.x - X, z = me.z - Z, d = Math.hypot(x, z); bloom = damp(bloom, dusk > 0 && phase ? 0.3 : 1, dusk > 0 ? 1.6 : 1.1, dt);
  if (d < PR && me.y < 90 && !seen) { seen = true; const first = !hero.flags.treeSeen; hero.flags.treeSeen = 1; mood.pulse("wonder"); banner("Under the World Tree", "The One That Grows Down", first ? "There were always two of them." : ""); emit("wonder", "worldtree", "seen"); if (first) giveXp(1800); } else if (d > 200) { seen = false; if (!boss) for (const k in done) if (k === "brood" || done[k] !== S.day) delete done[k]; }
  garrison(me); duel(dt, me); strike(dt, me);
  // leaves, going the way leaves go down here
  if (warm > 0.3 && Math.random() < dt * 26 * Math.max(0.3, Q.motes || 1)) { const a = Math.random() * TAU, r = 6 + Math.random() * 40, X1 = X + Math.cos(a) * r, Z1 = Z + Math.sin(a) * r; mote(X1, FLOOR - 3 + Math.random() * 30, Z1, Math.cos(a + 1.6) * 0.5, 0.8 + Math.random() * 0.8, Math.sin(a + 1.6) * 0.5, 7, 0.16, 0.12, -0.02, 4, 0xffc040, 0xffe890, 1); mote(me.x + Math.random() * 24 - 12, me.y + Math.random() * 7, me.z + Math.random() * 24 - 12, 0.1, 0.3, 0.1, 4, 0.05, 0.02, 0, 1, 0xffd060, 0xffffff, 0.8); }
  if (dark < 0.1 && d < 260 && me.y < TOP + 200 && Math.random() < dt * 5) { const a = Math.random() * TAU, r = 20 + Math.random() * 60; mote(me.x + Math.cos(a) * r * 0.5, me.y + 12 + Math.random() * 12, me.z + Math.sin(a) * r * 0.5, S.weather.wind[0] * 0.5, -0.9, S.weather.wind[1] * 0.5, 9, 0.2, 0.16, 0.01, 4, 0xa8b848, 0xe0c050, 1); }
  // the warm air by the roots goes up to the first bough and leaves you there
  const ux = me.x - X - UP.x, uz = me.z - Z - UP.z, q = Math.hypot(ux, uz), B = boughAt(BOUGH[0], UP.r / BOUGH[0][2] - 12 / BOUGH[0][2]), edge = B[1] + B[3] + 3; if (q < UP.w && me.y > TOP - 3 && me.y < edge) { if (me.onGround) { me.y += 0.12; me.onGround = false; } me.vy = Math.max(me.vy, damp(me.vy, 34, 2.4, dt)); me.vx += -ux * 1.4 * dt - me.vx * 0.9 * dt; me.vz += -uz * 1.4 * dt - me.vz * 0.9 * dt; me.gliding = me.wings = false; } else if (q < UP.w + 14 && me.y >= edge && me.y < edge + 26 && !me.onGround && !me.wings) { const tx = X + B[0] - me.x, tz = Z + B[2] - me.z, l = Math.hypot(tx, tz) || 1; me.vx = damp(me.vx, tx / l * Math.min(9, l * 2), 3, dt); me.vz = damp(me.vz, tz / l * Math.min(9, l * 2), 3, dt); if (me.vy > 6) me.vy = damp(me.vy, 4, 3, dt); }
}
export function marks() { return hero && hero.flags.treeSeen ? [{ x: X + LANE[MOUTH][0], z: Z + LANE[MOUTH][2], name: "The hollow root", kind: "wild" }] : []; }
export function clear() { boss = null; phase = 0; dusk = 0; bloom = 1; dark = warm = 0; seen = false; strikes.length = 0; for (const s of spikes) scene.remove(s.m); spikes = []; for (const k in done) delete done[k]; }
/** For tests: the way in and round, and what is where. */
export const plan = () => ({ X, Z, LANE, DOOR, MOUTH, DA, SPIRAL, NEST, NESTY, UP, BOUGH, boughAt, ready: !!(near && near.up), dark, warm, bloom, boss, n: near && near.so.length, wake: wake_ });
