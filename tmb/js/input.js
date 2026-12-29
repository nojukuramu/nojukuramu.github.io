/* input.js — keys, mouse, wheel, pad and thumbs in; one command a tick out.
 *
 * The shape is Hacks' (hacks/js/input.js): every action looked up through two binds, Escape never bindable, a wheel
 * notch is a press one tick long with a tick off after it, a crouch is cut when you ask to run, and auto-run holds until
 * a move key. Reduced: one latch (auto sprint) in place of hold/toggle/mixed for four actions. Upgraded: things that are
 * pressed rather than held go out on the bus as "action", so the menus, a phone and a gamepad all say the same words. */
import { S, emit, on } from "./state.js"; import { save } from "./save.js"; import { ACTIONS } from "./controls.js"; import { B } from "./movement.js"; import { hero, verb, useHand, kindInHand } from "./hero.js"; import { zoom } from "./camera.js"; import { hand } from "./device.js"; import { clamp } from "./util.js"; import { wheel, press as wheelPress, push as wheelPush, cancel as wheelCancel, tick as wheelTick } from "./wheel.js";

const HELD = new Set(["forward", "back", "left", "right", "jump", "crouch", "sprint", "autorun", "fire", "aim", "hook", "dash", "parry", "cast", "gear"]);
/* The two triggers, and whose hand each is in. What one does is whatever that hand is holding (hero.js verb()): three of those are held down and
 * so are part of the command; the rest are done with once, when it is pressed. */
const HAND = { fire: "main", cast: "off" }, LASTS = new Set(["fire", "hook", "parry"]), spent = new Set(), once = (a, at) => { spent.delete(a); if ((HAND[a] || a === "gear") && wheelPress(HAND[a] || a, at)) { spent.add(a); wheel.by = a; return true; } /* it has more than one thing to say: said when it is let go (wheel.js) */ if (a === "gear") return true; if (HAND[a] && !LASTS.has(verb(HAND[a]))) { spent.add(a); /* done with until it is let go, whatever is in the hand by then */ useHand(HAND[a]); return true; } return false; };
const down = new Set(), edges = new Set(), pad = { held: new Set(), fwd: 0, side: 0, was: [] };
let capture = null, wheelQ = [], wheelNow = null, wheelGap = false, autoRun = false, cut = false, lastRun = false, lastSlide = false, dropped = false;
export const touchState = { fwd: 0, side: 0, held: new Set(), run: false, autorun: false };
export const usedTouch = () => touching; let touching = false; export const setTouching = (v) => { touching = v; };
const actionsFor = (code) => { const o = [], b = save.settings.binds; for (const a of ACTIONS) if (b[a.id] && (b[a.id][0] === code || b[a.id][1] === code)) o.push(a.id); return o; };
const keyHeld = (a) => { const b = save.settings.binds[a]; return !!b && ((b[0] && down.has(b[0])) || (b[1] && down.has(b[1]))); };
const held = (a) => wheelNow === a || edges.has(a) || keyHeld(a) || touchState.held.has(a) || pad.held.has(a);
const canvas = () => document.getElementById("gl");
export const locked = () => document.pointerLockElement === canvas();
/* The browser hides the cursor for as long as the world holds the pointer, and it hands it over a moment after it is asked: long enough for a page to have come up. So nobody who opens a page has to be trusted
 * to let go of it, or to have been in time. There is one rule, asked when the pointer is given (below), when a page opens and once a frame: held only while the world is what is being pointed at. */
const ours = () => S.mode === "scene" || playing() && !S.arranging && !S.stuck; let want = false, quiet = false, had = false, asking = false;
export function lock() {
  const c = canvas(); if (!c.requestPointerLock || matchMedia("(pointer: coarse)").matches || !ours()) return; want = true; if (locked() || asking) return; /* one asking at a time: two at once, and the browser refuses the one for the other */
  const ask = (o, no) => { asking = true; try { const p = c.requestPointerLock(o); if (p && p.then) p.then(() => { asking = false; }, no); else asking = false; } catch (e) { no(); } };
  ask({ unadjustedMovement: true }, () => { asking = false; if (want && ours() && !locked()) ask(undefined, () => { asking = false; /* refused: a click will ask again */ }); });
}
export function unlock() { want = false; if (locked()) { quiet = true; document.exitPointerLock(); } }
const mind = () => { if (locked() && !ours()) unlock(); };
export const playing = () => S.mode === "play" && !S.ui && !S.paused;
export const autoRunning = () => autoRun; export function setAutoRun(v) { autoRun = !!v; }

function begin(a, at) { if (playing()) emit("pressed", a); if (!playing()) { if (S.ui && ["bag", "book", "map", "journal"].includes(a)) emit("action", a); return; } if (a === "lock") { emit("focus", true); return; } /* tapped or held: camera.js knows which */ if (once(a, at)) return; if (HELD.has(a)) edges.add(a); else emit("action", a); }
function press(code) { if (down.has(code)) return; down.add(code); for (const a of actionsFor(code)) begin(a); }
function release(code) { if (down.delete(code) && actionsFor(code).includes("lock")) emit("focus", false); }
export function touchPress(id, at) { if (id === "menu") return emit("action", "menu"); if (HELD.has(id)) touchState.held.add(id); begin(id, at); }
export function touchRelease(id) { touchState.held.delete(id); if (id === "lock") emit("focus", false); }
/** Everything, at once: the window went away, or a page came up. Said in the next command, for this is not the same as letting go of a string. */
export function letGo() { dropped = true; wheelCancel(); emit("focus", null); wheelGap = false; down.clear(); edges.clear(); touchState.held.clear(); touchState.fwd = touchState.side = 0; touchState.run = false; wheelQ = []; wheelNow = null; pad.held.clear(); }

/** The command for one tick. */
export function buildCmd() {
  if (!playing()) { edges.clear(); lastRun = false; return { fwd: 0, side: 0, buttons: 0, drop: true }; }
  if (wheelGap) { wheelNow = null; wheelGap = false; } else if (wheelNow) { wheelNow = null; wheelGap = true; } else if (wheelQ.length) wheelNow = wheelQ.shift();
  if (edges.has("autorun")) autoRun = !autoRun; else if (autoRun && (edges.has("forward") || edges.has("back"))) autoRun = false; if (touchState.autorun) { autoRun = true; touchState.autorun = false; }
  const fwd = autoRun ? 1 : clamp((held("forward") ? 1 : 0) - (held("back") ? 1 : 0) + touchState.fwd + pad.fwd, -1, 1), side = clamp((held("right") ? 1 : 0) - (held("left") ? 1 : 0) + touchState.side + pad.side, -1, 1), moving = Math.hypot(fwd, side) > 0.3;
  // asking to run stands you up; a crouch pressed at a run is a slide and stays one
  const run = moving && (held("sprint") || touchState.run || autoRun || save.settings.autoSprint), m_ = S.me, sliding = !!(m_ && (m_.sliding || m_.wallSlide || lastSlide && !m_.onGround)); /* off an edge or onto a wall it is the same slide: running used to stand you up there, and the wall let go of you */ if (!held("crouch")) cut = false; if (edges.has("crouch")) cut = false; else if (run && (edges.has("sprint") || !lastRun || (lastSlide && !sliding))) cut = true; lastRun = run; lastSlide = sliding;
  const bow = !!hero && hero.eq.weapon && kindInHand() === "bow", aim = held("aim"); S.aiming = aim && !!bow; let b = 0;
  if (wheel.hand) wheelTick(held(wheel.by)); for (const a of spent) if (!held(a)) spent.delete(a); const does = [held("fire") && !spent.has("fire") ? verb("main") : "", held("cast") && !spent.has("cast") ? verb("off") : ""]; if (held("jump")) b |= B.JUMP; if (held("crouch") && !cut) b |= B.CROUCH; if (run || held("sprint")) b |= B.SPRINT; if (does.includes("fire")) b |= B.FIRE; if (aim && !bow) b |= B.LUNGE; if (held("hook") || does.includes("hook")) b |= B.HOOK; if (held("dash")) b |= B.DASH; if (held("parry") || does.includes("parry") || aim && bow && edges.has("aim")) b |= B.PARRY;
  edges.clear(); const drop = dropped; dropped = false; return { fwd, side, buttons: b, drop };
}

/* ---------------- looking ---------------- */
const RAD = 0.022 * Math.PI / 180 * 5;
export function look(dx, dy, scale) { if (S.duel) return; /* the view is locked: that is what was asked for */ const s = save.settings, k = RAD * s.sens * (scale || 1) * (S.aiming ? 0.6 : 1) * (S.me && S.me.steady ? 1 - 0.5 * S.me.steady : 1); S.view.yaw -= dx * k; S.view.pitch = clamp(S.view.pitch - dy * k * (s.invertY ? -1 : 1), -1.5, 1.45); }
/** Resolves with a code, "" to clear, or null if cancelled. */
export const captureBind = () => new Promise((r) => { capture = r; }); const caught = (c) => { const r = capture; capture = null; r(c); };

/* ---------------- a gamepad ---------------- */
function gamepad(dt) {
  const g = navigator.getGamepads && [...navigator.getGamepads()].find((p) => p && p.connected && p.mapping === "standard"); if (!g) { pad.fwd = pad.side = 0; pad.held.clear(); return; } const dz = (v) => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84);
  pad.side = dz(g.axes[0]); pad.fwd = -dz(g.axes[1]); if (Math.hypot(pad.side, pad.fwd) > 0.4) hand("pad"); const x = dz(g.axes[2]), y = dz(g.axes[3]); if (playing() && wheel.open && !wheel.touch && !locked()) wheelPush(x * 78, y * 78, true); else if (playing() && (x || y)) look(x * Math.abs(x) * 1500 * dt, y * Math.abs(y) * 950 * dt);
  g.buttons.forEach((b, i) => { const on_ = b.pressed || b.value > 0.4, was = pad.was[i]; pad.was[i] = on_; if (on_ === !!was) return; if (on_) hand("pad"); if (S.capturing) { if (on_) emit("padPressed", i); return; } const a = save.settings.pad[i]; if (i === 9 && on_) { emit("action", S.mode === "scene" ? "skip" : "menu"); return; } if (S.mode === "scene") { if (on_ && i < 2) emit("action", "skip"); return; } if (!a) return; if (on_) { if (HELD.has(a)) pad.held.add(a); begin(a); } else { pad.held.delete(a); if (a === "lock") emit("focus", false); } });
}
/** Once a frame. */
export function update(dt) { mind(); gamepad(dt); }

/* ---------------- wiring ---------------- */
const typing = (t) => t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
export function init() {
  const gl = canvas();
  addEventListener("keydown", (e) => {
    if (capture) { e.preventDefault(); caught(e.code === "Escape" ? null : e.code === "Backspace" ? "" : e.code); return; } if (typing(e.target) && e.code !== "Escape") return;
    if (S.mode === "scene") { if (!e.repeat && ["Space", "Enter", "Escape"].includes(e.code)) { e.preventDefault(); emit("action", "skip"); } return; }
    if (e.code === "Escape") { if (!e.repeat) { e.preventDefault(); emit("action", "menu"); } return; } if (S.mode === "play" && (e.code === "Tab" || e.code === "Space" || e.code.startsWith("Arrow") || e.ctrlKey) && !(S.ui && e.code !== "Tab")) e.preventDefault(); if (!e.repeat) press(e.code);
  });
  addEventListener("keyup", (e) => { release(e.code); if (e.code.startsWith("Meta")) letGo(); /* a Mac never says that a key let go of under Cmd was let go of */ }); addEventListener("blur", letGo); on("ui", () => letGo());
  addEventListener("mousedown", (e) => { if (capture) { e.preventDefault(); caught("Mouse" + e.button); return; } if (S.mode === "scene") { emit("action", "skip"); return; } if (!playing()) return; if (!locked()) { if (!thumbs && (e.target === gl || e.target.id === "touch")) lock(); /* a mouse, whatever has been touched before: the thumbs' layer lies over the picture from the first touch on */ return; } if (e.button === 1) e.preventDefault(); press("Mouse" + e.button); }, true);
  addEventListener("mouseup", (e) => release("Mouse" + e.button)); addEventListener("contextmenu", (e) => { if (S.mode === "play" && !typing(e.target)) e.preventDefault(); });
  addEventListener("mousemove", (e) => { if (locked() && playing()) wheel.open ? wheelPush(e.movementX || 0, e.movementY || 0) : look(e.movementX || 0, e.movementY || 0); });
  addEventListener("wheel", (e) => { hand("keys"); const c = e.deltaY < 0 ? "WheelUp" : "WheelDown"; if (capture) { e.preventDefault(); caught(c); return; } if (e.ctrlKey && playing() && !down.has("ControlLeft") && !down.has("ControlRight")) { e.preventDefault(); zoom(Math.exp(clamp(e.deltaY, -40, 40) * 0.008)); return; } /* two fingers on a trackpad come as a wheel with Ctrl, and nobody's finger on Ctrl */ if (!playing() || !locked()) return; e.preventDefault(); for (const a of actionsFor(c)) { emit("pressed", a); if (once(a)) continue; if (HELD.has(a)) { if (wheelQ.length < 6) wheelQ.push(a); } else emit("action", a); } }, { passive: false });
  // the browser lets the pointer go on Escape before any key arrives: that is the menu, unless we did it
  document.addEventListener("pointerlockchange", () => { const held = had; had = locked(); if (had) { quiet = false; if (!want || !ours()) unlock(); return; } letGo(); const q = quiet; quiet = false; if (q) { if (want) lock(); } else if (held) { want = false; if (playing()) emit("action", "menu"); } }); on("menu", mind);
}

/* ---------------- the same things, in the hands ---------------- */
let thumbs = false, buzzAt = 0; addEventListener("pointerdown", (e) => { thumbs = e.pointerType === "touch"; }, { passive: true, capture: true });
/** heavy, light 0..1 for `ms`: a pad's two motors, or a phone's one. Camera shake at nothing means no shaking of any kind. */
export function rumble(heavy, light, ms) {
  const k = Math.min(1, save.settings.shake), n = performance.now(); if (k < 0.05 || S.mode !== "play" || n - buzzAt < 45) return; buzzAt = n; const g = !thumbs && navigator.getGamepads && [...navigator.getGamepads()].find((p) => p && p.connected && p.vibrationActuator);
  try { if (g && g.vibrationActuator.playEffect) g.vibrationActuator.playEffect("dual-rumble", { duration: ms, strongMagnitude: Math.min(1, heavy * k), weakMagnitude: Math.min(1, light * k) }).catch(() => {}); else if (thumbs && navigator.vibrate) navigator.vibrate(Math.round(ms * k * Math.max(0.25, heavy, light * 0.6) * 0.45)); } catch (e) { /* a pad that will not */ }
}
on("hurt", (b, v, kind, from, info) => { if (b === S.me && !(info && info.tick)) { const q = Math.min(1, v / b.maxHp * 4); rumble(0.35 + q * 0.65, 0.5, 90 + q * 170); } }); on("hitSome", (n, sw) => rumble(sw > 1.6 ? 0.8 : 0.35, 0.5, sw > 1.6 ? 110 : 55)); for (const e of ["parried", "blocked"]) on(e, (b, f, q) => { const v = q.brunt ? q.brunt.v : 2; rumble(Math.min(1, 0.4 + v * 0.07), q.perfect ? 1 : 0.6, 70 + v * 16 + (q.perfect ? 40 : 0)); }); on("warded", () => rumble(0.2, 0.8, 70));
on("move", (e, b) => { if (b !== S.me) return; if (e === "land" && b.landSpeed > 7) rumble(Math.min(1, b.landSpeed * 0.04), 0.2, 80); else if (e === "step") rumble(0.25, 0.5, 60); else if (e === "lunge") rumble(0.6, 0.9, 130); else if (e === "crash") rumble(1, 0.6, 220); else if (e === "wings") rumble(0.3, 0.6, 160); });
