/* shack-check.mjs — can you get into every shack, to what can be read there and what can be taken?
 *
 *   node tools/shack-check.mjs          all of them; 0/4, 1/4 … does a share, to run side by side
 *
 * walk-check.mjs's flood fill on a finer grid (a shack is five metres across, and a chair is an obstacle in it), from the ground
 * outside. Both the thing to read and the chest have to be within arm's reach of somewhere you can stand. */
import { registerHooks } from "node:module";
const root = new URL("../", import.meta.url), three = new URL("vendor/build/three.module.min.js", root).href;
registerHooks({ resolve: (s, c, next) => (s === "three" ? { url: three, shortCircuit: true } : next(s, c)) });
const geo = await import(new URL("js/world/geo.js", root)), { buildPlace } = await import(new URL("js/world/build.js", root)), { makeWorld, newTrace } = await import(new URL("js/world/brush.js", root));
const HW = 0.35, HH = 0.85, STEP = 0.44, C = 0.22, FAR = 11.6, tr = newTrace(), part = (process.argv[2] || "0/1").split("/").map(Number), list = geo.sites.filter((p) => p.t === "shack").filter((_, i) => i % part[1] === part[0]);
let bad = 0, tris = 0, top = 0; for (const p of list) {
  const S = buildPlace(p, geo.height), W = makeWorld(geo.height); for (const b of S.solids) W.add(b); const n = S.g.ni / 3; tris += n; top = Math.max(top, n);
  const box = (x, y, z, X, Y, Z) => W.trace(x, y + HH, z, X, Y + HH, Z, HW, HH, HW, tr), seen = new Map(), at = []; const put = (i, j, y) => { const k = i + "," + j, l = seen.get(k); if (l) { if (l.some((v) => Math.abs(v - y) < 0.5)) return false; l.push(y); } else seen.set(k, [y]); at.push([i, j, y]); return true; };
  const s0 = Math.round(Math.sin(p.a + 0.75) * 11 / C), c0 = Math.round(Math.cos(p.a + 0.75) * 11 / C), gy = geo.height(p.x + s0 * C, p.z + c0 * C); put(s0, c0, gy + 0.02); const q = [[s0, c0, gy + 0.02]];
  while (q.length) { const [i, j, y] = q.pop(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = p.x + i * C, z = p.z + j * C, X = x + a * C, Z = z + b * C; if (Math.hypot(X - p.x, Z - p.z) > FAR) continue; let up = y + 0.02; box(x, up, z, X, up, Z); if (tr.startsolid || tr.fraction < 1) { box(x, y + 0.01, z, x, y + STEP, z); up = tr.startsolid ? y : tr.y - HH; box(x, up, z, X, up, Z); if (tr.startsolid || tr.fraction < 1) continue; } /* flat first: lifted, a head meets the eaves */ box(X, up, Z, X, up - STEP * 2, Z); if (tr.startsolid || tr.fraction === 1) continue; const Y = tr.y - HH; if (put(i + a, j + b, Y)) q.push([i + a, j + b, Y]); } }
  for (const s of S.spots) { const d = Math.min(...at.map(([i, j, y]) => Math.abs(y - s.y) < 1.2 ? Math.hypot(p.x + i * C - s.x, p.z + j * C - s.z) : 99)); if (d > 1.5) { bad++; console.log("FAIL", p.name, p.id, s.role, d.toFixed(1), "ground", (geo.height(p.x, p.z)).toFixed(1), "cells", at.length); } }
  const shut = /Holdfast|Snowed|Mire/.test(p.name), mid = Math.min(...at.filter((q) => q[2] > S.spots[0].y - 0.7).map(([i, j]) => Math.hypot(i * C, j * C))); if (!shut && mid > 1.3) { bad++; console.log("FAIL", p.name, p.id, "nobody gets in:", mid.toFixed(1)); }
  let lo = 9, hi = -9; for (let a = 0; a < 8; a++) { const h = geo.height(p.x + Math.cos(a * 0.785) * 3.4, p.z + Math.sin(a * 0.785) * 3.4) - geo.height(p.x, p.z); lo = Math.min(lo, h); hi = Math.max(hi, h); } if (hi > 0.9 || lo < -1.6) console.log("slope", p.name, lo.toFixed(1), hi.toFixed(1));
}
console.log(`${list.length} shacks, ${bad} out of reach, ${Math.round(tris / list.length)} triangles each, ${top} at most`); process.exit(bad ? 1 : 0);
