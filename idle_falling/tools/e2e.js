#!/usr/bin/env node
/* ============================================================
   Idle Falling — the game, played in a real browser
   `node tools/e2e.js [--shots <dir>]`

   The shape is Ballzooka's tools/e2e.js (ballzooka/tools/e2e.js), which is
   Bloomworks': serve the folder from this script, open it in Chromium, play
   it the way a person would, and fail on anything a person would notice —
   including any error in the console.

   On a phone (touch): the title is up and the fall begins on a tap; boxes
   are hit and gold comes in; a drag steers; the sheet sells an upgrade
   without stopping the fall; a level-up is drafted by a tap and its
   ability casts; every graphics setting takes; the fall survives a reload
   and pays for the time away; a rebirth pays cores and starts again. On a
   computer: the arrow keys steer, 1 casts, Escape pauses. And it is drawn
   at every shape of screen — phone both ways up, tablet, laptop, ultrawide.
   ============================================================ */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");

let chromium;
for (const where of ["playwright", "/opt/node22/lib/node_modules/playwright", "/opt/node-tools/node_modules/playwright", "playwright-core"]) {
  try { ({ chromium } = require(where)); break; } catch (e) { /* next */ }
}
if (!chromium) { console.log("playwright is not installed here; skipping the browser pass."); process.exit(0); }

const ROOT = path.join(__dirname, "..");
const shotsAt = process.argv.indexOf("--shots") > 0 ? process.argv[process.argv.indexOf("--shots") + 1] : null;
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".mp3": "audio/mpeg", ".webmanifest": "application/manifest+json" };
const failures = [];
let checks = 0;
function check(name, cond, detail) { checks++; if (cond) process.stdout.write("  \u2713 " + name + "\n"); else { failures.push(name + (detail ? " — " + detail : "")); process.stdout.write("  \u2717 " + name + (detail ? " — " + detail : "") + "\n"); } }
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const server = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split("?")[0]);
  if (p.endsWith("/")) p += "index.html";
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT)) { r.writeHead(403); r.end(); return; }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" }); r.end(d); });
});

/* Fast-forward the fall inside the page, buying the cheapest upgrade now
   and then, so a test does not wait out minutes in real time. */
function forward(p, secs) {
  return p.evaluate((secs) => {
    const { sim } = window.__if, g = window.__if.g;
    for (let i = 0; i < secs * 60; i++) {
      sim.step(g, 1 / 60);
      if (i % 120 === 0) for (const id of ["power", "power", "greed", "weight"]) sim.buy(g, id, 3);
    }
    return { depth: g.depth, gold: g.gold, kills: g.kills };
  }, secs);
}
async function shot(p, name) { if (shotsAt) { fs.mkdirSync(shotsAt, { recursive: true }); await p.screenshot({ path: path.join(shotsAt, name + ".png"), timeout: 120000 }); } }

(async function main() {
  await new Promise((res) => server.listen(0, res));
  const url = "http://localhost:" + server.address().port + "/";
  const browser = await chromium.launch();
  const errors = [];
  const watch = (p, who) => {
    p.on("pageerror", (e) => errors.push(who + ": " + e.message));
    p.on("console", (m) => { if (m.type() === "error") errors.push(who + ": " + m.text()); });
  };

  /* ---------------- a phone ---------------- */
  console.log("On a phone");
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  watch(p, "phone");
  await p.goto(url);
  await p.waitForFunction(() => window.__if, null, { timeout: 15000 });
  await p.waitForSelector("#loading.done", { timeout: 15000 }).catch(() => {});
  check("the title is up", await p.isVisible('[data-act="begin"]'));
  await shot(p, "01-title-phone");
  await p.tap('[data-act="begin"]');
  await wait(300);
  if (await p.isVisible('[data-act="resume"]')) await p.tap('[data-act="resume"]');
  check("the fall begins on a tap", !(await p.isVisible("#screen")) && await p.isVisible("#hud"));
  await wait(3500);
  let st = await p.evaluate(() => ({ depth: window.__if.g.depth, hits: window.__if.g.hits, gold: window.__if.g.gold }));
  check("the ball falls and lands on boxes", st.depth > 3 && st.hits > 0, JSON.stringify(st));
  check("hitting boxes pays gold", st.gold > 0, JSON.stringify(st));
  await shot(p, "02-falling-phone");

  // a drag is a joystick
  const steer = await p.evaluate(async () => {
    const v = document.getElementById("view");
    const ev = (type, x) => v.dispatchEvent(new PointerEvent(type, { pointerId: 7, clientX: x, clientY: 500, bubbles: true, pointerType: "touch" }));
    ev("pointerdown", 150); ev("pointermove", 260);
    const s = window.__if.g.steer;
    ev("pointerup", 260);
    return [s, window.__if.g.steer];
  });
  check("a drag steers the ball, and letting go stops", steer[0] > 0.5 && steer[1] === 0, JSON.stringify(steer));

  // the shop sells without stopping the fall
  await forward(p, 40);
  await p.evaluate(() => { window.__if.g.gold += 1e6; });
  await p.tap("#shopBtn");
  await wait(400);
  check("the upgrades sheet opens", await p.isVisible("#sheet"));
  const before = await p.evaluate(() => ({ lv: window.__if.g.upg.power | 0, y: window.__if.g.ball.y, t: window.__if.g.t }));
  await p.tap('[data-act="buy"][data-arg="power"]');
  await wait(600);
  const after = await p.evaluate(() => ({ lv: window.__if.g.upg.power | 0, t: window.__if.g.t }));
  check("Power can be bought", after.lv > before.lv, JSON.stringify([before, after]));
  check("the fall goes on with the sheet open", after.t > before.t);
  await shot(p, "03-sheet-phone");
  await p.tap("#sheetClose");

  // a level-up, drafted, and its ability cast
  await p.evaluate(() => { const g = window.__if.g; g.pending = Math.max(1, g.pending); g.draft = null; });
  await wait(200);
  await p.tap("#draftBtn");
  await wait(500);
  check("a level-up offers cards", (await p.$$(".card")).length >= 3);
  await shot(p, "04-draft-phone");
  let picks = 0;
  while ((await p.$$('[data-act="pick"]')).length && picks < 20) {
    const ab = await p.$('.card.isab[data-act="pick"]');
    await (ab || (await p.$('[data-act="pick"]'))).tap();
    picks++;
    await wait(250);
  }
  const abN = await p.evaluate(() => Object.keys(window.__if.g.ab).length);
  check("a drafted ability gets a button", abN > 0 && (await p.$$(".ab")).length === abN);
  await wait(300);
  await p.tap(".ab");
  await wait(150);
  const cd = await p.evaluate(() => Object.values(window.__if.g.ab)[0].cd);
  check("tapping an ability casts it", cd > 0, "cd " + cd);

  // every graphics setting takes
  await p.tap("#menuBtn");
  await wait(300);
  check("pause opens settings", await p.isVisible('[data-arg="quality:ultra"]'));
  await shot(p, "05-settings-phone");
  for (const q of ["low", "medium", "high", "ultra"]) {
    await p.tap('[data-arg="quality:' + q + '"]');
    await wait(400);
    const got = await p.evaluate(() => window.__if.render.getQuality());
    check("graphics: " + q, got === q, got);
  }
  await p.tap('[data-act="resume"]');
  await wait(1500);
  await shot(p, "06-ultra-phone");

  // the fall survives a reload, and the time away is paid
  // Leaving saves with the time of leaving (pagehide), as it should; so the
  // hour away is made by winding that timestamp back as the page comes back.
  await p.tap("#menuBtn");
  await wait(200);
  const saved = await p.evaluate(() => { const g = window.__if.g; g.rate = Math.max(g.rate, 10); window.__if.persist(); return { y: g.ball.y, gold: g.gold }; });
  await p.addInitScript(() => {
    if (sessionStorage.getItem("wound")) return;
    sessionStorage.setItem("wound", "1");
    const k = "idle-falling-save-v1", o = JSON.parse(localStorage.getItem(k));
    o.seen = Date.now() - 3600e3; localStorage.setItem(k, JSON.stringify(o));
  });
  await p.reload();
  await p.waitForFunction(() => window.__if, null, { timeout: 15000 });
  await wait(800);
  await p.tap('[data-act="begin"]');
  await wait(400);
  check("an hour away is paid", await p.isVisible(".away"));
  await shot(p, "07-away-phone");
  await p.tap('[data-act="resume"]');
  const back = await p.evaluate(() => ({ y: window.__if.g.ball.y, gold: window.__if.g.gold }));
  check("the fall resumes at the same depth", Math.abs(back.y - saved.y) < 3, JSON.stringify([saved, back]));
  check("with the away gold added", back.gold > saved.gold, JSON.stringify([saved, back]));

  // a rebirth
  await p.evaluate(() => { window.__if.g.maxDepth = 640; });
  await p.tap("#rebirthBtn");
  await wait(300);
  await shot(p, "08-cores-phone");
  await p.tap('[data-act="rebirth"]');
  await wait(300);
  await p.tap('[data-act="rebirthGo"]');
  await wait(500);
  const rb = await p.evaluate(() => ({ bank: window.__if.S.coreBank, rebirths: window.__if.S.rebirths, depth: window.__if.g.depth }));
  check("a rebirth pays cores and starts again from the top", rb.bank > 0 && rb.rebirths === 1 && rb.depth < 10, JSON.stringify(rb));
  await p.evaluate(() => { const S = window.__if.S; S.coreBank += 10; });
  await p.tap("#rebirthBtn");
  await wait(300);
  await p.tap('[data-act="core"][data-arg="instinct"]');
  await wait(200);
  check("cores buy Instinct", await p.evaluate(() => (window.__if.S.cores.instinct | 0) === 1));
  await ctx.close();

  /* ---------------- a computer ---------------- */
  console.log("On a computer");
  const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const d = await ctx2.newPage();
  watch(d, "desktop");
  await d.goto(url);
  await d.waitForFunction(() => window.__if, null, { timeout: 15000 });
  await wait(800);
  await d.click('[data-act="begin"]');
  await wait(1500);
  await d.keyboard.down("ArrowRight");
  await wait(100);
  check("the arrow keys steer", await d.evaluate(() => window.__if.g.steer) === 1);
  await d.keyboard.up("ArrowRight");
  await d.evaluate(() => { const g = window.__if.g; g.ab.shock = { lv: 1, cd: 0 }; });
  await wait(100);
  await d.keyboard.press("1");
  check("1 casts the first ability", await d.evaluate(() => window.__if.g.ab.shock.cd > 0));
  await forward(d, 30);
  await d.click("#shopBtn");
  await wait(1500);
  await shot(d, "09-desktop-sheet");
  await d.keyboard.press("Escape");
  await wait(200);
  check("Escape pauses", await d.isVisible('[data-arg="quality:ultra"]'));
  await d.keyboard.press("Escape");
  await ctx2.close();

  /* ---------------- every shape of screen ---------------- */
  console.log("Every shape of screen");
  for (const [name, w, h, touch] of [["phone-landscape", 844, 390, true], ["small-phone", 320, 640, true], ["tablet", 820, 1180, true], ["laptop", 1280, 720, false], ["ultrawide", 2560, 1080, false]]) {
    const c = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });
    const q = await c.newPage();
    watch(q, name);
    await q.goto(url);
    await q.waitForFunction(() => window.__if, null, { timeout: 15000 });
    await wait(600);
    await q.evaluate(() => window.__if.ui.hide());
    await q.evaluate(() => window.__if.resume());
    await forward(q, 25);
    await wait(1200);
    const fit = await q.evaluate(() => {
      const r = (s) => document.querySelector(s).getBoundingClientRect();
      const inside = (b) => b.left >= -1 && b.right <= innerWidth + 1 && b.top >= -1 && b.bottom <= innerHeight + 1;
      return { hud: ["#shopBtn", "#draftBtn", "#menuBtn", "#depthTxt"].every((s) => inside(r(s))), canvas: r("#view").width === innerWidth };
    });
    check(name + ": the HUD fits and the shaft fills the screen", fit.hud && fit.canvas, JSON.stringify(fit));
    await shot(q, "10-" + name);
    await c.close();
  }

  check("no errors in the console", errors.length === 0, errors.slice(0, 5).join(" | "));
  await browser.close();
  server.close();
  console.log("\n" + (checks - failures.length) + " of " + checks + " passed");
  process.exit(failures.length ? 1 : 0);
})().catch((e) => { console.error(e); try { server.close(); } catch (x) { /* already closed */ } process.exit(1); });
