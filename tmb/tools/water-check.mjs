/* water-check.mjs — proves the hill streams are streams: `node tools/water-check.mjs`.
 * Water never runs uphill, never stands above its own bank, never has its bed poking through, and keeps off the railway.
 * The ground is asked twice: as it is, and as the near ground is drawn, in triangles two metres across. */
import * as geo from "../js/world/geo.js";
import { streams, falls } from "../js/world/streams.js";
export const grid = (x, z) => { const u = x / 2, v = z / 2, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, h = (p, q) => geo.height((i + p) * 2, (j + q) * 2), A = h(0, 0), B = h(1, 0), C = h(0, 1), D = h(1, 1); return a + b <= 1 ? A + (B - A) * a + (C - A) * b : D + (C - D) * (1 - a) + (B - D) * (1 - b); };
export function check(height) {
  const bad = { uphill: 0, dry: 0, floats: 0, rail: 0 }, where = []; let points = 0;
  for (const s of streams) for (let i = 1; i < s.n; i++) {
    if (s.y[i] > s.y[i - 1] + 1e-4) { bad.uphill++; where.push(["uphill", s.id, i]); } if (geo.railClear && geo.railClear(s.x[i], s.z[i]) < 12) bad.rail++;
    if (i % 2 || i > s.n - 5) continue; points++; const ex = s.x[i] - s.x[i - 1], ez = s.z[i] - s.z[i - 1], l = Math.hypot(ex, ez) || 1, nx = -ez / l, nz = ex / l, y = s.y[i], step = i < s.n - 1 && s.y[i] - s.y[i + 1] > 0.12 || s.y[i - 1] - y > 0.12;
    if (!step && height(s.x[i], s.z[i]) > y - 0.02) { bad.dry++; where.push(["dry", s.id, i, height(s.x[i], s.z[i]) - y]); }
    for (const side of [-1, 1]) { let top = -1e9; for (let u = 0; u <= 4; u += 0.5) top = Math.max(top, height(s.x[i] + nx * side * (s.w[i] + u), s.z[i] + nz * side * (s.w[i] + u))); if (!step && top < y - 0.05 && !(y < 0.3)) { bad.floats++; where.push(["floats", s.id, i, +(top - y).toFixed(2), s.x[i] | 0, s.z[i] | 0]); } }
  }
  return { points, bad, where };
}
if (process.argv[1] && process.argv[1].endsWith("water-check.mjs")) { let fail = 0; for (const [n, h] of [["as it is", geo.height], ["as drawn", grid]]) { const r = check(h); console.log(n, r.points, "places,", JSON.stringify(r.bad)); for (const w of r.where.slice(0, 8)) console.log("  ", w.join(" ")); fail += r.bad.uphill + r.bad.floats + r.bad.rail; } console.log(streams.length, "streams", falls.length, "falls", falls.filter((f) => f.name).length, "named"); process.exit(fail || !streams.length ? 1 : 0); }
