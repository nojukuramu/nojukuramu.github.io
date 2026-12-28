#!/usr/bin/env node
/* looks.mjs — how you look, turned every way it goes: node tools/looks.mjs [--shots folder]
 *
 * Without a browser: every dial at both ends on every sort of body leaves a number where there was a number, a shut eye still shut, a child plain, and comes back the same from a save. In one: the
 * page that sets them, tab by tab, and a sheet of faces and bodies to look at. The harness's shape is pane.mjs's. */
import { createRequire } from "node:module"; import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url"; import * as K from "../js/looks.js";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), si = process.argv.indexOf("--shots"), shots = si < 0 ? null : process.argv[si + 1], sums = process.argv.includes("--sums"); let bad = 0, good = 0; const ok = (c, m) => { c ? good++ : bad++; if (!c || !/^\./.test(m)) console.log((c ? "  ok   " : "  FAIL ") + m); };

/* ---------------- sums ---------------- */
{ const ids = Object.keys(K.DIAL); ok(new Set(ids).size === ids.length && ids.length > 50, ids.length + " dials, each with a name of its own"); const worst = {};
  for (const [, name, l] of [...K.BROAD, ...K.BROAD_FACE].map((q) => [0, q[1], q[4]])) for (const k in l) if (!K.DIAL[k]) worst[name + "." + k] = 1; for (const [n, l] of [...K.SHAPES, ...K.FACES]) for (const k in l) if (!K.DIAL[k] || !(K.BODY_DIALS.has(k) || K.FACE_DIALS.has(k) || k === "iris")) worst[n + "." + k] = 1; ok(!Object.keys(worst).length, "whole shapes and broad sliders push dials that are there " + Object.keys(worst));
  for (const [, n, , , w] of K.BROAD) { const f = {}; K.set(f, Object.keys(w)[0], 0.4); const was = K.broadOf(f, w); K.push(f, w, 0.5); ok(Math.abs(K.broadOf(f, w) - 0.5) < 0.12 && was > 0, ". " + n + " goes where it is put, from where the dials are"); K.push(f, w, was); ok(Math.abs(f[Object.keys(w)[0]] - 0.4) < 0.06, ". and gives back what was set by hand"); }
  for (const k of ["bustW", "bustFull", "handW", "footW", "jawAngle", "smile", "arch", "tipAngle"]) {
    const f = K.set({}, k, 0.01);
    ok(K.cleanFine(JSON.parse(JSON.stringify({ f }))).f[k] === 0.01, ". " + k + " keeps a single step through a save");
    K.set(f, k, 0);
    ok(!(k in f), ". " + k + " resets to the original model");
  }
  for (const [k, x, y] of [["bustW", 0.085, 1.258], ["bustFull", 0.052, 1.31]]) {
    const depth = (v) => K.trunkOf({ [k]: v }, 1, true)(x, y, -0.09, [])[2];
    ok(depth(-1) > -0.09 && depth(1) < -0.09, k + " changes the profile independently of size");
  }
  ok(!K.trunkOf({ bustW: 1, bustFull: 1 }, 0, true), "new contour controls leave small bodies unchanged");
  const c = K.cleanFine({ f: { bust: 99, nose: 3, pupilK: 2.4, jaw: NaN, __proto__: { hip: 1 }, constructor: 1 }, c: { eyeR: 0x1ffffff, bogus: 1, lip: "red" } }); ok(c.f.bust === 1 && c.f.pupilK === 2 && Object.keys(c.f).length === 2 && c.c.eyeR === 0xffffff && Object.keys(c.c).length === 1, "what comes from outside is cut to size: " + JSON.stringify(c)); ok(JSON.stringify(K.cleanFine(JSON.parse(JSON.stringify(c)))) === JSON.stringify(c), "and comes back from a save as it went in"); ok(K.trunkOf({ bust: 1, seat: 1, bustGap: 1 }, 0, true) === null, "a small body is drawn plain, whatever its dials say");
}
{ const j = JSON.parse(fs.readFileSync(path.join(root, "assets/models/people.json"))), buf = fs.readFileSync(path.join(root, "assets/models/people.bin")), b = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), sc = j.scale / 32767;
  for (const w of ["F", "M"]) { const e = j.parts["face" + w], P = new Int16Array(b, e.p, e.v * 3), d = new Uint8Array(b, e.d, e.v * 2), t = new Uint16Array(b, e.t, e.v * 2), bl = new Int16Array(b, e.tg[0], e.v * 3), ix = new Uint16Array(b, e.l0, e.i0); let far = 0, nan = 0, fold = [];
    const area = (Q, k) => { const [x, y, z] = [ix[k], ix[k + 1], ix[k + 2]].map((i) => Q.slice(i * 3, i * 3 + 3)), u = y.map((v, i) => v - x[i]), v = z.map((q, i) => q - x[i]); return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; }, rest = Float64Array.from(P, (v) => v * sc);
    const gl = (i) => d[i * 2] === 0 && t[i * 2 + 1] / 65535 > 0.8213 && t[i * 2 + 1] / 65535 < 0.8652 && t[i * 2] / 65535 < 0.8642; for (const k of K.FACE_KEYS) for (const v of [K.DIAL[k].lo, K.DIAL[k].hi]) { if (!v) continue; const f = { [k]: v }, bend = K.faceBend(f, w), Q = new Float64Array(rest.length), p = [0, 0, 0]; let n = 0; for (let i = 0; i < e.v; i++) { for (let c = 0; c < 3; c++) p[c] = rest[i * 3 + c]; bend(p, d[i * 2], gl(i)); for (let c = 0; c < 3; c++) { Q[i * 3 + c] = p[c]; if (!Number.isFinite(p[c])) nan++; } far = Math.max(far, Math.hypot(...[0, 1, 2].map((c) => Q[i * 3 + c] - rest[i * 3 + c]))); } for (let q = 0; q < e.skin; q += 3) { const A = area(rest, q), B = area(Q, q), dot = A[0] * B[0] + A[1] * B[1] + A[2] * B[2]; if (dot < 0 && Math.hypot(...A) > 2e-6) n++; } if (n > 3) fold.push(k + " " + v + ": " + n); }
    ok(!nan && far < 0.05, `${w}: no face goes further than ${(far * 100).toFixed(1)} cm`); ok(!fold.length, `${w}: and no skin is turned inside out ${fold}`);
    { const f = { eye: 1, eyeH: 1, eyeTilt: 0.7, eyeGap: 1 }, bend = K.faceBend(f, w); let gap = 0, was = 0; const col = (shut, B) => { const l = { u: 9, d: -9 }; for (let i = 0; i < e.v; i++) if (d[i * 2] === 4) { const p = [0, 1, 2].map((c) => rest[i * 3 + c] + (shut ? bl[i * 3 + c] / 32767 * 0.1 : 0)); if (B) bend(p, 4, false); l.u = Math.min(l.u, p[1]); l.d = Math.max(l.d, p[1]); } return l.d - l.u; }; was = col(true, false) / col(false, false); gap = col(true, true) / col(false, true); ok(Math.abs(gap - was) < 0.12, `${w}: a larger eye shuts as far as it did: ${was.toFixed(2)} and ${gap.toFixed(2)}`); }
    const body = j.bodies[w], bendLimb = K.limbBend(body, [1, 1, 1, 1]);
    for (const bone of [5, 6, 8, 9, 11, 12, 14, 15]) {
      const a = body.J[bone], b = body.J[bone + 1];
      const delta = (t, weight) => {
        const p = a.map((x, c) => x + (b[c] - x) * t);
        p[2] += 0.04;
        const start = p.slice();
        bendLimb(p, 0, [bone, 0, 0, 0], [weight, 0, 0, 0]);
        return Math.hypot(...p.map((x, c) => x - start[c]));
      };
      ok(delta(0.4, 1) > 0.003 && delta(0.4, 0) === 0 && delta(0.01, 1) < 0.0001 && delta(0.99, 1) < 0.0001,
        ". " + w + " muscle tapers toward both joints on bone " + bone);
    }
    const T = j.bodies[w].trunk; for (const f of [{ bust: 1 }, { bust: -1 }, { belly: 1 }, { belly: -1 }, { seat: 1 }, { bust: 1, belly: 1, seat: 1, bustUp: 1, bustGap: 1, bustW: 1, bustFull: 1 }, { bust: 1, bustW: -1, bustFull: -1, bustUp: -1, bustGap: -1 }]) { const g = K.girthOf(K.trunkOf(f, 1, w === "F"), T); let lo = 9, hi = 0; g.r.forEach((r, i) => r.forEach((v, q) => { const k = v / T.r[i][q]; lo = Math.min(lo, k); hi = Math.max(hi, k); })); ok(lo > 0.65 && hi < 1.75, `. ${w} ${JSON.stringify(f)}: ${lo.toFixed(2)} to ${hi.toFixed(2)} of what it was`); } }
}
const profiles = K.CUTS.map(({ name, base }, index) => {
  const points = [[.04,.22,0], [.06,.1,-.12], [.08,-.12,.08]];
  for (const edge of [-1, 1]) {
    const f = {};
    for (const d of K.FINE.find(g => g[0] === "hair")[2]) K.set(f, d.id, edge);
    const bend = K.hairBend(f, index + 8);
    ok(points.every(p => bend([...p]).every(Number.isFinite)), ". " + name + " at " + edge);
  }
  return JSON.stringify([base, points.map(K.hairBend({}, index + 8))]);
});
ok(new Set(profiles).size === profiles.length, "new cuts have distinct profiles");
if (sums) { console.log(`${good} good, ${bad} bad`); process.exit(bad ? 1 : 0); }

/* ---------------- the page, and a sheet ---------------- */
const { chromium } = createRequire(import.meta.url)("playwright"), TYPES = { ".js": "text/javascript", ".html": "text/html", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp", ".mp3": "audio/mpeg", ".png": "image/png", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split("?")[0]); if (p.endsWith("/")) p += "index.html"; const f = path.join(root, p); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); }).listen(0);
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), p = await b.newPage({ viewport: { width: 1100, height: 700 } }); p.on("pageerror", (e) => ok(false, e.message)); p.on("console", (m) => { if (m.type() === "error" && !/404|favicon/.test(m.text())) ok(false, m.text().slice(0, 500)); if (/no doll/.test(m.text()) || /\[tmb\]/.test(m.text())) ok(false, m.text()); });
await p.addInitScript(() => { localStorage.setItem("tmb:settings", JSON.stringify({ preset: 1 })); localStorage.setItem("tmb:debug", "1"); }); await p.goto(`http://localhost:${srv.address().port}/?nosw`); await p.waitForFunction("window.TMB && !document.getElementById('loading')", null, { timeout: 90000 });
const shot = async (n) => { if (shots) await p.screenshot({ path: path.join(shots, "looks-" + n + ".png") }); };
await p.evaluate(() => { TMB.S.byHand = true; TMB.menus.open("create", 2); }); for (const t of ["You", "Body", "Face", "Eyes", "Hair"]) { await p.locator(".looktabs button", { hasText: t }).click(); await p.waitForTimeout(1500); await shot(t.toLowerCase()); }
await p.locator(".looktabs button", { hasText: "Eyes" }).click(); await p.locator(".rgb summary").first().click(); await p.locator(".rgb[open] input[type=range]").first().fill("250"); await p.locator(".rgb[open] input.hex").first().fill("#12ab9f"); ok(await p.locator(".rgb[open] summary small").first().textContent() === "#12ab9f", "a colour is taken by its number"); ok(await p.locator(".rgb[open] output").first().textContent() === "18", "and the strips go to it");
await p.locator(".looktabs button", { hasText: "Body" }).click(); await p.locator(".shapes button", { hasText: "Curvy" }).click(); await p.locator(".fineGroup summary", { hasText: "Trunk" }).click(); ok(/\+60/.test(await p.locator(".set.fine", { hasText: "Bust size" }).locator("output").textContent()), "a whole shape turns the dials under it"); await p.waitForTimeout(600); await shot("turned");
const width = p.getByRole("slider", { name: "Bust width", exact: true });
await width.fill("0.01");
ok(await width.getAttribute("aria-valuetext") === "+1", "fine sliders can move a single step from neutral");
await p.getByRole("button", { name: "Put bust width back" }).click();
ok(+await width.inputValue() === 0, "reset restores the neutral width");
if (shots) { const url = await p.evaluate(async () => {
  const P = await import("./js/people.js"), st = await import("./js/ui/stage.js"), { pose } = await import("./js/pose.js"), K = await import("./js/looks.js"), H = TMB.H, I = TMB.I, W = 240, T = 300, c = document.createElement("canvas"), one = document.createElement("canvas"), x = c.getContext("2d"); one.width = W; one.height = T; const L = [], add = (name, sex, f, col, o) => L.push([name, Object.assign(P.defaultLook(), { sex, body: P.BODY[sex], hair: sex ? 2 : 5, hairCol: sex ? 5 : 1, f, c: col || {} }, o), o?.near || 0]);
  P.HAIR_STYLES.forEach((name, hair) => add(name, 1, { pupilK: hair % K.DIAL.pupilK.of.length }, {}, { hair, near: 2 }));
  for (const [n, f] of K.FACES) { add(n, 1, f, {}, { near: 1 }); add(n, 0, f, {}, { near: 1 }); } add("Slit", 1, { pupilK: 2, innerK: 1, ring: 1 }, { eyeR: 0x20c070, eyeL: 0x20c070, inner: 0xffd030 }, { near: 1 }); add("Star", 1, { pupilK: 3, iris: 1, glow: 1 }, { eyeR: 0xff50b0, eyeL: 0x4080ff, pupil: 0xffffff }, { near: 1 }); add("Heart", 1, { pupilK: 4, iris: 1, pupil: 1 }, { eyeR: 0xc060ff, eyeL: 0xc060ff, pupil: 0xff3060 }, { near: 1 }); add("Painted", 1, { lip: 1, lipF: 1, blush: 1, freck: 1, tipK: 0.7, lash: 1 }, { lip: 0xb01838, tip: 0x40e0ff }, { near: 1, hair: 3 }); add("Night", 0, { innerK: 1 }, { eyeR: 0xff2020, eyeL: 0xff2020, white: 0x181018, skin: 0x8a7fb0, hair: 0xf4f4ff }, { near: 1 });
  for (const [n, f] of K.SHAPES) { add(n, 1, f); add(n, 0, f); } add("All up", 1, Object.fromEntries([...K.BODY_DIALS].map((k) => [k, 1]))); add("All down", 1, Object.fromEntries([...K.BODY_DIALS].map((k) => [k, -1]))); add("All up", 0, Object.fromEntries([...K.BODY_DIALS].map((k) => [k, 1]))); add("Child", 1, Object.fromEntries([...K.BODY_DIALS].map((k) => [k, 1])), {}, { tall: 0.66 });
  const n = 9; c.width = W * n; c.height = T * Math.ceil(L.length / n); x.fillStyle = "#6c6478"; x.fillRect(0, 0, c.width, c.height); x.font = "bold 18px sans-serif"; L.forEach(([name, l, near], i) => { const F = P.makeFigure(P.cleanLook(l), near ? {} : H.outfit(i % 4 < 2 ? I.starter() : { chest: I.make("mail_chest", 2, 0), feet: I.make("mail_feet", 2, 0), hands: I.make("mail_hands", 2, 0) })); for (let q = 0; q < 12; q++) pose(F, { speed: 0, ground: true, wind: 0 }, 0.03); F.root.updateMatrixWorld(true); st.still(F.root, one, near ? 0.3 : 0.55, near === 2 ? 0.87 : near ? 0.5 : 2.2, F, near === 2 ? 1.51 * F.scale : near ? 1.58 * F.scale : 0.95); const X = i % n * W, Y = Math.floor(i / n) * T; x.drawImage(one, X, Y); x.fillStyle = "#fff"; x.fillText(name, X + 8, Y + 22); F.dispose(); }); return c.toDataURL("image/png"); });
  fs.writeFileSync(path.join(shots, "looks-sheet.png"), Buffer.from(url.split(",")[1], "base64")); }
await b.close(); srv.close(); console.log(`${good} good, ${bad} bad`); process.exit(bad ? 1 : 0);
