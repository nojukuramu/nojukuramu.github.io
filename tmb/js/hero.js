/* hero.js — you: what you carry in your head and your hands, and what your buttons do with it.
 *
 * `hero` is the journey, plain data that save.js keeps. `me` is the body it is walking about in: movement.js's body and
 * combat.js's at once. The buttons are Hacks': click to strike, hold the other button to stick to whatever you are
 * standing on and gather yourself, let go to launch where you look, and a blade hits harder the faster it arrives.
 * What is added is magic, which everybody has.
 *
 * What you hold. The six slots along the bottom are a belt: things, not spells. The one that is chosen is in your main hand, and
 * anything at all can be in the off hand. Each hand has a trigger, and what the trigger does is whatever the thing in that hand
 * does (verb()): steel swings, a script is cast, a hook is thrown, a shield turns a blow. `eq.weapon` is looked up and not kept:
 * the steel in the main hand, or failing that in the off hand, so a sword works the same from either side. */
import { S, emit, on } from "./state.js"; import { step, canStep, newBody, pmove, B, PM, LUNGE, HOOK, lookDir, hspeed, eyeY, placeBody } from "./movement.js"; import { newTrace } from "./world/brush.js"; import { carry as carryHolds } from "./anim/hold.js";
import { living, wound, bladeMagic, inArc } from "./combat.js"; import { suffer, pace, virtues, storedIn } from "./magic/react.js"; import { substance } from "./magic/substance.js"; import * as par from "./magic/parcels.js"; import { slickAt } from "./magic/fields.js"; import { updraught } from "./magic/nature.js"; import * as ley from "./magic/ley.js";
import { compile, cleanPage, BREAKS } from "./magic/compile.js"; import { renew } from "./magic/hand.js"; import { derive, starter, clean as cleanItem, WIELD, BASE, damageOf, lookOf, xpFor, MAX_LEVEL, SLOTS, TEMPERS, holds, make, nameOf, SAY, WINGS_AT, MATS, GEM_EL, TETHER, isArm, isPaper, agree, paired, pairOf, SINGLE, LEFT, BOTH, scriptOf, ownScript, canvasOf, STACK, POTIONS, SIP, BLUE_REST, SWIG, SWIG_FOR, fam, cutOf } from "./items.js"; import { PRIMER } from "./magic/primer.js"; import { room, loadOf, loaded, atOf, chosen, along, free as freeIn, unload } from "./focus.js"; import { CANVAS, pageOf, leastFor, strange, deep, RANK, rankOf } from "./scripts.js"; import { paperMesh } from "./paper.js";
import { makeFigure, defaultLook } from "./people.js"; import * as PPL from "./people.js"; import { pick as pastime, LAST } from "./manner.js"; import { pose } from "./pose.js"; import { feeling } from "./face.js"; import { threat } from "./guard.js"; import * as bows from "./archery.js"; import { weaponMesh } from "./arms.js"; import { scene, Q, PHONE } from "./gfx.js"; import { showCircle, puff } from "./magic/magicfx.js"; import { clamp, damp, lerp, turnTo, wrapA, smooth, mulberry } from "./util.js"; import { height } from "./world/terrain.js"; import { save, writeSlot } from "./save.js";
import * as THREE from "three"; import * as target from "./target.js"; import { U } from "./paint.js"; import { choose as blowOf, flow, FEET, STRIDE, PAUSE, ALT, BLOWS, SPARKS } from "./combos.js"; import { edge, worth, meet, third } from "./magic/steel.js"; import { against, touch, infuse } from "./magic/react.js"; import { blend } from "./magic/substance.js"; import { brace, spring, wear, stoneIn, STONE_COST } from "./magic/launch.js"; import { LIMIT, gravity, woe, fill, jolt, toll } from "./limit.js";

let W = null; const TR = newTrace(); export let hero = null; export let stats = null; export let me = null;
export const SKIN = ["skin1", "skin2", "skin3"]; const SURF = [...SLOTS, ...SKIN];
const tidyLook = (l) => (PPL.cleanLook ? PPL.cleanLook(l) : Object.assign(defaultLook(), l));
export function fresh(name, look) {
  return hands({ v: 1, name: name || "Traveller", look: tidyLook(look), lvl: 1, xp: 0, pts: Object.fromEntries(TEMPERS.map((k) => [k, 0])), free: 0, coin: 60, bag: [make("mantle_half", 1, 0), make("sash_wrap", 1, 0)] /* to be put on by whoever likes them: you start in plain clothes */, eq: starter(), hot: [null], mats: { dust: 3 }, potions: { life: 2, mana: 1, slow: 1 }, sip: 0, sel: 0, skin: {}, guild: { rank: 0, pts: 0, jobs: [], board: null, joined: false }, tasks: {}, flags: {}, seen: {}, read: {}, stones: {}, permits: {}, fines: {}, graves: [], blades: {}, goods: {}, dry: {}, boons: [], known: {}, picked: {}, caches: {}, met: {}, knots: {}, books: {}, slain: {}, kills: 0, deaths: 0, played: 0, x: 0, y: 0, z: 0, yaw: 0, clock: 9, day: 1, hp: null, mana: null, bed: null, scene: 0 });
}
/* `hot` is what is in the main hand, a list of one: it was a belt of six, of which one was held. What else is to be said is in a wand or a staff (focus.js), or on what you wear (GEAR). */
/** Makes eq.weapon and eq.main something that is looked up. Neither is counted when eq is gone through, so nothing on the belt is ever counted twice. */
export function hands(h) {
  const eq = h.eq, d = Object.getOwnPropertyDescriptor(eq, "weapon"); if (d && d.get) return h; const had = d && d.value; delete eq.weapon; const at = () => { const m = h.hot[h.sel]; return m && typeof m === "object" ? m : undefined; };
  Object.defineProperty(eq, "main", { configurable: true, enumerable: false, get: at });
  Object.defineProperty(eq, "weapon", { configurable: true, enumerable: false, get: () => (isArm(at()) ? at() : isArm(eq.second) ? eq.second : undefined), set(i) { const m = h.hot[h.sel]; if (!i) { if (isArm(m)) h.hot[h.sel] = null; else if (isArm(eq.second)) delete eq.second; return; } h.hot[h.sel] = i; if (m && !isArm(m)) { const f = h.hot.indexOf(null); if (f >= 0) h.hot[f] = m; else if (typeof m === "object") h.bag.push(m); } } }); if (had) eq.weapon = had; return h;
}
const REF = /^s:(head|chest|hands|feet|cloak|weapon|skin[123])$/, BAG = 48; export { BAG };
/* A journey from when circles were kept in the head, and steel in a place of its own: every page becomes a script on the least canvas that will
 * carry it, the ones on the six keys go on the belt behind the sword, and the one that was chosen goes in the off hand. */
function onPaper(h, d) {
  h.hot = [null, null, null, null, null, null]; h.sel = 0; const by = {}, same = (a, b) => JSON.stringify(a.marks) === JSON.stringify(b.marks);
  for (const q of Array.isArray(d.pages) ? d.pages : []) { const p = cleanPage(q), id = String(q && q.id || ""); if (!p.marks.length) continue; const src = Object.hasOwn(PRIMER, id) && same(p, cleanPage(PRIMER[id].fair)); delete p.id; const l = leastFor(compile(p).strain); by[id + "#" + Object.keys(by).length] = src ? scriptOf(id) : ownScript(p, l < 0 ? 4 : l); }
  const left = Object.values(by), take = (id) => { const k = Object.keys(by).find((q) => q.slice(0, q.lastIndexOf("#")) === id), i = left.indexOf(by[k]); return i < 0 ? null : left.splice(i, 1)[0]; }, bar = Array.isArray(d.bar) ? d.bar : []; if (!d.eq || !d.eq.second) { const r = bar[d.sel | 0], i = typeof r === "string" && r[0] === "b" ? take(r.slice(2)) : null; if (i) h.eq.second = i; }
  let at = 1; for (const r of bar) { if (typeof r !== "string" || at > 5) continue; const i = r[0] === "b" ? take(r.slice(2)) : REF.test(r) ? r : null; if (i) h.hot[at++] = i; } h.bag.push(...left, canvasOf(0, 3));
}
/* A journey from when there was a belt. What was in the hand stays in it; the pages go in a wand, and that in the off hand if there is nothing there but paper; everything else is in the bag. */
function offBelt(h) {
  const l = h.hot, held = typeof l[h.sel] === "object" ? l[h.sel] : null, rest = l.filter((i) => i && typeof i === "object" && i !== held); let main = held; if (h.eq.weapon) { rest.unshift(h.eq.weapon); delete h.eq.weapon; } /* older still: it had a place of its own */ if ((!main || isPaper(main)) && rest.some(isArm)) { if (main) rest.push(main); main = rest.splice(rest.findIndex(isArm), 1)[0]; }
  if (h.eq.second && !agree(main, h.eq.second)) { h.bag.push(h.eq.second); delete h.eq.second; } /* a sword on the belt and a bow in the other hand was allowed */
  const off = h.eq.second, scripts = [...(off && off.k === "script" ? [off] : []), ...rest.filter((i) => i.k === "script")]; h.bag.push(...rest.filter((i) => i.k !== "script")); h.hot = [main]; h.sel = 0;
  if (scripts.length > 1 || scripts.length && !(off && off.k === "script")) { const w = make("wand", 1, 0, { load: [0, 1, 2].map((k) => scripts[k] || null), at: 0 }); h.bag.push(...scripts.slice(3)); if (off && off.k === "script") delete h.eq.second; if (!h.eq.second && agree(main, w)) h.eq.second = w; else h.bag.push(w); }
}
/** A journey from storage, every part checked. */
export function revive(d) {
  const h = fresh(); if (!d || typeof d !== "object") return h; for (const k in h) { if (d[k] === undefined || d[k] === null || typeof d[k] !== typeof h[k] && h[k] !== null) continue; h[k] = d[k]; }
  h.name = String(h.name).replace(/[<>&"]/g, "").slice(0, 18) || "Traveller"; h.look = tidyLook(h.look); h.lvl = clamp(h.lvl | 0, 1, MAX_LEVEL); h.bag = (Array.isArray(h.bag) ? h.bag : []).map(cleanItem).filter(Boolean).slice(0, 200); if (!Array.isArray(d.hot)) onPaper(h, d); h.sel = clamp(h.sel | 0, 0, 5); h.hot = Array.from({ length: 6 }, (_, i) => { const q = h.hot[i]; return typeof q === "string" ? (REF.test(q) ? q : null) : cleanItem(q); }); const belt = !Array.isArray(d.hot) || d.hot.length > 1; const eq = {}; for (const s of SLOTS) { const i = cleanItem(h.eq[s]); if (i) eq[s] = i; } h.eq = eq; if (belt) offBelt(h); else h.hot = [h.hot[0] && typeof h.hot[0] === "object" ? h.hot[0] : null]; h.sel = 0; for (const i of [...h.bag, ...Object.values(eq)]) for (const q of [i, ...loaded(i)]) if (q.page) q.page = renew(cleanPage(q.page)); hands(h); for (const i of h.hot) for (const q of i ? [i, ...loaded(i)] : []) if (q.page) q.page = renew(cleanPage(q.page)); for (const g of h.graves = (Array.isArray(h.graves) ? h.graves : []).filter((q) => q && Array.isArray(q.items))) g.items = g.items.map(cleanItem).filter(Boolean);
  h.potions = Object.fromEntries(Object.keys(POTIONS).map((k) => [k, clamp((h.potions && h.potions[k]) | 0, 0, 999)])); h.sip = clamp(+h.sip || 0, 0, SIP.time); h.knots = Object.fromEntries(Object.entries(h.knots).filter(([k, v]) => /^z-?\d+,-?\d+$/.test(k) && Array.isArray(v)).map(([k, v]) => [k, v.slice(0, 30).map((q) => clamp(q | 0, 0, 99))]));
  h.books = Object.fromEntries(Object.entries(h.books).filter(([k, v]) => /^[a-z]+_\d+$/.test(k) && Number.isFinite(v)).map(([k, v]) => [k, clamp(v | 0, -1, 40)]));
  h.caches = Object.fromEntries(Object.entries(h.caches).filter(([, v]) => Array.isArray(v) && Number.isFinite(v[0]) && Number.isFinite(v[1])).map(([k, v]) => [String(k).slice(0, 40), [v[0] | 0, clamp(v[1] | 0, 0, 999)]]));
  h.met = Object.fromEntries(Object.entries(h.met).filter(([k, v]) => /^[a-z_]{2,20}$/.test(k) && v > 0).map(([k, v]) => [k, clamp(v | 0, 1, 99)]));
  h.dry = Object.fromEntries(Object.entries(h.dry).filter(([k, v]) => /^[a-z]{2,10}$/.test(k) && v > 0).map(([k, v]) => [k, clamp(+v, 0, 1)]));
  for (const k in h.skin) h.skin[k] = renew(cleanPage(h.skin[k])); h.guild = Object.assign(fresh().guild, h.guild);
  h.mats = Object.fromEntries(Object.entries(h.mats).filter(([k, n]) => MATS[k] && n > 0).map(([k, n]) => [k, Math.min(9999, n | 0)])); h.boons = (Array.isArray(h.boons) ? h.boons : []).filter((b) => b && b.m && typeof b.m === "object" && b.left > 0).slice(0, 3).map((b) => ({ k: b.k === "meal" ? "meal" : "brew", nm: String(b.nm || "Something warm").replace(/[<>&"]/g, "").slice(0, 40), left: clamp(+b.left || 0, 0, 1800), full: clamp(+b.full || 600, 60, 1800), m: Object.fromEntries(Object.entries(b.m).filter(([, v]) => Number.isFinite(v)).map(([q, v]) => [q, clamp(v, -0.5, 0.5)])) })); return h;
}

/* ---------------------------------------------------------------
   Waking up in a body
   --------------------------------------------------------------- */
export function enter(h, world) {
  W = world; hero = h; S.dry = h.dry; /* whose rain has been had (aloft.js) */ stats = derive(h); if (me) leave(); me = newBody(h.x, h.y, h.z, h.yaw); GO.ex = NaN; GO.lift = 0;
  Object.assign(me, { look: h.yaw, me: true, stam: 100, mana: 0, combo: 0, comboT: 0, act: null, cast: null, bow: 0, cool: {}, buffer: 0, face: h.yaw, tip: null, grip: [0, 0, 0], idle: 0, soaked: 0, handle: null });
  living(me, { kind: "player", team: 1, r: 0.4, h: 1.8, mass: 74, hp: stats.maxHp, lvl: h.lvl }); me.vx = me.vy = me.vz = 0; me.hp = h.hp ? clamp(h.hp, 1, stats.maxHp) : stats.maxHp; me.mana = h.mana != null ? h.mana : stats.maxMana;
  me.shove = (x, y, z, soft) => { if (braced()) { x *= 0.12; z *= 0.12; y = 0; } me.vx += x; me.vz += z; me.vy += y; if (y > 1.5 && !soft) { me.onGround = false; me.groundTicks = -1; } }; me.heal = (v, from, quiet) => { if (me.dead) return; const w = me.hp; me.hp = Math.min(me.maxHp, me.hp + v * (from === me || quiet ? stats.mend : 1)); if (!quiet && me.hp - w > 0.9) emit("healed", me, me.hp - w); };
  me.soak = (v, kind, from) => { if (me.swim && kind === "fire") return 0; if (holdsA("shield") && from && !me.act && me.onGround && facing(from) > 0.3) v *= 0.72; return v; }; me.slip = slip; me.fendSpell = fendSpell; me.hurt = (v, k, from, info) => { if (from !== me && !(info && info.tick) && slip(from)) return 0; if (k === "blow" && from && from !== me && !(info && (info.tick || info.magic))) { v = fend(v, from, info); if (!(v > 0)) return 0; } const r = wound(me, v, k, from, info); if (r > 0 && !(info && info.tick)) { trigger("hurt", from); if (me.hp > 0 && me.hp < me.maxHp * 0.3) trigger("brink"); } return r; };
  me.die = () => { rest(); emit("meDied"); }; S.me = me; me.fig = makeFigure(h.look, outfit(h.eq)); scene.add(me.fig.root); arm(); refresh(); S.view.yaw = h.yaw; standFree();
}
/** The same person, to look at otherwise. */
export function reshape(look) { if (!me || !hero) return; hero.look = tidyLook(look); const old = me.fig; me.fig = makeFigure(hero.look, outfit(hero.eq)); scene.add(me.fig.root); me.fig.root.position.copy(old.root.position); old.dispose(); arm(); refresh(); emit("reshaped"); keep(); }
export function leave() { if (!me) return; petted = null; rest(); wards.clear(); if (rope) rope.visible = false; for (const a of shots) if (a.mesh) scene.remove(a.mesh); shots.length = 0; const i = S.bodies.indexOf(me); if (i >= 0) S.bodies.splice(i, 1); me.fig.dispose(); me = null; S.me = null; }
const facing = (o) => { const f = me.face, dx = o.x - me.x, dz = o.z - me.z, l = Math.hypot(dx, dz) || 1; return (-Math.sin(f) * dx - Math.cos(f) * dz) / l; };
export const outfit = (eq) => { const g = {}; for (const s of ["head", "chest", "hands", "feet", "cloak", "mantle", "sash"]) if (eq[s]) g[s] = lookOf(eq[s]); return g; };
/* Put away: the same weapon, hung on the back or the hip instead of in the fist. [bone, where, which way it points, which way its flat looks: out from the hip, or back from the back] An axe and a hammer go on the back
 * as a staff does, head up: the one has no scabbard to go in, and the other hung to the ground. */
const HANG = { sword: [0, [-0.15, 0.09, -0.07], [-0.1, -0.5, 0.86], [1, 0, 0]], greatsword: [2, [0.2, 0.3, 0.19], [-0.5, -0.86, 0.04], [0, 0, 1]], spear: [2, [0.04, 0, 0.2], [0.42, 0.9, 0.05], [0, 0, 1]], staff: [2, [0.03, 0, 0.2], [0.42, 0.9, 0.05], [0, 0, 1]], axe: [2, [-0.12, -0.36, 0.2], [0.42, 0.9, 0.05], [0, 0, 1]], hammer: [2, [-0.24, -0.62, 0.2], [0.42, 0.9, 0.05], [0, 0, 1]], daggers: [0, [0.13, 0.08, 0.1], [-0.55, -0.72, 0.4], [0, 0, 1]], wand: [0, [0.14, 0.05, -0.04], [0.15, -0.95, 0.2], [1, 0, 0]], bow: [2, [0.03, 0.04, 0.2], null], shield: [2, [0, 0.02, 0.19], null] }, hangOf = (m) => HANG[m.userData.k] || HANG[m.userData.kind];
const HV = new THREE.Vector3(), HY = new THREE.Vector3(), HX = new THREE.Vector3(), HM = new THREE.Matrix4();
/* Each hand by itself: "main" or "off", whichever arm that turns out to be. What has nowhere to hang (a script, a tether) goes in the belt, and is not seen. */
export function sheatheHand(F, w, away) {
  const A = F.awayH || (F.awayH = { main: false, off: false }); if (A[w] === away) return; A[w] = away;
  for (const side of ["R", "L"]) { const m = F.hold[side], h = m && hangOf(m); if (!m || (m.userData.of || "main") !== w) continue; if (!h) { m.visible = !away; continue; } if (!away) { F.bones[side === "R" ? 10 : 7].add(m); if (m.userData.home) { m.position.copy(m.userData.home[0]); m.quaternion.copy(m.userData.home[1]); } m.userData.hung = null; continue; }
    m.userData.home = [m.position.clone(), m.quaternion.clone()]; const s = side === "L" && m.userData.kind !== "shield" && m.userData.kind !== "bow" ? -1 : 1, fat = Math.max(0, (F.look && F.look.build) || 0) * 0.05; F.bones[h[0]].add(m); m.position.set((h[1][0] + Math.sign(h[1][0]) * (h[0] ? 0 : fat)) * s, h[1][1], h[1][2] + (h[0] ? fat + (F.gear && F.gear.cloak ? 0.09 : 0) : 0)); if (h[2]) { HV.set(-h[2][0] * s, -h[2][1], -h[2][2]).normalize(); HY.set(...h[3]).multiplyScalar(s); HX.crossVectors(HY, HV).normalize(); m.quaternion.setFromRotationMatrix(HM.makeBasis(HX, HY.crossVectors(HV, HX), HV)); } else m.rotation.set(0, m.userData.kind === "shield" ? -Math.PI / 2 : Math.PI, 0.5); m.userData.hung = m.quaternion.clone(); }
  /* the steel is what a body is posed about: `away` is whether that is on the back */ const l = [F.hold.R, F.hold.L].filter((q) => q && HANG[q.userData.kind]), st = l.filter((q) => q.userData.kind !== "shield"), L = st.length ? st : l; F.away = L.length ? L.every((q) => A[q.userData.of || "main"]) : A.main && A.off;
}
export function sheathe(F, away) { for (const w of ["main", "off"]) sheatheHand(F, w, away); }
export function armFigure(F, eq) {
  sheathe(F, false); const w = eq.weapon, s = [eq.main, eq.second].find((i) => i && i !== w); F.grip("R", null); F.grip("L", null); const put = (side, i) => { const l = lookOf(i); F.grip(side, isPaper(i) ? paperMesh(i) : weaponMesh(i.k, l.t, l)); F.hold[side].userData.of = i === eq.second ? "off" : "main"; }, two_ = paired(w && w !== eq.second ? w : null, eq.second), wk = w && fam(w.k), two = wk === "bow" || wk === "greatsword" || wk === "daggers";
  if (w) { put(wk === "bow" ? "L" : "R", w); F.hold[wk === "bow" ? "L" : "R"].userData.up = w.up; if (wk === "daggers") put("L", w); } const other = eq.main && eq.second && eq.main !== w && eq.second !== w ? eq.second : null; /* a script in each hand */
  F.dual = two_; if (s && (!two && (isPaper(s) || fam(s.k) === "shield" || s.k === "tether" || SINGLE.has(s.k)) || s.k === "wand" && !BOTH.has(w && w.k) && wk !== "bow")) put(w ? "L" : s === eq.main ? "R" : "L", s); if (other && !w && other !== s && (isPaper(other) || fam(other.k) === "shield" || other.k === "tether")) put("L", other);
}
/* What is in the hands has changed: whatever they were doing with the old thing is over. Boots are not hands, so changing those stops nothing. */
function arm() { const { weapon: w, second: s } = hero.eq, k = w || null, o = s || null; if (me.inHand !== undefined && (me.inHand !== k || me.offHand !== o)) { stop("swap"); me.aimNew = false; me.aimHeld = true; /* a button already down was meant for the other one */ } me.inHand = k; me.offHand = o; if (me.hook && !tether()) letgo(); { const a = hero.eq.main || null, b = s || null; if (me.had_ && me.had_[0] !== a) put_.main = false; if (me.had_ && me.had_[1] !== b) put_.off = false; me.had_ = [a, b]; } /* putting away was said of the thing that was there */ const was = Object.assign({}, me.fig.awayH); armFigure(me.fig, hero.eq); for (const h of ["main", "off"]) if (was[h]) sheatheHand(me.fig, h, true); }
/** After anything you wear or are changes. */
/* Two hands: what will not go together is put in the bag, over the brim if need be. move() has already said so to whoever asked; this is for everybody who puts a thing there without asking. */
function settleHands() { const m = hero.hot[0], s = hero.eq.second; if (!agree(m, s)) { delete hero.eq.second; hero.bag.push(s); } }
export function refresh(dress, grip) { hands(hero); settleHands(); stats = derive(hero); me.maxHp = stats.maxHp; me.hp = Math.min(me.hp, me.maxHp); me.mana = Math.min(me.mana, stats.maxMana); me.armour = stats.armour; me.mdef = stats.mdef; me.poise = stats.poise; me.metal = stats.metal; me.holdIn = (36 + hero.lvl * 1.5) * stats.in; vessels(); me.lvl = hero.lvl; plans.clear(); recheck(); if (dress) { me.fig.dress(outfit(hero.eq)); arm(); } else if (grip) arm(); emit("stats"); }
/* What is shut in a thing stays in the thing: put the sword away and its fire goes with it, and is there, a little older, when it is drawn again. */
const laid = new Map(); on("infused", (b, v) => { if (b === me && hero.eq[v.slot]) v.it = hero.eq[v.slot]; }); on("graves", () => laid.clear());
function vessels() {
  me.fits = {}; me.keeps = {}; for (const s of SLOTS) { const i = hero.eq[s]; if (!i) continue; me.fits[s] = (6 + holds(i) * 3) * stats.in; me.keeps[s] = GEM_EL[i.sock] || i.el || ""; }
  for (let k = me.virt.length - 1; k >= 0; k--) { const v = me.virt[k]; if (v.it && hero.eq[v.slot] !== v.it) { me.virt.splice(k, 1); laid.set(v.it, { v, at: S.time }); } }
  for (const s of SLOTS) { const i = hero.eq[s], q = i && laid.get(i); if (!q) continue; laid.delete(i); q.v.t -= S.time - q.at; if (q.v.t > 0 && s === q.v.slot) me.virt.push(q.v); } if (laid.size > 12) laid.delete(laid.keys().next().value);
}
let held_ = null, heldW = null; /* how it is ground and how long it is change what it is like to swing */
export const dual = () => !!hero && paired(hero.eq.main, hero.eq.second);
export const wield = () => { const i = hero.eq.weapon; if (!i) return WIELD.fists; const s = dual() ? hero.eq.second : null, key = [i, s].map((q) => (q ? q.id + "|" + (q.gr | 0) + "|" + (q.ln | 0) : "")).join(); if (held_ !== key) { held_ = key; heldW = s ? pairOf(i, s) : cutOf(i).on(WIELD[i.k]); } return heldW; };
/** Whose string of blows, and whose way of standing: the weapon's own, or that of two at once. */
export const styleInHand = () => (dual() ? "pair" : rawInHand());
export const rawInHand = () => (hero.eq.weapon ? hero.eq.weapon.k : "fists"), kindInHand = () => fam(rawInHand());
/* ---------------- moving things about ---------------- */
/* A place is "hot:0" for the main hand, "eq:second" for the off hand, "eq:head" and so on, "in:<id>:<n>" for a place in a wand or a staff, "bag:<id>", or "bag" for anywhere in it. */
const things = () => (hero ? [...hero.hot.filter((i) => i && typeof i === "object"), ...Object.values(hero.eq).filter(Boolean), ...hero.bag] : []), keeper = (id) => things().find((i) => i.id === id && room(i));
export const all = () => things().flatMap((i) => (room(i) ? [i, ...loaded(i)] : [i])), owns = (k) => all().some((i) => i.src === k);
export const at = (w) => { const [k, v, n] = w.split(":"); return (k === "in" ? loadOf(keeper(v))[+n] : k === "hot" ? hero.hot[+v] : k === "eq" ? hero.eq[v] : hero.bag.find((i) => i.id === v)) || null; };
export const placeOf = (i) => { const n = hero.hot.indexOf(i); if (n >= 0) return "hot:" + n; for (const s of SLOTS) if (s !== "weapon" && hero.eq[s] === i) return "eq:" + s; if (hero.bag.includes(i)) return "bag:" + i.id; for (const q of things()) { const n = room(q) ? loadOf(q).indexOf(i) : -1; if (n >= 0) return "in:" + q.id + ":" + n; } return null; };
const fits = (i, w) => !i || (w.startsWith("in:") ? i.k === "script" : w.startsWith("hot") ? true : typeof i === "object" && (w === "eq:second" ? ["weapon", "second", "hand"].includes(BASE[i.k].slot) : w.startsWith("eq:") ? BASE[i.k].slot === w.slice(3) : true));
function lay(w, i) { const [k, v, n_] = w.split(":"); if (k === "in") { const q = keeper(v); if (q) loadOf(q)[+n_] = i || null; } else if (k === "hot") hero.hot[+v] = i; else if (k === "eq") { if (i) hero.eq[v] = i; else delete hero.eq[v]; } else { const n = v ? hero.bag.findIndex((q) => q.id === v) : -1; if (n >= 0) hero.bag.splice(n, 1, ...(i ? [i] : [])); else if (i) hero.bag.push(i); } }
/** Pick up what is at `a` and put it down at `b`; what was there comes back the other way. "" or why not. */
export function move(a, b) {
  const x = at(a); if (!x || a === b) return ""; if (b.startsWith("bag:") && !at(b)) b = "bag"; const y = b === "bag" ? null : at(b); if (typeof x === "string" && b.startsWith("bag")) { lay(a, null); refresh(true); emit("gear"); return ""; /* a circle you wear is only a sign on the belt */ }
  if (!fits(x, b)) return "It does not go there."; if (b === "bag" && !a.startsWith("bag") && hero.bag.length >= BAG) return "Your bag is full."; if (y && x.k === "canvas" && y.k === "canvas" && x.t === y.t) { const n = Math.min(x.n, STACK - y.n); y.n += n; x.n -= n; if (!x.n) lay(a, null); refresh(); emit("gear"); return ""; }
  /* what the other hand would have to let go of */ let let_go = null; if ((b === "hot:0" || b === "eq:second") && a !== "hot:0" && a !== "eq:second") { const o = b === "hot:0" ? "eq:second" : "hot:0"; if (!agree(...(b === "hot:0" ? [x, at(o)] : [at(o), x]))) let_go = o; } else if (a.startsWith("eq:s") && b === "hot:0" || a === "hot:0" && b === "eq:second") { const [m, s] = b === "hot:0" ? [x, y] : [y, x]; if (!agree(m, s)) return "Those will not go in two hands that way round."; }
  if (let_go) { if (hero.bag.length >= BAG && !a.startsWith("bag:")) return "Your bag is full."; const q = at(let_go); lay(let_go, null); hero.bag.push(q); }
  if (typeof y === "string" && !a.startsWith("hot")) { lay(b, x); lay(a, null); } else if (y && !fits(y, a)) { if (hero.bag.length >= BAG) return "Your bag is full."; lay(a, null); lay(b, x); lay("bag", y); } else { lay(b, x); lay(a, y); } refresh(true); emit("gear", x); return "";
}
/** Put a thing where that sort of thing goes, or in `slot`: "weapon" is the main hand, "second" the off hand. */
export function equip(item, slot) { const from = item && placeOf(item), k_ = !slot && item && item.k === "script" ? roomy() : null; if (k_ && from) return !move(from, `in:${k_.id}:${freeIn(k_)}`); const s = item && item.k === "wand" && !slot && hero.hot[0] && !hero.eq.second && agree(hero.hot[0], item) ? "second" : slot || (BASE[item.k].slot === "hand" ? "second" : BASE[item.k].slot); if (!from) return false; let to = "eq:" + s; if (s === "weapon") { if (!isArm(item)) return false; const w = hero.eq.weapon; to = w ? placeOf(w) : at("hot:" + hero.sel) && hero.hot.includes(null) ? "hot:" + hero.hot.indexOf(null) : "hot:" + hero.sel; if (to.startsWith("hot")) hero.sel = +to[4]; } return !move(from, to); }
export function unequip(s) { const i = hero.eq[s]; if (i) { const no = move(placeOf(i), "bag"); if (no) emit("say", no); } }
/* Put away by hand, and taken out by hand. `put` is what you have put away and not asked for since, fight or no fight; `out` is what you took out with nobody about, which stays out until there has been
 * a fight and it is over. Anything a hand is asked to do takes out what is in it, and does it, on the one press: nobody holsters a sword in order to be slower with it. */
const put_ = { main: false, off: false }, out_ = { main: false, off: false }; const unput = (w) => { put_[w] = false; };
/** Is that hand's thing on your belt or your back? */
export const holstered = (w) => !!(me && me.fig && me.fig.awayH && me.fig.awayH[w] && inHandOf(w));
/** The slot touched again: away with it, or out. w: "main", "off", or nothing for both, which go the same way. */
export function holster(w) {
  if (!me || me.dead || S.riding && S.riding.seat) return; const l = (w ? [w] : ["main", "off"]).filter((q) => inHandOf(q) && typeof inHandOf(q) === "object"); if (!l.length) return emit("say", w === "off" ? "There is nothing in your off hand." : "That hand is empty."); if (holding()) return; const away = l.some((q) => !holstered(q)); for (const q of l) { put_[q] = away; out_[q] = !away; } if (!away) me.calm = 0; emit("holstered", w || "both", away);
}
on("pressed", (a) => { if (!hero || !me) return; const w = a === "fire" ? "main" : a === "cast" ? "off" : ""; if (w) unput(w); if ((a === "fire" || a === "cast" && !hero.eq.second) && (a === "cast" || !isArm(hero.eq.main) && !hero.hot[hero.sel]) || a === "aim" || a === "parry") { const i = hero.eq.weapon; if (i) unput(i === hero.eq.second ? "off" : "main"); if (a === "parry" && holdsA("shield")) unput(hero.eq.second && fam(hero.eq.second.k) === "shield" ? "off" : "main"); } if (a === "hook") unput(hero.eq.second && hero.eq.second.k === "tether" ? "off" : "main"); });
/** What is in one hand goes to the other. */
export function swap() { if (!me || me.dead) return; const m = hero.hot[hero.sel], o = hero.eq.second; if (!m && !o) return emit("say", "Both your hands are empty."); if (typeof m === "string") return emit("say", "What is drawn on you stays on you."); if (!fits(m, "eq:second")) return emit("say", "That is for wearing."); if (!agree(o, m)) return emit("say", BOTH.has((m || o).k) ? "It takes both your hands." : "Those will not go the other way round."); stop("swap"); lay("hot:" + hero.sel, o || null); lay("eq:second", m || null); me.comboN = 0; put_.main = put_.off = false; out_.main = out_.off = true; refresh(true); if (!holding()) { sheathe(me.fig, true); me.calm = 0; me.over = null; } emit("swapped"); }
/** A wand or a staff in either hand with a place to spare. */
const roomy = () => [hero.eq.second, hero.hot[0]].find((i) => i && freeIn(i) >= 0) || null;
export const takeOut = (w) => { put_[w] = false; };
/** Which script a wand or a staff is to say. */
export function choose(i, n) { if (!room(i) || !loadOf(i)[n]) return; i.at = n; const w = i === hero.eq.second ? "off" : "main"; put_[w] = false; plans.clear(); emit("selected", w, i); }
/** The next one along, in whichever hand has more than one to choose from: the main hand first. */
export function turnPage(d) { const i = [hero.hot[0], hero.eq.second].find((q) => loaded(q).length > 1); if (i) choose(i, along(i, d)); }
export function give(item, quiet) {
  if (item.k === "canvas") { for (const q of all()) if (q.k === "canvas" && q.t === item.t && q.n < STACK && item.n > 0) { const n = Math.min(item.n, STACK - q.n); q.n += n; item.n -= n; } if (item.n < 1) { if (!quiet) emit("got", canvasOf(item.t, 1)); return true; } }
  const f = item.k === "script" ? roomy() : null; if (!f && hero.bag.length >= BAG) { emit("say", "Your bag is full."); return false; } if (f) loadOf(f)[freeIn(f)] = item; else hero.bag.push(item); if (me && f) refresh(false, true); if (!quiet) emit("got", item); return true;
}
/** For what is given once and never again: it is not refused, and a bag that is too full can be sorted out later. */
export function award(i) { if (hero.bag.length < BAG || i.k === "script" && roomy()) return give(i); hero.bag.push(i); emit("got", i); return true; }
/** A script out of the primer, given. */
export function giveScript(k) { const i = scriptOf(k); award(i); hero.known["w:" + k] = hero.known["w:" + k] || S.day || 1; return i; }
/** Use up one blank of that make. */
export function useCanvas(t) { const q = all().find((i) => i.k === "canvas" && i.t === t); if (!q) return false; if (--q.n < 1) lay(placeOf(q), null); refresh(false, true); return true; }
/** Take a thing out of the world. */
export function lose(i) { const w = placeOf(i); if (!w) return; lay(w, null); hero.bag.push(...unload(i)); refresh(true); emit("gear"); }

/* ---------------- what a hand does ---------------- */
const holdsA = (k) => !!((hero.eq.main && fam(hero.eq.main.k) === k) || (hero.eq.second && fam(hero.eq.second.k) === k));
export const inHandOf = (w) => (w === "off" ? hero.eq.second : hero.hot[hero.sel]) || null;
/* What is drawn on you and on what you wear, each with a button of its own (hud.js, the keys 1 to 9): the thing pressed says what is on it. */
export const GEAR = ["weapon", "head", "chest", "hands", "feet", "cloak", ...SKIN], GEAR_NAME = { weapon: "weapon", head: "helm", chest: "coat", hands: "gloves", feet: "boots", cloak: "cloak", skin1: "left arm", skin2: "right arm", skin3: "heart" };
const pageOn = (s) => (SKIN.includes(s) ? hero.skin[s] : hero.eq[s] && !isPaper(hero.eq[s]) && hero.eq[s].page) || null;
/** What that piece stands for (see plan), or "" when nothing is drawn on it. A weapon in the off hand answers for the weapon if the other is plain. */
export const refOn = (s) => (pageOn(s) ? "s:" + s : s === "weapon" && isArm(hero.eq.second) && pageOn("second") ? "s:second" : "");
export function castGear(n) { const s = GEAR[n]; if (!s || !me || me.dead) return; const r = refOn(s); if (r) return cast(r); emit("say", !SKIN.includes(s) && !(s === "weapon" ? hero.eq.weapon : hero.eq[s]) ? `You have no ${GEAR_NAME[s]}.` : `There is no magic on your ${GEAR_NAME[s]}. An inscriber can put some there.`); emit("deny"); }
/** The plan of whatever circle is in that hand, or null. w: "main" or "off". */
export function inked(w) { const i = inHandOf(w); if (!i) return null; const q = room(i) ? chosen(i) : i; return q && q.k === "script" ? plan("i:" + q.id) : null; }
/** What that hand's trigger does: fire, left (a cut with the off hand), alt (the weapon's special), cast, hook, parry, swap, draw or wear. */
export function verb(w) { if (!hero) return "none"; const i = inHandOf(w); if (!i) return w === "off" ? "alt" : "fire"; if (room(i) && chosen(i)) return "cast"; const b = BASE[i.k]; return b.slot === "weapon" ? (w === "off" && isArm(hero.eq.main) ? (SINGLE.has(i.k) ? "left" : "swap") : "fire") : { tether: "hook", shield: "parry", script: "cast", canvas: "draw" }[fam(i.k)] || "wear"; }
/** Pull that trigger once. The three that are held down (fire, hook, parry) are input.js's to hold; asked for here they are one press. */
export function useHand(w) { if (!me || me.dead) return; const v = verb(w), i = inHandOf(w); if (v === "cast") { const p = inked(w), own = w === "main" && room(i); if (own && p && (whyNot(p) || p.c.when && p.c.when !== "touch" && p.c.when !== "pulse") && !wards.has(p.ref)) { me.buffer = REMEMBER; /* what it cannot say it can still spark: there is always something a wand does */ if (me.mana < p.cost) emit("deny"); } else if (p) cast(p.ref); } else if (v === "left") me.leftBuf = REMEMBER; else if (v === "alt") me.altBuf = REMEMBER; else if (v === "swap") swap(); else if (v === "draw") emit("openForge", { canvas: i.t }); else if (v === "wear") equip(i); else if (v === "fire") me.buffer = REMEMBER; else if (v === "parry") me.parryBuf = 0.12; }

export function giveMat(k, n) { hero.mats[k] = (hero.mats[k] || 0) + n; emit("gotMat", k, n); } export function giveCoin(n) { hero.coin = Math.max(0, hero.coin + Math.round(n)); emit("coin", Math.round(n)); } export const pay = (n) => { if (hero.coin < n) { emit("say", "You cannot afford that. It costs " + n + "."); emit("deny"); return false; } hero.coin -= n; emit("coin", -n); return true; };
export function giveXp(n) { if (hero.lvl >= MAX_LEVEL) return; hero.xp += Math.round(n); let up = 0; while (hero.lvl < MAX_LEVEL && hero.xp >= xpFor(hero.lvl)) { hero.xp -= xpFor(hero.lvl); hero.lvl++; hero.free += 3; up++; } emit("xp", Math.round(n)); if (up) { refresh(); me.hp = me.maxHp; me.mana = stats.maxMana; emit("levelled", hero.lvl); } }
export function spend(t) { if (hero.free < 1) return; hero.free--; hero.pts[t]++; refresh(); }

/* ---------------------------------------------------------------
   Magic: which page, drawn where, and whether you can
   --------------------------------------------------------------- */
const plans = new Map();
/** What a circle to hand means: "i:<item>", a script on its canvas, in a hand or on the belt; or "s:<slot>", standing inscribed on something. */
export function plan(ref) {
  if (!ref) return null; if (plans.has(ref)) return plans.get(ref); const [w, k] = [ref[0], ref.slice(2)]; let page = null, slot = "air", hold = stats.airHold, on_ = "the air", it = null, odd = 0, lent = 0;
  if (w === "i") { it = [hero.hot[0], hero.eq.second].flatMap((i) => (i && room(i) ? loaded(i) : [i])).find((i) => i && i.id === k && i.k === "script"); if (it) { page = pageOf(it); hold = it.src ? 99 : holds(it) + stats.bears; on_ = "the " + CANVAS[it.t].name.toLowerCase(); odd = it.lent ? 0 /* Pip steadies your hand */ : strange(it, hero.lvl); if (it.src && PRIMER[it.src].onto && hero.eq[PRIMER[it.src].onto]) slot = PRIMER[it.src].onto; } } else if (SKIN.includes(k)) { page = hero.skin[k]; slot = "skin"; hold = Math.round(stats.skinHold * (hero.flags.nightink ? 1.5 : 1) * 10) / 10; on_ = "your skin"; } else { const i = hero.eq[k]; if (i && i.page && !isPaper(i)) { page = i.page; slot = k === "weapon" || k === "second" ? "weapon" : k; hold = i.lent ? 99 : holds(i) + stats.bears; on_ = "your " + nameOf(i); lent = i.lent; } }
  hold = Math.round(hold * 10) / 10; let r = null; if (page) { const c = compile(page); r = { ref, page, c, slot, hold, on: on_, it, odd, lent: lent || it && it.lent, over: c.strain > hold }; const base = (c.cost || 0) * (it ? 1.12 - it.t * 0.03 : slot === "air" ? 1.12 : 1) * (1 + odd) * (it ? deep(it) : 1); Object.defineProperty(r, "cost", { get: () => { const v = base * landOn(c); return Math.round((r.lent ? Math.min(v, stats.maxMana * 0.4) /* and pays the rest */ : v) * 10) / 10; } }); /* what it costs is what it costs here */ r.time = c.time * stats.castTime * (it ? (1.3 - it.t * 0.08) * (1 + odd * 0.6) / (SAY[(keeperOf(it) || it).k] || 1) : slot === "air" ? 1.35 : 0.8); } plans.set(ref, r); return r;
}
/* What the place makes of a page, ring by ring, each by what is poured into it: a fire that ends in ice is not cheap by a volcano all the way through. */
function landOn(c) { if (!c.parts) return 1; let p = 0, t = 0; for (const [m, v] of c.parts) { p += ley.price(m) * v; t += v; } return t ? p / t : 1; }
/* The wand or the staff a page is in, if it is in one. */
const keeperOf = (it) => [hero.hot[0], hero.eq.second].find((i) => i && room(i) && loaded(i).includes(it));
/* A spell finds the soft place as steel does, a little less often: a page has no wrist. Settled once, as it goes. */
function telling(p, c) { if (p.c.root && !p.c.root.vessel && Math.random() < stats.crit * 0.7) { c.out *= 1 + (stats.critDmg - 1) * 0.8; emit("technique", "Critical", "crit"); } return c; }
const mixOf = (c) => { const m = {}; let t = 0; for (const [q, v] of c.parts || []) t += v; for (const [q, v] of c.parts || []) for (const k in q) m[k] = (m[k] || 0) + q[k] * v / (t || 1); return m; };
/** Everything that can go off by itself: what is drawn on you, and what is in your hands. */
export function standing() { const o = []; for (const s of SURF) { const p = plan("s:" + s); if (p) o.push(p); } for (const w of ["main", "off"]) { const p = inked(w); if (p && p.it) o.push(p); } return o; }
export function whyNot(p) { if (!p) return "Nothing is drawn there."; if (p.c.root && p.c.root.vessel && p.c.root.where === "aim" && !p.c.when && S.aim.body && S.aim.body.kind === "foe") return "It will not let you in from here. That wants Strike, and steel."; if (!p.c.ok) return p.c.warn[0]; if (p.c.strain > p.hold * BURSTS) return `Far too much for ${p.on}: strain ${p.c.strain} of ${p.hold}.`; if (me.st.hush > 0) return "Your magic will not answer."; if ((me.cool[p.ref] || 0) > S.time) return "It is still resting."; if (me.mana < p.cost && !(me.broken > 0)) return "Not enough mana."; if (p.c.root.take && !par.canTake(p.c.root, me)) return "There is nothing near to take."; return ""; }
/* A page can be asked to carry more than it should, up to a point: what it is on begins to go. */
const BURSTS = 1.6;
/** How likely this is to go wrong if you say it now, 0..0.95: the drawing, what it is drawn on, and how far beyond you it is. */
export function riskOf(p) {
  if (!p || !p.c.ok || p.lent) return 0; if (p.c.acc < BREAKS) return 1; /* nothing helps what cannot be read */ if (me && me.broken > 0) return 0; const far = p.it && p.it.src ? clamp((RANK[rankOf(p.it.src)].lvl - hero.lvl - 12) * 0.02, 0, 0.35) : 0; return clamp(p.c.risk + (p.over ? 0.25 + (p.c.strain / Math.max(1, p.hold) - 1) * 0.9 : 0) + far, 0, 0.95);
}
/* It got away (MAGIC.md, section 16). What was poured in is all still there, and is nobody's now: it does not know its friends, or you. */
const NOBODYS = () => ({ x: me.x, y: me.y, z: me.z, h: 1.8, team: 9, kind: "wild", virt: [] });
function wrong(p, c, r) {
  const N = p.c.root, s = substance(N.mix), bad = r * 0.6 + Math.random() * 0.5, most = me.maxHp * 0.15, by = NOBODYS(), q = Math.max(3, N.total * N.power); let how = "";
  if (N.vessel || N.release || N.absorb) { how = "inside"; touch(me, s.mend > 0.2 ? substance({ l: -1 }) : s, Math.min(most, q * (0.3 + bad * 0.5)), { from: null, magic: true, dir: [Math.random() - 0.5, 0.5, Math.random() - 0.5] }); }
  else if (bad < 0.38) { how = "weak"; const a = (Math.random() - 0.5) * 1.6, cs = Math.cos(a), sn = Math.sin(a); par.run(Object.assign({}, N, { Q: N.Q * 0.35, total: N.total * 0.35, mass: N.mass * 0.35, size: N.size * 0.7, speed: N.speed * 0.6, kids: [], sub: null }), Object.assign({}, c, { dx: c.dx * cs - c.dz * sn, dz: c.dx * sn + c.dz * cs, tx: c.tx + (Math.random() - 0.5) * 7, tz: c.tz + (Math.random() - 0.5) * 7 })); }
  else if (bad < 0.68) {
    how = "wild"; const n = 2 + Math.floor(Math.random() * 3), each = Math.min(most * 0.8, q * 0.8 / n); for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, x = Math.sin(a), z = Math.cos(a), M = Object.assign({}, N, { n: 1, Q: each, total: each, power: 1, form: "orb", size: 0.27 * Math.cbrt(each / 10) * 1.3, mass: Math.max(0.2, each * s.dens), speed: 9 + Math.random() * 16, where: "hand", height: 0, around: false, hold: false, path: null, orbit: 0, seek: Math.random() < 0.3 ? 0.6 : 0, mercy: false, burst: Math.max(0.6, N.burst || 0), life: 1.2 + Math.random() * 2, wait: 0, kids: [], when: null, take: false, sub: null }); par.run(M, { by, x: me.x + x * 1.3, y: me.y + 1.2, z: me.z + z * 1.3, dx: x, dy: 0.25 + Math.random() * 0.5, dz: z, tx: me.x, ty: me.y, tz: me.z, out: stats.out * 0.8, in: 1, slot: "air", fixed: true }); }
  } else {
    how = "burst"; const far = N.where === "aim" && Math.random() < 0.5, x = far ? c.tx : me.x + c.dx * 0.6, y = far ? c.ty + 0.5 : me.y + 1.1, z = far ? c.tz : me.z + c.dz * 0.6, R = 1.6 + 1.1 * Math.cbrt(q / 5); par.blast(x, y, z, R, s, q, { by, out: stats.out, skip: new Set([me]), m: Math.min(60, N.mass) }); const d = Math.hypot(me.x - x, me.y + 0.9 - y, me.z - z); if (d < R) touch(me, s.mend > 0.2 && !s.heat ? substance({ l: -1 }) : s, Math.min(most, q * 0.6) * (1 - 0.6 * d / R), { from: null, magic: true, ke: 900, dir: [me.x - x + 0.01, 0.6, me.z - z], p: [(me.x - x) * 90, 320, (me.z - z) * 90] });
  }
  emit("misfire", p, how); emit("fizzle", me, ""); emit("say", { inside: "It went in crooked, and it hurts.", weak: "It came apart in your hand. Most of it is on the floor.", wild: "It got away from you.", burst: "It did not wait to be let go." }[how]); return how;
}
const wards = new Map();
/** Cast what `ref` stands for (see plan). left: how much longer this press is remembered, when it is not a fresh one. */
export function cast(ref, left) {
  if (!me || me.dead || seated()) return; const p = plan(ref), fresh_ = left == null; if (wards.has(ref)) { if (fresh_) { wards.delete(ref); emit("say", p ? p.page.name + " stops." : ""); } return; }
  /* said with the button already down and not yet gathering: it is meant for the launch, so that begins now, and this goes into it */ if (fresh_ && me.aimNew && me.aimHeld && me.aimT > 0.12 && me.lunge === LUNGE.IDLE && !(me.lungeCd > 0) && me.aimT < GATHER + 0.1) { me.aimT = 9; me.next = { ref, t: REMEMBER }; return; }
  if (held() || !way("cast")) { me.next = { ref, t: fresh_ ? REMEMBER : left }; return; }
  const no = whyNot(p); if (no) { emit("say", no); emit("deny"); return; } if (p.c.when && p.c.when !== "touch" && p.c.when !== "pulse") { emit("say", { strike: "It waits for the weapon to land a hit.", swing: "It waits for you to swing.", hurt: "It waits until something hurts you.", brink: "It waits until you nearly die." }[p.c.when] + (p.it ? " Keep it in a hand." : "")); return; }
  begin(p, "cast");
}
/* The price is settled when the circle opens, and paid when it goes off: one that never goes off costs nothing. */
function begin(p, by) { if (!(by === "cast" && me.bow > 0)) stop(by); /* a string is not let down to say a circle: it is what the circle goes on (nock) */ me.next = null; const quick = me.comboN >= 3 && me.comboT > 0; if (quick) emit("technique", "In step", "quick"); me.cast = { p, t: 0, time: Math.max(0.12, p.time * (quick ? 0.6 : 1) * (me.broken > 0 ? 0.5 : 1)), cost: p.cost, ring: null }; emit("casting", p); }
/* The page a circle came from can be taken off, rubbed out or outgrown while it is still going. */
function recheck() {
  for (const [ref, q] of wards) { if (ref === "air") continue; const p = plan(ref); if (p && p.c.ok && !p.over && p.c.when === "pulse") q.p = p; else { wards.delete(ref); emit("say", q.p.page.name + " stops."); } }
  if (me.cast && me.cast.p.ref !== "air") { const p = plan(me.cast.p.ref); if (!p || p.page !== me.cast.p.page) stop("lost"); }
}
function origin() { const f = me.face, h = me.fig, z = h.scale || 1; if (h.hold.R && me.tip && sparky()) return me.tip; void h; return [me.x - (Math.sin(f) * 0.55 - Math.cos(f) * 0.15) * z, me.y + 1.32 * z * (me.crouched ? 0.7 : 1), me.z - (Math.cos(f) * 0.55 + Math.sin(f) * 0.15) * z]; }
/** What a node needs to know about you: where your hand is, where you are looking, what you can bring to it. */
export function context(p, from) { const o = from || origin(), a = S.aim; let dx = a.x - o[0], dy = a.y - o[1], dz = a.z - o[2]; const l = Math.hypot(dx, dy, dz) || 1; return { by: me, x: o[0], y: o[1], z: o[2], dx: dx / l, dy: dy / l, dz: dz / l, tx: a.x, ty: a.y, tz: a.z, target: a.body, out: stats.out * over_(), in: stats.in * over_(), slot: p.slot, lean: p.c.lean, marks: p.page.marks }; }
/* limit.js, which says why nothing here is ever explained to anybody. */
const over_ = () => (me.broken > 0 ? LIMIT.out : 1), owes = (cost) => (me.broken > 0 && (cost >= LIMIT.great || me.mana < cost) ? Math.max(0, cost - me.mana) : -1);
function settleLimit(due) { if (due < 0) return; me.hp -= toll(due, me.hp, me.maxHp); me.broken = 0; me.spentT = LIMIT.spent; emit("limitSpent"); }
let friendsNow = []; function limitTick(dt) {
  const u = me.limit || (me.limit = { v: 0, t: 0 }); me.limitAsk = Math.max(0, (me.limitAsk || 0) - dt); me.immortal = me.limitAsk > 0 || !!me.leaving /* a lesson has let go of you, and you are not back yet (lessons.js) */; me.spentT = Math.max(0, (me.spentT || 0) - dt); if (me.broken > 0) { me.broken -= dt; if (me.broken <= 0) { me.broken = 0; emit("limitSpent"); } return; }
  if (S.time < (me.limitAt || 0)) return; friendsNow = S.bodies.filter((b) => b !== me && b.kind === "player"); me.gravity = gravity(S.foes, me); me.woe = woe(me, stats.maxMana, friendsNow); fill(u, dt, me.gravity, me.woe);
  if (u.v >= 1 && me.gravity > 0 && !S.ui && !me.cast && S.time > (me.askAt || 0)) { me.askAt = S.time + LIMIT.ask; me.limitAsk = 5; emit("limitFull"); }
}
on("hurt", (b, v, kind, from) => { if (!me || !me.limit || S.time < (me.limitAt || 0)) return; if (b === me && from && from.kind === "foe") jolt(me.limit, me.gravity, me.woe, v / me.maxHp); else if (from === me && (b.boss || b.lord)) jolt(me.limit, me.gravity, me.woe, v / b.maxHp); });
/** Pip was told yes, or not yet. */
export function answerLimit(yes) { if (!me || me.dead || !me.limit || me.limit.v < 1) return; me.limitAsk = yes ? 1.5 : 0; if (!yes) return; me.limit.v = 0; me.limit.t = 0; me.broken = LIMIT.open; me.limitAt = S.time + LIMIT.again; emit("limitBreak", me); }
/* Mana spent is mana the place had. */
function payMana(v, mix) { me.mana = Math.max(0, me.mana - v); ley.draw(me.x, me.z, v, mix); }
function payBreath(v) { me.stam = Math.max(0, me.stam - v); }
function release(p, ctx, free, cost) {
  const due = free ? -1 : owes(cost == null ? p.cost : cost), was_ = ctx || context(p); if (!free) payMana(cost == null ? p.cost : cost, mixOf(p.c)); ctx = was_; const N = p.c.root; { const r = free ? 0 : riskOf(p); if (r > 0 && Math.random() < r) { wrong(p, ctx, r); me.lastCast = S.time; settleLimit(due); return; } } if (!free) telling(p, ctx); if (p.c.when === "touch") par.lay(N, ctx || context(p)); else if (p.c.when === "pulse" && !free) { wards.set(p.ref, { p, t: N.every }); emit("say", p.page.name + " begins. Cast it again to stop."); par.run(Object.assign({}, N, { when: null }), ctx || context(p)); /* what was paid for is the first of them */ } else par.run(N, ctx || context(p)); if (p.c.when !== "touch") braceWith(N); emit("cast", p, ctx || context(p)); me.lastCast = S.time; settleLimit(due);
}
/* Cast while you are gathering for a launch, and what it pushes you with is kept for the launch (launch.js). */
let let_ = null; on("opened", (b, s, q) => { if (b === me) let_ = { s, q }; });
function braceWith(N) { const o = N.release ? let_ : null; let_ = null; if (me.lunge !== LUNGE.CHARGE) return; const was = me.braced; me.braced = brace(was, N, stats.out, o && o.s, o && o.q); if (me.braced !== was) emit("bracedWith", substance(me.braced.mix)); }
const bootStone = () => { const i = hero.eq.feet, el = i && (GEM_EL[i.sock] || i.el); return el && me.mana >= STONE_COST ? { el, q: stoneIn(i) } : null; };
/* What movement.js is told of it: legs, and what the magic is worth as a share of what this weapon could do at its best. */
function launching(w, V) {
  const L = w.lunge; if (!L) return null; const full = L.speed * stats.launch, on_ = me.lunge === LUNGE.CHARGE; me.spring = on_ ? spring(me.virt, bootStone(), me.braced) : null; if (!on_) me.braced = null; const p = on_ ? me.spring.gear + me.spring.spell : 0;
  return { charge: L.charge / (1 + stats.haste), legs: PM.jump * stats.launch * (1 + (V.might || 0) * 0.25), speed: full * p, full, dash: L.dash * clamp(0.35 + p, 0.35, 1), hold: me.cast ? 12 : 0 };
}
/** Pages that run by themselves. */
function trigger(when, who) { if (!me || me.dead && when !== "brink") return; for (const p of standing()) { if (p.c.when !== when || p.over || !p.c.ok) continue; if ((me.cool[p.ref] || 0) > S.time || me.mana < p.cost && !(me.broken > 0 && p.cost >= LIMIT.great) || me.st.hush > 0) continue; const due = owes(p.cost); me.cool[p.ref] = S.time + (when === "brink" ? 120 : when === "hurt" ? 1.4 : when === "strike" ? 0.55 : 0.2); payMana(p.cost); const c = context(p); if (who && who.x != null && when !== "swing") { const h = (who.h || 1.6) * 0.5; Object.assign(c, { tx: who.x, ty: who.y + h, tz: who.z, target: who }); if (when === "strike") { c.x = who.x; c.y = who.y + h; c.z = who.z; c.fixed = c.struck = true; } const l = Math.hypot(who.x - c.x, who.z - c.z); if (l > 0.3) { c.dx = (who.x - c.x) / l; c.dy = 0.05; c.dz = (who.z - c.z) / l; } } { const r = riskOf(p); if (r > 0 && Math.random() < r) { wrong(p, c, r); settleLimit(due); continue; } } par.run(p.c.root, c); emit("cast", p, c, true); settleLimit(due); } }

/** A page drawn straight onto the air (forge.js): thrown there and then. "" when it went, or why it did not. */
export function castDrawn(page) { if (!me || me.dead || held() || seated() || !way("drawn")) return "Not now."; const c = compile(page); if (c.when === "pulse" && wards.has("air")) { wards.delete("air"); emit("say", "What you drew stops."); return ""; } const p = { ref: "air", page, c, slot: "air", hold: stats.airHold, on: "the air", over: c.strain > stats.airHold, cost: Math.round(c.cost * 1.05 * landOn(c) * 10) / 10, time: Math.min(0.35, c.time * 0.4) * stats.castTime + (c.root ? c.root.gather * 0.6 : 0) }; const no = whyNot(p); if (no) return no; begin(p, "drawn"); return ""; }
/** What your cloak can do: 0 nothing, 1 drift, 2 open into wings. Upgraded far enough, cut by Vantry, or with air shut in it. */
export function sail() { const c = hero.eq.cloak; if (!c) return 0; if (c.up >= WINGS_AT || c.sail) return 2; const p = plan("s:cloak"); return p && p.c.ok && !p.over && p.c.root.vessel && p.c.root.mix.a >= 0.5 ? 2 : 1; }

/* ---------------------------------------------------------------
   One thing and then another
   --------------------------------------------------------------- */
/* Two hands, and they do one thing at a time (doing(), below). This is the whole of what may put a stop to what. Ask for something while the
 * hands are at a thing in its list, and that stops and the new one happens. Ask while they are at anything else, and it is remembered for as
 * long as REMEMBER and happens the moment it can, or is forgotten: long enough for a thumb that was early, too short to surprise anybody.
 *   wind, blow, after, late   a swing: drawn back; landing; followed through; near enough done for another
 *   shot                      a staff's swing with its spark just gone, or a circle's     loosed   a circle's own flourish, dying away
 *   cast  draw  charge        a circle open; a string back; gathering for a launch        tether   the line out, whatever else is going on
 * What each one leaves you with: a swing's breath is spent as it starts (it has already carried you a step) and is not given back. A circle, a
 * drawn string and a gathered launch are paid for when they go off, so stopped short they cost nothing. A thrown line is thrown. */
const CUTS = Object.fromEntries(Object.entries({
  jump: "wind after late charge", slide: "wind after late charge",   // the way out of anything heavy; a circle is not dropped by hopping
  swing: "loosed",                                                  // never out of the end of another blow: that end is what attack speed is, and pressing fast went round it. The press waits for it (queued)
  draw: "late loosed", charge: "late loosed",
  dash: "wind shot after late loosed draw charge",                   // out of anything but a blow already falling; a circle being said goes with you
  parry: "wind after late loosed draw",                             // up from anything not already on its way down
  cast: "wind shot after late loosed draw",                          // but a blow about to land lands first; said while gathering, it goes into the launch
  drawn: "wind blow shot after late loosed draw charge",             // drawn on the air: it cannot wait, the page is already gone
  swap: "wind blow shot after late loosed draw charge",
  body: "wind blow shot after late loosed draw",                     // in the water, up a wall, over an edge: the hands are wanted
  menu: "draw charge",                                               // a page over the world lets a string down; it does not let it go
  hush: "cast", lost: "cast",                                        // the magic will not answer, or what it was written on is gone
  held: "wind blow shot after late loosed cast draw charge tether",  // frozen, or stunned
  gone: "wind blow shot after late loosed cast draw charge tether"   // dead, sat down, or somewhere else altogether
}).map(([k, v]) => [k, v.split(" ")])), REMEMBER = 0.3;
const held = () => me.st.frozen > 0 || me.st.stun > 0, seated = () => !!(S.riding && S.riding.seat);
/** What the hands are at, in the words of the table; "" for nothing. */
function doing() { const a = me.act; if (me.cast) return "cast"; if (a) return a.flourish ? (a.t > 0.5 ? "loosed" : "shot") : a.t > 0.66 && !(a.then && a.then.length) ? "late" : a.spark || a.k === "cast" || a.k === "inward" ? (a.hit ? "shot" : "blow") : a.t < 0.34 ? "wind" : a.t <= 0.52 ? "blow" : "after"; return me.bow > 0 ? "draw" : me.lunge === LUNGE.CHARGE ? "charge" : ""; }
const way = (by) => { const d = doing(); return !d || CUTS[by].includes(d) || d === "charge" && by === "cast"; };
/* A press that comes in the last of a blow is kept until the blow is over, however slow the weapon: it is the next one, and it starts on time and no sooner. */
const queued = (b, dt) => (b > 0 && doing() === "late" ? Math.max(b, (1 - me.act.t) * me.act.time + dt * 2) : b);
const ungather = () => { me.lunge = LUNGE.IDLE; me.lungeStuck = false; me.lungeCharge = 0; me.aimNew = false; };
/* Put a stop to it, if `by` may. What was stopped, by what and when is left on me.cutBy for whoever draws the body. */
function stop(by) {
  if (me.hook && CUTS[by].includes("tether")) letgo(); if (me.cast && me.lunge === LUNGE.CHARGE && CUTS[by].includes("charge")) ungather(); /* both at once: each is stopped by what stops it */ if (me.cast && me.bow > 0 && CUTS[by].includes("draw")) { me.bow = me.steady = 0; if (by !== "dash") me.bowHeld = false; } /* nor does a circle being said keep a string back that something else has let down */ const d = doing(); if (!d || !CUTS[by].includes(d)) return false;
  if (d === "cast") { if (me.cast.ring) me.cast.ring.done(); me.cast = null; if (by !== "gone") emit("fizzle", me, ""); } else if (d === "draw") { me.bow = me.steady = 0; if (by !== "dash") me.bowHeld = false; } else if (d === "charge") ungather(); else { me.act = null; me.comboT = 0.5; me.beat = null; }
  me.cutBy = { k: d, by, at: S.time }; return true;
}
/* Nothing in the hands, nothing under the feet, nothing remembered: for the dead, and for whoever is suddenly somewhere else. A climb or a
 * line left over from the last place would carry you straight back to it. */
function rest() {
  stop("gone"); me.parryT = me.woven = null; me.parryBuf = me.turned = me.parryCd = me.gapT = me.flow = me.airN = 0; me.stepT = me.stepCd = 0; me.airStep = true; me.slipT = me.dashBuf = me.skid = 0; me.stepU = me.dodgeU = me.roll = null; me.next = null; me.nock = null; me.bowHeld = false; me.tapQ = me.shotN = me.steady = 0; me.over = null; me.buffer = me.leftBuf = me.altBuf = 0; me.comboN = 0; me.beat = null; me.brake = me.brace = 1; me.push = me.had = 0; me.aimNew = false; me.lunge = LUNGE.IDLE; me.lungeT = 0; me.lungeStuck = false; me.mantle = null; me.yank = null; me.climbing = me.sliding = me.swim = me.gliding = me.wings = false; if (me.wallSlide) { me.wallSlide = false; emit("move", "wallslideend", me); } me.stagger = 0; if (me.dead) { wards.clear(); me.fireHeld = me.aimHeld = me.hookHeld = false; }
}

/* ---------------------------------------------------------------
   The dash
   --------------------------------------------------------------- */
/* Short, bought with mana, once in the air. While it lasts nothing finds you, and if something was coming, that is a dodge: the mana comes back, the
 * moment stretches, and your next blow goes in where theirs left a gap. */
/* The button that parries is the one that gathers for a launch. Tapped, or held for less than this, it is only ever a guard; it used to begin to gather on the same press, and a quick block dug your feet in. Off the ground half of it, for there it is a hand on a wall going by. */
const GATHER = 0.42;
const DASH = { mana: 9, slip: 0.45, gap: 1.6 }; /* slip: how long nothing finds you, s: most of the way through what the dash has left, so that being early is not being hit */
function dash(dx, dz, slow, stuck, dt) {
  me.slipT = Math.max(0, (me.slipT || 0) - dt); me.gapT = Math.max(0, (me.gapT || 0) - dt); if (!(me.dashBuf > 0)) return; me.dashBuf -= dt;
  if (stuck || !slow || seated() || !canStep(me) || !(doing() === "cast" || way("dash"))) return; me.dashBuf = 0; if (me.mana < DASH.mana) { emit("say", "Not enough mana."); emit("deny"); return; }
  stop("dash"); payMana(DASH.mana); me.stepBack = Math.hypot(dx, dz) < 0.1; if (me.stepBack) { const k = me.onGround ? 1 : -1; dx = Math.sin(me.face) * k; dz = Math.cos(me.face) * k; } // with no way asked for: back a step, or on through the air
  step(me, dx, dz); me.slipT = DASH.slip; me.slipped = false; me.stepU = 0; me.dodgeU = null; me.roll = null; me.skid = 0;
}
/** Would have been hit: true if a dash has you out of it. */
function slip(from) {
  if (me && braced(from)) return true; if (!me || !(me.slipT > 0) || me.dead) return false; if (me.slipped) return true; me.slipped = true; me.dodgeU = 0; me.fig.threat = threat(me, from); me.gapT = DASH.gap; me.mana = Math.min(stats.maxMana, me.mana + DASH.mana); me.slipT = Math.max(me.slipT, 0.2);
  if (S.net.role === "solo") S.beat = Math.max(S.beat || 0, 0.42); S.lastFight = S.time; emit("dodged", me, from); if (!hero.flags.dodged) { hero.flags.dodged = 1; emit("say", "Dodged. Your next blow will find the gap it left."); } return true;
}

/* ---------------------------------------------------------------
   Blades and bows
   --------------------------------------------------------------- */
/** How much harder a blow lands for how fast you were going: Hacks' curve, ×1 at a run to ×2.5 past 24 m/s. */
export const swiftness = (v) => 1 + 1.5 * smooth(8.5, 25, v); const shots = [];
/* What a weapon is worth just now: what it is, and what is shut in it (magic/steel.js). Bare hands have what is in the gloves, or the arm. */
const inHand = () => storedIn(me, "weapon") || (hero.eq.weapon ? null : storedIn(me, "hands") || storedIn(me, "body")), honed = () => edge(rawInHand(), inHand(), hero.eq.weapon && cutOf(hero.eq.weapon)); export const steel = () => (me ? honed() : null);
function strike(list, base, mul, reach, mv) {
  mv = mv || {}; const E = honed(), W_ = worth(E); mul *= W_.harm * over_();
  const v = Math.hypot(me.vx, me.vy, me.vz), sw = swiftness(v), V = virtues(me), gap = me.gapT > 0 && list.length > 0; if (gap) me.gapT = 0; let hit = 0;
  for (const b of list) { const crit = gap || Math.random() < stats.crit + (b.st.stun > 0 || b.st.frozen > 0 ? 0.25 : 0) + (b.unaware ? 0.6 : 0); let d = base * mul * sw * stats.melee * (1 + (V.might || 0)) * (crit ? stats.critDmg : 1) * (0.92 + Math.random() * 0.16); b.unaware = false; const got = b.hurt(d, "blow", me, { crit, swift: sw, pierce: W_.pierce, way: E.way, x: b.x, y: b.y + b.h * 0.6, z: b.z }); if (b.st.frozen > 0 && d > 10) { b.st.frozen = 0; b.hurt(d * 0.6, "cold", me, { tick: true }); emit("shattered", b); } hit++; bladeMagic(me, b, 0.24 * mul, stats.in); if (V.leech) me.heal((got || d) * V.leech, null, true);
    const l = Math.hypot(b.x - me.x, b.z - me.z) || 1, k = mv.knock < 0 ? 0 : (90 + v * 16) * mul * (mv.knock || 1) * W_.knock, big = b.boss || b.lord, lift = mv.up && !big ? mv.up * Math.min(1, Math.sqrt(90 / b.mass)) : 1.1; if (!b.fixed) { const f = mv.knock < 0 ? (big ? 0 : -Math.min(9, Math.max(0, l - b.r - 0.9) * 3.2) * Math.min(1, 160 / b.mass)) : Math.min(big ? 5 : 13, k / b.mass) / 1; /* less than nothing is a pull, and as much of one as brings them within reach */ if (mv.up && b.vy < lift) b.vy = 0; b.shove ? b.shove((b.x - me.x) / l * f, lift, (b.z - me.z) / l * f) : (b.vx += (b.x - me.x) / l * f, b.vz += (b.z - me.z) / l * f, b.vy += lift); if (mv.up && !big) b.ground = false; if (mv.trip) b.stagger = Math.max(b.stagger, big ? 0.15 : mv.trip); if (E.dBlunt > 0.1 && !big) b.stagger = Math.max(b.stagger, clamp(E.dBlunt, 0.2, 0.8)); } trigger("strike", b); if (crit) S.hitstop = 0.1; }
  if (hit) { S.hitstop = Math.max(S.hitstop || 0, ({ greatsword: 0.085, spear: 0.055, daggers: 0.03 }[kindInHand()] || 0.05) * (sw > 1.5 ? 1.4 : 1)); me.combo++; emit("hitSome", hit, sw); } void reach; return hit;
}
/* One press, one blow: which one is combos.js's business and what it costs is the same whichever it is. */
const sparky = () => { const k = kindInHand(); return k === "staff" || k === "wand"; };
/* how: nothing for the next of the string, "left" for a cut with the off hand, or the name of a special (combos.js) */
function swing(how) {
  const two_ = dual(), off = how === "left" ? hero.eq.second : null, w = kindInHand() === "bow" ? WIELD.fists : !off || two_ ? wield() : cutOf(off).on(WIELD[off.k]), kind = off ? fam(off.k) : kindInHand(), style = off && !two_ ? off.k : styleInHand(), haste = 1 + stats.haste + (virtues(me).reflex || 0); if (me.stam < 4) { me.buffer = me.leftBuf = me.altBuf = 0; return; } const sp = hspeed(me), g = S.time;
  let { id, k, mv, foot } = blowOf({ alt: BLOWS[how] ? how : null, held: rested(), kind: style, air: !me.onGround, crouch: me.crouched || !!me.ch, slide: me.sliding, dashed: g - (me.steppedAt || -9) < 0.3 && !me.stepBack, sprint: sp > 6.5, wall: g - (me.kickedAt || -9) < 0.6, gap: me.gapT > 0 && !!inReach(w.reach + 3.4), n: me.comboN || 0, airN: me.airN || 0 });
  if (off && (id === "plain" || id === "last" || id === "air")) { id = id === "last" ? "plain" : id; mv = BLOWS[id]; k = "slashL"; }
  const hand = off || two_ && k === "slashL" ? "L" : two_ && !["slashR", "thrust"].includes(k) || id === "cross" ? "both" : "R", spark = !BLOWS[how] && (kind === "staff" || kind === "wand") && SPARKS.has(k);
  me.flow = flow(me.comboN, me.flow || 0); weave(); me.act = { hand, off, style, spark, w, n: 0, then: mv.then ? mv.then.slice() : null, k, t: 0, time: w.time * (mv.time || 1) * (id === "plain" ? FEET[foot].time : 1) * (1 - 0.1 * me.flow) / haste, hit: false, mv, id, y0: me.y, foot, m: 0 }; me.beat = null; me.comboN = id === "last" || id === "low" ? 0 : (me.comboN || 0) + 1; me.comboT = me.act.time + 0.65; /* from its end, so a slow weapon has room for a rest too */ { const b = (off || hero.eq.weapon) ? BASE[(off || hero.eq.weapon).k].w * 0.7 : 0; payBreath((4 + b) * (BLOWS[how] ? 1.9 : 1)); } if (BLOWS[how]) me.altCd = 0.35; trigger("swing"); emit("swing", kind); if (mv.name) emit("technique", mv.name, id);
  if (spark) return; me.mark = meant(w.reach * (mv.reach || 1) + 2.6 + (mv.go ? 1.5 : 0)); if (me.mark) { target.keep(me.mark); emit("struckAt", me.mark); } const go = mv.go || 0;
  if (id === "air" || id === "wall") { me.airN = (me.airN || 0) + 1; me.vy = Math.max(me.vy, id === "air" ? 1.4 : 0.5); } if (id === "plunge") { me.vy = Math.max(me.vy, 3.2); return; } if (id === "sweep" || FEET[foot].to) return; // set feet take a step, or none (footing)
  if (me.mark && !me.sliding) { const b = me.mark, d = Math.hypot(b.x - me.x, b.z - me.z) || 1, gap = d - b.r - w.reach * 0.62; if (gap > 0 && (me.onGround || mv.hang || go)) { const q = clamp(gap * 4.2, 1.2, Math.max(6.5, go)); me.vx += (b.x - me.x) / d * q; me.vz += (b.z - me.z) / d * q; if (!me.onGround && b.y > me.y + 0.4) me.vy = Math.max(me.vy, Math.min(4, (b.y - me.y) * 3)); } } else if (me.onGround && !me.sliding || go) { me.vx -= Math.sin(me.face) * (2 + go * 0.6); me.vz -= Math.cos(me.face) * (2 + go * 0.6); }
}
/* A blow has been let finish, and a breath waited: the next is another one (HELD). A blow cut short is no rest. */
export const resting = () => !!me && rested(); const rested = () => !me.act && me.beat != null && me.beat >= PAUSE && me.comboN > 0 && me.comboT > 0;
/* The feet under a blow (FEET, combos.js): the run braked, a step taken out of it, and the pace given back. Before the body is moved, each tick. Gives back what is left of the pace you ask for.
 * It hangs from me.act and nothing else, so whatever stops a blow lets go of the feet with it. */
function footing(yaw, mag, dt) {
  const a = me.act, F = a && FEET[a.foot], sp = hspeed(me); me.brace = 1; me.push = 0; if (mag < 0.1) me.had = 0; else if (!F) me.had = Math.max(sp, (me.had || 0) - 4 * dt); if (!F) me.brake = Math.min(1, (me.brake == null ? 1 : me.brake) + dt / 0.3);
  if (!me.onGround || me.sliding || me.stepT > 0 || me.lunge !== LUNGE.IDLE) return 1; if (!F) return me.brake; const u = a.t, u1 = u + dt / a.time; if (u < F.on) { me.brace = Math.min(1, 1 + stats.haste); /* a slower blow has further to carry it, and arrives with as much */ return (me.brake = 1); }
  if (u < F.free) me.brace = F.grip; me.brake = lerp(F.brake, 1, smooth(F.free, 1.15, u));
  if (F.to && u1 > F.from && u < F.to) {
    if (!a.led) { // how far, and which way: up to whoever it is meant for and no further; or where it is aimed, leaning the way you push; and pulling away from it holds you where you are
      a.led = true; const b = me.mark && !me.mark.dead ? me.mark : null, w = wield(), aim = b ? Math.atan2(-(b.x - me.x), -(b.z - me.z)) : Math.hypot(S.aim.x - me.x, S.aim.z - me.z) > 0.4 ? Math.atan2(-(S.aim.x - me.x), -(S.aim.z - me.z)) : me.face, off = mag > 0.1 ? wrapA(yaw - aim) : 0, m = F.step * (STRIDE[rawInHand()] || 1); let y = aim;
      if (b) a.m = clamp(Math.hypot(b.x - me.x, b.z - me.z) - b.r - w.reach * 0.62, 0, Math.max(0.9, m * 1.25)); else { a.m = m * (mag > 0.1 ? 1 : 0.75); y += clamp(off, -1, 1) * 0.6; } if (Math.abs(off) > 2) { a.m *= 0.3; y = aim; } a.X = -Math.sin(y); a.Z = -Math.cos(y);
    }
    const s = (q) => 0.5 - 0.5 * Math.cos(Math.PI * clamp((q - F.from) / (F.to - F.from), 0, 1)); me.push = a.m * (s(u1) - s(u)) / dt; me.pushX = a.X; me.pushZ = a.Z;
  }
  return Math.max(0.001, me.brake); // nothing at all is what movement.js calls not having been told
}
/* A jump or a slide out of a blow leaves with the run the blow had taken, if you are still asking for it: braked feet are for striking from and not for being caught by. */
function rebound(yaw, mag, top) { if (!(me.brake < 1) || mag < 0.3 || !me.onGround || me.sliding || me.stepT > 0) return; const v = Math.min(me.had || 0, top) * 0.95; if (v > hspeed(me)) { me.vx = -Math.sin(yaw) * v; me.vz = -Math.cos(yaw) * v; } me.brake = 1; }
/* What a circle has just left on your hands goes on the next blow. */
function weave() { const w = me.woven; me.woven = null; if (!w || S.time - w.t > 0.8 || !hero.eq.weapon) return; infuse(me, w.mix, w.q, 5, "weapon"); emit("technique", "Woven", "woven"); }
/* Some of what is in the steel leaves with the blow: what is hard breaks out of the ground, anything else goes on as an edge of itself. */
const bare = () => (sparkPlan = sparkPlan || compile({ marks: [{ k: "ring", x: 0, y: 0, r: 0.3, q: 1 }, { k: "sign", id: "throw", x: 0, y: -0.22, s: 0.05 }] }).root);
function pour(share, down) {
  const v = storedIn(me, "weapon"); if (!v || v.q < 3) return; const q = v.q * share, s = substance(v.mix), dir = aimFlat(); v.q -= q;
  if (down || s.rigid > 0.35 || s.gravity > 0.3) { const r = down ? 0.2 : 1.7; par.blast(me.x + dir[0] * r, me.y + 0.35, me.z + dir[2] * r, 1.8 + Math.cbrt(q) * 0.7, s, q, { by: me, out: stats.out, m: 8 * s.dens }); }
  else { const c = context({ slot: "air", c: { lean: 0 }, page: { marks: [] } }, [me.x + dir[0] * 0.8, me.y + 1.05, me.z + dir[2] * 0.8]); Object.assign(c, { dx: dir[0], dy: dir[1] * 0.6, dz: dir[2] }); par.run(Object.assign({}, bare(), { mix: v.mix, bare: false, sub: null, Q: q, total: q, form: "edge", sharp: 0.7, size: 0.32, mass: Math.max(0.2, q * s.dens), speed: 25, seek: 0, life: 0.55 }), c); }
}

/* ---------------------------------------------------------------
   Turning a blow
   --------------------------------------------------------------- */
/* Pressed as it arrives. The first tenth of a second of it is perfect. What becomes of the two weapons, or of what was thrown, is weighed in steel.js:
 * how hard each was struck, how sharp, how heavy, and what is shut in it. Knives do not stop a bear, unless they are exactly on time. */
const EASY = PHONE ? 1.35 : 1 /* glass has no travel to feel, and the picture is a little late */, PARRY = { open: 0.2 * EASY, perfect: 0.1 * EASY, over: 0.42, rest: 0.3, breath: 3 };
const guarding = () => me.parryT != null && me.parryT <= PARRY.open + (holdsA("shield") ? 0.06 : dual() ? 0.03 : 0), braced = (by) => S.time - (me.bracedAt == null ? -9 : me.bracedAt) < 0.05 && (!by || me.bracedBy === by);
function parry(dt, stuck, sat) {
  me.parryCd = Math.max(0, (me.parryCd || 0) - dt); me.turned = Math.max(0, (me.turned || 0) - dt / 0.35); if (me.parryT != null) { me.parryT += dt; if (me.parryT > PARRY.over || me.act || me.cast) me.parryT = null; }
  if (!(me.parryBuf > 0)) return; me.parryBuf -= dt; if (stuck || sat || me.parryT != null || me.parryCd > 0 || me.swim || me.climbing || me.mantle || me.cast || me.lunge === LUNGE.DASH || !way("parry")) return;
  me.parryBuf = 0; stop("parry"); me.parryT = 0; me.parryCd = PARRY.over + PARRY.rest; payBreath(PARRY.breath); emit("move", "parry", me); const b = meant(4); if (b) me.face = Math.atan2(-(b.x - me.x), -(b.z - me.z)); me.fig.threat = threat(me, b); // what is coming decides which guard it is (guard.js)
}
const mine = (mul) => ({ power: (hero.eq.weapon ? damageOf(hero.eq.weapon) : 7) * stats.melee * (mul || 1) * (1 + Math.min(0.6, hspeed(me) * 0.03)), e: honed(), v: inHand() });
/* The two bodies of magic settle it between them. win: 1 yours, 0 neither, -1 theirs. */
function settle(M, T, from, win, x, y, z, between) {
  const a = M.v, b = T.v; if (a && b) {
    if (between === "same") { const [up, down] = a.q >= b.q ? [a, b] : [b, a], q = down.q * 0.4; up.q += q; down.q -= q; } else if (between === "against") { const q = Math.min(a.q, b.q) * 0.6; a.q -= q; b.q -= q; }
    else { const c = third(a, b); a.q *= 0.75; b.q *= 0.75; if (c.q > 1) par.blast(x, y, z, 1.5 + Math.cbrt(c.q) * 0.3, c.s, c.q, { by: win < 0 ? from : me, out: win < 0 ? 0.5 : stats.out * 0.7, m: 2, mercy: win >= 0 }); }
  } else if (a && win > 0 && from.st) { bladeMagic(me, from, 0.5, stats.in); }
}
function clash(how, r) { me.parryT = null; me.parryCd = 0; me.turned = 1; me.bracedAt = S.time; me.mana = Math.min(stats.maxMana, me.mana + (how.perfect ? 6 : 0)); S.lastFight = S.time; S.hitstop = Math.max(S.hitstop || 0, how.perfect ? 0.1 : 0.06); if (how.perfect && S.net.role === "solo") S.beat = Math.max(S.beat || 0, 0.3); if (how.perfect || r >= 1.3) me.gapT = 1.6; me.buffer = 0; }
/** A blow on its way to you. Gives back what is left of it. */
function fend(v, from, info) {
  if (braced(from)) return 0; if (!me || me.dead || !guarding() || facing(from) < 0.1) return v; const move = from.move && from.move[0], kind = from.arm && from.arm !== "bow" ? from.arm : move === "bite" || move === "leap" || move === "dive" ? "bite" : move === "claw" ? "claw" : from.arm ? "fists" : "slam", tv = from.st ? storedIn(from, "weapon") : null;
  const M = mine(), T = { power: v, e: edge(kind, tv), v: tv }, armed = !!(from.arm && from.fig && from.fig.hold && from.fig.hold.R && from.arm !== "bow"), big = from.boss || from.lord, how = meet(M, T, armed ? 0.9 : kind === "slam" ? 1.3 : 0.45, me.parryT <= PARRY.perfect), x = (me.x + from.x) / 2, z = (me.z + from.z) / 2, y = me.y + 1.15 * (me.fig.scale || 1);
  me.bracedBy = from; const l = Math.hypot(from.x - me.x, from.z - me.z) || 1, dx = (from.x - me.x) / l, dz = (from.z - me.z) / l, tell = { how: how.how, perfect: how.perfect, between: how.between, x, y, z, M: M.e, T: T.e, dx, dz }; if (!armed && how.how === "cut" && big) how.how = tell.how = "knock";
  if (how.how === "break") { me.parryT = null; me.turned = 1; me.stagger = Math.max(me.stagger, 0.6); settle(M, T, from, -1, x, y, z, how.between); emit("parried", me, from, tell); return v * clamp(1 - how.r * 0.75, 0.25, 1); }
  settle(M, T, from, how.how === "hold" ? 0 : 1, x, y, z, how.between); clash(how, how.r); const f = how.how === "hold" ? 2.5 : 4 + M.e.blunt * 6;
  if (from.vx != null && !from.fixed) { const k = Math.min(1.3, 90 / (from.mass || 70)) * (big ? 0.4 : 1) * f; from.vx = dx * k; from.vz = dz * k; } if (how.how === "hold") { me.vx -= dx * 2.6; me.vz -= dz * 2.6; }
  if (from.kind === "foe") { from.rest = Math.max(from.rest || 0, 0.9); if (!big) from.stagger = Math.max(from.stagger, how.how === "hold" ? 0.62 : 1); else { from.poise = (from.poise || 0) + (how.perfect ? 1.5 : 1) * (how.how === "hold" ? 0.7 : 1); if (from.poise >= 3) { from.poise = 0; from.st.stun = Math.max(from.st.stun, 1.4); from.stagger = 0.4; emit("technique", "Opened", "opened"); } } }
  if (how.how === "cut" && !armed) from.hurt(M.power * 0.7, "blow", me, { crit: how.perfect, pierce: 0.4, way: "keen", x, y, z }); else if (how.how !== "hold" && armed && !big && !from.mine) { const m = from.fig.hold.R; m.updateWorldMatrix(true, false); tell.mesh = m; tell.at = m.matrixWorld.clone(); emit("disarmed", from, tell); }
  emit("parried", me, from, tell); return 0;
}
/** An arrow at arm's length: true if it did not get there. A swing will do it too, without the thanks. */
function fendShot(a) {
  const g = guarding(), s = !g && me.act && me.act.t > 0.26 && me.act.t < 0.62 && me.act.k !== "cast" && me.act.k !== "inward" && kindInHand() !== "bow"; if (me.dead || !(g || s) || facing({ x: a.x - a.vx, z: a.z - a.vz }) < 0.15) return false;
  const M = mine(s ? 0.8 : 1), T = { power: a.dmg * 0.6, e: edge("arrow", a.magic), v: a.magic || null }, how = meet(M, T, 0.3, g && me.parryT <= PARRY.perfect), l = Math.hypot(a.vx, a.vy, a.vz) || 1, tell = { how: how.how, perfect: how.perfect, between: how.between, x: a.x, y: a.y, z: a.z, M: M.e, T: T.e, dx: -a.vx / l, dz: -a.vz / l, shot: true }; if (how.how === "break") { a.dmg *= 0.6; return false; }
  if (g) clash(how, how.r); const by = a.by; if (how.perfect && by && !by.dead && by.x != null) { // sent home, with whatever is in your steel shut in it
    const dx = by.x - a.x, dy = by.y + (by.h || 1.8) * 0.6 - a.y, dz = by.z - a.z, d = Math.hypot(dx, dy, dz) || 1, sp = l * 1.1, w = M.v; a.vx = dx / d * sp; a.vz = dz / d * sp; a.vy = dy / d * sp + d / sp * 4.75; a.by = me; a.dmg *= 1.5; a.life = 4; if (w && w.q > 1) { const q = w.q * 0.25; w.q -= q; a.magic = { mix: a.magic ? blend(a.magic.mix, a.magic.q, w.mix, q) : w.mix, q: q + (a.magic ? a.magic.q : 0), mult: stats.in }; } tell.how = "back";
  } else if (how.how === "cut") { a.life = 0; } else { a.vx = -a.vx * 0.15 + (Math.random() - 0.5) * 9; a.vz = -a.vz * 0.15 + (Math.random() - 0.5) * 9; a.vy = 5 + Math.random() * 4; a.by = me; a.dmg = 0; a.dud = true; a.life = 1.6; }
  emit("parried", me, by, tell); return true;
}
/** Somebody's spell, thrown, at arm's length (parcels.js asks). True: it is not to touch you. */
function fendSpell(p) {
  if (!me || me.dead || !guarding() || p.hold || p.trail || p.brushes || p.form === "mist" || p.form === "dome" || facing({ x: me.x - p.vx, z: me.z - p.vz }) < 0.1) return false;
  const v = inHand(), s = p.s, hard = s.rigid > 0.35, perfect = me.parryT <= PARRY.perfect, M = mine(), t = v && substance(v.mix), B = { sharp: p.N.sharp || 0.2, blunt: s.rigid, q: p.q, s }; // steel has a say in what is hard; in what is not, only what is in it does
  const how = meet({ power: M.power * (hard ? 0.9 : 0.22), e: M.e }, { power: p.m * Math.hypot(p.vx, p.vy, p.vz) * 0.02 * (hard ? 1 : 0.3), e: B }, 0.6, perfect && (hard || !!t)), tell = { how: how.how, perfect, between: how.between, x: p.x, y: p.y, z: p.z, M: M.e, T: B, dx: -p.dx, dz: -p.dz, shot: true };
  if (how.how === "break" || (!t && !hard)) { const k = perfect ? 0.6 : 0.35; p.q *= 1 - k; p.m *= 1 - k; tell.how = "break"; me.parryT = null; me.turned = 1; emit("parried", me, p.by, tell); return false; }
  clash(how, how.r); const from = p.by; if (t && how.between === "same") { v.q += p.q * 0.5; v.t = Math.min(v.full + 12, v.t + 5); p.state = "gone"; emit("cut", me, p, "drunk"); }
  else if (t && how.between === "against") { v.q -= Math.min(v.q * 0.5, p.q * 0.4); p.state = "gone"; emit("cut", me, p, "quenched"); }
  else if (how.how === "cut" && !perfect) { p.state = "gone"; emit("cut", me, p, "broken"); }
  else if (how.how === "hold" && !perfect) { p.state = "gone"; emit("cut", me, p, "broken"); }
  else { const w = t ? v.q * 0.3 : 0, at = from && !from.dead && from.x != null ? [from.x - p.x, from.y + (from.h || 1.8) * 0.55 - p.y, from.z - p.z] : [S.aim.x - p.x, S.aim.y - p.y, S.aim.z - p.z], l = Math.hypot(...at) || 1, sp = Math.max(20, Math.hypot(p.vx, p.vy, p.vz) * 1.15); if (t) { p.mix = blend(p.mix, p.q, v.mix, w); p.s = substance(p.mix); p.q += w; v.q -= w; p.m = Math.max(0.2, p.q * p.s.dens); }
    p.vx = at[0] / l * sp; p.vy = at[1] / l * sp; p.vz = at[2] / l * sp; p.dx = at[0] / l; p.dy = at[1] / l; p.dz = at[2] / l; p.by = me; p.team = me.team; p.out = Math.max(p.out, stats.out); p.age = 0.1; p.hits.clear(); p.x += p.dx * 0.7; p.z += p.dz * 0.7; tell.how = "back"; emit("cut", me, p, "turned"); }
  emit("parried", me, from, tell); return true;
}
let sparkPlan = null; const BOLT = { ok: true };
/* An arrow, or several, on the way. o: { dmg, v: times the bow's own; aim: 0..1, how much of the drop is allowed for; n, fan, at, and what archery.js gives a shot besides }. What is in the bow goes with each, and what is on the string with the first. */
function send(k, o) {
  const it = hero.eq.weapon, w = wield(), from = origin(), a = S.aim, n = o.n || 1, st = storedIn(me, "weapon"), v = (w.speed || 60) * o.v; let dx = a.x - from[0], dy = a.y - from[1], dz = a.z - from[2]; if (o.down) { dx = -Math.sin(me.face) * 0.12; dz = -Math.cos(me.face) * 0.12; dy = -1; } const l = Math.hypot(dx, dy, dz) || 1, load = me.nock; me.nock = null; dx /= l; dy /= l; dz /= l;
  const fast = o.swift ? swiftness(hspeed(me)) : 1, drop = o.down ? 0 : Math.min(3, l * 0.05) + (Math.min(26, l / v * 4.75) - Math.min(3, l * 0.05)) * (o.aim || 0);
  for (let i = 0; i < n; i++) { const t = n > 1 ? (i / (n - 1) - 0.5) * o.fan : 0, c = Math.cos(t), s = Math.sin(t); shots.push({ x: from[0], y: from[1], z: from[2], x0: from[0], z0: from[2], vx: (dx * c - dz * s) * v, vy: dy * v + drop, vz: (dx * s + dz * c) * v, by: me, dmg: damageOf(it) * stats.bow * o.dmg * fast, full: k > 0.97, mv: o, load: load && i === (n >> 1) ? load : null, pierce: o.pierce || 0, magic: st ? { mix: st.mix, q: st.q * 0.3 / Math.sqrt(n), mult: stats.in } : null, life: 6, mesh: null }); }
  if (st) st.q *= 1 - 0.3 / 8; /* an arrow is a blow too */ payBreath(o.time ? 3 : 6); /* paid for as it goes, so one stopped short costs nothing */ emit("loosed", k, null, { n, fan: o.fan || 0, v, down: !!o.down }); trigger("swing");
}
/* Let go from the full, or from short of it. */
function loose(k) { const true_ = k >= 1 && S.time - (me.fullAt || -9) < bows.TRUE, o = bows.drawn(k, me.steady || 0, true_); if (true_) { o.crit = true; emit("technique", "True", "true"); } send(k, o); me.steady = 0; me.recoil = 1; }
/* A tap: which one is archery.js's business. */
function quick() {
  if (me.stam < 3) return; const g = S.time, id = bows.choose({ air: !me.onGround, crouch: me.crouched || !!me.ch, slide: me.sliding, dashed: g - (me.steppedAt || -9) < 0.3 && !me.stepBack, sprint: Math.max(me.bowV || 0, hspeed(me)) > 6.5, wall: g - (me.kickedAt || -9) < 0.6, gap: me.gapT > 0, n: me.shotN || 0, beat: g - (me.shotAt || -9), airN: me.airN || 0 }), mv = bows.SHOTS[id];
  if (id === "answer") me.gapT = 0; me.act = { k: mv.k, t: 0, time: mv.time / (1 + stats.haste), hit: false, mv, id, shot: true, foot: mv.foot, y0: me.y }; me.shotN = bows.ends(id) ? 0 : (me.shotN || 0) + 1; me.shotAt = g + mv.time / (1 + stats.haste); if (!me.onGround) me.airN = (me.airN || 0) + 1; if (mv.name) emit("technique", mv.name, id);
}
/* Drawing, and not only tapping: a tap at a run is let go at a run. */
const aiming = () => me.bow > 0 && me.bowT >= bows.TAP;
/** The bow, once a tick, whatever the mouth is doing. */
function archer(fire, press, can, slow, w, dt) {
  if (press) { me.bowHeld = true; me.bowT = 0; me.tapQ = 0; me.bowV = hspeed(me); } me.tapQ = Math.max(0, (me.tapQ || 0) - dt); if (me.nock && S.time > me.nock.till) { me.nock = null; emit("fizzle", me, "It has gone cold on the string."); } if (S.time - (me.shotAt || -9) > 1.1) me.shotN = 0;
  if (fire && me.bowHeld) { me.bowT += dt; if (me.stam > 3 && (me.bow > 0 || can && slow && !me.act)) { const was = me.bow; if (slow) me.bow = Math.min(1, me.bow + dt / (w.draw / (1 + stats.haste))); if (me.bow >= 1 && was < 1) { me.fullAt = S.time; emit("drawn", me); } const still = me.onGround && hspeed(me) < 2.2; me.steady = clamp((me.steady || 0) + (me.bow >= 1 && still ? dt / bows.STEADY * (me.crouched ? 1.5 : 1) : -dt * 3), 0, 1); } }
  else if (me.bowHeld) { me.bowHeld = false; const k = me.bow; me.bow = 0; if (me.bowT >= bows.TAP && k > 0.2) { loose(k); me.after = 0.3; me.shotN = 0; } else { me.tapQ = REMEMBER; me.after = 0.25; } }
  me.tapQ = queued(me.tapQ, dt); if (me.tapQ > 0 && can && slow && !me.cast && (!me.act || way("swing"))) { me.tapQ = 0; if (me.act) stop("swing"); quick(); }
  const a = me.act; if (a && a.shot && !a.hit && a.t > 0.4) { a.hit = true; const m = a.mv, q = m.kick; send(0.6, m); me.after = 0.35; if (q) { me.vx -= Math.sin(me.face) * q[0]; me.vz -= Math.cos(me.face) * q[0]; if (!me.onGround) me.vy = Math.max(me.vy, q[1]); } }
}
/* A circle finished with the string back is not let go of: it goes on the arrow, and waits there a while. What it costs, and what may go wrong, is the same. */
const rides = (p) => { const N = p.c.root; return !!N && !N.vessel && !N.release && !N.absorb && !p.c.when; };
function nock(p, cost) { const due = owes(cost), c = context(p); payMana(cost, mixOf(p.c)); const r = riskOf(p); if (r > 0 && Math.random() < r) wrong(p, c, r); else { telling(p, c); me.nock = { p, out: c.out, in: c.in, col: substance(p.c.root.mix), till: S.time + 9 }; emit("technique", "On the string", "nocked"); emit("nocked", me, p); } me.lastCast = S.time; settleLimit(due); }
/* Straight down, with all of you behind it: the ground jumps, and so does whoever is on it. */
function stooped(a) { emit("shake", 0.16); for (const b of S.bodies) { if (b === me || b.dead || b.ghost || b.fixed || b.team === me.team || b.neutral || Math.hypot(b.x - a.x, b.z - a.z) > 2.6 + b.r || Math.abs(b.y - a.y) > 1.6) continue; b.hurt(a.dmg * 0.5, "arrow", me, { x: b.x, y: b.y + 0.3, z: b.z }); if (!b.boss && !b.lord) { b.vy = Math.max(b.vy, a.mv.up * Math.min(1, Math.sqrt(90 / b.mass))); b.ground = false; } } }
/* It goes off where the arrow is, facing the way the arrow was going, from just short of whatever it hit. */
function arrive(a, who) { const { p, out } = a.load, l = Math.hypot(a.vx, a.vy, a.vz) || 1, d = [a.vx / l, a.vy / l, a.vz / l], c = Object.assign(context(p, [a.x - d[0] * 0.5, a.y - d[1] * 0.5, a.z - d[2] * 0.5]), { dx: d[0], dy: d[1], dz: d[2], tx: a.x, ty: a.y, tz: a.z, target: who || null, out, in: a.load.in, fixed: true }); a.load = null; par.run(p.c.root, c); emit("cast", p, c, true); }
/** An arrow from anybody. s: { x,y,z,vx,vy,vz, by, dmg, magic } */
export const shoot = (s) => { shots.push(Object.assign({ life: 5, mesh: null }, s)); }; let arrowGeo = null, arrowMat = null;
const quiver = () => { arrowGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.8, 5); arrowGeo.rotateX(Math.PI / 2); arrowMat = new THREE.MeshBasicMaterial({ color: 0xe8dcc0, fog: false }); };
function arrows(dt) {
  for (let i = shots.length - 1; i >= 0; i--) { const a = shots[i]; a.life -= dt; if (!a.mesh) { if (!arrowGeo) quiver(); a.mesh = new THREE.Mesh(arrowGeo, arrowMat); scene.add(a.mesh); } if (a.stuck) { if (a.on) { if (a.on.dead || a.on.ghost) a.life = 0; a.mesh.position.set(a.on.x + a.ox, a.on.y + a.oy, a.on.z + a.oz); } if (a.life <= 0) { scene.remove(a.mesh); shots.splice(i, 1); } continue; }
    a.vy -= 9.5 * dt; const nx = a.x + a.vx * dt, ny = a.y + a.vy * dt, nz = a.z + a.vz * dt; W.trace(a.x, a.y, a.z, nx, ny, nz, 0.02, 0.02, 0.02, TR); let end = TR.fraction, who = null; const L = Math.hypot(nx - a.x, ny - a.y, nz - a.z);
    for (const b of S.bodies) { if (a.dud || b.dead || b.ghost || b === a.by || a.past && a.past.has(b) || (b.team === a.by.team && b.kind !== "thing")) continue; const t = clamp(((b.x - a.x) * (nx - a.x) + (b.z - a.z) * (nz - a.z) + (b.y + b.h * 0.6 - a.y) * (ny - a.y)) / (L * L), 0, 1), x = a.x + (nx - a.x) * t, y = a.y + (ny - a.y) * t, z = a.z + (nz - a.z) * t; if (Math.hypot(x - b.x, z - b.z) < b.r + 0.12 && y > b.y - 0.1 && y < b.y + b.h + 0.1 && t <= end) { end = t; who = b; a.head = y > b.y + b.h * 0.8; } }
    a.x += (nx - a.x) * end; a.y += (ny - a.y) * end; a.z += (nz - a.z) * end; a.mesh.position.set(a.x, a.y, a.z); a.mesh.lookAt(a.x + a.vx, a.y + a.vy, a.z + a.vz); if (a.load) puff(a.load.col, a.x, a.y, a.z, 0.09, 0.5, 2); if (a.magic && Math.random() < 0.7) puff(substance(a.magic.mix), a.x, a.y, a.z, 0.05, 0.3, 1);
    if (who === me && fendShot(a)) { if (a.life <= 0) { scene.remove(a.mesh); shots.splice(i, 1); } continue; }
    if (who) { const mine = a.by === me, crit = mine && (a.head || a.mv && a.mv.crit || Math.random() < stats.crit || who.unaware), mv = a.mv || {}, long = a.x0 == null ? 1 : bows.far(Math.hypot(a.x - a.x0, a.z - a.z0)); who.unaware = false; if (mine && long > 1.2) emit("technique", "Long shot", "long"); who.hurt(a.dmg * long * (crit ? stats.critDmg : 1), "arrow", a.by, { crit, x: a.x, y: a.y, z: a.z, full: !!a.full, quick: !!(a.mv && a.mv.time), load: !!a.load }); if (!who.fixed && who.kind !== "player") { const big = who.boss || who.lord, kn = mv.knock || 1; who.vx += a.vx * 0.05 * 70 / who.mass * kn; who.vz += a.vz * 0.05 * 70 / who.mass * kn; if (mv.up && !big) { who.vy = Math.max(who.vy, mv.up * Math.min(1, Math.sqrt(90 / who.mass))); who.ground = false; } if (mv.trip) who.stagger = Math.max(who.stagger, big ? 0.15 : mv.trip); if (mv.pin && who.st) who.st.root = Math.max(who.st.root, big ? 0.3 : mv.pin); } if (a.magic) { const s = substance(a.magic.mix); par.blast(a.x, a.y, a.z, 0.9, s, a.magic.q, { by: a.by, out: a.magic.mult, m: 0.1 }); } if (mine) { trigger("strike", who); emit("hitSome", 1, 1); } if (a.load) arrive(a, who); if (a.pierce > 0 && !who.fixed) { a.pierce--; a.dmg *= 0.75; (a.past = a.past || new Set()).add(who); if (a.life > 0) continue; } a.stuck = true; a.on = who; a.ox = a.x - who.x; a.oy = a.y - who.y; a.oz = a.z - who.z; a.life = 3; } else if (end < 1) { a.stuck = true; a.life = 12; emit("thunk", a.x, a.y, a.z, TR.brush && TR.brush.kind); if (a.mv && a.mv.down) stooped(a); if (a.load) arrive(a, null); if (a.magic) par.blast(a.x, a.y, a.z, 1, substance(a.magic.mix), a.magic.q, { by: a.by, out: a.magic.mult, m: 0.1 }); } if (a.life <= 0) { scene.remove(a.mesh); shots.splice(i, 1); } }
}
void BOLT;

/* ---------------------------------------------------------------
   A tick of being you
   --------------------------------------------------------------- */
const env = { rain: 0, inWater: false };
/** cmd: { fwd, side, buttons, cast (bar index or null), swap, potion } from input.js, already facing where you look. */
/* What you see is between the last two ticks: where you were at the start of the last one is kept here, and place() draws the line. A step up a stair is not a slide up a slope: it is put aside in
 * GO.lift and let out over a tenth of a second, and nothing else is softened, so nothing else can fall behind. */
const GO = { x: 0, y: 0, z: 0, ex: NaN, ey: 0, ez: 0, lift: 0 };
export function tick(cmd, dt) {
  if (!me || !hero) return; follow(); GO.x = me.x; GO.y = me.y; GO.z = me.z; const g0 = me.onGround, a0 = me.vy * dt; body(cmd, dt); if (!me) return; GO.ex = me.x; GO.ey = me.y; GO.ez = me.z;
  if (me.onGround && !me.swim && !me.mantle && !me.climbing && !me.dead) { const dy = me.y - GO.y, run = me.gny > 0.3 ? -(me.vx * me.gnx + me.vz * me.gnz) / me.gny * dt : 0, lo = Math.min(run, me.vy * dt, g0 ? run : a0), hi = Math.max(run, me.vy * dt, g0 ? run : a0), odd = dy > hi ? dy - hi : dy < lo ? dy - lo : 0; if (Math.abs(odd) > 0.03 && Math.abs(odd) < 0.7) { GO.y += odd; GO.lift = clamp(GO.lift - odd, -0.6, 0.6); } }
}
/* Moved since then by something that is not you (a train, a lift, a waystone): both ends of the line go with it. */
function follow() { if (GO.ex !== GO.ex) { GO.x = GO.ex = me.x; GO.y = GO.ey = me.y; GO.z = GO.ez = me.z; } const dx = me.x - GO.ex, dy = me.y - GO.ey, dz = me.z - GO.ez; if (dx || dy || dz) { GO.x += dx; GO.y += dy; GO.z += dz; GO.ex = me.x; GO.ey = me.y; GO.ez = me.z; if (dx * dx + dy * dy + dz * dz > 0.36) GO.lift = 0; } }
/** Carried: what you are stood on, or hanging from, has moved, and you with it. m: where a point of it was to where that point is now; turn: how much it turned about, and whether you look round with it.
 *  Where you are and where you are seen to be go together. A train used to move the first after the second had been said for that picture, so you were drawn as far behind it as it had gone since the last one:
 *  a hand's breadth at sixty pictures a second, never the same twice, and what that looks like is shaking. */
const CV = new THREE.Vector3(); export function carried(m, turn, look) {
  const go = (p) => { CV.set(p.x, p.y, p.z).applyMatrix4(m); const x = CV.x - p.x, y = CV.y - p.y, z = CV.z - p.z; p.x = CV.x; p.y = CV.y; p.z = CV.z; return [x, y, z]; }; follow(); const was = { x: GO.x, y: GO.y, z: GO.z }, d = go(me); let up = 0; go(was); GO.x = was.x; GO.y = was.y; GO.z = was.z; GO.ex = me.x; GO.ey = me.y; GO.ez = me.z; if (me.at) { go(me.at); me.dy = me.at.y; }
  /* A floor that has tipped has a corner in the square you stand on, or has left it: the feet are put back on it here, or they are thrown out of it by a hand's breadth and come down again over the next five pictures. */
  if (me.onGround && me.gny > 0.3) { const e = m.elements, rest = (x, y, z) => (Math.abs(x) + Math.abs(z)) * PM.halfWidth / Math.max(0.3, y), nx = e[0] * me.gnx + e[4] * me.gny + e[8] * me.gnz, ny = e[1] * me.gnx + e[5] * me.gny + e[9] * me.gnz, nz = e[2] * me.gnx + e[6] * me.gny + e[10] * me.gnz; up = rest(nx, ny, nz) - rest(me.gnx, me.gny, me.gnz); me.gnx = nx; me.gny = ny; me.gnz = nz; me.y += up; GO.y += up; GO.ey = me.y; if (me.at) me.dy = me.at.y += up; }
  if (me.fig && me.fig.flesh) carryHolds(me.fig.flesh.grip, m); /* and what the hands have hold of */
  if (turn) { const c = Math.cos(turn), s = Math.sin(turn), vx = me.vx; me.vx = vx * c + me.vz * s; me.vz = me.vz * c - vx * s; me.face += turn; me.yaw += turn;
    if (me.climbing) me.climbYaw += turn;
    if (me.mantle) {
      const m = me.mantle, fx = m.fx;
      m.fx = fx * c + m.fz * s;
      m.fz = m.fz * c - fx * s;
    }
    if (look) { S.view.yaw += turn; me.look += turn; } } if (S.carryCam) S.carryCam(...d); return d;
}
/** Where you are seen to be, this picture: said once, before the camera looks and before the body is drawn, so that the two cannot disagree. */
export function place(dt, frac) { if (!me) return; follow(); const at = me.at || (me.at = { x: 0, y: 0, z: 0 }); GO.lift = Math.abs(GO.lift) < 1e-4 ? 0 : GO.lift * Math.exp(-dt * (me.onGround ? 18 : 60)); at.x = lerp(GO.x, me.x, frac); at.y = lerp(GO.y, me.y, frac) + GO.lift; at.z = lerp(GO.z, me.z, frac); me.dy = at.y; }
function body(cmd, dt) {
  const st = me.st; env.rain = S.weather.rain; env.air = W.clime ? W.clime(me.x, me.z) : 18; env.inWater = me.y < -0.6 && height(me.x, me.z) < -0.4; ley.update(dt, me.x, me.z); me.slick = me.onGround && slickAt(me.x, me.y, me.z); suffer(me, dt, env); if (me.dead) { me.deadT += dt; me.vx *= 0.9; me.vz *= 0.9; W.trace(me.x, me.y + 0.5, me.z, me.x, me.y + 0.5 - 6 * dt, me.z, 0.3, 0.5, 0.3, TR); me.y = TR.y - 0.5; return; }
  const V = virtues(me), slow = pace(me), w = wield(), k = kindInHand(), btn = cmd.buttons | 0; let speedMul = stats.speed * (1 + (V.haste || 0)) * slow * (me.cast ? 0.62 : 1) * (aiming() ? 0.6 : 1); if (me.stam <= 0) me.blown = true; else if (me.stam > stats.maxStam * 0.22) me.blown = false; /* out of breath you run on, a little slower and all the same, until you let up and some of it is back. It used to be asked afresh each tick: none, so no sprint; a thimbleful, so sprint; and you shuddered along at ten changes of pace a second */ if (me.blown) speedMul *= 0.94; speedMul *= 1 - 0.32 * Math.min(1, me.wade || 0); me.jumpScale = (1 + (V.leap || 0) * 0.55) * (slow ? 1 : 0); me.gravityScale = st.light > 0 ? 0.28 : 1 - (V.feather || 0) * 0.7;
  // go and look are two directions (movement.js): turn the body to where it is going, and say so
  let yaw = S.view.yaw, fwd = cmd.fwd, side = cmd.side; const mag = Math.min(1, Math.hypot(fwd, side)); if (me.hook !== HOOK.ON && mag > 0.05) { yaw = S.view.yaw + Math.atan2(-side, fwd); fwd = mag; side = 0; }
  // whatever has hold of you first, then what you have asked for: every press is noticed here, and used where it can be
  const stuck = held(), sat = seated(), wet = me.swim || me.climbing || me.mantle; if (stuck) stop("held"); if (sat) stop("gone"); if (S.ui || cmd.drop) { stop("menu"); me.buffer = me.leftBuf = me.altBuf = 0; me.next = null; me.aimNew = false; me.bowHeld = false; me.tapQ = 0; } if (wet) stop("body"); if (me.cast && me.act) me.act = null; /* somebody else's idea */
  { const j = !!(btn & B.JUMP), c = !!(btn & B.CROUCH); if (j && !me.jh) { stop("jump"); me.aimNew = false; /* nor one not begun */ } else if (c && !me.ch) stop("slide"); if (slow && (j && !me.jh || c && !me.ch)) rebound(yaw, mag, (btn & B.SPRINT ? PM.sprint : PM.run) * speedMul); me.jh = j; me.ch = c; }
  const fire = !!(btn & B.FIRE) && !sat, press = fire && !me.fireHeld, aim = !!(btn & B.LUNGE) && !sat; me.fireHeld = fire; if (press) me.buffer = REMEMBER; else me.buffer -= dt; me.leftBuf = Math.max(0, (me.leftBuf || 0) - dt); me.altBuf = Math.max(0, (me.altBuf || 0) - dt); me.altCd = Math.max(0, (me.altCd || 0) - dt);
  // a launch wants a press of its own, and will wait for the hands as long as that press is held; one let go again at once was only ever a swing
  if (btn & B.PARRY && !me.parryHeld || aim && !me.aimHeld) me.parryBuf = 0.12; me.parryHeld = !!(btn & B.PARRY); parry(dt, stuck, sat); if (S.ui || cmd.drop) me.parryBuf = 0; // the same press that begins to gather is a guard for its first moment
  if (aim && !me.aimHeld) { me.aimNew = true; me.aimT = 0; } else if (!aim) { me.aimNew = false; } me.aimT = (me.aimT || 0) + dt; me.aimHeld = aim;
  if (btn & B.DASH && !me.dashHeld) me.dashBuf = REMEMBER; me.dashHeld = !!(btn & B.DASH); if (S.ui || cmd.drop) me.dashBuf = 0; dash(mag > 0.05 ? -Math.sin(yaw) : 0, mag > 0.05 ? -Math.cos(yaw) : 0, slow, stuck, dt); me.asked = mag;
  let mb = 0; if (btn & B.JUMP) mb |= B.JUMP; if (btn & B.CROUCH) mb |= B.CROUCH; if (btn & B.SPRINT && !me.cast && !aiming()) mb |= B.SPRINT; if (S.ui && me.gliding) mb |= B.JUMP; /* drawing on the air does not drop you out of it */
  if (me.lunge === LUNGE.CHARGE ? aim : aim && me.aimNew && me.aimT > (me.onGround ? GATHER : GATHER * 0.5) && w.lunge && slow > 0 && me.lunge === LUNGE.IDLE && me.lungeCd <= 0 && !me.mantle && way("charge")) { mb |= B.LUNGE; if (me.lunge !== LUNGE.CHARGE) stop("charge"); me.aimNew = false; } if (slow === 0) { fwd = side = 0; mb &= ~B.JUMP; }
  speedMul *= footing(yaw, mag, dt); if (!slow) me.push = 0; /* held by the feet, there is no step */ hookTick(!sat && btn & B.HOOK, stuck, dt); const was = me.lunge, wasG = me.onGround, vy0 = me.vy; W.feel = true; if (W.mounts) W.loosen(me); try { pmove(W, me, { fwd, side, yaw: mag > 0.05 ? yaw : me.yaw, look: S.view.yaw, pitch: S.view.pitch, buttons: mb }, dt, { melee: launching(w, V), speedMul, glide: me.stam > 0 ? sail() : 0 }); } finally { W.feel = false; }
  if (me.gliding || me.wings) { me.upT = (me.upT || 0) - dt; if (me.upT < 0) { me.upT = 0.1; me.up = updraught(me.x, me.y, me.z); } if (me.up > 0.3) me.vy = Math.min(me.wings ? 22 : 9, me.vy + me.up * dt + (me.wings ? 0 : Math.max(0, -me.vy) * Math.min(1, me.up * dt))); } else me.up = 0; // over a fire the air goes up, and a cloak with it
  const g = height(me.x, me.z); if (me.y < g - 0.9 && g > -900) { me.y = g + 0.1; me.vy = 0; } if (!wasG && me.onGround && vy0 < -24 && !me.ev.includes("crash") && !(V.feather > 0.2)) { me.hurt((-vy0 - 24) * (-vy0 - 24) * 0.12 * me.maxHp / 100 + 4, "blow", null, { tick: true }); emit("thud"); }
  for (const e of me.ev) { if (e === "swing") continue; /* let go at once: that was a parry */ if (e === "walljump") me.kickedAt = S.time; else if (e === "land") me.airN = 0; emit("move", e, me); if (e === "crash") me.hurt((me.crash - 6) * 0.02 * me.maxHp, "blow", null, { tick: true }); if (e === "lunge") { me.launchHits = new Set(); me.launchMul = w.mul * (0.3 + 0.7 * me.lungePower); /* a blow is a mass with a speed */ { const s = me.spring; me.launchIn = s && s.s ? { s: s.s, q: Math.min(16, s.q * 0.45) } : null; wear(me.virt, me.lungeCharge); if (bootStone()) { payMana(STONE_COST); emit("sprung", STONE_COST); } if (s && s.spell > 0.02) emit("technique", s.s.name[0].toUpperCase() + s.s.name.slice(1) + " launch", "launch"); me.braced = null; } me.launchWith = [hero.eq.weapon ? damageOf(hero.eq.weapon) : 7, w.reach]; payBreath(10); trigger("swing"); } } me.ev.length = 0; if (me.dead) return; // the ground can do it
  // a launch hits whoever it passes through, checked along the whole of it (Hacks)
  if (me.lunge === LUNGE.DASH) { me.face = Math.atan2(-me.lungeDir[0], -me.lungeDir[2]) || me.face; const list = inArc(me, me.lungeDir[0] || 1e-3, me.lungeDir[1], me.lungeDir[2], me.launchWith[1] + 0.4, 2.2).filter((b) => !me.launchHits.has(b)); for (const b of list) me.launchHits.add(b); if (list.length) { strike(list, me.launchWith[0], me.launchMul, 0); if (me.launchIn) for (const b of list) if (!b.dead) touch(b, me.launchIn.s, me.launchIn.q, { from: me, mult: stats.out, magic: true }); } }
  /* breath */
  const spr = me.sprinting && hspeed(me) > 5; me.stam = clamp(me.stam + dt * (spr ? -7 : me.wings ? 2 : me.gliding ? -5 * stats.drift : me.swim ? -3 : me.act || me.lunge || me.hook ? 0 : 19 * stats.breath) * (spr ? 1 - (V.flow || 0) * 0.5 : 1 + (V.flow || 0)), 0, stats.maxStam); limitTick(dt); if (!me.cast && !me.hook && !(me.spentT > 0)) me.mana = Math.min(stats.maxMana, me.mana + dt * stats.manaRegen * ley.flow(me.x, me.z) * (1 + (V.flow || 0) * 0.8) * (S.time - (me.lastCast || -9) > 3 ? 1.7 : 1) * (S.time - (me.lastHurt || -99) > 8 ? 1.3 : 1)); if (hero.sip > 0 && !(me.spentT > 0)) { hero.sip = Math.max(0, hero.sip - dt); me.mana = Math.min(stats.maxMana, me.mana + dt * (stats.maxMana * SIP.part + SIP.flat)); } if (S.time - (me.lastHurt || -99) > 9 && S.time - (S.lastFight || -99) > 6) me.hp = Math.min(me.maxHp, me.hp + dt * me.maxHp * 0.02);
  if (me.lunge === LUNGE.CHARGE) st.charging = me.lungeCharge;
  // how the feet come out of it: rolling from a fall taken at a run, or braced and sliding when all that speed has nowhere to go
  if (!wasG && me.onGround && vy0 < -8.5 && hspeed(me) > 3.8 && !me.sliding && !me.act && !me.cast) { me.roll = 0; emit("move", "roll", me); }
  { const v = hspeed(me), run = me.onGround && !me.sliding && !me.act; if (run && v > 6.4) me.ranAt = S.time; if (run && !me.skid && me.roll == null && (was === LUNGE.DASH && me.lunge === LUNGE.IDLE && v > 6 || mag < 0.1 && v < 6.2 && v > 2 && S.time - (me.ranAt || -9) < 0.12 && me.stepT <= 0)) { me.skid = 1; me.ranAt = -9; emit("move", "skid", me); } }
  /* hands */
  me.comboT -= dt; if (me.comboT < 0) { me.comboN = 0; me.beat = null; } if (me.beat != null) me.beat += dt; if (me.swim || me.climbing || me.mantle) stop("body"); if (me.next) { const n = me.next; me.next = null; n.t -= dt; if (n.t > 0) cast(n.ref, n.t); }
  if (me.stepT > 0) me.steppedAt = S.time; if (me.onGround) me.airN = 0;
  const free = me.lunge === LUNGE.IDLE && me.stepT <= 0 && !(me.parryT != null && me.parryT < 0.24 * EASY) && !stuck && !me.swim && !me.climbing && !me.mantle; const late_ = me.leftBuf > 0 || me.altBuf > 0 && me.altCd <= 0; if (me.act && free && slow && dual() && (me.leftBuf > 0 && me.act.hand === "R" || me.buffer > 0 && me.act.hand === "L") && me.act.t < 0.24 && me.act.id === "plain") { me.act = null; me.leftBuf = me.buffer = 0; swing("cross"); } /* both together, or as near as thumbs get */ me.buffer = queued(me.buffer, dt); me.leftBuf = queued(me.leftBuf, dt); me.altBuf = queued(me.altBuf, dt); if (me.act && free && slow && (me.buffer > 0 || late_ || fire && k === "bow")) stop("swing");
  if (me.cast) { const c = me.cast; c.t += dt; if (st.hush > 0) stop("hush"); else if (c.t >= c.time) { if (c.ring) c.ring.done(); me.cast = null; if (me.mana < c.cost && !(me.broken > 0)) { emit("say", "Not enough mana."); emit("deny"); emit("fizzle", me, ""); } else { const on = k === "bow" && me.bow > 0 && !me.nock && rides(c.p); if (on) nock(c.p, c.cost); else release(c.p, null, false, c.cost); if (me.dead) return; if (!on && c.p.c.root && !c.p.c.root.vessel && !c.p.c.root.release && !c.p.c.root.absorb) me.woven = { mix: c.p.c.root.mix, q: Math.min(14, c.p.c.root.Q * 0.35), t: S.time }; if (!(me.bow > 0) && !me.swim && !me.climbing && !me.mantle && !me.act && me.lunge === LUNGE.IDLE) me.act = { k: c.p.c.root && c.p.c.root.vessel ? "inward" : "cast", t: 0.33, time: 0.42, hit: true, flourish: true }; } } }
  if (late_ && !me.act && !me.cast && free && slow && !(me.bow > 0) && !(me.gliding && !me.wings)) { const left = me.leftBuf > 0, gone = left && !isArm(hero.eq.second); /* asked for with a sword there, and there is a shield there now */ me.leftBuf = me.altBuf = 0; if (!gone) swing(left ? "left" : ALT[styleInHand()] || "shove"); }
  if (k === "bow") archer(fire, press, free, slow, w, dt); else { me.steady = 0; me.bowHeld = false; me.tapQ = 0; }
  if (k !== "bow" && !me.cast && (me.buffer > 0 || fire) && !me.act && free && slow && !(me.gliding && !me.wings)) { me.buffer = 0; swing(); }
  if (me.act && !me.act.shot && me.act.k !== "cast" && me.act.k !== "inward" && k !== "bow" && !me.act.spark && me.act.t > 0.18 && me.act.t < 0.72) { const n = par.cut(me, aimFlat(), w.reach, w.arc); if (n) S.hitstop = Math.max(S.hitstop || 0, 0.05); }
  if (me.act) { const a = me.act, mv = a.mv || {}; a.t += dt / a.time; if (mv.fall) { if (me.onGround && a.t < 0.42 && a.t > 0.2) a.t = 0.43; else if (!me.onGround && a.t > 0.3) { a.t = 0.3; me.vy = Math.min(me.vy, -21); me.y0 = 0; } }
    if ((!a.hit || mv.beats && a.n < mv.beats.length) && !a.shot && a.t > (mv.beats ? mv.beats[a.n] : 0.42)) { a.hit = true; a.n++; const it = a.off || hero.eq.weapon, w = a.w && a.w.reach ? a.w : WIELD.fists, dir = aimFlat(); if (a.spark) sparkle(); else { const fall = mv.fall ? 1 + Math.min(1.6, Math.max(0, a.y0 - me.y) * 0.1) : 1, sp = hspeed(me), mass = mv.mass ? 1 + 0.5 * smooth(5, 13, sp) * Math.sqrt((it ? BASE[it.k].w : 1) / 3) : 1, carry = 1 + 0.25 * (me.flow || 0) * Math.min(1.3, Math.sqrt((it ? BASE[it.k].w : 1) / 3)); // from how high, with how much behind it, and how much of the last one is still in it
        strike(inArc(me, dir[0], mv.fall ? 0 : dir[1], dir[2], w.reach * (a.k === "thrust" ? 1.12 : 1) * (mv.reach || 1), mv.arc ? Math.min(6.2, w.arc * mv.arc) : a.k === "thrust" ? w.arc * 0.65 : a.k === "spin" ? 6 : w.arc), (a.hand === "L" && dual() ? damageOf(hero.eq.second) * LEFT : a.hand === "L" ? damageOf(it) * LEFT : a.hand === "both" ? (damageOf(it) + damageOf(hero.eq.second) * LEFT) * 0.62 : it ? damageOf(it) : 7), (a.k === "over" || a.k === "thrust" ? 1.25 : 1) * (mv.dmg || 1) * fall * mass * carry, 0, mv);
        if (mv.back) { me.vx += Math.sin(me.face) * mv.back; me.vz += Math.cos(me.face) * mv.back; if (me.onGround) { me.vy = 2.2; me.onGround = false; me.groundTicks = -1; } } /* and off, once it has landed */ if (mv.pour) pour(mv.pour, mv.fall || a.k === "quake" || a.k === "toll"); if (a.id === "rise" && btn & B.JUMP && me.onGround) { me.vy = 7.4; me.onGround = false; me.groundTicks = -1; } if (mv.fall || a.k === "quake" || a.k === "toll") emit("move", "plunge", me); } } if (a.t >= 1) { if (a.then && a.then.length) { a.k = a.then.shift(); a.t = 0.12; a.hit = false; a.n = 0; me.comboT = a.time + 0.65; emit("swing", k); } else { me.act = null; if (!a.flourish) me.beat = 0; } } if (me.dead) return; }
  for (const [ref, q] of wards) { q.t -= dt; if (q.t <= 0) { q.t = q.p.c.root.every; if (me.dead) break; if (me.mana < q.p.cost) { wards.delete(ref); emit("say", q.p.page.name + " runs dry."); } else { payMana(q.p.cost); const N = Object.assign({}, q.p.c.root, { when: null }), c = context(q.p); par.run(N, c); emit("cast", q.p, c, true); } } }
  arrows(dt);
}
/** Who a swing is meant for: whoever is held, near or far, for that is what holding them means; or whoever comes first (target.js). Looking straight at somebody settles it only for those who asked for that. */
function meant(far) { if (target.fair(S.locked)) return S.locked; const a = S.aim.body; if (target.order() === "look") return target.fair(a) && Math.hypot(a.x - me.x, a.z - me.z) - a.r < far ? a : null; return target.best(me, far, { cone: 1.05 }) || (target.fair(a) && Math.hypot(a.x - me.x, a.z - me.z) - a.r < far ? a : null); /* a crate, if that is all there is */ }
const inReach = (far) => { const m = meant(far); return m && Math.hypot(m.x - me.x, m.z - me.z) - m.r < far ? m : null; };
const aimFlat = () => { const m = meant(wield().reach + 1.2); if (m && m !== S.aim.body) { const x = m.x - me.x, z = m.z - me.z, l = Math.hypot(x, z) || 1; return [x / l, clamp((m.y + m.h * 0.5 - me.y - 1) / l, -1.2, 1.2), z / l]; } const a = S.aim, dx = a.x - me.x, dz = a.z - me.z, l = Math.hypot(dx, dz); if (l < 0.4) return [-Math.sin(me.face), 0, -Math.cos(me.face)]; return [dx / l, clamp((a.y - me.y - 1) / l, -1.2, 1.2), dz / l]; };
/* A staff's own spark: a pinch of bare mana, or of whatever is stored in the staff. */
function sparkle() { const v = storedIn(me, "weapon"); bare(); const q = damageOf(hero.eq.weapon) * 0.42, N = Object.assign({}, sparkPlan, v ? { mix: v.mix, bare: false } : { mix: { f: 0.35, w: 0, a: 0.15, e: 0, l: 0.5, d: 0 }, bare: false }, { sub: null, Q: q, total: q, size: 0.14, mass: 0.3, speed: 44, seek: 0.35, life: 1.4 }); par.run(N, context({ slot: "air", c: { lean: 0 }, page: { marks: [] } })); }

/* The tether: a line of your own mana on a hook, for whoever has one in a hand or on the belt (items.js). movement.js pulls; this flies it, finds
 * what it bites (Hacks' grapple) and takes what it costs, which is mana and breath to throw and more of both to hang on. */
export const tether = () => (hero && [hero.eq.second, hero.eq.main, ...hero.hot].find((i) => i && i.k === "tether")) || null; // in a hand, or on the belt
const letgo = (wait) => { me.hook = HOOK.IDLE; me.hookCd = wait || TETHER.rest; me.hTarget = null; };
function hookTick(on_, stuck, dt) {
  const it = tether(), press = on_ && !me.hookHeld; me.hookHeld = !!on_; me.hookNew = press ? REMEMBER : on_ ? (me.hookNew || 0) - dt : 0; if (!it) { if (me.hook) letgo(); if (press) emit("say", "You have no tether to hand. Smiths sell them."); return; }
  if (me.hook === HOOK.IDLE) {
    me.hookCd = Math.max(0, me.hookCd - dt); if (me.hookNew > 0 && me.hookCd <= 0 && !me.swim && !stuck) { me.hookNew = 0;
      if (me.mana < TETHER.toss[0] || me.stam < TETHER.toss[1]) { emit("say", me.mana < TETHER.toss[0] ? "Not enough mana." : "You are out of breath."); emit("deny"); } else { const o = origin(), a = S.aim, dx = a.x - o[0], dy = a.y - o[1], dz = a.z - o[2], l = Math.hypot(dx, dy, dz) || 1; me.hook = HOOK.FLY; me.hx = o[0]; me.hy = o[1]; me.hz = o[2]; me.hdx = dx / l; me.hdy = dy / l; me.hdz = dz / l; me.hookT = 0; me.hTarget = null; me.mana -= TETHER.toss[0]; payBreath(TETHER.toss[1]); over("throw", 0.38); emit("hook", "throw"); } }
  }
  else if (!on_) letgo(); else if (me.hook === HOOK.FLY) { const n = PM.hookSpeed * dt, nx = me.hx + me.hdx * n, ny = me.hy + me.hdy * n, nz = me.hz + me.hdz * n; W.trace(me.hx, me.hy, me.hz, nx, ny, nz, 0.05, 0.05, 0.05, TR); let who = null; for (const b of S.bodies) if (b !== me && !b.dead && !b.ghost && b.team !== me.team && Math.hypot(b.x - TR.x, b.z - TR.z) < b.r + 0.5 && TR.y > b.y - 0.3 && TR.y < b.y + b.h + 0.4) who = b; me.hx = TR.x; me.hy = TR.y; me.hz = TR.z; me.hookT += n; if (who || TR.fraction < 1) { me.hook = HOOK.ON; me.hTarget = who; me.hLen = Math.hypot(me.hx - me.x, me.hy - me.y, me.hz - me.z); me.hFrom = Math.hypot(me.vx, me.vy, me.vz); emit("hook", "bite"); } else if (me.hookT > TETHER.reach[it.t]) letgo(); }
  else { me.mana = Math.max(0, me.mana - dt * TETHER.hang[0]); me.stam = Math.max(0, me.stam - dt * TETHER.hang[1]); if (me.mana <= 0 || me.stam <= 0) letgo(2.2); const b = me.hTarget; if (b) { if (b.dead || b.ghost) letgo(); else { me.hx = b.x; me.hy = b.y + b.h * 0.55; me.hz = b.z; if (!b.fixed && !b.boss && !b.lord) { const dx = me.x - b.x, dz = me.z - b.z, l = Math.hypot(dx, dz) || 1, a = 1500 / Math.max(40, b.mass) * dt; if (l > 2) { b.vx += dx / l * a; b.vz += dz / l * a; } } } } }
}
/** Seconds until another blue draught will stay down. */
export const blueWait = () => (me ? Math.max(0, (me.blueAt || 0) - S.time) : 0);
/* With no kind named, whichever you are shorter of; and with nothing the matter, the slow one, which is for before. */
export function drink(k) {
  if (!me || me.dead) return; const well = me.hp >= me.maxHp - 0.5 && me.mana >= stats.maxMana * 0.9; if (k === "slow" || !k && well && hero.potions.slow && !(hero.sip > 0)) { if (!hero.potions.slow) { emit("say", "No deep draughts left."); emit("deny"); return; } if (hero.sip > SIP.time * 0.5) return emit("say", "The last one is still working."); hero.potions.slow--; hero.sip = SIP.time; over("drink", 0.9); emit("drank", "slow"); return; }
  if (SWIG[k]) { if (!hero.potions[k]) { emit("say", `No ${POTIONS[k][0].toLowerCase()} left.`); emit("deny"); return; } hero.potions[k]--; const nm = POTIONS[k][0]; hero.boons = [...hero.boons.filter((b) => b.nm !== nm && !(b.k === "brew" && Object.values(POTIONS).some((q) => q[0] === b.nm))), { k: "brew", nm, m: Object.assign({}, SWIG[k]), left: SWIG_FOR, full: SWIG_FOR }]; /* one bottle at a time: the next takes the place of the last */ refresh(); over("drink", 0.9); emit("drank", k); return; }
  const life = k ? k === "life" : me.hp / me.maxHp < me.mana / stats.maxMana || !hero.potions.mana, w = life ? "life" : "mana"; if (!hero.potions[w]) { emit("say", "No " + (life ? "red" : "blue") + " draughts left."); emit("deny"); return; } if (life ? me.hp >= me.maxHp : me.mana >= stats.maxMana) { emit("say", life ? "Nothing is the matter with you." : "You are full to the brim already."); return; } if (!life) { if (me.spentT > 0) { emit("say", "It goes straight through you. There is nothing to hold it."); emit("deny"); return; } if (blueWait() > 0) { emit("say", `Another so soon would not stay down. ${Math.ceil(blueWait())} seconds.`); emit("deny"); return; } me.blueAt = S.time + BLUE_REST; } hero.potions[w]--; over("drink", 0.9); if (life) me.heal(me.maxHp * 0.42 + 20, me); else me.mana = Math.min(stats.maxMana, me.mana + stats.maxMana * 0.5 + 15); emit("drank", w); }
/** Find somewhere to stand near where you are supposed to be. */
export function standFree() { rest(); const g = height(me.x, me.z); /* sixty metres up with nothing underfoot is a mistake; with a floor there it is Vantry, whose stone is ninety above the lake, and everybody who came by it was put in the water */ W.trace(me.x, me.y + 1.3, me.z, me.x, me.y - 4, me.z, 0.3, 0.9, 0.3, TR); const lost = Math.abs(me.y - g) > 60 && !(TR.fraction < 1 || TR.startsolid); for (let r = 0; r < 12; r++) for (let i = 0; i < (r ? 8 : 1); i++) { const a = i / 8 * 6.283, x = me.x + Math.cos(a) * r, z = me.z + Math.sin(a) * r, y0 = Math.max(r && Math.abs(me.y - g) <= 60 || lost ? height(x, z) : me.y, height(x, z)) + 0.05; for (const y of [y0, y0 + 1.2, y0 + 3]) if (placeBody(W, me, x, y, z)) { me.vx = me.vy = me.vz = 0; return true; } } me.y = g + 0.1; return false; }
export function moveTo(x, z, yaw, y) { rest(); me.x = x; me.z = z; me.y = y != null ? y : height(x, z) + 0.05; me.vx = me.vy = me.vz = 0; GO.ex = NaN; GO.lift = 0; if (yaw != null) { me.yaw = me.look = me.face = yaw; S.view.yaw = yaw; } }
export function keep(slot) { if (!hero || !me || S.mode === "title" || S.lent) return; /* what is borrowed is not written down as yours (lessons.js) */ const x = me.dead && hero.bed ? hero.bed : me; hero.x = x.x; hero.y = x.y; hero.z = x.z; hero.yaw = S.view.yaw; hero.hp = me.dead ? null : me.hp; hero.mana = me.mana; hero.clock = S.clock; hero.day = S.day; hero.savedAt = Date.now(); writeSlot(slot == null ? save.slot : slot, hero); }

/* ---------------------------------------------------------------
   Drawing you
   --------------------------------------------------------------- */
/* A small thing one arm does over whatever the rest of you is at (pose.js): "drink", "throw", "take", "draw", "stow". Only for looks: nothing waits for it. */
const over = (k, time, at) => { me.over = { k, t: 0, time, at }; emit("over", k); }, holding = () => !!doing() || me.lunge === LUNGE.DASH;
on("action", (a) => { if (a === "use" && me && !me.dead && S.mode === "play" && !S.ui && S.prompt && !/^Talk/.test(S.prompt) && !holding()) over("take", 0.5); });
/* The weapon goes from the hand to the back or the hip with the arm that takes it there. Wanted this instant, it is simply in the hand. */
function fetch_(f, calm) {
  const A = f.awayH || (f.awayH = { main: false, off: false }), o = me.over, mine = o && (o.k === "draw" || o.k === "stow"), busy = doing(), steel = hero.eq.weapon && hero.eq.weapon === hero.eq.second ? "off" : "main"; let turn = null;
  const wants = (w) => !!(put_[w] || calm && !out_[w] || me.swim);
  for (const w of ["main", "off"]) {
    const uses = (busy === "cast" ? inked(w) && inked(w).ref === me.cast.p.ref : busy && !(me.act && me.act.flourish) && w === steel) || me.lunge === LUNGE.DASH && w === steel || me.hook && inHandOf(w) && inHandOf(w).k === "tether"; if (uses) { put_[w] = false; if (A[w]) sheatheHand(f, w, false); if (mine && o.w === w) me.over = null; continue; }
    const want = wants(w), z = w === "main" ? "off" : "main"; if (A[w] === !!want) { if (mine && o.w === w && o.t < 0.4) me.over = null; continue; } if (turn) continue; /* one arm at a time */ turn = w;
    const m = [f.hold.R, f.hold.L].find((q) => q && (q.userData.of || "main") === w), h = m && hangOf(m), k = want ? "stow" : "draw"; if (!m || !h && (A[z] !== wants(z) && inHandOf(z) || mine && o.w === z)) { sheatheHand(f, w, !!want); if (turn === w) turn = null; continue; } /* paper goes along with whatever else is going, and does not wait for an arm */ if (mine && o.k === k && o.w === w) { if (o.t >= 0.4) sheatheHand(f, w, !!want); } else if (!me.over || mine) { over(k, want ? 0.55 : 0.32, h && h[0] ? "back" : "hip"); me.over.w = w; }
  }
}
const V3 = new THREE.Vector3(); let rope = null;
/* What your body is saying: cold, tired, hurt, wary, relieved; what your eyes have settled on; and where each foot finds the ground. */
const ACT = { cold: 0, limp: 0, shade: 0, sigh: 0, tired: 0, wonder: 0, wary: 0, ly: 0, lx: 0, gl: null, gr: null, tilt: 0, fidget: null, pose: null }, FL = new THREE.Vector3(); let eyesT = 0, eyesOn = null, eyeToEye = false, wasFight = 0, idle = 0, nextF = 8, glare = 0;
function act(dt, sp, hot, chat) {
  const M = S.mood || {}, A = ACT, n = (k) => M[k] || 0, f = me.fig, st = me.st, still = sp < 0.4 && me.onGround && !chat && !me.swim && !me.dead && !S.busy; A.cold = damp(A.cold, st.burn > 0 || hot ? 0 : clamp(n("snow") * 0.9 + n("wet") * 0.75 * (1 - n("under")) + n("high") * n("night") * 0.5 + (st.wet > 0 ? 0.2 : 0), 0, 1), 0.6, dt);
  A.limp = damp(A.limp, smooth(0.4, 0.14, me.hp / me.maxHp), 2, dt); A.tired = clamp(1.05 - me.stam / (stats.maxStam || 100), 0, 1) * 0.9 + n("fight") * 0.15; A.wonder = still || sp < 3 ? smooth(0.25, 0.7, n("wonder")) : 0; A.wary = hot ? 0.25 : clamp(n("near") * 0.9 + n("danger") * 0.35 * n("night") + n("scar") * 0.4, 0, 1);
  if (wasFight > 0.5 && n("fight") < 0.5 && !me.dead) A.sigh = 1; wasFight = n("fight"); A.sigh = Math.max(0, A.sigh - dt / 1.8);
  // a hand up against a low sun or a hard wind, for a while at a time
  { const s = U.sunDir.value, q = -Math.sin(me.face) * s.x - Math.cos(me.face) * s.z, sun = q > 0.7 && s.y < 0.6 && n("night") < 0.2 && n("wet") < 0.2 && n("under") < 0.3, gale = n("wind") > 0.75 || n("storm") > 0.5; glare = sun || gale ? glare + dt : 0; A.shade = damp(A.shade, (still || sp < 2.5) && !hot && glare > 1.5 && glare % 19 < 6 ? 1 : 0, 4, dt); }
  // eyes: whoever means you harm, then whoever is near, then whatever you are looking for
  eyesT -= dt; if (eyesT < 0) { eyesT = 0.35 + Math.random() * 0.5; let b = null, best = 1e9; if (S.locked) b = S.locked; else { for (const q of S.foes) { if (q.dead || q.asleep) continue; const d = Math.hypot(q.x - me.x, q.z - me.z); if (d < 22 && d < best) { best = d; b = q; } } if (!b) for (const q of S.folk || []) { if (q.dead || q.ghost) continue; const d = Math.hypot(q.x - me.x, q.z - me.z) + (q === eyesOn ? 2.2 : 0); if (d < 5.5 && d < best && Math.abs(q.y - me.y) < 2) { best = d; b = q; } } } eyesOn = b && Math.abs(wrapA(Math.atan2(-(b.x - me.x), -(b.z - me.z)) - me.face)) < 1.75 ? b : null; }
  if (eyesOn && !eyesOn.ghost && !A.pose) { const d = Math.hypot(eyesOn.x - me.x, eyesOn.z - me.z) || 1; A.ly = wrapA(Math.atan2(-(eyesOn.x - me.x), -(eyesOn.z - me.z)) - me.face); A.lx = Math.atan2(eyesOn.y + eyesOn.h * 0.85 - me.y - 1.55 * f.scale, d); } else { const off = wrapA(S.view.yaw - me.face), c = S.cam; eyeToEye = Math.abs(off) > (eyeToEye ? 1.8 : 2.05); /* seen from in front: what the lens is on is behind you, and no neck goes there. You look at whoever is looking. */
    if (eyeToEye) { A.ly = clamp(wrapA(Math.atan2(-(c.x - me.x), -(c.z - me.z)) - me.face), -1.2, 1.2) * (sp < 0.5 ? 1 : 0.8); A.lx = clamp(Math.atan2(c.y - me.y - 1.55 * f.scale, Math.hypot(c.x - me.x, c.z - me.z) || 1), -0.7, 0.7); } else { A.ly = clamp(off, -1.2, 1.2) * (sp < 0.5 ? 1 : 0.45); A.lx = S.view.pitch * 0.7; } }
  // left alone, people find something to do; left alone for long, they sit down
  idle = still && !hot && !S.ui && A.shade < 0.3 ? idle + dt : 0; if (!idle) { A.fidget = null; A.pose = null; nextF = me.stam < (stats.maxStam || 100) * 0.35 ? 0.6 : 4 + Math.random() * 4; } else if (A.pose && A.pose !== "sitGround") { if ((didFor -= dt) < 0) { A.pose = null; nextF = idle + 4 + Math.random() * 6; } } else if (A.fidget) { const c = CLIPS[A.fidget.k]; A.fidget.t += dt / c; if (A.fidget.t >= 1) { A.fidget = null; nextF = idle + 9 + Math.random() * 11; } } else if (idle > nextF && f.man && A.pose !== "sitGround" && Math.random() < 0.85) { const at = here(n, M), k = pastime(f.man, at, lastDid); lastDid = A.pose = k; didFor = LAST[k] || 6; const to = k === "warmHands" ? at.fire : k === "washFace" ? at.water : null; if (to) me.face = Math.atan2(-(to[0] - me.x), -(to[1] - me.z)); } else if (idle > nextF && A.pose !== "sitGround") { const city = n("town") > 0.5, l = city ? ["folded", "drink", "folded"] : n("wood") > 0.3 || M.zone === "meadow" ? ["plant", "fix", "drink"] : ["drink", "folded", "fix"]; A.fidget = { k: l[Math.floor(Math.random() * 3)], t: 0 }; if (A.cold > 0.4) A.fidget = null, (nextF = idle + 10); }
  if (idle > 55 && (!A.pose || A.pose === "sitGround") && n("town") < 0.4 && !A.fidget && n("wet") < 0.3) A.pose = "sitGround";
  // feet: a look straight down under each, near the ground and not in a hurry
  if (me.onGround && !me.sliding && sp < 7 && !me.dead) { const fx = -Math.sin(me.face), fz = -Math.cos(me.face), k = smooth(7, 3.5, sp); A.tilt = 0; for (const [b, key] of [[13, "gl"], [16, "gr"]]) { FL.setFromMatrixPosition(f.bones[b].matrixWorld); if (Math.hypot(FL.x - me.x, FL.z - me.z) > 1.2) { A[key] = 0; continue; } W.trace(FL.x, me.dy + 0.55, FL.z, FL.x, me.dy - 0.5, FL.z, 0.03, 0.02, 0.03, TR); const hit = !TR.startsolid && TR.fraction < 1; A[key] = hit ? clamp((TR.y - 0.02 - me.dy) * k, -0.3, 0.32) / f.scale : 0; if (hit) A.tilt -= Math.asin(clamp(TR.nx * fx + TR.nz * fz, -0.6, 0.6)) * 0.5 * k; } } else A.gl = A.gr = null;
  // what is carried on the back has a weight of its own
  if (f.away) { const q = f.swing || (f.swing = { a: 0, v: 0 }), h = Math.min(dt, 0.03); q.v += ((clamp(-me.vy * 0.03 + sp * 0.006, -0.25, 0.25) + (f.footfall ? 0.5 : 0) - q.a) * 130 - q.v * 8) * h; q.a = clamp(q.a + q.v * h, -0.3, 0.3); QS.setFromAxisAngle(XA, q.a * 0.5); for (const side of ["R", "L"]) { const m = f.hold[side]; if (m && m.userData.hung) m.quaternion.copy(QS).multiply(m.userData.hung); } }
}
const QS = new THREE.Quaternion(), XA = new THREE.Vector3(1, 0, 0), CLIPS = { folded: 9, drink: 1.7, plant: 3, fix: 5.5 };
/* What there is here to do something about: a fire, a stream, a flower, rain, a sky worth looking at. */
const HERE = {}; let lastDid = "", didFor = 0;
function here(n, M) { HERE.fire = HERE.water = null; for (const f of S.camps || []) { const d = Math.hypot(f.x - me.x, f.z - me.z); if (d < 3.4 && Math.abs((f.y == null ? me.y : f.y) - me.y) < 2) HERE.fire = [f.x, f.z]; } for (let i = 0; i < 8 && !HERE.water; i++) { const a = i * 0.785, x = me.x + Math.sin(a) * 1.5, z = me.z + Math.cos(a) * 1.5; if (height(x, z) < -0.05 && me.y < 0.8 && me.y > -0.05) HERE.water = [x, z]; } HERE.rain = n("wet") > 0.4 && n("under") < 0.3; HERE.flower = M.zone === "meadow" && n("snow") < 0.2 && !HERE.rain; HERE.sky = n("night") > 0.6 && n("wet") < 0.2 && n("under") < 0.3 && n("wood") < 0.5 || n("high") > 0.7; HERE.tired = me.stam < (stats.maxStam || 100) * 0.35; HERE.morning = S.clock > 5 && S.clock < 9.5; return HERE; }
/* A hand on something that will have it. You go to it, get down to it or reach up to it, and it is over when you walk off. */
let petted = null; export function pet(b, tell) {
  if (petted || !me || me.act || me.cast || me.swim || !me.onGround) return false; const d = Math.hypot(b.x - me.x, b.z - me.z) || 1, low = b.beast !== "cow" && b.y - me.y < 0.55, y = b.y - me.y + (b.beast === "cow" ? 1.15 : 0.34), at = (low ? 0.5 : 0.52) + (b.beast === "cow" ? 0.32 : 0); me.vx = me.vz = 0; me.face = Math.atan2(-(b.x - me.x), -(b.z - me.z)); if (b.perched == null) { b.x = me.x + (b.x - me.x) / d * at; b.z = me.z + (b.z - me.z) / d * at; }
  if (me.fig.man) me.fig.man.low = b.beast === "cat" ? 0.29 : 0.47, me.fig.man.high = clamp(y / me.fig.scale, 0.75, 1.75); me.doing = low ? "petLow" : "petHigh"; me.calm = 9; tell(b, me); petted = { b, tell, t: 4.4, x: me.x, z: me.z }; return true;
}
function petTick(dt) { if (!petted) return; const p = petted; p.t -= dt; if (p.t > 0 && !me.dead && !p.b.ghost && !me.act && !me.cast && me.onGround && Math.hypot(me.x - p.x, me.z - p.z) < 0.35) return; if (me.doing === "petLow" || me.doing === "petHigh") me.doing = null; p.tell(p.b, null); petted = null; emit("pettingDone", p.b); }
/* The arrow on the string, and the light of what is on the arrow. */
function nocked(h, q, load) { let m = h.userData.arrow; if (!m) { if (!arrowGeo) quiver(); m = h.userData.arrow = new THREE.Mesh(arrowGeo, arrowMat); h.add(m); } m.visible = q > 0.02; m.position.set(0.012, 0, 0.11 + q * 0.42 - 0.4); if (load && me.tip) { V3.set(0, 0, -0.75 + q * 0.42).applyMatrix4(h.matrixWorld); if (Math.random() < 0.6) puff(load.col, V3.x, V3.y, V3.z, 0.05, 0.35, 1); } }
export function draw(dt) {
  if (!me) return; const f = me.fig, sp = hspeed(me), P3 = me.at || (place(dt, 1), me.at), w = kindInHand();
  const mk = me.act && me.mark && !me.mark.dead ? me.mark : S.aim, chat = S.talkTo && S.ui ? S.talkTo : null, aimYaw = Math.atan2(-(mk.x - me.x), -(mk.z - me.z)), busy = me.act || me.cast || me.bow > 0 || me.lunge === LUNGE.CHARGE || me.after > 0; me.after = (me.after || 0) - dt; let want = busy ? aimYaw : sp > 0.6 || me.swim ? Math.atan2(-me.vx, -me.vz) : me.face; if (me.wings) want = Math.atan2(-me.vx, -me.vz); if (me.sliding || (me.wallSlide && sp > 1)) want = Math.atan2(-me.vx, -me.vz); if (me.lunge === LUNGE.DASH) want = Math.atan2(-me.vx, -me.vz); if (me.stepU != null && me.stepU < 0.6) want = me.stepBack ? me.face : S.locked ? aimYaw : Math.atan2(-me.stepX, -me.stepZ); const was = me.face; me.face = turnTo(me.face, want, dt * (busy ? 18 : me.onGround ? 11 : 6) * Math.max(0.35, Math.min(1, Math.abs(wrapA(want - me.face))))); if (chat && !busy) me.face = turnTo(was, Math.atan2(-(chat.x - me.x), -(chat.z - me.z)), dt * 5);
  if (me.climbing) me.face = me.climbYaw;
  if (me.mantle) me.face = Math.atan2(-me.mantle.fx, -me.mantle.fz);
  if (me.dead) me.face = was;
  // a weapon goes away when there has been nothing to use it on for a while, and is out again the instant it is wanted
  const hot = busy || me.lunge || S.locked || S.time - (S.lastFight || -99) < 4 || S.time - (me.lastCast || -99) < 3; if (hot && S.time - (S.lastFight || -99) < 1) out_.main = out_.off = false; /* once there has been a fight, the end of it puts everything away */ me.calm = hot ? 0 : (me.calm || 0) + dt; if (me.over && (me.over.t += dt / me.over.time) >= 1) me.over = null; if (me.over && me.over.k === "take" && (me.doing || me.act || chat)) me.over = null; fetch_(f, me.calm > 1.6 || !!chat);
  petTick(dt); act(dt, sp, hot, chat); const A = ACT;
  if (me.stepU != null && (me.stepU += dt / 0.46) >= 1) me.stepU = null; if (me.dodgeU != null && (me.dodgeU += dt / 0.5) >= 1) me.dodgeU = null; if (me.roll != null && ((me.roll += dt / 0.62) >= 1 || me.act || me.cast || !me.onGround || me.stepT > 0)) me.roll = null; me.skid = me.onGround && !me.act && me.asked < 0.5 ? Math.max(0, (me.skid || 0) - dt / 0.38) : 0;
  // how soon the ground: the legs know before you do
  let near = 0; if (!me.onGround && me.vy < -2.5 && !me.wings && !me.climbing) { const reach = -me.vy * 0.32; W.trace(me.x, me.y + 0.2, me.z, me.x, me.y - reach, me.z, 0.2, 0.05, 0.2, TR); near = TR.fraction < 1 ? 1 - clamp((TR.fraction * (reach + 0.2) - 0.2) / reach, 0, 1) : 0; } me.near = damp(me.near || 0, near, 16, dt);
  me.sink = damp(me.sink || 0, me.swim || me.wings ? (1 - f.scale) * 1.05 : 0, 8, dt); f.root.position.set(P3.x, me.dy + me.sink, P3.z); f.root.rotation.y = me.face; const c = Math.cos(me.face), s = Math.sin(me.face), fwd = -(me.vx * s + me.vz * c) / (sp || 1); let ride = 0; if (me.wallSlide) { const rx = c, rz = -s; ride = -(me.wsnx * rx + me.wsnz * rz) > 0 ? 1 : -1; }
  // A buffered follow-up keeps the weapon in motion through recovery.
  // The simulation still decides whether and when the next blow starts.
  const link = me.act && !me.act.shot && !me.act.spark && w !== "bow" && me.stam >= 4 &&
    (me.fireHeld || Math.max(me.buffer, me.leftBuf, me.altBuf) > (1 - me.act.t) * me.act.time);
  W.feel = true; try { pose(f, { chain: !!link, speed: sp, fwd, ground: me.onGround, vy: me.vy, crouch: me.crouched && !me.sliding, slide: me.sliding, rise: me.sliding ? (me.gnx * s + me.gnz * c) / Math.max(0.5, me.gny) : 0, ride: me.wallSlide ? ride : 0, climb: me.climbing, left: me.climbBudget / PM.climbTime, ledge: me.mantle, stuck: me.lungeStuck ? [me.lnx, me.lny, me.lnz] : null, wall: me.wallSlide ? [me.wsnx, 0, me.wsnz] : null, kick: S.time - (me.kickedAt || -9) < 0.2 && me.lastWall ? [me.lastWall[0], 0, me.lastWall[1]] : null, rope: me.hook === HOOK.ON ? [me.hx, me.hy, me.hz] : null, mantle: me.mantle ? Math.min(1, me.mantle.t / (me.mantle.up + me.mantle.over)) : 0, swim: me.swim, dive: S.view.pitch < -0.4 ? 1 : 0, glide: me.gliding && !me.wings, wings: me.wings ? Math.atan2(me.vy, sp || 1) : null, charge: me.lunge === LUNGE.CHARGE ? Math.max(0.05, me.lungeCharge) : 0, dash: me.lunge === LUNGE.DASH, hang: me.hook === HOOK.ON && !me.onGround, act: me.act, beat: resting(), over: me.over, parry: me.parryT != null ? me.parryT / PARRY.over : null, turned: me.turned, step: me.stepU != null ? { u: me.stepU, z: me.stepX * -s - me.stepZ * c, x: me.stepX * c - me.stepZ * s } : null, dodge: me.dodgeU, roll: me.roll, skid: me.skid, near: me.near, aiming: !!me.cast, aim: S.view.pitch + 0.1, bow: me.bow > 0 || (w === "bow" && me.after > 0 && !me.act) ? me.bow : null, steady: me.steady || 0, arm: w === "fists" ? null : me.act && me.act.style || styleInHand(), hold: w === "fists" || f.away ? null : f.dual ? "daggers" : w, talk: !!chat && Math.sin(performance.now() * 0.0007) > 0.4, stagger: me.stagger, loose: !me.onGround && me.stagger > 0.4 && !me.dead && !me.act && !me.cast && !me.wings && !me.swim && !me.gliding && !me.climbing && !me.lunge && me.hook !== HOOK.ON, frozen: me.st.frozen > 0, dead: me.dead ? me.deadT : null, wind: S.riding && !S.riding.out ? 0 : S.weather.gust, gale: S.riding && S.riding.gale || null, turn: wrapA(me.face - was) / Math.max(dt, 0.001) * 0.18, lookY: busy || me.lunge ? 0 : A.ly, lookX: busy || me.lunge ? 0 : A.lx, happy: S.happy > S.time || S.mood && S.mood.joy > 0.3, side: sp > 0.5 ? (me.vx * c - me.vz * s) / sp : 0, gl: A.gl, gr: A.gr, tilt: A.tilt, cold: A.cold, limp: A.limp, shade: A.shade, sigh: A.sigh, tired: A.tired, wonder: A.wonder, wary: A.wary, fidget: A.fidget, pose: me.doing || A.pose, feel: feeling(me, dt, A, hot, chat, sp) }, dt); } finally { W.feel = false; } /* a hand on a giant feels what the rest of you does */
  me.stagger = Math.max(0, me.stagger - dt * 2.5); me.flash = Math.max(0, (me.flash || 0) - dt); const st = me.st; f.tint.value.set(st.frozen > 0 ? 0.55 : 1, st.frozen > 0 ? 0.85 : 0.25, st.frozen > 0 ? 1 : 0.2, st.frozen > 0 ? 0.55 : me.flash * 4); const V = virtues(me); f.fade.value = damp(f.fade.value, clamp((1 - (V.stealth || 0) * 0.6) * smooth(0.55, 1.6, S.cam.dist || 4), 0.12, 1), 10, dt);
  // where the weapon is, for the fire on it and the trail behind it
  const h = w === "bow" ? f.hold.L : hero.eq.weapon ? f.hold.R : null; if (h) { f.root.updateMatrixWorld(true); const len = { sword: 0.9, greatsword: 1.38, spear: 1.35, daggers: 0.4, staff: 0.9, wand: 0.36, bow: 0.1 }[h.userData.kind] || 0.8; V3.set(0, 0, 0).applyMatrix4(h.matrixWorld); me.grip = [V3.x, V3.y, V3.z]; V3.set(0, 0, -len).applyMatrix4(h.matrixWorld); me.tip = [V3.x, V3.y, V3.z]; const sv = storedIn(me, "weapon"), up = h.userData.up || 0; if (sv) { const q = substance(sv.mix), cc = new THREE.Color(q.a); h.userData.tint.value.set(cc.r * 1.6, cc.g * 1.6, cc.b * 1.6, 0.42 + 0.1 * Math.sin(S.time * 6)); } else if (up >= 5) { const cc = new THREE.Color(hero.eq.weapon.gem || 0x9fd8ff); h.userData.tint.value.set(cc.r * 1.4, cc.g * 1.4, cc.b * 1.4, (up - 4) * 0.045 * (1 + 0.4 * Math.sin(S.time * 3))); if (up >= 8 && Math.random() < dt * 12 * Q.motes) puff(substance({ l: 1 }), me.tip[0], me.tip[1], me.tip[2], 0.1, 0.2, 1); } else h.userData.tint.value.w = 0; if (h.userData.string) { const q = bows.string(me.act, me.bow), p = h.userData.string.geometry.attributes.position; p.setZ(1, 0.11 + q * 0.42); p.needsUpdate = true; nocked(h, q, me.nock); } } else me.tip = null;
  if (me.cast) { const q = me.cast, o = origin(), a = S.aim, l = Math.hypot(a.x - o[0], a.y - o[1], a.z - o[2]) || 1, d = [(a.x - o[0]) / l, (a.y - o[1]) / l, (a.z - o[2]) / l], N = q.p.c.root, sub = substance(N.mix), big = 0.32 + N.size * 0.35 + N.gather * 0.1; if (!q.ring) q.ring = showCircle(q.p.page, sub, o[0], o[1], o[2], d, Math.min(1.5, big), 99); q.ring.t = q.t / q.time; if (N.vessel) q.ring.move(me.x, me.y + 0.08, me.z, [0, 1, 0]); else if (N.where === "aim") q.ring.move(a.x, Math.max(a.y, height(a.x, a.z)) + 0.1, a.z, [0, 1, 0]), q.ring.r = 1 + N.size * 1.6; else q.ring.move(o[0] + d[0] * 0.35, o[1] + d[1] * 0.35, o[2] + d[2] * 0.35, d); if (Math.random() < dt * 40 * Q.motes) puff(sub, o[0], o[1], o[2], 0.3, -0.5, 1); }
  if (me.hook) { if (!rope) { rope = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.7, 1.6, 2.6), fog: false })); rope.geometry.rotateX(Math.PI / 2); rope.frustumCulled = false; scene.add(rope); } rope.visible = true; if (me.hook === HOOK.ON && !me.onGround) f.bones[10].updateWorldMatrix(true, false), V3.set(0, -0.09, 0).applyMatrix4(f.bones[10].matrixWorld); /* it is in the hand that hangs from it */ const o = me.hook === HOOK.ON && !me.onGround ? [V3.x, V3.y, V3.z] : me.tip ? me.grip : origin(), l = Math.hypot(me.hx - o[0], me.hy - o[1], me.hz - o[2]); rope.position.set((o[0] + me.hx) / 2, (o[1] + me.hy) / 2, (o[2] + me.hz) / 2); rope.lookAt(me.hx, me.hy, me.hz); rope.scale.set(1, 1, l); } else if (rope) rope.visible = false; void eyeY; void lookDir;
}
export { trigger, wards };
let toldMix = ""; on("fused", (p, a, b) => { if (p.by !== me || toldMix === p.s.name) return; toldMix = p.s.name; emit("say", `${a.name[0].toUpperCase() + a.name.slice(1)} and ${b.name} make ${p.s.name}.`); }); // said once, not every time it is done again
on("graves", () => {}); void mulberry; void make;
