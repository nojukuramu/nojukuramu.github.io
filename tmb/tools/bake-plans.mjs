/* bake-plans.mjs — where everything in every town is, and the shape of its streets, for the map to print.
 *
 *   node tools/bake-plans.mjs           writes js/world/plans.js
 *   node tools/bake-plans.mjs --check   says whether it is still true (validate.js asks), and exits 1 if not
 *
 * A town is only put up as you come near it, and putting one up costs a tenth of a second, so the map cannot build thirty to
 * find thirty inns. They come out the same every time, so it is done here once. Run it after moving anything in a town. */
import { registerHooks } from "node:module"; import fs from "node:fs";
const root = new URL("../", import.meta.url), three = new URL("vendor/build/three.tmb.min.js", root).href; registerHooks({ resolve: (s, c, next) => (s === "three" ? { url: three, shortCircuit: true } : next(s, c)) });
const geo = await import(new URL("js/world/geo.js", root)), { buildPlace } = await import(new URL("js/world/build.js", root)), { facsOf } = await import(new URL("js/facilities.js", root)), rail = await import(new URL("js/world/railroute.js", root));
/** A brush written by Site.solid, back as a box on the ground: middle, size, turn. */
const plan = (b) => { if (b.np !== 10 || b.kind === "pad" || b.max[1] - b.min[1] < 2.2) return null; const p = b.planes, w = p[3] + p[7], d = p[11] + p[15], U = (p[3] - p[7]) / 2, V = (p[11] - p[15]) / 2, c = p[0], s = -p[2]; return w < 2.4 || d < 2.4 || w * d > 700 ? null : [U * c + V * s, V * c - U * s, w, d, Math.atan2(s, c)]; };
const { stationTarget } = await import(new URL("js/world/railstops.js", root));
const { padsOf } = await import(new URL("js/world/cities.js", root));
const tenth = n => Math.round(n * 10) / 10;
const marker = (kind, s) => [kind, tenth(s.x), tenth(s.z)];
const out = {};
for (const p of geo.places) {
  if (!["city", "town", "village", "academy", "abandoned"].includes(p.t)) continue; const S = buildPlace(p, geo.height), f = facsOf(S.spots).map(({ k, s }) => marker(k, s)), st = rail.stations.find((q) => q.id === p.id); if (st) f.push(marker("station", stationTarget(st)));
  // a house is a footing, a floor and a floor that leans out: the biggest is drawn and whatever stands inside it is not
  const kept = [], b = []; for (const o of S.solids.map(plan).filter(Boolean).sort((a, z) => z[2] * z[3] - a[2] * a[3])) { if (kept.some((k) => { const c = Math.cos(k[4]), s = Math.sin(k[4]), dx = o[0] - k[0], dz = o[1] - k[1]; return Math.abs(dx * c - dz * s) < k[2] / 2 - 0.4 && Math.abs(dx * s + dz * c) < k[3] / 2 - 0.4; })) continue; kept.push(o); b.push(Math.round(o[0] - p.x), Math.round(o[1] - p.z), Math.round(o[2]), Math.round(o[3]), ((Math.round(o[4] * 180 / Math.PI) % 180) + 180) % 180); }
  const pads = padsOf(p);
  out[p.id] = { f, b };
  if (pads) {
    out[p.id].pads = pads.map(q => [q.x, q.z, q.r].map(tenth));
    out[p.id].spans = S.ties.map(([a, b, w]) => [a[0], a[2], b[0], b[2], w].map(tenth));
  }
}
const text = `/* plans.js — written by tools/bake-plans.mjs; do not edit. For each town: what it offers and where ([kind, x, z], in metres), and its
 * buildings (x and z from the town's middle, width, depth, degrees), five numbers each. Pads [x,z,r] and spans [x,z,x,z,half-width] use world coordinates. */
export const PLANS = {
${Object.entries(out).map(([k, v]) => `  ${k}: { f: ${JSON.stringify(v.f)}, b: ${JSON.stringify(v.b)}${v.pads ? `, pads: ${JSON.stringify(v.pads)}, spans: ${JSON.stringify(v.spans)}` : ""} }`).join(",\n")}
};
`, file = new URL("js/world/plans.js", root);
if (process.argv.includes("--check")) { if (!fs.existsSync(file) || fs.readFileSync(file, "utf8") !== text) { console.log("js/world/plans.js is out of date: node tools/bake-plans.mjs"); process.exit(1); } console.log("the plans are true"); } else { fs.writeFileSync(file, text); const n = {}; for (const v of Object.values(out)) for (const [k] of v.f) n[k] = (n[k] || 0) + 1; console.log(Math.round(text.length / 1024) + " KB", JSON.stringify(n)); for (const [k, v] of Object.entries(out)) console.log(k.padEnd(14), String(v.b.length / 5).padStart(4), v.f.map((q) => q[0]).join(" ")); }
