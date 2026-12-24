/* inertia.js — one movement cut short by another.
 *
 * Blending from what a body was doing to what it does next needs both to go on being worked out, and when a third thing cuts in there is nothing
 * sensible left to blend from: that is the pop. This is the other way (David Bollo's inertialization, made for Gears of War 4): the new movement
 * starts at once and is right from its first frame, and what is kept is only how far off it the body was at that moment and how fast
 * it was going. That difference dies away on a spring. It does not matter how many things cut in on each other or what they were: each time the
 * difference is taken afresh from where the limbs really are, with the speed they really have, so nothing jumps and nothing stops dead.
 *
 *   const s = new Settle(bones.length)
 *   s.run(bones, dt, cut, secs)   after the pose is worked out: every bones[i].quaternion is moved towards where it was. cut: true on the frame
 *                                 something new began. A turn too far for one frame is taken for a cut whether or not anybody said so.
 *   s.forget()                    after a jump cut, a teleport, or when nobody has been looking: start from whatever comes next */
const EPS = 1e-7;
export class Settle {
  constructor(n, o) {
    this.n = n; this.far = new Float32Array(n).fill(o && o.far || 0.85); if (o && o.each) for (const i in o.each) this.far[i] = o.each[i];             // radians in a sixtieth of a second no limb is asked to go on purpose; each: { bone: its own }
    this.out = new Float32Array(n * 4); this.aim = new Float32Array(n * 4); this.off = new Float32Array(n * 3); this.vel = new Float32Array(n * 3); this.rate = new Float32Array(n * 3); this.live = false; this.busy = false; this.stiff = new Float32Array(n);
  }
  forget() { this.live = this.busy = false; this.off.fill(0); this.vel.fill(0); this.rate.fill(0); }
  /** How far from settled, in radians: the worst limb. For tests. */
  get left() { let m = 0; for (let i = 0; i < this.n; i++) m = Math.max(m, Math.hypot(this.off[i * 3], this.off[i * 3 + 1], this.off[i * 3 + 2])); return m; }
  run(bones, dt, cut, secs) {
    const { n, out, aim, off, vel, rate } = this; if (!(dt > 0)) { if (this.live) for (let i = 0; i < n; i++) bones[i].quaternion.fromArray(out, i * 4); return; } if (dt > 0.25) this.forget();
    if (!this.live) { for (let i = 0; i < n; i++) { bones[i].quaternion.toArray(out, i * 4); bones[i].quaternion.toArray(aim, i * 4); } this.live = true; return; }
    const slow = Math.max(1, dt * 60); if (!cut) for (let i = 0; i < n; i++) { const q = bones[i].quaternion, o = i * 4, d = Math.abs(q.x * aim[o] + q.y * aim[o + 1] + q.z * aim[o + 2] + q.w * aim[o + 3]); if (d < Math.cos(Math.min(this.far[i] * slow, 3) / 2)) { cut = true; break; } }
    if (cut) { this.busy = true; const half = (secs || 0.22) / 4.4; for (let i = 0; i < n; i++) { const o = i * 3; between(bones[i].quaternion, out, i * 4, off, o); // speed is kept only where something was cut: a limb the new movement took over without a break is already going at it
      const l = Math.hypot(rate[o], rate[o + 1], rate[o + 2]), d = Math.hypot(off[o], off[o + 1], off[o + 2]), k = (l > 14 ? 14 / l : 1) * Math.min(1, Math.max(0, (d - 0.04) / 0.2)); for (let c = 0; c < 3; c++) vel[o + c] = rate[o + c] * k; this.stiff[i] = 1.386 / Math.max(half, d * 0.018); /* a limb with a long way to come takes a little longer over it, rather than whip round */ } }
    let most = 0; if (this.busy) {
      // a critically damped spring, solved exactly, so a slow frame lands where three quick ones would have
      for (let i = 0; i < n * 3; i++) { const y = this.stiff[i / 3 | 0], e = Math.exp(-y * dt), x = off[i], j = vel[i] + y * x; off[i] = (x + j * dt) * e; vel[i] = (vel[i] - j * y * dt) * e; most = Math.max(most, Math.abs(off[i])); }
      if (most < 0.002) { this.busy = false; off.fill(0); vel.fill(0); }
    }
    for (let i = 0; i < n; i++) {
      const q = bones[i].quaternion, o = i * 4, r = i * 3; q.toArray(aim, o); if (this.busy) nudge(q, off, r); between2(out, o, q, rate, r, 1 / dt); q.toArray(out, o);
    }
  }
}
/* the turn that takes q to the one kept in A, as an axis times an angle, the short way */
function between(q, A, a, R, r) { mulConj(A[a], A[a + 1], A[a + 2], A[a + 3], q.x, q.y, q.z, q.w, R, r, 1); }
function between2(A, a, q, R, r, k) { mulConj(q.x, q.y, q.z, q.w, A[a], A[a + 1], A[a + 2], A[a + 3], R, r, k); }
function mulConj(ax, ay, az, aw, bx, by, bz, bw, R, r, k) {
  let x = aw * -bx + ax * bw + ay * -bz - az * -by, y = aw * -by - ax * -bz + ay * bw + az * -bx, z = aw * -bz + ax * -by - ay * -bx + az * bw, w = aw * bw + ax * bx + ay * by + az * bz; if (w < 0) { x = -x; y = -y; z = -z; w = -w; }
  const s = Math.hypot(x, y, z), g = s < EPS ? 2 : 2 * Math.atan2(s, w) / s; R[r] = x * g * k; R[r + 1] = y * g * k; R[r + 2] = z * g * k;
}
function nudge(q, R, r) {
  const x = R[r], y = R[r + 1], z = R[r + 2], a = Math.hypot(x, y, z); if (a < 1e-5) return; const s = Math.sin(a / 2) / a, bx = x * s, by = y * s, bz = z * s, bw = Math.cos(a / 2), { x: qx, y: qy, z: qz, w: qw } = q;
  q.set(bw * qx + bx * qw + by * qz - bz * qy, bw * qy - bx * qz + by * qw + bz * qx, bw * qz + bx * qy - by * qx + bz * qw, bw * qw - bx * qx - by * qy - bz * qz);
}
