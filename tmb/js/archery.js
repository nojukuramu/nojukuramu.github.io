/* archery.js — which shot it is. Pure: the bow's half of what combos.js is for steel, and the same idea.
 *
 * There is one button. Held, it draws, and the eye goes out along the arrow; let go, it shoots. Kept at the full with your feet still it steadies: the arrow goes further, flatter and harder, and what you
 * are pointing at is what it hits, however far. Let go just as it comes full and it is truer than either.
 * Tapped, there is no drawing to speak of: a string of quick ones, which like a sword's is another string if you let a beat go by, and which is another shot altogether out of a dash, a slide, a sprint, a
 * crouch, a wall or the air. What is shut in the bow goes on every one of them, as it goes on a blade's.
 * And a circle said while the string is back goes on the arrow, not out of the hand (hero.js, nock): it happens where the arrow does. Another said on top of that goes as circles go. */
export const TAP = 0.17, TRUE = 0.16, STEADY = 0.85;               // a press shorter than this is a tap; how long "just as it comes full" lasts; how long it takes to steady, seconds all
/* k: the body's name for it (SWINGS and SHOTS in pose.js). time: seconds; dmg: of a full draw's; v: m/s, of the bow's own; n, fan: how many and how wide, radians; at: turned from where you look [up, across]; the rest as in combos.js:
   pin: seconds held where they stand; foot: how the feet go under it (FEET, combos.js), and none for those that are let go on the move; pierce: how many it goes through; kick: what it does to you, [forward, up]. press: how to get it, for the sheet. */
export const SHOTS = {
  snap: { k: "snap", time: 0.36, dmg: 0.42, v: 0.72 }, snap2: { k: "snap2", time: 0.34, dmg: 0.42, v: 0.72 },
  twin: { name: "Pair", k: "twin", time: 0.42, dmg: 0.36, v: 0.74, n: 2, fan: 0.045, press: "Three taps" },
  volley: { name: "Volley", k: "volley", foot: "root", time: 0.62, dmg: 0.36, v: 0.7, n: 5, fan: 0.42, knock: 1.3, press: "Five taps" },
  pin: { name: "Pinned", k: "pin", foot: "plant", time: 0.5, dmg: 0.8, v: 1, pin: 1.6, press: "A tap or two, <b>a beat</b>, then a tap: it holds them where they stand" },
  split: { name: "Heartseeker", k: "pin", foot: "plant", time: 0.56, dmg: 1.15, v: 1.15, pierce: 2, press: "Three or four taps, <b>a beat</b>, then a tap: it goes through them" },
  passing: { name: "Passing shot", k: "passing", time: 0.42, dmg: 0.4, v: 0.8, n: 3, fan: 0.2, press: "<k>dash</k>, then tap" },
  low: { name: "Low shot", k: "low", time: 0.42, dmg: 0.7, v: 0.85, trip: 0.9, press: "Tap while sliding" },
  running: { name: "Running shot", k: "running", time: 0.38, dmg: 0.5, v: 0.85, swift: true, press: "Tap at a sprint: the faster, the harder" },
  rising: { name: "Rising shot", k: "rising", foot: "plant", time: 0.46, dmg: 0.62, v: 0.85, up: 8.5, press: "<k>crouch</k> and tap: it takes them off their feet" },
  hail: { name: "", k: "hail", time: 0.36, dmg: 0.34, v: 0.8, n: 3, fan: 0.13, kick: [0, 1.6], press: "Tap in the air" },
  stoop: { name: "Stoop", k: "stoop", time: 0.44, dmg: 1, v: 1, down: true, up: 4, kick: [0, 7.5], press: "<k>crouch</k> and tap in the air: straight down, and it sends you up" },
  wall: { name: "Off the wall", k: "running", time: 0.42, dmg: 1.05, v: 1.1, pierce: 1, press: "Tap after a wall jump" },
  answer: { name: "Answer", k: "passing", time: 0.36, dmg: 1.1, v: 1.05, crit: true, press: "Tap after a parry or a dodge" }
};
/** What this tap is. c: { air, crouch, slide, dashed, sprint, wall, gap, n (how many so far), beat (seconds since the last one was done with), airN }. */
export function choose(c) {
  if (c.gap) return "answer"; if (c.air) return c.wall ? "wall" : c.crouch || c.airN >= 4 ? "stoop" : "hail"; if (c.dashed) return "passing"; if (c.slide) return "low"; if (c.crouch) return "rising"; if (c.sprint) return "running";
  if (c.n > 0 && c.beat > 0.28) return c.n > 2 ? "split" : "pin"; return ["snap", "snap2", "twin", "snap", "volley"][c.n % 5];
}
/** The string ends with these; anything else goes on it. */
export const ends = (id) => id === "volley" || id === "pin" || id === "split";
/** What a drawn one is worth. k: how far back 0..1, steady 0..1, true_: let go as it came full. */
export function drawn(k, steady, true_) { return { dmg: (0.3 + 0.9 * k * k) * (1 + 0.45 * steady) * (true_ ? 1.3 : 1), v: (0.35 + 0.65 * k) * (1 + 0.75 * steady), aim: k > 0.97 ? Math.max(0.55, steady, true_ ? 1 : 0) : 0, pierce: steady > 0.95 ? 1 : 0 }; }
/** Harder for having come a long way: from thirty metres on, up to half as much again. */
export const far = (d) => 1 + 0.5 * Math.min(1, Math.max(0, d - 30) / 70);
/** How far back the string is, for whoever draws it: held, or in the middle of a tap. */
export function string(act, bow) { if (act && act.shot || act && KS.has(act.k)) { const t = act.t; return t < 0.42 ? 0.85 * Math.min(1, Math.max(0, (t - 0.04) / 0.26)) : 0; } return bow || 0; }
const KS = new Set(Object.values(SHOTS).map((s) => s.k)); export const isShot = (k) => KS.has(k);
