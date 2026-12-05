/* icons.js — every glyph in the game, as inline SVG.
 *
 * The shape is Ballzooka's icons.js (ballzooka/js/icons.js), which is
 * Bloomworks', Aeons', Hacks' and Magic Sandbox's: one 24-unit grid, one
 * stroke weight, currentColor throughout, icon() for markup built in
 * JavaScript and hydrateIcons() for the <i data-icon="..."> placeholders in
 * index.html. The general glyphs and many of the game ones (coin, weight,
 * splash, skull, speed, cards, drill, bounce, boom, zap, vibrate, motion)
 * are Ballzooka's paths. The house rule is no emoji in source;
 * tools/validate.js checks that every icon named anywhere is drawn here. */

const P = (d) => '<path d="' + d + '"/>';
const C = (cx, cy, r, fill) => '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '"' + (fill ? ' fill="currentColor" stroke="none"' : "") + "/>";

export const ICONS = {
  info: C(12, 12, 9) + P("M12 11v6M12 7.5v.5"),
  close: P("M6 6l12 12M18 6L6 18"),
  pause: P("M9 6v12M15 6v12"),
  play: P("M8 5.5v13l10-6.5z"),
  gear: C(12, 12, 3) + P("M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"),
  check: P("M5 12.5l4.5 4.5L19 7.5"),
  trash: P("M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13"),
  bolt: P("M13 3L5 14h6l-1 7 8-11h-6z"),
  star: P("M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z"),
  lock: P("M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3"),
  home: P("M4 11l8-6 8 6M6 9.5V19h12V9.5M10 19v-5h4v5"),
  sound: P("M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"),
  music: P("M9 18V6l10-2v12") + C(7, 18, 2) + C(17, 16, 2),
  trophy: P("M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 14v3M8 20h8M9 17h6"),
  next: P("M9 6l6 6-6 6"),
  coin: C(12, 12, 8.5) + P("M12 7v10M14.5 9h-3.3a1.8 1.8 0 0 0 0 3.6h1.6a1.8 1.8 0 0 1 0 3.6H9.5"),
  weight: P("M8 8h8l3 12H5zM10 8a2 2 0 1 1 4 0"),
  splash: C(12, 12, 3, 1) + P("M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2 2M16.4 16.4l2 2M5.6 18.4l2-2M16.4 7.6l2-2"),
  skull: P("M12 3a8 8 0 0 0-5 14v3h10v-3a8 8 0 0 0-5-14z") + C(9, 11, 1.8, 1) + C(15, 11, 1.8, 1) + P("M11 20v-2M13 20v-2"),
  speed: P("M3 9h7M2 13h9M4 17h7") + C(16, 13, 5),
  cards: P("M4 7h9v13H4zM9 4h11v13"),
  drill: P("M4 12h9l7-4v8l-7-4M7 9v6"),
  bounce: P("M4 20l6-14 6 14M16 20l4-8") + C(10, 5, 1.6, 1),
  boom: C(12, 14, 6) + P("M15 9l3-4M18 5l1.5-.5M18 5l.5-1.5"),
  zap: P("M4 12h4l2-5 4 10 2-5h4"),
  vibrate: P("M8 4h8v16H8zM4 8v8M20 8v8"),
  motion: P("M3 12h4l3-7 4 14 3-7h4"),
  dice: P("M4 4h16v16H4z") + C(8.5, 8.5, 1.2, 1) + C(15.5, 15.5, 1.2, 1) + C(12, 12, 1.2, 1),
  // Idle Falling's own
  fist: P("M7 10V6.5a1.5 1.5 0 0 1 3 0V10M10 9V5.5a1.5 1.5 0 0 1 3 0V9M13 9V6a1.5 1.5 0 0 1 3 0v4M16 10V8a1.5 1.5 0 0 1 3 0v5a7 7 0 0 1-7 7h-1a6 6 0 0 1-6-6v-2a2 2 0 0 1 2-2h3"),
  crit: P("M12 2v5M12 17v5M2 12h5M17 12h5") + C(12, 12, 4) + C(12, 12, 1, 1),
  drone: C(12, 12, 3.5) + C(5, 6, 1.6, 1) + C(19, 7, 1.6, 1) + C(17, 19, 1.6, 1) + P("M6.5 7l3 2.5M17.5 8l-3 2M15.8 17.5l-1.6-2.6"),
  meteor: C(15, 15, 4.5) + P("M3 3l8 8M7 3l6 6M3 7l6 6"),
  ring: C(12, 12, 3, 1) + C(12, 12, 6.5) + P("M12 1.5v1.5M12 21v1.5M1.5 12H3M21 12h1.5"),
  split: C(12, 6, 2.5) + C(6, 17, 2.5) + C(18, 17, 2.5) + P("M12 8.5v3l-4.5 3.5M12 11.5l4.5 3.5"),
  laser: C(12, 5, 3) + P("M12 8v13M9 21h6M10 12h4M10.5 16h3"),
  flame: P("M12 21a6 6 0 0 0 6-6c0-4-3-6-4-10-2 2-2 5-2 5s-1.5-1.5-1.5-3.5C8 8 6 11 6 15a6 6 0 0 0 6 6z"),
  clock: C(12, 12, 8.5) + P("M12 7v5l3.5 2"),
  book: P("M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5zM4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"),
  auto: P("M20 12a8 8 0 1 1-2.5-5.8M20 4v4.5h-4.5") + P("M10 9.5v5l4-2.5z"),
  rocket: P("M12 3c3 2 4.5 5.5 4.5 9.5L14 16h-4l-2.5-3.5C7.5 8.5 9 5 12 3zM10 16l-1.5 4L12 18.5 15.5 20 14 16") + C(12, 9.5, 1.5),
  moon: P("M19 14.5A7.5 7.5 0 1 1 9.5 5a6 6 0 0 0 9.5 9.5z"),
  core: P("M12 2.5l8 4.6v9.8l-8 4.6-8-4.6V7.1z") + C(12, 12, 3, 1),
  shop: P("M4 9h16l-1 11H5zM8 9V7a4 4 0 0 1 8 0v2"),
  ball: C(12, 12, 8) + C(9, 9, 2, 1),
  eye: P("M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z") + C(12, 12, 3),
  screen: P("M3 5h18v11H3zM8 20h8M12 16v4"),
  down: P("M12 4v15M6 13l6 6 6-6"),
  chart: P("M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-7")
};

export function icon(name, cls) {
  const body = ICONS[name] || ICONS.info;
  return '<svg class="ico' + (cls ? " " + cls : "") + '" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + body + "</svg>";
}
export function hydrateIcons(root) {
  (root || document).querySelectorAll("[data-icon]").forEach((el) => {
    if (el.dataset.iconDone) return;
    el.innerHTML = icon(el.dataset.icon, el.dataset.iconClass || "");
    el.dataset.iconDone = "1";
  });
}
