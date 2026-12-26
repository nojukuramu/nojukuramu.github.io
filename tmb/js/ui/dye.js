/* ui/dye.js — the dyer's page (menus.js, dye): dip it, do a part of it, or take the brush to it yourself.
 *
 * Everything is tried on a copy (ui.try): you stand beside it wearing that copy, the bill follows every change, and nothing is
 * spent until you say so. The sheet you draw on is the thing itself held up to be looked at (coat.js, pattern), so there is no
 * guessing where on a sleeve a line will come out. Coming nearer and dragging the sheet about are the grimoire's own (forge.js, looker);
 * the strips to mix a colour on are looks.js's. */
import { h } from "../util.js"; import { toApp, appRect } from "../orient.js"; import { PHONE } from "../gfx.js"; import * as H from "../hero.js"; import * as I from "../items.js"; import { shows } from "../arms.js"; import { pattern, strokes, ROWS } from "../coat.js"; import { pack, clean, partsOf, pointsIn, POTS, MAX } from "../dyes.js"; import { looker, aimAt, view } from "./forge.js"; import { icon } from "./icons.js";

const css = (c) => "#" + (c & 0xffffff).toString(16).padStart(6, "0"), copy = (v) => JSON.parse(JSON.stringify(v)), DOT = 0.007;
export const WAYS = [["dip", "Dip it"], ["part", "Parts"], ["hand", "By hand"]];
/** A copy to try things on, made once for each thing picked. art is always there, if only empty: that is what has the sheet cut. */
export function begin(ui, i) { ui.of = i.id; ui.try = Object.assign({}, i, { coat: Object.assign({ p: {}, art: [] }, copy(i.coat || {})) }); ui.gone = []; ui.view = view(); ui.seen_ = 0; ui.side = I.BASE[i.k].slot === "cloak" ? 1 : 0; ui.part = "a"; if (ui.col == null) ui.col = POTS[6]; ui.lit = !!ui.lit; ui.wide = ui.wide || 0.06; ui.way = ui.way || "dip"; }
export const changed = (ui, i) => JSON.stringify(clean(ui.try.coat) || 0) !== JSON.stringify(clean(i.coat) || 0);
/** What you have on, with the copy in its place. A thing for the hands is held up by itself. */
export function wearing(i) { const s = I.BASE[i.k].slot, e = Object.assign({}, H.hero.eq, { second: null }, { [s]: i }); /* eq.weapon and eq.main are looked up and do not come along (hero.js, hands): empty hands, unless it is for them */ if (s === "weapon") e.main = i; if (s === "chest") e.cloak = null; /* or there is no seeing the back of it */ return e; }
/** What of that figure is the thing itself, for the sheet; null until it is dressed. */
function bitsOf(F, i) { if (!F) return null; const s = I.BASE[i.k].slot; if (s === "weapon" || s === "second") { const m = F.hold.R && F.hold.R.userData.bits ? F.hold.R : F.hold.L; return m && m.userData.bits ? { bits: m.userData.bits, asp: m.userData.asp } : null; } const r = F.artRows && F.artRows[ROWS.indexOf(s) + 1]; return r && F.bits ? { bits: F.bits.map((b) => Object.assign({}, b, { row: r })), asp: 1 } : null; }

/** The left leaf. b: where it goes; redraw(): all of the page again; told(): the copy has changed. Gives { fitted(F) }, to be called when the figure has been dressed. */
export function panel(b, i, ui, redraw, told) {
  const C = ui.try.coat, seen = [], tell = () => { for (const f of seen) f(); }, seg = (l, on, go, cls) => { const g = h("div", "seg " + (cls || "")); for (const [k, n] of l) { const q = h("button", k === on ? "on" : "", n); q.type = "button"; q.setAttribute("aria-pressed", k === on); q.onclick = () => go(k); g.append(q); } return g; };
  b.append(seg(WAYS, ui.way, (k) => { ui.way = k; redraw(); }, "ways3"));
  const parts = ui.parts && ui.parts.id === i.id ? ui.parts.l : (ui.parts = { id: i.id, l: partsOf(i.k, I.BASE[i.k]).filter(([k]) => { const s = I.BASE[i.k].slot; if (s !== "weapon" && s !== "second") return true; const l = I.lookOf(Object.assign({}, i, { coat: undefined })); return shows(i.k, l.t, l, k); }) }).l; if (!parts.some(([k]) => k === ui.part)) ui.part = parts[0][0]; const hand = ui.way === "hand";
  if (ui.way === "part") b.append(seg(parts, ui.part, (k) => { ui.part = k; const v = C.p[k] || C.p.all; if (v) { ui.col = v[0]; ui.lit = !!v[1]; } redraw(); }, "picks"));
  /* a colour goes on at once: it is only the copy */
  const stone = ui.way === "part" && ui.part === "gem", lay = () => { if (hand) ui.rag = false; else { const v = [ui.col, ui.lit && !stone ? 1 : 0]; if (ui.way === "dip") C.p = { all: v }; else C.p[ui.part] = v; told(); } tell(); };
  const sheet = hand ? page(b, i, ui, told, tell, seen) : null;

  const g = h("div", "sws pots"); POTS.forEach((c, n) => { const q = h("button"); q.type = "button"; q.style.setProperty("--c", css(c)); q.setAttribute("aria-label", "Colour " + (n + 1)); q.onclick = () => { ui.col = c; lay(); }; seen.push(() => { const on = ui.col === c && !(hand && ui.rag); q.classList.toggle("on", on); q.setAttribute("aria-pressed", on); }); g.append(q); }); b.append(g);
  const d = h("details", "rgb"), s = h("summary", "", "<i></i><b>Mix your own</b><small></small>"); d.open = !!ui.mixing; d.ontoggle = () => { ui.mixing = d.open; }; d.append(s);
  ["Red", "Green", "Blue"].forEach((n, k) => { const sh = 16 - k * 8, e = h("div", "set chan", `<span>${n}</span>`), r = h("input"), o = h("output"); r.type = "range"; r.min = 0; r.max = 255; r.step = 1; r.setAttribute("aria-label", n); r.oninput = () => { ui.col = ui.col & ~(255 << sh) | r.value << sh; tell(); if (hand) ui.rag = false; }; r.onchange = lay; seen.push(() => { const v = ui.col >> sh & 255; if (+r.value !== v) r.value = v; o.textContent = v; r.style.setProperty("--a", css(ui.col & ~(255 << sh))); r.style.setProperty("--z", css(ui.col | 255 << sh)); }); e.append(r, o); d.append(e); });
  seen.push(() => { s.firstChild.style.background = css(ui.col); s.querySelector("small").textContent = css(ui.col); }); b.append(d);
  if (!stone) { const l = h("label", "set", "<span>Glowing<br><small class='dim'>Wants glowmoss and amber</small></span>"), sw = h("button", "sw"); sw.type = "button"; sw.setAttribute("role", "switch"); sw.setAttribute("aria-label", "Glowing"); sw.onclick = () => { ui.lit = !ui.lit; if (hand || (ui.way === "dip" ? C.p.all : C.p[ui.part])) lay(); else tell(); }; seen.push(() => { sw.classList.toggle("on", ui.lit); sw.setAttribute("aria-checked", ui.lit); }); l.append(sw); b.append(l); }
  if (ui.way === "part" && C.p[ui.part]) { const q = h("button", "b soft", "Leave this part alone"); q.type = "button"; q.onclick = () => { delete C.p[ui.part]; told(); redraw(); }; const r = h("div", "btns"); r.append(q); b.append(r); }
  tell(); return { fitted(F) { if (sheet) sheet(F); } };
}

/* ---------------------------------------------------------------
   The brush
   --------------------------------------------------------------- */
function page(b, i, ui, told, tell, seen) {
  const C = ui.try.coat, V = ui.view, box = h("div", "sheet"), cv = h("canvas"), W = PHONE ? 720 : 1000; let got = null, pat = [null, null], ink = null, hov = null, tidy = null; const top = document.createElement("canvas"); box.append(cv); cv.setAttribute("aria-label", "The sheet to paint on");
  const tool = (ic, t, go, on) => { const q = h("button", "", ic); q.type = "button"; q.title = t; q.setAttribute("aria-label", t); q.onclick = () => { go(); tell(); }; if (on) seen.push(() => { q.classList.toggle("on", !!on()); q.setAttribute("aria-pressed", !!on()); }); return q; }, svg = (p) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${p}"/></svg>`;
  const sides = h("div", "seg"); [["Front", 0], ["Back", 1]].forEach(([n, k]) => { const q = h("button", "", n); q.type = "button"; q.onclick = () => { ui.side = k; fit(); tell(); draw(); if (ui.turn_) ui.turn_(k); }; seen.push(() => { q.classList.toggle("on", ui.side === k); q.setAttribute("aria-pressed", ui.side === k); }); sides.append(q); });
  /* all of it in sight to begin with */ const fit = () => Object.assign(V, view(), { z: got && got.asp > 0.9 ? 0.74 : 1 }), step = () => { told(); draw(); }, bar = h("div", "brushes"); bar.append(sides,
    tool(icon("quill"), "Brush", () => { ui.rag = false; ui.move = false; }, () => !ui.rag && !ui.move), tool(svg("M7 20h12M5 15l9-10 6 5-9 10H9zM10 10l6 5"), "Rag: wipes paint off", () => { ui.rag = true; ui.move = false; }, () => ui.rag && !ui.move), tool(icon("hand"), "Move the sheet", () => { ui.move = !ui.move; }, () => ui.move),
    tool(svg("M12 3v18M9 7L4 12l5 5zM15 7l5 5-5 5z"), "Both halves at once", () => { ui.twin = !ui.twin; }, () => ui.twin),
    tool(svg("M5 9h9a5 5 0 0 1 0 10H9M5 9l4-4M5 9l4 4"), "Undo", () => { if (!C.art.length) return; const s = C.art.pop(); ui.gone.push(s); if (s.twin && C.art.length) ui.gone.push(C.art.pop()); step(); }), tool(svg("M19 9h-9a5 5 0 0 0 0 10h5M19 9l-4-4M19 9l-4 4"), "Redo", () => { const s = ui.gone.pop(); if (!s) return; C.art.push(s); const t = ui.gone[ui.gone.length - 1]; if (t && t.twin) C.art.push(ui.gone.pop()); step(); }),
    tool(svg("M11 5a6 6 0 1 0 0.01 0M16 16l4 4M8 11h6M11 8v6"), "Nearer", () => { aimAt(V, V.z * 1.6); draw(); }), tool(svg("M11 5a6 6 0 1 0 0.01 0M16 16l4 4M8 11h6"), "Further", () => { aimAt(V, V.z / 1.6); draw(); }), tool(icon("x"), "Wipe this side clean", () => { C.art = C.art.filter((s) => s[0] !== ui.side); ui.gone = []; step(); }));
  const wide = h("label", "set", "<span>Width</span>"), r = h("input"), full = h("p", "bad"); r.type = "range"; r.min = 0.01; r.max = 0.4; r.step = 0.005; r.value = ui.wide; r.setAttribute("aria-label", "Width of the brush"); r.oninput = () => { ui.wide = +r.value; hov = [V.x, V.y]; draw(); }; r.onchange = () => { hov = null; draw(); }; wide.append(r); full.hidden = true; full.textContent = "There is no room for more. Rub something out, or undo.";
  b.append(bar, box, full, wide);

  /* where the pointer is: in halves of the sheet from its middle, first as it is on the glass and then as it is on the thing */
  const glass = (e) => { const p = toApp(e.clientX, e.clientY), q = appRect(cv.getBoundingClientRect()), k = q.width / 2; return [(p.x - q.left - q.width / 2) / k, (p.y - q.top - q.height / 2) / k]; }, look = looker(V, glass), at = (e) => { const p = glass(e); return [V.x + p[0] / V.z, V.y + p[1] / V.z]; };
  const room = () => pointsIn(C.art) + (ink ? ink.length * (ui.twin ? 2 : 1) : 0) < MAX.points && C.art.length + (ui.twin ? 2 : 1) <= MAX.strokes;
  const line = (pts, flip) => [ui.side, ui.rag ? -1 : ui.col, Math.round(ui.wide * 1000) / 1000, ui.rag || !ui.lit ? 0 : 1, pack(flip ? pts.map((p) => [-p[0], p[1]]) : pts)];
  let asked = 0; function draw() { if (!asked) asked = requestAnimationFrame(() => { asked = 0; if (box.isConnected) paint(); }); }
  function paint() {
    if (!got) return; const w = cv.width, t = cv.height, x = cv.getContext("2d"), K = w / 2 * V.z, ox = w / 2 - V.x * K, oy = t / 2 - V.y * K; if (!pat[ui.side]) pat[ui.side] = pattern(got.bits, ui.side, got.asp < 0.5 ? 2048 : 1024, got.asp); const P = pat[ui.side], pw = K * 2, ph = pw * got.asp;
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, w, t); x.imageSmoothingQuality = "high"; x.drawImage(P, ox - pw / 2, oy - ph / 2, pw, ph);
    top.width = w; top.height = t; const y = top.getContext("2d"), l = C.art.concat(ink ? [line(ink)].concat(ui.twin ? [line(ink, true)] : []) : []); strokes(y, l, ui.side, ox, oy, pw); y.globalCompositeOperation = "destination-in"; y.drawImage(P, ox - pw / 2, oy - ph / 2, pw, ph); x.globalAlpha = 0.93; x.drawImage(top, 0, 0); x.globalAlpha = 1;
    if (hov && !ui.move) { x.strokeStyle = "#fff"; x.lineWidth = w / 500; x.globalCompositeOperation = "difference"; for (const s of ui.twin ? [1, -1] : [1]) { x.beginPath(); x.arc(ox + hov[0] * s * K, oy + hov[1] * K, ui.wide * K / 2, 0, 7); x.stroke(); } x.globalCompositeOperation = "source-over"; }
  }
  const put = () => { if (!ink) return; const a = line(ink), l = [a]; if (ui.twin) { const m = line(ink, true); m.twin = 1; l.push(m); } ink = null; C.art.push(...l); ui.gone = []; clearTimeout(tidy); tidy = setTimeout(told, 60); draw(); };
  cv.addEventListener("pointerdown", (e) => { e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (_) { /* fine */ } if (look.down(e, e.button > 0 || ui.move)) { ink = null; draw(); return; } full.hidden = room(); if (!room()) return; ink = [at(e)]; draw(); });
  cv.addEventListener("pointermove", (e) => { if (look.move(e)) { draw(); return; } if (e.pointerType !== "touch") hov = at(e); if (ink) { const l = e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const q of l.length ? l : [e]) { const p = at(q), z = ink[ink.length - 1]; if (Math.hypot(p[0] - z[0], p[1] - z[1]) > Math.max(DOT, ui.wide * 0.08) / Math.min(2, Math.max(1, V.z)) && room()) ink.push(p.map((v) => Math.max(-1, Math.min(1, v)))); } } draw(); });
  const up = (e) => { look.up(e); if (e.type === "pointercancel") { ink = null; draw(); } else put(); }; cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up); cv.addEventListener("pointerleave", () => { hov = null; draw(); }); cv.addEventListener("wheel", (e) => { look.wheel(e); draw(); }, { passive: false }); cv.addEventListener("contextmenu", (e) => e.preventDefault());
  return (F) => { const n = bitsOf(F, ui.try); if (!n) return; got = n; box.classList.toggle("tall", got.asp > 0.9); pat = [null, null]; cv.width = W; cv.height = Math.round(W * (got.asp > 0.9 ? 0.76 : Math.max(got.asp, 0.42))); if (!ui.seen_) { ui.seen_ = 1; fit(); } draw(); };
}
