/* flesh.js — js/anim, in this game: where the clock, the eye, the ground and the settings are, and bones for those who have none.
 *
 * js/anim is the whole of the animation of bodies and knows nothing of this place (js/anim/README.md): anatomy.js what they are, react.js what they do about what is done to them,
 * ragdoll.js how they fall. pose.js, beasts.js and gaits.js make the movements, and every one of them ends here. */
import { S } from "./state.js"; import { Q, PHONE } from "./gfx.js"; import { save } from "./save.js"; import * as swarm from "./swarm.js"; import * as react from "./anim/react.js"; import { SIZE } from "./anim/hold.js";
const MOST = [5, 8, 12, 16], STEPS = [3, 4, 4, 5], dial = () => Q.folk ?? 2;
Object.assign(react.ENV, { now: () => S.time, eye: S.cam, always: () => S.mode !== "play", ragdoll: () => save.settings.ragdoll !== false, most: () => Math.max(2, Math.round(MOST[dial()] * (PHONE ? 0.6 : 1))), steps: () => STEPS[dial()], feet: () => (PHONE ? 14 : 24), girth: (F) => (F.model ? swarm.girth(F.model) : null) });
SIZE.of = (F) => (F.fit ? F.fit[13][1] : 1);
export const run = react.run, poise = react.poise, clutch = react.clutch, hold = react.hold, drop = react.drop, bodyOf = react.bodyOf, fallen = react.fallen, lies = react.lies, drawn = react.drawn, falls = react.ENV.ragdoll;
/** Do its own feet find the ground? Then nobody else need put them on it. */
export const walks = (F) => !!(F.flesh && (F.flesh.feet && F.flesh.feet.w > 0.05 || F.flesh.stair && F.flesh.stair.w > 0.05));
/** How steep the way it is going is, up or down: metres for every metre, as its feet have found it. */
export const grade = (F) => (F.flesh && F.flesh.feet ? F.flesh.feet.grade * F.flesh.feet.w : 0);
export const setWorld = (w) => react.setWorld({ height: w.height, ray: (x0, y0, z0, x1, y1, z1, t) => w.trace(x0, y0, z0, x1, y1, z1, 0, 0, 0, t) });
/** A flock has no bones, only rows (swarm.js). One that is hit or killed is lent some, for as long as it needs them. */
export function flock(F, st, dt) { const q = swarm.embody(F, !!(F.body && fallen(F.body))); if (!q) return false; q.hitA = F.hitA; q.hitP = F.hitP; q.hitY = F.hitY; if (q.fresh) { q.fresh = false; q.hitN = 0; } else q.hitN = F.hitN; if (bodyOf(q) && !q.flesh) { react.begin(q); q.hitN = F.hitN || 1; } q.on = run(q, st, dt); return q.on; }
