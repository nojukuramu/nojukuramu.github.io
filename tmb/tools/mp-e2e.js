#!/usr/bin/env node
/* mp-e2e.js — two travellers, two real browsers.   node tools/mp-e2e.js [--shots <dir>]
 *
 * Lifted in shape from Hacks (hacks/tools/mp-e2e.js): each page its own profile, talking over real WebRTC through
 * tools/broker.js, so nothing leaves the machine. Upgraded for a game with no rooms: one shares, the other types the code.
 * It needs window.TMB_DEBUG = { S, net, foes, hero, start(name) } from main.js when localStorage "tmb:debug" is set.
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

(async function main() {
  const srv = await serve(), b = await broker.start(0), base = "http://127.0.0.1:" + srv.address().port, browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--disable-features=WebRtcHideLocalIpsWithMdns", "--no-sandbox"] }); let A, B;
  try {
    [A, B] = await Promise.all([open(browser, base, b.port, "Ada"), open(browser, base, b.port, "Bo")]);
    const code = await A.page.evaluate(() => window.TMB_DEBUG.net.host()); check("sharing gives a six-letter code", /^[A-Z0-9]{6}$/.test(code), code);
    check("the code finds them", await B.page.evaluate((c) => window.TMB_DEBUG.net.join(c).then(() => true, (e) => e.message), code) === true);
    check("each sees the other, by name", (await until(A.page, () => [...window.TMB_DEBUG.S.friends.values()].some((f) => f.name === "Bo"))) && (await until(B.page, () => [...window.TMB_DEBUG.S.friends.values()].some((f) => f.name === "Ada"))));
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
    if (SHOT_DIR) { await A.page.screenshot({ path: path.join(SHOT_DIR, "a.png") }); await B.page.screenshot({ path: path.join(SHOT_DIR, "b.png") }); }
    await A.page.evaluate(() => window.TMB_DEBUG.net.leave()); check("when the host leaves, the guest walks on alone", await until(B.page, () => window.TMB_DEBUG.S.net.role === "solo" && window.TMB_DEBUG.S.me && !window.TMB_DEBUG.S.friends.size)); check("nothing went wrong on the way", !A.errors.length && !B.errors.length, [...A.errors, ...B.errors].slice(0, 4).join(" | "));
  } catch (e) { failures++; console.log("  ! " + e.message); } finally { await browser.close(); srv.close(); b.server.close(); }
  console.log(`\n${checks - failures} of ${checks} passed`); process.exit(failures ? 1 : 0);
})();
