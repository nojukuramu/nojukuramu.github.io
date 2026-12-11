#!/usr/bin/env node
/* ARCO — validation harness
 * `node tools/validate.js` from the arco folder.
 *
 * Two halves, both of which must pass before anything ships.
 *
 *   1. Static checks over the source as text: no emoji (every glyph is an
 *      inline SVG), every SVG well formed, every id the scripts reach for
 *      present in index.html, every script the page loads in the service
 *      worker's shell, the page and the worker agreeing on the version, the
 *      worker never taking over on its own, and every (i) naming a topic that
 *      exists.
 *
 *   2. Behaviour checks on the neck, run in a sandbox with a fake engine that
 *      records what it is asked to play: the shapes come out as a guitarist
 *      would finger them, and hammer-ons, pull-offs, mutes, picks, palm mutes,
 *      strums, bends and their limit, hidden strings, the position map, the
 *      strum pad and the chord pad do what the info sheet says they do.
 *
 *   3. Behaviour checks on the sound: the real engine wired to the real
 *      worklet in-process, rendering real samples. Every tone in tune, every
 *      pedal finite and bounded, the tones level with each other, low latency
 *      a true bypass, a strum's strings landing to the sample, and silence
 *      costing nothing.
 *
 * No dependencies, no build step — the same shape as routecast/tools/validate.js,
 * whose emoji and SVG checks are lifted from there.
 */
"use strict";

var fs = require("fs");
var path = require("path");
var vm = require("vm");

var ROOT = path.join(__dirname, "..");
var failures = [];
var checks = 0;

function ok(name) { checks++; process.stdout.write("  ok   " + name + "\n"); }
function fail(name, detail) {
  checks++;
  failures.push(name + (detail ? " — " + detail : ""));
  process.stdout.write("  FAIL " + name + (detail ? " — " + detail : "") + "\n");
}
function check(name, cond, detail) { cond ? ok(name) : fail(name, detail); }
function section(title) { process.stdout.write("\n" + title + "\n"); }
function read(rel) { return fs.readFileSync(path.join(ROOT, rel), "utf8"); }

function sourceFiles() {
  var out = [];
  (function walk(dir) {
    fs.readdirSync(path.join(ROOT, dir)).forEach(function (name) {
      var rel = path.join(dir, name);
      if (fs.statSync(path.join(ROOT, rel)).isDirectory()) { walk(rel); return; }
      if (/\.(js|css|html|md|webmanifest|svg|txt)$/.test(name)) out.push(rel);
    });
  })(".");
  return out;
}

var HTML = read("index.html");
var SW = read("sw.js");

/* ------------------------------------------------------------------ static */

section("Static: no emoji");
(function () {
  /* The pictographic blocks, plus the variation selector that turns a dingbat
   * into an emoji — routecast's ranges. Except the three music signs: the
   * flat, natural and sharp live in the same block as the dingbats, and in an
   * instrument they are spelling, not decoration. */
  var EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{266C}\u{2670}-\u{27BF}\u{FE0F}\u{1F1E6}-\u{1F1FF}\u{2B00}-\u{2BFF}]/u;
  var bad = [];
  sourceFiles().forEach(function (rel) {
    if (rel.indexOf("tools") === 0) return;
    read(rel).split("\n").forEach(function (line, i) {
      var m = line.match(EMOJI);
      if (m) bad.push(rel + ":" + (i + 1) + " " + JSON.stringify(m[0]));
    });
  });
  check("no emoji or pictographic characters in source", bad.length === 0, bad.slice(0, 8).join(", "));
})();

section("Static: SVG");
(function () {
  function parseSvg(svg) {
    var VOID = { path: 1, circle: 1, rect: 1, line: 1, polyline: 1, polygon: 1, ellipse: 1, use: 1, stop: 1, image: 1 };
    var stack = [];
    var re = /<(\/?)([a-zA-Z][\w:-]*)((?:\s+[\w:-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g;
    var m, consumed = 0;
    while ((m = re.exec(svg))) {
      var between = svg.slice(consumed, m.index);
      if (between.indexOf("<") > -1) return "stray '<' before " + m[2];
      consumed = re.lastIndex;
      if (m[1]) {
        if (stack.pop() !== m[2]) return "</" + m[2] + "> does not close the open element";
      } else if (!m[4] && !VOID[m[2]]) {
        stack.push(m[2]);
      }
    }
    if (svg.slice(consumed).indexOf("<") > -1) return "trailing '<'";
    if (stack.length) return "unclosed <" + stack[stack.length - 1] + ">";
    return null;
  }
  var html = HTML.replace(/<!--[\s\S]*?-->/g, "");
  var svgs = html.match(/<svg[\s\S]*?<\/svg>/g) || [];
  var problems = [];
  svgs.forEach(function (svg, i) {
    var err = parseSvg(svg);
    if (err) problems.push("svg #" + (i + 1) + ": " + err);
    if (!/viewBox="[^"]+"/.test(svg)) problems.push("svg #" + (i + 1) + ": no viewBox");
  });
  var opens = (HTML.match(/<svg\b/g) || []).length;
  var closes = (HTML.match(/<\/svg>/g) || []).length;
  check("every inline SVG is well formed (" + svgs.length + " checked)", problems.length === 0, problems.slice(0, 4).join("; "));
  check("every <svg> is closed", opens === closes, opens + " open, " + closes + " closed");
})();

section("Static: ids and topics");
(function () {
  var declared = {};
  var re = /\sid="([^"]+)"/g, m;
  while ((m = re.exec(HTML))) declared[m[1]] = true;
  var missing = [];
  fs.readdirSync(path.join(ROOT, "js")).forEach(function (name) {
    var src = read("js/" + name);
    var r = /(?:\$|getElementById|el)\("([\w-]+)"\)/g, mm;
    while ((mm = r.exec(src))) if (!declared[mm[1]]) missing.push(name + ": #" + mm[1]);
  });
  check("every element id the scripts use exists in index.html", missing.length === 0, missing.slice(0, 8).join(", "));

  var info = read("js/info.js");
  var topics = {};
  var tr = /\n {4}"?([a-z-]+)"?: \{\n {6}title:/g, t;
  while ((t = tr.exec(info))) topics[t[1]] = true;
  var used = [], dead = [];
  var dr = /data-info="([^"]+)"/g, d;
  while ((d = dr.exec(HTML))) { used.push(d[1]); if (!topics[d[1]]) dead.push(d[1]); }
  check("every (i) names a topic that exists", dead.length === 0, dead.join(", "));
  check("the page links into the sheet", used.length >= 8, used.length + " links");
})();

section("Static: the service worker");
(function () {
  var pageScripts = [];
  var re = /<script src="(js\/[^"]+)"><\/script>/g, m;
  while ((m = re.exec(HTML))) pageScripts.push(m[1]);
  var onDisk = fs.readdirSync(path.join(ROOT, "js")).map(function (n) { return "js/" + n; });

  var missingFile = pageScripts.filter(function (p) { return onDisk.indexOf(p) < 0; });
  check("every script the page loads exists", missingFile.length === 0, missingFile.join(", "));
  /* The worklet is loaded by the audio engine, not by a script tag. */
  var orphan = onDisk.filter(function (p) { return pageScripts.indexOf(p) < 0 && p !== "js/dsp-worklet.js"; });
  check("no orphan script in js/", orphan.length === 0, orphan.join(", "));
  var uncached = onDisk.concat(["css/arco.css", "index.html", "manifest.webmanifest"])
    .filter(function (p) { return SW.indexOf('"./' + p + '"') < 0; });
  check("every file the page needs is in the offline shell", uncached.length === 0, uncached.join(", "));

  var swV = /var VERSION = "arco-v(\d+)"/.exec(SW);
  var pageV = /window\.ARCO_VERSION\s*=\s*"([^"]+)"/.exec(HTML);
  check("the page declares its version", !!pageV);
  check("the page and the service worker agree on it", !!pageV && !!swV && pageV[1] === swV[1],
    (pageV ? pageV[1] : "?") + " vs " + (swV ? swV[1] : "?"));

  /* Every skipWaiting() must be the one the page asked for. Comments are
   * stripped first: the install handler explains why it is not there. */
  var code = SW.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
  var parts = code.split("skipWaiting");
  var unasked = 0;
  for (var i = 0; i < parts.length - 1; i++) if (parts[i].slice(-120).indexOf("skip-waiting") < 0) unasked++;
  check("the service worker never takes over on its own", unasked === 0, unasked + " unprompted skipWaiting()");
  check("it hands over when the page asks",
    /addEventListener\("message"[\s\S]{0,160}skip-waiting[\s\S]{0,80}skipWaiting/.test(code));
  check("it only ever clears ARCO's own caches",
    /caches\.delete/.test(code) && /indexOf\("arco-"\) === 0/.test(code));
})();

/* --------------------------------------------------------------- behaviour */

section("Behaviour: the neck");

var calls = [];
var energy = [0, 0, 0, 0, 0, 0];

function sandbox() {
  var state = {
    layout: "neck", tuning: "standard", frets: 7, pos: 1, lefty: false, lowTop: false,
    tap: true, shape: "note", scaleDots: true, key: 0, mode: "major", sevenths: false,
    instrument: "guitar", tone: "acoustic", motion: false, tiltLR: 0, tiltFB: 0,
    bendMax: 2, shown: 63, body: "pick", chordPad: false, hideUI: false, lite: false, liftMute: true,
    ringVis: [0, 0, 0, 0, 0, 0]
  };
  var engine = {
    pluck: function (s, amp, tone, pm, hz, snap, delay) {
      calls.push({ op: "pluck", s: s, amp: amp, tone: tone, pm: pm, hz: hz, snap: snap, delay: delay || 0 });
    },
    damp: function (s, amt) { calls.push({ op: "damp", s: s, amt: amt }); },
    setFreq: function (s, hz) { calls.push({ op: "freq", s: s, hz: hz }); },
    squeak: function (s, v) { calls.push({ op: "squeak", s: s, v: v }); },
    setBow: function () {}, setContact: function () {}, setBright: function () {},
    energy: function () { return energy; },
    preset: function () { return { bendRange: 2, bright: 0.62 }; }
  };
  var ctx = {
    window: {}, console: console, Math: Math, JSON: JSON,
    performance: { now: function () { return clock; } },
    setTimeout: function (fn) { fn(); },
    localStorage: {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
      setItem: function (k, v) { store[k] = String(v); },
      removeItem: function (k) { delete store[k]; }
    },
    document: {
      getElementById: function () { return null; },
      createElement: function () { return { style: {} }; },
      body: { appendChild: function () {} }
    },
    getComputedStyle: function () { return {}; }
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  ctx.ARCO = { input: { state: state }, engine: engine };
  vm.runInContext(read("js/theory.js"), ctx);
  vm.runInContext(read("js/chords.js"), ctx);
  vm.runInContext(read("js/neck.js"), ctx);
  ctx.ARCO.chords.load();
  ctx.ARCO.neck.init();
  return { A: ctx.ARCO, S: state };
}
var clock = 1000;
var store = {};

var box = sandbox();
var N = box.A.neck, S = box.S;

function stops(s, f, shape) {
  return N.shapeFor(s, f, shape).stops.map(function (st) { return st.s + ":" + st.f; }).join(" ");
}
function frets(s, f) {
  /* As a chord chart reads it, low E first, x for a string not played. */
  var out = ["x", "x", "x", "x", "x", "x"];
  N.shapeFor(s, f, "chord").stops.forEach(function (st) { out[st.s] = String(st.f); });
  return out.join("");
}

check("a power chord on the low E is root, fifth, octave", stops(0, 3, "power") === "0:3 1:5 2:5", stops(0, 3, "power"));
check("and keeps the three strings above it quiet", N.shapeFor(0, 3, "power").mutes.join() === "3,4,5");
check("across the G-to-B major third the shape shifts a fret", stops(3, 5, "power") === "3:5 4:8 5:8", stops(3, 5, "power"));
check("an octave skips the string between and mutes it",
  stops(0, 5, "octave") === "0:5 2:7" && N.shapeFor(0, 5, "octave").mutes.indexOf(1) >= 0, stops(0, 5, "octave"));

S.key = 4; check("chord on the open low E in E is E major (022100)", frets(0, 0) === "022100", frets(0, 0));
S.key = 9; check("chord on the open A in A is A major (x02220)", frets(1, 0) === "x02220", frets(1, 0));
S.key = 2; check("chord on the open D in D is D major (xx0232)", frets(2, 0) === "xx0232", frets(2, 0));
S.key = 7; check("chord on the open low E in G is E minor, vi (022000)", frets(0, 0) === "022000", frets(0, 0));
S.key = 0; check("chord on the A string's 3rd fret in C is the barre C (x35553)", frets(1, 3) === "x35553", frets(1, 3));

S.tuning = "dropd";
check("drop D turns the power chord into one finger across three strings", stops(0, 0, "power") === "0:0 1:0 2:0", stops(0, 0, "power"));
S.tuning = "standard";

var ok_t = N.TUNING_ORDER.every(function (k) {
  var t = N.TUNINGS[k];
  return t && t.midi.length === 6 && t.midi[0] >= 36 && t.midi.every(function (m, i) { return i === 0 || m > t.midi[i - 1]; });
});
check("every tuning has six rising strings, none below C2", ok_t);

/* Touches, on a phone-sized screen. */
var g = N.layout(844, 390);
function at(s, f) { return { x: N.colMid(f), y: N.laneY(N.laneOf(s)) }; }
function ev(id) { return { pointerId: id }; }
function last(op, s) {
  for (var i = calls.length - 1; i >= 0; i--) if (calls[i].op === op && (s === undefined || calls[i].s === s)) return calls[i];
  return null;
}
function near(a, b) { return Math.abs(a - b) < 0.05; }
function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }

check("the body starts a fixed share across, the neck shows 7 frets", g.n === 7 && g.xb > g.W * 0.6 && g.xb < g.W * 0.8);

calls = [];
N.down(ev(1), at(0, 3));
var p1 = last("pluck", 0);
check("with tap on, pressing the low E's 3rd fret plays G2 at once", !!p1 && p1.snap === true && near(p1.hz, hz(43)),
  p1 ? p1.hz.toFixed(2) + " Hz" : "no pluck");

energy[0] = 0.05;
calls = [];
N.down(ev(2), at(0, 5));
var p2 = last("pluck", 0);
check("a higher fret on a ringing string is a hammer-on: new pitch, no snap, softer",
  !!p2 && p2.snap === false && near(p2.hz, hz(45)) && p2.amp < p1.amp, p2 ? JSON.stringify(p2) : "no pluck");

calls = [];
clock += 300;
N.up(ev(2), at(0, 5));
var p3 = last("pluck", 0);
check("lifting it again is a pull-off back to the 3rd fret", !!p3 && near(p3.hz, hz(43)) && !last("damp", 0),
  p3 ? p3.hz.toFixed(2) : "no pluck");

calls = [];
clock += 300;
N.up(ev(1), at(0, 3));
var d1 = last("damp", 0);
check("lifting the last finger stops the string", !!d1 && d1.amt >= 0.85);

calls = [];
energy[1] = 0.05;
N.down(ev(3), at(1, 0));             // tap the open A: rings, and is live
clock += 50;
var start = at(1, 5);
N.down(ev(4), start);
clock += 16; N.move(ev(4), { x: start.x, y: start.y - 30 }, clock);
clock += 16; N.move(ev(4), { x: start.x, y: start.y - 60 }, clock);
N.up(ev(4), { x: start.x, y: start.y - 60 });
var p4 = last("pluck", 1);
check("flicking off is a pull-off to what is still held, not a mute", !!p4 && near(p4.hz, hz(45)) && !last("damp", 1),
  p4 ? p4.hz.toFixed(2) : "none");
N.up(ev(3), at(1, 0));

/* A fast slide that ends in a lift is not a flick: it moves along the string. */
calls = [];
energy[2] = 0.05;
var sl = at(2, 3);
N.down(ev(13), sl);
clock += 16; N.move(ev(13), { x: sl.x + g.fw * 0.8, y: sl.y }, clock);
clock += 16; N.move(ev(13), { x: sl.x + g.fw * 1.6, y: sl.y }, clock);
N.up(ev(13), { x: sl.x + g.fw * 1.6, y: sl.y });
check("a slide that ends in a lift stops the string rather than ringing it open", !!last("damp", 2));

/* A finger travelling along a string squeaks, more for a faster slide; one
 * resting on it, however much it trembles, does not. Which strings are wound
 * is the worklet's business: the neck reports every slide. */
function slideSqueak(id, s, step) {
  var a = at(s, 2), top = 0;
  calls = [];
  N.down(ev(id), a);
  for (var k = 1; k <= 10; k++) { clock += 16; N.move(ev(id), { x: a.x + g.fw * step * k, y: a.y }, clock); }
  calls.forEach(function (c) { if (c.op === "squeak" && c.s === s) top = Math.max(top, c.v); });
  return { top: top, end: { x: a.x + g.fw * step * 10, y: a.y } };
}
var slow = slideSqueak(14, 1, 0.1);
N.up(ev(14), slow.end);
var fast = slideSqueak(15, 1, 0.4);
check("a slide along a string squeaks, more for a faster one", slow.top > 0 && fast.top > slow.top * 2,
  slow.top.toFixed(1) + " vs " + fast.top.toFixed(1) + " frets/s");
clock += 100;
calls = [];
for (var jk = 1; jk <= 12; jk++) { clock += 16; N.move(ev(15), { x: fast.end.x + (jk % 2 ? 3 : -3), y: fast.end.y + (jk % 3) }, clock); }
check("a finger resting on the string, trembling, makes no squeak",
  !calls.some(function (c) { return c.op === "squeak" && c.v > 0; }));
N.up(ev(15), fast.end);
var sq0 = last("squeak", 1);
check("and lifting it stops the squeak", !!sq0 && sq0.v === 0);

calls = [];
energy = [0, 0, 0, 0, 0, 0];
S.tap = false;
N.down(ev(5), at(2, 4));
check("with tap off, fretting a silent string makes no sound", !last("pluck"));
N.up(ev(5), at(2, 4));
S.tap = true;

calls = [];
var pickX = (g.xb + g.xm) / 2;
N.down(ev(6), { x: pickX, y: N.laneY(N.laneOf(5)) });
var p5 = last("pluck", 5);
check("tapping the body picks the string under the thumb", !!p5 && p5.pm === 0);
N.up(ev(6), { x: pickX, y: N.laneY(0) });

calls = [];
N.down(ev(7), { x: (g.xm + g.xe) / 2, y: N.laneY(N.laneOf(0)) });
var p6 = last("pluck", 0);
check("picking in the strip by the bridge is a palm mute", !!p6 && p6.pm === 1);
N.up(ev(7), { x: (g.xm + g.xe) / 2, y: N.laneY(0) });

/* A strum over a power chord on the A string: A, D and G sound, the low E
 * below the root does not, and neither do the B and e the shape mutes. */
S.shape = "power";
N.down(ev(8), at(1, 5));
S.shape = "note";
calls = [];
clock += 10;
N.down(ev(9), { x: pickX, y: g.top + 2 });
for (var yy = g.top + 2; yy <= g.bottom - 2; yy += 6) { clock += 4; N.move(ev(9), { x: pickX, y: yy }, clock); }
N.up(ev(9), { x: pickX, y: g.bottom - 2 });
var sounded = {};
calls.forEach(function (c) { if (c.op === "pluck") sounded[c.s] = true; });
check("a strum over a power chord sounds exactly its three strings",
  sounded[1] && sounded[2] && sounded[3] && !sounded[0] && !sounded[5], JSON.stringify(Object.keys(sounded)));
N.up(ev(8), at(1, 5));

/* Bends only go up, whichever way the finger pushes, and only as far as the
 * limit in Setup. A string's width past the dead zone is a whole step. */
function bendBy(id, s, f, dy) {
  var b = at(s, f);
  N.down(ev(id), b);
  clock += 16; N.move(ev(id), { x: b.x, y: b.y + dy }, clock);
  return { fg: N.fingers()[id], b: b };
}
calls = [];
var bt = bendBy(10, 3, 7, g.bendUnit + N.bendDead());
var fg = bt.fg;
check("pushing a string a string's width bends it a whole step up", !!fg && Math.abs(fg.bend - 2) < 0.01,
  fg ? fg.bend.toFixed(2) : "no finger");
var fq = last("freq", 3);
check("and the bend is sent from the move itself, not the next frame", !!fq && near(fq.hz, hz(62 + 2)),
  fq ? fq.hz.toFixed(2) : "no setFreq");
clock += 16; N.move(ev(10), { x: bt.b.x, y: bt.b.y - 20 }, clock);
check("and bringing it back past where it started relaxes, never bends down", fg.bend === 0);
N.up(ev(10), bt.b);

S.bendMax = 1;
bt = bendBy(14, 3, 7, g.bendUnit * 3);
check("with the limit at a half step, no push bends further", Math.abs(bt.fg.bend - 1) < 0.01, bt.fg.bend.toFixed(2));
N.up(ev(14), bt.b);
S.bendMax = 0;
calls = [];
bt = bendBy(15, 3, 7, g.bendUnit * 2);
check("with bends off, a finger wandering across its string stays in tune",
  bt.fg.bend === 0 && !calls.some(function (c) { return c.op === "freq" && c.s === 3 && !near(c.hz, hz(62)); }));
N.up(ev(15), bt.b);
S.bendMax = 2;

/* The rail is a map of the whole neck with a box over what is showing. */
var railY = (g.railT + g.railB) / 2;
function mapX(f) { return g.mapX0 + f * g.cw; }
var p0 = S.pos;
N.down(ev(11), { x: mapX(p0 + 2), y: railY });
N.move(ev(11), { x: mapX(p0 + 5), y: railY }, clock);
N.up(ev(11), { x: mapX(p0 + 5), y: railY });
check("dragging the box toward the body moves the window up the neck", S.pos === p0 + 3, "pos " + S.pos);
N.down(ev(11), { x: mapX(12.5), y: railY });
N.up(ev(11), { x: mapX(12.5), y: railY });
check("touching the map elsewhere centres the window there", Math.abs(S.pos + g.n / 2 - 12.5) <= 0.5, "pos " + S.pos);
N.down(ev(11), { x: mapX(22.5), y: railY });
N.up(ev(11), { x: mapX(22.5), y: railY });
check("and the window stops at the last fret", S.pos === N.MAX_FRET - g.n + 1, "pos " + S.pos);
N.shift(-99);
check("and never runs off the nut end either", S.pos === 1);

/* Left-handed: the same fret is at the mirrored place. */
S.lefty = true;
g = N.layout(844, 390);
calls = [];
var m = at(0, 3);
N.down(ev(12), { x: 844 - m.x, y: m.y });
var p7 = last("pluck", 0);
check("left-handed, the mirror of a fret is the same fret", !!p7 && near(p7.hz, hz(43)));
N.up(ev(12), { x: 844 - m.x, y: m.y });
S.lefty = false;

/* --------------------------------------------------------- hidden strings */

section("Behaviour: fewer strings");

S.shown = 63 & ~1 & ~32;                // the low E and the high e put away
g = N.layout(844, 390);
check("hiding two strings leaves four wider lanes", g.nl === 4 && Math.abs(g.laneH - (g.bottom - g.top) / 4) < 1e-9);
check("the lanes left are the four middle strings, in order", g.lanes.join() === "4,3,2,1", g.lanes.join());
calls = [];
N.down(ev(20), { x: pickX, y: g.top + 2 });
for (yy = g.top + 2; yy <= g.bottom - 2; yy += 5) { clock += 4; N.move(ev(20), { x: pickX, y: yy }, clock); }
N.up(ev(20), { x: pickX, y: g.bottom - 2 });
sounded = {};
calls.forEach(function (c) { if (c.op === "pluck") sounded[c.s] = true; });
check("a strum across them never sounds a hidden string",
  !sounded[0] && !sounded[5] && sounded[1] && sounded[4], JSON.stringify(Object.keys(sounded)));
check("a shape never reaches a hidden string",
  N.shapeFor(3, 5, "power").stops.every(function (st) { return st.s !== 5; }));
bt = bendBy(21, 3, 7, g.bendUnit + N.bendDead());
check("and a whole-step bend takes the same push as on six strings", Math.abs(bt.fg.bend - 2) < 0.01, bt.fg.bend.toFixed(2));
N.up(ev(21), bt.b);
S.shown = 63;
g = N.layout(844, 390);

/* ---------------------------------------------------------- the strum pad */

section("Behaviour: the strum pad");

var wide = g.xe - g.xb;
S.body = "strum";
g = N.layout(844, 390);
check("the strum body is narrower than the pick body, and the neck gets the room", g.strum && g.xe - g.xb < wide * 0.75 && g.fw > 0,
  (g.xe - g.xb).toFixed(0) + " vs " + wide.toFixed(0));

var padX = (g.xb + g.xm) / 2;
function swipe(id, y0, y1, ms) {
  calls = [];
  clock += 200;
  N.down(ev(id), { x: padX, y: y0 }, clock);
  var steps = 6;
  for (var k = 1; k <= steps; k++) { clock += ms / steps; N.move(ev(id), { x: padX, y: y0 + (y1 - y0) * k / steps }, clock); }
  N.up(ev(id), { x: padX, y: y1 }, clock);
  return calls.filter(function (c) { return c.op === "pluck"; });
}
var mid = (g.top + g.bottom) / 2;
/* Tab view: the high e is at the top, so a downstroke moves up the screen. */
var down = swipe(30, mid + 60, mid - 60, 30);
check("a fast stroke toward the high strings is a full downstroke, low E first",
  down.length === 6 && down.map(function (c) { return c.s; }).join("") === "012345", down.map(function (c) { return c.s; }).join(""));
check("and it is loud and tight", down.length && down[0].amp > 0.35 && down[5].delay <= 0.03,
  down.length ? down[0].amp.toFixed(2) + ", " + (down[5].delay * 1000).toFixed(0) + " ms" : "");
var upSoft = swipe(31, mid - 60, mid + 60, 900);
check("a slow stroke the other way is a soft upstroke that only catches the top strings",
  upSoft.map(function (c) { return c.s; }).join("") === "5432" && upSoft[0].amp < 0.15,
  upSoft.map(function (c) { return c.s + "@" + c.amp.toFixed(2); }).join(" "));
var upHard = swipe(32, mid - 60, mid + 60, 30);
check("a fast upstroke reaches every string, high e first",
  upHard.map(function (c) { return c.s; }).join("") === "543210", upHard.map(function (c) { return c.s; }).join(""));
check("a slow stroke spreads its strings further apart than a fast one",
  upSoft.length > 1 && upHard.length > 1 && upSoft[1].delay > upHard[1].delay * 2);
calls = [];
clock += 200;
N.down(ev(33), { x: padX, y: mid }, clock);
clock += 60;
N.up(ev(33), { x: padX, y: mid + 1 }, clock);
var ch = calls.filter(function (c) { return c.op === "pluck"; });
check("a tap that does not travel is a chuck: every string, all mute", ch.length === 6 && ch.every(function (c) { return c.pm > 1; }));
S.lowTop = true;
g = N.layout(844, 390);
down = swipe(34, mid - 60, mid + 60, 30);
check("with the low E on top, a downstroke moves down the screen, still low E first",
  down.map(function (c) { return c.s; }).join("") === "012345", down.map(function (c) { return c.s; }).join(""));
S.lowTop = false;
S.body = "pick";
g = N.layout(844, 390);

/* ---------------------------------------------------------- the chord pad */

section("Behaviour: the chord pad");

var C = box.A.chords;
var STD = N.TUNINGS.standard.midi;
var misnamed = C.builtins().filter(function (id) { var c = C.chord(id); return C.nameFor(c.frets, STD) !== c.name; });
check("every built-in chord is named what its frets spell", misnamed.length === 0, misnamed.join(", "));
check("a barre chord's chart is one finger across the barre", C.templateOf(C.chord("b:F").frets).n === 4);
check("three strings on one fret are three fingers, not a barre", C.templateOf(C.chord("b:A").frets).n === 3);

S.chordPad = true;
g = N.layout(844, 390);
check("the chord pad strums on the narrow body whatever the body setting", g.strum && S.body === "pick");

/* A hand on the pad, by where its fingers land: [fret, string] pairs. */
var pid = 100;
function press(pts, holdMs) {
  var ids = [];
  pts.forEach(function (p) {
    var id = ++pid;
    ids.push(id);
    clock += 12;
    N.down(ev(id), padAt(p[0], p[1]), clock);
  });
  clock += holdMs === undefined ? 120 : holdMs;
  N.tick(0.016);
  return ids;
}
function release(ids, after) {
  ids.forEach(function (id) { clock += 8; N.up(ev(id), null, clock); });
  clock += after === undefined ? 150 : after;
  N.tick(0.016);
}
/* The screen point of fret u (column middle) on string v, through the lanes. */
function padAt(u, v) {
  var x = u <= 0 ? (g.x0 + g.xn) / 2 + u * (g.xn - g.x0) : g.xn + (u - S.pos + 0.5) * g.fw;
  var y = g.top + (N.laneOf(Math.round(v)) + 0.5 + (Math.round(v) - v) * (S.lowTop ? -1 : 1)) * g.laneH;
  return { x: x, y: y };
}
function strumNow(lead) {
  var from = calls.length;
  clock += lead === undefined ? 200 : lead;
  var x = (g.xb + g.xm) / 2;
  N.down(ev(90), { x: x, y: mid + 60 }, clock);
  for (var k = 1; k <= 6; k++) { clock += 5; N.move(ev(90), { x: x, y: mid + 60 - 20 * k }, clock); }
  N.up(ev(90), { x: x, y: mid - 60 }, clock);
  return calls.slice(from);
}

/* The stand-in engine says whether the strings are still sounding, as the
 * real one does from the worklet. */
function ring(on) { energy = [0, 0, 0, 0, 0, 0].map(function () { return on ? 0.05 : 0; }); }
function plucksOf(list) {
  var out = {};
  list.forEach(function (c) { if (c.op === "pluck") out[c.s] = c; });
  return out;
}
function plays(list, name) {
  var f = C.chord("b:" + name).frets, p = plucksOf(list);
  return f.every(function (fr, s) { return fr < 0 ? !p[s] : !!p[s] && near(p[s].hz, hz(STD[s] + fr)); });
}
var G_HAND = [[3, 0], [2, 1], [3, 5]], C_HAND = [[3, 1], [2, 2], [1, 4]];

calls = [];
var G = press(G_HAND);
check("touching the pad plays nothing by itself, tap or no tap", !calls.some(function (c) { return c.op === "pluck"; }));
check("a G shape on the pad is recognised as G", !!C.current() && C.current().name === "G", C.current() ? C.current().name : "none");
var st = strumNow();
check("and the body strums it on all six strings, at the chord's frets", plays(st, "G"), JSON.stringify(plucksOf(st)));
ring(true);

/* The hand leaving the pad is the fretting hand leaving the strings. */
var mark = calls.length;
release(G, 0);
var soft = calls.slice(mark).filter(function (c) { return c.op === "damp"; });
check("lifting the hand lets the chord go, and its strings start to fade at once",
  !C.holding() && N.lifting() && soft.length === 6 && soft.every(function (c) { return c.amt > 0 && c.amt < 0.9; }),
  JSON.stringify(soft));
clock += 140; N.tick(0.016);
var hard = calls.slice(mark).filter(function (c) { return c.op === "damp" && c.amt >= 0.9; });
check("and stop when it does not come straight back", hard.length === 6 && !N.lifting(), hard.length + " stopped");
check("the chord it let go of stays on the pad, to be seen", !!C.current() && C.current().name === "G");
ring(false);
st = strumNow();
var scr = st.filter(function (c) { return c.op === "pluck"; });
check("a stroke with no chord held is a dead scratch across the strings",
  scr.length === 6 && scr.every(function (c) { return c.pm > 1; }), scr.map(function (c) { return c.pm; }).join());

/* A change of chord through a lift: G rings, the hand leaves and lands a C
 * inside the grace. Two fingers of a C are an Em for a moment on the way. */
G = press(G_HAND);
strumNow();
ring(true);
release(G, 0);
clock += 30;
mark = calls.length;
var Cc = press(C_HAND, 20);
check("a C shape is recognised as C", !!C.current() && C.current().name === "C", C.current() ? C.current().name : "none");
var landing = calls.slice(mark);
check("while the fingers are still landing, the strings hear none of the chords they pass through",
  !landing.some(function (c) { return c.op === "pluck" || c.op === "freq"; }),
  JSON.stringify(landing.filter(function (c) { return c.op !== "damp"; })));
check("and they stop fading the moment the hand is back on a chord",
  landing.some(function (c) { return c.op === "damp" && c.amt === 0; }) && !N.lifting());
clock += 70; N.tick(0.016);
var change = calls.slice(mark);
var leg = {};
change.forEach(function (c) { if (c.op === "pluck" && !c.snap) leg[c.s] = c.hz; });
var cF = C.chord("b:C").frets;
check("then the strings that change move to C's notes, hammered on rather than picked",
  [1, 2, 4, 5].every(function (s) { return leg[s] && near(leg[s], hz(STD[s] + cF[s])); }) && !(3 in leg) && !(0 in leg),
  JSON.stringify(leg));
check("the low E, which C marks x, is stopped, and nothing else is",
  change.some(function (c) { return c.op === "damp" && c.s === 0 && c.amt >= 0.9; }) &&
  !change.some(function (c) { return c.op === "damp" && c.s > 0 && c.amt >= 0.9; }));
st = strumNow();
var cPl = st.filter(function (c) { return c.op === "pluck"; }).map(function (c) { return c.s; });
check("a string the chord marks x is never strummed", cPl.indexOf(0) < 0 && cPl.length === 5, cPl.join());

/* A stroke that lands as the hand changes plays the chord it changed to —
 * with nothing hammered on first, under the strum. */
ring(true);
release(Cc, 0);
clock += 20;
G = press(G_HAND, 0);
st = strumNow(8);
check("a stroke the moment the hand changes plays the new chord", plays(st, "G"), JSON.stringify(plucksOf(st)));
check("and nothing is hammered on underneath it", !st.some(function (c) { return c.op === "pluck" && !c.snap; }));

/* Setup's other way: the chord stays after the hand lifts. */
S.liftMute = false;
mark = calls.length;
release(G);
check("with Keep the chord, lifting the hand leaves the strings ringing",
  !calls.slice(mark).some(function (c) { return c.op === "damp"; }));
st = strumNow();
check("and a stroke with no hand on the pad plays the chord", plays(st, "G"), JSON.stringify(plucksOf(st)));
S.liftMute = true;
ring(false);

var was = C.current().name;
var stray = press([[7.2, 3]]);
check("a touch that is nobody's chord changes nothing", C.current().name === was && C.status().unknown);
release(stray);

/* Learning: this hand makes its Em half a fret short and a string low. The
 * chart would call that something else; after a few recorded presses it is
 * Em. */
var myEm = [[1.55, 0.7], [1.6, 1.75]];
var before = press(myEm);
var guess = C.current() ? C.current().name : "none";
release(before);
C.startRecording("b:Em");
for (var r = 0; r < 4; r++) {
  var jit = (r % 2 ? 0.06 : -0.05);
  release(press(myEm.map(function (p) { return [p[0] + jit, p[1] - jit]; }), 160));
}
C.stopRecording();
check("every press is kept while recording", C.sampleCount("b:Em") === 4, String(C.sampleCount("b:Em")));
var savedRaw = store["arco.chordSamples.v1"];
check("and kept on the phone", !!savedRaw && JSON.parse(savedRaw)["b:Em"].length === 4);
C.choose("b:C");
var after = press(myEm);
check("after recording, this hand's own Em is recognised as Em", C.current().name === "Em",
  "before: " + guess + ", after: " + C.current().name);
release(after);
C.clearSamples("b:Em");

C.choose("b:G");
check("the keyboard can choose a chord of the set straight away", C.current().name === "G");

section("Behaviour: chords that look alike");

/* A set with the pairs a hand can barely tell apart. */
var setBefore = C.activeSet().id;
C.createSet("look-alikes");
var laSet = C.activeSet().id;
["b:D", "b:Dsus4", "b:Dsus2", "b:C", "b:Cadd9", "b:G", "b:Em"].forEach(function (id) { C.addToSet(laSet, id); });
check("the list knows which chords look alike: D and Dsus4, C and Cadd9",
  C.lookalikes("b:D").indexOf("b:Dsus4") >= 0 && C.lookalikes("b:Cadd9").indexOf("b:C") >= 0,
  C.lookalikes("b:D").join() + " / " + C.lookalikes("b:Cadd9").join());
var laWrong = [];
["b:D", "b:Dsus4", "b:Dsus2", "b:C", "b:Cadd9", "b:G"].forEach(function (id) {
  var tp = C.templateOf(C.chord(id).frets).pts;
  [[0, 0], [0.15, 0], [-0.15, 0], [0, 0.15], [0, -0.15], [0.12, -0.12]].forEach(function (off) {
    var r = C.classify(tp.map(function (x, i) { return x + (i % 2 ? off[1] : off[0]); }), true);
    if (r.id !== id) laWrong.push(C.chord(id).name + " " + off.join("/") + " -> " + (r.id ? C.chord(r.id).name : "none"));
  });
});
check("each of them is recognised as itself, from a clean hand and from hands a little off", laWrong.length === 0, laWrong.join(", "));
/* D and Dsus4 differ by one finger, on the high e, a fret apart. The fingers
 * they share are sloppy here; the one they differ by decides. */
function dHand(eFret) {
  return [2.2, 3.2, 3.2, 3.8, eFret, 5];
}
var dLow = C.classify(dHand(2.3), true), dHigh = C.classify(dHand(2.75), true);
check("the finger they differ by decides between them, whatever the others do",
  dLow.id === "b:D" && dHigh.id === "b:Dsus4", (dLow.id || "none") + " / " + (dHigh.id || "none"));
C.setActive(setBefore);
C.deleteSet(laSet);
S.chordPad = false;
N.reset();
g = N.layout(844, 390);

section("Behaviour: sharing chords");

/* What one phone exports, another imports: the chords, the sets and the
 * presses, and nothing twice. A second phone is a second sandbox with its
 * own storage. */
var myChord = C.createChord("Mine", [-1, 0, 2, 2, 1, 0]);
C.createSet("Gig");
var gig = C.activeSet().id;
C.addToSet(gig, myChord);
C.addToSet(gig, "b:Em");
/* Straight to the recogniser: the pad is off by now. */
function record(pts, ms) {
  pts.forEach(function (q, i) { clock += 12; C.touchDown(500 + i, q[0], q[1], clock); });
  clock += ms; C.tick(clock);
  pts.forEach(function (q, i) { clock += 8; C.touchUp(500 + i, clock); });
}
C.startRecording(myChord);
record([[2, 2], [2, 3], [1, 4]], 160);
record([[2.1, 2], [2, 3.1], [1.1, 4]], 160);
C.stopRecording();
var file = JSON.parse(JSON.stringify(C.exportData()));
check("an export carries the chords, the sets and the presses",
  file.format === C.FORMAT && file.chords.length >= 1 && file.sets.some(function (x) { return x.name === "Gig"; }) &&
  (file.samples[myChord] || []).length === 2);
var myStore = store;
store = {};
var phone2 = sandbox().A.chords;
var got = phone2.importData(JSON.parse(JSON.stringify(file)));
var theirs = phone2.all().filter(function (c) { return c.name === "Mine"; })[0];
var theirSet = phone2.sets().filter(function (x) { return x.name === "Gig"; })[0];
check("another phone takes all of it in", got.ok && !!theirs && !!theirSet && theirSet.chords.indexOf(theirs.id) >= 0 &&
  phone2.sampleCount(theirs.id) === 2, JSON.stringify(got));
var again = phone2.importData(JSON.parse(JSON.stringify(file)));
check("and importing the same file twice adds nothing", again.ok && again.chords === 0 && again.sets === 0 && again.presses === 0 &&
  phone2.sampleCount(theirs.id) === 2, JSON.stringify(again));
var bad = [
  null, "chords", { format: "something-else", version: 1 },
  { format: C.FORMAT, version: 99 }
].map(function (x) { return phone2.importData(x).ok; });
var hostile = JSON.parse(JSON.stringify(file));
hostile.samples[myChord] = [{ at: 1, f: [[0, 50, 1e9, 3]] }, { at: 2, f: "x" }, { at: 3, f: [[0, 50, 2, "<b>"]] }];
hostile.chords.push({ id: "c-x", name: "Bad", frets: [9, 9, 9, 99, 9, 9] });
var h = phone2.importData(hostile);
check("a file that is not one is refused, and anything malformed in one is dropped",
  bad.every(function (ok) { return !ok; }) && h.ok && h.presses === 0 && !phone2.all().some(function (c) { return c.name === "Bad"; }),
  bad.join() + " / " + JSON.stringify(h));
store = myStore;
C.clearSamples(myChord);
C.setActive(setBefore);
C.deleteSet(gig);
C.deleteChord(myChord);

/* ------------------------------------------------------------- the sound */

/* The real engine wired to the real worklet in one process: engine.js talks to
 * a stand-in AudioWorkletNode whose port hands every message, cloned as a
 * browser would clone it, straight to the processor. What is checked here is
 * the wire as well as the DSP. The worklet's noise is seeded, so every run
 * renders the same samples. */
var SR = 48000;
var W = { sampleRate: SR, console: console };
W.AudioWorkletProcessor = function () { this.port = { postMessage: function () {} }; };
W.registerProcessor = function (name, cls) { W.Proc = cls; };
vm.createContext(W);
vm.runInContext("(function (g) { var s = 1; Math.random = function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };" +
  " g.seed = function (n) { s = n >>> 0; }; })(this);", W);
vm.runInContext(read("js/dsp-worklet.js"), W);
function clone(m) { return m === undefined ? m : JSON.parse(JSON.stringify(m)); }

function rig(toneId, board, lite) {
  var w = { console: console };
  var node = null;
  w.window = w;
  w.AudioContext = function () {
    this.sampleRate = SR; this.state = "running"; this.destination = {};
    this.baseLatency = 128 / SR; this.outputLatency = 0.01;
    this.audioWorklet = { addModule: function () { return Promise.resolve(); } };
    this.resume = function () { return Promise.resolve(); };
  };
  w.AudioWorkletNode = function (ctx, name, opts) {
    var proc = new W.Proc(clone(opts));
    node = proc;
    this.port = { postMessage: function (m) { proc.port.onmessage({ data: clone(m) }); } };
    this.connect = function () {};
  };
  vm.createContext(w);
  w.ARCO = {};
  vm.runInContext(read("js/engine.js"), w);
  var E = w.ARCO.engine;
  W.seed(7);
  E.setTone(toneId);
  E.setPedals(board || {});
  E.setLite(!!lite);
  return E.init().then(function () {
    E.setContact(0.5);
    E.setBright(E.preset().bright);
    return { E: E, proc: node };
  });
}
function tick() { return new Promise(function (res) { setImmediate(res); }); }
function render(proc, seconds) {
  var n = Math.ceil(seconds * SR / 128), L = new Float32Array(n * 128), R = new Float32Array(n * 128);
  var l = new Float32Array(128), r = new Float32Array(128);
  for (var b = 0; b < n; b++) {
    l.fill(0); r.fill(0);
    proc.process([], [[l, r]], {});
    L.set(l, b * 128); R.set(r, b * 128);
  }
  return { L: L, R: R };
}
function stats(o, a, b) {
  a = a || 0; b = b || o.L.length;
  var s = 0, pk = 0, bad = 0;
  for (var i = a; i < b; i++) {
    var l = o.L[i], r = o.R[i];
    if (!isFinite(l) || !isFinite(r)) { bad++; continue; }
    s += (l * l + r * r) / 2;
    pk = Math.max(pk, Math.abs(l), Math.abs(r));
  }
  return { rms: Math.sqrt(s / (b - a)), peak: pk, bad: bad };
}
function db(v) { return 20 * Math.log10(Math.max(v, 1e-12)); }
/* Autocorrelation around the expected period, over the settled part. */
function pitch(o, f0) {
  var x = new Float32Array(o.L.length);
  for (var i = 0; i < x.length; i++) x[i] = o.L[i] + o.R[i];
  var a = Math.floor(x.length * 0.3), lo = Math.floor(SR / (f0 * 1.2)), hi = Math.ceil(SR / (f0 * 0.83));
  var r = [], best = -Infinity, bl = lo;
  for (var lag = lo - 1; lag <= hi + 1; lag++) {
    var s = 0;
    for (i = a; i < x.length - lag; i++) s += x[i] * x[i + lag];
    r[lag] = s;
    if (lag >= lo && lag <= hi && s > best) { best = s; bl = lag; }
  }
  var y0 = r[bl - 1], y1 = r[bl], y2 = r[bl + 1];
  return SR / (bl + 0.5 * (y0 - y2) / (y0 - 2 * y1 + y2));
}
function cents(f, f0) { return 1200 * Math.log2(f / f0); }
function firstSound(o) { for (var i = 0; i < o.L.length; i++) if (o.L[i] !== 0 || o.R[i] !== 0) return i; return -1; }
var OPEN = [40, 45, 50, 55, 59, 64];
function strum(E, amp) { OPEN.forEach(function (m, s) { E.pluck(s, amp, 0.5, 0, hz(m), true, s * 0.018); }); }

function soundChecks() {
  section("Behaviour: the sound");
  var E0 = null;
  var TONES = null;
  return rig("acoustic").then(function (x) { E0 = x.E; TONES = E0.TONE_ORDER; })
  .then(function () {
    /* In tune: an open A and the high e's 15th fret, on every tone that plucks. */
    var worst = { c: 0, what: "" };
    var chain = Promise.resolve();
    TONES.forEach(function (t) {
      [45, 79].forEach(function (m) {
        chain = chain.then(function () { return rig(t); }).then(function (x) {
          x.E.pluck(1, 0.3, 0.5, 0, hz(m), true, 0);
          return tick().then(function () {
            var c = cents(pitch(render(x.proc, 0.45), hz(m)), hz(m));
            if (Math.abs(c) > Math.abs(worst.c)) worst = { c: c, what: t + " midi " + m };
          });
        });
      });
    });
    return chain.then(function () {
      check("every tone plays in tune, within 5 cents", Math.abs(worst.c) < 5, worst.what + ": " + worst.c.toFixed(2) + " c");
    });
  }).then(function () {
    /* Level: a strum is about as loud on every tone, so switching never jumps. */
    var lv = {}, chain = Promise.resolve();
    TONES.forEach(function (t) {
      chain = chain.then(function () { return rig(t); }).then(function (x) {
        strum(x.E, 0.26);
        return tick().then(function () { lv[t] = db(stats(render(x.proc, 0.6)).rms); });
      });
    });
    return chain.then(function () {
      var off = TONES.filter(function (t) { return Math.abs(lv[t] - lv.acoustic) > 2.5; });
      check("every tone's strum is within 2.5 dB of the acoustic's", off.length === 0,
        TONES.map(function (t) { return t + " " + (lv[t] - lv.acoustic).toFixed(1); }).join(", "));
    });
  }).then(function () {
    /* Every pedal flat out, on a clean tone and the hottest one. */
    var bad = [], chain = Promise.resolve();
    ["acoustic", "metal"].forEach(function (t) {
      E0.PEDAL_ORDER.forEach(function (p) {
        chain = chain.then(function () { var b = {}; b[p] = { on: true, amt: 1 }; return rig(t, b); }).then(function (x) {
          OPEN.forEach(function (m, s) { x.E.pluck(s, 0.45, 0.9, 0, hz(m), true, 0); });
          return tick().then(function () {
            var st = stats(render(x.proc, 1.0));
            if (st.bad || st.peak > 1 || st.rms < 1e-4) bad.push(t + "+" + p + " (peak " + st.peak.toFixed(2) + ", bad " + st.bad + ")");
          });
        });
      });
    });
    return chain.then(function () {
      check("every pedal at full stays finite, audible and under full scale", bad.length === 0, bad.join(", "));
    });
  }).then(function () {
    /* Low latency bypasses the pedals: the same notes come out sample for
     * sample as the bare tone. */
    var fx = { chorus: { on: true, amt: 0.7 }, delay: { on: true, amt: 0.6 }, reverb: { on: true, amt: 0.8 } };
    var outs = [];
    return rig("clean", fx, true).then(function (x) {
      strum(x.E, 0.3);
      return tick().then(function () { outs.push(render(x.proc, 0.5)); });
    }).then(function () { return rig("clean", {}, false); }).then(function (x) {
      strum(x.E, 0.3);
      return tick().then(function () { outs.push(render(x.proc, 0.5)); });
    }).then(function () {
      var d = 0;
      for (var i = 0; i < outs[0].L.length; i++) d = Math.max(d, Math.abs(outs[0].L[i] - outs[1].L[i]), Math.abs(outs[0].R[i] - outs[1].R[i]));
      check("low latency is the bare tone, pedals bypassed", d < 1e-6, "max difference " + d.toExponential(2));
    });
  }).then(function () {
    /* A strum's later strings land at exact samples, not when a timer fires.
     * Each rig idles first, so the pick position has finished gliding to
     * where it was put and both notes start from the same place. */
    var at = [];
    return rig("acoustic").then(function (x) {
      render(x.proc, 0.2);
      x.E.pluck(2, 0.3, 0.5, 0, hz(50), true, 0);
      return tick().then(function () { at.push(firstSound(render(x.proc, 0.05))); });
    }).then(function () { return rig("acoustic"); }).then(function (x) {
      render(x.proc, 0.2);
      x.E.pluck(2, 0.3, 0.5, 0, hz(50), true, 0.01);
      return tick().then(function () { at.push(firstSound(render(x.proc, 0.05))); });
    }).then(function () {
      check("a pluck asked for 10 ms later sounds exactly 480 samples later", at[0] >= 0 && at[1] - at[0] === 480, at.join(" -> "));
    });
  }).then(function () {
    return rig("acoustic").then(function (x) {
      x.E.pluck(3, 0.3, 0.5, 0, hz(55), true, 0.015);
      x.E.damp(3, 0.9);
      return tick().then(function () {
        check("a hand on the string cancels a strum note that has not landed yet", stats(render(x.proc, 0.1)).peak === 0);
      });
    });
  }).then(function () {
    /* A pick landing on a ringing string stops what was there before it
     * starts the new note: the eighth of eight quick picks is no louder than
     * one on its own. Each is sent as a hand would, after the last has
     * sounded — a string keeps one note waiting, not eight. */
    var one = 0, eighth = 0;
    return rig("acoustic").then(function (x) {
      x.E.pluck(2, 0.3, 0.5, 0, hz(50), true, 0);
      return tick().then(function () { one = stats(render(x.proc, 0.1)).rms; });
    }).then(function () { return rig("acoustic"); }).then(function (x) {
      var chain = Promise.resolve();
      for (var k = 0; k < 8; k++) {
        chain = chain.then(function () { x.E.pluck(2, 0.3, 0.5, 0, hz(50), true, 0); return tick(); })
          .then(function () { eighth = stats(render(x.proc, 0.1)).rms; render(x.proc, 0.05); });
      }
      return chain;
    }).then(function () {
      check("picking a ringing string again is no louder than picking it once", eighth < one * 1.25,
        "one " + db(one).toFixed(1) + " dB, the eighth " + db(eighth).toFixed(1) + " dB");
    });
  }).then(function () {
    /* A finger sliding along a wound string: a small sound under the notes,
     * gone as soon as the slide stops. A plain string does not squeak. */
    var during = null, after = null, plain = null, note = 0;
    function slide(x, s, n) {
      var chain = Promise.resolve(), out = [];
      for (var k = 0; k < n; k++) {
        chain = chain.then(function () { x.E.squeak(s, 18); return tick(); }).then(function () { out.push(render(x.proc, 0.01)); });
      }
      return chain.then(function () { return out; });
    }
    function peakOf(list) { return list.reduce(function (m, o) { return Math.max(m, stats(o).peak); }, 0); }
    return rig("acoustic").then(function (x) {
      x.E.pluck(0, 0.3, 0.5, 0, hz(40), true, 0);
      return tick().then(function () { note = stats(render(x.proc, 0.3)).peak; });
    }).then(function () { return rig("acoustic"); }).then(function (x) {
      return slide(x, 0, 30).then(function (list) {
        during = peakOf(list);
        x.E.squeak(0, 0);
        return tick();
      }).then(function () {
        /* The body's lowest resonances ring on briefly, as a guitar's do. */
        render(x.proc, 0.25);
        after = stats(render(x.proc, 0.1)).peak;
      });
    }).then(function () { return rig("acoustic"); }).then(function (x) {
      return slide(x, 5, 20).then(function (list) { plain = peakOf(list); });
    }).then(function () {
      check("a slide's squeak is heard, well under the note", during > 1e-4 && db(during) < db(note) - 12,
        "squeak " + db(during).toFixed(1) + " dB, note " + db(note).toFixed(1) + " dB");
      check("it stops when the slide does, and a plain string never squeaks", db(after) < db(during) - 40 && plain === 0,
        "250 ms on " + (db(after) - db(during)).toFixed(1) + " dB, plain " + plain);
    });
  }).then(function () {
    /* Silence costs nothing: a muted note through delay and reverb dies away,
     * and then the strings sleep and everything after them is skipped. */
    return rig("slasher", { delay: { on: true, amt: 0.5 }, reverb: { on: true, amt: 0.5 } }).then(function (x) {
      x.E.pluck(0, 0.3, 0.5, 1, hz(40), true, 0);
      return tick().then(function () {
        var o = render(x.proc, 5);
        var tail = stats(o, Math.floor(SR * 4), o.L.length);
        var asleep = x.proc.voices.every(function (v) { return v.asleep; });
        check("silence is silent, and idle: strings asleep, the chain skipped", tail.peak === 0 && x.proc.chainIdle && asleep,
          "tail peak " + tail.peak + ", chainIdle " + x.proc.chainIdle + ", asleep " + asleep);
      });
    });
  });
}

/* ------------------------------------------------------------------ tally */

function tally() {
  process.stdout.write("\n" + (checks - failures.length) + " / " + checks + " checks passed\n");
  if (failures.length) {
    process.stdout.write("\nFailures:\n  " + failures.join("\n  ") + "\n");
    process.exit(1);
  }
}

soundChecks().then(tally, function (err) {
  fail("the sound checks ran to the end", err && err.stack ? err.stack.split("\n").slice(0, 3).join(" | ") : String(err));
  tally();
});
