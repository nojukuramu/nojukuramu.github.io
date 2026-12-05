/* sim.js — the game, and nothing else: the ball, the shaft, the boxes, the
 * gold shop, the draft, the abilities, Fever and the rebirth. Pure — no
 * DOM, no Three.js, no Math.random — so tools/validate.js imports it into
 * Node and lets an autopilot fall for an hour in a second.
 *
 * The shape is Ballzooka's sim.js (ballzooka/js/sim.js): one state object
 * `g`, step(g, dt) advancing it, and an `events` list the renderer, the
 * speakers and the HUD drain each frame. The renderer never changes a
 * number; this file never draws one.
 *
 * Coordinates: a flat shaft W wide, x to the right, y DOWN, in metres.
 * The ball's y is the depth. Rows of boxes sit ROW_H apart; a row's
 * contents are a function of the run's seed and its index alone, so a run
 * restored from the save rebuilds the rows ahead of it exactly.
 *
 * Why a broken box does not bounce the ball: a hit that kills carries
 * straight on through. That one rule is the whole pacing of the game —
 * while the ball outguns the shaft it pours downward, and when the shaft
 * catches up it starts bouncing, chipping, and earning, until an upgrade
 * tips it back over. Nobody has to be told when to upgrade; the ball
 * slowing down says it. */

import { BOXES, BIOMES, biomeAt, UPGRADES, upgradeCost, ABILITIES, ABILITY_MAX, PERKS, coresFor } from "./data.js";
import { rng } from "./rng.js";

export const W = 9, COLS = 7, CELL = W / COLS, BW = CELL - 0.12, BH = 1.0, ROW_H = 2.3, Y0 = 7;
export const R = 0.34, DRONE_R = 0.2;
export const BOSS_EVERY = 44;
const G0 = 30, BOUNCE = 10.5, VMAX = 34, METEOR_V = 38;

export const rowY = (r) => Y0 + r * ROW_H;
/* Tougher and richer by the row, at nearly the same rate, so gold keeps up
   with hit points and a run never quite runs out of upgrades to buy. */
export const hpBase = (r) => 3 * Math.pow(HP_G, r) * (1 + r * 0.03);
export const goldBase = (r) => Math.pow(GOLD_G, r) * (1 + r * 0.03);
export const TUNE = { hp: 1.1, gold: 1.052 };
let HP_G = TUNE.hp, GOLD_G = TUNE.gold;
export function tune(o) { Object.assign(TUNE, o); HP_G = TUNE.hp; GOLD_G = TUNE.gold; }
export const isBossRow = (r) => r % BOSS_EVERY === BOSS_EVERY - 1;

const hash = (a, b) => { let h = (a ^ Math.imul(b + 0x9e3779b9, 0x85ebca6b)) >>> 0; h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return (h ^ (h >>> 16)) >>> 0; };

/* ---------- a run ---------- */
export function newRun(meta, seed) {
  meta = meta || {};
  const cores = meta.cores || {};
  const g = {
    seed: (seed == null ? 12345 : seed) >>> 0,
    t: 0, state: "play",
    ball: { x: W / 2, y: 1, vx: 0.6, vy: 0, r: R, k: 1, charge: 0, main: true },
    drones: [], temps: [],
    rows: new Map(), rowNext: 0, nextId: 1,
    gold: cores.head ? Math.round(40 * Math.pow(2.2, cores.head)) : 0,
    earned: 0, depth: 0, maxDepth: 0, biome: 0,
    upg: {}, perks: {}, ab: {},
    lvl: 1, xp: 0, xpNext: xpFor(1), pending: 0, draft: null,
    fever: 0, feverT: 0, overT: 0, meteorT: 0, laserT: 0, laserTick: 0,
    steer: 0, auto: false, kills: 0, bosses: 0, hits: 0, bossWarned: -1,
    rate: 0, rateWin: 0, rateT: 0,
    cores, lifetimeCores: meta.lifetimeCores || 0,
    events: []
  };
  g.rnd = rng(hash(g.seed, 7));
  fillRows(g);
  return g;
}
function xpFor(l) { return Math.round(6 + l * 4 + l * l * 0.18); }

/* A snapshot is everything that cannot be rebuilt from the seed. */
export function snapshot(g) {
  const ab = {};
  for (const k of Object.keys(g.ab)) ab[k] = { lv: g.ab[k].lv, cd: Math.round(g.ab[k].cd * 10) / 10 };
  return {
    v: 1, seed: g.seed, t: Math.round(g.t), x: g.ball.x, y: g.ball.y, gold: g.gold, earned: g.earned,
    maxDepth: g.maxDepth, upg: Object.assign({}, g.upg), perks: Object.assign({}, g.perks), ab,
    lvl: g.lvl, xp: g.xp, pending: g.pending, kills: g.kills, bosses: g.bosses, rate: g.rate
  };
}
export function restore(meta, s) {
  if (!s || s.v !== 1 || !isFinite(s.y)) return null;
  const g = newRun(meta, s.seed);
  g.rows.clear();
  g.ball.x = Math.min(W - R, Math.max(R, +s.x || W / 2));
  // Back up to the gap above the next whole row, so the ball never wakes inside a box.
  let r = 0;
  while (rowY(r) - BH / 2 < s.y) r++;
  g.ball.y = Math.max(1, rowY(r) - ROW_H / 2 - 0.1);
  g.ball.vy = 0;
  g.rowNext = r;
  Object.assign(g, {
    t: s.t | 0, gold: +s.gold || 0, earned: +s.earned || 0, maxDepth: +s.maxDepth || 0,
    upg: Object.assign({}, s.upg), perks: Object.assign({}, s.perks), lvl: s.lvl | 0 || 1, xp: +s.xp || 0,
    pending: s.pending | 0, kills: s.kills | 0, bosses: s.bosses | 0, rate: +s.rate || 0
  });
  for (const k of Object.keys(s.ab || {})) if (ABILITIES[k]) g.ab[k] = { lv: s.ab[k].lv | 0 || 1, cd: +s.ab[k].cd || 0 };
  g.xpNext = xpFor(g.lvl);
  g.depth = g.ball.y; g.biome = biomeAt(g.depth); g.bossWarned = -1;
  g.rnd = rng(hash(g.seed, (g.t | 0) + 99));
  syncDrones(g);
  fillRows(g);
  return g;
}

/* ---------- the shaft ---------- */
function makeRow(g, r) {
  const rr = rng(hash(g.seed, r + 1));
  const y = rowY(r), out = [];
  const bHp = hpBase(r), depth = y;
  const bio = BIOMES[biomeAt(depth) % BIOMES.length].id;
  if (isBossRow(r)) {
    out.push(box(g, r, -1, W / 2, y, W, BH * 1.3, "boss", bHp));
    return out;
  }
  // Mostly full rows. The first few have two holes so the ball learns to
  // fall; after that a row has one hole, and more and more often none — a
  // hole is something to steer for, not the way the game is won.
  const cols = [];
  for (let c = 0; c < COLS; c++) cols.push(c);
  const holes = r < 6 ? 2 : rr() < Math.max(0.45, 0.8 - r * 0.003) ? 1 : 0;
  for (let i = 0; i < holes; i++) cols.splice(Math.floor(rr() * cols.length), 1);
  for (const c of cols) {
    const wts = [
      ["box", 60], ["hard", 10 + Math.min(25, r * 0.2)], ["iron", r > 40 ? Math.min(15, (r - 40) * 0.15) : 0],
      ["tnt", r > 3 ? 5 : 0], ["gold", 3], ["crystal", r > 6 ? 1.3 : 0], ["ice", bio === "frozen" ? 35 : 0]
    ];
    let sum = 0; for (const w of wts) sum += w[1];
    let x = rr() * sum, type = "box";
    for (const w of wts) { x -= w[1]; if (x <= 0) { type = w[0]; break; } }
    out.push(box(g, r, c, (c + 0.5) * CELL, y, BW, BH, type, bHp));
  }
  return out;
}
function box(g, r, c, x, y, w, h, type, bHp) {
  const max = Math.max(1, Math.ceil(bHp * BOXES[type].hp));
  return { id: g.nextId++, r, c, x, y, w, h, type, hp: max, max, alive: true, flash: 0 };
}
function fillRows(g) {
  while (rowY(g.rowNext) < g.ball.y + 34) { g.rows.set(g.rowNext, makeRow(g, g.rowNext)); g.rowNext++; }
  for (const r of g.rows.keys()) if (rowY(r) < g.ball.y - 16) g.rows.delete(r);
}
export function* boxes(g) { for (const row of g.rows.values()) for (const b of row) if (b.alive) yield b; }

/* ---------- the numbers ---------- */
const lv = (o, k) => o[k] | 0;
export function damage(g) {
  const L = lv(g.upg, "power");
  // The idle-game shape: a little more every level, and twice as much
  // every tenth — the milestone is what keeps damage bought with gold in
  // step with hit points that multiply by the row (validate.js checks it).
  let d = (1 + 0.3 * L) * Math.pow(1.04, L) * Math.pow(2, Math.floor(L / 10));
  d *= 1 + 0.3 * lv(g.perks, "heavy");
  // Prestige has to multiply, not add: against hit points that compound by
  // the row, +35% is a few metres and ×1.5 a level is a new biome.
  d *= Math.pow(1.5, lv(g.cores, "might"));
  d *= 1 + 0.05 * g.lifetimeCores;
  if (g.feverT > 0) d *= 2;
  if (g.overT > 0) d *= 2.5 + 0.5 * abLv(g, "over");
  return d;
}
export const critChance = (g) => Math.min(0.75, 0.02 * lv(g.upg, "crit") + 0.05 * lv(g.perks, "lucky"));
export const critMult = (g) => 3 + 0.5 * lv(g.perks, "brutal");
export function goldMult(g) {
  return (1 + 0.12 * lv(g.upg, "greed")) * (1 + 0.25 * lv(g.perks, "midas")) * Math.pow(1.4, lv(g.cores, "wealth")) * (g.feverT > 0 ? 2 : 1);
}
export const gravity = (g) => G0 * (1 + 0.06 * lv(g.upg, "weight")) * (1 + 0.08 * lv(g.cores, "grav"));
export const droneCount = (g) => Math.min(8, lv(g.upg, "drones") + lv(g.perks, "twin"));
const abLv = (g, id) => (g.ab[id] ? g.ab[id].lv : 0);
export function cooldown(g, id) { return ABILITIES[id].cd * Math.pow(0.88, lv(g.perks, "quick")); }

/* ---------- hitting things ---------- */
/* Gold is paid as the damage lands: CHIP of a box's worth spread over its
   hit points, the rest when it breaks. Without the chip, a ball sat on a
   Seal it cannot yet break would earn nothing at all — and in an idle game
   a stall that earns nothing is a stall forever. */
const CHIP = 0.35;
const worth = (g, b) => goldBase(b.r) * BOXES[b.type].gold * goldMult(g);
function pay(g, v) { g.gold += v; g.earned += v; g.rateWin += v; }
function hurt(g, b, amount, src) {
  if (!b.alive) return false;
  pay(g, worth(g, b) * CHIP * Math.min(amount, b.hp) / b.max);
  b.hp -= amount;
  b.flash = 1;
  g.events.push({ type: "dmg", x: b.x, y: b.y - b.h / 2, v: amount, crit: src === "crit", src });
  if (b.hp > 0) return false;
  breakBox(g, b, src);
  return true;
}
function breakBox(g, b, src) {
  b.alive = false; b.hp = 0;
  g.kills++;
  const gold = Math.max(1, worth(g, b) * (1 - CHIP));
  pay(g, gold);
  g.xp += BOXES[b.type].xp * (1 + 0.25 * lv(g.perks, "scholar"));
  while (g.xp >= g.xpNext) { g.xp -= g.xpNext; g.lvl++; g.xpNext = xpFor(g.lvl); g.pending++; g.events.push({ type: "level", lvl: g.lvl }); }
  if (g.feverT <= 0) {
    g.fever += (b.type === "boss" ? 1 : 0.06) * (1 + 0.4 * lv(g.perks, "fever"));
    if (g.fever >= 1) { g.fever = 0; g.feverT = 6; g.events.push({ type: "fever" }); }
  }
  g.events.push({ type: "break", x: b.x, y: b.y, w: b.w, h: b.h, kind: b.type, gold, r: b.r });
  if (b.type === "crystal") { g.pending++; g.events.push({ type: "relic", x: b.x, y: b.y }); }
  if (b.type === "boss") { g.bosses++; g.pending++; g.events.push({ type: "bossDown", x: b.x, y: b.y }); }
  if (b.type === "tnt") blast(g, b.x, b.y, 2.9, (o) => o.max * 0.45 + damage(g) * 6, "tnt");
  const after = lv(g.perks, "after");
  if (after && src !== "after" && src !== "tnt") blast(g, b.x, b.y, 1.7, () => damage(g) * 0.6 * after, "after", true);
}
function blast(g, x, y, rad, amt, src, quiet) {
  if (!quiet) g.events.push({ type: src === "tnt" ? "tnt" : "shock", x, y, r: rad });
  const hit = [];
  for (const o of boxes(g)) {
    const dx = Math.max(Math.abs(o.x - x) - o.w / 2, 0), dy = Math.max(Math.abs(o.y - y) - o.h / 2, 0);
    if (dx * dx + dy * dy < rad * rad) hit.push(o);
  }
  for (const o of hit) hurt(g, o, typeof amt === "function" ? amt(o) : amt, src);
}

/* One body striking one box: returns true when the box broke. */
function strike(g, body, b) {
  g.hits++;
  let d = damage(g) * body.k;
  const sp = Math.hypot(body.vx, body.vy);
  d *= 1 + 0.15 * lv(g.perks, "momentum") * Math.min(1.5, sp / 18);
  if (body.charge) { d *= 1 + 0.6 * lv(g.perks, "rubber"); body.charge = 0; }
  if (body.main && g.meteorT > 0) d *= 4 + abLv(g, "meteor");
  let src = "hit";
  if (g.rnd() < critChance(g)) { d *= critMult(g); src = "crit"; }
  g.events.push({ type: "hit", x: body.x, y: body.y, kind: b.type, main: !!body.main, crit: src === "crit" });
  const killed = hurt(g, b, d, src);
  const sl = lv(g.upg, "splash");
  if (sl && b.c >= 0) {
    const row = g.rows.get(b.r);
    if (row) for (const o of row) if (o.alive && Math.abs(o.c - b.c) === 1) hurt(g, o, d * 0.08 * sl, "splash");
  }
  return killed;
}

/* ---------- bodies ---------- */
function move(g, body, dt) {
  const grav = gravity(g);
  if (body.main && g.meteorT > 0) { body.vy = METEOR_V; body.vx *= 0.9; }
  else body.vy = Math.min(VMAX, body.vy + grav * dt);
  if (body.main) {
    if (g.steer) body.vx += (g.steer * 9 - body.vx) * Math.min(1, dt * 5);
    else body.vx *= 1 - Math.min(1, dt * 0.25);
  }
  // Never move more than half a radius in one go: no box is ever tunnelled.
  const dist = Math.hypot(body.vx, body.vy) * dt;
  const n = Math.max(1, Math.ceil(dist / (body.r * 0.5)));
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    body.x += body.vx * h; body.y += body.vy * h;
    if (body.x < body.r) { body.x = body.r; body.vx = Math.abs(body.vx) * 0.85 + 0.5; wall(g, body); }
    else if (body.x > W - body.r) { body.x = W - body.r; body.vx = -Math.abs(body.vx) * 0.85 - 0.5; wall(g, body); }
    collide(g, body);
  }
}
function wall(g, body) {
  if (lv(g.perks, "rubber")) body.charge = 1;
  if (body.main) g.events.push({ type: "wall", x: body.x, y: body.y });
}
function collide(g, body) {
  const rr = Math.round((body.y - Y0) / ROW_H);
  let bounced = false;
  for (let r = rr - 1; r <= rr + 1; r++) {
    const row = g.rows.get(r);
    if (!row) continue;
    for (const b of row) {
      if (!b.alive) continue;
      const cx = Math.max(b.x - b.w / 2, Math.min(body.x, b.x + b.w / 2));
      const cy = Math.max(b.y - b.h / 2, Math.min(body.y, b.y + b.h / 2));
      let dx = body.x - cx, dy = body.y - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 >= body.r * body.r) continue;
      let d = Math.sqrt(d2);
      if (d < 1e-6) { dx = 0; dy = -1; d = 1; } // centre inside: out through the top
      const nx = dx / d, ny = dy / d;
      const killed = strike(g, body, b);
      if (killed) {
        // Through it. A meteor or a drill tip loses nothing; otherwise the
        // box takes a little of the fall out of the ball.
        if (!(body.main && (g.meteorT > 0 || lv(g.perks, "drill")))) body.vy *= 0.8;
        continue;
      }
      if (body.main && g.meteorT > 0) g.meteorT = 0;
      body.x = cx + nx * body.r; body.y = cy + ny * body.r;
      // Bounce off the first face met this sub-step; any other box it is
      // also touching (the seam between two boxes) is still struck and
      // pushed out of, but does not get to bounce the ball a second time.
      if (bounced) continue;
      bounced = true;
      if (ny < -0.5) {
        body.vy = -BOUNCE * (0.92 + g.rnd() * 0.16);
        body.vx += (g.rnd() - 0.5) * 5;
      } else if (ny > 0.5) body.vy = Math.abs(body.vy) * 0.5 + 1;
      else { body.vx = nx * (Math.abs(body.vx) * 0.8 + 1.5); }
    }
  }
}
function syncDrones(g) {
  const n = droneCount(g);
  while (g.drones.length < n) g.drones.push({ x: g.ball.x, y: g.ball.y - 1, vx: (g.rnd() - 0.5) * 4, vy: -3, r: DRONE_R, k: 0.35 });
  g.drones.length = n;
}

/* ---------- the frame ---------- */
export function step(g, dt) {
  if (g.state !== "play") return;
  g.t += dt;
  const ball = g.ball;
  move(g, ball, dt);
  for (const d of g.drones) {
    move(g, d, dt);
    if (Math.abs(d.y - ball.y) > 9) { d.x = ball.x; d.y = ball.y - 0.8; d.vx = (g.rnd() - 0.5) * 4; d.vy = -2; }
  }
  for (let i = g.temps.length - 1; i >= 0; i--) {
    const t = g.temps[i];
    t.life -= dt;
    move(g, t, dt);
    if (t.life <= 0 || Math.abs(t.y - ball.y) > 14) { g.temps.splice(i, 1); g.events.push({ type: "pop", x: t.x, y: t.y }); }
  }
  for (const b of boxes(g)) if (b.flash > 0) b.flash = Math.max(0, b.flash - dt * 6);

  // timers
  if (g.feverT > 0) { g.feverT -= dt; if (g.feverT <= 0) { g.feverT = 0; g.events.push({ type: "feverEnd" }); } }
  else g.fever = Math.max(0, g.fever - dt * 0.035);
  if (g.overT > 0) g.overT = Math.max(0, g.overT - dt);
  if (g.meteorT > 0) g.meteorT = Math.max(0, g.meteorT - dt);
  if (g.laserT > 0) {
    g.laserT = Math.max(0, g.laserT - dt);
    g.laserTick -= dt;
    if (g.laserTick <= 0) {
      g.laserTick = 0.08;
      const d = damage(g) * (1.2 + 0.4 * abLv(g, "laser"));
      for (const b of [...boxes(g)]) if (Math.abs(b.x - ball.x) < b.w / 2 + 0.3 && b.y > ball.y - 0.4 && b.y < ball.y + 16) hurt(g, b, d, "laser");
    }
  }
  for (const k of Object.keys(g.ab)) if (g.ab[k].cd > 0) g.ab[k].cd = Math.max(0, g.ab[k].cd - dt);
  if (g.auto) for (const k of Object.keys(g.ab)) if (g.ab[k].cd <= 0) cast(g, k);

  // depth, the rows ahead, the boss warning, a new biome
  g.depth = Math.max(0, ball.y);
  if (g.depth > g.maxDepth) g.maxDepth = g.depth;
  fillRows(g);
  const b2 = biomeAt(g.depth);
  if (b2 !== g.biome) { g.biome = b2; g.events.push({ type: "biome", b: b2 }); }
  for (const r of g.rows.keys()) {
    if (isBossRow(r) && r !== g.bossWarned && rowY(r) - ball.y < 9 && rowY(r) > ball.y) {
      const row = g.rows.get(r);
      if (row[0] && row[0].alive) { g.bossWarned = r; g.events.push({ type: "boss", r, hp: row[0].max }); }
    }
  }
  // the gold rate, over a sliding five seconds — what the idle earnings are paid from
  g.rateT += dt;
  if (g.rateT >= 5) { const now = g.rateWin / g.rateT; g.rate = g.rate ? g.rate * 0.7 + now * 0.3 : now; g.rateWin = 0; g.rateT = 0; }
}

/* ---------- abilities ---------- */
export function cast(g, id) {
  const a = g.ab[id];
  if (!a || a.cd > 0 || g.state !== "play") return false;
  a.cd = cooldown(g, id);
  const ball = g.ball, l = a.lv;
  g.events.push({ type: "cast", id });
  if (id === "meteor") g.meteorT = 1 + 0.25 * l;
  else if (id === "over") g.overT = 6 + 2 * l;
  else if (id === "chain") {
    const n = 4 + 2 * l, d = damage(g) * (3 + l);
    const near = [...boxes(g)].filter((b) => Math.hypot(b.x - ball.x, b.y - ball.y) < 9).sort((p, q) => Math.hypot(p.x - ball.x, p.y - ball.y) - Math.hypot(q.x - ball.x, q.y - ball.y)).slice(0, n);
    g.events.push({ type: "zap", pts: [[ball.x, ball.y]].concat(near.map((b) => [b.x, b.y])) });
    for (const b of near) hurt(g, b, d, "zap");
  } else if (id === "shock") {
    blast(g, ball.x, ball.y, 3.4 + 0.5 * l, damage(g) * (5 + 2 * l), "shock");
    ball.vy = Math.min(ball.vy, -6);
  } else if (id === "split") {
    const n = 3 + l;
    for (let i = 0; i < n; i++) g.temps.push({ x: ball.x, y: ball.y, vx: (i - (n - 1) / 2) * 3, vy: -6 - g.rnd() * 3, r: R * 0.85, k: 1, life: 7 + l });
  } else if (id === "laser") { g.laserT = 2 + 0.5 * l; g.laserTick = 0; }
  return true;
}

/* ---------- the gold shop ---------- */
export function buy(g, id, n) {
  const u = UPGRADES[id];
  if (!u) return 0;
  let bought = 0;
  for (let i = 0; i < (n || 1); i++) {
    const l = lv(g.upg, id), c = upgradeCost(id, l);
    if (l >= u.max || c > g.gold) break;
    g.gold -= c; g.upg[id] = l + 1; bought++;
  }
  if (bought && id === "drones") syncDrones(g);
  return bought;
}
/** How many levels of `id` the gold in hand buys, and what they cost. */
export function affordable(g, id, cap) {
  const u = UPGRADES[id];
  let l = lv(g.upg, id), gold = g.gold, n = 0, cost = 0;
  while (n < (cap || 1e4) && l < u.max) { const c = upgradeCost(id, l); if (c > gold) break; gold -= c; cost += c; l++; n++; }
  return { n, cost };
}

/* ---------- the draft: what breaking things buys you ---------- */
export function openDraft(g) {
  if (g.draft) return g.draft;
  if (g.pending <= 0) return null;
  const pool = [];
  const owned = Object.keys(g.ab).length;
  for (const id of Object.keys(ABILITIES)) {
    const l = abLv(g, id);
    if (l >= ABILITY_MAX) continue;
    if (!l && owned >= 4) continue;
    pool.push({ kind: "ab", id, w: l ? 1 : 1.6 });
  }
  for (const id of Object.keys(PERKS)) if (lv(g.perks, id) < PERKS[id].max) pool.push({ kind: "perk", id, w: 1 });
  const n = 3 + (lv(g.cores, "wisdom") ? 1 : 0), out = [];
  // No ability yet: the first draft always offers one, so the buttons appear early.
  if (!owned) { const abs = pool.filter((p) => p.kind === "ab"); const p = abs[Math.floor(g.rnd() * abs.length)]; out.push(p); pool.splice(pool.indexOf(p), 1); }
  while (out.length < n && pool.length) {
    let sum = 0; for (const p of pool) sum += p.w;
    let x = g.rnd() * sum, i = 0;
    for (; i < pool.length - 1; i++) { x -= pool[i].w; if (x <= 0) break; }
    out.push(pool.splice(i, 1)[0]);
  }
  g.draft = out.map((p) => ({ kind: p.kind, id: p.id }));
  return g.draft;
}
export function choose(g, i) {
  if (!g.draft || !g.draft[i]) return false;
  const c = g.draft[i];
  if (c.kind === "ab") { if (g.ab[c.id]) g.ab[c.id].lv++; else g.ab[c.id] = { lv: 1, cd: 0 }; }
  else { g.perks[c.id] = lv(g.perks, c.id) + 1; if (c.id === "twin") syncDrones(g); }
  g.pending = Math.max(0, g.pending - 1);
  g.draft = null;
  g.events.push({ type: "pick", kind: c.kind, id: c.id });
  return true;
}

/* ---------- the rebirth ---------- */
export const rebirthCores = (g) => coresFor(g.maxDepth);
export { abLv as abilityLevel };
