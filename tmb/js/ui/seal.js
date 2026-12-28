/* seal.js — a facility's round badge, drawn on a canvas. The map prints it, the round map prints it small, and
 * world/seals.js prints it once onto the sheet it hangs over the roofs, so there is one drawing and not three. */
import { FAC } from "../facilities.js"; import { PATHS } from "./icons.js";
const pens = {}, pen = (n) => pens[n] || (pens[n] = new Path2D(PATHS[n])), css = (c) => "#" + c.toString(16).padStart(6, "0");
/** o: { point: a tail that ends at (x, y) with the disc above it, tip: fixed [x, y] for a displaced disc, dim, ring } */
export function seal(c, k, x, y, r, o) {
  const F = FAC[k]; if (!F) return; o = o || {}; const cy = o.point ? y - r * 1.55 : y; c.save(); if (o.dim) c.globalAlpha *= 0.38; c.lineJoin = c.lineCap = "round";
  const tip = o.tip || (o.point ? [x, y] : null);
  const angle = tip ? Math.atan2(tip[1] - cy, tip[0] - x) : 0;
  const shape = (q) => {
    c.beginPath();
    if (!tip) { c.arc(x, cy, q, 0, 7); return; }
    const inset = (r - q) * 1.4;
    c.arc(x, cy, q, angle + 0.62, angle - 0.62);
    c.lineTo(tip[0] - Math.cos(angle) * inset, tip[1] - Math.sin(angle) * inset);
    c.closePath();
  };
  shape(r); c.fillStyle = "#1b1410"; c.fill(); shape(r * 0.93); c.fillStyle = o.ring || "#e8c26a"; c.fill(); shape(r * 0.8); c.fillStyle = css(F.c); c.fill();
  c.translate(x, cy); const s = r * 1.12 / 24; c.scale(s, s); c.translate(-12, -12); c.strokeStyle = "#fff6df"; c.lineWidth = r < 12 ? 2.7 : 2.3; c.stroke(pen(F.icon)); c.restore();
}
