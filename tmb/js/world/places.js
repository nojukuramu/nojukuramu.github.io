/* places.js — the continent of Aurel, as somebody who had walked it would tell you.
 *
 * The realms, the towns, the six Blades and the roads between them are written by hand; the farms, ruins,
 * camps and stones that fill the space between are scattered by geo.js from the same seed on every device,
 * so two travellers who trade a code are standing on the same hills. Metres, x east and z south.
 *
 * Pure. */

export const REALMS = {
  hearth: { name: "The Hearthlands", x: -1100, z: 1300, el: "f", lord: "the Hearthwarden", toll: 0, level: 1,
    line: "Wheat, bread and long opinions.", base: 20, hill: 34, mount: 0, mesa: 0.25, wood: 0.32, trees: ["oak", "round", "birch"], grass: [0.42, 0.62, 0.22], soil: [0.55, 0.43, 0.27], roof: 0xb5552f, wall: 0xf0e2c4, wood2: 0x6b4a30, fuel: 0.85 },
  tide: { name: "The Tidewold", x: 2500, z: 2700, el: "w", lord: "the Lockmother", toll: 40, level: 9,
    line: "Where the land has not finished deciding.", base: 11, hill: 24, mount: 0, mesa: 0.15, wood: 0.24, trees: ["willow", "round", "birch"], grass: [0.33, 0.62, 0.36], soil: [0.5, 0.46, 0.33], roof: 0x3f7d8c, wall: 0xe6ecea, wood2: 0x56605a, fuel: 0.45 },
  gale: { name: "Galespire", x: 500, z: -3500, el: "a", lord: "the Kite Council", toll: 90, level: 18,
    line: "Hold on to your hat. Then hold on to your house.", base: 66, hill: 52, mount: 120, mesa: 0.85, wood: 0.16, trees: ["pine", "birch"], grass: [0.5, 0.66, 0.4], soil: [0.52, 0.49, 0.4], roof: 0x6a7fb0, wall: 0xf3efe2, wood2: 0x7a6650, fuel: 0.7 },
  stone: { name: "Stonemarch", x: -3700, z: -1300, el: "e", lord: "the Under-King", toll: 70, level: 14,
    line: "The mountain was here first, and says so.", base: 52, hill: 40, mount: 300, mesa: 0.6, wood: 0.24, trees: ["pine", "pine", "oak"], grass: [0.42, 0.52, 0.28], soil: [0.47, 0.42, 0.36], roof: 0x5d6672, wall: 0xc9beac, wood2: 0x4e3f33, fuel: 0.5 },
  lumen: { name: "Lumenreach", x: 3600, z: -900, el: "l", lord: "the Vigil", toll: 120, level: 24,
    line: "The candles are for you. So are the questions.", base: 27, hill: 42, mount: 30, mesa: 0.45, wood: 0.4, trees: ["gold", "gold", "birch"], grass: [0.62, 0.66, 0.26], soil: [0.6, 0.52, 0.36], roof: 0xd9a83e, wall: 0xfaf6ea, wood2: 0x9a8058, fuel: 0.75 },
  dusk: { name: "The Duskfen", x: -2300, z: 3700, el: "d", lord: "nobody who has said so aloud", toll: 60, level: 28,
    line: "It is not that the lamps go out. It is that something puts them out.", base: 11, hill: 21, mount: 0, mesa: 0.2, wood: 0.5, trees: ["dead", "willow", "dark"], grass: [0.27, 0.4, 0.33], soil: [0.33, 0.31, 0.3], roof: 0x4b3f5e, wall: 0xa9a2a8, wood2: 0x3b3238, fuel: 0.3 },
  scar: { name: "The Scar", x: 850, z: -350, el: "", lord: "no one", toll: 0, level: 34,
    line: "Six swords hold it shut.", base: 36, hill: 26, mount: 0, mesa: 0.7, wood: 0.02, trees: ["dead"], grass: [0.4, 0.36, 0.42], soil: [0.36, 0.31, 0.38], roof: 0x444444, wall: 0x777777, wood2: 0x333333, fuel: 0.1 }
};
export const REALM_IDS = Object.keys(REALMS);
export const SCAR_R = 430;

/* t: city | town | village | academy | abandoned | shrine | tower | landmark. r is the ground levelled for it. */
export const PLACES = [
  { id: "wick", t: "abandoned", name: "Wick", x: -1560, z: 2010, r: 62, line: "Nineteen houses, one bell. The bell is still warm." },
  { id: "corrin", t: "city", name: "Corrin", form: "tiers", sub: "The Hill of Ovens", x: -780, z: 1180, r: 165, line: "Three rings on one hill, and the Hearthwarden on top. It smells of bread from two miles out, and they are insufferable about it." },
  { id: "aldermill", t: "town", name: "Aldermill", x: -1420, z: 1610, r: 92, line: "Three mills, two inns, one feud." },
  { id: "tansy", t: "village", name: "Tansy Green", x: -300, z: 1830, r: 58, line: "Known for its pies. Avoid the question of what kind." },
  { id: "barrowmead", t: "village", name: "Barrowmead", x: -1880, z: 1060, r: 56, line: "Built on graves, politely." },
  { id: "oxley", t: "village", name: "Oxley Ford", x: -640, z: 420, r: 56, line: "The ford has been a bridge for eighty years. Nobody will change the sign." },
  { id: "merrow", t: "city", name: "Merrow", form: "canals", sub: "The City That Floats, Mostly", x: 2760, z: 3160, r: 165, line: "Harbour city of the Tidewold. Half of it floats. The other half pretends not to." },
  { id: "sevenlocks", t: "town", name: "Seven Locks", x: 1690, z: 2350, r: 92, line: "There are five. The other two are a tax matter." },
  { id: "eelhithe", t: "village", name: "Eelhithe", x: 3380, z: 2180, r: 56, line: "Smoked, jellied, stewed, or looking at you." },
  { id: "sallow", t: "village", name: "Sallow Quay", x: 1880, z: 3520, r: 56, line: "Boats go out. Most come back. The bell counts." },
  { id: "vantry", t: "city", name: "Vantry", form: "sky", sub: "The City With Nothing Under It", x: 420, z: -3380, r: 165, line: "It stood on the ground until the Gale Blade went in. Then the ground left. Washing days are regulated by law." },
  { id: "windlass", t: "town", name: "Windlass", x: 980, z: -2360, r: 90, line: "Everything here goes up by rope, gossip included." },
  { id: "kitesend", t: "village", name: "Kitesend", x: -420, z: -4060, r: 54, line: "They fly one kite for everybody who left." },
  { id: "thistlecairn", t: "village", name: "Thistlecairn", x: -560, z: -2450, r: 54, line: "Sheep: four hundred. People: thirty-one. The sheep know." },
  { id: "dunmark", t: "city", name: "Dunmark", form: "bowl", sub: "The City Inside the Mountain", x: -3420, z: -1420, r: 160, line: "The front door of the mountain. The rest of the city is behind it, going down." },
  { id: "hobsanvil", t: "town", name: "Hob's Anvil", x: -2560, z: -520, r: 90, line: "Two hundred hammers. They fall silent only for funerals and soup." },
  { id: "slate", t: "village", name: "Slate", x: -4260, z: -520, r: 54, line: "The roofs are slate, the floors are slate, the mayor is Slate." },
  { id: "undertor", t: "village", name: "Under-Tor", x: -3060, z: -2600, r: 54, line: "The Tor leaned over them for a century. Last spring it straightened up." },
  { id: "solenne", t: "city", name: "Solenne", form: "isle", sub: "The White City", x: 3640, z: -1120, r: 170, line: "Built where the first pillar of dawn stood. No lamp here has gone out in three hundred years. They check." },
  { id: "vespercross", t: "town", name: "Vesper Cross", x: 2500, z: -240, r: 90, line: "Pilgrims, pie-sellers, pickpockets, prayers. In that order from the gate." },
  { id: "honeyfall", t: "village", name: "Honeyfall", x: 3220, z: 560, r: 54, line: "The bees have a vote." },
  { id: "larksrise", t: "village", name: "Lark's Rise", x: 3200, z: -2380, r: 54, line: "Up before everyone, and will tell you." },
  { id: "mirehold", t: "town", name: "Mirehold", form: "stilts", sub: "The Town Under the Dead Trees", x: -2360, z: 3420, r: 92, line: "The only town in the Fen with a wall, and it faces inwards." },
  { id: "lanternrow", t: "village", name: "Lantern Row", x: -1480, z: 3080, r: 54, line: "One street, forty lamps, a rota nobody has ever missed." },
  { id: "hushing", t: "abandoned", name: "Hushing", x: -2950, z: 2560, r: 58, line: "The tables are laid. Nobody has sat down for eleven years, and the soup is still hot." },
  { id: "oldmarrow", t: "abandoned", name: "Old Marrow", x: -1850, z: 4240, r: 56, line: "Every door here was nailed shut from the inside." },
  // the three academies. `school` is their name in academia.js, where what they know is written down
  { id: "a_ring", t: "academy", school: "ring", name: "The Unbroken Ring", sub: "Academy of Pure Magic", x: -750, z: -2030, r: 78, line: "They have been asked what a circle is for. They are still asking what a circle is." },
  { id: "a_edge", t: "academy", school: "edge", name: "The Whetted School", sub: "Academy of Swords and Magic", x: -2410, z: -45, r: 74, line: "Bow on the way in. Bow on the way out. Keep your hands where the wards can see them in between." },
  { id: "a_work", t: "academy", school: "work", name: "The Workaday Institute", sub: "Academy of Useful Magic", x: -370, z: 1550, r: 78, line: "Everything here is a prototype, including lunch." },
  // the six Blades
  { id: "b_f", t: "shrine", el: "f", name: "The Kiln", x: -250, z: 2640, r: 46, line: "The Ember Blade stands here to the hilt, in stone that has never cooled." },
  { id: "b_w", t: "shrine", el: "w", name: "The Drowned Stair", x: 3560, z: 2820, r: 46, line: "Two hundred steps go down to the Tide Blade. A hundred and ninety are under water." },
  { id: "b_a", t: "shrine", el: "a", name: "The Needle's Eye", x: 1320, z: -4150, r: 46, line: "The Gale Blade hums. On a clear day you can hear it in Vantry, and nobody sleeps." },
  { id: "b_e", t: "shrine", el: "e", name: "The Deep Table", x: -3980, z: -2280, r: 46, line: "Whoever laid the Stone Blade on this table meant to come back for it." },
  { id: "b_l", t: "shrine", el: "l", name: "The Unlit Altar", x: 4180, z: -1960, r: 46, line: "The Dawn Blade gives no light at all. The Vigil would rather you did not mention it." },
  { id: "b_d", t: "shrine", el: "d", name: "The Mouth", x: -3020, z: 3180, r: 46, line: "The Dusk Blade. The hollow stand round it in rows, and face it, and do not move." },
  { id: "scar", t: "scar", name: "The Scar", x: 850, z: -350, r: 90, line: "Where the sky was let in." },
  // seen from everywhere: geo.js raises the hill and hollows it out, tree.js grows the rest
  { id: "worldtree", t: "tree", name: "The World Tree", sub: "The One That Was Here First", x: 2060, z: 1120, r: 170, line: "Every map of Aurel is drawn with it in the middle. The land is not that shape. The tree insists." },
  // odds and ends
  { id: "t_ashgrove", t: "tower", name: "Ashgrove Tower", x: -2380, z: 1780, r: 26, line: "A scholar lived here until the argument." },
  { id: "t_gull", t: "tower", name: "The Gull Light", x: 4180, z: 1960, r: 26, line: "It still turns. There is no longer a mechanism." },
  { id: "t_sable", t: "tower", name: "Sable Watch", x: -1020, z: 3820, r: 26, line: "Built to watch the Fen. Somebody has turned the chair round." },
  { id: "t_crown", t: "tower", name: "Crown of Hale", x: -160, z: -3000, r: 26, line: "The highest room in Aurel. The guest book has six names." }
];
export const ROADS = [
  ["wick", "aldermill"], ["aldermill", "corrin"], ["corrin", "oxley"], ["corrin", "tansy"], ["aldermill", "barrowmead"], ["tansy", "b_f"], ["tansy", "sevenlocks"], ["oxley", "hobsanvil"],
  ["oxley", "scar"], ["sevenlocks", "merrow"], ["sevenlocks", "sallow"], ["merrow", "eelhithe"], ["merrow", "b_w"], ["merrow", "sallow"], ["eelhithe", "honeyfall"], ["honeyfall", "vespercross"],
  ["vespercross", "solenne"], ["vespercross", "scar"], ["solenne", "larksrise"], ["solenne", "b_l"], ["larksrise", "windlass"], ["windlass", "vantry"], ["windlass", "scar"], ["vantry", "kitesend"], ["vantry", "b_a"],
  ["kitesend", "thistlecairn"], ["thistlecairn", "undertor"], ["thistlecairn", "windlass"], ["undertor", "dunmark"], ["dunmark", "hobsanvil"], ["dunmark", "slate"], ["dunmark", "b_e"], ["hobsanvil", "barrowmead"],
  ["wick", "lanternrow"], ["lanternrow", "mirehold"], ["mirehold", "hushing"], ["mirehold", "oldmarrow"], ["hushing", "b_d"], ["tansy", "lanternrow"], ["barrowmead", "t_ashgrove"], ["lanternrow", "t_sable"], ["merrow", "t_gull"], ["thistlecairn", "t_crown"], ["thistlecairn", "a_ring"], ["hobsanvil", "a_edge"], ["corrin", "a_work"], ["a_work", "tansy"]
];
/* Rivers run in valleys down to the sea's own level, so there is one surface of water in the world and everything
   that swims, freezes or splashes asks one question of it. */
export const RIVERS = [
  { name: "the Corrin Water", w: 9, pts: [[-2650, -1250], [-2050, -420], [-1420, 260], [-1080, 760], [-480, 980], [160, 1500], [860, 1900], [1420, 2440], [2160, 2760], [2900, 3560], [3300, 4900]] },
  { name: "the Lantern", w: 7, pts: [[900, 260], [1500, 560], [2100, 480], [2760, 160], [3500, 260], [4300, 120], [5600, 260]] },
  { name: "the Hush", w: 8, pts: [[-2900, 1500], [-2680, 2300], [-2020, 2820], [-1880, 3420], [-2700, 4100], [-2900, 5400]] },
  { name: "the Kitestring", w: 6, pts: [[420, -3380], [880, -2960], [1700, -2900], [2300, -3700], [2700, -5200]] },
  { name: "the Slatewater", w: 6, pts: [[-3000, -900], [-3500, -200], [-4300, 200], [-5400, 260]] },
  { name: "the Undertow", w: 7, pts: [[-1700, -1500], [-900, -1300], [-500, -1800], [-900, -2700], [-1500, -3400], [-1700, -5000]] },
  { name: "the Goldwash", w: 6, pts: [[2300, -1300], [2900, -1500], [3640, -1120], [4300, -900], [5600, -1100]] },
  { name: "the Barrow", w: 5, pts: [[-1080, 760], [-1650, 640], [-2300, 1300], [-2900, 1500]] },
  { name: "the Little Tansy", w: 5, pts: [[-1200, 2350], [-620, 2250], [-80, 2150], [560, 2300], [1100, 2900], [1000, 4600]] }
];
/* Ranges: lines of mountain that cross the country and give every horizon something to be. [height, half-width] */
export const RANGES = [
  { name: "The Spine of Aurel", h: 190, w: 420, pts: [[-2500, -900], [-1700, -650], [-1000, -900], [-300, -1300], [300, -1150]] },
  { name: "The Dragonback", h: 165, w: 330, pts: [[1500, -1900], [2000, -1300], [2100, -700], [1750, -250]] },
  { name: "The Tithe Hills", h: 95, w: 340, pts: [[-2450, 900], [-2300, 1500], [-1900, 1750], [-1750, 2350]] },
  { name: "The Saltback", h: 120, w: 260, pts: [[3000, 1200], [3500, 1450], [4200, 1300], [4700, 700]] },
  { name: "The Drowned Range", h: 105, w: 280, pts: [[600, 3300], [1100, 3600], [1300, 4100]] },
  { name: "The Hale Wall", h: 170, w: 300, pts: [[-900, -3800], [-100, -4500], [900, -4650]] },
  { name: "The Gravediggers", h: 80, w: 240, pts: [[-3500, 2300], [-3300, 2900], [-3600, 3500]] },
  { name: "The Bellows", h: 110, w: 260, pts: [[100, 700], [500, 1000], [900, 1300]] }
];
/* Lakes: [id in lore.js, x, z, radius]. */
export const LAKE_AT = [["mirror", -1100, -2150, 150], ["ember", -620, 2780, 105], ["sister", 1250, 1450, 120], ["sister", 1540, 1330, 90], ["tarn", -4050, -1750, 100], ["glass", 2700, -1750, 135], ["ember", -2150, 760, 85], ["tarn", 1450, -3500, 110]];

/* ---------------- names for what is scattered ---------------- */
export const FARM_NAMES = ["Hobb's", "Widow Tarn's", "Low Acre", "Pickle's", "Long Furrow", "Muckle", "Sunday", "Crooked Gate", "Old Bess", "Turnip End", "Fennimore's", "Third Try", "Goose Hill", "Nettlebed", "Marl"];
export const RUIN_NAMES = ["Fallen Chantry", "Kingless Hall", "Broken Tooth", "The Counting House", "Sister Stones", "Vell's Folly", "Roofless Inn", "The Quiet Court", "Hollow Chapel", "Cinder Keep", "The Long Room", "Saint Nobody's", "Bride's Gate", "The Unfinished Wall"];
export const CAMP_NAMES = ["Red Kettle", "Magpie", "Knuckle", "Tinker's Shame", "Rust", "Last Coin", "Weasel", "Gallows Tree", "Three Fingers", "Honest Tom's"];
