/* drape.js — everything else that is worn and hangs: shirt tails, frocks, skirts, tabards, coats and robes, wide sleeves, the end of a hood.
 *
 * Lifted from cape.js: points that remember where they were, fall, are pushed by the air that goes past them and are held to their neighbours, each of them a bone, so that the drawing, the ink, the shadow and
 * the crowd (parade.js) all follow with nothing said to them. What is new here:
 *   a ring    a skirt goes all the way round. It is C columns, and as many rows as it is long, sewn to the hips at the top
 *   one net   whoever has a coat over a robe over a shirt has three hems and one net under them all. They cannot come through one another, because they do not move apart
 *   legs      it lies on the two legs that are inside of it, thigh and shin, and is always put out by the side of the leg it is on: over the knee of somebody running, on the lap of somebody sat down
 *   filling   air that comes up from below goes in under it and fills it, which is what a skirt does in a fall and a cloak does not
 *   the wind  is the world's (hair.js, blowing): the way the grass bends, when the grass bends
 * It costs less than a cloak, having no need to ask what anybody is wearing. Somebody far off has the old way of it, each hem carried by the thigh it is nearest, and so has the first moment of anybody. */
import * as THREE from "three"; import { clamp } from "./util.js";

const C = 10, TAU = Math.PI * 2, STEP = 1 / 60, TOP = 0.985, V = () => new THREE.Vector3(), M = () => new THREE.Matrix4();
const OUT = Array.from({ length: C }, (_, c) => [Math.cos(c / C * TAU), Math.sin(c / C * TAU)]), v1 = V(), v2 = V(), ex = V(), ey = V(), ez = V(), mB = M(), mR = M(), mI = M(), Q1 = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1);
/** Skin of the tailor's own cut (before it is let out): which corners hang, and which are the ends of something. */
export const loose = (g, from, wide) => (g.loose = g.loose || []).push([from, g.p.length / 3, wide]);
/** An end that swings: corners from..now go with `bone`, and more and more (how(x, y, z), 0..1) with a point at `at`, which may stray by `most`. */
export const tip = (g, from, bone, at, most, how) => (g.tips = g.tips || []).push({ from, to: g.p.length / 3, bone, at, most, how });

/* ---------------- cutting ---------------- */
/** An arm at your side is as low as a skirt is, and its sleeve is no part of one. */
const arm = (j, w, o) => { for (let q = 0; q < 4; q++) if (w[o + q] > 0.05 && (j[o + q] > 2 && j[o + q] < 11 || j[o + q] > 16)) return true; return false; };
/**
 * What net there should be for what is worn. g: the tailor's work; more: { p, j, w } of whatever a sculpt has that hangs. All of it as it was cut, in the one body everything is cut for.
 * Gives { key, ys (the rows' heights), at (where each point is), hang (how much of it is the hips', the left thigh's, the right's), gap }, or null if nobody here has a hem.
 */
export function cut(g, more) {
  // a lining is a finger's breadth further in than it was cut: with the coat over it bent, its folds came through the flat between two of the coat's
  { let over = 0; for (const [, , w] of g.loose || []) if (w < 6.2) over += w; if (over > 3.5) for (const [a, b, w] of g.loose) if (w > 6.2) for (let k = a; k < b; k++) { const x = g.p[k * 3], z = g.p[k * 3 + 2], d = Math.hypot(x, z) || 1, f = 1 - 0.014 * clamp((TOP + 0.04 - g.p[k * 3 + 1]) / 0.1, 0, 1) / d; g.p[k * 3] *= f; g.p[k * 3 + 2] *= f; } }
  const pts = []; let lo = 9; const take = (x, y, z, j, w, o) => { if (y >= TOP || arm(j, w, o)) return; if (y < lo) lo = y; let l = 0, r = 0; for (let q = 0; q < 4; q++) { const b = j[o + q]; if (b >= 11 && b <= 13) l += w[o + q]; else if (b >= 14 && b <= 16) r += w[o + q]; } pts.push([x, y, z, l, r]); };
  for (const [a, b] of g.loose || []) for (let k = a; k < b; k++) take(g.p[k * 3], g.p[k * 3 + 1], g.p[k * 3 + 2], g.si, g.sw, k * 4);
  if (more) for (let k = 0; k < more.p.length / 3; k++) take(more.p[k * 3], more.p[k * 3 + 1], more.p[k * 3 + 2], more.j, more.w, k * 4);
  const long = TOP - lo; if (long < 0.12) return null;
  const R = long < 0.36 ? 3 : long < 0.62 ? 4 : 5, ys = []; for (let r = 0; r < R; r++) ys.push(Math.round((TOP - long * r / (R - 1)) * 100) / 100); // to a centimetre, so that two who wear the same share the same shape
  const N = R * C, far = new Float32Array(N), sum = new Float32Array(N), L = new Float32Array(N), Rr = new Float32Array(N), dy = long / (R - 1);
  for (const [x, y, z, l, r] of pts) { const a = (Math.atan2(z, x) / TAU * C + C) % C, v = (TOP - y) / dy, d = Math.hypot(x, z); for (const c0 of [Math.floor(a), Math.floor(a) + 1]) for (const r0 of [Math.floor(v), Math.floor(v) + 1]) { if (r0 >= R) continue; const w = (1 - Math.abs(a - c0)) * (1 - Math.abs(v - r0)); if (w < 0.05) continue; const i = r0 * C + c0 % C; if (w > 0.4 && d > far[i]) far[i] = d; sum[i] += w; L[i] += l * w; Rr[i] += r * w; } }
  // where nothing hangs (a coat open at the front) it is as it is beside it
  for (let n = 0; n < 6; n++) for (let i = 0; i < N; i++) { const r = (i / C) | 0, c = i % C; if (far[i]) continue; const a = r * C + (c + 1) % C, b = r * C + (c + C - 1) % C, u = i - C; let s = 0, k = 0; for (const q of [a, b]) if (far[q]) { s += far[q]; k++; } if (!k && u >= 0 && far[u]) { s = far[u] + 0.02; k = 1; } if (k) far[i] = s / k; }
  // the net is where the outermost of it is: how far inside of that the innermost hangs, to be kept off a leg by so much more
  const gap = new Float32Array(N); for (const [x, y, z] of pts) { const a = (Math.atan2(z, x) / TAU * C + C) % C, v = Math.min(R - 1.001, (TOP - y) / dy), c = Math.floor(a) % C, q = Math.floor(v), s = a - Math.floor(a), t = v - q, i = q * C + c, j = q * C + (c + 1) % C, d = (far[i] * (1 - s) + far[j] * s) * (1 - t) + (far[i + C] * (1 - s) + far[j + C] * s) * t - Math.hypot(x, z); for (const [e, w] of [[i, (1 - s) * (1 - t)], [j, s * (1 - t)], [i + C, (1 - s) * t], [j + C, s * t]]) if (w > 0.2 && d > gap[e]) gap[e] = Math.min(0.035, d); }
  const at = [], hang = []; for (let i = 0; i < N; i++) { const r = (i / C) | 0, c = i % C, d = far[i] || 0.16, s = sum[i] || 1, side = OUT[c][0], deep = r / (R - 1) * long, leg = sum[i] ? 0 : Math.min(0.6, deep / 0.25 * 0.6), l = L[i] / s + leg * clamp(0.5 - side, 0, 1), q = Rr[i] / s + leg * clamp(0.5 + side, 0, 1); at.push([OUT[c][0] * d, ys[r], OUT[c][1] * d]); hang.push(r ? [Math.max(0, 1 - l - q), l, q] : [1, 0, 0]); }
  return { key: ys.join(), ys, R, at, hang, gap };
}
/** Give one corner to the net: (x, y, z) where it was cut, o its place in j and w, base the first bone of the net. */
export function hangOn(j, w, o, x, y, z, spec, base) {
  if (y >= TOP || arm(j, w, o)) return; const { ys, R } = spec, a = (Math.atan2(z, x) / TAU * C + C) % C, c = Math.floor(a), s = a - c, v = clamp((TOP - y) / (TOP - ys[R - 1]) * (R - 1), 0, R - 1), r = Math.min(R - 2, Math.floor(v)), t = v - r, e = (q) => base + r * C + q % C, u = (q) => e(q) - C;
  const l = r ? [[u(c), (1 - s) * (1 - t)], [u(c + 1), s * (1 - t)], [e(c), (1 - s) * t], [e(c + 1), s * t]] : [[0, 1 - t], [e(c), (1 - s) * t], [e(c + 1), s * t], [0, 0]]; l.sort((p, q) => q[1] - p[1]); for (let q = 0; q < 4; q++) { j[o + q] = l[q][1] ? l[q][0] : 0; w[o + q] = l[q][1]; }
}
/** The tailor's own: once it is let out, and T is where it was before that. Remembers whose it used to be, for whoever measures a body by its bones (cape.js, coat.js). */
export function sewn(g, T, spec, base) {
  if (!spec && !g.tips) return; g.was = { j: Uint8Array.from(g.si), w: Float32Array.from(g.sw) };
  if (spec) for (const [a, b] of g.loose || []) for (let k = a; k < b; k++) hangOn(g.si, g.sw, k * 4, T[k * 3], T[k * 3 + 1], T[k * 3 + 2], spec, base);
  const at = base + (spec ? (spec.R - 1) * C : 0); (g.tips || []).forEach((e, i) => { for (let k = e.from; k < e.to; k++) { const h = clamp(e.how(T[k * 3], T[k * 3 + 1], T[k * 3 + 2]), 0, 1), o = k * 4; if (!(h > 0)) continue; /* and not a root of something less than nothing, either */ g.si[o] = h > 0.5 ? at + i : e.bone; g.si[o + 1] = h > 0.5 ? e.bone : at + i; g.sw[o] = Math.max(h, 1 - h); g.sw[o + 1] = Math.min(h, 1 - h); g.si[o + 2] = g.si[o + 3] = 0; g.sw[o + 2] = g.sw[o + 3] = 0; } });
}

/* ---------------- wearing ---------------- */
let turn = 0; const nets = new Map(), asks = new Map();
/** The threads of a ring of so many rows: [a, b, how stiff, no shorter than, no longer than]. Down is as long as it is. Round has the folds to take from and give to, or no skirt could ever fill; and over one only pushes. */
function threads(R) { let l = nets.get(R); if (!l) { l = []; const e = (r, c) => r * C + (c + C) % C; for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { if (r) l.push([e(r, c), e(r, c + 1), 0.7, 0.72, 1.1 + 0.3 * r / (R - 1)]); if (r < R - 1) l.push([e(r, c), e(r + 1, c), 1, 1, 1], [e(r, c), e(r + 1, c + 1), 0.3, 0.85, 1.25], [e(r, c), e(r + 1, c - 1), 0.3, 0.85, 1.25]); if (r && r < R - 2 || !r && R > 2) l.push([e(r, c), e(r + 2, c), 0.2, 0.92, 9]); if (r) l.push([e(r, c), e(r, c + 2), 0.15, 0.8, 9]); } nets.set(R, l); } return l; }
/** Asked of the points, and of the middles between them, or a knee comes through where the net is open: which points, the points first. The top row is sewn and is only leant on. */
function asked(R) { let l = asks.get(R); if (!l) { l = []; const e = (r, c) => r * C + c % C; for (let i = C; i < R * C; i++) l.push([i]); for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { if (r) l.push([e(r, c), e(r, c + 1)]); if (r < R - 1) l.push([e(r + 1, c), e(r, c)], [e(r + 1, c), e(r + 1, c + 1), e(r, c), e(r, c + 1)]); } asks.set(R, l); } return l; }
const fitted = (p, h, J, fit, bones) => { if (!fit) return p.slice(); const o = [0, 0, 0]; h.forEach((w, i) => { if (w) for (let c = 0; c < 3; c++) o[c] += w * (fit.J[bones[i]][c] + (p[c] - J[bones[i]][c]) * fit.S[bones[i]][c]); }); return o; }, ON = [0, 11, 14];
/** Give a figure the bones its clothes hang on. spec, tips: what people.js cut; heavy 0..1: how little the wind can do with it. */
export function wear(F, spec, tips, J, fit, heavy) {
  shed(F); if (!spec && !tips) return null; const R = spec ? spec.R : 0, N = R * C, rest = new Float32Array(N * 3), bones = [], inv = [], net3 = () => new Float32Array(N * 3); if (spec) spec.at.forEach((p, i) => rest.set(fitted(p, spec.hang[i], J, fit, ON), i * 3));
  const T = spec ? threads(R) : [], between = (a, b) => Math.hypot(rest[a * 3] - rest[b * 3], rest[a * 3 + 1] - rest[b * 3 + 1], rest[a * 3 + 2] - rest[b * 3 + 2]), K = { spec, R, N, rest, bones, inv, tips: (tips || []).map((e) => ({ e, at: new THREE.Vector3(...fitted(e.at, [1], J, fit, [e.bone])), p: V(), v: V(), o: V(), live: false })), T, len: T.map(([a, b]) => between(a, b)), down: Float32Array.from({ length: N }, (_, i) => (i < C ? 0 : between(i, i - C))), p: net3(), q: net3(), goal: net3(), world: net3(), was: net3(), mid: net3(), ask: spec ? asked(R) : [], on: new Float32Array(N) /* what has a leg under it, and since when */, flat: [], live: false, left: 0, yaw: 0, t: (turn = (turn + 5.56) % 9) /* no two alike, and no chance used up that somebody else was counting on */, heavy: heavy || 0, leg: [] };
  const bone = (x, y, z) => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; F.root.add(b); bones.push(b); inv.push(M().makeTranslation(-x, -y, -z)); b.matrix.makeTranslation(x, y, z); return b; };
  for (let i = C; i < N; i++) bone(rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]); for (let i = C; i < N; i++) K.flat[i] = frame(rest, i, R, new THREE.Quaternion()).invert(); for (const e of K.tips) e.b = bone(0, 0, 0);
  const s = fit ? (fit.S[11][0] + fit.S[11][2]) / 2 : 1; K.leg = [0.088 * s, 0.068 * s, 0.054 * s];
  // how near a leg each may come: no nearer than cloth is thick and what hangs inside of it, and never asked to be further off than it was cut (a tight skirt on broad hips was blown up like a bladder, standing still)
  if (N) { const j = (i) => new THREE.Vector3(...(fit ? fit.J : J)[i]), q = [[11, 12, 0], [12, 13, 1], [14, 15, 0], [15, 16, 1]].map(([a, b, l]) => [j(a), j(b), K.leg[l], K.leg[l + 1]]); K.room = new Float32Array(K.ask.length * 4); K.ask.forEach((A, e) => { v1.set(0, 0, 0); let g = 0; for (const i of A) { v1.add(v2.fromArray(rest, i * 3)); g += spec.gap[i] / A.length; } v1.divideScalar(A.length); q.forEach(([a, b, r0, r1], l) => { ex.subVectors(b, a); const t = clamp(v2.subVectors(v1, a).dot(ex) / ex.lengthSq(), 0, 1); K.room[e * 4 + l] = Math.min(g + (A.length > 2 ? 0.024 : 0.016), v2.addScaledVector(ex, -t).length() - r0 - (r1 - r0) * t - 0.003); }); }); }
  return (F.drape = K);
}
export function shed(F) { const K = F.drape; if (!K) return; for (const b of K.bones) F.root.remove(b); if (K.sk) K.sk.dispose(); if (K.sk2) K.sk2.dispose(); F.drape = null; }
/** The same bones for a shape that is still as its sculptor made it: E is body.js's way from there to each of ours. */
export function inverses(K, E, J, fit) { const own = fit ? fit.J : J, out = []; for (let i = C; i < K.N; i++) { const m = new Float32Array(16); K.spec.hang[i].forEach((w, k) => { const e = E[ON[k]].elements; for (let q = 0; q < 16; q++) m[q] += w * (e[q] + (q > 11 && q < 15 ? own[ON[k]][q - 12] : 0)); }); out.push(M().makeTranslation(-K.rest[i * 3], -K.rest[i * 3 + 1], -K.rest[i * 3 + 2]).multiply(mB.fromArray(m))); } for (const _ of K.tips) out.push(M()); return out; }
/** Which way the cloth faces at point i. */
function frame(P, i, R, q) { const c = i % C, r = (i / C) | 0, a = (r * C + (c + C - 1) % C) * 3, b = (r * C + (c + 1) % C) * 3, u = (i - C) * 3, d = (r < R - 1 ? i + C : i) * 3; ex.set(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]).normalize(); ey.set(P[u] - P[d], P[u + 1] - P[d + 1], P[u + 2] - P[d + 2]).normalize(); ez.crossVectors(ex, ey).normalize(); if (ez.lengthSq() < 0.5) return q.identity(); ey.crossVectors(ez, ex); return q.setFromRotationMatrix(mB.makeBasis(ex, ey, ez)); }

/* ---------------- moving ---------------- */
const HIP = M(), LEG = [M(), M()], SHIN = [M(), M()], SK = [M(), M(), M()], S6 = Array.from({ length: 4 }, () => ({ a: V(), b: V(), r0: 0, r1: 0, side: 0, out: Array.from({ length: C }, V) })), chain = M(), FWD = V(); /* behind, as the hips have it */
/** Once a frame, after the body is posed. G: what it is doing (hair.js, going); W: the wind where it is (hair.js, blowing). */
export function flow(F, st, dt, G_, W) {
  const K = F.drape, b = F.bones, root = F.root; for (const i of [0, 11, 12, 13, 14, 15, 16]) b[i].updateMatrix(); HIP.copy(b[0].matrix); LEG[0].multiplyMatrices(HIP, b[11].matrix); LEG[1].multiplyMatrices(HIP, b[14].matrix);
  root.updateMatrix(); mR.copy(root.matrix).setPosition(0, 0, 0); const calm = !root.visible || F.coarse || dt <= 0; if (K.tips.length) ends(K, F, st, dt, G_, W, calm); if (!K.N) return;
  SK[0].multiplyMatrices(HIP, F.inv[0]); SK[1].multiplyMatrices(LEG[0], F.inv[11]); SK[2].multiplyMatrices(LEG[1], F.inv[14]); const { hang } = K.spec, { N, R, rest, goal: G } = K;
  if (calm) { if (dt > 0 || !K.set) { K.live = false; K.set = true; for (let i = C; i < N; i++) { const E = K.bones[i - C].matrix.elements, h = hang[i]; for (let q = 0; q < 16; q++) E[q] = h[0] * SK[0].elements[q] + h[1] * SK[1].elements[q] + h[2] * SK[2].elements[q]; const x = rest[i * 3], y = rest[i * 3 + 1], z = rest[i * 3 + 2]; for (let r = 0; r < 3; r++) E[12 + r] += E[r] * x + E[4 + r] * y + E[8 + r] * z; K.bones[i - C].matrixWorldNeedsUpdate = true; } } return; }
  for (let i = 0; i < N; i++) { const h = hang[i], o = i * 3, x = rest[o], y = rest[o + 1], z = rest[o + 2]; let a = 0, c = 0, d = 0; for (let k = 0; k < 3; k++) if (h[k]) { const e = SK[k].elements; a += h[k] * (e[0] * x + e[4] * y + e[8] * z + e[12]); c += h[k] * (e[1] * x + e[5] * y + e[9] * z + e[13]); d += h[k] * (e[2] * x + e[6] * y + e[10] * z + e[14]); } G[o] = a; G[o + 1] = c; G[o + 2] = d; }
  const k = F.scale || 1, H = K.world, was = K.was, P = K.p, O = K.q, yaw = root.rotation.y; was.set(H); for (let i = 0; i < N; i++) v1.fromArray(G, i * 3).applyMatrix4(mR).toArray(H, i * 3); if (!K.live) { was.set(H); P.set(H); O.set(H); K.live = true; K.left = STEP; K.yaw = yaw; }
  // a turn has most of it at once; the rest winds it round you and lets it swing back
  { let a = yaw - K.yaw; a -= TAU * Math.round(a / TAU); K.yaw = yaw; a -= clamp(a * 0.4, -0.05, 0.05); if (Math.abs(a) > 1e-5) { const c = Math.cos(a), s = Math.sin(a); for (const A of [P, O]) for (let i = C * 3; i < N * 3; i += 3) { const x = A[i], z = A[i + 2]; A[i] = x * c + z * s; A[i + 2] = z * c - x * s; } } }
  for (let i = C * 3; i < N * 3; i += 3) { O[i] += G_.dx * STEP * 0.7; O[i + 1] += G_.dy * STEP * 0.7; O[i + 2] += G_.dz * STEP * 0.7; }
  for (let s = 0; s < 2; s++) { // the two legs, a thigh and a shin each, and which way is out from them on every side
    const o = s ? 14 : 11, A = S6[s * 2], B = S6[s * 2 + 1]; chain.multiplyMatrices(mR, LEG[s]); SHIN[s].multiplyMatrices(chain, b[o + 1].matrix); A.a.setFromMatrixPosition(chain); A.b.setFromMatrixPosition(SHIN[s]); B.a.copy(A.b); B.b.copy(b[o + 2].position).multiplyScalar(1.12).applyMatrix4(SHIN[s]); A.side = B.side = s ? 1 : -1; A.r0 = K.leg[0] * k; A.r1 = B.r0 = K.leg[1] * k; B.r1 = K.leg[2] * k;
    for (let c = 0; c < C; c++) { A.out[c].set(OUT[c][0], 0, OUT[c][1]).transformDirection(chain); B.out[c].set(OUT[c][0], 0, OUT[c][1]).transformDirection(SHIN[s]); }
  }
  FWD.set(0, 0, 1).transformDirection(HIP).transformDirection(mR); const floor = st.ground === false ? -1e9 : 0.02 * k; K.left = Math.min(K.left + dt, 0.07); const n = Math.min(4, Math.floor(K.left / STEP + 1e-6)); for (let i = 1; i <= n; i++) { K.left -= STEP; K.t += STEP; let X = H; if (i < n) { X = K.mid; const t = i / n; for (let q = 0; q < X.length; q++) X[q] = was[q] + (H[q] - was[q]) * t; } tick(K, F, X, k, st, floor, G_, W); }
  mI.copy(mR).invert(); const L = K.mid; for (let i = 0; i < N; i++) v1.fromArray(i < C ? H : P, i * 3).applyMatrix4(mI).toArray(L, i * 3); for (let i = C; i < N; i++) { const o = K.bones[i - C]; frame(L, i, R, Q1).multiply(K.flat[i]); o.matrix.compose(v2.fromArray(L, i * 3), Q1, ONE); o.matrixWorldNeedsUpdate = true; }
}
/* Lighter than a cloak: it flies up sooner, and it has more of a shape of its own, being cut and not only hung. */
const LOSES = 0.962, FILL = 1.5, STEEP = 0.42; /* how nearly down any part of it must still point: it blows about your knees and never over your head */
function tick(K, F, H, k, st, floor, G, W) {
  const { p: P, q: O, N, R, T, len } = K, h2 = STEP * STEP, t = K.t, wet = st.swim ? 0.86 : LOSES, fall = st.swim ? -1.5 : -9.8 * 1.15, light = 1 - 0.55 * K.heavy, sat = st.sit || st.ride || st.mount || st.pose === "sitGround" || st.pose === "kneel", under = !!F.cape;
  for (let r = 1; r < R; r++) for (let c = 0; c < C; c++) {
    const i = r * C + c, o = i * 3, vx = (P[o] - O[o]) / STEP, vy = (P[o + 1] - O[o + 1]) / STEP, vz = (P[o + 2] - O[o + 2]) / STEP, l = (r * C + (c + C - 1) % C) * 3, m = (r * C + (c + 1) % C) * 3, u = (i - C) * 3, d = (r < R - 1 ? i + C : i) * 3;
    ex.set(P[m] - P[l], P[m + 1] - P[l + 1], P[m + 2] - P[l + 2]); ey.set(P[u] - P[d], P[u + 1] - P[d + 1], P[u + 2] - P[d + 2]); ez.crossVectors(ex, ey).normalize(); if (ez.x * ex.z - ez.z * ex.x < 0) ez.negate(); // out of the ring
    const gust = 1 + 0.4 * Math.sin(t * 2.9 + c * 1.26 - r * 0.8), ax = G.ax + W.x * gust - vx, ay = G.ay * 0.8 - vy, az = G.az + W.z * gust - vz, hit = clamp(ax * ez.x + ay * ez.y + az * ez.z, -10, 10), sp = Math.min(10, Math.hypot(ax, ay, az)), rip = Math.sin(t * (5 + sp * 0.8) - r * 1.3 + c * 1.9) * sp * 0.13 * (r / R), push = (hit * 2.6 + rip + Math.max(0, G.ay) * FILL * (1 - 0.5 * r / R)) * light, drag = 0.35 * light;
    const gx = ez.x * push + ax * drag, gy = ez.y * push + ay * drag + fall, gz = ez.z * push + az * drag, nx = P[o] + (P[o] - O[o]) * wet + gx * h2, ny = P[o + 1] + (P[o + 1] - O[o + 1]) * wet + gy * h2, nz = P[o + 2] + (P[o + 2] - O[o + 2]) * wet + gz * h2; O[o] = P[o]; O[o + 1] = P[o + 1]; O[o + 2] = P[o + 2]; P[o] = nx; P[o + 1] = ny; P[o + 2] = nz;
  }
  // as it was cut, a little, and the less the further down; sat down, it goes with the lap; behind, under a cloak, the cloak lies on it
  for (let i = 0; i < N; i++) { const r = (i / C) | 0, o = i * 3, w = r === 0 ? 1 : Math.max(sat ? 0.3 : st.swim ? 0.14 : 0, (R < 4 ? 0.025 : 0.06) / (r * r) + 0.006 + 0.05 * K.heavy, under && OUT[i % C][1] > 0.2 ? 0.14 : 0); for (let j = 0; j < 3; j++) { const q = (H[o + j] - P[o + j]) * w; P[o + j] += q; O[o + j] += q * 0.8; } }
  for (let n = 0; n < 4; n++) {
    for (let e = 0; e < T.length; e++) { const A = T[e][0] * 3, B = T[e][1] * 3, s = T[e][2], x = P[B] - P[A], y = P[B + 1] - P[A + 1], z = P[B + 2] - P[A + 2], d = Math.sqrt(x * x + y * y + z * z) || 1e-6, l = len[e] * k, want = d < l * T[e][3] ? l * T[e][3] : d > l * T[e][4] ? l * T[e][4] : 0; if (!want) continue; const f = (d - want) / d * s, fa = A < C * 3 ? 0 : B < C * 3 ? f : f / 2, fb = B < C * 3 ? 0 : A < C * 3 ? f : f / 2; P[A] += x * fa; P[A + 1] += y * fa; P[A + 2] += z * fa; P[B] -= x * fb; P[B + 1] -= y * fb; P[B + 2] -= z * fb; }
    if (n === 1) for (let i = C; i < N; i++) legs(P, O, i - C, k, K);
  }
  // down from the one above it, never too steeply out nor too far
  const e = HIP.elements; v2.set(-e[4], -e[5], -e[6]).transformDirection(mR); if (v2.y > -0.5) v2.set(0, -1, 0);
  if (!sat) for (let i = C; i < N; i++) {
    const o = i * 3, u = o - C * 3; let x = P[o] - P[u], y = P[o + 1] - P[u + 1], z = P[o + 2] - P[u + 2]; const d = Math.sqrt(x * x + y * y + z * z) || 1e-6, goal = Math.hypot(H[o] - H[u], H[o + 1] - H[u + 1], H[o + 2] - H[u + 2]) * 1.2, dn = (x * v2.x + y * v2.y + z * v2.z) / d, had = ((H[o] - H[u]) * v2.x + (H[o + 1] - H[u + 1]) * v2.y + (H[o + 2] - H[u + 2]) * v2.z) / (goal / 1.2 || 1), least = K.on[i] > 0.1 ? -1 : Math.min(STEEP, had); K.on[i] *= 0.85;
    let f = d > goal ? goal / d : 1; if (dn < least) { const a = (least - dn) * d; x += v2.x * a; y += v2.y * a; z += v2.z * a; f = Math.min(d, goal) / Math.hypot(x, y, z); } else if (f === 1) continue; const X = P[u] + x * f, Y = P[u + 1] + y * f, Z = P[u + 2] + z * f; O[o] += (X - P[o]) * 0.9; O[o + 1] += (Y - P[o + 1]) * 0.9; O[o + 2] += (Z - P[o + 2]) * 0.9; P[o] = X; P[o + 1] = Y; P[o + 2] = Z;
  }
  // a thigh that comes forward takes the front of it along: no nearer the leg there than it would be if it were sewn to it
  for (let q = 0; q < 4; q += 2) { const s = S6[q], l = 1 / (Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y, s.b.z - s.a.z) || 1), up = clamp((-((s.b.x - s.a.x) * FWD.x + (s.b.y - s.a.y) * FWD.y + (s.b.z - s.a.z) * FWD.z) * l - 0.08) * 4, 0, 1); if (up > 0) for (let i = C; i < N; i++) { const c = i % C; if (OUT[c][1] > -0.2 || OUT[c][0] * s.side < 0) continue; const o = i * 3, n = s.out[c], d = ((H[o] - P[o]) * n.x + (H[o + 1] - P[o + 1]) * n.y + (H[o + 2] - P[o + 2]) * n.z) * up; if (d <= 0) continue; K.on[i] = 1; P[o] += n.x * d; P[o + 1] += n.y * d; P[o + 2] += n.z * d; O[o] += n.x * d * 0.9; O[o + 1] += n.y * d * 0.9; O[o + 2] += n.z * d * 0.9; } }
  for (let n = 0; n < 2; n++) for (let a = 0; a < K.ask.length; a++) legs(P, O, a, k, K); // the last word is the legs'
  for (let i = C; i < N; i++) { const o = i * 3, u = o - C * 3, x = P[o] - P[u], y = P[o + 1] - P[u + 1], z = P[o + 2] - P[u + 2], d = Math.sqrt(x * x + y * y + z * z), l = K.down[i] * k * 1.3; if (d > l) { const f = l / d - 1; P[o] += x * f; P[o + 1] += y * f; P[o + 2] += z * f; O[o] += x * f; O[o + 1] += y * f; O[o + 2] += z * f; } } // but cloth is only so long
  // under a cloak it goes back no further than it was cut to: that is what the cloak was measured on (cape.js, gauge), and lies on
  if (under) for (let i = C; i < N; i++) { const z = OUT[i % C][1]; if (z < -0.35) continue; const o = i * 3, d = (P[o] - H[o]) * FWD.x + (P[o + 1] - H[o + 1]) * FWD.y + (P[o + 2] - H[o + 2]) * FWD.z + 0.012 * k; if (d <= 0) continue; P[o] -= FWD.x * d; P[o + 1] -= FWD.y * d; P[o + 2] -= FWD.z * d; O[o] -= FWD.x * d; O[o + 1] -= FWD.y * d; O[o + 2] -= FWD.z * d; }
  for (let i = C; i < N; i++) if (P[i * 3 + 1] < floor) P[i * 3 + 1] = floor;
}
const MIDX = Array.from({ length: C }, (_, c) => [Math.cos((c + 0.5) / C * TAU), Math.sin((c + 0.5) / C * TAU)]);
/** The middle of the points of one asking (asked) put out of the legs: out by the side of them it is on, whichever way it came in. */
function legs(P, O, at, k, K) {
  const A = K.ask[at], n = A.length, c = A[0] % C, half = n > 1 && A[1] % C !== c, [side, rear] = half ? MIDX[c] : OUT[c]; let x = 0, y = 0, z = 0, free = 0; const on = K.on; for (const i of A) { x += P[i * 3]; y += P[i * 3 + 1]; z += P[i * 3 + 2]; if (i >= C) free++; } x /= n; y /= n; z /= n; let X = 0, Y = 0, Z = 0;
  for (let q = 0; q < 4; q++) {
    const s = S6[q]; if (side * s.side < -0.4) continue; const ax = s.b.x - s.a.x, ay = s.b.y - s.a.y, az = s.b.z - s.a.z, px = x + X - s.a.x, py = y + Y - s.a.y, pz = z + Z - s.a.z, t = clamp((px * ax + py * ay + pz * az) / (ax * ax + ay * ay + az * az), 0, 1), dx = px - ax * t, dy = py - ay * t, dz = pz - az * t, r = s.r0 + (s.r1 - s.r0) * t + K.room[at * 4 + q] * k, d2 = dx * dx + dy * dy + dz * dz; if (d2 >= r * r) continue;
    const c2 = half ? (c + 1) % C : c, w1 = S6[q & 2].out[c], w2 = S6[q & 2].out[c2], bx = (w1.x + w2.x) / 2, by = (w1.y + w2.y) / 2, bz = (w1.z + w2.z) / 2, along = (bx * ax + by * ay + bz * az) / Math.sqrt(ax * ax + ay * ay + az * az); for (const i of A) on[i] = 1;
    if (q & 1 && rear > 0.1 && along > 0.45) { const m = Math.min(0.09 * k, (1 - t) * Math.sqrt(ax * ax + ay * ay + az * az) * along + r * 0.6); X += bx * m; Y += by * m; Z += bz * m; continue; } // a heel kicked up behind: the cloth goes back over the end of it and does not climb the shin
    const o = s.out[c], p = s.out[c2], l = Math.sqrt(d2) || 1e-6; let ux = (o.x + p.x) * 0.35 + dx / l * 0.3, uy = (o.y + p.y) * 0.35 + dy / l * 0.3, uz = (o.z + p.z) * 0.35 + dz / l * 0.3; const u = Math.hypot(ux, uy, uz) || 1; ux /= u; uy /= u; uz /= u; const w = dx * ux + dy * uy + dz * uz, m = Math.min(0.09 * k, Math.sqrt(Math.max(0, w * w + r * r - d2)) - w); X += ux * m; Y += uy * m; Z += uz * m;
  }
  if (!X && !Y && !Z) return; const f = n / free; for (const i of A) { if (i < C) continue; const e = i * 3; P[e] += X * f; P[e + 1] += Y * f; P[e + 2] += Z * f; O[e] += X * f * 0.85; O[e + 1] += Y * f * 0.85; O[e + 2] += Z * f * 0.85; }
}
/* Sleeves and hoods. The end of a wide sleeve is a hoop, and an arm goes through it: it can hang to one side of the arm, or trail, as far as it is wide and no further. */
const at = M(), off = V(), axis = V(), UPTO = { 6: [0, 1, 2, 5, 6], 9: [0, 1, 2, 8, 9], 4: [0, 1, 2, 3, 4], 2: [0, 1, 2] /* the ends of a scarf hang from between the shoulders */ };
function ends(K, F, st, dt, G, W, calm) {
  const k = F.scale || 1; K.tips.forEach((e, i) => {
    const o = K.bones[K.N ? K.N - C + i : i]; at.identity(); for (const q of UPTO[e.e.bone]) { F.bones[q].updateMatrix(); at.multiply(F.bones[q].matrix); } v1.copy(e.at).sub(v2.setFromMatrixPosition(mB.copy(F.inv[e.e.bone]).invert())).applyMatrix4(at); axis.copy(v1).sub(v2.setFromMatrixPosition(at)).normalize(); v1.applyMatrix4(mR); axis.transformDirection(mR); at.multiply(F.inv[e.e.bone]);
    if (calm) { e.live = false; e.o.set(0, 0, 0); } else {
      if (!e.live) { e.live = true; e.p.copy(v1); e.v.set(0, 0, 0); e.o.set(0, 0, 0); } const n = Math.min(3, Math.max(1, Math.round(dt / STEP))), h = Math.min(dt, 0.05) / n; off.copy(v1).sub(e.p).multiplyScalar(1 / Math.max(dt, 1e-3)); e.p.copy(v1); if (off.length() > 14) off.setLength(14); // how fast the arm is going, in your own room
      for (let q = 0; q < n; q++) { v2.set(G.ax + W.x - off.x - e.v.x, G.ay * 0.6 - off.y - e.v.y, G.az + W.z - off.z - e.v.z).multiplyScalar(2.6); v2.y -= 7.5; v2.addScaledVector(e.o, -115).addScaledVector(e.v, -5); e.v.addScaledVector(v2, h); e.o.addScaledVector(e.v, h); const a = e.o.dot(axis); e.o.addScaledVector(axis, -a * 0.6); const l = e.o.length(), most = e.e.most * k; if (l > most) { e.o.multiplyScalar(most / l); const d = e.v.dot(e.o) / (most * most); if (d > 0) e.v.addScaledVector(e.o, -d); } }
    }
    off.copy(e.o).applyMatrix4(mI.copy(mR).invert()); o.matrix.makeTranslation(off.x, off.y, off.z).multiply(at); o.matrixWorldNeedsUpdate = true;
  });
}
/** For the checks: how far the worst thread down is from its length, and whether every number is one. */
export function strain(F) { const K = F.drape; if (!K || !K.live) return null; let w = 0, ok = true; K.T.forEach(([a, b, s], e) => { if (s < 1) return; const d = Math.hypot(...[0, 1, 2].map((j) => K.p[a * 3 + j] - K.p[b * 3 + j])) / (K.len[e] * (F.scale || 1)); w = Math.max(w, Math.abs(d - 1)); if (!Number.isFinite(d)) ok = false; }); return { worst: w, ok }; }
