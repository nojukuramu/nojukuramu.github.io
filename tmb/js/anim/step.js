/* step.js — where the next foot goes: any number of legs, over any animation.
 *
 * An animation knows how a leg swings and nothing of the ground, or of a body that has just turned, been shoved or come to a stair. A sum knows the ground and nothing of how anybody
 * walks. So neither is replaced: the animation is played, and its feet are watched. A foot that is low and hardly moving over the ground is standing; the rest of the time it is swinging.
 *   standing   it stays on the very spot it came down on, whatever the body over it does, until the spot is too far behind
 *   swinging   how long its swings take and where under the body they end is learnt from the last one, so where this one will end is known (the body's place then, by its speed).
 *              Spots about that are tried with a ray: how high, how steep, how far off. The best is taken, moved by however much the body is falling (the capture point), and the swing the animation
 *              is making is bent, a little more each frame, until it ends there; and it clears whatever is in between
 *   left       somebody who stands and turns, or is pushed off their feet's places, has a foot out of place and no animation to move it: it takes a step of its own, one leg at a time
 * The hips go down as far as the lowest foot needs, and each leg is bent in the plane it was already bent in, so a knee stays a knee and a hock a hock.
 *
 * What is kept is only how far each foot is from where the animation has it. On flat ground, walking straight, that is nothing, and the animation is what you see. */
const { sqrt, abs, min, max, hypot, sin, acos, atan2, exp, PI } = Math, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const TR = { fraction: 1, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, startsolid: false, allsolid: false, brush: null };
let W = null; export const setWorld = (w) => { W = w; };
const rot = (q, x, y, z, o) => { const tx = 2 * (q.y * z - q.z * y), ty = 2 * (q.z * x - q.x * z), tz = 2 * (q.x * y - q.y * x); o[0] = x + q.w * tx + q.y * tz - q.z * ty; o[1] = y + q.w * ty + q.z * tx - q.x * tz; o[2] = z + q.w * tz + q.x * ty - q.y * tx; return o; };
const inv = (q, x, y, z, o) => { CQ.x = -q.x; CQ.y = -q.y; CQ.z = -q.z; CQ.w = q.w; return rot(CQ, x, y, z, o); }, CQ = { x: 0, y: 0, z: 0, w: 1 }, times = (a, b, o) => { const x = a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y = a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z = a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, w = a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z; o.x = x; o.y = y; o.z = z; o.w = w; return o; };
const Qt = () => ({ x: 0, y: 0, z: 0, w: 1 }), qH = Qt(), qK = Qt(), qF = Qt(), qT = Qt(), qC = Qt(), v = () => [0, 0, 0], h = v(), k = v(), e = v(), t = v(), u = v(), n = v(), g = v();
/* The turn that takes direction a to direction b. */
const between = (a, b, o) => { const l = 1 / (hypot(...a) * hypot(...b) || 1), d = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) * l; o.x = (a[1] * b[2] - a[2] * b[1]) * l; o.y = (a[2] * b[0] - a[0] * b[2]) * l; o.z = (a[0] * b[1] - a[1] * b[0]) * l; o.w = 1 + max(-0.999, d); const m = 1 / hypot(o.x, o.y, o.z, o.w); o.x *= m; o.y *= m; o.z *= m; o.w *= m; return o; };

/** Which legs a body walks on: hip, knee, and what stands: an ankle if there is a foot under it, or the end of the last bone. */
export function legsOf(A) {
  if (A.walk) return A.walk; const kid = (i) => A.sim.find((c) => A.P[c] === i), l = []; for (const i of A.legs) { const b = kid(i); if (b == null) continue; const f = kid(b), end = f != null ? [0, 1, 2].map((c) => A.J[f][c] - A.J[b][c]) : [...A.tip.slice(b * 3, b * 3 + 3)], up = A.J[b].map((c, q) => c - A.J[i][q]), chain = []; for (let p = A.P[i]; p > 0; p = A.P[p]) chain.unshift(p); l.push({ fore: A.role[i] === "hindleg" /* which way it folds */, i, b, f, end, up, chain, l1: hypot(...up), l2: hypot(...end), rest: [0, 1, 2].map((c) => A.J[b][c] + end[c]) }); }
  return (A.walk = l);
}
/** The ground under (x, z), near height y: how high in g[1], how upright in the answer. 0: nothing to stand on. */
const ground = (x, y, z, r) => { if (!W) { g[1] = y; return 1; } W.ray(x, y + r, z, x, y - r, z, TR); if (TR.startsolid || TR.fraction >= 1) return 0; g[1] = TR.y; g[0] = TR.nx; g[2] = TR.nz; return TR.ny; };
const NEAR = [[0, 0], [0.13, 0], [-0.13, 0], [0, 0.1], [0, -0.1], [0.24, 0], [-0.22, 0]];

/**
 * After the pose, and before the joints are held to what they can do.
 *  on: is it on its feet?  B: { vx, vz: how fast the body goes over the ground, fx, fz: how fast it is falling beside that } in the world
 *  S is what it remembers, made at the first asking and kept by whoever asks. Gives back S.
 */
export function step(F, A, S, on, B, dt, fine) {
  const L = legsOf(A), r = F.root, s = F.scale || 1, b = F.bones, tall = L.length ? L[0].l1 + L[0].l2 : 1; if (!S) S = { w: 0, drop: 0, pitch: 0, legs: L.map(() => ({ ox: 0, oz: 0, dy: 0, up: 0, sw: new Float64Array(7), ax: 0, az: 0, live: false, down: true, lx: 0, lz: 0, swing: 0, takes: 0.32, land: null, tx: 0, tz: 0, tg: null, own: -1, px: 0, pz: 0, tilt: [0, 0] })), steps: 0 };
  S.w += ((on ? 1 : 0) - S.w) * (1 - exp(-dt * (on ? 9 : 16))); swift = on ? 1.5 + 5.5 * S.w : 6; if (S.w < 0.01) { S.w = 0; if (!on) { let left = 0; S.drop = S.pitch = 0; for (let j = 0; j < L.length; j++) { const q = S.legs[j]; q.ox = q.oz = q.dy = q.up = 0; q.live = false; q.own = -1; q.down = false; for (let c = 0; c < 6; c++) left += abs(q.sw[c]); if (left > 0.01) { ease(b[L[j].i], q.sw, 0, 0, 0, 0, 1, dt); ease(b[L[j].b], q.sw, 3, 0, 0, 0, 1, dt); } } } return S; }
  const speed = hypot(B.vx, B.vz), idle = speed < 0.35, reach = tall * s, R = r.quaternion, H0 = b[0]; let low = 0, busy = false; const front = min(...L.map((l) => l.rest[2])), hind = max(...L.map((l) => l.rest[2])), four = L.length > 3 && hind - front > tall * 0.4 ? hind - front : 0, mid = (front + hind) / 2, sum = [0, 0], many = [0, 0]; for (const q of S.legs) if (q.own >= 0) busy = true; let worst = -1, far = 0;
  for (let j = 0; j < L.length; j++) {
    const l = L[j], q = S.legs[j]; foot(l, b, H0); const lift = t[1] - l.rest[1]; q.hx = h[0]; q.hy = h[1]; q.hz = h[2]; q.x = t[0]; q.y = t[1]; q.z = t[2]; rot(R, t[0] * s, t[1] * s, t[2] * s, u); const X = r.position.x + u[0], Z = r.position.z + u[2], Y = r.position.y + (u[1] - t[1] * s) * 1; const fx = q.live && dt > 0 ? (X - q.ax) / dt : 0, fz = q.live && dt > 0 ? (Z - q.az) / dt : 0, pace = hypot(fx, fz); if (!q.live || hypot(X - q.ax, Z - q.az) > 1.5 + speed * dt * 2) { q.ox = q.oz = 0; q.own = -1; q.down = false; q.live = true; } q.ax = X; q.az = Z;
    const stands = lift < tall * 0.17 && pace < (q.down ? 0.62 : 0.42) * speed + (q.down ? 0.75 : 0.45) && dt > 0;
    if (stands) {
      if (!q.down) { q.down = true; q.lx = X + q.ox; q.lz = Z + q.oz; if (q.swing > 0.08) { q.takes += (clamp(q.swing, 0.1, 0.6) - q.takes) * 0.5; inv(R, X - r.position.x, 0, Z - r.position.z, u); q.land = [u[0], u[2]]; } q.swing = 0; q.tg = null; }
      if (q.own < 0) { q.ox = q.lx - X; q.oz = q.lz - Z; const o = hypot(q.ox, q.oz), most = (idle ? 0.2 : 0.3) * reach; if (o > far) { far = o; worst = j; } if (o > most) { const m = most / o; q.ox *= m; q.oz *= m; q.lx = X + q.ox; q.lz = Z + q.oz; } }
    } else {
      if (q.down) { q.down = false; q.swing = 0; q.tg = null; q.own = -1; } q.swing += dt; const left = max(0.03, q.takes - q.swing);
      if (!q.tg && fine && q.land && speed > 0.3) { // where will this one end? There, or near there, or by the body's falling a little past it
        rot(R, q.land[0], 0, q.land[1], u); const T = 0.26, cx = clamp(B.fx * T, -0.45, 0.45) * reach, cz = clamp(B.fz * T, -0.45, 0.45) * reach, ex = r.position.x + B.vx * left + u[0], ez = r.position.z + B.vz * left + u[2], dx = B.vx / speed, dz = B.vz / speed; let best = 9; q.tg = [0, 0, 0, 0]; q.steps = (q.steps || 0) + 1; S.steps++;
        for (const [a, c] of NEAR) { const ox = cx + (dx * a - dz * c) * reach, oz = cz + (dz * a + dx * c) * reach, up = ground(ex + ox, Y, ez + oz, reach * 0.62); if (!up) continue; const hi = g[1], cost = abs(hi - Y) / reach * 0.35 + (1 - up) * 1.6 + hypot(a, c) * 1.1 + (abs(a) + abs(c) < 0.01 ? edge(ex + ox, hi, ez + oz, dx, dz, reach) : 0.05); if (cost < best) { best = cost; q.tg[0] = ox; q.tg[1] = oz; q.tg[2] = hi - Y; q.tg[3] = 1; } if (best < 0.06) break; }
      }
      const go = min(1, dt / left), tx = q.tg ? q.tg[0] : 0, tz = q.tg ? q.tg[1] : 0; q.ox += (tx - q.ox) * go; q.oz += (tz - q.oz) * go;
    }
    if (q.own >= 0) { q.own = min(1, q.own + dt / 0.27); const m = q.own * q.own * (3 - 2 * q.own); q.ox = q.px * (1 - m); q.oz = q.pz * (1 - m); q.up = sin(q.own * PI) * 0.1 * tall; if (q.own >= 1) { q.own = -1; q.up = 0; q.lx = X; q.lz = Z; } } else q.up *= exp(-dt * 20);
    // the ground where the foot is, and on the way down the ground where it is going, so that a toe is over a stair before it is on it
    let dy = 0; if (fine) { const up = ground(X + q.ox, Y, Z + q.oz, reach * 0.62); if (up) { dy = g[1] - Y; q.tilt[0] += ((up > 0.6 ? g[0] / up : 0) - q.tilt[0]) * min(1, dt * 14); q.tilt[1] += ((up > 0.6 ? g[2] / up : 0) - q.tilt[1]) * min(1, dt * 14); } if (q.tg && q.tg[3] && !q.down) dy = max(dy, q.tg[2] * min(1, q.swing / q.takes * 1.6)); } dy = clamp(dy, -0.42 * reach, 0.5 * reach) / s; { const m = (dy - q.dy) * (1 - exp(-dt * (q.down ? 26 : 18))), most = max(2.4, speed * 0.55) / s * dt; q.dy += clamp(m, -most, most); } { const m = l.rest[2] < mid ? 0 : 1; if (four) { sum[m] += q.dy; many[m]++; } else if (q.down || idle) low = min(low, q.dy); }
  }
  if (worst >= 0 && !busy && idle && far > 0.085 * reach && S.w > 0.6) { const q = S.legs[worst]; q.own = 0; q.px = q.ox; q.pz = q.oz; S.steps++; }
  // on four legs the back lies along the ground between those in front and those behind, and only what is left over is for the legs
  if (four && many[0] && many[1]) { const a = sum[0] / many[0], c = sum[1] / many[1], want = clamp(atan2(a - c, four), -0.55, 0.55); S.pitch += (want - S.pitch) * (1 - exp(-dt * 11)); low = c; for (const l of L) low = min(low, S.legs[L.indexOf(l)].dy - (l.rest[2] < mid ? S.pitch * four : 0)); const x = sin(S.pitch * S.w / 2); if (abs(x) > 0.002) { qT.x = x; qT.y = qT.z = 0; qT.w = sqrt(1 - x * x); times(qT, H0.quaternion, qK); H0.quaternion.set(qK.x, qK.y, qK.z, qK.w); } }
  S.drop += (low - S.drop) * (1 - exp(-dt * 13)); if (abs(S.drop) > 0.002) H0.position.y += S.drop * S.w;
  for (let j = 0; j < L.length; j++) { const q = S.legs[j]; inv(R, q.ox, 0, q.oz, u); const x = u[0] / s * S.w, y = (q.dy + q.up) * S.w, z = u[2] / s * S.w; bend(L[j], b, H0, q.x + x, q.y + y, q.z + z, L[j].f != null && fine ? q.tilt : null, R, S.w, q.sw, dt); } return S;
}
/* Half a foot over nothing is not a place to stand. */
function edge(x, y, z, dx, dz, reach) { const a = ground(x + dx * 0.1 * reach, y, z + dz * 0.1 * reach, 0.5 * reach), ha = a ? g[1] : y - reach, c = ground(x - dx * 0.1 * reach, y, z - dz * 0.1 * reach, 0.5 * reach), hc = c ? g[1] : y - reach; return max(0, max(abs(ha - y), abs(hc - y)) / reach - 0.1) * 0.9; }
/* Where the hip (h), the knee (k) and the foot (t) are, in the figure's own room; and how each bone is turned there (qC what it hangs from, qH, qK). */
function foot(l, b, H0) { qC.x = H0.quaternion.x; qC.y = H0.quaternion.y; qC.z = H0.quaternion.z; qC.w = H0.quaternion.w; h[0] = H0.position.x; h[1] = H0.position.y; h[2] = H0.position.z; for (const c of l.chain) { const p = b[c].position; rot(qC, p.x, p.y, p.z, e); h[0] += e[0]; h[1] += e[1]; h[2] += e[2]; times(qC, b[c].quaternion, qC); } const p = b[l.i].position; rot(qC, p.x, p.y, p.z, e); h[0] += e[0]; h[1] += e[1]; h[2] += e[2]; times(qC, b[l.i].quaternion, qH); rot(qH, l.up[0], l.up[1], l.up[2], e); k[0] = h[0] + e[0]; k[1] = h[1] + e[1]; k[2] = h[2] + e[2]; times(qH, b[l.b].quaternion, qK); rot(qK, l.end[0], l.end[1], l.end[2], e); t[0] = k[0] + e[0]; t[1] = k[1] + e[1]; t[2] = k[2] + e[2]; }
/* Bring the foot to (x, y, z): the knee opens or shuts about the axis it already has, then the whole leg is swung to point there. What stands on the end of it goes on facing as it did, tipped to the ground. */
function bend(l, b, H0, x, y, z, tilt, R, w, sw, dt) {
  foot(l, b, H0); if (l.f != null) times(qK, b[l.f].quaternion, qF); const a = l.l1, c = l.l2, all = a + c, was = hypot(t[0] - h[0], t[1] - h[1], t[2] - h[2]), soft = all * 0.9, far = hypot(x - h[0], y - h[1], z - h[2]), d = clamp(far > soft ? min(far, max(was, soft + (all - soft) * (1 - exp(-(far - soft) / (all - soft))))) : max(far, min(was, all * 0.52)) /* nor is a leg folded into nothing. The last tenth of a leg's reach is given out slowly: a knee that snaps straight is a knee that jumps */, abs(a - c) + 0.02, all * 0.998), fold = PI - acos(clamp((a * a + c * c - d * d) / (2 * a * c), -1, 1));
  // the axis it is bent about; and as it comes straight, more and more the one that joint folds about, so that a leg going through straight does not come out of it bent the other way
  const ax = k[0] - h[0], ay = k[1] - h[1], az = k[2] - h[2], bx = t[0] - k[0], by = t[1] - k[1], bz = t[2] - k[2], cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx, lean = 0.3 * a * c; rot(qH, l.fore ? 1 : -1, 0, 0, n); n[0] = cx + n[0] * lean; n[1] = cy + n[1] * lean; n[2] = cz + n[2] * lean; let m = hypot(...n); if (m < 1e-6) return; const now = atan2((cx * n[0] + cy * n[1] + cz * n[2]) / m, ax * bx + ay * by + az * bz), f = sin((fold - now) / 2) / m; qT.x = n[0] * f; qT.y = n[1] * f; qT.z = n[2] * f; qT.w = sqrt(max(0, 1 - f * f * m * m)); times(qT, qK, qK); rot(qK, l.end[0], l.end[1], l.end[2], e); u[0] = k[0] + e[0] - h[0]; u[1] = k[1] + e[1] - h[1]; u[2] = k[2] + e[2] - h[2]; e[0] = x - h[0]; e[1] = y - h[1]; e[2] = z - h[2]; between(u, e, qT); times(qT, qK, qK); times(qT, qH, qH);
  off(b[l.i], qC, qH, sw, 0, dt); times(qC, b[l.i].quaternion, qH); off(b[l.b], qH, qK, sw, 3, dt); times(qH, b[l.b].quaternion, qK); if (l.f != null) { if (tilt && abs(tilt[0]) + abs(tilt[1]) > 0.01) { inv(R, tilt[0], 0, tilt[1], u); u[1] = 1; const i = [0, 1, 0]; between(i, [clamp(u[0], -0.7, 0.7) * w, 1, clamp(u[2], -0.7, 0.7) * w], qT); times(qT, qF, qF); } put(b[l.f], qK, qF); }
}
/* How far a bone is turned from where the animation has it may change only so fast. Whatever is asked, a leg is swung and not switched. */
let swift = 6; /* radians a second; less while it is only beginning to have a say */
function off(bone, p, q, sw, o, dt) { CQ.x = -p.x; CQ.y = -p.y; CQ.z = -p.z; CQ.w = p.w; times(CQ, q, qT); const a = bone.quaternion; CQ.x = -a.x; CQ.y = -a.y; CQ.z = -a.z; CQ.w = a.w; times(CQ, qT, qT); ease(bone, sw, o, qT.x, qT.y, qT.z, qT.w, dt); }
function ease(bone, sw, o, x, y, z, w, dt) { if (w < 0) { x = -x; y = -y; z = -z; w = -w; } let m = hypot(x, y, z), f = m < 1e-7 ? 2 : 2 * atan2(m, w) / m; x = x * f - sw[o]; y = y * f - sw[o + 1]; z = z * f - sw[o + 2]; m = hypot(x, y, z); { const near = 1 - exp(-dt * 32); f = m * near > swift * dt ? swift * dt / m : near; } x = sw[o] += x * f; y = sw[o + 1] += y * f; z = sw[o + 2] += z * f; m = hypot(x, y, z); f = m < 1e-7 ? 0.5 : sin(m / 2) / m; qT.x = x * f; qT.y = y * f; qT.z = z * f; qT.w = sqrt(max(0, 1 - (qT.x * qT.x + qT.y * qT.y + qT.z * qT.z))) * (m > PI ? -1 : 1); const r = times(bone.quaternion, qT, qT); bone.quaternion.set(r.x, r.y, r.z, r.w); }
function put(bone, p, q) { CQ.x = -p.x; CQ.y = -p.y; CQ.z = -p.z; CQ.w = p.w; const o = times(CQ, q, qT); bone.quaternion.set(o.x, o.y, o.z, o.w); }
