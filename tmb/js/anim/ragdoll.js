/* ragdoll.js — a body with nobody holding it up, and what it does about that on the way down.
 *
 * What NaturalMotion's Euphoria did, as far as anybody outside has said: animation most of the time, and for the few seconds that matter a simulated body with muscles
 * in it that go on trying (to stay up, to find the ground with a hand, to keep the head off it), then animation again. This is that, small enough for a phone.
 *
 * The body is rigid pieces about joints, solved in positions (Müller and others, "Detailed Rigid Body Simulation with Extended Position Based Dynamics",
 * 2020): each frame is cut into short steps and everything is put right once in each, which for the same work is far truer than many goes at one long step.
 * Particles on sticks (Jakobsen, Hitman, 2001; cape.js does cloth so) were the other way: cheaper still, but a stick has no twist, so a shoulder
 * and a wrist would have had to be guessed. One number does for a piece's inertia instead of nine: nobody can see the difference in a falling arm.
 *
 * Muscles. Whatever pose the rest of the game would have had is still worked out, and is what the body is trying to do. Each joint is
 * pulled towards that by a spring solved implicitly, so that no strength of it can shake: the share of the way it goes in a step is
 * (wh)²/(1 + (wh)²). How strongly is `tone`, and tone is where the acting is: a dying man's goes in a second, a man thrown over a wall keeps most of his.
 *
 * Reflexes, over that, as aims for a few bones: stumble (a foot goes where it would stop the fall, x + v·√(h/g), Pratt's capture point), brace (hands to
 * the ground that is coming), tuck (chin in, going over backwards), clutch (a hand to where it hurts), scrabble (four legs), curl (a spider's legs are held open by its blood).
 *
 * A kind of body has its reflexes in REFLEX, by the name anatomy.js gives it. One with none still falls, and still has muscles; a new one is a function added there.
 *
 * It costs nothing once it lies still, and there is a most of them at a time (LIMIT). No page, no picture, no three.js: tools/validate.js drops bodies in Node. */
import { bound, home, OUT } from "./anatomy.js";
export const LIMIT = { most: 8, steps: 4 }, G = 11, FAST = 10;           // a touch over what is real, as the game's own falling is (19): at 9.8 a body drops like a scarf
/* The world, given by whoever has one: ray(x0, y0, z0, x1, y1, z1, hit) writes { fraction, x, y, z, nx, ny, nz, startsolid } and height(x, z) is the ground. */
let W = null; export const setWorld = (w) => { W = w; };
export const live = new Set(); let turn = 0;
const TR = { fraction: 1, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, startsolid: false, allsolid: false, brush: null };
const { sqrt, abs, min, max, hypot, sin, cos, atan2, exp } = Math, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), ease = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

/* quaternions and vectors in flat arrays; what a function gives back is left in q0..q3 or v0..v2, so that nothing is thrown away sixty times a second */
let q0 = 0, q1 = 0, q2 = 0, q3 = 1, v0 = 0, v1 = 0, v2 = 0;
const mul = (ax, ay, az, aw, bx, by, bz, bw) => { q0 = aw * bx + ax * bw + ay * bz - az * by; q1 = aw * by - ax * bz + ay * bw + az * bx; q2 = aw * bz + ax * by - ay * bx + az * bw; q3 = aw * bw - ax * bx - ay * by - az * bz; };
const spin = (Q, o, x, y, z) => { const a = Q[o], b = Q[o + 1], c = Q[o + 2], w = Q[o + 3], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); v0 = x + w * tx + b * tz - c * ty; v1 = y + w * ty + c * tx - a * tz; v2 = z + w * tz + a * ty - b * tx; };
const unspin = (Q, o, x, y, z) => { const a = -Q[o], b = -Q[o + 1], c = -Q[o + 2], w = Q[o + 3], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); v0 = x + w * tx + b * tz - c * ty; v1 = y + w * ty + c * tx - a * tz; v2 = z + w * tz + a * ty - b * tx; };
/* turn piece i by a small turn (an axis times an angle) in the world */
const nudge = (Q, o, x, y, z) => { const a = Q[o], b = Q[o + 1], c = Q[o + 2], w = Q[o + 3]; x *= 0.5; y *= 0.5; z *= 0.5; const X = a + x * w + y * c - z * b, Y = b - x * c + y * w + z * a, Z = c + x * b - y * a + z * w, V = w - x * a - y * b - z * c, l = 1 / sqrt(X * X + Y * Y + Z * Z + V * V); Q[o] = X * l; Q[o + 1] = Y * l; Q[o + 2] = Z * l; Q[o + 3] = V * l; };

/* What a body tries to keep apart from itself (Jakobsen's trick: a distance nobody may come under does for collision): [role, role, share of its height]. */
const APART = [["shin", "shin", 0.075], ["foot", "foot", 0.08], ["fore", "chest", 0.15], ["fore", "root", 0.13], ["hand", "leg", 0.07]];
const parts = (A) => { if (A.part) return A.part; const of = A.of, below = (i, r) => A.sim.find((k) => A.P[k] === i && A.role[k] === r), arms = of("arm").map((i) => { const f = below(i, "fore"); return [i, A.side[i], f]; }), legs = of("leg").map((i) => { const s = below(i, "shin"); return [i, s, s == null ? undefined : below(s, "foot")]; }), apart = []; for (const [a, b, r] of APART) for (const i of of(a)) for (const j of of(b)) if (i !== j && (a !== b || i < j) && (b !== "leg" || A.side[i] === A.side[j])) apart.push([i, j, r]); return (A.part = { chest: of("chest")[0], spine: of("spine"), neck: of("neck"), head: of("head"), arms: arms.filter((a) => a[2] != null), legs: legs.filter((l) => l[1] != null), apart }); };

export class Ragdoll {
  /** F: { root, bones, scale }, A its anatomy. at: { dead, vx, vy, vz: how the whole of it is going, was: the bones' turns a step ago, wasDt } */
  constructor(F, A, at) {
    const n = A.n, s = this.s = F.root.scale.x || F.scale || 1; this.F = F; this.A = A; this.t = 0; this.air = 0; this.still = 0; this.asleep = false; this.landed = 0; this.first = true; this.tone = 1; this.dead = !!at.dead; this.hit = at.hit || null; this.side = at.hit && abs(at.hit.lx) > 0.03 ? (at.hit.lx > 0 ? -1 : 1) : Math.random() < 0.5 ? -1 : 1; /* the side it goes down on: away from the blow */ this.seed = Math.random() * 9; this.breast = max(1, A.role.indexOf("chest"), A.role.indexOf("trunk")); this.hold = at.dead ? 0 : 1; this.will = 0.3 + 0.6 * Math.random() * (at.hit ? clamp(1.5 - at.hit.p * 0.4, 0.2, 1) : 1); /* how long it goes on trying to stand */
    this.X = new Float64Array(n * 3); this.PX = new Float64Array(n * 3); this.V = new Float64Array(n * 3); this.W = new Float64Array(n * 3); this.Q = new Float64Array(n * 4); this.PQ = new Float64Array(n * 4); this.T = new Float64Array(n * 4); this.K = new Float64Array(n); this.C = new Float64Array(n * 3); this.O = new Float64Array(n * 3);
    this.im = new Float64Array(n); this.ii = new Float64Array(n); this.R = new Float64Array(n); this.E = new Float64Array(n * 3); this.plane = new Float64Array(n * 8); this.touch = new Uint8Array(n); this.soft = new Uint8Array(n); this.fix = new Float64Array(n * 3); /* too short to land on: what is either side of it lands first */ this.seat = new Float64Array(n * 2).fill(0); this.goal = new Float64Array(7);
    for (const i of A.sim) { const o = i * 3, p = A.P[i], L = A.len[i] * s, r = this.R[i] = A.round[i] * s, kid = A.sim.find((c) => A.P[c] === i), m = kid == null ? A.mass[i] : max(A.mass[i], A.mass[kid] * 0.6); /* a light neck between a heavy head and a heavy chest is nobody's to command: it is given some of what it carries */ this.soft[i] = kid != null && A.len[i] < A.round[i] * 1.6 ? 1 : 0; this.im[i] = 1 / m; this.ii[i] = 1 / (m * (L * L / 9 + r * r * 0.6)); for (let c = 0; c < 3; c++) { this.C[o + c] = A.tip[o + c] * s * 0.5; this.E[o + c] = A.tip[o + c] * s * max(0, 1 - A.round[i] * 0.5 / max(A.len[i], 0.01)); this.O[o + c] = p < 0 ? 0 : (A.J[i][c] - A.J[p][c]) * s; } }
    // where everything is now, and by where it was a moment ago, how it is going: a body goes on with what it was doing (Jakobsen, section 7)
    this.lay(this.X, this.Q, null); if (at.was && at.wasDt > 0) { const X = new Float64Array(n * 3), Q = new Float64Array(n * 4); this.lay(X, Q, at.was); const k = 1 / at.wasDt; for (const i of A.sim) { const o = i * 3, a = i * 4; for (let c = 0; c < 3; c++) this.V[o + c] = clamp((this.X[o + c] - X[o + c]) * k, -6, 6); this.rate(Q, a, a, k); this.W[o] = clamp(v0, -10, 10); this.W[o + 1] = clamp(v1, -10, 10); this.W[o + 2] = clamp(v2, -10, 10); } }
    for (const i of A.sim) { const o = i * 3; this.V[o] += at.vx || 0; this.V[o + 1] += at.vy || 0; this.V[o + 2] += at.vz || 0; }
    for (const i of A.sim) if (A.hinge[i] && A.axis[i] === 1) this.seating(i); if (at.hit) this.knock(at.hit); this.feel(true); this.at = performance.now(); live.add(this);
  }
  /** Bones to pieces in the world. was: other turns than the ones they have. */
  lay(X, Q, was) {
    const { A, F, s } = this, r = F.root.quaternion, p = F.root.position, b0 = F.bones[0]; for (const i of A.sim) { const o = i * 3, a = i * 4, b = F.bones[i].quaternion, x = was ? was[a] : b.x, y = was ? was[a + 1] : b.y, z = was ? was[a + 2] : b.z, w = was ? was[a + 3] : b.w, k = A.P[i] * 4; let jx, jy, jz;
      if (A.P[i] < 0) { RQ[0] = r.x; RQ[1] = r.y; RQ[2] = r.z; RQ[3] = r.w; mul(r.x, r.y, r.z, r.w, x, y, z, w); spin(RQ, 0, b0.position.x * s, b0.position.y * s, b0.position.z * s); jx = p.x + v0; jy = p.y + v1; jz = p.z + v2; } else { mul(Q[k], Q[k + 1], Q[k + 2], Q[k + 3], x, y, z, w); const c = A.P[i] * 3; spin(Q, k, this.O[o] - this.C[c], this.O[o + 1] - this.C[c + 1], this.O[o + 2] - this.C[c + 2]); jx = X[c] + v0; jy = X[c + 1] + v1; jz = X[c + 2] + v2; }
      Q[a] = q0; Q[a + 1] = q1; Q[a + 2] = q2; Q[a + 3] = q3; spin(Q, a, this.C[o], this.C[o + 1], this.C[o + 2]); X[o] = jx + v0; X[o + 1] = jy + v1; X[o + 2] = jz + v2; }
  }
  /** How fast it has turned from B[b] to where it is, into v0..v2. */
  rate(B, a, b, k) { const Q = this.Q; mul(Q[a], Q[a + 1], Q[a + 2], Q[a + 3], -B[b], -B[b + 1], -B[b + 2], B[b + 3]); const g = (q3 < 0 ? -2 : 2) * k; v0 = q0 * g; v1 = q1 * g; v2 = q2 * g; }
  /** Which plane this elbow or knee was bent in when it began: it goes on bending in that one (see bound's `any`). */
  seating(i) { const q = this.F.bones[i].quaternion; Q4[0] = q.x; Q4[1] = q.y; Q4[2] = q.z; Q4[3] = q.w; spin(Q4, 0, 0, -1, 0); const k = hypot(v0, v2), bends = this.A.lim[i * 6 + 1] > 1 ? -1 : 1, a = k > 0.3 ? atan2(v0 * bends, v2 * bends) * 1 : 0; this.seat[i * 2] = sin(a / 2); this.seat[i * 2 + 1] = cos(a / 2); }
  /** A blow: { x, y, z: where (world), dx, dy, dz: which way, p: how hard, in metres a second given to what it lands on }. */
  knock(h) {
    const { A, X, V, W, s } = this, tall = max(0.3, A.tall * s); this.asleep = false; this.still = 0; for (const i of A.sim) { const o = i * 3, x = X[o] - h.x, y = X[o + 1] - h.y, z = X[o + 2] - h.z, d = sqrt(x * x + y * y + z * z) / tall, k = h.p * (0.35 + 0.9 * exp(-d * d * 22)); V[o] += h.dx * k; V[o + 1] += (h.dy || 0) * k; V[o + 2] += h.dz * k; const a = -h.p * 1.1 * exp(-d * d * 22) / tall; W[o] += (y * h.dz - z * (h.dy || 0)) * a / tall * 2; W[o + 1] += (z * h.dx - x * h.dz) * a / tall * 2; W[o + 2] += (x * (h.dy || 0) - y * h.dx) * a / tall * 2; }
  }
  /** What is under each piece and beside it. A third of them a frame: a floor does not go anywhere, and asking is what costs. */
  feel(all) {
    if (!W) return; const { A, X, plane: P } = this, sim = A.sim, hx = X[0], hy = X[1], hz = X[2]; for (let k = 0; k < sim.length; k++) { if (!all && (k + turn) % 3) continue; const i = sim[k], o = i * 3, p = i * 8, x = X[o], y = X[o + 1], z = X[o + 2], r = this.R[i];
      const top = max(y, min(hy, y + 0.6)) + 0.15; W.ray(x, top, z, x, y - 2.5, z, TR); if (TR.startsolid) { if (all) { P[p] = 0; P[p + 1] = 1; P[p + 2] = 0; P[p + 3] = W.height(x, z); } } else if (TR.fraction < 1 && TR.ny > 0.3) { P[p] = TR.nx; P[p + 1] = TR.ny; P[p + 2] = TR.nz; P[p + 3] = TR.nx * x + TR.ny * TR.y + TR.nz * z; } else { P[p] = 0; P[p + 1] = 1; P[p + 2] = 0; P[p + 3] = W.height(x, z); }
      if (i) { const dx = x - hx, dz = z - hz, l = hypot(dx, dz) || 1, m = (l + r + 0.1) / l; W.ray(hx, hy + 0.1, hz, hx + dx * m, max(hy + 0.1, y), hz + dz * m, TR); if (!TR.startsolid && TR.fraction < 1 && TR.ny < 0.5 && TR.ny > -0.5) { P[p + 4] = TR.nx; P[p + 5] = TR.ny; P[p + 6] = TR.nz; P[p + 7] = TR.nx * TR.x + TR.ny * TR.y + TR.nz * TR.z; } else P[p + 4] = P[p + 5] = P[p + 6] = P[p + 7] = 0; } }
  }

  /* ---------------- what it wants ---------------- */
  /** The pose the rest of the game has just worked out, taken as what the body is trying to do. */
  wish() { const { A, F, T } = this; for (const i of A.sim) { const q = F.bones[i].quaternion, a = i * 4; bound(A, i, q.x, q.y, q.z, q.w, true); T[a] = OUT[0]; T[a + 1] = OUT[1]; T[a + 2] = OUT[2]; T[a + 3] = OUT[3]; } }
  /** Give joint i some of a turn of its own over what it wanted (x, y, z as pose.js writes them). */
  ask(i, x, y, z, w) { const T = this.T, a = i * 4, X = sin(x / 2), Y = sin(y / 2), Z = sin(z / 2), cx = cos(x / 2), cy = cos(y / 2), cz = cos(z / 2); this.mix(a, X * cy * cz + cx * Y * Z, cx * Y * cz - X * cy * Z, cx * cy * Z + X * Y * cz, cx * cy * cz - X * Y * Z, w); void T; }
  mix(a, x, y, z, v, w) { const T = this.T, d = T[a] * x + T[a + 1] * y + T[a + 2] * z + T[a + 3] * v < 0 ? -w : w, u = 1 - w, X = T[a] * u + x * d, Y = T[a + 1] * u + y * d, Z = T[a + 2] * u + z * d, V = T[a + 3] * u + v * d, l = 1 / (sqrt(X * X + Y * Y + Z * Z + V * V) || 1); T[a] = X * l; T[a + 1] = Y * l; T[a + 2] = Z * l; T[a + 3] = V * l; }
  /** Point bone i along (x, y, z) in the world, as far as its joint lets it. */
  aim(i, x, y, z, w) {
    const { A, Q, T } = this, p = A.P[i] * 4, a = i * 4, o = i * 3, l = hypot(x, y, z) || 1; unspin(Q, p, x / l, y / l, z / l); const tx = v0, ty = v1, tz = v2, L = A.len[i], ux = A.tip[o] / L, uy = A.tip[o + 1] / L, uz = A.tip[o + 2] / L; let X = uy * tz - uz * ty, Y = uz * tx - ux * tz, Z = ux * ty - uy * tx, V = 1 + ux * tx + uy * ty + uz * tz; if (V < 0.02) { X = 1; Y = Z = 0; V = 0.02; } const k = 1 / sqrt(X * X + Y * Y + Z * Z + V * V); bound(A, i, X * k, Y * k, Z * k, V * k); this.mix(a, OUT[0], OUT[1], OUT[2], OUT[3], w); void T;
  }
  /** Tone and reflexes for this frame. */
  reflexes(dt) {
    const { A, X, K, s, dead } = this, t = this.t, sim = A.sim, floor = this.plane[1] > 0 ? (this.plane[3] - this.plane[0] * X[0] - this.plane[2] * X[2]) / this.plane[1] : X[1] - 1, tall = A.J[0][1] * s, up = clamp((X[1] - floor) / max(0.1, tall), 0, 2); let down = 0; for (const i of [0, this.breast]) if (this.touch[i]) down = 1; if (!down && t > this.will && abs(this.V[1]) < 1 && sim.some((i) => this.touch[i])) this.landed += dt * 0.6; /* propped up on its own legs is lying down too */ this.landed += down * dt; this.air = down ? 0 : this.air + dt; this.up = up;
    // the dead: a second of trying, and it goes out of them quicker once they are on the ground. The living go slack where they land and gather themselves
    const go = dead ? exp(-max(0, t - 0.25) * 1.5) * exp(-this.landed * 5) : 1 - 0.55 * exp(-((this.landed || 9) * 4)) * down, base = this.tone = clamp(go, 0, 1); for (const i of sim) K[i] = (dead ? 5 + 13 * base : 6 + 12 * base) * (dead ? 0.35 + 0.65 * base : 1);
    const f = REFLEX[A.kind]; if (f) f(this, { dt, base, up, down, t, dead });
  }
  /** Two legs and two arms, whatever they are called and however many bones the back has. */
  person(dt, base, up, down) {
    const { A, X, V, K, Q, s, dead, t } = this, { chest, spine, neck, head, arms, legs } = parts(A), H = chest == null ? 0 : chest, h3 = H * 3, h4 = H * 4, vx = V[h3], vy = V[h3 + 1], vz = V[h3 + 2], v = hypot(vx, vz), stand = dead ? (1 - ease(this.will * 0.45, this.will, t)) * ease(0.45, 0.72, up) : 0; spin(Q, h4, 0, 0, -1); const fx = v0, fy = v1, fz = v2; spin(Q, h4, 0, 1, 0); const ux = v0, uy = v1, uz = v2, tip = 1 - clamp(uy, 0, 1), falling = down ? 0 : clamp(max(tip * 1.8, (-vy - 1.2) * 0.4), 0, 1);
    // stumble: a leg is held as long as anything holds it, and the one that is further from where the fall would stop goes there
    if (stand > 0.02 && legs.length > 1) {
      const h = X[1] - (this.plane[1] > 0 ? (this.plane[3] - this.plane[0] * X[0] - this.plane[2] * X[2]) / this.plane[1] : X[1] - 0.9), T0 = sqrt(max(0.1, h) / 9.8), cx = X[0] + V[0] * T0, cz = X[2] + V[2] * T0, off = (l) => { const o = (l[2] ?? l[1]) * 3; return hypot(X[o] - cx, X[o + 2] - cz); };
      if (this.leg == null || this.legT > 0.24) { this.leg = off(legs[0]) > off(legs[1]) ? 0 : 1; this.legT = 0; } this.legT += dt; const u = this.legT / 0.24, [i, k] = legs[this.leg], o = i * 3; if (hypot(cx - X[0], cz - X[2]) > 0.1) { this.aim(i, cx - X[o], -h * (0.75 + 0.25 * u), cz - X[o + 2], stand); this.ask(k, -1.1 * sin(u * 3.14), 0, 0, stand * 0.8); } this.ask(legs[1 - this.leg][1], -0.22 - 0.5 * ease(0.1, 0.6, t), 0, 0, stand * 0.7);
      legs.forEach((l, n) => { for (let q = 0; q < 3; q++) if (l[q] != null) K[l[q]] = max(K[l[q]], HOLDS[q] * stand) * (n === this.leg && q < 2 ? 0.45 : 1); }); for (const q of spine) K[q] = max(K[q], 120 * stand); K[H] = max(K[H], 110 * stand);
    } else if (!down) for (const l of legs) K[l[1]] *= 0.6;
    // brace: out go the hands, towards the ground and the way it is coming
    const b = falling * (dead ? min(1, base * 1.5) : 1) * ease(0.05, 0.2, t); if (b > 0.02) { const ax = v > 0.3 ? vx / v : -ux, az = v > 0.3 ? vz / v : -uz, k = dead ? 0.7 : 0.85; for (const [i, e, f] of arms) { spin(Q, h4, e, 0, 0); this.aim(i, ax * 0.75 + v0 * 0.55, -0.8 + v1 * 0.55, az * 0.75 + v2 * 0.55, b * k); this.ask(f, 0.45, 0, 0, b * k); K[i] = max(K[i], 14 * b); K[f] = max(K[f], 12 * b); } }
    // tuck: over backwards the chin goes in; on the face it is kept up
    const back = fy > 0.15 || vx * fx + vz * fz < -0.6; if (falling > 0.05) { for (const i of neck) this.ask(i, back ? -0.5 : 0.35, 0, 0, falling * base); for (const i of head) this.ask(i, back ? -0.6 : 0.5, 0, 0, falling * base); for (const i of neck.concat(head)) K[i] = max(K[i], 15 * falling * base); if (back) for (const i of spine) this.ask(i, -0.35, 0, 0, falling * base * 0.7); }
    // clutch: while there is time for it, a hand goes to where it hurts
    const g = this.hit && t < 1.3 && arms.length ? (1 - falling) * base * ease(0.04, 0.16, t) : 0; if (g > 0.05 && this.hit.lx != null) { const want = abs(this.hit.lx) > 0.05 ? this.hit.lx : this.side, [i, , f] = arms.find((a) => a[1] * want > 0) || arms[0], o = i * 3; spin(Q, h4, this.hit.lx * s, (this.hit.ly - A.J[H][1]) * s - this.C[h3 + 1], this.hit.lz * s); const wx = X[h3] + v0, wy = X[h3 + 1] + v1, wz = X[h3 + 2] + v2; spin(Q, i * 4, -this.C[o], -this.C[o + 1], -this.C[o + 2]); this.aim(i, wx - X[o] - v0 + fx * 0.05, min(-0.2, wy - X[o + 1] - v1 - 0.16), wz - X[o + 2] - v2 + fz * 0.05, g * 0.8); this.ask(f, 1.7, 0, 0, g * 0.8); K[i] = max(K[i], 13 * g); K[f] = max(K[f], 13 * g); }
    this.keep = stand;
  }

  /* ---------------- the sums ---------------- */
  /** Joint i, turned from where it is by (x, y, z) in the world, share f: the lighter of the two pieces does most of the turning. */
  wring(i, p, x, y, z, f, Q) { Q = Q || this.Q; const a = this.ii[i], b = this.ii[p], k = f / (a + b); nudge(Q, i * 4, x * a * k, y * a * k, z * a * k); nudge(Q, p * 4, -x * b * k, -y * b * k, -z * b * k); }
  /** Hold joint i to what it can do. first: as a thing that stops it; and once more after the ground has had its say, only taking back what is left. */
  stop(i, p, h, firm, first) {
    const { A, Q, PQ, W: Om, seat } = this, a = i * 4, b = p * 4, o = i * 3, c = p * 3;
    mul(-Q[b], -Q[b + 1], -Q[b + 2], Q[b + 3], Q[a], Q[a + 1], Q[a + 2], Q[a + 3]); const sy = seat[i * 2], sw = seat[i * 2 + 1]; let x = q0, y = q1, z = q2, w = q3, far; if (sy) { mul(0, -sy, 0, sw, x, y, z, w); mul(q0, q1, q2, q3, 0, sy, 0, sw); far = bound(A, i, q0, q1, q2, q3); if (far) { mul(0, sy, 0, sw, OUT[0], OUT[1], OUT[2], OUT[3]); mul(q0, q1, q2, q3, 0, -sy, 0, sw); } } else { far = bound(A, i, x, y, z, w); q0 = OUT[0]; q1 = OUT[1]; q2 = OUT[2]; q3 = OUT[3]; }
    if (far) { mul(Q[b], Q[b + 1], Q[b + 2], Q[b + 3], q0, q1, q2, q3); mul(q0, q1, q2, q3, -Q[a], -Q[a + 1], -Q[a + 2], Q[a + 3]); const m = q3 < 0 ? -2 : 2, l = hypot(q0, q1, q2) * 2, most = (hypot(Om[o] - Om[c], Om[o + 1] - Om[c + 1], Om[o + 2] - Om[c + 2]) + 3) * h + l * 0.1; x = q0 * m; y = q1 * m; z = q2 * m; const k = !first ? 0 : l > most ? most / l : 1; /* stopped at its end; and what is left of being past it is taken back as if it had never been so, here and where it was, which gives no speed. Put back at once with the speed that makes, a bear lying on its own arm would jump */ if (k < 1) { const f = min(1 - k, 4.5 * h / l) * firm; this.wring(i, p, x, y, z, f); this.wring(i, p, x, y, z, f, PQ); } if (first) this.wring(i, p, x, y, z, k * firm); }
  }
  step(dt) {
    this.t += dt; this.at = performance.now(); if (this.asleep) return; turn++; this.feel(false); this.wish(); this.reflexes(dt); const { A, X, PX, V, W: Om, Q, PQ, T, K, C, O, E, im, ii, R: rad, plane: P, touch } = this, sim = A.sim, n = clamp(Math.round(dt * 60 * LIMIT.steps), 2, 12), h = dt / n, rest = this.dead ? max(ease(0.4, 1.3, this.landed), ease(1.8, 2.8, this.t)) : 0, calm = exp(-h * ((this.landed > 0.05 ? 7 : 2.2) + 12 * rest)), drag = exp(-h * (0.35 + 4 * rest)), apart = parts(A).apart; touch.fill(0); const go = this.goal, hold = this.hold, firm = min(1, 0.06 + this.t * 5); /* a joint that was drawn further than it goes is let come back to it, not snapped */
    for (let k = 0; k < n; k++) {
      for (const i of sim) { const o = i * 3, a = i * 4; V[o + 1] -= G * h; for (let c = 0; c < 3; c++) { PX[o + c] = X[o + c]; X[o + c] += V[o + c] * h; } for (let c = 0; c < 4; c++) PQ[a + c] = Q[a + c]; nudge(Q, a, Om[o] * h, Om[o + 1] * h, Om[o + 2] * h); }
      // the living are still where the game says they are: held by the hips, and the rest of them follows
      if (hold > 0) { const f = 1 - exp(-h * 22 * hold), g = 1 - exp(-h * 7 * hold); for (let c = 0; c < 3; c++) X[c] += (go[c] - X[c]) * f; mul(go[3], go[4], go[5], go[6], -Q[0], -Q[1], -Q[2], Q[3]); const m = (q3 < 0 ? -2 : 2) * g; nudge(Q, 0, q0 * m, q1 * m, q2 * m); }
      else if (this.keep > 0.02) for (const i of [0, this.breast]) { const a = i * 4; spin(Q, a, 0, 1, 0); const f = 1 - exp(-h * 9 * this.keep); nudge(Q, a, -v2 * f, 0, v0 * f); }            // what is left of balance: up, by its own back
      for (const i of sim) { const p = A.P[i]; if (p < 0) continue; const a = i * 4, b = p * 4, o = i * 3, c = p * 3;
        // muscle, then joint: how far it is from where it is wanted, in the world
        const u = K[i] * h, f = u * u / (1 + u * u) * 1.0; mul(Q[b], Q[b + 1], Q[b + 2], Q[b + 3], T[a], T[a + 1], T[a + 2], T[a + 3]); mul(q0, q1, q2, q3, -Q[a], -Q[a + 1], -Q[a + 2], Q[a + 3]); { const m = q3 < 0 ? -2 : 2, l = hypot(q0, q1, q2), g = l > 0.5 ? 1 + (l - 0.5) * 0.6 : 1; this.wring(i, p, q0 * m * g, q1 * m * g, q2 * m * g, f); }
        this.stop(i, p, h, firm, true);
        // the two ends of the joint brought together
        spin(Q, a, -C[o], -C[o + 1], -C[o + 2]); const rx = v0, ry = v1, rz = v2; spin(Q, b, O[o] - C[c], O[o + 1] - C[c + 1], O[o + 2] - C[c + 2]); const sx = v0, sY = v1, sz = v2, dx = X[c] + sx - X[o] - rx, dy = X[c + 1] + sY - X[o + 1] - ry, dz = X[c + 2] + sz - X[o + 2] - rz, d = sqrt(dx * dx + dy * dy + dz * dz); if (d < 1e-7) continue; const nx = dx / d, ny = dy / d, nz = dz / d;
        const ax = ry * nz - rz * ny, ay = rz * nx - rx * nz, az = rx * ny - ry * nx, bx = sY * nz - sz * ny, by = sz * nx - sx * nz, bz = sx * ny - sY * nx, l = d / (im[i] + im[p] + ii[i] * (ax * ax + ay * ay + az * az) + ii[p] * (bx * bx + by * by + bz * bz)), mi = im[i] * l, mp = im[p] * l; X[o] += nx * mi; X[o + 1] += ny * mi; X[o + 2] += nz * mi; X[c] -= nx * mp; X[c + 1] -= ny * mp; X[c + 2] -= nz * mp; nudge(Q, a, ax * ii[i] * l, ay * ii[i] * l, az * ii[i] * l); nudge(Q, b, -bx * ii[p] * l, -by * ii[p] * l, -bz * ii[p] * l); }
      for (const [i, j, r] of apart) { const o = i * 3, c = j * 3, x = X[o] - X[c], y = X[o + 1] - X[c + 1], z = X[o + 2] - X[c + 2], d = sqrt(x * x + y * y + z * z), m = r * A.tall * 0.62 * this.s - d; if (m > 0 && d > 1e-5) { const l = m / d / (im[i] + im[j]) * 0.5, a = im[i] * l, b = im[j] * l; X[o] += x * a; X[o + 1] += y * a; X[o + 2] += z * a; X[c] -= x * b; X[c + 1] -= y * b; X[c + 2] -= z * b; } }
      // the ground, and a wall if there is one: each piece is a ball at either end of itself
      for (const i of sim) { const o = i * 3, a = i * 4, p = i * 8, r = this.soft[i] && i ? rad[i] * 0.45 : rad[i]; for (let e = 0; e < 2; e++) { const s1 = e ? 1 : -1; spin(Q, a, e ? E[o] - C[o] : -C[o], e ? E[o + 1] - C[o + 1] : -C[o + 1], e ? E[o + 2] - C[o + 2] : -C[o + 2]); const rx = v0, ry = v1, rz = v2; void s1; for (let w = 0; w < 8; w += 4) { const nx = P[p + w], ny = P[p + w + 1], nz = P[p + w + 2]; if (!nx && !ny && !nz) continue; const pen = r + P[p + w + 3] - (nx * (X[o] + rx) + ny * (X[o + 1] + ry) + nz * (X[o + 2] + rz)); if (pen <= 0) continue; if (!w) touch[i] = 1;
        const cx = rx - nx * r, cy = ry - ny * r, cz = rz - nz * r, ax = cy * nz - cz * ny, ay = cz * nx - cx * nz, az = cx * ny - cy * nx; this.rate(PQ, a, a, 1); const came = nx * (X[o] - PX[o] + v1 * cz - v2 * cy) + ny * (X[o + 1] - PX[o + 1] + v2 * cx - v0 * cz) + nz * (X[o + 2] - PX[o + 2] + v0 * cy - v1 * cx), out = min(pen, max(0, 0.7 * h - came)) /* what began inside the ground is let out of it, not fired out */, l = out / (im[i] + ii[i] * (ax * ax + ay * ay + az * az)), m = im[i] * l; X[o] += nx * m; X[o + 1] += ny * m; X[o + 2] += nz * m; nudge(Q, a, ax * ii[i] * l, ay * ii[i] * l, az * ii[i] * l);
        // and it drags: what the point has slid since the step began is taken back, up to what the weight on it can hold
        this.rate(PQ, a, a, 1); let tx = X[o] - PX[o] + v1 * cz - v2 * cy, ty = X[o + 1] - PX[o + 1] + v2 * cx - v0 * cz, tz = X[o + 2] - PX[o + 2] + v0 * cy - v1 * cx; const tn = tx * nx + ty * ny + tz * nz; tx -= tn * nx; ty -= tn * ny; tz -= tn * nz; const tl = sqrt(tx * tx + ty * ty + tz * tz); if (tl > 1e-7) { const f = min(tl, 0.8 * out + 0.0002) / tl, ux = -tx / tl, uy = -ty / tl, uz = -tz / tl, gx = cy * uz - cz * uy, gy = cz * ux - cx * uz, gz = cx * uy - cy * ux, q = tl * f / (im[i] + ii[i] * (gx * gx + gy * gy + gz * gz)), mm = im[i] * q; X[o] += ux * mm; X[o + 1] += uy * mm; X[o + 2] += uz * mm; nudge(Q, a, gx * ii[i] * q, gy * ii[i] * q, gz * ii[i] * q); } } } }
      for (const i of sim) if (A.P[i] >= 0) this.stop(i, A.P[i], h, firm, false);
      const k1 = 1 / h; for (const i of sim) { const o = i * 3, a = i * 4; let x = (X[o] - PX[o]) * k1 * drag, y = (X[o + 1] - PX[o + 1]) * k1 * drag, z = (X[o + 2] - PX[o + 2]) * k1 * drag, l = sqrt(x * x + y * y + z * z); if (l > 30) { l = 30 / l; x *= l; y *= l; z *= l; } if (X[o + 1] < 0 && P[i * 8 + 3] < -0.3) { x *= 1 - h * 2; z *= 1 - h * 2; y = y * (1 - h * 4) + (G + 1.2) * h; } V[o] = x; V[o + 1] = y; V[o + 2] = z; this.rate(PQ, a, a, k1); x = v0; y = v1; z = v2; l = sqrt(x * x + y * y + z * z); if (l > FAST) { l = FAST / l; x *= l; y *= l; z *= l; for (let c = 0; c < 4; c++) Q[a + c] = PQ[a + c]; nudge(Q, a, x * h, y * h, z * h); } /* put right too fast is a limb that was there and is now here: the rest of it waits for the next step */ x *= calm; y *= calm; z *= calm; Om[o] = x; Om[o + 1] = y; Om[o + 2] = z; }
    }
    // lying still is lying still: after a third of a second of it nothing more is worked out
    let e = 0; for (const i of sim) { const o = i * 3; e += A.mass[i] * (V[o] * V[o] + V[o + 1] * V[o + 1] + V[o + 2] * V[o + 2]) ; } this.energy = e; this.still = e < 0.05 * this.s && this.landed > 0.1 ? this.still + dt : 0; if (this.dead && (this.still > 0.3 || this.landed > 2 || this.t > 4.6)) { this.asleep = true; live.delete(this); }
  }
  /** Tell the living where the game has their hips. Before write(), while the bones are still as they were posed. */
  tether() { const { F, s } = this, r = F.root.quaternion, p = F.root.position, b = F.bones[0], g = this.goal; mul(r.x, r.y, r.z, r.w, b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w); g[3] = q0; g[4] = q1; g[5] = q2; g[6] = q3; spin(g, 3, this.C[0], this.C[1], this.C[2]); const cx = v0, cy = v1, cz = v2; RQ[0] = r.x; RQ[1] = r.y; RQ[2] = r.z; RQ[3] = r.w; spin(RQ, 0, b.position.x * s, b.position.y * s, b.position.z * s); g[0] = p.x + v0 + cx; g[1] = p.y + v1 + cy; g[2] = p.z + v2 + cz; }
  /** Pieces to bones. */
  write(dt) { dt = dt || 1 / 60;
    const { A, F, Q, X, C, s } = this, r = F.root.quaternion, p = F.root.position, b = F.bones; for (const i of A.sim) { const a = i * 4, k = A.P[i] * 4; if (k < 0) { mul(-r.x, -r.y, -r.z, r.w, Q[0], Q[1], Q[2], Q[3]); b[0].quaternion.set(q0, q1, q2, q3); spin(Q, 0, C[0], C[1], C[2]); const x = X[0] - v0 - p.x, y = X[1] - v1 - p.y, z = X[2] - v2 - p.z; RQ[0] = r.x; RQ[1] = r.y; RQ[2] = r.z; RQ[3] = r.w; unspin(RQ, 0, x, y, z); b[0].position.set(v0 / s, v1 / s, v2 / s); } else { mul(-Q[k], -Q[k + 1], -Q[k + 2], Q[k + 3], Q[a], Q[a + 1], Q[a + 2], Q[a + 3]); // the weight of a whole body on one neck can win for a frame or two: it is not shown
        home(A, i, b[i].quaternion, q0, q1, q2, q3, this.fix, dt); } }
  }
  drop() { live.delete(this); }
}
const RQ = new Float64Array(4), Q4 = new Float64Array(4), HOLDS = [170, 170, 90];      // a knee has the whole of him on it, so it has to pull far harder than an elbow to do as much
/** Is there room for one more? */
export function room() { const t = performance.now(); for (const r of live) if (t - r.at > 1500 || !r.F.root.parent) live.delete(r); /* whoever it was is gone, or not looked at */ return live.size < LIMIT.most; }

/* ---------------- what each kind of body does about falling: (body, { dt, base: how much is left in it, up: how high its hips are, 1 standing, down: it is on the ground, t, dead }) ---------------- */
export const REFLEX = {
  biped: (b, o) => b.person(o.dt, o.base, o.up, o.down),
  /** The legs of one side give before the other's, which is why they lie on their sides; then all of them go on running at nothing, and the head comes up to look, and goes down again. */
  quad(b, { base, up, down, t, dead }) {
    const { A, K, seed } = b, run = base * (down ? 0.55 : 0.9) * ease(0.02, 0.25, t), w = t * 15 + seed, n = A.legs.length; for (let k = 0; k < n; k++) { const i = A.legs[k], back = A.role[i] === "hindleg" ? 1 : -1, ph = w + (k % 3 ? 2.6 : 0) + k * 0.5; b.ask(i, sin(ph) * 0.75, 0, 0, run * 0.7); const prop = dead && A.side[i] !== b.side ? 60 * (1 - ease(0.15, 0.5, t)) : 0; K[i] = max(K[i] * 0.7, prop); if (A.P[i + 1] === i) { b.ask(i + 1, back * (0.35 + max(0, cos(ph))), 0, 0, run * 0.7); K[i + 1] = max(K[i + 1] * (up > 0.6 && t < 0.3 ? 0.3 : 0.7), prop); } }
    const h = A.role.indexOf("nape"); if (h > 0 && down && base > 0.05) b.ask(h, 0.45 * sin(t * 5 + seed), 0.3, 0, base);
  },
  /** Nothing holds a spider's legs out but its blood, and that has stopped. */
  spider(b, { t, dead }) { const { A, K } = b, c = ease(0.15, 0.9, t); if (dead) for (const i of A.sim) if (A.role[i] === "coxa") { const e = A.side[i]; b.ask(i, 0, 0, e * 0.95, c); K[i] = max(K[i], 20 * c); if (A.role[i + 1] === "tibia") { b.ask(i + 1, 0, 0, -e * 1.95, c); K[i + 1] = max(K[i + 1], 22 * c); } } },
  /** Wings beat at the air, and then lie half open. */
  bird: (b, o) => flap(b, o, 26), wyrm: (b, o) => flap(b, o, 8)
};
function flap(b, { base, down, t, dead }, fast) { const { A, seed } = b, f = base * (dead ? 0.8 : 1), w = sin(t * fast + seed); for (const i of A.sim) if (A.role[i] === "wing") b.ask(i, 0, 0, A.side[i] * (0.35 + w * 0.8), f * (down ? 0.4 : 0.8)); else if (A.role[i] === "wing2") b.ask(i, 0, A.side[i] * 0.5, 0, 0.5 * f); }
