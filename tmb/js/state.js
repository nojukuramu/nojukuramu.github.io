/* state.js — the one shared object, and the bus everything talks over. Shape lifted from Hacks (hacks/js/state.js). */
export const S = {
  mode: "title",                 // title | scene | play
  paused: false, time: 0, slow: 1,
  me: null, bodies: [], foes: [], folk: [], things: [], friends: new Map(),
  cam: { x: 0, y: 2, z: 0, yaw: 0, pitch: 0 }, view: { yaw: 0, pitch: -0.12 }, aim: { x: 0, y: 0, z: 0, body: null },
  net: { role: "solo" }
};
const map = new Map();
export function on(name, fn) { let l = map.get(name); if (!l) map.set(name, (l = [])); l.push(fn); return () => { const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); }; }
export function emit(name, ...a) { const l = map.get(name); if (l) for (const fn of l.slice()) { try { fn(...a); } catch (e) { console.error("[tmb] " + name, e); } } }

/* One heavy thing to a frame. A house, a person, a camp, a clump of herbs: each part of the game used to keep to one at a time and thought that was enough, and then five of them
 * had theirs in the same frame. So whoever has something to build that can wait asks here. One is let through, and after it nobody for twice as long as it took; and whoever went last
 * stands back while another is waiting. S.hurry: behind the curtain (main.js, rehearse), where nobody waits. */
let taken = false, last = "", rest = 0, waiting = new Set(), before = new Set();
/** Do fn now if it may be done now. True if it was; if not, ask again next frame. */
export function turn(who, fn) {
  if (S.hurry) { fn(); return true; } const t = performance.now(); if (taken || t < rest || who === last && before.size) { waiting.add(who); return false; }
  taken = true; last = who; try { fn(); } finally { rest = performance.now(); rest += Math.min(250, (rest - t) * 2); } return true;
}
/** Called as each step begins. */
export function newFrame() { taken = false; before = waiting; before.delete(last); waiting = new Set(); }
