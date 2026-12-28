/* towns.js — puts places up as you come near and takes them down behind you, a few pieces a frame.
 *
 * A place arrives in parts (build.js, Site.parts), each its own mesh with its own bounds, so the half of a city behind you
 * is not drawn, and a part too far for the shadow map is not drawn twice. The walls you bump into go up at once; the walls
 * you see are built and sent to the card over the next moments, and none of them is shown until all of them are there (cull.js,
 * group): then the sketch that stood in for them goes, in the same picture. A place you leave is put on a shelf, whole, and the last few
 * are taken down from it again without a stone being laid; a place that is about to be shown can be built onto the shelf (fetch).
 *
 * From far off a city is its towers: a cheap sketch of every place stands all the time, and hides when the real one
 * has gone up. */
import * as THREE from "three";
import { Geo, mixc, shade } from "../mesh.js";
import { paint, airUniforms, NOISE_GLSL, AIR } from "../paint.js";
import { scene, viewFar, Q, send, PHONE } from "../gfx.js"; import { topIn } from "../cull.js";
import { places, everywhere, bridges } from "./geo.js";
import { REALMS } from "./places.js";
import { raising, buildBridge, sails } from "./build.js";
import { height, chunkAt } from "./terrain.js";
import { leafShadow } from "./flora.js";
import { padsOf, underside } from "./cities.js";
import * as shadeAO from "./shade.js";
import { S, emit, on, turn as myTurn } from "../state.js";
import { mulberry, hashStr } from "../util.js";
let leafy, mat, world; export const up = new Map(); const far = new Map(), spinning = [], sailGeo = {};
export function init(w) { world = w; mat = paint({ rim: 0.14, foot: true }); leafy = paint({ rim: 0.14, foot: true, leaf: true, double: true }); for (const p of places) if (["city", "town", "village", "tower", "shrine", "academy"].includes(p.t)) sketch(p); }
function sketch(p) { const g = new Geo(), R = REALMS[p.realm], pads = padsOf(p); if (pads) for (const q of pads) { const y = q.y - p.y; if (p.form === "sky") { underside(g, q, q.x - p.x, y, q.z - p.z, true); g.cyl(q.x - p.x, y - 0.4, q.z - p.z, q.r, y, q.r, 0x8a8078, 11, { top: 0x7fae5c }); } else g.cyl(q.x - p.x, y - q.r * 0.25, q.z - p.z, q.r * 0.25, y, q.r, 0x9c948a, 9, { top: 0xb0a595 }); }
  const at = (x, z) => { if (!pads) return height(p.x + x, p.z + z) - p.y; for (const q of pads) if (Math.hypot(q.x - p.x - x, q.z - p.z - z) < q.r) return q.y - p.y; return -999; }; const rnd = mulberry(hashStr(p.id) + 1), n = { city: 60, town: 26, village: 10, tower: 0, shrine: 0, academy: 7 }[p.t], stone = mixc(R.wall, 0x9c948a, 0.5); for (let i = 0; i < n; i++) { const a = i * 2.4, r = Math.sqrt(i / n) * p.r * 0.75 + 10, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 4 + rnd() * 4, w = 3.5, b0 = at(x, z); if (b0 < -900) continue; g.place(x, b0, z, rnd() * 3).box(-w, -4, -3, w, h, 3, R.wall, 0, "t"); g.quad([-w, h, 3.4], [w, h, 3.4], [w, h + 3.4, 0], [-w, h + 3.4, 0], R.roof).quad([w, h, -3.4], [-w, h, -3.4], [-w, h + 3.4, 0], [w, h + 3.4, 0], R.roof); } g.at(null); const T = (x, z, r, h) => { g.cyl(x, -6, z, r, h, r, stone, 7); g.cyl(x, h, z, r * 1.3, h + r * 2.6, 0.05, R.roof, 7); }; if (p.t === "city" && !pads) { for (let i = 0; i < 18; i++) { const a = i / 18 * 6.283; T(Math.cos(a) * p.r * 0.9, Math.sin(a) * p.r * 0.9, 3, 11); } T(0, -60, 5, 26); T(9, -66, 3.5, 20); T(-9, -66, 3.5, 20); } if (p.t === "tower") T(0, 0, 4.6, 20); if (p.t === "academy") { T(0, 0, 9, 9); T(30, -30, 3.4, 18); T(-34, -20, 2.6, 13); } if (p.t === "shrine") { g.set(0.6); g.box(-0.5, 2, -0.2, 0.5, 8, 0.2, 0xffffff); g.set(0); } const m = new THREE.Mesh(g.build(), mat); m.position.set(p.x, p.y, p.z); m.updateMatrix(); m.matrixAutoUpdate = false; scene.add(m); far.set(p.id, m); }
const todo = []; let shut = 0;
function piece(t, q) { const geo = q.geo; const ivy = !!geo.attributes.luv, m = new THREE.Mesh(geo, ivy ? leafy : mat), c = m.geometry.boundingSphere; if (ivy) m.customDepthMaterial = leafShadow(); m.receiveShadow = true; m.matrixAutoUpdate = false; m.still = true; /* drawn with its neighbours, many to a call (tools/three/arena.js) */ m.userData = { x: c.center.x, z: c.center.z, r: c.radius }; m.userData.group = t; m.userData.top = topIn(geo); m.castShadow = near2(m); if (t.up) scene.add(m); t.meshes.push(m); t.unsent++; send(m, () => { t.unsent--; }); }
/** Is this part close enough to throw a shadow that anybody could see? */
const near2 = (m) => Math.hypot(m.userData.x - S.cam.x, m.userData.z - S.cam.z) < m.userData.r + (Q.shadow > 3000 ? 95 : Q.shadow > 1024 ? 70 : 48);
function raise(p, S0, soon) {
  const parts = (S0.parts && S0.parts.length ? S0.parts : [{ g: S0.g }]).filter((q) => q.g && !q.g.empty); const t = { p, up: false, shown: false, gone: false, unsent: 0, meshes: [], left: parts.length, solids: S0.solids, spots: S0.spots, lamps: S0.lamps, things: S0.things, fires: S0.fires, walks: S0.walks || [], smokes: S0.smokes || [], extra: [] };
  if (parts.length > 1 && parts[0].x != null) parts.sort((a, b) => Math.hypot(b.x - S.cam.x, b.z - S.cam.z) - Math.hypot(a.x - S.cam.x, a.z - S.cam.z)); t.parts = parts; t.relief = shadeAO.relief(S0.solids); if (soon) todo.push(t); else todo.unshift(t);
  for (const s of S0.sails || []) { const g = sailGeo[p.realm] || (sailGeo[p.realm] = sails(REALMS[p.realm])), q = new THREE.Mesh(g, mat); q.position.set(s.x, s.y, s.z); q.rotation.y = s.a; q.castShadow = true; q.userData.group = t; q.userData.spins = true; t.extra.push(q); }
  for (const f of S0.falls || []) { const q = new THREE.Mesh(fallGeo(f), fallMat()); q.renderOrder = 7; q.userData.group = t; t.extra.push(q); }
  if (soon) { t.soon = true; shelf.set(p.id, t); clearShelf(); } else stand(t); return t;
}
/* Off the shelf and onto the ground, and back. */
const shelf = new Map(), ROOM = PHONE ? 3 : 6;
function stand(t) { const id = t.p.id || t.p; shelf.delete(id); t.up = true; t.soon = false; for (const m of t.meshes) { m.userData.group = t; scene.add(m); } for (const q of t.extra) { scene.add(q); if (q.userData.spins) spinning.push(q); } for (const b of t.solids) world.add(b); for (const s of t.spots) delete s.done; up.set(id, t); emit("placeUp", t); reveal(t); }
function lower(t) {
  const id = t.p.id || t.p; t.up = t.shown = false; for (const m of t.meshes) scene.remove(m); for (const q of t.extra) { scene.remove(q); const i = spinning.indexOf(q); if (i >= 0) spinning.splice(i, 1); } for (const b of t.solids) world.remove(b); up.delete(id); const f = far.get(t.p.id); if (f) f.visible = true; emit("placeDown", t);
  if (t.parts.length || !t.p.id) scrap(t); else { shelf.set(id, t); clearShelf(); }
}
function scrap(t) { t.gone = true; for (const m of t.meshes) m.geometry.dispose(); for (const q of t.extra) if (!q.userData.spins) q.geometry.dispose(); shelf.delete(t.p.id); }
function clearShelf() { for (const t of [...shelf.values()].sort((a, b) => !!a.soon - !!b.soon)) { if (shelf.size <= ROOM) break; scrap(t); } } // what is wanted next is the last to go
/** Show it, if all of it is here; or if you are standing in it, whatever there is. */
function reveal(t) { if (t.shown) return true; if (!t.parts.length && !t.unsent) { t.shown = true; const f = far.get(t.p.id); if (f) f.visible = false; return true; } return false; }
const amid = (t) => S.mode === "play" && !S.busy && t.p.ax == null && Math.hypot(t.p.x - S.cam.x, t.p.z - S.cam.z) < t.p.r + 25;
/** These places are about to be looked at: build them, a little at a time, when there is nothing nearer to build. */
const wish = []; export function fetch(x, z) { const R = Math.max(230, Math.min(560, viewFar() * 0.6)); wish.length = 0; for (const p of everywhere) { const d = Math.hypot(p.x - x, p.z - z) - p.r; if (d < R) wish.push([d, p]); } wish.sort((a, b) => a[0] - b[0]); wish.length = Math.min(wish.length, ROOM); for (const t of shelf.values()) t.soon = wish.some((q) => q[1] === t.p); sx = 1e9; }
export const fetching = () => wish.length + todo.filter((t) => !t.up).length + (making && making.soon ? 1 : 0);
/** Put up waiting parts until this frame's share of time is spent. True when there are none left. */
function lay(all) { const t0 = performance.now(), ms = S.hurry ? 14 : 4; while (todo.length) { const t = todo[0]; if (t.gone || !t.parts.length) { todo.shift(); continue; } const q = t.parts[t.parts.length - 1]; q.geo = q.geo || q.g.build(); if (!shadeAO.bake(q.geo, t.relief, all ? 0 : ms)) break; t.parts.pop(); piece(t, q); if (!all && performance.now() - t0 > ms) break; } return !todo.length; }
/** The ground a place stands on, darkened as its chunks arrive, a couple at a time. */
/* Looked through again only when a square of ground or a place has come or gone. */
let bare = true; on("chunk", () => { bare = true; }); on("placeUp", () => { bare = true; });
function soil() { if (!bare) return; let n = S.hurry ? 8 : 2; for (const t of up.values()) { const R = t.relief; if (!R) continue; for (let z = R.z0; n && z < R.z0 + R.d + 64; z += 64) for (let x = R.x0; n && x < R.x0 + R.w + 64; x += 64) { const c = chunkAt(Math.min(x, R.x0 + R.w), Math.min(z, R.z0 + R.d)); if (c && c.mesh && !(c.mesh.userData.ao || (c.mesh.userData.ao = {}))[t.p.id || "b"]) { c.mesh.userData.ao[t.p.id || "b"] = 1; shadeAO.bakeGround(c.mesh, R); n--; } } } if (n) bare = false; }
/* The place being raised, a few milliseconds of it a frame. Its walls are all there at once when it is done, two hundred metres before you are. */
let making = null, sx = 1e9, sz = 1e9; on("quality", () => { sx = 1e9; });
export function update(x, z, dt, all) {
  shadeAO.update(); soil();
  if (all) lay(true); else if (todo.length) myTurn("lay", () => lay(false)); let part = false; for (const t of up.values()) if (!t.shown && !reveal(t)) { part = true; if (amid(t)) for (const m of t.meshes) m.userData.group = null; } if (!all && todo.some((t) => t.up)) { spin(dt); return (done = false); }
  // everything is up and you have hardly moved: five hundred places need not be measured again
  if (done && !all && !making && !wish.length && Math.hypot(x - sx, z - sz) < 4) { spin(dt); return true; } sx = x; sz = z;
  const R = Math.max(230, Math.min(560, viewFar() * 0.6)); let one = false;
  for (const t of [...up.values()]) { const p = t.p, d = p.ax != null ? Math.hypot((p.ax + p.bx) / 2 - x, (p.az + p.bz) / 2 - z) : Math.hypot(p.x - x, p.z - z) - p.r; if (d > R * 1.25 + 40) lower(t); }
  let best = null, bd = R; for (const p of everywhere) { if (up.has(p.id)) continue; const d = Math.hypot(p.x - x, p.z - z) - p.r; if (d < bd) { bd = d; best = p; } } if (making && making.soon && best) { if (making.p === best) making.soon = false; else { wish.unshift([0, making.p]); making = null; } }
  if (best && (!making || making.p !== best) && shelf.has(best.id)) { const t = shelf.get(best.id), i = todo.indexOf(t); if (i > 0) { todo.splice(i, 1); todo.unshift(t); } stand(t); if (!all) { spin(dt); return (done = false); } return update(x, z, 0, true); }
  if (best && !making) making = { p: best, it: raising(best, height) }; while (!best && !making && !all && wish.length) { const [, p] = wish.shift(); if (!up.has(p.id) && !shelf.has(p.id)) making = { p, it: raising(p, height), soon: true }; }
  const work = () => { const p = making.p, t0 = performance.now(); const soon = making.soon; if (!soon && Math.hypot(p.x - x, p.z - z) - p.r > R * 1.25) making = null; else { let r; do r = making.it.next(); while (!r.done && (all || performance.now() - t0 < (S.hurry ? 14 : 2.5))); if (r.done) { making = null; raise(p, r.value, soon); } } }; if (making) { one = !making.soon; if (all && one) work(); else myTurn("town", work); }
  if (!one) for (const b of bridges) if (!up.has(b) && Math.hypot((b.ax + b.bx) / 2 - x, (b.az + b.bz) / 2 - z) < R) { raise(b, buildBridge(b, height)); one = true; break; }
  spin(dt); if (one && all) return update(x, z, 0, true); return (done = !one && !part && !todo.some((t) => t.up));
}
/** Is everything up that should be? */
let done = false; export const quiet = () => done;
function spin(dt) { for (const q of spinning) q.rotation.z += dt * 0.5 * (S.weather ? S.weather.gust : 1); shut -= dt; if (shut < 0) { shut = 0.4; for (const t of up.values()) for (const m of t.meshes) m.castShadow = Q.shadow > 0 && near2(m); } }
/* Water let go of from a height: a curtain that scrolls and frays. f: { x, y, z, w, h, a } */
let fmat = null; const fallMat = () => fmat || (fmat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: airUniforms(), vertexShader: "varying vec2 vU; varying vec3 vP; void main() { vU = uv; vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }", fragmentShader: `varying vec2 vU; varying vec3 vP; uniform float uTime, uNight; ${NOISE_GLSL} ${AIR} void main() { float n = vn(vec2(vU.x * 9.0, vU.y * 5.0 + uTime * 1.9)) * 0.6 + vn(vec2(vU.x * 24.0, vU.y * 13.0 + uTime * 3.1)) * 0.4, e = smoothstep(0.0, 0.18, vU.x) * smoothstep(1.0, 0.82, vU.x), a = smoothstep(0.24 + vU.y * 0.34, 0.75, n + e * 0.32) * e * (1.0 - vU.y * 0.55); gl_FragColor = vec4(air(mix(vec3(0.42, 0.74, 0.9), vec3(1.0), n) * (1.0 - uNight * 0.7), vP - cameraPosition), a * 0.88);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }` }));
function fallGeo(f) { const g = new THREE.BufferGeometry(), p = [], u = [], ix = [], n = 12, c = Math.cos(f.a), s = Math.sin(f.a); for (let i = 0; i <= n; i++) for (const e of [0, 1]) { const t = i / n, w = f.w * (1 + t * 0.7), o = Math.sqrt(t) * 1.6; p.push(f.x + (e - 0.5) * w * c + s * o, f.y - f.h * t, f.z - (e - 0.5) * w * s + c * o); u.push(e, t); if (i && !e) { const k = i * 2; ix.push(k - 2, k - 1, k, k - 1, k + 1, k); } } g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); return g; }
/** Every lamp near a point, for the light that moves to the nearest ones. */
export function lampsNear(x, z, r, out) { for (const t of up.values()) for (const l of t.lamps) if (Math.abs(l.x - x) < r && Math.abs(l.z - z) < r) out.push(l); return out; }
/** Chimneys that are lit, near a point. */
export function smokesNear(x, z, r, out) { for (const t of up.values()) for (const l of t.smokes) if (Math.abs(l.x - x) < r && Math.abs(l.z - z) < r) out.push(l); return out; }
