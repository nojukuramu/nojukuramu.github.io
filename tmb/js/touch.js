/* touch.js — thumbs. Shape lifted from Hacks (hacks/js/touch.js): a stick that comes to your left thumb, look on the rest
 * of the screen, push past the ring to run and on up to the lock to keep running, buttons you can drag to aim while you
 * hold them, and an editor that never lets one button cover another. Rewritten smaller for this game's buttons; upgraded
 * with a Use button that is only there when there is something to use.
 * What you hold and what you wear belong to hud.js and lie under this sheet of glass, so a tap that lands on them is handed down: a thing
 * you wear says what is drawn on it, and a hand puts away what it has. The two big buttons are your two hands, and each wears whatever it is
 * holding. Held, over a wand or a staff, one of them is a wheel, and the thumb that opened it turns that and not you. Two fingers on the open screen bring the camera nearer or send it off; while there are two, neither turns it. */
import { S, on } from "./state.js"; import { save, saveSettings } from "./save.js"; import { TOUCH, LAYOUTS, PIECES, startOf } from "./controls.js"; import { touchState, touchPress, touchRelease, look, playing, setAutoRun, autoRunning, setTouching } from "./input.js"; import { toApp, appSize, appRect, hudScale, lock as lockWide } from "./orient.js"; import { zoom } from "./camera.js"; import { h, clamp } from "./util.js"; import { emit } from "./state.js"; import { hero, tether, inked, inHandOf, verb } from "./hero.js"; import { wheel, push as wheelPush } from "./wheel.js"; import { thumb } from "./ui/stage.js"; import { picture } from "./paper.js";

const P = { sword: "M19 3l2 2-9 11-3-3zM8 14l3 3M5 17l2 2M4 21l3-3", launch: "M4 20l9-9M8 6l10-1-1 10M14 20h6", jump: "M6 13l6-7 6 7M6 19l6-7 6 7", slide: "M4 8h7l4 7h6M3 20h18", spark: "M12 2l2.4 7L22 12l-7.600 2.600L12 22l-2.400-7.400L2 12l7.600-3z", dash: "M3 8h7M2 12h9M3 16h7M13 5l7 7-7 7", run: "M4 7h10M2 12h12M4 17h10M15 6l6 6-6 6", hook: "M4 4l9 9M13 13a4 4 0 1 0 5-3M18 10l-1 4", flask: "M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7 15h10", swap: "M4 8h14l-4-4M20 16H6l4 4", ring: "M12 3a9 9 0 1 0 .01 0M12 8l4 7H8z", eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 .01 0", hand: "M8 12V5a1.500 1.500 0 0 1 3 0v6-7a1.500 1.500 0 0 1 3 0v7-5a1.500 1.500 0 0 1 3 0v8c0 5-3 7-6 7s-5-2-7-6l-1-2a1.500 1.500 0 0 1 3-1z", bag: "M5 8h14l1 13H4zM9 8V6a3 3 0 0 1 6 0v2", book: "M4 4h7a1 1 0 0 1 1 1v15a2 2 0 0 0-2-2H4zM20 4h-7a1 1 0 0 0-1 1v15a2 2 0 0 1 2-2h6z", map: "M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14", menu: "M4 6h16M4 12h16M4 18h16", lock: "M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3" };
const svg = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[k] || P.ring}"/></svg>`;
const ALL = [...TOUCH, { id: "use", icon: "hand", x: 0.632, y: 0.62, s: 50 }], TOP = [["bag", "bag"], ["book", "book"], ["map", "map"], ["menu", "menu"]];
let root = null, stick, nub, lockEl, editing = false; const btns = {}, fingers = new Map();
export const isTouch = () => matchMedia("(pointer: coarse)").matches || ("ontouchstart" in window && navigator.maxTouchPoints > 0 && !matchMedia("(pointer: fine)").matches);
const tall = () => { const a = appSize(); return a.h > a.w; }, book = () => { const k = tall() ? "P" : "L", t = save.settings.touch; return (t[k] = t[k] || {}); };
/* How big a finger's worth is here: one on a phone of the usual height, less on a smaller. */
const grow = () => { const a = appSize(); return tall() ? 1 : clamp(Math.min(a.w / 839, a.h / 412), 0.8, 1.2); }, lefty = () => save.settings.lay === "lefty";
const spot = (b) => { const m = book()[b.id], p = startOf(b, save.settings.lay, tall()); return { x: m && m.x != null ? m.x : p.x, y: m && m.y != null ? m.y : p.y, s: m && m.s ? m.s : p.s * grow(), off: !!(m && m.off) }; };

export function init() {
  root = document.getElementById("touch"); if (!root) return; if (!isTouch()) { root.hidden = true; addEventListener("touchstart", () => { if (root.hidden) { root.hidden = false; build(); } }, { once: true, passive: true }); return; } build();
}
function build() {
  setTouching(true); document.body.classList.add("touching"); root.innerHTML = ""; stick = h("div", "tStick"); nub = h("i", "tNub"); lockEl = h("div", "tLock", svg("lock")); stick.append(nub); root.append(stick, lockEl); const top = h("div", "tTop"); for (const [id, ic] of TOP) { const b = h("button", "tSmall", svg(ic)); b.dataset.id = id; b.setAttribute("aria-label", id); top.append(b); } root.append(top); for (const d of ALL) { const e = h("button", "tBtn t-" + d.id, svg(d.icon)); e.dataset.id = d.id; e.setAttribute("aria-label", d.id); root.append(e); btns[d.id] = { d, e }; }
  root.addEventListener("pointerdown", dn); addEventListener("pointermove", mv, { passive: false }); addEventListener("pointerup", up_); addEventListener("pointercancel", up_); addEventListener("resize", place); on("turned", () => setTimeout(place, 50)); on("ui", lift); place(); idle();
}
function place() { if (!stick) return; const a = appSize(); for (const id in btns) { const { d, e } = btns[id], p = spot(d); e.style.cssText = `width:${p.s}px;height:${p.s}px;left:${p.x * a.w - p.s / 2}px;top:${p.y * a.h - p.s / 2}px`; e.classList.toggle("off", p.off); } pieces(); }
const HOME = () => { const a = appSize(); const m = book()["#touch .tStick"], x = tall() ? a.w * 0.2 : Math.max(86, a.w * 0.115); return { x: (lefty() ? a.w - x : x) + (m && m.x || 0) * a.w, y: a.h - (tall() ? 120 : 92) + (m && m.y || 0) * a.h }; };
function idle() { const p = HOME(); stick.style.transform = `translate(${p.x - 60}px,${p.y - 60}px)`; nub.style.transform = ""; stick.classList.remove("on", "run"); lockEl.classList.remove("on", "hot"); }
function lift() { for (const [, f] of fingers) if (f.btn) { touchRelease(f.btn); btns[f.btn] && btns[f.btn].e.classList.remove("on"); } fingers.clear(); touchState.fwd = touchState.side = 0; touchState.run = false; if (stick) idle(); }

const buzz = () => { if (navigator.vibrate) try { navigator.vibrate(6); } catch (q) { /* not allowed yet */ } };
/* Each hand's button wears what is in that hand: the circle on a script, a picture of a thing, or its own glyph for a bare hand. */
const WORN = {}; function wear() {
  for (const [id, w] of [["fire", "main"], ["cast", "off"]]) {
    const b = btns[id] && btns[id].e, i = inHandOf(w); if (!b || !hero) continue; const p = inked(w), t = i && typeof i === "object" && i.k !== "script" ? i : !i && w === "main" && verb(w) === "fire" ? hero.eq.weapon : null, k = p ? p.ref + p.page.marks.length + p.page.name : t ? t.id + t.t + t.up + (t.n || "") : ""; if (WORN[id] === k) continue; WORN[id] = k;
    for (const o of b.querySelectorAll("canvas, .pic")) o.remove(); if (p) { const c = document.querySelector(`#magic [data-s="${w}"] canvas`), v = h("canvas"); v.width = v.height = 104; b.append(v); const copy = () => { const x = v.getContext("2d"); x.clearRect(0, 0, 104, 104); if (c) x.drawImage(c, 0, 0); }; copy(); setTimeout(copy, 60); /* the hud may be drawn a frame after this */ } else if (t) b.append(t.k === "canvas" ? h("span", "pic got", `<img alt="" src="${picture(t)}">`) : thumb(t)); b.classList.toggle("worn", !!(p || t)); b.classList.toggle("bare", !p && !t); b.dataset.verb = verb(w);
  }
}
let hinted = new Set(); on("hint", (l) => { hinted = new Set(l.map((a) => ({ parry: "aim", wheel: "cast", wheelm: "fire" }[a] || a))); for (const k in btns) btns[k].e.classList.toggle("hint", hinted.has(k)); if (stick) stick.classList.toggle("hint", hinted.has("move")); if (root) for (const b of root.querySelectorAll(".tTop .tSmall")) b.classList.toggle("hint", hinted.has(b.dataset.id)); });
function dn(e) {
  if (e.pointerType === "mouse" && !editing) return; e.preventDefault(); const t = e.target.closest("button"), id = t && t.dataset.id, p = toApp(e.clientX, e.clientY); if (editing) { if (id && btns[id]) { fingers.set(e.pointerId, { edit: id, x: p.x, y: p.y }); pickEdit(id); } else { const g = e.target.closest(".tGhost"); if (g) { fingers.set(e.pointerId, { hud: g.dataset.k, x: p.x, y: p.y }); pickEdit(g.dataset.k); } } return; }
  if (S.mode === "scene") { emit("action", "skip"); return; } if (t && t.parentNode.className === "tTop") { touchPress(id); return; } if (!playing()) return; const a = appSize();
  if (!id) { const u = document.elementsFromPoint(e.clientX, e.clientY).map((q) => q.closest && q.closest("#magic button, #use")).find(Boolean); if (u) { fingers.set(e.pointerId, { tap: true }); if (u.id === "use") return emit("action", "use"); const a_ = u.dataset.a; if (a_[0] === "m") emit("pressed", a_); emit("action", a_); buzz(); return; } }
  if (id && btns[id]) { btns[id].e.classList.add("on"); touchPress(id, p); fingers.set(e.pointerId, { btn: id, look: btns[id].d.look, x: p.x, y: p.y }); if (id !== "use") buzz(); return; }
  if ((lefty() ? a.w - p.x : p.x) < a.w * (tall() ? 0.5 : 0.42) && p.y > a.h * 0.35 && ![...fingers.values()].some((f) => f.stick)) { fingers.set(e.pointerId, { stick: true, cx: p.x, cy: p.y }); stick.style.transform = `translate(${p.x - 60}px,${p.y - 60}px)`; stick.classList.add("on"); lockEl.style.transform = `translate(${p.x - 20}px,${Math.max(p.y - 168, 112)}px)`; setAutoRun(false); return; } fingers.set(e.pointerId, { look: true, x: p.x, y: p.y });
}
function mv(e) {
  const f = fingers.get(e.pointerId); if (!f) return; e.preventDefault(); const p = toApp(e.clientX, e.clientY); if (f.edit) { const a = appSize(), o = book(), b = btns[f.edit], s = spot(b.d); o[f.edit] = { x: clamp(s.x + (p.x - f.x) / a.w, 0.02, 0.98), y: clamp(s.y + (p.y - f.y) / a.h, 0.05, 0.97), s: s.s }; f.x = p.x; f.y = p.y; place(); return; }
  if (f.hud) { const a = appSize(), o = book(), m = o[f.hud] = Object.assign({ x: 0, y: 0, k: 1 }, o[f.hud]); m.x = clamp(m.x + (p.x - f.x) / a.w, -1, 1); m.y = clamp(m.y + (p.y - f.y) / a.h, -1, 1); f.x = p.x; f.y = p.y; pieces(); return; }
  if (f.stick) { const dx = p.x - f.cx, dy = p.y - f.cy, l = Math.hypot(dx, dy), k = Math.min(1, l / 52); touchState.side = l > 6 ? dx / l * k : 0; touchState.fwd = l > 6 ? -dy / l * k : 0; touchState.run = l > 62; const c = Math.min(l, 60) / (l || 1); nub.style.transform = `translate(${dx * c}px,${dy * c}px)`; stick.classList.toggle("run", l > 62); f.lock = dy < -112 && Math.abs(dx) < 60; lockEl.classList.toggle("on", l > 62 && dy < -30); lockEl.classList.toggle("hot", f.lock); return; }
  if (f.look && !f.btn) { const o = other(e.pointerId); if (o) { const was = Math.hypot(f.x - o.x, f.y - o.y), is = Math.hypot(p.x - o.x, p.y - o.y); f.x = p.x; f.y = p.y; if (was > 24 && is > 24) zoom(was / is); return; } }
  if (f.btn && wheel.touch && wheel.by === f.btn) { const b_ = wheel.at; wheelPush(p.x - b_.x, p.y - b_.y, true); f.x = p.x; f.y = p.y; return; }
  if (f.look) { look((p.x - f.x) * 1.55 * save.settings.touchSens, (p.y - f.y) * 1.35 * save.settings.touchSens); f.x = p.x; f.y = p.y; }
}
const other = (id) => { for (const [k, q] of fingers) if (k !== id && q.look && !q.btn) return q; return null; };
function up_(e) { const f = fingers.get(e.pointerId); if (!f) return; fingers.delete(e.pointerId); if (f.edit) { settle(f.edit); return; } if (f.hud) { saveSettings(); idle(); pieces(); return; } if (f.btn && ![...fingers.values()].some((q) => q.btn === f.btn)) { touchRelease(f.btn); btns[f.btn].e.classList.remove("on"); } if (f.stick) { touchState.fwd = touchState.side = 0; touchState.run = false; if (f.lock && e.type !== "pointercancel") touchState.autorun = true; idle(); } }

export function update() { if (!root || !stick) return; const show = (S.mode === "play" && !S.ui) || editing; if (root.hidden === show) { root.hidden = !show; if (!show) lift(); else place(); } if (!show) return; const u = editing || typeof S.prompt === "string"; if (btns.use.e.hidden === u) btns.use.e.hidden = !u; const g = editing || !!tether(); if (btns.hook.e.hidden === g) btns.hook.e.hidden = !g; const l = S.duel ? "duel" : S.locked ? "held" : ""; if (l !== eyed) { eyed = l; btns.lock.e.classList.toggle("held", !!l); btns.lock.e.classList.toggle("duel", l === "duel"); } wear(); stick.classList.toggle("auto", autoRunning()); }

/* ---------------- the hud, made to fit ---------------- */
const PRESSED = new Set(["#magic", "#touch .tTop"]), sizeOf = (sel) => { const z = hudScale(); return ((book()[sel] || {}).k || 1) * (PRESSED.has(sel) ? z.press : z.read); };
/** Move, size and hide the pieces of the hud as this phone has them: `translate` is this file's, and --pk, which css/size.css multiplies in. */
export function pieces() {
  const cl = document.body.classList, on_ = !!stick && cl.contains("touching"), a = appSize(), lay = save.settings.lay;
  const claw = lay === "claw3" || lay === "claw4";
  for (const [k] of LAYOUTS) cl.toggle("lay-" + k, on_ && (lay === k || (k === "small" && claw)));
  if (on_ && claw) {
    const trigger = startOf(btns.fire.d, lay, tall());
    document.getElementById("app").style.setProperty("--trigger-space", trigger.x * a.w + trigger.s * grow() / 2 + "px");
  }
  emit("hudfit"); if (!on_) return;
  for (const [sel] of PIECES) { const e = document.querySelector(sel); if (!e || sel.endsWith("tStick")) { if (e) e.classList.toggle("off", !!(book()[sel] || {}).off); continue; } const m = book()[sel] || {}; e.style.translate = m.x || m.y ? `${(m.x || 0) * a.w}px ${(m.y || 0) * a.h}px` : ""; e.style.setProperty("--pk", m.k || 1); e.classList.toggle("off", !!m.off); }
  // what ails you is written between the bars and the compass, wherever those have been put: it wraps before it reaches the compass
  const vit = document.getElementById("vit"), comp = document.getElementById("compassBox"), t = document.getElementById("toasts"); if (vit && comp && vit.offsetWidth) { const v = appRect(vit.getBoundingClientRect()), c = appRect(comp.getBoundingClientRect()), gap = (c.left - v.left - v.width) / sizeOf("#vit") - 32; vit.style.setProperty("--room", (c.left > v.left && c.top < v.top + v.height ? clamp(gap, 58, 150) : 150) + "px"); }
  if (t) t.classList.toggle("up", !tall() && ((book()["#toasts"] || {}).y || 0) > 0.35);
  if (editing) ghosts();
}
on("settings", (k) => { if (k === "hudSize" || k === "bigText") pieces(); });
/* While the layout is being changed every piece of the hud has a box to take hold of, whether or not it has anything to show just now. */
const BLANK = { "#task": [0.015, 0.2, 170, 40], "#pip": [0.015, 0.33, 230, 62], "#coach": [0.36, 0.15, 230, 34], "#toasts": [0.72, 0.15, 170, 34] };
function ghosts() {
  const a = appSize(); for (const [sel, name] of PIECES) { let g = root.querySelector(`.tGhost[data-k="${sel}"]`); if (!g) { g = h("div", "tGhost", `<b>${name}</b>`); g.dataset.k = sel; root.append(g); } const e = document.querySelector(sel), m = book()[sel] || {}, k = sizeOf(sel); let q = e && !m.off ? appRect(e.getBoundingClientRect()) : null; if (sel.endsWith("tStick")) { const p = HOME(); q = { left: p.x - 60, top: p.y - 60, width: 120, height: 120 }; idle(); } if (!q || q.width < 8 || q.height < 8) { const [x, y, w, t] = BLANK[sel] || g.at || [0.4, 0.4, 120, 40]; q = { left: (x + (m.x || 0)) * a.w, top: (y + (m.y || 0)) * a.h, width: w * k, height: t * k }; } else if (!BLANK[sel]) g.at = [q.left / a.w - (m.x || 0), q.top / a.h - (m.y || 0), q.width / k, q.height / k];
    g.style.cssText = `left:${q.left}px;top:${q.top}px;width:${q.width}px;height:${q.height}px`; g.classList.toggle("off", !!m.off); g.classList.toggle("sel", picked === sel); }
}

/* ---------------- moving them about ---------------- */
let bar = null, picked = null, eyed = ""; const isHud = (id) => PIECES.some((p) => p[0] === id), FIXED = new Set(["use", "#touch .tTop", "#touch .tStick"]);
function pickEdit(id) { picked = id; for (const k in btns) btns[k].e.classList.toggle("sel", k === id); if (!bar) return; const m = book()[id] || {}, hud = isHud(id), q = bar.querySelector(".one"); q.min = hud ? 50 : 26; q.max = hud ? 170 : 120; q.value = hud ? Math.round((m.k || 1) * 100) : spot(btns[id].d).s; q.disabled = id.endsWith("tStick"); const b = bar.querySelector("[data-a=off]"); b.textContent = m.off ? "Show" : "Hide"; b.disabled = FIXED.has(id); bar.querySelector(".what").textContent = hud ? PIECES.find((p) => p[0] === id)[1] : ACT[id] || id; bar.querySelector("select").value = save.settings.lay; if (editing) ghosts(); }
const ACT = { fire: "Main hand", aim: "Launch", jump: "Jump", dash: "Dash", crouch: "Slide", cast: "Off hand", sprint: "Run", hook: "Tether", potion: "Drink", swap: "Swap hands", draw: "Draw in the air", lock: "Look at a target (tap), lock the view (hold)", use: "Use" };
/* A button dropped on another slides to the nearest free place: none is ever lost under its neighbour. */
function settle(id) { const a = appSize(), o = book(), s = spot(btns[id].d); const free = (x, y) => x > s.s / 2 && y > 4 + s.s / 2 && x < a.w - s.s / 2 && y < a.h - s.s / 2 && Object.keys(btns).every((k) => { if (k === id) return true; const q = spot(btns[k].d); return q.off || Math.hypot(q.x * a.w - x, q.y * a.h - y) > (q.s + s.s) / 2 + 3; }); const x0 = s.x * a.w, y0 = s.y * a.h; done: for (let r = 0; r < 500; r += 6) for (let i = 0; i < (r ? 24 : 1); i++) { const g = i / 24 * 6.283, x = x0 + Math.cos(g) * r, y = y0 + Math.sin(g) * r; if (free(x, y)) { o[id] = { x: x / a.w, y: y / a.h, s: s.s, off: s.off }; break done; } } place(); saveSettings(); }
/** Keep the active layout in its original save slot, including older custom placements. */
export function choose(lay) {
  const s = save.settings;
  if (lay === s.lay || !LAYOUTS.some(([id]) => id === lay)) return;
  const saved = s.touchLayouts;
  saved[s.lay] = s.touch;
  s.touch = saved[lay] || {};
  delete saved[lay];
  s.lay = lay;
  saveSettings(); if (stick) { place(); idle(); if (editing) pickEdit(picked || "fire"); } }
export function startEdit() {
  if (!stick) { root.hidden = false; build(); } editing = S.arranging = true; /* a mouse needs its cursor for this (input.js) */ root.classList.add("editing"); document.body.classList.add("arranging");
  bar = h("div", "tBar", `<div><label for="touchPreset">Preset</label><select id="touchPreset">${LAYOUTS.map(([k, n]) => `<option value="${k}">${n}</option>`).join("")}</select><button data-a="done" class="go">Done</button></div><div><b class="what"></b><input class="one" type="range" aria-label="Size of this"><button data-a="off">Hide</button><button data-a="one">Reset this</button></div><div><span>Whole hud</span><input class="all" type="range" min="60" max="140" aria-label="Size of the whole hud"></div>`); bar.querySelector(".all").value = save.settings.hudSize * 100; document.getElementById("app").append(bar);
  bar.querySelector("select").onchange = (e) => choose(e.target.value);
  bar.addEventListener("input", (e) => { if (e.target.tagName !== "INPUT") return; const v = +e.target.value; if (e.target.className === "all") { save.settings.hudSize = v / 100; saveSettings(); pieces(); return; } if (!picked) return; if (isHud(picked)) { const o = book(); o[picked] = Object.assign({ x: 0, y: 0 }, o[picked], { k: v / 100 }); saveSettings(); pieces(); return; } const s = spot(btns[picked].d); book()[picked] = { x: s.x, y: s.y, s: v, off: s.off }; settle(picked); });
  bar.addEventListener("click", (e) => { const d = e.target.dataset; if (d.a === "done") return stopEdit(); if (!picked) return; const o = book(); if (d.a === "one") delete o[picked]; if (d.a === "off" && !FIXED.has(picked)) { if (isHud(picked)) o[picked] = Object.assign({ x: 0, y: 0, k: 1 }, o[picked], { off: !(o[picked] || {}).off }); else { const s = spot(btns[picked].d); o[picked] = { x: s.x, y: s.y, s: s.s, off: !s.off }; } } if (d.a) { saveSettings(); place(); idle(); pickEdit(picked); } });
  update(); place(); pickEdit("fire");
}
export function stopEdit() { editing = S.arranging = false; root.classList.remove("editing"); document.body.classList.remove("arranging"); for (const g of root.querySelectorAll(".tGhost")) g.remove(); if (bar) bar.remove(); bar = null; picked = null; for (const k in btns) btns[k].e.classList.remove("sel"); saveSettings(); place(); update(); emit("touchEdited"); }
export { lockWide };
