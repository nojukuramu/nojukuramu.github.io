/* bake-map.mjs — draws assets/map.webp's pixels from geo.js, so the map in your hand is the land under your feet (surface(): the hills as seen, with the tunnels and the hollow roofed). Run after
 * changing the continent:  node tools/bake-map.mjs > /tmp/m.ppm && python3 -c "from PIL import Image;Image.open('/tmp/m.ppm').save('assets/map.webp',quality=82)" */
import * as g from "../js/world/geo.js";
const N = 1024, E = g.HALF, b = Buffer.alloc(N * N * 3), H = new Float32Array((N + 1) * (N + 1));
for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) H[j * (N + 1) + i] = g.surface(((i + 0.5) / N * 2 - 1) * E, ((j + 0.5) / N * 2 - 1) * E);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const x = ((i + 0.5) / N * 2 - 1) * E, z = ((j + 0.5) / N * 2 - 1) * E, h = H[j * (N + 1) + i], hx = H[j * (N + 1) + i + 1], hz = H[(j + 1) * (N + 1) + i], s = E * 2 / N; let c;
  // parchment, inked: the sea in washes, the land in its own colours thinned, hills shaded from the north-west
  if (h < 0) { const d = Math.max(0, 1 + h / 24), w = h > -2.5 ? 0.1 : 0; c = [0.62 + d * 0.12 + w, 0.70 + d * 0.1 + w, 0.68 + d * 0.06 + w]; }
  else { const q = g.ground(x, z, h, 1 / Math.hypot((hx - h) / s, 1, (hz - h) / s)), l = Math.max(0.45, Math.min(1.35, 1 - ((hx - h) + (hz - h)) / s * 0.8)); c = q.c.map((v, k) => (v * 0.62 + [0.9, 0.82, 0.64][k] * 0.42) * l * (1 - q.tree * [0.2, 0.08, 0.2][k])); }
  const n = (Math.sin(i * 12.9 + j * 78.2) * 43758.5 % 1) * 0.02; for (let k = 0; k < 3; k++) b[(j * N + i) * 3 + k] = Math.max(0, Math.min(255, (c[k] + n) * 255));
}
process.stdout.write(Buffer.concat([Buffer.from(`P6 ${N} ${N} 255\n`), b]));
