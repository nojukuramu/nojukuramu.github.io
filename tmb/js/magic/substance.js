/* substance.js — what a mixture of elements is (MAGIC.md, sections 2 and 3).
 *
 * In: six signed numbers, an element's share of the mana, negative where it was inverted. Out: the
 * physical facts everything else in the game reads — temperature, mass per mana, hardness, wetness,
 * charge, push, pull, mending. No recipe is looked up anywhere: "lava" is what the numbers say when
 * there is enough heat in enough earth, and the name is pinned on afterwards for people to read.
 * substance(mix, warm) is the same stuff some degrees hotter or colder than it would be by itself: nature.js.
 *
 * Pure. */

const pos = (x) => (x > 0 ? x : 0), neg = (x) => (x < 0 ? -x : 0);
const step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const NOTHING = { f: 0, w: 0, a: 0, e: 0, l: 0, d: 0 };
export function normal(m) {
  let t = 0; const o = {};
  for (const k in NOTHING) t += Math.abs(m[k] || 0);
  for (const k in NOTHING) o[k] = t ? (m[k] || 0) / t : 0;
  return o;
}
export function blend(a, qa, b, qb) { const o = {}; for (const k in NOTHING) o[k] = (a[k] || 0) * qa + (b[k] || 0) * qb; return normal(o); }

const cache = new Map();
export function substance(mix, warm) {
  warm = Math.round((warm || 0) / 10) * 10; // steps of ten degrees, so that cooling lava is thirty substances and not three thousand
  const m = normal(mix), key = Object.values(m).map((v) => v.toFixed(2)).join() + (warm ? "@" + warm : "");
  let s = cache.get(key);
  if (!s) { s = work(m, warm); s.mix = m; if (cache.size > 400) cache.clear(); cache.set(key, s); }
  return s;
}

function work(m, warm) {
  const s = {};
  // opposites cancel; what is left over of the pair is null, which unmakes
  const c = Math.min(pos(m.l), pos(m.d)), l = pos(m.l) - c, d = pos(m.d) - c;
  s.nul = 2 * c;
  const f = pos(m.f), w = pos(m.w), a = pos(m.a), e = pos(m.e);
  // heat with nothing to hold it: fire and air in balance split into charge
  const bal = Math.min(f, a), big = Math.max(f, a), split = big > 0 ? step(0.55, 0.88, bal / big) : 0;
  s.charge = 2 * bal * split;
  const heat = f - bal * split, air = a - bal * split;
  // temperature, less what the water soaks up; fanned a little by air that did not balance it
  s.T = 20 + 1200 * heat * (1 + 0.5 * Math.min(air, heat)) * (1 - 0.7 * w) - 260 * neg(m.f);
  s.spent = warm < 0 && s.T > 80 ? Math.min(1, -warm / (s.T - 20)) : 0; s.T = Math.max(-270, s.T + warm);
  const molten = e > 0.02 && s.T > 480, frozen = w > 0.02 && s.T < 0, boiled = w > 0.02 && s.T > 100;
  s.heat = pos(s.T - 60) / 1200;
  s.cold = pos(-s.T) / 240;
  s.molten = molten; s.frozen = frozen; s.boiled = boiled;
  const mud = !molten && !frozen && !boiled ? 2 * Math.min(w, e) : 0;
  s.mud = mud;
  s.wet = frozen || boiled ? (boiled ? w * 0.35 : 0) : w;
  s.steam = boiled ? w : 0;
  s.fog = !boiled && !frozen ? 2 * Math.min(w, a) : 0;
  s.dust = 2 * Math.min(e, a);
  s.crystal = 2 * Math.min(l, e);
  s.growth = 2 * Math.min(l, w);
  s.rigid = (molten ? 0.12 * e : e) * (1 - 0.8 * mud) + (frozen ? w * 1.05 : 0) + s.crystal * 0.35;
  s.liquid = (molten ? e : 0) + (frozen || boiled ? 0 : w);
  s.dens = Math.max(0.03, 2.5 * e + (boiled ? 0.05 : frozen ? 0.92 : 1) * w + 0.1 * f + 0.05 * a + 0.35 * d + 0.02 * l);
  s.push = air + s.steam * 0.35 + s.charge * 0.1;
  s.suck = neg(m.a);
  s.gravity = 2 * Math.min(d, e);
  s.pull = d + s.gravity * 0.8 + s.suck * 0.8;
  s.repel = neg(m.d);
  s.lift = neg(m.e);
  s.dry = neg(m.w);
  s.mend = l + s.growth * 0.35;
  s.wither = neg(m.l) + s.dry * 0.45;
  s.blight = 2 * Math.min(d, w);
  s.blackfire = 2 * Math.min(d, f);
  s.drain = d * 0.8 + s.blackfire * 0.3;
  s.veil = s.steam + s.fog + s.dust * 0.5 + d * 0.7;
  s.glow = l + s.heat * 0.8 + s.charge + s.repel * 0.6 + s.crystal * 0.5;
  s.phase = s.rigid > 0.32 ? "solid" : s.liquid > 0.42 ? "liquid" : s.glow > 0.7 && s.heat < 0.2 && s.dens < 0.1 ? "light" : "gas";
  s.bare = f + w + a + e + pos(m.l) + pos(m.d) + neg(m.f) + neg(m.w) + neg(m.a) + neg(m.e) + neg(m.l) + neg(m.d) === 0;
  if (s.bare) { s.push = 0.35; s.rigid = 0.2; s.dens = 0.2; s.glow = 0.5; }
  const lab = label(m, s);
  s.name = lab[0]; s.a = lab[1]; s.b = lab[2]; s.key = lab[3];
  return s;
}

/* The names on the map. Each region says how strongly these facts belong to it; the strongest wins. */
const LABELS = [
  ["bare mana", "#d9e6ff", "#7f9cff", "bare", (m, s) => (s.bare ? 9 : 0)],
  ["fire", "#ffd27a", "#ff5a1c", "fire", (m, s) => pos(m.f) * (1 - s.spent) - s.charge * 0.5],
  ["rime", "#e9fbff", "#6cc4f2", "ice", (m, s) => neg(m.f) * 1.1],
  ["water", "#a4e6ff", "#2486e0", "water", (m, s) => (s.frozen || s.boiled ? 0 : pos(m.w))],
  ["drought", "#f2dfae", "#b98a4a", "dust", (m) => neg(m.w)],
  ["air", "#e8fff6", "#86e6c8", "air", (m, s) => pos(m.a) - s.charge * 0.5],
  ["stillness", "#cfd6ea", "#5f6c94", "air", (m) => neg(m.a)],
  ["stone", "#d8b98a", "#86673f", "earth", (m, s) => (s.molten ? 0 : pos(m.e))],
  ["levity", "#efe6ff", "#bfa6f2", "light", (m) => neg(m.e)],
  ["light", "#fffbe0", "#ffd968", "light", (m, s) => pos(m.l) - s.nul * 0.5],
  ["fading", "#d6cfd8", "#6d5a74", "dark", (m) => neg(m.l)],
  ["shadow", "#b79bff", "#2f1766", "dark", (m, s) => pos(m.d) - s.nul * 0.5],
  ["dawn", "#fff0f4", "#ff9fb6", "light", (m) => neg(m.d)],
  ["lava", "#ffd257", "#e63c0e", "lava", (m, s) => (s.molten ? pos(m.f) + pos(m.e) : 0) * 0.98],
  ["ice", "#effcff", "#7fcdf5", "ice", (m, s) => (s.frozen ? pos(m.w) * 1.4 + neg(m.f) * 0.5 : 0)],
  ["steam", "#ffffff", "#c6d5dd", "steam", (m, s) => (s.boiled ? pos(m.w) + pos(m.f) * 0.6 : 0)],
  ["fog", "#f2f9fa", "#b7ccd4", "steam", (m, s) => s.fog * 0.95],
  ["lightning", "#f4f0ff", "#8f74ff", "charge", (m, s) => s.charge * 0.95],
  ["storm", "#d9ecff", "#4f78e8", "charge", (m, s) => (s.charge && pos(m.w) ? s.charge * 0.8 + pos(m.w) : 0)],
  ["mud", "#a5855a", "#5e462b", "mud", (m, s) => s.mud * 0.95],
  ["dust", "#ecd9b0", "#b3925c", "dust", (m, s) => s.dust * 0.9],
  ["growth", "#b6f08c", "#36994a", "growth", (m, s) => s.growth * 0.95],
  ["crystal", "#ffeaff", "#ee9fe0", "crystal", (m, s) => s.crystal * 0.93],
  ["sunfire", "#fffceb", "#ffb52e", "light", (m, s) => 2 * Math.min(pos(m.l), pos(m.f)) * 0.93],
  ["black flame", "#d46bff", "#2b0838", "blackfire", (m, s) => s.blackfire * 0.93],
  ["blight", "#cbea5e", "#47611a", "blight", (m, s) => s.blight * 0.93],
  ["gravity", "#8f7bd6", "#150a2e", "dark", (m, s) => s.gravity * 0.93],
  ["whispers", "#c9bde8", "#4a3d78", "dark", (m, s) => 2 * Math.min(pos(m.d), pos(m.a)) * 0.9],
  ["radiance", "#ffffff", "#ffe9a0", "light", (m, s) => 2 * Math.min(pos(m.l), pos(m.a)) * 0.88],
  ["null", "#ffffff", "#9aa3b8", "bare", (m, s) => s.nul * 0.95]
];
function label(m, s) {
  let best = LABELS[0], v = -1;
  for (const L of LABELS) { const k = L[4](m, s); if (k > v) { v = k; best = L; } }
  return best;
}
export const NAMES = LABELS.map((L) => L[0]);

/**
 * The same substance shut inside something (law 4): what virtue `q` mana of it is, there.
 * Strength grows as the square root of the mana, so a second circle on the same arm is worth less.
 */
export function virtue(s, q) {
  const k = Math.sqrt(Math.max(0, q) / 10);
  return {
    might: (s.heat * 0.45 + s.blackfire * 0.2) * k,            // heat inside a body is strength
    guard: (s.rigid * 0.5 + s.crystal * 0.15) * k,             // hardness is hardness
    heavy: s.rigid * 0.10 * k,
    haste: (s.push * 0.38 + s.charge * 0.22) * k,              // push is speed
    reflex: (s.charge * 0.45 + s.heat * 0.1) * k,
    leap: (s.push * 0.25 + s.lift * 0.5) * k,
    feather: Math.min(0.75, (s.lift * 0.6 + s.push * 0.12) * k),
    regen: s.mend * 3.2 * k,                                   // health a second
    flow: (s.wet * 0.5 + s.fog * 0.2 + s.mend * 0.1) * k,      // stamina and mana come back faster
    stealth: Math.min(0.95, s.veil * 0.75 * k),
    leech: s.drain * 0.12 * k,
    warm: s.heat * 0.7 * k, cool: (s.cold + s.wet * 0.4) * 0.7 * k,
    sight: (s.glow * 0.5 + s.repel * 0.8) * k,
    weave: (s.bare ? 0.2 : 0) * k,
    rot: s.wither * 2 * k
  };
}
export const VIRTUES = {
  might: ["Might", "stronger blows", 100], guard: ["Guard", "harder to hurt", 100], haste: ["Haste", "faster on your feet", 100], reflex: ["Reflex", "faster swings", 100],
  leap: ["Leap", "higher jumps", 100], feather: ["Feather", "falls slowly", 100], regen: ["Mending", "health a second", 1], flow: ["Flow", "breath and mana return", 100],
  stealth: ["Veil", "harder to notice", 100], leech: ["Leech", "life from blows", 100], sight: ["Sight", "sees in the dark", 100]
};
