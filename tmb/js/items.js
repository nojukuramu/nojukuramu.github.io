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
import { clamp, mulberry } from "./util.js";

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
export const SLOT_NAME = { weapon: "Weapon", second: "Second weapon", head: "Head", chest: "Body", hands: "Hands", feet: "Feet", cloak: "Cloak" };
const METAL = [["Iron", 0x8a8d96, 0x7a5a3a], ["Steel", 0xb8c2d0, 0x8a6a40], ["Tideforged", 0x8fbccc, 0xc0a860], ["Skysteel", 0xc4d4f4, 0xd8b45a], ["Bladeglass", 0xe8f0ff, 0xf0c860]], HIDE = [["Hide", 0x7a5a42, 0x5a4030], ["Boiled", 0x5f4232, 0x8a6a44], ["Wyrmhide", 0x3f6a5c, 0xa08a50], ["Nightskin", 0x3a3450, 0x9a86c8], ["Gauntling", 0x2c2a3c, 0xc8d0f0]], CLOTH = [["Homespun", 0xa8967a, 0x7a6448], ["Wool", 0x5a7aa0, 0xd8ccb0], ["Silk", 0x8a4a78, 0xe8c878], ["Moonsilk", 0x4a56a0, 0xd8e0f8], ["Dawnweave", 0xf0e6d0, 0xe8b440]];
export const BASE = {
  sword: { slot: "weapon", name: "Sword", mat: METAL, tempers: { blade: 4 }, dmg: 15, w: 3, line: "The honest answer." },
  greatsword: { slot: "weapon", name: "Greatsword", mat: METAL, tempers: { blade: 3, bulwark: 2 }, dmg: 27, w: 7, line: "For people who only want to say it once." },
  spear: { slot: "weapon", name: "Spear", mat: METAL, tempers: { blade: 3, hunt: 2 }, dmg: 17, w: 4, line: "Distance is a kind of armour." },
  daggers: { slot: "weapon", name: "Knives", mat: METAL, tempers: { shadow: 5 }, dmg: 9, w: 1.5, line: "Two arguments at once." },
  bow: { slot: "weapon", name: "Bow", mat: [["Ash", 0x8a6a44, 0x5a4030], ["Yew", 0xa86a3a, 0xd8b45a], ["Tidewillow", 0x6a8a7a, 0xc0d8c8], ["Skyhorn", 0xd8d0c0, 0x6a7fb0], ["Heartwood", 0xc89050, 0xf0c860]], tempers: { hunt: 5 }, dmg: 24, w: 2, line: "The arrow has already decided. You are only letting it go." },
  staff: { slot: "weapon", name: "Staff", mat: [["Hazel", 0x7a5a3a, 0xb8a080], ["Rowan", 0x8a4a34, 0xd8b45a], ["Coral", 0xd88a80, 0x8fd8d8], ["Stormwood", 0x5a6a8a, 0xc8d8ff], ["Starfall", 0x3a3450, 0xf0d890]], tempers: { arcane: 5 }, dmg: 9, w: 2, line: "Somewhere to lean while you think." },
  shield: { slot: "second", name: "Shield", mat: METAL, tempers: { bulwark: 5 }, arm: 9, w: 5, line: "A door you can carry." },
  plate_head: { slot: "head", name: "Helm", style: "plate", mat: METAL, tempers: { bulwark: 3 }, arm: 6, w: 4 }, plate_chest: { slot: "chest", name: "Plate", style: "plate", mat: METAL, tempers: { bulwark: 6 }, arm: 16, w: 12 }, plate_hands: { slot: "hands", name: "Gauntlets", style: "plate", mat: METAL, tempers: { bulwark: 2, blade: 1 }, arm: 4, w: 3 }, plate_feet: { slot: "feet", name: "Sabatons", style: "plate", mat: METAL, tempers: { bulwark: 3 }, arm: 5, w: 4 },
  mail_head: { slot: "head", name: "Coif", style: "mail", mat: METAL, tempers: { blade: 2, bulwark: 1 }, arm: 4, w: 2.5 }, mail_chest: { slot: "chest", name: "Mail", style: "mail", mat: METAL, tempers: { blade: 4, bulwark: 2 }, arm: 11, w: 7 }, mail_hands: { slot: "hands", name: "Mail Gloves", style: "mail", mat: METAL, tempers: { blade: 3 }, arm: 3, w: 1.5 }, mail_feet: { slot: "feet", name: "Greaves", style: "mail", mat: METAL, tempers: { blade: 3 }, arm: 3.5, w: 2.5 },
  leather_head: { slot: "head", name: "Cap", style: "leather", mat: HIDE, tempers: { hunt: 2, shadow: 1 }, arm: 2.5, w: 1 }, leather_chest: { slot: "chest", name: "Jerkin", style: "leather", mat: HIDE, tempers: { shadow: 3, hunt: 3 }, arm: 7, w: 3.5 }, leather_hands: { slot: "hands", name: "Bracers", style: "leather", mat: HIDE, tempers: { hunt: 3 }, arm: 2, w: 0.8 }, leather_feet: { slot: "feet", name: "Soft Boots", style: "leather", mat: HIDE, tempers: { shadow: 3 }, arm: 2, w: 1 },
  robe_head: { slot: "head", name: "Hood", style: "robe", mat: CLOTH, tempers: { arcane: 3 }, arm: 1, w: 0.4 }, robe_chest: { slot: "chest", name: "Robe", style: "robe", mat: CLOTH, tempers: { arcane: 6 }, arm: 3, w: 1.5 }, robe_hands: { slot: "hands", name: "Wraps", style: "cloth", mat: CLOTH, tempers: { arcane: 3 }, arm: 0.8, w: 0.3 }, robe_feet: { slot: "feet", name: "Slippers", style: "robe", mat: CLOTH, tempers: { arcane: 3 }, arm: 0.8, w: 0.4 },
  vest_head: { slot: "head", name: "Circlet", style: "cloth", mat: METAL, tempers: { grace: 3 }, arm: 1.2, w: 0.4 }, vest_chest: { slot: "chest", name: "Vestment", style: "cloth", mat: CLOTH, tempers: { grace: 5, bulwark: 1 }, arm: 5, w: 2.4 }, vest_hands: { slot: "hands", name: "Ribbon Wraps", style: "cloth", mat: CLOTH, tempers: { grace: 3 }, arm: 1, w: 0.3 }, vest_feet: { slot: "feet", name: "Pilgrim Boots", style: "cloth", mat: HIDE, tempers: { grace: 3 }, arm: 1.6, w: 1 },
  cloak: { slot: "cloak", name: "Cloak", style: "cloth", mat: CLOTH, tempers: {}, arm: 1.5, w: 1, line: "Hold jump on the way down. At +5, or with air drawn into it, or cut by Vantry, sprint opens it into wings." }
};
export const KINDS = Object.keys(BASE);
/* What each weapon does when used. lunge is Hacks' lunge (movement.js o.melee); the rest is this game's. */
export const WIELD = {
  sword: { combo: ["slashR", "slashL", "thrust"], time: 0.4, reach: 2.5, arc: 1.5, lunge: { charge: 0.55, speed: 27, dash: 0.26 }, mul: 1.5 }, greatsword: { combo: ["slashR", "slashL", "over"], time: 0.68, reach: 3.1, arc: 2.1, lunge: { charge: 1.0, speed: 33, dash: 0.34 }, mul: 1.9 }, spear: { combo: ["thrust", "slashL", "thrust"], time: 0.44, reach: 3.5, arc: 0.8, lunge: { charge: 0.9, speed: 38, dash: 0.32 }, mul: 1.8 },
  daggers: { combo: ["slashR", "slashL", "spin", "thrust"], time: 0.26, reach: 2.0, arc: 1.7, lunge: { charge: 0.32, speed: 25, dash: 0.2 }, mul: 1.7 }, staff: { combo: ["cast", "cast", "slashR"], time: 0.42, reach: 2.4, arc: 1.4, lunge: { charge: 0.8, speed: 20, dash: 0.22 }, mul: 1.2 }, bow: { draw: 0.75, speed: 62, lunge: null }, fists: { combo: ["slashR", "slashL", "thrust"], time: 0.34, reach: 1.7, arc: 1.2, lunge: { charge: 0.6, speed: 22, dash: 0.22 }, mul: 1.3 }
};
export const MATS = { dust: ["Mana dust", "What magic leaves. Inscribers buy it by the pinch.", 6], ore: ["Ore", "It rings if you flick it.", 5], hide: ["Hide", "Somebody was using this.", 4], herb: ["Mendwort", "Bitter. That is how you know.", 4], bone: ["Hollow bone", "Light as a promise.", 8], core: ["Living core", "Still warm. Still turning, slightly.", 40], shard: ["Blade shard", "It hums the same note as the sword it fell from.", 200] };
export const POTIONS = { life: ["Red draught", "Tastes of iron and apology.", 18], mana: ["Blue draught", "Tastes of the second before rain.", 16] };

let uid = 1; const newId = () => Date.now().toString(36) + (uid++).toString(36);
export const make = (k, t, r, o) => Object.assign({ id: newId(), k, t: t | 0, r: r | 0, up: 0 }, o || {});
export function clean(i) { if (!i || !BASE[i.k]) return null; return { id: String(i.id || newId()).slice(0, 20), k: i.k, t: clamp(i.t | 0, 0, 4), r: clamp(i.r | 0, 0, 4), up: clamp(i.up | 0, 0, 10), nm: typeof i.nm === "string" ? i.nm.slice(0, 40) : undefined, gem: typeof i.gem === "number" ? i.gem : undefined, el: i.el, sail: i.sail ? 1 : undefined, extra: i.extra && typeof i.extra === "object" ? Object.fromEntries(Object.entries(i.extra).filter(([k, v]) => TEMPERS.includes(k) && typeof v === "number").map(([k, v]) => [k, clamp(v, 0, 12)])) : undefined, page: i.page || undefined }; }
export const nameOf = (i) => (i.nm || BASE[i.k].mat[i.t][0] + " " + BASE[i.k].name) + (i.up ? " +" + i.up : "");
export const WINGS_AT = 5;
const scale = (i) => (1 + i.t * 0.6) * (1 + i.r * 0.11) * (1 + i.up * 0.085);
export const damageOf = (i) => (BASE[i.k].dmg || 0) * scale(i), armourOf = (i) => (BASE[i.k].arm || 0) * scale(i);
/** What it leans you towards. Upgrading a thing leans you further: that is the cost of it. */
export function temperOf(i) { const o = {}, k = 1 + i.t * 0.55 + i.r * 0.25 + i.up * 0.2; for (const q in BASE[i.k].tempers) o[q] = BASE[i.k].tempers[q] * k; if (i.extra) for (const q in i.extra) o[q] = (o[q] || 0) + i.extra[q]; return o; }
/** How much of a page it can hold. */
export const holds = (i) => Math.round((3.8 + i.t * 1.7 + i.r * 1.8 + i.up * 0.25) * 10) / 10;
export const priceOf = (i) => Math.round((14 + (BASE[i.k].dmg || 0) * 1.8 + (BASE[i.k].arm || 0) * 2.6) * Math.pow(2.5, i.t) * Math.pow(1.75, i.r) * (1 + i.up * 0.22));
export const upgradeCost = (i) => ({ coin: Math.round(priceOf(i) * 0.24 * (1 + i.up * 0.45)) + 12, mat: BASE[i.k].mat === HIDE ? "hide" : BASE[i.k].mat === CLOTH ? "dust" : "ore", n: 1 + i.t + Math.floor(i.up * 0.7), core: i.up >= 6 ? i.up - 5 : 0, chance: i.up < 5 ? 1 : 1 - (i.up - 4) * 0.1 });
const GEMS = [0xff8a3a, 0x4ab0ff, 0x7ff0c8, 0xe0b060, 0xffe28a, 0xa87bff];
/** How it looks: for arms.js or people.js. */
export function lookOf(i) { const b = BASE[i.k], m = b.mat[i.t], gem = i.gem != null ? i.gem : GEMS[(i.id.charCodeAt(i.id.length - 1) + i.k.length) % 6], d = Math.min(4, i.t + (i.r > 2 ? 1 : 0)); return b.style || i.k === "cloak" ? { style: b.style, a: m[1], b: m[2], t: Math.min(4, d + (b.style === "plate" ? 1 : 0)), glow: i.up >= 8 ? 0.35 : i.up >= 5 ? 0.12 : 0, gem } : { a: m[1], b: m[2], g: 0x4a3428, gem, t: d, el: i.el }; }

const FIRST = ["Quiet", "Last", "Widow's", "Borrowed", "Honest", "Crooked", "Patient", "Hollow", "Ninth", "Unpaid", "Saint's", "Winter", "Morning", "Liar's", "Drowned", "Gilded"], LAST = { sword: ["Answer", "Word", "Tooth", "Vow"], greatsword: ["Verdict", "Door", "Harvest", "Bell"], spear: ["Reach", "Horizon", "Needle", "Reed"], daggers: ["Whispers", "Sisters", "Secrets", "Debts"], bow: ["Breath", "Letter", "Far", "Song"], staff: ["Question", "Lantern", "Weather", "Thought"], shield: ["Porch", "Moon", "Refusal", "Wall"] };
/** Something found. `lvl` is how dangerous the place was, luck 0..1. */
export function roll(lvl, rnd, luck, want) {
  rnd = rnd || Math.random; const q = rnd() - (luck || 0) * 0.12, r = q < 0.012 + lvl * 0.0006 ? 4 : q < 0.05 + lvl * 0.001 ? 3 : q < 0.16 ? 2 : q < 0.42 ? 1 : 0, t = clamp(Math.floor(lvl / 9 + rnd() * 1.25 - 0.35), 0, 4), k = want || KINDS[Math.floor(rnd() * KINDS.length)], i = make(k, t, r);
  if (r >= 2) { i.extra = {}; for (let n = 0; n < r - 1; n++) { const d = TEMPERS[Math.floor(rnd() * 6)]; i.extra[d] = Math.round(((i.extra[d] || 0) + 1 + t + rnd() * 2) * 10) / 10; } } if (r >= 3) i.nm = "The " + FIRST[Math.floor(rnd() * FIRST.length)] + " " + (LAST[k] ? LAST[k][Math.floor(rnd() * 4)] : BASE[k].name); i.gem = GEMS[Math.floor(rnd() * 6)]; return i;
}
export const BLADES = { f: ["The Ember Blade", "greatsword", 0xff7a2e, "It is warm to hold, always, the way a hand is."], w: ["The Tide Blade", "spear", 0x3aa8ff, "It pulls, gently, twice a day."], a: ["The Gale Blade", "bow", 0x6fe3bd, "Not all of them were swords. Orsolay kept that quiet."], e: ["The Stone Blade", "greatsword", 0xc79a56, "You do not lift it. It agrees to come."], l: ["The Dawn Blade", "sword", 0xffd65c, "It gives no light. It was never holding light."], d: ["The Dusk Blade", "daggers", 0x9a6bff, "One of the two is always a little behind the other, as if listening."], seventh: ["The Seventh", "daggers", 0xffffff, "Two halves of a sword that asked to be broken."] };
export function bladeOf(el) { const b = BLADES[el], T = { f: "blade", w: "hunt", a: "hunt", e: "bulwark", l: "grace", d: "shadow", seventh: "grace" }[el]; return make(b[1], 4, 4, { nm: b[0], gem: b[2], el, extra: { [T]: 8 } }); }

/* ---------------- what it all makes of you ---------------- */
/** h: { lvl, pts: {temper: n}, eq: {slot: item} } */
export function derive(h) {
  const sum = Object.fromEntries(TEMPERS.map((k) => [k, (h.pts[k] || 0) + 0.5])); let arm = 0, w = 0; for (const s of SLOTS) { const i = h.eq[s]; if (!i) continue; if (s === "second" && BASE[i.k].slot === "weapon") { w += BASE[i.k].w * 0.5; continue; } const t = temperOf(i); for (const k in t) sum[k] += t[k]; arm += armourOf(i); w += BASE[i.k].w; }
  const F = focus(sum), P = Object.fromEntries(TEMPERS.map((k) => [k, sum[k] * F[k]])), L = h.lvl, carry = 24 + L * 0.4 + P.bulwark * 0.9, load = w / carry, heavy = clamp((load - 0.35) / 0.65, 0, 1.4);
  const soft = (v, k) => v / (v + k);
  return { sum, focus: F, eff: P, weight: w, carry, load, maxHp: Math.round(90 + L * 9 + P.bulwark * 7 + P.blade * 1.6 + P.grace * 1.8), maxMana: Math.round(100 + 15 * Object.keys(h.blades || {}).length + L * 3.5 + P.arcane * 4.4 + P.grace * 2.4), manaRegen: 3.6 + L * 0.05 + P.arcane * 0.075 + P.grace * 0.11, maxStam: 100 + P.hunt * 1.5 + P.shadow, armour: arm * (0.75 + 0.25 * F.bulwark) + P.bulwark * 0.7,
    melee: 1 + L * 0.02 + P.blade * 0.027 + P.shadow * 0.009, bow: 1 + L * 0.02 + P.hunt * 0.03 + P.shadow * 0.006, out: (1 + L * 0.018 + P.arcane * 0.033) * (0.7 + 0.3 * F.arcane), in: 1 + L * 0.012 + P.grace * 0.024 + P.bulwark * 0.005, launch: 1 + P.blade * 0.002 + P.shadow * 0.0025, crit: 0.05 + 0.42 * soft(P.shadow + P.hunt * 0.3, 70), haste: 0.28 * soft(P.shadow + P.blade * 0.25, 60) - heavy * 0.12, speed: 1 + 0.13 * soft(P.shadow, 50) - heavy * 0.14, quiet: 0.75 * soft(P.shadow, 45) * (1 - heavy * 0.6), castTime: 1 - 0.32 * soft(P.arcane, 60) + heavy * 0.35, mend: 1 + P.grace * 0.018,
    airHold: Math.round((6 + L * 0.22 + P.arcane * 0.07) * 10) / 10, skinHold: Math.round((5.5 + L * 0.2 + P.grace * 0.06) * 10) / 10 };
}
/** The share of a blow armour lets through, against something of that level. */
export const throughArmour = (arm, lvl) => (24 + lvl * 7) / (24 + lvl * 7 + arm);
export const xpFor = (l) => Math.round(55 * Math.pow(l, 1.75) + 45 * l);
export const MAX_LEVEL = 60;
export function starter() { return { weapon: make("sword", 0, 0), chest: make("vest_chest", 0, 0), feet: make("vest_feet", 0, 0) }; }
void mulberry;
