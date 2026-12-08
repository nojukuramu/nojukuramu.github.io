#!/usr/bin/env node
/* ============================================================
   Bulong — draws static/art/dusk.svg
   `node tools/draw-scene.js`

   The intro's picture: a province road at dusk. A nipa hut on stilts with
   its window lit, coconut palms, a power line sagging between two posts
   with two birds on it, rice-field rows, a crescent moon, and a child
   holding up a jar of fireflies — which is what leaving a whisper is, in
   this app. The fireflies drift and blink, the stars twinkle, the palms
   lean in a slow wind, the window flickers like a lamp; every one of those
   is a CSS animation inside the SVG, eased in and out, so the file plays
   wherever it is shown as an <img> and costs no script.

   Generated rather than hand-drawn so the fronds, stars and fireflies are
   placed by rule from a fixed seed: running this again gives the same
   file. Each palm's hundreds of leaflets are one path, which is what keeps
   the picture small.
   ============================================================ */
"use strict";
var fs = require("fs");
var path = require("path");

var seed = 7;
function rnd() { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
function uni(a, b) { return a + rnd() * (b - a); }
function f(n) { return Math.round(n * 10) / 10; }

var INK = "#0C0816";
var o = [];
o.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" preserveAspectRatio="xMidYMax slice">');
o.push('<style>' +
  '.star{animation:tw 4s ease-in-out infinite alternate}' +
  '@keyframes tw{0%{opacity:.25}100%{opacity:1}}' +
  '.ff{animation:dr 8s ease-in-out infinite alternate}' +
  '@keyframes dr{0%{transform:translate(0,0)}100%{transform:translate(var(--dx),var(--dy))}}' +
  '.ff circle{animation:bl 3s ease-in-out infinite}' +
  '@keyframes bl{0%,55%,100%{opacity:.08}70%{opacity:1}85%{opacity:.6}}' +
  '.sway{animation:sw 7s ease-in-out infinite alternate}.s2{animation-duration:9s;animation-delay:-3s}.s3{animation-duration:8s;animation-delay:-5s}' +
  '@keyframes sw{0%{transform:rotate(-1.2deg)}100%{transform:rotate(1.4deg)}}' +
  '.flk{animation:fl 5s ease-in-out infinite}' +
  '@keyframes fl{0%,100%{opacity:1}42%{opacity:.86}47%{opacity:.97}60%{opacity:.9}}' +
  '.soft{animation:fl 6s ease-in-out infinite;animation-delay:-2s}' +
  '.jar{animation:jg 3.6s ease-in-out infinite alternate}' +
  '@keyframes jg{0%{opacity:.7;transform:scale(.92)}100%{opacity:1;transform:scale(1.08)}}' +
  '.jar{transform-box:fill-box;transform-origin:center}' +
  '.inj{animation:bl 2.2s ease-in-out infinite}' +
  '@media (prefers-reduced-motion:reduce){*{animation:none!important}}' +
  '</style>');
o.push('<defs>' +
  '<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0E0A22"/><stop offset=".38" stop-color="#2A1C4A"/>' +
  '<stop offset=".62" stop-color="#5E3358"/><stop offset=".78" stop-color="#B8606A"/><stop offset=".9" stop-color="#E9955E"/><stop offset="1" stop-color="#F7C979"/></linearGradient>' +
  '<radialGradient id="sun" cx="50%" cy="100%" r="60%"><stop offset="0" stop-color="#FFD9A0" stop-opacity=".55"/><stop offset="1" stop-color="#FFD9A0" stop-opacity="0"/></radialGradient>' +
  '<radialGradient id="mg"><stop offset="0" stop-color="#FFF1D6" stop-opacity=".45"/><stop offset="1" stop-color="#FFF1D6" stop-opacity="0"/></radialGradient>' +
  '<radialGradient id="win"><stop offset="0" stop-color="#FFD98A" stop-opacity=".55"/><stop offset="1" stop-color="#FFB85C" stop-opacity="0"/></radialGradient>' +
  '<radialGradient id="jg"><stop offset="0" stop-color="#FFF3C4" stop-opacity=".95"/><stop offset=".35" stop-color="#FFD27A" stop-opacity=".5"/><stop offset="1" stop-color="#FFB85C" stop-opacity="0"/></radialGradient>' +
  '<radialGradient id="fly"><stop offset="0" stop-color="#FFFBE6"/><stop offset=".25" stop-color="#FFE08A" stop-opacity=".9"/><stop offset="1" stop-color="#FFC46B" stop-opacity="0"/></radialGradient>' +
  '<mask id="cut"><rect width="400" height="300" fill="#fff"/><circle cx="330" cy="58" r="13" fill="#000"/></mask>' +
  '</defs>');
o.push('<rect width="400" height="300" fill="url(#sky)"/>');
o.push('<ellipse cx="170" cy="232" rx="230" ry="70" fill="url(#sun)"/>');

for (var i = 0; i < 42; i++) {
  var sx = uni(4, 396), sy = uni(4, 130) * uni(0.5, 1), sr = [0.5, 0.6, 0.7, 0.8, 1, 1.2][Math.floor(rnd() * 6)];
  o.push('<circle class="star" cx="' + f(sx) + '" cy="' + f(sy) + '" r="' + sr + '" fill="#FFF4DC" style="animation-delay:-' +
    f(uni(0, 6)) + 's;animation-duration:' + f(uni(2.5, 6)) + 's"/>');
}
o.push('<circle cx="322" cy="62" r="34" fill="url(#mg)"/><circle cx="322" cy="62" r="13" fill="#FFF1D6" mask="url(#cut)"/>');

o.push('<path d="M0 214C40 196 70 200 104 206C140 190 180 186 214 200C250 210 268 196 300 192C340 188 370 202 400 198L400 300L0 300Z" fill="#4A2D52" opacity=".85"/>');
o.push('<path d="M0 226C50 214 90 218 130 224C170 214 210 212 250 220C290 228 330 214 400 218L400 300L0 300Z" fill="#2E1C3D"/>');
o.push('<path d="M0 246C80 238 160 242 230 240C300 238 350 244 400 241L400 300L0 300Z" fill="#150E22"/>');
o.push('<path d="M150 300C175 275 205 258 236 244L250 244C226 258 205 278 196 300Z" fill="#241833" opacity=".9"/>');
var rows = "";
for (var k = 0; k < 6; k++) { var y = 252 + k * 8; rows += "M0 " + y + "C90 " + (y - 4) + " 140 " + (y - 2) + " 170 " + (y - 1); }
o.push('<path d="' + rows + '" stroke="#2B1D3E" fill="none" opacity=".6"/>');

function post(x, y, h) {
  return '<path d="M' + (x - 1.6) + ' ' + (y - h) + 'h3.2v' + h + 'h-3.2ZM' + (x - 12) + ' ' + (y - h + 6) + 'h24v2.2h-24Z" fill="' + INK + '"/>' +
    '<circle cx="' + (x - 10) + '" cy="' + (y - h + 5) + '" r="1.3" fill="' + INK + '"/><circle cx="' + (x + 10) + '" cy="' + (y - h + 5) + '" r="1.3" fill="' + INK + '"/>';
}
o.push(post(268, 246, 92));
o.push(post(78, 236, 64));
o.push('<path d="M-10 158Q40 176 68 177Q170 196 258 160Q330 186 410 150M-10 162Q40 180 88 177Q180 200 278 160Q340 190 410 156" fill="none" stroke="' + INK + '" stroke-width=".9"/>');
o.push('<path d="M300 168.5q2-4 4 0q1 1 3-1l-1 2q-3 2-6-1ZM309 168.5q2-4 4 0q1 1 3-1l-1 2q-3 2-6-1Z" fill="' + INK + '"/>');

function palm(bx, by, tx, ty, s, cls) {
  var out = ['<g class="' + cls + '" style="transform-origin:' + bx + 'px ' + by + 'px">'];
  var cx1 = bx + (tx - bx) * 0.2, cy1 = by - (by - ty) * 0.45, w0 = 4.2 * s, w1 = 1.9 * s;
  out.push('<path d="M' + f(bx - w0) + ' ' + by + 'Q' + f(cx1 - w0 * 0.6) + ' ' + f(cy1) + ' ' + f(tx - w1) + ' ' + ty + 'L' + f(tx + w1) + ' ' + ty +
    'Q' + f(cx1 + w0 * 0.6) + ' ' + f(cy1) + ' ' + f(bx + w0) + ' ' + by + 'Z" fill="' + INK + '"/>');
  var fronds = [[-178, .9, 44], [-155, .75, 48], [-128, .5, 40], [-100, .15, 30], [-72, .25, 34], [-45, .6, 46],
                [-18, .85, 48], [8, 1, 40], [-160, 1, 34], [25, 1.1, 30], [-88, .3, 24]];
  var leaves = "", ribs = "";
  fronds.forEach(function (fr) {
    var L = fr[2] * s, a = fr[0] * Math.PI / 180;
    var ex = tx + Math.cos(a) * L, ey = ty + Math.sin(a) * L * 0.6 + fr[1] * L * 0.75;
    var mx = tx + Math.cos(a) * L * 0.55, my = ty + Math.sin(a) * L * 0.55 - 7 * s;
    for (var j = 1; j < 11; j++) {
      var u = j / 11;
      var px = (1 - u) * (1 - u) * tx + 2 * (1 - u) * u * mx + u * u * ex;
      var py = (1 - u) * (1 - u) * ty + 2 * (1 - u) * u * my + u * u * ey;
      var dx = 2 * (1 - u) * (mx - tx) + 2 * u * (ex - mx), dy = 2 * (1 - u) * (my - ty) + 2 * u * (ey - my);
      var n = Math.hypot(dx, dy) || 1; dx /= n; dy /= n;
      var ll = (9 - 5 * u) * s;
      [1, -1].forEach(function (side) {
        var lx = px + (-dy * side * 0.55 + dx * 0.35) * ll, ly = py + (dx * side * 0.55 + dy * 0.35) * ll + ll * 0.55;
        leaves += "M" + f(px) + " " + f(py) + "Q" + f((px + lx) / 2 + dx * 1.5) + " " + f((py + ly) / 2 - 1) + " " + f(lx) + " " + f(ly);
      });
    }
    ribs += "M" + f(tx) + " " + f(ty) + "Q" + f(mx) + " " + f(my) + " " + f(ex) + " " + f(ey);
  });
  out.push('<path d="' + leaves + '" stroke="' + INK + '" stroke-width="' + f(1.1 * s * 10) / 10 + '" fill="none" stroke-linecap="round"/>');
  out.push('<path d="' + ribs + '" stroke="' + INK + '" stroke-width="' + f(1.8 * s) + '" fill="none" stroke-linecap="round"/>');
  out.push('<circle cx="' + f(tx - 2.5) + '" cy="' + (ty + 4) + '" r="' + f(2.6 * s) + '" fill="' + INK + '"/><circle cx="' + f(tx + 2.5) + '" cy="' + (ty + 5) +
    '" r="' + f(2.6 * s) + '" fill="' + INK + '"/><circle cx="' + tx + '" cy="' + (ty + 7) + '" r="' + f(2.4 * s) + '" fill="' + INK + '"/>');
  out.push('</g>');
  return out.join("");
}
o.push(palm(352, 252, 366, 150, 1, "sway"));
o.push(palm(318, 250, 306, 176, 0.75, "sway s2"));
o.push(palm(24, 236, 14, 150, 0.85, "sway s3"));

// the nipa hut, on stilts, with a bamboo ladder
var hx = 92, hy = 240;
o.push('<ellipse class="soft" cx="' + (hx + 26) + '" cy="' + (hy + 4) + '" rx="54" ry="10" fill="url(#win)"/>');
o.push('<path fill="' + INK + '" d="' +
  [hx + 2, hx + 16, hx + 36, hx + 50].map(function (x) { return "M" + x + " " + (hy - 14) + "h2.6v16h-2.6Z"; }).join("") +
  "M" + (hx - 2) + " " + (hy - 40) + "h58v27h-58Z" +
  "M" + (hx - 12) + " " + (hy - 38) + "L" + (hx + 12) + " " + (hy - 70) + "L" + (hx + 44) + " " + (hy - 70) + "L" + (hx + 68) + " " + (hy - 38) + "Z" +
  "M" + (hx + 46) + " " + (hy - 14) + "l4 15h2.2l-4-15ZM" + (hx + 56) + " " + (hy - 14) + "l4 15h2.2l-4-15Z" +
  "M" + (hx + 47.5) + " " + (hy - 8) + "h10v1.6h-10ZM" + (hx + 49) + " " + (hy - 3) + "h10v1.6h-10Z" + '"/>');
o.push('<rect class="flk" x="' + (hx + 30) + '" y="' + (hy - 33) + '" width="13" height="11" fill="#FFC96F"/>');
o.push('<path d="M' + (hx + 36.5) + ' ' + (hy - 33) + 'v11M' + (hx + 30) + ' ' + (hy - 27.5) + 'h13" stroke="' + INK + '" stroke-width="1.4"/>');
o.push('<rect class="soft" x="' + (hx + 8) + '" y="' + (hy - 31) + '" width="9" height="12" fill="#FFB65A" opacity=".55"/>');
o.push('<circle class="soft" cx="' + (hx + 36) + '" cy="' + (hy - 28) + '" r="26" fill="url(#win)"/>');

// the child and the jar
var cx = 214, cy = 262;
o.push('<g fill="' + INK + '"><circle cx="' + cx + '" cy="' + (cy - 38) + '" r="6.2"/>' +
  '<path d="M' + (cx - 6) + ' ' + (cy - 41) + 'q6-8 12-1q-3-3-6-2q-3 0-6 3Z' +
  'M' + (cx - 5.5) + ' ' + (cy - 31) + 'Q' + cx + ' ' + (cy - 33) + ' ' + (cx + 5.5) + ' ' + (cy - 31) + 'L' + (cx + 6.5) + ' ' + (cy - 14) + 'L' + (cx - 6.5) + ' ' + (cy - 14) + 'Z' +
  'M' + (cx - 6.5) + ' ' + (cy - 15) + 'L' + (cx + 6.5) + ' ' + (cy - 15) + 'L' + (cx + 6) + ' ' + (cy - 7) + 'L' + (cx + 0.8) + ' ' + (cy - 7) + 'L' + cx + ' ' + (cy - 10) + 'L' + (cx - 0.8) + ' ' + (cy - 7) + 'L' + (cx - 6) + ' ' + (cy - 7) + 'Z' +
  'M' + (cx - 4.6) + ' ' + (cy - 8) + 'h2.6v8h-2.6ZM' + (cx + 2) + ' ' + (cy - 8) + 'h2.6v8h-2.6Z"/>' +
  '<path d="M' + (cx - 5) + ' ' + (cy - 29) + 'q-6 6-5 13M' + (cx + 5) + ' ' + (cy - 29) + 'q7-5 9-17" stroke="' + INK + '" stroke-width="2.6" fill="none" stroke-linecap="round"/></g>');
var jx = cx + 14, jy = cy - 52;
o.push('<circle class="jar" cx="' + jx + '" cy="' + jy + '" r="20" fill="url(#jg)"/>');
o.push('<rect x="' + (jx - 5) + '" y="' + (jy - 8) + '" width="10" height="2.4" rx="1" fill="' + INK + '"/>');
o.push('<rect x="' + (jx - 5.5) + '" y="' + (jy - 6) + '" width="11" height="14" rx="3.5" fill="#FFE7A8" fill-opacity=".28" stroke="#FFE7A8" stroke-opacity=".7" stroke-width=".8"/>');
[[-2, -1], [2, 2], [-1, 4], [2.5, -3]].forEach(function (d, k) {
  o.push('<circle class="inj" cx="' + (jx + d[0]) + '" cy="' + (jy + d[1]) + '" r="1.1" fill="#FFF6D0" style="animation-delay:-' + f(k * 0.7) + 's"/>');
});

// fireflies over the field
for (var q = 0; q < 22; q++) {
  var x = q % 3 ? uni(110, 390) : uni(150, 280), y2 = uni(186, 280);
  if (x > 150 && x < 260) y2 = uni(160, 250);
  var d = uni(0, 9);
  o.push('<g class="ff" style="--dx:' + Math.round(uni(-14, 14)) + 'px;--dy:' + Math.round(uni(-12, 6)) + 'px;animation-delay:-' + f(d) +
    's;animation-duration:' + f(uni(6, 11)) + 's"><circle cx="' + f(x) + '" cy="' + f(y2) + '" r="' + f(uni(4, 7)) +
    '" fill="url(#fly)" style="animation-delay:-' + f(d * 1.3) + 's;animation-duration:' + f(uni(2.2, 4.5)) + 's"/></g>');
}
o.push('</svg>');

var file = path.join(__dirname, "..", "static/art/dusk.svg");
fs.writeFileSync(file, o.join("\n") + "\n");
process.stdout.write("wrote " + file + " (" + fs.statSync(file).size + " bytes)\n");
