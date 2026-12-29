/* target.js — who a blow is meant for.
 *
 * Whoever you are looking at with Hold a target (camera.js), always, and nobody else. With nobody held it is chosen for you out of those in reach, and what goes first is yours to say (Settings, Fighting):
 *   near    whoever is nearest, and rather in front of you than behind
 *   low     whoever has least health left
 *   share   whoever has least of their own health left, so that a boss at death's door comes before a rat that has not been touched
 *   look    nobody but whoever is in the middle of the picture
 * It was once written into the sword (hero.js, meant) and again into the eye (camera.js, nearest), and the two did not agree. Both ask here. */
import { S } from "./state.js"; import { save } from "./save.js"; import { wrapA } from "./util.js";

export const ORDER = [["near", "Nearest"], ["low", "Lowest health"], ["share", "Lowest %"], ["look", "Where I look"]];
export const order = () => (ORDER.some((o) => o[0] === save.settings.target) ? save.settings.target : "near");
export const fair = (b) => !!b && !b.dead && !b.ghost && b.kind !== "player" && b.kind !== "folk";
/** Let go of the last one, or never had one. Whoever was struck last is kept to, a little: a sword that changes its mind at every blow kills nobody. */
let last = null, when = -9; export const kept = () => (fair(last) && S.time - when < 2.5 ? last : null); export function keep(b) { last = b; when = S.time; }

/**
 * The best of those within `far` of you (from skin to skin), or null.
 *  cone: how far round from where you look, or go, it may be. up: how far above or below. wild: those who have not noticed you count as well.
 */
export function best(me, far, o) {
  const go = Math.hypot(me.vx || 0, me.vz || 0) > 1 ? Math.atan2(-me.vx, -me.vz) : S.view.yaw, k = order(), was = kept(), cone = o.cone, up = o.up || 3; let got = null, least = 1e9; if (k === "look") return null;
  for (const b of S.foes) {
    if (!fair(b) || b.asleep || b.hid || Math.abs(b.y - me.y) > up + (b.h > 3 ? 4 : 0)) continue; const x = b.x - me.x, z = b.z - me.z, d = Math.hypot(x, z) - b.r; if (d > far) continue;
    const t = Math.atan2(-x, -z), off = Math.min(Math.abs(wrapA(t - S.view.yaw)), Math.abs(wrapA(t - go)) + 0.25), behind = off > cone; if (behind && (b.aggro !== me || d > far * 0.6)) continue;
    let s = k === "near" ? d + off * (o.turn || 2.2) : k === "low" ? b.hp : b.hp / (b.maxHp || 1) * 100 + d * 0.05; if (k !== "near" && b.aggro !== me) s = s * 1.5 + 1; if (behind) s += 1000; /* only when there is nobody before you */ if (b === was) s -= k === "near" ? 1.2 : s * 0.12; if (b === S.aim.body) s -= k === "near" ? 1.2 : 0;
    if (s < least) { least = s; got = b; }
  }
  return got;
}
