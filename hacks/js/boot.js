/* boot.js — what runs before the game: the screen's 3D context, the game's
 * code, and saying so when either does not come.
 *
 * render.js makes its renderer the moment it is imported, so a browser that
 * refused WebGL killed every module at once and left "loading" on the screen
 * for good. A refusal is often brief: the browser's graphics process may be
 * starting, or restarting after a crash. So the context is asked for here
 * first, a few times over a few seconds, plainer each time. three.js asks the
 * same canvas again later and is handed this one, because a canvas only ever
 * has one context.
 *
 * No other app here recovers from this; they all ask once. This file imports
 * nothing that touches three.js, so it still works when the game cannot. */

import * as loader from "./loader.js";
import * as info from "./info.js";
import * as update from "./update.js";
import { hydrateIcons } from "./icons.js";

const WAITS = [0, 400, 1000, 2000];     // ms before each try
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* What three.js r160 would ask for itself: whoever asks first decides. */
const wanted = (plain) => ({
  alpha: true, depth: true, stencil: true, premultipliedAlpha: true, preserveDrawingBuffer: false, failIfMajorPerformanceCaveat: false,
  antialias: !plain && (window.devicePixelRatio || 1) < 2,
  powerPreference: plain ? "default" : "high-performance"
});

async function context(canvas) {
  let why = "";
  const heard = (e) => { why = e.statusMessage || why; };
  canvas.addEventListener("webglcontextcreationerror", heard);
  try {
    for (let i = 0; i < WAITS.length; i++) {
      if (i) loader.say("starting graphics", "try " + (i + 1) + " of " + WAITS.length);
      await wait(WAITS[i]);
      for (const kind of ["webgl2", "webgl"]) if (canvas.getContext(kind, wanted(i > 0))) return true;
    }
  } finally { canvas.removeEventListener("webglcontextcreationerror", heard); }
  console.warn("Hacks: no WebGL context after " + WAITS.length + " tries. " + why);
  return false;
}

/** The game's own files by name as they arrive. How many there will be is not known, so the bar just runs. */
function watchCode() {
  if (typeof PerformanceObserver === "undefined") return () => {};
  const seen = new Set();
  const o = new PerformanceObserver((list) => {
    for (const e of list.getEntries()) {
      const file = e.name.split(/[?#]/)[0].split("/").pop();
      if (!file.endsWith(".js")) continue;
      seen.add(e.name);
      loader.say("loading the game", file + " · " + seen.size);
    }
  });
  try { o.observe({ type: "resource", buffered: true }); } catch (e) { return () => {}; }
  return () => o.disconnect();
}

/** The game is not coming. main.js never got to set up the (i) sheet or the update check, and a fix may be waiting. */
function dead(text, topic, detail) {
  loader.fail(text, topic, detail);
  info.init();
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.register("sw.js").then((reg) => update.init(reg)).catch(() => update.init(null));
  } else update.init(null);
}

/* An error in the first frames leaves the cover up for ever. A stray one that stops nothing is not worth a word,
   so it is only shown if, a while later, not one frame has been drawn. */
function watchFrames() {
  const heard = (e) => {
    const err = e.reason || e.error, text = (err && err.message) || e.message || "";
    setTimeout(() => { if (loader.stuck()) loader.fail("The game stopped while starting.", "startfail", text); }, 4000);
  };
  addEventListener("error", heard);
  addEventListener("unhandledrejection", heard);
}

async function start() {
  hydrateIcons(document);     // the info sheet and the update bar too: they work even if the game does not
  loader.say("starting graphics", "");
  if (!await context(document.getElementById("gl"))) { dead("Your browser is not giving the game 3D graphics.", "nogl"); return; }
  loader.say("loading the game", "");
  const stop = watchCode();
  watchFrames();
  try { await import("./main.js"); } catch (e) {
    console.error(e);
    dead(navigator.onLine === false ? "You are offline, and the game is not all here yet." : "The game could not start.", "startfail", e && e.message);
  } finally { stop(); }
}
start();
