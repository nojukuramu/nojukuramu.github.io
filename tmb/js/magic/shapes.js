/* shapes.js — the forms that know how to go about by themselves: Wheel, Fangs, Breath and Noose (MAGIC.md, section 5).
 *
 * An orb is thrown and lands, and parcels.js does that for every form there was. These four each have a way of moving that is
 * the whole point of them: one keeps to the ground, one comes up out of it, one leaves the hand and does not let go of it, one
 * closes. They touch things through parcels.js as everything does, so what they are made of still decides what they do.
 *
 * It and parcels.js hold hands, as nature.js does. Pure. */
import { S, emit } from "../state.js"; import { touch } from "./react.js"; import * as fields from "./fields.js"; import { end } from "./parcels.js"; import { GRAVITY } from "./compile.js"; import { newTrace } from "../world/brush.js"; import { clamp } from "../util.js";
let W = null; export const setWorld = (w) => { W = w; }; const TR = newTrace();

/* Whoever this may touch: not whoever sent it, and not their friends unless it is good for them. */
function* others(p) { for (const b of S.bodies) if (!b.dead && !b.ghost && b !== p.by && (b.team !== p.team || b.kind === "thing" || p.s.mend > 0.05)) yield b; }
function hit(p, b, q, d, push, ke) { { const thin = 1 / Math.sqrt(p.N.vast || 1); q *= thin; ke *= thin; } const l = Math.hypot(d[0], d[1], d[2]) || 1, u = d.map((v) => v / l); touch(b, p.s, q, { from: p.by, mult: p.out, ke, sharp: p.N.sharp, mercy: p.N.mercy, dir: u, p: u.map((v) => v * push), magic: true }); emit("struck", p, b, 0.5); }
const ground = (p, x, z) => { const w = W.water ? W.water(x, z) : 0, g = W.height(x, z); return p.s.dens < 1.1 && w != null ? Math.max(g, w) : g; }; // what is lighter than water rolls over it

export const reachOf = (N) => ({ breath: 3.5 + N.size * 3 + N.speed * 0.05, fangs: 5 + N.size * 6 + N.speed * 0.15, noose: 2.6 + N.size * 2.4 }[N.form] || 0);

export const OWN = {
  /* Downhill it gains and uphill it loses, like anything round. */
  wheel(p, dt) {
    if (!p.on) { p.on = 1; p.y = Math.max(p.y - 1, ground(p, p.x, p.z) + p.r); p.vy = 0; if (Math.hypot(p.vx, p.vz) < 1) { p.vx = p.dx * 3; p.vz = p.dz * 3; } }
    const e = 0.7, gx = (W.height(p.x + e, p.z) - W.height(p.x - e, p.z)) / (2 * e), gz = (W.height(p.x, p.z + e) - W.height(p.x, p.z - e)) / (2 * e), low = p.y < ground(p, p.x, p.z) + p.r + 0.15;
    if (low) { const k = GRAVITY * 0.7 / (1 + gx * gx + gz * gz) * dt; p.vx -= gx * k; p.vz -= gz * k; const drag = Math.exp(-dt * 0.12); p.vx *= drag; p.vz *= drag; } p.vy -= GRAVITY * dt;
    const nx = p.x + p.vx * dt, nz = p.z + p.vz * dt, hr = Math.min(0.4, p.r * 0.5); W.trace(p.x, p.y + 0.35, p.z, nx, p.y + 0.35, nz, hr, 0.1, hr, TR); if ((TR.fraction < 1 || TR.startsolid) && TR.ny < 0.6 && TR.brush) { end(p, true); return; }
    p.x = nx; p.z = nz; p.y += p.vy * dt; const g = ground(p, nx, nz) + p.r; if (p.y < g) { p.y = g; p.vy = 0; } const sp = Math.hypot(p.vx, p.vz); p.roll = (p.roll || 0) + sp / Math.max(0.2, p.r) * dt; if (sp < 1.2 && p.age > 0.5) { end(p, true); return; }
    p.mark = (p.mark || 0) - dt; if (p.mark < 0 && low) { p.mark = 0.12; fields.soak(p.x, p.z, p.r * 0.6, p.s, p.q * 0.12, p.by, p.y); }
    for (const b of others(p)) if (!p.hits.has(b) && Math.hypot(b.x - p.x, b.z - p.z) < p.r + (b.r || 0.4) && b.y < p.y + p.r && b.y + (b.h || 1.8) > p.y - p.r) { p.hits.set(b, 1); hit(p, b, p.q * 0.7, [p.vx, 1.5, p.vz], p.m * sp * 0.8, 0.5 * p.m * sp * sp * 0.6); p.q *= 0.86; const k = clamp(1 - (b.mass || 70) / (p.m * 14 + 90) * 0.6, 0.3, 1); p.vx *= k; p.vz *= k; }
  },
  /* A row of points coming up through the ground, one after another, away from you. They stand a moment and are gone. */
  fangs(p, dt) {
    if (!p.on) { p.on = 1; p.tips = []; p.far = p.N.where === "aim" ? 0 : 1.1; p.ox = p.x; p.oz = p.z; const l = Math.hypot(p.dx, p.dz) || 1; p.fx = p.dx / l; p.fz = p.dz / l; p.span = reachOf(p.N); }
    p.went = (p.went || 0) + dt * (11 + p.N.speed * 0.12);
    while (p.went > 1.05 && p.far < p.span) {
      p.went -= 1.05; const x = p.ox + p.fx * p.far, z = p.oz + p.fz * p.far, y = W.height(x, z); p.far += 1.05; if (y < -0.4 && p.s.dens < 1.5) continue; p.x = x; p.z = z; p.y = y + 0.5; p.tips.push([x, y, z, p.age, 0.75 + 0.5 * p.far / p.span]); emit("fang", p, x, y, z); fields.soak(x, z, 0.8, p.s, p.q * 0.18, p.by, y);
      for (const b of others(p)) if (!p.hits.has(b) && Math.hypot(b.x - x, b.z - z) < 0.75 + p.r + (b.r || 0.4) && b.y < y + 1.8) { p.hits.set(b, 1); hit(p, b, p.q * 0.6, [p.fx * 0.4, 1.6, p.fz * 0.4], 330 + p.m * 6, 500 + p.m * 90); }
    }
  },
  /* A cone from the hand, that goes where you turn for as long as there is breath in it. */
  breath(p, dt) {
    const b0 = p.by, f = b0 && b0.face; if (!p.on) { p.on = 1; p.span = reachOf(p.N); p.turn0 = f == null ? 0 : Math.atan2(-p.dx, -p.dz) - f; } const free = p.c.fixed || f == null;
    if (!free) { const a = f + p.turn0, h = Math.hypot(p.dx, p.dz) || 1e-3; p.dx = -Math.sin(a) * h; p.dz = -Math.cos(a) * h; p.hx = b0.x - Math.sin(a) * 0.4; p.hy = b0.y + (b0.h || 1.8) * 0.72; p.hz = b0.z - Math.cos(a) * 0.4; if (b0.dead) return end(p); } else if (p.hx == null) { p.hx = p.x; p.hy = p.y; p.hz = p.z; }
    p.x = p.hx + p.dx * p.span * 0.6; p.y = Math.max(p.hy + p.dy * p.span * 0.6, W.height(p.x, p.z) + 0.3); p.z = p.hz + p.dz * p.span * 0.6; p.beat = (p.beat || 0) - dt; if (p.beat > 0) return; p.beat = 0.2; fields.soak(p.x, p.z, 1.2, p.s, p.q * 0.08, p.by, p.y);
    for (const b of others(p)) { const x = b.x - p.hx, y = b.y + (b.h || 1.8) * 0.5 - p.hy, z = b.z - p.hz, d = Math.hypot(x, y, z) || 1; if (d - (b.r || 0.4) > p.span || (x * p.dx + y * p.dy + z * p.dz) / d < (d < 1.4 ? 0.3 : 0.88)) continue; W.trace(p.hx, p.hy, p.hz, b.x, b.y + (b.h || 1.8) * 0.5, b.z, 0.05, 0.05, 0.05, TR); if (TR.fraction < 0.9) continue; hit(p, b, p.q * 0.16 * (1 - 0.4 * d / p.span), [x, y, z], p.m * 6, 0); }
  },
  /* A ring lying on the ground that draws shut, and brings what is inside it along. */
  noose(p, dt) {
    if (!p.on) { p.on = 1; p.span = reachOf(p.N); p.rad = p.span; if (p.N.where !== "aim" && !p.c.fixed) { p.x = p.by.x; p.z = p.by.z; } p.y = W.height(p.x, p.z) + 0.5; } const u = clamp(p.age / p.life, 0, 1), was = p.rad; p.rad = p.span * (1 - u * u) + 0.5; const v = (was - p.rad) / Math.max(dt, 1e-3); p.beat = (p.beat || 0) - dt; const slow = p.beat <= 0; if (slow) p.beat = 0.3;
    for (const b of others(p)) { const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz) || 1; if (d > was + 0.7 || d < p.rad - 0.5 || Math.abs(b.y - p.y + 0.5) > 2.2) continue; if (slow) hit(p, b, p.q * 0.22, [dx, 0, dz], 0, 0); if (!b.fixed && !b.boss && !b.lord && b.kind !== "thing") { const n = (b.vx * dx + b.vz * dz) / d, want = v + 1.5; if (n < want) { const k = Math.min(1, dt * 14) * Math.min(1, 160 / (b.mass || 70)); b.vx += dx / d * (want - n) * k; b.vz += dz / d * (want - n) * k; } } }
  }
};
