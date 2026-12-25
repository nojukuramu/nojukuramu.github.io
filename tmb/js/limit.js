/* limit.js — what happens at the very end of a long, bad fight. Pure sums; hero.js lives them.
 *
 * NOBODY IS TOLD ABOUT THIS. It is not in the help, the hud, the books or the README, and it must stay that way: the only signs are a
 * heart that beats too hard, light coming off you, a picture a little too bright, and then Pip. If you add a readout, you have taken it away.
 *
 * Why it is allowed (MAGIC.md, laws 1 and 4): mana pays for everything, and a body is a wall with mana behind it. Near enough to death,
 * with nothing left, the wall itself can be spent. So the one magic it opens for is paid in blood, and for a while after there is no wall
 * to hold anything.
 *
 * It wants all of it at once: something great and awake, a fight that has gone on, and you losing. None of that can be stood still for:
 * well again, or away from it, and it goes.  */
import { clamp } from "./util.js";

export const LIMIT = { from: 20, to: 32, worn: 40, woe: 0.35, secs: 120, reach: 50, ask: 25, open: 20, spent: 15, again: 600, great: 40, toll: 0.003, most: 0.3, floor: 0.08, out: 1.25 };
/** How great a fight is, 0..1: by the worst thing awake in it, and by whether you have any business there. */
export function gravity(foes, me) {
  let g = 0; for (const f of foes) { if (f.dead || f.asleep || !(f.boss || f.lord) || !(f.aggro || f.target) || Math.hypot(f.x - me.x, f.z - me.z) > LIMIT.reach) continue; g = Math.max(g, clamp((Math.min(f.lvl, me.lvl + 8) - LIMIT.from) / (LIMIT.to - LIMIT.from), 0, 1)); } return g;
}
/** How badly it is going, 0..1. friends: [{ dead, hp, maxHp }]. Alone, you are the whole of the losing side. */
export function woe(me, maxMana, friends) {
  const hurt = clamp((0.6 - me.hp / me.maxHp) / 0.45, 0, 1), dry = clamp((0.4 - me.mana / maxMana) / 0.35, 0, 1), own = hurt * 0.55 + dry * 0.45; if (!friends.length) return own;
  let lost = 0; for (const f of friends) lost += f.dead ? 1 : clamp((0.5 - f.hp / Math.max(1, f.maxHp)) / 0.4, 0, 1) * 0.7; return own * 0.65 + lost / friends.length * 0.35;
}
/** One step of it. u: { v, t } how full, and how long this has gone on. */
export function fill(u, dt, g, w) {
  if (!(g > 0)) { u.t = Math.max(0, u.t - dt * 2); u.v = Math.max(0, u.v - dt / 25); return; } u.t = Math.min(600, u.t + dt);
  if (w < LIMIT.woe) u.v = Math.max(0, u.v - dt / 150); else if (u.t > LIMIT.worn) u.v = Math.min(1, u.v + dt * g * w / LIMIT.secs);
}
/** What a blow given or taken adds: only while it is going badly, and only against something great. share: of whoever's health it was. */
export const jolt = (u, g, w, share) => { if (g > 0 && w >= LIMIT.woe && u.t > LIMIT.worn) u.v = Math.min(1, u.v + g * Math.min(0.02, share * 0.08)); };
/** Health owed for mana that was not there; never the last of it. */
export const toll = (short, hp, maxHp) => Math.max(0, Math.min(hp - Math.min(hp, maxHp * LIMIT.floor), maxHp * Math.min(LIMIT.most, short * LIMIT.toll)));
/** How much of it shows: nothing at first, then more than can be ignored. */
export const shows = (me) => (!me || me.dead ? 0 : me.broken > 0 ? 1 : me.limit ? Math.pow(clamp((me.limit.v - 0.12) / 0.88, 0, 1), 1.4) : 0);
