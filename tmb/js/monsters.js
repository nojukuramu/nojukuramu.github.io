/* monsters.js — the rest of the bestiary: who they are, how dangerous, what they carry, and which of them come together.
 *
 * Numbers only, so it can be read by anything (nests, quests, the guild's book) without waking the renderer. foes.js folds
 * this into KIND and does the thinking; beasts.js has the bodies; swarm.js draws the small and many.
 *
 * cls 0..5 is E..S. E is a nuisance that dies to one good blow and never comes alone. D is a fight. C wants you awake.
 * B has a trick you must learn. A has two, and people have written songs about not winning. S needs you to prepare.
 * hp and dmg are at level 1 like the rest of KIND, and both climb; an S is not a big number, it is a long evening.
 *   m      the body (beasts.js); alt  what stands in for it if the sculpts never arrive
 *   lv     the levels it is met at in the wild; swarm  drawn in one go and thinks as a flock
 *   role   shield | bow | shaman | king: what it does in a host; lord  a leader (nameplate, music, mood)
 *   soft   [radius share, height share, from]: a soft place; a blow landing there counts double (from: "back" | "front" | "low" | "open")
 *   phases where, as a share of its health, it changes its mind */
export const CLASS = ["E", "D", "C", "B", "A", "S"];
/* the older creatures' standing */
export const OLD = { slime: 0, crow: 0, bat: 1, wolf: 1, boar: 1, goblin: 1, bandit: 1, wisp: 1, bear: 2, hollow: 2, gaunt: 2, knight: 3, golem: 3, wyvern: 4 };
export const LEVELS = [[1, 14], [2, 24], [8, 34], [16, 46], [26, 60], [40, 80]];
/* moves: [name, range, windup s, rest s, power] */
export const MORE = {
  /* goblins: a thief, an uncle, a priest, a king */
  hobgoblin: { name: "Hobgoblin", m: "hobgoblin", alt: "goblin", cls: 2, hp: 120, dmg: 15, sp: 4.8, r: 0.5, h: 1.9, mass: 110, scale: 1.08, xp: 34, armour: 14, role: "shield", arms: ["sword", "spear"], moves: [["swing", 2.7, 0.5, 1.0, 1], ["swing2", 2.9, 0.65, 2.2, 1.4], ["bash", 3, 0.55, 5, 0.9]], loot: { coin: 1, gear: 0.14, tusk: 0.15 } },
  goblinShaman: { name: "Bog Shaman", m: "goblinShaman", alt: "goblin", cls: 1, hp: 52, dmg: 10, sp: 4.6, r: 0.35, h: 1.35, mass: 38, scale: 0.76, xp: 26, keep: 12, role: "shaman", moves: [["mend", 16, 1.1, 6, 1], ["cast:bolt", 22, 0.9, 3.4, 1], ["cast:ember", 22, 0.9, 4, 1]], loot: { coin: 0.8, herb: 0.7, dust: 0.5 } },
  goblinKing: { name: "Goblin King", m: "goblinKing", alt: "goblin", cls: 3, hp: 330, dmg: 21, sp: 4.4, r: 0.85, h: 2.5, mass: 300, scale: 1.45, xp: 150, armour: 16, role: "king", lord: 1, phases: [0.5], moves: [["swing", 3.4, 0.55, 1.0, 1], ["swing2", 3.8, 0.8, 2.6, 1.5], ["slam", 4.6, 0.9, 5, 1.4], ["horn", 30, 1.0, 16, 1]], loot: { coin: 1, gear: 0.7, crownshard: 0.35 } },
  /* orcs, and two brothers */
  orc: { name: "Orc", m: "orc", alt: "goblin", cls: 2, hp: 135, dmg: 18, sp: 5.2, r: 0.55, h: 2.05, mass: 140, scale: 1.12, xp: 40, armour: 10, arms: ["sword", "greatsword", "spear", "bow"], moves: [["swing", 2.9, 0.45, 0.9, 1], ["swing2", 3.1, 0.62, 1.8, 1.4], ["charge", 12, 0.7, 6, 1.2]], loot: { tusk: 0.5, coin: 0.7, gear: 0.12 } },
  twinOrc: { name: "Twin Orc", m: "twinOrc", alt: "goblin", cls: 4, hp: 520, dmg: 27, sp: 5.6, r: 0.7, h: 2.6, mass: 260, scale: 1.42, xp: 260, armour: 18, pair: 1, lord: 1, arms: ["greatsword"], moves: [["swing", 3.7, 0.5, 0.8, 1], ["swing2", 4, 0.72, 1.8, 1.45], ["leap", 11, 0.65, 5, 1.5], ["hold", 3, 0.6, 9, 0.6]], loot: { tusk: 1, gear: 0.8, coin: 1, crownshard: 0.12 } },
  /* eight legs */
  spiderling: { name: "Spiderling", m: "spiderling", alt: "slime", cls: 0, hp: 16, dmg: 5, sp: 6.6, r: 0.3, h: 0.45, mass: 6, scale: 0.42, xp: 4, pack: 12, swarm: 1, moves: [["leap", 3.6, 0.35, 1.6, 1]], loot: { silk: 0.14 } },
  spider: { name: "Lantern Spider", m: "spider", alt: "gaunt", cls: 2, hp: 105, dmg: 15, sp: 6.4, r: 0.85, h: 1.15, mass: 90, scale: 1.05, xp: 34, pack: 2, soft: [0.8, 0.6, "back"], moves: [["bite", 2.6, 0.35, 1.0, 1], ["leap", 9, 0.55, 3.4, 1.3], ["web", 18, 0.7, 6, 0.6]], loot: { silk: 0.7, venom: 0.3, fang: 0.3 } },
  broodmother: { name: "Broodmother", m: "broodmother", alt: "gaunt", cls: 4, hp: 760, dmg: 29, sp: 5, r: 2.1, h: 2.9, mass: 900, scale: 2.7, xp: 330, armour: 14, lord: 1, soft: [0.8, 0.6, "back"], phases: [0.66, 0.33], moves: [["bite", 4.4, 0.5, 1.2, 1], ["slam", 5, 0.8, 3, 1.3], ["web", 26, 0.8, 5, 0.8], ["brood", 30, 1.2, 13, 1], ["cast:spitv", 26, 0.8, 4, 1]], loot: { silk: 1, venom: 1, fang: 1, gear: 0.6 } },
  /* stings */
  hornet: { name: "Awl Hornet", m: "hornet", alt: "bat", cls: 0, hp: 18, dmg: 6, sp: 8.4, r: 0.32, h: 0.4, mass: 3, scale: 0.5, xp: 5, fly: 1.7, pack: 10, swarm: 1, moves: [["dive", 6, 0.35, 1.7, 1]], loot: { stinger: 0.16 } },
  hornetQueen: { name: "Hornet Queen", m: "hornetQueen", alt: "bat", cls: 3, hp: 430, dmg: 23, sp: 8, r: 1.1, h: 1.6, mass: 130, scale: 1.9, xp: 170, fly: 2.8, lord: 1, soft: [0.8, 0.5, "back"], phases: [0.6, 0.3], moves: [["dive", 15, 0.6, 2.6, 1.4], ["cast:needles", 26, 0.8, 3.4, 1], ["brood", 30, 1.1, 14, 1]], loot: { stinger: 1, honey: 1, venom: 0.4, gear: 0.4 } },
  /* slimes, up to the one that ate a town's well */
  slimelet: { name: "Slimelet", m: "slimelet", alt: "slime", cls: 0, hp: 12, dmg: 4, sp: 3.8, r: 0.28, h: 0.45, mass: 12, scale: 0.42, xp: 2, hop: 1, swarm: 1, moves: [["leap", 3.4, 0.4, 1.7, 1]], loot: { slimegel: 0.06 } },
  slimeBig: { name: "Great Slime", m: "slime", cls: 1, hp: 110, dmg: 12, sp: 3, r: 1, h: 1.6, mass: 260, scale: 1.95, xp: 26, hop: 1, elem: 1, split: ["slime", 2], moves: [["leap", 7, 0.6, 1.9, 1.1], ["wave", 5, 0.8, 5, 1]], loot: { slimegel: 0.9, dust: 0.5 } },
  slimeKing: { name: "Slime King", m: "slime", cls: 3, hp: 480, dmg: 21, sp: 3.2, r: 2, h: 3.1, mass: 1400, scale: 3.7, xp: 190, hop: 1, elem: 1, lord: 1, crown: 1, split: ["slimeBig", 3], phases: [0.6, 0.3], moves: [["leap", 14, 0.8, 2.6, 1.4], ["wave", 9, 0.9, 5, 1.1], ["cast:own", 28, 0.9, 3.4, 1.1], ["swallow", 3.6, 0.9, 11, 1]], loot: { slimegel: 1, core: 0.6, crownshard: 0.3, gear: 0.6 } },
  slimeSovereign: { name: "Slime Sovereign", m: "slime", cls: 5, hp: 1500, dmg: 31, sp: 3.6, r: 3.6, h: 5.6, mass: 6000, scale: 6.6, xp: 1200, hop: 1, elem: 1, lord: 1, crown: 2, split: ["slimeKing", 1, "slimeBig", 4], phases: [0.75, 0.5, 0.25], moves: [["leap", 22, 0.95, 3, 1.5], ["wave", 15, 1.0, 5, 1.2], ["cast:own", 34, 0.8, 2.6, 1.3], ["swallow", 5.4, 1.0, 12, 1], ["rainslime", 40, 1.3, 17, 1]], loot: { slimegel: 1, core: 1, crownshard: 1, gear: 1 } },
  /* under the floor, under the bridge */
  ratling: { name: "Ratling", m: "ratling", alt: "goblin", cls: 0, hp: 20, dmg: 6, sp: 7, r: 0.32, h: 0.9, mass: 18, scale: 0.55, xp: 5, pack: 8, swarm: 1, moves: [["leap", 3.4, 0.32, 1.5, 1]], loot: { coin: 0.3, bone: 0.12 } },
  troll: { name: "Bridge Troll", m: "troll", alt: "golem", cls: 3, hp: 460, dmg: 30, sp: 4.4, r: 1.05, h: 3.4, mass: 800, scale: 1.95, xp: 170, mendsUp: 0.022, resist: { fire: -0.5 }, moves: [["swing", 4.6, 0.75, 1.2, 1], ["swing2", 5, 0.95, 2.6, 1.5], ["slam", 5.4, 1.0, 4.5, 1.5], ["cast:stone", 28, 1.1, 6, 1.2]], loot: { bone: 1, coin: 1, tusk: 0.5, gear: 0.3 } },
  ogre: { name: "Ogre", m: "ogre", alt: "golem", cls: 3, hp: 380, dmg: 28, sp: 4, r: 1.05, h: 3, mass: 700, scale: 1.72, xp: 140, armour: 8, soft: [0.8, 0.45, "front"], moves: [["swing", 4.2, 0.7, 1.2, 1], ["slam", 5, 0.95, 3, 1.5], ["charge", 15, 0.9, 7, 1.4]], loot: { tusk: 1, coin: 1, hide: 0.6, gear: 0.25 } },
  /* green things that have had enough */
  sapling: { name: "Thornling", m: "sapling", alt: "slime", cls: 0, hp: 15, dmg: 5, sp: 5.2, r: 0.28, h: 0.7, mass: 8, scale: 0.6, xp: 4, pack: 12, swarm: 1, resist: { fire: -0.6 }, moves: [["leap", 3.4, 0.36, 1.6, 1]], loot: { herb: 0.12, resin: 0.08 } },
  treant: { name: "Treant", m: "treant", alt: "golem", cls: 3, hp: 430, dmg: 26, sp: 3, r: 1.05, h: 4.1, mass: 1200, scale: 2.1, xp: 150, armour: 20, hide: 1, resist: { fire: -0.8, blow: 0.15 }, moves: [["swing", 5, 0.8, 1.4, 1], ["slam", 6, 1.05, 3.6, 1.4], ["roots", 22, 0.9, 7, 0.9]], loot: { wood: 1, resin: 0.8, herb: 1, goldsap: 0.04 } },
  rootguard: { name: "Rootguard", m: "rootguard", alt: "golem", cls: 3, hp: 350, dmg: 25, sp: 4.4, r: 0.75, h: 2.7, mass: 420, scale: 1.45, xp: 150, armour: 34, resist: { fire: -0.4 }, role: "shield", arms: ["spear", "greatsword"], moves: [["swing", 3.7, 0.55, 1.0, 1], ["swing2", 3.9, 0.75, 2, 1.4], ["roots", 20, 0.85, 7, 0.9]], loot: { goldsap: 0.3, wood: 1, core: 0.12 } },
  gnawer: { name: "The Gnawer", m: "gnawer", alt: "wyvern", cls: 5, hp: 1900, dmg: 36, sp: 9, r: 2, h: 3.6, mass: 5000, scale: 1, xp: 1500, armour: 26, lord: 1, burrow: 1, soft: [0.7, 0.8, "open"], phases: [0.7, 0.4, 0.15], moves: [["bite", 8, 0.7, 1.4, 1.2], ["sweep", 11, 0.85, 4, 1.1], ["cast:spitv", 34, 0.8, 4, 1.2], ["burrow", 60, 0.9, 11, 1.8]], loot: { fang: 1, venom: 1, scale: 1, goldsap: 1, crownshard: 1, gear: 1 } },
  /* wings */
  harpy: { name: "Harpy", m: "harpy", alt: "crow", cls: 2, hp: 84, dmg: 15, sp: 8.6, r: 0.55, h: 1.6, mass: 42, scale: 1, xp: 34, fly: 3.4, pack: 3, moves: [["dive", 12, 0.5, 2.2, 1.2], ["cast:feathers", 22, 0.7, 4, 0.9]], loot: { feather: 0.9, coin: 0.3 } },
  harpyMatron: { name: "Harpy Matron", m: "harpyMatron", alt: "wyvern", cls: 4, hp: 600, dmg: 26, sp: 9.6, r: 1, h: 2.8, mass: 150, scale: 1.75, xp: 300, fly: 4.4, lord: 1, phases: [0.6, 0.3], moves: [["dive", 18, 0.55, 2.2, 1.4], ["cast:feathers", 28, 0.7, 3, 1.2], ["cast:gust", 18, 0.6, 5, 1.4], ["shriek", 14, 0.9, 11, 1]], loot: { feather: 1, core: 0.5, gear: 0.7, windseed: 0.6 } },
  /* what is not what it looks like */
  mimic: { name: "Mimic", m: "mimic", alt: "slime", cls: 2, hp: 150, dmg: 22, sp: 5, r: 0.6, h: 0.95, mass: 120, xp: 60, lurk: 3.2, armour: 14, resist: { fire: -0.4 }, moves: [["bite", 2.8, 0.35, 0.9, 1], ["leap", 8, 0.5, 2.8, 1.5]], loot: { coin: 1, gear: 0.7, gemf: 0.12 } },
  gargoyle: { name: "Gargoyle", m: "gargoyle", alt: "golem", cls: 3, hp: 260, dmg: 25, sp: 7.4, r: 0.8, h: 2.3, mass: 500, scale: 1.25, xp: 120, armour: 40, lurk: 9, fly: 3, stone: 1, resist: { fire: 0.4, blight: 1, cold: 0.3 }, moves: [["dive", 14, 0.6, 2.6, 1.3], ["swing", 3.4, 0.5, 1.2, 1], ["cast:stone", 24, 1, 5, 1]], loot: { ore: 1, silver: 0.4, core: 0.25 } },
  wraith: { name: "Wraith", m: "wraith", alt: "hollow", cls: 3, hp: 210, dmg: 23, sp: 6.4, r: 0.5, h: 2.2, mass: 20, scale: 1.2, xp: 120, hollow: true, fly: 0.7, blink: 1, resist: { blow: 0.45, dark: 0.6, light: -0.6 }, moves: [["swing", 3.2, 0.55, 1.2, 1.1], ["cast:bolt", 24, 0.8, 3, 1.1], ["cast:hole", 24, 1.0, 9, 1]], loot: { bone: 1, dust: 1, core: 0.3 } },
  /* scales */
  drake: { name: "Cinder Drake", m: "drake", alt: "wyvern", cls: 3, hp: 330, dmg: 26, sp: 6.2, r: 1, h: 1.9, mass: 420, scale: 0.62, xp: 150, armour: 16, resist: { fire: 0.6, cold: -0.3 }, moves: [["bite", 3.6, 0.45, 1.1, 1], ["tail", 5, 0.6, 3.6, 1.2], ["breath", 9, 0.8, 6, 0.9], ["charge", 14, 0.8, 7, 1.3]], loot: { scale: 1, fang: 0.7, hide: 0.6 } },
  dragon: { name: "Dragon", m: "dragon", alt: "wyvern", cls: 4, hp: 950, dmg: 33, sp: 6.6, r: 2.1, h: 4, mass: 3500, scale: 1.35, xp: 600, armour: 24, lord: 1, flight: 1, resist: { fire: 0.7 }, soft: [0.8, 0.35, "low"], phases: [0.6, 0.3], moves: [["bite", 7, 0.55, 1.4, 1.1], ["tail", 9, 0.7, 3.2, 1.2], ["breath", 17, 1.0, 6, 1], ["slam", 7.5, 0.9, 4, 1.3], ["takeoff", 60, 0.9, 20, 1]], loot: { scale: 1, dragonheart: 1, fang: 1, gear: 1 } },
  dragonElder: { name: "Elder Dragon", m: "dragonElder", alt: "wyvern", cls: 5, hp: 2300, dmg: 38, sp: 7, r: 2.9, h: 5.6, mass: 9000, scale: 1.95, xp: 2200, armour: 32, lord: 1, flight: 1, resist: { fire: 0.8, dark: 0.3 }, soft: [0.8, 0.35, "low"], phases: [0.66, 0.33], moves: [["bite", 9.5, 0.55, 1.2, 1.1], ["tail", 12.5, 0.7, 2.8, 1.25], ["breath", 24, 1.0, 5, 1.15], ["slam", 10, 0.9, 3.6, 1.4], ["takeoff", 70, 0.9, 17, 1]], loot: { scale: 1, dragonheart: 1, fang: 1, crownshard: 1, gear: 1 } },
  /* a hill with a grievance */
  stoneTitan: { name: "Stone Titan", m: "stoneTitan", alt: "golem", cls: 5, hp: 2000, dmg: 42, sp: 3, r: 2.5, h: 9, mass: 20000, scale: 4.6, xp: 1600, armour: 55, lord: 1, hide: 1, resist: { fire: 0.5, charge: 0.7, blight: 1, cold: 0.3 }, soft: [0.7, 0.62, "back"], phases: [0.66, 0.33], moves: [["slam", 11, 1.2, 2.2, 1.4], ["stomp", 9, 1.0, 4, 1.1], ["sweep", 11, 1.1, 5, 1.1], ["cast:boulder", 50, 1.3, 5, 1.6]], loot: { ore: 1, skyiron: 1, core: 1, crownshard: 1, gear: 1 } }
};
/** What a big group of these is made of: [kind, share]; first of them the one they follow, if there are enough to follow anybody. */
export const HOST = {
  goblin: { king: ["goblinKing", 18], of: [["goblin", 0.7], ["hobgoblin", 0.18], ["goblinShaman", 0.12]] },
  orc: { king: ["twinOrc", 24], of: [["orc", 0.72], ["goblin", 0.2], ["goblinShaman", 0.08]] },
  hollow: { king: ["wraith", 14], of: [["hollow", 0.82], ["knight", 0.18]] },
  spiderling: { king: ["broodmother", 40], of: [["spiderling", 0.95], ["spider", 0.05]] },
  hornet: { king: ["hornetQueen", 30], of: [["hornet", 1]] }, slimelet: { king: ["slimeKing", 40], of: [["slimelet", 0.88], ["slime", 0.12]] }, sapling: { king: ["treant", 24], of: [["sapling", 1]] }, ratling: { of: [["ratling", 1]] }
};
