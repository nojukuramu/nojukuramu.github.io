#!/usr/bin/env node
/* ============================================================
   Dustlight — validation harness
   `node tools/validate.js`

   Same shape as routecast/tools/validate.js and magic_sandbox/tools/validate.js.
   No dependencies, no build step.
   ============================================================ */
"use strict";

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const failures = [];
let checks = 0;

function ok(name) { checks++; process.stdout.write("  ✓ " + name + "\n"); }
function fail(name, detail) {
  checks++;
  failures.push(name + (detail ? " — " + detail : ""));
  process.stdout.write("  ✗ " + name + (detail ? " — " + detail : "") + "\n");
}
function check(name, cond, detail) { cond ? ok(name) : fail(name, detail); }
function section(title) { process.stdout.write("\n" + title + "\n"); }
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));

function sourceFiles() {
  const out = [];
  (function walk(dir) {
    for (const name of fs.readdirSync(path.join(ROOT, dir))) {
      const rel = path.join(dir, name);
      if (rel.startsWith("vendor") || rel.startsWith("tools") || rel.startsWith("assets") || name.startsWith(".")) continue;
      if (fs.statSync(path.join(ROOT, rel)).isDirectory()) { walk(rel); continue; }
      if (/\.(js|css|html|md|webmanifest|svg|json)$/.test(name)) out.push(rel);
    }
  })(".");
  return out;
}

/* ============================================================
   Static checks
   ============================================================ */

section("Static: no emoji");
{
  const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{1F1E6}-\u{1F1FF}\u{2B00}-\u{2BFF}]/u;
  const bad = [];
  for (const rel of sourceFiles()) {
    read(rel).split("\n").forEach((line, i) => { const m = line.match(EMOJI); if (m) bad.push(rel + ":" + (i + 1) + " " + JSON.stringify(m[0])); });
  }
  check("no emoji or pictographic characters in source", bad.length === 0, bad.slice(0, 8).join(", "));
}

section("Static: version agreement");
{
  const html = read("index.html");
  const sw = read("sw.js");
  const pageMatch = html.match(/DL_VERSION\s*=\s*"([^"]+)"/);
  const swMatch = sw.match(/CACHE\s*=\s*"dustlight-v([^"]+)"/);
  check("index.html declares DL_VERSION", !!pageMatch, "missing window.DL_VERSION");
  check("sw.js declares a dustlight-v* cache", !!swMatch, "missing CACHE");
  if (pageMatch && swMatch) {
    check("page and worker version agree", pageMatch[1] === swMatch[1],
      "page says " + pageMatch[1] + ", worker says " + swMatch[1]);
  }
}

section("Static: service worker discipline");
{
  const sw = read("sw.js");
  check("worker does not call skipWaiting() during install",
    !/install['"]?\s*,\s*function[^}]*skipWaiting/.test(sw) &&
    !/addEventListener\(\s*['"]install['"][^)]*\)[^}]*skipWaiting/.test(sw));
  check("worker responds to skip-waiting message",
    /["']skip-waiting["']/.test(sw) && /skipWaiting/.test(sw));
}

section("Static: required files");
{
  for (const rel of ["index.html", "sw.js", "manifest.webmanifest", "assets/mw.png", "assets/sky.json", "assets/sample-jpeg.jpg", "assets/sample-raf.jpg"]) {
    check(rel + " exists", exists(rel));
  }
}

section("Static: asset paths in HTML");
{
  const html = read("index.html");
  check("sky.json fetched from assets/", html.includes("assets/sky.json"));
  check("mw.png fetched from assets/", html.includes("assets/mw.png"));
  check("sample-raf.jpg fetched from assets/", html.includes("assets/sample-raf.jpg"));
  check("sample-jpeg.jpg fetched from assets/", html.includes("assets/sample-jpeg.jpg"));
}

section("Static: update bar in HTML");
{
  const html = read("index.html");
  check("update bar element exists", html.includes('id="update-bar"'));
  check("service worker registration present", html.includes('register("sw.js")') || html.includes("register('sw.js')"));
}

/* ============================================================
   Summary
   ============================================================ */
process.stdout.write("\n" + checks + " checks, " + failures.length + " failures\n");
if (failures.length) {
  process.stdout.write("\nFailed:\n");
  failures.forEach(f => process.stdout.write("  - " + f + "\n"));
  process.exit(1);
}
