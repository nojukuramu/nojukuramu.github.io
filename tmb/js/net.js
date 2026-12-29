/* net.js — walking with a friend.
 *
 * One of you is told a code by the other, out loud. There is no list of rooms and nobody else can see you: the code is the
 * other person's address (peer.js), and once two browsers have found each other nothing stands between them.
 *
 * Everybody brings their own hero, bag and quests to the same hills. Who decides what:
 *   - you decide about you: where you are, what you wear, whether a blow gets through your armour;
 *   - the host decides about creatures, the hour and the weather, and sends them round;
 *   - a spell is sent as its node and run on every machine, so all of you see it do what it does. Its pain is counted once,
 *     by the machine of whoever cast it, which claims it from the host; everywhere else it only looks like pain. What a
 *     spell does to a friend (mending, a shove) happens on that friend's own machine, for the same reason.
 * Every message is checked on the way in: numbers in range, names from our own tables, no more of anything than there
 * should be. */
import "./peer.js";
import { S, emit, on } from "./state.js"; import { cleanPage } from "./magic/compile.js"; import { living, gone } from "./combat.js"; import { suffer, storedIn, pack, gist, unpack } from "./magic/react.js"; import * as par from "./magic/parcels.js"; import * as aloft from "./magic/aloft.js"; import { bareNode } from "./magic/compile.js"; import { normal, NOTHING, substance } from "./magic/substance.js";
import * as foes from "./foes.js"; import { hero, stats, outfit, armFigure, sheathe, shoot, moveTo, resting } from "./hero.js"; import { makeFigure, cleanLook } from "./people.js"; import { pose, SWINGS, POSE_NAMES } from "./pose.js"; import { string as bowString } from "./archery.js"; import { forget, ice } from "./crowd.js"; import * as THREE from "three"; import { clean as cleanItem, SLOTS, fam, litOf } from "./items.js"; import { LUNGE, HOOK, mantleOf } from "./movement.js"; import { FEET } from "./combos.js";
import { showCircle } from "./magic/magicfx.js"; import { scene } from "./gfx.js"; import { clamp, damp, smooth, wrapA } from "./util.js";
import { height } from "./world/terrain.js";

const NET = () => window.TMBN.net, VERSION = () => String(window.TMB_VERSION || "?"), MAX = 3, REACH = 160, GRACE = 20000;
const num = (v, a, b, d) => (typeof v === "number" && isFinite(v) ? clamp(v, a, b) : d === undefined ? 0 : d), arr = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []), text = (v, n) => String(v == null ? "" : v).replace(/[<>&"]/g, "").slice(0, n), P = (v) => num(v, -9000, 9000), V = (v) => num(v, -120, 120), r2 = (v) => Math.round(v * 100) / 100;
let link = null, code = "", state = "off", myId = 1, clocks = {}, serial = 0, honest = false; const friends = new Map(), byLink = new Map(), key = Math.random().toString(36).slice(2, 12);
S.friends = friends; S.net = { role: "solo" };
export const status = () => ({ role: S.net.role, code, state, friends: [...friends.values()].map((f) => ({ id: f.pid, name: f.name, lvl: f.lvl, hp: f.hp, maxHp: f.maxHp, away: !!f.away })) });
export const inviteUrl = (c) => location.origin + location.pathname + "?join=" + encodeURIComponent(c || code);
const changed = () => emit("friends", status());
/** To everybody but yourself; `except` for passing a guest's word on to the others. */
function send(m, except) { if (!link) return; if (S.net.role === "guest") link.send(m); else for (const f of friends.values()) if (f.link && f.pid !== except) f.link.send(m); }

/* ---------------------------------------------------------------
   A friend's body
   --------------------------------------------------------------- */
function cleanEq(e) { const o = {}; for (const s of SLOTS) { const i = e && cleanItem(e[s]); if (i) { if (i.page && i.k !== "script") i.page = cleanPage(i.page); /* only to be seen (dyes.js, inscribed): what it does is its owner's business */ else delete i.page; if (i.load) delete i.load; /* what is in a wand is theirs to know: its colours come along instead */ o[s] = i; } } return o; }
const myGear = () => { const e = {}; for (const s of SLOTS) if (hero.eq[s]) { e[s] = Object.assign({}, hero.eq[s]); if (e[s].load) { e[s].lit = litOf(hero.eq[s]); delete e[s].load; } } return e; };
const hello = () => ({ t: "hello", v: VERSION(), k: key, name: hero.name, look: hero.look, eq: myGear(), lvl: hero.lvl, s: snap() });
function befriend(pid, m) {
  const eq = cleanEq(m.eq), s = m.s || {}, p = arr(s.p, 3), old = friends.get(pid); if (old) part(pid, true);
  const b = { x: P(p[0]), y: P(p[1]), z: P(p[2]), remote: true, pid, name: text(m.name, 18) || "Traveller", eq, look: cleanLook(m.look), face: 0, n: null, age: 0, act: null, over: null, fidget: null, deadT: 0, bow: 0, f: 0, pitch: 0, ride: 0, eyes: [0, 0], key: text(m.k, 14) };
  // a blow somebody else's creature struck: the owner of the body decides what gets through
  b.hurt = (v, kind, from, info) => { if (S.net.role !== "host" || !from || from.kind !== "foe" || (info && info.tick)) return 0; b.link && b.link.send({ t: "hurt", v: r2(v), k: kind, n: idOf(from), m: info && info.magic ? 1 : 0 }); b.flash = 0.12; b.struck = !(info && info.magic); return v; };
  b.shove = (x, y, z) => { if (!b.struck) return; b.struck = false; b.link && b.link.send({ t: "shove", d: [r2(x), r2(y), r2(z)] }); }; b.heal = () => {}; b.quiet = () => 0;
  living(b, { kind: "player", team: 1, r: 0.4, h: 1.8, mass: 74, hp: 100, lvl: num(m.lvl, 1, 60, 1) }); b.worn = JSON.stringify(outfit(eq)); b.fig = makeFigure(b.look, outfit(eq)); armFigure(b.fig, eq); scene.add(b.fig.root); friends.set(pid, b); take(b, s); changed(); return b;
}
/* They have been to a mirror. */
function reshape(f, look) { const old = f.fig, at = old.root.position; f.look = look; f.fig = makeFigure(look, outfit(f.eq)); f.fig.root.position.copy(at); f.fig.root.rotation.y = old.root.rotation.y; scene.add(f.fig.root); old.dispose(); armFigure(f.fig, f.eq); }
function part(pid, quiet) { const b = friends.get(pid); if (!b) return; clearTimeout(b.timer); friends.delete(pid); if (b.ring) b.ring.done(); if (b.rope) scene.remove(b.rope); gone(b); b.fig.dispose(); if (!quiet) emit("say", b.name + " has gone their own way."); changed(); }
const BIT = ["ground", "crouch", "slide", "climb", "swim", "glide", "wings", "dash", "hang", "cast", "dead", "frozen", "mantle", "happy", "talk", "stowed"], bit = (b, n) => !!(b.f & (1 << BIT.indexOf(n)));
/* What is said fifteen times a second. The first letters are as old as the game; the rest are only there when there is something to say, and a build that
 * does not know them passes them by, as this one makes do without. u: which word this is, so a late one is not believed. J: how many times you have been
 * put somewhere else. a, o: what the body is doing and what one arm does over it, each with a number of its own: the same cut twice running is two cuts,
 * and the same one heard twice is one. */
const STANCES = Object.keys(FEET), OVERS = ["drink", "throw", "take", "draw", "stow"], FIDGET = { folded: 9, drink: 1.7, plant: 3, fix: 5.5 }; let word = 0, jumps = 0, wasAt = null; const nth = { act: [null, 0], over: [null, 0] }, count = (k, o) => { const q = nth[k]; if (o && o !== q[0]) q[1] = (q[1] + 1) % 256; q[0] = o; return q[1]; };
function snap() {
  const m = S.me; if (!m) return null; const f = m.fig, Z = f.anim || {}, now = performance.now() / 1000, sp = Math.hypot(m.vx, m.vz), still = sp < 0.4 && m.onGround && !m.act && !m.cast; let g = 0;
  [m.onGround, m.crouched && !m.sliding, m.sliding, m.climbing || !!m.mantle, m.swim, m.gliding && !m.wings, m.wings, m.lunge === LUNGE.DASH, m.hook === HOOK.ON && !m.onGround, !!m.cast, m.dead, m.st.frozen > 0, !!m.mantle, S.happy > S.time, !!(S.talkTo && S.ui), !!f.away].forEach((v, i) => { if (v) g |= 1 << i; });
  if (wasAt && Math.hypot(m.x - wasAt[0], m.y - wasAt[1], m.z - wasAt[2]) > 4 + Math.hypot(sp, m.vy) * (now - wasAt[3]) * 1.7) jumps = (jumps + 1) % 256; wasAt = [m.x, m.y, m.z, now];
  const o = { p: [r2(m.x), r2(m.y), r2(m.z)], v: [r2(m.vx), r2(m.vy), r2(m.vz)], f: r2(m.face || 0), i: r2(S.view.pitch), g, c: m.lunge === LUNGE.CHARGE ? r2(Math.max(0.05, m.lungeCharge)) : 0, a: m.act ? [m.act.k, r2(m.act.t), r2(m.act.time), count("act", m.act), STANCES.indexOf(m.act.foot), r2(m.act.m || 0)] : (count("act", null), 0), b: r2(m.bow > 0 ? m.bow : hero.eq.weapon && fam(hero.eq.weapon.k) === "bow" && m.after > 0 ? 0.01 : 0), h: Math.round(m.hp), H: m.maxHp, m: Math.round(m.mana), l: hero.lvl, w: m.wallSlide ? (m.wsnx * Math.cos(m.face) - m.wsnz * Math.sin(m.face) < 0 ? 1 : -1) : 0, u: ++word, J: jumps };
  if (m.turned > 0.55) o.r = 2; else if (m.parryT != null) o.r = 1; if (m.stepU != null) o.d = [r2(m.stepX), r2(m.stepZ), m.dodgeU != null ? 1 : 0]; else if (m.roll != null) o.d = [0, 0, 2]; count("over", m.over || null); if (m.over) o.o = [m.over.k, r2(m.over.t), r2(m.over.time), nth.over[1], m.over.at === "hip" ? 1 : 0]; if (resting()) o.B = 1; if (m.mantle) o.M = r2(mantleOf(m)); if (m.stagger > 0.02) o.q = [r2(m.stagger), r2(wrapA(f.hitA || 0))]; if (m.hook) o.k = [r2(m.hx), r2(m.hy), r2(m.hz)]; if (Math.abs(Z.ly || 0) + Math.abs(Z.lx || 0) > 0.05) o.e = [r2(Z.ly || 0), r2(Z.lx || 0)];
  const p = m.doing || Z.pose && Z.pose.name; if (still && POSE_NAMES.includes(p)) o.j = p; else if (still && FIDGET[Z.pk]) o.y = [Z.pk, r2(Z.pu % 1)]; return o;
}
/* Something with a beginning, a middle and a number. The same number is the same one, and its clock only goes forward: late news of it is dropped, and so is
 * news of one that is over here. Nothing said means it was cut short, unless it was all but done. Without a number, an older build's, the clock has to say. */
function doing(b, k, q, tn) {
  const was = b[k], n = q ? tn : null, N = k + "N"; if (!q) { if (was && was.t < 0.85) b[k] = null; return; }
  if (n != null ? n !== b[N] : was ? was.k !== q.k || q.t < was.t - 0.35 : q.t < 0.8) b[k] = q; else if (was && q.t > was.t + 0.15) was.t = q.t; if (was && q.m && b[k] === was) was.m = q.m; b[N] = n;
}
function take(b, s) {
  if (!s || typeof s !== "object") return; const u = num(s.u, 0, 1e12), first = !b.n, gap = b.age; if (u && b.word && u <= b.word) return; b.word = u;
  const p = arr(s.p, 3), v = arr(s.v, 3); b.n = { x: P(p[0]), y: P(p[1]), z: P(p[2]), vx: V(v[0]), vy: V(v[1]), vz: V(v[2]) }; b.age = 0; b.tf = num(s.f, -100, 100); b.pitch = num(s.i, -1.6, 1.6); b.f = num(s.g, 0, 65535) | 0; b.charge = num(s.c, 0, 1); b.bow = num(s.b, 0, 1); b.maxHp = num(s.H, 1, 99999, 100); b.hp = num(s.h, 0, b.maxHp, b.maxHp); b.mana = num(s.m, 0, 99999); b.lvl = num(s.l, 1, 60, b.lvl); b.ride = Math.sign(num(s.w, -1, 1)); b.haul = num(s.M, 0, 1); b.beat = s.B === 1;
  const a = arr(s.a, 6), o = arr(s.o, 5), q = arr(s.q, 2), e = arr(s.e, 2), y = arr(s.y, 2), k = arr(s.k, 3); doing(b, "act", typeof a[0] === "string" && Object.hasOwn(SWINGS, a[0]) ? { k: a[0], t: num(a[1], 0, 1), time: num(a[2], 0.05, 3, 0.4), foot: STANCES[num(a[4], -1, 99, -1) | 0], m: num(a[5], 0, 4) } : null, a.length > 3 ? num(a[3], 0, 255) | 0 : null);
  doing(b, "over", OVERS.includes(o[0]) ? { k: o[0], t: num(o[1], 0, 1), time: num(o[2], 0.05, 5, 0.5), at: o[4] ? "hip" : "back" } : null, num(o[3], 0, 255) | 0);
  if (q.length && num(q[0], 0, 1) > b.stagger + 0.1) { b.stagger = num(q[0], 0, 1); b.fig.hitA = num(q[1], -4, 4); } b.eyes = [num(e[0], -1.3, 1.3), num(e[1], -1, 1)]; b.pose = POSE_NAMES.includes(s.j) ? s.j : null; b.line = k.length === 3 ? k.map(P) : null;
  const F = typeof y[0] === "string" && Object.hasOwn(FIDGET, y[0]) ? { k: y[0], t: num(y[1], 0, 1) } : null; if (!F || !b.fidget || b.fidget.k !== F.k || Math.abs(b.fidget.t - F.t) > 0.25) b.fidget = F;
  { const r = num(s.r, 0, 2) | 0; if (r === 1 && b.up == null && b.fended !== 1) b.up = 0; if (r === 2 && b.fended !== 2) { b.up = null; b.rung = 1; } b.fended = r; }
  const d = arr(s.d, 3); if (d.length) { const how = num(d[2], 0, 2) | 0; if (how === 2) { if (b.roll == null && !b.rolled) b.roll = 0; b.rolled = true; } else { if (!b.dashed) { b.dashed = { u: 0, X: num(d[0], -1, 1), Z: num(d[1], -1, 1) }; b.turned = null; } if (how === 1 && b.turned == null && b.dashed.u < 1) b.turned = 0; } } else { b.rolled = false; if (b.dashed && b.dashed.u >= 1) b.dashed = null; }
  const dead = !!(b.f & 1024); if (dead && !b.dead) b.deadT = first ? 3 : 0; b.dead = dead;
  // put somewhere else is not going there: they are simply there, and nothing is owed to how they stood where they were
  const J = num(s.J, 0, 255) | 0, far = Math.hypot(b.n.x - b.x, b.n.z - b.z); if (first || J !== b.jumps || far > 9 + Math.hypot(b.n.vx, b.n.vz) * Math.min(1, gap) * 1.6) { b.x = b.n.x; b.y = b.n.y; b.z = b.n.z; b.face = b.tf; b.vx = b.n.vx; b.vz = b.n.vz; forget(b.fig); } b.jumps = J;
}
const HP3 = new THREE.Vector3();
/** Between words they go on as they were going, for as long as that is likely to be true; then they slow and stand, and do not run on the spot. */
function walkOn(b, dt) {
  const n = b.n; if (!n) return; b.age += dt; const lost = smooth(0.3, 0.75, b.age), silent = b.age > 1, lead = Math.min(0.25, b.age), k = 1 - Math.exp(-dt * 14), kv = 1 - Math.exp(-dt * 20); b.x += (n.x + n.vx * lead - b.x) * k; b.y += (n.y + (bit(b, "ground") ? 0 : n.vy * lead) - b.y) * k; b.z += (n.z + n.vz * lead - b.z) * k; b.vx += (n.vx * (1 - lost) - b.vx) * kv; b.vy = n.vy * (1 - lost); b.vz += (n.vz * (1 - lost) - b.vz) * kv;
  const was = b.face; b.face = wrapA(b.face + wrapA(b.tf - b.face) * (1 - Math.exp(-dt * 16))); suffer(b, dt, null); if (b.st.frozen > 0 && !bit(b, "frozen")) b.st.frozen = 0; b.stagger = Math.max(0, b.stagger - dt * 2.5); if (silent) { b.f &= ~((1 << 2) | (1 << 7) | (1 << 9)); b.charge = 0; }
  if (b.up != null && (b.up += dt / 0.42) >= 1) b.up = null; b.rung = Math.max(0, (b.rung || 0) - dt / 0.35); if (b.dashed) b.dashed.u = Math.min(1, b.dashed.u + dt / 0.46); if (b.turned != null) b.turned = Math.min(1, b.turned + dt / 0.5); if (b.roll != null && (b.roll += dt / 0.62) >= 1) b.roll = null;
  if (b.dead) b.deadT += dt; for (const q of ["act", "over"]) if (b[q] && (b[q].t += dt / b[q].time) >= 1) b[q] = null; if (b.fidget) b.fidget.t = (b.fidget.t + dt / FIDGET[b.fidget.k]) % 1;
  const sp = Math.hypot(b.vx, b.vz), f = b.fig, w = b.eq.weapon ? b.eq.weapon.k : null, iced = bit(b, "frozen"), swim = bit(b, "swim"), wings = bit(b, "wings"), s = Math.sin(b.face), c = Math.cos(b.face), put = bit(b, "stowed"), busy = b.act || b.charge > 0 || b.bow > 0 || bit(b, "cast"); b.sink = damp(b.sink || 0, swim || wings ? (1 - f.scale) * 1.05 : 0, 8, dt); b.limp = damp(b.limp || 0, smooth(0.4, 0.14, b.hp / b.maxHp), 2, dt); sheathe(f, put);
  f.root.position.set(b.x, b.y + b.sink, b.z); f.root.rotation.y = b.face; const seen = Math.hypot(b.x - S.cam.x, b.z - S.cam.z) < 260; b.flash = Math.max(0, (b.flash || 0) - dt); f.tint.value.set(1, iced ? 0.85 : 0.25, iced ? 1 : 0.2, iced ? 0.5 : b.flash * 4); if (seen && !f.root.visible) forget(f); f.root.visible = seen; rope(b); if (!seen) return;
  pose(f, { speed: sp, fwd: -(b.vx * s + b.vz * c) / (sp || 1), side: sp > 0.5 ? (b.vx * c - b.vz * s) / sp : 0, ground: bit(b, "ground"), vy: b.vy, crouch: bit(b, "crouch"), slide: bit(b, "slide"), rise: bit(b, "slide") ? (height(b.x - s * 0.5, b.z - c * 0.5) - height(b.x + s * 0.5, b.z + c * 0.5)) : 0, climb: bit(b, "climb") && !bit(b, "mantle"), mantle: bit(b, "mantle") ? Math.max(0.02, b.haul) : 0, swim, dive: b.pitch < -0.4 ? 1 : 0, glide: bit(b, "glide"), wings: wings ? Math.atan2(b.vy, sp || 1) : null, ride: b.ride, charge: b.charge, dash: bit(b, "dash"), hang: bit(b, "hang"), act: b.act, beat: b.beat, over: b.over, aiming: bit(b, "cast"), aim: b.pitch + 0.1, bow: b.bow > 0 ? b.bow : null, hold: put ? null : f.dual ? "daggers" : w && fam(w), arm: w ? (f.dual ? "pair" : w) : null, stagger: b.stagger, frozen: iced, dead: b.dead ? b.deadT : null, wind: S.weather.gust, turn: wrapA(b.face - was) / Math.max(dt, 0.001) * 0.18, lookY: busy ? 0 : b.eyes[0], lookX: busy ? 0 : b.eyes[1], parry: b.up, turned: b.rung, step: b.dashed && b.dashed.u < 1 ? { u: b.dashed.u, z: -b.dashed.X * s - b.dashed.Z * c, x: b.dashed.X * c - b.dashed.Z * s } : null, dodge: b.turned != null && b.turned < 1 ? b.turned : null, roll: b.roll, happy: bit(b, "happy"), talk: bit(b, "talk"), limp: b.limp, pose: b.pose, fidget: b.fidget }, dt); if (iced) ice(f);
  const h = f.hold.L; if (h && h.userData.string) { const p = h.userData.string.geometry.attributes.position; p.setZ(1, 0.11 + bowString(b.act, b.bow) * 0.42); p.needsUpdate = true; }
  if (bit(b, "cast") && !b.ring) b.ring = showCircle({ marks: [{ k: "ring", x: 0, y: 0, r: 0.85 }] }, substance({ l: 1 }), b.x, b.y + 1.3, b.z, [0, 0, 1], 0.45, 9); if (b.ring) { if (!bit(b, "cast")) { b.ring.done(); b.ring = null; } else b.ring.move(b.x - s * 0.8, b.y + 1.3, b.z - c * 0.8, [-s, 0, -c]); }
}
/** Their line, from the hand that threw it: hero.js's rope, one for each of them. */
function rope(b) {
  const to = b.age < 1 && b.fig.root.visible && !b.dead && b.line; if (!to) { if (b.rope) b.rope.visible = false; return; } let m = b.rope; if (!m) { m = b.rope = new THREE.Mesh(LINE.g || (LINE.g = new THREE.CylinderGeometry(0.018, 0.018, 1, 5).rotateX(Math.PI / 2)), LINE.m || (LINE.m = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.7, 1.6, 2.6), fog: false }))); m.frustumCulled = false; scene.add(m); }
  HP3.setFromMatrixPosition(b.fig.bones[7].matrixWorld); const l = Math.hypot(to[0] - HP3.x, to[1] - HP3.y, to[2] - HP3.z); m.visible = l < 90; m.position.set((HP3.x + to[0]) / 2, (HP3.y + to[1]) / 2, (HP3.z + to[2]) / 2); m.lookAt(...to); m.scale.set(1, 1, Math.max(0.01, l));
}
const LINE = {};

/* ---------------------------------------------------------------
   Spells and arrows
   --------------------------------------------------------------- */
const FORMS = ["orb", "lance", "edge", "wall", "dome", "mist", "pillar", "serpent", "figure", "wheel", "fangs", "breath", "noose"], pts = (l, n) => (Array.isArray(l) && l.length > 1 ? l.slice(0, n).map((q) => [num(q && q[0], -2, 2), num(q && q[1], -2, 2)]) : null);
function cleanNode(N, deep, one) {
  if (!N || typeof N !== "object") return null; const mix = {}; for (const k in NOTHING) mix[k] = num(N.mix && N.mix[k], -1, 1); const fig = pts(N.fig, 40), form = FORMS.includes(N.form) && (N.form !== "figure" || (fig && fig.length > 3)) ? N.form : "orb", a = arr(N.aim, 2);
  return { depth: deep, mix: normal(mix), bare: !!N.bare, sub: null, name: text(N.name, 20), Q: num(N.Q, 0, 400), total: num(N.total, 0, 900), n: num(N.n, 1, 9, 1) | 0, mass: num(N.mass, 0.05, 4000, 1), size: num(N.size, 0.03, 14, 0.3), form, sharp: num(N.sharp, 0, 1), fig, where: ["hand", "aim", "vessel"].includes(N.where) ? N.where : "hand", height: num(N.height, 0, 60), around: !!N.around, aim: [num(a[0], -1, 1), num(a[1], -1, 1, 1)], speed: num(N.speed, 0, 95), hold: !!N.hold, seek: num(N.seek, 0, 4), orbit: num(N.orbit, 0, 4), path: pts(N.path, 40), life: num(N.life, 0.05, 120, 3), wait: num(N.wait, 0, 12), gather: num(N.gather, 0, 20), power: num(N.power, 0.2, 4, 1), burst: num(N.burst, 0, 4), from: N.from ? normal(Object.fromEntries(Object.keys(NOTHING).map((k) => [k, num(N.from[k], -1, 1)]))) : null, late: num(N.late, 0, 2.5), shatter: num(N.shatter, 0, 8) | 0, tie: num(N.tie, 0, 4), vast: num(N.vast, 1, 4, 1), each: num(N.each, 0, 0.6), mercy: !!N.mercy, vessel: !!N.vessel, release: num(N.release === true ? 1 : N.release, 0, 4), absorb: num(N.absorb === true ? 1 : N.absorb, 0, 4), take: false, carry: deep > 0 && !!N.carry, within: !!N.within, held: !!N.held, reach: !deep && !!N.reach, cross: !!N.cross, also: deep || one ? [] : arr(N.also, 6).map((k) => cleanNode(k, 0, true)).filter(Boolean), to: ["head", "weapon", "feet", "hands", "cloak"].includes(N.to) ? N.to : "", share: num(N.share, 0, 1), times: num(N.times, 1, 6, 1) | 0, open: !!N.open, when: deep ? (WHEN.includes(N.when) ? N.when : null) : N.when === "touch" ? "touch" : N.when ? "x" : null, every: num(N.every, 0.6, 5, 2), kids: deep < 7 ? arr(N.kids, 6).map((k) => cleanNode(k, deep + 1)).filter(Boolean) : [] };
}
const WHEN = ["strike", "swing", "hurt", "touch", "brink", "pulse"];
const nameTarget = (b) => (!b ? 0 : b === S.me ? "p" + myId : b.remote ? "p" + b.pid : b.nid ? "f" + b.nid : 0), findTarget = (t) => { t = String(t || ""); const n = +t.slice(1); return t[0] === "p" ? (n === myId ? S.me : friends.get(n)) || null : t[0] === "f" ? foeBy(n) : null; };
const sendCtx = (c) => ({ q: ["x", "y", "z", "dx", "dy", "dz", "tx", "ty", "tz"].map((k) => r2(c[k] || 0)), o: r2(c.out || 1), i: r2(c.in || 1), s: c.slot || "air", l: r2(c.lean || 0), g: nameTarget(c.target), fx: c.fixed ? 1 : 0, k: c.struck ? 1 : 0 });
function cleanCtx(c, by) { c = c || {}; const q = arr(c.q, 9); return { by, x: P(q[0]), y: P(q[1]), z: P(q[2]), dx: num(q[3], -1, 1), dy: num(q[4], -1, 1), dz: num(q[5], -1, 1, 1), tx: P(q[6]), ty: P(q[7]), tz: P(q[8]), out: num(c.o, 0, 40, 1), in: num(c.i, 0, 20, 1), slot: text(c.s, 10) || "air", lean: num(c.l, -1, 1), target: findTarget(c.g), fixed: !!c.fx, struck: !!c.k }; }
function castBy(b, m) { const N = cleanNode(m.N, 0); if (!N || b.dead) return; const c = cleanCtx(m.c, b); if (N.when === "touch") { c.marks = arr(m.marks, 40).filter((q) => q && q.k === "ring").map((q) => ({ k: "ring", x: num(q.x, -1, 1), y: num(q.y, -1, 1), r: num(q.r, 0.05, 1.1, 0.5) })); par.lay(N, c); } else { N.when = null; par.run(N, c); } }
on("cast", (p, c, auto) => { if (!link || !p || !p.c || !p.c.root || (p.c.when === "pulse" && !auto)) return; const N = bareNode(p.c.root); if (N.when !== "touch") N.when = null; send({ t: "cast", N, c: sendCtx(c), marks: N.when ? p.page.marks.filter((q) => q.k === "ring") : undefined }); });
/* What comes out of a room is opened once, by whoever it is in, and sent already weighed: a cast like any other, or a creature's. */
on("unfolded", (b, K, c) => { if (!link) return; const N = bareNode(K); N.when = null; N.wait += N.gather; N.gather = 0; if (c.host) return; /* what goes on being inside a thing is nobody else's to see */ if (b === S.me || c.by === S.me) send({ t: "cast", N, c: sendCtx(c) }); else if (S.net.role === "host" && b.kind === "foe") for (const f of friends.values()) if (f.link && f.known && f.known.has(b.nid)) f.link.send({ t: "fcast", n: b.nid, N, c: sendCtx(c) }); });
let told = ""; on("friends", () => { told = ""; }); // somebody new has not been told
on("loosed", (k, b, o) => { if (!link || !S.me) return; if (b) { if (S.net.role === "host" && b.aggro && !b.aggro.ghost) send({ t: "farrow", n: idOf(b), p: [r2(b.aggro.x), r2(b.aggro.y + 1.1), r2(b.aggro.z)] }); return; } const m = S.me; send({ t: "arrow", p: [r2(m.x), r2(m.y + 1.35), r2(m.z)], a: [r2(S.aim.x), r2(S.aim.y), r2(S.aim.z)], v: r2(o ? Math.min(118, o.v) : 62 * (0.35 + 0.65 * k)), n: o ? o.n : 1, w: o ? r2(o.fan) : 0, x: o && o.down ? 1 : 0 }); });
function fly(by, from, to, v, n, fan, down) { const d = down ? [0, -1, 0] : [to[0] - from[0], to[1] - from[1], to[2] - from[2]], l = Math.hypot(...d) || 1, w = by.remote && storedIn(by, "weapon"); n = n || 1; for (let i = 0; i < n; i++) { const t = n > 1 ? (i / (n - 1) - 0.5) * fan : 0, c = Math.cos(t), s = Math.sin(t); shoot({ x: from[0], y: from[1], z: from[2], vx: (d[0] * c - d[2] * s) / l * v, vy: d[1] / l * v + (down ? 0 : Math.min(3, l * 0.05)), vz: (d[0] * s + d[2] * c) / l * v, by, dmg: 0.01, magic: w ? { mix: w.mix, q: w.q * 0.3 / Math.sqrt(n), mult: 1 } : null }); } }

/* ---------------------------------------------------------------
   Creatures: the host's, and everybody's copies of them
   --------------------------------------------------------------- */
const idOf = (b) => b.nid || (b.nid = ++serial); function foeBy(n) { return S.foes.find((b) => b.nid === n && !b.mine) || null; }
/** On the host, a friend's copy of a spell only looks like pain: the pain itself arrives as a claim. */
function temper(b) { if (b.netHurt) return; b.netHurt = b.hurt; b.hurt = (v, k, from, info) => (from && from.remote && !honest ? 0 : b.netHurt(v, k, from, info)); }
on("foeUp", (b) => { if (S.net.role === "guest" && !b.nid) b.mine = true; if (S.net.role === "host") temper(b); });
on("claim", (b, v, kind, from, info) => { if (S.net.role !== "guest" || !b.nid || from !== S.me || !S.me) return; const s = b.st; link.send({ t: "claim", n: b.nid, v: r2(v), k: kind, x: info && info.crit ? 1 : 0, i: info && info.tick ? 1 : 0, m: info && info.magic ? 1 : 0, s: [r2(s.burn), r2(s.frozen), r2(s.stun), r2(s.root)] }); });
on("slain", (b) => { if (S.net.role !== "host") return; for (const f of friends.values()) if (f.known && f.known.delete(idOf(b)) && f.link) f.link.send({ t: "slain", n: b.nid, mine: (b.hitBy && b.hitBy.has(f.pid)) || Math.hypot(f.x - b.x, f.z - b.z) < 60 ? 1 : 0 }); });
on("foeCast", (b, c) => { if (S.net.role === "host" && b.spell) for (const f of friends.values()) if (f.link && f.known && f.known.has(b.nid)) f.link.send({ t: "fcast", n: b.nid, N: bareNode(b.spell), c: sendCtx(c) }); });
on("wardenWake", (b) => { if (S.net.role === "guest" && b.nid && link) link.send({ t: "wake", n: b.nid }); });
let beat = 0;
/** A sleeper that has not stirred, or a crowd a good way off, is news twice a second and not ten times. */
function herd() {
  beat++;
  for (const f of friends.values()) {
    if (!f.link || f.away) continue; const known = f.known || (f.known = new Set()), up = [], st = [], seen = new Set();
    for (const b of S.foes) { if (b.dead || Math.hypot(b.x - f.x, b.z - f.z) > REACH) continue; const n = idOf(b); seen.add(n); if (!known.has(n)) { known.add(n); up.push({ n, k: b.foe, l: b.lvl, e: b.el, E: b.elite ? 1 : 0, N: b.name, s: b.site, S: b.seed, z: b.asleep ? 1 : 0, w: b.still ? 0 : 1, p: [r2(b.x), r2(b.y), r2(b.z)], H: b.maxHp }); } else if ((b.still && !b.move || !b.boss && !b.lord && !b.move && Math.hypot(b.x - f.x, b.z - f.z) > 75) && (beat + n) % 5) continue; st.push([n, r2(b.x), r2(b.y), r2(b.z), r2(b.face), Math.round(b.hp), b.move ? b.K.moves.indexOf(b.move) : -1, r2(b.mt || 0), r2(b.st.frozen), r2(b.st.burn), r2(b.st.stun), b.asleep ? 1 : 0, foes.poseCode(b)]); }
    const off = [...known].filter((n) => !seen.has(n)); for (const n of off) known.delete(n); if (up.length || st.length || off.length) f.link.send({ t: "foes", up, st, off });
  }
}
function herded(m) {
  for (const n of arr(m.off, 200)) { const b = foeBy(n); if (b && !b.dead) foes.remove(b); }
  for (const u of arr(m.up, 80)) { if (!u || !(u.n > 0) || foeBy(u.n) || (u.k !== "warden" && !Object.hasOwn(foes.KIND, u.k))) continue; const p = arr(u.p, 3), el = "fwaeld".includes(u.e) && u.e ? String(u.e)[0] : u.e === "x" && u.k === "warden" ? "x" : "d"; const b = foes.spawn(u.k, P(p[0]), P(p[2]), num(u.l, 1, 80, 1), { el, elite: !!u.E, name: text(u.N, 40), site: u.s ? text(u.s, 20) : null, seed: num(u.S, 0, 2e9) || undefined, y: P(p[1]), nid: num(u.n, 1, 1e9), asleep: !!u.z, awake: !!u.w }); b.maxHp = b.hp = num(u.H, 1, 1e7, 50); b.y = P(p[1]); }
  for (const q of arr(m.st, 120)) { if (!Array.isArray(q)) continue; const b = foeBy(q[0]); if (!b) { if (q[0] > 0) link.send({ t: "need", n: q[0] }); continue; } if (b.dead) continue; b.net = { x: P(q[1]), y: P(q[2]), z: P(q[3]), f: num(q[4], -100, 100) }; if (Math.hypot(b.net.x - b.x, b.net.z - b.z) > 12) { b.x = b.net.x; b.y = b.net.y; b.z = b.net.z; } b.hp = num(q[5], 1, b.maxHp, b.hp); const mv = b.K.moves[q[6]] || null; if (mv && b.move !== mv) { b.move = mv; b.mt = num(q[7], 0, 9); emit("windup", b, mv); } else if (!mv && b.move && b.mt > b.move[2]) b.move = null; b.st.frozen = num(q[8], 0, 20); b.st.burn = num(q[9], 0, 60); b.st.stun = num(q[10], 0, 10); b.asleep = !!q[11]; b.immortal = b.asleep; foes.setPose(b, num(q[12], 0, 63) | 0); }
}
/** On a guest, a creature's copy cannot hurt you: the host sends what really landed. Burning you do yourself. */
function guard(me) { if (me.netGuard) return; me.netGuard = me.hurt; me.hurt = (v, k, from, info) => (S.net.role === "guest" && from && from.kind === "foe" && !from.mine && !honest && !(info && info.tick) ? 0 : me.netGuard(v, k, from, info)); }

/* A den is run by the host; a guest only asks (stop that hole, open that cage) and is told how it stands (nests.js). */
on("denSay", (m) => { if (link) send(Object.assign({ t: "den" }, m)); });
const cleanDen = (m) => { const o = { id: text(m.id, 24) }; for (const k of ["st", "w", "c", "sh", "fr", "hole", "cage"]) if (m[k] != null) o[k] = num(m[k], 0, 65535) | 0; if (o.st > 3) o.st = 0; if (o.c > 5) o.c = 5; return o; };

/* ---------------------------------------------------------------
   The sky
   --------------------------------------------------------------- */
const world = () => { const w = S.weather; return { c: Math.round(S.clock * 1e4) / 1e4, d: S.day, k: w.kind, r: [r2(w.rain), r2(w.want), r2(w.cloud), r2(w.wantCloud), r2(w.wind[0]), r2(w.wind[1])], a: aloft.moved() > 0.05 ? aloft.pack() : undefined }; };
on("leader", (x, y, z) => { if (link && S.net.role === "host") send({ t: "bolt", p: [r2(x), r2(z)] }); }); // where it comes down is the host's to say, and a guest hears of it when everybody does
function sky(m, now) { if (!m) return; const c = num(m.c, 0, 24, S.clock), w = S.weather, r = arr(m.r, 6); if (now || Math.abs(c - S.clock) > 0.0008) S.clock = c; /* trains and the castle go by it: a hundredth of an hour is twelve metres of track */ S.day = num(m.d, 1, 1e6, S.day); w.kind = text(m.k, 10); if (now) { w.rain = num(r[0], 0, 1); w.cloud = num(r[2], 0, 1); } w.want = num(r[1], 0, 1); w.wantCloud = num(r[3], 0, 1); w.wind = [num(r[4], -2, 2), num(r[5], -2, 2)]; if (m.a) aloft.unpack(m.a); }

/* ---------------------------------------------------------------
   Finding each other
   --------------------------------------------------------------- */
/** Start sharing. Gives the code to say out loud. */
export function host() {
  if (S.net.role === "host") return code; if (S.net.role === "guest") leave(); const N = NET(); code = N.makeCode(); const h = N.host(code, { token: key }); link = h; S.net.role = "host"; state = "open"; myId = 1; let next = 2; for (const b of S.foes) temper(b);
  h.on("guest-message", (l, m) => {
    if (link !== h || !m || typeof m !== "object") return; let f = friends.get(byLink.get(l.id));
    if (m.t === "hello") {
      const no = (why) => { l.send({ t: "deny", why }); setTimeout(() => h.kick(l.id), 500); }; if (String(m.v) !== VERSION()) return no("version"); const k = text(m.k, 14), old = [...friends.values()].find((q) => q.key === k); if (!old && friends.size >= MAX) return no("full"); if (!hero || !S.me) return no("away");
      const id = old ? old.pid : next++; if (old) byLink.delete(old.link && old.link.id); f = befriend(id, m); f.link = l; f.known = new Set(); byLink.set(l.id, id); l.send({ t: "welcome", me: id, w: world(), who: [{ id: 1, h: hello() }, ...[...friends.values()].filter((q) => q !== f).map((q) => ({ id: q.pid, h: { name: q.name, look: q.look, eq: q.eq, lvl: q.lvl, k: "", s: q.last } }))] }); send({ t: "friend", i: id, h: { name: f.name, look: f.look, eq: f.eq, lvl: f.lvl, s: m.s } }, id); if (!old) emit("say", f.name + " has joined you."); return;
    }
    if (!f || f.link !== l) return; if (m.t === "bye") { byLink.delete(l.id); part(f.pid); send({ t: "gone", i: f.pid }); setTimeout(() => h.kick(l.id), 200); return; }
    if (["s", "g", "cast", "arrow", "in"].includes(m.t)) { if (m.t === "s") f.last = m.s; send(Object.assign({}, m, { i: f.pid }), f.pid); return hear(f, m); }
    if (m.t === "den") return emit("denHeard", cleanDen(m), f); if (m.t === "claim") { const b = foeBy(m.n); if (!b || b.dead) return; (b.hitBy = b.hitBy || new Set()).add(f.pid); const s = arr(m.s, 4); if (!m.m) { b.st.burn = Math.max(b.st.burn, num(s[0], 0, 12)); b.st.frozen = Math.max(b.st.frozen, num(s[1], 0, 4)); b.st.stun = Math.max(b.st.stun, num(s[2], 0, 2)); b.st.root = Math.max(b.st.root, num(s[3], 0, 6)); } honest = true; try { b.hurt(num(m.v, 0, 1e6), text(m.k, 8), f, { crit: !!m.x, tick: !!m.i, magic: !!m.m }); } finally { honest = false; } } else if (m.t === "need") f.known && f.known.delete(m.n); else if (m.t === "wake") { const b = foeBy(m.n); if (b && b.asleep) { foes.wake(b.el); b.aggro = f; } }
  });
  h.on("guest-close", (l) => { const id = byLink.get(l.id), f = friends.get(id); if (!f || f.link !== l) return; f.away = true; f.link = null; changed(); f.timer = setTimeout(() => { if (friends.get(id) === f && f.away) { part(id); send({ t: "gone", i: id }); } }, GRACE); });
  h.on("code-taken", () => { if (link !== h || friends.size) return; leave(true); host(); emit("say", "That code was in use. The new one is " + code + "."); }); changed(); return code;
}
/** Go to somebody who has told you their code. */
export function join(c) {
  leave(true); c = NET().normalizeCode(c); if (c.length !== 6) return Promise.reject(new Error("A code is six letters and numbers.")); if (!hero || !S.me) return Promise.reject(new Error("Open your journey first."));
  return new Promise((resolve, reject) => {
    const g = NET().join(c); link = g; code = c; state = "connecting"; let in_ = false, lost = 0; const fail = (why) => { clearTimeout(wait); if (link === g) { link = null; state = "off"; code = ""; } g.stop(); changed(); reject(new Error(why)); }, wait = setTimeout(() => { if (!in_) fail("Nobody answered that code."); }, 28000); changed();
    g.on("open", () => { if (link === g) { clearTimeout(lost); g.send(hello()); } });
    g.on("closed", () => { if (link !== g || !in_) return; state = "reconnecting"; changed(); clearTimeout(lost); lost = setTimeout(() => { if (link === g && state === "reconnecting") goSolo("You have lost each other. You are where you were."); }, GRACE + 4000); });
    g.on("message", (m) => {
      if (link !== g || !m || typeof m !== "object") return; if (m.t === "deny") { const why = { version: "You have different versions. Update both, then try again.", full: "They already have three friends with them.", away: "They have not opened their journey yet." }[m.why] || "They could not take you."; if (in_) goSolo(why); else fail(why); return; }
      if (m.t === "welcome") { clearTimeout(wait); const first = !in_; in_ = true; myId = num(m.me, 2, 1e6, 2); if (first) foes.clearAll(); S.net.role = "guest"; state = "open"; for (const id of [...friends.keys()]) part(id, true); for (const b of S.foes.slice()) if (!b.mine) foes.remove(b); sky(m.w, true); for (const q of arr(m.who, 4)) if (q && q.id !== myId) befriend(num(q.id, 1, 1e6), q.h || {}); changed(); if (first) { emit("say", "You are walking with " + [...friends.values()].map((f) => f.name).join(" and ") + "."); resolve(status()); } return; } if (!in_) return;
      if (m.t === "friend") { befriend(num(m.i, 1, 1e6), m.h || {}); return; } if (m.t === "gone") return part(m.i); if (m.t === "bye") return goSolo("Your host has gone. You are where you were."); if (m.t === "sky") return sky(m.w); if (m.t === "bolt") { const p = arr(m.p, 2); return aloft.foretell(P(p[0]), P(p[1])); } if (m.t === "den") return emit("denHeard", cleanDen(m)); if (m.t === "foes") return herded(m);
      if (m.t === "hurt" && S.me) { honest = true; try { S.me.hurt(num(m.v, 0, 1e6), text(m.k, 8), foeBy(m.n), { magic: !!m.m }); } finally { honest = false; } return; } if (m.t === "shove" && S.me) { const d = arr(m.d, 3); return S.me.shove(num(d[0], -20, 20), num(d[1], -20, 20), num(d[2], -20, 20)); }
      if (m.t === "slain") { const b = foeBy(m.n); if (!b || b.dead) return; b.hp = 0; b.dead = true; b.deadT = 0; if (m.mine) b.die(S.me); else b.move = null; return; } if (m.t === "fcast") { const b = foeBy(m.n), N = cleanNode(m.N, 0); if (b && N) { N.when = null; par.run(N, cleanCtx(m.c, b)); } return; } if (m.t === "farrow") { const b = foeBy(m.n); if (b) fly(b, [b.x, b.y + 1.35, b.z], arr(m.p, 3).map(P), 42); return; }
      const f = friends.get(m.i == null ? 1 : m.i); if (f) hear(f, m);
    });
  });
}
function hear(f, m) { if (m.t === "s") take(f, m.s); else if (m.t === "g") { f.eq = cleanEq(m.eq); if (m.look) reshape(f, cleanLook(m.look)); f.lvl = num(m.l, 1, 60, f.lvl); /* only what changed is made again: a sword drawn is not a new shirt */ const o = JSON.stringify(outfit(f.eq)); if (o !== f.worn) f.fig.dress(outfit(f.eq)); f.worn = o; armFigure(f.fig, f.eq); } else if (m.t === "cast") castBy(f, m); else if (m.t === "in") unpack(f, m.r); else if (m.t === "arrow") fly(f, arr(m.p, 3).map(P), arr(m.a, 3).map(P), num(m.v, 5, 120, 40), num(m.n, 1, 7, 1) | 0, num(m.w, 0, 1, 0), m.x === 1); }
function goSolo(why) { const was = S.net.role, l = link; link = null; code = ""; state = "off"; S.net.role = "solo"; for (const id of [...friends.keys()]) part(id, true); byLink.clear(); if (was === "guest") for (const b of S.foes.slice()) if (!b.mine) foes.remove(b); else delete b.mine; if (l) setTimeout(() => l.stop(), 300); if (why) emit("say", why); changed(); }
export function leave(quiet) { if (!link) return; send({ t: "bye" }); goSolo(quiet ? "" : "You are walking alone."); }
/** Step through to where a friend is standing. */
export function visit(id) { const f = friends.get(id); if (f && S.me) moveTo(f.x + 1.2, f.z + 1.2, null, f.y + 0.3); }

let gearT = 0; for (const e of ["gear", "stats", "swapped"]) on(e, () => { gearT = gearT || 0.4; }); let newLook = false; on("reshaped", () => { newLook = true; gearT = gearT || 0.4; });
const due = (k, every, dt) => { clocks[k] = (clocks[k] || 0) + dt; if (clocks[k] < every) return false; clocks[k] = 0; return true; };
export function update(dt) {
  if (S.me) guard(S.me); if (!link) return; for (const f of friends.values()) walkOn(f, dt); if (state !== "open" || !S.me) return;
  if (due("in", 0.5, dt)) { const l = pack(S.me), g = gist(l, S.time); if (g !== told) { told = g; send({ t: "in", r: l, i: S.net.role === "host" ? 1 : undefined }); } } if (due("me", 1 / 15, dt)) send({ t: "s", s: snap(), i: S.net.role === "host" ? 1 : undefined }); if (gearT > 0 && (gearT -= dt) <= 0) { gearT = 0; send({ t: "g", eq: myGear(), l: hero.lvl, look: newLook ? hero.look : undefined, i: S.net.role === "host" ? 1 : undefined }); newLook = false; }
  if (S.net.role === "host") { if (due("foes", 0.1, dt)) herd(); if (due("sky", 1.5, dt)) send({ t: "sky", w: world() }); } else if (due("far", 2, dt)) for (const b of S.foes.slice()) if (b.mine && Math.hypot(b.x - S.me.x, b.z - S.me.z) > 200) foes.remove(b);
}
export const debug = { take, walkOn, snap };
export function init() { addEventListener("pagehide", () => { if (link) send({ t: "bye" }); }); void stats; void damp; }
