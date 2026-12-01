#!/usr/bin/env node
/* ============================================================
   Campor — validation harness
   `node tools/validate.js`

   Same shape as rubiks/tools/validate.js.

   1. No emoji
   2. Every module parses (the depth worker as an ES module)
   3. One version, and a worker that waits
   4. One vendor cache name, shared by sw.js and the depth worker
   5. The shell and the vendor files exist
   6. Every id the scripts reach for is in index.html
   7. Every (i) names a topic, every data-icon names an icon
   8. Every script the page loads exists, at the shell's version

   No dependencies, no build step. tools/e2e.js drives the real thing.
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
const MODULES = ["js/depth-worker.js"];

section("Static: no emoji");
{
  const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{1F1E6}-\u{1F1FF}\u{2B00}-\u{2BFF}]/u;
  const bad = [];
  for (const rel of jsFiles.concat(["index.html", "css/campor.css", "sw.js", "manifest.webmanifest", "tools/validate.js", "tools/e2e.js"].filter(exists)))
    read(rel).split("\n").forEach((line, i) => { if (EMOJI.test(line)) bad.push(rel + ":" + (i + 1)); });
  check("no emoji or pictographic characters in source", !bad.length, bad.slice(0, 8).join(", "));
}

section("Static: every module parses");
for (const rel of jsFiles) {
  const args = MODULES.includes(rel) ? ["--check", "--input-type=module"] : ["--check"];
  const r = spawnSync(process.execPath, args, { input: read(rel), encoding: "utf8" });
  check(rel + " parses", r.status === 0, (r.stderr || "").split("\n").slice(0, 4).join(" "));
}
for (const rel of ["sw.js", "tools/e2e.js"].filter(exists)) {
  const r = spawnSync(process.execPath, ["--check", path.join(ROOT, rel)], { encoding: "utf8" });
  check(rel + " parses", r.status === 0, r.stderr);
}

section("Static: one version, and a worker that waits");
const html = read("index.html"), sw = read("sw.js");
const assetV = (sw.match(/var ASSET_V\s*=\s*"([^"]+)"/) || [])[1];
{
  const pageV = (html.match(/window\.CP_VERSION\s*=\s*"([^"]+)"/) || [])[1];
  const cache = (sw.match(/var VERSION\s*=\s*"campor-v([^"]+)"/) || [])[1];
  check("index.html declares window.CP_VERSION", !!pageV, pageV);
  check("sw.js names its cache campor-v<version>", !!cache, cache);
  check("the two agree", pageV === cache, pageV + " vs " + cache);
  const pageAsset = (html.match(/window\.CP_ASSET_V\s*=\s*"([^"]+)"/) || [])[1];
  check("the page's CP_ASSET_V matches the worker's ASSET_V", pageAsset === assetV, pageAsset + " vs " + assetV);
  const install = sw.slice(sw.indexOf('addEventListener("install"'), sw.indexOf('addEventListener("message"'));
  check("no skipWaiting() inside install", !/skipWaiting\(\)/.test(install.replace(/\/\*[\s\S]*?\*\//g, "")));
  check('the worker answers "skip-waiting"', /e\.data === "skip-waiting"\) self\.skipWaiting\(\)/.test(sw));
  const up = read("js/update.js");
  check("the page watches updatefound, controllerchange and checks periodically", /updatefound/.test(up) && /controllerchange/.test(up) && /CHECK_MS/.test(up) && /visibilitychange/.test(up) && /"online"/.test(up));
  check("there is an update bar and a manual check", html.includes('id="update-bar"') && html.includes("btn-check-update"));
  check("a reload asks first while photos are unsaved", /CP_CONFIRM_RELOAD/.test(up) && /CP_CONFIRM_RELOAD\s*=/.test(read("js/app.js")));
}

section("Static: vendor cache");
{
  const swLib = (sw.match(/var LIB\s*=\s*"([^"]+)"/) || [])[1];
  const wLib = (read("js/depth-worker.js").match(/var LIB\s*=\s*"([^"]+)"/) || [])[1];
  check("sw.js and the depth worker use the same vendor cache", swLib && swLib === wLib, swLib + " vs " + wLib);
  check("the vendor cache name cannot be mistaken for a shell cache", swLib && swLib.indexOf("campor-v") !== 0, swLib);
  check("activate keeps the vendor cache", /k === LIB/.test(sw));
}

section("Static: the shell and the vendor files");
{
  const listOf = (name) => {
    const body = (sw.match(new RegExp("var " + name + " = \\[([\\s\\S]*?)\\];")) || [])[1] || "";
    return [...body.matchAll(/"\.\/([^"]*)"/g)].map((m) => m[1].replace(/\?.*$/, "")).filter(Boolean);
  };
  const shell = listOf("SHELL_FILES"), lib = listOf("LIB_FILES");
  const missing = shell.concat(lib).filter((f) => !exists(f));
  check("every file in the shell and the vendor list exists", !missing.length, missing.join(", "));
  const loaded = jsFiles.concat(["css/campor.css", "manifest.webmanifest", "index.html"]);
  const absent = loaded.filter((f) => !shell.includes(f));
  check("every module, the stylesheet and the manifest are in the shell", !absent.length, absent.join(", "));
  const mf = JSON.parse(read("manifest.webmanifest"));
  const icons = mf.icons.map((i) => i.src).filter((s) => !exists(s));
  check("every manifest icon exists", !icons.length, icons.join(", "));

  const worker = read("js/depth-worker.js");
  const models = ["q4", "int8"].map((k) => "vendor/models/depth-anything-v2-small-" + k + ".onnx");
  check("both depth models are vendored", models.every(exists), models.filter((m) => !exists(m)).join(", "));
  check("the worker names both models", /webgpu: "q4"/.test(worker) && /wasm: "int8"/.test(worker) && /depth-anything-v2-small-/.test(worker));
  /* q4f16 on WebGPU returned all zeros: DINOv2 overflows float16. */
  check("no half-precision model on WebGPU", !/webgpu: "[^"]*f16/.test(worker));
  check("the worker self-tests a backend before using it", /selfTest\(/.test(worker) && /testScene\(\)/.test(worker));
  check("a broken map is never smoothed in", /broken\(raw\)/.test(worker));
  const ort = ["vendor/ort/ort.webgpu.min.mjs", "vendor/ort/ort-wasm-simd-threaded.jsep.mjs", "vendor/ort/ort-wasm-simd-threaded.jsep.wasm"];
  check("ONNX Runtime is vendored", ort.every(exists), ort.filter((m) => !exists(m)).join(", "));
  const mp = ["vendor/mediapipe/vision_bundle.mjs", "vendor/mediapipe/wasm/vision_wasm_internal.js", "vendor/mediapipe/wasm/vision_wasm_internal.wasm", "vendor/mediapipe/selfie_segmenter.tflite", "vendor/mediapipe/blaze_face_short_range.tflite"];
  check("MediaPipe and the segmenter are vendored", mp.every(exists), mp.filter((m) => !exists(m)).join(", "));
  const big = [];
  (function walk(dir) {
    for (const f of fs.readdirSync(path.join(ROOT, dir))) {
      const rel = dir + "/" + f, st = fs.statSync(path.join(ROOT, rel));
      if (st.isDirectory()) walk(rel); else if (st.size > 95 * 1024 * 1024) big.push(rel);
    }
  })("vendor");
  check("no vendored file is over GitHub's 100 MB limit", !big.length, big.join(", "));
  check("no source map comments left pointing at files that are not here", !/sourceMappingURL/.test(read("vendor/ort/ort.webgpu.min.mjs")));
}

section("Static: ids, topics and icons");
{
  const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]));
  const wanted = new Set();
  for (const rel of jsFiles) {
    const src = read(rel);
    for (const m of src.matchAll(/getElementById\("([^"]+)"\)/g)) wanted.add(m[1]);
    for (const m of src.matchAll(/\$\("([^"]+)"\)/g)) wanted.add(m[1]);
  }
  const lost = [...wanted].filter((id) => !ids.has(id));
  check("every id the scripts reach for is in index.html", !lost.length, lost.join(", "));

  const topicSrc = read("js/info.js");
  const topics = new Set([...topicSrc.matchAll(/^\s+(\w+):\s*\{/gm)].map((m) => m[1]));
  const used = new Set();
  for (const src of jsFiles.map(read).concat([html])) for (const m of src.matchAll(/data-info="([^"]+)"/g)) used.add(m[1]);
  const noTopic = [...used].filter((k) => !topics.has(k));
  check("every (i) names a topic", !noTopic.length, noTopic.join(", "));
  const unused = [...topics].filter((k) => !used.has(k));
  check("every topic is reachable from an (i)", !unused.length, unused.join(", "));

  const iconSrc = read("js/icons.js");
  const iconNames = new Set([...iconSrc.matchAll(/^\s+(\w+):\s*A \+/gm)].map((m) => m[1]));
  const wantIcons = [...html.matchAll(/data-icon="([^"]+)"/g)].map((m) => m[1]);
  const noIcon = wantIcons.filter((k) => !iconNames.has(k));
  check("every data-icon names an icon", !noIcon.length, noIcon.join(", "));
}

section("Static: every script the page loads exists, at the shell's version");
{
  const srcs = [...html.matchAll(/<script src="([^"?]+)\?v=([^"]+)"/g)];
  check("every <script src> exists", srcs.every((m) => exists(m[1])), srcs.filter((m) => !exists(m[1])).map((m) => m[1]).join(", "));
  const pageScripts = jsFiles.filter((f) => !MODULES.includes(f));
  check("every page script in js/ is loaded by index.html", pageScripts.every((f) => srcs.some((m) => m[1] === f)), pageScripts.filter((f) => !srcs.some((m) => m[1] === f)).join(", "));
  const links = [...html.matchAll(/(?:src|href)="[^"]+\?v=([^"]+)"/g)].map((m) => m[1]);
  check("every ?v= in index.html matches the worker's ASSET_V", links.length && links.every((v) => v === assetV), [...new Set(links)].join(",") + " vs " + assetV);
  check("the depth worker is started as a module", /new Worker\("js\/depth-worker\.js[\s\S]{0,80}type: "module"/.test(read("js/depth.js")));
}

section("Static: house rules");
{
  check("zoom offers 1x, 1.3x, 2x, 3x, 5x and 10x", /var ZOOMS = \[1, 1\.3, 2, 3, 5, 10\]/.test(read("js/app.js")));
  const zoomBtns = [...html.matchAll(/data-zoom="(\d)"/g)].length;
  check("one zoom button per step", zoomBtns === 6, String(zoomBtns));
  const render = read("js/render.js");
  check("the blur is the depth map's alone: no mask reaches the renderer", !/tMask|setMask|protect\(/.test(render) && !/setMask/.test(read("js/app.js")));
  check("the blur scales with the subject's size in frame", /zoomGain: [^\n]*subj\.mag/.test(read("js/app.js")));
  const app = read("js/app.js");
  check("zoom is a crop after depth: both models get the 1x frame", /CP\.depth\.submit\([^)]*crop1/.test(app) && /CP\.subject\.submit\([^)]*crop1/.test(app));
  check("zoom never asks the sensor", !/setHardwareZoom|hardwareZoom/.test(app + read("js/camera.js")));
  check("the blur passes run on the 1x frame, only comp is cropped", /common\(P\.u, s, true\)/.test(render) && /uSub/.test(render));
  check("the aperture sets a sharp zone that widens with the f-number", /band: [^\n]*\* N/.test(app) && /uBand/.test(render));
  const eyes = [...html.matchAll(/data-eye="(\w+)"/g)].map((m) => m[1]).join(",");
  check("the eye picker offers near, left and right", eyes === "near,left,right", eyes);
  const external = [...html.matchAll(/(?:src|href)="(https?:[^"]+)"/g)].map((m) => m[1]);
  check("nothing loaded from another origin (COEP would refuse it)", !external.length, external.join(", "));
}

process.stdout.write("\n" + checks + " checks, " + failures.length + " failed\n");
if (failures.length) { process.stdout.write(failures.map((f) => "  - " + f).join("\n") + "\n"); process.exit(1); }
