#!/usr/bin/env node
/* pace.mjs — attack speed, held and hammered: node tools/pace.mjs.
 *
 * Every weapon, at a beginner's haste and at the most there is, for eight seconds: with the button held, and pressed at several speeds of thumb. However it is pressed, no blow or shot may begin before
 * the one before it has had its time, and pressing must not come out slower than holding either, or the presses are being lost. The way in is tools/bow.mjs's, without its pictures. */
import { createRequire } from "module"; import http from "http"; import fs from "fs"; import path from "path"; import { fileURLToPath } from "url"; import { execSync } from "child_process";
const need = createRequire(import.meta.url); let pw; try { pw = need("playwright"); } catch { pw = need(path.join(execSync("npm root -g").toString().trim(), "playwright")); }
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const TYPES = { ".js": "text/javascript", ".html": "text/html", ".css": "text/css", ".woff2": "font/woff2", ".webp": "image/webp", ".svg": "image/svg+xml", ".mp3": "audio/mpeg", ".webmanifest": "application/json", ".png": "image/png" };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split("?")[0]); if (p.endsWith("/")) p += "index.html"; const f = path.join(root, p); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); }).listen(0);
const b = await pw.chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), p = await b.newPage({ viewport: { width: 480, height: 360 } }); let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? "  ok   " : "  FAIL ") + m); }; p.on("pageerror", (e) => { bad++; console.log("  ERR " + e.message + String(e.stack).split("\n")[1]); });
await p.goto(`http://localhost:${srv.address().port}/?nosw`); await p.waitForFunction("window.TMB && !document.getElementById('loading')", null, { timeout: 45000 }); await p.evaluate(() => { TMB.newGame(2, "Tester", { body: 0.7, skin: 1, hair: 4, hairCol: 3, eye: 4, tall: 1 }); }); await p.waitForFunction("TMB.S.mode === 'scene' && !TMB.S.busy", null, { timeout: 30000 }); await p.evaluate(() => TMB.story.skip()); await p.waitForFunction("TMB.S.mode === 'play' && !TMB.S.busy", null, { timeout: 30000 });
const r = await p.evaluate(async () => {
  const { S, H, I, foes, story, step } = TMB, o = [], { B } = await import("./js/movement.js"), dt = 1 / 64; story.finish(true); S.byHand = S.noWild = S.noDens = S.blind = true; foes.clearAll(); TMB.folk.clearAll(); H.moveTo(-1560, 2080, 0); for (let i = 0; i < 20; i++) step(1 / 60); const me = S.me; me.immortal = true;
  const run = (press) => { me.act = null; me.bow = me.buffer = me.tapQ = me.comboN = me.shotN = me.gapT = 0; me.nock = null; let last = null, at = 0, n = 0, early = 0; for (let i = 0; i < 60; i++) { S.time += dt; H.tick({ fwd: 0, side: 0, buttons: 0 }, dt); }
    for (let i = 0; i < 8 / dt; i++) { me.stam = 100; S.time += dt; const was = me.act; H.tick({ fwd: 0, side: 0, buttons: press(i) }, dt); const a = me.act; if (a && a !== was) { if (last) early = Math.max(early, 1 - (i - at + 1) * dt / last.time); last = a; at = i; n++; } } return { n, early }; };
  for (const k of ["sword", "greatsword", "spear", "daggers", "staff", "axe", "rapier", "hammer", "glaive", "sickles", "sceptre", "wand", "bow", "shortbow", "greatbow"]) for (const haste of [-0.3, 1]) {
    const it = I.make(k, 2, 0); H.hero.eq.main = it; H.hero.eq.second = null; H.hero.hot[0] = it; H.refresh(true); H.stats.haste = haste;
    const bow = /bow/.test(k), held = bow ? null : run(() => B.FIRE), taps = [4, 7, 11, 16].map((g) => run((i) => (i % g < g / 2 ? B.FIRE : 0))), most = Math.max(...taps.map((t) => t.early), held ? held.early : 0), lost = held && taps.some((t, i) => t.n < Math.min(held.n, Math.floor(8 / dt / [4, 7, 11, 16][i])) * 0.85) /* a slow thumb is owed no more blows than it pressed */;
    o.push([H.stats.haste === haste && most < 0.01 && taps.every((t) => t.n > 4) && !lost, `${k}, haste ${haste}: ${held ? "held " + held.n + ", " : ""}pressed ${taps.map((t) => t.n).join(" ")}; soonest ${(most * 100).toFixed(0)}% early`]);
  }
  return o;
});
for (const [c, m] of r) ok(c, m); await b.close(); srv.close(); console.log(bad ? `\n${bad} wrong` : "\nall well"); process.exit(bad ? 1 : 0);
