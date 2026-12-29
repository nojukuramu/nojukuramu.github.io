/* opening.js — the film before the game: what the hum is, who made the six swords, and what came to Wick last night.
 *
 * It used to be eight slow flights over country with nobody in it, and a line under each. The lines were about bread, a smith, six swords and a village, and none of them was to be seen. So now somebody is
 * doing something in every picture, and the lens is where it is because of them.
 *
 * It is made the way Dame Ilse's half-minute is (show.js), and most of it was learned there: puppets with a time for everything (`act`, `beats`), a list of shots, each a place for the lens that knows how to
 * move, slow motion for whoever is alone, a drawing-in of the numbers on a small machine, and leaving nothing behind. The spells are real pages, run as yours would be (magic/parcels.js). What was wanted here
 * and was not there: five places and not one, so the cast of the next is built a figure at a time behind the picture of the last (`ahead`), and stood up and posed behind the black (`set`); cuts inside a
 * place, which cost nothing because it is all there already; and nobody in it is a body at all. A puppet here is a figure and no more: it is in no list, so nothing can hurt it, count it, pay for it or tell
 * a friend about it, and there is nothing to forget to undo. Only whoever casts has a body, for as long as they are casting.
 *
 * story.js flies it (roll, flight): it owns the black between places, the skipping, and lifting the lens over a wall. A lens here is asked for any moment of its shot beforehand, to be flown in the dark, so
 * what it says may depend on the time and on nothing else.
 *
 *   shot: at (which place: two running in the same one are a cut, two in different ones a black), t secs, h hour (h2: what it becomes), sky (weather, at once), line (none: the last one stays),
 *         lens(u, t) says look(...), act(t, dt) moves whoever is in it, beats [[when, what]], see [who it is of, how high up them]: for tools/opening.mjs, which asks whether they are in the picture */
import * as THREE from "three"; import { S, emit, on, turn } from "./state.js"; import { scene, Q, renderer } from "./gfx.js"; import { U, paint } from "./paint.js"; import { Geo, shade } from "./mesh.js"; import { L } from "./surfaces.js"; import { makeFigure, B } from "./people.js"; import { pose, LAND } from "./pose.js"; import { makeBeast, poseBeast } from "./beasts.js"; import { flockFig, flockRate } from "./foes.js"; import { weaponMesh } from "./arms.js"; import { me } from "./hero.js"; import * as I from "./items.js"; import { living, gone } from "./combat.js";
import * as par from "./magic/parcels.js"; import { compile, write } from "./magic/compile.js"; import { PRIMER, EDGES } from "./magic/primer.js"; import { puff, mote, bolt, flash, shakeAt, takeShake, showCircle, circleTex } from "./magic/magicfx.js"; import { leave } from "./magic/trails.js"; import * as vfx from "./vfx.js"; import { MAKE } from "./magic/steel.js"; import * as fields from "./magic/fields.js"; import { substance } from "./magic/substance.js"; import * as sky from "./world/sky.js"; import { up as towns } from "./world/towns.js"; import { placeById } from "./world/geo.js"; import { height } from "./world/terrain.js"; import { clamp, lerp, smooth } from "./util.js";

const P = placeById, FIRE = substance({ f: 1 }), SUN = substance({ l: 1.1, f: 0.8 }), DARK = substance({ d: 1 }), EARTH = substance({ e: 1 }), WATER = substance({ w: 1 }), CALM = matchMedia("(prefers-reduced-motion: reduce)");
const io = (u) => u * u * u * (u * (u * 6 - 15) + 10), out = (u) => 1 - (1 - u) ** 3, rich = () => Q.life > 0.5, LIE = { x: [1, 0, 0], y: [0, 0, 1] }, facing = (x, z, tx, tz) => Math.atan2(-(tx - x), -(tz - z)), R = Math.random;
/* What is on: the place, whoever is in it, what they are holding, and what is to be put back. */
let A = null, next = null, quiet = false;
/** Where the lens is, what at, how wide. Written over each time and never made. */
export const LENS = { p: [0, 0, 0], l: [0, 0, 0], fov: 48 };
const look = (px, py, pz, lx, ly, lz, fov) => { LENS.p[0] = px; LENS.p[1] = py; LENS.p[2] = pz; LENS.l[0] = lx; LENS.l[1] = ly; LENS.l[2] = lz; LENS.fov = fov; };

/* ---------------------------------------------------------------
   Who is in it
   --------------------------------------------------------------- */
const BOOTS = { style: "leather", a: 0x4a3426, b: 0x6a4e36 }, man = (look, chest, more, o) => makeFigure(Object.assign({ body: look.sex ? 0.75 : 0.25, skin: 1, hair: 0, hairCol: 2, eye: 0, tall: 1, build: 0 }, look), Object.assign({ chest, feet: BOOTS }, more), o);
const held = (f, side, kind, t, m) => { f.grip(side, weaponMesh(kind, t, m)); f.has = kind; return f; }, IRON = { a: 0xb8c2d0, b: 0x7a3a30, g: 0x5a4030, gem: 0xffd070 };
const prop = (draw, o) => { const g = new Geo(); draw(g); const mat = paint(Object.assign({ local: true, rim: 0.25 }, o)), m = new THREE.Mesh(g.build(), mat); m.castShadow = m.receiveShadow = true; return { root: m, dispose() { m.geometry.dispose(); mat.dispose(); if (m.parent) m.parent.remove(m); } }; };
const pinned = (mesh, k) => { const root = new THREE.Group(); mesh.position.set(0, 0, 0); mesh.rotation.set(-Math.PI / 2, 0, 0); mesh.scale.multiplyScalar(k); root.add(mesh); const long = -new THREE.Box3().setFromObject(root).min.y; return { root, long, dispose() { mesh.traverse((o) => { if (o.isMesh && o.material && o.material.dispose && !o.material.userData.shared) o.material.dispose(); }); if (root.parent) root.parent.remove(root); } }; };
const hollow = (s, plate) => makeFigure({ body: 0.3 + s * 0.13 % 0.5, skin: 0, hair: 7, hairCol: 0, eye: 0, tall: 0.96 + s * 0.037 % 0.12, build: -0.5 + s * 0.31 % 0.8 }, plate ? { chest: { style: "plate", a: 0x4a4658, b: 0x6a4a8a, t: 2 }, hands: { style: "plate", a: 0x4a4658, b: 0x2a2438 }, feet: { style: "plate", a: 0x4a4658, b: 0x2a2438 }, cloak: { a: 0x2a2038, b: 0x5a4a78, t: 1 } } : { chest: { style: "robe", a: 0x2c2638, b: 0x4a3e60, t: 0 }, feet: { style: "robe", a: 0x201c2a, b: 0x201c2a, t: 0 } }, { kind: "hollow", plain: Q.view < 1 });
const SIX = ["f", "w", "a", "e", "l", "d"], SIXCOL = [0xff7a2e, 0x3aa8ff, 0x6fe3bd, 0xd9a85e, 0xffd65c, 0xa878ff], TABARD = [0x9a3a2e, 0x2f5f94, 0x3f8a72, 0x8a6a3a, 0xc8a24a, 0x5a3f8a];
const HUSK = { sex: 0, hair: 1, hairCol: 1, skin: 1, build: 0.1, tall: 1 }, COAT = { style: "cloth", a: 0x7a5a48, b: 0xc8b088, t: 0 };
/* Each place's people, a maker to each: they are built one at a time, behind the picture before. */
const CAST = {
  lake: () => ({ titan: () => makeBeast("stoneTitan", { scale: 27 }), stag: () => makeBeast("stag", { scale: 1.15 }), doe: () => makeBeast("deer", {}), fawn: () => makeBeast("deer", { scale: 0.66 }), ...many(rich() ? 9 : 5, "bird", () => makeBeast("bird", { scale: 1.5 })),
    girl: () => man({ sex: 1, tall: 0.72, hair: 6, hairCol: 3 }, { style: "cloth", a: 0xc8574a, b: 0xf0e2c4, t: 0 }) }),
  bread: () => ({ oven: () => prop(oven), baker: () => man({ sex: 0, hair: 1, hairCol: 5, build: 0.75, tall: 1.02 }, { style: "cloth", a: 0xf0e6d0, b: 0xb87a3a, t: 1 }, { head: { style: "robe", a: 0xf4ecdc, b: 0xd8c8a0, t: 0 } }), child: () => man({ sex: 1, tall: 0.68, hair: 4, hairCol: 5 }, { style: "cloth", a: 0x4a7a9a, b: 0xf0e2c4, t: 0 }), dog: () => makeBeast("dog", {}), mother: () => man({ sex: 1, hair: 3, hairCol: 1, skin: 3 }, { style: "cloth", a: 0x7a8a4a, b: 0xe8dcc0, t: 0 }) }),
  vantry: () => ({ mage: () => man({ sex: 1, hair: 3, hairCol: 4, eye: 6, skin: 3, tall: 1.03 }, { style: "robe", a: 0x2f4f94, b: 0xe0c878, t: 2 }, { cloak: { a: 0x35427e, b: 0xe0c878, t: 2 }, hands: { style: "cloth", a: 0xe0c878, b: 0x35427e, t: 0 } }), ...many(rich() ? 5 : 3, "gull", () => makeBeast("gull", { scale: 2.4 })) }),
  scar: () => ({ ...many(6, "bearer", (i) => held(man({ sex: i % 2, hair: [0, 3, 1, 5, 4, 2][i], hairCol: [1, 4, 0, 2, 5, 3][i], skin: [1, 3, 4, 0, 2, 5][i], build: [0.4, 0, 0.7, 0.2, -0.1, 0.3][i], tall: [1.03, 0.98, 1.06, 1, 0.97, 1.02][i] }, { style: "mail", a: 0x9aa0ac, b: TABARD[i], t: 2 }, { cloak: i % 2 === 0 || rich() ? { a: TABARD[i], b: 0xd8c8a0, t: 1 } : null, head: i % 3 === 2 ? { style: "plate", a: 0xa8aeba, b: TABARD[i], t: 0 } : null, hands: BOOTS }), "R", i % 2 ? "spear" : "sword", 1, IRON)),
    ...many(6, "blade", (i) => { const it = I.make(["greatsword", "sword"][i % 2], 4, 4, { el: SIX[i], gem: SIXCOL[i] }), l = I.lookOf(it); return pinned(weaponMesh(it.k, l.t, l), 1.75); }), ...many(rich() ? 7 : 4, "husk", (i) => hollow(i, i % 3 === 1)), ...many(rich() ? 26 : 12, "rat", () => flockFig("ratling", 0.62)), dragon: () => makeBeast("dragon", { scale: 2.9 }),
    orsolay: () => held(man({ sex: 1, hair: 4, hairCol: 5, skin: 2, build: 0.75, tall: 1.03 }, { style: "leather", a: 0x5a4438, b: 0xa84a2c, t: 1 }, { hands: { style: "leather", a: 0x3a2c24, b: 0x5a4438 } }), "R", "hammer", 1, { a: 0x8a8d96, b: 0x5a4a3a, g: 0x6a4a30, gem: 0xff9a4a }), anvil: () => prop(anvil),
    keeper: () => man({ sex: 0, hair: 1, hairCol: 4, tall: 0.94, build: -0.2 }, { style: "robe", a: 0x6a5a4a, b: 0xc8b088, t: 0 }), cat: () => makeBeast("cat", {}) }),
  wick: () => ({ man: () => man(HUSK, COAT), husk: () => hollow(2), ...many(rich() ? 8 : 5, "hollow", (i) => hollow(i + 3, i === 2 || i === 6)), ...many(rich() ? 30 : 14, "rat", () => flockFig("ratling", 0.6)), bell: hangingBell, ...many(rich() ? 4 : 2, "folk", (i) => man({ sex: i % 2, hair: [3, 0, 2, 5][i], hairCol: i, tall: [0.99, 1.03, 0.7, 1][i], skin: i }, { style: "cloth", a: [0x8a4a5a, 0x4a6a8a, 0xc8a24a, 0x6a7a4a][i], b: 0xe8dcc0, t: 0 }, null, { plain: !rich() })) })
};
function many(n, k, f) { const o = {}; for (let i = 0; i < n; i++) o[k + i] = () => f(i); return o; }
/* ---------------- what they have about them ---------------- */
function oven(g) { g.on(L.rubble).box(-0.95, -0.3, -0.9, 0.95, 0.8, 0.9, 0x9a8a78, 0.05); g.on(L.plaster).ball(0, 0.8, 0, 0.92, 0.86, 0.88, 0xc89a72, 14, 0xa8785a); g.on(L.ashlar).box(-0.46, 0.78, 0.6, -0.3, 1.32, 0.98, 0xa8988a).box(0.3, 0.78, 0.6, 0.46, 1.32, 0.98, 0xa8988a).box(-0.52, 1.3, 0.6, 0.52, 1.46, 1.0, 0xa8988a); g.on(0).set(0).box(-0.31, 0.8, 0.6, 0.31, 1.31, 0.93, 0x1c100c); g.on(L.rubble).box(-0.2, 1.5, -0.55, 0.2, 2.2, -0.15, 0x8a7a6a);
  g.on(L.planks).box(1.25, 0.62, 0.1, 2.75, 0.7, 0.95, 0xa87f4c); for (const [x, z] of [[1.32, 0.17], [2.68, 0.17], [1.32, 0.88], [2.68, 0.88]]) g.box(x - 0.05, -0.2, z - 0.05, x + 0.05, 0.63, z + 0.05, 0x7a5834); g.on(0); for (let i = 0; i < 7; i++) g.ball(1.45 + (i % 4) * 0.36, 0.79 + (i > 3 ? 0.13 : 0), 0.35 + (i % 2) * 0.28, 0.17, 0.11, 0.12, i % 3 ? 0xc8863e : 0xb06a2c, 9, 0xe8b468); }
function anvil(g) { const c = 0x4a4c56; g.on(L.bark).cyl(0, -0.2, 0, 0.36, 0.62, 0.32, 0x5a4030, 12); g.on(0).set(0, 0.5).box(-0.2, 0.42, -0.15, 0.2, 0.5, 0.15, c).box(-0.12, 0.5, -0.1, 0.12, 0.66, 0.1, c).box(-0.34, 0.64, -0.13, 0.34, 0.8, 0.13, shade(c, 1.2)).tube([{ p: [0.33, 0.73, 0], r: 0.09, c }, { p: [0.62, 0.77, 0], r: 0.012, c }], 9);
  g.on(L.rubble).box(-2.3, -0.3, -1.5, -0.9, 0.72, -0.4, 0x5a525a, 0.06); g.on(0).set(0.9); for (let i = 0; i < 16; i++) g.ball(-2.15 + (i * 0.618 % 1) * 1.1, 0.74, -1.38 + (i * 0.5698 % 1) * 0.85, 0.1, 0.07, 0.1, i % 3 ? 0xff6a22 : 0xffb040, 6); g.set(0); }
function bell(g) { const c = 0xb8843a, r = [[0.0, 0.62], [0.16, 0.6], [0.25, 0.5], [0.29, 0.3], [0.35, 0.1], [0.46, -0.06]]; g.on(0).set(0, 1).loft(r.slice().reverse().map(([a, y]) => ({ x: 0, y, z: 0, rx: Math.max(0.01, a), rz: Math.max(0.01, a), c: y < 0.05 ? shade(c, 0.8) : c })), 22); g.loft([{ x: 0, y: -0.06, z: 0, rx: 0.46, rz: 0.46, c: shade(c, 0.5) }, { x: 0, y: 0.3, z: 0, rx: 0.2, rz: 0.2, c: shade(c, 0.25) }], 22, { open: true }); }
function hangingBell() {
  const beam = prop(g => g.on(L.planks).box(-0.95, 0.66, -0.1, 0.95, 0.86, 0.1, 0x6a4a34));
  const shell = prop(bell), clapper = prop(g => g.on(0).set(0, 1)
    .ball(0, -0.55, 0, 0.09, 0.1, 0.09, 0x4a4038, 9)
    .cyl(0, -0.5, 0, 0.018, 0.5, 0.018, 0x4a4038, 6));
  const pivot = new THREE.Group();
  beam.root.add(pivot); pivot.position.y = 0.76;
  pivot.add(shell.root); shell.root.position.y = -0.76;
  shell.root.add(clapper.root); clapper.root.position.y = 0.43;
  return { root: beam.root, pivot, clapper: clapper.root,
    dispose() { clapper.dispose(); shell.dispose(); beam.dispose(); } };
}

/* ---------------------------------------------------------------
   Moving them
   --------------------------------------------------------------- */
const ST = {}, clean = { arm: null, speed: 0, side: 0, chain: false, fwd: 1, ground: true, vy: 0, act: null, pose: null, hold: null, dead: null, fly: false, glide: false, graze: false, alert: false, lookY: 0, lookX: 0, sit: false, crouch: false, wary: 0, charge: 0, stagger: 0, happy: false, talk: false, wind: 0.6, tired: 0, down: null };
/** Somebody, somewhere, facing some way, doing something. y: null for the ground there. */
function put(id, x, y, z, face, dt, o) {
  const f = A.cast[id]; if (!f) return null; const r = f.root, dx = x - r.position.x, dz = z - r.position.z;
  r.visible = true; r.position.set(x, y == null ? height(x, z) : y, z); r.rotation.order = "YXZ"; r.rotation.y = face; if (!f.bones) return f; Object.assign(ST, clean); ST.wind = S.weather.gust; ST.hold = f.has || null; if (o) Object.assign(ST, o);
  // Choreography can accelerate, turn or pause independently of the
  // camera. Follow its actual ground track, excluding rehearsals at t=0.
  if (!quiet && ST.speed && ST.ground && dt > 0) {
    const d = Math.hypot(dx, dz);
    if (d < dt * Math.max(16, ST.speed * 2)) {
      ST.speed = d / dt;
      if (d > 0.0001) {
        ST.fwd = -(dx * Math.sin(face) + dz * Math.cos(face)) / d;
        ST.side = (dx * Math.cos(face) - dz * Math.sin(face)) / d;
      }
    }
  }
  if (f.strip) { const c = ST.speed > 0.5 ? "run" : "idle"; f.clip = c; f.u += dt * (c === "run" ? flockRate(f, ST.speed) : 0.45); f.once = false; f.soft = 0.3; return f; }
  if (f.beast || f.sculpt) poseBeast(f, ST, dt); else pose(f, ST, dt); return f;
}
const act = (k, t, from, secs) => (t < from || t > from + secs ? null : (HOW.k = k, HOW.time = secs, HOW.t = (t - from) / secs, HOW)), HOW = { k: "", t: 0 };
const spark = (x, y, z, vx, vy, vz, life, s0, s1, g, l, a, b, al, solid) => { if (!quiet) mote(x, y, z, vx, vy, vz, life, s0, s1, g, l, a, b, al, solid); }, flame = (x, y, z, vx, vy, vz, life, k) => { if (!quiet) vfx.flame(x, y, z, vx, vy, vz, k); }, chance = (k, dt) => !quiet && R() < k * dt * (0.35 + Q.motes);
const BLUE = 0xaee4ff, DEEP = 0x5a9cf0; /** The hum, coming up out of something. */ const hum = (x, y, z, r, up) => { const a = R() * 6.283, d = Math.sqrt(R()) * r; spark(x + Math.cos(a) * d, y, z + Math.sin(a) * d, (R() - 0.5) * 0.2, up * (0.6 + R() * 0.8), (R() - 0.5) * 0.2, 1.6 + R() * 1.4, 0.07, 0.015, 0, 0, BLUE, DEEP, 0.95); };
const V = new THREE.Vector3(), spot = (id, bone, v) => { const f = A.cast[id]; f.root.updateMatrixWorld(true); return v.setFromMatrixPosition(f.bones[B[bone]].matrixWorld); };
/** Whoever casts is a body for as long as it takes, and on nobody's side. */
function caster(id) { if (!A.by[id]) A.by[id] = living({}, { kind: "folk", team: 1, neutral: true, hp: 1e6, r: 0.4, ghost: false }); const b = A.by[id], q = A.cast[id].root.position; b.fig = A.cast[id]; b.x = q.x; b.y = q.y; b.z = q.z; b.face = A.cast[id].root.rotation.y; return b; }
function page(id, k, tx, ty, tz, o) { const p = PRIMER[k], b = caster(id), N = compile(p.page).root, y = b.y + 1.35, l = Math.hypot(tx - b.x, ty - y, tz - b.z) || 1; par.run(Object.assign({}, N, { when: null, wait: 0, gather: 0 }), Object.assign({ by: b, x: b.x + (tx - b.x) / l * 0.8, y: y + (ty - y) / l * 0.8, z: b.z + (tz - b.z) / l * 0.8, dx: (tx - b.x) / l, dy: (ty - y) / l, dz: (tz - b.z) / l, tx, ty, tz, out: 1, in: 1, slot: "air", target: null }, o)); emit("swing", "cast", b); emit("foeCast", { spell: N }, { x: b.x, y, z: b.z }); }
const ring = (page, col, x, y, z, dir, r, secs, n) => { A.rings.push(showCircle(page, { a: col }, x, y, z, dir, r, secs)); if (n) { emit("note", n, x, y, z, { v: 1.4, d: 3 }); emit("note", n + 7, x, y, z, { v: 0.6, d: 3 }); } };
const thunder = (x, z, k) => { const y = height(x, z); bolt(x + (R() - 0.5) * 24, y + 95, z + (R() - 0.5) * 24, x, y, z, 0xd8d0ff); S.weather.flash = Math.max(S.weather.flash, k); emit("thunder", x + 60, z - 90); };
const boom = (k) => { shakeAt(S.cam.x, S.cam.y, S.cam.z, CALM.matches ? 0 : k); };
/** Its own time, for whoever is alone and has not asked for less of all this. */
const slow = (v) => { if (S.net.role !== "solo" || CALM.matches) return; S.slow = v; A.slowed = v !== 1; };
const lamp = (x, y, z, s, k, dt) => { if (!quiet && (A.lamp = (A.lamp || 0) - dt) <= 0) { A.lamp = 0.09; flash(x, y, z, s, k * 0.1); } }; // flash() is a third of a second of light: one after another, it is a lamp

/* ---------------------------------------------------------------
   The film
   --------------------------------------------------------------- */
/** Where the water begins, going east along a line of z: the land is made of numbers, and the numbers may be changed. */
const shore = (z, h) => { let x = -590; while (x < -480 && height(x, z) > h) x += 0.25; return x; };
const SUNX = 0.91, SUNZ = 0.415; // the way to the sun as it comes up (world/sky.js)
function film() {
  const l = [], shot = (at, t, h, o) => l.push(Object.assign({ at, t, h, sky: null }, o));

  // ---------------- the lake under Corrin, before there was a Corrin. (The hill behind it hides nothing: we are not looking that way.)
  const zc = 668, xs = shore(zc, 0.7), tx = xs + 8 + SUNX * 132, tz = zc + SUNZ * 132, walk = (t) => -40 + t * 6.4;
  shot("lake", 7.6, 5.72, { h2: 5.98, sky: "clear", see: ["titan", 34], line: "Before there was a king to count it, or a road to cross it, there was <b>the hum</b>.",
    lens(u, t) { const e = io(u), w = walk(t) * 0.42; look(xs - 6.6 + e * 0.9, height(xs - 6.6, zc) + lerp(0.75, 1.9, e), zc - 3.4 + e * 0.8, tx - SUNZ * w, lerp(12, 17, e), tz + SUNX * w, lerp(38, 33, e)); },
    act(t, dt) {
      const w = walk(t), x = tx - SUNZ * w, z = tz + SUNX * w, f = put("titan", x, height(x, z) - 5, z, facing(0, 0, -SUNZ, SUNX), dt * 0.42, { speed: 17, lookY: -0.5 * smooth(4, 6, t) }); if (f && f.footfall && !quiet) { f.footfall = 0; boom(0.22); emit("thud", xs, 1, zc, 0.5); for (let i = 0; i < 16; i++) { const a = R() * 6.283; spark(x + Math.cos(a) * 5, 0.4, z + Math.sin(a) * 5, Math.cos(a) * 5, 4 + R() * 5, Math.sin(a) * 5, 1.8, 1.2, 3.4, 6, 3, 0xffe4d0, 0xf0b8a0, 0.5, true); } }
      if (!quiet && (A.wake = (A.wake || 0) - dt) < 0) { A.wake = 0.55; leave(x, 0.12, z, Object.assign({ r0: 7, r1: 30, life: 3.4, kind: 2, a: 0xfff0dc, b: 0xf0b8a0, alpha: 0.8 }, LIE)); } if (chance(46, dt)) { const a = R() * 6.283; spark(x + Math.cos(a) * 9, 0.2, z + Math.sin(a) * 9, Math.cos(a) * 2, 0.8 + R(), Math.sin(a) * 2, 2.2, 1.6, 4.4, 0, 3, 0xffe8d8, 0xf6c8b0, 0.42, true); }
      const s = smooth(2.6, 3.3, t); put("stag", xs - 0.9, null, zc + 1.0, facing(0, 0, 1, 0.15 + 0.3 * s), dt, { graze: t < 2.6, alert: t > 2.6, lookY: -0.15 * s }); put("doe", xs - 0.5, null, zc - 1.7, facing(0, 0, 1, -0.35), dt, { graze: t < 4.6, alert: t > 4.6 }); put("fawn", xs - 1.9, null, zc - 0.4, facing(0, 0, 0.9, 0.6), dt, { graze: false, alert: t > 3.4 });
      for (let i = 0; A.cast["bird" + i]; i++) { const v = 9 + i % 3, q = t - 1.2 - i * 0.09, a = xs + 26 + i * 2.3 - q * 1.2, b = zc + 34 - (i % 4) * 2.4 - q * v; put("bird" + i, a, 3.2 + (i * 0.618 % 1) * 3 + q * 0.9 + Math.sin(q * 2 + i) * 0.3, b, facing(0, 0, -0.15, -1), dt, { speed: v, fly: true, ground: false }); }
      if (chance(26, dt)) hum(xs + 5 + R() * 22, 0.2, zc + 3 + (R() - 0.3) * 26, 3, 0.9);
    } });
  const zg = 676.5, xg = shore(zg, -0.1);
  shot("lake", 3.7, 6.12, { see: ["girl", 0.75], near: 1, line: "It is in the rivers.",
    lens(u) { const e = out(u); look(xg - 1.35 + e * 0.35, 1.32 - e * 0.28, zg - 2.7 + e * 0.35, xg + 0.62, 0.52, zg + 0.25, lerp(47, 39, e)); },
    act(t, dt) {
      put("girl", xg - 0.3, null, zg, facing(0, 0, 1, 0.1), dt, { pose: "kneel", lookX: -0.42 + 0.22 * smooth(2.1, 3.3, t), lookY: 0.12 * Math.sin(t * 2.2), wind: 0.3 }); const x = xg + 0.62, z = zg + 0.1; if (chance(34, dt)) hum(x, 0.08, z, 0.75, 0.55); lamp(x + 0.3, 0.5, z, WATER, 1.3, dt);
    }, beats: [0.35, 1.25, 2.15].map((s, i) => [s, () => { leave(xg + 0.62, 0.07, zg + 0.1, Object.assign({ r0: 0.12, r1: 2.6, life: 1.9, kind: 6, a: 0xd8f6ff, b: DEEP }, LIE)); leave(xg + 0.62, 0.07, zg + 0.1, Object.assign({ r0: 0.1, r1: 1.3, life: 0.9, kind: 2, a: BLUE, b: DEEP }, LIE)); emit("note", 69 + i * 5, xg, 1, zg, { v: 0.9, d: 3 }); }]) });

  // ---------------- Corrin, and a baker who has some
  const by = 34.35, bx = -790.5, bz = 1193.4; // sun on it, and the hall behind
  shot("bread", 4.4, 7.7, { sky: "clear", see: ["baker", 1.35], near: 1, line: "It is in the <b>bread</b>.",
    lens(u) { const e = io(u); look(bx + lerp(4.7, 3.9, e), by + lerp(1.75, 1.5, e), bz + lerp(-0.9, -0.5, e), bx + 0.75, by + 1.12, bz + 1.5, lerp(44, 36, e)); },
    act(t, dt) {
      put("oven", bx, by, bz, 0.35, dt); const a = act("cast", t, 0.95 - LAND * 1.5, 1.5); put("baker", bx + 1.05, by, bz + 2.05, facing(bx + 1.05, bz + 2.05, bx + 0.32, bz + 0.6), dt, { act: a, pose: a ? null : t > 1.8 ? "warmHands" : null, lookX: -0.32 + 0.28 * smooth(1.4, 2.3, t), lookY: 0.24 * smooth(2.3, 3.8, t), happy: t > 2 });
      const k = smooth(0.95, 1.4, t), x = bx + 0.3, z = bz + 0.85; if (k > 0) { lamp(x + 0.25, by + 1.1, z + 0.5, FIRE, 3.2 * k, dt); if (chance(70 * k, dt)) flame(x + (R() - 0.5) * 0.4, by + 0.9, z + (R() - 0.5) * 0.12, 0.05, 0.3 + R() * 0.3, 0.2, 0.45, 0.2); if (chance(9 * k, dt)) spark(bx + 1.4 + R() * 1.1, by + 0.95, bz + 0.1, 0, 0.35, 0, 1.6, 0.16, 0.5, 0, 3, 0xffffff, 0xf0e4d0, 0.2, true); if (chance(16 * k, dt)) hum(bx + 1.9, by + 0.85, bz + 0.1, 0.6, 0.4); }
      put("mother", bx - 4.2, by, bz - 3.4, facing(0, 0, 1, 0.25), dt, { pose: "carry" });
    }, beats: [[0.95, () => { puff(FIRE, bx + 0.45, by + 1.05, bz + 1.1, 0.25, 1.6, 26, 0.6); emit("note", 62, bx, by, bz, { v: 1, d: 3 }); }]] });
  const cx = (t) => -796 + 4.3 * t, cz = 1201.2; // round the south of the fountain, with the hall over it
  shot("bread", 5.5, 8.5, { see: ["child", 0.8], near: 1, line: "It is in you. We call it <b>mana</b>, and it is the reason anything bothers to happen.",
    lens(u, t) { const e = io(clamp((u - 0.48) / 0.52, 0, 1)), x = cx(t); look(lerp(x + 2.6, -774, e), by + lerp(0.85, 7.5, e), cz + lerp(4.1, 11.5, e), lerp(x + 0.35, -777.5, e), by + lerp(0.95, 2.2, e), lerp(cz, 1191, e), lerp(50, 56, e)); },
    act(t, dt) {
      const x = cx(t); put("child", x, by, cz, facing(0, 0, 1, 0), dt, { speed: 4.3, happy: true, lookY: 0.65 * smooth(1, 1.75, t) * (1 - smooth(2.1, 2.9, t)) }); put("dog", x - 1.5, by, cz + 0.55 + Math.sin(t * 3) * 0.15, facing(0, 0, 1, Math.cos(t * 3) * 0.12), dt, { speed: 4.3, alert: true }); put("mother", -786, by, cz - 3.0, facing(-786, cz - 3, x, cz), dt, { pose: "wave", happy: true }); put("baker", bx + 1.05, by, bz + 2.05, facing(0, 0, 0.6, 1), dt, { pose: "fistsHips" }); put("oven", bx, by, bz, 0.35, dt);
      if (A.by.child) caster("child"); if (chance(18, dt)) spark(x - 0.2, by + 0.7 + R() * 0.6, cz, -0.6, 0.3, (R() - 0.5) * 0.6, 1.1, 0.08, 0.01, 0, 0, 0xfff2c0, 0xffc45a, 0.95);
    }, beats: [[0, () => page("child", "lantern", cx(0) + 3, by + 1, cz, { part: 0.12 })]] });

  // ---------------- Vantry, from the grass outside it
  const mx = 530.5, mz = -3264.5, my = height(mx, mz), vx = 449, vz = -3346, od = Math.hypot(vx - mx, vz - mz), ux = (vx - mx) / od, uz = (vz - mz) / od;
  shot("vantry", 5.2, 8.7, { sky: "clear", see: ["mage", 1.3], near: 1, line: "Give it a shape and it will do as you ask. Ask it to be <b>fire</b>.",
    lens(u) { const e = io(u), b = lerp(3.0, 4.6, e), s = lerp(1.35, 2.3, e); look(mx - ux * b - uz * s, my + lerp(1.15, 1.75, e), mz - uz * b + ux * s, mx + ux * 9 + uz * 0.4, my + lerp(2.6, 4.6, e), mz + uz * 9 - ux * 0.4, lerp(44, 60, e)); },
    act(t, dt) { const release = 2.75 - (LAND - 0.27) * 1.2, c = t < release; put("mage", mx, null, mz, facing(0, 0, ux, uz), dt, { act: c ? { k: "over", t: 0.27 * smooth(0, 1.6, t), time: 1.6 } : act("over", t, 2.75 - LAND * 1.2, 1.2), wind: 0.9 + 1.4 * smooth(1.6, 2.7, t) * (1 - smooth(3.4, 5, t)) }); if (c && chance(46, dt)) { const a = R() * 6.283, d = 1.6 + R() * 1.6; spark(mx + ux * 1.2 - uz * Math.cos(a) * d, my + 1.8 + Math.sin(a) * d, mz + uz * 1.2 + ux * Math.cos(a) * d, uz * Math.cos(a) * d * 1.4, -Math.sin(a) * d * 1.4, -ux * Math.cos(a) * d * 1.4, 0.7, 0.06, 0.02, 0, 0, 0xffe2a0, 0xff8a2e, 0.9); } if (t > 0.5 && t < 3) lamp(mx + ux * 1.5, my + 1.9, mz + uz * 1.5, FIRE, 2.4, dt); },
    beats: [[0.35, () => ring(PRIMER.firedragon.page, 0xffa040, mx + ux * 1.9, my + 2.0, mz + uz * 1.9, [-ux, 0, -uz], 1.55, 2.9, 57)], [1.3, () => { ring(EDGES.sword && write("", { r: 0.86, sig: "f", signs: [["serpent", 180, 1.6]] }), 0xffc45a, mx + ux * 2.6, my + 2.1, mz + uz * 2.6, [-ux, 0, -uz], 2.5, 2, 64); }], [2.75, () => { page("mage", "firedragon", vx, my + 16, vz); puff(FIRE, mx + ux * 2, my + 2, mz + uz * 2, 0.8, 8, 60, 2); boom(0.5); }]] });
  shot("vantry", 5.2, 9, { see: ["gull0", 0], line: "Ask it to be weather. Ask it to <b>hold up a city</b>.",
    lens(u) { const e = io(u); look(499 + e * 4, lerp(23, 34, e), -3301 + e * 3, 423, lerp(64, 70, e), -3377, lerp(48, 56, e)); },
    act(t, dt) { for (let i = 0; A.cast["gull" + i]; i++) { const a = 1.1 + t * 0.34 + i * 0.55, r = 11 + i * 2, x = 476 + Math.cos(a) * r, z = -3324 + Math.sin(a) * r; put("gull" + i, x, 38 + i * 2.1 + t * 1.8, z, facing(0, 0, -Math.sin(a), Math.cos(a)), dt, { speed: 6, fly: true, glide: i % 2 === 0, ground: false }); } if (chance(20, dt)) hum(470, 30 + R() * 30, -3330, 26, 2.4); },
    beats: [[0.1, () => { const b = caster("mage"); b.x = 470; b.y = 35; b.z = -3301; page_(b, "firedragon", 497, 66, -3350, 1.7); }]] });

  // ---------------- the Scar, on the day
  const sx = P.scar.x, sz = P.scar.z, sy = 12.5, fz = sz + 66, G = (x, z) => height(x, z);
  const FL = G(sx, fz);
  shot("scar", 6.3, 16.2, { sky: "cloudy", see: ["bearer2", 1.2], line: "Then the sky came open.",
    lens(u, t) { const e = io(u), d = smooth(1.6, 3.2, t) * (1 - smooth(4.2, 5.6, t)); look(sx + lerp(0.9, -0.3, e), FL + lerp(1.5, 0.85, e), fz + lerp(5.6, 4.4, e), sx - 0.3, FL + 1.75 + d * 2.5, fz - 8, lerp(44, 54, smooth(1.6, 3.4, t))); },
    act(t, dt) {
      const go = Math.max(0, t - 4.7), run = go * go * 1.6 + go * 1.2; for (let i = 0; i < 6; i++) { const x = sx - 5.6 + i * 1.95 + (i > 2 ? 0.7 : 0), z = fz + (i % 2) * 0.8 - Math.abs(i - 2.5) * 0.3; put("bearer" + i, x, null, z - run * (0.85 + (i * 0.37 % 1) * 0.3), facing(0, 0, (i - 2.5) * 0.05, -1), dt, { wary: 1, speed: go ? Math.min(7, 1.2 + go * 5) : 0, crouch: t > 2.7 && t < 4.4 && i % 2 === 0, lookX: 0.55 * smooth(1.4, 2.2, t) * (1 - smooth(3.6, 4.4, t)), wind: 2, act: go > 0 ? act("over", go, 0.06 * Math.abs(i - 2.5), 1.14) : null }); }
      for (let i = 0; A.cast["husk" + i]; i++) { const x = sx - 9 + (i * 0.618 % 1) * 18, z = fz - 15 - (i % 3) * 3.5 + t * 1.3; put("husk" + i, x, null, z, facing(0, 0, 0, 1), dt, { speed: 1.4, wary: 0.5 }); } for (let i = 0; A.cast["rat" + i]; i++) { const x = sx + ((i * 0.7549 % 1) - 0.5) * 30, z = fz - 27 - (i * 0.5698 % 1) * 16 + t * 3; put("rat" + i, x, null, z, facing(0, 0, 0, 1), dt, { speed: 5 }); }
      const q = clamp((t - 0.7) / 3.9, 0, 1), dz = lerp(-120, 30, q), dy = 7.5 + 27 * (1 - q) ** 1.4 + 10 * smooth(0.82, 1, q); if (q < 1) put("dragon", sx + 13 * (1 - q) - 1.5, FL + dy, fz + dz, facing(0, 0, -0.08, 1), dt, { speed: 26, fly: true, ground: false, vy: -10 * (1 - q), act: t > 2.0 ? { k: "breath", t: clamp((t - 1.8) / 2.2, 0, 0.95) } : null }); else A.cast.dragon.root.visible = false;
      const fire = fz - 26 + (t - 2.3) * 11; if (!quiet && t > 2.3 && t < 4.1) { const hx_ = sx - 1 + 7 * (1 - q), hy_ = FL + dy + 1, hz_ = fz + dz + 8, ex = sx - 1 - hx_, ey = FL + 0.4 - hy_, ez = fire - hz_, l = Math.hypot(ex, ey, ez) || 1; vfx.jet(FIRE, hx_, hy_, hz_, ex / l, ey / l, ez / l, Math.min(46, l / 0.6), 0.12, dt, 2.6); } // out of the mouth, and down
      if (!quiet && t > 2.6) { const zf = fz - 13; if (t < 5.9) for (let i = 0; i < 6; i++) if (chance(44, dt)) flame(sx + (R() - 0.5) * 17, FL + 0.2, zf - R() * 9, 0, 1.4 + R() * 1.8, 0, 0.8, 0.8 + R() * 0.7); lamp(sx + Math.sin(t * 9) * 3, FL + 1.4, zf, FIRE, 26, dt); } // and where it came down it burns, between them and what is coming
    }, beats: [[0.2, () => thunder(sx - 40, fz - 70, 0.9)], [1.1, () => { thunder(sx + 22, fz - 60, 1); boom(0.5); }], [1.7, () => emit("howl", { x: sx, y: 20, z: fz, foe: "dragon", K: {}, fig: A.cast.dragon })], [2.9, () => { boom(1.0); emit("thud", sx, FL, fz - 13, 1); for (let i = -2; i < 3; i++) puff(FIRE, sx + i * 3, FL + 0.8, fz - 14, 1.4, 6, 20, 3); }], [4.0, () => thunder(sx - 18, fz - 60, 0.8)], [4.7, () => { for (let i = 0; i < 6; i += 2) emit("swing", "over", A.cast["bearer" + i]); }], [5.6, () => thunder(sx + 34, fz - 80, 0.7)]] });
  const ox = sx - 1.5, oz = sz + 2;
  const FORGE = 0.92, blow = (t) => ((t + 0.25) % FORGE) / FORGE; // one every so often, and it is the same one
  shot("scar", 4.5, 18.9, { see: ["orsolay", 1.35], near: 1, line: "And a smith called Orsolay made <b>six swords</b>,",
    lens(u) { const e = io(u); look(ox + lerp(2.3, 1.3, e), sy + lerp(1.5, 1.72, e), oz + lerp(2.7, 2.2, e), ox - 0.1, sy + lerp(1.12, 1.25, e), oz - 0.6, lerp(46, 38, e)); },
    act(t, dt) {
      put("anvil", ox, sy, oz, 0.2, dt); const smith = put("orsolay", ox - 0.04, sy, oz - 1.22, facing(0, 0, 0.12, 1), dt, { act: { k: "over", t: blow(t), time: FORGE }, arm: "smith", chain: true, hold: "hammer", lookX: -0.22 - 0.22 * Math.sin(Math.PI * blow(t)) });
      smith.hold.R.scale.setScalar(0.54); const b = A.cast.blade0; b.root.visible = true; b.root.rotation.set(Math.PI / 2, 0, Math.PI / 2 + 0.25); b.root.position.set(ox - 1.15, sy + 0.86, oz + 0.12);
      for (let i = 1; i < 6; i++) blade(i, ox - 3.1 + i * 0.95, sy - 0.3, oz - 2.9 - (i % 2) * 0.3, 0.06 * (i - 3), 0); lamp(ox - 0.6, sy + 1.35, oz + 0.35, FIRE, 3.6, dt); if (chance(26, dt)) spark(ox - 1.7 + R(), sy + 0.85, oz - 1, 0, 0.8 + R(), 0, 1.3, 0.028, 0.008, -0.4, 0, 0xffd080, 0xff6a1e, 0.9);
      const q = blow(t); if (!quiet && q >= LAND && !A.hit) { A.hit = 1; emit("thunk", ox, sy + 0.9, oz, "metal"); emit("note", 50 + (A.nth = (A.nth || 0) + 1) * 2, ox, sy + 1, oz, { v: 1, d: 2 }); boom(0.12); flash(ox, sy + 1.2, oz + 0.3, SUN, 1.1); vfx.clash(ox, sy + 0.95, oz + 0.1, { sharp: 0.7, blunt: MAKE.hammer[1] }, { sharp: 0.6, blunt: 0.9 }, 0, 1, 5, false); for (let i = 0; i < 9 * (0.35 + Q.motes); i++) { const a = R() * 6.283, v = 1.5 + R() * 3.5; spark(ox + (R() - 0.5) * 0.3, sy + 0.92, oz + 0.1, Math.cos(a) * v, 1 + R() * 3.2, Math.sin(a) * v, 0.5 + R() * 0.4, 0.026, 0.006, 7, 0, 0xfff0b0, 0xff8a2e, 1); } } else if (q < LAND) A.hit = 0;
    } });
  const RAD = 4.3, bear = (i) => { const a = i / 6 * 6.283 + 0.52; return [Math.cos(a), Math.sin(a)]; }, DOWN = 2.35;
  shot("scar", 6.0, 18.5, { sky: "storm", see: ["blade4", 0], line: "and they drove them into the ground, to hold it <b>shut</b>.",
    lens(u, t) { const e = smooth(0, DOWN, t), k = io(clamp((t - DOWN - 0.1) / 3.7, 0, 1)), a = 2.24 - e * 0.18 - k * 0.8, r = lerp(lerp(9.6, 7.6, e), 10.8, k); look(sx + Math.cos(a) * r, sy + lerp(lerp(0.9, 1.35, e), 6.6, k), sz + Math.sin(a) * r, sx, sy + lerp(2.0, 1.2, k), sz, lerp(lerp(46, 42, e), 54, k)); },
    act(t, dt) {
      const fall = clamp((t - DOWN + 0.14) / 0.14, 0, 1); for (let i = 0; i < 6; i++) { const [c, s] = bear(i), x = sx + c * (RAD + 0.75), z = sz + s * (RAD + 0.75), raise = smooth(0.2 + i * 0.055, 1.5 + i * 0.055, t),
        a = { k: "plunge", t: 0.27 * raise + (LAND - 0.27) * fall + 0.24 * smooth(DOWN, DOWN + 0.29, t), time: 0.86 },
        after = t > DOWN + 0.85 + i * 0.065; put("bearer" + i, x, sy, z, facing(c, s, 0, 0), dt, { act: after ? null : a, pose: after ? "kneel" : null, wind: 2.4, hold: null }); if (A.cast["bearer" + i].hold.R) A.cast["bearer" + i].hold.R.visible = false; blade(i, sx + c * RAD, sy + lerp(lerp(0.15, 1.15, raise), -0.62, fall * fall), sz + s * RAD, 0, -Math.atan2(s, c), smooth(DOWN - 0.6, DOWN, t)); }
      if (!CALM.matches && !quiet) slow(t > DOWN - 0.5 && t < DOWN + 0.35 ? 0.42 : 1); if (t < DOWN) { lamp(sx, sy + 0.5, sz, SUN, 3 + 6 * smooth(0.6, DOWN, t), dt); for (let i = 0; i < 6; i++) if (chance(14, dt)) { const [c, s] = bear(i); spark(sx + c * (RAD + (R() - 0.5) * 2), sy + 0.1, sz + s * (RAD + (R() - 0.5) * 2), 0, 1.5 + R() * 2, 0, 1.2, 0.06, 0.01, 0, 0, 0xffffff, SIXCOL[i], 0.95); } } if (t > DOWN) { for (let i = 0; i < 6; i++) if (chance(22, dt)) { const [c, s] = bear(i), y = R() * 5; spark(sx + c * RAD, sy + y, sz + s * RAD, 0, 9 + R() * 9, 0, 1.1, 0.16, 0.03, 0, 0, 0xffffff, SIXCOL[i], 0.95); } lamp(sx, sy + 0.6, sz, SUN, 10 - 3 * smooth(DOWN + 0.5, 5, t), dt); }
    }, beats: [[0.5, () => { thunder(sx - 36, sz - 50, 0.8); emit("note", 45, sx, sy, sz, { v: 1.5, d: 4 }); }], [1.4, () => thunder(sx + 44, sz - 34, 0.7)], [DOWN, () => {
      for (let i = 0; i < 6; i++) { const [c, s] = bear(i), x = sx + c * RAD, z = sz + s * RAD; bolt(sx + c * 1.5, sy + 80, sz + s * 1.5, x, sy + 0.5, z, SIXCOL[i]); leave(x, sy + 0.12, z, Object.assign({ r0: 0.4, r1: 3.6, life: 1.1, kind: 2, a: 0xffffff, b: SIXCOL[i] }, LIE)); puff(EARTH, x, sy + 0.2, z, 0.5, 4, 12, 1); emit("note", [45, 52, 57, 61, 64, 69][i], x, sy, z, { v: 0.8, d: 5 }); }
      for (const [r, s, k] of [[15, 1.2, 2], [22, 2.2, 6]]) leave(sx, sy + 0.16, sz, Object.assign({ r0: 1, r1: r, life: s, kind: k, a: 0xfff2d0, b: 0xc9a2ff, ease: 2 }, LIE)); S.weather.flash = 1.3; flash(sx, sy + 3, sz, SUN, 8); boom(1.4); emit("thud", sx, sy, sz, 1); emit("thunder", sx, sz); }], [DOWN + 0.35, () => ring(PRIMER.everyedge ? PRIMER.everyedge.fair || PRIMER.everyedge.page : EDGES.wind, 0xffd890, sx, sy + 0.2, sz, [0, 1, 0], RAD, 5, 69)]] });
  const [k0, k1] = bear(1), kx = sx + k0 * RAD, kz = sz + k1 * RAD;
  shot("scar", 4.8, 16.9, { sky: "haze", see: ["blade1", 0.4], near: 1, line: "Six swords, one <b>Scar</b>, three hundred years of quiet.",
    lens(u) { const e = io(u); look(kx + lerp(1.6, 2.5, e), sy + lerp(1.0, 1.35, e), kz + lerp(3.0, 4.5, e), kx - 0.55, sy + lerp(1.2, 1.05, e), kz - 0.4, lerp(38, 46, e)); },
    act(t, dt) { for (let i = 0; i < 6; i++) { const [c, s] = bear(i); blade(i, sx + c * RAD, sy - 0.66, sz + s * RAD, 0.05, -Math.atan2(s, c), 0.12); } put("keeper", kx - 1.35, sy, kz + 0.95, facing(0, 0, 1, 0.9), dt, { pose: "sitGround", hold: null, lookY: 0.35 * smooth(1.6, 2.4, t) }); put("cat", kx - 0.35, sy, kz + 0.75, facing(0, 0, 0.9, 0.5), dt, {}); if (chance(9, dt)) hum(kx, sy + 0.1, kz, 1.4, 0.4); } });

  // ---------------- Wick, last night
  const w = P.wick, wx = w.x, wz = w.z, W0 = (x, z) => height(x, z), hx = wx + 0.588 * 13, hz = wz + 0.809 * 13, dx = 0.588, dz = 0.809; // the road out to the south-east
  shot("wick", 6.2, 20.7, { sky: "clear", see: ["man", 1.1], also: "husk", near: 1, line: "But when mana runs out of a thing, the thing does not die. It goes <b>hollow</b>.",
    lens(u) { const e = io(u); look(hx - dx * lerp(2.9, 1.75, e) + dz * lerp(1.7, 0.55, e), W0(hx, hz) + lerp(1.05, 0.82, e), hz - dz * lerp(2.9, 1.75, e) - dx * lerp(1.7, 0.55, e), hx, W0(hx, hz) + lerp(0.92, 1.02, e), hz, lerp(48, 40, e)); },
    act(t, dt) {
      const turned = t > 4.55, y = W0(hx, hz), o = { pose: "kneel", hold: null, lookX: t < 3.6 ? 0.3 - 1.0 * smooth(1.2, 3.2, t) : -0.7 + 1.35 * smooth(4.7, 5.3, t), wind: 0.4 }, f = facing(0, 0, -dx, -dz); if (turned && !quiet) A.cast.man.root.visible = false; else put("man", hx, null, hz, f, dt, o); if (A.cast.husk) A.cast.husk.root.visible = false; if (turned || quiet) put("husk", hx, null, hz, f, dt, Object.assign(o, { stagger: 0.25 * (1 - smooth(4.6, 5.2, t)) }));
      const m = A.cast.man; m.tint.value.set(0.02, 0.02, 0.045, 0.85 * smooth(1.0, 4.2, t)); if (m.feel) m.feel([smooth(3.4, 4.2, t), 0, 0.25 * (1 - smooth(2, 4, t)), 0.8, 0, 0.3 * (1 - smooth(1, 3, t))], dt); // the light goes out of them from the middle, and up
      const k = smooth(0.2, 1.2, t) * (1 - smooth(3.6, 4.5, t)); if (k > 0) { lamp(hx - dx * 0.45, y + 0.95, hz - dz * 0.45, WATER, 0.5 * k, dt); if (chance(75 * k, dt)) spark(hx - dx * 0.2 + (R() - 0.5) * 0.3, y + 0.75 + R() * 0.45, hz - dz * 0.2 + (R() - 0.5) * 0.3, (R() - 0.5) * 0.4, 0.7 + R() * 1.1, (R() - 0.5) * 0.4, 2, 0.05, 0.01, -0.2, 0, 0xe0f6ff, DEEP, 1); }
    }, beats: [[0.4, () => emit("note", 76, hx, 57, hz, { v: 0.8, d: 3 })], [1.7, () => emit("note", 69, hx, 57, hz, { v: 0.7, d: 3 })], [3.0, () => emit("note", 62, hx, 57, hz, { v: 0.7, d: 3 })], [4.55, () => { emit("note", 38, hx, 57, hz, { v: 1, bad: 1, d: 3 }); puff(DARK, hx, W0(hx, hz) + 1, hz, 0.4, 1.5, 16, 0.4); }]] });
  const road = (d, s) => [wx + dx * d + dz * s, wz + dz * d - dx * s];
  shot("wick", 5.0, 21.6, { sky: "mist", see: ["hollow0", 1.3], line: "And it goes looking.",
    lens(u) { const e = io(u), [x, z] = road(lerp(13, 11.8, e), lerp(1.6, 1.1, e)), [a, b] = road(30, 0); look(x, W0(x, z) + lerp(0.5, 0.75, e), z, a, W0(a, b) + lerp(1.7, 1.55, e), b, lerp(34, 42, e)); },
    act(t, dt) {
      for (let i = 0; A.cast["hollow" + i]; i++) { const v = 1.25 + (i * 0.37 % 1) * 0.4, d = 23.5 + i * 1.9 - t * v, [x, z] = road(d, [0.1, -1.5, 1.7, -0.6, 2.5, -2.6, 0.8, -1.7][i]); put("hollow" + i, x, null, z, facing(0, 0, -dx, -dz), dt, { speed: v, lookY: Math.sin(i * 2.4) * 0.4, wary: 0.3 }); }
      for (let i = 0; A.cast["rat" + i]; i++) { const d = 58 + (i * 0.7549 % 1) * 20 - t * 10.5, [x, z] = road(d, ((i * 0.5698 % 1) - 0.5) * 9); put("rat" + i, x, null, z, facing(0, 0, -dx, -dz), dt, { speed: 9 }); if (d < 9) A.cast["rat" + i].root.visible = false; } if (chance(5, dt)) { const [x, z] = road(22 + R() * 14, (R() - 0.5) * 12); spark(x, W0(x, z) + 0.4, z, -0.3, 0.1, -0.3, 3, 1.4, 3, 0, 3, 0x8a94b8, 0x5a648a, 0.12, true); }
    } });
  shot("wick", 5.0, 21.9, { sky: "clear", see: ["folk0", 1], line: "Last night it came to <b>Wick</b>. Nineteen houses,",
    lens(u) { const e = io(u); look(wx + lerp(7.5, 5.8, e), W0(wx, wz) + lerp(3.4, 2.2, e), wz + lerp(11.5, 9.5, e), wx - 5.5, W0(wx, wz) + lerp(3.1, 3.4, e), wz - 20, lerp(50, 44, e)); },
    act(t, dt) {
      for (let i = 0; A.cast["folk" + i]; i++) { const d = t * 2.9 + i * 0.7, x = wx + [1.6, 3.4, -4.4, 6][i] - d * [0.34, 0.42, 0.22, 0.5][i], z = wz + 0.5 + [0, 1.2, -1.5, -3][i] - d; put("folk" + i, x, null, z, facing(0, 0, -[0.34, 0.42, 0.22, 0.5][i], -1), dt, { speed: 3, wary: 0.65, lookY: (i % 2 ? -1 : 1) * 1.1 * smooth(0.45, 1, t - i * 0.47) * (1 - smooth(1.16, 1.8, t - i * 0.47)) }); }
      for (let i = 0; A.cast["hollow" + i]; i++) { const x = wx + [4.6, 2.4, 6.8, 0.2, 5.4, 3.2, 8.4, -1.4][i] - t * 0.35, z = wz + [5.6, 7.0, 4.4, 5.2, 9.8, 10.6, 6.6, 8.6][i] - t * 1.5; put("hollow" + i, x, null, z, facing(0, 0, -0.25, -1), dt, { speed: 1.6, wary: 0.4 }); }
      for (let i = 0; A.cast["rat" + i]; i++) { const x = wx + 9 - (i * 0.7549 % 1) * 17 - t * 0.8, z = wz + 13 + (i * 0.5698 % 1) * 10 - t * 6; put("rat" + i, x, null, z, facing(0, 0, -0.15, -1), dt, { speed: 6.4 }); } if (!quiet) dusk(clamp((t - 0.6) / 3.6, 0, 1)); if (!A.fires) A.fires = [[-11, -19], [9, -21]]; if (!quiet) for (const [a, b] of A.fires) if (chance(80, dt)) flame(wx + a + (R() - 0.5) * 2.4, W0(wx + a, wz + b) + 0.3, wz + b + (R() - 0.5) * 1.6, 0.2, 1.2 + R() * 1.6, 0, 0.9, 0.7 + R() * 0.5); lamp(wx - 11, W0(wx, wz) + 1.6, wz - 17, FIRE, 14, dt);
    } });
  const lx = wx - 1, lz = wz - 27, ly = W0(lx, lz) + 9;
  shot("wick", 3.4, 22.1, { sky: "clear", see: ["bell", 0.3], near: 1, line: "one <b>bell</b>.",
    lens(u) { look(lx + 1.55, ly - 1.0 + u * 0.12, lz + 2.1 - u * 0.25, lx, ly + 0.28, lz, lerp(42, 36, u)); }, act(t, dt) { const s = Math.cos((t - 0.35) * Math.PI / 0.925) * 0.62 * smooth(-0.48, 0.35, t) * (1 - 0.46 * smooth(2.2, 3.4, t)); const f = put("bell", lx, ly, lz, 0.5, dt);
      // The clapper trails the shell to the rim, then rebounds after each ring.
      f.pivot.rotation.z = s;
      f.clapper.rotation.z = -s * 0.94 + 0.075 * Math.sin((t - 0.35) * Math.PI / 0.925);
      if (!quiet) dusk(1); }, beats: [[0.35, ding], [1.27, ding], [2.2, ding]] });
  const px = wx + 3, pz = wz + 10; LIES[0] = px; LIES[1] = pz;
  shot("wick", 6.8, 22.6, { see: ["you", 0.2], near: 1, line: "And <b>you</b>.",
    lens(u, t) { const e = out(clamp(t / 6, 0, 1)), a = 0.9 - e * 1.1, r = lerp(5.2, 1.25, e), g = W0(px, pz); look(LIES[0] + Math.cos(a) * r, g + lerp(9.5, 1.65, e), LIES[1] + Math.sin(a) * r, LIES[0], g + 0.2, LIES[1], lerp(52, 42, e)); },
    act(t, dt) {
      const y = W0(px, pz); if (A.cast.you) { put("you", px, null, pz, 0.6, dt, { dead: 4, wind: 0.3 }); if (t < 0.05) { spot("you", "chest", V); LIES[0] = V.x; LIES[1] = V.z; } } for (let i = 0; i < 3; i++) { const q = t + i * 0.6; put("hollow" + i, px - 3.1 - i * 1.3 + q * 0.95, null, pz - 2.6 - i * 0.8, facing(0, 0, 1, 0.05), dt, { speed: 0.95 }); } if (!quiet) dusk(1);
      const k = smooth(2.6, 6.2, t), at = A.cast.you ? spot("you", "head", V) : V.set(px, y, pz), sxx = at.x + Math.cos(t * 1.6) * (1.9 * (1 - k) + 0.3), szz = at.z + Math.sin(t * 1.6) * (1.9 * (1 - k) + 0.3), syy = y + lerp(3.6, 0.75, k); if (t > 2.4) { lamp(sxx, syy, szz, SUN, 2.6, dt); if (chance(60, dt)) spark(sxx, syy, szz, (R() - 0.5) * 0.3, 0.1, (R() - 0.5) * 0.3, 0.6, 0.1, 0.01, 0.4, 0, 0xfff6d8, 0xffa52e, 1); }
    }, beats: [[3.4, () => emit("note", 81, px, 57, pz, { v: 0.6, d: 3 })], [4.6, () => emit("note", 88, px, 57, pz, { v: 0.5, d: 3 })]] });
  return l;
  function ding() { emit("life", "bell", lx, ly, lz, "call"); if (!CALM.matches) boom(0.05); }
}
/* Where you came to lie. Nobody falls twice the same way (flesh.js), so the lens is told, once, as the shot begins. */
const LIES = [0, 0];
/** One of the six, upright; y is where its point is, for they are not all as long as each other. lit 0..1: how much of what is in it shows. */
function blade(i, x, y, z, lean, a, lit) { const b = A.cast["blade" + i]; if (!b) return; b.root.visible = true; b.root.position.set(x, y + b.long, z); b.root.rotation.set(lean || 0, a || 0, (lean || 0) * 0.6); b.root.traverse((o) => { if (o.userData && o.userData.tint) { const c = C1.set(SIXCOL[i]); o.userData.tint.value.set(c.r * 2, c.g * 2, c.b * 2, 0.45 * (lit || 0)); } }); }
const C1 = new THREE.Color();
function page_(b, k, tx, ty, tz, fast) { const N = compile(PRIMER[k].page).root, l = Math.hypot(tx - b.x, ty - b.y, tz - b.z); par.run(Object.assign({}, N, { when: null, wait: 0, gather: 0, speed: N.speed * (fast || 1) }), { by: b, x: b.x, y: b.y, z: b.z, dx: (tx - b.x) / l, dy: (ty - b.y) / l, dz: (tz - b.z) / l, tx, ty, tz, out: 1, in: 1, slot: "air", target: null }); }
/* The windows of Wick go out one by one. They are in the walls of the houses, as light painted on (aux.x over 1: paint.js), so what puts them out is a dark pane hung in front of each: all of them one mesh, in
 * the order they go, and of which more and more is drawn. */
function shutters() {
  const t = towns.get("wick"); if (!t || !t.up || !t.meshes || A.panes) return; const w = P.wick, tri = []; for (const m of t.meshes) { const g = m.geometry; if (!g || !g.attributes.aux) continue; const p = g.attributes.position.array, n = g.attributes.normal.array, a = g.attributes.aux.array, s = g.attributes.aux.itemSize, ix = g.index && g.index.array, N = ix ? ix.length : p.length / 3; for (let i = 0; i < N; i += 3) { const v = ix ? ix[i] : i; if (a[v * s] <= 1) continue; const q = []; for (let k = 0; k < 3; k++) { const e = (ix ? ix[i + k] : i + k) * 3; q.push(p[e] + n[e] * 0.035, p[e + 1] + n[e + 1] * 0.035, p[e + 2] + n[e + 2] * 0.035); } tri.push([Math.hypot(q[0] - w.x - 40, q[2] - w.z - 40) + Math.sin(Math.floor(q[0] / 5) * 7 + Math.floor(q[2] / 5) * 13) * 14, q]); } }
  tri.sort((x, y) => x[0] - y[0]); const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(tri.flatMap((q) => q[1]), 3)); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x0c101c, side: THREE.DoubleSide })); m.frustumCulled = false; g.setDrawRange(0, 0); scene.add(m); A.panes = { m, n: tri.length };
}
function dusk(k) { if (!A.panes) shutters(); if (A.panes) A.panes.m.geometry.setDrawRange(0, Math.floor(A.panes.n * k / 2) * 6); }

/* ---------------------------------------------------------------
   Putting it on
   --------------------------------------------------------------- */
const drop = (cast) => { for (const k in cast) if (k !== "you") cast[k].dispose(); };
/** Build one of the next place's people, if there is a frame to do it in. */
function hire(all) { if (!next) return; const k = next.todo[0]; if (!k) return; const go = () => { const id = next.todo.shift(), f = next.make[id](); f.root.visible = false; scene.add(f.root); next.cast[id] = f; }; if (all) while (next.todo.length) go(); else turn("opening", go); }
const book = (at) => { const make = CAST[at](); next = { at, make, todo: Object.keys(make), cast: {} }; };
/** Take down whatever is up. */
function strike() { if (!A) return; vfx.clear(); if (A.slowed) S.slow = 1; A.slowed = false; for (const h of A.rings) h.done(); A.rings.length = 0; for (const k in A.by) { const b = A.by[k]; for (const p of par.parcels) if (p.by === b && p.state !== "gone") par.lost(p, true); gone(b); } par.clear(); A.by = {}; fields.clear(); if (A.panes) { scene.remove(A.panes.m); A.panes.m.geometry.dispose(); A.panes.m.material.dispose(); } A.panes = null; drop(A.cast); A.cast = {}; if (me && me.fig) me.fig.root.visible = true; }
const show = (v) => { for (const k in A.cast) A.cast[k].root.visible = v; if (me && me.fig) me.fig.root.visible = false; };
const FILM = {
  /** Before anything: what the sky was, so that it can be that again. */
  begin(shots) { this.end(); const w = S.weather; A = { at: "", shots, q: null, cast: {}, by: {}, rings: [], beat: 0, clock: S.clock, sky: Object.assign({}, w, { wind: w.wind.slice() }), wet: U.wet.value, white: U.white.value }; document.body.classList.add("filming"); book(shots[0].at); this.set(shots[0]); },
  ahead(q) { if (!next || next.at !== q.at) { if (next) drop(next.cast); book(q.at); } },
  /** Behind the black: the last place's people go, this one's are stood where they begin, and have been standing there a while. */
  set(q) {
    if (!next || next.at !== q.at) { if (next) drop(next.cast); book(q.at); } hire(true); strike(); A.at = q.at; A.cast = next.cast; next = null; if (q.at === "wick" && me && me.fig) A.cast.you = me.fig; A.q = null; A.beat = 0; this.weather(q); quiet = true; try { for (const s of A.shots.filter((s) => s.at === q.at).reverse()) for (let i = 0; i < 14; i++) s.act(0, 0.05); } finally { quiet = false; } show(true);
    if (q.at === "vantry") renderer.initTexture(circleTex(PRIMER.firedragon.page, 0xffa040));
  },
  weather(q) { S.clock = q.h; if (q.sky) sky.force(q.sky); },
  /** One picture's worth. t: seconds into the shot; still: nobody is watching yet. */
  frame(q, t, dt, still) {
    if (!A) return; if (still) { S.clock = q.h; if (q.at === "wick" && !A.panes) shutters(); return; }
    if (A.q !== q) { A.q = q; A.beat = 0; A.lamp = 0; for (const h of A.rings) h.done(); A.rings.length = 0; this.weather(q); show(false); if (q.at === "scar") { U.wet.value = q.sky === "storm" ? 0.8 : 0; for (let i = 0; i < 6; i++) { const g = A.cast["bearer" + i].hold.R; if (g) g.visible = true; } } quiet = true; try { for (let i = 0; i < 5; i++) q.act(0, 0.05); } finally { quiet = false; } }
    S.clock = q.h2 ? lerp(q.h, q.h2, clamp(t / q.t, 0, 1)) : q.h; q.act(t, dt); while (q.beats && A.beat < q.beats.length && q.beats[A.beat][0] <= t) q.beats[A.beat++][1](); hire(false);
  },
  /** The lens for a moment of a shot, and how it shakes. */
  lens(q, t) { const u = clamp(t / q.t, 0, 1); q.lens(CALM.matches ? 0.5 : u, t); return LENS; },
  shake(dt) { const k = takeShake(dt); return CALM.matches ? 0 : Math.min(0.6, k); },
  /** Told to stop, or at the end of it: as if it had never been. */
  end() { if (next) { drop(next.cast); next = null; } if (!A) return; strike(); takeShake(99); Object.assign(S.weather, A.sky); U.wet.value = A.wet; U.white.value = A.white; S.clock = A.clock; document.body.classList.remove("filming"); A = null; },
  /** For tools/opening.mjs: who is in the picture. */
  on: () => A && A.q, roots: () => (A ? Object.values(A.cast).filter((f) => f !== (me && me.fig)).map((f) => f.root) : []), who: (id) => A && A.cast[id], props: () => (A ? { cast: Object.keys(A.cast).length, next: next ? Object.keys(next.cast).length : 0 } : null)
};
on("title", () => FILM.end());
export const OPENING = () => { const l = film(); for (const q of l) { q.lens(0, 0); q.a = LENS.p.slice(); } l.film = FILM; return l; };
