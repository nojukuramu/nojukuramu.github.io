/* save.js — everything this device remembers: settings once, and up to three journeys. Shape from Hacks' save.js:
 * one record, every field checked on the way in, so an old or a broken save can never stop the game opening. */
import { defaultBinds, defaultPad, validCode, ACTION_IDS } from "./controls.js";
const KEY = "tmb:settings", SLOT = "tmb:journey:";
export const AUDIO_DEFAULTS = { master: 0.8, music: 0.7, ambience: 0.8, sfx: 0.85, voice: 0.85, ui: 0.7 };
const DEF = () => ({ preset: null, gfx: {}, sens: 1, invertY: false, fov: 55, dist: 1, shake: 1, target: "near", strikeLocks: false, ...AUDIO_DEFAULTS, binds: defaultBinds(), pad: defaultPad(), forceLandscape: true, fillScreen: true, askFull: true, lay: "small", hudSize: 1, touchSens: 1, touch: {}, touchLayouts: {}, autoSprint: false, showFps: false, seals: true, ragdoll: true, bigText: false, name: "" });
export const save = { settings: DEF(), slot: 0 };
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }, del(k) { try { localStorage.removeItem(k); } catch (e) { /* private window */ } } };
export function loadSettings() {
  const raw = store.get(KEY), s = DEF(); if (!raw || typeof raw !== "object") return s;
  for (const k in s) if (k !== "pad" && typeof raw[k] === typeof s[k] && raw[k] !== null && !Array.isArray(raw[k])) s[k] = typeof s[k] === "object" ? Object.assign(s[k], raw[k]) : raw[k];
  if (typeof raw.preset === "number") s.preset = raw.preset;
  for (const a in s.binds) if (!ACTION_IDS.includes(a) || !Array.isArray(s.binds[a])) delete s.binds[a]; else s.binds[a] = s.binds[a].slice(0, 2).map((c) => (validCode(c) ? c : ""));
  if (raw.pad && typeof raw.pad === "object") { s.pad = {}; for (let i = 0; i < 16; i++) if (i !== 9 && ACTION_IDS.includes(raw.pad[i])) s.pad[i] = raw.pad[i]; /* the belt went, and the button that went along it has what you wear instead */ if (s.pad[5] === "next" && !Object.values(s.pad).includes("gear")) s.pad[5] = "gear"; }
  // Dash came later and sits where Use had its second key, and where a pad had Previous (Next goes all the way round)
  const old = raw.binds; if (old && !old.parry) { if (s.binds.crouch && s.binds.crouch[1] === "KeyC") s.binds.crouch[1] = Object.values(s.binds).flat().includes("KeyZ") ? "" : "KeyZ"; for (const a in s.binds) if (a !== "parry") for (const c of s.binds[a]) { const i = s.binds.parry.indexOf(c); if (c && i >= 0) s.binds.parry[i] = ""; } }
  if (old && !old.dash) { if (s.binds.use && s.binds.use[1] === "KeyF") s.binds.use[1] = ""; for (const a in s.binds) if (a !== "dash") for (const c of s.binds[a]) { const i = s.binds.dash.indexOf(c); if (c && i >= 0) s.binds.dash[i] = ""; } } if (raw.pad && s.pad[4] === "prev" && !Object.values(s.pad).includes("dash")) s.pad[4] = "dash";
  s.binds = Object.assign(defaultBinds(), s.binds); save.settings = s; return s;
}
let t = 0;
export function saveSettings() { clearTimeout(t); t = setTimeout(() => store.set(KEY, save.settings), 200); }
export const readSlot = (i) => { const d = store.get(SLOT + i); return d && typeof d === "object" && d.v ? d : null; };
export const writeSlot = (i, d) => store.set(SLOT + i, d);
export const clearSlot = (i) => store.del(SLOT + i);
loadSettings();
