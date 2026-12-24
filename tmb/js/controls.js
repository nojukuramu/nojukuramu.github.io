/* controls.js — every action, what it is bound to, and where each touch button starts. Shape lifted from Hacks
 * (hacks/js/controls.js): one table for the binding screen, the input and the touch layout. The movement keys and
 * the blade's own (Mouse 1 swing, Mouse 2 hold to charge and let go to launch) are where Hacks has them. Pure. */
export const ACTIONS = [
  { id: "forward", label: "Move forward", def: ["KeyW", "ArrowUp"] }, { id: "back", label: "Move back", def: ["KeyS", "ArrowDown"] },
  { id: "left", label: "Move left", def: ["KeyA", "ArrowLeft"] }, { id: "right", label: "Move right", def: ["KeyD", "ArrowRight"] },
  { id: "jump", label: "Jump, climb, glide (hold)", def: ["Space", ""] }, { id: "crouch", label: "Crouch / slide / dive", def: ["ControlLeft", "KeyC"] },
  { id: "sprint", label: "Sprint", def: ["ShiftLeft", ""] }, { id: "autorun", label: "Auto-run", def: ["Equal", ""] },
  { id: "fire", label: "Strike / draw bow / cast staff", def: ["Mouse0", ""] }, { id: "aim", label: "Charge and launch / aim", def: ["Mouse2", ""] },
  { id: "cast", label: "Cast chosen magic", def: ["KeyR", "Mouse1"] }, { id: "hook", label: "Mana tether (hold)", def: ["KeyG", ""] },
  { id: "use", label: "Talk / take / use", def: ["KeyE", "KeyF"] }, { id: "swap", label: "Swap weapon", def: ["KeyX", ""] }, { id: "potion", label: "Drink", def: ["KeyQ", ""] },
  { id: "m1", label: "Magic 1", def: ["Digit1", ""] }, { id: "m2", label: "Magic 2", def: ["Digit2", ""] }, { id: "m3", label: "Magic 3", def: ["Digit3", ""] }, { id: "m4", label: "Magic 4", def: ["Digit4", ""] },
  { id: "m5", label: "Magic 5", def: ["Digit5", ""] }, { id: "m6", label: "Magic 6", def: ["Digit6", ""] }, { id: "next", label: "Next magic", def: ["WheelDown", ""] }, { id: "prev", label: "Previous magic", def: ["WheelUp", ""] },
  { id: "draw", label: "Draw in the air", def: ["KeyT", ""] }, { id: "lock", label: "Hold a target", def: ["KeyV", ""] },
  { id: "bag", label: "Bag and gear", def: ["KeyI", "Tab"] }, { id: "book", label: "Grimoire", def: ["KeyB", ""] }, { id: "map", label: "Map", def: ["KeyM", ""] }, { id: "journal", label: "Journal", def: ["KeyJ", ""] }
];
export const ACTION_IDS = ACTIONS.map((a) => a.id);
export function defaultBinds() { const b = {}; for (const a of ACTIONS) b[a.id] = a.def.slice(); return b; }
export function codeName(code) {
  if (!code) return "—";
  const named = { Space: "Space", ShiftLeft: "Shift", ShiftRight: "R-Shift", ControlLeft: "Ctrl", ControlRight: "R-Ctrl", AltLeft: "Alt", Mouse0: "Left click", Mouse1: "Wheel click", Mouse2: "Right click", Mouse3: "Mouse 4", Mouse4: "Mouse 5", WheelUp: "Wheel up", WheelDown: "Wheel down", Backquote: "`", Tab: "Tab", Enter: "Enter", ArrowUp: "Up", ArrowDown: "Down", ArrowLeft: "Left", ArrowRight: "Right", Equal: "=", Minus: "-" };
  return named[code] || (/^Key[A-Z]$/.test(code) ? code.slice(3) : /^Digit\d$/.test(code) ? code.slice(5) : code);
}
export const validCode = (c) => typeof c === "string" && c.length > 0 && c.length < 24 && /^[A-Za-z0-9]+$/.test(c) && c !== "Escape";

/* x, y: the centre as a fraction of the screen; s: the diameter in CSS pixels. */
export const TOUCH = [
  { id: "fire", icon: "sword", x: 0.885, y: 0.72, s: 86, look: true }, { id: "aim", icon: "launch", x: 0.79, y: 0.86, s: 62, look: true }, { id: "jump", icon: "jump", x: 0.955, y: 0.5, s: 62 },
  { id: "crouch", icon: "slide", x: 0.722, y: 0.915, s: 50 }, { id: "cast", icon: "spark", x: 0.79, y: 0.6, s: 66, look: true }, { id: "sprint", icon: "run", x: 0.27, y: 0.88, s: 48 }, { id: "hook", icon: "hook", x: 0.885, y: 0.45, s: 48, look: true },
  { id: "potion", icon: "flask", x: 0.71, y: 0.72, s: 46 }, { id: "swap", icon: "swap", x: 0.625, y: 0.65, s: 42 }, { id: "draw", icon: "ring", x: 0.7, y: 0.52, s: 46 }, { id: "lock", icon: "eye", x: 0.955, y: 0.33, s: 42 }
];
export const PORTRAIT = { fire: [0.83, 0.74], aim: [0.62, 0.86], jump: [0.9, 0.6], crouch: [0.46, 0.91], cast: [0.62, 0.7], sprint: [0.42, 0.79], hook: [0.72, 0.6], potion: [0.5, 0.68], swap: [0.9, 0.88], draw: [0.55, 0.58], lock: [0.9, 0.5] };
