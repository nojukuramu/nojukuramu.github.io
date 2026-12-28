/* manner.js — whose body it is: how a woman, a man and a child each stand, walk, run, and pass the time.
 *
 * pose.js works out what a body must do; this is how somebody does it. Three hands on one dial, so that nobody is a switch:
 * f (a woman's), m (a man's) and k (a child's) add up to one, and a tall twelve-year-old is a little of two.
 *   gait()    laid over the walk and the run: hips, shoulders, elbows, where the feet fall, how much bounce
 *   rest()    standing about, when nothing else is asked for
 *   POSES     what they find to do: hands on hips, hair behind an ear, a stretch, a hop; and what they do with the world,
 *             which is a dog, a cat on a wall, a fire, a stream, a flower, the rain on a palm
 *   lend()    small leanings on everything else: a jump, a crouch, a stance, a spell
 * An elbow is worked out from where the hand has to be (HAND), so a hand on a hip is on the hip of whoever's it is.
 * It costs a figure nothing but sums, and passers-by have it as well as you. */
import { B, sexOf } from "./people.js"; import { clamp, lerp, smooth, TAU } from "./util.js";

const { sin, cos, abs, max, min } = Math;
/** What this one is made of, or null for whatever is not a person. */
export function mannerOf(F) { if (F.man !== undefined) return F.man; const l = F.look; if (F.kind !== "person" || !l) return (F.man = null); const k = smooth(0.92, 0.74, l.tall == null ? 1 : l.tall), f = sexOf(l) * (1 - k); return (F.man = { f, m: 1 - k - f, k, girl: sexOf(l), beat: ((l.hair || 0) * 1.7 + (l.skin || 0) * 2.3) % 6.28 }); }

/* pose.js hands over its own tools once, so that both write on one sheet. */
let set, add, mixTo, HP, FT, footMix; export function borrowTools(t) { ({ set, add, mixTo, HP, FT, footMix } = t); }
/** Hands with somewhere to be: { s: 1 right -1 left, b: the bone it goes by, p: where from it, pole: which way the elbow points, w }. pose.js reaches for them and empties the list. */
export const HAND = [];
const hand = (s, b, x, y, z, w, px, py, pz) => { if (w > 0.01) HAND.push({ s, b, p: [x, y, z], pole: [(px == null ? 0.8 : px) * s, py == null ? -0.5 : py, pz == null ? 0.5 : pz], w }); };
const wrist = (s, x, y, z) => set(s > 0 ? B.handR : B.handL, x, y || 0, z || 0), arms = (P) => mixTo(P, 1), feet = (l, r) => footMix(l, r, 1), toes = (l, r) => { FT.tl = l; FT.tr = r; };
/* in, hold, out: 0..1 over n seconds of a thing that comes round again every n */
const pulse = (u, a, b, c, d) => smooth(a, b, u) * (1 - smooth(c, d, u)), hum = (t, a, b) => sin(t * a) * 0.6 + sin(t * b + 1.7) * 0.4;

/* ---------------------------------------------------------------
   Going
   --------------------------------------------------------------- */
/** g: { w walk 0..1, run 0..1, fast 0..1, c, s (cos and sin of the stride), dir, side, still } */
export function gait(M, g) {
  const { w, run, fast, c, s, dir } = g, { f, m, k } = M, walk = w * (1 - run), go = w * run, two = abs(s);
  if (f) { // the hips do the travelling and the elbows stay near the ribs
    const q = f * walk, r = f * go; add(B.hips, -0.01 * q, -c * 0.11 * q * dir - c * 0.05 * r * dir, -s * 0.075 * q - s * 0.06 * r); add(B.spine, 0.015 * q + 0.09 * r, c * 0.07 * q * dir, s * 0.085 * q + s * 0.05 * r); add(B.chest, 0.03 * (q + r), c * 0.02 * q * dir - c * 0.12 * r * dir, -s * 0.03 * q); add(B.head, -0.05 * r, 0, -s * 0.022 * q); HP[0] += -s * (0.014 * q + 0.008 * r);
    FT.L[1] -= 0.022 * q; FT.R[1] -= 0.022 * q; /* walking, a narrower line than a man's, but not so narrow that two legs make a V; running, they go where anybody's do */ const kick = 0.045 * r; if (FT.L[0] < 0) FT.L[2] += kick * two; if (FT.R[0] < 0) FT.R[2] += kick * two; HP[1] += 0.014 * r;
    // walking, the arms swing from the elbow with the hands a little out; running, the forearms are carried high and go across
    mixTo({ armL: [-c * 0.42 * dir + 0.02, 0, -0.1], armR: [c * 0.42 * dir + 0.02, 0, 0.1], foreL: [0.26 + max(0, -c * dir) * 0.3, 0, -0.08], foreR: [0.26 + max(0, c * dir) * 0.3, 0, 0.08], handL: [0.1, 0, -0.28], handR: [0.1, 0, 0.28] }, q * 0.75);
    mixTo({ armL: [-c * 0.64 * dir + 0.1, 0, -0.3], armR: [c * 0.64 * dir + 0.1, 0, 0.3], foreL: [1.72 - c * 0.12, 0, 0.42 - c * 0.2 * dir], foreR: [1.72 + c * 0.12, 0, -0.42 - c * 0.2 * dir], handL: [-0.12, 0, -0.34], handR: [-0.12, 0, 0.34] }, r * (1 - fast * 0.45));
  }
  if (m) { // the shoulders lead, the feet are planted wide and the arms hang clear of a bigger back
    const q = m * walk, r = m * go; add(B.hips, 0, c * 0.035 * q * dir, s * 0.028 * q); add(B.spine, -0.02 * q - 0.05 * r, 0, -s * 0.015 * q); add(B.chest, 0.045 * q - 0.05 * r, c * 0.1 * q * dir + c * 0.05 * r * dir, s * 0.055 * q + s * 0.05 * r); add(B.head, 0.05 * r - 0.02 * q, -c * 0.06 * (q + r) * dir, -s * 0.03 * q);
    FT.L[1] += 0.03 * q + 0.022 * r; FT.R[1] += 0.03 * q + 0.022 * r; HP[1] -= 0.012 * q + 0.016 * r; mixTo({ armL: [-c * 0.42 * dir, 0, -0.25], armR: [c * 0.42 * dir, 0, 0.25], foreL: [0.34 + max(0, -c * dir) * 0.25, 0, 0.12], foreR: [0.34 + max(0, c * dir) * 0.25, 0, -0.12] }, q * 0.6);
    mixTo({ armL: [-c * 1.05 * dir - 0.12, 0, -0.22], armR: [c * 1.05 * dir - 0.12, 0, 0.22], foreL: [1.5 + c * 0.25 * dir, 0, 0.08], foreR: [1.5 - c * 0.25 * dir, 0, -0.08] }, r * 0.7);
  }
  if (k) { // nothing is saved for later: knees up, head going, arms doing something else entirely
    const q = k * walk, r = k * go, b = cos(g.ph * TAU * 2), flap = sin(g.t * 2.1 + M.beat), plane = r * smooth(-0.15, 0.25, sin(g.t * 0.42 + M.beat)), back = r * (1 - smooth(-0.15, 0.25, sin(g.t * 0.42 + M.beat)));
    HP[1] += max(0, -b) * (0.03 * q + 0.035 * r); FT.L[2] += max(0, FT.L[2] - 0.03) * (0.5 * q + 0.35 * r); FT.R[2] += max(0, FT.R[2] - 0.03) * (0.5 * q + 0.35 * r); add(B.head, 0.03 * b * q, 0.1 * flap * q, -s * 0.09 * (q + r)); add(B.chest, 0.05 * q, -c * 0.12 * q * dir, s * 0.09 * q + s * 0.07 * r); add(B.hips, 0, 0, s * 0.03 * q);
    mixTo({ armL: [-c * 0.85 * dir, 0, -0.32], armR: [c * 0.85 * dir, 0, 0.32], foreL: [0.25], foreR: [0.25] }, q * 0.85);
    // sometimes a bird, sometimes something faster than a bird
    const tilt = sin(g.t * 1.7) * 0.28; if (plane > 0.02) { mixTo({ armL: [0.1, 0, -1.45 - tilt], armR: [0.1, 0, 1.45 - tilt], foreL: [0.1], foreR: [0.1], handL: [0, 0, -0.1], handR: [0, 0, 0.1] }, plane * 0.95); add(B.spine, 0, 0, tilt * 0.6 * plane); add(B.head, 0, 0, -tilt * 0.4 * plane); }
    if (back > 0.02) { mixTo({ armL: [-1.2 + c * 0.12, 0, -0.42], armR: [-1.2 - c * 0.12, 0, 0.42], foreL: [0.08], foreR: [0.08], handL: [-0.5], handR: [-0.5] }, back * 0.9); add(B.spine, -0.16 * back); add(B.head, 0.2 * back); }
  }
}
/** How far a performer's clip may have the arms and the back of somebody going: one actor did them all, and he was a man. */
export const actor = (M, run) => (M ? 1 - M.f * lerp(0.55, 0.88, run) - M.k * lerp(0.8, 0.97, run) - M.m * lerp(0.4, 0.45, run) : 1);

/* ---------------------------------------------------------------
   Standing
   --------------------------------------------------------------- */
/** i: how much of it. The weight is on one leg, and after a while on the other. */
export function rest(M, t, i, br) {
  const { f, m, k } = M, sh = smooth(-0.5, 0.5, sin(t * 0.31 + M.beat)) * 2 - 1, turn = 1 - abs(sh), on = sh > 0 ? 1 : 0;
  if (f) { const q = f * i; HP[0] += sh * 0.045 * q; add(B.hips, 0, -sh * 0.1 * q, sh * 0.095 * q); add(B.spine, 0.045 * q, sh * 0.05 * q, -sh * 0.125 * q); add(B.chest, 0.045 * q + 0.02 * br * q, sh * 0.05 * q, -sh * 0.045 * q); add(B.head, -0.02 * q, 0.1 * sin(t * 0.37) * q, sh * 0.075 * q);
    footMix([on ? 0.075 : -0.02, on ? 0.0 : -0.035, turn * 0.012], [on ? -0.02 : 0.075, on ? -0.035 : 0.0, turn * 0.012], q); FT.tl = 0.22 * q; FT.tr = -0.22 * q;
    mixTo({ armL: [0.1 + 0.02 * br, 0, -0.12], armR: [0.06 + 0.02 * br, 0, 0.12], foreL: [0.36, 0, 0.16], foreR: [0.3, 0, -0.1], handL: [0.05, 0, -0.2], handR: [0.05, 0, -0.05 + 0.2] }, q); }
  if (m) { const q = m * i; HP[0] += sh * 0.02 * q; HP[1] -= 0.012 * q; add(B.hips, 0.02 * q, 0.06 * sh * q, sh * 0.02 * q); add(B.spine, 0.02 * q, 0, -sh * 0.02 * q); add(B.chest, 0.07 * q + 0.028 * br * q, -0.04 * sh * q, 0); add(B.head, -0.05 * q, 0.16 * sin(t * 0.29) * q, 0);
    footMix([on ? 0.05 : -0.02, 0.055], [on ? -0.02 : 0.05, 0.055], q); FT.tl = 0.3 * q; FT.tr = -0.3 * q; mixTo({ armL: [-0.02 + 0.02 * br, 0, -0.27 - 0.02 * br], armR: [-0.02 + 0.02 * br, 0, 0.27 + 0.02 * br], foreL: [0.3, 0, 0.2], foreR: [0.3, 0, -0.2], handL: [-0.05, 0, 0.1], handR: [-0.05, 0, -0.1] }, q); }
  if (k) { const q = k * i, a = sin(t * 2.4 + M.beat), b = smooth(0.2, 0.7, sin(t * 0.5)), tw = a * 0.32 * b; HP[0] += sin(t * 1.2) * 0.02 * q; add(B.hips, 0, tw * 0.5 * q, sin(t * 1.2) * 0.05 * q); add(B.chest, 0.04 * q, tw * q, 0); add(B.head, 0.04 * q, (-tw + 0.45 * sin(t * 0.9) * (1 - b)) * q, 0.08 * sin(t * 0.7) * q);
    footMix([0.02, 0.01], [-0.01, 0.01], q); FT.tl = -0.12 * q; FT.tr = 0.12 * q; mixTo({ armL: [0.1 - tw * 1.1, 0, -0.2 - abs(tw) * 0.8], armR: [0.1 + tw * 1.1, 0, 0.2 + abs(tw) * 0.8], foreL: [0.2], foreR: [0.2] }, q); }
}

/* ---------------------------------------------------------------
   Things to do. (t: the body's own clock; u: seconds since it began; M: whose; br: breath)
   Where hands go is in metres on the body everybody is cut from; pose.js lets it out to fit.
   --------------------------------------------------------------- */
const hip = (s, w, y) => { hand(s, 0, s * 0.155, y == null ? 0.05 : y, 0.0, w == null ? 1 : w, 1, -0.05, 0.55); wrist(s, -0.2, 0, -s * 0.9); };
/** Down to something small on the ground, each in their own way: a man on one knee, a woman folded over both, a child flat on their heels. */
function down(M, br) {
  if (M.k > 0.5) { HP[1] = -0.5; HP[2] = 0.05; feet([0.02, 0.06, 0.03, -0.25], [0.02, 0.06, 0.03, -0.25]); toes(0.3, -0.3); set(B.spine, -0.42); set(B.chest, -0.1 + br * 0.015); }
  else if (M.f > 0.5) { HP[1] = -0.46; HP[2] = 0.1; feet([0.16, -0.035, 0, 0], [-0.1, -0.02, 0.1, -0.95]); set(B.hips, -0.05, 0.14); set(B.spine, -0.26); set(B.chest, -0.12 + br * 0.015, -0.08); }
  else { HP[1] = -0.44; HP[2] = 0.02; feet([0.34, 0.05], [-0.28, 0.03, 0.09, -1.0]); set(B.hips, -0.08); set(B.spine, -0.3); set(B.chest, -0.12 + br * 0.015); }
}
export const POSES = {
  /* ---- a woman's ---- */
  hipHand(t, u, M, br) { rest({ ...M, beat: -t * 0.31 + 1.5 }, t, 1, br); hip(1); mixTo({ armL: [0.05, 0, -0.14], foreL: [0.3, 0, 0.1] }, 1); add(B.head, 0.02, 0.18 * sin(t * 0.4), 0.09); },
  clasped(t, u, M, br) { rest(M, t, 1, br); for (const s of [1, -1]) { hand(s, 0, s * 0.022, -0.045 + s * 0.012, -0.175, 1, 0.9, -0.3, 0.5); wrist(s, -0.15, 0, -s * 0.45); } add(B.chest, 0.02, 0.05 * sin(t * 0.8)); add(B.head, -0.04, 0.14 * sin(t * 0.33), 0.07 * sin(t * 0.27)); },
  handsBehind(t, u, M, br) { const a = sin(t * 1.1), up = max(0, sin(t * 0.55)) ** 3; rest(M, t, 0.6, br); HP[1] += 0.05 * up; feet([0.0, -0.02, 0.05 * up, -0.6 * up], [0.03, -0.02, 0.05 * up, -0.6 * up]); for (const s of [1, -1]) { hand(s, 0, s * 0.03, 0.0 + s * 0.012, 0.17, 1, 0.9, -0.2, 0.7); wrist(s, 0.3, 0, -s * 0.3); } add(B.chest, 0.09, 0.12 * a); add(B.head, 0.02, -0.1 * a, 0.12 * sin(t * 0.55)); },
  hairTuck(t, u, M, br) { rest(M, t, 1, br); const c = u % 4.6 / 4.6, a = pulse(c, 0.04, 0.2, 0.7, 0.9), down_ = smooth(0.36, 0.66, c); hand(1, 4, lerp(0.075, 0.115, down_), lerp(0.16, -0.06, down_), lerp(-0.075, 0.005, smooth(0.2, 0.36, c)), a, 0.7, -0.8, -0.2); wrist(1, 0.3 * a, 0, -0.6 * a); hand(-1, 9, 0.0, 0.0, -0.03, 0, 0, 0, 0); mixTo({ armL: [0.4, 0, 0.2], foreL: [1.3, 0, 0.5] }, 0.25); add(B.head, -0.1 * a, 0.2 * a, 0.17 * a); },
  chinTouch(t, u, M, br) { rest(M, t, 1, br); hand(-1, 2, 0.1, -0.09, -0.155, 1, 0.8, -0.6, 0); wrist(-1, 0.1); hand(1, 4, 0.04, -0.075 + 0.006 * sin(t * 2.6), -0.115, 1, 0.35, -1, -0.15); wrist(1, 0.5, 0, 0.25); add(B.head, -0.03, 0.2 * hum(t, 0.31, 0.53), -0.1); },
  reachUp(t, u, M, br) { // both arms up and over, on the toes, then from side to side
    const c = min(1, u / 6.4), a = pulse(c, 0.02, 0.22, 0.8, 0.98), lean = sin(clamp((c - 0.3) / 0.46, 0, 1) * TAU) * a, up = pulse(c, 0.12, 0.28, 0.62, 0.8); rest(M, t, 1 - a * 0.7, br); HP[1] += 0.055 * up; HP[0] -= lean * 0.05; feet([0.0, -0.02, 0.055 * up, -0.65 * up], [0.02, -0.02, 0.055 * up, -0.65 * up]); add(B.spine, 0.14 * a, 0, -lean * 0.24); add(B.chest, 0.2 * a, 0, -lean * 0.2); add(B.head, 0.2 * a, 0, -lean * 0.12); mixTo({ armR: [2.85, 0, 0.16 - lean * 0.12], armL: [2.85, 0, -0.16 - lean * 0.12], foreR: [0.35], foreL: [0.35] }, a); if (a > 0.5) for (const s of [1, -1]) hand(s, 4, s * 0.02 - lean * 0.08, 0.5, -0.02, (a - 0.5) * 2, 1, 0.2, -0.3); wrist(1, 0.6 * a); wrist(-1, 0.6 * a); },
  smoothSkirt(t, u, M, br) { rest(M, t, 0.8, br); const c = u % 3.2 / 3.2, a = pulse(c, 0, 0.15, 0.75, 0.95), d = smooth(0.12, 0.55, c), sh = c > 0.55 ? sin((c - 0.55) * 60) * 0.012 * a : 0; for (const s of [1, -1]) { hand(s, 0, s * (0.11 + 0.03 * d), lerp(0.03, -0.24, d), -0.13 - 0.03 * d + sh, a, 0.9, -0.1, 0.5); wrist(s, 0.4, 0, 0); } add(B.spine, -0.2 * a * d); add(B.head, -0.3 * a, 0.1 * sin(t)); },
  /* ---- a man's ---- */
  fistsHips(t, u, M, br) { rest(M, t, 0.5, br); feet([0.02, 0.085], [0.0, 0.085]); toes(0.35, -0.35); hip(1); hip(-1); add(B.chest, 0.09 + 0.02 * br); add(B.head, 0.02, 0.5 * hum(t, 0.35, 0.21)); },
  beltThumbs(t, u, M, br) { rest(M, t, 1, br); for (const s of [1, -1]) { hand(s, 0, s * 0.095, 0.055, -0.135, 1, 1, -0.45, 0.3); wrist(s, 0.1, 0, -s * 0.35); } add(B.chest, 0.05); add(B.hips, 0.05); add(B.head, 0.0, 0.3 * hum(t, 0.27, 0.41)); },
  neckRub(t, u, M, br) { rest(M, t, 1, br); const c = u % 5 / 5, a = pulse(c, 0.02, 0.18, 0.78, 0.96), r = sin(u * 5.5) * a; hand(1, 3, 0.03 + 0.012 * r, 0.04, 0.085, a, 0.9, 0.35, -0.5); wrist(1, 0.2); add(B.head, -0.24 * a, 0.12 * r, -0.2 * a + 0.05 * r); add(B.chest, -0.05 * a, -0.06 * a); },
  chinRub(t, u, M, br) { rest(M, t, 0.9, br); feet([0.03, 0.06], [0, 0.06]); hand(-1, 2, 0.11, -0.1, -0.16, 1, 0.8, -0.6, 0.1); hand(1, 4, 0.02, -0.04, -0.11 - 0.004 * sin(t * 5), 1, 0.5, -1, -0.1); wrist(1, 0.35, 0, 0.3); add(B.head, -0.08, 0.18 * hum(t, 0.3, 0.47), 0.05); },
  armPull(t, u, M, br) { // one arm hauled across the chest, then the other, then both shoulders rolled
    const c = u % 8.4, one = pulse(c, 0.1, 0.8, 2.7, 3.3), two = pulse(c, 3.2, 3.9, 5.7, 6.3), roll = pulse(c, 6.2, 6.6, 7.9, 8.3); rest(M, t, 1, br); feet([0.02, 0.085], [0, 0.085]);
    for (const [s, a] of [[1, one], [-1, two]]) if (a > 0.01) { mixTo(s > 0 ? { armR: [1.45, 0, -0.85], foreR: [0.12] } : { armL: [1.45, 0, 0.85], foreL: [0.12] }, a); hand(-s, 2, -s * 0.02, 0.1, -0.23, a, 0.6, -0.9, -0.1); add(B.chest, 0, s * 0.35 * a); add(B.head, 0, -s * 0.3 * a); }
    if (roll > 0.01) { const r = u * 5; mixTo({ armL: [cos(r) * 0.3, 0, -0.35 - sin(r) * 0.12], armR: [cos(r) * 0.3, 0, 0.35 + sin(r) * 0.12], foreL: [0.5], foreR: [0.5] }, roll); add(B.chest, 0.1 * sin(r) * roll); } },
  backBend(t, u, M, br) { const c = min(1, u / 5.5), a = pulse(c, 0.04, 0.24, 0.7, 0.95), tw = sin(clamp((c - 0.25) / 0.5, 0, 1) * TAU) * a; rest(M, t, 0.6, br); feet([0.02, 0.095], [0, 0.095]); for (const s of [1, -1]) { hand(s, 0, s * 0.1, 0.1, 0.13, a, 1, -0.1, 0.4); wrist(s, 0.2 * a, 0, -s * 0.6 * a); } HP[2] -= 0.05 * a; add(B.hips, -0.1 * a); add(B.spine, 0.22 * a, tw * 0.3); add(B.chest, 0.24 * a, tw * 0.35); add(B.head, 0.2 * a, tw * 0.2); },
  fistPalm(t, u, M, br) { rest(M, t, 1, br); const c = u % 1.5 / 1.5, a = min(1, u * 2), hit = c < 0.3 ? smooth(0, 0.3, c) : 1 - smooth(0.4, 0.75, c); hand(-1, 2, 0.0, 0.0, -0.27, a, 0.9, -0.6, 0); wrist(-1, 0.2, 0, 0.3); hand(1, 2, lerp(0.17, 0.025, hit), 0.0, -0.27 + 0.02 * hit, a, 1, -0.2, 0.1); add(B.chest, 0.02, -0.08 + 0.08 * hit); add(B.head, 0.02, 0.18 * sin(t * 0.5)); },
  /* ---- a child's ---- */
  heelRock(t, u, M, br) { const a = sin(t * 2.6); rest(M, t, 0.3, br); HP[1] = 0.02; HP[2] = -a * 0.05; feet([0.01, 0, 0.018 * abs(a), a * 0.32], [0.01, 0, 0.018 * abs(a), a * 0.32]); for (const s of [1, -1]) { hand(s, 0, s * 0.03, 0.03, 0.16, 1, 0.9, -0.2, 0.7); wrist(s, 0.3); } add(B.hips, -a * 0.1); add(B.head, 0.12, 0.35 * sin(t * 0.7), 0.12 * sin(t * 1.1)); },
  hops(t, u, M, br) { const c = u * 1.9 % 1, h = max(0, sin((c - 0.25) / 0.6 * Math.PI)) * (c > 0.25 && c < 0.85 ? 1 : 0), sq = c < 0.25 ? sin(c / 0.25 * Math.PI) : c > 0.85 ? 0.6 * sin((c - 0.85) / 0.15 * Math.PI) : 0, one = floorOdd(u * 1.9 / 4); HP[1] = h * 0.17 - sq * 0.12; feet([0, 0.01, h * 0.17 + (one ? 0.16 : 0), -h * 0.6], [0, 0.01, h * 0.17, -h * 0.6]); mixTo({ armL: [0.3 - h * 0.4, 0, -0.5 - h * 0.9], armR: [0.3 - h * 0.4, 0, 0.5 + h * 0.9], foreL: [0.6], foreR: [0.6] }, 1); add(B.spine, -0.15 * sq); add(B.head, 0.1 * h + 0.08 * br * 0.2, 0.1 * sin(t)); },
  bird(t, u, M, br) { const a = min(1, u * 1.5), b = sin(t * 1.5) * 0.35; HP[1] = -0.02; HP[0] = b * 0.05; feet([0.04, 0.03, max(0, b) * 0.12], [-0.02, 0.03, max(0, -b) * 0.12]); arms({ armL: [0.1, 0, -1.5 * a - b], armR: [0.1, 0, 1.5 * a - b], foreL: [0.1], foreR: [0.1] }); add(B.hips, 0, sin(t * 0.7) * 0.5, b * 0.3); add(B.spine, -0.06, 0, b * 0.5); add(B.head, 0.12, 0, -b * 0.4); void br; },
  poke(t, u, M, br) { down({ k: 1, f: 0, m: 0 }, br); const p = max(0, sin(t * 3.1)) ** 3; hand(1, 0, 0.09 + 0.05 * sin(t * 0.8), -0.33 + 0.05 * (1 - p), -0.46, 1, 0.8, 0.4, 0.3); wrist(1, 0.3); mixTo({ armL: [1.0, 0, -0.15], foreL: [1.6, 0, 0.9] }, 1); add(B.head, 0.05, 0.12 * sin(t * 0.9), 0.14 * sin(t * 0.6)); },
  yawn(t, u, M, br) { const c = min(1, u / 4.2), a = pulse(c, 0.04, 0.3, 0.6, 0.85), e = pulse(c, 0.62, 0.72, 0.9, 1); rest(M, t, 0.6, br); add(B.chest, 0.2 * a); add(B.spine, 0.1 * a); add(B.head, 0.3 * a - 0.12 * e, 0, 0.1 * a); mixTo({ armL: [2.3, 0, -0.75], foreL: [1.3, 0, 0.2] }, a); hand(1, 4, 0.02, 0.06, -0.16, a, 0.7, -0.6, -0.2); hand(1, 4, 0.045 + 0.01 * sin(t * 13), 0.125, -0.125, e, 0.7, -0.6, -0.2); M.gape = a > 0.4; },
  skyPoint(t, u, M, br) { rest(M, t, 0.5, br); const a = min(1, u * 2), j = max(0, sin(t * 5)) * 0.06; mixTo({ armR: [2.35 + j, 0, 0.32], foreR: [0.08], handR: [0.1] }, a); hip(-1, a); HP[1] += 0.03 * a; feet([0, 0.01, 0.03 * a, -0.3 * a], [0.04, 0.01, 0.03 * a, -0.3 * a]); add(B.chest, 0.14 * a, 0.1); add(B.head, 0.38 * a, -0.18 * a, 0); },
  /* ---- anybody's, with the world in it ---- */
  petLow(t, u, M, br) { // the back of something on the ground in front, stroked from the ears to the tail; its head, now and then
    down(M, br); const a = min(1, u * 2.4), c = u * 0.62 % 1, s = smooth(0, 0.62, c), up = c > 0.62 ? sin((c - 0.62) / 0.38 * Math.PI) : 0, scr = floorOdd(u * 0.62 / 3), y = M.low || 0.42; const x = scr ? 0.02 + 0.02 * sin(u * 17) : lerp(-0.02, 0.17, s), z = scr ? -0.5 : lerp(-0.5, -0.45, s); reachWorld(1, x, y + up * 0.07, z, a);
    if (M.k > 0.5) reachWorld(-1, -0.12, y - 0.04, -0.46 - 0.02 * sin(u * 3), a); else if (M.f > 0.5) { hand(-1, 12, 0.03, -0.02, -0.09, a, 0.9, -0.2, 0.2); } else { hand(-1, 12, 0.02, 0.02, -0.1, a, 1, 0.1, 0.1); } add(B.head, -0.18, 0.05, 0.1 * sin(t * 0.8)); },
  petHigh(t, u, M, br) { rest(M, t, 0.4, br); feet([0.13, 0.02], [-0.1, 0.02]); const a = min(1, u * 2.4), c = u * 0.6 % 1, s = smooth(0, 0.62, c), up = c > 0.62 ? sin((c - 0.62) / 0.38 * Math.PI) : 0; reachWorld(1, lerp(-0.04, 0.2, s), M.high || 1.05, lerp(-0.52, -0.48, s), a, up * 0.08); add(B.spine, -0.1); add(B.head, clamp(((M.high || 1.05) - 1.3) * 0.7, -0.4, 0.5), 0.04, 0.12 * sin(t * 0.7)); },
  warmHands(t, u, M, br) { const rub = floorOdd(u / 3.4 + 0.5), a = min(1, u * 1.6), r = sin(t * 11) * 0.03; if (M.k > 0.5) down(M, br); else { rest(M, t, 0.7, br); add(B.spine, -0.12); } for (const s of [1, -1]) { if (rub) hand(s, 2, s * 0.018, -0.02 + r * s, -0.25, a, 0.9, -0.6, 0.1); else hand(s, 2, s * 0.13, -0.06 + 0.012 * sin(t * 1.3 + s), -0.42, a, 0.8, -0.7, 0.1); wrist(s, rub ? 0.2 : 0.95, 0, rub ? 0 : -s * 0.12); } add(B.head, -0.12, 0.1 * sin(t * 0.4)); },
  washFace(t, u, M, br) { down(M, br); const c = u % 3.6 / 3.6, a = min(1, u * 2), f = pulse(c, 0.36, 0.5, 0.74, 0.86); for (const s of [1, -1]) { hand(s, 4, s * 0.035, 0.07 + 0.015 * sin(t * 12) * f, -0.17, a * f, 0.7, -0.8, -0.1); reachWorld(s, s * 0.05, 0.12, -0.5, a * (1 - f)); wrist(s, 0.5); } add(B.spine, -0.1 * (1 - f)); add(B.head, -0.12 * (1 - f) + 0.02 * f); },
  smellFlower(t, u, M, br) { down(M, br); const c = min(1, u / 6), up = pulse(c, 0.3, 0.5, 0.86, 0.98), a = min(1, u * 2); reachWorld(1, 0.03, 0.2, -0.46, a * (1 - up)); hand(1, 4, 0.01, 0.015, -0.2, a * up, 0.7, -0.8, 0); hand(-1, 12, 0.02, 0.0, -0.09, a, 0.9, 0, 0.2); add(B.head, -0.16 * (1 - up) + 0.1 * up, 0, 0.13 * up); add(B.chest, 0.08 * up * sin(min(1, max(0, c - 0.45) * 4) * Math.PI)); },
  catchRain(t, u, M, br) { rest(M, t, 0.9, br); const a = min(1, u * 1.6); mixTo({ armR: [1.02, 0, 0.34], foreR: [0.62], handR: [0.1, 0, 1.35] }, a); add(B.head, lerp(0.3, -0.16, smooth(-0.2, 0.3, sin(t * 0.6))) * a, -0.18 * a, 0.06); add(B.chest, 0.05 * a); },
  skyward(t, u, M, br) { rest(M, t, 0.8, br); const a = min(1, u); if (M.f > 0.5) for (const s of [1, -1]) hand(s, 2, s * 0.02, 0.04 + s * 0.01, -0.15, a, 0.9, -0.8, 0); else if (M.k > 0.5) return POSES.skyPoint(t, u, M, br); else hip(-1, a); add(B.spine, 0.06 * a); add(B.chest, 0.13 * a); add(B.neck, 0.1 * a); add(B.head, 0.36 * a, 0.25 * sin(t * 0.25)); },
  catchBreath(t, u, M, br) { const a = min(1, u * 2.5), p = sin(t * 5.2); feet([0.03, 0.06], [0, 0.06]); HP[1] = -0.09 * a; HP[2] = 0.1 * a; add(B.hips, -0.5 * a); add(B.spine, -0.3 * a + 0.05 * p); add(B.chest, -0.05 + 0.07 * p); add(B.head, 0.5 * a); hand(1, 15, 0.02, 0.05, -0.075, a, 1, 0.1, 0.2); hand(-1, 12, -0.02, 0.05, -0.075, a, 1, 0.1, 0.2); void br; }
};
const floorOdd = (v) => Math.floor(v) % 2 === 1;
/** A place in front of the body and not on it: metres from between the feet, whatever size they are. */
function reachWorld(s, x, y, z, w, up) { if (w > 0.01) HAND.push({ s, b: -1, p: [x, y + (up || 0), z], pole: [0.75 * s, -0.4, 0.55], w }); wrist(s, 0.35); }

/* ---------------------------------------------------------------
   What to do next
   --------------------------------------------------------------- */
/* name: seconds of it. Whatever is not here is somebody else's (moves.js) or goes on until it is stopped. */
export const LAST = { hipHand: 7, clasped: 7, handsBehind: 7, hairTuck: 4.6, chinTouch: 6, reachUp: 6.4, smoothSkirt: 3.2, fistsHips: 7, beltThumbs: 7, neckRub: 5, chinRub: 6, armPull: 8.4, backBend: 5.5, fistPalm: 4.5, heelRock: 6, hops: 4.2, bird: 6, poke: 7, yawn: 4.2, skyPoint: 4.5, warmHands: 13, washFace: 7.2, smellFlower: 6, catchRain: 7, skyward: 8, catchBreath: 5, armsCrossed: 8 };
const HERS = ["hipHand", "clasped", "handsBehind", "hairTuck", "chinTouch", "reachUp", "smoothSkirt"], HIS = ["fistsHips", "beltThumbs", "neckRub", "chinRub", "armPull", "backBend", "fistPalm", "armsCrossed"], THEIRS = ["heelRock", "hops", "bird", "poke", "yawn", "skyPoint", "handsBehind"];
export const mine = (M) => (M.k > 0.5 ? THEIRS : M.f >= M.m ? HERS : HIS);
/** at: { fire, water, flower, rain, sky, tired, morning } what there is here to do something about; last: not that again. Gives a name in POSES. */
export function pick(M, at, last, r) {
  const R = r || Math.random; at = at || {}; if (at.tired) return "catchBreath"; const l = []; if (at.fire) l.push("warmHands", "warmHands", "warmHands"); if (at.rain) l.push("catchRain"); if (at.water) l.push("washFace"); if (at.flower) l.push("smellFlower"); if (at.sky) l.push("skyward"); const near = l.filter((k) => k !== last); if (near.length && R() < 0.5) return near[Math.floor(R() * near.length)];
  if (at.morning && R() < 0.4) { const k = M.k > 0.5 ? "yawn" : M.f >= M.m ? "reachUp" : "armPull"; if (k !== last) return k; } const own = mine(M).filter((k) => k !== last); return own[Math.floor(R() * own.length)];
}

/** For whoever is standing about in a street with nothing on their mind: a name now and then, and nothing between. */
export function idly(F, still, dt) { const M = mannerOf(F); if (!M) return null; const I = F.idly || (F.idly = { t: 2 + Math.random() * 9, k: null }); if (!still) { I.k = null; I.t = 2 + Math.random() * 6; return null; } if ((I.t -= dt) < 0) { I.k = I.k ? null : pick(M, null, I.was); if (I.k) I.was = I.k; I.t = I.k ? LAST[I.k] || 6 : 3 + Math.random() * 10; } return I.k; }

/* ---------------------------------------------------------------
   Everything else, leaned on a little
   --------------------------------------------------------------- */
/** st is pose()'s; q what pose.js has worked out: { t, run, walk, fk (the legs are not from the feet) }. */
export function lend(M, st, q) {
  const { f, m, k } = M, t = q.t; if (st.dead != null || st.dodge != null || st.roll != null) return;
  if (st.sit) { if (f) { add(B.legL, 0, 0, 0.14 * f); add(B.legR, 0.05 * f, 0, -0.14 * f); add(B.shinL, 0.05 * f, 0, 0); add(B.chest, 0.06 * f); } if (m) { add(B.legL, 0, 0, -0.24 * m); add(B.legR, 0, 0, 0.24 * m); add(B.spine, -0.1 * m); } if (k) { add(B.shinL, 0.35 * k * (1 + sin(t * 4)) * 0.6); add(B.shinR, 0.35 * k * (1 - sin(t * 4)) * 0.6); } return; }
  if (st.swim || st.climb || st.mantle || st.wings != null) { if (f) { add(B.legL, 0, 0, 0.05 * f); add(B.legR, 0, 0, -0.05 * f); } return; }
  if (!st.ground && !st.act && !st.slide && !st.dash && !st.step && !st.ride && !(st.charge > 0)) { // in the air: a leap, a bound, a star
    const up = clamp((st.vy || 0) / 6, -1, 1), a = 1 - (st.near || 0); if (f) { add(B.legL, 0.22 * f * a, 0, 0.07 * f); add(B.shinL, -0.35 * f * a); add(B.legR, -0.12 * f * a, 0, -0.06 * f); add(B.footL, -0.3 * f); add(B.footR, -0.35 * f); add(B.chest, 0.08 * f * a); add(B.armL, 0, 0, -0.12 * f); add(B.armR, 0, 0, 0.12 * f); add(B.handL, 0, 0, -0.35 * f); add(B.handR, 0, 0, 0.35 * f); }
    if (m) { add(B.legL, 0.1 * m, 0, -0.07 * m); add(B.legR, 0.18 * m, 0, 0.07 * m); add(B.shinR, -0.25 * m); add(B.spine, -0.08 * m); add(B.foreL, 0.35 * m); add(B.foreR, 0.35 * m); } if (k) { const s = max(0, 1 - abs(up)) * a; mixTo({ armL: [0.3, 0, -2.3], armR: [0.3, 0, 2.3], foreL: [0.2], foreR: [0.2], legL: [0.2, 0, -0.5], legR: [0.2, 0, 0.5], shinL: [-0.35], shinR: [-0.35] }, (0.35 + 0.6 * s) * k * a); } return; }
  if (q.fk) return; const still = 1 - q.walk;
  if (st.crouch) { if (f) { FT.L[1] -= 0.05 * f; FT.R[1] -= 0.05 * f; add(B.hips, 0, 0.12 * f, 0); } if (m) { FT.L[1] += 0.05 * m; FT.R[1] += 0.05 * m; } if (k) add(B.spine, -0.12 * k); return; }
  if (st.hold && still > 0.5) { if (f) { FT.L[1] -= 0.05 * f * still; FT.R[1] -= 0.05 * f * still; HP[1] += 0.022 * f * still; add(B.hips, 0, 0, 0.05 * f); add(B.spine, 0.04 * f, 0, -0.05 * f); add(B.chest, 0.04 * f); } if (m) { FT.L[1] += 0.03 * m * still; FT.R[1] += 0.03 * m * still; HP[1] -= 0.012 * m * still; add(B.chest, -0.02 * m); } if (k) { HP[1] += 0.012 * sin(t * 5) * k; } }
  // the free hand of a spell: hers opens like a page, his is a fist at the hip, a child's goes up with the other
  if (st.aiming || st.act && st.act.k === "cast") { const w = st.act ? pulse(st.act.t, 0.05, 0.3, 0.7, 1) : 1, free = st.act ? ["armL", "foreL", "handL", B.armL] : ["armR", "foreR", "handR", B.armR], s = st.act ? -1 : 1; if (!st.hold || st.act) { if (f) mixTo({ [free[0]]: [-0.35, 0, s * 0.95], [free[1]]: [0.4], [free[2]]: [0.25, 0, s * 0.5] }, 0.85 * w * f); if (m) mixTo({ [free[0]]: [-0.45, 0, s * 0.3], [free[1]]: [1.75] }, 0.85 * w * m); if (k) mixTo({ [free[0]]: [1.4, 0, s * 0.25], [free[1]]: [0.2] }, 0.85 * w * k); } }
}
/* The same thing done by different people. Laid over the poses pose.js already has, which are nobody's in particular. */
export const LEAN = {
  lean(M) { if (M.f) { add(B.legL, 0, 0, 0.05 * M.f); FT.L[1] -= 0.05 * M.f; add(B.hips, 0, 0, 0.09 * M.f); add(B.spine, 0, 0, -0.09 * M.f); } if (M.m) { FT.L[1] += 0.04 * M.m; FT.R[1] += 0.02 * M.m; } },
  cheer(M, t) { if (M.f) { mixTo({ armL: [1.5, 0, -0.25], armR: [1.5, 0, 0.25], foreL: [1.9], foreR: [1.9] }, 0.85 * M.f); add(B.head, 0, 0, 0.12 * sin(t * 4.2)); } if (M.m) mixTo({ armL: [0.1, 0, -0.35], foreL: [1.4] }, 0.85 * M.m); },
  wave(M, t) { if (M.f) { mixTo({ armR: [1.55, 0, 0.45], foreR: [1.7, 0, sin(t * 9) * 0.22] }, 0.9 * M.f); add(B.hips, 0, 0, 0.07 * M.f); add(B.spine, 0, 0, -0.08 * M.f); add(B.head, 0, 0, 0.06 * M.f); } if (M.k) { mixTo({ armL: [2.5, 0, -0.5 - 0.3 * sin(t * 9)], foreL: [0.2] }, M.k); HP[1] += abs(sin(t * 6)) * 0.04 * M.k; } },
  kneel(M) { if (M.f) { FT.L[1] -= 0.05 * M.f; FT.R[1] -= 0.04 * M.f; add(B.spine, 0.05 * M.f); } if (M.m) FT.L[1] += 0.05 * M.m; },
  sitGround(M, t) { if (M.f > 0.5) { /* folded to one side */ set(B.hips, 0.06, 0.25, 0.1); set(B.legL, 1.35, 0.55, -0.1); set(B.legR, 1.4, 0.75, 0.15); set(B.shinL, -2.3); set(B.shinR, -2.2); set(B.spine, -0.04, -0.12, -0.12); mixTo({ armR: [-0.25, 0, 0.5], foreR: [0.15], armL: [0.5, 0, 0.05], foreL: [0.8, 0, 0.3] }, 1); } else if (M.k > 0.5) { /* legs out in front, feet knocking together */ const a = sin(t * 2.2) * 0.25; set(B.hips, 0.12); set(B.legL, 1.5, 0.1, -0.28); set(B.legR, 1.5, -0.1, 0.28); set(B.shinL, -0.25); set(B.shinR, -0.25); set(B.footL, 0.1, a); set(B.footR, 0.1, -a); mixTo({ armL: [-0.55, 0, -0.3], armR: [-0.55, 0, 0.3], foreL: [0.1], foreR: [0.1] }, 1); add(B.spine, 0.1); } else { mixTo({ armR: [-0.6, 0, 0.35], foreR: [0.1] }, 0.9 * M.m); add(B.spine, 0.12 * M.m); } },
  dance(M, t) { const s = sin(t * 4.4); if (M.f) { add(B.hips, 0, 0, s * 0.12 * M.f); mixTo({ armR: [2.2 + s * 0.3, 0, 0.55], foreR: [0.9, 0, -0.3], armL: [2.2 - s * 0.3, 0, -0.55], foreL: [0.9, 0, 0.3] }, 0.6 * M.f); } if (M.m) { add(B.chest, 0.1 * s * M.m); FT.L[1] += 0.05 * M.m; FT.R[1] += 0.05 * M.m; } },
  drink(M) { if (M.f) { add(B.hips, 0, 0, 0.07 * M.f); add(B.spine, 0, 0, -0.08 * M.f); mixTo({ armL: [0.5, 0, 0.1], foreL: [1.35, 0, 0.5] }, 0.6 * M.f); } if (M.m) { FT.L[1] += 0.04 * M.m; FT.R[1] += 0.04 * M.m; } }
};
/** What a face does with it. */
export const GLAD = { petLow: 1, petHigh: 1, hops: 1, bird: 1, smellFlower: 1, handsBehind: 1, skyPoint: 1, cheer: 1, dance: 1, heelRock: 1 };
