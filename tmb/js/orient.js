/* orient.js — Force landscape, for phones (Settings, Touch).
 * Lifted from Hacks (hacks/js/orient.js). Changed: everything turns, the menus included, since nothing here needs an
 * upright keyboard but a name; Hacks keeps its editor out of the turn.
 *
 * Two layers, because no one of them works everywhere.
 *
 * Where the browser allows it — Android, or the game installed as an app —
 * the screen really is locked sideways. The lock is lifted from ARCO
 * (arco/js/shell.js: requestFullscreen, lockLandscape), best-effort as it is
 * there: tried on its own first (an installed app may lock without going
 * fullscreen), then after fullscreen, since Chrome honours a lock only in
 * fullscreen. It needs a tap to ask, so it is asked at the very first one,
 * wherever that lands (firstTap), and again when a journey starts. The game
 * once installed says landscape in its manifest and needs no asking.
 * index.html does the turn below by itself until this file has come.
 *
 * Where it does not — iPhone Safari has neither fullscreen nor a lock, and a
 * phone whose own rotation lock is on never turns at all — the game is
 * turned instead: #app, with everything in it,
 * gets a quarter turn, so a phone
 * held upright still plays sideways. Its top is the phone's right-hand edge,
 * the way a phone turned to landscape normally shows it. Everything that
 * reads where a finger is goes through toApp(), so the touch controls follow
 * the turn; the renderer measures its canvas, so it follows by itself. */

import { emit } from "./state.js";
import { save } from "./save.js";

let turned = false;
export const isTurned = () => turned;
const touchDevice = () => matchMedia("(pointer: coarse)").matches || ("ontouchstart" in window && navigator.maxTouchPoints > 0);

/** The game's own width and height: the screen's, swapped while turned. */
export function appSize() { return turned ? { w: window.innerHeight, h: window.innerWidth } : { w: window.innerWidth, h: window.innerHeight }; }
/** A point on the screen (clientX, clientY) as a point in the game's frame. */
export function toApp(x, y) { return turned ? { x: y, y: window.innerWidth - x } : { x, y }; }
/** How big the hud is, from the height of the screen: `read` for what is only looked at, `press` for what a thumb must hit, which gives way far less.
 *  The sheets draw the thumbs' hud for a phone 515 high and the other for a monitor 1200 high: smaller on purpose than either usually is. */
export function hudScale() {
  const { w, h } = appSize(), m = Math.min(w, h), thumbs = document.body.classList.contains("touching"), s = save.settings, fit = (v, a, z) => Math.max(a, Math.min(z, v)), own = s.hudSize || 1;
  const base = thumbs || m <= 480 ? fit(m / 515, 0.7, 1.1) : fit(h / 1200, 0.7, 1.8), read = base * own * (s.bigText ? 1.2 : 1), press = (thumbs ? fit(Math.min(m / 412, Math.max(w, h) / 915), 1, 1.3) : base) * own;
  const st = document.getElementById("app").style; st.setProperty("--hs", read.toFixed(3)); st.setProperty("--hb", press.toFixed(3)); return { read, press };
}
/** A rectangle on the screen (getBoundingClientRect) in the game's frame. */
export function appRect(r) {
  if (!turned) return r;
  const W = window.innerWidth;
  return { left: r.top, right: r.bottom, top: W - r.right, bottom: W - r.left, width: r.height, height: r.width };
}

/** Turn the game, or stop turning it, to match the setting and how the phone is held. */
export function apply() {
  const want = !!save.settings.forceLandscape && touchDevice() && window.innerHeight > window.innerWidth;
  const root = document.documentElement.style;
  root.setProperty("--tw", window.innerHeight + "px");
  root.setProperty("--th", window.innerWidth + "px");
  const was = turned;
  turned = want;
  // the game's own shape, for the stylesheet: turned, a media query would still see the phone standing up
  const { w, h } = appSize(), cl = document.body.classList;
  cl.toggle("turned", turned); // whatever index.html made of it before there was anybody here to ask
  cl.toggle("short", h <= 560); cl.toggle("tall", h > w && w <= 720); cl.toggle("narrow", w <= 900);
  if (turned === was) return;
  emit("turned", turned);
}

/* ---------------------------------------------------------------
   The real lock (lifted from ARCO, arco/js/shell.js)
   --------------------------------------------------------------- */
const fsElement = () => document.fullscreenElement || document.webkitFullscreenElement || null;
function requestFullscreen() {
  const el = document.documentElement;
  const fn = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!fn) return Promise.reject(new Error("no-fullscreen"));
  try { const r = fn.call(el, { navigationUI: "hide" }); return r && r.then ? r : Promise.resolve(); } catch (e) { return Promise.reject(e); }
}
function lockLandscape() {
  const o = screen.orientation;
  if (!o || !o.lock) return Promise.reject(new Error("no-lock"));
  try { const r = o.lock("landscape"); return r && r.then ? r : Promise.resolve(); } catch (e) { return Promise.reject(e); }
}
/** Can this browser fill the screen, and has it? An iPhone cannot, except from its home screen (install.js). */
export const canFill = () => document.fullscreenEnabled !== false && !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen), filled = () => !!fsElement();
/** Is it full by any road: ours, F11, or opened from a home screen that way? */
export const covered = () => filled() || matchMedia("(display-mode: fullscreen)").matches || window.fullScreen === true;
/** On a phone, fill the screen, if it is wanted. Call it from a tap, like the lock. */
export function fill(always) { if (!always && (!save.settings.fillScreen || !touchDevice()) || covered()) return Promise.resolve(false); return requestFullscreen().then(() => { apply(); return true; }, () => false); }
/** A journey starting on a phone: the whole screen, then the lock, which is honoured best inside it. */
export const begin = () => fill().then(lock);
export function unfill() { const f = document.exitFullscreen || document.webkitExitFullscreen; if (f && fsElement()) try { const r = f.call(document); if (r && r.catch) r.catch(() => {}); } catch (e) { /* already out */ } }
/** Ask for the real lock. Call it from a tap: browsers refuse fullscreen without one. */
export function lock() {
  if (!save.settings.forceLandscape || !touchDevice()) return Promise.resolve(false);
  return lockLandscape()
    .catch(() => (fsElement() ? Promise.reject(new Error("refused")) : requestFullscreen().then(lockLandscape)))
    .then(() => true, () => false)
    .then((ok) => { apply(); return ok; });
}
export function unlock() {
  const o = screen.orientation; try { if (o && o.unlock) o.unlock(); } catch (e) { /* nothing locked */ }
  try { if (o && o.lock) o.lock("any").catch(() => {}); } catch (e) { /* let go of is not enough where the manifest says landscape */ }
  apply();
}

/* A browser will not roll a page that lies on its side: it takes the finger's direction from the glass, finds nothing
 * that rolls that way, and does nothing. So while the game is turned a finger on a page is followed here, and the page
 * runs on a little when let go. */
function rolling() {
  let box = null, x = 0, y = 0, at = 0, v = 0, going = false, raf = 0;
  const drop = () => { box = null; going = false; };
  const roller = (e) => { for (; e && e.id !== "app"; e = e.parentElement) if (e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY)) return e; return null; };
  addEventListener("touchstart", (e) => { cancelAnimationFrame(raf); drop(); if (!turned || e.touches.length > 1 || e.target.matches("input,canvas")) return; box = roller(e.target); const t = e.touches[0]; x = t.clientX; y = t.clientY; at = e.timeStamp; v = 0; }, { passive: true });
  addEventListener("touchmove", (e) => {
    if (!box) return; const t = e.touches[0], d = t.clientX - x; if (!going) { if (Math.hypot(d, t.clientY - y) < 9) return; if (Math.abs(d) < Math.abs(t.clientY - y)) return drop(); going = true; }
    if (e.cancelable) e.preventDefault(); box.scrollTop += d; v = v * 0.4 + d / Math.max(1, e.timeStamp - at) * 0.6; x = t.clientX; at = e.timeStamp;
  }, { passive: false });
  addEventListener("touchend", (e) => { const b = box, on = going; drop(); if (!b || !on || e.timeStamp - at > 60) return; let was = performance.now(); const run = (now) => { const dt = Math.min(40, now - was); was = now; v *= Math.exp(-dt / 320); b.scrollTop += v * dt; if (Math.abs(v) > 0.03 && b.isConnected) raf = requestAnimationFrame(run); }; raf = requestAnimationFrame(run); }, { passive: true });
  addEventListener("touchcancel", drop, { passive: true });
}

/* The screen really turned, as early as a browser will have it: at the first touch of anything, the loading screen included. Once, or whoever leaves the full screen on purpose is put back in it at every tap; and again after they have been away. */
function firstTap() {
  let asked = false; const ask = () => { if (asked || !touchDevice() || !save.settings.forceLandscape) return; asked = true; begin(); };
  addEventListener("pointerup", ask, true); document.addEventListener("visibilitychange", () => { if (document.hidden) asked = false; });
}

export function init() {
  if (window.tmbTurned) removeEventListener("resize", window.tmbTurned);
  if (save.settings.forceLandscape && touchDevice()) lockLandscape().then(apply, () => {}); else if (touchDevice()) unlock();
  firstTap();
  rolling();
  addEventListener("resize", apply);
  // some phones report the new size a beat after the turn
  addEventListener("orientationchange", () => setTimeout(apply, 250));
  apply();
}
