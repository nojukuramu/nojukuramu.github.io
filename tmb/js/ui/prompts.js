/* prompts.js — what to press, drawn as the thing it is pressed on.
 *
 * Whoever is holding the game changes hands: keys and a mouse, a pad, two thumbs. input.js notices which was used last
 * (device()), and everything that names an action asks here for its picture: the player's own key in a keycap, a mouse with the
 * right button lit, the pad's button as the pad prints it, or the very button that is on the glass. Bindings are read each time,
 * so a rebound key is right at once. */
import { TOUCH, PADNAME, codeName, padOf } from "../controls.js"; import { save } from "../save.js"; import { device } from "../device.js"; import { icon } from "./icons.js"; import { esc } from "../util.js";

const mouse = (k) => `<svg class="pmouse" viewBox="0 0 24 30" aria-hidden="true"><rect x="3" y="1.5" width="18" height="27" rx="9" fill="#efe3c4" stroke="#2a1a10" stroke-width="1.6"/>${k === "Mouse0" ? '<path d="M12 1.5a9 9 0 0 0-9 9V13h9z" fill="#c8402c"/>' : k === "Mouse2" ? '<path d="M12 1.5a9 9 0 0 1 9 9V13h-9z" fill="#c8402c"/>' : ""}<path d="M3 13h18M12 1.5V13" stroke="#2a1a10" stroke-width="1.3" fill="none"/><rect x="10.3" y="4.500" width="3.400" height="6" rx="1.700" fill="${/Wheel|Mouse1/.test(k) ? "#c8402c" : "#2a1a10"}"/>${k === "WheelUp" ? '<path d="M9 21l3-3 3 3" stroke="#c8402c" stroke-width="2" fill="none"/>' : k === "WheelDown" ? '<path d="M9 18l3 3 3-3" stroke="#c8402c" stroke-width="2" fill="none"/>' : k === "move" ? '<path d="M7 21h10M9 19l-2 2 2 2M15 19l2 2-2 2" stroke="#c8402c" stroke-width="1.600" fill="none"/>' : ""}</svg>`;
const cap = (c) => (/^Mouse[012]$|^Wheel/.test(c) ? mouse(c) : `<kbd>${esc(codeName(c))}</kbd>`), bound = (a) => { const b = save.settings.binds[a] || []; return b[0] || b[1] || ""; };
const thumb = (cls, inner) => `<span class="ptouch ${cls}">${inner}</span>`, STICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="12" cy="12" r="4.600" fill="currentColor"/><path d="M12 .6v3M12 20.400v3M.6 12h3M20.400 12h3" stroke="currentColor" stroke-width="1.6"/></svg>', DRAG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 13V6.500a1.500 1.500 0 0 1 3 0V11l5 1c1.500.300 2 1.200 1.800 2.600L17 20h-6l-4-5c-.800-1.200.300-2.200 1-2zM3 4h4M3 4l1.500-1.500M3 4l1.500 1.500M15 4h6M21 4l-1.500-1.500M21 4l-1.500 1.500" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const WHEEL = '<svg class="pwheel" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 2.500"/><path d="M12 13V4M8.500 7L12 3.500 15.500 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
/** One action, as something to press. `move` and `look` are asked for as well as the actions in controls.js. */
export function glyph(a) {
  if (a === "wheel" || a === "wheelm") return glyph(a === "wheel" ? "cast" : "fire") + WHEEL; // held, and pulled towards one
  const d = device(); if (a === "parry" && (d === "touch" || d === "pad" && padOf(save.settings.pad, a) == null)) a = "aim"; // a tap of the button that launches is a parry
  if (d === "touch") { if (a === "move") return thumb("", STICK); if (a === "look") return thumb("", DRAG); const m = /^m([1-9])$/.exec(a); if (m) return thumb("slot", m[1]); const b = TOUCH.find((q) => q.id === a); return thumb("t-" + a, icon({ use: "hand", book: "book", bag: "bag", map: "map" }[a] || (b && b.icon) || "hand")); }
  if (d === "pad") { if (a === "move") return '<span class="ppad">L</span>'; if (a === "look") return '<span class="ppad">R</span>'; const i = padOf(save.settings.pad, a); if (i != null) return `<span class="ppad p${i}">${PADNAME[i]}</span>`; if (/^m[1-9]$/.test(a)) return glyph("gear"); }
  if (a === "move") return `<span class="wasd">${["forward", "left", "back", "right"].map((k) => cap(bound(k))).join("")}</span>`; if (a === "look") return mouse("move");
  const c = bound(a); return c ? cap(c) : `<kbd class="none">not set</kbd>`;
}
/** <k>jump</k> in any line of text becomes that. */
export const keys = (t) => String(t).replace(/<k>(\w+)<\/k>/g, (_, a) => glyph(a));
