// Probe the visible surfaces in local metres, including the undersides of eaves.
import { registerHooks } from "node:module";
import assert from "node:assert/strict";
const three = new URL("../vendor/build/three.tmb.min.js", import.meta.url).href;
registerHooks({ resolve: (s, c, next) => s === "three" ? { url: three, shortCircuit: true } : next(s, c) });
const { Site, house, gable } = await import("../js/world/build.js");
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
console.log(tested, "surface probes passed");
