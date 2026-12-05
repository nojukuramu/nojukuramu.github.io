/* save.js — one save, in this browser's localStorage.
 *
 * The shape is Ballzooka's save.js (ballzooka/js/save.js): defaults, a deep
 * merge over whatever was stored (so a field added in a later version
 * simply appears), and a wipe. What differs: Ballzooka never saves a run,
 * because a level is two minutes long. Here the run IS the game — an idle
 * fall goes on for days — so the run's snapshot is saved every few
 * seconds and whenever the page is hidden, along with when it was saved,
 * which is what the earnings while away are paid from. */

const KEY = "idle-falling-save-v1";

function defaults() {
  return {
    v: 1,
    run: null,
    seen: 0,
    cores: {}, coreBank: 0, lifetimeCores: 0, rebirths: 0,
    best: 0, skin: "ember",
    stats: { kills: 0, bosses: 0, time: 0, gold: 0 },
    set: { quality: "auto", fps: false, shake: true, numbers: true, sfx: 0.8, music: 0.5, haptics: true, autocast: true, autopick: false },
    seenHelp: false
  };
}

export const S = defaults();

function merge(into, from) {
  for (const k of Object.keys(from)) {
    if (from[k] && typeof from[k] === "object" && !Array.isArray(from[k]) && into[k] && typeof into[k] === "object" && !Array.isArray(into[k])) merge(into[k], from[k]);
    else into[k] = from[k];
  }
}

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return false;
    const o = JSON.parse(raw);
    if (!o || typeof o !== "object" || o.v !== 1) return false;
    merge(S, o);
    return true;
  } catch (e) { return false; }
}
export function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); return true; } catch (e) { return false; } }
export function wipe() {
  try { localStorage.removeItem(KEY); } catch (e) { /* nothing to wipe */ }
  const d = defaults();
  for (const k of Object.keys(S)) delete S[k];
  Object.assign(S, d);
}
