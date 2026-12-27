/* combat.js — anything that can be hurt, and hurting it. One maker of bodies for you, a friend, a wolf and a barrel, so
 * the magic (react.js) and the blades below never ask what they have hit. */
import { S, emit } from "./state.js"; import { freshState } from "./magic/react.js"; import { ward, askRooms } from "./magic/parcels.js"; import { virtues, storedIn, touch } from "./magic/react.js"; import { substance } from "./magic/substance.js"; import { throughArmour } from "./items.js"; import { clamp } from "./util.js";

let nid = 1;
/** Give a thing a life. o: { kind, team, r, h, mass, hp, lvl, armour, resist, hollow, fixed, flammable, stuff } */
export function living(b, o) {
  Object.assign(b, { id: "b" + nid++, kind: "foe", team: 0, r: 0.4, h: 1.8, mass: 70, lvl: 1, armour: 0, resist: {}, vx: 0, vy: 0, vz: 0, virt: [], st: freshState(), dead: false, stagger: 0 }, o); b.maxHp = b.hp = o.hp || 50;
  b.heal = b.heal || ((v, from, quiet) => { if (b.dead) return; const was = b.hp; b.hp = Math.min(b.maxHp, b.hp + v); if (!quiet && b.hp - was > 0.9) emit("healed", b, b.hp - was); });
  b.hurt = b.hurt || ((v, kind, from, info) => wound(b, v, kind, from, info)); S.bodies.push(b); return b;
}
export function gone(b) { const i = S.bodies.indexOf(b); if (i >= 0) S.bodies.splice(i, 1); b.ghost = true; }
/** Take pain. Armour, inner hardness and any ward stand between; `info.tick` is burning and the like, which nothing blocks. */
export function wound(b, v, kind, from, info) {
  if (b.dead || b.ghost || b.immortal || !(v > 0)) return 0; info = info || {};
  if (!info.tick && !info.magic && from && from !== b && (kind === "blow" || kind === "arrow")) askRooms(from, "strike", b);
  if (b.fig && !info.tick) { b.fig.hitN = (b.fig.hitN || 0) + 1; b.fig.hitP = Math.min(1, v / b.maxHp * 2.2) * (b.boss || b.lord ? 0.35 : 1); b.fig.hitY = info.y != null ? info.y - b.y : null; if (from && from.x != null) b.fig.hitA = Math.atan2(-(from.x - b.x), -(from.z - b.z)) - (b.face || 0); } // where, how hard and from where: flesh.js does the rest
  if (S.net.role === "guest" && b.kind === "foe" && !b.mine) { emit("claim", b, v, kind, from, info); emit("hurt", b, v, kind, from, info, true); b.flash = 0.12; return v; }
  if (!info.tick) { if (!info.magic) v *= ward(b, v, from); const V = virtues(b); v *= throughArmour(!info.magic && (kind === "blow" || kind === "arrow") ? (b.armour || 0) * (1 - (info.pierce || 0)) : b.mdef != null ? b.mdef : b.armour || 0 /* a beast has one hide for both */, from && from.lvl || b.lvl); v /= 1 + (V.guard || 0) * 1.3; if (b.soak) v = b.soak(v, kind, from, info); }
  if (!(v > 0)) return 0; b.hp -= v; b.flash = 0.12; b.lastHurt = S.time; b.lastFrom = from; if (!info.tick && v > b.maxHp * 0.09 * (b.poise || 1)) b.stagger = Math.max(b.stagger, (b.boss || b.lord) ? 0.12 : clamp(v / b.maxHp * 2.2 / (b.poise || 1), 0.25, 1));
  if (kind === "blow" && !info.magic && !info.tick && from && from !== b && !from.dead && from.st && b.virt && b.virt.length && Math.hypot(from.x - b.x, from.z - b.z) < 4 + (from.r || 0.4)) answer(b, from);
  if (!info.tick && from && from !== b && b.hp > 0) askRooms(b, "hurt", from.x != null ? from : null);
  emit("hurt", b, v, kind, from, info); if (b.hp <= 0) { b.hp = 0; b.dead = true; b.deadT = 0; if (b.die) b.die(from, kind); emit("died", b, from, kind); } return v;
}
/** What is in the blade goes where the blade goes: a share of it into whatever it hits. */
export function bladeMagic(by, b, share, mult) { const v = storedIn(by, "weapon"); if (!v) return 0; const s = substance(v.mix); const o = { from: by, mult: mult || 1, dir: [b.x - by.x, 0, b.z - by.z].map((q, i, a) => q / (Math.hypot(a[0], a[2]) || 1)), magic: true }; let r = touch(b, s, v.q * share, o);
  for (const [c, q] of by.edge || []) r += touch(b, c, q * share, o); // what the blade and the arm make between them
  if (v.paid !== S.time) { v.paid = S.time; v.q *= 1 - share / 8; } // a blow costs the blade an eighth of what it gives, however many it lands on
  return r; }
/* Whoever lays a hand on armour with something in it has touched that too. */
const HOT_COAT = ["chest", "hands"]; function answer(b, from) { for (const v of b.virt) { if (!HOT_COAT.includes(v.slot) && b.kind !== "thing") continue; const s = substance(v.mix); if (s.mend > 0.3 && !from.hollow) continue; const l = Math.hypot(from.x - b.x, from.z - b.z) || 1; touch(from, s, v.q * 0.16, { from: b, magic: true, dir: [(from.x - b.x) / l, 0, (from.z - b.z) / l] }); v.q *= 0.95; } }
/** Everybody a swing passes: in reach, in the arc, not a friend. */
export function inArc(by, dx, dy, dz, reach, arc) { const out = []; for (const b of S.bodies) { if (b === by || b.dead || b.ghost || (b.team === by.team && b.kind !== "thing") || (b.neutral && by.kind === "foe")) continue; const x = b.x - by.x, z = b.z - by.z, y = b.y + b.h * 0.5 - by.y - by.h * 0.55, d = Math.hypot(x, z); if (d - b.r > reach || Math.abs(y - dy * d) > b.h * 0.5 + 1.3) continue; const a = d < b.r + 0.5 ? 0 : Math.acos(clamp((x * dx + z * dz) / (d * Math.hypot(dx, dz) || 1), -1, 1)); if (a < arc / 2 + b.r / Math.max(d, 0.5) * 0.6) out.push(b); } return out; }
