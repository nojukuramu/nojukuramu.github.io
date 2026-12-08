#!/usr/bin/env node
/* ============================================================
   Bulong — two phones, one whisper, in a real browser
   `node tools/e2e.js [screenshot-dir]`

   Needs the Firebase emulators running (see tools/rules-test.js for the
   command). Serves this folder on localhost, points the app at the
   emulators, and drives Playwright's Chromium with a fake microphone and an
   emulated GPS:

     phone A arrives, leaves a 3-second whisper, and sees it in its menu;
     phone B, 400 m away, sees mist but no way to listen;
     B walks to 15 m away, the whisper opens, plays, and is reported;
     A erases it.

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

const status = (page) => page.locator("#status-text").textContent();
async function shot(page, name) { if (SHOTS) await page.waitForTimeout(450); if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + ".png") }); }

async function main() {
  await fetch(EMU.firestore + "/emulator/v1/projects/" + EMU.projectId + "/databases/(default)/documents", { method: "DELETE" });
  const srv = await serve();
  const browser = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
  const errors = [];
  try {
    console.log("\nPhone A leaves a whisper");
    const A = await phone(browser, "A", HERE, errors);
    await A.page.waitForSelector("#intro:not([hidden])");
    await shot(A.page, "1-intro");
    await A.page.click("#intro-go");
    await A.page.waitForFunction(() => /Quiet here/.test(document.getElementById("status-text").textContent), null, { timeout: 15000 });
    ok("a first visit is met with a quiet street: " + JSON.stringify(await status(A.page)));
    await shot(A.page, "2-quiet");

    await A.page.click("#leave-btn");
    await A.page.waitForSelector("#rec-sheet:not([hidden])");
    await A.page.click("#rec-btn");
    await A.page.waitForSelector("#rec-sheet[data-state=recording]");
    await A.page.waitForTimeout(3200);
    await shot(A.page, "3-recording");
    await A.page.click("#rec-btn");
    await A.page.waitForSelector("#rec-review:not([hidden])");
    ok("three seconds recorded: " + await A.page.locator("#rec-time").textContent());
    await A.page.click("#rec-leave");
    await A.page.waitForSelector("#rec-sheet", { state: "hidden", timeout: 10000 });
    check("it is left, and the phone says so", /Left here/.test(await A.page.locator("#toast").textContent()));
    await A.page.waitForSelector("#near:not([hidden])");
    check("standing on it, its owner is told it is theirs", /One of yours/.test(await A.page.locator("#near-title").textContent()));

    console.log("\nPhone B, 400 m away");
    const B = await phone(browser, "B", away(400), errors);
    await B.page.click("#intro-go");
    await B.page.waitForFunction(() => /One whisper around/.test(document.getElementById("status-text").textContent), null, { timeout: 15000 });
    ok("the mist is there: " + JSON.stringify(await status(B.page)));
    check("...and there is nothing to listen to", await B.page.locator("#near").isHidden());
    const mist = await B.page.evaluate(() => {
      const p = document.querySelector(".bl-mist");
      const S = BL.app._state(), pin = S.pins[0], f = S.fix;
      const h = BL.geo.hint(pin, BL.haversine(f, pin));
      return { drawn: !!p, r: h.r, off: BL.haversine(h, pin) };
    });
    check("a patch of mist is drawn, wide, and not on the spot", mist.drawn && mist.r >= 140 && mist.off > 1, JSON.stringify(mist));
    await shot(B.page, "4-mist-far");

    console.log("\nPhone B walks over");
    await B.ctx.setGeolocation(away(120));
    await B.page.waitForFunction(() => /nearest is close/.test(document.getElementById("status-text").textContent), null, { timeout: 10000 });
    ok("closer: " + JSON.stringify(await status(B.page)));
    check("still nothing to listen to at 120 m", await B.page.locator("#near").isHidden());
    await shot(B.page, "5-mist-close");
    await B.ctx.setGeolocation(away(15));
    await B.page.waitForSelector("#near:not([hidden])", { timeout: 10000 });
    ok("at 15 m it opens: " + JSON.stringify(await B.page.locator("#near-title").textContent()));
    await shot(B.page, "6-open");
    await B.page.click("#near-play");
    await B.page.waitForSelector("#near-play.is-playing", { timeout: 10000 });
    ok("it plays");
    await B.page.waitForFunction(() => !document.getElementById("near-play").classList.contains("is-playing"), null, { timeout: 15000 });
    const heard = await B.page.evaluate(() => BL.store.get("heard", []).length);
    check("played to the end, and remembered as heard", heard === 1);
    await B.page.waitForSelector("#near:not([hidden])");
    check("the card now says so", /heard this one/.test(await B.page.locator("#near-title").textContent()));

    await B.page.click("#near-report");
    await B.page.waitForSelector("#report-sheet:not([hidden])");
    await shot(B.page, "7-report");
    await B.page.click("[data-reason=spam]");
    await B.page.waitForSelector("#toast:not([hidden])");
    check("reported", /Reported/.test(await B.page.locator("#toast").textContent()));
    check("...and it leaves this phone's map", await B.page.evaluate(() => BL.app._state().pins.length === 0));

    console.log("\nPhone A erases it");
    await A.page.click("#menu-btn");
    await A.page.waitForSelector("#menu-sheet:not([hidden])");
    check("the menu lists one whisper of yours", (await A.page.locator("#mine-list li").count()) === 1);
    await shot(A.page, "8-menu");
    await A.page.click("#mine-list li button");
    await A.page.waitForFunction(() => document.querySelectorAll("#mine-list li").length === 0, null, { timeout: 10000 });
    ok("erased");
    const left = await (await fetch(EMU.firestore + "/v1/projects/" + EMU.projectId + "/databases/(default)/documents/bulong_pins",
      { headers: { Authorization: "Bearer owner" } })).json();
    check("...and gone from Firestore", !(left.documents || []).length);

    await A.page.click("[data-info=lock]");
    await A.page.waitForSelector("#info-sheet:not([hidden])");
    await shot(A.page, "9-info");
    ok("the (i) opens its explanation");

    check("no console errors", errors.length === 0, errors.join(" | "));
  } finally {
    await browser.close();
    srv.close();
  }
  console.log("\n" + (failures ? failures + " failed" : "all passed"));
  process.exit(failures ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
