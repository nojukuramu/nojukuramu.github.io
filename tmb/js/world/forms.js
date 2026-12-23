/* forms.js — landforms: what the land does between the places people named.
 *
 * The continent is cut into squares of a hundred and fifty metres and every one of them is dealt something: a butte, a
 * sinkhole, a stand of stone mushrooms, a field somebody hedged. geo.js decides where each may lie (off the roads, out of
 * the water, clear of towns); this file knows what it does to the ground (`bend`), what colour it leaves (`tint`) and what
 * stands on it (`stand`, in flora's own words, so that near, far and the walls you bump into all come from one list; shapes.js draws them).
 * Nothing is stored and nothing is random twice. Pure. Written new: the other worlds here are drawn by hand or flat. */
import { lerp, smooth, noise, mulberry, TAU } from "../util.js";

export const CELL = 150;
/* What each realm is dealt, and how often. */
export const DEAL = {
  hearth: { field: 5, orchard: 3, flowers: 3, tor: 2, giant: 2, boulders: 2, windthrow: 1, sinkhole: 1, ruinwall: 2 },
  tide: { reeds: 3, field: 3, flowers: 2, dunes: 2, pan: 1, giant: 2, sinkhole: 1, boulders: 1, bones: 1, windthrow: 1, bamboo: 2 },
  gale: { butte: 5, arch: 3, tor: 2, boulders: 2, hoodoos: 2, snags: 1, flowers: 2, crater: 1, ruinwall: 1, cut: 1 },
  stone: { basalt: 4, hoodoos: 3, boulders: 2, crystal: 2, arch: 2, butte: 2, cut: 2, springs: 2, snags: 1, bamboo: 1 },
  lumen: { crystal: 3, flowers: 4, springs: 3, orchard: 2, giant: 2, arch: 1, tor: 1, dunes: 1, bamboo: 2 },
  dusk: { shrooms: 5, snags: 3, windthrow: 2, sinkhole: 2, reeds: 2, giant: 2, bones: 1 },
  scar: { hoodoos: 3, crystal: 3, crater: 3, bones: 2, snags: 2 }
};
export const HIGH = { boulders: 3, hoodoos: 3, arch: 2, cairns: 3, crystal: 1 }, SHORE = { dunes: 4, reeds: 3, bones: 1, drift: 3 }, TIGHT = { ruinwall: 3, cairns: 2, logs: 3, boulders: 2 };
/* [radius least, most, how much the ground may already rise across it, height it needs above the sea] */
export const SIZE = { field: [34, 52, 9, 3], orchard: [28, 42, 9, 3], flowers: [36, 60, 26, 2], tor: [26, 40, 16, 3], giant: [16, 22, 12, 2], boulders: [16, 30, 60, 1.5], windthrow: [20, 30, 16, 2], sinkhole: [18, 30, 9, 13], ruinwall: [14, 24, 22, 2], reeds: [22, 38, 6, 0.8], dunes: [40, 60, 12, 1.2], pan: [36, 52, 8, 1.6], bones: [14, 20, 12, 1.5], bamboo: [20, 32, 18, 2], butte: [24, 42, 26, 6], arch: [14, 20, 18, 2], hoodoos: [20, 34, 34, 2], snags: [22, 36, 26, 1.5], crater: [26, 42, 12, 9], basalt: [24, 36, 24, 3], crystal: [14, 24, 40, 2], cut: [38, 54, 24, 14], springs: [26, 38, 12, 5], shrooms: [20, 34, 16, 1.2], cairns: [8, 14, 60, 1.5], logs: [10, 18, 26, 1.5], drift: [14, 26, 10, 0.9] };

const local = (f, x, z) => { const dx = x - f.x, dz = z - f.z, c = Math.cos(f.a), s = Math.sin(f.a); return [dx * c + dz * s, dz * c - dx * s]; };
const steps = (h, step, k) => { const u = h / step, i = Math.floor(u); return lerp(h, (i + smooth(0.55, 0.92, u - i)) * step, k); };
/* f: { k, x, z, r, a, q, y, s, realm }; u: how far out, 0..1; h: the ground without it. */
const BEND = {
  // a skirt of what has fallen off it, then two storeys of cliff with gullies down them
  butte: (f, x, z, u, h) => { const n = noise(x / 21 + f.q * 9, z / 21, 100) * 0.17 + noise(x / 5, z / 5, 102) * 0.03 + 0.24 * Math.max(0, 0.55 - Math.abs(noise(x / 12, z / 12, 101)) * 2.6), H = (20 + 26 * f.q) * (1 + 0.16 * noise(x / 26, z / 26, 117)), w = u + n, o = Math.hypot(x - f.x - Math.cos(f.q * 40) * f.r * 0.17, z - f.z - Math.sin(f.q * 40) * f.r * 0.17) / f.r + n * 1.2; return Math.max(h, lerp(h, f.y + H * 0.22, smooth(1, 0.76, w)), lerp(h, f.y + H * 0.58, smooth(0.86, 0.77, w)), lerp(h, f.y + H, smooth(0.53, 0.45, o))) + (u > 0.8 ? 0 : noise(x / 9, z / 9, 103) * 0.7); },
  tor: (f, x, z, u, h) => h + (7 + 9 * f.q) * (1 - u * u) * (1 - u * u) + noise(x / 7, z / 7, 104) * 0.8 * (1 - u),
  basalt: (f, x, z, u, h) => h + steps((8 + 10 * f.q) * smooth(1, 0.15, u + noise(x / 16, z / 16, 105) * 0.16), 2.3, 0.96),
  sinkhole: (f, x, z, u, h) => Math.max(1.5, h - Math.min(15, f.y - 3) * smooth(0.94, 0.66, u + noise(x / 8, z / 8, 106) * 0.08)),
  crater: (f, x, z, u, h) => { const e = (u - 0.74) / 0.13; return Math.max(1.4, h + (3.4 + 2 * f.q) * Math.exp(-e * e) + noise(x / 6, z / 6, 107) * 0.5 * smooth(1, 0.8, u) - Math.min(7, f.y - 2.4) * smooth(0.72, 0.16, u)); },
  cut: (f, x, z, u, h) => { const [l, w] = local(f, x, z), v = Math.abs(w + Math.sin(l / 11 + f.q * 9) * 4 + noise(l / 7, f.q * 50, 108) * 1.4), end = smooth(1, 0.7, Math.abs(l) / f.r); return h + 3.2 * smooth(15, 6, v) * end * smooth(1, 0.85, u) - (Math.min(12, f.y - 2) + 3.2) * smooth(5.4, 2.6, v) * end; },
  springs: (f, x, z, u, h) => h + steps((7 + 5 * f.q) * smooth(1, 0.1, u + noise(x / 13, z / 13, 109) * 0.2), 2.3, 0.98),
  dunes: (f, x, z, u, h) => { const [l, w] = local(f, x, z), p = l / 15 + noise(x / 34, z / 34, 110) * 1.1 + 9, t = p - Math.floor(p), up = t < 0.72 ? smooth(0, 0.72, t) : smooth(1, 0.72, t); return h + up * (2.6 + 1.8 * noise(w / 20, p, 111) + 1.6 * f.q) * smooth(1, 0.55, u); },
  pan: (f, x, z, u, h) => lerp(h, f.y - 0.5, smooth(1, 0.7, u)),
  field: (f, x, z, u, h) => h + Math.sin(local(f, x, z)[0] * 2.1) * 0.07 * smooth(1, 0.9, u)
};
export const bend = (f, x, z, h) => { const b = BEND[f.k]; if (!b) return h; const u = Math.hypot(x - f.x, z - f.z) / f.r; return u < 1 ? b(f, x, z, u, h) : h; };

/* The colours: g is what ground() is about to answer, and is changed in place. */
const mixIn = (c, to, k) => { for (let i = 0; i < 3; i++) c[i] = lerp(c[i], to[i], k); };
const CROP = [[0.86, 0.72, 0.32], [0.5, 0.66, 0.26], [0.62, 0.5, 0.3], [0.78, 0.76, 0.34]], BLOOM = { hearth: [0.86, 0.42, 0.4], tide: [0.55, 0.52, 0.86], gale: [0.72, 0.5, 0.8], lumen: [0.96, 0.8, 0.34], stone: [0.8, 0.6, 0.7], dusk: [0.4, 0.5, 0.75], scar: [0.6, 0.4, 0.6] };
const TINT = {
  butte: (f, x, z, u, g) => { if (u < 0.5) g.tree *= 0.4; }, basalt: (f, x, z, u, g) => { const k = smooth(1, 0.6, u); mixIn(g.c, [0.3, 0.31, 0.35], k * 0.7); g.rock = Math.max(g.rock, k * 0.75); g.grass *= 1 - k * 0.85; g.tree *= 1 - k; },
  sinkhole: (f, x, z, u, g) => { mixIn(g.c, [0.2, 0.42, 0.2], smooth(0.7, 0.4, u) * 0.6); g.tree *= smooth(0.6, 0.9, u); }, crater: (f, x, z, u, g) => { const k = smooth(1, 0.6, u); mixIn(g.c, [0.4, 0.35, 0.33], k * 0.75); g.grass *= 1 - k * 0.8; g.tree *= 1 - k; },
  cut: (f, x, z, u, g) => { if (Math.abs(local(f, x, z)[1]) < 16) g.tree = 0; },
  springs: (f, x, z, u, g, h) => { const k = smooth(1, 0.82, u + noise(x / 9, z / 9, 109) * 0.12), t = noise(x / 4, z / 4, 115), v = noise(x / 11, h / 1.2, 116); mixIn(g.c, [0.92, 0.88, 0.8], k * 0.95); mixIn(g.c, [0.84, 0.62, 0.38], k * smooth(0.05, 0.6, v) * 0.55); mixIn(g.c, [0.62, 0.72, 0.66], k * smooth(0.2, 0.7, t) * 0.4); g.grass *= 1 - k; g.tree *= 1 - k; g.snow = Math.max(g.snow, k); g.sand *= 1 - k; g.rock *= 1 - k; },
  dunes: (f, x, z, u, g) => { const k = smooth(1, 0.62, u); mixIn(g.c, [0.9, 0.8, 0.56], k); g.sand = Math.max(g.sand, k); g.grass *= 1 - k; g.tree *= 1 - k; g.rock *= 1 - k; },
  pan: (f, x, z, u, g) => { const k = smooth(1, 0.72, u), v = Math.abs(noise(x / 5, z / 5, 112)); mixIn(g.c, [0.95, 0.92, 0.88], k); mixIn(g.c, [0.78, 0.62, 0.58], k * smooth(0.08, 0.02, v) * 0.7); g.sand = Math.max(g.sand, k * 0.6); g.grass *= 1 - k; g.tree *= 1 - k; },
  field: (f, x, z, u, g) => { const [l, w] = local(f, x, z); if (Math.max(Math.abs(l), Math.abs(w)) > f.r * 0.7) { g.tree *= 0.3; return; } const part = (l > 0 ? 1 : 0) + (w > f.r * 0.1 ? 2 : 0), c = CROP[(part + Math.floor(f.q * 4)) % 4]; mixIn(g.c, c, 0.86); mixIn(g.c, [0.42, 0.32, 0.2], (0.5 + 0.5 * Math.sin(l * 2.1)) * 0.34); g.tree = 0; g.grass *= part === 2 ? 0.1 : 0.9; g.fuel = 0.8; },
  orchard: (f, x, z, u, g) => { const [l, w] = local(f, x, z); if (Math.max(Math.abs(l), Math.abs(w)) < f.r * 0.72) g.tree = 0; }, giant: (f, x, z, u, g) => { g.tree *= smooth(0.7, 1, u); mixIn(g.c, [0.34, 0.27, 0.17], smooth(0.5, 0.1, u) * 0.4); },
  flowers: (f, x, z, u, g) => { const k = smooth(1, 0.55, u + noise(x / 12, z / 12, 113) * 0.3) * g.grass; mixIn(g.c, BLOOM[f.realm], k * (0.5 + 0.2 * noise(x / 5, z / 5, 114))); g.tree *= smooth(0.6, 1, u); },
  reeds: (f, x, z, u, g) => { mixIn(g.c, [0.42, 0.44, 0.2], smooth(1, 0.6, u) * 0.6); g.tree *= 0.3; }, bamboo: (f, x, z, u, g) => { mixIn(g.c, [0.52, 0.5, 0.26], smooth(1, 0.7, u) * 0.6); g.tree = 0; g.grass *= 0.4; },
  shrooms: (f, x, z, u, g) => { mixIn(g.c, [0.3, 0.27, 0.4], smooth(1, 0.5, u) * 0.6); g.tree *= smooth(0.5, 1, u); }, crystal: (f, x, z, u, g) => { mixIn(g.c, [0.62, 0.62, 0.74], smooth(1, 0.3, u) * 0.6); g.tree *= smooth(0.4, 1, u); g.grass *= smooth(0.1, 0.9, u); },
  snags: (f, x, z, u, g) => { mixIn(g.c, [0.4, 0.36, 0.34], smooth(1, 0.4, u) * 0.5); g.tree = 0; g.grass *= 0.6 + 0.4 * u; }, windthrow: (f, x, z, u, g) => { g.tree *= smooth(0.7, 1, u); }, hoodoos: (f, x, z, u, g) => { const k = smooth(1, 0.5, u); mixIn(g.c, [0.72, 0.5, 0.36], k * 0.6); g.tree *= 1 - k; g.grass *= 1 - k * 0.7; }, arch: (f, x, z, u, g) => { g.tree = 0; }, bones: (f, x, z, u, g) => { g.tree = 0; }, ruinwall: (f, x, z, u, g) => { g.tree *= smooth(0.6, 1, u); }
};
export const tint = (f, x, z, h, g) => { const t = TINT[f.k]; if (!t) return; const u = Math.hypot(x - f.x, z - f.z) / f.r; if (u < 1) t(f, x, z, u, g, h); };

/* What stands there, as flora lists it: [kind, x, z, size, turn, tone, height]. H(x, z) is the ground with the form in it. */
const TREE = { hearth: "oak", tide: "willow", gale: "pine", stone: "pine", lumen: "gold", dusk: "dark", scar: "dead" };
const ring = (R, r, a, b) => { const t = R() * TAU, d = r * (a + R() * (b - a)); return [Math.cos(t) * d, Math.sin(t) * d]; }, disc = (R, r) => { const t = R() * TAU, d = Math.sqrt(R()) * r; return [Math.cos(t) * d, Math.sin(t) * d]; }, sun = (i, n, r) => { const d = Math.sqrt((i + 0.4) / n) * r; return [Math.cos(i * 2.4) * d, Math.sin(i * 2.4) * d]; };
const STAND = {
  field(f, R, put) { const e = f.r * 0.7; for (const [a, b, c, d] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1], [0, -1, 0, 1], [-1, 0.14, 1, 0.14]]) { const n = Math.round(Math.hypot(c - a, d - b) * e / 4), t0 = Math.atan2(-(d - b), c - a); for (let i = 0; i < n; i++) { if (R() < 0.12) continue; const t = (i + 0.5) / n; put("hedge", (a + (c - a) * t) * e, (b + (d - b) * t) * e, 0.85 + R() * 0.3, t0); } } if (R() < 0.7) put("scare", e * 0.4, -e * 0.4, 1, R() * 6); for (let i = 0; i < 5; i++) put("stook", -e * (0.15 + R() * 0.7), -e * (0.15 + R() * 0.7), 0.9 + R() * 0.3, R() * 6); },
  orchard(f, R, put) { const e = f.r * 0.7; for (let i = -e + 4; i < e; i += 7.5) for (let j = -e + 4; j < e; j += 7.5) if (R() < 0.9) put(f.realm === "lumen" ? "gold" : "round", i + R(), j + R(), 0.62 + R() * 0.14, R() * 6); for (let i = -e; i < e; i += 4) for (const s of [-1, 1]) { if (R() < 0.85) put("wall", i + 2, s * (e + 2), 1, 0); if (R() < 0.85) put("wall", s * (e + 2), i + 2, 1, Math.PI / 2); } },
  flowers(f, R, put) { for (let i = 0; i < f.r * 1.5; i++) put("flower", ...disc(R, f.r * 0.8), 1 + R() * 0.7, R() * 6); if (R() < 0.6) put(TREE[f.realm], 0, 0, 1.5 + R() * 0.4, R() * 6); for (let i = 0; i < 3; i++) put("rock", ...disc(R, f.r * 0.6), 1.4, R() * 6); },
  tor(f, R, put) { for (let i = 0; i < 4; i++) put("slab", Math.cos(i * 1.7) * i * 1.7, Math.sin(i * 1.7) * i * 1.7, 1.2 + R() * 0.9, R() * 6); for (let i = 0; i < 9; i++) put("boulder", ...ring(R, f.r, 0.35, 0.9), 0.8 + R() * 1.5, R() * 6); },
  giant(f, R, put) { put(TREE[f.realm], 0, 0, 2.7 + f.q * 0.9, R() * 6); for (let i = 0; i < 7; i++) put(i % 3 ? "fern" : "rock", ...ring(R, 1, 5, 11), 1.2 + R() * 0.6, R() * 6); if (R() < 0.6) put("fungi", 2.6, 1.6, 1.6, R() * 6); },
  boulders(f, R, put) { const n = 12 + Math.floor(R() * 12); for (let i = 0; i < n; i++) put(R() < 0.7 ? "boulder" : "rock", ...disc(R, f.r * 0.92), i < 3 ? 2.2 + R() * 1.6 : 0.7 + R() * 1.1, R() * 6); },
  windthrow(f, R, put) { for (let i = 0; i < 9; i++) { put("log", ...disc(R, f.r * 0.85), 0.7 + R() * 0.7, (R() - 0.5) * 0.7); if (R() < 0.5) put("stump", ...disc(R, f.r * 0.7), 0.8 + R() * 0.6, R() * 6); } if (f.q > 0.55) put("log", 0, 0, 2.6 + R(), 0.3); },
  sinkhole(f, R, put) { for (let i = 0; i < 14; i++) put(i % 3 ? "fern" : "boulder", ...ring(R, f.r, 0.1, 0.55), 0.9 + R() * 0.8, R() * 6); put(f.realm === "dusk" ? "shroom" : "birch", 2, 1, f.realm === "dusk" ? 1.6 : 1, R() * 6); for (let i = 0; i < 4; i++) put("rock", ...ring(R, f.r, 0.93, 0.97), 1.6, R() * 6); },
  ruinwall(f, R, put) { let x = -f.r * 0.85, z = 0, t = (R() - 0.5) * 0.4; while (x < f.r * 0.85) { if (R() < 0.78) put(R() < 0.2 ? "rubble" : "wall", x, z, 0.8 + R() * 0.5, t); x += Math.cos(t) * 4; z -= Math.sin(t) * 4; t += (R() - 0.5) * 0.35; } put("cairn", R() * 6, 6 + R() * 4, 1, R() * 6); },
  reeds(f, R, put) { for (let i = 0; i < f.r * 2; i++) put("reed", ...disc(R, f.r * 0.9), 1.1 + R() * 0.8, R() * 6); for (let i = 0; i < 3; i++) put("willow", ...disc(R, f.r * 0.8), 0.9 + R() * 0.4, R() * 6); if (R() < 0.6) put("log", 3, -4, 0.8, R() * 6); },
  dunes(f, R, put) { for (const k of ["bone", "rock", "stump", "reed", "rock"]) put(k, ...disc(R, f.r * 0.7), 0.9 + R() * 0.6, R() * 6); if (R() < 0.4) put("rib", 0, 0, 1 + R(), R() * 6); },
  pan(f, R, put) { for (let i = 0; i < 6; i++) put(i < 3 ? "cairn" : "rock", ...ring(R, f.r, 0.3, 0.9), 0.8 + R() * 0.8, R() * 6); put("snag", ...disc(R, f.r * 0.5), 0.8, R() * 6); },
  bones(f, R, put) { const s = 1 + f.q; for (let i = 0; i < 6; i++) put("rib", -f.r * 0.5 + i * f.r * 0.17, 0, s * (0.7 + 0.5 * Math.sin((i + 1) / 7 * Math.PI)), Math.PI / 2); put("skull", f.r * 0.62, 0.5, s, 0); for (let i = 0; i < 4; i++) put("bone", ...disc(R, f.r * 0.6), 1 + R(), R() * 6); },
  bamboo(f, R, put) { for (let i = 0; i < f.r * 1.5; i++) { const [x, z] = disc(R, f.r * 0.92); if (Math.abs(z) > 1.8) put("cane", x, z, 0.8 + R() * 0.6, R() * 6); } put("cairn", 0, 2.4, 0.9, 0); },
  butte(f, R, put) { const t = f.realm === "stone" ? "pine" : "birch"; for (let i = 0; i < 4; i++) put(i < 2 ? t : "bush", ...disc(R, f.r * 0.36), 0.7 + R() * 0.4, R() * 6); put("cairn", 1, 1, 1.4, 0); for (let i = 0; i < 9; i++) put("boulder", ...ring(R, f.r, 0.97, 1.07), 1 + R() * 1.2, R() * 6); },
  arch(f, R, put) { put("arch", 0, 0, 1 + f.q * 0.7, R() * 6); for (let i = 0; i < 6; i++) put(R() < 0.6 ? "boulder" : "rock", ...ring(R, f.r, 0.55, 0.95), 0.8 + R(), R() * 6); },
  hoodoos(f, R, put) { const n = 6 + Math.floor(R() * 7); for (let i = 0; i < n; i++) put("hoodoo", ...sun(i, n, f.r * 0.88), 0.7 + R() * 1.1, R() * 6); for (let i = 0; i < 6; i++) put("rock", ...disc(R, f.r * 0.8), 1 + R(), R() * 6); },
  snags(f, R, put) { put("snag", 0, 0, 2 + f.q, R() * 6); for (let i = 1; i < 9; i++) put(i % 4 === 3 ? "log" : "snag", ...sun(i, 9, f.r * 0.9), 0.8 + R() * 0.8, R() * 6); for (let i = 0; i < 4; i++) put("stump", ...disc(R, f.r * 0.8), 0.8 + R() * 0.6, R() * 6); },
  crater(f, R, put) { put(f.realm === "scar" ? "crystal" : "slab", 0, 0, 1.4 + f.q, R() * 6); for (let i = 0; i < 10; i++) put(i % 2 ? "boulder" : "rock", ...ring(R, f.r, 0.55, 0.95), 0.8 + R() * 0.9, R() * 6); },
  basalt(f, R, put) { for (let i = 0; i < 30; i++) { const p = sun(i, 30, f.r * 0.8); put("column", ...p, 0.8 + R() * 0.6, R() * 6, (1 - Math.hypot(...p) / f.r) * (0.5 + R() * 0.6)); } },
  crystal(f, R, put) { put("crystal", 0, 0, 1.6 + f.q * 1.2, R() * 6); for (let i = 0; i < 8; i++) put(i % 3 ? "crystal" : "rock", ...ring(R, f.r, 0.15, 0.85), 0.5 + R() * 0.7, R() * 6); },
  cut(f, R, put) { for (let i = 0; i < 8; i++) put(i < 3 ? "hoodoo" : "boulder", (R() - 0.5) * f.r * 1.5, (i % 2 ? 1 : -1) * (12 + R() * 6), 0.7 + R() * 0.7, R() * 6); put("cairn", f.r * 0.8, 11, 1.2, 0); },
  springs(f, R, put) { for (let i = 0; i < 64; i++) { const p = sun(i, 64, f.r * 0.84); put("pool", p[0] + R() * 1.6, p[1] + R() * 1.6, (i ? 0.62 : 1.7) + R() * R() * 1.1, R() * 6); } for (let i = 0; i < 9; i++) put(i % 2 ? "rock" : "bush", ...ring(R, f.r, 0.85, 0.98), 0.9 + R() * 0.7, R() * 6); put("cairn", f.r * 0.5, 0, 0.9, 0); },
  shrooms(f, R, put) { for (let i = 0; i < 11; i++) put("shroom", ...sun(i, 11, f.r * 0.88), i === 0 ? 2.2 + f.q : 0.6 + R() * 1.1, R() * 6); for (let i = 0; i < 9; i++) put("fungi", ...disc(R, f.r * 0.8), 0.8 + R() * 0.8, R() * 6); },
  cairns(f, R, put) { for (let i = 0; i < 4; i++) put("cairn", ...ring(R, f.r, 0.4, 0.9), 0.8 + R() * 0.8, R() * 6); put("slab", 0, 0, 1 + R() * 0.6, R() * 6); },
  logs(f, R, put) { for (let i = 0; i < 4; i++) put(i < 2 ? "log" : "stump", ...disc(R, f.r * 0.8), 0.7 + R() * 0.7, R() * 6); for (let i = 0; i < 4; i++) put("fungi", ...disc(R, f.r * 0.6), 0.7 + R() * 0.6, R() * 6); },
  drift(f, R, put) { for (let i = 0; i < 7; i++) put(i < 4 ? "log" : i < 6 ? "rock" : "rib", ...disc(R, f.r * 0.85), 0.5 + R() * 0.5, R() * 6); }
};
/* Things that lie along the ground, and how far each way: they are given its slope. */
export const LONG = { hedge: 2, wall: 2, log: 3.4 };
export function stand(f, H, fits) {
  if (f.list) return f.list; const l = (f.list = []), R = mulberry(f.s), c = Math.cos(f.a), s = Math.sin(f.a);
  const put = (k, u, v, size, turn, tone) => { const x = f.x + u * c - v * s, z = f.z + u * s + v * c; if (!fits(x, z)) return; const h = H(x, z); if (h < (k === "reed" ? 0.1 : 0.6)) return; if (k === "pool") { const e = size * 1.5; let lo = h, hi = h; for (const [a, b] of [[e, 0], [-e, 0], [0, e], [0, -e]]) { const q = H(x + a, z + b); lo = Math.min(lo, q); hi = Math.max(hi, q); } if (hi - lo > 0.9 + size * 0.5 || l.some((o) => o[0] === k && Math.hypot(o[1] - x, o[2] - z) < (o[3] + size) * 1.7)) return; l.push([k, x, z, size, turn - f.a, R(), hi - 0.05]); return; } const t = turn - f.a, p = [k, x, z, size, t, tone == null ? R() : tone, h]; if (LONG[k]) { const e = LONG[k] * size, dx = Math.cos(t) * e, dz = -Math.sin(t) * e; p[6] = (h + H(x + dx, z + dz) + H(x - dx, z - dz)) / 3; p.push((H(x + dx, z + dz) - H(x - dx, z - dz)) / (2 * e)); } l.push(p); };
  STAND[f.k](f, R, put); return l;
}
/* What people call them, for the ones big enough to be called something. */
export const TITLES = {
  butte: ["Table", "One man lives on top. He came down once, for salt, and did not care for it."], arch: ["Arch", "Couples walk through it hand in hand. It has never been wrong, only early."], sinkhole: ["Hole", "It opened on a Tuesday under a perfectly good argument about sheep."], springs: ["Steps", "Hot as a kettle at the top, warm as gossip at the bottom. Somebody has left a towel."],
  hoodoos: ["Congregation", "They lean in when there is news. Nobody has caught them at it."], basalt: ["Stair", "Six-sided, every one. The masons of Dunmark come here to feel humble, by appointment."], crystal: ["Teeth", "They ring when a Blade is drawn, even a long way off. They rang eleven years ago for a whole night."], shrooms: ["Umbrellas", "Dry underneath in any rain. Do not ask what keeps it so."],
  crater: ["Dent", "Something fell here and got up again. The tracks lead towards the Scar."], cut: ["Slot", "Wide enough for one. Two brothers met in the middle once and both are still too proud."], dunes: ["Walkers", "A little further east each year. There was a chapel. There will be again, from the other side."], pan: ["Plate", "The sea left it behind as a deposit. It has not been back to collect."],
  giant: ["Elder", "It has been measured nine times by nine people and never agreed with any of them."], bones: ["Bones", "Too big for anything alive. The guild keeps a file, and the file keeps its own room."], tor: ["Knuckles", "The hill is making a fist. It has been making it since before there was anybody to shake it at."], bamboo: ["Whispers", "Stand in the middle and it says your name. It says everybody's name. It is only wind, says everybody."],
  flowers: ["Quilt", "Planted for a wedding, by the acre. She said yes to the gardener."], orchard: ["Orchard", "Whoever planted it left a ladder in every tree and a note in none."], snags: ["Masts", "A forest that stood too near the wrong morning. Owls use it. Only owls."], field: ["Patch", "The hedges are older than the fields. The fields are older than the family. The family disputes this."], boulders: ["Marbles", "The giants' game stopped here at four all."], reeds: ["Hush", "Cut one for a pipe and it plays only the tune the wind was playing."]
};
export const OWNERS = ["Harrow's", "The Widow's", "Old Nib's", "Saint Tamsin's", "Muckle's", "The Drover's", "Fennick's", "The Bishop's", "Hob's", "Nobody's", "The Piper's", "Grandmother's", "Sable's", "The Tinker's", "Corrin's", "The Miller's"];
