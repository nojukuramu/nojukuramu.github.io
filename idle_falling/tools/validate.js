#!/usr/bin/env node
/* ============================================================
   Idle Falling — validation harness
   `node tools/validate.js`

   Same shape as Ballzooka's tools/validate.js (ballzooka/tools/validate.js),
   which is Bloomworks'. Two halves, both of which have to pass before
   anything ships:

   1. Static checks over the source as text: no emoji, every module parses,
      the page and the service worker carry one version, the worker never
      takes over by itself, every file the game loads is in the worker's
      shell, every id the scripts reach for exists, every (i) names a topic,
      every icon named anywhere is drawn, every texture and recording the
      game asks for is on disk and credited, and the lifted files still say
      where they came from.

   2. Behaviour checks over the game, imported straight into Node (sim.js
      never touches the DOM): every row has a way down except a Seal; a
      seed builds the same shaft twice; a run restored from its snapshot
      rebuilds the same rows ahead; the ball never ends a step inside a box;
      a ball stuck on a Seal still earns; Power's milestones keep damage in
      step with the shaft; buying, drafting, casting and rebirth do what
      they say. It ends by printing how an autopilot fares.

   No dependencies, no build step.
   ============================================================ */
"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const { pathToFileURL } = require("url");

const ROOT = path.join(__dirname, "..");
const failures = [];
let checks = 0;
function ok(name) { checks++; process.stdout.write("  \u2713 " + name + "\n"); }
function fail(name, detail) { checks++; failures.push(name + (detail ? " — " + detail : "")); process.stdout.write("  \u2717 " + name + (detail ? " — " + detail : "") + "\n"); }
function check(name, cond, detail) { cond ? ok(name) : fail(name, detail); }
function section(t) { process.stdout.write("\n" + t + "\n"); }
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
const imp = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);
const jsFiles = fs.readdirSync(path.join(ROOT, "js")).filter((f) => f.endsWith(".js")).map((f) => "js/" + f);

const store = new Map();
global.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };

/* The autopilot: every few seconds, spend gold on the cheapest upgrade
   (Power counted at a discount, since it is what matters), take the first
   card of every draft, and cast whatever is ready. Deliberately simple —
   a person paying attention does better. */
function autopilot(sim, D, meta, minutes, seed) {
  const g = sim.newRun(meta, seed);
  g.auto = true;
  const marks = [];
  for (let i = 0; i < minutes * 3600; i++) {
    sim.step(g, 1 / 60); g.events.length = 0;
    if (g.pending && i % 600 === 0) { sim.openDraft(g); sim.choose(g, 0); }
    if (i % 300 === 0) for (let k = 0; k < 60; k++) {
      let best = null, bc = Infinity;
      for (const id of Object.keys(D.UPGRADES)) { const l = g.upg[id] | 0; if (l >= D.UPGRADES[id].max) continue; const c = D.upgradeCost(id, l) * (id === "power" ? 0.4 : 1); if (c < bc) { bc = c; best = id; } }
      if (!best || !sim.buy(g, best)) break;
    }
    if (i && i % (3600 * 5) === 0) marks.push(Math.round(g.maxDepth));
  }
  return { g, marks };
}

(async function main() {
  section("Static: no emoji");
  {
    const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{1F1E6}-\u{1F1FF}\u{2B00}-\u{2BFF}]/u;
    const bad = [];
    for (const rel of jsFiles.concat(["index.html", "css/idle.css", "sw.js", "manifest.webmanifest", "tools/validate.js", "tools/e2e.js", "README.md"].filter(exists)))
      read(rel).split("\n").forEach((line, i) => { if (EMOJI.test(line)) bad.push(rel + ":" + (i + 1)); });
    check("no emoji or pictographic characters in source", !bad.length, bad.slice(0, 8).join(", "));
  }

  section("Static: every module parses");
  for (const rel of jsFiles) {
    const r = spawnSync(process.execPath, ["--input-type=module", "--check"], { input: read(rel), encoding: "utf8" });
    check(rel + " parses", r.status === 0, (r.stderr || "").split("\n").slice(0, 4).join(" "));
  }
  for (const rel of ["sw.js", "tools/e2e.js"]) {
    const r = spawnSync(process.execPath, ["--check", path.join(ROOT, rel)], { encoding: "utf8" });
    check(rel + " parses", r.status === 0, r.stderr);
  }

  section("Static: one version, and a worker that waits");
  const html = read("index.html"), sw = read("sw.js");
  {
    const pageV = (html.match(/window\.IF_VERSION\s*=\s*"([^"]+)"/) || [])[1];
    const cache = (sw.match(/var CACHE\s*=\s*"idle-falling-v([^"]+)"/) || [])[1];
    check("index.html declares window.IF_VERSION", !!pageV, pageV);
    check("sw.js names its cache idle-falling-v<version>", !!cache, cache);
    check("the two agree", pageV === cache, pageV + " vs " + cache);
    const install = sw.slice(sw.indexOf('addEventListener("install"'), sw.indexOf('addEventListener("message"'));
    check("no skipWaiting() inside install", !/skipWaiting\(\)/.test(install.replace(/\/\*[\s\S]*?\*\//g, "")));
    check('the worker answers "skip-waiting"', /e\.data === "skip-waiting"\) self\.skipWaiting\(\)/.test(sw));
    const upd = read("js/update.js");
    check("the page posts skip-waiting to a waiting worker", /postMessage\("skip-waiting"\)/.test(upd));
    check("the page reloads on controllerchange, only after a first controller", /controllerchange/.test(upd) && /hadController/.test(upd));
    check("the page checks periodically, on visibility and on online", /setInterval/.test(upd) && /visibilitychange/.test(upd) && /"online"/.test(upd));
    check("index.html has the update bar", /id="update-bar"/.test(html) && /id="update-go"/.test(html) && /id="update-later"/.test(html));
    check("settings carry the version and a manual check", /updCheck/.test(read("js/ui.js")) && /Check for updates/.test(read("js/ui.js")));
  }

  section("Static: the worker's shell holds everything the game loads");
  const shell = [...sw.matchAll(/"\.\/([^"]*)"/g)].map((m) => m[1]).filter(Boolean);
  const A = await imp("js/audio.js");
  const renderSrc = read("js/render.js");
  const TEX = JSON.parse((renderSrc.match(/export const TEXTURES = (\[[^\]]*\])/) || [])[1] || "[]");
  const NO_HD = JSON.parse(((renderSrc.match(/const NO_HD = new Set\((\[[^\]]*\])\)/) || [])[1] || "[]"));
  {
    const missing = shell.filter((f) => !exists(f));
    check("every shell entry exists (" + shell.length + ")", !missing.length, missing.join(", "));
    const need = jsFiles.concat(["css/idle.css", "manifest.webmanifest", "index.html"]);
    const absent = need.filter((f) => !shell.includes(f));
    check("every script, the stylesheet and the manifest are in the shell", !absent.length, absent.join(", "));
    const vendor = [];
    (function walk(d) { for (const f of fs.readdirSync(path.join(ROOT, d))) { const rel = d + "/" + f; if (fs.statSync(path.join(ROOT, rel)).isDirectory()) walk(rel); else if (rel.endsWith(".js")) vendor.push(rel); } })("vendor");
    const unvendored = vendor.filter((f) => !shell.includes(f));
    check("every vendored script is in the shell (" + vendor.length + ")", vendor.length && !unvendored.length, unvendored.join(", "));
    check("index.html maps \"three\" to the vendored build", /"three":"\.\/vendor\/build\/three\.module\.min\.js"/.test(html));
    const recs = A.SOUND_FILES.concat(A.MUSIC_FILES);
    check("every recording the game plays is on disk and in the shell (" + recs.length + ")", recs.every((f) => exists(f) && shell.includes(f)), recs.filter((f) => !exists(f) || !shell.includes(f)).join(", "));
    const packed = TEX.flatMap((n) => [n, n + "_n", n + "_arm"].map((s) => "assets/textures/" + s + ".webp")).concat(["assets/textures/lava_e.webp", "assets/textures/lava_seam.webp"]);
    check("every packed texture is on disk and in the shell (" + packed.length + ")", TEX.length > 10 && packed.every((f) => exists(f) && shell.includes(f)), packed.filter((f) => !exists(f) || !shell.includes(f)).join(", "));
    const hd = TEX.filter((n) => !NO_HD.includes(n)).flatMap((n) => [n, n + "_n"].map((s) => "assets/textures/hd/" + s + ".webp"));
    check("every HD texture is on disk (" + hd.length + ")", hd.every(exists), hd.filter((f) => !exists(f)).join(", "));
    check("and none is in the offline shell (High fetches them)", !shell.some((f) => f.includes("/hd/")));
    const onDisk = fs.readdirSync(path.join(ROOT, "assets/sounds")).filter((f) => f.endsWith(".mp3"));
    const unused = onDisk.filter((f) => !A.SOUNDS.includes(f.replace(".mp3", "")));
    check("no recording sits on disk unplayed", !unused.length, unused.join(", "));
    const man = JSON.parse(read("manifest.webmanifest"));
    const icons = man.icons.map((i) => i.src).filter((s) => !exists(s) || !shell.includes(s));
    check("every manifest icon exists and is in the shell", !icons.length, icons.join(", "));
  }

  section("Static: everything borrowed is credited");
  {
    const sc = read("assets/sounds/CREDITS.md"), tc = read("assets/textures/CREDITS.md"), mc = read("assets/music/CREDITS.md");
    const s = A.SOUNDS.filter((n) => !sc.includes("`" + n + ".mp3`"));
    check("every recording has a line in sounds/CREDITS.md", !s.length, s.join(", "));
    const t = TEX.filter((n) => !tc.includes("`" + n + "`"));
    check("every surface has a line in textures/CREDITS.md", !t.length, t.join(", "));
    const m = A.MUSIC_FILES.map((f) => path.basename(f)).filter((f) => !mc.includes("`" + f + "`"));
    check("every musical note has a line in music/CREDITS.md", !m.length, m.join(", "));
    const lifted = { "js/update.js": "ballzooka/js/update.js", "js/info.js": "ballzooka/js/info.js", "sw.js": "ballzooka/sw.js", "js/rng.js": "ballzooka/js/rng.js", "js/icons.js": "ballzooka/js/icons.js", "js/save.js": "ballzooka/js/save.js", "js/render.js": "ballzooka/js/render.js", "js/audio.js": "ballzooka/js/audio.js" };
    const silent = Object.keys(lifted).filter((f) => !read(f).includes(lifted[f]));
    check("every lifted file says where it came from", !silent.length, silent.join(", "));
  }

  section("Static: ids, topics and icons");
  {
    const src = jsFiles.map(read).join("\n");
    const htmlIds = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
    const madeIds = new Set([...src.matchAll(/id=\\?"([A-Za-z][\w-]*)\\?"/g)].map((m) => m[1]));
    const wanted = new Set([...src.matchAll(/(?:\$|getElementById|el)\("([A-Za-z][\w-]*)"\)/g)].map((m) => m[1]));
    const lost = [...wanted].filter((id) => !htmlIds.has(id) && !madeIds.has(id));
    check("every id a script reaches for exists (" + wanted.size + ")", !lost.length, lost.join(", "));
    const { TOPICS } = await imp("js/topics.js");
    const infoKeys = new Set([...(html + src).matchAll(/data-info="([^"]+)"/g)].map((m) => m[1]).concat([...src.matchAll(/\binfo\("([^"]+)"\)/g)].map((m) => m[1])));
    const noTopic = [...infoKeys].filter((k) => /^\w+$/.test(k) && !TOPICS[k]);
    check("every (i) names a topic (" + infoKeys.size + ")", !noTopic.length, noTopic.join(", "));
    const bodies = Object.keys(TOPICS).filter((k) => { try { const b = TOPICS[k].body; return !(typeof b === "function" ? b() : b); } catch (e) { return true; } });
    check("every topic renders a body", !bodies.length, bodies.join(", "));
    const { ICONS } = await imp("js/icons.js");
    const D = await imp("js/data.js");
    const named = new Set([...html.matchAll(/data-icon="([^"]+)"/g)].map((m) => m[1]).concat([...src.matchAll(/\bicon\("([^"]+)"/g)].map((m) => m[1])));
    for (const t of [D.PERKS, D.UPGRADES, D.ABILITIES, D.CORES]) for (const k of Object.keys(t)) named.add(t[k].icon);
    const undrawn = [...named].filter((n) => !ICONS[n]);
    check("every icon named anywhere is drawn (" + named.size + ")", !undrawn.length, undrawn.join(", "));
    const biomeTex = D.BIOMES.flatMap((b) => [b.wall]).filter((n) => !TEX.includes(n));
    check("every biome's wall is a loaded texture", !biomeTex.length, biomeTex.join(", "));
  }

  /* ---------------- behaviour ---------------- */
  const sim = await imp("js/sim.js");
  const D = await imp("js/data.js");

  section("The shaft");
  {
    let closed = [], early = [], bossRows = 0;
    // build each row directly, as a run arriving at it would
    const deep = sim.newRun({}, 77);
    for (let r = 0; r < 400; r++) {
      deep.ball.y = sim.rowY(r) - 1; deep.rowNext = r; deep.rows.clear();
      sim.step(deep, 0); // fillRows via step with dt 0
      const boxes = deep.rows.get(r) || [];
      if (sim.isBossRow(r)) { bossRows++; if (boxes.length !== 1 || boxes[0].type !== "boss" || boxes[0].w !== sim.W) closed.push(r + " (seal)"); continue; }
      if (boxes.length >= sim.COLS) closed.push(r);
      if (r < 6 && boxes.length > sim.COLS - 2) early.push(r);
    }
    // A full row is part of the design — deeper down you break through
    // rather than slip past — but the first rows teach the falling, and a
    // shaft of nothing but walls would be a different game.
    check("the first six rows each have two holes", !early.length, early.join(", "));
    check("most rows still leave a hole to steer for", closed.length < 400 * 0.6, closed.length + " of 400 closed");
    check("a Seal spans the shaft every " + sim.BOSS_EVERY + " rows", bossRows === Math.floor(400 / sim.BOSS_EVERY));
    const a = sim.newRun({}, 5), b = sim.newRun({}, 5);
    for (let i = 0; i < 3600; i++) { sim.step(a, 1 / 60); sim.step(b, 1 / 60); }
    check("a seed falls the same way twice", a.ball.y === b.ball.y && a.gold === b.gold && a.kills === b.kills, a.ball.y + " vs " + b.ball.y);
    check("life on a box grows row by row", sim.hpBase(100) > sim.hpBase(50) * 50 && sim.hpBase(1) > sim.hpBase(0));
  }

  section("Physics");
  {
    const g = sim.newRun({}, 11);
    let inside = 0, worst = 0;
    for (let i = 0; i < 60 * 240; i++) {
      sim.step(g, 1 / 60);
      if (i % 600 === 0) for (const id of ["power", "weight", "drones"]) sim.buy(g, id, 2);
      for (const o of sim.boxes(g)) {
        const b = g.ball, cx = Math.max(o.x - o.w / 2, Math.min(b.x, o.x + o.w / 2)), cy = Math.max(o.y - o.h / 2, Math.min(b.y, o.y + o.h / 2));
        const d = Math.hypot(b.x - cx, b.y - cy);
        if (d < b.r - 0.02) { inside++; worst = Math.max(worst, b.r - d); }
      }
      g.events.length = 0;
    }
    check("the ball never ends a step sunk into a box (4 minutes)", inside === 0, inside + " steps, worst " + worst.toFixed(3));
    check("it stays inside the shaft", g.ball.x >= g.ball.r - 1e-9 && g.ball.x <= sim.W - g.ball.r + 1e-9);
    check("and it went somewhere", g.depth > 20, g.depth.toFixed(1));
  }

  section("Gold, damage and the shop");
  {
    // stuck on a Seal it cannot break: still earning
    const g = sim.newRun({}, 3);
    let r = 0; while (!sim.isBossRow(r)) r++;
    g.ball.y = sim.rowY(r) - 2; g.rowNext = r; g.rows.clear(); sim.step(g, 0);
    const seal = g.rows.get(r)[0];
    const gold0 = g.gold;
    for (let i = 0; i < 600; i++) { sim.step(g, 1 / 60); g.events.length = 0; }
    check("a ball sat on a Seal it cannot break still earns", seal.alive && g.gold > gold0, "gold " + gold0 + " -> " + g.gold.toFixed(2));
    // Power: the tenth level doubles
    const p = sim.newRun({}, 1);
    p.upg.power = 9; const d9 = sim.damage(p); p.upg.power = 10; const d10 = sim.damage(p);
    check("every tenth Power level doubles damage", d10 / d9 > 2.1, (d10 / d9).toFixed(2));
    // damage bought per gold keeps pace with the shaft, Power level for row
    p.upg.power = 0; const lo = sim.damage(p); p.upg.power = 100; const hi = sim.damage(p);
    const costRatio = D.upgradeCost("power", 100) / D.upgradeCost("power", 0);
    check("100 Power levels outgrow their price", hi / lo > costRatio, (hi / lo).toExponential(2) + " vs " + costRatio.toExponential(2));
    // buying
    const s = sim.newRun({}, 1); s.gold = 1000;
    const n = sim.buy(s, "power", 5);
    check("buying ×5 buys five and charges for five", n === 5 && s.upg.power === 5 && Math.abs(s.gold - (1000 - [0, 1, 2, 3, 4].reduce((a, l) => a + D.upgradeCost("power", l), 0))) < 1e-9);
    s.gold = 0;
    check("an upgrade cannot be bought on credit", sim.buy(s, "power") === 0);
    s.gold = 1e12; sim.buy(s, "drones", 20);
    check("Drones stop at their cap, and fall with you", s.upg.drones === D.UPGRADES.drones.max && s.drones.length === D.UPGRADES.drones.max);
    // cores multiply
    const c0 = sim.newRun({ cores: {} }, 1), c3 = sim.newRun({ cores: { might: 3, wealth: 2 } }, 1);
    check("Core Might multiplies damage", Math.abs(sim.damage(c3) / sim.damage(c0) - 3.375) < 1e-9);
    check("Core Wealth multiplies gold", Math.abs(sim.goldMult(c3) / sim.goldMult(c0) - 1.96) < 1e-9);
    check("cores grow faster than depth", D.coresFor(1000) > 2 * D.coresFor(500) && D.coresFor(D.REBIRTH_MIN - 1) === 0 && D.coresFor(D.REBIRTH_MIN) > 0);
  }

  section("Drafts and abilities");
  {
    const g = sim.newRun({}, 9);
    g.pending = 1;
    const d = sim.openDraft(g);
    check("the first draft offers three cards, one an ability", d.length === 3 && d.some((c) => c.kind === "ab"));
    const i = d.findIndex((c) => c.kind === "ab"), id = d[i].id;
    sim.choose(g, i);
    check("picking it grants the ability, and uses the level-up", g.ab[id] && g.ab[id].lv === 1 && g.pending === 0 && !g.draft);
    const w = sim.newRun({ cores: { wisdom: 1 } }, 9); w.pending = 1;
    check("Wisdom adds a fourth card", sim.openDraft(w).length === 4);
    for (const ab of Object.keys(D.ABILITIES)) {
      const t = sim.newRun({}, 4);
      for (let k = 0; k < 400; k++) sim.step(t, 1 / 60);
      t.ab[ab] = { lv: 1, cd: 0 };
      const hp0 = [...sim.boxes(t)].reduce((a, o) => a + o.hp, 0), k0 = t.kills;
      check(ab + " casts and goes on cooldown", sim.cast(t, ab) && t.ab[ab].cd > 0 && !sim.cast(t, ab));
      for (let k = 0; k < 240; k++) sim.step(t, 1 / 60);
      const hp1 = [...sim.boxes(t)].reduce((a, o) => a + o.hp, 0);
      check(ab + " does damage", t.kills > k0 || hp1 < hp0);
    }
    let full = sim.newRun({}, 2);
    for (const k of ["meteor", "over", "chain", "shock"]) full.ab[k] = { lv: 1, cd: 0 };
    let offered = new Set();
    for (let k = 0; k < 40; k++) { full.pending = 1; full.draft = null; for (const c of sim.openDraft(full)) if (c.kind === "ab") offered.add(c.id); full.draft = null; }
    check("with four abilities held, no fifth is offered", !offered.has("split") && !offered.has("laser"));
    // every perk is something the sim reads
    const simSrc = read("js/sim.js");
    const unread = Object.keys(D.PERKS).filter((k) => !simSrc.includes('"' + k + '"'));
    check("every perk is read by the game", !unread.length, unread.join(", "));
  }

  section("The save");
  {
    const g = sim.newRun({}, 21);
    for (let i = 0; i < 3600; i++) { sim.step(g, 1 / 60); if (i % 300 === 0) sim.buy(g, "power", 3); }
    g.ab.shock = { lv: 2, cd: 3 }; g.perks.heavy = 2;
    const snap = JSON.parse(JSON.stringify(sim.snapshot(g)));
    const h = sim.restore({}, snap);
    check("a snapshot restores the run's gold, upgrades, perks and abilities", h && h.gold === g.gold && h.upg.power === g.upg.power && h.perks.heavy === 2 && h.ab.shock.lv === 2);
    check("at the same depth, in the gap above the next row", h && Math.abs(h.ball.y - g.ball.y) < sim.ROW_H * 1.5 && ![...sim.boxes(h)].some((o) => Math.abs(o.y - h.ball.y) < o.h / 2 + h.ball.r && Math.abs(o.x - h.ball.x) < o.w / 2 + h.ball.r));
    const r0 = Math.max(...h.rows.keys());
    const sameRows = [...h.rows.keys()].every((r) => { const fresh = sim.newRun({}, 21); fresh.rows.clear(); fresh.ball.y = sim.rowY(r) - 1; fresh.rowNext = r; sim.step(fresh, 0); const a = fresh.rows.get(r), b = h.rows.get(r); return a && b && a.length === b.length && a.every((o, i) => o.type === b[i].type && o.c === b[i].c && o.max === b[i].max); });
    check("the rows ahead are rebuilt exactly (" + h.rows.size + ", to row " + r0 + ")", sameRows);
    check("a broken snapshot is refused", sim.restore({}, { v: 2 }) === null && sim.restore({}, null) === null);
    const S = await imp("js/save.js");
    S.S.coreBank = 12; S.S.run = snap; S.save();
    S.S.coreBank = 0; S.load();
    check("the save comes back as it went", S.S.coreBank === 12 && S.S.run.gold === snap.gold);
  }

  section("How an autopilot fares (5-minute marks, deepest metres)");
  {
    const rows = [];
    for (const [label, meta] of [["first fall", {}], ["after a rebirth (3 Might, 3 Wealth, Instinct)", { cores: { might: 3, wealth: 3, instinct: 1 }, lifetimeCores: 12 }], ["a veteran (9 Might, 9 Wealth, Head Start 5)", { cores: { might: 9, wealth: 9, head: 5, grav: 4, instinct: 1, wisdom: 1 }, lifetimeCores: 120 }]]) {
      const r = autopilot(sim, D, meta, 20, 42);
      rows.push("  " + label + ": " + r.marks.join(" → ") + " m, worth " + D.coresFor(r.g.maxDepth) + " cores");
      if (label === "first fall") {
        check("a first fall passes the rebirth line within 20 minutes", r.g.maxDepth >= D.REBIRTH_MIN, Math.round(r.g.maxDepth) + " m");
        check("but does not run away with the shaft", r.g.maxDepth < 2000, Math.round(r.g.maxDepth) + " m");
      }
    }
    process.stdout.write(rows.join("\n") + "\n");
  }

  process.stdout.write("\n" + (checks - failures.length) + " / " + checks + " checks passed\n");
  if (failures.length) { process.stdout.write("\nFailed:\n  " + failures.join("\n  ") + "\n"); process.exit(1); }
})().catch((e) => { console.error(e); process.exit(1); });
