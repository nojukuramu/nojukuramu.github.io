/* combos.js — which blow a press of the button is. Pure.
 *
 * There is one button. What it does depends on what your body is already doing, because a blow is only what you do with the speed you have: coming off a
 * dash it goes forward, off a slide it goes round low, at a sprint all of that weight goes into it, from above it comes down. Standing, it is
 * a string of six, and the sixth lets some of what is in the weapon go. Hurry the string and it keeps its swing: nothing is spent on stopping. */
/** Six for each weapon; a name in SWINGS (pose.js) for each. */
export const CHAIN = {
  sword: ["slashR", "slashL", "thrust", "slashL", "spin", "over"], greatsword: ["slashR", "slashL", "over", "slashR", "slashL", "reap"], spear: ["thrust", "slashL", "thrust", "slashR", "spin", "rush"],
  daggers: ["slashR", "slashL", "spin", "thrust", "slashL", "spin"], staff: ["cast", "cast", "slashR", "cast", "cast", "over"], axe: ["slashR", "slashL", "over", "slashR", "spin", "over"], rapier: ["thrust", "thrust", "slashL", "thrust", "slashR", "rush"], hammer: ["slashR", "slashL", "over", "reap", "slashL", "over"], glaive: ["slashR", "slashL", "spin", "slashR", "reap", "spin"],
  sickles: ["slashR", "slashL", "spin", "slashR", "spin", "spin"], sceptre: ["cast", "slashR", "slashL", "cast", "thrust", "over"], fists: ["slashR", "slashL", "thrust", "slashL", "rise", "over"]
};
/* time, dmg, reach, arc, knock: times the weapon's own. up: throws what it hits upward, m/s. trip: takes their feet. pour: how much of what is in the weapon
   goes with it. press: how to get it, for the sheet. */
export const BLOWS = {
  plain: { time: 1, dmg: 1 },
  last: { name: "Sixth", time: 1.3, dmg: 1.65, reach: 1.1, arc: 1.15, knock: 1.7, pour: 0.3, press: "Six in a row" },
  rush: { name: "Rush", k: "rush", time: 0.95, dmg: 1.35, reach: 1.35, arc: 0.7, knock: 1.4, go: 9, press: "<k>dash</k> then <k>fire</k>" },
  riposte: { name: "Riposte", k: "rush", time: 0.75, dmg: 1.5, reach: 1.25, arc: 0.8, knock: 1.2, go: 7, press: "<k>fire</k> after a parry or a dodge" },
  heavy: { name: "Breaker", k: "reap", time: 1.4, dmg: 1.45, reach: 1.15, arc: 1.3, knock: 2, mass: true, go: 4, press: "<k>fire</k> at a sprint" },
  sweep: { name: "Sweep", k: "sweep", time: 1.05, dmg: 0.9, reach: 1.15, arc: 2.4, knock: 0.6, trip: 0.85, press: "<k>fire</k> while sliding" },
  rise: { name: "Rise", k: "rise", time: 1.05, dmg: 1.05, reach: 1, arc: 0.9, knock: 0.3, up: 9, press: "<k>crouch</k> and <k>fire</k>. Hold <k>jump</k> to go up with them" },
  air: { name: "", time: 0.9, dmg: 0.95, reach: 1.1, arc: 1.2, knock: 0.5, up: 3.2, hang: true, press: "<k>fire</k> in the air" },
  plunge: { name: "Plunge", k: "plunge", time: 1, dmg: 1.35, reach: 1.2, arc: 6, knock: 1.6, up: 4, fall: true, pour: 0.2, press: "<k>crouch</k> and <k>fire</k> in the air" },
  wall: { name: "Off the wall", k: "rush", time: 0.95, dmg: 1.5, reach: 1.35, arc: 0.9, knock: 1.6, go: 13, press: "<k>fire</k> after a wall jump" }
};
/** What this press is. c: { kind, air, crouch, slide, dashed, sprint, wall, gap (somebody has just missed you), n (how many so far), airN }. */
export function choose(c) {
  const l = CHAIN[c.kind] || CHAIN.fists, as = (id, k) => ({ id, k: k || BLOWS[id].k, mv: BLOWS[id] });
  if (c.gap) return as("riposte"); if (c.air) { if (c.wall) return as("wall"); if (c.crouch || c.airN >= 3) return as("plunge"); return as("air", ["slashR", "slashL", "spin"][c.airN % 3]); }
  if (c.dashed) return as("rush"); if (c.slide) return as("sweep"); if (c.crouch) return as("rise"); if (c.sprint) return as("heavy");
  const i = c.n % 6; return as(i === 5 ? "last" : "plain", l[i]);
}
/** How much of the last swing is still in this one: 0..1, for as long as the string is not let drop. */
export const flow = (n, was) => (n > 0 ? Math.min(1, was + 0.22) : 0);
