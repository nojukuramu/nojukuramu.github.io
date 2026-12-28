import assert from "node:assert/strict";
import { newBody, pmove, B, crowdContact } from "../js/movement.js";
import { makeWorld, box } from "../js/world/brush.js";

const W = makeWorld(() => 0);
for (const [width, length] of [[0.26, 0], [0.4, 0.64], [0.86, 0.42]]) {
  for (const yaw of [0, Math.PI / 2]) {
    const p = newBody(0, 0, 4, 0);
    for (let i = 0; i < 90; i++) {
      pmove(W, p, { yaw: 0, fwd: 1, side: 0, buttons: B.SPRINT }, 1 / 64);
      crowdContact(W, p, 0, 0, 0, width, 1.8, yaw, length);
    }
    assert.ok(Math.abs(p.z - (0.4 + width + (yaw ? 0 : length))) < 1e-5);
  }
}
const p = newBody(0.72, 0, 0, 0);
p.vx = -5; p.vz = 3;
crowdContact(W, p, 0, 0, 0, 0.4, 1.9, 0, 0.64);
assert.deepEqual([p.x, p.vx, p.vz], [0.8, 0, 3]);
crowdContact(W, p, 0.2, -2, 0, 0.4, 1.9);
assert.equal(p.x, 0.8);
W.add(box(1.3, 0, -2, 2, 4, 2));
crowdContact(W, p, 0.3, 0, 0, 0.4, 1.9);
assert.ok(p.x >= 0.8 && p.x <= 0.901);

// Holding sprint on a slight cross-slope used to creep through a cart.
for (const grade of [0.003, 0.2]) {
  const hill = makeWorld(x => x * grade), runner = newBody(4, 4 * grade, 0, Math.PI / 2);
  for (let i = 0; i < 128; i++) {
    pmove(hill, runner, { yaw: Math.PI / 2, fwd: 1, side: 0, buttons: B.SPRINT }, 1 / 64);
    crowdContact(hill, runner, 0, 0, 0, 0.86, 1.15, 0, 0.42);
    assert.ok(runner.x >= 1.26 - 1e-6);
  }
  assert.ok(runner.x < 1.27);
}
console.log("Crowd sprint, rotation, sliding, height, wall and slope checks passed");
