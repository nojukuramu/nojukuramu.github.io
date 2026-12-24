/* install.js — putting the game on a phone's home screen, where it opens with nothing round it.
 *
 * Lifted from Dustlight (dustlight/js/pwa.js), which had it from RouteCast: keep the browser's offer, and make it when a button is
 * pressed. Changed: a phone is always shown the button until the game is installed, because here it is the way to a full screen and
 * on an iPhone the only one; where the browser makes no offer of its own, the button says in a line how it is done by hand. The offer
 * is caught in index.html, since it can come before the modules have. */
import { emit } from "./state.js";

const ua = navigator.userAgent || "", mode = (m) => matchMedia("(display-mode: " + m + ")").matches;
export const isPhone = () => matchMedia("(pointer: coarse)").matches;
/** Opened from the home screen. A page that has only been made full screen says "fullscreen" too, so that alone is not enough. */
export const installed = () => navigator.standalone === true || mode("standalone") || mode("minimal-ui") || (mode("fullscreen") && !(document.fullscreenElement || document.webkitFullscreenElement));
const apple = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
let done = false;
export const offered = () => !done && !installed() && (isPhone() || !!window.tmbInstall);
/** Press of the button. "asked" when the browser took over, or the line that says how to do it by hand. */
export function install() {
  const e = window.tmbInstall;
  if (e) { window.tmbInstall = null; e.prompt(); Promise.resolve(e.userChoice).then((c) => { if (c && c.outcome === "accepted") done = true; emit("installable"); }, () => emit("installable")); return "asked"; }
  if (apple) return /CriOS|FxiOS|EdgiOS/.test(ua) ? "Press Share, then Add to Home Screen. If it is not there, open this page in Safari." : "Press Share at the edge of the screen, then Add to Home Screen.";
  return /SamsungBrowser/.test(ua) ? "Open the browser's menu, then Add page to, then Home screen." : "Open the browser's menu, then Install app or Add to Home screen.";
}
addEventListener("tmb-offer", () => emit("installable")); addEventListener("appinstalled", () => { done = true; window.tmbInstall = null; emit("installable"); emit("say", "Installed. Open it from your home screen."); });
