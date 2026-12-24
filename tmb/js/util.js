/* util.js — the small maths, the seeded dice and the noise the continent is made of. Pure. */
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const TAU = Math.PI * 2;
export const wrapA = (a) => { a = (a + Math.PI) % TAU; return a < 0 ? a + Math.PI : a - Math.PI; };
export const turnTo = (a, b, k) => a + clamp(wrapA(b - a), -k, k);
export function mulberry(a) { a |= 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const hash2 = (x, y, s) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export const pick = (rnd, a) => a[Math.floor(rnd() * a.length) % a.length];
export const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

/* Value noise with a quintic fade: cheaper than simplex, and on hills nobody can tell. -1..1 */
export function noise(x, y, s) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = hash2(ix, iy, s), b = hash2(ix + 1, iy, s), c = hash2(ix, iy + 1, s), d = hash2(ix + 1, iy + 1, s);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
export function fbm(x, y, oct, s) { let v = 0, a = 0.5, t = 0; for (let i = 0; i < oct; i++) { v += noise(x, y, s + i * 17) * a; t += a; a *= 0.5; const nx = x * 1.6 + y * 1.2, ny = y * 1.6 - x * 1.2; x = nx; y = ny; } return v / t; }
export function ridge(x, y, oct, s) { let v = 0, a = 0.5, t = 0, w = 1; for (let i = 0; i < oct; i++) { let n = 1 - Math.abs(noise(x, y, s + i * 31)); n *= n * w; w = clamp(n * 1.6, 0, 1); v += n * a; t += a; a *= 0.5; const nx = x * 1.6 + y * 1.2, ny = y * 1.6 - x * 1.2; x = nx; y = ny; } return v / t; }

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const $ = (id) => document.getElementById(id);
export function h(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
