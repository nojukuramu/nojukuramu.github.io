/* structures.js — what the arena's brushes are made to look like.
 *
 * map.js says where the arena is solid; this says what the solid things are. A
 * crate brush is a stack of plank crates, the launch decks are shipping
 * containers three high, the perch is a concrete bunker, the Core a brick
 * machine hall with containers on its roof, the Skyway a steel catwalk on
 * trusses — an old industrial yard that people have been training in.
 *
 * The brush stays the truth. Everything here is laid on a brush's own faces,
 * and stands off them by four centimetres at the most (one, where feet go), so
 * what you see is what you hit, bump into and climb. The two exceptions are
 * out of reach of a head: the trusses hanging under the Skyway and the kites.
 * Depth beyond that is painted, as shade.
 *
 * Joints, plates and planks sit on one- and two-metre modules on purpose: the
 * grid the arena used to wear was how you judged a jump, and these are that
 * grid, wearing clothes.
 *
 * One quarter is built and turned four ways, like the map; each copy gets its
 * own fading, and its own paint on the containers. Shade in corners, under
 * slabs and along the foot of walls is worked out once per corner of every
 * tile and baked into the colour.
 *
 * Pure arithmetic, no three.js: buildStructures(W) returns plain arrays by
 * material name. UVs are in metres, colours are linear and meant to multiply
 * a light base. */

const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const lin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const T = (hex) => [lin((hex >> 16) / 255), lin(((hex >> 8) & 255) / 255), lin((hex & 255) / 255)];
const by = (t, k) => [t[0] * k, t[1] * k, t[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/* Real paint, years old: the hue map.js gives each kind, with most of its colour gone. */
const C = {
  concrete: T(0xb9b7b0), slab: T(0x9ea3a8), wall: T(0x98a0ab), dark: T(0x33373d), gun: T(0x4c5258), joint: T(0x3a3d40),
  wood: T(0xc2a57c), batten: T(0xa88860), iron: T(0x5c6066), brickRed: T(0xb0705c), brickOrange: T(0xc4906a), brickBlue: T(0x8f99a8),
  blue: T(0x7389a8), yellow: T(0xc2a75e), orange: T(0xc07f4e), cyan: T(0x78a2ab), teal: T(0x86aaa4), green: T(0x8b9c90),
  violet: T(0x89829f), rose: T(0xae918c), red: T(0xa5604f), galv: T(0xaab0b4), lamp: T(0xf2e6c4)
};
const CONTAINERS = [0x7288a0, 0x8a939b, 0x5f7f86, 0x9a7a66, 0x6d7a92, 0x87918a].map(T);
const CORE_BOXES = [0xb97a4c, 0xa8866a, 0xb98f58, 0x9c6a50].map(T);

export function buildStructures(W) {
  /* ---------------------------------------------------------------
     What is solid, looked up quickly
     --------------------------------------------------------------- */
  const cells = new Map(), CELL = 4;
  const solids = W.brushes.filter((b) => b.kind !== "clip");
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
    return 1 - Math.min(0.68, s * 0.2) ;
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
  const buck = (m) => (S[m] = S[m] || { pos: [], nor: [], uv: [], col: [], obj: [] });
  function vert(B, p, n, u, v, c, k) { B.pos.push(p[0], p[1], p[2]); B.nor.push(n[0], n[1], n[2]); B.uv.push(u, v); B.col.push(c[0] * k, c[1] * k, c[2] * k); B.obj.push(obj); }

  /** A face as a flat sheet with its own axes: u along, v up (or up the slope), n out. Points are (a, b, off the face). */
  function sheet(b, f) {
    const n = f.n;
    let v = Math.abs(n[1]) > 0.999 ? [0, 0, n[1] > 0 ? -1 : 1] : unit([-n[0] * n[1], 1 - n[1] * n[1], -n[2] * n[1]]);
    const u = cross(v, n), vs = f.idx.map((i) => b.verts[i]);
    const poly = vs.map((p) => [dot(p, u), dot(p, v)]), F = { brush: b, n, u, v, c: dot(vs[0], n), poly };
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
  /**
   * Cover a face in tiles about `step` metres across, leaving out the ones buried in something else. `o.tone(i, j)`
   * fades single tiles; `o.turn` runs the material the other way (planks across instead of along).
   */
  function cover(F, mat, tint, step, o) {
    o = o || {};
    const B = buck(mat), na = Math.max(1, Math.round(F.w / step)), nb = Math.max(1, Math.round(F.h / step)), sa = F.w / na, sb = F.h / nb;
    const seen = new Map(), shade = (a, b) => { const k = Math.round(a * 200) * 100003 + Math.round(b * 200); let s = seen.get(k); if (s === undefined) seen.set(k, (s = open(F, a, b))); return s; };
    for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) {
      const x0 = F.a0 + i * sa, x1 = x0 + sa, y0 = F.b0 + j * sb, y1 = y0 + sb;
      let P = F.rect ? [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] : cut(cut(cut(cut(F.poly, 0, x0, 1), 0, x1, -1), 1, y0, 1), 1, y1, -1);
      if (P.length < 3) continue;
      let ma = 0, mb = 0; for (const p of P) { ma += p[0] / P.length; mb += p[1] / P.length; }
      if (!F.seen(ma, mb) && !P.some((p) => F.seen(ma + (p[0] - ma) * 0.9, mb + (p[1] - mb) * 0.9))) continue;
      const c = o.tone ? by(tint, o.tone(i, j)) : tint, V = P.map((p) => [at(F, p[0], p[1], 0), p, shade(p[0], p[1])]);
      // the quad is split along its darker diagonal, so a shaded corner stays round
      const s = V.length === 4 && V[0][2] + V[2][2] < V[1][2] + V[3][2] ? 1 : 0;
      for (let k = 1; k < V.length - 1; k++) for (const q of [V[s], V[(k + s) % V.length], V[(k + 1 + s) % V.length]]) vert(B, q[0], F.n, o.turn ? q[1][1] : q[1][0], o.turn ? q[1][0] : q[1][1], c, q[2]);
    }
  }
  /** Something flat fixed to a face: any convex outline (a, b), standing `d` off it. Shaded once, as a piece.
      `o.flat` leaves its edges out: right for bolts and the like, too small for anyone to see round. */
  function fix(F, pts, d, mat, tint, o) {
    let ma = 0, mb = 0; for (const p of pts) { ma += p[0] / pts.length; mb += p[1] / pts.length; }
    if (!(o && o.sure) && !F.seen(ma, mb)) return;
    const B = buck(mat), k = open(F, ma, mb), turn = o && o.turn, off = hash(Math.round(ma * 10) + Math.round(mb * 10) * 31) * 3;
    const top = pts.map((p) => at(F, p[0], p[1], d)), foot = pts.map((p) => at(F, p[0], p[1], 0));
    for (let i = 1; i < pts.length - 1; i++) for (const q of [0, i, i + 1]) vert(B, top[q], F.n, (turn ? pts[q][1] : pts[q][0]) + off, turn ? pts[q][0] : pts[q][1], tint, k);
    if (d < 0.006 || (o && o.flat)) return;
    for (let i = 0; i < pts.length; i++) {
      const j = (i + 1) % pts.length, da = pts[j][0] - pts[i][0], db = pts[j][1] - pts[i][1], l = Math.hypot(da, db);
      if (l < 1e-4) continue;
      const n = [0, 1, 2].map((q) => (F.u[q] * db - F.v[q] * da) / l), e = k * 0.62;
      for (const [p, u, v] of [[foot[i], 0, 0], [foot[j], l, 0], [top[j], l, d], [foot[i], 0, 0], [top[j], l, d], [top[i], 0, d]]) vert(B, p, n, u, v, tint, v ? k * 0.9 : e);
    }
  }
  const strip = (F, a0, b0, a1, b1, d, mat, tint, o) => fix(F, [[a0, b0], [a1, b0], [a1, b1], [a0, b1]], d, mat, tint, o);
  /** A straight bar laid across a face from one point to another. */
  const brace = (F, a0, b0, a1, b1, w, d, mat, tint) => { const l = Math.hypot(a1 - a0, b1 - b0), x = -(b1 - b0) / l * w / 2, y = (a1 - a0) / l * w / 2; fix(F, [[a0 - x, b0 - y], [a1 - x, b1 - y], [a1 + x, b1 + y], [a0 + x, b0 + y]], d, mat, tint, { turn: Math.abs(b1 - b0) > Math.abs(a1 - a0) }); };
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
     The things themselves
     --------------------------------------------------------------- */
  /** Crates about 1.25 m a side, stacked to fill the brush: boards, a frame round each, a brace on some. */
  function crates(b) {
    thing();
    for (const F of sides(b)) {
      const top = F.role !== "side", na = mods(F.w, 1.3), nb = mods(F.h, 1.25), sa = F.w / na, sb = F.h / nb, w = 0.11, d = top ? 0.01 : 0.03;
      cover(F, "planks", C.wood, 1.25, { tone: (i, j) => 0.82 + hash(i * 7 + j * 13 + F.c * 3.1) * 0.3 });
      for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) {
        const x = F.a0 + i * sa, y = F.b0 + j * sb, g = 0.012, x0 = x + g, x1 = x + sa - g, y0 = y + g, y1 = y + sb - g, tone = by(C.batten, 0.85 + hash(i * 3 + j * 5 + F.c) * 0.25);
        if (!F.seen(x + sa / 2, y + sb / 2)) continue;
        // the gap between one crate and the next
        if (i) strip(F, x - g, y, x + g, y + sb, 0.004, "planks", C.dark); if (j) strip(F, x, y - g, x + sa, y + g, 0.004, "planks", C.dark);
        frame(F, x0, y0, x1, y1, w, d, "planks", tone, !top);
        if (top) continue;
        const kind = hash(i * 17 + j * 29 + F.c * 1.7);
        if (kind < 0.55) brace(F, x0 + w, kind < 0.28 ? y0 + w : y1 - w, x1 - w, kind < 0.28 ? y1 - w : y0 + w, 0.1, d * 0.8, "planks", by(tone, 0.92));
        else if (kind < 0.8) strip(F, x0 + w, (y0 + y1) / 2 - 0.05, x1 - w, (y0 + y1) / 2 + 0.05, d * 0.8, "planks", by(tone, 0.92));
        else { strip(F, x0 + 0.34, y0 + 0.42, x0 + 0.42, y1 - 0.4, 0.003, "steel", C.dark); fix(F, [[x0 + 0.28, y1 - 0.42], [x0 + 0.48, y1 - 0.42], [x0 + 0.38, y1 - 0.28]], 0.003, "steel", C.dark); strip(F, x0 + 0.6, y0 + 0.46, x1 - 0.24, y0 + 0.54, 0.003, "steel", C.dark); }
        for (const [cx, cy] of [[x0, y0], [x1 - 0.1, y0], [x0, y1 - 0.1], [x1 - 0.1, y1 - 0.1]]) strip(F, cx, cy, cx + 0.1, cy + 0.1, d + 0.004, "steel", C.iron, FLAT);
      }
    }
  }

  /** Shipping containers, `rows` high and `deep` across the short way, doors on their ends. */
  function containers(b, rows, long, deep, paints) {
    const Fs = sides(b), H = b.max[1] - b.min[1], rh = H / rows, across = long === "x" ? 2 : 0, sw = (b.max[across] - b.min[across]) / deep;
    for (let r = 0; r < rows; r++) for (let k = 0; k < deep; k++) {
      const pick = Math.floor(hash(r * 5 + k * 11 + rows) * paints.length);
      thing([0, 1, 2, 3].map((q) => paints[(pick + q * 2 + r + (q & 1) * k) % paints.length]));
      const lo = b.min[1] + r * rh, s0 = b.min[across] + k * sw;
      for (const F of Fs) {
        if (F.role === "under") { if (!r) cover(F, "steel", C.gun, 2); continue; }
        const isEnd = F.role === "side" && Math.abs(F.n[across]) < 0.5;
        if (F.role === "top") {
          if (r !== rows - 1) continue;
          const G = part(F, across, s0, s0 + sw);
          cover(G, "tread", [0.62, 0.62, 0.62], 2, { tone: (i, j) => 0.9 + hash(i + j * 3) * 0.16 });
          frame(G, G.a0, G.b0, G.a1, G.b1, 0.14, 0.008, "steel", [0.55, 0.55, 0.55]);
          continue;
        }
        if (!isEnd && !(F.n[across] < 0 ? k === 0 : k === deep - 1)) continue;
        const G = isEnd ? part(F, across, s0, s0 + sw) : Object.assign({}, F);
        G.b0 = lo; G.b1 = lo + rh; G.h = rh; G.rect = true;
        const P = [1, 1, 1];
        cover(G, isEnd ? "steel" : "container", P, 2.4, { tone: (i, j) => 0.94 + hash(i * 3 + r) * 0.1 });
        const w = 0.13;
        frame(G, G.a0, lo, G.a1, lo + rh, w, 0.035, "steel", by(P, 0.8), true);
        // the corner castings everything lifts and locks by
        for (const a of [G.a0 - 0.035, G.a1 - 0.145]) for (const y of [lo, lo + rh - 0.14]) { strip(G, a, y, a + 0.18, y + 0.14, 0.04, "steel", [0.4, 0.4, 0.4]); strip(G, a + 0.06, y + 0.04, a + 0.12, y + 0.1, 0.042, "steel", [0.06, 0.06, 0.06], FLAT); }
        if (isEnd) {
          const m = (G.a0 + G.a1) / 2;
          strip(G, m - 0.02, lo + w, m + 0.02, lo + rh - w, 0.006, "steel", [0.1, 0.1, 0.1]);
          for (const s of [-1, 1]) {
            for (const x of [0.28, 0.95]) {
              const a = m + s * x;
              strip(G, a - 0.022, lo + 0.07, a + 0.022, lo + rh - 0.07, 0.04, "steel", [0.62, 0.64, 0.66], { turn: true });
              for (const y of [0.42, 1.2, 1.95]) strip(G, a - 0.07, lo + y, a + 0.07, lo + y + 0.07, 0.042, "steel", [0.45, 0.45, 0.45], FLAT);
              strip(G, a - (s > 0 ? 0.02 : 0.42), lo + 0.98, a + (s > 0 ? 0.42 : 0.02), lo + 1.03, 0.04, "steel", [0.62, 0.64, 0.66]);
            }
            for (const y of [0.35, 0.95, 1.55, 2.0]) if (y < rh - 0.2) strip(G, m + s * (sw / 2 - 0.2) - 0.08, lo + y, m + s * (sw / 2 - 0.2) + 0.08, lo + y + 0.11, 0.02, "steel", [0.5, 0.5, 0.5], FLAT);
            // pressed ribs across each door
            for (let y = 0.5; y < rh - 0.3; y += 0.5) strip(G, m + s * (sw / 4) - sw / 4 + 0.2, lo + y - 0.03, m + s * (sw / 4) + sw / 4 - 0.2, lo + y + 0.03, 0.014, "steel", [0.86, 0.86, 0.86]);
          }
          strip(G, m + 0.36, lo + rh - 0.72, m + 0.84, lo + rh - 0.44, 0.012, "steel", [1.5, 1.5, 1.45], FLAT);
        } else {
          // the line's name, worn off to a few blocks of white
          const n = 5 + Math.floor(hash(r + k * 3 + F.c) * 4);
          let a = G.a0 + G.w * 0.5 - n * 0.24;
          for (let i = 0; i < n; i++) { const lw = 0.2 + hash(i * 7 + r + F.c) * 0.18; if (hash(i + r * 9 + F.c) > 0.14) strip(G, a, lo + rh * 0.58, a + lw, lo + rh * 0.58 + 0.42, 0.012, "steel", [1.35, 1.35, 1.3], FLAT); a += lw + 0.12; }
        }
      }
    }
  }
  /** The piece of a face between two values of a world axis. */
  function part(F, axis, lo, hi) {
    const G = Object.assign({}, F), alongA = Math.abs(F.u[axis]) > 0.5, s = alongA ? F.u[axis] : F.v[axis], a = Math.min(lo * s, hi * s), b = Math.max(lo * s, hi * s);
    if (alongA) { G.a0 = a; G.a1 = b; G.w = b - a; } else { G.b0 = a; G.b1 = b; G.h = b - a; }
    G.rect = true;
    return G;
  }

  /** Cast concrete: pour lines every metre and a half, tie holes, a steel nosing on the walked edge. */
  function cast(b, tint, o) {
    o = o || {};
    thing();
    for (const F of sides(b)) {
      if (F.role === "top") {
        cover(F, o.topMat || "concrete", o.topTint || tint, 2, { tone: (i, j) => 0.92 + hash(i * 5 + j * 3 + F.c) * 0.14 });
        if (F.rect && Math.min(F.w, F.h) > 1.5) frame(F, F.a0, F.b0, F.a1, F.b1, 0.09, 0.008, "steel", o.edge || C.gun);
        continue;
      }
      cover(F, o.mat || "concrete", tint, F.role === "under" ? 2 : 1.5, { tone: (i, j) => 0.93 + hash(i * 3 + j * 7 + F.c * 2.3) * 0.13 });
      if (F.role === "under" || !F.rect || o.plain) continue;
      for (let y = 1.5; y < F.h - 0.4; y += 1.5) strip(F, F.a0, F.b0 + y - 0.012, F.a1, F.b0 + y + 0.012, 0.003, "concrete", C.joint);
      const n = mods(F.w, 2);
      for (let i = 1; i < n; i++) strip(F, F.a0 + F.w * i / n - 0.012, F.b0, F.a0 + F.w * i / n + 0.012, F.b1, 0.003, "concrete", C.joint);
      for (let i = 0; i < n; i++) for (let y = 0.75; y < F.h - 0.2; y += 1.5) for (const s of [0.25, 0.75]) strip(F, F.a0 + F.w * (i + s) / n - 0.03, F.b0 + y - 0.03, F.a0 + F.w * (i + s) / n + 0.03, F.b0 + y + 0.03, 0.002, "concrete", C.dark);
      strip(F, F.a0 - 0.02, F.b1 - 0.12, F.a1 + 0.02, F.b1, 0.02, "steel", o.edge || C.gun);
    }
  }

  /** The perch: a bunker with a loading door, buttresses and vents. */
  function bunker(b) {
    cast(b, C.slab, { topTint: C.concrete });
    for (const F of sides(b)) {
      if (F.role !== "side") continue;
      const door = Math.abs(F.n[0]) > 0.5;
      for (const p of door ? [48.35, 53.7] : [48.4, 51.6, 54.4, 57.6, 60.8]) { const a = p * (door ? F.u[2] : F.u[0]); strip(F, a - 0.3, F.b0, a + 0.3, F.b1 - 0.5, 0.04, "concrete", by(C.slab, 1.06)); }
      strip(F, F.a0, F.b1 - 0.62, F.a1, F.b1 - 0.4, 0.04, "concrete", by(C.slab, 1.1));
      if (door) {
        // beside the ramp: a roller door that will not open again
        const z = 51.1, s = F.u[2], a = z * s, w = 1.05;
        strip(F, a - w, F.b0, a + w, F.b0 + 2.7, 0.012, "galv", by(C.galv, 0.75), { turn: true });
        frame(F, a - w - 0.14, F.b0, a + w + 0.14, F.b0 + 2.84, 0.14, 0.04, "steel", C.yellow);
        strip(F, a - w - 0.2, F.b0 + 2.84, a + w + 0.2, F.b0 + 3.14, 0.04, "steel", C.gun);
        louvre(F, a - 0.7, F.b0 + 3.8, a + 0.7, F.b0 + 4.7);
        lamp(F, a, F.b0 + 3.4);
      } else for (const x of [50, 53]) louvre(F, x * F.u[0] - 0.5, F.b0 + 4.5, x * F.u[0] + 0.5, F.b0 + 5.1);
    }
  }
  function louvre(F, a0, b0, a1, b1) {
    strip(F, a0, b0, a1, b1, 0.004, "steel", C.dark);
    const n = Math.max(3, Math.round((b1 - b0) / 0.13));
    for (let i = 0; i < n; i++) { const y = b0 + (b1 - b0) * (i + 0.25) / n; strip(F, a0, y, a1, y + (b1 - b0) / n * 0.55, 0.026, "steel", by(C.galv, 0.62)); }
    frame(F, a0 - 0.07, b0 - 0.07, a1 + 0.07, b1 + 0.07, 0.07, 0.035, "steel", C.gun);
  }
  function lamp(F, a, b) { strip(F, a - 0.2, b - 0.07, a + 0.2, b + 0.1, 0.04, "steel", C.gun); strip(F, a - 0.16, b - 0.05, a + 0.16, b + 0.02, 0.042, "steel", by(C.lamp, 1.6), FLAT); }

  /** The Core's lower tier: brick in three-metre bays, with blind windows and a stone course. */
  function hall(b) {
    thing();
    for (const F of sides(b)) {
      if (F.role === "top") { cover(F, "concrete", C.concrete, 2, { tone: (i, j) => 0.88 + hash(i * 3 + j) * 0.18 }); frame(F, F.a0, F.b0, F.a1, F.b1, 0.3, 0.01, "steel", C.orange); continue; }
      if (F.role !== "side") continue;
      cover(F, "brick", C.brickOrange, 1.5, { tone: (i, j) => 0.9 + hash(i * 5 + j * 3 + F.c) * 0.18 });
      strip(F, F.a0 - 0.04, F.b0, F.a1 + 0.04, F.b0 + 0.45, 0.04, "concrete", C.slab);
      strip(F, F.a0 - 0.04, F.b1 - 0.3, F.a1 + 0.04, F.b1, 0.04, "concrete", C.concrete);
      const n = mods(F.w, 3), w = F.w / n;
      for (let i = 0; i <= n; i++) { const a = F.a0 + Math.min(F.w - 0.25, Math.max(0.25, i * w)); strip(F, a - 0.25, F.b0 + 0.45, a + 0.25, F.b1 - 0.3, 0.035, "brick", by(C.brickOrange, 0.86)); }
      for (let i = 0; i < n; i++) {
        const a = F.a0 + (i + 0.5) * w;
        if (Math.abs(a) < 1.8) continue;      // behind the ramp
        const x0 = a - 0.7, x1 = a + 0.7, y0 = F.b0 + 1.5, y1 = F.b1 - 0.75;
        strip(F, x0, y0, x1, y1, 0.004, "steel", by(C.dark, 0.7));
        frame(F, x0 - 0.06, y0 - 0.02, x1 + 0.06, y1 + 0.04, 0.07, 0.03, "steel", C.gun);
        for (let k = 1; k < 4; k++) strip(F, x0 + 1.4 * k / 4 - 0.018, y0, x0 + 1.4 * k / 4 + 0.018, y1, 0.02, "steel", C.gun, { turn: true });
        for (let k = 1; k < 3; k++) strip(F, x0, y0 + (y1 - y0) * k / 3 - 0.018, x1, y0 + (y1 - y0) * k / 3 + 0.018, 0.02, "steel", C.gun);
        strip(F, x0 - 0.18, y0 - 0.16, x1 + 0.18, y0 - 0.03, 0.04, "concrete", C.concrete); strip(F, x0 - 0.18, y1 + 0.05, x1 + 0.18, y1 + 0.25, 0.04, "concrete", C.concrete);
      }
    }
  }

  /** The arena's outside: precast panels between columns, a coping, conduit and lamps. Nothing where letters are painted. */
  function outer(b) {
    const alongX = b.max[0] - b.min[0] > b.max[2] - b.min[2];
    thing();
    for (const F of sides(b)) {
      if (F.role === "top") { cover(F, "concrete", C.concrete, 8); continue; }
      if (F.role !== "side" || (alongX ? F.n[2] : F.n[0]) > -0.5) continue;
      const cols = alongX ? [0.3, 8, 16, 36, 44, 52] : [0.3, 8, 24, 32, 40, 48], s = alongX ? F.u[0] : F.u[2], letter = alongX ? [19, 29] : [9, 19];
      cover(F, "panels", C.wall, 2, { tone: (i, j) => 0.9 + hash(Math.floor(i / 2) * 7 + Math.floor(j / 1.5) * 13 + (alongX ? 1 : 4)) * 0.17 });
      for (let x = 4; x < 62; x += 4) strip(F, x * s - 0.02, 0, x * s + 0.02, 18, 0.004, "concrete", C.joint);
      for (const y of [3, 6, 9, 12]) strip(F, F.a0, y - 0.02, F.a1, y + 0.02, 0.004, "concrete", C.joint);
      for (const x of cols) {
        strip(F, x * s - 0.35, 0, x * s + 0.35, 14.5, 0.04, "concrete", by(C.wall, 0.9));
        strip(F, x * s - 0.5, 0, x * s + 0.5, 0.5, 0.04, "concrete", by(C.wall, 0.7));
        strip(F, x * s - 0.5, 14.1, x * s + 0.5, 14.5, 0.04, "concrete", C.wall);
        if (x > 1) lamp(F, x * s, 5.2);
      }
      strip(F, F.a0, 14.5, F.a1, 14.72, 0.04, "concrete", C.wall);
      strip(F, F.a0, 16.3, F.a1, 16.42, 0.04, "steel", C.gun);
      strip(F, F.a0, 17.4, F.a1, 18, 0.04, "concrete", by(C.wall, 1.12));
      // conduit, low down, broken where the letter is
      const runs = [[0.7, letter[0]], [letter[1], alongX ? 47 : 61.9]];
      for (const [p, q] of runs) for (const y of [3.4, 3.56]) strip(F, Math.min(p * s, q * s), y, Math.max(p * s, q * s), y + 0.06, 0.04, "steel", by(C.galv, 0.7));
    }
  }

  /** Low walls: precast blast panels two metres wide, or brick, under a coping. */
  function low(b) {
    thing();
    const brick = b.max[0] - b.min[0] > 5, tint = brick ? C.brickBlue : C.wall;
    for (const F of sides(b)) {
      if (F.role === "top") { cover(F, "concrete", C.concrete, 1); continue; }
      cover(F, brick ? "brick" : "panels", tint, 1, { tone: (i, j) => 0.92 + hash(i * 3 + j * 5 + F.c) * 0.14 });
      strip(F, F.a0 - 0.04, F.b1 - 0.22, F.a1 + 0.04, F.b1, 0.04, "concrete", C.concrete);
      strip(F, F.a0 - 0.04, F.b0, F.a1 + 0.04, F.b0 + 0.3, 0.04, "concrete", by(C.slab, 0.85));
      if (F.w < 1.5) continue;
      const n = mods(F.w, 2);
      for (let i = 1; i < n; i++) {
        const a = F.a0 + F.w * i / n;
        if (brick) strip(F, a - 0.2, F.b0 + 0.3, a + 0.2, F.b1 - 0.22, 0.035, "brick", by(tint, 0.88));
        else { strip(F, a - 0.03, F.b0, a + 0.03, F.b1, 0.005, "concrete", C.dark); }
      }
      if (!brick) for (let i = 0; i < n; i++) for (const s of [0.25, 0.75]) strip(F, F.a0 + F.w * (i + s) / n - 0.08, F.b1 - 0.62, F.a0 + F.w * (i + s) / n + 0.08, F.b1 - 0.5, 0.02, "rust", C.galv, FLAT);
    }
  }

  /** An upright of rolled steel: flanges on two sides, the web between them in shade, a plate and bolts at its foot. */
  function column(b) {
    thing();
    for (const F of sides(b)) {
      if (F.role !== "side") { cover(F, "steel", C.gun, 2); continue; }
      const web = Math.abs(F.n[2]) > 0.5, e = F.w * 0.17;
      cover(F, "steel", web ? by(C.gun, 0.42) : C.gun, 1.6);
      if (web) {
        for (const a of [F.a0, F.a1 - e]) strip(F, a, F.b0, a + e, F.b1, 0.03, "steel", C.gun, { turn: true });
        for (let y = 1.5; y < F.h - 0.5; y += 1.5) strip(F, F.a0 + e, F.b0 + y - 0.03, F.a1 - e, F.b0 + y + 0.03, 0.026, "steel", C.gun);
      } else for (let y = 0.8; y < F.h; y += 1.5) for (const s of [0.2, 0.8]) strip(F, F.a0 + F.w * s - 0.035, F.b0 + y - 0.035, F.a0 + F.w * s + 0.035, F.b0 + y + 0.035, 0.012, "steel", by(C.gun, 1.4), FLAT);
      strip(F, F.a0 - 0.04, F.b0, F.a1 + 0.04, F.b0 + 0.1, 0.04, "steel", C.iron);
      strip(F, F.a0 - 0.04, F.b1 - 0.12, F.a1 + 0.04, F.b1, 0.04, "steel", C.gun);
      strip(F, F.a0, F.b0 + 0.1, F.a1, F.b0 + 0.9, 0.032, "steel", C.yellow);
      for (let i = 0; i < 2; i++) { const a = F.a0 + F.w * (i * 0.5 + 0.12); fix(F, [[a, F.b0 + 0.1], [a + F.w * 0.2, F.b0 + 0.1], [a + F.w * 0.2 + 0.3 * F.w, F.b0 + 0.9], [a + 0.3 * F.w, F.b0 + 0.9]].map(([x, y]) => [Math.min(F.a1, x), y]), 0.034, "steel", C.dark, FLAT); }
    }
  }

  /** The Skyway's corner towers: angle-iron legs, crossed braces, sheeted in behind. */
  function tower(b) {
    thing();
    for (const F of sides(b)) {
      if (F.role !== "side") { cover(F, "steel", C.gun, 2); continue; }
      cover(F, "galv", by(C.galv, 0.42), 1.5, { tone: (i, j) => 0.85 + hash(i + j * 3 + F.c) * 0.25 });
      const n = 4, bh = F.h / n, w = 0.26;
      for (let k = 0; k < n; k++) {
        const y0 = F.b0 + k * bh, y1 = y0 + bh;
        brace(F, F.a0 + w, y0 + 0.12, F.a1 - w, y1 - 0.12, 0.14, 0.028, "steel", C.gun);
        brace(F, F.a0 + w, y1 - 0.12, F.a1 - w, y0 + 0.12, 0.14, 0.034, "steel", by(C.gun, 1.12));
        strip(F, (F.a0 + F.a1) / 2 - 0.2, (y0 + y1) / 2 - 0.2, (F.a0 + F.a1) / 2 + 0.2, (y0 + y1) / 2 + 0.2, 0.038, "steel", C.iron);
        strip(F, F.a0, y1 - 0.12, F.a1, y1 + (k < n - 1 ? 0.12 : 0), 0.036, "steel", C.gun);
      }
      for (const a of [F.a0 - 0.04, F.a1 - w]) strip(F, a, F.b0, a + w + 0.04, F.b1, 0.04, "steel", by(C.gun, 0.9), { turn: true });
      strip(F, F.a0 - 0.04, F.b0, F.a1 + 0.04, F.b0 + 0.5, 0.04, "concrete", C.slab);
    }
  }

  /** Parapets, lips and the lane's barrier: precast road barriers, two metres each. */
  function barrier(b) {
    thing();
    for (const F of sides(b)) {
      if (F.role === "top") { cover(F, "concrete", by(C.concrete, 0.85), 1); continue; }
      cover(F, "concrete", by(C.slab, 0.8), 1);
      const n = mods(F.w, 2);
      if (F.w > 1.5) for (let i = 0; i < n; i++) {
        const a = F.a0 + F.w * i / n, w = F.w / n;
        if (i) strip(F, a - 0.025, F.b0, a + 0.025, F.b1, 0.005, "concrete", C.dark);
        // the foot stands out, the way these are cast; the reflector is long dead
        strip(F, a + 0.03, F.b0, a + w - 0.03, F.b0 + F.h * 0.3, 0.04, "concrete", by(C.slab, 0.86));
        strip(F, a + w / 2 - 0.12, F.b0 + F.h * 0.62, a + w / 2 + 0.12, F.b0 + F.h * 0.72, 0.012, "steel", (i & 1) ? C.orange : C.yellow, FLAT);
      }
      strip(F, F.a0, F.b1 - 0.05, F.a1, F.b1, 0.015, "concrete", C.concrete);
    }
  }
  function pier(b) { cast(b, by(C.slab, 0.8), {}); }

  /** A steel deck: tread plate over I-beams, a grille and crossbeams beneath, and where there is room a truss. */
  function deck(b, tint, o) {
    o = o || {};
    thing();
    const lx = b.max[0] - b.min[0], lz = b.max[2] - b.min[2], alongX = lx >= lz;
    for (const F of sides(b)) {
      if (F.role === "top") {
        cover(F, o.top || "tread", tint, o.step || 1, { tone: (i, j) => 0.9 + hash(Math.floor(i / 2) * 3 + Math.floor(j / 2) * 11 + F.c) * 0.16 });
        const lenA = F.w >= F.h, L = lenA ? F.w : F.h, n = mods(L, 2);
        // plates two metres long, and the bolts that hold them
        for (let i = 1; i < n; i++) { const p = L * i / n; if (lenA) strip(F, F.a0 + p - 0.012, F.b0, F.a0 + p + 0.012, F.b1, 0.003, "steel", C.dark); else strip(F, F.a0, F.b0 + p - 0.012, F.a1, F.b0 + p + 0.012, 0.003, "steel", C.dark); }
        frame(F, F.a0, F.b0, F.a1, F.b1, 0.05, 0.009, "steel", by(tint, 0.7));
        if (o.rivets) for (const e of [0.18]) for (let i = 0; i < n * 3; i++) { const p = L * (i + 0.5) / (n * 3); for (const q of [e, (lenA ? F.h : F.w) - e]) { const a = lenA ? F.a0 + p : F.a0 + q, c = lenA ? F.b0 + q : F.b0 + p; strip(F, a - 0.03, c - 0.03, a + 0.03, c + 0.03, 0.009, "steel", by(tint, 1.15), FLAT); } }
      } else if (F.role === "side") {
        cover(F, "steel", by(tint, 0.55), 1.5);
        if (!F.rect) {
          // the on-ramp's flank: its flanges follow the climb
          const P = F.poly, L = P.map((p, i) => [p, P[(i + 1) % P.length]]).filter(([p, q]) => Math.hypot(p[0] - q[0], p[1] - q[1]) > 5);
          const top = L.reduce((x, y) => (x[0][1] + x[1][1] > y[0][1] + y[1][1] ? x : y));
          for (const e of L) { const k = e === top ? -0.06 : 0.06; brace(F, e[0][0], e[0][1] + k, e[1][0], e[1][1] + k, 0.09, 0.04, "steel", tint); }
          continue;
        }
        strip(F, F.a0 - 0.04, F.b1 - 0.09, F.a1 + 0.04, F.b1, 0.04, "steel", tint); strip(F, F.a0 - 0.04, F.b0, F.a1 + 0.04, F.b0 + 0.09, 0.04, "steel", tint);
        const n = mods(F.w, 1);
        for (let i = 0; i <= n; i++) { const a = F.a0 + 0.03 + (F.w - 0.06) * i / n; strip(F, a - 0.03, F.b0 + 0.09, a + 0.03, F.b1 - 0.09, 0.032, "steel", by(tint, 0.85), { turn: true }); }
      } else {
        cover(F, "grating", by(C.galv, 0.9), 1.5);
        const lenA = F.w >= F.h, L = lenA ? F.w : F.h, n = mods(L, 2);
        for (let i = 0; i <= n; i++) { const p = 0.08 + (L - 0.16) * i / n; if (lenA) strip(F, F.a0 + p - 0.08, F.b0, F.a0 + p + 0.08, F.b1, 0.04, "steel", C.gun); else strip(F, F.a0, F.b0 + p - 0.08, F.a1, F.b0 + p + 0.08, 0.04, "steel", C.gun); }
        for (const s of [0, 1]) if (lenA) strip(F, F.a0, s ? F.b1 - 0.2 : F.b0, F.a1, s ? F.b1 : F.b0 + 0.2, 0.038, "steel", C.gun); else strip(F, s ? F.a1 - 0.2 : F.a0, F.b0, s ? F.a1 : F.a0 + 0.2, F.b1, 0.038, "steel", C.gun);
      }
    }
    if (o.truss) {
      const k = alongX ? 0 : 2, j = 2 - k, L = b.max[k] - b.min[k], n = mods(L, 1.5), y0 = b.min[1], y1 = y0 - 0.31;
      const P = (t, s, y) => { const p = [0, y, 0]; p[k] = b.min[k] + t; p[j] = s; return p; };
      const hidden = (p) => solid(p[0], p[1] - 0.05, p[2], b);
      for (const s of [b.min[j] + 0.3, b.max[j] - 0.3]) for (let i = 0; i < n; i++) {
        const a = L * i / n + (i ? 0 : 0.2), c = L * (i + 1) / n - (i === n - 1 ? 0.2 : 0), m = (a + c) / 2;
        if (hidden(P(m, s, y1))) continue;
        bar(P(a, s, y1), P(c, s, y1), 0.08, "steel", tint); bar(P(a, s, y0), P(m, s, y1), 0.05, "steel", by(tint, 0.85)); bar(P(m, s, y1), P(c, s, y0), 0.05, "steel", by(tint, 0.85));
      }
      for (let i = 1; i < n; i += 2) { const t = L * i / n, p = P(t, b.min[j] + 0.3, y1), q = P(t, b.max[j] - 0.3, y1); if (!hidden(p) && !hidden(q)) bar(p, q, 0.06, "steel", by(tint, 0.8)); }
    }
  }

  /** A roof you can walk on: ribbed sheet on purlins, a gutter board round it. */
  function awning(b) {
    thing();
    for (const F of sides(b)) {
      if (F.role === "top") { cover(F, "galv", C.cyan, 1, { tone: (i, j) => 0.86 + hash(Math.floor(i / 2) * 5 + F.c + (j >> 2)) * 0.22 }); frame(F, F.a0, F.b0, F.a1, F.b1, 0.16, 0.009, "steel", by(C.cyan, 0.7)); continue; }
      if (F.role === "side") {
        cover(F, "steel", by(C.cyan, 0.6), 1.5);
        strip(F, F.a0 - 0.04, F.b1 - 0.1, F.a1 + 0.04, F.b1, 0.04, "steel", C.cyan); strip(F, F.a0 - 0.04, F.b0, F.a1 + 0.04, F.b0 + 0.07, 0.04, "steel", C.cyan);
        const n = mods(F.w, 2); for (let i = 0; i <= n; i++) { const a = F.a0 + 0.05 + (F.w - 0.1) * i / n; strip(F, a - 0.05, F.b0 + 0.07, a + 0.05, F.b1 - 0.1, 0.03, "steel", by(C.cyan, 0.8), { turn: true }); }
        continue;
      }
      cover(F, "galv", by(C.galv, 0.85), 1);
      const n = mods(F.h, 1), m = mods(F.w, 3.4);
      for (let i = 0; i <= n; i++) { const y = F.b0 + 0.06 + (F.h - 0.12) * i / n; strip(F, F.a0, y - 0.05, F.a1, y + 0.05, 0.028, "steel", C.gun); }
      for (let i = 0; i <= m; i++) { const a = F.a0 + 0.12 + (F.w - 0.24) * i / m; strip(F, a - 0.12, F.b0, a + 0.12, F.b1, 0.04, "rust", C.galv, { turn: true }); }
    }
  }

  /** The kick shaft: sheet piling in red lead, held by walers. */
  function piling(b) {
    thing();
    for (const F of sides(b)) {
      if (F.role === "top") { cover(F, "steel", C.gun, 1); continue; }
      cover(F, F.w > 2 ? "container" : "steel", C.red, 2, { tone: (i, j) => 0.88 + hash(i * 3 + j * 7 + F.c) * 0.2 });
      for (const y of [0.35, 3.5, 7, 10.55]) if (y < F.h) { strip(F, F.a0 - 0.04, F.b0 + y - 0.17, F.a1 + 0.04, F.b0 + y + 0.17, 0.026, "steel", by(C.red, 0.55)); strip(F, F.a0 - 0.04, F.b0 + y + 0.11, F.a1 + 0.04, F.b0 + y + 0.17, 0.04, "steel", by(C.red, 0.95)); strip(F, F.a0 - 0.04, F.b0 + y - 0.17, F.a1 + 0.04, F.b0 + y - 0.11, 0.04, "steel", by(C.red, 0.95)); }
      if (F.w > 2) { const n = mods(F.w, 2); for (let i = 1; i < n; i++) strip(F, F.a0 + F.w * i / n - 0.05, F.b0, F.a0 + F.w * i / n + 0.05, F.b1, 0.02, "steel", by(C.red, 0.8), { turn: true }); }
      strip(F, F.a0 - 0.04, F.b1 - 0.14, F.a1 + 0.04, F.b1, 0.04, "steel", by(C.red, 0.8));
    }
  }

  /** The surf ridge: a steep sheet-metal roof. Its laps run the way you slide, and lie flat. */
  function roof(b) {
    thing();
    for (const F of sides(b)) {
      if (Math.abs(F.n[2]) > 0.9) {
        cover(F, "planks", C.violet, 1, { turn: true });
        const top = F.poly.reduce((p, q) => (q[1] > p[1] ? q : p)), feet = F.poly.filter((q) => q !== top);
        for (const q of feet) { const t = Math.max(0, Math.min(1, (0 - q[1]) / (top[1] - q[1]))), a = q[0] + (top[0] - q[0]) * t, s = Math.sign(top[0] - a); brace(F, a + s * 0.12, 0, top[0] - s * 0.02, top[1] - 0.16, 0.24, 0.03, "steel", by(C.violet, 0.75)); }
        louvre(F, top[0] - 0.45, top[1] - 2.6, top[0] + 0.45, top[1] - 1.7);
        continue;
      }
      if (F.n[1] < 0.2) continue;
      cover(F, "roof", C.violet, 2, { tone: (i, j) => 0.88 + hash(i * 3 + j * 5 + (F.n[0] > 0 ? 2 : 9)) * 0.2, turn: true });
      // laps along the ridge, following its fall: lines between the same share of the way up both ends
      const P = F.poly, lo = P.filter((p) => p[1] < (F.b0 + F.b1) / 2).sort((p, q) => p[0] - q[0]), hi = P.filter((p) => p[1] >= (F.b0 + F.b1) / 2).sort((p, q) => p[0] - q[0]);
      if (lo.length !== 2 || hi.length !== 2) continue;
      const line = (t) => [[lo[0][0] + (hi[0][0] - lo[0][0]) * t, lo[0][1] + (hi[0][1] - lo[0][1]) * t], [lo[1][0] + (hi[1][0] - lo[1][0]) * t, lo[1][1] + (hi[1][1] - lo[1][1]) * t]];
      for (const t of [0.34, 0.56, 0.78]) { const [p, q] = line(t); brace(F, p[0], p[1], q[0], q[1], 0.05, 0.006, "roof", by(C.violet, 0.6)); }
      const [p, q] = line(0.985); brace(F, p[0], p[1], q[0], q[1], 0.26, 0.015, "galv", by(C.violet, 1.15));
    }
  }

  /** Ride panels: glazed tile between steel rails, flat enough to run a hand along at speed. */
  function tiled(b) {
    thing();
    for (const F of sides(b)) {
      if (F.role === "top") { cover(F, "steel", by(C.teal, 0.7), 2); continue; }
      cover(F, "tiles", C.teal, 1, { tone: (i, j) => 0.9 + hash(Math.floor(i / 2) * 7 + j + F.c) * 0.14 });
      if (F.w < 1.5) continue;
      strip(F, F.a0, F.b1 - 0.12, F.a1, F.b1, 0.012, "steel", by(C.teal, 0.65)); strip(F, F.a0, F.b0, F.a1, F.b0 + 0.16, 0.012, "steel", by(C.teal, 0.5));
      strip(F, F.a0, F.b0 + 2.0, F.a1, F.b0 + 2.25, 0.004, "tiles", by(C.lamp, 0.9));
      const n = mods(F.w, 2); for (let i = 1; i < n; i++) strip(F, F.a0 + F.w * i / n - 0.02, F.b0 + 0.16, F.a0 + F.w * i / n + 0.02, F.b1 - 0.12, 0.004, "steel", C.joint);
    }
  }

  /** Ramps: a worn pour, steel along the edges, a joint every two metres up. */
  function ramp(b) {
    thing();
    for (const F of sides(b)) {
      if (F.role === "top") {
        cover(F, "ramp", C.green, 1, { tone: (i, j) => 0.88 + hash(i * 3 + Math.floor(j / 2) * 7 + F.c) * 0.17 });
        if (!F.rect) continue;
        const across = Math.abs(F.n[1]) > 0.999 && F.w > F.h;
        if (across) for (let a = F.a0 + 2; a < F.a1 - 0.5; a += 2) strip(F, a - 0.012, F.b0, a + 0.012, F.b1, 0.003, "concrete", C.joint);
        else for (let y = F.b0 + 2; y < F.b1 - 0.5; y += 2) strip(F, F.a0, y - 0.012, F.a1, y + 0.012, 0.003, "concrete", C.joint);
        for (const a of [F.a0, F.a1 - 0.1]) strip(F, a, F.b0, a + 0.1, F.b1, 0.006, "steel", C.gun, { turn: true });
        continue;
      }
      if (F.role === "under") { cover(F, "concrete", C.slab, 2); continue; }
      cover(F, "concrete", by(C.green, 0.8), 1.5);
      // pour joints every two metres, each as tall as the flank is there
      for (let a = Math.ceil(F.a0 / 2) * 2; a < F.a1 - 0.3; a += 2) { const L = cut(cut(F.poly, 0, a - 0.012, 1), 0, a + 0.012, -1); if (a > F.a0 + 0.3 && L.length > 2) fix(F, L, 0.003, "concrete", C.joint); }
      // the pour's edge angle, along the top of each flank
      let e = null; for (let i = 0; i < F.poly.length; i++) { const p = F.poly[i], q = F.poly[(i + 1) % F.poly.length]; if (Math.abs(p[0] - q[0]) > 0.4 && p[1] + q[1] > (F.b0 + F.b1) * 1.001 - 1e-6 && (!e || p[1] + q[1] > e[0][1] + e[1][1])) e = [p, q]; }
      if (e && F.h > 0.3) brace(F, e[0][0], e[0][1] - 0.075, e[1][0], e[1][1] - 0.075, 0.15, 0.02, "steel", C.gun);
    }
  }
  /** Banks: the curve, poured in one piece. Shaded round, so eight flats read as the quarter-pipe they stand for. */
  function banks(list) {
    thing();
    const B0 = S.ramp ? S.ramp.pos.length / 3 : 0;
    for (const b of list) for (const F of sides(b)) {
      if (F.role === "under" || Math.abs(F.n[1]) > 0.9995) { cover(F, "ramp", by(C.rose, 0.9), 1.5); continue; }
      cover(F, "ramp", C.rose, 1);
    }
    const B = S.ramp, sum = new Map(), key = (i) => Math.round(B.pos[i * 3] * 50) + "," + Math.round(B.pos[i * 3 + 1] * 50) + "," + Math.round(B.pos[i * 3 + 2] * 50), n0 = B.nor.slice(B0 * 3);
    const N = (i) => [n0[(i - B0) * 3], n0[(i - B0) * 3 + 1], n0[(i - B0) * 3 + 2]];
    for (let i = B0; i < B.pos.length / 3; i++) { const k = key(i); if (sum.has(k)) sum.get(k).push(N(i)); else sum.set(k, [N(i)]); }
    for (let i = B0; i < B.pos.length / 3; i++) {
      const n = N(i), s = [0, 0, 0];
      for (const m of sum.get(key(i))) if (dot(m, n) > 0.86) { s[0] += m[0]; s[1] += m[1]; s[2] += m[2]; }
      const u = unit(s); B.nor[i * 3] = u[0]; B.nor[i * 3 + 1] = u[1]; B.nor[i * 3 + 2] = u[2];
    }
  }

  /* ---------------------------------------------------------------
     Which brush is which
     --------------------------------------------------------------- */
  function dress(b) {
    const w = b.max[0] - b.min[0], h = b.max[1] - b.min[1], d = b.max[2] - b.min[2], thin = Math.min(w, d), long = Math.max(w, d);
    switch (b.kind) {
      case "crate": return crates(b);
      case "block": return long > 13 ? bunker(b) : containers(b, 3, w > d ? "x" : "z", 2, CONTAINERS);
      case "wall": return h > 15 ? outer(b) : low(b);
      case "trim": return h > 15 ? pier(b) : h > 5 ? (thin > 2 ? tower(b) : column(b)) : barrier(b);
      case "core": return w > 8 ? hall(b) : containers(b, 2, "x", 2, CORE_BOXES);
      case "shaft": return piling(b);
      case "canopy": return awning(b);
      case "surf": return roof(b);
      case "slope": return ramp(b);
      case "ride": return tiled(b);
      case "bridge": return deck(b, C.blue, { truss: b.verts.length === 8 && b.min[1] > 11 });
      case "halo": return deck(b, C.yellow, { top: "steel", rivets: true, truss: true });
      case "kite": return deck(b, C.orange, { top: "grating", truss: true });
      default: return cast(b, C.concrete);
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
  const quarter = W.brushes.slice(1, 1 + per);
  for (const b of quarter) if (b.kind !== "pad" && b.kind !== "floor" && b.kind !== "bank" && b.kind !== "clip") dress(b);
  banks(quarter.filter((b) => b.kind === "bank"));
  dress(core.find((b) => b.kind === "slope"));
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
