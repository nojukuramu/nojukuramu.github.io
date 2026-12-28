/* map.js — the continent on one sheet, drawn from the land itself (geo.js) or from assets/map.webp if it has been baked.
 * Worked out in strips, coarse first, so the map opens at once and sharpens while you look at it. */
import { surface, ground, places, placeById, sites, roadLines, HALF } from "../world/geo.js"; import { hero, me } from "../hero.js"; import { S } from "../state.js"; import { marks } from "../quests.js"; import { REALMS } from "../world/places.js"; import { clamp } from "../util.js"; import { CLASSES, classOf, isClear } from "../nests.js"; import { FAC, KINDS } from "../facilities.js"; import { PLANS } from "../world/plans.js"; import { seal } from "./seal.js";
export const EXTENT = HALF; const N = 640; let base = null, passes = null, baked = false, fine = null;
export function ensure() { if (base) return; base = document.createElement("canvas"); base.width = base.height = N; const x = base.getContext("2d"); x.fillStyle = "#37506a"; x.fillRect(0, 0, N, N); const im = new Image(); im.onload = () => { baked = true; fine = im; passes = null; x.drawImage(im, 0, 0, N, N); }; im.onerror = () => {}; im.src = "assets/map.webp"; passes = { s: 16, y: 0 }; }
/** Draw a little more of the land: at most `ms` of work. */
export function work(ms) {
  if (!passes || baked) return false; const x = base.getContext("2d"), end = performance.now() + ms, W = (i) => (i / N * 2 - 1) * EXTENT, k = EXTENT * 2 / N;
  while (performance.now() < end) { const s = passes.s, y = passes.y; for (let i = 0; i < N; i += s) { const wx = W(i + s / 2), wz = W(y + s / 2), q = surface(wx, wz); let c; if (q < 0) { const d = clamp(-q / 20, 0, 1); c = [98 - d * 42, 134 - d * 52, 146 - d * 38]; } else { const e = k * 1.2, dx = surface(wx + e, wz) - q, dz = surface(wx, wz + e) - q, g = ground(wx, wz, q, 1 / Math.hypot(dx / e, 1, dz / e)), l = clamp(1 - (dx + dz) / e * 0.75, 0.45, 1.4); c = g.c.map((v, j) => (v * (1 - g.tree * [0.4, 0.22, 0.42][j]) * 0.72 + [0.92, 0.86, 0.7][j] * 0.28) * l * 255); } x.fillStyle = `rgb(${c.map((v) => v | 0)})`; x.fillRect(i, y, s, s); } passes.y += s; if (passes.y >= N) { passes.y = 0; passes.s /= 4; if (passes.s < 1) { passes = null; break; } } }
  return true;
}
const KIND = { wonder: "#b98a35", wild: "#6a4a8a", main: "#a5382b", guild: "#2f6a4a", favour: "#8a5a14", grave: "#2a2019" };
/* ---------------- what a town has ---------------- */
/** A place you have been to, or whose stone you have touched: its plan and its doors are on your map, and nobody else's are. */
const known = (p) => PLANS[p.id] && (hero.seen[p.id] || hero.stones[p.id]);
const door = (p, [k, x, z]) => ({ name: FAC[k].name, line: FAC[k].does, fac: k, x, z, place: p });
export const doors = (p) => (known(p) ? PLANS[p.id].f.map((f) => door(p, f)) : []);
/** Every one of a kind that you know of, nearest first. */
export const nearest = (k) => places.flatMap(doors).filter((f) => f.fac === k).map((f) => Object.assign(f, { d: me ? Math.hypot(f.x - me.x, f.z - me.z) : 0 })).sort((a, b) => a.d - b.d);
const drawn = {}; /** The streets of a town: its roofs, in metres about its middle. */
function plan(p) { if (drawn[p.id]) return drawn[p.id]; const q = new Path2D(), b = PLANS[p.id].b; for (let i = 0; i < b.length; i += 5) { const a = b[i + 4] * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), w = b[i + 2] / 2, d = b[i + 3] / 2; [[-w, -d], [w, -d], [w, d], [-w, d]].forEach(([u, v], j) => { const X = b[i] + u * c + v * s, Z = b[i + 1] - u * s + v * c; if (j) q.lineTo(X, Z); else q.moveTo(X, Z); }); q.closePath(); } return (drawn[p.id] = q); }
// A regional road goes to the town centre. On a street plan it ends at
// the shore, where the built bridges take over.
const approaches = new Map();
function roadPoints(road, detail) {
  if (!detail) return road.pts;
  const ends = [road.a, road.b].map(id => PLANS[id]?.spans && known(placeById[id]));
  if (!ends[0] && !ends[1]) return road.pts;
  const key = road.a + "/" + road.b + "/" + ends.join();
  if (approaches.has(key)) return approaches.get(key);
  let pts = road.pts.slice();
  for (const [i, id] of [road.a, road.b].entries()) {
    if (!ends[i]) continue;
    if (i) pts.reverse();
    const { pads, spans } = PLANS[id];
    let best = Infinity, entry;
    for (const [x, z] of spans) {
      if (pads.some(([u, v, r]) => Math.hypot(x - u, z - v) <= r)) continue;
      pts.forEach(([u, v], j) => {
        const d = Math.hypot(x - u, z - v);
        if (d < best) { best = d; entry = { x, z, j }; }
      });
    }
    if (entry) pts.splice(0, entry.j + 1, [entry.x, entry.z]);
    if (i) pts.reverse();
  }
  approaches.set(key, pts);
  return pts;
}
const roofs = (x, p, fill, line, lw) => {
  x.save(); x.lineJoin = "round";
  const { pads, spans } = PLANS[p.id];
  if (pads) {
    x.fillStyle = "#e4d5b7"; x.strokeStyle = "#87765d"; x.lineWidth = lw;
    for (const [u, v, radius] of pads) {
      x.beginPath(); x.arc(u, v, radius, 0, Math.PI * 2); x.fill(); x.stroke();
    }
    for (const [u, v, a, b, half] of spans) {
      x.beginPath(); x.moveTo(u, v); x.lineTo(a, b);
      x.strokeStyle = "#73573c"; x.lineWidth = 2 * half + lw; x.stroke();
      x.strokeStyle = "#ead4a9"; x.lineWidth = 2 * half; x.stroke();
    }
  }
  x.translate(p.x, p.z); x.fillStyle = fill; x.strokeStyle = line; x.lineWidth = lw;
  x.fill(plan(p)); x.stroke(plan(p)); x.restore();
};
/** Badges are nudged off each other until each can be read and pressed. */
function part(l, gap) { for (let n = 0; n < 14; n++) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const a = l[i], b = l[j], dx = b.x - a.x || 0.01, dy = b.y - a.y, d = Math.hypot(dx, dy); if (d >= gap) continue; const k = (gap - d) / 2 / d; a.x -= dx * k; a.y = Math.min(a.py - gap * 0.65, a.y - dy * k); b.x += dx * k; b.y = Math.min(b.py - gap * 0.65, b.y + dy * k); } return l; }
/** From here in, a town is its streets and its doors; further out it is a name with a row of small badges under it. */
export const STREET = 0.8;
/** view: { x, z (middle, metres), s (pixels a metre) }. Returns the pins drawn, for picking. */
export function draw(c, view, o) {
  const dpr = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight;
  if (!w || !h) return [];
  const width = Math.round(w * dpr), height = Math.round(h * dpr);
  if (c.width !== width || c.height !== height) { c.width = width; c.height = height; }
  const x = c.getContext("2d"); x.setTransform(width / w, 0, 0, height / h, 0, 0); x.fillStyle = "#38526b"; x.fillRect(0, 0, w, h); const X = (v) => w / 2 + (v - view.x) * view.s, Z = (v) => h / 2 + (v - view.z) * view.s, pins = []; x.imageSmoothingQuality = "high"; const sz = EXTENT * 2 * view.s; x.drawImage(fine || base, X(-EXTENT), Z(-EXTENT), sz, sz);
  x.lineCap = "round"; x.strokeStyle = "#5a452b"; x.globalAlpha = 0.75; x.lineWidth = clamp(view.s * 9, 1, 4); x.setLineDash([6, 5]); for (const r of roadLines) { x.beginPath(); roadPoints(r, view.s > 0.28).forEach((p, i) => (i ? x.lineTo(X(p[0]), Z(p[1])) : x.moveTo(X(p[0]), Z(p[1])))); x.stroke(); } x.setLineDash([]); x.globalAlpha = 1;
  if (view.s > 0.28) for (const p of places) if (known(p) && Math.abs(X(p.x) - w / 2) < w / 2 + p.r * view.s && Math.abs(Z(p.z) - h / 2) < h / 2 + p.r * view.s) { x.save(); x.globalAlpha = clamp((view.s - 0.28) * 4, 0, 1); x.translate(X(0), Z(0)); x.scale(view.s, view.s); roofs(x, p, "#cda97a", "#5a4028", 1.6 / view.s); x.restore(); }
  const only = o && o.fac, close = view.s >= STREET, text = (t, px, py, f, col) => { x.font = f; x.textAlign = "center"; x.lineWidth = 3.5; x.strokeStyle = "#f3e9d0d0"; x.strokeText(t, px, py); x.fillStyle = col || "#2a2019"; x.fillText(t, px, py); };
  if (view.s < 0.13) for (const k in REALMS) text(REALMS[k].name, X(REALMS[k].x), Z(REALMS[k].z) - 26, "600 22px 'Grenze Gotisch'", "#6b2a1f");
  const dot = (px, py, r, col, sq) => { x.fillStyle = col; x.strokeStyle = "#f7efd9"; x.lineWidth = 1.6; x.beginPath(); if (sq) { x.moveTo(px, py - r); x.lineTo(px + r, py); x.lineTo(px, py + r); x.lineTo(px - r, py); x.closePath(); } else x.arc(px, py, r, 0, 7); x.fill(); x.stroke(); };
  for (const p of places) { const seen = hero.seen[p.id], big = p.t === "city" || p.t === "academy" || p.t === "shrine" || p.t === "scar"; if (!seen && !big && !hero.stones[p.id]) continue; const px = X(p.x), py = Z(p.z); const far = known(p) ? p.r * view.s : 40; if (px < -40 - far || py < -40 - far || px > w + 40 + far || py > h + 40 + far) continue;
    if (close && known(p)) { text(p.name, px, Math.max(py - p.r * view.s * 0.94 - 8, Math.min(74, py)), `700 ${p.t === "city" ? 19 : 16}px 'Alegreya Sans'`); continue; }
    if (view.s > 0.075 && known(p) && !only) { const l = KINDS.filter((k) => PLANS[p.id].f.some((f) => f[0] === k)), g = clamp(9 + view.s * 14, 12, 18); l.forEach((k, i) => seal(x, k, px + (i - (l.length - 1) / 2) * g, py + 20 + g * 0.75, g * 0.5)); }
    dot(px, py, p.t === "city" ? 6 : p.t === "town" || p.t === "academy" ? 5 : 3.8, hero.stones[p.id] ? "#2f77b8" : p.t === "shrine" ? "#b98a35" : p.t === "academy" ? "#5a4a9a" : seen ? "#2a2019" : "#8d7c62", p.t === "shrine"); if (big || view.s > 0.075) text(p.name, px, py + 18, `700 ${p.t === "city" ? 15 : 13}px 'Alegreya Sans'`); pins.push({ x: px, y: py, p }); }
  if (view.s > 0.11) for (const p of sites) { if (!hero.seen[p.id] && !(p.t === "nest" && hero.guild.dens && (hero.guild.dens[p.id] || {}).f)) continue; const px = X(p.x), py = Z(p.z); if (px < 0 || py < 0 || px > w || py > h) continue; if (p.t === "nest") { const q = isClear(p); dot(px, py, 8, q ? "#7f8a72" : "#7a1f18", true); text(CLASSES[classOf(p)], px, py + 4, "700 11px 'Alegreya Sans'", "#2a1410"); if (view.s > 0.16) text(p.name, px, py + 21, "600 12px 'Alegreya Sans'", "#5a1f16"); pins.push({ x: px, y: py, p: { name: p.name, line: "Rank " + CLASSES[classOf(p)] + (q ? ". Quiet for now." : ". " + (p.line || "")), x: p.x, z: p.z } }); continue; } dot(px, py, 2.8, p.t === "vista" ? "#4f7fae" : "#7a6248"); if (view.s > 0.24) text(p.name, px, py + 14, "500 12px 'Alegreya Sans'", "#4a3a2a"); pins.push({ x: px, y: py, p }); }
  const targets = marks(), way = targets.find(m => m.kind === "way"), badges = [];
  const same = (a, b) => b && a.fac === b.fac && Math.hypot(a.x - b.x, a.z - b.z) < 1;
  const r = close ? clamp(9 + view.s * 3, 11, 16) : 11;
  const add = f => {
    const px = X(f.x), py = Z(f.z);
    if (px < -r || py < 0 || px > w + r || py > h + 3 * r) return;
    badges.push({ x: px, y: py - r * 1.55, px, py, p: f });
  };
  if (way && me) {
    x.strokeStyle = "#a5382b"; x.lineWidth = 2.5; x.setLineDash([5, 5]);
    x.beginPath(); x.moveTo(X(me.x), Z(me.z)); x.lineTo(X(way.x), Z(way.z)); x.stroke(); x.setLineDash([]);
  }
  if (only || close || way) for (const p of places) for (const f of doors(p))
    if ((only ? f.fac === only : close) || same(f, way)) add(f);
  for (const m of targets) if (m.fac && (m === way || !only || only === m.fac)) {
    if (badges.some(q => same(q.p, m))) continue;
    // Stations passed on the train can be known before their town is visited.
    if (!close && !only && m !== way && places.some(p => doors(p).some(f => same(f, m)))) continue;
    add({ ...m, line: FAC[m.fac].does });
  }
  // Separate the discs in screen space, keeping each pointer on the world coordinate.
  part(badges, r * 2.05).sort((a, b) => a.y - b.y);
  for (const q of badges) {
    const selected = same(q.p, o?.pick) || same(q.p, way);
    seal(x, q.p.fac, q.x, q.y, r, { tip: [q.px, q.py], ring: selected ? "#fff6df" : null });
    pins.push({ x: q.x, y: q.y, p: q.p });
  }
  if (view.s > 1.5) {
    const font = "700 13px 'Alegreya Sans'", occupied = badges.map(q => [q.x, q.y, r + 2, r + 2]);
    if (me) occupied.push([X(me.x), Z(me.z), 10, 12]);
    x.font = font;
    for (const q of badges) {
      const half = x.measureText(q.p.name).width / 2 + 3, side = half + r + 2;
      for (const [u, v] of [[q.px, q.py + 10], [q.x, q.y - r - 10], [q.x + side, q.y], [q.x - side, q.y], [q.x + side, q.y - r], [q.x - side, q.y - r], [q.x + side, q.y + r], [q.x - side, q.y + r]]) {
        if (u - half < 0 || u + half > w || v < 9 || v > h - 9) continue;
        if (occupied.some(([a, b, w, h]) => Math.abs(a - u) < half + w && Math.abs(b - v) < 9 + h)) continue;
        text(q.p.name, u, v + 4, font); occupied.push([u, v, half, 9]); break;
      }
    }
  }
  for (const m of targets) {
    if (m.fac) continue;
    const guild = m.kind === "guild" && badges.find(q => q.p.fac === "guild" && q.p.x === m.x && q.p.z === m.z);
    if (guild) {
      // A job ready to hand in shares the clerk's pin.
      x.strokeStyle = KIND.guild; x.lineWidth = 3; x.beginPath(); x.arc(guild.x, guild.y, r + 1, 0, 2 * Math.PI); x.stroke();
      guild.p.line = m.name;
      continue;
    }
    const px = X(m.x), py = Z(m.z); dot(px, py - 13, 6.5, KIND[m.kind] || "#a5382b"); x.fillStyle = KIND[m.kind] || "#a5382b"; x.beginPath(); x.moveTo(px - 4, py - 9); x.lineTo(px + 4, py - 9); x.lineTo(px, py); x.fill(); pins.push({ x: px, y: py - 10, p: { name: m.name, line: "", x: m.x, z: m.z, mark: 1 } }); }
  for (const f of S.friends.values()) if (f && f.x != null) { dot(X(f.x), Z(f.z), 5, "#3f9a5a"); text(f.name || "Friend", X(f.x), Z(f.z) - 9, "700 13px 'Alegreya Sans'", "#2f6a3a"); }
  if (me) { x.save(); x.translate(X(me.x), Z(me.z)); x.rotate(-S.view.yaw); x.fillStyle = "#c8402c"; x.strokeStyle = "#fff6df"; x.lineWidth = 2; x.beginPath(); x.moveTo(0, -11); x.lineTo(7, 8); x.lineTo(0, 4); x.lineTo(-7, 8); x.closePath(); x.fill(); x.stroke(); x.restore(); } return pins;
}
/** The little round one: the land about you, turned so that up is the way you are looking. */
/* In a town it draws in until the streets can be told apart; on the road it is the country again. */
let R = 460, lastR = 0; export function disc(c, yaw) {
  ensure(); if (!me) return; const home = places.find((p) => known(p) && Math.hypot(p.x - me.x, p.z - me.z) < p.r * 1.12), now = performance.now(), want = home ? 135 : 460; R += (want - R) * (now - lastR > 900 ? 1 : 0.07); lastR = now; const badge = (k2, px, pz, q) => { x.save(); x.translate(px, pz); x.rotate(-yaw); x.scale(1 / k, 1 / k); seal(x, k2, 0, 0, q); x.restore(); }; const x = c.getContext("2d"), w = c.width, h2 = w / 2, k = h2 / R; x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = "#38526b"; x.fillRect(0, 0, w, w); x.save(); x.beginPath(); x.arc(h2, h2, h2, 0, 7); x.clip(); x.translate(h2, h2); x.rotate(yaw); x.scale(k, k); x.translate(-me.x, -me.z);
  x.imageSmoothingQuality = "high"; const src = fine || base, m = src.width / (EXTENT * 2), r0 = R * 1.02; x.drawImage(src, (me.x + EXTENT - r0) * m, (me.z + EXTENT - r0) * m, r0 * 2 * m, r0 * 2 * m, me.x - r0, me.z - r0, r0 * 2, r0 * 2);
  x.lineCap = "round"; x.lineJoin = "round"; for (const [st, lw] of [["#4a3520b0", 15], ["#e2cb98", 9]]) { x.strokeStyle = st; x.lineWidth = lw; for (const r of roadLines) { let on = false; x.beginPath(); for (const p of roadPoints(r, true)) { const by = Math.abs(p[0] - me.x) < R * 1.7 && Math.abs(p[1] - me.z) < R * 1.7; if (by) on ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]); on = by; } x.stroke(); } }
  const dot = (px, pz, r, col) => { x.beginPath(); x.arc(px, pz, r / k, 0, 7); x.fillStyle = col; x.fill(); x.lineWidth = 2 / k; x.strokeStyle = "#1b1713"; x.stroke(); }, near = (p) => Math.hypot(p.x - me.x, p.z - me.z) < R;
  for (const p of places) if (Math.hypot(p.x - me.x, p.z - me.z) < R + p.r) { x.fillStyle = "#f0cf8630"; x.beginPath(); x.arc(p.x, p.z, p.r, 0, 7); x.fill(); if (known(p)) roofs(x, p, "#d9b98a", "#3a2a1c", 2 / k); if (R > 260) dot(p.x, p.z, 7, hero.stones[p.id] ? "#5fb0f0" : "#f0e2bc"); } for (const p of places) if (known(p)) for (const [k2, fx, fz] of PLANS[p.id].f) if ((R < 260 || k2 === "station") && Math.hypot(fx - me.x, fz - me.z) < R) badge(k2, fx, fz, 15); for (const p of sites) if (hero.seen[p.id] && near(p)) dot(p.x, p.z, p.t === "nest" ? 6 : 4, p.t === "nest" ? (isClear(p) ? "#8a9a7a" : "#a8281c") : "#c9b58c"); for (const b of S.foes) if (!b.dead && !b.asleep && near(b)) dot(b.x, b.z, 4, "#e0523c"); for (const f of S.friends.values()) if (f && f.x != null && near(f)) dot(f.x, f.z, 6, "#5fd07a");
  for (const q of marks()) { let dx = q.x - me.x, dz = q.z - me.z; const d = Math.hypot(dx, dz), l = R * 0.86; if (d > l) { dx *= l / d; dz *= l / d; } if (q.fac) { badge(q.fac, me.x + dx, me.z + dz, q.kind === "way" ? 20 : 15); continue; } dot(me.x + dx, me.z + dz, 8, { main: "#ffd257", guild: "#6fd09a", favour: "#f0a050", grave: "#d8c8ff", wonder: "#ffe9a0", wild: "#c89af0" }[q.kind] || "#ffd257"); }
  x.restore(); x.save(); x.translate(h2, h2); x.fillStyle = "#fff6df"; x.strokeStyle = "#1b1713"; x.lineWidth = 3; x.beginPath(); x.moveTo(0, -15); x.lineTo(10, 11); x.lineTo(0, 5); x.lineTo(-10, 11); x.closePath(); x.stroke(); x.fill(); x.restore();
}
