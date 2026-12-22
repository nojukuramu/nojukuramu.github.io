/* fx.js — what happens to your eyes: drawn over the picture, under the HUD.
 *
 *   - Slashes. A blade swung at speed leaves an arc across the view: a thin
 *     cold streak when it cuts air, a thick hot one when it lands, with a jolt
 *     of red and lines bursting out from the middle.
 *   - Flashbangs. Not a white screen and a beep. What a flash really does to
 *     an eye: the picture you were looking at when it went off is burned in,
 *     and stays, washed out, while the scene comes back underneath it; where
 *     the flash itself was, the retina is bleached — a dark patch, fringed in
 *     the wrong colours, that stays put wherever you look and heals slowly;
 *     and for a while everything smears, as if several moments were on screen
 *     at once (the last few pictures, kept and laid over the new one). How
 *     much of each depends on how near it was and how squarely you looked at
 *     it (game.js flashAt).
 *   - A blast close by: a warm flash and a dark vignette.
 *   - Inside gas: a sick green haze that pulses.
 *   - Your shield, from inside it: hit, broken, evolved, full (drawShield).
 *   - Nearly dead: the edges closing in with your heartbeat.
 *
 * render.js calls afterRender() each frame straight after drawing the scene,
 * while the picture is still in the drawing buffer — the only moment a WebGL
 * canvas can be copied without keeping every frame (preserveDrawingBuffer).
 * Everything fades by real time. Nothing here changes the match. */

import * as THREE from "three";
import { S, on } from "./state.js";
import { SHIELD_COLORS } from "./game.js";

let el = null, ctx = null, cw = 0, ch = 0, dpr = 1;
let cam = null;
const pv = new THREE.Vector3();

/* ---------------------------------------------------------------
   Flashbangs
   --------------------------------------------------------------- */
let flash = null;                 // { k, t, hold, total, world, spot, burn, facing }
const GHOSTS = 6, GHOST_EVERY = 0.07;
const ghosts = [];                // small copies of the last few pictures, oldest first
let ghostAcc = 0, wantBurn = false;
function canvasOf(w, h) { const c = document.createElement("canvas"); c.width = Math.max(2, w | 0); c.height = Math.max(2, h | 0); return c; }
function grab(src, scale) {
  const c = canvasOf(src.width * scale, src.height * scale);
  try { c.getContext("2d").drawImage(src, 0, 0, c.width, c.height); } catch (e) { return null; }
  return c;
}
on("flashed", (e) => {
  // a second flash on a first: whichever burns more
  const k = Math.max(e.k, flash ? flash.k * Math.max(0, 1 - flash.t / flash.total) : 0);
  flash = { k, t: 0, hold: 0.35 + 2.4 * k, total: 2.5 + 7 * k, world: [e.x, e.y, e.z], spot: null, burn: null, facing: e.facing };
  wantBurn = true;
});
function drawFlash(g, w, h, dt, src) {
  const F = flash;
  F.t += dt;
  if (F.t > F.total) { flash = null; ghosts.length = 0; return; }
  if (wantBurn) {
    wantBurn = false;
    F.burn = grab(src, 0.5);
    // where it went off on screen, if it was in front: that is where the retina is bleached
    if (cam && F.facing > -0.1) {
      pv.set(F.world[0], F.world[1], F.world[2]).project(cam);
      if (pv.z < 1 && Math.abs(pv.x) < 1.4 && Math.abs(pv.y) < 1.4) F.spot = { x: (pv.x * 0.5 + 0.5) * w, y: (-pv.y * 0.5 + 0.5) * h };
    }
  }
  // keep the last few pictures, a little apart in time
  ghostAcc += dt;
  if (ghostAcc >= GHOST_EVERY) {
    ghostAcc = 0;
    const c = grab(src, 0.34);
    if (c) { ghosts.push(c); if (ghosts.length > GHOSTS) ghosts.shift(); }
  }
  const k = F.k, t = F.t, after = t - F.hold;
  const white = k * (after < 0 ? 1 : Math.exp(-after * 1.25));
  const burned = k * (after < 0 ? 0.9 : Math.exp(-after * 0.42));
  const smear = k * Math.max(0, 1 - t / (F.total * 0.8));
  // 1. several moments at once: the older pictures laid over the newest, each fainter
  if (smear > 0.02) {
    for (let i = 0; i < ghosts.length - 1; i++) {
      const age = (ghosts.length - 1 - i) / GHOSTS;
      g.globalAlpha = smear * 0.42 * (1 - age * 0.7);
      const j = (1 - age) * 3 * smear;
      g.drawImage(ghosts[i], Math.sin(t * 7 + i) * j, Math.cos(t * 5 + i) * j, w, h);
    }
  }
  // 2. the moment it went off, burned in: washed out, too bright, slowly letting the world through
  if (F.burn && burned > 0.01) {
    g.globalCompositeOperation = "screen";
    g.globalAlpha = Math.min(1, burned);
    try { g.filter = "blur(" + (1 + (1 - burned) * 4).toFixed(1) + "px) saturate(0.35) contrast(1.4)"; } catch (e) { /* no filters here */ }
    g.drawImage(F.burn, 0, 0, w, h);
    try { g.filter = "none"; } catch (e) {}
    g.globalCompositeOperation = "source-over";
  }
  // 3. the white itself
  if (white > 0.005) { g.globalAlpha = Math.min(1, white); g.fillStyle = "#fffdf6"; g.fillRect(0, 0, w, h); }
  // 4. the bleached patch where the flash was: dark at its heart, wrong colours at its rim, healing slowly
  if (F.spot) {
    const heal = Math.exp(-t / (2.6 + 3.5 * k));
    const a = Math.min(1, k * heal * 1.25);
    if (a > 0.01) {
      const R = Math.min(w, h) * (0.07 + 0.11 * k) * (0.75 + 0.25 * heal);
      const blob = (x, y, r, stops, op) => {
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        for (const [s, c] of stops) gr.addColorStop(s, c);
        g.globalCompositeOperation = op; g.fillStyle = gr;
        g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      };
      const sx = F.spot.x, sy = F.spot.y;
      g.globalAlpha = a;
      // the colours a bleached eye makes up: an inverted core, purple-black, a green and a magenta fringe
      blob(sx, sy, R * 0.9, [[0, "rgba(255,255,255,0.8)"], [0.6, "rgba(255,255,255,0.25)"], [1, "rgba(255,255,255,0)"]], "difference");
      blob(sx, sy, R, [[0, "rgba(28,6,48,1)"], [0.45, "rgba(52,18,86,0.85)"], [0.8, "rgba(90,60,110,0.35)"], [1, "rgba(120,120,120,0)"]], "multiply");
      for (let i = 0; i < 3; i++) {
        const ang = t * (0.35 + i * 0.13) + i * 2.1, off = R * (0.35 + 0.15 * Math.sin(t * 0.7 + i));
        const col = i === 0 ? "rgba(60,255,170," : i === 1 ? "rgba(255,40,190," : "rgba(255,200,40,";
        blob(sx + Math.cos(ang) * off, sy + Math.sin(ang) * off, R * (0.55 - i * 0.08), [[0, col + "0.55)"], [1, col + "0)"]], "screen");
      }
      g.globalCompositeOperation = "source-over";
    }
  }
  g.globalAlpha = 1;
}

/* ---------------------------------------------------------------
   Slashes
   --------------------------------------------------------------- */
const slashes = [];
let slashSide = 1;
on("slash", (a, e) => {
  if (a !== S.me) return;
  // the feel is for speed: a cut at a run is just a cut
  if (e.speed < 8 && !(e.hit && e.speed > 6)) return;
  slashSide = -slashSide;
  const fast = Math.min(1, (e.speed - 6) / 14);
  slashes.push({ t: 0, life: e.hit ? 0.34 : 0.24, hit: e.hit, side: slashSide, lance: e.melee === "lancer", k: 0.55 + fast * 0.45 });
  if (e.hit) jolt = 1;
});
let jolt = 0;
function drawSlashes(g, w, h, dt) {
  const cx = w / 2, cy = h / 2, M = Math.min(w, h);
  for (let i = slashes.length - 1; i >= 0; i--) {
    const s = slashes[i];
    s.t += dt;
    const k = s.t / s.life;
    if (k >= 1) { slashes.splice(i, 1); continue; }
    // the edge sweeps fast through the first part of its life; the trail it leaves fades behind it
    const head = Math.min(1, k / 0.38), tail = Math.max(0, (k - 0.12) / 0.88);
    const fade = 1 - Math.pow(k, 2);
    g.save();
    g.translate(cx, cy);
    if (s.lance) {
      // a thrust: a spear of light straight in, and the rings it punches
      const len = M * 0.55 * s.k;
      g.globalCompositeOperation = "lighter";
      g.strokeStyle = s.hit ? "rgba(255,120,70," + fade + ")" : "rgba(190,230,255," + fade * 0.8 + ")";
      g.lineWidth = (s.hit ? 16 : 7) * (1 - k * 0.6);
      g.beginPath(); g.moveTo(0, len * (1 - head)); g.lineTo(0, len * (1 - tail) * 0.2); g.stroke();
      g.restore();
      continue;
    }
    g.rotate(s.side > 0 ? -0.55 : Math.PI + 0.55);
    g.scale(1, s.side > 0 ? 1 : -1);
    const R = M * (s.hit ? 0.5 : 0.44) * s.k;
    const a0 = -2.2, a1 = 0.9, aHead = a0 + (a1 - a0) * head, aTail = a0 + (a1 - a0) * tail * 0.95;
    g.globalCompositeOperation = "lighter";
    // the body of the arc, thick in the middle and pointed at both ends
    const steps = 22;
    for (let j = 0; j < steps; j++) {
      const u0 = j / steps, u1 = (j + 1) / steps;
      const b0 = aTail + (aHead - aTail) * u0, b1 = aTail + (aHead - aTail) * u1;
      const thick = Math.sin(Math.PI * (u0 + u1) / 2);
      g.lineWidth = (s.hit ? 22 : 9) * thick * fade + 0.5;
      g.strokeStyle = s.hit ? "rgba(255," + (90 + 120 * u1 | 0) + ",60," + (0.85 * fade) + ")" : "rgba(170,225,255," + (0.65 * fade * u1) + ")";
      g.beginPath(); g.arc(0, 0, R, b0, b1); g.stroke();
    }
    // the white edge
    g.lineWidth = (s.hit ? 4 : 2) * fade;
    g.strokeStyle = "rgba(255,255,255," + fade + ")";
    g.beginPath(); g.arc(0, 0, R * 1.01, aHead - 0.5, aHead); g.stroke();
    g.restore();
    if (s.hit && k < 0.5) {
      // it landed: lines burst out from the middle
      g.save(); g.translate(cx, cy);
      g.globalCompositeOperation = "lighter";
      g.strokeStyle = "rgba(255,190,140," + (1 - k * 2) * 0.8 + ")"; g.lineWidth = 2;
      for (let j = 0; j < 14; j++) {
        const a = j / 14 * Math.PI * 2 + s.side, r0 = M * (0.06 + k * 0.3), r1 = r0 + M * 0.08 * (1 - k);
        g.beginPath(); g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); g.stroke();
      }
      g.restore();
    }
  }
  g.globalCompositeOperation = "source-over";
  if (jolt > 0) {
    // the jolt of a hit: red at the edges, for a breath
    const gr = g.createRadialGradient(cx, cy, M * 0.25, cx, cy, M * 0.85);
    gr.addColorStop(0, "rgba(255,40,40,0)"); gr.addColorStop(1, "rgba(255,40,40," + (0.32 * jolt) + ")");
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    jolt = Math.max(0, jolt - dt * 5);
  }
}

/* ---------------------------------------------------------------
   Blasts and gas
   --------------------------------------------------------------- */
let heat = 0;
on("explosion", (e) => {
  if (!cam) return;
  const d = Math.hypot(e.x - cam.position.x, e.y - cam.position.y, e.z - cam.position.z);
  heat = Math.max(heat, Math.min(1, 1.3 - d / (e.r * 2)));
});
/* ---------------------------------------------------------------
   Your shield, from inside it
   --------------------------------------------------------------- */
/*
 * You stand inside your own shield, so you see it at the edges of your eye: a lattice of cells round the rim of the
 * screen, in its level's colour, that is not there until something happens to it. A hit lights the cells on the
 * side it came from. Breaking, the whole lattice flares, cracks run in from where the last round struck, and its
 * cells drop out past you. Evolving, the new colour climbs it from your feet and its badge comes up. The middle of
 * the screen, where you are aiming, is never covered by any of it.
 */
const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return (n >> 16) + "," + ((n >> 8) & 255) + "," + (n & 255); };
const colorOf = (b) => SHIELD_COLORS[Math.max(0, Math.min(SHIELD_COLORS.length, b.shieldLevel || 1) - 1)];
let cells = null, cellsW = 0, cellsH = 0, cellR = 0;
/* Each cell: where it is, how near the rim (0..1), which way it lies from the middle, and a number of its own. */
function lattice(w, h) {
  if (cells && cellsW === w && cellsH === h) return cells;
  cells = []; cellsW = w; cellsH = h; cellR = Math.max(16, Math.min(w, h) * 0.052);
  const dx = cellR * 1.5, dy = cellR * Math.sqrt(3);
  for (let i = -1; i * dx < w + cellR; i++) for (let j = -1; j * dy < h + dy; j++) {
    const x = i * dx, y = (j + (i & 1) * 0.5) * dy, u = x / w * 2 - 1, v = y / h * 2 - 1, e = Math.pow(Math.pow(Math.abs(u), 4) + Math.pow(Math.abs(v), 4), 0.25);
    if (e < 0.78) continue;
    const l = Math.hypot(u, v) || 1;
    cells.push({ x, y, e: Math.min(1, (e - 0.78) / 0.26), u: u / l, v: v / l, up: 1 - y / h, r: Math.random() });
  }
  return cells;
}
const HX = [0, 1, 2, 3, 4, 5].map((i) => [Math.cos(i * Math.PI / 3), Math.sin(i * Math.PI / 3)]);
function hexPath(g, x, y, r) { g.beginPath(); for (let i = 0; i < 6; i++) g.lineTo(x + HX[i][0] * r, y + HX[i][1] * r); g.closePath(); }
/** Draw the lattice in one colour, each cell as bright as `lit` says. */
function drawCells(g, w, h, color, lit) {
  g.globalCompositeOperation = "lighter"; g.lineWidth = Math.max(1, cellR * 0.06);
  g.fillStyle = "rgb(" + color + ")"; g.strokeStyle = "rgb(" + color + ")";
  for (const c of lattice(w, h)) {
    const a = lit(c) * c.e;
    if (a < 0.02) continue;
    hexPath(g, c.x, c.y, cellR * 0.92);
    g.globalAlpha = Math.min(1, a * (0.12 + 0.3 * c.r)); g.fill();
    g.globalAlpha = Math.min(1, a * 0.85); g.stroke();
  }
  g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
}
/* A wash of colour round the rim. */
function rim(g, w, h, color, a, from) {
  const gr = g.createRadialGradient(0, 0, from || 0.62, 0, 0, 1.35);
  gr.addColorStop(0, "rgba(" + color + ",0)"); gr.addColorStop(1, "rgba(" + color + "," + Math.min(1, a) + ")");
  g.save(); g.translate(w / 2, h / 2); g.scale(w / 2, h / 2); g.fillStyle = gr; g.fillRect(-1, -1, 2, 2); g.restore();
}
/* Which way on the screen somebody is: to your right is right, ahead of you is up. */
function wayTo(id) {
  const me = S.me, src = S.actors.find((x) => x.id === id);
  if (!me || !src || src === me) return null;
  const dx = src.body.x - me.body.x, dz = src.body.z - me.body.z, l = Math.hypot(dx, dz) || 1, c = Math.cos(S.view.yaw), s = Math.sin(S.view.yaw);
  return [(dx * c - dz * s) / l, (dx * s + dz * c) / l];
}
const bumps = [];                                // hits on your shield: { t, way, k, color }
let shatter = null, rise = null, full = null, lastWay = null;
on("hurt", (b, dmg, by, info) => {
  if (b !== S.me) return;
  lastWay = wayTo(by);
  if (info && info.shield > 0 && !info.shieldBroke) { bumps.push({ t: 0, way: lastWay, k: Math.min(1, 0.45 + info.shield / 60), color: rgb(colorOf(b)) }); if (bumps.length > 5) bumps.shift(); }
});
on("shieldBreak", (b) => {
  if (b !== S.me) return;
  const way = lastWay || [Math.random() - 0.5, -1], l = Math.max(Math.abs(way[0]), Math.abs(way[1])) || 1, r = Math.random;
  // where it was struck, on the rim, and the cracks that run from there: along the rim mostly, forking as they go
  const ox = 0.5 + way[0] / l * 0.5, oy = 0.5 + way[1] / l * 0.5, lines = [];
  const run = (x, y, a, n, thick) => {
    const pts = [[x, y]];
    for (let i = 0; i < n; i++) {
      a += (r() - 0.5) * 0.9;
      x += Math.cos(a) * (0.04 + r() * 0.05); y += Math.sin(a) * (0.05 + r() * 0.06);
      // turned back before it can cross where you are aiming
      const d = Math.hypot(x - 0.5, y - 0.5); if (d < 0.36) a = Math.atan2(y - 0.5, x - 0.5) + (r() - 0.5);
      pts.push([x, y]);
      if (thick > 1 && r() < 0.28) run(x, y, a + (r() < 0.5 ? 0.8 : -0.8), 2 + (r() * 3 | 0), thick * 0.55);
    }
    lines.push({ pts, thick });
  };
  const inward = Math.atan2(0.5 - oy, 0.5 - ox);
  for (let i = 0; i < 6; i++) run(ox, oy, inward + (i - 2.5) * 0.56, 5 + (r() * 4 | 0), 2);
  // and the cells that fall out of it
  const bits = [];
  for (let i = 0; i < 34; i++) {
    const a = r() * 6.28, u = Math.cos(a), v = Math.sin(a), m = Math.max(Math.abs(u), Math.abs(v)), e = 0.40 + r() * 0.1;
    bits.push({ x: 0.5 + u / m * e, y: 0.5 + v / m * e, vx: u * (0.12 + r() * 0.35), vy: v * 0.2 - 0.18 + r() * 0.1, s: 0.35 + r() * 0.85, a: r() * 6, w: (r() - 0.5) * 9, flat: r(), t: 0.55 + r() * 0.45 });
  }
  shatter = { t: 0, ox, oy, lines, bits, color: rgb(colorOf(b)) };
  bumps.length = 0; full = null;
});
on("shieldUp", (a, lvl) => { if (a === S.me) rise = { t: 0, lvl, color: rgb(colorOf(a)) }; });
on("shieldFull", (a) => { if (a === S.me && !rise) full = { t: 0, color: rgb(colorOf(a)) }; });
const smooth = (a, b, x) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
function drawShield(g, w, h, dt) {
  const M = Math.min(w, h);
  for (let i = bumps.length - 1; i >= 0; i--) {
    const b = bumps[i], k = (b.t += dt) / 0.4;
    if (k >= 1) { bumps.splice(i, 1); continue; }
    const f = (1 - k) * (1 - k) * b.k;
    // brightest where it came from, spreading along the rim as it dies
    drawCells(g, w, h, b.color, (c) => f * 1.25 * (b.way ? smooth(0.95 - k * 0.9, 1.1, c.u * b.way[0] + c.v * b.way[1] + 0.12) : 0.6) * (0.6 + 0.6 * c.r));
  }
  if (full) {
    const k = (full.t += dt) / 0.7;
    if (k >= 1) full = null;
    else drawCells(g, w, h, full.color, (c) => 0.5 * Math.exp(-Math.pow((c.up - k * 1.3 + 0.1) * 6, 2)));
  }
  if (rise) {
    const k = (rise.t += dt) / 1.5;
    if (k >= 1) rise = null;
    else {
      const f = Math.min(1.4, k / 0.42), out = 1 - smooth(0.45, 1, k);
      rim(g, w, h, rise.color, 0.28 * out * Math.min(1, k * 8), 0.7);
      drawCells(g, w, h, rise.color, (c) => (c.up < f ? 0.55 * out * (0.4 + c.r) : 0) + 1.3 * Math.exp(-Math.pow((c.up - f) * 9, 2)));
      badge(g, w / 2, h * 0.2, M * 0.052, k, rise);
    }
  }
  if (shatter) {
    const X = shatter, t = (X.t += dt);
    if (t > 1) { shatter = null; return; }
    // the flare: the whole lattice at once, guttering cell by cell
    if (t < 0.34) { const f = 1 - t / 0.34; drawCells(g, w, h, X.color, (c) => (c.r > t * 2.4 ? 1.7 * f : 0)); }
    rim(g, w, h, X.color, 0.6 * Math.pow(1 - t, 3), 0.55);
    // then the edges go dark, for a breath: nothing is between you and them now
    rim(g, w, h, "8,4,10", 0.5 * smooth(0.05, 0.3, t) * (1 - smooth(0.4, 1, t)), 0.7);
    // the cracks run in a blink, and fade slowly
    const run = Math.min(1, t / 0.09), a = 1 - smooth(0.25, 0.8, t);
    if (a > 0) {
      g.lineCap = "round"; g.lineJoin = "miter";
      for (const [col, wide] of [["rgba(" + X.color + "," + 0.4 * a + ")", 3.2], ["rgba(255,255,255," + 0.9 * a + ")", 1]]) {
        g.strokeStyle = col;
        for (const L of X.lines) {
          const n = L.pts.length * run;
          g.lineWidth = L.thick * wide * M / 900; g.beginPath();
          for (let i = 0; i < L.pts.length && i <= n; i++) g.lineTo(L.pts[i][0] * w, L.pts[i][1] * h);
          g.stroke();
        }
      }
    }
    // the pieces, tumbling out past you: turned edge-on they thin, face-on they catch the light
    for (const b of X.bits) {
      if (t > b.t) continue;
      const f = 1 - t / b.t, x = (b.x + b.vx * t * 1.6) * w, y = (b.y + b.vy * t + 1.1 * t * t) * h, tilt = Math.cos(b.flat * 6 + b.w * t * 1.3);
      g.save(); g.translate(x, y); g.rotate(b.a + b.w * t); g.scale(1, Math.max(0.12, Math.abs(tilt)));
      hexPath(g, 0, 0, cellR * b.s || M * 0.04 * b.s);
      g.fillStyle = "rgba(" + X.color + "," + (0.18 + 0.4 * Math.max(0, tilt)) * f + ")"; g.fill();
      g.strokeStyle = "rgba(255,255,255," + 0.85 * f + ")"; g.lineWidth = 1.4; g.stroke();
      g.restore();
    }
  }
}
/* The badge of a new level: a cell snapping shut, and a pip for each level you have. */
function badge(g, x, y, r, k, R) {
  const pop = k < 0.12 ? 1.9 - 0.9 * smooth(0, 0.12, k) : 1 + 0.12 * Math.exp(-(k - 0.12) * 30), a = smooth(0, 0.08, k) * (1 - smooth(0.7, 1, k));
  g.save(); g.translate(x, y); g.globalAlpha = a;
  g.save(); g.rotate(Math.PI / 6); g.scale(pop, pop);
  g.shadowColor = "rgb(" + R.color + ")"; g.shadowBlur = r * 0.7;
  hexPath(g, 0, 0, r); g.fillStyle = "rgba(8,12,17,0.72)"; g.fill(); g.lineWidth = r * 0.11; g.strokeStyle = "rgb(" + R.color + ")"; g.stroke();
  g.shadowBlur = 0; hexPath(g, 0, 0, r * 0.78); g.lineWidth = 1; g.globalAlpha = a * 0.5; g.stroke();
  g.restore();
  // chevrons, one a level, filled from the bottom
  g.globalAlpha = a; g.lineWidth = r * 0.13; g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = "#fff";
  const gap = r * 0.27;
  for (let i = 0; i < R.lvl; i++) {
    const p = smooth(0.1 + i * 0.05, 0.2 + i * 0.05, k), yy = (R.lvl - 1) * gap / 2 - i * gap + r * 0.1;
    if (p <= 0) continue;
    g.globalAlpha = a * p; g.beginPath(); g.moveTo(-r * 0.36, yy); g.lineTo(0, yy - r * 0.24); g.lineTo(r * 0.36, yy); g.stroke();
  }
  // the ring it lets out as it shuts
  const q = Math.max(0, (k - 0.1) / 0.3);
  if (q > 0 && q < 1) { g.globalAlpha = (1 - q) * 0.8; g.lineWidth = r * 0.09 * (1 - q); g.strokeStyle = "rgb(" + R.color + ")"; g.rotate(Math.PI / 6); hexPath(g, 0, 0, r * (1 + q * 1.9)); g.stroke(); }
  g.restore(); g.globalAlpha = 1;
}
/* Nearly dead: the edges close in, in time with a heart. */
let faint = 0, beat = 0;
const faintWant = () => (S.me && S.me.alive && S.me.hp < 40 ? 1 - S.me.hp / 40 : 0);
function drawFaint(g, w, h, dt) {
  faint += (faintWant() - faint) * Math.min(1, dt * 5);
  if (faint < 0.01) return;
  beat = (beat + dt * (1.1 + faint * 0.7)) % 1;
  const lub = Math.exp(-Math.pow((beat - 0.12) * 14, 2)) + 0.6 * Math.exp(-Math.pow((beat - 0.36) * 14, 2));
  rim(g, w, h, "120,0,12", faint * (0.38 + 0.3 * lub), 0.72 - 0.06 * lub);
}
function gasHere() {
  const me = S.me;
  if (!me || !me.alive || !S.clouds) return 0;
  let k = 0;
  for (const c of S.clouds) {
    const r = c.r * Math.min(1, 0.35 + c.t * 1.2), fade = Math.min(1, (c.life - c.t) / 2);
    const d = Math.hypot(me.body.x - c.x, me.body.y + 1.4 - c.y, me.body.z - c.z);
    if (d < r) k = Math.max(k, (1 - d / r * 0.5) * fade);
  }
  return k;
}
let gas = 0;
function drawRest(g, w, h, dt) {
  const M = Math.min(w, h), cx = w / 2, cy = h / 2;
  if (heat > 0.01) {
    const gr = g.createRadialGradient(cx, cy, M * 0.1, cx, cy, M * 0.9);
    gr.addColorStop(0, "rgba(255,200,120," + heat * 0.35 + ")"); gr.addColorStop(1, "rgba(40,20,10," + heat * 0.55 + ")");
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    heat = Math.max(0, heat - dt * 2.8);
  }
  gas = gas + (gasHere() - gas) * Math.min(1, dt * 4);
  if (gas > 0.01) {
    const pulse = 0.8 + 0.2 * Math.sin(performance.now() / 260);
    const gr = g.createRadialGradient(cx, cy, M * 0.15, cx, cy, M * 0.8);
    gr.addColorStop(0, "rgba(150,200,40," + gas * 0.12 * pulse + ")"); gr.addColorStop(1, "rgba(70,110,10," + gas * 0.6 * pulse + ")");
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }
}

/* ---------------------------------------------------------------
   Each frame
   --------------------------------------------------------------- */
/** Straight after the scene is drawn: copy what a flash needs, then draw this frame's effects. */
export function afterRender(src, dt, camera) {
  if (camera) cam = camera;
  if (!el) { el = document.getElementById("fx"); if (!el) return; ctx = el.getContext("2d"); }
  const w = src.clientWidth || window.innerWidth, h = src.clientHeight || window.innerHeight, r = Math.min(1.5, window.devicePixelRatio || 1);
  const busy = flash || slashes.length || jolt > 0 || heat > 0.01 || gas > 0.01 || shatter || rise || full || bumps.length || faint > 0.01 || faintWant() > 0 || gasHere() > 0;
  if (!busy) { if (cw) { ctx.clearRect(0, 0, el.width, el.height); cw = 0; } return; }
  if (w !== cw || h !== ch || r !== dpr) { cw = w; ch = h; dpr = r; el.width = Math.round(w * r); el.height = Math.round(h * r); }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  if (flash) drawFlash(ctx, w, h, dt, src);
  drawSlashes(ctx, w, h, dt);
  drawFaint(ctx, w, h, dt);
  drawRest(ctx, w, h, dt);
  drawShield(ctx, w, h, dt);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
}
/** How blind you are right now, 0..1, for the hack API and the HUD. */
export function blindness() { if (!flash) return 0; const after = flash.t - flash.hold; return flash.k * (after < 0 ? 1 : Math.exp(-after * 1.25)); }
function noShield() { shatter = rise = full = lastWay = null; bumps.length = 0; }
on("quit", () => { flash = null; ghosts.length = 0; slashes.length = 0; heat = 0; gas = 0; jolt = 0; faint = 0; noShield(); });
on("spawn", (a) => { if (a === S.me) { flash = null; ghosts.length = 0; noShield(); } });
