/* lod.js — what a person need not be made of when they are forty paces off.
 *
 * A figure up close is six and a half thousand triangles, and is drawn three times: itself, its ink line, its shadow. Across a
 * square that was most of a frame. So every such shape carries two more lists of triangles over the same corners, with near ones run
 * together, for when it is far away and for its shadow always; and past a certain distance the ink line is not drawn, since
 * by then it is thinner than a pixel. Nothing is downloaded and no corner is stored twice: only the list of which three make a
 * triangle is added to. How far is near is decided by the setting (NEAR, INK, and CAST for the shadow it throws; the dark patch underfoot is there for everybody). */
import { Q } from "./gfx.js"; import { S } from "./state.js";

/** Metres to where the light list takes over, and to where the ink stops, by the setting's figure detail 0..3. */
const NEAR = [7, 12, 20, 34], INK = [12, 24, 42, 80], CAST = [11, 19, 30, 60];
const done = new WeakSet();
const queue = [];
/** Ask for the lighter list of a skinned shape. cell: how near two corners must be to become one, in metres. It is worked out in some later frame
    that has the time: a square filling up with people should not be felt. */
export function thin(g, cell) { if (done.has(g) || !g.index || g.index.count < 900) return g; done.add(g); queue.push([g, cell]); return g; }
function lighten(g, cell, mid) {
  const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv || g.attributes.luv, B = g.attributes.skinIndex, A = g.attributes.aux, D = g.attributes.dye, ix = g.index.array, n = P.count, to = new Uint32Array(n), seen = new Map(), out = [];
  for (let i = 0; i < n; i++) { const y = P.getY(i), nx = N ? N.getX(i) : 0, ny = N ? N.getY(i) : 1, nz = N ? N.getZ(i) : 0, side = (nx > 0.35 ? 1 : nx < -0.35 ? 2 : 0) + (ny > 0.55 ? 3 : ny < -0.55 ? 6 : 0) + (nz > 0.35 ? 9 : nz < -0.35 ? 18 : 0), a1 = Math.round(P.getX(i) / cell) & 1023, a2 = Math.round(y / cell) & 1023, a3 = Math.round(P.getZ(i) / cell) & 1023, u1 = U ? (Math.floor(U.getX(i) * 14) * 31 + Math.floor(U.getY(i) * 14)) & 1023 : 0, t1 = (B ? B.getX(i) : 0) & 63, t2 = ((A ? Math.round(A.getZ(i)) : 0) + (D ? Math.round(D.getX(i) * 4) * 7 : 0)) & 255, k = (a1 * 1048576 + a2 * 1024 + a3) * 4194304 + (((side * 2654435 ^ u1 * 40503 ^ t1 * 9973 ^ t2 * 131071) >>> 0) % 4194304); let r = seen.get(k); if (r === undefined) seen.set(k, (r = i)); to[i] = r; }
  const had = new Set(); for (let i = 0; i < ix.length; i += 3) { const a = to[ix[i]], b = to[ix[i + 1]], c = to[ix[i + 2]]; if (a === b || b === c || a === c) continue; const l = Math.min(a, b, c), k = l === a ? a * 4294967 + b * 65537 + c : l === b ? b * 4294967 + c * 65537 + a : c * 4294967 + a * 65537 + b; if (had.has(k)) continue; had.add(k); out.push(a, b, c); }
  // twice over: once for across the square, and once, coarser, for across the town. Each has a frame to itself
  if (!mid) { if (out.length <= ix.length * 0.8) queue.unshift([g, cell * 2.1, out]); return true; }
  const far = out.length < mid.length * 0.8 ? out : [], a0 = ix.length, a1 = a0 + mid.length, all = new (n > 65535 ? Uint32Array : Uint16Array)(a1 + far.length); all.set(ix); all.set(mid, a0); all.set(far, a1); const I = g.index.clone(); I.array = all; I.count = all.length; g.setIndex(I);
  g.userData.full = a0; g.userData.thin = mid.length; g.userData.far = far.length ? [a1, far.length] : [a0, mid.length]; g.setDrawRange(0, a0); return true;
}
const kin = new Set();
/** A figure (root, parts) to be kept an eye on. */
export function watch(F) { kin.add(F); for (const m of F.parts) dress(F, m); return F; }
export const forget = (F) => kin.delete(F); export const people = () => kin;
/** Whoever is having their picture taken is near, wherever they happen to be standing: all their triangles and their ink, for one picture. Gives back what puts it as it was.
    (The plinth stands at the middle of the world and the camera miles off, so you used to be shown the you of across the town: creases for hair and holes for elbows.) */
export function closeUp(F) { const was = [F.coarse, F.rough, F.close], ink = F.parts.map((m) => m.visible), by = F.parts.map((m) => m.drawnBy); for (const m of F.parts) m.drawnBy = false; /* not with the rest (parade.js): alone */ F.coarse = F.rough = false; F.close = true; for (const m of F.parts) { if (!m.userData.lod) dress(F, m); if (m.userData.ink) m.visible = !!Q.ink; } return () => { [F.coarse, F.rough, F.close] = was; F.parts.forEach((m, i) => { m.visible = ink[i]; m.drawnBy = by[i]; }); }; }
function dress(F, m) {
  if (m.userData.lod) return; m.userData.lod = 1; const G = m.geometry; if (!G || !done.has(G)) return;
  // the shape is shared by people at every distance, so which list is asked for is settled as each is drawn
  m.onBeforeRender = () => { const u = G.userData; if (!u.thin) return; if (F.rough) G.setDrawRange(...u.far); else if (F.coarse) G.setDrawRange(u.full, u.thin); else G.setDrawRange(0, u.full); }; m.onBeforeShadow = () => { const u = G.userData; if (!u.thin) return; if (F.close) G.setDrawRange(0, u.full); else if (F.coarse) G.setDrawRange(...u.far); else G.setDrawRange(u.full, u.thin); };
}
/** Once a frame, before it is drawn. */
export function update(x, y, z) {
  if (queue.length) { const t = performance.now(); do lighten(...queue.shift()); while (queue.length && performance.now() - t < (S.hurry ? 14 : 2)); }
  const k = Q.folk == null ? 2 : Q.folk, near = NEAR[k], ink = INK[k], cast = CAST[k]; for (const F of kin) { const r = F.root; if (r.parent) r.matrixWorldAutoUpdate = r.visible; /* thirty bones nobody will see */ if (!r.visible) continue; const p = r.position, d = Math.hypot(p.x - x, p.y + 1 - y, p.z - z) / Math.max(1, F.scale || 1); F.coarse = d > near * (F.coarse ? 0.94 : 1); F.rough = d > near * (F.rough ? 2.2 : 2.35); F.close = d < 5; for (const m of F.parts) { if (!m.userData.lod) dress(F, m); if (m.userData.ink) m.visible = !!Q.ink && d < ink; else if (m.isSkinnedMesh) m.castShadow = d < cast; } }
}
export const busy = () => queue.length > 0;
export const about = () => { let n = 0, c = 0; for (const F of kin) if (F.root.visible) { n++; if (F.coarse) c++; } return { n, coarse: c }; };
