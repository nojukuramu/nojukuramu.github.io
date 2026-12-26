/* walk-check.mjs — can you walk from every gate of a city to its square and to every shop, guild, board and waystone?
 *
 *   node tools/walk-check.mjs                 the six cities and the three academies
 *   node tools/walk-check.mjs merrow tansy    these places
 *   node tools/walk-check.mjs --all           every city, town and village
 *
 * A flood fill on a one-metre grid over the same brushes the game collides with, moving a body in quarter-metre steps with
 * the game's own step height. No jumping, no climbing, and no wading: a lagoon has a floor, and a check that walked along it
 * would say every bridge in Merrow could be taken away. Vantry's high isle is reached by its lift, so what stands on it is
 * looked for from the isle itself. Prints what each place costs as well. Exits 1 if anything cannot be reached. */
import { registerHooks } from "node:module";
const root = new URL("../", import.meta.url), three = new URL("vendor/build/three.tmb.min.js", root).href;
registerHooks({ resolve: (s, c, next) => (s === "three" ? { url: three, shortCircuit: true } : next(s, c)) });
const geo = await import(new URL("js/world/geo.js", root)), { buildPlace, buildBridge, gatesOf } = await import(new URL("js/world/build.js", root)), { makeWorld, newTrace } = await import(new URL("js/world/brush.js", root)), { padsOf } = await import(new URL("js/world/cities.js", root));

const HW = 0.35, HH = 0.85, STEP = 0.44, SUB = 4, WADE = -1.1, tr = newTrace(), args = process.argv.slice(2);
const GOALS = new Set(["clerk", "board", "waystone", "inn", "smith", "ink", "dye", "coach", "healer", "shop", "lord", "tome", "plaque", "scholar"]);
const list = args.includes("--all") ? geo.places.filter((p) => ["city", "town", "village", "academy"].includes(p.t)) : args.length ? args.map((a) => geo.placeById[a]) : geo.places.filter((p) => p.t === "city" || p.t === "academy" || p.form === "stilts");
buildPlace(geo.placeById.aldermill, geo.height); // warm, so the first city is not charged for the compiler

let bad = 0;
for (const p of list) {
  const memo = new Map(), H = (x, z) => { const k = x + "," + z; let v = memo.get(k); if (v === undefined) memo.set(k, (v = geo.height(x, z))); return v; };
  let S = null, ms = 1e9; for (let i = 0; i < 3; i++) { const t = performance.now(); S = buildPlace(p, geo.height); ms = Math.min(ms, performance.now() - t); }
  const W = makeWorld(H); for (const b of S.solids) W.add(b); for (const b of geo.bridges) if (Math.hypot((b.ax + b.bx) / 2 - p.x, (b.az + b.bz) / 2 - p.z) < p.r * 1.6) for (const q of buildBridge(b, geo.height).solids) W.add(q);
  const box = (x, y, z, X, Y, Z) => W.trace(x, y + HH, z, X, Y + HH, Z, HW, HH, HW, tr);
  /** From a point on the ground, everywhere: cell -> the levels reached there. */
  const flood = (sx, sz, y0) => {
    const far = Math.max(p.r * 1.02, Math.hypot(sx - p.x, sz - p.z) + 6);
    const seen = new Map(), get = (x, z, y) => { const l = seen.get(x + "," + z); return !!l && l.some((v) => Math.abs(v - y) < 0.9); }, put = (x, z, y) => { const k = x + "," + z, l = seen.get(k); if (l) l.push(y); else seen.set(k, [y]); };
    box(sx, y0, sz, sx, y0 - 30, sz); if (tr.startsolid) return seen; const q = [[sx, sz, tr.y - HH]]; put(sx, sz, tr.y - HH);
    while (q.length) { const s = q.pop(); go: for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      let [x, z, y] = s; if (Math.hypot(x + dx - p.x, z + dz - p.z) > far || get(x + dx, z + dz, y)) continue;
      for (let i = 1; i <= SUB; i++) { const X = s[0] + dx * i / SUB, Z = s[1] + dz * i / SUB; box(x, y + 0.01, z, x, y + STEP, z); const up = tr.startsolid ? y : tr.y - HH; box(x, up, z, X, up, Z); if (tr.startsolid || tr.fraction < 1) continue go; box(X, up, Z, X, up - STEP * 2, Z); if (tr.startsolid || tr.fraction >= 1 || tr.ny < 0.68) continue go; y = tr.y - HH; x = X; z = Z; if (y < WADE) continue go; }
      if (!get(x, z, y)) { put(x, z, y); q.push([x, z, y]); } } }
    return seen;
  };
  const near = (seen, s) => { const x = Math.round(s.x), z = Math.round(s.z); for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const l = seen.get(x + i + "," + (z + j)); if (l && l.some((y) => Math.abs(y - s.y) < 1.6)) return true; } return false; };
  // outside each gate, on the road; where that is water, on the far end of the bridge that brings the road in
  const starts = gatesOf(p).map((a) => { const at = (k) => [Math.round(p.x + Math.cos(a) * p.r * k), Math.round(p.z + Math.sin(a) * p.r * k)]; const wet = !padsOf(p) && H(...at(1.15)) < 0; for (let k = padsOf(p) ? 1.08 : 1; k < 1.3 && !wet; k += 0.02) { const [x, z] = at(k); if (H(x, z) > 0) { const y = H(x, z); return [x, z, y + 2.5]; } } let best = null, d = 1e9; const [x, z] = at(1.2); for (const b of geo.bridges) for (const [X, Z] of [[b.ax, b.az], [b.bx, b.bz]]) { const e = Math.hypot(X - x, Z - z); if (Math.hypot(X - p.x, Z - p.z) > p.r && e < d) { d = e; best = [Math.round(X), Math.round(Z), H(Math.round(X), Math.round(Z)) + 3]; } } return best; });
  const goals = S.spots.filter((s) => GOALS.has(s.role)).map((s) => s), high = p.form === "sky" ? padsOf(p).at(-1) : null, aloft = (s) => high && Math.abs(s.y - high.y) < 4, miss = new Set(), folk = S.spots.filter((s) => s.role === "villager"); let lost = 0, cells = 0;
  goals.push({ role: "square", x: p.x, z: p.z, y: null }); const sq = goals.at(-1); const mid = (seen) => { for (let i = -9; i <= 9; i++) for (let j = -9; j <= 9; j++) if (seen.has(Math.round(p.x) + i + "," + (Math.round(p.z) + j + (p.form === "tiers" ? 16 : p.form === "isle" ? 26 : 0)))) return true; return false; };
  // every step taken is one that could be taken back, so gates that reach each other reach the same things
  let last = null; starts.forEach((s, i) => { const seen = last && near(last, { x: s[0], z: s[1], y: H(s[0], s[1]) }) ? last : flood(...s); last = seen; for (const g of goals) if (!aloft(g) && !(g === sq ? mid(seen) : near(seen, g))) miss.add(`gate ${i} > ${g.role}`); if (!i) { lost = folk.filter((f) => !near(seen, f)).length; cells = seen.size; } });
  if (high) { const seen = flood(Math.round(high.x), Math.round(high.z + 19), high.y + 2.5); for (const g of goals) if (g !== sq && aloft(g) && !near(seen, g)) miss.add("high isle > " + g.role); }
  let cut = 0; const N = S.walks.nodes; for (const [a, b] of S.walks.links) { const A = N[a], B = N[b]; W.trace(A[0], A[1] + 1.4, A[2], B[0], B[1] + 1.4, B[2], 0.2, 0.5, 0.2, tr); if (tr.startsolid || tr.fraction < 1) cut++; }
  const parts = S.parts || [{ g: S.g }], tris = parts.reduce((n, q) => n + q.g.ni / 3, 0);
  console.log(`${miss.size ? "FAIL" : "ok  "} ${p.id.padEnd(12)} ${(tris / 1000).toFixed(0).padStart(4)}k tris ${ms.toFixed(0).padStart(4)} ms  ${String(parts.length).padStart(2)} parts  ${starts.length} gates  ${cells} m2 walked  folk ${folk.length} (${lost} cut off)  walks ${N.length}/${S.walks.links.length} (${cut} blocked)  smokes ${S.smokes.length}${miss.size ? "\n       " + [...miss].join(", ") : ""}`); if (miss.size) bad++;
}
process.exit(bad ? 1 : 0);
