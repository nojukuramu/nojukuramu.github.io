/* scripts.js — Magic Scripts and the canvases they are on: what each is worth, who wrote it, and how much of it is left.
 *
 * A circle is only a drawing (magic/compile.js), and a drawing has to be on something. What it is on is an item, held in a hand
 * and cast from there. MAGIC.md, section 14, is the why of it: ink that magic goes through wears thin, and cloth that magic goes
 * through learns the way. So a script that has been spoken for two hundred years is locked, because the groove is in the weave
 * and moving the ink moves nothing; and faded, because the ink has mostly gone. The stronger it is, the more has gone through it,
 * and the less there is to read. Rank is how much has gone through.
 *
 * Your own are on a canvas you brought, in fresh ink, and can be drawn over as often as you like.
 *
 * Pure. */
import { PRIMER } from "./magic/primer.js"; import { compile, emptyPage } from "./magic/compile.js"; import { mulberry, hashStr, clamp } from "./util.js";

export const RANKS = ["E", "D", "C", "B", "A", "S"];
export const RANK = [
  { col: "#b9b4a8", left: 0.94, lvl: 1, worth: 40, line: "Copied last year, by somebody in a hurry." }, { col: "#6fbf78", left: 0.8, lvl: 4, worth: 110, line: "The ink has browned. You can read all of it, slowly." }, { col: "#4f9be8", left: 0.64, lvl: 10, worth: 300, line: "Thin where the pen turned. Some of the small strokes have gone." },
  { col: "#b17bf0", left: 0.47, lvl: 18, worth: 820, line: "More stain than line. Tilt it to the window." }, { col: "#f0b23c", left: 0.32, lvl: 27, worth: 2300, line: "You would take it for a blank, if it did not hum." }, { col: "#ff7a5c", left: 0.2, lvl: 38, worth: 6200, line: "There is nothing on it. Put your hand flat on the cloth, and wait." }
];
/** What a page of your own can be drawn on: how much strain it carries, and what it is. */
export const CANVAS = [
  { name: "Rag canvas", col: 0xcdbb93, hold: 7, cost: 12, need: [["flax", 3]], line: "Shirts, mostly. Boiled, beaten and pressed flat.", tale: "Every scribe in Aurel began on rag. The Workaday Institute gets through eleven miles of it a year, and will tell you that nobody has yet found a cheaper way to be wrong." },
  { name: "Linen canvas", col: 0xe2d6b4, hold: 10, cost: 48, need: [["flax", 5], ["resin", 1]], line: "It takes the ink and gives a little of it back.", tale: "Woven at Tansy Green from the blue fields, and sized with pine. The weavers hum while they work, all on one note, and the cloth holds that note a while. It is why linen does not mind being told things." },
  { name: "Vellum canvas", col: 0xefe2c0, hold: 14, cost: 170, need: [["hide", 4], ["salt", 1], ["dust", 1]], line: "It was a wall once, between an animal and the weather.", tale: "Law four says inside and outside are only a wall apart. Skin has been that wall already, and does not need the job explained. The Whetted School will use nothing else." },
  { name: "Moonsilk canvas", col: 0xc9cfee, hold: 19, cost: 560, need: [["silk", 3], ["moonbell", 1]], line: "Folded, it weighs what a thought weighs.", tale: "Spider's work and a night flower's dye. Mirehold hangs it out only when there is no wind and nobody is looking. A line drawn on it settles by itself, like a cat." },
  { name: "Dawnweave canvas", col: 0xf8efd8, hold: 26, cost: 1900, need: [["frostlily", 1], ["sunpetal", 3], ["goldsap", 1]], line: "It is warm on the side you have not drawn on.", tale: "Orsolay had seven sheets of it. Six carried the dragons. She handed back the seventh with nothing on it, and the weaver, who had never been given anything back before, had it framed." }
];
const own = (s) => s.trim();
/* rank, whose hand, and what is told about it. */
const T = {
  fireball: [0, "Everybody", "It has no author. The Unbroken Ring once offered a prize for the oldest copy, and was sent four hundred, each from a grandmother."],
  vigour: [0, "The harvest crews of Corrin", "Sung before it was drawn. The scribe who took it down asked them to sing it slower, and was told that slower was how you got a hernia."],
  mending: [0, "The Vigil, Solenne", "The first page a novice copies, and the last. When one of the Vigil dies, the copy they made on their first day is put in with them. The handwriting is always worse than they remembered."],
  lantern: [0, "Bettany of Lantern Row", "Forty lamps, and a child who was afraid of the thirty-ninth. She drew a light that would walk beside her. It is still the only page in the Row that nobody charges for."],
  gust: [0, "A miller at Aldermill", "Drawn on a still day by a man with nine sacks to grind and no patience. It took the sails off. The page was kept, as it had plainly worked."],
  quench: [0, "The thatchers' guild", "Every thatcher carries one folded in the hat. By custom the hat is the first thing thrown, and the page is remembered a moment later."],
  tailwind: [1, "Pardoe Twine, of Windlass", "He had been throwing gusts off the cliff for a year before it came to him to turn round."],
  haste: [0, "The courier guild", "Counted out each morning and counted back each night. One has been missing since Quiet 212. The guild believes its runner is still going."],
  stoneskin: [0, "Stonemarch nurseries", "Pinned inside the coat, on the left. Children who have worn one long enough stop looking down, and it is generally agreed that this is the real trouble with it."],
  icelance: [2, "Ansgar Holt, of the Whetted School", "He was asked for something that would go through a door. He turned a fire on its head and gave them something that went through the door, the hall and the kitchen. He is said to have stood looking at the hole for some time, and then gone to see if the cook was all right."],
  spark: [2, "Professor Anselm Crake", "Fire and air of one weight, and nothing to hold them. He proved it on paper, then on a kite, then on the launderers' washing line. The Silver Compass has a small scorch on it."],
  wall: [1, "Gudrun Spale, mason", "She called it borrowing. You put up tonight what you mean to build tomorrow, and sleep behind it. There are walls in Dunmark she is thought to have forgotten to give back."],
  lava: [2, "The Kiln, by dictation", "Three men sat on the lip of the Kiln for a season and wrote down what it did. Two agreed on everything. The third's notes stop on a Tuesday."],
  fog: [1, "Nobody at the border", "Nobody wrote it, nobody sells it, and nobody has ever crossed the Duskfen toll road by means of it. This was said to the scribe by eleven people in the same words."],
  spike: [2, "The Under-King's quarrymen", "Why make a stone, they reasoned, in a quarry? The page takes what is lying there and puts a point on it. They were asked who the point was for, and went back to work."],
  flameblade: [1, "Dame Ilse Harrow", "For the steel and not for the hand. Her own copy has a burn across the corner in the shape of four fingers, from before she added the note."],
  leapfire: [2, "The Whetted School, third form", "Set as an exercise: strike somebody on the far side of the yard without crossing it. Eleven pupils threw the sword."],
  thorns: [2, "Rhosyn Vey", "She was small, and in her third year, and there were four of them. It asks nothing of you but to be hit. She became Rector's prefect the same week."],
  cloak: [0, "The Duskfen, all of it", "The Fen folk do not call it hiding. They say the dark is asked to stand a little closer, and being polite, it does."],
  seeker: [2, "A widow of the Vigil", "She drew small lights to go and find her husband among the hollow. They found him. They went on finding him. She would like people to know what it is they are looking for."],
  mine: [2, "Hob, of Hob's Anvil", "To keep foxes from the hens. It kept off the foxes, the hens, and Hob."],
  feather: [0, "Pardoe Twine, of Windlass", "Tested on a cheese, a dog, and himself, in that order. The dog was reported to have enjoyed it."],
  lifeline: [3, "Sister Amabel Root", "Held in the hand it does nothing whatever, until the moment it does everything. She made nineteen, for nineteen of the Lantern Guard. Seventeen came home to give them back."],
  ember: [2, "Dame Ilse Harrow", "A door in the hilt. What was put into the sword may be asked to leave. She used to say that this was good manners, and that most swords had none."],
  eater: [4, "Merrit Oake, Canon of the Inner Side", "He wished to be left alone to read. Everything thrown at the dome goes in, and he found that he was never tired again, and then that he could not bear to come out. They pass him his meals. The dome has them too."],
  drink: [2, "Merrit Oake, Canon of the Inner Side", "His first page, and the one that ought to have warned them. In through the ribs. He wrote underneath: *there is so much of it.*"],
  pour: [1, "The Whetted School", "What is in the arm goes into the steel, and a tenth is lost on the way. The School has spent a century looking for the tenth."],
  allout: [3, "Unsigned", "Found folded in a gauntlet on the Scar road. All the doors at once. Whoever drew it had written the date at the top, neatly, and nothing at the bottom."],
  latefire: [2, "Odile Farrant, Rector", "She held that a sentence ought to be allowed to change its mind. It leaves you as a stone, and thinks better of it."],
  splinter: [3, "Ansgar Holt", "The Lance again, eleven years on. He had been asked for something that would stop at the door. This was as near as he could bring himself."],
  tieline: [1, "Marnie Loft, night porter", "She was tired of carrying the ladder. Hang one, hang the next, and the light runs between. Professors have since found that other things run between."],
  meteor: [5, "Unsigned", "The Scar is what is left of the first one. Every copy is a copy of a copy, and there is no original, and the Unbroken Ring has stopped asking where the first copyist was standing. It was not drawn by anybody, they say. It was *seen*."],
  dragon: [4, "Orsolay, for the Tide", "Before the six swords there were six pages. She needed something that would hold a door shut and never sleep, and she drew the river as it looks from underneath. It was beautiful, and it would not stay. The Tidewold still leaves the sluice open for it one night a year."],
  hole: [5, "Six hands, one of them left", "Six drew it, each a sixth, so that nobody would have to have drawn it. One came home. Asked how many of them there had been, he counted on his fingers, and went on counting."],
  storm: [4, "The Kite Council, Galespire", "Weather by committee. It took them nine years, as each member wanted the thunder in a different place. It is the only thing they have ever finished."],
  pillar: [4, "The founders of Solenne", "Three words are cut under the first one, where a shadow falls across them once a year. The Vigil will tell you that the words are not there."],
  blizzard: [5, "Corrin, in the bad year", "Cast once, over the orchards, to stop an army of hollow at the wall. It stopped them. It stopped the orchards. In spring the snow went, and there they stood in rows, both of them, and nobody could tell which had been waiting for the other."],
  regrowth: [3, "P. Lisle and the second year", "Two spells in one place, by accident, on a compost heap. The heap was given an honorary degree."],
  acre: [2, "The student with the slate, Workaday Institute", "The Committee of the Fields had carried a motion that a field could not be watered by circle, and it could not. She went home and asked what waters a field when nobody is trying. It took her a winter of looking up."],
  longway: [4, "Professor Anselm Crake", "He had proved lightning on a washing line in his youth, and was proud of it. Then a farm student showed him a wet turnip field. He added one ring to her three, said that she had been first, and had it put on the wall under her name. She asked him to take it down."],
  washday: [2, "The laundresses of Galespire", "Forbidden twice. The council's order speaks of an unauthorised interference with the weather. The laundry's reply was hung on a line across the square, one letter to a sheet, and said WHAT WEATHER."],
  gatecomes: [2, "A drover on the Barrowmead road", "He had eighty head of cattle, one dog, and bandits at both ends. He says that he only wanted something that would get there before he did."],
  stonefruit: [2, "The pastry-cook at the Sable Tower", "She had been putting surprises in the middle of things for thirty years. The kitchen was asked to help with the siege, and she said that it was no different from cherries."],
  archway: [2, "Two masons of Corrin", "One held that a wall was a wall. The other had once been on the wrong side of one with her shopping."],
  sheepfold: [1, "A shepherd above Tansy Green", "The line is not joined up because she was called away. When she got back the sheep were in it, and she has always said since that it was meant."],
  coatback: [2, "A tailor of the Rue of Needles, Solenne", "Made for a tax collector, who had asked for something that would discourage people from taking hold of his lapels. It is lined in silk. The silk is always ordered separately, afterwards."],
  secondstep: [2, "Halloran Peck, steeplejack", "He put his foot out for a rung that had been there on the Tuesday. He says the page came to him on the way down, and that he had a good deal of time."],
  onefire: [3, "The stokers of the Hearthland Line", "A shovelful that has heated the boiler can still warm the cab, and what has warmed the cab will boil an egg on the shovel. Nobody on the footplate saw why a mage should throw his away after one go."],
  cellar: [3, "The lamplighter at Vantry Head", "She was struck four times in one winter, and grew tired of being surprised. The fifth, she says, was more like company."],
  keepoff: [2, "A cooper's widow, Barrowmead", "Goods had been walking out of the yard at night. She did not put up a notice, since they had not read the last one."],
  parting: [4, "Unsigned", "Found folded in the scabbard of a very polite man who had lost eleven duels in a row, and outlived everybody he lost to."],
  secondwind: [2, "Sister Amabel Root, the Infirmary", "She got tired of sending people out mended and having them back by supper. So she sent some of it out with them, where they could not get at it."],
  daggers: [3, "Somebody out of knives", "The figure is traced round a real one. You can see where the pencil slipped at the tip, and all six of them still have the slip."],
  firedragon: [4, "Orsolay, for the Hearth", "The first of the six. She drew it in winter, by a poor fire, and she drew what she wanted. It went three times round the forge, looked at the door it was meant to guard, and lay down on the hearth. She made the Ember Blade out of what was left when it had burned down."],
  galedragon: [4, "Orsolay, for the Gale", "She never saw it. She knew the page had worked because the forge had no roof. The Kite Council keeps an empty chair, tied down, in case it wants to sit in."],
  earthdragon: [4, "Orsolay, for the Stone", "Dunmark says it is still down there, in the deepest gallery, and that it is what knocks. Orsolay said only that it was the one that listened, and that it had not liked what it was asked to do."],
  dawndragon: [5, "Orsolay, for the Light", "It would not go near the door. It went instead to everybody in the village who was ill, one after another, and by morning it was gone and they were not. She did not draw a mending spell. She wrote that down twice."],
  nightdragon: [5, "Orsolay, for the Dark", "The sixth, and it did what it was told. It lay down across the door in the dark, and on the third night she heard it singing to what was on the other side. She rubbed it out herself. Then she lit the forge and began on the swords."],
  frostwyrm: [4, "A copyist at Merrow", "He was set to copy the Tide's dragon, one hard January, with a fire at his elbow. The fire got into the page upside down. The Tidewold says it is a different animal. It is only the same one, cold."],
  thunder: [3, "The bell-founders of Vantry", "They had wanted a bell that could be heard in Corrin. They cast it. It was heard in Corrin. There is no bell."],
  drums: [4, "The hill drummers, above Windlass", "Seven of them went up in the great storm to drum it away, and it kept time with them. By morning it was doing the drumming. They came down deaf, and very pleased."],
  comet: [4, "The Mirror observatory", "It passes every eighty-one years. A young astronomer worked out the hour, and an old one worked out the place, and they drew it that night so as to be able to say that they had meant to."],
  ashfall: [4, "The third man at the Kiln", "Those are the notes that stop on a Tuesday. Somebody has pressed them flat and finished them, in the same hand, a good deal later."],
  ringfire: [0, "Drovers of the Hearthlands", "Drawn round the herd and not round the drover, for four hundred years. Then a drover was asked by a wolf."],
  quicksand: [1, "The Lockmother's ditchers", "It is for getting carts *out*, they say. You cast it, and everybody leaves the cart and helps."],
  fireflies: [1, "The Lantern Children", "They were not allowed fire and they were not allowed out. So they made something that was a little of each, and let it go round them on the step."],
  swallows: [2, "The kite schools of Vantry", "One for each of the children who went over the edge in the year of the short ropes. They are let go every spring. They have always come back, until this last year, when there were ten."],
  sunspear: [2, "The Lantern Guard", "The hollow turn to face it, and lower their hands. The Guard are trained to throw it all the same. It is not a part of the training anyone enjoys, and nobody has ever dropped out over it, and nobody will say why."],
  rootcage: [2, "A gardener at the World Tree", "She asked the roots to keep hold of something for her for a minute. They were delighted. Nobody had ever asked them for anything so short."],
  tideedge: [2, "Merrow harbour pilots", "To clear weed from the bar. It has cleared the weed, the bar, and in one case the tavern, which was also called the Bar."],
  blackcandle: [3, "The Unlit Altar", "Lit for whoever has nobody to light one. Stand near it and you are warm, and cannot see your hand. There have been a great many lit lately, and the altar has no staff."],
  undertow: [3, "The Under-King's surveyors", "They were measuring how deep the shafts go. The plumb line went out sideways. They wrote down which way."],
  glassgarden: [3, "A glazier of Solenne", "She made windows for the White City all her life, and flowers for herself in the evenings, and one evening some people came to the house who should not have. The house is still there. You can see it glitter from the road."],
  furnace: [1, "The third man at the Kiln", "He wrote down what it did, and after a while he wrote down how. The page is singed on the far side, as if by somebody reading it aloud."],
  cough: [1, "A miller at Aldermill", "The same one. He had learned about wind. The next year he learned about flour, and a lamp. The page was found on a roof two fields away, and he was found beside it, very interested."],
  millwheel: [2, "Gudrun Spale, mason", "Three men and a mule had not been able to shift the stone. She drew it a hill. The Workaday Institute has moved its lecture theatre since, although only a little, and not on purpose."],
  teeth: [2, "Ansgar Holt, of the Whetted School", "He had promised the cook that nothing of his would ever again go through the kitchen. It comes up in the yard now. The cook has asked him to stop promising things."],
  pursing: [2, "The market wardens of Merrow", "For runaway geese. It has been used on a strike, a wedding, and one extremely surprised choir."],
  nearly: [0, "Josse, aged nine", "He sold it to a pedlar as a real one. In a way it is. It is the most copied mistake in the Hearthlands, since it works, and since nobody who had it go wrong was ever in a state to send it back."],
  homework: [1, "A second-year at the Unbroken Ring", "Professor Crake kept it in a lead box, to show to first-years. The box is still there. There is a hole in it, and in the desk, and in the floor of the room below."],
  leaning: [3, "Unsigned, but we all know", "It was drawn on the deck of a ferry in a swell, on a bet. The bet was won. There are two islands now where the chart has one."],
  halfdragon: [4, "Orsolay's, and thrown away", "This is a page she crumpled. Somebody flattened it out. Everything that is wrong with it she put right in the next one, and you can see her noticing: there is a word in the margin that the guild prints as a row of dots."],
  volley: [1, "Bertle Sloe, Lantern Guard, second watch", "Four of them were coming up the stair, and it is a narrow stair. He sent four icicles down it one behind another, and turned his wrist a little for each. He was asked to teach it, and said that you just keep pointing."],
  housesword: [2, "Tamsin Spale, a smith's girl of Hob's Anvil", "She had iron for a table knife and wanted a sword. She drew the knife larger, and did not add any iron. It goes through a row of men like a draught, and none of them is as badly cut as he might have been."],
  everyedge: [4, "Dame Ilse Harrow", "She has never sold it, and she has never said it was secret. Six for the ones that Orsolay made, and one for the one that was broken. She says the hard part was finding cloth that would put up with it, and that in the end it was the ink."],
  quietword: [3, "Light and Dark, by agreement", "Two rival houses of Mirehold each drew half, neither trusting the other with the whole. It unmakes magic and touches nothing else. When it was finished they found they had nothing left to fight with, and went to supper."]
};
/** What is known of a script, by its name in the primer. */
export const taleOf = (k) => { const t = T[k]; return t ? { rank: t[0], hand: t[1], tale: own(t[2]) } : { rank: 0, hand: "Unsigned", tale: "" }; };
export const rankOf = (k) => taleOf(k).rank;
/** Never found, only given: the dragons, by the Blade each was drawn for. */
/* The pages Pip's lessons are taught with (lessons.js). Given for doing the lesson they are in; and anybody who would sooner not can buy one (trade.js) or take it off something that was carrying it
   (finds.js). The dragon in the last lesson is not here: she comes with a Blade and no other way. */
export const TAUGHT = ["fireball", "vigour", "quench", "mending", "gust", "lantern", "ringfire", "tailwind", "cough", "wall", "icelance", "spark", "thunder", "meteor"];
export const DRAGON_OF = { f: "firedragon", w: "dragon", a: "galedragon", e: "earthdragon", l: "dawndragon", d: "nightdragon" };
const GIVEN = new Set([...Object.values(DRAGON_OF), "everyedge"]); // the last is Dame Ilse's to give (scholars.js)

/* ---------------- one of them, as a thing ---------------- */
const RARE = [0, 1, 2, 3, 4, 4], ON = [0, 1, 2, 3, 4, 4]; // how fine a thing it is, and what it was copied on
export const looksOf = (k) => { const r = rankOf(k); return { t: ON[r], r: RARE[r] }; };
/** The least canvas that will carry this much strain, or -1. */
export const leastFor = (strain) => CANVAS.findIndex((c) => strain <= c.hold);
/** What a script says: the primer's own page for a found one, yours for yours. */
export const pageOf = (i) => (i.src ? PRIMER[i.src].page : i.page || (i.page = emptyPage("Untitled page")));
export const scriptRank = (i) => (i.src ? rankOf(i.src) : null);
/** How much of the ink is still there: all of it, on a page of your own. */
export const inkLeft = (i) => (i.src ? RANK[rankOf(i.src)].left : 1);
/** The reading of it, with as much missing as there is. */
export function legible(i) { const t = compile(pageOf(i)).text, a = inkLeft(i); if (a > 0.7) return t; const r = mulberry(hashStr(i.src || "")); return t.split(" ").map((w) => (r() < a * 1.25 ? w : ".".repeat(clamp(w.length, 2, 6)))).join(" "); }
/** A steadier hand than yours was meant to hold this: what it costs you over the odds, and how much longer it takes. */
export const strange = (i, lvl) => (i.src ? Math.max(0, RANK[rankOf(i.src)].lvl - lvl) * 0.025 : 0);

/** A groove fills before anything comes out of the end of it, and the deeper it is worn the more that takes: what a rank adds to the price. Your own pages have none. */
export const GROOVE = [0, 0, 0.05, 0.1, 0.18, 0.28], deep = (i) => (i.src ? 1 + GROOVE[rankOf(i.src)] : 1);

/* ---------------- finding them ---------------- */
/* How likely each rank is, by how bad the country is: the middle of the bell walks up the ranks as the level does. */
export function rankFor(lvl, luck, rnd) { let mid = 0; while (mid < 5 && RANK[mid + 1].lvl <= lvl) mid++; const q = rnd() - (luck || 0) * 0.16; return clamp(q < 0.05 ? mid + 1 : q < 0.42 ? mid : q < 0.8 ? mid - 1 : mid - 2, 0, 5); }
/** One of that rank or, failing any, the next below: something not had yet, if there is such a thing. has(k): whether you have it. */
export function findScript(rank, has, rnd, given) { for (let r = rank; r >= 0; r--) { const l = Object.keys(PRIMER).filter((k) => rankOf(k) === r && (given || !GIVEN.has(k))), n = l.filter((k) => !has(k)); if (n.length) return n[Math.floor(rnd() * n.length)]; } const l = Object.keys(PRIMER).filter((k) => rankOf(k) === rank && (given || !GIVEN.has(k))); return l[Math.floor(rnd() * l.length)] || "fireball"; }
