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
import { clamp, mulberry } from "./util.js"; import * as Dye from "./dyes.js"; import { ROOM, hueOf } from "./focus.js"; import { PRIMER } from "./magic/primer.js"; import { cleanPage } from "./magic/compile.js"; import { CANVAS, RANK, rankOf, looksOf, pageOf } from "./scripts.js";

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
export const SLOTS = ["weapon", "second", "head", "chest", "hands", "feet", "cloak", "mantle", "sash", "ring", "charm"];
export const SLOT_NAME = { weapon: "Main hand", second: "Off hand", head: "Head", chest: "Body", hands: "Hands", feet: "Feet", cloak: "Cloak", mantle: "Shoulders", sash: "Waist", ring: "Ring", charm: "Charm" };
const METAL = [["Iron", 0x8a8d96, 0x7a5a3a], ["Steel", 0xb8c2d0, 0x8a6a40], ["Tideforged", 0x8fbccc, 0xc0a860], ["Skysteel", 0xc4d4f4, 0xd8b45a], ["Bladeglass", 0xe8f0ff, 0xf0c860]], HIDE = [["Hide", 0x7a5a42, 0x5a4030], ["Boiled", 0x5f4232, 0x8a6a44], ["Wyrmhide", 0x3f6a5c, 0xa08a50], ["Nightskin", 0x3a3450, 0x9a86c8], ["Gauntling", 0x2c2a3c, 0xc8d0f0]], CLOTH = [["Homespun", 0xa8967a, 0x7a6448], ["Wool", 0x5a7aa0, 0xd8ccb0], ["Silk", 0x8a4a78, 0xe8c878], ["Moonsilk", 0x4a56a0, 0xd8e0f8], ["Dawnweave", 0xf0e6d0, 0xe8b440]];
export const BASE = {
  sword: { slot: "weapon", name: "Sword", mat: METAL, tempers: { blade: 4 }, dmg: 15, w: 3, line: "The honest answer." },
  greatsword: { slot: "weapon", name: "Greatsword", mat: METAL, tempers: { blade: 3, bulwark: 2 }, dmg: 27, w: 7, line: "For people who only want to say it once." },
  spear: { slot: "weapon", name: "Spear", mat: METAL, tempers: { blade: 3, hunt: 2 }, dmg: 17, w: 4, line: "Distance is a kind of armour." },
  daggers: { slot: "weapon", name: "Knives", mat: METAL, tempers: { shadow: 5 }, dmg: 9, w: 1.5, line: "Two arguments at once." },
  bow: { slot: "weapon", name: "Bow", mat: [["Ash", 0x8a6a44, 0x5a4030], ["Yew", 0xa86a3a, 0xd8b45a], ["Tidewillow", 0x6a8a7a, 0xc0d8c8], ["Skyhorn", 0xd8d0c0, 0x6a7fb0], ["Heartwood", 0xc89050, 0xf0c860]], tempers: { hunt: 5 }, dmg: 24, w: 2, line: "The arrow has already decided. You are only letting it go." },
  staff: { slot: "weapon", name: "Staff", mat: [["Hazel", 0x7a5a3a, 0xb8a080], ["Rowan", 0x8a4a34, 0xd8b45a], ["Coral", 0xd88a80, 0x8fd8d8], ["Stormwood", 0x5a6a8a, 0xc8d8ff], ["Starfall", 0x3a3450, 0xf0d890]], tempers: { arcane: 5 }, dmg: 9, w: 2, line: "Somewhere to lean while you think. It has places for six scripts." },
  wand: { slot: "weapon", name: "Wand", mat: [["Hazel", 0x7a5a3a, 0xb8a080], ["Rowan", 0x8a4a34, 0xd8b45a], ["Coral", 0xd88a80, 0x8fd8d8], ["Stormwood", 0x5a6a8a, 0xc8d8ff], ["Starfall", 0x3a3450, 0xf0d890]], tempers: { arcane: 3, shadow: 1 }, dmg: 6, w: 0.7, mods: { castTime: -0.02 }, line: "A sentence with a handle. It has places for three scripts." },
  shield: { slot: "second", name: "Shield", mat: METAL, tempers: { bulwark: 5 }, arm: 9, w: 5, line: "A door you can carry." },
  tether: { slot: "second", name: "Tether", mat: METAL, tempers: { hunt: 3, shadow: 1 }, w: 2, worth: 9, line: "A hook on a line of your own mana. It bites, it pulls, and it drinks mana and breath for as long as you hang on." },
  plate_head: { slot: "head", name: "Helm", style: "plate", mat: METAL, tempers: { bulwark: 3 }, arm: 6, w: 4 }, plate_chest: { slot: "chest", name: "Plate", style: "plate", mat: METAL, tempers: { bulwark: 6 }, arm: 16, w: 12 }, plate_hands: { slot: "hands", name: "Gauntlets", style: "plate", mat: METAL, tempers: { bulwark: 2, blade: 1 }, arm: 4, w: 3 }, plate_feet: { slot: "feet", name: "Sabatons", style: "plate", mat: METAL, tempers: { bulwark: 3 }, arm: 5, w: 4 },
  mail_head: { slot: "head", name: "Coif", style: "mail", mat: METAL, tempers: { blade: 2, bulwark: 1 }, arm: 4, w: 2.5 }, mail_chest: { slot: "chest", name: "Mail", style: "mail", mat: METAL, tempers: { blade: 4, bulwark: 2 }, arm: 11, w: 7 }, mail_hands: { slot: "hands", name: "Mail Gloves", style: "mail", mat: METAL, tempers: { blade: 3 }, arm: 3, w: 1.5 }, mail_feet: { slot: "feet", name: "Greaves", style: "mail", mat: METAL, tempers: { blade: 3 }, arm: 3.5, w: 2.5 },
  leather_head: { slot: "head", name: "Cap", style: "leather", mat: HIDE, tempers: { hunt: 2, shadow: 1 }, arm: 2.5, w: 1 }, leather_chest: { slot: "chest", name: "Jerkin", style: "leather", mat: HIDE, tempers: { shadow: 3, hunt: 3 }, arm: 7, w: 3.5 }, leather_hands: { slot: "hands", name: "Bracers", style: "leather", mat: HIDE, tempers: { hunt: 3 }, arm: 2, w: 0.8 }, leather_feet: { slot: "feet", name: "Soft Boots", style: "leather", mat: HIDE, tempers: { shadow: 3 }, arm: 2, w: 1 },
  robe_head: { slot: "head", name: "Hood", style: "robe", mat: CLOTH, tempers: { arcane: 3 }, arm: 1, w: 0.4 }, robe_chest: { slot: "chest", name: "Robe", style: "robe", mat: CLOTH, tempers: { arcane: 6 }, arm: 3, w: 1.5 }, robe_hands: { slot: "hands", name: "Wraps", style: "cloth", mat: CLOTH, tempers: { arcane: 3 }, arm: 0.8, w: 0.3 }, robe_feet: { slot: "feet", name: "Slippers", style: "robe", mat: CLOTH, tempers: { arcane: 3 }, arm: 0.8, w: 0.4 },
  vest_head: { slot: "head", name: "Circlet", style: "cloth", mat: METAL, tempers: { grace: 3 }, arm: 1.2, w: 0.4 }, vest_chest: { slot: "chest", name: "Vestment", style: "cloth", mat: CLOTH, tempers: { grace: 5, bulwark: 1 }, arm: 5, w: 2.4 }, vest_hands: { slot: "hands", name: "Ribbon Wraps", style: "cloth", mat: CLOTH, tempers: { grace: 3 }, arm: 1, w: 0.3 }, vest_feet: { slot: "feet", name: "Pilgrim Boots", style: "cloth", mat: HIDE, tempers: { grace: 3 }, arm: 1.6, w: 1 },
  cloak: { slot: "cloak", name: "Cloak", style: "cloth", mat: CLOTH, tempers: {}, arm: 1.5, w: 1, line: "Hold jump on the way down. At +5, or with air drawn into it, or cut by Vantry, sprint opens it into wings." },
  /* What makes clothes an outfit: something about the shoulders and something at the waist, over whatever else is worn, and nothing at all if you would rather. `cut` is which of people.js's OVER it is. */
  mantle_half: { slot: "mantle", cut: "half", name: "Half-cape", style: "cloth", mat: CLOTH, tempers: { shadow: 1 }, arm: 0.8, w: 0.5, line: "The other shoulder is for the sword." }, mantle_cape: { slot: "mantle", cut: "cape", name: "Shoulder Cape", style: "cloth", mat: CLOTH, tempers: { grace: 1 }, arm: 1, w: 0.6, line: "Rain runs off it, mostly forwards." }, mantle_scarf: { slot: "mantle", cut: "scarf", name: "Long Scarf", style: "cloth", mat: CLOTH, tempers: { hunt: 1 }, arm: 0.5, worth: 2, w: 0.3, line: "It arrives a little after you do." },
  sash_wrap: { slot: "sash", cut: "wrap", name: "Side Wrap", style: "cloth", mat: CLOTH, tempers: { blade: 1 }, arm: 0.7, w: 0.5, line: "Tied on whichever side you are not looking at." }, sash_lace: { slot: "sash", cut: "lace", name: "Laced Belt", style: "cloth", mat: CLOTH, tempers: { grace: 1 }, arm: 1, w: 0.7, line: "It keeps your back straight and your opinions short." }, sash_rig: { slot: "sash", cut: "rig", name: "Travel Rig", style: "leather", mat: HIDE, tempers: { hunt: 1 }, arm: 0.8, w: 0.9, line: "Every strap is holding up another strap." },
  /* more ways of saying the same few things. `like`: whose stance, grip and blows it borrows (fam, below); `mods`: what it does besides, at its plainest (derive). */
  axe: { slot: "weapon", like: "sword", name: "Axe", mat: METAL, tempers: { blade: 3, bulwark: 1 }, dmg: 20, w: 4.5, mods: { melee: 0.02 }, line: "All of it is behind the edge." },
  rapier: { slot: "weapon", like: "sword", name: "Rapier", mat: METAL, tempers: { blade: 2, shadow: 3 }, dmg: 11.5, w: 2, mods: { crit: 0.02 }, line: "It has one idea, and it is a point." },
  hammer: { slot: "weapon", like: "greatsword", name: "Warhammer", mat: METAL, tempers: { bulwark: 4, blade: 2 }, dmg: 33, w: 9, mods: { armour: 0.03 }, line: "It does not cut. It has never seen the need." },
  glaive: { slot: "weapon", like: "spear", name: "Glaive", mat: METAL, tempers: { blade: 2, hunt: 1, grace: 2 }, dmg: 19, w: 5, mods: { launch: 0.03 }, line: "Give it room." },
  sickles: { slot: "weapon", like: "daggers", name: "Sickles", mat: METAL, tempers: { shadow: 3, hunt: 2 }, dmg: 10, w: 1.8, mods: { maxStam: 0.03 }, line: "The harvest is whatever is standing." },
  sceptre: { slot: "weapon", like: "staff", name: "Sceptre", mat: METAL, tempers: { grace: 4, arcane: 1 }, dmg: 12, w: 3.5, mods: { in: 0.025 }, line: "Magic for people who may have to hit somebody with it." },
  shortbow: { slot: "weapon", like: "bow", name: "Shortbow", mat: [["Ash", 0x8a6a44, 0x5a4030], ["Yew", 0xa86a3a, 0xd8b45a], ["Tidewillow", 0x6a8a7a, 0xc0d8c8], ["Skyhorn", 0xd8d0c0, 0x6a7fb0], ["Heartwood", 0xc89050, 0xf0c860]], tempers: { hunt: 3, shadow: 2 }, dmg: 15.5, w: 1.4, mods: { speed: 0.008 }, line: "Quick, and does not mind being wrong." },
  greatbow: { slot: "weapon", like: "bow", name: "Greatbow", mat: [["Ash", 0x8a6a44, 0x5a4030], ["Yew", 0xa86a3a, 0xd8b45a], ["Tidewillow", 0x6a8a7a, 0xc0d8c8], ["Skyhorn", 0xd8d0c0, 0x6a7fb0], ["Heartwood", 0xc89050, 0xf0c860]], tempers: { hunt: 4, bulwark: 1 }, dmg: 34, w: 4, mods: { bow: 0.02 }, line: "You do not draw it so much as argue with it." },
  buckler: { slot: "second", like: "shield", name: "Buckler", mat: METAL, tempers: { blade: 2, shadow: 2 }, arm: 4, w: 2, mods: { haste: 0.012 }, line: "Big enough, if you are quick." },
  tower: { slot: "second", like: "shield", name: "Tower Shield", mat: METAL, tempers: { bulwark: 6 }, arm: 16, w: 10, mods: { maxHp: 0.025 }, line: "Less a shield than an address." },
  plate_visor: { slot: "head", name: "Visor", style: "plate", mat: METAL, tempers: { bulwark: 1, blade: 2 }, arm: 5, w: 3.5, mods: { crit: 0.01 }, line: "You see less, and look harder." }, robe_hat: { slot: "head", name: "Scholar's Hood", style: "robe", mat: CLOTH, tempers: { arcane: 2, grace: 1 }, arm: 0.8, w: 0.4, mods: { castTime: -0.025 }, line: "It has notes in the lining." }, leather_mask: { slot: "head", name: "Fen Cap", style: "leather", mat: HIDE, tempers: { shadow: 3 }, arm: 1.6, w: 0.6, mods: { quiet: 0.03 }, line: "Pulled down far enough, it is nobody's face." },
  plate_brigandine: { slot: "chest", name: "Brigandine", style: "mail", mat: HIDE, tempers: { hunt: 3, bulwark: 3 }, arm: 11, w: 6, mods: { maxStam: 0.04 }, line: "The plates are on the inside, where they are nobody's business." }, leather_duelist: { slot: "chest", name: "Duelling Coat", style: "leather", mat: HIDE, tempers: { blade: 3, shadow: 3 }, arm: 6, w: 2.8, mods: { haste: 0.015 }, line: "Cut so as not to catch on the sword. The other person's, chiefly." }, leather_furs: { slot: "chest", name: "Highland Furs", style: "leather", mat: HIDE, tempers: { bulwark: 2, hunt: 3 }, arm: 8, w: 5, mods: { wardC: 0.06, maxHp: 0.02 }, line: "It was warm before you were in it." }, robe_battle: { slot: "chest", name: "Battle Robe", style: "robe", mat: CLOTH, tempers: { arcane: 4, bulwark: 2 }, arm: 6, w: 3, mods: { maxMana: 0.025 }, line: "Quilted, and with an opinion about archers." },
  leather_grips: { slot: "hands", name: "Climber's Grips", style: "leather", mat: HIDE, tempers: { shadow: 2, hunt: 1 }, arm: 1.6, w: 0.6, mods: { maxStam: 0.04 }, line: "Chalk in the palms, and no illusions." }, robe_spell: { slot: "hands", name: "Spellhands", style: "cloth", mat: CLOTH, tempers: { arcane: 2, blade: 1 }, arm: 0.8, w: 0.3, mods: { out: 0.02 }, line: "The fingertips are open, and singed." },
  leather_runners: { slot: "feet", name: "Runners", style: "leather", mat: HIDE, tempers: { shadow: 2, hunt: 1 }, arm: 1.5, w: 0.7, mods: { speed: 0.015 }, line: "Courier issue. One of a pair is always newer." }, leather_springs: { slot: "feet", name: "Spring Heels", style: "leather", mat: HIDE, tempers: { blade: 2, hunt: 1 }, arm: 1.6, w: 1, mods: { launch: 0.05 }, line: "For leaving." }, plate_anchors: { slot: "feet", name: "Anchor Boots", style: "plate", mat: METAL, tempers: { bulwark: 3, blade: 1 }, arm: 7, w: 7, mods: { armour: 0.03 }, line: "Lent to people who keep being knocked off things." },
  /* a ring and a charm: nothing to stand behind, and one thing each that they are good for */
  ring_band: { slot: "ring", name: "Fighter's Band", mat: METAL, tempers: { blade: 1 }, w: 0.1, worth: 6, mods: { melee: 0.03 }, line: "Worn on the hand that does it." }, ring_scribe: { slot: "ring", name: "Scribe's Ring", mat: METAL, tempers: { arcane: 1 }, w: 0.1, worth: 6, mods: { maxMana: 0.035 }, line: "There is ink under it that will not come off." }, ring_tide: { slot: "ring", name: "Tide Ring", mat: METAL, tempers: { grace: 1 }, w: 0.1, worth: 6, mods: { manaRegen: 0.07 }, line: "Tighter twice a day." }, ring_hawk: { slot: "ring", name: "Hawk's Eye", mat: METAL, tempers: { hunt: 1 }, w: 0.1, worth: 6, mods: { crit: 0.014 }, line: "It turns to look at things." }, ring_binder: { slot: "ring", name: "Binder's Ring", mat: METAL, tempers: { arcane: 1 }, w: 0.1, worth: 9, mods: { bears: 1.2 }, line: "Whatever you write on, it holds the back of." }, ring_mason: { slot: "ring", name: "Mason's Ring", mat: METAL, tempers: { bulwark: 1 }, w: 0.2, worth: 6, mods: { armour: 0.04 }, line: "It has been hit with a mallet, by way of a blessing." },
  charm_heart: { slot: "charm", name: "Lantern Charm", mat: METAL, tempers: { bulwark: 1 }, w: 0.1, worth: 6, mods: { maxHp: 0.03 }, line: "Given to the Guard by whoever would like them back." }, charm_quill: { slot: "charm", name: "Quill Charm", mat: METAL, tempers: { arcane: 1 }, w: 0.1, worth: 6, mods: { out: 0.025 }, line: "It writes when you are not looking. Mostly shopping." }, charm_vessel: { slot: "charm", name: "Vessel Charm", mat: METAL, tempers: { grace: 1 }, w: 0.1, worth: 6, mods: { in: 0.025, mend: 0.03 }, line: "Hollow. That is the useful part." }, charm_wind: { slot: "charm", name: "Kite Charm", mat: METAL, tempers: { hunt: 1 }, w: 0.1, worth: 6, mods: { maxStam: 0.05, speed: 0.008 }, line: "A scrap of a kite that came back." }, charm_ember: { slot: "charm", name: "Kiln Charm", mat: METAL, tempers: { blade: 1 }, w: 0.1, worth: 6, mods: { wardF: 0.07 }, line: "A bead of the Kiln. It has had its fill of fire." }, charm_frost: { slot: "charm", name: "Winter Charm", mat: METAL, tempers: { shadow: 1 }, w: 0.1, worth: 6, mods: { wardC: 0.07 }, line: "A leaf from Corrin, in the bad year. It is still frozen." },
  /* things for a hand that are neither worn nor swung (scripts.js). A script is { src } off the primer, or { page } of your own; canvases stack, { n }. */
  script: { slot: "hand", name: "Magic Script", mat: CANVAS.map((c) => [c.name, c.col, 0x7a5a3a]), tempers: {}, w: 0.2, line: "A sentence, and something to keep it on." }, canvas: { slot: "hand", name: "Canvas", mat: CANVAS.map((c) => [c.name, c.col, 0x7a5a3a]), tempers: {}, w: 0.1, line: "Nothing, so far." }
};
/** Whose stance and grip a thing has: an axe is held as a sword is, and so is drawn, sheathed and swung by the same code. */
export const fam = (k) => (BASE[k] && BASE[k].like) || k;
/** What a thing does besides, as good as it is. */
export const modsOf = (i) => { const Q = i.qn && QUENCH[i.qn], b = BASE[i.k].mods || {}, m = Q ? Object.assign({}, b) : b; if (Q) for (const q in Q[2]) m[q] = (m[q] || 0) + Q[2][q]; const k = 1 + i.t * 0.3 + i.r * 0.1 + i.up * 0.03, o = {}; for (const q in m) o[q] = Math.round(m[q] * k * 1000) / 1000; return o; };
export const KINDS = Object.keys(BASE).filter((k) => BASE[k].slot !== "hand"); // what can be rolled, forged and sold by the piece
export const isArm = (i) => !!(i && typeof i === "object" && BASE[i.k] && BASE[i.k].slot === "weapon"), isPaper = (i) => !!(i && (i.k === "script" || i.k === "canvas")), STACK = 20;
/* The tether by its make: how far it goes. Throwing it and hanging from it both cost, mana and breath alike (hero.js). */
export const TETHER = { reach: [20, 24, 28, 33, 38], toss: [8, 14], hang: [6, 12], rest: 1.3 };
/* What each weapon does when used. lunge is Hacks' lunge (movement.js o.melee); the rest is this game's. */
export const WIELD = {
  sword: { combo: ["slashR", "slashL", "thrust"], time: 0.4, reach: 2.5, arc: 1.5, lunge: { charge: 0.55, speed: 27, dash: 0.26 }, mul: 1.5 }, greatsword: { combo: ["slashR", "slashL", "over"], time: 0.68, reach: 3.1, arc: 2.1, lunge: { charge: 1.0, speed: 33, dash: 0.34 }, mul: 1.9 }, spear: { combo: ["thrust", "slashL", "thrust"], time: 0.44, reach: 3.5, arc: 0.8, lunge: { charge: 0.9, speed: 38, dash: 0.32 }, mul: 1.8 },
  daggers: { combo: ["slashR", "slashL", "spin", "thrust"], time: 0.26, reach: 2.0, arc: 1.7, lunge: { charge: 0.32, speed: 25, dash: 0.2 }, mul: 1.7 }, wand: { combo: ["cast", "cast", "cast"], time: 0.34, reach: 1.9, arc: 1.3, lunge: { charge: 0.45, speed: 20, dash: 0.2 }, mul: 1.1 }, staff: { combo: ["cast", "cast", "slashR"], time: 0.42, reach: 2.4, arc: 1.4, lunge: { charge: 0.8, speed: 20, dash: 0.22 }, mul: 1.2 }, bow: { draw: 0.75, speed: 62, lunge: null }, axe: { combo: ["slashR", "slashL", "over"], time: 0.5, reach: 2.4, arc: 1.5, lunge: { charge: 0.65, speed: 26, dash: 0.26 }, mul: 1.7 }, rapier: { combo: ["thrust", "thrust", "slashL"], time: 0.31, reach: 2.9, arc: 0.85, lunge: { charge: 0.42, speed: 33, dash: 0.24 }, mul: 1.6 }, hammer: { combo: ["slashR", "slashL", "over"], time: 0.8, reach: 2.9, arc: 1.9, lunge: { charge: 1.15, speed: 30, dash: 0.34 }, mul: 2.1 }, glaive: { combo: ["slashR", "slashL", "spin"], time: 0.52, reach: 3.4, arc: 1.8, lunge: { charge: 0.85, speed: 32, dash: 0.3 }, mul: 1.6 }, sickles: { combo: ["slashR", "slashL", "spin"], time: 0.29, reach: 2.0, arc: 2.1, lunge: { charge: 0.36, speed: 25, dash: 0.22 }, mul: 1.6 },
  sceptre: { combo: ["cast", "slashR", "over"], time: 0.46, reach: 2.3, arc: 1.4, lunge: { charge: 0.7, speed: 22, dash: 0.24 }, mul: 1.4 }, shortbow: { draw: 0.48, speed: 54, lunge: null }, greatbow: { draw: 1.2, speed: 80, lunge: null }, fists: { combo: ["slashR", "slashL", "thrust"], time: 0.34, reach: 1.7, arc: 1.2, lunge: { charge: 0.6, speed: 22, dash: 0.22 }, mul: 1.3 }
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
export const POTIONS = { life: ["Red draught", "Tastes of iron and apology.", 18], mana: ["Blue draught", "Tastes of the second before rain.", 16], slow: ["Deep draught", "Drink it before. During will do. Afterwards is only sad.", 26],
  iron: ["Iron draught", "You feel like a gate.", 30], quick: ["Quick draught", "Everybody else seems to have slowed down. How kind.", 30], keen: ["Keen draught", "You can see the join in things.", 34], wide: ["Wide draught", "It makes room.", 34] };
/** What the last four do, and for how long: like something out of the pot, but already in a bottle, so it can be taken with somebody running at you. */
export const SWIG = { iron: { armour: 0.3, maxHp: 0.08 }, quick: { speed: 0.08, haste: 0.08 }, keen: { crit: 0.1, melee: 0.1, bow: 0.1 }, wide: { out: 0.14, maxMana: 0.12 } }, SWIG_FOR = 90;
/** The deep draught: for how many seconds, and what comes back in each, of the most you hold and besides. All told, half as much again as a blue one. */
export const BLUE_REST = 20; // seconds before another blue one will stay down: one rescue to a fight
export const SIP = { time: 45, part: 0.015, flat: 1 };

let uid = 1; const newId = () => Date.now().toString(36) + (uid++).toString(36);
export const make = (k, t, r, o) => Object.assign({ id: newId(), k, t: t | 0, r: r | 0, up: 0 }, o || {});
/** A script out of the primer, or one of your own on such a canvas; and blank canvases. */
export const scriptOf = (src) => { const l = looksOf(src); return make("script", l.t, l.r, { src }); }; export const ownScript = (page, t) => make("script", t, 0, { page: cleanPage(page) }); export const canvasOf = (t, n) => make("canvas", t, t, { n: n || 1 });
function cleanPaper(i) { const o = { id: String(i.id || newId()).slice(0, 20), k: i.k, t: clamp(i.t | 0, 0, 4), r: clamp(i.r | 0, 0, 4), up: 0 }; if (i.k === "canvas") return Object.assign(o, { r: o.t, n: clamp(i.n | 0, 1, STACK) }); if (typeof i.src === "string" && Object.hasOwn(PRIMER, i.src)) return Object.assign(o, looksOf(i.src), { src: i.src }); return i.page && Array.isArray(i.page.marks) ? Object.assign(o, { r: 0, page: cleanPage(i.page) }, i.ink ? { ink: clamp(i.ink | 0, 1, 4) } : null) : null; }
export function clean(i) { if (!i || !BASE[i.k]) return null; if (isPaper(i)) return cleanPaper(i); return { id: String(i.id || newId()).slice(0, 20), k: i.k, t: clamp(i.t | 0, 0, 4), r: clamp(i.r | 0, 0, 4), up: clamp(i.up | 0, 0, 10), nm: typeof i.nm === "string" ? i.nm.slice(0, 40) : undefined, gem: typeof i.gem === "number" ? i.gem : undefined, el: i.el, sail: i.sail ? 1 : undefined, extra: i.extra && typeof i.extra === "object" ? Object.fromEntries(Object.entries(i.extra).filter(([k, v]) => TEMPERS.includes(k) && typeof v === "number").map(([k, v]) => [k, clamp(v, 0, 12)])) : undefined, page: i.page || undefined,
  finery: fineryOf(i)?.key, set: SETS[i.set] ? i.set : undefined, sock: GEM_EL[i.sock] ? i.sock : undefined, ink: i.ink ? clamp(i.ink | 0, 1, 4) : undefined, by: typeof i.by === "string" ? i.by.replace(/[<>&"]/g, "").slice(0, 18) : undefined, glide: typeof i.glide === "number" ? clamp(i.glide, 0.3, 1) : undefined, dye: Array.isArray(i.dye) && i.dye.length === 2 && i.dye.every(Number.isFinite) ? i.dye.map((c) => c & 0xffffff) : undefined, coat: Dye.takes(i, BASE) ? Dye.clean(i.coat) : undefined, ...(ROOM[i.k] ? { load: Array.from({ length: ROOM[i.k] }, (_, k) => { const q = Array.isArray(i.load) ? i.load[k] : null; return q && q.k === "script" ? cleanPaper(q) : null; }), at: clamp(i.at | 0, 0, ROOM[i.k] - 1), lit: Array.isArray(i.lit) ? i.lit.slice(0, ROOM[i.k]).map((c) => (Number.isFinite(c) ? c & 0xffffff : 0)) : undefined } : null), of: MATS[i.of] ? i.of : undefined, gr: cut1(i.gr) || undefined, ln: cut1(i.ln) || undefined, qn: QUENCH[i.qn] ? i.qn : undefined }; }
export const nameOf = (i) => (i.k === "script" ? pageOf(i).name || "Untitled page" : i.k === "canvas" ? CANVAS[i.t].name + (i.n > 1 ? " × " + i.n : "") : i.nm || BASE[i.k].mat[i.t][0] + " " + BASE[i.k].name) + (i.up ? " +" + i.up : "");
export const WINGS_AT = 5;
/* How a weapon was ground, how long it was drawn, and what it was put out in. The first two are trades, so there is no best one: heavy hits harder and
 * comes round later. The third is a small thing besides, by how fast the heat was taken out of it (MAGIC.md, section 13). */
export const GRIND = { "-1": ["Keen", "Quicker, sharper, lighter blows"], 0: ["Even", "As it comes"], 1: ["Heavy", "Slower, blunter, harder blows"] }, DRAWN = { "-1": ["Short", "Quicker, and you have to go to them"], 0: ["Even", "As it comes"], 1: ["Long", "Slower, and they have to come to you"] };
export const QUENCH = { salt: ["Brine", "Fast, so it is hard and fine", { crit: 0.014 }], fat: ["Oil", "Slow, so it gives and does not chip", { haste: 0.014 }], honey: ["Honey", "Very slow, and it never quite lets go", { mend: 0.05 }], clay: ["Clay on the spine", "Hard at the edge and soft behind", { melee: 0.02 }], tidelily: ["Tide water", "It goes on drawing in", { manaRegen: 0.05 }], emberbloom: ["Embers", "Never all the way out", { launch: 0.04 }], moonbell: ["Moonwater", "It rang when it went in", { out: 0.018 }], frostlily: ["Snow", "All at once. One in three survive it", { crit: 0.02, melee: 0.015 }], venom: ["Venom", "Nobody would stand downwind", { crit: 0.022 }], sunpetal: ["Noon water", "Left out in a bowl all day first", { in: 0.018 }] };
const cut1 = (v) => clamp(v | 0, -1, 1);
export function cutOf(i) { const g = cut1(i.gr), l = cut1(i.ln), time = (1 + g * 0.12) * (1 + l * 0.07), reach = 1 + l * 0.12; return { time, reach, sharp: g * -0.1, blunt: g * 0.12, on: (w) => (!g && !l ? w : Object.assign({}, w, w.time ? { time: w.time * time, reach: w.reach * reach } : { draw: w.draw * time, speed: w.speed * (1 + l * 0.1) }, w.lunge ? { lunge: Object.assign({}, w.lunge, { charge: w.lunge.charge * time, speed: w.lunge.speed * (1 - g * 0.05) }) } : {})) }; }
/* Two of them. A weapon that wants only one hand can have another in the other: the string goes from hand to hand, a little quicker than either alone, and the left is the weaker of the two. */
export const SINGLE = new Set(["sword", "axe", "rapier", "sceptre"]), LEFT = 0.85;
/** These want both. The off slot is empty while one of them is in the main hand. A bow wants most of two: there is a finger or two over for paper, a wand or a tether, and for nothing with an edge. */
export const BOTH = new Set(["greatsword", "hammer", "glaive", "daggers", "sickles", "staff"]);
/** Whether these can be in the two hands at once. Either may be nothing. */
export const agree = (m, s) => !(m && s) || !BOTH.has(m.k) && !BOTH.has(s.k) && (fam(s.k) !== "bow") && (fam(m.k) !== "bow" || isPaper(s) || s.k === "wand" || s.k === "tether");
export const paired = (m, s) => !!(m && s && m !== s && SINGLE.has(m.k) && SINGLE.has(s.k));
export function pairOf(m, s) { const a = cutOf(m).on(WIELD[m.k]), b = cutOf(s).on(WIELD[s.k]); return Object.assign({}, a, { time: (a.time + b.time) / 2 * 0.84, reach: (a.reach + b.reach) / 2, arc: Math.max(a.arc, b.arc) + 0.15 }); }
const heft = (i) => (i.gr || i.ln ? 1 + cut1(i.gr) * 0.12 + cut1(i.ln) * 0.045 : 1);
const scale = (i) => (1 + i.t * 0.6) * (1 + i.r * 0.11) * (1 + i.up * 0.085);
export const damageOf = (i) => (BASE[i.k].dmg || 0) * scale(i) * heft(i), armourOf = (i) => (BASE[i.k].arm || 0) * scale(i);
/** What it leans you towards. Upgrading a thing leans you further: that is the cost of it. */
export function temperOf(i) { const o = {}, k = 1 + i.t * 0.55 + i.r * 0.25 + i.up * 0.2; for (const q in BASE[i.k].tempers) o[q] = BASE[i.k].tempers[q] * k; if (i.extra) for (const q in i.extra) o[q] = (o[q] || 0) + i.extra[q]; return o; }
/** How much of a page it can hold. */
export const INKS = [null, ["Glow ink", 1], ["Night-blooming ink", 2.2], ["Heart ink", 3.6], ["Golden ink", 5.5]];
/** How much strain a thing carries: gear by how fine it is, a canvas by its cloth, and either by the ink that is in it. */
export const holds = (i) => Math.round((isPaper(i) ? CANVAS[i.t].hold + (i.ink ? INKS[i.ink][1] : 0) : 3.8 + i.t * 1.7 + i.r * 1.8 + i.up * 0.25 + (i.ink ? INKS[i.ink][1] : 0)) * 10) / 10;
export const priceOf = (i) => (i.k === "canvas" ? CANVAS[i.t].cost * (i.n || 1) : i.k === "script" ? (i.src ? RANK[rankOf(i.src)].worth : Math.round(CANVAS[i.t].cost * 0.8)) : Math.round((14 + (BASE[i.k].dmg || 0) * 1.8 + (BASE[i.k].worth || 0) * 2.6 + (BASE[i.k].arm || 0) * 2.6) * Math.pow(2.5, i.t) * Math.pow(1.75, i.r) * (1 + i.up * 0.22)));
/** What a thing is made of, by its class and its metal: what a smith needs to go on improving it. */
export const STUFF = { metal: ["copper", "ore", "silver", "skyiron", "crownshard"], hide: ["hide", "slimegel", "stinger", "scale", "dragonheart"], cloth: ["flax", "feather", "silk", "frostlily", "goldsap"], wood: ["wood", "bone", "heartwood", "amber", "goldsap"] };
export const classOf = (k) => { const m = BASE[k].mat; return m === METAL ? "metal" : m === HIDE ? "hide" : m === CLOTH ? "cloth" : "wood"; };
/** Up to +5 anything will do. After that it wants more of what it is. */
export const upgradeCost = (i) => { const late = i.up >= 5, c = classOf(i.k), top = i.t >= 4; return { coin: Math.round(priceOf(i) * 0.24 * (1 + i.up * 0.45)) + 12, mat: late ? (i.of && MATS[i.of] ? i.of : STUFF[c][i.t]) : c === "hide" ? "hide" : c === "cloth" ? "dust" : "ore", n: late ? (top ? 1 : 2 + Math.floor((i.up - 5) * 0.6)) : 1 + i.t + Math.floor(i.up * 0.7), core: i.up >= 6 ? i.up - 5 : 0, chance: i.up < 5 ? 1 : 1 - (i.up - 4) * 0.1 }; };
const GEM_COL = { f: 0xff7a2e, w: 0x3aa8ff, a: 0x6fe3bd, e: 0xc79a56, l: 0xffd65c, d: 0x9a6bff }, GEMS = [0xff8a3a, 0x4ab0ff, 0x7ff0c8, 0xe0b060, 0xffe28a, 0xa87bff];
/** What shines in a wand or a staff: a colour for each place, 0 for an empty one. All that a friend is told of what is in it. */
export const litOf = (i) => (ROOM[i.k] && Array.isArray(i.load) ? i.load.map((q) => (q ? hueOf(pageOf(q)) || 1 : 0)) : undefined);
// Appearance only. Keep these keys stable in saves and multiplayer equipment.
export const FINERY_SLOTS = ["head", "chest", "hands", "feet", "cloak"];
export const FINERY = [
  // key, name, clothes, headpiece, cloth, trim, jewel, lining, points
  ["dawn", "Dawn Herald", "plate", "wings", 0xffe8ba, 0xe89837, 0x50d9eb, 0x75383c, 8],
  ["iris", "Midnight Iris", "robe", "bloom", 0x352655, 0xd8b0ff, 0xff82bc, 0x70549e, 5],
  ["briar", "Briar Court", "leather", "antlers", 0x205443, 0xe5be68, 0xf14e63, 0x382b32, 6],
  ["tide", "Tide Oracle", "cloth", "fins", 0x17688a, 0x96f8de, 0xfff4cc, 0x132c52, 7],
  ["cinder", "Cinder Drake", "plate", "horns", 0x392634, 0xff7340, 0xffd54b, 0x851b32, 4],
  ["frost", "Frostglass", "mail", "spire", 0x739bc3, 0xe1faff, 0x5b5cff, 0x223755, 6],
  ["rose", "Rose Duelist", "leather", "bloom", 0x9f234e, 0xffcd93, 0xffe5ec, 0x331f39, 8],
  ["raven", "Raven Regent", "mail", "wings", 0x212336, 0x9e91d6, 0x49ffdc, 0x411d52, 5],
  ["honey", "Honey Lantern", "cloth", "spire", 0xe89a2c, 0xffedb3, 0x64ffcc, 0x563528, 3],
  ["moon", "Moon Keeper", "robe", "horns", 0xe1e3f4, 0x48427f, 0xffb756, 0x7768bd, 9]
].map(([key, name, style, crown, cloth, trim, jewel, lining, points]) =>
  ({ key, name, style, crown, cloth, trim, jewel, lining, points }));

function fineryOf(i) {
  return i.finery && FINERY_SLOTS.includes(BASE[i.k].slot) && FINERY.find(f => f.key === i.finery);
}

function dressUp(o, f, slot) {
  // Draw the embroidery in the garment's paint coordinates, beneath the wearer's brushwork.
  const head = slot === "head", cape = slot === "cloak";
  Object.assign(o, { style: head || cape ? "cloth" : f.style, a: f.cloth, b: f.trim,
    gem: f.jewel, u: f.lining, s: f.lining, dye: 1, coat: 1, t: 2 + f.points % 3 });
  if (head) o.crown = f.crown;
  if (cape || slot === "chest") {
    const r = cape ? .36 : .15, y = cape ? .13 : -.6;
    const star = (n, inner, size) => Dye.pack(Array.from({ length: 2*n+1 }, (_, i) => {
      const a = i*Math.PI/n, d = size*r*(i%2 ? inner : 1);
      return [Math.sin(a)*d, y-Math.cos(a)*d];
    }));
    return [[+cape, f.trim, r*.09, 0, star(f.points, .49, 1)],
      [+cape, f.jewel, r*.11, 1, star(4, .5, .36)]];
  }
  return [];
}

/** How it looks: for arms.js or people.js. */
export function lookOf(i) { const b = BASE[i.k], m = i.dye ? [0, i.dye[0], i.dye[1]] : b.mat[i.t], gem = i.sock ? GEM_COL[GEM_EL[i.sock]] : i.gem != null ? i.gem : GEMS[(i.id.charCodeAt(i.id.length - 1) + i.k.length) % 6], d = Math.min(4, i.t + (i.r > 2 ? 1 : 0)); const o = b.style || i.k === "cloak" ? { style: b.style, a: m[1], b: m[2], t: Math.min(4, d + (b.style === "plate" ? 1 : 0)), glow: i.up >= 8 ? 0.35 : i.up >= 5 ? 0.12 : 0, gem, dye: i.dye ? 1 : 0, cut: b.cut } : { a: m[1], b: m[2], g: 0x4a3428, gem, t: d, el: i.el }; const own = litOf(i), lit = own && own.some(Boolean) ? own : i.lit || own; if (lit) o.lit = lit; const f = fineryOf(i), embroidery = f && dressUp(o, f, b.slot);
  if (i.coat) Dye.lay(o, i.coat);
  if (embroidery?.length) o.art = embroidery.concat(o.art || []);
  if (i.page) { const w = Dye.inscribed(i.page, b.slot); if (w.length) o.art = (o.art || []).concat(w); } return o; }

const FIRST = ["Quiet", "Last", "Widow's", "Borrowed", "Honest", "Crooked", "Patient", "Hollow", "Ninth", "Unpaid", "Saint's", "Winter", "Morning", "Liar's", "Drowned", "Gilded"], LAST = { sword: ["Answer", "Word", "Tooth", "Vow"], greatsword: ["Verdict", "Door", "Harvest", "Bell"], spear: ["Reach", "Horizon", "Needle", "Reed"], daggers: ["Whispers", "Sisters", "Secrets", "Debts"], bow: ["Breath", "Letter", "Far", "Song"], wand: ["Aside", "Errand", "Hint", "Murmur"], staff: ["Question", "Lantern", "Weather", "Thought"], shield: ["Porch", "Moon", "Refusal", "Wall"] };
/** Something found. `lvl` is how dangerous the place was, luck 0..1. */
export function roll(lvl, rnd, luck, want) {
  rnd = rnd || Math.random; const q = rnd() - (luck || 0) * 0.12, r = q < 0.012 + lvl * 0.0006 ? 4 : q < 0.05 + lvl * 0.001 ? 3 : q < 0.16 ? 2 : q < 0.42 ? 1 : 0, t = clamp(Math.floor(lvl / 9 + rnd() * 1.25 - 0.35), 0, 4), k = want || KINDS[Math.floor(rnd() * KINDS.length)], i = make(k, t, r);
  if (r >= 2) { i.extra = {}; for (let n = 0; n < r - 1; n++) { const d = TEMPERS[Math.floor(rnd() * 6)]; i.extra[d] = Math.round(((i.extra[d] || 0) + 1 + t + rnd() * 2) * 10) / 10; } } if (r >= 3) i.nm = "The " + FIRST[Math.floor(rnd() * FIRST.length)] + " " + (LAST[k] ? LAST[k][Math.floor(rnd() * 4)] : BASE[k].name); i.gem = GEMS[Math.floor(rnd() * 6)]; if (BASE[k].slot === "weapon") { const a = rnd(), b = rnd(); if (a < 0.4) i.gr = a < 0.2 ? -1 : 1; if (b < 0.3) i.ln = b < 0.15 ? -1 : 1; if (r > 1 && a > 0.6) i.qn = Object.keys(QUENCH)[Math.floor(rnd() * 10)]; } return i;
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
const PLUS = { wardF: 1, wardC: 1, crit: 1, haste: 1, quiet: 1, airHold: 1, skinHold: 1, bears: 1 };
/** How many pieces of each set are on. */
export function setsOn(eq) { const n = {}; for (const s of SLOTS) { const i = eq[s]; if (i && i.set && !(s === "second" && BASE[i.k].slot === "weapon")) n[i.set] = (n[i.set] || 0) + 1; } return n; }

/* ---------------- what it all makes of you ---------------- */
/* Marks: what a temper gives when there is enough of it, once each. They are for whoever goes a long way one way, and only what works counts (`eff`), so
 * somebody who is a little of everything has none, and somebody who is two neighbours has some of both. */
export const MARK_AT = [20, 45, 80];
export const MARKS = {
  bulwark: [["Planted", { maxHp: 0.05 }], ["Walled", { armour: 0.1 }], ["Unmoved", { wardF: 0.1, wardC: 0.1, maxHp: 0.06 }]], blade: [["Quick off", { launch: 0.06 }], ["Sure hand", { melee: 0.06 }], ["Finisher", { crit: 0.05, melee: 0.05 }]], shadow: [["Light foot", { speed: 0.03 }], ["The soft place", { crit: 0.04 }], ["Two at once", { haste: 0.07 }]],
  hunt: [["Long breath", { maxStam: 0.12 }], ["Steady", { bow: 0.07 }], ["One breath", { bow: 0.06, speed: 0.03 }]], arcane: [["Well read", { castTime: -0.06 }], ["Loud", { out: 0.06 }], ["Deep", { maxMana: 0.1, out: 0.04 }]], grace: [["Kindly", { mend: 0.12 }], ["Kept", { in: 0.07 }], ["Brimming", { manaRegen: 0.18, in: 0.04 }]]
};
/** How many of a temper's marks somebody has. */
export const marksOf = (st, k) => MARK_AT.filter((n) => st.eff[k] >= n).length;
/** h: { lvl, pts: {temper: n}, eq: {slot: item} } */
export function derive(h) {
  const sum = Object.fromEntries(TEMPERS.map((k) => [k, (h.pts[k] || 0) + 0.5])); let arm = 0, md = 0, w = 0; for (const s of SLOTS) { const i = h.eq[s]; if (!i || s === "second" && i === h.eq.weapon) continue; if (s === "second" && BASE[i.k].slot === "weapon") { w += BASE[i.k].w * 0.5; continue; } const t = temperOf(i); for (const k in t) sum[k] += t[k]; arm += armourOf(i); md += mdefOf(i); w += BASE[i.k].w; }
  const worn = setsOn(h.eq); for (const k in worn) if (worn[k] > 1) sum[SETS[k].temper] += worn[k] > 3 ? 7 : 3;
  const F = focus(sum), P = Object.fromEntries(TEMPERS.map((k) => [k, sum[k] * F[k]])), L = h.lvl, carry = (24 + L * 0.4 + P.bulwark * 0.9 + (h.pts.blade || 0) * 0.3) * (worn.orc > 1 ? 1.2 : 1), load = w / carry, heavy = clamp((load - 0.35) / 0.65, 0, 1.4);
  const soft = (v, k) => v / (v + k), p = (k) => h.pts[k] || 0, grown = soft(L - 1, 25); // how far from a beginner, 0..1: quickness comes with the levels
  const o = { bears: 0, wardF: 0, wardC: 0, drift: h.eq.cloak ? (h.eq.cloak.sail ? 0.4 : h.eq.cloak.glide || 1) : 1, metal: SLOTS.reduce((a, s) => a + (h.eq[s] && ["plate", "mail"].includes(BASE[h.eq[s].k].style) ? { chest: 0.45, head: 0.2, hands: 0.15, feet: 0.2 }[s] || 0 : 0), 0), sets: worn, sum, focus: F, eff: P, weight: w, carry, load, maxHp: Math.round(90 + L * 9 + P.bulwark * 7 + P.blade * 1.6 + P.grace * 1.8 + p("bulwark") * 3), maxMana: Math.round(100 + 15 * Object.keys(h.blades || {}).length + L * 5 + P.arcane * 7.7 / (1 + P.arcane / 100) + P.grace * 3 / (1 + P.grace / 140) + p("arcane") * 1.5), manaRegen: 1.5 + L * 0.02 + P.arcane * 0.04 / (1 + P.arcane / 160) + P.grace * 0.06 / (1 + P.grace / 160) + p("grace") * 0.012, maxStam: 100 + L * 0.5 + P.hunt * 1.5 + P.shadow, breath: 1 + L * 0.005 + 0.5 * soft(p("hunt"), 80), mdef: md * (0.75 + 0.25 * F.grace) + L * 0.35 + P.grace * 0.45 + P.arcane * 0.25 + p("grace") * 0.5, poise: 1 + L * 0.004 + 1.2 * soft(p("bulwark"), 80), critDmg: 1.65 + L * 0.003 + 0.55 * soft(p("hunt"), 80) + 0.55 * soft(p("blade"), 100), armour: arm * (0.75 + 0.25 * F.bulwark) + P.bulwark * 0.7 + L * 0.25 + p("bulwark") * 0.4,
    melee: 1 + L * 0.02 + P.blade * 0.027 + P.shadow * 0.0135 + p("blade") * 0.006, bow: 1 + L * 0.02 + P.hunt * 0.025 + P.shadow * 0.006 + p("hunt") * 0.006, out: (1 + L * 0.018 + P.arcane * 0.033) * (0.7 + 0.3 * F.arcane) + p("arcane") * 0.006, in: 1 + L * 0.012 + P.grace * 0.024 + P.bulwark * 0.005, launch: 1 + P.blade * 0.002 + P.shadow * 0.0025, crit: 0.05 + 0.42 * soft(P.shadow + P.hunt * 0.3, 70) + 0.12 * soft(p("shadow"), 90), haste: -0.3 + 0.35 * grown + 0.36 * soft(p("shadow"), 70) + 0.28 * soft(P.shadow + P.blade * 0.25, 60) - heavy * 0.12, speed: 1 + 0.13 * soft(P.shadow, 50) + 0.05 * soft(p("shadow"), 80) - heavy * 0.14, quiet: 0.75 * soft(P.shadow, 45) * (1 - heavy * 0.6), castTime: (1 - 0.32 * soft(P.arcane, 60) + heavy * 0.35) / (0.8 + 0.3 * grown + 0.4 * soft(p("arcane"), 70) + 0.12 * soft(p("shadow"), 70)), mend: 1 + P.grace * 0.018 + p("grace") * 0.006,
    airHold: Math.round((6 + L * 0.22 + P.arcane * 0.07) * 10) / 10, skinHold: Math.round((5.5 + L * 0.2 + P.grace * 0.06) * 10) / 10 };
  o.dps = 0;
  /* sets, and whatever you have had to eat */
  const add = (m) => { for (const k in m) if (typeof o[k] === "number") o[k] = PLUS[k] ? o[k] + m[k] : o[k] * (1 + m[k]); }; for (const k in worn) { if (worn[k] > 1) add(SETS[k].two[1]); if (worn[k] > 3) add(SETS[k].four[1]); } for (const t of TEMPERS) for (let n = marksOf(o, t); n--;) add(MARKS[t][n][1]); for (const s of SLOTS) { const i = h.eq[s]; if (i && (BASE[i.k].mods || i.qn) && !(s === "second" && BASE[i.k].slot === "weapon") && !(s === "second" && i === h.eq.weapon)) add(modsOf(i)); } for (const b of h.boons || []) add(b.m); for (const k of ["maxHp", "maxMana"]) o[k] = Math.round(o[k]); o.bears = Math.round(o.bears * 10) / 10; for (const k of ["airHold", "skinHold"]) o[k] = Math.round((o[k] + o.bears) * 10) / 10; // whatever you write on, a Binder's Ring holds the back of
  // fellow of an academy: scholars.js says so when the last book of a library is read
  const f = h.flags || {}; if (f.fellow_ring) o.manaRegen *= 1.1; if (f.fellow_edge) { o.airHold = Math.round(o.airHold * 11) / 10; o.skinHold = Math.round(o.skinHold * 11) / 10; } if (f.fellow_work) o.castTime *= 0.917;
  o.haste = clamp(o.haste, -0.6, 1); o.castRate = 1 / o.castTime; o.magic = o.out;
  { const W = h.eq.weapon ? (paired(h.eq.main || h.eq.weapon, h.eq.second) ? pairOf(h.eq.weapon, h.eq.second) : cutOf(h.eq.weapon).on(WIELD[h.eq.weapon.k])) : WIELD.fists; o.aspd = paceOf("", W) * (1 + o.haste); o.phys = (h.eq.weapon ? damageOf(h.eq.weapon) : 7) * (W.draw ? o.bow : o.melee); }
  { const i = h.eq.weapon, p = paired(h.eq.main || i, h.eq.second), W = i && (p ? pairOf(i, h.eq.second) : cutOf(i).on(WIELD[i.k])); if (i) o.dps = (p ? (damageOf(i) + damageOf(h.eq.second) * LEFT) * 0.55 : damageOf(i)) * (W.draw ? o.bow * 1.2 / W.draw : o.melee / W.time) * (1 + o.haste) * (1 + o.crit * (o.critDmg - 1)); }
  return o;
}
/** The share of a blow armour lets through, against something of that level. */
/* ---------------- the numbers with names ---------------- */
/* What a level's points are spent on. An attribute is a temper seen from the other side, under the same key (so an old journey's points are still where they were put): a point leans you, as it always has, and
 * now gives these besides, to the full, whatever else you are. Nobody is asked for a class. Put your points where you like and CALLINGS says what you have become. */
export const ATTR = {
  bulwark: ["Vitality", "health, physical defence, balance"], blade: ["Strength", "physical damage, critical damage"], shadow: ["Dexterity", "attack speed, critical chance, speed"],
  hunt: ["Precision", "arrow damage, critical damage, stamina"], arcane: ["Intellect", "magic damage, mana, cast speed"], grace: ["Spirit", "magic defence, mana returning, mending"]
};
const CALLINGS = { bulwark: "Guardian", blade: "Warrior", shadow: "Rogue", hunt: "Ranger", arcane: "Mage", grace: "Cleric", "bulwark blade": "Knight", "blade shadow": "Duellist", "shadow hunt": "Assassin", "hunt arcane": "Spellbow", "arcane grace": "Sage", "bulwark grace": "Paladin", "bulwark shadow": "Brawler", "bulwark hunt": "Sentinel", "bulwark arcane": "Battlemage", "blade hunt": "Slayer", "blade arcane": "Spellblade", "blade grace": "Templar", "shadow arcane": "Trickster", "shadow grace": "Monk", "hunt grace": "Druid" };
/** What somebody has made of themselves, by what they lean to. st: from derive. */
export function calling(st) { const l = TEMPERS.slice().sort((a, b) => st.sum[b] - st.sum[a]), [a, b] = l, t = TEMPERS.reduce((n, k) => n + st.sum[k], 0); return t < 16 ? "Wanderer" : CALLINGS[st.sum[b] < st.sum[a] * 0.5 ? a : TEMPERS.filter((k) => k === a || k === b).join(" ")]; }
/** What one more point there would change: [[stat, by how much], …], the good first. */
export function nextPoint(h, k, was) { const st = derive(Object.assign({}, h, { eq: h.eq, pts: Object.assign({}, h.pts, { [k]: (h.pts[k] || 0) + 1 }) })), o = []; for (const s in STATS) { const d = st[s] - was[s]; if (Math.abs(d) >= STATS[s][2]) o.push([s, d]); } return o.sort((a, b) => (b[1] > 0) - (a[1] > 0) || Math.abs(b[1]) / STATS[b[0]][2] - Math.abs(a[1]) / STATS[a[0]][2]); }
/* [what it is called, how it is written, the least change worth mentioning, where it goes on the page] */
export const STATS = {
  phys: ["Physical damage", "n1", 0.05, 0], magic: ["Magic damage", "%", 0.002, 0], bow: ["Arrow damage", "%", 0.002, 0], aspd: ["Attacks a second", "n2", 0.004, 0], castRate: ["Cast speed", "%", 0.002, 0], crit: ["Critical chance", "%1", 0.0005, 0], critDmg: ["Critical damage", "%", 0.002, 0],
  maxHp: ["Health", "n", 1, 1], armour: ["Physical defence", "n1", 0.05, 1], mdef: ["Magic defence", "n1", 0.05, 1], poise: ["Balance", "%", 0.004, 1], mend: ["Mending", "%", 0.004, 1],
  maxMana: ["Mana", "n", 1, 2], manaRegen: ["Mana a second", "n2", 0.01, 2], maxStam: ["Stamina", "n", 0.5, 2], breath: ["Stamina returning", "%", 0.004, 2], speed: ["Movement speed", "%1", 0.0008, 2], carry: ["Carrying", "n1", 0.1, 2]
};
export const sayStat = (k, v) => { const f = STATS[k][1]; return f === "n" ? Math.round(v) + "" : f === "%" ? Math.round(v * 1000) / 10 % 1 && Math.abs(v) < 0.1 ? (v * 100).toFixed(1) + "%" : Math.round(v * 100) + "%" : f === "%1" ? (v * 100).toFixed(1) + "%" : v.toFixed(+f[1]); };
/** How fast a weapon is by itself: blows a second, or full draws. Yours are that, times your own quickness (haste), which is slow to begin with. */
export const paceOf = (k, W) => { W = W || WIELD[k]; return 1 / (W.draw || W.time); };
export const paceName = (k, W) => { const v = paceOf(k, W); return v > 3 ? "very fast" : v > 2.3 ? "fast" : v > 1.8 ? "even" : v > 1.35 ? "slow" : "very slow"; };
/** A page is said at the pace of what it is in: a wand is quick, a staff takes its time. */
export const SAY = { wand: 1.15, staff: 0.92 };
/* Cloth is what mana runs through, and plate only what steel stops at: how much of a thing's armour, by what it is, also stands in the way of magic. */
const MDEF = { plate: 0.35, mail: 0.5, leather: 0.75, robe: 3, cloth: 2.2 }; export const mdefOf = (i) => armourOf(i) * (MDEF[BASE[i.k].style] || 0.4);
/** The share of a blow armour lets through, against something of that level. The same sum for magic, with the other defence. */
export const throughArmour = (arm, lvl) => (24 + lvl * 7) / (24 + lvl * 7 + arm);
export const xpFor = (l) => Math.round(55 * Math.pow(l, 1.75) + 45 * l);
export const MAX_LEVEL = 60;
export function starter() { return { weapon: make("sword", 0, 0), chest: make("vest_chest", 0, 0), feet: make("vest_feet", 0, 0) }; }
void mulberry;
