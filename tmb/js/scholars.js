/* scholars.js — what goes on at the three academies while you are there: the ring that nothing holds up goes round, students try
 * two clouds against each other over the court, somebody at the Whetted School sets fire to straw, and the small train is on time.
 *
 * The lessons are not staged. They are cast like anybody's magic, by parcels.js, with Mercy on them, and what the two clouds
 * become is whatever nature.js says two such clouds become. The buildings are world/academies.js; the books and the people's
 * words are world/academia.js, fetched when the game starts and hung on S.academia for whoever asks. */
import * as THREE from "three"; import { S, on, emit } from "./state.js"; import { hero, me, giveScript, owns, giveXp, refresh, keep } from "./hero.js"; import { scene, Q } from "./gfx.js"; import { paint } from "./paint.js"; import { Geo } from "./mesh.js"; import { L } from "./surfaces.js"; import { places, placeById } from "./world/geo.js"; import { up } from "./world/towns.js";
import { compile, write, reaching } from "./magic/compile.js"; import { PRIMER } from "./magic/primer.js"; import * as par from "./magic/parcels.js"; import { freshState } from "./magic/react.js"; import { TAU } from "./util.js";

const schools = places.filter((p) => p.t === "academy"); let A = null, near = null, props = null, t = 0, next = 3, turn = 0, mat = null;
/** Everything there is to know about the three of them; empty until the words have come. */
export const all = () => A;
export async function init() {
  try { A = await import("./world/academia.js"); } catch (e) { console.warn("[tmb] the libraries are shut:", e.message); return; }
  S.academia = { speak, lesson: (k) => one(LESSON[k]), gossip: (k) => one(GOSSIP[k]), title: (s) => { const b = bookAt(s); return b ? b.title : "a book"; }, cast, A }; for (const q of up.values()) if (q.p.t === "academy") cast(q);
}
const bookAt = (s) => { const p = schools.find((q) => Math.hypot(q.x - s.x, q.z - s.z) < q.r + 20); return A && p ? shelf(p.school)[s.n] : null; };
export const shelf = (k) => (A ? A.BOOKS.filter((b) => b.at === k) : []);
/** Give a school's people their names and what they say. The seventh place is by the library door: the librarian's. */
function cast(q) { const D = A.ACADEMIES[q.p.school]; if (!D) return; const dons = D.folk.filter((f) => f.role === "lecturer"), folk = [...dons.slice(2), ...D.folk.filter((f) => f.role !== "librarian" && f.role !== "lecturer")], lib = D.folk.find((f) => f.role === "librarian"); for (const s of q.spots) if (s.role === "scholar" && s.w >= 0 && !s.who) s.who = s.w === 0 ? Object.assign({ role: D.head.title }, D.head) : s.w === 7 ? lib || folk[0] : s.class || !folk.length ? dons[(s.w - 1) % Math.max(1, dons.length)] || D.head : folk[s.w - 1]; /* past the end of the list they are students like any other: nobody is in two places */ }
/* What is said in class, teacher first, turn about. True, all of it: MAGIC.md is what they are teaching. */
const one = (l) => l[Math.floor(Math.random() * l.length)], LESSON = {
  ring: [["What is a ring?", "A full stop.", "Better than last week."], ["Fire and air in balance. What have we got?", "Warm wind?", "Lightning. Everybody sit further back."], ["Size is how much. Place is which way. So a small Throw at the bottom?", "Goes behind me. A little.", "Good. Do not do it indoors."], ["Two throws, face to face.", "They cancel, and it hangs there.", "And who has paid for both?", "I have."], ["Light and dark, equal parts?", "Nothing at all.", "Null. Nothing at all is much safer."]],
  edge: [["Where is the fire kept?", "In the blade.", "And what opens the door?", "Release.", "And what is left inside?", "...Nothing. I have no fire."], ["He is wet and it is freezing. What do you do?", "Hit him harder?", "Cold first. Then hit him harder."], ["Your page asks nine. Your sword holds seven.", "A better ink?", "Or a shorter page. Say less."], ["What does Brink wait for?", "For me to be nearly dead.", "So we do not test it by ourselves."]],
  work: [["The oven is too hot. Do we make cold?", "No. We make less fire.", "Cheaper, and nobody loses an eyebrow."], ["Why did the bridge fall down?", "Bind ran out.", "And what do we write on every bridge?", "The day it runs out."], ["Taking is cheaper than making. So where does the bath water come from?", "The river.", "And where does it go?", "...I'll find out."], ["Lamps on a strand. One goes dim.", "The others make it up.", "Until?", "Until they are all a bit dim."]]
}, GOSSIP = {
  ring: [["Is a circle the drawing or the closing?", "I have an essay on that.", "Everybody has an essay on that."], ["The ring went backwards on Tuesday.", "It did not.", "Prove it."], ["Have you done the reading?", "I have done some of the reading.", "Which?", "The covers."]],
  edge: [["Again?", "Again.", "My arm has stopped.", "Then the other one."], ["Who won?", "The rain."], ["They say the big sword was full size once.", "It is full size.", "For somebody."]],
  work: [["It has exploded, but usefully.", "How usefully?", "We know where not to stand."], ["Lunch is blue.", "On purpose?", "They're looking into it."], ["The small train was four seconds late.", "Has anyone told the Director?", "The Director is under it."]]
}, SAYS = {
  ring: ["I can draw a perfect ring. I can only do it when nobody is looking.", "They let us out on feast days. We go and look at the lake and argue about whether it is a circle.", "The tower with the brass top is for stars. The stars have not replied.", "If you see two clouds up there, wait. That's the good bit."],
  edge: ["Don't stand behind the straw men. The straw does not stop everything.", "I've been hit by four elements today. I can tell you which.", "First year you learn to fall. Second year you learn why.", "It isn't the swing. It's what you left in the blade last night."],
  work: ["Mind the washing. It's drying itself and it doesn't like to be watched.", "I came to learn about bridges. I have been put on soup.", "Everything's labelled. Not everything's labelled right.", "That's my oven, second from the left. It's the one that sings."]
};
const EDGES_AT = 27; /* the level at which a page of that rank sits easily in a hand (scripts.js, RANK) */
/* She remembers whoever was there (show.js). */ const H_ = () => (hero && hero.flags) || {}; function speak(b) { const w = b.spot.who, l = w && w.says && w.says.length ? w.says : SAYS[b.at.school] || SAYS.ring; if (w && w.name === "Dame Ilse Harrow" && H_().ilse === 1) { H_().ilse = 2; return "You were by the well at Wick. Good. You are still standing. That is the first year done, so we shall begin with the second."; } if (w && w.name === "Dame Ilse Harrow" && hero && hero.lvl >= EDGES_AT && !H_().edges && (owns("everyedge") || giveScript("everyedge"))) { H_().edges = 1; keep(); return "You will be wanting this. It is the one from Wick, and there is no trick in it. A *Noose* of wind, to bring them in. *Many* and *Each*, and they come down in turn. *Vast*, for the last. Draw your own: dawnweave, and golden ink, or the cloth will not have it."; } b.said = b.said == null ? Math.floor(Math.random() * l.length) : (b.said + 1) % l.length; return l[b.said]; }
/** What to read next, as the librarian sees it: the first you have not finished. */
export const nextFor = (k) => shelf(k).find((b) => mark(b.id) >= 0);
export const plaque = (s, p) => { const D = A && A.ACADEMIES[p.school]; return D ? D.plaques[s.n % D.plaques.length] : null; };

/* ---------------- reading ---------------- */
/** How far into a book you are: 0 unopened, n pages, or -1 for read to the end. */
export const mark = (id) => (hero.books && hero.books[id]) || 0;
export const readIn = (k) => shelf(k).filter((b) => mark(b.id) < 0).length;
const FELLOW = { ring: "Mana comes back to you a tenth faster.", edge: "Skin and air both hold a tenth more.", work: "You cast a twelfth quicker." };
/** Turned to page n (from 0). The last page of a book, and the last book of a library, are worth something. */
export function turned(b, n) {
  if (!hero.books) hero.books = {}; const was = mark(b.id); if (was < 0) return ""; if (n < b.pages.length - 1) { hero.books[b.id] = Math.max(was, n + 1); return ""; }
  hero.books[b.id] = -1; giveXp(30 + hero.lvl * 7); let say = ""; if (b.page && PRIMER[b.page] && !owns(b.page)) { giveScript(b.page); say = "Folded into the back cover is a script: " + PRIMER[b.page].page.name + ". The librarian says to keep it."; }
  const k = b.at, D = A.ACADEMIES[k]; if (readIn(k) >= shelf(k).length && !hero.flags["fellow_" + k]) { hero.flags["fellow_" + k] = S.day; hero.free += 2; refresh(); emit("deed", ["Fellow of " + D.name.replace(/^The /, "the "), FELLOW[k], 0]); say = "You have read all of it. " + FELLOW[k]; }
  keep(); return say;
}

/* ---------------- things that move ---------------- */
function build(p) {
  mat = mat || paint({ rim: 0.2 }); const g = p.gates[0] || 0, a = Math.atan2(Math.cos(g), Math.sin(g)), o = { p, a, root: new THREE.Group(), m: [] }; o.root.position.set(p.x, p.y, p.z); o.root.rotation.y = a; const add = (G, f) => { const m = new THREE.Mesh(G.build(), mat); m.castShadow = Q.shadow > 0; o.root.add(m); o.m.push([m, f]); return m; };
  if (p.school === "ring") {
    const G = new Geo(), n = 72, pts = []; for (let i = 0; i <= n; i++) { const b = i / n * TAU; pts.push({ p: [Math.cos(b) * 15, 0, Math.sin(b) * 15], r: 1.05, c: 0xe4e2dc, f: 0.45 }); } G.on(L.ashlar).tube(pts, 8, { up: [0, 1, 0] }); G.on(0); for (let i = 0; i < 36; i++) { const b = i / 36 * TAU, c = Math.cos(b), s = Math.sin(b); G.set(i % 3 ? 0.5 : 0.95); for (const r of [15.62, 14.38]) { const w = i % 3 ? 0.05 : 0.13; G.tube([{ p: [c * r, -0.3, s * r], r: w, c: 0x9fb4ff }, { p: [c * r, 0.35, s * r], r: w, c: 0xcfdcff }], 5); } } G.set(0);
    add(G, (m, T) => { m.position.y = 12.5 + Math.sin(T * 0.35) * 0.3; m.rotation.set(Math.sin(T * 0.11) * 0.05, T * 0.05, Math.cos(T * 0.13) * 0.05); });
  } else if (p.school === "work") {
    const car = (len, c, engine) => { const G = new Geo(); G.on(0).box(-0.17, 0.1, -len / 2, 0.17, 0.16, len / 2, 0x2e2a2a); if (engine) { G.set(0, 0.7).tube([{ p: [0, 0.31, -len / 2 + 0.04], r: 0.13, c: 0x2f6a4a }, { p: [0, 0.31, 0.08], r: 0.13, c: 0x2f6a4a }], 9).ball(0, 0.31, -len / 2 + 0.04, 0.13, 0.13, 0.05, 0xb98a35, 9).cyl(0, 0.4, -len / 2 + 0.14, 0.035, 0.58, 0.05, 0x2e2a2a, 7).ball(0, 0.45, -0.05, 0.05, 0.05, 0.05, 0xb98a35, 7).set(0).box(-0.16, 0.16, 0.08, 0.16, 0.5, len / 2, 0xa83c34).box(-0.19, 0.5, 0.05, 0.19, 0.54, len / 2 + 0.03, 0x2e2a2a).set(1).ball(0, 0.31, -len / 2 - 0.02, 0.04, 0.04, 0.02, 0xffe9b0, 6).set(0); } else { G.box(-0.16, 0.16, -len / 2 + 0.02, 0.16, 0.42, len / 2 - 0.02, c).box(-0.18, 0.42, -len / 2, 0.18, 0.47, len / 2, 0xe8dcc0).set(1.6); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) G.box(s * 0.163 - 0.004, 0.26, -len / 2 + 0.1 + i * 0.19, s * 0.163 + 0.004, 0.37, -len / 2 + 0.23 + i * 0.19, 0xffcf7a); G.set(0); } for (const z of [-len / 2 + 0.13, len / 2 - 0.13]) for (const s of [-1, 1]) G.tube([{ p: [s * 0.15, 0.08, z], r: 0.075, c: 0x3a3a42 }, { p: [s * 0.19, 0.08, z], r: 0.075, c: 0x5a5a62 }], 8); return G; };
    [[0.78, 0, true], [0.66, 0x7a2a3a], [0.66, 0x2f5a7a], [0.66, 0x7a2a3a]].forEach(([l, c, e], i) => add(car(l, c, e), (m, T) => { const s = 1.9, b = T * s / 8.5 - i * 0.092; m.position.set(Math.cos(b) * 8.5, 0.45, 8 + Math.sin(b) * 8.5); m.rotation.y = Math.PI - b; }));
  } else { for (let i = 0; i < 2; i++) { const G = new Geo(); G.on(L.planks).cyl(0, 0, 0, 0.13, 1.7, 0.12, 0x5a3c28, 8).box(-0.95, 1.2, -0.05, 0.95, 1.32, 0.05, 0x6b4a30).box(-0.05, 0.8, -0.8, 0.05, 0.9, 0.8, 0x6b4a30).on(L.thatch).cyl(0, 0.5, 0, 0.24, 1.15, 0.22, 0xe0bc5a, 9); add(G, (m, T) => { m.position.set(i ? 25 : -25, 0, 25); m.rotation.y = T * (i ? 1.3 : -1.1) + Math.sin(T * 0.9 + i) * 0.7; }); } }
  scene.add(o.root); return o;
}
function unbuild() { if (!props) return; scene.remove(props.root); for (const [m] of props.m) m.geometry.dispose(); props = null; }

/* ---------------- lessons ---------------- */
const page = (sig, signs, r) => compile(write("lesson", reaching({ r: r || 0.4, sig, signs: [...signs, ["mercy", 200, 0.7]] }))).root, HANG = [["afar", 0, 1], ["mist", 180, 1], ["bind", 90, 0.5]], made = {}, node = (k, f) => made[k] || (made[k] = f());
const PAIRS = ["fa", "wl", "fw", "ld", "fe", "wa", "le", "we", "df", "dw"], tutor = { kind: "folk", team: 1, name: "a lesson", h: 1.8, r: 0.4, x: 0, y: 0, z: 0, st: freshState(), virt: [], maxHp: 1, hurt() { return 0; }, heal() {} };
function lesson(p, a) {
  const c = Math.cos(a), s = Math.sin(a), at = (u, v) => [p.x + u * c + v * s, p.z - u * s + v * c], put = (n, u, v, y, du, dv, dy) => { const [x, z] = at(u, v), dx = (du || 0) * c + (dv || 0) * s, dz = -(du || 0) * s + (dv || 0) * c, l = Math.hypot(dx, dy || 0, dz) || 1; tutor.x = x; tutor.y = p.y; tutor.z = z; par.run(n, { by: tutor, x, y: p.y + y, z, dx: dx / l, dy: (dy || 0) / l, dz: dz / l || (l === 1 && !dx ? -1 : 0), tx: x, ty: p.y + y, tz: z, out: 0.6, in: 0.6, slot: "air", cosmetic: true }); };
  turn++;
  if (p.school === "ring") { const k = PAIRS[turn % PAIRS.length]; put(node("h" + k[0], () => page(k[0], HANG)), -1.1, 0, 4.6); setTimeout(() => { if (near === p) put(node("h" + k[1], () => page(k[1], HANG)), 1.1, 0, 4.6); }, 1100); return 7.5; }
  if (p.school === "edge") { const i = turn % 6, v = 2 + i * 4, k = turn % 4; put(k === 0 ? node("e0", () => page("f", [["throw", 0, 0.8], ["edge", 90, 0.8]], 0.3)) : k === 1 ? node("e1", () => page([["w", 1.2], ["f", 0.75]], [["throw", 0, 1], ["lance", 180, 1], ["invert", 270, 0.8, 0.5], ["shatter", 90, 0.6]], 0.34)) : k === 2 ? node("e2", () => page("a", [["throw", 0, 1], ["edge", 90, 0.9]], 0.34)) : node("e3", () => page("fa", [["throw", 0, 1], ["lance", 180, 0.8]], 0.3)), -24.8, v, 1.35, -1, 0, 0.02); return 4.2; }
  const k = turn % 3; if (k === 0) put(node("w0", () => page("w", [["afar", 0, 1], ["mist", 180, 1.1], ["bind", 90, 0.6]], 0.42)), -37, -26, 4.4); else if (k === 1) { const T = node("w1", () => page("l", [["afar", 0, 1], ["hold", 180, 1], ["tie", 90, 1], ["bind", 270, 1]], 0.3)); for (const [u, v] of [[-13, 24], [0, 27], [13, 24]]) put(T, u, v, 3.2); } else put(node("w2", () => page("wf", [["afar", 0, 1], ["mist", 180, 0.8], ["bind", 90, 0.4]], 0.34)), 36, -22, 6.5); return 8;
}
export function update(dt, m) {
  t += dt; let p = null; for (const q of schools) if (Math.hypot(q.x - m.x, q.z - m.z) < q.r + 130) p = q; if (p !== near) { near = p; next = 2; if (!p) unbuild(); } if (!p || !up.has(p.id)) return;
  if (props && props.p !== p) unbuild(); props = props || build(p); for (const [o, f] of props.m) f(o, t, dt);
  if (Math.hypot(p.x - m.x, p.z - m.z) > p.r + 25) return; next -= dt; if (next > 0) return; next = lesson(p, props.a);
}
export const clear = () => { unbuild(); near = null; }; on("placeDown", (q) => { if (props && q.p === props.p) unbuild(); }); void placeById; void me;
