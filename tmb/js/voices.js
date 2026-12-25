/* voices.js — seven instruments that belong to one land each, made here out of arithmetic.
 *
 * The orchestra (music.js) plays everywhere, and that is what makes it one world; but one player in each land is heard nowhere else, which is what
 * makes a place sound like itself with your eyes shut. There are no recordings of these to fetch: a note is worked out the first time it is wanted,
 * a few milliseconds' work, and kept. Strings are Karplus and Strong's plucked string (a burst of noise going round a loop that dulls it); the rest are
 * sums of sines with some breath in them. Written new: the other apps here that make sound make effects, not players. */
const R = Math.random, TAU = Math.PI * 2;
function pluck(rate, f, sec, bright, hold, body) {
  const N = Math.max(2, Math.round(rate / f + 0.5)), n = Math.floor(rate * sec), o = new Float32Array(n), loop = new Float32Array(N); let last = 0; for (let i = 0; i < N; i++) { const x = R() * 2 - 1; last += (x - last) * bright; loop[i] = last; }
  const at = Math.floor(N * 0.18), was = loop.slice(); for (let i = 0; i < N; i++) loop[i] -= was[(i + at) % N] * 0.7; // struck a fifth of the way along, not in the middle
  const loss = Math.pow(0.001, 1 / (f * hold)); let p = 0, b1 = 0, b2 = 0; for (let i = 0; i < n; i++) { const q = (p + 1) % N, v = loop[p]; loop[p] = (v * 0.5 + loop[q] * 0.5) * loss; p = q; b1 += (v - b1) * 0.06; b2 += (b1 - b2) * 0.06; o[i] = v + (b1 - b2) * body; } o.rate = f * (N - 0.5); /* the loop is a whole number long and a note is not: played back at this it is in tune */ return o;
}
function sines(rate, sec, parts, env) { const n = Math.floor(rate * sec), o = new Float32Array(n); for (const [f, a, d, w] of parts) { let ph = 0; /* all from the same moment: where two notes rub, starting them anywhere made the pitch a matter of luck */ for (let i = 0; i < n; i++) { const t = i / rate; ph += TAU * f * (1 + (w || 0) * Math.sin(t * 31) * Math.min(1, t * 1.5)) / rate; o[i] += Math.sin(ph) * a * (d ? Math.exp(-t / d) : 1); } } for (let i = 0; i < n; i++) o[i] *= env(i / rate, sec); return o; }
const swell = (up, down) => (t, s) => Math.min(1, t / up) * Math.min(1, (s - t) / down);
/* who: how they are made, given a pitch */
const MAKE = {
  lute: (r, f) => pluck(r, f, 2.2, 0.55, 1.5, 1.6), zither: (r, f) => pluck(r, f, 3.4, 0.95, 3.2, 0.5),
  whistle(r, f) { const o = sines(r, 3.2, [[f, 0.8, 0, 0.0045], [f * 2, 0.16, 0, 0.0045], [f * 3, 0.05, 0, 0.0045]], swell(0.06, 0.2)); let a = 0, b = 0; const k = Math.min(0.9, f * 5 / r); for (let i = 0; i < o.length; i++) { a += (R() * 2 - 1 - a) * k; b += (a - b) * k * 0.35; const t = i / r; o[i] += (a - b) * (0.1 + 0.5 * Math.exp(-t * 26)) * Math.min(1, (3.2 - t) * 5); } return o; },
  bowl: (r, f) => sines(r, 4.5, [[f, 0.7, 2.2], [f * 1.004, 0.4, 2.4], [f * 2.71, 0.3, 0.9], [f * 5.13, 0.14, 0.35], [f * 8.2, 0.07, 0.12]], (t) => Math.min(1, t * 160)),
  glass: (r, f) => sines(r, 4.4, [[f, 0.5, 0, 0.0012], [f * 1.003, 0.4, 0], [f * 2.002, 0.16, 0], [f * 3.01, 0.05, 0]], swell(0.55, 1.6)),
  thumb: (r, f) => sines(r, 1.8, [[f, 0.9, 0.5], [f * 2, 0.14, 0.3], [f * 6.27, 0.2, 0.06]], (t) => Math.min(1, t * 300)), // tines over a hollow box
  moan(r, f) { const o = sines(r, 6, [[f * 0.9965, 0.4, 0, 0.004], [f * 1.0035, 0.36, 0, 0.003], /* two that rub, one each side of the note, so that it is the note they rub about */ [f * 1.498, 0.18, 0], [f * 2.03, 0.12, 0, 0.006], [f * 3.02, 0.06, 0]], swell(2.8, 1.2)); return o; }
};
/** What each has notes for, how loud, how long to speak, how long to let go (music.js, P), and bend: how far below its note a string starts. */
export const VOICES = {
  lute: [[45, 50, 55, 60, 65, 70, 75], 0.34, 0, 0.6], zither: [[50, 56, 62, 68, 74, 80], 0.26, 0, 1.4, 0.4], whistle: [[62, 67, 72, 77, 82], 0.13, 0.05, 0.22], bowl: [[45, 52, 59, 66], 0.26, 0, 2], glass: [[60, 66, 72, 78, 84], 0.15, 0.4, 1.4], thumb: [[50, 56, 62, 68, 74], 0.3, 0, 0.5], moan: [[37, 44, 51, 58], 0.2, 1.2, 1.2]
};
const kept = new Map();
export function voice(ctx, who, m) {
  const k = who + m; let b = kept.get(k); if (b) return b; const r = 32000, o = MAKE[who](r, 440 * Math.pow(2, (m - 69) / 12)); let top = 0.01; for (const v of o) top = Math.max(top, Math.abs(v)); for (let i = 0; i < o.length; i++) o[i] *= 0.9 / top;
  const tail = Math.min(o.length, 1600); for (let i = 0; i < tail; i++) o[o.length - 1 - i] *= i / tail; b = ctx.createBuffer(1, o.length, o.rate || r); b.copyToChannel(o, 0); kept.set(k, b); return b;
}
export const samples = (who, m) => MAKE[who](32000, 440 * Math.pow(2, (m - 69) / 12));
