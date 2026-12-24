/* moves.js — the performances: forty-six clips acted by an animator, held as turns of our own bones.
 *
 * pose.js works movements out, which is right for feet (they must never slide) and wrong for acting (nobody ever worked
 * out how a tired person shifts their weight). These are Quaternius' (CC0, assets/models/CREDITS-anim.md), carried onto our
 * skeleton by tools/bake-moves.py. Until they have arrived, or if they never do, sample() says no and pose.js manages. */
let data = null, index = null, asked = null; const STEP = 71, H = 1 / 8000;
export function load() {
  return asked || (asked = fetch(new URL("../assets/models/moves.bin", import.meta.url)).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then((b) => { if (new TextDecoder().decode(new Uint8Array(b, 0, 4)) !== "TMBM") throw new Error("not moves"); const n = new DataView(b).getUint32(4, true), i = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 8, n))); data = new Int16Array(b, 8 + n); for (const k in i) i[k].secs = (i[k].n - 1) / i[k].fps; index = i; }).catch((e) => { console.warn("[tmb] moves", e.message); }));
}
export const clip = (k) => index && index[k];
/** The clip `k` at `u` 0..1 of its length into out: { q: Float32Array(68), h: [x, y, z] }. False: there is none. */
export function sample(k, u, out) {
  const c = index && index[k]; if (!c) return false; u = c.loop ? u - Math.floor(u) : u < 0 ? 0 : u > 1 ? 1 : u; const f = u * (c.n - 1), i = Math.min(c.n - 2, Math.floor(f)), t = f - i, a = c.at + i * STEP, b = a + STEP, s = 1 - t, q = out.q;
  for (let j = 0; j < 3; j++) out.h[j] = (data[a + j] * s + data[b + j] * t) * H;
  for (let j = 0; j < 17; j++) { const o = j * 4, A = a + 3 + o, B = b + 3 + o; let x = data[A] * s + data[B] * t, y = data[A + 1] * s + data[B + 1] * t, z = data[A + 2] * s + data[B + 2] * t, w = data[A + 3] * s + data[B + 3] * t; const l = 1 / (Math.sqrt(x * x + y * y + z * z + w * w) || 1); q[o] = x * l; q[o + 1] = y * l; q[o + 2] = z * l; q[o + 3] = w * l; } return true;
}
