/* caches.js — chests and bags, and what was going on around them.
 *
 * strewn.js says where and which, scenes.js builds it; this puts the near ones up, a piece a frame, and does the opening: a lid
 * that swings, a bag that sags, a thing dug out of the ground, cut out of a web, or thawed. Some are guarded, one in a while is
 * trapped from the front, and in bad country an old chest may be a mimic.
 *
 * Kept in hero.caches: { id: [day emptied, times filled] }. A fortnight later the square has another story in it. Everybody in a
 * shared world sees the same scenes and opens their own. */
import * as THREE from "three"; import { S, emit, on, turn as myTurn } from "./state.js"; import { paint } from "./paint.js"; import { scene, Q } from "./gfx.js"; import { height, errand } from "./world/terrain.js"; import { sites } from "./world/geo.js"; import { SQUARE, look, lookBy, HAUNTS } from "./strewn.js"; import { SQUARE as KNOT, knotSoon } from "./knots.js"; import { SCENES, TRAILS, BOX, boxShape, buildScene } from "./scenes.js"; import { mote, puff } from "./magic/magicfx.js"; import { substance } from "./magic/substance.js"; import { hotNear } from "./magic/fields.js"; import * as H from "./hero.js"; import * as I from "./items.js"; import { inBox } from "./finds.js"; import { nextDish } from "./craft.js"; import { TASTE } from "./makings.js"; import * as foes from "./foes.js"; import { wound } from "./combat.js"; import { Geo } from "./mesh.js"; import { clamp, damp, hash2, hashStr, TAU } from "./util.js";

const REST = 14, up = new Map(), known = new Map(), haunts = sites.filter((p) => HAUNTS[p.t]); let world = null, mat = null, icy = null, slow = 0, busy = null, swung = 0;
export function init(w) { world = w; mat = paint({ rim: 0.16, foot: true, leaf: true, double: true }); }
export function clear() { for (const u of [...up.values()]) lower(u); known.clear(); busy = mull = null; }
const book = () => (H.hero.caches = H.hero.caches || {});
/** How often this one has been filled, and whether it is empty today. */
function state(id) { const e = book()[id]; return !e ? [0, false] : S.day - e[0] >= REST ? [e[1] + 1, false] : [e[1], true]; }
function spec(id, make, x, z, r) { const [gen, open] = state(id), k = known.get(id); if (k && k.gen === gen) { k.empty = open; return k.s; } if (known.size > 400) known.clear(); if (told(x, z, r) && (!mull || mull.id !== id || mull.gen !== gen)) mull = { id, gen, open, it: make(gen) }; }
/* A square being thought about: a step or two each frame, and never before the worker has said where the sealed things round it stand, or it would have to work that out itself. */
let mull = null; function think() { if (!mull) return; const t = performance.now(); do { const r = mull.it.next(); if (r.done) { known.set(mull.id, { gen: mull.gen, s: r.value, empty: mull.open }); mull = null; } } while (mull && performance.now() - t < (S.hurry ? 8 : 1.2)); }
export const told = (x, z, r) => { let all = true; const K = (v) => Math.floor(v / KNOT); for (let i = K(x - r) - 1; i <= K(x + r) + 1; i++) for (let j = K(z - r) - 1; j <= K(z + r) + 1; j++) if (knotSoon(i, j, errand) === undefined) all = false; return all; };

/* ---------------------------------------------------------------
   Up and down
   --------------------------------------------------------------- */
const mesh = (g, sh) => { const m = new THREE.Mesh(g, mat); m.castShadow = sh; m.receiveShadow = true; return m; };
function raise(s) {
  const D = s.trail ? TRAILS[s.k] : SCENES[s.k], site = buildScene(s, height), b = site.box_, B = BOX[b.k], open = known.get(s.id).empty, root = new THREE.Group(), u = { s, D, b, B, root, solids: site.solids, lamps: site.lamps, wisp: site.wisp, open, t: 0, sink: D.dig && D.hid && !open ? 0.62 : 0, hold: open ? 0 : D.hold ? { web: 3, ice: 4, snare: 1 }[D.hold] : 0, dug: !D.dig || open, beasts: [], fall: 0 };
  const props = mesh(site.g.build(), true); props.matrixAutoUpdate = false; scene.add(props); u.props = props; root.position.set(b.x, b.y - u.sink, b.z); root.rotation.y = b.a; if (B.lid) { root.add(mesh(boxShape(b.k, "body"), true)); u.lid = mesh(boxShape(b.k, "lid"), true); u.lid.position.set(...B.hinge); u.ang = open ? -1.95 : 0; u.lid.rotation.x = u.ang; root.add(u.lid); } else { u.bag = mesh(boxShape(b.k, open ? "open" : "shut"), true); root.add(u.bag); }
  if (open && D.hold) root.position.y = height(b.x, b.z); if (D.hold === "ice" && !open) { const g = new Geo().set(0.05, 1); g.ball(0, 0.28, 0, 0.5, 0.52, 0.42, 0xbfe6fa, 7, 0x7ab4d8, 0.08); g.flat(); icy = icy || new THREE.MeshPhongMaterial({ color: 0xc4e8fa, transparent: true, opacity: 0.5, shininess: 120, specular: 0xffffff, depthWrite: false }); u.ice = new THREE.Mesh(g.build(), icy); u.ice.position.y = -0.12; root.add(u.ice); }
  scene.add(root); for (const q of u.solids) world.add(q); if (B.big && !D.hold && !D.dig && b.y < height(b.x, b.z) + 0.3) { u.own = site.solid ? box(site, b) : null; if (u.own) { world.add(u.own); u.solids.push(u.own); } }
  if (D.foe && !open && S.net.role !== "guest" && !S.noDens && !S.noWild && hash2(s.seed, 3, 7) < (D.foe[2] || 1) && foes.KIND[D.foe[0]]) u.beasts = foes.spawnGroup(D.foe[0], D.foe[1], s.x + Math.sin(s.a) * 1.5, s.z + Math.cos(s.a) * 1.5, Math.max(1, s.lvl), {});
  up.set(s.id, u); return u;
}
function box(site, b) { site.go(b.x, b.z, b.a, b.y); const n = site.solids.length; site.solid(-0.46, -0.1, -0.3, 0.46, 0.62, 0.3, "wood"); return site.solids.splice(n, 1)[0]; }
function lower(u) { up.delete(u.s.id); scene.remove(u.props); scene.remove(u.root); u.props.geometry.dispose(); if (u.ice) u.ice.geometry.dispose(); for (const q of u.solids) world.remove(q); for (const b of u.beasts) if (!b.dead && !b.gone_ && !b.aggro) foes.remove(b); }

/* ---------------------------------------------------------------
   Opening
   --------------------------------------------------------------- */
const burst = (x, y, z, n, v, cols, size, life, grav) => { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, k = v * (0.3 + Math.random() * 0.7); mote(x + Math.cos(a) * 0.15, y, z + Math.sin(a) * 0.15, Math.cos(a) * k * 0.6, k * (0.8 + Math.random()), Math.sin(a) * k * 0.6, life * (0.6 + Math.random() * 0.6), size, size * 0.2, grav, 1, cols[i % cols.length], 0xffffff, 0.95); } };
const reach = (u, m) => { const p = u.root.position, dy = p.y + u.sink - m.y; return dy > 2.7 || dy < -2 ? 99 : Math.hypot(p.x - m.x, p.z - m.z) + Math.max(0, dy - 1.4) * 0.5; };
export function handy(m) { if (busy) return null; let best = null, bd = 2.3; for (const u of up.values()) { if (u.open || u.fall) continue; const d = reach(u, m); if (d < bd) { bd = d; best = u; } } if (!best) return null; const u = best; return { d: bd, label: u.hold ? { web: "Stuck fast in the web", ice: "Frozen in", snare: "Hung on a rope" }[u.D.hold] : !u.dug ? "Dig" : u.B.say, icon: u.hold ? "eye" : u.dug ? "hand" : "hammer", go: () => use(u) }; }
function use(u) { const m = H.me; if (u.hold) return emit("say", { web: "It will not pull free. A blade would do it, or fire.", ice: "Solid. It wants heat, or a good few blows.", snare: "Cut the rope." }[u.D.hold]); m.vx = m.vz = 0; m.face = Math.atan2(-(u.b.x - m.x), -(u.b.z - m.z)); m.doing = "kneel"; busy = { u, t: u.dug ? 0.42 : 1.7, x: m.x, z: m.z, tick: 0 }; }
function working(dt) {
  if (!busy) return; const m = H.me, u = busy.u; busy.t -= dt; busy.tick -= dt; if (m.dead || Math.hypot(m.x - busy.x, m.z - busy.z) > 1.2 || !up.has(u.s.id)) { busy = null; m.doing = null; return; }
  if (!u.dug && busy.tick < 0) { busy.tick = 0.34; puff(substance({ e: 1 }), u.b.x, height(u.b.x, u.b.z) + 0.1, u.b.z, 0.3, 1.7, 9, 1); emit("thunk", u.b.x, u.b.y, u.b.z, "ground"); }
  if (!u.dug) u.sink = Math.max(0, Math.min(u.sink, 0.62 * busy.t / 1.7)); if (busy.t > 0) return; busy = null; m.doing = null; if (!u.dug) { u.dug = true; u.sink = 0; emit("thud", u.b.x, u.b.y, u.b.z, 0.4); return use(u); } unlock(u);
}
function unlock(u) {
  if (u.open) return; const m = H.me, p = u.root.position, bk = book(), s = u.s; u.open = true; const e = known.get(s.id); if (e) e.empty = true; bk[s.id] = [Math.floor(S.day), s.gen]; const all = Object.keys(bk); if (all.length > 900) { all.sort((a, b) => bk[a][0] - bk[b][0]); for (const k of all.slice(0, 200)) delete bk[k]; }
  if (u.B.lid && !s.trail && !u.D.dig && s.lvl > 14 && hash2(s.seed, 5, 11) < 0.08 && S.net.role !== "guest" && foes.KIND.mimic) { u.root.visible = false; const b = foes.spawn("mimic", p.x, p.z, s.lvl + 1, { awake: true }); b.aggro = m; emit("say", "It had teeth."); return; }
  if (u.D.trap) { const a = Math.atan2(m.x - p.x, m.z - p.z) - u.b.a, front = Math.cos(a) > 0.45; emit("thunk", p.x, p.y + 0.4, p.z, "metal"); if (front && !m.ghostly) { wound(m, m.maxHp * 0.16, "pierce", null, { dir: [0, 0, 0] }); burst(p.x + Math.sin(u.b.a) * 0.5, p.y + 0.35, p.z + Math.cos(u.b.a) * 0.5, 8, 3, [0xd8d0c0, 0x9a9490], 0.04, 0.4, 5); emit("say", "Ah. That is what the last one was pointing at."); } }
  if (u.bag) u.bag.geometry = boxShape(u.b.k, "open"); emit("thunk", p.x, p.y + 0.3, p.z, u.B.lid ? "wood" : "cloth"); burst(p.x, p.y + (u.B.big ? 0.5 : 0.3), p.z, Q.life < 0.5 ? 8 : 20, u.B.big ? 2 : 1.3, u.b.k === "gilt" ? [0xffd870, 0xfff0b0, 0xf0a0c0] : [0xffd870, 0xffe8a0], 0.05, 0.9, 2.2); pay(u);
}
const STUFF = [0, 1, 2, 3].map((r) => Object.keys(I.MATS).filter((k) => I.MATS[k][3] === r && k !== "core"));
/** What was in it: by how bad the country is, how hard it was to get at, and what sort of thing it is. */
function pay(u) {
  const s = u.s, L = s.lvl, R = Math.random, big = u.B.big, hard = (s.trail ? 2 : 0) + (u.D.hold ? 1 : 0) + (u.D.dig ? 0.6 : 0) + (u.D.trap ? 0.7 : 0) + (u.b.y - height(u.b.x, u.b.z) > 1.7 ? 1 : 0) + (u.D.foe ? 0.6 : 0), rich = { gilt: 3, chest: 1.5, lockbox: 1.2, purse: 1.1, crate: 0.7, basket: 0.5 }[u.b.k] || 0.8;
  H.giveCoin((4 + L * 2.1) * rich * (0.7 + R() * 0.7) * (1 + hard * 0.35)); H.giveXp(5 + L * 1.4 * (1 + hard * 0.5));
  const n = (big ? 2 : 1) + (hard > 1 ? 1 : 0) + (u.b.k === "gilt" ? 1 : 0); if (u.b.k !== "purse") for (let i = 0; i < n; i++) { const q = R() + hard * 0.06 + L * 0.006, r = q > 1.12 && L > 20 ? 3 : q > 0.78 && L > 6 ? 2 : q > 0.4 ? 1 : 0, l = STUFF[r]; H.giveMat(l[Math.floor(R() * l.length)], r > 1 ? 1 : 1 + Math.floor(R() * 3)); }
  if (u.b.k === "basket" || R() < 0.22) { const u = R(), k = u < 0.5 ? "life" : u < 0.8 ? "mana" : "slow"; H.hero.potions[k]++; emit("say", `A ${{ life: "red", mana: "blue", slow: "deep" }[k]} draught, still corked.`); } if (R() < { gilt: 1, chest: 0.62, lockbox: 0.3, pack: 0.3, crate: 0.25, satchel: 0.14 }[u.b.k] + hard * 0.12) H.give(I.roll(L + 1 + hard * 2, R, clamp(0.35 + hard * 0.25, 0, 1)));
  if ((u.b.k === "satchel" || u.b.k === "basket" || u.b.k === "lockbox") && R() < 0.12) { const d = nextDish(); if (d && d.split("+").every((k) => TASTE[k])) { H.hero.known["k:" + d] = 1; emit("say", "A recipe, in somebody's good handwriting."); } } inBox(u.b.k, L, hard); emit("cacheOpened", s.k, s);
}
/* Webs, ice and rope: a blade or a fire. */
function strike(u, n, x) { if (u.hold <= 0 || u.open) return; const p = u.root.position; u.hold -= n; emit("thunk", p.x, p.y, p.z, u.D.hold === "ice" ? "stone" : "cloth"); burst(p.x, p.y + 0.3, p.z, x ? 14 : 7, 1.6, u.D.hold === "ice" ? [0xc8ecff, 0xffffff] : [0xe8e4f0, 0xffffff], 0.05, 0.6, 4); if (u.hold > 0) return; u.hold = 0; if (u.ice) { u.root.remove(u.ice); u.ice.geometry.dispose(); u.ice = null; } u.fall = 0.001; u.vy = 0; }
on("swing", (k, b) => { if (H.me && (!b || b === H.me) && S.mode === "play") swung = 0.19; });
function landed() { const m = H.me, fx = -Math.sin(m.face), fz = -Math.cos(m.face); for (const u of up.values()) { if (!u.hold) continue; const p = u.root.position, dx = p.x - m.x, dz = p.z - m.z, d = Math.hypot(dx, dz); if (d < 2.8 && Math.abs(p.y - m.y) < 2.6 && (d < 0.8 || (dx * fx + dz * fz) / d > 0.3)) strike(u, 1); } }
on("blast", (x, y, z, R, s) => { if (!s) return; for (const u of up.values()) if (u.hold) { const p = u.root.position; if (Math.hypot(p.x - x, p.z - z) < R + 1.2 && Math.abs(p.y - y) < R + 2.5 && (s.heat > 0.25 || u.D.hold !== "ice" && s.push > 0.5 || s.rigid > 0.4)) strike(u, 9, 1); } });

/* ---------------------------------------------------------------
   Every step
   --------------------------------------------------------------- */
export function update(dt) {
  if (!world || !H.hero || !H.me) return; const m = H.me; working(dt); if (swung > 0) { swung -= dt; if (swung <= 0) landed(); } slow -= S.hurry ? 1 : dt; think();
  for (const u of up.values()) {
    if (u.lid) { const want = u.open ? -1.95 : 0; if (Math.abs(u.ang - want) > 0.002) { u.spin = (u.spin || 0) + ((want - u.ang) * 60 - (u.spin || 0) * 9) * Math.min(dt, 0.05); u.ang += u.spin * Math.min(dt, 0.05); u.lid.rotation.x = u.ang; } }
    if (u.fall) { const g = height(u.b.x, u.b.z) + 0.01, p = u.root.position; u.vy -= 16 * dt; p.y += u.vy * dt; if (p.y <= g) { p.y = g; if (u.vy < -2.4) u.vy *= -0.25; else u.fall = 0; emit("thunk", p.x, p.y, p.z, "cloth"); } } else if (u.sink !== u.was && u.D.hid && !u.open) { u.root.position.y = u.b.y - u.sink; u.was = u.sink; }
    const d = Math.hypot(u.b.x - S.cam.x, u.b.z - S.cam.z); if (d > 60) continue; if (u.wisp && Math.random() < dt * 5) mote(u.wisp[0], u.wisp[1], u.wisp[2], 0.06, 0.5, 0.05, 2.2, 0.08, 0.34, -0.05, 2, 0x8a8480, 0x5a5654, 0.4, true); if (u.hold && Math.random() < dt * 4 && hotNear(u.b.x, u.b.z, 1.6)) strike(u, 9, 1);
    if (!u.open && u.dug && Math.random() < dt * (d < 25 ? 0.9 : 0.5)) mote(u.root.position.x + (Math.random() - 0.5) * 0.3, u.root.position.y + (u.B.big ? 0.55 : 0.35), u.root.position.z + (Math.random() - 0.5) * 0.3, 0, 0.12, 0, 0.7, 0.05 + d * 0.0016, 0.004, 0, 1, 0xffe9a8, 0xffffff, 1);
  }
  if (slow > 0 || mull) return; slow = 0.12; pending = 1; const R = Q.life < 0.5 ? 95 : 150, seen = []; for (const u of up.values()) { const d = Math.hypot(u.s.x - m.x, u.s.z - m.z) - u.s.r, near = d < 45; if (u.props.castShadow !== near) { u.props.castShadow = near; } if (d > R + 45) lower(u); }
  // one new thing at a time: a square thought about, or a scene put up
  const ci = Math.floor(m.x / SQUARE), cj = Math.floor(m.z / SQUARE); let fresh = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const id = ci + i + "," + (cj + j); if (!known.has(id)) { if (fresh) continue; fresh = 1; } const s = spec(id, (g) => look(ci + i, cj + j, g), (ci + i + 0.5) * SQUARE, (cj + j + 0.5) * SQUARE, SQUARE / 2); if (s) seen.push(s); }
  if (!fresh) for (const p of haunts) if (Math.abs(p.x - m.x) < 230 && Math.abs(p.z - m.z) < 230) { const id = "s:" + p.id; if (!known.has(id)) { if (fresh) continue; fresh = 1; } const s = spec(id, (g) => lookBy(p, g), p.x, p.z, p.r * 1.7 + 5); if (s) seen.push(s); }
  if (fresh) return; let best = null, bd = R; for (const s of seen) { if (up.has(s.id)) continue; const d = Math.hypot(s.x - m.x, s.z - m.z) - s.r; if (d < bd) { bd = d; best = s; } } if (best) myTurn("left", () => raise(best)); else pending = 0;
}
/** Is there more to put up here? (smooth.js) */
let pending = 0; const more = () => pending; export { more as busy };
/** For the tests. */
export const debug = { up, known, raise, lower, use, strike, unlock, set(s) { known.set(s.id, { gen: s.gen || 0, s, empty: false }); return raise(s); }, hashStr, damp };
