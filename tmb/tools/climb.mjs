// Run with node tools/climb.mjs. Use the actual brush sweeps and player commands.
import assert from "node:assert/strict";
import { pmove, newBody, B, fits } from "../js/movement.js";
import { makeWorld, prism, box } from "../js/world/brush.js";

function run({ depth = 0, wall = 5, top = wall, angle = 0, hz = 60, block, interrupt, corner }) {
  const W = makeWorld(() => 0), s = Math.sin(angle), c = Math.cos(angle);
  function slab(bottom, ceiling, inner, outer) {
    const points = [[-6, inner], [6, inner], [6, outer], [-6, outer]];
    W.add(prism(points.map(([x, z]) => [x * c + z * s, z * c - x * s]), "y", bottom, ceiling));
  }
  slab(-1, wall, -4, 0);
  if (depth) slab(4, top, -4, depth);
  if (corner) W.add(box(-2, 0, -4, -0.41, 8, 3));
  if (block === "back") slab(0, 3.8, 1.1, 2);
  if (block === "head") slab(top + 0.8, top + 2, -4, depth + 1.5);
  const offset = 0.4 * (Math.abs(s) + Math.abs(c)) + 0.05;
  const p = newBody(s * offset, 0, c * offset, angle);
  p.onGround = true;
  let out = false, caught = false, landed = false, climbed = false;
  for (let i = 0; i < 4 * hz; i++) {
    p.ev.length = 0;
    // Approach obliquely, then turn the camera past the side of the wall.
    const yaw = angle + (i < 2 ? 0.38 : 1.9);
    const stop = interrupt === "release" && i >= 8;
    const jump = !i || (interrupt === "kick" && i === 8);
    pmove(W, p, { yaw, fwd: stop ? 0 : 1, side: 0, buttons: jump ? B.JUMP : 0 }, 1 / hz);
    assert(fits(W, p.x, p.y, p.z, p.crouched), "body entered a solid");
    if (p.climbing) {
      climbed = true;
      assert(Math.cos(p.climbYaw - angle) > 0.999, "turned away while climbing");
    }
    if (p.mantle) {
      assert(-p.mantle.fx * s - p.mantle.fz * c > 0.999, "wrong pull direction");
      out ||= !!p.mantle.out;
      caught ||= !!p.mantle.caught;
      if (interrupt === "obstacle" && p.mantle.t === 0) slab(5.1, 7, -3, 0);
    }
    if (interrupt && i === 8 && interrupt !== "obstacle") {
      assert(!p.climbing && !p.mantle);
      if (interrupt === "kick") assert(p.ev.includes("walljump") && p.vz > 0);
      return;
    }
    landed ||= p.ev.includes("ledgeup");
    if (p.onGround && i > 1) break;
  }
  assert(climbed);
  if (block || interrupt || depth > 1.15) {
    assert(!landed, "false landing");
    if (interrupt === "obstacle") assert(p.z >= 0.4, "passed through a new obstacle");
    else assert(p.y < wall);
    if (block) assert(!out, "started a blocked route");
  } else {
    assert(landed && p.onGround && Math.abs(p.y - wall) < 0.01, "missed the top");
    assert.equal(out, depth > 0);
    if (top < wall || wall === 7) assert(caught, "missed the second grip");
  }
}

for (const hz of [30, 60, 120]) for (const angle of [0, Math.PI / 4, -Math.PI / 2, Math.PI]) {
  for (const scenario of [{}, { depth: 0.45 }, { depth: 1 }, { depth: 0.7, top: 4.12, wall: 6 },
    { depth: 0.4, wall: 7 }, { depth: 1.6 }, { depth: 0.6, block: "head" }]) {
    try { run({ ...scenario, hz, angle }); }
    catch (e) { console.error({ ...scenario, hz, angle }); throw e; }
  }
}
run({ depth: 0.65, block: "back" });
for (const interrupt of ["release", "kick", "obstacle"]) run({ depth: 0.5, interrupt });
run({ corner: true, depth: 0.5 });
run({ corner: true });

// Keep pressing into the wall throughout, including after the second jump.
// The original kick fired a walljump event and reattached in the same tick.
function kick(hz, phase) {
  const W = makeWorld(() => 0), p = newBody(0, 0, 0.45, 0);
  W.add(box(-5, -1, -4, 5, 5, 0));
  if (phase === "lip") W.add(box(-5, 4, -4, 5, 5, 0.55));
  p.onGround = true;
  let start = -1, z, kicks = 0;
  for (let i = 0; i < 3 * hz; i++) {
    const ready = phase === "pull" ? p.mantle?.t > 0.05 :
      phase === "lip" ? p.mantle?.out > p.mantle?.t && p.mantle.t > 0 :
      p.climbing && p.y > 0.5;
    if (start < 0 && ready) { start = i; z = p.z; }
    p.ev.length = 0;
    pmove(W, p, { yaw: 0, fwd: 1, side: phase === "steer" && start >= 0 ? 1 : 0,
      buttons: i < 3 || start >= 0 ? B.JUMP : 0 }, 1 / hz);
    if (p.ev.includes("walljump")) kicks++;
    assert(fits(W, p.x, p.y, p.z, p.crouched));
    if (start < 0) continue;
    assert(!p.climbing && !p.mantle && !p.climbArm);
    if (i === start) assert(p.vz > 0 && p.vy > 0);
    if ((i - start) / hz >= 0.25) {
      assert.equal(kicks, 1);
      assert(p.z - z > 0.8, "forward input cancelled the kick");
      if (phase === "steer") assert(p.x > 0);
      return;
    }
  }
  assert.fail("never reached " + phase);
}
for (const hz of [30, 60, 120]) for (const phase of ["climb", "steer", "pull", "lip"]) kick(hz, phase);
// Check both sides of each entry threshold, including a jump into a low
// ledge that would otherwise bypass climbing and immediately start a pull.
function entry(degrees, tilt, height, expected) {
  const W = makeWorld(() => 0), p = newBody(0, 0, 0.46, 0);
  const slope = Math.tan(tilt * Math.PI / 180);
  W.add(prism([[-5, 0], [0, 0], [-height * slope, height], [-5, height]], "x", -6, 6));
  p.onGround = true;
  for (let i = 0; i < 36; i++) {
    pmove(W, p, { yaw: degrees * Math.PI / 180, fwd: 1, side: 0, buttons: i ? 0 : B.JUMP }, 1 / 60);
    if (p.climbing || p.mantle) break;
  }
  assert.equal(!!(p.climbing || p.mantle), expected, JSON.stringify({ degrees, tilt, height }));
}
for (const height of [1.8, 6]) {
  for (const sign of [-1, 1]) {
    entry(sign * 24, 0, height, true);
    entry(sign * 26, 0, height, false);
    entry(sign * 50, 0, height, false);
  }
  entry(0, 11, height, true);
  entry(0, 13, height, false);
}
console.log("118 climbing scenarios passed");
