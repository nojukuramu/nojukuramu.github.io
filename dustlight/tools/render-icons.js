/* tools/render-icons.js — rasterise icons/icon.svg to the PNG sizes the
 * manifest and iOS ask for.
 *
 * Same approach as karaokenatin/tools/render-icon.js: the icon is drawn as
 * SVG so it can be edited here, and the browser the e2e tools already use
 * renders it, so no image library is needed. The icon is full-bleed (no
 * transparent corners) and keeps its subject inside the middle 80%, so the
 * same picture serves as the maskable icon.
 *
 * Run from dustlight/: node tools/render-icons.js
 */
"use strict";

const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const DIR = path.resolve(__dirname, "..", "icons");
const OUT = [["icon-192.png", 192], ["icon-512.png", 512], ["maskable-512.png", 512], ["apple-touch.png", 180]];

(async function () {
  const svg = fs.readFileSync(path.join(DIR, "icon.svg"), "utf8");
  const browser = await chromium.launch();
  for (const [file, size] of OUT) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent('<html><body style="margin:0">' + svg.replace("<svg ", '<svg width="' + size + '" height="' + size + '" ') + "</body></html>");
    await page.locator("svg").screenshot({ path: path.join(DIR, file) });
    await page.close();
    console.log("wrote icons/" + file);
  }
  await browser.close();
})();
