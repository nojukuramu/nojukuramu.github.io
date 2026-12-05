/* main.js — the glue: input, the frame loop, the save, the earnings while
 * away, the rebirth, the graphics setting, and the service worker.
 *
 * Ballzooka's shape (ballzooka/js/main.js): the loop steps sim.js with the
 * frame's time cut into pieces no longer than a 60 Hz frame — so a slow
 * phone falls exactly as a fast one does — then drains the events it left
 * into the renderer, the speakers and the vibration motor. */

import * as sim from "./sim.js";
import * as render from "./render.js";
import * as audio from "./audio.js";
import * as ui from "./ui.js";
import * as info from "./info.js";
import * as upd from "./update.js";
import { S, load, save } from "./save.js";
import { CORES, SKINS, coresFor } from "./data.js";
import { biomeAt } from "./data.js";
import { hydrateIcons } from "./icons.js";
import { fmt } from "./fmt.js";

load();
hydrateIcons();
info.init();

const loadEl = document.getElementById("loading"), loadFill = document.getElementById("loadFill");
let loadDone = false;
const finishLoading = () => { if (loadDone) return; loadDone = true; loadEl.classList.add("done"); setTimeout(() => { loadEl.hidden = true; }, 600); };
render.init(document.getElementById("view"), document.getElementById("overlay"), (f) => { loadFill.style.width = Math.round(f * 100) + "%"; if (f >= 1) finishLoading(); });
setTimeout(finishLoading, 7000); // a texture that never arrives must not hold the game hostage

const coarse = matchMedia("(pointer: coarse)").matches;
let autoTier = coarse ? "medium" : "high";
const meta = () => ({ cores: S.cores, lifetimeCores: S.lifetimeCores });
const newSeed = () => ((Date.now() ^ Math.floor(Math.random() * 4294967296)) >>> 0);

/* ---------- settings ---------- */
function applySettings() {
  const s = S.set;
  render.setQuality(s.quality === "auto" ? autoTier : s.quality);
  render.setMotion(s.shake);
  render.setNumbers(s.numbers);
  render.setFps(s.fps);
  render.setSkin(S.skin);
  audio.setVolume(s.sfx, s.music);
}
applySettings();
function haptic(ms) { if (S.set.haptics && navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) { /* not on this device */ } } }
const instinct = () => (S.cores.instinct | 0) > 0;

/* ---------- the run: restored from the save, or a new one ---------- */
let g = (S.run && sim.restore(meta(), S.run)) || sim.newRun(meta(), newSeed());
let paused = true, lastT = performance.now(), saveT = 0, sheetT = 0;
let away = null;

/* Earnings while away: a share of the gold rate at the moment the game
   was last saved, for up to eight hours. Worked out here, on return, from
   the save's timestamp — nothing ran while the page was closed. */
function awayEarnings() {
  if (!S.seen || !S.run) return null;
  const secs = (Date.now() - S.seen) / 1000;
  if (secs < 60 || !(g.rate > 0)) return null;
  const share = 0.25 + 0.25 * (S.cores.idle | 0);
  const gold = g.rate * Math.min(secs, 8 * 3600) * share;
  g.gold += gold; g.earned += gold;
  return { secs, gold };
}
away = awayEarnings();

function persist() {
  S.run = sim.snapshot(g);
  S.seen = Date.now();
  S.best = Math.max(S.best, g.maxDepth);
  save();
}

/* ---------- screens ---------- */
function pause() { if (paused && ui.screenName()) return; paused = true; audio.setPlaying(false); ui.show("pause"); persist(); }
function resume() {
  ui.hide(); paused = false; lastT = performance.now(); audio.unlock(); audio.setPlaying(true);
  if (away) { const a = away; away = null; ui.show("away", a); paused = true; return; }
  if (!S.seenHelp) { S.seenHelp = true; save(); ui.toast("Drag to steer. Break the boxes, buy upgrades."); }
}
function draft() {
  if (!g.pending) return;
  sim.openDraft(g);
  paused = true;
  audio.sfx.click();
  ui.show("draft", g);
}
function pick(i) {
  if (!sim.choose(g, i)) return;
  haptic(15);
  if (g.pending > 0) { sim.openDraft(g); ui.show("draft", g); return; }
  resume();
}
function rebirth() {
  const gain = coresFor(g.maxDepth);
  if (!gain) return;
  S.coreBank += gain; S.lifetimeCores += gain; S.rebirths++;
  S.stats.kills += g.kills; S.stats.bosses += g.bosses; S.stats.time += g.t; S.stats.gold += g.earned;
  S.best = Math.max(S.best, g.maxDepth);
  g = sim.newRun(meta(), newSeed());
  persist();
  render.clear(); ui.resetHud(); ui.closeSheet();
  audio.sfx.rebirth(); haptic([40, 60, 120]);
  resume();
  render.say("REBORN", "+" + fmt(gain) + " cores", "#c69bff");
}

/* ---------- events: sound, touch, skins ---------- */
let nextSkin = 0;
function skinCheck() {
  const best = Math.max(S.best, g.maxDepth);
  if (best < nextSkin) return;
  let nxt = Infinity;
  for (const id of Object.keys(SKINS)) {
    const s = SKINS[id];
    if (s.need > 0 && s.need <= best && s.need > S.best) ui.toast('New ball unlocked: <b>' + s.name + "</b>");
    if (s.need > best) nxt = Math.min(nxt, s.need);
  }
  S.best = best;
  nextSkin = nxt;
}
function handle(evs) {
  for (const e of evs) {
    switch (e.type) {
      case "hit": if (e.main || Math.random() < 0.25) audio.sfx.hit(render.SURFACE[render.surfaceOf(e.kind, biomeAt(e.y))]); break;
      case "break":
        if (e.kind === "tnt") break;
        audio.sfx.break(e.kind === "boss" ? "stone" : render.SURFACE[render.surfaceOf(e.kind, biomeAt(e.y))]);
        if (e.kind === "gold" || Math.random() < 0.3) audio.sfx.coin();
        break;
      case "tnt": audio.sfx.tnt(); haptic(40); break;
      case "relic": audio.sfx.relic(); haptic([20, 30, 20]); break;
      case "level": audio.sfx.level(); haptic(20); break;
      case "fever": audio.sfx.fever(); audio.setFever(true); haptic([20, 30, 20]); break;
      case "feverEnd": audio.setFever(false); break;
      case "boss": audio.sfx.boss(); haptic(80); break;
      case "bossDown": audio.sfx.bossDown(); haptic([60, 40, 140]); break;
      case "cast": audio.sfx.cast(e.id); haptic(15); break;
      case "wall": audio.sfx.wall(); break;
      case "biome": audio.setBiome(e.b); break;
    }
  }
}

/* ---------- input ---------- */
const view = document.getElementById("view");
let drag = null;
const keys = { left: false, right: false };
view.addEventListener("pointerdown", (e) => {
  audio.unlock();
  drag = { id: e.pointerId, x0: e.clientX };
  try { view.setPointerCapture(e.pointerId); } catch (err) { /* old browsers */ }
});
view.addEventListener("pointermove", (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  // A drag is a joystick: how far from where the finger went down is how hard the ball is pushed.
  g.steer = Math.max(-1, Math.min(1, (e.clientX - drag.x0) / Math.max(40, window.innerWidth * 0.12)));
});
const endDrag = (e) => { if (drag && drag.id === e.pointerId) { drag = null; g.steer = 0; } };
view.addEventListener("pointerup", endDrag);
view.addEventListener("pointercancel", endDrag);
window.addEventListener("keydown", (e) => {
  if (info.isOpen()) return;
  const k = e.key;
  if (k === "ArrowLeft" || k === "a" || k === "A") keys.left = true;
  else if (k === "ArrowRight" || k === "d" || k === "D") keys.right = true;
  else if (k === "Escape" || k === "p" || k === "P") { if (ui.screenName() === "pause") resume(); else if (!ui.screenName()) pause(); else return; }
  else if (/^[1-4]$/.test(k) && !paused) { const id = Object.keys(g.ab)[+k - 1]; if (id) cast(id); }
  else if ((k === " " || k === "Enter") && !paused && g.pending) draft();
  else if (/^[1-4]$/.test(k) && ui.screenName() === "draft") pick(+k - 1);
  else if ((k === "u" || k === "U") && !paused) { if (ui.sheetOpen()) ui.closeSheet(); else ui.openSheet("upgrades"); }
  else return;
  e.preventDefault();
});
window.addEventListener("keyup", (e) => {
  if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.left = false;
  if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.right = false;
  if (!drag) g.steer = keys.right ? 1 : keys.left ? -1 : 0;
});
document.addEventListener("visibilitychange", () => { if (document.hidden) { persist(); if (!paused) pause(); } });
window.addEventListener("pagehide", persist);

function cast(id) {
  if (paused) return;
  audio.unlock();
  if (!sim.cast(g, id)) { audio.sfx.deny(); return; }
}

ui.init({
  game: () => g,
  begin: () => { audio.unlock(); resume(); },
  pause, resume, draft, pick, cast, haptic, applySettings,
  buy: (id, n) => { const k = sim.buy(g, id, n); if (k) { audio.sfx.buy(); haptic(10); ui.refreshSheet(true); } else audio.sfx.deny(); },
  coresChanged: () => { g.cores = S.cores; },
  skin: (id) => render.setSkin(id),
  askRebirth: () => { paused = true; ui.show("rebirth", g); },
  rebirth
});

/* ---------- the loop ---------- */
let slowT = 0;
function frame(now) {
  const dt = Math.min(0.25, Math.max(0, (now - lastT) / 1000));
  lastT = now;
  if (!keys.left && !keys.right && !drag) g.steer = 0;
  else if (!drag) g.steer = keys.right ? 1 : -1;
  g.auto = instinct() && S.set.autocast;
  if (!paused) {
    let left = dt;
    while (left > 1e-6) { const h = Math.min(1 / 60, left); sim.step(g, h); left -= h; }
    if (g.pending && instinct() && S.set.autopick) { sim.openDraft(g); sim.choose(g, 0); }
  }
  const evs = g.events; g.events = [];
  render.feed(evs, g);
  handle(evs);
  render.draw(g, paused ? 0 : dt, paused);
  ui.hud(g, render.bossInfo());
  sheetT += dt; if (sheetT > 0.3) { sheetT = 0; ui.refreshSheet(); }
  saveT += dt; if (saveT > 5) { saveT = 0; persist(); }
  if (!paused) skinCheck();
  audio.musicTick();
  // Auto quality steps down by itself if the game cannot hold a smooth frame.
  if (S.set.quality === "auto" && !paused && !document.hidden) {
    slowT = render.currentFps() < 38 ? slowT + dt : 0;
    if (slowT > 4 && autoTier !== "low") { autoTier = autoTier === "ultra" ? "high" : autoTier === "high" ? "medium" : "low"; slowT = 0; applySettings(); ui.toast("Graphics: <b>" + autoTier + "</b>, to stay smooth"); }
  }
  requestAnimationFrame(frame);
}
ui.showHud(true);
ui.show("title");
requestAnimationFrame(frame);

/* ---------- updates ---------- */
const busy = () => ui.screenName() === "draft";
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("sw.js").then((reg) => upd.init(reg, busy, () => Promise.resolve(persist()))).catch(() => upd.init(null, busy, () => Promise.resolve(persist())));
} else upd.init(null, busy, () => Promise.resolve(persist()));

// For tools/e2e.js: a window into the running game.
window.__if = { sim, render, S, ui, get g() { return g; }, set g(v) { g = v; }, persist, rebirth, resume, CORES };
