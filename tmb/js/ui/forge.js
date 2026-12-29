/* forge.js — the grimoire: where a page is drawn, read back, and kept; and the air, where one is drawn in a hurry.
 *
 * Magic Circles' and Magic Sandbox's spellbooks snap a finger to twelve dots. Here the hand is free: a line goes down as
 * ink, a round one becomes a ring, the rest are matched against every sigil and sign (recognize.js) once the pen has been
 * still a moment. What was drawn stays, tidied (magic/hand.js), and how true
 * it is counts. Whatever cannot be read says so and fades. There are a compass and a ruler to draw against, here and on the
 * air, and nothing that draws for you: there was a stamp once, and it took the drawing out of drawing.
 *
 * The page is compiled again at every change, so the sentence beside it is what the world would do now.
 *
 * A page is on something (scripts.js). A new one uses up a blank canvas with its first mark, and how good the canvas is says how
 * much can be drawn on it. With none, there is a slate: everything works on it and nothing is kept. A Magic Script somebody else
 * wrote opens too, as faint as it is, and cannot be drawn on. */
import { S, emit } from "../state.js"; import { unlock } from "../input.js"; import * as H from "../hero.js"; import { room, free as freeIn } from "../focus.js"; import { save } from "../save.js"; import { toApp, appRect } from "../orient.js";
import { SIGILS, SIGNS, QUESTIONS, ELEMENTS, svgOf } from "../magic/signs.js"; import { recognize, ringOf, bounds, simplify, split, lone } from "../magic/recognize.js"; import { refine, refineRing, strokesOf, laid, roundOf, trueness, lay, hold, swung, reads, drawTool } from "../magic/hand.js"; import { compile, cleanPage, emptyPage, joints, figured, write } from "../magic/compile.js"; import { shapeOf } from "../magic/outline.js"; import { substance } from "../magic/substance.js"; import { PRIMER } from "../magic/primer.js"; import { holds, nameOf, SLOTS, ownScript, canvasOf } from "../items.js"; import { CANVAS, RANK, RANKS, rankOf, taleOf, pageOf, legible, strange, deep as groove } from "../scripts.js"; import { inkOn, picture } from "../paper.js"; import { h, esc, clamp, TAU } from "../util.js";

const IDLE = 700, INK = "#3a2618", GOLD = "#b8862d";
let item = null, cloth = null, sealed = false, stale = true; // the script that is open; or the make of canvas a new one would go on; and whether its lines can be moved
let root = null, cv = null, cx = null, el = {}, shown = false, tool = "draw", G = null, laying = null, lines = true, shownAs = null, page = null, sel = null, undo = [], redo = [], side = "signs", lesson = null, raf = 0, saveT = 0, comp = null, note = { t: 0, s: "" };
const settle = new WeakMap(); let held = false, full = false, looked = "",  ghosts = [], ink = null, pend = [], pendT = 0, drag = null, lastInk = 0;
/* What a thing will carry in your hands: its own, and what the ring on them adds. */ const bears = (i) => Math.round((holds(i) + H.stats.bears) * 10) / 10;
const now = () => performance.now(), T = (m) => (m.k === "sig" ? SIGILS[m.id] : SIGNS[m.id]), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const isOpen = () => shown;
const say = (s) => { note = { t: now(), s }; if (el.note) el.note.textContent = s; };
const fresh = () => Object.assign(emptyPage("Untitled page"), { id: "p" + Date.now().toString(36) });
const rings = (p) => p.marks.filter((m) => m.k === "ring");
const home = (p, x, y) => { let b = null; for (const r of rings(p)) if (Math.hypot(x - r.x, y - r.y) < r.r * 1.06 && (!b || r.r < b.r)) b = r; return b; };

/* ---------------------------------------------------------------
   Reading strokes: shared by the page and the air
   --------------------------------------------------------------- */
/** Strokes to a mark, or a reason. A bar drawn late across a triangle still makes it air or earth. */
function read(p, strokes) {
  const b = bounds(strokes);
  if (strokes.length === 1 && b.h < b.w * 0.35) for (const m of p.marks) if (m.k === "sig" && (m.id === "f" || m.id === "w") && Math.hypot(b.cx - m.x, b.cy - m.y) < m.s * 0.9 && b.w > m.s * 0.6) return { bar: m };
  if (b.size < 0.03) return { why: "Too small to read." };
  const r = recognize(strokes); if (r) return { mark: refine(r.k, r.id, strokes) };
  const o = strokes.length === 1 && ringOf(strokes[0], 0.1); return { why: o && !o.closed ? "That ring is not closed." : "The ink does not hold: no sign looks like that." };
}
/** The bar that makes a triangle air or earth goes with it. */
function barred(m, g) { const n = refine("sig", m.id === "f" ? "a" : "e", [...laid(m), ...g]); m.id = n.id; m.q = n.q; m.ink = n.ink; m.x = n.x; m.y = n.y; m.s = n.s; return m; }
/** A ring at once, if that is what one stroke is. */
function asRing(s, min) { const r = ringOf(s, min); if (!r) return null; if (r.closed) return refineRing(r, s); return r.r > 0.3 && r.gap < 1.3 ? "open" : null; }
/* Is this stroke the start of another mark? When it begins well away from the last one; or anywhere outside it, if the last
   was a single closed shape, which is finished whatever the clock says: people draw a triangle and an arrow in one breath. */
const far = (g, s) => { const b = bounds(g), o = Math.max(b.x0 - s[0], s[0] - b.x1, b.y0 - s[1], s[1] - b.y1), q = g[0], shut = g.length === 1 && q.length > 3 && dist(q[0], q[q.length - 1]) < b.size * 0.25; return o > (shut ? 0.03 : b.size * 0.45 + 0.05); };

function put(m, strokes) { settle.set(m, { t: now(), strokes }); page.marks.push(m); }
function flush(soft) {
  if (!pend.length || !page) return; const g = pend, r = read(page, g); if (soft && g.some((s) => s.tool) && (r.why || (r.bar || r.mark).q < 0.55)) { pendT = Infinity; say("Not a sign yet. Go on."); return; } /* laid out with a ruler, a sign takes a while: it is left lying there until it is something */ pend = [];
  if (r.why) { ghosts.push({ t: now(), strokes: g }); say(r.why); return; }
  mark(); if (r.bar) { barred(r.bar, g); settle.set(r.bar, { t: now(), strokes: g }); say(SIGILS[r.bar.id].name + ". " + trueness(r.bar.q)); } else { put(r.mark, g); say(T(r.mark).name + ". " + trueness(r.mark.q)); } changed();
}
const snap = () => JSON.stringify(page.marks);
/** Remember the page before changing it. */
function mark() { undo.push(snap()); if (undo.length > 60) undo.shift(); redo.length = 0; }
function back(from, to) { if (!from.length) return; to.push(snap()); page.marks = JSON.parse(from.pop()); sel = null; changed(); }
function changed() {
  comp = compile(page); tree(); readout(); clearTimeout(saveT); saveT = setTimeout(store, 300);
  if (lesson === "fire" && comp.ok && comp.root.mix.f > 0.4 && comp.root.speed > 0) { const p = Object.assign(cleanPage(page), { name: "Fireball" }), t = cloth || 0; lesson = null; clearTimeout(saveT); say("There. That is a sentence."); page = null; setTimeout(() => { H.useCanvas(t); const i = ownScript(p, t); keepNew(i); H.equip(i, "second"); emit("lessonDrawn"); close(); }, 900); }
  steps();
}
/* It goes somewhere, whatever is full: a page just drawn is not to be lost for want of a pocket. */
function keepNew(i) { if (!H.give(i, true)) H.hero.bag.push(i); }
function store() {
  clearTimeout(saveT); if (!page || sealed || lesson === "fire" || !page.marks.length) return; const p = cleanPage(page); delete p.id;
  if (!item) { if (cloth == null) return; if (!H.useCanvas(cloth)) { cloth = null; return; } item = ownScript(p, cloth); keepNew(item); say(`On ${CANVAS[cloth].name.toLowerCase()}, and yours.`); } else item.page = p;
  H.refresh(false, true); emit("pages"); if (side === "pages") list();
}

/* ---------------------------------------------------------------
   The page as it looks
   --------------------------------------------------------------- */
/* How the page is being looked at: nearer or further, and which part. Nothing on it changes by being looked at. The book has one, the air has its own. */
export const view = () => ({ z: 1, x: 0, y: 0 }); const V = view(), ZOOM = [0.7, 9];
export function aimAt(v, z, p) { const k = clamp(z, ...ZOOM); if (p) { v.x = p[0] - (p[0] - v.x) * v.z / k; v.y = p[1] - (p[1] - v.y) * v.z / k; } v.z = k; v.x = clamp(v.x, -1.1, 1.1); v.y = clamp(v.y, -1.1, 1.1); }
/* Two fingers, or a wheel, or a button held: the same three things in the book and on the air. px: a pointer's place in half-pages, before the view is counted. */
export function looker(v, px) {
  const F2 = new Map(); let was = null; const mid = () => { const l = [...F2.values()], c = [(l[0][0] + l[1][0]) / 2, (l[0][1] + l[1][1]) / 2]; return { c, d: Math.max(0.02, dist(l[0], l[1])) }; }, to = (q) => [v.x + q[0] / v.z, v.y + q[1] / v.z];
  return { get two() { return F2.size > 1; }, down(e, pan) { F2.set(e.pointerId, px(e)); if (F2.size === 2) { was = Object.assign(mid(), { pan: false }); return true; } if (pan) { was = { c: px(e), pan: true }; return true; } return F2.size > 1; },
    move(e) { if (!F2.has(e.pointerId)) return false; F2.set(e.pointerId, px(e)); if (!was) return false; if (was.pan) { const c = px(e); v.x -= (c[0] - was.c[0]) / v.z; v.y -= (c[1] - was.c[1]) / v.z; was.c = c; aimAt(v, v.z); return true; } if (F2.size < 2) return true; const m = mid(), at0 = to(was.c); aimAt(v, v.z * m.d / was.d); v.x = clamp(at0[0] - m.c[0] / v.z, -1.1, 1.1); v.y = clamp(at0[1] - m.c[1] / v.z, -1.1, 1.1); was.c = m.c; was.d = m.d; return true; },
    up(e) { const on = !!was; F2.delete(e.pointerId); if (!F2.size) was = null; return on; }, wheel(e) { e.preventDefault(); if (e.shiftKey) { v.x += e.deltaY * 0.0012 / v.z; aimAt(v, v.z); } else aimAt(v, v.z * Math.exp(-clamp(e.deltaY, -160, 160) * 0.0022), to(px(e))); }, clear() { F2.clear(); was = null; } };
}
const K = () => Math.min(cv.width, cv.height) / 2 * 0.93 * V.z, X = (v) => cv.width / 2 + (v - V.x) * K(), Y = (v) => cv.height / 2 + (v - V.y) * K();
function line(x, pts, close) { x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(X(p[0]), Y(p[1])) : x.moveTo(X(p[0]), Y(p[1])))); if (close) x.closePath(); x.stroke(); }
function glyph(x, m, col, a, w) {
  x.globalAlpha = a; x.strokeStyle = col; x.lineWidth = w; if (m.k === "ring") { line(x, roundOf(m), true); x.lineWidth = w * 0.4; line(x, roundOf(m, 1.045), true); }
  else if (m.pts) { if (m.k === "path") x.setLineDash([w * 3, w * 2]); line(x, m.pts, m.k === "fig" && !(stood && stood.m === m && stood.N.open)); x.setLineDash([]); if (m.k === "path") { x.beginPath(); x.arc(X(m.pts[0][0]), Y(m.pts[0][1]), w * 1.6, 0, TAU); x.fillStyle = col; x.fill(); } } else for (const s of laid(m)) line(x, s); x.globalAlpha = 1;
}
const box = (m) => { if (m.k === "ring") return { x: m.x, y: m.y, s: m.r }; if (m.pts) { const b = bounds([m.pts]); return { x: b.cx, y: b.cy, s: Math.max(0.05, b.size / 2) }; } return { x: m.x, y: m.y, s: m.s }; };
const deep = { f: "#c4400f", w: "#1769b5", a: "#1c8a68", e: "#8a6220", l: "#b5860a", d: "#6236b8" };
function frame() {
  raf = 0; if (!shown) return; raf = requestAnimationFrame(frame); if (!cv.isConnected || !page) return; const t = now(), x = cx, d = Math.min(devicePixelRatio || 1, 2), W = Math.round(cv.clientWidth * d), Q = Math.round(cv.clientHeight * d), seen = V.z + "," + V.x + "," + V.y; if (W && (cv.width !== W || cv.height !== Q)) { cv.width = W; cv.height = Q; stale = true; } if (seen !== looked) { looked = seen; stale = true; el.zoom.textContent = "×" + V.z.toFixed(1); }
  if (sealed) { if (stale && W) { stale = false; x.clearRect(0, 0, W, Q); const s = K() * 2 / 0.93, n = 900; x.save(); x.translate(X(0) - s / 2, Y(0) - s / 2); x.scale(s / n, s / n); inkOn(x, item, n, INK); x.restore(); } return; }
  if (pend.length && !ink && !laying && tool !== "compass" && tool !== "ruler" && t - pendT > (pend.some((s) => s.tool) ? IDLE * 3 : lone(pend) ? IDLE * 2.5 : IDLE)) { flush(true); if (!page) return; }   // the lesson ends the moment its last mark is read
  const w = K() * 0.0226 / Math.sqrt(V.z); /* nearer, a line is thicker, but not so much that it hides what it is being measured by */ x.clearRect(0, 0, cv.width, cv.height); x.lineCap = x.lineJoin = "round";
  if (full || V.z < 0.98) { x.strokeStyle = "rgba(120,84,40,.3)"; x.lineWidth = w * 0.3; line(x, [[-1.07, -1.07], [1.07, -1.07], [1.07, 1.07], [-1.07, 1.07]], true); }
  // the page's own faint geometry: where you aim is up
  x.strokeStyle = "rgba(120,84,40,.16)"; x.lineWidth = w * 0.25; line(x, [[0, -1], [0, 1]]); line(x, [[-1, 0], [1, 0]]); x.beginPath(); x.arc(X(0), Y(0), K() * 0.5, 0, TAU); x.stroke(); line(x, [[-0.03, -0.96], [0, -1.01], [0.03, -0.96]]);
  // construction lines: the eight ways out of each ring, and where its sigils and its signs sit
  if (lines) for (const m of rings(page)) { x.strokeStyle = "rgba(120,84,40,.2)"; x.lineWidth = w * 0.22; for (let i = 0; i < 4; i++) { const a = i * TAU / 8, c = Math.cos(a) * m.r, s = Math.sin(a) * m.r; line(x, [[m.x - c, m.y - s], [m.x + c, m.y + s]]); } x.setLineDash([w, w]); for (const k of [0.3, 0.76]) { x.beginPath(); x.arc(X(m.x), Y(m.y), m.r * k * K(), 0, TAU); x.stroke(); } x.setLineDash([]); }
  if (shownAs) { const u = (t - shownAs.t) / 5000; if (u > 1) shownAs = null; else { const l = shownAs.m.k === "ring" ? [roundOf(shownAs.m)] : laid(shownAs.m); x.strokeStyle = GOLD; x.globalAlpha = 0.4 * Math.min(1, (1 - u) * 3); x.lineWidth = w * 1.6; for (const s of l) line(x, s); x.globalAlpha = 1; } }
  if (lesson === "fire") { const n = stage(); PRIMER.fireball.fair.marks.forEach((m) => { if (m.k === "ring" ? n === 0 : m.k === "sig" ? n === 1 : m.id === "throw" && n === 2) glyph(x, m, GOLD, 0.38 + 0.22 * Math.sin(t / 260), w * 1.6); }); }
  for (const m of page.marks) { const q = settle.get(m), u = q ? clamp((t - q.t) / 380, 0, 1) : 1; if (u < 1) { x.globalAlpha = 1 - u; x.strokeStyle = INK; x.lineWidth = w; for (const s of q.strokes || []) line(x, s); } glyph(x, m, m.k === "sig" ? deep[m.id] : m.pts ? "#7a4a86" : INK, u, w * (1 + (1 - u) * 1.4)); }
  threads(x, w); standIn(x, w);
  if (sel) { const b = box(sel), s = b.s * 1.16 + 0.02; x.strokeStyle = GOLD; x.lineWidth = w * 0.45; x.setLineDash([w, w]); x.strokeRect(X(b.x - s), Y(b.y - s), s * 2 * K(), s * 2 * K()); x.setLineDash([]); x.fillStyle = GOLD; x.beginPath(); x.arc(X(b.x + s), Y(b.y + s), w * 1.9, 0, TAU); x.fill(); }
  x.strokeStyle = INK; x.lineWidth = w; for (const s of [...pend, ...(ink ? [ink] : [])]) line(x, s);
  if (G) drawTool(x, G, (p) => [X(p[0]), Y(p[1])], K(), "#5a3a20"); ghosts = ghosts.filter((g) => t - g.t < 900); for (const g of ghosts) { x.globalAlpha = 1 - (t - g.t) / 900; x.strokeStyle = "#a3462e"; for (const s of g.strokes) line(x, s); } x.globalAlpha = 1;
}

/* Which ring hangs on which, and in what order they wake: a thread with an arrow on it. A ring shut in another has a dotted wall round it instead. */
let hung = []; const tree = () => { hung = page ? joints(page) : []; stood = page ? figured(page, comp) : null; };
function threads(x, w) {
  // where a room is emptied into another, the page is you, seen from behind; and the place is marked
  const body = hung.filter((j) => j.to); for (const j of body.filter((q, i) => body.findIndex((r) => r.a === q.a) === i)) {
    const u = j.a.r * 0.62, P = (a, b) => [j.a.x + a * u, j.a.y + b * u], at = { head: [0, -0.86], weapon: [0.62, 0.05], feet: [0, 1], cloak: [-0.3, -0.42] }; x.strokeStyle = "rgba(122,60,40,.22)"; x.lineWidth = w * 1.5; x.beginPath(); x.arc(X(P(0, -0.86)[0]), Y(P(0, -0.86)[1]), u * 0.2 * K(), 0, TAU); x.stroke(); line(x, [P(0, -0.6), P(0, 0.25), P(-0.24, 1)]); line(x, [P(0, 0.25), P(0.24, 1)]); line(x, [P(-0.6, 0.05), P(0, -0.48), P(0.6, 0.05)]);
    x.fillStyle = GOLD; for (const q of body) if (q.a === j.a) { const p = P(...at[q.to]); x.beginPath(); x.arc(X(p[0]), Y(p[1]), w * 2.4, 0, TAU); x.fill(); }
  }
  x.strokeStyle = x.fillStyle = "rgba(122,60,40,.62)"; x.lineWidth = w * 0.5;
  for (const j of hung) {
    if (j.how === "within") { x.setLineDash([w, w * 1.4]); x.beginPath(); x.arc(X(j.b.x), Y(j.b.y), (j.b.r * 1.12 + 0.01) * K(), 0, TAU); x.stroke(); x.setLineDash([]); continue; }
    const dx = j.b.x - j.a.x, dy = j.b.y - j.a.y, l = Math.hypot(dx, dy) || 1, u = dx / l, v = dy / l, p0 = [j.a.x + u * j.a.r * 0.5, j.a.y + v * j.a.r * 0.5], p1 = [j.b.x - u * j.b.r * 0.42, j.b.y - v * j.b.r * 0.42]; if ((p1[0] - p0[0]) * u + (p1[1] - p0[1]) * v < 0.04) { p0[0] = p1[0] - u * 0.06; p0[1] = p1[1] - v * 0.06; }
    const h = 0.032, n = [-v, u]; x.setLineDash([w * 2, w * 1.4]); line(x, [p0, p1]); x.setLineDash([]); line(x, [[p1[0] - u * h + n[0] * h * 0.7, p1[1] - v * h + n[1] * h * 0.7], p1, [p1[0] - u * h - n[0] * h * 0.7, p1[1] - v * h - n[1] * h * 0.7]]);
  }
}
/* Beside a figure, somebody of ordinary height, as large as they would be: seen from the front beside what stands or flies, from above beside a plan. */
let stood = null;
function standIn(x, w) {
  if (!stood || !(tool === "fig" || sel === stood.m)) return; const { m, N } = stood, b = bounds([m.pts]), F = shapeOf(N), one = b.size / 2 / (N.size * F.k), side = b.x1 + 0.45 * one, plan = N.form !== "wall"; x.globalAlpha = 0.55; x.strokeStyle = x.fillStyle = "#6d6256"; x.lineWidth = w * 0.7;
  const o = (px, py, r) => { x.beginPath(); x.arc(X(px), Y(py), Math.max(1.5, r * K()), 0, TAU); x.fill(); };
  if (plan) { o(side, b.cy, 0.3 * one); line(x, [[side - 0.42 * one, b.cy], [side + 0.42 * one, b.cy]]); } else { const y = b.y1; o(side, y - 1.64 * one, 0.15 * one); line(x, [[side, y - 1.5 * one], [side, y - 0.8 * one], [side - 0.22 * one, y]]); line(x, [[side, y - 0.8 * one], [side + 0.22 * one, y]]); line(x, [[side - 0.32 * one, y - 0.95 * one], [side, y - 1.4 * one], [side + 0.32 * one, y - 0.95 * one]]); }
  x.globalAlpha = 1;
}

/* ---------------- the pen ---------------- */
const flat = (e) => { const p = toApp(e.clientX, e.clientY), r = appRect(cv.getBoundingClientRect()), k = Math.min(r.width, r.height) / 2 * 0.93; return [(p.x - r.left - r.width / 2) / k, (p.y - r.top - r.height / 2) / k]; }, look = looker(V, flat), at = (e) => { const p = flat(e); return [V.x + p[0] / V.z, V.y + p[1] / V.z]; }; let space = false;
/** Whatever the first finger had begun, before there was a second: it was never meant. */
function drop() { ink = null; if (laying) { G = laying.was; laying = null; } if (drag) { page.marks = JSON.parse(drag.undo); sel = null; drag = null; comp = compile(page); tree(); readout(); } }
function pick(p) { let b = null, bd = 1e9; for (const m of page.marks) { const q = box(m), d = Math.hypot(p[0] - q.x, p[1] - q.y), e = m.k === "ring" ? Math.abs(d - m.r) - 0.05 : m.pts ? Math.min(...m.pts.map((o) => dist(o, p))) - 0.05 : d - m.s - 0.03; if (e < 0) { const v = m.k === "ring" ? 5 + m.r : q.s; if (v < bd) { bd = v; b = m; } } } return b; }
/** An arc taken back was never gone round. */
const unswing = (s) => { if (s && s.G) s.G.did = null; };
/** What a compass likes to stand on: the middle of the page, and of every ring. */
const pins = (p) => [[0, 0], ...rings(p).map((r) => [r.x, r.y])];
/** How a mark goes, laid faintly where it would: to be looked at, and drawn. */
const example = (p, s) => { const r = rings(p).sort((a, b) => b.r - a.r)[0] || { x: 0, y: 0, r: 0.5 }; return s.k === "ring" ? { k: "ring", x: 0, y: 0, r: 0.5 } : s.k === "sig" ? { k: "sig", id: s.id, x: r.x, y: r.y, s: r.r * 0.3 } : { k: "sign", id: s.id, x: r.x, y: r.y - r.r * 0.72, s: r.r * 0.19 }; };
function down(e) {
  if (!page) return; e.preventDefault(); if (look.down(e, tool === "view" || space || e.button > 0)) { drop(); try { cv.setPointerCapture(e.pointerId); } catch (_) { /* fine */ } return; } if (drag || ink) return; if (sealed) { say("Nothing moves these lines."); return; } const p = at(e, cv); try { cv.setPointerCapture(e.pointerId); } catch (_) { /* a synthetic pointer */ }
  if (tool === "compass" || tool === "ruler") { laying = { p, was: G }; G = null; return; }
  if (tool === "select") { if (sel) { const b = box(sel), s = b.s * 1.16 + 0.02; if (dist(p, [b.x + s, b.y + s]) < 0.09 / Math.min(2, V.z)) { drag = { size: 1, d0: Math.max(0.03, dist(p, [b.x, b.y])), was: JSON.stringify(sel), undo: snap() }; return; } } sel = pick(p); picked(); if (sel) drag = { p, was: JSON.stringify(sel), undo: snap() }; return; }
  if (tool === "draw" && pend.length && far(pend, p)) flush(); if (page) { const q = hold(G, p, false, V.z); held = !!q; ink = [q || p]; if (q && G.k === "compass") G.at = Math.atan2(q[1] - G.y, q[0] - G.x); }
}
function move(e) {
  if (!page || look.move(e)) return; if (laying) { const p = at(e, cv); if (dist(p, laying.p) > 0.03) { G = lay(tool, laying.p, p, pins(page)); say(reads(G)); } return; } if (drag) { const p = at(e, cv), o = JSON.parse(drag.was); drag.moved = true; if (drag.size) { const b = box(o), k = clamp(dist(p, [b.x, b.y]) / drag.d0, 0.2, 6); if (sel.k === "ring") sel.r = clamp(o.r * k, 0.06, 1); else if (sel.pts) sel.pts = o.pts.map((q) => [b.x + (q[0] - b.x) * k, b.y + (q[1] - b.y) * k]); else sel.s = clamp(o.s * k, 0.02, 0.6); } else { const dx = p[0] - drag.p[0], dy = p[1] - drag.p[1]; if (sel.pts) sel.pts = o.pts.map((q) => [q[0] + dx, q[1] + dy]); else { sel.x = clamp(o.x + dx, -1.1, 1.1); sel.y = clamp(o.y + dy, -1.1, 1.1); } } comp = compile(page); tree(); readout(); return; }
  if (!ink) return; for (const q of e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]) { const p0 = at(q, cv), p = held ? hold(G, p0, true) || p0 : p0; if (held && G.k === "compass") G.at = Math.atan2(p[1] - G.y, p[0] - G.x); if (dist(p, ink[ink.length - 1]) > 0.006 / Math.min(3, V.z)) ink.push(p); }
}
function lift(e) {
  if (e && look.up(e)) { pendT = now(); return; }
  if (laying) { laying = null; if (G) { pendT = now(); setTool("draw", true); say(reads(G) + " Now draw against it."); } else { say("Put away."); setTool("draw", true); } return; }
  if (drag) { if (drag.moved) { undo.push(drag.undo); redo.length = 0; changed(); } drag = null; return; } if (!ink || !page) return; const s = ink; ink = null; if (s.length < 2) return; if (held) { s.tool = 1; s.G = G; }
  if (tool === "path" || tool === "fig") { if (s.length < 6) return; mark(); const m = { k: tool, pts: simplify(s, 32) }, b = bounds([s]), r = home(page, b.cx, b.cy); page.marks = page.marks.filter((q) => !(q.k === tool && home(page, box(q).x, box(q).y) === r)); put(m, [s]); say(tool === "path" ? "It will fly that line." : "It will take that shape. That is you beside it."); changed(); return; }
  const r = held && swung(G, s) || (held ? null : asRing(s, 0.1)); if (r === "open") { ghosts.push({ t: now(), strokes: [s] }); say("The ring is not closed. Bring the end back to the start."); return; }
  if (r) { if (held) pend = pend.filter((q) => q.G !== G); flush(); if (!page) return; mark(); put(r, [s]); say("A ring. " + trueness(r.q)); changed(); return; }
  pend.push(s); pendT = lastInk = now();
}

/* ---------------------------------------------------------------
   Beside the page
   --------------------------------------------------------------- */
const I = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const TOOLS = [["draw", "Draw", "M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3"], ["compass", "Compass", "M12 3v3M12 6L6 21M12 6l6 15M8.4 15a7 7 0 0 0 7.2 0"], ["ruler", "Ruler", "M3 16L16 3l5 5L8 21zM7 12l2 2M10 9l3 3M13 6l2 2"], ["select", "Move", "M6 3l12 9-6 1-3 6z"], ["view", "Look", "M8 12V6a1.5 1.5 0 0 1 3 0v5V4a1.5 1.5 0 0 1 3 0v7V6a1.5 1.5 0 0 1 3 0v8a6 6 0 0 1-11 3l-3-5a1.5 1.5 0 0 1 2.5-1.5z"], ["path", "Path", "M4 19c6 0 2-7 8-7s2-7 8-7"], ["fig", "Figure", "M12 3l3 9 4 1-4 2-1 6h-4l-1-6-4-2 4-1z"]];
function steps() { if (!el.step) return; el.step.hidden = !lesson; if (!lesson) return; if (lesson === "free") el.step.innerHTML = "Say something new: a ring, <b>two sigils</b> in the middle, and a throw at the top."; else el.step.innerHTML = ["<b>1.</b> Draw one big <b>ring</b>. Bring the end back to the start.", "<b>2.</b> A <b>triangle</b> in the middle, point up. That is fire.", "<b>3.</b> An <b>arrow</b> at the top, inside the ring, pointing up. That is throw."][stage()] + ["  The compass will hold your pen, if you like.", "", ""][stage()]; }
const stage = () => (!rings(page).length ? 0 : !page.marks.some((m) => m.k === "sig" && m.id === "f") ? 1 : 2);
function picked() { el.del.disabled = !sel; if (sel) say(sel.k === "ring" ? "Ring. Its size is how much mana it pours." : sel.k === "path" ? "Path. The line it flies." : sel.k === "fig" ? "Figure. Alone it flies. With Wall, Pillar or Mist beside it, it stands. Leave the line open for a way in." : T(sel).name + ". " + T(sel).help); }
function readout() {
  if (el.mini && comp) el.mini.innerHTML = sealed || !comp.ok ? "" : `${comp.cost} mana, strain ${comp.strain}, does ${Math.round(comp.does * 100)}%` + (comp.risk > 0 ? ` <b>${Math.round(comp.risk * 100)} in 100 it slips</b>` : comp.fine ? " <i>drawn true</i>" : "");
  if (!el.read || !page) return; const c = comp, st = H.stats; if (sealed) return tell(); if (!c.ok) { el.read.innerHTML = `<p class="fgSay">${page.marks.length ? esc(c.warn[0]) : "An empty page. Draw a ring, put a sigil in it, and tell it where to go."}</p>`; return; }
  const s = substance(c.root.mix), air = st.airHold, skin = Math.round(st.skinHold * (H.hero.flags.nightink ? 1.5 : 1) * 10) / 10, gear = SLOTS.map((k) => H.hero.eq[k]).filter(Boolean).sort((a, b) => holds(b) - holds(a))[0], tick = (n, v) => `<span class="${c.strain <= v ? "ok" : "no"}">${esc(n)} ${v}</span>`;
  el.read.innerHTML = `<div class="fgSub"><i style="background:linear-gradient(135deg,${s.a},${s.b})"></i><b>${esc(s.name)}</b><small>${c.root.bare ? "" : Math.round(s.T) + "°"}</small></div><p class="fgSay">${esc(c.text)}</p>${c.warn.map((w) => `<p class="fgWarn">${esc(w)}</p>`).join("")}${c.risk > 0 ? `<p class="fgWarn"><b>${c.risk < 0.2 ? "It may slip" : c.risk < 0.5 ? "It is not safe" : "It will not hold"}: ${Math.round(c.risk * 100)} in 100.</b> ${esc(c.why.join(", and "))}.</p>` : ""}
    <div class="fgBar${c.cost > st.maxMana ? " bad" : ""}"><i style="width:${clamp(c.cost / st.maxMana * 100, 2, 100)}%"></i><b>${c.cost} of ${st.maxMana} mana</b></div><div class="fgHold">Strain <b>${c.strain}</b> ${item || cloth != null ? tick(CANVAS[item ? item.t : cloth].name.toLowerCase(), bears(item || { k: "canvas", t: cloth })) : '<span class="no">slate: not kept</span>'} ${tick("air", air)} ${tick("skin", skin)} ${gear ? tick(nameOf(gear), bears(gear)) : ""}</div>
    <table>${c.bill.map((b) => `<tr${b.depth ? ' class="kid"' : ""}><td>${esc(b.what)}</td><td>${b.v > 0 ? "" : "−"}${Math.abs(Math.round(b.v * 10) / 10)}</td></tr>`).join("")}<tr class="sum"><td>drawn</td><td>${Math.round(c.acc * 100)}% true</td></tr><tr><td>does</td><td>${Math.round(c.does * 100)}%</td></tr><tr><td>wakes in</td><td>${c.time} s</td></tr></table>`;
}
function palette() {
  el.side.innerHTML = ""; const add = (title, items) => { el.side.append(h("h4", "", title)); const g = h("div", "fgPal"); for (const [s, name, svg, col] of items) { const b = h("button", "fgSt", svg + `<span>${name}</span>`); b.type = "button"; if (col) b.style.setProperty("--c", col); b.title = s.k === "ring" ? "Closes the sentence" : T(s).help; b.addEventListener("click", () => { if (sealed || !page) return; shownAs = { m: example(page, s), t: now() }; setTool("draw"); say(name + ". " + b.title); }); g.append(b); } el.side.append(g); };
  add("What", [[{ k: "ring" }, "Ring", `<svg viewBox="-1.25 -1.25 2.5 2.5" class="sg"><circle r="1" fill="none" stroke="currentColor" stroke-width=".17"/></svg>`], ...ELEMENTS.map((e) => [{ k: "sig", id: e }, SIGILS[e].name, svgOf(SIGILS[e]), deep[e]])]); for (const [q, t] of QUESTIONS) add(t, Object.keys(SIGNS).filter((k) => SIGNS[k].q === q).map((k) => [{ k: "sign", id: k }, SIGNS[k].name, svgOf(SIGNS[k])]));
}
function list() {
  el.side.innerHTML = ""; const had = CANVAS.map((c, t) => [c, t, H.all().filter((i) => i.k === "canvas" && i.t === t).reduce((a, i) => a + i.n, 0)]).filter((q) => q[2]); el.side.append(h("h4", "", "Start a new one on"));
  for (const [c, t, n] of had) { const nw = h("button", "fgNew", `<b>${c.name}</b><small>${n} left, holds ${c.hold}</small>`); nw.type = "button"; nw.style.setProperty("--cl", "#" + c.col.toString(16).padStart(6, "0")); nw.addEventListener("click", () => { store(); load(null, t); setSide("signs"); }); el.side.append(nw); } if (!had.length) el.side.append(h("p", "fgNone", "No blank canvas. Ink sellers have them, and so do chests.")); { const nw = h("button", "fgNew slate", "<b>The slate</b><small>to try things; not kept</small>"); nw.type = "button"; nw.addEventListener("click", () => { store(); load(null, null); setSide("signs"); }); el.side.append(nw); } let armed = null;
  const keep = H.all().filter((i) => room(i)).slice(0, 2), all = H.all().filter((i) => i.k === "script"), mine = all.filter((i) => !i.src), found = all.filter((i) => i.src).sort((x, y) => rankOf(y.src) - rankOf(x.src));
  for (const [title, l] of [["Yours", mine], ["Magic Scripts", found]]) { if (l.length) el.side.append(h("h4", "", title)); for (const i of l) {
    const p = pageOf(i), c = compile(p), at = H.placeOf(i) || "", on = (w) => (at === w ? "on" : ""), short = !i.src && c.strain > bears(i), r = h("div", "fgPage" + (item === i ? " on" : ""), `<button type="button" class="nm"><img alt="" src="${picture(i)}"><b>${esc(p.name || "Untitled")}</b><small class="${short ? "bad" : ""}">${short ? "Too much for its canvas" : (i.src ? "Rank " + RANKS[rankOf(i.src)] + ", " : "") + Math.round(c.cost * groove(i)) + " mana"}</small></button><div class="sl"><button type="button" data-to="hot:0" class="${on("hot:0")}">Main hand</button><button type="button" data-to="eq:second" class="${on("eq:second")}">Off hand</button>${keep.map((q) => `<button type="button" data-in="${q.id}" class="${at.startsWith("in:" + q.id + ":") ? "on" : ""}">${q.k === "wand" ? "Wand" : "Staff"}</button>`).join("")}</div>${i.src ? "" : '<div class="sl"><button type="button" data-a="dup">Copy out</button><button type="button" data-a="del">Scrape it clean</button></div>'}`);
    r.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.in) { const q = keep.find((v) => v.id === b.dataset.in), n = freeIn(q), no = b.className === "on" ? H.move(H.placeOf(i), "bag") : n < 0 ? "There is no room left in it." : H.move(H.placeOf(i), `in:${q.id}:${n}`); if (no) say(no); } else if (b.dataset.to) { const no = H.move(H.placeOf(i), at === b.dataset.to ? "bag" : b.dataset.to); if (no) say(no); } else if (b.dataset.a === "dup") { store(); const t = CANVAS.findIndex((q, k) => q.hold + H.stats.bears >= c.strain && H.all().some((o) => o.k === "canvas" && o.t === k)); if (t < 0) say("That wants a blank canvas that will hold it."); else { H.useCanvas(t); keepNew(ownScript(Object.assign({}, p, { name: ((p.name || "Page") + " again").slice(0, 28) }), t)); say("Copied out on " + CANVAS[t].name.toLowerCase() + "."); } } else if (b.dataset.a === "del") { if (armed !== i) { armed = i; b.textContent = "Sure?"; return; } const open_ = item === i; if (open_) { clearTimeout(saveT); page = null; item = null; } H.lose(i); keepNew(canvasOf(i.t, 1)); say("Scraped. The canvas is as good as it was, nearly."); if (open_) load(null, i.t); } else { store(); load(i); } list(); }); el.side.append(r);
  } }
}
/* What there is to say of a script somebody else wrote: as much of its reading as is left, whose it was, and what is told of it. */
function tell() {
  const k = item.src, r = rankOf(k), t = taleOf(k), c = comp, s = substance(c.root.mix), odd = strange(item, H.hero.lvl), R = RANK[r];
  el.read.innerHTML = `<div class="fgSub"><i style="background:linear-gradient(135deg,${s.a},${s.b})"></i><b>Rank ${RANKS[r]}</b><small>${r < 4 ? esc(s.name) : ""}</small></div><p class="fgSay faint">${esc(legible(item))}</p><p class="fgSay"><em>${esc(PRIMER[k].lore)}</em></p><p class="fgSay">${esc(t.tale).replace(/\*([^*]+)\*/g, "<i>$1</i>")}</p><table><tr><td>Written by</td><td>${esc(t.hand)}</td></tr><tr><td>Drawn</td><td>${Math.round(c.acc * 100)}% true</td></tr><tr><td>Does</td><td>${Math.round(c.does * 100)}% of what it says</td></tr><tr><td>On</td><td>${CANVAS[item.t].name.toLowerCase()}</td></tr><tr><td>Mana</td><td>${Math.round(c.cost * (1.12 - item.t * 0.03) * (1 + odd) * groove(item))}</td></tr></table>${odd ? `<p class="fgWarn">It was written for a steadier hand. It costs you ${Math.round(odd * 100)}% more, and less with every level up to ${R.lvl}.</p>` : ""}${c.risk > 0 ? `<p class="fgWarn"><b>Badly drawn. It gets away ${Math.round(c.risk * 100)} times in 100</b>, and does not mind whom it hurts.</p>` : ""}<p class="fgSay faint">${esc(R.line)}</p>`;
}
const JOINTS = [
  ["Reaching", '<circle cx=".1" cy="-.3" r=".8"/><circle cx="-.4" cy=".72" r=".38"/><path d="M-.55 .57L-.25 .87M-.25 .57L-.55 .87"/>', "A small ring with only Afar or Above in it is you, reaching. It is read first, and what is joined to it opens over there."],
  ["Then", '<circle cx="-.35" cy="-.2" r=".8"/><circle cx=".55" cy=".6" r=".45"/>', "A ring across a rim runs where the first one ends."],
  ["Within", '<circle r="1.05"/><circle cx=".2" cy=".1" r=".45"/>', "A ring wholly inside another is carried in it, and comes out however that ends."],
  ["No sigil", '<circle cx="-.35" cy="-.2" r=".8"/><circle cx=".55" cy=".6" r=".45"/><path d="M-.35 -.55V.15M-.62 -.05L-.35 .2L-.08 -.05"/>', "A joined ring with nothing in its middle goes on with what the last one left."],
  ["With a When", '<circle cx="-.35" cy="-.2" r=".8"/><circle cx=".55" cy=".6" r=".45"/><path d="M.55 .4V.8M.35 .6H.75"/>', "On a joined ring, a When asks about the magic it hangs from: has it hit somebody, been struck, begun to fall. If that is shut inside, it asks whoever holds it."],
  ["From room to room", '<circle cy="-.25" r=".85"/><circle cy=".78" r=".4"/><path d="M0 -.7V.05L-.2 .45M0 .05L.2 .45M-.35 -.15L0 -.5L.35 -.15"/>', "No sigil and Vessel, on a Vessel ring: what is left goes to another part of you. The page is you: top the helm, right the blade, foot the boots, left the cloak."]
];
let mixA = ["f", 1], mixB = ["w", 1], mixK = 50;
function codex() {
  const card = (d, sub, col) => `<div class="fgCard"${col ? ` style="--c:${col}"` : ""}>${svgOf(d)}<div><b>${d.name}</b>${sub ? `<small>${sub}</small>` : ""}<p>${d.help}</p></div></div>`; let t = `<h3>Mixtures</h3><div class="fgMix"></div><div class="fgPairs">`;
  for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) { const s = substance({ [ELEMENTS[i]]: 1, [ELEMENTS[j]]: 1 }); t += `<button type="button" data-p="${ELEMENTS[i]}${ELEMENTS[j]}" style="--a:${s.a};--b:${s.b}">${SIGILS[ELEMENTS[i]].name} + ${SIGILS[ELEMENTS[j]].name}<b>${s.name}</b></button>`; }
  t += "</div><h3>Rings: what follows</h3><div class='fgCards'>" + JOINTS.map(([name, svg, help]) => `<div class="fgCard"><svg viewBox="-1.25 -1.25 2.5 2.5" class="sg" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width=".13">${svg}</g></svg><div><b>${name}</b><p>${help}</p></div></div>`).join("") + "</div><h3>Sigils: what</h3><div class='fgCards'>" + ELEMENTS.map((e) => card(SIGILS[e], "inverted: " + SIGILS[e].anti, deep[e])).join("") + "</div>"; for (const [q, n] of QUESTIONS) t += `<h3>${n}</h3><div class='fgCards'>` + Object.keys(SIGNS).filter((k) => SIGNS[k].q === q).map((k) => card(SIGNS[k])).join("") + "</div>"; el.codex.innerHTML = t; mixer();
  el.codex.querySelectorAll("[data-p]").forEach((b) => b.addEventListener("click", () => { mixA = [b.dataset.p[0], 1]; mixB = [b.dataset.p[1], 1]; mixK = 50; mixer(); el.codex.scrollTop = 0; }));
}
function mixer() {
  const m = el.codex.querySelector(".fgMix"), pickr = (v, n) => `<span>${ELEMENTS.map((e) => `<button type="button" data-n="${n}" data-e="${e}" class="${v[0] === e ? "on" : ""}" style="--c:${deep[e]}" aria-label="${SIGILS[e].name}">${svgOf(SIGILS[e])}</button>`).join("")}<button type="button" data-n="${n}" data-e="!" class="inv${v[1] < 0 ? " on" : ""}">Invert</button></span>`; const f = () => { const x = {}; x[mixA[0]] = (x[mixA[0]] || 0) + mixA[1] * (100 - mixK); x[mixB[0]] = (x[mixB[0]] || 0) + mixB[1] * mixK; const s = substance(x), L = [["hot", s.heat], ["cold", s.cold], ["hard", s.rigid], ["wet", s.wet], ["push", s.push], ["pull", s.pull], ["charge", s.charge], ["mends", s.mend], ["hides", s.veil], ["poison", s.blight], ["withers", s.wither], ["roots", s.growth], ["unmakes", s.nul], ["lifts", s.lift]].filter((q) => q[1] > 0.12).sort((a, b) => b[1] - a[1]).slice(0, 5); m.querySelector("output").innerHTML = `<i style="background:linear-gradient(135deg,${s.a},${s.b})"></i><b>${s.name}</b><small>${Math.round(s.T)}°${L.map((q) => ", " + q[0]).join("")}</small>`; };
  m.innerHTML = pickr(mixA, 0) + `<input type="range" min="5" max="95" value="${mixK}" aria-label="Share of each">` + pickr(mixB, 1) + "<output></output>"; m.querySelector("input").addEventListener("input", (e) => { mixK = +e.target.value; f(); }); m.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => { const v = b.dataset.n === "0" ? mixA : mixB; if (b.dataset.e === "!") v[1] *= -1; else v[0] = b.dataset.e; mixer(); })); f();
}
function setTool(t, keep) { if (page && !sealed && !keep && t !== "compass" && t !== "ruler") flush(); tool = t; if (t !== "select") sel = null; root.querySelectorAll("[data-tool]").forEach((b) => b.classList.toggle("on", b.dataset.tool === t)); el.del.disabled = !sel; }
function setSide(s) { side = s; root.querySelectorAll("[data-side]").forEach((b) => b.classList.toggle("on", b.dataset.side === s)); root.classList.toggle("codexOn", s === "codex"); if (s === "codex") codex(); else if (s === "pages") list(); else palette(); }
/** Open a script; or, with none, a new page on that make of canvas, or on the slate. */
function load(i, t) {
  item = i || null; sealed = !!(i && i.src); cloth = i ? null : t == null ? null : t; stale = true; page = i ? cleanPage(pageOf(i)) : fresh(); if (!page.name) page.name = "Untitled page"; root.classList.toggle("sealed", sealed); root.classList.toggle("slate", !i && cloth == null); el.leaf.style.setProperty("--cl", !i && cloth == null ? "#59626a" : "#" + CANVAS[i ? i.t : cloth].col.toString(16).padStart(6, "0")); el.name.disabled = sealed || !i && cloth == null; undo = []; redo = []; pend = []; ink = null; sel = null; G = laying = shownAs = null; Object.assign(V, view()); look.clear(); el.name.value = page.name; comp = compile(page); tree(); readout(); steps(); say(sealed ? "Sealed: the lines are in the cloth." : i ? "" : cloth == null ? "Chalk. Nothing on the slate is kept." : `A blank ${CANVAS[cloth].name.toLowerCase()}. It holds ${bears({ k: "canvas", t: cloth })} of strain.`);
}

export function init() {
  root = document.getElementById("forge"); if (!root) return; root.classList.add("forge"); root.hidden = true;
  root.innerHTML = `<div class="fg" role="dialog" aria-label="Grimoire"><header><nav><button type="button" data-side="signs">Signs</button><button type="button" data-side="pages">Pages</button><button type="button" data-side="codex">Codex</button></nav><input class="fgName" maxlength="28" aria-label="Name of this page" spellcheck="false"><button type="button" class="fgX" aria-label="Close">${I("M6 6l12 12M18 6L6 18")}</button></header>
    <div class="fgBody"><aside class="fgSide"></aside><main><p class="fgStep" hidden></p><div class="fgLeaf"><canvas></canvas><div class="fgLook"><button type="button" data-do="full" aria-label="Whole screen">${I("M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5")}</button><button type="button" data-do="nearer" aria-label="Nearer">${I("M12 5v14M5 12h14")}</button><button type="button" data-do="further" aria-label="Further">${I("M5 12h14")}</button><button type="button" data-do="fit" aria-label="All of it">×1.0</button><button type="button" class="fgOnly" data-do="undo" aria-label="Undo">${I("M9 7L4 12l5 5M4 12h10a5 5 0 0 1 0 10h-2")}</button></div><p class="fgMini"></p></div><p class="fgNote" aria-live="polite"></p><div class="fgTools">${TOOLS.map((t) => `<button type="button" data-tool="${t[0]}">${I(t[2])}<span>${t[1]}</span></button>`).join("")}<button type="button" data-do="lines" class="on">${I("M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4")}<span>Lines</span></button><button type="button" data-do="peek" class="fgOnly">${I("M4 5h16M4 12h10M4 19h7")}<span>Signs</span></button><em></em><button type="button" data-do="undo">${I("M9 7L4 12l5 5M4 12h10a5 5 0 0 1 0 10h-2")}<span>Undo</span></button><button type="button" data-do="redo">${I("M15 7l5 5-5 5M20 12H10a5 5 0 0 0 0 10h2")}<span>Redo</span></button><button type="button" data-do="del">${I("M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13")}<span>Remove</span></button><button type="button" data-do="clear">${I("M4 20h16M7 16l9-11 4 4-8 9H9z")}<span>Clear</span></button></div></main><aside class="fgRead"></aside><section class="fgCodex"></section></div></div>`;
  const q = (s) => root.querySelector(s); el = { side: q(".fgSide"), read: q(".fgRead"), name: q(".fgName"), note: q(".fgNote"), step: q(".fgStep"), codex: q(".fgCodex"), leaf: q(".fgLeaf"), del: q("[data-do=del]"), zoom: q("[data-do=fit]"), mini: q(".fgMini") }; cv = q("canvas"); cx = cv.getContext("2d");
  cv.addEventListener("pointerdown", down); cv.addEventListener("pointermove", move); cv.addEventListener("pointerup", lift); cv.addEventListener("pointercancel", lift); cv.addEventListener("wheel", (e) => { if (page) look.wheel(e); }, { passive: false }); cv.addEventListener("contextmenu", (e) => e.preventDefault()); addEventListener("keyup", (e) => { if (e.code === "Space") space = false; }); q(".fgX").addEventListener("click", close);
  el.name.addEventListener("input", () => { if (page) { page.name = el.name.value; clearTimeout(saveT); saveT = setTimeout(store, 500); } }); root.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.tool) { setTool(b.dataset.tool); say({ draw: "Draw with a finger or the mouse.", compass: "Drag from the middle outwards, then draw round it. A tap puts it away.", ruler: "Drag it from end to end, then draw along it. A tap puts it away.", select: "Tap a mark to move it; drag its corner to size it.", view: "Drag the page about. Two fingers or the wheel bring it nearer.", path: "Draw the line it should fly, inside its ring.", fig: "Draw the outline it should take, inside its ring." }[tool]); } if (b.dataset.side) setSide(b.dataset.side); const d = b.dataset.do; if (d === "full") { setFull(!full); return; } if (d === "peek") { root.classList.toggle("peek"); return; } if (d === "nearer" || d === "further") { aimAt(V, V.z * (d === "nearer" ? 1.5 : 1 / 1.5)); return; } if (d === "fit") { Object.assign(V, view()); return; } if (d === "lines") { lines = !lines; b.classList.toggle("on", lines); return; } if (d === "undo" && pend.length) { unswing(pend.pop()); pendT = now(); return; } if (d && page && !sealed) { flush(); if (!page) return; if (d === "undo") back(undo, redo); if (d === "redo") back(redo, undo); if (d === "clear" && page.marks.length) { mark(); page.marks = []; sel = null; changed(); } if (d === "del" && sel) remove(); } });
  addEventListener("keydown", (e) => {
    if (airOn) { const b = save.settings.binds.draw || []; if (e.code === "Escape" || b.includes(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) closeAir(); } return; } if (!shown) return; if (e.code === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); close(); return; } if (e.target.tagName === "INPUT" || !page) return; if (e.code === "Space") { space = true; e.preventDefault(); return; } if (e.code === "Equal" || e.code === "NumpadAdd") return aimAt(V, V.z * 1.25); if (e.code === "Minus" || e.code === "NumpadSubtract") return aimAt(V, V.z / 1.25); if (e.code === "Digit0") { Object.assign(V, view()); return; } if (e.code === "KeyF" && !e.ctrlKey && !e.metaKey) return setFull(!full); if ((e.ctrlKey || e.metaKey) && e.code === "KeyZ") { e.preventDefault(); e.shiftKey ? back(redo, undo) : back(undo, redo); } else if ((e.code === "Delete" || e.code === "Backspace") && sel) { e.preventDefault(); remove(); }
  }, true);
}
/** Nothing but the page and what is done to it. */
function setFull(on) { full = on; root.classList.toggle("full", on); root.classList.remove("peek"); stale = true; if (on && side !== "signs") setSide("signs"); }
function remove() { mark(); page.marks = page.marks.filter((m) => m !== sel); sel = null; el.del.disabled = true; changed(); }
/** Open the book. { item } a script, { canvas: t } a new page on that, { lesson: "fire" | "free" } from story.js. */
export function open(o) { o = o || {}; if (!root || !H.hero) return; if (airOn) closeAir(); unlock(); lesson = o.lesson || (!o.item && o.canvas == null && S.lessonPage) /* shut too soon, and opened again */ || null; shown = true; S.ui = true; root.hidden = false; const have = H.all(), blankT = CANVAS.findIndex((c, t) => have.some((i) => i.k === "canvas" && i.t === t)), blank = blankT < 0 ? null : blankT, was = o.item || (!lesson && o.canvas == null && (item && have.includes(item) ? item : have.find((i) => i.k === "script" && !i.src) || have.find((i) => i.k === "script"))); load(was || null, o.canvas != null ? o.canvas : lesson ? blank || 0 : blank); if (lesson) { page.name = el.name.value = lesson === "fire" ? "Fireball" : "My own"; say(""); } setTool("draw"); setSide(lesson || o.canvas != null ? "signs" : "pages"); setFull(!!(lesson || o.canvas != null) && innerWidth * innerHeight < 520000); /* on a phone a page is the whole of the glass; the rest is a touch away */ if (!raf) raf = requestAnimationFrame(frame); }
export function close() { if (airOn) return closeAir(); if (!shown) return; if (page) { flush(); store(); } if (lesson === "free" && item && !sealed) H.equip(item, "second"); /* so that the lesson can say which button */ shown = false; S.ui = false; root.hidden = true; lesson = null; ink = null; drag = laying = G = null; emit("forgeClosed"); }

/* ---------------------------------------------------------------
   The air
   --------------------------------------------------------------- */
let airOn = false, A = null; export const airOpen = () => airOn;
/* The first circle anybody draws on the air is ghosted for them, a mark at a time (lessons.js, S.airGuide), as the first page is; drawn large, for a thumb. In any order, and anywhere, will do. */
const GUIDE = { fire: { page: write("Fireball", { r: 0.72, sig: "f", signs: [["throw", 0, 1.3]] }), say: { sig: "A triangle, point up. That is fire.", sign: "An arrow over it, pointing up. That is throw.", ring: "A ring round both, and close it. That sets it off." } } };
const lacks = () => { const g = GUIDE[S.airGuide]; return g ? ["sig", "sign", "ring"].map((k) => g.page.marks.find((m) => m.k === k)).find((m) => !A.page.marks.some((q) => q.k === m.k && q.id === m.id)) || null : null; };
/** Draw on the air: time slows, the hand leaves light, and a closed sentence goes off by itself. */
export function openAir() {
  if (airOn || shown || !H.me || H.me.dead) return; unlock(); airOn = true; S.ui = true; if (S.net.role === "solo") S.slow = 0.25;
  const w = h("div", "airForge", `<canvas></canvas><p>A sigil, its signs, and a ring round it.</p><button type="button" aria-label="Let it go">${I("M6 6l12 12M18 6L6 18")}</button><button type="button" class="airUndo" aria-label="Take back the last stroke">${I("M9 7L4 12l5 5M4 12h10a5 5 0 0 1 0 10h-2")}</button><div class="airTools">${TOOLS.filter((q) => q[0] === "compass" || q[0] === "ruler").map((q) => `<button type="button" class="airTool" data-lay="${q[0]}">${I(q[2])}<span>${q[1]}</span></button>`).join("")}</div><div class="airSigs">${ELEMENTS.map((e) => `<button type="button" data-sig="${e}" style="--c:${SIGILS[e].color}" aria-label="${SIGILS[e].name}">${svgOf(SIGILS[e])}<span>${SIGILS[e].name}</span></button>`).join("")}</div>`); document.getElementById("app").append(w); const c = w.querySelector("canvas"); A = { w, c, x: c.getContext("2d"), p: w.querySelector("p"), page: emptyPage("Drawn on the air"), pend: [], ink: null, t: now(), last: "", dead: [], undo: [], lack: false, V: view(), G: null, tool: "", laying: null, held: false, show: null, settle: new Map(), raf: 0 }; w.querySelector(".airUndo").addEventListener("click", airBack); w.querySelectorAll("[data-sig]").forEach((b) => b.addEventListener("click", () => airShow(b.dataset.sig))); w.querySelectorAll("[data-lay]").forEach((b) => b.addEventListener("click", () => airTool(b.dataset.lay))); w.querySelector("button:not([class]):not([data-sig])").addEventListener("click", closeAir);
  const flat2 = (e) => { const p = toApp(e.clientX, e.clientY), r = appRect(c.getBoundingClientRect()), k = Math.min(r.width, r.height) * 0.45; return [(p.x - r.left - r.width / 2) / k, (p.y - r.top - r.height / 2) / k]; }, L = looker(A.V, flat2), at2 = (e) => { const q = flat2(e); return [A.V.x + q[0] / A.V.z, A.V.y + q[1] / A.V.z]; };
  S.pen = true; // the lens comes in, and whoever is standing there looks at it (camera.js, hero.js)
  c.addEventListener("wheel", (e) => { L.wheel(e); if (A) A.t = now(); }, { passive: false }); c.addEventListener("contextmenu", (e) => e.preventDefault());
  c.addEventListener("pointerdown", (e) => { e.preventDefault(); if (L.down(e, e.button > 0)) { A.ink = A.laying = null; A.t = now(); return; } if (A.ink) return; try { c.setPointerCapture(e.pointerId); } catch (_) { /* fine */ } const p = at2(e); if (A.tool) { A.laying = p; A.G = null; A.t = now(); return; } if (A.pend.length && far(A.pend, p)) airFlush(); if (A) { const q = hold(A.G, p, false, A.V.z); A.held = !!q; A.ink = [q || p]; A.t = now(); } }); c.addEventListener("pointermove", (e) => { if (A && L.move(e)) { A.t = now(); return; } if (A && A.laying) { const p = at2(e); if (dist(p, A.laying) > 0.03) { A.G = lay(A.tool, A.laying, p, pins(A.page)); A.p.textContent = reads(A.G); } A.t = now(); return; } if (!A || !A.ink) return; const l = e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const q of l.length ? l : [e]) { const p0 = at2(q), p = A.held ? hold(A.G, p0, true) || p0 : p0; if (A.held && A.G.k === "compass") A.G.at = Math.atan2(p[1] - A.G.y, p[0] - A.G.x); if (dist(p, A.ink[A.ink.length - 1]) > 0.006) A.ink.push(p); } A.t = now(); }); // everywhere the finger was, not only where it was once a frame
  const up = (e) => { if (L.up(e)) { if (A) A.t = now(); return; } if (A && A.laying) { A.laying = null; A.t = now(); airTool(A.tool, true); return; } if (!A || !A.ink) return; const s = A.ink; A.ink = null; A.t = now(); if (s.length < 2) return; if (A.held) { s.tool = 1; s.G = A.G; } const r = A.held && swung(A.G, s) || (A.held ? null : asRing(s, 0.16)); if (r === "open") { A.dead.push({ t: now(), s: [s] }); A.p.textContent = "The ring is not closed."; return; } if (r) { if (A.held) A.pend = A.pend.filter((q) => q.G !== A.G); airFlush(); airKeep(); A.page.marks.push(r); A.settle.set(r, now()); A.last = "ring"; } else A.pend.push(s); }; c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up); A.raf = requestAnimationFrame(airFrame);
}
function airFlush() { if (!A.pend.length) return; const all = A.pend; A.pend = []; for (const g of split(all)) airRead(g); }
/** Before anything is changed, so that it can be taken back. */
const airKeep = () => { A.undo.push(JSON.stringify(A.page.marks)); };
function airBack() { if (!A) return; if (A.pend.length) unswing(A.pend.pop()); else if (A.undo.length) { A.page.marks = JSON.parse(A.undo.pop()); A.last = "mark"; } A.t = now(); A.p.textContent = ""; }
/** How a sigil goes, faintly, where it would. The hand still has to do it. */
function airShow(id) { if (!A) return; const r = rings(A.page).sort((a, b) => a.r - b.r)[0]; A.show = { m: { k: "sig", id, x: r ? r.x : 0, y: r ? r.y : 0, s: r ? r.r * 0.45 : 0.24 }, t: now() }; A.t = now(); A.p.textContent = SIGILS[id].name + ". Draw it."; }
/** Pick up the compass or the ruler; asked for twice, or once it is laid, the hand is free again. */
function airTool(k, done) { if (!A) return; A.tool = done || A.tool === k ? "" : k; A.t = now(); A.w.querySelectorAll("[data-lay]").forEach((b) => b.classList.toggle("on", b.dataset.lay === A.tool)); A.p.textContent = A.tool === "compass" ? "Drag from the middle outwards." : A.tool ? "Drag from end to end." : A.G ? "Now draw against it." : ""; }
/** Drawn over a sign that came out wrong: the new one is what was meant. */
const over = (m) => m.k === "sign" && A.page.marks.find((o) => o.k === "sign" && o.id !== m.id && Math.hypot(o.x - m.x, o.y - m.y) < Math.min(o.s, m.s) * 0.6 && o.s / m.s < 1.8 && m.s / o.s < 1.8);
function airRead(g) { airKeep(); const r = lone(g) ? (read(A.page, g).bar ? read(A.page, g) : { why: "One line is not a sign yet." }) : read(A.page, g), o = r.mark && over(r.mark); if (r.why) A.undo.pop(); if (o) A.page.marks = A.page.marks.filter((m) => m !== o); if (r.why) { A.dead.push({ t: now(), s: g }); A.p.textContent = r.why; return; } if (r.bar) barred(r.bar, g); else { A.page.marks.push(r.mark); A.settle.set(r.mark, now()); } A.last = "mark"; A.p.textContent = T(r.bar || r.mark).name + ". " + trueness((r.bar || r.mark).q); }
function airFrame() {
  if (!A) return; A.raf = requestAnimationFrame(airFrame); if (!H.me || H.me.dead) return closeAir(); const t = now(), x = A.x, d = Math.min(devicePixelRatio || 1, 2), W = Math.round(A.c.clientWidth * d), Q = Math.round(A.c.clientHeight * d); if (A.c.width !== W || A.c.height !== Q) { A.c.width = W; A.c.height = Q; } const k = Math.min(W, Q) * 0.45 * A.V.z, P = (p) => [W / 2 + (p[0] - A.V.x) * k, Q / 2 + (p[1] - A.V.y) * k]; const still = A.ink || A.laying || A.tool ? 0 : t - A.t;
  if (A.pend.length && still > (A.pend.some((s) => s.tool) ? 3200 : lone(A.pend) ? 1500 : 650)) { const r = A.pend.some((s) => s.tool) && read(A.page, A.pend); if (r && (r.why || (r.bar || r.mark).q < 0.55)) { A.t = t; A.p.textContent = "Not a sign yet. Go on."; } else airFlush(); } // a line by itself is waited for: it is the shaft of something
  // a ring drawn last is a full stop; one drawn first waits longer, for the rest of the sentence, and so does a joined one with nothing in it yet
  const sig = A.page.marks.some((m) => m.k === "sig"), rg = rings(A.page).length, last = A.last === "ring" && rings(A.page).at(-1), hollow = rg > 1 && last && !A.page.marks.some((m) => m.k !== "ring" && m.s && Math.hypot(m.x - last.x, m.y - last.y) < last.r), need = lacks(), wait = (need ? 7000 : A.last === "ring" && !hollow ? 500 : hollow ? 2200 : 1500) + (A.G ? 900 : 0); if (need !== A.need) { A.need = need; if (need) A.p.textContent = GUIDE[S.airGuide].say[need.k]; } let u = 0; if (rg && sig && !A.pend.length && !A.ink) { u = clamp(still / wait, 0, 1); if (u >= 1) return airCast(); }
  const lack = !sig && rg > 0 && !A.pend.length && !A.ink && still > 700; if (lack !== A.lack) { A.lack = lack; A.w.classList.toggle("lack", lack); if (lack) A.p.textContent = "It has no element yet. Draw one."; }
  x.clearRect(0, 0, W, Q); x.lineCap = x.lineJoin = "round"; x.globalCompositeOperation = "lighter"; const glow = (pts, col, a, w) => { if (pts.length < 2) return; x.strokeStyle = col; for (const [m, b] of [[4.5, 0.12], [2.2, 0.3], [0.8, 1]]) { x.globalAlpha = a * b; x.lineWidth = w * m; x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(...P(p)) : x.moveTo(...P(p)))); x.stroke(); } }; const w = k * 0.013 / Math.sqrt(A.V.z);
  for (const m of A.page.marks) { const a = clamp((t - (A.settle.get(m) || 0)) / 260, 0, 1), col = m.k === "sig" ? SIGILS[m.id].color : "#ffe3a0", b = w * (1 + (1 - a) * 2 + u * 0.8); if (m.k === "ring") { const o = roundOf(m); glow(o, col, 1, b); if (u > 0) glow(o.slice(0, Math.max(2, Math.ceil(u * o.length))).map((p) => [m.x + (p[0] - m.x) * 1.07, m.y + (p[1] - m.y) * 1.07]), "#ffffff", 0.9, w); } else for (const s of laid(m)) glow(s, col, a, b); }
  if (need && !A.ink) { const a = 0.22 + 0.14 * Math.sin(t / 260); for (const s of need.k === "ring" ? [roundOf(need)] : laid(need)) glow(s, "#ffd268", a, w); }
  if (A.show) { const e = (t - A.show.t) / 3500; if (e > 1) A.show = null; else for (const s of laid(A.show.m)) glow(s, SIGILS[A.show.m.id].color, 0.32 * Math.min(1, (1 - e) * 3), w); } if (A.G) { x.globalCompositeOperation = "source-over"; drawTool(x, A.G, P, k, "#ffe9b8"); x.globalCompositeOperation = "lighter"; }
  for (const s of [...A.pend, ...(A.ink ? [A.ink] : [])]) glow(s, "#bfe6ff", 1, w); A.dead = A.dead.filter((g) => t - g.t < 700); for (const g of A.dead) for (const s of g.s) glow(s, "#ff7a5a", 1 - (t - g.t) / 700, w); x.globalAlpha = 1; x.globalCompositeOperation = "source-over";
}
function airCast() {
  const p = A.page, r = rings(p).sort((a, b) => b.r - a.r)[0], q = Object.assign(emptyPage(p.name), { marks: p.marks.map((m) => Object.assign({}, m, { x: m.x - r.x, y: m.y - r.y })) }), c = compile(q); let no = !c.ok ? c.warn[0] : c.strain > H.stats.airHold ? `The air cannot hold that much: strain ${c.strain} of ${H.stats.airHold}.` : ""; if (!no && H.castDrawn) no = H.castDrawn(cleanPage(q));
  if (no) { A.dead.push({ t: now(), s: p.marks.flatMap((m) => (m.k === "ring" ? [] : laid(m))) }); p.marks = []; A.last = ""; A.p.textContent = no; A.t = now(); return; } closeAir();
}
function closeAir() { if (!airOn) return; cancelAnimationFrame(A.raf); A.w.remove(); A = null; airOn = false; S.pen = null; S.ui = false; S.slow = 1; emit("forgeClosed"); }
export { closeAir }; void lastInk;
