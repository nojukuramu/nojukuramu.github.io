/* steel.js — what a weapon is with something shut in it, and what happens when two of them meet (MAGIC.md, section 13).
 *
 * Two numbers for anything you can be struck with: how SHARP it is and how BLUNT, which is to say whether it goes through a thing or moves it. What it
 * is made as gives it a start; what is shut inside does the rest, by what that stuff is and not by a list of elements: air drawn thin, ice, crystal,
 * a current, a straight clean light all make an edge finer; stone, gravity, water, the push of repulsion all make a blow heavier. A mixture
 * does some of both. Pure. */
import { substance, blend } from "./substance.js"; import { against } from "./react.js";
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** [sharp, blunt] as the smith, or nature, left it. */
export const MAKE = { sword: [0.7, 0.35], greatsword: [0.6, 0.85], spear: [0.8, 0.3], daggers: [0.85, 0.12], staff: [0.05, 0.55], wand: [0.02, 0.1], bow: [0.1, 0.3], shield: [0, 0.95], axe: [0.6, 0.6], rapier: [0.95, 0.12], hammer: [0, 1.2], glaive: [0.75, 0.45], sickles: [0.8, 0.15], sceptre: [0.05, 0.75], shortbow: [0.1, 0.2], greatbow: [0.1, 0.4], buckler: [0, 0.7], tower: [0, 1.1], fists: [0, 0.35], claw: [0.6, 0.35], bite: [0.65, 0.4], slam: [0, 1], arrow: [0.9, 0.12] };
/** How much a substance lends to an edge, and how much to a weight: -0.5..1 and 0..1. */
export function lends(s) {
  const keen = s.crystal * 1.3 + (s.frozen ? 0.8 * Math.min(1, s.rigid) : 0) + s.push * 0.8 + s.charge * 0.9 + s.mend * 0.5 + (s.molten ? 0 : s.heat * 0.6) + s.nul * 1.2 - s.mud * 0.8 - s.dust * 0.3;
  const heft = s.rigid * (s.frozen || s.crystal > 0.3 ? 0.35 : 1) + s.gravity * 0.9 + s.repel * 0.9 + s.wet * 0.5 + (s.molten ? 0.5 : 0) + s.pull * 0.45 + s.mud * 0.4; return [clamp(keen, -0.5, 1), clamp(heft, 0, 1)];
}
/** A weapon of this kind with v = { mix, q } in it, or nothing. */
export function edge(kind, v, cut) {
  let [s0, b0] = MAKE[kind] || MAKE.fists; if (cut) { s0 = s0 > 0.02 ? clamp(s0 + cut.sharp, 0, 1.1) : s0; b0 = Math.max(0, b0 + cut.blunt); } // cut: how it was ground (items.js cutOf)
  if (!v || !(v.q > 0.2)) return { sharp: s0, blunt: b0, dSharp: 0, dBlunt: 0, q: 0, s: null, way: "" };
  const s = substance(v.mix), [a, b] = lends(s), k = 1 - Math.exp(-v.q / 16), sharp = Math.max(0, s0 * (1 + a * k * 0.9) + (s0 > 0.02 ? a * k * 0.12 : 0)), blunt = b0 * (1 + b * k * 1.1) + b * k * 0.25, x = sharp - s0, y = blunt - b0;
  return { sharp, blunt, dSharp: x, dBlunt: y, q: v.q, s, way: Math.max(x, y) < 0.08 ? "" : x > y ? "keen" : "heavy" };
}
/** What that is worth in a blow: how much more it hurts, how much armour it does not notice, how much further it throws. */
export const worth = (e) => ({ harm: 1 + Math.max(0, e.dSharp) * 0.42 + e.dBlunt * 0.34, pierce: clamp(e.dSharp * 0.9, 0, 0.55), knock: 1 + e.dBlunt * 1.3 });
/**
 * Two blows meet. a and b: { power, e } where power is how hard each was struck and e is its edge(). hard: what b is made of, for being cut through
 * (steel 0.9, wood 0.25, claw 0.45). perfect: a was exactly on time.
 *
 * Whoever is stronger has their way, and it is the steel and the magic together that are weighed. Like meets like: the stronger drinks the weaker. Opposites
 * wear each other out: the stronger has something left. Anything else becomes a third thing between them.
 * how: "cut" (through it), "knock" (out of the hand), "hold" (both stopped), "break" (your guard goes).
 */
export function meet(a, b, hard, perfect) {
  const A = a.e, B = b.e; let M = a.power + A.q * 0.8, T = b.power + B.q * 0.8, between = "";
  if (A.s && B.s) { between = A.s.name === B.s.name ? "same" : against(A.s, B.s) ? "against" : "third"; if (between !== "third") { const k = A.q >= B.q ? 1.25 : 0.85; M *= k; } }
  let r = M / Math.max(0.5, T) * (perfect ? 1.5 : 1); const won = r >= 1.3, how = won ? (A.sharp > hard && A.sharp > A.blunt * 0.8 ? "cut" : "knock") : r >= 0.7 || perfect ? "hold" : "break"; return { r, how, between, perfect: !!perfect };
}
/** What is left between two that are neither alike nor opposite. */
export const third = (x, y) => { const q = Math.min(x.q, y.q); return { s: substance(blend(x.mix, x.q, y.mix, y.q)), mix: blend(x.mix, x.q, y.mix, y.q), q: q * 0.7 }; };
/**
 * What a guard costs whoever put it up, and a blow that was met costs whoever struck it. meet() says who had their way; this says what it did to the two of them, and it is the same sum both ways round.
 *  how, perfect: from meet(). hard: how much stronger the blow was than what met it (1 is even). T: its edge(). M: the edge it met. mass: of whoever is behind it, in kilograms, or carry: the momentum, for what was thrown
 *  body: the mass it is spent on. guard: 0..1, how much armour there is to share it out. shield, planted: a board on the arm, and feet on the ground.
 *
 * A blow is moved by weight and gets through by edge. So the heavy one throws you and the keen one bites round the guard; being on time turns most of it aside before it is yours to carry. A tenfold mass is not ten times the
 * shove, for no arm puts all of a dragon behind it: about double.
 * Out: v, metres a second you are put back at. react: stood, slid, reeled, thrown. chip: the share of the blow that came round the edge. tempo: how fast the next blow is, 1 as ever. secs: how long that lasts.
 */
export function brunt(o) {
  const w = clamp(Math.pow(Math.max(1, o.mass || 70) / 70, 0.35), 0.4, 4.6), hard = clamp(o.hard || 1, 0.2, 3.2), T = o.T, M = o.M || { sharp: 0, blunt: 0.35 }, turned = o.perfect ? 0.4 : 1, won = { hold: 1, cut: 0.25, knock: 0.35, back: 0.35, break: 1.15 }[o.how] || 1, way = won < 1 ? won + (1 - won) * clamp((w - 1.6) / 3, 0, 0.8) /* you may turn a titan's fist, and it is still a titan's fist */ : won;
  const heft = Math.pow(Math.max(20, o.body || 75) / 75, 0.7) * (1 + clamp(o.guard || 0, 0, 1) * 0.5) * (o.shield ? 1.3 : 1) * (o.planted === false ? 0.8 : 1.25) * (o.poise || 1), v = Math.min(14, (o.carry != null ? o.carry / 75 : 3.1 * w * Math.pow(hard, 0.8) * (0.3 + T.blunt)) * turned * way / heft);
  const react = v < 1.2 ? "stood" : v < 4 ? "slid" : v < 8.5 ? "reeled" : "thrown", chip = o.perfect || o.how !== "hold" ? 0 : clamp(T.sharp * 0.22 - M.blunt * 0.16 - (o.shield ? 0.3 : 0) - (o.guard || 0) * 0.12, 0, 0.15);
  const quick = o.how === "break" ? 0 : (o.perfect ? 0.12 : 0) + clamp((1 / hard - 1) * 0.3, 0, 0.25) + (o.how === "cut" ? 0.05 : 0), slow = clamp((v - 1) * 0.045 * (0.7 + T.blunt * 0.5), 0, 0.45) + (o.how === "break" ? 0.15 : 0);
  return { v, react, chip, tempo: clamp(1 + quick - slow, 0.5, 1.35), secs: 0.7 + v * 0.1 };
}
