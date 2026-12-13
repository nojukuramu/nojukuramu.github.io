#!/usr/bin/env node
/* ============================================================
   Dustlight — validation harness
   `node tools/validate.js`

   Same shape as campor/tools/validate.js (itself from rubiks). Two halves,
   both of which have to pass before anything ships:

   1. Static checks over the source as text: no emoji, every script
      parses, one version and a worker that waits, the shell lists every
      file the page loads, every id the scripts reach for exists, every (i)
      names a topic and every topic is reachable, every icon is drawn, and
      the manifest can be installed.

   2. Behaviour checks: js/engine.js is loaded into Node and the real
      pipeline is run over synthetic night skies — one with a dark hill,
      one without — to check that the foreground mask finds the hill and
      nothing else, that protecting it keeps the sky edits off the ground
      and leaves the sky alone, and that stages are cached.

   No dependencies, no build step.
   ============================================================ */
"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const ROOT = path.join(__dirname, "..");
const failures = [];
let checks = 0;
function ok(name) { checks++; process.stdout.write("  " + String.fromCodePoint(0x2713) + " " + name + "\n"); }
function fail(name, detail) { checks++; failures.push(name + (detail ? " - " + detail : "")); process.stdout.write("  " + String.fromCodePoint(0x2717) + " " + name + (detail ? " - " + detail : "") + "\n"); }
function check(name, cond, detail) { cond ? ok(name) : fail(name, detail); }
function section(t) { process.stdout.write("\n" + t + "\n"); }
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
const jsFiles = fs.readdirSync(path.join(ROOT, "js")).filter((f) => f.endsWith(".js")).map((f) => "js/" + f);
const html = read("index.html"), sw = read("sw.js");

section("Static: no emoji");
{
  const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{1F1E6}-\u{1F1FF}\u{2B00}-\u{2BFF}]/u;
  const bad = [];
  for (const rel of jsFiles.concat(["index.html", "css/dustlight.css", "sw.js", "manifest.webmanifest", "README.md", "icons/icon.svg", "tools/validate.js", "tools/render-icons.js"].filter(exists)))
    read(rel).split("\n").forEach((line, i) => { if (EMOJI.test(line)) bad.push(rel + ":" + (i + 1)); });
  check("no emoji or pictographic characters in source", !bad.length, bad.slice(0, 8).join(", "));
}

section("Static: every script parses");
for (const rel of jsFiles.concat(["sw.js", "tools/render-icons.js"])) {
  const r = spawnSync(process.execPath, ["--check", path.join(ROOT, rel)], { encoding: "utf8" });
  check(rel + " parses", r.status === 0, (r.stderr || "").split("\n").slice(0, 4).join(" "));
}

section("Static: one version, and a worker that waits");
const assetV = (sw.match(/var ASSET_V\s*=\s*"([^"]+)"/) || [])[1];
{
  const pageV = (html.match(/window\.DL_VERSION\s*=\s*"([^"]+)"/) || [])[1];
  const cache = (sw.match(/var VERSION\s*=\s*"dustlight-v([^"]+)"/) || [])[1];
  check("index.html declares window.DL_VERSION", !!pageV, pageV);
  check("sw.js names its cache dustlight-v<version>", !!cache, cache);
  check("the two agree", pageV === cache, pageV + " vs " + cache);
  const pageAsset = (html.match(/window\.DL_ASSET_V\s*=\s*"([^"]+)"/) || [])[1];
  check("the page's DL_ASSET_V matches the worker's ASSET_V", pageAsset === assetV, pageAsset + " vs " + assetV);
  const install = sw.slice(sw.indexOf('addEventListener("install"'), sw.indexOf('addEventListener("message"'));
  check("no skipWaiting() inside install", !/skipWaiting\(\)/.test(install.replace(/\/\*[\s\S]*?\*\//g, "")));
  check('the worker answers "skip-waiting"', /e\.data === "skip-waiting"\) self\.skipWaiting\(\)/.test(sw));
  const up = read("js/update.js");
  check("the page watches updatefound, controllerchange and checks periodically", /updatefound/.test(up) && /controllerchange/.test(up) && /CHECK_MS/.test(up) && /visibilitychange/.test(up) && /"online"/.test(up));
  check("there is an update bar and a manual check", html.includes('id="update-bar"') && html.includes('id="btn-check-update"') && /DL\.update\.check\(\)/.test(read("js/app.js")));
  /* The bar shipped once with an inline display:flex, which beats the hidden
     attribute: it showed on every load and could not be dismissed. */
  const bar = (html.match(/<div id="update-bar"[^>]*>/) || [""])[0];
  check("the update bar starts hidden and carries no inline style", /\shidden/.test(bar) && !/style=/.test(bar), bar);
  check("[hidden] always wins in the stylesheet", /\[hidden\]\s*\{\s*display:\s*none\s*!important/.test(read("css/dustlight.css")));
  check("a reload asks first while a photo is open", /DL_CONFIRM_RELOAD/.test(up) && /DL_CONFIRM_RELOAD\s*=/.test(read("js/app.js")));
}

section("Static: the shell and install");
{
  const body = (sw.match(/var SHELL_FILES = \[([\s\S]*?)\];/) || [])[1] || "";
  const shell = [...body.matchAll(/"\.\/([^"]*)"/g)].map((m) => m[1].replace(/\?.*$/, "")).filter(Boolean);
  const missing = shell.filter((f) => !exists(f));
  check("every file in the shell exists", !missing.length, missing.join(", "));
  const loaded = jsFiles.concat(["css/dustlight.css", "manifest.webmanifest", "index.html", "assets/sky.json", "assets/mw.png", "assets/sample-raf.jpg", "assets/sample-jpeg.jpg"]);
  const absent = loaded.filter((f) => !shell.includes(f));
  check("every script, the stylesheet, the catalogue and the samples are in the shell", !absent.length, absent.join(", "));
  const mf = JSON.parse(read("manifest.webmanifest"));
  const icons = mf.icons.map((i) => i.src).filter((s) => !exists(s));
  check("every manifest icon exists", !icons.length, icons.join(", "));
  const sizes = mf.icons.filter((i) => i.type === "image/png").map((i) => i.sizes);
  check("the manifest has 192 and 512 PNG icons (needed to install)", sizes.includes("192x192") && sizes.includes("512x512"), sizes.join(","));
  check("the manifest has a maskable icon", mf.icons.some((i) => i.purpose === "maskable"));
  check("the manifest is standalone with a start_url and scope", mf.display === "standalone" && mf.start_url && mf.scope && mf.id === "/dustlight/");
  const iconsInShell = mf.icons.map((i) => i.src).filter((s) => !shell.includes(s));
  check("every manifest icon is in the shell", !iconsInShell.length, iconsInShell.join(", "));
  check("index.html links the manifest, an icon and an apple-touch-icon", /rel="manifest"/.test(html) && /rel="icon"/.test(html) && /rel="apple-touch-icon" href="icons\/apple-touch\.png"/.test(html));
  check("there is an install button and an iOS card", html.includes('id="install-btn"') && html.includes('id="ios-install"') && /beforeinstallprompt/.test(read("js/pwa.js")));
}

section("Static: ids, topics and icons");
{
  const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]));
  const wanted = new Set();
  for (const rel of jsFiles) {
    const src = read(rel);
    for (const m of src.matchAll(/getElementById\("([^"]+)"\)/g)) wanted.add(m[1]);
    for (const m of src.matchAll(/\$\("([^"]+)"\)/g)) wanted.add(m[1]);
    for (const m of src.matchAll(/DL\.el\("([^"]+)"\)/g)) wanted.add(m[1]);
  }
  /* Built by app.js into #secs; not in the static markup. */
  const built = new Set(["skycard", "mask-status", "mask-show"]);
  const lost = [...wanted].filter((id) => !ids.has(id) && !built.has(id));
  check("every id the scripts reach for is in index.html", !lost.length, lost.join(", "));
  const app = read("js/app.js");
  check("the built ids are built", [...built].every((id) => app.includes('id="' + id + '"')));

  const topicSrc = read("js/info.js");
  const topics = new Set([...topicSrc.matchAll(/^\s+(\w+):\s*\{/gm)].map((m) => m[1]));
  const used = new Set();
  for (const src of jsFiles.map(read).concat([html])) for (const m of src.matchAll(/data-info="([^"]+)"/g)) used.add(m[1]);
  for (const m of app.matchAll(/info: "(\w+)"/g)) used.add(m[1]);
  /* app.js builds some attributes by concatenation; those keys come from
     the `info: "x"` entries counted above, and info.js documents <key>. */
  const noTopic = [...used].filter((k) => /^\w+$/.test(k) && !topics.has(k));
  check("every (i) names a topic", !noTopic.length, noTopic.join(", "));
  const unused = [...topics].filter((k) => !used.has(k));
  check("every topic is reachable from an (i)", !unused.length, unused.join(", "));

  const iconSrc = read("js/icons.js");
  const iconNames = new Set([...iconSrc.matchAll(/^\s+(\w+):\s*A \+/gm)].map((m) => m[1]));
  const wantIcons = [...html.matchAll(/data-icon="([^"]+)"/g)].map((m) => m[1])
    .concat([...app.matchAll(/IC\("(\w+)"\)/g)].map((m) => m[1]))
    .concat([...app.matchAll(/icon: "(\w+)"/g)].map((m) => m[1]));
  const noIcon = wantIcons.filter((k) => !iconNames.has(k));
  check("every icon asked for is drawn", !noIcon.length, [...new Set(noIcon)].join(", "));
}

section("Static: every script the page loads exists, at the shell's version");
{
  const srcs = [...html.matchAll(/<script src="([^"?]+)\?v=([^"]+)"/g)];
  check("every <script src> exists", srcs.every((m) => exists(m[1])), srcs.filter((m) => !exists(m[1])).map((m) => m[1]).join(", "));
  check("every script in js/ is loaded by index.html", jsFiles.every((f) => srcs.some((m) => m[1] === f)), jsFiles.filter((f) => !srcs.some((m) => m[1] === f)).join(", "));
  const links = [...html.matchAll(/(?:src|href)="[^"]+\?v=([^"]+)"/g)].map((m) => m[1]);
  check("every ?v= in index.html matches the worker's ASSET_V", links.length && links.every((v) => v === assetV), [...new Set(links)].join(",") + " vs " + assetV);
  const order = srcs.map((m) => m[1]);
  check("the engine loads before the sky map, and both before the app", order.indexOf("js/engine.js") < order.indexOf("js/sky.js") && order.indexOf("js/sky.js") < order.indexOf("js/app.js"));
  check("util loads first (pwa.js and the app use DL.store and DL.toast)", order[0] === "js/util.js");
}

section("Static: house rules");
{
  const app = read("js/app.js");
  check("the panel hints stay out of the markup: no paragraph of help in a section", !/<p class="hint">[^<]{90,}/.test(app + html));
  check("Protect foreground no longer needs a sky map", /id: "fgp"[^}]*\}/.test(app) && !/id: "fgp"[^}]*ctx: 1/.test(app));
  check("a preset keeps the foreground settings", /KEEP = \[[^\]]*"fgp"[^\]]*"fgs"/.test(app));
  check("edits stay under the key the single-file version used", /localStorage\.getItem\("dustlight"\)/.test(app));
  check("nothing in the editor talks to a server: no fetch beyond this folder", [...(app + read("js/sky.js")).matchAll(/fetch\(\s*["'`]([^"'`]+)/g)].every((m) => !/^https?:/.test(m[1])));
}

section("Behaviour: the engine");
{
  const E = require(path.join(ROOT, "js/engine.js"));
  const DEF = {};
  for (const m of read("js/app.js").matchAll(/\{ id: "(\w+)",[^}]*? d: (-?[\d.]+)/g)) DEF[m[1]] = +m[2];
  check("every slider default is readable from app.js", Object.keys(DEF).length >= 30, Object.keys(DEF).length + " defaults");

  /* A night sky: background brighter towards the horizon, a Milky Way band,
     2,500 stars, sensor noise; and optionally a dark hill across the bottom. */
  function scene(w, h, ground) {
    let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const f = new Float32Array(w * h * 3), d = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, v = 35 + 30 * y / h + 18 * Math.exp(-(((x - y * 1.2 - 100) / 60) ** 2));
      f[i * 3] = v * 1.05; f[i * 3 + 1] = v; f[i * 3 + 2] = v * 1.1;
    }
    for (let k = 0; k < 2500; k++) {
      const sx = R() * w, sy = R() * h, b = 40 + 200 * R() ** 4;
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
        const x = Math.round(sx) + dx, y = Math.round(sy) + dy; if (x < 0 || y < 0 || x >= w || y >= h) continue;
        const g = b * Math.exp(-((x - sx) ** 2 + (y - sy) ** 2) / 1.4), i = y * w + x;
        f[i * 3] += g; f[i * 3 + 1] += g; f[i * 3 + 2] += g;
      }
    }
    const hz = (x) => ground ? h * .7 + 25 * Math.sin(x / 70) : Infinity;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (y > hz(x)) { const v = 14 + 4 * R(); f[i * 3] = v * 1.2; f[i * 3 + 1] = v; f[i * 3 + 2] = v * .8; }
      for (let c = 0; c < 3; c++) d[i * 4 + c] = f[i * 3 + c] + (R() - .5) * 6;
      d[i * 4 + 3] = 255;
    }
    return { img: { width: w, height: h, data: d }, hz };
  }
  const W = 600, H = 400;
  const hill = scene(W, H, true), bare = scene(W, H, false);
  const P = { ...DEF, trim: 0 };

  const e = new E.Eng(hill.img);
  const out = e.run(P);
  check("a run returns a full frame", out.width === W && out.height === H && out.data.length === W * H * 4);
  const F = e.fg;
  let g = 0, ng = 0, sk = 0, ns = 0;
  for (let y = 0; y < H; y += 3) for (let x = 0; x < W; x += 3) {
    const m = E.gs(F, F.a, (x + .5) / W, (y + .5) / H);
    if (y > hill.hz(x) + 12) { g += m; ng++; } else if (y < hill.hz(x) - 12) { sk += m; ns++; }
  }
  check("the mask covers the hill (>95%)", g / ng > .95, (g / ng).toFixed(3));
  check("the mask stays off the sky (<2%)", sk / ns < .02, (sk / ns).toFixed(3));
  check("the mask's share of the frame is about the hill's (30%)", Math.abs(F.frac - .3) < .05, F.frac.toFixed(3));

  const e2 = new E.Eng(bare.img);
  e2.run(P);
  check("no ground is found in a sky with no ground", e2.fg.frac < .01, e2.fg.frac.toFixed(4));

  const tight = new E.Eng(hill.img); tight.run({ ...P, fgs: 0 });
  const loose = new E.Eng(hill.img); loose.run({ ...P, fgs: 100 });
  check("higher sensitivity never finds less ground", loose.fg.frac >= tight.fg.frac - 1e-6, tight.fg.frac.toFixed(3) + " -> " + loose.fg.frac.toFixed(3));

  /* Protection: on the ground, the output with Protect at 100% follows the
     photo (Light, Tone and Color only); unprotected, the sky edits flatten it.
     In the open sky the two must be the same picture. */
  const on = new E.Eng(hill.img).run({ ...P, fgp: 100 }), off = new E.Eng(hill.img).run({ ...P, fgp: 0 });
  let dg = 0, ngd = 0, ds = 0, nsd = 0;
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
    const j = (y * W + x) * 4, dl = Math.abs(on.data[j + 1] - off.data[j + 1]);
    if (y > hill.hz(x) + 15) { dg += dl; ngd++; } else if (y < hill.hz(x) - 60) { ds += dl; nsd++; }
  }
  check("protecting changes the ground", dg / ngd > 2, (dg / ngd).toFixed(2) + " levels");
  check("protecting leaves the open sky alone (< 0.5 levels)", ds / nsd < .5, (ds / nsd).toFixed(3) + " levels");
  {
    // The protected ground still takes exposure: +1 EV must brighten it.
    const a = new E.Eng(hill.img).run({ ...P, fgp: 100 }), b = new E.Eng(hill.img).run({ ...P, fgp: 100, ev: 1 });
    let sa = 0, sb = 0;
    for (let y = Math.round(H * .9); y < H; y++) for (let x = 0; x < W; x++) { const j = (y * W + x) * 4 + 1; sa += a.data[j]; sb += b.data[j]; }
    check("protected ground still takes Exposure", sb > sa * 1.3, (sb / sa).toFixed(2) + "x");
  }

  /* Caching: a Tone slider reruns only the last stage. */
  const c = new E.Eng(hill.img); c.run(P);
  let calls = []; for (const k of ["A", "B", "C", "D"]) { const f = c[k].bind(c); c[k] = (p) => { calls.push(k); return f(p); }; }
  c.run({ ...P, con: 30 });
  check("a Tone change reruns no earlier stage", calls.length === 0, calls.join(""));
  calls = []; c.run({ ...P, con: 30, fgs: 70 });
  check("Mask sensitivity reruns from the mask stage (C)", calls.join("") === "CD", calls.join(""));
  calls = []; c.run({ ...P, con: 30, fgs: 70, fgp: 40 });
  check("Protect foreground reruns only the dust stage (D)", calls.join("") === "D", calls.join(""));
}

process.stdout.write("\n" + checks + " checks, " + failures.length + " failed\n");
if (failures.length) { process.stdout.write(failures.map((f) => "  - " + f).join("\n") + "\n"); process.exit(1); }
