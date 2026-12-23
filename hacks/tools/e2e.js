#!/usr/bin/env node
/* ============================================================
   Hacks — the game, played alone in a real browser
   `node tools/e2e.js [--shots <dir>]`

   The shape is Magic Sandbox's tools/e2e.js: serve the folder, open it in
   Chromium (software WebGL), play it the way a person would, and fail on
   anything a person would notice — including any error in the console.

   What it covers:
     - the title, the version line, settings, rebinding a key, the loadout
     - a match against bots: keys move you, bots move and fight, the HUD
       follows, the starter hack draws, time passes, somebody wins
     - the hacks panel: every lesson opens and runs, an ESP draws boxes, a
       syntax error is marked on its line, the panel survives a reopen with
       your code intact
     - practice: dummies that never shoot, and that you cannot be hurt by
     - a phone, both ways up: every button on screen, a tap jumps, the stick
       moves, and moving a button in the layout editor is remembered

   Skipped (not failed) where Playwright is not installed.
   ============================================================ */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");

let chromium;
for (const where of ["playwright", path.join(path.dirname(process.execPath), "..", "lib", "node_modules", "playwright")]) {
  try { ({ chromium } = require(where)); break; } catch (e) {}
}
if (!chromium) { console.log("playwright is not installed here; skipping the browser pass."); process.exit(0); }

const ROOT = path.resolve(__dirname, "..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json" };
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
async function open(browser, base, opts, settings) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1280, height: 720 }, serviceWorkers: "block" }, opts || {}));
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("dialog", (d) => d.accept());
  await page.addInitScript((extra) => {
    localStorage.setItem("hacks:debug", "1");
    // v2: a record as this version writes it (an unversioned one is read as v1, which turns Force landscape back on)
    if (!localStorage.getItem("hacks:v1")) localStorage.setItem("hacks:v1", JSON.stringify({ v: 2, settings: Object.assign({ quality: "low", master: 0, sfx: 0 }, extra) }));
  }, settings || {});
  await page.goto(base + "/index.html");
  await page.waitForFunction(() => window.HK_DEBUG && window.HK_DEBUG.S.mode === "title", null, { timeout: 60000 });
  return { ctx, page, errors };
}
async function until(page, fn, arg, t) {
  const end = Date.now() + (t || 20000);
  for (;;) {
    if (await page.evaluate(fn, arg)) return true;
    if (Date.now() > end) throw new Error("timed out waiting for: " + fn.toString().slice(0, 160));
    await page.waitForTimeout(150);
  }
}
const soft = (p) => p.then(() => true, () => false);
async function shot(page, name) { if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, name + ".png") }); }
/**
 * The two things that drifted apart on some screens: the crosshair must be the centre of the
 * drawn picture, and aiming a gun must put its sights there too.
 */
async function alignment(page, where) {
  const r = await page.evaluate(() => {
    const gl = document.getElementById("gl").getBoundingClientRect(), ch = document.getElementById("crosshair").getBoundingClientRect();
    return { glx: gl.left + gl.width / 2, gly: gl.top + gl.height / 2, chx: ch.left, chy: ch.top, w: gl.width, h: gl.height, iw: innerWidth, ih: innerHeight };
  });
  check("on " + where + ", the crosshair is the centre of the picture", Math.abs(r.glx - r.chx) <= 1 && Math.abs(r.gly - r.chy) <= 1 && Math.abs(r.h - r.ih) <= 1, JSON.stringify(r));
  const ok = await soft(until(page, async () => (await import("./js/models.js")).modelsReady(), null, 30000));
  const sight = await page.evaluate(async () => {
    const { S } = window.HK_DEBUG;
    const V = await import("./js/viewmodel.js");
    const was = S.paused;
    S.paused = true;
    // on a slow machine a bot may have got you by now, and the dead hold no gun to measure
    if (!S.me.alive) window.HK_DEBUG.game.spawn(S.me);
    S.me.arms.cur = 0; S.me.arms.reloadT = 0; S.me.arms.swapT = 0;
    const out = [];
    for (const slot of [0, 1]) {
      S.me.arms.cur = slot; S.me.arms.ads = 1;
      for (let i = 0; i < 12; i++) await new Promise((r) => requestAnimationFrame(r));
      S.me.arms.ads = 1;
      await new Promise((r) => requestAnimationFrame(r));
      out.push(V.sightOnScreen());
    }
    S.me.arms.ads = 0; S.me.arms.cur = 0; S.paused = was;
    return out;
  });
  check("on " + where + ", aiming puts both guns' sights on the centre", ok && sight.every((s) => s && Math.abs(s.x) < 0.02 && Math.abs(s.y) < 0.02), JSON.stringify(sight));
}

/** Run the match forward by `seconds` of game time, as fast as the machine allows. */
const fastForward = (page, seconds) => page.evaluate((s) => { const { game } = window.HK_DEBUG; for (let i = 0; i < s * 64; i++) game.tick(game.TICK); }, seconds);

(async function main() {
  const srv = await serve();
  const base = "http://127.0.0.1:" + srv.address().port;
  const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--no-sandbox"] });
  const pages = [];
  try {
    console.log("\nThe title");
    const D = await open(browser, base); pages.push(D);
    const p = D.page;
    check("the title screen is up", await p.isVisible("#scr-title"));
    check("the loading screen lifts once the arena is drawn and the models are in", await soft(until(p, () => document.getElementById("loading").hidden, null, 30000)) &&
      await p.evaluate(async () => (await import("./js/models.js")).modelsProgress() === 1));
    await p.keyboard.press("ArrowDown");
    const at0 = await p.evaluate(() => document.activeElement.id);
    await p.keyboard.press("ArrowDown");
    check("the arrow keys walk the menu", at0 === "btnMulti" && await p.evaluate(() => document.activeElement.id) === "btnQuickTitle", at0);
    check("the version line says which version", /Version \d/.test(await p.textContent("#verLine")));
    await shot(p, "01-title");

    console.log("\nSettings");
    await p.click("#btnSettings");
    await p.click('#setTabs [data-tab="keys"]');
    await p.click('#bindList .key[data-act="jump"][data-i="0"]');
    check("clicking a key asks for a new one", await p.isVisible("#bindCapture"));
    await p.keyboard.press("KeyJ");
    check("the new key is bound", await p.evaluate(() => window.HK_DEBUG.save.data.binds.jump[0] === "KeyJ"));
    await p.click('#bindList .key[data-act="melee"][data-i="0"]');
    await p.keyboard.press("KeyJ");
    check("a key does one thing: binding it elsewhere takes it off jump", await p.evaluate(() => window.HK_DEBUG.save.data.binds.jump[0] === "" && window.HK_DEBUG.save.data.binds.melee[0] === "KeyJ"));
    await p.click("#btnResetKeys");
    check("reset puts every key back", await p.evaluate(() => window.HK_DEBUG.save.data.binds.jump[0] === "Space"));
    await p.click('#setTabs [data-tab="controls"]');
    await p.evaluate(() => { const r = document.getElementById("stSens"); r.value = 2.5; r.dispatchEvent(new Event("input")); });
    check("a slider changes the setting", await p.evaluate(() => window.HK_DEBUG.save.settings.sens === 2.5));
    await p.click("#scr-settings [data-back]");

    console.log("\nLoadout");
    await p.click("#btnLoadout");
    check("eight guns and the grapple, two blades and four utilities to choose from", (await p.$$("#loPrimary .card")).length === 9 && (await p.$$("#loMelee .card")).length === 2 && (await p.$$("#loUtility .card")).length === 4);
    await p.click('#loPrimary .card[data-id="mauler"]');
    await p.click('[data-lotab="2"]');
    check("only the slot you are on is listed", await p.isVisible("#loMelee") && !await p.isVisible("#loPrimary"));
    await p.click('#loMelee .card[data-id="lancer"]');
    check("every weapon shows its own picture", await p.evaluate(() => { const c = [...document.querySelectorAll("#scr-loadout .card, #scr-loadout .lotab")]; return c.length > 20 && c.every((x) => x.querySelector("img.wpic") && x.querySelector("img.wpic").naturalWidth > 0); }));
    check("the fighter behind the menu holds the one you picked", await soft(until(p, async () => { const f = (await import("./js/figures.js")).figureOf(-1); return !!f && f.kind === "human" && f.held.key === "lancer"; }, null, 5000)));
    check("the choice is kept", await p.evaluate(() => { const l = window.HK_DEBUG.save.data.loadout; return l.primary === "mauler" && l.melee === "lancer"; }));
    await p.click("#scr-loadout [data-back]");

    console.log("\nA match against bots");
    await p.click("#btnPlay");
    await p.evaluate(() => { const r = document.getElementById("spBots"); r.value = 5; r.dispatchEvent(new Event("input")); });
    await p.click('#spDiff [data-v="hard"]');
    // watched from inside the page: by the time a click has reported back, a cover that came and went is history
    await p.evaluate(() => { const L = document.getElementById("loading"); window.__covered = false; new MutationObserver(() => { if (!L.hidden && !L.classList.contains("gone") && /arena/.test(document.getElementById("loadText").textContent)) window.__covered = true; }).observe(L, { attributes: true }); });
    await p.click("#btnPlayGo");
    check("starting a match covers the screen while it is built", await soft(until(p, () => window.__covered, null, 5000)));
    await shot(p, "01-loading");
    const t0 = await p.evaluate(() => window.HK_DEBUG.S.tick);
    check("and the world waits behind the cover", await p.evaluate(async (t) => { const L = await import("./js/loader.js"); return !L.covering() || window.HK_DEBUG.S.tick === t; }, t0));
    check("then the cover lifts", await soft(until(p, () => document.getElementById("loading").hidden, null, 15000)));
    await until(p, () => window.HK_DEBUG.S.mode === "play" && window.HK_DEBUG.S.me && window.HK_DEBUG.S.me.alive);
    check("the match starts with you and five bots", await p.evaluate(() => window.HK_DEBUG.S.actors.length === 6 && window.HK_DEBUG.S.actors.filter((a) => a.kind === "bot").length === 5));
    check("your loadout is in your hands", await p.evaluate(() => window.HK_DEBUG.S.me.arms.slots[0] === "mauler" && window.HK_DEBUG.S.me.arms.melee === "lancer"));
    check("the HUD is up", await p.isVisible("#hud") && await soft(until(p, () => /FFA/.test(document.getElementById("modeName").textContent), null, 5000)));
    check("the starter hack runs and draws", await soft(until(p, () => { const h = window.HK_DEBUG.hackapi; return h.running() === 1; }, null, 15000)));
    await alignment(p, "a computer");
    // the buy menu: B, then 2 (secondary), then 9 (the grapple): in your hands at once, early in a life
    await p.evaluate(() => { const { S, game } = window.HK_DEBUG; game.spawn(S.me); });
    await p.keyboard.press("KeyB");
    check("B opens the buy menu, over the game", await soft(until(p, () => !document.getElementById("buy").hidden && !window.HK_DEBUG.S.paused, null, 2000)));
    await p.keyboard.press("Digit2");
    check("2 opens the secondaries", /Secondary/i.test(await p.textContent("#buyTitle")));
    await p.keyboard.press("Digit9");
    check("9 buys the grapple, in your hands now and in your loadout", await soft(until(p, () => { const { S, save } = window.HK_DEBUG; return S.me.arms.slots[1] === "grapple" && save.data.loadout.secondary === "grapple"; }, null, 2000)));
    await p.keyboard.press("KeyB");
    check("and B closes it", await p.evaluate(() => document.getElementById("buy").hidden));
    check("the guns and the bodies load", await soft(until(p, async () => (await import("./js/models.js")).modelsReady(), null, 30000)));
    const body = await p.evaluate(async () => {
      const { S } = window.HK_DEBUG;
      const F = await import("./js/figures.js");
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const a = S.actors.find((x) => x.kind === "bot" && x.alive && x.heard);
      const f = a && F.figureOf(a.id);
      if (!f || f.kind !== "human") return { kind: f && f.kind };
      f.g.updateMatrixWorld(true);
      const e = f.rig.b.RightHand.matrixWorld.elements;
      const d = Math.hypot(e[12] - a.bones[30] - f.g.position.x, e[13] - a.bones[31] - f.g.position.y, e[14] - a.bones[32] - f.g.position.z);
      return { kind: f.kind, d };
    });
    check("players are drawn as bodies posed on their bones", body.kind === "human" && body.d < 0.15, JSON.stringify(body));
    await p.waitForTimeout(600);
    // software WebGL can be a few frames a second here, and a slow frame pays out at most a quarter
    // of a second of ticks: hold W until the walk shows, rather than for a fixed time
    const x0 = await p.evaluate(() => [window.HK_DEBUG.S.me.body.x, window.HK_DEBUG.S.me.body.z]);
    await p.keyboard.down("KeyW");
    const walkedW = await soft(until(p, (x0) => Math.hypot(window.HK_DEBUG.S.me.body.x - x0[0], window.HK_DEBUG.S.me.body.z - x0[1]) > 1, x0, 6000));
    await p.keyboard.up("KeyW");
    const x1 = await p.evaluate(() => [window.HK_DEBUG.S.me.body.x, window.HK_DEBUG.S.me.body.z]);
    check("W walks you forward", walkedW, JSON.stringify([x0, x1]));
    // software WebGL can be a few frames a second here; game time still runs in real time, so wait on the outcome
    await until(p, () => window.HK_DEBUG.S.me.body.onGround, null, 5000);
    const y0 = await p.evaluate(() => window.HK_DEBUG.S.me.body.y);
    await p.evaluate(() => dispatchEvent(new KeyboardEvent("keydown", { code: "Space", key: " " })));
    // the top of the jump, kept by the page itself: a poll can miss it when a frame takes half a second
    const jumped = await p.evaluate((y) => new Promise((res) => {
      const t0 = performance.now();
      const look = () => { if (window.HK_DEBUG.S.me.body.y > y + 0.3) res(true); else if (performance.now() - t0 > 6000) res(false); else setTimeout(look, 4); };
      look();
    }), y0);
    await p.evaluate(() => dispatchEvent(new KeyboardEvent("keyup", { code: "Space", key: " " })));
    check("Space jumps", jumped);
    // hold, toggle and mixed, on the crouch key
    const crouchOn = () => p.evaluate(async () => { const I = await import("./js/input.js"); const { B } = await import("./js/movement.js"); return !!(I.buildCmd().buttons & B.CROUCH); });
    const key = (type) => p.evaluate((type) => dispatchEvent(new KeyboardEvent(type, { code: "KeyC", key: "c" })), type);
    // down and up in one go: two trips to a slow page can take longer than a "long press"
    const tap = () => p.evaluate(() => { for (const type of ["keydown", "keyup"]) dispatchEvent(new KeyboardEvent(type, { code: "KeyC", key: "c" })); });
    await p.evaluate(() => { window.HK_DEBUG.save.settings.keyModes.crouch = "toggle"; });
    await tap(); const t1 = await crouchOn(); await tap(); const t2 = await crouchOn();
    check("a toggled key: one press on, the next off", t1 && !t2, JSON.stringify([t1, t2]));
    await p.evaluate(() => { window.HK_DEBUG.save.settings.keyModes.crouch = "mixed"; });
    await tap(); const m1 = await crouchOn(); await tap(); const m2 = await crouchOn();
    await key("keydown"); await p.waitForTimeout(450); const m3 = await crouchOn(); await key("keyup"); const m4 = await crouchOn();
    check("a mixed key: a tap toggles, a long press holds", m1 && !m2 && m3 && !m4, JSON.stringify([m1, m2, m3, m4]));
    await p.evaluate(() => { window.HK_DEBUG.save.settings.keyModes.crouch = "hold"; });
    // a slide widens the view by its speed; the setting turns it off
    const fovAt = (sliding, speed, fx) => p.evaluate(async ([sliding, speed, fx]) => {
      const { S, save } = window.HK_DEBUG;
      S.paused = true; save.settings.fovFx = fx;
      const b = S.me.body; b.sliding = sliding; b.sprinting = false; b.vx = 0; b.vz = -speed; b.onGround = true;
      for (let i = 0; i < 40; i++) await new Promise((r) => requestAnimationFrame(r));
      const f = S.cam.fov;
      b.sliding = false; b.vz = 0; save.settings.fovFx = true; S.paused = false;
      return f;
    }, [sliding, speed, fx]);
    const fovs = [await fovAt(false, 0, true), await fovAt(true, 7, true), await fovAt(true, 13, true), await fovAt(true, 13, false)];
    check("a slide widens the view, more the faster it goes, unless that is switched off", fovs[1] > fovs[0] + 1 && fovs[2] > fovs[1] + 1 && Math.abs(fovs[3] - fovs[0]) < 0.5, fovs.map((f) => f.toFixed(1)).join(", "));
    await shot(p, "02-match");
    const bots0 = await p.evaluate(() => window.HK_DEBUG.S.actors.filter((a) => a.kind === "bot").map((a) => [a.body.x, a.body.z]));
    await fastForward(p, 3);
    const botsMoved = await p.evaluate((b0) => window.HK_DEBUG.S.actors.filter((a) => a.kind === "bot").filter((a, i) => Math.hypot(a.body.x - b0[i][0], a.body.z - b0[i][1]) > 2).length, bots0);
    check("bots find their way around", botsMoved >= 3, botsMoved + " of 5 moved");
    await p.evaluate(() => { window.HK_DEBUG.S.me.body.gravityScale = 1; });
    await fastForward(p, 60);
    const kills = await p.evaluate(() => Object.values(window.HK_DEBUG.S.match.score.k).reduce((s, v) => s + v, 0));
    check("a minute later, somebody has been killed", kills > 0, kills);
    check("the kill feed says who", await soft(until(p, () => document.getElementById("killfeed").children.length > 0, null, 3000)));
    await p.keyboard.down("Tab");
    await p.waitForTimeout(200);
    check("Tab shows the scoreboard", await p.isVisible("#scoreboard") && (await p.$$("#scoreboard tr")).length === 7);
    await p.keyboard.up("Tab");
    await p.waitForTimeout(200);
    check("and letting go hides it", !(await p.isVisible("#scoreboard")));
    // from here on the checks are about the controls, not the fight: the bots stand down (they lob grenades
    // and fire cannons now, and at a software renderer's frame rate a check could die waiting), and you live
    const calm = () => p.evaluate(() => { const { S, game } = window.HK_DEBUG; for (const b of S.actors) if (b.kind === "bot") b.passive = true; S.throwables.length = 0; S.clouds.length = 0; if (!S.me.alive) game.spawn(S.me); });
    await calm();

    console.log("\nThe hacks panel");
    await p.keyboard.press("KeyH");
    await until(p, () => !document.getElementById("hackPanel").hidden);
    check("H opens the hacks panel", true);
    check("solo play pauses while it is open", await p.evaluate(() => window.HK_DEBUG.S.paused));
    check("the starter hack's code is in the editor", /Hello, hacker/.test(await p.inputValue("#editor textarea")));
    await p.click('#hpTabs [data-htab="learn"]');
    const lessons = await p.$$("#hpLearn .lrow[data-goto]");
    check("the Learn tab lists the lessons", lessons.length >= 12, lessons.length);
    // the lesson pane once fell into the hack list's 210-pixel column; it must have the panel's width
    const learnW = await p.evaluate(() => document.querySelector('#hackPanel [data-hpane="learn"]').getBoundingClientRect().width);
    check("the Learn tab uses the panel's whole width", learnW > 1000, Math.round(learnW));
    await p.click('#hpLearn .lrow[data-goto="boxes"]');
    check("picking a lesson shows that lesson", /Boxes through walls/.test(await p.textContent("#hpLearn .lesson h2")));
    await p.click('#hpLearn [data-lesson="boxes"]');
    await until(p, () => window.HK_DEBUG.hackapi.running() === 2, null, 10000);
    check("a lesson opens as a new hack, running", /screen\.toScreen/.test(await p.inputValue("#editor textarea")));
    await p.click("#hpClose");
    await calm();
    // six metres from a bot, facing it, somewhere a body fits (the arena has pillars and ramps to land inside)
    await p.evaluate(async () => {
      const { S } = window.HK_DEBUG; const MV = await import("./js/movement.js");
      for (const e of S.actors.filter((a) => a.kind === "bot" && a.alive)) for (const [dx, dz] of [[6, 0], [-6, 0], [0, 6], [0, -6]]) {
        const x = e.body.x + dx, z = e.body.z + dz, y = e.body.y + 0.02;
        if (!MV.fits(S.world, x, y, z, false)) continue;
        const b = S.me.body; b.x = x; b.z = z; b.y = y; b.vx = b.vy = b.vz = 0; S.me.px = x; S.me.pz = z; S.me.py = y;
        S.view.yaw = Math.atan2(dx, dz); S.view.pitch = -0.05;
        return;
      }
    });
    const boxes = await soft(until(p, () => { const d = window.HK_DEBUG.hackapi; return d.running() === 2; }, null, 5000));
    await p.waitForTimeout(800);
    const draws = await p.evaluate(() => { const c = document.getElementById("overlay"); const g = c.getContext("2d"); const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 0) n++; return n; });
    check("the ESP draws on the overlay", boxes && draws > 200, draws);
    await shot(p, "03-esp");
    await p.keyboard.press("KeyH");
    await until(p, () => !document.getElementById("hackPanel").hidden);
    await p.click('#hpTabs [data-htab="code"]');
    await p.click("#editor textarea");
    await p.keyboard.press("Control+End");
    await p.keyboard.type("\nconst broken = ;\n");
    await p.click("#hpRun");
    await until(p, () => !!document.querySelector("#editor .ed-gutter .err"), null, 8000);
    const errLine = await p.textContent("#editor .ed-gutter .err");
    const codeLines = (await p.inputValue("#editor textarea")).split("\n");
    check("a syntax error is marked on its own line", codeLines[+errLine - 1] && codeLines[+errLine - 1].includes("broken"), errLine);
    // the console redraws on a timer, so give it a moment
    check("and explained in the console", await soft(until(p, () => /SyntaxError/.test(document.getElementById("hpLog").textContent), null, 4000)));
    await p.click("#hpClose");
    await p.keyboard.press("KeyH");
    await until(p, () => !document.getElementById("hackPanel").hidden);
    check("reopening the panel keeps the code as it was typed", (await p.inputValue("#editor textarea")).includes("const broken = ;"));
    await p.click("#hpClose");

    console.log("\nMedals, the grapple, the scope and the death camera");
    await p.evaluate(() => { const { S, game } = window.HK_DEBUG; const e = S.actors.find((a) => a.kind === "bot" && a.alive); game.hitActor(e, 999, S.me, { weapon: "kestrel", part: "nut" }); });
    check("a nut shot kill is a medal under the crosshair, and across the middle", await soft(until(p, () => /Nut shot/.test(document.getElementById("killNote").textContent) && !document.getElementById("medal").hidden, null, 3000)));
    await until(p, () => window.HK_DEBUG.S.me.alive, null, 20000);   // a respawn is game time, and game time runs slow at a few frames a second
    await p.evaluate(async () => {
      const { on } = await import("./js/state.js");
      window.__hookEv = []; window.__hookSeen = false;
      // the match stops the moment the hook bites, so a pull that ends within a frame (a wall a step away) still shows
      on("move", (a, e) => { if (a === window.HK_DEBUG.S.me && /^hook/.test(e)) { window.__hookEv.push(e); if (e === "hookhit" || e === "hookgrab") window.HK_DEBUG.S.paused = true; } });
      const tick = () => { if (!document.getElementById("hookInd").hidden) window.__hookSeen = true; if (window.__hookEv.length < 50) requestAnimationFrame(tick); };
      tick();
      // from a spot with open floor ahead, not wherever the respawn was: a wall a step away ends the pull inside one slow frame
      const { S } = window.HK_DEBUG;
      Object.assign(S.me.body, { x: 36, y: 0.02, z: 3, vx: 0, vy: 0, vz: 0 }); S.view.yaw = Math.atan2(36, 3);
      S.view.pitch = -0.12;   // the floor a dozen metres out: a pull long enough for the HUD to be seen
    });
    // the grapple is a gun: its slot's number draws it, and Fire (held, here as the touch layer holds it) sends the hook
    await p.keyboard.press("Digit2");
    check("its slot's number draws the grappling gun", await soft(until(p, () => window.HK_DEBUG.S.me.arms.cur === 1 && /Grappling gun/.test(document.getElementById("gunName").textContent), null, 2000)));
    await p.evaluate(async () => { const I = await import("./js/input.js"); I.touchState.held.add("fire"); I.touchPress("fire"); });
    await soft(until(p, () => window.__hookEv.some((e) => e !== "hookfire") && window.__hookSeen, null, 3000));
    await p.evaluate(async () => { window.HK_DEBUG.S.paused = false; const I = await import("./js/input.js"); I.touchState.held.delete("fire"); I.touchRelease("fire"); });
    const hookEv = await p.evaluate(() => window.__hookEv.join(",") + (window.__hookSeen ? " · shown" : ""));
    check("holding Fire with the grapple out fires the hook, it bites, and the HUD shows its pull", /hookfire/.test(hookEv) && /hookhit|hookgrab/.test(hookEv) && /shown/.test(hookEv), hookEv);
    await p.keyboard.press("Digit1");
    check("and another number puts it away again", await soft(until(p, () => window.HK_DEBUG.S.me.arms.cur !== 1, null, 2000)));
    // the lunge is the blade's right click: with the blade out, Aim held charges a lunge
    await p.keyboard.press("Digit3");
    await until(p, () => window.HK_DEBUG.S.me.arms.cur === 2 && window.HK_DEBUG.S.me.arms.swapT <= 0, null, 2000);
    await p.evaluate(async () => { const I = await import("./js/input.js"); I.touchState.held.add("ads"); I.touchPress("ads"); });
    check("with the blade out, Aim held charges a lunge", await soft(until(p, () => window.HK_DEBUG.S.me.body.lunge === 1, null, 2000)));
    await p.evaluate(async () => { const I = await import("./js/input.js"); I.touchState.held.delete("ads"); I.touchRelease("ads"); });
    await p.keyboard.press("Digit1");
    await calm();
    // asking to run stands you up: crouch held, then W and Shift
    await p.keyboard.down("KeyC");
    await until(p, () => window.HK_DEBUG.S.me.body.crouched, null, 2000);
    await p.keyboard.down("KeyW"); await p.keyboard.down("ShiftLeft");
    check("sprinting stands you up out of a crouch, even with crouch still held", await soft(until(p, () => !window.HK_DEBUG.S.me.body.crouched && window.HK_DEBUG.S.me.body.sprinting, null, 2000)));
    await p.keyboard.up("ShiftLeft"); await p.keyboard.up("KeyW"); await p.keyboard.up("KeyC");
    // auto-run: = sets you running with no key held; W takes it away
    await p.keyboard.press("Equal");
    // (the state, not the distance: the last test may have left you facing a wall)
    check("auto-run runs with nothing held", await soft(until(p, async () => (await import("./js/input.js")).autoRunning() && window.HK_DEBUG.S.me.body.sprinting, null, 3000)));
    await p.keyboard.press("KeyW");
    // the press is read at the next tick, which at a software renderer's frame rate may not have come yet
    check("and a move key ends it", await soft(until(p, async () => !(await import("./js/input.js")).autoRunning(), null, 3000)));
    // aim held, and the zoom pressed once, through the game's own command hook
    await p.evaluate(async () => {
      const { S, game, hackapi } = window.HK_DEBUG; const input = await import("./js/input.js");
      const A = S.me.arms; A.slots[0] = "condor"; A.ammo[0] = 4; A.cur = 0; A.swapT = 0;
      let n = 0;
      game.setLocalCmd(() => { const c = hackapi.patch(input.buildCmd()); c.buttons |= 16; if (++n === 50) c.buttons |= 512; return c; });
    });
    check("a sniper aimed is looked at through its scope, and Z doubles its zoom", await soft(until(p, () => !document.getElementById("scope").hidden && window.HK_DEBUG.S.cam.zoom > 9, null, 4000)), await p.evaluate(() => window.HK_DEBUG.S.cam.zoom));
    await p.evaluate(() => { const { S, game } = window.HK_DEBUG; const e = S.actors.find((a) => a.kind === "bot" && a.alive); game.applyDamage(S.me, 999, e.id, { weapon: "kestrel", part: "body" }); });
    check("dying puts the scope away: the spectator's view is plain", await soft(until(p, () => document.getElementById("scope").hidden && window.HK_DEBUG.S.cam.zoom === 1 && !window.HK_DEBUG.S.me.alive, null, 3000)));
    await p.evaluate(async () => { const { game, hackapi } = window.HK_DEBUG; const input = await import("./js/input.js"); game.setLocalCmd(() => hackapi.patch(input.buildCmd())); });
    await until(p, () => window.HK_DEBUG.S.me.alive, null, 20000);   // a respawn is game time, and game time runs slow at a few frames a second

    console.log("\nPause, and the end of a match");
    await p.keyboard.press("Escape");
    await until(p, () => !document.getElementById("scr-pause").hidden);
    check("Escape pauses", await p.evaluate(() => window.HK_DEBUG.S.paused));
    await p.click("#btnResume");
    check("and Resume goes back", await p.evaluate(() => !window.HK_DEBUG.S.paused && document.getElementById("menus").hidden));
    await p.evaluate(() => { const { S, game } = window.HK_DEBUG; S.match.score.target = (S.match.score.k[S.me.id] || 0) + 1; const e = S.actors.find((a) => a.kind === "bot" && a.alive); game.hitActor(e, 999, S.me, { weapon: "mauler", part: "head" }); });
    await until(p, () => !document.getElementById("scr-results").hidden, null, 8000);
    check("reaching the kill count ends it: you win", /You win/.test(await p.textContent("#resTitle")));
    await shot(p, "04-results");
    await p.click("#btnResAgain");
    await until(p, () => window.HK_DEBUG.S.mode === "play" && !window.HK_DEBUG.S.match.over && document.getElementById("scr-results").hidden);
    check("Play again starts a fresh match", await p.evaluate(() => Object.keys(window.HK_DEBUG.S.match.score.k).length === 0));
    await p.keyboard.press("Escape");
    await p.click("#btnQuit");
    await until(p, () => window.HK_DEBUG.S.mode === "title" && !document.getElementById("scr-title").hidden);
    check("Leave goes back to the title", true);

    console.log("\nPractice");
    await p.click("#btnPractice");
    await until(p, () => window.HK_DEBUG.S.mode === "play" && window.HK_DEBUG.S.match.mode === "practice");
    check("practice has dummies to aim at", await p.evaluate(() => window.HK_DEBUG.S.actors.filter((a) => a.kind === "bot" && a.passive).length === 4));
    await fastForward(p, 20);
    check("dummies never shoot, and nothing hurts you", await p.evaluate(() => window.HK_DEBUG.S.me.hp === 100 && window.HK_DEBUG.S.me.alive && window.HK_DEBUG.S.me.arms.shots === 0));
    check("no errors on the desktop", D.errors.length === 0, D.errors.slice(0, 4).join(" | "));
    await D.ctx.close();

    for (const [label, vw, vh] of [["held sideways", 844, 390], ["held upright", 390, 844]]) {
      console.log("\nA phone " + label);
      // upright here means upright: Force landscape (on by default on phones) is its own case below
      const M = await open(browser, base, { viewport: { width: vw, height: vh }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, vh > vw ? { forceLandscape: false } : null); pages.push(M);
      const q = M.page;
      await q.tap("#btnPlay"); await q.tap("#btnPlayGo");
      await until(q, () => window.HK_DEBUG.S.mode === "play" && document.body.classList.contains("touchOn"));
      check("the touch controls are up", await q.isVisible("#touch"));
      await alignment(q, "this phone");
      const rects = await q.$$eval(".tbtn", (els) => els.map((e) => { const r = e.getBoundingClientRect(); return [e.dataset.id, r.left, r.top, r.right, r.bottom]; }));
      const off = rects.filter((r) => r[1] < 0 || r[2] < 0 || r[3] > vw + 0.5 || r[4] > vh + 0.5);
      check("all " + rects.length + " buttons are on screen, all the time", rects.length === 16 && off.length === 0, JSON.stringify(off));
      await q.waitForTimeout(400);
      const y0 = await q.evaluate(() => window.HK_DEBUG.S.me.body.y);
      const jb = await q.$('.tbtn[data-id="jump"]'), jr = await jb.boundingBox();
      await q.evaluate(([x, y]) => {
        const t = document.querySelector('.tbtn[data-id="jump"]');
        t.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 7, clientX: x, clientY: y, pointerType: "touch" }));
      }, [jr.x + jr.width / 2, jr.y + jr.height / 2]);
      const upped = await soft(until(q, (y) => window.HK_DEBUG.S.me.body.y > y + 0.3, y0, 3000));
      await q.evaluate(() => dispatchEvent(new PointerEvent("pointerup", { pointerId: 7, pointerType: "touch" })));
      check("the jump button jumps", upped);
      const sb = await (await q.$(".tbtn.stick")).boundingBox();
      const p0 = await q.evaluate(() => [window.HK_DEBUG.S.me.body.x, window.HK_DEBUG.S.me.body.z]);
      await q.evaluate(([x, y, r]) => {
        const t = document.querySelector(".tbtn.stick");
        t.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 8, clientX: x, clientY: y, pointerType: "touch" }));
        dispatchEvent(new PointerEvent("pointermove", { pointerId: 8, clientX: x, clientY: y - r, pointerType: "touch" }));
      }, [sb.x + sb.width / 2, sb.y + sb.height / 2, sb.width / 2]);
      const walked = await soft(until(q, (p0) => Math.hypot(window.HK_DEBUG.S.me.body.x - p0[0], window.HK_DEBUG.S.me.body.z - p0[1]) > 1, p0, 6000));
      await q.evaluate(() => dispatchEvent(new PointerEvent("pointerup", { pointerId: 8, pointerType: "touch" })));
      check("pushing the stick moves you", walked);
      // past the ring is a run; on up to the lock and let go is auto-run; touching the stick ends it
      const run = await q.evaluate(async () => {
        const I = await import("./js/input.js");
        const t = document.querySelector(".tbtn.stick"), r = t.getBoundingClientRect();
        const x = r.left + r.width / 2, y = r.top + r.height / 2, rad = r.width / 2;
        t.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 9, clientX: x, clientY: y, pointerType: "touch" }));
        dispatchEvent(new PointerEvent("pointermove", { pointerId: 9, clientX: x, clientY: y - rad * 0.8, pointerType: "touch" }));
        const inside = !!I.touchState.autoSprint;
        dispatchEvent(new PointerEvent("pointermove", { pointerId: 9, clientX: x, clientY: y - rad * 1.3, pointerType: "touch" }));
        const past = !!I.touchState.autoSprint;
        dispatchEvent(new PointerEvent("pointermove", { pointerId: 9, clientX: x, clientY: y - rad * 2.1, pointerType: "touch" }));
        const armed = t.classList.contains("armed");
        dispatchEvent(new PointerEvent("pointerup", { pointerId: 9, pointerType: "touch" }));
        const locked = I.autoRunning();
        t.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 9, clientX: x, clientY: y, pointerType: "touch" }));
        dispatchEvent(new PointerEvent("pointerup", { pointerId: 9, pointerType: "touch" }));
        return { inside, past, armed, locked, after: I.autoRunning() };
      });
      check("the stick runs past its ring, locks into auto-run above it, and a touch on it takes over again", !run.inside && run.past && run.armed && run.locked && !run.after, JSON.stringify(run));
      // a thumb that misses the stick, low on the left, is the stick anyway
      const fl = await q.evaluate(async () => {
        const I = await import("./js/input.js");
        const look = document.getElementById("touchLook"), x = innerWidth * 0.3, y = innerHeight * (innerWidth > innerHeight ? 0.55 : 0.68);
        look.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 10, clientX: x, clientY: y, pointerType: "touch" }));
        dispatchEvent(new PointerEvent("pointermove", { pointerId: 10, clientX: x, clientY: y - 40, pointerType: "touch" }));
        const fwd = I.touchState.fwd;
        dispatchEvent(new PointerEvent("pointerup", { pointerId: 10, pointerType: "touch" }));
        return fwd;
      });
      check("a floating stick: a touch low on the left moves you", fl > 0.3, fl);
      // the grapple has no button of its own: it is a weapon, reached by Next weapon, and Fire then shows the hook
      check("there is no grapple button any more", await q.evaluate(() => !document.querySelector('.tbtn[data-id="hook"]')));
      await q.evaluate(() => { const { S, game } = window.HK_DEBUG; game.buy(S.me, "secondary", "grapple", true); S.me.arms.cur = 0; });
      const tapSwap = () => q.evaluate(() => { const t = document.querySelector('.tbtn[data-id="swap"]'), r = t.getBoundingClientRect(); t.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 11, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, pointerType: "touch" })); dispatchEvent(new PointerEvent("pointerup", { pointerId: 11, pointerType: "touch" })); });
      await tapSwap();
      check("Next weapon draws the grapple, and Fire becomes its trigger", await soft(until(q, () => window.HK_DEBUG.S.me.arms.cur === 1 && document.querySelector('.tbtn[data-id="fire"]').dataset.icon === "hook", null, 3000)));
      // back to the primary, where Aim is the sights again
      await q.evaluate(() => { const A = window.HK_DEBUG.S.me.arms; A.cur = 0; A.swapT = 0; });
      // a hack that waits for a key gets a button of its own, which holds that key down
      await q.evaluate(() => { const { save, hackapi } = window.HK_DEBUG; const h = { id: "keybtn01", name: "key test", code: 'const k = ui.key("Hold to fly", "KeyF"); on("tick", () => { globalThis.__down = k.down; });', on: false }; save.data.hacks.push(h); hackapi.run("keybtn01"); });
      check("a running hack's ui.key gets a touch button of its own", await soft(until(q, () => !!document.querySelector('.tbtn.custom[data-id="h:Hold to fly"]'), null, 5000)));
      const held = await q.evaluate(async () => {
        const t = document.querySelector('.tbtn.custom'), r = t.getBoundingClientRect();
        t.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 21, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, pointerType: "touch" }));
        const I = await import("./js/input.js");
        const during = I.heldCodes().includes("KeyF");
        dispatchEvent(new PointerEvent("pointerup", { pointerId: 21, pointerType: "touch" }));
        return [during, I.heldCodes().includes("KeyF")];
      });
      check("holding it holds the hack's key; letting go lets go", held[0] && !held[1], JSON.stringify(held));
      await q.evaluate(() => { const { save, hackapi } = window.HK_DEBUG; hackapi.stop("keybtn01"); save.data.hacks = save.data.hacks.filter((h) => h.id !== "keybtn01"); });
      check("and it goes when the hack stops", await soft(until(q, () => !document.querySelector(".tbtn.custom"), null, 3000)));
      // Aim starts as a toggle on touch: a tap latches it, lit, and the next tap lets go
      const tapBtn = (id) => q.evaluate((id) => {
        const t = document.querySelector('.tbtn[data-id="' + id + '"]'), r = t.getBoundingClientRect();
        t.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 11, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, pointerType: "touch" }));
        dispatchEvent(new PointerEvent("pointerup", { pointerId: 11, pointerType: "touch" }));
      }, id);
      const aimOn = () => q.evaluate(async () => { const I = await import("./js/input.js"); const { B } = await import("./js/movement.js"); return { on: !!(I.buildCmd().buttons & B.ADS), lit: document.querySelector('.tbtn[data-id="ads"]').classList.contains("latched") }; });
      await tapBtn("ads"); const a1 = await aimOn(); await tapBtn("ads"); const a2 = await aimOn();
      check("tapping Aim latches it, and lights it; tapping again lets go", a1.on && a1.lit && !a2.on && !a2.lit, JSON.stringify([a1, a2]));
      await shot(q, "05-phone-" + (vw > vh ? "landscape" : "portrait"));
      // move the fire button
      await q.evaluate(() => { window.HK_DEBUG.S.paused = true; });
      await q.tap('.tbtn[data-id="menu"]');
      await until(q, () => !document.getElementById("scr-pause").hidden);
      await q.tap("#btnPauseSettings");
      await q.tap('#setTabs [data-tab="touch"]');
      await q.tap("#btnEditTouch");
      await until(q, () => document.body.classList.contains("touchEditing"));
      // every button, as circles, and the editor's bar: nothing may cover anything, or it cannot be picked up again
      const overlaps = () => q.evaluate(() => {
        const c = [...document.querySelectorAll(".tbtn")].map((e) => { const r = e.getBoundingClientRect(); return { id: e.dataset.id, x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 }; });
        // the editor's bar, and the readouts that cannot move (shown faintly while editing)
        const fixed = ["#touchEdit .bar", "#hudTop .pill", "#hudBL", "#hudBR"].map((q) => [q, document.querySelector(q).getBoundingClientRect()]).filter(([, r]) => r.width && r.height);
        const bad = [];
        for (let i = 0; i < c.length; i++) {
          for (let j = i + 1; j < c.length; j++) if (Math.hypot(c[i].x - c[j].x, c[i].y - c[j].y) < c[i].r + c[j].r - 0.5) bad.push(c[i].id + "/" + c[j].id);
          for (const [q, b] of fixed) {
            const nx = Math.max(b.left, Math.min(c[i].x, b.right)), ny = Math.max(b.top, Math.min(c[i].y, b.bottom));
            if (Math.hypot(c[i].x - nx, c[i].y - ny) < c[i].r - 0.5) bad.push(c[i].id + "/" + q);
          }
        }
        return fixed.length < 4 ? ["the readouts are not shown while editing"] : bad;
      });
      check("in the editor, no button covers another, the editor's bar or a readout", (await overlaps()).length === 0, JSON.stringify(await overlaps()));
      const drag = (id, dx, dy, to) => q.evaluate(([id, dx, dy, to]) => {
        const t = document.querySelector('.tbtn[data-id="' + id + '"]'), r = t.getBoundingClientRect();
        const x = r.left + r.width / 2, y = r.top + r.height / 2;
        let tx = x + dx, ty = y + dy;
        if (to) { const o = document.querySelector('.tbtn[data-id="' + to + '"]').getBoundingClientRect(); tx = o.left + o.width / 2; ty = o.top + o.height / 2; }
        t.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 9, clientX: x, clientY: y, pointerType: "touch" }));
        for (let k = 1; k <= 6; k++) dispatchEvent(new PointerEvent("pointermove", { pointerId: 9, clientX: x + (tx - x) * k / 6, clientY: y + (ty - y) * k / 6, pointerType: "touch" }));
        dispatchEvent(new PointerEvent("pointerup", { pointerId: 9, pointerType: "touch" }));
      }, [id, dx, dy, to || null]);
      await drag("fire", 0, -24);
      const moved = await q.evaluate(() => { const o = innerWidth >= innerHeight ? "landscape" : "portrait"; return JSON.parse(localStorage.getItem("hacks:v1")).touch[o].fire; });
      const def = vw > vh ? { x: 0.86, y: 0.62 } : { x: 0.78, y: 0.7 };
      check("dragging a button moves it, and the new place is saved", Math.abs(moved.x - def.x) < 0.02 && Math.abs(moved.y - (def.y - 24 / vh)) < 0.02, JSON.stringify(moved));
      await drag("reload", 0, 0, "jump");
      check("a button dropped on another slides clear of it", (await overlaps()).length === 0, JSON.stringify(await overlaps()));
      await q.tap("#teDone");
      check("Done goes back to the game's menu", await soft(until(q, () => !document.getElementById("scr-pause").hidden && !document.body.classList.contains("touchEditing"), null, 4000)));
      check("no errors on the phone", M.errors.length === 0, M.errors.slice(0, 4).join(" | "));
      await M.ctx.close();
    }
    {
      console.log("\nA phone held upright, with Force landscape on");
      const R = await open(browser, base, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, { forceLandscape: true }); pages.push(R);
      const q = R.page;
      check("where the screen cannot be locked, the game is turned", await q.evaluate(() => document.body.classList.contains("turned")));
      await q.tap("#btnPlay"); await q.tap("#btnPlayGo");
      await until(q, () => window.HK_DEBUG.S.mode === "play" && document.body.classList.contains("touchOn"));
      const pic = await q.evaluate(() => { const c = document.getElementById("gl"); return [c.clientWidth, c.clientHeight, document.querySelector('.tbtn[data-id="stick"]').offsetWidth]; });
      check("it draws a landscape picture, with the sideways layout", pic[0] === 844 && pic[1] === 390 && pic[2] === 150, JSON.stringify(pic));
      await alignment(q, "a phone forced sideways");
      const rects = await q.$$eval(".tbtn", (els) => els.map((e) => { const r = e.getBoundingClientRect(); return [e.dataset.id, r.left, r.top, r.right, r.bottom]; }));
      check("every button is on the screen", rects.length === 16 && rects.every((r) => r[1] >= -0.5 && r[2] >= -0.5 && r[3] <= 390.5 && r[4] <= 844.5), JSON.stringify(rects.filter((r) => r[3] > 390.5 || r[4] > 844.5)));
      await q.waitForTimeout(300);
      const y0 = await q.evaluate(() => window.HK_DEBUG.S.me.body.y);
      await q.evaluate(() => {
        const t = document.querySelector('.tbtn[data-id="jump"]'), r = t.getBoundingClientRect();
        t.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 7, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, pointerType: "touch" }));
      });
      const hopped = await soft(until(q, (y) => window.HK_DEBUG.S.me.body.y > y + 0.3, y0, 3000));
      await q.evaluate(() => dispatchEvent(new PointerEvent("pointerup", { pointerId: 7, pointerType: "touch" })));
      check("the jump button still jumps", hopped);
      // the game's "up" is the phone's right-hand edge: pushing the stick that way is forward
      const st = await q.evaluate(async () => {
        const I = await import("./js/input.js");
        const t = document.querySelector(".tbtn.stick"), r = t.getBoundingClientRect();
        const x = r.left + r.width / 2, y = r.top + r.height / 2;
        t.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 8, clientX: x, clientY: y, pointerType: "touch" }));
        dispatchEvent(new PointerEvent("pointermove", { pointerId: 8, clientX: x + r.width / 2, clientY: y, pointerType: "touch" }));
        const out = { fwd: I.touchState.fwd, side: I.touchState.side };
        dispatchEvent(new PointerEvent("pointerup", { pointerId: 8, pointerType: "touch" }));
        return out;
      });
      check("pushing the stick towards the game's top walks forward", st.fwd > 0.9 && Math.abs(st.side) < 0.1, JSON.stringify(st));
      check("no errors on the turned phone", R.errors.length === 0, R.errors.slice(0, 4).join(" | "));
      await R.ctx.close();
    }
  } catch (e) {
    failures++;
    console.log("  \u2717 " + e.message);
  } finally {
    await browser.close();
    srv.close();
  }
  console.log("\n" + (checks - failures) + "/" + checks + " browser checks passed");
  process.exit(failures ? 1 : 0);
})();
