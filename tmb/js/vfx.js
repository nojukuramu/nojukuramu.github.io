/* vfx.js — what a substance looks like when it is let go: worked out, not looked up.
 *
 * It began as twelve effects with names, and a list of ifs to choose one: a storm was a lightning strike, and lava was a fireball. MAGIC.md says there is no such list. So here is only what each *fact* about a substance (substance.js)
 * does to the air and the ground, and anything there is a word for, and anything there is not, is as much of each as it has:
 *   heat      glows by its temperature, dull red to white, and leaves its own smoke        charge   jumps, and is gone before you have seen it
 *   wet       is thrown, falls, and breaks where it lands     frozen   breaks to points; the cold off it sinks       boiled, fog   goes up; hangs
 *   rigid     falls like stones, and raises dust              molten   the same, glowing in its cracks until it cools
 *   push      is not seen: what it moves is                   pull, gravity   everything near goes to the middle     lift   the dust goes up and does not come down
 *   mend      rises, thin and warm                            growth   leaves          wither, blight   flakes, going grey      null   it all simply stops
 * How fast it flies is how light it is (law 2: a throw buys energy, and stone leaves slower than fire). Rain, and water, get at what is hot.
 *
 * No circle is ever drawn with these. A circle is a sentence and magicfx.js draws it from the page. */
import * as P from "./particles.js"; import { S } from "./state.js"; import { Q } from "./gfx.js"; import { clamp, smooth } from "./util.js"; import { height } from "./world/terrain.js"; import * as THREE from "three";
const C = new THREE.Color(), rgb = (c, k) => { C.set(c); const o = [C.r, C.g, C.b]; if (k != null) { const l = (o[0] + o[1] + o[2]) / 3; for (let i = 0; i < 3; i++) o[i] = l + (o[i] - l) * k; } return o; }; // k: how much of its colour it keeps. The names on the map are painted bright; a cloud of the stuff is not

/* ---------------- what things are made of when they fly ---------------- */
const puffy = { shape: "smoke", erosion: [[0, 0.12], [0.5, 0.42], [1, 1]], blend: 0, lit: 1, core: 0, soft: 0.6, distort: 0.22 };
const L = {
  // heat
  flame: { shape: "flame", life: [0.3, 0.62], zone: { in: "ball", r: 0.3 }, speed: [0.5, 2.4], up: [0.6, 1.8], gravity: -3.2, drag: 2.2, wind: 0.5, curl: 3.4, rot: [-0.35, 0.35], spin: [-0.7, 0.7], size: [0.32, 0.66], grow: [[0, 0.4], [0.3, 1], [1, 0.7]], color: [[0, [1, 1, 1]], [0.25, [0.95, 0.6, 0.5]], [0.55, [0.55, 0.16, 0.12]], [1, [0.08, 0.03, 0.03]]], emissive: [[0, 1.7], [0.25, 0.35], [1, 0]], alpha: [[0, 0], [0.12, 0.8], [0.6, 0.6], [1, 0]], erosion: [[0, 0.4], [0.5, 0.62], [1, 1]], blend: [[0, 0.45], [0.4, 0.2], [1, 0]], distort: 0.8, core: 0.35, soft: 0.3 },
  soot: Object.assign({}, puffy, { at: 0.05, life: [1.1, 2.1], zone: { in: "ball", r: 0.35 }, speed: [0.6, 2.2], up: [0.5, 1.5], gravity: -1.1, drag: 1.9, wind: 0.9, curl: 1.6, spin: [-0.5, 0.5], size: [0.5, 0.95], grow: [[0, 0.4], [0.3, 1.1], [1, 2.3]], color: [[0, 0x4a3026], [0.2, 0x2c2624], [1, 0x4a4848]], emissive: [[0, 0.5], [0.15, 0]], alpha: [[0, 0], [0.12, 0.62], [0.5, 0.4], [1, 0]] }),
  ember: { shape: "spark", mode: "stretched", life: [0.6, 1.8], zone: { in: "half", r: 0.3 }, speed: [2.5, 9], up: [0.5, 3], gravity: 1.6, drag: 1.6, wind: 0.8, curl: 8, curlFreq: 1.3, stretch: 0.26, size: [0.017, 0.042], grow: [[0, 1], [0.8, 0.8], [1, 0]], color: [[0, 0xffe0b0], [0.3, 0xff9a3a], [1, 0xa82808]], emissive: [[0, 2.4], [1, 0.5]], alpha: [[0, 1], [0.7, 0.9], [1, 0]], blend: 1, soft: 0.05 },
  glare: { shape: "soft", life: 0.16, few: true, speed: 0, zone: null, size: 1.5, grow: [[0, 0.6], [0.2, 1], [1, 0.8]], emissive: [[0, 1], [1, 0]], alpha: [[0, 0.75], [0.3, 0.4], [1, 0]], blend: 1, core: 0.4, soft: 0.5 },
  slag: { mesh: true, life: [1.3, 2.4], zone: { in: "half", r: 0.3 }, speed: [2, 5.5], up: [1.5, 4], gravity: 17, drag: 0.15, spin: 9, size: [0.06, 0.2], color: [[0, 0x5a2a18], [1, 0x1c1614]], emissive: [[0, 1.6], [0.5, 0.7], [1, 0]], alpha: [[0, 1], [0.85, 1], [1, 0]], grow: [[0, 1], [0.85, 1], [1, 0.2]], bounce: 0.18 },
  // water
  drop: { shape: "drop", mode: "stretched", life: [0.6, 1.3], zone: { in: "cone", angle: 50, r: 0.3 }, speed: [2, 6.4], scatter: 0.5, gravity: 13, drag: 0.35, stretch: 0.2, size: [0.028, 0.095], color: [[0, 0xe6f0f2], [1, 0xa4bec8]], alpha: [[0, 0.75], [0.8, 0.6], [1, 0]], blend: 0.15, lit: 0.9, core: 0.5, soft: 0.05, bounce: 0 },
  spray: Object.assign({}, puffy, { life: [0.45, 0.95], zone: { in: "half", r: 0.4 }, speed: [1.2, 3.6], up: [0.6, 2], gravity: 5, drag: 1.8, wind: 0.5, size: [0.3, 0.6], grow: [[0, 0.4], [0.3, 1], [1, 1.7]], color: [[0, 0xe2ecee], [1, 0xb4c6cc]], alpha: [[0, 0], [0.1, 0.42], [0.5, 0.2], [1, 0]] }),
  ripple: { shape: "wave", mode: "oriented", few: true, life: [0.9, 1.3], speed: 0, normal: [0, 1, 0], size: 1.2, grow: [[0, 0.15], [0.4, 0.8], [1, 1.5]], color: 0xc8dade, alpha: [[0, 0.5], [0.4, 0.28], [1, 0]], erosion: [[0, 0.1], [1, 0.8]], blend: 0.3, lit: 0.5, core: 0 },
  // cold
  splinter: { mesh: true, clear: 1, life: [1.2, 2.3], zone: { in: "cone", angle: 62, r: 0.35 }, speed: [2.4, 7.4], gravity: 13, drag: 0.4, spin: 7, size: [0.04, 0.15], long: 3.8, color: [[0, 0xa8d2e2], [1, 0x86b4c8]], alpha: [[0, 1], [0.8, 0.9], [1, 0]], grow: [[0, 0.6], [0.05, 1], [0.85, 1], [1, 0.3]], bounce: 0.28, lands: null },
  rime: { shape: "grit", life: [0.8, 1.9], zone: { in: "ball", r: 0.6 }, speed: [0.6, 3], gravity: 1.1, drag: 2, wind: 0.6, curl: 1.6, spin: [-3, 3], size: [0.008, 0.024], color: 0xe4f2f6, emissive: [[0, 1.4], [0.3, 0.1], [0.55, 1.6], [0.62, 0.1], [1, 0.5]], alpha: [[0, 0], [0.1, 0.95], [0.8, 0.7], [1, 0]], blend: 0.35, lit: 0.5, soft: 0.05 },
  chill: Object.assign({}, puffy, { at: 0.03, life: [1.3, 2.6], zone: { in: "ring", r: 0.6, inner: 0.15 }, speed: [0.9, 2.6], gravity: 0.9, drag: 2.1, wind: 0.5, curl: 0.8, spin: [-0.3, 0.3], size: [0.5, 0.95], grow: [[0, 0.4], [0.3, 1.1], [1, 2.1]], color: [[0, 0xdbe7ea], [1, 0xaec2ca]], alpha: [[0, 0], [0.12, 0.36], [0.6, 0.2], [1, 0]] }),
  // what hangs and what goes up
  steam: Object.assign({}, puffy, { life: [0.9, 1.9], zone: { in: "ball", r: 0.4 }, speed: [0.8, 2.4], up: [0.8, 2], gravity: -1.6, drag: 1.7, wind: 1, curl: 1.7, spin: [-0.5, 0.5], size: [0.45, 0.9], grow: [[0, 0.4], [0.3, 1.1], [1, 2.5]], color: [[0, 0xf0f2f2], [1, 0xc6ced0]], alpha: [[0, 0], [0.12, 0.45], [0.5, 0.25], [1, 0]] }),
  haze: Object.assign({}, puffy, { life: [1.6, 3], zone: { in: "ball", r: 0.7 }, speed: [0.3, 1.3], gravity: 0, drag: 1.6, wind: 1, curl: 0.7, spin: [-0.25, 0.25], size: [0.7, 1.3], grow: [[0, 0.6], [1, 1.8]], color: 0xd0d8da, alpha: [[0, 0], [0.2, 0.3], [0.6, 0.2], [1, 0]] }),
  // stone
  rock: { mesh: true, life: [1.5, 2.8], zone: { in: "half", r: 0.4 }, speed: [1.6, 5], up: [1.6, 4.4], gravity: 18, drag: 0.08, spin: 8, size: [0.06, 0.26], color: 0xffffff, alpha: [[0, 1], [0.88, 1], [1, 0]], grow: [[0, 1], [0.88, 1], [1, 0.3]], bounce: 0.2, lands: null },
  grit: { shape: "grit", life: [0.7, 1.4], zone: { in: "half", r: 0.35 }, speed: [2, 7], up: [0.6, 2.4], gravity: 15, drag: 0.7, spin: [-9, 9], size: [0.012, 0.038], alpha: [[0, 1], [0.8, 0.9], [1, 0]], blend: 0, lit: 1, core: 0, soft: 0.03, bounce: 0.2 },
  dust: Object.assign({}, puffy, { shape: "dust", life: [1.2, 2.5], zone: { in: "ring", r: 0.6, inner: 0.1 }, speed: [1.2, 3.6], up: [0.2, 0.9], gravity: -0.12, drag: 2.3, wind: 0.7, curl: 1.1, spin: [-0.4, 0.4], size: [0.45, 0.9], grow: [[0, 0.4], [0.25, 1.1], [1, 2.2]], alpha: [[0, 0], [0.1, 0.5], [0.5, 0.3], [1, 0]] }),
  // what jumps
  arc: { shape: "arc", mode: "vertical", rate: 1, secs: 0.42, life: [0.05, 0.12], zone: { in: "ball", r: 0.7 }, speed: 0, size: [0.28, 0.8], stretch: 2, rot: [0, 0], color: [[0, 0xe8e6ff], [1, 0x8f8cf0]], emissive: [[0, 2.6], [1, 0.4]], alpha: [[0, 1], [0.4, 0.7], [1, 0]], erosion: [[0, 0], [1, 0.6]], blend: 1, core: 1, soft: 0.05 },
  jump: { shape: "spark", mode: "stretched", rate: 1, secs: 0.35, life: [0.14, 0.42], zone: { in: "ball", r: 0.2 }, speed: [5, 16], scatter: 1.5, gravity: 7, drag: 2.6, curl: 34, curlFreq: 2.6, stretch: 0.3, size: [0.011, 0.026], color: [[0, 0xf2f0ff], [1, 0x7a72e0]], emissive: [[0, 3], [1, 0.5]], alpha: [[0, 1], [1, 0]], blend: 1, soft: 0.05 },
  // air: only what it carries is seen
  streak: { shape: "spark", mode: "stretched", life: [0.16, 0.36], zone: { in: "ball", r: 0.35 }, speed: [8, 18], drag: 3.4, stretch: 0.55, size: [0.024, 0.055], color: 0xe6eeee, alpha: [[0, 0], [0.2, 0.45], [1, 0]], blend: 0.5, soft: 0.1 },
  front: { shape: "wave", mode: "oriented", few: true, life: 0.34, speed: 0, size: 1.6, grow: [[0, 0.15], [0.3, 0.8], [1, 1.35]], alpha: [[0, 0.4], [0.35, 0.2], [1, 0]], erosion: [[0, 0.15], [1, 0.95]], blend: 0.35, lit: 0.4, core: 0 },
  // absence
  inward: { shape: "spark", mode: "stretched", life: [0.4, 0.9], zone: { in: "ball", r: 2.4, shell: true }, speed: 0.1, drag: 0.3, draw: 19, swirl: 10, gone: 0.25, stretch: 0.5, size: [0.012, 0.03], color: [[0, 0x8078a8], [1, 0xd8d0ff]], emissive: [[0, 0], [1, 1.6]], alpha: [[0, 0], [0.4, 0.6], [1, 0.95]], blend: 0.6, soft: 0.05 },
  hollow: Object.assign({}, puffy, { life: [0.6, 1.3], zone: { in: "ball", r: 0.9 }, speed: 0.1, drag: 0.8, draw: 5, swirl: 5, gone: 0.05, spin: [-1.2, 1.2], size: [0.45, 0.95], grow: [[0, 1.1], [1, 0.3]], color: 0x0a0810, alpha: [[0, 0], [0.25, 0.85], [0.8, 0.7], [1, 0]], lit: 0.06, soft: 0.3 }),
  float: { mesh: true, life: [1.6, 3], zone: { in: "ring", r: 0.9, inner: 0.2, along: true }, speed: [0.8, 2.6], gravity: -1.4, drag: 0.7, spin: 2, size: [0.04, 0.16], color: 0x8a8278, alpha: [[0, 0], [0.1, 1], [0.8, 1], [1, 0]], bounce: 0.1 },
  // order, and its undoing
  rise: { shape: "spark", mode: "stretched", life: [0.8, 1.9], zone: { in: "column", r: 0.9, h: 1.2 }, speed: [0.6, 2.8], gravity: -1.2, drag: 0.9, curl: 1.4, stretch: 0.6, size: [0.018, 0.042], color: [[0, 0xfff6e0], [1, 0xe8cf98]], emissive: [[0, 1.5], [1, 0.4]], alpha: [[0, 0], [0.15, 0.9], [0.7, 0.6], [1, 0]], blend: 1, soft: 0.05 },
  leaf: { shape: "leaf", life: [1.5, 3], zone: { in: "ring", r: 0.8, inner: 0.1 }, speed: [0.8, 2.6], up: [1, 2.6], gravity: 1.7, drag: 1.7, wind: 1, curl: 3.4, spin: [-3, 3], size: [0.06, 0.13], color: [[0, 0x7f9a52], [1, 0x4a5c34]], alpha: [[0, 0], [0.06, 1], [0.85, 1], [1, 0]], blend: 0, lit: 1, core: 0, erosion: 0, soft: 0.05 },
  flake: { shape: "ash", life: [1.3, 3], zone: { in: "ball", r: 0.6 }, speed: [0.5, 2.2], up: [0.2, 1.2], gravity: 0.5, drag: 1.7, wind: 1, curl: 2.6, spin: [-2.4, 2.4], size: [0.016, 0.05], color: [[0, 0x4a4648], [1, 0x2c2a2c]], alpha: [[0, 0], [0.1, 0.95], [0.7, 0.8], [1, 0]], erosion: [[0, 0], [0.6, 0.2], [1, 0.9]], blend: 0, lit: 0.8, core: 0, soft: 0.05 },
  still: { shape: "ash", life: [0.9, 1.7], zone: { in: "ball", r: 1 }, speed: [0.2, 1.2], drag: 7, size: [0.016, 0.055], color: [[0, 0xe8eaee], [1, 0x8a8f9a]], alpha: [[0, 0], [0.08, 0.9], [0.6, 0.7], [1, 0]], erosion: [[0, 0], [0.5, 0.1], [1, 1]], blend: 0.2, lit: 0.6, core: 0, soft: 0.05 },
  thread: { shape: "thread", life: [0.4, 0.9], zone: { in: "ball", r: 0.5 }, speed: [0.6, 2.4], drag: 1.6, curl: 3, spin: [-1.4, 1.4], size: [0.18, 0.46], alpha: [[0, 0], [0.2, 0.6], [1, 0]], erosion: [[0, 0.05], [1, 0.8]], blend: 0.8, core: 0.5, soft: 0.1 },
  // the first instant of anything that has light in it: a handful of long strokes, thrown out and gone
  lash: { shape: "spark", mode: "stretched", life: [0.1, 0.26], zone: { in: "ball", r: 0.25 }, speed: [9, 24], drag: 4.5, stretch: 0.6, size: [0.03, 0.075], emissive: [[0, 2.2], [1, 0.2]], alpha: [[0, 0.95], [0.5, 0.6], [1, 0]], blend: 1, soft: 0.05 },
  // steel
  spit: { shape: "spark", mode: "stretched", life: [0.22, 0.75], zone: { in: "cone", angle: 38, r: 0.03 }, speed: [4, 15], scatter: 0.6, gravity: 13, drag: 1.6, stretch: 0.3, size: [0.012, 0.032], color: [[0, 0xfff0d0], [0.35, 0xffb050], [1, 0xb03808]], emissive: [[0, 3], [0.6, 1.2], [1, 0.3]], alpha: [[0, 1], [0.7, 0.9], [1, 0]], blend: 1, soft: 0.03, bounce: 0.4 },
  edge: { shape: "cut", few: true, turned: true, life: 0.13, speed: 0, size: 0.8, grow: [[0, 0.5], [0.25, 1], [1, 1.08]], color: 0xeef2f4, emissive: [[0, 0.8], [1, 0]], alpha: [[0, 0.9], [0.35, 0.6], [1, 0]], erosion: [[0, 0], [1, 0.8]], blend: 0.8, core: 0.6, soft: 0.02 },
  glint: { shape: "glint", few: true, life: 0.12, speed: 0, rot: [-0.12, 0.12], size: 0.7, grow: [[0, 0.5], [0.2, 1], [1, 0.4]], color: 0xfff2dc, emissive: [[0, 1.8], [1, 0]], alpha: [[0, 0.9], [1, 0]], blend: 1, core: 0.8, soft: 0.02 },
  fleck: { shape: "grit", life: [0.3, 0.7], zone: { in: "cone", angle: 46, r: 0.05 }, speed: [1.6, 5], gravity: 11, drag: 1.2, spin: [-8, 8], size: [0.012, 0.03], alpha: [[0, 0.9], [0.8, 0.7], [1, 0]], blend: 0, lit: 0.9, core: 0, soft: 0.03 }
};
L.rock.lands = { shape: "dust", count: [1, 2], life: [0.6, 1.1], speed: [0.3, 0.9], gravity: -0.1, drag: 2.4, wind: 0.5, size: [0.16, 0.32], grow: [[0, 0.5], [1, 2]], alpha: [[0, 0], [0.1, 0.34], [1, 0]], erosion: [[0, 0.1], [1, 1]], blend: 0, lit: 1, core: 0 };
L.splinter.lands = { shape: "smoke", count: 1, life: [0.4, 0.8], speed: [0.2, 0.6], gravity: 0.3, drag: 2.4, size: [0.1, 0.22], grow: [[0, 0.5], [1, 2]], color: 0xdbe7ea, own: true, alpha: [[0, 0], [0.1, 0.26], [1, 0]], erosion: [[0, 0.1], [1, 1]], blend: 0, lit: 1, core: 0 };
for (const k in L) if (!L[k].rate) L[k].burst = 1; // how many is said where it is used: a look is one row of the table, however much of it there is
const some = (list, k, n, tint, x) => { if (n > 0.4) list.push([L[k], n, tint, x]); };

/** What colour that heat is. Smiths go by it. */
export const heatOf = (T) => { const t = clamp((T - 450) / 1100, 0, 1); return [1, 0.08 + 0.36 * smooth(0, 1.05, t), 0.012 + 0.3 * smooth(0.6, 1.25, t)]; };
/** Everything a substance does when it is let go, as [look, how many, what colour, where from]. k: how much of it there is. */
export function facts(s, k, wetAir) {
  const o = [], own = rgb(s.a, 0.55), dirt = rgb(s.b, 0.75), hot = s.heat * (s.boiled ? 0.25 : 1), fire = s.molten ? hot * 0.35 : hot, black = s.blackfire > 0.25, air = clamp(1 - s.dens * 0.5, 0.2, 1);
  if (s.glow > 0.15 || s.pull > 0.3) some(o, "lash", (7 + 16 * Math.min(1, s.glow + s.pull * 0.5)) * k, black ? [0.55, 0.2, 0.8] : hot > 0.1 ? heatOf(s.T + 250) : s.charge > 0.2 ? [0.62, 0.6, 1] : own);
  if (hot > 0.04) { const h = black ? [0.24, 0.05, 0.42] : heatOf(s.T); if (!s.boiled) some(o, "flame", 34 * fire * k * (1 - 0.6 * wetAir), h); some(o, "ember", 70 * hot * k, h); some(o, "soot", 14 * Math.min(0.7, hot) * k * (1 - 0.5 * s.mend), black ? [0.3, 0.2, 0.4] : null); some(o, "glare", 1, h); if (wetAir > 0.1) some(o, "steam", 10 * hot * wetAir * k); }
  if (s.molten) some(o, "slag", 16 * k * s.dens * 0.6, null);
  if (s.frozen || s.cold > 0.2) { const c = Math.max(s.cold, s.frozen ? 0.6 : 0); some(o, "splinter", (s.frozen ? 24 : 7) * k, null); some(o, "rime", 38 * c * k, null); some(o, "chill", 10 * c * k, null); }
  if (s.wet > 0.05) { some(o, "drop", 90 * s.wet * k * (1 - s.mud * 0.5), s.mud > 0.3 ? dirt : null); some(o, "spray", 9 * s.wet * k, s.mud > 0.3 ? dirt : null); }
  if (s.steam + s.fog > 0.1) { some(o, "steam", 14 * s.steam * k, null); some(o, "haze", 9 * s.fog * k, null); } if (s.dust > 0.2) some(o, "dust", 14 * s.dust * k, dirt);
  if (s.rigid > 0.12 && !s.frozen && !s.molten && !s.bare) { const glass = s.crystal > 0.3; some(o, glass ? "splinter" : "rock", 22 * s.rigid * k, glass ? own : dirt); some(o, "grit", 30 * s.rigid * k, dirt); some(o, "dust", 10 * s.rigid * k, rgb(s.a, 0.6)); }
  if (s.charge > 0.05) { some(o, "arc", 46 * s.charge * k, null); some(o, "jump", 260 * s.charge * k, null); some(o, "glare", 1, [0.6, 0.6, 1]); }
  if (s.push > 0.1) { some(o, "streak", 54 * s.push * k, null); some(o, "dust", 5 * s.push * k, [0.6, 0.56, 0.48], "ground"); }
  if (s.pull > 0.15) { some(o, "inward", 60 * s.pull * k, null); some(o, "hollow", 14 * s.pull * k, null); } if (s.repel > 0.2) { some(o, "streak", 30 * s.repel * k, own); some(o, "rise", 16 * s.repel * k, own); }
  if (s.lift > 0.2) { some(o, "float", 26 * s.lift * k, null, "ground"); some(o, "dust", 4 * s.lift * k, [0.6, 0.56, 0.5], "ground"); }
  if (s.mend > 0.15) some(o, "rise", 44 * s.mend * k, null); if (s.growth > 0.2) some(o, "leaf", 22 * s.growth * k, null);
  if (s.wither + s.blight > 0.15) { some(o, "flake", 34 * (s.wither + s.blight) * k, null); some(o, "haze", 4 * s.blight * k, rgb(0x6a7040)); } if (s.nul > 0.2) some(o, "still", 50 * s.nul * k, null); if (s.bare) { some(o, "thread", 10 * k, own); some(o, "rise", 18 * k, own); }
  return { list: o, swift: air };
}
/* Several tints and one place: an effect for each tint. The looks are shared, so it is only a little more book-keeping. */
function lay(list, x, y, z, o) { for (const [d, n, tint, from] of list) { const g = from === "ground" ? height(x, z) + 0.05 : y; if (from === "ground" && y - g > 2.5) continue; P.play([d], Object.assign({ x, y: g, z, tint, n: d.few ? 1 : n }, o)); } }
/** Let go all at once: at (x, y, z), as wide as r, q of it. o: { n: how much of the look, up, floor } */
export function matter(s, x, y, z, r, q, o) { if (!s) return; o = o || {}; const g = height(x, z), under = y < -0.3 && g < y, rain = under ? 1 : clamp(S.weather && S.weather.rain || 0, 0, 1) * 0.6, k = (o.n == null ? 1 : o.n) * clamp(0.45 + (q || 10) / 34, 0.45, 1.9), f = facts(s, k, rain), scale = clamp((r || 1.2) * 0.8, 0.4, 3); lay(f.list, x, y, z, { scale, floor: o.floor }); if (y - g < r * 1.2 + 0.4 && !under && (s.rigid > 0.2 || s.push > 0.3 || s.heat > 0.2 || s.wet > 0.3)) P.play([L.front], { x, y: Math.max(g, 0) + 0.12, z, scale: scale * 1.3, tint: s.wet > 0.4 ? rgb(0xc4d4d8) : rgb(s.rigid > 0.2 ? s.b : 0xb4a890, 0.6) }); }
/** A stream of it, for as long as this is asked: a breath, a jet. (dx, dy, dz) at sp metres a second, over dt. */
export function jet(s, x, y, z, dx, dy, dz, sp, wide, dt, k) {
  const w = P.worth(x + dx * 5, y + dy * 5, z + dz * 5) * Math.min(1.2, Q.motes || 1), h = s.blackfire > 0.25 ? [0.24, 0.05, 0.42] : heatOf(Math.max(s.T, 500)), put = (d, n, tint, slow, grow) => { for (let c = n * w * dt; c > 0; c--) if (c >= 1 || Math.random() < c) { const v = sp * slow * (0.75 + Math.random() * 0.45), a = (Math.random() - 0.5) * wide, b = (Math.random() - 0.5) * wide, e = (Math.random() - 0.5) * wide, u = Math.random() * dt; P.one(d, { x: x + dx * v * u, y: y + dy * v * u, z: z + dz * v * u, vx: (dx + a) * v, vy: (dy + b) * v, vz: (dz + e) * v, tint, scale: k * grow }); } };
  if (s.heat > 0.05) { put(L.gush, 150, h, 1, 1); put(L.ember, 60, h, 1.1, 1); put(L.soot, 14, null, 0.7, 1); } else if (s.frozen || s.cold > 0.2) { put(L.chill, 50, null, 1, 0.8); put(L.rime, 110, null, 1.1, 1); put(L.splinter, 16, null, 1, 0.8); } else if (s.charge > 0.3) { put(L.jump, 130, null, 1, 1.2); put(L.arc, 26, null, 0.8, 1); } else if (s.rigid > 0.3 || s.dust > 0.3) { put(L.dust, 40, rgb(s.b, 0.7), 1, 0.9); put(L.grit, 80, rgb(s.b, 0.7), 1.1, 1); } else if (s.pull > 0.3 || s.wither > 0.3) { put(L.flake, 70, null, 1, 1.2); put(L.soot, 26, [0.25, 0.2, 0.32], 0.9, 0.9); } else if (s.wet > 0.3) { put(L.drop, 120, null, 1, 1.2); put(L.spray, 34, null, 0.95, 0.8); } else { put(L.streak, 60, null, 1, 1.4); put(L.rise, 50, rgb(s.a, 0.5), 0.8, 1); }
}
L.gush = Object.assign({}, L.flame, { life: [0.35, 0.75], zone: { in: "ball", r: 0.12 }, speed: [0, 0.5], up: 0, gravity: -2.4, drag: 1.1, size: [0.3, 0.6], grow: [[0, 0.35], [0.4, 1.3], [1, 2.4]] });
/** One tongue of fire, for whoever is burning something by hand (opening.js, magicfx.js). */
export const flame = (x, y, z, vx, vy, vz, k, T) => { P.one(L.flame, { x, y, z, vx, vy, vz, scale: k * 1.5, tint: heatOf(T || 1100) }); if (Math.random() < 0.5) P.one(L.ember, { x, y, z, vx, vy, vz, scale: 1, tint: heatOf(T || 1100) }); if (Math.random() < 0.09) P.one(L.soot, { x, y: y + k, z, vx: vx * 0.5, vy: vy * 0.5, vz: vz * 0.5, scale: k * 1.4 }); };

/* ---------------- one hard thing against another ---------------- */
/** A blow that lands. e: { sharp, blunt } of what did it; (dx, dy, dz): the way it was going; stuff: what was struck; how: the slope of the cut on the screen, or none, for what has no edge. */
export function hit(x, y, z, e, dx, dy, dz, stuff, k, how) {
  const o = { x, y, z, ax: dx, ay: dy + 0.25, az: dz, scale: 1 }, hard = stuff === "stone" || stuff === "steel"; if (how != null && e.sharp > 0.4) P.play([L.edge], { x, y, z, rot: how, scale: 0.8 + k * 0.6 });
  if (hard) P.play([L.spit], Object.assign({ n: 9 + 12 * e.sharp * k }, o)); const c = { stone: [0.4, 0.36, 0.3], steel: null, wood: [0.36, 0.24, 0.13], hollow: [0.07, 0.06, 0.09], ice: [0.6, 0.72, 0.78] }[stuff]; P.play([L.fleck], Object.assign({ n: (6 + 10 * k) * (hard ? 1 : 0.8), tint: c || [0.3, 0.22, 0.18] }, o)); if (e.blunt > 0.5 || stuff === "stone") P.play([L.dust], Object.assign({}, o, { n: 2 + 3 * e.blunt, tint: c || [0.42, 0.37, 0.31], scale: 0.4 }));
}
/** Steel on steel. a, b: the two edges. n: the way it came from. v: how hard it was to stop (steel.js, brunt). Two edges grate, and it is sparks; two weights knock, and it is the air that is struck. */
export function clash(x, y, z, a, b, nx, nz, v, perfect) {
  const keen = clamp(Math.sqrt(a.sharp * b.sharp) + 0.15, 0.1, 1.1), heavy = clamp(a.blunt + b.blunt, 0.2, 2.2), k = clamp(0.6 + v * 0.11, 0.6, 1.8), side = Math.random() < 0.5 ? 1 : -1, o = { x, y, z };
  P.play([L.spit], Object.assign({ ax: nz * side, ay: 0.5, az: -nx * side, n: 52 * keen * k * (perfect ? 1.4 : 1) }, o)); P.play([L.spit], Object.assign({ ax: -nz * side, ay: 0.15, az: nx * side, n: 18 * keen * k }, o)); P.play([L.glint], Object.assign({ scale: (perfect ? 1.7 : 0.9) * (0.7 + keen * 0.4) }, o)); if (heavy > 0.9 || v > 4) P.play([L.front], Object.assign({ ax: nx, ay: 0.05, az: nz, scale: 0.35 + heavy * 0.22 * k, tint: [0.75, 0.72, 0.66] }, o));
}
/** Boots being driven over the ground. v: metres a second. */
export function skid(x, y, z, vx, vz, v, tint) { P.play([L.dust], { x, y: y + 0.06, z, vx: vx * 0.3, vz: vz * 0.3, n: 1 + v * 0.35, scale: 0.34 + v * 0.02, tint }); P.play([L.grit], { x, y: y + 0.04, z, vx: vx * 0.4, vz: vz * 0.4, n: v * 0.9, scale: 0.5, tint }); }

/* ---------------- fires that are always there ---------------- */
const HEARTH = [Object.assign({}, L.flame, { burst: 0, rate: 30, life: [0.35, 0.7], zone: { in: "ring", r: 0.26, inner: 0, along: true }, speed: [0.5, 1.5], up: 0, gravity: -2.4, size: [0.36, 0.66], color: [[0, 0xffa850], [0.3, 0xf06a1c], [0.7, 0x9a300c], [1, 0x30100a]], emissive: [[0, 2.6], [0.4, 1.1], [1, 0]], blend: [[0, 0.7], [0.6, 0.4], [1, 0]] }), Object.assign({}, L.ember, { burst: 0, rate: 5, speed: [0.5, 1.6], gravity: -0.9, zone: { in: "ring", r: 0.25, inner: 0, along: true } }), Object.assign({}, L.soot, { burst: 0, rate: 2.6, at: 0, life: [2.4, 4], zone: { in: "ring", r: 0.12, inner: 0, along: true }, speed: [0.7, 1.1], up: 0.4, gravity: -0.35, drag: 0.5, size: [0.3, 0.5], grow: [[0, 0.4], [0.3, 1.2], [1, 3.4]], color: [[0, 0x4a4440], [1, 0x7a7876]], emissive: 0, alpha: [[0, 0], [0.2, 0.26], [0.6, 0.15], [1, 0]] })];
const fires = new Map(), FAR = 110; /** S.camps, kept alight for as far as anybody can see them. */
export function syncCamps() { const c = S.cam; for (const t of S.camps || []) { const d = Math.hypot(t.x - c.x, t.z - c.z); let f = fires.get(t); if (d > FAR || t.x == null) continue; if (!f) fires.set(t, (f = P.play(HEARTH, { x: t.x, y: t.y + 0.12, z: t.z, loop: true }))); f.n = d > 40 ? 1.6 : 1; f.scale = d > 40 ? 1.5 : 1; /* far off, fewer and larger: a light on a hill is still a light */ f.seen = S.time; } for (const [t, f] of fires) if (f.seen !== S.time) { f.stop(); fires.delete(t); } }
export function clear() { for (const f of fires.values()) f.stop(); fires.clear(); P.clear(); } export { L as LOOKS, P as engine };
