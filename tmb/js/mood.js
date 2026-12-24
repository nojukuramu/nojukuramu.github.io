/* mood.js — what it is like to be standing here, worked out once and read by everybody.
 *
 * The sky, the sound, the camera, the body and the small lives all answer to the same reading, so a fen goes quiet,
 * grey, close and hunched together and not one after another. Nothing in here draws or plays: it only listens. Written
 * new: the other apps have a weather or a music state each, and none has several listeners to keep in agreement.
 *
 * S.mood, every number 0..1 and eased, so it can be multiplied straight into anything:
 *   zone     the one word for here: "wood" "meadow" "fen" "peak" "ravine" "shore" "lake" "scar" "city" "town" "ruin"
 *            "shrine" "road" "cave" (held a moment before it changes; emit("zone", now, before) when it does)
 *   realm    whose land; el its element
 *   wood water high deep town holy ruin scar road snow under   how much of each is here (under: a roof overhead)
 *   night dawn dusk wet storm wind                            the hour and the weather
 *   danger   how far this land is above you; near  a foe is close and has not noticed; fight  something wants you dead
 *   boss     a Warden is awake; hurt  how near death you are; speed  0 still .. 1 flat out; air  how long off the ground
 *   calm     nothing has happened for a while (0 at once in a fight, 1 after ~25 s of peace)
 *   wonder   a pulse, 1 falling to 0 over ~8 s: a place found, a height topped, a Blade, a dawn seen
 *   grief    a pulse after a death; joy  a pulse after a win, a rank, a pat on the dog */
import { S, on, emit } from "./state.js"; import { clamp, damp, smooth } from "./util.js";
import { ground, height, ravine, roadDist, riverDist, nearPlaces, safety, danger, realmAt } from "./world/geo.js"; import { REALMS } from "./world/places.js"; import { ray, newTrace } from "./world/brush.js";

const KEYS = ["wood", "water", "high", "deep", "town", "holy", "ruin", "scar", "road", "snow", "under", "night", "dawn", "dusk", "wet", "storm", "wind", "danger", "near", "fight", "boss", "hurt", "speed", "air", "calm", "wonder", "grief", "joy"];
/* How quickly each one moves: a fight arrives at once and leaves slowly, a landscape takes a few steps. */
const RATE = { fight: 4, boss: 1.2, near: 2, hurt: 5, speed: 4, air: 3, under: 3, wet: 0.5, storm: 0.4 };
const T = {}; const M = S.mood = { zone: "meadow", realm: "hearth", el: "f", level: 1 }; for (const k of KEYS) M[k] = T[k] = 0; M.calm = 1;
let W = null, look = 0, peace = 20, held = 0, want = "meadow", up = 0, topped = 0; const tr = newTrace();
export function init(world) { W = world; }
/** Something worth feeling. k: "wonder" | "grief" | "joy". */
export function pulse(k, v) { M[k] = Math.max(M[k], v == null ? 1 : v); }
on("died", (b, from) => { if (b && b.elite && from === S.me) pulse("joy", 0.8); }); on("found", () => pulse("wonder", 0.8)); on("bladeTaken", () => pulse("wonder")); on("levelled", () => pulse("joy")); on("deed", () => pulse("joy", 0.7)); on("folkDown", () => pulse("grief", 0.6));

/** The land, read twice a second: it does not move, and these are not cheap questions. */
function survey(x, y, z) {
  let trees = 0, snow = 0, wet = 0; for (let i = 0; i < 5; i++) { const a = i * 1.257, r = i ? 16 : 0, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r, h = height(X, Z), g = ground(X, Z, h, 1); trees += g.tree / 5; snow += g.snow / 5; if (h < 0.4) wet += 0.25; }
  const h = height(x, z), rv = riverDist(x, z), D = ravine(x, z); M.realm = realmAt(x, z); M.el = REALMS[M.realm].el; M.level = danger(x, z);
  T.wood = clamp(trees * 1.5, 0, 1); T.snow = clamp(snow * 1.3, 0, 1); T.water = Math.max(clamp(wet, 0, 1), smooth(34, 4, rv) * 0.8); T.high = Math.max(smooth(75, 190, h), smooth(20, 90, y - h)); T.deep = y < h + 12 ? smooth(8, 26, D) : 0; T.scar = smooth(620, 330, Math.hypot(x - 850, z + 350)); T.road = smooth(9, 3, roadDist(x, z));
  T.town = T.holy = T.ruin = 0; let kind = ""; for (const p of nearPlaces(x, z)) { const k = smooth(p.r * 1.35 + 14, p.r * 0.9, Math.hypot(x - p.x, z - p.z)); if (k <= 0) continue; if (p.t === "city" || p.t === "town" || p.t === "village" || p.t === "academy") { if (k > T.town) { T.town = k; kind = p.t; } } else if (p.t === "shrine") T.holy = Math.max(T.holy, k); else if (p.t === "abandoned" || p.t === "tower" || p.t === "ruin") T.ruin = Math.max(T.ruin, k); }
  let roof = 0; if (W) { ray(W, x, y + 1.6, z, x, y + 11, z, tr); if (tr.fraction < 1) roof = 1; } T.under = roof;
  want = T.scar > 0.5 ? "scar" : T.town > 0.55 ? (kind === "city" ? "city" : "town") : T.holy > 0.5 ? "shrine" : T.ruin > 0.5 ? "ruin" : roof && y < h - 2 ? "cave" : T.deep > 0.5 ? "ravine" : M.realm === "dusk" ? "fen" : T.high > 0.6 ? "peak" : T.water > 0.55 ? (rv < 34 ? "lake" : "shore") : T.wood > 0.42 ? "wood" : T.road > 0.6 ? "road" : "meadow";
  // topping a rise with the land laid out below is a thing that happens to you once a while
  if (M.high > 0.7 && y - up > 45 && S.time - topped > 180) { topped = S.time; pulse("wonder", 0.9); emit("vista", x, y, z); } up = Math.min(y, up + 2.5);
}
export function update(dt) {
  const me = S.mode === "play" ? S.me : null, c = me || S.cam, H = S.clock, w = S.weather; look -= dt; if (look < 0) { look = 0.5; survey(c.x, c.y || 0, c.z); }
  T.night = 1 - smooth(5, 6.6, H) * (1 - smooth(18.9, 20.4, H)); T.dawn = clamp(1 - Math.abs(H - 6.2) / 1.3, 0, 1); T.dusk = clamp(1 - Math.abs(H - 18.6) / 1.5, 0, 1); T.wet = w.rain; T.storm = w.kind === "storm" ? w.rain : 0; T.wind = clamp(w.gust * 0.45 + M.high * 0.35, 0, 1);
  T.near = T.fight = T.boss = 0; if (me) for (const f of S.foes) { if (f.dead || f.asleep) continue; const d = Math.hypot(f.x - me.x, f.z - me.z); if (d > 60) continue; const on_ = !!(f.foe || f.target) || !["idle", "back"].includes(f.state); if (on_ && d < 45) { T.fight = Math.max(T.fight, smooth(45, 18, d) * (f.elite || f.boss || f.lord ? 1 : 0.8)); if (f.boss || f.lord) T.boss = 1; } else if (!on_) T.near = Math.max(T.near, smooth(40, 12, d)); }
  T.danger = me ? clamp((M.level - (me.lvl || 1) + 1) / 8, 0, 1) * (1 - safety(c.x, c.z)) : 0; T.hurt = me ? clamp(1 - me.hp / Math.max(1, me.maxHp) * 1.7, 0, 1) : 0; T.speed = me ? clamp(Math.hypot(me.vx, me.vz) / 22, 0, 1) : 0; T.air = me && !me.onGround ? clamp(T.air + dt * 0.5, 0, 1) : 0;
  peace = T.fight > 0.1 || me && me.dead ? 0 : peace + dt; T.calm = clamp((peace - 4) / 21, 0, 1); if (T.fight > 0.1) M.calm = Math.min(M.calm, 0.1);
  for (const k of KEYS) if (k !== "wonder" && k !== "grief" && k !== "joy") M[k] = damp(M[k], T[k], k === "fight" && T.fight < M.fight ? 0.35 : RATE[k] || 0.9, dt);
  M.wonder = Math.max(0, M.wonder - dt / 8); M.grief = Math.max(0, M.grief - dt / 12); M.joy = Math.max(0, M.joy - dt / 6);
  if (want !== M.zone) { held += dt; if (held > 1.6) { const was = M.zone; M.zone = want; held = 0; emit("zone", want, was); } } else held = 0;
}
