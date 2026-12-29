#!/usr/bin/env node
/* validate.js: node themagicblade/tools/validate.js
 *
 * The page is public and the game is not, so the first thing asked is whether any of the game has come along with it. After that, the usual: everything the page names is there, and there is no emoji. */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), root = path.join(__dirname, ".."); let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? "  ok    " : "  FAIL  ") + m); };
const read = (f) => fs.readFileSync(path.join(root, f), "utf8"), walk = (d) => fs.readdirSync(path.join(root, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)])), all = walk(".");
const text = ["index.html", "css/site.css", "js/pages.js", "js/site.js"], src = text.map(read).join("\n");
ok(all.filter((f) => /\.(m?js)$/.test(f)).sort().join() === ["js/pages.js", "js/site.js", "tools/validate.js"].sort().join(), "the only scripts here are the page's own");
ok(!all.some((f) => /\.(glb|gltf|bin|wasm|map|json|py)$/.test(f)), "no models, no builds, no source maps");
ok(!/(^|\n)\s*(import|export)\s|three\.|WebGL|firebase|limit ?break|serviceWorker/i.test(src), "nothing of the engine, and nothing that is not to be told");
ok(!/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u.test(src), "no emoji");
ok(!/https?:\/\/(?!nojukuramu\.github\.io|www\.w3\.org)/.test(src), "nothing is fetched from anybody else");
const box = { window: {} }; vm.runInNewContext(read("js/pages.js"), box); const D = box.window.TMB_SITE, need = new Set([...read("index.html").matchAll(/(?:src|href|poster)="((?:assets|css|js)\/[^"]+)"/g)].map((m) => m[1]));
for (const m of read("css/site.css").matchAll(/url\(\.\.\/([^)]+)\)/g)) need.add(m[1]); for (const b of D.blades) need.add(`assets/img/blade-${b.el}.webp`); for (const t of D.towns) { need.add(`assets/img/city-${t.id}.webp`); need.add(`assets/img/city-${t.id}-small.webp`); } for (const b of D.beasts) need.add(`assets/img/beast-${b.id}.webp`); for (const s of D.shots) { need.add(`assets/img/shot-${s.id}.webp`); need.add(`assets/img/shot-${s.id}-small.webp`); } need.add("assets/video/teaser.mp4"); need.add("assets/img/share.jpg");
const gone = [...need].filter((f) => !fs.existsSync(path.join(root, f))); ok(!gone.length, `everything it names is there (${need.size}) ${gone}`);
const spare = all.filter((f) => f.startsWith("assets") && !need.has(f.split(path.sep).join("/"))); ok(!spare.length, "and nothing is there that it does not name " + spare);
const ids = new Set([...read("index.html").matchAll(/\bid="([^"]+)"/g)].map((m) => m[1])), lost = [...read("index.html").matchAll(/href="#([^"]+)"/g)].map((m) => m[1]).filter((i) => !ids.has(i)); ok(!lost.length, "every link on the page goes somewhere " + lost);
ok([...read("index.html").matchAll(/<img\b[^>]*>/g)].every((m) => /\balt=/.test(m[0])), "every picture has words for it");
console.log(bad ? `${bad} to put right` : "all good"); process.exit(bad ? 1 : 0);
