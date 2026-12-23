/* menus.js — every screen that is not the game: the title, the solo setup,
 * the loadout, settings (with key binding), pause and results.
 *
 * The same rules as Magic Sandbox's menus: one stack of screens, one Escape
 * that goes back a step, one line of copy per thing and the rest behind an
 * (i). mpui.js adds the multiplayer screens to the same stack and may guard
 * Escape (a room is left with its own button, never by accident). */

import { S, on, emit } from "./state.js";
import { save } from "./save.js";
import { ACTIONS, MODAL, codeName } from "./controls.js";
import { GUNS, MELEE, MELEE_IDS, UTILS, UTIL_IDS, SLOT_IDS, GRAPPLE, cleanLoadout } from "./weapons.js";
import { MODES, DIFFS, DIFF_IDS } from "./modes.js";
import { hydrateIcons } from "./icons.js";
import { $, escHtml } from "./util.js";
import * as input from "./input.js";
import * as touch from "./touch.js";
import * as info from "./info.js";
import * as audio from "./audio.js";
import * as render from "./render.js";
import * as update from "./update.js";
import * as orient from "./orient.js";
import * as gyro from "./gyro.js";
import { boardHtml } from "./hud.js";
import { pic } from "./armory.js";
import * as stage from "./stage.js";

const stack = [];
let hooks = { escapeGuard: () => false, inRoom: () => false, pause: () => {} };
export function setHooks(h) { hooks = Object.assign(hooks, h); }

/* ---------------------------------------------------------------
   The stack
   --------------------------------------------------------------- */
function paint() {
  document.querySelectorAll("#menus .screen").forEach((s) => { s.hidden = true; });
  const t = stack[stack.length - 1];
  if (t) $("scr-" + t).hidden = false;
  document.body.classList.toggle("menuOpen", stack.length > 0);
  document.body.classList.toggle("atTitle", t === "title");
  $("menus").hidden = !stack.length;
  $("menus").scrollTop = 0;
  if (t === "title") renderCard();
  if (t !== "loadout") stage.hold(0);
}
export function show(id) {
  if (stack[stack.length - 1] === id) return;
  stack.push(id);
  if (id === "settings") renderSettings();
  if (id === "loadout") renderLoadout();
  if (id === "play") renderPlay();
  if (id === "pause") renderPause();
  paint();
  if (S.mode === "play") input.unlock();
}
export function back() {
  stack.pop();
  paint();
  if (!stack.length && S.mode === "play") resume();
}
export const isShown = (id) => stack[stack.length - 1] === id;
export const top = () => stack[stack.length - 1] || null;
export function toTitle() {
  stack.length = 0;
  stack.push("title");
  paint();
}
export function leaveTitle() { stack.length = 0; paint(); }
export function closeAll() { stack.length = 0; paint(); }

/* The arrow keys walk the screen that is up: to the nearest thing that way, wherever it is laid out. */
const DIRS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
function walk(e) {
  const d = DIRS[e.key], t = e.target;
  if (!d || !stack.length || info.isOpen() || document.body.classList.contains("hacking")) return;
  // a slider and a text box have their own use for the keys along them
  if (t.tagName === "INPUT" && (t.type === "text" || (t.type === "range" && d[0]))) return;
  const scr = $("scr-" + top());
  const all = [...scr.querySelectorAll("button, input, a[href]")].filter((x) => !x.disabled && x.offsetParent && !x.classList.contains("info"));
  if (!all.length) return;
  e.preventDefault();
  const box = (x) => orient.appRect(x.getBoundingClientRect());
  let best = null, bs = 1e9;
  if (!scr.contains(document.activeElement) || !all.includes(document.activeElement)) best = all[0];
  else {
    const a = box(document.activeElement);
    for (const x of all) {
      if (x === document.activeElement) continue;
      const b = box(x);
      // the gap between the two boxes that way, and how far out of line they are
      const gap = d[0] ? (d[0] > 0 ? b.left - a.right : a.left - b.right) : (d[1] > 0 ? b.top - a.bottom : a.top - b.bottom);
      if (gap < -4) continue;
      const side = d[0] ? Math.max(0, b.top - a.bottom, a.top - b.bottom) : Math.max(0, b.left - a.right, a.left - b.right);
      const off = d[0] ? Math.abs(b.top - a.top) : Math.abs(b.left - a.left);
      const s = gap + side * 4 + off * 0.2;
      if (s < bs) { bs = s; best = x; }
    }
  }
  if (!best) return;
  best.focus({ focusVisible: true });
  best.scrollIntoView({ block: "nearest" });
  emit("uiOver");
}

/* ---------------------------------------------------------------
   In a match: pause and resume
   --------------------------------------------------------------- */
function soloish() { return S.net.role === "solo"; }
export function pause() {
  if (S.mode !== "play" || stack.length) return;
  if (soloish()) S.paused = true;
  show("pause");
}
export function resume() {
  stack.length = 0; paint();
  if (S.mode !== "play") return;
  S.paused = false;
  if (!touch.isTouch()) input.lock();
}
function renderPause() {
  const m = S.match;
  $("pauseStats").textContent = m ? MODES[m.mode].name + (hooks.inRoom() ? " · online" : soloish() ? " · paused" : "") : "";
  $("pauseBoard").innerHTML = boardHtml();
  hooks.pause();
}

/* ---------------------------------------------------------------
   Solo setup
   --------------------------------------------------------------- */
function renderPlay() {
  const so = save.data.solo;
  if (so.mode === "practice") so.mode = "ffa";
  $("spMode").innerHTML = ["ffa", "tdm"].map((id) => '<button data-v="' + id + '" class="' + (so.mode === id ? "on" : "") + '">' + MODES[id].short + "</button>").join("");
  $("spDiff").innerHTML = DIFF_IDS.map((id) => '<button data-v="' + id + '" class="' + (so.diff === id ? "on" : "") + '">' + DIFFS[id].name + "</button>").join("");
  $("spBots").value = Math.max(1, so.bots); $("spBotsN").textContent = Math.max(1, so.bots);
  const T = MODES[so.mode].target;
  $("spTarget").min = T.min; $("spTarget").max = T.max; $("spTarget").step = T.step;
  if (so.target < T.min || so.target > T.max) so.target = T.def;
  $("spTarget").value = so.target; $("spTargetN").textContent = so.target;
}

/* ---------------------------------------------------------------
   Loadout
   --------------------------------------------------------------- */
const KINDS = [["primary", "Primary"], ["secondary", "Secondary"], ["melee", "Melee"], ["utility", "Utility"]];
let kindUp = 0;           // which of the four the list is for
const itemName = (kind, id) => (kind === "melee" ? MELEE[id] : kind === "utility" ? UTILS[id] : GUNS[id] || GRAPPLE).name;
const itemWord = (kind, id) => kind === "melee" ? (id === "katana" ? "Fast charge, wide cut" : "Slow charge, long reach") : kind === "utility" ? UTILS[id].cls : GUNS[id] ? GUNS[id].cls : "Instead of a gun";
function card(kind, id, on) {
  const name = itemName(kind, id);
  return '<button class="card' + (on ? " on" : "") + '" data-kind="' + kind + '" data-id="' + id + '">' + pic(id, name) + "<b>" + escHtml(name) + "</b><small>" + escHtml(itemWord(kind, id)) + "</small></button>";
}
function statsHtml(kind, id) {
  const bar = (n, v) => "<span>" + n + '<i style="--v:' + Math.max(0.05, Math.min(1, v)).toFixed(2) + '"></i></span>';
  let bars = "";
  if (GUNS[id]) {
    const g = GUNS[id];
    // a blast counts its splash, not the ball's knock
    const hit = g.projectile && g.projectile.explode ? g.projectile.explode.dmg : g.dmg * (g.pellets || 1);
    bars = bar("Damage", hit / 100) + bar("Damage a second", hit * g.rpm / 60 / 250) + bar("Accuracy", 1 - g.spread[0] / 7);
  } else if (kind === "melee") { const m = MELEE[id]; bars = bar("Lunge damage", m.lungeDmg / 120) + bar("Lunge speed", m.speed / 28) + bar("Reach", m.swingReach / 3.5); }
  const note = kind === "utility" ? UTILS[id].charges + " charges, " + UTILS[id].cooldown + " s each" : itemWord(kind, id);
  return "<b>" + escHtml(itemName(kind, id)) + "</b><small>" + escHtml(note) + "</small>" + (bars ? '<div class="bars3">' + bars + "</div>" : "");
}
function renderLoadout() {
  const L = save.data.loadout, up = KINDS[kindUp][0];
  $("loTabs").innerHTML = KINDS.map(([k, word], i) => '<button class="lotab' + (i === kindUp ? " on" : "") + '" data-lotab="' + i + '"><small>' + word + "</small>" + pic(L[k], itemName(k, L[k])) + "<b>" + escHtml(itemName(k, L[k])) + "</b></button>").join("");
  $("loStats").innerHTML = statsHtml(up, L[up]);
  const list = (el, kind, ids) => { $(el).hidden = kind !== up; $(el).innerHTML = ids.map((id) => card(kind, id, L[kind] === id)).join(""); };
  list("loPrimary", "primary", SLOT_IDS); list("loSecondary", "secondary", SLOT_IDS);
  list("loMelee", "melee", MELEE_IDS); list("loUtility", "utility", UTIL_IDS);
  stage.hold(kindUp);
}
function renderCard() {
  const L = save.data.loadout;
  $("cardName").textContent = save.data.name;
  $("cardGuns").innerHTML = pic(L.primary, itemName("primary", L.primary)) + pic(L.secondary, itemName("secondary", L.secondary));
}
/* The lists are drawn again after a pick; the keyboard must not lose its place in them. */
function keepFocus(sel) { const el = $("scr-loadout").querySelector(sel); if (el) el.focus({ preventScroll: true }); }
function pickLoadout(kind, id) {
  const L = save.data.loadout;
  if ((kind === "primary" || kind === "secondary") && L[kind === "primary" ? "secondary" : "primary"] === id) L[kind === "primary" ? "secondary" : "primary"] = L[kind];
  L[kind] = id;
  Object.assign(L, cleanLoadout(L));
  save.commit();
  renderLoadout();
  if (S.me) S.me.loadout = Object.assign({}, L);
  emit("loadout", L);
}

/* ---------------------------------------------------------------
   Settings
   --------------------------------------------------------------- */
function seg(el, v) { el.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.v === v)); }
function renderSettings() {
  const s = save.settings;
  const num = (id, v, d) => { $(id).value = v; $(id + "N").textContent = (+v).toFixed(d); };
  num("stSens", s.sens, 1); num("stAds", s.adsSens, 2); num("stFov", s.fov, 0); num("stCamMotion", s.camMotion, 1);
  num("stMaster", s.master, 2); num("stSfx", s.sfx, 2); num("stVoice", s.voice, 2); num("stTouchLook", s.touchLook, 2);
  $("stInvert").checked = s.invertY; $("stPauseEdit").checked = s.pauseEditing; $("stFovFx").checked = s.fovFx;
  $("stSpeed").checked = s.showSpeed; $("stFps").checked = s.showFps; $("stTouchSprint").checked = s.touchAutoSprint; $("stTouchFloat").checked = s.touchFloat; $("stForceLand").checked = s.forceLandscape;
  $("stGyro").checked = s.gyro; $("stGyroInvX").checked = s.gyroInvX; $("stGyroInvY").checked = s.gyroInvY;
  num("stGyroX", s.gyroX, 1); num("stGyroY", s.gyroY, 1); num("stGyroDead", s.gyroDead, 1);
  seg($("stGyroMode"), s.gyroMode);
  renderGyro();
  $("stCross").value = s.crosshair;
  seg($("stQuality"), s.quality);
  renderModes($("stKeyModes")); renderModes($("stTouchModes"));
  renderBinds();
}
/* The gyro's settings show only while it is on; its line says whether this device has one. */
function renderGyro() {
  $("gyroSet").hidden = !save.settings.gyro;
  const p = gyro.permission();
  $("gyroState").textContent = !gyro.supported() ? "This device reports no motion." : p === false ? "Motion was refused: allow it in the browser's settings." : "Turn the phone to aim; the stick and the screen still work.";
}
/* One row per action that can hold or toggle; keys and touch each have their own (controls.js MODAL). */
function renderModes(box) {
  const m = save.settings[box.dataset.src];
  box.innerHTML = MODAL.map((a) => '<div class="mode"><span>' + escHtml(a.label) + '</span><div class="seg" data-act="' + a.id + '">' +
    ["hold", "toggle", "mixed"].concat(a.always ? ["always"] : []).map((v) => '<button data-v="' + v + '" class="' + (m[a.id] === v ? "on" : "") + '">' + v[0].toUpperCase() + v.slice(1) + "</button>").join("") +
    "</div></div>").join("");
}
function renderBinds() {
  const b = save.data.binds;
  $("bindList").innerHTML = ACTIONS.map((a) => '<div class="bind"><span>' + escHtml(a.label) + "</span>" +
    [0, 1].map((i) => '<button class="key' + (b[a.id][i] ? "" : " empty") + '" data-act="' + a.id + '" data-i="' + i + '">' + escHtml(codeName(b[a.id][i])) + "</button>").join("") + "</div>").join("");
}
async function rebind(act, i) {
  const a = ACTIONS.find((x) => x.id === act);
  $("bindWhat").textContent = a.label;
  $("bindCapture").hidden = false;
  const code = await input.captureBind();
  $("bindCapture").hidden = true;
  if (code === null) return;
  const b = save.data.binds;
  // a key does one thing: take it off anything else first
  if (code) for (const id in b) for (let k = 0; k < 2; k++) if (b[id][k] === code) b[id][k] = "";
  b[act][i] = code;
  save.commit();
  renderBinds();
}
function tab(name) {
  document.querySelectorAll("#setTabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === name));
  document.querySelectorAll("#scr-settings .tabpane").forEach((p) => { p.hidden = p.dataset.pane !== name; });
}

/* ---------------------------------------------------------------
   Results
   --------------------------------------------------------------- */
export function showResults(m) {
  const M = MODES[m.mode];
  let title = "", sub = "", win = false;
  if (M.teams) {
    win = S.me && m.winner === S.me.team;
    title = m.winner === -1 || m.winner == null ? "A draw" : ["Cyan", "Orange"][m.winner] + " win";
    sub = win ? "Your side took it" : "The other side took it";
  } else {
    const w = S.actors.find((a) => a.id === m.winner);
    win = S.me && m.winner === S.me.id;
    title = win ? "You win" : w ? w.name + " wins" : "Time";
    sub = M.target ? "First to " + m.settings.target : "";
  }
  $("resTitle").textContent = title;
  $("resTitle").className = win ? "gold" : "";
  $("resSub").textContent = sub;
  const k = S.me ? m.score.k[S.me.id] || 0 : 0, d = S.me ? m.score.d[S.me.id] || 0 : 0;
  const place = 1 + S.actors.filter((a) => (m.score.k[a.id] || 0) > k).length;
  const tile = (v, word) => "<span><b>" + v + "</b><small>" + word + "</small></span>";
  $("resStats").innerHTML = tile(k, "kills") + tile(d, "deaths") + tile("#" + place, "place") + (S.topSpeed ? tile(S.topSpeed.toFixed(1), "m/s top speed") : "");
  $("resBoard").innerHTML = boardHtml();
  const room = hooks.inRoom();
  $("btnResAgain").hidden = room;
  $("btnResBack").hidden = !room;
  input.unlock();
  stack.length = 0;
  show("results");
}

/* ---------------------------------------------------------------
   Wiring
   --------------------------------------------------------------- */
const click = (id, fn) => $(id).addEventListener("click", (e) => { emit("ui"); fn(e); });

export function init() {
  hydrateIcons(document);
  addEventListener("keydown", walk);
  // a mouse passing over a choice ticks; a finger never passes over one
  $("menus").addEventListener("pointerover", (e) => {
    if (e.pointerType !== "mouse") return;
    const b = e.target.closest("button"), from = e.relatedTarget;
    if (b && !b.disabled && !(from && b.contains(from))) emit("uiOver");
  });
  on("pictures", () => { renderCard(); if (isShown("loadout")) renderLoadout(); });
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-back]");
    if (b) { emit("ui"); back(); }
  });
  addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !$("bindCapture").hidden || info.isOpen()) return;
    if (document.body.classList.contains("hacking")) { emit("closeHacks"); return; }
    if (touch.isEditing()) { touch.edit(false); return; }
    const t = top();
    if (!t) { pause(); return; }
    if (t === "title" || hooks.escapeGuard(t)) return;
    back();
  });
  on("menu", () => { if (!stack.length) pause(); });
  // title
  click("btnPlay", () => show("play"));
  click("btnPractice", () => emit("startSolo", { mode: "practice", bots: 0 }));
  click("btnLoadout", () => show("loadout"));
  click("btnCard", () => show("loadout"));
  click("btnSettings", () => show("settings"));
  click("btnHacksTitle", () => emit("openHacks"));
  $("verLine").textContent = "Version " + update.version();
  click("btnCheckUpdate", async () => {
    const r = await update.checkNow();
    emit("toastTitle", r);
    $("btnCheckUpdate").textContent = r === "ready" ? "Update ready" : r === "current" ? "Up to date" : r === "offline" ? "Offline" : r === "downloading" ? "Downloading…" : "Check for updates";
  });
  // solo setup
  $("spMode").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; save.data.solo.mode = b.dataset.v; save.data.solo.target = MODES[b.dataset.v].target.def; save.commit(); renderPlay(); });
  $("spDiff").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; save.data.solo.diff = b.dataset.v; save.commit(); renderPlay(); });
  $("spBots").addEventListener("input", (e) => { save.data.solo.bots = +e.target.value; $("spBotsN").textContent = e.target.value; });
  $("spTarget").addEventListener("input", (e) => { save.data.solo.target = +e.target.value; $("spTargetN").textContent = e.target.value; });
  $("spBots").addEventListener("change", () => save.commit());
  $("spTarget").addEventListener("change", () => save.commit());
  click("btnPlayGo", () => emit("startSolo", Object.assign({}, save.data.solo)));
  // loadout
  $("scr-loadout").addEventListener("click", (e) => { 
    const c = e.target.closest(".card"), t = e.target.closest(".lotab");
    if (c) { const { kind, id } = c.dataset; emit("ui"); pickLoadout(kind, id); keepFocus('.card[data-kind="' + kind + '"][data-id="' + id + '"]'); }
    if (t) { emit("ui"); kindUp = +t.dataset.lotab; renderLoadout(); keepFocus('[data-lotab="' + kindUp + '"]'); }
  });
  // settings
  $("setTabs").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) tab(b.dataset.tab); });
  const range = (id, key, d, after) => $(id).addEventListener("input", (e) => { save.settings[key] = +e.target.value; $(id + "N").textContent = (+e.target.value).toFixed(d); if (after) after(); save.commit(); });
  range("stSens", "sens", 1); range("stAds", "adsSens", 2); range("stFov", "fov", 0); range("stCamMotion", "camMotion", 1); range("stTouchLook", "touchLook", 2);
  range("stMaster", "master", 2, audio.applyVolumes); range("stSfx", "sfx", 2, audio.applyVolumes); range("stVoice", "voice", 2, audio.applyVolumes);
  const tog = (id, key) => $(id).addEventListener("change", (e) => { save.settings[key] = e.target.checked; save.commit(); });
  // asked from the tap itself: browsers grant fullscreen and the orientation lock only to one
  $("stForceLand").addEventListener("change", (e) => { save.settings.forceLandscape = e.target.checked; save.commit(); if (e.target.checked) orient.lock(); else orient.unlock(); });
  tog("stInvert", "invertY"); tog("stFovFx", "fovFx"); tog("stPauseEdit", "pauseEditing"); tog("stSpeed", "showSpeed"); tog("stFps", "showFps"); tog("stTouchSprint", "touchAutoSprint"); tog("stTouchFloat", "touchFloat");
  $("stCross").addEventListener("input", (e) => { save.settings.crosshair = e.target.value; save.commit(); });
  const segSet = (id, key, after) => $(id).addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; save.settings[key] = b.dataset.v; save.commit(); seg($(id), b.dataset.v); if (after) after(b.dataset.v); });
  segSet("stQuality", "quality", (q) => render.setQuality(q));
  // asked from the tap itself: iOS gives motion only to a page that asked from a gesture
  $("stGyro").addEventListener("change", (e) => {
    save.settings.gyro = e.target.checked; save.commit();
    if (e.target.checked) gyro.ask().then(renderGyro);
    renderGyro();
  });
  range("stGyroX", "gyroX", 1); range("stGyroY", "gyroY", 1); range("stGyroDead", "gyroDead", 1);
  tog("stGyroInvX", "gyroInvX"); tog("stGyroInvY", "gyroInvY");
  segSet("stGyroMode", "gyroMode");
  for (const id of ["stKeyModes", "stTouchModes"]) $(id).addEventListener("click", (e) => {
    const b = e.target.closest("button"), row = b && b.closest("[data-act]");
    if (!row) return;
    save.settings[$(id).dataset.src][row.dataset.act] = b.dataset.v;
    save.commit();
    seg(row, b.dataset.v);
  });
  $("bindList").addEventListener("click", (e) => { const b = e.target.closest(".key"); if (b) rebind(b.dataset.act, +b.dataset.i); });
  click("btnResetKeys", () => { if (confirm("Put every key back the way it started?")) { save.resetBinds(); renderBinds(); } });
  click("btnEditTouch", () => { closeAll(); touch.edit(true); });
  on("touchEditDone", () => { if (S.mode === "play") pause(); else { toTitle(); show("settings"); tab("touch"); } });
  // pause
  click("btnResume", resume);
  click("btnPauseHacks", () => { closeAll(); emit("openHacks"); });
  click("btnPauseLoadout", () => show("loadout"));
  click("btnPauseSettings", () => show("settings"));
  click("btnQuit", () => {
    if (hooks.inRoom()) { emit("mpLeave"); return; }
    emit("quitMatch");
  });
  // results
  click("btnResAgain", () => emit("startSolo", S.lastSolo || Object.assign({}, save.data.solo)));
  click("btnResLeave", () => { if (hooks.inRoom()) emit("mpLeave"); else emit("quitMatch"); });
  on("matchEnd", (m) => setTimeout(() => { if (S.match === m) showResults(m); }, 1400));
}
