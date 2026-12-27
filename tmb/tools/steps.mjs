#!/usr/bin/env node
/* steps.mjs — where feet go: node tools/steps.mjs [--shots dir].
 *
 * A person and a wolf are walked, run and turned on the spot over a floor, stairs, rough ground and a hill, first as they are animated and then with js/anim/step.js choosing their
 * footing. Written down: how fast a foot that is on the ground slides over it, how deep one goes into it, how far one that stands is from it, and what it costs. --shots: a strip of each on the stairs.
 * Then a man's walk and a woman's, slow to flat out, on the flat and up and down hills as steep as can be stood on: each foot keeps to its own side, is on the hill and not in it, and no leg is pulled straight to reach it.
 * The world here is a sum, so nothing is waited for; the server is tools/cuts.mjs's. */
import { createRequire } from "node:module"; import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright"), root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), T = { ".js": "text/javascript", ".html": "text/html", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp" }, at = process.argv.indexOf("--shots"), shots = at > 0 ? process.argv[at + 1] : null;
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split("?")[0]); if (p.endsWith("/")) p += "index.html"; const f = path.join(root, p); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "content-type": T[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); }).listen(0);
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), p = await b.newPage({ viewport: { width: 320, height: 240 } }); let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? "  ok   " : "  FAIL ") + m); }; p.on("pageerror", (e) => { bad++; console.log("  ERR " + e.message + String(e.stack).split("\n")[1]); });
await p.goto(`http://localhost:${srv.address().port}/?nosw`); await p.waitForFunction("window.TMB && !document.getElementById('loading')", null, { timeout: 60000 }); await p.evaluate(() => { TMB.S.byHand = true; });
await p.evaluate(async () => {
  const S = TMB.S, P = await import("./js/pose.js"), PE = await import("./js/people.js"), BE = await import("./js/beasts.js"), FL = await import("./js/flesh.js"), RE = await import("./js/anim/react.js"), ST = await import("./js/anim/step.js"), M = await import("./js/moves.js"), THREE = await import("./vendor/three.module.min.js").catch(() => null); await M.load();
  const LANDS = { flat: () => 0, stairs: (x, z) => Math.floor(-z / 0.36) * 0.15, rough: (x, z) => 0.07 * Math.sin(x * 4) + 0.09 * Math.sin(z * 3.1), hill: (x, z) => -z * 0.35, up: (x, z) => -z * 0.95, down: (x, z) => z * 0.95 };
  const world = (land) => { const H = LANDS[land]; RE.setWorld({ height: H, ray(x0, y0, z0, x1, y1, z1, t) { t.startsolid = false; t.fraction = 1; const h = H(x0, z0); if (y0 < h) { t.startsolid = true; return; } if (y1 < h) { t.fraction = (y0 - h) / (y0 - y1); t.x = x0; t.z = z0; t.y = h; const e = 0.02, a = land === "stairs" ? 0 : (H(x0 + e, z0) - H(x0 - e, z0)) / (2 * e), c = land === "stairs" ? 0 : (H(x0, z0 + e) - H(x0, z0 - e)) / (2 * e), l = Math.hypot(a, 1, c); t.nx = -a / l; t.ny = 1 / l; t.nz = -c / l; } } }); return H; };
  window.SP = (land, who, sp, feet, push) => {
    const H = world(land); RE.ENV.feet = () => (feet ? 99 : 0); const man = who !== "wolf", f = man ? PE.makeFigure(PE.lookFor(11), {}, {}) : BE.makeBeast("wolf", {}), A = FL.bodyOf(f), L = ST.legsOf(A); let slide = 0, n = 0, deep = 0, gap = 0, m = 0, last = null, was = null, jump = 0, z = 0, yaw = 0, y = H(0, 0), ms = 0; const V = f.root.position.clone();
    for (let i = 0; i < 300; i++) {
      S.time += 1 / 60; z -= sp / 60; if (who === "turn") yaw += 1.2 / 60; y += (H(0, z) - y) * 0.25; f.root.position.set(0, y, z); f.root.rotation.y = yaw; S.cam.x = 0; S.cam.y = y; S.cam.z = z + 3; if (push && i === 150) { f.hitN = (f.hitN || 0) + 1; f.hitP = 1; f.hitA = 1.57; f.hitY = 1.2; } const st = { speed: sp, fwd: 1, ground: true, vy: 0, wind: 0 }, t0 = performance.now(); if (man) P.pose(f, st, 1 / 60); else BE.poseBeast(f, st, 1 / 60); ms += performance.now() - t0; f.root.updateMatrixWorld(true);
      const now = L.map((l) => { f.bones[l.b].localToWorld(V.set(...l.end)); return [V.x, V.y - l.rest[1] * f.scale - H(V.x, V.z), V.z]; }), qs = L.map((l) => f.bones[l.b].quaternion.clone()); if (was && i > 60) qs.forEach((q, j) => { jump = Math.max(jump, q.angleTo(was[j])); }); was = qs;
      if (last && i > 90) { const v = now.map((q, j) => Math.hypot(q[0] - last[j][0], q[2] - last[j][2]) * 60), s = v.indexOf(Math.min(...v)); /* whichever foot is most at rest is the one it stands on */ slide += v[s]; n++; gap += Math.abs(now[s][1]); m++; for (const q of now) deep = Math.min(deep, q[1]); } last = now;
    }
    const o = { slide: slide / n, deep, gap: gap / m, jump, steps: f.flesh && f.flesh.feet ? f.flesh.feet.steps : 0, us: ms / 300 * 1000 }; f.dispose(); return o;
  }; void THREE;
  window.WALK = (land, sex, sp) => { const H = world(land); RE.ENV.feet = () => 99; const f = PE.makeFigure(Object.assign(PE.lookFor(11), { sex, body: sex ? 0.75 : 0.25, tall: 1 }), {}, {}), L = ST.legsOf(FL.bodyOf(f)), V = f.root.position.clone(), W = V.clone(); let z = 0, side = 9, deep = 9, most = 0; const wide = [[9, -9], [9, -9]], span = (w, x) => { w[0] = Math.min(w[0], x); w[1] = Math.max(w[1], x); }; f.root.rotation.y = 0;
    for (let i = 0; i < 240; i++) { S.time += 1 / 60; z -= sp / 60; f.root.position.set(0, H(0, z), z); S.cam.x = 0; S.cam.y = H(0, z); S.cam.z = z + 3; P.pose(f, { speed: sp, fwd: 1, ground: true, vy: 0, wind: 0, hold: "sword" }, 1 / 60); f.root.updateMatrixWorld(true); if (i < 90) continue; for (const l of L) { f.bones[l.f].getWorldPosition(V); f.bones[l.i].getWorldPosition(W); side = Math.min(side, V.x * Math.sign(l.rest[0])); deep = Math.min(deep, V.y - l.rest[1] * f.scale - H(V.x, V.z)); most = Math.max(most, V.distanceTo(W) / (l.l1 + l.l2) / f.scale); const m = Math.sign(l.rest[0]); span(wide[1], V.x * m); f.bones[l.b].getWorldPosition(V); span(wide[0], V.x * m); } } f.dispose(); return { side, deep, most, splay: wide[0][1] - wide[0][0], kick: wide[1][1] - wide[1][0] }; };
});
const all = await p.evaluate(() => { for (let i = 0; i < 2; i++) { SP("flat", "man", 1.5, 1); SP("flat", "wolf", 2, 1); } const o = []; for (const land of ["flat", "stairs", "rough", "hill"]) for (const [who, sp] of [["man", 1.5], ["man", 4.5], ["turn", 0], ["wolf", 2], ["wolf", 6]]) o.push([land, who, sp, SP(land, who, sp, 0), SP(land, who, sp, 1)]); return o; });
console.log("                     slides m/s    off the ground m   deepest m      us (before, after)"); const f = (v, n = 2) => v.toFixed(n).padStart(5); for (const [land, who, sp, a, c] of all) ok(c.gap < Math.max(0.1, a.gap * 1.8) && c.deep > (who === "wolf" ? -0.35 : -0.18) && c.slide <= Math.max(0.3, a.slide * 1.05, who === "wolf" ? 0 : sp * 0.37 /* 1.67 at a run, where it used to be 1.8: the drawn stride has got so much straighter that it is hard to better */) && c.jump < Math.max(0.62, a.jump * 1.2), `${land.padEnd(7)}${who.padEnd(5)}${String(sp).padEnd(4)} ${f(a.slide)} ${f(c.slide)}   ${f(a.gap)} ${f(c.gap)}      ${f(a.deep)} ${f(c.deep)}   ${f(a.us, 0)} ${f(c.us, 0)}   ${c.steps} chosen, ${f(a.jump)} ${f(c.jump)} rad a frame`);
/* Whose feet are whose. The hips turn with the stride, a woman's most, and the foot in front went with them: it came down on the other one's side and was held there. Then only the foot was put right, and at a run the knee was thrown out to the side and the foot after it. */
for (const [c, m] of await p.evaluate(() => { const o = []; for (const land of ["flat", "hill", "up", "down"]) for (const sex of [0, 1]) for (const sp of [1.2, 2.3, 3.2, 5.4, 7.4, 9]) { const r = WALK(land, sex, sp); o.push([r.side > 0.01 && r.splay < 0.075 && r.kick < 0.075 /* a foot goes straight back and straight on, and does not draw a V */ && r.deep > -0.12 && r.most < 0.995, `${land.padEnd(5)}${sex ? "woman" : "man  "} ${sp} m/s: ${r.side.toFixed(2)} m to its own side at least, ${r.deep.toFixed(2)} m at the deepest, a leg ${(r.most * 100).toFixed(0)}% straight at most, knees ${r.splay.toFixed(2)} and feet ${r.kick.toFixed(2)} from side to side`]); } return o; })) ok(c, m);
/* Somebody short goes as fast as anybody, in the same number of steps, and hops what is over. */
for (const [c, m] of await p.evaluate(async () => { const S = TMB.S, P = await import("./js/pose.js"), PE = await import("./js/people.js"), RE = await import("./js/anim/react.js"), o = []; RE.setWorld({ height: () => 0, ray(x0, y0, z0, x1, y1, z1, t) { t.startsolid = y0 < 0; t.fraction = 1; if (y0 >= 0 && y1 < 0) { t.fraction = y0 / (y0 - y1); t.x = x0; t.z = z0; t.y = 0; t.nx = t.nz = 0; t.ny = 1; } } }); const go = (tall, sp) => { const f = PE.makeFigure(Object.assign(PE.lookFor(11), { tall }), {}, {}); let n = 0, hi = -9, lo = 9; for (let i = 0; i < 720; i++) { S.time += 1 / 60; f.root.position.z = -i * sp / 60; S.cam.x = 0; S.cam.y = 1; S.cam.z = f.root.position.z + 3; f.footfall = 0; P.pose(f, { speed: sp, fwd: 1, ground: true, vy: 0, wind: 0 }, 1 / 60); if (i < 120) continue; if (f.footfall) n++; const y = f.bones[0].position.y * f.scale; hi = Math.max(hi, y); lo = Math.min(lo, y); } f.dispose(); return [n / 10, hi - lo]; };
  for (const sp of [1.5, 3.2, 5.4, 8.5]) { const a = go(1, sp), b = go(0.66, sp); o.push([Math.abs(a[0] - b[0]) < 0.3 && b[1] > 0.012 && b[1] < 0.2, `a child at ${sp} m/s takes ${b[0].toFixed(1)} steps a second, and a grown man ${a[0].toFixed(1)}; and goes up and down ${(b[1] * 100).toFixed(1)} cm`]); } return o; })) ok(c, m);
/* At a constant speed the distance between steps must be independent of
   the display refresh rate. A sidestep shouldn't also walk forward. */
for (const [c, m] of await p.evaluate(async () => {
  const { S } = TMB, { pose } = await import("./js/pose.js"), PE = await import("./js/people.js");
  const out = [], counts = [];
  for (const [fwd, side, speed] of [[1, 0, 1.5], [1, 0, 3.2], [1, 0, 5.4], [1, 0, 8.5], [-1, 0, 1.5], [0, 1, 1.5], [0, -1, 1.5]]) {
    const steps = [];
    for (const fps of [30, 60, 120]) {
      const f = PE.makeFigure(PE.defaultLook(), {}), dt = 1 / fps, v = f.root.position.clone();
      pose(f, { speed: 0, ground: true }, dt); f.anim.ph = 0.1;
      let count = 0, last = 0, low = Infinity, high = -Infinity, alternate = true;
      for (let i = 0; i < fps * 5; i++) {
        S.time += dt;
        f.root.position.set(side * i * speed * dt, 0, -fwd * i * speed * dt);
        Object.assign(S.cam, { x: f.root.position.x, y: 1, z: f.root.position.z + 3 });
        f.footfall = 0;
        pose(f, { speed, fwd, side, ground: true }, dt);
        if (i < fps) continue;
        if (f.footfall) { if (f.footfall === last) alternate = false; last = f.footfall; count++; }
        if (side) {
          f.bones[PE.B.footL].getWorldPosition(v);
          low = Math.min(low, v.z); high = Math.max(high, v.z);
        }
      }
      if (side) out.push([high - low < 0.11, "side " + side + " at " + fps + " fps, fore-aft travel " + (high - low).toFixed(3) + " m"]);
      steps.push(alternate ? count : -1);
      f.dispose();
    }
    counts.push(steps[1]);
    out.push([Math.min(...steps) > 0 && Math.max(...steps) - Math.min(...steps) <= 1, "steps over four seconds at " + speed + " m/s, 30/60/120 fps: " + steps.join("/")]);
  }
  out.push([counts.slice(1, 4).every((n, i) => n > counts[i]), "cadence increases from a walk through a jog to a sprint"]);
  return out;
})) ok(c, m);
/* The short dash, each way, out of standing and out of a run and on into a run: not through the ground, never the same pose for long, no limb jumps on the way in or out, and the run after it begins on the foot that was coming down. */
for (const [c, m] of await p.evaluate(async () => {
  const S = TMB.S, P = await import("./js/pose.js"), PE = await import("./js/people.js"), RE = await import("./js/anim/react.js"), o = []; RE.setWorld({ height: () => 0, ray(x0, y0, z0, x1, y1, z1, t) { t.startsolid = y0 < 0; t.fraction = 1; if (y0 >= 0 && y1 < 0) { t.fraction = y0 / (y0 - y1); t.x = x0; t.z = z0; t.y = 0; t.nx = t.nz = 0; t.ny = 1; } } });
  for (const [n, x, z] of [["on", 0, 1], ["back", 0, -1], ["right", 1, 0], ["left", -1, 0]]) for (const [from, to] of [[0, 0], [8.5, 8.5], [0, 8.5]]) {
    const f = PE.makeFigure(PE.lookFor(11), {}, {}), V = f.root.position.clone(); let Z = 0, X = 0, low = 9, jump = 0, at = "", was = null, dull = 0, worst = 0, first = null; for (let i = 0; i < 110; i++) { const k = (i - 60) / 60, u = k / 0.34, on = u >= 0 && u < 1, sp = on ? 16 : k < 0 ? from : to; S.time += 1 / 60; Z -= (on ? 16 * z : sp) / 60; X += (on ? 16 * x : 0) / 60; f.root.position.set(X, 0, Z); S.cam.x = X; S.cam.y = 1; S.cam.z = Z + 3; P.pose(f, { speed: sp, fwd: on ? z : 1, side: on ? x : 0, ground: true, vy: 0, wind: 0, step: on ? { u, x, z } : null }, 1 / 60); f.root.updateMatrixWorld(true); const q = f.bones.slice(0, 17).map((b) => b.quaternion.clone());
      if (on) for (const j of [13, 16]) low = Math.min(low, V.setFromMatrixPosition(f.bones[j].matrixWorld).y); if (was && i > 58) { let m = 0; q.forEach((v, j) => { const d = v.angleTo(was[j]); if (d > jump) { jump = d; at = PE.BONES[j] + " " + k.toFixed(2); } m = Math.max(m, d); }); if (on && u < 0.9) { dull = m < 0.02 ? dull + 1 : 0; worst = Math.max(worst, dull); } } if (k >= 0.34 && first == null) first = f.anim.ph; was = q; }
    o.push([low > 0.05 && jump < 0.75 && worst < 4, `dash ${n}, ${from} to ${to} m/s: feet no lower than ${low.toFixed(2)}, at most ${jump.toFixed(2)} rad a frame (${at}), still for ${worst} frames, stride goes on at ${first.toFixed(2)}`]); f.dispose(); } return o; })) ok(c, m);
await b.close(); srv.close(); console.log(bad ? bad + " bad" : "0 bad"); process.exit(bad ? 1 : 0);
