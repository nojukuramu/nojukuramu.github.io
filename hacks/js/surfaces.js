/* surfaces.js — what a thing is made of, to the ear and to the touch of a bullet.
 *
 * map.js knows a brush's kind and ART.md says what each kind is; this is the one
 * place that turns that into a sound, for feet and for rounds alike, so a plank
 * crate never rings and a steel deck never thuds. Pure: no DOM, no audio. */

import { deckAt } from "./structures.js";
import { waterAt } from "./map.js";

const PLAIN = { floor: "stone", wall: "stone", block: "stone", core: "stone", slope: "stone", bank: "stone", ride: "stone", trim: "stone", crate: "wood", surf: "metal", halo: "glass", pad: "metal", kite: "grating" };
/** "stone", "wood", "metal", "grating", "glass" or "water", at a point on a brush of that kind. ny: which way the face looks. */
export function surfaceAt(kind, x, y, z, ny, b) {
  if (waterAt(x, y, z) > 0.05) return "water";
  if (kind === "shaft") return b && b.max[1] < 9 ? "grating" : "stone";       // the short wall is the lift's cage, the tall one brick
  if (kind === "bridge" || kind === "canopy") {
    if (ny < 0.5) return "metal";                                             // its beams and its ribbed underside
    const d = deckAt(kind, x, z);
    return d === "grating" ? "grating" : d === "tread" ? "metal" : "stone";
  }
  return PLAIN[kind] || "stone";
}
