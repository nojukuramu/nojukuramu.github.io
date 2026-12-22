/* save.js — the one record this game keeps, in this browser only.
 *
 * Same stance as Magic Sandbox's save.js: one localStorage key, one JSON
 * object, read once at boot and written when something worth keeping
 * changes — settings, key binds, both touch layouts, your loadout, your
 * name, and your hacks (their code included). Nothing is sent anywhere.
 *
 * Everything read back is re-checked rather than merged blindly, because
 * localStorage is editable by anyone with devtools and a bad bind or a
 * layout with a button off-screen would otherwise survive every reload. */

import { ACTION_IDS, defaultBinds, validCode, TOUCH_IDS, TOUCH_LAYOUTS, MODAL_IDS, KEY_MODES, TOUCH_MODES, validMode } from "./controls.js";
import { cleanLoadout, DEFAULT_LOADOUT } from "./weapons.js";
import { starterHacks } from "./hackdocs.js";

const KEY = "hacks:v1";
export const MAX_HACKS = 40;
export const MAX_CODE = 100000;

/* Somebody whose device asks for less motion starts with little of it. */
function calm() { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } }
export const DEFAULT_SETTINGS = {
  sens: 1.6, invertY: false, fov: 95, adsSens: 0.8,
  keyModes: KEY_MODES,       // per action: hold | toggle | mixed (sprint: or always) — controls.js MODAL
  touchModes: TOUCH_MODES,   // the same, for the touch buttons
  quality: "auto",           // auto | low | medium | high
  master: 0.8, sfx: 0.9, voice: 0.9,   // voice: the announcer
  showSpeed: true, showFps: false,
  fovFx: true,               // the view widens at speed and in a slide
  camMotion: calm() ? 0.3 : 1,   // how much running, reloads and hits move the view (camfx.js); 0 is none
  crosshair: "#ffffff",
  pauseEditing: true,        // solo play pauses while the hacks panel is open
  touchLook: 1.0,
  touchAutoSprint: true,     // the stick pushed out past its ring runs, and on up to the lock auto-runs
  touchFloat: true,          // a touch low on the left is the stick, wherever it lands
  forceLandscape: true,      // phones: lock or turn the game sideways (orient.js); desktops ignore it
  gyro: false,               // phones: aim by turning the phone (gyro.js)
  gyroMode: "always",        // always | ads: only while aiming down sights
  gyroX: 1.4, gyroY: 1.2,    // view turned per phone turned, across and up and down
  gyroInvX: false, gyroInvY: false,
  gyroDead: 1.5              // degrees a second of hand tremor ignored
};

const isNum = (v) => typeof v === "number" && isFinite(v);
const clampN = (v, a, b, d) => (isNum(v) ? Math.max(a, Math.min(b, v)) : d);

function freshTouch() { return JSON.parse(JSON.stringify(TOUCH_LAYOUTS)); }

function fresh() {
  return {
    v: 2,
    name: "",
    settings: Object.assign({}, DEFAULT_SETTINGS, { keyModes: Object.assign({}, KEY_MODES), touchModes: Object.assign({}, TOUCH_MODES) }),
    binds: defaultBinds(),
    touch: freshTouch(),
    touchHack: { landscape: {}, portrait: {} },     // where each hack button was put, by its label
    loadout: Object.assign({}, DEFAULT_LOADOUT),
    hacks: starterHacks(),
    solo: { mode: "ffa", bots: 5, diff: "normal", target: 25 },
    stats: { kills: 0, deaths: 0, topSpeed: 0 },
    lessons: []
  };
}

export function cleanHack(h, i) {
  if (!h || typeof h !== "object") return null;
  const code = typeof h.code === "string" ? h.code.slice(0, MAX_CODE) : "";
  const name = String(h.name || "Hack " + (i + 1)).replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 32) || "Hack " + (i + 1);
  const id = typeof h.id === "string" && /^[a-z0-9]{4,16}$/.test(h.id) ? h.id : newId();
  return { id, name, code, on: !!h.on };
}
export function newId() { return Math.random().toString(36).slice(2, 10).padEnd(8, "0"); }

function clean(raw) {
  const d = fresh();
  if (!raw || typeof raw !== "object") return d;
  if (typeof raw.name === "string") d.name = raw.name.replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 16);
  const s = raw.settings || {};
  const S = d.settings;
  S.sens = clampN(s.sens, 0.1, 10, S.sens);
  S.fov = clampN(s.fov, 70, 120, S.fov);
  S.adsSens = clampN(s.adsSens, 0.2, 2, S.adsSens);
  S.camMotion = clampN(s.camMotion, 0, 1.5, S.camMotion);
  S.master = clampN(s.master, 0, 1, S.master);
  S.sfx = clampN(s.sfx, 0, 1, S.sfx);
  S.voice = clampN(s.voice, 0, 1, S.voice);
  S.touchLook = clampN(s.touchLook, 0.2, 3, S.touchLook);
  S.gyroX = clampN(s.gyroX, 0.2, 5, S.gyroX);
  S.gyroY = clampN(s.gyroY, 0.2, 5, S.gyroY);
  S.gyroDead = clampN(s.gyroDead, 0, 8, S.gyroDead);
  if (s.gyroMode === "always" || s.gyroMode === "ads") S.gyroMode = s.gyroMode;
  for (const k of ["invertY", "showSpeed", "showFps", "pauseEditing", "touchAutoSprint", "touchFloat", "fovFx", "forceLandscape", "gyro", "gyroInvX", "gyroInvY"]) if (typeof s[k] === "boolean") S[k] = s[k];
  // v1 saved Force landscape off by default, so every v1 save holds a false nobody chose; v2 plays
  // phones sideways out of the box, and turns it on once for those saves. Turning it off afterwards sticks.
  if (!(raw.v >= 2)) S.forceLandscape = true;
  const km = Object.assign({}, s.keyModes && typeof s.keyModes === "object" ? s.keyModes : null);
  const tm = Object.assign({}, s.touchModes && typeof s.touchModes === "object" ? s.touchModes : null);
  // before every button had its own mode there were two settings, sprint and crouch, shared by keys and touch
  if (km.sprint === undefined && ["hold", "toggle", "auto"].includes(s.sprintMode)) km.sprint = s.sprintMode === "auto" ? "always" : s.sprintMode;
  if (tm.sprint === undefined && s.sprintMode === "auto") tm.sprint = "always";
  if (["hold", "toggle"].includes(s.crouchMode)) { if (km.crouch === undefined) km.crouch = s.crouchMode; if (tm.crouch === undefined) tm.crouch = s.crouchMode; }
  for (const id of MODAL_IDS) {
    if (validMode(id, km[id])) S.keyModes[id] = km[id];
    if (validMode(id, tm[id])) S.touchModes[id] = tm[id];
  }
  if (["auto", "low", "medium", "high"].includes(s.quality)) S.quality = s.quality;
  if (typeof s.crosshair === "string" && /^#[0-9a-f]{6}$/i.test(s.crosshair)) S.crosshair = s.crosshair;

  const b = raw.binds || {};
  for (const id of ACTION_IDS) if (Array.isArray(b[id])) d.binds[id] = [0, 1].map((i) => (validCode(b[id][i]) ? b[id][i] : ""));

  const t = raw.touch || {};
  for (const o of ["landscape", "portrait"]) {
    const src = t[o] || {};
    for (const id of TOUCH_IDS) {
      const q = src[id];
      if (!q || typeof q !== "object") continue;
      const def = d.touch[o][id];
      // a button can be moved anywhere, but never off the screen
      d.touch[o][id] = { x: clampN(q.x, 0.03, 0.97, def.x), y: clampN(q.y, 0.03, 0.97, def.y), s: clampN(q.s, 32, 220, def.s), a: clampN(q.a, 0.25, 1, 1) };
    }
  }
  // hack buttons: a few dozen at most, each under its label, never off the screen
  const th = raw.touchHack || {};
  for (const o of ["landscape", "portrait"]) {
    const src = th[o] && typeof th[o] === "object" ? th[o] : {};
    for (const label of Object.keys(src).slice(0, 32)) {
      const q = src[label];
      if (!q || typeof q !== "object" || label.length > 40) continue;
      d.touchHack[o][label] = { x: clampN(q.x, 0.03, 0.97, 0.4), y: clampN(q.y, 0.03, 0.97, 0.3), s: clampN(q.s, 32, 220, 50), a: clampN(q.a, 0.25, 1, 1) };
    }
  }
  d.loadout = cleanLoadout(raw.loadout);
  if (Array.isArray(raw.hacks)) {
    const seen = new Set();
    d.hacks = raw.hacks.slice(0, MAX_HACKS).map(cleanHack).filter((h) => h && !seen.has(h.id) && seen.add(h.id));
  }
  const so = raw.solo || {};
  if (["ffa", "tdm", "practice"].includes(so.mode)) d.solo.mode = so.mode;
  d.solo.bots = Math.round(clampN(so.bots, 0, 11, d.solo.bots));
  if (["easy", "normal", "hard", "insane"].includes(so.diff)) d.solo.diff = so.diff;
  d.solo.target = Math.round(clampN(so.target, 5, 100, d.solo.target));
  const st = raw.stats || {};
  for (const k of ["kills", "deaths", "topSpeed"]) d.stats[k] = clampN(st[k], 0, 1e9, 0);
  if (Array.isArray(raw.lessons)) d.lessons = raw.lessons.filter((x) => typeof x === "string").slice(0, 64);
  return d;
}

function load() {
  try { return clean(JSON.parse(localStorage.getItem(KEY) || "null")); } catch (e) { return fresh(); }
}

export const save = {
  data: load(),
  get settings() { return this.data.settings; },
  commit() {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); return true; } catch (e) { return false; }
  },
  resetBinds() { this.data.binds = defaultBinds(); this.commit(); },
  resetTouch(orient) { this.data.touch[orient] = freshTouch()[orient]; this.data.touchHack[orient] = {}; this.commit(); }
};

// A browser that is running out of room evicts the least-used origin first;
// asking for persistence is how a player's hacks survive that.
try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) { /* not offered */ }
