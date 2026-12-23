/* railworks.js — everything of the railway that stands still: rails, ballast, arches, trestles, tunnels, posts, gates and stations.
 *
 * railroute.js says where the line is and how it is carried; this turns a stretch of it into one mesh and the brushes to walk
 * on. The deck and its brushes go up as build.js's road bridges do (a slab a stretch, Site-less because it bends); the hill
 * over a tunnel is not drawn to look like the ground, it is the ground: the terrain's own vertices, at the heights the
 * hill had before the tunnel was dug (geo.surface), in the terrain's own material. */
import { Geo, shade, mixc, rgb } from "../mesh.js"; import { L as LAY } from "../surfaces.js"; import { makeBrush } from "./brush.js";
import { height, surface, ground, realmAt, roadLines, placeById } from "./geo.js"; import { REALMS } from "./places.js";
import { along, loop, spur, lines, works, stations, crossings, STEP, GAUGE, TRACKS, BREAK } from "./railroute.js"; import { clamp, lerp, smooth, mulberry, hash2, noise } from "../util.js";
import * as THREE from "three";

export const SEG = 8; // samples in a stretch: 64 metres
const IRON = 0x6d6a70, WORN = 0xb9bcc4, OAK = 0x5b4433, TAR = 0x3d322b, GRIT = 0x8d857b, BRASS = 0xc79a4a, CRYS = 0x8fe6ff;
const A = {}, B = {};
/** A point beside the line: s metres along, `lat` to its right, `up` above the rail's top. */
export function spot(L, s, lat, up, o) { o = along(L, s, o || {}); return [o.x - o.hz * lat, o.y + up, o.z + o.hx * lat]; }
/** Four corners, turned to face `out`, whichever way round they were given. */
export function face(g, a, b, c, d, col, out) { const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2]; let n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; const l = Math.hypot(n[0], n[1], n[2]); if (l < 1e-7) return; const k = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0 ? -1 : 1; n = [n[0] / l * k, n[1] / l * k, n[2] / l * k]; if (k < 0) g.quad(d, c, b, a, col, n); else g.quad(a, b, c, d, col, n); }
/** A six-sided solid from its foot and its head, four corners each, the same way round. */
export const block = (lo, hi, kind) => makeBrush([...lo, ...hi], [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], { kind: kind || "stone" });
/** A profile [[lat, up], ...] drawn along the line. Its outside is on the left of the way the profile is written. */
function draw(g, L, s0, s1, step, prof, col, off) {
  const n = Math.max(1, Math.round((s1 - s0) / step)), F = []; for (let i = 0; i <= n; i++) F.push(along(L, lerp(s0, s1, i / n), {}));
  for (let k = 1; k < prof.length; k++) { const p = prof[k - 1], q = prof[k], du = q[0] - p[0], dv = q[1] - p[1], l = Math.hypot(du, dv) || 1, nl = -dv / l, nu = du / l, c = rgb(Array.isArray(col) && col.length === prof.length - 1 && prof.length > 4 ? col[k - 1] : col); let w = null;
    for (const f of F) { const X = (t) => [f.x - f.hz * (t[0] + off), f.y + t[1], f.z + f.hx * (t[0] + off)], a = g.v(...X(p), -f.hz * nl, nu, f.hx * nl, c), b = g.v(...X(q), -f.hz * nl, nu, f.hx * nl, c); if (w) g.i.push(w[0], w[1], a, w[1], b, a); w = [a, b]; } }
}
/** A box beside the line: from s to s along, lat to lat, up to up. */
function bar(g, L, s0, s1, a0, a1, u0, u1, col, skip) {
  const f = along(L, s0, A), q = along(L, s1, B), X = (h, a, u) => [h.x - h.hz * a, h.y + u, h.z + h.hx * a], r = [-f.hz, 0, f.hx], t = [f.hx, 0, f.hz], m = (v) => v.map((e) => -e);
  const c = [X(f, a0, u0), X(f, a1, u0), X(q, a1, u0), X(q, a0, u0), X(f, a0, u1), X(f, a1, u1), X(q, a1, u1), X(q, a0, u1)];
  face(g, c[4], c[5], c[6], c[7], col, [0, 1, 0]); face(g, c[1], c[2], c[6], c[5], col, r); face(g, c[0], c[3], c[7], c[4], col, m(r)); if (!skip) { face(g, c[0], c[1], c[5], c[4], col, m(t)); face(g, c[3], c[2], c[6], c[7], col, t); } return c;
}
const slab = (L, s0, s1, a0, a1, u0, u1, kind) => { const p = (s, a, u) => spot(L, s, a, u); return block([p(s0, a0, u0), p(s0, a1, u0), p(s1, a1, u0), p(s1, a0, u0)], [p(s0, a0, u1), p(s0, a1, u1), p(s1, a1, u1), p(s1, a0, u1)], kind); };

/* ---------------------------------------------------------------
   Rails, sleepers and the stone they lie in
   --------------------------------------------------------------- */
const RAIL = [[-0.075, -0.15], [-0.03, -0.11], [-0.04, 0], [0.04, 0], [0.03, -0.11], [0.075, -0.15]];
export const tracksOf = (L) => (L === loop ? [-TRACKS, TRACKS] : [0]);
/** Is this piece of the branch one that is no longer there? */
export const gone = (L, s) => L === spur && s > BREAK.from && s < BREAK.to;
function track(g, L, s0, s1, near, bridge) {
  const T = tracksOf(L), hw = L === loop ? 4.6 : 2.2, old = L === spur, rnd = mulberry(Math.floor(s0) * 7 + 3);
  g.set(0).on(LAY.cobble); draw(g, L, s0, s1, near ? 8 : 16, bridge ? [[-hw, -0.24], [hw, -0.24]] : [[-hw - 0.9, -0.5], [-hw, -0.24], [hw, -0.24], [hw + 0.9, -0.5]], old ? 0x76705f : GRIT, 0);
  if (near) { g.on(LAY.planks); for (let s = Math.ceil(s0 / 0.82) * 0.82; s < s1; s += 0.82) for (const t of T) { const q = rnd(); if (old && q < 0.12) continue; const w = q * 0.06, c = shade(old ? 0x5d5648 : OAK, 0.75 + q * 0.45); bar(g, L, s - 0.13, s + 0.13, t - 1.35 - w, t + 1.35 + w, -0.26, -0.13 - (old ? q * 0.06 : 0), c); } }
  g.set(0, old ? 0.05 : 0.75).on(LAY.metal); for (const t of T) for (const e of [-GAUGE / 2, GAUGE / 2]) draw(g, L, s0, s1, near ? 4 : 16, near ? RAIL : [[-0.05, -0.02], [0.05, -0.02]], old ? 0x7a4a30 : near ? [IRON, IRON, WORN, IRON, IRON] : WORN, t + e); g.set(0).on(0);
}

/* ---------------------------------------------------------------
   Over: arches of stone, or a trestle where there was more wood than stone
   --------------------------------------------------------------- */
const stoneOf = (r) => mixc(REALMS[r] ? REALMS[r].wall : 0xb0a595, 0x9a9288, r === "lumen" ? 0.25 : 0.55), woodOf = (r) => mixc(REALMS[r].wood2, 0x5b4433, 0.4);
const W2 = 5.3, SPAN = 16;
export const styleOf = (w) => { let d = 0; for (let i = w.a; i <= w.b; i++) d = Math.max(d, w.line.y[i % w.line.n] - w.line.g[i % w.line.n]); const r = realmAt(w.line.x[w.a % w.line.n], w.line.z[w.a % w.line.n]); return { deep: d, realm: r, wood: w.line === spur || d < 17 && (r === "stone" || r === "gale" || r === "tide") }; };
/** One arch: between piers at s0 and s1, its crown `top` under the rail, `R` the rise, wall at `hw` either side. */
function arch(g, L, s0, s1, top, rise, hw, deck, col, fine) {
  const n = fine ? 12 : 6, m = (s0 + s1) / 2, h = (s1 - s0) / 2 - 1.35, P = []; for (let i = 0; i <= n; i++) { const a = Math.PI * i / n; P.push([m - Math.cos(a) * h, top - rise + Math.sin(a) * rise]); }
  g.on(LAY.ashlar); for (const e of [-1, 1]) { const f = along(L, m, A), out = [-f.hz * e, 0, f.hx * e];
    for (let i = 1; i <= n; i++) { const a = P[i - 1], b = P[i]; face(g, spot(L, a[0], hw * e, a[1]), spot(L, b[0], hw * e, b[1]), spot(L, b[0], hw * e, deck), spot(L, a[0], hw * e, deck), col, out);
      if (fine) { const a2 = [m + (a[0] - m) * 1.1, top - rise + (a[1] - top + rise) * 1.1], b2 = [m + (b[0] - m) * 1.1, top - rise + (b[1] - top + rise) * 1.1], k = shade(col, 1.1 + (i & 1) * 0.1), x = hw + 0.14; face(g, spot(L, a[0], x * e, a[1]), spot(L, b[0], x * e, b[1]), spot(L, b2[0], x * e, b2[1]), spot(L, a2[0], x * e, a2[1]), k, out); face(g, spot(L, a2[0], x * e, a2[1]), spot(L, b2[0], x * e, b2[1]), spot(L, b2[0], hw * e, b2[1]), spot(L, a2[0], hw * e, a2[1]), k, [0, 1, 0]); } }
    for (const [u, v] of [[s0, m - h], [m + h, s1]]) face(g, spot(L, u, hw * e, top - rise), spot(L, v, hw * e, top - rise), spot(L, v, hw * e, deck), spot(L, u, hw * e, deck), col, out); }
  for (let i = 1; i <= n; i++) { const a = P[i - 1], b = P[i], c = along(L, m, B); face(g, spot(L, a[0], -hw, a[1]), spot(L, b[0], -hw, b[1]), spot(L, b[0], hw, b[1]), spot(L, a[0], hw, a[1]), shade(col, 0.72), [c.hx * (m - (a[0] + b[0]) / 2), -4, c.hz * (m - (a[0] + b[0]) / 2)]); }
}
/** A pier with a batter, standing at s, from `top` under the rail down to the ground. */
function pier(S, L, s, top, hw, thick, col, fine) {
  const g = S.g, f = along(L, s, {}), gy = Math.min(height(f.x, f.z), height(f.x - f.hz * hw, f.z + f.hx * hw), height(f.x + f.hz * hw, f.z - f.hx * hw)), drop = f.y + top - gy + 2; if (drop < 0.6) return; const k = drop * 0.028, X = (a, u, d) => [f.x - f.hz * a + f.hx * d, f.y + u, f.z + f.hx * a + f.hz * d], T = thick / 2, r = [-f.hz, 0, f.hx], t = [f.hx, 0, f.hz], neg = (v) => v.map((e) => -e);
  const cut = drop > 9 ? [[top, 0], [top - 0.5, 0.35], [top - 1.1, 0.35], [top - 1.1, 0.0001], [top - drop, k]] : [[top, 0], [top - drop, k]]; g.on(LAY.ashlar);
  for (let i = 1; i < cut.length; i++) { const [u, a] = cut[i - 1], [v, b] = cut[i], c = i === cut.length - 1 ? col : shade(col, 1.12), q = (h, w, e, z) => X((hw + w) * e, h, (T + w) * z); if (u === v) continue; for (const e of [-1, 1]) { face(g, q(u, a, e, -1), q(u, a, e, 1), q(v, b, e, 1), q(v, b, e, -1), c, e > 0 ? r : neg(r)); face(g, q(u, a, -1, e), q(u, a, 1, e), q(v, b, 1, e), q(v, b, -1, e), c, e > 0 ? t : neg(t)); } }
  // a foot for the water to part on
  if (fine && gy < 0.5) { const y = 1.6 - f.y, d = gy - 2 - f.y; for (const e of [-1, 1]) { const p = X((hw + k + 1.9) * e, 0, 0), q1 = (u) => [X((hw + k) * e, u, -T - k), [p[0], f.y + u, p[2]], X((hw + k) * e, u, T + k)], a = q1(y), b = q1(d); face(g, a[0], a[1], b[1], b[0], shade(col, 0.8), [r[0] * e - t[0], 0, r[2] * e - t[2]]); face(g, a[1], a[2], b[2], b[1], shade(col, 0.8), [r[0] * e + t[0], 0, r[2] * e + t[2]]); g.face([a[0], a[2], a[1]], col); g.face([a[1], a[2], a[0]], col); } }
  S.solids.push(block([X(-hw - k, top - drop, -T - k), X(hw + k, top - drop, -T - k), X(hw + k, top - drop, T + k), X(-hw - k, top - drop, T + k)], [X(-hw, top, -T), X(hw, top, -T), X(hw, top, T), X(-hw, top, T)]));
}
/** A stick of timber from point to point. */
function stick(g, a, b, r, col) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, u = Math.abs(d[1]) / l > 0.9 ? [1, 0, 0] : [0, 1, 0]; let x = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]]; const xl = Math.hypot(...x); x = x.map((v) => v / xl * r); const y = [(d[1] * x[2] - d[2] * x[1]) / l, (d[2] * x[0] - d[0] * x[2]) / l, (d[0] * x[1] - d[1] * x[0]) / l], P = (p, i, j) => [p[0] + x[0] * i + y[0] * j, p[1] + x[1] * i + y[1] * j, p[2] + x[2] * i + y[2] * j]; for (const [i, j, k, m, o] of [[-1, -1, 1, -1, [-y[0], -y[1], -y[2]]], [1, -1, 1, 1, x], [1, 1, -1, 1, y], [-1, 1, -1, -1, [-x[0], -x[1], -x[2]]]]) face(g, P(a, i, j), P(a, k, m), P(b, k, m), P(b, i, j), col, o); }
export { stick };
function bent(S, L, s, hw, col, fine, tilt) {
  const g = S.g, f = along(L, s, {}), rnd = mulberry(Math.floor(s)), k = tilt || 0; g.on(LAY.planks);
  const X = (a, u) => [f.x - f.hz * a + f.hx * k * u, f.y + u, f.z + f.hx * a + f.hz * k * u], foot = [], lo = (a) => height(f.x - f.hz * a, f.z + f.hx * a) - f.y - 1.4;
  for (const a of L === loop ? [-1, -0.36, 0.36, 1] : [-1, 1]) { const top = a * hw * 0.86, d = -1.1, b0 = top + a * 0.13 * Math.max(0, -lo(top) - 1), b = lo(b0); if (b > d - 0.5) continue; foot.push([a, top, b0, b]); stick(g, X(top, d), X(b0, b), 0.2, shade(col, 0.8 + rnd() * 0.35)); }
  if (foot.length < 2) return; const first = foot[0], last = foot[foot.length - 1], low = Math.max(first[3], last[3]) + 1.8, H = -1.1 - low, n = Math.max(1, Math.round(H / 4.6)), at = (q, u) => lerp(q[1], q[2], (-1.1 - u) / (-1.1 - q[3] || 1));
  for (let i = 0; i <= n; i++) { const u = lerp(-1.2, low, i / n); stick(g, X(at(first, u) - 0.4, u), X(at(last, u) + 0.4, u), 0.15, shade(col, 0.9)); if (i && fine) { const w = lerp(-1.2, low, (i - 1) / n); stick(g, X(at(first, w), w), X(at(last, u), u), 0.1, shade(col, 0.7)); stick(g, X(at(last, w), w), X(at(first, u), u), 0.1, shade(col, 0.75)); } }
  for (const q of [first, last]) { const p = X(lerp(q[1], q[2], 0.6), 0); S.solids.push(makeBrush([[-0.3, -0.3], [0.3, -0.3], [0.3, 0.3], [-0.3, 0.3]].flatMap(([x, z]) => [[p[0] + x, f.y + q[3], p[2] + z], [p[0] + x, f.y - 1, p[2] + z]]), [[0, 2, 4, 6], [1, 3, 5, 7], [0, 1, 3, 2], [2, 3, 5, 4], [4, 5, 7, 6], [6, 7, 1, 0]], { kind: "wood" })); }
}
function bridge(S, L, w, s0, s1, near) {
  const st = styleOf(w), g = S.g, ds = L.ds, a = w.a * ds, hw = L === loop ? W2 : 2.7, col = stoneOf(st.realm), wood = woodOf(st.realm);
  for (let s = s0; s < s1 - 0.1; s += ds) { if (gone(L, s + ds / 2)) continue; S.solids.push(slab(L, s, s + ds, -hw, hw, -1.3, -0.3, st.wood ? "wood" : "stone")); }
  const piers = []; for (let s = a + ds; s < w.b * ds + 1; s += SPAN) if (s >= s0 - 0.01 && s < s1 - 0.01) piers.push(s);
  if (st.wood) {
    g.on(LAY.planks); for (const [u, v] of parts(L, s0, s1)) { draw(g, L, u, v, 8, [[-hw, -0.32], [hw, -0.32]], shade(wood, 0.9), 0); for (const e of [-1, 1]) { draw(g, L, u, v, 8, e > 0 ? [[hw, -0.3], [hw, -1.1], [hw - 0.35, -1.1]] : [[-hw + 0.35, -1.1], [-hw, -1.1], [-hw, -0.3]], wood, 0); draw(g, L, u, v, 8, e > 0 ? [[hw - 0.1, 0.95], [hw + 0.02, 0.95], [hw + 0.02, 0.78]] : [[-hw - 0.02, 0.78], [-hw - 0.02, 0.95], [-hw + 0.1, 0.95]], wood, 0); draw(g, L, u, v, 8, [[hw - 0.9, -1.1], [-hw + 0.9, -1.1]], shade(wood, 0.6), 0); } }
    for (let s = Math.ceil(s0 / 4) * 4; s < s1; s += 4) { if (gone(L, s)) continue; for (const e of [-1, 1]) stick(g, spot(L, s, (hw - 0.04) * e, -0.8), spot(L, s, (hw - 0.04) * e, 0.95), 0.08, wood); }
    for (const s of piers) for (const q of [s, s + SPAN / 2]) if (!gone(L, q) && q < w.b * ds + 2) bent(S, L, q, hw, wood, near); return;
  }
  // stone: a parapet with a string course, a pier every sixteen metres, an arch between, and a second tier where it is deep
  g.on(LAY.ashlar); for (const e of [-1, 1]) { const P = [[hw - 0.45, -0.3], [hw - 0.45, 0.72], [hw - 0.55, 0.78], [hw - 0.55, 0.95], [hw + 0.1, 0.95], [hw + 0.1, 0.78], [hw, 0.72], [hw, -0.7], [hw + 0.28, -0.8], [hw + 0.28, -1.1], [hw, -1.25]]; draw(g, L, s0, s1, 8, e > 0 ? P : P.map(([x, y]) => [-x, y]).reverse(), shade(col, 1.05), 0); }
  for (let s = s0; s < s1 - 0.1; s += ds) for (const e of [-1, 1]) S.solids.push(slab(L, s, s + ds, e > 0 ? hw - 0.5 : -hw, e > 0 ? hw : -hw + 0.5, -0.3, 0.95));
  const end = w.b * ds; for (let s = a + ds - SPAN; s < end + 1; s += SPAN) { if (s + SPAN <= s0 || s >= s1) continue; if (s < s0 - 0.01) continue; const u = Math.max(s, a - 2), v = Math.min(s + SPAN, end + 2); if (v - u < 5) { fill(g, L, u, v, hw, col); continue; } arch(g, L, u, v, -2.1, Math.min(6.4, (v - u) / 2 - 1.35), hw, -1.2, col, near); const m = along(L, (u + v) / 2, A), d = m.y - height(m.x, m.z); if (d > 36) arch(g, L, u, v, -25, Math.min(6, (v - u) / 2 - 1.35), hw - 0.7, -23.4, shade(col, 0.95), near), floor(g, L, u, v, hw - 0.7, -23.4, shade(col, 1.05)); }
  if (piers.length && Math.abs(piers[0] - a - ds) < 0.1 && s0 <= a) { /* the first abutment is the bank itself */ }
  for (const s of piers) pier(S, L, s, -8.4 + 0.3, hw, 2.7, col, near);
  if (s0 <= a + 0.1) abut(S, L, a, -1, hw, col); if (s1 >= end - 0.1) abut(S, L, end, 1, hw, col);
}
const floor = (g, L, u, v, hw, y, col) => { g.on(LAY.ashlar); draw(g, L, u, v, 8, [[-hw, y], [hw, y]], col, 0); };
const fill = (g, L, u, v, hw, col) => { g.on(LAY.ashlar); draw(g, L, u, v, 8, [[hw, -1.2], [hw, -9]], col, 0); draw(g, L, u, v, 8, [[-hw, -9], [-hw, -1.2]], col, 0); };
/** Where the bank ends and the first arch begins: a wall across, and its wings let down the slope. */
function abut(S, L, s, dir, hw, col) { const g = S.g, p = (d, a, u) => spot(L, s + d * dir, a, u), f = along(L, s, {}), t = [-f.hx * dir, 0, -f.hz * dir]; g.on(LAY.ashlar); face(g, p(-2, -hw, -0.3), p(-2, hw, -0.3), p(-2, hw, -11), p(-2, -hw, -11), shade(col, 0.9), t); for (const e of [-1, 1]) { const o = [-f.hz * e, 0, f.hx * e]; face(g, p(-2, hw * e, 0.95), p(8, hw * e, 0.95), p(8, hw * e, -9), p(-2, hw * e, -11), col, o); const a = p(-0.9, hw * e, 0), q = [a[0] - f.hz * e * 0.05, f.y, a[2] + f.hx * e * 0.05]; g.place(q[0], q[1], q[2], Math.atan2(-f.hx, -f.hz)); g.box(-0.62, -11, -0.95, 0.62, 1.1, 0.95, col, 0.02).box(-0.8, 1.1, -1.12, 0.8, 1.4, 1.12, shade(col, 1.15)); g.loft([{ x: 0, y: 1.4, z: 0, rx: 0.5, rz: 0.5, c: col }, { x: 0, y: 1.75, z: 0, rx: 0.28, rz: 0.28, c: col }, { x: 0, y: 2.1, z: 0, rx: 0.42, rz: 0.42, c: col }, { x: 0, y: 2.5, z: 0, rx: 0.05, rz: 0.05, c: col }], 10); g.at(null); } }
/** A stretch, less the part of it that fell down. */
function parts(L, s0, s1) { if (L !== spur || s1 <= BREAK.from || s0 >= BREAK.to) return [[s0, s1]]; const o = []; if (s0 < BREAK.from) o.push([s0, BREAK.from]); if (s1 > BREAK.to) o.push([BREAK.to, s1]); return o; }

/* ---------------------------------------------------------------
   Under: a vault of dressed stone, a face at each end, and the hill put back
   --------------------------------------------------------------- */
const VAULT = (() => { const o = [[-4.5, -0.35], [-4.5, 0.9], [-4.62, 1.0], [-4.62, 3.1]]; for (let i = 1; i < 12; i++) { const a = Math.PI * i / 12; o.push([-4.62 * Math.cos(a), 3.1 + 3.55 * Math.sin(a)]); } o.push([4.62, 3.1], [4.62, 1.0], [4.5, 0.9], [4.5, -0.35]); return o; })();
function tunnel(S, L, w, s0, s1) {
  const g = S.g, r = realmAt(L.x[w.a % L.n], L.z[w.a % L.n]), col = shade(stoneOf(r), 0.62), ds = L.ds, a = w.a * ds, b = w.b * ds; g.on(LAY.ashlar);
  draw(g, L, s0, s1, 8, VAULT.slice().reverse(), col, 0); g.on(LAY.cobble); draw(g, L, s0, s1, 8, [[-4.7, -0.27], [4.7, -0.27]], 0x5a554f, 0);
  // ribs, and a crystal in a bracket at every other one
  for (let s = Math.ceil(s0 / 8) * 8; s < s1; s += 8) { g.on(LAY.ashlar); const c = shade(stoneOf(r), 0.8), f = along(L, s, {}); for (let i = 1; i < VAULT.length; i++) { const p = VAULT[i - 1], q = VAULT[i], k = 0.955, K = (v) => [v[0] * k, v[1] > 3 ? 3.1 + (v[1] - 3.1) * k : v[1]], p2 = K(p), q2 = K(q), m = [-(p[0] + q[0]), 5 - (p[1] + q[1])], out = [-f.hz * m[0], m[1], f.hx * m[0]]; face(g, spot(L, s - 0.35, ...p2), spot(L, s - 0.35, ...q2), spot(L, s + 0.35, ...q2), spot(L, s + 0.35, ...p2), c, out); for (const e of [-1, 1]) face(g, spot(L, s + 0.35 * e, ...p), spot(L, s + 0.35 * e, ...q), spot(L, s + 0.35 * e, ...q2), spot(L, s + 0.35 * e, ...p2), shade(c, 0.8), [f.hx * e, 0, f.hz * e]); }
    if (Math.round(s / 8) % 2 === 0) { const e = Math.round(s / 16) % 2 ? 1 : -1, p = spot(L, s, 4.05 * e, 2.75); g.on(LAY.metal).set(0, 0.5); stick(g, spot(L, s, 4.6 * e, 2.4), p, 0.05, BRASS); g.set(1, 0.6).on(0); g.loft([{ x: p[0], y: p[1], z: p[2], rx: 0.05, rz: 0.05, c: CRYS }, { x: p[0], y: p[1] + 0.22, z: p[2], rx: 0.13, rz: 0.13, c: CRYS }, { x: p[0], y: p[1] + 0.55, z: p[2], rx: 0.01, rz: 0.01, c: 0xffffff }], 6); g.set(0); S.lamps.push({ x: p[0], y: p[1], z: p[2], dark: 1 }); } }
  for (let s = s0; s < s1 - 0.1; s += ds) { for (const e of [-1, 1]) S.solids.push(slab(L, s, s + ds, e > 0 ? 4.5 : -6, e > 0 ? 6 : -4.5, -1, 5.2)); S.solids.push(slab(L, s, s + ds, -6, 6, 6.25, 7)); }
  if (s0 <= a + 0.1) portal(S, L, a, -1, r); if (s1 >= b - 0.1) portal(S, L, b, 1, r);
}
/** The way in, seen from outside: a wall across the cutting with the hole in it. */
function portal(S, L, s, dir, realm) {
  const g = S.g, f = along(L, s, {}), col = stoneOf(realm), out = [f.hx * dir, 0, f.hz * dir], P = (a, u, d) => spot(L, s + (d || 0) * dir, a, u), X = 10.5; let top = 8.4; for (const a of [-8, -4, 0, 4, 8]) { const p = P(a, 0, -2.5); top = Math.max(top, surface(p[0], p[2]) - f.y + 0.9); } top = Math.min(top, 15);
  g.on(LAY.ashlar); const H = VAULT.filter((v) => v[1] > -0.3), D = 0.5; for (let i = 1; i < H.length; i++) { const p = H[i - 1], q = H[i], T = (v) => [v[0] * (v[1] > 3 ? 1.0 : 1), top]; face(g, P(p[0], p[1], D), P(q[0], q[1], D), P(...T(q), D), P(...T(p), D), col, out); }
  for (const e of [-1, 1]) { face(g, P(4.5 * e, -0.6, D), P(X * e, -0.6, D), P(X * e, top, D), P(4.5 * e, top, D), col, out); face(g, P(X * e, -0.6, D), P(X * e, top, D), P(X * e, top, -4), P(X * e, -0.6, -4), col, [-f.hz * e, 0, f.hx * e]); }
  // the ring of the arch, stone by stone, the key with a face on it no two of which agree
  for (let i = 1; i < H.length; i++) { const p = H[i - 1], q = H[i], k = 1.17, K = (v) => [v[0] * k, v[1] > 3 ? 3.1 + (v[1] - 3.1) * k + 0.05 : v[1]], c = shade(col, 1.12 + (i & 1) * 0.12); face(g, P(...p, 0.85), P(...q, 0.85), P(...K(q), 0.85), P(...K(p), 0.85), c, out); face(g, P(...K(p), 0.85), P(...K(q), 0.85), P(...K(q), 0.4), P(...K(p), 0.4), c, [-f.hz * p[0], p[1], f.hx * p[0]]); face(g, P(...p, 0.85), P(...q, 0.85), P(...q, -0.3), P(...p, -0.3), shade(c, 0.7), [f.hz * p[0], 3 - p[1], -f.hx * p[0]]); }
  const row = (u, h, d, c) => { face(g, P(-X - d, u, D + d), P(X + d, u, D + d), P(X + d, u + h, D + d), P(-X - d, u + h, D + d), c, out); face(g, P(-X - d, u + h, D + d), P(X + d, u + h, D + d), P(X + d, u + h, -1), P(-X - d, u + h, -1), c, [0, 1, 0]); face(g, P(-X - d, u, D + d), P(X + d, u, D + d), P(X + d, u, D), P(-X - d, u, D), shade(c, 0.7), [0, -1, 0]); }; row(top - 0.15, 0.55, 0.35, shade(col, 1.15)); row(top - 0.95, 0.25, 0.18, shade(col, 1.05));
  for (const e of [-1, 1]) for (const a of [6.3, 9.6]) { const p = P(a * e, 0, 0.9); g.place(p[0], f.y, p[2], Math.atan2(-f.hx, -f.hz)); g.box(-0.65, -0.8, -0.5, 0.65, top + 0.4, 0.5, shade(col, 0.95), 0.06).box(-0.8, top + 0.4, -0.65, 0.8, top + 0.75, 0.65, shade(col, 1.15)); if (a < 7) { g.box(-0.85, 2.5, -0.7, 0.85, 2.8, 0.7, shade(col, 1.15)); } g.at(null); }
  { const p = P(0, 7.75, 1.0), q = P(0, 7.75, 0); g.on(LAY.ashlar).set(0); g.ball(p[0], p[1], p[2], 0.62, 0.8, 0.62, shade(col, 1.2), 12, shade(col, 0.8), 0.16); for (const e of [-1, 1]) { const y = P(0.24 * e, 7.9, 1.52); g.set(1, 0.4).on(0).ball(y[0], y[1], y[2], 0.075, 0.06, 0.075, 0xffb45e, 6).set(0).on(LAY.ashlar); } void q; }
  for (const e of [-1, 1]) { S.solids.push(slab(L, s + (dir > 0 ? -2 : -0.5), s + (dir > 0 ? 0.5 : 2), e > 0 ? 4.6 : -X, e > 0 ? X : -4.6, -1, top)); const p = P(5.4 * e, 3.6, 1.2); g.set(1.0, 0.5).on(0); g.ball(p[0], p[1], p[2], 0.16, 0.24, 0.16, 0xffc070, 8); g.set(0, 0.5).on(LAY.metal); stick(g, P(5.4 * e, 4.1, 0.4), P(5.4 * e, 3.85, 1.2), 0.035, IRON); S.lamps.push({ x: p[0], y: p[1], z: p[2] }); } S.solids.push(slab(L, s + (dir > 0 ? -2 : -0.5), s + (dir > 0 ? 0.5 : 2), -X, X, 6.4, top)); g.set(0).on(0);
}
/** The hill over a tunnel, as the terrain would have drawn it: a geometry for the terrain's own material, and what to stand on it with. */
const LAT = [-11, -9.8, -8, -6, -4, -2, 0, 2, 4, 6, 8, 9.8, 11];
export function lid(L, s0, s1, w) {
  const a = w.a * L.ds, b = w.b * L.ds, u0 = Math.max(s0, a), u1 = Math.min(s1, b), n = Math.max(1, Math.round((u1 - u0) / 2)), m = LAT.length, N = (n + 1) * m, pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), col = new Float32Array(N * 3), spl = new Uint8Array(N * 4), spl2 = new Uint8Array(N * 2), ix = [];
  for (let j = 0; j <= n; j++) { const f = along(L, lerp(u0, u1, j / n), A); for (let i = 0; i < m; i++) { const k = j * m + i, x = f.x - f.hz * LAT[i], z = f.z + f.hx * LAT[i], e = 1.2, h = surface(x, z), hx = surface(x + e, z) - h, hz = surface(x, z + e) - h, l = Math.hypot(hx, e, hz), y = Math.max(h + (i === 0 || i === m - 1 ? -0.5 : 0.04), Math.abs(LAT[i]) < 7 ? f.y + 7.05 : -99), q = ground(x, z, h, e / l);
    pos.set([x, y, z], k * 3); nor.set([-hx / l, e / l, -hz / l], k * 3); for (let c = 0; c < 3; c++) col[k * 3 + c] = Math.pow(q.c[c], 2.1); const v = (t) => 255 * clamp(t, 0, 1); spl.set([v((1 - q.grass) * (1 - q.rock) * (1 - q.sand) + q.tree * 0.45), v(q.rock), v(q.sand), v(q.road)], k * 4); spl2.set([v(q.town), v(q.snow || 0)], k * 2); if (j && i) ix.push(k - m - 1, k - 1, k - m, k - m, k - 1, k); } }
  // which way the line runs decides which way up a triangle is; ask one
  { const [i, j, k] = ix, p = (q, c) => pos[q * 3 + c], ny = (p(j, 2) - p(i, 2)) * (p(k, 0) - p(i, 0)) - (p(j, 0) - p(i, 0)) * (p(k, 2) - p(i, 2)); if (ny < 0) for (let q = 0; q < ix.length; q += 3) { const t = ix[q]; ix[q] = ix[q + 1]; ix[q + 1] = t; } }
  const g = new THREE.BufferGeometry(), at = (name, arr, size, norm) => g.setAttribute(name, new THREE.BufferAttribute(arr, size, norm)); at("position", pos, 3); at("normal", nor, 3); at("color", col, 3); at("aux", new Uint8Array(N * 3), 3); at("splat", spl, 4, true); at("splat2", spl2, 2, true); g.setIndex(ix); g.computeBoundingSphere();
  // brushes: two wedges to a four-metre square
  const solids = [], P = (j, i) => { const k = (j * m + i) * 3; return [pos[k], pos[k + 1] - 0.04, pos[k + 2]]; }, wedge = (p, q, r) => solids.push(makeBrush([p, q, r, [p[0], p[1] - 1.6, p[2]], [q[0], q[1] - 1.6, q[2]], [r[0], r[1] - 1.6, r[2]]], [[0, 1, 2], [3, 4, 5], [0, 1, 4, 3], [1, 2, 5, 4], [2, 0, 3, 5]], { kind: "ground" }));
  const make = () => { if (!solids.length) for (let j = 0; j < n; j += 2) for (let i = 1; i < m - 2; i += 2) { const j2 = Math.min(n, j + 2), i2 = Math.min(m - 2, i + 2), p = P(j, i), q = P(j, i2), r = P(j2, i2), t = P(j2, i); wedge(p, q, t); wedge(q, r, t); } return solids; };
  return { geo: g, make };
}

/* ---------------------------------------------------------------
   Beside it: posts, stones, signals, tanks and gates
   --------------------------------------------------------------- */
/** A post with a crystal on it, every forty-eight metres: what makes the speed of a train something you can see. */
function posts(S, L, s0, s1, near) {
  const g = S.g; for (let s = Math.ceil(s0 / 48) * 48; s < s1; s += 48) { const f = along(L, s, {}), k = Math.round(s / 48), old = L === spur; if (f.kind || near < 1 && k % 2 || stations.some((q) => q.line === L && Math.abs(q.s - s) < 60) || old && s < spur.split * spur.ds + 10) continue; const e = k % 9 < 5 ? 1 : -1, lat = (L === loop ? 6.1 : 3.6) * e, p = spot(L, s, lat, 0), y = height(p[0], p[2]), lean = old ? 0.2 * Math.sin(k * 7) : 0, T = [p[0] + lean * 5, f.y + 4.7, p[2] + lean * 3];
    g.on(LAY.bark).tube([{ p: [p[0], y - 0.4, p[2]], r: 0.15, c: TAR }, { p: [(p[0] + T[0]) / 2 + 0.04, (y + T[1]) / 2, (p[2] + T[2]) / 2], r: 0.12, c: OAK }, { p: T, r: 0.09, c: OAK }], 7); g.on(LAY.metal).set(0, 0.6); stick(g, T, [T[0] + f.hz * e * 1.1, T[1] + 0.15, T[2] - f.hx * e * 1.1], 0.05, BRASS); const c = [T[0] + f.hz * e * 1.1, T[1] - 0.45, T[2] - f.hx * e * 1.1]; if (old) { g.set(0).on(0); continue; }
    g.set(1.0, 0.8).on(0).loft([{ x: c[0], y: c[1] - 0.32, z: c[2], rx: 0.01, rz: 0.01, c: CRYS }, { x: c[0], y: c[1], z: c[2], rx: 0.13, rz: 0.13, c: CRYS }, { x: c[0], y: c[1] + 0.45, z: c[2], rx: 0.02, rz: 0.02, c: 0xe8ffff }], 6); g.set(0); S.lamps.push({ x: c[0], y: c[1], z: c[2] }); }
  // a stone every five hundred metres, with the number of them on it in dots, since not everybody can read
  for (let s = Math.ceil(s0 / 500) * 500; s < s1; s += 500) { const f = along(L, s, {}); if (f.kind) continue; const p = spot(L, s, (L === loop ? -5.8 : -3.4), 0), y = height(p[0], p[2]); g.place(p[0], y, p[2], Math.atan2(-f.hx, -f.hz) + 0.06).on(LAY.ashlar).loft([{ x: 0, y: -0.3, z: 0, rx: 0.3, rz: 0.17, c: 0xb8b0a2, q: 0.8 }, { x: 0, y: 0.7, z: 0, rx: 0.27, rz: 0.15, c: 0xc8c0b0, q: 0.8 }, { x: 0, y: 0.92, z: 0, rx: 0.16, rz: 0.1, c: 0xd4ccbc, q: 0.6 }], 12); g.on(0); const n = Math.round(s / 500) % 10; for (let i = 0; i < n; i++) g.ball(-0.12 + (i % 3) * 0.12, 0.66 - Math.floor(i / 3) * 0.13, 0.16, 0.03, 0.03, 0.02, 0x3a3432, 6); g.at(null); }
}
/** A tank on legs with a leather trunk, a little way out of every station. */
function tank(S, L, s, lat) {
  const g = S.g, f = along(L, s, {}), p = spot(L, s, lat, 0), y = Math.max(height(p[0], p[2]), 0.2); if (y > f.y + 2 || y < f.y - 5) return; g.place(p[0], y, p[2], Math.atan2(-f.hx, -f.hz)); const H = f.y - y + 4.6, W = 0x7a5a3e;
  g.on(LAY.planks); for (const [x, z] of [[-1.3, -1.3], [1.3, -1.3], [1.3, 1.3], [-1.3, 1.3]]) g.tube([{ p: [x * 1.25, -0.5, z * 1.25], r: 0.17, c: TAR }, { p: [x, H, z], r: 0.14, c: OAK }], 6); for (const h of [0.35, 0.75]) for (const [a, b] of [[[-1.3, -1.3], [1.3, -1.3]], [[1.3, -1.3], [1.3, 1.3]], [[1.3, 1.3], [-1.3, 1.3]], [[-1.3, 1.3], [-1.3, -1.3]]]) stick(g, [a[0] * 1.15, H * (h - 0.3), a[1] * 1.15], [b[0], H * (h + 0.22), b[1]], 0.07, OAK);
  g.box(-2.0, H, -2.0, 2.0, H + 0.2, 2.0, OAK); const R = [[0.2, 1.95], [0.9, 2.08], [1.6, 2.1], [2.5, 1.96], [2.6, 2.2], [2.72, 2.2]]; g.loft(R.map(([u, r]) => ({ x: 0, y: H + u, z: 0, rx: r, rz: r, c: W })), 20, { open: true }); g.on(LAY.slate).loft([{ x: 0, y: H + 2.6, z: 0, rx: 2.4, rz: 2.4, c: 0x5b6470 }, { x: 0, y: H + 3.2, z: 0, rx: 1.3, rz: 1.3, c: 0x5b6470 }, { x: 0, y: H + 4.2, z: 0, rx: 0.06, rz: 0.06, c: 0x5b6470 }], 20); g.on(LAY.metal).set(0, 0.7); for (const u of [0.45, 1.3, 2.2]) g.loft([{ x: 0, y: H + u, z: 0, rx: 2.14, rz: 2.14, c: BRASS }, { x: 0, y: H + u + 0.1, z: 0, rx: 2.14, rz: 2.14, c: BRASS }], 20, { open: true });
  g.set(0).on(LAY.leather); const e = lat > 0 ? -1 : 1; g.tube([{ p: [1.8 * e, H + 0.5, 0], r: 0.16, c: 0x5a3f2c }, { p: [2.7 * e, H + 0.5, 0], r: 0.17, c: 0x5a3f2c }, { p: [3.0 * e, H - 0.1, 0], r: 0.16, c: 0x5a3f2c }, { p: [3.02 * e, H - 1.3, 0.05], r: 0.2, c: 0x4a3222 }], 10); g.at(null).on(0);
  S.solids.push(makeBrush([[-1.6, -1.6], [1.6, -1.6], [1.6, 1.6], [-1.6, 1.6]].flatMap(([x, z]) => [[p[0] + x, y - 0.5, p[2] + z], [p[0] + x, y + H + 2.7, p[2] + z]]), [[0, 2, 4, 6], [1, 3, 5, 7], [0, 1, 3, 2], [2, 3, 5, 4], [4, 5, 7, 6], [6, 7, 1, 0]], { kind: "wood" }));
}
/** An arm on a post. It is up when the way is clear, and it is always up. */
function signal(S, L, s, lat) { const g = S.g, f = along(L, s, {}); if (f.kind) return; const p = spot(L, s, lat, 0), y = height(p[0], p[2]); g.place(p[0], y, p[2], Math.atan2(-f.hx, -f.hz)); const h = f.y - y + 5.6; g.on(LAY.metal).set(0, 0.4).tube([{ p: [0, -0.4, 0], r: 0.16, c: 0x2f3036 }, { p: [0, h * 0.4, 0], r: 0.11, c: 0xe8e2d4 }, { p: [0, h, 0], r: 0.08, c: 0xe8e2d4 }, { p: [0, h + 0.5, 0], r: 0.015, c: BRASS }], 8).ball(0, h + 0.12, 0, 0.14, 0.14, 0.14, BRASS, 8); g.tube([{ p: [0, h - 0.6, 0.12], r: 0.05, c: BRASS }, { p: [0.75, h - 0.15, 0.12], r: 0.11, c: 0xa8352c, f: 0.6 }, { p: [1.45, h + 0.27, 0.12], r: 0.15, c: 0xb84034, f: 0.6 }], 8); for (const [u, c] of [[-1.0, 0x7dffb0], [-1.35, 0x3a1512]]) g.set(u > -1.2 ? 1 : 0, 0.8).on(0).ball(0, h + u, 0.16, 0.13, 0.13, 0.08, c, 10); g.at(null).set(0).on(0); }

/* ---------------------------------------------------------------
   A stretch
   --------------------------------------------------------------- */
export const stretches = (L) => Math.ceil((L.closed ? L.n : L.n - 1) / SEG);
export const lapOf = (w, i0, i1, n) => { const o = []; for (const k of [0, n, -n]) { const a = Math.max(w.a + k, i0), b = Math.min(w.b + k, i1); if (b > a) o.push([a, b, k]); } return o; };
/** { g, solids, lamps, tunnels }: stretch q of a line. near: 0 the shape of it, 1 every sleeper. */
export function stretch(L, q, near) {
  const S = { g: new Geo(), solids: [], lamps: [], tunnels: [], bars: [] }, ds = L.ds, i0 = q * SEG, i1 = Math.min(i0 + SEG, L.closed ? L.n : L.n - 1), s0 = i0 * ds, s1 = i1 * ds, from = L === spur ? spur.split * ds : -1; if (s1 <= from) return S;
  const here = works.filter((w) => w.line === L), at = (s) => along(L, s, A).kind;
  for (const [u, v] of parts(L, Math.max(s0, from), s1)) for (let s = u; s < v - 0.05; s += ds) { const e = Math.min(v, s + ds); let t = s; while (near && t < e - 0.05) { track(S.g, L, t, e, true, at(t + 0.1) === 1); t = e; } }
  if (!near) { for (const [u, v] of parts(L, Math.max(s0, from), s1)) if (v - u > 0.5) track(S.g, L, u, v, false, false); }
  for (const w of here) for (const [a, b, k] of lapOf(w, i0, i1, L.closed ? L.n : 1e6)) { const m = k ? Object.assign({}, w, { a: w.a + k, b: w.b + k }) : w; if (w.kind === 1) bridge(S, L, m, a * ds, b * ds, near); else { if (near) tunnel(S, L, m, a * ds, b * ds); else { if (a === m.a) portal(S, L, m.a * ds, -1, realmAt(L.x[w.a % L.n], L.z[w.a % L.n])); if (b === m.b) portal(S, L, m.b * ds, 1, realmAt(L.x[w.a % L.n], L.z[w.a % L.n])); } S.tunnels.push([a * ds, b * ds, m]); } }
  posts(S, L, s0, s1, near);
  if (L === loop) for (const st of stations) for (const [d, lat] of [[130, 7.6], [-130, -7.6]]) { const s = st.s + d; if (s >= s0 && s < s1 && !at(s)) tank(S, L, s, lat * 1.15); for (const e of [230 * Math.sign(d)]) if (st.s + e >= s0 && st.s + e < s1) signal(S, L, st.s + e, 6.4 * Math.sign(d)); }
  for (const c of crossings) if (c.line === L && c.i >= i0 && c.i < i1 && (L === loop || c.i > spur.split)) cross(S, c, near);
  return S;
}
/** Where a road goes over: boards between the rails, a hut nobody is in, and two gates that rail.js swings. */
function cross(S, c, near) {
  const L = c.line, g = S.g, s = c.i * L.ds; let r = null, bd = 1e9; for (const w of roadLines) for (let i = 1; i < w.pts.length; i++) { const p = w.pts[i], d = Math.hypot(p[0] - c.x, p[1] - c.z); if (d < bd) { bd = d; r = [p[0] - w.pts[i - 1][0], p[1] - w.pts[i - 1][1]]; } }
  const f = along(L, s, {}), l = Math.hypot(...r), rx = r[0] / l, rz = r[1] / l, sin = Math.abs(rx * f.hz - rz * f.hx), hw = Math.min(9, 2.6 / Math.max(0.3, sin)), T = L === loop ? 4.9 : 2.4; if (near) { g.on(LAY.planks); for (let k = 0; k * 0.34 < T * 2; k++) { const a = -T + k * 0.34; if (tracksOf(L).some((t) => Math.abs(Math.abs(a + 0.15 - t) - GAUGE / 2) < 0.2)) continue; bar(g, L, s - hw, s + hw, a, a + 0.3, -0.24, -0.02, shade(OAK, 0.85 + (k * 37 % 10) * 0.04)); } }
  for (const e of [-1, 1]) { const u = (T + 1.5) / Math.max(0.45, sin), side = Math.sign((rx * -f.hz + rz * f.hx) || 1) * e, x = f.x + rx * u * side * Math.sign(1), z = f.z + rz * u * side, ox = -rz * 3.4 * e, oz = rx * 3.4 * e; S.bars.push({ x: x + ox, z: z + oz, y: Math.max(height(x + ox, z + oz), f.y - 1), a: Math.atan2(-(-ox), -(-oz)), line: L, s }); }
}
void hash2; void noise; void smooth; void placeById; void lines; void STEP;
export { IRON, WORN, OAK, TAR, BRASS, CRYS, slab, bar, draw, stoneOf, woodOf };
