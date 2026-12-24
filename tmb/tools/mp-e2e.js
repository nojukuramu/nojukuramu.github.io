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
  await page.goto(base + "/index.html"); await page.waitForFunction(() => window.TMB_DEBUG && window.TMB_DEBUG.S.mode === "title", null, { timeout: 40000 }); await page.evaluate((n) => window.TMB_DEBUG.start(n), name); await page.waitForFunction(() => window.TMB_DEBUG.S.mode === "play" && window.TMB_DEBUG.S.me, null, { timeout: 40000 }); return { ctx, page, errors, name };
}
const until = (page, fn, arg, t) => page.waitForFunction(fn, arg, { timeout: t || 15000, polling: 150 }).then(() => true, () => false);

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
    await A.page.evaluate(() => window.TMB_DEBUG.net.leave()); check("when the host leaves, the guest walks on alone", await until(B.page, () => window.TMB_DEBUG.S.net.role === "solo" && window.TMB_DEBUG.S.me && !window.TMB_DEBUG.S.friends.size)); check("nothing went wrong on the way", !A.errors.length && !B.errors.length, [...A.errors, ...B.errors].slice(0, 4).join(" | "));
  } catch (e) { failures++; console.log("  ! " + e.message); } finally { await browser.close(); srv.close(); b.server.close(); }
  console.log(`\n${checks - failures} of ${checks} passed`); process.exit(failures ? 1 : 0);
})();
