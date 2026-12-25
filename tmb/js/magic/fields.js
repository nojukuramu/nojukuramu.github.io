/* fields.js — what magic leaves in the ground: fire that spreads through grass, puddles, ice on a lake.
 *
 * The world is asked in cells two metres across, and only the cells something has happened to exist.
 * Each has a heat and a wet and decays back to nothing, so a grass fire costs what is burning and a
 * quiet continent costs nothing. Pure of drawing: groundfx reads `cells`. */

import { S, emit } from "../state.js";
import { touch } from "./react.js";
import { substance } from "./substance.js";
import { box } from "../world/brush.js";
import { clime, roofed } from "./nature.js"; import { smoulder } from "./aloft.js";

export const CELL = 2;
export const cells = new Map();
let W = null, acc = 0;
const REACH = 7, LIMIT = 320, FIRE = substance({ f: 1 }), key = (cx, cz) => cx * 8192 + cz;
export function setWorld(w) { W = w; clear(); }
export function clear() { if (W) for (const c of cells.values()) if (c.ice) W.remove(c.ice); cells.clear(); }
function cell(x, z, make) {
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), k = key(cx, cz);
  let c = cells.get(k);
  if (!c && make && cells.size < LIMIT) cells.set(k, (c = { k, cx, cz, x: (cx + 0.5) * CELL, z: (cz + 0.5) * CELL, heat: 0, wet: 0, burn: 0, ash: 0, slick: 0, ice: null, iceT: 0, hot: 0, by: null, y: W.height((cx + 0.5) * CELL, (cz + 0.5) * CELL), fuel: -1, w: W.water ? W.water((cx + 0.5) * CELL, (cz + 0.5) * CELL) : null })); // w: how high the water stands here, a brook on a hill too
  return c;
}
/** Is there something here that burns? Grass, straw, leaves: the world says how much, 0..1. */
const fuel = (c) => (c.fuel < 0 ? (c.fuel = W.fuel ? W.fuel(c.x, c.z) : 0) : c.fuel);

/** Leave `q` mana of a substance in the ground round a point. */
export function soak(x, z, r, s, q, by, y) {
  const n = Math.min(3, Math.ceil(r / CELL)), g = W.height(x, z);
  if (y != null && y - Math.max(g, 0) > r + 2.5) return;
  if (s.heat < 0.05 && s.cold < 0.05 && s.wet < 0.1 && s.dry < 0.1 && !s.molten && s.charge < 0.3) return;
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
    const d = Math.hypot(i, j) * CELL; if (d > r + 0.8) continue;
    const c = cell(x + i * CELL, z + j * CELL, true); if (!c) return;
    const f = q * (1 - 0.5 * d / (r + 1)) / Math.max(1, Math.sqrt(r));
    if (s.wet > 0.1) { c.slick = 0; c.wet = Math.min(1.5, c.wet + s.wet * f * 0.14); if (c.burn > 0 && c.wet > 0.25) { c.burn = 0; c.ash = 1; emit("hiss", c); } c.hot = 0; }
    if (s.dry > 0.1) c.wet = Math.max(0, c.wet - s.dry * f * 0.16);
    if (s.cold > 0.05) { c.heat -= s.cold * f; if (deep(c) && c.heat < -1.2) freeze(c, 14 + f); else if (c.wet > 0.15 && c.slick <= 0) glaze(c, 9 + f); if (c.burn > 0) c.burn = 0; }
    if (s.heat > 0.05) {
      if (c.slick > 0) { c.slick = 0; c.wet = 0.6; }
      if (s.molten && deep(c) && !c.ice) { freeze(c, 24 + f, true); continue; } // lava in a lake is a stepping stone
      if (c.ice && !c.crust) { c.iceT -= s.heat * f * 3; continue; }
      c.heat += s.heat * f; c.wet = Math.max(0, c.wet - s.heat * f * 0.1);
      if (s.molten && c.y > -0.05) c.hot = Math.max(c.hot, 6);
      if (c.heat > 1.4 && c.wet < 0.3 && c.burn <= 0 && c.ash < 0.5 && c.y > 0.05 && fuel(c) > 0.25) { c.burn = 5 + fuel(c) * 5; c.by = by; c.far = 0; emit("caught", c); }
    }
  }
}
/** A puddle under frost: nothing to stand on that was not there before, and less to stand with. */
function glaze(c, secs) { c.slick = secs; emit("glazed", c); }
function freeze(c, secs, crust) {
  c.iceT = Math.max(c.iceT, secs);
  if (c.ice) return; c.crust = !!crust;
  const top = c.w || 0; c.ice = box(c.x - 1.001, top - 0.5, c.z - 1.001, c.x + 1.001, top + 0.06, c.z + 1.001, { kind: crust ? "stone" : "ice" });
  W.add(c.ice); emit("iced", c);
}
export const hotNear = (x, z, r) => { for (const c of cells.values()) if (c.burn > 0 && Math.hypot(c.x - x, c.z - z) < r) return true; return false; };
export const deep = (c) => c.w != null ? c.w > c.y + 0.05 : c.y < -0.05;
export const wetNear = (x, z) => { const c = cell(x, z); return !!c && c.wet > 0.3; };
/** Is the ground here ice? For feet: ice on a lake, or a frozen puddle. */
export const slickAt = (x, y, z) => { if (!cells.size) return false; const c = cell(x, z); return !!c && (c.slick > 0 ? y - c.y < 0.35 : !!c.ice && !c.crust && y - (c.w || 0) < 0.35); };
/** All the wet ground joined to this spot, as cells; forty at most, and only four steps out to sea. Null on dry land. */
export function wetFrom(x, z) {
  const c0 = cell(x, z, true), wet = (c) => !!c && !c.ice && (deep(c) || (c.wet > 0.3 && c.slick <= 0)); if (!wet(c0)) return null;
  const out = [c0], seen = new Set([c0.k]);
  for (let i = 0; i < out.length && out.length < 40; i++) for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const px = out[i].x + u * CELL, pz = out[i].z + v * CELL; if (Math.hypot(px - x, pz - z) > 9) continue; const c = cell(px, pz, deep(c0)); if (wet(c) && !seen.has(c.k)) { seen.add(c.k); out.push(c); } }
  return out;
}
/** Water within reach that can be used: a lake or a brook, or a puddle. */
export function waterNear(x, z, r) { for (const c of cells.values()) if (c.wet > 0.3 && Math.hypot(c.x - x, c.z - z) < r) return true; for (let i = 0; i < 17; i++) { const d = i ? (i > 8 ? r : r / 2) : 0, a = i * Math.PI / 4, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, w = W.water ? W.water(px, pz) : 0; if (w != null && W.height(px, pz) < w - 0.05) return true; } return false; }
export const burningNear = (x, z, r) => { let n = 0; for (const c of cells.values()) if (c.burn > 0 && Math.hypot(c.x - x, c.z - z) < r) n++; return n; };
/** Law 6 for what is not a boulder: the puddle is gone, the fire is out. A lake does not notice. */
export function drain(x, z, r) { for (const c of cells.values()) if (c.wet > 0 && Math.hypot(c.x - x, c.z - z) < r) c.wet = 0; }
export function snuff(x, z, r) { for (const c of cells.values()) if (c.burn > 0 && Math.hypot(c.x - x, c.z - z) < r) { c.burn = 0; c.ash = 1; c.heat = 0; } }
export const at = (x, z) => cell(x, z);

export function update(dt) {
  acc += dt; if (acc < 0.25) return;
  const t = acc; acc = 0;
  const rain = S.weather ? S.weather.rain : 0, wind = S.weather ? S.weather.wind : [0.4, 0.2];
  let lit = 0, fx = 0, fz = 0; for (const c of cells.values()) if (c.burn > 0 || c.hot > 0) { lit++; fx += c.x; fz += c.z; } if (lit) smoulder(fx / lit, fz / lit, lit, t);
  for (const c of [...cells.values()]) {
    c.heat *= Math.exp(-t * 0.5); c.wet = Math.max(0, c.wet - t * 0.03); c.hot = Math.max(0, c.hot - t);
    if (rain > 0.2 && !(c.roof == null ? (c.roof = roofed(c.x, c.y, c.z)) : c.roof)) { c.wet = Math.min(1, c.wet + rain * t * 0.12); if (c.burn > 0 && c.wet > 0.45) { c.burn = 0; c.ash = 1; } }
    if (c.slick > 0) { c.slick -= t; if (c.slick <= 0) c.wet = Math.max(c.wet, 0.3); } else if (c.wet > 0.2 && c.burn <= 0 && !deep(c) && clime(c.x, c.z) < -2) glaze(c, 12); // up in the snow a puddle does it by itself
    if (c.ice) { c.iceT -= t; if (c.iceT <= 0) { W.remove(c.ice); c.ice = null; emit("thawed", c); } }
    if (c.burn > 0) {
      c.burn -= t; if (c.burn <= 0) c.ash = 1;
      // fire walks downwind, through whatever is dry
      // and tires as it goes: a spell burns a clearing, not a county
      const far = c.far || 0; if (far < REACH && Math.random() < t * 0.42 * (1 - far / REACH * 0.7)) {
        const a = Math.random() * 6.283, nx = c.x + (Math.cos(a) + wind[0]) * CELL, nz = c.z + (Math.sin(a) + wind[1]) * CELL, n = cell(nx, nz, true);
        if (n && n.burn <= 0 && n.ash < 0.4 && n.wet < 0.25 && n.y > 0.05 && fuel(n) > 0.3 && Math.random() < fuel(n)) { n.burn = (4 + fuel(n) * 5) * (1 - far / REACH * 0.45); n.by = c.by; n.far = far + 1; }
      }
    } else if (c.ash > 0) c.ash = Math.max(0, c.ash - t * 0.012);
    if (c.burn > 0 || c.hot > 0) for (const b of S.bodies) if (!b.dead && Math.abs(b.x - c.x) < 1.3 && Math.abs(b.z - c.z) < 1.3 && b.y - c.y < 0.9) touch(b, FIRE, (c.hot > 0 ? 3.4 : 1.5) * t * 2, { from: c.by && c.by !== b ? c.by : null });
    if (c.slick > 0 || (c.wet > 0.35 && !deep(c))) for (const b of S.bodies) if (!b.dead && !b.ghost && Math.abs(b.x - c.x) < 1.1 && Math.abs(b.z - c.z) < 1.1 && b.y - c.y < 0.4) {
      if (c.slick <= 0) { if (b.st.wet < 0.5) b.st.wet = Math.min(0.5, b.st.wet + t * 0.5); } // standing in it
      else if (!b.me && !b.boss && !b.lord && b.kind !== "thing" && !(b.st.stun > 0) && Math.hypot(b.vx, b.vz) > 3 && Math.random() < t * 1.6) { b.st.stun = 0.9; emit("slipped", b); }
    }
    if (c.burn <= 0 && !c.ice && c.slick <= 0 && c.hot <= 0 && c.ash <= 0 && c.wet < 0.02 && Math.abs(c.heat) < 0.1) cells.delete(c.k);
  }
}
