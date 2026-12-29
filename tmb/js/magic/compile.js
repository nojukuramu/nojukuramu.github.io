/* compile.js — the interpreter: a drawn page in, a working out.
 *
 * MAGIC.md, sections 4 to 6. A page is a list of marks:
 *   { k: "ring", x, y, r, q }     q: how truly it was drawn, 0..1
 *   { k: "sig",  id, x, y, s }    s: half its larger side
 *   { k: "sign", id, x, y, s }
 *   { k: "path"|"fig", pts }      freehand lines
 * in a page running from -1 to 1, y down, where up the page is where the caster aims.
 *
 * Out comes a tree of nodes, one for each ring joined to the last, each holding plain physics: so many
 * kilograms of this substance, this fast, that way, for so long, and what follows. parcels.js runs that
 * and has never heard of a sign. Everything the page tells the player — the bill, the sentence, the
 * warnings — is read off the same nodes, so it cannot promise what the world does not do.
 *
 * Pure. */

import { substance, normal, NOTHING, virtue, VIRTUES } from "./substance.js";
import { SIGILS, SIGNS } from "./signs.js";
import { STANCE, shapeOf, isOpen, doorway } from "./outline.js";

export const GRAVITY = 19;               // movement.js's, so a thrown stone and a jumping body agree
export const MAX_SPEED = 95;
const THROW_J = 1500, THROW_MANA = 4;
export const CROWD = 30;                 // the mana a ring can pass without its lines minding
export const VAST = 4;                   // how many times its own size a form can be held at
export const BODIES = 24;                // the things one page can keep hold of at once
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const r1 = (v) => Math.round(v * 10) / 10;

/** Strength of a mark from its size against its ring: 1 is the size the book's own are made at. */
const signPower = (m, ring) => clamp(m.s / (ring.r * 0.17), 0.4, 2.6);
const sigPower = (m, ring) => clamp(m.s / (ring.r * 0.3), 0.35, 2.2);

export function emptyPage(name) { return { name: name || "", marks: [] }; }

/** A page from storage or another player, made safe: right shapes, right ranges, not too much of it. */
export function cleanPage(p) {
  const num = (v, a, b, d) => (typeof v === "number" && isFinite(v) ? clamp(v, a, b) : d);
  const out = { name: String((p && p.name) || "").replace(/[<>&]/g, "").slice(0, 28), marks: [] };
  const lines = (l, n) => (Array.isArray(l) ? l.slice(0, n).map((q) => [num(q && q[0], -1.8, 1.8, 0), num(q && q[1], -1.8, 1.8, 0)]) : []), hand = (m, o) => { if (m.w === 2) o.w = 2; if (m.q != null) o.q = num(m.q, 0, 1, 0.8); if (Array.isArray(m.ink)) { const k = m.ink.slice(0, 8).map((s) => lines(s, 40)).filter((s) => s.length > 1); if (k.length) o.ink = k; } return o; }; // your own lines (hand.js)
  if (p && typeof p.id === "string") out.id = p.id.slice(0, 16);
  if (!p || !Array.isArray(p.marks)) return out;
  for (const m of p.marks.slice(0, 90)) {
    if (!m || typeof m !== "object") continue;
    if (m.k === "ring") out.marks.push(Object.assign({ k: "ring", x: num(m.x, -1.2, 1.2, 0), y: num(m.y, -1.2, 1.2, 0), r: num(m.r, 0.05, 1.1, 0.5), q: num(m.q, 0, 1, 0.8) }, Array.isArray(m.ink) && m.ink.length > 5 ? Object.assign({ ink: lines(m.ink, 72) }, m.w === 2 ? { w: 2 } : null) : null));
    else if (m.k === "sig" && SIGILS[m.id]) out.marks.push(hand(m, { k: "sig", id: m.id, x: num(m.x, -1.2, 1.2, 0), y: num(m.y, -1.2, 1.2, 0), s: num(m.s, 0.01, 0.8, 0.12) }));
    else if (m.k === "sign" && SIGNS[m.id]) out.marks.push(hand(m, { k: "sign", id: m.id, x: num(m.x, -1.2, 1.2, 0), y: num(m.y, -1.2, 1.2, 0), s: num(m.s, 0.01, 0.8, 0.08) }));
    else if ((m.k === "path" || m.k === "fig") && Array.isArray(m.pts) && m.pts.length > 2) out.marks.push({ k: m.k, pts: m.pts.slice(0, 40).map((q) => [num(q && q[0], -1.3, 1.3, 0), num(q && q[1], -1.3, 1.3, 0)]) });
  }
  return out;
}

/* ---------------------------------------------------------------
   Which ring is joined to which, and which mark belongs to which ring
   --------------------------------------------------------------- */
function parse(page, warn) {
  const rings = page.marks.filter((m) => m.k === "ring").map((m) => ({ ring: m, sigs: [], signs: [], path: null, fig: null, kids: [], parent: null }));
  if (!rings.length) return null;
  rings.sort((a, b) => b.ring.r - a.ring.r);
  /* A ring across a rim is joined to it: *then*. Where it touches two, it belongs to the rim that passes nearest its middle, or six rings in a row would
     read as three deep, each brushing its grandparent. A ring wholly inside another, touching nothing, is shut in it: *within*. */
  const joined = [rings[0]], rest = new Set(rings.slice(1));
  while (rest.size) {
    let from = null, to = null, best = Infinity, shut = false;
    for (const c of rest) for (const P of joined) { const d = Math.hypot(c.ring.x - P.ring.x, c.ring.y - P.ring.y), gap = Math.abs(d - P.ring.r); if (gap <= c.ring.r + P.ring.r * 0.05 && gap < best) { best = gap; from = P; to = c; } }
    if (!to) for (const c of rest) for (const P of joined) if (Math.hypot(c.ring.x - P.ring.x, c.ring.y - P.ring.y) < P.ring.r - c.ring.r && P.ring.r - c.ring.r < best) { best = P.ring.r - c.ring.r; from = P; to = c; shut = true; }
    if (!to) break; to.parent = from; to.within = shut; from.kids.push(to); joined.push(to); rest.delete(to);
  }
  if (rest.size) warn.push("A ring that touches no other ring says nothing. Let it touch the rim, or lie wholly inside.");
  // a joined ring's place clockwise from the top is its turn
  for (const j of joined) j.kids.sort((a, b) => turn(j.ring, a.ring) - turn(j.ring, b.ring));
  let stray = 0; warn.loose = rest.size;
  for (const m of page.marks) {
    if (m.k === "ring") continue;
    let x = m.x, y = m.y;
    if (m.pts) { x = y = 0; for (const p of m.pts) { x += p[0]; y += p[1]; } x /= m.pts.length; y /= m.pts.length; }
    const home = homeOf(joined, m, x, y);
    if (!home) { stray++; continue; }
    if (m.k === "sig") home.sigs.push(m); else if (m.k === "sign") home.signs.push(m); else home[m.k] = m;
  }
  warn.stray = stray; if (stray) warn.push(stray === 1 ? "One mark lies outside every ring and is only ink." : stray + " marks lie outside every ring and are only ink.");
  return begun(joined);
}
/* Nobody does anything over there without first doing something here (law 9). A ring that says only *where* is that something: it is the caster's own, it is read first whatever its size, and what is joined to it opens where it reached to.
 * It is folded away here: `far` on a ring is how it was reached, `first` the ring that did it, and `also` whatever else hung from the same one. What runs the page never sees an empty ring. */
const PLACES = { afar: 1, above: 1 }, reaches = (j) => !j.sigs.length && !j.path && !j.fig && !j.within && j.signs.length > 0 && j.signs.every((s) => PLACES[s.id]), farOf = (j) => { const o = {}; for (const s of j.signs) o[s.id] = (o[s.id] || 0) + signPower(s, j.ring); return o; };
const own = (j) => j.sigs.length > 0 || j.signs.some((s) => s.id === "release" || s.id === "absorb"); // it can begin a sentence
function begun(joined) {
  let root = joined[0]; const deep = (j) => (j.parent ? deep(j.parent) + 1 : 0), shut = (j) => !!j && (j.within || shut(j.parent)), first = joined.filter((j) => reaches(j) && (j.parent ? own(j.parent) && !shut(j) : j.kids.some((k) => !k.within && own(k)))).sort((a, b) => deep(a) - deep(b))[0];
  if (first) {
    for (let j = first, p = j.parent; p;) { const up = p.parent; p.kids.splice(p.kids.indexOf(j), 1); j.kids.push(p); p.parent = j; j = p; p = up; } first.parent = null;
    const l = first.kids.slice().sort((a, b) => own(b) - own(a) || b.ring.r - a.ring.r), far = farOf(first); for (const k of l) { k.far = far; k.parent = null; } root = l[0]; root.first = first; root.also = l.slice(1);
  }
  (function go(j) { j.kids = j.kids.flatMap((k) => (reaches(k) && k.kids.length ? k.kids.map((q) => Object.assign(q, { far: farOf(k), via: k, parent: j })) : [k])); j.kids.sort((a, b) => turn(j.ring, a.ring) - turn(j.ring, b.ring)); j.kids.forEach(go); (j.also || []).forEach(go); })(root); return root;
}
/** The marks of the caster's own ring, if there is one: it is written before the rest (pen.js). */
export function firstOf(page) { const root = parse(page, []); return root && root.first ? [...root.first.signs, root.first.ring] : []; }
/**
 * Which ring a mark is in. Where only one ring has it, that one; where joined rings overlap, the one it was made for: the one it is the right size for, and
 * lies in the right part of (a sigil in the middle, a sign near the rim). Or a small ring hung at the top of a page would steal its Throw.
 */
function homeOf(joined, m, x, y) {
  const d = (j) => Math.hypot(x - j.ring.x, y - j.ring.y) / j.ring.r; let l = joined.filter((j) => d(j) < 1.06); if (l.length < 2) return l[0] || null;
  for (const j of l.slice()) for (let q = j; q.parent; q = q.parent) if (q.within) l = l.filter((k) => k !== q.parent); // what is drawn in a shut ring is that ring's
  const least = Math.min(...l.map((j) => j.ring.r)), sig = m.k === "sig", fits = (j) => (m.s ? Math.abs(Math.log(m.s / (j.ring.r * (sig ? 0.3 : 0.17)))) : 0) + (sig || !m.s ? Math.max(0, d(j) - 0.3) : Math.abs(d(j) - 0.74) * 0.8) + (j.ring.r > least * 1.05 ? 0.12 : 0);
  return l.reduce((a, j) => (fits(j) < fits(a) ? j : a));
}
const turn = (P, m) => { const a = Math.atan2(m.x - P.x, -(m.y - P.y)); return a < 0 ? a + Math.PI * 2 : a; };

/** How sharp a freehand outline is, how long for its width, and the outline itself about its middle, longest side 2. */
export function figureOf(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
  const k = 2 / Math.max(x1 - x0, y1 - y0, 1e-6), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const out = pts.map((p) => [(p[0] - cx) * k, (p[1] - cy) * k]); { const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]); for (let i = Math.max(4, Math.floor(out.length * 0.75)); i < out.length; i++) if (far(out[i], out[0]) < 0.14) out.length = i; for (let i = out.length - 1; i > 0 && out.length > 4; i--) if (far(out[i], out[i - 1]) < 0.05) out.splice(i, 1); } /* where the pen was lifted is not a corner */ const n = out.length;
  let tip = Math.PI;
  for (let i = 0; i < n; i++) {
    const a = out[(i + n - 1) % n], b = out[i], c = out[(i + 1) % n];
    const ux = a[0] - b[0], uy = a[1] - b[1], vx = c[0] - b[0], vy = c[1] - b[1], l = Math.hypot(ux, uy) * Math.hypot(vx, vy);
    if (l > 1e-6) tip = Math.min(tip, Math.acos(clamp((ux * vx + uy * vy) / l, -1, 1)));
  }
  return { pts: out, sharp: clamp(1.25 - tip / 1.7, 0, 1), open: isOpen(pts) };
}

/* ---------------------------------------------------------------
   One ring: seven answers
   --------------------------------------------------------------- */
const FORMS = ["lance", "edge", "wall", "dome", "mist", "pillar", "serpent", "wheel", "fangs", "breath", "noose"];
/** Forms that go about by themselves (shapes.js). */
export const SELF = { fangs: 1, breath: 1, noose: 1 };
const WHENS = ["strike", "swing", "hurt", "touch", "brink", "pulse"];

/* A joined ring's When asks about the magic it hangs from. What has no such moment has nothing to ask. */
const ASKS = { strike: "hits somebody", touch: "has somebody near it", hurt: "is struck", brink: "is nearly spent", pulse: "lasts", swing: "begins to fall" };
/** What is left of a thing, and can be handed on, when it ends: the ground takes some of what lands, and a burst leaves little. */
export const leftOf = (N, landed) => (N.burst ? 0.25 : landed ? (N.shatter ? 0.2 : 0.4) : 1);
export const TOLL = 0.9, INDOORS = 0.7; // what has been kept to the end of its time is stale, and is what Release would have found there (section 12)
/** On a page about what is inside, the page is you, seen from behind: a ring with no sigil hung at the top is your head, at the foot your feet, right the blade, left what is on your shoulders. */
export const placeOn = (P, R) => { const x = R.x - P.x, y = R.y - P.y; return Math.abs(x) > Math.abs(y) ? (x > 0 ? "weapon" : "cloak") : y < 0 ? "head" : "feet"; };

function node(j, depth, warn, bill, up) {
  const R = j.ring, has = {}, at = {};
  for (const s of j.signs) { const p = signPower(s, R); has[s.id] = (has[s.id] || 0) + p; (at[s.id] = at[s.id] || []).push([s, p]); }
  if (j.far) for (const k in j.far) has[k] = (has[k] || 0) + j.far[k];
  // what is shut inside has no shape and goes nowhere: these are ink there, and are not charged for
  const idle = has.vessel ? ["shatter", "seek", "orbit", "tie", "turn", "above", "mercy", "around", "burst", "vast", "each", ...FORMS].filter((k) => has[k]).map((k) => { delete has[k]; delete at[k]; return SIGNS[k].name; }) : [];

  // what
  const mix = Object.assign({}, NOTHING), inv = (at.invert || []).slice();
  const weights = j.sigs.map((g) => ({ g, w: sigPower(g, R), sign: 1 }));
  for (const [s] of inv) { let best = null, d = 9; for (const q of weights) { const e = Math.hypot(q.g.x - s.x, q.g.y - s.y); if (e < d) { d = e; best = q; } } if (best) best.sign *= -1; else warn.push("Invert needs a sigil to turn over."); }
  // a sigil with Turn beside it is late: `mix` is what it will be, `from` what it sets out as
  const late = new Set(); let lateBy = 0;
  for (const [s, p] of at.turn || []) { let best = null, d = 9; for (const q of weights) { const e = Math.hypot(q.g.x - s.x, q.g.y - s.y); if (e < d && !late.has(q)) { d = e; best = q; } } if (best && weights.length - late.size > 1) { late.add(best); lateBy = Math.max(lateBy, p); } else warn.push("Turn needs a second sigil to come in late."); }
  const FM = Object.assign({}, NOTHING); for (const q of weights) if (!late.has(q)) FM[q.g.id] += q.w * q.sign;
  let sig = 0;
  for (const q of weights) { mix[q.g.id] += q.w * q.sign; sig += q.w; }
  const bare = !sig;
  // a joined ring with no sigil has nothing of its own to say what of, and goes on with what the last one leaves (law 8)
  const carry = bare && !!up && !has.release && !has.absorb;
  const M = carry ? up.mix : normal(mix), sub = substance(M);

  // how much
  const draw = carry ? 0 : has.draw || 0, take = carry ? 0 : has.take || 0;
  if (carry && (has.draw || has.take)) warn.push("A ring with no sigil pours nothing of its own. Draw and Take want a sigil.");
  const Q = carry ? Math.max(0.3, up.each * up.left * TOLL * R.r * R.r / up.bare * (has.vessel && !up.vessel ? 0.78 : 1)) : 10 * Math.pow(R.r / 0.5, 2) * (bare ? 0.5 : Math.pow(sig, 0.7)) * (1 + 0.7 * draw);
  const n = has.many ? clamp(Math.round(1 + 2 * has.many), 2, 9) : 1;
  const each = n > 1 ? Q * 1.15 / n : Q;

  // what form
  const forms = FORMS.filter((f) => has[f]);
  if (forms.length > 1) warn.push("Two forms in one ring: the larger wins.");
  let form = forms.sort((a, b) => has[b] - has[a])[0] || "orb";
  let fig = null;
  if (j.fig && !has.vessel) { fig = figureOf(j.fig.pts); if (!STANCE[form]) { if (form !== "orb") warn.push(SIGNS[form].name + " does not say how a figure stands, so it flies as drawn. Wall, Pillar and Mist do."); form = "figure"; } }
  // what is shut within it is made first, for it has to be carried
  const inner = [], kept = []; for (const k of j.kids) if (k.within && k.sigs.length) inner.push([k, node(k, depth + 1, warn, kept, null)]);
  const cargo = inner.reduce((a, [, k]) => a + (k.vessel ? 0 : k.mass * k.n), 0);
  const dense = sub.dens * (1 + 0.35 * draw), mass = Math.max(0.2, each * dense), c = Math.cbrt(each / 10);
  const swell = 1.35 - 0.4 * Math.min(1, dense / 2.5), fs = form === "orb" ? 1 : Math.max(0.6, has[form] || 1);
  /* Vast: no more stuff, only further apart. What flies is as large as the sign says; what stands or spreads was large already, and grows by the root of it. */
  const vast = has.vast ? form === "orb" || form === "lance" || form === "edge" || form === "figure" ? 1 + has.vast : Math.sqrt(1 + has.vast) : 1;
  const size = Math.min(VAST, vast) * (form === "mist" ? 2.3 * c * fs : form === "dome" ? 2.0 * c * fs : form === "wall" ? 2.3 * c * fs : form === "pillar" ? 1.0 * c * fs : form === "wheel" ? 0.55 * c * fs : form === "fangs" ? 0.3 * c * fs : form === "breath" ? 0.7 * c * fs : form === "noose" ? 0.9 * c * fs : (form === "figure" ? 0.55 : 0.27) * c * swell);
  const sharp = form === "lance" ? 1 : form === "edge" ? 0.8 : form === "figure" ? fig.sharp : form === "serpent" ? 0.45 : form === "fangs" ? 0.95 : form === "wheel" ? 0.5 : 0.1;

  // where
  const where = has.afar ? "aim" : has.vessel ? "vessel" : "hand";
  const height = has.above ? 8 * Math.pow(has.above, 1.9) : 0;
  const around = !!has.around;

  // how it moves: throws are vectors, and vectors add
  let vx = 0, vy = 0, paid = 0;
  for (const [s, p] of at.throw || []) { const a = turn(R, s); vx += Math.sin(a) * p; vy += Math.cos(a) * p; paid += p; }
  const push = Math.hypot(vx, vy), cancelled = paid > 0.5 && push < 0.2;
  const speed = push >= 0.2 ? Math.min(MAX_SPEED, Math.sqrt(2 * THROW_J * push / (mass + cargo))) : 0;
  const hold = !!has.hold || cancelled || !!j.path || !!has.orbit || form === "wall" || form === "pillar" || form === "dome" || !!SELF[form] || (form === "mist" && !height);
  const aim = push >= 0.2 ? [vx / push, vy / push] : [0, 1];

  // how long
  const vessel = !!has.vessel, bind = has.bind || 0;
  const wait = (has.wait || 0) * 0.9, gather = (has.gather || 0) * 1.6;
  const sips = has.absorb && !speed && (form === "orb" || form === "mist"); // an open mouth keeps what it takes in as long as a vessel would
  const life = vessel || sips ? 12 + bind * 24 : form === "fangs" ? 1.6 + bind : form === "breath" ? 1.5 + bind * 2.5 : form === "noose" ? 1.4 + bind * 1.6 : (form === "mist" ? 3 : hold || speed === 0 ? 2.5 : 5) + bind * 8;

  const N = {
    depth, mix: M, bare, sub: null, name: sub.name, key: sub.key, Q: each, total: n > 1 ? Q * 1.15 : Q, n, mass, size, form, sharp,
    fig: fig ? fig.pts : null, open: !!fig && fig.open && form !== "figure", carry, indoor: !!up && up.vessel, share: carry ? R.r * R.r / up.bare : 0, within: !!j.within, to: carry && has.vessel && up.vessel ? placeOn(up.ring, R) : "", times: 1, where, height, around, aim, speed, hold, seek: has.seek || 0, orbit: has.orbit || 0,
    path: j.path && !vessel ? pathOf(j.path.pts, R) : null, life, wait, gather, power: 1 + gather * 0.1, burst: has.burst || 0, from: late.size ? normal(FM) : null, late: late.size ? clamp(lateBy, 0.4, 2.5) : 0, shatter: has.shatter ? clamp(Math.round(2 + has.shatter * 2.4), 3, 8) : 0, tie: has.tie || 0, mercy: !!has.mercy, vast: Math.min(VAST, vast), each: 0,
    vessel, release: has.release || 0, absorb: has.absorb || 0, take: take > 0, when: null, every: 0, kids: [], also: [], reach: !!j.first, cross: (where === "aim" || height > 0) && !j.far && !warn.reached
  };
  const several = n > 1 || around && form !== "dome" && form !== "mist"; if (has.each) { if (several) N.each = clamp(0.16 * has.each, 0.06, 0.6); else warn.push("Each wants more than one to send. Put Many or Around beside it."); }
  const when = WHENS.filter((w) => has[w]).sort((a, b) => has[b] - has[a])[0];
  if (when) { N.when = when; if (when === "pulse") N.every = clamp(2.2 / has.pulse, 0.6, 5); }
  if (when && up) {
    const why = when === "swing" && !up.falls ? "What it hangs from never falls" : "";
    if (why) { warn.push(why + ", so " + SIGNS[when].name + " has nothing to ask, and it runs at once."); N.when = null; } else if (when === "pulse") N.times = clamp(Math.floor(up.life * 0.98 / N.every), 1, 6);
  }

  // the bill
  const line = (what, v) => { if (Math.abs(v) >= 0.05) bill.push({ what, v, depth }); return v; };
  let cost = carry ? 0 : line((take ? "taken " : "") + sub.name, N.total * (take ? 0.4 : 1));
  if (paid) cost += line("throwing", THROW_MANA * paid);
  if (height) cost += line("height", Math.min(40, mass * n * GRAVITY * height / 1100));
  if (vessel || sips) cost += line("keeping it in", N.total * Math.max(0, life - (carry && vessel ? 0 : 12)) / 50); // what is only moved from room to room has had its first twelve seconds
  else if (life > 5 || (hold && life > 2.5 && form !== "noose" && form !== "fangs")) cost += line("lasting", N.total * 0.1 * (life - 2));
  if (N.seek) cost += line("seeking", N.total * 0.17);
  if (N.orbit) cost += line("circling", N.total * 0.1);
  if (N.path) cost += line("the path", N.total * 0.1);
  if (N.late) cost += line("turning", N.total * 0.15);
  if (has.vast) cost += line("the size of it", N.total * 0.2 * Math.min(3, has.vast));
  if (N.shatter) cost += line("breaking", N.total * 0.25);
  if (N.tie) cost += line("the strand", N.total * 0.15);
  if (N.mercy) cost += line("mercy", N.total * 0.1);
  if (N.release) cost += line("the open door", has.release >= 1.5 ? 4 : 1);
  if (N.absorb) cost += line("the shut door", N.total * 0.2);
  if (gather) cost += line("gathering", -cost * Math.min(0.5, gather / 8));

  // what comes after. Rings with no sigil share what this one leaves, by how large they are drawn
  const falls = !hold && !vessel, after = { mix: M, each, vessel: vessel || drinksUp(N), ring: R, left: vessel || drinksUp(N) ? INDOORS : leftOf(N, speed > 0 || falls), bare: j.kids.reduce((a, k) => a + (k.sigs.length ? 0 : k.ring.r * k.ring.r), 0) || 1, life, shut: vessel || drinksUp(N), falls: vessel || drinksUp(N) || falls && form !== "wheel" };
  const made = new Map(inner); if (kept.length) bill.push(...kept);
  for (const k of j.kids) { const K = made.get(k) || node(k, depth + 1, warn, bill, after); N.kids.push(K); }
  if (j.within && when) warn.push("What is shut within waits for its shell to open, and asks nothing else."), N.when = null;
  // each ring's mana goes through that ring's own lines: past CROWD they heat, and take a share that grows
  N.own = cost; j.own = cost; const past = Math.max(0, cost - CROWD); N.crowd = past * past / (past + CROWD);
  const runs = N.kids.reduce((a, k) => a + k.cost * k.times, 0);
  N.cost = cost + runs * n; N.crowds = N.crowd + N.kids.reduce((a, k) => a + k.crowds * k.times, 0) * n;
  if (N.kids.some((k) => k.times > 1)) line("again and again", N.kids.reduce((a, k) => a + k.cost * (k.times - 1), 0));
  if (n > 1 && N.kids.length) line("each carries the next", runs * (n - 1));
  // how many things are in the world at once if everything goes off
  const copies = around && n < 6 && form !== "dome" && form !== "mist" ? 6 : n; N.bodies = (vessel ? 0 : copies + (N.shatter ? copies * N.shatter : 0)) + copies * N.kids.reduce((a, k) => a + k.bodies * k.times, 0);
  if (N.release && N.absorb) warn.push("A door cannot be open both ways. Put the second in a joined ring.");
  if (vessel) { if (j.fig) idle.push("a figure"); if (j.path) idle.push("a path"); if (idle.length) warn.push("What is shut inside has no shape and goes nowhere, so " + idle.join(", ") + (idle.length > 1 ? " do" : " does") + " nothing here. Put it on a joined ring."); }
  if (vessel && has.throw) warn.push("What is shut inside a vessel is not thrown. Take Vessel out, or join a second ring with Release.");
  if (bare && !carry && !N.release && !N.absorb && !N.kids.length) warn.push("No sigil: this is bare mana, which hardly touches the world.");
  return N;
}
/** Absorb with nothing standing up to be struck is a mouth, and leaves nothing outside. */
const drinksUp = (N) => !!N.absorb && !N.speed && (N.form === "orb" || N.form === "mist");
/** A drawn path about its ring's middle: x to the right, y ahead, longest reach 1. The first point is where it leaves from. */
function pathOf(pts, R) {
  const o = pts.map((p) => [(p[0] - pts[0][0]) / R.r, -(p[1] - pts[0][1]) / R.r]);
  let m = 0; for (const p of o) m = Math.max(m, Math.hypot(p[0], p[1]));
  return o.map((p) => [p[0] / (m || 1), p[1] / (m || 1)]);
}

/* ---------------------------------------------------------------
   The page
   --------------------------------------------------------------- */
/** How much a page asks of whoever carries it. */
export function strainOf(page, root) {
  let s = 0, rings = 0; if (root) (function go(j) { if (j.first || j.via) s -= 2; [...j.kids, ...(j.also || [])].forEach(go); })(root); /* a ring to reach with asks no more than the sign in it */
  for (const m of page.marks) s += m.k === "ring" ? (rings++ ? 2 : 1) : m.k === "sig" ? 0.6 : m.k === "sign" ? 1 : 1.5;
  return r1(s);
}
function untidy(page, root) {
  const all = []; (function go(j) { if (j.first || j.via) all.push(j.first || j.via); all.push(j); j.kids.forEach(go); (j.also || []).forEach(go); })(root);
  let q = 0, off = 0, mq = 0, mn = 0, shaky = 0; const own = page.marks.some((m) => m.ink || m.q === 0.98);
  for (const j of all) {
    q += j.ring.q;
    // weight either side of the line you aim along; a sign with a direction means to be where it is
    let side = 0, w = 0;
    for (const m of [...j.signs, ...j.sigs]) { if (m.id === "throw") continue; side += m.s * (m.x - j.ring.x) / j.ring.r; w += m.s; }
    for (const m of [...j.signs, ...j.sigs]) { const v = m.q == null ? 1 : m.q; mq += v; mn++; shaky += Math.max(0, 0.45 - v); } // a sigil or a sign that is only nearly right says only nearly that
    if (w) off += Math.abs(side / w) > 0.12 ? side / w : 0;
  }
  // a small ring badly drawn is a small danger: thumbs draw those worst, and little goes through them
  const sum = all.reduce((a, j) => a + (j.own || 0), 0) || 1, worst = Math.min(...all.filter((j) => j.own != null /* through a ring that only reaches, nothing is poured */).map((j) => (j.ring.q < 0.55 ? 0.55 - (0.55 - j.ring.q) * Math.min(1, Math.sqrt(1.4 * (j.own || 0) / sum) + 0.15) : j.ring.q)));
  return { q: q / all.length, off: off / all.length, worst, hand: mn ? mq / mn : 1, shaky, own };
}

/**
 * How likely a page is to get away from whoever says it, 0..1, and why (MAGIC.md, section 16). A shape that is only nearly right holds
 * only nearly all of what is poured into it, and the rest goes where it likes. A fair hand is quite safe: this begins where a page is plainly bad.
 */
export function hazard(u, warn) {
  const why = [], ring = Math.max(0, 0.55 - u.worst) * 1.15, lean = Math.max(0, Math.abs(u.off) - 0.2) * 1.3, ink = Math.min(0.4, (warn.stray || 0) * 0.07 + (warn.loose || 0) * 0.1), shake = Math.min(0.5, (u.shaky || 0) * 1.1), torn = warn.some((w) => w.startsWith("Two forms")) ? 0.1 : 0, many = Math.min(0.5, Math.max(0, (warn.bodies || 0) - BODIES) * 0.02);
  if (ring > 0.02) why.push("the ring is not round"); if (shake > 0.02) why.push("the signs are badly made"); if (lean > 0.02) why.push("it leans"); if (ink > 0.02) why.push("there is loose ink on it"); if (torn) why.push("it asks for two forms"); if (many) why.push("it asks for " + warn.bodies + " things at once"); return { risk: Math.round(clamp(ring + shake + lean + ink + torn + many, 0, 0.9) * 100) / 100, why };
}
/**
 * How true a page is, all told, 0..1, and how much of what it says it therefore does. Perfect does all of it. A good hand loses hardly
 * anything; after that it goes faster and faster, and below BREAKS there is no longer a sentence there to say.
 */
export const BREAKS = 0.2;
export function worthOf(u, warn) { const acc = clamp(u.q * 0.45 + u.hand * 0.45 + 0.1 * (1 - Math.min(1, Math.abs(u.off) * 1.5 + ((warn.stray || 0) + (warn.loose || 0)) * 0.12)), 0, 1); return { acc, does: acc >= 0.97 ? 1 : clamp(1 - Math.pow(1 - acc / 0.97, 1.3) * 1.15, 0.1, 1) }; }
/**
 * Read a page. { ok, root, when, vessel, strain, cost, time, bill, warn, text, lean, tidy }.
 * `cost` and `time` are before the caster's own nature is counted.
 */
export function compile(page) {
  const warn = [], bill = [];
  const root = parse(page, warn);
  if (!root) return { ok: false, warn: ["Draw a ring to close the sentence."], strain: strainOf(page), cost: 0, time: 0, bill, text: "An open page.", lean: 0, tidy: 0, risk: 0, acc: 0, does: 0, why: [] };
  warn.reached = !!root.first; const N = node(root, 0, warn, bill, null); for (const k of root.also || []) { const K = node(k, 0, warn, bill, null); N.also.push(K); N.cost += K.cost; N.crowds += K.crowds; N.bodies += K.bodies; } warn.bodies = N.bodies; const u = untidy(page, root);
  const waste = (1 - u.q) * 0.2 + (1 - u.hand) * 0.1 + Math.min(1, Math.abs(u.off) * 2) * 0.13;
  if (waste > 0.02) bill.push({ what: "spilled", v: N.cost * waste, depth: 0 });
  const plain = N.cost * (1 + waste), crowd = N.crowds * (1 + waste); if (crowd >= 0.05) bill.push({ what: "crowded lines", v: crowd, depth: 0 });
  const strain = strainOf(page, root), cost = r1(plain + crowd), H = hazard(u, warn), W = worthOf(u, warn); (function weaken(n) { n.power *= W.does; n.mass = Math.max(0.05, n.mass * W.does); n.kids.forEach(weaken); n.also.forEach(weaken); })(N); if (W.acc < BREAKS) { H.risk = 1; H.why.unshift("there is no reading it"); }
  const fine = u.own && u.q > 0.9 && u.hand > 0.9; // a page drawn true by somebody who took the trouble answers sooner
  const time = Math.round((0.22 + Math.min(1.2, plain * 0.008) + strain * 0.02 + N.gather) * (fine ? 0.88 : 1) * 100) / 100;
  return { ok: true, root: N, when: N.when, vessel: N.vessel, strain, cost, time, bill, warn, text: describe(N), lean: clamp(u.off, -1, 1), tidy: u.q, risk: H.risk, acc: Math.round(W.acc * 100) / 100, does: Math.round(W.does * 100) / 100, why: H.why, hand: u.hand, fine, parts: partsOf(N) };
}
/** What a page is made of, ring by ring: [mix, mana]. The land leans on each by itself. */
function partsOf(N) { const o = []; (function go(n, k) { o.push([n.mix, Math.max(0.01, n.own * k)]); for (const c of n.kids) go(c, k * n.n * c.times); for (const c of n.also) go(c, k); })(N, 1); return o; }
/** For the grimoire: which ring hangs on which, and how. [{ a, b, how: "then" | "within", n, when }], a and b the marks. */
export function joints(page) {
  const root = parse(page, []), o = [], has = (j, id) => j.signs.some((s) => s.id === id); if (root) (function go(j) { const by = (a, b) => o.push({ a: a.ring, b: b.ring, how: "then", n: 0, when: "", to: "" }); if (j.first) { by(j.first, j); for (const k of j.also) { by(j.first, k); go(k); } } j.kids.forEach((k, i) => { if (k.via) by(j, k.via); const w = k.signs.filter((s) => WHENS.includes(s.id)); o.push({ a: (k.via || j).ring, b: k.ring, how: k.within ? "within" : "then", n: j.kids.length > 1 ? i + 1 : 0, when: w.length ? w[0].id : "", to: !k.sigs.length && has(k, "vessel") && has(j, "vessel") ? placeOn(j.ring, k.ring) : "" }); go(k); }); })(root); return o;
}
/** The node a figure on the page belongs to, for showing how large it will be. */
export function figured(page, c) { const root = parse(page, []); let got = null; if (root && c && c.root) (function go(j, N) { if (j.fig && N && N.fig) got = got || { m: j.fig, N }; j.kids.forEach((k, i) => go(k, N && N.kids[i])); (j.also || []).forEach((k, i) => go(k, N && N.also[i])); })(root, c.root); return got; }
/** The substance of a node, looked up rather than carried, so a node can cross a wire as plain numbers. */
export const subOf = (N) => N.sub || (N.sub = substance(N.mix));
/** The node as another machine should get it. */
export function bareNode(N) { const o = Object.assign({}, N, { sub: null }); o.kids = N.kids.map(bareNode); o.also = (N.also || []).map(bareNode); return o; }

/* ---------------------------------------------------------------
   The page read back, in words
   --------------------------------------------------------------- */
const FORM_WORD = { orb: "an orb", lance: "a lance", edge: "a crescent edge", wall: "a wall", dome: "a dome", mist: "a cloud", pillar: "a pillar", serpent: "a serpent", wheel: "a wheel", fangs: "a row of fangs", breath: "a breath", noose: "a noose", figure: "a figure of your own drawing" };
const FORM_WORDS = { orb: "orbs", lance: "lances", edge: "crescent edges", wall: "walls", dome: "domes", mist: "clouds", pillar: "pillars", serpent: "serpents", wheel: "wheels", fangs: "rows of fangs", breath: "breaths", noose: "nooses", figure: "figures of your own drawing" };
const WHEN_WORD = { strike: "When the weapon lands a hit, ", swing: "Each time the weapon swings, ", hurt: "When something hurts you, ", touch: "It lies in wait. When something comes near, ", brink: "When you are nearly dead, ", pulse: "" };
const NUM = ["", "", "two", "three", "four", "five", "six", "seven", "eight", "nine"];

const INSIDE = { strike: "whoever holds it hits somebody", touch: "somebody comes near whoever holds it", hurt: "whoever holds it is struck", brink: "it is nearly spent", swing: "whoever holds it begins to fall" }, ON = { head: "the helm", feet: "the boots", weapon: "the blade", cloak: "the cloak" };
export function describe(N) {
  let t = "";
  if (N.when && N.indoor && N.when !== "pulse") t += `When ${INSIDE[N.when]}, `;
  else if (N.when && N.depth) t += N.when === "pulse" ? `Every ${r1(N.every)} seconds while that lasts, ` : `When that ${ASKS[N.when]}, `;
  else if (N.when) t += N.when === "pulse" ? `Every ${r1(N.every)} seconds, ` : WHEN_WORD[N.when];
  if (N.gather) t += `after gathering for ${r1(N.gather)} seconds, `;
  const kg = N.mass >= 10 ? Math.round(N.mass) + " kg" : r1(N.mass) + " kg";
  if (N.absorb && !N.speed && (N.form === "orb" || N.form === "mist") && !N.release) return cap(t + `takes in ${N.bare ? "whatever is loose" : "what " + N.name + " there is"} within ${Math.round(3 + 2.5 * N.absorb)} m, up to ${Math.round(N.total * (N.bare ? 5 : 2.5))} of mana, and keeps seven tenths of it inside for ${Math.round(Math.max(12, N.life))} seconds.`);
  if (N.release && N.vessel) return cap(t + `pours ${N.release >= 1.5 ? "every other room" : N.release < 0.95 ? "part of what is stored" : "what is stored"} into the thing this is drawn on${N.bare ? "" : ", with " + N.name}.`);
  if (N.release && N.vessel === false && N.bare) t += `lets out ${N.release >= 1.5 ? "everything stored, from every room," : N.release < 0.95 ? "part of what is stored" : "what is stored inside"} as ${FORM_WORD[N.form]}`;
  else if (N.vessel) {
    const v = virtue(substance(N.mix), N.Q), got = Object.keys(VIRTUES).filter((k) => v[k] > (k === "regen" ? 0.2 : 0.03)).sort((a, b) => v[b] / (b === "regen" ? 3 : 1) - v[a] / (a === "regen" ? 3 : 1)).slice(0, 3);
    t += `shuts ${N.carry ? "what is left of it" : N.name} inside ${ON[N.to] || (N.where === "aim" ? (N.when === "strike" ? "whoever that is" : "what you aim at, or you,") : "the vessel")} for ${Math.round(N.life)} seconds`;
    if (got.length) t += ": in a body, " + got.map((k) => VIRTUES[k][0].toLowerCase() + " +" + (k === "regen" ? r1(v[k]) : Math.round(v[k] * 100) + "%")).join(", ");
  } else {
    const S = N.form !== "figure" && shapeOf(N), m = S && N.size * S.k, how = (N.n > 1 ? `${NUM[N.n]} ${FORM_WORDS[N.form]}` : FORM_WORD[N.form]), shape = S ? (S.fence ? " along the line you drew" : " in the shape you drew") + (N.form === "wall" && doorway(S.R, 0.9 / m, 1.9 / m) ? ", with a way through it" : "") : "";
    t += N.carry ? `${N.when === "pulse" ? "a share of what is left of it" : "what is left of it"} ${N.n > 1 ? "parts into" : "goes on as"} ${how}${shape}, about ${kg}${N.n > 1 ? " each" : ""}` : `${N.take ? "takes" : "makes"} ${how} of ${N.from ? substance(N.from).name + " that turns to " + N.name : N.name}${shape}, ${kg}${N.n > 1 ? " each" : ""}`;
    if (N.where === "aim") t += N.reach ? ", where you have reached to" : N.cross ? ", in your hand, and sends it where you aim" : ", where you aim";
    if (N.height) t += `, ${Math.round(N.height)} m up`;
    if (N.around) t += ", on every side";
    if (SELF[N.form]) t += { fangs: ", coming up out of the ground", breath: ", pouring from the hand", noose: ", drawing shut" }[N.form]; else if (N.speed) { const [x, y] = N.aim; t += `, thrown ${y < -0.7 ? "behind you" : x < -0.7 ? "left" : x > 0.7 ? "right" : x < -0.3 ? "ahead to the left" : x > 0.3 ? "ahead to the right" : "ahead"} at ${Math.round(N.speed)} m/s`; }
    else if (N.path) t += ", flying the path you drew";
    else if (N.orbit) t += ", circling";
    else if (N.hold) t += ", held";
    else if (N.height) t += ", falling";
    if (N.each) t += `, one every ${N.each < 0.1 ? "twentieth of a second" : r1(N.each) + " seconds"}`;
    if (N.seek) t += ", seeking";
    if (N.hold && N.form !== "fangs" || N.life > 5) t += `, for ${r1(N.life)} seconds`;
    if (N.burst) t += ", bursting at the end";
    if (N.shatter) t += `, breaking into ${NUM[N.shatter]} where it lands`;
    if (N.tie) t += ", tied to the last you tied";
    if (N.mercy) t += ", sparing friends";
    if (N.absorb) t += "; what it stops becomes strength";
  }
  t += ".";
  t = t[0].toUpperCase() + t.slice(1);
  for (const k of N.kids) t += (k.when ? " " : k.within ? " Shut inside, and out however that ends: " : N.vessel ? (k.carry ? " When its time is out, " : " With it, ") : N.hold && !N.speed || N.form === "mist" ? " When it ends, " : " Where it lands, ") + (k.when ? describe(k) : lower(describe(k)));
  for (const k of N.also || []) t += " At the same time, " + lower(describe(k));
  return t;
}
const cap = (s) => s[0].toUpperCase() + s.slice(1), lower = (s) => s[0].toLowerCase() + s.slice(1);

/* ---------------------------------------------------------------
   Writing a page in code: the primer the mentor gives you, and the checks
   --------------------------------------------------------------- */
/**
 * write("Name", { r, sig: "f" | [["f", 1], …], signs: [["throw", degrees, strength], …], kids: [[degrees, spec], …], path, fig })
 * `first`: ["afar", 0 | how high] is the ring the caster reaches with. It is hung on the rim of the first of the others, at the foot, or as near there as nothing is in the way.
 * A kid sits with its middle on the rim, `degrees` round, or wherever its own `at: [x, y]` says. Degrees run clockwise from the top of the page. Sigils sit in the middle, signs two thirds out.
 */
export function write(name, spec) {
  const page = emptyPage(name);
  (function ring(s, x, y) {
    const r = s.r || 0.5;
    page.marks.push({ k: "ring", x, y, r, q: s.q || 1 });
    const sig = typeof s.sig === "string" ? [...s.sig].map((e) => [e, 1]) : s.sig || [];
    sig.forEach((g, i) => { const off = sig.length > 1 ? r * 0.26 : 0, a = i / sig.length * Math.PI * 2 + (sig.length === 2 ? Math.PI / 2 : 0);
      page.marks.push({ k: "sig", id: g[0], x: x + Math.sin(a) * off, y: y - Math.cos(a) * off, s: r * 0.3 * (g[1] || 1) * (sig.length > 1 ? 0.72 : 1) }); });
    for (const g of s.signs || []) { const a = g[1] * Math.PI / 180, d = r * (g[3] || 0.76); page.marks.push({ k: "sign", id: g[0], x: x + Math.sin(a) * d, y: y - Math.cos(a) * d, s: r * 0.17 * (g[2] || 1) }); }
    if (s.path) page.marks.push({ k: "path", pts: s.path.map((p) => [x + p[0] * r, y + p[1] * r]) });
    if (s.fig) page.marks.push({ k: "fig", pts: s.fig.map((p) => [x + p[0] * r * 0.3, y + p[1] * r * 0.3]) });
    for (const [deg, kid] of s.kids || []) { const a = deg * Math.PI / 180; ring(kid, ...(kid.at || [x + Math.sin(a) * r, y - Math.cos(a) * r])); }
  })(spec, spec.x || 0, spec.y || 0);
  if (spec.first) {
    const R = page.marks.filter((m) => m.k === "ring"), A = R[0], r = clamp(A.r * 0.3, 0.13, 0.19), free = (x, y, far) => Math.abs(x) + r < 1.06 && Math.abs(y) + r < 1.06 && R.every((q) => q === A || Math.hypot(x - q.x, y - q.y) - q.r > r + q.r * 0.05 + far); let at = null;
    for (const far of [0.05, 0]) for (const deg of [180, 200, 160, 220, 140, 240, 120, 260, 100, 280, 80, 300, 60, 320, 40, 340, 20, 0, 135, 225, 45, 315]) { const a = deg * Math.PI / 180, x = A.x + Math.sin(a) * (A.r + r * 0.8), y = A.y - Math.cos(a) * (A.r + r * 0.8); if (!at && free(x, y, far)) at = [x, y]; }
    if (!at) throw new Error("no room to reach: " + name); const [x, y] = at, [k, up] = spec.first, s = r * 0.17; page.marks.push({ k: "ring", x, y, r, q: spec.q || 1 });
    if (k) page.marks.push({ k: "sign", id: k, x, y: y - (up ? r * 0.36 : 0), s: s * (up ? 1.7 : 2.6) }); if (up) page.marks.push({ k: "sign", id: "above", x, y: y + (k ? r * 0.42 : 0), s: s * up });
  }
  return page;
}
/** The same sentence as it is properly said: whatever its first ring says of where, said beforehand in a ring of its own. */
export function reaching(spec) { const l = spec.signs || [], far = l.some((g) => g[0] === "afar"), up = l.reduce((a, g) => a + (g[0] === "above" ? g[2] || 1 : 0), 0); return far || up ? Object.assign({}, spec, { first: [far ? "afar" : "", up], signs: l.filter((g) => !PLACES[g[0]]) }) : spec; }
