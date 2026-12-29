/* flora.js — what grows: trees, stones, bushes and grass.
 *
 * A tree is scanned bark on a trunk that forks, and a crown of cards, each a bough of drawn leaves of its own
 * kind (tools/bake-leaves.py; assets/textures/leaves.webp). The cards are lit as one round thing — their normals point out
 * from the middle of the crown, not from the card — which is what makes a heap of cards read as painted foliage
 * instead of as litter. There are three of each: the whole tree close by, one on half the cards for the next rings
 * out, and beyond that a stand of plain ones, broadleaf or pine, that share a single shape and are told by a number
 * which leaf and which colour to wear — so a hillside of six kinds is two things to draw, not six.
 *
 * The grass follows you: patches of blades that wrap, each asking the ground texture (terrain.js) how high it
 * stands and what colour the soil is, so its feet always match the ground it is in. */

import { bakeTree } from "./shade.js";
import * as THREE from "three";
import { Geo, mixc, shade, rgb } from "../mesh.js";
import { paint, U, CLOUD_GLSL } from "../paint.js";
import { PHONE, scene, Q } from "../gfx.js";
import { S, on } from "../state.js";
import { groundTex, TEX, away, height } from "./terrain.js";
import { box } from "./brush.js";
import { L, TEXU } from "../surfaces.js";
import { mulberry, hashStr, noise, TAU } from "../util.js";
import { isShape, leafy, merge, loom, solidsOf } from "./shapes.js";
import { realmAt } from "./geo.js"; import { topOf } from "../cull.js";

const BARK = { oak: 0x6a4b35, round: 0x73543c, birch: 0xe6e0d4, willow: 0x5d5340, pine: 0x5b4032, gold: 0x8a6a4a, dead: 0x4a4048, dark: 0x3a3036 };
const LEAF = { oak: [0x74ad50, 0x2f6e58], round: [0x98bf5c, 0x3d7f5c], birch: [0xb6cb6c, 0x5a8f62], willow: [0x8dba78, 0x3b7568], pine: [0x4c8c6c, 0x20504f], gold: [0xffd24a, 0xd98a2e], dead: [0x6b5a72, 0x3c3046], dark: [0x4f6a5a, 0x26383f] };

const CARD = { oak: 0, round: 1, birch: 2, willow: 3, pine: 4, gold: 5, dead: 6, dark: 6 };
/** A cloud of leaves: cards through a ball, lit from the crown's middle, darker underneath and inside. */
function crown(g, x, y, z, r, sq, hi, lo, n, size, cell, mid, rnd, sway) {
  /* lit half as one crown and half as the bough it is on: all as one it was a ball with leaves printed on it, and all as boughs a heap of balls */
  const lit = (px, py, pz) => { const dx = px - mid[0], dy = (py - mid[1]) * 1.15 + 0.35, dz = pz - mid[2], l = Math.hypot(dx, dy, dz) || 1, ex = px - x, ey = (py - y) * 1.2 + r * 0.12, ez = pz - z, e = Math.hypot(ex, ey, ez) || 1, u = dx / l * 0.42 + ex / e * 0.58, v = dy / l * 0.42 + ey / e * 0.58, w = dz / l * 0.42 + ez / e * 0.58, q = Math.hypot(u, v, w) || 1; return [u / q, v / q, w / q]; };
  for (let i = 0; i < n; i++) {
    const v = 1 - 2 * (i + 0.5) / n, a = i * 2.39996 + r, k = Math.sqrt(1 - v * v), d = 0.62 + 0.38 * rnd(), nx = Math.cos(a) * k, nz = Math.sin(a) * k, up = v * 0.5 + 0.5, c = mixc(lo, hi, Math.min(1, up * 0.85 + rnd() * 0.25));
    g.glow = sway * (0.6 + rnd() * 0.5); g.card(x + nx * r * d, y + v * r * sq * d, z + nz * r * d, size * (0.85 + rnd() * 0.35), [nx + rnd() * 0.7 - 0.35, v * 0.6 + rnd() * 0.5 - 0.1, nz + rnd() * 0.7 - 0.35], [rnd() - 0.5, 1, rnd() - 0.5], cell, c, lit);
  }
  g.glow = 0;
}
function tree(kind, lod, seed) {
  const half = lod === 0.5; lod = half ? 0 : lod;
  const g = new Geo(), rnd = mulberry(hashStr(kind) + seed * 77), bark = BARK[kind], [hi, lo] = LEAF[kind], cell = CARD[kind], ts = lod ? 4 : half ? 5 : 9; g.uv = [];
  const limb = (pts, r0, r1) => g.on(kind === "birch" ? L.smooth : kind === "pine" ? L.pinebark : L.bark).tube(pts.map((p, i) => ({ p, r: (r0 + (r1 - r0) * i / (pts.length - 1)) * (i === 0 && p[1] < 0 ? 1.55 : 1), c: shade(bark, 0.8 + i * 0.1) })), pts[0][1] < 0 ? ts : 5).on(0);
  const trunk = (h, r0, r1, bend) => limb([0, 0.12, 0.45, 0.75, 1].map((t) => [Math.sin(t * 2.2 + seed) * bend - Math.sin(seed) * bend, -0.4 + t * (h + 0.4), Math.cos(t * 1.7 + seed) * bend - Math.cos(seed) * bend]), r0, r1);
  if (kind === "pine") {
    trunk(10.5, 0.34, 0.05, 0.12); const n = lod ? 4 : half ? 7 : 10, lit = (x, y, z) => { const l = Math.hypot(x, z, 1.1) || 1; return [x / l, 0.62, z / l]; };
    for (let i = 0; i < n; i++) { const t = i / (n - 1), y = 1.9 + Math.pow(t, 0.94) * 7.9, r = 2.9 * (1 - t * 0.84), m = lod ? 4 : half ? Math.round(6 - t * 2) : Math.round(9 - t * 4); for (let k = 0; k < m; k++) { const a = k / m * 6.283 + i * 1.7 + rnd() * 0.3, cx = Math.cos(a), cz = Math.sin(a), s = Math.max(0.98 - t * 0.27, r * (lod ? 0.9 : half ? 0.84 : 0.66)); g.glow = 0.12 + t * 0.25; g.card(cx * r * 0.46, y - r * 0.12, cz * r * 0.46, s, [cx * 0.72 + rnd() * 0.24, 0.8, cz * 0.72 + rnd() * 0.24], [cx, -0.85, cz], cell, mixc(lo, hi, 0.2 + t * 0.6 + rnd() * 0.25), lit); } }
    g.glow = 0.4; for (let k = 0; k < 2; k++) g.card(0, 9.95, 0, 0.7, [k, 0.1, 1 - k], [0, 1, 0], cell, hi, lit); g.glow = 0;
  } else {
    const dead = kind === "dead", tall = kind === "birch" ? 6.2 : kind === "willow" ? 4.4 : kind === "dark" ? 6 : dead ? 5 : 4.3, wide = kind === "birch" ? 1.55 : kind === "oak" || kind === "gold" ? 2.9 : 2.4;
    trunk(tall, kind === "birch" ? 0.2 : 0.42, 0.12, 0.28); const mid = [0, tall + 0.2, 0], pads = /^(oak|round|gold|dark)$/.test(kind), n = lod ? 2 : dead ? 5 : pads ? 9 : half ? 5 : 7;
    for (let i = 0; i < n; i++) {
      /* Broad trees carry their leaves in shelves: wide flat boughs, each its own size, on its own side and at its own height, with sky between them, and one that has outgrown the rest. A ring of balls is a cauliflower.
         By a number of their own and not the dice, so that the tree with half the cards has every bough where the whole one has it. */
      const odd = (k) => { const q = Math.sin((i + 1) * 12.9898 + seed * 78.233 + k * 37.719) * 43758.5453; return q - Math.floor(q); }, tier = pads ? i % 3 : 0;
      const a = pads ? i * 2.39996 + seed * 1.7 + odd(1) * 0.7 : i / n * 6.283 * 1.6 + seed, up = pads ? Math.min(1, tier * 0.36 + odd(2) * 0.3) : n > 1 ? i / (n - 1) : 0, d = pads ? wide * (1.02 - up * 0.78) * (0.72 + odd(3) * 0.5) : wide * (0.8 - up * 0.62), x = Math.cos(a) * d, z = Math.sin(a) * d, y = tall - 0.4 + up * wide * (kind === "birch" ? 1.8 : pads ? 1.32 : 0.95), r = pads ? wide * (0.4 + odd(4) * 0.24) : wide * (0.62 - up * 0.1) * (0.9 + rnd() * 0.25);
      if (!lod && !half) limb([[0, tall * (0.5 + up * 0.35), 0], [x * 0.45, tall * 0.72 + (y - tall * 0.72) * 0.5, z * 0.45], [x * 0.9, y, z * 0.9]], 0.13, 0.03);
      if (kind === "willow") { const m = lod ? 5 : half ? 6 : 10; for (let k = 0; k < m; k++) { const b = k / m * 6.283 + i, q = r * 1.05, px = x + Math.cos(b) * q, pz = z + Math.sin(b) * q; g.glow = 0.7; g.card(px, y - 0.9 - rnd() * 0.5, pz, lod || half ? 1.7 : 1.25, [Math.cos(b), 0.12, Math.sin(b)], [0, 1, 0], cell, mixc(lo, hi, 0.35 + rnd() * 0.5), (u, v, w) => { const l = Math.hypot(u, 2.2, w); return [u / l, 2.2 / l, w / l]; }); } if (!lod && !half) crown(g, x, y + 0.2, z, r * 0.9, 0.6, hi, lo, 9, 0.9, 1, mid, rnd, 0.5); }
      else crown(g, x, y, z, r * (lod ? 1.35 : pads ? 1.12 : 1), pads ? 0.52 : 0.78, hi, lo, lod ? 7 : dead ? 7 : half ? (pads ? 7 : 9) : pads ? 19 : 17, (kind === "birch" ? 0.72 : dead ? 0.75 : pads ? 0.86 : 0.98) * (lod ? 1.9 : half ? 1.5 : 1), cell, mid, rnd, 0.55);
    }
  }
  return g.build();
}
/* The far tree: cards in grey, told by the instance which leaf to be. */
function plain(pine) {
  const g = new Geo(), rnd = mulberry(pine ? 5 : 6); g.uv = []; const lit = (x, y, z) => { const l = Math.hypot(x, y - 3.6, z) || 1; return [x / l, (y - 3.6) / l, z / l]; }, up = (x, y, z) => { const l = Math.hypot(x, z, 1.1) || 1; return [x / l, 0.62, z / l]; };
  // first the lightest of all, for hills on the horizon: half the cards, each half as big again
  const n = pine ? 6 : 5; for (let i = 0; i < n; i++) { if (pine) { const t = (i >> 1) / 2, a = i * 1.571 + (i >> 1) * 0.8, c = Math.cos(a), s = Math.sin(a), r = 3 * (1 - t * 0.72), v = 0.68 + t * 0.32; g.card(c * r * 0.3, 2.6 + t * 6, s * r * 0.3, r * 1.12, [c * 0.8, 0.6, s * 0.8], [c, -0.85, s], 0, [v, v, v], up); } else { const v = 1 - 2 * (i + 0.5) / n, a = i * 2.4, k = Math.sqrt(1 - v * v), b = 0.6 + (v * 0.5 + 0.5) * 0.4; g.card(Math.cos(a) * k * 1.25, 5 + v * 1.35, Math.sin(a) * k * 1.25, 2.3, [Math.cos(a) * k, v * 0.5 + 0.1, Math.sin(a) * k], [0.1, 1, 0.1], 0, [b, b, b], lit); } }
  const light = g.i.length; g.on(0).cyl(0, -0.5, 0, pine ? 0.3 : 0.38, pine ? 3 : 4.6, pine ? 0.2 : 0.2, 0xffffff, 3, { open: true }); const trunk = g.i.length;
  if (pine) for (let i = 0; i < 4; i++) { const t = i / 3, y = 2 + t * 7.2, r = 3 * (1 - t * 0.78); for (let k = 0; k < 3; k++) { const a = k / 3 * 6.283 + i, c = Math.cos(a), s = Math.sin(a), v = 0.62 + t * 0.35 + rnd() * 0.15; g.card(c * r * 0.42, y, s * r * 0.42, r * 0.95, [c * 0.7, 0.75, s * 0.7], [c, -0.85, s], 0, [v, v, v], up); } }
  else for (let i = 0; i < 9; i++) { const v = 1 - 2 * (i + 0.5) / 9, a = i * 2.4, k = Math.sqrt(1 - v * v), b = 0.6 + (v * 0.5 + 0.5) * 0.4; g.card(Math.cos(a) * k * 1.6, 5 + v * 1.7, Math.sin(a) * k * 1.6, 1.75, [Math.cos(a) * k, v * 0.5 + 0.1, Math.sin(a) * k], [0.1, 1, 0.1], 0, [b, b, b], lit); }
  const all = g.i.length, o = g.build(); o.userData.far = [0, trunk]; o.userData.near = [light, all - light]; return o;
}
/** plain: for the next square over, a quarter of the triangles. */
function small(kind, plain) {
  const g = new Geo(), rnd = mulberry(hashStr(kind));
  const flat4 = (a, b, c, d, col, n) => { const up = (c[2] - a[2]) * (d[0] - b[0]) - (c[0] - a[0]) * (d[2] - b[2]); up > 0 ? g.quad(a, b, c, d, col, n) : g.quad(d, c, b, a, col, n); }; // whichever way round shows its face to the sky
  if (kind === "fern") for (let i = 0; i < 8; i++) { // a frond is its leaflets, longest a third of the way out
    const a = i / 8 * TAU + (i % 2) * 0.12, C = Math.cos(a), S = Math.sin(a), l = 0.86 + (i % 3) * 0.12, P = (t) => [C * t * l, 0.03 + Math.sin(t * 2.45) * 0.62 * (1 - t * 0.18), S * t * l], n = plain ? 3 : 7; for (let k = 0; k < n; k++) for (const s of [-1, 1]) { const t = 0.1 + k / n * 0.86, p = P(t), q = P(t + 0.1), w = (plain ? 0.36 : 0.26) * Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.78)) + 0.02, e = P(t + 0.12), c = mixc(0x2f7a3c, 0x86c858, t * 0.8 + (s > 0 ? 0.16 : 0)); flat4(p, [e[0] - S * s * w * 0.55, e[1] - 0.005, e[2] + C * s * w * 0.55], [e[0] - S * s * w + C * 0.03, e[1] - 0.05, e[2] + C * s * w + S * 0.03], q, c, [-S * s * 0.25 + C * 0.2, 0.92, C * s * 0.25 + S * 0.2]); }
  }
  if (kind === "flower") for (let i = 0; i < 7; i++) { const a = i * 2.4, d = 0.18 + i * 0.07, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.34 + (i % 3) * 0.12, c = [0xff8fb0, 0xfff2b0, 0xb79bff, 0xffffff][i % 4], X = x * 1.1, Z = z * 1.1; g.tube([{ p: [x, 0, z], r: 0.012, c: 0x3f7f32 }, { p: [X, h, Z], r: 0.009, c: 0x6aa84a }], 3); for (const s of [0, 2.6]) { const b = a + s, C = Math.cos(b), S = Math.sin(b), y = h * (0.28 + s * 0.08); flat4([x, y, z], [x + C * 0.07 - S * 0.022, y + 0.07, z + S * 0.07 + C * 0.022], [x + C * 0.15, y + 0.06, z + S * 0.15], [x + C * 0.07 + S * 0.022, y + 0.07, z + S * 0.07 - C * 0.022], 0x5a9a44, [0, 1, 0]); }
    g.set(0.12); const n = i % 2 ? 5 : 6, R = 0.095; for (let k = 0; k < n; k++) { const b = k / n * TAU + i, V = (q, o, y) => [X + Math.cos(b + o) * q, h + y, Z + Math.sin(b + o) * q]; flat4(V(0.012, 0, 0.008), V(R * 0.7, -0.42, 0.022), V(R, 0, 0.034), V(R * 0.7, 0.42, 0.022), mixc(c, 0xffffff, (k % 2) * 0.14), [Math.cos(b) * 0.25, 0.95, Math.sin(b) * 0.25]); } g.set(0.2).ball(X, h + 0.014, Z, 0.024, 0.017, 0.024, i % 4 === 1 ? 0x8a5a2a : 0xf4c84a, 5).set(0); }
  if (kind === "reed") for (let i = 0; i < 10; i++) { const a = i * 2.4, d = 0.05 + i * 0.05, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 1.1 + (i % 4) * 0.28, T = (t) => [x * (1 + 0.5 * t * t), -0.6 + (h + 0.6) * t, z * (1 + 0.5 * t * t)]; g.tube([{ p: T(0), r: 0.02, c: 0x4e6f34 }, { p: T(0.6), r: 0.015, c: 0x7a9448 }, { p: T(1), r: 0.006, c: 0xa8b860 }], 3); if (i % 3 === 0) g.on(L.fur).tube([[0.86, 0.008], [0.875, 0.034], [0.965, 0.032], [0.98, 0.007]].map(([t, r]) => ({ p: T(t), r, c: 0x7a5030 })), 6).on(0); else { const C = Math.cos(a), S = Math.sin(a), y = h * 0.95; flat4([x - S * 0.02, 0, z + C * 0.02], [x + S * 0.02, 0, z - C * 0.02], [x * 1.4 + C * 0.24, y * 0.8, z * 1.4 + S * 0.24], [x * 1.4 + C * 0.3, y * 0.72, z * 1.4 + S * 0.3], 0x7f9a48, [0, 1, 0]); } }
  /* Undergrowth (geo.js, undergrowth). Each is a thing you can put a name to from ten metres off: a spire is a stem with its florets getting smaller towards the tip and the top ones still in
     bud; tall grass is a fountain of blades with a few stalks gone to seed; and broad leaves lie in a ring, dark, so that what is light stands in front of them. */
  const blade = (x, z, a, l, h, w, c0, c1, n) => { const C = Math.cos(a), S = Math.sin(a), P = (t) => [x + C * l * t * t, h * (1 - (1 - t) * (1 - t)) - h * 0.28 * t * t * t, z + S * l * t * t], W = (t) => w * (n > 2 ? Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.84)) : 1 - t * 0.92); for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n, p = P(t0), q = P(t1), u = W(t0), v = W(t1), N = [-C * t1 * 0.35, 0.94, -S * t1 * 0.35]; flat4([p[0] - S * u, p[1], p[2] + C * u], [q[0] - S * v, q[1], q[2] + C * v], [q[0] + S * v, q[1], q[2] - C * v], [p[0] + S * u, p[1], p[2] - C * u], mixc(c0, c1, (t0 + t1) / 2), N); } };
  if (/^spire/.test(kind)) { const [lo, hi] = SPIRE[kind[5]]; for (let i = 0; i < (plain ? 4 : 9); i++) blade(0, 0, i * 2.4, 0.22 + rnd() * 0.16, 0.24 + rnd() * 0.12, plain ? 0.07 : 0.045, 0x2f6a3a, 0x7fae4c, plain ? 1 : 3);
    for (let i = 0; i < (plain ? 5 : 7); i++) { const a = i * 2.4, d = 0.04 + i * 0.045, H = 0.62 + rnd() * 0.42, x = Math.cos(a) * d, z = Math.sin(a) * d, X = (t) => x + Math.cos(a) * 0.1 * t * t, Z = (t) => z + Math.sin(a) * 0.1 * t * t; g.tube([{ p: [x, 0, z], r: 0.011, c: 0x3f7a3a }, { p: [X(1), H, Z(1)], r: 0.005, c: 0x86a85a }], 3);
      const m = plain ? 4 : 11, big = plain ? 1.75 : 1; g.set(0.1); for (let k = 0; k < m; k++) { const t = 0.4 + 0.6 * k / (m - 1), r = 0.062 * Math.pow(1.04 - (t - 0.4) / 0.6, 0.7) * big + 0.008, y = H * t; for (let e = 0; e < (plain ? 2 : 3); e++) { const b = e * 2.094 + k * 1.9 + i, c = Math.cos(b), s = Math.sin(b), w = r * 0.72, col = mixc(lo, hi, Math.min(1, (t - 0.4) * 1.2 + rnd() * 0.35)); flat4([X(t) + c * 0.006, y + 0.022 * big * big, Z(t) + s * 0.006], [X(t) + c * r * 0.7 - s * w, y - 0.004, Z(t) + s * r * 0.7 + c * w], [X(t) + c * r * 1.25, y - 0.03 * big * big, Z(t) + s * r * 1.25], [X(t) + c * r * 0.7 + s * w, y - 0.004, Z(t) + s * r * 0.7 - c * w], col, [c * 0.62, 0.62, s * 0.62]); } } g.set(0); } }
  if (kind === "tall") { const N = plain ? 11 : 26; for (let i = 0; i < N; i++) { const o = i / N; blade(Math.cos(i * 1.7) * 0.07, Math.sin(i * 1.7) * 0.07, i * 2.4, 0.2 + o * 0.5 + rnd() * 0.12, 0.95 - o * 0.42 + rnd() * 0.16, plain ? 0.034 : 0.017, 0x3f6e34, i % 4 ? 0xa9c25a : 0xcdbf74, plain ? 1 : 3); } for (let i = 0; i < 5; i++) { const a = i * 2.4 + 0.7, H = 1.05 + rnd() * 0.25, P = (t) => [Math.cos(a) * 0.3 * t * t, H * t, Math.sin(a) * 0.3 * t * t]; g.tube([{ p: P(0), r: 0.006, c: 0x7f9a4a }, { p: P(0.8), r: 0.005, c: 0xb8aa68 }, { p: P(0.86), r: 0.02, c: 0xd8c690 }, { p: P(0.97), r: 0.014, c: 0xe8dcb0 }, { p: P(1.03), r: 0.002, c: 0xf0e8c8 }], 3); } }
  if (kind === "broad") for (let i = 0; i < 13; i++) { const o = i / 13; blade(0, 0, i * 2.4, 0.62 - o * 0.34, 0.42 + o * 0.42, 0.125 - o * 0.03, mixc(0x2a5c3a, 0x3a7a44, o), mixc(0x5f9c52, 0x9cc864, o), plain ? 2 : 4); }
  for (let i = 0; i < g.p.length / 3; i++) if (!/^(flower|spire)/.test(kind)) g.a[i * 3] = Math.max(0, g.p[i * 3 + 1]) * 0.5;
  return g.build();
}

/* What colour the spires are, foot to tip, and which two grow in whose land. */
const SPIRE = [[0x5a62c8, 0xaab4f0], [0xc4d4ea, 0xf6faff], [0xe06a86, 0xffc4c0], [0xe0a030, 0xffe48a], [0x2f9a94, 0x9ae8d4], [0x8a3a7a, 0xe08ac0]], SPIRES = { hearth: [0, 2, 1], tide: [1, 0, 1], gale: [1, 0, 0], stone: [3, 2, 3], lumen: [3, 1, 3], dusk: [4, 1, 4], scar: [5, 5, 5] };
/* ---------------- standing them up ---------------- */
const NEAR = {}, HALF = {}, FAR = {}, FAR_COL = {};
export const leafShadow = () => shadowMat;
let shadowMat, matTree, matFar, matSmall, matFarForm, matHard, matSoft;
/** The shapes themselves, for tools/gallery.mjs. */ export const grown = () => NEAR;
export function init() {
  matTree = paint({ sway: 0.16, rim: 0.3, leaf: true, double: true }); matFar = paint({ far: true, rim: 0.2, leaf: true, double: true, pick: true }); matSmall = paint({ sway: 0.2, double: true, rim: 0.2, leaf: true });
  // a card's shadow is its leaves, not its square
  shadowMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); shadowMat.onBeforeCompile = (sh) => { sh.uniforms.leafTex = TEXU.leafTex; sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 luv; attribute vec3 aux; varying vec3 vL;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvL = vec3(luv, aux.z);"); sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vL; uniform highp sampler2D leafTex;").replace("#include <map_fragment>", "if (vL.z < -0.5 && texture2D(leafTex, vL.xy).a < 0.42) discard;"); };
  for (const k in BARK) { NEAR[k] = [1, 2, 3].map((s) => bakeTree(tree(k, 0, s))); HALF[k] = [1, 2, 3].map((s) => bakeTree(tree(k, 0.5, s))); }
  FAR.crown = plain(false); FAR.pine = plain(true);
  matFarForm = paint({ leaf: true, double: true, rim: 0.2 }); rooted(matFarForm); matHard = paint({ local: false, stone: true }); matSoft = paint({ sway: 0.16, rim: 0.3, leaf: true, double: true });
  for (const k of ["fern", "flower", "reed", "tall", "broad", ...SPIRE.map((_, i) => "spire" + i)]) { NEAR[k] = [small(k)]; if (!/^(flower|reed)/.test(k)) HALF[k] = [small(k, true)]; }
  on("chunk", plant); on("chunkGone", uproot); on("mid", plantFar); on("midGone", uproot); on("chunkLod", look); on("midLod", (c, d) => { for (const m of c.plants || []) if (m.userData.form) upTo(m.geometry, (d > 4 ? 4.5 : d > 2 ? 2.4 : d > 1 ? 1.3 : 0) + (Q.detail < 3 ? 1.4 : 0)); else { m.count = Math.ceil(m.userData.n * (d > 6 ? 0.45 : d > 3 ? 0.7 : 1)); m.geometry.setDrawRange(...m.geometry.userData[d > (PHONE ? 0 : Q.detail < 3 ? 1 : Q.detail < 4 ? 2 : 3) ? "far" : "near"]); } });
  makeGrass(); on("quality", makeGrass);
}
const M = new THREE.Matrix4(), QT = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), SC = new THREE.Vector3(), COL = new THREE.Color();
function stand(list, geos, mat, shadow) {
  const m = new THREE.InstancedMesh(geos, mat, list.length); m.castShadow = !!shadow; m.receiveShadow = !!shadow; m.matrixAutoUpdate = false; if (shadow && mat === matTree) m.customDepthMaterial = shadowMat;
  list.forEach((f, i) => { const [, x, z, s, t, tone, h] = f; E.set(0, t, 0); M.compose(V.set(x, h - 0.06, z), QT.setFromEuler(E), SC.set(s, s * (0.9 + tone * 0.25), s)); m.setMatrixAt(i, M); m.setColorAt(i, COL.setRGB(0.88 + tone * 0.22, 0.92 + ((tone * 7) % 1) * 0.14, 0.86 + ((tone * 3) % 1) * 0.2)); });
  m.computeBoundingSphere(); m.userData.n = list.length; m.userData.top = topOf(geos, list); scene.add(m); return m;
}
/* Landforms (shapes.js): everything of a chunk in one mesh, or two if some of it has leaves; the tallest first, so that the
   small end of the list is let go by drawing less of it. */
function rooted(m) { const prev = m.onBeforeCompile; m.onBeforeCompile = (sh) => { prev(sh); sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 root;").replace("#include <begin_vertex>", "#include <begin_vertex>\nif (root.x > clip0.x && root.y > clip0.y && root.x < clip0.z && root.y < clip0.w) transformed *= 0.0;"); }; m.customProgramCacheKey = () => "formfar"; }
function upTo(g, least) { const l = g.userData.looms, e = g.userData.ends; let n = 0; while (n < l.length && l[n] >= least) n++; g.setDrawRange(0, n ? e[n - 1] : 0); }
const melt = (l, q, far) => { const g = merge(l, q, realmAt, far); g.userData.looms = l.map(loom); return g; };
function formMesh(list, mat) { const l = list.slice().sort((a, b) => loom(b) - loom(a)), m = new THREE.Mesh(new THREE.BufferGeometry(), mat); m.matrixAutoUpdate = false; m.still = true; m.receiveShadow = true; if (mat === matSoft) m.customDepthMaterial = shadowMat; m.userData = { form: l, made: [], own: true }; scene.add(m); return m; }
function formLook(m, d) { const q = d <= (Q.detail > 3 ? 1 : 0) && Q.detail > 2 ? 0 : d > 0 && Q.detail < 3 ? 2 : 1, u = m.userData, g = u.made[q] || (u.made[q] = melt(u.form, q)); m.geometry = g; upTo(g, d > 2 ? 0.6 : d > 1 ? 0.35 : 0); m.castShadow = Q.shadow > 0 && d <= 1; m.visible = Q.detail > 2 || d < 2 || m.material === matHard; }
function plant(c) {
  c.plants = []; c.solids = []; const shapes = c.flora.filter((f) => isShape(f[0])), soft = shapes.filter((f) => leafy(f[0])), hard = shapes.filter((f) => !leafy(f[0])); if (hard.length) c.plants.push(formMesh(hard, matHard)); if (soft.length) c.plants.push(formMesh(soft, matSoft));
  for (const f of c.flora) solidsOf(f, c.solids);
  const by = {}; for (const f of c.flora) { if (f[0] === "spire") f[0] += (SPIRES[f[7]] || SPIRES.hearth)[Math.floor((noise(f[1] / 31, f[2] / 31, 119) * 0.5 + 0.5) * 2.99)]; if (!NEAR[f[0]]) continue; const k = f[0] + (NEAR[f[0]].length > 1 ? Math.min(2, Math.floor(f[5] * 3)) : 0); (by[k] = by[k] || []).push(f); }
  for (const k in by) { const kind = by[k][0][0], v = +k.slice(-1), /* which of the two there are; asked by length it was always the second, and a fern has only one, so none was ever seen */ solid = BARK[kind]; const m = stand(by[k], NEAR[kind][v], solid ? matTree : matSmall, solid); m.userData.kind = kind; m.userData.v = v; c.plants.push(m); }
  look(c, away(c));
  for (const f of c.flora) if (BARK[f[0]]) { const r = (f[0] === "birch" ? 0.2 : 0.34) * f[3]; c.solids.push(box(f[1] - r, f[6] - 1, f[2] - r, f[1] + r, f[6] + 5 * f[3], f[2] + r, { kind: "wood", tree: f })); }
  for (const b of c.solids) world.add(b);
}
/** How a chunk's plants are drawn from this many rings off: whole trees and every flower close by, half trees and no small stuff further out, and only near ones cast shadows. */
function look(c, d) { const whole = Q.detail > 3 ? 1 : Q.detail > 2 ? 1 : 0, small = Q.detail > 3 ? 2 : 1, cast = Q.shadow > 2048 ? 2 : 1; for (const m of c.plants || []) { const k = m.userData.kind; if (m.userData.form) formLook(m, d); else if (BARK[k]) { m.geometry = (d <= whole ? NEAR : HALF)[k][m.userData.v]; m.castShadow = Q.shadow > 0 && d <= cast; } else { m.visible = d <= small; if (HALF[k]) { m.geometry = (d < 1 && Q.grass > 0.2 ? NEAR : HALF)[k][0]; m.count = Math.ceil(m.userData.n * (Q.detail > 3 ? 1 : Q.detail > 2 ? (PHONE ? 0.6 : d < 1 ? 1 : 0.8) : PHONE ? 0.3 : 0.45)); } } } }
const UP = new THREE.Vector3(0, 1, 0);
function plantFar(c) {
  c.plants = []; const shapes = c.flora.filter((f) => isShape(f[0])).sort((a, b) => loom(b) - loom(a)); if (shapes.length) { const m = new THREE.Mesh(melt(shapes, 2, true), matFarForm); m.matrixAutoUpdate = false; m.still = true; m.userData = { form: shapes, own: true }; scene.add(m); c.plants.push(m); }
  const by = { crown: [], pine: [] }; for (const f of c.flora) if (!isShape(f[0])) by[f[0] === "pine" ? "pine" : "crown"].push(f);
  for (const k in by) { const l = by[k]; if (!l.length) continue; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(((l[i][5] * 997) % 1) * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } // shuffled, so a tile seen from far off can drop the tail of the list and thin evenly
    const g = FAR[k].clone(); g.setDrawRange(...g.userData.near); const cell = new Float32Array(l.length), m = new THREE.InstancedMesh(g, matFar, l.length); m.matrixAutoUpdate = false;
    l.forEach((f, i) => { const [kind, x, z, s, t, tone, h] = f, hi = kind === "birch" ? 1.25 : kind === "willow" ? 0.95 : 1, L = FAR_COL[kind] || (FAR_COL[kind] = rgb(mixc(LEAF[kind][1], LEAF[kind][0], 0.62))), q = 0.86 + tone * 0.26; cell[i] = CARD[kind]; M.compose(V.set(x, h - 0.06, z), QT.setFromAxisAngle(UP, t), SC.set(s * (kind === "birch" ? 0.72 : 1), s * hi, s * (kind === "birch" ? 0.72 : 1))); m.setMatrixAt(i, M); m.setColorAt(i, COL.setRGB(L[0] * q, L[1] * q, L[2] * q)); });
    g.setAttribute("cell", new THREE.InstancedBufferAttribute(cell, 1)); m.computeBoundingSphere(); m.userData.n = l.length; m.userData.top = topOf(FAR[k], l); m.userData.own = true; scene.add(m); c.plants.push(m); }
}
function uproot(c) { for (const m of c.plants || []) { scene.remove(m); if (m.userData.made) for (const g of m.userData.made) g && g.dispose(); else if (m.userData.own) m.geometry.dispose(); if (m.dispose) m.dispose(); } for (const b of c.solids || []) world.remove(b); c.plants = c.solids = null; }
let world = null; export const setWorld = (w) => { world = w; };

/* ---------------- grass ---------------- */
let lawns = [];
/* A flower stands where a blade would: the same wrapping patch and the same wind, but its own stalk and five petals. They come
   in drifts, four to seven centimetres across, and shrink away under the camera, where one would fill the screen. */
/* Each land has a flower of its own, most of what grows there, and two that keep it company. few: how much less of any there is. */
const PETALS = { hearth: [0xd8482e, 0xf0e6cc, 0x7a86d8, 0], tide: [0xa496d8, 0xf2f0ea, 0xe89a86, 0.02], gale: [0x9cc4ea, 0xf6f4f0, 0xe6d27a, 0.01], stone: [0xb8709c, 0xd89a3c, 0xe8dcc4, 0.05], lumen: [0xf8f4e8, 0xf0cc6a, 0xb4d0f0, -0.03], dusk: [0x6cc0b4, 0x9a84c0, 0xb8c0a0, 0.1], scar: [0xc06a94, 0x6a5a78, 0x8a7898, 0.16] };
const pet = [0, 1, 2].map((i) => new THREE.Color(PETALS.hearth[i])), few = { value: 0 }, petC = new THREE.Color();
const FLOWER = `float drift = vn2(w * 0.16) * 0.65 + vn2(w * 0.55 + 7.0) * 0.35, keep = step(0.62 - mead * 0.12 + uFew, drift) * step(0.45, g.g) * smoothstep(1.3, 2.8, length(vec3(w.x, g.r + 0.3, w.y) - cameraPosition)) * fade;
          float up = (0.24 + off.z * 0.2) * smoothstep(0.4, 0.8, g.g) * (1.0 - press * 0.6), size = (0.027 + 0.017 * off.w) * keep * (1.0 + d * 0.012); vec2 tip2 = lean * 0.07 + blow * up * 0.9; float ca = cos(a), sa = sin(a);
          float hue = fract(floor(vn2(w * 0.05 + 3.0) * 5.0) * 0.37 + step(0.85, off.w) * 0.3); vec3 pet = hue < 0.52 ? uPet[0] : hue < 0.78 ? uPet[1] : uPet[2];
          vec3 q3 = vec3(position.x * ca - position.z * sa, position.y, position.x * sa + position.z * ca); q3.xz += (lean * 0.5) * -q3.y; q3.y += dot(q3.xz, lean) * 0.5;
          if (color.r < 0.5) { transformed = vec3(w.x, g.r - 0.02, w.y) + vec3(position.x * ca * 0.004, 0.0, position.x * sa * 0.004) * (1.0 + d * 0.1) + vec3(tip2.x, up, tip2.y) * vec3(t * t, t, t * t); vColor = soil * 1.1; }
          else { transformed = vec3(w.x + tip2.x, g.r - 0.02 + up, w.y + tip2.y) + q3 * size; vColor = color.g < 0.5 ? vec3(0.85, 0.5, 0.06) : pet * color.b; }
          if (keep < 0.05) transformed = vec3(0.0, -999.0, 0.0);`;
function flowerGeo(g) {
  const p = [], c = [], ix = [], v = (x, y, z, r, gg, b) => (p.push(x, y, z), c.push(r, gg, b), p.length / 3 - 1);
  ix.push(v(-1, 0, 0, 0, 1, 1), v(1, 0, 0, 0, 1, 1), v(0, 1, 0, 0, 1, 1));
  for (let k = 0; k < 5; k++) { const A = k / 5 * TAU, at = (r, o, y, b) => v(Math.cos(A + o) * r, y, Math.sin(A + o) * r, 1, 1, b), q = at(0.12, 0, 0, 0.62), l = at(0.72, -0.46, 0.2, 0.95), m = at(1, 0, 0.26, 1.12), n = at(0.72, 0.46, 0.2, 0.95); ix.push(q, l, m, q, m, n); }
  const o = v(0, 0.24, 0, 1, 0, 1), r = [0, 1, 2, 3].map((i) => v(Math.cos(i * 1.571) * 0.26, 0.12, Math.sin(i * 1.571) * 0.26, 1, 0, 1)); for (let i = 0; i < 4; i++) ix.push(o, r[i], r[(i + 1) % 4]);
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute("aux", new THREE.Float32BufferAttribute(new Array(p.length).fill(0), 3)); g.setIndex(ix);
}
/* Drawn grass is not a scattering of blades but tufts: neighbours lean out from one root, stand to one height and share one tone (what Ghost of Tsushima does
   with its clumps), turned a little to face you so that none is wasted edge on. Over the field goes a sheen the wind drives, which is most of what
   says "wind" in an animated meadow; the tips let the sun through when you look into it; and one in thirty is a stalk gone to seed.
   Close by there is a second layer, short and fine and thick, that covers the ground between them. */
function makeGrass() {
  for (const P of lawns) { for (const o of [...P.tiles.values(), ...P.free]) { scene.remove(o); o.geometry.dispose(); } P.g.dispose(); P.m.dispose(); }
  lawns = []; const q = Q.grass; if (!q) return;
  if (q < 0.2) { lawns = [patch(44, 3.6, "broad"), patch(44, 0.35, "flower")]; return; } // a few broad blades close by: a field is not a carpet even here
  lawns = [patch(q > 1 ? 118 : q > 0.5 ? 96 : 72, 13 * Math.min(1.7, q), "blade"), patch(q > 1 ? 72 : 56, 2.6 * Math.min(1.2, q) * (PHONE ? 0.5 : 1), "flower"), patch(q > 1 ? 42 : q > 0.5 ? 34 : 19, 34 * Math.min(1.5, q) * (PHONE ? 0.6 : 1), "under")];
}
/** One patch, so wide, so many to the square metre. It is laid in tiles that all share one scattering of blades, turned and flipped so nobody sees it
 *  repeat. A tile behind you is never sent to the card at all, one far off is sent only the blades that would have shown (they are kept in the order
 *  they thin out), each as one triangle: what Ghost of Tsushima does with a compute shader, done with the little a browser has. */
function patch(S2, thick, kind) {
  const flower = kind === "flower", under = kind === "under", tiles = Math.max(2, Math.round(S2 / (under ? 7 : 14))), T = S2 / tiles, n = Math.floor(T * T * thick), g = new THREE.InstancedBufferGeometry(), rnd = mulberry(flower ? 23 : under ? 31 : 9);
  if (flower) flowerGeo(g); else { // a blade: two segments and a tip
  g.setAttribute("position", new THREE.Float32BufferAttribute([-0.8, 0, 0, 0.8, 0, 0, -0.78, 0.45, 0, 0.78, 0.45, 0, 0, 1, 0], 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(new Array(15).fill(1), 3)); g.setAttribute("aux", new THREE.Float32BufferAttribute(new Array(15).fill(0), 3)); g.setIndex([0, 1, 4, 0, 1, 2, 1, 3, 2, 2, 3, 4]); } // far off it is the first triangle alone
  const off = new Float32Array(n * 4); for (let i = 0; i < n; i++) { off[i * 4] = rnd() * T; off[i * 4 + 1] = rnd() * T; off[i * 4 + 2] = rnd(); off[i * 4 + 3] = (i + rnd()) / n; }
  g.setAttribute("off", new THREE.InstancedBufferAttribute(off, 4));
  const m = paint({ double: true, rim: 0, lawn: true, cel: 0 }), prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh) => {
    prev(sh); sh.uniforms.ground = { value: groundTex }; sh.uniforms.eye = U.eye; sh.uniforms.uFwd = U.fwd; sh.uniforms.uPet = { value: pet }; sh.uniforms.uFew = few;
    sh.vertexShader = sh.vertexShader.replace("void main() {", `uniform vec2 uCloudy; uniform highp sampler2D uNoise; float vn3(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return textureLod(uNoise, (i + f + 0.5) * 0.00390625, 0.0).r; } /* out of the same card as the ground asks: worked out afresh the numbers differ, and blades stood dark in the sun */ ${CLOUD_GLSL.replace(/\bvn\(/g, "vn3(")}
void main() {`).replace("#include <common>", `#include <common>\nattribute vec4 off; varying float vShade; uniform vec3 uPet[3]; uniform float uFew; uniform vec3 sunDir, glowCol; uniform float uNight; uniform highp sampler2D ground; /* highp: three packed colours in one number. Left unsaid, a phone reads it at half precision, and the grass is black, or shines */ uniform vec3 eye; uniform vec3 uFwd;
      float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); } float vn2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + 1.0), f.x), f.y); }
      vec4 gt(ivec2 c) { return texelFetch(ground, c & ${TEX - 1}, 0); }
      vec4 lay(vec2 w) { vec2 p = w * 0.5, b = floor(p), f = p - b; ivec2 c = ivec2(b); vec4 a = gt(c), x = gt(c + ivec2(1, 0)), z = gt(c + ivec2(0, 1)); float h = a.r + (x.r - a.r) * f.x + (z.r - a.r) * f.y;
        if (f.x + f.y > 1.0) { float d = gt(c + 1).r; h = d + (z.r - d) * (1.0 - f.x) + (x.r - d) * (1.0 - f.y); } return vec4(h, mix(mix(a.g, x.g, f.x), z.g, f.y * 0.5), a.b, a.a); }`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vec2 tile = vec2(modelMatrix[3].x, modelMatrix[3].z); vShade = 0.0; vWaveN = vec2(0.0); { vec2 ti = floor(tile / ${T.toFixed(4)} + 0.5), o2 = off.xy; if (mod(ti.x, 2.0) > 0.5) o2.x = ${T.toFixed(4)} - o2.x; if (mod(ti.y, 2.0) > 0.5) o2.y = ${T.toFixed(4)} - o2.y; if (mod(ti.x + ti.y * 2.0, 3.0) > 1.5) o2 = o2.yx; vec2 w = tile + o2; vec2 ew = w - eye.xz + uFwd.xy * 7.0; if (dot(ew, uFwd.xy) < uFwd.z * length(ew)) transformed = vec3(0.0, -999.0, 0.0); /* not in sight: ask no more about it */ else {
          ${flower ? "" : `vec2 ci = floor(w / 1.15), cc = (ci + 0.2 + 0.6 * vec2(h2(ci), h2(ci + 17.3))) * 1.15, out2 = w - cc; float ck = h2(ci + 5.1); w -= out2 * ${under ? "0.1" : "0.3"} * step(0.2, ck); out2 /= max(length(out2), 0.05);`}
          vec4 g = lay(w); float d = length(w - eye.xz), fade = 1.0 - smoothstep(${(S2 * 0.3).toFixed(1)}, ${(S2 * 0.49).toFixed(1)}, d);
          float clump = sin(w.x * 0.7) * cos(w.y * 0.6) * 0.2 + 0.75${flower ? "" : " + (ck - 0.5) * 0.45"}, stalk = ${flower || under ? "0.0" : "step(0.967, fract(off.z * 31.7)) * smoothstep(0.35, 0.6, vn3(w * 0.035 + 9.0))"}; float tall = ${under ? "(0.13 + off.z * 0.15)" : "(0.26 + off.z * 0.42) * (1.0 + stalk * 0.75)"} * clump * ${flower || kind === "broad" ? "smoothstep(off.w * 0.5, off.w * 0.5 + 0.3, g.g)" : "smoothstep(ck * 0.42 + off.w * 0.18, ck * 0.42 + off.w * 0.18 + 0.1, g.g)" /* towards a path whole tufts are missing, and those there are stand at their height: grass that only shrinks looks mown */} * (0.35 + 0.65 * fade) * step(0.12, g.g) * step(off.w, 0.35 + fade); float wide = (${under ? "0.011 + 0.008 * off.z + d * 0.0011" : "0.018 + 0.013 * off.w + d * 0.0014"}) * (1.0 - 0.45 * stalk); ${kind === "broad" ? "wide *= 2.7;" : ""}
          float a = off.w * 40.0; vec2 side = vec2(cos(a), sin(a)), lean = vec2(-side.y, side.x); float t = position.y; ${flower ? "" : `lean = normalize(lean + out2 * 1.1 + 1e-4); side = vec2(lean.y, -lean.x);
          { vec2 v = normalize(w - cameraPosition.xz + 1e-4), f = vec2(v.y, -v.x); side = normalize(side + f * (dot(side, f) < 0.0 ? -0.8 : 0.8) + 1e-4); }`}
          vec2 blow; float gu = gustAt(w), sheen = 0.0, waveCrest = 0.0, waveTrough = 0.0;
          if (uWindWave.w > 0.005) {
            vec2 wd = uWindWave.xy; float wp = dot(w, wd), wq = dot(w, vec2(-wd.y, wd.x));
            float wv = vn3(vec2(wp * 0.014 - uWindWave.z * 0.012, wq * 0.018)) * 2.0 - 1.0;
            float s1 = sin(wp * 0.165 - uWindWave.z * 0.165 + wv * (2.2 + uWindStyle.x * 1.8)) * 0.5 + 0.5; s1 = s1 * s1 * (3.0 - 2.0 * s1);
            float s2 = vn3(vec2(wp * (0.085 + 0.04 * uWindStyle.x) - uWindWave.z * 0.11, wq * (0.024 + 0.022 * uWindStyle.x) + wv * 0.45));
            waveCrest = smoothstep(0.28 - 0.08 * uWindStyle.x, 0.84, s1 * 0.55 + s2 * 0.55);
            float str = min(uWindWave.w, 2.0), distBoost = 1.0 + smoothstep(10.0, 50.0, d) * 0.45;
            float flut = sin(uTime * (4.2 + uWindStyle.x * 4.8) + off.z * 30.0 + wp * 0.35) * (0.09 + 0.12 * uWindStyle.x);
            float push = (0.18 + waveCrest * (0.85 + 0.35 * uWindStyle.w) + flut) * str * (0.55 + 0.45 * uWindStyle.w);
            blow = (wd * push + vec2(-wd.y, wd.x) * (wv * 0.22 * uWindStyle.x * str)) * distBoost + uGust.xy * gu * (0.65 + 0.45 * uWindStyle.w);
            float bl = length(blow); if (bl > 1.35) blow *= (1.35 + (bl - 1.35) * 0.18) / bl;
            sheen = min(waveCrest * clamp(str * 0.85, 0.0, 1.45) * uWindStyle.y, 1.35);
            waveTrough = (1.0 - waveCrest) * clamp(str * 0.72, 0.0, 1.25) * uWindStyle.z;
            vWaveN = wd * clamp((waveCrest - 0.38) * str * uWindStyle.w * 0.52, -0.65, 0.75) * t;
          } else {
            blow = uWind.xy * uWind.z * (0.35 + 0.4 * sin(uTime * 1.6 + dot(w, vec2(0.18, 0.13))) + 0.12 * sin(uTime * 5.0 + off.z * 30.0)); blow += uGust.xy * gu * 1.25; sheen = smoothstep(0.52, 0.86, vn3(w * vec2(0.055, 0.075) - uWind.xy * uTime * 0.42)) * min(uWind.z, 1.4); blow += uWind.xy * sheen * 0.4;
          }
          vec2 away = w - uMe.xz; float md = length(away); float press = (1.0 - smoothstep(0.25, 1.05, md)) * step(abs(uMe.y - g.r), 1.2);
          vec2 bend = (lean * (0.15 + 0.35 * off.z) + blow) * t * t * tall * 1.1 + away / max(md, 0.05) * press * t * 0.45;
          float dropY = uWindWave.w > 0.005 ? min(dot(bend, bend) * 0.5, t * tall * 0.72) : dot(bend, bend) * 0.5;
          transformed = vec3(w.x, g.r - 0.03, w.y) + vec3(side.x * position.x * wide, t * tall * (1.0 - press * 0.65), side.y * position.x * wide) + vec3(bend.x, -dropY, bend.y); if (tall < 0.03) transformed = vec3(0.0, -999.0, 0.0);
          float pk = g.b; vec3 soil = vec3(floor(pk / 4096.0), floor(mod(pk, 4096.0) / 64.0), mod(pk, 64.0)) / 63.0; soil = pow(clamp(soil, 0.0, 1.0), vec3(2.1)); float mead = sin(w.x * 0.031 + 2.0) * sin(w.y * 0.027) * 0.5 + 0.5, dry = smoothstep(0.55, 0.95, fract(off.z * 7.3 + mead * 0.5)); soil *= mix(vec3(0.84, 0.97, 1.0), vec3(1.14, 1.05, 0.84), smoothstep(0.3, 0.7, vn3(w * 0.011 + 3.0) * 0.6 + vn3(w * 0.031) * 0.4)); /* the ground's own drift of warm and cool (terrain.js), or the blades stand on it like something spilt */
          vec3 tip = soil * mix(vec3(1.42, 1.45, 1.22), vec3(1.85, 1.6, 1.05), dry * 0.6) + vec3(0.015, 0.03, 0.01); ${flower ? "" : "tip *= mix(vec3(0.88, 0.96, 1.04), vec3(1.12, 1.05, 0.9), ck);"}
          if (uWindWave.w > 0.005) {
            float sheenK = 0.42 + smoothstep(10.0, 48.0, d) * 0.2;
            vColor = mix(soil * ${under ? "0.8" : "0.7"}, tip, t * t * 0.4 + t * 0.6) * (0.94 + 0.12 * off.z) * (1.0 - waveTrough * 0.22 * (0.35 + 0.65 * t)) * (1.0 + (gu * 0.22 + sheen * sheenK) * t) * mix(vec3(1.0), mix(vec3(1.12, 1.18, 0.9), vec3(1.05, 1.1, 1.2), uNight * 0.7), waveCrest * 0.55 * t);
          } else {
            vColor = mix(soil * ${under ? "0.8" : "0.7"}, tip, t * t * 0.4 + t * 0.6) * (0.94 + 0.12 * off.z) * (1.0 + (gu * 0.3 + sheen * 0.26) * t);
          }
          { vec3 v = normalize(vec3(w.x, g.r, w.y) - cameraPosition); float thru = max(dot(v, sunDir) * 0.6 + 0.4 * dot(normalize(v.xz + 1e-4), normalize(sunDir.xz + 1e-4)), 0.0); vColor += vColor * vec3(1.0, 0.95, 0.45) * glowCol * thru * thru * t * 0.6 * (1.0 - uNight); }
          vColor = mix(vColor, vec3(0.5, 0.43, 0.3), stalk * t * 0.62);
          ${flower ? FLOWER : ""} vShade = cloudShade(w - 0.5 * g.r); } } transformed.xz -= tile;`);
  };
  m.customProgramCacheKey = () => "lawn " + kind + S2;
  return { g, m, S2, T, n, flower, under, tiles: new Map(), free: [] };
}
function lawnMesh(P) { const g = new THREE.InstancedBufferGeometry(); for (const k in P.g.attributes) g.setAttribute(k, P.g.attributes[k]); g.setIndex(P.g.index); const o = new THREE.Mesh(g, P.m); o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false; o.boundingSphere = new THREE.Sphere(new THREE.Vector3(), P.T); o.receiveShadow = Q.shadow > 0; /* on every machine that has shadows: lit blades standing in dark shade are the first thing the eye goes to */ scene.add(o); return o; }
/** Every frame: which tiles are in reach of the eye, and how much of each. ease 0..1: less, when the machine is short of breath. */
export function lawn(x, z, ease) {
  { const p = PETALS[S.mood && S.mood.realm] || PETALS.hearth; pet.forEach((c, i) => c.lerp(petC.set(p[i]), 0.02)); few.value += (p[3] - few.value) * 0.02; }
  for (const P of lawns) {
    const { T, S2 } = P, R = S2 * 0.49, i0 = Math.floor((x - R) / T), i1 = Math.floor((x + R) / T), j0 = Math.floor((z - R) / T), j1 = Math.floor((z + R) / T);
    for (const [k, o] of P.tiles) if (o.ti < i0 || o.ti > i1 || o.tj < j0 || o.tj > j1) { P.tiles.delete(k); o.visible = false; P.free.push(o); }
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const k = i * 65536 + j; let o = P.tiles.get(k);
      if (!o) { o = P.free.pop() || lawnMesh(P); o.ti = i; o.tj = j; o.due = 0; o.matrix.makeTranslation(i * T, 0, j * T); o.matrixWorld.copy(o.matrix); P.tiles.set(k, o); }
      if (--o.due < 0) { o.due = 90 + (i * 7 + j * 3 & 31); let lo = 1e9, hi = -1e9; for (let a = 0; a <= 2; a++) for (let b = 0; b <= 2; b++) { const h = height((i + a / 2) * T, (j + b / 2) * T); lo = Math.min(lo, h); hi = Math.max(hi, h); } const c = (hi - lo) / 2 + 2.5; o.boundingSphere.center.set(T / 2, (lo + hi) / 2 + 0.3, T / 2); o.boundingSphere.radius = Math.hypot(T * 0.72, c); }
      const d = Math.hypot(Math.max(i * T - x, 0, x - (i + 1) * T), Math.max(j * T - z, 0, z - (j + 1) * T)), t = Math.min(1, Math.max(0, (d - S2 * 0.3) / (S2 * 0.19))), fade = 1 - t * t * (3 - 2 * t);
      o.visible = d < R; const far = d > Math.max(14, S2 * 0.2); if (!P.flower) o.geometry.setDrawRange(far ? 0 : 3, far ? 3 : 9); o.geometry.instanceCount = P.flower ? P.n : Math.ceil(P.n * Math.min(1, 0.35 + fade) * ease);
    }
  }
}
