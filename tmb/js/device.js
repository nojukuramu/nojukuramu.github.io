/* device.js — what the game is being held by: "keys", "pad" or "touch". Whatever was used last wins, and "device" goes out on the
 * bus when it changes, so that every prompt can be drawn again for the hands that are there now. */
import { emit } from "./state.js";
let now = matchMedia("(pointer: coarse)").matches ? "touch" : "keys", at = 0;
export const device = () => now;
export function hand(d) { if (d === "touch") at = performance.now(); else if (d === "keys" && performance.now() - at < 900) return; if (d === now) return; now = d; emit("device", d); } // a finger is followed by a make-believe mouse: that is not a mouse
addEventListener("pointerdown", (e) => hand(e.pointerType === "mouse" ? "keys" : "touch"), { capture: true, passive: true });
addEventListener("keydown", (e) => { if (e.code && !(e.target && e.target.tagName === "INPUT")) hand("keys"); }, { capture: true, passive: true });
let far = 0; addEventListener("pointermove", (e) => { if (e.pointerType !== "mouse" || now === "keys") return; far += Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0); if (far > 60) { far = 0; hand("keys"); } }, { capture: true, passive: true });
