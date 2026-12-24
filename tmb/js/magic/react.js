/* react.js — what touching does (MAGIC.md, section 7).
 *
 * One function, touch(), for a spell, a sword with fire in it, a burning tree, a slime and the rain.
 * It moves heat, wet, charge and momentum into a body, and the body's own state decides what that
 * means: a soaked wolf does not catch fire, a soaked wolf in a frost is ice, and ice struck hard breaks.
 * Pain leaves through body.hurt(amount, kind, from), which combat.js gives everything that has any.
 *
 * Pure: bodies in, bodies changed. */

import { substance, virtue, blend } from "./substance.js";
import { clamp } from "../util.js";
import { emit } from "../state.js";

export const freshState = () => ({ T: 20, wet: 0, burn: 0, burnBy: null, chill: 0, frozen: 0, stun: 0, root: 0, mire: 0, rot: 0, rotBy: null, light: 0, blind: 0, hush: 0, arc: 0 });

/** How far a body resists being changed: big things take more changing. */
const bulk = (b) => Math.max(0.5, Math.cbrt((b.mass || 70) / 70));

/**
 * Stuff `s` with `q` mana in it touches body `b`.
 *   o: { from, mult, ke (joules), p [x,y,z] momentum, sharp, at [x,y,z], mercy, dt }
 * Returns the pain it caused (negative: the healing).
 */
export function touch(b, s, q, o) {
  if (b.dead || b.ghost) return 0;
  o = o || {};
  const st = b.st, k = o.mult || 1, size = bulk(b), from = o.from || null, res = b.resist || {};
  const friend = from && (from === b || (from.team === b.team && b.kind !== "thing"));
  let pain = 0, kind = "", top = 0;
  const hurt = (v, t) => { v *= 1 - clamp(res[t] || 0, -1, 0.9); if (v > top) { top = v; kind = t; } pain += v; };

  /* heat */
  if (s.heat > 0.02) {
    const shield = 1 - 0.65 * clamp(st.wet, 0, 1);
    hurt(s.heat * q * 2.7 * k * shield, "fire");
    st.wet = Math.max(0, st.wet - s.heat * q * 0.09);
    st.T += s.heat * q * 22 * shield / size;
    if (st.frozen > 0) { st.frozen = Math.max(0, st.frozen - s.heat * q * 0.4); st.chill = 0; }
    if (st.T > 150 && st.wet < 0.25) { st.burn = Math.max(st.burn, 3 + s.molten * 3); st.burnBy = from; }
  }
  /* cold */
  if (s.cold > 0.02) {
    hurt(s.cold * q * 1.5 * k, "cold");
    st.burn = 0;
    st.T = Math.max(-120, st.T - s.cold * q * 16 / size);
    st.chill += s.cold * q * (0.07 + 0.12 * clamp(st.wet, 0, 1)) / size;
    if (st.chill > 1 && st.frozen <= 0) { st.frozen = 2.6 / size * ((b.boss || b.lord) ? 0.4 : 1); st.chill = 0; emit("froze", b); }
  }
  /* wet */
  if (s.wet > 0.02) { st.wet = clamp(st.wet + s.wet * q * 0.09 / size, 0, 1.2); if (st.burn > 0) { st.burn = 0; emit("quenched", b); } st.T += (20 - st.T) * clamp(s.wet * q * 0.05, 0, 1); }
  if (s.dry > 0.1) st.wet = Math.max(0, st.wet - s.dry * q * 0.12 / size);
  /* charge walks through what is wet */
  if (s.charge > 0.04) { hurt(s.charge * q * 3 * k * (1 + 0.6 * clamp(st.wet, 0, 1)), "charge"); st.stun = Math.max(st.stun, Math.min(1.1, s.charge * q * 0.035) / size * ((b.boss || b.lord) ? 0.3 : 1)); st.arc = 0.35; }
  /* being hit by something */
  if (o.ke) {
    let v = o.ke / 100 * (0.22 + s.rigid * (0.8 + (o.sharp || 0) * 0.7)) * Math.sqrt(k);
    if (st.frozen > 0 && v > 6) { v *= 1.7; st.frozen = 0; emit("shattered", b); }
    hurt(v, "blow");
  }
  /* order, and the undoing of it */
  if (s.mend > 0.03) {
    if (b.hollow) hurt(s.mend * q * 3.1 * k, "light");
    else if (!o.foeOnly) { const v = s.mend * q * 1.8 * k; pain -= v; st.rot = Math.max(0, st.rot - v * 0.3); }
  }
  if (s.wither > 0.03 && !b.hollow) hurt(s.wither * q * 2.3 * k, "dark");
  if (s.blight > 0.04) { st.rot += s.blight * q * 0.75 * k / size; st.rotBy = from; }
  if (s.drain > 0.03 && !friend) { const v = s.drain * q * 1.7 * k; hurt(v, "dark"); if (from && from.heal && !from.dead) from.heal(v * 0.3); }
  /* holding, lifting, hiding */
  if (s.growth > 0.15 && !friend) st.root = Math.max(st.root, s.growth * q * 0.12 / size * ((b.boss || b.lord) ? 0.3 : 1));
  if (s.mud > 0.15 || s.molten) st.mire = Math.max(st.mire, 1.2);
  if (s.lift > 0.05) st.light = Math.max(st.light, s.lift * q * 0.3 / size);
  if (s.veil > 0.25 && !friend) st.blind = Math.max(st.blind, 1.2);
  if (s.nul > 0.1) { st.hush = Math.max(st.hush, s.nul * q * 0.15); if (b.virt && !friend) b.virt.length = 0; if (b.mana != null) b.mana = Math.max(0, b.mana - s.nul * q); }
  /* momentum is momentum: Δv = p / m */
  const m = b.mass || 70;
  if (!b.fixed && !friend || (from === b && !o.mercy)) {
    let px = 0, py = 0, pz = 0;
    if (o.p) { px = o.p[0]; py = o.p[1]; pz = o.p[2]; }
    if (o.dir) { const j = (s.push * 46 + s.repel * 60) * q; px += o.dir[0] * j; py += o.dir[1] * j + j * 0.18; pz += o.dir[2] * j; }
    const cap = 24, f = 1 / m, dv = Math.hypot(px, py, pz) * f, g = dv > cap ? cap / dv : 1;
    if (dv > 0.05) b.shove ? b.shove(px * f * g, py * f * g, pz * f * g) : (b.vx += px * f * g, b.vy += py * f * g, b.vz += pz * f * g);
  }
  if (o.mercy && friend && pain > 0) { st.burn = 0; return 0; }
  if (pain > 0.05 && b.hurt) b.hurt(pain, kind || "blow", from, o);
  else if (pain < -0.05 && b.heal) b.heal(-pain, from);
  if (st.burn > 0 && b.hollow && s.blackfire > 0.2) st.burn += 1;
  return pain;
}

const HOT = substance({ f: 1 });
/** What a body's state does to it as time passes. `env` = { rain 0..1, warm (°), inWater }. */
export function suffer(b, dt, env) {
  const st = b.st;
  if (b.dead) return;
  if (env && env.rain && !b.sheltered) st.wet = Math.min(0.75, st.wet + env.rain * dt * 0.09);
  if (env && env.inWater) { st.wet = 1; if (st.burn > 0) { st.burn = 0; emit("quenched", b); } }
  if (st.burn > 0) {
    st.burn -= dt * (b.flammable ? 0.25 : 1); st.T = Math.max(st.T, 180);
    if (st.wet > 0.35) st.burn = 0;
    b.tickBurn = (b.tickBurn || 0) + dt;
    if (b.tickBurn > 0.5) { b.tickBurn = 0; if (b.hurt) b.hurt((3.2 + (b.maxHp || 60) * 0.008) * (1 - clamp((b.resist && b.resist.fire) || 0, -1, 0.9)), "fire", st.burnBy, { tick: true }); }
  }
  if (st.rot > 0) { const v = Math.min(st.rot, (1.5 + st.rot * 0.22) * dt); st.rot -= v; b.tickRot = (b.tickRot || 0) + v; if (b.tickRot > 2) { if (b.hurt) b.hurt(b.tickRot, "blight", st.rotBy, { tick: true }); b.tickRot = 0; } }
  st.T += (20 - st.T) * Math.min(1, dt * 0.35);
  st.wet = Math.max(0, st.wet - dt * (0.035 + Math.max(0, st.T - 25) * 0.001));
  st.chill = Math.max(0, st.chill - dt * 0.18);
  for (const k of ["frozen", "stun", "root", "mire", "light", "blind", "hush", "arc"]) if (st[k] > 0) st[k] = Math.max(0, st[k] - dt);
  if (b.virt) {
    for (let i = b.virt.length - 1; i >= 0; i--) { const v = b.virt[i]; v.t -= dt; if (v.t <= 0) { b.virt.splice(i, 1); emit("faded", b, v); } }
    const V = virtues(b);
    if (V.regen && b.heal && !b.hollow) b.heal(V.regen * dt, null, true);
    if (V.rot && b.hurt) { b.tickRot = (b.tickRot || 0) + V.rot * dt; }
  }
}
/** Slowed, by everything that slows. 0 is held fast. */
export function pace(b) { const s = b.st; if (s.frozen > 0 || s.stun > 0 || s.root > 0) return 0; return (s.mire > 0 ? 0.55 : 1) * (1 - 0.35 * clamp(s.chill, 0, 1)); }

/* ---------------------------------------------------------------
   Inside: substances shut in vessels
   --------------------------------------------------------------- */
/**
 * Shut `q` mana of a mixture inside a body, or in a thing it carries (`slot`: "body" | "weapon" | "armour").
 * More of the same tops it up. Different things are kept apart, three at most, and the oldest makes way: a
 * body has rooms. (They were mixed once. Strength and then stone skin made lava, which was correct, and awful.)
 */
export function infuse(b, mix, q, secs, slot, mult) {
  if (!b.virt) b.virt = [];
  q *= mult || 1;
  const key = substance(mix).key, mine = b.virt.filter((v) => v.slot === slot), old = slot === "weapon" ? mine[0] : mine.find((v) => substance(v.mix).key === key);
  if (!old && mine.length >= 3) b.virt.splice(b.virt.indexOf(mine[0]), 1);
  if (old) { old.mix = blend(old.mix, old.q, mix, q); old.q = Math.max(old.q, q) + Math.min(old.q, q) * 0.35; old.t = Math.max(old.t, secs); emit("infused", b, old); return old; }
  const v = { mix, q, t: secs, full: secs, slot };
  b.virt.push(v); emit("infused", b, v);
  return v;
}
const SUM = {};
/** Everything a body's inner magic amounts to, added up. What is in the weapon is in the weapon: it only counts there. */
export function virtues(b) {
  for (const k in SUM) SUM[k] = 0;
  if (b.virt) for (const v of b.virt) { if (v.slot === "weapon") continue; const g = virtue(substance(v.mix), v.q), w = v.slot === "armour" ? 0.8 : 1; for (const k in g) SUM[k] = (SUM[k] || 0) + g[k] * w; }
  return SUM;
}
export const storedIn = (b, slot) => (b.virt || []).find((v) => v.slot === slot) || null;
export { HOT };
