#!/usr/bin/env node
/* smooth.mjs — does the game stand still? The frames just after a curtain goes up, over open country, and on the first fight and the first spells.
 *
 *   node tools/smooth.mjs                 everything, two at a time; about a minute
 *   node tools/smooth.mjs corrin wild     only those (title, tale, corrin, a_ring, merrow, wild, fight)
 *
 * tale is the opening, at two and a half times its speed: when a new place comes out of the dark, is all of it there, or does it arrive a house at a time?
 *
 * It counts what does not depend on the machine: shaders made while somebody is watching (there should be none), and how far the worst step stands above the
 * middle one. Milliseconds are of this machine, with software graphics; a phone is four to six times slower at sums. The harness's shape is e2e.js's. */
import { createRequire } from "node:module"; import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright"), root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), ALL = ["title", "tale", "corrin", "a_ring", "merrow", "wild", "fight"], want = process.argv.slice(2).filter((a) => ALL.includes(a)), list = want.length ? want : ALL;
const TYPES = { ".js": "text/javascript", ".html": "text/html", ".css": "text/css", ".woff2": "font/woff2", ".webp": "image/webp", ".svg": "image/svg+xml", ".mp3": "audio/mpeg", ".png": "image/png" }; let bad = 0;
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split("?")[0]); if (p.endsWith("/")) p += "index.html"; const f = path.join(root, p); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); }).listen(0);
async function one(what) {
  const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), p = await b.newPage({ viewport: { width: 320, height: 180 } }), say = []; p.on("pageerror", (e) => { bad++; say.push("  ERR " + e.message); });
  await p.addInitScript(() => { localStorage.setItem("tmb:settings", JSON.stringify({ preset: 2 })); window.LINKS = 0; const P = WebGL2RenderingContext.prototype, l = P.linkProgram; P.linkProgram = function (x) { window.LINKS++; return l.call(this, x); }; });
  const run = async (name, n, draw, worst, each, may) => {
    const r = await p.evaluate(async ([n, draw, each]) => { const f = each && eval(each), l = [], L = LINKS; for (let i = 0; i < n; i++) { const t = performance.now(); if (f) f(i); TMB.S.blind = !draw; TMB.step(1 / 60); l.push(performance.now() - t); await new Promise((r) => setTimeout(r, draw ? 1 : 8)); } return { l, links: LINKS - L }; }, [n, draw, each && String(each)]);
    const s = r.l.slice().sort((a, b) => a - b), ok = (may || r.links === 0) && s.at(-1) < worst; if (!ok) bad++; say.push(`  ${ok ? "ok  " : "FAIL"} ${name}: ${r.links} shaders, middle ${s[n >> 1].toFixed(1)} ms, worst ${s.at(-1).toFixed(1)} ms (allowed ${worst})`); };
  const busy = () => p.waitForFunction("!TMB.S.busy", null, { timeout: 60000 });
  try {
    await p.goto(`http://localhost:${srv.address().port}/?nosw`); await p.waitForFunction("window.TMB && !document.getElementById('loading')", null, { timeout: 90000 }); await p.evaluate(() => { TMB.S.byHand = true; }); if (what === "title") await run("the title (its shaders are for later, and made on the side)", 40, true, 150, null, true);
    await p.evaluate(() => { TMB.newGame(2, "T", { body: 0.7, skin: 1, hair: 4, hairCol: 3, eye: 4, tall: 1 }); }); await p.waitForFunction("TMB.S.mode === 'scene' && !TMB.S.busy", null, { timeout: 60000 }); if (what === "title") await run("the telling", 40, true, 150);
    if (what === "tale") {
      const r = await p.evaluate(async () => {
        const { S, story, gfx } = TMB, out = []; S.byHand = false; let at = null, cur = null, t0 = performance.now(); S.slow = 2.5;
        const there = () => gfx.scene.children.filter((o) => o.userData.group && o.userData.group.shown && o.visible);
        while (out.length < 4 && performance.now() - t0 < 60000) { await new Promise((r) => requestAnimationFrame(r)); const now = performance.now(); if (story.showing() !== at) { at = story.showing(); out.push(cur = { at: now, dark: 0, late: 0, had: null }); }
          if (S.busy || story.fadeOf() > 0.98) continue; if (!cur.had) { cur.dark = Math.round(now - cur.at); cur.up = now; cur.had = new Set(there()); cur.n = cur.had.size; } else if (now - cur.up < 800) for (const o of there()) if (!cur.had.has(o)) { cur.had.add(o); cur.late++; } }
        S.slow = 1; S.byHand = true; return out.slice(0, 3).map((c) => [c.n, c.late, c.dark]); });
      r.forEach(([n, late, dark], i) => { const ok = n > 40 && !late; if (!ok) bad++; say.push(`  ${ok ? "ok  " : "FAIL"} place ${i + 1}: ${n} pieces of the place there as the dark lifts, ${late} late, ${dark} ms of dark`); }); if (r.length < 3) { bad++; say.push("  FAIL the telling got no further than place " + r.length); }
    }
    await p.evaluate(() => TMB.story.skip()); for (let i = 0; i < 200 && await p.evaluate(() => TMB.S.mode !== "play" || TMB.S.busy); i++) { await p.evaluate(() => { TMB.S.blind = true; TMB.step(0.033); }); await p.waitForTimeout(20); } await p.evaluate(() => TMB.story.finish(true));
    if (what === "title") await run("the first village, drawn", 40, true, 150);
    if (["corrin", "a_ring", "merrow"].includes(what)) { await p.evaluate(async (id) => { const q = (await import("./js/world/geo.js")).placeById[id]; TMB.travel({ id, x: q.x, z: q.z, y: 0 }, 0, "stone"); }, what); await busy(); const ms = await p.evaluate(() => TMB.S.rehearsed); await run(what + ", drawn", 25, true, 150); await run(what + ", sums only", 250, false, 40); say.push(`       ${ms} ms behind the curtain`); }
    if (what === "wild") { await p.evaluate(() => { TMB.S.noWild = false; }); await run("open country at a gallop, sums only", 1000, false, 45, (i) => { const m = TMB.S.me; m.x += 0.35; m.z += 0.12; m.y = TMB.terrain.height(m.x, m.z); m.vy = 0; m.hp = m.maxHp; }); }
    if (what === "fight") { await p.evaluate(() => { TMB.S.noWild = true; TMB.foes.clearAll(); }); await run("eight sorts of enemy, drawn", 70, true, 150, (i) => { const m = TMB.S.me; m.hp = m.maxHp; if (i % 8 === 3) TMB.foes.spawn(["wolf", "goblin", "bandit", "slime", "stoneTitan", "wraith", "hollow", "spider"][(i >> 3) % 8], m.x + 3, m.z - 9, 1, {}).st.stun = 9; }); await p.evaluate(() => TMB.foes.clearAll()); await run("spells, drawn", 80, true, 150, (i) => { TMB.S.me.mana = 100; if (i % 25 === 3) TMB.H.useHand("off"); if (i % 25 === 12) { const { H, I } = TMB; H.hero.hot[0] = I.scriptOf(["vigour", "quench", "gust", "mending", "lantern", "fireball"][(i / 25 | 0) % 6]); H.refresh(true); } if (i % 25 === 16) TMB.H.useHand("main"); }); }
  } catch (e) { bad++; say.push("  FAIL " + what + ": " + e.message.split("\n")[0]); } await b.close(); console.log(what + "\n" + say.join("\n"));
}
const q = list.slice(); await Promise.all([0, 1].map(async () => { while (q.length) await one(q.shift()); })); srv.close(); console.log(bad ? bad + " wrong" : "smooth"); process.exit(bad ? 1 : 0);
