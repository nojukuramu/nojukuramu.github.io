/* util.js — small helpers every other file would otherwise write again. */

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const isNum = (v) => typeof v === "number" && isFinite(v);

/* A bank of springs that share a step: stiffness k and damping c for each, `to` where each is pulled. Give one a
   shove by adding to v. Stepped finely, so a long frame cannot make them blow up. */
export const bank = (k, c) => ({ x: k.map(() => 0), v: k.map(() => 0), to: k.map(() => 0), k, c });
export function spring(B, dt, stiff) {
  const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n, d = Math.sqrt(stiff);
  for (let s = 0; s < n; s++) for (let j = 0; j < B.x.length; j++) { B.v[j] += ((B.to[j] - B.x[j]) * B.k[j] * stiff - B.v[j] * B.c[j] * d) * h; B.x[j] += B.v[j] * h; }
}

/** Wrap an angle to (-PI, PI]. */
export function wrapAngle(a) {
  a = (a + Math.PI) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  return a - Math.PI;
}

/* mulberry32: a seeded generator, so a bot's spread or a map's shuffle can be replayed. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function escHtml(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

export const $ = (id) => document.getElementById(id);

/** The yaw and pitch that look from a to b (radians; yaw 0 faces -z). */
export function anglesTo(ax, ay, az, bx, by, bz) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) };
}
