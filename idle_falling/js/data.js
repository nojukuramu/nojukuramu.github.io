/* data.js — every table in the game: boxes, biomes, the gold shop, the
 * draft (abilities and perks), the core shop that survives a rebirth, ball
 * skins and milestones. sim.js reads these and nothing else; ui.js shows
 * them. One line of copy per entry — the long explanations are in
 * topics.js, behind the (i) buttons (CLAUDE.md: keep the interface quiet). */

/* ---------- the shaft ----------
   A biome is 250 m of shaft with its own walls, its own blocks and its own
   light. Past the sixth the cycle starts again, a little colder each time
   round (render.js tints it by `cycle`). */
export const BIOME_M = 250;
export const BIOMES = [
  { id: "topsoil", name: "Topsoil", wall: "roots", box: "crate", hard: "slate", fog: "#1d140d", light: "#ffb36b", tint: "#ffffff" },
  { id: "catacomb", name: "Catacombs", wall: "mossy_wall", box: "slate", hard: "sandstone", fog: "#0e1612", light: "#b8ffcf", tint: "#e8ffe8" },
  { id: "mine", name: "The Old Mine", wall: "mine_rock", box: "crate", hard: "rust", fog: "#16110c", light: "#ffd08a", tint: "#fff0dd" },
  { id: "frozen", name: "Frozen Throat", wall: "ice", box: "ice", hard: "slate", fog: "#0b1726", light: "#a8d8ff", tint: "#dff0ff" },
  { id: "magma", name: "Magma Veins", wall: "volcanic", box: "basalt", hard: "basalt", fog: "#200805", light: "#ff7a3d", tint: "#ffd9c9" },
  { id: "sanctum", name: "Drowned Sanctum", wall: "marble_wall", box: "sandstone", hard: "marble", fog: "#120f1c", light: "#d9c8ff", tint: "#f4eeff" }
];
export const biomeAt = (depth) => Math.floor(Math.max(0, depth) / BIOME_M);

/* ---------- boxes ----------
   hp and gold are multipliers on the row's base (sim.js: hpBase, goldBase). */
export const BOXES = {
  box: { name: "Box", hp: 1, gold: 1, xp: 1 },
  hard: { name: "Stone", hp: 2.6, gold: 2.2, xp: 2 },
  iron: { name: "Iron", hp: 7, gold: 5, xp: 3 },
  tnt: { name: "TNT", hp: 0.7, gold: 1.5, xp: 1 },
  gold: { name: "Gold", hp: 1.6, gold: 12, xp: 2 },
  crystal: { name: "Crystal", hp: 3, gold: 3, xp: 4 },
  ice: { name: "Ice", hp: 0.55, gold: 0.8, xp: 1 },
  boss: { name: "Seal", hp: 55, gold: 60, xp: 25 }
};

/* ---------- the gold shop (this run; a rebirth resets it) ----------
   cost(L) = base * grow^L. */
export const UPGRADES = {
  power: { name: "Power", icon: "fist", line: "Every hit harder; ×2 every 10th level.", base: 8, grow: 1.12, max: 9999 },
  weight: { name: "Weight", icon: "weight", line: "Falls faster, bounces sooner: more hits a second.", base: 25, grow: 1.32, max: 25 },
  crit: { name: "Edge", icon: "crit", line: "+2% chance of a triple-damage hit.", base: 40, grow: 1.28, max: 25 },
  greed: { name: "Greed", icon: "coin", line: "+12% gold from every box.", base: 30, grow: 1.22, max: 9999 },
  drones: { name: "Drones", icon: "drone", line: "A small ball that falls with you.", base: 150, grow: 3.2, max: 6 },
  splash: { name: "Splash", icon: "splash", line: "Hits spill onto the boxes either side.", base: 90, grow: 1.42, max: 15 }
};
export const upgradeCost = (id, lv) => Math.ceil(UPGRADES[id].base * Math.pow(UPGRADES[id].grow, lv));

/* ---------- abilities: drafted, then tapped (or cast for you) ---------- */
export const ABILITIES = {
  meteor: { name: "Meteor", icon: "meteor", line: "Dive straight down, smashing through.", cd: 22, color: "#ff8a3d" },
  over: { name: "Overcharge", icon: "bolt", line: "Damage ×3 for a while.", cd: 30, color: "#ffd23f" },
  chain: { name: "Chain Lightning", icon: "zap", line: "Lightning jumps between nearby boxes.", cd: 11, color: "#7fd8ff" },
  shock: { name: "Shockwave", icon: "ring", line: "Blast everything around the ball.", cd: 16, color: "#c39bff" },
  split: { name: "Split", icon: "split", line: "Four more balls, for a few seconds.", cd: 32, color: "#6dff9e" },
  laser: { name: "Drill Beam", icon: "laser", line: "A beam burns down the column below.", cd: 24, color: "#ff4d7a" }
};
export const ABILITY_MAX = 5;

/* ---------- perks: passive, drafted ---------- */
export const PERKS = {
  heavy: { name: "Heavy Core", icon: "fist", line: "+30% damage.", max: 6 },
  lucky: { name: "Lucky", icon: "crit", line: "+5% crit chance.", max: 5 },
  brutal: { name: "Brutal", icon: "skull", line: "Crits hit 50% harder.", max: 5 },
  midas: { name: "Midas", icon: "coin", line: "+25% gold.", max: 5 },
  rubber: { name: "Rubber Soul", icon: "bounce", line: "A wall bounce charges the next hit +60%.", max: 3 },
  after: { name: "Aftershock", icon: "boom", line: "Broken boxes burst onto their neighbours.", max: 3 },
  fever: { name: "Hot Streak", icon: "flame", line: "Fever fills 40% faster.", max: 3 },
  quick: { name: "Quick Hands", icon: "clock", line: "Abilities recharge 12% sooner.", max: 4 },
  momentum: { name: "Momentum", icon: "speed", line: "Faster falls hit harder.", max: 3 },
  scholar: { name: "Scholar", icon: "book", line: "+25% experience.", max: 3 },
  twin: { name: "Twin", icon: "drone", line: "One more drone, free.", max: 2 },
  drill: { name: "Drill Tip", icon: "drill", line: "Breaking a box keeps all your speed.", max: 1 }
};

/* ---------- the core shop: kept through every rebirth ---------- */
export const CORES = {
  might: { name: "Core Might", icon: "fist", line: "Damage ×1.5, forever.", base: 1, grow: 1.45, max: 999 },
  wealth: { name: "Core Wealth", icon: "coin", line: "Gold ×1.4, forever.", base: 1, grow: 1.45, max: 999 },
  instinct: { name: "Instinct", icon: "auto", line: "Abilities and level-ups can play themselves.", base: 2, grow: 1, max: 1 },
  head: { name: "Head Start", icon: "rocket", line: "Begin each run with gold in hand.", base: 2, grow: 1.7, max: 15 },
  wisdom: { name: "Wisdom", icon: "cards", line: "Level-ups offer a fourth card.", base: 6, grow: 1, max: 1 },
  idle: { name: "Night Shift", icon: "moon", line: "+25% of your gold rate while away.", base: 3, grow: 1.6, max: 3 },
  grav: { name: "Dense Core", icon: "weight", line: "+8% gravity, so every bounce is quicker.", base: 2, grow: 1.6, max: 10 }
};
export const coreCost = (id, lv) => Math.ceil(CORES[id].base * Math.pow(CORES[id].grow, lv));

/* Rebirth: cores from the deepest point of the run. */
export const REBIRTH_MIN = 200;
export const coresFor = (depth) => depth < REBIRTH_MIN ? 0 : Math.floor(Math.pow(depth / 50, 1.35));

/* ---------- ball skins ---------- */
export const SKINS = {
  ember: { name: "Ember", line: "Where everyone starts.", light: "#ffb36b", need: 0 },
  chrome: { name: "Chrome", line: "Reach 150 m.", light: "#dfe9ff", need: 150 },
  marble: { name: "Marble", line: "Reach 300 m.", light: "#fff1dc", need: 300 },
  gold: { name: "Gilded", line: "Reach 500 m.", light: "#ffd36b", need: 500 },
  magma: { name: "Magma", line: "Reach 1,000 m.", light: "#ff6a2a", need: 1000 },
  glass: { name: "Glass", line: "Reach 1,500 m.", light: "#a8e6ff", need: 1500 },
  void: { name: "Void", line: "Reach 2,500 m.", light: "#b07bff", need: 2500 }
};

/* ---------- the graphics settings ---------- */
export const QUALITY = ["low", "medium", "high", "ultra"];
