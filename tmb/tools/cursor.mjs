#!/usr/bin/env node
/* cursor.mjs — is there a cursor whenever there is something to point at? node tools/cursor.mjs
 *
 * The browser hides the cursor for as long as the world holds the pointer, and it hands the pointer over a moment after it is asked. So every
 * road from the world to a page is walked with the pointer held, or asked for and not yet given, and it has to have been let go of at the end. Harness from full.mjs. */
import { createRequire } from "node:module"; import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright"), root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."); let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? "  ok   " : "  FAIL ") + m); };
const TYPES = { ".js": "text/javascript", ".html": "text/html", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp", ".mp3": "audio/mpeg", ".png": "image/png", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split("?")[0]); if (p.endsWith("/")) p += "index.html"; const f = path.join(root, p); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); }).listen(0);
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on("pageerror", (e) => ok(false, e.message));
await p.addInitScript(() => { localStorage.setItem("tmb:settings", JSON.stringify({ preset: 0, fillScreen: false, askFull: false, forceLandscape: false })); localStorage.setItem("tmb:debug", "1");
  const ask = Element.prototype.requestPointerLock; Element.prototype.requestPointerLock = function (o) { return new Promise((r, j) => setTimeout(() => Promise.resolve(ask.call(this, o)).then(r, j), 150)); }; /* as slow about it as a real one can be: headless, it is given at once */ });
const held = () => p.evaluate(() => !!document.pointerLockElement), settle = () => p.waitForTimeout(700), page = () => p.evaluate(() => (TMB.forge.isOpen() ? "forge" : TMB.forge.airOpen() ? "air" : TMB.menus.current() || TMB.S.mode));
/** Back in the world with the pointer held, as it is while you play: a real click, on the picture. */
async function world() {
  await p.evaluate(() => { TMB.S.me.dead = false; TMB.S.me.hp = TMB.S.me.maxHp; if (TMB.forge.isOpen() || TMB.forge.airOpen()) TMB.forge.close(); TMB.menus.close(); });
  for (let i = 0; i < 12; i++) { await p.waitForTimeout(300); if (await held()) return true; await p.mouse.click(640, 250); } ok(false, "the world would not take the pointer, so nothing after this means anything: " + JSON.stringify(await p.evaluate(() => [TMB.S.mode, TMB.S.ui, TMB.menus.current(), !!TMB.S.stuck, TMB.S.busy, document.elementFromPoint(640, 250)?.id]))); return false;
}
/** Do it, wait, and look for the cursor on the page it should have led to. */
async function road(what, want, fn, wait) { if (!(await world())) return; await p.evaluate(fn); if (wait) await p.waitForTimeout(wait); await settle(); const at = await page(), h = await held(); ok(at === want && !h, what + (at !== want ? ` (came to ${at}, not ${want})` : h ? " (no cursor)" : "")); }
try {
  await p.goto(`http://localhost:${srv.address().port}/?nosw`); await p.waitForFunction("window.TMB_DEBUG && document.getElementById('full')", null, { timeout: 90000 }); await p.evaluate(() => { TMB.S.blind = true; }); await p.waitForTimeout(500);
  await p.evaluate(() => TMB_DEBUG.start("T")); await p.waitForFunction("TMB.S.mode === 'play' && !TMB.S.busy", null, { timeout: 60000 });
  const press = "window.key = (code) => { dispatchEvent(new KeyboardEvent('keydown', { code, cancelable: true })); dispatchEvent(new KeyboardEvent('keyup', { code })); }"; await p.evaluate(press);
  await road("the pause page", "pause", () => key("Escape"));
  await road("a page nobody let go of the pointer for", "bag", () => TMB.menus.open("bag"));
  await road("a page left for the grimoire", "forge", () => { TMB.input.unlock(); TMB.menus.open("bag"); return new Promise((r) => setTimeout(() => { TMB.menus.close(); TMB.input.unlock(); TMB.forge.open({}); r(); }, 300)); });
  await road("a page left for another page", "map", () => { TMB.input.unlock(); TMB.menus.open("bag"); return new Promise((r) => setTimeout(() => { TMB.menus.close(); TMB.input.unlock(); TMB.menus.open("map"); r(); }, 300)); });
  await road("drawing on the air", "air", () => TMB.forge.openAir());
  await road("a page shut and another opened a moment later", "journal", () => { TMB.input.unlock(); TMB.menus.open("bag"); return new Promise((r) => setTimeout(() => { TMB.menus.close(); setTimeout(() => { TMB.input.unlock(); TMB.menus.open("journal"); r(); }, 4); }, 300)); });
  // the other way about: let go of and taken back in one breath, the world still has it
  if (await world()) { await p.evaluate(() => { TMB.input.unlock(); TMB.input.lock(); }); await settle(); ok(await held() && await page() === "play", "let go of and asked for at once, the world keeps the pointer"); }
  if (await world()) { await p.evaluate(() => { TMB.menus.open("bag"); }); await settle(); await p.evaluate(() => TMB.menus.close()); await settle(); ok(await held() && await page() === "play", "a page shut gives the world the pointer back"); }
  if (await world()) { await p.evaluate(() => { TMB.menus.open("settings"); }); await settle(); await p.evaluate(async () => { const { emit } = await import("./js/state.js"); emit("editTouch"); }); await settle(); ok(await p.evaluate(() => document.body.classList.contains("arranging")), "the touch buttons can be moved about"); ok(!(await held()), "and there is a cursor to do it with"); await p.evaluate(async () => { const { stopEdit } = await import("./js/touch.js"); stopEdit(); }); await p.evaluate(() => TMB.input.unlock()); await settle(); await p.mouse.click(640, 250); await settle(); ok(await held(), "and after it a click on the world takes the pointer again"); }
  if (await world()) { await p.setViewportSize({ width: 320, height: 180 }); /* it takes ninety pictures to say so */ await p.evaluate(() => { TMB.S.broken = 1; TMB.S.cam = new Proxy(TMB.S.cam, { get(o, k) { if (window.sick) throw new Error("sick"); return o[k]; } }); window.sick = 1; }); const up = await p.waitForSelector("#trouble button", { state: "attached", timeout: 30000 }).then(() => true, () => false); await settle(); ok(up && !(await held()), "something has gone wrong, and Reload can be pressed" + (up ? "" : " (it never said so)")); await p.evaluate(() => { window.sick = 0; }); ok(await p.waitForFunction("!document.getElementById('trouble') && !TMB.S.stuck", null, { timeout: 10000 }).then(() => true, () => false), "and put right again, the notice goes"); await p.setViewportSize({ width: 1280, height: 720 }); }
  await road("the page of the dead", "dead", async () => { const { emit } = await import("./js/state.js"); TMB.S.me.dead = true; emit("meDied"); }, 2200);
  await road("saved and left, the title", "title", () => { TMB.menus.open("pause"); return new Promise((r) => setTimeout(() => { [...document.querySelectorAll("#menus button")].find((q) => /Save and leave/.test(q.textContent)).click(); r(); }, 300)); }, 2500);
} catch (e) { ok(false, e.message.slice(0, 400)); }
await b.close(); srv.close(); process.exit(bad ? 1 : 0);
