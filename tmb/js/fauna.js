/* fauna.js — the wild animals, alive: herds, coveys, skeins and the odd fox, each minding its own business until it minds you.
 *
 * quarry.js says who there is and what they are like, gaits.js has their poses, swarm.js draws every one of a kind in one go.
 * What is here is what goes on in their heads, which is mostly each other. A group shares one alarm: it fills with how near
 * you are, how much noise you make and whether the wind is behind you, and drains when you stop. Half full they lift their
 * heads and look at you; full, they go, each in its own way. Boar, bison and rams have another answer.
 *
 * They are combat.js bodies like anybody, so an arrow, a blade or a lightning bolt finds them with no special case. One that
 * falls is a puff of light and a bundle to pick up. The young have no body at all, nor have those with nothing to give:
 * nothing can touch them. Rare ones come seldom, one at a time, and only a long way from any road; nobody is told.
 *
 * Playing together, each of you has your own animals: they are too many and too skittish to be worth sending, and net.js
 * neither knows nor needs to. The deer that folk.js kept and the rabbits, squirrels and fox life.js drew were moved here.
 *
 * Wilds plug-in (wilds.js). Speaks through emit("life", kind, x, y, z, what), as life.js does. Kept in hero.known:
 * "a:rabbit" seen, "b:rabbit" how many hunted, "a:rabbit*" and "b:rabbit*" for the rare one. */
import { crowdContact } from "./movement.js";
import * as THREE from "three"; import { S, emit, on, turn as myTurn } from "./state.js"; import { scene, Q } from "./gfx.js"; import { height, chunkAt } from "./world/terrain.js"; import { ground, nearPlaces, places, roadLines, roadDist, lands, riverDist, danger } from "./world/geo.js"; import { railDist } from "./world/railroute.js";
import * as swarm from "./swarm.js"; import * as gaits from "./gaits.js"; import * as flesh from "./flesh.js"; import { KINDS, who, leaves } from "./quarry.js"; import { living, gone, wound } from "./combat.js"; import { suffer } from "./magic/react.js"; import { substance } from "./magic/substance.js"; import { mote, puff } from "./magic/magicfx.js"; import { Geo } from "./mesh.js"; import { paint } from "./paint.js"; import { L } from "./surfaces.js"; import { MATS } from "./items.js"; import * as H from "./hero.js"; import { clamp, damp, turnTo, wrapA, TAU } from "./util.js";

const R = Math.random, pickOf = (l) => l[Math.floor(R() * l.length)], far2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), say = (k, b, what) => emit("life", k, b.x, b.y, b.z, what), LIGHT = substance({ l: 1, a: 0.3 });
const herds = [], bundles = []; let live = false, beatT = 0, rareT = 40, age = 0, spent = 0, count = 0, queue = [];

/* ---------------------------------------------------------------
   The land, as an animal reads it
   --------------------------------------------------------------- */
const env = { rain: 0 }, hour = () => { const c = S.clock, n = c < 5 || c > 20.5 ? 1 : c < 6.5 ? 1 - (c - 5) / 1.5 : c > 19 ? (c - 19) / 1.5 : 0; return { night: n, dim: Math.max(0, 1 - Math.abs(c - 6) / 1.6, 1 - Math.abs(c - 19.3) / 1.7) }; };
function survey(x, z) {
  const h = height(x, z), hx = height(x + 2, z) - h, hz = height(x, z + 2) - h, steep = Math.hypot(hx, hz) / 2, g = ground(x, z, h, 1 / Math.hypot(1, steep)); g.h = h; g.steep = steep; g.water = h < 0.2 ? 1 : 0; g.wx = x; g.wz = z; if (h > 0.2 && h < 26) for (let i = 0; i < 8; i++) { const a = i * 0.785, r = i % 2 ? 34 : 18, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; if (height(X, Z) < -0.4) { g.water = 1; g.wx = X; g.wz = Z; break; } }
  g.sea = g.water && riverDist(x, z) > 60 && !lands.some((l) => Math.hypot(l.x - x, l.z - z) < l.r * 1.1); const o = hour(); g.night = o.night; g.dim = o.dim; g.rain = S.weather.rain; return g;
}
/** Somewhere nobody lives. */
const lonely = (x, z) => { for (const p of nearPlaces(x, z)) { const d = Math.hypot(p.x - x, p.z - z), t = p.t; if (d < (t === "city" || t === "town" || t === "village" || t === "academy" || t === "farm" || t === "gate" ? p.r * 1.25 + 26 : t === "lake" ? 0 : Math.min(p.r, 40) * 0.9 + 4)) return false; } return roadDist(x, z) > 7 && railDist(x, z, height(x, z)) > 9; };
/** Far from every road, and further from every town: the only place a rare one is found. */
export function remote(x, z) { for (const p of places) if ((p.t === "city" || p.t === "town" || p.t === "village" || p.t === "academy") && Math.hypot(p.x - x, p.z - z) < 500 + p.r) return false; for (const l of roadLines) for (const q of l.pts) if (Math.abs(q[0] - x) < 262 && Math.abs(q[1] - z) < 262 && Math.hypot(q[0] - x, q[1] - z) < 262) return false; return true; }
/** May one of these stand there? */
function fits(K, x, z, h) { if (h == null) h = height(x, z); if (K.swims) return h < 0.9; if (K.wades) return h > -0.5 && h < 0.9 && Math.abs(height(x + 1, z) - h) + Math.abs(height(x, z + 1) - h) < 0.9; if (h < (K.shore ? 0.12 : 0.35)) return false; return Math.abs(height(x + 1.2, z) - h) + Math.abs(height(x, z + 1.2) - h) < 1.7 * (K.climbs || 1); }
function spotNear(K, x, z, lo, hi, tries) { for (let i = 0; i < (tries || 6); i++) { const a = R() * TAU, r = lo + R() * (hi - lo), X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; if (fits(K, X, Z) && (!K.swims || height(X, Z) < -0.35) && !thick(K, X, Z)) return [X, Z]; } return null; }
/** Down to the water from (x, z) until the bank is as high as wanted. */
function bank(x, z, wx, wz, want) { const l = Math.hypot(wx - x, wz - z) || 1; for (let d = 0; d < l + 4; d += 0.8) { const X = x + (wx - x) / l * d, Z = z + (wz - z) / l * d; if (height(X, Z) < want) return [X, Z]; } return null; }
/* New ones come from the sides or from behind a rise, never into the middle of the picture. */
const unseen = (x, z, r) => r > 62 || (x - S.cam.x) * -Math.sin(S.view.yaw) + (z - S.cam.z) * -Math.cos(S.view.yaw) < r * 0.45 || height((x + S.cam.x) / 2, (z + S.cam.z) / 2) > (S.cam.y + height(x, z)) / 2 + 1.5;

/* ---------------- what frightens them ---------------- */
let bang = null; const loud = (x, z, r) => { if (!bang || r > bang.r) bang = { x, z, r, t: 0.35 }; };
on("cast", (p, c, auto) => { if (!auto && S.me && p.c && p.c.root && !p.c.root.vessel) loud(S.me.x, S.me.z, 20); }); on("blast", (x, y, z) => loud(x, z, 38)); on("hitSome", () => S.me && loud(S.me.x, S.me.z, 14)); on("loosed", () => S.me && loud(S.me.x, S.me.z, 6)); on("thunder", (x, y, z) => { if (R() < 0.3) loud(x || S.cam.x, z || S.cam.z, 60); });
/** How much of itself you give away: 1 is a plain walk. */
function noise(m) { const v = Math.hypot(m.vx, m.vz), q = m.quiet ? m.quiet() : 0; return (m.crouched ? (v < 0.5 ? 0.3 : 0.45) : v < 0.4 ? 0.5 : v < 3 ? 0.8 : v < 8 ? 1.05 : v < 14 ? 1.4 : 1.8) * (1 - q * 0.75); }

/* ---------------------------------------------------------------
   Making them
   --------------------------------------------------------------- */
const cap = () => Math.round(6 + 30 * Q.life), reachOut = () => (Q.life < 0.5 ? 92 : 122), model = (K, m) => gaits.ready(m, Object.assign({ rig: KINDS[K.k].rig }, K.sp));
function one(g, o) {
  const K = g.K, rare = g.rare ? K.rare : null, m = o.m || (rare && rare.m) || K.m; if (!model(K, m)) return null; const base = o.coat || (rare && rare.coat) || pickOf(K.coat || [[1, 1, 1]]), j = 0.95 + R() * 0.1, s = K.s * (o.s || 1) * (0.94 + R() * 0.12);
  const fig = swarm.flock(m, { scale: s, coat: base.map((c) => c * j), soft: 0.36, kind: K.k }), b = { K, g, fig, x: o.x, z: o.z, y: Math.max(K.swims || K.wades ? 0 : -99, height(o.x, o.z)), vx: 0, vy: 0, vz: 0, face: R() * TAU, sp: 0, u: R(), clip: "idle", pose: "idle", t: R() * 4, to: null, home: [o.x, o.z], young: !!o.young, male: !!o.male, rare: !!rare, fade: 0, jit: (R() - 0.5) * 0.7, scale: s, pitch: 0, roll: 0, gy: null, gt: R() * 0.2, stride: 0 };
  if (K.swims || K.wades) { const h = height(b.x, b.z); b.y = K.swims ? Math.max(0, h) : h; } fig.root.rotation.order = "YXZ"; fig.root.position.set(b.x, b.y, b.z); if (rare) fig.tint.value.set(rare.glow[0], rare.glow[1], rare.glow[2], 0.16); scene.add(fig.root); g.b.push(b); count++;
  if (K.got && !b.young) { const lvl = g.lvl, big = s / K.s; living(b, { kind: "folk", team: 0, neutral: true, name: rare ? rare.name : o.name || K.name, r: K.r * big, h: K.h * big, mass: K.mass * big * big, lvl, hp: Math.round((o.hp || K.hp) * (rare ? rare.hp || 2.4 : 1) * (1 + (lvl - 1) * 0.06)), flammable: false }); b.wild = K.k; b.hurt = (v, kind, from, info) => { const got = wound(b, v, kind, from, info); if (got > 0 && !b.dead) struck(b, from); return got; }; b.die = (from) => fall(b, from); }
  return b;
}
/** A group of a kind stood up about (x, z). o: { rare, sky, n } */
function herd(k, x, z, o) {
  o = o || {}; const K = KINDS[k], rare = !!o.rare && !!K.rare, g = { K, rare, b: [], st: "calm", alarm: 0, home: [x, z], homeT: 20 + R() * 40, tick: R() * 0.16, from: null, till: 0, lvl: danger(x, z), sky: false, voice: 4 + R() * 12, hunt: 6 + R() * 14, born: S.time }, n = o.n || (rare ? 1 : K.herd[0] + Math.floor(R() * (K.herd[1] - K.herd[0] + 1))), gap = 1.2 + K.r * 2.2;
  for (let i = 0; i < n; i++) { let X = x, Z = z; for (let t = 0; t < 4; t++) { const a = i * 2.4 + t, r = gap * Math.sqrt(i) * (0.9 + R() * 0.4); X = x + Math.cos(a) * r; Z = z + Math.sin(a) * r; if (o.sky || fits(K, X, Z) && !thick(K, X, Z)) break; X = x + (R() - 0.5) * gap; Z = z + (R() - 0.5) * gap; } if (i && !o.sky && !fits(K, X, Z)) continue; const male = !rare && K.male && i === 0 && R() < K.male.p; one(g, male ? { x: X, z: Z, m: K.male.m, s: K.male.s / K.s, hp: K.male.hp, male, name: K.male.name } : { x: X, z: Z, s: rare ? (K.rare.s || K.s * 1.12) / K.s : 1, coat: !rare && K.hen || undefined }); }
  if (!rare && K.young && !o.sky && n > 1 - (K.k === "boar") && R() < K.young.p) for (let i = 0, q = 1 + Math.floor(R() * Math.min(3, n)); i < q; i++) { const y = one(g, { x: x + (R() - 0.5) * 2, z: z + (R() - 0.5) * 2, m: K.young.m, s: K.young.s * (K.young.m ? 1 : 1), coat: K.young.coat, young: true }); if (y) y.of = g.b[Math.min(g.b.length - 1, K.male && g.b[0].male ? 1 : 0)]; }
  if (!g.b.length) return null; if (o.sky) aloft(g, x, z); herds.push(g); return g;
}
// Herd membership includes non-huntable horses and young animals.
export function contacts(W, p) {
  for (const { K, b: animals } of herds) {
    if (K.rig !== "hoof" && K.rig !== "paw") continue;
    for (const b of animals) {
      if (b.dead || b.ghost || b.dying || b.fade < 0.25) continue;
      const scale = b.scale / K.s, r = K.r * scale;
      crowdContact(W, p, b.x, b.y, b.z, r * 0.5, K.h * scale, b.face, r * 0.8);
    }
  }
}
function drop(b) { const i = b.g.b.indexOf(b); if (i >= 0) { b.g.b.splice(i, 1); count--; } if (b.hp != null && !b.ghost) gone(b); b.ghost = true; b.fig.dispose(); }
const disband = (g) => { for (const b of g.b.slice()) drop(b); const i = herds.indexOf(g); if (i >= 0) herds.splice(i, 1); if (g.rare && sign && sign.g === g) sign = null; };

/* ---------------------------------------------------------------
   Taking fright
   --------------------------------------------------------------- */
const VOICE = { rabbit: ["rabbit"], hare: ["rabbit"], squirrel: ["squirrel"], fox: ["fox"], deer: ["deer"], ibex: ["deer"], horse: ["horse"], boar: ["boar"], bison: ["bison"], sheep: ["sheep"], duck: ["duck"], goose: ["goose"], pheasant: ["pheasant"], partridge: ["bird"], ptarmigan: ["bird"], pigeon: ["bird"], crane: ["crane"], eagle: ["eagle"], badger: ["fox"] };
const cry = (g, b, what) => { const v = VOICE[g.K.k]; if (v) say(v[0], b, what); };
function flee(g, from, why) {
  if (g.st === "flee" || !g.b.length) { g.from = from; return; } g.st = "flee"; g.from = from; g.since = S.time; g.till = S.time + 5 + R() * 3; g.prey = null; const lead = g.b[0]; if (g.K.act === "wing") { cry(g, lead, "burst"); if (!g.K.sits) { g.hd = Math.atan2(-(lead.x - from.x), -(lead.z - from.z)) + (R() - 0.5) * 0.7; g.p = { x: lead.x, y: lead.y, z: lead.z }; g.alt = Math.max(lead.y, 0) + 9 + R() * 7; g.goal = null; } } else cry(g, lead, "flee");
  for (const b of g.b) { b.late = R() * (g.K.sits ? 0.7 : 0.4) + (b.young ? 0.12 : 0); b.to = null; b.hole = 1.6 + R() * 2.2; b.jit = (R() - 0.5) * (g.K.act === "wing" ? 1.6 : 0.8); if (g.K.sits) { b.hd = Math.atan2(-(b.x - from.x), -(b.z - from.z)) + b.jit; b.goal = null; } } void why;
  // one kind bolting is news to the rest
  for (const q of herds) if (q !== g && q.st === "calm" && !q.sky && Math.hypot(q.b[0].x - lead.x, q.b[0].z - lead.z) < 24) q.alarm = Math.max(q.alarm, 0.45);
}
/** Hit, and still standing. */
function struck(b, from) { const g = b.g; if (!from || from.x == null) return; if (g.sky) { g.alt += 12; g.v *= 1.25; return; } if ((g.K.act === "stand" || b.male && g.K.male.stand) && from === S.me && b.hp > b.maxHp * 0.3) { b.mad = { st: "warn", t: 0.35, n: 0 }; g.st = "stand"; g.from = from; return; } b.mad = null; if (g.st === "stand" && g.b.some((q) => q.mad)) return; g.st = g.st === "flee" ? "flee" : "calm"; flee(g, { x: from.x, z: from.z, who: from }, "hurt"); }
/** What the group makes of the world, about six times a second. */
function sense(g, dt) {
  const K = g.K, me = S.me, A = g.b; let d = 1e9, near = null; if (me && !me.dead) for (const b of A) { const q = Math.hypot(b.x - me.x, b.z - me.z); if (q < d) { d = q; near = b; } } g.d = d; if (g.sky) return; let threat = null, push = 0;
  if (near && Math.abs(near.y - me.y) < 40) { const w = S.weather.wind, wl = Math.hypot(w[0], w[1]) || 1, down = ((near.x - me.x) * w[0] + (near.z - me.z) * w[1]) / ((d || 1) * wl), sleep = near.pose === "sleep" ? 0.55 : 1, r = K.see * (g.rare ? 1.55 : 1) * noise(me) * (1 + 0.3 * down * Math.min(1, S.weather.gust || 0.6)) * (1 - S.weather.rain * 0.18) * sleep; g.r = r; if (d < r) { push = 0.5 + 2.2 * (1 - d / r); if (d < r * 0.45) push = 9; threat = { x: me.x, z: me.z, who: me }; } }
  if (bang) { const q = Math.hypot(A[0].x - bang.x, A[0].z - bang.z); if (q < bang.r) { push = 9; threat = { x: bang.x, z: bang.z }; } } if (!threat || push < 9) for (const f of S.foes) if (!f.dead && !f.still && Math.abs(f.x - A[0].x) < 15 && Math.abs(f.z - A[0].z) < 15) { push = 9; threat = { x: f.x, z: f.z, who: f }; break; }
  g.alarm = clamp(g.alarm + (push ? push * dt : -0.3 * dt), 0, 1.2); if (threat) g.from = threat;
  if (g.st === "calm" || g.st === "stare" || g.st === "stalk") { if (g.alarm > 1 && g.from) { if (K.act === "stand" && g.from.who === me && !g.rare || K.act === "stand" && g.rare && g.from.who === me) { g.st = "stand"; near.mad = { st: "warn", t: 1.5, n: 0 }; cry(g, near, "call"); } else flee(g, g.from); } else if (g.alarm > 0.3 && g.st !== "stare" && g.from) { g.st = "stare"; if (K.k === "fox") cry(g, A[0], "call"); } else if (g.st === "stare" && g.alarm < 0.08) g.st = "calm"; }
  else if (g.st === "flee" && S.time > g.till && !A.some((b) => b.fly)) { if (d > Math.max(K.see * 1.5, 16)) { g.st = "calm"; g.alarm = 0.2; const c = A[0]; g.home = [c.x, c.z]; for (const b of A) { b.home = [b.x, b.z]; b.t = 1 + R() * 2; b.pose = "alert"; b.to = null; } } else g.till = S.time + 1.5; }
  else if (g.st === "stand" && !A.some((b) => b.mad)) { g.st = "calm"; g.alarm = 0; }
}

/* ---------------------------------------------------------------
   One of them, one step
   --------------------------------------------------------------- */
const BARK = { oak: 1, round: 1, birch: 1, willow: 1, pine: 1, gold: 1, dead: 1, dark: 1 };
function trunkBy(x, z, r) { const c = chunkAt(x, z); if (!c || !c.flora) return null; let best = null, bd = r; for (const f of c.flora) if (BARK[f[0]]) { const d = Math.hypot(f[1] - x, f[2] - z); if (d < bd) { bd = d; best = f; } } return best; }
/** Is there a bush, a boulder or a trunk where this one would be standing? Rabbits do not mind. */
const THICK = Object.assign({ bush: 1.05, boulder: 1, rock: 0.7, log: 0.8, stump: 0.4 }, Object.fromEntries(Object.keys(BARK).map((k) => [k, 0.45])));
function thick(K, x, z) { if (K.r < 0.45 || K.swims) return false; const c = chunkAt(x, z); if (!c || !c.flora) return false; for (const f of c.flora) { const t = THICK[f[0]]; if (t && Math.abs(f[1] - x) < 3 && Math.abs(f[2] - z) < 3 && Math.hypot(f[1] - x, f[2] - z) < t * f[3] + K.r * 0.9) return true; } return false; }
/** Turn from what cannot be crossed: water, a cliff, a tree. */
function steer(b, a) { const K = b.K, D = 2.2 + b.sp * 0.28, sp = b.sp; for (const o of [0, 0.6, -0.6, 1.3, -1.3, 2.1, -2.1]) { const q = a + (b.side || 1) * o, x = b.x - Math.sin(q) * D, z = b.z - Math.cos(q) * D; if (fits(K, x, z) && (Math.abs(o) > 1.5 || sp < 1 || !thick(K, x, z))) { if (o) b.side = Math.sign(o) * (b.side || 1); return q; } } return a + Math.PI; }
function calm(b, dt) {
  const g = b.g, K = b.K; b.t -= dt; const o = g.now, asleep = K.up === "day" && o.night > 0.55 || K.up === "night" && o.night < 0.3;
  if (b.of && b.of.g === g && !b.of.ghost && far2(b, b.of) > 3.5 + b.of.K.r * 2) { b.to = [b.of.x + (b.jit) * 3, b.of.z + b.jit * 2]; b.brisk = 1.8; }
  if (b.t < 0) {
    b.t = 2.5 + R() * 6; b.brisk = 1; const u = R(), roam = 3 + K.r * 5; if (asleep && !b.rare) { b.pose = "sleep"; b.to = null; b.t = 12 + R() * 20; }
    else if (b.young && u < 0.35) { b.to = [b.home[0] + (R() - 0.5) * 9, b.home[1] + (R() - 0.5) * 9]; b.brisk = 3.4; b.t = 2; b.pose = "idle"; } else if (u < (K.swims ? 0.2 : 0.48)) b.pose = K.k === "eagle" ? "idle" : "graze"; else if (u < 0.66) b.pose = "idle"; else if (u < 0.72) b.pose = K.swims ? "idle" : "alert"; else if (u < 0.76 && K.rig !== "wing" && K.rig !== "crab" && !b.rare && o.night < 0.5) { b.pose = "sleep"; b.t = 9 + R() * 14; } else { b.to = [b.home[0] + (R() - 0.5) * 2 * roam, b.home[1] + (R() - 0.5) * 2 * roam]; b.pose = R() < 0.6 ? "graze" : "idle"; }
  }
  if (!b.to) return go(b, dt, b.face, 0); const dx = b.to[0] - b.x, dz = b.to[1] - b.z, d = Math.hypot(dx, dz); if (d < 0.5 + b.sp * 0.1) { b.to = null; return go(b, dt, b.face, 0); } const X = b.x + dx / d * 1.4, Z = b.z + dz / d * 1.4; if (!fits(K, X, Z) || b.of == null && thick(K, X, Z) && !thick(K, b.x, b.z)) { b.to = null; return go(b, dt, b.face, 0); } const V = K.v[0] * (b.brisk || 1); go(b, dt, Math.atan2(-dx, -dz), V);
}
/** The herd's own business: moving on, going down to drink, a voice now and then, and what a fox is thinking. */
function idle(g, dt) {
  const K = g.K, A = g.b, c = A[0]; g.homeT -= dt; g.voice -= dt; if (g.voice < 0) { g.voice = 9 + R() * 22; if (g.now.night < 0.6 || K.up !== "day") cry(g, pickOf(A), "call"); }
  if (g.homeT < 0) { g.homeT = 30 + R() * 45; let to = null; if (!g.drank && !K.swims && K.rig === "hoof") for (let i = 0; i < 8 && !to; i++) { const a = i * 0.785, X = c.x + Math.cos(a) * 26, Z = c.z + Math.sin(a) * 26; if (height(X, Z) < -0.3) to = bank(c.x, c.z, X, Z, 0.5); } if (to) { g.drank = 1; } else to = spotNear(K, c.x, c.z, 9, 22, 5); if (to && lonely(to[0], to[1])) { g.home = to; for (const b of A) { const r = 1 + K.r * 3, h = [to[0] + (R() - 0.5) * r * 2, to[1] + (R() - 0.5) * r * 2]; b.home = fits(K, h[0], h[1]) && !thick(K, h[0], h[1]) ? h : to; if (b.pose !== "sleep") { b.to = b.home.slice(); b.brisk = 1.25; b.t = 12 + R() * 6; b.pose = "graze"; } } } }
  if (K.hunts) { g.hunt -= dt; if (g.hunt < 0) { g.hunt = 9 + R() * 12; let best = null, bd = 48; for (const q of herds) if (K.hunts.includes(q.K.k) && !q.sky && !q.rare && q.st === "calm") { const d = far2(q.b[0], c); if (d < bd) { bd = d; best = q; } } if (best) { g.st = "stalk"; g.prey = best; g.till = S.time + 40; } } }
}
function stalk(b, dt) { const g = b.g, q = g.prey; if (g.chase) { if (S.time > g.chase || !q || !q.b.length) { g.chase = 0; g.prey = null; g.st = "calm"; b.pose = "alert"; b.to = null; b.t = 5; b.home = [b.x, b.z]; g.hunt = 40 + R() * 40; return go(b, dt, b.face, 0); } const p = q.b[0]; return go(b, dt, steer(b, Math.atan2(-(p.x - b.x), -(p.z - b.z))), b.K.v[1] * 0.8); } if (!q || !q.b.length || q.st === "flee" || S.time > g.till) { g.st = "calm"; g.prey = null; b.pose = "alert"; b.to = null; b.t = 3; b.home = [b.x, b.z]; return go(b, dt, b.face, 0); } let p = q.b[0]; for (const o of q.b) if (far2(o, b) < far2(p, b)) p = o; const d = far2(p, b); if (d < 6.5) { g.chase = S.time + 2.8; flee(q, { x: b.x, z: b.z, who: b }); return; } const wait = p.pose === "alert" || Math.sin(S.time * 0.9 + b.jit * 9) > 0.55; b.pose = "alert"; go(b, dt, steer(b, Math.atan2(-(p.x - b.x), -(p.z - b.z))), wait ? 0 : b.K.v[0] * (d > 16 ? 1.2 : 0.62)); }
function bolt(b, dt) {
  const g = b.g, K = b.K, f = g.from && g.from.who && !g.from.who.dead ? g.from.who : g.from || b; if (b.late > 0) { b.late -= dt; b.pose = "alert"; return go(b, dt, b.face, 0); } const d = Math.hypot(b.x - f.x, b.z - f.z), act = K.act, ran = S.time - g.since;
  if (act === "tuck") { b.pose = "tuck"; if (g.alarm > 0.5) g.till = S.time + 3; return go(b, dt, b.face, 0); }
  if (act === "tree") { if (!b.tree) { const t = trunkBy(b.x, b.z, 22); b.tree = t ? [t[1], t[2]] : [0, 0, 1]; } if (!b.tree[2]) { const dx = b.tree[0] - b.x, dz = b.tree[1] - b.z, l = Math.hypot(dx, dz); if (l < 0.5 || b.up) { b.up = (b.up || 0) + dt * 3.4; b.pose = "run"; b.clip = "run"; b.u += dt * 4; b.face = Math.atan2(-dx, -dz); b.climb = 1; if (b.up > 4.2) b.leave = 1; return; } return go(b, dt, Math.atan2(-dx, -dz), K.v[1]); } }
  if (act === "earth" && ran > b.hole && d > 11 && !b.rare || act === "sidle" && height(b.x, b.z) < 0.2) { if (!b.leave) { b.leave = 1; if (act === "sidle") say("frog", b, "plop"); else for (let i = 0; i < 7; i++) mote(b.x, b.y + 0.1, b.z, (R() - 0.5) * 1.6, 0.6 + R(), (R() - 0.5) * 1.6, 0.6, 0.1, 0.2, 2, 1, 0x9a8260, 0x7a6446, 0.6); } return go(b, dt, b.face, 1); }
  b.want = b.want == null ? 0 : b.want - dt; if (b.want <= 0) { b.want = 0.16 + R() * 0.1; let a = Math.atan2(-(b.x - f.x), -(b.z - f.z)) + b.jit; if (K.rig === "hop") a += Math.sin(S.time * 3.1 + b.jit * 20) * 0.75; if (act === "sidle") { let low = 9; for (let i = 0; i < 6; i++) { const q = i * 1.05, h = height(b.x - Math.sin(q) * 5, b.z - Math.cos(q) * 5); if (h < low) { low = h; a = q; } } b.dir = a; } else b.dir = steer(b, a); }
  go(b, dt, b.dir == null ? b.face : b.dir, K.v[1] * (b.rare ? 1.18 : 1) * (b.young ? 0.94 : 1) * (0.96 + b.jit * 0.08));
}
/* A quarrel: it tells you, then it comes, then it thinks about it. Three times is enough for anybody. */
function quarrel(b, dt) {
  const m = b.mad, me = S.me, K = b.K; if (!me || me.dead) { b.mad = null; return go(b, dt, b.face, 0); } const d = Math.hypot(me.x - b.x, me.z - b.z), to = Math.atan2(-(me.x - b.x), -(me.z - b.z)); m.t -= dt; if (d > 34) { b.mad = null; return; }
  if (m.st === "warn") { b.pose = K.rig === "hoof" ? "paw" : "alert"; b.face = turnTo(b.face, to, dt * 4); if (d > 15 && !(S.time - (b.lastHurt || -9) < 4)) { b.mad = null; b.g.alarm = 0.2; return go(b, dt, b.face, 0); } if (m.t < 0) { m.st = "charge"; m.t = 1.1 + d / 11; m.hit = 0; m.a = to; cry(b.g, b, "call"); } return go(b, dt, b.face, 0); }
  if (m.st === "charge") { m.a = turnTo(m.a, to, dt * (d > 4 ? 1.7 : 0)); b.ram = 1; go(b, dt, m.a, K.v[1] * 1.22); if (!m.hit && d < b.r + me.r + 0.75 && Math.abs(me.y - b.y) < 1.7) { m.hit = 1; const l = d || 1; me.hurt((K.hits || 7) * (b.rare ? 1.7 : 1) * (1 + (b.lvl - 1) * 0.1), "blow", b); if (me.shove) me.shove((me.x - b.x) / l * 6, 3, (me.z - b.z) / l * 6); m.t = Math.min(m.t, 0.45); } const x = b.x - Math.sin(m.a) * 2.4, z = b.z - Math.cos(m.a) * 2.4; if (m.t < 0 || !fits(K, x, z)) { b.ram = 0; m.st = "rest"; m.t = 1.3 + R(); m.n++; } return; }
  b.pose = "alert"; b.face = turnTo(b.face, to, dt * 2.2); go(b, dt, b.face, 0); if (m.t < 0) { if (m.n >= 3 || d > 22) { b.mad = null; } else { m.st = "warn"; m.t = 0.9; } }
}
/** Its feet: turned towards `a`, brought to speed `v`, set down on the ground. */
function go(b, dt, a, v) {
  const K = b.K; b.sp = damp(b.sp, v, v > b.sp ? (v > K.v[0] * 2 ? 5 : 3) : 6, dt); if (v > 0.05) b.face = turnTo(b.face, K.rig === "crab" ? a + Math.PI / 2 : a, dt * (v > K.v[0] * 2 ? 7 : 3.2)); const q = K.rig === "crab" ? a : b.face; if (b.sp > 0.03) { b.x -= Math.sin(q) * b.sp * dt; b.z -= Math.cos(q) * b.sp * dt; }
}
function feet(b, dt, d) {
  const K = b.K; if (b.vx || b.vz) { const k = Math.exp(-4 * dt); b.x += b.vx * dt; b.z += b.vz * dt; b.vx *= k; b.vz *= k; if (Math.abs(b.vx) + Math.abs(b.vz) < 0.05) b.vx = b.vz = 0; }
  b.gt -= dt; if (b.gy == null || b.gt < 0 && (b.sp > 0.03 || b.vx || b.vz)) { b.gt = d < 40 ? 0.05 : 0.14; const h = height(b.x, b.z); b.gy = h; b.wet = h < 0; if (K.rig !== "wing" && d < 60) { const l = 0.45 * b.scale + K.r * 0.6; b.lean = Math.atan2(height(b.x - Math.sin(b.face) * l, b.z - Math.cos(b.face) * l) - h, l); } }
  const g = K.swims ? Math.max(0, b.gy) : b.gy; if (b.vy > 0.6 || b.y > g + 0.6) { b.vy -= 17 * dt; b.y += b.vy * dt; if (b.y <= g) { b.y = g; b.vy = 0; } } else { b.vy = 0; b.y = damp(b.y, g, 14, dt); } b.pitch = damp(b.pitch, clamp(b.lean || 0, -0.7, 0.7) * (K.rig === "wing" ? 0 : 0.85), 7, dt); b.roll = damp(b.roll, 0, 6, dt);
}

/* ---------------- the ones with wings ---------------- */
function aloft(g, x, z) { const K = g.K, me = S.me || S.cam; g.sky = true; g.st = "sky"; g.alt = Math.max(height(x, z), 0) + (K.high || 14) * (0.8 + R() * 0.5); g.v = K.v[1] * (K.soars ? 0.7 : 0.85); g.hd = Math.atan2(-(me.x - x), -(me.z - z)) + (R() - 0.5) * 0.7; g.p = { x, y: g.alt, z }; g.c = [me.x + (R() - 0.5) * 60, me.z + (R() - 0.5) * 60]; g.wr = 16 + R() * 16; g.wd = R() < 0.5 ? 1 : -1; g.b.forEach((b, i) => { b.fly = true; b.y = g.alt; b.x = x + (R() - 0.5) * 6; b.z = z + (R() - 0.5) * 6; b.off = offOf(K, i); }); }
const offOf = (K, i) => (K.vee ? [((i + 1) >> 1) * (i % 2 ? 1.7 : -1.7), ((i + 1) >> 1) * 1.5, 0] : [(R() - 0.5) * 8, (R() - 0.5) * 8, (R() - 0.5) * 3]);
/** Where the whole flock is heading: one point in the air that they all follow. */
function lead(g, dt) {
  const K = g.K, p = g.p; if (!p) return; const V = g.sky ? g.v : K.v[1];
  if (g.sky) { if (K.wheel) { const a = Math.atan2(p.z - g.c[1], p.x - g.c[0]) + g.wd * 0.55, X = g.c[0] + Math.cos(a) * g.wr, Z = g.c[1] + Math.sin(a) * g.wr; g.hd = turnTo(g.hd, Math.atan2(-(X - p.x), -(Z - p.z)), dt * 1.5); g.c[0] += Math.sin(g.born) * 0.8 * dt; g.c[1] += Math.cos(g.born) * 0.8 * dt; } else g.hd += Math.sin(S.time * 0.13 + g.born) * 0.03 * dt; }
  else { g.look = (g.look || 0) - dt; if (!g.goal && g.look < 0 && S.time - g.since > 5) { g.look = 0.5; const me = S.me || p; for (let i = 0; i < 5 && !g.goal; i++) { const a = g.hd + (R() - 0.5) * 2.4, r = 20 + R() * 50, X = p.x - Math.sin(a) * r, Z = p.z - Math.cos(a) * r, h = height(X, Z); if (Math.hypot(X - me.x, Z - me.z) > K.see * 1.7 && fits(K, X, Z, h) && (!K.swims || h < -0.4) && lonely(X, Z)) g.goal = [X, Z]; } if (g.goal) for (const b of g.b) { const s = spotNear(K, g.goal[0], g.goal[1], 0.5, 2 + K.r * 7, 5) || g.goal; b.goal = s; } else g.hd += 0.5; } if (g.goal) { const d = Math.hypot(g.goal[0] - p.x, g.goal[1] - p.z); g.hd = turnTo(g.hd, Math.atan2(-(g.goal[0] - p.x), -(g.goal[1] - p.z)), dt * 1.6); void d; } }
  p.x -= Math.sin(g.hd) * V * dt; p.z -= Math.cos(g.hd) * V * dt; p.y = damp(p.y, g.alt, g.sky ? 0.5 : 0.9, dt);
}
function wingbeat(b, dt, d) {
  const g = b.g, K = b.K; let tx, ty, tz, V = K.v[1] * (b.rare ? 1.12 : 1), land = null;
  if (g.sky || !K.sits && !b.goal) { const p = g.p, o = b.off || (b.off = offOf(K, g.b.indexOf(b))), s = Math.sin(g.hd), c = Math.cos(g.hd); tx = p.x + o[0] * c + o[1] * s; tz = p.z - o[0] * s + o[1] * c; ty = p.y + o[2] + Math.sin(S.time * 0.7 + b.jit * 9) * 0.5; if (g.sky) V = g.v * 1.35; }
  else if (b.goal) { land = b.goal; tx = land[0]; tz = land[1]; const h = Math.max(K.swims ? 0 : -9, height(tx, tz)), l = Math.hypot(tx - b.x, tz - b.z); ty = h + Math.min(12, l * 0.34); if (l < 9) V *= 0.35 + l / 14; if (l < 1 && b.y - h < 1) { b.fly = false; b.y = h; b.gy = null; b.goal = null; b.off = null; b.vx = b.vy = b.vz = 0; b.sp = 0; b.home = [b.x, b.z]; b.to = null; b.pose = "alert"; b.t = 1.5 + R() * 2; if (K.swims && height(b.x, b.z) < 0) { emit("splash", b.x, b.z); for (let i = 0; i < 6; i++) mote(b.x, 0.05, b.z, (R() - 0.5) * 1.6, 1.2 + R(), (R() - 0.5) * 1.6, 0.5, 0.05, 0.02, 7, 0, 0xffffff, 0xbfe4ff, 0.8); } if (!g.b.some((q) => q.fly)) { g.p = null; g.home = [b.x, b.z]; g.till = 0; } return; } }
  else { const ran = S.time - g.since; tx = b.x - Math.sin(b.hd) * 10; tz = b.z - Math.cos(b.hd) * 10; ty = Math.max(0, height(b.x, b.z)) + Math.min(5.5, 1 + ran * 3); if (ran > 3.2 + b.jit) { b.goal = spotNear(K, tx, tz, 2, 16, 4); if (!b.goal) b.hd += 0.6; } }
  const dx = tx - b.x, dy = ty - b.y, dz = tz - b.z, l = Math.hypot(dx, dy, dz) || 1, v = Math.min(V, l * (g.sky ? 1.6 : 2.4)), e = 1 - Math.exp(-(land ? 2.6 + 16 / (l + 1) : 1.9) * dt), up = S.time - (b.took || 0) < 0.8; if (!b.took) { b.took = S.time; b.vy = 4 + R() * 1.5; } b.vx += (dx / l * v - b.vx) * e; b.vy += (dy / l * v * (up ? 1.6 : 1) - b.vy) * e; b.vz += (dz / l * v - b.vz) * e; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  b.gt -= dt; if (b.gt < 0) { b.gt = 0.2; b.gy = Math.max(0, height(b.x, b.z)); } if (b.gy != null && b.y < b.gy + (land ? 0 : 0.5)) { b.y = b.gy + (land ? 0 : 0.5); if (b.vy < 0) b.vy = 0; } const w = Math.atan2(-b.vx, -b.vz), turn = wrapA(w - b.face); if (Math.abs(b.vx) + Math.abs(b.vz) > 0.4) b.face = turnTo(b.face, w, dt * 5); b.roll = damp(b.roll, clamp(turn * 1.6, -0.8, 0.8), 4, dt); b.pitch = damp(b.pitch, clamp(b.vy * 0.075, -0.45, 0.6), 5, dt);
  const soar = K.soars && Math.sin(S.time * 0.45 + b.jit * 8) > -0.55 || !up && b.vy < -1.2 && l > 5 || !up && !K.vee && Math.sin(S.time * 1.7 + b.jit * 30) > 0.72; b.clip = soar ? "glide" : "fly"; b.u += dt * (soar ? 0.3 : (up ? 1.7 : 1) * (K.r > 0.5 ? 2.2 : K.k === "crane" ? 2.3 : K.k === "goose" ? 3 : 5.6)); void d;
}

/* ---------------- the end of one ---------------- */
function fall(b, from) { gone(b); b.dying = 0.0001; b.mad = null; b.once = true; const g = b.g, mine = from && from === S.me; for (let i = 0; i < 14; i++) mote(b.x + (R() - 0.5) * b.r, b.y + b.h * (0.2 + R() * 0.7), b.z + (R() - 0.5) * b.r, (R() - 0.5) * 1.8, 0.4 + R() * 1.2, (R() - 0.5) * 1.8, 0.9 + R() * 0.5, 0.05, 0.02, b.K.rig === "wing" ? 0.4 : 0, 0, b.rare ? 0xfff0c0 : 0xffffff, 0xe8dcc0, 0.9); if (mine) { const got = leaves(b, R); b.got = got; } if (!g.sky) { g.st = g.st === "stand" ? "calm" : g.st; if (b.K.act === "stand" && g.b.some((q) => q.mad && q !== b)) { g.st = "stand"; return; } if (g.st !== "flee") flee(g, { x: from && from.x != null ? from.x : b.x + 1, z: from && from.z != null ? from.z : b.z, who: from && from.x != null ? from : null }); } }
function dying(b, dt) {
  const air = b.y - Math.max(b.K.swims ? 0 : -99, b.gy == null ? (b.gy = height(b.x, b.z)) : b.gy); b.clip = "dead"; if (b.fly || air > 0.8) { b.vy = Math.max(-16, b.vy - 16 * dt); b.y += b.vy * dt; b.x += b.vx * 0.5 * dt; b.z += b.vz * 0.5 * dt; b.roll += dt * 5; b.gy = height(b.x, b.z); if (b.y <= Math.max(0, b.gy)) { b.y = Math.max(0, b.gy); b.fly = false; b.roll = wrapA(b.roll); } return; } b.roll = damp(b.roll, 0, 9, dt); if (b.K.rig === "wing") b.pitch = damp(b.pitch, 0, 9, dt); // it stops tumbling where it is, and settles from there
  b.dying += dt; b.fig.u = clamp(b.dying / 0.55, 0, 1); b.u = b.fig.u; b.sp = 0; if (b.dying > (b.fig.body && flesh.fallen(b.fig.body) ? 1.7 : 0.75)) b.fade = Math.max(0, b.fade - dt * 2.4); if (b.fade <= 0) { puff(LIGHT, b.x, b.y + 0.3, b.z, 0.25, 0.8, b.rare ? 22 : 8); if (b.got && Object.keys(b.got).length) bundle(b); const g = b.g; drop(b); if (!g.b.length) disband(g); }
}
/* ---------------- what is left: something tied up in a cloth ---------------- */
let sack = null, sackN = 0; const _m = new THREE.Matrix4(), _c = new THREE.Color();
function sacks() { const g = new Geo().on(L.linen).loft([[0, 0.1], [0.04, 0.17], [0.13, 0.18], [0.2, 0.11], [0.235, 0.05], [0.27, 0.075], [0.31, 0.1]].map(([y, k], i) => ({ x: 0, y, z: 0, rx: k, rz: k * 0.94, c: i > 3 ? 0xc8b48c : 0xb89c70 })), 11, { open: true }).tube(Array.from({ length: 9 }, (_, i) => ({ p: [Math.cos(i / 8 * TAU) * 0.055, 0.236, Math.sin(i / 8 * TAU) * 0.055], r: 0.014, c: 0x7a4a34 })), 5).on(0); sack = new THREE.InstancedMesh(g.build(), paint({ local: true, rim: 0.6, double: true }), 16); sack.setColorAt(0, _c.set(0xffffff)); sack.frustumCulled = false; sack.matrixAutoUpdate = false; sack.castShadow = true; sack.count = 0; sack.visible = false; scene.add(sack); }
function bundle(b) { const h = Math.max(0, height(b.x, b.z)); if (bundles.length >= 16) take(bundles[0]); bundles.push({ x: b.x, y: Math.max(h, 0), z: b.z, got: b.got, rare: b.rare, k: b.K.k, t: 0, lvl: b.lvl, big: b.maxHp }); }
function take(q) {
  const i = bundles.indexOf(q); if (i < 0) return; bundles.splice(i, 1); const h = H.hero; if (!h) return; for (const k in q.got) { H.giveMat(k, q.got[k]); emit("gathered", k, q.got[k], q.x, q.y, q.z); if (!h.known["m:" + k]) { h.known["m:" + k] = 1; emit("say", MATS[k][0] + ". " + MATS[k][1]); } } H.giveXp((3 + Math.min(20, q.big * 0.12) + h.lvl * 0.5) * (q.rare ? 6 : 1));
  const id = "b:" + q.k + (q.rare ? "*" : ""); h.known[id] = (h.known[id] || 0) + 1; for (let n = 0; n < (q.rare ? 22 : 8); n++) mote(q.x, q.y + 0.3, q.z, (R() - 0.5) * 1.6, 0.8 + R() * 1.4, (R() - 0.5) * 1.6, 0.8, 0.05, 0.01, 1, 0, 0xffffff, q.rare ? 0xffe08a : 0xe8d8b0, 0.9);
}
function gatherUp(dt) {
  const me = S.me; sackN = 0; for (let i = bundles.length - 1; i >= 0; i--) { const q = bundles[i], d = Math.hypot(me.x - q.x, me.z - q.z); q.t += dt; if (q.t > 0.35 && !me.dead && (d < 1.9 && Math.abs(me.y - q.y) < 2.6 || q.t > 75 || d > 130)) { take(q); continue; } /* nobody loses a supper to a cliff: left long enough it comes to you anyway */ const s = Math.min(1, q.t * 4) * (q.rare ? 1.35 : 1.05); _m.makeRotationY(q.x * 7 + Math.sin(q.t * 1.4) * 0.12).scale(_v.set(s, s, s)).setPosition(q.x, q.y + (height(q.x, q.z) < 0 ? Math.sin(q.t * 1.6) * 0.04 - 0.08 : 0), q.z); sack.setMatrixAt(sackN, _m); sack.setColorAt(sackN++, _c.set(q.rare ? 0xfff0c0 : 0xffffff)); if (d < 60 && R() < dt * (q.rare ? 9 : 3.5)) mote(q.x + (R() - 0.5) * 0.4, q.y + 0.25, q.z + (R() - 0.5) * 0.4, 0, 0.35, 0, 1.1, 0.045, 0.01, 0, 0, 0xffffff, q.rare ? 0xffd870 : 0xfff0c8, 0.9); }
  sack.count = sackN; sack.visible = sackN > 0; if (sackN) { sack.instanceMatrix.needsUpdate = true; sack.instanceColor.needsUpdate = true; }
}
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _q = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0), _s = new THREE.Vector3();

/* ---------------------------------------------------------------
   The rare ones
   --------------------------------------------------------------- */
let sign = null, prints = null; const PRINTS = 36;
/** A trail of faint prints that somebody walking past might wonder about, leading to where it is. */
function footprint(x, z, a, side) { const h = height(x, z); if (h < 0.3) return; const X = x + Math.cos(a) * side * 0.12, Z = z - Math.sin(a) * side * 0.12, y = height(X, Z); _n.set(-(height(X + 0.4, Z) - y) / 0.4, 1, -(height(X, Z + 0.4) - y) / 0.4).normalize(); _q.setFromUnitVectors(_up, _n); _m.compose(_v.set(X, y + 0.035, Z), _q.multiply(_q2.setFromAxisAngle(_up, a)), _s.set(1, 1, 1)); prints.setMatrixAt(sign.i % PRINTS, _m); sign.i++; prints.count = Math.min(PRINTS, sign.i); prints.instanceMatrix.needsUpdate = true; } const _q2 = new THREE.Quaternion();
function mark(g) {
  const c = g.b[0], me = S.me || c, G = g.K.rare.glow; if (!prints) { const q = new THREE.CircleGeometry(0.055, 9); q.rotateX(-Math.PI / 2); q.scale(0.8, 1, 1.35); prints = new THREE.InstancedMesh(q, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2 }), PRINTS); prints.frustumCulled = false; prints.matrixAutoUpdate = false; scene.add(prints); } prints.material.color.setRGB(G[0] * 0.42, G[1] * 0.42, G[2] * 0.42); prints.count = 0; prints.visible = true; sign = { g, i: 0, last: [c.x, c.z], t: 3, side: 1 }; if (g.sky || g.K.swims) return;
  let a = Math.atan2(me.x - c.x, me.z - c.z) + (R() < 0.5 ? 0.5 : -0.5), x = c.x, z = c.z; for (let i = 0; i < PRINTS - 8; i++) { a += Math.sin(i * 0.4) * 0.09; x += Math.sin(a) * 1.35; z += Math.cos(a) * 1.35; footprint(x, z, a + Math.PI, i % 2 ? 1 : -1); }
}
function signs(dt) {
  if (!sign) { if (prints) prints.visible = false; return; } const g = sign.g, b = g.b[0]; if (!b) return; const G = g.K.rare.glow, d = S.me ? far2(b, S.me) : 99, k = 0.13 + 0.07 * Math.sin(S.time * 2.1); if (!b.dying) b.fig.tint.value.set(G[0], G[1], G[2], k); prints.material.opacity = 0.45 + 0.2 * Math.sin(S.time * 1.7);
  if (R() < dt * (d < 80 ? 7 : 2)) { _c.setRGB(G[0], G[1], G[2]); const h = b.K.h * b.scale; mote(b.x + (R() - 0.5) * b.K.r * 2.4, b.y + h * R(), b.z + (R() - 0.5) * b.K.r * 2.4, 0, b.fly ? -0.7 : 0.25, 0, b.fly ? 3 : 1.6, 0.055, 0.01, 0, 0, 0xffffff, _c.getHex(), 0.9); }
  if (!b.fly && !g.K.swims && Math.hypot(b.x - sign.last[0], b.z - sign.last[1]) > (b.sp > 4 ? 2.2 : 0.8)) { sign.last = [b.x, b.z]; sign.side = -sign.side; footprint(b.x, b.z, b.face, sign.side); } sign.t -= dt; if (sign.t < 0 && d < 95) { sign.t = 8 + R() * 6; say("rare", b, "near"); }
}
/** Once in a long while, where nobody goes. Asked every twenty seconds, and nearly always no. */
function perhaps(dt) { rareT -= dt; if (rareT > 0) return; rareT = 20; const me = S.me; if (sign || R() > 0.035 || S.mood.town > 0.1 || me.y > height(me.x, me.z) + 60) return; for (let i = 0; i < 6; i++) { const a = R() * TAU, r = 66 + R() * 26, x = me.x + Math.cos(a) * r, z = me.z + Math.sin(a) * r; if (!remote(x, z) || !lonely(x, z)) continue; const g = survey(x, z), l = [...who(g).map((q) => [q[0], q[1], 0]), ...who(g, true).map((q) => [q[0], q[1] * 0.5, 1])].filter(([k]) => KINDS[k].rare && !(KINDS[k].rare.up === "night" && g.night < 0.5)); if (!l.length) continue; const q = deal(l); if (put(q[0], x, z, g, { rare: true, sky: !!q[2] })) { rareT = 480; return; } } }
const deal = (l) => { let t = 0; for (const q of l) t += q[1]; t *= R(); for (const q of l) { t -= q[1]; if (t <= 0) return q; } return l[l.length - 1]; };
/** Stands a kind up where it belongs near (x, z): on the water, at its edge, or there. */
function put(k, x, z, g, o) { const K = KINDS[k]; let at = [x, z]; if (!o.sky) { if (K.swims) { if (!(g.h < 26)) return null; if (g.water) at = spotNear(K, g.wx, g.wz, 0, 14, 8); } else if (K.wades) at = g.water && bank(x, z, g.wx, g.wz, -0.12); else if (K.shore) at = g.water && bank(x, z, g.wx, g.wz, 1.5); if (!at || !fits(K, at[0], at[1]) || thick(K, at[0], at[1])) return null; } const h = herd(k, at[0], at[1], o); if (h && h.rare) mark(h); return h; }

/* ---------------------------------------------------------------
   Every step
   --------------------------------------------------------------- */
function people(dt) {
  beatT -= dt; age += dt; const full = cap(); if (beatT > 0 || count >= full || herds.length >= 3 + Math.round(6 * Q.life)) return; beatT = age < 5 ? 0.12 : 0.7; const me = S.me; if (S.mood.town > 0.6 || me.y > height(me.x, me.z) + 90) return;
  const a = R() * TAU, r = age < 5 ? 28 + R() * 50 : 46 + R() * 38, v = Math.hypot(me.vx, me.vz), x = me.x + Math.cos(a) * r + me.vx * (v > 6 ? 2 : 0), z = me.z + Math.sin(a) * r + me.vz * (v > 6 ? 2 : 0); if (!lonely(x, z) || age > 2 && !unseen(x, z, Math.hypot(x - me.x, z - me.z))) return;
  const g = survey(x, z), sky = R() < 0.2, l = who(g, sky); let t = 0; for (const q of l) { for (const h of herds) if (h.K.k === q[0]) q[1] *= 0.22; t += q[1]; } if (!l.length || R() > t * 1.5) return; const k = deal(l)[0], K = KINDS[k]; if (count + K.herd[0] > full + 3) return; put(k, x, z, g, { sky, n: Math.min(K.herd[0] + Math.floor(R() * (K.herd[1] - K.herd[0] + 1)), Math.max(1, full - count + 2)) });
}
let turn = 0; const PER = { idle: 4.6, graze: 3.8, alert: 3, sleep: 5, float: 4, dabble: 2.6, paw: 1.5, tuck: 3 };
export function update(dt, me) {
  if (!live) return; const t0 = performance.now(); env.rain = S.weather.rain; if (queue.length && (S.hurry || turn % 24 === 0)) myTurn("beast", () => queue.shift()()); turn++; if (!queue.length) { people(dt); perhaps(dt); } const now = hour(), out = reachOut(); if (bang) { bang.t -= dt; if (bang.t <= 0) bang = null; }
  for (let gi = herds.length - 1; gi >= 0; gi--) {
    const g = herds[gi]; if (!g.b.length) { disband(g); continue; } g.now = now; g.tick -= dt; if (g.tick < 0) { sense(g, 0.16 - g.tick); g.tick = 0.16; if (g.d > (g.rare ? 170 : g.sky ? 150 : out)) { disband(g); continue; } if (g.d < 24 && H.hero) { const id = "a:" + g.K.k + (g.rare ? "*" : ""); if (!H.hero.known[id]) { H.hero.known[id] = 1; if (g.rare) emit("wonderSight", id); } } } if (g.st === "calm") idle(g, dt); if (g.p) lead(g, dt);
    const slow = g.d > 60 && !g.sky; if (slow && (turn + gi) % 3) continue; const D = slow ? dt * 3 : dt;
    for (let i = g.b.length - 1; i >= 0; i--) {
      const b = g.b[i], K = b.K, f = b.fig, d = me ? Math.hypot(b.x - me.x, b.z - me.z) : 60; if (b.dying) { dying(b, D); if (b.ghost && !b.dying || b.fade <= 0) continue; }
      else {
        const still = b.st && b.st.frozen > 0; b.fade = b.leave ? b.fade - D * 3 : Math.min(1, b.fade + D * 1.2); if (b.leave && b.fade <= 0) { drop(b); continue; } if (b.st && (d < 45 || b.lastHurt) && (turn + i) % 4 === 0) { suffer(b, D * 4, env); if (b.dying) continue; }
        if (!still) { if (b.fly) wingbeat(b, D, d); else { b.climb = 0; b.ram = 0; if (g.st === "calm") calm(b, D); else if (g.st === "stare") { b.pose = K.act === "tuck" && d < K.see ? "tuck" : b.pose === "sleep" && g.alarm < 0.6 ? "sleep" : "alert"; if (g.from && b.pose === "alert" && !b.rigid) b.face = turnTo(b.face, Math.atan2(-(g.from.x - b.x), -(g.from.z - b.z)) + b.jit * 0.4, D * 1.6); go(b, D, b.face, 0); } else if (g.st === "stalk") stalk(b, D); else if (g.st === "stand") { if (b.mad) quarrel(b, D); else if (b.young || d < 10) { b.late = 0; g.since = g.since || S.time; const a = Math.atan2(-(b.x - me.x), -(b.z - me.z)); go(b, D, steer(b, a + b.jit), K.v[1] * 0.6); } else { b.pose = "alert"; go(b, D, b.face, 0); } } else if (g.st === "flee") { if (K.act === "wing" && !(b.late > 0)) { b.fly = true; b.took = 0; b.vx = -Math.sin(b.hd || g.hd) * 2; b.vz = -Math.cos(b.hd || g.hd) * 2; if (d < 40) for (let q = 0; q < 2; q++) mote(b.x, b.y + 0.4, b.z, (R() - 0.5) * 2, 0.6, (R() - 0.5) * 2, 1.8, 0.06, 0.05, 0.35, 4, 0xe8dcc8, 0xb8a488, 0.9); } else bolt(b, D); } } } else if (b.fly) { b.vy = Math.max(-16, b.vy - 16 * D); b.y = Math.max(Math.max(0, height(b.x, b.z)), b.y + b.vy * D); } // ice does not fly
        if (!b.fly && !b.climb) feet(b, D, d); if (b.climb) { b.y = (b.gy || 0) + b.up; b.pitch = damp(b.pitch, 1.35, 12, D); }
        // which clip, and how far through it
        if (!b.fly && !b.climb) { const water = K.swims && b.wet, V = K.v[0], mv = b.sp > 0.12; b.clip = still ? b.clip : water ? (mv || b.pose !== "graze" ? "float" : "dabble") : mv ? (b.ram ? "charge" : b.sp > V * 1.9 ? "run" : "walk") : b.pose; if (!still) b.u += mv && !water ? b.sp * D / (gaits.stride(f.model, b.clip === "charge" ? "run" : b.clip) * b.scale) : D / (PER[b.clip] || 4); }
      }
      f.clip = b.clip; f.once = !!b.once; if (!b.dying) f.u = b.u; f.fade.value = b.fade; b.flash = Math.max(0, (b.flash || 0) - D); if (!b.rare) { const t = f.tint.value; if (b.flash) t.set(1.2, 1.1, 0.9, b.flash * 4); else if (b.st && b.st.frozen > 0) t.set(0.7, 0.88, 1, 0.45); else if (t.w) t.w = 0; } const r = f.root; r.position.set(b.x, b.y, b.z); r.rotation.set(b.pitch, b.face, b.roll);
      if (d < 40 && (b.dying || f.body && f.body.on || b.flash > 0) && !(b.st && b.st.frozen > 0)) flesh.flock(f, { dead: b.dying || null, ground: !b.fly }, D); else if (f.body) f.body.on = false; // lent bones for as long as it takes (swarm.js)
    }
  }
  gatherUp(dt); signs(dt); spent += (performance.now() - t0 - spent) * 0.05;
}
export const busy = () => queue.length;
/** Every sort of animal, once: for wardrobe.js, which has them drawn before one is met. */
let told = false; export function shapes() { if (told || !live) return []; told = true; const o = new Set(); for (const k in KINDS) { const K = KINDS[k]; for (const m of [K.m, K.male && K.male.m, K.young && K.young.m, K.rare && K.rare.m]) if (m && swarm.has(m)) o.add(m); } return [...o]; }
export async function init() {
  sacks(); try { live = await swarm.more("fauna"); } catch (e) { console.warn("[tmb] without animals", e && e.message || e); return; } if (!live) return; const seen = new Set(); for (const k in KINDS) { const K = KINDS[k]; for (const m of [K.m, K.male && K.male.m, K.young && K.young.m, K.rare && K.rare.m]) if (m && !seen.has(m)) { seen.add(m); queue.push(() => model(K, m)); } }
}
export function clear() { for (const g of herds.slice()) disband(g); for (const q of bundles.slice()) take(q); bundles.length = 0; sign = null; bang = null; age = 0; beatT = 0; if (prints) prints.visible = false; if (sack) sack.visible = false; }
/** For the tests and the curious: how it is going, and one stood up where you say. */
export const debug = { herds, bundles, KINDS, survey, get ms() { return spent; }, get count() { return count; }, get sign() { return sign; }, hold(v) { beatT = v ? 1e9 : 0; }, show(k, x, z, o) { while (queue.length) queue.shift()(); return o && o.at ? herd(k, x, z, o) : put(k, x, z, survey(x, z), o || {}); }, mark, luck() { rareT = 0; }, clear };
