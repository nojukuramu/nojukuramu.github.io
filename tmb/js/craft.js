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
 * The tables and the sums are makings.js; this spends, gives and remembers, and ui/menus.js draws it. Nothing like it was found
 * in the other apps to start from. */
import { S, on, emit } from "./state.js"; import * as I from "./items.js"; import { hero, me, stats, pay, give, giveMat, refresh } from "./hero.js"; import { touch } from "./magic/react.js"; import { substance } from "./magic/substance.js"; import * as K from "./makings.js"; import { CANVAS } from "./scripts.js"; import * as Dye from "./dyes.js"; const { EFFECT, TASTE, DISHES, DRAUGHTS, AT, FREE, LEAN, INK, rare, stew, needOf, labour } = K;

const M = I.MATS, who = () => ({ rank: hero.guild.rank, made: hero.known.made || 0, by: hero.name }); export const have = (k) => (hero.mats[k] || 0);
const spend = (l) => { for (const [k, n] of l) hero.mats[k] = Math.max(0, have(k) - n); }; export const enough = (l) => { const t = {}; for (const [k, n] of l) t[k] = (t[k] || 0) + n; return Object.keys(t).every((k) => have(k) >= t[k]); };
const know = (k) => { if (hero.known[k]) return false; hero.known[k] = 1; return true; };

/* ---------------------------------------------------------------
   The pot
   --------------------------------------------------------------- */
export function bottle(k) { if (!enough(DRAUGHTS[k])) { emit("deny"); return "That wants " + DRAUGHTS[k].map(([m, n]) => n + " " + M[m][0].toLowerCase()).join(" and ") + "."; } spend(DRAUGHTS[k]); hero.potions[k]++; emit("cooked", k); return ""; }
export const potKnown = (l) => l.length && hero.known["k:" + l.slice().sort().join("+")]; export function cook(l) {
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
export const knows = (k) => !!(FREE[k] || hero.known["p:" + k]), patternPrice = (k) => Math.round((40 + (I.BASE[k].dmg || 0) * 3 + (I.BASE[k].arm || I.BASE[k].worth || 0) * 6) / 5) * 5; export function learnPattern(k) { if (knows(k) || !pay(patternPrice(k))) return false; know("p:" + k); emit("bought"); return true; }
export const leanOf = (k) => LEAN[k] || null, bindings = () => Object.keys(LEAN).filter(have).sort((a, b) => rare(a) - rare(b)), hearts = () => Object.keys(M).filter((k) => have(k) && (I.setOfMat(k) || I.GEM_EL[k] || k === "core" || k === "shard"));
/** How it might come out, and what it would look like. */
export const range = (o) => K.range(o, who()), shape = (o) => K.shape(o, who(), 0);
export function make(o) {
  if (!knows(o.k)) return "You have not learned to make that."; const need = needOf(o); if (!enough(need)) return "You are short of something."; if (hero.bag.length >= 48) return "Your bag is full."; if (!pay(labour(o))) return "Not enough coin."; spend(need); const i = K.shape(o, who(), Math.random()); hero.known.made = (hero.known.made || 0) + 1; let word = ""; if (i.set && know("s:" + i.set)) word = "So that is what it does: " + I.SETS[i.set].name + "."; give(i); emit("forged", i, true, true); emit("crafted", i); o.made = i.id; return word;
}
export const setKnown = (s) => !!hero.known["s:" + s];

/* ---------------------------------------------------------------
   The inkwell
   --------------------------------------------------------------- */
export function inkIt(i, n) { if ((i.ink || 0) >= n) return "It has better in it already."; if (!enough(INK[n])) return "You are short of something."; spend(INK[n]); i.ink = +n; refresh(); emit("inscribed"); return ""; }
export const grindPrice = (i) => 14 + i.t * 16;
/** Taken back to the wheel: the same weapon, ground another way. */
export function regrind(i, gr) { if ((i.gr | 0) === gr) return ""; if (!pay(grindPrice(i))) return "Not enough coin."; if (gr) i.gr = gr; else delete i.gr; refresh(true); emit("forged", i, true, true); return ""; }
/** Cloth, or skin, stretched and sized until it will take a line. */
export function stretch(t) { const q = CANVAS[t]; if (!enough(q.need)) return "You are short of something."; const i = I.canvasOf(t, 1); if (!give(i)) return "Your bag is full."; spend(q.need); emit("inscribed"); return ""; }
export const setPrice = (i) => 12 + i.t * 14; export const WARD = { f: "fire", w: "cold", a: "charge", e: "blow", l: "light", d: "dark" };
export function socket(i, g) { if (!have(g)) return "You have none."; if (!pay(setPrice(i))) return "Not enough coin."; spend([[g, 1]]); i.sock = g; refresh(true); emit("inscribed"); return ""; }
export const sockLine = (i) => { const el = I.GEM_EL[i.sock], n = { f: "fire", w: "frost", a: "lightning", e: "stone", l: "light", d: "dark" }[el]; return I.BASE[i.k].dmg ? "Every blow carries a little " + n + "." : el === "e" ? "Turns a little of every blow." : "Keeps out some " + n + "."; };

/* ---------------------------------------------------------------
   The vats
   --------------------------------------------------------------- */
/** What it would take to make its coat this one. */
export const dyeBill = (i, coat) => Dye.bill(I.BASE[i.k].slot, i.t, i.coat, Dye.clean(coat));
/** Done, or a line saying why not. */
export function dye(i, coat) {
  if (!Dye.takes(i, I.BASE)) return "That will not take a dye."; const c = Dye.clean(coat), b = Dye.bill(I.BASE[i.k].slot, i.t, i.coat, c); if (!enough(b.need)) return "You are short of something."; if (!pay(b.coin)) return "Not enough coin."; spend(b.need); if (c) i.coat = c; else delete i.coat; refresh(true); emit("dyed", i); emit("gear"); return "";
}

/* ---------------------------------------------------------------
   What it does while you wear it
   --------------------------------------------------------------- */
on("stats", () => { if (!me) return; const r = {}; for (const s of I.SLOTS) { const i = hero.eq[s]; if (!i || !i.sock || I.BASE[i.k].dmg) continue; const k = WARD[I.GEM_EL[i.sock]]; r[k] = (r[k] || 0) + (k === "blow" ? 0.03 : 0.1) * (1 + i.t * 0.12); } r.fire = (r.fire || 0) + stats.wardF; r.cold = (r.cold || 0) + stats.wardC; for (const k in r) r[k] = Math.min(0.6, r[k]); me.resist = r; });
let stung = 0, busy = false; on("hurt", (b, v, kind, from, info) => { if (busy || !me || from !== me || b === me || !(kind === "blow" || kind === "arrow") || info && (info.tick || info.magic) || S.time < stung) return; const w = hero.eq.weapon, el = w && I.GEM_EL[w.sock]; if (!el || b.dead) return; stung = S.time + 0.12; busy = true; try { touch(b, substance({ [el]: 1 }), 1.6 + w.t * 1.1 + hero.lvl * 0.07, { from: me, magic: true, ke: el === "e" ? 500 + w.t * 500 : 0 }); } finally { busy = false; } });
/* The bestiary: three of a kind and you have seen how it is put together. */
on("slain", (b, from) => { if (!hero || from !== me || !b.foe) return; const got = K.partsOf(b.foe, b, b.K && b.K.loot, Math.random); for (const k in got) giveMat(k, got[k]); hero.slain[b.foe] = (hero.slain[b.foe] || 0) + 1; for (const s in I.SETS) if (I.SETS[s].foe.test(b.foe) && !hero.known["s:" + s]) { let n = 0; for (const k in hero.slain) if (I.SETS[s].foe.test(k)) n += hero.slain[k]; if (n >= 3 && know("s:" + s)) emit("say", `You see how it is put together. ${M[I.SETS[s].from][0]} at the heart of a thing makes it ${I.SETS[s].name}.`); } });
/* A pattern turns up among the good finds. */
on("gathered", (k) => { if (!hero || Math.random() > 0.006 + rare(k) * 0.02) return; const l = [...AT.smith, ...AT.tailor].filter((q) => !knows(q)); if (!l.length) return; const q = l[Math.floor(Math.random() * l.length)]; know("p:" + q); emit("say", `Somebody dropped a pattern here: ${I.BASE[q].name.toLowerCase()}. You can read most of it.`); });
export function tick(dt) { if (!hero || !hero.boons.length || me.dead) return; let gone = false; for (const b of hero.boons) { b.left -= dt; if (b.left <= 0) gone = true; } if (gone) { const n = hero.boons.filter((b) => b.left <= 0).map((b) => b.nm); hero.boons = hero.boons.filter((b) => b.left > 0); refresh(); emit("say", n.join(" and ") + " has worn off."); } }
