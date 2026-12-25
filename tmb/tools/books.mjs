/* books.mjs — are the libraries whole, and are they true?   node tools/books.mjs   (-v lists every book, and phrases used twice)
 *
 * Three academies, fourteen books each: how many pages, how long, which circles they draw and teach, no two alike, and no
 * sentence turning up in two books unless somebody is quoting. Then the figures the scholars are proudest of are worked
 * out again from the game's own laws, so that a change to the magic which makes a liar of a book is noticed here. */
const root = new URL("../", import.meta.url), imp = (p) => import(new URL(p, root)), verbose = process.argv.includes("-v");
const { ACADEMIES, BOOKS } = await imp("js/world/academia.js"), { PRIMER } = await imp("js/magic/primer.js"), { compile, write } = await imp("js/magic/compile.js"), { substance } = await imp("js/magic/substance.js");
let good = 0, bad = 0; const ok = (v, t) => { if (v) good++; else { bad++; console.log("  FAIL " + t); } }, str = (s) => typeof s === "string" && s.trim().length > 0, words = (s) => s.split(/\s+/).filter(Boolean).length;
const OWN = { ring: "latefire", edge: "splinter", work: "tieline" }, AT = Object.keys(OWN), KINDS = ["treatise", "primer", "journal", "letters", "dispute", "manual", "minutes", "songbook", "index"];
const plain = (s, where) => { ok(!/[\u{1F000}-\u{1FAFF}\u{2190}-\u{21FF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}]/u.test(s), where + " has a glyph in it"); ok(!/[<>`&]|\.{4}|  /.test(s), where + " has something in it that is not plain text"); for (const line of s.split("\n")) ok((line.match(/\*/g) || []).length % 2 === 0, `${where} has a stray *: ${line.slice(0, 50)}`); };

/* the houses */
ok(Object.keys(ACADEMIES).join() === AT.join(), "three academies: ring, edge, work"); const met = new Set();
for (const k of AT) { const a = ACADEMIES[k]; for (const q of ["name", "sub", "motto", "line", "founder", "story"]) { ok(str(a[q]), k + " wants a " + q); plain(a[q], k + " " + q); }
  const n = a.story.split(/[.!?]+\s/).length; ok(n >= 3 && n <= 6, `${k}'s story is a few sentences, not ${n}`); ok(str(a.head.name) && str(a.head.title) && a.head.says.length >= 5, k + " has a head who says five things"); ok(a.folk.length === 7, k + " has seven people"); ok(a.plaques.length === 10, k + " has ten plaques");
  for (const f of [a.head, ...a.folk]) { ok(str(f.name) && (f === a.head || str(f.role)) && f.says.length >= 3, `${k}: ${f.name} has a role and three lines`); ok(!met.has(f.name), f.name + " is in two places"); met.add(f.name); f.says.forEach((s) => plain(s, f.name)); } for (const p of a.plaques) { ok(p.length === 2 && p.every(str) && p[1].length < 260, `${k}: plaque ${p[0]}`); p.forEach((s) => plain(s, "plaque " + p[0])); } }

/* the shelves */
const ids = new Set(), titles = new Set(); let pages = 0, all = 0;
for (const b of BOOKS) { const n = b.id; ok(/^(ring|edge|work)_\d\d$/.test(n) && n.startsWith(b.at + "_"), n + " is shelved where it says"); ok(!ids.has(n), n + " twice"); ids.add(n); ok(str(b.title) && !titles.has(b.title), n + " has a title of its own"); titles.add(b.title); ok(str(b.by), n + " has an author"); ok(KINDS.includes(b.kind), `${n}: kind ${b.kind}`); ok(str(b.blurb) && b.blurb.length < 90, `${n}: blurb of ${b.blurb && b.blurb.length}`); ok(b.year === undefined || (str(b.year) && b.year.length < 24), n + ": year"); for (const s of [b.title, b.by, b.blurb]) plain(s, n);
  ok(b.pages.length >= 4 && b.pages.length <= 8, `${n} has ${b.pages.length} pages`); b.pages.forEach((p, i) => { const w = words(p); all += w; pages++; ok(w >= 90 && w <= 170, `${n} page ${i + 1} has ${w} words`); plain(p, `${n} page ${i + 1}`); });
  if (b.page) { ok(!!PRIMER[b.page] || Object.values(OWN).includes(b.page), `${n} teaches ${b.page}, which nobody has drawn`); ok(!PRIMER[b.page] || PRIMER[b.page].tier <= 3, `${n} teaches ${b.page}, which is too grand for a library`); ok((b.fig || []).some((f) => f.page === b.page), `${n} teaches ${b.page} and does not show it`); }
  for (const f of b.fig || []) { ok(Number.isInteger(f.on) && f.on >= 0 && f.on < b.pages.length, `${n}: a figure on page ${f.on}`); ok(!!PRIMER[f.page] || Object.values(OWN).includes(f.page), `${n} shows ${f.page}, which nobody has drawn`); ok(str(f.cap) && f.cap.length < 130, `${n}: a caption`); plain(f.cap, n); } }
ok(BOOKS.length === 42, BOOKS.length + " books, not 42"); const taught = BOOKS.filter((b) => b.page).map((b) => b.page); ok(new Set(taught).size === taught.length, "no circle is taught twice");
for (const k of AT) { const l = BOOKS.filter((b) => b.at === k); ok(l.length === 14, `${k} has ${l.length} books`); ok(new Set(l.map((b) => b.kind)).size >= 5, k + " has books of several kinds"); const t = l.filter((b) => b.page).map((b) => b.page); ok(t.length === 4 && t.includes(OWN[k]), `${k} teaches three circles and its own: ${t}`); }
ok(BOOKS.filter((b) => b.fig).length >= 21, "half the books have a drawing in them");

/* nobody says what somebody else has said, unless they are quoting */
const QUOTED = ["what it does to people is not done by heat", "it has been observed that persons at a distance are affected", "take what fire is near here and put it in me"];
const clean = (s) => s.toLowerCase().replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim(), said = new Map(), opens = new Map(), runs = new Map();
for (const b of BOOKS) { const o = clean(b.pages[0]).split(" ").slice(0, 4).join(" "); ok(!opens.has(o), `${b.id} opens like ${opens.get(o)}: ${o}`); opens.set(o, b.id);
  for (const p of b.pages) { for (const s of p.split(/[.!?\n]+/).map(clean)) if (words(s) >= 6 && !QUOTED.includes(s)) { const was = said.get(s); ok(!was || was === b.id, `${b.id} and ${was} both say: ${s}`); said.set(s, b.id); }
    const w = clean(p).split(" "); for (let i = 0; i + 6 <= w.length; i++) { const k = w.slice(i, i + 6).join(" "); if (!runs.has(k)) runs.set(k, new Set()); runs.get(k).add(b.id); } } }

/* are the scholars right? */
const T = (m) => substance(m).T, name = (m) => substance(m).name, page = (sig, signs, o) => compile(write("", Object.assign({ r: 0.5, sig, signs }, o))), about = (v, w, by, t) => ok(Math.abs(v - w) <= by, `the books say ${w} for ${t}, and it is ${Math.round(v * 100) / 100}`), hund = (a, b, n) => ({ [a]: (100 - n) / 100, [b]: n / 100 });
ok(!substance(hund("e", "f", 38)).molten && substance(hund("e", "f", 39)).molten, "stone runs at thirty-nine parts of fire"); ok(name(hund("w", "f", 16)) === "water" && name(hund("w", "f", 17)) === "steam", "water boils at seventeen"); ok(!substance({ w: 0.93, f: -0.07 }).frozen && substance({ w: 0.92, f: -0.08 }).frozen, "and freezes at eight turned over"); about(T({ f: 0.5, w: 0.5 }), 410, 2, "half fire, half water"); about(T({ f: 0.2, e: 0.8 }), 260, 2, "an oven"); about(T({ f: 0.1, w: 0.9 }), 65, 2, "an egg"); about(T({ f: 0.5, a: 0.5 }), 20, 1, "lightning");
ok(substance({ f: 1, a: 0.54 }).charge === 0 && substance({ f: 1, a: 0.6 }).charge > 0 && substance({ f: 1, a: 0.88 }).heat < 0.11, "eleven to twenty, and twenty-two to twenty-five");
for (const [e, kg, v] of [["e", 25, 11], ["w", 10, 17], ["d", 3.5, 29], ["f", 1, 55], ["a", 0.5, 77], ["l", 0.3, 95]]) { const N = page(e, [["throw", 0, 1]]).root; about(N.mass, kg, kg * 0.12, "the weight of " + e); about(N.speed, v, 1, "the speed of " + e); }
for (const [k, c] of [["wall", 32], ["eater", 34], ["spark", 22], ["meteor", 95], ["regrowth", 52], ["lifeline", 45], ["feather", 14], ["leapfire", 11], ["ember", 11], ["mending", 12], ["haste", 15], ["quench", 14], ["lantern", 15], ["latefire", 26], ["splinter", 22.7], ["tieline", 20]]) if (PRIMER[k]) about(compile(PRIMER[k].fair).cost, c, 0.9, "the price of " + k); for (const [k, s] of [["flameblade", 3.6], ["ember", 5], ["lifeline", 5.6]]) about(compile(PRIMER[k].page).strain, s, 0.05, "the strain of " + k);
about(page("f", [["vessel", 0, 1], ["take", 180, 1]]).cost, 4, 0.1, "eating a fire"); about(page("fa", [["vessel", 0, 1]]).strain, 3.2, 0.05, "lightning in plain iron"); about(page("w", [["afar", 0, 1], ["mist", 180, 1.5]]).cost, 11, 0.2, "a wide wet mist"); about(page("e", [["vessel", 0, 1], ["bind", 180, 1]]).root.life, 36, 0.1, "one Bind indoors"); about(page("e", [["afar", 0, 1], ["wall", 180, 1], ["bind", 90, 1]]).root.life, 10.5, 0.1, "one Bind outdoors");

if (verbose) { for (const b of BOOKS) console.log(b.id.padEnd(8), b.kind.padEnd(9), String(b.pages.length).padEnd(2), (b.page || "").padEnd(9), b.title); console.log([...runs].filter(([, s]) => s.size > 1).map(([k, s]) => `  ${s.size}x ${k}  (${[...s].join(" ")})`).join("\n")); }
console.log(`${BOOKS.length} books, ${pages} pages, ${all} words`); console.log(`${good} good, ${bad} bad`); process.exit(bad ? 1 : 0);
