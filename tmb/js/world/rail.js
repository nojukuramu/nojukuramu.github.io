/* rail.js — the railway, running: what of it is near you, where every train is, and you on one of them.
 *
 * Nothing about it is instant. You wait on a platform, or run and catch hold; you pay, or you do not; and then you sit there
 * for three or four minutes while the country goes by, which is the point (railcine.js films it).
 *
 * A carriage is a floor that moves. The body's own laws (movement.js) know nothing of that and need not: between ticks, whoever is
 * aboard is moved by exactly as much as the carriage was, turn and all, so to them it stands still and the land does not. Leaping
 * on takes the train's speed off you and stepping off gives it back.
 *
 * Plugged in by wilds.js. Where things are: railroute.js. When: railtimes.js. What they are made of: railworks, railcars, railstops. */
import * as THREE from "three"; import { S, on, emit } from "../state.js"; import { save } from "../save.js"; import * as gfx from "../gfx.js"; import { paint, U } from "../paint.js"; import * as cam from "../camera.js"; import * as H from "../hero.js"; import * as terrain from "./terrain.js"; import * as towns from "./towns.js"; import * as geo from "./geo.js"; import { REALMS } from "./places.js"; import { newTrace } from "./brush.js";
import { loop, spur, lines, works, stations, along, nearest, BREAK, TRACKS } from "./railroute.js"; import * as times from "./railtimes.js"; import { stretch, stretches, lid, lapOf, SEG, spot, block, stick } from "./railworks.js"; import { parts, MARCH, AXLES, SEATS, LEN, FLOOR, ROOF } from "./railcars.js"; import { station, hands, DECK, frame as frameOf } from "./railstops.js"; import * as cine from "./railcine.js";
import { makeFigure, lookFor } from "../people.js"; import { pose } from "../pose.js"; import { mote } from "../magic/magicfx.js"; import { spawnGroup } from "../foes.js"; import { roll } from "../items.js"; import { Geo, mixc } from "../mesh.js"; import { L as LAY } from "../surfaces.js"; import { clamp, damp, lerp, smooth, wrapA, mulberry, h as el, esc } from "../util.js";

let W = null, still = null, moving = null, root = null, T = 0, ready = false, turn = 0; const TR = newTrace(), M4 = new THREE.Matrix4(), M5 = new THREE.Matrix4(), V = new THREE.Vector3(), Q4 = new THREE.Quaternion(), EU = new THREE.Euler(0, 0, 0, "YXZ"), ONE = new THREE.Vector3(1, 1, 1);
const flags = () => H.hero.flags, FARE = 24, calm = () => save.settings.shake < 0.08 || matchMedia("(prefers-reduced-motion: reduce)").matches;
const clockT = () => (S.day * 24 + S.clock) * 60; // a day is 1440 seconds (sky.js), so an hour of it is sixty

export function init(world) {
  W = world; if (!loop.n) return; times.begin(); still = paint({ rim: 0.14 }); moving = paint({ local: true, cel: 0, rim: 0.14 }); root = new THREE.Group(); gfx.scene.add(root); T = clockT(); ready = true; film.init();
  towns.up.set("rail:lamps", { p: { id: "rail:lamps", t: "rail", x: 0, z: 0, r: 1e9 }, meshes: [], left: 0, solids: [], spots: [], lamps: lights, things: [], fires: [], walks: [], smokes, extra: [], parts: [] });
  { const e = spur.n - 1, f = along(spur, spur.len - 44, {}), p = geo.placeById.mirehold, side = f.hx * (p.z - f.z) - f.hz * (p.x - f.x) > 0 ? 1 : -1; void e; stops = [...stations, { id: "mirehold", name: p.name, line: spur, s: spur.len - 44, x: f.x + f.hz * side * TRACKS, y: f.y, z: f.z - f.hx * side * TRACKS, hx: f.hx, hz: f.hz, side }]; }
}

/* ---------------------------------------------------------------
   What stands still, put up as you come and taken down behind you
   --------------------------------------------------------------- */
const near = new Map(), plain = new Map(), lids = new Map(), halls = new Map(), lights = [], smokes = []; let stops = [], scan = 0, jobs = [];
const mesh = (g, m, cast) => { const q = new THREE.Mesh(g, m); q.matrixAutoUpdate = false; q.castShadow = !!cast; q.receiveShadow = true; root.add(q); return q; };
const midOf = (L, q) => { const i = Math.min(q * SEG + SEG / 2, L.n - 1); return [L.x[i | 0], L.z[i | 0]]; };
function drop(map, k) { const o = map.get(k); map.delete(k); if (!o) return; for (const m of o.meshes || []) { root.remove(m); m.geometry.dispose(); if (m.userData.own) { m.material.map && m.material.map.dispose(); m.material.dispose(); } } for (const b of o.in || []) W.remove(b); for (const f of o.folk || []) f.fig.dispose(); relight(); }
function relight() { lights.length = 0; smokes.length = 0; for (const m of [near, halls]) for (const o of m.values()) { for (const l of o.lamps || []) lights.push(l); for (const l of o.smokes || []) smokes.push(l); } }
function put(S0) { for (const b of S0) W.add(b); return S0; }
/** Decide what there should be; one thing is built a frame, nearest first. */
function survey(x, z) {
  const R1 = gfx.Q.view < 1 ? 130 : 210, R2 = Math.min(1500, gfx.viewFar() * 0.85), RL = 330, want = []; jobs = want;
  for (const L of lines) for (let q = 0, n = stretches(L); q < n; q++) { const [mx, mz] = midOf(L, q), d = Math.hypot(mx - x, mz - z), k = L.name + q; if (d > R2 + 80) { if (plain.has(k)) drop(plain, k); if (near.has(k)) drop(near, k); if (lids.has(k)) drop(lids, k); continue; }
    if (d < R1 && !near.has(k)) want.push([d, () => { const s = stretch(L, q, 1); near.set(k, { meshes: s.g.empty ? [] : [mesh(s.g.build(), still, d < 150)], in: put(s.solids), lamps: s.lamps, bars: s.bars.map(gate), x: mx, z: mz }); relight(); look(k); }]); else if (d > R1 + 50 && near.has(k)) { drop(near, k); }
    if (d < R2 && !plain.has(k)) want.push([d + 60, () => { const s = stretch(L, q, 0); plain.set(k, { meshes: s.g.empty ? [] : [mesh(s.g.build(), still)] }); look(k); }]); look(k);
    const holes = d < RL ? works.filter((w) => w.kind === 2 && w.line === L).flatMap((w) => lapOf(w, q * SEG, Math.min(q * SEG + SEG, L.closed ? L.n : L.n - 1), L.closed ? L.n : 1e6).map(([a, b, o]) => [a, b, o ? Object.assign({}, w, { a: w.a + o, b: w.b + o }) : w])) : []; if (d > RL + 60 && lids.has(k)) drop(lids, k); else if (holes.length && !lids.has(k)) want.push([d - 100, () => { const c = [...terrain.chunks()].find((e) => e.mesh); if (!c) return; const l = holes.map(([a, b, w]) => lid(L, a * L.ds, b * L.ds, w)); lids.set(k, { meshes: l.map((e) => mesh(e.geo, c.mesh.material, true)), l, in: [], x: mx, z: mz, y: L.y[Math.min(L.n - 1, q * SEG)] }); }]); }
  for (const st of stops) { const d = Math.hypot(st.x - x, st.z - z); if (d > 420 && halls.has(st.id)) drop(halls, st.id); else if (d < 360 && !halls.has(st.id)) want.push([d - 40, () => raise(st)]); }
  if (!wreck.up && near_(wreck, x, z, 260)) want.push([50, raiseWreck]); else if (wreck.up && !near_(wreck, x, z, 340)) dropWreck(); want.sort((a, b) => a[0] - b[0]);
}
const near_ = (p, x, z, r) => p.x != null && Math.hypot(p.x - x, p.z - z) < r;
/** The plain version gives way to the full one, and comes back. */
function look(k) { const f = plain.get(k), n = near.has(k); if (f) for (const m of f.meshes) m.visible = !n; }
/** The hill over a tunnel holds you up only while you are on it. */
function tops(me) { for (const o of lids.values()) { const on_ = Math.hypot(o.x - me.x, o.z - me.z) < 75 && me.y > nearestY(me) + 5.4; if (on_ && !o.in.length) { o.in = o.l.flatMap((e) => e.make()); put(o.in); } else if (!on_ && o.in.length) { for (const b of o.in) W.remove(b); o.in = []; } } }
const nearestY = (p) => { const q = nearest(p.x, p.z); return q.L ? q.y : -99; };

/* ---------------- gates on the roads ---------------- */
let barGeo = null; const barred = [];
function gate(b) { if (!barGeo) { const g = new Geo(); g.on(LAY.planks); for (let i = 0; i < 9; i++) g.box(-0.05, -0.07, -0.6 - i * 0.62 - 0.6, 0.05, 0.07, -0.6 - i * 0.62, i & 1 ? 0xf0e8d8 : 0xb03a2c); g.on(LAY.metal).set(0, 0.4).box(-0.16, -0.22, 0.2, 0.16, 0.22, 0.75, 0x3a3b42); g.box(-0.14, -1.25, -0.14, 0.14, 0.12, 0.14, 0x3a3b42, 0.03).set(1, 0.4).on(0).ball(0, 0.24, -5.9, 0.1, 0.1, 0.1, 0xff7050, 8); barGeo = { bar: g.build() }; } const m = new THREE.Mesh(barGeo.bar, moving); m.castShadow = true; m.position.set(b.x, b.y + 1.15, b.z); m.rotation.order = "YXZ"; m.rotation.y = b.a; root.add(m); const o = Object.assign({ m, open: 1, t: 0 }, b); barred.push(o); return o; }
function gates(dt) { for (let i = barred.length - 1; i >= 0; i--) { const b = barred[i]; let alive = false; for (const n of near.values()) if (n.bars && n.bars.includes(b)) { alive = true; break; } if (!alive) { root.remove(b.m); barred.splice(i, 1); continue; } let shut = false; if (b.line === loop) for (const t of fleet) { const d = gapTo(t.w, t.tr.dir, b.s); if (d < Math.max(70, t.w.v * 9) || loop.len - d < LEN / 2 + 6) shut = true; } const was = b.open; b.open = clamp(b.open + (shut ? -dt : dt) * 0.35, 0, 1); b.m.rotation.x = smooth(0, 1, b.open) * 1.35; if (shut && was === 1) b.t = 0; if (shut && (b.t -= dt) < 0) { b.t = 0.85; emit("rail", "bell", { x: b.x, y: b.y + 2, z: b.z }); } } }
const gapTo = (w, dir, s) => (((s - w.s) * dir) % loop.len + loop.len) % loop.len;

/* ---------------- stations ---------------- */
let handGeo = null; const nameTex = (text, bg) => { const c = document.createElement("canvas"); c.width = 512; c.height = 112; const x = c.getContext("2d"); x.fillStyle = bg; x.fillRect(0, 0, 512, 112); x.strokeStyle = "#e8d8a8"; x.lineWidth = 5; x.strokeRect(10, 10, 492, 92); x.fillStyle = "#f6eed8"; x.textAlign = "center"; x.textBaseline = "middle"; const f = getComputedStyle(document.documentElement).getPropertyValue("--lore") || "serif"; x.font = "600 62px " + f; x.fillText(text, 256, 60, 460); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
function raise(st) {
  const s = station(st), o = { meshes: [mesh(s.g.build(), still, true)], in: put(s.solids), lamps: s.lamps, smokes: s.smokes, folk: [], s, st, x: st.x, z: st.z }; if (s.signs.length) { const col = "#" + new THREE.Color(REALMS[geo.placeById[st.id].realm].roof).multiplyScalar(0.55).getHexString(), m = new THREE.MeshLambertMaterial({ map: nameTex(st.name || geo.placeById[st.id].name, col), fog: true }); for (const q of s.signs) { const p = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 0.62), m); p.position.set(...q.p); p.rotation.y = q.a; p.userData.own = true; root.add(p); o.meshes.push(p); } }
  if (s.clock) { handGeo = handGeo || hands(); o.hands = []; for (const [p, r] of [[s.clock.a, -Math.PI / 2], [s.clock.b, Math.PI / 2]]) for (const g of handGeo) { const m = new THREE.Mesh(g, moving); m.position.set(...p); m.rotation.order = "YXZ"; m.rotation.y = s.clock.turn + r; root.add(m); o.hands.push(m); } } halls.set(st.id, o); relight();
}
const CLOTH = [0x6a7a4a, 0x7a5a48, 0x4a6a8a, 0x9a7a4a, 0x8a4a5a, 0x5a7a72];
const UNIFORM = { chest: { style: "cloth", a: 0x2c3f5a, b: 0xd0a050, t: 1 }, head: { style: "leather", a: 0x2c3f5a, b: 0xd0a050, t: 0 }, feet: { style: "leather", a: 0x33261e, b: 0x4a3426 } };
function person(seed, uniform) { const r = mulberry(seed), look = lookFor(seed); look.tall = Math.max(look.tall || 1, 0.92); const c = CLOTH[Math.floor(r() * 6)], g = uniform ? UNIFORM : { chest: { style: r() < 0.7 ? "cloth" : "robe", a: c, b: 0xe0d2b4, t: 1 }, feet: { style: "leather", a: 0x4a3426, b: 0x6a4e36 }, cloak: r() < 0.3 ? { a: 0x5a4a5a, b: 0xb09060, t: 0 } : null }, f = makeFigure(look, g, { plain: gfx.Q.view < 1 }); gfx.scene.add(f.root); return f; }
/** Who is on the platform: a porter who has worked here longer than the clock, and whoever is waiting. */
function platform(me, dt) {
  for (const o of halls.values()) { const d = Math.hypot(o.x - me.x, o.z - me.z); if (d < 75 && !o.folk.length && o.s.people.length) { const l = o.s.people.slice(0, gfx.Q.life < 0.5 ? 2 : 6); o.folk = l.map((p, i) => { const fig = person(1000 + stops.indexOf(o.st) * 40 + i, p.role === "porter"), at = p.seat ? [p.seat.x, p.seat.y, p.seat.z] : p.p; fig.root.position.set(...at); fig.root.rotation.y = p.seat ? p.seat.yaw : p.a; return { fig, role: p.role, sit: !!p.seat, at }; }); } else if (d > 110 && o.folk.length) { for (const f of o.folk) f.fig.dispose(); o.folk = []; }
    if (d < 60) for (const f of o.folk) { const dx = me.x - f.at[0], dz = me.z - f.at[2], q = Math.hypot(dx, dz), a = Math.atan2(-dx, -dz), close = q < 5 && Math.abs(me.y - f.at[1]) < 2; if (f.role === "porter" && close) f.fig.root.rotation.y += wrapA(a - f.fig.root.rotation.y) * (1 - Math.exp(-dt * 3)); pose(f.fig, { speed: 0, ground: true, sit: f.sit, wind: S.weather.gust, lookY: close ? clamp(wrapA(a - f.fig.root.rotation.y), -1, 1) : 0, talk: f.role === "porter" && asked > 0 }, dt); } }
}

/* ---------------------------------------------------------------
   The trains
   --------------------------------------------------------------- */
const fleet = times.TRAINS.map((tr) => ({ tr, w: { s: 0, v: 0 }, m: MARCH.map(() => new THREE.Matrix4()), yaw: MARCH.map(() => 0), y: 0, x: 0, z: 0, kit: null, far: null, roll: 0, chuff: 0, clack: 0, puffT: 0, sway: 0, crew: null, stood: true, d: 1e9 })), A = {}, B = {};
/** Set where a carriage is, from where the train's middle is. */
function setCar(t, i, s, out, sway) { const M = MARCH[i], d = t.tr.dir, c = s + M.at * d, k = M.len * 0.33; along(loop, c + k * d, A); along(loop, c - k * d, B); const lat = TRACKS * d, ax = A.x - A.hz * lat, az = A.z + A.hx * lat, bx = B.x - B.hz * lat, bz = B.z + B.hx * lat, dx = ax - bx, dz = az - bz, l = Math.hypot(dx, dz), yaw = Math.atan2(-dx, -dz); EU.set(Math.atan2(A.y - B.y, l), yaw, sway || 0); out.compose(V.set((ax + bx) / 2, (A.y + B.y) / 2, (az + bz) / 2), Q4.setFromEuler(EU), ONE); return yaw; }
function run(dt) { for (const t of fleet) { times.where(t.tr, T, t.w); const f = along(loop, t.w.s, A); t.x = f.x; t.y = f.y; t.z = f.z; } void dt; }
function place(t) { for (let i = 0; i < MARCH.length; i++) t.yaw[i] = setCar(t, i, t.w.s, t.m[i], 0); }

/* ---- something to be seen, and something to stand on */
function dress(t, full) {
  const K = parts(); if (full && !t.kit) { const g = new THREE.Group(), cars = MARCH.map((M) => { const m = new THREE.Mesh(K[M.k].geo, moving); m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = true; g.add(m); return m; }), n = MARCH.reduce((q, M) => q + AXLES[M.k].filter((a) => a[1] < 0.6).length, 0), small = new THREE.InstancedMesh(K.small, moving, n), big = new THREE.InstancedMesh(K.big, moving, 3), sig = new THREE.Mesh(K.sigil, moving), rod = new THREE.Mesh(K.rods, moving), lamp = new THREE.InstancedMesh(K.lamp, moving, 6); for (const q of [small, big, sig, rod, lamp]) { q.frustumCulled = false; g.add(q); } big.castShadow = true; sig.matrixAutoUpdate = rod.matrixAutoUpdate = false; root.add(g); t.kit = { g, cars, small, big, sig, rod, lamp }; } else if (!full && t.kit) { root.remove(t.kit.g); for (const q of [t.kit.small, t.kit.big, t.kit.lamp]) q.dispose(); t.kit = null; }
}
function dressFar(t, on_) { if (on_ && !t.far) { const K = parts().far, g = new THREE.Group(); t.far = { g, cars: MARCH.map((M) => { const m = new THREE.Mesh(K[M.k], moving); m.matrixAutoUpdate = false; g.add(m); return m; }) }; root.add(g); } else if (!on_ && t.far) { root.remove(t.far.g); t.far = null; } }
const local = (x, y, z, rx, ry, rz) => M5.compose(V.set(x, y, z), Q4.setFromEuler(EU.set(rx || 0, ry || 0, rz || 0)), ONE);
/** Everything that turns, swings or shines, set for this frame. */
function show(t, dt) {
  const c = S.cam, d = t.d = Math.hypot(t.x - c.x, t.z - c.z), R = gfx.viewFar(), full = d < (gfx.Q.view < 1 ? 150 : 260); dress(t, full); dressFar(t, !full && d < R + 60); if (!full && !t.far) return; place(t); const v = t.w.v; t.roll += v * dt; const set = full ? t.kit : t.far; set.cars.forEach((m, i) => { m.matrix.copy(t.m[i]); m.matrixWorldNeedsUpdate = true; }); if (!full) { steam(t, dt, 0.35); return; }
  const k = t.kit; let n = 0, b = 0; MARCH.forEach((M, i) => { for (const [z, r] of AXLES[M.k]) { M4.multiplyMatrices(t.m[i], local(0, r, z, -t.roll / r)); if (r > 0.6) k.big.setMatrixAt(b++, M4); else k.small.setMatrixAt(n++, M4); } }); k.small.instanceMatrix.needsUpdate = k.big.instanceMatrix.needsUpdate = true;
  k.sig.matrix.multiplyMatrices(t.m[0], local(0, 2.18, -4.78, 0, 0, -(t.roll * 0.32 + S.time * 0.25))); const a = -t.roll / 0.8; k.rod.matrix.multiplyMatrices(t.m[0], local(0, 0.8 - Math.sin(a) * 0.36, Math.cos(a) * 0.36)); k.sig.matrixWorldNeedsUpdate = k.rod.matrixWorldNeedsUpdate = true;
  const q = Math.min(1, v / 12); let j = 0; for (const i of [1, 2]) for (const z of [-3.5, 0, 3.5]) { M4.multiplyMatrices(t.m[i], local(0, 4.05, z, Math.sin(S.time * 2.3 + z) * 0.05 * q, 0, Math.sin(S.time * 3.1 + z * 2 + i) * 0.13 * q)); k.lamp.setMatrixAt(j++, M4); } k.lamp.instanceMatrix.needsUpdate = true; steam(t, dt, 1);
}
/** What comes out of the chimney: pale, a little blue where the mana did not all burn. */
function steam(t, dt, k) { if (t.d > 700 || !dt) return; t.puffT -= dt * (t.w.stop ? 2.2 : 5 + t.w.v * 0.5) * k * gfx.Q.motes; while (t.puffT < 0) { t.puffT++; V.set(0, 4.6, -3.05).applyMatrix4(t.m[0]); const f = t.w.v * t.tr.dir, h = along(loop, t.w.s, A), j = () => Math.random() - 0.5, big = 0.7 + Math.random() * 0.6; mote(V.x + j() * 0.3, V.y, V.z + j() * 0.3, h.hx * f * 0.25 + j(), 2.6 + Math.random() * 1.4, h.hz * f * 0.25 + j(), 2.2 + Math.random() * 2.2, 0.45 * big, 2.7 * big / Math.sqrt(k), -0.12, 3, 0xf6f4f0, 0xdfe8f0, 0.4, true); if (Math.random() < 0.35 && k === 1) mote(V.x, V.y, V.z, h.hx * f * 0.3 + j() * 2, 2.5 + Math.random() * 2, h.hz * f * 0.3 + j() * 2, 0.7 + Math.random(), 0.06, 0.01, 1.5, 1, 0xbff4ff, 0x3a9ad8, 0.9); if (t.w.stop && k === 1 && Math.random() < 0.5) { const e = Math.random() < 0.5 ? 1 : -1; V.set(1.25 * e, 0.8, -4.1).applyMatrix4(t.m[0]); mote(V.x, V.y, V.z, j() - h.hz * e, 0.5, j() + h.hx * e, 1.6, 0.25, 1.4, -0.05, 3, 0xffffff, 0xe8eef2, 0.3, true); } } }

let brushes = [];
/** The brushes of the carriages within reach of you, where they are now. */
function harden(me) {
  for (const b of brushes) W.remove(b); brushes.length = 0; const K = parts(); for (const t of fleet) { if (Math.hypot(t.x - me.x, t.z - me.z) > LEN * 0.5 + 14 || Math.abs(t.y - me.y) > 16) continue; MARCH.forEach((M, i) => { const m = t.m[i]; V.set(me.x, me.y, me.z).applyMatrix4(M4.copy(m).invert()); const lx = V.x, ly = V.y, lz = V.z; if (Math.abs(lz) > M.len / 2 + 2.6 || Math.abs(lx) > 5) return; const inside = Math.abs(lx) < 1.5 && ly > 0.8 && ly < 3.4; for (const s of K[M.k].solids) { if (s.inside && !inside || s.outside && inside) continue; if (s.inside && (Math.abs((s.v[0][2] + s.v[6][2]) / 2 - lz) > 1.9)) continue; const v = s.v.map((p) => V.set(p[0], p[1], p[2]).applyMatrix4(m).toArray()), b = block(v.slice(0, 4), v.slice(4), "wood"); b.rail = t; b.car = i; W.add(b); brushes.push(b); } }); }
}

/* ---------------------------------------------------------------
   You, on it
   --------------------------------------------------------------- */
export let ride = null; let seat = null, asked = 0, off = 0, before = new THREE.Matrix4();
const into = (m, x, y, z) => V.set(x, y, z).applyMatrix4(M4.copy(m).invert()), speedOf = (t) => { const f = along(loop, t.w.s, A), v = t.w.v * t.tr.dir; return [f.hx * v, f.slope * v, f.hz * v]; };
const carAt = (t, x, y, z, pad) => { let best = -1, bd = 1e9; for (let i = 0; i < MARCH.length; i++) { const p = into(t.m[i], x, y, z), d = Math.abs(p.z) - MARCH[i].len / 2; if (Math.abs(p.x) < pad && p.y > 0.75 && p.y < 7.5 && d < 0.35 && d < bd) { bd = d; best = i; } } return best; };
function board(t, i, me) { const v = speedOf(t), fast = Math.hypot(me.vx - v[0], me.vz - v[2]), k = fast > 3 ? 3 / fast : 1; me.vx = (me.vx - v[0]) * k; me.vz = (me.vz - v[2]) * k; if (!me.onGround) me.vy -= v[1]; ride = { t, car: i, since: 0, paid: flags().railTicket === 1, last: t.w.at, caught: 0, told: 0 }; if (t.w.v > 5) { emit("rail", "caught", me); if (!flags().leapt) { flags().leapt = 1; emit("say", "You are on. Nobody has asked you for anything yet."); } } S.riding = { seat: false, shot: null }; }
function alight(me, keep) { if (!ride) return; if (keep) { const v = speedOf(ride.t); me.vx += v[0]; me.vz += v[2]; me.vy += Math.max(0, v[1]); } stand(true); if (flags().railTicket === 1 && ride.moved) { flags().railTicket = 0; } ride = null; S.riding = null; off = 0.5; }
/** Move whoever is aboard by what the carriage did. */
function carry(me) {
  const t = ride.t, m = t.m[ride.car], p = into(before, me.x, me.y, me.z).clone(); p.applyMatrix4(m); const dx = p.x - me.x, dy = p.y - me.y, dz = p.z - me.z; me.x = p.x; me.y = p.y; me.z = p.z; if (me.dy != null) me.dy += dy; const a = wrapA(t.yaw[ride.car] - ride.yaw); ride.yaw = t.yaw[ride.car]; if (a) { S.view.yaw += a; me.face += a; me.yaw += a; me.look += a; const c = Math.cos(a), s = Math.sin(a), vx = me.vx; me.vx = vx * c + me.vz * s; me.vz = me.vz * c - vx * s; film.turned(a); } if (cam.carry) cam.carry(dx, dy, dz); for (const b of S.bodies) void b;
}
function aboard(me, dt) {
  off -= dt; if (ride) { ride.since += dt; const t = ride.t; if (seat) { hold(me); } if (me.dead) return alight(me); const i = carAt(t, me.x, me.y, me.z, 1.95), g = me.onGround && me.groundBrush, foreign = g && !g.rail && !seat; if (i < 0 || foreign || g && g.rail && g.rail !== t) { const lost = !t || into(t.m[ride.car], me.x, me.y, me.z).length() > 40; return alight(me, !lost); } if (i !== ride.car) { ride.car = i; ride.yaw = t.yaw[i]; } conduct(me, dt); return; }
  if (off > 0 || me.dead) return; for (const t of fleet) { if (Math.hypot(t.x - me.x, t.z - me.z) > LEN / 2 + 8 || Math.abs(t.y - me.y) > 12) continue; const g = me.onGround && me.groundBrush && me.groundBrush.rail === t && me.groundTicks !== -1, i = carAt(t, me.x, me.y, me.z, 1.6); if (i >= 0 && (g || !me.onGround && into(t.m[i], me.x, me.y, me.z).y > 1.0)) { board(t, i, me); ride.yaw = t.yaw[i]; return; }
    // in front of it
    const p = into(t.m[0], me.x, me.y, me.z); if (t.w.v > 4 && Math.abs(p.x) < 1.75 && p.y > -1.5 && p.y < 3 && p.z < -3.8 && p.z > -6.6 - t.w.v * dt * 2) { const v = speedOf(t), e = p.x < 0 ? -1 : 1, f = along(loop, t.w.s, A), lat = e; off = 1.2; me.hurt(Math.min(me.maxHp * 0.45, t.w.v * 1.7 + me.maxHp * 0.12), "blow", null, {}); me.x += -f.hz * t.tr.dir * lat * 1.4; me.z += f.hx * t.tr.dir * lat * 1.4; me.shove(v[0] * 0.35 - f.hz * t.tr.dir * lat * 9, 6.5, v[2] * 0.35 + f.hx * t.tr.dir * lat * 9); emit("say", "The train was not going to stop. It has been said."); emit("thud"); return; } }
}

/* ---------------- sitting down ---------------- */
const roofSeat = (i) => ({ car: i, x: 0, y: i === 3 ? FLOOR + 0.3 : 4.31, z: i === 3 ? -0.85 : 1.5, yaw: i === 3 ? Math.PI : 0, roof: true });
let double = null;
function sit(q) { const me = S.me; seat = q; me.vx = me.vy = me.vz = 0; me.act = null; hold(me); if (double) double.dispose(); double = makeFigure(H.hero.look, H.outfit(H.hero.eq)); gfx.scene.add(double.root); S.riding = { seat: true, shot: null }; film.start(); }
function stand(quiet) { if (!seat) return; const me = S.me, q = seat; seat = null; film.stop(); if (double) { double.dispose(); double = null; } if (me) { me.fig.root.visible = true; if (ride) { const m = ride.t.m[ride.car]; V.set(q.roof ? q.x : 0, q.roof ? q.y + 0.05 : FLOOR + 0.03, q.z).applyMatrix4(m); me.x = V.x; me.y = V.y; me.z = V.z; me.dy = me.y; } me.vx = me.vy = me.vz = 0; } if (S.riding) S.riding = { seat: false, shot: null }; void quiet; }
function hold(me) { const m = ride.t.m[seat.car]; V.set(seat.x, seat.y + (seat.roof ? 0 : 0.02), seat.z).applyMatrix4(m); me.x = V.x; me.y = V.y; me.z = V.z; me.dy = me.y; me.vx = me.vy = me.vz = 0; me.onGround = true; me.sliding = false; me.face = ride.t.yaw[seat.car] + seat.yaw; ride.car = seat.car; ride.yaw = ride.t.yaw[seat.car]; }

/* ---------------- the conductor ---------------- */
const LINES = ["Tickets, please.", "Ticket? No hurry. We have until the next stop.", "I do not remember you getting on, and I remember everybody."], ROOFLINES = ["I can hear you up there!", "There is a charge for roofs! There is not, but there should be!"], SACKS = ["That wagon is for goods. What are you, then?", "The goose has a ticket. I only mention it."];
function conduct(me, dt) {
  const t = ride.t, w = t.w; if (w.v > 1) ride.moved = true; asked = Math.max(0, asked - dt); const p = into(t.m[ride.car], me.x, me.y, me.z), inside = (ride.car === 1 || ride.car === 2) && p.y < 3.2; ride.inside = inside;
  if (ride.last !== w.at && w.stop) { ride.last = w.at; if (!ride.paid && ride.told && ride.moved && (ride.inside || ride.car === 3) && !ride.excused) putOff(me, w.at); if (!ride) return; }
  if (!ride.paid && !w.stop && w.gone > 16 && !ride.told && ride.since > 9) { ride.told = 1; const r = Math.floor(Math.random() * 2); if (inside) { emit("say", LINES[Math.floor(Math.random() * 3)]); } else emit("say", (ride.car === 3 ? SACKS : ROOFLINES)[r]); }
}
function putOff(me, at) { const o = halls.get(at.id), g = o && o.s.f; stand(true); ride && (ride.moved = false); alight(me); if (g) { const right = 1; void right; const p = g.W(5.4, DECK + 0.05, 8); me.x = p[0]; me.y = p[1]; me.z = p[2]; } emit("say", "The conductor puts you off at " + geo.placeById[at.id].name + ", and hands you down your hat."); off = 4; }
function askFare() { asked = 8; emit("choice", { who: "The conductor", text: ride.t.w.left < 40 && !ride.t.w.stop ? "\"Nearly there, and you nearly got away with it. " + FARE + ", please.\"" : "\"It is " + FARE + " to anywhere. It is a circle, so everywhere is on the way.\"", opts: [["Pay " + FARE, () => { if (H.pay(FARE)) { papers(); ride && (ride.paid = true); flags().railTicket = 1; emit("rail", "punch", S.me); emit("say", "A ticket, with a small hole in it shaped like a goose."); } }], ["I am with the goose", () => { emit("say", "\"Then you will both be getting down at the next stop.\""); }], ["Not just now", () => {}]] }); }
/** A ticket counts as papers until midnight in every country the line goes through. */
function papers() { for (const st of stations) { const r = geo.placeById[st.id].realm; H.hero.permits[r] = Math.max(H.hero.permits[r] || 0, S.day); delete H.hero.fines[r]; } }
const mins = (s) => (s < 8 ? "now" : s < 55 ? "in under a minute" : "in " + Math.round(s / 60) + (Math.round(s / 60) === 1 ? " minute" : " minutes"));
function boardText(st) { const l = times.calls(st, T), a = l.filter((q) => q.dir === 1)[0], b = l.filter((q) => q.dir === -1)[0], side = (d) => (d === st.side ? "this platform" : "the far platform"); return [a, b].sort((p, q) => p.wait - q.wait).map((q) => `To ${geo.placeById[q.to.id].name}, ${mins(q.wait)}, from ${side(q.dir)}.`).join(" ") + " All trains go all the way round."; }
function porter(st, who) {
  const F = flags(), opts = []; if (F.railTicket !== 1) opts.push(["Buy a ticket (" + FARE + ")", () => { if (H.pay(FARE)) { F.railTicket = 1; papers(); if (ride) ride.paid = true; emit("rail", "punch", S.me); emit("say", "One ticket, good for one ride of any length."); } }]); opts.push(["Ask about Mirehold", () => mire(st)]); opts.push(["That is all", () => {}]);
  emit("choice", { who, text: boardText(st) + (F.railTicket === 1 ? " Your ticket is good." : ""), opts });
}
function mire(st) { const F = flags(); asked = 6; if (F.mire === 2) { F.mire = 3; H.giveCoin(180); H.giveXp(160 + H.hero.lvl * 25); emit("quest", "Done: Why Nobody Mends It"); emit("choice", { who: "Porter", text: "\"So the lamp was never for the train.\" A long look down the line. \"I will write it up as weather. Here. The company had this put by for whoever came back and said.\"", opts: [["Take it", () => {}]] }); return; } if (F.mire === 3) return emit("say", "\"We leave a lamp for them now. Seems polite.\""); F.mire = F.mire || 1; if (F.mire === 1) emit("quest", "New favour: Why Nobody Mends It"); emit("choice", { who: "Porter", text: "\"Closed eleven years. The branch leaves the line below Corrin and gets as far as the trestle. We send people to mend it. They come home and say it does not want mending, and will not say more. If you go, read the driver's book, and tell any one of us.\"", opts: [["I might", () => {}]] }); void st; }

/* ---------------------------------------------------------------
   The one that is not running
   --------------------------------------------------------------- */
const wreck = { x: null, z: null, up: null, spots: [] };
/* The branch ends in the air. The engine went on a little further than the trestle did. */
const PAPERS = {
  log: ["The Driver's Book", "'Signal at the trestle showing clear. Signal has shown clear every night this week and there is no signal at the trestle. Went down to look. It is a lamp. There is a woman holding it on the far side, and she says the bridge is sound. I have stopped the train. I walked across to tell her it is not, and it is not, I went in to the waist. There is nobody on the far side. When I looked back from there, she was standing by my engine.' And later, in pencil: 'Everyone off and walked back to Corrin. All forty accounted for. The engine left without us.'"],
  ticket: ["A Ticket, Unpunched", "Corrin to Mirehold, one way, one seat. On the back, in a careful hand: 'She waits up with the lamp whenever I am late. I have told her not to. If this gets in after dark, please somebody wave.'"],
  sign: ["Company Notice", "BRIDGE CLOSED FOR REPAIR. Under it, four different repair gangs have each written a date and gone home. Under those, smaller: 'It is mended every morning. It is only ever broken when the train is on it. She does not want a bridge. She wants somebody to be late.'"]
};
{ const go = () => { if (BREAK.to) { const f = along(spur, BREAK.from, {}); wreck.x = f.x; wreck.z = f.z; } }; go(); }
function raiseWreck() {
  const K = parts(), dark = paint({ local: true, cel: 0, rim: 0.1, tint: { value: new THREE.Vector4(0.03, 0.05, 0.03, 0.42) } }), o = wreck.up = { meshes: [], in: [], lamps: [] }, L = spur, deck = BREAK.from; wreck.spots = [];
  const lay = (k, s, lat, up, rx, ry, rz, solid) => { const f = along(L, s, {}), p = spot(L, s, lat, up), yaw = Math.atan2(-f.hx, -f.hz); EU.set(rx, yaw + ry, rz); const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(EU), ONE), q = new THREE.Mesh(K[k].geo || K[k], dark); q.matrixAutoUpdate = false; q.matrix.copy(m); q.castShadow = q.receiveShadow = true; q.userData.keep = true; root.add(q); o.meshes.push(q); if (solid) for (const b of K[k].solids) { if (b.outside) continue; const v = b.v.map((c) => V.set(...c).applyMatrix4(m).toArray()); o.in.push(W.add(block(v.slice(0, 4), v.slice(4), "wood"))); } return { m, at: (x, y, z) => V.set(x, y, z).applyMatrix4(m).toArray() }; };
  const g0 = (s, lat) => { const p = spot(L, s, lat, 0); return geo.surface(p[0], p[2]) - p[1]; }, bed = Math.max(g0(deck + 13, 1.5), -9e9);
  const eng = lay("engine", deck + 15, 2.2, bed - 0.55, -0.16, -0.32, 0.26, true); lay("sigil", deck + 21, 4.4, bed + 0.35, -1.2, 0.4, 0.2, false); const a = lay("a", deck - 4.6, 0, 0.02, -0.085, 0, 0.02, true), w = lay("wagon", deck - 17.6, 0, 0, 0, 0, 0, true); void a;
  // what is left of the trestle: legs with nothing on them, timbers across one another in the water
  { const g = new Geo(), r = mulberry(77), n = BREAK.to - BREAK.from; g.on(LAY.planks); for (let i = 1; i < 6; i++) { const s = BREAK.from + n * i / 6, b0 = g0(s, 0); for (const e of [-1, 1]) if (r() < 0.8) { const h = -1.5 - r() * Math.max(2, -b0 * 0.6); stick(g, spot(L, s, e * 1.8, Math.max(h, b0 + 1)), spot(L, s, e * (2.5 + r()), b0 - 1.5), 0.2, mixc(0x3d322b, 0x54604a, r() * 0.5)); } } for (let i = 0; i < 16; i++) { const s = BREAK.from + 3 + r() * (n - 6), q = r() * 8 - 4, b0 = Math.max(g0(s, q), -99), c = spot(L, s, q, b0 + 0.2 + r() * 0.8), d = spot(L, s + (r() - 0.5) * 9, q + (r() - 0.5) * 7, b0 + r() * 2.6); stick(g, c, d, 0.13 + r() * 0.08, mixc(0x4d3f33, 0x54604a, r() * 0.6)); } g.on(LAY.metal); for (const e of [-0.85, 0.85]) for (const [s0, k] of [[BREAK.from, 1], [BREAK.to, -1]]) g.tube([0, 1, 2, 3, 4].map((i) => ({ p: spot(L, s0 + i * 1.5 * k, e + 0.12 * i * i * 0.2, -0.05 - i * i * (0.12 + 0.05 * (e > 0))), r: 0.05, c: 0x7a4a30 })), 5); g.on(0); const m = new THREE.Mesh(g.build(), still); m.matrixAutoUpdate = false; root.add(m); o.meshes.push(m); }
  // the lamp, on the far side, lit
  { const p = spot(L, BREAK.to + 2.5, 2.1, -0.2), g = new Geo(); g.on(LAY.metal).set(0, 0.6).loft([{ x: 0, y: 0, z: 0, rx: 0.14, rz: 0.14, c: 0x3a3b42 }, { x: 0, y: 0.06, z: 0, rx: 0.1, rz: 0.1, c: 0x3a3b42 }], 8).loft([{ x: 0, y: 0.34, z: 0, rx: 0.12, rz: 0.12, c: 0x3a3b42 }, { x: 0, y: 0.44, z: 0, rx: 0.03, rz: 0.03, c: 0x3a3b42 }], 8); g.set(1, 0.3).on(0).ball(0, 0.2, 0, 0.09, 0.13, 0.09, 0xffc070, 10); const m = new THREE.Mesh(g.build(), moving); m.position.set(...p); root.add(m); o.meshes.push(m); o.lamps.push({ x: p[0], y: p[1] + 0.3, z: p[2] }); wreck.spots.push({ p, label: "Look at the lamp", go: () => emit("say", "It is warm, and trimmed, and full of oil. There are no footprints.") }); }
  const read = (k) => () => { emit("choice", { who: PAPERS[k][0], text: PAPERS[k][1], opts: [["Put it back", () => {}]] }); if (k === "log" && (flags().mire || 0) < 2) { flags().mire = 2; emit("quest", "Tell any porter why nobody mends it"); } };
  wreck.spots.push({ p: eng.at(0.3, FLOOR, 3), label: "Read the driver's book", go: read("log") }, { p: a.at(1.0, FLOOR, 1.2), label: "Pick up the ticket", go: read("ticket") }, { p: spot(L, deck - 26, 2.2, 0), label: "Read the notice", go: read("sign") }, { p: w.at(0.3, FLOOR, -1), label: "Open the strongbox", find: 1, go: () => { if (flags().mirebox) return emit("say", "Empty, apart from a receipt for a goose."); flags().mirebox = 1; H.giveCoin(140 + H.hero.lvl * 8); H.give(roll(H.hero.lvl + 5, Math.random, 1.6)); emit("say", "Parcels for Mirehold. Eleven years late, and nobody here to sign."); } });
  { const g = new Geo(); g.on(LAY.planks); const p = spot(L, deck - 26, 2.5, -0.3), f = along(L, deck - 26, {}); g.place(p[0], p[1], p[2], Math.atan2(-f.hx, -f.hz) + 0.3, 1, 0, 0.09).box(-0.06, -0.5, -0.06, 0.06, 1.7, 0.06, 0x4c3f34).box(-0.6, 0.95, 0.05, 0.6, 1.65, 0.11, 0x8a7f6a); for (let i = 0; i < 5; i++) g.box(-0.5, 1.5 - i * 0.11, 0.112, 0.5 - (i * 7 % 4) * 0.12, 1.54 - i * 0.11, 0.118, i ? 0x54483c : 0x7a2a22); g.at(null); const m = new THREE.Mesh(g.build(), still); m.matrixAutoUpdate = false; root.add(m); o.meshes.push(m); }
  { const q = w.at(0.3, FLOOR, -1), g = new Geo(); g.place(q[0], q[1] + 0.32, q[2], 0.4).on(LAY.metal).set(0, 0.5).box(-0.42, 0, -0.27, 0.42, 0.36, 0.27, 0x4a4c55).loft([{ x: 0, y: 0.36, z: 0, rx: 0.44, rz: 0.29, c: 0x5a5c66, q: 1 }, { x: 0, y: 0.48, z: 0, rx: 0.36, rz: 0.2, c: 0x5a5c66, q: 1 }], 16).box(-0.08, 0.2, 0.26, 0.08, 0.36, 0.31, 0xc79a4a).at(null); const m = new THREE.Mesh(g.build(), still); m.matrixAutoUpdate = false; root.add(m); o.meshes.push(m); }
}
function dropWreck() { const o = wreck.up; if (!o) return; for (const m of o.meshes) { root.remove(m); if (!m.userData.keep) m.geometry.dispose(); } for (const b of o.in) W.remove(b); wreck.up = null; wreck.spots = []; relight(); }
/** Something has moved in. Once a day. */
function haunt(me) { if (!wreck.up || S.noWild || wreck.day === S.day || !near_(wreck, me.x, me.z, 95) || near_(wreck, me.x, me.z, 40)) return; wreck.day = S.day; const f = along(spur, BREAK.from - 70, {}), p = along(spur, BREAK.to + 14, {}); try { spawnGroup("hollow", 3, f.x + 9, f.z + 6, Math.max(6, geo.danger(f.x, f.z) - 4), {}); spawnGroup("gaunt", 1, p.x, p.z, Math.max(7, geo.danger(p.x, p.z) - 3), {}); } catch (e) { /* no such creature in this build */ } }

/* ---------------------------------------------------------------
   The film, and looking out for yourself
   --------------------------------------------------------------- */
const film = (() => {
  let on_ = false, free = 0, vy = 0, vp = 0, bars = null, name = null, hint = 0, nameT = 0, said = "", ctx = null, calmly = false, fov = 55; const T4 = new THREE.Matrix4();
  const wake = () => { if (seat && !S.ui) free = Math.max(free, 14); };
  return {
    init() { const st = el("style", "", `.rail-bars{position:absolute;inset:0;pointer-events:none;z-index:9;opacity:0;transition:opacity .8s}.rail-bars::before,.rail-bars::after{content:"";position:absolute;left:0;right:0;height:0;background:#070608;transition:height .9s cubic-bezier(.3,0,.2,1)}.rail-bars::before{top:0}.rail-bars::after{bottom:0}.rail-bars p{position:absolute;left:max(5vw,var(--sl,0px));bottom:calc(9vh + 14px);margin:0;color:#f4ead2;font:500 clamp(17px,2.3vw,26px)/1.2 var(--lore,serif);letter-spacing:.04em;text-shadow:0 1px 8px #000b;opacity:0;transition:opacity 1.2s}.rail-bars p.on{opacity:.92}.rail-bars small{display:block;font-size:.62em;opacity:.75;letter-spacing:.02em}body.filming .rail-bars{opacity:1}body.filming .rail-bars::before,body.filming .rail-bars::after{height:9vh}body.filming #hud>:not(#toasts){opacity:0!important;transition:opacity .6s}body.filming #touch{opacity:.12;transition:opacity .6s}`); document.head.append(st); bars = el("div", "rail-bars"); name = el("p", ""); bars.append(name); document.getElementById("app").append(bars);
      for (const e of ["keydown", "mousedown", "touchstart", "wheel"]) addEventListener(e, wake, { passive: true, capture: true }); },
    start() { on_ = true; free = 0.9; vy = S.view.yaw; vp = S.view.pitch; calmly = calm(); hint = flags().railFilm ? 0 : 2; fov = 55; },
    stop() { if (!on_) return; on_ = false; cine.stop(); document.body.classList.remove("filming"); name.classList.remove("on"); gfx.camera.fov = 55; cam.reset(); },
    turned(a) { vy += a; }, get showing() { return on_ && free <= 0; }, get free() { return free; },
    caption(a, b) { if (said === a) return; said = a; nameT = 5; name.innerHTML = esc(a) + (b ? `<small>${esc(b)}</small>` : ""); name.classList.add("on"); },
    frame(dt) {
      if (!on_ || !ride || !seat || S.mode !== "play") return; if (nameT > 0 && (nameT -= dt) <= 0) name.classList.remove("on"); const moved = Math.abs(wrapA(S.view.yaw - vy)) + Math.abs(S.view.pitch - vp); vy = S.view.yaw; vp = S.view.pitch; if (moved > 0.003) free = 14; if (S.ui) free = Math.max(free, 0.6);
      const was = free; free -= dt; const t = ride.t, showing = free <= 0; document.body.classList.toggle("filming", showing); if (was > 0 && showing) cine.stop(); if (showing && hint && (hint -= dt) <= 0) { hint = 0; flags().railFilm = 1; this.caption("Look about you whenever you like", "Move the view or press a key. Use stands you up."); }
      if (double) { double.root.position.setFromMatrixPosition(T4.copy(t.m[seat.car]).multiply(local(seat.x, seat.y, seat.z))); double.root.rotation.set(0, t.yaw[seat.car] + seat.yaw, 0); double.root.visible = showing || !seat.first; pose(double, { speed: 0, ground: true, sit: !seat.roof, pose: seat.roof ? "sitGround" : null, wind: seat.roof ? 1.6 : 0.2, lookY: Math.sin(S.time * 0.21) > -0.2 && !seat.roof ? Math.sign(seat.x) * (seat.yaw ? 1 : -1) * 0.75 : Math.sin(S.time * 0.3) * 0.5, sigh: 0 }, dt); } S.me.fig.root.visible = false;
      if (!showing) { S.riding = { seat: true, shot: null }; if (seat.first) { const c = gfx.camera, p = V.set(seat.x * 0.9, FLOOR + 1.36, seat.z).applyMatrix4(t.m[seat.car]); c.position.copy(p); const cp = Math.cos(S.view.pitch); c.up.set(0, 1, 0); fov = damp(fov, 62, 3, dt); c.fov = fov; c.updateProjectionMatrix(); c.lookAt(p.x - Math.sin(S.view.yaw) * cp, p.y + Math.sin(S.view.pitch), p.z - Math.cos(S.view.yaw) * cp); Object.assign(S.cam, { x: p.x, y: p.y, z: p.z, yaw: S.view.yaw, pitch: S.view.pitch, dist: 0.3 }); } return; }
      const w = t.w, o = {}; ctx = { cam: gfx.camera, T, tr: t.tr, v: w.v, s: w.s, dir: t.tr.dir, seat, stop: w.stop, left: w.left, st: w.at, next: w.next, W, still: calmly, ahead: 0, at(d) { return times.where(t.tr, T + d + this.ahead, o).s; }, line: (s, lat, up) => spot(loop, s, lat, up), car(i, x, y, z) { let m = t.m[i]; if (this.ahead) { setCar(t, i, times.where(t.tr, T + this.ahead, o).s, T4, 0); m = T4; } return V.set(x, y, z).applyMatrix4(m).toArray(); } };
      S.riding = { seat: true, shot: cine.frame(ctx, dt) }; fov = gfx.camera.fov;
    }
  };
})();
let nameScan = 0; const heard = new Set();
/** A place name, now and then, as it goes past the window. */
function announce(dt) { nameScan -= dt; if (nameScan > 0 || !film.showing) return; nameScan = 1; const t = ride.t, w = t.w; if (!w.stop && w.left < 13) return film.caption(geo.placeById[w.next.id].name, geo.placeById[w.next.id].sub || ""); for (const p of [...geo.places, ...geo.lands]) if (p.name && p.t !== "city" && Math.hypot(p.x - t.x, p.z - t.z) < (p.r || 40) + 110 && !heard.has(p.id + ride.t.w.at.id)) { heard.add(p.id + ride.t.w.at.id); return film.caption(p.name); } }

/* ---------------- who else is aboard ---------------- */
function crew(me, dt) {
  let best = null; for (const t of fleet) if (t.d < 70 && (!best || t.d < best.d)) best = t; for (const t of fleet) if (t.crew && t !== best) { for (const c of t.crew) c.fig.dispose(); t.crew = null; } if (!best) return; const t = best;
  if (!t.crew) { const r = mulberry(400 + t.tr.id * 9 + S.day), n = gfx.Q.life < 0.5 ? 2 : 5, taken = new Set(), l = [{ fig: person(300 + t.tr.id, true), car: 0, x: 0.55, y: FLOOR, z: 2.7, yaw: 0, role: "driver" }, { fig: person(340 + t.tr.id, true), car: 1, x: 0, y: FLOOR, z: 4.6, yaw: Math.PI, role: "conductor", tx: 0, tz: 4.6 }]; for (let i = 0; i < n; i++) { const q = Math.floor(r() * SEATS.length), c = 1 + Math.floor(r() * 2), k = c + ":" + q; if (taken.has(k)) continue; taken.add(k); const s = SEATS[q]; l.push({ fig: person(5000 + t.tr.id * 50 + i + S.day * 7, false), car: c, x: s.x, y: s.y, z: s.z, yaw: s.yaw, sit: true, k }); } t.crew = l; }
  if (seat && ride.t === t) { const c = t.crew.find((q) => q.sit && q.car === seat.car && Math.hypot(q.x - seat.x, q.z - seat.z) < 0.3); if (c) { c.fig.dispose(); t.crew.splice(t.crew.indexOf(c), 1); } }
  for (const c of t.crew) { let sp = 0; if (c.role === "conductor") { const mine = ride && ride.t === t && ride.inside && !ride.paid && ride.told, p = mine ? into(t.m[ride.car], me.x, me.y, me.z).clone() : null; if (mine && c.car !== ride.car) { c.car = ride.car; c.z = p.z < 0 ? 5 : -5; } const beat = Math.sin(S.time * 0.06 + t.tr.id) * 4.6, tz = mine ? clamp(p.z + (c.z > p.z ? 1.1 : -1.1), -5, 5) : c.stay ? c.z : beat, dz = tz - c.z; if (Math.abs(dz) > 0.12) { const k = Math.sign(dz) * Math.min(Math.abs(dz), dt * 1.1); c.z += k; sp = dt ? Math.abs(k) / dt : 0; c.yaw += wrapA((dz > 0 ? Math.PI : 0) - c.yaw) * Math.min(1, dt * 6); } else if (mine) c.yaw += wrapA(Math.atan2(-(p.x - c.x), -(p.z - c.z)) - c.yaw) * Math.min(1, dt * 5); c.x = damp(c.x, mine && Math.abs(p.x) < 0.5 ? 0.3 * (p.x > 0 ? -1 : 1) : 0, 4, dt); }
    V.set(c.x, c.y, c.z).applyMatrix4(t.m[c.car]); c.fig.root.position.copy(V); c.fig.root.rotation.y = t.yaw[c.car] + c.yaw; c.at = [V.x, V.y, V.z]; pose(c.fig, { speed: sp, fwd: 1, ground: true, sit: !!c.sit, wind: 0.2, lookY: c.sit ? Math.sign(c.x) * (c.yaw ? 1 : -1) * 0.6 * (Math.sin(S.time * 0.2 + c.z) > 0 ? 1 : 0) : 0, talk: c.role === "conductor" && asked > 0 }, dt); }
}

/* ---------------- noises ---------------- */
function noises(t, dt) { const w = t.w, at = () => { V.set(0, 3, -3).applyMatrix4(t.m[0]); return { x: V.x, y: V.y, z: V.z }; }; if (t.d > 420) { t.stood = w.stop; return; }
  if (t.stood && !w.stop) emit("rail", "whistle", at()); if (!t.stood && w.stop) emit("rail", "hiss", at()); t.stood = w.stop; const dark = along(loop, t.w.s + t.tr.dir * 60, A).kind === 2; if (dark && !t.dark && w.v > 10) emit("rail", "whistle", Object.assign(at(), { short: 1 })); t.dark = dark; if (w.stop || !dt) return;
  t.chuff += w.v * dt / 3.6; if (t.chuff > 1) { t.chuff %= 1; if (t.d < 260) emit("rail", "chuff", Object.assign(at(), { v: w.v, far: t.d, hard: w.gone < 40 })); } if (t.d < 70) { t.clack += w.v * dt / 12.5; if (t.clack > 1) { t.clack %= 1; const me = S.cam, i = ride && ride.t === t ? ride.car : 1; V.setFromMatrixPosition(t.m[i]); void me; emit("rail", "clack", { x: V.x, y: V.y - 0.5, z: V.z, in: !!(ride && ride.t === t && ride.inside) }); } }
}

/* ---------------------------------------------------------------
   Every step, every frame
   --------------------------------------------------------------- */
export function update(dt, me) {
  if (!ready) return; const was = ride && ride.t; if (ride) before.copy(ride.t.m[ride.car]); T += dt; const e = clockT() - T; if (Math.abs(e) > 4 || S.net.role === "solo" && Math.abs(e) > 0.5) { T += e; } else T += e * Math.min(1, dt * 0.5);
  run(dt); for (const t of fleet) { t.d = Math.hypot(t.x - S.cam.x, t.z - S.cam.z); if (Math.hypot(t.x - me.x, t.z - me.z) < 420 || t === was) place(t); } if (ride) carry(me); harden(me); aboard(me, dt); tops(me); gates(dt); haunt(me); if (ride) announce(dt); for (const t of fleet) if (t.d < 440) noises(t, dt);
  if (seat && ride && film.free > 0 && film.free < 13.4) { /* sitting, looking about */ }
}
export function far(dt) {
  if (!ready) return; const me = S.mode === "play" ? S.me : null; if (S.mode !== "play") { T += dt; if (Math.abs(clockT() - T) > 90) T = clockT(); run(dt); }
  const x = me ? me.x : S.cam.x, z = me ? me.z : S.cam.z; scan -= dt; if (scan < 0) { scan = 0.35; survey(x, z); } if (jobs.length) { const t0 = performance.now(); do jobs.shift()[1](); while (jobs.length && performance.now() - t0 < 2.5); }
  const go = S.mode === "play" && S.ui && S.net.role === "solo" ? 0 : dt; for (const t of fleet) show(t, go); if (me) { crew(me, dt); platform(me, dt); film.frame(dt); }
  for (const o of halls.values()) if (o.hands) { const hr = -(S.clock % 12) / 12 * Math.PI * 2, mn = -(S.clock % 1) * Math.PI * 2; o.hands.forEach((m, i) => { m.rotation.z = i & 1 ? mn : hr; }); } void turn; void U;
}
export function handy(me) {
  if (!ready) return null; if (seat) return { d: 0, label: "Stand up", go: () => stand() }; const dist = (p) => Math.hypot(p[0] - me.x, p[1] - me.y, p[2] - me.z);
  if (ride) { const t = ride.t, p = into(t.m[ride.car], me.x, me.y, me.z).clone(), c = t.crew && t.crew.find((q) => q.role === "conductor"); if (c && c.at && !ride.paid && ride.told && dist(c.at) < 2.2) return { d: 0.3, label: "Talk to the conductor", go: askFare };
    if (ride.car === 1 || ride.car === 2) { if (p.y < 3) { let b = null, bd = 1.25; for (const s of SEATS) { const d = Math.hypot(s.x - p.x, s.z - p.z); if (d < bd && !(t.crew || []).some((q) => q.sit && q.car === ride.car && q.x === s.x && q.z === s.z)) { bd = d; b = s; } } if (b) return { d: 0.6, label: "Take the seat by the window", go: () => sit({ car: ride.car, x: b.x, y: b.y, z: b.z, yaw: b.yaw, first: true }) }; } else if (me.onGround) return { d: 0.8, label: "Sit down up here", go: () => sit(Object.assign(roofSeat(ride.car), { z: clamp(p.z, -4.8, 4.8) })) }; } else if (ride.car === 3 && me.onGround) return { d: 0.8, label: "Settle among the sacks", go: () => sit(roofSeat(3)) }; return null; }
  for (const o of halls.values()) { if (Math.hypot(o.x - me.x, o.z - me.z) > 60) continue; const q = o.folk.find((f) => f.role === "porter"); if (q && dist(q.at) < 2.4) return { d: dist(q.at), label: "Talk to the porter", go: () => { asked = 6; porter(o.st, "Porter"); } }; const b = o.s.board; if (b && dist([b.x, b.y, b.z]) < 2.2) return { d: 1.2, label: o.st.id === "mirehold" ? "Read the board" : "Read the timetable", go: () => (o.st.id === "mirehold" ? emit("say", "The next train is due. It has been due for eleven years.") : porter(o.st, "Timetable")) }; }
  for (const s of wreck.spots) { const d = dist(s.p); if (d < 2.3) return { d, label: s.label, go: s.go }; } return null;
}
export function marks() { const me = S.me; if (!me) return []; const o = stops.filter((s) => Math.hypot(s.x - me.x, s.z - me.z) < 900).map((s) => ({ x: s.x, z: s.z, name: (s.name || "") + " Station", kind: "wild" })); if (H.hero && (flags().mire === 1) && wreck.x != null) o.push({ x: wreck.x, z: wreck.z, name: "The Broken Trestle", kind: "favour" }); return o; }
export function clear() { if (!ready) return; if (seat) stand(true); ride = null; S.riding = null; for (const b of brushes) W.remove(b); brushes.length = 0; for (const o of lids.values()) { for (const b of o.in) W.remove(b); o.in = []; } for (const t of fleet) if (t.crew) { for (const c of t.crew) c.fig.dispose(); t.crew = null; } for (const o of halls.values()) { for (const f of o.folk) f.fig.dispose(); o.folk = []; } T = clockT(); }
/** For the checks: put somebody aboard. */
export const debug = { fleet, get ride() { return ride; }, get seat() { return seat; }, film, near, lids, halls, times, at: () => T, sit, stand, ROOF, wreck, frameOf, calls: times.calls, jobs: () => jobs.length };
void lerp; void TR; void on;
