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
