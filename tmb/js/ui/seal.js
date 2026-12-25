/* seal.js — a facility's round badge, drawn on a canvas. The map prints it, the round map prints it small, and
 * world/seals.js prints it once onto the sheet it hangs over the roofs, so there is one drawing and not three. */
import { FAC } from "../facilities.js"; import { PATHS } from "./icons.js";
const pens = {}, pen = (n) => pens[n] || (pens[n] = new Path2D(PATHS[n])), css = (c) => "#" + c.toString(16).padStart(6, "0");
/** o: { point: a tail that ends at (x, y) with the disc above it, dim, ring } */
export function seal(c, k, x, y, r, o) {
  const F = FAC[k]; if (!F) return; o = o || {}; const cy = o.point ? y - r * 1.55 : y; c.save(); if (o.dim) c.globalAlpha *= 0.38; c.lineJoin = c.lineCap = "round";
  const shape = (q) => { c.beginPath(); if (o.point) { const a = 0.62; c.arc(x, cy, q, Math.PI / 2 + a, Math.PI / 2 - a); c.lineTo(x, cy + r * 1.55 - (r - q) * 1.4); c.closePath(); } else c.arc(x, cy, q, 0, 7); };
  shape(r); c.fillStyle = "#1b1410"; c.fill(); shape(r * 0.93); c.fillStyle = o.ring || "#e8c26a"; c.fill(); shape(r * 0.8); c.fillStyle = css(F.c); c.fill();
  c.translate(x, cy); const s = r * 1.12 / 24; c.scale(s, s); c.translate(-12, -12); c.strokeStyle = "#fff6df"; c.lineWidth = r < 12 ? 2.7 : 2.3; c.stroke(pen(F.icon)); c.restore();
}
