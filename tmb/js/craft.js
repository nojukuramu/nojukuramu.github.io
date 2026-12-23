/* craft.js — making things: a pot, an anvil, a needle, an inkwell.
 *
 * The pot is a small brother of the circle (magic/compile.js): there is no list of dishes it understands. Every ingredient has
 * properties, they add up, opposites cancel, salt makes all of it more so, and the strongest three are what you get. So
 * anything can be put with anything and something comes of it, and a cook who knows why is better than one who knows what.
 * The dishes with names below are only good answers somebody found first.
 *
 * Gear is three choices. The body is what it is made of, and its rarity is the tier: the finest wants what only the worst
 * things in the world are made of. The binding leans it to a temper. The heart, if you spend one, gives it a beast's nature
 * (items.js SETS) or an element. Nothing is refused for not being known; the page only will not tell you beforehand.
 *
 * Rules and state, no page: ui/menus.js draws it. Nothing like it was found in the other apps to start from. */
import { S, on, emit } from "./state.js"; import * as I from "./items.js"; import { hero, me, stats, pay, give, refresh } from "./hero.js"; import { touch } from "./magic/react.js"; import { substance } from "./magic/substance.js"; import { clamp } from "./util.js";

const M = I.MATS, rare = (k) => M[k][3]; export const have = (k) => (hero.mats[k] || 0);
const spend = (l) => { for (const [k, n] of l) hero.mats[k] = Math.max(0, have(k) - n); }; export const enough = (l) => { const t = {}; for (const [k, n] of l) t[k] = (t[k] || 0) + n; return Object.keys(t).every((k) => have(k) >= t[k]); };
const know = (k) => { if (hero.known[k]) return false; hero.known[k] = 1; return true; };

/* ---------------------------------------------------------------
   The pot
   --------------------------------------------------------------- */
/* What an effect is called, what a point of it does, and the most of it a body can take. */
export const EFFECT = { hearty: ["Hearty", "maxHp", 0.03, 0.25, "health"], brisk: ["Brisk", "maxStam", 0.05, 0.4, "breath"], clear: ["Clear", "manaRegen", 0.05, 0.4, "mana returning"], keen: ["Keen", "crit", 0.011, 0.08, "criticals"], swift: ["Swift", "speed", 0.012, 0.08, "speed"], fierce: ["Fierce", "melee", 0.02, 0.16, "blows"], sure: ["Sure", "bow", 0.02, 0.16, "arrows"], bright: ["Bright", "out", 0.02, 0.16, "magic let out"], kept: ["Kept", "in", 0.02, 0.16, "magic kept in"], mending: ["Mending", "mend", 0.05, 0.4, "mending"], hushed: ["Hushed", "quiet", 0.03, 0.2, "quiet"], stony: ["Stony", "armour", 0.04, 0.25, "armour"], warm: ["Warm", "wardC", 0.07, 0.4, "less from cold"], cool: ["Cool", "wardF", 0.07, 0.4, "less from fire"] };
const AGAINST = [["fierce", "hushed"], ["warm", "cool"], ["stony", "swift"], ["keen", "hearty"]];
/* food: 1 if it is something you would call food. A pot with none in it is a brew. */
export const TASTE = {
  herb: { mending: 2 }, berry: { food: 1, brisk: 1, clear: 1 }, cap: { food: 1, hearty: 1.4, stony: 0.4 }, root: { food: 1, hearty: 2 }, honey: { food: 1, mending: 1.2, brisk: 1.4 }, egg: { food: 1, hearty: 1, fierce: 1 }, fish: { food: 1, clear: 1, sure: 1.6 }, moonfish: { food: 1, bright: 2.6, clear: 2.4 }, shell: { food: 1, stony: 1.4 }, reed: { brisk: 1 }, resin: { stony: 1.2 }, dust: { bright: 1.2 },
  emberbloom: { fierce: 2, warm: 2 }, tidelily: { clear: 2, cool: 2 }, windseed: { swift: 2.6 }, sunpetal: { kept: 2, warm: 1, mending: 0.6 }, duskcap: { hushed: 2.6, keen: 0.6 }, moonbell: { hushed: 1, clear: 2.4, bright: 1.4 }, rainrose: { mending: 2.8, swift: 1.2 }, glowmoss: { keen: 2.4 }, frostlily: { cool: 3.5, bright: 3.5, clear: 1 }, heartwood: { stony: 2.6, kept: 2 }, amber: { kept: 4, stony: 2 },
  slimegel: { stony: 2.2, cool: 0.6 }, fang: { fierce: 1.6 }, feather: { swift: 1.4 }, venom: { keen: 4, hearty: -1.5 }, stinger: { sure: 2.4, keen: 0.8 }, tusk: { fierce: 2.4, hearty: 1 }, scale: { stony: 3, warm: 2, fierce: 1.6 }, bone: { stony: 1 }, core: { bright: 3.4, kept: 3.4 }, dragonheart: { fierce: 7, hearty: 7, warm: 5 }, goldsap: { mending: 8, clear: 6, kept: 5 }, salt: {}
};
/* Somebody has been here before you. Learned at an inn, or by making it. */
export const DISHES = {
  "cap+root": ["Ditcher's stew", "It has kept the Hearthlands standing for six hundred years, bent over."], "berry+honey": ["Bramble cake", "Travels well. Does not last long enough to prove it."], "egg+herb": ["Green omelette", "Broken eggs, for a good cause."], "fish+salt": ["Salt dace", "Merrow eats it on Fridays. Every day in Merrow is Friday."], "cap+egg+salt": ["Miller's fry", "Nobody has ever left any."], "emberbloom+root": ["Pepper pot", "The bowl sweats."], "berry+tidelily": ["Lockkeeper's cold cup", "For standing next to volcanoes."], "fish+reed+salt": ["Marsh parcel", "Steamed in its own opinion."], "honey+rainrose": ["Weeping syrup", "You will not enjoy it. You will get up."], "moonfish+salt": ["Moonfish, plain", "Anything more would be rude."],
  "duskcap+honey": ["Quiet pie", "Served without comment."], "glowmoss+honey": ["Lamplighter's sweet", "You can see the join in things for a while."], "honey+sunpetal": ["Vigil bun", "Blessed, buttered, blessed again."], "feather+windseed": ["Up-draught", "Hold on to the cup."], "slimegel+resin": ["Doorman's tonic", "It sets. That is the idea."], "duskcap+glowmoss+venom": ["The Last Word", "Assassins argue about who invented it, briefly."], "bone+cap+root": ["Bone broth", "Whose is not asked."], "frostlily+moonbell": ["Midwinter draught", "The cup is empty. It was always empty. You are cold and very clever."]
};
const potKey = (l) => [...new Set(l)].sort().join("+");
/** What a pot of these comes to. Pure: { nm, line, meal, m, left, words, dud } */
export function stew(l) {
  const sum = {}, seen = {}; let salt = 0, food = 0, wild = 0; for (const k of l) { if (k === "salt") { salt = 1; continue; } const n = (seen[k] = (seen[k] || 0) + 1), w = n === 1 ? 1 : n === 2 ? 0.65 : 0.4; for (const e in TASTE[k]) if (e === "food") food = 1; else sum[e] = (sum[e] || 0) + TASTE[k][e] * w; wild = Math.max(wild, rare(k)); }
  for (const [a, b] of AGAINST) if (sum[a] > 0 && sum[b] > 0) { const d = Math.min(sum[a], sum[b]); sum[a] -= d; sum[b] -= d; } const top = Object.keys(sum).filter((e) => sum[e] > 0.25).sort((a, b) => sum[b] - sum[a]).slice(0, 3), m = {}, words = [];
  for (const e of top) { const E = EFFECT[e], v = Math.min(E[3], sum[e] * E[2] * (salt ? 1.3 : 1)); m[E[1]] = Math.round(((m[E[1]] || 0) + v) * 1000) / 1000; words.push([E[0], "+" + Math.round(v * 100) + "% " + E[4]]); }
  const D = DISHES[potKey(l)], kinds = Object.keys(seen); return { nm: D ? D[0] : !top.length ? "Grey gruel" : EFFECT[top[0]][0] + " " + (food ? (kinds.length > 2 ? "stew" : "supper") : kinds.length > 2 ? "philtre" : "tea"), line: D ? D[1] : top.length ? "" : "It cancelled itself out. Something in it argued with something else.", meal: !!food, m, words, left: Math.round((food ? 420 : 240) + l.length * 45 + wild * 60), dud: !top.length };
}
/** Draughts are the one thing with a fixed recipe, because the bottle is a fixed size. */
export const DRAUGHTS = { life: [["herb", 2], ["berry", 1]], mana: [["dust", 2], ["berry", 1]] };
export function bottle(k) { if (!enough(DRAUGHTS[k])) { emit("deny"); return "That wants " + DRAUGHTS[k].map(([m, n]) => n + " " + M[m][0].toLowerCase()).join(" and ") + "."; } spend(DRAUGHTS[k]); hero.potions[k]++; emit("cooked", k); return ""; }
export const potKnown = (l) => l.length && hero.known["k:" + l.slice().sort().join("+")]; export const potHint = (l) => { const w = {}; for (const k of l) for (const e in TASTE[k]) if (EFFECT[e] && TASTE[k][e] > 0) w[e] = 1; for (const [a, b] of AGAINST) if (w[a] && w[b]) return `${EFFECT[a][0]} and ${EFFECT[b][0].toLowerCase()} fight in the pot.`; const n = Object.keys(w); return n.length ? "Smells " + n.slice(0, 3).map((e) => EFFECT[e][0].toLowerCase()).join(", ") + "." : "Smells of water."; };
export function cook(l) {
  const c = {}; for (const k of l) c[k] = (c[k] || 0) + 1; const need = Object.entries(c); if (!l.length || !enough(need)) return null; spend(need); const r = stew(l), k = "k:" + l.slice().sort().join("+"), fresh = know(k); if (!r.dud) { const kind = r.meal ? "meal" : "brew", keep = hero.boons.filter((b) => b.k !== kind || (kind === "brew" && b.nm !== r.nm)); hero.boons = (kind === "brew" ? [...keep.filter((b) => b.k !== "brew"), ...keep.filter((b) => b.k === "brew").slice(-1)] : keep).concat({ k: kind, nm: r.nm, m: r.m, left: r.left, full: r.left }); }
  refresh(); me.heal(me.maxHp * (r.meal ? 0.25 : 0.08), me); emit("cooked", r.nm); emit("drank", "life"); r.fresh = fresh; return r;
}
/** Everything you have cooked, to cook again. */
export const cookbook = () => Object.keys(hero.known).filter((k) => k.startsWith("k:")).map((k) => k.slice(2).split("+").filter((q) => TASTE[q])).filter((l) => l.length);
export const lessonPrice = () => 18 + hero.lvl * 2; export const nextDish = () => { const l = Object.keys(DISHES).filter((d) => !hero.known["k:" + d]); return l.length ? l[(S.day * 7) % l.length] : null; };
export function askCook() { const d = nextDish(); if (!d || !pay(lessonPrice())) return ""; know("k:" + d); emit("bought"); return DISHES[d][0] + ": " + d.split("+").map((k) => M[k][0].toLowerCase()).join(", ") + "."; }

/* ---------------------------------------------------------------
   The anvil and the needle
   --------------------------------------------------------------- */
export const AT = { smith: ["sword", "greatsword", "spear", "daggers", "shield", "plate_head", "plate_chest", "plate_hands", "plate_feet", "mail_head", "mail_chest", "mail_hands", "mail_feet"], tailor: ["bow", "staff", "cloak", "leather_head", "leather_chest", "leather_hands", "leather_feet", "robe_head", "robe_chest", "robe_hands", "robe_feet", "vest_head", "vest_chest", "vest_hands", "vest_feet"] };
const FREE = { sword: 1, spear: 1, daggers: 1, shield: 1, mail_chest: 1, bow: 1, staff: 1, cloak: 1, leather_chest: 1, leather_feet: 1, robe_chest: 1, vest_chest: 1 };
export const knows = (k) => !!(FREE[k] || hero.known["p:" + k]), patternPrice = (k) => Math.round((40 + (I.BASE[k].dmg || 0) * 3 + (I.BASE[k].arm || 0) * 6) / 5) * 5; export function learnPattern(k) { if (knows(k) || !pay(patternPrice(k))) return false; know("p:" + k); emit("bought"); return true; }
/** A cloak will take more kinds of cloth than anything else, because what it is really made of is air. */
export const bodies = (k) => (k === "cloak" ? ["flax", "feather", "silk", "frostlily", "scale", "goldsap"] : I.STUFF[I.classOf(k)]);
const LEAN = { hide: "bulwark", clay: "bulwark", resin: "bulwark", slimegel: "bulwark", tusk: "bulwark", ore: "bulwark", heartwood: "bulwark", copper: "blade", fang: "blade", emberbloom: "blade", silver: "blade", scale: "blade", dragonheart: "blade", duskcap: "shadow", venom: "shadow", silk: "shadow", moonbell: "shadow", flax: "hunt", reed: "hunt", feather: "hunt", windseed: "hunt", stinger: "hunt", amber: "hunt", dust: "arcane", tidelily: "arcane", frostlily: "arcane", core: "arcane", glowmoss: "arcane", shard: "arcane", crownshard: "arcane", herb: "grace", honey: "grace", sunpetal: "grace", rainrose: "grace", pearl: "grace", goldsap: "grace", shell: "grace" };
export const leanOf = (k) => LEAN[k] || null, bindings = () => Object.keys(LEAN).filter(have).sort((a, b) => rare(a) - rare(b)), hearts = () => Object.keys(M).filter((k) => have(k) && (I.setOfMat(k) || I.GEM_EL[k] || k === "core" || k === "shard"));
export const bodyN = (k, b) => { const s = I.BASE[k].slot, big = k === "greatsword" ? 6 : s === "chest" ? 6 : s === "weapon" || s === "second" || s === "cloak" ? 4 : 3; return rare(b) >= 4 ? (big > 4 ? 2 : 1) : rare(b) === 3 ? Math.ceil(big / 2) : big; }; export const bindN = (b) => (rare(b) > 2 ? 1 : 2), heartN = (h) => (rare(h) > 2 ? 1 : 2);
export const needOf = (o) => [[o.body, bodyN(o.k, o.body)], o.bind && [o.bind, bindN(o.bind)], o.heart && [o.heart, heartN(o.heart)]].filter(Boolean);
export const labour = (o) => 6 + Math.round(I.priceOf({ k: o.k, t: rare(o.body), r: 0, up: 0 }) * 0.14);
/** How far up it might come out: the sum behind the roll. Skill is how many you have made. */
const craftOf = (o) => 0.1 + (o.bind ? 0.12 + 0.2 * rare(o.bind) : 0) + (o.heart ? 0.15 + 0.22 * rare(o.heart) : 0) + 0.09 * hero.guild.rank + Math.min(0.5, (hero.known.made || 0) * 0.02); const cap = (o) => (rare(o.body) >= 4 && o.heart && rare(o.heart) >= 4 ? 4 : 3);
export const range = (o) => { const v = craftOf(o); return [clamp(Math.floor(v), 0, cap(o)), clamp(Math.floor(v + 0.99), 0, cap(o))]; };
/** The thing itself. `u` 0..1 is luck; left out, the page's picture of it at its plainest. */
export function shape(o, u) {
  const r = clamp(Math.floor(craftOf(o) + (u || 0) * 0.99), 0, cap(o)), t = rare(o.body), set = o.heart && I.setOfMat(o.heart), i = I.make(o.k, t, r, { of: o.body, by: hero.name }); if (o.bind) i.extra = { [LEAN[o.bind]]: Math.round((1 + rare(o.bind) * 1.15) * (1 + r * 0.2) * 10) / 10 };
  if (set) { const q = I.SETS[set]; i.set = set; i.dye = [q.a, q.b]; i.nm = q.name + " " + I.BASE[o.k].name; } if (I.GEM_EL[o.heart]) i.sock = o.heart; if (o.k === "cloak") { if (t >= 3) i.sail = 1; else if (o.body !== "flax") i.glide = o.body === "silk" ? 0.55 : 0.7; } i.gem = set ? I.SETS[set].b : 0xf0d890; return i;
}
export function make(o) {
  if (!knows(o.k)) return "You have not learned to make that."; const need = needOf(o); if (!enough(need)) return "You are short of something."; if (hero.bag.length >= 48) return "Your bag is full."; if (!pay(labour(o))) return "Not enough coin."; spend(need); const i = shape(o, Math.random()); hero.known.made = (hero.known.made || 0) + 1; let word = ""; if (i.set && know("s:" + i.set)) word = "So that is what it does: " + I.SETS[i.set].name + "."; give(i); emit("forged", i, true); emit("crafted", i); o.made = i.id; return word;
}
export const setKnown = (s) => !!hero.known["s:" + s];

/* ---------------------------------------------------------------
   The inkwell
   --------------------------------------------------------------- */
export const INK = { 1: [["glowmoss", 1], ["dust", 2], ["resin", 1]], 2: [["duskcap", 2], ["moonbell", 1], ["dust", 3]], 3: [["core", 1], ["venom", 1], ["amber", 1]], 4: [["goldsap", 1], ["pearl", 1], ["frostlily", 1]] };
export function inkIt(i, n) { if ((i.ink || 0) >= n) return "It has better in it already."; if (!enough(INK[n])) return "You are short of something."; spend(INK[n]); i.ink = +n; refresh(); emit("inscribed"); return ""; }
export const setPrice = (i) => 12 + i.t * 14; export const WARD = { f: "fire", w: "cold", a: "charge", e: "blow", l: "light", d: "dark" };
export function socket(i, g) { if (!have(g)) return "You have none."; if (!pay(setPrice(i))) return "Not enough coin."; spend([[g, 1]]); i.sock = g; refresh(true); emit("inscribed"); return ""; }
export const sockLine = (i) => { const el = I.GEM_EL[i.sock], n = { f: "fire", w: "frost", a: "lightning", e: "stone", l: "light", d: "dark" }[el]; return I.BASE[i.k].dmg ? "Every blow carries a little " + n + "." : el === "e" ? "Turns a little of every blow." : "Keeps out some " + n + "."; };

/* ---------------------------------------------------------------
   What it does while you wear it
   --------------------------------------------------------------- */
on("stats", () => { if (!me) return; const r = {}; for (const s of I.SLOTS) { const i = hero.eq[s]; if (!i || !i.sock || I.BASE[i.k].dmg) continue; const k = WARD[I.GEM_EL[i.sock]]; r[k] = (r[k] || 0) + (k === "blow" ? 0.03 : 0.1) * (1 + i.t * 0.12); } r.fire = (r.fire || 0) + stats.wardF; r.cold = (r.cold || 0) + stats.wardC; for (const k in r) r[k] = Math.min(0.6, r[k]); me.resist = r; });
let stung = 0, busy = false; on("hurt", (b, v, kind, from, info) => { if (busy || !me || from !== me || b === me || !(kind === "blow" || kind === "arrow") || info && (info.tick || info.magic) || S.time < stung) return; const w = hero.eq.weapon, el = w && I.GEM_EL[w.sock]; if (!el || b.dead) return; stung = S.time + 0.12; busy = true; try { touch(b, substance({ [el]: 1 }), 1.6 + w.t * 1.1 + hero.lvl * 0.07, { from: me, magic: true, ke: el === "e" ? 500 + w.t * 500 : 0 }); } finally { busy = false; } });
/* The bestiary: three of a kind and you have seen how it is put together. */
on("slain", (b, from) => { if (!hero || from !== me || !b.foe) return; hero.slain[b.foe] = (hero.slain[b.foe] || 0) + 1; for (const s in I.SETS) if (I.SETS[s].foe.test(b.foe) && !hero.known["s:" + s]) { let n = 0; for (const k in hero.slain) if (I.SETS[s].foe.test(k)) n += hero.slain[k]; if (n >= 3 && know("s:" + s)) emit("say", `You see how it is put together. ${M[I.SETS[s].from][0]} at the heart of a thing makes it ${I.SETS[s].name}.`); } });
/* A pattern turns up among the good finds. */
on("gathered", (k) => { if (!hero || Math.random() > 0.006 + rare(k) * 0.02) return; const l = [...AT.smith, ...AT.tailor].filter((q) => !knows(q)); if (!l.length) return; const q = l[Math.floor(Math.random() * l.length)]; know("p:" + q); emit("say", `Somebody dropped a pattern here: ${I.BASE[q].name.toLowerCase()}. You can read most of it.`); });
export function tick(dt) { if (!hero || !hero.boons.length || me.dead) return; let gone = false; for (const b of hero.boons) { b.left -= dt; if (b.left <= 0) gone = true; } if (gone) { const n = hero.boons.filter((b) => b.left <= 0).map((b) => b.nm); hero.boons = hero.boons.filter((b) => b.left > 0); refresh(); emit("say", n.join(" and ") + " has worn off."); } }
