/* focus.js — a wand and a staff: things that hold scripts, so that one hand can say more than one of them. Pure.
 *
 * There used to be a belt of six, and the six were everything: a sword, a tether, four pages. Now there are two hands and no belt. What a hand can say is what is in it, and a wand has
 * room for three and a staff for six. Each has one that is chosen; the hand's trigger, tapped, says that one. Held down, the trigger opens a wheel of the rest, and the one it is let go on is said at once, and is the chosen one from then on
 * (wheel.js). Nothing waits while it is open.
 *
 * What is in them is kept on the thing itself, `load`, with `at` for which: so a wand put in the bag is still loaded, and handed to a friend's eyes it is only colours (`lit`). */
import { SIGILS } from "./magic/signs.js";

export const ROOM = { wand: 3, staff: 6 };
export const room = (i) => (i && ROOM[i.k]) || 0;
/** Its places, as many as it has, empty ones null. The array is the thing's own. */
export function loadOf(i) { const n = room(i); if (!n) return []; if (!Array.isArray(i.load) || i.load.length !== n) i.load = Array.from({ length: n }, (_, k) => (i.load && i.load[k]) || null); return i.load; }
export const loaded = (i) => (room(i) ? loadOf(i).filter(Boolean) : []);
/** Which place is chosen: the one asked for, or the first with anything in it; -1 when there is nothing. */
export function atOf(i) { const l = loadOf(i), k = i && i.at | 0; return l[k] ? k : l.findIndex(Boolean); }
export const chosen = (i) => { const k = room(i) ? atOf(i) : -1; return k < 0 ? null : i.load[k]; };
/** The next one along that is not empty. */
export function along(i, d) { const l = loadOf(i), n = l.length; let k = atOf(i); if (k < 0) return -1; do k = (k + d + n) % n; while (!l[k]); return k; }
export const free = (i) => (room(i) ? loadOf(i).indexOf(null) : -1);
/** Everything taken out of it. */
export function unload(i) { const l = loaded(i); if (l.length) i.load.fill(null); return l; }
/** The colour of what a page is about. */
export const hueOf = (page) => { const m = page && Array.isArray(page.marks) && page.marks.find((q) => q.k === "sig" && SIGILS[q.id]); return m ? parseInt(SIGILS[m.id].color.slice(1), 16) : 0xf0dcae; };

/* The wheel: n places round a middle, the first straight up. Which one (x, y) is towards, y down, or -1 inside `dead`. */
export function wedge(x, y, n, dead) { if (Math.hypot(x, y) < dead || !n) return -1; const a = Math.atan2(x, -y), t = Math.PI * 2 / n; return ((Math.round(a / t) % n) + n) % n; }
export const spoke = (k, n) => { const a = k / n * Math.PI * 2; return [Math.sin(a), -Math.cos(a)]; };
