/* launch.js — what throws you when you let go (MAGIC.md, section 15).
 *
 * The held launch was lifted from Hacks (movement.js) with one number for each weapon. Here it is upgraded into physics: legs, which
 * are only a good jump; whatever is shut in what you wear, boots first; and whatever you cast while you were braced, which pushed
 * you into the ground and is given back. Nothing in here knows a spell. It asks a substance how hard it pushes, and since what is
 * in the boots and what was cast are poured together by the sum of section 3, fire boots and a splash of water leave on steam.
 *
 * Pure. */
import { substance, blend, NOTHING } from "./substance.js"; import { subOf } from "./compile.js"; import { clamp } from "../util.js";

/** The most each can come to, as a share of the weapon's full launch (items.js WIELD). Legs are apart, and the same for everybody. */
export const GEAR = 0.4, SPELL = 0.7;
/** How hard a substance pushes a body off: what expands, jumps or shoves does it best, what is only heavy gives you something to kick against. */
export const kick = (s) => clamp((s.push + s.charge + s.steam + s.repel + s.heat * 0.6 + s.lift * 0.7 + s.rigid * 0.45 + s.liquid * 0.4 + s.pull * 0.4 + s.mend * 0.3) * (1 - Math.min(1, s.nul)), 0, 1.2);
/* Boots are under you. A body holds its magic everywhere, so little of it is behind the push, and less is in a hat. */
const UNDER = { feet: 1, body: 0.35 }, share = (slot) => (slot === "weapon" ? 0 : UNDER[slot] || 0.15);
/** What a stone set in the boots answers with, and what that asks of you: a stone has no mana of its own. */
export const stoneIn = (i) => 2 + i.t * 0.5 + i.up * 0.1, STONE_COST = 3;

/** How much of a cast stays with whoever is braced: all of it thrown behind, most of it thrown ahead, little of what happens over there. */
export const kept = (N) => (N.where === "aim" ? 0.25 : N.speed ? 0.7 + 0.3 * Math.max(0, -N.aim[1]) : 0.85);
/** Put a cast by. bank: { mix, q } or null. s, q: what came out, where that is not what the page says (Release). */
export function brace(bank, N, out, s, q) {
  if (N.vessel || (N.absorb && !N.speed) || (N.release && !s)) return bank; // what goes inside is counted where it went
  const mix = (s || subOf(N)).mix, n = (s ? q : N.total * N.power) * kept(N) * (out || 1); return bank ? { mix: blend(bank.mix, bank.q, mix, n), q: bank.q + n } : { mix, q: n };
}
/**
 * What there is to leave on. virt: a body's rooms (react.js). stone: { el, q } in the boots, or null. bank: from brace().
 * Speed goes as the root of energy, so twice the mana is not twice the launch. { gear, spell, s, q }: shares, and what it is made of.
 */
export function spring(virt, stone, bank) {
  let mix = NOTHING, g = 0; const pour = (m, q) => { if (q > 0) { mix = g ? blend(mix, g, m, q) : m; g += q; } };
  for (const v of virt || []) pour(v.mix, v.q * share(v.slot)); if (stone) pour(Object.assign({}, NOTHING, { [stone.el]: 1 }), stone.q); const b = bank ? bank.q : 0;
  if (!(g + b > 0)) return { gear: 0, spell: 0, s: null, q: 0 }; const s = substance(b ? (g ? blend(mix, g, bank.mix, b) : bank.mix) : mix), k = kick(s);
  return { gear: Math.min(GEAR, 0.32 * Math.sqrt(k * g / 10)), spell: Math.min(SPELL, 0.3 * Math.sqrt(k * b / 10)), s, q: g + b };
}
/** Boots pay for what they did: up to a fifth of what is in them. */
export function wear(virt, charge) { for (const v of virt || []) if (v.slot !== "weapon") v.q *= 1 - 0.2 * charge * share(v.slot); }
