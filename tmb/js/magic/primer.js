/* primer.js — the circles other people wrote: the first ones Pip teaches, the ones scribes sell and chests hide, and the grand
 * ones. They are drawings, not spells, read by the same interpreter as yours. In the game each is a Magic Script, a thing on a
 * canvas (scripts.js has its rank and who wrote it), and its lines are locked in the cloth: read what is left of them, and draw
 * your own. The checks draw all of them and see that each does what MAGIC.md's first table says of it.
 *
 * onto: what it is meant to be laid on, when that is not the air.
 *
 * Whatever happens over there is reached for first (law 9, MAGIC.md): these are laid down here with their Afar and Above beside the rest, as they were always read, and `reaching` puts those in a ring of their own.
 *
 * Pure. */
import { write as written, reaching } from "./compile.js"; import { inHandOf } from "./hand.js"; import { HAND } from "./scribes.js";

const write = (name, spec) => written(name, reaching(spec)), mirror = (id, deg, s) => [[id, deg, s], [id, 360 - deg, s]];
const wavy = []; for (let i = 0; i <= 18; i++) wavy.push([Math.sin(i / 18 * Math.PI * 3) * 0.32, 0.8 - i / 18 * 1.6]);
/* The dragons go nearly straight: something that sways as wide as a river does will go politely round whoever it is sent at. */
const prowl = wavy.map(([x, y]) => [x * 0.22, y]);
const dagger = [[0, -1], [0.22, 0.2], [0.55, 0.3], [0.18, 0.42], [0.14, 1], [-0.14, 1], [-0.18, 0.42], [-0.55, 0.3], [-0.22, 0.2]];

/* A plain sword, point first. */
export const BLADE = [[0, -1], [0.05, -0.85], [0.07, 0.46], [0.2, 0.46], [0.31, 0.36], [0.33, 0.44], [0.2, 0.54], [0.012, 0.56], [0.012, 0.86], [0.05, 0.91], [0.03, 1], [-0.03, 1], [-0.05, 0.91], [-0.012, 0.86], [-0.012, 0.56], [-0.2, 0.54], [-0.33, 0.44], [-0.31, 0.36], [-0.2, 0.46], [-0.07, 0.46], [-0.05, -0.85]];
/* Every Edge at Once, ring by ring, as Dame Ilse draws it on the sky over Wick (show.js). Read from the middle: a noose of wind where I aim, which draws shut and brings everybody with it (a pull is not enough: whoever is running walks out of it); when that ends, six swords out of the forge, one after another;
 * a breath after them a seventh, as large as a house, that bursts; and where that lands, what is left of it lies there and glows. It is a page like any other. She runs this one, and so may you. */
const HOT = [["f", 1.3], ["e", 0.6]];
export const EDGES = {
  wind: { r: 0.46, sig: "a", signs: [["afar", 0, 1], ["noose", 180, 2.2], ["bind", 90, 0.7]] },
  swords: { r: 0.34, sig: HOT, signs: [["afar", 0, 1], ["above", 180, 1.2], ["many", 90, 2.6], ["each", 270, 1.2], ["vast", 135, 2.2], ["throw", 0, 1, 0.5]], fig: BLADE },
  sword: { r: 0.36, sig: HOT, signs: [["afar", 0, 1], ["above", 180, 1.5], ["wait", 45, 0.5], ["burst", 135, 1.6], ["vast", 90, 2.4], ["draw", 270, 2], ["throw", 0, 1, 0.5]], fig: BLADE },
  rest: { r: 0.2, sig: [], signs: [["mist", 180, 1.6], ["bind", 0, 1]] }
};
const everyEdge = (E) => Object.assign({ x: 0, y: 0.3 }, E.wind, { kids: [[0, Object.assign({ at: [-0.44, -0.3] }, E.swords)], [0, Object.assign({ at: [0.4, -0.28] }, E.sword, { kids: [[0, Object.assign({ at: [0.36, -0.82] }, E.rest)]] })]] });

/* What a pen can go round: a wall with an arch in it, and a pen for sheep, left open towards whoever drew it. */
const archway = [[-1, 1], [-1, -0.9], [-0.7, -1], [0.7, -1], [1, -0.9], [1, 1], [0.36, 1], [0.36, -0.1], [0.2, -0.4], [0, -0.5], [-0.2, -0.4], [-0.36, -0.1], [-0.36, 1], [-1, 1]];
const pen = []; for (let i = 0; i <= 20; i++) { const a = (200 + i * 16) * Math.PI / 180; pen.push([Math.sin(a), -Math.cos(a)]); }
/* A ring drawn wholly inside another is shut in it. */
function within(page, x, y, r, sig, signs) { page.marks.push({ k: "ring", x, y, r, q: 1 }, { k: "sig", id: sig, x, y, s: r * 0.3 }); for (const [id, deg, s] of signs) { const a = deg * Math.PI / 180; page.marks.push({ k: "sign", id, x: x + Math.sin(a) * r * 0.76, y: y - Math.cos(a) * r * 0.76, s: r * 0.17 * s }); } return page; }
/* Loose ink: marks where no ring can hear them. */
function badly(page, l) { for (const [id, x, y] of l) page.marks.push({ k: "sign", id, x, y, s: 0.09 }); return page; }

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
  flameblade:{ tier: 1, onto: "weapon", page: write("Flame Blade", { r: 0.5, sig: "f", signs: [["vessel", 0, 1], ["bind", 180, 1]] }), lore: "Draw it on steel, not on skin. Read that again." },
  leapfire:  { tier: 2, page: write("Leaping Flame", { r: 0.42, sig: "f", signs: [["swing", 180, 1], ["throw", 0, 1], ...mirror("edge", 90, 0.8)] }), lore: "For those who dislike walking over." },
  thorns:    { tier: 2, page: write("Thorn Ward", { r: 0.45, sig: "f", signs: [["hurt", 180, 1], ["around", 0, 1], ...mirror("many", 90, 0.7), ["burst", 180, 0.7, 0.45]] }), lore: "Worn by tax collectors." },
  cloak:     { tier: 1, page: write("Shadow Cloak", { r: 0.5, sig: "d", signs: [["vessel", 0, 1], ["bind", 180, 0.7]] }), lore: "The dark is not evil. It is only very polite." },
  seeker:    { tier: 2, page: write("Seeker", { r: 0.42, sig: "l", signs: [["throw", 0, 0.6], ["seek", 180, 1], ...mirror("many", 90, 0.6)] }), lore: "They look for the hollow the way moths look for lamps." },
  mine:      { tier: 2, page: write("Sleeping Ember", { r: 0.5, sig: "f", signs: [["touch", 0, 1], ["afar", 90, 0.8], ["burst", 180, 1.2], ["draw", 180, 0.8, 0.6], ["hold", 180, 0.6, 0.45]] }), lore: "Please remember where you put them." },
  feather:   { tier: 1, page: write("Feather", { r: 0.45, sig: "e", signs: [["vessel", 0, 1], ["invert", 180, 1], ["bind", 90, 0.8], ["bind", 270, 0.8]] }), lore: "Earth, asked politely to look the other way." },
  lifeline:  { tier: 2, page: write("Last Breath", { r: 0.7, sig: "l", signs: [["brink", 180, 1], ["vessel", 0, 1], ...mirror("draw", 90, 0.8)] }), lore: "Sewn into the collars of the Lantern Guard." },
  ember:     { tier: 2, onto: "weapon", page: write("Stored Fire", { r: 0.45, sig: [], signs: [["release", 180, 1], ["throw", 0, 1.4], ...mirror("edge", 90, 0.8)] }), lore: "What was put into the sword may be asked to leave it." },
  eater:     { tier: 3, page: write("Spell-Eater", { r: 0.6, sig: "d", signs: [["dome", 180, 1], ["absorb", 0, 1], ...mirror("bind", 90, 0.7)] }), lore: "It is not a shield. A shield would let you go hungry." },
  // the door, both ways
  drink:     { tier: 2, page: write("Deep Breath", { r: 0.5, sig: [], signs: [["absorb", 0, 1.2], ["bind", 180, 1]] }), lore: "In through the ribs. What was going to happen to you is now something you have." },
  pour:      { tier: 1, onto: "weapon", page: write("Hand to Hilt", { r: 0.4, sig: [], signs: [["release", 180, 1], ["vessel", 0, 1], ["bind", 90, 0.7], ["bind", 270, 0.7]] }), lore: "Draw it on the sword. What was in your arm is in the steel." },
  allout:    { tier: 3, page: write("Every Door", { r: 0.5, sig: [], signs: [["release", 180, 1.7], ["around", 0, 1], ["mist", 90, 0.8], ["burst", 270, 0.8]] }), lore: "For when there is not going to be a later." },
  // the academies' own
  latefire:  { tier: 2, page: write("Late Fire", { r: 0.55, sig: [["e", 1], ["f", 1.15]], signs: [["throw", 0, 1.8], ["turn", 270, 0.7, 0.5], ["burst", 180, 0.8]] }), lore: "It leaves the hand as an argument and arrives as a conclusion." },
  splinter:  { tier: 2, page: write("Splinter", { r: 0.5, sig: [["w", 1.2], ["f", 0.75]], signs: [["throw", 0, 1.7], ["lance", 180, 1], ["invert", 270, 0.8, 0.5], ["shatter", 90, 1]] }), lore: "The first cut is a courtesy." },
  tieline:   { tier: 2, page: write("Lamp Line", { r: 0.45, sig: "l", signs: [["afar", 0, 1], ["hold", 180, 1], ["tie", 90, 1], ["bind", 270, 1.6]] }), lore: "Hang one. Hang another. The Institute's night porters can do a mile in an hour." },
  // grand
  meteor:    { tier: 4, page: write("Falling Star", { r: 0.72, sig: [["e", 1.2], ["f", 1]], signs: [["afar", 0, 1], ["above", 180, 2.2, 0.5], ...mirror("draw", 90, 1.2), ...mirror("gather", 45, 1)], kids: [[180, { r: 0.24, sig: "f", signs: [["mist", 180, 1.2], ["burst", 0, 1.2]] }]] }), lore: "The Scar is what is left of the first one. Nobody drew that one, they say, quietly." },
  dragon:    { tier: 4, page: write("Water Dragon", { r: 0.72, sig: "w", signs: [["serpent", 180, 1.6], ...mirror("draw", 90, 1.6), ...mirror("gather", 135, 0.8), ["burst", 170, 0.9, 0.45], ["bind", 195, 0.4, 0.42]], path: prowl }), lore: "The Tidewold says it is the river's own shape and the mage only reminds it." },
  hole:      { tier: 4, page: write("The Quiet", { r: 0.7, sig: [["d", 1.2], ["e", 0.7]], signs: [["afar", 0, 1], ["hold", 180, 1], ["burst", 180, 1, 0.45], ...mirror("draw", 90, 1), ...mirror("gather", 135, 1), ...mirror("bind", 45, 0.5)] }), lore: "Six drew it. One came home, and will not say how many of them there are." },
  storm:     { tier: 4, page: write("Weather of One's Own", { r: 0.6, sig: "fa", signs: [["pulse", 180, 1.6], ["afar", 0, 1], ["above", 180, 1.3, 0.42], ...mirror("lance", 90, 0.8), ...mirror("many", 135, 0.7)] }), lore: "Galespire forbids it on washing days." },
  pillar:    { tier: 4, page: write("Pillar of Dawn", { r: 0.72, sig: [["l", 1.2], ["f", 0.7]], signs: [["afar", 0, 1], ["pillar", 180, 1.6], ...mirror("draw", 90, 1), ...mirror("gather", 135, 1), ["mercy", 180, 0.8, 0.45], ...mirror("bind", 45, 0.5)] }), lore: "They built the White City where the first one stood." },
  blizzard:  { tier: 4, page: write("Long Winter", { r: 0.68, sig: [["w", 1], ["f", 1], ["a", 0.8]], signs: [["mist", 180, 2.4], ["bind", 0, 1.4], ["invert", 120, 0.6, 0.55], ["mercy", 180, 0.8, 0.5]] }), lore: "Only drawn once. The orchards of Corrin still have not forgiven it." },
  // the six dragons: what Orsolay drew before she would draw a sword
  firedragon:  { tier: 4, page: write("Fire Dragon", { r: 0.72, sig: [["f", 1.2]], signs: [["serpent", 180, 1.6], ...mirror("draw", 90, 1), ...mirror("gather", 135, 0.8), ["burst", 170, 0.8, 0.45], ["bind", 195, 0.5, 0.42]], path: prowl }), lore: "It was the only one of the six that asked to be let in out of the cold." },
  galedragon:  { tier: 4, page: write("Gale Dragon", { r: 0.72, sig: [["a", 1.2]], signs: [["serpent", 180, 1.8], ...mirror("draw", 90, 1.2), ...mirror("gather", 135, 0.7), ["bind", 180, 0.6, 0.45]], path: prowl }), lore: "You will not see it. You will see everything that is not nailed down." },
  earthdragon: { tier: 4, page: write("Earth Dragon", { r: 0.72, sig: [["e", 1.1]], signs: [["serpent", 180, 1.7], ...mirror("draw", 90, 0.9), ...mirror("gather", 135, 1), ["shatter", 170, 1, 0.45], ["bind", 195, 0.5, 0.42]], path: prowl }), lore: "Slow to start. So is a landslide." },
  dawndragon:  { tier: 4, page: write("Dawn Dragon", { r: 0.74, sig: [["l", 1.2], ["f", 0.5]], signs: [["serpent", 180, 1.7], ...mirror("draw", 90, 1), ...mirror("gather", 135, 1), ["mercy", 170, 0.8, 0.45], ["bind", 195, 0.6, 0.42]], path: prowl }), lore: "It goes round the living the way water goes round a stone." },
  nightdragon: { tier: 4, page: write("Night Dragon", { r: 0.74, sig: [["d", 1.2], ["f", 0.6]], signs: [["serpent", 180, 1.7], ...mirror("draw", 90, 1), ...mirror("gather", 135, 1), ["bind", 180, 0.6, 0.45]], path: prowl }), lore: "The last of the six, and the only one she apologised to." },
  frostwyrm:   { tier: 4, page: write("Frost Wyrm", { r: 0.7, sig: [["w", 1.2], ["f", 0.75]], signs: [["serpent", 180, 1.5], ["invert", 270, 0.7, 0.5], ["bind", 180, 0.5, 0.45], ...mirror("gather", 135, 0.8), ["draw", 270, 1.2], ["draw", 90, 0.9]], path: prowl }), lore: "Somebody drew the river's dragon in January." },
  // storms and falling things
  thunder:     { tier: 3, page: write("Thunder Strike", { r: 0.62, sig: "fa", signs: [["afar", 0, 1], ["above", 180, 1.7], ["lance", 90, 1.4], ["draw", 270, 1.4], ["gather", 135, 0.6], ["burst", 225, 0.8]] }), lore: "One. Only one. You will not need to be told it has happened." },
  drums:       { tier: 4, page: write("The Drum Row", { r: 0.62, sig: "fa", signs: [["pulse", 180, 1.2], ["around", 0, 1], ...mirror("lance", 90, 0.9), ...mirror("many", 135, 1.6), ["draw", 180, 2.2, 0.45], ["throw", 0, 0.8, 0.45]] }), lore: "Stand close to whoever holds it. Closer than that." },
  comet:       { tier: 4, page: write("Comet", { r: 0.7, sig: [["w", 1.2], ["f", 0.75]], signs: [["afar", 0, 1], ["above", 180, 2], ["invert", 270, 0.7, 0.5], ["draw", 90, 1.1], ["draw", 270, 1.1], ...mirror("gather", 45, 0.9), ["shatter", 180, 1.1, 0.45]] }), lore: "It has been falling since before there was anybody to be under it." },
  ashfall:     { tier: 4, page: write("Ashfall", { r: 0.7, sig: [["e", 1], ["f", 1.1]], signs: [["afar", 0, 1], ["above", 180, 1.6], ...mirror("many", 90, 1.4), ...mirror("gather", 45, 0.8), ["draw", 180, 0.8, 0.45]] }), lore: "The Kiln did this by itself, once. Somebody took notes." },
  // the middle shelves
  ringfire:    { tier: 1, page: write("Ring of Fire", { r: 0.5, sig: "f", signs: [["around", 0, 1], ...mirror("many", 90, 1.4), ["throw", 0, 0.6, 0.45], ["burst", 180, 1]] }), lore: "For when they are on every side, and you have run out of sides." },
  quicksand:   { tier: 1, page: write("Quicksand", { r: 0.55, sig: "we", signs: [["afar", 0, 1], ["mist", 180, 1.2], ...mirror("bind", 90, 0.5)] }), lore: "It is only a field that has changed its mind." },
  fireflies:   { tier: 1, page: write("Fireflies", { r: 0.42, sig: "lf", signs: [["orbit", 0, 1], ["many", 180, 1.5], ...mirror("bind", 90, 0.7)] }), lore: "Children's magic, until something with teeth walks into it." },
  swallows:    { tier: 2, page: write("Nine Swallows", { r: 0.52, sig: "a", signs: [["throw", 0, 1.6], ["edge", 180, 1.1], ...mirror("many", 90, 1.8), ["draw", 180, 1.8, 0.45]] }), lore: "Vantry lets them go on the first day of spring, over the edge." },
  sunspear:    { tier: 2, page: write("Sunspear", { r: 0.56, sig: [["l", 1.1], ["f", 0.8]], signs: [["throw", 0, 2.2], ["lance", 180, 1.4], ...mirror("draw", 90, 0.9)] }), lore: "The hollow turn to face it. Nobody likes to say why." },
  rootcage:    { tier: 2, page: write("Root Cage", { r: 0.56, sig: "lw", signs: [["afar", 0, 1], ["mist", 180, 1.1], ["mercy", 180, 0.8, 0.45], ...mirror("bind", 90, 0.6)] }), lore: "It holds on the way a child does. There is no use pulling." },
  tideedge:    { tier: 2, page: write("Tide Edge", { r: 0.58, sig: "w", signs: [["throw", 0, 2.6], ["edge", 180, 1.6], ["throw", 0, 1.8, 0.45], ["draw", 90, 0.5], ["draw", 270, 0.5]] }), lore: "The sea, one page wide." },
  blackcandle: { tier: 2, page: write("Black Candle", { r: 0.55, sig: "df", signs: [["afar", 0, 1], ["pillar", 180, 1.1], ...mirror("bind", 90, 0.6)] }), lore: "It gives the opposite of light, and it is still warm to stand by." },
  undertow:    { tier: 3, page: write("Undertow", { r: 0.58, sig: [["d", 1.1], ["e", 0.8]], signs: [["afar", 0, 1], ["hold", 180, 1], ...mirror("draw", 90, 0.7), ["bind", 180, 0.8, 0.45]] }), lore: "Down is only a habit. This is a stronger one." },
  glassgarden: { tier: 3, page: write("Glass Garden", { r: 0.6, sig: "le", signs: [["around", 0, 1], ["lance", 180, 1.1], ...mirror("many", 90, 1.7), ["throw", 0, 1.8, 0.45], ["draw", 180, 1.8, 0.45]] }), lore: "Everything in it is in flower, and all of it cuts." },
  quietword:   { tier: 3, page: write("A Quiet Word", { r: 0.56, sig: "ld", signs: [["throw", 0, 2], ["mist", 180, 1], ...mirror("draw", 90, 1)] }), lore: "It hurts nobody. It has ended more arguments than the sword." },
  regrowth:  { tier: 3, page: write("Greenward", { r: 0.62, sig: "lw", signs: [["mist", 180, 1.6], ["bind", 0, 1.4], ...mirror("mercy", 90, 0.8)] }), lore: "Roots remember being light." },
  // forms that go about by themselves
  furnace:   { tier: 1, page: write("Kiln's Breath", { r: 0.52, sig: "f", signs: [["breath", 180, 1.1], ["throw", 0, 0.6], ["bind", 90, 0.35], ["bind", 270, 0.35]] }), lore: "Breathe out. Go on breathing out." },
  cough:     { tier: 1, page: write("Miller's Cough", { r: 0.55, sig: [["a", 1], ["e", 0.8]], signs: [["afar", 0, 1], ["mist", 180, 1.2], ...mirror("bind", 90, 0.3)] }), lore: "It is only dust. Now, has anybody got a light?" },
  millwheel: { tier: 2, page: write("Runaway Millstone", { r: 0.56, sig: "e", signs: [["throw", 0, 1.9], ["wheel", 180, 1.1], ...mirror("draw", 90, 0.4)] }), lore: "It was going downhill when they last saw it, and they had stopped laughing." },
  teeth:     { tier: 2, page: write("Winter's Teeth", { r: 0.55, sig: [["w", 1.2], ["f", 0.75]], signs: [["fangs", 180, 1.2], ["invert", 270, 0.8, 0.5], ["throw", 0, 0.8]] }), lore: "The ground has a mouth. It is not often opened." },
  pursing:   { tier: 2, page: write("Purse String", { r: 0.56, sig: [["d", 1], ["a", 0.5]], signs: [["afar", 0, 1], ["noose", 180, 1.2], ["burst", 180, 0.8, 0.45], ...mirror("draw", 90, 0.4)] }), lore: "Everybody into the middle, please." },
  // one thing after another: nothing in these is large, and none of them is called what it does until it has done it
  acre:      { tier: 3, page: write("Rain, in Three Parts", { x: -0.38, y: 0.4, r: 0.5, sig: "f", signs: [["afar", 0, 1], ["pillar", 180, 1.2], ...mirror("bind", 90, 0.6)], kids: [[0, { at: [-0.3, -0.42], r: 0.36, sig: "wa", signs: [["mist", 180, 1.2], ["bind", 0, 1.2]], kids: [[90, { at: [0.31, -0.5], r: 0.28, sig: "f", signs: [["mist", 180, 1.2], ["above", 0, 2], ["invert", 90, 1, 0.55]] }]] }]] }), lore: "Warm it, wet it, and frighten it. Then stand well back and be patient." },
  longway:   { tier: 4, page: write("The Long Way Round", { x: -0.44, y: 0.42, r: 0.48, sig: "f", signs: [["afar", 0, 1], ["pillar", 180, 1.2], ...mirror("bind", 90, 0.6)], kids: [[0, { at: [-0.44, -0.4], r: 0.36, sig: "wa", signs: [["mist", 180, 1.2], ["bind", 0, 1.2]], kids: [[90, { at: [0.17, -0.52], r: 0.28, sig: "f", signs: [["mist", 180, 1.2], ["above", 0, 2], ["invert", 90, 1, 0.55]], kids: [[150, { at: [0.52, 0.02], r: 0.38, sig: "fa", signs: [["mist", 180, 1.2], ["above", 0, 1.8], ["hold", 270, 1], ["bind", 90, 0.8]] }]] }]] }]] }), lore: "You can make lightning. Or you can make a sky that has to." },
  washday:   { tier: 2, page: write("Washing Day", { y: -0.12, r: 0.58, sig: "w", signs: [["afar", 0, 1], ["mist", 180, 1.2], ["above", 90, 2], ["invert", 300, 1, 0.5]], kids: [[180, { r: 0.3, sig: "f", signs: [["mist", 180, 1.2], ["bind", 90, 1.2]] }]] }), lore: "The council of Galespire has never found out who. Everybody's sheets were dry." },
  gatecomes: { tier: 2, page: write("The Gate Comes to You", { y: -0.12, r: 0.58, sig: "e", signs: [["throw", 0, 1.8], ["wheel", 270, 1]], kids: [[180, { r: 0.27, sig: [], signs: [["wall", 180, 1.2], ["touch", 90, 1], ["bind", 270, 1]] }]] }), lore: "It rolls up to them, and stops, and stands. That is all it has to say." },
  stonefruit:{ tier: 2, page: within(write("Stone Fruit", { r: 0.62, sig: [["e", 1]], signs: [["throw", 0, 2], ["draw", 180, 0.6]] }), 0.31, 0.06, 0.2, "f", [["burst", 180, 1.3]]), lore: "Mind the pip." },
  archway:   { tier: 2, page: write("A Door, With Wall", { r: 0.62, sig: [["e", 1.1]], signs: [["wall", 180, 1], ...mirror("bind", 120, 0.6)], fig: archway }), lore: "Anybody can shut people out. It takes a mason to let some of them in." },
  sheepfold: { tier: 1, page: write("The Sheepfold", { r: 0.62, sig: [["e", 1.1]], signs: [["pillar", 180, 1], ...mirror("bind", 120, 0.6)], fig: pen }), lore: "The gap is for the sheep. If you have wolves, stand in it." },
  // kept inside, and then what: a ring joined to one of these asks the room, or whoever it is in
  coatback:  { tier: 2, onto: "chest", page: write("The Coat Answers", { y: -0.14, r: 0.55, sig: "f", signs: [["vessel", 0, 1], ["bind", 270, 1]], kids: [[180, { at: [0, 0.6], r: 0.27, sig: [], signs: [["hurt", 90, 1], ["around", 270, 1], ["burst", 180, 1]] }]] }), lore: "It is a warm coat. That is nearly all that need be said about it." },
  secondstep:{ tier: 2, onto: "feet", page: write("The Second Step", { y: -0.14, r: 0.55, sig: "a", signs: [["vessel", 0, 1], ...mirror("bind", 90, 0.55)], kids: [[180, { at: [0, 0.6], r: 0.27, sig: [], signs: [["swing", 180, 1], ["throw", 0, 1.4]] }]] }), lore: "There is no stair there. It has been looked for." },
  onefire:   { tier: 3, page: write("One Fire", { x: -0.2, y: -0.22, r: 0.56, sig: "f", signs: [["vessel", 0, 1], ["draw", 270, 1]], kids: [[180, { at: [-0.2, 0.56], r: 0.28, sig: [], signs: [["vessel", 0, 1]], kids: [[90, { at: [0.33, 0.56], r: 0.26, sig: [], signs: [["vessel", 0, 1]] }]] }]] }), lore: "Arms, then feet, then steel. Nobody has ever got it as far as the hat." },
  cellar:    { tier: 3, page: write("Storm Cellar", { x: -0.24, r: 0.52, sig: "fa", signs: [["vessel", 0, 1], ["bind", 180, 1]], kids: [[90, { at: [0.52, 0], r: 0.27, sig: [], signs: [["vessel", 0, 1], ["strike", 180, 1]] }]] }), lore: "Keep a little in the house, and what comes down the chimney will be among friends." },
  keepoff:   { tier: 2, page: write("Kindly Leave the Barrel", { y: -0.14, r: 0.52, sig: "f", signs: [["vessel", 0, 1], ["afar", 90, 1], ["bind", 180, 1, 0.5]], kids: [[180, { at: [0, 0.58], r: 0.27, sig: [], signs: [["touch", 90, 1], ["burst", 270, 1]] }]] }), lore: "It looks just like the other barrels. That is the whole of the art." },
  parting:   { tier: 4, onto: "weapon", page: write("A Parting Gift", { y: -0.14, r: 0.52, sig: "f", signs: [["strike", 180, 1, 0.5], ["vessel", 0, 1], ["afar", 90, 1]], kids: [[180, { at: [0, 0.58], r: 0.27, sig: [], signs: [["brink", 90, 1], ["burst", 270, 1.2]] }]] }), lore: "They will feel stronger at first. Let them enjoy it." },
  secondwind:{ tier: 2, page: within(write("Second Wind", { r: 0.6, sig: "e", signs: [["vessel", 0, 1], ["bind", 180, 1]] }), 0.31, 0.06, 0.2, "l", [["vessel", 180, 1]]), lore: "Put your heart where you will not find it until you need it." },
  // one after another, and larger than they ought to be: the two halves of the one after them
  volley:    { tier: 1, page: write("And Another", { r: 0.5, sig: [["w", 1.2], ["f", 0.75]], signs: [["throw", 0, 1.4], ["lance", 180, 1], ["invert", 285, 0.8, 0.5], ["many", 90, 1.6], ["each", 235, 1]] }), lore: "He thought that was all of them. So did the next one." },
  housesword:{ tier: 2, page: write("A Sword the Size of a House", { r: 0.55, sig: HOT, signs: [["throw", 0, 2.2], ["vast", 90, 1.6], ["vast", 270, 1.6]], fig: BLADE }), lore: "There is no more of it than there was. There is only more room in it." },
  everyedge: { tier: 4, page: write("Every Edge at Once", everyEdge(EDGES)), lore: "Six, and then one. It is not a gift. It is a page." },
  // drawn badly, and kept anyway. `bad`: nobody ought to be surprised
  nearly:    { tier: 1, bad: 1, page: write("Fireball, Nearly", { r: 0.62, q: 0.16, sig: [["f", 1.3]], signs: [["throw", 0, 1.2], ["burst", 180, 1.4]] }), lore: "He got it right eleven times out of twenty, and is remembered for the others." },
  homework:  { tier: 1, bad: 1, page: badly(write("Homework", { r: 0.6, q: 0.32, sig: "fa", signs: [["afar", 0, 1], ["above", 180, 1.3], ["lance", 90, 1.3], ["draw", 70, 1.1]] }), [["hold", -0.95, -0.9], ["pulse", 0.9, 0.95]]), lore: "Marked, in red: see me. Under it, in another hand: he can't." },
  leaning:   { tier: 3, bad: 1, page: write("The Leaning Star", { r: 0.6, q: 0.36, sig: [["e", 1.2], ["f", 1]], signs: [["afar", 0, 1], ["above", 180, 1.9, 0.5], ["draw", 90, 1.5], ["gather", 60, 0.9], ["gather", 120, 0.8]] }), lore: "It comes down. That was never the difficulty." },
  halfdragon:{ tier: 4, bad: 1, page: badly(write("Half a Dragon", { r: 0.74, q: 0.28, sig: [["f", 1.3], ["d", 0.4]], signs: [["serpent", 180, 1.6], ...mirror("draw", 90, 1), ["gather", 135, 0.4], ["burst", 170, 1, 0.45]], path: prowl }), [["mercy", 1, -1], ["bind", -1, -1], ["seek", -1, 1]]), lore: "She had got as far as the teeth." },
  daggers:   { tier: 3, page: write("Six Knives", { r: 0.55, sig: [["l", 1], ["e", 1]], signs: [["throw", 0, 1.6], ["many", 180, 2.4], ...mirror("seek", 90, 0.7)], fig: dagger }), lore: "The figure was cut from a real knife, once, by someone who had run out of real knives." }
};
/* `fair` is the page as it ought to be, for lessons, for books and for sums. `page` is the one there is: in the hand of whoever wrote it. */
for (const k in PRIMER) { const p = PRIMER[k]; p.fair = p.page; let n = 7; for (const c of k) n = (n * 31 + c.charCodeAt(0)) % 1000003; p.page = inHandOf(p.fair, HAND[k] == null ? 0.8 : HAND[k], n); }
export const PRIMER_IDS = Object.keys(PRIMER);
