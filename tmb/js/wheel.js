/* wheel.js — the wheel of scripts, while a hand's trigger is held: whose it is, where it is being pushed, and what letting go does.
 *
 * Hold, pull, let go: the one it is let go on is said there and then. Held a moment, or pulled away with a thumb, the trigger opens the wheel; let go in the middle and nothing is said. It used to only choose, and wanted a second
 * press to cast, which is two things to do in the middle of a fight. The one said last stays lit, and a tap says that again. The
 * world goes on, and so do your feet. A mouse pushes it and does not turn you meanwhile; a thumb pulls from where it came down; a pad has its right stick. hud.js draws it. */
import { S, emit } from "./state.js"; import { wedge, loadOf, loaded, atOf } from "./focus.js"; import * as H from "./hero.js"; import { codeName } from "./controls.js"; import { save } from "./save.js";

const HOLD = 0.17, PULL = 24, FAR = 78; /* seconds; and pixels, for a thumb to mean it and for a mouse to have gone as far as it goes */
export const wheel = { hand: null, open: false, i: -1, x: 0, y: 0, at: null, touch: false, item: null, list: [] }; let since = 0;
/* What is round it: { page, name, key } or null, one for each place. A hand has its item's; "gear" has every thing you wear that has something drawn on it, for a pad, which has no row of numbers. */
const inItem = (i) => loadOf(i).map((q) => (q ? { item: q, ref: "i:" + q.id } : null)), worn = () => H.GEAR.map((s, n) => ({ n, ref: H.refOn(s), name: H.GEAR_NAME[s], key: codeName((save.settings.binds["m" + (n + 1)] || [])[0]) })).filter((q) => q.ref);
const show = () => { if (wheel.open || !wheel.item) return; wheel.open = true; wheel.i = -1; emit("wheel", true); };
/** A trigger has gone down on something with more than one thing to say. at: where the thumb is, if it is one. False if there is nothing to choose from. */
export function press(hand, at) {
  if (!S.me || S.me.dead) return false; if (hand === "gear") { const l = worn(); if (!l.length) { emit("say", "Nothing you wear has magic in it. An inscriber can see to that."); return false; } Object.assign(wheel, { hand, open: false, i: -1, x: 0, y: 0, at: at || null, touch: !!at, item: hand, list: l }); show(); return true; }
  const i = H.inHandOf(hand); if (loaded(i).length < 2) return false; H.takeOut(hand); Object.assign(wheel, { hand, open: false, i: -1, x: 0, y: 0, at: at || null, touch: !!at, item: i, list: inItem(i) }); since = S.time; return true; }
/** Pushed: by so much (a mouse), or to there (`to`: a thumb from where it began, or a stick). */
export function push(x, y, to) {
  if (!wheel.hand) return; if (to) { wheel.x = x; wheel.y = y; if (!wheel.open && Math.hypot(x, y) > PULL) show(); } else if (wheel.open) { wheel.x += x; wheel.y += y; const l = Math.hypot(wheel.x, wheel.y); if (l > FAR) { wheel.x *= FAR / l; wheel.y *= FAR / l; } } else return;
  const l = wheel.list, k = wedge(wheel.x, wheel.y, l.length, PULL); wheel.i = k >= 0 && l[k] ? k : -1;
}
export function cancel() { if (!wheel.hand) return; const was = wheel.open; wheel.hand = wheel.item = null; wheel.open = false; if (was) emit("wheel", false); }
/** Let go. */
export function release() { const { hand, open, item, i, list } = wheel; if (!hand) return; cancel(); if (hand === "gear") { if (i >= 0) H.castGear(list[i].n); return; } if (H.inHandOf(hand) !== item) return; if (!open) H.useHand(hand); else if (i >= 0) { if (i !== atOf(item)) H.choose(item, i); H.useHand(hand); } }
/** Each tick: down says whether that trigger is still held. */
export function tick(down) { if (!wheel.hand) return; if (!S.me || S.me.dead || wheel.hand !== "gear" && H.inHandOf(wheel.hand) !== wheel.item) return cancel(); if (!down) return release(); if (!wheel.open && S.time - since > HOLD) show(); }
