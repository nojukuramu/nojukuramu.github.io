/* signs.js — every mark a circle may hold: its shape, its question, its line of help.
 *
 * One table for four readers: the recogniser matches strokes against the shapes, the grimoire draws
 * them, the interpreter asks what question each answers, and the codex prints the help. Shapes are
 * strokes in a unit box, y down, and are drawn upright on the page wherever they stand: a sign that had
 * to be turned to face the rim would make "V" and "^" the same sign at the top and the bottom.
 *
 * Pure. */

const TAU = Math.PI * 2;
const arc = (cx, cy, r, a0, a1, n) => { const o = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return o; };
const wave = (y) => { const o = []; for (let i = 0; i <= 12; i++) o.push([-1 + i / 6, y - Math.sin(i / 12 * TAU) * 0.28]); return o; };

/* ---------------- what ---------------- */
export const ELEMENTS = ["f", "w", "a", "e", "l", "d"];
export const SIGILS = {
  f: { name: "Fire", anti: "Rime", color: "#ff7a2e", strokes: [[[0, -1], [0.95, 0.75], [-0.95, 0.75], [0, -1]]], help: "Heat. Burns, melts, boils." },
  w: { name: "Water", anti: "Drought", color: "#3aa8ff", strokes: [[[-0.95, -0.75], [0.95, -0.75], [0, 1], [-0.95, -0.75]]], help: "Weight that flows. Wets, quenches, carries heat away." },
  a: { name: "Air", anti: "Stillness", color: "#6fe3bd", strokes: [[[0, -1], [0.95, 0.75], [-0.95, 0.75], [0, -1]], [[-0.85, 0.12], [0.85, 0.12]]], help: "Almost no weight, all push." },
  e: { name: "Earth", anti: "Levity", color: "#c79a56", strokes: [[[-0.95, -0.75], [0.95, -0.75], [0, 1], [-0.95, -0.75]], [[-0.85, -0.12], [0.85, -0.12]]], help: "Heavy and hard. It stays." },
  l: { name: "Light", anti: "Fading", color: "#ffd65c", strokes: [[[0, -1], [0, 1]], [[-0.87, -0.5], [0.87, 0.5]], [[-0.87, 0.5], [0.87, -0.5]]], help: "Order. Mends the living, unmakes the hollow." },
  d: { name: "Dark", anti: "Dawn", color: "#9a6bff", strokes: [[...arc(0, 0, 1, -0.95, -0.95 - 4.38, 20), ...arc(0.42, 0, 0.82, 1.72, 1.72 + 2.84, 12).slice(1)]], help: "The pull of absence. Draws in, hides, takes." }
};

/* ---------------- everything else ---------------- */
export const SIGNS = {
  // how much
  draw:    { q: "much", name: "Draw", strokes: [[[-0.9, -0.9], [0, 0], [0.9, -0.9]], [[-0.9, 0], [0, 0.9], [0.9, 0]]], help: "Pours more mana into the same form: denser, heavier, hotter." },
  many:    { q: "much", name: "Many", strokes: [[[-0.8, -0.9], [-0.8, 0.9]], [[0, -0.9], [0, 0.9]], [[0.8, -0.9], [0.8, 0.9]]], help: "Splits it into several, fanned out." },
  vast:    { q: "much", name: "Vast", strokes: [[[-0.9, 0.05], [-0.9, -0.9], [0.05, -0.9]], [[0.9, -0.05], [0.9, 0.9], [-0.05, 0.9]]], help: "The same mana in a larger form: it reaches more, and gives less to each. The bigger the sign, the larger." },
  take:    { q: "much", name: "Take", strokes: [[[-0.8, -0.95], [-0.8, 0.2], ...arc(0, 0.15, 0.8, Math.PI, 0, 10), [0.8, 0.2], [0.8, -0.95]]], help: "Uses what is lying near: a boulder, a lake, a fire. Costs less than half." },
  // where
  afar:    { q: "where", name: "Afar", strokes: [[[-0.85, -0.85], [0.85, 0.85]], [[0.85, -0.85], [-0.85, 0.85]]], help: "Where you aim. Alone in a ring joined to the rest, you reach there first. Beside a sigil, it is made in your hand and has to travel." },
  above:   { q: "where", name: "Above", strokes: [[[-0.95, 0.6], [0, -0.6], [0.95, 0.6]]], help: "Higher up, and the bigger the higher. Alone in a ring joined to the rest, it opens up there." },
  around:  { q: "where", name: "Around", strokes: [[[-0.8, -0.8], [0.8, -0.8], [0.8, 0.8], [-0.8, 0.8], [-0.8, -0.8]]], help: "Goes out on every side at once." },
  vessel:  { q: "where", name: "Vessel", strokes: [[[-0.85, -0.95], [0, 0.05], [0, 0.95]], [[0.85, -0.95], [0, 0.05]]], help: "Turns the magic inward: into you, or into the thing the circle is drawn on." },
  // form
  lance:   { q: "form", name: "Lance", strokes: [[[0, -1], [0.34, 0], [0, 1], [-0.34, 0], [0, -1]]], help: "Long and pointed. Goes through things." },
  edge:    { q: "form", name: "Edge", strokes: [arc(-0.55, 0, 1.05, -1.2, 1.2, 14)], help: "A crescent that sweeps wide." },
  wall:    { q: "form", name: "Wall", strokes: [[[-0.9, -0.8], [0.9, -0.8]], [[-0.9, 0], [0.9, 0]], [[-0.9, 0.8], [0.9, 0.8]]], help: "Stands up from the ground, across your way." },
  dome:    { q: "form", name: "Dome", strokes: [[[-0.95, 0.55], ...arc(0, 0.5, 0.95, Math.PI, TAU, 14), [0.95, 0.55], [-0.95, 0.55]]], help: "A hollow shell." },
  mist:    { q: "form", name: "Mist", strokes: [wave(-0.4), wave(0.4)], help: "Spreads out: a cloud, a breath, a pool." },
  pillar:  { q: "form", name: "Pillar", strokes: [[[-0.6, -0.95], [0.6, -0.95]], [[0, -0.95], [0, 0.95]], [[-0.6, 0.95], [0.6, 0.95]]], help: "A column from the ground up." },
  serpent: { q: "form", name: "Serpent", strokes: [[[0.6, -0.75], [0.2, -0.98], [-0.35, -0.92], [-0.6, -0.55], [-0.4, -0.2], [0.35, 0.15], [0.6, 0.5], [0.35, 0.9], [-0.2, 0.98], [-0.6, 0.75]]], help: "A long body with a head, that swims through the air." },
  wheel:   { q: "form", name: "Wheel", strokes: [arc(-0.35, 0, 0.62, Math.PI * 0.5, Math.PI * 1.5, 9).map(([x, y]) => [x, y * 1.5]), arc(0.35, 0, 0.62, -Math.PI * 0.5, Math.PI * 0.5, 9).map(([x, y]) => [x, y * 1.5]), [[-0.97, 0], [0.97, 0]]], help: "Rolls along the ground, faster downhill, and over whoever is there." },
  fangs:   { q: "form", name: "Fangs", strokes: [[[-0.95, 0.5], [-0.63, -0.7], [-0.32, 0.5], [0, -0.7], [0.32, 0.5], [0.63, -0.7], [0.95, 0.5]], [[-0.95, 0.85], [0.95, 0.85]]], help: "A row of points that comes up out of the ground, one after another." },
  breath:  { q: "form", name: "Breath", strokes: [[[-0.9, 0], [0.9, -0.9]], [[-0.9, 0], [0.9, 0]], [[-0.9, 0], [0.9, 0.9]]], help: "Pours out of your hand, and goes where you turn, for as long as it lasts." },
  noose:   { q: "form", name: "Noose", strokes: [[[0, 0.95], [0, 0.3], ...arc(0, -0.32, 0.62, Math.PI / 2, Math.PI * 2.5, 16)]], help: "A ring on the ground that draws shut, and drags in what is inside it." },
  // motion
  throw:   { q: "motion", name: "Throw", strokes: [[[0, 1], [0, -1]], [[-0.6, -0.35], [0, -1], [0.6, -0.35]]], help: "Launches it. Where the sign stands on the ring is which way; the top is where you aim." },
  hold:    { q: "motion", name: "Hold", strokes: [[[-0.7, -0.95], [-0.7, 0.95]], [[0.7, -0.95], [0.7, 0.95]], [[-0.7, 0], [0.7, 0]]], help: "Hangs where it is. Nothing pulls it down." },
  seek:    { q: "motion", name: "Seek", strokes: [(() => { const o = []; for (let i = 0; i <= 28; i++) { const t = i / 28, a = t * TAU * 2.1; o.push([Math.cos(a) * t, Math.sin(a) * t]); } return o; })()], help: "Turns towards the nearest thing that means you harm." },
  orbit:   { q: "motion", name: "Orbit", strokes: [arc(0, 0, 0.95, -0.6, -0.6 - 5.0, 20)], help: "Circles you, or whatever it began at." },
  tie:     { q: "motion", name: "Tie", strokes: [[[-0.95, -0.95], [-0.95, 0.95]], [[0.95, -0.95], [0.95, 0.95]], [[-0.95, -0.8], [-0.5, -0.05], [0, 0.2], [0.5, -0.05], [0.95, -0.8]]], help: "A strand runs to the last magic you tied. Whatever crosses it is touched by both." },
  // time
  bind:    { q: "time", name: "Bind", strokes: [(() => { const o = []; for (let i = 0; i <= 28; i++) { const t = i / 28 * TAU; o.push([Math.sin(t), Math.sin(t * 2) * 0.48]); } return o; })()], help: "Holds the form longer. You pay by the second." },
  wait:    { q: "time", name: "Wait", strokes: [[[-0.8, -0.95], [0.8, -0.95], [-0.8, 0.95], [0.8, 0.95], [-0.8, -0.95]]], help: "Pauses before it goes on." },
  each:    { q: "time", name: "Each", strokes: [[[-0.95, 0.9], [-0.95, 0.3], [-0.32, 0.3], [-0.32, -0.3], [0.32, -0.3], [0.32, -0.9], [0.95, -0.9]]], help: "What there are several of goes one after another, each to where you are aiming by then. The bigger the sign, the slower." },
  gather:  { q: "time", name: "Gather", strokes: [[[-0.95, -0.8], [-0.5, 0.8], [0, -0.35], [0.5, 0.8], [0.95, -0.8]]], help: "Slow to wake. Cheaper and stronger for the waiting." },
  // nature
  invert:  { q: "nature", name: "Invert", strokes: [[[-0.8, -0.85], [0.8, -0.85], [-0.8, 0.85], [0.8, 0.85]]], help: "Turns the nearest sigil into its opposite: fire to cold, earth to weightlessness." },
  mercy:   { q: "nature", name: "Mercy", strokes: [[[0, 0.95], [-0.75, 0.15], [-0.95, -0.35], [-0.65, -0.8], [-0.25, -0.75], [0, -0.35], [0.25, -0.75], [0.65, -0.8], [0.95, -0.35], [0.75, 0.15], [0, 0.95]]], help: "Does no harm to you or your friends." },
  burst:   { q: "nature", name: "Burst", strokes: [(() => { const o = []; for (let i = 0; i <= 5; i++) { const a = -Math.PI / 2 + i * TAU * 2 / 5; o.push([Math.cos(a), Math.sin(a)]); } return o; })()], help: "All of it at once, when it ends." },
  shatter: { q: "nature", name: "Shatter", strokes: [[[0, 0.95], [0, 0]], [[0, 0], [-0.8, -0.9]], [[0, 0], [0, -0.95]], [[0, 0], [0.8, -0.9]]], help: "Breaks into small pieces that fly on, when it lands on something." },
  turn:    { q: "nature", name: "Turn", strokes: [[[-0.75, -0.55], [0.75, -0.55]], [[0.75, 0.55], [-0.75, 0.55]], [[0.3, -0.95], [0.75, -0.55]], [[-0.3, 0.95], [-0.75, 0.55]]], help: "The nearest sigil comes in late: the magic sets out without it. The bigger the sign, the later." },
  // the door between inside and outside
  release: { q: "door", name: "Release", strokes: [[[-0.9, -0.9], [0.9, -0.9]], [[0, -0.9], [0, 0.95]]], help: "Inside to outside: lets out what is stored. Small, a share of it; large, every room at once. With Vessel it pours into another room." },
  absorb:  { q: "door", name: "Absorb", strokes: [[[-0.9, 0.9], [0.9, 0.9]], [[0, 0.9], [0, -0.95]]], help: "Outside to inside: takes in loose magic, flame, water, and what has just struck you. On a Dome, whatever the Dome stops." },
  // when
  strike:  { q: "when", name: "Strike", strokes: [[[-0.7, 0.95], [-0.7, -0.95], [0.7, 0.95], [0.7, -0.95]]], help: "Runs when the weapon lands a hit." },
  swing:   { q: "when", name: "Swing", strokes: [[[0.45, -0.95], [0.45, 0.35], [0.3, 0.75], [-0.1, 0.95], [-0.45, 0.75], [-0.55, 0.4]]], help: "Runs each time the weapon is swung or loosed." },
  hurt:    { q: "when", name: "Hurt", strokes: [[[0.75, -0.95], [-0.6, -0.95], [-0.6, 0.95]], [[-0.6, -0.05], [0.45, -0.05]]], help: "Runs when something hurts you." },
  touch:   { q: "when", name: "Touch", strokes: [[[0, -0.95], [0, 0.95]], [[-0.95, 0], [0.95, 0]]], help: "Lies in wait, and runs when something comes near." },
  brink:   { q: "when", name: "Brink", strokes: [[[-0.6, -0.95], [-0.6, 0.9], [0.75, 0.9]]], help: "Runs by itself when you are nearly dead. Then it rests for two minutes." },
  pulse:   { q: "when", name: "Pulse", strokes: [[[-0.9, 0.85], [-0.62, -0.85], [0, 0.4], [0.62, -0.85], [0.9, 0.85]]], help: "Runs again and again, for as long as you can pay. Cast it again to stop." }
};
export const SIGN_IDS = Object.keys(SIGNS);
export const QUESTIONS = [
  ["much", "How much"], ["where", "Where"], ["form", "What form"], ["motion", "How it moves"],
  ["time", "How long"], ["nature", "Its nature"], ["door", "The door"], ["when", "When"]
];

/** A mark's shape as an SVG path in a -1.2…1.2 box, for buttons and the codex. */
export function svgOf(def, cls) {
  const d = def.strokes.map((s) => "M" + s.map((p) => p[0].toFixed(2) + " " + p[1].toFixed(2)).join("L")).join("");
  return `<svg viewBox="-1.25 -1.25 2.5 2.5" class="${cls || "sg"}" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width=".17" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
