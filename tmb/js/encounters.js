/* encounters.js — the people you come across: puts them up, sets them going, and does the fighting for those who are soldiers.
 *
 * meetings.js says who, where and when; this is its hands. The way of it is caches.js's (a square thought about a step at a time, one
 * thing built to a frame, everything let go of behind you); the people are folk.js's, stood at a post like a town's, so they talk, burn, freeze
 * and fall over like anybody. New here: they come and go with the hour, they are out of sight when they do it, and some of them have a plan.
 *
 * A fight. The monsters are foes.js's own and think as they always do; only whom they hate is settled here, twice a second: you, if you
 * have just hurt them, and otherwise the nearest soldier still standing. A soldier hits as hard as makes it last about half a minute whatever
 * the country, falls, and gets up again. While you are too far off to see, both sides pull their blows, so that there is something left to
 * come upon. What the soldiers kill is theirs; what you had a hand in pays you as ever, and somebody says thank you.
 *
 * Two players: each machine puts up the same people by the same dice. The monsters are the host's; a guest's soldiers hit for show. */
import * as THREE from "three"; import { S, emit, on, turn as myTurn } from "./state.js"; import { scene, Q } from "./gfx.js"; import { paint } from "./paint.js"; import { height } from "./world/terrain.js"; import { up as towns } from "./world/towns.js"; import { REALMS } from "./world/places.js"; import { Site } from "./world/build.js"; import { newTrace } from "./world/brush.js"; import { wayTo } from "./world/seals.js"; import { kit } from "./scenes.js"; import { MEET, WEAR, SHE, HE, CELL, SLOTS, when, meet, inTown } from "./meetings.js"; import * as caches from "./caches.js";
import * as folk from "./folk.js"; import * as crowd from "./crowd.js"; import * as ways from "./ways.js"; import * as foes from "./foes.js"; import * as H from "./hero.js"; import { deed } from "./quests.js"; import { chatter } from "./story.js"; import * as finds from "./finds.js"; import { makeFigure, randomLook, B } from "./people.js"; import { weaponMesh } from "./arms.js"; import { mote, puff } from "./magic/magicfx.js"; import { substance } from "./magic/substance.js"; import { wetNear } from "./magic/fields.js"; import { clamp, mulberry, hashStr, wrapA } from "./util.js";

const up = new Map(), known = new Map(), over = new Set(), R = Math.random, TR = newTrace(), NEAR = 38, FAR = 118; let world = null, mat = null, slow = 0, eighth = null, mull = null, pending = 0;
export function init(w) { world = w; mat = paint({ rim: 0.16, foot: true, leaf: true, double: true }); }
export function clear() { for (const u of [...up.values()]) lower(u); known.clear(); over.clear(); mull = null; eighth = null; }
const most = () => (Q.life < 0.5 ? 2 : Q.life < 0.9 ? 3 : 4), met = () => (S.net.role === "solo" ? H.hero.met : null), gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/* ---------------------------------------------------------------
   Up and down
   --------------------------------------------------------------- */
function raise(s) {
  const D = MEET[s.k], G = s.town ? (x, z) => ways.floor(x, s.y, z) : height /* in a street, the paving and the steps, and not the hill they were laid on */, u = { s, D, id: s.id, x: s.x, z: s.z, y: G(s.x, s.z), a: s.a, lvl: Math.max(1, s.lvl), town: s.town, G, who: [], beasts: [], packs: [], fires: [], solids: [], did: {}, later: [], page: 0, near: 99, t: 0, slain: 0, turn: 0, says: Math.floor(R() * 9), hush: 1, beat: 0, has: (k) => (H.hero.potions[k] || 0) > 0 }, rnd = (u.rnd = mulberry(s.seed)); up.set(s.id, u);
  if (D.do) { const site = new Site({ x: s.x, z: s.z, realm: s.realm, id: s.id, t: "meet" }, G); D.do(kit(site, s.x, s.z, s.a, rnd, s.c, G), rnd); site.done(); u.props = new THREE.Mesh(site.g.build(), mat); u.props.castShadow = u.props.receiveShadow = true; u.props.matrixAutoUpdate = false; scene.add(u.props); u.solids = site.solids; for (const q of u.solids) world.add(q); }
  for (const [a, b] of D.fire || []) { const [x, z] = place(u, a, b), f = { x, y: G(x, z) + (D.blaze ? 0.6 : 0), z, place: "meet" }; u.fires.push(f); (S.camps = S.camps || []).push(f); }
  if (D.loose) { const site = new Site({ x: 0, z: 0, realm: s.realm, t: "meet" }, () => 0); D.loose(kit(site, 0, 0, 0, rnd, s.c, () => 0)); site.done(); const m = new THREE.Mesh(site.g.build(), mat), [x, z] = place(u, 0.5, 2.5); m.castShadow = true; scene.add(m); u.loose = { mesh: m, x, z, hop: 0, vx: 0, vz: 0 }; m.position.set(x, G(x, z) + 0.03, z); }
  u.todo = D.who.map((w, i) => () => person(u, w, i)); for (const [k, a, b] of D.beasts || []) u.todo.push(() => { const [x, z] = room_(u, ...place(u, a, b)); u.beasts.push(folk.animal(k, x, z, u, G(x, z))); }); u.beasts.length = 0; if (D.foes) for (const w of D.who) if (w[6] && w[6].f) u.war = 1; return u;
}
const place = (u, a, b) => { const c = Math.cos(u.a), s = Math.sin(u.a); return [u.x + a * c + b * s, u.z - a * s + b * c]; };
/** In a street there may be a wall where somebody was going to stand: they stand this side of it. */
function room_(u, x, z) { if (!u.town) return [x, z]; const y = u.y + 1; world.trace(u.x, y, u.z, x, u.G(x, z) + 1, z, 0.34, 0.5, 0.34, TR); const k = TR.startsolid ? 0.2 : Math.max(0, TR.fraction - 0.04); return [u.x + (x - u.x) * k, u.z + (z - u.z) * k]; }
function person(u, [dress, a, b, ta, tb, pose, more], i) {
  const o = more || {}, rnd = mulberry(u.s.seed + i * 7919), RL = REALMS[u.s.realm] || REALMS.hearth, look = randomLook(rnd), arm = o.f || o.hand; if (SHE.has(o.name)) look.sex = 1; else if (HE.has(o.name)) look.sex = 0; look.body = look.sex ? 0.75 : 0.25;
  if (o.tall) { look.tall = o.tall; look.build = -0.1; } else look.tall = Math.max(look.tall, 0.92); if (arm) { look.build = Math.max(look.build, 0.1 + rnd() * 0.5); look.tall = Math.max(look.tall, 0.97); } if (dress === "oldsoldier" || dress === "hermit" || /^(Old|Gaffer|Doctor)/.test(o.name || "")) look.hairCol = 4;
  const f = makeFigure(look, WEAR[dress](RL, rnd), { plain: Q.view < 1, kind: o.hollow ? "hollow" : "person" }); if (arm) { const m = weaponMesh(arm, dress === "captain" ? 2 : 1, { a: 0xb8c2d0, b: RL.roof, g: 0x5a4030, gem: 0xffd070 }); f.grip(arm === "bow" ? "L" : "R", m); if (arm === "daggers") f.grip("L", weaponMesh("daggers", 1, { a: 0xb8c2d0, b: RL.roof, g: 0x5a4030, gem: 0xffd070 })); } if (o.has) { f.load = crowd.carried(o.has); f.bones[B.chest].add(f.load); }
  const [x, z] = room_(u, ...place(u, a, b)), [X, Z] = place(u, ta, tb), y = u.G(x, z) + (o.y || 0), b_ = folk.post({ role: "", x, y, z, yaw: Math.atan2(X - x, Z - z), pose }, { id: "meet", realm: u.s.realm, name: "" }, u.s.seed + i, rnd, f);
  Object.assign(b_, { keep: true, meet: u, greet: 1e9, walk: false, hold: arm || null, mute: !!o.mute || !!o.f, stone: !!o.stone, ground: true }); if (o.name) b_.name = o.name; f.fade.value = 0; if (o.tall < 0.8) { const q = S.bodies.indexOf(b_); if (q >= 0) S.bodies.splice(q, 1); b_.child = true; b_.hurt = () => 0; b_.shove = () => {}; } /* as crowd.js has it: children are not part of any fight */
  if (o.f) enlist(u, b_, o); b_.tells = words(u, i, b_); u.who[i] = b_;
}
function lower(u) {
  up.delete(u.id); for (const b of u.who) if (b) folk.dismiss(b); for (const b of u.beasts) folk.dropAnimal(b); for (const l of u.packs) for (const b of l) { if (b.gone_ || b.dead) continue; if (b.aggro === S.me && gap(b, S.me) < 60) b.fray = null; else foes.remove(b); }
  u.gone = true; if (u.props) { scene.remove(u.props); u.props.geometry.dispose(); } for (const q of u.solids) world.remove(q); if (u.loose) { scene.remove(u.loose.mesh); u.loose.mesh.geometry.dispose(); } if (u.fires.length) S.camps = (S.camps || []).filter((f) => !u.fires.includes(f)); u.later.length = 0;
}

/* ---------------------------------------------------------------
   Talking
   --------------------------------------------------------------- */
/** What menus.js asks of somebody met by the way: their first words, and what you may say to them. */
function words(u, i, b) {
  const T = u.D.tell, mine = T && (T.i || 0) === i, last = () => T.text.length - 1, heard = () => { if (u.heard || u.page < last()) return; u.heard = 1; A.xp(u, 2); };
  // the rest of them say what they were saying
  const own = () => { const l = []; for (const c of u.D.say || []) { const o = u.D.order || u.D.who.map((_, k) => k); c.forEach((t, k) => { if (o[k % o.length] === i) l.push(t); }); } return l.length ? l[Math.floor(R() * l.length)] : chatter(b); };
  return { first: () => { if (u.won && u.D.thanks) return b.thanked || (b.thanked = i === 0 || R() < 0.3 ? u.D.thanks : u.D.won[Math.floor(R() * u.D.won.length)]); if (!mine) return own(); heard(); return T.text[u.page]; },
    list: () => { if (!mine || u.won) return []; const l = []; if (u.page < last()) l.push({ t: "Go on", s: "", ic: "chat", go: () => { u.page++; heard(); return T.text[u.page]; } }); else for (const o of T.opts || []) if (!o.if || o.if(u)) l.push({ t: o.t, s: o.s, ic: o.ic, p: o.p && o.p(u), go: () => { const r = o.do(u, A); if (u.D.after) u.D.after(u, A); return r; } }); return l; } };
}

/* ---------------------------------------------------------------
   Hands: what meetings.js may do to the world
   --------------------------------------------------------------- */
const hum = (u, x) => Math.hypot(x.x - u.x, x.z - u.z);
const A = {
  xp: (u, k) => H.giveXp(Math.round(k * (2 + u.lvl * 0.9))), coin: (n) => H.giveCoin(Math.round(n)), mat: (k, n) => H.giveMat(k, n), potion: (k) => { H.hero.potions[k]++; emit("say", `A ${{ life: "red", mana: "blue", slow: "deep" }[k]} draught.`); }, spend: (k) => { H.hero.potions[k] = Math.max(0, H.hero.potions[k] - 1); }, heal: () => { H.me.heal(H.me.maxHp); H.me.st.rot = H.me.st.burn = 0; }, mana: () => { H.me.mana = H.stats.maxMana; },
  lucky(u) { const r = R(); if (r < 0.35) finds.found(u.lvl, 0.3); else if (r < 0.6) finds.blank(u.lvl, 1); else if (r < 0.85) A.mat(u.lvl > 14 ? "silver" : "dust", 2); else A.potion("life"); }, /** The nearest thing left behind that you have not opened, put on the compass. */ treasure() { let b = null, bd = 1e9; for (const e of caches.debug.known.values()) if (e.s && !e.empty) { const d = Math.hypot(e.s.x - H.me.x, e.s.z - H.me.z); if (d < bd) { bd = d; b = e.s; } } if (!b) return false; wayTo({ x: b.x, z: b.z, y: height(b.x, b.z), name: "The cross on the map" }); return true; },
  cheer(u, i) { const b = u.who[i]; if (b) { b.happy = 5; b.react = { k: "cheer", t: 2.6 }; } }, pose(u, i, k) { if (u.who[i]) u.who[i].spot.pose = k; }, act(b, k) { if (!b || b.lie != null || b.st.frozen > 0) return; if (k === "cower") { b.react = { k: "huddle", t: 4 }; return; } b.act = { k, t: 0 }; if (k !== "cast") emit("swing", b.hold || "claw", b); }, jolt(b, by) { if (b.lie != null) return; b.stagger = 0.5; b.fig.hitN = (b.fig.hitN || 0) + 1; b.fig.hitP = 0.4; b.fig.hitY = 1.3; b.fig.hitA = wrapA(Math.atan2(-(by.x - b.x), -(by.z - b.z)) - b.face); },
  sound: (b) => emit("thunk", b.x, b.y + 1.2, b.z, "cloth"), clang: (b) => { emit("thunk", b.x, b.y + 1.2, b.z, "metal"); for (let i = 0; i < 5; i++) mote(b.x - Math.sin(b.face) * 0.6, b.y + 1.3, b.z - Math.cos(b.face) * 0.6, (R() - 0.5) * 5, R() * 3, (R() - 0.5) * 5, 0.3, 0.05, 0.01, 9, 1, 0xfff0c0, 0xffa040); }, thunk: (u, k) => emit("thunk", u.x, u.y + 0.4, u.z, k), tune: (u) => { if (u.near < 50) emit("life", "music", u.x, u.y + 1.2, u.z, "lute"); }, howl(b) { if (gap(b, S.me) < 40) emit("howl", b); }, tellLine: (t) => emit("say", t),
  after(u, s, fn) { u.later.push([u.t + s, fn]); }, bark(u, i, t) { const b = u.who[i]; if (!b || b.ghost || b.lie != null || gap(b, S.me) > 26 || b.inTalk) return; b.speaks = 1.4 + t.length * 0.03; emit("bark", b, t); }, puff: (mix, u, a, b, h, n) => { const [x, z] = place(u, a, b); puff(substance(mix), x, u.G(x, z) + h, z, 0.3, 1.8, n, 1); }, fade(u, i) { if (u.who[i]) { u.who[i].going_ = 1; u.who[i].mute = true; } }, talking: (u, i) => !!u.who[i] && u.who[i].chat > 0,
  dist: (b) => (Math.abs(b.y - S.me.y) > 2.5 ? 99 : gap(b, S.me)), far: (b) => gap(b, S.me), distTo: (x, z) => Math.hypot(x - S.me.x, z - S.me.z), stop(b) { b.home = [b.x, b.z]; b.spot.y = b.y; b.gait = 0; b.astray = 0; }, walkTo(b, x, z, v, y) { if (b.child && b.chat > 0) return; if (Math.hypot(b.x - x, b.z - z) > 0.3) b.spot.yaw = Math.atan2(x - b.x, z - b.z); b.home[0] = x; b.home[1] = z; b.gait = v; b.spot.y = y != null ? y : ways.floor(x, b.y, z); b.astray = 0; }, herd(b, x, z) { b.t = 2; b.to = x == null ? null : [x, z]; },
  /** A thing blown along: over the ground, and not through a wall. */
  slide(u, h, dt) { const x = h.x + h.vx * dt, z = h.z + h.vz * dt, y = h.mesh.position.y; world.trace(h.x, y + 0.3, h.z, x, y + 0.3, z, 0.15, 0.15, 0.15, TR); if (TR.fraction < 1 || !u.town && height(x, z) < 0.4) { h.vx *= -1; h.vz *= -1; } else { h.x = x; h.z = z; } h.vx *= 1 - dt; h.vz *= 1 - dt; h.mesh.position.set(h.x, u.G(h.x, h.z) + 0.03 + Math.sin(clamp(h.hop / 0.8, 0, 1) * Math.PI) * 0.7, h.z); h.mesh.rotation.y += dt * 7; },
  rise(u, i) { const b = u.who[i]; b.y = b.spot.y = u.G(b.x, b.z) + 0.05; b.vy = 3.4; b.ground = false; crowd.forget(b.fig); puff(substance({ e: 1 }), b.x, b.y, b.z, 0.5, 2.4, 26, 1); },
  /** Along the streets, from corner to corner: away from you, or nowhere in particular. */
  flee(b, dt, v) { along(b, v, (N) => Math.hypot(N[0] - S.me.x, N[2] - S.me.z) + R() * 3); void dt; }, roam(b, u, v) { along(b, v, () => R()); void u; }
};
function along(b, v, worth) { const T = crowd.streets(b.meet.town && b.meet.town.id); if (!T) return; if (b.node == null) { b.node = T.nearest(b.x, b.z); if (b.node < 0) { b.node = null; return; } } const N = T.nodes[b.node]; if (Math.hypot(N[0] - b.x, N[2] - b.z) < 1 || (b.stuck || 0) > 0.3) { let best = -1, bv = -1; for (const i of T.near[b.node]) { const w = worth(T.nodes[i]) - (i === b.from ? 4 : 0); if (best < 0 || w > bv) { bv = w; best = i; } } if (best >= 0) { b.from = b.node; b.node = best; } b.stuck = 0; } const M = T.nodes[b.node]; A.walkTo(b, M[0], M[2], v, M[1]); }

/* ---------------------------------------------------------------
   Soldiers
   --------------------------------------------------------------- */
const ARM = { sword: { reach: 1.9, sp: 1, k: ["slashR", "slashL", "over"] }, spear: { reach: 2.7, sp: 1.1, k: ["thrust", "thrust", "slashR"] }, greatsword: { reach: 2.4, sp: 0.75, k: ["slashR", "over", "slashL"] }, daggers: { reach: 1.5, sp: 1.5, k: ["slashR", "slashL"] }, bow: { reach: 17, sp: 0.7, k: ["bow"] } }, LAST = 34 /* seconds a fight should take, with nobody helping */;
function enlist(u, b, o) { b.soldier = true; b.hard = o.hard || 1; b.arm = o.f; b.rest = R(); b.neutral = false; b.armour = 0; const hurt = b.hurt; b.hurt = (v, k, from, info) => hurt(from && from.kind === "player" ? 0 : u.near > NEAR ? v * 0.1 : v, k, from, info); /* your fire is not for them */
  b.die = () => { b.dead = false; b.hp = b.maxHp * 0.7; b.st.burn = 0; b.down = 9 + R() * 5; b.act = b.steer = null; if (!u.fell || u.t > u.fell) { u.fell = u.t + 6; const i = u.who.findIndex((q) => q && q !== b && q.soldier && q.lie == null); if (i >= 0) A.bark(u, i, ["Man down!", "Get UP!", "Cover them!"][Math.floor(R() * 3)]); } }; b.heal(b.maxHp); }
const alive = (u) => { const l = []; if (S.net.role === "guest") return S.foes.filter((b) => !b.mine && !b.dead && !b.still && !b.asleep && !b.site && hum(u, b) < 30); /* the host's, wherever they are said to be */ for (const p of u.packs) for (const b of p) if (!b.dead && !b.gone_) l.push(b); return l; }, standing = (u) => u.who.filter((b) => b && b.soldier && b.lie == null && !(b.down > 0) && !b.ghost);
function muster(u) {
  u.called = 1; const [x, z] = place(u, 0, u.D.calm ? 3.6 : 10), lvl = clamp(u.lvl, 1, 60); for (const [k, n] of u.D.foes(u.s.c, u.rnd)) if (foes.KIND[k]) u.packs.push(foes.spawnGroup(k, Q.life < 0.5 ? Math.max(1, Math.ceil(n * 0.7)) : n, x, z, lvl, { slow: true, host: "E" + hashStr(u.id) }));
}
function war(u, dt) {
  if (!u.called && S.net.role !== "guest") { if (u.near < 85 && !u.todo.length) muster(u); return; }
  const L = alive(u), men = standing(u); u.beat -= dt; if (!u.sized && L.length && !foes.due("")) { u.sized = 1; const all = L.reduce((n, b) => n + b.maxHp, 0), fighters = u.who.filter((b) => b.soldier), arms = fighters.reduce((n, b) => n + b.hard, 0), dmg = L[0].dmg; for (const b of fighters) { b.blow = all / arms / LAST * 2.3 /* seconds from one of their blows to the next, and some that miss */ * b.hard; b.maxHp = b.hp = dmg * 15 * b.hard; b.lvl = u.lvl; } }
  for (const b of L) if (!b.fray) b.fray = u;
  if (u.beat < 0) { u.beat = 0.5; if (u.war) for (const b of L) { const T = b.aggro; if (b.move && T && !T.ghost && T.lie == null) continue; const mine = b.lastFrom === S.me && S.time - (b.lastHurt || -99) < 5; let to = null, bd = 1e9; for (const q of men) { const d = gap(q, b) + (q.arm === "bow" ? 6 : 0); if (d < bd) { bd = d; to = q; } } if (mine || S.me && !S.me.dead && gap(S.me, b) < 3.5 && bd > 5) to = S.me; if (to) { if (T !== to) { b.aggro = to; b.state = "idle"; } } else if (T && T.soldier) b.aggro = null; } }
  if (!u.won && u.slain && !L.length && !foes.due("")) { u.won = 1; u.wonAt = u.t; for (const b of u.who) if (b) { b.steer = null; A.stop(b); b.mute = false; b.react = { k: "cheer", t: 2.5 + R() * 2 }; b.happy = 6; if (b.soldier || b.spot.pose === "gasp" || b.spot.pose === "huddle") b.spot.pose = ["armsCrossed", "catchBreath", "fistsHips", "sitGround"][Math.floor(R() * 4)]; } A.after(u, 1.2, () => A.bark(u, 0, u.D.won[Math.floor(R() * u.D.won.length)])); if (u.helped) A.after(u, 2.6, () => { A.coin(12 + u.lvl * 5); A.xp(u, 6); if (R() < 0.4) A.potion("life"); }); }
  if (u.won) return; if (!L.length) { for (const b of men) if (b.steer) { b.steer = null; A.stop(b); } return; }
  if (u.near < 26 && (u.cryT = (u.cryT || 2) - dt) < 0) { u.cryT = 3.5 + R() * 4; const l = u.who.map((b, i) => i).filter((i) => u.who[i] && u.who[i].lie == null); if (l.length) A.bark(u, l[Math.floor(R() * l.length)], u.D.cry[Math.floor(R() * u.D.cry.length)]); }
  if (u.near < NEAR) u.hot = (u.hot || 0) + dt; for (const b of men) fight(u, b, L, dt);
}
function fight(u, b, L, dt) {
  if (b.st.frozen > 0 || b.st.stun > 0 || b.stagger > 0.45) { b.steer = null; return; } let T = b.foe_; if (!T || T.dead || T.gone_ || R() < dt * 0.4) { T = null; let bd = 1e9; for (const q of L) { const d = gap(q, b) + (men_(u, q, b) ? 4 : 0); if (d < bd) { bd = d; T = q; } } b.foe_ = T; } if (!T) return;
  const W = ARM[b.arm], dx = T.x - b.x, dz = T.z - b.z, d = Math.hypot(dx, dz) || 1, reach = W.reach + T.r, far = u.near > NEAR; b.want = Math.atan2(-dx, -dz); b.rest -= dt;
  if (b.act) { const hitAt = b.arm === "bow" ? 0.7 : 0.42; if (b.t0 < hitAt && b.act.t >= hitAt) strike(u, b, T, d, reach, far); b.t0 = b.act.t; b.steer = [dx / d, dz / d, b.arm !== "bow" && d > reach * 0.8 && b.act.t < 0.4 ? 1.6 : 0]; return; }
  if (d < reach && b.rest <= 0 && Math.abs(T.y - b.y) < 3 + (b.arm === "bow" ? 20 : T.fly || 0)) { b.t0 = 0; b.act = { k: W.k[Math.floor(R() * W.k.length)], t: 0, sp: W.sp * 1.25 }; if (b.arm !== "bow") emit("swing", b.arm, b); b.rest = (1.05 + R() * 0.6) / W.sp; return; }
  if (b.circ == null || R() < dt * 0.4) b.circ = R() < 0.5 ? -1 : 1; const close = b.arm === "bow" ? 8 : reach * 0.55, k = d > reach * 0.88 ? 1 : d < close ? -0.8 : 0, s = k ? 0.1 : 0.7 * b.circ; let mx = dx / d * k - dz / d * s, mz = dz / d * k + dx / d * s; for (const q of u.who) if (q && q !== b) { const ex = b.x - q.x, ez = b.z - q.z, e = Math.hypot(ex, ez); if (e < 1.3 && e > 0.01) { mx += ex / e * (1.3 - e); mz += ez / e * (1.3 - e); } }
  if (height(b.x + mx, b.z + mz) < 0.2 || hum(u, b) > 38) { mx = (u.x - b.x) / 10; mz = (u.z - b.z) / 10; } if (k > 0 && (u.town || b.stuck > 0.1 || b.way) && ways.steer(b, T.x, ways.floor(T.x, T.y, T.z), T.z, dt)) { mx = ways.TO[0] - b.x; mz = ways.TO[1] - b.z; } /* round the wagon, not into it */ const l = Math.hypot(mx, mz) || 1; b.steer = [mx / l, mz / l, k > 0 ? 4.6 : k ? 2.4 : 0.9];
}
const men_ = (u, q, b) => u.who.some((o) => o && o !== b && o.soldier && o.foe_ === q);
function strike(u, b, T, d, reach, far) {
  if (S.net.role === "guest") return; const v = (b.blow || 5) / ARM[b.arm].sp * (far ? 0.08 : 1 + Math.max(0, (u.hot || 0) - LAST) * 0.05) /* they find their courage in the end */ * (0.8 + R() * 0.4); if (b.arm === "bow") { const o = [b.x - Math.sin(b.face) * 0.5, b.y + 1.35, b.z - Math.cos(b.face) * 0.5], t = Math.hypot(T.x - o[0], T.z - o[2]) / 42 || 0.1; H.shoot({ x: o[0], y: o[1], z: o[2], vx: (T.x + (T.vx || 0) * t * 0.7 - o[0]) / t, vy: (T.y + T.h * 0.6 - o[1]) / t + 4.75 * t, vz: (T.z + (T.vz || 0) * t * 0.7 - o[2]) / t, by: b, dmg: v }); emit("loosed", 0.6, b); return; }
  if (d < reach + 0.7) T.hurt(v, "blow", b, { x: T.x, y: T.y + T.h * 0.6, z: T.z });
}
on("hurt", (b, v, k, from) => { if (b && b.fray && from && from.kind === "player") { b.helped = true; b.fray.helped = 1; } });
on("slain", (b, from) => { if (!b.fray) return; b.fray.slain++; if (from && from.kind === "player") b.helped = true; });
/* A fire somebody is in trouble with, or was cooking on. */
function doused(u) { S.camps = (S.camps || []).filter((f) => !u.fires.includes(f)); for (const f of u.fires) { emit("hiss", f); puff(substance({ f: 1, w: 1 }), f.x, f.y + 0.4, f.z, 0.5, 2, 18, 1); } u.fires = []; if (u.D.doused) u.D.doused(u, A); else A.bark(u, 0, "...That was my supper."); }
on("blast", (x, y, z, r, s, q, by) => { if (!s || !(s.wet > 0.25) || by && by.kind !== "player") return; for (const u of up.values()) if (u.fires.length && u.fires.some((f) => Math.hypot(f.x - x, f.z - z) < r + 1.4 && Math.abs(f.y - y) < r + 2)) doused(u); });

/* ---------------------------------------------------------------
   Every step
   --------------------------------------------------------------- */
function live(u, dt, me) {
  u.t += dt; u.near = Math.hypot(u.x - me.x, u.z - me.z); if (u.todo.length) { if (myTurn("meet", () => u.todo.shift()()) && !u.todo.length) u.ready = 1; }
  for (let i = 0; i < u.who.length; i++) { const b = u.who[i]; if (!b) continue; const f = b.fig.fade; if (b.going_) { f.value = Math.max(0, f.value - dt * 1.2); if (f.value <= 0) { folk.dismiss(b); u.who[i] = null; } continue; } if (f.value < 1) f.value = S.hurry || u.near > 60 ? 1 : Math.min(1, f.value + dt * 1.4); if (b.act) { b.act.t += dt * (b.act.sp || 1.2); if (b.act.t >= 1) b.act = null; } }
  for (let i = u.later.length - 1; i >= 0; i--) if (u.t >= u.later[i][0]) u.later.splice(i, 1)[0][1](); if (!u.ready) return;
  if (!u.seen && u.near < 16) { u.seen = 1; const m = H.hero.met; m[u.s.k] = Math.min(99, (m[u.s.k] || 0) + 1); if (Object.keys(m).length >= 20) deed("met"); }
  if (u.D.foes) war(u, dt); if (u.D.tick && u.near < 60) u.D.tick(u, dt, A); if (u.fires.length && u.D.blaze && (u.wetT = (u.wetT || 0) - dt) < 0) { u.wetT = 0.4; if (u.fires.every((f) => wetNear(f.x, f.z))) doused(u); }
  // something to overhear, once you are near enough to
  u.hush -= dt; if (u.hush < 0 && u.D.say && u.near < 13 && !(u.D.foes && (u.won || !u.D.calm || alive(u).some((b) => b.aggro))) && !u.did.up && !u.did.stop) {
    const o = u.D.order || u.who.map((_, i) => i), cast = u.D.pair ? [u.who[0], alive(u)[0]] : o.map((i) => u.who[i]), l = u.D.say[u.says++ % u.D.say.length]; u.hush = 7 + l.length * 3 + R() * 8; if (cast.length && cast.every((b) => b && b.x != null && !b.steer)) crowd.converse(cast, false, l);
  }
}
/* A square being thought about: a step or two to a frame, and never before the worker has said where the sealed things round it stand (caches.js). */
function think() { if (!mull) return; const t = performance.now(); do { const r = mull.it.next(); if (r.done) { known.set(mull.id, r.value); mull = null; } } while (mull && performance.now() - t < (S.hurry ? 8 : 1)); }
export function update(dt, me) {
  if (!world || !H.hero || !me) return; for (const u of [...up.values()]) live(u, dt, me); think(); slow -= S.hurry ? 1 : dt; if (slow > 0 || mull) return; slow = 0.2; pending = 0;
  const w = when(S.day, S.clock); if (w !== eighth) { eighth = w; for (const k of [...known.keys()]) if (!up.has(k + "@" + w)) known.delete(k); if (over.size > 400) over.clear(); } // the hour has changed, and so has who is about
  for (const u of [...up.values()]) if (u.near > FAR + 45 || u.near > 75 && !u.id.endsWith("@" + w) || u.near > 60 && !u.town && !u.who.some(Boolean) && u.ready) { over.add(u.id); lower(u); }
  if (S.noWild || S.noMeet || !H.hero.flags.taught || S.mood && S.mood.under) return; const seen = [], rain = S.weather.rain, ci = Math.floor(me.x / CELL), cj = Math.floor(me.z / CELL);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const id = ci + i + "," + (cj + j); if (known.has(id)) { const s = known.get(id); if (s) seen.push(s); continue; } if (caches.told((ci + i + 0.5) * CELL, (cj + j + 0.5) * CELL, CELL / 2)) mull = { id, it: meet(ci + i, cj + j, w, rain, met()) }; pending = 1; return; }
  for (const t of towns.values()) { const n = SLOTS[t.p.t]; if (!n || Math.hypot(t.p.x - me.x, t.p.z - me.z) > t.p.r + 70) continue; const T = crowd.streets(t.p.id); if (!T) continue; const clear_ = (x, z) => !t.spots.some((s) => Math.abs(s.x - x) < 3 && Math.abs(s.z - z) < 3); for (let i = 0; i < n; i++) { const id = t.p.id + ":" + i; if (!known.has(id)) { known.set(id, inTown(t.p, T, i, w, rain, met(), clear_)); return; } const s = known.get(id); if (s) seen.push(s); } }
  if (up.size >= most()) return; let best = null, bd = FAR; for (const s of seen) {
    if (up.has(s.id) || over.has(s.id)) continue; const d = Math.hypot(s.x - me.x, s.z - me.z); if (d > bd || [...up.values()].some((u) => Math.hypot(u.x - s.x, u.z - s.z) < 22 || u.s.k === s.k)) continue; if ([...caches.debug.up.values()].some((c) => Math.hypot(c.s.x - s.x, c.s.z - s.z) < 11)) continue;
    // nobody appears in front of you: far off, or behind you, or behind the curtain
    if (!S.hurry && d < (s.town ? 26 : 48)) { const ahead = (s.x - S.cam.x) * -Math.sin(S.view.yaw) + (s.z - S.cam.z) * -Math.cos(S.view.yaw); if (d < 13 || ahead > -4) continue; } bd = d; best = s; }
  if (best) { pending = 1; myTurn("meet", () => raise(best)); }
}
/** Is there more to put up here? (main.js, rehearse) */
const more = () => pending || [...up.values()].some((u) => u.todo.length); export { more as busy };
/** For the tests. */
export const debug = { up, known, A, raise, lower, /** One of a kind, here. */ show(k, x, z, o) { return raise(Object.assign({ id: "t" + k + "@0", k, x, y: height(x, z), z, a: 0, c: { realm: "hearth", lvl: 3, wet: 99, road: 5 }, realm: "hearth", lvl: 3, seed: 7 }, o)); } };
