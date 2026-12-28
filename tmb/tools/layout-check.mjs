/* layout-check.mjs — is a town laid out so that somebody can live in it, and find the smith? walk-check asks whether you can get there; this asks what it is like.
 *
 *   node tools/layout-check.mjs                    the six cities
 *   node tools/layout-check.mjs --bridges        check bridge footprints and approaches in every settlement
 *   node tools/layout-check.mjs corrin wick        these places
 *   node tools/layout-check.mjs corrin --list      and where every fault is
 *   node tools/layout-check.mjs corrin --svg DIR   and a plan of it, seen from over it, to look at
 *
 * It reads the brushes the game collides with and the places people are stood, so whatever a builder writes it can measure:
 *   bridge overlap   a building occupying part of a deck or its first six metres of approach
 *   run into     two buildings, one inside the other by more than a hand
 *   door shut    a house whose front has a wall, a drop or water less than two strides off
 *   way shut     a gate's street, or a bridge, that ends in the back of something: half way to the middle off a bridge into the
 *                square, six metres off any other, and a gate's street as far as the square
 *   stuck        somebody, or a thing to use, inside something, in the air or under the floor
 *   crowded      an inn, a smith, a board: less than three metres clear before it on every side, or somebody else's pitch on top of it
 *   in the way   a post, a crate or a stall standing on the line people walk
 *   no view      the share of the ways where a camera four metres back would be against a wall in most directions
 *   the walk     metres from the nearest gate, and from the waystone, to each thing the town offers, and how much longer than the crow's
 * A fault is a thing to look at, not always a thing to mend: a house on a terrace has its back to a drop, and an old quarter is
 * tight. So it exits 1 only for what is never right: somebody stuck, or something to use that nobody can stand in front of. */
import { registerHooks } from "node:module"; import fs from "node:fs"; import path from "node:path";
const root = new URL("../", import.meta.url), three = new URL("vendor/build/three.tmb.min.js", root).href;
registerHooks({ resolve: (s, c, next) => (s === "three" ? { url: three, shortCircuit: true } : next(s, c)) });
const geo = await import(new URL("js/world/geo.js", root)), { buildPlace, buildBridge, gatesOf } = await import(new URL("js/world/build.js", root)), { makeWorld, newTrace, solidAt, ray } = await import(new URL("js/world/brush.js", root)), { padsOf } = await import(new URL("js/world/cities.js", root)), { facsOf } = await import(new URL("js/facilities.js", root));

const args = process.argv.slice(2), svgAt = args.includes("--svg") ? args.splice(args.indexOf("--svg"), 2)[1] : null, list = args.includes("--list"), ids = args.filter((a) => a[0] !== "-"), tr = newTrace(), HW = 0.35, HH = 0.85;
/** A brush written by Site.solid, back as a box on the ground: middle, size, turn, foot and top. Its `v` side is a house's street. */
const plan = (b) => { if (b.np !== 10 || b.verts.length) return null; const p = b.planes, w = p[3] + p[7], d = p[11] + p[15], U = (p[3] - p[7]) / 2, V = (p[11] - p[15]) / 2, c = p[0], s = -p[2]; return { x: U * c + V * s, z: V * c - U * s, w, d, c, s, y0: b.min[1], y1: b.max[1], kind: b.kind, b }; };
/** How deep one turned box is in another, by the four ways they could be parted. */
const depth = (p, q) => { let m = 1e9; for (const [ax, az] of [[p.c, -p.s], [p.s, p.c], [q.c, -q.s], [q.s, q.c]]) { const r = (o) => Math.abs(ax * o.c - az * o.s) * o.w / 2 + Math.abs(ax * o.s + az * o.c) * o.d / 2; m = Math.min(m, r(p) + r(q) - Math.abs((p.x - q.x) * ax + (p.z - q.z) * az)); if (m <= 0) return 0; } return m; };

const bridgeOnly = args.includes("--bridges");
let bad = 0; for (const p of ids.length ? ids.map((a) => geo.placeById[a]) : geo.places.filter((q) => q.t === "city" || bridgeOnly && ["town", "village"].includes(q.t))) {
  const memo = new Map(), H = (x, z) => { const k = x * 65536 + z; let v = memo.get(k); if (v === undefined) memo.set(k, (v = geo.height(x, z))); return v; }, S = buildPlace(p, geo.height), W = makeWorld(H); for (const b of S.solids) W.add(b); for (const b of geo.bridges) if (Math.hypot((b.ax + b.bx) / 2 - p.x, (b.az + b.bz) / 2 - p.z) < p.r * 1.6) for (const q of buildBridge(b, geo.height).solids) W.add(q);
  const at = (o) => `${Math.round(o.x - p.x)},${Math.round(o.z - p.z)}`, faults = { "bridge overlap": [], "run into": [], "door shut": [], "way shut": [], stuck: [], crowded: [], "in the way": [] }, say = (k, t) => faults[k].push(t), pads = padsOf(p);
  const floor = (x, z, y) => { W.trace(x, y, z, x, y - 60, z, 0.05, 0.05, 0.05, tr); return tr.startsolid ? null : tr.y - 0.05; }, body = (x, y, z) => solidAt(W, x, y + HH + 0.05, z, HW, HH, HW, tr);
  // buildings: anything a house's size. Two pieces of one stone building may share a corner; a house shares its
  // party wall with the next in the row, which on a tight ring means the backs of them run together, and nothing else with anybody
  const boxes = S.solids.map(plan).filter(Boolean), big = boxes.filter((b) => b.w > 3 && b.d > 3 && b.y1 - b.y0 > 3 && b.w * b.d < 900);
  for (let i = 0; i < big.length; i++) for (let j = i + 1; j < big.length; j++) { const a = big[i], b = big[j]; if (a.kind !== "wood" && b.kind !== "wood" || Math.abs(a.x - b.x) > 24 || Math.abs(a.z - b.z) > 24 || Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) < 1) continue; const side = [[a, b], [b, a]].some(([m, n]) => a.c * b.c + a.s * b.s > 0.8 && Math.abs((n.x - m.x) * m.s + (n.z - m.z) * m.c) < 2.6), d = side ? 0 : depth(a, b); if (d > 0.35) say("run into", `${at(a)} and ${at(b)} by ${d.toFixed(1)}`); }
  const houses = big.filter((b) => b.kind === "wood" && b.y1 - b.y0 > 3.2); let tight = 0;
  for (const h of houses) { const F = (u, v) => [h.x + u * h.c + v * h.s, h.z - u * h.s + v * h.c], base = pads ? pads.filter((q) => Math.hypot(q.x - h.x, q.z - h.z) < q.r && q.y < h.y1 && q.y > h.y0 - 1).map((q) => q.y).pop() : null; let open = 0, why = ""; for (const u of [-h.w / 2 + 1, 0, h.w / 2 - 1]) { const [x, z] = F(u, h.d / 2 + 0.05), [X, Z] = F(u, h.d / 2 + 14), foot = base == null ? H(x, z) : base; ray(W, x, foot + 1.6, z, X, foot + 1.6, Z, tr); open = Math.max(open, tr.startsolid ? 0 : tr.fraction * 13.95); const g = floor(...F(u, h.d / 2 + 1.3), foot + 1.6); if (g != null && foot - g > 0.9) why = g < 0.1 ? "water" : "a drop"; } if (open < 1.8) why = "a wall"; if (why) say("door shut", `${at(h)} ${why}`); else if (open < 3) tight++; }
  // what whoever comes in walks into: straight on off every bridge, and straight in from every gate where the streets lie on the ground
  const into = (x, z, dx, dz, n, y) => { for (let i = 0; i < n; i++) { const X = x + dx * i, Z = z + dz * i; if (solidAt(W, X, (y == null ? H(X, Z) : y) + 1.5, Z, 0.8, 0.6, 0.8, tr) && tr.brush) return i; } return n; };
  for (const [A, B] of S.ties || []) for (const [P, Q] of [[A, B], [B, A]]) { const l = Math.hypot(P[0] - Q[0], P[2] - Q[2]), m = pads && Math.hypot(P[0] - pads[0].x, P[2] - pads[0].z) < pads[0].r ? Math.round(pads[0].r / 2) : 6, n = into(P[0], P[2], (P[0] - Q[0]) / l, (P[2] - Q[2]) / l, m, P[1]); if (n < m) say("way shut", `bridge at ${Math.round(P[0] - p.x)},${Math.round(P[2] - p.z)} after ${n} m`); }
  // A clear centre line can still leave half the landing inside a corner house.
  // Test the full deck width and six metres of street at both ends.
  const spans = [...(S.ties || [])], footprints = [];
  for (const { ax, az, bx, bz } of geo.bridges) {
    const l = Math.hypot(bx - ax, bz - az);
    if (Math.hypot((ax + bx) / 2 - p.x, (az + bz) / 2 - p.z) > p.r + l / 2 + 20) continue;
    const u = (bx - ax) * geo.bridgeApron / l, v = (bz - az) * geo.bridgeApron / l;
    spans.push([[ax - u, H(ax - u, az - v), az - v], [bx + u, H(bx + u, bz + v), bz + v], 2.9]);
  }
  for (const [A, B, half] of spans) {
    const length = Math.hypot(B[0] - A[0], B[2] - A[2]);
    const c = (B[0] - A[0]) / length, s = (A[2] - B[2]) / length;
    const deck = { x: (A[0] + B[0]) / 2, z: (A[2] + B[2]) / 2, c, s, w: length, d: half * 2 };
    const approach = { ...deck, w: length + 12 };
    if (svgAt) footprints.push({ deck, approach });
    for (const h of big) {
      if (!depth(approach, h)) continue;
      const t = Math.max(0, Math.min(1, ((h.x - A[0]) * c - (h.z - A[2]) * s) / length));
      const y = A[1] + t * (B[1] - A[1]);
      if (h.y0 > y + 2.1 || h.y1 < y + 0.2) continue;
      say("bridge overlap", `${depth(deck, h) ? "deck" : "approach"} at ${at(deck)} meets building ${at(h)}`);
    }
  }
  // Follow the streets as built. An angled bridge turns at its landing.
  const streets = S.gateStreets || (p.streets || p.spokes ? p.gates : gatesOf(p)).map(a => [a, p.r * 0.98]);
  if (!pads) streets.forEach(([a, r], i) => { const c = Math.cos(a), s = Math.sin(a), far = Math.round(r - p.r * 0.2), n = into(p.x + c * r, p.z + s * r, -c, -s, far); if (n < far) say("way shut", `gate ${i} ${Math.round(r - n)} m from the middle`); });
  if (bridgeOnly) {
    const problems = [...faults["bridge overlap"], ...faults["way shut"], ...faults["run into"], ...faults["door shut"]];
    if (problems.length) bad++;
    console.log(p.id, spans.length, "bridges", problems.length ? problems.join("; ") : "clear");
    continue;
  }
  // people, and things to use
  const facs = facsOf(S.spots).concat(S.spots.filter((s) => s.role === "board" || s.role === "lord").map((s) => ({ k: s.role, s }))), offered = new Set(facs.map((f) => f.s));
  for (const s of S.spots) { if (s.role === "waystone") continue; const g = floor(s.x, s.z, s.y + 1.2), w = `${s.role} ${at(s)}`; if (s.sit) { if (g == null || s.y - g > 0.8) say("stuck", w + " in the air"); continue; } if (body(s.x, s.y + 0.35, s.z)) say("stuck", w + " inside something"); else if (g != null && Math.abs(g - s.y) > 0.75) say("stuck", `${w} ${(s.y - g).toFixed(1)} off the floor`); }
  const clear = (s) => { let best = 0; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, c = Math.sin(a), d = Math.cos(a), r0 = s.role === "waystone" ? 0.9 : 0; W.trace(s.x + c * r0, s.y + HH + 0.45, s.z + d * r0, s.x + c * 4, s.y + HH + 0.45, s.z + d * 4, 0.2, 0.5, 0.2, tr); if (!tr.startsolid) best = Math.max(best, r0 + tr.fraction * (4 - r0)); } return best; };
  for (const { k, s } of facs) { const l = clear(s); if (l < 3) say("crowded", `${k} ${at(s)} has ${l.toFixed(1)} m before it`); for (const f of facs) if (f.s !== s && f.k < k && Math.hypot(f.s.x - s.x, f.s.z - s.z) < 2) say("crowded", `${k} and ${f.k} at ${at(s)}`); }
  // the ways people walk: what stands on them, how wide they are, and whether the camera has room
  let ways = 0, blind = 0; const wide = [], N = S.walks.nodes, small = boxes.filter((b) => b.w < 3.4 && b.d < 3.4 && b.y1 - b.y0 > 0.4), hitBy = new Set();
  for (const [a, b] of S.walks.links) { const A = N[a], B = N[b], l = Math.hypot(B[0] - A[0], B[2] - A[2]), n = Math.max(1, Math.round(l / 4)), dx = (B[0] - A[0]) / (l || 1), dz = (B[2] - A[2]) / (l || 1); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = A[0] + dx * l * t, y = A[1] + (B[1] - A[1]) * t, z = A[2] + dz * l * t; ways++; let w = 0; for (const s of [-1, 1]) { ray(W, x, y + 1.5, z, x - dz * s * 12, y + 1.5, z + dx * s * 12, tr); w += tr.startsolid ? 0 : tr.fraction * 12; } wide.push(w); let open = 0; for (let k = 0; k < 8; k++) { const c = k / 8 * Math.PI * 2; ray(W, x, y + 1.6, z, x + Math.sin(c) * 3.9, y + 2.6, z + Math.cos(c) * 3.9, tr); if (!tr.startsolid && tr.fraction > 0.7) open++; } if (open < 4) blind++; }
    for (const s of small) { if (s.y1 < A[1] + 0.35 || s.y0 > A[1] + 2 || l < 0.1) continue; const px = s.x - A[0], pz = s.z - A[2], t = px * dx + pz * dz; if (t < -0.3 || t > l + 0.3) continue; if (Math.abs(px * -dz + pz * dx) < Math.min(s.w, s.d) / 2 + 0.45) hitBy.add(s); } }
  for (const s of hitBy) say("in the way", `${at(s)} ${s.w.toFixed(1)}x${s.d.toFixed(1)}`);
  // the walk: outwards from each gate and from the waystone over the ground a body can stand on, a metre at a time, without jumping
  const flood = (sx, sz, y0) => { const seen = new Map(), box = (x, y, z, X, Y, Z) => W.trace(x, y + HH, z, X, Y + HH, Z, HW, HH, HW, tr); box(sx, y0, sz, sx, y0 - 30, sz); if (tr.startsolid) return seen; const q = [[sx, sz, tr.y - HH, 0]], far = Math.max(p.r * 1.02, Math.hypot(sx - p.x, sz - p.z) + 6), get = (x, z, y) => { const l = seen.get(x * 65536 + z); return l && l.find((v) => Math.abs(v[0] - y) < 0.9); }, put = (x, z, y, d) => { const k = x * 65536 + z, l = seen.get(k); if (l) l.push([y, d]); else seen.set(k, [[y, d]]); }; put(sx, sz, q[0][2], 0);
    for (let i = 0; i < q.length; i++) { const s = q[i]; go: for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { let [x, z, y] = s; if (Math.hypot(x + dx - p.x, z + dz - p.z) > far || get(x + dx, z + dz, y)) continue; for (let j = 1; j <= 4; j++) { const X = s[0] + dx * j / 4, Z = s[1] + dz * j / 4; box(x, y + 0.01, z, x, y + 0.44, z); const up = tr.startsolid ? y : tr.y - HH; box(x, up, z, X, up, Z); if (tr.startsolid || tr.fraction < 1) continue go; box(X, up, Z, X, up - 0.88, Z); if (tr.startsolid || tr.fraction >= 1 || tr.ny < 0.68) continue go; y = tr.y - HH; x = X; z = Z; if (y < -1.1) continue go; } if (!get(x, z, y)) { put(x, z, y, s[3] + 1); q.push([x, z, y, s[3] + 1]); } } } return seen; };
  const stone = S.spots.find((s) => s.role === "waystone"), near = (seen, s) => { let d = 1e9; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const [y, l] of seen.get((Math.round(s.x) + i) * 65536 + Math.round(s.z) + j) || []) if (Math.abs(y - s.y) < 1.6) d = Math.min(d, l + Math.abs(i) + Math.abs(j)); return d; };
  const start = gatesOf(p).map((a) => { for (let k = pads ? 1.08 : 1; k < 1.3; k += 0.02) { const x = Math.round(p.x + Math.cos(a) * p.r * k), z = Math.round(p.z + Math.sin(a) * p.r * k); if (H(x, z) > 0) return [x, z, H(x, z) + 2.5]; } return null; }).filter(Boolean), G = start.map((s) => flood(...s)), Q = stone ? flood(Math.round(stone.x) + 2, Math.round(stone.z) + 2, stone.y + 2) : new Map(); const walk = [];
  for (const { k, s } of facs) { if (k === "board" && walk.some((w) => w[0] === "board")) continue; const g = Math.min(...G.map((q) => near(q, s))), w = near(Q, s), crow = stone ? Math.abs(s.x - stone.x) + Math.abs(s.z - stone.z) : 0; walk.push([k, g, w, crow]); }
  wide.sort((a, b) => a - b); const tris = S.parts ? S.parts.reduce((n, q) => n + q.g.ni / 3, 0) : S.g.ni / 3, L = (d) => (d > 1e8 ? "-" : d); if (faults["bridge overlap"].length || faults.stuck.length || faults.crowded.length) bad++;
  console.log(`${p.id.padEnd(12)} ${(tris / 1000).toFixed(0)}k tris  ${S.solids.length} brushes  ${houses.length} houses  ${S.spots.length} people  ${S.lamps.length} lamps\n  ${Object.entries(faults).map(([k, v]) => `${k} ${v.length}`).join("  ")}  tight fronts ${tight}\n  streets: narrowest tenth ${wide.length ? wide[Math.floor(wide.length / 10)].toFixed(1) : "-"} m, middling ${wide.length ? wide[wide.length >> 1].toFixed(1) : "-"} m, no view on ${(blind / (ways || 1) * 100).toFixed(0)}% of ${ways}\n  gate/stone/crow: ${walk.map(([k, g, w, c]) => `${k} ${L(g)}/${L(w)}/${Math.round(c)}`).join("  ")}`);
  if (list) for (const [k, v] of Object.entries(faults)) if (v.length) console.log(`  ${k}: ${v.join("; ")}`);
  if (svgAt) { fs.mkdirSync(svgAt, { recursive: true }); const R = p.r * 1.12, o = [], q = (b, f, e) => o.push(`<rect x="${-b.w / 2}" y="${-b.d / 2}" width="${b.w}" height="${b.d}" fill="${f}" ${e || ""} transform="translate(${b.x - p.x} ${b.z - p.z}) rotate(${-Math.atan2(b.s, b.c) * 180 / Math.PI})"/>`), dot = (s, r, f, t) => { o.push(`<circle cx="${s.x - p.x}" cy="${s.z - p.z}" r="${r}" fill="${f}"/>`); if (t) o.push(`<text x="${s.x - p.x + r}" y="${s.z - p.z}" font-size="4.5" font-weight="bold" stroke="#fff" stroke-width="1" paint-order="stroke">${t}</text>`); };
    for (const b of S.solids) if (b.verts.length > 8) o.push(`<polygon points="${b.verts.slice(0, b.verts.length / 2).map((v) => `${v[0] - p.x},${v[2] - p.z}`).join(" ")}" fill="#cfc6b2" stroke="#8a8272" stroke-width=".3"/>`); for (const b of S.solids) if (b.verts.length === 8 && b.max[1] - b.min[1] < 4) o.push(`<polygon points="${b.verts.slice(0, 4).map((v) => `${v[0] - p.x},${v[2] - p.z}`).join(" ")}" fill="#b98" />`);
    if (Q.size) for (const [k] of Q) { const X = Math.round(k / 65536), Z = k - X * 65536; o.push(`<rect x="${X - p.x - 0.5}" y="${Z - p.z - 0.5}" width="1" height="1" fill="#f3e6b0" opacity=".55"/>`); }
    for (const { deck, approach } of footprints) {
      q(approach, "none", 'stroke="#067" stroke-dasharray="1 1" stroke-width=".35"');
      q(deck, "#83babb");
    }
    for (const b of boxes.filter((b) => b.w * b.d < 900).sort((a, b) => a.y1 - b.y1)) { const w = b.kind === "wood", h = b.y1 - b.y0; q(b, h < 2.9 ? "#444" : w ? "#c9795a" : "#8b8f9c", h > 3 && b.w > 3 && b.d > 3 ? `stroke="#532" stroke-width=".25"` : ""); if (houses.includes(b)) o.push(`<line x1="${b.x + b.s * b.d / 2 - p.x}" y1="${b.z + b.c * b.d / 2 - p.z}" x2="${b.x + b.s * (b.d / 2 + 0.9) - p.x}" y2="${b.z + b.c * (b.d / 2 + 0.9) - p.z}" stroke="#040" stroke-width=".7"/>`); }
    for (const [a, b] of S.walks.links) o.push(`<line x1="${N[a][0] - p.x}" y1="${N[a][2] - p.z}" x2="${N[b][0] - p.x}" y2="${N[b][2] - p.z}" stroke="#28a" stroke-width=".25"/>`); for (const l of S.lamps) dot(l, 0.35, "#e80"); for (const s of S.spots) if (!offered.has(s)) dot(s, 0.4, s.role === "guard" ? "#00a" : "#393"); for (const { k, s } of facs) dot(s, 1.3, "#d01", k); gatesOf(p).forEach((a, i) => dot({ x: p.x + Math.cos(a) * p.r, z: p.z + Math.sin(a) * p.r }, 2, "#90c", "gate " + i));
    fs.writeFileSync(path.join(svgAt, p.id + ".svg"), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-R} ${-R} ${R * 2} ${R * 2}" width="1500" height="1500"><rect x="${-R}" y="${-R}" width="${R * 2}" height="${R * 2}" fill="#dfe8d0"/>${o.join("")}</svg>`); }
}
process.exit(bad ? 1 : 0);
