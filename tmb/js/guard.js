/* guard.js — not being hit: a blade put in the way, and a body taken out of it, each in more ways than one.
 *
 * Which way is chosen by the blow. F.threat says where it comes from and how high ({ a: the side, 0 ahead, + to the left as hitA has it; y: 0 at the feet, 1 over the head }), hero.js fills it in from who
 * is swinging and what with; where nobody knows (a friend over the wire, a guard put up at nothing) one that suits is dealt. The same one is not dealt twice running when another would do.
 *
 * A parry is not a set of angles. It is where the hand is, which way the blade points from it, and what the body does behind it: the places fencing has had names for since there was fencing. pose.js
 * brings the arm to it (wield), so a sword, a spear and two knives, in a long arm or a short one, all put steel on the same line; and anatomy.js sees that a wrist can do it.
 * A dodge is what the back, the knees and the feet do while js/hero.js moves you: laid over the dash, whole when something really was coming, a hint of it when nothing was, so that no two dashes are one dash. */
import { clamp, lerp, smooth, TAU } from "./util.js";
let T_ = null; /** pose.js lends its sheet: { add, mixTo, HP, FT, footMix }. */ export const borrow = (t) => { T_ = t; };
const pick = (list, last) => { const l = list.length > 1 ? list.filter((k) => k !== last) : list; return l[Math.floor(Math.random() * l.length)]; };

/* ---------------- parries ----------------
   at: the hand, [right, up, ahead (-)], out of the body's own metres; way: where the point is from it; push: how it goes on through; the rest as pose.js writes a pose. */
const P = {
  quarte: { at: [-0.1, 1.14, -0.44], way: [-0.12, 1, -0.32], push: [-0.16, 0.02, -0.06], chest: [-0.06, 0.38], spine: [-0.06, 0.16], head: [0.05, -0.42], feet: [[0.22, 0.11], [-0.24, 0.12]], low: 0.08 },
  sixte: { at: [0.3, 1.14, -0.44], way: [0.2, 1, -0.3], push: [0.15, 0.02, -0.05], chest: [-0.05, -0.36], spine: [-0.05, -0.15], head: [0.05, 0.42], feet: [[-0.22, 0.12], [0.24, 0.1]], low: 0.07 },
  quinte: { at: [0.3, 1.6, -0.36], way: [-1, 0.18, -0.22], push: [0, 0.1, -0.06], chest: [0.12, -0.12], spine: [0.06, -0.06], head: [0.2, 0.06], feet: [[0.2, 0.13], [-0.24, 0.14]], low: 0.17 },
  prime: { at: [-0.04, 1.46, -0.4], way: [-0.3, -0.8, -0.62], push: [-0.16, 0, -0.05], chest: [0.02, 0.44], spine: [0, 0.18], head: [0.02, -0.4], feet: [[-0.2, 0.12], [0.24, 0.1]], low: 0.06 },
  octave: { at: [0.34, 1.04, -0.4], way: [0.14, -0.72, -0.62], push: [0.14, -0.04, -0.04], chest: [-0.14, -0.32], spine: [-0.14, -0.14], head: [0.1, 0.34], feet: [[-0.24, 0.12], [0.26, 0.12]], low: 0.13 },
  septime: { at: [-0.06, 1.02, -0.42], way: [-0.34, -0.68, -0.6], push: [-0.14, -0.04, -0.04], chest: [-0.16, 0.34], spine: [-0.14, 0.15], head: [0.1, -0.34], feet: [[0.26, 0.12], [-0.24, 0.12]], low: 0.14 },
  // the point up by the shoulder and the flat turned to it: what comes slides off behind
  hanging: { at: [0.16, 1.62, -0.3], way: [-0.6, -0.62, -0.5], push: [0.08, 0.06, -0.08], chest: [0.08, 0.3], spine: [0.05, 0.14], head: [0.1, -0.28], feet: [[0.14, 0.13], [-0.3, 0.13]], low: 0.12 }
};
/* With an arm and no steel, or a shield: which hand (L or R) and where it goes. */
const BARE = {
  brushL: { left: [-0.14, 1.3, -0.4], sweep: [0.22, 0, 0], chest: [-0.05, -0.4], head: [0.04, 0.36] }, brushR: { right: [0.14, 1.3, -0.4], sweep: [-0.22, 0, 0], chest: [-0.05, 0.4], head: [0.04, -0.36] },
  highL: { left: [-0.06, 1.66, -0.3], sweep: [-0.08, 0.06, -0.04], chest: [0.1, -0.2], head: [0.12, 0.1], low: 0.12 }, highR: { right: [0.06, 1.66, -0.3], sweep: [0.08, 0.06, -0.04], chest: [0.1, 0.2], head: [0.12, -0.1], low: 0.12 },
  lowBoth: { left: [-0.1, 0.98, -0.42], right: [0.1, 0.94, -0.44], sweep: [0, -0.1, -0.04], chest: [-0.24, 0], spine: [-0.18, 0], head: [0.24, 0], low: 0.16 }, cross: { left: [0.05, 1.58, -0.38], right: [-0.05, 1.6, -0.4], sweep: [0, 0.07, -0.05], chest: [0.06, 0], head: [0.1, 0], low: 0.14 }
};
const SHIELD = { mid: { left: [-0.02, 1.2, -0.46], sweep: [0, 0, -0.1], chest: [-0.12, -0.42], head: [0.08, 0.38], low: 0.1 }, high: { left: [-0.04, 1.56, -0.34], sweep: [0, 0.08, -0.05], chest: [0.06, -0.3], head: [0.12, 0.24], low: 0.2 }, low: { left: [-0.08, 0.94, -0.42], sweep: [0, -0.04, -0.1], chest: [-0.26, -0.34], spine: [-0.16, -0.1], head: [0.24, 0.36], low: 0.2 }, out: { left: [-0.36, 1.24, -0.34], sweep: [-0.14, 0, -0.04], chest: [-0.06, 0.3], head: [0.06, -0.1], low: 0.09 } };
export const PARRIES = Object.keys(P), all = () => ({ steel: Object.keys(P), bare: Object.keys(BARE), shield: Object.keys(SHIELD) });

/** Which one, for a blow like this. hold: the weapon's sort (pose.js), or none; shield: there is one on the other arm. */
export function choose(hold, shield, t, last) {
  const a = t ? t.a : (Math.random() - 0.5) * 1.6, y = t ? t.y : [0.45, 0.7, 0.95][Math.floor(Math.random() * 3)], left = a > 0.12 ? 1 : a < -0.12 ? -1 : 0, high = y > 0.84, low = y < 0.42;
  if (shield) return "shield:" + pick(high ? ["high"] : low ? ["low"] : left > 0 ? ["out", "mid"] : ["mid", "mid2"], last && last.slice(7)).replace("mid2", "mid"); if (!hold || hold === "bow") return "bare:" + pick(high ? ["highL", "highR", "cross"] : low ? ["lowBoth"] : left > 0 ? ["brushL", "cross"] : left < 0 ? ["brushR", "cross"] : ["brushL", "brushR", "cross"], last && last.slice(5));
  return "steel:" + pick(high ? ["quinte", "hanging", left >= 0 ? "prime" : "quinte"] : low ? (left > 0 ? ["septime"] : left < 0 ? ["octave"] : ["septime", "octave"]) : left > 0 ? ["quarte", "prime"] : left < 0 ? ["sixte", "octave"] : ["quarte", "sixte", "prime", "hanging"], last && last.slice(6));
}
const AT = { R: null, L: null }, R1 = { p: [0, 0, 0], way: [0, 0, 0], w: 0 }, L1 = { p: [0, 0, 0], way: null, w: 0 };
/** Lay it on the sheet: k from choose(), u 0..1 through it, jolt 1..0 after it has met something. Gives back { R, L }: where each hand is to be brought, for wield(). plant: the feet may be placed. */
export function parry(k, u, jolt, hold, plant) {
  const [sort, name] = k.split(":"), g = (sort === "steel" ? P : sort === "bare" ? BARE : SHIELD)[name], met = jolt > 0, w = met ? smooth(0, 0.6, jolt) : smooth(0, 0.14, u) * (1 - smooth(0.62, 1, u)), go = met ? 1 : smooth(0.08, 0.4, u), shake = met ? Math.sin(jolt * 48) * 0.022 * jolt * jolt : 0, give = met ? smooth(0.5, 1, jolt) : 0; AT.R = AT.L = null;
  const { mixTo, footMix, HP } = T_, Q = {}; for (const b of ["chest", "spine", "head"]) if (g[b]) Q[b] = [g[b][0] + (b === "chest" ? give * 0.14 : 0), g[b][1] * lerp(0.35, 1, go), 0]; if (sort === "steel" && hold !== "greatsword" && hold !== "spear" && hold !== "daggers") Object.assign(Q, { armL: [0.35, 0, -0.75], foreL: [1.25] }); mixTo(Q, w);
  const put = (o, p, s, way) => { const q = g.push || g.sweep; for (let c = 0; c < 3; c++) o.p[c] = p[c] + q[c] * s * (go - 0.45) + (c === 2 ? give * 0.12 : 0) + shake; o.w = w; o.way = way; return o; };
  if (sort === "steel") { AT.R = put(R1, g.at, 1, g.way); if (hold === "daggers") { AT.L = put(L1, [-g.at[0] * 0.6 - 0.1, g.at[1] + 0.03, g.at[2] - 0.03], 1, [-g.way[0], Math.abs(g.way[1]) > 0.5 ? g.way[1] : 0.5, g.way[2]]); } } else { if (g.right) AT.R = put(R1, g.right, 1, null); if (g.left) AT.L = put(L1, g.left, 1, null); }
  if (plant) { const f = g.feet || [[0.2, 0.12], [-0.22, 0.12]]; footMix(f[0], f[1], w); HP[1] -= ((g.low || 0.08) + give * 0.05) * w; HP[2] += (0.03 + give * 0.08) * w; } return AT;
}

/* ---------------- dodges ----------------
   (u 0..1, w how much of it, x: which way along, +1 right, -1 left; z: +1 ahead). They write on the sheet. */
const wave = (u) => Math.sin(clamp(u, 0, 1) * Math.PI);
const D = {
  /** Back from the waist, and it goes by in front of the chin. */
  sway(u, w) { const s = Math.min(1, wave(u) * 1.25) * w; T_.mixTo({ hips: [0.22, 0, 0], spine: [0.42, 0, 0], chest: [0.4, 0, 0], head: [-0.5, 0, 0], armL: [0.7, 0, -0.75], foreL: [0.8], armR: [0.45, 0, 0.85], foreR: [0.7] }, s); T_.HP[1] -= 0.12 * s; T_.HP[2] += 0.1 * s; },
  /** Straight down under it. */
  duck(u, w, x) { const s = Math.min(1, wave(u) * 1.3) * w; T_.mixTo({ hips: [-0.42, 0, 0], spine: [-0.5, 0, -0.08 * x], chest: [-0.42, 0.15 * x, 0], head: [0.72, 0, 0], armL: [0.9, 0, -0.55], foreL: [1.6], armR: [0.35, 0, 0.7], foreR: [1.2] }, s); T_.HP[1] -= 0.36 * s; },
  /** Off the line by a shoulder's width, hips one way and head the other. */
  slip(u, w, x) { const s = Math.min(1, wave(u) * 1.25) * w; T_.mixTo({ hips: [-0.1, -0.3 * x, -0.16 * x], spine: [-0.12, -0.3 * x, -0.34 * x], chest: [-0.1, -0.42 * x, -0.32 * x], head: [0.1, 0.62 * x, 0.3 * x], armL: [0.85, 0, -0.35 - 0.3 * Math.max(0, -x)], foreL: [1.7], armR: [0.7, 0, 0.4 + 0.3 * Math.max(0, x)], foreR: [1.45] }, s); T_.HP[1] -= 0.13 * s; T_.HP[0] += 0.1 * x * s; },
  /** Down on one side of it and up on the other. */
  weave(u, w, x) { const s = Math.min(1, wave(u) * 1.35) * w, r = Math.cos(clamp(u, 0, 1) * Math.PI) * -x, dip = wave(u); T_.mixTo({ hips: [-0.25, 0.2 * r, -0.14 * r], spine: [-0.35 * dip - 0.05, 0.25 * r, -0.4 * r], chest: [-0.28, 0.3 * r, -0.34 * r], head: [0.5 * dip, -0.3 * r, 0.42 * r], armL: [0.95, 0, -0.25], foreL: [1.95], armR: [0.8, 0, 0.3], foreR: [1.7] }, s); T_.HP[1] -= 0.27 * s; T_.HP[0] += 0.13 * r * w * dip; },
  /** Right round what was coming, on the ball of a foot. */
  spin(u, w, x) { const s = smooth(0, 0.1, u) * (1 - smooth(0.72, 1, u)) * w, way = x < -0.2 ? 1 : -1; T_.mixTo({ spine: [0.2, 0, 0.16 * way], chest: [0.24, 0.2 * way, 0.1 * way], head: [-0.1, 0.3 * way], armL: [0.75, 0, 0.32], foreL: [1.75], armR: [0.5, 0, 0.75], foreR: [1.2], handR: [-1.2] }, s * 0.9); T_.add(0, 0.1 * s, way * TAU * smooth(0, 0.86, u), 0); T_.HP[1] -= 0.08 * s; },
  /** The same, low, one leg out. */
  whirl(u, w, x) { const s = smooth(0, 0.12, u) * (1 - smooth(0.7, 1, u)) * w, way = x < -0.2 ? 1 : -1; T_.mixTo({ hips: [-0.3, 0, 0.1 * way], spine: [-0.4, 0, 0], chest: [-0.2, 0.3 * way, 0], head: [0.55, 0.3 * way, 0], armL: [0.3, 0, -1.35], foreL: [0.35], armR: [0.3, 0, 1.35], foreR: [0.35], [way > 0 ? "legR" : "legL"]: [0.75, 0, way > 0 ? 0.75 : -0.75], [way > 0 ? "shinR" : "shinL"]: [-0.25], [way > 0 ? "legL" : "legR"]: [1.35, 0, 0], [way > 0 ? "shinL" : "shinR"]: [-2.1] }, s); T_.add(0, 0, way * TAU * smooth(0, 0.84, u), 0); T_.HP[1] -= 0.34 * s; },
  /** Both feet up, and it goes underneath. */
  hop(u, w, x) { const s = Math.min(1, wave(u) * 1.2) * w; T_.mixTo({ hips: [-0.12, 0, -0.08 * x], spine: [-0.22], chest: [-0.12], head: [0.25], legL: [1.65, 0, -0.16], shinL: [-1.9], legR: [1.4, 0, 0.16], shinR: [-1.95], footL: [-0.4], footR: [-0.4], armL: [0.5, 0, -1.25], foreL: [0.6], armR: [0.5, 0, 1.25], foreR: [0.6] }, s); T_.HP[1] += 0.2 * s; }
};
/** A dash with nothing to dodge: thrown the way it goes. x: +1 right, z: +1 ahead. One leg drives off and is left behind, the other is drawn up, the arms trail; then it opens out into the run it has become. */
export function dash(u, w, x, z) {
  const s = smooth(0, 0.16, u) * (1 - smooth(0.6, 1, u)) * w, go = smooth(0.1, 0.7, u), ahead = Math.max(0, z), back = Math.max(0, -z), side = Math.abs(x), a = x < 0 ? -1 : 1, lead = side > 0.5 ? a > 0 : true, L = lead ? "R" : "L", T = lead ? "L" : "R", o = lead ? 1 : -1;
  T_.mixTo({ hips: [-0.62 * ahead + 0.3 * back - 0.16 * side, -0.16 * o * ahead - 0.3 * x, -0.4 * x], spine: [-0.2 * ahead + 0.12 * back - 0.14 * side, 0, -0.2 * x], chest: [-0.16 * ahead - 0.12 * back - 0.1 * side, 0.26 * o * ahead - 0.25 * x, -0.1 * x], head: [0.72 * ahead - 0.18 * back + 0.25 * side, 0.4 * x, 0.42 * x],
    ["leg" + L]: [lerp(1.5, 1.05, go) * (ahead + side * 0.55) + 0.75 * back, 0, 0.5 * x], ["shin" + L]: [lerp(-1.9, -1.1, go) * (ahead + side * 0.6) - 0.5 * back], ["foot" + L]: [-0.15], ["leg" + T]: [lerp(-0.55, -0.85, go) * ahead + 0.35 * back - 0.1 * side, 0, 0.75 * x], ["shin" + T]: [lerp(-0.2, -0.75, go) * ahead - 1.1 * back - 0.25 * side], ["foot" + T]: [-0.75 * ahead - 0.35 * side],
    armL: [-0.8 * ahead + 0.7 * back + 0.25 * side, 0, -0.32 - 0.75 * Math.max(0, -x) - 0.35 * side], foreL: [0.35 + 0.5 * side + 0.5 * back], armR: [-0.95 * ahead + 0.7 * back + 0.25 * side, 0, 0.32 + 0.75 * Math.max(0, x) + 0.35 * side], foreR: [0.35 + 0.5 * side + 0.5 * back] }, s);
  T_.HP[1] -= (0.16 - 0.06 * back) * s; return s;
}
export const DODGES = Object.keys(D), spins = (k) => k === "spin" || k === "whirl";
/** Which way out of it: by how high it comes, and which way they are going already. real: something was there. */
export function evade(t, step, last, real) {
  const x = step ? step.x : 0, z = step ? step.z : 0, side = Math.abs(x) > 0.5, y = t ? t.y : 0.7; if (!real) return pick(side ? ["slip", "slip", "weave", "duck", "spin"] : z < -0.3 ? ["sway", "sway", "duck", "hop"] : ["duck", "slip", "weave", "whirl"], last);
  return pick(y < 0.42 ? ["hop", side ? "spin" : "hop", "sway"] : y > 0.84 ? (z < -0.3 ? ["sway", "duck"] : ["duck", "whirl", "weave", "slip"]) : side ? ["spin", "slip", "weave", "whirl"] : z < -0.3 ? ["sway", "duck", "spin"] : ["weave", "duck", "whirl", "slip", "spin"], last);
}
export const dodge = (k, u, w, x) => D[k](u, w, x < 0 ? -1 : 1);
/** Where a blow is coming from and how high, for whoever is to be hit by it. */
export function threat(me, from, info) {
  if (!from || from.x == null) return null; const m = from.move && from.move[0], l = Math.hypot(from.x - me.x, from.z - me.z) || 1, a = Math.atan2(-(from.x - me.x), -(from.z - me.z)) - (me.face || 0), swing = from.act_ && m && m.startsWith("swing") ? (Math.floor((from.cd && from.cd[m] || 0) * 7 + from.lvl) % 2 ? -0.35 : 0.35) : 0, tall = me.h || 1.8;
  let y = m === "swing2" || m === "slam" || m === "leap" || m === "dive" || m === "stoop" || from.h > tall * 1.35 ? 0.95 : m === "sweep" || m === "tail" || from.h < tall * 0.65 ? 0.32 : 0.65; if (info && info.y != null && me.y != null) y = clamp((info.y - me.y) / tall, 0.1, 1.1); void l; return { a: Math.atan2(Math.sin(a), Math.cos(a)) + swing, y };
}
