/* primer.js — pages written in the page's own language: the first ones Pip teaches, the ones scholars
 * sell and ruins hide, and the grand ones. They are drawings, not spells: open any of them in the
 * grimoire and every line can be moved. The checks draw all of them and see that each does what
 * MAGIC.md's first table says of it.
 *
 * Pure. */
import { write } from "./compile.js";

const mirror = (id, deg, s) => [[id, deg, s], [id, 360 - deg, s]];
const wavy = []; for (let i = 0; i <= 18; i++) wavy.push([Math.sin(i / 18 * Math.PI * 3) * 0.32, 0.8 - i / 18 * 1.6]);
const dagger = [[0, -1], [0.22, 0.2], [0.55, 0.3], [0.18, 0.42], [0.14, 1], [-0.14, 1], [-0.18, 0.42], [-0.55, 0.3], [-0.22, 0.2]];

export const PRIMER = {
  // taught
  fireball:  { tier: 1, page: write("Fireball", { r: 0.5, sig: "f", signs: [["throw", 0, 1], ["burst", 180, 1]] }), lore: "Every village has a wall with a scorch on it, and a story about whose fault it was." },
  vigour:    { tier: 1, page: write("Kindled Arms", { r: 0.5, sig: "f", signs: [["vessel", 0, 1]] }), lore: "The harvest crews use it. So do the people who fight the harvest crews." },
  mending:   { tier: 1, page: write("Mending", { r: 0.55, sig: "l", signs: [["vessel", 0, 1]] }), lore: "Light put away where it is needed. It does not hurry." },
  lantern:   { tier: 1, page: write("Lantern", { r: 0.36, sig: "l", signs: [["orbit", 0, 1], ["bind", 180, 2], ["mercy", 90, 0.7], ["mercy", 270, 0.7]] }), lore: "The first thing any mother draws." },
  gust:      { tier: 1, page: write("Gust", { r: 0.5, sig: "a", signs: [["throw", 0, 1], ["mist", 180, 1]] }), lore: "Opens doors. Also closes arguments." },
  quench:    { tier: 1, page: write("Quench", { r: 0.5, sig: "w", signs: [["throw", 0, 1], ["burst", 180, 1]] }), lore: "Carried by every thatcher in the Hearthlands." },
  tailwind:  { tier: 1, page: write("Tailwind", { r: 0.5, sig: "a", signs: [["throw", 180, 1.2], ["mist", 0, 0.7]] }), lore: "What you throw throws you. Vantry has known this for some time." },
  // bought, found and won
  haste:     { tier: 1, page: write("Runner's Mark", { r: 0.5, sig: "a", signs: [["vessel", 0, 1], ["bind", 180, 1]] }), lore: "Courier guild property. The guild counts them." },
  stoneskin: { tier: 1, page: write("Stone Skin", { r: 0.5, sig: "e", signs: [["vessel", 0, 1], ["bind", 180, 1]] }), lore: "Stonemarch children fall off things until they learn it." },
  icelance:  { tier: 2, page: write("Ice Lance", { r: 0.5, sig: [["w", 1.2], ["f", 0.75]], signs: [["throw", 0, 1.6], ["lance", 180, 1], ["invert", 270, 0.8, 0.5]] }), lore: "Fire turned over is not fire put out. It is hungrier." },
  spark:     { tier: 2, page: write("Lightning", { r: 0.5, sig: "fa", signs: [["afar", 0, 1], ["above", 180, 1.25], ["lance", 90, 1], ["draw", 270, 1]] }), lore: "Heat with nothing to hold it comes apart, and what comes out is this." },
  wall:      { tier: 1, page: write("Stone Wall", { r: 0.55, sig: "e", signs: [["afar", 0, 1], ["wall", 180, 1], ["bind", 90, 1], ["bind", 270, 1]] }), lore: "Half of Stonemarch stands on walls that were only meant to last the night." },
  lava:      { tier: 2, page: write("Slow River", { r: 0.55, sig: "fe", signs: [["afar", 0, 1], ["mist", 180, 1], ...mirror("bind", 90, 0.6)] }), lore: "It is in no hurry. Neither was the mountain." },
  fog:       { tier: 1, page: write("Morning Fog", { r: 0.5, sig: "wa", signs: [["mist", 180, 1.6], ["bind", 0, 1.4]] }), lore: "Smugglers' weather, they call it at the border." },
  spike:     { tier: 2, page: write("Boulder Spike", { r: 0.6, sig: "e", signs: [["throw", 0, 2.2], ["take", 180, 1], ...mirror("lance", 90, 0.8)] }), lore: "Why carry stones? The world is made of them." },
  flameblade:{ tier: 1, page: write("Flame Blade", { r: 0.5, sig: "f", signs: [["vessel", 0, 1], ["bind", 180, 1]] }), lore: "Draw it on steel, not on skin. Read that again." },
  leapfire:  { tier: 2, page: write("Leaping Flame", { r: 0.42, sig: "f", signs: [["swing", 180, 1], ["throw", 0, 1], ...mirror("edge", 90, 0.8)] }), lore: "For those who dislike walking over." },
  thorns:    { tier: 2, page: write("Thorn Ward", { r: 0.45, sig: "f", signs: [["hurt", 180, 1], ["around", 0, 1], ...mirror("many", 90, 0.7), ["burst", 180, 0.7, 0.45]] }), lore: "Worn by tax collectors." },
  cloak:     { tier: 1, page: write("Shadow Cloak", { r: 0.5, sig: "d", signs: [["vessel", 0, 1], ["bind", 180, 0.7]] }), lore: "The dark is not evil. It is only very polite." },
  seeker:    { tier: 2, page: write("Seeker", { r: 0.42, sig: "l", signs: [["throw", 0, 0.6], ["seek", 180, 1], ...mirror("many", 90, 0.6)] }), lore: "They look for the hollow the way moths look for lamps." },
  mine:      { tier: 2, page: write("Sleeping Ember", { r: 0.5, sig: "f", signs: [["touch", 0, 1], ["afar", 90, 0.8], ["burst", 180, 1.2], ["draw", 270, 0.8], ["hold", 180, 0.6, 0.45]] }), lore: "Please remember where you put them." },
  feather:   { tier: 1, page: write("Feather", { r: 0.45, sig: "e", signs: [["vessel", 0, 1], ["invert", 180, 1], ["bind", 90, 0.8], ["bind", 270, 0.8]] }), lore: "Earth, asked politely to look the other way." },
  lifeline:  { tier: 2, page: write("Last Breath", { r: 0.7, sig: "l", signs: [["brink", 180, 1], ["vessel", 0, 1], ...mirror("draw", 90, 0.8)] }), lore: "Sewn into the collars of the Lantern Guard." },
  ember:     { tier: 2, page: write("Stored Fire", { r: 0.45, sig: [], signs: [["release", 180, 1], ["throw", 0, 1.4], ...mirror("edge", 90, 0.8)] }), lore: "What was put into the sword may be asked to leave it." },
  eater:     { tier: 3, page: write("Spell-Eater", { r: 0.6, sig: "d", signs: [["dome", 180, 1], ["absorb", 0, 1], ...mirror("bind", 90, 0.7)] }), lore: "It is not a shield. A shield would let you go hungry." },
  // the door, both ways
  drink:     { tier: 2, page: write("Deep Breath", { r: 0.5, sig: [], signs: [["absorb", 0, 1.2], ["bind", 180, 1]] }), lore: "In through the ribs. What was going to happen to you is now something you have." },
  pour:      { tier: 1, page: write("Hand to Hilt", { r: 0.4, sig: [], signs: [["release", 180, 1], ["vessel", 0, 1], ["bind", 90, 0.7], ["bind", 270, 0.7]] }), lore: "Draw it on the sword. What was in your arm is in the steel." },
  allout:    { tier: 3, page: write("Every Door", { r: 0.5, sig: [], signs: [["release", 180, 1.7], ["around", 0, 1], ["mist", 90, 0.8], ["burst", 270, 0.8]] }), lore: "For when there is not going to be a later." },
  // the academies' own
  latefire:  { tier: 2, page: write("Late Fire", { r: 0.55, sig: [["e", 1], ["f", 1.15]], signs: [["throw", 0, 1.8], ["turn", 270, 0.7, 0.5], ["burst", 180, 0.8]] }), lore: "It leaves the hand as an argument and arrives as a conclusion." },
  splinter:  { tier: 2, page: write("Splinter", { r: 0.5, sig: [["w", 1.2], ["f", 0.75]], signs: [["throw", 0, 1.7], ["lance", 180, 1], ["invert", 270, 0.8, 0.5], ["shatter", 90, 1]] }), lore: "The first cut is a courtesy." },
  tieline:   { tier: 2, page: write("Lamp Line", { r: 0.45, sig: "l", signs: [["afar", 0, 1], ["hold", 180, 1], ["tie", 90, 1], ["bind", 270, 1.6]] }), lore: "Hang one. Hang another. The Institute's night porters can do a mile in an hour." },
  // grand
  meteor:    { tier: 4, page: write("Falling Star", { r: 0.72, sig: [["e", 1.2], ["f", 1]], signs: [["afar", 0, 1], ["above", 180, 2.2, 0.5], ...mirror("draw", 90, 1.2), ...mirror("gather", 45, 1)], kids: [[180, { r: 0.24, sig: "f", signs: [["mist", 180, 1.2], ["burst", 0, 1.2]] }]] }), lore: "The Scar is what is left of the first one. Nobody drew that one, they say, quietly." },
  dragon:    { tier: 4, page: write("Water Dragon", { r: 0.72, sig: "w", signs: [["serpent", 180, 1.6], ...mirror("draw", 90, 1), ...mirror("gather", 135, 0.8), ["bind", 180, 0.6, 0.45]], path: wavy }), lore: "The Tidewold says it is the river's own shape and the mage only reminds it." },
  hole:      { tier: 4, page: write("The Quiet", { r: 0.7, sig: [["d", 1.2], ["e", 0.7]], signs: [["afar", 0, 1], ["hold", 180, 1], ["burst", 180, 1, 0.45], ...mirror("draw", 90, 1), ...mirror("gather", 135, 1), ...mirror("bind", 45, 0.5)] }), lore: "Six drew it. One came home, and will not say how many of them there are." },
  storm:     { tier: 4, page: write("Weather of One's Own", { r: 0.6, sig: "fa", signs: [["pulse", 180, 1.6], ["afar", 0, 1], ["above", 180, 1.3, 0.42], ...mirror("lance", 90, 0.8), ...mirror("many", 135, 0.7)] }), lore: "Galespire forbids it on washing days." },
  pillar:    { tier: 4, page: write("Pillar of Dawn", { r: 0.72, sig: [["l", 1.2], ["f", 0.7]], signs: [["afar", 0, 1], ["pillar", 180, 1.6], ...mirror("draw", 90, 1), ...mirror("gather", 135, 1), ["mercy", 180, 0.8, 0.45], ...mirror("bind", 45, 0.5)] }), lore: "They built the White City where the first one stood." },
  blizzard:  { tier: 4, page: write("Long Winter", { r: 0.68, sig: [["w", 1], ["f", 1], ["a", 0.8]], signs: [["mist", 180, 2.4], ["bind", 0, 1.4], ["invert", 120, 0.6, 0.55], ["mercy", 180, 0.8, 0.5]] }), lore: "Only drawn once. The orchards of Corrin still have not forgiven it." },
  regrowth:  { tier: 3, page: write("Greenward", { r: 0.62, sig: "lw", signs: [["mist", 180, 1.6], ["bind", 0, 1.4], ...mirror("mercy", 90, 0.8)] }), lore: "Roots remember being light." },
  daggers:   { tier: 3, page: write("Six Knives", { r: 0.55, sig: [["l", 1], ["e", 1]], signs: [["throw", 0, 1.6], ["many", 180, 2.4], ...mirror("seek", 90, 0.7)], fig: dagger }), lore: "The figure was cut from a real knife, once, by someone who had run out of real knives." }
};
export const PRIMER_IDS = Object.keys(PRIMER);
