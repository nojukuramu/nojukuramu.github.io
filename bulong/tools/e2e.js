#!/usr/bin/env node
/* ============================================================
   Bulong — two phones, one whisper, in a real browser
   `node tools/e2e.js [screenshot-dir]`

   Needs the Firebase emulators running (see tools/rules-test.js for the
   command). Serves this folder on localhost, points the app at the
   emulators, and drives Playwright's Chromium with a fake microphone and an
   emulated GPS:

     A leaves a 3-second whisper into the jar, and is not offered a vote;
     B, 400 m away, sees mist but nothing to play; walks to 15 m; the new
       whisper does NOT play by itself; B plays it, then keeps it glowing;
     C walks in and the now-warm whisper DOES play by itself; C lets it fade;
     D walks in to an even vote: nothing plays by itself, play by hand works;
     B reports it; E keeps it glowing anyway; F walks in and, reported,
       it does NOT play by itself however loved;
     A turns autoplay off, erases it, and reads an (i).

   Map tiles are answered with an empty image so the run needs no network
   beyond the emulators (TILES=live fetches the real ones, for screenshots
   worth looking at). Any console error fails it.
   ============================================================ */
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const { chromium, devices } = require("playwright");

const ROOT = path.join(__dirname, "..");
const SHOTS = process.argv[2] || null;
const PORT = 8765;
const EMU = { auth: "http://127.0.0.1:9099", firestore: "http://127.0.0.1:8080", projectId: "demo-bulong" };
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
                ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png" };
const BLANK = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

let failures = 0;
const ok = (n) => process.stdout.write("  \u2713 " + n + "\n");
const bad = (n, d) => { failures++; process.stdout.write("  \u2717 " + n + (d ? " — " + d : "") + "\n"); };
const check = (n, c, d) => (c ? ok(n) : bad(n, d));

const HERE = { latitude: 14.5547, longitude: 121.0244, accuracy: 10 };
const away = (m) => ({ latitude: HERE.latitude + m / 111320, longitude: HERE.longitude, accuracy: 12 });

function serve() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split("?")[0]);
      if (p.endsWith("/")) p += "index.html";
      const file = path.join(ROOT, p);
      if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
      fs.createReadStream(file).pipe(res);
    }).listen(PORT, "127.0.0.1", () => resolve(srv));
  });
}

async function phone(browser, name, where, errors) {
  const ctx = await browser.newContext({
    ...devices["Pixel 7"],
    geolocation: where,
    permissions: ["geolocation", "microphone"]
  });
  await ctx.addInitScript((emu) => { window.BL_EMULATOR = emu; }, EMU);
  if (process.env.TILES !== "live") await ctx.route("https://tile.openstreetmap.org/**", (r) => r.fulfill({ body: BLANK, contentType: "image/png" }));
  const page = await ctx.newPage();
  page.on("console", (m) => { if (m.type() === "error") errors.push(name + ": " + m.text()); });
  page.on("pageerror", (e) => errors.push(name + ": " + e.message));
  page.on("dialog", (d) => d.accept());
  await page.goto("http://localhost:" + PORT + "/");
  return { ctx, page };
}

const status = (page) => page.locator("#say-live").textContent();
const says = (page, re, timeout) => page.waitForFunction((src) => new RegExp(src).test(document.getElementById("say-live").textContent), re.source, { timeout: timeout || 15000 });
async function shot(page, name) { if (SHOTS) { await page.waitForTimeout(700); await page.screenshot({ path: path.join(SHOTS, name + ".png") }); } }
const playing = (page) => page.evaluate(() => document.getElementById("near-play").classList.contains("is-playing"));

async function arrive(browser, name, where, errors) {
  const P = await phone(browser, name, where, errors);
  await P.page.waitForSelector("#intro:not([hidden])");
  await P.page.click("#intro-go");
  return P;
}

async function walkIn(P) {
  await P.ctx.setGeolocation(away(400));
  await says(P.page, /whisper/);
  await P.ctx.setGeolocation(away(15));
  await P.page.waitForSelector("#near:not([hidden])", { timeout: 10000 });
}

async function main() {
  await fetch(EMU.firestore + "/emulator/v1/projects/" + EMU.projectId + "/databases/(default)/documents", { method: "DELETE" });
  const srv = await serve();
  const browser = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
  const errors = [];
  try {
    console.log("\nPhone A leaves a whisper");
    const A = await phone(browser, "A", HERE, errors);
    await A.page.waitForSelector("#intro:not([hidden])");
    await shot(A.page, "01-intro");
    check("Kislap is drawn, twice (intro and top bar)", (await A.page.locator("[data-kislap] svg").count()) === 2);
    await A.page.click("#intro-go");
    await says(A.page, /Quiet here/);
    ok("a first visit is met with a quiet street: " + JSON.stringify(await status(A.page)));
    check("...and a drowsy firefly", (await A.page.locator(".guide .kislap").getAttribute("data-mood")) === "sleepy");
    await A.page.waitForSelector("#intro", { state: "hidden" });
    await shot(A.page, "02-quiet");

    await A.page.click("#leave-btn");
    await A.page.waitForSelector("#rec-sheet:not([hidden])");
    await shot(A.page, "03-jar");
    await A.page.click("#rec-btn");
    await A.page.waitForSelector("#rec-sheet[data-state=recording]");
    await A.page.waitForTimeout(3300);
    check("the jar fills and fireflies gather in it as you speak", (await A.page.locator(".jar-ff.is-lit").count()) >= 2);
    await shot(A.page, "04-recording");
    await A.page.click("#rec-btn");
    await A.page.waitForSelector("#rec-review:not([hidden])");
    ok("three seconds caught: " + await A.page.locator("#rec-time").textContent());
    await A.page.click("#rec-leave");
    await A.page.waitForSelector("#rec-sheet[data-state=releasing]", { timeout: 10000 });
    ok("the lid comes off and the firefly rises");
    if (SHOTS) await A.page.screenshot({ path: path.join(SHOTS, "05-release.png") });
    await A.page.waitForSelector("#rec-sheet", { state: "hidden", timeout: 10000 });
    check("it is out there, and the phone says so", /out there now/.test(await A.page.locator("#toast").textContent()));
    await A.page.waitForSelector("#near:not([hidden])");
    check("standing on it, its owner is told it is theirs", /One of yours/.test(await A.page.locator("#near-title").textContent()));
    check("...and is not offered a vote on it", await A.page.locator("#near-votes").isHidden());

    console.log("\nPhone B, 400 m away, then walking over");
    const B = await arrive(browser, "B", away(400), errors);
    await says(B.page, /I hear a whisper/);
    ok("the mist is there: " + JSON.stringify(await status(B.page)));
    check("...and there is nothing to listen to", await B.page.locator("#near").isHidden());
    const mist = await B.page.evaluate(() => {
      const S = BL.app._state(), pin = S.pins[0], f = S.fix;
      const h = BL.geo.hint(pin, BL.haversine(f, pin));
      return { drawn: !!document.querySelector(".bl-mist"), r: h.r, off: BL.haversine(h, pin) };
    });
    check("a patch of mist is drawn, wide, and not on the spot", mist.drawn && mist.r >= 140 && mist.off > 1, JSON.stringify(mist));
    await shot(B.page, "06-mist-far");
    await B.ctx.setGeolocation(away(120));
    await says(B.page, /nearest is close/, 10000);
    check("closer: Kislap gets excited", (await B.page.locator(".guide .kislap").getAttribute("data-mood")) === "excited");
    check("still nothing to listen to at 120 m", await B.page.locator("#near").isHidden());
    await shot(B.page, "07-mist-close");
    await B.ctx.setGeolocation(away(15));
    await B.page.waitForSelector("#near:not([hidden])", { timeout: 10000 });
    ok("at 15 m it opens: " + JSON.stringify(await B.page.locator("#near-title").textContent()));
    await B.page.waitForTimeout(2000);
    check("a new whisper does not play by itself", !(await playing(B.page)));
    check("...and offers no vote before it is heard", await B.page.locator("#near-votes").isHidden());
    await shot(B.page, "08-open");
    await B.page.click("#near-play");
    await B.page.waitForSelector("#near-play.is-playing", { timeout: 10000 });
    check("it plays, and Kislap hushes", (await B.page.locator(".guide .kislap").getAttribute("data-mood")) === "hush");
    if (SHOTS) await B.page.screenshot({ path: path.join(SHOTS, "09-playing.png") });
    await B.page.waitForFunction(() => !document.getElementById("near-play").classList.contains("is-playing"), null, { timeout: 15000 });
    check("played to the end, and remembered as heard", (await B.page.evaluate(() => BL.store.get("heard", []).length)) === 1);
    await B.page.waitForSelector("#near-votes:not([hidden])");
    ok("heard: now it can be voted on");
    await B.page.click("#near-up");
    await B.page.waitForSelector("#near-up.is-on");
    check("kept it glowing", /kept it glowing/.test(await B.page.locator("#toast").textContent()));
    await shot(B.page, "10-voted");

    console.log("\nPhone C walks into a warm whisper");
    const C = await arrive(browser, "C", away(400), errors);
    await walkIn(C);
    await C.page.waitForSelector("#near-play.is-playing", { timeout: 8000 });
    ok("a warm whisper plays by itself");
    await C.page.waitForFunction(() => !document.getElementById("near-play").classList.contains("is-playing"), null, { timeout: 15000 });
    await C.page.waitForSelector("#near-votes:not([hidden])");
    await C.page.click("#near-down");
    await C.page.waitForSelector("#near-down.is-on");
    ok("C lets it fade");

    console.log("\nPhone D: an even vote, and the switch");
    const D = await arrive(browser, "D", away(400), errors);
    await walkIn(D);
    await D.page.waitForTimeout(2500);
    check("one up, one down: no longer plays by itself", !(await playing(D.page)));
    check("...but plays by hand", await D.page.locator("#near-play").isEnabled());
    await D.page.click("#near-play");
    await D.page.waitForSelector("#near-play.is-playing", { timeout: 10000 });
    await D.page.click("#near-play");
    await D.page.waitForFunction(() => !document.getElementById("near-play").classList.contains("is-playing"), null, { timeout: 5000 });
    ok("...and stops when asked");

    console.log("\nReporting, and a reported whisper stays quiet");
    await B.page.click("#near-report");
    await B.page.waitForSelector("#report-sheet:not([hidden])");
    await shot(B.page, "11-report");
    await B.page.click("[data-reason=spam]");
    await B.page.waitForSelector("#toast:not([hidden])");
    check("reported", /Reported/.test(await B.page.locator("#toast").textContent()));
    check("...and it leaves this phone's map", await B.page.evaluate(() => BL.app._state().pins.length === 0));
    // give it two more ups so it would be warm, were it not reported
    const E = await arrive(browser, "E", away(400), errors);
    await says(E.page, /whisper/);
    await E.page.evaluate(async () => {
      const p = BL.app._state().pins[0];
      await BL.whispers.vote(p, 1);
    });
    const F = await arrive(browser, "F", away(400), errors);
    await walkIn(F);
    await F.page.waitForTimeout(2500);
    const fp = await F.page.evaluate(() => { const p = BL.app._state().pins[0]; return { up: p.up, down: p.down, reports: p.reports, st: BL.whispers.standing(p) }; });
    check("reported, though loved: does not play by itself", fp.reports === 1 && fp.up > fp.down && fp.st === "quiet" && !(await playing(F.page)), JSON.stringify(fp));

    console.log("\nPhone A: the menu, and erasing");
    await A.page.click("#menu-btn");
    await A.page.waitForSelector("#menu-sheet:not([hidden])");
    check("the menu lists one whisper of yours", (await A.page.locator("#mine-list li").count()) === 1);
    await shot(A.page, "12-menu");
    await A.page.click("#opt-autoplay");
    check("the autoplay switch turns off, and is remembered", (await A.page.locator("#opt-autoplay").getAttribute("aria-checked")) === "false" &&
      (await A.page.evaluate(() => BL.store.get("opt:autoplay", true))) === false);
    await A.page.click("#mine-list li button");
    await A.page.waitForFunction(() => document.querySelectorAll("#mine-list li").length === 0, null, { timeout: 10000 });
    ok("erased");
    const left = await (await fetch(EMU.firestore + "/v1/projects/" + EMU.projectId + "/databases/(default)/documents/bulong_pins",
      { headers: { Authorization: "Bearer owner" } })).json();
    check("...and gone from Firestore", !(left.documents || []).length);
    await A.page.click("[data-info=votes]");
    await A.page.waitForSelector("#info-sheet:not([hidden])");
    await shot(A.page, "13-info");
    ok("the (i) opens its explanation");
    await A.page.click("#info-close");
    await A.page.click("#menu-close");
    await A.page.waitForSelector("#menu-sheet", { state: "hidden" });
    ok("the menu eases away");

    check("no console errors", errors.length === 0, errors.join(" | "));
  } finally {
    await browser.close();
    srv.close();
  }
  console.log("\n" + (failures ? failures + " failed" : "all passed"));
  process.exit(failures ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
