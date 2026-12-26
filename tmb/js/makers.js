/* makers.js — whose hands a weapon came out of. Every one of them was made by somebody.
 *
 * Nobody is written on the item: its id, its family and how fine it is are enough to come to the same person every time, on every
 * device, so a sword from an old save has a maker as well (tales.js does the same with its past). Some signed; some left a mark that
 * nobody can put a name to; and the six, and the seventh, are Orsolay's. What you make yourself says so already (item.by).
 *
 * Pure. */
import { BASE, fam } from "./items.js"; import { hashStr, mulberry } from "./util.js";

/* [name, where, families it might be ("" for any), finest-least tier, what is known]. The living ones can be met. */
const NAMED = [
  ["Hob the Ninth", "Hob's Anvil", "sword axe hammer", 0, 2, "There has been a Hob at the first anvil since there was an anvil. The ninth is a Margery, and will hear no more about it."],
  ["Marrable Strake", "the Whetted School", "sword greatsword", 1, 4, "She made it one-handed, having come home with one, and held the work between her knees."],
  ["Osric Fell", "the Whetted School", "sword rapier daggers", 2, 4, "He grinds with his eyes shut, and says that it is the noise which tells you."],
  ["Gudrun Spale, mason", "the Workaday Institute", "hammer tower greatsword", 0, 3, "She borrowed the iron from a wall she had been meaning to take down."],
  ["Big Hamo", "the kitchens of the Whetted School", "axe daggers sickles", 0, 1, "It was for onions. He would like it to be known that it is still very good for onions."],
  ["Wystan Pike", "the kitchens of the Workaday Institute", "spear glaive sickles", 0, 1, "Baker, by trade. The temper is a crust's: hard outside, and a little give in the middle."],
  ["Pardoe Twine", "Windlass", "bow shortbow greatbow tether", 0, 3, "One hair of the maker is in the string. He is bald now, and claims that it was for his art."],
  ["Hettie Bodkin", "the Workaday Institute", "rapier sickles buckler", 1, 3, "She was a laundress. A rapier, she said, is only a good needle, and people are only cloth."],
  ["Bettany of Lantern Row", "Corrin", "staff wand sceptre", 0, 3, "There is a lamp-bracket in the head of it, painted over. She never could make a thing that was no use after dark."],
  ["Sister Amabel Root", "Solenne", "staff wand sceptre buckler", 1, 4, "She put a prayer in the socket before the head went on. It is a short one, and mostly concerned with ducking."],
  ["The brothers Ansel, of Dunmark", "Dunmark", "hammer tower shield axe", 1, 4, "They have not spoken for thirty years. One makes the heads and the other the hafts, and the boy carries them across the street."],
  ["Oriane Vell", "Vantry", "bow greatbow glaive spear", 2, 4, "She works on a platform hung over the drop. What is not good enough she lets go of."],
  ["Tam Pewter", "Merrow", "sword daggers rapier shield", 0, 2, "A tinker, and in no hurry. There is a kettle somewhere with the other half of this metal in it."],
  ["Ysolde Marsh", "Mirehold", "daggers sickles shortbow", 1, 4, "She works by a covered lamp, so that the blade shall not get used to being seen."],
  ["Old Ferris", "the gate of the Whetted School", "spear shield", 0, 1, "The porter. He has had forty years of students leaning on things, and he knows how thick it has to be."],
  ["Corporal Nettle Dunn", "the Lantern Guard", "glaive spear tower", 1, 3, "Made for her own watch, eleven of them, in one winter. This one was turned in at the end of it, clean."]
];
/* Nobody knows. What there is to go on is the mark. */
const NOBODY = [
  ["a small duck", "It is on a great deal of good steel, some of it older than Hob's Anvil, which stamps one too and has never said why."], ["three dots and a line", "The guild has forty things with that on them. No two were made in the same hundred years."], ["a hand with six fingers", "It is thought to be a boast, or else a mistake in the stamp that nobody liked to mention."],
  ["nothing at all", "Where the mark should be the metal has been polished, carefully, by somebody who minded."], ["a door, shut", "People who study such things will not discuss that one at table."], ["a child's drawing of a fish", "Cut in while it was hot. The smith either had a child on the bench, or did not have one any more."],
  ["your own initials", "You have never seen it before. It is quite a common pair of letters."], ["the word SORRY", "Very small, under the grip, where only whoever mended it would have found it."]
];
const ORSOLAY = { f: "Her first. It cost her her temper, and she said that she did not miss it.", w: "It took a year. She lent it a grief so that it would hold an edge, and never got it back.", a: "It cost her voice. After it she wrote everything down.", e: "She did not make it so much as talk it into it. It listened. It has not forgiven her.", l: "It cost her sight, all but the gold.", d: "It asked for nothing, and she knew then what she had been making them for.", seventh: "Nobody was told of it. She broke it across her own anvil before it could ask." };

/** Who made this: { name, mark, at, line, known }, or null for what is not a weapon. */
export function makerOf(i) {
  const b = i && BASE[i.k]; if (!b || (b.slot !== "weapon" && b.slot !== "second")) return null; if (i.el) return { name: "Orsolay, the sixth smith", at: "the forge by the Scar", line: ORSOLAY[i.el] || ORSOLAY.seventh, known: true }; if (i.by) return { name: i.by, at: "", line: "", known: true, yours: true };
  const r = mulberry(hashStr("by" + i.id + i.k)), l = NAMED.filter((m) => i.t >= m[3] && i.t <= m[4] && m[2].split(" ").some((f) => f === i.k || f === fam(i.k) && !BASE[i.k].like)); if (l.length && r() < 0.62) { const m = l[Math.floor(r() * l.length)]; return { name: m[0], at: m[1], line: m[5], known: true }; }
  const n = NOBODY[Math.floor(r() * NOBODY.length)]; return { name: "", mark: n[0], at: "", line: n[1], known: false };
}
export const MAKERS = NAMED.map((m) => m[0]);
