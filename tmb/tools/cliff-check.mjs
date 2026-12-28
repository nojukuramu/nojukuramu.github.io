/* cliff-check.mjs — is every cliff broken, and nothing that is not one? `node tools/cliff-check.mjs`, about ten seconds.
 * Steep land is pushed about and has rock set into it wherever it is (geo.js: broken, crags), by a rule and not from a list, so the rule is held
 * to account everywhere: roads, rails, bridges and the ground people live on lie exactly where they lay; no rock stands on any of them, nor on a
 * sealed thing or something somebody left; no rock hangs in the air by its foot; and the ground has no tears in it. */
import { registerHooks } from "node:module"; const three = new URL("../vendor/build/three.tmb.min.js", import.meta.url).href; registerHooks({ resolve: (s, c, next) => (s === "three" ? { url: three, shortCircuit: true } : next(s, c)) });
const g = await import("../js/world/geo.js"), rail = await import("../js/world/railroute.js"), { solidsOf } = await import("../js/world/shapes.js"), { knotAt, SQUARE } = await import("../js/knots.js"), strewn = await import("../js/strewn.js");
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? "ok   " : "BAD  ") + m); }, C = g.CHUNK, moved = (x, z) => Math.abs(g.surface(x, z) - g.surface(x, z, true));
/* every rock there is, by the square it is in, and the boxes of it */
const at = new Map(), all = []; for (let i = -94; i < 94; i++) for (let j = -94; j < 94; j++) for (const f of g.crags(i, j, [])) { const o = { f, b: solidsOf(f, []) }; all.push(o); const k = Math.floor(f[1] / C) * 4096 + Math.floor(f[2] / C); let l = at.get(k); if (!l) at.set(k, (l = [])); l.push(o); }
const round = (x, z) => { const o = [], i = Math.floor(x / C), j = Math.floor(z / C); for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) { const l = at.get((i + u) * 4096 + j + v); if (l) o.push(...l); } return o; };
const inside = (x, y, z, r) => round(x, z).find((o) => o.b.some((b) => { for (let i = 0; i < b.np; i++) if (b.planes[i * 4] * x + b.planes[i * 4 + 1] * (y + 1) + b.planes[i * 4 + 2] * z - b.planes[i * 4 + 3] > r) return false; return true; }));
ok(all.length > 5000, all.length + " rocks stand out of the cliffs");
const line = (name, pts, wide) => { let worst = 0, where = null, hit = 0; for (const [x, z] of pts) { const m = moved(x, z); if (m > worst) { worst = m; where = [x | 0, z | 0]; } if (inside(x, g.height(x, z), z, wide)) hit++; } ok(worst < 0.02, `${name} lies where it lay: ${pts.length} places, ${worst.toFixed(3)} m at worst ${where || ""}`); ok(!hit, `and has no rock on it (${hit})`); };
const walk = (l) => { const o = []; for (let i = 1; i < l.length; i++) for (let k = 0; k < 4; k++) o.push([l[i - 1][0] + (l[i][0] - l[i - 1][0]) * k / 4, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * k / 4]); return o; };
line("every road", g.roadLines.flatMap((r) => walk(r.pts)), 3.5);
{ const o = []; for (const L of rail.lines) for (let i = 0; i < L.n; i++) if (Number.isFinite(L.x[i])) o.push([L.x[i], L.z[i]]); line("the railway", o, 5); }
line("the foot of every bridge", g.bridges.flatMap((b) => [[b.ax, b.az], [b.bx, b.bz]]), 5);
line("the ground of every town, farm, den and shack", g.everywhere.filter((p) => p.form !== "sky" && p.t !== "tree").flatMap((p) => [0, 0.5, 0.95].flatMap((k) => Array.from({ length: k ? 12 : 1 }, (_, i) => [p.x + Math.cos(i * 0.5236) * p.r * k, p.z + Math.sin(i * 0.5236) * p.r * k]))), 1.5);
{ let n = 0, hit = 0; const m = Math.ceil(g.HALF / SQUARE); for (let i = -m; i < m; i++) for (let j = -m; j < m; j++) { const s = knotAt(i, j); if (s) { n++; if (inside(s.x, s.h, s.z, 1.5)) hit++; } } ok(n > 500 && !hit, `${n} sealed things, ${hit} with a rock on them`); }
{ let n = 0, hit = 0; const m = Math.ceil(g.HALF / strewn.SQUARE); for (let i = -m; i < m; i += 3) for (let j = -m; j < m; j += 3) { const s = strewn.inSquare(i, j, 0); if (s) { n++; if (inside(s.x, g.height(s.x, s.z), s.z, 0.8)) hit++; } } ok(n > 80 && !hit, `${n} things left lying, ${hit} with a rock on them`); }
{ // the foot of a rock, at its outer face: is it under the ground?
  let out = 0, far = 0; for (const { f } of all) { const s = f[3], c = Math.cos(f[4]), e = Math.sin(f[4]), u = f[0] === "crag" ? 1.3 : 1.0, y = f[6] - (f[0] === "crag" ? 5.6 : 2.9) * s, gap = y - g.surface(f[1] + u * s * c, f[2] - u * s * e); if (gap > 1) out++; far = Math.max(far, gap); } ok(out < all.length * 0.04, `${out} rocks of ${all.length} have a foot in the air, ${far.toFixed(1)} m at most`); }
{ // no tears: two points a hand apart are not far apart in height, unless the land was already cut like that within reach (the wall of a butte is)
  let worst = 0, where = null, n = 0, sheer = 0; for (const { f } of all.filter((_, i) => i % 5 === 0)) for (let k = 0; k < 6; k++) {
    const x = f[1] + (k - 3) * 2.7, z = f[2] + (k % 3) * 3.1, d = Math.abs(g.surface(x + 0.1, z) - g.surface(x, z)); n++; if (d < 0.8) continue;
    let a = x, b = x + 0.1; for (let q = 0; q < 7; q++) { const m = (a + b) / 2; if (Math.abs(g.surface(m, z) - g.surface(a, z)) > Math.abs(g.surface(b, z) - g.surface(m, z))) b = m; else a = m; } const jump = Math.abs(g.surface(b, z) - g.surface(a, z)); if (jump < 0.3) continue; // looked at to a millimetre it is only steep
    let was = 0; for (let v = -14; v <= 14; v += 2) for (let u = -14; u < 14; u += 0.1) was = Math.max(was, Math.abs(g.surface(x + u + 0.1, z + v, true) - g.surface(x + u, z + v, true))); if (was > jump * 0.45) { sheer++; continue; } if (jump > worst) { worst = jump; where = [x | 0, z | 0]; }
  } ok(!worst, `no new tears in ${n} places (${sheer} were sheer before): ${worst.toFixed(2)} m at once at worst ${where || ""}`); }
{ let n = 0, m = 0, big = 0; for (const { f } of all) { n++; const d = moved(f[1], f[2]); if (d > 0.5) m++; big = Math.max(big, d); } ok(m > n * 0.4, `the faces are broken: ${m} of ${n} moved half a metre or more, ${big.toFixed(1)} at most`); }
for (const id of ["vantry", "dunmark"]) { const p = g.placeById[id], n = all.filter(({ f }) => Math.hypot(f[1] - p.x, f[2] - p.z) < p.r * 1.7).length; ok(n > 40, `${p.name} has ${n} of them`); }
console.log(bad ? bad + " bad" : "all good"); process.exit(bad ? 1 : 0);
