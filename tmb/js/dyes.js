/* dyes.js — colour on a thing you own: what it is made of, how it is written down, and what it comes to.
 *
 * There is no list of dyes. A colour is mixed, as a painter would: five things that grow or lie about are the red, the yellow, the
 * blue, the white and the black, and whatever colour you point at is worked out in those (mix). Salt holds it in the cloth. So
 * a pale pink wants shells and a berry, and anybody who has painted can guess it before the page says so.
 *
 * A coat, on an item: { p: { all, a, b, … }, art: [stroke, …] }. `p` is the vat: the whole of it (`all`), or a part by itself, each
 * [colour, lit]. `art` is the brush, over that: [side 0|1, colour or -1 for the rag, width, lit, points], the points on a square from
 * -1 to 1 packed four letters each, so that a painted coat is small enough to be kept and to be sent to a friend.
 *
 * Lit paint is moss that has seen some, let down in melted amber. That is the dear part, and it is meant to be.
 *
 * Pure: craft.js spends, ui/dye.js draws, coat.js puts it on. Nothing in the other apps keeps strokes on a shape; the wire form is new. */

import { laid, roundOf } from "./magic/hand.js"; import { SIGILS } from "./magic/signs.js";

export const PIGMENT = { berry: "Red", root: "Yellow", flax: "Blue", shell: "White", wood: "Black" }, FIX = "salt", LIGHT = { glowmoss: 2, amber: 1 };
export const GLOW = 0.85, MAX = { strokes: 140, points: 2600 };
/** What can be coloured, and how much there is of it. Rings and charms are too small to hold still. */
export const BULK = { chest: 6, cloak: 6, mantle: 3, sash: 3, weapon: 4, second: 4, head: 3, hands: 3, feet: 3 };
export const takes = (i, B) => !!(i && B[i.k] && BULK[B[i.k].slot] && !i.el);
/** The parts of a thing that can be done by themselves: [key, name]. */
export function partsOf(k, base) {
  const s = base.slot, st = base.style; if (s === "weapon" || s === "second") return [["a", { bow: "Limbs", staff: "Head", wand: "Shaft", shield: "Face" }[base.like || k] || "Metal"], ["b", "Fittings"], ["g", (base.like || k) === "staff" ? "Shaft" : "Grip"], ["gem", "Stone"]];
  const l = [["a", { plate: "Plates", mail: "Rings", leather: "Leather" }[st] || "Cloth"], ["b", "Trim"]]; if (s === "chest") { if (st === "plate" || st === "mail" || st === "leather") l.push(["u", "Shirt"]); if (st !== "robe") l.push(["s", "Trousers"]); } if (k === "vest_head" || s === "chest" && st === "robe") l.push(["gem", "Stone"]); return l;
}

/* ---------------------------------------------------------------
   Written down
   --------------------------------------------------------------- */
const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_", NUM = Object.fromEntries([...ABC].map((c, i) => [c, i]));
const one = (v) => { const n = Math.max(0, Math.min(4095, Math.round((v + 1) / 2 * 4095))); return ABC[n >> 6] + ABC[n & 63]; }, back = (s, i) => (NUM[s[i]] * 64 + NUM[s[i + 1]]) / 4095 * 2 - 1;
export const pack = (pts) => pts.map((p) => one(p[0]) + one(p[1])).join("");
export const unpack = (s) => { const o = []; for (let i = 0; i + 3 < s.length; i += 4) o.push([back(s, i), back(s, i + 2)]); return o; };
const hue = (v) => Number.isFinite(v) && v >= 0 && v <= 0xffffff, KEYS = ["all", "a", "b", "g", "gem", "u", "s"];
/** Whatever came out of a save or down the line, made safe; undefined if there is nothing on it. */
export function clean(c) {
  if (!c || typeof c !== "object") return undefined; const o = {}, p = {}; if (c.p && typeof c.p === "object") for (const k of KEYS) { const v = c.p[k]; if (Array.isArray(v) && hue(v[0])) p[k] = [v[0] | 0, v[1] && k !== "gem" ? 1 : 0]; } if (Object.keys(p).length) o.p = p;
  if (Array.isArray(c.art)) { const l = []; let left = MAX.points; for (const s of c.art) { if (l.length >= MAX.strokes || !Array.isArray(s) || typeof s[4] !== "string" || !(hue(s[1]) || s[1] === -1) || !Number.isFinite(s[2])) continue; const t = s[4].slice(0, left * 4); if (t.length < 4 || t.length % 4 || !/^[\w-]+$/.test(t)) continue; left -= t.length / 4; l.push([s[0] ? 1 : 0, s[1] | 0, Math.max(0.005, Math.min(1, Math.round(s[2] * 1000) / 1000)), s[3] && s[1] >= 0 ? 1 : 0, t]); } if (l.length) o.art = l; }
  return o.p || o.art ? o : undefined;
}
export const pointsIn = (art) => (art || []).reduce((n, s) => n + s[4].length / 4, 0);

/* ---------------------------------------------------------------
   Worn: laid over what items.js says a thing looks like
   --------------------------------------------------------------- */
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
/* A lit colour goes through the tailor and the smith as [r, g, b, how lit]: whatever is cut from it, darker or mixed, stays lit (mesh.js). A plain one is a number, as they all were. */
const tone = ([c, on], k) => { const q = [c >> 16 & 255, c >> 8 & 255, c & 255].map((v) => v * k); return on ? [...q.map(lin), GLOW] : Math.round(q[0]) << 16 | Math.round(q[1]) << 8 | Math.round(q[2]); };
/* What a whole thing dipped in one pot comes out as: not quite one colour, since leather, thread and steel drink differently, and a coat all of one is a hole in the picture. */
const DEEP = { a: 1, b: 0.66, g: 0.45, u: 0.82, s: 0.6 };
export function lay(l, coat) { const P = coat.p || {}; for (const k in DEEP) { const v = P[k] ? tone(P[k], 1) : P.all ? tone(P.all, DEEP[k]) : null; if (v != null) l[k] = v; } if (P.gem) l.gem = P.gem[0]; if (P.b || P.all) l.dye = 1; if (P.a || P.all) l.coat = 1; if (coat.art) l.art = coat.art; return l; }

/* ---------------------------------------------------------------
   Inscribed: a real page, showing
   --------------------------------------------------------------- */
/* Ink goes into a thing and dye lies on it, so a page inscribed on a coat shows through whatever colour the coat has been given, alight, in the colour of what it is made of. [side, x, y, how far across], on the
   same square as the brush's; a blade has it on both faces, small, three times along. */
const SPOT = { chest: [[0, 0, -0.6, 0.13]], cloak: [[1, 0, 0.42, 0.19]], mantle: [[1, 0, 0, 0.16]], sash: [[1, 0, 0.2, 0.16]], head: [[1, 0, -0.1, 0.3]], hands: [[0, 0, -0.5, 0.17], [1, 0, -0.5, 0.17]], feet: [[0, 0, -0.35, 0.18], [1, 0, -0.35, 0.18]], second: [[0, 0, 0, 0.42]], weapon: [0, 1].flatMap((s) => [-0.05, 0.2, 0.45].map((x) => [s, s ? -x : x, 0, 0.055])) }, shown = new WeakMap();
export function inscribed(page, slot) {
  if (!page || !Array.isArray(page.marks) || !SPOT[slot]) return []; let m = shown.get(page); if (!m) shown.set(page, (m = {})); if (m[slot]) return m[slot]; const o = []; let left = 700;
  try {
    const L = [], ring = page.marks.filter((q) => q.k === "ring").sort((a, b) => b.r - a.r)[0], sig = page.marks.find((q) => q.k === "sig" && SIGILS[q.id]), col = sig ? parseInt(SIGILS[sig.id].color.slice(1), 16) : 0xfff0d0; if (!ring) return (m[slot] = o); for (const q of page.marks) if (q.k === "ring") L.push(roundOf(q)); else if (q.pts) L.push(q.pts); else L.push(...laid(q));
    for (const [side, x, y, r] of SPOT[slot]) for (const s of L) { const p = (s.length > 24 ? s.filter((_, i) => i % Math.ceil(s.length / 24) === 0 || i === s.length - 1) : s).map((q) => [x + (q[0] - ring.x) / ring.r * r, y + (q[1] - ring.y) / ring.r * r]).filter((q) => q.every((v) => Math.abs(v) <= 1)); if (p.length < 2 || (left -= p.length) < 0) continue; o.push([side, col, Math.max(0.006, r * 0.075), 1, pack(p)]); }
  } catch (e) { o.length = 0; /* a page that cannot be read is not shown */ } return (m[slot] = o);
}

/* ---------------------------------------------------------------
   What it takes
   --------------------------------------------------------------- */
/** A colour as shares of the five. */
export function mix(c) {
  const r = (c >> 16 & 255) / 255, g = (c >> 8 & 255) / 255, b = (c & 255) / 255, hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo, o = { berry: 0, root: 0, flax: 0, shell: lo, wood: 1 - hi }; if (d < 0.02) { o.shell += d; return o; }
  const h = ((hi === r ? (g - b) / d : hi === g ? 2 + (b - r) / d : 4 + (r - g) / d) * 60 + 360) % 360, [a, z, t] = h < 60 ? ["berry", "root", h / 60] : h < 240 ? ["root", "flax", (h - 60) / 180] : ["flax", "berry", (h - 240) / 120]; o[a] += d * (1 - t); o[z] += d * t; return o;
}
/** n measures of a colour, in whole things: the largest shares first, and never nothing. */
export function measures(c, n) { const m = mix(c), k = Object.keys(m), o = {}; let left = n; for (const q of k) { o[q] = Math.floor(m[q] * n + 1e-6); left -= o[q]; } for (const q of k.sort((x, y) => m[y] * n % 1 - m[x] * n % 1 || m[y] - m[x])) if (left > 0) { o[q]++; left--; } return o; }
/** How much paint a stroke is: its length by its width, on a square two across. */
export const wet = (s) => { const p = unpack(s[4]); let l = s[2]; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return l * s[2]; };
const same = (a, b) => !!a && !!b && a[0] === b[0] && !!a[1] === !!b[1];
/** From what is on it to what is wanted: { need: [[material, n]], coin, baths }. Only what is new is paid for, and washing something out is free. */
export function bill(slot, tier, was, now) {
  was = was || {}; now = now || {}; const big = BULK[slot], sum = {}, add = (k, n) => { if (n) sum[k] = (sum[k] || 0) + n; }; let baths = 0, lit = 0, coin = 0;
  const bath = (c, on, n, glow) => { const m = measures(c, n); for (const k in m) add(k, m[k]); add(FIX, 1); baths++; coin += 3 + n * 2; if (on) { lit += glow; } };
  const P = now.p || {}, Q = was.p || {}; for (const k in P) if (!same(P[k], Q[k])) bath(P[k][0], P[k][1], k === "all" ? big : k === "gem" ? 1 : Math.ceil(big / 2), k === "all" ? 2 : 1);
  const old = {}, pots = {}; for (const s of was.art || []) { const k = s.join(); old[k] = (old[k] || 0) + 1; } for (const s of now.art || []) { const k = s.join(); if (old[k] > 0) { old[k]--; continue; } if (s[1] < 0) continue; const q = s[1] + ":" + s[3]; pots[q] = (pots[q] || 0) + wet(s); }
  for (const q in pots) { const [c, on] = q.split(":").map(Number); bath(c, on, Math.max(1, Math.min(big, Math.ceil(pots[q] * big * 0.3))), Math.max(1, Math.min(3, Math.ceil(pots[q] / 0.8)))); }
  for (const k in LIGHT) add(k, LIGHT[k] * lit); if (baths) coin += 6 + tier * 8 + lit * 60; return { need: Object.entries(sum), coin, baths, lit };
}
/** To pick from without mixing: earths, then what is loud, then what is quiet. */
export const POTS = [0xf4efe4, 0xb8b0a4, 0x55505a, 0x1c1a22, 0x7a4a2c, 0xc8a06a, 0xb02a30, 0xe8683a, 0xf2c23c, 0x6a9a3c, 0x1f6a4a, 0x3aa8a0, 0x4a8ad8, 0x26367e, 0x6a3f9a, 0xe07aa8];
/** What a dyer keeps on the shelf. */
export const SHELF = [...Object.keys(PIGMENT), FIX, ...Object.keys(LIGHT)];
