/* cape.js — a cloak that is cloth: hung from the shoulders, it falls, swings, catches the wind and lies along your back.
 *
 * What was here before was three pendulums, one under the other, so a cloak moved as a board on hinges does: all of its
 * width at once. pose.js still works those out, because they know what a cloak means to do (open into wings, lie along a
 * swimmer); here they are only where the cloth would like to be. The cloth itself is thirty points in a net, five across
 * and six down. Each remembers where it was a moment ago, so it goes on going that way; falls; is pushed by whatever air
 * goes past it, the harder the squarer it stands to it; is kept from stretching by its neighbours, and out of the body by a
 * few round shapes. The top row is sewn to the shoulders. Each point is a bone, so the drawing, the ink and the shadow
 * all follow with nothing sent to the card but thirty matrices.
 *
 * It runs in the world and not in the body, which is all it takes for a turn to wrap it round you and a stop to throw it
 * forward. Somebody far off, or not on screen, wears the pendulums. */
import * as THREE from "three"; import { clamp } from "./util.js";

const C = 5, R = 6, N = C * R, ROW = [0, 0.13, 0.32, 0.54, 0.77, 1], COL = [-1, -0.5, 0, 0.5, 1], FIRST = 22, OLD = [2, 17, 18, 19], STEP = 1 / 60;
const V = () => new THREE.Vector3(), M = () => new THREE.Matrix4(), v1 = V(), v2 = V(), v3 = V(), ex = V(), ey = V(), ez = V(), mR = M(), mI = M(), mB = M(), Q1 = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1), CH = Array.from({ length: 22 }, M);

/**
 * Sew the sheet to the net. sheet(u, v) is where it hangs, cut for the one body the tailor cuts for; let(p, b) lets a point out as the rest
 * was let out. uv(x, y) finds a corner's place on the sheet; corners from..to of g are the sheet and what is written on it.
 */
export function sew(g, from, to, sheet, let_, uv) {
  const rest = new Float32Array(N * 3), hang = []; for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const q = sheet(COL[c], ROW[r]), p = let_(q.p.slice(), q.b); rest.set(p, (r * C + c) * 3); hang.push([OLD.indexOf(q.b[0]), OLD.indexOf(q.b[1]), q.b[2]]); }
  const near = (T, x) => { let i = 0; while (i < T.length - 2 && T[i + 1] < x) i++; return [i, clamp((x - T[i]) / (T[i + 1] - T[i]), 0, 1)]; };
  for (let k = from; k < to; k++) { const [u, v] = uv[k - from], [c, s] = near(COL, u), [r, t] = near(ROW, v), a = FIRST + r * C + c, o = k * 4; g.si[o] = a; g.si[o + 1] = a + 1; g.si[o + 2] = a + C; g.si[o + 3] = a + C + 1; g.sw[o] = (1 - s) * (1 - t); g.sw[o + 1] = s * (1 - t); g.sw[o + 2] = (1 - s) * t; g.sw[o + 3] = s * t; }
  return { rest, hang };
}
/* The net's threads: [a, b, how stiff]. Along, down, across the corners, and over one, which is what keeps a fold round. */
const THREADS = []; { const add = (r, c, r2, c2, k) => { if (r2 < R && c2 >= 0 && c2 < C) THREADS.push([r * C + c, r2 * C + c2, k]); }; for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { add(r, c, r + 1, c, 1); add(r, c, r, c + 1, 0.9); add(r, c, r + 1, c + 1, 0.35); add(r, c, r + 1, c - 1, 0.35); add(r, c, r + 2, c, 0.16); add(r, c, r, c + 2, 0.29); } }

/** Give a figure the bones its cloak hangs on, or take them back. Gives the skeleton to draw the cloth with. */
export function wear(F, net) {
  shed(F); const K = { net, bones: [], p: new Float32Array(N * 3), q: new Float32Array(N * 3), goal: new Float32Array(N * 3), len: THREADS.map(([a, b]) => { const o = net.rest; return Math.hypot(o[a * 3] - o[b * 3], o[a * 3 + 1] - o[b * 3 + 1], o[a * 3 + 2] - o[b * 3 + 2]); }), live: false, left: 0, at: V(), t: Math.random() * 9, flat: [], inv: [] };
  for (let i = 0; i < N; i++) { const b = new THREE.Bone(); b.matrixAutoUpdate = false; F.root.add(b); K.bones.push(b); v1.fromArray(net.rest, i * 3); K.inv.push(M().makeTranslation(-v1.x, -v1.y, -v1.z)); b.matrix.makeTranslation(v1.x, v1.y, v1.z); }
  for (let i = 0; i < N; i++) K.flat.push(frame(net.rest, i, new THREE.Quaternion()).invert()); K.sk = new THREE.Skeleton([...F.bones, ...K.bones], [...F.inv, ...K.inv]); F.cape = K; return K.sk;
}
export function shed(F) { const K = F.cape; if (!K) return; for (const b of K.bones) F.root.remove(b); K.sk.dispose(); F.cape = null; }

/** Which way the cloth faces at point i: along, down, and out. */
function frame(P, i, q) {
  const c = i % C, r = (i / C) | 0, a = (c ? i - 1 : i) * 3, b = (c < C - 1 ? i + 1 : i) * 3, u = (r ? i - C : i) * 3, d = (r < R - 1 ? i + C : i) * 3;
  ex.set(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]).normalize(); ey.set(P[u] - P[d], P[u + 1] - P[d + 1], P[u + 2] - P[d + 2]).normalize(); ez.crossVectors(ex, ey).normalize(); if (ez.lengthSq() < 0.5) return q.identity(); ey.crossVectors(ez, ex); return q.setFromRotationMatrix(mB.makeBasis(ex, ey, ez));
}
/* What it must stay out of: [bone, bone, how far along, side, back, how round], in the body's own metres. */
const BODY = [[0, 1, 0, 0, 0.0, 0.135], [1, 2, 0.5, 0, 0.0, 0.125], [2, 3, 0.35, 0, 0.0, 0.135], [11, 12, 0.15, 0, 0.01, 0.1], [14, 15, 0.15, 0, 0.01, 0.1], [11, 12, 0.6, 0, 0, 0.082], [14, 15, 0.6, 0, 0, 0.082], [12, 13, 0.1, 0, 0, 0.07], [15, 16, 0.1, 0, 0, 0.07], [12, 13, 0.6, 0, 0.01, 0.07], [15, 16, 0.6, 0, 0.01, 0.07], [5, 6, 0.25, 0, 0, 0.07], [8, 9, 0.25, 0, 0, 0.07]], BALL = BODY.map(() => [0, 0, 0, 0]);
const UP = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15, 2, 17, 18];

/** Once a frame, after the body is posed. st is pose()'s: speed, ground, swim, wind. open 0..1: how far it has been told to be wings. */
export function flow(F, st, dt, open) {
  const K = F.cape, P = K.p, G = K.goal, root = F.root, b = F.bones; for (let i = 0; i < 20; i++) { b[i].updateMatrix(); if (i) CH[i].multiplyMatrices(CH[UP[i]], b[i].matrix); else CH[0].copy(b[0].matrix); }
  // where the old way would have it, in the body's room
  const rest = K.net.rest; for (let i = 0; i < 4; i++) { const o = OLD[i]; K.m = K.m || [M(), M(), M(), M()]; K.m[i].multiplyMatrices(CH[o], F.inv[o]); }
  for (let i = 0; i < N; i++) { const [a, c, w] = K.net.hang[i]; v1.fromArray(rest, i * 3); v2.copy(v1).applyMatrix4(K.m[a]); if (w) v2.lerp(v1.applyMatrix4(K.m[c]), w); v2.toArray(G, i * 3); }
  root.updateMatrix(); mR.copy(root.matrix); const calm = !root.visible || F.coarse || dt <= 0;
  if (calm) { if (dt > 0) { K.live = false; place(K, G); } return; }
  const k = F.scale || 1, jump = K.live && K.at.distanceTo(root.position) > Math.max(1.6, (st.speed || 0) * dt * 3 + 1.2); if (!K.live || jump) { for (let i = 0; i < N; i++) v1.fromArray(G, i * 3).applyMatrix4(mR).toArray(P, i * 3); K.q.set(P); K.live = true; K.left = STEP; } K.at.copy(root.position);
  for (let i = 0; i < BODY.length; i++) { const [p, q, u, , back, r] = BODY[i], S = F.fit, fat = S ? (S[p][0] + S[p][2]) / 2 : 1; v1.setFromMatrixPosition(CH[p]).lerp(v2.setFromMatrixPosition(CH[q]), u); v1.z += back; v1.applyMatrix4(mR); const o = BALL[i]; o[0] = v1.x; o[1] = v1.y; o[2] = v1.z; o[3] = (r * fat + 0.012) * k; }
  const H = K.world || (K.world = new Float32Array(N * 3)); for (let i = 0; i < N; i++) v1.fromArray(G, i * 3).applyMatrix4(mR).toArray(H, i * 3);
  const yaw = root.rotation.y, bx = Math.sin(yaw), bz = Math.cos(yaw), wind = (st.wind || 0) * 2.6 + 0.35, floor = st.ground === false ? -1e9 : root.position.y + 0.025 * k; K.left = Math.min(K.left + dt, 0.08); let n = 0;
  while (K.left >= STEP && n++ < 5) { K.left -= STEP; K.t += STEP; tick(K, H, k, wind, st, bx, bz, floor, open); }
  mI.copy(mR).invert(); const L = K.local || (K.local = new Float32Array(N * 3)); for (let i = 0; i < N; i++) v1.fromArray(P, i * 3).applyMatrix4(mI).toArray(L, i * 3);
  for (let c = 0; c < C; c++) for (let j = 0; j < 3; j++) L[c * 3 + j] = G[c * 3 + j]; place(K, L);
}
function tick(K, H, k, wind, st, bx, bz, floor, open) {
  const P = K.p, O = K.q, h2 = STEP * STEP, t = K.t, wx = Math.sin(t * 0.13) * wind, wz = Math.cos(t * 0.17 + 1) * wind, wet = st.swim ? 0.86 : 0.985, fall = st.swim ? -1.2 : -9.8 * 1.15;
  for (let r = 1; r < R; r++) for (let c = 0; c < C; c++) {
    const i = r * C + c, o = i * 3, vx = (P[o] - O[o]) / STEP, vy = (P[o + 1] - O[o + 1]) / STEP, vz = (P[o + 2] - O[o + 2]) / STEP;
    // the air it feels is the wind less its own going, and only what strikes it square on counts for much
    const l = (c ? i - 1 : i) * 3, m = (c < C - 1 ? i + 1 : i) * 3, u = (i - C) * 3, d = (r < R - 1 ? i + C : i) * 3; ex.set(P[m] - P[l], P[m + 1] - P[l + 1], P[m + 2] - P[l + 2]); ey.set(P[u] - P[d], P[u + 1] - P[d + 1], P[u + 2] - P[d + 2]); ez.crossVectors(ex, ey).normalize();
    const gust = 1 + 0.55 * Math.sin(t * 3.1 + c * 0.8 - r * 0.7), ax = wx * gust - vx, ay = wind * 0.12 * Math.sin(t * 2.3 + c) - vy, az = wz * gust - vz, hit = clamp(ax * ez.x + ay * ez.y + az * ez.z, -14, 14), sp = Math.min(16, Math.hypot(ax, ay, az)), rip = Math.sin(t * (6 + sp * 1.1) - r * 1.25 + c * 0.9) * sp * 0.16 * (r / R);
    const push = hit * 2.1 + rip, gx = ez.x * push + ax * 0.32, gy = ez.y * push + ay * 0.32 + fall, gz = ez.z * push + az * 0.32, nx = P[o] + (P[o] - O[o]) * wet + gx * h2, ny = P[o + 1] + (P[o + 1] - O[o + 1]) * wet + gy * h2, nz = P[o + 2] + (P[o + 2] - O[o + 2]) * wet + gz * h2; O[o] = P[o]; O[o + 1] = P[o + 1]; O[o + 2] = P[o + 2]; P[o] = nx; P[o + 1] = ny; P[o + 2] = nz;
  }
  // told to be wings, or lying on the water, it goes where it is told; the yoke is always sewn, and the next row very nearly
  const told = Math.max(open * open, st.swim ? 0.1 : 0, st.dead != null ? 0.06 : 0); for (let i = 0; i < N; i++) { const r = (i / C) | 0, w = r === 0 ? 1 : Math.max(told, r === 1 ? 0.3 : r === 2 ? 0.015 : 0); if (w) for (let j = 0; j < 3; j++) P[i * 3 + j] += (H[i * 3 + j] - P[i * 3 + j]) * w; }
  for (let n = 0; n < 5; n++) {
    for (let e = 0; e < THREADS.length; e++) { const [a, b, s] = THREADS[e], A = a * 3, B = b * 3, x = P[B] - P[A], y = P[B + 1] - P[A + 1], z = P[B + 2] - P[A + 2], d = Math.sqrt(x * x + y * y + z * z) || 1e-6, want = K.len[e] * k * (1 + open * (a % C === b % C ? 0.2 : 1.6)); if (s < 0.3 && d > want) continue; const f = (d - want) / d * s, wa = a < C ? 0 : 1, wb = b < C ? 0 : 1, q = wa + wb; if (!q) continue; const fa = f * wa / q, fb = f * wb / q; P[A] += x * fa; P[A + 1] += y * fa; P[A + 2] += z * fa; P[B] -= x * fb; P[B + 1] -= y * fb; P[B + 2] -= z * fb; }
    if (n % 2 === 0) for (let i = C; i < N; i++) { const o = i * 3; for (let j = 0; j < BALL.length; j++) { const q = BALL[j]; let x = P[o] - q[0], y = P[o + 1] - q[1], z = P[o + 2] - q[2]; const d2 = x * x + y * y + z * z; if (d2 >= q[3] * q[3]) continue; const back = x * bx + z * bz; if (back < 0) { x -= bx * back * 1.6; z -= bz * back * 1.6; } /* out by the back, whichever way it came in: a cloak that pops out at the front stays there */ const d = Math.sqrt(x * x + y * y + z * z) || 1e-6, f = q[3] / d; P[o] = q[0] + x * f; P[o + 1] = q[1] + y * f; P[o + 2] = q[2] + z * f; for (let e = 0; e < 3; e++) O[o + e] += (P[o + e] - O[o + e]) * 0.18; } { /* and never through between the legs: it stays behind the middle of you, unless it has gone right round the side */ const x = P[o] - K.at.x, z = P[o + 2] - K.at.z, back = x * bx + z * bz, side = Math.abs(x * bz - z * bx); if (back < 0.03 * k && side < 0.3 * k) { const f = (0.03 * k - back) * 0.7; P[o] += bx * f; P[o + 2] += bz * f; } } if (P[o + 1] < floor) { P[o + 1] = floor; O[o] += (P[o] - O[o]) * 0.4; O[o + 2] += (P[o + 2] - O[o + 2]) * 0.4; } }
  }
}
/** The net, in the body's room, put on the bones. */
function place(K, P) { for (let i = 0; i < N; i++) { const b = K.bones[i]; frame(P, i, Q1).multiply(K.flat[i]); b.matrix.compose(v3.fromArray(P, i * 3), Q1, ONE); b.matrixWorldNeedsUpdate = true; } }
/** For the checks: how far the worst thread is from its length, and whether every number is one. */
export function strain(F) { const K = F.cape; if (!K || !K.live) return null; let w = 0, ok = true; for (let e = 0; e < THREADS.length; e++) { const [a, b, s] = THREADS[e]; if (s < 0.5) continue; const d = Math.hypot(...[0, 1, 2].map((j) => K.p[a * 3 + j] - K.p[b * 3 + j])) / (K.len[e] * (F.scale || 1)); w = Math.max(w, Math.abs(d - 1)); if (!Number.isFinite(d)) ok = false; } return { worst: w, ok }; }
