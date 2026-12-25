/* forge.js — the grimoire: where a page is drawn, read back, and kept; and the air, where one is drawn in a hurry.
 *
 * Magic Circles' and Magic Sandbox's spellbooks snap a finger to twelve dots. Here the hand is free: a line goes down as
 * ink, a round one becomes a ring, the rest are matched against every sigil and sign (recognize.js) once the pen has been
 * still a moment, and what was meant settles over what was drawn, at the size and place it was drawn, because both of
 * those mean something. Whatever cannot be read says so and fades. Everything can be stamped instead.
 *
 * The page is compiled again at every change, so the sentence beside it is what the world would do now.
 *
 * A page is on something (scripts.js). A new one uses up a blank canvas with its first mark, and how good the canvas is says how
 * much can be drawn on it. With none, there is a slate: everything works on it and nothing is kept. A Magic Script somebody else
 * wrote opens too, as faint as it is, and cannot be drawn on. */
import { S, emit } from "../state.js"; import * as H from "../hero.js"; import { save } from "../save.js"; import { toApp, appRect } from "../orient.js";
import { SIGILS, SIGNS, QUESTIONS, ELEMENTS, svgOf } from "../magic/signs.js"; import { recognize, ringOf, bounds, simplify, split, lone } from "../magic/recognize.js"; import { compile, cleanPage, emptyPage } from "../magic/compile.js"; import { substance } from "../magic/substance.js"; import { PRIMER } from "../magic/primer.js"; import { holds, nameOf, SLOTS, ownScript, canvasOf } from "../items.js"; import { CANVAS, RANK, RANKS, rankOf, taleOf, pageOf, legible, strange, deep as groove } from "../scripts.js"; import { inkOn, picture } from "../paper.js"; import { h, esc, clamp, TAU } from "../util.js";

const IDLE = 700, INK = "#3a2618", GOLD = "#b8862d";
let item = null, cloth = null, sealed = false, stale = true; // the script that is open; or the make of canvas a new one would go on; and whether its lines can be moved
let root = null, cv = null, cx = null, el = {}, shown = false, tool = "draw", stamp = null, page = null, sel = null, undo = [], redo = [], side = "signs", lesson = null, raf = 0, saveT = 0, comp = null, note = { t: 0, s: "" };
const settle = new WeakMap(); let ghosts = [], ink = null, pend = [], pendT = 0, drag = null, lastInk = 0;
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
  const r = recognize(strokes); if (r) return { mark: { k: r.k, id: r.id, x: r.x, y: r.y, s: clamp(r.s, 0.02, 0.8) } };
  const o = strokes.length === 1 && ringOf(strokes[0], 0.1); return { why: o && !o.closed ? "That ring is not closed." : "The ink does not hold: no sign looks like that." };
}
/** A ring at once, if that is what one stroke is. */
function asRing(s, min) { const r = ringOf(s, min); if (!r) return null; if (r.closed) return { k: "ring", x: r.x, y: r.y, r: clamp(r.r, 0.05, 1.1), q: r.q }; return r.r > 0.3 && r.gap < 1.3 ? "open" : null; }
/* Is this stroke the start of another mark? When it begins well away from the last one; or anywhere outside it, if the last
   was a single closed shape, which is finished whatever the clock says: people draw a triangle and an arrow in one breath. */
const far = (g, s) => { const b = bounds(g), o = Math.max(b.x0 - s[0], s[0] - b.x1, b.y0 - s[1], s[1] - b.y1), q = g[0], shut = g.length === 1 && q.length > 3 && dist(q[0], q[q.length - 1]) < b.size * 0.25; return o > (shut ? 0.03 : b.size * 0.45 + 0.05); };

function put(m, strokes) { settle.set(m, { t: now(), strokes }); page.marks.push(m); }
function flush() {
  if (!pend.length || !page) return; const g = pend; pend = []; const r = read(page, g);
  if (r.why) { ghosts.push({ t: now(), strokes: g }); say(r.why); return; }
  mark(); if (r.bar) { r.bar.id = r.bar.id === "f" ? "a" : "e"; settle.set(r.bar, { t: now(), strokes: g }); say(SIGILS[r.bar.id].name + ". " + SIGILS[r.bar.id].help); } else { put(r.mark, g); say(T(r.mark).name + ". " + T(r.mark).help); } changed();
}
const snap = () => JSON.stringify(page.marks);
/** Remember the page before changing it. */
function mark() { undo.push(snap()); if (undo.length > 60) undo.shift(); redo.length = 0; }
function back(from, to) { if (!from.length) return; to.push(snap()); page.marks = JSON.parse(from.pop()); sel = null; changed(); }
function changed() {
  comp = compile(page); readout(); clearTimeout(saveT); saveT = setTimeout(store, 300);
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
const K = () => cv.width / 2 * 0.93, X = (v) => cv.width / 2 + v * K();
function line(x, pts, close) { x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(X(p[0]), X(p[1])) : x.moveTo(X(p[0]), X(p[1])))); if (close) x.closePath(); x.stroke(); }
function glyph(x, m, col, a, w) {
  x.globalAlpha = a; x.strokeStyle = col; x.lineWidth = w; if (m.k === "ring") { x.beginPath(); x.arc(X(m.x), X(m.y), m.r * K(), 0, TAU); x.stroke(); x.lineWidth = w * 0.4; x.beginPath(); x.arc(X(m.x), X(m.y), m.r * K() * 1.045, 0, TAU); x.stroke(); }
  else if (m.pts) { if (m.k === "path") x.setLineDash([w * 3, w * 2]); line(x, m.pts, m.k === "fig"); x.setLineDash([]); if (m.k === "path") { x.beginPath(); x.arc(X(m.pts[0][0]), X(m.pts[0][1]), w * 1.6, 0, TAU); x.fillStyle = col; x.fill(); } } else for (const s of T(m).strokes) line(x, s.map((p) => [m.x + p[0] * m.s, m.y + p[1] * m.s])); x.globalAlpha = 1;
}
const box = (m) => { if (m.k === "ring") return { x: m.x, y: m.y, s: m.r }; if (m.pts) { const b = bounds([m.pts]); return { x: b.cx, y: b.cy, s: Math.max(0.05, b.size / 2) }; } return { x: m.x, y: m.y, s: m.s }; };
const deep = { f: "#c4400f", w: "#1769b5", a: "#1c8a68", e: "#8a6220", l: "#b5860a", d: "#6236b8" };
function frame() {
  raf = 0; if (!shown) return; raf = requestAnimationFrame(frame); if (!cv.isConnected || !page) return; const t = now(), x = cx, r = cv.clientWidth, d = Math.min(devicePixelRatio || 1, 2), W = Math.round(r * d); if (W && cv.width !== W) { cv.width = cv.height = W; stale = true; }
  if (sealed) { if (stale && W) { stale = false; x.clearRect(0, 0, W, W); inkOn(x, item, W, INK); } return; }
  if (pend.length && !ink && t - pendT > IDLE) { flush(); if (!page) return; }   // the lesson ends the moment its last mark is read
  const w = cv.width * 0.0105; x.clearRect(0, 0, cv.width, cv.width); x.lineCap = x.lineJoin = "round";
  // the page's own faint geometry: where you aim is up
  x.strokeStyle = "rgba(120,84,40,.16)"; x.lineWidth = w * 0.25; line(x, [[0, -1], [0, 1]]); line(x, [[-1, 0], [1, 0]]); x.beginPath(); x.arc(X(0), X(0), K() * 0.5, 0, TAU); x.stroke(); line(x, [[-0.03, -0.96], [0, -1.01], [0.03, -0.96]]);
  if (lesson === "fire") { const n = stage(); PRIMER.fireball.page.marks.forEach((m) => { if (m.k === "ring" ? n === 0 : m.k === "sig" ? n === 1 : m.id === "throw" && n === 2) glyph(x, m, GOLD, 0.38 + 0.22 * Math.sin(t / 260), w * 1.6); }); }
  for (const m of page.marks) { const q = settle.get(m), u = q ? clamp((t - q.t) / 380, 0, 1) : 1; if (u < 1) { x.globalAlpha = 1 - u; x.strokeStyle = INK; x.lineWidth = w; for (const s of q.strokes || []) line(x, s); } glyph(x, m, m.k === "sig" ? deep[m.id] : m.pts ? "#7a4a86" : INK, u, w * (1 + (1 - u) * 1.4)); }
  if (sel) { const b = box(sel), s = b.s * 1.16 + 0.02; x.strokeStyle = GOLD; x.lineWidth = w * 0.45; x.setLineDash([w, w]); x.strokeRect(X(b.x - s), X(b.y - s), s * 2 * K(), s * 2 * K()); x.setLineDash([]); x.fillStyle = GOLD; x.beginPath(); x.arc(X(b.x + s), X(b.y + s), w * 1.9, 0, TAU); x.fill(); }
  x.strokeStyle = INK; x.lineWidth = w; for (const s of [...pend, ...(ink ? [ink] : [])]) line(x, s);
  ghosts = ghosts.filter((g) => t - g.t < 900); for (const g of ghosts) { x.globalAlpha = 1 - (t - g.t) / 900; x.strokeStyle = "#a3462e"; for (const s of g.strokes) line(x, s); } x.globalAlpha = 1;
}

/* ---------------- the pen ---------------- */
const at = (e, c) => { const p = toApp(e.clientX, e.clientY), r = appRect(c.getBoundingClientRect()); return [((p.x - r.left) / r.width * 2 - 1) / 0.93, ((p.y - r.top) / r.height * 2 - 1) / 0.93]; };
function pick(p) { let b = null, bd = 1e9; for (const m of page.marks) { const q = box(m), d = Math.hypot(p[0] - q.x, p[1] - q.y), e = m.k === "ring" ? Math.abs(d - m.r) - 0.05 : m.pts ? Math.min(...m.pts.map((o) => dist(o, p))) - 0.05 : d - m.s - 0.03; if (e < 0) { const v = m.k === "ring" ? 5 + m.r : q.s; if (v < bd) { bd = v; b = m; } } } return b; }
function place(s, p) { if (sealed) return; mark(); const r = home(page, p[0], p[1]), R = r ? r.r : 0.5, m = s.k === "ring" ? { k: "ring", x: p[0], y: p[1], r: rings(page).length ? 0.22 : 0.5, q: 0.9 } : { k: s.k, id: s.id, x: p[0], y: p[1], s: R * (s.k === "sig" ? 0.3 : 0.17) }; if (m.k === "ring" && !rings(page).length && Math.hypot(...p) < 0.3) m.x = m.y = 0; if (m.k === "sig" && r && Math.hypot(m.x - r.x, m.y - r.y) < R * 0.16) { m.x = r.x; m.y = r.y; } put(m); sel = null; changed(); }
function down(e) {
  if (!page || drag || ink) return; e.preventDefault(); if (sealed) { say("Nothing moves these lines."); return; } const p = at(e, cv); try { cv.setPointerCapture(e.pointerId); } catch (_) { /* a synthetic pointer */ }
  if (tool === "stamp") { if (stamp) place(stamp, p); else say("Choose a mark to stamp first."); return; }
  if (tool === "select") { if (sel) { const b = box(sel), s = b.s * 1.16 + 0.02; if (dist(p, [b.x + s, b.y + s]) < 0.09) { drag = { size: 1, d0: Math.max(0.03, dist(p, [b.x, b.y])), was: JSON.stringify(sel), undo: snap() }; return; } } sel = pick(p); picked(); if (sel) drag = { p, was: JSON.stringify(sel), undo: snap() }; return; }
  if (tool === "draw" && pend.length && far(pend, p)) flush(); if (page) ink = [p];
}
function move(e) {
  if (!page) return; if (drag) { const p = at(e, cv), o = JSON.parse(drag.was); drag.moved = true; if (drag.size) { const b = box(o), k = clamp(dist(p, [b.x, b.y]) / drag.d0, 0.2, 6); if (sel.k === "ring") sel.r = clamp(o.r * k, 0.06, 1); else if (sel.pts) sel.pts = o.pts.map((q) => [b.x + (q[0] - b.x) * k, b.y + (q[1] - b.y) * k]); else sel.s = clamp(o.s * k, 0.02, 0.6); } else { const dx = p[0] - drag.p[0], dy = p[1] - drag.p[1]; if (sel.pts) sel.pts = o.pts.map((q) => [q[0] + dx, q[1] + dy]); else { sel.x = clamp(o.x + dx, -1.1, 1.1); sel.y = clamp(o.y + dy, -1.1, 1.1); } } comp = compile(page); readout(); return; }
  if (!ink) return; for (const q of e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]) { const p = at(q, cv); if (dist(p, ink[ink.length - 1]) > 0.006) ink.push(p); }
}
function lift() {
  if (drag) { if (drag.moved) { undo.push(drag.undo); redo.length = 0; changed(); } drag = null; return; } if (!ink || !page) return; const s = ink; ink = null; if (s.length < 2) return;
  if (tool === "path" || tool === "fig") { if (s.length < 6) return; mark(); const m = { k: tool, pts: simplify(s, 32) }, b = bounds([s]), r = home(page, b.cx, b.cy); page.marks = page.marks.filter((q) => !(q.k === tool && home(page, box(q).x, box(q).y) === r)); put(m, [s]); say(tool === "path" ? "It will fly that line." : "It will take that shape."); changed(); return; }
  const r = asRing(s, 0.1); if (r === "open") { ghosts.push({ t: now(), strokes: [s] }); say("The ring is not closed. Bring the end back to the start."); return; }
  if (r) { flush(); if (!page) return; mark(); put(r, [s]); say(r.q > 0.85 ? "A true ring. Nothing spills." : r.q > 0.55 ? "A ring." : "A ring, of sorts. It will spill a little."); changed(); return; }
  pend.push(s); pendT = lastInk = now();
}

/* ---------------------------------------------------------------
   Beside the page
   --------------------------------------------------------------- */
const I = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const TOOLS = [["draw", "Draw", "M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3"], ["stamp", "Stamp", "M9 11V6a3 3 0 0 1 6 0v5l3 3v3H6v-3zM5 21h14"], ["select", "Move", "M6 3l12 9-6 1-3 6z"], ["path", "Path", "M4 19c6 0 2-7 8-7s2-7 8-7"], ["fig", "Figure", "M12 3l3 9 4 1-4 2-1 6h-4l-1-6-4-2 4-1z"]];
function steps() { if (!el.step) return; el.step.hidden = !lesson; if (!lesson) return; if (lesson === "free") el.step.innerHTML = "Say something new: a ring, <b>two sigils</b> in the middle, and a throw at the top."; else el.step.innerHTML = ["<b>1.</b> Draw one big <b>ring</b>. Bring the end back to the start.", "<b>2.</b> A <b>triangle</b> in the middle, point up. That is fire.", "<b>3.</b> An <b>arrow</b> at the top, inside the ring, pointing up. That is throw."][stage()] + " Or use Stamp."; }
const stage = () => (!rings(page).length ? 0 : !page.marks.some((m) => m.k === "sig" && m.id === "f") ? 1 : 2);
function picked() { el.del.disabled = !sel; if (sel) say(sel.k === "ring" ? "Ring. Its size is how much mana it pours." : sel.k === "path" ? "Path. The line it flies." : sel.k === "fig" ? "Figure. Its outline is the form; its points are how sharp." : T(sel).name + ". " + T(sel).help); }
function readout() {
  if (!el.read || !page) return; const c = comp, st = H.stats; if (sealed) return tell(); if (!c.ok) { el.read.innerHTML = `<p class="fgSay">${page.marks.length ? esc(c.warn[0]) : "An empty page. Draw a ring, put a sigil in it, and tell it where to go."}</p>`; return; }
  const s = substance(c.root.mix), air = st.airHold, skin = Math.round(st.skinHold * (H.hero.flags.nightink ? 1.5 : 1) * 10) / 10, gear = SLOTS.map((k) => H.hero.eq[k]).filter(Boolean).sort((a, b) => holds(b) - holds(a))[0], tick = (n, v) => `<span class="${c.strain <= v ? "ok" : "no"}">${esc(n)} ${v}</span>`;
  el.read.innerHTML = `<div class="fgSub"><i style="background:linear-gradient(135deg,${s.a},${s.b})"></i><b>${esc(s.name)}</b><small>${c.root.bare ? "" : Math.round(s.T) + "°"}</small></div><p class="fgSay">${esc(c.text)}</p>${c.warn.map((w) => `<p class="fgWarn">${esc(w)}</p>`).join("")}${c.risk > 0 ? `<p class="fgWarn"><b>${c.risk < 0.2 ? "It may slip" : c.risk < 0.5 ? "It is not safe" : "It will not hold"}: ${Math.round(c.risk * 100)} in 100.</b> ${esc(c.why.join(", and "))}.</p>` : ""}
    <div class="fgBar${c.cost > st.maxMana ? " bad" : ""}"><i style="width:${clamp(c.cost / st.maxMana * 100, 2, 100)}%"></i><b>${c.cost} of ${st.maxMana} mana</b></div><div class="fgHold">Strain <b>${c.strain}</b> ${item || cloth != null ? tick(CANVAS[item ? item.t : cloth].name.toLowerCase(), CANVAS[item ? item.t : cloth].hold) : '<span class="no">slate: not kept</span>'} ${tick("air", air)} ${tick("skin", skin)} ${gear ? tick(nameOf(gear), holds(gear)) : ""}</div>
    <table>${c.bill.map((b) => `<tr${b.depth ? ' class="kid"' : ""}><td>${esc(b.what)}</td><td>${b.v > 0 ? "" : "−"}${Math.abs(Math.round(b.v * 10) / 10)}</td></tr>`).join("")}<tr class="sum"><td>wakes in</td><td>${c.time} s</td></tr></table>`;
}
function palette() {
  el.side.innerHTML = ""; const add = (title, items) => { el.side.append(h("h4", "", title)); const g = h("div", "fgPal"); for (const [s, name, svg, col] of items) { const b = h("button", "fgSt", svg + `<span>${name}</span>`); b.type = "button"; if (col) b.style.setProperty("--c", col); if (stamp && stamp.k === s.k && stamp.id === s.id) b.classList.add("on"); b.title = s.k === "ring" ? "Closes the sentence" : T(s).help; b.addEventListener("click", () => { stamp = s; setTool("stamp"); say(name + ". " + b.title); palette(); }); b.addEventListener("pointerdown", (e) => { if (e.pointerType === "touch") return; const up = (q) => { removeEventListener("pointerup", up); const p = at(q, cv); if (shown && page && Math.abs(p[0]) < 1.07 && Math.abs(p[1]) < 1.07) place(s, p); }; addEventListener("pointerup", up); }); g.append(b); } el.side.append(g); };
  add("What", [[{ k: "ring" }, "Ring", `<svg viewBox="-1.25 -1.25 2.5 2.5" class="sg"><circle r="1" fill="none" stroke="currentColor" stroke-width=".17"/></svg>`], ...ELEMENTS.map((e) => [{ k: "sig", id: e }, SIGILS[e].name, svgOf(SIGILS[e]), deep[e]])]); for (const [q, t] of QUESTIONS) add(t, Object.keys(SIGNS).filter((k) => SIGNS[k].q === q).map((k) => [{ k: "sign", id: k }, SIGNS[k].name, svgOf(SIGNS[k])]));
}
function list() {
  el.side.innerHTML = ""; const had = CANVAS.map((c, t) => [c, t, H.all().filter((i) => i.k === "canvas" && i.t === t).reduce((a, i) => a + i.n, 0)]).filter((q) => q[2]); el.side.append(h("h4", "", "Start a new one on"));
  for (const [c, t, n] of had) { const nw = h("button", "fgNew", `<b>${c.name}</b><small>${n} left, holds ${c.hold}</small>`); nw.type = "button"; nw.style.setProperty("--cl", "#" + c.col.toString(16).padStart(6, "0")); nw.addEventListener("click", () => { store(); load(null, t); setSide("signs"); }); el.side.append(nw); } if (!had.length) el.side.append(h("p", "fgNone", "No blank canvas. Ink sellers have them, and so do chests.")); { const nw = h("button", "fgNew slate", "<b>The slate</b><small>to try things; not kept</small>"); nw.type = "button"; nw.addEventListener("click", () => { store(); load(null, null); setSide("signs"); }); el.side.append(nw); } let armed = null;
  const all = H.all().filter((i) => i.k === "script"), mine = all.filter((i) => !i.src), found = all.filter((i) => i.src).sort((x, y) => rankOf(y.src) - rankOf(x.src));
  for (const [title, l] of [["Yours", mine], ["Magic Scripts", found]]) { if (l.length) el.side.append(h("h4", "", title)); for (const i of l) {
    const p = pageOf(i), c = compile(p), at = H.placeOf(i) || "", on = (w) => (at === w ? "on" : ""), short = !i.src && c.strain > CANVAS[i.t].hold, r = h("div", "fgPage" + (item === i ? " on" : ""), `<button type="button" class="nm"><img alt="" src="${picture(i)}"><b>${esc(p.name || "Untitled")}</b><small class="${short ? "bad" : ""}">${short ? "Too much for its canvas" : (i.src ? "Rank " + RANKS[rankOf(i.src)] + ", " : "") + Math.round(c.cost * groove(i)) + " mana"}</small></button><div class="sl">${[0, 1, 2, 3, 4, 5].map((n) => `<button type="button" data-to="hot:${n}" class="${on("hot:" + n)}" aria-label="Belt slot ${n + 1}">${n + 1}</button>`).join("")}<button type="button" data-to="eq:second" class="${on("eq:second")}" aria-label="Off hand">Off</button></div>${i.src ? "" : '<div class="sl"><button type="button" data-a="dup">Copy out</button><button type="button" data-a="del">Scrape it clean</button></div>'}`);
    r.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.to) { const no = H.move(H.placeOf(i), at === b.dataset.to ? "bag" : b.dataset.to); if (no) say(no); } else if (b.dataset.a === "dup") { store(); const t = CANVAS.findIndex((q, k) => q.hold >= c.strain && H.all().some((o) => o.k === "canvas" && o.t === k)); if (t < 0) say("That wants a blank canvas that will hold it."); else { H.useCanvas(t); keepNew(ownScript(Object.assign({}, p, { name: ((p.name || "Page") + " again").slice(0, 28) }), t)); say("Copied out on " + CANVAS[t].name.toLowerCase() + "."); } } else if (b.dataset.a === "del") { if (armed !== i) { armed = i; b.textContent = "Sure?"; return; } const open_ = item === i; if (open_) { clearTimeout(saveT); page = null; item = null; } H.lose(i); keepNew(canvasOf(i.t, 1)); say("Scraped. The canvas is as good as it was, nearly."); if (open_) load(null, i.t); } else { store(); load(i); } list(); }); el.side.append(r);
  } }
}
/* What there is to say of a script somebody else wrote: as much of its reading as is left, whose it was, and what is told of it. */
function tell() {
  const k = item.src, r = rankOf(k), t = taleOf(k), c = comp, s = substance(c.root.mix), odd = strange(item, H.hero.lvl), R = RANK[r];
  el.read.innerHTML = `<div class="fgSub"><i style="background:linear-gradient(135deg,${s.a},${s.b})"></i><b>Rank ${RANKS[r]}</b><small>${r < 4 ? esc(s.name) : ""}</small></div><p class="fgSay faint">${esc(legible(item))}</p><p class="fgSay"><em>${esc(PRIMER[k].lore)}</em></p><p class="fgSay">${esc(t.tale).replace(/\*([^*]+)\*/g, "<i>$1</i>")}</p><table><tr><td>Written by</td><td>${esc(t.hand)}</td></tr><tr><td>On</td><td>${CANVAS[item.t].name.toLowerCase()}</td></tr><tr><td>Mana</td><td>${Math.round(c.cost * (1.12 - item.t * 0.03) * (1 + odd) * groove(item))}</td></tr></table>${odd ? `<p class="fgWarn">It was written for a steadier hand. It costs you ${Math.round(odd * 100)}% more, and less with every level up to ${R.lvl}.</p>` : ""}${c.risk > 0 ? `<p class="fgWarn"><b>Badly drawn. It gets away ${Math.round(c.risk * 100)} times in 100</b>, and does not mind whom it hurts.</p>` : ""}<p class="fgSay faint">${esc(R.line)}</p>`;
}
let mixA = ["f", 1], mixB = ["w", 1], mixK = 50;
function codex() {
  const card = (d, sub, col) => `<div class="fgCard"${col ? ` style="--c:${col}"` : ""}>${svgOf(d)}<div><b>${d.name}</b>${sub ? `<small>${sub}</small>` : ""}<p>${d.help}</p></div></div>`; let t = `<h3>Mixtures</h3><div class="fgMix"></div><div class="fgPairs">`;
  for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) { const s = substance({ [ELEMENTS[i]]: 1, [ELEMENTS[j]]: 1 }); t += `<button type="button" data-p="${ELEMENTS[i]}${ELEMENTS[j]}" style="--a:${s.a};--b:${s.b}">${SIGILS[ELEMENTS[i]].name} + ${SIGILS[ELEMENTS[j]].name}<b>${s.name}</b></button>`; }
  t += "</div><h3>Sigils: what</h3><div class='fgCards'>" + ELEMENTS.map((e) => card(SIGILS[e], "inverted: " + SIGILS[e].anti, deep[e])).join("") + "</div>"; for (const [q, n] of QUESTIONS) t += `<h3>${n}</h3><div class='fgCards'>` + Object.keys(SIGNS).filter((k) => SIGNS[k].q === q).map((k) => card(SIGNS[k])).join("") + "</div>"; el.codex.innerHTML = t; mixer();
  el.codex.querySelectorAll("[data-p]").forEach((b) => b.addEventListener("click", () => { mixA = [b.dataset.p[0], 1]; mixB = [b.dataset.p[1], 1]; mixK = 50; mixer(); el.codex.scrollTop = 0; }));
}
function mixer() {
  const m = el.codex.querySelector(".fgMix"), pickr = (v, n) => `<span>${ELEMENTS.map((e) => `<button type="button" data-n="${n}" data-e="${e}" class="${v[0] === e ? "on" : ""}" style="--c:${deep[e]}" aria-label="${SIGILS[e].name}">${svgOf(SIGILS[e])}</button>`).join("")}<button type="button" data-n="${n}" data-e="!" class="inv${v[1] < 0 ? " on" : ""}">Invert</button></span>`; const f = () => { const x = {}; x[mixA[0]] = (x[mixA[0]] || 0) + mixA[1] * (100 - mixK); x[mixB[0]] = (x[mixB[0]] || 0) + mixB[1] * mixK; const s = substance(x), L = [["hot", s.heat], ["cold", s.cold], ["hard", s.rigid], ["wet", s.wet], ["push", s.push], ["pull", s.pull], ["charge", s.charge], ["mends", s.mend], ["hides", s.veil], ["poison", s.blight], ["withers", s.wither], ["roots", s.growth], ["unmakes", s.nul], ["lifts", s.lift]].filter((q) => q[1] > 0.12).sort((a, b) => b[1] - a[1]).slice(0, 5); m.querySelector("output").innerHTML = `<i style="background:linear-gradient(135deg,${s.a},${s.b})"></i><b>${s.name}</b><small>${Math.round(s.T)}°${L.map((q) => ", " + q[0]).join("")}</small>`; };
  m.innerHTML = pickr(mixA, 0) + `<input type="range" min="5" max="95" value="${mixK}" aria-label="Share of each">` + pickr(mixB, 1) + "<output></output>"; m.querySelector("input").addEventListener("input", (e) => { mixK = +e.target.value; f(); }); m.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => { const v = b.dataset.n === "0" ? mixA : mixB; if (b.dataset.e === "!") v[1] *= -1; else v[0] = b.dataset.e; mixer(); })); f();
}
function setTool(t) { if (page && !sealed) flush(); tool = t; if (t !== "select") sel = null; root.querySelectorAll("[data-tool]").forEach((b) => b.classList.toggle("on", b.dataset.tool === t)); el.del.disabled = !sel; }
function setSide(s) { side = s; root.querySelectorAll("[data-side]").forEach((b) => b.classList.toggle("on", b.dataset.side === s)); root.classList.toggle("codexOn", s === "codex"); if (s === "codex") codex(); else if (s === "pages") list(); else palette(); }
/** Open a script; or, with none, a new page on that make of canvas, or on the slate. */
function load(i, t) {
  item = i || null; sealed = !!(i && i.src); cloth = i ? null : t == null ? null : t; stale = true; page = i ? cleanPage(pageOf(i)) : fresh(); if (!page.name) page.name = "Untitled page"; root.classList.toggle("sealed", sealed); root.classList.toggle("slate", !i && cloth == null); el.leaf.style.setProperty("--cl", !i && cloth == null ? "#59626a" : "#" + CANVAS[i ? i.t : cloth].col.toString(16).padStart(6, "0")); el.name.disabled = sealed || !i && cloth == null; undo = []; redo = []; pend = []; ink = null; sel = null; el.name.value = page.name; comp = compile(page); readout(); steps(); say(sealed ? "Sealed: the lines are in the cloth." : i ? "" : cloth == null ? "Chalk. Nothing on the slate is kept." : `A blank ${CANVAS[cloth].name.toLowerCase()}. It holds ${CANVAS[cloth].hold} of strain.`);
}

export function init() {
  root = document.getElementById("forge"); if (!root) return; root.classList.add("forge"); root.hidden = true;
  root.innerHTML = `<div class="fg" role="dialog" aria-label="Grimoire"><header><nav><button type="button" data-side="signs">Signs</button><button type="button" data-side="pages">Pages</button><button type="button" data-side="codex">Codex</button></nav><input class="fgName" maxlength="28" aria-label="Name of this page" spellcheck="false"><button type="button" class="fgX" aria-label="Close">${I("M6 6l12 12M18 6L6 18")}</button></header>
    <div class="fgBody"><aside class="fgSide"></aside><main><p class="fgStep" hidden></p><div class="fgLeaf"><canvas></canvas></div><p class="fgNote" aria-live="polite"></p><div class="fgTools">${TOOLS.map((t) => `<button type="button" data-tool="${t[0]}">${I(t[2])}<span>${t[1]}</span></button>`).join("")}<em></em><button type="button" data-do="undo">${I("M9 7L4 12l5 5M4 12h10a5 5 0 0 1 0 10h-2")}<span>Undo</span></button><button type="button" data-do="redo">${I("M15 7l5 5-5 5M20 12H10a5 5 0 0 0 0 10h2")}<span>Redo</span></button><button type="button" data-do="del">${I("M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13")}<span>Remove</span></button><button type="button" data-do="clear">${I("M4 20h16M7 16l9-11 4 4-8 9H9z")}<span>Clear</span></button></div></main><aside class="fgRead"></aside><section class="fgCodex"></section></div></div>`;
  const q = (s) => root.querySelector(s); el = { side: q(".fgSide"), read: q(".fgRead"), name: q(".fgName"), note: q(".fgNote"), step: q(".fgStep"), codex: q(".fgCodex"), leaf: q(".fgLeaf"), del: q("[data-do=del]") }; cv = q("canvas"); cx = cv.getContext("2d");
  cv.addEventListener("pointerdown", down); cv.addEventListener("pointermove", move); cv.addEventListener("pointerup", lift); cv.addEventListener("pointercancel", lift); q(".fgX").addEventListener("click", close);
  el.name.addEventListener("input", () => { if (page) { page.name = el.name.value; clearTimeout(saveT); saveT = setTimeout(store, 500); } }); root.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.tool) { setTool(b.dataset.tool); if (tool === "stamp" && side !== "signs") setSide("signs"); say({ draw: "Draw with a finger or the mouse.", stamp: "Choose a mark, then tap the page.", select: "Tap a mark to move it; drag its corner to size it.", path: "Draw the line it should fly, inside its ring.", fig: "Draw the outline it should take, inside its ring." }[tool]); } if (b.dataset.side) setSide(b.dataset.side); const d = b.dataset.do; if (d && page && !sealed) { flush(); if (!page) return; if (d === "undo") back(undo, redo); if (d === "redo") back(redo, undo); if (d === "clear" && page.marks.length) { mark(); page.marks = []; sel = null; changed(); } if (d === "del" && sel) remove(); } });
  addEventListener("keydown", (e) => {
    if (airOn) { const b = save.settings.binds.draw || []; if (e.code === "Escape" || b.includes(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) closeAir(); } return; } if (!shown) return; if (e.code === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); close(); return; } if (e.target.tagName === "INPUT" || !page) return; if ((e.ctrlKey || e.metaKey) && e.code === "KeyZ") { e.preventDefault(); e.shiftKey ? back(redo, undo) : back(undo, redo); } else if ((e.code === "Delete" || e.code === "Backspace") && sel) { e.preventDefault(); remove(); }
  }, true);
}
function remove() { mark(); page.marks = page.marks.filter((m) => m !== sel); sel = null; el.del.disabled = true; changed(); }
/** Open the book. { item } a script, { canvas: t } a new page on that, { lesson: "fire" | "free" } from story.js. */
export function open(o) { o = o || {}; if (!root || !H.hero) return; if (airOn) closeAir(); if (document.pointerLockElement) document.exitPointerLock(); lesson = o.lesson || null; shown = true; S.ui = true; root.hidden = false; const have = H.all(), blankT = CANVAS.findIndex((c, t) => have.some((i) => i.k === "canvas" && i.t === t)), blank = blankT < 0 ? null : blankT, was = o.item || (!lesson && o.canvas == null && (item && have.includes(item) ? item : have.find((i) => i.k === "script" && !i.src) || have.find((i) => i.k === "script"))); load(was || null, o.canvas != null ? o.canvas : lesson ? blank || 0 : blank); if (lesson) { page.name = el.name.value = lesson === "fire" ? "Fireball" : "My own"; say(""); } setTool(save.settings.stamp ? "stamp" : "draw"); setSide(lesson || o.canvas != null ? "signs" : "pages"); if (!raf) raf = requestAnimationFrame(frame); }
export function close() { if (airOn) return closeAir(); if (!shown) return; if (page) { flush(); store(); } if (lesson === "free" && item && !sealed) H.equip(item, "second"); /* so that the lesson can say which button */ shown = false; S.ui = false; root.hidden = true; lesson = null; ink = null; drag = null; emit("forgeClosed"); }

/* ---------------------------------------------------------------
   The air
   --------------------------------------------------------------- */
let airOn = false, A = null; export const airOpen = () => airOn;
/** Draw on the air: time slows, the hand leaves light, and a closed sentence goes off by itself. */
export function openAir() {
  if (airOn || shown || !H.me || H.me.dead) return; if (document.pointerLockElement) document.exitPointerLock(); airOn = true; S.ui = true; if (S.net.role === "solo") S.slow = 0.25;
  const w = h("div", "airForge", `<canvas></canvas><p>A sigil, its signs, and a ring round it.</p><button type="button" aria-label="Let it go">${I("M6 6l12 12M18 6L6 18")}</button><button type="button" class="airUndo" aria-label="Take back the last stroke">${I("M9 7L4 12l5 5M4 12h10a5 5 0 0 1 0 10h-2")}</button><div class="airSigs">${ELEMENTS.map((e) => `<button type="button" data-sig="${e}" style="--c:${SIGILS[e].color}" aria-label="${SIGILS[e].name}">${svgOf(SIGILS[e])}<span>${SIGILS[e].name}</span></button>`).join("")}</div>`); document.getElementById("app").append(w); const c = w.querySelector("canvas"); A = { w, c, x: c.getContext("2d"), p: w.querySelector("p"), page: emptyPage("Drawn on the air"), pend: [], ink: null, t: now(), last: "", dead: [], undo: [], lack: false, settle: new Map(), raf: 0 }; w.querySelector(".airUndo").addEventListener("click", airBack); w.querySelectorAll("[data-sig]").forEach((b) => b.addEventListener("click", () => airStamp(b.dataset.sig))); w.querySelector("button:not([class]):not([data-sig])").addEventListener("click", closeAir);
  const at2 = (e) => { const p = toApp(e.clientX, e.clientY), r = appRect(c.getBoundingClientRect()), k = Math.min(r.width, r.height) * 0.45; return [(p.x - r.left - r.width / 2) / k, (p.y - r.top - r.height / 2) / k]; };
  c.addEventListener("pointerdown", (e) => { e.preventDefault(); if (A.ink) return; try { c.setPointerCapture(e.pointerId); } catch (_) { /* fine */ } const p = at2(e); if (A.pend.length && far(A.pend, p)) airFlush(); if (A) { A.ink = [p]; A.t = now(); } }); c.addEventListener("pointermove", (e) => { if (!A || !A.ink) return; const l = e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const q of l.length ? l : [e]) { const p = at2(q); if (dist(p, A.ink[A.ink.length - 1]) > 0.006) A.ink.push(p); } A.t = now(); }); // everywhere the finger was, not only where it was once a frame
  const up = () => { if (!A || !A.ink) return; const s = A.ink; A.ink = null; A.t = now(); if (s.length < 2) return; const r = asRing(s, 0.16); if (r === "open") { A.dead.push({ t: now(), s: [s] }); A.p.textContent = "The ring is not closed."; return; } if (r) { airFlush(); airKeep(); A.page.marks.push(r); A.settle.set(r, now()); A.last = "ring"; } else A.pend.push(s); }; c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up); A.raf = requestAnimationFrame(airFrame);
}
function airFlush() { if (!A.pend.length) return; const all = A.pend; A.pend = []; for (const g of split(all)) airRead(g); }
/** Before anything is changed, so that it can be taken back. */
const airKeep = () => { A.undo.push(JSON.stringify(A.page.marks)); };
function airBack() { if (!A) return; if (A.pend.length) A.pend.pop(); else if (A.undo.length) { A.page.marks = JSON.parse(A.undo.pop()); A.last = "mark"; } A.t = now(); A.p.textContent = ""; }
/** A sigil by touching it: in the innermost ring there is, or in the middle. */
function airStamp(id) { if (!A) return; airFlush(); airKeep(); const r = rings(A.page).sort((a, b) => a.r - b.r)[0], m = { k: "sig", id, x: r ? r.x : 0, y: r ? r.y : 0, s: r ? r.r * 0.5 : 0.24 }; A.page.marks.push(m); A.settle.set(m, now()); A.last = "mark"; A.t = now(); A.p.textContent = SIGILS[id].name; }
/** Drawn over a sign that came out wrong: the new one is what was meant. */
const over = (m) => m.k === "sign" && A.page.marks.find((o) => o.k === "sign" && o.id !== m.id && Math.hypot(o.x - m.x, o.y - m.y) < Math.min(o.s, m.s) * 0.6 && o.s / m.s < 1.8 && m.s / o.s < 1.8);
function airRead(g) { airKeep(); const r = lone(g) ? (read(A.page, g).bar ? read(A.page, g) : { why: "One line is not a sign yet." }) : read(A.page, g), o = r.mark && over(r.mark); if (r.why) A.undo.pop(); if (o) A.page.marks = A.page.marks.filter((m) => m !== o); if (r.why) { A.dead.push({ t: now(), s: g }); A.p.textContent = r.why; return; } if (r.bar) r.bar.id = r.bar.id === "f" ? "a" : "e"; else { A.page.marks.push(r.mark); A.settle.set(r.mark, now()); } A.last = "mark"; A.p.textContent = T(r.bar || r.mark).name; }
function airFrame() {
  if (!A) return; A.raf = requestAnimationFrame(airFrame); if (!H.me || H.me.dead) return closeAir(); const t = now(), x = A.x, d = Math.min(devicePixelRatio || 1, 2), W = Math.round(A.c.clientWidth * d), Q = Math.round(A.c.clientHeight * d); if (A.c.width !== W || A.c.height !== Q) { A.c.width = W; A.c.height = Q; } const k = Math.min(W, Q) * 0.45, P = (p) => [W / 2 + p[0] * k, Q / 2 + p[1] * k]; const still = A.ink ? 0 : t - A.t;
  if (A.pend.length && still > (lone(A.pend) ? 1500 : 650)) airFlush(); // a line by itself is waited for: it is the shaft of something
  // a ring drawn last is a full stop; one drawn first waits longer, for the rest of the sentence
  const sig = A.page.marks.some((m) => m.k === "sig"), rg = rings(A.page).length, wait = A.last === "ring" ? 500 : 1500; let u = 0; if (rg && sig && !A.pend.length && !A.ink) { u = clamp(still / wait, 0, 1); if (u >= 1) return airCast(); }
  const lack = !sig && rg > 0 && !A.pend.length && !A.ink && still > 700; if (lack !== A.lack) { A.lack = lack; A.w.classList.toggle("lack", lack); if (lack) A.p.textContent = "It has no element yet. Tap one below, or draw it."; }
  x.clearRect(0, 0, W, Q); x.lineCap = x.lineJoin = "round"; x.globalCompositeOperation = "lighter"; const glow = (pts, col, a, w) => { if (pts.length < 2) return; x.strokeStyle = col; for (const [m, b] of [[4.5, 0.12], [2.2, 0.3], [0.8, 1]]) { x.globalAlpha = a * b; x.lineWidth = w * m; x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(...P(p)) : x.moveTo(...P(p)))); x.stroke(); } }; const w = k * 0.013;
  for (const m of A.page.marks) { const a = clamp((t - (A.settle.get(m) || 0)) / 260, 0, 1), col = m.k === "sig" ? SIGILS[m.id].color : "#ffe3a0", b = w * (1 + (1 - a) * 2 + u * 0.8); if (m.k === "ring") { const o = []; for (let i = 0; i <= 64; i++) { const g = i / 64 * TAU - TAU / 4; o.push([m.x + Math.cos(g) * m.r, m.y + Math.sin(g) * m.r]); } glow(o, col, 1, b); if (u > 0) glow(o.slice(0, Math.max(2, Math.ceil(u * 65))).map((p) => [m.x + (p[0] - m.x) * 1.07, m.y + (p[1] - m.y) * 1.07]), "#ffffff", 0.9, w); } else for (const s of T(m).strokes) glow(s.map((p) => [m.x + p[0] * m.s, m.y + p[1] * m.s]), col, a, b); }
  for (const s of [...A.pend, ...(A.ink ? [A.ink] : [])]) glow(s, "#bfe6ff", 1, w); A.dead = A.dead.filter((g) => t - g.t < 700); for (const g of A.dead) for (const s of g.s) glow(s, "#ff7a5a", 1 - (t - g.t) / 700, w); x.globalAlpha = 1; x.globalCompositeOperation = "source-over";
}
function airCast() {
  const p = A.page, r = rings(p).sort((a, b) => b.r - a.r)[0], q = Object.assign(emptyPage(p.name), { marks: p.marks.map((m) => Object.assign({}, m, { x: m.x - r.x, y: m.y - r.y })) }), c = compile(q); let no = !c.ok ? c.warn[0] : c.strain > H.stats.airHold ? `The air cannot hold that much: strain ${c.strain} of ${H.stats.airHold}.` : ""; if (!no && H.castDrawn) no = H.castDrawn(cleanPage(q));
  if (no) { A.dead.push({ t: now(), s: p.marks.flatMap((m) => (m.k === "ring" ? [] : T(m).strokes.map((s) => s.map((o) => [m.x + o[0] * m.s, m.y + o[1] * m.s])))) }); p.marks = []; A.last = ""; A.p.textContent = no; A.t = now(); return; } closeAir();
}
function closeAir() { if (!airOn) return; cancelAnimationFrame(A.raf); A.w.remove(); A = null; airOn = false; S.ui = false; S.slow = 1; emit("forgeClosed"); }
export { closeAir }; void lastInk;
