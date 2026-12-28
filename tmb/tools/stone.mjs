#!/usr/bin/env node
/* stone.mjs — the cliffs and the hanging rocks, photographed: node tools/stone.mjs <folder> [view ...] [--root dir] [--preset 0..4]
 *
 * One camera, the same places every time, so that a change to stone can be laid beside last time's, or beside another copy of the game
 * (--root). It writes down what each view costs as well. Views are [name, where, eye, looked at], the last two in metres from the place;
 * a number in quotes is a height above the sea and any other above the ground there. Server and launch flags are e2e.js's. */
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url"; import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright"), args = process.argv.slice(2), opt = (k, d) => (args.includes(k) ? args.splice(args.indexOf(k), 2)[1] : d), root = path.resolve(opt("--root", path.join(path.dirname(fileURLToPath(import.meta.url)), ".."))), preset = +opt("--preset", 2), out = args.shift() || "stone";
const VIEWS = [
  ["vantry", "vantry", [150, "40", 130], [0, "62", 0]], ["vantry-under", "vantry", [70, "8", 60], [0, "60", 0]], ["vantry-far", "vantry", [620, "130", 560], [0, "60", 0]], ["vantry-wall", "vantry", [-10, "40", 20], [150, "38", 90]],
  ["dunmark", "dunmark", [-40, 45, 0], [150, 30, 110]], ["dunmark-out", "dunmark", [330, 90, 330], [120, 40, 120]],
  ["ravine", "@ravine", [0, 24, 0], [40, 0, 30]], ["mesa", "@mesa", [70, 14, 50], [0, 2, 0]], ["peak", "@peak", [150, 10, 150], [0, 0, 0]],
  ["street", "corrin", [0, 14, 70], [0, 2, 20]], ["meadow", "wick", [160, 26, 160], [40, 0, 40]], ["scree", "@peak", [420, 60, 420], [0, 0, 0]],
  ...[["church", "corrin"], ["perch", "b_f"], ["door", "dunmark"], ["school", "a_ring"], ["hut", "k_tide2"]].map(([n, id]) => ["stair-" + n, "stair:" + id, [30, 12, 30], [0, 0, 0]]), /* the longest flight there is at each */
  ["castle", "castle", [250, "-70", 230], [0, "-30", 0]], ["castle-far", "castle", [1300, "-260", 900], [0, "-40", 0]]
].filter((v) => !args.length || args.includes(v[0]));
const TYPES = { ".js": "text/javascript", ".html": "text/html", ".css": "text/css", ".woff2": "font/woff2", ".webp": "image/webp", ".svg": "image/svg+xml", ".mp3": "audio/mpeg", ".webmanifest": "application/json", ".png": "image/png", ".json": "application/json" };
fs.mkdirSync(out, { recursive: true });
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split("?")[0]); if (p.endsWith("/")) p += "index.html"; const f = path.join(root, p); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); }).listen(0);
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), p = await b.newPage({ viewport: { width: 640, height: 360 } }); let errs = 0;
p.on("console", (m) => { if (m.type() === "error") console.log("console", m.text().slice(0, 300)); });
p.on("pageerror", (e) => { errs++; console.log("ERR", e.message, String(e.stack).split("\n")[1]); });
await p.goto(`http://localhost:${srv.address().port}/?nosw`); await p.waitForFunction("window.TMB && !document.getElementById('loading')", null, { timeout: 40000 }).catch(async () => { await b.close(); srv.close(); process.exit(1); });
await p.evaluate((n) => { const { S, SV, gfx } = TMB; S.byHand = true; Object.assign(SV.settings.gfx, gfx.presetOf(n), { grass: 0, steady: 0, scale: 1 }); gfx.apply(); document.querySelectorAll("body > :not(canvas)").forEach((e) => { e.style.visibility = "hidden"; }); }, preset);
for (const [name, at, eye, look] of VIEWS) {
  const r = await p.evaluate(async ([at, eye, look]) => {
    const { S, terrain, towns, gfx, sky } = TMB, g = await import("./js/world/geo.js"), { U } = await import("./js/paint.js"), C = await import("./js/world/castle.js"), M = await import("./js/mood.js"); let c;
    if (at === "@ravine") c = g.lands.find((l) => l.t === "ravine"); else if (at === "@peak") c = g.lands.find((l) => l.t === "peak");
    else if (at === "@mesa") { let bd = 0; for (let x = -4000; x < 0; x += 40) for (let z = -3600; z < 0; z += 40) { const s = Math.abs(g.landHeight(x + 6, z) - g.landHeight(x - 6, z)) / 12; if (s > bd && g.nearPlaces(x, z).length === 0 && g.landHeight(x, z) > 25 && g.ravine(x, z) < 0.5) { bd = s; c = { x, z }; } } }
    else c = at === "castle" ? null : at.startsWith("stair:") ? g.placeById[at.slice(6)] || g.siteById[at.slice(6)] : g.placeById[at];
    S.clock = 10; S.mode = "title"; let y0 = 0; if (!c) { C.far(0.02); C.far(0.02); c = C.where(); y0 = c.y; }
    const Y = (q) => (typeof q[1] === "string" ? +q[1] + y0 : g.height(c.x + q[0], c.z + q[2]) + q[1]), cam = gfx.camera, E = [c.x + eye[0], Y(eye), c.z + eye[2]], T = [c.x + look[0], Y(look), c.z + look[2]], nap = (ms) => new Promise((f) => setTimeout(f, ms));
    const place = () => { cam.position.set(...E); cam.fov = 55; cam.updateProjectionMatrix(); cam.lookAt(...T); cam.updateMatrixWorld(true); [S.cam.x, S.cam.y, S.cam.z] = E; U.eye.value.set(...E); }, into = (v) => v.x < E[0] && v.z > E[0] && v.y < E[2] && v.w > E[2];
    place(); U.clip0.value.set(0, 0, 0, 0); U.clip1.value.set(0, 0, 0, 0); for (let i = 0; i < 40; i++) { S.clock = 10; M.update(0.5); sky.update(0.5, ...E, true); } S.hurry = 0.01; const t0 = performance.now(); let still = 0, town = c.form || c.x === 0 || at.startsWith("stair:");
    while (performance.now() - t0 < 30000 && still < 4) { place(); terrain.update(E[0], E[2], true); if (town) towns.update(c.x, c.z, 0, true); if (at === "castle") C.far(0.05); gfx.ship(); still = into(U.clip0.value) && into(U.clip1.value) && !terrain.busy() && (!town || towns.quiet()) ? still + 1 : 0; await nap(2); }
    if (at.startsWith("stair:")) { const f = towns.up.get(c.id).solids.filter((b) => b.stair).map((b) => b.stair).sort((a, b) => b.n - a.n)[0], k = Math.max(2.4, f.n * f.run * 0.5 + f.w * 0.5), m = f.n * f.run / 2; T[0] = f.x + f.dx * m; T[1] = f.y0 + f.n * f.rise * 0.45; T[2] = f.z + f.dz * m; E[0] = f.x - f.dx * k - f.dz * k * 0.75; E[1] = f.y0 + 1.6 + f.n * f.rise * 0.3; E[2] = f.z - f.dz * k + f.dx * k * 0.75; place(); }
    S.hurry = false; if (still < 4) console.error("not all here yet"); gfx.followSun(c.x, terrain.height(E[0], E[2]), c.z, U.sunDir.value, 130); window.V_ = { place }; return { x: c.x | 0, z: c.z | 0, ms: (performance.now() - t0) | 0 };
  }, [at, eye, look]);
  const cost = await p.evaluate(() => { const { gfx } = TMB, R = gfx.renderer, fx = { hurt: 0 }; for (let i = 0; i < 3; i++) { V_.place(); gfx.render(fx); } const gl = R.getContext(), px = new Uint8Array(4), ms = []; for (let i = 0; i < 7; i++) { V_.place(); const t = performance.now(); gfx.render(fx); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ms.push(performance.now() - t); } ms.sort((a, b) => a - b); return { draw: ms[3] | 0, tris: R.info.render.triangles, calls: R.info.render.calls, url: document.querySelector("canvas").toDataURL("image/jpeg", 0.92) }; });
  fs.writeFileSync(path.join(out, name + ".jpg"), Buffer.from(cost.url.split(",")[1], "base64")); console.log(name.padEnd(14), `${r.x},${r.z}`.padEnd(13), "triangles", cost.tris, "calls", cost.calls, "ready in", r.ms, "drawn in", cost.draw);
}
await b.close(); srv.close(); process.exit(errs ? 1 : 0);
