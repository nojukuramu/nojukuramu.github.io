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
