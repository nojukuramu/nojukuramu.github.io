/* ways.mjs — can the crowd walk every street it has been given?
 *
 *   node tools/ways.mjs                  every city and town with a net of its own
 *   node tools/ways.mjs corrin merrow    these places
 *
 * Every stretch of a town's net (crowd.js) is walked on js/ways.js over the brushes the game collides with, and what comes back
 * is walked again by a body with the collision's own sweep: a way that goes through anything fails. Says what it costs. */
import { registerHooks } from "node:module";
const root = new URL("../", import.meta.url), three = new URL("vendor/build/three.tmb.min.js", root).href;
registerHooks({ resolve: (s, c, next) => (s === "three" ? { url: three, shortCircuit: true } : next(s, c)) });
const geo = await import(new URL("js/world/geo.js", root)), { buildPlace, buildBridge } = await import(new URL("js/world/build.js", root)), { makeWorld, newTrace } = await import(new URL("js/world/brush.js", root)), ways = await import(new URL("js/ways.js", root));
const args = process.argv.slice(2), list = args.length ? args.map((a) => geo.placeById[a]) : geo.places.filter((p) => p.t === "city" || p.t === "town"), tr = newTrace(); let bad = 0;
for (const p of list) {
  const S = buildPlace(p, geo.height), W = makeWorld(geo.height); for (const b of S.solids) W.add(b); for (const b of geo.bridges) if (Math.hypot((b.ax + b.bx) / 2 - p.x, (b.az + b.bz) / 2 - p.z) < p.r * 1.6) for (const q of buildBridge(b, geo.height).solids) W.add(q); ways.setWorld(W); ways.seen.tiles = 0;
  const { nodes: N, links } = S.walks; if (!links.length) continue; let none = 0, long = 0, through = 0, n = 0, worst = 0, ms = 0; const lost = [];
  /* with the floors read first, so that what is timed is the search */
  for (const [a, b] of links) { ways.nearest(...N[a]); ways.nearest(...N[b]); }
  for (const [a, b] of links) {
    const A = N[a], B = N[b], t = performance.now(), l = ways.path(A, B), e = performance.now() - t; ms += e; worst = Math.max(worst, e); if (!l) { none++; if (lost.length < 6) lost.push([a, b, ...A.map((v) => +v.toFixed(1)), ...B.map((v) => +v.toFixed(1))].join(" ")); continue; }
    let q = ways.nearest(...A, 2.5), d = 0; for (const o of l) { d += Math.hypot(o[0] - q[0], o[2] - q[2]); const m = Math.max(1, Math.ceil(Math.hypot(o[0] - q[0], o[2] - q[2]) / 0.25)); let y = q[1]; for (let i = 0; i < m; i++) { const x = q[0] + (o[0] - q[0]) * i / m, z = q[2] + (o[2] - q[2]) * i / m, X = q[0] + (o[0] - q[0]) * (i + 1) / m, Z = q[2] + (o[2] - q[2]) * (i + 1) / m; y = ways.floor(x, y, z); n++; W.trace(x, y + 1.15, z, X, y + 1.15, Z, 0.12, 0.5, 0.12, tr); if (tr.startsolid || tr.fraction < 1) through++; } q = o; }
    if (d > Math.hypot(A[0] - B[0], A[2] - B[2]) * 1.6 + 3) long++;
  }
  const ok = through === 0 && none <= links.length * 0.06; if (!ok) bad++; console.log(`${ok ? "ok  " : "FAIL"} ${p.id.padEnd(12)} ${String(links.length).padStart(4)} stretches  ${none} with no way  ${long} the long way round  ${through} of ${n} steps through something  ${ways.seen.tiles} tiles  search ${(ms / (links.length || 1)).toFixed(2)} ms, worst ${worst.toFixed(1)}${lost.length ? "\n       " + lost.join("\n       ") : ""}`);
}
process.exit(bad ? 1 : 0);
