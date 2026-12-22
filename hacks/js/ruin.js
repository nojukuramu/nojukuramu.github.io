/* ruin.js — the building the arena is the bottom of.
 *
 * ART.md: a flooded atrium whose glass roof has come down. The arena's own walls
 * stop at eighteen metres and its lid is at twenty-six; everything here is behind
 * the first or above the second, so nobody can reach it and none of it needs a
 * brush. The two exceptions are cables: the four that each kite hangs by, and a
 * few loose ends that stop well over anybody's head.
 *
 *   - the upper storeys: bays four metres wide and four and a half high, each side
 *     to a skyline of its own (SKYLINE). Low and broken towards the sun, so that
 *     it gets in; tall across from it, where its light lands.
 *   - the roof: arched trusses, one snapped with half of it hanging, the purlins
 *     and glazing bars that are left, and a few panes. It is what cuts the sun
 *     into shafts, so its gaps are the point of it.
 *
 * It is all boxes and bars, worked out once from a fixed seed and merged by
 * material: five draws and one more for the glass, and nothing per frame. */

import * as THREE from "three";
import { world } from "./game.js";
import { mulberry32 } from "./util.js";

const WALL = 18, STOREY = 4.5, BAY = 4, EDGE = 64;
/* How high each side still stands, [metres along it, height]: straight lines between, roughened. Side 0 is
   +x, 1 is +z, 2 is -x, 3 is -z; the sun comes in over 1 and 2. */
const SKYLINE = [
  [[-72, 30], [-50, 34], [-34, 35], [-20, 31], [-9, 25], [-3, 19], [5, 18], [11, 24], [20, 33], [40, 36], [52, 31], [72, 28]],
  [[-72, 21], [-56, 18], [-30, 18], [-24, 24], [-14, 28], [-5, 27], [0, 18], [27, 18], [34, 22], [46, 27], [72, 32]],
  [[-72, 32], [-54, 27], [-42, 23], [-34, 18], [-7, 18], [-2, 23], [6, 24], [11, 18], [42, 18], [50, 23], [72, 21]],
  [[-72, 33], [-52, 35], [-38, 29], [-29, 20], [-24, 18], [-14, 18], [-8, 26], [4, 32], [24, 35], [40, 28], [47, 23], [56, 28], [72, 31]]
];

let pick = null, shade = true;
const meshes = [];

function build() {
  const rnd = mulberry32(90210), out = {};
  const buck = (m) => (out[m] = out[m] || { pos: [], nor: [], uv: [], col: [] });
  const near = (a, b) => a + (b - a) * rnd();

  /* ---- two ways of putting something down ---- */
  // each face: which axis it looks along, which way, and its four corners wound outwards
  const FACES = [[0, 1, [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]]], [0, -1, [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]]], [1, 1, [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]]],
    [1, -1, [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]], [2, 1, [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]], [2, -1, [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]]]];
  /** A box, in the world. Its sides are darker at the top, where the wet comes off a ledge; its underside, darkest. */
  function box(mat, a, b, tint, k) {
    const B = buck(mat), lo = [0, 1, 2].map((i) => Math.min(a[i], b[i])), hi = [0, 1, 2].map((i) => Math.max(a[i], b[i]));
    for (const [ax, s, C] of FACES) for (const q of [0, 1, 2, 0, 2, 3]) {
      const p = C[q].map((v, i) => (v ? hi[i] : lo[i])), e = k * (ax === 1 ? (s > 0 ? 1.08 : 0.5) : C[q][1] ? 0.84 : 1);
      B.pos.push(p[0], p[1], p[2]); B.nor.push(ax === 0 ? s : 0, ax === 1 ? s : 0, ax === 2 ? s : 0);
      B.uv.push(ax === 0 ? p[2] : p[0], ax === 1 ? p[2] : p[1]);
      B.col.push(tint[0] * e, tint[1] * e, tint[2] * e);
    }
  }
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), ALONG = new THREE.Vector3(1, 0, 0);
  /** A bar from p to q, `w` thick and `h` deep: four sides, no ends. */
  function bar(mat, p, q, w, h, tint) {
    const B = buck(mat), L = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    if (L < 1e-3) return;
    Z.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]).divideScalar(L);
    X.crossVectors(Math.abs(Z.y) > 0.95 ? ALONG : UP, Z).normalize(); Y.crossVectors(Z, X);
    // round the bar: each side's outward direction, and which way across it keeps the winding outward
    for (const [N, T, s, r, hn, ht] of [[X, Y, 1, 1, w, h], [Y, X, 1, -1, h, w], [X, Y, -1, -1, w, h], [Y, X, -1, 1, h, w]]) {
      const c = (o, t) => [o[0] + (N.x * s * hn + T.x * r * t * ht) / 2, o[1] + (N.y * s * hn + T.y * r * t * ht) / 2, o[2] + (N.z * s * hn + T.z * r * t * ht) / 2];
      const Q = [[c(p, -1), 0, 0], [c(p, 1), 0, ht], [c(q, 1), L, ht], [c(q, -1), L, 0]], e = N.y * s < -0.5 ? 0.6 : 1;
      for (const i of [0, 1, 2, 0, 2, 3]) { B.pos.push(...Q[i][0]); B.nor.push(N.x * s, N.y * s, N.z * s); B.uv.push(Q[i][1], Q[i][2]); B.col.push(tint[0] * e, tint[1] * e, tint[2] * e); }
    }
  }
  /** A slack cable: a few straight pieces, sagging `sag` in the middle. */
  function cable(p, q, sag, w, n) {
    let a = p;
    for (let i = 1; i <= n; i++) {
      const t = i / n, b = [0, 1, 2].map((j) => p[j] + (q[j] - p[j]) * t - (j === 1 ? sag * 4 * t * (1 - t) : 0));
      bar("rust", a, b, w, w, DARK); a = b;
    }
  }
  const DARK = [0.16, 0.15, 0.14], IRON = [0.62, 0.6, 0.58], RUST = [0.85, 0.8, 0.76], PLASTER = [0.95, 0.93, 0.88], CONC = [0.8, 0.78, 0.74], RAW = [0.9, 0.86, 0.8], WOOD = [0.95, 0.9, 0.82];

  /* ---- the upper storeys ---- */
  // a side's own axes: along it, up, and out behind the wall
  const at = (side, s, y, d) => { const o = EDGE + 0.05 + d; return side === 0 ? [o, y, s] : side === 1 ? [s, y, o] : side === 2 ? [-o, y, s] : [s, y, -o]; };
  const put = (side, mat, s0, s1, y0, y1, d0, d1, tint, k) => box(mat, at(side, s0, y0, d0), at(side, s1, y1, d1), tint, k === undefined ? 1 : k);
  const skyline = (side, s) => {
    const L = SKYLINE[side];
    for (let i = 1; i < L.length; i++) if (s <= L[i][0]) { const [a, h] = L[i - 1], [b, g] = L[i]; return h + (g - h) * (s - a) / (b - a); }
    return WALL;
  };
  const rebar = (side, s, y, d) => { for (let i = 0; i < 2; i++) { const x = s + near(-0.2, 0.2), l = near(0.5, 1.3); bar("rust", at(side, x, y, d), at(side, x + near(-0.35, 0.35), y + l, d + near(0, 0.3)), 0.05, 0.05, IRON); } };

  for (let side = 0; side < 4; side++) for (let bay = -17; bay < 17; bay++) {
    const s0 = bay * BAY, s1 = s0 + BAY, mid = s0 + BAY / 2, top = skyline(side, mid) + near(-1.6, 1.6);
    if (top < WALL + 0.8) continue;
    const depth = near(4.5, 6.5), fade = near(0.82, 1.05);
    for (let f = WALL; f < top; f += STOREY) {
      const whole = top >= f + STOREY, roll = rnd(), ground = f === WALL;
      // the floor it stands on, its broken front showing the stone in it
      if (!ground) { put(side, "concrete", s0, s1, f - 0.4, f, 0.12, depth, CONC, fade); put(side, "slabedge", s0, s1, f - 0.42, f + 0.05, 0, 0.14, RAW, fade); }
      if (whole) {
        put(side, "peeled", s0 - 0.4, s0 + 0.4, f, f + STOREY - 0.4, 0, 0.7, PLASTER, fade * 1.04);
        if (roll < 0.3) {
          // a gallery, open to the hall: what is left of its rail
          if (rnd() < 0.7) for (const y of [0.55, 1.05]) bar("rust", at(side, s0 + 0.4, f + y, 0.3), at(side, rnd() < 0.7 ? s1 - 0.4 : mid + near(-0.8, 0.6), f + y - (rnd() < 0.3 ? 0.4 : 0), 0.3), 0.06, 0.06, IRON);
        } else {
          const w = 1.05, sill = 1.05, head = 3.35;
          put(side, "peeled", s0 + 0.4, mid - w, f, f + STOREY - 0.4, 0.2, 0.55, PLASTER, fade);
          put(side, "peeled", mid + w, s1 - 0.4, f, f + STOREY - 0.4, 0.2, 0.55, PLASTER, fade);
          put(side, "peeled", mid - w, mid + w, f, f + sill, 0.2, 0.55, PLASTER, fade);
          put(side, "peeled", mid - w, mid + w, f + head, f + STOREY - 0.4, 0.2, 0.55, PLASTER, fade * 0.95);
          put(side, "concrete", mid - w - 0.15, mid + w + 0.15, f + sill - 0.14, f + sill, 0.05, 0.6, CONC, fade);
          if (roll > 0.88) for (let i = 0; i < 4; i++) { const y = f + sill + 0.15 + i * 0.58, t = near(-0.12, 0.12); bar("boards", at(side, mid - w - 0.2, y - t, 0.16), at(side, mid + w + 0.2, y + t, 0.16), 0.06, 0.42, WOOD); }
          else if (roll > 0.62) bar("rust", at(side, mid, f + sill, 0.35), at(side, mid + near(-0.05, 0.3), f + head, 0.35), 0.07, 0.07, IRON);      // a mullion, if that
        }
      } else {
        // where it gave way: a ragged edge a brick or two at a time, lower where a window was
        const h = top - f, post = Math.min(STOREY, h + 1.2);
        // the break wanders, each piece starting from the last, from this bay's height to the next one's
        const next = skyline(side, mid + BAY) - f;
        let y = h + near(-0.6, 0.4);
        for (let a = s0; a < s1 - 0.05;) {
          const w = Math.min(s1 - a, near(0.3, 1.25)), k = (a - s0) / BAY;
          y += (h + (next - h) * k - y) * 0.45 + near(-0.42, 0.34);
          const t = Math.max(0.2, Math.min(STOREY - 0.4, y));
          put(side, "peeled", a, a + w, f, f + t, 0.2, 0.55, PLASTER, fade);
          // the core of the wall, a little proud of its fallen plaster
          put(side, "slabedge", a + 0.04, a + w * near(0.5, 1), f + t - 0.02, f + t + near(0.06, 0.2), 0.24, 0.51, RAW, fade * 0.9);
          a += w;
        }
        if (rnd() < 0.45) { put(side, "concrete", s0 - 0.3, s0 + 0.3, f, f + post, 0.1, 0.7, CONC, fade); rebar(side, s0, f + post, 0.4); }
        if (rnd() < 0.4 && !ground) rebar(side, near(s0, s1), f, depth * 0.6);
      }
      // the room behind: a back wall in its own shade, with a door in it, or nothing but sky
      if (whole && rnd() < 0.58) {
        const y1 = f + STOREY - 0.4;
        if (rnd() < 0.4) { put(side, "peeled", s0, mid - 0.6, f, y1, depth, depth + 0.3, PLASTER, 0.34); put(side, "peeled", mid + 0.6, s1, f, y1, depth, depth + 0.3, PLASTER, 0.34); put(side, "peeled", mid - 0.6, mid + 0.6, f + 2.3, y1, depth, depth + 0.3, PLASTER, 0.3); }
        else put(side, "peeled", s0, s1, f, y1, depth, depth + 0.3, PLASTER, near(0.3, 0.42));
      }
    }
  }

  /* ---- the roof ---- */
  const SPRING = 32.5, RISE = 5.5, DEEP = 2.8, STEP = 4;
  const arch = (x) => SPRING + RISE * (1 - (x / EDGE) * (x / EDGE));
  const TRUSS = [-56, -40, -24, -8, 8, 24, 40, 56], node = {};
  // one has lost its middle, over the sun's way in: nothing hangs from there
  const lost = (z, x) => z === 40 && x > -24 && x < 12;
  /** A truss between two of its panel points. `move` bends it out of true. */
  function truss(z, x0, x1, move) {
    const P = (x, up) => move([x, arch(x) + (up ? DEEP : 0), z]);
    for (let x = x0; x < x1; x += STEP) {
      const i = Math.round(x / STEP), a = P(x, 0), b = P(x + STEP, 0), c = P(x, 1), d = P(x + STEP, 1);
      bar("rust", a, b, 0.42, 0.3, RUST); bar("rust", c, d, 0.42, 0.34, RUST);
      if (rnd() > 0.05) bar("rust", a, c, 0.2, 0.2, IRON);
      if (rnd() > 0.07) bar("rust", i & 1 ? a : c, i & 1 ? d : b, 0.18, 0.18, IRON);
      // the plates the pieces are riveted to
      for (const p of [a, c]) bar("rust", [p[0] - 0.4, p[1], p[2]], [p[0] + 0.4, p[1], p[2]], 0.5, 0.75, IRON);
    }
  }
  for (const z of TRUSS) {
    const warp = near(-0.5, 0.5), bend = (p) => [p[0], p[1] - Math.max(0, 1 - Math.abs(p[0] - warp * 60) / 30) * Math.abs(warp) * 1.6, p[2] + Math.sin((p[0] + 64) / 128 * Math.PI) * warp * 1.4];
    if (z === -24) {
      // the one that snapped: a stub on one side, and on the other a long piece that swung down on its last rivets
      truss(z, -68, -36, (p) => p);
      const hx = 64, hy = arch(64), c = Math.cos(0.17), s = Math.sin(0.17);
      truss(z, 12, 68, (p) => { const dx = p[0] - hx, dy = p[1] - hy; return [hx + dx * c - dy * s, Math.max(26.6, hy + dx * s + dy * c), z + (64 - p[0]) * 0.05]; });
      for (const [y, l] of [[arch(-36), 2.2], [arch(-36) + DEEP, 1.5]]) bar("rust", [-36, y, z], [-36 + l, y - l * 0.7, z + 0.3], 0.3, 0.24, RUST);
      continue;
    }
    if (z === 40) { truss(z, -68, -20, bend); truss(z, 8, 68, bend); } else truss(z, -68, 68, bend);
    node[z] = bend;
  }
  // purlins from truss to truss, and the glazing bars still held between them. Fewest where the sun comes from
  const G = buck("glass");
  for (let t = 0; t + 1 < TRUSS.length; t++) for (let x = -60; x <= 60; x += 8) {
    const za = TRUSS[t], zb = TRUSS[t + 1], A = node[za], B = node[zb], sunny = x < 10 && za > -10;
    if (!A || !B || lost(za, x) || lost(zb, x) || rnd() < (sunny ? 0.45 : 0.22)) continue;
    const p = A([x, arch(x) + DEEP + 0.25, za]), q = B([x, arch(x) + DEEP + 0.25, zb]);
    if (rnd() < 0.14) { bar("rust", p, [p[0] + near(-1, 1), p[1] - near(3, 5), p[2] + near(9, 12)], 0.26, 0.3, RUST); continue; }      // come away at one end
    bar("rust", p, q, 0.26, 0.3, RUST);
    if (rnd() > (sunny ? 0.3 : 0.55)) continue;
    const to = (k, dx) => [p[0] + dx, p[1] + (q[1] - p[1]) * k + (arch(x + dx) - arch(x)) + 0.2, p[2] + (q[2] - p[2]) * k];
    for (let i = 1; i < 8; i++) {
      if (rnd() < 0.2) continue;
      const k = i / 8, broken = rnd() < 0.25;
      bar("rust", to(k, 0), to(k, broken ? near(2, 5) : 8), 0.12, 0.14, IRON);
      if (broken || i > 6 || rnd() > 0.3) continue;
      // a pane or two still in the frame: two metres by two, as the glass was made
      for (const o of rnd() < 0.5 ? [0] : [2, 4]) {
        const Q = [to(k, o), to(k, o + 2), to(k + 0.125, o + 2), to(k + 0.125, o)], uv = [[0, 0], [2, 0], [2, 2], [0, 2]], tint = near(0.85, 1.1);
        for (const j of [0, 2, 1, 0, 3, 2]) { G.pos.push(...Q[j]); G.nor.push(0, 1, 0); G.uv.push(...uv[j]); G.col.push(tint, tint, tint); }
      }
    }
  }
  // cables: the four each kite hangs by, up to the truss over it; and loose ends, none of them within reach
  const held = TRUSS.filter((z) => node[z]);
  for (const b of world().brushes) {
    if (b.kind !== "kite") continue;
    const cz = (b.min[2] + b.max[2]) / 2, z = held.reduce((m, t) => (Math.abs(t - cz) < Math.abs(m - cz) ? t : m));
    for (const x of [b.min[0] + 0.12, b.max[0] - 0.12]) for (const w of [b.min[2] + 0.12, b.max[2] - 0.12]) { const g = Math.round(x / STEP) * STEP; bar("rust", [x, b.max[1] - 0.05, w], node[z]([g, arch(g), z]), 0.05, 0.05, DARK); }
  }
  for (let i = 0; i < 18; i++) {
    const z = held[Math.floor(rnd() * held.length)], x = Math.round(near(-13, 13)) * STEP, x2 = x + (x > 0 ? -12 : 12);
    if (lost(z, x) || lost(z, x2)) continue;
    const p = node[z]([x, arch(x), z]);
    if (i % 3) cable(p, [x + near(-1.2, 1.2), near(20.6, 27), z + near(-1.2, 1.2)], 0, 0.07, 1);
    else cable(p, node[z]([x2, arch(x2), z]), near(2, 5), 0.07, 8);
  }
  return out;
}

/** o.material(name) gives the kit's material for the tier in force; it is asked again when the tier changes. */
export function initRuin(scene, o) {
  if (meshes.length) return;
  pick = o.material;
  const out = build();
  for (const name in out) {
    const B = out[name], g = new THREE.BufferGeometry();
    for (const [k, a, n] of [["position", B.pos, 3], ["normal", B.nor, 3], ["uv", B.uv, 2], ["color", B.col, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    const m = new THREE.Mesh(g, pick(name));
    m.name = name; m.receiveShadow = true;
    if (name === "glass") m.renderOrder = 3;
    scene.add(m); meshes.push(m);
  }
  ruinTier(false, shade);
}
/** Safe before initRuin. Every tier keeps the whole building: it is most of the view upwards, and cheap. Glass this
    dirty does dim the light, but a hard-edged shadow of it would read as a slab, so it casts none. */
export function ruinTier(low, shadows) {
  shade = !!shadows;
  for (const m of meshes) { m.material = pick(m.name); m.castShadow = shade && m.name !== "glass"; }
}
