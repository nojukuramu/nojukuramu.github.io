/* railcine.js — the film you are in when you sit down on a train.
 *
 * A director with a list of shots, each a place for the lens that knows how to move. It asks what is coming down the line in
 * the next few seconds (the timetable is exact, so it can know), throws out what does not suit it, tries each of the rest
 * against the land and the walls at three moments of its life, and cuts to the first that is clear. Nothing repeats
 * close together. It writes only the camera; where the ride goes is rail.js's.
 *
 * ctx, from rail.js: { cam, T, tr, v, dir, seat: { car, x, y, z, yaw, first, roof }, at(sec) -> metres along then,
 *   car(i, x, y, z) -> a point in a carriage now, line(s, lat, up) -> a point by the line, W, still } */
import { S } from "../state.js"; import { height, chunkAt } from "./terrain.js"; import { surface, places, WORLD_TREE } from "./geo.js"; import { along, works, loop, stations, TRACKS } from "./railroute.js"; import { newTrace } from "./brush.js"; import { TREES } from "./tiles.js"; import { viewFar } from "../gfx.js"; import { FLOOR, ROOF, LEN } from "./railcars.js"; import { clamp, lerp, smooth } from "../util.js";

const TR = newTrace(), wrap = (s) => ((s % loop.len) + loop.len) % loop.len, F = {};
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)], ease = (u) => u * u * (3 - 2 * u);
const kindAt = (s) => along(loop, s, F).kind;
/** How the line is carried `d` metres either side of here: the work itself, or null. */
export function workNear(s, ahead, dir, kind) { for (const w of works) { if (w.line !== loop || w.kind !== kind) continue; const a = w.a * loop.ds, b = w.b * loop.ds, near = dir > 0 ? a : b, d = wrap((near - s) * dir); if (d < ahead) return { w, a, b, near, far: dir > 0 ? b : a, d, in: false }; const m = (a + b) / 2, off = Math.abs(((s - m + loop.len * 1.5) % loop.len) - loop.len / 2); if (off < (b - a) / 2) return { w, a, b, near, far: dir > 0 ? b : a, d: 0, in: true }; } return null; }

/* Every shot: when it may be had (a weight, 0 for not now), how long, and a maker: make(ctx, q) gives (u, t) => [from, at, fov], u 0..1 */
const SHOTS = {
  // ---- inside
  window: { in: 1, w: (c) => (c.seat.first ? 3 : 0), secs: 8, make: (c) => { const q = c.seat, e = Math.sign(q.x), f = q.yaw ? 1 : -1, k = c.still ? 0 : 0.35; return (u) => [c.car(q.car, -0.32 * e, FLOOR + 1.42, q.z - f * 0.15 + k * (u - 0.5)), c.car(q.car, 1.5 * e, FLOOR + 1.12, q.z + f * 0.75), 52]; } },
  profile: { in: 1, w: (c) => (c.seat.first ? 2 : 0), secs: 7, make: (c) => { const q = c.seat, e = Math.sign(q.x), f = q.yaw ? 1 : -1; return (u) => [c.car(q.car, (0.5 + 0.1 * u) * e, FLOOR + 1.28, q.z + f * 1.32), c.car(q.car, 1.06 * e, FLOOR + 1.1, q.z), 46]; } },
  glass: { w: (c) => (c.seat.first && c.seat.x > 0 && !c.dark ? 2.4 : 0), secs: 7, make: (c) => { const q = c.seat, f = q.yaw ? 1 : -1; return (u) => [c.car(q.car, 2.2, FLOOR + 1.35, q.z + f * (1.5 - 0.8 * u)), c.car(q.car, 0.9, FLOOR + 1.12, q.z), 42]; } },
  aisle: { in: 1, w: () => 1.5, secs: 7, make: (c) => (u) => [c.car(c.seat.first ? c.seat.car : 1, 0.12, FLOOR + 1.7, 5.0 - 1.6 * u), c.car(c.seat.first ? c.seat.car : 1, -0.05, FLOOR + 1.15, -5), 58] },
  lamp: { in: 1, w: (c) => (c.night || c.dark ? 1.6 : 0.5), secs: 6, make: (c) => (u) => [c.car(c.seat.first ? c.seat.car : 1, -0.5, FLOOR + 1.15, 2.2 - 0.5 * u), c.car(c.seat.first ? c.seat.car : 1, 0.1, 3.35, 0), 50] },
  cab: { in: 1, w: () => 1.7, secs: 7.5, make: (c) => (u) => [c.car(0, 1.0 - 0.1 * u, 3.04, 4.1 - 0.5 * u), c.car(0, 0.75, 2.6, -6), 60] },
  // ---- on it
  nose: { in: 1, w: (c) => (c.dark ? 3 : 1), secs: 7, make: (c) => (u) => [c.car(0, 1.75, 3.2, -1.2 - 0.6 * u), c.car(0, 0.6, 2.2, -14), 62] },
  sigil: { w: (c) => (c.dark ? 0.6 : 1.5), secs: 6, make: (c) => (u) => [c.car(0, 2.15 - 0.3 * u, 1.5 + 0.3 * u, -8.2), c.car(0, 0, 2.05, -4.2), 48] },
  wheels: { w: () => 1.6, secs: 5.5, make: (c) => (u) => [c.car(0, 2.15, 0.75 + 0.12 * u, 3.4 - 4.8 * u), c.car(0, 0.9, 0.85, -1.4 - 1.5 * u), 55] },
  roofline: { w: (c) => (c.dark ? 0 : c.low > 0.3 || c.seat.roof ? 2.6 : 1.3), secs: 7.5, make: (c) => (u) => [c.car(3, 0.5, ROOF + 1.5 + 0.6 * u, -1 - 1.5 * u), c.car(0, 0, ROOF - 0.2, 0), 50] },
  // ---- beside it, going with it
  beside: { w: (c) => (c.dark ? 0 : 2), secs: 8, make: (c) => { const a = c.v > 12 ? -26 : -14, b = 12; return (u) => { const s = c.at(0) + c.dir * lerp(a, b, u); return [c.line(s, (TRACKS + 5.2) * c.dir, 2.1 + 0.8 * u), c.line(c.at(0) + c.dir * lerp(a + 16, b + 4, u), TRACKS * c.dir, 1.9), 56]; }; } },
  drone: { w: (c) => (c.dark ? 0 : 1.9), secs: 9, make: (c, q) => { const a0 = Math.random() * 6.28, w = (Math.random() < 0.5 ? -1 : 1) * (c.still ? 0 : 0.75), R = 30 + Math.random() * 14; return (u) => { const p = c.line(c.at(0), TRACKS * c.dir, 0), a = a0 + w * u; return [[p[0] + Math.cos(a) * R, p[1] + 19 + 7 * u, p[2] + Math.sin(a) * R], [p[0], p[1] + 1.5, p[2]], 48]; }; } },
  crane: { w: (c) => (workNear(c.s, 60, c.dir, 1) && !c.dark ? 4 : 0), secs: 9, make: (c) => { const e = Math.random() < 0.5 ? 1 : -1; return (u) => { const s = c.at(0) + c.dir * lerp(34, -10, u); return [c.line(s, 27 * e, lerp(-9, 13, u)), c.line(c.at(0) + c.dir * 4, 0, 0.5), 52]; }; } },
  // ---- standing somewhere, and it goes by
  whip: { w: (c) => (c.dark || c.v < 12 ? 0 : 2), secs: 6, make: (c, d) => { const s = c.at(d * 0.56) + c.dir * 24, p = c.line(s, (TRACKS + 2.7) * c.dir, 1.05); return (u, t) => { const k = smooth(0.5, 0.66, u); return [p, mix(c.car(0, 0, 1.9, -4), c.car(3, 0, 1.8, 2), k), lerp(38, 58, k)]; }; } },
  hill: { w: (c) => (c.dark ? 0 : 2.4), secs: 8.5, make: (c, d) => { const e = Math.random() < 0.5 ? 1 : -1, R = lerp(70, Math.min(165, viewFar() * 0.35), Math.random()), s = c.at(d * 0.55), p = c.line(s, R * e, 0); p[1] = Math.max(surface(p[0], p[2]) + 5 + R * 0.05, c.line(s, 0, 0)[1] + 4); return (u) => { const o = [p[0], p[1] + 2.5 * u, p[2]], m = c.line(c.at(0), TRACKS * c.dir, 2); return [o, m, lerp(34, 27, u)]; }; } },
  under: { w: (c) => { const q = workNear(c.s, 150, c.dir, 1); return q && !q.in && q.b - q.a > 50 && q.d > c.v * 1.5 ? 5 : 0; }, secs: 7.5, make: (c) => { const q = workNear(c.s, 150, c.dir, 1), s = lerp(q.near, q.far, 0.45), e = Math.random() < 0.5 ? 1 : -1, p = c.line(s, 19 * e, 0), y = Math.max(surface(p[0], p[2]), 0) + 1.7; p[1] = y; const g = c.line(s, 0, 1); return (u) => [[p[0], p[1] + 0.8 * u, p[2]], mix(c.car(0, 0, 1, 0), g, 0.35), 60]; } },
  into: { w: (c) => { const q = workNear(c.s, 170, c.dir, 2); return q && !q.in && q.d > c.v * 2.2 ? 6 : 0; }, secs: 6.5, make: (c) => { const q = workNear(c.s, 170, c.dir, 2), p = c.line(q.near - c.dir * 34, (TRACKS + 2.6) * c.dir, 2.3), m = c.line(q.near, 0, 4.2); return (u) => [p, mix(c.car(0, 0, 2, 0), m, smooth(0.15, 0.75, u)), 54]; } },
  out: { w: (c) => { const q = workNear(c.s, 5, c.dir, 2); return q && q.in && wrap((q.far - c.s) * c.dir) < c.v * 4 && wrap((q.far - c.s) * c.dir) > c.v * 1.2 ? 9 : 0; }, secs: 7, make: (c) => { const q = workNear(c.s, 5, c.dir, 2), p = c.line(q.far + c.dir * 46, (TRACKS + 2.8) * c.dir, 1.7), m = c.line(q.far, 0, 3); return (u) => [p, mix(m, c.car(1, 0, 2, 0), smooth(0.4, 0.8, u)), lerp(40, 56, u)]; } },
  arrive: { w: (c) => (!c.stop && c.left < 15 && c.left > 5 ? 12 : 0), secs: 13, make: (c) => { const st = c.next, k = c.dir, z = 27 * k, x = 7.2 * (c.dir * st.side > 0 ? 1 : -1) * st.side; return (u) => [c.line(st.s + z * 0.9, x > 0 ? Math.min(x, 7) : Math.max(x, -6.4), 2.75), c.line(c.at(0) + c.dir * 16, TRACKS * c.dir, 2), 50]; } },
  stand: { w: (c) => (c.stop && c.left > 6 ? 5 : 0), secs: 8, make: (c) => { const st = c.st, e = c.dir * st.side > 0 ? 1 : -1, side = c.dir; return (u) => [c.line(st.s + c.dir * lerp(-24, -16, u), 6.6 * side, 2.7), c.line(st.s + c.dir * 14, 3.2 * side, 2.2), 54]; } },
  tree: { w: (c) => { const p = c.line(c.s, 0, 0), d = Math.hypot(WORLD_TREE.x - p[0], WORLD_TREE.z - p[2]); return c.dark || viewFar() < 800 || d > 2600 ? 0 : 3; }, secs: 9, make: (c) => { return (u) => { const p = c.line(c.at(0), TRACKS * c.dir, 2), dx = WORLD_TREE.x - p[0], dz = WORLD_TREE.z - p[2], l = Math.hypot(dx, dz), R = 24 + 5 * u; return [[p[0] - dx / l * R, p[1] + 3.5 + 2.5 * u, p[2] - dz / l * R], [p[0] + dx * 0.3, p[1] + 9, p[2] + dz * 0.3], 50]; }; } }
};
const RIDES = new Set(["sigil", "wheels", "roofline", "glass"]), CALM = new Set(["window", "profile", "aisle", "hill", "cab", "stand", "arrive"]);

let shot = null, recent = [], n = 0;
export const now = () => shot && shot.k;
export const stop = () => { shot = null; recent = []; n = 0; };
/** Is this point in among the leaves of a tree? */
function leaves(x, y, z) { for (let i = -1; i <= 1; i += 1) for (let j = -1; j <= 1; j += 1) { if (i && j) continue; const c = chunkAt(x + i * 9, z + j * 9); if (c && c.flora) for (const f of c.flora) if (TREES.has(f[0]) && Math.abs(f[1] - x) < 5.5 * f[3] && Math.abs(f[2] - z) < 5.5 * f[3] && y < f[6] + 13 * f[3] && y > f[6] + 1.5 * f[3]) return true; } return false; }
/* Three moments of a shot used to be looked at, and a lens the width of a finger: a house between two of them was flown through, and one beside it filled the glass. Now seven, an elbow's room, and the way between. */
function room(c, p, was) { const q = was || p; c.W.trace(q[0], q[1], q[2], p[0], p[1] + 0.001, p[2], 0.45, 0.45, 0.45, TR); return !TR.startsolid && TR.fraction >= 1 || !!(TR.brush && TR.brush.rail); }
/** Can the lens be there, and see it from there? */
function clear(c, k, f) {
  const inside = SHOTS[k].in; let was = null; for (const u of [0.02, 0.18, 0.34, 0.5, 0.66, 0.82, 0.98]) { const keep = c.ahead; c.ahead = u * SHOTS[k].secs; const [p, l] = f(u); c.ahead = keep; if (inside) continue; const g = height(p[0], p[2]); if (p[1] < Math.max(g, -0.4) + 0.7) return false;
    const rides = RIDES.has(k); if (rides) continue; if (!room(c, p, was)) return false; was = p; if (leaves(...p)) return false; const dx = l[0] - p[0], dy = l[1] - p[1], dz = l[2] - p[2], d = Math.hypot(dx, dy, dz), end = clamp(1 - 4 / d, 0, 1); if (u === 0.5) for (const q of [6, 13, 22, 34]) if (q < d - 8 && leaves(p[0] + dx * q / d, p[1] + dy * q / d, p[2] + dz * q / d)) return false; for (let i = 1; i < 9; i++) { const t = end * i / 9; if (p[1] + dy * t < height(p[0] + dx * t, p[2] + dz * t) + 0.3) return false; }
    c.W.trace(p[0], p[1], p[2], p[0] + dx * end, p[1] + dy * end, p[2] + dz * end, 0.12, 0.12, 0.12, TR); if (TR.startsolid || TR.fraction < 0.93 && !(TR.brush && TR.brush.rail)) return false; } return true;
}
function choose(c) {
  c.dark = kindAt(c.s) === 2 || (() => { const q = workNear(c.s, c.v * 5, c.dir, 2); return !!q; })(); c.night = S.clock < 5.6 || S.clock > 19.6; c.low = Math.max(0, 1 - Math.abs(S.clock - 18.3) / 1.6, 1 - Math.abs(S.clock - 6.6) / 1.2);
  const l = []; for (const k in SHOTS) { if (recent.includes(k) || c.still && !CALM.has(k)) continue; let w = SHOTS[k].w(c); if (SHOTS[k].in && !SHOTS[k].w(c)) continue; if (w <= 0) continue; if (k === "nose" && !c.dark) w *= 0.8; if (!!SHOTS[k].in === (n % 3 === 0)) w *= 1.8; l.push([w * (0.35 + Math.random()), k]); } l.sort((a, b) => b[0] - a[0]);
  for (const [, k] of l) { const D = SHOTS[k].secs * (c.still ? 1.4 : 0.9 + Math.random() * 0.2), f = SHOTS[k].make(c, D); if (clear(c, k, f)) return { k, f, t: 0, D }; }
  const k = c.seat.first ? "window" : "roofline"; return { k, f: SHOTS[k].make(c, 7), t: 0, D: 7 };
}
/** One frame of it. */
export function frame(c, dt) {
  if (!shot || (shot.t += dt) > shot.D || shot.k === "stand" && !c.stop) { shot = choose(c); recent.push(shot.k); if (recent.length > 5) recent.shift(); n++; }
  const u = clamp(shot.t / shot.D, 0, 1), [p, l, fov] = shot.f(c.still && !["whip", "arrive"].includes(shot.k) ? 0.5 : lerp(u, ease(u), 0.6), shot.t), out = !SHOTS[shot.k].in; if (out) { const g = Math.max(height(p[0], p[2]), -0.2) + 0.55; if (p[1] < g) p[1] = g; if (c.W && !RIDES.has(shot.k) && shot.t > 0.5) { c.W.trace(p[0], p[1], p[2], p[0], p[1] + 0.001, p[2], 0.12, 0.12, 0.12, TR); if (TR.startsolid && !(TR.brush && TR.brush.rail)) shot.t = 1e9; /* the train did not go as was reckoned: another shot, and not the inside of a barn */ } }
  const C = c.cam; C.position.set(p[0], p[1], p[2]); C.up.set(0, 1, 0); if (C.fov !== fov) { C.fov = fov; C.updateProjectionMatrix(); } C.lookAt(l[0], l[1], l[2]); const dx = l[0] - p[0], dy = l[1] - p[1], dz = l[2] - p[2]; Object.assign(S.cam, { x: p[0], y: p[1], z: p[2], yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)), dist: 9 }); return shot.k;
}
/** Break off whatever is on, and choose again. */
export const cut = () => { if (shot) shot.t = 1e9; };
void places; void stations; void LEN;
