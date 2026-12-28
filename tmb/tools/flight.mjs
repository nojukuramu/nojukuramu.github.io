// Run with node tools/flight.mjs. Keep sprint and jump held across contact.
import assert from "node:assert/strict";
import { B, fits, newBody, pmove } from "../js/movement.js";
import { box, makeWorld, prism } from "../js/world/brush.js";

const held = B.JUMP | B.SPRINT;
let count = 0;
function fly(hz, kind, vx, vy, vz, pitch = 0) {
  const world = makeWorld(() => 0), p = newBody(0, kind === "ground" ? 2 : 20, 2);
  if (kind === "roof") world.add(box(-100, 23, -100, 100, 23.05, 100));
  else if (kind === "slope") world.add(prism([[-20, 0], [20, 0], [20, 10], [-20, 30]], "x", -100, 100));
  else if (kind !== "ground") world.add(box(-100, 0, -0.05, 100, 60, 0));
  if (kind === "corner") world.add(box(2, 0, -50, 2.05, 60, 50));
  Object.assign(p, { vx, vy, vz, wings: true, gliding: true, jumpHeld: true });
  const cmd = { yaw: Math.atan2(-vx, -vz), pitch, fwd: 1, side: 0, buttons: held };
  const events = [];
  let first;
  for (let i = 0; i < hz; i++) {
    pmove(world, p, cmd, 1 / hz, { glide: 2 });
    assert.ok(fits(world, p.x, p.y, p.z, false), kind + " penetration");
    if (kind === "wall" || kind === "corner") assert.ok(p.z >= 0.4 - 1e-6);
    if (kind === "corner") assert.ok(p.x <= 1.6 + 1e-6);
    if (kind === "roof") assert.ok(p.y <= 21.2 + 1e-6);
    if (!first && !p.wings) first = { ...p };
    events.push(...p.ev); p.ev.length = 0;
  }
  assert.ok(!events.includes("wings") && !events.includes("climb"));
  const crashes = events.filter(e => e === "crash").length;
  count++;
  return { first, crashes, p, world, events };
}

for (const hz of [30, 60, 64, 120]) {
  const direct = fly(hz, "wall", 0, -2, -55);
  assert.equal(direct.crashes, 1);
  assert.ok(direct.first.vz > 0 && direct.first.vz <= 4 && direct.p.gliding);
  // Release sprint, face away, and deliberately reopen.
  for (const buttons of [B.JUMP, held]) pmove(direct.world, direct.p, { yaw: Math.PI, fwd: 1, side: 0, buttons }, 1 / hz, { glide: 2 });
  assert.ok(direct.p.wings && direct.p.vz > 0);
  const corner = fly(hz, "corner", 15, -2, -15);
  assert.equal(corner.crashes, 1);
  assert.ok(corner.first.vx < 0 && corner.first.vz > 0);
  const stall = fly(hz, "wall", 0, -2, -7);
  assert.ok(!stall.crashes && stall.events.includes("wingsend"));
  const angle = fly(hz, "wall", 30, -2, -15);
  assert.ok(angle.crashes === 1 && angle.first.vx > 28 && angle.first.vz > 0);
  const skim = fly(hz, "wall", 30, -2, -4);
  assert.ok(!skim.crashes && skim.p.wings && skim.p.vx > 26);
  const roof = fly(hz, "roof", 0, 15, -24, 0.6);
  assert.ok(roof.crashes === 1 && roof.first.vy < 0 && roof.first.vz < -20);
  assert.equal(fly(hz, "ground", 0, -28, -25).crashes, 1);
  assert.equal(fly(hz, "ground", 0, -3, -25).crashes, 0);
  assert.equal(fly(hz, "slope", 0, -2, -28).crashes, 1);
}
console.log(count + " enhanced flight scenarios passed");
