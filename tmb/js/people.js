/* people.js — a person, built from the skin out and dressed in what they wear.
 *
 * There is no character model. A body is tubes grown along a skeleton of twenty-two bones, a head shaped by one
 * curve, a face painted on a canvas, hair in locks; and every piece of gear is cut to that body, so you are what you
 * wear in the most literal way: put on a pauldron and the shape is a different shape. Everyone in the world is made
 * here — you, the baker, the bandit, the hollow — which is why any of them can wear anything.
 *
 * Forward is -z, a hanging arm is -y, metres. Anime proportions: long legs, a small torso, a head a little large.
 * (Hacks' body is a scanned soldier and Magic Circles' are Kenney's toy blocks; neither can wear armour or make a face.) */

import * as THREE from "three";
import { Geo, mixc, shade } from "./mesh.js";
import { paint, ink } from "./paint.js";
import { L } from "./surfaces.js";
import { Q } from "./gfx.js";
import { mulberry, TAU, hashStr } from "./util.js";

export const B = { hips: 0, spine: 1, chest: 2, neck: 3, head: 4, armL: 5, foreL: 6, handL: 7, armR: 8, foreR: 9, handR: 10, legL: 11, shinL: 12, footL: 13, legR: 14, shinR: 15, footR: 16, cape1: 17, cape2: 18, cape3: 19, tail1: 20, tail2: 21 };
export const BONES = Object.keys(B);
const PARENT = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15, 2, 17, 18, 4, 20];
/* Joints at rest. x is mirrored for the right; widths depend on the build. */
const joints = (k) => { const sh = 0.158 + k.shoulder * 0.04, hp = 0.088 + k.hip * 0.012; return [[0, 0.95, 0], [0, 1.06, 0], [0, 1.2, 0], [0, 1.425, 0.005], [0, 1.49, 0], [-sh, 1.375, 0.005], [-sh - 0.02, 1.115, 0.01], [-sh - 0.03, 0.875, 0], [sh, 1.375, 0.005], [sh + 0.02, 1.115, 0.01], [sh + 0.03, 0.875, 0], [-hp, 0.92, 0], [-hp - 0.006, 0.505, -0.004], [-hp - 0.006, 0.085, 0.012], [hp, 0.92, 0], [hp + 0.006, 0.505, -0.004], [hp + 0.006, 0.085, 0.012], [0, 1.39, 0.09], [0, 1.0, 0.13], [0, 0.62, 0.15], [0, 1.66, 0.1], [0, 1.4, 0.17]]; };

export const SKINS = [0xffe2cf, 0xf8cfb2, 0xe5ac84, 0xc68a60, 0x96603f, 0x6b4430], HAIRS = [0x2b2430, 0x5a3a2a, 0x9a6236, 0xe0b45e, 0xf2ead8, 0xb4433a, 0x4a6aa8, 0x7d5aa8, 0x58a08a, 0xe89ab0], EYES = [0x4a7fd0, 0x4f9a5c, 0x8a5a34, 0xd29a34, 0x8f5cc8, 0xc8444a, 0x46b6b8];
export const HAIR_STYLES = ["Tousled", "Cropped", "Bob", "Long", "Ponytail", "Swept", "Braids", "Bare"];
export const defaultLook = () => ({ body: 0.35, skin: 1, hair: 0, hairCol: 2, eye: 0, tall: 1 });
export function randomLook(rnd) { return { body: rnd(), skin: Math.floor(rnd() * SKINS.length), hair: Math.floor(rnd() * (HAIR_STYLES.length - 1)), hairCol: Math.floor(rnd() * (rnd() < 0.7 ? 6 : HAIRS.length)), eye: Math.floor(rnd() * EYES.length), tall: 0.94 + rnd() * 0.12 }; }

/* ---------------------------------------------------------------
   The body and its clothes, in one skinned buffer
   --------------------------------------------------------------- */
const two = (a, b, t) => [a, b, t];
/**
 * gear: { head, chest, hands, feet, cloak } each { style: cloth|robe|leather|mail|plate, a, b (colours), t (tier 0..4), glow }
 * kind: person | hollow | goblin | golem | warden changes the flesh, not the bones.
 */
export function buildBody(look, gear, kind) {
  const f = look.body, k = { shoulder: 1 - f * 1.1, hip: f * 1.4 }, J = joints(k), g = new Geo(true), hollow = kind === "hollow" || kind === "warden", skin = hollow ? 0x2a2438 : kind === "goblin" ? 0x7fa04e : SKINS[look.skin] ?? SKINS[1], C = gear.chest || { style: "cloth", a: 0xb8a68a, b: 0x7a5a40, t: 0 }, F = gear.feet || { style: "cloth", a: 0x7a5638, b: 0x5a3e2a, t: 0 }, H = gear.hands, bust = Math.max(0, f - 0.35) * 0.05, waist = 0.098 - f * 0.016, fat = look.fat || 0;
  const cloth = C.style === "cloth" || C.style === "robe", metal = C.style === "plate" || C.style === "mail", under = metal ? shade(C.b, 0.8) : C.a, legs = look.legs || (cloth ? mixc(C.b, 0x3a3440, 0.45) : shade(C.b, 0.7)), mat = (st) => ({ cloth: L.linen, robe: L.linen, leather: L.linen, mail: 0, plate: 0 }[st] || 0);
  const Rg = (x, y, z, rx, rz, c, b, q) => ({ x, y, z, rx, rz, c, b, q });

  /* torso */
  g.set(0, 0).on(L.linen); const T = under, m1 = 1 + fat;
  g.loft([Rg(0, 0.86, 0.004, 0.118 + f * 0.022, 0.098, legs, two(0, 0, 0)), Rg(0, 0.93, 0.004, 0.132 + f * 0.018, 0.105, legs, two(0, 0, 0)), Rg(0, 0.99, 0, (0.122 + f * 0.006) * m1, 0.096 * m1, T, two(0, 1, 0.35)), Rg(0, 1.08, -0.002, (waist + 0.012) * m1, 0.082 * m1, T, two(1, 2, 0.15)), Rg(0, 1.17, -0.004, waist + 0.02, 0.086, T, two(1, 2, 0.6)), Rg(0, 1.27, -0.01 - bust * 0.5, 0.128 - f * 0.012, 0.098 + bust, T, two(2, 2, 0)), Rg(0, 1.35, -0.002, 0.132 - f * 0.014, 0.088 + bust * 0.3, T, two(2, 2, 0)), Rg(0, 1.41, 0.004, 0.098, 0.066, T, two(2, 3, 0.25)), Rg(0, 1.438, 0.006, 0.052, 0.048, T, two(2, 3, 0.7))], 16);
  g.on(0).loft([Rg(0, 1.4, 0.008, 0.044, 0.044, skin, two(3, 3, 0)), Rg(0, 1.5, 0.004, 0.039, 0.041, skin, two(3, 4, 0.5)), Rg(0, 1.535, 0, 0.042, 0.044, skin, two(4, 4, 0))], 10, { open: true });

  /* arms and legs, left then right */
  for (const s of [-1, 1]) {
    const o = s < 0 ? 0 : 3, A = 5 + o, Fo = 6 + o, Ha = 7 + o, [sx, sy, sz] = J[A], [ex, ey, ez] = J[Fo], [wx, wy, wz] = J[Ha], bare = look.sleeveless && !metal, sl = bare ? skin : T, fl = H ? mixc(H.a, T, 0.15) : cloth && !bare ? T : skin, robe = C.style === "robe" && !H;
    g.on(bare ? 0 : L.linen).loft([Rg(sx - s * 0.055, sy + 0.028, sz, 0.05, 0.052, sl, two(2, A, 0.25)), Rg(sx - s * 0.012, sy + 0.036, sz, 0.052, 0.056, sl, two(2, A, 0.6)), Rg(sx + s * 0.012, sy - 0.02, sz, 0.05 - f * 0.006, 0.054, sl, two(A, A, 0)), Rg(sx + s * 0.012, sy - 0.12, sz, 0.043 - f * 0.005, 0.046, sl, two(A, A, 0)), Rg(ex, ey + 0.035, ez, 0.037, 0.039, sl, two(A, Fo, 0.25)), Rg(ex, ey - 0.02, ez, 0.036, 0.038, sl, two(A, Fo, 0.7)), Rg(ex + s * 0.004, ey - 0.09, ez - 0.002, robe ? 0.05 : 0.036, robe ? 0.056 : 0.037, fl, two(Fo, Fo, 0)), Rg(wx, wy + 0.02, wz, robe ? 0.082 : 0.027, robe ? 0.098 : 0.03, fl, two(Fo, Fo, 0))], 10);
    if (robe) g.loft([Rg(wx, wy + 0.018, wz, 0.083, 0.099, C.b, two(Fo, Fo, 0)), Rg(wx, wy + 0.05, wz, 0.075, 0.091, C.b, two(Fo, Fo, 0))], 10, { open: true });
    // a hand: palm, four fingers held together and curled a little, a thumb
    const hc = H ? shade(H.a, 0.85) : skin; g.on(H ? L.linen : 0).loft([Rg(wx, wy + 0.03, wz, 0.024, 0.027, hc, two(Fo, Ha, 0.6)), Rg(wx, wy - 0.015, wz - 0.002, 0.021, 0.034, hc, two(Ha, Ha, 0)), Rg(wx, wy - 0.062, wz - 0.004, 0.018, 0.037, hc, two(Ha, Ha, 0)), Rg(wx - s * 0.01, wy - 0.105, wz - 0.004, 0.015, 0.031, hc, two(Ha, Ha, 0)), Rg(wx - s * 0.022, wy - 0.135, wz - 0.004, 0.01, 0.022, hc, two(Ha, Ha, 0))], 8);
    g.bone = [Ha, Ha, 0]; g.tube([{ p: [wx, wy - 0.02, wz - 0.026], r: 0.013, c: hc }, { p: [wx - s * 0.008, wy - 0.055, wz - 0.052], r: 0.012, c: hc }, { p: [wx - s * 0.012, wy - 0.085, wz - 0.055], r: 0.006, c: hc }], 6); g.bone = [0, 0, 0];

    const l = s < 0 ? 0 : 3, Th = 11 + l, Sh = 12 + l, Ft = 13 + l, [hx, hy] = J[Th], [kx, ky, kz] = J[Sh], [ax, ay, az] = J[Ft], w = 1 + f * 0.08, bc = F.a, boot = F.style === "cloth" ? 0.2 : F.style === "robe" ? 0.14 : 0.4;
    g.on(L.linen).loft([Rg(hx * 0.92, hy + 0.045, 0.004, 0.07 * w, 0.088, legs, two(0, Th, 0.35)), Rg(hx, hy - 0.05, 0.002, 0.073 * w, 0.083, legs, two(0, Th, 0.85)), Rg(hx - s * 0.002, hy - 0.2, -0.002, 0.06 * w, 0.068, legs, two(Th, Th, 0)), Rg(kx, ky + 0.05, kz, 0.047, 0.052, legs, two(Th, Sh, 0.2)), Rg(kx, ky - 0.03, kz, 0.045, 0.049, legs, two(Th, Sh, 0.75)), Rg(kx, ky - 0.12, kz + 0.012, 0.045, 0.053, legs, two(Sh, Sh, 0)), Rg(ax, ay + 0.1, az, 0.03, 0.035, legs, two(Sh, Sh, 0))], 12);
    // the boot: a shaft, a cuff, a foot with a heel
    g.on(L.linen).loft([Rg(ax, ay - 0.0, az, 0.036, 0.042, bc, two(Sh, Ft, 0.8)), Rg(ax, ay + 0.06, az, 0.036, 0.042, bc, two(Sh, Ft, 0.2)), Rg(ax, ay + boot * 0.55, az + 0.008, 0.05, 0.056, bc, two(Sh, Sh, 0)), Rg(ax, ay + boot, az + 0.004, 0.056, 0.062, bc, two(Sh, Sh, 0)), Rg(ax, ay + boot + 0.004, az + 0.004, 0.062, 0.068, F.b, two(Sh, Sh, 0)), Rg(ax, ay + boot - 0.05, az + 0.005, 0.06, 0.066, F.b, two(Sh, Sh, 0))], 11, { open: true });
    g.bone = [Ft, Ft, 0]; g.tube([{ p: [ax, ay - 0.018, az + 0.058], r: 0.03, c: bc }, { p: [ax, ay - 0.012, az + 0.015], r: 0.043, c: bc }, { p: [ax, ay - 0.028, az - 0.06], r: 0.041, c: bc, f: 0.05 }, { p: [ax, ay - 0.045, az - 0.125], r: 0.034, c: bc, f: 0.1 }, { p: [ax, ay - 0.054, az - 0.165], r: 0.014, c: bc }], 9, { up: [0, 1, 0] }); g.on(0).box(ax - 0.042, 0.0, az - 0.16, ax + 0.042, 0.018, az + 0.075, shade(F.b, 0.6), 0.004); g.bone = [0, 0, 0];
    if (F.style === "plate" || F.style === "mail") { g.set(0, F.style === "plate" ? 0.9 : 0.5).on(0); const mc = F.a; g.loft([Rg(ax, ay + 0.05, az - 0.004, 0.043, 0.05, mc, two(Sh, Sh, 0)), Rg(ax, ay + 0.24, az - 0.002, 0.059, 0.066, mc, two(Sh, Sh, 0)), Rg(kx, ky - 0.05, kz - 0.006, 0.055, 0.06, shade(mc, 1.1), two(Sh, Sh, 0))], 12, { open: true }); g.ball(kx, ky, kz - 0.042, 0.05, 0.058, 0.034, F.b, 8); for (let i = g.si.length - 9 * 6 * 4; i < g.si.length; i += 4) if (i >= 0) { g.si[i] = Sh; g.sw[i] = 1; g.sw[i + 1] = 0; } g.set(0); }
    if (H && H.style !== "cloth") { const hm = H.style === "plate" || H.style === "mail"; g.set(0, hm ? 0.9 : 0.1).on(hm ? 0 : L.linen); g.loft([Rg(wx, wy + 0.005, wz, 0.034, 0.037, H.a, two(Fo, Fo, 0)), Rg(ex + s * 0.004, ey - 0.12, ez, 0.048, 0.05, H.a, two(Fo, Fo, 0)), Rg(ex + s * 0.004, ey - 0.06, ez, 0.054, 0.057, H.b, two(Fo, Fo, 0))], 11, { open: true }); g.set(0); }
    if (H && H.style === "cloth") g.on(L.linen).loft([Rg(wx, wy + 0.02, wz, 0.034, 0.037, H.b, two(Fo, Fo, 0)), Rg(wx, wy + 0.075, wz, 0.038, 0.04, H.b, two(Fo, Fo, 0))], 10, { open: true });
    /* shoulders */
    if (C.t >= 1 && (metal || C.style === "leather")) { g.set(C.glow || 0, metal ? 0.9 : 0.1).on(metal ? 0 : L.linen); const big = 1 + C.t * 0.09, n = metal ? 3 : 2; for (let i = 0; i < n; i++) { const y = sy + 0.045 - i * 0.042, r = (0.082 - i * 0.004) * big; g.loft([Rg(sx + s * (0.018 + i * 0.006), y - 0.045, sz, r, r * 1.05, i % 2 ? shade(C.a, 0.85) : C.a, two(A, 2, 0.3)), Rg(sx + s * 0.012, y - 0.004, sz, r * 0.93, r * 0.98, C.a, two(A, 2, 0.3)), Rg(sx - s * 0.004, y + 0.026, sz, r * 0.5, r * 0.55, shade(C.a, 1.1), two(A, 2, 0.3))], 11); } if (C.t >= 3 && metal) { g.bone = [A, 2, 0.3]; g.tube([{ p: [sx + s * 0.05, sy + 0.05, sz], r: 0.026, c: C.b }, { p: [sx + s * 0.105, sy + 0.1, sz + 0.01], r: 0.017, c: C.b }, { p: [sx + s * 0.12, sy + 0.165, sz + 0.02], r: 0.002, c: C.b }], 7); g.bone = [0, 0, 0]; } g.set(0); }
  }

  /* over the torso */
  if (metal) { const pl = C.style === "plate"; g.set(0, pl ? 0.9 : 0.45).on(0); g.loft([Rg(0, 1.09, -0.004, waist + 0.03, 0.1, pl ? shade(C.a, 0.92) : shade(C.a, 0.8), two(1, 2, 0.4)), Rg(0, 1.2, -0.01, 0.126, 0.113 + bust * 0.6, C.a, two(2, 2, 0)), Rg(0, 1.285, -0.014, 0.146, 0.118 + bust, C.a, two(2, 2, 0)), Rg(0, 1.36, -0.004, 0.142, 0.1 + bust * 0.3, C.a, two(2, 2, 0)), Rg(0, 1.415, 0.002, 0.09, 0.07, shade(C.a, 1.08), two(2, 2, 0))], 18, { open: true }); if (pl) { g.on(0); g.bone = [2, 2, 0]; const fz = -0.135 - bust; g.quad([-0.012, 1.13, -0.115], [0.012, 1.13, -0.115], [0.012, 1.36, fz * 0.86], [-0.012, 1.36, fz * 0.86], C.b).quad([0.012, 1.13, -0.115], [-0.012, 1.13, -0.115], [-0.012, 1.36, fz * 0.86], [0.012, 1.36, fz * 0.86], C.b); if (C.t >= 2) { g.set(C.glow ? 1 : 0.25, 0.9).ball(0, 1.3, fz * 0.97, 0.024, 0.028, 0.014, C.gem || 0x8fd8ff, 8); g.set(0); } g.bone = [0, 0, 0]; } g.set(0); }
  if (C.style === "leather") { g.set(0, 0.12).on(L.linen).loft([Rg(0, 1.05, -0.002, waist + 0.028, 0.094, C.b, two(1, 1, 0)), Rg(0, 1.16, -0.006, waist + 0.03, 0.097, C.b, two(1, 2, 0.6)), Rg(0, 1.275, -0.012, 0.137, 0.108 + bust, C.b, two(2, 2, 0)), Rg(0, 1.37, -0.002, 0.13, 0.092, shade(C.b, 1.1), two(2, 2, 0))], 16, { open: true }).set(0); }
  // tabard, tails or a robe's skirt: hung from the hips, carried by the thighs
  const skirt = C.style === "robe" ? 0.16 : C.style === "cloth" ? (f > 0.5 ? 0.62 : 0.7) : C.style === "leather" ? 0.72 : 0.68, flare = C.style === "robe" ? 0.24 : 0.17 + f * 0.02, sk = C.style === "robe" ? C.a : metal ? C.b : C.a, rows = 5; g.on(L.linen);
  { const seg = 20, base = g.p.length / 3; for (let r = 0; r < rows; r++) for (let i = 0; i <= seg; i++) { const t = r / (rows - 1), a = i / seg * TAU, cs = Math.cos(a), sn = Math.sin(a), y = 1.015 - (1.015 - skirt) * t, rx = (0.12 + f * 0.012) * m1 + (flare - 0.1) * t, rz = 0.1 * m1 + (flare - 0.09) * t, fold = 1 + Math.sin(a * 5) * 0.05 * t, side = Math.min(1, Math.abs(cs) * 1.6), leg = cs < 0 ? 11 : 14, col = t > 0.86 ? C.b : sk; g.v(cs * rx * fold, y, sn * rz * fold, cs * 0.95, 0.25, sn * 0.95, mixc(col, col, 0), two(0, leg, t * 0.75 * side)); } for (let r = 0; r < rows - 1; r++) for (let i = 0; i < seg; i++) { const slit = C.style !== "robe" && r > 0 && (i === 14 || i === 15); if (slit) continue; const p = base + r * (seg + 1) + i, q = p + seg + 1; g.i.push(p, p + 1, q, p + 1, q + 1, q, p, q, p + 1, p + 1, q, q + 1); } }
  // belt
  g.set(0, 0.2).on(L.linen).loft([Rg(0, 0.995, 0, (0.13 + f * 0.008) * m1, 0.108 * m1, shade(C.b, 0.55), two(0, 1, 0.3)), Rg(0, 1.035, 0, (0.122 + f * 0.004) * m1, 0.102 * m1, shade(C.b, 0.55), two(0, 1, 0.5))], 16, { open: true }); g.bone = [0, 1, 0.4]; g.set(0, 1).on(0).box(-0.022, 0.99, -0.122 * m1, 0.022, 1.04, -0.105 * m1, 0xd8b45a).set(0); if (!hollow) g.on(L.linen).ball(0.115 * m1, 0.965, -0.055, 0.034, 0.044, 0.034, 0x7a5638, 7).ball(-0.12 * m1, 0.96, 0.03, 0.028, 0.05, 0.036, 0x6a4a34, 7); g.bone = [0, 0, 0];
  if (cloth) { g.on(L.linen).loft([Rg(0, 1.4, 0.004, 0.088, 0.075, C.b, two(2, 3, 0.3)), Rg(0, 1.445, 0.008, 0.066, 0.063, C.b, two(2, 3, 0.7)), Rg(0, 1.46, 0.008, 0.06, 0.057, shade(C.b, 0.8), two(2, 3, 0.7))], 14, { open: true }); if (C.t >= 1) { g.bone = [2, 2, 0]; for (const s of [-1, 1]) g.tube([{ p: [s * 0.05, 1.42, -0.055], r: 0.012, c: C.b, f: 0.6 }, { p: [s * 0.045, 1.28, -0.112 - bust], r: 0.013, c: C.b, f: 0.6 }, { p: [s * 0.02, 1.06, -0.1], r: 0.012, c: C.b, f: 0.6 }], 5); g.bone = [0, 0, 0]; } }

  head(g, look, gear.head, skin, kind);
  if (gear.cloak) cloak(g, gear.cloak);
  return { g, J };
}

/* The head is one curve turned: a round crown, a cheek, a small chin set forward. */
const HX = 0.094, HY = 0.128, HZ = 0.108, HC = [0, 1.625, -0.004];
function headPoint(v, a) { const cs = Math.cos(a), sn = Math.sin(a), s = Math.sqrt(Math.max(0, 1 - v * v)); let w = s, d = s, fwd = 0; if (v < 0) { const j = -v; w = s * (1 - 0.34 * j * j); d = s * (1 - 0.18 * j); fwd = -0.024 * j * j; } return [HC[0] + cs * w * HX, HC[1] + v * HY * (v < 0 ? 1.0 : 0.98), HC[2] + sn * d * HZ + fwd - (sn < 0 && v < 0.1 && v > -0.6 ? 0.004 : 0)]; }
function shell(g, col, grow, v0, v1, a0, a1, rows, seg, fn) { const base = g.p.length / 3; for (let r = 0; r <= rows; r++) for (let i = 0; i <= seg; i++) { const v = v0 + (v1 - v0) * r / rows, a = a0 + (a1 - a0) * i / seg, p = headPoint(Math.sin(v), a), n = [p[0] - HC[0], (p[1] - HC[1]) * 0.75, p[2] - HC[2]], l = Math.hypot(...n) || 1, k = fn ? fn(v, a) : grow; g.v(p[0] + n[0] / l * k, p[1] + n[1] / l * k, p[2] + n[2] / l * k, n[0] / l, n[1] / l, n[2] / l, Array.isArray(col) ? col : mixc(col, col, 0)); } const w = seg + 1; for (let r = 0; r < rows; r++) for (let i = 0; i < seg; i++) { const p = base + r * w + i; g.i.push(p, p + w, p + 1, p + 1, p + w, p + w + 1); } }
function head(g, look, H, skin, kind) {
  g.bone = [4, 4, 0]; g.on(0); const hollow = kind === "hollow" || kind === "warden"; shell(g, hollow ? 0xd8d2dc : skin, 0, -1.56, 1.56, 0, TAU, 14, 22);
  if (hollow) { g.set(1); for (const s of [-1, 1]) g.ball(s * 0.034, 1.625, -0.105, 0.017, 0.012, 0.01, kind === "warden" ? 0xffb060 : 0x9fe8ff, 7); g.set(0); for (const s of [-1, 1]) g.tube([{ p: [s * 0.055, 1.71, -0.05], r: 0.02, c: 0x3a3246 }, { p: [s * 0.1, 1.8, -0.03], r: 0.014, c: 0x3a3246 }, { p: [s * 0.095, 1.9, 0.0], r: 0.002, c: 0x5a5068 }], 7); }
  // ears, long if it is a goblin's
  for (const s of [-1, 1]) if (kind === "goblin") g.tube([{ p: [s * 0.085, 1.61, 0], r: 0.026, c: skin, f: 0.5 }, { p: [s * 0.17, 1.65, 0.02], r: 0.02, c: skin, f: 0.5 }, { p: [s * 0.25, 1.7, 0.05], r: 0.002, c: skin }], 6); else if (!hollow) g.ball(s * 0.093, 1.612, 0.004, 0.012, 0.026, 0.017, skin, 7);
  if (!hollow) g.tube([{ p: [0, 1.625, -0.107], r: 0.004, c: skin }, { p: [0, 1.605, -0.121], r: 0.008, c: skin }, { p: [0, 1.596, -0.108], r: 0.004, c: shade(skin, 0.92) }], 6);
  const covered = H && (H.style === "plate" || H.style === "mail"), hood = H && H.style === "robe" || H && H.style === "leather"; if (!hollow && kind !== "goblin" && !covered) hair(g, look, hood); if (H) helm(g, H); g.bone = [0, 0, 0]; g.set(0);
}
function hair(g, look, tucked) {
  const st = look.hair, c = HAIRS[look.hairCol] ?? HAIRS[0], hi = mixc(c, 0xffffff, 0.16), lo = shade(c, 0.6), rnd = mulberry(st * 91 + 7); if (st === 7) return; g.set(0, 0.32);
  // the cap: down the back and sides, open at the face
  shell(g, c, 0, -0.62, 1.56, 0, TAU, 12, 26, (v, a) => { const face = Math.max(0, -Math.sin(a)); return v < 0.5 && face > 0.5 - v * 0.5 ? -0.03 : 0.013 + 0.006 * Math.sin(a * 9) + 0.008 * Math.max(0, v); });
  const lock = (a, v, len, r, out, curl, fwd, bn) => { const p = headPoint(Math.sin(v), a), n = [p[0], (p[1] - HC[1]) * 0.6, p[2] - HC[2]], l = Math.hypot(...n) || 1, u = n.map((q) => q / l), b = bn || [4, 4, 0], P = (t, o) => [p[0] + u[0] * (0.012 + out * o) + Math.cos(a) * curl * t * t, p[1] + u[1] * 0.012 + 0.012 * Math.sin(t * 3) - len * t * t * 0.9 - len * t * 0.1, p[2] + u[2] * (0.012 + out * o) + (fwd || 0) * t]; const k = rnd() * 0.5; g.tube([0, 0.3, 0.65, 1].map((t, i) => ({ p: P(t, Math.sin(t * 2.4)), r: r * [0.75, 1, 0.72, 0.06][i], f: 0.42, c: mixc(mixc(hi, c, k), lo, t * 0.55), b: i < 2 ? [4, 4, 0] : b })), 6, { up: [u[0], u[1] * 0.2 + 0.1, u[2]] }); };
  if (!tucked) for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + (i - 4) * 0.27, side = Math.abs(i - 4) / 4; lock(a + (st === 5 ? 0.25 : 0), 0.86 - side * 0.1, st === 1 ? 0.055 : 0.088 + side * 0.055 + (i % 2) * 0.014, 0.026, 0.03, st === 5 ? 0.05 : (i - 4) * 0.004, -0.012); }
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) lock(s > 0 ? -0.34 + i * 0.3 : Math.PI + 0.34 - i * 0.3, 0.55, st === 1 ? 0.09 : st === 2 || st === 3 || st === 6 ? 0.21 : 0.15, 0.024, 0.018, 0, -0.006);
  if (tucked) return;
  const back = (n, len, r, out, bn) => { for (let i = 0; i < n; i++) { const a = Math.PI / 2 + (i - (n - 1) / 2) * (2.7 / n); lock(a, 0.28 - (i % 2) * 0.22, len * (0.9 + rnd() * 0.2), r, out, 0.0, 0.01, bn); } };
  if (st === 0 || st === 5) { for (let i = 0; i < 16; i++) lock(rnd() * TAU, 0.75 + rnd() * 0.55, 0.05 + rnd() * 0.04, 0.026, 0.035 + rnd() * 0.02, 0.02, 0.01); back(8, 0.13, 0.03, 0.03); } else if (st === 1) { for (let i = 0; i < 12; i++) lock(rnd() * TAU, 0.8 + rnd() * 0.5, 0.04, 0.022, 0.018, 0.01, 0); back(7, 0.07, 0.024, 0.015); } else if (st === 2) { back(10, 0.2, 0.034, 0.03); } else if (st === 3) { back(10, 0.46, 0.034, 0.035, [20, 21, 0.6]); back(7, 0.36, 0.03, 0.05, [20, 21, 0.4]); } else if (st === 4 || st === 6) {
    back(8, 0.09, 0.028, 0.014); if (st === 4) { g.ball(0, 1.69, 0.118, 0.03, 0.03, 0.028, lo, 8); for (let i = 0; i < 6; i++) { const o = (i - 2.5) * 0.014; g.tube([{ p: [o * 0.5, 1.7, 0.13], r: 0.018, c: hi, b: [4, 20, 0.5] }, { p: [o * 2, 1.66 + (i % 2) * 0.01, 0.2], r: 0.032, c, b: [20, 20, 0] }, { p: [o * 2.4, 1.46, 0.215], r: 0.03, c, b: [20, 21, 0.6] }, { p: [o * 1.5, 1.22 + (i % 3) * 0.03, 0.17], r: 0.003, c: lo, b: [21, 21, 0] }], 6); } } else for (const s of [-1, 1]) for (let i = 0; i < 6; i++) g.ball(s * (0.085 + i * 0.004), 1.55 - i * 0.045, 0.045 - i * 0.012, 0.026 - i * 0.002, 0.03, 0.026 - i * 0.002, i % 2 ? c : hi, 7); }
}
function helm(g, H) {
  const m = H.style === "plate" || H.style === "mail"; g.set(H.glow || 0, m ? 0.9 : 0.05).on(m ? 0 : L.linen);
  if (m) { shell(g, H.a, 0, -0.5, 1.56, 0, TAU, 10, 24, (v, a) => { const face = -Math.sin(a); return face > 0.62 && v < 0.42 ? -0.02 : 0.026; }); shell(g, H.b, 0, 0.3, 0.46, 0, TAU, 1, 24, () => 0.033); for (const s of [-1, 1]) g.tube([{ p: [s * 0.085, 1.66, -0.072], r: 0.016, c: H.b, f: 0.4 }, { p: [s * 0.078, 1.59, -0.092], r: 0.018, c: H.a, f: 0.4 }, { p: [s * 0.055, 1.53, -0.1], r: 0.004, c: H.a }], 6); g.tube([{ p: [0, 1.7, -0.135], r: 0.012, c: H.b }, { p: [0, 1.8, -0.07], r: 0.02, c: H.b }, { p: [0, 1.81, 0.04], r: 0.02, c: H.b }, { p: [0, 1.72, 0.13], r: 0.01, c: H.b }], 7); if (H.t >= 2) for (const s of [-1, 1]) g.tube([{ p: [s * 0.1, 1.7, 0], r: 0.024, c: H.b }, { p: [s * 0.16, 1.78, 0.02], r: 0.018, c: H.b }, { p: [s * 0.16, 1.88 + H.t * 0.015, 0.05], r: 0.002, c: H.b }], 7); }
  else if (H.style === "robe") { shell(g, H.a, 0, -0.75, 1.56, 0, TAU, 11, 24, (v, a) => { const face = -Math.sin(a); return face > 0.66 - Math.max(0, v - 0.5) && v < 0.72 ? -0.03 : 0.036 + Math.max(0, v) * 0.012 + (Math.sin(a) > 0 ? 0.012 : 0); }); g.tube([{ p: [0, 1.72, 0.13], r: 0.05, c: H.a }, { p: [0, 1.74, 0.2], r: 0.03, c: H.a }, { p: [0, 1.7, 0.26], r: 0.004, c: H.b }], 9); const p = []; for (let i = 0; i <= 14; i++) { const a = Math.PI * (0.02 + 0.96 * i / 14); p.push({ p: [Math.cos(a) * 0.105, 1.58 + Math.sin(a) * 0.16, -0.085 - Math.sin(a) * 0.022], r: 0.009, c: H.b }); } g.tube(p, 6); }
  else if (H.style === "leather") { shell(g, H.a, 0, -0.1, 1.56, 0, TAU, 8, 24, (v, a) => (v < 0.45 && -Math.sin(a) > 0.4 ? -0.02 : 0.026)); g.tube([{ p: [-0.07, 1.705, -0.105], r: 0.012, c: H.b, f: 0.4 }, { p: [0, 1.715, -0.15], r: 0.016, c: H.b, f: 0.6 }, { p: [0.07, 1.705, -0.105], r: 0.012, c: H.b, f: 0.4 }], 6); g.tube([{ p: [0.1, 1.7, 0], r: 0.01, c: 0xf0ead8 }, { p: [0.13, 1.8, 0.07], r: 0.014, c: 0xf0ead8, f: 0.6 }, { p: [0.12, 1.86, 0.17], r: 0.002, c: H.b }], 5); }
  else { g.set(H.glow || 0.1, 1); const p = []; for (let i = 0; i <= 20; i++) { const a = i / 20 * TAU; p.push({ p: [Math.cos(a) * 0.107, 1.702 + (-Math.sin(a) > 0.7 ? 0.0 : 0.01), Math.sin(a) * 0.122 - 0.002], r: 0.0065, c: H.b }); } g.tube(p, 6, { up: [0, 1, 0] }); g.set(0.7, 1).ball(0, 1.708, -0.126, 0.015, 0.02, 0.01, H.gem || 0x8fd8ff, 7); }
  g.set(0);
}
function cloak(g, K) {
  // a sheet from the shoulders, on three bones of its own that lag behind you (pose.js); a clasp at the throat
  const rows = 9, seg = 14, base = g.p.length / 3; g.on(L.linen).set(K.glow || 0, 0);
  for (let r = 0; r <= rows; r++) for (let i = 0; i <= seg; i++) { const t = r / rows, u = i / seg * 2 - 1, y = 1.43 - t * 1.14, w = 0.16 + t * 0.2, z = 0.088 + Math.min(1, t * 2.2) * 0.045 + t * 0.085 - u * u * (0.12 - t * 0.07) + Math.sin(u * 8) * 0.013 * t, b = t < 0.12 ? two(2, 17, t * 4) : t < 0.4 ? two(17, 18, (t - 0.12) / 0.28 * 0.6) : two(18, 19, Math.min(1, (t - 0.4) / 0.4)); g.v(u * w, y, z, u * 0.35, 0.05, 0.93, t > 0.93 || Math.abs(u) > 0.93 ? mixc(K.b, K.b, 0) : shade(K.a, 1.02 - t * 0.18), b); }
  const w = seg + 1; for (let r = 0; r < rows; r++) for (let i = 0; i < seg; i++) { const p = base + r * w + i; g.i.push(p, p + w, p + 1, p + 1, p + w, p + w + 1, p, p + 1, p + w, p + 1, p + w + 1, p + w); }
  g.loft([{ x: 0, y: 1.385, z: 0.008, rx: 0.135, rz: 0.1, c: K.a, b: two(2, 2, 0) }, { x: 0, y: 1.43, z: 0.012, rx: 0.082, rz: 0.075, c: K.a, b: two(2, 2, 0) }, { x: 0, y: 1.455, z: 0.014, rx: 0.07, rz: 0.066, c: K.b, b: two(2, 3, 0.4) }], 14, { open: true }); g.bone = [2, 2, 0]; g.set(K.t >= 2 ? 0.4 : 0, 1).on(0).ball(0, 1.42, -0.084, 0.02, 0.02, 0.012, 0xe0b85a, 7); g.set(0); g.bone = [0, 0, 0];
}

/* ---------------------------------------------------------------
   The face: painted once for each pair of eyes, in six moods
   --------------------------------------------------------------- */
const faces = new Map(); export const MOODS = { calm: 0, blink: 1, smile: 2, fierce: 3, hurt: 4, talk: 5 };
function faceTexture(eye, skin, brow, fem) {
  const key = [eye, skin, brow, fem].join(); if (faces.has(key)) return faces.get(key);
  const W = 256, c = document.createElement("canvas"); c.width = W * 3; c.height = W * 2; const x = c.getContext("2d"), hex = (v) => "#" + (Array.isArray(v) ? new THREE.Color(...v).getHexString() : new THREE.Color(v).getHexString()), E = hex(eye), D = hex(shade(eye, 0.32)), Li = hex(mixc(eye, 0xffffff, 0.55)), line = "#2c1f2b", br = hex(shade(brow, 0.6));
  for (let m = 0; m < 6; m++) {
    x.save(); x.translate((m % 3) * W + W / 2, Math.floor(m / 3) * W + W / 2); x.lineCap = "round"; x.lineJoin = "round";
    for (const s of [-1, 1]) {
      x.save(); x.scale(s, 1); x.translate(49, 4); const shut = m === 1 || m === 4, ew = 25, eh = fem ? 29 : 25;
      if (!shut) { x.beginPath(); x.moveTo(-ew, 8); x.quadraticCurveTo(-14, -eh, 8, -eh + 1); x.quadraticCurveTo(ew + 5, -eh + 7, ew + 2, 6); x.quadraticCurveTo(14, eh - 5, 0, eh - 5); x.quadraticCurveTo(-18, eh - 6, -ew, 8); x.fillStyle = "#fffdfb"; x.fill(); x.save(); x.clip(); x.fillStyle = "rgba(90,70,110,.3)"; x.fillRect(-40, -40, 80, 21);
        const g = x.createLinearGradient(0, -22, 0, 22); g.addColorStop(0, D); g.addColorStop(0.45, E); g.addColorStop(1, Li); x.fillStyle = g; x.beginPath(); x.ellipse(1, -1, 16.5, 22, 0, 0, TAU); x.fill(); x.strokeStyle = D; x.lineWidth = 2.5; x.stroke(); x.fillStyle = D; x.beginPath(); x.ellipse(1, -3, 7, 10, 0, 0, TAU); x.fill(); x.fillStyle = "#fff"; x.beginPath(); x.ellipse(-6 * s + 1, -11, 5.4, 6.4, 0, 0, TAU); x.fill(); x.beginPath(); x.arc(7 * s + 1, 8, 2.8, 0, TAU); x.fill(); x.restore();
        x.strokeStyle = line; x.lineWidth = fem ? 7.5 : 6; x.beginPath(); x.moveTo(-ew - 1, 5); x.quadraticCurveTo(-14, -eh - 1, 8, -eh); x.quadraticCurveTo(ew + 4, -eh + 5, ew + (fem ? 9 : 4), fem ? -3 : 4); x.stroke(); x.lineWidth = 2; x.globalAlpha = 0.55; x.beginPath(); x.moveTo(6, eh - 4); x.quadraticCurveTo(18, eh - 7, ew, 8); x.stroke(); x.globalAlpha = 1; } else { x.strokeStyle = line; x.lineWidth = 6.5; x.beginPath(); if (m === 4) { x.moveTo(-ew, -8); x.quadraticCurveTo(0, 8, ew, 0); } else { x.moveTo(-ew, 2); x.quadraticCurveTo(0, 17, ew + 3, 1); } x.stroke(); }
      x.strokeStyle = br; x.lineWidth = fem ? 4.6 : 7; x.beginPath(); const tilt = m === 3 ? 11 : m === 4 ? -9 : m === 2 ? -3 : 1; x.moveTo(-ew + 2, -eh - 11 + tilt); x.quadraticCurveTo(4, -eh - 20 + tilt * 0.2, ew + 4, -eh - 9 - tilt * 0.6); x.stroke(); x.restore();
      x.fillStyle = "rgba(255,110,110,.0)"; }
    x.strokeStyle = "#8a3f42"; x.fillStyle = "#a8484c"; x.lineWidth = 4; x.beginPath(); if (m === 2) { x.moveTo(-15, 64); x.quadraticCurveTo(0, 79, 15, 64); x.closePath(); x.fill(); x.stroke(); } else if (m === 5) { x.ellipse(0, 69, 8, 9, 0, 0, TAU); x.fill(); x.stroke(); } else if (m === 3) { x.moveTo(-11, 70); x.quadraticCurveTo(0, 64, 11, 70); x.stroke(); } else if (m === 4) { x.moveTo(-10, 72); x.quadraticCurveTo(-4, 64, 1, 70); x.quadraticCurveTo(5, 74, 10, 67); x.stroke(); } else { x.moveTo(-10, 67); x.quadraticCurveTo(0, 71.5, 10, 66); x.stroke(); }
    x.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4; t.repeat.set(1 / 3, 1 / 2); faces.set(key, t); return t;
}
function faceMesh(look) {
  const g = new THREE.BufferGeometry(), p = [], n = [], u = [], ix = [], R = 10, S = 14; for (let r = 0; r <= R; r++) for (let i = 0; i <= S; i++) { const fx = i / S * 2 - 1, fy = 1 - r / R * 2, X = fx * 0.086, Y = HC[1] - 0.012 + fy * 0.086, v = Math.max(-0.98, Math.min(0.98, (Y - HC[1]) / HY)), s = Math.sqrt(1 - v * v), w = v < 0 ? s * (1 - 0.34 * v * v) : s, d = v < 0 ? s * (1 + 0.18 * v) : s, q = Math.min(0.985, Math.abs(X) / (w * HX + 1e-5)), z = HC[2] - Math.sqrt(1 - q * q) * d * HZ - (v < 0 ? 0.024 * v * v : 0) - (v < 0.1 && v > -0.6 ? 0.004 : 0) - 0.0016; p.push(X, Y, z); const l = Math.hypot(X * 0.6, 0.02, 0.1); n.push(X * 0.6 / l, 0.02 / l, -0.1 / l); u.push(1 - (fx * 0.5 + 0.5), r / R); }
  for (let r = 0; r < R; r++) for (let i = 0; i < S; i++) { const a = r * (S + 1) + i; ix.push(a, a + 1, a + S + 1, a + 1, a + S + 2, a + S + 1); }
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(u, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(new Array(p.length).fill(1), 3)); g.setAttribute("aux", new THREE.Float32BufferAttribute(new Array(p.length).fill(0), 3)); g.setIndex(ix);
  const tex = faceTexture(EYES[look.eye] ?? EYES[0], look.skin, HAIRS[look.hairCol] ?? HAIRS[0], look.body > 0.45).clone(); const m = new THREE.Mesh(g, paint({ map: tex, rim: 0, offset: -2 })); m.userData.tex = tex; return m;
}

/* ---------------------------------------------------------------
   A person standing in the scene
   --------------------------------------------------------------- */
let bodyMat = null, inkMat = null; const inkOn = () => Q.ink;
export function makeFigure(look, gear, o) {
  o = o || {}; const root = new THREE.Group(), bones = BONES.map((n) => { const b = new THREE.Bone(); b.name = n; return b; }), tint = { value: new THREE.Vector4(0, 0, 0, 0) }, fade = { value: 1 };
  const F = { root, bones, look, gear, kind: o.kind || "person", tint, fade, parts: [], hold: { R: null, L: null }, face: null, mood: 0, blink: 2 + Math.random() * 3, scale: (look.tall || 1) * (o.scale || 1) };
  let rest = null; const mat = paint({ local: true, rim: 0.55, tint, fade });
  F.dress = (gr) => {
    F.gear = gr; for (const m of F.parts) { root.remove(m); m.geometry.dispose(); } F.parts = []; const { g, J } = o.make ? o.make(look, gr) : buildBody(look, gr, F.kind), geo = g.build();
    if (!rest) { rest = J; bones.forEach((b, i) => { const p = PARENT[i]; b.position.set(J[i][0] - (p < 0 ? 0 : J[p][0]), J[i][1] - (p < 0 ? 0 : J[p][1]), J[i][2] - (p < 0 ? 0 : J[p][2])); b.userData.rest = b.position.clone(); if (p < 0) root.add(b); else bones[p].add(b); }); F.inv = J.map((j) => new THREE.Matrix4().makeTranslation(-j[0], -j[1], -j[2])); }
    const sk = F.skeleton || (F.skeleton = new THREE.Skeleton(bones, F.inv)), body = new THREE.SkinnedMesh(geo, mat); body.bind(sk, new THREE.Matrix4()); body.castShadow = body.receiveShadow = true; body.frustumCulled = false; root.add(body); F.parts.push(body);
    if (!o.plain) { inkMat = inkMat || ink(0.0042); const line = new THREE.SkinnedMesh(geo, inkMat); line.bind(sk, new THREE.Matrix4()); line.frustumCulled = false; line.visible = !!inkOn(); line.userData.ink = true; root.add(line); F.parts.push(line); }
  };
  F.dress(gear);
  if (F.kind === "person" || F.kind === "goblin") { F.face = faceMesh(look); F.face.position.set(-rest[4][0], -rest[4][1], -rest[4][2]); bones[4].add(F.face); }
  F.setMood = (m) => { if (!F.face || F.mood === m) return; F.mood = m; F.face.userData.tex.offset.set((m % 3) / 3, Math.floor(m / 3) / 2); };
  /** Put something in a hand. */
  F.grip = (side, mesh) => { const b = bones[side === "R" ? 10 : 7]; if (F.hold[side]) b.remove(F.hold[side]); F.hold[side] = mesh; if (mesh) b.add(mesh); };
  root.scale.setScalar(F.scale);
  F.dispose = () => { for (const m of F.parts) m.geometry.dispose(); if (F.face) F.face.geometry.dispose(); mat.dispose(); if (root.parent) root.parent.remove(root); };
  return F;
}
export const lookFor = (seed) => randomLook(mulberry(typeof seed === "string" ? hashStr(seed) : seed));
