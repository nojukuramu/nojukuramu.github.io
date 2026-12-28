#!/usr/bin/env node
/* trailer.mjs — the trailer, shot in the game itself: node tools/trailer.mjs <folder> [--only corrin,dragon] [--still 3] [--size 1920x816] [--fps 30] [--look low|film] [--part 0/3]
 *
 * Nothing in it is made for it. Every picture is the game's own step() and render(), a thirtieth of a second at a time, however long each takes to draw; the shots, who is in them and what is said are
 * trailer/shots.js. --still n: n pictures of each instead, on a sheet, to look at while a shot is being found. trailer/score.py plays the music and lays the sounds, and trailer/cut.mjs puts it together.
 * The server and the flags are opening.mjs's; the lens is new, for there they are the game's own shots and here they are not. */
import { createRequire } from "node:module"; import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url"; import { execFileSync } from "node:child_process";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), A = process.argv, opt = (k, d) => { const i = A.indexOf("--" + k); return i < 0 ? d : A[i + 1]; }, out = path.resolve(A[2] || "trailer-out"), still = +opt("still", 0), fps = +opt("fps", 30), [W, H] = opt("size", still ? "640x272" : "1920x816").split("x").map(Number), only = opt("only", null), look = opt("look", still ? "low" : "film"), [part, parts] = opt("part", "0/1").split("/").map(Number), force = A.includes("--again");
const { chromium } = createRequire(import.meta.url)("playwright"), TYPES = { ".js": "text/javascript", ".html": "text/html", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp", ".mp3": "audio/mpeg", ".png": "image/png", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split("?")[0]); if (p.endsWith("/")) p += "index.html"; const f = path.join(root, p); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); }).listen(0);
fs.mkdirSync(out, { recursive: true }); const EDIT = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(root, "tools/trailer/edit.json"), "utf8")).cut.map((c) => [c[0], c])); // of a shot, only what is used is drawn
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
/* What it is drawn with. High, further, and without the parts that give way when a picture is slow: here every one of them is. */
const GFX = { low: { steady: 0, vsync: 0, scale: 1, fsr: 0, self: 0, view: 3, detail: 2, shadow: 1024, tex: 512, paint: 1, relief: 1, pbr: 1, grass: 0.6, post: 2, grade: 4, aa: 0, nook: 0, shafts: 1, water: 2, folk: 1, ink: 1, motes: 1, lamps: 4, air: 1, life: 1, clouds: 2, fps: 0 }, film: { steady: 0, vsync: 0, scale: 1, fsr: 0, self: 1, view: 4, detail: 4, shadow: 4096, tex: 512, paint: 1, relief: 1, pbr: 1, grass: 1.7, post: 2, grade: 4, aa: 4, nook: 1, shafts: 1, water: 3, folk: 3, ink: 1, motes: 1.6, lamps: 6, air: 1.6, life: 1, clouds: 3, fps: 0 } };
/* Its own sound, too. The game is given a desk that keeps no time of its own (an OfflineAudioContext) and is wound on a picture at a time with everything else, so what is heard is what audio.js would have
 * played, to the sample, with the score turned off: that is score.py's. While a shot runs, its timers and its clock are wound on with it (CUT.frame), or a sound meant to last four seconds would be cut off after two pictures. */
const GAP = 1.5, TAPE = 240, SMALL = still ? { width: W, height: H } : { width: 320, height: 136 }; // seconds of tape to a page; and while a place is being got ready nobody is looking, so it is drawn small
async function open(secs) {
  const p = await b.newPage({ viewport: SMALL }); p.on("pageerror", (e) => console.log("ERR", e.message, String(e.stack).split("\n")[1])); p.on("console", (m) => { if (m.type() === "error" && !/404|favicon/.test(m.text())) console.log("ERR", m.text().slice(0, 300)); });
  await p.addInitScript(([g, secs]) => {
    localStorage.setItem("tmb:settings", JSON.stringify({ preset: 5, gfx: g, music: 0, voice: 0, sfx: 1, master: 0.8 })); localStorage.setItem("tmb:debug", "1");
    let seed = 7; Math.random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; const V = window.VT = { on: false, t: 0, q: [], seed(n) { seed = n; } }, real = performance.now.bind(performance), later = window.setTimeout.bind(window), never = window.clearTimeout.bind(window); let base = 0, n = 0;
    performance.now = () => (V.on ? base + V.t * 1000 : real()); V.start = () => { base = real() - V.t * 1000; V.on = true; }; V.stop = () => { V.on = false; for (const q of V.q.splice(0)) later(q.f, 0); };
    window.setTimeout = (f, ms, ...a) => { if (!V.on || !V.step) return later(f, ms, ...a); V.q.push({ at: V.t + (ms || 0) / 1000, f: () => f(...a), id: --n }); return n; }; window.clearTimeout = (i) => { if (i < 0) V.q = V.q.filter((q) => q.id !== i); else never(i); };
    V.due = () => { for (const q of V.q.filter((q) => q.at <= V.t)) { V.q.splice(V.q.indexOf(q), 1); q.f(); } };
    if (secs) { const Off = window.OfflineAudioContext; window.AudioContext = window.webkitAudioContext = function () { const c = new Off(2, Math.ceil(48000 * secs), 48000), go = c.resume.bind(c); let begun = null; Object.defineProperty(c, "state", { get: () => "running" }); c.resume = () => Promise.resolve();
      V.wind = async (t) => { t = Math.ceil(t * 375) / 375; if (t <= c.currentTime || t >= secs) return; const p = c.suspend(t); if (!begun) begun = c.startRendering(); else go(); await p; }; V.done = () => { if (!begun) begun = c.startRendering(); else go(); return begun; }; return c; }; }
  }, [GFX[look], secs || 0]);
  await p.goto(`http://localhost:${srv.address().port}/?nosw`); await p.waitForFunction("window.TMB && !document.getElementById('loading')", null, { timeout: 200000 }); await p.evaluate(async () => { window.CUT = await import("./tools/trailer/shots.js"); await CUT.ready(); }); return p;
}
let p = await open(still ? 0 : TAPE); const heard = []; const all = await p.evaluate(() => CUT.list()), use = all.filter((q) => (!only || only.split(",").some((o) => (o.endsWith("*") ? q.id.startsWith(o.slice(0, -1)) : o === q.id))) && (only || (still ? !q.scout : EDIT[q.id]))).filter((_, i) => i % parts === part);
const todo = still ? use : use.filter((q) => force || !fs.existsSync(path.join(out, q.id, "done"))); if (!still) { await p.mouse.click(5, 5); await p.waitForTimeout(2500); } const glass = async (o) => { if (still) return; await p.setViewportSize(o); await p.evaluate(() => TMB.gfx.size(true)); };
for (const q of todo) {
  const dir = path.join(out, q.id), cut = !still && EDIT[q.id], n = Math.round((cut ? cut[1] + cut[2] : q.t) * fps), t0 = Date.now(); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  try {
    if (q.id === "page") await glass({ width: W, height: H }); await p.evaluate((id) => CUT.set(id), q.id); await glass({ width: W, height: H }); const set = Date.now(), want = still ? new Set(Array.from({ length: still }, (_, k) => Math.round((k + 0.5) / still * n))) : null, from = await p.evaluate(() => VT.t);
    for (let i = 0; i < n; i++) { const draw = want ? want.has(i) : !cut || i >= Math.round(cut[1] * fps); await p.evaluate(([dt, d]) => CUT.frame(dt, d), [1 / fps, draw]); if (draw) await p.screenshot({ path: path.join(dir, String(i).padStart(4, "0") + ".jpg"), type: "jpeg", quality: 96 }); }
    heard.push([q.id, from, n / fps + GAP]); fs.writeFileSync(path.join(dir, "done"), ""); console.log(`${q.id}: set ${((set - t0) / 1000).toFixed(0)} s, ${n} pictures ${((Date.now() - set) / 1000).toFixed(0)} s  ${await p.evaluate(() => CUT.word())}`); await p.evaluate((g) => CUT.strike(g), GAP); await glass(SMALL);
  } catch (e) { console.log("FAIL", q.id, e.message.slice(0, 400)); if (!still) break; await p.close(); p = await open(); }
}
if (!still && heard.length) for (const [id, from, t] of (await p.evaluate(async () => { window.TAPE = await VT.done(); }), heard)) { // sixteen bits, as they are: score.py does the rest
  const raw = await p.evaluate(([a, t]) => { const L = TAPE.getChannelData(0), R = TAPE.getChannelData(1), n = Math.floor(t * 48000), o = new Int16Array(n * 2), k = Math.floor(a * 48000); for (let i = 0; i < n; i++) { o[i * 2] = Math.max(-1, Math.min(1, L[k + i] || 0)) * 32767; o[i * 2 + 1] = Math.max(-1, Math.min(1, R[k + i] || 0)) * 32767; } const b = new Uint8Array(o.buffer); let s = ""; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); }, [from, t]);
  fs.writeFileSync(path.join(out, id, "sound.s16"), Buffer.from(raw, "base64")); }
if (still) { const l = use.flatMap((q) => fs.readdirSync(path.join(out, q.id)).filter((f) => f.endsWith(".jpg")).map((f) => path.join(out, q.id, f))); if (l.length) execFileSync("python3", ["-c", `
import sys
from PIL import Image, ImageDraw
out, n, l = sys.argv[1], int(sys.argv[2]), sys.argv[3:]
im = [Image.open(f) for f in l]; w, h = im[0].size; rows = -(-len(l) // n); s = Image.new("RGB", (w * n, h * rows)); d = ImageDraw.Draw(s)
for i, (f, m) in enumerate(zip(l, im)): x, y = i % n * w, i // n * h; s.paste(m, (x, y)); d.text((x + 6, y + 4), "/".join(f.split("/")[-2:]), fill="white", stroke_width=2, stroke_fill="black")
s.save(out, quality=88)`, path.join(out, `sheet-${opt("name", part)}.jpg`), String(still), ...l]); }
await b.close(); srv.close();
