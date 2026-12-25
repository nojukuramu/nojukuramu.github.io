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
import { S, emit } from "../state.js";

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
  if (b.slip && !friend && from !== b && b.slip(from)) return 0;   // it went through where they were
  let pain = 0, kind = "", top = 0;
  const hurt = (v, t) => { v *= 1 - clamp(res[t] || 0, -1, 0.9); if (v > top) { top = v; kind = t; } pain += v; };

  /* like is drunk by like, at the skin as between two blades: some of it goes in, if there is room for it */
  if (o.magic && !friend && !o.own && b.virt && b.virt.length) for (const v of b.virt) { if (v.slot === "weapon" || v.slot === "armour" || substance(v.mix).name !== s.name) continue; const n = Math.min(q * DRINK, roomLeft(b, v)); if (n > 0.05) { q -= n; v.q += n; emit("drank", b, v, n); } }
  /* what is shut inside answers first: law 7 does not stop at the skin. It is spent in answering. */
  const I = b.virt && b.virt.length ? within(b) : null; let qh = q, qc = q, qd = q, qm = q;
  if (I) {
    if (s.heat > 0.02 && I.cool > 0.5) qh -= spend(b, "cool", s.heat * q * 0.6) / s.heat;
    if (s.cold > 0.02 && I.heat > 0.3) qc -= spend(b, "heat", s.cold * q * 0.6) / s.cold;
    if (s.wet > 0.3 && I.heat > 0.3) spend(b, "heat", s.wet * q * 0.3);
    if (s.drain + s.wither > 0.03 && I.mend > 0.5) qd -= spend(b, "mend", (s.drain + s.wither) * q * 0.6) / (s.drain + s.wither);
  }
  /* heat */
  if (s.heat > 0.02) {
    const q = qh;
    const shield = 1 - 0.65 * clamp(st.wet, 0, 1);
    hurt(s.heat * q * 2.7 * k * shield, "fire");
    st.wet = Math.max(0, st.wet - s.heat * q * 0.09);
    st.T += s.heat * q * 22 * shield / size;
    if (st.frozen > 0) { st.frozen = Math.max(0, st.frozen - s.heat * q * 0.4); st.chill = 0; }
    if (st.T > 150 && st.wet < 0.25) { st.burn = Math.max(st.burn, 3 + s.molten * 3); st.burnBy = from; }
  }
  /* cold */
  if (s.cold > 0.02) {
    const q = qc;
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
  if (s.charge > 0.04) { const iron = 1 + 0.45 * clamp(b.metal || 0, 0, 1); /* plate is a very good road, all the way in */ hurt(s.charge * q * 3 * k * iron * (1 + 0.6 * clamp(st.wet, 0, 1) + (I ? Math.min(0.4, I.wet * 0.03) : 0)), "charge"); st.stun = Math.max(st.stun, Math.min(1.1, s.charge * q * 0.035) / size * ((b.boss || b.lord) ? 0.3 : 1)); st.arc = 0.35; }
  /* being hit by something */
  if (o.ke) {
    let v = o.ke / 100 * (0.22 + s.rigid * (0.8 + (o.sharp || 0) * 0.7)) * Math.sqrt(k);
    if (st.frozen > 0 && v > 6) { v *= 1.7; st.frozen = 0; emit("shattered", b); }
    hurt(v, "blow");
  }
  /* order, and the undoing of it */
  if (s.mend > 0.03) {
    if (b.hollow) hurt(s.mend * q * 3.1 * k, "light");
    else if (!o.foeOnly) { const v = s.mend * qm * 1.8 * k * (I ? 1 / (1 + I.dark * 0.05) : 1); pain -= v; st.rot = Math.max(0, st.rot - v * 0.3); }
  }
  if (s.wither > 0.03 && !b.hollow) hurt(s.wither * qd * 2.3 * k, "dark");
  if (s.blight > 0.04) { st.rot += s.blight * q * 0.75 * k / size; st.rotBy = from; }
  if (s.drain > 0.03 && !friend) { const v = s.drain * qd * 1.7 * k; hurt(v, "dark"); if (from && from.heal && !from.dead) from.heal(v * 0.3); }
  /* holding, lifting, hiding */
  if (s.growth > 0.15 && !friend) st.root = Math.max(st.root, s.growth * q * 0.12 / size * ((b.boss || b.lord) ? 0.3 : 1));
  if (s.mud > 0.15 || s.molten) st.mire = Math.max(st.mire, 1.2);
  if (s.lift > 0.05) st.light = Math.max(st.light, s.lift * q * 0.3 / size);
  if (s.veil > 0.25 && !friend) st.blind = Math.max(st.blind, 1.2);
  if (s.nul > 0.1) { st.hush = Math.max(st.hush, s.nul * q * 0.15); if (b.virt && !friend) unmake(b, s.nul * q * 1.5); if (b.mana != null) b.mana = Math.max(0, b.mana - s.nul * q); }
  /* momentum is momentum: Δv = p / m */
  const m = (b.mass || 70) * (I ? clamp(1 + I.stone * 0.045 - (I.push + I.lift) * 0.025, 0.6, 2) : 1); // stone inside is weight, air inside is the want of it
  if (!b.fixed && !friend || (from === b && !o.mercy)) {
    let px = 0, py = 0, pz = 0;
    if (o.p) { px = o.p[0]; py = o.p[1]; pz = o.p[2]; }
    if (o.dir) { const j = (s.push * 46 + s.repel * 60) * q; px += o.dir[0] * j; py += o.dir[1] * j + j * 0.18; pz += o.dir[2] * j; }
    const cap = 24, f = 1 / m, dv = Math.hypot(px, py, pz) * f, g = dv > cap ? cap / dv : 1;
    if (dv > 0.05) b.shove ? b.shove(px * f * g, py * f * g, pz * f * g) : (b.vx += px * f * g, b.vy += py * f * g, b.vz += pz * f * g);
  }
  if (pain > 0.5 && o.magic && !friend) b.felt = { mix: s.mix, q: q * 0.6, at: S.time }; // for Absorb, which can take in what has only just landed
  if (o.mercy && friend && pain > 0) { st.burn = 0; return 0; }
  if (pain > 0.05 && b.hurt) b.hurt(pain, kind || "blow", from, o);
  else if (pain < -0.05 && b.heal) b.heal(-pain, from);
  if (st.burn > 0 && b.hollow && s.blackfire > 0.2) st.burn += 1;
  return pain;
}

/** Null undoes as much as there is of it, out of all the rooms alike, and not whatever it finds. */
function unmake(b, n) { let all = 0; for (const v of b.virt) all += v.q; if (!(all > 0)) return; const f = Math.min(1, n / all); for (const v of b.virt.slice()) { v.q *= 1 - f; if (v.q < 0.3) leave(b, v, "spent"); } }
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
    if (b.virt.length) rooms(b, dt, env); else if (b.chord && b.chord.length) b.chord.length = 0;
    for (let i = b.virt.length - 1; i >= 0; i--) { const v = b.virt[i]; if (v.t <= 0 || v.q < 0.3) leave(b, v, v.q < 0.3 ? "spent" : "time"); }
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
 * Shut `q` mana of a mixture inside a body, or in a thing it carries (`slot`: "body", "weapon", a piece of what it
 * wears, or "armour" for what a meal does). A thing has one room, so whatever is poured into it is mixed there.
 * More of the same tops it up, and keeps it as much longer as there is of it: a crumb does not keep a loaf fresh. Opposites in one room spend each other (law 7).
 * Different things are kept apart, three at most, and the oldest makes way: a
 * body has rooms. (They were mixed once. Strength and then stone skin made lava, which was correct, and awful.)
 */
/** A room is empty, one way or another: "time", "spent", "opened", "pushed" out by a fourth, "taken" by its own next ring. parcels.js says what follows. */
export function leave(b, v, how) { const i = b.virt.indexOf(v); if (i >= 0) b.virt.splice(i, 1); emit("faded", b, v, how); if (v.after) emit("left", b, v, how); }
export function infuse(b, mix, q, secs, slot, mult) {
  if (!b.virt) b.virt = [];
  q *= mult || 1;
  const s = substance(mix), mine = b.virt.filter((v) => v.slot === slot), old = slot === "weapon" || WORN[slot] ? mine[0] : mine.find((v) => substance(v.mix).name === s.name);
  if (!old && mine.length >= 3) leave(b, mine[0], "pushed");
  if (old && old.slot !== "body" && old.slot !== "armour" && against(substance(old.mix), s)) { const e = Math.min(old.q, q) * 0.9; emit("quenched", b); if (old.q >= q) old.q -= e; else { old.mix = mix; old.q = q - e; old.t = old.full = secs; } emit("infused", b, old); if (old.q < 0.3) { leave(b, old, "spent"); return null; } return old; }
  if (old) { const had = old.q; old.mix = blend(old.mix, had, mix, q); old.t = Math.max(old.t, old.t + (secs - old.t) * Math.min(1, q / had)); old.full = Math.max(old.full, old.t); old.q = Math.max(had, q) + Math.min(had, q) * 0.35; old.q0 = Math.max(old.q0 || 0, old.q); emit("infused", b, old); return old; }
  const v = { mix, q, q0: q, t: secs, full: secs, slot, after: null, c: null, asked: null };
  b.virt.push(v); emit("infused", b, v);
  return v;
}
/* ---------------------------------------------------------------
   The rooms, and what goes on in them (MAGIC.md, section 10)
   --------------------------------------------------------------- */
const IN = {}, KIND = { heat: (s) => s.heat, cool: (s) => s.cold + s.wet * 0.7 + (s.frozen ? 0.6 : 0), wet: (s) => s.wet, mend: (s) => s.mend, dark: (s) => s.pull + s.wither, stone: (s) => (s.molten ? 0 : s.rigid), push: (s) => s.push, lift: (s) => s.lift };
/** How much of each kind of thing a body has shut in it. What is in the weapon is the weapon's. */
export function within(b) { for (const k in KIND) IN[k] = 0; for (const v of b.virt || []) { if (v.slot === "weapon") continue; const s = substance(v.mix); for (const k in KIND) IN[k] += KIND[k](s) * v.q; } return IN; }
/** Use up to `n` of a kind from the rooms that have it. Returns how much there was. */
function spend(b, kind, n) { let got = 0; for (const v of b.virt) { if (v.slot === "weapon" || got >= n) continue; const k = KIND[kind](substance(v.mix)); if (k < 0.05) continue; const u = Math.min(v.q, (n - got) / k); v.q -= u; got += u * k; } if (got > 1) emit("answered", b, kind, got); return got; }
/** How much a body can hold before it begins to leak. */
export const holdsIn = (b) => b.holdIn || (b.kind === "thing" ? 3 + 6 * Math.cbrt((b.mass || 10) / 10) * (b.stuff === "stone" ? 1 : 0.7) : 60 + (b.lvl || 1) * 2);
/* and how much one room of it still has space for */
const roomLeft = (b, v) => { if (v.slot !== "body") return Math.max(0, (b.fits && b.fits[v.slot] || 0) - v.q); let q = 0; for (const w of b.virt) if (w.slot === "body") q += w.q; return Math.max(0, holdsIn(b) - q); }, DRINK = 0.35;
export const brimming = (b) => { let q = 0; for (const v of b.virt || []) if (v.slot === "body") q += v.q; return q > holdsIn(b); };
const FOE = { f: "w", w: "f", a: "e", e: "a", l: "d", d: "l" };
export const against = (s, t) => (s.heat > 0.05 && KIND.cool(t) > 0.3) || (KIND.cool(s) > 0.3 && t.heat > 0.05) || (s.mend > 0.3 && KIND.dark(t) > 0.3) || (KIND.dark(s) > 0.3 && t.mend > 0.3) || (s.push > 0.3 && t.rigid > 0.3 && !t.frozen) || (s.rigid > 0.3 && !s.frozen && t.push > 0.3) || (s.lift > 0.3 && t.rigid > 0.3) || (s.rigid > 0.3 && t.lift > 0.3);
/** Where on a body a thing is worn decides what it is good for: the same air in boots is speed, and in a cloak a soft fall. */
export const WORN = { head: { sight: 2, flow: 1.3, rest: 0.5 }, chest: { guard: 1.15, regen: 1.15, rest: 0.7 }, hands: { might: 1.2, reflex: 1.8, rest: 0.45 }, feet: { haste: 1.5, leap: 1.6, rest: 0.45 }, cloak: { feather: 1.6, stealth: 1.5, rest: 0.5 } };
/* Time passing inside. Rooms keep things apart, but not deaf: two that agree sound a third thing between them, faintly, and what
   that is is worked out by the same sum as everything else; two that are opposites wear each other through the wall. */
function rooms(b, dt, env) {
  brim(b, dt); const st = b.st, l = b.virt, air = env && env.air != null ? env.air : 18; let I = null; b.chord = b.chord || []; b.chord.length = 0; b.edge = b.edge || []; b.edge.length = 0;
  for (let i = 0; i < l.length; i++) {
    const v = l[i], s = substance(v.mix); let k = 1;
    if (s.heat > 0.05) k += st.wet * 0.8 + (st.frozen > 0 ? 2 : 0) + (air < 0 ? 0.4 : 0); // soaked, or out in the snow, a fire is kept at a cost
    if (KIND.cool(s) > 0.3) k += (st.burn > 0 ? 1.5 : 0) + (air > 30 ? 0.4 : 0);
    if (v.slot === "body") { for (let j = 0; j < l.length; j++) { const w = l[j]; if (j === i || w.slot !== "body") continue; const t = substance(w.mix); if (against(s, t)) k += 0.6; else if (j > i) { const c = substance(blend(v.mix, v.q, w.mix, w.q)); if (c.name !== s.name && c.name !== t.name && c.nul < 0.2 && !c.bare && !against(s, t)) b.chord.push([c, Math.min(v.q, w.q) * 0.4]); } } }
    if (v.slot === "weapon" || WORN[v.slot]) {
      // a thing holds what it is fine enough to hold, and a stone or a temper of the same element keeps it
      const e = b.keeps && b.keeps[v.slot]; if (e) k *= s.mix[e] > 0.35 ? 0.7 : FOE[e] && s.mix[FOE[e]] > 0.35 ? 1.4 : 1;
      if (v.slot === "weapon") for (const w of l) { if (w.slot !== "body") continue; const t = substance(w.mix), c = substance(blend(v.mix, v.q, w.mix, w.q)); if (c.name !== s.name && c.name !== t.name && c.nul < 0.2 && !c.bare && !against(s, t)) b.edge.push([c, Math.min(v.q, w.q) * 0.3]); }
    }
    v.t -= dt * k;
  }
  I = within(b); if (I.heat > 0.3) { const h = Math.min(1, I.heat * 0.08); st.wet = Math.max(0, st.wet - dt * h * 0.12); st.chill = Math.max(0, st.chill - dt * h * 0.4); if (st.frozen > 0) st.frozen = Math.max(0, st.frozen - dt * h); }
  if (I.mend > 0.5 && st.rot > 0) st.rot = Math.max(0, st.rot - dt * Math.min(3, I.mend * 0.15));
}
/*
 * More than you can hold is not inside. What is over the brim goes, a sixth of it in a second, and on its way out you feel a quarter of that as what it is, by touch() like anything else:
 * fire burns you, frost chills you, a current goes through you. What has no way to hurt has a way to be in the way: stone is in your legs, air has you off your balance, light only leaks.
 */
function brim(b, dt) {
  let all = 0, most = 0, of = null; for (const v of b.virt) if (v.slot === "body") all += v.q; const cap = holdsIn(b);
  for (const v of b.virt) { if (v.slot === "armour") continue; const over = v.slot === "body" ? Math.max(0, all - cap) * v.q / (all || 1) : Math.max(0, v.q - (b.fits && b.fits[v.slot] || 1e9)); if (over < 0.05) continue; const l = over * (1 - Math.exp(-dt / 6)); v.q -= l; b.spill = (b.spill || 0) + l * 0.25; if (over > most) { most = over; of = v; } }
  if (!of) { b.spill = 0; return; } const s = substance(of.mix); if (s.rigid > 0.3 && !s.molten && most > 2) b.st.mire = Math.max(b.st.mire, 0.6); b.spillT = (b.spillT || 0) + dt; if (b.spillT < 0.6) return; b.spillT = 0;
  const q = b.spill, a = S.time * 7.3; b.spill = 0; const was = b.felt; if (q > 0.05) touch(b, s, q, { from: null, magic: true, own: true, foeOnly: true, dir: [Math.cos(a), 0.2, Math.sin(a)] }); b.felt = was;
}
const SUM = {};
/** Everything a body's inner magic amounts to, added up. What is in the weapon is in the weapon: it only counts there. */
export function virtues(b) {
  for (const k in SUM) SUM[k] = 0;
  if (b.virt) for (const v of b.virt) { if (v.slot === "weapon") continue; const g = virtue(substance(v.mix), v.q), W = WORN[v.slot], w = W ? W.rest : v.slot === "armour" ? 0.8 : 1; for (const k in g) SUM[k] = (SUM[k] || 0) + g[k] * (W && W[k] || w); }
  if (b.chord) for (const [s, q] of b.chord) { const g = virtue(s, q); for (const k in g) SUM[k] = (SUM[k] || 0) + g[k]; }
  return SUM;
}
export const storedIn = (b, slot) => (b.virt || []).find((v) => v.slot === slot) || null;
/* What is in somebody, said short: [place, six shares in twentieths, mana, seconds left, seconds in all]. A dozen at most; and what a meal does is nobody's business. */
export const PLACES = ["body", "weapon", "head", "chest", "hands", "feet", "cloak"], SHARES = ["f", "w", "a", "e", "l", "d"];
export const pack = (b) => (b.virt || []).filter((v) => PLACES.includes(v.slot)).slice(0, 12).map((v) => [PLACES.indexOf(v.slot), ...SHARES.map((e) => Math.round((v.mix[e] || 0) * 20)), Math.round(v.q * 10) / 10, Math.round(v.t), Math.round(v.full)]);
/** Changes only when there is something to tell: time passing is not news, since whoever hears it has a clock. */
export const gist = (l, now) => l.map((r) => r.slice(0, 7).join() + ":" + Math.round(Math.log2(1 + r[7]) * 2) + ":" + Math.round((now + r[8]) / 6)).join("|");
/** Somebody's word for it, believed as far as it is possible. */
export function unpack(b, l) { const n = (v, a, c) => (typeof v === "number" && isFinite(v) ? clamp(v, a, c) : a); b.virt = (Array.isArray(l) ? l.slice(0, 12) : []).filter((r) => Array.isArray(r) && PLACES[r[0]]).map((r) => { const m = {}; SHARES.forEach((e, i) => { m[e] = n(r[1 + i], -20, 20) / 20; }); let t = 0; for (const e of SHARES) t += Math.abs(m[e]); for (const e of SHARES) m[e] = t ? m[e] / t : 0; const q = n(r[7], 0, 900); return { mix: m, q, q0: q, t: n(r[8], 0, 600), full: Math.max(1, n(r[9], 0, 600)), slot: PLACES[r[0]], after: null, c: null, asked: null }; }); }
export { HOT };
