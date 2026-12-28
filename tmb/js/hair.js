/* hair.js — hair that has a weight, and how whatever hangs from a body is told that the body is going.
 *
 * going(): cloth and hair are thrown about by what you do, and not by what is done to the ground you are on. They used to be reckoned in the world, where a train at twenty-five metres
 * a second is a gale, and a carriage moved between two pictures is a blow; and where a screen quicker than the sixtieth the cloth runs at left it behind in every other picture. So now both live in a
 * room that goes wherever you go, and are told what you are doing by the pace you say you are going at (pose()'s own st): a change in it throws them, the pace itself is the wind in them, and a train, a lift
 * or a giant's back is only somewhere to stand. st.gale is the wind a train makes of its own, for whoever is out on the roof of it.
 *
 * swing(): two weights on a thread, one from the back of the head and one from the first. What the sculptor put on those two bones, and what body.js has since given them of every other cut (the ends of a bob,
 * the tips of a mop), goes with them. Two points and no more: it is a dozen lines of sums a head, and somebody far off has not even that. The threads' shape is cape.js's, with one difference: cloth hangs,
 * and hair springs back to how it was combed. */
import * as THREE from "three"; import { clamp } from "./util.js"; import { windWaveAt } from "./paint.js";

const V = () => new THREE.Vector3(), STEP = 1 / 60, THROW = 90 /* no change of pace is sharper than this to what hangs from you: a dash begins in one frame, and used to tear the cloak off */, FAST = 9;
/** What a body is doing, once a frame, before whatever hangs from it. Gives { x, y, z: its pace; dx, dy, dz: how that has changed; ax, az: the wind it goes through, no faster than a cloak was made for }. */
export function going(F, st, dt) {
  const G = F.go || (F.go = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, ax: 0, ay: 0, az: 0, live: false }), a = F.root.rotation.y, s = Math.sin(a), c = Math.cos(a), v = st.speed || 0, f = (st.fwd == null ? 1 : st.fwd) * v, e = (st.side || 0) * v; let x = -f * s + e * c - G.x, y = (st.ground === false ? st.vy || 0 : 0) - G.y, z = -f * c - e * s - G.z;
  if (!G.live) { G.live = true; G.x += x; G.y += y; G.z += z; x = y = z = 0; } const l = Math.hypot(x, y, z), most = THROW * dt, k = l > most ? most / l : 1; G.dx = x * k; G.dy = y * k; G.dz = z * k; G.x += G.dx; G.y += G.dy; G.z += G.dz;
  const w = st.gale, gx = (w ? w[0] : 0) - G.x, gz = (w ? w[1] : 0) - G.z, q = Math.hypot(gx, G.y, gz), h = q > FAST ? FAST / q : 1; G.ax = gx * h; G.ay = -G.y * h; G.az = gz * h; return G;
}

let turn = 0;
/** The wind where a body stands, once a frame: { x, z }, metres a second. It goes the way the grass goes and is strongest as the wave in the grass goes by (paint.js, windWaveAt); st.wind is how much of it gets to them, and none does in a carriage.
 *  It used to be made up here, and in cape.js again, out of two slow sines: a cloak might stream one way with the meadow going the other. */
export function blowing(F, st, dt) {
  const A = F.air || (F.air = { x: 0, z: 0, t: (turn = (turn + 5.56) % 9) }), w = st.wind || 0; A.t += dt; if (!w || F.coarse) { A.x = A.z = 0; return A; } const p = F.root.position, g = windWaveAt(p.x, p.z), n = w * (1.1 + 2.7 * g.crest + 1.6 * g.gust) + 0.2, veer = 0.35 * Math.sin(A.t * 0.7) + 0.2 * Math.sin(A.t * 1.9 + 1), c = Math.cos(veer), s = Math.sin(veer), e = 1 - Math.exp(-dt * 5);
  A.x += ((g.dirX * c - g.dirZ * s) * n - A.x) * e; A.z += ((g.dirZ * c + g.dirX * s) * n - A.z) * e; const l = Math.hypot(A.x, A.z); if (l > 8) { A.x *= 8 / l; A.z *= 8 / l; } return A;
}

/* The two threads as they are combed, each from its own bone, and what they are: how quickly drawn back, how much the wind has of them. */
const REST = [new THREE.Vector3(0, -0.282, 0.076), new THREE.Vector3(0, -0.2, 0.03)], LONG = REST.map((r) => r.length()), BACK = [0.035, 0.022], AIR = 1.9, KEEP = 0.93, WIDE = [0.95, 0.7];
const m = new THREE.Matrix4(), q = new THREE.Quaternion(), qi = new THREE.Quaternion(), at = V(), to = V(), d = V(), u = V(), turned = new THREE.Quaternion();
export function swing(F, st, dt, G, W) {
  const b = F.bones, H = F.hair || (F.hair = { p: [V(), V()], o: [V(), V()], left: 0, t: Math.random() * 9, live: false }), k = F.scale || 1; if (dt <= 0) return; m.makeRotationY(F.root.rotation.y); for (let i = 0; i < 5; i++) { b[i].updateMatrix(); m.multiply(b[i].matrix); } q.setFromRotationMatrix(m);
  const live = H.live; H.live = true; H.left = Math.min(H.left + dt, 0.05); let n = 0; while (H.left >= STEP) { H.left -= STEP; n++; } H.t += n * STEP; const h2 = STEP * STEP, flap = 1 + 0.4 * Math.sin(H.t * 2.7), wx = W.x * 0.7 * flap, wz = W.z * 0.7 * flap; at.copy(b[20].position).applyMatrix4(m);
  for (let i = 0; i < 2; i++) {
    const p = H.p[i], o = H.o[i], long = LONG[i]; to.copy(REST[i]).applyQuaternion(q); if (!live) { p.copy(at).add(to); o.copy(p); } o.x += G.dx * STEP / k; o.y += G.dy * STEP / k * 0.6; o.z += G.dz * STEP / k; // thrown by a change of pace, and by the head going out from over it
    for (let j = 0; j < n; j++) {
      const vx = p.x - o.x, vy = p.y - o.y, vz = p.z - o.z; o.copy(p); p.x += vx * KEEP + (G.ax + wx) * AIR * h2; p.y += vy * KEEP + (G.ay * AIR * 0.6 - 2.5) * h2; p.z += vz * KEEP + (G.az + wz) * AIR * h2; p.x += (at.x + to.x - p.x) * BACK[i]; p.y += (at.y + to.y - p.y) * BACK[i]; p.z += (at.z + to.z - p.z) * BACK[i];
      d.subVectors(p, at); d.multiplyScalar(long / (d.length() || 1)); p.copy(at).add(d);
    }
    // in the head's own room: it lies on the neck and not in it, and goes only so far up
    d.subVectors(p, at).applyQuaternion(qi.copy(q).invert()).normalize(); u.copy(REST[i]).normalize(); if (d.z < u.z - 0.05) { d.z = u.z - 0.05; d.normalize(); } const a = Math.acos(clamp(d.dot(u), -1, 1)), over = a > WIDE[i]; if (over) d.lerp(u, 1 - WIDE[i] / a).normalize(); turned.setFromUnitVectors(u, d); p.copy(d).multiplyScalar(long).applyQuaternion(q).add(at); if (over) o.lerp(p, 0.5);
    b[20 + i].quaternion.copy(turned); q.multiply(turned); if (!i) at.add(u.copy(b[21].position).applyQuaternion(q));
  }
}
