/* cape.js — a cloak that is cloth: hung from the shoulders, it falls, swings, catches the wind and lies along your back.
 *
 * What was here before was three pendulums, one under the other, so a cloak moved as a board on hinges does: all of its
 * width at once. pose.js still works those out, because they know what a cloak means to do (open into wings, lie along a
 * swimmer); here they are only where the cloth would like to be. The cloth itself is a net of points, C across and R down.
 * Each remembers where it was a moment ago, so it goes on going that way; falls; is pushed by whatever air goes past it, the
 * harder the squarer it stands to it; and is kept from stretching by its neighbours. The top row is sewn to the shoulders.
 * Each point is a bone, so the drawing, the ink and the shadow all follow with nothing sent to the card but their matrices.
 *
 * What it lies on is what is worn, and not a guess at it. There used to be thirteen balls, the same for a wizard in skirts
 * and a knight in plate. Now each bone is measured once, when somebody dresses: how far out the flesh, coat and steel on it
 * go, all the way round and all the way down (gauge). A put-away weapon is measured from the side the cloth lies on, as a
 * landscape (pitch), with its sides sloped off, so that cloth over it is a tent and has no cliff to jitter on.
 *
 * What is slung on the back (a bow, a staff, a great blade, a shield) is worn over the cloak, as anybody would who has to get at it, and the cloth is held down under it and
 * comes out free on either side. It used to go under, and a cloak over a bow is a tent with a bow in it. What hangs at the hip is still inside of it.
 *
 * It runs in a room that goes where you go but does not turn with you (hair.js, going), so that a change of pace throws it and a train does not; and a turn takes half of it along, so
 * that it wraps round you and does not wring. Somebody far off, or not on screen, wears the pendulums. */
import * as THREE from "three"; import { clamp } from "./util.js";

const C = 7, R = 7, N = C * R, ROW = [0, 0.13, 0.28, 0.45, 0.63, 0.81, 1], COL = [-1, -2 / 3, -1 / 3, 0, 1 / 3, 2 / 3, 1], FIRST = 22, OLD = [2, 17, 18, 19], STEP = 1 / 60;
const V = () => new THREE.Vector3(), M = () => new THREE.Matrix4(), v1 = V(), v2 = V(), v3 = V(), ex = V(), ey = V(), ez = V(), mR = M(), mI = M(), mB = M(), Q1 = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1), CH = Array.from({ length: 22 }, M);

/**
 * Sew the sheet to the net. sheet(u, v) is where it hangs, cut for the one body the tailor cuts for; let(p, b) lets a point out as the rest
 * was let out. uv(x, y) finds a corner's place on the sheet; corners from..to of g are the sheet and what is written on it.
 */
export function sew(g, from, to, sheet, let_, uv) {
  const rest = new Float32Array(N * 3), hang = []; for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const q = sheet(COL[c], ROW[r]), p = let_(q.p.slice(), q.b); rest.set(p, (r * C + c) * 3); hang.push([OLD.indexOf(q.b[0]), OLD.indexOf(q.b[1]), q.b[2]]); }
  const near = (T, x) => { let i = 0; while (i < T.length - 2 && T[i + 1] < x) i++; return [i, clamp((x - T[i]) / (T[i + 1] - T[i]), 0, 1)]; };
  for (let k = from; k < to; k++) { const [u, v] = uv[k - from], [c, s] = near(COL, u), [r, t] = near(ROW, v), a = FIRST + r * C + c, o = k * 4; g.si[o] = a; g.si[o + 1] = a + 1; g.si[o + 2] = a + C; g.si[o + 3] = a + C + 1; g.sw[o] = (1 - s) * (1 - t); g.sw[o + 1] = s * (1 - t); g.sw[o + 2] = (1 - s) * t; g.sw[o + 3] = s * t; }
  const drop = new Float32Array(N); for (let i = C; i < N; i++) drop[i] = Math.hypot(rest[i * 3] - rest[(i - C) * 3], rest[i * 3 + 1] - rest[(i - C) * 3 + 1], rest[i * 3 + 2] - rest[(i - C) * 3 + 2]); return { rest, hang, drop };
}
/* The net's threads: [a, b, how stiff]. Along, down, across the corners, and over one, which is what keeps a fold round. */
const THREADS = []; { const add = (r, c, r2, c2, k) => { if (r2 < R && c2 >= 0 && c2 < C) THREADS.push([r * C + c, r2 * C + c2, k]); }; for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { add(r, c, r + 1, c, 1); add(r, c, r, c + 1, 0.9); add(r, c, r + 1, c + 1, 0.35); add(r, c, r + 1, c - 1, 0.35); add(r, c, r + 2, c, 0.27); add(r, c, r, c + 2, 0.29); /* these two only push: under 0.3 a thread never pulls */ } }

const TA = Uint8Array.from(THREADS, (t) => t[0]), TB = Uint8Array.from(THREADS, (t) => t[1]), TS = Float64Array.from(THREADS, (t) => t[2]), WANT = new Float64Array(THREADS.length);
/** Give a figure the bones its cloak hangs on, or take them back. Gives the skeleton to draw the cloth with. */
export function wear(F, net) {
  shed(F); const K = { net, bones: [], /* the net, from your feet and square to the world */ p: new Float32Array(N * 3), q: new Float32Array(N * 3), goal: new Float32Array(N * 3), len: THREADS.map(([a, b]) => { const o = net.rest; return Math.hypot(o[a * 3] - o[b * 3], o[a * 3 + 1] - o[b * 3 + 1], o[a * 3 + 2] - o[b * 3 + 2]); }), held: new Float32Array(N) /* how fast each point is held under what is slung over it */, live: false, left: 0, yaw: 0, t: Math.random() * 9, flat: [], inv: [], shape: null, over: { R: { of: null, e: 0 }, L: { of: null, e: 0 } } };
  for (let i = 0; i < N; i++) { const b = new THREE.Bone(); b.matrixAutoUpdate = false; F.root.add(b); K.bones.push(b); v1.fromArray(net.rest, i * 3); K.inv.push(M().makeTranslation(-v1.x, -v1.y, -v1.z)); b.matrix.makeTranslation(v1.x, v1.y, v1.z); }
  for (let i = 0; i < N; i++) K.flat.push(frame(net.rest, i, new THREE.Quaternion()).invert()); K.sk = new THREE.Skeleton([...F.bones, ...K.bones], [...F.inv, ...K.inv]); F.cape = K; return K.sk;
}
/** More bones for the same skeleton: whatever else the tailor's work hangs on. */
export function also(F, bones, inv) { const K = F.cape, o = K.sk; K.sk = new THREE.Skeleton([...o.bones, ...bones], [...o.boneInverses, ...inv]); o.dispose(); return K.sk; }
export function shed(F) { const K = F.cape; if (!K) return; for (const b of K.bones) F.root.remove(b); K.sk.dispose(); F.cape = null; }

/** Which way the cloth faces at point i: along, down, and out. */
function frame(P, i, q) {
  const c = i % C, r = (i / C) | 0, a = (c ? i - 1 : i) * 3, b = (c < C - 1 ? i + 1 : i) * 3, u = (r ? i - C : i) * 3, d = (r < R - 1 ? i + C : i) * 3;
  ex.set(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]).normalize(); ey.set(P[u] - P[d], P[u + 1] - P[d + 1], P[u + 2] - P[d + 2]).normalize(); ez.crossVectors(ex, ey).normalize(); if (ez.lengthSq() < 0.5) return q.identity(); ey.crossVectors(ez, ex); return q.setFromRotationMatrix(mB.makeBasis(ex, ey, ez));
}
/* ---------------- what it lies on ---------------- */
/* Every bone it could meet. The trunk's back is behind it, a limb's is whichever side of the limb is towards that. */
const LIMBS = [0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16], NY = 9, NA = 16, HAIR = 20;
/** Round something, 0..NA: an angle's cheaper cousin, for asking a thousand times a frame. */
const round = (x, z) => { const s = Math.abs(x) + Math.abs(z) || 1e-6, t = z / s; return (x >= 0 ? 1 + t : 3 - t) * (NA / 4); };
/** How far out whatever is worn stands from each bone: rows down the bone, places round it. Read from the shapes that are drawn, so a skirt, a pauldron, a belly and a dial are all in it. Every corner is
    asked where it is, and the few long triangles (a skirt is cut from them) along their middles too: a few milliseconds, once for each time somebody dresses. */
function gauge(F) {
  const S = F.bones.map(() => null), J = [0, 0, 0], p = [0, 0, 0, 0, 0, 0, 0, 0, 0]; for (const b of LIMBS) S[b] = { b, lo: 1e9, hi: -1e9, far: 0, r: new Float32Array((NY + 1) * NA) };
  const bin = (s, x, y, z) => { const d = Math.sqrt(x * x + z * z), o = Math.round((y - s.lo) / s.dy) * NA + Math.round(round(x, z)) % NA; if (d > s.r[o]) s.r[o] = d; if (d > s.far) s.far = d; };
  for (let pass = 0; pass < 2; pass++) {
    for (const m of F.parts) {
      if (m.userData.ink || !m.isSkinnedMesh) continue; const g = m.geometry, sk = m.skeleton, A = g.attributes, P = A.position.array, was = g.userData.was, I = was ? was.j : A.skinIndex.array, W = was ? { array: was.w } : A.skinWeight, w = W.array, one = W.normalized ? 1 / (w instanceof Uint8Array ? 255 : 65535) : 1, least = 0.34 / one, ix = g.index.array, n = g.userData.full || ix.length, own = sk === F.skeleton || F.cape && sk === F.cape.sk, /* fingers have bones of their own, and are part of the hand they are on */ to = sk.bones.map((o, i) => (i < HAIR ? S[i] : !own && i >= FIRST && o.parent ? S[F.bones.indexOf(o.parent)] : null)), into = sk.bones.map((o, i) => { if (own || i < FIRST) return sk.boneInverses[i].elements; o.updateMatrix(); return o.matrix.clone().multiply(sk.boneInverses[i]).elements; }); let end = A.position.count; if (F.cape && sk === F.cape.sk) { let q = 0; while (q < end && I[q * 4] < FIRST) q++; end = q; } /* `was`: a skirt by the bones it is over, and not by its own net (drape.js) */ // the cloak is the last thing the tailor makes, and does not lie on itself
      for (let i = 0; i < end; i++) for (let k = i * 4; k < i * 4 + 4; k++) { const s = w[k] >= least && to[I[k]]; if (!s) continue; const e = into[I[k]], x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], Y = e[1] * x + e[5] * y + e[9] * z + e[13]; if (!pass) { if (Y < s.lo) s.lo = Y; if (Y > s.hi) s.hi = Y; } else bin(s, e[0] * x + e[4] * y + e[8] * z + e[12], Y, e[2] * x + e[6] * y + e[10] * z + e[14]); }
      if (pass) for (let t = 0; t < n; t += 3) {
        const a = ix[t], b = ix[t + 1], c = ix[t + 2]; if (a >= end || b >= end || c >= end) continue; const l2 = Math.max((P[a * 3] - P[b * 3]) ** 2 + (P[a * 3 + 1] - P[b * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[b * 3 + 2]) ** 2, (P[b * 3] - P[c * 3]) ** 2 + (P[b * 3 + 1] - P[c * 3 + 1]) ** 2 + (P[b * 3 + 2] - P[c * 3 + 2]) ** 2, (P[a * 3] - P[c * 3]) ** 2 + (P[a * 3 + 1] - P[c * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[c * 3 + 2]) ** 2); if (l2 < 0.0036) continue;
        const h = Math.min(8, Math.ceil(Math.sqrt(l2) / 0.035)); J[0] = a; J[1] = b; J[2] = c; for (let k = a * 4; k < a * 4 + 4; k++) { const s = w[k] >= least && to[I[k]]; if (!s) continue; const e = into[I[k]]; for (let i = 0; i < 3; i++) { const o = J[i] * 3, x = P[o], y = P[o + 1], z = P[o + 2]; for (let r = 0; r < 3; r++) p[i * 3 + r] = e[r] * x + e[4 + r] * y + e[8 + r] * z + e[12 + r]; }
          for (let i = 0; i <= h; i++) for (let j = 0; j <= h - i; j++) { const u = i / h, v = j / h, q = 1 - u - v, y = p[1] * u + p[4] * v + p[7] * q; if (y >= s.lo && y <= s.hi) bin(s, p[0] * u + p[3] * v + p[6] * q, y, p[2] * u + p[5] * v + p[8] * q); } }
      }
    }
    if (!pass) for (const s of S) if (s) { if (s.hi < s.lo) S[s.b] = null; else /* `to` still holds it, and nothing is ever put in it */ s.dy = Math.max(1e-3, (s.hi - s.lo) / NY); }
  }
  for (const s of S) {
    if (!s) continue; const r = s.r;
    // nothing found at a place is not nothing there: from its neighbours
    for (let v = 0; v <= NY; v++) for (let a = 0, w = r.slice(v * NA, v * NA + NA); a < NA; a++) if (!w[a]) { let i = 1, j = 1; while (i < NA && !w[(a + i) % NA]) i++; while (j < NA && !w[(a - j + NA) % NA]) j++; r[v * NA + a] = i < NA ? (w[(a + i) % NA] * j + w[(a - j + NA) % NA] * i) / (i + j) : 0; }
    for (let v = 0; v <= NY; v++) for (let a = 0; a < NA; a++) if (!r[v * NA + a]) { let i = v, j = v; while (i > 0 && !r[i * NA + a]) i--; while (j < NY && !r[j * NA + a]) j++; r[v * NA + a] = Math.min(r[i * NA + a] || 9, r[j * NA + a] || 9) % 9; }
    s.mid = (s.lo + s.hi) / 2; s.big = Math.hypot(s.far, (s.hi - s.lo) / 2) + 0.05;
  }
  return S;
}
/** How far out s goes at this height and side. */
function reach(s, x, y, z) { let v = (y - s.lo) / s.dy, u = round(x, z); v = v < 0 ? 0 : v > NY - 1e-3 ? NY - 1e-3 : v; if (u >= NA) u -= NA; const i = v | 0, f = v - i, a = u | 0, b = a + 1 === NA ? 0 : a + 1, g = u - a, r = s.r, o = i * NA; return (r[o + a] * (1 - g) + r[o + b] * g) * (1 - f) + (r[o + NA + a] * (1 - g) + r[o + NA + b] * g) * f; }

const CELL = 0.04, SLOPE = 1.25, LOW = -9;
/** Its near side and its far side, looked at from behind (or from the middle), a square at a time. */
function raster(m, bone) {
  m.updateMatrix(); const T = [], at = M(); m.traverse((o) => { if (!o.isMesh) return; const g = o.geometry, P = g.attributes.position, ix = g.index && g.index.array, n = ix ? g.userData.full || ix.length : P.count; at.copy(m.matrix); if (o !== m) { o.updateMatrix(); at.multiply(o.matrix); } for (let i = 0; i < n; i++) { v1.fromBufferAttribute(P, ix ? ix[i] : i).applyMatrix4(at); T.push(v1.x, v1.y, v1.z); } });
  const lo = [9, 9, 9], hi = [-9, -9, -9]; for (let i = 0; i < T.length; i++) { const c = i % 3; if (T[i] < lo[c]) lo[c] = T[i]; if (T[i] > hi[c]) hi[c] = T[i]; }
  const side = bone === 0 && hi[2] - lo[2] > 0.4 && hi[2] > 0.25 ? (lo[0] + hi[0] < 0 ? 1 : -1) : 0, U = side ? 2 : 0, pad = bone === 2 ? 0.3 : 0.2, u0 = lo[U] - pad, v0 = lo[1] - pad, nu = Math.ceil((hi[U] + pad - u0) / CELL) + 1, nv = Math.ceil((hi[1] + pad - v0) / CELL) + 1, h = new Float32Array(nu * nv).fill(LOW), under = side ? null : new Float32Array(nu * nv).fill(9);
  for (let t = 0; t < T.length; t += 9) { const l = Math.max(Math.hypot(T[t] - T[t + 3], T[t + 1] - T[t + 4], T[t + 2] - T[t + 5]), Math.hypot(T[t + 3] - T[t + 6], T[t + 4] - T[t + 7], T[t + 5] - T[t + 8]), Math.hypot(T[t] - T[t + 6], T[t + 1] - T[t + 7], T[t + 2] - T[t + 8])), n = Math.min(40, Math.ceil(l / (CELL * 0.8))) || 1; for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const a = i / n, b = j / n, c = 1 - a - b, q = (o) => T[t + o] * a + T[t + 3 + o] * b + T[t + 6 + o] * c, z = side ? side * q(0) : q(2), o = Math.round((q(1) - v0) / CELL) * nu + Math.round((q(U) - u0) / CELL); if (z > h[o]) h[o] = z; if (under && z < under[o]) under[o] = z; } }
  return { side, u0, v0, nu, nv, h, under };
}
/** A thing hung on somebody, as a landscape: how far it stands out, over a grid. What is on the back lies over the cloth (strap), and the landscape is its underside, rising away on
    every side of it. A small thing at the hip the cloth goes over. A blade that stands out behind from the hip would hold a cloak up like a tail; there it is looked at from the middle, and the cloth
    hangs inside of it. Gives { bone, strap, side, u0, v0, nu, nv, h, home (where it hung, undone) }. */
const ROOM = 0.064; /* between the back and what is slung on it, for a cloak and its folds */
function pitch(F, K, m) {
  const bone = F.bones.indexOf(m.parent), strap = bone === 2; let R_ = raster(m, bone);
  // what hangs on the back lies along the back, whatever the back has on: its foot goes out over a skirt, and it is as near as a cloak lets it be
  if (strap && K.shape) {
    const { u0, v0, nu, nv, under } = R_, O = F.inv[2].elements, at = []; for (let v = 0; v < nv; v++) for (let u = 0; u < nu; u++) { if (under[v * nu + u] > 8) continue; const x = u0 + u * CELL, y = v0 + v * CELL; let far = -9; for (const b of [0, 1, 2, 4, 11, 14]) { const s = K.shape[b]; if (!s) continue; const I = F.inv[b].elements, X = x - O[12] + I[12], Y = y - O[13] + I[13], dz = I[14] - O[14]; if (Y < s.lo || Y > s.hi) continue; for (let z = 0.5; z > 0.04 && z > far; z -= 0.01) { const Z = z + dz, r = reach(s, X, Y, Z); if (X * X + Z * Z < r * r) { far = z; break; } } } if (far > 0) at.push([y, under[v * nu + u] - far]); }
    let best = null; if (at.length) for (let t = -0.12; t <= 0.36; t += 0.04) { let gap = 9, sum = 0; for (const [y, z] of at) { const g = z + (m.position.y - y) * Math.tan(t); if (g < gap) gap = g; sum += g; } sum = sum / at.length - gap + Math.abs(t) * 0.12; if (!best || sum < best.sum - 1e-4) best = { t, gap, sum }; }
    if (best) { m.quaternion.premultiply(Q1.setFromAxisAngle(ex.set(1, 0, 0), -best.t)); if (m.userData.hung) m.userData.hung = m.quaternion.clone(); m.position.z -= clamp(best.gap - ROOM, -0.2, 0.25); m.updateMatrix(); R_ = raster(m, bone); }
  }
  const { side, u0, v0, nu, nv, h, under } = R_; if (strap) for (let i = 0; i < h.length; i++) h[i] = under[i] > 8 ? LOW : -under[i];
  // and slope it off, there and back
  const a = CELL * SLOPE, d = a * Math.SQRT2, from = (i, u, v, x, y, c) => { const X = u + x, Y = v + y; if (X >= 0 && X < nu && Y >= 0 && Y < nv) { const q = h[Y * nu + X] - c; if (q > h[i]) h[i] = q; } };
  for (let v = 0; v < nv; v++) for (let u = 0; u < nu; u++) { const i = v * nu + u; from(i, u, v, -1, 0, a); from(i, u, v, 0, -1, a); from(i, u, v, -1, -1, d); from(i, u, v, 1, -1, d); } for (let v = nv - 1; v >= 0; v--) for (let u = nu - 1; u >= 0; u--) { const i = v * nu + u; from(i, u, v, 1, 0, a); from(i, u, v, 0, 1, a); from(i, u, v, 1, 1, d); from(i, u, v, -1, 1, d); }
  return { bone, strap, need: 0, side, u0, v0, nu, nv, h, home: m.matrix.clone().invert() };
}

/* Those near enough to matter this frame, and each one's own room: IN[i] into it, OUT[i] back. */
const IN = Array.from({ length: LIMBS.length + 2 }, M), OUT = IN.map(M), WHO = IN.map(() => null), BX = new Float64Array(IN.length), BZ = new Float64Array(IN.length), EASE = new Float64Array(IN.length); let count = 0, straps = 0, limbs = 0; const HIP = M(), HIPO = M();
function near(F, K, dt, open, slack) {
  if (!K.shape) K.shape = gauge(F); count = 0; let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; const P = K.p, k = F.scale || 1; for (let i = 0; i < N * 3; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  HIPO.multiplyMatrices(mR, CH[0]); HIP.copy(HIPO).invert();
  slung(F, K, dt, slack, true); straps = count;
  for (const b of LIMBS) {
    const s = K.shape[b]; if (!s) continue; if (b === 4) { const a = CH[4].elements, c = CH[2].elements; if (a[4] * c[4] + a[5] * c[5] + a[6] * c[6] < 0.8) continue; } /* thrown back, a head (and its plume) lies on the collar and not under it */ const o = OUT[count].multiplyMatrices(mR, CH[b]); v1.set(0, s.mid, 0).applyMatrix4(o); const r = (s.big + 0.15) * k; if (v1.x + r < x0 || v1.x - r > x1 || v1.y + r < y0 || v1.y - r > y1 || v1.z + r < z0 || v1.z - r > z1) continue;
    // which way is out by the back, from in here; none at all, for a limb that itself lies that way
    const T = CH[b < 3 ? b : b > 10 ? 0 : 2].elements, E = CH[b].elements; BX[count] = T[8] * E[0] + T[9] * E[1] + T[10] * E[2]; BZ[count] = T[8] * E[8] + T[9] * E[9] + T[10] * E[10]; { const l = Math.hypot(BX[count], BZ[count]), f = Math.min(1 / (l || 1), 3); BX[count] *= f; BZ[count] *= f; } IN[count].copy(o).invert(); WHO[count++] = s;
  }
  limbs = count; slung(F, K, dt, open, false); K.fresh = false;
}
/** What is put away, and where. The straps are asked before the limbs, so that between a back and a bow it is the back that has the last word. */
function slung(F, K, dt, open, strap) {
  for (const side in K.over) { const o = K.over[side], m = F.hold[side], hung = m && m.visible && m.userData.hung || null; if (o.of !== hung) { o.of = hung; o.e = K.fresh ? 1 : 0; o.t = hung ? pitch(F, K, m) : null; if (hung) o.of = m.userData.hung; o.z = m.position.z; o.out = 0; } if (!o.t || o.t.strap !== strap) continue; o.e = Math.min(1, o.e + dt / 0.2); if (strap) { /* it lies on the cloth, and the cloth on you: it is lifted as far as they need, and settles again */ o.out = clamp(o.out + (o.t.need > 0.004 ? (o.t.need - 0.004) * 9 : -0.06) * dt, 0, 0.16); o.t.need = 0; m.position.z = o.z + o.out; } m.updateMatrix(); /* it swings a little */ OUT[count].multiplyMatrices(mR, CH[o.t.bone]).multiply(m.matrix).multiply(o.t.home); IN[count].copy(OUT[count]).invert(); EASE[count] = (1 - o.e * o.e * (3 - 2 * o.e)) * 0.3 + (o.t.side ? open * 0.6 : strap ? open : 0); WHO[count++] = o.t; }
}
/* Asked not only of the points but between them, or a scabbard would go through where the net is open: [how many, which]. */
const ASK = []; for (let r = 1; r < R; r++) for (let c = 0; c < C; c++) { const i = r * C + c; ASK.push([i]); } for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const i = r * C + c; if (r && c < C - 1) ASK.push([i, i + 1]); if (r < R - 1) ASK.push([i, i + C]); if (r < R - 1 && c < C - 1) ASK.push([i, i + 1, i + C, i + C + 1]); }
/* How far off it lies: the folds between the points hang inside of them. By the shoulders it is close, to go in under the collar. */
const OFF = ASK.map((A) => (A[0] < C ? 0 : A.length === 1 && A[0] < C * 2 ? 0.006 : 0.026));
function keep(K, P, O, floor, asks) {
  const H = HIP.elements, HO = HIPO.elements;
  for (let a = 0; a < asks; a++) {
    const A = ASK[a], n = A.length, THICK = OFF[a]; let x = 0, y = 0, z = 0; for (let j = 0; j < n; j++) { const o = A[j] * 3; x += P[o]; y += P[o + 1]; z += P[o + 2]; } x /= n; y /= n; z /= n; const sx = x, sy = y, sz = z;
    for (let i = 0; i < count; i++) {
      const land = i < straps || i >= limbs; if (!land && A[0] < C) continue; const s = WHO[i], I = IN[i].elements, ly = I[1] * x + I[5] * y + I[9] * z + I[13]; let dx = 0, dy = 0, dz = 0;
      if (!land) {
        if (ly < s.lo || ly > s.hi) continue; let lx = I[0] * x + I[4] * y + I[8] * z + I[12], lz = I[2] * x + I[6] * y + I[10] * z + I[14]; const x0 = lx, z0 = lz, far = s.far + THICK; let d = lx * lx + lz * lz; if (d >= far * far) continue; const back = lx * BX[i] + lz * BZ[i]; if (d >= (reach(s, lx, ly, lz) + THICK) ** 2) continue;
        if (back < 0) { lx -= BX[i] * back * 1.7; lz -= BZ[i] * back * 1.7; } /* out by the back, whichever way it came in: a cloak that pops out at the front stays there */ d = Math.sqrt(lx * lx + lz * lz) || 1e-6; /* mostly straight back: a pauldron that sent it out sideways made it a bat's wing */ let ux = BX[i] * 0.85 + lx / d * 0.2, uz = BZ[i] * 0.85 + lz / d * 0.2; const u = Math.hypot(ux, uz) || 1; ux /= u; uz /= u; const w = lx * ux + lz * uz, r = reach(s, lx, ly, lz) + THICK, t = Math.max(0, Math.sqrt(Math.max(0, w * w + r * r - d * d)) - w); dx = lx + ux * t - x0; dz = lz + uz * t - z0;
      } else {
        const v = (ly - s.v0) / CELL; if (v < 0 || v >= s.nv - 1) continue; const lx = I[0] * x + I[4] * y + I[8] * z + I[12], lz = I[2] * x + I[6] * y + I[10] * z + I[14], u = ((s.side ? lz : lx) - s.u0) / CELL; if (u < 0 || u >= s.nu - 1) continue; const p = u | 0, q = v | 0, f = u - p, g = v - q, o = q * s.nu + p, h = s.h, up = (h[o] * (1 - f) + h[o + 1] * f) * (1 - g) + (h[o + s.nu] * (1 - f) + h[o + s.nu + 1] * f) * g + (s.strap ? 0.016 + Math.max(0, -ly) * 0.046 /* the folds are deeper the further down */ : THICK) - EASE[i] - (s.side ? s.side * lx : s.strap ? -lz : lz); if (up <= 0 || up > 0.6) continue; if (s.strap) { if (a > N && up > s.need) s.need = up; for (let j = 0; j < n; j++) K.held[A[j]] = 1; } if (s.side) dx = up * s.side; else dz = s.strap ? -up : up;
      }
      const E = OUT[i].elements, l = Math.hypot(dx, dz), most = !land && s.b > 2 ? 0.022 : 0.09, m = l > most ? most / l : 1; /* so far at a time and no further: an arm swept back under the edge of it lifts it over, in a few frames and not in one */ dx *= m; dz *= m; x += E[0] * dx + E[8] * dz; y += E[1] * dx + E[9] * dz; z += E[2] * dx + E[10] * dz;
    }
    // and never through between the legs: it stays behind the middle of you, unless it has gone right round the side
    { const lx = H[0] * x + H[4] * y + H[8] * z + H[12], ly = H[1] * x + H[5] * y + H[9] * z + H[13], lz = H[2] * x + H[6] * y + H[10] * z + H[14]; if (lz < 0.03 && lz > -0.4 && ly < 0 && ly > -0.95 && Math.abs(lx) < 0.26) { const f = (0.03 - lz) * 0.6; x += HO[8] * f; y += HO[9] * f; z += HO[10] * f; } }
    if (y < floor) y = floor; x -= sx; y -= sy; z -= sz; const l = Math.sqrt(x * x + y * y + z * z); if (l < 1e-7) continue; const nx = x / l, ny = y / l, nz = z / l;
    // put out, it does not come away as if it had been thrown; and it drags on what it lies on
    for (let j = 0; j < n; j++) { if (A[j] < C) continue; const o = A[j] * 3; P[o] += x; P[o + 1] += y; P[o + 2] += z; const ux = P[o] - O[o], uy = P[o + 1] - O[o + 1], uz = P[o + 2] - O[o + 2], out = Math.max(0, ux * nx + uy * ny + uz * nz) * 0.9; O[o] += nx * out + ux * 0.08; O[o + 1] += ny * out + uy * 0.08; O[o + 2] += nz * out + uz * 0.08; }
  }
}
const UP = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15, 2, 17, 18];

/** Once a frame, after the body is posed. st is pose()'s: speed, ground, swim, wind. open 0..1: how far it has been told to be wings. G: what the body is doing (hair.js, going); W: the wind it stands in (hair.js, blowing). */
export function flow(F, st, dt, open, G_, W) {
  const K = F.cape, P = K.p, O = K.q, G = K.goal, root = F.root, b = F.bones; for (let i = 0; i < 20; i++) { b[i].updateMatrix(); if (i) CH[i].multiplyMatrices(CH[UP[i]], b[i].matrix); else CH[0].copy(b[0].matrix); }
  // where the old way would have it, in the body's room
  const rest = K.net.rest; for (let i = 0; i < 4; i++) { const o = OLD[i]; K.m = K.m || [M(), M(), M(), M()]; K.m[i].multiplyMatrices(CH[o], F.inv[o]); }
  for (let i = 0; i < N; i++) { const [a, c, w] = K.net.hang[i]; v1.fromArray(rest, i * 3); v2.copy(v1).applyMatrix4(K.m[a]); if (w) v2.lerp(v1.applyMatrix4(K.m[c]), w); v2.toArray(G, i * 3); }
  root.updateMatrix(); mR.copy(root.matrix).setPosition(0, 0, 0); const calm = !root.visible || F.coarse || dt <= 0;
  if (calm) { if (dt > 0) { K.live = false; place(K, G); } return; }
  const k = F.scale || 1, H = K.world || (K.world = new Float32Array(N * 3)), was = K.was || (K.was = new Float32Array(N * 3)), yaw = root.rotation.y; was.set(H); for (let i = 0; i < N; i++) v1.fromArray(G, i * 3).applyMatrix4(mR).toArray(H, i * 3);
  if (!K.live) { was.set(H); P.set(H); O.set(H); K.live = K.fresh = true; K.left = STEP; K.yaw = yaw; }
  // a turn has half of it at once, and all but a little of a quick one; the rest is what wraps it round you
  { let a = yaw - K.yaw; a -= Math.PI * 2 * Math.round(a / (Math.PI * 2)); K.yaw = yaw; a -= clamp(a * 0.5, -0.05, 0.05); if (Math.abs(a) > 1e-5) { const c = Math.cos(a), s = Math.sin(a); for (const A of [P, O]) for (let i = C * 3; i < N * 3; i += 3) { const x = A[i], z = A[i + 2]; A[i] = x * c + z * s; A[i + 2] = z * c - x * s; } } }
  for (let i = C * 3; i < N * 3; i += 3) { O[i] += G_.dx * STEP * THROWN; O[i + 1] += G_.dy * STEP * THROWN; O[i + 2] += G_.dz * STEP * THROWN; }
  near(F, K, dt, open, st.swim ? 0.13 : st.glide && st.wings == null ? 0.16 : 0); // afloat it floats, and under a glide it fills
  // where it lies if it goes nowhere the back does not: what a strap holds it to
  K.back = K.back || new Float32Array(N * 3); if (straps) { mB.multiplyMatrices(mR, K.m[0]); for (let i = 0; i < N; i++) v1.fromArray(rest, i * 3).applyMatrix4(mB).toArray(K.back, i * 3); }
  const wind = (st.wind || 0) * 2.6 + 0.35, blow = W || STILL, floor = st.ground === false ? -1e9 : 0.025 * k; K.left = Math.min(K.left + dt, 0.08); const n = Math.min(5, Math.floor(K.left / STEP + 1e-6));
  for (let i = 1; i <= n; i++) { K.left -= STEP; K.t += STEP; tick(K, i === n ? H : between(K, was, H, i / n), k, wind, st, floor, open, G_, blow); }
  mI.copy(mR).invert(); const L = K.local || (K.local = new Float32Array(N * 3)); for (let i = 0; i < N; i++) v1.fromArray(P, i * 3).applyMatrix4(mI).toArray(L, i * 3);
  for (let c = 0; c < C; c++) for (let j = 0; j < 3; j++) L[c * 3 + j] = G[c * 3 + j]; place(K, L);
}
/* A slow screen asks for several steps at once: the shoulders are taken there by as many, and not in the first. */
const between = (K, a, b, t) => { const o = K.mid || (K.mid = new Float32Array(N * 3)); for (let i = 0; i < o.length; i++) o[i] = a[i] + (b[i] - a[i]) * t; return o; };
/* How sturdy it is. Heavy cloth: it is thrown by most of what you do, it soon gives up what it was given, it ripples and does not flap, and it has some memory of how it was cut. */
const THROWN = 0.75, LOSES = 0.968, RIPPLE = 0.1, SHAPE = 0.022;
const STILL = { x: 0, z: 0 };
function tick(K, H, k, wind, st, floor, open, G, W) {
  const P = K.p, O = K.q, h2 = STEP * STEP, t = K.t, wx = W.x, wz = W.z, wet = st.swim ? 0.86 : LOSES, fall = st.swim ? -1.2 : -9.8 * 1.25, lift = straps ? 0.5 : 0.8;
  for (let r = 1; r < R; r++) for (let c = 0; c < C; c++) {
    const i = r * C + c, o = i * 3, vx = (P[o] - O[o]) / STEP, vy = (P[o + 1] - O[o + 1]) / STEP, vz = (P[o + 2] - O[o + 2]) / STEP;
    // the air it feels is the wind less its own going, and only what strikes it square on counts for much
    const l = (c ? i - 1 : i) * 3, m = (c < C - 1 ? i + 1 : i) * 3, u = (i - C) * 3, d = (r < R - 1 ? i + C : i) * 3; ex.set(P[m] - P[l], P[m + 1] - P[l + 1], P[m + 2] - P[l + 2]); ey.set(P[u] - P[d], P[u + 1] - P[d + 1], P[u + 2] - P[d + 2]); ez.crossVectors(ex, ey).normalize();
    const gust = 1 + 0.45 * Math.sin(t * 2.6 + c * 0.8 - r * 0.7), ax = G.ax + wx * gust - vx, ay = G.ay * lift + wind * 0.12 * Math.sin(t * 2.3 + c) - vy, az = G.az + wz * gust - vz, hit = clamp(ax * ez.x + ay * ez.y + az * ez.z, -11, 11), sp = Math.min(11, Math.hypot(ax, ay, az)), rip = Math.sin(t * (5 + sp * 0.7) - r * 1.25 + c * 0.9) * sp * RIPPLE * (r / R);
    const push = hit * 2.1 + rip, gx = ez.x * push + ax * 0.32, gy = ez.y * push + ay * 0.32 + fall, gz = ez.z * push + az * 0.32, nx = P[o] + (P[o] - O[o]) * wet + gx * h2, ny = P[o + 1] + (P[o + 1] - O[o + 1]) * wet + gy * h2, nz = P[o + 2] + (P[o + 2] - O[o + 2]) * wet + gz * h2; O[o] = P[o]; O[o + 1] = P[o + 1]; O[o + 2] = P[o + 2]; P[o] = nx; P[o + 1] = ny; P[o + 2] = nz;
  }
  // told to be wings, or lying on the water, it goes where it is told; the yoke is always sewn, and the next row very nearly
  const told = Math.max(open * open, st.swim ? 0.16 : st.slide ? 0.16 : 0, st.dead != null ? 0.06 : SHAPE); for (let i = 0; i < N; i++) { const r = (i / C) | 0, w = r === 0 ? 1 : Math.max(told, r === 1 ? 0.3 : r === 2 ? 0.05 : 0, K.held[i] * 0.16); const to = straps && r > 1 && open < 0.05 ? K.back : H; K.held[i] *= 0.9; /* pressed on and pushed off with nothing to stay by, it was squeezed out sideways like soap */ if (w) for (let j = 0; j < 3; j++) { const q = (to[i * 3 + j] - P[i * 3 + j]) * w; P[i * 3 + j] += q; O[i * 3 + j] += q * 0.7; /* led there and not thrown: against a hip or a scabbard it shook */ } }
  for (let e = 0; e < TA.length; e++) WANT[e] = K.len[e] * k * (1 + open * (TA[e] % C === TB[e] % C ? 0.2 : 1.6));
  for (let n = 0; n < 6; n++) {
    for (let e = 0; e < TA.length; e++) { const A = TA[e] * 3, B = TB[e] * 3, s = TS[e], want = WANT[e], x = P[B] - P[A], y = P[B + 1] - P[A + 1], z = P[B + 2] - P[A + 2], d = Math.sqrt(x * x + y * y + z * z) || 1e-6; if (s < 0.3 && d > want) continue; const f = (d - want) / d * s, fa = A < C * 3 ? 0 : B < C * 3 ? f : f / 2, fb = B < C * 3 ? 0 : A < C * 3 ? f : f / 2; P[A] += x * fa; P[A + 1] += y * fa; P[A + 2] += z * fa; P[B] -= x * fb; P[B + 1] -= y * fb; P[B + 2] -= z * fb; }
    if (n % 2) keep(K, P, O, floor, n === 5 ? ASK.length : N - C); // between the points only the last time: that is where most of the asking is
  }
  // from the shoulders down, no thread more than a quarter over its length, whatever pushes: steel that lifts a cloak lifts all of it, and does not make it longer
  if (open < 0.05) for (let i = C; i < N; i++) { const a = (i - C) * 3, o = i * 3, x = P[o] - P[a], y = P[o + 1] - P[a + 1], z = P[o + 2] - P[a + 2], d = Math.sqrt(x * x + y * y + z * z), l = K.net.drop[i] * k * 1.25; if (d > l) { const f = l / d - 1; P[o] += x * f; P[o + 1] += y * f; P[o + 2] += z * f; O[o] += x * f; O[o + 1] += y * f; O[o + 2] += z * f; } }
}
/** The net, in the body's room, put on the bones. */
function place(K, P) { for (let i = 0; i < N; i++) { const b = K.bones[i]; frame(P, i, Q1).multiply(K.flat[i]); b.matrix.compose(v3.fromArray(P, i * 3), Q1, ONE); b.matrixWorldNeedsUpdate = true; } }
/** For the checks: how far the worst thread is from its length, and whether every number is one. */
export function strain(F) { const K = F.cape; if (!K || !K.live) return null; let w = 0, ok = true; for (let e = 0; e < THREADS.length; e++) { const [a, b, s] = THREADS[e]; if (s < 0.5) continue; const d = Math.hypot(...[0, 1, 2].map((j) => K.p[a * 3 + j] - K.p[b * 3 + j])) / (K.len[e] * (F.scale || 1)); w = Math.max(w, Math.abs(d - 1)); if (!Number.isFinite(d)) ok = false; } return { worst: w, ok }; }
