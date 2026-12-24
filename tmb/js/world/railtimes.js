/* railtimes.js — the timetable. Where every train is, is a question about the clock and nothing else, so two people who share
 * a day share the trains, and a train nobody is near costs nothing. Five each way round, all day and all night. Pure. */
import { loop, stations } from "./railroute.js";
export const FAST = 25, GATHER = 0.55, WAIT = 32, EACH = 5;   // metres a second, how briskly it gets there, how long it stands at a platform
const plan = {}; let lap = 0;
function lay(dir) {
  const l = stations.map((st) => ({ st, u: dir > 0 ? st.s : (loop.len - st.s) % loop.len })).sort((a, b) => a.u - b.u); let t = 0;
  l.forEach((q, i) => { const n = l[(i + 1) % l.length]; q.go = n.u - q.u + (i === l.length - 1 ? loop.len : 0); q.ramp = FAST / GATHER; q.run = q.go / FAST + q.ramp; q.t = t; t += WAIT + q.run; }); lap = t; return l;
}
export function begin() { if (!lap && loop.n) { plan[1] = lay(1); plan[-1] = lay(-1); } return lap; }
/** Seconds all the way round. */
export const lapOf = () => lap;
/** Every train there is: { id, dir, n }. */
export const TRAINS = []; for (const dir of [1, -1]) for (let n = 0; n < EACH; n++) TRAINS.push({ id: TRAINS.length, dir, n });
/** Where a train is at time T, into o: { s metres along the loop, v speed the way it goes, stop station index it stands at or -1, next, left seconds to the next stop (or to leaving), gone since it left }. */
export function where(tr, T, o) {
  const l = plan[tr.dir], t = (((T + tr.n * lap / EACH + (tr.dir < 0 ? lap / EACH / 2 : 0)) % lap) + lap) % lap; let i = l.length - 1; while (i > 0 && l[i].t > t) i--; const q = l[i], n = l[(i + 1) % l.length], e = t - q.t; let u = q.u, v = 0; o.at = q.st; o.next = n.st; o.gone = e - WAIT;
  if (e < WAIT) { o.stop = true; o.left = WAIT - e; } else { const x = e - WAIT, r = q.ramp, y = q.run - x; o.stop = false; o.left = y; if (x < r) { u += GATHER * x * x / 2; v = GATHER * x; } else if (y < r) { u += q.go - GATHER * y * y / 2; v = GATHER * y; } else { u += GATHER * r * r / 2 + FAST * (x - r); v = FAST; } }
  o.v = v; o.s = tr.dir > 0 ? u % loop.len : ((loop.len - u) % loop.len + loop.len) % loop.len; return o;
}
/** The next trains to call at a station: [{ dir, wait seconds, to the station after }], soonest first. A train standing there is 0. */
export function calls(st, T) { const o = []; for (const tr of TRAINS) { const l = plan[tr.dir], i = l.findIndex((q) => q.st === st), t = (((T + tr.n * lap / EACH + (tr.dir < 0 ? lap / EACH / 2 : 0)) % lap) + lap) % lap; let w = ((l[i].t - t) % lap + lap) % lap; if (w > lap - WAIT) w = 0; o.push({ dir: tr.dir, wait: w, to: l[(i + 1) % l.length].st, id: tr.id }); } return o.sort((a, b) => a.wait - b.wait); }
