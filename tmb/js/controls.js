/* controls.js — every action, what it is bound to, and where each touch button starts. Shape lifted from Hacks
 * (hacks/js/controls.js): one table for the binding screen, the input and the touch layout. The movement keys and
 * the blade's own (Mouse 1 swing, Mouse 2 hold to charge and let go to launch) are where Hacks has them. Pure. */
export const ACTIONS = [
  { id: "forward", label: "Move forward", def: ["KeyW", "ArrowUp"] }, { id: "back", label: "Move back", def: ["KeyS", "ArrowDown"] },
  { id: "left", label: "Move left", def: ["KeyA", "ArrowLeft"] }, { id: "right", label: "Move right", def: ["KeyD", "ArrowRight"] },
  { id: "jump", label: "Jump, climb, glide (hold)", def: ["Space", ""] }, { id: "crouch", label: "Crouch / slide / dive", def: ["ControlLeft", "KeyZ"] },
  { id: "dash", label: "Dash", def: ["KeyF", "Mouse3"] }, { id: "sprint", label: "Sprint", def: ["ShiftLeft", ""] }, { id: "autorun", label: "Auto-run", def: ["Equal", ""] },
  { id: "fire", label: "Main hand: strike; hold, pull and let go to cast", def: ["Mouse0", ""] }, { id: "aim", label: "Parry (tap) / charge and launch (hold) / aim", def: ["Mouse2", ""] },
  { id: "parry", label: "Parry", def: ["KeyC", "Mouse4"] }, { id: "cast", label: "Off hand: strike, block; hold, pull and let go to cast", def: ["KeyR", "Mouse1"] }, { id: "hook", label: "Throw the tether (hold)", def: ["KeyG", ""] },
  { id: "use", label: "Talk / take / use", def: ["KeyE", ""] }, { id: "swap", label: "Swap hands", def: ["KeyX", ""] }, { id: "holster", label: "Put both hands away, or take out", def: ["KeyH", ""] }, { id: "potion", label: "Drink", def: ["KeyQ", ""] },
  { id: "gear", label: "Cast from what you wear: a wheel (hold)", def: ["Backquote", ""] },
  { id: "m1", label: "Cast from your weapon", def: ["Digit1", ""] }, { id: "m2", label: "Cast from your helm", def: ["Digit2", ""] }, { id: "m3", label: "Cast from your coat", def: ["Digit3", ""] }, { id: "m4", label: "Cast from your gloves", def: ["Digit4", ""] },
  { id: "m5", label: "Cast from your boots", def: ["Digit5", ""] }, { id: "m6", label: "Cast from your cloak", def: ["Digit6", ""] }, { id: "m7", label: "Cast from your left arm", def: ["Digit7", ""] }, { id: "m8", label: "Cast from your right arm", def: ["Digit8", ""] }, { id: "m9", label: "Cast from your heart", def: ["Digit9", ""] },
  { id: "next", label: "Next script in the wand or staff", def: ["WheelDown", ""] }, { id: "prev", label: "The one before", def: ["WheelUp", ""] },
  { id: "draw", label: "Draw in the air", def: ["KeyT", ""] }, { id: "lock", label: "Look at a target (tap) / lock the view (hold)", def: ["KeyV", ""] },
  { id: "bag", label: "Bag and gear", def: ["KeyI", "Tab"] }, { id: "book", label: "Grimoire", def: ["KeyB", ""] }, { id: "map", label: "Map", def: ["KeyM", ""] }, { id: "journal", label: "Journal", def: ["KeyJ", ""] }
];
/* The binding screen's headings, and what goes under each. */
export const GROUPS = [
  ["Movement", ["forward", "back", "left", "right", "jump", "crouch", "dash", "sprint", "autorun"]],
  ["Fighting", ["fire", "cast", "aim", "parry", "lock", "potion", "hook", "draw"]],
  ["Interaction and menus", ["use", "bag", "book", "map", "journal"]],
  ["Weapons and hands", ["swap", "holster", "next", "prev"]],
  ["Equipment shortcuts", ["m1", "m2", "m3", "m4", "m5", "m6", "m7", "m8", "m9", "gear"]]
];
/* A gamepad's buttons in the standard order, as the pad prints them, and what each does until it is told otherwise. 9 is the menu, always. */
export const PADNAME = ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "View", "Menu", "L3", "R3", "\u2191", "\u2193", "\u2190", "\u2192"];
export const defaultPad = () => ({ 0: "jump", 1: "crouch", 2: "use", 3: "cast", 4: "dash", 5: "gear", 6: "aim", 7: "fire", 8: "bag", 10: "sprint", 11: "lock", 12: "potion", 13: "hook", 14: "swap", 15: "draw" });
export const padOf = (pad, a) => { for (const i in pad) if (pad[i] === a) return +i; return null; };
export const ACTION_IDS = ACTIONS.map((a) => a.id);
export function defaultBinds() { const b = {}; for (const a of ACTIONS) b[a.id] = a.def.slice(); return b; }
export function codeName(code) {
  if (!code) return "—";
  const named = { Space: "Space", ShiftLeft: "Shift", ShiftRight: "R-Shift", ControlLeft: "Ctrl", ControlRight: "R-Ctrl", AltLeft: "Alt", Mouse0: "Left click", Mouse1: "Wheel click", Mouse2: "Right click", Mouse3: "Mouse 4", Mouse4: "Mouse 5", WheelUp: "Wheel up", WheelDown: "Wheel down", Backquote: "`", Tab: "Tab", Enter: "Enter", ArrowUp: "Up", ArrowDown: "Down", ArrowLeft: "Left", ArrowRight: "Right", Equal: "=", Minus: "-" };
  return named[code] || (/^Key[A-Z]$/.test(code) ? code.slice(3) : /^Digit\d$/.test(code) ? code.slice(5) : code);
}
export const validCode = (c) => typeof c === "string" && c.length > 0 && c.length < 24 && /^[A-Za-z0-9]+$/.test(c) && c !== "Escape";

/* x, y: the centre as a fraction of the screen; s: the diameter in CSS pixels, on a phone 412 high (a smaller one gets smaller buttons).
 * Kept in the corner the thumb turns in, so that the middle and the top are left for the world: a phone is not a small monitor. */
export const TOUCH = [
  { id: "fire", icon: "sword", x: 0.912, y: 0.8, s: 76, look: true }, { id: "aim", icon: "launch", x: 0.816, y: 0.895, s: 54, look: true }, { id: "jump", icon: "jump", x: 0.945, y: 0.555, s: 56 },
  { id: "crouch", icon: "slide", x: 0.737, y: 0.918, s: 44 }, { id: "dash", icon: "dash", x: 0.878, y: 0.375, s: 44 }, { id: "cast", icon: "spark", x: 0.816, y: 0.695, s: 60, look: true }, { id: "sprint", icon: "run", x: 0.268, y: 0.905, s: 42 }, { id: "hook", icon: "hook", x: 0.862, y: 0.515, s: 42, look: true },
  { id: "potion", icon: "flask", x: 0.737, y: 0.775, s: 40 }, { id: "swap", icon: "swap", x: 0.683, y: 0.845, s: 36 }, { id: "draw", icon: "ring", x: 0.755, y: 0.6, s: 40 }, { id: "lock", icon: "eye", x: 0.962, y: 0.375, s: 36 }
];
/* The layout before this one, for tablets and for whoever liked it. */
const ROOMY = { dash: [0.8, 0.33, 50], fire: [0.885, 0.72, 86], aim: [0.79, 0.86, 62], jump: [0.955, 0.5, 62], crouch: [0.722, 0.915, 50], cast: [0.79, 0.6, 66], sprint: [0.27, 0.88, 48], hook: [0.885, 0.45, 48], potion: [0.71, 0.72, 46], swap: [0.625, 0.65, 42], draw: [0.7, 0.52, 46], lock: [0.955, 0.33, 42], use: [0.562, 0.68, 60] };
export const PORTRAIT = { dash: [0.74, 0.49], fire: [0.83, 0.74], aim: [0.655, 0.905], jump: [0.9, 0.6], crouch: [0.46, 0.91], cast: [0.62, 0.7], sprint: [0.42, 0.79], hook: [0.72, 0.6], potion: [0.44, 0.68], swap: [0.9, 0.88], draw: [0.55, 0.58], lock: [0.9, 0.5], use: [0.575, 0.805] };
/* What can be chosen whole. lefty: the stick on the right and everything else on the left. */
export const LAYOUTS = [
  ["small", "Finger Thumb", "Move with your left thumb. Aim and attack with your right."],
  ["claw3", "3 Finger Claw", "Use your left index finger for the main hand. Keep your right thumb free to aim."],
  ["claw4", "4 Finger Claw", "Use your left index finger for the main hand and your right index finger for the off hand."],
  ["roomy", "Large"], ["lefty", "Left-handed"]
];
/** Where a button starts: { x, y, s }. */
export function startOf(b, lay, tall) {
  if (lay === "claw3" || lay === "claw4") {
    if (b.id === "fire" || (lay === "claw4" && b.id === "cast")) {
      const edge = tall ? 0.115 : 0.07;
      return { x: b.id === "fire" ? edge : 1 - edge, y: tall ? 0.34 : 0.125, s: 60 };
    }
    if (b.id === "aim") return { x: tall ? 0.83 : 0.912, y: tall ? 0.74 : 0.8, s: 58 };
  }
  let p = tall ? [...(PORTRAIT[b.id] || [b.x, b.y]), b.s * 1.04] : lay === "roomy" ? ROOMY[b.id] : [b.x, b.y, b.s]; if (lay === "roomy" && tall) p = [p[0], p[1], ROOMY[b.id][2] * 0.88]; return { x: lay === "lefty" ? 1 - p[0] : p[0], y: p[1], s: p[2] }; }
/* The pieces of the hud that can be moved, sized or put away on a phone: [selector, name]; css/size.css says where each grows from. */
export const PIECES = [["#vit", "Life and mana"], ["#task", "Task"], ["#compassBox", "Compass"], ["#disc", "Minimap"], ["#magic", "Hands and equipment"], ["#pip", "Pip"], ["#coach", "What to press"], ["#toasts", "What you picked up"], ["#touch .tTop", "Menus"], ["#touch .tStick", "Stick"]];
