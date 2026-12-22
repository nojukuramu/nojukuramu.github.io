/* shieldfx.js — a shield, seen from outside.
 *
 * A shield is nothing to look at until something happens to it. Then the shell
 * round the body shows, as a lattice of cells in its level's colour:
 *
 *   - hit: the cells light where the round met it and a ripple runs out;
 *   - broken: the shell bursts, its cells thrown off the body the way the last
 *     round was going, tumbling and going out;
 *   - evolved: the new colour climbs it from the feet, and a ring goes out;
 *   - full again: one soft sweep.
 *
 * Yours is drawn on your screen instead (fx.js): you are standing inside it.
 *
 * What to show is read off each body rather than off events alone, because in
 * a room somebody else's shield is only two numbers off the network (net.js).
 * Only what you can see is drawn: every piece of this tests depth, so a shield
 * never gives away somebody behind a wall. Pooled, nothing allocated a frame. */

import * as THREE from "three";
import { S, on } from "./state.js";
import { SHIELD_COLORS } from "./game.js";
import { PM } from "./movement.js";

let scene = null, fx = null;
export const shieldColor = (lvl) => SHIELD_COLORS[Math.max(0, Math.min(SHIELD_COLORS.length, lvl || 1) - 1)];
const hex = (lvl) => parseInt(shieldColor(lvl).slice(1), 16);

/* ---------------------------------------------------------------
   The shell
   --------------------------------------------------------------- */
const R = [0.6, 1.08, 0.6];                     // half its size: round a standing body, helmet and all
const shellGeo = new THREE.SphereGeometry(1, 28, 20);
const shellMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { color: { value: new THREE.Color() }, at: { value: new THREE.Vector3() }, hitT: { value: 9 }, upT: { value: 9 }, fullT: { value: 9 } },
  vertexShader: "varying vec3 vP, vN, vV; void main() { vP = position; vec4 v = modelViewMatrix * vec4(position, 1.0); vV = -v.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * v; }",
  fragmentShader: `
    uniform vec3 color, at; uniform float hitT, upT, fullT; varying vec3 vP, vN, vV;
    // how near this is to the edge of its cell (1 on it), and a number for the cell
    vec2 cell(vec2 p) {
      const vec2 s = vec2(1.0, 1.7320508); vec4 c = floor(vec4(p, p - vec2(0.5, 1.0)) / s.xyxy) + 0.5;
      vec4 h = vec4(p - c.xy * s, p - (c.zw + 0.5) * s); vec4 b = dot(h.xy, h.xy) < dot(h.zw, h.zw) ? vec4(h.xy, c.xy) : vec4(h.zw, c.zw + 9.3);
      vec2 q = abs(b.xy); float e = max(dot(q, s * 0.5), q.x) * 2.0;
      return vec2(e, fract(sin(dot(b.zw, vec2(41.3, 289.1))) * 43758.5));
    }
    void main() {
      vec2 c = cell(vec2(atan(vP.x, vP.z) * 3.1830989, asin(clamp(vP.y, -1.0, 1.0)) * 6.4));
      float edge = smoothstep(0.80, 0.97, c.x), rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2), poles = smoothstep(1.0, 0.86, abs(vP.y));
      float a = 0.0;
      if (hitT < 0.45) {
        float k = hitT / 0.45, d = distance(vP, at), out1 = 1.0 - k;
        float near = exp(-d * d * 7.0) * out1 * out1, ring = exp(-pow((d - k * 1.7) * 7.0, 2.0)) * out1;
        a += near * (0.25 + 1.5 * edge + 0.6 * step(0.55, c.y)) + ring * (0.15 + 0.9 * edge) + rim * 0.25 * out1;
      }
      if (upT < 0.8) {
        float k = upT / 0.8, f = mix(-1.15, 1.5, k), under = step(vP.y, f), d = f - vP.y;
        a += exp(-d * d * 40.0) * (0.5 + edge) + under * exp(-d * 2.2) * (edge * 0.9 + 0.35 * step(0.6, c.y)) + rim * 0.5 * (1.0 - k);
      }
      if (fullT < 0.6) { float k = fullT / 0.6, d = mix(-1.1, 1.3, k) - vP.y; a += exp(-d * d * 22.0) * (0.08 + 0.5 * edge) * (1.0 - k * 0.5); }
      a *= poles;
      if (a < 0.01) discard;
      gl_FragColor = vec4(mix(color, vec3(1.0), min(0.35, a * 0.16)) * max(1.0, a) * 1.05, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.rgb *= min(1.0, a);
    }`
});
const shells = new Map();                       // actor id -> what was last seen of its shield, and its shell
const tmp = new THREE.Vector3();
function seen(a) {
  let s = shells.get(a.id);
  if (!s) {
    const m = new THREE.Mesh(shellGeo, shellMat());
    m.visible = false; m.renderOrder = 4; scene.add(m);
    s = { m, u: m.material.uniforms, sh: a.shield || 0, lvl: a.shieldLevel || 1, max: a.shieldMax || 0, alive: a.alive, brokeAt: -9, dir: [0, 0, 0] };
    shells.set(a.id, s);
  }
  return s;
}
function place(m, a) {
  // it stoops with the body in it
  const k = Math.max(0.62, Math.min(1, a.body.eye / PM.eyeStand)), p = fx.posOf(a);
  m.scale.set(R[0], R[1] * k, R[2]); m.position.set(p[0], p[1] + 0.94 * k, p[2]);
}
const hidden = (a) => a === S.me && !(S.hackView && S.hackView.thirdPerson);
/** A round met a shield here: light it there. True if there was one, so nobody draws blood off it. */
export function shieldHit(a, x, y, z, dx, dy, dz) {
  if (!scene || !a || !a.alive || !(a.shield > 0)) return false;
  const s = seen(a);
  s.dir[0] = dx || 0; s.dir[1] = dy || 0; s.dir[2] = dz || 0;
  if (hidden(a)) return true;
  place(s.m, a);
  // from the point on the body out to the shell, on the side the round came from
  tmp.set(x, y, z).sub(s.m.position).addScaledVector(s.m.up.set(s.dir[0], s.dir[1], s.dir[2]), -0.6).divide(s.m.scale).normalize();
  s.m.up.set(0, 1, 0);
  s.u.at.value.copy(tmp); s.u.color.value.set(shieldColor(a.shieldLevel)); s.u.hitT.value = 0;
  tmp.multiply(s.m.scale).add(s.m.position);
  fx.burst(tmp.x, tmp.y, tmp.z, 7, hex(a.shieldLevel), 5, -s.dir[0], -s.dir[1], -s.dir[2]);
  return true;
}

/* ---------------------------------------------------------------
   Its pieces
   --------------------------------------------------------------- */
const PLATES = 180, EACH = 30;
const plateTex = () => {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d");
  const path = (r) => { g.beginPath(); for (let i = 0; i < 6; i++) g.lineTo(32 + Math.cos(i * Math.PI / 3) * r, 32 + Math.sin(i * Math.PI / 3) * r); g.closePath(); };
  path(31); g.fillStyle = "rgb(70,70,70)"; g.fill();
  path(27); g.strokeStyle = "#fff"; g.lineWidth = 7; g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
let plates = null, plateI = 0, flying = 0;
const P = [];
const mat = new THREE.Matrix4(), qt = new THREE.Quaternion(), eul = new THREE.Euler(), sc = new THREE.Vector3(), col = new THREE.Color(), pos = new THREE.Vector3();
function makePlates() {
  plates = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 6), new THREE.MeshBasicMaterial({ map: plateTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }), PLATES);
  plates.frustumCulled = false; plates.visible = false; plates.renderOrder = 4;
  mat.makeScale(0, 0, 0);
  for (let i = 0; i < PLATES; i++) { plates.setMatrixAt(i, mat); plates.setColorAt(i, col.setHex(0)); P.push({ t: 1, life: 1, p: [0, 0, 0], v: [0, 0, 0], r: [0, 0, 0], w: [0, 0, 0], s: 0.1, c: new THREE.Color() }); }
  scene.add(plates);
}
/** A shield bursts. */
function shatter(a, s) {
  if (S.time - s.brokeAt < 0.8) return;
  s.brokeAt = S.time;
  if (hidden(a)) return;
  place(s.m, a);
  s.u.hitT.value = s.u.upT.value = s.u.fullT.value = 9;
  const C = s.m.position, H = s.m.scale, r = Math.random, d = s.dir;
  for (let i = 0; i < EACH; i++) {
    const q = P[plateI++ % PLATES];
    // spread evenly over the shell, then thrown off it, the way the last round was going
    const y = 1 - (i + 0.5) / EACH * 2, f = Math.sqrt(1 - y * y), an = i * 2.39996 + r() * 0.4, nx = Math.cos(an) * f, nz = Math.sin(an) * f;
    q.p[0] = C.x + nx * H.x; q.p[1] = C.y + y * H.y; q.p[2] = C.z + nz * H.z;
    const v = 2.2 + r() * 3.4;
    q.v[0] = nx * v + d[0] * 3.5 * r() + a.body.vx * 0.5; q.v[1] = y * v * 0.6 + 1.6 + r() * 1.6; q.v[2] = nz * v + d[2] * 3.5 * r() + a.body.vz * 0.5;
    q.r[0] = -Math.asin(y); q.r[1] = Math.atan2(nx, nz); q.r[2] = r() * 6;
    for (let j = 0; j < 3; j++) q.w[j] = (r() - 0.5) * 16;
    q.s = 0.07 + r() * 0.1; q.t = 0; q.life = 0.55 + r() * 0.55; q.c.set(shieldColor(s.lvl)).lerp(WHITE, 0.15 + r() * 0.25).multiplyScalar(1.7);
  }
  flying = 1.2;
  const c = hex(s.lvl);
  fx.burst(C.x, C.y + 0.2, C.z, 26, c, 9); fx.burst(C.x, C.y + 0.2, C.z, 8, 0xffffff, 6);
  fx.pulse(C.x, C.y, C.z, 0, 0, 0, c, 1.9, 0.32);
  fx.glow(C.x, C.y + 0.3, C.z, c, 40, 9);
}
const WHITE = new THREE.Color(0xffffff);
function updatePlates(dt) {
  if (!plates) return;
  plates.visible = flying > 0;
  if (flying <= 0) return;
  flying -= dt;
  P.forEach((q, i) => {
    if (q.t >= q.life) { mat.makeScale(0, 0, 0); plates.setMatrixAt(i, mat); return; }
    q.t += dt;
    const k = Math.min(1, q.t / q.life), drag = Math.exp(-2.2 * dt);
    q.v[0] *= drag; q.v[2] *= drag; q.v[1] -= 9 * dt;
    for (let j = 0; j < 3; j++) { q.p[j] += q.v[j] * dt; q.r[j] += q.w[j] * dt; }
    mat.compose(pos.set(q.p[0], q.p[1], q.p[2]), qt.setFromEuler(eul.set(q.r[0], q.r[1], q.r[2], "YXZ")), sc.setScalar(q.s * (1 - k * 0.5)));
    plates.setMatrixAt(i, mat);
    // it gutters before it goes out
    plates.setColorAt(i, col.copy(q.c).multiplyScalar((1 - k) * (k > 0.4 && Math.random() < 0.3 ? 0.35 : 1)));
  });
  plates.instanceMatrix.needsUpdate = true; plates.instanceColor.needsUpdate = true;
}
function evolved(a, s) {
  const c = hex(a.shieldLevel), b = a.body;
  fx.pulse(b.x, b.y + 0.06, b.z, 0, 1, 0, c, 2.6, 0.6);
  if (hidden(a)) return;
  s.u.color.value.set(shieldColor(a.shieldLevel)); s.u.upT.value = 0; s.u.hitT.value = 9;
  fx.burst(b.x, b.y + 0.2, b.z, 16, c, 5, 0, 1, 0);
  fx.glow(b.x, b.y + 1, b.z, c, 18, 7);
}

/* ---------------------------------------------------------------
   Wiring
   --------------------------------------------------------------- */
const drop = (id) => { const s = shells.get(id); if (s) { s.m.removeFromParent(); s.m.material.dispose(); shells.delete(id); } };
/** helpers: burst, pulse and glow to draw with, and posOf(actor): where that body is drawn this frame. */
export function initShieldFx(sc3, helpers) {
  scene = sc3; fx = helpers;
  makePlates();
  // a blade or a blast says who and from where, not which point: the side facing it
  on("hit", (a, b, dmg, info) => {
    if (!b || !(b.shield > 0) || (info && info.gas)) return;
    const s = seen(b);
    if (a && (info.melee || info.weapon === "frag" || info.weapon === "trip" || info.weapon === "cannon")) {
      const dx = b.body.x - a.body.x, dz = b.body.z - a.body.z, l = Math.hypot(dx, dz) || 1;
      shieldHit(b, b.body.x, b.body.y + 1.1, b.body.z, dx / l, 0, dz / l);
    }
    // your own hit on somebody else's machine: you know it broke before the network says so
    if (info.shBreak) shatter(b, s);
  });
  on("shieldBreak", (b) => shatter(b, seen(b)));
  on("actorGone", (a) => drop(a.id));
  on("quit", () => { for (const id of [...shells.keys()]) drop(id); flying = 0; });
}
export function updateShieldFx(dt) {
  for (const a of S.actors) {
    const s = seen(a);
    if (a.alive && s.alive) {
      if (a.shieldLevel > s.lvl) evolved(a, s);
      else if (s.sh > 0 && a.shield <= 0) shatter(a, s);
      else if (a.shield >= a.shieldMax && s.sh < s.max && a.shieldMax === s.max && !hidden(a)) { s.u.color.value.set(shieldColor(a.shieldLevel)); s.u.fullT.value = 0; }
    }
    s.sh = a.shield || 0; s.lvl = a.shieldLevel || 1; s.max = a.shieldMax || 0; s.alive = a.alive;
    const u = s.u;
    u.hitT.value += dt; u.upT.value += dt; u.fullT.value += dt;
    s.m.visible = a.alive && !hidden(a) && (u.hitT.value < 0.45 || u.upT.value < 0.8 || u.fullT.value < 0.6);
    if (s.m.visible) place(s.m, a);
  }
  updatePlates(dt);
}
/** The title screen: nothing of the last match left hanging. */
export function idleShieldFx(dt) { for (const s of shells.values()) s.m.visible = false; updatePlates(dt); }
