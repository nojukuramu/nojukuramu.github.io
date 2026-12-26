/* memory.js — what Wick remembers, stood up: course.js as something to run along, and the light that says where to go.
 *
 * None of it is there. So much mana went out of Wick in one night, down the road and under it, that the ground at the end of it has kept the shape of everybody who ever ran there, and while Pip holds it, it will hold you. So it is drawn as
 * pale stone that comes and goes through a dither, edged in the blue of Pip; and what has to be used, a wall to ride, a stone to throw a line at, is edged in gold, before anything is said. */
import * as THREE from "three"; import { S, emit } from "./state.js"; import { scene } from "./gfx.js"; import { Geo, shade } from "./mesh.js"; import { paint } from "./paint.js"; import { L } from "./surfaces.js"; import { height } from "./world/terrain.js"; import * as C from "./course.js"; import { mote } from "./magic/magicfx.js"; import { damp } from "./util.js";

let W = null, M = null, beam = null; export const init = (w) => { W = w; };
const PALE = 0xc9d6ea, BLUE = 0x8fdcff, GOLD = 0xffd268, USE = new Set(["kick", "ride", "stone", "wall"]);
/** Where it hangs. */
export const at = () => { const w = C.YARD; return [w.x, height(w.x, w.z) + C.UP, w.z]; };
/** From the course's own metres to the world's. */
export const world = (x, y, z) => { const o = at(); return [o[0] + x, o[1] + y, o[2] + z]; };
export const standing = () => !!M && M.want > 0 && M.set === C.PIECES;
/** Which piece you are on, if any. */
export const on = (id, b) => { const o = at(); return C.on(id, b.x - o[0], b.y - o[1], b.z - o[2]); };
function shape(set) {
  const g = new Geo(), bar = (a, b, c) => { g.on(0).set(0.95); g.box(Math.min(a[0], b[0]) - 0.045, Math.min(a[1], b[1]) - 0.045, Math.min(a[2], b[2]) - 0.045, Math.max(a[0], b[0]) + 0.045, Math.max(a[1], b[1]) + 0.045, Math.max(a[2], b[2]) + 0.045, c); };
  for (const p of set) { const e = USE.has(p.id) ? GOLD : BLUE;
    if (p.ramp) { const [x0, x1] = p.x, R = p.ramp, q = (i, x) => [x, R[i][1], R[i][0]]; g.on(L.ashlar).set(0.12); g.quad(q(0, x0), q(0, x1), q(1, x1), q(1, x0), PALE, [0, 1, 0.25]); g.quad(q(3, x1), q(3, x0), q(2, x0), q(2, x1), shade(PALE, 0.7), [0, -1, 0]); g.quad(q(0, x1), q(3, x1), q(2, x1), q(1, x1), shade(PALE, 0.85), [1, 0, 0]); g.quad(q(3, x0), q(0, x0), q(1, x0), q(2, x0), shade(PALE, 0.85), [-1, 0, 0]);
      g.on(0).set(0.95); for (const x of [x0, x1]) { const a = q(0, x), b = q(1, x), s = 0.045; g.quad([a[0] - s, a[1] + s, a[2]], [a[0] + s, a[1] + s, a[2]], [b[0] + s, b[1] + s, b[2]], [b[0] - s, b[1] + s, b[2]], e, [0, 1, 0]); } /* arrows down it: this way, and faster */ for (let i = 0; i < 5; i++) { const t = 0.12 + i * 0.18, P = (u, x) => [x, R[0][1] + (R[1][1] - R[0][1]) * u + 0.03, R[0][0] + (R[1][0] - R[0][0]) * u]; for (const s of [-1, 1]) g.quad(P(t, -0.5 + s * 1.6), P(t + 0.025, -0.5 + s * 1.6), P(t + 0.065, -0.5), P(t + 0.04, -0.5), e, [0, 1, 0]).quad(P(t + 0.04, -0.5), P(t + 0.065, -0.5), P(t + 0.025, -0.5 + s * 1.6), P(t, -0.5 + s * 1.6), e, [0, 1, 0]); } continue; }
    const [x0, y0, z0, x1, y1, z1] = p.b; g.on(L.ashlar).set(0.12).box(x0, y0, z0, x1, y1, z1, PALE, 0, "B" /* it hangs over your head: a box has no underside unless it is asked for */); bar([x0, y1, z0], [x1, y1, z0], e); bar([x0, y1, z1], [x1, y1, z1], e); bar([x0, y1, z0], [x0, y1, z1], e); bar([x1, y1, z0], [x1, y1, z1], e);
    if (p.id === "stone") for (const x of [x0, x1]) for (const z of [z0, z1]) bar([x, y0, z], [x, y1, z], e); if (p.id === "kick" || p.id === "ride") { for (let z = z1 - 1.5; z > z0 + 1; z -= 2.4) for (const s of [-1, 1]) { const y = p.id === "kick" ? 5 : -5.4 - (z1 - z) * 0.22, a = [x0 - 0.03, y + s * 0.7, z], b = [x0 - 0.03, y, z - 0.8]; g.on(0).set(0.95).quad(a, [a[0], a[1], a[2] - 0.22], [b[0], b[1], b[2] - 0.22], b, e, [-1, 0, 0]).quad(b, [b[0], b[1], b[2] - 0.22], [a[0], a[1], a[2] - 0.22], a, e, [-1, 0, 0]); } bar([x0, y0, z1], [x0, y1, z1], e); } }
  return g.build();
}
const ringGeo = () => { const g = new Geo(); g.on(0).set(1); g.tube(Array.from({ length: 41 }, (_, i) => ({ p: [Math.cos(i / 40 * Math.PI * 2) * C.HOOP, Math.sin(i / 40 * Math.PI * 2) * C.HOOP, 0], r: 0.16, c: GOLD })), 7); return g.build(); };
/* What is stood up: the course, or what is in the field for the last of the lessons. */
const from = (set) => { const o = at(); return set === C.ARENA ? [o[0], o[1] - C.UP, o[2]] : o; }, stones = (set) => C.brushes(...from(set), set).map((b) => W.add(b));
/** Stand it up. Its stones hold from the first; what is seen comes up out of nothing. Asked for again while the last of it is still going (one chapter straight after another), what is seen is
 *  kept, but lower() has already taken the stones away: they have to be put back, or you sink through a floor you can see. */
export function raise(arena) {
  const set = arena ? C.ARENA : C.PIECES; if (M && M.set !== set) clear(); if (M) { if (!M.want) M.brushes = stones(set); M.want = 1; return; } const o = from(set), fade = { value: 0 }, mat = paint({ local: true, rim: 0.6, fade, tint: { value: new THREE.Vector4(0, 0, 0, 0) } }), mesh = new THREE.Mesh(shape(set), mat); mesh.position.set(...o); mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
  const hg = ringGeo(), hoops = C.HOOPS.map((h, i) => { const m = new THREE.Mesh(hg, mat), n = C.HOOPS[i + 1] || [5, -30, 0], p = C.HOOPS[i - 1] || [49, 0, -170]; m.position.set(o[0] + h[0], o[1] + h[1], o[2] + h[2]); m.rotation.y = Math.atan2(n[0] - p[0], n[2] - p[2]); m.visible = false; scene.add(m); return m; }); M = { mesh, mat, fade, hoops, hg, want: 1, brushes: stones(set), set, done: 0 };
}
/** Let it go. It holds nobody from now; what is seen goes a moment later. */
export function lower() { if (!M || !M.want) return; M.want = 0; for (const b of M.brushes) W.remove(b); M.brushes = []; }
export function clear() { point(null); if (!M) return; lower(); scene.remove(M.mesh); M.mesh.geometry.dispose(); for (const h of M.hoops) scene.remove(h); M.hg.dispose(); M.mat.dispose(); M = null; }
/** The hoops, to be flown through in order. How many are behind you. */
export function hoops(show) { if (!M) return 0; if (show != null) { M.done = 0; M.hoops.forEach((h) => { h.visible = !!show; }); } return M.done; }
/** A light standing on the place that is meant: [x, y, z] in the world, or nothing. */
export function point(p) {
  if (!p) { if (beam) { scene.remove(beam); beam.geometry.dispose(); beam.material.dispose(); beam = null; } return; }
  if (!beam) { const g = new THREE.CylinderGeometry(0.75, 0.9, 9, 24, 1, true).translate(0, 4.5, 0), n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const k = Math.max(0, 1 - g.attributes.position.getY(i) / 9); c.set([0.07 * k * k, 0.15 * k * k, 0.24 * k * k], i * 3); } g.setAttribute("color", new THREE.BufferAttribute(c, 3)); beam = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); beam.renderOrder = 12; scene.add(beam); }
  beam.position.set(...p);
}
export function update(dt, me) {
  if (beam) { beam.scale.x = beam.scale.z = 1 + 0.08 * Math.sin(S.time * 3); if (Math.random() < dt * 14) { const a = Math.random() * 6.28; mote(beam.position.x + Math.cos(a) * 0.8, beam.position.y + 0.2, beam.position.z + Math.sin(a) * 0.8, 0, 1.6, 0, 1.4, 0.09, 0.02, 0, 0, 0xcaf0ff, BLUE, 0.9); } }
  if (!M) return; M.fade.value = damp(M.fade.value, M.want, M.want ? 1.6 : 3, dt); if (!M.want && M.fade.value < 0.02) return clear(); M.hoops.forEach((h, i) => { if (h.visible) h.scale.setScalar(i === M.done ? 1 + 0.05 * Math.sin(S.time * 4) : 0.82); });
  const h = M.hoops[M.done]; if (h && h.visible && Math.hypot(me.x - h.position.x, me.y + 0.9 - h.position.y, me.z - h.position.z) < C.HOOP) { h.visible = false; M.done++; emit("hooped", M.done); emit("note", 69 + M.done * 5, h.position.x, h.position.y, h.position.z); }
}
