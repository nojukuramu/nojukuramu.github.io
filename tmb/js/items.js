/* items.js — things, and what wearing them makes of you.
 *
 * There are no classes. There are six tempers on a wheel, and everything you wear, upgrade or spend a level on leans you
 * towards one of them:
 *
 *            Bulwark
 *      Grace         Blade
 *      Arcane        Shadow
 *             Hunt
 *
 * Neighbours agree: Shadow and Hunt is an assassin with a bow, Grace and Bulwark is a paladin, and each half works at
 * most of its strength. Opposites do not: plate and longbow, robes and greatsword, and each half is worth about half.
 * Nobody is refused anything; nobody is best at everything; and the way back is as long as the way you came, because it
 * is made of gear you upgraded and points you spent. focus() below is the whole of the rule.
 *
 * Pure. */
import { clamp, mulberry } from "./util.js"; import { PRIMER } from "./magic/primer.js"; import { cleanPage } from "./magic/compile.js"; import { CANVAS, RANK, rankOf, looksOf, pageOf } from "./scripts.js";

export const TEMPERS = ["bulwark", "blade", "shadow", "hunt", "arcane", "grace"];
export const TEMPER = {
  bulwark: { name: "Bulwark", color: "#c9a26a", line: "Stand there.", gives: "health, armour, carrying" },
  blade: { name: "Blade", color: "#e0644a", line: "Go there.", gives: "blows, launches" },
  shadow: { name: "Shadow", color: "#9a7be0", line: "Be gone.", gives: "criticals, speed, quiet" },
  hunt: { name: "Hunt", color: "#7fbf5a", line: "Wait for it.", gives: "arrows, breath" },
  arcane: { name: "Arcane", color: "#5a9cf0", line: "Let it out.", gives: "magic outside you, mana" },
  grace: { name: "Grace", color: "#f0cc62", line: "Keep it in.", gives: "magic inside things, mending" }
};
const DEG = Math.PI / 3;
/** How well each temper works beside the others: 1 when it is all you are, about .87 shared with a neighbour, about .5 with its opposite. */
export function focus(sum) {
  let t = 0; for (const k of TEMPERS) t += sum[k] || 0; const out = {};
  TEMPERS.forEach((k, i) => { if (!t) { out[k] = 1; return; } let f = 0; TEMPERS.forEach((q, j) => { f += (sum[q] || 0) / t * Math.cos((i - j) * DEG); }); out[k] = clamp(0.5 + 0.5 * f, 0.36, 1); });
  return out;
}

/* ---------------- what there is ---------------- */
export const RARITY = [["Common", "#b9b4a8"], ["Fine", "#6fbf78"], ["Rare", "#4f9be8"], ["Relic", "#b17bf0"], ["Legend", "#f0b23c"]];
export const SLOTS = ["weapon", "second", "head", "chest", "hands", "feet", "cloak"];
export const SLOT_NAME = { weapon: "Main hand", second: "Off hand", head: "Head", chest: "Body", hands: "Hands", feet: "Feet", cloak: "Cloak" };
const METAL = [["Iron", 0x8a8d96, 0x7a5a3a], ["Steel", 0xb8c2d0, 0x8a6a40], ["Tideforged", 0x8fbccc, 0xc0a860], ["Skysteel", 0xc4d4f4, 0xd8b45a], ["Bladeglass", 0xe8f0ff, 0xf0c860]], HIDE = [["Hide", 0x7a5a42, 0x5a4030], ["Boiled", 0x5f4232, 0x8a6a44], ["Wyrmhide", 0x3f6a5c, 0xa08a50], ["Nightskin", 0x3a3450, 0x9a86c8], ["Gauntling", 0x2c2a3c, 0xc8d0f0]], CLOTH = [["Homespun", 0xa8967a, 0x7a6448], ["Wool", 0x5a7aa0, 0xd8ccb0], ["Silk", 0x8a4a78, 0xe8c878], ["Moonsilk", 0x4a56a0, 0xd8e0f8], ["Dawnweave", 0xf0e6d0, 0xe8b440]];
export const BASE = {
  sword: { slot: "weapon", name: "Sword", mat: METAL, tempers: { blade: 4 }, dmg: 15, w: 3, line: "The honest answer." },
  greatsword: { slot: "weapon", name: "Greatsword", mat: METAL, tempers: { blade: 3, bulwark: 2 }, dmg: 27, w: 7, line: "For people who only want to say it once." },
  spear: { slot: "weapon", name: "Spear", mat: METAL, tempers: { blade: 3, hunt: 2 }, dmg: 17, w: 4, line: "Distance is a kind of armour." },
  daggers: { slot: "weapon", name: "Knives", mat: METAL, tempers: { shadow: 5 }, dmg: 9, w: 1.5, line: "Two arguments at once." },
  bow: { slot: "weapon", name: "Bow", mat: [["Ash", 0x8a6a44, 0x5a4030], ["Yew", 0xa86a3a, 0xd8b45a], ["Tidewillow", 0x6a8a7a, 0xc0d8c8], ["Skyhorn", 0xd8d0c0, 0x6a7fb0], ["Heartwood", 0xc89050, 0xf0c860]], tempers: { hunt: 5 }, dmg: 24, w: 2, line: "The arrow has already decided. You are only letting it go." },
  staff: { slot: "weapon", name: "Staff", mat: [["Hazel", 0x7a5a3a, 0xb8a080], ["Rowan", 0x8a4a34, 0xd8b45a], ["Coral", 0xd88a80, 0x8fd8d8], ["Stormwood", 0x5a6a8a, 0xc8d8ff], ["Starfall", 0x3a3450, 0xf0d890]], tempers: { arcane: 5 }, dmg: 9, w: 2, line: "Somewhere to lean while you think." },
  shield: { slot: "second", name: "Shield", mat: METAL, tempers: { bulwark: 5 }, arm: 9, w: 5, line: "A door you can carry." },
  tether: { slot: "second", name: "Tether", mat: METAL, tempers: { hunt: 3, shadow: 1 }, w: 2, worth: 9, line: "A hook on a line of your own mana. It bites, it pulls, and it drinks mana and breath for as long as you hang on." },
  plate_head: { slot: "head", name: "Helm", style: "plate", mat: METAL, tempers: { bulwark: 3 }, arm: 6, w: 4 }, plate_chest: { slot: "chest", name: "Plate", style: "plate", mat: METAL, tempers: { bulwark: 6 }, arm: 16, w: 12 }, plate_hands: { slot: "hands", name: "Gauntlets", style: "plate", mat: METAL, tempers: { bulwark: 2, blade: 1 }, arm: 4, w: 3 }, plate_feet: { slot: "feet", name: "Sabatons", style: "plate", mat: METAL, tempers: { bulwark: 3 }, arm: 5, w: 4 },
  mail_head: { slot: "head", name: "Coif", style: "mail", mat: METAL, tempers: { blade: 2, bulwark: 1 }, arm: 4, w: 2.5 }, mail_chest: { slot: "chest", name: "Mail", style: "mail", mat: METAL, tempers: { blade: 4, bulwark: 2 }, arm: 11, w: 7 }, mail_hands: { slot: "hands", name: "Mail Gloves", style: "mail", mat: METAL, tempers: { blade: 3 }, arm: 3, w: 1.5 }, mail_feet: { slot: "feet", name: "Greaves", style: "mail", mat: METAL, tempers: { blade: 3 }, arm: 3.5, w: 2.5 },
  leather_head: { slot: "head", name: "Cap", style: "leather", mat: HIDE, tempers: { hunt: 2, shadow: 1 }, arm: 2.5, w: 1 }, leather_chest: { slot: "chest", name: "Jerkin", style: "leather", mat: HIDE, tempers: { shadow: 3, hunt: 3 }, arm: 7, w: 3.5 }, leather_hands: { slot: "hands", name: "Bracers", style: "leather", mat: HIDE, tempers: { hunt: 3 }, arm: 2, w: 0.8 }, leather_feet: { slot: "feet", name: "Soft Boots", style: "leather", mat: HIDE, tempers: { shadow: 3 }, arm: 2, w: 1 },
  robe_head: { slot: "head", name: "Hood", style: "robe", mat: CLOTH, tempers: { arcane: 3 }, arm: 1, w: 0.4 }, robe_chest: { slot: "chest", name: "Robe", style: "robe", mat: CLOTH, tempers: { arcane: 6 }, arm: 3, w: 1.5 }, robe_hands: { slot: "hands", name: "Wraps", style: "cloth", mat: CLOTH, tempers: { arcane: 3 }, arm: 0.8, w: 0.3 }, robe_feet: { slot: "feet", name: "Slippers", style: "robe", mat: CLOTH, tempers: { arcane: 3 }, arm: 0.8, w: 0.4 },
  vest_head: { slot: "head", name: "Circlet", style: "cloth", mat: METAL, tempers: { grace: 3 }, arm: 1.2, w: 0.4 }, vest_chest: { slot: "chest", name: "Vestment", style: "cloth", mat: CLOTH, tempers: { grace: 5, bulwark: 1 }, arm: 5, w: 2.4 }, vest_hands: { slot: "hands", name: "Ribbon Wraps", style: "cloth", mat: CLOTH, tempers: { grace: 3 }, arm: 1, w: 0.3 }, vest_feet: { slot: "feet", name: "Pilgrim Boots", style: "cloth", mat: HIDE, tempers: { grace: 3 }, arm: 1.6, w: 1 },
  cloak: { slot: "cloak", name: "Cloak", style: "cloth", mat: CLOTH, tempers: {}, arm: 1.5, w: 1, line: "Hold jump on the way down. At +5, or with air drawn into it, or cut by Vantry, sprint opens it into wings." },
  /* things for a hand that are neither worn nor swung (scripts.js). A script is { src } off the primer, or { page } of your own; canvases stack, { n }. */
  script: { slot: "hand", name: "Magic Script", mat: CANVAS.map((c) => [c.name, c.col, 0x7a5a3a]), tempers: {}, w: 0.2, line: "A sentence, and something to keep it on." }, canvas: { slot: "hand", name: "Canvas", mat: CANVAS.map((c) => [c.name, c.col, 0x7a5a3a]), tempers: {}, w: 0.1, line: "Nothing, so far." }
};
export const KINDS = Object.keys(BASE).filter((k) => BASE[k].slot !== "hand"); // what can be rolled, forged and sold by the piece
export const isArm = (i) => !!(i && typeof i === "object" && BASE[i.k] && BASE[i.k].slot === "weapon"), isPaper = (i) => !!(i && (i.k === "script" || i.k === "canvas")), STACK = 20;
/* The tether by its make: how far it goes. Throwing it and hanging from it both cost, mana and breath alike (hero.js). */
export const TETHER = { reach: [20, 24, 28, 33, 38], toss: [11, 14], hang: [9, 13], rest: 1.3 };
/* What each weapon does when used. lunge is Hacks' lunge (movement.js o.melee); the rest is this game's. */
export const WIELD = {
  sword: { combo: ["slashR", "slashL", "thrust"], time: 0.4, reach: 2.5, arc: 1.5, lunge: { charge: 0.55, speed: 27, dash: 0.26 }, mul: 1.5 }, greatsword: { combo: ["slashR", "slashL", "over"], time: 0.68, reach: 3.1, arc: 2.1, lunge: { charge: 1.0, speed: 33, dash: 0.34 }, mul: 1.9 }, spear: { combo: ["thrust", "slashL", "thrust"], time: 0.44, reach: 3.5, arc: 0.8, lunge: { charge: 0.9, speed: 38, dash: 0.32 }, mul: 1.8 },
  daggers: { combo: ["slashR", "slashL", "spin", "thrust"], time: 0.26, reach: 2.0, arc: 1.7, lunge: { charge: 0.32, speed: 25, dash: 0.2 }, mul: 1.7 }, staff: { combo: ["cast", "cast", "slashR"], time: 0.42, reach: 2.4, arc: 1.4, lunge: { charge: 0.8, speed: 20, dash: 0.22 }, mul: 1.2 }, bow: { draw: 0.75, speed: 62, lunge: null }, fists: { combo: ["slashR", "slashL", "thrust"], time: 0.34, reach: 1.7, arc: 1.2, lunge: { charge: 0.6, speed: 22, dash: 0.22 }, mul: 1.3 }
};
/* What there is to pick up, and what comes off what: [name, a line, price, rarity 0-4, icon]. Monster parts keep these keys; foes.js drops
 * them by name. Rarity is also the tier of what it is made into (craft.js), so a Legend wants something only an S beast carries. */
export const MATS = {
  dust: ["Mana dust", "What magic leaves. Inscribers buy it by the pinch.", 6, 0, "dust"], ore: ["Iron ore", "It rings if you flick it.", 5, 1, "ore"], hide: ["Hide", "Somebody was using this.", 4, 0, "hide"], herb: ["Mendwort", "Bitter. That is how you know.", 4, 0, "leaf"], bone: ["Hollow bone", "Light as a promise.", 8, 1, "bone"], core: ["Living core", "Still warm. Still turning, slightly.", 60, 3, "core"], shard: ["Blade shard", "It hums the same note as the sword it fell from.", 200, 4, "shard"],
  slimegel: ["Slime gel", "It has not finished moving.", 7, 1, "gel"], fang: ["Fang", "The point of a wolf, some say, is the wolf.", 9, 1, "fang"], silk: ["Spider silk", "Stronger than rope, and it remembers knots.", 22, 2, "thread"], stinger: ["Hornet plate", "Black, gold, and still cross.", 20, 2, "fang"], scale: ["Wyrm scale", "Turn it to the light. It looks back.", 65, 3, "scale"], tusk: ["Orc tusk", "Carved with a tally. The tally is of you people.", 24, 2, "fang"], feather: ["Harpy feather", "Let go of it and it goes up.", 9, 1, "feather"], venom: ["Venom", "One drop is a poison. A quarter of a drop is a career.", 26, 2, "drop"], dragonheart: ["Dragon heart", "It beats once a day, at noon, wherever noon is.", 900, 4, "core"], goldsap: ["Golden sap", "The World Tree bled this. It was not angry about it.", 520, 4, "drop"], skyiron: ["Sky-iron", "It fell a long way and has opinions about down.", 75, 3, "ore"], crownshard: ["Crown shard", "Whatever wore this ruled something. It did not have to be nice.", 480, 4, "shard"],
  berry: ["Brambleberry", "One for the bag, one for the mouth. That is the law.", 2, 0, "berry"], cap: ["Penny cap", "The brown ones are safe. This one is brownish.", 3, 0, "cap"], root: ["Ox root", "Tastes of patience.", 3, 0, "root"], reed: ["Reed", "Hollow, straight, and good at listening.", 2, 0, "leaf"], flax: ["Flax", "A field of blue in the morning, a shirt by winter.", 3, 0, "flower"], wood: ["Good timber", "It was a tree. It is still quite proud.", 3, 0, "wood"], resin: ["Pine resin", "Sticks to everything, including the subject.", 5, 0, "drop"], heartwood: ["Heartwood", "The middle of a gold tree, where the summers are kept.", 26, 2, "wood"],
  honey: ["Wild honey", "The bees have been informed.", 9, 1, "drop"], egg: ["Speckled egg", "Somebody will be upset.", 5, 0, "egg"], shell: ["Sea shell", "Hold it to your ear. It is mostly complaints.", 4, 0, "shell"], pearl: ["Pearl", "An oyster's one good argument.", 48, 2, "gem"], fish: ["Silver dace", "Surprised, permanently.", 5, 0, "fish"], moonfish: ["Moonfish", "Only bites when the moon is watching.", 36, 2, "fish"], clay: ["Blue clay", "Soft now. It holds a grudge once fired.", 3, 0, "lump"], salt: ["Rock salt", "Makes everything more like itself.", 4, 0, "lump"], amber: ["Amber", "There is a gnat in it, mid-sentence.", 58, 3, "gem"],
  copper: ["Copper", "Green outside, warm inside.", 3, 0, "ore"], silver: ["Moon silver", "It does not like to be looked at directly.", 22, 2, "ore"], emberbloom: ["Emberbloom", "Pick it by the stem. By the STEM.", 10, 1, "flower"], tidelily: ["Tide lily", "Opens and closes twice a day, wherever you keep it.", 10, 1, "flower"], windseed: ["Windseed", "Weigh it down or weigh it again.", 11, 1, "feather"], sunpetal: ["Sunpetal", "Warm on the side facing you.", 13, 1, "flower"], duskcap: ["Dusk cap", "Eat it and nobody notices you for a while. Including friends.", 12, 1, "cap"], frostlily: ["Frost lily", "It grows where nothing asked it to.", 70, 3, "flower"], moonbell: ["Moonbell", "Rings at midnight. Do not answer.", 24, 2, "flower"], rainrose: ["Rainrose", "Only blooms wet. Sulks otherwise.", 20, 2, "flower"], glowmoss: ["Glowmoss", "It is not light. It is moss that has seen some.", 14, 1, "leaf"],
  game: ["Game meat", "Somebody is going to be very popular at the fire tonight.", 5, 0, "meat"], fowl: ["Wild fowl", "It tastes of weather.", 4, 0, "meat"], fat: ["Good fat", "Boots, lamps, pans, winter: it is on everybody's side.", 5, 0, "lump"], crab: ["Shore crab", "It would like a word. It will not get one.", 4, 0, "shell"], wool: ["Wild wool", "Greasy, warm, and full of small sticks.", 4, 0, "wool"], plume: ["Flight feather", "Most of the way to being an arrow.", 3, 0, "feather"],
  down: ["Down", "There is almost nothing there, and it is keeping your hand warm.", 9, 1, "feather"], antler: ["Antler", "He was going to drop it in spring anyway.", 9, 1, "antler"], horn: ["Curled horn", "A year to each ring. Count them; it is only polite.", 9, 1, "fang"], moonpelt: ["Moonpelt", "Look for it and it is a little to the left of there.", 110, 3, "hide"], stormplume: ["Stormplume", "It is always pointing at the weather.", 110, 3, "feather"], whitehorn: ["Whitehorn", "It rings when nobody has struck it. Something, somewhere, has answered.", 520, 4, "antler"],
  gemf: ["Ember stone", "Warm in the pocket. Do not sit on it.", 34, 2, "gem"], gemw: ["Tide stone", "There is a wave in it that never lands.", 34, 2, "gem"], gema: ["Gale stone", "It hums when the window is open.", 34, 2, "gem"], geme: ["Hill stone", "Heavier than it has any right to be.", 34, 2, "gem"], geml: ["Dawn stone", "Throws no shadow, which is worth checking.", 40, 2, "gem"], gemd: ["Dusk stone", "It is a little further away than it looks.", 40, 2, "gem"]
};
export const GEM_EL = { gemf: "f", gemw: "w", gema: "a", geme: "e", geml: "l", gemd: "d" };
export const POTIONS = { life: ["Red draught", "Tastes of iron and apology.", 18], mana: ["Blue draught", "Tastes of the second before rain.", 16], slow: ["Deep draught", "Drink it before. During will do. Afterwards is only sad.", 26] };
/** The deep draught: for how many seconds, and what comes back in each, of the most you hold and besides. All told, half as much again as a blue one. */
export const BLUE_REST = 20; // seconds before another blue one will stay down: one rescue to a fight
export const SIP = { time: 45, part: 0.015, flat: 1 };

let uid = 1; const newId = () => Date.now().toString(36) + (uid++).toString(36);
export const make = (k, t, r, o) => Object.assign({ id: newId(), k, t: t | 0, r: r | 0, up: 0 }, o || {});
/** A script out of the primer, or one of your own on such a canvas; and blank canvases. */
export const scriptOf = (src) => { const l = looksOf(src); return make("script", l.t, l.r, { src }); }; export const ownScript = (page, t) => make("script", t, 0, { page: cleanPage(page) }); export const canvasOf = (t, n) => make("canvas", t, t, { n: n || 1 });
function cleanPaper(i) { const o = { id: String(i.id || newId()).slice(0, 20), k: i.k, t: clamp(i.t | 0, 0, 4), r: clamp(i.r | 0, 0, 4), up: 0 }; if (i.k === "canvas") return Object.assign(o, { r: o.t, n: clamp(i.n | 0, 1, STACK) }); if (typeof i.src === "string" && Object.hasOwn(PRIMER, i.src)) return Object.assign(o, looksOf(i.src), { src: i.src }); return i.page && Array.isArray(i.page.marks) ? Object.assign(o, { r: 0, page: cleanPage(i.page) }) : null; }
export function clean(i) { if (!i || !BASE[i.k]) return null; if (isPaper(i)) return cleanPaper(i); return { id: String(i.id || newId()).slice(0, 20), k: i.k, t: clamp(i.t | 0, 0, 4), r: clamp(i.r | 0, 0, 4), up: clamp(i.up | 0, 0, 10), nm: typeof i.nm === "string" ? i.nm.slice(0, 40) : undefined, gem: typeof i.gem === "number" ? i.gem : undefined, el: i.el, sail: i.sail ? 1 : undefined, extra: i.extra && typeof i.extra === "object" ? Object.fromEntries(Object.entries(i.extra).filter(([k, v]) => TEMPERS.includes(k) && typeof v === "number").map(([k, v]) => [k, clamp(v, 0, 12)])) : undefined, page: i.page || undefined,
  set: SETS[i.set] ? i.set : undefined, sock: GEM_EL[i.sock] ? i.sock : undefined, ink: i.ink ? clamp(i.ink | 0, 1, 4) : undefined, by: typeof i.by === "string" ? i.by.replace(/[<>&"]/g, "").slice(0, 18) : undefined, glide: typeof i.glide === "number" ? clamp(i.glide, 0.3, 1) : undefined, dye: Array.isArray(i.dye) && i.dye.length === 2 && i.dye.every(Number.isFinite) ? i.dye.map((c) => c & 0xffffff) : undefined, of: MATS[i.of] ? i.of : undefined }; }
export const nameOf = (i) => (i.k === "script" ? pageOf(i).name || "Untitled page" : i.k === "canvas" ? CANVAS[i.t].name + (i.n > 1 ? " × " + i.n : "") : i.nm || BASE[i.k].mat[i.t][0] + " " + BASE[i.k].name) + (i.up ? " +" + i.up : "");
export const WINGS_AT = 5;
const scale = (i) => (1 + i.t * 0.6) * (1 + i.r * 0.11) * (1 + i.up * 0.085);
export const damageOf = (i) => (BASE[i.k].dmg || 0) * scale(i), armourOf = (i) => (BASE[i.k].arm || 0) * scale(i);
/** What it leans you towards. Upgrading a thing leans you further: that is the cost of it. */
export function temperOf(i) { const o = {}, k = 1 + i.t * 0.55 + i.r * 0.25 + i.up * 0.2; for (const q in BASE[i.k].tempers) o[q] = BASE[i.k].tempers[q] * k; if (i.extra) for (const q in i.extra) o[q] = (o[q] || 0) + i.extra[q]; return o; }
/** How much of a page it can hold. */
export const INKS = [null, ["Glow ink", 1], ["Night-blooming ink", 2.2], ["Heart ink", 3.6], ["Golden ink", 5.5]];
export const holds = (i) => Math.round((3.8 + i.t * 1.7 + i.r * 1.8 + i.up * 0.25 + (i.ink ? INKS[i.ink][1] : 0)) * 10) / 10;
export const priceOf = (i) => (i.k === "canvas" ? CANVAS[i.t].cost * (i.n || 1) : i.k === "script" ? (i.src ? RANK[rankOf(i.src)].worth : Math.round(CANVAS[i.t].cost * 0.8)) : Math.round((14 + (BASE[i.k].dmg || 0) * 1.8 + (BASE[i.k].worth || 0) * 2.6 + (BASE[i.k].arm || 0) * 2.6) * Math.pow(2.5, i.t) * Math.pow(1.75, i.r) * (1 + i.up * 0.22)));
/** What a thing is made of, by its class and its metal: what a smith needs to go on improving it. */
export const STUFF = { metal: ["copper", "ore", "silver", "skyiron", "crownshard"], hide: ["hide", "slimegel", "stinger", "scale", "dragonheart"], cloth: ["flax", "feather", "silk", "frostlily", "goldsap"], wood: ["wood", "bone", "heartwood", "amber", "goldsap"] };
export const classOf = (k) => { const m = BASE[k].mat; return m === METAL ? "metal" : m === HIDE ? "hide" : m === CLOTH ? "cloth" : "wood"; };
/** Up to +5 anything will do. After that it wants more of what it is. */
export const upgradeCost = (i) => { const late = i.up >= 5, c = classOf(i.k), top = i.t >= 4; return { coin: Math.round(priceOf(i) * 0.24 * (1 + i.up * 0.45)) + 12, mat: late ? (i.of && MATS[i.of] ? i.of : STUFF[c][i.t]) : c === "hide" ? "hide" : c === "cloth" ? "dust" : "ore", n: late ? (top ? 1 : 2 + Math.floor((i.up - 5) * 0.6)) : 1 + i.t + Math.floor(i.up * 0.7), core: i.up >= 6 ? i.up - 5 : 0, chance: i.up < 5 ? 1 : 1 - (i.up - 4) * 0.1 }; };
const GEM_COL = { f: 0xff7a2e, w: 0x3aa8ff, a: 0x6fe3bd, e: 0xc79a56, l: 0xffd65c, d: 0x9a6bff }, GEMS = [0xff8a3a, 0x4ab0ff, 0x7ff0c8, 0xe0b060, 0xffe28a, 0xa87bff];
/** How it looks: for arms.js or people.js. */
export function lookOf(i) { const b = BASE[i.k], m = i.dye ? [0, i.dye[0], i.dye[1]] : b.mat[i.t], gem = i.sock ? GEM_COL[GEM_EL[i.sock]] : i.gem != null ? i.gem : GEMS[(i.id.charCodeAt(i.id.length - 1) + i.k.length) % 6], d = Math.min(4, i.t + (i.r > 2 ? 1 : 0)); return b.style || i.k === "cloak" ? { style: b.style, a: m[1], b: m[2], t: Math.min(4, d + (b.style === "plate" ? 1 : 0)), glow: i.up >= 8 ? 0.35 : i.up >= 5 ? 0.12 : 0, gem } : { a: m[1], b: m[2], g: 0x4a3428, gem, t: d, el: i.el }; }

const FIRST = ["Quiet", "Last", "Widow's", "Borrowed", "Honest", "Crooked", "Patient", "Hollow", "Ninth", "Unpaid", "Saint's", "Winter", "Morning", "Liar's", "Drowned", "Gilded"], LAST = { sword: ["Answer", "Word", "Tooth", "Vow"], greatsword: ["Verdict", "Door", "Harvest", "Bell"], spear: ["Reach", "Horizon", "Needle", "Reed"], daggers: ["Whispers", "Sisters", "Secrets", "Debts"], bow: ["Breath", "Letter", "Far", "Song"], staff: ["Question", "Lantern", "Weather", "Thought"], shield: ["Porch", "Moon", "Refusal", "Wall"] };
/** Something found. `lvl` is how dangerous the place was, luck 0..1. */
export function roll(lvl, rnd, luck, want) {
  rnd = rnd || Math.random; const q = rnd() - (luck || 0) * 0.12, r = q < 0.012 + lvl * 0.0006 ? 4 : q < 0.05 + lvl * 0.001 ? 3 : q < 0.16 ? 2 : q < 0.42 ? 1 : 0, t = clamp(Math.floor(lvl / 9 + rnd() * 1.25 - 0.35), 0, 4), k = want || KINDS[Math.floor(rnd() * KINDS.length)], i = make(k, t, r);
  if (r >= 2) { i.extra = {}; for (let n = 0; n < r - 1; n++) { const d = TEMPERS[Math.floor(rnd() * 6)]; i.extra[d] = Math.round(((i.extra[d] || 0) + 1 + t + rnd() * 2) * 10) / 10; } } if (r >= 3) i.nm = "The " + FIRST[Math.floor(rnd() * FIRST.length)] + " " + (LAST[k] ? LAST[k][Math.floor(rnd() * 4)] : BASE[k].name); i.gem = GEMS[Math.floor(rnd() * 6)]; return i;
}
export const BLADES = { f: ["The Ember Blade", "greatsword", 0xff7a2e, "It is warm to hold, always, the way a hand is."], w: ["The Tide Blade", "spear", 0x3aa8ff, "It pulls, gently, twice a day."], a: ["The Gale Blade", "bow", 0x6fe3bd, "Not all of them were swords. Orsolay kept that quiet."], e: ["The Stone Blade", "greatsword", 0xc79a56, "You do not lift it. It agrees to come."], l: ["The Dawn Blade", "sword", 0xffd65c, "It gives no light. It was never holding light."], d: ["The Dusk Blade", "daggers", 0x9a6bff, "One of the two is always a little behind the other, as if listening."], seventh: ["The Seventh", "daggers", 0xffffff, "Two halves of a sword that asked to be broken."] };
export function bladeOf(el) { const b = BLADES[el], T = { f: "blade", w: "hunt", a: "hunt", e: "bulwark", l: "grace", d: "shadow", seventh: "grace" }[el]; return make(b[1], 4, 4, { nm: b[0], gem: b[2], el, extra: { [T]: 8 } }); }

/* ---------------- what the parts of beasts do ---------------- */
/* A set is a beast's nature, worn. Two pieces begin it and four finish it. Each leans to one temper and is good at one thing beside,
 * so a set is a reason to be something, not a reason to be everything. mods: added to 1 and multiplied in, or plainly added (PLUS). */
export const SETS = {
  slime: { name: "Slimeward", from: "slimegel", temper: "bulwark", foe: /slime/i, a: 0x5fae7c, b: 0xbdf0c8, two: ["You mend a little faster.", { mend: 0.12 }], four: ["Blows sink in and get lost.", { maxHp: 0.1, armour: 0.1 }] },
  wolf: { name: "Packrunner", from: "fang", temper: "blade", foe: /wolf|gaunt/i, a: 0x6a6460, b: 0xd8d0c4, two: ["You run like something is behind you.", { speed: 0.04 }], four: ["You bite harder and launch farther.", { melee: 0.08, launch: 0.04 }] },
  spider: { name: "Webwalker", from: "silk", temper: "shadow", foe: /spider|brood/i, a: 0x2e2838, b: 0xc8c0d8, two: ["You are harder to notice.", { quiet: 0.1 }], four: ["You find the soft place.", { crit: 0.06 }] },
  orc: { name: "Tallyman's", from: "tusk", temper: "bulwark", foe: /orc|ogre/i, a: 0x5c6a3c, b: 0xe0d4b0, two: ["You carry a fifth more.", {}], four: ["Heavy hands, heavy plates.", { melee: 0.06, armour: 0.1 }] },
  hornet: { name: "Hornetmail", from: "stinger", temper: "hunt", foe: /hornet|bee/i, a: 0x2a2420, b: 0xf0b030, two: ["Your arrows sting.", { bow: 0.06 }], four: ["You are always a moment early.", { haste: 0.06 }] },
  harpy: { name: "Stormfeather", from: "feather", temper: "hunt", foe: /harpy|crow/i, a: 0x8a9ab8, b: 0xf0f4ff, two: ["Deeper breath.", { maxStam: 0.15 }], four: ["Drifting hardly tires you.", { drift: -0.4 }] },
  dragon: { name: "Wyrmheart", from: "dragonheart", temper: "arcane", foe: /dragon|drake|wyvern/i, a: 0x7a2a26, b: 0xf0b04a, two: ["What you throw, lands.", { out: 0.06 }], four: ["There is a furnace in you.", { maxMana: 0.12, out: 0.06 }] },
  wild: { name: "Wildheart", from: "whitehorn", temper: "hunt", foe: /wildheart/, a: 0x8a6a48, b: 0xf4ecd8, two: ["The grass does not mention you.", { quiet: 0.08 }], four: ["You could do this all day, and all night.", { maxStam: 0.18, bow: 0.06, speed: 0.03 }] },
  bough: { name: "Golden Bough", from: "goldsap", temper: "grace", foe: /root|sapling|treant/i, a: 0xe8dcb8, b: 0xf0c040, two: ["Mana rises like sap.", { manaRegen: 0.15 }], four: ["What you keep in, keeps you.", { in: 0.08, mend: 0.18 }] }
};
export const setOfMat = (k) => (k === "scale" ? "dragon" : Object.keys(SETS).find((q) => SETS[q].from === k)) || null;
const PLUS = { wardF: 1, wardC: 1, crit: 1, haste: 1, quiet: 1, airHold: 1, skinHold: 1 };
/** How many pieces of each set are on. */
export function setsOn(eq) { const n = {}; for (const s of SLOTS) { const i = eq[s]; if (i && i.set && !(s === "second" && BASE[i.k].slot === "weapon")) n[i.set] = (n[i.set] || 0) + 1; } return n; }

/* ---------------- what it all makes of you ---------------- */
/** h: { lvl, pts: {temper: n}, eq: {slot: item} } */
export function derive(h) {
  const sum = Object.fromEntries(TEMPERS.map((k) => [k, (h.pts[k] || 0) + 0.5])); let arm = 0, w = 0; for (const s of SLOTS) { const i = h.eq[s]; if (!i || s === "second" && i === h.eq.weapon) continue; if (s === "second" && BASE[i.k].slot === "weapon") { w += BASE[i.k].w * 0.5; continue; } const t = temperOf(i); for (const k in t) sum[k] += t[k]; arm += armourOf(i); w += BASE[i.k].w; }
  const worn = setsOn(h.eq); for (const k in worn) if (worn[k] > 1) sum[SETS[k].temper] += worn[k] > 3 ? 7 : 3;
  const F = focus(sum), P = Object.fromEntries(TEMPERS.map((k) => [k, sum[k] * F[k]])), L = h.lvl, carry = (24 + L * 0.4 + P.bulwark * 0.9) * (worn.orc > 1 ? 1.2 : 1), load = w / carry, heavy = clamp((load - 0.35) / 0.65, 0, 1.4);
  const soft = (v, k) => v / (v + k);
  const o = { wardF: 0, wardC: 0, drift: h.eq.cloak ? (h.eq.cloak.sail ? 0.4 : h.eq.cloak.glide || 1) : 1, sets: worn, sum, focus: F, eff: P, weight: w, carry, load, maxHp: Math.round(90 + L * 9 + P.bulwark * 7 + P.blade * 1.6 + P.grace * 1.8), maxMana: Math.round(100 + 15 * Object.keys(h.blades || {}).length + L * 5 + P.arcane * 5.5 + P.grace * 2.4), manaRegen: 1.5 + L * 0.02 + P.arcane * 0.032 + P.grace * 0.048, maxStam: 100 + P.hunt * 1.5 + P.shadow, armour: arm * (0.75 + 0.25 * F.bulwark) + P.bulwark * 0.7,
    melee: 1 + L * 0.02 + P.blade * 0.027 + P.shadow * 0.009, bow: 1 + L * 0.02 + P.hunt * 0.03 + P.shadow * 0.006, out: (1 + L * 0.018 + P.arcane * 0.033) * (0.7 + 0.3 * F.arcane), in: 1 + L * 0.012 + P.grace * 0.024 + P.bulwark * 0.005, launch: 1 + P.blade * 0.002 + P.shadow * 0.0025, crit: 0.05 + 0.42 * soft(P.shadow + P.hunt * 0.3, 70), haste: 0.28 * soft(P.shadow + P.blade * 0.25, 60) - heavy * 0.12, speed: 1 + 0.13 * soft(P.shadow, 50) - heavy * 0.14, quiet: 0.75 * soft(P.shadow, 45) * (1 - heavy * 0.6), castTime: 1 - 0.32 * soft(P.arcane, 60) + heavy * 0.35, mend: 1 + P.grace * 0.018,
    airHold: Math.round((6 + L * 0.22 + P.arcane * 0.07) * 10) / 10, skinHold: Math.round((5.5 + L * 0.2 + P.grace * 0.06) * 10) / 10 };
  /* sets, and whatever you have had to eat */
  const add = (m) => { for (const k in m) if (typeof o[k] === "number") o[k] = PLUS[k] ? o[k] + m[k] : o[k] * (1 + m[k]); }; for (const k in worn) { if (worn[k] > 1) add(SETS[k].two[1]); if (worn[k] > 3) add(SETS[k].four[1]); } for (const b of h.boons || []) add(b.m); for (const k of ["maxHp", "maxMana"]) o[k] = Math.round(o[k]); for (const k of ["airHold", "skinHold"]) o[k] = Math.round(o[k] * 10) / 10;
  // fellow of an academy: scholars.js says so when the last book of a library is read
  const f = h.flags || {}; if (f.fellow_ring) o.manaRegen *= 1.1; if (f.fellow_edge) { o.airHold = Math.round(o.airHold * 11) / 10; o.skinHold = Math.round(o.skinHold * 11) / 10; } if (f.fellow_work) o.castTime *= 0.917;
  return o;
}
/** The share of a blow armour lets through, against something of that level. */
export const throughArmour = (arm, lvl) => (24 + lvl * 7) / (24 + lvl * 7 + arm);
export const xpFor = (l) => Math.round(55 * Math.pow(l, 1.75) + 45 * l);
export const MAX_LEVEL = 60;
export function starter() { return { weapon: make("sword", 0, 0), chest: make("vest_chest", 0, 0), feet: make("vest_feet", 0, 0) }; }
void mulberry;
