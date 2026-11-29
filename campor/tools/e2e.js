#!/usr/bin/env node
/* ============================================================
   Campor — the app in a real browser
   `node tools/e2e.js [photo.jpg]`   (from campor/; needs Playwright)

   Serves the repository, opens /campor/ in Chromium with a fake camera,
   and checks the whole pipe: the depth model loads and answers, the
   person finder loads, frames render, the views, zoom and tap-to-focus
   change what they should, and the shutter makes a JPEG. With a photo
   argument, it also opens that photo as the source and saves the shot
   next to it as <photo>.campor.jpg, to look at.

   Software GL is slow: give it a few minutes.
   ============================================================ */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const REPO = path.join(__dirname, "..", "..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png", ".wasm": "application/wasm", ".onnx": "application/octet-stream", ".tflite": "application/octet-stream" };

const failures = [];
function check(name, cond, detail) {
  process.stdout.write("  " + String.fromCodePoint(cond ? 0x2713 : 0x2717) + " " + name + (cond || !detail ? "" : " - " + detail) + "\n");
  if (!cond) failures.push(name);
}

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split("?")[0]);
  if (p.endsWith("/")) p += "index.html";
  const file = path.join(REPO, p);
  if (!file.startsWith(REPO) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "content-length": fs.statSync(file).size });
  fs.createReadStream(file).pipe(res);
});

(async () => {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = "http://127.0.0.1:" + server.address().port + "/campor/";
  const browser = await chromium.launch({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist",
    /* WebGPU on SwiftShader, so the GPU path and its self-test run too */
    "--enable-unsafe-webgpu", "--enable-features=Vulkan", "--use-vulkan=swiftshader", "--use-webgpu-adapter=swiftshader", "--disable-vulkan-surface"] });
  const ctx = await browser.newContext({ viewport: { width: 400, height: 820 }, permissions: ["camera"] });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  const click = (sel) => page.evaluate((s) => document.querySelector(s).click(), sel);

  try {
    await page.goto(base);
    process.stdout.write("\nLoading\n");
    await page.waitForFunction(() => window.CP && CP.camera.source(), null, { timeout: 30000 });
    check("the camera starts", true);
    await page.waitForFunction(() => ["ready", "error"].includes(CP.depth.status().phase), null, { timeout: 240000 });
    const st = await page.evaluate(() => CP.depth.status());
    check("the depth model loads", st.phase === "ready", st.error);
    process.stdout.write("    (" + st.ep + ", " + st.w + "x" + st.h + ")\n");
    await page.waitForFunction(() => CP.app.state().depth, null, { timeout: 120000 });
    check("depth maps arrive", true);
    if (await page.evaluate(() => !!navigator.gpu)) check("WebGPU is used, and passed its self-test", st.ep === "webgpu", st.ep);
    await page.setInputFiles("#file-input", path.join(__dirname, "..", "icons", "icon-512.png"));
    await page.waitForFunction(() => CP.camera.source() && CP.camera.source().still && CP.app.state().depth, null, { timeout: 120000 });
    await page.waitForTimeout(3000);
    const ds = await page.evaluate(() => CP.app.state().depthStats);
    check("the map is a real one: all numbers, and not flat", ds && ds.bad === 0 && ds.p95 - ds.p5 > 0.2, JSON.stringify(ds));
    await page.evaluate(() => document.getElementById("btn-camera").click());
    await page.waitForFunction(() => CP.camera.source() && !CP.camera.source().still, null, { timeout: 30000 });
    await page.waitForFunction(() => CP.subject.phase() !== "loading", null, { timeout: 60000 });
    check("the person finder loads", await page.evaluate(() => CP.subject.ready()));
    const gl = await page.evaluate(() => CP.render.gl().getError());
    check("no GL error after rendering", gl === 0, String(gl));

    process.stdout.write("\nControls\n");
    await click("#btn-view");
    check("the view button shows the depth view", await page.evaluate(() => document.getElementById("view-label").textContent === "Depth"));
    await click("#btn-view"); await click("#btn-view");
    check("and cycles back to the photo", await page.evaluate(() => document.getElementById("view-label").hidden));

    await click('[data-zoom="5"]');
    /* the zoom eases in, and software GL draws few frames a second */
    await page.waitForFunction(() => Math.abs(CP.app.state().zoom.cur - 10) < 0.05, null, { timeout: 60000 }).catch(() => {});
    const z = await page.evaluate(() => CP.app.state());
    check("10x zoom crops to a tenth", Math.abs(z.zoom.cur - 10) < 0.05 && z.crop[3] < 0.11, JSON.stringify(z.crop));
    await click('[data-zoom="0"]');
    await page.waitForFunction(() => Math.abs(CP.app.state().zoom.cur - 1) < 0.01, null, { timeout: 60000 }).catch(() => {});

    await page.evaluate(() => { const r = document.getElementById("f-range"); r.value = "0"; r.dispatchEvent(new Event("input")); });
    check("the aperture slider sets f/1", await page.evaluate(() => CP.app.params().fstop === 1 && document.getElementById("tab-f").textContent === "1"));
    /* back to f/2.8: f/1 is the most expensive blur there is, and software GL crawls under it */
    await page.evaluate(() => { const r = document.getElementById("f-range"); r.value = "5"; r.dispatchEvent(new Event("input")); });

    const box = await page.locator("#view").boundingBox();
    await page.mouse.click(box.x + box.width * 0.2, box.y + box.height * 0.8);
    const s1 = await page.evaluate(() => CP.app.state().subj);
    check("a tap picks the subject there", s1.mode === "point" && Math.abs(s1.at[0] - 0.2) < 0.02 && Math.abs(s1.at[1] - 0.8) < 0.02, JSON.stringify(s1));
    await click("#subject-auto");
    check("Auto puts it back", await page.evaluate(() => CP.app.state().subj.mode === "auto"));

    await page.evaluate(() => { const r = document.getElementById("focus-range"); r.value = "900"; r.dispatchEvent(new Event("input")); });
    await page.waitForTimeout(800);
    const f = await page.evaluate(() => CP.app.state().focus);
    check("the focus slider takes over from AF", !f.auto && Math.abs(f.target - 0.1) < 0.01, JSON.stringify(f));
    await click("#af-btn");
    check("AF takes it back", await page.evaluate(() => CP.app.state().focus.auto));

    process.stdout.write("\nShooting\n");
    await click("#shutter");
    await page.waitForFunction(() => CP.app.state().shots === 1, null, { timeout: 60000 });
    check("the shutter makes a photo", true);
    await click("#thumb");
    check("the viewer opens on it", await page.evaluate(() => !document.getElementById("viewer").hidden && /^blob:/.test(document.getElementById("viewer-img").src)));
    await click("#viewer-close");

    const photo = process.argv[2];
    if (photo) {
      process.stdout.write("\nA photo\n");
      await page.setInputFiles("#file-input", path.resolve(photo));
      await page.waitForFunction(() => CP.app.state().depth && CP.camera.source() && CP.camera.source().still, null, { timeout: 120000 });
      await page.waitForTimeout(5000);
      const s = await page.evaluate(() => CP.app.state().subj);
      process.stdout.write("    subject: " + (s.person ? "person" : "depth") + ", blur x" + s.mag.toFixed(2) + " for its size, at " + s.at.map((v) => v.toFixed(2)).join(", ") + ", focus " + s.d.toFixed(2) + "\n");
      await click("#shutter");
      await page.waitForFunction(() => CP.app.state().shots === 2, null, { timeout: 120000 });
      const b64 = await page.evaluate(async () => {
        const url = document.getElementById("thumb").style.backgroundImage.slice(5, -2);
        const buf = new Uint8Array(await (await fetch(url)).arrayBuffer());
        let s = ""; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
        return btoa(s);
      });
      const out = photo.replace(/\.[^.]+$/, "") + ".campor.jpg";
      fs.writeFileSync(out, Buffer.from(b64, "base64"));
      check("the photo is shot and saved to " + path.basename(out), fs.statSync(out).size > 10000);
    }

    /* TFLite announces its CPU delegate on the error stream; that is not an error */
    const real = errors.filter((e) => !/GPU stall|GL Driver Message|XNNPACK delegate/.test(e));
    check("no page errors", !real.length, real.slice(0, 3).join(" | "));
  } catch (e) {
    check("the run finished", false, e.message.split("\n")[0]);
  }
  await browser.close();
  server.close();
  process.stdout.write("\n" + (failures.length ? "FAILED: " + failures.join(", ") : "PASSED") + "\n");
  process.exit(failures.length ? 1 : 0);
})();
