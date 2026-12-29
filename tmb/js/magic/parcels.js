/* parcels.js — what is made is real: magic as bodies in the world (MAGIC.md, sections 4 and 7).
 *
 * compile.js turned a drawing into nodes of plain physics. This runs them. A parcel is so much of a
 * substance in a form: it has mass, falls by its density, is stopped by walls and by the ground, meets
 * people, beasts, trees and other parcels, and does to each of them what its substance does — by
 * touch(), the same function a campfire uses. Nothing in here asks which spell it is.
 *
 * Pure of drawing: magicfx.js looks at `parcels` and paints them, and tools/validate.js runs the lot
 * in Node against a flat world. */

import { S, emit, on } from "../state.js";
import { subOf, GRAVITY, MAX_SPEED, leftOf, TOLL, INDOORS } from "./compile.js";
import { substance, blend } from "./substance.js";
import { touch, infuse, leave, storedIn, against, WORN } from "./react.js";
import { newTrace, box, prism, makeBrush } from "../world/brush.js";
import * as fields from "./fields.js"; import * as nature from "./nature.js"; import * as shapes from "./shapes.js"; import * as aloft from "./aloft.js"; import { shapeOf, touches } from "./outline.js";
import { clamp } from "../util.js";

export const parcels = [];
let W = null, nextId = 1;
const TR = newTrace(), LIMIT = 90, SHARE = 40; // so many things in the world at once, and so many of them one caster's: nobody fills it and leaves the rest without
/** W: { trace, height(x,z), add(brush), remove(brush), water?(x,z), clime?(x,z), leans?(mix) } */
export function setWorld(w) { W = w; fields.setWorld(w); nature.setWorld(w); shapes.setWorld(w); aloft.setWorld(w); }
export function clear() { for (const p of parcels) if (p.brushes) for (const b of p.brushes) W.remove(b); parcels.length = 0; due.length = 0; }

/* ---------------------------------------------------------------
   Casting: from a node to parcels
   --------------------------------------------------------------- */
/**
 * Run a node.
 *   c: { by (body), x,y,z (where it begins), dx,dy,dz (aim), tx,ty,tz (the point aimed at),
 *        out, in (how far the caster's own nature carries it), slot (the vessel it is drawn on), echo }
 */
export function run(N, c) {
  if (N.reach && !c.reached) { c = Object.assign({}, c, { reached: true }); emit("reaches", c, N); } if (N.also && N.also.length) { const l = N.also; N = Object.assign({}, N, { also: null }); for (const k of l) run(k, c); }
  // a page's own Gather is done in the hand, before it is let go; a joined ring gathers where it opens
  const still = N.depth ? N.gather || 0 : 0; if ((N.wait || still) && !c.waited) { const w = { id: nextId++, state: "wait", t: N.wait + still, N, c: Object.assign({}, c, { waited: true }) }; parcels.push(w); if (still) emit("gathers", w, still); return; }
  if (c.waited) c = Object.assign({}, c, { waited: false }); // that was this ring's wait, and not the next one's
  let mix = N.mix, q = N.Q * N.power * (c.part || 1) * (N.vessel ? N.n : 1), s = subOf(N), left = null, fresh = N.held ? 0 : q;
  if (N.carry) {
    // law 8: what the last ring left is where this one begins. Nothing left, nothing to begin with
    left = c.left; if (!left || left.q < 0.3) { emit("fizzle", c.by, ""); return; } mix = left.mix; q = left.q * (N.vessel && !left.in ? 0.78 : 1) * Math.min(1, N.power); s = substance(mix, left.warm); fresh = 0; N = fitted(N, mix, q / (N.vessel ? 1 : N.n), s);
  } else if (c.part && c.part < 1) N = fitted(N, mix, N.Q * c.part, s);
  if (N.release) {
    // law 5: the door opens. What is stored goes out, less a tenth. Drawn into a vessel, it goes no further than the next room
    const from = c.by, got = opened(N, c); if (!got) { if (N.bare) { emit("fizzle", from, "Nothing is stored inside."); return; } }
    else { mix = N.bare ? got.mix : blend(N.mix, q, got.mix, got.q); fresh = N.bare ? 0 : q; q = (N.bare ? got.q : q + got.q) / (N.vessel ? 1 : N.n); s = substance(mix);
      // it was drawn without knowing what would come out: the same push, on whatever that weighs, in whatever room it needs
      if (!N.vessel) N = fitted(N, mix, q, s); }
  }
  if (N.cross && (N.vessel || N.absorb && drinks(N)) && carry(N, c, s, (M, d) => run(M, Object.assign({}, d, { waited: true })))) return;
  if (N.absorb && drinks(N)) { const v = drink(N, c); if (!v) emit("fizzle", c.by, "There is nothing here to take in."); else keepFor(v, N, c); for (const k of N.kids) if (atOnce(k)) run(k, c); return; }
  // Take was billed at two fifths. The first ring is asked beforehand whether there is anything; one that opens over there finds out when it gets there
  if (N.take) { if (N.depth && !canTake(N, c)) q *= 0.4; else takeFrom(s, N.reach && N.where === "aim" ? Object.assign({}, c, { x: c.tx, y: c.ty, z: c.tz }) : c); }
  if (N.vessel) { keepFor(shut(N, mix, q, s, c, fresh), N, c); for (const k of N.kids) if (atOnce(k)) run(k, c); return; }

  const send = (N, c) => sends(N, s, mix, q, left, c); if (!carry(N, c, s, send)) send(N, c);
}
/* It is made, and it is where it is to be: now however many of it there are. */
function sends(N, s, mix, q, left, c) {
  const n = N.n, copies = N.around && n < 6 && N.form !== "dome" && N.form !== "mist" ? Math.max(6, n) : n, share = q * n / copies;
  /* One after another (Each): what there is was settled above, and only the going waits. The first goes now. */
  if (N.each && copies > 1) { for (let i = 1; i < copies; i++) parcels.push({ id: nextId++, state: "wait", t: i * N.each, N, c, by: c.by, go: () => { if (c.by && c.by.dead && !c.fixed) return; loose(N, s, mix, left, share, copies, i, turned(c)); } }); loose(N, s, mix, left, share, copies, 0, c); return; }
  for (let i = 0; i < copies; i++) loose(N, s, mix, left, share, copies, i, c);
}
/* Law 9. What was made here and is wanted there has to go there, by the way there is, at the pace a thing goes; and what is in the way is in the way. Nobody carries anything who reached there first: that is what reaching is for. */
const CARRY = 34;
function carry(N, c, s, then) {
  if (!N.cross || N.vessel && !c.target) return false; const a = [c.x, c.y, c.z], b = N.where === "aim" ? [c.tx, c.ty + N.height, c.tz] : [c.x, c.y + N.height, c.z], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (l < 1.5) return false; let e = b, M = Object.assign({}, N, { cross: false }), d = c;
  if (!N.vessel) { W.trace(...a, ...b, 0.1, 0.1, 0.1, TR); if (Math.hypot(TR.x - b[0], TR.y - b[1], TR.z - b[2]) > 1.2) { const k = 0.3 / l; e = [TR.x - (b[0] - a[0]) * k, TR.y - (b[1] - a[1]) * k, TR.z - (b[2] - a[2]) * k]; M = Object.assign(M, { height: 0 }); d = Object.assign({}, c, { tx: e[0], ty: e[1], tz: e[2] }, N.where === "aim" ? null : { x: e[0], y: e[1], z: e[2] }); } }
  const t = Math.max(0.1, Math.hypot(e[0] - a[0], e[1] - a[1], e[2] - a[2]) / CARRY), p = { id: nextId++, state: "wait", t, secs: t, way: [a, e], s, r: Math.min(0.6, 0.16 + 0.05 * Math.cbrt(N.Q)), N, c, by: c.by, go: () => then(M, d) }; parcels.push(p); emit("carried", p); return true;
}
/* Where whoever is still sending is looking by now, and where their hand is. Your own aim is known; a friend's is only which way they face, as it is for a breath (shapes.js). What opened over there is where it is. */
function turned(c) {
  const b = c.by; if (c.fixed || !b) return c; const o = Object.assign({}, c), a = b === S.me ? S.aim : null; o.x = b.x; o.y = b.y + (b.h || 1.8) * 0.72; o.z = b.z;
  if (a && Number.isFinite(a.x)) { const x = a.x - o.x, y = a.y - o.y, z = a.z - o.z, l = Math.hypot(x, y, z) || 1; Object.assign(o, { dx: x / l, dy: y / l, dz: z / l, tx: a.x, ty: a.y, tz: a.z, target: a.body }); }
  else if (b.face != null) { const h = Math.hypot(c.dx, c.dz), f = b.face, l = Math.hypot(c.tx - c.x, c.tz - c.z); o.dx = -Math.sin(f) * h; o.dz = -Math.cos(f) * h; o.tx = o.x - Math.sin(f) * l; o.tz = o.z - Math.cos(f) * l; }
  return o;
}
/* One of them, the i-th of so many. */
function loose(N, s, mix, left, share, copies, i, c) {
  const flat = Math.hypot(c.dx, c.dz) || 1e-6, fx = c.dx / flat, fz = c.dz / flat, rx = -fz, rz = fx, n = N.n;
  let ox = c.x, oy = c.y, oz = c.z, dx, dy, dz;
  if (N.around) { const a = i / copies * Math.PI * 2; dx = fx * Math.cos(a) + rx * Math.sin(a); dz = fz * Math.cos(a) + rz * Math.sin(a); dy = 0.06; }
  else {
    const [side, ahead] = N.aim;
    dx = c.dx * ahead + rx * side; dy = c.dy * Math.abs(ahead); dz = c.dz * ahead + rz * side;
    if (ahead < 0) { dx = fx * ahead + rx * side; dz = fz * ahead + rz * side; dy = 0; }
    if (copies > 1 && !N.each /* one behind another goes down one line */) { const a = (i - (copies - 1) / 2) * 0.15, cs = Math.cos(a), sn = Math.sin(a), x = dx; dx = x * cs - dz * sn; dz = x * sn + dz * cs; }
  }
  if (i === 0 && N.speed && N.where === "hand" && !N.around && !c.fixed && c.by.shove && !c.cosmetic) recoil(c.by, N, s, dx, dy, dz);
  if (left && !N.speed && !N.hold && left.v) { dx = left.v[0]; dy = left.v[1]; dz = left.v[2]; } // nobody threw it again: it goes on as it was going
  if (c.lean) { const a = c.lean * 0.45 * (0.6 + 0.8 * Math.random()), cs = Math.cos(a), sn = Math.sin(a), x = dx; dx = x * cs - dz * sn; dz = x * sn + dz * cs; }
  if (N.where === "aim") {
    ox = c.tx; oy = c.ty; oz = c.tz;
    if (copies > 1) { const a = i * 2.4, r = i ? 1.2 + N.size * 3 * Math.sqrt(i / copies) : 0; ox += Math.cos(a) * r; oz += Math.sin(a) * r; }
    if (N.height && N.speed) { dx = (c.tx - ox) * 0.5; dy = -N.height; dz = (c.tz - oz) * 0.5; } // down, and leaning in by half: one metre down for each across sent whatever was not in the middle over the roofs
  } else if (N.around) { ox += dx * 0.9; oz += dz * 0.9; }
  else if (copies > 1 && !N.speed) { ox += rx * (i - (copies - 1) / 2) * N.size * 2.4; oz += rz * (i - (copies - 1) / 2) * N.size * 2.4; }
  const p = spawn(N, s, mix, share, ox, oy + N.height, oz, dx, dy, dz, c, i / copies); if (!p) return; p.part = (c.part || 1) * n / copies; // six made for the price of one carry a sixth each of what comes after
  if (left) { p.warm = left.warm; if (!N.speed && !N.hold && left.v) { p.vx = left.v[0]; p.vy = left.v[1]; p.vz = left.v[2]; } }
}
/* A ring drawn without knowing how much there would be of it: the same push, on whatever that weighs, in whatever room it needs. */
function fitted(N, mix, q, s) { const k = clamp(Math.cbrt(q / Math.max(0.3, N.Q)), 0.4, 2.6), m = Math.max(0.05, q * s.dens); return Object.assign({}, N, { Q: q, power: 1, size: N.size * k, speed: N.speed ? clamp(N.speed * Math.sqrt(N.mass / m), 4, MAX_SPEED) : 0, mass: m, bare: false, mix, sub: null }); }

/* Law 2 has two ends: what you throw throws you, a little. Air, thrown behind, is how wings are pushed along. */
function recoil(b, N, s, dx, dy, dz) { const j = (N.mass * N.speed + s.push * N.Q * 46) * N.n * 0.75 / (b.mass || 70); if (j < 0.4) return; const k = Math.min(16, j) / (Math.hypot(dx, dy, dz) || 1); b.shove(-dx * k, b.onGround ? 0 : -dy * k, -dz * k, true); }
function shut(N, mix, q, s, c, fresh) {
  const T = N.where === "aim" && c.target && !c.target.dead ? c.target : null, into = c.host || (T && (T.team === c.by.team || T.kind === "thing" || c.struck) ? T : c.by); if (T && into === c.by && T.kind === "foe") { emit("fizzle", c.by, "It will not let you in from here. Strike it."); return null; } if (into.remote) return null; // a friend's rooms are the friend's to fill: net.js brings word of what is in them
  // on a blade, the vessel is the blade; on skin or in the air, it is you, or whoever you are looking at if they are yours
  let who = c.by, slot = c.slot === "weapon" ? "weapon" : WORN[c.slot] ? c.slot : c.slot && c.slot !== "skin" && c.slot !== "air" ? "armour" : "body";
  if (into !== c.by) { who = into; if (!N.to) slot = "body"; if (into.kind === "foe") { q *= 0.7; fresh *= 0.7; } } // a door that is somebody else's costs what taking in costs
  const has = (k) => who.kind === "player" && who.fits && who.fits[k]; if (N.to) slot = N.to === "weapon" ? (has("weapon") ? "weapon" : has("hands") ? "hands" : "body") : N.to === "cloak" ? (has("cloak") ? "cloak" : has("chest") ? "chest" : "body") : has(N.to) ? N.to : "body"; // nothing worn there: it stays in you
  // your nature carries what you pour, and not what was already in the world: it was multiplied at every door once, and two swords and an hour made a sun
  const k = 1 + ((c.in || 1) - 1) * clamp(fresh / Math.max(0.01, q), 0, 1), room = infuse(who, mix, q, N.life, slot, k);
  if (slot === "body" && s.mend > 0.1 && who.heal && !who.hollow) who.heal(s.mend * fresh * 0.9 * (c.in || 1), c.by);
  if (slot === "body" && s.wet > 0.3) who.st.burn = 0;
  return room;
}

/* ---------------------------------------------------------------
   Law 8 indoors: a room is a parcel that is nowhere in particular, and what hangs on it asks the same questions
   --------------------------------------------------------------- */
/* A joined ring with a sigil and nothing to ask goes in *with* it, as it always did. The rest wait for the room. */
const atOnce = (k) => !k.when && !k.carry && !k.within;
function keepFor(v, N, c) { const l = N.kids.filter((k) => !atOnce(k)); if (!v || !l.length) return; const who = S.bodies.find((b) => b.virt && b.virt.includes(v)); if (v.after && who && ours(who, v)) due.push([who, { after: v.after, c: v.c, slot: v.slot, mix: v.mix, q: 0 }, "written over"]); v.after = l; v.asked = null; v.age = 0; v.c = { by: c.by, out: c.out, in: c.in, slot: c.slot }; }
/* What a ring with no sigil comes to, once it is known how much there is: a node like any other, which any machine can run without having seen the room. */
function weighed(k, left) { const q = left.q; return Object.assign(fitted(k, left.mix, q / (k.vessel ? 1 : k.n), substance(left.mix)), { n: k.vessel ? 1 : k.n, carry: false, held: true, total: q, power: Math.min(1, k.power) }); }
/* Where on a body a room is, for whatever comes out of it. */
const HIGH = { head: 0.95, chest: 0.65, hands: 0.55, feet: 0.05, cloak: 0.7, weapon: 0.6 };
function unfold(b, v, k, left, who) {
  const f = b.face || 0, y = b.y + (b.h || 1.8) * (HIGH[v.slot] || 0.6), at = who && !k.around ? [who.x, who.y + (who.h || 1.6) * 0.5, who.z] : [b.x - Math.sin(f) * 0.5, y, b.z - Math.cos(f) * 0.5], l = who ? Math.hypot(who.x - b.x, who.z - b.z) || 1 : 1, down = !who && v.slot === "feet", dx = down ? 0 : who ? (who.x - b.x) / l : -Math.sin(f), dz = down ? 0 : who ? (who.z - b.z) / l : -Math.cos(f); // boots are under you, and what leaves them goes down
  emit("unfolds", { x: at[0], y: at[1], z: at[2], r: 0.45, s: substance(v.mix) }, k); if (b === S.me && k.vessel && k.to) emit("say", "The " + substance(v.mix).name + " goes to your " + ({ head: "head", feet: "feet", weapon: "blade", cloak: "back" })[k.to] + "."); const K = left ? weighed(k, left) : k, by = b.kind !== "player" && v.c.by && !v.c.by.dead ? v.c.by : b, c = { by, x: at[0], y: at[1], z: at[2], dx, dy: down ? -1 : 0.05, dz, tx: at[0], ty: who ? who.y : b.y, tz: at[2], target: who || null, out: v.c.out, in: v.c.in, slot: v.slot === "body" ? "skin" : v.slot, fixed: !!who && !k.around || by !== b, host: k.vessel && by !== b ? b : null };
  run(K, c); emit("unfolded", b, K, c); // net.js sends it on: a room is opened once, by whoever it is in, and everybody runs what comes out
}
/** "left": time ran out, and what waited takes it up; or something else had it, and only what was shut within gets out. */
const due = [];
on("left", (b, v, how) => { if (ours(b, v)) due.push([b, v, how]); else v.after = null; });
/* Whose rooms these are to open: a friend's are opened by the friend's machine and a host's creature by the host's, and everybody else hears of it (net.js). */
const ours = (b, v) => { const by = v && v.c && v.c.by; if (b.kind === "player" || b === S.me) return !b.remote; if (by && by.kind === "player") return !by.remote; return !(S.net.role === "guest" && b.kind === "foe" && !b.mine); }; // what somebody put in a thing, or in an enemy, is theirs to open
/* A blow is not over when it is asked about, nor is a list while it is being gone through. What has happened to a room is put by, and seen to all at once, at the top of the next step. */
function seeTo() {
  for (const [b, v, how, who] of due.splice(0, 60)) {
    if (b.ghost && how !== "died") continue; if (how === "strike" || how === "hurt") { if (!b.dead && v.after && b.virt.includes(v)) for (const k of v.after.slice()) if (k.when === how && !(v.asked && v.asked.has(k)) && b.virt.includes(v)) reply(b, v, k, who); continue; }
    const l = v.after || []; v.after = null; for (const k of l) if (k.within && !k.carry || !k.when && (how === "time" || how === "died" && b.kind !== "player")) unfold(b, v, k, k.carry ? { mix: v.mix, q: v.q * INDOORS * TOLL * k.share, warm: 0, v: null, in: true } : null);
  }
}
/* Whoever dies lets go of what was shut within. */
on("died", (b) => { for (const v of b.virt || []) if (ours(b, v)) { if (v.after) due.push([b, v, "died"]); else if (b.kind === "thing" && v.q > 1) spawnCloud(v.mix, b.x, b.y + (b.h || 1) * 0.5, b.z, v.q * 0.6, { by: v.c && v.c.by || b }, 3); } }); // break the wall, and what was behind it is out
/* Nobody took it up: it goes out through the skin, and is the air's (section 17). */
on("faded", (b, v, how) => { if (how === "time" && !v.after && v.slot !== "armour" && W) aloft.vent(b, substance(v.mix), v.q * INDOORS); });
function reply(b, v, k, who, share) {
  if (!share) (v.asked = v.asked || new Set()).add(k); if (!k.carry) return unfold(b, v, k, null, who);
  const q = v.q * (share || 1); if (share) v.q -= q; else { v.after = v.after.filter((o) => o !== k); leave(b, v, "taken"); } unfold(b, v, k, { mix: v.mix, q: q * TOLL, warm: 0, v: null, in: true }, who);
}
/** Whoever holds it has struck somebody, or been struck. */
export function askRooms(b, what, who) { if (!b || !b.virt || !b.virt.length) return; for (const v of b.virt) if (v.after && ours(b, v) && !(what === "strike" && !["weapon", "hands", "body"].includes(v.slot)) && !(what === "hurt" && v.slot === "weapon")) due.push([b, v, what, who]); }
function watchRooms(dt) {
  seeTo(); for (const b of S.bodies) { if (b.dead || !b.virt || !b.virt.length) continue; for (const v of b.virt.slice()) { if (!v.after || !ours(b, v)) continue; v.age += dt; for (const k of v.after.slice()) {
    if (!k.when || !b.virt.includes(v) || !v.after) continue; if (k.when === "pulse") { const a = v.beat && v.beat.get(k) || { n: 0, t: k.every }; a.t -= dt; (v.beat = v.beat || new Map()).set(k, a); if (a.t <= 0 && a.n < k.times) { a.t += k.every; a.n++; reply(b, v, k, null, 1 / (k.times - a.n + 2)); } continue; }
    if (v.asked && v.asked.has(k)) continue; if (k.when === "brink") { if (v.q < v.q0 * 0.25 || v.t < v.full * 0.15) reply(b, v, k); } else if (k.when === "swing") { if (b.vy > 1) v.rose = true; if (v.rose && b.vy < 0 && !b.onGround) reply(b, v, k); } else if (k.when === "touch") { const mine = b.kind !== "player" && v.c.by ? v.c.by.team : b.team, o = S.bodies.find((q) => q !== b && !q.dead && !q.ghost && !q.neutral && q.team !== mine && q.kind !== "thing" && Math.hypot(q.x - b.x, q.z - b.z) < 2.6 + (q.r || 0.4) && Math.abs(q.y - b.y) < 2.5); if (o) reply(b, v, k, o); }
  } } }
}

/* ---------------------------------------------------------------
   The door, both ways (MAGIC.md, section 12)
   --------------------------------------------------------------- */
const slotOf = (c) => (c.slot === "weapon" || WORN[c.slot] ? c.slot : "body");
/**
 * Release. Which rooms open: the thing the page is drawn on, then the blade, then the body; or, where there is a sigil, the first
 * that holds any of that element. With Vessel it pours from room to room, so it never starts in the one it is pouring into.
 * The sign's size is how far the door opens: under full, a share comes out and the rest stays; half as big again, every room at once.
 */
function opened(N, c) {
  const b = c.by, own = slotOf(c), rank = (v) => (v.slot === own && own !== "body" ? 0 : v.slot === "weapon" ? 1 : v.slot === "body" ? 2 : 3), w = typeof N.release === "number" ? N.release : 1;
  let l = (b.virt || []).filter((v) => v.slot !== "armour" && !(N.vessel && v.slot === own)); if (!N.bare) { const has = l.filter((v) => Object.keys(N.mix).some((k) => N.mix[k] * v.mix[k] > 0.02)); if (has.length) l = has; }
  l.sort((x, y) => rank(x) - rank(y)); if (!l.length) return null; if (w < 1.5) l.length = 1;
  let mix = null, q = 0; const part = Math.min(1, w); for (const v of l) { const fresh = 0.6 + 0.4 * clamp(v.t / v.full, 0.25, 1), out = v.q * part * fresh * 0.9; mix = mix ? blend(mix, q, v.mix, out) : v.mix; q += out; v.q *= 1 - part; if (part > 0.95) leave(b, v, "opened"); }
  emit("opened", b, substance(mix), q, l.length); return { mix, q };
}
/** Absorb with nothing standing up to be struck is a mouth. */
const drinks = (N) => !N.speed && (N.form === "orb" || N.form === "mist");
/**
 * Absorb, from the world: loose magic hanging or flying near, what struck you a moment ago, burning ground, puddles, the rain. It goes in
 * less three tenths, into what the page is drawn on. The ring's size is how much it can swallow, the sign's how far it reaches;
 * a sigil makes it particular.
 */
function drink(N, c) {
  const b = c.by, at = N.where === "aim" ? [c.tx, c.ty, c.tz] : [b.x, b.y + 1, b.z], R = 3 + 2.5 * (typeof N.absorb === "number" ? N.absorb : 1), likes = (m) => N.bare || Object.keys(N.mix).some((k) => N.mix[k] * m[k] > 0.05); let room = N.total * (N.bare ? 5 : 2.5), mix = null, q = 0;
  const take = (m, n) => { n = Math.min(n, room); if (n < 0.2) return 0; mix = mix ? blend(mix, q, m, n) : m; q += n; room -= n; return n; };
  if (b.felt && S.time - b.felt.at < 0.6 && likes(b.felt.mix)) { take(b.felt.mix, b.felt.q); b.felt = null; }
  for (const p of parcels) { if (p.state !== "live" || p.brushes || p.form === "dome" || !likes(p.s.mix) || Math.hypot(p.x - at[0], p.y - at[1], p.z - at[2]) > R + p.r) continue; const n = take(p.s.mix, p.q); if (!n) continue; p.q -= n; emit("drawnIn", b, p.s, p.x, p.y, p.z); if (p.q < 0.5) lost(p); }
  const F = { f: 1, w: 0, a: 0, e: 0, l: 0, d: 0 }, A = { f: 0, w: 1, a: 0, e: 0, l: 0, d: 0 };
  if (likes(F)) { const n = fields.burningNear(at[0], at[2], R); if (n && take(F, n * 2.2)) { fields.snuff(at[0], at[2], R); emit("drawnIn", b, substance(F), at[0], at[1], at[2]); } for (const t of S.things) if (!t.dead && t.st && t.st.burn > 0 && Math.hypot(t.x - at[0], t.z - at[2]) < R && take(F, 6)) { t.st.burn = 0; t.st.T = 20; emit("drawnIn", b, substance(F), t.x, t.y + 0.5, t.z); } if (b.st.burn > 0 && take(F, 5)) b.st.burn = 0; }
  if (likes(A) && !(q > 0 && N.bare)) { if (S.weather && S.weather.rain > 0.2 || fields.waterNear(at[0], at[2], R)) { if (take(A, 12)) { fields.drain(at[0], at[2], R); emit("drawnIn", b, substance(A), at[0], at[1] - 0.8, at[2]); } } }
  if (q < 0.5) return false; const v = infuse(b, mix, q * 0.7, Math.max(12, N.life), slotOf(c)); emit("swallowed", { x: b.x, y: b.y, z: b.z }, { s: substance(mix) }); return v;
}

/* Law 6: use what is lying near. The boulder nearest the caster goes into the spell, and is gone. */
function takeFrom(s, c) {
  if (s.charge > 0.4) { aloft.tap(); return; }
  if (s.wet > 0.4 || s.frozen) { fields.drain(c.x, c.z, 9); return; }
  if (s.heat > 0.3 && !s.molten) { let t = null, d = 9; for (const q of S.things) { const e = Math.hypot(q.x - c.x, q.z - c.z); if (!q.dead && q.st && q.st.burn > 0 && e < d) { d = e; t = q; } } if (t) { t.st.burn = 0; t.st.T = 20; } else fields.snuff(c.x, c.z, 9); return; }
  if (s.rigid > 0.4 || s.dens > 1.4) {
    let best = null, d = 9;
    for (const t of S.things) { if (t.dead || t.stuff !== "stone") continue; const e = Math.hypot(t.x - c.x, t.z - c.z); if (e < d) { d = e; best = t; } }
    if (best) { emit("taken", best, c.by); best.gone && best.gone(); }
  }
}
/** Is there enough of this nearby to take? The page's Take sign needs it. */
export function canTake(N, b, at) {
  if (N.reach && N.where === "aim") b = at || { x: b.tx == null ? b.x : b.tx, z: b.tz == null ? b.z : b.tz }; // what you have reached, you may take from
  const s = subOf(N); if (s.charge > 0.4 && aloft.charged()) return true; // it is lying about overhead
  if (s.liquid > 0.4 || s.frozen) return fields.waterNear(b.x, b.z, 9) || (S.weather && S.weather.rain > 0.3) || nature.clime(b.x, b.z) < -2; // a lake, a puddle, the rain, the snow
  if (s.heat > 0.3 && !s.molten) return fields.hotNear(b.x, b.z, 9) || S.things.some((t) => !t.dead && (t.st.burn > 0 || t.fire) && Math.hypot(t.x - b.x, t.z - b.z) < 9);
  if (s.rigid > 0.4 || s.molten) return S.things.some((t) => !t.dead && t.stuff === "stone" && Math.hypot(t.x - b.x, t.z - b.z) < 9);
  return W.leans ? W.leans(N.mix) : true; // air, light and dark lie about too, but only where they do: a height, noon, the night
}

function spawn(N, s, mix, q, x, y, z, dx, dy, dz, c, phase) {
  { let mine = 0, old = null; for (const p of parcels) if (p.state === "live" && p.by === c.by) { mine++; if (!old && (p.hold || p.form === "mist")) old = p; } if (mine >= SHARE) { if (!old) return null; lost(old, true); } } if (parcels.length > LIMIT) return null;
  const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
  const p = {
    id: nextId++, state: "live", N, s, mix, q, q0: q, by: c.by, team: c.by.team, out: c.out || 1, c, form: N.form,
    x, y, z, px: x, py: y, pz: z, vx: dx * N.speed, vy: dy * N.speed, vz: dz * N.speed, dx, dy, dz,
    r: N.size, m: Math.max(0.2, q * s.dens), age: 0, life: N.life, hits: new Map(), tick: 0, phase: phase || 0,
    late: 0, tied: null, asked: null, part: 1, rose: false, yaw: Math.atan2(-c.dx, -c.dz), warm: 0, hold: N.hold && (!N.speed || !!shapes.OWN[N.form]), brushes: null, trail: null, tr: 0
  };
  if (N.from) { p.s = s = substance(N.from); p.mix = N.from; p.m = Math.max(0.2, q * s.dens); p.late = N.speed || !N.hold ? 0.14 + 0.2 * N.late : N.life * clamp(0.22 * N.late, 0.1, 0.8); }
  if (N.tie) { for (let i = parcels.length - 1; i >= 0; i--) { const o = parcels[i]; if (o.state === "live" && o.N.tie && o.by === c.by && Math.hypot(o.x - x, o.z - z) < 30) { p.tied = o; break; } } }
  // charge does not fall, it jumps
  if (!N.speed && !N.hold && N.height) { if (s.charge > 0.4) p.vy = -MAX_SPEED; else { p.vy = -2; p.r *= 1; } }
  if (N.form === "serpent") p.trail = [[x, y, z]];
  const g = W.height(x, z);
  if (N.where === "aim" && !N.height && (p.hold || !N.speed) && N.form !== "mist") p.y = Math.max(p.y, g + (N.form === "wall" || N.form === "pillar" || N.form === "dome" ? 0 : p.r + 0.7));
  if (N.form === "wall" || N.form === "pillar") { p.y = Math.max(g, N.where === "aim" ? c.ty : g); if (N.where !== "aim" && !N.around) { p.x += -Math.sin(p.yaw) * 2.4; p.z += -Math.cos(p.yaw) * 2.4; p.y = W.height(p.x, p.z); } if (N.speed && s.rigid >= 0.32) p.y += p.r * 0.5 + 0.3; /* thrown, it stands where it comes down */ else raise(p); }
  if (N.form === "dome") { p.y = N.where === "aim" ? c.ty : c.by.y; p.follow = N.where !== "aim" ? c.by : null; p.guard = q * (4 + s.rigid * 8) * p.out; }
  if (N.form === "mist" && N.hold && N.where !== "aim") p.follow = null;
  parcels.push(p);
  emit("born", p);
  return p;
}

/* Stone, ice and crystal that stand up are things you walk into, and onto. */
export function raise(p) {
  if (p.s.rigid < 0.32) return;
  const r = p.r, y = p.y - 0.6, F = shapeOf(p.N), way = { kind: "stone", magic: p.id };
  const cs = Math.cos(p.yaw), sn = Math.sin(p.yaw), P = (u, v) => [p.x + u * cs + v * sn, p.z - u * sn + v * cs], h = pillarHeight(p);
  const lift = (on_) => { for (const b of S.bodies) if (!b.fixed && !b.dead && b.y < p.y + h && b.y > p.y - 2 && on_(b)) { b.y = p.y + h + 0.05; b.vy = Math.max(b.vy || 0, 5); } };
  if (F) {
    /* as it was drawn: its squares, or its line, stood up or raised (outline.js) */
    const k = r * F.k, foot = F.R.y0 + F.R.ny * F.R.cell, quads = F.fence ? F.R.segs.map(([a, b, c, d]) => { const l = Math.hypot(c - a, d - b) || 1, e = F.R.half, x = (c - a) / l * e, z = (d - b) / l * e; return [[a - x - z, b - z + x], [c + x - z, d + z + x], [c + x + z, d + z - x], [a - x + z, b - z - x]]; }) : F.R.boxes.map(([a, b, c, d]) => [[a, b], [c, b], [c, d], [a, d]]);
    if (p.form === "wall") p.brushes = quads.map((q) => { const V = []; for (const d of [-0.32, 0.32]) for (const [u, v] of q) { const [x, z] = P(u * k, d); V.push([x, v >= foot - 0.09 ? y : p.y + (foot - v) * k, z]); } return makeBrush(V, [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], way); });
    else { lift((b) => { const [u, v] = local(p, b); return touches(F.R, u / k, v / k, (b.r || 0.4) / k); }); p.brushes = quads.map((q) => prism(q.map(([u, v]) => P(u * k, v * k)), "y", y, p.y + h, way)); }
  } else if (p.form === "wall") p.brushes = [prism([P(-r, -0.32), P(r, -0.32), P(r, 0.32), P(-r, 0.32)], "y", y, y + 0.6 + r * 1.15, way)];
  else { lift((b) => Math.hypot(b.x - p.x, b.z - p.z) < r + 0.4); p.brushes = [box(p.x - r * 0.8, y, p.z - r * 0.8, p.x + r * 0.8, p.y + h, p.z + r * 0.8, way)]; }
  for (const b of p.brushes) W.add(b);
}
/** Where somebody is, by a thing's own right and back: a page's x and y, if the page lay on the ground with its top the way it was cast. */
const local = (p, b) => { const dx = b.x - p.x, dz = b.z - p.z, cs = Math.cos(p.yaw), sn = Math.sin(p.yaw); return [dx * cs - dz * sn, dx * sn + dz * cs]; };
export const pillarHeight = (p) => { const F = p.N.fig && shapeOf(p.N), h = F ? F.high : 3.2; return p.r * h * (p.s.rigid > 0.32 ? 1 : 9 / 3.2); };

/* ---------------------------------------------------------------
   Time passing
   --------------------------------------------------------------- */
export function update(dt) {
  fields.update(dt); aloft.update(dt); watchRooms(dt);
  for (let i = 0; i < parcels.length; i++) {
    const p = parcels[i];
    if (p.state === "wait") { p.t -= dt; if (p.t <= 0) { p.state = "gone"; if (p.go) p.go(); else { follow(p.c); run(p.N, p.c); } } continue; }
    if (p.state === "trap") { trap(p, dt); continue; }
    if (p.state !== "live") continue;
    step(p, dt); if (p.state === "live") { nature.weather(p, dt); aloft.breathe(p, dt); } if (p.state === "live" && p.N.kids.length) watch(p, dt);
  }
  for (let i = 0; i < parcels.length; i++) { const a = parcels[i]; for (let j = i + 1; j < parcels.length && a.state === "live"; j++) if (parcels[j].state === "live") meet(a, parcels[j], dt); }
  for (let i = parcels.length - 1; i >= 0; i--) if (parcels[i].state === "gone") parcels.splice(i, 1);
}
/** A delayed ring begins where its caster is now, not where they were. */
function follow(c) { if (c.by && !c.fixed) { c.x = c.by.x; c.y = c.by.y + (c.by.h || 1.8) * 0.72; c.z = c.by.z; } }

/** Lay a page that waits for something to come near. */
export function lay(N, c, keep) {
  if (N.reach && !c.reached) { c = Object.assign({}, c, { reached: true }); emit("reaches", c, N); } if (carry(N, c, subOf(N), (M, d) => lay(M, d, keep))) return null;
  const x = N.where === "aim" ? c.tx : c.x + c.dx * 1.2, z = N.where === "aim" ? c.tz : c.z + c.dz * 1.2, y = N.where === "aim" ? c.ty : W.height(x, z);
  const mine = parcels.filter((p) => p.state === "trap" && p.by === c.by);
  if (mine.length >= 4) mine[0].state = "gone";
  const p = { id: nextId++, state: "trap", N, s: subOf(N), c, by: c.by, team: c.by.team, x, y: y + 0.05, z, r: 0.8 + N.size, age: 0, life: keep || 180 };
  parcels.push(p); emit("laid", p);
  return p;
}
function trap(p, dt) {
  p.age += dt;
  if (p.age > p.life) { p.state = "gone"; return; }
  if (p.age < 0.8) return;
  for (const b of S.bodies) {
    if (b.dead || b.team === p.team || b.kind === "thing" || Math.hypot(b.x - p.x, b.z - p.z) > p.r + 1.2 || Math.abs(b.y - p.y) > 2.5) continue;
    p.state = "gone";
    const N = Object.assign({}, p.N, { when: null, where: "hand", life: p.N.burst ? 0.05 : p.N.life });
    run(N, Object.assign({}, p.c, { x: p.x, y: p.y + 0.4, z: p.z, tx: p.x, ty: p.y, tz: p.z, fixed: true, waited: true }));
    return;
  }
}

function step(p, dt) {
  const N = p.N, s = p.s;
  if (p.late && p.age >= p.late) { p.late = 0; p.mix = N.mix; nature.settle(p); }
  if (p.tied) strand(p, dt);
  p.age += dt; p.px = p.x; p.py = p.y; p.pz = p.z;
  if (p.follow) { p.x = p.follow.x; p.y = p.follow.y; p.z = p.follow.z; }
  /* motion */
  const own = !N.path && !N.orbit && shapes.OWN[p.form]; if (own) { own(p, dt); if (p.state === "live" && (p.age > p.life || p.q < 0.3)) end(p); return; }
  if (N.path) along(p, dt);
  else if (N.orbit) {
    const c = N.where === "aim" ? p.c : null, a = p.phase * Math.PI * 2 + p.age * (2.2 + N.orbit), R = 1.1 + p.r + N.orbit * 0.5;
    const cx = c ? c.tx : p.by.x, cz = c ? c.tz : p.by.z, cy = c ? c.ty + 1 : p.by.y + 1.35 + Math.sin(p.age * 1.7 + p.phase * 6) * 0.2;
    p.x = cx + Math.cos(a) * R; p.z = cz + Math.sin(a) * R; p.y = cy;
    if (p.by.dead) return end(p);
  } else if (!p.hold) {
    if (N.seek) seek(p, dt);
    // a thing falls by how heavy it is for its size; what holds its form well holds its line a little too
    const heavy = clamp(s.dens * 1.1, 0.02, 1) - s.lift, flat = N.speed ? 0.75 : 1;
    p.vy -= GRAVITY * heavy * flat * dt * (N.seek ? 0.3 : 1);
    if (N.form === "mist" || s.dens < 0.15) { const d = Math.exp(-dt * (N.form === "mist" ? 2.4 : 0.25)); p.vx *= d; p.vz *= d; p.vy *= d; }
    move(p, dt);
    if (p.state !== "live") return;
  }
  if (p.trail) { const t = p.trail[0]; if (Math.hypot(p.x - t[0], p.y - t[1], p.z - t[2]) > 0.28 * Math.max(1, p.r * 1.8)) { p.trail.unshift([p.x, p.y, p.z]); if (p.trail.length > 26) p.trail.pop(); } }
  /* people */
  p.tick -= dt;
  const slow = p.tick <= 0; if (slow) p.tick = 0.4;
  const lasting = p.hold || N.orbit || N.path || N.form === "mist" || N.form === "serpent" || p.follow;
  for (const b of S.bodies) {
    if (b.dead || b.ghost) continue;
    if (b === p.by && !lasting && p.age < 0.5) continue;
    if (s.pull > 0.05 || s.repel > 0.05) tug(p, b, dt);
    if (!near(p, b)) continue;
    if (N.form === "dome") { guard(p, b, dt); if (slow && b.team === p.team && s.mend > 0.05) touch(b, s, p.q * 0.12, { from: p.by, mult: p.out, mercy: true }); continue; }
    if (b === p.by && (N.orbit || N.speed || N.path /* sent off along a line, it has left your hand as surely as if it were thrown */ || (!N.mercy && !lasting))) continue;
    // the front of a thrown cloud strikes once, whole; after that you are only standing in it
    if (N.form === "mist" && N.speed && !p.hits.has(b)) { p.hits.set(b, 1); contact(p, b, 0.8); continue; }
    // and so does the head of whatever flies a path: then the rest of it goes by
    if (N.path && b.team !== p.team && !p.hits.has(b)) { p.hits.set(b, 1); contact(p, b, 0.6); continue; }
    if (b.team === p.team && b.kind !== "thing" && b !== p.by && !lasting && s.mend < 0.05) continue;
    if (lasting) { if (slow && !(p.brushes && b.y > p.y + 0.5)) contact(p, b, 0.16); if (p.state !== "live") return; }
    else if (!p.hits.has(b)) { p.hits.set(b, 1); if (!contact(p, b, 1)) return; }
  }
  /* the ground under it */
  if (slow && (N.form === "mist" || N.form === "pillar" || p.y - W.height(p.x, p.z) < p.r + 0.5)) seep(p, N.form === "mist" ? p.r * 0.8 : p.r, p.q * (lasting ? 0.12 : 0.3));
  if (p.age > p.life || p.q < 0.3) end(p);
}

function along(p, dt) {
  const P = p.N.path, reach = 9 + 9 * Math.min(2, p.N.size * 1.6) + p.N.speed * 0.2, len = p.life * 0.92, t = clamp(p.age / len, 0, 1) * (P.length - 1), i = Math.min(P.length - 2, Math.floor(t)), f = t - i;
  const u = (P[i][0] + (P[i + 1][0] - P[i][0]) * f) * reach, v = (P[i][1] + (P[i + 1][1] - P[i][1]) * f) * reach;
  const cs = Math.cos(p.yaw), sn = Math.sin(p.yaw), c = p.c, ox = p.N.where === "aim" ? c.tx : c.x, oz = p.N.where === "aim" ? c.tz : c.z, oy = p.N.where === "aim" ? c.ty + 1.4 : c.y;
  const nx = ox + u * cs - v * sn, nz = oz - u * sn - v * cs;
  const lift = clamp(v / reach, 0, 1) * Math.max(0, c.dy) * reach, g = W.height(nx, nz);
  p.vx = (nx - p.x) / dt; p.vz = (nz - p.z) / dt;
  const ny = Math.max(oy + lift + Math.sin(p.age * 3.1) * 0.5 * Math.min(1, p.r * 2), Math.max(g, 0) + p.r + 0.4);
  p.vy = (ny - p.y) / dt; p.x = nx; p.z = nz; p.y += (ny - p.y) * Math.min(1, dt * 6);
}
function seek(p, dt) {
  let best = null, d = 38;
  for (const b of S.bodies) { if (b.dead || b.ghost || b.kind === "thing" || b.team === p.team || b.neutral) continue; const e = Math.hypot(b.x - p.x, b.y + b.h * 0.5 - p.y, b.z - p.z), a = ((b.x - p.x) * p.dx + (b.z - p.z) * p.dz) / (e || 1); if (e < d && (a > -0.2 || p.age > 0.7) && !p.hits.has(b)) { d = e; best = b; } }
  if (!best) return;
  const sp = Math.max(8, Math.min(46, Math.hypot(p.vx, p.vy, p.vz))), dx = best.x - p.x, dy = best.y + best.h * 0.55 - p.y, dz = best.z - p.z, l = Math.hypot(dx, dy, dz) || 1, k = Math.min(1, dt * (2.5 + p.N.seek * 3.5));
  p.vx += (dx / l * sp - p.vx) * k; p.vy += (dy / l * sp - p.vy) * k; p.vz += (dz / l * sp - p.vz) * k;
}
function move(p, dt) {
  const nx = p.x + p.vx * dt, ny = p.y + p.vy * dt, nz = p.z + p.vz * dt, hr = Math.min(0.45, p.r * 0.5) * (p.form === "mist" ? 0.2 : 1);
  W.trace(p.x, p.y, p.z, nx, ny, nz, hr, hr, hr, TR);
  p.x = TR.x; p.y = TR.y; p.z = TR.z;
  if (TR.brush && TR.brush.magic) { const q = parcels.find((o) => o.id === TR.brush.magic); if (q && q !== p) { batter(q, p); if (q.state === "live") nature.warmBy(q, p.s, p.q); } }
  if (TR.fraction < 1 || TR.startsolid) {
    if (p.form === "mist") { p.vx *= 0.2; p.vz *= 0.2; p.vy = 0; p.hold = true; return; }
    land(p, TR.nx, TR.ny, TR.nz);
  } else if (p.form !== "mist" && under(p)) { emit("splash", p.x, p.z, p.r); land(p, 0, 1, 0); }
}
/* What Shatter leaves: small pieces of the same stuff, going the way it was going and somewhat to every side. */
function splinters(p) {
  const N = p.N, n = N.shatter, q = p.q * 0.8 / n, v = Math.max(14, Math.min(34, Math.hypot(p.vx, p.vy, p.vz) * 0.6)), back = p.y - W.height(p.x, p.z) < p.r + 0.6 ? 0.55 : 0.12, a0 = Math.atan2(p.vz || p.dz, p.vx || p.dx), c = Object.assign({}, p.c, { fixed: true, lean: 0 });
  const M = Object.assign({}, N, { n: 1, Q: q, mix: p.mix, from: null, late: 0, shatter: 0, kids: [], burst: 0, tie: 0, take: false, around: false, height: 0, where: "hand", hold: false, orbit: 0, path: null, form: N.form === "lance" || N.form === "figure" ? N.form : "orb", size: Math.max(0.1, N.size * Math.cbrt(0.8 / n)), speed: v, life: 1.6, sub: null });
  if (!["orb", "lance", "figure", "edge", "serpent"].includes(N.form)) M.size = Math.min(M.size, 0.3);
  for (let i = 0; i < n; i++) { const a = a0 + (i / n - 0.5 + 0.5 / n) * 4.4, o = spawn(M, p.s, p.mix, q, p.x, p.y + 0.15, p.z, Math.cos(a), back, Math.sin(a), c, 0); if (o) { o.warm = p.warm; o.hits = new Map(p.hits); o.team = p.team; o.by = p.by; o.out = p.out; } }
  emit("splintered", p);
}
/* The strand between two tied magics: whoever crosses it meets both, and heat and mana run along it until they agree. */
function strand(p, dt) {
  const o = p.tied; if (o.state !== "live" || Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z) > 34) { p.tied = null; return; }
  const k = Math.min(0.5, dt * 0.35), dq = (o.q - p.q) * k * 0.5, dw = ((o.warm || 0) - (p.warm || 0)) * k * 0.5; p.q += dq; o.q -= dq; p.warm += dw; o.warm = (o.warm || 0) - dw;
  p.pluck = (p.pluck || 0) - dt; if (p.pluck > 0) return; p.pluck = 0.4;
  const ex = o.x - p.x, ey = o.y - p.y, ez = o.z - p.z, L = ex * ex + ey * ey + ez * ez || 1;
  for (const b of S.bodies) {
    if (b.dead || b.ghost || b === p.by || (b.team === p.team && p.s.mend < 0.05 && b.kind !== "thing")) continue;
    const h = b.h || 1.8, t = clamp(((b.x - p.x) * ex + (b.y + h * 0.5 - p.y) * ey + (b.z - p.z) * ez) / L, 0, 1); if (Math.hypot(b.x - p.x - ex * t, b.z - p.z - ez * t) > (b.r || 0.4) + 0.25 || Math.abs(b.y + h * 0.5 - p.y - ey * t) > h * 0.5 + 0.4) continue;
    for (const u of [p, o]) touch(b, u.s, u.q * 0.16, { from: p.by, mult: p.out, mercy: p.N.mercy, magic: true }); emit("plucked", p, o, b);
  }
}
/** Below the skin of the water, wherever that stands: the sea at 0, a brook at its own height. */
function under(p) { const g = W.height(p.x, p.z), y = W.water ? W.water(p.x, p.z) : 0; return y != null && p.y < y + 0.05 && g < y - 0.1; }
function batter(wall, p) { wall.q -= p.q * 0.3; if (p.s.charge > 0.3) wall.q -= p.q * 0.2; if (wall.N.absorb && p.team !== wall.team) swallow(wall, p, p.q * 0.6); ask(wall, "hurt"); }
function land(p) {
  nature.plunge(p);
  fields.soak(p.x, p.z, Math.max(1.2, p.r * 1.6), p.s, p.q * 0.6, p.by, p.y);
  emit("landed", p);
  end(p, true);
}

const near = (p, b) => {
  const r = b.r || 0.4, h = b.h || 1.8;
  const F = p.N.fig && shapeOf(p.N);
  if (F) {
    const k = p.r * F.k; if (p.form === "figure") return flat(p, b, F, r, h); const [u, v] = local(p, b); if (Math.abs(u) > k * 1.2 + r) return false;
    if (p.form === "wall") { if (Math.abs(v) > 0.55 + r) return false; const foot = F.R.y0 + F.R.ny * F.R.cell; for (const t of [0.15, 0.5, 0.9]) if (touches(F.R, u / k, foot - (b.y + h * t - p.y) / k, (r + 0.1) / k)) return true; return false; }
    return touches(F.R, u / k, v / k, r / k) && (p.form === "pillar" ? b.y < p.y + pillarHeight(p) && b.y + h > p.y - 1 : Math.abs(clamp(p.y, b.y, b.y + h) - p.y) < Math.max(1.2, p.r * 0.9));
  }
  if (p.form === "wall") { const dx = b.x - p.x, dz = b.z - p.z, cs = Math.cos(p.yaw), sn = Math.sin(p.yaw), u = dx * cs - dz * sn, v = dx * sn + dz * cs; return Math.abs(u) < p.r + r && Math.abs(v) < 0.55 + r && b.y < p.y + p.r * 1.2 && b.y + h > p.y - 0.4; }
  if (p.form === "pillar") return Math.hypot(b.x - p.x, b.z - p.z) < p.r + r && b.y < p.y + pillarHeight(p) && b.y + h > p.y - 1;
  if (p.form === "dome") { const d = Math.hypot(b.x - p.x, b.y + h * 0.4 - p.y, b.z - p.z); return d < p.r + r + 0.4; }
  if (p.trail) { for (let i = 0; i < p.trail.length; i += 2) { const t = p.trail[i]; if (Math.hypot(b.x - t[0], clamp(t[1], b.y, b.y + h) - t[1], b.z - t[2]) < p.r * 1.2 + r) return true; } }
  // swept, so a fast lance cannot step over a thin wolf
  const ax = p.px, ay = p.py, az = p.pz, ex = p.x - ax, ey = p.y - ay, ez = p.z - az, L = ex * ex + ey * ey + ez * ez;
  const t = L > 1e-6 ? clamp(((b.x - ax) * ex + (b.y + h * 0.5 - ay) * ey + (b.z - az) * ez) / L, 0, 1) : 0, x = ax + ex * t, y = ay + ey * t, z = az + ez * t;
  const wide = p.form === "edge" ? p.r * 3.4 : p.form === "lance" ? p.r * 0.7 : p.r;
  return Math.hypot(b.x - x, b.z - z) < wide + r && Math.abs(clamp(y, b.y, b.y + h) - y) < (p.form === "edge" ? p.r * 0.8 + 0.3 : p.form === "mist" ? p.r * 0.9 : p.r);
};

/* A drawn thing in flight lies flat, with the top of the page going first, and touches by its own outline: a ring of steel can go round somebody. */
function flat(p, b, F, r, h) {
  /* straight down it is seen end on, and there is no way it is going to lay the drawing out by: every distance came to nothing, and it touched everybody there was at its own height, across the whole country */
  if (Math.hypot(p.vx, p.vz) <= 0.5 && Math.hypot(p.dx, p.dz) < 0.2) return Math.hypot(b.x - p.x, b.z - p.z) < p.r * 0.5 + r && Math.min(p.y, p.py) - p.r < b.y + h && Math.max(p.y, p.py) + p.r > b.y;
  const l = Math.hypot(p.vx, p.vz), H = Math.hypot(p.dx, p.dz) || 1, fx = l > 0.5 ? p.vx / l : p.dx / H, fz = l > 0.5 ? p.vz / l : p.dz / H, L = Math.hypot(p.x - p.px, p.y - p.py, p.z - p.pz), n = Math.min(8, 1 + Math.ceil(L / (p.r * 0.6 + 0.2)));
  for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : 1, x = b.x - p.px - (p.x - p.px) * t, z = b.z - p.pz - (p.z - p.pz) * t, y = p.py + (p.y - p.py) * t; if (Math.abs(clamp(y, b.y, b.y + h) - y) < Math.max(0.25, p.r * 0.5) && touches(F.R, (-x * fz + z * fx) / p.r, -(x * fx + z * fz) / p.r, r / p.r)) return true; } return false;
}
/* What a cloud leaves in the ground under it; under a drawn one, only where it was drawn. */
function seep(p, r, q) {
  const F = p.form === "mist" && p.N.fig ? shapeOf(p.N) : null; if (!F) return fields.soak(p.x, p.z, r, p.s, q, p.by, p.y);
  const k = p.r * F.k, n = Math.min(4, Math.ceil(k * 1.1 / fields.CELL)); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const at = { x: p.x + i * fields.CELL, z: p.z + j * fields.CELL }, [u, v] = local(p, at); if (touches(F.R, u / k, v / k, 0.7 / k)) fields.soak(at.x, at.z, 0.4, p.s, q / Math.max(1, Math.sqrt(k)), p.by, p.y); }
}

/** Touch a body with a share of the parcel. False when that was the end of it. */
function contact(p, b, share) {
  const sp = Math.hypot(p.vx, p.vy, p.vz), q = p.q * share * (p.N.burst && share === 1 ? 0.5 : 1), s = p.s, one = share === 1;
  const ke = p.N.path || p.N.orbit ? 0.5 * p.m * Math.max(90, sp * sp) * share : p.hold ? 0 : 0.5 * p.m * sp * sp * (one ? 1 : share);
  let dx = p.vx, dy = p.vy, dz = p.vz;
  if (sp < 1) { dx = b.x - p.x; dy = 0; dz = b.z - p.z; }
  if (one && b.fendSpell && p.team !== b.team && b.fendSpell(p)) { if (p.state === "gone") lost(p); return false; }
  return contact2(p, b, share, s, ke, dx, dy, dz);
}
function contact2(p, b, share, s, ke, dx, dy, dz) {
  const one = share === 1, thin = 1 / Math.sqrt(p.N.vast || 1), q = p.q * share * (p.N.burst && one ? 0.5 : 1) * thin, l = Math.hypot(dx, dy, dz) || 1;
  touch(b, s, q, { from: p.by, mult: p.out, ke: ke * thin, sharp: p.N.sharp, mercy: p.N.mercy, dir: [dx / l, dy / l, dz / l], p: p.hold && !p.N.path ? null : [p.m * dx * (one ? 1 : share), p.m * dy * (one ? 1 : share), p.m * dz * (one ? 1 : share)], magic: true });
  emit("struck", p, b, share); if (b.team !== p.team) { ask(p, "strike"); if (p.state !== "live") return false; }
  if (s.charge > 0.3) { chain(p, b, q); if (one) nature.conduct(p, b.x, b.z, b); }
  if (!one) return true;
  if (p.form === "mist") return true;
  // what is pointed goes on through, spending as it goes; what is not has arrived
  if (p.form === "lance" || p.form === "edge" || p.form === "figure" && p.N.sharp > 0.6) { /* what gives less to each has more left for the next */ const k = Math.pow(0.65, thin); p.q *= k; p.m *= k; p.vx *= 0.9; p.vz *= 0.9; if (p.q > (p.N.burst ? Math.max(1.5, p.q0 * 0.5) : 1.5)) return true; } // told to burst, it keeps half of itself back for that
  p.x = b.x * 0.4 + p.x * 0.6; p.z = b.z * 0.4 + p.z * 0.6;
  end(p, true); return false;
}
function chain(p, b, q) {
  const seen = new Set([b]); let at = b, left = q * 0.6;
  for (let k = 0; k < 4 && left > 1; k++) {
    let best = null, d = 4 + 5 * at.st.wet;
    for (const o of S.bodies) if (!seen.has(o) && !o.dead && !o.ghost && (o.team !== p.team || o.kind === "thing")) { const e = Math.hypot(o.x - at.x, o.y - at.y, o.z - at.z) - o.st.wet * 3; if (e < d) { d = e; best = o; } }
    if (!best) break;
    emit("arc", at, best, p.s); touch(best, p.s, left, { from: p.by, mult: p.out, mercy: p.N.mercy, magic: true });
    seen.add(best); at = best; left *= 0.6;
  }
}
function tug(p, b, dt) {
  if (b.fixed || b === p.by || (p.N.mercy && b.team === p.team)) return;
  const R = 2.5 + 2.2 * Math.cbrt(p.q), dx = p.x - b.x, dy = p.y - (b.y + b.h * 0.5), dz = p.z - b.z, d = Math.hypot(dx, dy, dz);
  if (d > R || d < 0.3) return;
  const a = (p.s.pull * (1 + p.s.gravity) - p.s.repel * 1.4) * p.q * 9 * (1 - d / R) / Math.max(0.6, Math.sqrt((b.mass || 70) / 70)) * dt / d * 0.35;
  b.shove ? b.shove(dx * a, dy * a, dz * a, true) : (b.vx += dx * a, b.vy += dy * a, b.vz += dz * a);
}
/* A dome turns away what is not yours, and wears out doing it. */
function guard(p, b, dt) {
  if (b.team === p.team || b.kind === "thing" || p.s.rigid + p.s.push + p.s.repel + p.N.absorb * 0.4 < 0.25) { if (b.team !== p.team && p.tick === 0.4) contact(p, b, 0.12); return; }
  const dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz) || 1, over = p.r + b.r + 0.4 - d;
  if (over > 0 && !b.fixed) { b.x += dx / d * Math.min(over, dt * 7); b.z += dz / d * Math.min(over, dt * 7); }
  if (p.tick === 0.4) contact(p, b, 0.1);
}
/** Something else (an arrow, a blade, a claw) meets a ward standing round `b`. Returns what gets through, 0..1. */
export function ward(b, amount, from) {
  for (const p of parcels) {
    if (p.state !== "live" || p.form !== "dome" || p.team !== b.team || !(p.guard > 0)) continue;
    if (Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z) > p.r + 0.5 || (from && Math.hypot(from.x - p.x, from.z - p.z) < p.r)) continue;
    p.guard -= amount; emit("warded", p, b, amount); ask(p, "hurt");
    if (p.N.absorb) infuse(p.by, { e: 1 }, Math.min(amount, p.guard + amount) / ((4 + p.s.rigid * 8) * p.out) * 0.7, 12, "body");
    if (p.guard <= 0) end(p, false);
    return p.guard > 0 ? 0 : Math.min(1, -p.guard / amount);
  }
  return 1;
}
/**
 * A blade goes through somebody's magic. What is shut in the steel decides what comes of it: its opposite is cut down, more
 * of the same is drunk, air sends it back where it came from. Plain steel only breaks what is hard. `dir` is where you strike.
 */
export function cut(by, dir, reach, arc) {
  let n = 0; const v = storedIn(by, "weapon"), t = v && substance(v.mix), hx = by.x, hy = by.y + (by.h || 1.8) * 0.6, hz = by.z;
  for (const p of parcels) {
    if (p.state !== "live" || p.team === by.team || p.hold || shapes.OWN[p.form] && p.form !== "wheel" || p.trail || p.form === "mist" || p.form === "dome" || p.brushes || (p.cutBy && p.cutBy === by.act)) continue;
    const dx = p.x - hx, dy = p.y - hy, dz = p.z - hz, d = Math.hypot(dx, dy, dz); if (d > reach + p.r + 0.5) continue; if (d > 0.7 && (dx * dir[0] + dz * dir[2]) / (Math.hypot(dx, dz) || 1) < Math.cos(Math.min(3.1, arc / 2 + 0.25))) continue;
    p.cutBy = by.act; const s = p.s; let how = "";
    if (t && s.name === t.name) { v.q += p.q * 0.5; v.t = Math.min(v.full + 12, v.t + 4); how = "drunk"; p.state = "gone"; }
    else if (t && against(s, t)) { const e = Math.min(p.q, v.q * 2); p.q -= e; v.q -= e * 0.5; how = "quenched"; if (p.q < 1) p.state = "gone"; else p.m = Math.max(0.2, p.q * s.dens); }
    else if (t && t.push > 0.35 && p.m < 40) { const sp = Math.max(18, Math.hypot(p.vx, p.vy, p.vz)); p.vx = dir[0] * sp; p.vy = (dir[1] || 0) * sp + 1; p.vz = dir[2] * sp; p.dx = dir[0]; p.dz = dir[2]; p.by = by; p.team = by.team; p.hits.clear(); p.age = 0.2; v.q -= Math.min(v.q * 0.3, p.q * 0.15); how = "turned"; }
    else if (s.rigid > 0.35) { p.q *= 0.45; p.m *= 0.45; p.vx *= 0.5; p.vz *= 0.5; how = "broken"; if (p.q < 2) p.state = "gone"; }
    if (how) { n++; emit("cut", by, p, how); if (p.state === "gone") lost(p); else ask(p, "hurt"); }
  }
  return n;
}
function swallow(d, p, q) { infuse(d.by, p.mix, q * 0.7, 16, "body"); emit("swallowed", d, p); }

/** What is left over when two things have spent each other: a cloud of it, nobody's aim, hanging where they met. */
export function spawnCloud(M, x, y, z, q, p, life) {
  const N = { depth: 0, mix: M, Q: q, n: 1, form: "mist", size: 1.4 * Math.cbrt(q / 6), mass: 1, sharp: 0, where: "hand", height: 0, aim: [0, 1], speed: 0, hold: true, seek: 0, orbit: 0, path: null, life, wait: 0, power: 1, kids: [], sub: null };
  spawn(N, substance(M), M, q, x, y, z, 0, 1, 0, { by: p.by, dx: 0, dy: 0, dz: 1, x, y, z, out: 0.5 }, 0);
}

/* ---------------------------------------------------------------
   Law 7: two magics meet
   --------------------------------------------------------------- */
function meet(a, b, dt) {
  if (a.team === b.team && a.by === b.by && a.N === b.N) return;
  const reach = (p) => (p.form === "edge" ? p.r * 2 : p.r) + 0.15, d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  if (a.form === "dome" || b.form === "dome") {
    const D = a.form === "dome" ? a : b, o = D === a ? b : a;
    if (o.form === "dome" || o.team === D.team || d > D.r + o.r || !(D.guard > 0) || Math.hypot((o.c.from ? o.c.from[0] : o.c.x) - D.x, (o.c.from ? o.c.from[1] : o.c.z) - D.z) < D.r) return; // sent from inside, by whoever sent the first of it: a chain does not walk through a dome
    const v = o.q * 3 * o.out; D.guard -= v; emit("warded", D, D.by, v); ask(D, "hurt");
    if (D.N.absorb) swallow(D, o, o.q);
    if (D.guard <= 0) end(D); if (D.N.absorb) lost(o); else end(o, true);
    return;
  }
  if (d > reach(a) + reach(b)) return;
  const key = a.id * 100000 + b.id, first = !(a.met && a.met.has(key)); (a.met = a.met || new Set()).add(key);
  const s = a.s, t = b.s, k = first ? 1 : dt * 2;
  // dust in the air is a great deal of edge and not much stuff: a spark in it, and all of it burns at once
  if (first) for (const [x, y] of [[a, b], [b, a]]) if (nature.dusty(x) && (y.s.heat > 0.2 || y.s.charge > 0.25) && y.q > 0.8) { nature.flashover(x, y); return; }
  // hot against wet or cold, light against dark: amounts cancel, and what is left over goes on
  const hot = (x) => x.heat, quench = (x) => (x.wet * 0.8 + x.cold + (x.frozen ? 0.6 : 0)), nullify = (x) => x.nul;
  let spend = 0, steam = 0, nul = 0;
  for (const [x, y] of [[a, b], [b, a]]) {
    const e = Math.min(hot(x.s) * x.q, quench(y.s) * y.q) * k; if (e > 0.05) { spend += e; steam += e; }
    const u = Math.min(x.s.mend * x.q, (y.s.pull + y.s.wither) * y.q) * k; spend += u; nul += u;
    const n = nullify(x.s) * x.q * k; if (n > 0.05 && x.team !== y.team) y.q -= n * 1.5;
  }
  if (spend > 0.05) { a.q -= spend; b.q -= spend; emit("clash", a, b, spend); }
  if (nul > 2.5 && first) spawnCloud({ l: 0.5, d: 0.5 }, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, nul, a, 4);
  if (steam > 2.5 && first) nature.steamAt((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, steam, a);
  // nothing cancelled: then they are poured together, and what comes of it is one thing
  if (first && spend <= 0.05 && a.state === "live" && b.state === "live") { const c = nature.brew(a, b); if (c) { nature.fuse(a, b, c); return; } }
  if (first && (t.heat > s.heat + 0.05 || t.cold > s.cold + 0.05)) nature.warmBy(a, t, b.q * 0.6);
  if (first && (s.heat > t.heat + 0.05 || s.cold > t.cold + 0.05)) nature.warmBy(b, s, a.q * 0.6);
  // and law 2: each pushes the other
  if (first && a.team !== b.team || s.push > 0.4 || t.push > 0.4) {
    const M = a.m + b.m, pa = (s.push * 40 * a.q) / Math.max(0.5, b.m), pb = (t.push * 40 * b.q) / Math.max(0.5, a.m), kk = first ? 0.6 : dt;
    if (!b.hold) { b.vx += (a.vx * a.m / M + a.dx * pa * 0.1) * kk; b.vz += (a.vz * a.m / M + a.dz * pa * 0.1) * kk; }
    if (!a.hold) { a.vx += (b.vx * b.m / M + b.dx * pb * 0.1) * kk; a.vz += (b.vz * b.m / M + b.dz * pb * 0.1) * kk; }
  }
  // solid against solid: the lighter breaks
  if (s.rigid > 0.35 && t.rigid > 0.35 && first && a.team !== b.team) { const la = a.q * s.rigid, lb = b.q * t.rigid; if (la < lb) { b.q -= la * 0.6; end(a, true); } else { a.q -= lb * 0.6; end(b, true); } }
  if (spend > 0.05 && first) { ask(a, "hurt"); ask(b, "hurt"); }
  if (a.q < 0.4 && a.state === "live") { lost(a); emit("spent", a); }
  if (b.q < 0.4 && b.state === "live") { lost(b); emit("spent", b); }
}

/* ---------------------------------------------------------------
   Endings
   --------------------------------------------------------------- */
export function drop(p) { if (p.brushes) { for (const b of p.brushes) W.remove(b); p.brushes = null; } }
export function end(p, landed) {
  if (p.state === "gone") return;
  if (landed && p.N.speed && !p.stood && (p.form === "wall" || p.form === "pillar") && p.s.rigid >= 0.32) return stand(p);
  p.state = "gone"; drop(p);
  const N = p.N;
  if (landed && N.shatter) splinters(p);
  if (N.burst || (landed && p.s.molten) || (landed && p.m > 60)) blast(p.x, p.y, p.z, burstRadius(p), p.s, p.q * (N.burst ? 0.75 : 0.45) / Math.sqrt(N.vast || 1), { by: p.by, out: p.out, mercy: N.mercy, skip: N.burst ? null : p.hits, m: p.m });
  emit("ended", p, landed);
  // then what: the next ring opens where this one stopped, going the way it went; and one with no sigil begins with what is left (law 8)
  const after = N.kids.filter((k) => !k.when), rest = after.some((k) => k.carry) ? p.q * leftOf(N, landed) * TOLL : 0;
  aloft.breathe(p, 0, Math.max(0, p.q - rest));
  for (const k of after) open(p, k, k.carry ? { mix: p.s.mix, q: rest * k.share, warm: p.warm, v: landed ? null : going(p) } : null);
}
const going = (p) => (Math.hypot(p.vx, p.vy, p.vz) > 1 ? [p.vx, p.vy, p.vz] : null);
/** Somebody undid it: quenched, cut down, drunk, nullified. What came after does not, and there is nothing left to hand on; but what was shut within it gets out. */
export function lost(p, quiet) { p.state = "gone"; drop(p); if (!quiet) for (const k of p.N.kids) if (k.within && !k.carry) open(p, k, null); }
/* A joined ring, where `p` is. */
function open(p, k, left) {
  const v = Math.hypot(p.vx, p.vy, p.vz), h = Math.hypot(p.vx, p.vz), d = Math.hypot(p.dx, p.dz); let dx = -Math.sin(p.yaw), dz = -Math.cos(p.yaw); // what fell straight down was still sent by somebody facing some way
  if (v > 1 && h > v * 0.25) { dx = p.vx / h; dz = p.vz / h; } else if (d > 0.25) { dx = p.dx / d; dz = p.dz / d; }
  run(k, { by: p.by, x: p.x, y: p.y + 0.35, z: p.z, dx, dy: 0.12, dz, tx: p.x, ty: Math.max(p.y - p.r, W.height(p.x, p.z)), tz: p.z, out: p.out, in: p.c.in, slot: p.c.slot, fixed: true, part: p.part, left, from: p.c.from || [p.c.x, p.c.z] });
}
/* Thrown stone in the shape of a wall is a wall when it comes down. */
function stand(p) { W.trace(p.x, p.y + 0.2, p.z, p.x, p.y - 60, p.z, 0.2, 0.05, 0.2, TR); p.y = Math.max(W.height(p.x, p.z), TR.y - 0.05); p.vx = p.vy = p.vz = 0; p.hold = p.stood = true; p.tick = 0.4; raise(p); emit("stood", p); }

/* ---------------------------------------------------------------
   A joined ring with a When: it asks about the magic it hangs from
   --------------------------------------------------------------- */
function watch(p, dt) {
  for (const k of p.N.kids) {
    if (!k.when || p.state !== "live") continue;
    if (k.when === "pulse") { const a = p.asked && p.asked.get(k) || { n: 0, t: k.every }; a.t -= dt; (p.asked = p.asked || new Map()).set(k, a); if (a.t <= 0 && a.n < k.times) { a.t += k.every; a.n++; answer(p, k, 1 / (k.times - a.n + 2)); } continue; }
    if (p.asked && p.asked.has(k)) continue;
    if (k.when === "swing") { if (p.vy > 0) p.rose = true; if (!p.hold && p.vy < 0 && (p.rose || p.age > 0.15)) answer(p, k); }
    else if (k.when === "brink") { if (p.q < p.q0 * 0.25 || p.age > p.life * 0.85) answer(p, k); }
    else if (k.when === "touch" && p.age > 0.15) for (const b of S.bodies) if (!b.dead && !b.ghost && b.team !== p.team && b.kind !== "thing" && Math.hypot(b.x - p.x, b.z - p.z) < p.r + 2 + (b.r || 0.4) && Math.abs(b.y - p.y) < 3) { answer(p, k); break; }
  }
}
/** Something has just happened to it: "strike", it hit somebody; "hurt", it was struck. */
function ask(p, what) { if (p.state === "live") for (const k of p.N.kids) if (k.when === what && !(p.asked && p.asked.has(k))) answer(p, k); }
/* One with a sigil opens beside it. One without takes up the thing itself: all of it, or a share at each beat. */
function answer(p, k, share) {
  if (p.state !== "live") return; if (!share) (p.asked = p.asked || new Map()).set(k, 1); emit("unfolds", p, k);
  if (!k.carry) return open(p, k, null); const q = p.q * (share || 1), left = { mix: p.s.mix, q: q * TOLL, warm: p.warm, v: p.hold ? null : going(p) };
  if (share) p.q -= q; else { lost(p); emit("ended", p, false); } open(p, k, left);
}
export const burstRadius = (p) => (1.3 + 1.05 * Math.cbrt(p.q / 5)) * (0.8 + 0.35 * Math.max(0.4, p.N.burst || 0)) * (1 + p.s.push * 0.6) * Math.sqrt(p.N.vast || 1);

/** All of it at once. */
export function blast(x, y, z, R, s, q, o) {
  emit("blast", x, y, z, R, s, q, o.by);
  fields.soak(x, z, R * 0.8, s, q * 0.7, o.by, y);
  for (const b of S.bodies) {
    if (b.dead || b.ghost || (o.skip && o.skip.has(b))) continue;
    const h = b.h || 1.8, dx = b.x - x, dy = clamp(y, b.y, b.y + h) - y, dz = b.z - z, d = Math.max(0, Math.hypot(dx, dy, dz) - (b.r || 0.4));
    if (d > R) continue;
    if (o.by && b.team === o.by.team && b !== o.by && b.kind !== "thing" && s.mend < 0.05) continue;
    const f = 1 - 0.65 * d / R, l = Math.hypot(dx, dz) || 1;
    // your own blast moves you more than it hurts you: Hacks' cannon jump, for mages
    const self = b === o.by;
    touch(b, s, q * f * (self ? 0.35 : 1), { from: o.by, mult: self ? 1 : o.out, mercy: o.mercy, dir: [dx / l, 0.45, dz / l], p: [dx / l * (40 + (o.m || 5) * 9) * f * (self ? 1.8 : 1), (90 + (o.m || 5) * 9) * f * (self ? 3.2 : 1), dz / l * (40 + (o.m || 5) * 9) * f * (self ? 1.8 : 1)], ke: (o.m || 0) * 45 * f, magic: true });
  }
}
