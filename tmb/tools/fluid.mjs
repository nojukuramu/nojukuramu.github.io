/* fluid.mjs — does running look like running? How far you jump about on the screen while you run in a straight line, at an even frame rate and at uneven ones.
 *
 *   node tools/fluid.mjs
 *
 * You are run across open ground by hand (TMB.step), with the same path and four different sets of frame times: even at 60 and at 144, and the kind a phone gives when it is busy
 * (one long frame among short ones, and noise). Nothing is drawn; what is read is where your figure stands as the lens sees it. At a steady run that ought to be one place.
 * The numbers are the largest and the usual change of it from one picture to the next, in pixels of a screen 1080 high, and how much your pace changes. The largest is a ledge on the way, and is only told;
 * exits 1 if the usual is more than a player would see. Before the camera walked the run in short steps and breath had a line in it: 2.1 px, 0.4 px and 17%. */
import { createRequire } from "node:module"; import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright"), root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), TYPES = { ".js": "text/javascript", ".html": "text/html", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp" };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split("?")[0]); if (p.endsWith("/")) p += "index.html"; const f = path.join(root, p); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); }).listen(0);
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), p = await b.newPage({ viewport: { width: 480, height: 270 } });
let ready = false; p.on("pageerror", (e) => { console.log("  ERR " + e.message); if (!ready) process.exit(1); }); await p.addInitScript(() => { localStorage.setItem("tmb:debug", "1"); localStorage.setItem("tmb:settings", JSON.stringify({ preset: 0, gfx: { steady: 0, scale: 0.35, view: 0, grass: 0.12, shadow: 0, aa: 0, post: 0, clouds: 0, life: 0.4, air: 0, shafts: 0, nook: 0, water: 0, folk: 0, paint: 0, relief: 0, pbr: 0, tex: 256, ink: 0, lamps: 0 } })); });
await p.goto(`http://localhost:${srv.address().port}/?nosw`); await p.waitForFunction(() => window.TMB_DEBUG && window.TMB.S.mode === "title" && !document.getElementById("loading"), null, { timeout: 120000 });
await p.evaluate(() => window.TMB_DEBUG.start("Fluid")); await p.waitForFunction(() => !window.TMB.S.busy, null, { timeout: 60000 }); ready = true;
const out = await p.evaluate(() => {
  const { S, H, gfx, step, input } = window.TMB, me = S.me; S.byHand = true; S.blind = true; S.noWild = true; window.TMB.SV.settings.shake = 0; /* the sway of a step is meant */
  const kinds = { "60 even": () => 1 / 60, "144 even": () => 1 / 144, "60 with hitches": (i) => (i % 7 === 3 ? 2 / 60 : 1 / 60), "noisy 45": (i) => 0.022 + 0.008 * Math.sin(i * 12.9898) }, res = {};
  for (const k in kinds) {
    H.moveTo(2600, 1500, 0.7); S.view.yaw = 0.7; S.view.pitch = -0.12; input.touchState.fwd = 1; input.touchState.run = true; const xs = [], ys = [], vs = []; let t = 0, i = 0, px = 0, pz = 0;
    while (t < 7) { const dt = kinds[k](i++); t += dt; S.lastFight = -99; step(dt); if (t < 3) { px = me.fig.root.position.x; pz = me.fig.root.position.z; continue; } const q = me.fig.root.position, v = q.clone(); v.y += 1; v.project(gfx.camera); xs.push(v.x * 960); ys.push(v.y * 540); vs.push(Math.hypot(q.x - px, q.z - pz) / dt); px = q.x; pz = q.z; }
    input.touchState.fwd = 0; input.touchState.run = false; const d = (l) => { const a = l.slice(1).map((v, j) => Math.abs(v - l[j])).sort((m, n) => m - n); return [a[a.length - 1], a.reduce((m, n) => m + n, 0) / a.length]; }, mean = vs.reduce((m, n) => m + n, 0) / vs.length; res[k] = { x: d(xs), y: d(ys), speed: mean, wobble: Math.max(...vs.map((v) => Math.abs(v - mean))) / mean, pace: +(Math.hypot(me.vx, me.vz)).toFixed(2) };
  } return res;
});
let bad = 0; for (const k in out) { const r = out[k], w = r.y[1] > 1 || r.x[1] > 0.1 || r.wobble > 0.02 || r.speed < 3; if (w) bad++; console.log(`  ${w ? "FAIL" : "ok"} ${k}: up and down ${r.y.map((v) => v.toFixed(2)).join(" / ")} px, across ${r.x.map((v) => v.toFixed(2)).join(" / ")} px (worst / usual), at ${r.speed.toFixed(1)} m/s, pace wobbles ${(r.wobble * 100).toFixed(1)}%`); }
await b.close(); srv.close(); process.exit(bad ? 1 : 0);
