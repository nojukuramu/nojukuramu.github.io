#!/usr/bin/env node
/* ============================================================
   Bulong — validation
   `node tools/validate.js`

   Same shape as routecast/tools/validate.js, no dependencies.

   1. Static: no emoji in any source file; every element id the scripts
      reach for exists in index.html; every data-info names a topic; every
      script and stylesheet the page loads is in the service worker's shell
      and every shell file exists; BL_VERSION and the cache name agree; the
      numbers in firestore.rules match the ones in config.js.

   2. Behaviour, on the real modules (tools/sandbox.js): geohash against
      known values, the nine cells around a point, the mist always holding
      its whisper, the lock's tolerance, and Firestore value round trips.
   ============================================================ */
"use strict";

var fs = require("fs");
var path = require("path");
var sandbox = require("./sandbox");

var ROOT = sandbox.ROOT;
var failures = [], checks = 0;
function ok(name) { checks++; process.stdout.write("  \u2713 " + name + "\n"); }
function fail(name, detail) {
  checks++; failures.push(name + (detail ? " \u2014 " + detail : ""));
  process.stdout.write("  \u2717 " + name + (detail ? " \u2014 " + detail : "") + "\n");
}
function check(name, cond, detail) { cond ? ok(name) : fail(name, detail); }
function section(t) { process.stdout.write("\n" + t + "\n"); }
function read(rel) { return fs.readFileSync(path.join(ROOT, rel), "utf8"); }

function sourceFiles() {
  var out = [];
  (function walk(dir) {
    fs.readdirSync(path.join(ROOT, dir)).forEach(function (name) {
      var rel = path.join(dir, name);
      if (rel.indexOf("vendor") === 0) return;
      if (fs.statSync(path.join(ROOT, rel)).isDirectory()) { walk(rel); return; }
      if (/\.(js|css|html|md|webmanifest|svg|json|rules)$/.test(name)) out.push(rel);
    });
  })(".");
  return out;
}

var html = read("index.html");
var sw = read("sw.js");
var rules = read("firestore.rules");
var jsFiles = fs.readdirSync(path.join(ROOT, "static/js")).map(function (f) { return "static/js/" + f; });

/* ============================================================ */
section("Static");

// The house rule: every glyph is an SVG. Box-drawing and arrows in comments
// are fine; pictographs are not. The check and cross marks this tool prints
// are written as escapes, so it passes its own test.
var EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/u;
var withEmoji = sourceFiles().filter(function (f) { return EMOJI.test(read(f)); });
check("no emoji in source", !withEmoji.length, withEmoji.join(", "));

var ids = {};
html.replace(/\sid="([^"]+)"/g, function (_, id) { ids[id] = true; });
var missing = [];
jsFiles.forEach(function (f) {
  read(f).replace(/\$\("([^"]+)"\)|BL\.el\("([^"]+)"\)/g, function (_, a, b) {
    var id = a || b;
    if (!ids[id]) missing.push(f + ": " + id);
  });
});
check("every id the scripts use exists in index.html", !missing.length, missing.join(", "));

var phone = sandbox.phone({ hostname: "example.test" });
// info.js needs nothing more than BL and BL_CONFIG to build its topics.
var vm = require("vm");
vm.runInContext(read("static/js/info.js"), phone.ctx, { filename: "info.js" });
var topics = vm.runInContext("BL.info.keys()", phone.ctx);
var infoKeys = [];
html.replace(/data-info="([^"]+)"/g, function (_, k) { infoKeys.push(k); });
jsFiles.forEach(function (f) {
  // status(text, mood, info) and setRecHint(text, info): the last word is a topic
  read(f).replace(/status\([^;]*?,\s*"[a-z]+",\s*"([a-z]+)"\)|setRecHint\([^;]*?,\s*"([a-z]+)"\)/g,
    function (_, a, b) { infoKeys.push(a || b); });
});
var noTopic = infoKeys.filter(function (k) { return topics.indexOf(k) < 0; });
check("every (i) opens a topic that exists", !noTopic.length, noTopic.join(", "));

var shell = [];
sw.replace(/"\.\/([^"]*)"/g, function (_, p) { shell.push(p); });
var loaded = [];
html.replace(/<(?:script src|link rel="stylesheet" href|img[^>]*?src)="([^"]+)"/g, function (_, p) { if (loaded.indexOf(p) < 0) loaded.push(p); });
var notCached = loaded.filter(function (p) { return shell.indexOf(p) < 0; });
check("everything the page loads is in the worker's shell", !notCached.length, notCached.join(", "));
var gone = shell.filter(function (p) { return p && !fs.existsSync(path.join(ROOT, p)); });
check("every shell file exists", !gone.length, gone.join(", "));
var unlisted = jsFiles.filter(function (f) { return loaded.indexOf(f) < 0; });
check("every script in static/js is loaded by the page", !unlisted.length, unlisted.join(", "));

var ver = (read("static/js/config.js").match(/BL_VERSION = "([^"]+)"/) || [])[1];
var cache = (sw.match(/var CACHE = "bulong-v([^"]+)"/) || [])[1];
check("BL_VERSION and the worker's cache name agree", ver && ver === cache, "page " + ver + ", worker " + cache);
var swCode = sw.replace(/\/\*[\s\S]*?\*\//g, "");
var install = (swCode.match(/addEventListener\("install"[\s\S]*?\n\}\);/) || [""])[0];
check("the worker waits to be asked", install && !/skipWaiting/.test(install) &&
      /e\.data === "skip-waiting"\) self\.skipWaiting\(\)/.test(swCode));

var C = phone.BL_CONFIG;
var pairs = { blLifetimeH: "LIFETIME_H", blMaxSeconds: "MAX_SECONDS", blMaxB64: "MAX_B64",
              blHideAt: "HIDE_AT_REPORTS", blDailyLimit: "DAILY_LIMIT", blGapS: "GAP_S", blQueryLimit: "QUERY_LIMIT",
              blSinkAt: "SINK_AT", blBurstDown: "BURST_DOWN", blBurstWindowH: "BURST_WINDOW_H" };
var drift = Object.keys(pairs).filter(function (fn) {
  var m = rules.match(new RegExp("function " + fn + "\\(\\) \\{ return (\\d+); \\}"));
  return !m || Number(m[1]) !== C[pairs[fn]];
});
check("firestore.rules and config.js agree on every limit", !drift.length, drift.join(", "));
var cols = [];
rules.replace(/match \/([a-z_]+)\/\{/g, function (_, c) { if (c !== "databases") cols.push(c); });
check("every collection is namespaced bulong_", cols.length >= 5 && cols.every(function (c) { return c.indexOf("bulong_") === 0; }), cols.join(", "));
var used = [];
read("static/js/whispers.js").replace(/"(bulong_[a-z]+)"/g, function (_, c) { used.push(c); });
check("the app writes only collections the rules cover", used.every(function (c) { return cols.indexOf(c) >= 0; }), used.join(", "));
var moods = [];
jsFiles.forEach(function (f) {
  read(f).replace(/status\([^;]*?,\s*"([a-z]+)"(?:,|\))/g, function (_, m) { moods.push(m); });
});
var css = read("static/css/app.css");
var badMood = moods.filter(function (m) { return m !== "calm" && topics.indexOf(m) < 0 && css.indexOf('[data-mood="' + m + '"]') < 0; });
check("every mood Kislap is given has a look in the stylesheet", moods.length > 4 && !badMood.length, badMood.join(", "));
check("the art is drawn by the tool that says so", fs.existsSync(path.join(ROOT, "static/art/dusk.svg")) &&
      /prefers-reduced-motion/.test(read("static/art/dusk.svg")));
check("the rules are fenced for pasting into shared rules", /BULONG BEGIN/.test(rules) && /BULONG END/.test(rules));
check("no `firebase.json` that a bare deploy would pick up", !fs.existsSync(path.join(ROOT, "firebase.json")));

/* ============================================================ */
section("Behaviour");
var BL = phone.BL;

check("geohash of a known point", BL.geo.encode(57.64911, 10.40744, 11) === "u4pruydqqvj", BL.geo.encode(57.64911, 10.40744, 11));
var ez = BL.geo.bounds("ezs42");
check("a known geohash decodes to its place", ez.s < 42.605 && ez.n > 42.605 && ez.w < -5.603 && ez.e > -5.603);
var b = BL.geo.bounds(BL.geo.encode(14.5995, 120.9842, 6));
check("a cell's bounds hold the point it came from", b.s <= 14.5995 && b.n >= 14.5995 && b.w <= 120.9842 && b.e >= 120.9842);

var cells = BL.geo.around(14.5995, 120.9842, 6);
check("nine distinct cells around a point", cells.length === 9 && new Set(cells).size === 9, cells.join(","));
// Every point within ~550 m must fall in one of them — that is the promise
// the query makes ("at least ~600 m around you").
var outside = 0;
for (var i = 0; i < 720; i++) {
  var q = BL.offset({ lat: 14.5995, lon: 120.9842 }, i / 2, 550);
  if (cells.indexOf(BL.geo.encode(q.lat, q.lon, 6)) < 0) outside++;
}
check("every point 550 m away is inside the nine cells", outside === 0, outside + " outside");
var edge = BL.geo.around(0.00001, 179.99999, 6);
check("cells wrap across the antimeridian", edge.length === 9 && edge.some(function (g) { return BL.geo.bounds(g).w < -179; }));

var escaped = 0, moved = 0, worst = 0;
for (var n = 0; n < 400; n++) {
  var pin = { id: "p" + n + Math.random().toString(36).slice(2), lat: 14.55 + Math.random() * 0.01, lon: 121.02 + Math.random() * 0.01 };
  var lastStep = -1, lastCenter = null;
  [1500, 700, 300, 150, 70, 20].forEach(function (d) {
    var h = BL.geo.hint(pin, d);
    var off = BL.haversine(h, pin);
    worst = Math.max(worst, off / h.r);
    if (off >= h.r * 0.61) escaped++;
    if (h.step === lastStep && lastCenter && BL.haversine(h, lastCenter) > 0.01) moved++;
    lastStep = h.step; lastCenter = h;
  });
  var a1 = BL.geo.hint(pin, 120), a2 = BL.geo.hint(pin, 180);
  if (a1.step === a2.step && BL.haversine(a1, a2) > 0.01) moved++;
}
check("the mist always holds its whisper (offset < 61% of radius)", escaped === 0, escaped + " escaped, worst " + worst.toFixed(2));
check("the mist stands still within a step", moved === 0, moved + " moved");
check("the mist tightens as you approach", BL.geo.hint({ id: "x", lat: 0, lon: 0 }, 1000).r > BL.geo.hint({ id: "x", lat: 0, lon: 0 }, 30).r);

check("open at 25 m with a good fix", BL.geo.canOpen(25, 8, false));
check("open at 55 m when the fix itself is 30 m vague (drift)", BL.geo.canOpen(55, 30, false));
check("closed at 90 m however vague the fix", !BL.geo.canOpen(90, 99, false));
check("closed when the fix is worse than MAX_ACC_M", !BL.geo.canOpen(5, C.MAX_ACC_M + 1, false));
check("closed with no accuracy at all", !BL.geo.canOpen(5, null, false));
check("stays open a little further once open (hysteresis)", !BL.geo.canOpen(45, 10, false) && BL.geo.canOpen(45, 10, true));
check("a whisper is pinned to ~11 m, no finer", BL.geo.round(14.599537) === 14.5995);

var F = BL.fire;
var sample = { s: "x", i: 3, d: 1.5, t: new Date(1700000000000), b: true, a: [1, "y"], m: { k: 2 }, z: null };
var round = F.decFields(F.encFields(sample));
check("Firestore values round-trip", JSON.stringify(round) === JSON.stringify({ s: "x", i: 3, d: 1.5, t: 1700000000000, b: true, a: [1, "y"], m: { k: 2 }, z: null }), JSON.stringify(round));
check("whole numbers go as integers, fractions as doubles", "integerValue" in F.enc(14) && "doubleValue" in F.enc(14.5));
var w = F.W.create("bulong_pins", "abc", { g6: "wdw4f8" }, ["createdAt"]);
check("a create is conditional on the document not existing", w.currentDocument.exists === false && w.updateTransforms[0].setToServerValue === "REQUEST_TIME");
check("the emulator switch is ignored off localhost", phone.BL.fire.emulated === false);

var Wh = BL.whispers;
var pin0 = { reports: 0, up: 0, down: 0, burst: 0 };
function st(o) { return Wh.standing(Object.assign({}, pin0, o)); }
check("a whisper nobody has voted on is new, and waits for a tap", st({}) === "new");
check("more ups than downs: warm (the only kind that plays by itself)", st({ up: 2, down: 1 }) === "warm");
check("an even vote is not warm", st({ up: 2, down: 2 }) === "new");
check("one report and it never plays by itself, however loved", st({ up: 9, reports: 1 }) === "quiet");
check("more downs than ups: dim, still playable", st({ up: 1, down: 2, burst: 2 }) === "dim");
check("three downs in a burst, downs ahead: gone", st({ down: 3, burst: 3 }) === "gone");
check("three downs in a burst, ups ahead: survives", st({ up: 4, down: 3, burst: 3 }) === "warm");
check("downs ahead by " + C.SINK_AT + ", however slowly: gone", st({ up: 1, down: 1 + C.SINK_AT, burst: 1 }) === "gone");
check("downs ahead by " + (C.SINK_AT - 1) + ", slowly: only dim", st({ up: 1, down: C.SINK_AT, burst: 1 }) === "dim");
check(C.HIDE_AT_REPORTS + " reports: gone", st({ reports: C.HIDE_AT_REPORTS }) === "gone");
// the rules say the same, word for word
check("standing() and the rules agree on what removes a whisper",
  /d\.down - d\.up >= blSinkAt\(\)/.test(rules) && /d\.burst >= blBurstDown\(\) && d\.down > d\.up/.test(rules) &&
  /d\.reports >= blHideAt\(\)/.test(rules));

var fmt = [BL.fmtLeft(3 * 24 * 3600e3), BL.fmtLeft(5 * 3600e3), BL.fmtLeft(10 * 60e3), BL.fmtLeft(-1)];
check("time left reads in days, hours, minutes", fmt.join("|") === "3 days left|5 h left|10 min left|fading now", fmt.join("|"));

var ids1 = {};
for (var k = 0; k < 500; k++) ids1[BL.randomId(20)] = true;
check("ids are 20 characters and do not repeat", Object.keys(ids1).length === 500 && Object.keys(ids1).every(function (x) { return x.length === 20; }));

/* ============================================================ */
process.stdout.write("\n" + (checks - failures.length) + "/" + checks + " passed\n");
if (failures.length) {
  process.stdout.write("\nFailures:\n  " + failures.join("\n  ") + "\n");
  process.exit(1);
}
