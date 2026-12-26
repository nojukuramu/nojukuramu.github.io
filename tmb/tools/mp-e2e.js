#!/usr/bin/env node
/* mp-e2e.js — two travellers, two real browsers.   node tools/mp-e2e.js [--shots <dir>] [--wilds]
 *
 * Lifted in shape from Hacks (hacks/tools/mp-e2e.js): each page its own profile, talking over real WebRTC through
 * tools/broker.js, so nothing leaves the machine. Upgraded for a game with no rooms: one shares, the other types the code.
 * It needs window.TMB_DEBUG = { S, net, foes, hero, start(name) } from main.js when localStorage "tmb:debug" is set.
 * --wilds goes to the far places instead: a den, the Gnawer, the castle's roof, the same train, with a friend along.
 * Skipped, not failed, where Playwright is not installed. */
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const broker = require("./broker");

let chromium;
for (const where of ["playwright", path.join(path.dirname(process.execPath), "..", "lib", "node_modules", "playwright")]) {
  try { ({ chromium } = require(where)); break; } catch (e) {}
}
if (!chromium) { console.log("playwright is not installed here; skipping the multiplayer pass."); process.exit(0); }

const ROOT = path.resolve(__dirname, "..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2", ".mp3": "audio/mpeg", ".webmanifest": "application/manifest+json" };
const SHOT_DIR = (() => { const i = process.argv.indexOf("--shots"); return i === -1 ? null : (process.argv[i + 1] || path.join(ROOT, "shots")); })();
if (SHOT_DIR) fs.mkdirSync(SHOT_DIR, { recursive: true });

let failures = 0, checks = 0;
function check(name, cond, detail) {
  checks++;
  if (cond) console.log("  \u2713 " + name);
  else { failures++; console.log("  \u2717 " + name + (detail !== undefined ? " — " + detail : "")); }
}
function serve() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const u = decodeURIComponent(req.url.split("?")[0].split("#")[0]);
      const file = path.join(ROOT, u === "/" ? "index.html" : u);
      if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
      fs.createReadStream(file).pipe(res);
    });
    srv.listen(0, "127.0.0.1", () => resolve(srv));
  });
}
async function open(browser, base, bport, name) {
  const ctx = await browser.newContext({ viewport: { width: 480, height: 300 }, serviceWorkers: "block" }), page = await ctx.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(name + ": " + e.message)); page.on("dialog", (d) => d.accept());
  await page.addInitScript((p) => { window.TMB_BROKERS = [{ host: "127.0.0.1", port: p, path: "/", key: "peerjs" }]; window.TMB_ICE = { iceServers: [] }; localStorage.setItem("tmb:debug", "1"); localStorage.setItem("tmb:settings", JSON.stringify({ preset: 0, gfx: { scale: 0.35, view: 0, detail: 2, shadow: 0, grass: 0, post: 0, aa: 0, tex: 256, relief: 0, clouds: 0, water: 0, life: 0.4, motes: 0.25, lamps: 0, ink: 0, grade: 0, fps: 30 }, master: 0 })); }, bport);
  await page.goto(base + "/index.html"); await page.waitForFunction(() => window.TMB_DEBUG && window.TMB_DEBUG.S.mode === "title" && !document.getElementById("loading"), null, { timeout: 60000 }); await page.evaluate((n) => window.TMB_DEBUG.start(n), name); await page.waitForFunction(() => window.TMB_DEBUG.S.mode === "play" && window.TMB_DEBUG.S.me, null, { timeout: 40000 }); return { ctx, page, errors, name };
}
const until = (page, fn, arg, t) => page.waitForFunction(fn, arg, { timeout: t || 15000, polling: 150 }).then(() => true, () => false);

/** What a friend does looks the same from outside: over the wire first, then by hand, a frame at a time, with the news late, twice, out of order and missing. */
async function moves(a, b) {
  const seen = (fn, t) => until(a, fn, null, t || 12000), put = (f) => b.evaluate(f);
  await a.evaluate(() => { window.BO = () => [...window.TMB_DEBUG.S.friends.values()][0]; }); await b.evaluate(() => { const S = window.TMB_DEBUG.S; S.noWild = true; S.me.immortal = true; window.KEEP = {}; window.KEEPING = setInterval(() => Object.assign(S.me, window.KEEP), 5); });
  await put(() => { window.TMB_DEBUG.S.me.act = { k: "slashR", t: 0, time: 3, hit: true }; }); check("a friend's cut is seen", await seen(() => BO().act && BO().act.k === "slashR")); await put(() => { window.TMB_DEBUG.S.me.act = { k: "thrust", t: 0, time: 3, hit: true, foot: "lunge", m: 1.2 }; }); check("and how their feet go under it", await seen(() => BO().act && BO().act.k === "thrust" && BO().act.foot === "lunge" && BO().act.m > 1)); await put(() => { window.TMB_DEBUG.S.me.act = { k: "slashR", t: 0, time: 3, hit: true }; }); await seen(() => BO().act && BO().act.k === "slashR" && !BO().act.foot); await a.evaluate(() => { window.ONE = BO().act; });
  await put(() => { window.TMB_DEBUG.S.me.act = { k: "slashR", t: 0, time: 3, hit: true }; }); check("the same cut again is another cut, from its beginning", await seen(() => BO().act && BO().act !== window.ONE && BO().act.k === "slashR"));
  await put(() => { window.TMB_DEBUG.S.me.act = null; KEEP.stagger = 0.9; KEEP.over = { k: "drink", t: 0.3, time: 4 }; }); check("a cut given up is given up, a blow is felt, and a drink is drunk", await seen(() => !BO().act && BO().stagger > 0.3 && BO().over && BO().over.k === "drink")); await put(() => { KEEP = {}; window.TMB_DEBUG.S.me.over = null; clearInterval(window.KEEPING); });
  await put(() => { const m = window.TMB_DEBUG.S.me; m.x += 6; m.z += 3; m.y += 0.6; m.vx = m.vz = 0; }); const jumped = await seen(() => { const f = BO(); return Math.hypot(f.n.x - f.x, f.n.z - f.z) < 0.6 && f.jumps > 0; }); check("a friend put somewhere else is there, and does not slide there", jumped);
  const r = await a.evaluate(() => {
    const D = window.TMB_DEBUG.net.debug, f = BO(), S = window.TMB_DEBUG.S, turn = (p, q) => 2 * Math.acos(Math.min(1, Math.abs(p.reduce((t, v, i) => t + v * q[i], 0)))), read = () => f.fig.bones.slice(0, 17).map((q) => q.quaternion.toArray()); let was = null, most = 0, at = "", bad = 0, u = f.word + 1000; const worst = {}; let wet = 0; f.age = 0;
    // going into the water is counted apart: pose.js winds the stroke by the clock times the speed, so a change of speed spins it, for you as for them
    const base = (o) => Object.assign({ p: [f.x, f.y, f.z], v: [0, 0, 0], f: f.face, i: 0, g: 1, c: 0, a: 0, b: 0, h: 90, H: 100, m: 9, l: 3, w: 0, u: ++u, J: f.jumps }, o);
    // what it looks like from here: near enough to be posed, wherever the camera is
    const run = (o, n, say) => { for (let i = 0; i < n; i++) { if (o && i % 4 === 0) D.take(f, base(typeof o === "function" ? o(i / 60) : o)); S.cam.x = f.x + 4; S.cam.z = f.z; D.walkOn(f, 1 / 60); const now = read(); if (was) now.forEach((q, j) => { const t = turn(q, was[j]); if (!(t >= 0)) bad++; else if (/> swim$/.test(say)) wet = Math.max(wet, t); else { if (t > most) { most = t; at = say + " bone " + j; } if (t > 0.65) worst[say + " b" + j] = Math.max(worst[say + " b" + j] || 0, t); } }); was = now; } };
    const go = { v: [0, 0, -5] }, kinds = { stand: {}, run: go, sidle: { v: [3, 0, 0] }, crouch: { g: 3 }, slide: { ...go, g: 5 }, ride: { ...go, g: 5, w: -1 }, charge: { c: 0.7 }, hang: { g: 256 }, climb: { g: 8 }, mantle: { g: 8 | 4096, M: 0.5 }, swim: { g: 16 }, cast: { g: 513 }, bow: { b: 0.8 }, hit: { q: [1, 1] }, drink: (t) => ({ o: ["drink", Math.min(1, t), 1, 3, 0] }), sit: { j: "sitGround" }, cut: (t) => ({ a: ["slashR", Math.min(1, t * 2), 0.5, 7] }), dead: { g: 1025 }, frozen: { g: 2049 } }, L = Object.keys(kinds);
    run(kinds.stand, 60, "stand"); most = 0; let n = 0, last = "stand"; for (const x of L) for (const y of L) if (x !== y) { run(kinds[x], 16, last + " > " + x); last = y; run(kinds[y], 16, x + " > " + y); n++; }
    const o = { most, wet, at, bad, n, worst: Object.entries(worst).sort((p, q) => q[1] - p[1]).slice(0, 12).map(([k, v]) => k + " " + v.toFixed(2)).join(", ") }; run(kinds.stand, 90, "stand");
    // the same word twice, and an old one after a new one
    D.take(f, base({ a: ["over", 0.2, 0.5, 40] })); const cut = f.act; D.take(f, base({ a: ["over", 0.22, 0.5, 40] })); o.twice = f.act === cut; const x = f.n.x; D.take(f, Object.assign(base({ p: [f.x + 2, f.y, f.z] }), { u: u - 50 })); o.late = f.n.x === x; for (let i = 0; i < 40; i++) D.walkOn(f, 1 / 60); D.take(f, base({ a: ["over", 0.95, 0.5, 40] })); o.over = !f.act; D.take(f, base({ a: ["over", 0.1, 0.5, 41] })); o.next = !!f.act;
    // nothing said for a while, on the run: they slow down and stand
    D.take(f, base(go)); for (let i = 0; i < 90; i++) D.walkOn(f, 1 / 60); o.still = Math.hypot(f.vx, f.vz); D.take(f, base({ a: ["nonsense", NaN, "x"], o: [{}, 1], q: ["a"], e: 7, y: [[], 2], k: [1], j: "__proto__", M: {}, J: "z", w: 1e9 })); D.walkOn(f, 1 / 60); o.sane = [f.x, f.y, f.z, f.stagger, f.ride].every(isFinite) && read().flat().every(isFinite); f.word = 0; return o;
  });
  check("one thing cut short by any other, " + r.n + " ways, and no limb jumps", Math.max(r.most, r.wet) < 0.8 && !r.bad, r.most.toFixed(3) + " rad, " + r.at + ", " + r.bad + " not numbers"); console.log("       the most a limb turned in a frame: " + r.most.toFixed(3) + " rad (" + r.at + ")" + ", going into water " + r.wet.toFixed(3) + (r.worst ? "; the worst of them: " + r.worst : "")); check("news heard twice, late or out of order changes nothing", r.twice && r.late && r.over && r.next, JSON.stringify(r)); check("with nothing heard they slow down and stand", r.still < 0.2, r.still); check("and nonsense is not believed", r.sane);
}
/** A chain said by one is the same chain to the other, joints and all; the sky is one sky; and lightning is heard of by both before it comes. */
async function chains(a, b) {
  const get = (q) => q.evaluate(async () => { window.PAR = await import("./js/magic/parcels.js"); window.AIR = await import("./js/magic/aloft.js"); window.CO = await import("./js/magic/compile.js"); window.BUS = await import("./js/state.js"); window.PRIM = (await import("./js/magic/primer.js")).PRIMER; window.LEAD = 0; BUS.on("leader", () => { window.LEAD++; }); window.SAY = (k) => { const m = BUS.S.me, c = CO.compile(PRIM[k].page), x = { by: m, x: m.x, y: m.y + 1.3, z: m.z - 0.5, dx: 0, dy: 0.05, dz: -1, tx: m.x, ty: m.y, tz: m.z - 14, out: 1, in: 1, slot: "air" }; PAR.run(c.root, x); BUS.emit("cast", { c, page: PRIM[k].page }, x); }; }); await get(a); await get(b);
  await a.evaluate(() => { window.HEARD = {}; BUS.on("born", (p) => { if (p.by && p.by.remote) HEARD[p.form + (p.N.fig ? "+" : "")] = JSON.stringify(p.N.kids.map((k) => [k.carry, k.within, k.when, k.share > 0, k.kids.length])); }); });
  await b.evaluate(() => { SAY("gatecomes"); SAY("stonefruit"); SAY("sheepfold"); SAY("acre"); }); const ok = await until(a, () => HEARD.wheel && HEARD.orb && HEARD["pillar+"] && HEARD.pillar, null, 12000), h = await a.evaluate(() => HEARD); check("a friend's chain comes across with its joints", ok && h.wheel === '[[true,false,"touch",true,0]]' && h.orb === '[[false,true,null,false,0]]' && h.pillar === '[[false,false,null,false,1]]', JSON.stringify(h));
  await a.evaluate(() => { PAR.clear(); AIR.sky.s.high = 1.6; AIR.sky.s.tilt = 7; }); check("the host's sky is the guest's", await until(b, () => AIR.sky.s.high > 1.1 && AIR.sky.s.tilt > 3, null, 8000), await b.evaluate(() => JSON.stringify(AIR.sky.s)));
  await b.evaluate(() => { window.LEAD = 0; }); await a.evaluate(() => { const m = BUS.S.me; AIR.foretell(m.x + 40, m.z + 40); }); check("and lightning is foretold to both", await until(b, () => window.LEAD > 0, null, 8000)); await a.evaluate(() => AIR.clear());
  // what is shut in a friend is known, and what comes out of it comes out once, for both
  await a.evaluate(() => { window.OUT = 0; BUS.on("born", (p) => { if (p.by && p.by.remote && p.s.name === "stone" && p.N.around) window.OUT++; }); }); await b.evaluate(() => { const m = BUS.S.me; PAR.clear(); m.virt.length = 0; const c = CO.compile(CO.write("", { r: 0.5, sig: "e", signs: [["vessel", 0, 1], ["bind", 180, 1]], kids: [[90, { r: 0.3, sig: [], signs: [["pulse", 0, 0.4], ["hold", 180, 1]] }], [180, { r: 0.3, sig: [], signs: [["hurt", 0, 1], ["around", 180, 1], ["throw", 90, 1]] }]] })), x = { by: m, x: m.x, y: m.y + 1.3, z: m.z, dx: 0, dy: 0, dz: -1, tx: m.x, ty: m.y, tz: m.z - 9, out: 1, in: 1, slot: "skin" }; PAR.run(c.root, x); BUS.emit("cast", { c, page: { marks: [] } }, x); });
  const inside = await until(a, () => { const f = [...BUS.S.friends.values()][0]; return f && f.virt.length === 1 && f.virt[0].slot === "body" && f.virt[0].mix.e > 0.9; }, null, 9000); check("what is shut in a friend is known", inside); const struck = await b.evaluate(() => { const m = BUS.S.me, was = m.virt.length; window.SENT = 0; BUS.on("unfolded", () => { window.SENT++; }); m.immortal = false; const r = m.hurt(1, "blow", { x: m.x + 1, z: m.z, y: m.y, st: {}, team: 5, lvl: 1 }, {}); return { r, was, hp: m.hp, act: m.act && m.act.k, dead: m.dead }; }); const once = await until(a, () => window.OUT > 0, null, 9000); await a.waitForTimeout(900); const n = await a.evaluate(() => window.OUT); check("and what comes out comes out once", once && n === 6, n + " " + JSON.stringify([struck, await b.evaluate(() => [window.SENT, BUS.S.me.virt.length, BUS.S.paused, BUS.S.mode, !!BUS.S.ui])]));
}
/** The host does the killing; what is checked is that the friend sees the same thing and is paid for it. */
async function wilds(a, b) {
  const both = (f, x) => Promise.all([a.evaluate(f, x), b.evaluate(f, x)]), end = () => a.evaluate(() => { const S = TMB.S; for (const q of S.foes.slice()) if (!q.dead) { q.soak = (v) => v; q.asleep = q.immortal = false; q.hurt(1e9, "blow", S.me, { tick: true }); } });
  await both(() => { TMB.S.noWild = true; TMB.S.me.immortal = true; TMB.H.hero.lvl = 40; });
  const fleet = () => both(async () => { const r = await import("./js/world/rail.js"); return r.debug.fleet.map((t) => [t.x, t.z]); }); await new Promise((r) => setTimeout(r, 6000)); const [fa, fb] = await fleet(); const off = Math.max(...fa.map((q, i) => Math.hypot(q[0] - fb[i][0], q[1] - fb[i][1]))); check("the trains are in the same place for both", off < 14, off.toFixed(1) + " m");
  const lock = await both(async () => { const P = await import("./js/puzzles.js"), N = await import("./js/knots.js"); let s = null; for (let i = -20; i < 20 && !s; i++) for (let j = -20; j < 20 && !s; j++) { const q = N.knotAt(i, j); if (q && q.k === "order") s = q; } window.PZ = P; window.LK = s.id; TMB.H.moveTo(s.x + 3, s.z + 1.5, 0); return s.id; }); check("the same lock stands in the same place for both", lock[0] === lock[1] && (await until(a, () => PZ.debug.up.has(LK), null, 40000)) && (await until(b, () => PZ.debug.up.has(LK), null, 40000)), lock.join());
  await a.evaluate(() => PZ.debug.open(PZ.debug.up.get(LK))); await new Promise((r) => setTimeout(r, 1500)); check("the host opening theirs leaves the friend's shut, for the friend to open", (await a.evaluate(() => PZ.debug.up.get(LK).flag)) === 1 && (await b.evaluate(() => { const u = PZ.debug.up.get(LK), was = u.flag; PZ.debug.open(u); return was === 0 && u.flag === 1; })));
  const den = await a.evaluate(async () => { const N = await import("./js/nests.js"); return N.nests().filter((p) => N.classOf(p) === 0 && p.den === "goblin").concat(N.nests().filter((p) => N.classOf(p) === 0))[0].id; });
  await both(async (id) => { const G = await import("./js/world/geo.js"), p = G.siteById[id]; TMB.H.moveTo(p.x + p.r * 0.7, p.z, 0); window.NE = await import("./js/nests.js"); window.DEN = id; }, den); check("a den stands up for both", (await until(a, () => NE.dens.has(DEN), null, 40000)) && (await until(b, () => NE.dens.has(DEN), null, 40000)));
  await until(b, () => TMB.S.foes.some((q) => q.nid), null, 20000); let ok = false; for (let i = 0; i < 40 && !ok; i++) { await end(); ok = await until(a, () => NE.dens.get(DEN) && NE.dens.get(DEN).state === "clear", null, 1500); } check("the host can clear it", ok);
  check("and it is clear for the friend", await until(b, () => NE.dens.get(DEN) && NE.dens.get(DEN).state === "clear" && NE.isClear(NE.dens.get(DEN).p)), await b.evaluate(() => NE.dens.get(DEN) && NE.dens.get(DEN).state));
  check("who has a hoard of their own to open", await b.evaluate(() => { const D = NE.dens.get(DEN); if (!D || !D.hoard) return false; TMB.H.moveTo(D.hoard.x, D.hoard.z, 0, D.hoard.y + 0.1); const c = TMB.H.hero.coin, h = NE.handy(TMB.S.me); if (h) h.go(); return TMB.H.hero.coin > c; }));
  await both(async () => { window.TR = await import("./js/world/tree.js"); const p = TR.plan(); TMB.H.moveTo(p.X + 24, p.Z + 10, 0, -5); }); check("the hollow under the Tree is there for both", (await until(a, () => TR.plan().ready, null, 45000)) && (await until(b, () => TR.plan().ready, null, 45000)));
  await a.evaluate(() => { const p = TR.plan(); if (!p.boss) p.wake(TMB.S.me); }); check("the Gnawer comes for both", await until(b, () => TR.plan().boss, null, 20000)); await b.evaluate(() => { window.WAS = TMB.H.hero.mats.goldsap || 0; }); await end(); check("and both are thanked", (await until(b, () => (TMB.H.hero.mats.goldsap || 0) > WAS)) && (await a.evaluate(() => (TMB.H.hero.mats.goldsap || 0) > 0)));
  await both(async () => { window.CS = await import("./js/world/castle.js"); const w = CS.where(); TMB.H.moveTo(w.x, w.z + 80, 0, w.y + 1.5); window.HOLD = setInterval(() => { const q = CS.where(); if (!q.ready || !q.held) TMB.H.moveTo(q.x, q.z + 80, 0, q.y + 1.5); }, 200); }); check("the castle is there for both", (await until(a, () => CS.where().ready && CS.where().held, null, 45000)) && (await until(b, () => CS.where().ready && CS.where().held, null, 45000)));
  await both(() => { clearInterval(window.HOLD); const w = CS.where(); TMB.H.moveTo(w.x + 6, w.z - 28, 0, w.y + 44 + 1); }).catch(() => {}); const gap = await both(() => { const w = CS.where(); return [w.x, w.y, w.z]; }); check("in the same piece of sky", Math.hypot(gap[0][0] - gap[1][0], gap[0][1] - gap[1][1], gap[0][2] - gap[1][2]) < 6, JSON.stringify(gap)); check("its keeper wakes for both", await until(b, () => CS.where().boss, null, 25000), JSON.stringify(await a.evaluate(() => [!!CS.where().boss, TMB.S.me.y - CS.where().y]))); await b.evaluate(() => { window.WAS = TMB.H.hero.mats.dragonheart || 0; }); await end(); check("and both are paid for that too", await until(b, () => (TMB.H.hero.mats.dragonheart || 0) > WAS));
}

(async function main() {
  const srv = await serve(), b = await broker.start(0), base = "http://127.0.0.1:" + srv.address().port, browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--disable-features=WebRtcHideLocalIpsWithMdns", "--no-sandbox"] }); let A, B;
  try {
    [A, B] = await Promise.all([open(browser, base, b.port, "Ada"), open(browser, base, b.port, "Bo")]);
    const code = await A.page.evaluate(() => window.TMB_DEBUG.net.host()); check("sharing gives a six-letter code", /^[A-Z0-9]{6}$/.test(code), code);
    check("the code finds them", await B.page.evaluate((c) => window.TMB_DEBUG.net.join(c).then(() => true, (e) => e.message), code) === true);
    check("each sees the other, by name", (await until(A.page, () => [...window.TMB_DEBUG.S.friends.values()].some((f) => f.name === "Bo"))) && (await until(B.page, () => [...window.TMB_DEBUG.S.friends.values()].some((f) => f.name === "Ada"))));
    if (process.argv.includes("--wilds")) await wilds(A.page, B.page); else {
    await moves(A.page, B.page); await chains(A.page, B.page);
    await A.page.evaluate(() => { const D = window.TMB_DEBUG, m = D.S.me; D.S.noWild = true; D.w = D.foes.spawn("wolf", m.x + 5, m.z + 5, 1); D.w.hurt(1, "blow", null); });
    check("a creature of the host's appears for the guest", await until(B.page, () => window.TMB_DEBUG.S.foes.some((f) => f.nid && f.foe === "wolf")));
    await B.page.evaluate(() => { const D = window.TMB_DEBUG, f = D.S.foes.find((q) => q.nid); f.hurt(8, "blow", D.S.me, {}); });
    check("the guest's blow is felt by the host's creature", await until(A.page, () => window.TMB_DEBUG.w.hp < window.TMB_DEBUG.w.maxHp - 4));
    await B.page.evaluate(() => { const D = window.TMB_DEBUG, f = D.S.foes.find((q) => q.nid); f.hurt(9999, "blow", D.S.me, {}); });
    check("and its death is the guest's too", await until(B.page, () => !window.TMB_DEBUG.S.foes.some((q) => q.nid && !q.dead)));
    await A.page.evaluate(() => { const D = window.TMB_DEBUG, m = D.S.me; D.q = D.foes.spawn("mimic", m.x + 16, m.z + 16, 5); D.h = D.foes.spawnGroup("goblin", 12, m.x + 45, m.z, 5, { mixed: true }); });
    check("a mimic that is only a chest to the host is only a chest to the guest", await until(B.page, () => window.TMB_DEBUG.S.foes.some((q) => q.foe === "mimic" && q.still && q.name === "Old Chest")));
    check("a host of twelve comes across whole", await until(B.page, () => window.TMB_DEBUG.S.foes.filter((q) => q.nid && q.host && /oblin/.test(q.name + q.foe)).length >= 12));
    await A.page.evaluate(() => { const D = window.TMB_DEBUG; D.q.hurt(1, "blow", D.S.me, {}); D.h[0].fury = 5; }); check("and when it wakes, it wakes for both", await until(B.page, () => window.TMB_DEBUG.S.foes.some((q) => q.foe === "mimic" && !q.still && q.name === "Mimic")));
    }
    if (SHOT_DIR) { await A.page.screenshot({ path: path.join(SHOT_DIR, "a.png") }); await B.page.screenshot({ path: path.join(SHOT_DIR, "b.png") }); }
    { // soldiers against wolves (encounters.js): the same people on both sides, the host's monsters, and the guest's soldiers hitting for show
      const go = (P) => P.page.evaluate(async () => { const { S, foes } = window.TMB_DEBUG; if (S.net.role === "host") foes.clearAll(); S.me.immortal = true; window.EN = (await import("./js/encounters.js")).debug; window.FR = EN.show("patrol", 0, 0, { x: S.me.x + 12, z: S.me.z + 12, y: 0 }); FR.x = S.me.x + 12; FR.z = S.me.z + 12; }); await A.page.evaluate(() => window.TMB_DEBUG.foes.clearAll()); await until(B.page, () => !window.TMB_DEBUG.S.foes.some((q) => !q.dead), null, 8000); await Promise.all([go(A), go(B)]);
      check("a patrol fights for the host", await until(A.page, () => FR.called && FR.packs.flat().some((q) => q.aggro && q.aggro.soldier && q.hp < q.maxHp), null, 60000)); check("and the guest sees the same soldiers at the host's wolves", await until(B.page, () => !FR.called && FR.who.filter((q) => q && q.steer && q.foe_ && q.foe_.nid).length >= 2, null, 40000), await B.page.evaluate(() => [FR.who.length, window.TMB_DEBUG.S.foes.length, FR.near, FR.ready])); await Promise.all([A, B].map((P) => P.page.evaluate(() => EN.lower(FR)))); }
    await A.page.evaluate(() => window.TMB_DEBUG.net.leave()); check("when the host leaves, the guest walks on alone", await until(B.page, () => window.TMB_DEBUG.S.net.role === "solo" && window.TMB_DEBUG.S.me && !window.TMB_DEBUG.S.friends.size)); check("nothing went wrong on the way", !A.errors.length && !B.errors.length, [...A.errors, ...B.errors].slice(0, 4).join(" | "));
  } catch (e) { failures++; console.log("  ! " + e.message); } finally { await browser.close(); srv.close(); b.server.close(); }
  console.log(`\n${checks - failures} of ${checks} passed`); process.exit(failures ? 1 : 0);
})();
