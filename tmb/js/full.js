/* full.js — the keyboard is the game's, not the browser's; and the notice that asks for the full screen, which is what makes that true.
 *
 * Crouch is Ctrl and forward is W, and Ctrl+W shuts the tab. A page may refuse the browser most of its shortcuts (save, find, print,
 * reload), and does, below. A few it is never even told about in a window: closing, opening and changing tabs. In a full screen Chrome and
 * Edge hand those over too, and Escape with them if it is asked for (navigator.keyboard). Where they are not to be had, or the player
 * would sooner have a window, one thing is left: leaving with Ctrl, Alt or Cmd down is taken for a slip, and asked about.
 *
 * Looked at first: orient.js already fills the screen, for phones, and does it here too. No other project here keeps its keys. The
 * notice is new: large once, then a small thing at the edge that flashes now and then until the screen is full. */
import { S, on, emit } from "./state.js"; import { save } from "./save.js"; import { canFill, covered, fill, unfill, lock as sideways } from "./orient.js"; import * as Inst from "./install.js"; import { device } from "./device.js"; import * as input from "./input.js"; import { icon } from "./ui/icons.js"; import { h } from "./util.js";

const LARGE = 7000, AGAIN = 9000, MAC = /Mac/.test(navigator.platform || ""); // F11 on a Mac is the desktop's
let card = null, chip = null, tucked = false, timer = 0, how = "";

/* ---------------- the keys ---------------- */
const mods = new Set(), MOD = /^(Control|Alt|Meta|OS)/, typing = (t) => t && (t.isContentEditable || t.tagName === "TEXTAREA" || t.tagName === "INPUT" && !/range|checkbox|color/.test(t.type));
/** Is this key to be kept from the browser? On the title it still has its own: nothing is under way there. Pure, for tools/validate.js. */
export function ours(e, mode, page, write) {
  if (mode === "title" || e.code === "F12" || (e.ctrlKey || e.metaKey) && (e.shiftKey || e.altKey) && e.code === "KeyI" || e.ctrlKey && e.metaKey && e.code === "KeyF" /* a Mac's own full screen */) return false;
  const with_ = e.ctrlKey || e.metaKey || e.altKey; if (write) return (e.ctrlKey || e.metaKey) && !e.altKey && /^Key[SPDFGHJKLNORTUW]$/.test(e.code); /* writing keeps copy, paste, undo, and AltGr */
  return with_ || /^(F\d+|Alt|Meta|ContextMenu|Browser)/.test(e.code) || !page; // on a page, Enter, Space, Tab and the arrows still work the buttons
}
function guard(e) {
  if (e.type === "keydown") { if (MOD.test(e.code)) mods.add(e.code); } else mods.delete(e.code);
  if (S.capturing) return; if (e.code === "F11" && !bound("F11")) { if (e.type === "keydown" && !MAC && canFill()) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) toggle(); } return; }
  if (ours(e, S.mode, S.ui, typing(e.target))) e.preventDefault();
}
const bound = (c) => Object.values(save.settings.binds).some((b) => b.includes(c));
/* Tab is left out on purpose: asked for, it takes Alt+Tab as well, and nobody is to be shut in. In a full screen Ctrl+Tab comes without asking. */
function keep() { const k = navigator.keyboard; if (!k || !k.lock) return; if (document.fullscreenElement) k.lock(["Escape", "KeyW", "KeyT", "KeyN"]).catch(() => {}); else k.unlock(); }

/* ---------------- the screen ---------------- */
/** Fill it, from a press. The pointer is taken back if it was the world that was being played. */
export function full() { return fill(true).then((ok) => { sideways(); if (ok && input.playing()) input.lock(); look(); return ok; }); }
export function toggle() { if (document.fullscreenElement || document.webkitFullscreenElement) unfill(); else full(); }

/* ---------------- the notice ---------------- */
const wanted = () => save.settings.askFull && !covered() && (canFill() || Inst.isPhone() && Inst.offered());
function press() {
  if (canFill()) { full().then((ok) => { if (!ok) emit("say", "Your browser would not fill the screen."); }); return; }
  const r = Inst.install(); if (r === "asked") return; how = r; tucked = false; draw(); clearTimeout(timer); timer = setTimeout(tuck, LARGE * 2); // an iPhone: only from its home screen
}
function draw() {
  const home = !canFill(), key = !home && !MAC && device() === "keys" && !bound("F11"), touch = device() === "touch", verb = home ? "Install" : "Full screen";
  card.innerHTML = `${icon("expand")}<div><b>${home ? "Play it full screen" : "Go full screen"}</b><p>${how || (home ? "From your home screen, with nothing round it." : touch ? "No bars, and no stray swipe out of the game." : "So that Ctrl+W is a move, and not the end of the tab.")}</p></div>`;
  const go = h("button", "go", verb + (key ? " <kbd>F11</kbd>" : "")), no = h("button", "no", "Not now"); go.onclick = press; no.onclick = tuck; if (!how) card.append(go); card.append(no);
  chip.innerHTML = icon("expand") + `<span>${key ? "F11" : verb}</span>`; chip.setAttribute("aria-label", home ? "Install, to play full screen" : "Full screen");
}
/** Off to the side: the card shrinks towards where the small one stands. Offsets, not rectangles, so it is right when a phone is turned (orient.js). */
function tuck() {
  clearTimeout(timer); if (tucked) return; how = ""; const at = (e) => [e.offsetLeft + e.offsetWidth / 2, e.offsetTop + e.offsetHeight / 2]; chip.hidden = false; const a = at(card), b = at(chip);
  if (!card.hidden) { card.style.setProperty("--dx", b[0] - a[0] + "px"); card.style.setProperty("--dy", b[1] - a[1] + "px"); } tucked = true; if (card.contains(document.activeElement)) document.activeElement.blur(); look();
}
/** Shown or not. Asked again whenever anything it depends on may have changed. */
export function look() {
  if (!card) return; const y = wanted() && S.mode !== "scene"; // a press during the telling skips it, and it is a picture to be looked at
  if (!y) { card.hidden = chip.hidden = true; clearTimeout(timer); timer = 0; if (covered()) tucked = true; /* they know the way now: the small one will do */ return; }
  if (!tucked && !timer) timer = setTimeout(tuck, LARGE); card.hidden = false; card.classList.toggle("away", tucked); card.inert = tucked; chip.hidden = !tucked;
}
let was = ""; /** Once a frame. */
export function update() { if (S.mode !== was) { was = S.mode; look(); } }
export function init() {
  for (const t of ["keydown", "keyup"]) addEventListener(t, guard, true); addEventListener("blur", () => mods.clear());
  // a hand on Ctrl is crouching, not leaving. Closing it with the mouse asks nothing, and nor does an update
  addEventListener("beforeunload", (e) => { if (!mods.size || S.mode === "title") return; e.preventDefault(); e.returnValue = ""; });
  card = h("div"); chip = h("button"); card.id = "full"; chip.id = "fullChip"; card.setAttribute("role", "status"); chip.type = "button"; chip.onclick = () => { chip.blur(); press(); }; card.hidden = chip.hidden = true; document.getElementById("app").append(card, chip); draw(); setInterval(() => { if (chip.hidden || document.hidden) return; chip.classList.remove("ask"); void chip.offsetWidth; /* from the beginning */ chip.classList.add("ask"); }, AGAIN);
  const seen = () => { keep(); look(); }; for (const e of ["fullscreenchange", "webkitfullscreenchange"]) document.addEventListener(e, seen); matchMedia("(display-mode: fullscreen)").addEventListener("change", look); addEventListener("resize", look);
  on("installable", look); on("device", draw); on("settings", (k) => { if (k === "askFull" || k === "binds") { draw(); look(); } }); seen();
}
