/* combos.js — which blow a press of the button is. Pure.
 *
 * There is one button. What it does depends on what your body is already doing, because a blow is only what you do with the speed you have: coming off a
 * dash it goes forward, off a slide it goes round low, at a sprint all of that weight goes into it, from above it comes down. Standing, it is
 * a string of six, and the sixth lets some of what is in the weapon go. Hurry the string and it keeps its swing: nothing is spent on stopping.
 *
 * A blow is struck from the feet. Which way they are set is a word in WALK for each blow of the string, and what that word means is in FEET: a run is not carried on under a swing, it is braked, spent as
 * a step, and given back. And a string has rests in it: let a blow finish, wait a breath, and press, and what comes is not the next one but the one in HELD. */
/** Six for each weapon; a name in SWINGS (pose.js) for each. */
export const CHAIN = {
  sword: ["slashR", "slashL", "thrust", "slashL", "spin", "over"], greatsword: ["slashR", "slashL", "over", "slashR", "slashL", "reap"], spear: ["thrust", "slashL", "thrust", "slashR", "spin", "rush"],
  daggers: ["slashR", "slashL", "spin", "thrust", "slashL", "spin"], staff: ["cast", "cast", "slashR", "cast", "cast", "over"], axe: ["slashR", "slashL", "over", "slashR", "spin", "over"], rapier: ["thrust", "thrust", "slashL", "thrust", "slashR", "rush"], hammer: ["slashR", "slashL", "over", "reap", "slashL", "over"], glaive: ["slashR", "slashL", "spin", "slashR", "reap", "spin"],
  sickles: ["slashR", "slashL", "spin", "slashR", "spin", "spin"], sceptre: ["cast", "slashR", "slashL", "cast", "thrust", "over"], wand: ["cast", "flick", "cast", "flick", "flick", "cast"], pair: ["slashR", "slashL", "slashR", "spin", "slashL", "over"], fists: ["slashR", "slashL", "thrust", "slashL", "rise", "over"]
};
/** How the feet go under a blow. All times are shares of the blow (it lands at 0.42).
 *  brake: what is left of the pace you ask for while you are set. grip: how many times harder than usual the ground stops you. on: when that begins.
 *  step: metres, forward, between from and to. free: from here your pace comes back. time: times the blow's own, in the string. */
export const FEET = {
  step: { brake: 0.3, grip: 2, on: 0, step: 0.75, from: 0.1, to: 0.5, free: 0.64, time: 1 },      // a pace into it, and going on
  plant: { brake: 0, grip: 2.4, on: 0, step: 0, from: 0.08, to: 0.42, free: 0.68, time: 1 },      // stopped, and struck from there
  lunge: { brake: 0.1, grip: 2, on: 0, step: 1.35, from: 0.1, to: 0.5, free: 0.74, time: 1.15 },  // off the back foot, a long way
  turn: { brake: 0.25, grip: 1.6, on: 0, step: 1, from: 0.14, to: 0.66, free: 0.74, time: 1.05 }, // travelling, all the way round
  root: { brake: 0, grip: 3, on: 0, step: 0, from: 0.08, to: 0.4, free: 0.84, time: 1 },          // both feet, and it takes a moment to get them back
  far: { brake: 0, grip: 2, on: 0, step: 1.9, from: 0.1, to: 0.52, free: 0.82, time: 1 },         // as far as a body goes in one step
  through: { brake: 0.1, grip: 1.8, on: 0.46, step: 0, from: 0, to: 0, free: 0.76, time: 1 },     // out of a movement: all of it until the blow has landed, and then the feet catch it
  drift: { brake: 0.7, grip: 1, on: 0, step: 0, from: 0, to: 0, free: 0.6, time: 1 }              // sparks from a staff: hardly a check
};
/** Stop and go: a word for each blow in CHAIN. */
export const WALK = {
  sword: ["step", "plant", "lunge", "plant", "turn", "root"], greatsword: ["step", "plant", "root", "step", "plant", "root"], spear: ["lunge", "plant", "lunge", "step", "turn", "far"], daggers: ["step", "step", "turn", "lunge", "plant", "turn"], staff: ["drift", "drift", "step", "drift", "drift", "root"], axe: ["step", "plant", "root", "step", "turn", "root"],
  rapier: ["lunge", "step", "plant", "lunge", "plant", "far"], hammer: ["step", "plant", "root", "turn", "plant", "root"], glaive: ["step", "plant", "turn", "step", "plant", "turn"], sickles: ["step", "step", "turn", "plant", "turn", "turn"], sceptre: ["drift", "step", "plant", "drift", "lunge", "root"], wand: ["drift", "drift", "drift", "drift", "drift", "drift"], pair: ["step", "step", "plant", "turn", "step", "lunge"], fists: ["step", "step", "lunge", "plant", "plant", "root"]
};
/** How long a pace is with this in the hand. */
export const STRIDE = { greatsword: 1.15, spear: 1.1, daggers: 0.75, staff: 0.7, axe: 0.95, rapier: 1.2, hammer: 0.85, sickles: 0.8, sceptre: 0.8, wand: 0.6, pair: 0.9, fists: 0.7 };
/** Wait this long, in seconds, after a blow is over, and the next press is one of these: after one blow, after two, and so on. Press sooner and it is the string. */
export const PAUSE = 0.17, HELD = {
  sword: ["long", "cleave", "crescent", "upcut", "low"], greatsword: ["crescent", "upcut", "long", "cleave", "low"], hammer: ["crescent", "upcut", "long", "cleave", "low"], spear: ["crescent", "upcut", "long", "crescent", "low"], rapier: ["crescent", "long", "upcut", "long", "low"],
  pair: ["crescent", "upcut", "long", "cleave", "low"], daggers: ["upcut", "long", "crescent", "upcut", "low"], sickles: ["upcut", "long", "crescent", "upcut", "low"], fists: ["upcut", "long", "cleave", "upcut", "low"]
};
/* time, dmg, reach, arc, knock: times the weapon's own. up: throws what it hits upward, m/s. trip: takes their feet. pour: how much of what is in the weapon
   goes with it. foot: how the feet go, when it is not the string that says. press: how to get it, for the sheet. */
export const BLOWS = {
  plain: { time: 1, dmg: 1 },
  last: { name: "Sixth", time: 1.3, dmg: 1.65, reach: 1.1, arc: 1.15, knock: 1.7, pour: 0.3, press: "Six in a row" },
  rush: { name: "Rush", k: "rush", time: 0.95, dmg: 1.35, reach: 1.35, arc: 0.7, knock: 1.4, go: 9, foot: "through", press: "<k>dash</k> then <k>fire</k>" },
  riposte: { name: "Riposte", k: "rush", time: 0.75, dmg: 1.5, reach: 1.25, arc: 0.8, knock: 1.2, go: 7, foot: "through", press: "<k>fire</k> after a parry or a dodge" },
  heavy: { name: "Breaker", k: "reap", time: 1.4, dmg: 1.45, reach: 1.15, arc: 1.3, knock: 2, mass: true, go: 4, foot: "through", press: "<k>fire</k> at a sprint" },
  sweep: { name: "Sweep", k: "sweep", time: 1.05, dmg: 0.9, reach: 1.15, arc: 2.4, knock: 0.6, trip: 0.85, foot: "through", press: "<k>fire</k> while sliding" },
  rise: { name: "Rise", k: "rise", time: 1.05, dmg: 1.05, reach: 1, arc: 0.9, knock: 0.3, up: 9, foot: "plant", press: "<k>crouch</k> and <k>fire</k>. Hold <k>jump</k> to go up with them" },
  air: { name: "", time: 0.9, dmg: 0.95, reach: 1.1, arc: 1.2, knock: 0.5, up: 3.2, hang: true, foot: "through", press: "<k>fire</k> in the air" },
  plunge: { name: "Plunge", k: "plunge", time: 1, dmg: 1.35, reach: 1.2, arc: 6, knock: 1.6, up: 4, fall: true, pour: 0.2, foot: "through", press: "<k>crouch</k> and <k>fire</k> in the air" },
  /* one for each weapon, on the other trigger, when there is nothing else for that hand to do (ALT) */
  cross: { name: "Crossed", k: "cross", time: 1.2, dmg: 1.4, reach: 1.1, arc: 1.1, knock: 1.6, go: 3, foot: "lunge", press: "a weapon in each hand, <k>fire</k> and <k>cast</k> together" },
  pommel: { name: "Pommel", k: "pommel", time: 0.85, dmg: 0.5, reach: 0.8, arc: 0.7, knock: 0.9, trip: 1.1, go: 4, foot: "step", press: "sword, <k>cast</k>. They will not be doing anything for a moment" },
  hookin: { name: "Hook", k: "hookin", time: 1.15, dmg: 0.75, reach: 1.45, arc: 0.6, knock: -1.6, trip: 0.7, foot: "plant", press: "axe, <k>cast</k>. It brings them here" },
  fleche: { name: "Arrow", k: "rush", time: 1.15, dmg: 1.4, reach: 1.45, arc: 0.45, knock: 0.7, go: 13, foot: "far", press: "rapier, <k>cast</k>. All of you, behind the point" },
  toll: { name: "Toll", k: "toll", time: 1.25, dmg: 0.9, reach: 1.5, arc: 6.2, knock: 1.5, trip: 0.7, pour: 0.35, foot: "root", press: "sceptre, <k>cast</k>. What is in it goes into the ground, and round" },
  skewer: { name: "Skewer", k: "rush", time: 1.3, dmg: 1.45, reach: 1.4, arc: 0.4, knock: 0.2, trip: 0.9, go: 5, foot: "far", press: "spear, <k>cast</k>. Everybody in a line" },
  whirl: { name: "Whirlwind", k: "whirl", time: 1.5, dmg: 0.75, reach: 1.1, arc: 6.2, knock: 1.1, beats: [0.34, 0.6], foot: "turn", press: "greatsword, <k>cast</k>. Twice round" },
  quake: { name: "Quake", k: "quake", time: 1.35, dmg: 1.1, reach: 1.5, arc: 6.2, knock: 0.7, trip: 1.3, up: 4, pour: 0.25, foot: "root", press: "hammer, <k>cast</k>. It is the ground you are hitting" },
  moulinet: { name: "Moulinet", k: "moulinet", time: 1.45, dmg: 0.6, reach: 1.15, arc: 6.2, knock: 1.4, beats: [0.32, 0.48, 0.64], foot: "drift", press: "glaive, <k>cast</k>. Three times round, walking" },
  flurry: { name: "Flurry", k: "slashR", time: 0.62, dmg: 0.62, reach: 1, arc: 1, knock: 0.25, then: ["slashL", "slashR", "slashL", "thrust"], foot: "step", press: "knives, <k>cast</k>. Five, before they have finished saying it" },
  gather: { name: "Harvest", k: "gather", time: 1.1, dmg: 0.85, reach: 1.7, arc: 2.6, knock: -1.4, trip: 0.8, foot: "plant", press: "sickles, <k>cast</k>. Bring them all in" },
  clear: { name: "Room", k: "clear", time: 1.05, dmg: 0.8, reach: 1.2, arc: 3.2, knock: 3, trip: 0.4, foot: "plant", press: "staff, <k>cast</k>. For when they have got to you" },
  puff: { name: "Shoo", k: "flick", time: 1.1, dmg: 0.6, reach: 1.7, arc: 1.5, knock: 3.2, trip: 0.35, foot: "plant", press: "wand, <k>cast</k>. Go away" },
  bash: { name: "Stave", k: "bash", time: 0.9, dmg: 0.4, reach: 1.2, arc: 1.4, knock: 2.4, trip: 0.6, back: 8, foot: "plant", press: "bow, <k>cast</k>. And you are three paces off again" },
  shove: { name: "Shove", k: "shove", time: 0.85, dmg: 0.4, reach: 1.1, arc: 1, knock: 2.6, trip: 0.7, go: 3, foot: "step", press: "nothing at all, <k>cast</k>" },
  wall: { name: "Off the wall", k: "rush", time: 0.95, dmg: 1.5, reach: 1.35, arc: 0.9, knock: 1.6, go: 13, foot: "through", press: "<k>fire</k> after a wall jump" },
  /* after a held beat (HELD). A breath has been given for them, so each is worth a little more than the one it stands in for */
  long: { name: "Long lunge", k: "rush", time: 1.35, dmg: 1.3, reach: 1.2, arc: 0.65, knock: 1.3, foot: "far" },
  cleave: { name: "Cleave", k: "over", time: 1.45, dmg: 1.2, reach: 1.1, arc: 0.9, knock: 1.2, trip: 0.6, foot: "root" },
  crescent: { name: "Crescent", k: "reap", time: 1.35, dmg: 1.2, reach: 1.15, arc: 1.8, knock: 1.3, foot: "turn" },
  upcut: { name: "Upcut", k: "rise", time: 1.2, dmg: 1.05, arc: 0.9, knock: 0.3, up: 7, foot: "plant" },
  low: { name: "Low turn", k: "sweep", time: 1.4, dmg: 1.5, reach: 1.15, arc: 2.4, knock: 0.9, trip: 1.1, pour: 0.3, foot: "root" }
};
/** What this press is, and how the feet go under it. c: { held (a breath was waited),  kind, air, crouch, slide, dashed, sprint, wall, gap (somebody has just missed you), n (how many so far), airN }. */
export function choose(c) {
  const l = CHAIN[c.kind] || CHAIN.fists, i = c.n % 6, as = (id, k) => ({ id, k: k || BLOWS[id].k, mv: BLOWS[id], foot: BLOWS[id].foot || (WALK[c.kind] || WALK.fists)[i] });
  if (c.alt) return as(c.alt); if (c.gap) return as("riposte"); if (c.air) { if (c.wall) return as("wall"); if (c.crouch || c.airN >= 3) return as("plunge"); return as("air", ["slashR", "slashL", "spin"][c.airN % 3]); }
  if (c.dashed) return as("rush"); if (c.slide) return as("sweep"); if (c.crouch) return as("rise"); if (c.held && i > 0) return as((HELD[c.kind] || HELD.sword)[i - 1]); if (c.sprint) return as("heavy");
  return as(i === 5 ? "last" : "plain", l[i]);
}
/** What the other trigger does with this in your hands, when the other hand is empty or is on it too. */
export const ALT = { sword: "pommel", axe: "hookin", rapier: "fleche", sceptre: "toll", spear: "skewer", greatsword: "whirl", hammer: "quake", glaive: "moulinet", daggers: "flurry", sickles: "gather", staff: "clear", wand: "puff", bow: "bash", shortbow: "bash", greatbow: "bash", fists: "shove", pair: "cross" };
/** The swings that let a spark go and touch nobody. */
export const SPARKS = new Set(["cast", "flick"]);
/** How much of the last swing is still in this one: 0..1, for as long as the string is not let drop. */
export const flow = (n, was) => (n > 0 ? Math.min(1, was + 0.22) : 0);
