#!/usr/bin/env node
/* ============================================================
   Hacks — starting up, and failing to
   `node tools/boot-e2e.js [--shots <dir>]`

   The loading screen in Chromium: it names what it fetches; a browser that
   refuses WebGL for a moment still gets the game; one that always refuses,
   a missing file and code that never arrives each get told what happened.
   The scenarios are separate pages, run side by side.

   Skipped (not failed) where Playwright is not installed.
   ============================================================ */
"use strict";
const http = require("http"), fs = require("fs"), path = require("path");
let chromium;
for (const where of ["playwright", path.join(path.dirname(process.execPath), "..", "lib", "node_modules", "playwright")]) {
  try { ({ chromium } = require(where)); break; } catch (e) {}
}
if (!chromium) { console.log("playwright is not installed here; skipping the browser pass."); process.exit(0); }

const ROOT = path.resolve(__dirname, "..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json" };
const at = process.argv.indexOf("--shots"), SHOTS = at === -1 ? null : (process.argv[at + 1] || path.join(ROOT, "shots"));
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let failures = 0, checks = 0;
const check = (name, ok, detail) => { checks++; if (!ok) failures++; console.log("  " + (ok ? "\u2713 " : "\u2717 ") + name + (ok || detail === undefined ? "" : " — " + detail)); };

/** Refuse the first `n` tries at the game's canvas, the way a browser with its graphics process down does. */
const refuse = (n) => {
  const real = HTMLCanvasElement.prototype.getContext;
  window.__asked = 0;
  HTMLCanvasElement.prototype.getContext = function (kind, o) {
    if (this.id === "gl" && /webgl/.test(kind) && window.__asked++ < n) return null;
    return real.call(this, kind, o);
  };
};

(async function main() {
  const srv = http.createServer((req, res) => {
    const u = decodeURIComponent(req.url.split("?")[0]), file = path.join(ROOT, u === "/" ? "index.html" : u);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--no-sandbox"] });

  async function scene(name, prepare, run) {
    const ctx = await browser.newContext({ viewport: { width: 900, height: 600 }, serviceWorkers: "block" });
    const page = await ctx.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    try {
      await page.addInitScript(() => {
        localStorage.setItem("hacks:v1", JSON.stringify({ v: 2, settings: { quality: "low", master: 0 } }));
        window.__said = [];
        document.addEventListener("DOMContentLoaded", () => new MutationObserver(() => {
          const t = document.getElementById("loadText").textContent + " | " + document.getElementById("loadFile").textContent;
          if (window.__said[window.__said.length - 1] !== t) window.__said.push(t);
        }).observe(document.getElementById("loading"), { subtree: true, childList: true, characterData: true }));
      });
      await prepare(page);
      await page.goto("http://127.0.0.1:" + srv.address().port + "/index.html");
      await run(page, errors);
    } catch (e) { check(name, false, e.message.split("\n")[0]); }
    await ctx.close();
  }
  const text = (p) => p.textContent("#loadText");
  const lifted = (p) => p.waitForFunction(() => document.getElementById("loading").hidden, null, { timeout: 45000 }).then(() => true, () => false);
  const troubled = (p) => p.waitForSelector("#loadTrouble", { state: "visible", timeout: 45000 });
  const shot = (p, n) => SHOTS && p.screenshot({ path: path.join(SHOTS, n + ".png") });

  await Promise.all([
    scene("a refusal that passes", (p) => p.addInitScript(refuse, 3), async (p, errors) => {
      check("refused WebGL at first, the game still starts", await lifted(p) && await p.isVisible("#scr-title"), await text(p));
      const said = await p.evaluate(() => window.__said);
      check("the retry is on screen", said.some((s) => /^starting graphics \| try 2/.test(s)), said.slice(0, 4).join(" / "));
      check("so is the code, file by file", said.some((s) => /^loading the game \| [\w.-]+\.js/.test(s)));
      check("and what is loaded, by name and count", said.some((s) => /^(loading|building) \w+ \| \S+ · \d+ of \d+$/.test(s)), said.slice(-4).join(" / "));
      check("with no errors", errors.length === 0, errors.join(" | "));
    }),
    scene("a refusal that does not", (p) => p.addInitScript(refuse, 1e9), async (p, errors) => {
      await troubled(p);
      check("without WebGL, the loading screen says so", /3D graphics/.test(await text(p)), await text(p));
      check("and does not offer to play anyway", !await p.isVisible("#loadAnyway"));
      await shot(p, "boot-nogl");
      await p.click("#loadInfo");
      check("the (i) explains what to do", /graphics acceleration/.test(await p.textContent("#info-body")) && await p.isVisible("#info-sheet"));
      check("and its close button has its icon", await p.locator("#info-close svg").count() === 1);
      await shot(p, "boot-nogl-info");
      check("with no errors", errors.length === 0, errors.join(" | "));
    }),
    scene("a missing file", (p) => p.route("**/human.glb", (r) => r.abort()), async (p) => {
      await troubled(p);
      check("a file that never came is named", /1 file/.test(await text(p)) && /human\.glb/.test(await p.textContent("#loadFile")));
      await shot(p, "boot-missing");
      await p.click("#loadAnyway");
      check("and the game plays without it", await lifted(p) && await p.isVisible("#scr-title"));
    }),
    scene("missing code", (p) => p.route("**/js/bots.js", (r) => r.abort()), async (p) => {
      await troubled(p);
      check("code that does not arrive is reported", /could not start/.test(await text(p)), await text(p));
      await shot(p, "boot-code");
      await p.unroute("**/js/bots.js");
      await p.click("#loadRetry");
      check("and Try again starts the game", await lifted(p) && await p.isVisible("#scr-title"));
    })
  ]);
  await browser.close();
  srv.close();
  console.log("\n" + (checks - failures) + "/" + checks + " startup checks passed");
  process.exit(failures ? 1 : 0);
})();
