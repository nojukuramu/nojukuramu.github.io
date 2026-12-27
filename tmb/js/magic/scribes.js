/* scribes.js — how good a hand each of the pages in the primer was drawn in.
 *
 * Every page used to be perfect, whoever wrote it, which made nonsense of who wrote it. This is read off what is told of them in scripts.js, and
 * should be changed with it. Somebody whose trade is lines (a professor, a mason, a glazier, a copyist, a surveyor) draws true. Somebody who was good at
 * what the page is about, and not at pages, does not. What has been copied out for centuries is as good as the last grandmother. And
 * Orsolay's are perfect, or very nearly, except for the one that she threw away.
 *
 * So a village page does its work and no more, and whoever draws the same thing better has a better one. Pure numbers. */
export const HAND = {
  // everybody's: copies of copies
  fireball: 0.74, vigour: 0.8, quench: 0.78, stoneskin: 0.76, ringfire: 0.67, quicksand: 0.74, fog: 0.7, meteor: 0.76, allout: 0.7,
  // the first page a novice copies; "always worse than they remembered"
  mending: 0.68,
  // people with something else to do
  gust: 0.65, cough: 0.57, mine: 0.62, spike: 0.75, lava: 0.72, furnace: 0.78, ashfall: 0.73, blizzard: 0.74, drums: 0.71, pursing: 0.73, rootcage: 0.77, tideedge: 0.79, tieline: 0.8, swallows: 0.8, cloak: 0.83, thunder: 0.87, blackcandle: 0.85, regrowth: 0.79,
  lantern: 0.86, tailwind: 0.82, feather: 0.85, seeker: 0.88,
  // children; a third form; a committee; six hands, a sixth each; a pencil that slipped
  fireflies: 0.58, leapfire: 0.64, storm: 0.68, hole: 0.82, daggers: 0.81,
  // guilds and guards, who check
  haste: 0.91, sunspear: 0.9, pour: 0.89, drink: 0.9,
  // whose trade is a true line
  wall: 0.96, millwheel: 0.95, spark: 0.97, icelance: 0.95, teeth: 0.94, splinter: 0.98, flameblade: 0.94, ember: 0.95, thorns: 0.92, lifeline: 0.97, latefire: 0.97, eater: 0.98, pillar: 0.98, comet: 0.96, undertow: 0.96, glassgarden: 0.98, frostwyrm: 0.94, quietword: 0.93,
  // a student with a slate; a professor who had been shown up by her; laundresses, by night; a drover; a pastry-cook; two masons and a shepherd who watched them
  acre: 0.86, longway: 0.97, washday: 0.81, gatecomes: 0.84, stonefruit: 0.83, archway: 0.96, sheepfold: 0.85,
  // a tailor, a steeplejack, a stoker, a lamplighter; a cooper's widow; somebody who did not sign; a nurse
  coatback: 0.9, secondstep: 0.8, onefire: 0.86, cellar: 0.84, keepoff: 0.79, parting: 0.93, secondwind: 0.87,
  // a recruit with cold hands; a smith's girl, who measured the house; and somebody who has done it every week for thirty years
  volley: 0.78, housesword: 0.9, everyedge: 0.98,
  // Orsolay, in the order she drew them
  firedragon: 0.97, dragon: 0.99, galedragon: 0.98, earthdragon: 0.99, dawndragon: 1, nightdragon: 1,
  // and these
  nearly: 0.5, homework: 0.52, leaning: 0.5, halfdragon: 0.55
};
