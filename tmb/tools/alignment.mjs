// Probe the visible surfaces in local metres, including the undersides of eaves.
import { registerHooks } from "node:module";
import assert from "node:assert/strict";
const three = new URL("../vendor/build/three.tmb.min.js", import.meta.url).href;
registerHooks({ resolve: (s, c, next) => s === "three" ? { url: three, shortCircuit: true } : next(s, c) });
const { Site, house, gable, buildBridge } = await import("../js/world/build.js");
const { row } = await import("../js/world/cities.js");
const { makeWorld, ray } = await import("../js/world/brush.js");
const { mulberry } = await import("../js/util.js");

let tested = 0;
for (const a of [0, 0.7, -1.57, 2.2]) {
  const make = () => new Site({ realm: "hearth", id: "test", x: 0, z: 0 }, () => 0).go(100, 200, a, 0);
  function check(s, start, end, expected) {
    const W = makeWorld();
    for (const q of s.solids) W.add(q);
    const at = ([x, y, z]) => { const [u, v] = s.world(x, z); return [u, y, v]; };
    const tr = ray(W, ...at(start), ...at(end));
    const [x, y, z] = at(expected);
    const delta = Math.hypot(tr.x - x, tr.y - y, tr.z - z);
    assert(tr.fraction < 1 && delta < 0.003, JSON.stringify({ a, start, end, expected, delta }));
    tested++;
  }

  const b = make();
  b.box(-1, 0, -1, 1, 4, 1, 0, 0, true, 0.2);
  for (const y of [0.1, 2, 3.9]) check(b, [0, y, 3], [0, y, 0], [0, y, 1 - 0.2 * y / 4]);

  const h = make();
  house(h, 100, 200, a, 6, 6, 2, mulberry(3), { dead: true });
  for (const [y, z] of [[0.3, 3.12], [1.2, 3], [3, 3.34], [4, 3.34]]) check(h, [0, y, 6], [0, y, 0], [0, y, z]);

  const city = make();
  row(city, 100, 200, a, 6, 6, () => 0.5, { fl: 3, dead: true });
  for (const [y, z] of [[1.4, 3], [3.3, 3.36], [6.4, 3.72]]) check(city, [0, y, 6], [0, y, 0], [0, y, z]);

  const r = make();
  gable(r, -3, 3, -3, 3, 5, 3, 0.4, 0x888888, 0, 0xeeeeee);
  for (const side of [-1, 1]) {
    check(r, [0, 9, side * 3.2], [0, 4, side * 3.2], [0, 4.8, side * 3.2]);
    check(r, [0, 4, side * 3.2], [0, 9, side * 3.2], [0, 4.64, side * 3.2]);
    check(r, [3.2, 5, side], [3.2, 9, side], [3.2, 6.84, side]);
  }
}

// Probe the actual deck brushes just inside each lip, against both the
// collision terrain and the triangles drawn under the player's feet.
const { bridges, bridgeApron, height } = await import("../js/world/geo.js");
const { grid } = await import("./water-check.mjs");
for (const b of bridges) {
  const W = makeWorld(), length = Math.hypot(b.bx - b.ax, b.bz - b.az);
  for (const q of buildBridge(b, height).solids) W.add(q);
  const dx = (b.bx - b.ax) / length, dz = (b.bz - b.az) / length;
  const above = Math.max(height(b.ax, b.az), height(b.bx, b.bz)) + 10;
  // A steep bank can poke through the side even when both ends fit.
  for (let d = 0; d < length; d += 0.5) for (const offset of [-2, 0, 2]) {
    const x = b.ax + dx * d - dz * offset, z = b.az + dz * d + dx * offset;
    const h = Math.max(height(x, z), grid(x, z));
    const deck = ray(W, x, above, z, x, h - 1, z);
    assert(deck.fraction < 1 && deck.y >= h, JSON.stringify({ x, z, h, deck: deck.y }));
    tested++;
  }
  for (const [x, z, sign] of [[b.ax, b.az, -1], [b.bx, b.bz, 1]]) {
    const dx = sign * (b.bx - b.ax) / length, dz = sign * (b.bz - b.az) / length;
    for (const offset of [-2.4, 0, 2.4]) {
      const u = x + dx * (bridgeApron - 0.02) - dz * offset;
      const v = z + dz * (bridgeApron - 0.02) + dx * offset;
      const h = height(u, v), deck = ray(W, u, h + 3, v, u, h - 3, v);
      assert(deck.fraction < 1);
      for (const ground of [h, grid(u, v)]) {
        const step = deck.y - ground;
        assert(step >= 0 && step < 0.25, JSON.stringify({ x, z, offset, step }));
        tested++;
      }
    }
  }
}
console.log(tested, "surface probes passed");
