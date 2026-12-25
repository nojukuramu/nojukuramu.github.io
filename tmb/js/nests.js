/* nests.js — what goes on in a den, whether or not anybody has paid you to stop it.
 *
 * Dens are places (geo.js sites of type "nest", built by world/dens.js). They are always there; a guild notice only tells
 * you about one you could have walked into. Each keeps its own state while it stands up around you:
 *   quiet    some sleep, some stand about, some walk the edge
 *   alarm    one of them has a horn. Get to them first, or everybody is awake and more come out of the ground
 *   leader   when the ground has no more to give, or enough of them are down, what they were all afraid of comes out
 *   clear    smoke, silence, a hoard. Nobody lives there again for a few days
 * A burrow can be stopped with stone or burned with fire, or by hand if you are let alone for a moment: what was still down
 * it stays there. Left alone, a den grows bolder by a rank and the roads round it hear about it.
 *
 * Kept in the hero's guild papers (hero.guild), which are saved whole: dens { id: { d day cleared, f day first seen, n times } } and
 * beasts { kind: { n killed, met day } }. With a friend, the host's machine runs the den (it runs the creatures too) and
 * tells the others what state it is in, on the bus as "denSay" / "denHeard" (net.js carries them). */
import { S, on, emit } from "./state.js"; import * as foes from "./foes.js"; import { hero, giveCoin, giveXp, giveMat, give } from "./hero.js"; import * as I from "./items.js"; import { sites, siteById, height } from "./world/geo.js"; import { scene, Q } from "./gfx.js"; import { makeFigure, randomLook } from "./people.js"; import { makeBeast, poseBeast } from "./beasts.js"; import { pose } from "./pose.js"; import { mote, puff } from "./magic/magicfx.js"; import { substance } from "./magic/substance.js"; import { mulberry, hashStr, clamp, smooth, turnTo, TAU } from "./util.js";

export const CLASSES = ["E", "D", "C", "B", "A", "S"], LEVEL = [2, 8, 16, 26, 37, 47];
/* Who lives where, by how bad it is. small: the many; big: one in five; boss by class, two of them if it says so; swarm: how many more than usual.
   Kinds that this build has not got fall back along the list. */
export const DEN = {
  goblin: { name: "Goblin Warren", small: ["goblin"], big: ["hobgoblin", "goblinShaman", "goblin"], boss: [["hobgoblin", "goblin"], ["goblinKing", "hobgoblin", "goblin"]], names: ["Gristle", "Old Nibs", "King Pockets", "Her Majesty Mud", "Grandfather Knife"], day: 1, wake: "A horn. The whole warren heard it.", captives: 2 },
  slime: { name: "Slime Grotto", small: ["slime"], big: ["slimeBig", "slime"], boss: [["slimeBig", "slime"], ["slimeKing", "slimeBig", "slime"], ["slimeSovereign", "slimeKing", "slime"]], names: ["The Puddle", "Grandmother Ooze", "What the Well Was For", "The Tide in the Hole"], wake: "The ground shivers. All of it.", swarm: 1.3 },
  spider: { name: "Web Hollow", small: ["spiderling", "spiderling", "spider", "bat"], big: ["spider", "bat"], boss: [["spider", "gaunt"], ["broodmother", "spider", "gaunt"]], names: ["Auntie", "The Seamstress", "Nine Hundred Mothers", "Mistress Hush"], wake: "Every thread in the hollow is humming.", swarm: 1.4, how: "cocoon", captives: 2 },
  hornet: { name: "Hornet Comb", small: ["hornet", "bat"], big: ["hornet", "bat"], boss: [["hornetQueen", "wyvern"]], names: ["The Yellow Lady", "Queen Awl", "The Hum", "Her Sharpness"], wake: "The hum goes up a note. Then another.", swarm: 1.4 },
  orc: { name: "Orc War Camp", small: ["orc", "goblin", "bandit"], big: ["ogre", "orc", "knight"], boss: [["orc", "knight"], ["ogre", "knight"], ["twinOrc", "knight"]], duo: 3, names: ["Bruk", "Harrow", "Mother Anvil", "Captain Gutter"], day: 1, wake: "Drums. You feel them in your teeth.", how: "iron", captives: 2, swarm: 0.75 },
  undead: { name: "Barrow", small: ["hollow"], big: ["wraith", "knight", "hollow"], boss: [["knight", "hollow"], ["wraith", "knight"], ["knight"]], names: ["The Lord Below", "King Nobody", "Who Was Buried Standing", "Her Last Husband"], day: 1, wake: "Under your feet, somebody knocks." },
  harpy: { name: "Harpy Crag", small: ["harpy", "crow"], big: ["harpy", "crow"], boss: [["harpyMatron", "wyvern"]], names: ["Mother Shrill", "The Good Singer", "Lady Carrion", "The Chorus"], wake: "They are screaming your own voice back at you.", swarm: 0.9, captives: 1 },
  troll: { name: "Troll Bridge", small: ["ratling", "goblin"], big: ["ogre", "ratling", "bear"], boss: [["ogre", "golem"], ["troll", "golem"]], duo: 4, names: ["Toll", "Old Two-Goats", "The Collector", "Mister Under"], wake: "Something very large has stopped snoring.", captives: 1 },
  drake: { name: "Drake Roost", small: ["ratling", "slime"], big: ["drake", "wyvern"], boss: [["drake", "wyvern"], ["dragon", "drake", "wyvern"]], names: ["Cinderlegs", "Aunt Furnace", "The Reckoning of Hob", "Slow Smoke"], wake: "The heat comes before the sound does.", swarm: 0.6 }
};
const SWARM = [9, 13, 19, 27, 36, 46], kind = (l) => l.find((k) => Object.hasOwn(foes.KIND, k)) || "slime", some = (l) => { const h = l.filter((k) => Object.hasOwn(foes.KIND, k)); return h.length ? h[Math.floor(Math.random() * h.length)] : "slime"; };
const papers = () => { const g = hero.guild; g.dens = g.dens || {}; g.beasts = g.beasts || {}; return g; };
const RESTS = [3, 4, 5, 6, 8, 10];
/** How bad a den is today: what it was, and a rank more if it has been let be for a week since you first saw it. */
export function classOf(p) { const c = clamp(p.cls | 0, 0, 5); if (!hero || c >= 5) return c; const m = papers().dens[p.id]; return m && m.f && S.day - Math.max(m.f, m.d || 0) >= 7 ? c + 1 : c; }
export const isClear = (p) => { const m = hero && papers().dens[p.id]; return !!(m && m.d && S.day - m.d < RESTS[clamp(p.cls | 0, 0, 5)]); };
export const levelOf = (p) => LEVEL[classOf(p)] + hashStr(p.id) % 4;
export const nests = () => sites.filter((s) => s.t === "nest");
/** What there is to find in one: rare stuff near the leader's end. gather.js puts it on the ground. */
const YIELD = { goblin: ["silver", "copper", "cap"], slime: ["slimegel", "glowmoss"], spider: ["silk", "venom"], hornet: ["stinger", "honey"], orc: ["tusk", "ore", "hide"], undead: ["bone", "duskcap", "silver"], harpy: ["feather", "egg"], troll: ["amber", "bone", "clay"], drake: ["scale", "emberbloom", "silver"] };
export function nodesAt(p) { const l = (YIELD[p.den] || ["ore"]).filter((k) => I.MATS[k]), rnd = mulberry(hashStr(p.id) + 77), c = Math.cos(p.yaw || 0), s = Math.sin(p.yaw || 0), r = p.r || 30, o = [], n = 3 + clamp(p.cls | 0, 0, 5); for (let i = 0; i < n && l.length; i++) { const a = rnd() * TAU, d = r * (0.2 + rnd() * 0.3), u = Math.sin(a) * d, v = Math.cos(a) * d - r * 0.12, x = p.x + u * c + v * s, z = p.z - u * s + v * c; o.push({ key: l[rnd() < 0.62 ? 0 : 1 + Math.floor(rnd() * (l.length - 1))] || l[0], x, y: height(x, z), z }); } return o; }

/* ---------------------------------------------------------------
   One of them, stood up
   --------------------------------------------------------------- */
const up = new Map(); let W = null, tell = 0; export const init = (world) => { W = world; void W; };
export const dens = up;
const most = () => Math.round(clamp(12 + 20 * (Q.life || 0.5), 12, 34));
on("placeUp", (t) => { if (t.p.t !== "nest" || !hero || up.has(t.p.id)) return; raise(t); }); on("placeDown", (t) => { const D = up.get(t.p.id); if (D) lower(D); });
function raise(t) {
  const p = t.p, c = classOf(p), kept = S.day - ((papers().dens[p.id] || {}).q || -99) < 3; p.sub = "Rank " + CLASSES[c] + " den"; const K = DEN[p.den] || DEN.goblin, R = (r) => t.spots.filter((s) => s.role === r), m = papers().dens[p.id], D = { p, t, K, c, lvl: levelOf(p), state: isClear(p) ? "clear" : "quiet", beat: 0, mine: S.net.role !== "guest" && !S.noDens, holes: R("burrow").map((s) => ({ x: s.x, y: s.y, z: s.z, a: s.a || 0, s, shut: false, t: 0 })), posts: R("post"), lair: R("lair"), hoard: R("hoard")[0], signs: R("sign"), horn: R("horn")[0], cages: [], pool: 0, down: 0, total: 0, boss: [], bossUp: false, alarm: 0, caller: null, birds: [], smoke: 0, looted: !!(m && m.l === m.d && m.d), round: 0 };
  up.set(p.id, D); const rnd = mulberry(hashStr(p.id) + S.day);
  if (D.state !== "clear" || wanted(p.id)) { const cg = R("cage"), n = kept && !wanted(p.id) ? 0 : K.captives ? Math.min(cg.length, wanted(p.id) ? Math.max(1, K.captives) : Math.floor(rnd() * (K.captives + 1))) : 0; for (let i = 0; i < n; i++) D.cages.push(captive(cg[i], rnd)); if (D.mine && D.state !== "clear") garrison(D); }
  if (["harpy", "drake", "orc", "undead"].includes(p.den) && D.state !== "clear") for (let i = 0; i < 4; i++) { const f = makeBeast("crow", { scale: 1.3, col: 0x9a70f0 }); scene.add(f.root); D.birds.push({ f, a: i * 1.7, r: 10 + i * 3.4, h: 24 + i * 3 + (p.r || 30) * 0.2 }); }
}
const wanted = (id) => hero.guild.jobs.some((j) => j.k === "rescue" && j.at === id && j.n < j.need);
function lower(D) { up.delete(D.p.id); for (const q of D.cages) if (q.f) q.f.dispose(); for (const b of D.birds) b.f.dispose(); for (const b of S.foes.slice()) if (b.den === D.p.id && !b.dead) foes.remove(b); }
export function clear() { for (const D of [...up.values()]) lower(D); }

function born(D, k, x, y, z, o) { const b = foes.spawn(k, x, z, Math.max(1, D.lvl + Math.round(Math.random() * 2 - 1) + ((o && o.plus) || 0)), Object.assign({ site: D.p.id, y }, o)); b.den = D.p.id; return b; }
function garrison(D) {
  const w = D.K.swarm || 1, n = Math.round(SWARM[D.c] * (w < 1 && D.c > 2 ? (w + 1) / 2 : w)), /* the big-boned keep fewer about them, but a bad den is a crowd whoever runs it */ first = Math.min(D.posts.length * 2, Math.ceil(n * 0.45), most() - 4); D.total = n; D.pool = n - first; D.first = first; D.down = 0; const light = S.clock > 7 && S.clock < 19;
  for (let i = 0; i < first; i++) foes.later(D.p.id, () => { const s = D.posts[i % Math.max(1, D.posts.length)] || D.p, a = Math.random() * TAU, q = i < D.posts.length ? 0 : 1.8, big = i % 5 === 2, k = big ? some(D.K.big) : some(D.K.small), b = born(D, k, s.x + Math.cos(a) * q, (s.y || height(s.x, s.z)) + 0.1, s.z + Math.sin(a) * q); if (s.sleep !== undefined && s.sleep ? !!D.K.day === light || Math.random() < 0.5 : Math.random() < 0.2) b.asleep = true; else if (i % 3 === 0) b.beatAt = i; if (!D.caller && !b.asleep) { D.caller = b; b.horn = true; } });
  foes.later(D.p.id, () => { if (D.caller) return; const b = S.foes.find((q) => q.den === D.p.id); if (b) { b.asleep = false; D.caller = b; b.horn = true; } });
}
/** Somebody they have caught, sat down in a cage. */
function captive(s, rnd) { const f = makeFigure(randomLook ? Object.assign(randomLook(rnd), {}) : {}, { chest: { style: "cloth", a: 0x7a6a50, b: 0x5a4a3a, t: 0 }, feet: { style: "leather", a: 0x4a3a2a, b: 0x3a2a20 } }, { plain: true }); scene.add(f.root); const q = { f, s, x: s.cx, z: s.cz, y: s.y + 0.12, a: Math.random() * 6, free: false, gone: 0, t: Math.random() * 9 }; q.f.root.position.set(q.x, q.y, q.z); return q; }

const alive = (D) => S.foes.filter((b) => b.den === D.p.id && !b.dead), awake = (D) => alive(D).filter((b) => b.aggro && !b.boss_);
/** Everybody up. */
function alarm(D, loud) { if (D.state !== "quiet") return; D.state = "alarm"; D.round = 0; for (const b of alive(D)) if (!b.boss_) { b.asleep = false; if (!b.aggro) b.aggro = S.me; b.rest = 0.3 + Math.random(); } if (loud) { const c = D.caller && !D.caller.dead ? D.caller : D.horn || D.p; emit("horn", c.x, (c.y || 0) + 1.6, c.z, D.p.den); emit("howl", { x: c.x, y: c.y || 0, z: c.z }); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; mote(c.x, (c.y || 0) + 2, c.z, Math.cos(a) * 7, 0.4, Math.sin(a) * 7, 0.7, 0.3, 0.9, 0, 5, 0xffd890, 0xff8a3a, 0.7); } } emit("say", loud ? D.K.wake : "No horn. They have noticed all the same."); say(D); }
function bosses(D) {
  if (D.bossUp) return; D.bossUp = true; D.state = "leader"; const L = D.lair[0] || D.p, list = D.K.boss, tier = list[clamp(Math.floor(D.c / 6 * list.length + (D.c === 5 ? 1 : 0)), 0, list.length - 1)], k = kind(tier), two = D.K.duo && D.c >= D.K.duo || foes.KIND[k].pair, nm = D.K.names[hashStr(D.p.id) % D.K.names.length], n = two ? 2 : 1;
  for (let i = 0; i < n; i++) { const at = D.lair[i] || L, name = two ? nm + (i ? "'s Other Half" : "") : nm, b = born(D, k, at.x + i * 2.4, (at.y || height(at.x, at.z)) + 0.2, at.z, { elite: !foes.KIND[k].lord, name, plus: 2 }); b.boss_ = true; b.aggro = S.me; b.rest = 1.4; b.tough = 1; b.maxHp = b.hp = Math.round(b.maxHp * (foes.KIND[k].lord ? 1.15 : two ? 1.1 : 1.5 + D.c * 0.12)); /* a lord is already as hard as a lord should be */ D.boss.push(b); }
  emit("bossName", two ? nm + " and " + nm.split(" ").pop() + "'s Other Half" : nm, "Rank " + CLASSES[D.c] + (two ? ". There are two of them." : ". It was asleep until you.")); emit("shake", 0.6); for (let i = 0; i < 26; i++) { const a = Math.random() * TAU; mote(L.x, (L.y || 0) + 0.4, L.z, Math.cos(a) * 5, 1 + Math.random() * 3, Math.sin(a) * 5, 1.2, 0.5, 1.6, -1, 3, 0x6a5a48, 0x3a3028, 0.8, true); } say(D);
}
function won(D) {
  D.state = "clear"; D.pool = 0; D.looted = false; for (const b of alive(D)) { b.aggro = null; b.scat = 0.4 + Math.random() * 1.6; } settle(D.p, D.c); say(D, 1);
}
/** Your own share of a den's end. Called on every machine that was there. */
function settle(p, c) { const l = papers().dens, m = l[p.id] || (l[p.id] = { f: S.day }); m.d = S.day; m.n = (m.n || 0) + 1; delete m.l; giveXp(Math.round((60 + LEVEL[c] * 26) * (1 + c * 0.25))); emit("denCleared", p, c); emit("say", (p.name || "It") + " is quiet."); }

/* ---------------- burrows ---------------- */
function shut(D, i, how) {
  const h = D.holes[i]; if (!h || h.shut) return; if (!D.mine) { emit("denSay", { id: D.p.id, hole: i }); }
  const left = D.holes.filter((q) => !q.shut).length; h.shut = true; const lost = Math.min(D.pool, Math.ceil(D.pool / left)); D.pool -= lost; D.down += lost; puff(substance(how === "burn" ? { f: 1 } : { e: 1 }), h.x, h.y + 0.6, h.z, 1, 3, 26, 1); emit("thud", h.x, h.y, h.z, 1); emit("say", lost > 1 ? `${how === "burn" ? "Smoked out" : "Stopped up"}. ${lost} of them are staying down there.` : how === "burn" ? "Smoked out." : "Stopped up."); if (how === "burn") h.burn = 14; say(D);
}
on("blast", (x, y, z, r, s) => { if (!s) return; for (const D of up.values()) if (D.state !== "clear") D.holes.forEach((h, i) => { if (!h.shut && Math.hypot(h.x - x, h.z - z) < r + 1.8 && Math.abs(h.y - y) < r + 4) { if (s.heat > 0.3) shut(D, i, "burn"); else if (s.rigid > 0.35 || s.frozen) shut(D, i, "stone"); } }); });
on("hurt", (b, v, k, from) => { if (b && b.den) { if (b.asleep && !b.immortal) b.asleep = false; if (b.scat == null && from && from.kind === "player") b.aggro = b.aggro || from; } });
on("slain", (b) => { if (!hero) return; if (b.den) { const D = up.get(b.den); if (D && b.scat == null) { D.down++; if (b === D.caller && D.state === "quiet") { D.caller = null; emit("say", "That was the one with the horn."); } } } });

/* ---------------------------------------------------------------
   The beat of it
   --------------------------------------------------------------- */
const lit = new Set();
export function update(dt, me) {
  tell -= dt; const word = tell < 0; if (word) tell = 0.5;
  for (const D of up.values()) {
    const p = D.p, d = Math.hypot(me.x - p.x, me.z - p.z); dress(D, dt, d); if (word && d < (p.r || 30) + 26 && !lit.has(p.id + S.day)) greet(D);
    for (const q of D.cages) hold(q, dt, d); { const m = S.net.role !== "guest" && !S.noDens; if (m !== D.mine) { D.mine = m; if (m && D.state !== "clear" && !alive(D).length) { D.state = "quiet"; D.alarm = 0; D.bossUp = false; D.boss = []; garrison(D); } } } if (!D.mine) continue; if (word && S.net.role === "host" && (D.told = (D.told || 0) + 1) % 8 === 0) say(D); D.beat -= dt;
    for (const b of S.foes) if (b.den === p.id && b.scat != null && !b.dead) { b.scat -= dt; if (b.scat < 0) { puff(substance({ a: 1 }), b.x, b.y + 0.6, b.z, 0.5, 2, 10, 1); foes.remove(b); break; } }
    if (D.beat > 0 || D.state === "clear") continue; D.beat = 0.5; const l = alive(D), up_ = l.filter((b) => b.aggro);
    if (D.state === "quiet") {
      if (foes.due(p.id)) continue; if (!l.length && d < 170) { if (D.down < D.first) { D.caller = null; garrison(D); } else alarm(D, false); continue; } // put away while nobody was near; or you did it so quietly that only the ones below are left to notice
      // the watch walks the edge, a stretch at a time
      for (const b of l) if (b.beatAt != null && !b.aggro) { b.walk = (b.walk == null ? b.beatAt : b.walk) + 0.012; const a = b.walk * TAU * 0.31, q = (p.r || 30) * 0.58; b.home = [p.x + Math.cos(a) * q, p.z + Math.sin(a) * q]; b.wander = b.home; b.t = 1; }
      for (const b of l) if (b.asleep && Math.hypot(b.x - me.x, b.z - me.z) < 2.6 + Math.hypot(me.vx, me.vz) * 0.55 && (!me.quiet || Math.random() > me.quiet())) { b.asleep = false; b.rest = 0.8; }
      if (up_.length) { D.alarm += 0.5; if (D.caller && !D.caller.dead && D.caller.st.stun <= 0 && D.caller.st.frozen <= 0 ? D.alarm > (up_.includes(D.caller) ? 1.5 : 4) : D.alarm > 14 || up_.length > 6) alarm(D, !!(D.caller && !D.caller.dead)); } else D.alarm = Math.max(0, D.alarm - 0.25); continue;
    }
    if (d > (p.r || 30) + 75 && !D.friendsNear) { // you ran. They go home, and tell it differently
      if (!victimsNear(p)) { D.state = "quiet"; D.alarm = 0; D.bossUp = false; for (const b of D.boss) if (!b.dead) foes.remove(b); D.boss = []; for (const b of l) { b.aggro = null; } say(D); continue; } }
    for (const b of l) if (!b.aggro && !b.asleep && Math.random() < 0.4) b.aggro = nearestPlayer(b);
    const cap = most(), open_ = D.holes.filter((h) => !h.shut); if (D.pool > 0 && !open_.length) { D.down += D.pool; D.pool = 0; }
    if (D.pool > 0 && l.length < cap) { D.round++; const n = Math.min(D.pool, cap - l.length, 1 + Math.floor(D.c / 2)); if (D.round % 3 === 0 || l.length < 4) for (let i = 0; i < n; i++) { const h = open_[Math.floor(Math.random() * open_.length)], b = born(D, Math.random() < 0.18 ? some(D.K.big) : some(D.K.small), h.x + Math.random() - 0.5, h.y + 0.2, h.z + Math.random() - 0.5); b.aggro = nearestPlayer(b); b.rest = 0.6; b.vy = 4; b.ground = false; D.pool--; for (let k = 0; k < 6; k++) mote(h.x, h.y + 0.5, h.z, Math.random() * 3 - 1.5, 2, Math.random() * 3 - 1.5, 0.7, 0.3, 0.8, -4, 3, 0x7a6248, 0x4a3a28, 0.7, true); } }
    const small = l.filter((b) => !b.boss_).length; if (!D.bossUp && (D.pool === 0 && small <= Math.max(2, D.total * 0.15) || D.down >= D.total * 0.8)) bosses(D); else if (D.bossUp && D.boss.length && D.boss.every((b) => b.dead || b.ghost)) won(D);
  }
}
const players = () => S.bodies.filter((b) => b.kind === "player" && !b.dead && !b.ghost), nearestPlayer = (b) => players().sort((a, c) => Math.hypot(a.x - b.x, a.z - b.z) - Math.hypot(c.x - b.x, c.z - b.z))[0] || null, victimsNear = (p) => players().some((b) => Math.hypot(b.x - p.x, b.z - p.z) < (p.r || 30) + 75);
/** Noted once, and what the guild would say to somebody your size. The name card is the HUD's, which wants to be the first to call the place seen. */
function greet(D) { const p = D.p; lit.add(p.id + S.day); const l = papers().dens, m = l[p.id] || (l[p.id] = {}); if (!m.f) { m.f = S.day; emit("denFound", p, D.c); } if (D.state === "clear") return; const gap = D.lvl - hero.lvl; if (gap >= 6) emit("say", gap >= 14 ? `Rank ${CLASSES[D.c]}, level ${D.lvl}. Turn round.` : `Rank ${CLASSES[D.c]}, level ${D.lvl}. This is well beyond you.`); }
/** Smoke, birds, embers: what it looks like from outside. */
function dress(D, dt, d) {
  D.smoke -= dt; for (const b of D.birds) { b.f.root.visible = d < 330 && D.state !== "clear"; if (!b.f.root.visible) continue; b.a += dt * 7 / b.r; b.f.root.position.set(D.p.x + Math.cos(b.a) * b.r, D.p.y + b.h + Math.sin(b.a * 1.7) * 1.5, D.p.z + Math.sin(b.a) * b.r); b.f.root.rotation.y = -b.a + Math.PI; poseBeast(b.f, { speed: 6, fly: true, ground: true, wind: 0 }, dt); }
  if (D.smoke > 0 || d > 240) return; D.smoke = 0.35; const R = Math.random; for (const h of D.holes) if (h.burn > 0) { h.burn -= 0.35; mote(h.x, h.y + 0.6, h.z, R() - 0.5, 1.6 + R(), R() - 0.5, 2.6, 0.5, 1.9, -0.2, 3, 0x4a4440, 0x2a2624, 0.7, true); if (R() < 0.6) mote(h.x, h.y + 0.4, h.z, R() - 0.5, 2, R() - 0.5, 0.5, 0.4, 0.05, 0, 0, 0xffb04a, 0xff4a10, 0.8); }
  if (D.state === "clear" && S.day - (papers().dens[D.p.id] || {}).d < 2) for (let i = 0; i < 2; i++) { const a = R() * TAU, r = R() * (D.p.r || 30) * 0.5, x = D.p.x + Math.cos(a) * r, z = D.p.z + Math.sin(a) * r; mote(x, height(x, z) + 0.6, z, S.weather.wind[0], 1.6 + R(), S.weather.wind[1], 5, 0.8, 3.4, -0.05, 3, 0x5a5450, 0x3a3634, 0.5, true); }
}
function hold(q, dt, d) {
  if (!q.f) return; q.t += dt; if (q.free) { q.gone += dt; const a = q.away, v = q.gone < 0.6 ? 0 : 5.2; q.x += Math.sin(a) * v * dt; q.z += Math.cos(a) * v * dt; q.y = height(q.x, q.z); q.a = turnTo(q.a, a + Math.PI, dt * 8); if (q.gone > 7) q.f.fade.value = clamp(8 - q.gone, 0, 1); if (q.gone > 8) { q.f.dispose(); q.f = null; return; } }
  q.f.root.visible = d < 120; if (!q.f.root.visible) return; q.f.root.position.set(q.x, q.y, q.z); q.f.root.rotation.y = q.a; pose(q.f, q.free ? { speed: q.gone < 0.6 ? 0 : 5.2, fwd: 1, ground: true, happy: true, wind: 0.5 } : { speed: 0, ground: true, sit: true, pose: "sitGround", wind: 0.2 }, dt);
}

/* ---------------- what you can do with your hands ---------------- */
const near = (me, x, y, z, r) => { const d = Math.hypot(me.x - x, me.z - z); return d < r && Math.abs(me.y - y) < 3.2 ? Math.max(d, 0.01) : 0; };
export function handy(me) {
  let best = null; const put = (d, label, go) => { if (d && (!best || d < best.d)) best = { d, label, go }; };
  for (const D of up.values()) {
    if (Math.hypot(me.x - D.p.x, me.z - D.p.z) > (D.p.r || 30) * 1.6 + 8) continue; const pressed = S.foes.some((b) => b.aggro && !b.dead && Math.hypot(b.x - me.x, b.z - me.z) < 5);
    for (const s of D.signs) put(near(me, s.x, s.y, s.z, 2), "Read the board", () => emit("say", s.line));
    if (D.state !== "clear") D.holes.forEach((h, i) => { if (!h.shut && !h.s.perch && !h.s.comb) put(near(me, h.x, h.y, h.z, 2.6), h.s.grave ? "Fill in the grave" : "Stop up the burrow", () => { if (pressed) return emit("say", "Not with them on top of you. Fire would do it, or stone."); shut(D, i, "stone"); }); });
    D.cages.forEach((q, i) => { if (!q.free) put(near(me, q.s.x, q.s.y, q.s.z, 2.8), q.s.how === "cocoon" ? "Cut them down" : "Open the cage", () => { if (pressed) return emit("say", "Not with company this close."); free(D, i, true); }); });
    if (D.hoard && !D.looted) put(near(me, D.hoard.x, D.hoard.y, D.hoard.z, 2.8), "Open the hoard", () => { if (D.state !== "clear") return emit("say", "Not while its owner can still object."); loot(D); });
  } return best;
}
function free(D, i, mine) { const q = D.cages[i]; if (!q || q.free) return; q.free = true; q.away = Math.atan2(q.s.x - q.x, q.s.z - q.z) + (Math.random() - 0.5) * 0.6; q.x = q.s.x; q.z = q.s.z; for (let k = 0; k < 10; k++) mote(q.x, q.y + 1, q.z, Math.random() * 3 - 1.5, 2, Math.random() * 3 - 1.5, 0.6, 0.12, 0.05, -6, 2, 0x9a7a50, 0x6a4a30, 1, true); if (!mine) { if (S.me && Math.hypot(S.me.x - q.x, S.me.z - q.z) < 90) emit("freed", D.p, i); return; } { const m = papers().dens[D.p.id]; if (m) m.q = S.day; } giveXp(30 + D.lvl * 12); emit("freed", D.p, i); emit("say", ["They had stopped counting days.", "\"You're not one of them. Are you?\"", "\"Tell the guild there were two of us.\"", "They run. They do not look back, which is right."][(i + D.lvl) % 4]); emit("denSay", { id: D.p.id, cage: i }); }
function loot(D) { D.looted = true; const m = papers().dens[D.p.id]; if (m) m.l = m.d; const c = D.c; giveCoin(40 + D.lvl * 14 + c * c * 60); for (let i = 0; i < 1 + Math.floor(c / 2); i++) give(I.roll(D.lvl + 3, Math.random, 0.7 + c * 0.35)); const l = (YIELD[D.p.den] || []).filter((k) => I.MATS[k]); if (l.length) giveMat(l[0], 1 + c); giveMat("dust", 2 + c * 2); if (c >= 2 && Math.random() < 0.3 + c * 0.12) giveMat("core", 1); puff(substance({ l: 1 }), D.hoard.x, D.hoard.y + 1, D.hoard.z, 0.6, 3, 24, 2); emit("denLooted", D.p, c); }

/* ---------------- with a friend ---------------- */
const STATE = ["quiet", "alarm", "leader", "clear"];
function say(D, w) { if (S.net.role !== "host") return; emit("denSay", { id: D.p.id, w: w ? 1 : 0, st: STATE.indexOf(D.state), c: D.c, sh: D.holes.reduce((a, h, i) => a | (h.shut ? 1 << i : 0), 0), fr: D.cages.reduce((a, q, i) => a | (q.free ? 1 << i : 0), 0) }); }
on("denHeard", (m, from) => {
  const D = up.get(m.id); if (S.net.role === "host") { if (!D) return; if (m.hole != null) shut(D, m.hole, "stone"); if (m.cage != null) { free(D, m.cage, false); say(D); } void from; return; }
  const p = siteById[m.id]; if (!p || m.st == null) return; const st = STATE[m.st]; if (D) { const was = D.state; D.state = st; D.c = m.c; D.holes.forEach((h, i) => { h.shut = !!(m.sh & (1 << i)); }); D.cages.forEach((q, i) => { if (m.fr & (1 << i)) free(D, i, false); }); if (st === "clear" && was !== "clear" && m.w) { D.looted = false; if (S.me && Math.hypot(S.me.x - p.x, S.me.z - p.z) < (p.r || 30) + 60) settle(p, m.c); } }
});

/* ---------------------------------------------------------------
   What you have learned about them
   --------------------------------------------------------------- */
const EL = { fire: "Fire", cold: "Cold", charge: "Lightning", blow: "Blows", light: "Light", dark: "Dark", blight: "Blight" };
export const kindClass = (k) => { const K = foes.KIND[k]; if (!K) return 0; if (K.cls != null) return typeof K.cls === "string" ? Math.max(0, CLASSES.indexOf(K.cls)) : clamp(K.cls | 0, 0, 5); const v = K.hp * 0.5 + K.dmg * 3; return v < 55 ? 0 : v < 85 ? 1 : v < 135 ? 2 : v < 210 ? 3 : 4; };
const met = (b) => { const l = papers().beasts, k = b.boss ? null : b.foe; if (!k) return null; return l[k] || (l[k] = { n: 0, d: S.day }); };
on("noticed", (b, n) => { if (hero && b && n === S.me) met(b); }); export function counted(b) { const m = met(b); if (m) { m.n++; if (m.n === 5) emit("say", `You know ${(foes.KIND[b.foe] || b.K).name.toLowerCase()}s well enough now to write something down.`); } }
/** For the journal: [{ k, name, cls, n, weak, strong, known }]. Weakness is written down after five. */
export function bestiary() { const l = hero ? papers().beasts : {}; return Object.keys(l).filter((k) => foes.KIND[k]).map((k) => { const K = foes.KIND[k], R = K.resist || {}, n = l[k].n, weak = [].concat(K.weak || []).concat(Object.keys(R).filter((q) => R[q] < 0)).map((q) => EL[q] || q), strong = Object.keys(R).filter((q) => R[q] > 0.3).map((q) => EL[q] || q); if (!weak.length) weak.push(K.hollow ? "Light" : K.armour ? "Heavy blows" : K.fly ? "Arrows, ice" : K.hop ? "Cold" : "Fire"); return { k, name: K.name, cls: kindClass(k), n, weak: n >= 5 ? weak : null, strong: n >= 5 ? strong : null }; }).sort((a, b) => b.cls - a.cls || b.n - a.n); }

/* ---------------- maps and roads ---------------- */
/** Dens you know of. Those you are paid to visit are marked by the quest; these are only remembered. */
export const known = () => (hero ? nests().filter((p) => papers().dens[p.id] && papers().dens[p.id].f).map((p) => ({ p, cls: classOf(p), clear: isClear(p) })) : []);
/** What the road says near a town: dens left alone, worst first. */
export function reports(town, n) { return nests().filter((p) => !isClear(p) && Math.hypot(p.x - town.x, p.z - town.z) < 1900).sort((a, b) => classOf(b) - classOf(a) || Math.hypot(a.x - town.x, a.z - town.z) - Math.hypot(b.x - town.x, b.z - town.z)).slice(0, n || 2).map((p) => { const w = Math.hypot(p.x - town.x, p.z - town.z), a = Math.atan2(p.x - town.x, -(p.z - town.z)), dir = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"][Math.round(a / TAU * 8 + 8) % 8]; return `Rank ${CLASSES[classOf(p)]}: ${(DEN[p.den] || DEN.goblin).name.toLowerCase()}, ${Math.round(w / 100) / 10} km ${dir}.`; }); }
void smooth;
