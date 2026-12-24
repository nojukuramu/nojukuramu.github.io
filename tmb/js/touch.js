/* touch.js — thumbs. Shape lifted from Hacks (hacks/js/touch.js): a stick that comes to your left thumb, look on the rest
 * of the screen, push past the ring to run and on up to the lock to keep running, buttons you can drag to aim while you
 * hold them, and an editor that never lets one button cover another. Rewritten smaller for this game's buttons; upgraded
 * with a Use button that is only there when there is something to use. */
import { S, on } from "./state.js"; import { save, saveSettings } from "./save.js"; import { TOUCH, PORTRAIT } from "./controls.js"; import { touchState, touchPress, touchRelease, look, playing, setAutoRun, autoRunning, setTouching } from "./input.js"; import { toApp, appSize, lock as lockWide } from "./orient.js"; import { h, clamp } from "./util.js"; import { emit } from "./state.js";

const P = { sword: "M19 3l2 2-9 11-3-3zM8 14l3 3M5 17l2 2M4 21l3-3", launch: "M4 20l9-9M8 6l10-1-1 10M14 20h6", jump: "M6 13l6-7 6 7M6 19l6-7 6 7", slide: "M4 8h7l4 7h6M3 20h18", spark: "M12 2l2.4 7L22 12l-7.600 2.600L12 22l-2.400-7.400L2 12l7.600-3z", run: "M4 7h10M2 12h12M4 17h10M15 6l6 6-6 6", hook: "M4 4l9 9M13 13a4 4 0 1 0 5-3M18 10l-1 4", flask: "M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7 15h10", swap: "M4 8h14l-4-4M20 16H6l4 4", ring: "M12 3a9 9 0 1 0 .01 0M12 8l4 7H8z", eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 .01 0", hand: "M8 12V5a1.500 1.500 0 0 1 3 0v6-7a1.500 1.500 0 0 1 3 0v7-5a1.500 1.500 0 0 1 3 0v8c0 5-3 7-6 7s-5-2-7-6l-1-2a1.500 1.500 0 0 1 3-1z", bag: "M5 8h14l1 13H4zM9 8V6a3 3 0 0 1 6 0v2", book: "M4 4h7a1 1 0 0 1 1 1v15a2 2 0 0 0-2-2H4zM20 4h-7a1 1 0 0 0-1 1v15a2 2 0 0 1 2-2h6z", map: "M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14", menu: "M4 6h16M4 12h16M4 18h16", lock: "M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3" };
const svg = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[k] || P.ring}"/></svg>`;
const ALL = [...TOUCH, { id: "use", icon: "hand", x: 0.562, y: 0.68, s: 60 }], USE_P = [0.5, 0.8], TOP = [["bag", "bag"], ["book", "book"], ["map", "map"], ["menu", "menu"]];
let root = null, stick, nub, lockEl, editing = false; const btns = {}, fingers = new Map();
export const isTouch = () => matchMedia("(pointer: coarse)").matches || ("ontouchstart" in window && navigator.maxTouchPoints > 0 && !matchMedia("(pointer: fine)").matches);
const tall = () => { const a = appSize(); return a.h > a.w; }, book = () => { const k = tall() ? "P" : "L", t = save.settings.touch; return (t[k] = t[k] || {}); };
const spot = (b) => { const m = book()[b.id], p = tall() ? (b.id === "use" ? USE_P : PORTRAIT[b.id]) : null; return { x: m ? m.x : p ? p[0] : b.x, y: m ? m.y : p ? p[1] : b.y, s: m ? m.s : b.s * (tall() ? 0.88 : 1) }; };

export function init() {
  root = document.getElementById("touch"); if (!root) return; if (!isTouch()) { root.hidden = true; addEventListener("touchstart", () => { if (root.hidden) { root.hidden = false; build(); } }, { once: true, passive: true }); return; } build();
}
function build() {
  setTouching(true); document.body.classList.add("touching"); root.innerHTML = ""; stick = h("div", "tStick"); nub = h("i", "tNub"); lockEl = h("div", "tLock", svg("lock")); stick.append(nub); root.append(stick, lockEl); const top = h("div", "tTop"); for (const [id, ic] of TOP) { const b = h("button", "tSmall", svg(ic)); b.dataset.id = id; b.setAttribute("aria-label", id); top.append(b); } root.append(top); for (const d of ALL) { const e = h("button", "tBtn t-" + d.id, svg(d.icon)); e.dataset.id = d.id; e.setAttribute("aria-label", d.id); root.append(e); btns[d.id] = { d, e }; }
  root.addEventListener("pointerdown", dn); addEventListener("pointermove", mv, { passive: false }); addEventListener("pointerup", up_); addEventListener("pointercancel", up_); addEventListener("resize", place); on("turned", () => setTimeout(place, 50)); on("ui", lift); place(); idle();
}
function place() { if (!stick) return; const a = appSize(); for (const id in btns) { const { d, e } = btns[id], p = spot(d); e.style.cssText = `width:${p.s}px;height:${p.s}px;left:${p.x * a.w - p.s / 2}px;top:${p.y * a.h - p.s / 2}px`; } }
const HOME = () => { const a = appSize(); return { x: tall() ? a.w * 0.2 : Math.max(92, a.w * 0.12), y: a.h - (tall() ? 120 : 98) }; };
function idle() { const p = HOME(); stick.style.transform = `translate(${p.x - 60}px,${p.y - 60}px)`; nub.style.transform = ""; stick.classList.remove("on", "run"); lockEl.classList.remove("on", "hot"); }
function lift() { for (const [, f] of fingers) if (f.btn) { touchRelease(f.btn); btns[f.btn] && btns[f.btn].e.classList.remove("on"); } fingers.clear(); touchState.fwd = touchState.side = 0; touchState.run = false; if (stick) idle(); }

function dn(e) {
  if (e.pointerType === "mouse" && !editing) return; e.preventDefault(); const t = e.target.closest("button"), id = t && t.dataset.id, p = toApp(e.clientX, e.clientY); if (editing) { if (id && btns[id]) { fingers.set(e.pointerId, { edit: id, x: p.x, y: p.y }); pickEdit(id); } return; }
  if (S.mode === "scene") { emit("action", "skip"); return; } if (t && t.parentNode.className === "tTop") { touchPress(id); return; } if (!playing()) return; const a = appSize();
  if (id && btns[id]) { btns[id].e.classList.add("on"); touchPress(id); fingers.set(e.pointerId, { btn: id, look: btns[id].d.look, x: p.x, y: p.y }); if (navigator.vibrate && id !== "use") try { navigator.vibrate(6); } catch (q) { /* not allowed yet */ } return; }
  if (p.x < a.w * (tall() ? 0.5 : 0.42) && p.y > a.h * 0.35 && ![...fingers.values()].some((f) => f.stick)) { fingers.set(e.pointerId, { stick: true, cx: p.x, cy: p.y }); stick.style.transform = `translate(${p.x - 60}px,${p.y - 60}px)`; stick.classList.add("on"); lockEl.style.transform = `translate(${p.x - 20}px,${p.y - 168}px)`; setAutoRun(false); return; } fingers.set(e.pointerId, { look: true, x: p.x, y: p.y });
}
function mv(e) {
  const f = fingers.get(e.pointerId); if (!f) return; e.preventDefault(); const p = toApp(e.clientX, e.clientY); if (f.edit) { const a = appSize(), o = book(), b = btns[f.edit], s = spot(b.d); o[f.edit] = { x: clamp(s.x + (p.x - f.x) / a.w, 0.02, 0.98), y: clamp(s.y + (p.y - f.y) / a.h, 0.05, 0.97), s: s.s }; f.x = p.x; f.y = p.y; place(); return; }
  if (f.stick) { const dx = p.x - f.cx, dy = p.y - f.cy, l = Math.hypot(dx, dy), k = Math.min(1, l / 52); touchState.side = l > 6 ? dx / l * k : 0; touchState.fwd = l > 6 ? -dy / l * k : 0; touchState.run = l > 62; const c = Math.min(l, 60) / (l || 1); nub.style.transform = `translate(${dx * c}px,${dy * c}px)`; stick.classList.toggle("run", l > 62); f.lock = dy < -112 && Math.abs(dx) < 60; lockEl.classList.toggle("on", l > 62 && dy < -30); lockEl.classList.toggle("hot", f.lock); return; }
  if (f.look) { look((p.x - f.x) * 1.55 * save.settings.touchSens, (p.y - f.y) * 1.35 * save.settings.touchSens); f.x = p.x; f.y = p.y; }
}
function up_(e) { const f = fingers.get(e.pointerId); if (!f) return; fingers.delete(e.pointerId); if (f.edit) { settle(f.edit); return; } if (f.btn) { touchRelease(f.btn); btns[f.btn].e.classList.remove("on"); } if (f.stick) { touchState.fwd = touchState.side = 0; touchState.run = false; if (f.lock) touchState.autorun = true; idle(); } }

export function update() { if (!root || !stick) return; const show = (S.mode === "play" && !S.ui) || editing; if (root.hidden === show) { root.hidden = !show; if (!show) lift(); else place(); } if (!show) return; const u = editing || typeof S.prompt === "string"; if (btns.use.e.hidden === u) btns.use.e.hidden = !u; stick.classList.toggle("auto", autoRunning()); }

/* ---------------- moving them about ---------------- */
let bar = null, picked = null;
function pickEdit(id) { picked = id; for (const k in btns) btns[k].e.classList.toggle("sel", k === id); if (bar) bar.querySelector("input").value = spot(btns[id].d).s; }
/* A button dropped on another slides to the nearest free place: none is ever lost under its neighbour. */
function settle(id) { const a = appSize(), o = book(), s = spot(btns[id].d); const free = (x, y) => x > s.s / 2 && y > 58 + s.s / 2 && x < a.w - s.s / 2 && y < a.h - s.s / 2 && Object.keys(btns).every((k) => { if (k === id) return true; const q = spot(btns[k].d); return Math.hypot(q.x * a.w - x, q.y * a.h - y) > (q.s + s.s) / 2 + 3; }); const x0 = s.x * a.w, y0 = s.y * a.h; done: for (let r = 0; r < 500; r += 6) for (let i = 0; i < (r ? 24 : 1); i++) { const g = i / 24 * 6.283, x = x0 + Math.cos(g) * r, y = y0 + Math.sin(g) * r; if (free(x, y)) { o[id] = { x: x / a.w, y: y / a.h, s: s.s }; break done; } } place(); saveSettings(); }
export function startEdit() { if (!stick) { root.hidden = false; build(); } editing = true; root.classList.add("editing"); bar = h("div", "tBar", `<span>Drag buttons. Size</span><input type="range" min="36" max="120" aria-label="Button size"><button data-a="reset">Reset</button><button data-a="done">Done</button>`); document.getElementById("app").append(bar); bar.addEventListener("input", (e) => { if (!picked) return; const s = spot(btns[picked].d); book()[picked] = { x: s.x, y: s.y, s: +e.target.value }; settle(picked); }); bar.addEventListener("click", (e) => { const a = e.target.dataset.a; if (a === "reset") { save.settings.touch[tall() ? "P" : "L"] = {}; saveSettings(); place(); } if (a === "done") stopEdit(); }); pickEdit("fire"); update(); }
export function stopEdit() { editing = false; root.classList.remove("editing"); if (bar) bar.remove(); bar = null; for (const k in btns) btns[k].e.classList.remove("sel"); saveSettings(); update(); emit("touchEdited"); }
export { lockWide };
