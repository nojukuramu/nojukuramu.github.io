/* pages.js: what the site shows, apart from how it shows it. The marks are outlines traced for print, nothing here can read one.
 *
 * six: [element, colour, outline, one line]. book: a page a circle, each mark an outline in the order a hand draws it. */
window.TMB_SITE = {
  six: [
    { id: "f", name: "Fire", colour: "#ff7a2e", line: "Burns, melts, boils.", d: "M0.0 -10.0L9.5 7.5L-9.5 7.5L0.0 -10.0" },
    { id: "w", name: "Water", colour: "#3aa8ff", line: "Weight that flows.", d: "M-9.5 -7.5L9.5 -7.5L0.0 10.0L-9.5 -7.5" },
    { id: "a", name: "Air", colour: "#6fe3bd", line: "No weight, all push.", d: "M0.0 -10.0L9.5 7.5L-9.5 7.5L0.0 -10.0M-8.5 1.2L8.5 1.2" },
    { id: "e", name: "Earth", colour: "#c79a56", line: "Heavy. It stays.", d: "M-9.5 -7.5L9.5 -7.5L0.0 10.0L-9.5 -7.5M-8.5 -1.2L8.5 -1.2" },
    { id: "l", name: "Light", colour: "#ffd65c", line: "Mends the living.", d: "M0.0 -10.0L0.0 10.0M-8.7 -5.0L8.7 5.0M-8.7 5.0L8.7 -5.0" },
    { id: "d", name: "Dark", colour: "#9a6bff", line: "The pull of absence.", d: "M5.8 -8.1L3.9 -9.2L1.8 -9.8L-0.4 -10.0L-2.5 -9.7L-4.6 -8.9L-6.4 -7.7L-7.9 -6.1L-9.0 -4.3L-9.8 -2.2L-10.0 -0.0L-9.8 2.2L-9.1 4.2L-7.9 6.1L-6.4 7.7L-4.6 8.9L-2.6 9.7L-0.4 10.0L1.8 9.8L3.9 9.2L5.8 8.2L1.1 7.6L-0.6 6.7L-2.0 5.4L-3.1 3.7L-3.8 1.9L-4.0 0.0L-3.8 -1.9L-3.1 -3.7L-2.0 -5.3L-0.6 -6.6L1.1 -7.6L3.0 -8.1" },
  ],
  book: [
    { name: "Lantern", el: "l", lore: "The first thing any mother draws.", says: [["Light","It is light."],["Orbit","It circles me."],["Bind","For a long while."],["Mercy","It harms nobody I like."]],
      marks: [["ring",0,0,36],["sig","Light","M0.0 -10.8L0.0 10.8M-9.4 -5.4L9.4 5.4M-9.4 5.4L9.4 -5.4"],["sign","Orbit","M4.8 -30.6L3.8 -31.7L2.6 -32.5L1.3 -33.0L-0.2 -33.2L-1.6 -32.9L-2.9 -32.4L-4.1 -31.5L-5.0 -30.4L-5.6 -29.0L-5.8 -27.6L-5.7 -26.2L-5.2 -24.8L-4.4 -23.6L-3.3 -22.6L-2.1 -21.9L-0.7 -21.6L0.8 -21.6L2.2 -22.0L3.5 -22.7L4.5 -23.7"],["sign","Bind","M0.0 27.4L2.7 29.9L5.3 32.0L7.6 33.1L9.6 33.1L11.0 32.0L11.9 29.9L12.2 27.4L11.9 24.8L11.0 22.8L9.6 21.6L7.6 21.6L5.3 22.8L2.7 24.8L0.0 27.4L-2.7 29.9L-5.3 32.0L-7.6 33.1L-9.6 33.1L-11.0 32.0L-11.9 29.9L-12.2 27.4L-11.9 24.8L-11.0 22.8L-9.6 21.6L-7.6 21.6L-5.3 22.8L-2.7 24.8L0.0 27.4"],["sign","Mercy","M27.4 4.1L24.1 0.6L23.3 -1.5L24.6 -3.4L26.3 -3.2L27.4 -1.5L28.4 -3.2L30.1 -3.4L31.4 -1.5L30.6 0.6L27.4 4.1"],["sign","Mercy","M-27.4 4.1L-30.6 0.6L-31.4 -1.5L-30.1 -3.4L-28.4 -3.2L-27.4 -1.5L-26.3 -3.2L-24.6 -3.4L-23.3 -1.5L-24.1 0.6L-27.4 4.1"]] },
    { name: "Fireball", el: "f", lore: "Every village has a wall with a scorch on it, and a story about whose fault it was.", says: [["Fire","It is fire."],["Throw","Send it where I look."],["Burst","When it lands, all of it at once."]],
      marks: [["ring",0,0,50],["sig","Fire","M0.0 -15.0L14.2 11.2L-14.2 11.2L0.0 -15.0"],["sign","Throw","M0.0 -29.5L0.0 -46.5M-5.1 -41.0L0.0 -46.5L5.1 -41.0"],["sign","Burst","M0.0 29.5L5.0 44.9L-8.1 35.4L8.1 35.4L-5.0 44.9L0.0 29.5"]] },
    { name: "Quench", el: "w", lore: "Carried by every thatcher in the Hearthlands.", says: [["Water","It is water."],["Throw","Send it where I look."],["Burst","When it lands, let go."]],
      marks: [["ring",0,0,50],["sig","Water","M-14.2 -11.2L14.2 -11.2L0.0 15.0L-14.2 -11.2"],["sign","Throw","M0.0 -29.5L0.0 -46.5M-5.1 -41.0L0.0 -46.5L5.1 -41.0"],["sign","Burst","M0.0 29.5L5.0 44.9L-8.1 35.4L8.1 35.4L-5.0 44.9L0.0 29.5"]] },
    { name: "Gust", el: "a", lore: "Opens doors. Also closes arguments.", says: [["Air","It is air."],["Throw","Send it where I look."],["Mist","Spread it wide."]],
      marks: [["ring",0,0,50],["sig","Air","M0.0 -15.0L14.2 11.2L-14.2 11.2L0.0 -15.0M-12.8 1.8L12.8 1.8"],["sign","Throw","M0.0 -29.5L0.0 -46.5M-5.1 -41.0L0.0 -46.5L5.1 -41.0"],["sign","Mist","M-8.5 34.6L-7.1 33.4L-5.7 32.5L-4.2 32.2L-2.8 32.5L-1.4 33.4L0.0 34.6L1.4 35.8L2.8 36.7L4.3 37.0L5.7 36.7L7.1 35.8L8.5 34.6M-8.5 41.4L-7.1 40.2L-5.7 39.3L-4.2 39.0L-2.8 39.3L-1.4 40.2L0.0 41.4L1.4 42.6L2.8 43.5L4.3 43.8L5.7 43.5L7.1 42.6L8.5 41.4"]] },
    { name: "Mending", el: "l", lore: "Light put away where it is needed. It does not hurry.", says: [["Light","It is light."],["Vessel","Put it inside me."]],
      marks: [["ring",0,0,55],["sig","Light","M0.0 -16.5L0.0 16.5M-14.4 -8.3L14.4 8.3M-14.4 8.3L14.4 -8.3"],["sign","Vessel","M-7.9 -50.7L0.0 -41.3L0.0 -32.9M7.9 -50.7L0.0 -41.3"]] },
    { name: "Stone Wall", el: "e", lore: "Half of Stonemarch stands on walls that were only meant to last the night.", says: [["Earth","It is stone."],["Wall","Stand it up, across the way."],["Bind","And keep it standing."]],
      marks: [["ring",0,0,55],["sig","Earth","M-15.7 -12.4L15.7 -12.4L0.0 16.5L-15.7 -12.4M-14.0 -2.0L14.0 -2.0"],["sign","Wall","M-8.4 34.3L8.4 34.3M-8.4 41.8L8.4 41.8M-8.4 49.3L8.4 49.3"],["sign","Bind","M41.8 -0.0L43.9 1.9L45.9 3.5L47.6 4.4L49.1 4.4L50.2 3.5L50.9 1.9L51.2 -0.0L50.9 -1.9L50.2 -3.5L49.1 -4.4L47.6 -4.4L45.9 -3.5L43.9 -1.9L41.8 -0.0L39.7 1.9L37.7 3.5L36.0 4.4L34.5 4.4L33.4 3.5L32.7 1.9L32.5 -0.0L32.7 -1.9L33.4 -3.5L34.5 -4.4L36.0 -4.4L37.7 -3.5L39.7 -1.9L41.8 -0.0"],["sign","Bind","M-41.8 0.0L-39.7 1.9L-37.7 3.5L-36.0 4.4L-34.5 4.4L-33.4 3.5L-32.7 1.9L-32.5 0.0L-32.7 -1.9L-33.4 -3.5L-34.5 -4.4L-36.0 -4.4L-37.7 -3.5L-39.7 -1.9L-41.8 0.0L-43.9 1.9L-45.9 3.5L-47.6 4.4L-49.1 4.4L-50.2 3.5L-50.9 1.9L-51.2 0.0L-50.9 -1.9L-50.2 -3.5L-49.1 -4.4L-47.6 -4.4L-45.9 -3.5L-43.9 -1.9L-41.8 0.0"],["ring",0,68.2,16.5],["sign","Afar","M-6.2 62.0L6.2 74.4M6.2 62.0L-6.2 74.4"]] },
  ],
  blades: [
    { el: "f", short: "Ember", name: "The Ember Blade", place: "The Kiln", where: "It stands to the hilt in stone that has never cooled.", lore: "It is warm to hold, always, the way a hand is.", keeper: "Cinder-Warden Ysolde", keeps: "She lit the first oven in Corrin. She has not been warm since." },
    { el: "w", short: "Tide", name: "The Tide Blade", place: "The Drowned Stair", where: "Two hundred steps go down to it. A hundred and ninety are under water.", lore: "It pulls, gently, twice a day.", keeper: "The Lockmother's Son", keeps: "He went down two hundred steps to say goodbye to it." },
    { el: "a", short: "Gale", name: "The Gale Blade", place: "The Needle's Eye", where: "On a clear day you can hear it in Vantry, and nobody sleeps.", lore: "Not all of them were swords. Orsolay kept that quiet.", keeper: "Hale, Who Was Brave", keeps: "He found out who could draw the sword. It was him." },
    { el: "e", short: "Stone", name: "The Stone Blade", place: "The Deep Table", where: "Whoever laid it on this table meant to come back for it.", lore: "You do not lift it. It agrees to come.", keeper: "The Under-King's Shadow", keeps: "The king went up to look at the sky. This is what stayed." },
    { el: "l", short: "Dawn", name: "The Dawn Blade", place: "The Unlit Altar", where: "It gives no light at all. The Vigil would rather you did not mention it.", lore: "It was never holding light.", keeper: "Sister Unlit", keeps: "She asked her question aloud. The altar answered." },
    { el: "d", short: "Dusk", name: "The Dusk Blade", place: "The Mouth", where: "The hollow stand round it in rows, and face it, and do not move.", lore: "One of the two is always a little behind the other, as if listening.", keeper: "Bettany", keeps: "She only ever went back for the lamp." }
  ],
  towns: [
    { id: "corrin", name: "Corrin", sub: "The Hill of Ovens", line: "Three rings on one hill. It smells of bread from two miles out, and they are insufferable about it." },
    { id: "vantry", name: "Vantry", sub: "The City With Nothing Under It", line: "It stood on the ground until the Gale Blade went in. Then the ground left. Washing days are regulated by law." },
    { id: "merrow", name: "Merrow", sub: "The City That Floats, Mostly", line: "Half of it floats. The other half pretends not to." },
    { id: "dunmark", name: "Dunmark", sub: "The City Inside the Mountain", line: "The front door of the mountain. The rest of the city is behind it, going down." },
    { id: "solenne", name: "Solenne", sub: "The White City", line: "No lamp here has gone out in three hundred years. They check." },
    { id: "mirehold", name: "Mirehold", sub: "The Town Under the Dead Trees", line: "The only town in the Fen with a wall, and it faces inwards." }
  ],
  beasts: [
    { id: "dragon", name: "Dragon", line: "Climb it, if you like. It will notice.", colour: "#d8482a" },
    { id: "stoneTitan", name: "Stone Titan", line: "A hill until it stands up.", colour: "#a99a86" },
    { id: "wraith", name: "Wraith", line: "Somebody, once. Now only the cold of them.", colour: "#6a7ad0" },
    { id: "treant", name: "Treant", line: "It was here before the road.", colour: "#6f9a4a" },
    { id: "wyvern", name: "Wyvern", line: "Smaller than a dragon, and touchy about it.", colour: "#7a68c8" },
    { id: "goblinKing", name: "Goblin King", line: "Elected. Loudly.", colour: "#b0a03a" }
  ],
  shots: [
    { id: "duo", alt: "The two travellers look out over Vantry" },
    { id: "circle", alt: "A circle of fire drawn on the air" },
    { id: "titan", alt: "A stone titan wades across a lake at dawn" },
    { id: "her", alt: "The adept at the edge of the city with nothing under it" },
    { id: "islands", alt: "A dragon of fire among the floating islands of Vantry" },
    { id: "scar", alt: "A dragon breathes fire over the bearers" },
    { id: "road", alt: "The two travellers on the road at sunset" },
    { id: "smith", alt: "Orsolay at her anvil, and the Blades behind her" },
    { id: "him", alt: "The newcomer in the last of the sun" }
  ]
};
