/* loader.js — the loading screen: over everything until there is something
 * whole to show.
 *
 * Without it the game showed itself the moment it could: the menus over a
 * black canvas, then the arena once its shaders had compiled, then the box
 * guns swapped for the real ones as the models arrived. Starting a match
 * froze the title for the frame that compiled the bodies' and the gun's
 * shaders, then showed the match half-built.
 *
 * The shape is Magic Sandbox's #loading — a cover in the page from the first
 * paint, faded out with a class — with one thing it never needed: a cover
 * that comes back. A cover shown from a click has to be painted before the
 * heavy frame, or the freeze happens with the old screen still up, so the
 * first frame after it is shown draws nothing (main.js asks skipFrame()).
 * Under it the frames are drawn as usual: that is what compiles the shaders
 * and uploads the textures, out of sight.
 *
 * On the first load it also says what it is doing, file by file, from the
 * ledger in progress.js. Files that never came are named, and you choose
 * between trying again and playing with the stand-ins. If the game cannot
 * start at all, boot.js says why through fail(). */

import { status } from "./progress.js";

const $ = (id) => document.getElementById(id);

/* One line each, and true: the screen is up for seconds. */
const TIPS = [
  "Hold jump and turn into your strafe. Every hop is a little faster.",
  "Crouch at a sprint to slide. Slide downhill to keep all of it.",
  "With your blade out, hold aim to charge a lunge. Let go to launch.",
  "The faster you are moving, the harder your blade cuts.",
  "The grapple goes in a gun's slot. Hold fire to reel yourself in.",
  "Damage you deal grows your shield, up to red.",
  "Jump into a wall, then keep pushing forward, and you climb it.",
  "Hacks may read everything, but they only ever move you.",
  "You can change your guns in the middle of a match.",
  "Steel grating stops bullets, but not the person watching through it.",
  "A ledge within reach of your hands is climbed over by itself."
];
let tipAt = Math.floor(Math.random() * TIPS.length), tipT = 0;
function tip() { tipAt = (tipAt + 1) % TIPS.length; tipT = performance.now(); $("loadTip").textContent = TIPS[tipAt]; }

let up = true, skip = 0, drawn = 0, t0 = 0, job = null, dead = false, asking = false;

/** Is the cover up? False from the moment it starts to fade. */
export const covering = () => up;

/** Has the game failed to draw anything at all under the cover? */
export const stuck = () => up && !dead && drawn === 0;

/** What is happening, and to which file. */
export function say(text, file) {
  if (dead) return;
  // only when it changes: a screen reader reads the first line out
  if ($("loadText").textContent !== text) $("loadText").textContent = text;
  $("loadFile").textContent = file || "";
}
function trouble(text, topic, detail) {
  $("loadText").textContent = text;
  $("loadFile").textContent = detail || "";
  $("loadInfo").dataset.info = topic;
  $("loadTrouble").hidden = false;
  $("loading").classList.remove("busy");
  $("loading").classList.add("stopped");
  $("loadRetry").onclick = () => location.reload();
}

/** The game is not coming: say why, for good. */
export function fail(text, topic, detail) {
  if (dead) return;
  trouble(text, topic, detail);
  $("loadAnyway").hidden = true;
  dead = true;
}
/** It is coming with pieces missing: yours to say whether that will do. */
function missing(lost) {
  asking = true;
  const names = lost.slice(0, 3).join(", ") + (lost.length > 3 ? " and " + (lost.length - 3) + " more" : "");
  trouble(lost.length === 1 ? "1 file did not arrive." : lost.length + " files did not arrive.", "missing", names);
  $("loadAnyway").hidden = false;
  $("loadAnyway").onclick = () => { asking = false; lift(); };
}

/**
 * Cover the screen with a line of text. It stays at least `min` ms (so it
 * never flashes), until two frames have been drawn under it and `ready()`
 * says yes, and at most `max` ms whatever `ready()` says. With `files`, it
 * waits for everything in the ledger instead, naming each and filling the
 * bar; without, the bar just runs.
 */
export function cover(text, opts) {
  if (dead) return;
  opts = opts || {};
  const L = $("loading");
  say(text, "");
  if (up || performance.now() - tipT > 1500) tip();
  $("loadPct").textContent = "";
  $("loadTrouble").hidden = true;
  L.classList.remove("stopped");
  L.hidden = false;
  L.classList.remove("gone");
  L.classList.toggle("busy", !opts.files);
  $("loadBar").style.width = opts.files ? "0%" : "";
  up = true; skip = 1; drawn = 0; t0 = performance.now();
  job = { ready: opts.ready || (() => true), files: !!opts.files, min: opts.min == null ? 450 : opts.min, max: opts.max || 4000 };
}

/** main.js, first thing each frame: true means draw nothing this once, so the cover is painted first. */
export function skipFrame() {
  if (skip > 0) { skip--; return true; }
  return false;
}

/* How far the files are, on the screen. */
function show(s) {
  $("loadBar").style.width = (s.total ? s.settled / s.total * 100 : 100).toFixed(0) + "%";
  $("loadPct").textContent = $("loadBar").style.width;
  if (performance.now() - tipT > 6000) tip();
  if (s.now) say(s.now.verb, s.now.name + " · " + (s.settled + 1) + " of " + s.total);
}
/**
 * main.js, each frame: true means files are still coming, so do not draw. The first frame asks for them all;
 * drawing the arena again for each one, unseen, only kept them waiting. The frame that lifts the cover is
 * drawn with everything in.
 */
export function gathering() {
  if (!job || !job.files || dead || asking || drawn === 0 || performance.now() - t0 >= job.max) return false;
  const s = status();
  if (!s.now) return false;
  show(s);
  return true;
}

/** main.js, after a frame was drawn: lift the cover once what it waits for is in. */
export function afterFrame() {
  if (!job || dead || asking) return;
  drawn++;
  let s = null;
  if (job.files) {
    s = status();
    show(s);
  }
  const t = performance.now() - t0;
  if (drawn < 2 || t < job.min || (t < job.max && !(s ? !s.now : job.ready()))) return;
  if (s && s.lost.length) { missing(s.lost); return; }
  lift();
}
function lift() {
  job = null;
  const L = $("loading");
  L.classList.add("gone");
  // the game is yours from the moment the fade starts; the fade is only the picture
  up = false;
  setTimeout(() => { if (!job) L.hidden = true; }, 350);
}
